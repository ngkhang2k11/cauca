import { FISH_SPECIES } from './fishCatalog';
import type { CompactRpgSave, CultivationPathId, Facing } from './types';

export interface SaveSignatureInput {
  worldSeed: string;
  worldName: string;
  playerX: number;
  playerY: number;
  facing: Facing;
  coins: number;
  rodLevel: number;
  totalCaught: number;
  caughtCounts: Record<string, number>;
  bestWeights: Record<string, number>;
  rpgCompact?: CompactRpgSave;
}

export interface PackedSaveInput extends SaveSignatureInput {
  timeOfDay: number;
}

export interface UnpackedSavePayload extends PackedSaveInput {
  worldSeed: string;
  worldName: string;
  playerX: number;
  playerY: number;
  facing: Facing;
  coins: number;
  rodLevel: number;
  totalCaught: number;
  timeOfDay: number;
  caughtCounts: Record<string, number>;
  bestWeights: Record<string, number>;
  rpgCompact?: CompactRpgSave;
}

const PATH_ORDER: Array<CultivationPathId | null> = [
  null,
  'thuy',
  'moc',
  'hoa',
  'bang',
  'loi',
  'kiem',
  'the',
  'ma',
  'tinh',
  'khong',
];
const PET_ORDER = ['pet_turtle_jade', 'pet_koi_star', 'pet_dragon_azure', 'pet_phoenix_ember'];
const FACING_TO_CHAR: Record<Facing, string> = { up: 'u', down: 'd', left: 'l', right: 'r' };
const CHAR_TO_FACING: Record<string, Facing> = { u: 'up', d: 'down', l: 'left', r: 'right' };

const SPECIES_INDEX = new Map<string, number>();
FISH_SPECIES.forEach((f, i) => SPECIES_INDEX.set(f.id, i));

function sortedEntries(map: Record<string, number>): Array<[string, number]> {
  return Object.keys(map)
    .sort()
    .map((key) => [key, map[key] ?? 0]);
}

function packCompactRpg(rpg?: CompactRpgSave): string {
  if (!rpg) return '';
  const pathIdx = Math.max(0, PATH_ORDER.indexOf(rpg.pathId));
  let petMask = 0;
  for (let i = 0; i < PET_ORDER.length; i++) {
    if (rpg.ownedPets.includes(PET_ORDER[i])) {
      petMask |= 1 << i;
    }
  }
  const activePetIdx = rpg.activePetId ? PET_ORDER.indexOf(rpg.activePetId) + 1 : 0;
  const parts = [
    pathIdx.toString(36),
    Math.max(0, Math.round(rpg.realmIndex)).toString(36),
    Math.max(1, Math.min(9, Math.round(rpg.subStage))).toString(36),
    Math.max(0, Math.round(rpg.xp)).toString(36),
    Math.max(0, Math.min(3, Math.round(rpg.boatLevel))).toString(36),
    Math.max(0, Math.round(rpg.spiritStones)).toString(36),
    Math.max(0, Math.round(rpg.rodShards)).toString(36),
    Math.max(0, Math.round(rpg.secretKeys)).toString(36),
    Math.max(0, Math.round(rpg.duelWins)).toString(36),
    Math.max(0, activePetIdx).toString(36),
    petMask.toString(36),
    Math.max(1, Math.min(100, Math.round(rpg.unlockedRadLevel))).toString(36),
    Math.max(0, Math.min(100, Math.round(rpg.food ?? 100))).toString(36),
    Math.max(1, Math.min(100, Math.round(rpg.hp ?? 100))).toString(36),
  ];
  return parts.join('.');
}

