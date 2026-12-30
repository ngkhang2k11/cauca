import { BookOpen, Building2, Pause, Save, Sparkles, Trophy, Users, Volume2, VolumeX } from 'lucide-react';
import { getTreasureMapById } from '../game/citySystems';
import { formatBigNumber } from '../game/cultivation';
import { BIOME_LABELS, HABITAT_LABELS, getRodTier } from '../game/fishCatalog';
import type { HudSnapshot, P2PStatusInfo } from '../game/types';
import { FishPixelIcon } from './FishIcon';

interface GameHudProps {
  hud: HudSnapshot;
  p2pStatus: P2PStatusInfo;
  onOpenSaves: () => void;
  onOpenCodex: () => void;
  onOpenP2P: () => void;
  onOpenCity: () => void;
  onOpenTournament: () => void;
  onOpenSanctuary: () => void;
  onCastSkill: () => void;
  onCallRaidAssist: () => void;
  onStartDuelNear: () => void;
  onClaimDuel: () => void;
  onToggleBoat: () => void;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onDismissCatch: () => void;
  onInteractPortal: () => void;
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
  onOpenSaves,
  onOpenCodex,
  onOpenP2P,
  onOpenCity,
  onOpenTournament,
  onOpenSanctuary,
  onCastSkill,
  onCallRaidAssist,
  onStartDuelNear,
  onClaimDuel,
  onToggleBoat,
  onToggleMute,
  onTogglePause,
  onDismissCatch,
  onInteractPortal,
}: GameHudProps) {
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
      : hud.nearPortal.kind === 'enter_rad'
      ? 'Cổng Hồ Phóng Xạ [F]'
      : hud.nearPortal.label
    : '';

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3.5 sm:p-5">
      {/* Top Row: Two Compact Perimeter Corner Clusters */}
      <div className="flex items-start justify-between gap-3">
        {/* Top-left: Location / Seed / Progression */}
        <div className="hud-plate rounded-md px-3.5 py-2.5">
          <div className="flex flex-wrap items-center gap-x-2 text-xs font-bold text-[#21261e]">
            <span>{hud.biomeLabel}</span>
            {hud.zoneLabel && hud.zoneLabel !== hud.biomeLabel && (
              <>
                <span className="text-[#8a7d69]">·</span>
                <span className="font-semibold text-[#47533f]">{hud.zoneLabel}</span>
              </>
            )}
            {hud.underCanopy && (
              <>
                <span className="text-[#8a7d69]">·</span>
                <span className="font-semibold text-[#2d6a4f]">Dưới tán</span>
              </>
            )}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 font-mono text-[11px] text-[#52483b] tabular-nums">
            <span>{hud.worldSeed}</span>
            <span aria-hidden="true">·</span>
            <span>
              {Math.round(hud.playerX)}, {Math.round(hud.playerY)}
            </span>
            <span aria-hidden="true">·</span>
            <span>{formatClock(hud.timeOfDay)}</span>
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 border-t border-[#d8cbb5] pt-1.5 font-mono text-xs font-semibold text-[#2e382c] tabular-nums">
            <span>{formatBigNumber(hud.coins)} xu</span>
            <span className="text-[#9e917c]" aria-hidden="true">·</span>
            <span>{hud.totalCaught} cá</span>
            <span className="text-[#9e917c]" aria-hidden="true">·</span>
            <span className="font-sans text-[11px] font-medium text-[#5c4f3d]">{rod.name}</span>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 border-t border-[#e2d8c5] pt-1 font-mono text-[10px] font-semibold text-[#47533f] tabular-nums">
            <span className="text-[#6b3d8f]">{hud.realmLabel}</span>
            <span className="text-[#9e917c]" aria-hidden="true">·</span>
            <span>Lực {hud.playerPowerDisplay}</span>
            <span className="text-[#9e917c]" aria-hidden="true">·</span>
            <span>TL {Math.round(hud.rpg.stamina)}/{hud.rpg.maxStamina}</span>
            {hud.weather !== 'clear' && (
              <>
                <span className="text-[#9e917c]" aria-hidden="true">·</span>
                <span className="text-[#1e6478]">{hud.weatherLabel}</span>
              </>
            )}
            {hud.secretRealmSec > 0 && (
              <>
                <span className="text-[#9e917c]" aria-hidden="true">·</span>
                <span className="text-[#8854d0]">Bí Cảnh {Math.ceil(hud.secretRealmSec)}s</span>
              </>
            )}
            {activeMap && activeMapCharges > 0 && (
              <>
                <span className="text-[#9e917c]" aria-hidden="true">·</span>
                <span className="text-[#2d6a4f]">Bản đồ ({activeMapCharges})</span>
              </>
            )}
            {hud.rpg.liveBait && hud.rpg.liveBait.charges > 0 && (
              <>
                <span className="text-[#9e917c]" aria-hidden="true">·</span>
                <span className="text-[#9e6514]">Mồi sống ({hud.rpg.liveBait.charges})</span>
              </>
            )}
          </div>
        </div>

        {/* Top-right: Compact Square Utility Controls */}
        <div className="pointer-events-auto flex flex-col items-end gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenSanctuary();
              }}
              aria-label="Động Phủ Tu Ngư"
              title="Linh Trì, Lai Tạo, Dị Vật & Đấu Giá Đêm [V]"
              className="hud-btn flex h-10 w-10 items-center justify-center rounded"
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
      <div className="flex flex-col items-center gap-2.5">
        {hud.toastText && hud.fishingPhase !== 'caught' && (
          <div className="hud-plate rounded px-4 py-2 text-xs font-semibold text-[#21261e]">
            {hud.toastText}
          </div>
        )}

        {hud.fishingPhase === 'reeling' && (
          <div className="hud-plate w-full max-w-sm rounded-md p-3.5">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className={hud.fishThrashing ? 'text-[#a33b2e]' : 'text-[#2d6a4f]'}>
                {hud.fishThrashing ? 'Cá đang quẫy mạnh — thả tay!' : 'An toàn — giữ Space / Chuột kéo cá'}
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
                  <span>{hud.activeRaidInfo.isRaidBoss ? `CÁ VẠN CÂN · ~${hud.activeRaidInfo.estWeightKg.toLocaleString('vi-VN')} kg` : 'HỢP SỨC KÉO CÁ'}</span>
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
          <div className="pointer-events-auto wood-panel flex w-full max-w-sm items-center gap-4 rounded-lg p-4">
            <div className="flex h-16 w-20 shrink-0 items-center justify-center rounded border-2 border-[#75624c] bg-[#dce8e1]">
              <FishPixelIcon species={hud.lastCatch.species} size={58} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-semibold text-[#6e5a3b]">
                {hud.lastCatch.species.rarityLabel} · {BIOME_LABELS[hud.lastCatch.biome]}
                {hud.lastCatch.isNewSpecies ? ' · Loài mới!' : hud.lastCatch.isNewBest ? ' · Kỷ lục mới!' : ''}
              </div>
              <h3 className="truncate font-display text-xl font-bold text-[#21261e]">
                {hud.lastCatch.species.name}
              </h3>
              <div className="mt-0.5 font-mono text-xs text-[#43392e] tabular-nums">
                {hud.lastCatch.weightKg.toFixed(2)} kg · {hud.lastCatch.lengthCm} cm · +{formatBigNumber(hud.lastCatch.coinsEarned)} xu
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

        {hud.fishingPhase === 'idle' && hud.nearAiRival && !hud.activeDuel && (
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onStartDuelNear();
            }}
            className="pointer-events-auto amber-btn rounded px-4 py-1.5 text-xs font-bold shadow-md"
          >
            Thách đấu 1v1 {hud.nearAiRival.name} [V]
          </button>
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
          <div className="hud-plate rounded px-4 py-1.5 text-xs font-medium text-[#21261e]">
            {hud.habitatHint ? `${HABITAT_LABELS[hud.habitatHint]} · ` : ''}
            Giữ Space hoặc nhấn chuột vào mặt nước để quăng câu
          </div>
        )}

        {hud.fishingPhase === 'waiting' && (
          <div className="hud-plate rounded px-4 py-1.5 text-xs font-medium text-[#21261e]">
            Đang chờ cá cắn câu... nhấn Space / Chuột để thu dây
          </div>
        )}

        {hud.fishingPhase === 'bite' && (
          <div className="amber-btn rounded px-5 py-2 text-sm font-bold">
            Cá cắn câu! Nhấn Space hoặc Chuột ngay!
          </div>
        )}
      </div>
    </div>
  );
}
