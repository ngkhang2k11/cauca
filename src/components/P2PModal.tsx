import { useState } from 'react';
import { Check, Copy, Radio, X } from 'lucide-react';
import type { P2PStatusInfo } from '../game/types';

interface P2PModalProps {
  open: boolean;
  onClose: () => void;
  playerName: string;
  namePlaceholder?: string;
  onPlayerNameChange: (name: string) => void;
  status: P2PStatusInfo;
  worldSeed: string;
  onCreateRoom: () => Promise<void>;
  onJoinRoom: (code: string) => Promise<void>;
  onLeaveRoom: () => Promise<void>;
}

export function P2PModal({
  open,
  onClose,
  playerName,
  namePlaceholder = 'Người câu',
  onPlayerNameChange,
  status,
  worldSeed,
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
}: P2PModalProps) {
  const [joinCode, setJoinCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const isInRoom = Boolean(status.roomId) && status.mode !== 'offline';

  const handleCreate = async () => {
    setError(null);
    setBusy(true);
    try {
      await onCreateRoom();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tạo phòng P2P.');
    } finally {
      setBusy(false);
    }
  };

  const handleJoin = async () => {
    const clean = joinCode.trim().toUpperCase();
    if (clean.length < 4) {
      setError('Vui lòng nhập mã phòng gồm ít nhất 4 ký tự.');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await onJoinRoom(clean);
      setJoinCode('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể vào phòng.');
    } finally {
      setBusy(false);
    }
  };

  const handleCopy = async () => {
    if (!status.roomId) return;
    try {
      await navigator.clipboard.writeText(status.roomId);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore clipboard restriction
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/55 p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Kết nối câu cá P2P"
      onClick={onClose}
    >
      <div
        className="wood-panel max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-lg p-4 sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-bold text-[#21261e] sm:text-2xl">
              Câu cá cùng bạn bè (P2P)
            </h2>
            <p className="mt-1 text-xs text-[#594f41]">
              Kết nối trực tiếp WebRTC bằng mã phòng — không cần đăng nhập hay Firebase.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng bảng P2P"
            className="hud-btn flex h-9 w-9 shrink-0 items-center justify-center rounded"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {isInRoom ? (
          <div className="wood-card mt-4 rounded-md p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-xs text-[#5f5546]">Mã phòng của bạn</div>
                <div className="mt-0.5 flex items-center gap-2">
                  <span className="font-mono text-2xl font-bold tracking-widest text-[#21261e] tabular-nums">
                    {status.roomId}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopy()}
                    aria-label="Sao chép mã phòng"
                    className="hud-btn inline-flex h-8 w-8 items-center justify-center rounded"
                  >
                    {copied ? <Check className="h-3.5 w-3.5 text-[#2d6a4f]" /> : <Copy className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </div>
              <div className="text-right text-xs text-[#4b4338]">
                <div className="font-semibold text-[#2d6a4f]">
                  {status.mode === 'connected'
                    ? 'Đã kết nối P2P'
                    : status.mode === 'connecting'
                    ? 'Đang bắt tay...'
                    : 'Đang chờ bạn câu'}
                </div>
                <div className="mt-0.5 font-mono text-[11px] text-[#6a5f4e]">Seed: {worldSeed}</div>
              </div>
            </div>

            <p className="mt-3 text-xs leading-relaxed text-[#4f463a]">{status.message}</p>
            <p className="mt-2 text-[11px] text-[#6c6151]">
              Mẹo: Nhấn phím <strong className="font-semibold text-[#21261e]">E</strong> khi đang chơi để vẫy tay chào bạn câu.
            </p>

            <button
              type="button"
              disabled={busy}
              onClick={() => void onLeaveRoom()}
              className="mt-4 w-full rounded border-2 border-[#7b2421] bg-[#b54541] px-4 py-2 text-xs font-semibold text-white hover:bg-[#c5504c] disabled:opacity-50"
            >
              {status.role === 'host' ? 'Đóng phòng P2P' : 'Rời phòng'}
            </button>
          </div>
        ) : (
          <div className="mt-4 space-y-3 sm:space-y-4">
            <div className="wood-card rounded-md p-3.5 sm:p-4">
              <label htmlFor="p2p-player-name" className="block text-xs font-bold text-[#21261e]">
                Tên hiển thị khi câu chung
              </label>
              <input
                id="p2p-player-name"
                type="text"
                maxLength={24}
                value={playerName}
                onChange={(e) => onPlayerNameChange(e.target.value)}
                placeholder={namePlaceholder}
                className="mt-1.5 w-full rounded border-2 border-[#6e5a46] bg-[#fcf9f2] px-3 py-2 text-sm text-[#21261e] outline-none focus:border-[#2d6a4f]"
              />
            </div>

            <div className="wood-card rounded-md p-3.5 sm:p-4">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-[#21261e]">Tạo phòng từ thế giới hiện tại</h3>
                  <p className="mt-0.5 truncate font-mono text-xs text-[#594f41]">
                    Seed sẽ chia sẻ: {worldSeed}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleCreate()}
                  className="primary-btn inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded px-3.5 py-2 text-xs font-semibold disabled:opacity-50 sm:px-4"
                >
                  <Radio className="h-3.5 w-3.5" />
                  Tạo phòng
                </button>
              </div>
            </div>

            <div className="wood-card rounded-md p-3.5 sm:p-4">
              <label htmlFor="p2p-room-code" className="block text-sm font-bold text-[#21261e]">
                Tham gia bằng mã phòng
              </label>
              <div className="mt-2 flex gap-2">
                <input
                  id="p2p-room-code"
                  type="text"
                  maxLength={8}
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                  placeholder="Ví dụ: F7K2"
                  className="flex-1 rounded border-2 border-[#6e5a46] bg-[#fcf9f2] px-3 py-2 font-mono text-sm tracking-widest text-[#21261e] uppercase outline-none focus:border-[#2d6a4f]"
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleJoin()}
                  className="amber-btn whitespace-nowrap rounded px-3.5 py-2 text-xs font-semibold disabled:opacity-50 sm:px-4"
                >
                  Vào phòng
                </button>
              </div>
              <p className="mt-2 text-[11px] text-[#665b4c]">
                Khi vào phòng, thế giới của bạn sẽ tự động đồng bộ đúng seed của chủ phòng.
              </p>
            </div>
          </div>
        )}

        {status.mode === 'error' && status.message && !isInRoom && (
          <div className="mt-3 max-h-28 overflow-y-auto break-words rounded border border-[#a94442] bg-[#f8e1e0] px-3 py-2 text-xs text-[#782624]">
            {status.message}
          </div>
        )}

        {error && (
          <div className="mt-3 max-h-28 overflow-y-auto break-words rounded border border-[#a94442] bg-[#f8e1e0] px-3 py-2 text-xs text-[#782624]">
            {error}
          </div>
        )}
      </div>
    </div>
  );
}
