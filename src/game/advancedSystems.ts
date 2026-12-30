import { hash2D, hashSeed } from './rng';
import { getRealm } from './cultivation';
import { TOURNAMENT_RIVALS } from './tournament';
import type {
  AuctionLot,
  CultivationPathId,
  DuelState,
  FishBagEntry,
  FishSkillCast,
  MutantFishRecord,
  PetCompanion,
  PondFishSlot,
  RelicLootRecord,
  RoamingAiMaster,
  RpgState,
  SkillDefinition,
  TribulationState,
  WeatherDef,
  WeatherKind,
  WorldLayer,
} from './types';

export const WEATHER_LIST: WeatherDef[] = [
  {
    kind: 'clear',
    label: 'Quang Đãng',
    rareMult: 1.0,
    xpMult: 1.0,
    biteSpeedMult: 1.0,
    relicMult: 1.0,
    overlayColor: 'rgba(0,0,0,0)',
    description: 'Mặt nước yên ả, thích hợp câu thư giãn.',
  },
  {
    kind: 'mist',
    label: 'Sương Mù Huyền Ảo',
    rareMult: 1.38,
    xpMult: 1.15,
    biteSpeedMult: 0.9,
    relicMult: 1.45,
    overlayColor: 'rgba(205, 224, 218, 0.22)',
    description: 'Cá ẩn và dị vật cổ dễ trồi lên mặt nước.',
  },
  {
    kind: 'meteor',
    label: 'Mưa Sao Băng',
    rareMult: 1.65,
    xpMult: 1.55,
    biteSpeedMult: 0.82,
    relicMult: 1.9,
    overlayColor: 'rgba(28, 34, 68, 0.24)',
    description: 'Linh khí tinh tú đổ xuống: +65% cá hiếm & +55% Tu Vi!',
  },
  {
    kind: 'eclipse',
    label: 'Nhật Thực Linh Triều',
    rareMult: 2.15,
    xpMult: 1.9,
    biteSpeedMult: 0.78,
    relicMult: 2.4,
    overlayColor: 'rgba(32, 12, 24, 0.36)',
    description: 'Thuỷ quái cổ đại xuất hiện hàng loạt, x2.15 tỉ lệ cá hiếm!',
  },
  {
    kind: 'rad_storm',
    label: 'Bão Linh Khí Phóng Xạ',
    rareMult: 1.95,
    xpMult: 2.1,
    biteSpeedMult: 0.84,
    relicMult: 2.2,
    overlayColor: 'rgba(48, 88, 18, 0.24)',
    description: 'Tu Vi nhân đôi, dễ đột biến cá & rơi mảnh cần thần!',
  },
];

export function getWeatherDef(kind: WeatherKind): WeatherDef {
  return WEATHER_LIST.find((w) => w.kind === kind) ?? WEATHER_LIST[0];
}

export function pickNextWeather(current: WeatherKind, rand: () => number = Math.random): WeatherKind {
  const pool = WEATHER_LIST.filter((w) => w.kind !== current);
  const r = rand();
  if (r < 0.34) return 'clear';
  if (r < 0.56) return 'mist';
  if (r < 0.74) return 'meteor';
  if (r < 0.88) return 'rad_storm';
  return pool[Math.floor(rand() * pool.length)]?.kind ?? 'eclipse';
}

