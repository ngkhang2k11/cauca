import type { CultivationPath, CultivationPathId, CultivationState, RealmDefinition, RpgState } from './types';
import { getRodTier } from './fishCatalog';

export const CULTIVATION_PATHS: CultivationPath[] = [
  {
    id: 'thuy',
    name: 'Thủy Nguyên Quyết',
    elementLabel: 'Hệ Thủy',
    color: '#2e8bc0',
    auraColor: 'rgba(64, 186, 232, 0.42)',
    powerBonus: 1.15,
    rareBonus: 0.14,
    xpBonus: 1.1,
    coinBonus: 1.05,
    biteSpeedBonus: 0.22,
    thrashSlow: 0.1,
    tensionRelief: 0.22,
    description: 'Hòa mình cùng sóng nước. Cá cắn nhanh hơn, dây câu dịu êm, rất hợp câu biển & suối sâu.',
  },
  {
    id: 'moc',
    name: 'Thanh Mộc Kinh',
    elementLabel: 'Hệ Mộc',
    color: '#2d8a4e',
    auraColor: 'rgba(82, 212, 128, 0.42)',
    powerBonus: 1.12,
    rareBonus: 0.34,
    xpBonus: 1.18,
    coinBonus: 1.12,
    biteSpeedBonus: 0.1,
    thrashSlow: 0.12,
    tensionRelief: 0.12,
    description: 'Sinh khí dồi dào từ đại ngàn. Tăng mạnh tỉ lệ cá hiếm, cá to và hồi thể lực nhanh.',
  },
  {
    id: 'hoa',
    name: 'Xích Viêm Công',
    elementLabel: 'Hệ Hỏa',
    color: '#c94a29',
    auraColor: 'rgba(255, 118, 66, 0.45)',
    powerBonus: 1.48,
    rareBonus: 0.08,
    xpBonus: 1.08,
    coinBonus: 1.1,
    biteSpeedBonus: 0.08,
    thrashSlow: 0.04,
    tensionRelief: 0.08,
    description: 'Sức mạnh bùng nổ áp chế thủy quái. Chuyên trị cá khổng lồ và Hồ Phóng Xạ cấp cao.',
  },
  {
    id: 'bang',
    name: 'Băng Phách Tâm Pháp',
    elementLabel: 'Hệ Băng',
    color: '#5a99c4',
    auraColor: 'rgba(173, 232, 255, 0.48)',
    powerBonus: 1.2,
    rareBonus: 0.12,
    xpBonus: 1.12,
    coinBonus: 1.08,
    biteSpeedBonus: 0.12,
    thrashSlow: 0.34,
    tensionRelief: 0.2,
    description: 'Hàn khí đóng băng mặt nước. Làm chậm mạnh nhịp quẫy của cá hung dữ.',
  },
  {
    id: 'loi',
    name: 'Huyền Lôi Đạo',
    elementLabel: 'Hệ Lôi',
    color: '#8854d0',
    auraColor: 'rgba(174, 122, 255, 0.48)',
    powerBonus: 1.32,
    rareBonus: 0.22,
    xpBonus: 1.38,
    coinBonus: 1.36,
    biteSpeedBonus: 0.18,
    thrashSlow: 0.08,
    tensionRelief: 0.08,
    description: 'Lôi đình đột phá cực nhanh. Tăng vọt Tu Vi nhận được và xu thưởng mỗi con cá.',
  },
  {
    id: 'kiem',
    name: 'Vạn Kiếm Quy Tông',
    elementLabel: 'Hệ Kiếm',
    color: '#c0392b',
    auraColor: 'rgba(235, 92, 92, 0.45)',
    powerBonus: 1.62,
    rareBonus: 0.14,
    xpBonus: 1.16,
    coinBonus: 1.14,
    biteSpeedBonus: 0.14,
    thrashSlow: 0.16,
    tensionRelief: 0.14,
    description: 'Lấy kiếm khí làm dây câu, chém tan mọi lực kéo của thuỷ quái tỉ cân.',
  },
  {
    id: 'the',
    name: 'Bất Diệt Kim Thân',
    elementLabel: 'Hệ Thể',
    color: '#b7791f',
    auraColor: 'rgba(246, 198, 92, 0.45)',
    powerBonus: 1.54,
    rareBonus: 0.1,
    xpBonus: 1.15,
    coinBonus: 1.18,
    biteSpeedBonus: 0.08,
    thrashSlow: 0.18,
    tensionRelief: 0.34,
    description: 'Thân thể cứng như thần thiết. Kháng sát thương, giảm cực mạnh độ căng dây và phóng xạ.',
  },
  {
    id: 'ma',
    name: 'U Minh Ma Điển',
    elementLabel: 'Hệ Ma',
    color: '#5b2c6f',
    auraColor: 'rgba(155, 89, 182, 0.48)',
    powerBonus: 1.72,
    rareBonus: 0.28,
    xpBonus: 1.42,
    coinBonus: 1.25,
    biteSpeedBonus: 0.22,
    thrashSlow: 0.06,
    tensionRelief: 0.05,
    description: 'Ma khí nuốt chửng sinh linh. Lực kéo & Tu Vi tăng khủng khiếp nhưng khó giữ dây.',
  },
  {
    id: 'tinh',
    name: 'Tinh Thần Thiên Thư',
    elementLabel: 'Hệ Tinh',
    color: '#1b4f72',
    auraColor: 'rgba(100, 181, 246, 0.46)',
    powerBonus: 1.38,
    rareBonus: 0.46,
    xpBonus: 1.48,
    coinBonus: 1.4,
    biteSpeedBonus: 0.25,
    thrashSlow: 0.22,
    tensionRelief: 0.18,
    description: 'Dẫn lực sao trời xuống mặt hồ. Tỉ lệ cá hiếm, Tu Vi và xu thưởng cao hàng đầu.',
  },
  {
    id: 'khong',
    name: 'Hư Không Đạo Pháp',
    elementLabel: 'Hệ Không',
    color: '#0e6251',
    auraColor: 'rgba(72, 201, 176, 0.46)',
    powerBonus: 1.58,
    rareBonus: 0.36,
    xpBonus: 1.36,
    coinBonus: 1.3,
    biteSpeedBonus: 0.3,
    thrashSlow: 0.32,
    tensionRelief: 0.28,
    description: 'Thu ngắn không gian dưới nước. Cá cắn cực nhanh, kéo cực mượt xuyên mọi cảnh giới.',
  },
];

