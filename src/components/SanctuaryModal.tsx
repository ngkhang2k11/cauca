import { useEffect, useState } from 'react';
import {
  CloudLightning,
  Droplets,
  Flame,
  Gavel,
  Sparkles,
  Swords,
  Trash2,
  X,
} from 'lucide-react';
import {
  PET_COMPANIONS,
  computePondPassiveStones,
  getWeatherDef,
} from '../game/advancedSystems';
import { canBreakthrough, formatBigNumber, formatWeightVi } from '../game/cultivation';
import { TOURNAMENT_RIVALS } from '../game/tournament';
import type { HudSnapshot } from '../game/types';

export type SanctuaryTab = 'pond' | 'relics' | 'auction' | 'arena';

interface SanctuaryModalProps {
  open: boolean;
  initialTab: SanctuaryTab;
  hud: HudSnapshot;
  onClose: () => void;
  onAddFishToPond: (speciesId: string) => void;
  onRemoveFishFromPond: (uid: string) => void;
  onHarvestPond: () => void;
  onBreedMutants: (uidA: string, uidB: string) => void;
  onSellMutant: (uid: string) => void;
  onEquipLiveBait: (speciesId: string) => void;
  onClearLiveBait: () => void;
  onEnterSecretRealm: () => void;
  onSelectPet: (petId: string | null) => void;
  onRefreshAuction: () => void;
  onBidAuction: (lotId: string) => void;
  onClaimAuction: (lotId: string) => void;
  onStartTribulation: () => void;
  onCycleWeather: () => void;
  onStartDuel: (rivalId: string, stake: number) => void;
}

const TABS: { id: SanctuaryTab; label: string; icon: typeof Droplets }[] = [
  { id: 'pond', label: 'Linh Trì & Lai Tạo', icon: Droplets },
  { id: 'relics', label: 'Dị Vật & Mồi Sống', icon: Sparkles },
  { id: 'auction', label: 'Đấu Giá Đêm', icon: Gavel },
  { id: 'arena', label: 'Thiên Kiếp & 1v1', icon: Swords },
];

