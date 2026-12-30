import { useState, type ReactNode } from 'react';
import { ArrowLeftRight, BookOpen, Building2, Crown, Flame, Gamepad2, LayoutGrid, Pause, Save, Sparkles, Trophy, Users, Volume2, VolumeX, X } from 'lucide-react';
import { getTreasureMapById } from '../game/citySystems';
import { formatBigNumber, formatWeightVi } from '../game/cultivation';
import { BIOME_LABELS, HABITAT_LABELS, getRodTier } from '../game/fishCatalog';
import type { HudSnapshot, P2PStatusInfo } from '../game/types';
import { FishPixelIcon } from './FishIcon';

interface GameHudProps {
  hud: HudSnapshot;
  p2pStatus: P2PStatusInfo;
  showTouchControls: boolean;
  miniMapSlot?: ReactNode;
  onOpenSaves: () => void;
  onOpenCodex: () => void;
  onOpenP2P: () => void;
  onOpenCity: () => void;
  onOpenTournament: () => void;
  onOpenSanctuary: () => void;
  onOpenCampfire: () => void;
  onOpenLeaderboard: () => void;
  onToggleTouchControls: () => void;
  onCastSkill: () => void;
  onCallRaidAssist: () => void;
  onStartDuelNear: () => void;
  onStartAiClashNear: () => void;
  onClaimDuel: () => void;
  onToggleBoat: () => void;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onDismissCatch: () => void;
  onInteractPortal: () => void;
  onInvitePeerClash: (stakeStones?: number) => void;
  onOpenTradePeer: () => void;
  onAcceptPeerClash: () => void;
  onDeclinePeerClash: () => void;
  onCancelPeerClash: () => void;
}

