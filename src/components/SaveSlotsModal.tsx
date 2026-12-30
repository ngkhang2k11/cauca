import { useEffect, useState } from 'react';
import { Cloud, HardDrive, LogIn, RefreshCw, Save, Trash2, Upload, X } from 'lucide-react';
import type { User } from 'firebase/auth';
import { getRodTier } from '../game/fishCatalog';
import type { SaveSlotData } from '../game/types';
import { SAVE_SLOT_IDS, type SaveCloudResult } from '../services/saves';

interface SaveSlotsModalProps {
  open: boolean;
  onClose: () => void;
  user: User | null;
  slots: Record<SaveSlotData['slotId'], SaveSlotData | null>;
  currentSeed: string;
  currentCoords: { x: number; y: number };
  currentCoins: number;
  currentCaught: number;
  isPlaying: boolean;
  busySlot: string | null;
  onSignIn: () => void;
  onDeviceSignIn: () => void;
  onLinkGoogle?: () => void;
  onSaveSlot: (slotId: SaveSlotData['slotId'], worldName: string) => Promise<SaveCloudResult | undefined>;
  onLoadSlot: (slot: SaveSlotData) => void;
  onDeleteSlot: (slotId: SaveSlotData['slotId']) => Promise<void>;
  onRefreshSlots?: () => Promise<void>;
}

function formatSavedTime(ms: number): string {
  try {
    return new Date(ms).toLocaleString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
    });
  } catch {
    return '';
  }
}

