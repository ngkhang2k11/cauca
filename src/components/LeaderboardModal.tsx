import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { Crown, RefreshCw, Trophy, X } from 'lucide-react';
import { BIOME_LABELS } from '../game/fishCatalog';
import { formatWeightVi } from '../game/cultivation';
import type { HudSnapshot, LeaderboardEntry } from '../game/types';
import {
  LEADERBOARD_DEFAULT_LIMIT,
  fetchGlobalLeaderboard,
  getLeaderboardCacheSnapshot,
} from '../services/leaderboard';

interface LeaderboardModalProps {
  open: boolean;
  user: User | null;
  hud: HudSnapshot;
  onClose: () => void;
  onSignIn: () => void;
  onDeviceSignIn: () => void;
}

function formatCacheAge(fetchedAtMs: number): string {
  if (!fetchedAtMs) return '';
  const sec = Math.max(0, Math.floor((Date.now() - fetchedAtMs) / 1000));
  if (sec < 30) return 'Vừa cập nhật';
  if (sec < 60) return `${sec}s trước`;
  return `${Math.floor(sec / 60)} phút trước`;
}

export function LeaderboardModal({
  open,
  user,
  hud,
  onClose,
  onSignIn,
  onDeviceSignIn,
}: LeaderboardModalProps) {
  const [tab, setTab] = useState<'global' | 'cultivators'>('global');
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [fetchedAtMs, setFetchedAtMs] = useState(0);
  const [cooldownSec, setCooldownSec] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadBoard = async (forceRefresh = false) => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetchGlobalLeaderboard(LEADERBOARD_DEFAULT_LIMIT, forceRefresh);
      setEntries(res.entries);
      setFetchedAtMs(res.fetchedAtMs);
      setCooldownSec(getLeaderboardCacheSnapshot().refreshCooldownSec);
    } catch {
      setError('Không tải được bảng xếp hạng Firebase lúc này.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!open || !user) return;
    const snap = getLeaderboardCacheSnapshot();
    if (snap.entries.length > 0) {
      setEntries(snap.entries);
      setFetchedAtMs(snap.fetchedAtMs);
      setCooldownSec(snap.refreshCooldownSec);
    }
    if (!snap.cacheValid) {
      void loadBoard(false);
    }
  }, [open, user]);

  const isCoolingDown = cooldownSec > 0;

  useEffect(() => {
    if (!open || !isCoolingDown) return;
    const id = window.setInterval(() => {
      setCooldownSec(getLeaderboardCacheSnapshot().refreshCooldownSec);
    }, 1000);
    return () => window.clearInterval(id);
  }, [open, isCoolingDown]);

  if (!open) return null;

  const sortedAis = [...hud.aiMastersSummary].sort((a, b) => b.realmIndex - a.realmIndex);

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/55 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Bảng xếp hạng & Cao thủ"
      onClick={onClose}
    >
      <div
        className="wood-panel w-full max-w-lg rounded-lg p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#c9b99c] pb-3">
          <div className="flex items-center gap-2">
            <Crown className="h-5 w-5 text-[#d97706]" />
            <div>
              <h2 className="font-display text-xl font-bold text-[#21261e]">Bảng Xếp Hạng</h2>
              <p className="text-[11px] text-[#594f41]">
                Kỷ lục cá toàn server (Firebase) & cảnh giới tu tiên vô hạn của cao thủ AI
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="hud-btn flex h-8 w-8 items-center justify-center rounded"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-3 flex gap-2">
          <button
            type="button"
            onClick={() => setTab('global')}
            className={`flex-1 rounded px-3 py-1.5 text-xs font-bold ${
              tab === 'global' ? 'amber-btn' : 'hud-btn'
            }`}
          >
            <Trophy className="mr-1 inline h-3.5 w-3.5" />
            Cá Kỷ Lục Toàn Server
          </button>
          <button
            type="button"
            onClick={() => setTab('cultivators')}
            className={`flex-1 rounded px-3 py-1.5 text-xs font-bold ${
              tab === 'cultivators' ? 'amber-btn' : 'hud-btn'
            }`}
          >
            Tu Tiên AI & Bạn
          </button>
        </div>

        {tab === 'global' ? (
          <div className="mt-3">
            {!user ? (
              <div className="rounded bg-[#ebe3d2] p-4 text-center">
                <p className="text-xs font-medium text-[#3d3429]">
                  Đăng nhập Google hoặc Chơi bằng thiết bị để xem & tự động ghi kỷ lục lên bảng xếp hạng toàn server.
                </p>
                <div className="mt-3 flex justify-center gap-2">
                  <button type="button" onClick={onDeviceSignIn} className="primary-btn rounded px-3 py-1.5 text-xs font-bold">
                    Chơi bằng thiết bị
                  </button>
                  <button type="button" onClick={onSignIn} className="amber-btn rounded px-3 py-1.5 text-xs font-bold">
                    Đăng nhập Google
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="mb-2 flex items-center justify-between text-[11px] text-[#594f41]">
                  <span>
                    Top {LEADERBOARD_DEFAULT_LIMIT} cá nặng nhất
                    {fetchedAtMs > 0 ? ` · ${formatCacheAge(fetchedAtMs)}` : ''}
                  </span>
                  <button
                    type="button"
                    disabled={loading || cooldownSec > 0}
                    onClick={() => void loadBoard(true)}
                    className="hud-btn flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-bold disabled:opacity-55"
                  >
                    <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
                    {cooldownSec > 0 ? `Làm mới (${cooldownSec}s)` : 'Làm mới'}
                  </button>
                </div>
                {error && (
                  <div className="mb-2 rounded border border-[#a33b2e] bg-[#f8e1e0] px-3 py-2 text-[11px] text-[#782624]">
                    {error}
                  </div>
                )}
                <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
                  {entries.length === 0 && !loading && !error ? (
                    <div className="rounded bg-[#ebe3d2] p-4 text-center text-xs text-[#594f41]">
                      Chưa có kỷ lục nào trên server. Câu một con cá để mở bảng!
                    </div>
                  ) : (
                    entries.map((entry, idx) => (
                      <div
                        key={entry.ownerId}
                        className={`flex items-center justify-between gap-2 rounded border px-3 py-2 ${
                          entry.ownerId === user.uid
                            ? 'border-[#2d6a4f] bg-[#e3f1e8]'
                            : 'border-[#c9b99c] bg-[#f8f4ea]'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded bg-[#3c2f23] font-mono text-[11px] font-bold text-[#ffdf7e]">
                            {idx + 1}
                          </span>
                          <div className="min-w-0">
                            <div className="truncate text-xs font-bold text-[#21261e]">
                              {entry.displayName} · <span className="text-[#6b3d8f]">{entry.realmLabel}</span>
                            </div>
                            <div className="truncate text-[10px] text-[#594f41]">
                              {entry.fishName} · {BIOME_LABELS[entry.biome] ?? entry.biome} · Seed {entry.worldSeed}
                            </div>
                          </div>
                        </div>
                        <div className="shrink-0 text-right font-mono text-xs font-bold text-[#8a5420] tabular-nums">
                          {entry.weightDisplay || formatWeightVi(entry.weightKg)}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </>
            )}
          </div>
        ) : (
          <div className="mt-3 max-h-72 space-y-1.5 overflow-y-auto pr-1">
            <div className="flex items-center justify-between rounded border-2 border-[#2d6a4f] bg-[#e3f1e8] px-3 py-2">
              <div>
                <div className="text-xs font-bold text-[#1d4433]">Bạn (Người chơi)</div>
                <div className="text-[10px] text-[#2e5e46]">Lực: {hud.playerPowerDisplay}</div>
              </div>
              <span className="font-mono text-xs font-bold text-[#6b3d8f]">{hud.realmLabel}</span>
            </div>
            {sortedAis.map((m) => (
              <div
                key={m.id}
                className="flex items-center justify-between rounded border border-[#c9b99c] bg-[#f8f4ea] px-3 py-2"
              >
                <div className="flex items-center gap-2">
                  <span
                    className="h-3 w-3 rounded-full border border-[#21261e]"
                    style={{ backgroundColor: m.color }}
                  />
                  <div>
                    <div className="text-xs font-bold text-[#21261e]">
                      {m.name} {m.clashing ? '⚔️' : ''}
                    </div>
                    <div className="text-[10px] text-[#594f41]">
                      Khu: {m.layer === 'ocean' ? 'Biển' : m.layer === 'city' ? 'Thành Phố' : 'Mặt đất'}
                      {m.clashing ? ' · Đang đấu cần!' : ''}
                    </div>
                  </div>
                </div>
                <span className="font-mono text-[11px] font-bold text-[#6b3d8f]">{m.realmLabel}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
