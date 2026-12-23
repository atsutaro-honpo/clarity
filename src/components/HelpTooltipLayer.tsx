import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';

interface ActiveTooltip {
  el: HTMLElement;
  title?: string;
  text: string;
  shortcut?: string;
  rect: DOMRect;
}

function readTooltipFromElement(el: HTMLElement): ActiveTooltip | null {
  const text = el.getAttribute('data-help');
  if (!text) return null;
  return {
    el,
    title: el.getAttribute('data-help-title') || undefined,
    text,
    shortcut: el.getAttribute('data-help-shortcut') || undefined,
    rect: el.getBoundingClientRect(),
  };
}

export const HelpTooltipLayer: React.FC = () => {
  const [active, setActive] = useState<ActiveTooltip | null>(null);
  const tooltipRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const isCoarsePointer = (): boolean =>
      typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;

    const handleMouseOver = (e: MouseEvent): void => {
      if (isCoarsePointer()) return;
      const target = (e.target as Element | null)?.closest?.('[data-help]') as HTMLElement | null;
      if (!target) return;
      const next = readTooltipFromElement(target);
      if (next) setActive(next);
    };

    const handleMouseOut = (e: MouseEvent): void => {
      const current = (e.target as Element | null)?.closest?.('[data-help]') as HTMLElement | null;
      if (!current) return;
      const related = (e.relatedTarget as Element | null)?.closest?.('[data-help]') as HTMLElement | null;
      if (related === current) return;
      if (document.activeElement === current) return;
      setActive((prev) => (prev?.el === current ? null : prev));
    };

    const handleFocusIn = (e: FocusEvent): void => {
      const target = (e.target as Element | null)?.closest?.('[data-help]') as HTMLElement | null;
      if (!target) return;
      const next = readTooltipFromElement(target);
      if (next) setActive(next);
    };

    const handleFocusOut = (e: FocusEvent): void => {
      const current = (e.target as Element | null)?.closest?.('[data-help]') as HTMLElement | null;
      if (!current) return;
      setActive((prev) => (prev?.el === current ? null : prev));
    };

    const clearTooltip = (): void => {
      setActive(null);
    };

    const handleKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        setActive(null);
      }
    };

    document.addEventListener('mouseover', handleMouseOver);
    document.addEventListener('mouseout', handleMouseOut);
    document.addEventListener('focusin', handleFocusIn);
    document.addEventListener('focusout', handleFocusOut);
    document.addEventListener('pointerdown', clearTooltip);
    document.addEventListener('click', clearTooltip, true);
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('scroll', clearTooltip, true);
    window.addEventListener('resize', clearTooltip);

    return () => {
      document.removeEventListener('mouseover', handleMouseOver);
      document.removeEventListener('mouseout', handleMouseOut);
      document.removeEventListener('focusin', handleFocusIn);
      document.removeEventListener('focusout', handleFocusOut);
      document.removeEventListener('pointerdown', clearTooltip);
      document.removeEventListener('click', clearTooltip, true);
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('scroll', clearTooltip, true);
      window.removeEventListener('resize', clearTooltip);
    };
  }, []);

  useLayoutEffect(() => {
    const tip = tooltipRef.current;
    if (!tip || !active) return;

    const tipRect = tip.getBoundingClientRect();
    const tipWidth = tipRect.width;
    const tipHeight = tipRect.height;
    const { rect } = active;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 8;

    let left: number;
    let top: number;

    if (rect.left > vw * 0.45 && rect.left - tipWidth - 12 >= margin) {
      // 画面右側の要素は左隣（キャンバス側）に出して他ボタンを隠さない
      left = rect.left - tipWidth - 12;
      top = rect.top + (rect.height - tipHeight) / 2;
    } else {
      left = rect.left + (rect.width - tipWidth) / 2;
      const bottomTop = rect.bottom + 10;
      if (bottomTop + tipHeight <= vh - margin) {
        top = bottomTop;
      } else {
        top = rect.top - tipHeight - 10;
      }
    }

    const clampedLeft = Math.max(margin, Math.min(vw - tipWidth - margin, left));
    const clampedTop = Math.max(margin, Math.min(vh - tipHeight - margin, top));

    tip.style.left = `${Math.round(clampedLeft)}px`;
    tip.style.top = `${Math.round(clampedTop)}px`;
    tip.style.opacity = '1';
  }, [active]);

  if (!active) return null;

  return (
    <div
      ref={tooltipRef}
      role="tooltip"
      style={{
        position: 'fixed',
        left: 0,
        top: 0,
        opacity: 0,
        zIndex: 9999,
        pointerEvents: 'none',
        maxWidth: 310,
        background: 'rgba(15, 23, 42, 0.96)',
        border: '1px solid #38bdf8',
        borderRadius: 8,
        padding: '10px 13px',
        boxShadow: '0 10px 28px rgba(0, 0, 0, 0.55)',
        color: '#f1f5f9',
      }}
    >
      {(active.title || active.shortcut) && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            marginBottom: 4,
          }}
        >
          {active.title && (
            <strong style={{ fontSize: 14, fontWeight: 700, color: '#38bdf8' }}>
              {active.title}
            </strong>
          )}
          {active.shortcut && (
            <span
              style={{
                fontSize: 12,
                fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
                background: '#1e293b',
                border: '1px solid #475569',
                color: '#e2e8f0',
                padding: '1px 6px',
                borderRadius: 4,
                whiteSpace: 'nowrap',
              }}
            >
              {active.shortcut}
            </span>
          )}
        </div>
      )}
      <div style={{ fontSize: 13.5, lineHeight: 1.55, color: '#f1f5f9' }}>{active.text}</div>
    </div>
  );
};
