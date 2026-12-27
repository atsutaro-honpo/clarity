import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { CameraMode } from '../engine';

export interface MobileTouchControlsProps {
  onVirtualKey: (code: string, down: boolean) => void;
  onVirtualAxis?: (name: string, value: number) => void;
  onClearAll: () => void;
  cameraMode?: CameraMode;
  hasVoxelBuilder?: boolean;
  isKartGame?: boolean;
  isRoyaleGame?: boolean;
  isOdysseyGame?: boolean;
  royaleBuildMode?: string;
  royaleWeaponSlot?: number;
  onToggleShoulderView?: () => void;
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
  const onUpRef = useRef(onUp);
  onUpRef.current = onUp;

  const release = useCallback((): void => {
    if (pointerIdRef.current === null) return;
    pointerIdRef.current = null;
    setPressed(false);
    onUpRef.current();
  }, []);

  useEffect(() => {
    const handleVisibility = (): void => {
      if (document.hidden) release();
    };
    window.addEventListener('blur', release);
    document.addEventListener('visibilitychange', handleVisibility);
    document.addEventListener('pointerlockchange', release);
    return () => {
      window.removeEventListener('blur', release);
      document.removeEventListener('visibilitychange', handleVisibility);
      document.removeEventListener('pointerlockchange', release);
      release();
    };
  }, [release]);

  return (
    <button
      type="button"
      aria-label={ariaLabel ?? label}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        e.preventDefault();
        e.stopPropagation();
        if (pointerIdRef.current !== null) return;
        pointerIdRef.current = e.pointerId;
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // Pointer capture may fail on synthetic or interrupted touch pointers.
        }
        setPressed(true);
        onDown();
      }}
      onPointerUp={(e) => {
        if (pointerIdRef.current !== e.pointerId) return;
        e.stopPropagation();
        try {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
        } catch {
          // Ignore release failures when capture was already lost.
        }
        release();
      }}
      onPointerCancel={(e) => {
        if (pointerIdRef.current !== e.pointerId) return;
        release();
      }}
      onLostPointerCapture={(e) => {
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
        WebkitTouchCallout: 'none',
        WebkitTapHighlightColor: 'transparent',
        cursor: 'pointer',
        ...style,
        ...(pressed ? activeStyle : undefined),
      }}
    >
      {label}
    </button>
  );
};

interface KartSteeringHandleProps {
  onSteer: (value: number) => void;
  bottomStyle: string;
}

