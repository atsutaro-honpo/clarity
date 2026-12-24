import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { CameraMode } from '../engine';

export interface MobileTouchControlsProps {
  onVirtualKey: (code: string, down: boolean) => void;
  onClearAll: () => void;
  cameraMode?: CameraMode;
  hasVoxelBuilder?: boolean;
  isKartGame?: boolean;
  onVoxelAction?: (action: 'break' | 'place') => void;
  bottomOffset?: number;
}

type PadDir = {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
};

const ZERO_DIR: PadDir = { up: false, down: false, left: false, right: false };

interface HoldKeyButtonProps {
  label: string;
  ariaLabel?: string;
  onDown: () => void;
  onUp: () => void;
  style?: React.CSSProperties;
  activeStyle?: React.CSSProperties;
}

const HoldKeyButton: React.FC<HoldKeyButtonProps> = ({
  label,
  ariaLabel,
  onDown,
  onUp,
  style,
  activeStyle,
}) => {
  const [pressed, setPressed] = useState(false);
  const pointerIdRef = useRef<number | null>(null);

  const release = useCallback((): void => {
    if (pointerIdRef.current === null) return;
    pointerIdRef.current = null;
    setPressed(false);
    onUp();
  }, [onUp]);

  return (
    <button
      type="button"
      aria-label={ariaLabel ?? label}
      onPointerDown={(e) => {
        e.stopPropagation();
        if (pointerIdRef.current !== null) return;
        pointerIdRef.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        setPressed(true);
        onDown();
      }}
      onPointerUp={(e) => {
        if (pointerIdRef.current !== e.pointerId) return;
        e.stopPropagation();
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
        release();
      }}
      onPointerCancel={(e) => {
        if (pointerIdRef.current !== e.pointerId) return;
        release();
      }}
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        border: '1.5px solid rgba(148, 163, 184, 0.55)',
        background: 'rgba(15, 23, 42, 0.62)',
        color: '#f8fafc',
        fontSize: 12,
        fontWeight: 700,
        backdropFilter: 'blur(4px)',
        boxShadow: '0 2px 10px rgba(0,0,0,0.3)',
        touchAction: 'none',
        userSelect: 'none',
        WebkitUserSelect: 'none',
        cursor: 'pointer',
        ...style,
        ...(pressed ? activeStyle : undefined),
      }}
    >
      {label}
    </button>
  );
};

const EXTRA_KEYS_ROW_1: ReadonlyArray<{ label: string; code: string }> = [
  { label: 'E', code: 'KeyE' },
  { label: 'Q', code: 'KeyQ' },
  { label: 'R', code: 'KeyR' },
  { label: 'C', code: 'KeyC' },
  { label: 'B', code: 'KeyB' },
  { label: 'Z', code: 'KeyZ' },
  { label: 'X', code: 'KeyX' },
  { label: 'Shift', code: 'ShiftLeft' },
];

const EXTRA_KEYS_ROW_2: ReadonlyArray<{ label: string; code: string }> = [
  { label: 'LMB', code: 'MouseLeft' },
  { label: 'RMB', code: 'MouseRight' },
  { label: '↑', code: 'ArrowUp' },
  { label: '↓', code: 'ArrowDown' },
  { label: '←', code: 'ArrowLeft' },
  { label: '→', code: 'ArrowRight' },
];

const EXTRA_KEYS_ROW_3: ReadonlyArray<{ label: string; code: string }> = [
  { label: '1', code: 'Digit1' },
  { label: '2', code: 'Digit2' },
  { label: '3', code: 'Digit3' },
  { label: '4', code: 'Digit4' },
  { label: '5', code: 'Digit5' },
  { label: '6', code: 'Digit6' },
  { label: '7', code: 'Digit7' },
  { label: '8', code: 'Digit8' },
  { label: '9', code: 'Digit9' },
];

