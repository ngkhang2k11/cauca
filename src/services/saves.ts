import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { clampCoord, sanitizeCaughtMap } from '../game/fishingLogic';
import { sanitizeSeed } from '../game/rng';
import { buildSaveSignature, packSaveBlob, unpackSaveBlob, utf8ByteLength } from '../game/syncHelpers';
import type { Facing, SaveSlotData } from '../game/types';
import { OperationType, auth, db, handleFirestoreError } from './firebase';

export const SAVE_SLOT_IDS: SaveSlotData['slotId'][] = ['slot-1', 'slot-2', 'slot-3'];
const LOCAL_KEY_PREFIX = 'suoi_lang_save_';
const CLOUD_CACHE_PREFIX = 'suoi_lang_cloud_cache_';
const CLOUD_CACHE_TTL_MS = 15 * 60 * 1000;

export type SlotMap = Record<SaveSlotData['slotId'], SaveSlotData | null>;

export interface SaveCloudResult extends SaveSlotData {
  skippedWrite?: boolean;
}

interface CloudCacheEntry {
  cachedAtMs: number;
  slots: SlotMap;
}

// Tracks which slots are already known to exist in Firestore so saves avoid an extra getDoc read.
const knownCloudSlots = new Set<string>();
const lastSavedSignatures = new Map<string, string>();

function slotKey(uid: string, slotId: SaveSlotData['slotId']): string {
  return `${uid}:${slotId}`;
}

function emptySlotMap(): SlotMap {
  return {
    'slot-1': null,
    'slot-2': null,
    'slot-3': null,
  };
}

function normalizeFacing(v: unknown): Facing {
  if (v === 'up' || v === 'down' || v === 'left' || v === 'right') return v;
  return 'right';
}

function normalizeWorldName(raw: string, seed: string): string {
  const trimmed = raw.trim().slice(0, 40);
  return trimmed.length > 0 ? trimmed : `Thế giới ${seed}`;
}

function hydrateSlot(
  id: SaveSlotData['slotId'],
  raw: Partial<SaveSlotData>,
  ownerId: string,
  source: 'cloud' | 'local',
  savedAtMs: number
): SaveSlotData {
  const cleanSeed = sanitizeSeed(String(raw.worldSeed ?? 'SUOI-7K4M'));
  return {
    slotId: id,
    ownerId,
    worldSeed: cleanSeed,
    worldName: normalizeWorldName(String(raw.worldName ?? ''), cleanSeed),
    playerX: clampCoord(Number(raw.playerX ?? 6.5)),
    playerY: clampCoord(Number(raw.playerY ?? 14.5)),
    facing: normalizeFacing(raw.facing),
    coins: Math.max(0, Math.min(1e15, Math.round(Number(raw.coins ?? 0)))),
    rodLevel: Math.max(1, Math.min(8, Math.round(Number(raw.rodLevel ?? 1)))),
    totalCaught: Math.max(0, Math.round(Number(raw.totalCaught ?? 0))),
    timeOfDay: Math.max(0, Math.min(1, Number(raw.timeOfDay ?? 0.28))),
    caughtCounts: sanitizeCaughtMap((raw.caughtCounts ?? {}) as Record<string, number>, false),
    bestWeights: sanitizeCaughtMap((raw.bestWeights ?? {}) as Record<string, number>, true),
    rpgCompact: raw.rpgCompact,
    packedBytes: raw.packedBytes,
    savedAtMs,
    source,
  };
}

function registerKnownSlots(uid: string, slots: SlotMap): void {
  for (const id of SAVE_SLOT_IDS) {
    const key = slotKey(uid, id);
    const slot = slots[id];
    if (slot) {
      knownCloudSlots.add(key);
      lastSavedSignatures.set(key, buildSaveSignature(slot));
    } else {
      knownCloudSlots.delete(key);
      lastSavedSignatures.delete(key);
    }
  }
}

