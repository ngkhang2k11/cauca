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
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between overflow-y-auto p-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-10">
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
            <div className="hud-plate flex items-center gap-2 rounded px-2.5 py-1.5 text-[11px] font-medium sm:gap-3 sm:px-3.5 sm:py-2 sm:text-xs">
              <span className="max-w-[120px] truncate text-[#21261e] sm:max-w-[180px]">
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
                <span className="hidden sm:inline">Đăng xuất</span>
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-end gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={onDeviceSignIn}
                className="primary-btn inline-flex items-center gap-1.5 whitespace-nowrap rounded px-3 py-1.5 text-[11px] font-semibold sm:px-3.5 sm:py-2 sm:text-xs"
              >
                <LogIn className="h-3.5 w-3.5" />
                Vào bằng thiết bị
              </button>
              <button
                type="button"
                onClick={onSignIn}
                className="hud-btn inline-flex items-center gap-1.5 whitespace-nowrap rounded px-2.5 py-1.5 text-[11px] font-semibold sm:px-3 sm:py-2 sm:text-xs"
              >
                Google
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Asymmetric left-anchored title lockup over serene negative space */}
      <div className="relative z-10 my-auto max-w-md py-4 sm:py-0">
        <BrandEmblem />
        <p
          className="mt-3 text-sm leading-relaxed text-[#ece6d8] sm:mt-4 sm:text-base"
          style={{ textShadow: '0 2px 10px rgba(8, 16, 12, 0.85)' }}
        >
          Thế giới câu cá pixel vô hạn theo seed. Những hồ nước yên ả và con suối chảy khẽ nằm ẩn mình dưới tán lá đại thụ.
        </p>

        {/* Seed Picker & Start Controls */}
        <div className="pointer-events-auto mt-4 space-y-2.5 sm:mt-6 sm:space-y-3">
          <div>
            <label
              htmlFor="world-seed-input"
              className="block text-xs font-semibold text-[#e6dec9]"
              style={{ textShadow: '0 1px 6px rgba(8,16,12,0.85)' }}
            >
              Seed thế giới
            </label>
            <div className="mt-1 flex gap-2 sm:mt-1.5">
              <input
                id="world-seed-input"
                type="text"
                value={seed}
                onChange={(e) => onSeedChange(e.target.value)}
                placeholder="SUOI-7K4M"
                className="w-full rounded border-2 border-[#3c2f23] bg-[#f4eee1] px-3 py-2 font-mono text-sm font-semibold tracking-wider text-[#21261e] uppercase outline-none focus:border-[#4b9a72] sm:px-3.5 sm:py-2.5"
              />
              <button
                type="button"
                onClick={onRandomizeSeed}
                aria-label="Tạo seed ngẫu nhiên"
                title="Seed ngẫu nhiên"
                className="hud-btn flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded sm:h-[44px] sm:w-[44px]"
              >
                <Shuffle className="h-4 w-4 text-[#2d6a4f]" />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-0.5 sm:gap-2.5 sm:pt-1">
            <button
              type="button"
              data-start="true"
              onClick={onStart}
              className="primary-btn inline-flex items-center gap-2 whitespace-nowrap rounded px-5 py-2.5 text-sm font-bold sm:px-6 sm:py-3"
            >
              <Play className="h-4 w-4 fill-current" />
              Bắt đầu câu
            </button>
            <button
              type="button"
              onClick={onOpenSaves}
              className="hud-btn inline-flex items-center gap-1.5 whitespace-nowrap rounded px-3 py-2.5 text-xs font-semibold sm:gap-2 sm:px-4 sm:py-3"
            >
              <Save className="h-3.5 w-3.5 text-[#8a5420]" />
              Ô lưu ({savedCount}/3)
            </button>
            <button
              type="button"
              onClick={onOpenP2P}
              className="hud-btn inline-flex items-center gap-1.5 whitespace-nowrap rounded px-3 py-2.5 text-xs font-semibold sm:gap-2 sm:px-4 sm:py-3"
            >
              <Users className="h-3.5 w-3.5 text-[#2d6a4f]" />
              P2P
            </button>
          </div>
        </div>
      </div>

      {/* Single flat bottom control hint */}
      <div className="relative z-10 hidden text-xs font-medium text-[#e4decb] sm:block" style={{ textShadow: '0 1px 6px rgba(8,16,12,0.9)' }}>
        WASD / Mũi tên Di chuyển · Giữ Space / Chuột Quăng cần &amp; Kéo cá · E Vẫy tay P2P · P Tạm dừng
      </div>
    </div>
  );
}