export const CULTIVATION_SKILLS: Record<CultivationPathId, SkillDefinition> = {
  thuy: {
    pathId: 'thuy',
    name: 'Thủy Màn Hộ Thể',
    cooldownSec: 7.5,
    tensionDrop: 0.42,
    progressBoost: 0.14,
    stunSec: 1.2,
    staminaGain: 4,
    vfxColor: '#38bdf8',
    vfxKind: 'vortex',
    description: 'Xả 42% độ căng dây & hoá giải xoáy nước.',
  },
  moc: {
    pathId: 'moc',
    name: 'Thanh Mộc Triền Nhiễu',
    cooldownSec: 8,
    tensionDrop: 0.24,
    progressBoost: 0.16,
    stunSec: 2.2,
    staminaGain: 12,
    vfxColor: '#4ade80',
    vfxKind: 'vines',
    description: 'Trói cá 2.2s, kéo +16% tiến độ & hồi 12 thể lực.',
  },
  hoa: {
    pathId: 'hoa',
    name: 'Xích Viêm Phá Giáp',
    cooldownSec: 7,
    tensionDrop: 0.12,
    progressBoost: 0.28,
    stunSec: 1.0,
    staminaGain: 0,
    vfxColor: '#fb7185',
    vfxKind: 'fire',
    description: 'Đốt cháy giáp vảy cá, kéo bật +28% tiến độ ngay!',
  },
  bang: {
    pathId: 'bang',
    name: 'Huyền Băng Phong Ấn',
    cooldownSec: 8.5,
    tensionDrop: 0.2,
    progressBoost: 0.12,
    stunSec: 4.2,
    staminaGain: 0,
    vfxColor: '#bae6fd',
    vfxKind: 'frost',
    description: 'Đóng băng hoàn toàn nhịp quẫy cá trong 4.2 giây.',
  },
  loi: {
    pathId: 'loi',
    name: 'Lôi Đình Trảm Ngư',
    cooldownSec: 7.5,
    tensionDrop: 0.28,
    progressBoost: 0.2,
    stunSec: 2.8,
    staminaGain: 2,
    vfxColor: '#c084fc',
    vfxKind: 'lightning',
    description: 'Giật sét làm choáng 2.8s, xả căng dây & +20% tiến độ.',
  },
  kiem: {
    pathId: 'kiem',
    name: 'Vạn Kiếm Trảm Lãng',
    cooldownSec: 6.5,
    tensionDrop: 0.2,
    progressBoost: 0.32,
    stunSec: 1.6,
    staminaGain: 0,
    vfxColor: '#f87171',
    vfxKind: 'sword',
    description: 'Chém 3 đường kiếm khí cắt nước, kéo vọt +32% tiến độ!',
  },
  the: {
    pathId: 'the',
    name: 'Kim Thân Chấn Hải',
    cooldownSec: 8,
    tensionDrop: 0.55,
    progressBoost: 0.18,
    stunSec: 2.0,
    staminaGain: 16,
    vfxColor: '#fbbf24',
    vfxKind: 'titan',
    description: 'Xả tới 55% độ căng dây & hồi 16 thể lực tức thì.',
  },
  ma: {
    pathId: 'ma',
    name: 'U Minh Phệ Hồn',
    cooldownSec: 7,
    tensionDrop: 0.1,
    progressBoost: 0.38,
    stunSec: 2.4,
    staminaGain: 6,
    vfxColor: '#a855f7',
    vfxKind: 'shadow',
    description: 'Bùng nổ ma khí kéo +38% tiến độ và làm cá hoảng loạn!',
  },
  tinh: {
    pathId: 'tinh',
    name: 'Tinh Hà Vẫn Lạc',
    cooldownSec: 8.5,
    tensionDrop: 0.3,
    progressBoost: 0.26,
    stunSec: 3.0,
    staminaGain: 10,
    vfxColor: '#60a5fa',
    vfxKind: 'star',
    description: 'Gọi mưa sao rơi giáng xuống cá, choáng 3.0s & +26% tiến độ.',
  },
  khong: {
    pathId: 'khong',
    name: 'Hư Không Thuấn Di',
    cooldownSec: 7,
    tensionDrop: 0.36,
    progressBoost: 0.3,
    stunSec: 2.6,
    staminaGain: 8,
    vfxColor: '#2dd4bf',
    vfxKind: 'void',
    description: 'Thu ngắn không gian nước, kéo vọt +30% & xả 36% căng dây.',
  },
};

