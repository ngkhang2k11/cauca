import { ArrowLeftRight, Check, Lock, X } from 'lucide-react';
import { formatBigNumber, formatWeightVi } from '../game/cultivation';
import type { HudSnapshot, P2PTradeOffer } from '../game/types';

interface P2PTradeModalProps {
  open: boolean;
  hud: HudSnapshot;
  onClose: () => void;
  onUpdateOffer: (offer: P2PTradeOffer) => void;
  onToggleLock: () => void;
  onConfirm: () => void;
  onCancel: () => void;
}

export function P2PTradeModal({
  open,
  hud,
  onClose,
  onUpdateOffer,
  onToggleLock,
  onConfirm,
  onCancel,
}: P2PTradeModalProps) {
  const trade = hud.activeTrade;
  if (!open || !trade) return null;

  const { myOffer, peerOffer } = trade;
  const bagList = Object.values(hud.rpg.fishBag).filter((f) => f.qty > 0);

  const toggleFish = (speciesId: string) => {
    if (trade.myLocked) return;
    const bag = hud.rpg.fishBag[speciesId];
    if (!bag) return;
    const exists = myOffer.fishItems.find((f) => f.speciesId === speciesId);
    const fishItems = exists
      ? myOffer.fishItems.filter((f) => f.speciesId !== speciesId)
      : [
          ...myOffer.fishItems,
          {
            speciesId: bag.speciesId,
            name: bag.name,
            qty: 1,
            weightKg: bag.weightKg,
            rarity: bag.rarity,
            biome: bag.biome,
            baseValue: bag.baseValue,
          },
        ];
    onUpdateOffer({ ...myOffer, fishItems });
  };

  const toggleMutant = (uid: string) => {
    if (trade.myLocked) return;
    const mut = hud.rpg.mutants.find((m) => m.uid === uid);
    if (!mut) return;
    const has = myOffer.mutantUids.includes(uid);
    const mutantUids = has ? myOffer.mutantUids.filter((id) => id !== uid) : [...myOffer.mutantUids, uid];
    const mutants = has ? myOffer.mutants.filter((m) => m.uid !== uid) : [...myOffer.mutants, mut];
    onUpdateOffer({ ...myOffer, mutantUids, mutants });
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/55 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Giao dịch P2P trực tiếp"
    >
      <div className="wood-panel w-full max-w-2xl rounded-lg p-5">
        <div className="flex items-center justify-between border-b border-[#c9b99c] pb-3">
          <div className="flex items-center gap-2">
            <ArrowLeftRight className="h-5 w-5 text-[#2d6a4f]" />
            <div>
              <h2 className="font-display text-xl font-bold text-[#21261e]">
                Giao Dịch P2P với {trade.peerName}
              </h2>
              <p className="text-[11px] text-[#594f41]">{trade.statusMessage}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              onCancel();
              onClose();
            }}
            aria-label="Huỷ giao dịch"
            className="hud-btn flex h-8 w-8 items-center justify-center rounded"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {/* Local Offer */}
          <div className="rounded border-2 border-[#2d6a4f] bg-[#f4f8f5] p-3">
            <div className="mb-2 flex items-center justify-between text-xs font-bold text-[#1d4433]">
              <span>Bạn gửi đi</span>
              {trade.myLocked && (
                <span className="flex items-center gap-1 rounded bg-[#2d6a4f] px-1.5 py-0.5 text-[10px] text-white">
                  <Lock className="h-2.5 w-2.5" /> Đã khoá
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-1.5 text-[11px]">
              <label className="flex flex-col gap-0.5">
                <span className="text-[#594f41]">Xu (có {formatBigNumber(hud.coins)})</span>
                <input
                  type="number"
                  min={0}
                  max={hud.coins}
                  disabled={trade.myLocked}
                  value={myOffer.coins}
                  onChange={(e) =>
                    onUpdateOffer({
                      ...myOffer,
                      coins: Math.max(0, Math.min(hud.coins, Math.floor(Number(e.target.value) || 0))),
                    })
                  }
                  className="rounded border border-[#9e917c] bg-white px-2 py-1 font-mono text-xs"
                />
              </label>
              <label className="flex flex-col gap-0.5">
                <span className="text-[#594f41]">Linh thạch (có {hud.rpg.spiritStones})</span>
                <input
                  type="number"
                  min={0}
                  max={hud.rpg.spiritStones}
                  disabled={trade.myLocked}
                  value={myOffer.spiritStones}
                  onChange={(e) =>
                    onUpdateOffer({
                      ...myOffer,
                      spiritStones: Math.max(0, Math.min(hud.rpg.spiritStones, Math.floor(Number(e.target.value) || 0))),
                    })
                  }
                  className="rounded border border-[#9e917c] bg-white px-2 py-1 font-mono text-xs"
                />
              </label>
              <label className="flex flex-col gap-0.5">
                <span className="text-[#594f41]">Mảnh cần (có {hud.rpg.rodShards})</span>
                <input
                  type="number"
                  min={0}
                  max={hud.rpg.rodShards}
                  disabled={trade.myLocked}
                  value={myOffer.rodShards}
                  onChange={(e) =>
                    onUpdateOffer({
                      ...myOffer,
                      rodShards: Math.max(0, Math.min(hud.rpg.rodShards, Math.floor(Number(e.target.value) || 0))),
                    })
                  }
                  className="rounded border border-[#9e917c] bg-white px-2 py-1 font-mono text-xs"
                />
              </label>
              <label className="flex flex-col gap-0.5">
                <span className="text-[#594f41]">Chìa bí cảnh (có {hud.rpg.secretKeys})</span>
                <input
                  type="number"
                  min={0}
                  max={hud.rpg.secretKeys}
                  disabled={trade.myLocked}
                  value={myOffer.secretKeys}
                  onChange={(e) =>
                    onUpdateOffer({
                      ...myOffer,
                      secretKeys: Math.max(0, Math.min(hud.rpg.secretKeys, Math.floor(Number(e.target.value) || 0))),
                    })
                  }
                  className="rounded border border-[#9e917c] bg-white px-2 py-1 font-mono text-xs"
                />
              </label>
            </div>

            {bagList.length > 0 && (
              <div className="mt-2">
                <div className="text-[10px] font-bold text-[#3d3429]">Thêm cá (1 con mỗi lần chọn):</div>
                <div className="mt-1 flex max-h-24 flex-wrap gap-1 overflow-y-auto">
                  {bagList.map((f) => {
                    const selected = myOffer.fishItems.some((x) => x.speciesId === f.speciesId);
                    return (
                      <button
                        key={f.speciesId}
                        type="button"
                        disabled={trade.myLocked}
                        onClick={() => toggleFish(f.speciesId)}
                        className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                          selected ? 'bg-[#2d6a4f] text-white' : 'bg-[#e6dccb] text-[#21261e]'
                        }`}
                      >
                        {f.name} ({formatWeightVi(f.weightKg)})
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {hud.rpg.mutants.length > 0 && (
              <div className="mt-2">
                <div className="text-[10px] font-bold text-[#6b3d8f]">Cá đột biến:</div>
                <div className="mt-1 flex max-h-20 flex-wrap gap-1 overflow-y-auto">
                  {hud.rpg.mutants.map((m) => {
                    const selected = myOffer.mutantUids.includes(m.uid);
                    return (
                      <button
                        key={m.uid}
                        type="button"
                        disabled={trade.myLocked}
                        onClick={() => toggleMutant(m.uid)}
                        className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                          selected ? 'bg-[#6b3d8f] text-white' : 'bg-[#efe6fb] text-[#3f2664]'
                        }`}
                      >
                        {m.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Peer Offer */}
          <div className="rounded border-2 border-[#b08950] bg-[#fbf7ef] p-3">
            <div className="mb-2 flex items-center justify-between text-xs font-bold text-[#6e4c1d]">
              <span>{trade.peerName} gửi lại</span>
              {trade.peerLocked && (
                <span className="flex items-center gap-1 rounded bg-[#b08950] px-1.5 py-0.5 text-[10px] text-white">
                  <Lock className="h-2.5 w-2.5" /> Đã khoá
                </span>
              )}
            </div>
            <div className="space-y-1 font-mono text-xs text-[#3d3429] tabular-nums">
              <div>Xu: +{formatBigNumber(peerOffer.coins)}</div>
              <div>Linh thạch: +{peerOffer.spiritStones}</div>
              <div>Mảnh cần: +{peerOffer.rodShards}</div>
              <div>Chìa bí cảnh: +{peerOffer.secretKeys}</div>
              {peerOffer.fishItems.length > 0 && (
                <div className="pt-1 font-sans text-[11px]">
                  <span className="font-bold">Cá:</span>{' '}
                  {peerOffer.fishItems.map((f) => `${f.name} (${formatWeightVi(f.weightKg)})`).join(', ')}
                </div>
              )}
              {peerOffer.mutants.length > 0 && (
                <div className="pt-1 font-sans text-[11px] text-[#6b3d8f]">
                  <span className="font-bold">Đột biến:</span>{' '}
                  {peerOffer.mutants.map((m) => m.name).join(', ')}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <button
            type="button"
            onClick={() => {
              onCancel();
              onClose();
            }}
            className="hud-btn rounded px-3.5 py-2 text-xs font-semibold"
          >
            Huỷ giao dịch
          </button>
          <button
            type="button"
            onClick={onToggleLock}
            className="amber-btn rounded px-4 py-2 text-xs font-bold"
          >
            {trade.myLocked ? 'Mở khoá sửa lại' : 'Khoá đề nghị'}
          </button>
          <button
            type="button"
            disabled={!trade.myLocked || !trade.peerLocked || trade.myConfirmed}
            onClick={onConfirm}
            className="primary-btn flex items-center gap-1 rounded px-4 py-2 text-xs font-bold disabled:opacity-50"
          >
            <Check className="h-3.5 w-3.5" />
            {trade.myConfirmed ? 'Chờ bạn xác nhận...' : 'Xác nhận trao đổi'}
          </button>
        </div>
      </div>
    </div>
  );
}
