import { useState } from 'react';
import { Check, X } from 'lucide-react';
import { formatBigNumber, formatWeightVi } from '../game/cultivation';
import { BIOME_LABELS, FISH_SPECIES, HABITAT_LABELS, ROD_TIERS } from '../game/fishCatalog';
import type { BiomeKind, FishRarity } from '../game/types';
import { FishPixelIcon } from './FishIcon';

interface CodexModalProps {
  open: boolean;
  onClose: () => void;
  coins: number;
  rodLevel: number;
  caughtCounts: Record<string, number>;
  bestWeights: Record<string, number>;
  onUpgradeRod: (level: number) => void;
}

const BIOME_KEYS: BiomeKind[] = [
  'ancient_forest',
  'bamboo_forest',
  'pine_highland',
  'autumn_maple',
  'willow_wetland',
  'grassland',
  'highland',
  'sakura_valley',
  'cave',
  'ocean',
  'radiation',
];

const RARITY_COLOR: Record<FishRarity, string> = {
  common: 'text-[#5b5346]',
  uncommon: 'text-[#2d6a4f]',
  rare: 'text-[#1e6478]',
  epic: 'text-[#6b3d8f]',
  legendary: 'text-[#9e6514]',
};

export function CodexModal({
  open,
  onClose,
  coins,
  rodLevel,
  caughtCounts,
  bestWeights,
  onUpgradeRod,
}: CodexModalProps) {
  const [tab, setTab] = useState<'fish' | 'rods'>('fish');
  const [biomeFilter, setBiomeFilter] = useState<'all' | BiomeKind>('all');
  if (!open) return null;

  const discovered = FISH_SPECIES.filter((f) => (caughtCounts[f.id] ?? 0) > 0).length;
  const visibleFish =
    biomeFilter === 'all'
      ? FISH_SPECIES
      : FISH_SPECIES.filter((f) => f.biomes.includes(biomeFilter));

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/55 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Sổ tay cá và nâng cấp cần câu"
    >
      <div className="wood-panel flex max-h-[88vh] w-full max-w-3xl flex-col rounded-lg p-5 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#21261e]">
              {tab === 'fish' ? 'Sổ tay cá' : 'Nâng cấp cần câu'}
            </h2>
            <p className="mt-1 font-mono text-xs text-[#574d3f] tabular-nums">
              Đã ghi nhận {discovered}/{FISH_SPECIES.length} loài · Số xu hiện có: {formatBigNumber(coins)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng sổ tay"
            className="hud-btn flex h-9 w-9 shrink-0 items-center justify-center rounded"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 flex gap-2 border-b-2 border-[#d4c8b1] pb-3">
          <button
            type="button"
            onClick={() => setTab('fish')}
            className={`whitespace-nowrap rounded px-4 py-2 text-xs font-semibold transition-colors ${
              tab === 'fish'
                ? 'primary-btn'
                : 'border border-[#b9aa90] bg-[#ebe2d1] text-[#3c3429] hover:bg-[#f7f1e6]'
            }`}
          >
            Bộ sưu tập cá
          </button>
          <button
            type="button"
            onClick={() => setTab('rods')}
            className={`whitespace-nowrap rounded px-4 py-2 text-xs font-semibold transition-colors ${
              tab === 'rods'
                ? 'primary-btn'
                : 'border border-[#b9aa90] bg-[#ebe2d1] text-[#3c3429] hover:bg-[#f7f1e6]'
            }`}
          >
            Cửa hàng cần câu
          </button>
        </div>

        {tab === 'fish' ? (
          <>
            <div className="mt-3 flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setBiomeFilter('all')}
                className={`whitespace-nowrap rounded border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  biomeFilter === 'all'
                    ? 'border-[#2d6a4f] bg-[#2d6a4f] text-[#f8f4ea]'
                    : 'border-[#c2b49b] bg-[#efe7d8] text-[#4a4134] hover:bg-[#f8f2e7]'
                }`}
              >
                Tất cả ({FISH_SPECIES.length})
              </button>
              {BIOME_KEYS.map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setBiomeFilter(key)}
                  className={`whitespace-nowrap rounded border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    biomeFilter === key
                      ? 'border-[#2d6a4f] bg-[#2d6a4f] text-[#f8f4ea]'
                      : 'border-[#c2b49b] bg-[#efe7d8] text-[#4a4134] hover:bg-[#f8f2e7]'
                  }`}
                >
                  {BIOME_LABELS[key]}
                </button>
              ))}
            </div>

            <div className="mt-3 grid flex-1 grid-cols-1 gap-3 overflow-y-auto pr-1 sm:grid-cols-2">
              {visibleFish.map((fish) => {
                const count = caughtCounts[fish.id] ?? 0;
                const best = bestWeights[fish.id] ?? 0;
                const caught = count > 0;
                const biomeHint = fish.biomes.map((b) => BIOME_LABELS[b]).join(', ');

                return (
                  <div key={fish.id} className="wood-card flex items-center gap-3.5 rounded-md p-3.5">
                    <div className="flex h-14 w-16 shrink-0 items-center justify-center rounded border border-[#b5a58a] bg-[#dfe9e2]">
                      <FishPixelIcon species={fish} size={46} silhouette={!caught} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <h3 className="truncate text-sm font-bold text-[#21261e]">
                          {caught ? fish.name : 'Chưa phát hiện'}
                        </h3>
                        <span className={`shrink-0 text-[11px] font-bold ${RARITY_COLOR[fish.rarity]}`}>
                          {fish.rarityLabel}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-[#574d3f]">
                        {fish.habitats.map((h) => HABITAT_LABELS[h]).join(' · ')}
                      </p>
                      <p className="mt-0.5 text-[11px] font-medium text-[#4d6654]">
                        {biomeHint}
                      </p>
                      <p className="mt-1 font-mono text-[11px] text-[#3d5a47] tabular-nums">
                        {caught ? `Đã câu: ${count} · Kỷ lục: ${formatWeightVi(best)}` : 'Thử thả câu ở vùng nước phù hợp'}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        ) : (
          <div className="mt-4 grid flex-1 grid-cols-1 gap-3 overflow-y-auto sm:grid-cols-2">
            {ROD_TIERS.map((tier) => {
              const owned = rodLevel >= tier.level;
              const active = rodLevel === tier.level;
              const canBuy = !owned && tier.level === rodLevel + 1 && coins >= tier.cost;
              const locked = !owned && tier.level > rodLevel + 1;

              return (
                <div key={tier.level} className="wood-card flex flex-col justify-between rounded-md p-4">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-base font-bold text-[#21261e]">{tier.name}</h3>
                      <span className="font-mono text-xs font-semibold text-[#7a5a2c] tabular-nums">
                        {owned ? 'Đã sở hữu' : `${formatBigNumber(tier.cost)} xu`}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#52483b]">{tier.description}</p>
                    <div className="mt-3 space-y-1 font-mono text-[11px] text-[#364d3e] tabular-nums">
                      <div>Lực cần: {formatBigNumber(tier.power)}</div>
                      <div>Độ vươn dây: +{tier.castBonus.toFixed(1)} ô</div>
                      <div>Tốc độ cắn câu: +{Math.round((1 - tier.biteSpeedMult) * 100)}%</div>
                      <div>Giữ dây êm: +{Math.round((tier.tensionControl - 1) * 100)}%</div>
                    </div>
                  </div>
                  <div className="mt-4">
                    {active ? (
                      <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2d6a4f]">
                        <Check className="h-4 w-4" />
                        Đang sử dụng
                      </div>
                    ) : owned ? (
                      <span className="text-xs text-[#695e4e]">Đã vượt cấp cần này</span>
                    ) : (
                      <button
                        type="button"
                        disabled={!canBuy || locked}
                        onClick={() => onUpgradeRod(tier.level)}
                        className="amber-btn w-full rounded px-4 py-2 text-xs font-semibold disabled:opacity-45"
                      >
                        {locked
                          ? `Cần mua ${ROD_TIERS[tier.level - 2].name} trước`
                          : `Mua với ${formatBigNumber(tier.cost)} xu`}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