export const PET_COMPANIONS: PetCompanion[] = [
  {
    id: 'pet_turtle_jade',
    name: 'Tiểu Huyền Quy Ngọc',
    color: '#2d8a68',
    glowColor: 'rgba(66, 214, 152, 0.5)',
    powerBonus: 1.25,
    rareBonus: 0.18,
    xpBonus: 1.15,
    description: 'Rùa ngọc cổ bơi theo: +25% lực, +18% cá hiếm, +15% Tu Vi.',
  },
  {
    id: 'pet_koi_star',
    name: 'Tinh Hà Cẩm Lý',
    color: '#f29f3d',
    glowColor: 'rgba(255, 198, 92, 0.55)',
    powerBonus: 1.35,
    rareBonus: 0.32,
    xpBonus: 1.25,
    description: 'Cá chép sao băng nhỏ: +35% lực, +32% cá hiếm, +25% Tu Vi.',
  },
  {
    id: 'pet_dragon_azure',
    name: 'Ấu Long Thanh Hải',
    color: '#3a88d8',
    glowColor: 'rgba(104, 186, 255, 0.6)',
    powerBonus: 2.1,
    rareBonus: 0.45,
    xpBonus: 1.6,
    description: 'Rồng con Đông Hải: x2.1 lực câu, +45% cá hiếm & +60% Tu Vi!',
  },
  {
    id: 'pet_phoenix_ember',
    name: 'Xích Diệm Linh Điểu',
    color: '#d9483b',
    glowColor: 'rgba(255, 114, 72, 0.62)',
    powerBonus: 3.4,
    rareBonus: 0.5,
    xpBonus: 2.1,
    description: 'Linh điểu thượng cổ: x3.4 lực câu, +50% hiếm & x2.1 Tu Vi!',
  },
];

export function getPetById(id: string | null): PetCompanion | null {
  if (!id) return null;
  return PET_COMPANIONS.find((p) => p.id === id) ?? null;
}

export function getSkillForPath(pathId: CultivationPathId | null): SkillDefinition {
  return CULTIVATION_SKILLS[pathId ?? 'thuy'];
}

export function rollFishSkillCast(rarity: string, isRadiation: boolean, rand: () => number = Math.random): FishSkillCast | null {
  const chance = isRadiation ? 0.85 : rarity === 'legendary' ? 0.78 : rarity === 'epic' ? 0.6 : rarity === 'rare' ? 0.38 : 0.08;
  if (rand() > chance) return null;
  if (isRadiation && rand() < 0.55) {
    return { id: 'rad_beam', name: 'Tia Phóng Xạ Hút Lực', remainingSec: 3.0, tensionPush: 0.14, pullSlow: 0.68 };
  }
  const pick = rand();
  if (pick < 0.34) {
    return { id: 'whirlpool', name: 'Xoáy Nước Ngược Dòng', remainingSec: 2.8, tensionPush: 0.18, pullSlow: 0.78 };
  }
  if (pick < 0.68) {
    return { id: 'frost_bobber', name: 'Hàn Triều Đóng Băng', remainingSec: 3.2, tensionPush: 0.08, pullSlow: 0.62 };
  }
  return { id: 'iron_scale', name: 'Giáp Vảy Kim Cương', remainingSec: 3.4, tensionPush: 0.1, pullSlow: 0.54 };
}

export function rollRelicLoot(
  weather: WeatherKind,
  isHiddenOrSecret: boolean,
  rand: () => number = Math.random
): RelicLootRecord | null {
  const wDef = getWeatherDef(weather);
  const baseChance = (isHiddenOrSecret ? 0.32 : 0.13) * wDef.relicMult;
  if (rand() > Math.min(0.65, baseChance)) return null;

  const r = rand();
  if (r < 0.36) {
    return { kind: 'chest', name: 'Rương Cổ Ngư', detail: 'Chứa nhiều xu & linh thạch cổ.' };
  }
  if (r < 0.62) {
    return { kind: 'scroll', name: 'Ngọc Giản Công Pháp', detail: 'Ẩn chứa Tu Vi tinh thuần.' };
  }
  if (r < 0.8) {
    return { kind: 'rod_shard', name: 'Mảnh Cần Thần', detail: '+18% sức mạnh câu vĩnh viễn!' };
  }
  if (r < 0.92) {
    return { kind: 'secret_realm_key', name: 'Lệnh Bài Bí Cảnh', detail: 'Mở cổng vào Bí Cảnh Ngầm!' };
  }
  return { kind: 'pet_egg', name: 'Trứng Linh Thú Cổ', detail: 'Ấp nở Thần Thú con đi theo bạn!' };
}

