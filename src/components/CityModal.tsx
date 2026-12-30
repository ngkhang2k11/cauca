import { useEffect, useState } from 'react';
import {
  Anchor,
  Check,
  Compass,
  Flame,
  Map as MapIcon,
  Radiation,
  ScrollText,
  ShoppingBag,
  Sparkles,
  Trees,
  Utensils,
  Waves,
  X,
} from 'lucide-react';
import {
  BOAT_TIERS,
  FOOD_ITEMS,
  TREASURE_MAPS,
  getMarketMultiplier,
} from '../game/citySystems';
import {
  CULTIVATION_PATHS,
  REALM_DEFINITIONS,
  canBreakthrough,
  formatBigNumber,
  formatRealmLabel,
  getCultivationPath,
  getRadiationCoinMult,
  getRadiationLakePower,
  getRadiationXpMult,
  getRealm,
  getXpRequiredForStage,
} from '../game/cultivation';
import { BIOME_LABELS, ROD_TIERS } from '../game/fishCatalog';
import type { CultivationPathId, HudSnapshot } from '../game/types';

export type CityTab =
  | 'shop'
  | 'inn'
  | 'market'
  | 'maps'
  | 'quests'
  | 'cultivation'
  | 'radiation';

interface CityModalProps {
  open: boolean;
  initialTab: CityTab;
  hud: HudSnapshot;
  onClose: () => void;
  onUpgradeRod: (level: number) => void;
  onBuyBoat: (level: number) => void;
  onBuyFood: (foodId: string) => void;
  onSellFish: (speciesId: string, sellAll: boolean) => void;
  onBuyMap: (mapId: string) => void;
  onActivateMap: (mapId: string) => void;
  onClaimQuest: (questId: string) => void;
  onSelectPath: (pathId: CultivationPathId) => void;
  onMeditate: () => void;
  onBreakthrough: () => void;
  onTravelCity: () => void;
  onTravelSurface: () => void;
  onTravelOcean: () => void;
  onTravelRadiation: (level: number) => void;
}

const TABS: { id: CityTab; label: string; icon: typeof ShoppingBag }[] = [
  { id: 'shop', label: 'Cần & Thuyền', icon: ShoppingBag },
  { id: 'inn', label: 'Quán Ăn', icon: Utensils },
  { id: 'market', label: 'Chợ Cá', icon: Compass },
  { id: 'maps', label: 'Bản Đồ', icon: MapIcon },
  { id: 'quests', label: 'Nhiệm Vụ', icon: ScrollText },
  { id: 'cultivation', label: 'Công Pháp', icon: Sparkles },
  { id: 'radiation', label: 'Phóng Xạ', icon: Radiation },
];

