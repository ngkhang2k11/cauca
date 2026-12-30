import { hash2D, hashSeed } from './rng';
import type {
  BiomeKind,
  BoatTier,
  FoodItem,
  QuestProgress,
  RpgState,
  TreasureMapItem,
} from './types';

export const BOAT_TIERS: BoatTier[] = [
  {
    level: 1,
    name: 'Thuyền Nan Ven Bờ',
    cost: 180,
    speedMult: 1.25,
    deepOceanAccess: false,
    luckBonus: 0.05,
    description: 'Nhẹ nhàng lướt trên vùng biển nông gần cảng Ngư Hải.',
  },
  {
    level: 2,
    name: 'Thuyền Buồm Gió Nam',
    cost: 1400,
    speedMult: 1.55,
    deepOceanAccess: true,
    luckBonus: 0.16,
    description: 'Đủ sức ra khơi vùng biển sâu săn cá kiếm và cá mập.',
  },
  {
    level: 3,
    name: 'Tàu Viễn Dương Cổ Ngư',
    cost: 12000,
    speedMult: 1.88,
    deepOceanAccess: true,
    luckBonus: 0.34,
    description: 'Vượt sóng lớn tốc độ cao, tăng mạnh tỉ lệ bắt thuỷ quái biển sâu.',
  },
];

export const FOOD_ITEMS: FoodItem[] = [
  {
    id: 'bun_ca_loc',
    name: 'Bún Cá Lóc Nóng',
    cost: 35,
    staminaRestore: 45,
    foodRestore: 48,
    hpRestore: 30,
    buffKind: 'power',
    buffValue: 0.28,
    buffCharges: 5,
    xpInstant: 20,
    description: 'Hồi 48 thức ăn, 30 máu, 45 thể lực, +28% lực kéo trong 5 lượt câu.',
  },
  {
    id: 'com_tam_suon',
    name: 'Cơm Tấm Sườn Bì',
    cost: 65,
    staminaRestore: 80,
    foodRestore: 78,
    hpRestore: 45,
    buffKind: 'weight',
    buffValue: 0.38,
    buffCharges: 6,
    xpInstant: 40,
    description: 'Hồi 78 thức ăn, 45 máu, 80 TL, cá nặng hơn +38% trong 6 lượt câu.',
  },
  {
    id: 'lau_hai_san',
    name: 'Lẩu Hải Sản Biển Đông',
    cost: 180,
    staminaRestore: 100,
    foodRestore: 100,
    hpRestore: 85,
    buffKind: 'coins',
    buffValue: 0.45,
    buffCharges: 8,
    xpInstant: 110,
    description: 'Đầy thức ăn & thể lực, hồi 85 máu, +45% xu bán cá trong 8 lượt.',
  },
  {
    id: 'canh_sen_tu_tam',
    name: 'Canh Sen Tu Tâm',
    cost: 240,
    staminaRestore: 100,
    foodRestore: 85,
    hpRestore: 100,
    buffKind: 'luck',
    buffValue: 0.5,
    buffCharges: 8,
    xpInstant: 180,
    description: 'Đầy máu, hồi 85 thức ăn, +50% tỉ lệ cá hiếm/sử thi trong 8 lượt.',
  },
  {
    id: 'tu_khi_dan',
    name: 'Tụ Khí Đan',
    cost: 420,
    staminaRestore: 50,
    foodRestore: 60,
    hpRestore: 70,
    buffKind: 'xp',
    buffValue: 0.75,
    buffCharges: 10,
    xpInstant: 650,
    description: 'Nhận ngay 650 Tu Vi, hồi 60 thức ăn & 70 máu, +75% Tu Vi (10 lượt).',
  },
  {
    id: 'truc_co_dan',
    name: 'Thượng Phẩm Trúc Cơ Đan',
    cost: 3800,
    staminaRestore: 100,
    foodRestore: 100,
    hpRestore: 100,
    buffKind: 'power',
    buffValue: 0.85,
    buffCharges: 12,
    xpInstant: 6500,
    description: 'Đầy máu/thức ăn/TL, +6.5K Tu Vi & +85% sức mạnh đối đầu cá phóng xạ.',
  },
  {
    id: 'kim_dan_linh_duoc',
    name: 'Cửu Chuyển Kim Đan',
    cost: 36000,
    staminaRestore: 100,
    foodRestore: 100,
    hpRestore: 100,
    buffKind: 'xp',
    buffValue: 1.5,
    buffCharges: 15,
    xpInstant: 95000,
    description: 'Đầy mọi chỉ số, +95K Tu Vi & +150% Tu Vi trong 15 lượt câu.',
  },
];