export const REALM_DEFINITIONS: RealmDefinition[] = [
  {
    index: 0,
    name: 'Luyện Khí',
    subStages: 9,
    baseXpReq: 60,
    powerMult: 1,
    color: '#758a76',
    description: 'Bước đầu cảm ngộ linh khí giữa sông hồ.',
  },
  {
    index: 1,
    name: 'Trúc Cơ',
    subStages: 9,
    baseXpReq: 260,
    powerMult: 18,
    color: '#469e74',
    description: 'Củng cố đạo cơ, kéo cá dễ dàng như trở bàn tay.',
  },
  {
    index: 2,
    name: 'Kim Đan',
    subStages: 9,
    baseXpReq: 1100,
    powerMult: 420,
    color: '#d49a2a',
    description: 'Kết đan vững chắc, sẵn sàng bước vào vùng biển sâu.',
  },
  {
    index: 3,
    name: 'Nguyên Anh',
    subStages: 9,
    baseXpReq: 4800,
    powerMult: 12000,
    color: '#2e8bc0',
    description: 'Nguyên Anh xuất khiếu, áp chế thủy thú phóng xạ cấp trung.',
  },
  {
    index: 4,
    name: 'Hóa Thần',
    subStages: 9,
    baseXpReq: 22000,
    powerMult: 420000,
    color: '#8e54c4',
    description: 'Thần thức bao trùm cả mặt hồ rộng lớn.',
  },
  {
    index: 5,
    name: 'Luyện Hư',
    subStages: 9,
    baseXpReq: 110000,
    powerMult: 1.8e7,
    color: '#c95175',
    description: 'Thả cần xuyên hư không, thu phục cá cổ đại.',
  },
  {
    index: 6,
    name: 'Hợp Thể',
    subStages: 9,
    baseXpReq: 520000,
    powerMult: 9.5e8,
    color: '#d96b27',
    description: 'Nhân cần hợp nhất, uy lực chấn động bốn biển.',
  },
  {
    index: 7,
    name: 'Đại Thừa',
    subStages: 9,
    baseXpReq: 2600000,
    powerMult: 6.4e10,
    color: '#b8322c',
    description: 'Đứng trên đỉnh cao thế tục, cao thủ hàng đầu.',
  },
  {
    index: 8,
    name: 'Độ Kiếp',
    subStages: 9,
    baseXpReq: 1.3e7,
    powerMult: 5.2e12,
    color: '#3f51b5',
    description: 'Vượt lôi kiếp nước sâu, đối đầu hồ phóng xạ cấp 70+.',
  },
  {
    index: 9,
    name: 'Chân Tiên',
    subStages: 9,
    baseXpReq: 7e7,
    powerMult: 6.8e14,
    color: '#eab308',
    description: 'Cảnh giới tối thượng — tung hoành Hồ Phóng Xạ Cấp 100!',
  },
];