function formatClock(timeOfDay: number): string {
  // 0.0 = 05:00 dawn, 0.28 = 11:43, 0.65 = 20:36
  const totalMinutes = Math.floor(((timeOfDay * 24 + 5) % 24) * 60);
  const hh = String(Math.floor(totalMinutes / 60)).padStart(2, '0');
  const mm = String(totalMinutes % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function GameHud({
  hud,
  p2pStatus,
  showTouchControls,
  miniMapSlot,
  onOpenSaves,
  onOpenCodex,
  onOpenP2P,
  onOpenCity,
  onOpenTournament,
  onOpenSanctuary,
  onOpenCampfire,
  onOpenLeaderboard,
  onToggleTouchControls,
  onCastSkill,
  onCallRaidAssist,
  onStartDuelNear,
  onStartAiClashNear,
  onClaimDuel,
  onToggleBoat,
  onToggleMute,
  onTogglePause,
  onDismissCatch,
  onInteractPortal,
  onInvitePeerClash,
  onOpenTradePeer,
  onAcceptPeerClash,
  onDeclinePeerClash,
  onCancelPeerClash,
}: GameHudProps) {
  const [clashStake, setClashStake] = useState<0 | 5 | 15 | 30>(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const rod = getRodTier(hud.rodLevel);
  const activeMap = getTreasureMapById(hud.rpg.activeMapId);
  const activeMapCharges = activeMap ? hud.rpg.ownedMaps[activeMap.id] ?? 0 : 0;

  const portalLabel = hud.nearPortal
    ? hud.nearPortal.kind === 'enter_cave'
      ? `Vào ${hud.nearPortal.label} [F]`
      : hud.nearPortal.kind === 'exit_cave'
      ? 'Lên khỏi hang động [F]'
      : hud.nearPortal.kind === 'enter_city'
      ? 'Vào Thành Phố Ngư Hải [F]'
      : hud.nearPortal.kind === 'exit_city'
      ? 'Về Rừng & Suối [F]'
      : hud.nearPortal.kind === 'open_shop'
      ? 'Mở Tiệm Cần & Thuyền [F]'
      : hud.nearPortal.kind === 'open_inn'
      ? 'Vào Quán Ăn & Đan Dược [F]'
      : hud.nearPortal.kind === 'open_market'
      ? 'Mở Chợ Giao Dịch [F]'
      : hud.nearPortal.kind === 'open_arena'
      ? 'Mở Đấu Trường AI [F]'
      : hud.nearPortal.kind === 'open_pavilion'
      ? 'Vào Võ Đường Công Pháp [F]'
      : hud.nearPortal.label
    : '';

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-2.5 pt-[max(0.625rem,env(safe-area-inset-top))] pb-[max(0.625rem,env(safe-area-inset-bottom))] sm:p-5">
      {/* Top Row: Two Compact Perimeter Corner Clusters */}
      <div className="flex items-start justify-between gap-2 sm:gap-3">
        {/* Top-left: Location / Seed / Progression (compact on mobile!) */}
        <div className="hud-plate max-w-[60vw] rounded-md px-2.5 py-1.5 sm:max-w-none sm:px-3.5 sm:py-2.5">
          <div className="flex flex-wrap items-center gap-x-1.5 text-[11px] font-bold text-[#21261e] sm:gap-x-2 sm:text-xs">
            <span className="truncate">{hud.biomeLabel}</span>
            {hud.zoneLabel && hud.zoneLabel !== hud.biomeLabel && (
              <span className="hidden items-center gap-x-2 sm:inline-flex">
                <span className="text-[#8a7d69]">·</span>
                <span className="font-semibold text-[#47533f]">{hud.zoneLabel}</span>
              </span>
            )}
            {hud.underCanopy && (
              <span className="hidden items-center gap-x-2 sm:inline-flex">
                <span className="text-[#8a7d69]">·</span>
                <span className="font-semibold text-[#2d6a4f]">Dưới tán</span>
              </span>
            )}
          </div>
          <div className="mt-1 hidden flex-wrap items-center gap-x-2 font-mono text-[11px] text-[#52483b] tabular-nums sm:flex">
            <span>{hud.worldSeed}</span>
            <span aria-hidden="true">·</span>
            <span>
              {Math.round(hud.playerX)}, {Math.round(hud.playerY)}
            </span>
            <span aria-hidden="true">·</span>
            <span>{formatClock(hud.timeOfDay)}</span>
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 border-t border-[#d8cbb5] pt-0.5 font-mono text-[10px] font-semibold text-[#2e382c] tabular-nums sm:mt-1.5 sm:gap-x-2 sm:pt-1.5 sm:text-xs">
            <span>{formatBigNumber(hud.coins)} xu</span>
            <span className="text-[#9e917c]" aria-hidden="true">·</span>
            <span>{hud.totalCaught} cá</span>
            <span className="hidden text-[#9e917c] sm:inline" aria-hidden="true">·</span>
            <span className="hidden font-sans text-[11px] font-medium text-[#5c4f3d] sm:inline">{rod.name}</span>
          </div>
          {/* Survival Bars: HP (Máu), Food (Thức ăn), Stamina (TL) */}
          <div className="mt-1 grid grid-cols-3 gap-1 border-t border-[#d8cbb5] pt-1 sm:mt-1.5 sm:gap-1.5 sm:pt-1.5">
            <div className="min-w-0 sm:min-w-[66px]">
              <div className="flex items-center justify-between font-mono text-[8px] font-bold text-[#8a2320] tabular-nums sm:text-[9px]">
                <span className="sm:hidden">HP</span>
                <span className="hidden sm:inline">Máu</span>
                <span>{Math.round(hud.rpg.hp)}</span>
              </div>
              <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-sm border border-[#4a2624] bg-[#e2d4d2] sm:h-2">
                <div
                  className={`h-full transition-[width] duration-150 ${
                    hud.rpg.hp / Math.max(1, hud.rpg.maxHp) < 0.3 ? 'animate-pulse bg-[#dc2626]' : 'bg-[#c0392b]'
                  }`}
                  style={{ width: `${Math.min(100, Math.max(0, Math.round((hud.rpg.hp / Math.max(1, hud.rpg.maxHp)) * 100)))}%` }}
                />
              </div>
            </div>
            <div className="min-w-0 sm:min-w-[66px]">
              <div className="flex items-center justify-between font-mono text-[8px] font-bold text-[#8c5210] tabular-nums sm:text-[9px]">
                <span className="sm:hidden">Ăn</span>
                <span className="hidden sm:inline">Thức ăn</span>
                <span>{Math.round(hud.rpg.food)}</span>
              </div>
              <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-sm border border-[#4f391b] bg-[#e6dccb] sm:h-2">
                <div
                  className={`h-full transition-[width] duration-150 ${
                    hud.rpg.food / Math.max(1, hud.rpg.maxFood) < 0.2 ? 'animate-pulse bg-[#ea580c]' : 'bg-[#d97706]'
                  }`}
                  style={{ width: `${Math.min(100, Math.max(0, Math.round((hud.rpg.food / Math.max(1, hud.rpg.maxFood)) * 100)))}%` }}
                />
              </div>
            </div>
            <div className="min-w-0 sm:min-w-[66px]">
              <div className="flex items-center justify-between font-mono text-[8px] font-bold text-[#1f563e] tabular-nums sm:text-[9px]">
                <span className="sm:hidden">TL</span>
                <span className="hidden sm:inline">Thể lực</span>
                <span>{Math.round(hud.rpg.stamina)}</span>
              </div>
              <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-sm border border-[#243d30] bg-[#d3e0d8] sm:h-2">
                <div
                  className="h-full bg-[#2d6a4f] transition-[width] duration-150"
                  style={{ width: `${Math.min(100, Math.max(0, Math.round((hud.rpg.stamina / Math.max(1, hud.rpg.maxStamina)) * 100)))}%` }}
                />
              </div>
            </div>
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 border-t border-[#e2d8c5] pt-0.5 font-mono text-[9px] font-semibold text-[#47533f] tabular-nums sm:mt-1 sm:gap-x-2 sm:pt-1 sm:text-[10px]">
            <span className="truncate text-[#6b3d8f]">{hud.realmLabel}</span>
            <span className="text-[#9e917c]" aria-hidden="true">·</span>
            <span>Lực {hud.playerPowerDisplay}</span>
            {hud.weather !== 'clear' && (
              <span className="hidden items-center gap-x-2 sm:inline-flex">
                <span className="text-[#9e917c]" aria-hidden="true">·</span>
                <span className="text-[#1e6478]">{hud.weatherLabel}</span>
              </span>
            )}
            {hud.secretRealmSec > 0 && (
              <>
                <span className="text-[#9e917c]" aria-hidden="true">·</span>
                <span className="text-[#8854d0]">Bí Cảnh {Math.ceil(hud.secretRealmSec)}s</span>
              </>
            )}
            {activeMap && activeMapCharges > 0 && (
              <span className="hidden items-center gap-x-2 sm:inline-flex">
                <span className="text-[#9e917c]" aria-hidden="true">·</span>
                <span className="text-[#2d6a4f]">Bản đồ ({activeMapCharges})</span>
              </span>
            )}
            {hud.rpg.liveBait && hud.rpg.liveBait.charges > 0 && (
              <span className="hidden items-center gap-x-2 sm:inline-flex">
                <span className="text-[#9e917c]" aria-hidden="true">·</span>
                <span className="text-[#9e6514]">Mồi sống ({hud.rpg.liveBait.charges})</span>
              </span>
            )}
          </div>
        </div>

        {/* Top-right: Collapsible 3-button strip on mobile, full row on desktop */}
        <div className="pointer-events-auto relative flex flex-col items-end gap-1.5 sm:gap-2">
          {/* Mobile compact top-right strip */}
          <div className="flex items-center gap-1.5 sm:hidden">
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenP2P();
              }}
              aria-label="Phòng P2P"
              className={`hud-btn flex h-9 w-9 items-center justify-center rounded ${
                p2pStatus.mode === 'connected' ? 'border-[#2d6a4f] bg-[#e3f1e8]' : ''
              }`}
            >
              <Users className="h-4 w-4 text-[#2d6a4f]" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                setMobileMenuOpen((v) => !v);
              }}
              aria-label={mobileMenuOpen ? 'Đóng menu' : 'Mở menu tính năng'}
              className={`hud-btn flex h-9 w-9 items-center justify-center rounded ${
                mobileMenuOpen ? 'border-[#8a5420] bg-[#fde4c4]' : ''
              }`}
            >
              {mobileMenuOpen ? <X className="h-4 w-4 text-[#21261e]" /> : <LayoutGrid className="h-4 w-4 text-[#21261e]" />}
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onTogglePause();
              }}
              aria-label="Tạm dừng"
              className="hud-btn flex h-9 w-9 items-center justify-center rounded"
            >
              <Pause className="h-4 w-4 text-[#3d3429]" />
            </button>
          </div>

          {/* Mobile expandable compact menu grid */}
          {mobileMenuOpen && (
            <div className="wood-panel grid w-52 grid-cols-3 gap-1.5 rounded-md p-2 sm:hidden">
              {[
                { label: 'BXH', icon: <Crown className="h-4 w-4 text-[#d97706]" />, onClick: onOpenLeaderboard },
                { label: 'Bếp lửa', icon: <Flame className="h-4 w-4 text-[#ea580c]" />, onClick: onOpenCampfire },
                { label: 'Động phủ', icon: <Sparkles className="h-4 w-4 text-[#6b3d8f]" />, onClick: onOpenSanctuary },
                { label: 'Thành phố', icon: <Building2 className="h-4 w-4 text-[#7c4d21]" />, onClick: onOpenCity },
                { label: 'Đấu trường', icon: <Trophy className="h-4 w-4 text-[#9e6514]" />, onClick: onOpenTournament },
                { label: 'Lưu game', icon: <Save className="h-4 w-4 text-[#8a5420]" />, onClick: onOpenSaves },
                { label: 'Sổ tay', icon: <BookOpen className="h-4 w-4 text-[#2d6a4f]" />, onClick: onOpenCodex },
                {
                  label: hud.muted ? 'Bật tiếng' : 'Tắt tiếng',
                  icon: hud.muted ? <VolumeX className="h-4 w-4 text-[#7d3632]" /> : <Volume2 className="h-4 w-4 text-[#3d3429]" />,
                  onClick: onToggleMute,
                },
                {
                  label: showTouchControls ? 'Ẩn nút' : 'Hiện nút',
                  icon: <Gamepad2 className="h-4 w-4 text-[#2d6a4f]" />,
                  onClick: onToggleTouchControls,
                },
              ].map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    item.onClick();
                  }}
                  className="hud-btn flex flex-col items-center justify-center gap-0.5 rounded px-1 py-2 text-[9px] font-bold text-[#21261e]"
                >
                  {item.icon}
                  <span className="leading-none">{item.label}</span>
                </button>
              ))}
            </div>
          )}

          {/* Desktop full utility button row */}
          <div className="hidden items-center justify-end gap-2 sm:flex">
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenLeaderboard();
              }}
              aria-label="Bảng xếp hạng"
              title="Bảng Xếp Hạng Cá Kỷ Lục & Tu Tiên AI"
              className="hud-btn flex h-9 w-9 items-center justify-center rounded sm:h-10 sm:w-10"
            >
              <Crown className="h-4 w-4 text-[#d97706]" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenCampfire();
              }}
              aria-label="Bếp lửa nướng cá"
              title="Bếp lửa nướng cá [K]"
              className="hud-btn flex h-9 w-9 items-center justify-center rounded sm:h-10 sm:w-10"
            >
              <Flame className="h-4 w-4 text-[#ea580c]" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleTouchControls();
              }}
              aria-label="Điều khiển cảm ứng"
              title={showTouchControls ? 'Ẩn nút cảm ứng' : 'Bật nút cảm ứng di động'}
              className={`hud-btn flex h-9 w-9 items-center justify-center rounded sm:h-10 sm:w-10 ${
                showTouchControls ? 'border-[#2d6a4f] bg-[#e3f1e8]' : ''
              }`}
            >
              <Gamepad2 className="h-4 w-4 text-[#2d6a4f]" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenSanctuary();
              }}
              aria-label="Động Phủ Tu Ngư"
              title="Linh Trì, Lai Tạo, Dị Vật & Đấu Giá Đêm [V]"
              className="hud-btn flex h-9 w-9 items-center justify-center rounded sm:h-10 sm:w-10"
            >
              <Sparkles className="h-4 w-4 text-[#6b3d8f]" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenCity();
              }}
              aria-label="Thành Phố Ngư Hải"
              title="Thành Phố Ngư Hải [C]"
              className="hud-btn flex h-10 w-10 items-center justify-center rounded"
            >
              <Building2 className="h-4 w-4 text-[#7c4d21]" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenTournament();
              }}
              aria-label="Đấu Trường Câu Cá AI"
              title="Đấu Trường Câu Cá AI"
              className={`hud-btn flex h-10 w-10 items-center justify-center rounded ${
                hud.activeTournament && !hud.activeTournament.finished
                  ? 'border-[#c94a29] bg-[#f8e7e0]'
                  : ''
              }`}
            >
              <Trophy className="h-4 w-4 text-[#9e6514]" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenSaves();
              }}
              aria-label="Lưu tiến trình"
              title="Lưu tiến trình (1–3 ô)"
              className="hud-btn flex h-10 w-10 items-center justify-center rounded"
            >
              <Save className="h-4 w-4 text-[#8a5420]" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenCodex();
              }}
              aria-label="Sổ tay cá và cần câu"
              title="Sổ tay cá & nâng cấp cần"
              className="hud-btn flex h-10 w-10 items-center justify-center rounded"
            >
              <BookOpen className="h-4 w-4 text-[#2d6a4f]" />
            </button>
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenP2P();
            }}
            aria-label="Phòng P2P"
            title={
              p2pStatus.mode === 'connected'
                ? `Đang nối P2P (${p2pStatus.roomId})`
                : 'Chơi cùng bạn qua P2P'
            }
            className={`hud-btn relative flex h-10 w-10 items-center justify-center rounded ${
              p2pStatus.mode === 'connected' ? 'border-[#2d6a4f] bg-[#e3f1e8]' : ''
            }`}
          >
            <Users className="h-4 w-4 text-[#2d6a4f]" />
            {p2pStatus.mode === 'connected' && (
              <span className="sr-only">Đang kết nối P2P</span>
            )}
          </button>
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            aria-label={hud.muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
            title="Âm thanh [M]"
            className="hud-btn flex h-10 w-10 items-center justify-center rounded"
          >
            {hud.muted ? <VolumeX className="h-4 w-4 text-[#7d3632]" /> : <Volume2 className="h-4 w-4 text-[#3d3429]" />}
          </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onTogglePause();
              }}
              aria-label="Tạm dừng"
              title="Tạm dừng [P / Esc]"
              className="hud-btn flex h-10 w-10 items-center justify-center rounded"
            >
              <Pause className="h-4 w-4 text-[#3d3429]" />
            </button>
          </div>

          {/* Mini-map & Seed Bookmarks */}
          {miniMapSlot}

          {/* Live AI Tournament mini-card */}
          {hud.activeTournament && (
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenTournament();
              }}
              className="hud-plate flex items-center gap-2 rounded px-3 py-1.5 text-left text-[11px] font-bold text-[#21261e] hover:bg-[#f7f1e6]"
            >
              <Trophy className="h-3.5 w-3.5 shrink-0 text-[#c94a29]" />
              <span className="font-mono tabular-nums">
                #{hud.activeTournament.playerRank} ·{' '}
                {hud.activeTournament.finished
                  ? 'Đã xong!'
                  : `${Math.ceil(hud.activeTournament.remainingSec)}s`}
              </span>
            </button>
          )}

          {/* Live 1v1 Duel mini-card */}
          {hud.activeDuel && (
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                if (hud.activeDuel?.finished) onClaimDuel();
                else onOpenSanctuary();
              }}
              className="hud-plate flex items-center gap-2 rounded border-[#8854d0] bg-[#f4eefb] px-3 py-1.5 text-left text-[11px] font-bold text-[#3f2664]"
            >
              <span className="font-mono tabular-nums">
                1v1: {hud.activeDuel.playerBestScore} vs {hud.activeDuel.rivalBestScore} ·{' '}
                {hud.activeDuel.finished ? 'Nhận thưởng!' : `${Math.ceil(hud.activeDuel.remainingSec)}s`}
              </span>
            </button>
          )}

          {/* Tribulation banner */}
          {hud.tribulation?.active && (
            <div className="rounded border-2 border-[#a33b2e] bg-[#361614] px-3 py-1.5 font-mono text-[11px] font-bold text-[#ffdf7e]">
              THIÊN KIẾP! Né sét &amp; câu 1 cá ({Math.ceil(hud.tribulation.remainingSec)}s)
            </div>
          )}
        </div>
      </div>

      {/* Bottom Area: Contextual Fishing Prompt / Reeling Gauge / Catch Toast */}
      <div className={`flex flex-col items-center gap-1.5 sm:gap-2.5 ${showTouchControls ? 'pb-24 sm:pb-0' : ''}`}>
        {hud.toastText && hud.fishingPhase !== 'caught' && (
          <div className="hud-plate max-w-[90vw] rounded px-3 py-1.5 text-center text-[11px] font-semibold text-[#21261e] sm:max-w-md sm:px-4 sm:py-2 sm:text-xs">
            {hud.toastText}
          </div>
        )}

        {hud.fishingPhase === 'reeling' && (
          <div className="hud-plate w-full max-w-sm rounded-md p-2.5 sm:p-3.5">
            <div className="flex items-center justify-between text-[11px] font-bold sm:text-xs">
              <span className={hud.fishThrashing ? 'text-[#a33b2e]' : 'text-[#2d6a4f]'}>
                {hud.fishThrashing
                  ? 'Cá quẫy mạnh — thả tay!'
                  : showTouchControls
                  ? 'An toàn — giữ KÉO!'
                  : 'An toàn — giữ Space / Chuột kéo cá'}
              </span>
              <span className="font-mono tabular-nums text-[#3f362b]">
                {Math.round(hud.reelProgress * 100)}%
              </span>
            </div>
            {hud.activeFishPowerDisplay && (
              <div className="mt-1 flex items-center justify-between font-mono text-[10px] text-[#5c5040] tabular-nums">
                <span>Lực cá: {hud.activeFishPowerDisplay}</span>
                <span>Lực bạn: {hud.playerPowerDisplay}</span>
              </div>
            )}
            {/* Progress bar */}
            <div className="mt-2 h-3 w-full overflow-hidden rounded border border-[#3c2f23] bg-[#d8cebb]">
              <div
                className="h-full bg-[#2d6a4f] transition-[width] duration-75"
                style={{ width: `${Math.round(hud.reelProgress * 100)}%` }}
              />
            </div>
            {/* Tension gauge */}
            <div className="mt-2 flex items-center justify-between text-[11px] font-medium text-[#544a3c]">
              <span>Độ căng dây</span>
              <span className="font-mono tabular-nums">{Math.round(hud.reelTension * 100)}%</span>
            </div>
            <div className="mt-1 h-2.5 w-full overflow-hidden rounded border border-[#3c2f23] bg-[#d8cebb]">
              <div
                className={`h-full transition-[width] duration-75 ${
                  hud.reelTension > 0.78
                    ? 'bg-[#c0423e]'
                    : hud.reelTension > 0.52
                    ? 'bg-[#d4912d]'
                    : 'bg-[#5c9e72]'
                }`}
                style={{ width: `${Math.round(hud.reelTension * 100)}%` }}
              />
            </div>
            {hud.activeRaidInfo && (hud.activeRaidInfo.isRaidBoss || hud.activeRaidInfo.activeAnglers > 1) && (
              <div className="mt-2 rounded border border-[#a33b2e] bg-[#361614] px-2.5 py-2 text-[10px] text-[#ffe9b5]">
                <div className="flex items-center justify-between font-bold">
                  <span>{hud.activeRaidInfo.isRaidBoss ? `CÁ VẠN CÂN · ~${formatWeightVi(hud.activeRaidInfo.estWeightKg)}` : 'HỢP SỨC KÉO CÁ'}</span>
                  <span className="font-mono text-[#ffdf7e]">
                    {hud.activeRaidInfo.activeAnglers}/{hud.activeRaidInfo.minAnglersRequired} người
                  </span>
                </div>
                {hud.activeRaidInfo.helperNames.length > 0 && (
                  <div className="mt-0.5 text-[#c8e8c8]">
                    Đang kéo phụ: {hud.activeRaidInfo.helperNames.join(', ')}
                  </div>
                )}
                <button
                  type="button"
                  tabIndex={-1}
                  disabled={hud.activeRaidInfo.assistCooldown > 0}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onCallRaidAssist();
                  }}
                  className="pointer-events-auto mt-1.5 w-full rounded bg-[#eab308] px-2.5 py-1 text-[10px] font-bold text-[#211a08] disabled:opacity-55"
                >
                  {hud.activeRaidInfo.assistCooldown > 0
                    ? `Gọi thêm trợ lực (${Math.ceil(hud.activeRaidInfo.assistCooldown)}s)`
                    : 'Gọi cao thủ AI / bạn câu trợ lực [H]'}
                </button>
              </div>
            )}
            {hud.activeRaidInfo?.coachTip && (
              <div className="mt-1.5 rounded bg-[#ebe3d2] px-2 py-1 text-[10px] font-semibold text-[#3a3126]">
                Gợi ý AI: {hud.activeRaidInfo.coachTip}
              </div>
            )}
            {hud.fishSkillCast && (
              <div className="mt-2 rounded bg-[#fbe4e1] px-2 py-1 text-[10px] font-bold text-[#9c2a21]">
                Cá tung chiêu: {hud.fishSkillCast.name} ({hud.fishSkillCast.remainingSec.toFixed(1)}s)
              </div>
            )}
            <button
              type="button"
              tabIndex={-1}
              disabled={hud.skillCooldown > 0}
              onClick={(e) => {
                e.currentTarget.blur();
                onCastSkill();
              }}
              className="pointer-events-auto amber-btn mt-2 w-full rounded px-3 py-1.5 text-[11px] font-bold disabled:opacity-50"
            >
              {hud.skillCooldown > 0
                ? `${hud.skillName} (hồi ${Math.ceil(hud.skillCooldown)}s)`
                : `Xuất chiêu ${hud.skillName} [Q]`}
            </button>
          </div>
        )}

        {hud.fishingPhase === 'caught' && hud.lastCatch && (
          <div className="pointer-events-auto wood-panel flex w-full max-w-sm items-center gap-2.5 rounded-lg p-2.5 sm:gap-4 sm:p-4">
            <div className="flex h-14 w-16 shrink-0 items-center justify-center rounded border-2 border-[#75624c] bg-[#dce8e1] sm:h-16 sm:w-20">
              <FishPixelIcon species={hud.lastCatch.species} size={52} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[10px] font-semibold text-[#6e5a3b] sm:text-[11px]">
                {hud.lastCatch.species.rarityLabel} · {BIOME_LABELS[hud.lastCatch.biome]}
                {hud.lastCatch.isNewSpecies ? ' · Loài mới!' : hud.lastCatch.isNewBest ? ' · Kỷ lục mới!' : ''}
              </div>
              <h3 className="truncate font-display text-lg font-bold text-[#21261e] sm:text-xl">
                {hud.lastCatch.species.name}
              </h3>
              <div className="mt-0.5 font-mono text-xs text-[#43392e] tabular-nums">
                {formatWeightVi(hud.lastCatch.weightKg)} · {hud.lastCatch.lengthCm} cm · +{formatBigNumber(hud.lastCatch.coinsEarned)} xu
              </div>
              <div className="mt-0.5 font-mono text-[11px] text-[#5a3b82] tabular-nums">
                +{formatBigNumber(hud.lastCatch.xpEarned)} Tu Vi
                {hud.lastCatch.powerDisplay ? ` · Lực cá ${hud.lastCatch.powerDisplay}` : ''}
              </div>
            </div>
            <button
              type="button"
              onClick={onDismissCatch}
              className="primary-btn shrink-0 rounded px-3.5 py-2 text-xs font-semibold"
            >
              Tiếp
            </button>
          </div>
        )}

        {/* Incoming P2P Rod Tug-of-War Invite */}
        {hud.pendingClashInvite && !hud.activeClash && (
          <div className="pointer-events-auto wood-panel flex w-full max-w-sm items-center justify-between gap-2.5 rounded-md border-[#d99b26] px-3.5 py-2.5">
            <div className="min-w-0 text-xs font-bold text-[#21261e]">
              {hud.pendingClashInvite.peerName} thách Đấu Cần
              {hud.pendingClashInvite.stakeStones > 0 ? (
                <span className="ml-1 font-mono text-[#9e6514]">
                  (Cược {hud.pendingClashInvite.stakeStones} LT)
                </span>
              ) : '!'}
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={onAcceptPeerClash}
                className="amber-btn rounded px-2.5 py-1 text-[11px] font-bold"
              >
                Nhận
              </button>
              <button
                type="button"
                onClick={onDeclinePeerClash}
                className="hud-btn rounded px-2.5 py-1 text-[11px] font-semibold"
              >
                Bỏ qua
              </button>
            </div>
          </div>
        )}

        {/* Active P2P / AI Rod Tug-of-War Clash Bar */}
        {hud.fishingPhase === 'rod_clash' && hud.activeClash && (
          <div className="pointer-events-auto wood-panel w-full max-w-md rounded-md border-[#d99b26] p-2.5 sm:p-3.5">
            <div className="flex items-center justify-between gap-1 text-[11px] font-bold text-[#21261e] sm:text-xs">
              <span className="text-[#1f6a46]">Bạn ({hud.activeClash.localPullDisplay})</span>
              <span className="font-mono text-[11px] text-[#9e6514]">
                {hud.activeClash.isAiOpponent ? 'ĐẤU CẦN AI' : 'ĐẤU CẦN P2P'}
                {hud.activeClash.stakeStones > 0 ? ` · ${hud.activeClash.stakeStones} LT` : ''}
              </span>
              <span className="text-[#a33b2e]">
                {hud.activeClash.opponentName} ({hud.activeClash.opponentPullDisplay})
              </span>
            </div>
            <div className="relative mt-2 h-4 w-full overflow-hidden rounded border-2 border-[#3c2f23] bg-[#d8cebb]">
              <div
                className="absolute inset-y-0 left-0 bg-[#2d6a4f] transition-[width] duration-75"
                style={{ width: `${100 - hud.activeClash.progressPct}%` }}
              />
              <div
                className="absolute inset-y-0 right-0 bg-[#c0423e] transition-[width] duration-75"
                style={{ width: `${hud.activeClash.progressPct}%` }}
              />
              <div
                className="absolute inset-y-0 w-1.5 -translate-x-1/2 bg-[#ffdf7e] shadow"
                style={{ left: `${hud.activeClash.progressPct}%` }}
              />
              <div className="pointer-events-none absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 bg-[#21261e]/40" />
            </div>
            <div className="mt-2 flex items-center justify-between gap-2 text-[11px] font-medium text-[#4a3f32]">
              <span className="truncate">
                {hud.activeClash.isBeingDragged
                  ? 'Đang bị kéo lết! Space + lùi chân!'
                  : 'Space + đi lùi để kéo mạnh hơn!'}
              </span>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  tabIndex={-1}
                  disabled={hud.activeClash.skillCooldown > 0}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onCastSkill();
                  }}
                  className="amber-btn rounded px-2.5 py-1 text-[10px] font-bold disabled:opacity-55"
                >
                  {hud.activeClash.skillCooldown > 0
                    ? `${Math.ceil(hud.activeClash.skillCooldown)}s`
                    : `${hud.activeClash.skillName} [Q]`}
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onCancelPeerClash();
                  }}
                  className="hud-btn rounded px-2 py-1 text-[10px] font-semibold"
                >
                  Thu dây
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Drag indicator while fighting a heavy fish */}
        {hud.fishingPhase === 'reeling' && hud.isBeingDragged && (
          <div className="rounded border border-[#a33b2e] bg-[#361614] px-3 py-1 text-[11px] font-bold text-[#ffdf7e]">
            Cá kéo bạn xê dịch! Giữ WASD lùi lại để trụ chân!
          </div>
        )}

        {/* Challenge / Trade with Connected P2P Friend */}
        {hud.fishingPhase === 'idle' && hud.nearPeer && !hud.activeClash && !hud.pendingClashInvite && (
          <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5">
            {hud.nearPeer.sameLayer && (
              <div className="hud-plate flex items-center gap-1 rounded px-2 py-1 text-[10px] font-bold">
                <span className="text-[#5c4f3d]">Cược:</span>
                {([0, 5, 15, 30] as const).map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      setClashStake(amt);
                    }}
                    className={`rounded px-1.5 py-0.5 font-mono ${
                      clashStake === amt ? 'bg-[#d97706] text-white' : 'bg-[#e6dccb] text-[#3d3429]'
                    }`}
                  >
                    {amt}
                  </button>
                ))}
                <span className="text-[#5c4f3d]">LT</span>
              </div>
            )}
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onInvitePeerClash(clashStake);
              }}
              className="amber-btn rounded px-3.5 py-1.5 text-xs font-bold shadow-md"
            >
              {hud.nearPeer.sameLayer
                ? `Đấu cần ${hud.nearPeer.name}${clashStake > 0 ? ` (${clashStake} LT)` : ''}`
                : `${hud.nearPeer.name} đang ở ${hud.nearPeer.layerLabel}`}
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenTradePeer();
              }}
              className="primary-btn flex items-center gap-1 rounded px-3 py-1.5 text-xs font-bold shadow-md"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
              Giao dịch P2P
            </button>
          </div>
        )}

        {hud.fishingPhase === 'idle' && hud.nearAiRival && !hud.activeDuel && !hud.activeClash && (
          <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onStartAiClashNear();
              }}
              className="primary-btn rounded px-3.5 py-1.5 text-xs font-bold shadow-md"
            >
              Đấu cần {hud.nearAiRival.name} (AI)
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onStartDuelNear();
              }}
              className="amber-btn rounded px-3.5 py-1.5 text-xs font-bold shadow-md"
            >
              Thách đấu 1v1 {hud.nearAiRival.name} [V]
            </button>
          </div>
        )}

        {hud.fishingPhase === 'idle' && (hud.nearBoatDock || hud.onBoat) && (
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleBoat();
            }}
            className="pointer-events-auto primary-btn rounded px-4 py-1.5 text-xs font-bold shadow-md"
          >
            {hud.onBoat ? 'Cập bến xuống thuyền [B]' : 'Lên thuyền ra khơi [B]'}
          </button>
        )}

        {hud.fishingPhase === 'idle' && hud.nearPortal && (
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onInteractPortal();
            }}
            className="pointer-events-auto amber-btn rounded px-5 py-2 text-xs font-bold shadow-md"
          >
            {portalLabel}
          </button>
        )}

        {hud.fishingPhase === 'idle' && hud.nearWater && (
          <div className={`hud-plate rounded px-3.5 py-1.5 text-[11px] font-medium text-[#21261e] sm:px-4 sm:text-xs ${showTouchControls ? 'hidden sm:block' : ''}`}>
            {hud.habitatHint ? `${HABITAT_LABELS[hud.habitatHint]} · ` : ''}
            Giữ Space hoặc nhấn chuột vào mặt nước để quăng câu
          </div>
        )}

        {hud.fishingPhase === 'waiting' && (
          <div className={`hud-plate rounded px-3.5 py-1.5 text-[11px] font-medium text-[#21261e] sm:px-4 sm:text-xs ${showTouchControls ? 'hidden sm:block' : ''}`}>
            Đang chờ cá cắn câu · Có thể di chuyển (WASD) · Space thu dây
          </div>
        )}

        {hud.fishingPhase === 'bite' && (
          <div className="amber-btn rounded px-4 py-1.5 text-xs font-bold sm:px-5 sm:py-2 sm:text-sm">
            Cá cắn câu! {showTouchControls ? 'Nhấn GIẬT!' : 'Nhấn Space hoặc Chuột ngay!'}
          </div>
        )}
      </div>
    </div>
  );
}