const KartSteeringHandle: React.FC<KartSteeringHandleProps> = ({ onSteer, bottomStyle }) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const onSteerRef = useRef(onSteer);
  onSteerRef.current = onSteer;
  const [state, setState] = useState<{ steer: number; offsetX: number; active: boolean }>({
    steer: 0,
    offsetX: 0,
    active: false,
  });

  const updateFromClientX = useCallback((clientX: number): void => {
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const centerX = rect.left + rect.width * 0.5;
    const maxTravel = Math.max(1, rect.width * 0.5 - 29);
    const raw = Math.max(-1, Math.min(1, (clientX - centerX) / maxTravel));
    const deadzone = 0.07;
    const absRaw = Math.abs(raw);
    const steer =
      absRaw <= deadzone ? 0 : Math.sign(raw) * ((absRaw - deadzone) / (1 - deadzone));
    setState({ steer, offsetX: steer * maxTravel, active: true });
    onSteerRef.current(steer);
  }, []);

  const release = useCallback((): void => {
    if (pointerIdRef.current === null && !state.active) return;
    pointerIdRef.current = null;
    setState({ steer: 0, offsetX: 0, active: false });
    onSteerRef.current(0);
  }, [state.active]);

  const releaseRef = useRef(release);
  releaseRef.current = release;

  useEffect(() => {
    const forceRelease = (): void => {
      if (pointerIdRef.current === null) return;
      pointerIdRef.current = null;
      setState({ steer: 0, offsetX: 0, active: false });
      onSteerRef.current(0);
    };
    const handleVisibility = (): void => {
      if (document.hidden) forceRelease();
    };
    window.addEventListener('blur', forceRelease);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('blur', forceRelease);
      document.removeEventListener('visibilitychange', handleVisibility);
      pointerIdRef.current = null;
      onSteerRef.current(0);
    };
  }, []);

  const fillWidth = Math.abs(state.offsetX);

  return (
    <div
      ref={trackRef}
      role="slider"
      aria-label="ハンドル操作"
      aria-valuemin={-1}
      aria-valuemax={1}
      aria-valuenow={Number(state.steer.toFixed(2))}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        e.preventDefault();
        e.stopPropagation();
        if (pointerIdRef.current !== null) return;
        pointerIdRef.current = e.pointerId;
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // Pointer capture may fail on synthetic or interrupted touch pointers.
        }
        updateFromClientX(e.clientX);
      }}
      onPointerMove={(e) => {
        if (pointerIdRef.current !== e.pointerId) return;
        e.preventDefault();
        e.stopPropagation();
        updateFromClientX(e.clientX);
      }}
      onPointerUp={(e) => {
        if (pointerIdRef.current !== e.pointerId) return;
        e.stopPropagation();
        try {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
        } catch {
          // Ignore release failures when capture was already lost.
        }
        releaseRef.current();
      }}
      onPointerCancel={(e) => {
        if (pointerIdRef.current !== e.pointerId) return;
        releaseRef.current();
      }}
      onLostPointerCapture={(e) => {
        if (pointerIdRef.current !== e.pointerId) return;
        releaseRef.current();
      }}
      style={{
        position: 'absolute',
        left: 'max(14px, env(safe-area-inset-left))',
        bottom: bottomStyle,
        width: 'clamp(176px, 34vw, 232px)',
        height: 76,
        borderRadius: 38,
        background: 'rgba(15, 23, 42, 0.56)',
        border: `1.5px solid ${state.active ? 'rgba(56, 189, 248, 0.85)' : 'rgba(148, 163, 184, 0.55)'}`,
        backdropFilter: 'blur(6px)',
        boxShadow: '0 4px 18px rgba(0,0,0,0.35)',
        zIndex: 9,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        touchAction: 'none',
        userSelect: 'none',
        WebkitUserSelect: 'none',
        WebkitTouchCallout: 'none',
        WebkitTapHighlightColor: 'transparent',
        cursor: 'grab',
      }}
    >
      {/* Active steer fill bar */}
      {fillWidth > 1 && (
        <div
          style={{
            position: 'absolute',
            top: 24,
            bottom: 24,
            ...(state.offsetX >= 0
              ? { left: '50%', width: fillWidth, borderRadius: '0 14px 14px 0' }
              : { right: '50%', width: fillWidth, borderRadius: '14px 0 0 14px' }),
            background: 'rgba(56, 189, 248, 0.34)',
            pointerEvents: 'none',
          }}
        />
      )}
      {/* Center tick */}
      <div
        style={{
          position: 'absolute',
          left: '50%',
          transform: 'translateX(-50%)',
          width: 2,
          height: 22,
          borderRadius: 1,
          background: 'rgba(226, 232, 240, 0.45)',
          pointerEvents: 'none',
        }}
      />
      <span
        style={{
          position: 'absolute',
          left: 14,
          fontSize: 18,
          fontWeight: 800,
          color: state.steer < -0.05 ? '#38bdf8' : 'rgba(226, 232, 240, 0.5)',
          pointerEvents: 'none',
        }}
      >
        ◀
      </span>
      <span
        style={{
          position: 'absolute',
          right: 14,
          fontSize: 18,
          fontWeight: 800,
          color: state.steer > 0.05 ? '#38bdf8' : 'rgba(226, 232, 240, 0.5)',
          pointerEvents: 'none',
        }}
      >
        ▶
      </span>
      {/* Sliding rotating steering wheel knob */}
      <div
        style={{
          width: 58,
          height: 58,
          borderRadius: '50%',
          background: state.active ? 'rgba(2, 132, 199, 0.72)' : 'rgba(56, 189, 248, 0.32)',
          border: `2px solid ${state.active ? '#bae6fd' : 'rgba(125, 211, 252, 0.85)'}`,
          boxShadow: '0 3px 12px rgba(0,0,0,0.4)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          transform: `translate3d(${state.offsetX}px, 0, 0) rotate(${state.steer * 50}deg)`,
          pointerEvents: 'none',
        }}
      >
        <svg
          width="34"
          height="34"
          viewBox="0 0 36 36"
          fill="none"
          aria-hidden="true"
        >
          <circle cx="18" cy="18" r="13" stroke="#f8fafc" strokeWidth="3.2" />
          <line x1="6" y1="16.5" x2="30" y2="16.5" stroke="#f8fafc" strokeWidth="2.8" strokeLinecap="round" />
          <line x1="18" y1="18" x2="18" y2="30.5" stroke="#f8fafc" strokeWidth="2.8" strokeLinecap="round" />
          <circle cx="18" cy="18" r="3.4" fill="#38bdf8" stroke="#f8fafc" strokeWidth="1.5" />
        </svg>
      </div>
    </div>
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
    onVirtualAxis,
    onClearAll,
    cameraMode = '3d',
    hasVoxelBuilder = false,
    isKartGame = false,
    isRoyaleGame = false,
    isOdysseyGame = false,
    royaleBuildMode = 'combat',
    royaleWeaponSlot = 1,
    onToggleShoulderView,
    onVoxelAction,
    bottomOffset = 14,
  }) => {
    const [knob, setKnob] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
    const [dir, setDir] = useState<PadDir>(ZERO_DIR);
    const [visible, setVisible] = useState(true);
    const [showKeypad, setShowKeypad] = useState(false);
    const [autoAccel, setAutoAccel] = useState(true);
    const padRef = useRef<HTMLDivElement | null>(null);
    const activePointerRef = useRef<number | null>(null);
    const prevDirRef = useRef<PadDir>(ZERO_DIR);
    const prevFallbackSteerRef = useRef<-1 | 0 | 1>(0);

    const isRoyaleLayout = !isKartGame && isRoyaleGame;
    const isOdysseyLayout = !isKartGame && !isRoyaleLayout && isOdysseyGame;
    const isRoyaleBuilding =
      royaleBuildMode === 'wall' || royaleBuildMode === 'floor' || royaleBuildMode === 'ramp';
    const isFpsVoxel =
      !isKartGame && !isRoyaleLayout && !isOdysseyLayout && (cameraMode === 'fps' || hasVoxelBuilder);

    const tapVirtualKey = useCallback(
      (code: string): void => {
        onVirtualKey(code, true);
        window.setTimeout(() => onVirtualKey(code, false), 60);
      },
      [onVirtualKey]
    );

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

    const handleSteer = useCallback(
      (value: number): void => {
        if (onVirtualAxis) {
          onVirtualAxis('steer', value);
          return;
        }
        const next: -1 | 0 | 1 = value < -0.15 ? -1 : value > 0.15 ? 1 : 0;
        const prev = prevFallbackSteerRef.current;
        if (prev === next) return;
        if (prev === -1) onVirtualKey('KeyA', false);
        if (prev === 1) onVirtualKey('KeyD', false);
        if (next === -1) onVirtualKey('KeyA', true);
        if (next === 1) onVirtualKey('KeyD', true);
        prevFallbackSteerRef.current = next;
      },
      [onVirtualAxis, onVirtualKey]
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
      const handleVisibility = (): void => {
        if (document.hidden) releaseStick();
      };
      window.addEventListener('blur', releaseStick);
      document.addEventListener('visibilitychange', handleVisibility);
      document.addEventListener('pointerlockchange', releaseStick);
      return () => {
        window.removeEventListener('blur', releaseStick);
        document.removeEventListener('visibilitychange', handleVisibility);
        document.removeEventListener('pointerlockchange', releaseStick);
      };
    }, [releaseStick]);

    useEffect(() => {
      onVirtualAxis?.('auto_accel', isKartGame && visible && autoAccel ? 1 : 0);
      return () => {
        onVirtualAxis?.('auto_accel', 0);
      };
    }, [onVirtualAxis, isKartGame, visible, autoAccel]);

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

        {/* Left Side: Analog Kart Steering Handle OR Virtual Stick */}
        {isKartGame ? (
          <KartSteeringHandle onSteer={handleSteer} bottomStyle={baseBottom} />
        ) : (
          <div
            ref={padRef}
            onContextMenu={(e) => e.preventDefault()}
            onPointerDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              if (activePointerRef.current !== null) return;
              activePointerRef.current = e.pointerId;
              try {
                e.currentTarget.setPointerCapture(e.pointerId);
              } catch {
                // Pointer capture may fail on synthetic or interrupted touch pointers.
              }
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
              try {
                if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                  e.currentTarget.releasePointerCapture(e.pointerId);
                }
              } catch {
                // Ignore release failures when capture was already lost.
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
              WebkitTouchCallout: 'none',
              WebkitTapHighlightColor: 'transparent',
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
            WebkitTouchCallout: 'none',
          }}
        >
          {/* Utility Row: AUTO GO (Kart) + Keypad toggle + Hide */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            {isKartGame && (
              <button
                type="button"
                aria-pressed={autoAccel}
                onClick={() => setAutoAccel((prev) => !prev)}
                style={{
                  height: 32,
                  padding: '0 9px',
                  borderRadius: 8,
                  border: `1px solid ${autoAccel ? 'rgba(52, 211, 153, 0.85)' : 'rgba(148, 163, 184, 0.45)'}`,
                  background: autoAccel ? 'rgba(16, 185, 129, 0.55)' : 'rgba(15, 23, 42, 0.65)',
                  color: autoAccel ? '#ecfdf5' : '#cbd5e1',
                  fontSize: 11,
                  fontWeight: 700,
                  cursor: 'pointer',
                  backdropFilter: 'blur(4px)',
                  touchAction: 'manipulation',
                }}
                title="オートアクセルをON/OFF（カウントダウン中やブレーキ中は自動停止）"
              >
                {autoAccel ? 'AUTO: ON' : 'AUTO: OFF'}
              </button>
            )}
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
                  style={{ width: 50, height: 50, borderRadius: '50%', fontSize: 10.5 }}
                  activeStyle={{ borderColor: '#fbbf24', background: 'rgba(217, 119, 6, 0.75)' }}
                />
                <HoldKeyButton
                  label="DRIFT"
                  ariaLabel="ホップ・ドリフト (Shift)"
                  onDown={() => onVirtualKey('ShiftLeft', true)}
                  onUp={() => onVirtualKey('ShiftLeft', false)}
                  style={{ width: 58, height: 58, borderRadius: '50%', fontSize: 10.5 }}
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
                    width: 50,
                    height: 50,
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
                    width: 62,
                    height: 62,
                    borderRadius: '50%',
                    border: '2px solid rgba(52, 211, 153, 0.9)',
                    background: 'rgba(16, 185, 129, 0.5)',
                    fontSize: 15,
                    fontWeight: 800,
                  }}
                  activeStyle={{
                    borderColor: '#6ee7b7',
                    background: 'rgba(16, 185, 129, 0.85)',
                  }}
                />
              </div>
            </>
          ) : isRoyaleLayout ? (
            <>
              {/* Weapon Switch (1/2/3) + View (V) + Build Mode (Q) */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                {(
                  [
                    { slot: 1, label: '1 AR', code: 'Digit1' },
                    { slot: 2, label: '2 SG', code: 'Digit2' },
                    { slot: 3, label: '3 SMG', code: 'Digit3' },
                  ] as const
                ).map((w) => {
                  const active = !isRoyaleBuilding && royaleWeaponSlot === w.slot;
                  return (
                    <button
                      key={w.code}
                      type="button"
                      aria-label={`武器 ${w.label}`}
                      onClick={() => tapVirtualKey(w.code)}
                      style={{
                        height: 32,
                        padding: '0 8px',
                        borderRadius: 8,
                        border: `1.5px solid ${active ? '#facc15' : 'rgba(148,163,184,0.45)'}`,
                        background: active ? 'rgba(202, 138, 4, 0.72)' : 'rgba(15, 23, 42, 0.65)',
                        color: active ? '#fef9c3' : '#e2e8f0',
                        fontSize: 10.5,
                        fontWeight: 800,
                        cursor: 'pointer',
                        backdropFilter: 'blur(4px)',
                      }}
                    >
                      {w.label}
                    </button>
                  );
                })}
                <button
                  type="button"
                  aria-label="視点切替 (V)"
                  onClick={() => {
                    if (onToggleShoulderView) onToggleShoulderView();
                    else tapVirtualKey('KeyV');
                  }}
                  style={{
                    height: 32,
                    padding: '0 8px',
                    borderRadius: 8,
                    border: '1px solid rgba(148,163,184,0.5)',
                    background: 'rgba(15, 23, 42, 0.65)',
                    color: '#e2e8f0',
                    fontSize: 10.5,
                    fontWeight: 700,
                    cursor: 'pointer',
                    backdropFilter: 'blur(4px)',
                  }}
                >
                  V 視点
                </button>
                <button
                  type="button"
                  aria-label="建築切替 (Q)"
                  onClick={() => tapVirtualKey('KeyQ')}
                  style={{
                    height: 32,
                    padding: '0 9px',
                    borderRadius: 8,
                    border: `1.5px solid ${isRoyaleBuilding ? '#38bdf8' : 'rgba(148,163,184,0.5)'}`,
                    background: isRoyaleBuilding
                      ? 'rgba(2, 132, 199, 0.78)'
                      : 'rgba(15, 23, 42, 0.65)',
                    color: isRoyaleBuilding ? '#e0f2fe' : '#e2e8f0',
                    fontSize: 10.5,
                    fontWeight: 800,
                    cursor: 'pointer',
                    backdropFilter: 'blur(4px)',
                  }}
                >
                  {isRoyaleBuilding ? '⚔ 戦闘' : '🧱 建築'}
                </button>
              </div>

              {isRoyaleBuilding ? (
                <>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                    {(
                      [
                        { mode: 'wall', label: 'Z 壁', code: 'KeyZ' },
                        { mode: 'floor', label: 'X 床', code: 'KeyX' },
                        { mode: 'ramp', label: 'C 階段', code: 'KeyC' },
                      ] as const
                    ).map((p) => {
                      const active = royaleBuildMode === p.mode;
                      return (
                        <button
                          key={p.code}
                          type="button"
                          onClick={() => tapVirtualKey(p.code)}
                          style={{
                            height: 34,
                            padding: '0 9px',
                            borderRadius: 8,
                            border: `1.5px solid ${active ? '#38bdf8' : 'rgba(148,163,184,0.45)'}`,
                            background: active
                              ? 'rgba(14, 165, 233, 0.68)'
                              : 'rgba(15, 23, 42, 0.65)',
                            color: '#f8fafc',
                            fontSize: 11,
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          {p.label}
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      aria-label="回転 (R)"
                      onClick={() => tapVirtualKey('KeyR')}
                      style={{
                        height: 34,
                        padding: '0 9px',
                        borderRadius: 8,
                        border: '1px solid rgba(251, 191, 36, 0.7)',
                        background: 'rgba(180, 83, 9, 0.55)',
                        color: '#fef3c7',
                        fontSize: 11,
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      ↻ R
                    </button>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <HoldKeyButton
                      label="🧱 建てる"
                      ariaLabel="建築物を配置 (右クリック)"
                      onDown={() => onVirtualKey('MouseRight', true)}
                      onUp={() => onVirtualKey('MouseRight', false)}
                      style={{
                        height: 52,
                        padding: '0 16px',
                        borderRadius: 26,
                        border: '2px solid rgba(56, 189, 248, 0.9)',
                        background: 'rgba(2, 132, 199, 0.58)',
                        fontSize: 13,
                        fontWeight: 800,
                      }}
                      activeStyle={{
                        borderColor: '#bae6fd',
                        background: 'rgba(2, 132, 199, 0.9)',
                      }}
                    />
                    <HoldKeyButton
                      label="JUMP"
                      ariaLabel="ジャンプ (Space)"
                      onDown={() => onVirtualKey('Space', true)}
                      onUp={() => onVirtualKey('Space', false)}
                      style={{
                        width: 60,
                        height: 60,
                        borderRadius: '50%',
                        border: '2px solid rgba(56, 189, 248, 0.8)',
                        background: 'rgba(2, 132, 199, 0.45)',
                        fontSize: 12,
                        fontWeight: 800,
                      }}
                      activeStyle={{
                        borderColor: '#34d399',
                        background: 'rgba(16, 185, 129, 0.7)',
                      }}
                    />
                  </div>
                </>
              ) : (
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <HoldKeyButton
                    label="R"
                    ariaLabel="リロード (R)"
                    onDown={() => onVirtualKey('KeyR', true)}
                    onUp={() => onVirtualKey('KeyR', false)}
                    style={{
                      width: 46,
                      height: 46,
                      borderRadius: '50%',
                      borderColor: 'rgba(251, 191, 36, 0.78)',
                      background: 'rgba(180, 83, 9, 0.48)',
                      fontSize: 13,
                      fontWeight: 800,
                    }}
                    activeStyle={{
                      borderColor: '#fde68a',
                      background: 'rgba(217, 119, 6, 0.82)',
                    }}
                  />
                  <HoldKeyButton
                    label="🔫 撃つ"
                    ariaLabel="射撃 (左クリック)"
                    onDown={() => onVirtualKey('MouseLeft', true)}
                    onUp={() => onVirtualKey('MouseLeft', false)}
                    style={{
                      width: 64,
                      height: 64,
                      borderRadius: '50%',
                      border: '2px solid rgba(251, 146, 60, 0.9)',
                      background: 'rgba(194, 65, 12, 0.58)',
                      fontSize: 12.5,
                      fontWeight: 800,
                    }}
                    activeStyle={{
                      borderColor: '#fed7aa',
                      background: 'rgba(234, 88, 12, 0.9)',
                    }}
                  />
                  <HoldKeyButton
                    label="JUMP"
                    ariaLabel="ジャンプ (Space)"
                    onDown={() => onVirtualKey('Space', true)}
                    onUp={() => onVirtualKey('Space', false)}
                    style={{
                      width: 60,
                      height: 60,
                      borderRadius: '50%',
                      border: '2px solid rgba(56, 189, 248, 0.8)',
                      background: 'rgba(2, 132, 199, 0.45)',
                      fontSize: 12,
                      fontWeight: 800,
                    }}
                    activeStyle={{
                      borderColor: '#34d399',
                      background: 'rgba(16, 185, 129, 0.7)',
                    }}
                  />
                </div>
              )}
            </>
          ) : isFpsVoxel ? (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <HoldKeyButton
                  label="⚔ 剣"
                  ariaLabel="剣攻撃 (E)"
                  onDown={() => onVirtualKey('KeyE', true)}
                  onUp={() => onVirtualKey('KeyE', false)}
                  style={{
                    height: 42,
                    padding: '0 10px',
                    borderRadius: 21,
                    borderColor: 'rgba(244, 63, 94, 0.85)',
                    background: 'rgba(190, 18, 60, 0.52)',
                    fontSize: 12,
                  }}
                  activeStyle={{
                    borderColor: '#fda4af',
                    background: 'rgba(225, 29, 72, 0.88)',
                  }}
                />
                <HoldKeyButton
                  label="F"
                  ariaLabel="飛行切替 (F)"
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
          ) : isOdysseyLayout ? (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <HoldKeyButton
                  label="解除"
                  ariaLabel="キャプチャー解除 (Q)"
                  onDown={() => onVirtualKey('KeyQ', true)}
                  onUp={() => onVirtualKey('KeyQ', false)}
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: '50%',
                    borderColor: 'rgba(148, 163, 184, 0.75)',
                    background: 'rgba(30, 41, 59, 0.65)',
                    fontSize: 11,
                  }}
                  activeStyle={{ borderColor: '#cbd5e1', background: 'rgba(71, 85, 105, 0.85)' }}
                />
                <HoldKeyButton
                  label="⬇ ヒップ"
                  ariaLabel="ヒップドロップ / しゃがみ (Shift)"
                  onDown={() => onVirtualKey('ShiftLeft', true)}
                  onUp={() => onVirtualKey('ShiftLeft', false)}
                  style={{
                    height: 46,
                    padding: '0 12px',
                    borderRadius: 23,
                    borderColor: 'rgba(167, 139, 250, 0.85)',
                    background: 'rgba(109, 40, 217, 0.56)',
                    fontSize: 11.5,
                  }}
                  activeStyle={{ borderColor: '#ddd6fe', background: 'rgba(124, 58, 237, 0.88)' }}
                />
                <HoldKeyButton
                  label="🎩 帽子"
                  ariaLabel="帽子投げ / キャプチャー (E)"
                  onDown={() => onVirtualKey('KeyE', true)}
                  onUp={() => onVirtualKey('KeyE', false)}
                  style={{
                    width: 58,
                    height: 58,
                    borderRadius: '50%',
                    border: '2px solid rgba(248, 113, 113, 0.92)',
                    background: 'rgba(220, 38, 38, 0.62)',
                    fontSize: 12,
                    fontWeight: 800,
                  }}
                  activeStyle={{ borderColor: '#fde047', background: 'rgba(239, 68, 68, 0.92)' }}
                />
              </div>
              <HoldKeyButton
                label="JUMP"
                ariaLabel="ジャンプ (Space)"
                onDown={() => onVirtualKey('Space', true)}
                onUp={() => onVirtualKey('Space', false)}
                style={{
                  width: 70,
                  height: 70,
                  borderRadius: '50%',
                  border: '2px solid rgba(250, 204, 21, 0.9)',
                  background: 'rgba(2, 132, 199, 0.52)',
                  fontSize: 13,
                  fontWeight: 800,
                }}
                activeStyle={{
                  borderColor: '#fef08a',
                  background: 'rgba(16, 185, 129, 0.8)',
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
