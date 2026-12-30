import { getCultivationPath, getRealm } from './cultivation';
import type {
  ActiveTournamentState,
  CatchRecord,
  FishRarity,
  TournamentRival,
  TournamentStanding,
  TournamentTier,
} from './types';

export const TOURNAMENT_RIVALS: TournamentRival[] = [
  {
    id: 'ai_lao_ngu',
    name: 'Lão Ngư Vô Danh',
    title: 'Ẩn sĩ Đông Hải',
    realmIndex: 8,
    pathId: 'thuy',
    baseSkill: 1.55,
    color: '#2e8bc0',
  },
  {
    id: 'ai_bach_kiem',
    name: 'Bạch Kiếm Sinh',
    title: 'Thiên kiêu Lôi Đạo',
    realmIndex: 7,
    pathId: 'loi',
    baseSkill: 1.42,
    color: '#8854d0',
  },
  {
    id: 'ai_tu_y',
    name: 'Tử Y Tiên Tử',
    title: 'Bậc thầy Thảo Mộc',
    realmIndex: 6,
    pathId: 'moc',
    baseSkill: 1.32,
    color: '#2d8a4e',
  },
  {
    id: 'ai_huyet_dao',
    name: 'Huyết Đao Lão Tổ',
    title: 'Bá chủ Phóng Xạ',
    realmIndex: 4,
    pathId: 'hoa',
    baseSkill: 1.24,
    color: '#c94a29',
  },
  {
    id: 'ai_han_bang',
    name: 'Hàn Băng Công Tử',
    title: 'Kiếm khách Tuyết Sơn',
    realmIndex: 4,
    pathId: 'bang',
    baseSkill: 1.15,
    color: '#5a99c4',
  },
  {
    id: 'ai_a_bao',
    name: 'A Bảo Trùm Biển',
    title: 'Thuyền trưởng kỳ cựu',
    realmIndex: 3,
    pathId: 'thuy',
    baseSkill: 1.02,
    color: '#1b6d8a',
  },
  {
    id: 'ai_moc_diep',
    name: 'Mộc Diệp Thánh Nhân',
    title: 'Kỳ thủ Rừng Cổ',
    realmIndex: 2,
    pathId: 'moc',
    baseSkill: 0.9,
    color: '#3f8a4c',
  },
  {
    id: 'ai_tieu_minh',
    name: 'Tiểu Minh',
    title: 'Tân thủ nhiệt huyết',
    realmIndex: 1,
    pathId: 'hoa',
    baseSkill: 0.72,
    color: '#d47c34',
  },
];

export const TOURNAMENT_TIERS: TournamentTier[] = [
  {
    id: 'huyen',
    name: 'Giải Huyện Ngư Hải',
    entryFee: 0,
    durationSec: 60,
    rewardCoins: 420,
    rewardXp: 350,
    rewardStones: 12,
    minScoreTarget: 120,
    description: 'Miễn phí tham gia — quy tụ 4 cao thủ AI cấp thấp và trung.',
  },
  {
    id: 'vuong_quoc',
    name: 'Đại Hội Vương Quốc',
    entryFee: 500,
    durationSec: 75,
    rewardCoins: 2800,
    rewardXp: 3200,
    rewardStones: 48,
    minScoreTarget: 420,
    description: 'Các cao thủ Hóa Thần – Nguyên Anh hội tụ tranh tài.',
  },
  {
    id: 'thien_ha',
    name: 'Thiên Hạ Đệ Nhất Ngư Hội',
    entryFee: 4500,
    durationSec: 90,
    rewardCoins: 26000,
    rewardXp: 48000,
    rewardStones: 220,
    minScoreTarget: 1200,
    description: 'Quy tụ toàn bộ AI cao thủ hàng đầu Độ Kiếp, Đại Thừa, Hợp Thể.',
  },
];

const RARITY_SCORE_MULT: Record<FishRarity, number> = {
  common: 1.0,
  uncommon: 1.5,
  rare: 2.6,
  epic: 4.5,
  legendary: 8.5,
};

export function computeFishContestScore(record: CatchRecord): number {
  const radBonus = record.radiationLevel ? 1 + record.radiationLevel * 0.14 : 1;
  const biomeBonus = record.biome === 'ocean' ? 1.4 : record.biome === 'cave' ? 1.25 : 1;
  const weightPart = Math.max(2, record.weightKg * 12);
  return Math.round(weightPart * RARITY_SCORE_MULT[record.species.rarity] * biomeBonus * radBonus);
}