export function getLiveBaitBonus(rpg: RpgState): { rareLift: number; weightMult: number; powerReqMult: number } {
  const bait = rpg.liveBait;
  if (!bait || bait.charges <= 0) return { rareLift: 1, weightMult: 1, powerReqMult: 1 };
  const rarityBoost =
    bait.rarity === 'legendary' ? 2.6 : bait.rarity === 'epic' ? 2.1 : bait.rarity === 'rare' ? 1.65 : bait.rarity === 'uncommon' ? 1.35 : 1.18;
  const weightBoost = 1 + Math.min(1.6, bait.weightKg * 0.06);
  return { rareLift: rarityBoost, weightMult: weightBoost, powerReqMult: 1 };
}

const MUTANT_PREFIXES = ['Thái Cổ', 'Hư Không', 'Tinh Hà', 'Xích Lôi', 'Huyền Băng', 'Ngọc Diệp', 'Phóng Xạ'];
const MUTANT_SUFFIXES = ['Long Ảnh', 'Thủy Vương', 'Linh Tước', 'Huyền Giáp', 'Dạ Quang', 'Bất Diệt'];
const MUTANT_TRAITS = ['+45% Tu Vi khi ngắm', 'Tăng sinh linh thạch', 'Hào quang hộ thể', 'Đột biến cực hiếm', 'Huyết mạch thượng cổ'];

export function breedMutantFish(parentA: PondFishSlot, parentB: PondFishSlot, seedText: string, index: number): MutantFishRecord {
  const s = hashSeed(`${seedText}:${parentA.speciesId}:${parentB.speciesId}:${index}`);
  const r1 = hash2D(index, 17, s);
  const r2 = hash2D(index, 31, s);
  const r3 = hash2D(index, 53, s);
  const prefix = MUTANT_PREFIXES[Math.floor(r1 * MUTANT_PREFIXES.length)];
  const suffix = MUTANT_SUFFIXES[Math.floor(r2 * MUTANT_SUFFIXES.length)];
  const baseWeight = (parentA.weightKg + parentB.weightKg) * (0.95 + r3 * 0.9);
  const weightKg = Number(Math.max(0.5, baseWeight).toFixed(2));
  const powerRating = Math.round(weightKg * 42 * (1 + r1 * 2.5));
  const valueCoins = Math.round(powerRating * 14);
  const trait = MUTANT_TRAITS[Math.floor(r3 * MUTANT_TRAITS.length)];
  return {
    uid: `mut_${Date.now()}_${index}`,
    name: `${prefix} ${parentA.name.replace(/^Cá\s+/i, '')} · ${suffix}`,
    parents: [parentA.name, parentB.name],
    color: parentA.color,
    accentColor: parentB.color,
    weightKg,
    powerRating,
    valueCoins,
    trait,
  };
}

export function createTribulation(targetRealmIndex: number): TribulationState {
  return {
    active: true,
    targetRealmIndex,
    remainingSec: 45,
    durationSec: 45,
    caughtFish: false,
    strikesDodged: 0,
    bolts: [],
  };
}

