import {
  Timestamp,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { formatWeightVi } from '../game/cultivation';
import { sanitizeSeed } from '../game/rng';
import type { BiomeKind, CatchRecord, FishRarity, LeaderboardEntry } from '../game/types';
import { OperationType, auth, db, handleFirestoreError } from './firebase';

const VALID_RARITIES: FishRarity[] = ['common', 'uncommon', 'rare', 'epic', 'legendary'];

const CACHE_KEY = 'suoi_lang_lb_cache_v1';
const SELF_BEST_KEY = 'suoi_lang_lb_self_v1';

export const LEADERBOARD_DEFAULT_LIMIT = 20;
export const LEADERBOARD_TTL_MS = 5 * 60 * 1000; // 5 minutes cache (0 reads on reopen)
export const LEADERBOARD_REFRESH_COOLDOWN_MS = 30 * 1000; // 30s manual refresh cooldown
const REALM_ONLY_COOLDOWN_MS = 5 * 60 * 1000; // throttle realm-only updates without heavier fish
const SUBMIT_DEBOUNCE_MS = 4 * 1000; // batch rapid record catches into 1 write

interface CachedBoard {
  entries: LeaderboardEntry[];
  fetchedAtMs: number;
  limit: number;
}

interface SelfBestState {
  uid: string;
  weightKg: number;
  realmIndex: number;
  hasServerDoc: boolean;
  lastSubmitAtMs: number;
}

interface PendingSubmit {
  uid: string;
  displayName: string;
  fishName: string;
  speciesId: string;
  weightKg: number;
  weightDisplay: string;
  rarity: FishRarity;
  biome: string;
  worldSeed: string;
  realmLabel: string;
  realmIndex: number;
}

export interface LeaderboardFetchResult {
  entries: LeaderboardEntry[];
  fetchedAtMs: number;
  fromCache: boolean;
}

let memoryCache: CachedBoard | null = null;
let memorySelfBest: SelfBestState | null = null;
let inFlightFetch: Promise<LeaderboardFetchResult> | null = null;
let submitTimer: ReturnType<typeof setTimeout> | null = null;
let pendingSubmit: PendingSubmit | null = null;

function sanitizeText(input: string, maxLen: number, fallback: string): string {
  const s = input.trim().slice(0, maxLen);
  return s.length > 0 ? s : fallback;
}

function readCachedBoard(): CachedBoard | null {
  if (memoryCache) return memoryCache;
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedBoard>;
    if (!Array.isArray(parsed.entries) || typeof parsed.fetchedAtMs !== 'number') return null;
    memoryCache = {
      entries: parsed.entries,
      fetchedAtMs: parsed.fetchedAtMs,
      limit: typeof parsed.limit === 'number' ? parsed.limit : LEADERBOARD_DEFAULT_LIMIT,
    };
    return memoryCache;
  } catch {
    return null;
  }
}

function writeCachedBoard(cache: CachedBoard): void {
  memoryCache = cache;
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
  } catch {
    // ignore storage quota errors
  }
}

function readSelfBest(uid: string): SelfBestState {
  if (memorySelfBest && memorySelfBest.uid === uid) return memorySelfBest;
  try {
    const raw = localStorage.getItem(SELF_BEST_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SelfBestState>;
      if (parsed.uid === uid) {
        memorySelfBest = {
          uid,
          weightKg: typeof parsed.weightKg === 'number' ? parsed.weightKg : 0,
          realmIndex: typeof parsed.realmIndex === 'number' ? parsed.realmIndex : -1,
          hasServerDoc: Boolean(parsed.hasServerDoc),
          lastSubmitAtMs: typeof parsed.lastSubmitAtMs === 'number' ? parsed.lastSubmitAtMs : 0,
        };
        return memorySelfBest;
      }
    }
  } catch {
    // ignore storage errors
  }
  memorySelfBest = {
    uid,
    weightKg: 0,
    realmIndex: -1,
    hasServerDoc: false,
    lastSubmitAtMs: 0,
  };
  return memorySelfBest;
}

