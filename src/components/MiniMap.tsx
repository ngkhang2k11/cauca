import { useEffect, useRef, useState } from 'react';
import { Bookmark, MapPin, Minimize2, Maximize2, Trash2 } from 'lucide-react';
import type { HudSnapshot, SeedBookmark } from '../game/types';

interface MiniMapProps {
  hud: HudSnapshot;
  bookmarks: SeedBookmark[];
  onPinCurrent: (label: string) => void;
  onDeleteBookmark: (id: string) => void;
  sampleTerrain?: (wx: number, wy: number) => 'land' | 'water' | 'rad' | 'cave' | 'hidden';
}

export function MiniMap({
  hud,
  bookmarks,
  onPinCurrent,
  onDeleteBookmark,
  sampleTerrain,
}: MiniMapProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [expanded, setExpanded] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 640 : true
  );
  const [showList, setShowList] = useState(false);
  const [pinLabel, setPinLabel] = useState('');

  useEffect(() => {
    if (!expanded) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = 128;
    const radius = 26;
    const step = 2; // sample every 2 tiles -> crisp & super fast
    const cellPx = (size / (radius * 2)) * step;

    ctx.fillStyle = '#1b2820';
    ctx.fillRect(0, 0, size, size);

    if (sampleTerrain) {
      for (let dy = -radius; dy < radius; dy += step) {
        for (let dx = -radius; dx < radius; dx += step) {
          const kind = sampleTerrain(hud.playerX + dx, hud.playerY + dy);
          if (kind === 'water') ctx.fillStyle = '#3b8ea5';
          else if (kind === 'rad') ctx.fillStyle = '#7bd343';
          else if (kind === 'hidden') ctx.fillStyle = '#1e5b40';
          else if (kind === 'cave') ctx.fillStyle = '#4c4f69';
          else ctx.fillStyle = '#6c925b';
          const px = ((dx + radius) / (radius * 2)) * size;
          const py = ((dy + radius) / (radius * 2)) * size;
          ctx.fillRect(Math.floor(px), Math.floor(py), Math.ceil(cellPx), Math.ceil(cellPx));
        }
      }
    }

    const toMap = (wx: number, wy: number): [number, number] => [
      size / 2 + ((wx - hud.playerX) / (radius * 2)) * size,
      size / 2 + ((wy - hud.playerY) / (radius * 2)) * size,
    ];

    // Bookmarks on same layer
    for (const bm of bookmarks) {
      if (bm.layer !== hud.worldLayer) continue;
      const [bx, by] = toMap(bm.x, bm.y);
      const clampedX = Math.max(5, Math.min(size - 5, bx));
      const clampedY = Math.max(5, Math.min(size - 5, by));
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(clampedX - 3, clampedY - 3, 6, 6);
      ctx.strokeStyle = '#21180a';
      ctx.lineWidth = 1;
      ctx.strokeRect(clampedX - 3, clampedY - 3, 6, 6);
    }

    // AI Masters on same layer
    for (const m of hud.aiMastersSummary) {
      if (m.layer !== hud.worldLayer) continue;
      const [mx, my] = toMap(m.x, m.y);
      if (mx < 2 || mx > size - 2 || my < 2 || my > size - 2) continue;
      ctx.fillStyle = m.clashing ? '#facc15' : m.color;
      ctx.beginPath();
      ctx.arc(mx, my, m.clashing ? 4 : 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#18241d';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Campfire
    if (hud.campfire && hud.campfire.layer === hud.worldLayer) {
      const [fx, fy] = toMap(hud.campfire.x, hud.campfire.y);
      ctx.fillStyle = '#fb923c';
      ctx.beginPath();
      ctx.arc(fx, fy, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // P2P Friend marker
    if (hud.nearPeer && hud.nearPeer.sameLayer) {
      const [px, py] = toMap(hud.nearPeer.x, hud.nearPeer.y);
      const clampedX = Math.max(5, Math.min(size - 5, px));
      const clampedY = Math.max(5, Math.min(size - 5, py));
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(clampedX, clampedY, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // Local Player center dot
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#c0392b';
    ctx.lineWidth = 2;
    ctx.stroke();
  }, [expanded, hud.playerX, hud.playerY, hud.worldLayer, hud.aiMastersSummary, hud.nearPeer, hud.campfire, bookmarks, sampleTerrain]);

  const handlePin = () => {
    const label = pinLabel.trim() || `${hud.biomeLabel} (${Math.round(hud.playerX)}, ${Math.round(hud.playerY)})`;
    onPinCurrent(label);
    setPinLabel('');
  };

  return (
    <div className="pointer-events-auto flex flex-col items-end gap-1.5">
      {!expanded ? (
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            setExpanded(true);
          }}
          className="hud-btn flex items-center gap-1.5 rounded px-2.5 py-1 text-[11px] font-bold"
        >
          <MapPin className="h-3.5 w-3.5 text-[#2d6a4f]" />
          <span>Bản đồ</span>
          <Maximize2 className="h-3 w-3 opacity-60" />
        </button>
      ) : (
        <div className="hud-plate overflow-hidden rounded-md p-1.5">
          <div className="mb-1 flex items-center justify-between gap-2 px-0.5 text-[10px] font-bold text-[#21261e]">
            <span className="font-mono tabular-nums">
              {Math.round(hud.playerX)}, {Math.round(hud.playerY)}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                tabIndex={-1}
                title="Ghim & xem toạ độ đã lưu"
                onClick={(e) => {
                  e.currentTarget.blur();
                  setShowList((v) => !v);
                }}
                className="rounded bg-[#e6dccb] p-0.5 hover:bg-[#d8cbb5]"
              >
                <Bookmark className="h-3 w-3 text-[#9e6514]" />
              </button>
              <button
                type="button"
                tabIndex={-1}
                title="Thu gọn mini-map"
                onClick={(e) => {
                  e.currentTarget.blur();
                  setExpanded(false);
                }}
                className="rounded bg-[#e6dccb] p-0.5 hover:bg-[#d8cbb5]"
              >
                <Minimize2 className="h-3 w-3 text-[#3d3429]" />
              </button>
            </div>
          </div>

          <canvas
            ref={canvasRef}
            width={128}
            height={128}
            className="pixel-canvas block h-24 w-24 rounded border border-[#3c2f23] sm:h-32 sm:w-32"
          />

          <div className="mt-1 flex items-center justify-between px-0.5 text-[9px] text-[#5c4f3d]">
            <span>● Bạn · ● Bạn P2P</span>
            <span>■ Ghim ({bookmarks.length})</span>
          </div>

          {showList && (
            <div className="mt-1.5 w-32 border-t border-[#d8cbb5] pt-1.5">
              <div className="flex gap-1">
                <input
                  type="text"
                  value={pinLabel}
                  onChange={(e) => setPinLabel(e.target.value)}
                  placeholder="Tên điểm..."
                  maxLength={24}
                  className="min-w-0 flex-1 rounded border border-[#9e917c] bg-[#f8f5ec] px-1.5 py-0.5 text-[10px] text-[#21261e] outline-none"
                />
                <button
                  type="button"
                  onClick={handlePin}
                  className="amber-btn shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold"
                >
                  Ghim
                </button>
              </div>
              {bookmarks.length > 0 && (
                <div className="mt-1.5 max-h-28 space-y-1 overflow-y-auto">
                  {bookmarks.map((bm) => {
                    const dist = Math.round(Math.hypot(bm.x - hud.playerX, bm.y - hud.playerY));
                    return (
                      <div
                        key={bm.id}
                        className="flex items-center justify-between gap-1 rounded bg-[#ebe3d2] px-1.5 py-1 text-[9px]"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-bold text-[#21261e]">{bm.label}</div>
                          <div className="font-mono text-[#5c4f3d] tabular-nums">
                            {Math.round(bm.x)},{Math.round(bm.y)} · {dist}m
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onDeleteBookmark(bm.id)}
                          aria-label="Xoá ghim"
                          className="shrink-0 text-[#a33b2e] hover:opacity-75"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
