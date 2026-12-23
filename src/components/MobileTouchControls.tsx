import React, { useCallback, useEffect, useRef, useState } from 'react';

export interface MobileTouchControlsProps {
  onVirtualKey: (code: string, down: boolean) => void;
  onClearAll: () => void;
  bottomOffset?: number;
}

type PadDir = {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
};

const ZERO_DIR: PadDir = { up: false, down: false, left: false, right: false };

export const MobileTouchControls: React.FC<MobileTouchControlsProps> = React.memo(
  ({ onVirtualKey, onClearAll, bottomOffset = 14 }) => {
    const [knob, setKnob] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
    const [dir, setDir] = useState<PadDir>(ZERO_DIR);
    const [jumpDown, setJumpDown] = useState(false);
    const [actionDown, setActionDown] = useState(false);
    const [visible, setVisible] = useState(true);
    const padRef = useRef<HTMLDivElement | null>(null);
    const activePointerRef = useRef<number | null>(null);
    const prevDirRef = useRef<PadDir>(ZERO_DIR);

    const applyDir = useCallback(
      (next: PadDir): void => {
        const prev = prevDirRef.current;
        if (prev.up !== next.up) onVirtualKey('KeyW', next.up);
        if (prev.down !== next.down) onVirtualKey('KeyS', next.down);
        if (prev.left !== next.left) onVirtualKey('KeyA', next.left);
        if (prev.right !== next.right) onVirtualKey('KeyD', next.right);
        prevDirRef.current = next;
        setDir(next);
      },
      [onVirtualKey]
    );

    const updateStickFromPoint = useCallback(
      (clientX: number, clientY: number): void => {
        const el = padRef.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const maxR = rect.width * 0.36;
        let dx = clientX - cx;
        let dy = clientY - cy;
        const dist = Math.hypot(dx, dy);
        if (dist > maxR && dist > 0) {
          dx = (dx / dist) * maxR;
          dy = (dy / dist) * maxR;
        }
        setKnob({ x: dx, y: dy });

        const nx = maxR > 0 ? dx / maxR : 0;
        const ny = maxR > 0 ? dy / maxR : 0;
        const threshold = 0.28;
        applyDir({
          left: nx < -threshold,
          right: nx > threshold,
          up: ny < -threshold,
          down: ny > threshold,
        });
      },
      [applyDir]
    );

    const releaseStick = useCallback((): void => {
      activePointerRef.current = null;
      setKnob({ x: 0, y: 0 });
      applyDir(ZERO_DIR);
    }, [applyDir]);

    useEffect(() => {
      return () => {
        onClearAll();
      };
    }, [onClearAll]);

    if (!visible) {
      return (
        <button
          type="button"
          onClick={() => setVisible(true)}
          style={{
            position: 'absolute',
            right: 'max(12px, env(safe-area-inset-right))',
            bottom: `calc(${bottomOffset}px + env(safe-area-inset-bottom))`,
            zIndex: 9,
            minHeight: 40,
            padding: '0 12px',
            borderRadius: 10,
            border: '1px solid rgba(56, 189, 248, 0.55)',
            background: 'rgba(15, 23, 42, 0.78)',
            color: '#e0f2fe',
            fontSize: 12,
            fontWeight: 700,
            cursor: 'pointer',
            backdropFilter: 'blur(6px)',
            touchAction: 'none',
          }}
        >
          操作パッド
        </button>
      );
    }

    const baseBottom = `calc(${bottomOffset}px + env(safe-area-inset-bottom))`;

    return (
      <>
        {/* Left Virtual Stick */}
        <div
          ref={padRef}
          onPointerDown={(e) => {
            e.stopPropagation();
            if (activePointerRef.current !== null) return;
            activePointerRef.current = e.pointerId;
            e.currentTarget.setPointerCapture(e.pointerId);
            updateStickFromPoint(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            if (activePointerRef.current !== e.pointerId) return;
            e.stopPropagation();
            updateStickFromPoint(e.clientX, e.clientY);
          }}
          onPointerUp={(e) => {
            if (activePointerRef.current !== e.pointerId) return;
            e.stopPropagation();
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId);
            }
            releaseStick();
          }}
          onPointerCancel={(e) => {
            if (activePointerRef.current !== e.pointerId) return;
            releaseStick();
          }}
          style={{
            position: 'absolute',
            left: 'max(14px, env(safe-area-inset-left))',
            bottom: baseBottom,
            width: 112,
            height: 112,
            borderRadius: '50%',
            background: 'rgba(15, 23, 42, 0.42)',
            border: '1.5px solid rgba(148, 163, 184, 0.45)',
            backdropFilter: 'blur(4px)',
            zIndex: 9,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            touchAction: 'none',
            userSelect: 'none',
            WebkitUserSelect: 'none',
          }}
          aria-label="移動パッド"
        >
          <span
            style={{
              position: 'absolute',
              top: 6,
              fontSize: 12,
              color: dir.up ? '#38bdf8' : 'rgba(226,232,240,0.45)',
              pointerEvents: 'none',
            }}
          >
            ▲
          </span>
          <span
            style={{
              position: 'absolute',
              bottom: 6,
              fontSize: 12,
              color: dir.down ? '#38bdf8' : 'rgba(226,232,240,0.45)',
              pointerEvents: 'none',
            }}
          >
            ▼
          </span>
          <span
            style={{
              position: 'absolute',
              left: 8,
              fontSize: 12,
              color: dir.left ? '#38bdf8' : 'rgba(226,232,240,0.45)',
              pointerEvents: 'none',
            }}
          >
            ◀
          </span>
          <span
            style={{
              position: 'absolute',
              right: 8,
              fontSize: 12,
              color: dir.right ? '#38bdf8' : 'rgba(226,232,240,0.45)',
              pointerEvents: 'none',
            }}
          >
            ▶
          </span>
          <div
            style={{
              width: 44,
              height: 44,
              borderRadius: '50%',
              background: 'rgba(56, 189, 248, 0.36)',
              border: '1.5px solid rgba(125, 211, 252, 0.85)',
              transform: `translate3d(${knob.x}px, ${knob.y}px, 0)`,
              pointerEvents: 'none',
              boxShadow: '0 2px 10px rgba(0,0,0,0.35)',
            }}
          />
        </div>

        {/* Right Action Buttons */}
        <div
          style={{
            position: 'absolute',
            right: 'max(14px, env(safe-area-inset-right))',
            bottom: baseBottom,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'flex-end',
            gap: 8,
            zIndex: 9,
            touchAction: 'none',
            userSelect: 'none',
            WebkitUserSelect: 'none',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              type="button"
              onClick={() => {
                onClearAll();
                setVisible(false);
              }}
              style={{
                width: 34,
                height: 34,
                borderRadius: 8,
                border: '1px solid rgba(148, 163, 184, 0.4)',
                background: 'rgba(15, 23, 42, 0.55)',
                color: '#cbd5e1',
                fontSize: 12,
                fontWeight: 700,
                cursor: 'pointer',
                backdropFilter: 'blur(4px)',
              }}
              title="タッチ操作パッドを隠す"
            >
              ✕
            </button>
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                e.currentTarget.setPointerCapture(e.pointerId);
                setActionDown(true);
                onVirtualKey('KeyF', true);
              }}
              onPointerUp={(e) => {
                e.stopPropagation();
                setActionDown(false);
                onVirtualKey('KeyF', false);
              }}
              onPointerCancel={() => {
                setActionDown(false);
                onVirtualKey('KeyF', false);
              }}
              style={{
                width: 48,
                height: 48,
                borderRadius: '50%',
                border: `1.5px solid ${actionDown ? '#fbbf24' : 'rgba(148, 163, 184, 0.55)'}`,
                background: actionDown ? 'rgba(217, 119, 6, 0.72)' : 'rgba(15, 23, 42, 0.56)',
                color: '#f8fafc',
                fontSize: 12,
                fontWeight: 700,
                backdropFilter: 'blur(4px)',
                touchAction: 'none',
              }}
              aria-label="アクション (F)"
            >
              F
            </button>
          </div>
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              e.currentTarget.setPointerCapture(e.pointerId);
              setJumpDown(true);
              onVirtualKey('Space', true);
            }}
            onPointerUp={(e) => {
              e.stopPropagation();
              setJumpDown(false);
              onVirtualKey('Space', false);
            }}
            onPointerCancel={() => {
              setJumpDown(false);
              onVirtualKey('Space', false);
            }}
            style={{
              width: 68,
              height: 68,
              borderRadius: '50%',
              border: `2px solid ${jumpDown ? '#34d399' : 'rgba(56, 189, 248, 0.8)'}`,
              background: jumpDown ? 'rgba(16, 185, 129, 0.65)' : 'rgba(2, 132, 199, 0.45)',
              color: '#f8fafc',
              fontSize: 12.5,
              fontWeight: 800,
              letterSpacing: 0.4,
              backdropFilter: 'blur(4px)',
              boxShadow: '0 4px 14px rgba(0,0,0,0.35)',
              touchAction: 'none',
            }}
            aria-label="ジャンプ (Space)"
          >
            JUMP
          </button>
        </div>
      </>
    );
  }
);

MobileTouchControls.displayName = 'MobileTouchControls';
