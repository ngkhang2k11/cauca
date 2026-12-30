import { Award, Clock, Crown, Trophy, X } from 'lucide-react';
import { formatBigNumber, getCultivationPath, getRealm } from '../game/cultivation';
import { TOURNAMENT_RIVALS, TOURNAMENT_TIERS } from '../game/tournament';
import type { HudSnapshot, TournamentTier } from '../game/types';

interface TournamentModalProps {
  open: boolean;
  hud: HudSnapshot;
  onClose: () => void;
  onStartTournament: (tierId: TournamentTier['id']) => void;
  onClaimReward: () => void;
  onCloseTournament: () => void;
}

export function TournamentModal({
  open,
  hud,
  onClose,
  onStartTournament,
  onClaimReward,
  onCloseTournament,
}: TournamentModalProps) {
  if (!open) return null;

  const active = hud.activeTournament;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/55 p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Đấu Trường Câu Cá AI"
    >
      <div className="wood-panel flex max-h-[90vh] w-full max-w-3xl flex-col rounded-lg p-4 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="flex items-center gap-2 font-display text-2xl font-bold text-[#21261e]">
              <Trophy className="h-6 w-6 text-[#9e6514]" />
              {active ? active.tierName : 'Đấu Trường Câu Cá AI'}
            </h2>
            <p className="mt-1 font-mono text-xs text-[#52483b] tabular-nums">
              Vô địch: {hud.rpg.tournamentWins} lần · Kỷ lục điểm: {hud.rpg.bestContestScore} · Xu: {formatBigNumber(hud.coins)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng đấu trường"
            className="hud-btn flex h-9 w-9 shrink-0 items-center justify-center rounded"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 flex-1 overflow-y-auto pr-1">
          {!active ? (
            <div className="space-y-5">
              {/* 3 Tiers */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {TOURNAMENT_TIERS.map((tier) => {
                  const canAfford = hud.coins >= tier.entryFee;
                  return (
                    <div key={tier.id} className="wood-card flex flex-col justify-between rounded-md p-3.5">
                      <div>
                        <h3 className="text-sm font-bold text-[#21261e]">{tier.name}</h3>
                        <p className="mt-1 text-[11px] leading-relaxed text-[#52483b]">
                          {tier.description}
                        </p>
                        <div className="mt-2.5 space-y-0.5 font-mono text-[11px] text-[#3c3429] tabular-nums">
                          <div>Phí vào: {tier.entryFee === 0 ? 'Miễn phí' : `${formatBigNumber(tier.entryFee)} xu`}</div>
                          <div>Thời gian: {tier.durationSec} giây</div>
                          <div className="text-[#7c5319]">
                            Hạng 1: {formatBigNumber(tier.rewardCoins)} xu
                          </div>
                          <div className="text-[#5a3b82]">
                            +{formatBigNumber(tier.rewardXp)} Tu Vi · {tier.rewardStones} linh thạch
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={!canAfford}
                        onClick={() => {
                          onStartTournament(tier.id);
                          onClose();
                        }}
                        className="amber-btn mt-3 w-full rounded px-3 py-2 text-xs font-bold disabled:opacity-45"
                      >
                        Đăng ký thi đấu
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Roster of 8 AI Masters */}
              <div>
                <h3 className="mb-2 flex items-center gap-1.5 font-display text-lg font-bold text-[#21261e]">
                  <Crown className="h-4 w-4 text-[#9e6514]" />
                  Danh sách 8 AI Cao Thủ Quy Tụ
                </h3>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {TOURNAMENT_RIVALS.map((rival) => {
                    const realm = getRealm(rival.realmIndex);
                    const path = getCultivationPath(rival.pathId);
                    return (
                      <div key={rival.id} className="wood-card flex items-center gap-3 rounded-md p-2.5">
                        <div
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 border-[#3c2f23] text-xs font-bold text-white"
                          style={{ backgroundColor: rival.color }}
                        >
                          {rival.name.slice(0, 1)}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="truncate text-xs font-bold text-[#21261e]">
                              {rival.name}
                            </span>
                            <span className="shrink-0 font-mono text-[10px] font-semibold" style={{ color: realm.color }}>
                              {realm.name}
                            </span>
                          </div>
                          <div className="truncate text-[10px] text-[#5c5141]">
                            {rival.title} · {path?.elementLabel ?? ''}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Live status bar */}
              <div className="wood-card rounded-md p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-bold text-[#21261e]">
                    <Clock className="h-4 w-4 text-[#a33b2e]" />
                    <span>
                      {active.finished
                        ? 'Đã kết thúc trận đấu'
                        : `Còn lại: ${Math.ceil(active.remainingSec)} giây`}
                    </span>
                  </div>
                  <div className="font-mono text-sm font-bold text-[#2d6a4f] tabular-nums">
                    Thứ hạng hiện tại: #{active.playerRank}
                  </div>
                </div>
                <div className="mt-2 h-2.5 w-full overflow-hidden rounded border border-[#3c2f23] bg-[#d8cebb]">
                  <div
                    className="h-full bg-[#c94a29] transition-[width]"
                    style={{
                      width: `${Math.max(0, Math.min(100, Math.round((active.remainingSec / active.durationSec) * 100)))}%`,
                    }}
                  />
                </div>
                <p className="mt-2 text-xs font-medium text-[#4a4134]">{active.lastEvent}</p>
              </div>

              {/* Leaderboard */}
              <div className="space-y-2">
                {active.standings.map((s, idx) => {
                  const rank = idx + 1;
                  return (
                    <div
                      key={s.id}
                      className={`wood-card flex items-center justify-between gap-3 rounded-md px-3.5 py-2.5 ${
                        s.isPlayer ? 'ring-2 ring-[#2d6a4f]' : ''
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div
                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded font-mono text-xs font-bold ${
                            rank === 1
                              ? 'bg-[#e3a829] text-[#21261e]'
                              : rank === 2
                              ? 'bg-[#bfc4c9] text-[#21261e]'
                              : rank === 3
                              ? 'bg-[#c4875a] text-white'
                              : 'bg-[#e0d6c3] text-[#4a4134]'
                          }`}
                        >
                          #{rank}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-sm font-bold text-[#21261e]">
                              {s.name}
                            </span>
                            {s.isPlayer && (
                              <span className="rounded bg-[#2d6a4f] px-1.5 py-0.5 text-[9px] font-bold text-white">
                                BẠN
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-[#5c5141]">
                            <span style={{ color: s.pathColor }} className="font-semibold">
                              {s.realmName}
                            </span>{' '}
                            · {s.title}
                          </div>
                        </div>
                      </div>
                      <div className="shrink-0 text-right font-mono tabular-nums">
                        <div className="text-sm font-bold text-[#21261e]">{s.score} điểm</div>
                        <div className="text-[10px] text-[#5a5040]">
                          {s.catches} cá · max {s.biggestKg.toFixed(1)}kg
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Footer actions */}
              <div className="flex flex-wrap justify-end gap-2 pt-1">
                {active.finished ? (
                  <>
                    {!active.rewardClaimed ? (
                      <button
                        type="button"
                        onClick={onClaimReward}
                        className="amber-btn flex items-center gap-1.5 rounded px-5 py-2 text-xs font-bold"
                      >
                        <Award className="h-4 w-4" />
                        Nhận thưởng Hạng #{active.playerRank}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={onCloseTournament}
                        className="primary-btn rounded px-5 py-2 text-xs font-bold"
                      >
                        Đóng &amp; Thi đấu lại
                      </button>
                    )}
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={onClose}
                    className="primary-btn rounded px-5 py-2 text-xs font-bold"
                  >
                    Đóng bảng để tiếp tục câu!
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