export function SanctuaryModal({
  open,
  initialTab,
  hud,
  onClose,
  onAddFishToPond,
  onRemoveFishFromPond,
  onHarvestPond,
  onBreedMutants,
  onSellMutant,
  onEquipLiveBait,
  onClearLiveBait,
  onEnterSecretRealm,
  onSelectPet,
  onRefreshAuction,
  onBidAuction,
  onClaimAuction,
  onStartTribulation,
  onCycleWeather,
  onStartDuel,
}: SanctuaryModalProps) {
  const [tab, setTab] = useState<SanctuaryTab>(initialTab);
  const [parentA, setParentA] = useState<string>('');
  const [parentB, setParentB] = useState<string>('');

  useEffect(() => {
    if (open) {
      setTab(initialTab);
    }
  }, [open, initialTab]);

  if (!open) return null;

  const { rpg } = hud;
  const bagEntries = Object.values(rpg.fishBag).filter((e) => e.qty > 0);
  const pendingStones = computePondPassiveStones(
    rpg.sanctuaryPond,
    rpg.lastPondHarvestMs,
    Date.now()
  );
  const wDef = getWeatherDef(hud.weather);
  const readyTrib = canBreakthrough(rpg.cultivation);

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/55 p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Linh Trì, Dị Vật & Đấu Giá Đêm"
    >
      <div className="wood-panel flex max-h-[90vh] w-full max-w-4xl flex-col rounded-lg p-4 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#21261e]">
              Động Phủ Tu Ngư
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-x-2.5 font-mono text-xs text-[#4a4134] tabular-nums">
              <span className="font-bold text-[#7c5319]">{formatBigNumber(hud.coins)} xu</span>
              <span>·</span>
              <span className="font-semibold text-[#5a3b82]">{formatBigNumber(rpg.spiritStones)} linh thạch</span>
              <span>·</span>
              <span className="text-[#2d6a4f]">{rpg.rodShards} mảnh cần</span>
              <span>·</span>
              <span>{rpg.secretKeys} lệnh bài bí cảnh</span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng Động Phủ"
            className="hud-btn flex h-9 w-9 shrink-0 items-center justify-center rounded"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tab Bar */}
        <div className="mt-3 flex gap-1.5 overflow-x-auto border-b-2 border-[#d4c8b1] pb-2.5">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded px-3 py-1.5 text-xs font-semibold transition-colors ${
                tab === id
                  ? 'primary-btn'
                  : 'border border-[#b9aa90] bg-[#ebe2d1] text-[#3c3429] hover:bg-[#f7f1e6]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>

        <div className="mt-3 flex-1 overflow-y-auto pr-1">
          {tab === 'pond' && (
            <div className="space-y-4">
              {/* Passive Harvest + Breed Controls */}
              <div className="wood-card flex flex-wrap items-center justify-between gap-3 rounded-md p-3.5">
                <div>
                  <h3 className="text-sm font-bold text-[#21261e]">
                    Linh Trì Nuôi Cá ({rpg.sanctuaryPond.length}/6)
                  </h3>
                  <p className="text-[11px] text-[#52483b]">
                    Cá thả trong hồ tự tụ linh thạch theo thời gian &amp; có thể chọn 2 con để lai tạo biến dị.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={onHarvestPond}
                    className="amber-btn rounded px-3.5 py-2 text-xs font-bold"
                  >
                    Thu hoạch linh thạch ({pendingStones})
                  </button>
                  <button
                    type="button"
                    disabled={!parentA || !parentB || parentA === parentB || rpg.spiritStones < 15}
                    onClick={() => {
                      onBreedMutants(parentA, parentB);
                      setParentA('');
                      setParentB('');
                    }}
                    className="primary-btn rounded px-3.5 py-2 text-xs font-bold disabled:opacity-45"
                  >
                    Lai tạo (15 linh thạch)
                  </button>
                </div>
              </div>

              {/* Pond Fish Slots */}
              {rpg.sanctuaryPond.length === 0 ? (
                <div className="wood-card rounded-md p-6 text-center text-xs text-[#635645]">
                  Linh Trì đang trống. Thả cá từ giỏ ở bên dưới để bắt đầu nuôi &amp; lai tạo!
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  {rpg.sanctuaryPond.map((fish) => {
                    const isA = parentA === fish.uid;
                    const isB = parentB === fish.uid;
                    return (
                      <div
                        key={fish.uid}
                        className={`wood-card rounded-md p-3 ${
                          isA || isB ? 'ring-2 ring-[#2d6a4f]' : ''
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span
                              className="inline-block h-4 w-4 rounded-full border border-[#3c2f23]"
                              style={{ backgroundColor: fish.color }}
                            />
                            <span className="text-xs font-bold text-[#21261e]">{fish.name}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => onRemoveFishFromPond(fish.uid)}
                            className="text-[#8a3c35] hover:opacity-80"
                            title="Bỏ khỏi Linh Trì"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <div className="mt-1 font-mono text-[10px] text-[#52483b]">
                          {formatWeightVi(fish.weightKg)} · {fish.rarity}
                        </div>
                        <div className="mt-2 flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => setParentA(isA ? '' : fish.uid)}
                            className={`flex-1 rounded px-2 py-1 text-[10px] font-bold ${
                              isA ? 'primary-btn' : 'hud-btn'
                            }`}
                          >
                            {isA ? 'Bố/Mẹ A ✓' : 'Chọn A'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setParentB(isB ? '' : fish.uid)}
                            className={`flex-1 rounded px-2 py-1 text-[10px] font-bold ${
                              isB ? 'primary-btn' : 'hud-btn'
                            }`}
                          >
                            {isB ? 'Bố/Mẹ B ✓' : 'Chọn B'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Add from fishBag */}
              <div>
                <h4 className="mb-1.5 text-xs font-bold text-[#21261e]">
                  Thả cá từ giỏ vào Linh Trì
                </h4>
                {bagEntries.length === 0 ? (
                  <p className="text-xs text-[#6e6150]">Giỏ cá đang trống.</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {bagEntries.slice(0, 12).map((e) => (
                      <button
                        key={e.speciesId}
                        type="button"
                        onClick={() => onAddFishToPond(e.speciesId)}
                        className="hud-btn rounded px-2.5 py-1.5 text-[11px] font-semibold"
                      >
                        + {e.name} (x{e.qty})
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Mutant Gallery */}
              {rpg.mutants.length > 0 && (
                <div>
                  <h4 className="mb-2 font-display text-lg font-bold text-[#21261e]">
                    Bộ sưu tập Cá Lai Đột Biến ({rpg.mutants.length})
                  </h4>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {rpg.mutants.map((m) => (
                      <div key={m.uid} className="wood-card flex items-center justify-between gap-3 rounded-md p-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span
                              className="inline-block h-4 w-4 shrink-0 rounded-full border-2"
                              style={{ backgroundColor: m.color, borderColor: m.accentColor }}
                            />
                            <span className="truncate text-xs font-bold text-[#21261e]">{m.name}</span>
                          </div>
                          <div className="mt-0.5 font-mono text-[10px] text-[#52483b]">
                            {m.weightKg}kg · Lực {formatBigNumber(m.powerRating)} · {m.trait}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onSellMutant(m.uid)}
                          className="amber-btn shrink-0 rounded px-3 py-1.5 text-[11px] font-bold"
                        >
                          Bán {formatBigNumber(m.valueCoins)}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'relics' && (
            <div className="space-y-4">
              {/* Secret Realm Card */}
              <div className="wood-card flex flex-wrap items-center justify-between gap-3 rounded-md p-4">
                <div>
                  <h3 className="text-sm font-bold text-[#21261e]">
                    Bí Cảnh Ngầm &amp; Mảnh Cần Thần
                  </h3>
                  <p className="mt-0.5 text-xs text-[#52483b]">
                    Bạn đang có <strong>{rpg.rodShards} Mảnh Cần Thần</strong> (+{rpg.rodShards * 18}% lực câu vĩnh viễn) và{' '}
                    <strong>{rpg.secretKeys} Lệnh Bài Bí Cảnh</strong>.
                  </p>
                  {hud.secretRealmSec > 0 && (
                    <p className="mt-1 font-mono text-xs font-bold text-[#6b3d8f]">
                      Bí Cảnh đang mở — còn {Math.ceil(hud.secretRealmSec)}s (x3 Tu Vi &amp; tăng mạnh dị vật)!
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  disabled={rpg.secretKeys <= 0}
                  onClick={() => {
                    onEnterSecretRealm();
                    onClose();
                  }}
                  className="primary-btn rounded px-4 py-2 text-xs font-bold disabled:opacity-45"
                >
                  Dùng 1 Lệnh Bài mở Bí Cảnh
                </button>
              </div>

              {/* Live Bait */}
              <div className="wood-card rounded-md p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-[#21261e]">Mồi Sống Chuỗi Thức Ăn</h3>
                    <p className="text-[11px] text-[#52483b]">
                      Móc 1 con cá vừa câu làm mồi sống để dụ thủy quái nặng &amp; hiếm hơn hẳn!
                    </p>
                  </div>
                  {rpg.liveBait && (
                    <div className="flex items-center gap-2">
                      <span className="rounded border border-[#2d6a4f] bg-[#e2efe6] px-2.5 py-1 font-mono text-[11px] font-bold text-[#1f4d36]">
                        Đang móc: {rpg.liveBait.name} ({rpg.liveBait.charges} lượt)
                      </span>
                      <button
                        type="button"
                        onClick={onClearLiveBait}
                        className="hud-btn rounded px-2 py-1 text-[10px] font-semibold"
                      >
                        Tháo
                      </button>
                    </div>
                  )}
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {bagEntries.length === 0 ? (
                    <span className="text-xs text-[#6e6150]">Câu thêm cá để dùng làm mồi sống.</span>
                  ) : (
                    bagEntries.slice(0, 10).map((e) => (
                      <button
                        key={e.speciesId}
                        type="button"
                        onClick={() => onEquipLiveBait(e.speciesId)}
                        className="amber-btn rounded px-2.5 py-1.5 text-[11px] font-semibold"
                      >
                        Móc {e.name} ({e.weightKg.toFixed(1)}kg)
                      </button>
                    ))
                  )}
                </div>
              </div>

              {/* Pet Companions */}
              <div>
                <h3 className="mb-2 font-display text-lg font-bold text-[#21261e]">
                  Linh Thú Đồng Hành ({rpg.ownedPets.length}/{PET_COMPANIONS.length})
                </h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {PET_COMPANIONS.map((pet) => {
                    const owned = rpg.ownedPets.includes(pet.id);
                    const active = rpg.activePetId === pet.id;
                    return (
                      <div key={pet.id} className="wood-card flex items-center justify-between gap-3 rounded-md p-3.5">
                        <div className="flex items-center gap-3">
                          <span
                            className="inline-block h-8 w-8 shrink-0 rounded-full border-2 border-[#3c2f23]"
                            style={{
                              backgroundColor: owned ? pet.color : '#8b8378',
                              boxShadow: owned ? `0 0 10px ${pet.glowColor}` : undefined,
                            }}
                          />
                          <div>
                            <h4 className="text-xs font-bold text-[#21261e]">{pet.name}</h4>
                            <p className="mt-0.5 text-[10px] text-[#52483b]">{pet.description}</p>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={!owned}
                          onClick={() => onSelectPet(active ? null : pet.id)}
                          className={`shrink-0 rounded px-3 py-1.5 text-[11px] font-bold disabled:opacity-45 ${
                            active ? 'primary-btn' : 'hud-btn'
                          }`}
                        >
                          {!owned ? 'Chưa có' : active ? 'Đang theo' : 'Gọi ra'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {tab === 'auction' && (
            <div className="space-y-3">
              <div className="wood-card flex flex-wrap items-center justify-between gap-2 rounded-md p-3.5">
                <div>
                  <h3 className="text-sm font-bold text-[#21261e]">Phiên Đấu Giá Đêm Ngư Hải</h3>
                  <p className="text-[11px] text-[#52483b]">
                    Cạnh tranh trả giá trực tiếp với các cao thủ AI để sở hữu mảnh cần thần, lệnh bài bí cảnh &amp; trứng linh thú!
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onRefreshAuction}
                  className="hud-btn rounded px-3 py-1.5 text-xs font-semibold"
                >
                  Mở phiên mới
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {hud.auctionLots.map((lot) => {
                  const nextBid = Math.round(lot.currentBid * 1.15);
                  return (
                    <div key={lot.id} className="wood-card flex flex-col justify-between rounded-md p-3.5">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <h4 className="text-sm font-bold text-[#21261e]">{lot.name}</h4>
                          <span className="shrink-0 font-mono text-[11px] font-bold text-[#a33b2e]">
                            {lot.sold ? 'Đã chốt' : `${Math.ceil(lot.remainingSec)}s`}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] text-[#52483b]">{lot.description}</p>
                        <div className="mt-2 space-y-0.5 font-mono text-[11px] tabular-nums">
                          <div className="font-bold text-[#7c5319]">
                            Giá hiện tại: {formatBigNumber(lot.currentBid)} xu
                          </div>
                          <div className={lot.playerIsHighest ? 'text-[#2d6a4f] font-bold' : 'text-[#5a4e3f]'}>
                            Giữ giá: {lot.bidderName}
                          </div>
                        </div>
                      </div>
                      <div className="mt-3">
                        {lot.sold ? (
                          lot.playerIsHighest ? (
                            <button
                              type="button"
                              onClick={() => onClaimAuction(lot.id)}
                              className="primary-btn w-full rounded px-3 py-2 text-xs font-bold"
                            >
                              Nhận vật phẩm!
                            </button>
                          ) : (
                            <span className="block text-center text-[11px] text-[#7a6d5c]">
                              {lot.bidderName} đã thắng
                            </span>
                          )
                        ) : (
                          <button
                            type="button"
                            disabled={hud.coins < nextBid}
                            onClick={() => onBidAuction(lot.id)}
                            className="amber-btn w-full rounded px-3 py-2 text-xs font-bold disabled:opacity-45"
                          >
                            Trả giá {formatBigNumber(nextBid)} xu
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'arena' && (
            <div className="space-y-4">
              {/* Weather & Linh Triều */}
              <div className="wood-card flex flex-wrap items-center justify-between gap-3 rounded-md p-4">
                <div>
                  <div className="flex items-center gap-2 text-sm font-bold text-[#21261e]">
                    <Flame className="h-4 w-4 text-[#c94a29]" />
                    Linh Triều Thời Tiết: {wDef.label}
                  </div>
                  <p className="mt-0.5 text-xs text-[#52483b]">
                    {wDef.description} (Cá hiếm x{wDef.rareMult.toFixed(2)} · Tu Vi x{wDef.xpMult.toFixed(2)} · Dị vật x{wDef.relicMult.toFixed(2)})
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onCycleWeather}
                  className="hud-btn rounded px-3 py-1.5 text-xs font-semibold"
                >
                  Đổi Linh Triều
                </button>
              </div>

              {/* Tribulation */}
              <div className="wood-card flex flex-wrap items-center justify-between gap-3 rounded-md p-4">
                <div>
                  <div className="flex items-center gap-2 text-sm font-bold text-[#21261e]">
                    <CloudLightning className="h-4 w-4 text-[#8854d0]" />
                    Thiên Kiếp Đột Phá
                  </div>
                  <p className="mt-0.5 text-xs text-[#52483b]">
                    Khi đủ Tu Vi, triệu hồi Thiên Kiếp: né vòng sét đỏ trên mặt đất &amp; câu 1 con cá độ kiếp trong 45s để nhận thêm 25 linh thạch!
                  </p>
                </div>
                <button
                  type="button"
                  disabled={!readyTrib || Boolean(hud.tribulation?.active)}
                  onClick={() => {
                    onStartTribulation();
                    onClose();
                  }}
                  className="amber-btn rounded px-4 py-2 text-xs font-bold disabled:opacity-45"
                >
                  {hud.tribulation?.active
                    ? 'Đang Độ Kiếp!'
                    : readyTrib
                    ? 'Gọi Thiên Kiếp!'
                    : 'Chưa đủ Tu Vi'}
                </button>
              </div>

              {/* Quick 1v1 Duel */}
              <div>
                <h3 className="mb-2 font-display text-lg font-bold text-[#21261e]">
                  Thách Đấu Solo 1v1 (Thắng: {rpg.duelWins} trận · Cược 5 linh thạch)
                </h3>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {TOURNAMENT_RIVALS.slice(0, 6).map((rival) => (
                    <div key={rival.id} className="wood-card flex items-center justify-between gap-2 rounded-md p-3">
                      <div className="flex items-center gap-2.5">
                        <span
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 border-[#3c2f23] text-xs font-bold text-white"
                          style={{ backgroundColor: rival.color }}
                        >
                          {rival.name.slice(0, 1)}
                        </span>
                        <div>
                          <div className="text-xs font-bold text-[#21261e]">{rival.name}</div>
                          <div className="text-[10px] text-[#5a5040]">{rival.title}</div>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={rpg.spiritStones < 5 || Boolean(hud.activeDuel && !hud.activeDuel.finished)}
                        onClick={() => {
                          onStartDuel(rival.id, 5);
                          onClose();
                        }}
                        className="primary-btn shrink-0 rounded px-3 py-1.5 text-[11px] font-bold disabled:opacity-45"
                      >
                        Solo 1v1
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