export function createAuctionSession(seedText: string, bucket: number): AuctionLot[] {
  const s = hashSeed(`${seedText}:auc:${bucket}`);
  const r = (i: number) => hash2D(i, bucket, s);
  const petPick = PET_COMPANIONS[Math.floor(r(3) * PET_COMPANIONS.length)];
  return [
    {
      id: `auc_shards_${bucket}`,
      name: 'Hộp 3 Mảnh Cần Thần Cổ',
      kind: 'rod_shards',
      description: 'Tăng vĩnh viễn +54% sức mạnh kéo cá trên mọi hồ.',
      currentBid: 260,
      bidderName: 'Khởi điểm',
      playerIsHighest: false,
      remainingSec: 70,
      sold: false,
      rewardValue: '3',
    },
    {
      id: `auc_key_${bucket}`,
      name: '2 Lệnh Bài Bí Cảnh Ngầm',
      kind: 'secret_key',
      description: 'Mở ngay 2 lượt vào Bí Cảnh Tiên Hồ toàn cá hiếm & huyền thoại.',
      currentBid: 340,
      bidderName: 'Khởi điểm',
      playerIsHighest: false,
      remainingSec: 85,
      sold: false,
      rewardValue: '2',
    },
    {
      id: `auc_pet_${bucket}`,
      name: `Trứng ${petPick.name}`,
      kind: 'pet_egg',
      description: petPick.description,
      currentBid: 620,
      bidderName: 'Khởi điểm',
      playerIsHighest: false,
      remainingSec: 100,
      sold: false,
      rewardValue: petPick.id,
    },
  ];
}

export function tickAuctionLots(lots: AuctionLot[], dt: number, rand: () => number = Math.random): AuctionLot[] {
  return lots.map((lot) => {
    if (lot.sold) return lot;
    const remainingSec = Math.max(0, lot.remainingSec - dt);
    let currentBid = lot.currentBid;
    let bidderName = lot.bidderName;
    let playerIsHighest = lot.playerIsHighest;

    if (remainingSec > 4 && rand() < dt * 0.22) {
      const rival = TOURNAMENT_RIVALS[Math.floor(rand() * TOURNAMENT_RIVALS.length)];
      const bump = Math.max(30, Math.round(currentBid * (0.12 + rand() * 0.14)));
      // AI stops bidding overly high so players have a fair chance
      if (currentBid < 2200) {
        currentBid += bump;
        bidderName = rival.name;
        playerIsHighest = false;
      }
    }

    return {
      ...lot,
      remainingSec,
      currentBid,
      bidderName,
      playerIsHighest,
      sold: remainingSec <= 0,
    };
  });
}

const PERSONALITIES: RoamingAiMaster['personality'][] = ['mentor', 'aggressive', 'tactician', 'chill'];

export function pickAiCoachTip(params: {
  thrashing: boolean;
  tension: number;
  hasFishSkill: boolean;
  skillReady: boolean;
  stunned: boolean;
  missingAnglers: number;
}): string {
  if (params.missingAnglers > 0) return `Cá Vạn Cân! Thiếu ${params.missingAnglers} người — bấm [H] gọi trợ lực!`;
  if (params.hasFishSkill && params.skillReady) return 'Cá đang tung chiêu! Ấn [Q] phá giáp ngay!';
  if (params.thrashing && params.tension > 0.68) return 'Dây sắp đứt! Thả tay chờ nhịp dịu!';
  if (params.thrashing) return 'Cá quẫy dữ — nhấp nhả dây cẩn thận!';
  if (params.stunned) return 'Cá đang choáng! Kéo hết lực đi!';
  if (params.tension < 0.4) return 'Dây còn chùng — giữ chặt kéo lên!';
  return 'Đồng tâm giữ dây, sắp lên bờ rồi!';
}