function writeSelfBest(state: SelfBestState): void {
  memorySelfBest = state;
  try {
    localStorage.setItem(SELF_BEST_KEY, JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
}

function patchCachedBoardEntry(entry: LeaderboardEntry): void {
  const existing = readCachedBoard();
  if (!existing) return;
  const maxItems = existing.limit || LEADERBOARD_DEFAULT_LIMIT;
  const others = existing.entries.filter((e) => e.ownerId !== entry.ownerId);
  const next = [...others, entry]
    .sort((a, b) => b.weightKg - a.weightKg)
    .slice(0, maxItems);
  writeCachedBoard({
    entries: next,
    fetchedAtMs: existing.fetchedAtMs,
    limit: maxItems,
  });
}

export function getLeaderboardCacheSnapshot(): {
  entries: LeaderboardEntry[];
  fetchedAtMs: number;
  refreshCooldownSec: number;
  cacheValid: boolean;
} {
  const cached = readCachedBoard();
  if (!cached) {
    return { entries: [], fetchedAtMs: 0, refreshCooldownSec: 0, cacheValid: false };
  }
  const age = Date.now() - cached.fetchedAtMs;
  const cooldownRemainingMs = Math.max(0, LEADERBOARD_REFRESH_COOLDOWN_MS - age);
  return {
    entries: cached.entries,
    fetchedAtMs: cached.fetchedAtMs,
    refreshCooldownSec: Math.ceil(cooldownRemainingMs / 1000),
    cacheValid: age < LEADERBOARD_TTL_MS,
  };
}

export async function fetchGlobalLeaderboard(
  maxItems = LEADERBOARD_DEFAULT_LIMIT,
  forceRefresh = false
): Promise<LeaderboardFetchResult> {
  const safeLimit = Math.min(50, Math.max(1, maxItems));
  const cached = readCachedBoard();
  const now = Date.now();

  if (cached) {
    const age = now - cached.fetchedAtMs;
    if (!forceRefresh && age < LEADERBOARD_TTL_MS && cached.limit >= safeLimit) {
      return { entries: cached.entries.slice(0, safeLimit), fetchedAtMs: cached.fetchedAtMs, fromCache: true };
    }
    if (forceRefresh && age < LEADERBOARD_REFRESH_COOLDOWN_MS) {
      return { entries: cached.entries.slice(0, safeLimit), fetchedAtMs: cached.fetchedAtMs, fromCache: true };
    }
  }

  const user = auth.currentUser;
  if (!user) {
    return { entries: cached?.entries ?? [], fetchedAtMs: cached?.fetchedAtMs ?? 0, fromCache: true };
  }

  if (inFlightFetch) return inFlightFetch;

  const path = 'leaderboard';
  inFlightFetch = (async () => {
    try {
      const q = query(
        collection(db, path),
        where('isPublic', '==', true),
        orderBy('weightKg', 'desc'),
        limit(safeLimit)
      );
      const snap = await getDocs(q);
      const entries = snap.docs.map((d) => {
        const data = d.data();
        const ts = data.updatedAt instanceof Timestamp ? data.updatedAt.toMillis() : Date.now();
        return {
          ownerId: String(data.ownerId ?? d.id),
          displayName: String(data.displayName ?? 'Người câu'),
          fishName: String(data.fishName ?? 'Cá bí ẩn'),
          speciesId: String(data.speciesId ?? 'unknown'),
          weightKg: Number(data.weightKg ?? 0),
          weightDisplay: String(data.weightDisplay ?? formatWeightVi(Number(data.weightKg ?? 0))),
          rarity: (VALID_RARITIES.includes(data.rarity) ? data.rarity : 'common') as FishRarity,
          biome: String(data.biome ?? 'ancient_forest') as BiomeKind,
          worldSeed: String(data.worldSeed ?? 'SUOI-7K4M'),
          realmLabel: String(data.realmLabel ?? 'Luyện Khí Tầng 1'),
          realmIndex: Number(data.realmIndex ?? 0),
          isPublic: true,
          updatedAtMs: ts,
        };
      });

      const fetchedAtMs = Date.now();
      writeCachedBoard({ entries, fetchedAtMs, limit: safeLimit });

      // Opportunistically seed selfBest from already-fetched rows (0 extra reads)
      const mine = entries.find((e) => e.ownerId === user.uid);
      if (mine) {
        const prev = readSelfBest(user.uid);
        writeSelfBest({
          uid: user.uid,
          weightKg: Math.max(prev.weightKg, mine.weightKg),
          realmIndex: Math.max(prev.realmIndex, mine.realmIndex),
          hasServerDoc: true,
          lastSubmitAtMs: prev.lastSubmitAtMs,
        });
      }

      return { entries, fetchedAtMs, fromCache: false };
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    } finally {
      inFlightFetch = null;
    }
  })();

  return inFlightFetch;
}

async function flushPendingSubmit(): Promise<boolean> {
  const payload = pendingSubmit;
  pendingSubmit = null;
  submitTimer = null;
  if (!payload) return false;

  const user = auth.currentUser;
  if (!user || user.uid !== payload.uid) return false;

  const uid = user.uid;
  const path = `leaderboard/${uid}`;
  const docRef = doc(db, 'leaderboard', uid);
  const selfBest = readSelfBest(uid);
  const now = Date.now();

  const beatsWeight = payload.weightKg > selfBest.weightKg;
  const beatsRealm = payload.realmIndex > selfBest.realmIndex;

  if (!beatsWeight && !beatsRealm) return false;
  if (!beatsWeight && now - selfBest.lastSubmitAtMs < REALM_ONLY_COOLDOWN_MS) return false;

  const applyLocalSuccess = (finalWeightKg: number, finalRealmIndex: number, keepFish: boolean) => {
    writeSelfBest({
      uid,
      weightKg: finalWeightKg,
      realmIndex: finalRealmIndex,
      hasServerDoc: true,
      lastSubmitAtMs: Date.now(),
    });
    if (keepFish) {
      patchCachedBoardEntry({
        ownerId: uid,
        displayName: payload.displayName,
        fishName: payload.fishName,
        speciesId: payload.speciesId,
        weightKg: finalWeightKg,
        weightDisplay: formatWeightVi(finalWeightKg),
        rarity: payload.rarity,
        biome: payload.biome as BiomeKind,
        worldSeed: payload.worldSeed,
        realmLabel: payload.realmLabel,
        realmIndex: finalRealmIndex,
        isPublic: true,
        updatedAtMs: Date.now(),
      });
    } else {
      const cached = readCachedBoard();
      const prevRow = cached?.entries.find((e) => e.ownerId === uid);
      if (prevRow) {
        patchCachedBoardEntry({
          ...prevRow,
          displayName: payload.displayName,
          realmLabel: payload.realmLabel,
          realmIndex: finalRealmIndex,
          updatedAtMs: Date.now(),
        });
      }
    }
  };

  // Fast path: if we already know the server doc exists, skip getDoc completely (0 reads, 1 write)
  if (selfBest.hasServerDoc) {
    try {
      const patch: Record<string, unknown> = {
        displayName: payload.displayName,
        realmLabel: payload.realmLabel,
        realmIndex: Math.max(payload.realmIndex, selfBest.realmIndex),
        updatedAt: serverTimestamp(),
      };
      if (beatsWeight) {
        patch.fishName = payload.fishName;
        patch.speciesId = payload.speciesId;
        patch.weightKg = payload.weightKg;
        patch.weightDisplay = payload.weightDisplay;
        patch.rarity = payload.rarity;
        patch.biome = payload.biome;
        patch.worldSeed = payload.worldSeed;
      }
      await updateDoc(docRef, patch);
      applyLocalSuccess(
        Math.max(payload.weightKg, selfBest.weightKg),
        Math.max(payload.realmIndex, selfBest.realmIndex),
        beatsWeight
      );
      return true;
    } catch (err) {
      // Stale local cache (e.g. doc deleted or higher record exists from another device); fall through once to getDoc
      const code = (err as { code?: string })?.code ?? '';
      if (code !== 'not-found' && code !== 'permission-denied') {
        handleFirestoreError(err, OperationType.WRITE, path);
      }
      writeSelfBest({ ...selfBest, hasServerDoc: false });
    }
  }

  try {
    const existingSnap = await getDoc(docRef);
    if (existingSnap.exists()) {
      const data = existingSnap.data();
      const prevWeight = Number(data?.weightKg ?? 0);
      const prevRealm = Number(data?.realmIndex ?? 0);
      const isHeavier = payload.weightKg > prevWeight;
      const isHigherRealm = payload.realmIndex > prevRealm;

      writeSelfBest({
        uid,
        weightKg: prevWeight,
        realmIndex: prevRealm,
        hasServerDoc: true,
        lastSubmitAtMs: selfBest.lastSubmitAtMs,
      });

      if (!isHeavier && !isHigherRealm) {
        return false;
      }
      if (!isHeavier && now - selfBest.lastSubmitAtMs < REALM_ONLY_COOLDOWN_MS) {
        return false;
      }

      const patch: Record<string, unknown> = {
        displayName: payload.displayName,
        realmLabel: payload.realmLabel,
        realmIndex: Math.max(payload.realmIndex, prevRealm),
        updatedAt: serverTimestamp(),
      };
      if (isHeavier) {
        patch.fishName = payload.fishName;
        patch.speciesId = payload.speciesId;
        patch.weightKg = payload.weightKg;
        patch.weightDisplay = payload.weightDisplay;
        patch.rarity = payload.rarity;
        patch.biome = payload.biome;
        patch.worldSeed = payload.worldSeed;
      }
      await updateDoc(docRef, patch);
      applyLocalSuccess(Math.max(payload.weightKg, prevWeight), Math.max(payload.realmIndex, prevRealm), isHeavier);
      return true;
    }

    await setDoc(docRef, {
      ownerId: uid,
      displayName: payload.displayName,
      fishName: payload.fishName,
      speciesId: payload.speciesId,
      weightKg: payload.weightKg,
      weightDisplay: payload.weightDisplay,
      rarity: payload.rarity,
      biome: payload.biome,
      worldSeed: payload.worldSeed,
      realmLabel: payload.realmLabel,
      realmIndex: payload.realmIndex,
      isPublic: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    applyLocalSuccess(payload.weightKg, payload.realmIndex, true);
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function submitLeaderboardRecord(params: {
  displayName: string;
  record: CatchRecord;
  worldSeed: string;
  realmLabel: string;
  realmIndex: number;
}): Promise<boolean> {
  const user = auth.currentUser;
  if (!user) return false;

  const uid = user.uid;
  const safeWeight = Math.min(1e12, Math.max(0.01, Number(params.record.weightKg.toFixed(2))));
  const safeRealmIndex = Math.max(0, Math.min(999999, Math.round(params.realmIndex)));
  const selfBest = readSelfBest(uid);

  // Zero-cost local gate: skip immediately if neither heavier nor higher realm
  if (safeWeight <= selfBest.weightKg && safeRealmIndex <= selfBest.realmIndex) {
    return false;
  }
  if (safeWeight <= selfBest.weightKg && Date.now() - selfBest.lastSubmitAtMs < REALM_ONLY_COOLDOWN_MS) {
    return false;
  }

  const candidate: PendingSubmit = {
    uid,
    displayName: sanitizeText(params.displayName, 32, 'Người câu'),
    fishName: sanitizeText(params.record.species.name, 48, 'Cá'),
    speciesId: sanitizeText(params.record.species.id, 48, 'fish').replace(/[^a-zA-Z0-9_-]/g, '_'),
    weightKg: safeWeight,
    weightDisplay: sanitizeText(formatWeightVi(safeWeight), 32, `${safeWeight} kg`),
    rarity: params.record.species.rarity,
    biome: sanitizeText(params.record.biome, 32, 'ancient_forest'),
    worldSeed: sanitizeText(sanitizeSeed(params.worldSeed), 24, 'SUOI-7K4M').replace(/[^a-zA-Z0-9_-]/g, ''),
    realmLabel: sanitizeText(params.realmLabel, 48, 'Luyện Khí Tầng 1'),
    realmIndex: safeRealmIndex,
  };

  if (!pendingSubmit || pendingSubmit.uid !== uid) {
    pendingSubmit = candidate;
  } else {
    const keepNewFish = candidate.weightKg > pendingSubmit.weightKg;
    pendingSubmit = {
      ...(keepNewFish ? candidate : pendingSubmit),
      displayName: candidate.displayName,
      realmLabel: candidate.realmIndex >= pendingSubmit.realmIndex ? candidate.realmLabel : pendingSubmit.realmLabel,
      realmIndex: Math.max(candidate.realmIndex, pendingSubmit.realmIndex),
    };
  }

  if (submitTimer) clearTimeout(submitTimer);
  submitTimer = setTimeout(() => {
    void flushPendingSubmit().catch(() => {
      // Silently ignore background network/quota errors so gameplay is uninterrupted
    });
  }, SUBMIT_DEBOUNCE_MS);

  return true;
}