export function startTournamentSession(
  tier: TournamentTier,
  playerName: string,
  playerRealmName: string,
  playerPathColor: string
): ActiveTournamentState {
  const pool =
    tier.id === 'huyen'
      ? TOURNAMENT_RIVALS.slice(4)
      : tier.id === 'vuong_quoc'
      ? TOURNAMENT_RIVALS.slice(2, 7)
      : TOURNAMENT_RIVALS.slice(0, 6);

  const standings: TournamentStanding[] = [
    {
      id: 'player',
      name: playerName || 'Bạn',
      title: 'Ngư sư tranh tài',
      realmName: playerRealmName,
      pathColor: playerPathColor,
      score: 0,
      biggestKg: 0,
      catches: 0,
      isPlayer: true,
    },
    ...pool.map((r) => {
      const p = getCultivationPath(r.pathId);
      return {
        id: r.id,
        name: r.name,
        title: r.title,
        realmName: getRealm(r.realmIndex).name,
        pathColor: p?.color ?? r.color,
        score: 0,
        biggestKg: 0,
        catches: 0,
        isPlayer: false,
      };
    }),
  ];

  return {
    tierId: tier.id,
    tierName: tier.name,
    remainingSec: tier.durationSec,
    durationSec: tier.durationSec,
    standings,
    lastEvent: `${tier.name} đã khai mạc! Hãy câu cá càng to càng hiếm để ghi điểm.`,
    finished: false,
    playerRank: 1,
    rewardClaimed: false,
  };
}

export function recordPlayerContestCatch(
  state: ActiveTournamentState,
  record: CatchRecord
): ActiveTournamentState {
  if (state.finished) return state;
  const pts = computeFishContestScore(record);
  const standings = state.standings.map((s) =>
    s.isPlayer
      ? {
          ...s,
          score: s.score + pts,
          catches: s.catches + 1,
          biggestKg: Math.max(s.biggestKg, record.weightKg),
        }
      : s
  );
  standings.sort((a, b) => b.score - a.score);
  const playerRank = standings.findIndex((s) => s.isPlayer) + 1;

  return {
    ...state,
    standings,
    playerRank,
    lastEvent: `Bạn vừa câu ${record.species.name} (${record.weightKg.toFixed(2)}kg) +${pts} điểm!`,
  };
}

export function tickTournamentState(
  state: ActiveTournamentState,
  dt: number,
  rand: () => number = Math.random
): ActiveTournamentState {
  if (state.finished) return state;
  const remainingSec = Math.max(0, state.remainingSec - dt);
  const tierMult = state.tierId === 'thien_ha' ? 2.8 : state.tierId === 'vuong_quoc' ? 1.55 : 0.72;
  let lastEvent = state.lastEvent;

  const standings = state.standings.map((s) => {
    if (s.isPlayer) return s;
    const rival = TOURNAMENT_RIVALS.find((r) => r.id === s.id);
    const skill = rival?.baseSkill ?? 1;
    // Probability an AI master hooks a fish in this tick
    if (rand() < dt * 0.24 * skill) {
      const gained = Math.round((25 + Math.pow(rand(), 1.2) * 145) * skill * tierMult);
      const fakeKg = Number((1.2 + rand() * 14 * skill).toFixed(2));
      lastEvent = `${s.name} vừa kéo cá ${fakeKg.toFixed(2)}kg (+${gained} điểm)!`;
      return {
        ...s,
        score: s.score + gained,
        catches: s.catches + 1,
        biggestKg: Math.max(s.biggestKg, fakeKg),
      };
    }
    return s;
  });

  standings.sort((a, b) => b.score - a.score);
  const playerRank = standings.findIndex((s) => s.isPlayer) + 1;
  const finished = remainingSec <= 0;

  if (finished && !state.finished) {
    lastEvent =
      playerRank === 1
        ? `Chúc mừng! Bạn giành Hạng 1 tại ${state.tierName}!`
        : `Kết thúc ${state.tierName}! Bạn đạt Hạng #${playerRank}.`;
  }

  return {
    ...state,
    remainingSec,
    standings,
    playerRank,
    lastEvent,
    finished,
  };
}