export const TREASURE_MAPS: TreasureMapItem[] = [
  {
    id: 'map_ancient',
    name: 'Bản Đồ Mật Hồ Cổ Thụ',
    biome: 'ancient_forest',
    cost: 120,
    weightMult: 1.65,
    rareLift: 1.8,
    charges: 8,
    description: 'Dẫn tới vùng nước ẩn trong Rừng Cổ Thụ: +65% trọng lượng & x1.8 tỉ lệ cá hiếm.',
  },
  {
    id: 'map_bamboo',
    name: 'Bản Đồ Suối Trúc Ngàn Năm',
    biome: 'bamboo_forest',
    cost: 150,
    weightMult: 1.7,
    rareLift: 1.9,
    charges: 8,
    description: 'Định vị mạch suối ngọc giữa Rừng Trúc: nhiều cá hiếm & lớn hơn.',
  },
  {
    id: 'map_pine',
    name: 'Bản Đồ Hồ Tuyết Thông Cao',
    biome: 'pine_highland',
    cost: 220,
    weightMult: 1.75,
    rareLift: 2.0,
    charges: 8,
    description: 'Vực sâu cao nguyên thông nơi cá lớn tụ tập dày đặc.',
  },
  {
    id: 'map_autumn',
    name: 'Bản Đồ Đầm Phong Huyết',
    biome: 'autumn_maple',
    cost: 220,
    weightMult: 1.75,
    rareLift: 2.0,
    charges: 8,
    description: 'Góc hồ đỏ rực dưới tán phong thu, đầy cá sử thi.',
  },
  {
    id: 'map_willow',
    name: 'Bản Đồ Sen Tím Đầm Liễu',
    biome: 'willow_wetland',
    cost: 240,
    weightMult: 1.8,
    rareLift: 2.1,
    charges: 8,
    description: 'Vùng lá súng sâu kín dễ gặp Bạch Liên Thanh Vũ.',
  },
  {
    id: 'map_cave',
    name: 'Bản Đồ Mạch Pha Lê Ngầm',
    biome: 'cave',
    cost: 420,
    weightMult: 1.9,
    rareLift: 2.3,
    charges: 10,
    description: 'Đánh dấu vùng lõi pha lê dưới lòng đất giàu cá huyền thoại.',
  },
  {
    id: 'map_ocean',
    name: 'Hải Đồ Thuỷ Quái Đông Hải',
    biome: 'ocean',
    cost: 900,
    weightMult: 2.1,
    rareLift: 2.4,
    charges: 10,
    description: 'Toạ độ luồng cá biển sâu: +110% trọng lượng thuỷ quái biển.',
  },
  {
    id: 'map_radiation',
    name: 'Bản Đồ Lõi Phóng Xạ Bí Ẩn',
    biome: 'radiation',
    cost: 2500,
    weightMult: 2.25,
    rareLift: 2.8,
    charges: 12,
    description: 'Mở khoá vùng đột biến nặng nhất trong Hồ Phóng Xạ cấp cao.',
  },
];

export function getBoatTier(level: number): BoatTier | null {
  if (level <= 0) return null;
  return BOAT_TIERS.find((b) => b.level === Math.min(BOAT_TIERS.length, level)) ?? null;
}

export function getTreasureMapById(id: string | null): TreasureMapItem | null {
  if (!id) return null;
  return TREASURE_MAPS.find((m) => m.id === id) ?? null;
}

export function getMarketMultiplier(speciesId: string, worldSeed: string, dayBucket: number): number {
  const s = hashSeed(`${worldSeed}:mkt:${dayBucket}`);
  const r = hash2D(s % 997, speciesId.length * 13 + speciesId.charCodeAt(0), s);
  if (r > 0.84) return 1.85; // hot market trend!
  if (r > 0.62) return 1.38;
  if (r < 0.16) return 0.9;
  return 1.12;
}

