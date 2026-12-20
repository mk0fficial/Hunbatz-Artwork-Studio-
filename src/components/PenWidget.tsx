import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  GripHorizontal,
  GripVertical,
  ChevronDown,
  ChevronUp,
  Settings2,
  Compass,
} from 'lucide-react';
import { BrushTipGizmo } from './BrushTipGizmo';

interface PenWidgetProps {
  angle: number; // 0 to 360 degrees
  roundness: number; // 0.05..1.0 or 5..100
  penTiltControl?: boolean;
  onChange: (angle: number, roundness: number, penTiltControl?: boolean) => void;
  onOpenBrushStudio: () => void;
  deviceMode?: string;
  isZenMode?: boolean;
}

const STORAGE_KEY_POS = 'hunbatz_pen_widget_pos';
const STORAGE_KEY_COLLAPSED = 'hunbatz_pen_widget_collapsed';

export const PenWidget: React.FC<PenWidgetProps> = ({
  angle = 0,
  roundness = 1,
  penTiltControl = false,
  onChange,
  onOpenBrushStudio,
  deviceMode = 'auto',
  isZenMode = false,
}) => {
  const isPhone = deviceMode === 'phone' || (typeof window !== 'undefined' && window.innerWidth < 640);

  // Initialize collapsed state: default collapsed on mobile, expanded on desktop
  const [isCollapsed, setIsCollapsed] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_COLLAPSED);
      if (saved !== null) return saved === 'true';
    } catch {}
    return isPhone;
  });

  // Position state (null = use CSS default initial position)
  const [pos, setPos] = useState<{ x: number; y: number } | null>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_POS);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (typeof parsed.x === 'number' && typeof parsed.y === 'number') {
          return parsed;
        }
      }
    } catch {}
    return null;
  });

  const widgetRef = useRef<HTMLDivElement | null>(null);
  const dragStartRef = useRef<{
    startX: number;
    startY: number;
    initX: number;
    initY: number;
  } | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  // Normalize roundness to percent integer for display
  const normRoundnessPct = Math.round(
    roundness > 1.05 ? roundness : (Number(roundness) || 1) * 100
  );
  const cleanAngleDeg = Math.round(((Number(angle) || 0) % 360 + 360) % 360);

  // Toggle collapsed state and save preference
  const toggleCollapsed = () => {
    setIsCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(STORAGE_KEY_COLLAPSED, String(next));
      } catch {}
      return next;
    });
  };

  // Clamp position to viewport bounds
  const clampPosition = useCallback((x: number, y: number) => {
    if (typeof window === 'undefined') return { x, y };
    const w = window.innerWidth;
    const h = window.innerHeight;
    const widgetW = widgetRef.current?.offsetWidth || (isCollapsed ? 180 : 160);
    const widgetH = widgetRef.current?.offsetHeight || (isCollapsed ? 42 : 210);

    // Margins: 8px left/right, 48px top (below header), 12px bottom
    const minX = 8;
    const maxX = Math.max(minX, w - widgetW - 8);
    const minY = 56;
    const maxY = Math.max(minY, h - widgetH - 12);

    return {
      x: Math.max(minX, Math.min(maxX, x)),
      y: Math.max(minY, Math.min(maxY, y)),
    };
  }, [isCollapsed]);

  // Window resize listener to keep widget on-screen
  useEffect(() => {
    const handleResize = () => {
      if (pos) {
        const clamped = clampPosition(pos.x, pos.y);
        if (clamped.x !== pos.x || clamped.y !== pos.y) {
          setPos(clamped);
        }
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [pos, clampPosition]);

  // Pointer drag handling for widget repositioning
  const handlePointerDown = (e: React.PointerEvent) => {
    e.stopPropagation();
    const el = widgetRef.current;
    if (!el) return;

    // Use current bounding rect if pos is null
    const rect = el.getBoundingClientRect();
    const curX = pos ? pos.x : rect.left;
    const curY = pos ? pos.y : rect.top;

    dragStartRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      initX: curX,
      initY: curY,
    };
    setIsDragging(true);

    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {}
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragStartRef.current) return;
    e.stopPropagation();

    const dx = e.clientX - dragStartRef.current.startX;
    const dy = e.clientY - dragStartRef.current.startY;
    const nextX = dragStartRef.current.initX + dx;
    const nextY = dragStartRef.current.initY + dy;

    const clamped = clampPosition(nextX, nextY);
    setPos(clamped);
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (!dragStartRef.current) return;
    e.stopPropagation();
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {}
    dragStartRef.current = null;
    setIsDragging(false);

    // Save final position
    if (pos) {
      try {
        localStorage.setItem(STORAGE_KEY_POS, JSON.stringify(pos));
      } catch {}
    }
  };

  if (isZenMode) return null;

  return (
    <div
      ref={widgetRef}
      style={
        pos
          ? {
              left: `${pos.x}px`,
              top: `${pos.y}px`,
              bottom: 'auto',
              right: 'auto',
            }
          : undefined
      }
      className={`fixed z-40 select-none backdrop-blur-md mayan-panel border-2 border-[#b89058] shadow-[0_12px_36px_rgba(0,0,0,0.85)] transition-shadow ${
        pos ? '' : 'bottom-4 right-4'
      } ${isDragging ? 'ring-2 ring-[#5fd3ad] cursor-grabbing' : ''}`}
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {/* =========================================================================
          COLLAPSED PILL MODE (Compact Mayan Stylus Badge)
          ========================================================================= */}
      {isCollapsed ? (
        <div className="flex items-center gap-1.5 px-2 py-1 text-xs">
          {/* Drag Handle */}
          <div
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            title="Drag to reposition Pen Widget"
            className="cursor-grab active:cursor-grabbing p-1 text-[#9e9484] hover:text-[#e6c699] transition-colors"
          >
            <GripVertical size={13} />
          </div>

          {/* Mini Rotating Tip SVG Badge */}
          <button
            onClick={toggleCollapsed}
            title="Click to expand Pen & Tip dial"
            className="flex items-center gap-1.5 px-1.5 py-0.5 rounded-lg hover:bg-white/10 transition-colors cursor-pointer group"
          >
            <div className="w-5 h-5 rounded-full bg-[#0c100f] border border-[#2c3532] flex items-center justify-center relative overflow-hidden shrink-0 group-hover:border-[#5fd3ad]">
              <svg width="18" height="18" viewBox="0 0 18 18" className="overflow-visible">
                <g transform={`rotate(${cleanAngleDeg}, 9, 9)`}>
                  <ellipse
                    cx="9"
                    cy="9"
                    rx="6"
                    ry={Math.max(1.5, 6 * (normRoundnessPct / 100))}
                    fill="rgba(95, 211, 173, 0.3)"
                    stroke="#5fd3ad"
                    strokeWidth="1.2"
                  />
                  <line x1="9" y1="9" x2="15" y2="9" stroke="#e6c699" strokeWidth="1.2" />
                </g>
              </svg>
            </div>

            <div className="flex items-center gap-1 font-mono text-[11px] text-[#e6c699] font-bold">
              <span>{cleanAngleDeg}°</span>
              <span className="text-[#8e8574]">·</span>
              <span className="text-[#5fd3ad]">{normRoundnessPct}%</span>
            </div>
          </button>

          {/* Quick Studio Trigger */}
          <button
            onClick={onOpenBrushStudio}
            title="Open Brush Studio"
            className="p-1 rounded-md text-[#5fd3ad] hover:text-white hover:bg-white/10 transition cursor-pointer"
          >
            <Settings2 size={13} />
          </button>

          {/* Expand Chevron */}
          <button
            onClick={toggleCollapsed}
            title="Expand Pen & Tip controls"
            className="p-1 rounded-md text-[#b89058] hover:text-[#fff6e5] hover:bg-white/10 transition cursor-pointer"
          >
            <ChevronUp size={14} />
          </button>
        </div>
      ) : (
        /* =========================================================================
           EXPANDED DIAL MODE (Full Angle & Roundness Dial)
           ========================================================================= */
        <div className="p-2.5 flex flex-col items-center gap-2 animate-in slide-in-from-bottom-2 duration-150">
          {/* Header Bar: Drag Handle, Title, Studio, Collapse Chevron */}
          <div
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className="flex items-center justify-between w-full px-1 gap-2 cursor-grab active:cursor-grabbing pb-1 border-b border-[#2c3532]/60"
            title="Drag header to move Pen Widget"
          >
            <div className="flex items-center gap-1.5">
              <GripHorizontal size={12} className="text-[#9e9484]" />
              <span className="text-[10px] font-mayan font-bold uppercase tracking-wider text-[#b89058]">
                Tip & Pen
              </span>
            </div>

            <div className="flex items-center gap-1" onPointerDown={(e) => e.stopPropagation()}>
              <button
                onClick={onOpenBrushStudio}
                className="text-[10px] font-semibold text-[#5fd3ad] hover:text-white flex items-center gap-1 cursor-pointer bg-white/5 hover:bg-white/10 px-1.5 py-0.5 rounded transition"
                title="Open Brush Studio"
              >
                <Settings2 size={11} />
                <span>Studio</span>
              </button>

              <button
                onClick={toggleCollapsed}
                title="Collapse to compact pill"
                className="w-5 h-5 rounded flex items-center justify-center text-[#9e9484] hover:text-[#e6c699] hover:bg-white/10 transition cursor-pointer"
              >
                <ChevronDown size={14} />
              </button>
            </div>
          </div>

          {/* Gizmo Dial */}
          <BrushTipGizmo
            angle={angle}
            roundness={roundness}
            penTiltControl={penTiltControl}
            onChange={onChange}
            size={isPhone ? 88 : 94}
            showNumericInputs={true}
            showTiltButton={true}
          />
        </div>
      )}
    </div>
  );
};