export function getCultivationPath(pathId: CultivationPathId | null): CultivationPath | null {
  if (!pathId) return null;
  return CULTIVATION_PATHS.find((p) => p.id === pathId) ?? null;
}

const INFINITE_REALM_NAMES = [
  { name: 'Kim Tiên', color: '#f59e0b', desc: 'Bất tử bất diệt, một cần khuấy đảo bốn biển.' },
  { name: 'Thái Ất', color: '#0ea5e9', desc: 'Thái Ất chân linh, cá vạn cân cúi đầu thuần phục.' },
  { name: 'Đại La', color: '#a855f7', desc: 'Nhảy khỏi ngũ hành, tự tại câu cá giữa hư không.' },
  { name: 'Chuẩn Thánh', color: '#ec4899', desc: 'Thần uy che trời, một niệm trấn áp thuỷ quái ức cân.' },
  { name: 'Thánh Nhân', color: '#ef4444', desc: 'Vạn pháp quy tâm, ngôn xuất pháp tùy.' },
  { name: 'Hồng Mông', color: '#14b8a6', desc: 'Sáng thế chi cảnh, câu được thuỷ thần tỉ cân!' },
];

export function getRealm(index: number): RealmDefinition {
  const idx = Math.max(0, Math.floor(index));
  if (idx < REALM_DEFINITIONS.length) {
    return REALM_DEFINITIONS[idx];
  }
  const extra = idx - REALM_DEFINITIONS.length;
  if (extra < INFINITE_REALM_NAMES.length) {
    const meta = INFINITE_REALM_NAMES[extra];
    return {
      index: idx,
      name: meta.name,
      subStages: 9,
      baseXpReq: Math.min(1e18, Math.round(7e7 * Math.pow(4.6, extra + 1))),
      powerMult: Math.min(1e100, 6.8e14 * Math.pow(95, extra + 1)),
      color: meta.color,
      description: meta.desc,
    };
  }
  const chaosNum = extra - INFINITE_REALM_NAMES.length + 1;
  const palette = ['#fbbf24', '#38bdf8', '#c084fc', '#fb7185', '#34d399', '#f97316'];
  return {
    index: idx,
    name: `Hỗn Độn Đệ ${chaosNum} Cảnh`,
    subStages: 9,
    baseXpReq: Math.min(1e24, Math.round(7e7 * Math.pow(4.6, INFINITE_REALM_NAMES.length) * Math.pow(3.4, Math.min(chaosNum, 30)))),
    powerMult: Math.min(1e150, 6.8e14 * Math.pow(95, INFINITE_REALM_NAMES.length) * Math.pow(42, Math.min(chaosNum, 60))),
    color: palette[chaosNum % palette.length],
    description: 'Cảnh giới vô hạn siêu việt vũ trụ — sức mạnh không có điểm dừng!',
  };
}

export function formatRealmLabel(cultivation: CultivationState): string {
  const realm = getRealm(cultivation.realmIndex);
  return `${realm.name} Tầng ${cultivation.subStage}`;
}

export function getXpRequiredForStage(cultivation: CultivationState): number {
  const realm = getRealm(cultivation.realmIndex);
  return Math.max(10, Math.round(realm.baseXpReq * Math.pow(1.36, cultivation.subStage - 1)));
}

export function canBreakthrough(cultivation: CultivationState): boolean {
  return cultivation.xp >= getXpRequiredForStage(cultivation);
}

