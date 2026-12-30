import { useRef, useState } from 'react';
import { Flame, Hand, Sparkles, Zap } from 'lucide-react';
import type { FishingPhase } from '../game/types';

interface MobileControlsProps {
  visible: boolean;
  fishingPhase: FishingPhase;
  skillCooldown: number;
  onMoveVector: (dx: number, dy: number) => void;
  onActionDown: () => void;
  onActionUp: () => void;
  onCastSkill: () => void;
  onCampfire: () => void;
  onWave: () => void;
}

export function MobileControls({
  visible,
  fishingPhase,
  skillCooldown,
  onMoveVector,
  onActionDown,
  onActionUp,
  onCastSkill,
  onCampfire,
  onWave,
}: MobileControlsProps) {
  const baseRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });

  if (!visible) return null;

  const updateStick = (clientX: number, clientY: number) => {
    const el = baseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.38;
    const rawX = clientX - cx;
    const rawY = clientY - cy;
    const len = Math.hypot(rawX, rawY);
    const clamped = Math.min(maxR, len);
    const nx = len > 1 ? (rawX / len) * clamped : 0;
    const ny = len > 1 ? (rawY / len) * clamped : 0;
    setKnob({ x: nx, y: ny });
    onMoveVector(nx / maxR, ny / maxR);
  };

  const resetStick = () => {
    pointerIdRef.current = null;
    setKnob({ x: 0, y: 0 });
    onMoveVector(0, 0);
  };

  const actionLabel =
    fishingPhase === 'bite'
      ? 'GIẬT!'
      : fishingPhase === 'reeling' || fishingPhase === 'rod_clash'
      ? 'KÉO!'
      : fishingPhase === 'waiting'
      ? 'THU'
      : fishingPhase === 'caught'
      ? 'TIẾP'
      : 'QUĂNG';

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex items-end justify-between px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2">
      {/* Left Virtual Analog Joystick */}
      <div
        ref={baseRef}
        onPointerDown={(e) => {
          e.stopPropagation();
          pointerIdRef.current = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
          updateStick(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (pointerIdRef.current !== e.pointerId) return;
          e.stopPropagation();
          updateStick(e.clientX, e.clientY);
        }}
        onPointerUp={(e) => {
          if (pointerIdRef.current === e.pointerId) {
            e.stopPropagation();
            resetStick();
          }
        }}
        onPointerCancel={resetStick}
        className="pointer-events-auto relative flex h-24 w-24 touch-none items-center justify-center rounded-full border-2 border-[#f4eee1]/45 bg-[#1c2820]/35 shadow-lg backdrop-blur-[1px]"
        aria-label="Cần điều khiển di chuyển"
      >
        <div
          className="h-10 w-10 rounded-full border-2 border-[#3c2f23]/80 bg-[#f4eee1]/80 shadow-md"
          style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }}
        />
      </div>

      {/* Right Touch Action Cluster */}
      <div className="pointer-events-auto flex flex-col items-end gap-1.5">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onWave}
            aria-label="Vẫy tay"
            className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-[#3c2f23]/80 bg-[#f4eee1]/80 text-[#21261e] shadow active:scale-95"
          >
            <Hand className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onCampfire}
            aria-label="Bếp lửa nướng cá"
            className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-[#7b3a12]/80 bg-[#fde4c4]/85 text-[#9a3412] shadow active:scale-95"
          >
            <Flame className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={skillCooldown > 0}
            onClick={onCastSkill}
            aria-label="Xuất chiêu"
            className="relative flex h-10 w-10 items-center justify-center rounded-full border-2 border-[#5c3d82]/85 bg-[#e9d5ff]/85 text-[#4c1d95] shadow active:scale-95 disabled:opacity-50"
          >
            {skillCooldown > 0 ? (
              <span className="font-mono text-[11px] font-bold">{Math.ceil(skillCooldown)}</span>
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
          </button>
        </div>

        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            e.preventDefault();
            onActionDown();
          }}
          onPointerUp={(e) => {
            e.stopPropagation();
            e.preventDefault();
            onActionUp();
          }}
          onPointerCancel={onActionUp}
          className={`flex h-16 w-16 touch-none flex-col items-center justify-center rounded-full border-[3px] font-display text-[10px] font-extrabold shadow-xl active:scale-95 ${
            fishingPhase === 'bite' || fishingPhase === 'rod_clash'
              ? 'border-[#8a4d0e] bg-[#f4c057]/90 text-[#24180c]'
              : 'border-[#1d4433] bg-[#2d6a4f]/88 text-[#f4eee1]'
          }`}
        >
          <Zap className="mb-0.5 h-4 w-4" />
          {actionLabel}
        </button>
      </div>
    </div>
  );
}
