import { LogIn, LogOut, Play, Save, Shuffle, Users } from 'lucide-react';
import type { User } from 'firebase/auth';
import { BrandEmblem } from './FishIcon';

interface TitleScreenProps {
  seed: string;
  user: User | null;
  savedCount: number;
  onSeedChange: (val: string) => void;
  onRandomizeSeed: () => void;
  onStart: () => void;
  onOpenSaves: () => void;
  onOpenP2P: () => void;
  onSignIn: () => void;
  onDeviceSignIn: () => void;
  onLinkGoogle?: () => void;
  onSignOut: () => void;
}

export function TitleScreen({
  seed,
  user,
  savedCount,
  onSeedChange,
  onRandomizeSeed,
  onStart,
  onOpenSaves,
  onOpenP2P,
  onSignIn,
  onDeviceSignIn,
  onLinkGoogle,
  onSignOut,
}: TitleScreenProps) {
  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-6 sm:p-10">
      {/* Measured scrim only on bottom-left corner to keep pond & canopy luminous */}
      <div
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            'linear-gradient(110deg, rgba(12, 24, 17, 0.72) 0%, rgba(12, 24, 17, 0.36) 44%, rgba(12, 24, 17, 0.08) 100%)',
        }}
      />

      {/* Quiet top-right account control */}
      <div className="relative z-10 flex items-start justify-end">
        <div className="pointer-events-auto flex items-center gap-2">
          {user ? (
            <div className="hud-plate flex items-center gap-3 rounded px-3.5 py-2 text-xs font-medium">
              <span className="max-w-[180px] truncate text-[#21261e]">
                {user.isAnonymous ? `Thiết bị #${user.uid.slice(-4).toUpperCase()}` : user.displayName || user.email}
              </span>
              {user.isAnonymous && onLinkGoogle && (
                <button
                  type="button"
                  onClick={onLinkGoogle}
                  className="inline-flex items-center gap-1 whitespace-nowrap font-semibold text-[#2d6a4f] hover:underline"
                >
                  Liên kết Google
                </button>
              )}
              <button
                type="button"
                onClick={onSignOut}
                aria-label="Đăng xuất"
                className="inline-flex items-center gap-1 whitespace-nowrap font-semibold text-[#8a3c35] hover:underline"
              >
                <LogOut className="h-3.5 w-3.5" />
                Đăng xuất
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-end gap-2">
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
                className="hud-btn inline-flex items-center gap-1.5 whitespace-nowrap rounded px-3 py-2 text-xs font-semibold"
              >
                Google
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Asymmetric left-anchored title lockup over serene negative space */}
      <div className="relative z-10 my-auto max-w-md">
        <BrandEmblem />
        <p
          className="mt-4 text-base leading-relaxed text-[#ece6d8]"
          style={{ textShadow: '0 2px 10px rgba(8, 16, 12, 0.85)' }}
        >
          Thế giới câu cá pixel vô hạn theo seed. Những hồ nước yên ả và con suối chảy khẽ nằm ẩn mình dưới tán lá đại thụ.
        </p>

        {/* Seed Picker & Start Controls */}
        <div className="pointer-events-auto mt-6 space-y-3">
          <div>
            <label
              htmlFor="world-seed-input"
              className="block text-xs font-semibold text-[#e6dec9]"
              style={{ textShadow: '0 1px 6px rgba(8,16,12,0.85)' }}
            >
              Seed thế giới
            </label>
            <div className="mt-1.5 flex gap-2">
              <input
                id="world-seed-input"
                type="text"
                maxLength={20}
                value={seed}
                onChange={(e) => onSeedChange(e.target.value)}
                placeholder="SUOI-7K4M"
                className="w-full rounded border-2 border-[#3c2f23] bg-[#f4eee1] px-3.5 py-2.5 font-mono text-sm font-semibold tracking-wider text-[#21261e] uppercase outline-none focus:border-[#4b9a72]"
              />
              <button
                type="button"
                onClick={onRandomizeSeed}
                aria-label="Tạo seed ngẫu nhiên"
                title="Seed ngẫu nhiên"
                className="hud-btn flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded"
              >
                <Shuffle className="h-4 w-4 text-[#2d6a4f]" />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              data-start="true"
              onClick={onStart}
              className="primary-btn inline-flex items-center gap-2 whitespace-nowrap rounded px-6 py-3 text-sm font-bold"
            >
              <Play className="h-4 w-4 fill-current" />
              Bắt đầu câu
            </button>
            <button
              type="button"
              onClick={onOpenSaves}
              className="hud-btn inline-flex items-center gap-2 whitespace-nowrap rounded px-4 py-3 text-xs font-semibold"
            >
              <Save className="h-3.5 w-3.5 text-[#8a5420]" />
              Ô lưu ({savedCount}/3)
            </button>
            <button
              type="button"
              onClick={onOpenP2P}
              className="hud-btn inline-flex items-center gap-2 whitespace-nowrap rounded px-4 py-3 text-xs font-semibold"
            >
              <Users className="h-3.5 w-3.5 text-[#2d6a4f]" />
              P2P
            </button>
          </div>
        </div>
      </div>

      {/* Single flat bottom control hint */}
      <div className="relative z-10 text-xs font-medium text-[#e4decb]" style={{ textShadow: '0 1px 6px rgba(8,16,12,0.9)' }}>
        WASD / Mũi tên Di chuyển · Giữ Space / Chuột Quăng cần &amp; Kéo cá · E Vẫy tay P2P · P Tạm dừng
      </div>
    </div>
  );
}