/**
 * Infinite auto-breakthrough: chains through multiple stages & realms whenever XP meets threshold!
 */
export function advanceCultivation(cultivation: CultivationState): {
  next: CultivationState;
  didAdvance: boolean;
  majorBreakthrough: boolean;
  leaps: number;
} {
  let { realmIndex, subStage, xp } = cultivation;
  let didAdvance = false;
  let majorBreakthrough = false;
  let leaps = 0;

  while (leaps < 40) {
    const req = getXpRequiredForStage({ ...cultivation, realmIndex, subStage, xp });
    if (xp < req) break;
    xp -= req;
    didAdvance = true;
    leaps++;
    if (subStage < 9) {
      subStage += 1;
    } else {
      realmIndex += 1;
      subStage = 1;
      majorBreakthrough = true;
    }
  }

  return {
    next: {
      ...cultivation,
      realmIndex,
      subStage,
      xp: Math.max(0, xp),
    },
    didAdvance,
    majorBreakthrough,
    leaps,
  };
}

/**
 * Exponential Radiation Lake Power Curve (Level 1 -> Level 100).
 * Every single level jumps dramatically (~1.62x per level -> Lv.100 is >1e20x Lv.1!).
 */
export function getRadiationLakePower(level: number): number {
  const clamped = Math.max(1, Math.min(100, Math.round(level)));
  return 12 * Math.pow(1.62, clamped - 1);
}

export function getRadiationCoinMult(level: number): number {
  const clamped = Math.max(1, Math.min(100, Math.round(level)));
  return Math.pow(1.42, clamped - 1);
}

export function getRadiationXpMult(level: number): number {
  const clamped = Math.max(1, Math.min(100, Math.round(level)));
  return Math.pow(1.48, clamped - 1);
}

export function computePlayerPower(rodLevel: number, rpg: RpgState): number {
  const rod = getRodTier(rodLevel);
  const realm = getRealm(rpg.cultivation.realmIndex);
  const path = getCultivationPath(rpg.cultivation.pathId);
  const subMult = Math.pow(1.36, rpg.cultivation.subStage - 1);
  const pathMult = path ? path.powerBonus : 1;
  let buffMult = 1;
  for (const buff of rpg.activeBuffs) {
    if (buff.kind === 'power' && buff.remainingCatches > 0) {
      buffMult += buff.value;
    }
  }
  const rodShardMult = 1 + (rpg.rodShards ?? 0) * 0.18;
  const petMult =
    rpg.activePetId === 'pet_phoenix_ember'
      ? 3.4
      : rpg.activePetId === 'pet_dragon_azure'
      ? 2.1
      : rpg.activePetId === 'pet_koi_star'
      ? 1.35
      : rpg.activePetId === 'pet_turtle_jade'
      ? 1.25
      : 1;
  return Math.max(1, rod.power * realm.powerMult * subMult * pathMult * buffMult * rodShardMult * petMult);
}

export function formatBigNumber(n: number): string {
  if (!Number.isFinite(n) || n < 0) return '0';
  if (n < 1000) return Math.round(n).toLocaleString('vi-VN');
  const suffixes = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];
  let idx = 0;
  let val = n;
  while (val >= 1000 && idx < suffixes.length - 1) {
    val /= 1000;
    idx++;
  }
  if (idx === suffixes.length - 1 && val >= 1000) {
    return val.toExponential(1);
  }
  return `${val < 10 ? val.toFixed(2) : val < 100 ? val.toFixed(1) : Math.round(val)}${suffixes[idx]}`;
}

/**
 * Formats fish weight cleanly in Vietnamese from kg up to billions ("tỉ cân")!
 */
export function formatWeightVi(kg: number): string {
  if (!Number.isFinite(kg) || kg <= 0) return '0 kg';
  if (kg >= 1e9) return `${(kg / 1e9).toFixed(2)} tỉ cân`;
  if (kg >= 1e8) return `${(kg / 1e8).toFixed(2)} ức cân`;
  if (kg >= 1e4) return `${(kg / 1e4).toFixed(2)} vạn cân`;
  if (kg >= 1000) return `${(kg / 1000).toFixed(2)} tấn`;
  return `${kg < 10 ? kg.toFixed(2) : kg.toFixed(1)} kg`;
}