export function generateInitialQuests(): QuestProgress[] {
  return [
    {
      quest: {
        id: 'q_first_5',
        title: 'Nhập môn câu cá',
        description: 'Câu thành công 5 con cá bất kỳ.',
        kind: 'catch_count',
        targetValue: 5,
        rewardCoins: 180,
        rewardXp: 120,
        rewardStones: 5,
      },
      current: 0,
      claimed: false,
    },
    {
      quest: {
        id: 'q_bamboo_3',
        title: 'Khám phá Rừng Trúc',
        description: 'Câu 3 loài cá thuộc hệ sinh thái Rừng Trúc Xanh.',
        kind: 'catch_biome',
        biome: 'bamboo_forest',
        targetValue: 3,
        rewardCoins: 280,
        rewardXp: 200,
        rewardStones: 8,
      },
      current: 0,
      claimed: false,
    },
    {
      quest: {
        id: 'q_ocean_3',
        title: 'Chinh phục Đông Hải',
        description: 'Mua thuyền và câu 3 con cá ngoài Biển.',
        kind: 'catch_biome',
        biome: 'ocean',
        targetValue: 3,
        rewardCoins: 850,
        rewardXp: 580,
        rewardStones: 18,
      },
      current: 0,
      claimed: false,
    },
    {
      quest: {
        id: 'q_big_10kg',
        title: 'Thợ săn cá lớn',
        description: 'Câu được 1 con cá nặng từ 10 kg trở lên.',
        kind: 'catch_weight',
        targetValue: 10,
        rewardCoins: 650,
        rewardXp: 420,
        rewardStones: 15,
      },
      current: 0,
      claimed: false,
    },
    {
      quest: {
        id: 'q_rad_5',
        title: 'Vượt Hồ Phóng Xạ Cấp 5',
        description: 'Mở khoá và chinh phục Hồ Phóng Xạ cấp 5.',
        kind: 'radiation_level',
        targetValue: 5,
        rewardCoins: 2200,
        rewardXp: 2500,
        rewardStones: 45,
      },
      current: 1,
      claimed: false,
    },
    {
      quest: {
        id: 'q_contest_1',
        title: 'Vô địch Đấu Trường AI',
        description: 'Giành hạng nhất trong một cuộc thi câu cá.',
        kind: 'tournament_win',
        targetValue: 1,
        rewardCoins: 1500,
        rewardXp: 1600,
        rewardStones: 30,
      },
      current: 0,
      claimed: false,
    },
  ];
}

export function createInitialRpgState(): RpgState {
  return {
    cultivation: {
      pathId: null,
      realmIndex: 0,
      subStage: 1,
      xp: 0,
    },
    stamina: 100,
    maxStamina: 100,
    food: 100,
    maxFood: 100,
    hp: 100,
    maxHp: 100,
    spiritStones: 0,
    boatLevel: 0,
    onBoat: false,
    radiationLevel: 1,
    maxUnlockedRadLevel: 1,
    ownedMaps: {},
    activeMapId: null,
    activeBuffs: [],
    quests: generateInitialQuests(),
    fishBag: {},
    tournamentWins: 0,
    bestContestScore: 0,
    liveBait: null,
    rodShards: 0,
    secretKeys: 1, // give 1 starter key so players can experience Bí Cảnh Ngầm early!
    ownedPets: [],
    activePetId: null,
    sanctuaryPond: [],
    mutants: [],
    lastPondHarvestMs: Date.now(),
    duelWins: 0,
  };
}

const RPG_STORAGE_PREFIX = 'suoi_lang_rpg_';

export function loadRpgState(worldSeed: string): RpgState {
  if (typeof localStorage === 'undefined') return createInitialRpgState();
  try {
    const raw = localStorage.getItem(`${RPG_STORAGE_PREFIX}${worldSeed}`);
    if (!raw) return createInitialRpgState();
    const parsed = JSON.parse(raw) as Partial<RpgState>;
    const base = createInitialRpgState();
    return {
      ...base,
      ...parsed,
      cultivation: {
        ...base.cultivation,
        ...(parsed.cultivation ?? {}),
      },
      ownedMaps: parsed.ownedMaps ?? {},
      activeBuffs: Array.isArray(parsed.activeBuffs) ? parsed.activeBuffs : [],
      quests: Array.isArray(parsed.quests) && parsed.quests.length > 0 ? parsed.quests : base.quests,
      fishBag: parsed.fishBag ?? {},
      radiationLevel: Math.max(1, Math.min(100, Math.round(Number(parsed.radiationLevel ?? 1)))),
      maxUnlockedRadLevel: Math.max(1, Math.min(100, Math.round(Number(parsed.maxUnlockedRadLevel ?? 1)))),
      boatLevel: Math.max(0, Math.min(3, Math.round(Number(parsed.boatLevel ?? 0)))),
      onBoat: false,
      ownedPets: Array.isArray(parsed.ownedPets) ? parsed.ownedPets : [],
      sanctuaryPond: Array.isArray(parsed.sanctuaryPond) ? parsed.sanctuaryPond : [],
      mutants: Array.isArray(parsed.mutants) ? parsed.mutants : [],
      rodShards: Math.max(0, Math.round(Number(parsed.rodShards ?? 0))),
      secretKeys: Math.max(0, Math.round(Number(parsed.secretKeys ?? 1))),
      food: Math.max(0, Math.min(100, Number(parsed.food ?? 100))),
      maxFood: 100,
      hp: Math.max(1, Math.min(100, Number(parsed.hp ?? 100))),
      maxHp: 100,
      lastPondHarvestMs: Number(parsed.lastPondHarvestMs ?? Date.now()),
      duelWins: Math.max(0, Math.round(Number(parsed.duelWins ?? 0))),
    };
  } catch {
    return createInitialRpgState();
  }
}

export function saveRpgState(worldSeed: string, state: RpgState): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(`${RPG_STORAGE_PREFIX}${worldSeed}`, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}
