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

function sanitizeText(input: string, maxLen: number, fallback: string): string {
  const s = input.trim().slice(0, maxLen);
  return s.length > 0 ? s : fallback;
}

export async function fetchGlobalLeaderboard(maxItems = 25): Promise<LeaderboardEntry[]> {
  if (!auth.currentUser) return [];
  const path = 'leaderboard';
  try {
    const q = query(
      collection(db, path),
      where('isPublic', '==', true),
      orderBy('weightKg', 'desc'),
      limit(Math.min(50, Math.max(1, maxItems)))
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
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
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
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
  const path = `leaderboard/${uid}`;
  const docRef = doc(db, 'leaderboard', uid);

  const safeWeight = Math.min(1e12, Math.max(0.01, Number(params.record.weightKg.toFixed(2))));
  const payload = {
    ownerId: uid,
    displayName: sanitizeText(params.displayName, 32, 'Người câu'),
    fishName: sanitizeText(params.record.species.name, 48, 'Cá'),
    speciesId: sanitizeText(params.record.species.id, 48, 'fish').replace(/[^a-zA-Z0-9_-]/g, '_'),
    weightKg: safeWeight,
    weightDisplay: sanitizeText(formatWeightVi(safeWeight), 32, `${safeWeight} kg`),
    rarity: params.record.species.rarity,
    biome: sanitizeText(params.record.biome, 32, 'ancient_forest'),
    worldSeed: sanitizeText(sanitizeSeed(params.worldSeed), 24, 'SUOI-7K4M').replace(/[^a-zA-Z0-9_-]/g, ''),
    realmLabel: sanitizeText(params.realmLabel, 48, 'Luyện Khí Tầng 1'),
    realmIndex: Math.max(0, Math.min(999999, Math.round(params.realmIndex))),
    isPublic: true,
  };

  try {
    const existingSnap = await getDoc(docRef);
    if (existingSnap.exists()) {
      const prevWeight = Number(existingSnap.data()?.weightKg ?? 0);
      if (safeWeight <= prevWeight && Number(existingSnap.data()?.realmIndex ?? 0) >= payload.realmIndex) {
        return false;
      }
      await updateDoc(docRef, {
        displayName: payload.displayName,
        fishName: safeWeight > prevWeight ? payload.fishName : String(existingSnap.data()?.fishName ?? payload.fishName),
        speciesId: safeWeight > prevWeight ? payload.speciesId : String(existingSnap.data()?.speciesId ?? payload.speciesId),
        weightKg: Math.max(safeWeight, prevWeight),
        weightDisplay: safeWeight > prevWeight ? payload.weightDisplay : String(existingSnap.data()?.weightDisplay ?? payload.weightDisplay),
        rarity: safeWeight > prevWeight ? payload.rarity : String(existingSnap.data()?.rarity ?? payload.rarity),
        biome: safeWeight > prevWeight ? payload.biome : String(existingSnap.data()?.biome ?? payload.biome),
        worldSeed: safeWeight > prevWeight ? payload.worldSeed : String(existingSnap.data()?.worldSeed ?? payload.worldSeed),
        realmLabel: payload.realmLabel,
        realmIndex: Math.max(payload.realmIndex, Number(existingSnap.data()?.realmIndex ?? 0)),
        updatedAt: serverTimestamp(),
      });
      return true;
    }

    await setDoc(docRef, {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