export function createRoamingAiMasters(): RoamingAiMaster[] {
  const spots: { layer: WorldLayer; x: number; y: number; casting: boolean }[] = [
    { layer: 'surface', x: 7.5, y: 17.5, casting: true },
    { layer: 'surface', x: 7.5, y: 11.5, casting: true },
    { layer: 'city', x: -3.5, y: 4.5, casting: false },
    { layer: 'city', x: 4.5, y: -3.2, casting: false },
    { layer: 'ocean', x: 18.5, y: 3.5, casting: true },
    { layer: 'ocean', x: 18.5, y: -3.5, casting: true },
    { layer: 'city', x: 1.5, y: 6.5, casting: false },
    { layer: 'surface', x: 19.5, y: 16.5, casting: true },
  ];
  return TOURNAMENT_RIVALS.map((r, i) => {
    const spot = spots[i % spots.length];
    return {
      id: r.id,
      name: r.name,
      title: `${getRealm(r.realmIndex).name} · ${r.title}`,
      realmIndex: r.realmIndex,
      cultivation: {
        pathId: r.pathId,
        realmIndex: r.realmIndex,
        subStage: 1 + (i % 5),
        xp: 0,
      },
      rodLevel: Math.min(8, 1 + Math.floor(r.realmIndex / 2)),
      pathId: r.pathId,
      color: r.color,
      layer: spot.layer,
      x: spot.x,
      y: spot.y,
      homeX: spot.x,
      homeY: spot.y,
      facing: 'right',
      casting: spot.casting,
      moveTimer: 2 + i * 0.7,
      targetX: spot.x,
      targetY: spot.y,
      aiState: spot.casting ? 'fishing' : 'strolling',
      fishTimer: 4 + (i % 4) * 2.2,
      speech: null,
      speechTimer: 0,
      catchesCount: 0,
      assistActive: false,
      personality: PERSONALITIES[i % PERSONALITIES.length],
      aiClashCooldown: 6 + i * 1.5,
      breakthroughGlowTimer: 0,
    };
  });
}

export function createDuelState(rival: RoamingAiMaster, stakeStones: number): DuelState {
  return {
    active: true,
    rivalId: rival.id,
    rivalName: rival.name,
    rivalColor: rival.color,
    stakeStones,
    remainingSec: 45,
    durationSec: 45,
    playerBestScore: 0,
    rivalBestScore: 0,
    finished: false,
    winner: null,
    rewardClaimed: false,
  };
}

export function tickDuelState(duel: DuelState, dt: number, rand: () => number = Math.random): DuelState {
  if (!duel.active || duel.finished) return duel;
  const remainingSec = Math.max(0, duel.remainingSec - dt);
  let rivalBestScore = duel.rivalBestScore;
  if (rand() < dt * 0.25) {
    const roll = Math.round(45 + Math.pow(rand(), 1.2) * 280);
    rivalBestScore = Math.max(rivalBestScore, roll);
  }
  const finished = remainingSec <= 0;
  let winner: DuelState['winner'] = null;
  if (finished) {
    winner =
      duel.playerBestScore > rivalBestScore
        ? 'player'
        : duel.playerBestScore < rivalBestScore
        ? 'rival'
        : 'draw';
  }
  return {
    ...duel,
    remainingSec,
    rivalBestScore,
    finished,
    winner,
  };
}

export function fishBagEntryToPondSlot(entry: FishBagEntry, color: string): PondFishSlot {
  return {
    uid: `pond_${Date.now()}_${Math.floor(Math.random() * 9999)}`,
    speciesId: entry.speciesId,
    name: entry.name,
    weightKg: entry.weightKg,
    rarity: entry.rarity,
    color,
    placedAtMs: Date.now(),
  };
}

export function computePondPassiveStones(pond: PondFishSlot[], lastHarvestMs: number, nowMs: number): number {
  if (pond.length === 0) return 0;
  const elapsedMin = Math.max(0, (nowMs - lastHarvestMs) / 60000);
  if (elapsedMin < 0.25) return 0;
  let ratePerMin = 0;
  for (const fish of pond) {
    const rarityMult =
      fish.rarity === 'legendary' ? 6 : fish.rarity === 'epic' ? 3.5 : fish.rarity === 'rare' ? 2 : fish.rarity === 'uncommon' ? 1.2 : 0.7;
    ratePerMin += rarityMult * (fish.isMutant ? 2.5 : 1);
  }
  return Math.min(250, Math.floor(elapsedMin * ratePerMin));
}