export const MobileTouchControls: React.FC<MobileTouchControlsProps> = React.memo(
  ({
    onVirtualKey,
    onClearAll,
    cameraMode = '3d',
    hasVoxelBuilder = false,
    isKartGame = false,
    onVoxelAction,
    bottomOffset = 14,
  }) => {
    const [knob, setKnob] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
    const [dir, setDir] = useState<PadDir>(ZERO_DIR);
    const [visible, setVisible] = useState(true);
    const [showKeypad, setShowKeypad] = useState(false);
    const padRef = useRef<HTMLDivElement | null>(null);
    const activePointerRef = useRef<number | null>(null);
    const prevDirRef = useRef<PadDir>(ZERO_DIR);

    const isFpsVoxel = !isKartGame && (cameraMode === 'fps' || hasVoxelBuilder);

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
    const miniKeyStyle: React.CSSProperties = {
      minWidth: 32,
      height: 32,
      padding: '0 6px',
      borderRadius: 7,
      fontSize: 11,
      border: '1px solid rgba(148, 163, 184, 0.45)',
      background: 'rgba(15, 23, 42, 0.82)',
    };
    const miniKeyActive: React.CSSProperties = {
      borderColor: '#38bdf8',
      background: 'rgba(2, 132, 199, 0.75)',
    };

    return (
      <>
        {/* Expandable Mini Keypad */}
        {showKeypad && (
          <div
            onPointerDown={(e) => e.stopPropagation()}
            style={{
              position: 'absolute',
              left: '50%',
              transform: 'translateX(-50%)',
              bottom: `calc(${bottomOffset + 150}px + env(safe-area-inset-bottom))`,
              zIndex: 11,
              display: 'flex',
              flexDirection: 'column',
              gap: 5,
              padding: 8,
              borderRadius: 12,
              border: '1px solid rgba(56, 189, 248, 0.45)',
              background: 'rgba(15, 23, 42, 0.86)',
              backdropFilter: 'blur(8px)',
              maxWidth: 'calc(100% - 20px)',
              boxShadow: '0 8px 24px rgba(0,0,0,0.45)',
              touchAction: 'none',
            }}
            aria-label="拡張キーパッド"
          >
            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', justifyContent: 'center' }}>
              {EXTRA_KEYS_ROW_1.map((k) => (
                <HoldKeyButton
                  key={k.code}
                  label={k.label}
                  onDown={() => onVirtualKey(k.code, true)}
                  onUp={() => onVirtualKey(k.code, false)}
                  style={miniKeyStyle}
                  activeStyle={miniKeyActive}
                />
              ))}
            </div>
            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', justifyContent: 'center' }}>
              {EXTRA_KEYS_ROW_2.map((k) => (
                <HoldKeyButton
                  key={k.code}
                  label={k.label}
                  onDown={() => onVirtualKey(k.code, true)}
                  onUp={() => onVirtualKey(k.code, false)}
                  style={{ ...miniKeyStyle, minWidth: 38 }}
                  activeStyle={miniKeyActive}
                />
              ))}
            </div>
            <div style={{ display: 'flex', gap: 3, flexWrap: 'wrap', justifyContent: 'center' }}>
              {EXTRA_KEYS_ROW_3.map((k) => (
                <HoldKeyButton
                  key={k.code}
                  label={k.label}
                  onDown={() => onVirtualKey(k.code, true)}
                  onUp={() => onVirtualKey(k.code, false)}
                  style={{ ...miniKeyStyle, minWidth: 28, padding: '0 4px' }}
                  activeStyle={miniKeyActive}
                />
              ))}
            </div>
          </div>
        )}

        {/* Left Side: Kart Steering OR Virtual Stick */}
        {isKartGame ? (
          <div
            style={{
              position: 'absolute',
              left: 'max(14px, env(safe-area-inset-left))',
              bottom: baseBottom,
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              zIndex: 9,
              touchAction: 'none',
            }}
            aria-label="ハンドル操作"
          >
            <HoldKeyButton
              label="◀"
              ariaLabel="左に曲がる (A)"
              onDown={() => onVirtualKey('KeyA', true)}
              onUp={() => onVirtualKey('KeyA', false)}
              style={{
                width: 62,
                height: 62,
                borderRadius: '50%',
                fontSize: 22,
                background: 'rgba(15, 23, 42, 0.58)',
                border: '1.5px solid rgba(148, 163, 184, 0.6)',
              }}
              activeStyle={{
                borderColor: '#38bdf8',
                background: 'rgba(2, 132, 199, 0.68)',
              }}
            />
            <HoldKeyButton
              label="▶"
              ariaLabel="右に曲がる (D)"
              onDown={() => onVirtualKey('KeyD', true)}
              onUp={() => onVirtualKey('KeyD', false)}
              style={{
                width: 62,
                height: 62,
                borderRadius: '50%',
                fontSize: 22,
                background: 'rgba(15, 23, 42, 0.58)',
                border: '1.5px solid rgba(148, 163, 184, 0.6)',
              }}
              activeStyle={{
                borderColor: '#38bdf8',
                background: 'rgba(2, 132, 199, 0.68)',
              }}
            />
          </div>
        ) : (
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
            onLostPointerCapture={(e) => {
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
        )}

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
          {/* Utility Row: Keypad toggle + Hide */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <button
              type="button"
              onClick={() => setShowKeypad((prev) => !prev)}
              style={{
                height: 32,
                padding: '0 9px',
                borderRadius: 8,
                border: `1px solid ${showKeypad ? '#38bdf8' : 'rgba(148, 163, 184, 0.45)'}`,
                background: showKeypad ? 'rgba(2, 132, 199, 0.65)' : 'rgba(15, 23, 42, 0.6)',
                color: '#e2e8f0',
                fontSize: 11,
                fontWeight: 700,
                cursor: 'pointer',
                backdropFilter: 'blur(4px)',
              }}
              title="拡張キーパッドを表示/非表示"
            >
              ⌨ キー
            </button>
            <button
              type="button"
              onClick={() => {
                onClearAll();
                setShowKeypad(false);
                setVisible(false);
              }}
              style={{
                width: 32,
                height: 32,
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
          </div>

          {isKartGame ? (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <HoldKeyButton
                  label="C"
                  ariaLabel="後方視点 (C)"
                  onDown={() => onVirtualKey('KeyC', true)}
                  onUp={() => onVirtualKey('KeyC', false)}
                  style={{ width: 40, height: 40, borderRadius: '50%', fontSize: 12 }}
                  activeStyle={{ borderColor: '#38bdf8', background: 'rgba(2, 132, 199, 0.7)' }}
                />
                <HoldKeyButton
                  label="ITEM"
                  ariaLabel="アイテム (E/F)"
                  onDown={() => onVirtualKey('KeyE', true)}
                  onUp={() => onVirtualKey('KeyE', false)}
                  style={{ width: 48, height: 48, borderRadius: '50%', fontSize: 10.5 }}
                  activeStyle={{ borderColor: '#fbbf24', background: 'rgba(217, 119, 6, 0.75)' }}
                />
                <HoldKeyButton
                  label="DRIFT"
                  ariaLabel="ホップ・ドリフト (Shift)"
                  onDown={() => onVirtualKey('ShiftLeft', true)}
                  onUp={() => onVirtualKey('ShiftLeft', false)}
                  style={{ width: 52, height: 52, borderRadius: '50%', fontSize: 10.5 }}
                  activeStyle={{ borderColor: '#a78bfa', background: 'rgba(124, 58, 237, 0.72)' }}
                />
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <HoldKeyButton
                  label="BRK"
                  ariaLabel="ブレーキ・バック (S)"
                  onDown={() => onVirtualKey('KeyS', true)}
                  onUp={() => onVirtualKey('KeyS', false)}
                  style={{
                    width: 48,
                    height: 48,
                    borderRadius: '50%',
                    borderColor: 'rgba(248, 113, 113, 0.75)',
                    background: 'rgba(185, 28, 28, 0.48)',
                    fontSize: 11,
                  }}
                  activeStyle={{
                    borderColor: '#fca5a5',
                    background: 'rgba(220, 38, 38, 0.8)',
                  }}
                />
                <HoldKeyButton
                  label="GO"
                  ariaLabel="アクセル (W)"
                  onDown={() => onVirtualKey('KeyW', true)}
                  onUp={() => onVirtualKey('KeyW', false)}
                  style={{
                    width: 68,
                    height: 68,
                    borderRadius: '50%',
                    border: '2px solid rgba(52, 211, 153, 0.9)',
                    background: 'rgba(16, 185, 129, 0.5)',
                    fontSize: 16,
                    fontWeight: 800,
                  }}
                  activeStyle={{
                    borderColor: '#6ee7b7',
                    background: 'rgba(16, 185, 129, 0.85)',
                  }}
                />
              </div>
            </>
          ) : isFpsVoxel ? (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <HoldKeyButton
                  label="F"
                  ariaLabel="アクション (F)"
                  onDown={() => onVirtualKey('KeyF', true)}
                  onUp={() => onVirtualKey('KeyF', false)}
                  style={{ width: 42, height: 42, borderRadius: '50%' }}
                  activeStyle={{ borderColor: '#fbbf24', background: 'rgba(217, 119, 6, 0.72)' }}
                />
                <HoldKeyButton
                  label="⛏ 壊す"
                  ariaLabel="ブロックを壊す / 左クリック"
                  onDown={() => {
                    onVoxelAction?.('break');
                    onVirtualKey('MouseLeft', true);
                  }}
                  onUp={() => onVirtualKey('MouseLeft', false)}
                  style={{
                    height: 44,
                    padding: '0 12px',
                    borderRadius: 22,
                    borderColor: 'rgba(251, 146, 60, 0.85)',
                    background: 'rgba(194, 65, 12, 0.52)',
                    fontSize: 12,
                  }}
                  activeStyle={{
                    borderColor: '#fdba74',
                    background: 'rgba(234, 88, 12, 0.85)',
                  }}
                />
                <HoldKeyButton
                  label="🧱 置く"
                  ariaLabel="ブロックを置く / 右クリック"
                  onDown={() => {
                    onVoxelAction?.('place');
                    onVirtualKey('MouseRight', true);
                  }}
                  onUp={() => onVirtualKey('MouseRight', false)}
                  style={{
                    height: 44,
                    padding: '0 12px',
                    borderRadius: 22,
                    borderColor: 'rgba(56, 189, 248, 0.85)',
                    background: 'rgba(2, 132, 199, 0.5)',
                    fontSize: 12,
                  }}
                  activeStyle={{
                    borderColor: '#7dd3fc',
                    background: 'rgba(2, 132, 199, 0.85)',
                  }}
                />
              </div>
              <HoldKeyButton
                label="JUMP"
                ariaLabel="ジャンプ (Space)"
                onDown={() => onVirtualKey('Space', true)}
                onUp={() => onVirtualKey('Space', false)}
                style={{
                  width: 64,
                  height: 64,
                  borderRadius: '50%',
                  border: '2px solid rgba(56, 189, 248, 0.8)',
                  background: 'rgba(2, 132, 199, 0.45)',
                  fontSize: 12.5,
                  fontWeight: 800,
                }}
                activeStyle={{
                  borderColor: '#34d399',
                  background: 'rgba(16, 185, 129, 0.7)',
                }}
              />
            </>
          ) : (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <HoldKeyButton
                  label="Shift"
                  ariaLabel="ダッシュ / しゃがみ (Shift)"
                  onDown={() => onVirtualKey('ShiftLeft', true)}
                  onUp={() => onVirtualKey('ShiftLeft', false)}
                  style={{ width: 46, height: 42, borderRadius: 21, fontSize: 11 }}
                  activeStyle={{ borderColor: '#a78bfa', background: 'rgba(124, 58, 237, 0.72)' }}
                />
                <HoldKeyButton
                  label="ATK"
                  ariaLabel="攻撃 / 左クリック"
                  onDown={() => onVirtualKey('MouseLeft', true)}
                  onUp={() => onVirtualKey('MouseLeft', false)}
                  style={{
                    width: 46,
                    height: 46,
                    borderRadius: '50%',
                    borderColor: 'rgba(251, 146, 60, 0.8)',
                    background: 'rgba(194, 65, 12, 0.48)',
                    fontSize: 11,
                  }}
                  activeStyle={{ borderColor: '#fdba74', background: 'rgba(234, 88, 12, 0.82)' }}
                />
                <HoldKeyButton
                  label="F"
                  ariaLabel="アクション (F)"
                  onDown={() => onVirtualKey('KeyF', true)}
                  onUp={() => onVirtualKey('KeyF', false)}
                  style={{ width: 46, height: 46, borderRadius: '50%' }}
                  activeStyle={{ borderColor: '#fbbf24', background: 'rgba(217, 119, 6, 0.72)' }}
                />
              </div>
              <HoldKeyButton
                label="JUMP"
                ariaLabel="ジャンプ (Space)"
                onDown={() => onVirtualKey('Space', true)}
                onUp={() => onVirtualKey('Space', false)}
                style={{
                  width: 68,
                  height: 68,
                  borderRadius: '50%',
                  border: '2px solid rgba(56, 189, 248, 0.8)',
                  background: 'rgba(2, 132, 199, 0.45)',
                  fontSize: 12.5,
                  fontWeight: 800,
                }}
                activeStyle={{
                  borderColor: '#34d399',
                  background: 'rgba(16, 185, 129, 0.7)',
                }}
              />
            </>
          )}
        </div>
      </>
    );
  }
);

MobileTouchControls.displayName = 'MobileTouchControls';