function unpackCompactRpg(raw: string): CompactRpgSave | undefined {
  if (!raw) return undefined;
  const p = raw.split('.');
  if (p.length < 11) return undefined;
  const n = (idx: number, fallback = 0) => {
    const val = parseInt(p[idx] ?? '', 36);
    return Number.isFinite(val) ? val : fallback;
  };
  const pathIdx = n(0, 0);
  const activePetIdx = n(9, 0);
  const petMask = n(10, 0);
  const ownedPets: string[] = [];
  for (let i = 0; i < PET_ORDER.length; i++) {
    if ((petMask & (1 << i)) !== 0) ownedPets.push(PET_ORDER[i]);
  }
  return {
    pathId: PATH_ORDER[pathIdx] ?? null,
    realmIndex: Math.max(0, n(1, 0)),
    subStage: Math.max(1, Math.min(9, n(2, 1))),
    xp: Math.max(0, n(3, 0)),
    boatLevel: Math.max(0, Math.min(3, n(4, 0))),
    spiritStones: Math.max(0, n(5, 0)),
    rodShards: Math.max(0, n(6, 0)),
    secretKeys: Math.max(0, n(7, 0)),
    duelWins: Math.max(0, n(8, 0)),
    activePetId: activePetIdx >= 1 && activePetIdx <= PET_ORDER.length ? PET_ORDER[activePetIdx - 1] : null,
    ownedPets,
    unlockedRadLevel: Math.max(1, Math.min(100, n(11, 1))),
    food: p.length > 12 ? Math.max(0, Math.min(100, n(12, 100))) : 100,
    hp: p.length > 13 ? Math.max(1, Math.min(100, n(13, 100))) : 100,
  };
}

/**
 * Packs an entire save slot (world meta + up to 122 fish species + RPG state)
 * into a single ultra-compact base-36 string (< 1 KiB -> 1 Firestore write unit!).
 * Format: v2|seed|name|x10|y10|facing|coins|rod|totalCaught|time1000|fishList|rpg
 */
export function packSaveBlob(input: PackedSaveInput): string {
  const safeName = input.worldName.replace(/\|/g, ' ').trim().slice(0, 40) || `Hồ ${input.worldSeed}`;
  const x10 = Math.round(input.playerX * 10);
  const y10 = Math.round(input.playerY * 10);
  const t1000 = Math.max(0, Math.min(1000, Math.round(input.timeOfDay * 1000)));
  const coins = Math.max(0, Math.min(1e15, Math.round(input.coins)));
  const rod = Math.max(1, Math.min(8, Math.round(input.rodLevel)));
  const total = Math.max(0, Math.min(1000000, Math.round(input.totalCaught)));

  const fishItems: string[] = [];
  const ids = new Set([...Object.keys(input.caughtCounts || {}), ...Object.keys(input.bestWeights || {})]);
  const sortedIndices = [...ids]
    .map((id) => ({ id, idx: SPECIES_INDEX.get(id) ?? -1 }))
    .filter((item) => item.idx >= 0)
    .sort((a, b) => a.idx - b.idx);

  let prevIdx = -1;
  for (const { id, idx } of sortedIndices) {
    const count = Math.max(0, Math.min(100000, Math.round(input.caughtCounts[id] ?? 0)));
    const w = Math.max(0, Math.min(1e12, input.bestWeights[id] ?? 0));
    if (count === 0 && w === 0) continue;
    const delta = idx - prevIdx;
    prevIdx = idx;
    // Omit delta when it is 1 (consecutive species) to save ~240+ bytes across species!
    const deltaTok = delta === 1 ? '' : delta.toString(36);
    const countTok = count === 1 ? '' : count.toString(36);
    let weightTok: string;
    if (w <= 25000) {
      weightTok = Math.round(w * 100).toString(36);
    } else {
      // Compact rounded integer base-36 token for huge Tỉ Cân weights (>25,000 kg up to 1e12 kg!)
      weightTok = `k${Math.round(w).toString(36)}`;
    }
    fishItems.push(`${deltaTok}.${countTok}.${weightTok}`);
  }

  return [
    'v2',
    input.worldSeed,
    safeName,
    x10.toString(36),
    y10.toString(36),
    FACING_TO_CHAR[input.facing] ?? 'r',
    coins.toString(36),
    rod.toString(36),
    total.toString(36),
    t1000.toString(36),
    fishItems.join(','),
    packCompactRpg(input.rpgCompact),
  ].join('|');
}

/**
 * Unpacks a v2 base-36 save blob back into full structured SaveSlotData fields.
 */