function readCloudCache(uid: string): CloudCacheEntry | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(`${CLOUD_CACHE_PREFIX}${uid}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CloudCacheEntry>;
    if (typeof parsed.cachedAtMs !== 'number' || !parsed.slots) return null;
    const slots = emptySlotMap();
    for (const id of SAVE_SLOT_IDS) {
      const item = parsed.slots[id];
      if (item && item.worldSeed) {
        slots[id] = hydrateSlot(id, item, uid, 'cloud', Number(item.savedAtMs ?? parsed.cachedAtMs));
      }
    }
    return { cachedAtMs: parsed.cachedAtMs, slots };
  } catch {
    return null;
  }
}

function writeCloudCache(uid: string, slots: SlotMap): void {
  if (typeof localStorage === 'undefined') return;
  try {
    const entry: CloudCacheEntry = {
      cachedAtMs: Date.now(),
      slots,
    };
    localStorage.setItem(`${CLOUD_CACHE_PREFIX}${uid}`, JSON.stringify(entry));
  } catch {
    // ignore storage quota errors
  }
}

export function clearCloudSlotCache(uid: string): void {
  for (const id of SAVE_SLOT_IDS) {
    const key = slotKey(uid, id);
    knownCloudSlots.delete(key);
    lastSavedSignatures.delete(key);
  }
  if (typeof localStorage !== 'undefined') {
    localStorage.removeItem(`${CLOUD_CACHE_PREFIX}${uid}`);
  }
}

export function loadLocalSlots(): SlotMap {
  const result = emptySlotMap();
  if (typeof localStorage === 'undefined') return result;
  for (const id of SAVE_SLOT_IDS) {
    try {
      const raw = localStorage.getItem(`${LOCAL_KEY_PREFIX}${id}`);
      if (!raw) continue;
      if (raw.startsWith('v2|')) {
        const unpacked = unpackSaveBlob(raw);
        if (unpacked) {
          result[id] = hydrateSlot(id, { ...unpacked, packedBytes: utf8ByteLength(raw) }, 'local', 'local', Date.now());
        }
        continue;
      }
      const parsed = JSON.parse(raw) as Partial<SaveSlotData> & { blob?: string };
      if (typeof parsed.blob === 'string') {
        const unpacked = unpackSaveBlob(parsed.blob);
        if (unpacked) {
          result[id] = hydrateSlot(
            id,
            { ...unpacked, packedBytes: utf8ByteLength(parsed.blob) },
            'local',
            'local',
            Number(parsed.savedAtMs ?? Date.now())
          );
        }
        continue;
      }
      if (!parsed.worldSeed) continue;
      result[id] = hydrateSlot(id, parsed, 'local', 'local', Number(parsed.savedAtMs ?? Date.now()));
    } catch {
      // ignore corrupted local entry
    }
  }
  return result;
}

export function saveLocalSlot(
  slotId: SaveSlotData['slotId'],
  data: Omit<SaveSlotData, 'slotId' | 'ownerId' | 'savedAtMs' | 'source'>
): SaveSlotData {
  const blob = packSaveBlob(data);
  const packedBytes = utf8ByteLength(blob);
  const slot = hydrateSlot(slotId, { ...data, packedBytes }, 'local', 'local', Date.now());
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(`${LOCAL_KEY_PREFIX}${slotId}`, JSON.stringify({ blob, savedAtMs: slot.savedAtMs }));
  }
  return slot;
}

export function deleteLocalSlot(slotId: SaveSlotData['slotId']): void {
  if (typeof localStorage !== 'undefined') {
    localStorage.removeItem(`${LOCAL_KEY_PREFIX}${slotId}`);
  }
}

export async function loadCloudSlots(uid: string, forceRefresh = false): Promise<SlotMap> {
  if (!forceRefresh) {
    const cached = readCloudCache(uid);
    if (cached && Date.now() - cached.cachedAtMs < CLOUD_CACHE_TTL_MS) {
      registerKnownSlots(uid, cached.slots);
      return cached.slots;
    }
  }

  const result = emptySlotMap();
  const path = `users/${uid}/saves`;
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(3));
    const snap = await getDocs(q);
    for (const d of snap.docs) {
      const id = d.id as SaveSlotData['slotId'];
      if (!SAVE_SLOT_IDS.includes(id)) continue;
      const data = d.data() as Record<string, unknown>;
      const updatedTs = data.updatedAt instanceof Timestamp ? data.updatedAt.toMillis() : Date.now();
      if (typeof data.blob === 'string') {
        const unpacked = unpackSaveBlob(data.blob);
        if (unpacked) {
          result[id] = hydrateSlot(id, { ...unpacked, packedBytes: utf8ByteLength(data.blob) }, uid, 'cloud', updatedTs);
          continue;
        }
      }
      // Backward compatibility for legacy uncompressed save docs
      result[id] = hydrateSlot(id, data as Partial<SaveSlotData>, uid, 'cloud', updatedTs);
    }
    registerKnownSlots(uid, result);
    writeCloudCache(uid, result);
    return result;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

/**
 * Saves an entire world + 122 fish species + RPG state in a single packed base-36 `blob` string
 * (typically ~250–850 bytes -> 1 Firestore write unit total!).
 * Skips redundant writes entirely if meaningful state hasn't changed.
 */
export async function saveCloudSlot(
  slotId: SaveSlotData['slotId'],
  data: Omit<SaveSlotData, 'slotId' | 'ownerId' | 'savedAtMs' | 'source'>
): Promise<SaveCloudResult> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Bạn cần vào bằng thiết bị hoặc đăng nhập Google để lưu lên đám mây.');
  }

  const key = slotKey(uid, slotId);
  const path = `users/${uid}/saves/${slotId}`;
  const docRef = doc(db, 'users', uid, 'saves', slotId);
  const cleanSeed = sanitizeSeed(data.worldSeed);
  const payload = {
    worldSeed: cleanSeed,
    worldName: normalizeWorldName(data.worldName, cleanSeed),
    playerX: clampCoord(data.playerX),
    playerY: clampCoord(data.playerY),
    facing: normalizeFacing(data.facing),
    coins: Math.max(0, Math.min(1e15, Math.round(data.coins))),
    rodLevel: Math.max(1, Math.min(8, Math.round(data.rodLevel))),
    totalCaught: Math.max(0, Math.min(1000000, Math.round(data.totalCaught))),
    timeOfDay: Math.max(0, Math.min(1, Number(data.timeOfDay.toFixed(4)))),
    caughtCounts: sanitizeCaughtMap(data.caughtCounts, false),
    bestWeights: sanitizeCaughtMap(data.bestWeights, true),
    rpgCompact: data.rpgCompact,
  };

  // Skip redundant cloud write when meaningful progress hasn't changed.
  const nextSignature = buildSaveSignature(payload);
  const cached = readCloudCache(uid);
  const existingCached = cached?.slots[slotId] ?? null;
  if (lastSavedSignatures.get(key) === nextSignature && existingCached) {
    saveLocalSlot(slotId, payload);
    return {
      ...existingCached,
      timeOfDay: payload.timeOfDay,
      skippedWrite: true,
    };
  }

  const blob = packSaveBlob(payload);
  const packedBytes = utf8ByteLength(blob);
  const writePayload = {
    blob,
    updatedAt: serverTimestamp(),
  };

  try {
    if (knownCloudSlots.has(key)) {
      try {
        await updateDoc(docRef, writePayload);
      } catch (updateErr) {
        const code = typeof updateErr === 'object' && updateErr && 'code' in updateErr ? String(updateErr.code) : '';
        if (code === 'not-found') {
          await setDoc(docRef, {
            slotId,
            ownerId: uid,
            ...writePayload,
            createdAt: serverTimestamp(),
          });
        } else {
          throw updateErr;
        }
      }
    } else {
      try {
        await setDoc(docRef, {
          slotId,
          ownerId: uid,
          ...writePayload,
          createdAt: serverTimestamp(),
        });
      } catch (createErr) {
        const code = typeof createErr === 'object' && createErr && 'code' in createErr ? String(createErr.code) : '';
        if (code === 'permission-denied' || code === 'already-exists') {
          await updateDoc(docRef, writePayload);
        } else {
          throw createErr;
        }
      }
    }

    const savedSlot: SaveSlotData = {
      slotId,
      ownerId: uid,
      ...payload,
      packedBytes,
      savedAtMs: Date.now(),
      source: 'cloud',
    };

    knownCloudSlots.add(key);
    lastSavedSignatures.set(key, nextSignature);
    saveLocalSlot(slotId, payload);

    const nextCache = cached?.slots ?? emptySlotMap();
    nextCache[slotId] = savedSlot;
    writeCloudCache(uid, nextCache);

    return savedSlot;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCloudSlot(slotId: SaveSlotData['slotId']): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const key = slotKey(uid, slotId);
  const cached = readCloudCache(uid);
  const existsOnCloud = knownCloudSlots.has(key) || Boolean(cached?.slots[slotId]);

  if (!existsOnCloud) {
    deleteLocalSlot(slotId);
    return;
  }

  const path = `users/${uid}/saves/${slotId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'saves', slotId));
    knownCloudSlots.delete(key);
    lastSavedSignatures.delete(key);
    deleteLocalSlot(slotId);
    if (cached) {
      cached.slots[slotId] = null;
      writeCloudCache(uid, cached.slots);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