export function CityModal({
  open,
  initialTab,
  hud,
  onClose,
  onUpgradeRod,
  onBuyBoat,
  onBuyFood,
  onSellFish,
  onBuyMap,
  onActivateMap,
  onClaimQuest,
  onSelectPath,
  onMeditate,
  onBreakthrough,
  onTravelCity,
  onTravelSurface,
  onTravelOcean,
  onTravelRadiation,
}: CityModalProps) {
  const [tab, setTab] = useState<CityTab>(initialTab);
  const [selectedRadLevel, setSelectedRadLevel] = useState<number>(hud.rpg.radiationLevel || 1);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setSelectedRadLevel(hud.rpg.radiationLevel || 1);
    }
  }, [open, initialTab, hud.rpg.radiationLevel]);

  if (!open) return null;

  const { rpg } = hud;
  const dayBucket = Math.floor(hud.timeOfDay * 4);
  const bagEntries = Object.values(rpg.fishBag).filter((e) => e.qty > 0);
  const claimableQuests = rpg.quests.filter(
    (q) => !q.claimed && q.current >= q.quest.targetValue
  ).length;
  const currentPath = getCultivationPath(rpg.cultivation.pathId);
  const currentRealm = getRealm(rpg.cultivation.realmIndex);
  const xpReq = getXpRequiredForStage(rpg.cultivation);
  const xpPct = Math.min(100, Math.round((rpg.cultivation.xp / Math.max(1, xpReq)) * 100));
  const readyBreakthrough = canBreakthrough(rpg.cultivation);

  const selectedRadPower = getRadiationLakePower(selectedRadLevel);
  const radUnlocked = selectedRadLevel <= rpg.maxUnlockedRadLevel;
  const playerNumericPower = Math.max(
    1,
    (() => {
      const rod = ROD_TIERS.find((r) => r.level === hud.rodLevel) ?? ROD_TIERS[0];
      const subMult = Math.pow(1.36, rpg.cultivation.subStage - 1);
      const pathMult = currentPath ? currentPath.powerBonus : 1;
      let buffMult = 1;
      for (const b of rpg.activeBuffs) {
        if (b.kind === 'power' && b.remainingCatches > 0) buffMult += b.value;
      }
      return rod.power * currentRealm.powerMult * subMult * pathMult * buffMult;
    })()
  );
  const powerRatio = playerNumericPower / selectedRadPower;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/55 p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Thành Phố Ngư Hải"
    >
      <div className="wood-panel flex max-h-[90vh] w-full max-w-4xl flex-col rounded-lg p-4 sm:p-6">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#21261e]">
              Thành Phố Ngư Hải
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 font-mono text-xs text-[#4a4134] tabular-nums">
              <span className="font-bold text-[#7c5319]">{formatBigNumber(hud.coins)} xu</span>
              <span>·</span>
              <span className="font-semibold text-[#5a3b82]">{formatBigNumber(rpg.spiritStones)} linh thạch</span>
              <span>·</span>
              <span className="text-[#2d6a4f]">Thể lực {Math.round(rpg.stamina)}/{rpg.maxStamina}</span>
              <span>·</span>
              <span>Lực {hud.playerPowerDisplay}</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onTravelSurface();
                onClose();
              }}
              className="hud-btn flex items-center gap-1 rounded px-2.5 py-1.5 text-[11px] font-semibold"
              title="Quay về Rừng & Suối"
            >
              <Trees className="h-3.5 w-3.5 text-[#2d6a4f]" />
              Rừng
            </button>
            <button
              type="button"
              onClick={() => {
                onTravelCity();
                onClose();
              }}
              className="hud-btn flex items-center gap-1 rounded px-2.5 py-1.5 text-[11px] font-semibold"
              title="Đi dạo trong Thành Phố Ngư Hải"
            >
              <Anchor className="h-3.5 w-3.5 text-[#6b4d2e]" />
              Phố
            </button>
            <button
              type="button"
              onClick={() => {
                onTravelOcean();
                onClose();
              }}
              className="hud-btn flex items-center gap-1 rounded px-2.5 py-1.5 text-[11px] font-semibold"
              title="Ra khơi Đông Hải"
            >
              <Waves className="h-3.5 w-3.5 text-[#1e6478]" />
              Biển
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng Thành Phố Ngư Hải"
              className="hud-btn flex h-9 w-9 shrink-0 items-center justify-center rounded"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Tab Bar */}
        <div className="mt-3 flex gap-1.5 overflow-x-auto border-b-2 border-[#d4c8b1] pb-2.5">
          {TABS.map(({ id, label, icon: Icon }) => {
            const active = tab === id;
            const showDot =
              (id === 'quests' && claimableQuests > 0) ||
              (id === 'cultivation' && (readyBreakthrough || !rpg.cultivation.pathId));
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`relative flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded px-3 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'primary-btn'
                    : 'border border-[#b9aa90] bg-[#ebe2d1] text-[#3c3429] hover:bg-[#f7f1e6]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
                {showDot && (
                  <span className="ml-0.5 inline-block h-2 w-2 rounded-full bg-[#e07a24]" />
                )}
              </button>
            );
          })}
        </div>

        {/* Content */}
        <div className="mt-3 flex-1 overflow-y-auto pr-1">
          {tab === 'shop' && (
            <div className="space-y-5">
              {/* Boats section */}
              <div>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <h3 className="font-display text-lg font-bold text-[#21261e]">
                    Xưởng Thuyền Đông Hải
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      onTravelOcean();
                      onClose();
                    }}
                    disabled={rpg.boatLevel <= 0}
                    className="amber-btn rounded px-3 py-1.5 text-xs font-semibold disabled:opacity-45"
                  >
                    {rpg.boatLevel > 0 ? 'Ra khơi ngay' : 'Mua thuyền để ra biển'}
                  </button>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {BOAT_TIERS.map((boat) => {
                    const owned = rpg.boatLevel >= boat.level;
                    const active = rpg.boatLevel === boat.level;
                    const canBuy = !owned && boat.level === rpg.boatLevel + 1 && hud.coins >= boat.cost;
                    const locked = !owned && boat.level > rpg.boatLevel + 1;
                    return (
                      <div key={boat.level} className="wood-card flex flex-col justify-between rounded-md p-3.5">
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <h4 className="text-sm font-bold text-[#21261e]">{boat.name}</h4>
                            <span className="shrink-0 font-mono text-[11px] font-semibold text-[#7a5a2c] tabular-nums">
                              {owned ? 'Đã có' : `${formatBigNumber(boat.cost)} xu`}
                            </span>
                          </div>
                          <p className="mt-1 text-[11px] leading-relaxed text-[#52483b]">
                            {boat.description}
                          </p>
                          <div className="mt-2 space-y-0.5 font-mono text-[11px] text-[#1e6478] tabular-nums">
                            <div>Tốc độ: x{boat.speedMult.toFixed(2)}</div>
                            <div>May mắn: +{Math.round(boat.luckBonus * 100)}%</div>
                            <div>{boat.deepOceanAccess ? 'Mở khoá vùng biển sâu' : 'Chỉ đi biển nông'}</div>
                          </div>
                        </div>
                        <div className="mt-3">
                          {active ? (
                            <div className="inline-flex items-center gap-1 text-xs font-semibold text-[#2d6a4f]">
                              <Check className="h-3.5 w-3.5" /> Đang sử dụng
                            </div>
                          ) : owned ? (
                            <span className="text-[11px] text-[#695e4e]">Đã vượt cấp thuyền</span>
                          ) : (
                            <button
                              type="button"
                              disabled={!canBuy || locked}
                              onClick={() => onBuyBoat(boat.level)}
                              className="amber-btn w-full rounded px-3 py-1.5 text-xs font-semibold disabled:opacity-45"
                            >
                              {locked
                                ? `Mua ${BOAT_TIERS[boat.level - 2].name} trước`
                                : `Mua (${formatBigNumber(boat.cost)} xu)`}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Rods section */}
              <div>
                <h3 className="mb-2 font-display text-lg font-bold text-[#21261e]">
                  Tiệm Cần Câu ({ROD_TIERS.length} cấp)
                </h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {ROD_TIERS.map((tier) => {
                    const owned = hud.rodLevel >= tier.level;
                    const active = hud.rodLevel === tier.level;
                    const canBuy = !owned && tier.level === hud.rodLevel + 1 && hud.coins >= tier.cost;
                    const locked = !owned && tier.level > hud.rodLevel + 1;
                    return (
                      <div key={tier.level} className="wood-card flex flex-col justify-between rounded-md p-3.5">
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <h4 className="text-sm font-bold text-[#21261e]">
                              Cấp {tier.level} · {tier.name}
                            </h4>
                            <span className="shrink-0 font-mono text-[11px] font-semibold text-[#7a5a2c] tabular-nums">
                              {owned ? 'Đã sở hữu' : `${formatBigNumber(tier.cost)} xu`}
                            </span>
                          </div>
                          <p className="mt-1 text-[11px] leading-relaxed text-[#52483b]">
                            {tier.description}
                          </p>
                          <div className="mt-2 grid grid-cols-2 gap-x-2 gap-y-0.5 font-mono text-[11px] text-[#364d3e] tabular-nums">
                            <div>Lực gốc: {formatBigNumber(tier.power)}</div>
                            <div>Vươn dây: +{tier.castBonus.toFixed(1)} ô</div>
                            <div>Cắn nhanh: +{Math.round((1 - tier.biteSpeedMult) * 100)}%</div>
                            <div>Giữ dây: +{Math.round((tier.tensionControl - 1) * 100)}%</div>
                          </div>
                        </div>
                        <div className="mt-3">
                          {active ? (
                            <div className="inline-flex items-center gap-1 text-xs font-semibold text-[#2d6a4f]">
                              <Check className="h-3.5 w-3.5" /> Đang dùng
                            </div>
                          ) : owned ? (
                            <span className="text-[11px] text-[#695e4e]">Đã vượt cấp cần này</span>
                          ) : (
                            <button
                              type="button"
                              disabled={!canBuy || locked}
                              onClick={() => onUpgradeRod(tier.level)}
                              className="amber-btn w-full rounded px-3 py-1.5 text-xs font-semibold disabled:opacity-45"
                            >
                              {locked
                                ? `Mua ${ROD_TIERS[tier.level - 2].name} trước`
                                : `Mua (${formatBigNumber(tier.cost)} xu)`}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {tab === 'inn' && (
            <div className="space-y-3">
              <div className="wood-card flex flex-wrap items-center justify-between gap-3 rounded-md p-3.5">
                <div className="min-w-[180px] flex-1">
                  <div className="flex justify-between text-xs font-bold text-[#21261e]">
                    <span>Thể lực hiện tại</span>
                    <span className="font-mono tabular-nums">
                      {Math.round(rpg.stamina)}/{rpg.maxStamina}
                    </span>
                  </div>
                  <div className="mt-1.5 h-3 w-full overflow-hidden rounded border border-[#3c2f23] bg-[#d8cebb]">
                    <div
                      className="h-full bg-[#2d6a4f] transition-[width]"
                      style={{ width: `${Math.min(100, Math.round((rpg.stamina / rpg.maxStamina) * 100))}%` }}
                    />
                  </div>
                </div>
                {rpg.activeBuffs.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {rpg.activeBuffs.map((buff, idx) => (
                      <span
                        key={`${buff.kind}-${idx}`}
                        className="rounded border border-[#b48a46] bg-[#f8ecd1] px-2 py-1 font-mono text-[10px] font-semibold text-[#6e4b16]"
                      >
                        {buff.label} ({buff.remainingCatches} lượt)
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {FOOD_ITEMS.map((item) => {
                  const canAfford = hud.coins >= item.cost;
                  return (
                    <div key={item.id} className="wood-card flex flex-col justify-between rounded-md p-3.5">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <h4 className="text-sm font-bold text-[#21261e]">{item.name}</h4>
                          <span className="shrink-0 font-mono text-xs font-semibold text-[#7a5a2c] tabular-nums">
                            {formatBigNumber(item.cost)} xu
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] leading-relaxed text-[#52483b]">
                          {item.description}
                        </p>
                        <div className="mt-2 font-mono text-[10px] text-[#3a5943]">
                          Hồi +{item.staminaRestore} TL · +{formatBigNumber(item.xpInstant)} Tu Vi ngay · {item.buffCharges} lượt
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={!canAfford}
                        onClick={() => onBuyFood(item.id)}
                        className="primary-btn mt-3 w-full rounded px-3 py-1.5 text-xs font-semibold disabled:opacity-45"
                      >
                        Mua &amp; Thưởng thức
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'market' && (
            <div className="space-y-3">
              <div className="wood-card rounded-md p-3 text-xs text-[#4a4134]">
                Giá cá tại <strong>Chợ Giao Dịch Ngư Hải</strong> biến động theo từng buổi trong ngày. Gặp nhãn <strong className="text-[#a33b2e]">Giá sốt x1.85</strong> là thời điểm tốt nhất để chốt lời!
              </div>
              {bagEntries.length === 0 ? (
                <div className="wood-card rounded-md p-8 text-center text-sm text-[#635645]">
                  Giỏ cá đang trống. Hãy câu thêm cá ở rừng, hang động, biển hoặc hồ phóng xạ rồi quay lại giao dịch!
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {bagEntries.map((entry) => {
                    const mult = getMarketMultiplier(entry.speciesId, hud.worldSeed, dayBucket);
                    const unitPrice = Math.max(
                      1,
                      Math.round(entry.baseValue * (0.8 + Math.min(entry.weightKg, 200) * 0.08) * mult)
                    );
                    const isHot = mult >= 1.7;
                    return (
                      <div key={entry.speciesId} className="wood-card flex flex-col justify-between rounded-md p-3.5">
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <h4 className="text-sm font-bold text-[#21261e]">
                              {entry.name}{' '}
                              <span className="font-mono text-xs text-[#5d5140]">x{entry.qty}</span>
                            </h4>
                            <span
                              className={`shrink-0 font-mono text-[11px] font-bold ${
                                isHot
                                  ? 'text-[#a33b2e]'
                                  : mult >= 1.3
                                  ? 'text-[#2d6a4f]'
                                  : 'text-[#6c6050]'
                              }`}
                            >
                              {isHot ? 'Giá sốt ' : ''}x{mult.toFixed(2)}
                            </span>
                          </div>
                          <div className="mt-1 font-mono text-[11px] text-[#52483b] tabular-nums">
                            {BIOME_LABELS[entry.biome]} · Kỷ lục {entry.weightKg.toFixed(2)} kg · ~{formatBigNumber(unitPrice)} xu/con
                          </div>
                        </div>
                        <div className="mt-3 flex gap-2">
                          <button
                            type="button"
                            onClick={() => onSellFish(entry.speciesId, false)}
                            className="hud-btn flex-1 rounded px-3 py-1.5 text-xs font-semibold"
                          >
                            Bán 1 ({formatBigNumber(unitPrice)})
                          </button>
                          <button
                            type="button"
                            onClick={() => onSellFish(entry.speciesId, true)}
                            className="amber-btn flex-1 rounded px-3 py-1.5 text-xs font-semibold"
                          >
                            Bán hết ({formatBigNumber(unitPrice * entry.qty)})
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {tab === 'maps' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {TREASURE_MAPS.map((map) => {
                const charges = rpg.ownedMaps[map.id] ?? 0;
                const isActive = rpg.activeMapId === map.id && charges > 0;
                const canAfford = hud.coins >= map.cost;
                return (
                  <div
                    key={map.id}
                    className={`wood-card flex flex-col justify-between rounded-md p-3.5 ${
                      isActive ? 'ring-2 ring-[#2d6a4f]' : ''
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h4 className="text-sm font-bold text-[#21261e]">{map.name}</h4>
                        <span className="shrink-0 font-mono text-[11px] font-semibold text-[#7a5a2c] tabular-nums">
                          {formatBigNumber(map.cost)} xu
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] font-semibold text-[#2d6a4f]">
                        Vùng: {BIOME_LABELS[map.biome]}
                      </p>
                      <p className="mt-1 text-[11px] leading-relaxed text-[#52483b]">
                        {map.description}
                      </p>
                      <div className="mt-2 font-mono text-[11px] text-[#4d4233] tabular-nums">
                        Cân nặng x{map.weightMult.toFixed(2)} · Cá hiếm x{map.rareLift.toFixed(1)} · Còn: {charges} lượt
                      </div>
                    </div>
                    <div className="mt-3 flex gap-2">
                      <button
                        type="button"
                        disabled={!canAfford}
                        onClick={() => onBuyMap(map.id)}
                        className="amber-btn flex-1 rounded px-3 py-1.5 text-xs font-semibold disabled:opacity-45"
                      >
                        Mua (+{map.charges} lượt)
                      </button>
                      {charges > 0 && (
                        <button
                          type="button"
                          onClick={() => onActivateMap(map.id)}
                          className={`rounded px-3 py-1.5 text-xs font-semibold ${
                            isActive ? 'primary-btn' : 'hud-btn'
                          }`}
                        >
                          {isActive ? 'Đang bật' : 'Kích hoạt'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'quests' && (
            <div className="space-y-2.5">
              {rpg.quests.map((qp) => {
                const pct = Math.min(100, Math.round((qp.current / qp.quest.targetValue) * 100));
                const done = qp.current >= qp.quest.targetValue;
                return (
                  <div key={qp.quest.id} className="wood-card flex flex-wrap items-center justify-between gap-3 rounded-md p-3.5">
                    <div className="min-w-[200px] flex-1">
                      <div className="flex items-center gap-2">
                        <h4 className="text-sm font-bold text-[#21261e]">{qp.quest.title}</h4>
                        {qp.claimed && (
                          <span className="text-[11px] font-semibold text-[#2d6a4f]">Đã hoàn thành</span>
                        )}
                      </div>
                      <p className="mt-0.5 text-[11px] text-[#52483b]">{qp.quest.description}</p>
                      <div className="mt-2 flex items-center gap-2">
                        <div className="h-2.5 flex-1 overflow-hidden rounded border border-[#3c2f23] bg-[#d8cebb]">
                          <div
                            className="h-full bg-[#2d6a4f] transition-[width]"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="font-mono text-[11px] font-semibold text-[#3f362b] tabular-nums">
                          {qp.current}/{qp.quest.targetValue}
                        </span>
                      </div>
                      <div className="mt-1 font-mono text-[10px] text-[#6a5634] tabular-nums">
                        Thưởng: {formatBigNumber(qp.quest.rewardCoins)} xu · {formatBigNumber(qp.quest.rewardXp)} Tu Vi · {qp.quest.rewardStones} linh thạch
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={!done || qp.claimed}
                      onClick={() => onClaimQuest(qp.quest.id)}
                      className="amber-btn shrink-0 rounded px-4 py-2 text-xs font-semibold disabled:opacity-45"
                    >
                      {qp.claimed ? 'Đã nhận' : done ? 'Nhận thưởng' : 'Đang làm'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'cultivation' && (
            <div className="space-y-4">
              {/* Realm Progress Panel */}
              <div className="wood-card rounded-md p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-[#6b563c]">
                      Cảnh giới hiện tại
                    </div>
                    <h3
                      className="font-display text-2xl font-bold"
                      style={{ color: currentRealm.color }}
                    >
                      {formatRealmLabel(rpg.cultivation)}
                    </h3>
                    <p className="mt-0.5 text-xs text-[#52483b]">{currentRealm.description}</p>
                    <p className="mt-1 font-mono text-xs text-[#3c3429] tabular-nums">
                      Công pháp:{' '}
                      <strong>
                        {currentPath ? `${currentPath.name} (${currentPath.elementLabel})` : 'Chưa chọn'}
                      </strong>{' '}
                      · Sức mạnh: <strong>{hud.playerPowerDisplay}</strong>
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={onMeditate}
                      disabled={rpg.stamina < 15 || !rpg.cultivation.pathId}
                      className="hud-btn flex items-center gap-1.5 rounded px-3.5 py-2 text-xs font-semibold disabled:opacity-45"
                    >
                      <Flame className="h-3.5 w-3.5 text-[#c94a29]" />
                      Bế quan (-15 TL)
                    </button>
                    <button
                      type="button"
                      onClick={onBreakthrough}
                      disabled={!readyBreakthrough}
                      className="amber-btn flex items-center gap-1.5 rounded px-4 py-2 text-xs font-bold disabled:opacity-45"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      {readyBreakthrough ? 'Đột phá ngay!' : 'Chưa đủ Tu Vi'}
                    </button>
                  </div>
                </div>

                <div className="mt-3">
                  <div className="flex justify-between font-mono text-[11px] font-semibold text-[#4a4134] tabular-nums">
                    <span>Tu Vi tích luỹ</span>
                    <span>
                      {formatBigNumber(rpg.cultivation.xp)} / {formatBigNumber(xpReq)} ({xpPct}%)
                    </span>
                  </div>
                  <div className="mt-1 h-3 w-full overflow-hidden rounded border border-[#3c2f23] bg-[#d8cebb]">
                    <div
                      className="h-full transition-[width]"
                      style={{
                        width: `${xpPct}%`,
                        backgroundColor: currentPath?.color ?? '#2d6a4f',
                      }}
                    />
                  </div>
                </div>
              </div>

              {/* Pick 1 of 5 Paths */}
              <div>
                <h4 className="mb-2 font-display text-lg font-bold text-[#21261e]">
                  Chọn 1 hệ Công Pháp tu luyện
                </h4>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {CULTIVATION_PATHS.map((path) => {
                    const selected = rpg.cultivation.pathId === path.id;
                    return (
                      <div
                        key={path.id}
                        className={`wood-card flex flex-col justify-between rounded-md p-3.5 ${
                          selected ? 'ring-2' : ''
                        }`}
                        style={selected ? { borderColor: path.color, boxShadow: `0 0 0 2px ${path.color}` } : undefined}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <h5 className="text-sm font-bold" style={{ color: path.color }}>
                              {path.name}
                            </h5>
                            <span className="font-mono text-[10px] font-semibold text-[#5b5040]">
                              {path.elementLabel}
                            </span>
                          </div>
                          <p className="mt-1 text-[11px] leading-relaxed text-[#52483b]">
                            {path.description}
                          </p>
                          <div className="mt-2 space-y-0.5 font-mono text-[10px] text-[#3d3429] tabular-nums">
                            <div>Sức mạnh x{path.powerBonus.toFixed(2)} · Tu Vi x{path.xpBonus.toFixed(2)}</div>
                            <div>Xu x{path.coinBonus.toFixed(2)} · Hiếm +{Math.round(path.rareBonus * 100)}%</div>
                            <div>Cắn nhanh +{Math.round(path.biteSpeedBonus * 100)}% · Dịu dây +{Math.round(path.tensionRelief * 100)}%</div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onSelectPath(path.id)}
                          className={`mt-3 w-full rounded px-3 py-1.5 text-xs font-semibold ${
                            selected ? 'primary-btn' : 'amber-btn'
                          }`}
                        >
                          {selected ? 'Đang tu luyện' : 'Chọn công pháp này'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Realm ladder preview */}
              <div className="wood-card rounded-md p-3">
                <div className="mb-2 text-xs font-bold text-[#21261e]">
                  Thang 10 Đại Cảnh Giới (mỗi cảnh giới tăng vọt sức mạnh)
                </div>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-5">
                  {REALM_DEFINITIONS.map((r) => {
                    const reached = rpg.cultivation.realmIndex >= r.index;
                    return (
                      <div
                        key={r.index}
                        className={`rounded border px-2 py-1.5 text-center ${
                          reached
                            ? 'border-[#2d6a4f] bg-[#e2efe6]'
                            : 'border-[#c6b9a1] bg-[#efe7d8] opacity-75'
                        }`}
                      >
                        <div className="text-[11px] font-bold" style={{ color: r.color }}>
                          {r.name}
                        </div>
                        <div className="font-mono text-[10px] text-[#4a4134]">
                          x{formatBigNumber(r.powerMult)} lực
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {tab === 'radiation' && (
            <div className="space-y-4">
              <div className="wood-card rounded-md p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-xl font-bold text-[#21261e]">
                      Cổng Hồ Phóng Xạ Cấp 1 – 100
                    </h3>
                    <p className="mt-1 text-xs text-[#52483b]">
                      Mỗi cấp độ, sức mạnh thủy quái tăng theo hàm mũ cực lớn (<strong>Cấp 100 mạnh hơn Cấp 1 trên 10²⁰ lần!</strong>). Hãy câu cá tại cấp cao nhất đang mở để mở khóa cấp tiếp theo.
                    </p>
                  </div>
                  <div className="font-mono text-xs font-bold text-[#2d6a4f] tabular-nums">
                    Đã mở: Cấp {rpg.maxUnlockedRadLevel}/100
                  </div>
                </div>

                {/* Slider */}
                <div className="mt-4">
                  <div className="flex items-center justify-between text-xs font-bold text-[#21261e]">
                    <span>Chọn cấp Hồ Phóng Xạ</span>
                    <span className="font-mono text-sm text-[#4e7a14] tabular-nums">
                      Cấp {selectedRadLevel}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={100}
                    value={selectedRadLevel}
                    onChange={(e) => setSelectedRadLevel(Number(e.target.value))}
                    className="mt-2 w-full accent-[#5d991c]"
                  />
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {[1, 5, 10, 20, 35, 50, 75, 100].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setSelectedRadLevel(preset)}
                        className={`rounded border px-2.5 py-1 font-mono text-[11px] font-semibold ${
                          selectedRadLevel === preset
                            ? 'border-[#4e7a14] bg-[#4e7a14] text-white'
                            : preset <= rpg.maxUnlockedRadLevel
                            ? 'border-[#b9aa90] bg-[#efe7d8] text-[#21261e] hover:bg-[#f7f1e6]'
                            : 'border-[#c8bba4] bg-[#e5ddd0] text-[#7c7060]'
                        }`}
                      >
                        Lv.{preset}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Power Comparison */}
                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="rounded border border-[#b9aa90] bg-[#f4ede0] p-3 text-center">
                    <div className="text-[11px] font-semibold text-[#5b5040]">Lực của bạn</div>
                    <div className="mt-1 font-mono text-lg font-bold text-[#2d6a4f] tabular-nums">
                      {hud.playerPowerDisplay}
                    </div>
                  </div>
                  <div className="rounded border border-[#b9aa90] bg-[#f4ede0] p-3 text-center">
                    <div className="text-[11px] font-semibold text-[#5b5040]">Lực cá Cấp {selectedRadLevel}</div>
                    <div className="mt-1 font-mono text-lg font-bold text-[#a33b2e] tabular-nums">
                      {formatBigNumber(selectedRadPower)}
                    </div>
                  </div>
                  <div className="rounded border border-[#b9aa90] bg-[#f4ede0] p-3 text-center">
                    <div className="text-[11px] font-semibold text-[#5b5040]">Hệ số thưởng</div>
                    <div className="mt-1 font-mono text-xs font-bold text-[#6e4b16] tabular-nums">
                      Xu x{formatBigNumber(getRadiationCoinMult(selectedRadLevel))}
                    </div>
                    <div className="font-mono text-xs font-bold text-[#5a3b82] tabular-nums">
                      Tu Vi x{formatBigNumber(getRadiationXpMult(selectedRadLevel))}
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                  <div
                    className={`text-xs font-bold ${
                      powerRatio >= 1.2
                        ? 'text-[#2d6a4f]'
                        : powerRatio >= 0.45
                        ? 'text-[#9e6514]'
                        : 'text-[#a33b2e]'
                    }`}
                  >
                    {powerRatio >= 1.2
                      ? 'Đánh giá: Áp đảo dễ dàng'
                      : powerRatio >= 0.45
                      ? 'Đánh giá: Thử thách vừa sức'
                      : 'Đánh giá: Cực kỳ nguy hiểm — nên đột phá cảnh giới trước!'}
                  </div>

                  <button
                    type="button"
                    disabled={!radUnlocked}
                    onClick={() => {
                      onTravelRadiation(selectedRadLevel);
                      onClose();
                    }}
                    className="primary-btn rounded px-5 py-2.5 text-xs font-bold disabled:opacity-45"
                  >
                    {radUnlocked
                      ? `Vào Hồ Phóng Xạ Cấp ${selectedRadLevel}`
                      : `Chưa mở khoá (cần vượt cấp ${selectedRadLevel - 1})`}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
