import React, { useCallback, useEffect, useState } from 'react';
import type {
  AchievementToastPayload,
  DialogueMood,
  DialogueState,
} from '../engine';

export interface CinematicDialogueOverlayProps {
  dialogue: DialogueState | null;
  isMobile?: boolean;
  hasTouchControls?: boolean;
  hasBottomHotbar?: boolean;
  onDismiss: (dialogueId: string) => void;
}

const MOOD_META: Record<DialogueMood, { ring: string; badge?: string }> = {
  neutral: { ring: '#94a3b8' },
  happy: { ring: '#facc15', badge: '✨' },
  angry: { ring: '#ef4444', badge: '💢' },
  surprised: { ring: '#38bdf8', badge: '!' },
  sad: { ring: '#818cf8', badge: '💧' },
  determined: { ring: '#f97316', badge: '🔥' },
};

const TYPEWRITER_INTERVAL_MS = 24;

export const CinematicDialogueOverlay: React.FC<CinematicDialogueOverlayProps> = ({
  dialogue,
  isMobile = false,
  hasTouchControls = false,
  hasBottomHotbar = false,
  onDismiss,
}) => {
  const [lineIndex, setLineIndex] = useState(0);
  const [visibleChars, setVisibleChars] = useState(0);

  const activeLine = dialogue?.lines[lineIndex] ?? null;
  const fullText = activeLine?.text ?? '';
  const isTyping = visibleChars < fullText.length;

  useEffect(() => {
    setLineIndex(0);
    setVisibleChars(0);
  }, [dialogue?.id]);

  useEffect(() => {
    setVisibleChars(0);
  }, [lineIndex, dialogue?.id]);

  useEffect(() => {
    if (!dialogue || !activeLine) return;
    if (visibleChars >= fullText.length) return;
    const step = dialogue.mode === 'comms' ? 2 : 1;
    const timer = window.setTimeout(() => {
      setVisibleChars((prev) => Math.min(fullText.length, prev + step));
    }, TYPEWRITER_INTERVAL_MS);
    return () => window.clearTimeout(timer);
  }, [dialogue, activeLine, visibleChars, fullText.length]);

  const handleAdvance = useCallback(() => {
    if (!dialogue || !activeLine) return;
    if (visibleChars < fullText.length) {
      setVisibleChars(fullText.length);
      return;
    }
    if (lineIndex + 1 < dialogue.lines.length) {
      setLineIndex((idx) => idx + 1);
    } else {
      onDismiss(dialogue.id);
    }
  }, [dialogue, activeLine, visibleChars, fullText.length, lineIndex, onDismiss]);

  useEffect(() => {
    if (!dialogue || !activeLine || isTyping) return;
    const autoSec =
      activeLine.duration !== undefined
        ? activeLine.duration
        : dialogue.mode === 'comms'
          ? 3.8
          : 0;
    if (autoSec <= 0) return;
    const timer = window.setTimeout(() => {
      if (lineIndex + 1 < dialogue.lines.length) {
        setLineIndex((idx) => idx + 1);
      } else {
        onDismiss(dialogue.id);
      }
    }, autoSec * 1000);
    return () => window.clearTimeout(timer);
  }, [dialogue, activeLine, isTyping, lineIndex, onDismiss]);

  useEffect(() => {
    if (!dialogue || dialogue.mode !== 'modal') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        handleAdvance();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        onDismiss(dialogue.id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [dialogue, handleAdvance, onDismiss]);

  if (!dialogue || !activeLine) return null;

  const accent = activeLine.accentColor || '#38bdf8';
  const mood = MOOD_META[activeLine.mood ?? 'neutral'] ?? MOOD_META.neutral;
  const isRight = activeLine.side === 'right';
  const displayedText = fullText.slice(0, visibleChars);
  const isLast = lineIndex + 1 >= dialogue.lines.length;

  if (dialogue.mode === 'comms') {
    const placeTop = isMobile || hasTouchControls;
    return (
      <div
        data-testid="comms-dialogue-toast"
        role="status"
        aria-live="polite"
        onClick={handleAdvance}
        style={{
          position: 'absolute',
          ...(placeTop
            ? {
                top: 'calc(max(8px, env(safe-area-inset-top)) + 52px)',
                left: '50%',
                transform: 'translateX(-50%)',
                width: isMobile ? 'calc(100% - 20px)' : 'min(480px, calc(100% - 24px))',
              }
            : {
                left: 18,
                bottom: hasBottomHotbar ? 110 : 24,
                width: 'min(410px, calc(100% - 36px))',
              }),
          display: 'flex',
          alignItems: 'center',
          gap: placeTop ? 9 : 11,
          padding: placeTop ? '8px 12px' : '10px 14px',
          borderRadius: 12,
          background: 'linear-gradient(135deg, rgba(15, 23, 42, 0.90), rgba(30, 41, 59, 0.86))',
          border: `1px solid ${accent}`,
          borderLeft: `4px solid ${accent}`,
          boxShadow: `0 10px 28px rgba(0,0,0,0.48), 0 0 16px ${accent}33`,
          backdropFilter: 'blur(8px)',
          color: '#f8fafc',
          pointerEvents: 'auto',
          cursor: 'pointer',
          zIndex: 13,
        }}
      >
        <div
          style={{
            position: 'relative',
            width: 44,
            height: 44,
            borderRadius: '50%',
            flexShrink: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 22,
            background: 'rgba(15, 23, 42, 0.95)',
            border: `2px solid ${mood.ring}`,
            boxShadow: `0 0 12px ${accent}55`,
          }}
        >
          {activeLine.portrait || '💬'}
          {mood.badge && (
            <span
              style={{
                position: 'absolute',
                top: -4,
                right: -4,
                fontSize: 12,
                lineHeight: 1,
              }}
            >
              {mood.badge}
            </span>
          )}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div
            style={{
              fontSize: 11.5,
              fontWeight: 800,
              color: accent,
              letterSpacing: 0.4,
              marginBottom: 2,
            }}
          >
            {activeLine.speaker}
          </div>
          <div style={{ fontSize: 13, lineHeight: 1.45, color: '#f1f5f9' }}>
            {displayedText}
          </div>
        </div>
      </div>
    );
  }

  const modalPlaceTop = isMobile || hasTouchControls;
  return (
    <div
      data-testid="cinematic-dialogue-overlay"
      role="dialog"
      aria-label={`${activeLine.speaker}の会話`}
      onClick={handleAdvance}
      style={{
        position: 'absolute',
        left: '50%',
        transform: 'translateX(-50%)',
        ...(modalPlaceTop
          ? { top: 'calc(max(8px, env(safe-area-inset-top)) + 56px)' }
          : { bottom: hasBottomHotbar ? 96 : 22 }),
        width: isMobile ? 'calc(100% - 16px)' : 'min(760px, calc(100% - 36px))',
        padding: isMobile ? '12px 14px' : '16px 20px',
        borderRadius: 16,
        background: 'linear-gradient(160deg, rgba(15, 23, 42, 0.95), rgba(17, 24, 39, 0.92))',
        border: `1.5px solid ${accent}cc`,
        boxShadow: `0 18px 48px rgba(0, 0, 0, 0.58), 0 0 24px ${accent}2b`,
        backdropFilter: 'blur(10px)',
        color: '#f8fafc',
        display: 'flex',
        flexDirection: isRight ? 'row-reverse' : 'row',
        alignItems: 'center',
        gap: isMobile ? 12 : 16,
        cursor: 'pointer',
        pointerEvents: 'auto',
        zIndex: 15,
      }}
    >
      {/* Portrait Medallion */}
      <div
        style={{
          position: 'relative',
          width: isMobile ? 56 : 72,
          height: isMobile ? 56 : 72,
          borderRadius: '50%',
          flexShrink: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: isMobile ? 28 : 36,
          background: `radial-gradient(circle at 35% 30%, ${accent}44, rgba(15, 23, 42, 0.95))`,
          border: `3px solid ${mood.ring}`,
          boxShadow: `0 0 18px ${accent}66`,
        }}
      >
        {activeLine.portrait || '💬'}
        {mood.badge && (
          <span
            style={{
              position: 'absolute',
              top: -4,
              right: -2,
              fontSize: isMobile ? 14 : 16,
              filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.8))',
            }}
          >
            {mood.badge}
          </span>
        )}
      </div>

      {/* Text Body */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            marginBottom: 6,
          }}
        >
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              padding: '2px 10px',
              borderRadius: 999,
              background: `${accent}26`,
              border: `1px solid ${accent}88`,
              color: '#f8fafc',
              fontSize: isMobile ? 12 : 13,
              fontWeight: 800,
              letterSpacing: 0.4,
            }}
          >
            {activeLine.speaker}
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            {dialogue.lines.length > 1 && (
              <span style={{ fontSize: 11, color: '#94a3b8', fontWeight: 700 }}>
                {lineIndex + 1} / {dialogue.lines.length}
              </span>
            )}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onDismiss(dialogue.id);
              }}
              style={{
                padding: '2px 8px',
                borderRadius: 6,
                border: '1px solid #475569',
                background: 'rgba(30, 41, 59, 0.85)',
                color: '#cbd5e1',
                fontSize: 11,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              スキップ
            </button>
          </div>
        </div>

        <div
          style={{
            fontSize: isMobile ? 14 : 15.5,
            lineHeight: 1.6,
            minHeight: isMobile ? 38 : 44,
            color: '#f1f5f9',
            whiteSpace: 'pre-wrap',
          }}
        >
          {displayedText}
          {isTyping && (
            <span style={{ opacity: 0.65, marginLeft: 1 }}>▍</span>
          )}
        </div>

        <div
          style={{
            marginTop: 6,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', gap: 4 }}>
            {dialogue.lines.length > 1 &&
              dialogue.lines.map((_, idx) => (
                <span
                  key={idx}
                  style={{
                    width: idx === lineIndex ? 18 : 6,
                    height: 6,
                    borderRadius: 999,
                    background: idx === lineIndex ? accent : '#475569',
                    transition: 'all 160ms ease',
                  }}
                />
              ))}
          </div>
          <span
            style={{
              fontSize: 11.5,
              fontWeight: 700,
              color: isTyping ? '#94a3b8' : accent,
            }}
          >
            {isTyping ? 'クリックで全文表示' : isLast ? '閉じる ▸ (Enter)' : '次へ ▸ (Enter)'}
          </span>
        </div>
      </div>
    </div>
  );
};

export interface AchievementToastPopupProps {
  toast: AchievementToastPayload | null;
  isMobile?: boolean;
  onHide: () => void;
}

export const AchievementToastPopup: React.FC<AchievementToastPopupProps> = ({
  toast,
  isMobile = false,
  onHide,
}) => {
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(onHide, 4200);
    return () => window.clearTimeout(timer);
  }, [toast, onHide]);

  if (!toast) return null;

  return (
    <div
      data-testid="achievement-toast"
      role="status"
      aria-live="polite"
      onClick={onHide}
      style={{
        position: 'absolute',
        top: isMobile ? 'calc(max(8px, env(safe-area-inset-top)) + 52px)' : 64,
        right: isMobile ? 10 : 18,
        maxWidth: isMobile ? 'calc(100% - 20px)' : 320,
        display: 'flex',
        alignItems: 'center',
        gap: 11,
        padding: '10px 14px',
        borderRadius: 12,
        background: 'linear-gradient(135deg, rgba(120, 53, 15, 0.94), rgba(15, 23, 42, 0.95))',
        border: '1.5px solid #facc15',
        boxShadow: '0 10px 28px rgba(0,0,0,0.52), 0 0 18px rgba(250, 204, 21, 0.3)',
        color: '#fefce8',
        cursor: 'pointer',
        pointerEvents: 'auto',
        zIndex: 18,
      }}
    >
      <div
        style={{
          width: 40,
          height: 40,
          borderRadius: '50%',
          background: 'rgba(250, 204, 21, 0.18)',
          border: '1.5px solid #facc15',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: 21,
          flexShrink: 0,
        }}
      >
        {toast.icon || '🏆'}
      </div>
      <div style={{ minWidth: 0 }}>
        <div
          style={{
            fontSize: 10.5,
            fontWeight: 800,
            color: '#facc15',
            letterSpacing: 0.7,
            textTransform: 'uppercase',
          }}
        >
          ACHIEVEMENT UNLOCKED!
        </div>
        <div style={{ fontSize: 13.5, fontWeight: 800, color: '#ffffff' }}>
          {toast.title}
        </div>
        {toast.description && (
          <div style={{ fontSize: 11.5, color: '#e2e8f0', marginTop: 1 }}>
            {toast.description}
          </div>
        )}
      </div>
    </div>
  );
};