export function SaveSlotsModal({
  open,
  onClose,
  user,
  slots,
  currentSeed,
  currentCoords,
  currentCoins,
  currentCaught,
  isPlaying,
  busySlot,
  onSignIn,
  onDeviceSignIn,
  onLinkGoogle,
  onSaveSlot,
  onLoadSlot,
  onDeleteSlot,
  onRefreshSlots,
}: SaveSlotsModalProps) {
  const [nameInput, setNameInput] = useState(`Hồ ${currentSeed}`);
  const [confirmDelete, setConfirmDelete] = useState<SaveSlotData['slotId'] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setNameInput(`Hồ ${currentSeed}`);
      setSavedNotice(null);
      setError(null);
      setConfirmDelete(null);
    }
  }, [open, currentSeed]);

  if (!open) return null;

  const handleSave = async (slotId: SaveSlotData['slotId']) => {
    setError(null);
    setSavedNotice(null);
    try {
      const result = await onSaveSlot(slotId, nameInput.trim() || `Hồ ${currentSeed}`);
      const slotNum = slotId.split('-')[1] ?? '';
      if (result?.skippedWrite) {
        setSavedNotice(`Ô lưu ${slotNum} không có thay đổi mới — 0 lượt ghi Firebase.`);
      } else if (result?.packedBytes) {
        setSavedNotice(`Đã nén & lưu vào Ô lưu ${slotNum} (${result.packedBytes} B · ~1 lượt ghi).`);
      } else {
        setSavedNotice(`Đã lưu tiến trình vào Ô lưu ${slotNum}.`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu tiến trình.');
    }
  };

  const handleRefresh = async () => {
    if (!onRefreshSlots) return;
    setError(null);
    setSavedNotice(null);
    try {
      await onRefreshSlots();
      setSavedNotice('Đã đồng bộ lại dữ liệu mới nhất từ Firebase.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể đồng bộ từ đám mây.');
    }
  };

  const handleDelete = async (slotId: SaveSlotData['slotId']) => {
    setError(null);
    try {
      await onDeleteSlot(slotId);
      setConfirmDelete(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xoá ô lưu.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/55 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Quản lý 3 ô lưu tiến trình"
    >
      <div className="wood-panel w-full max-w-2xl rounded-lg p-5 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#21261e]">
              Ô lưu tiến trình (1–3)
            </h2>
            <p className="mt-1 text-xs text-[#594f41]">
              {user ? (
                <span className="inline-flex items-center gap-1.5">
                  <Cloud className="h-3.5 w-3.5 text-[#2d6a4f]" />
                  Đang đồng bộ đám mây Firebase ·{' '}
                  {user.isAnonymous ? `Thiết bị #${user.uid.slice(-4).toUpperCase()}` : user.displayName || user.email}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5">
                  <HardDrive className="h-3.5 w-3.5 text-[#8a602e]" />
                  Đang lưu cục bộ trên trình duyệt này
                </span>
              )}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {user && onRefreshSlots && (
              <button
                type="button"
                disabled={busySlot === 'refresh'}
                onClick={() => void handleRefresh()}
                aria-label="Đồng bộ lại từ Firebase"
                title="Đồng bộ lại từ Firebase"
                className="hud-btn flex h-9 items-center gap-1.5 rounded px-2.5 text-xs font-semibold disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${busySlot === 'refresh' ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">Đồng bộ</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng bảng lưu"
              className="hud-btn flex h-9 w-9 shrink-0 items-center justify-center rounded"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {user?.isAnonymous && onLinkGoogle && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded border border-[#b6a489] bg-[#ebe1ce] px-4 py-2.5 text-xs text-[#43392e]">
            <span>Đang dùng tài khoản thiết bị. Liên kết Google để giữ nguyên 3 ô lưu vĩnh viễn khi đổi máy.</span>
            <button
              type="button"
              onClick={onLinkGoogle}
              className="primary-btn whitespace-nowrap rounded px-3.5 py-1.5 text-xs font-semibold"
            >
              Liên kết Google
            </button>
          </div>
        )}

        {!user && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded border border-[#b6a489] bg-[#ebe1ce] px-4 py-3 text-xs text-[#43392e]">
            <span>Xác thực nhanh bằng thiết bị (không cần email) hoặc Google để lưu 3 thế giới lên Firebase.</span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onDeviceSignIn}
                className="primary-btn inline-flex items-center gap-1.5 whitespace-nowrap rounded px-3.5 py-2 text-xs font-semibold"
              >
                <LogIn className="h-3.5 w-3.5" />
                Vào bằng thiết bị
              </button>
              <button
                type="button"
                onClick={onSignIn}
                className="hud-btn whitespace-nowrap rounded px-3 py-2 text-xs font-semibold"
              >
                Google
              </button>
            </div>
          </div>
        )}

        {isPlaying && (
          <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-end">
            <div className="flex-1">
              <label htmlFor="save-world-name" className="block text-xs font-semibold text-[#3f362b]">
                Tên thế giới khi lưu
              </label>
              <input
                id="save-world-name"
                type="text"
                maxLength={40}
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder={`Hồ ${currentSeed}`}
                className="mt-1 w-full rounded border-2 border-[#6e5a46] bg-[#fcf9f2] px-3 py-2 text-sm text-[#21261e] outline-none focus:border-[#2d6a4f]"
              />
            </div>
            <div className="text-xs font-mono text-[#52483b] tabular-nums pb-2">
              {currentSeed} · X:{Math.round(currentCoords.x)} Y:{Math.round(currentCoords.y)} · {currentCoins} xu · {currentCaught} cá
            </div>
          </div>
        )}

        {error && (
          <div className="mt-3 rounded border border-[#a94442] bg-[#f8e1e0] px-3 py-2 text-xs text-[#782624]">
            {error}
          </div>
        )}

        {savedNotice && (
          <div className="mt-3 rounded border border-[#2d6a4f] bg-[#e1f1e7] px-3 py-2 text-xs font-semibold text-[#1e4d38]">
            {savedNotice}
          </div>
        )}

        <div className="mt-4 space-y-3">
          {SAVE_SLOT_IDS.map((slotId, index) => {
            const slot = slots[slotId];
            const isBusy = busySlot === slotId;

            return (
              <div
                key={slotId}
                className="wood-card flex flex-col justify-between gap-3 rounded-md p-4 sm:flex-row sm:items-center"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-sm font-bold text-[#21261e]">
                    <span>Ô lưu {index + 1}</span>
                    {slot && (
                      <>
                        <span className="text-[#8a7d69]">·</span>
                        <span className="truncate font-semibold text-[#2d6a4f]">{slot.worldName}</span>
                      </>
                    )}
                  </div>
                  {slot ? (
                    <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-xs text-[#544a3c] tabular-nums">
                      <span>Seed: {slot.worldSeed}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        Vị trí ({Math.round(slot.playerX)}, {Math.round(slot.playerY)})
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{slot.coins} xu</span>
                      <span aria-hidden="true">·</span>
                      <span>{slot.totalCaught} cá</span>
                      <span aria-hidden="true">·</span>
                      <span>{getRodTier(slot.rodLevel).name}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatSavedTime(slot.savedAtMs)}</span>
                    </div>
                  ) : (
                    <p className="mt-1 text-xs text-[#7a6f5e]">
                      Ô trống — lưu lại thế giới hiện tại để quay về đúng vị trí bất cứ lúc nào.
                    </p>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  {slot && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onLoadSlot(slot)}
                      className="primary-btn inline-flex items-center gap-1.5 whitespace-nowrap rounded px-3.5 py-2 text-xs font-semibold disabled:opacity-50"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      Tiếp tục
                    </button>
                  )}

                  {isPlaying && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleSave(slotId)}
                      className="amber-btn inline-flex items-center gap-1.5 whitespace-nowrap rounded px-3.5 py-2 text-xs font-semibold disabled:opacity-50"
                    >
                      <Save className="h-3.5 w-3.5" />
                      {isBusy ? 'Đang lưu...' : slot ? 'Ghi đè' : 'Lưu tại đây'}
                    </button>
                  )}

                  {slot &&
                    (confirmDelete === slotId ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleDelete(slotId)}
                          className="rounded border-2 border-[#7b2421] bg-[#c0423e] px-2.5 py-1.5 text-xs font-semibold text-white"
                        >
                          Xoá
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(null)}
                          className="hud-btn rounded px-2 py-1.5 text-xs font-medium"
                        >
                          Huỷ
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setConfirmDelete(slotId)}
                        aria-label={`Xoá ô lưu ${index + 1}`}
                        className="hud-btn flex h-9 w-9 items-center justify-center rounded text-[#7a3430]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
