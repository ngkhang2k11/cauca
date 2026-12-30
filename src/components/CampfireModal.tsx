import { Flame, X } from 'lucide-react';
import { formatBigNumber, formatWeightVi } from '../game/cultivation';
import type { HudSnapshot } from '../game/types';

interface CampfireModalProps {
  open: boolean;
  hud: HudSnapshot;
  onClose: () => void;
  onCookFish: (speciesId: string) => void;
  onWarmUp: () => void;
}

export function CampfireModal({ open, hud, onClose, onCookFish, onWarmUp }: CampfireModalProps) {
  if (!open) return null;

  const bagList = Object.values(hud.rpg.fishBag).filter((f) => f.qty > 0);

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/55 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Bếp lửa dã ngoại"
      onClick={onClose}
    >
      <div
        className="wood-panel w-full max-w-md rounded-lg p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#c9b99c] pb-3">
          <div className="flex items-center gap-2">
            <Flame className="h-5 w-5 text-[#d97706]" />
            <div>
              <h2 className="font-display text-xl font-bold text-[#21261e]">Bếp Lửa Dã Ngoại</h2>
              <p className="text-[11px] text-[#594f41]">
                Nướng cá vừa câu để hồi Máu, Thức ăn, Thể lực & nhận buff Tu Vi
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

        <div className="mt-3 grid grid-cols-3 gap-2 rounded bg-[#ebe3d2] p-2.5 text-center font-mono text-[11px] tabular-nums">
          <div>
            <div className="text-[#8a2320]">Máu</div>
            <div className="font-bold">
              {Math.round(hud.rpg.hp)}/{hud.rpg.maxHp}
            </div>
          </div>
          <div>
            <div className="text-[#8c5210]">Thức ăn</div>
            <div className="font-bold">
              {Math.round(hud.rpg.food)}/{hud.rpg.maxFood}
            </div>
          </div>
          <div>
            <div className="text-[#1f563e]">Thể lực</div>
            <div className="font-bold">
              {Math.round(hud.rpg.stamina)}/{hud.rpg.maxStamina}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onWarmUp}
          className="primary-btn mt-3 w-full rounded px-3 py-2 text-xs font-bold"
        >
          Sưởi ấm nghỉ ngơi (+15 Máu, +18 Thể lực)
        </button>

        <div className="mt-3 text-xs font-bold text-[#21261e]">Chọn cá trong túi để nướng:</div>
        {bagList.length === 0 ? (
          <p className="mt-2 rounded bg-[#ebe3d2] p-3 text-center text-xs text-[#594f41]">
            Túi cá đang trống. Hãy câu vài con cá rồi quay lại nướng nhé!
          </p>
        ) : (
          <div className="mt-2 max-h-60 space-y-1.5 overflow-y-auto pr-1">
            {bagList.map((fish) => {
              const rarityMult =
                fish.rarity === 'legendary'
                  ? 5
                  : fish.rarity === 'epic'
                  ? 3.2
                  : fish.rarity === 'rare'
                  ? 2.2
                  : fish.rarity === 'uncommon'
                  ? 1.5
                  : 1;
              const foodGain = Math.min(100, Math.round(28 * rarityMult));
              const hpGain = Math.min(100, Math.round(22 * rarityMult));
              const xpGain = Math.round(45 * rarityMult + Math.min(4000, fish.weightKg * 2));
              return (
                <div
                  key={fish.speciesId}
                  className="flex items-center justify-between gap-2 rounded border border-[#c9b99c] bg-[#f8f4ea] px-3 py-2"
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-bold text-[#21261e]">
                      {fish.name} <span className="font-mono text-[#6e5a3b]">x{fish.qty}</span>
                    </div>
                    <div className="font-mono text-[10px] text-[#594f41] tabular-nums">
                      {formatWeightVi(fish.weightKg)} · +{foodGain} ăn · +{hpGain} máu · +{formatBigNumber(xpGain)} Tu Vi
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onCookFish(fish.speciesId)}
                    className="amber-btn shrink-0 rounded px-2.5 py-1 text-[11px] font-bold"
                  >
                    Nướng
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