export function unpackSaveBlob(blob: string): UnpackedSavePayload | null {
  if (!blob || !blob.startsWith('v2|')) return null;
  const parts = blob.split('|');
  if (parts.length < 11) return null;

  const parseB36 = (s: string | undefined, fallback = 0): number => {
    const v = parseInt(s ?? '', 36);
    return Number.isFinite(v) ? v : fallback;
  };

  const caughtCounts: Record<string, number> = {};
  const bestWeights: Record<string, number> = {};
  const fishRaw = parts[10] ?? '';
  if (fishRaw) {
    let curIdx = -1;
    for (const token of fishRaw.split(',')) {
      if (!token) continue;
      const seg = token.split('.');
      const delta = seg[0] === '' ? 1 : parseB36(seg[0], 1);
      curIdx += delta;
      const species = FISH_SPECIES[curIdx];
      if (!species) continue;
      const count = seg[1] === '' ? 1 : parseB36(seg[1], 0);
      const rawW = seg[2] ?? '0';
      const weightKg = rawW.startsWith('k')
        ? Math.max(0, Math.min(1e12, parseB36(rawW.slice(1), 0)))
        : Number((parseB36(rawW, 0) / 100).toFixed(2));
      if (count > 0) caughtCounts[species.id] = count;
      if (weightKg > 0) bestWeights[species.id] = weightKg;
    }
  }

  return {
    worldSeed: parts[1] || 'SUOI-7K4M',
    worldName: parts[2] || `Hồ ${parts[1] || 'SUOI-7K4M'}`,
    playerX: Number((parseB36(parts[3], 65) / 10).toFixed(1)),
    playerY: Number((parseB36(parts[4], 145) / 10).toFixed(1)),
    facing: CHAR_TO_FACING[parts[5] ?? 'r'] ?? 'right',
    coins: Math.max(0, Math.min(1e15, parseB36(parts[6], 0))),
    rodLevel: Math.max(1, Math.min(8, parseB36(parts[7], 1))),
    totalCaught: Math.max(0, Math.min(1000000, parseB36(parts[8], 0))),
    timeOfDay: Math.max(0, Math.min(1, parseB36(parts[9], 280) / 1000)),
    caughtCounts,
    bestWeights,
    rpgCompact: unpackCompactRpg(parts[11] ?? ''),
  };
}

export function utf8ByteLength(text: string): number {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(text).length;
  }
  return text.length;
}

/**
 * Deterministic fingerprint for a save payload.
 * Rounds position to 0.5 tile and ignores volatile timeOfDay drift so
 * pressing Save repeatedly without real progress skips redundant Firestore writes.
 */
export function buildSaveSignature(input: SaveSignatureInput): string {
  const rx = Math.round(input.playerX * 2) / 2;
  const ry = Math.round(input.playerY * 2) / 2;
  return JSON.stringify({
    s: input.worldSeed,
    n: input.worldName.trim(),
    x: rx,
    y: ry,
    f: input.facing,
    c: Math.round(input.coins),
    r: Math.round(input.rodLevel),
    t: Math.round(input.totalCaught),
    cc: sortedEntries(input.caughtCounts),
    bw: sortedEntries(input.bestWeights),
    g: packCompactRpg(input.rpgCompact),
  });
}

/**
 * Packs multiple WebRTC ICE candidates into minimal JSON array payloads
 * under Firestore's 12,000-byte signal limit to slash read/write/delete ops.
 */
export function chunkIceCandidates(
  candidates: RTCIceCandidateInit[],
  maxPayloadBytes = 11500
): string[] {
  const chunks: string[] = [];
  let current: RTCIceCandidateInit[] = [];

  for (const cand of candidates) {
    const next = [...current, cand];
    const encoded = JSON.stringify(next);
    if (encoded.length <= maxPayloadBytes) {
      current = next;
    } else if (current.length > 0) {
      chunks.push(JSON.stringify(current));
      const single = JSON.stringify([cand]);
      if (single.length <= maxPayloadBytes) {
        current = [cand];
      } else {
        current = [];
      }
    }
  }

  if (current.length > 0) {
    chunks.push(JSON.stringify(current));
  }
  return chunks;
}

/**
 * Parses either a batched JSON array of ICE candidates or a legacy single candidate object.
 */
export function parseIcePayload(payload: string): RTCIceCandidateInit[] {
  const parsed = JSON.parse(payload) as unknown;
  if (Array.isArray(parsed)) {
    return parsed.filter(
      (item): item is RTCIceCandidateInit => typeof item === 'object' && item !== null
    );
  }
  if (typeof parsed === 'object' && parsed !== null) {
    return [parsed as RTCIceCandidateInit];
  }
  return [];
}
