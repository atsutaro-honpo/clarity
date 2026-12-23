import React, {
  forwardRef,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import { TOKEN_COLORS, tokenizePython } from './codeHighlight';

export interface CodeEditorHandle {
  insertAtCursor: (snippet: string) => void;
  focus: () => void;
  revealLine: (line: number) => void;
}

export interface CodeEditorProps {
  value: string;
  onChange: (nextValue: string) => void;
  errorLine?: number | null;
  debugLine?: number | null;
  breakpoints?: readonly number[];
  onToggleBreakpoint?: (line: number) => void;
  height?: number | string;
  fontSize?: number;
  placeholder?: string;
  onCursorChange?: (pos: { line: number; col: number; lineCount: number }) => void;
  onEscape?: () => void;
}

const FONT_FAMILY =
  'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace';
const PADDING_Y = 12;
const PADDING_X = 14;

function getCursorPos(text: string, selectionStart: number): {
  line: number;
  col: number;
  lineCount: number;
} {
  const before = text.slice(0, Math.max(0, selectionStart));
  const linesBefore = before.split('\n');
  const line = linesBefore.length;
  const col = (linesBefore[linesBefore.length - 1]?.length ?? 0) + 1;
  const lineCount = text.split('\n').length;
  return { line, col, lineCount };
}

export const CodeEditor = forwardRef<CodeEditorHandle, CodeEditorProps>(
  (
    {
      value,
      onChange,
      errorLine = null,
      debugLine = null,
      breakpoints,
      onToggleBreakpoint,
      height = 240,
      fontSize = 13.5,
      placeholder = '# def on_update(self, ctx, dt, collisions, state): ...',
      onCursorChange,
      onEscape,
    },
    ref
  ) => {
    const textareaRef = useRef<HTMLTextAreaElement | null>(null);
    const preRef = useRef<HTMLPreElement | null>(null);
    const gutterRef = useRef<HTMLDivElement | null>(null);
    const activeBandRef = useRef<HTMLDivElement | null>(null);
    const errorBandRef = useRef<HTMLDivElement | null>(null);
    const debugBandRef = useRef<HTMLDivElement | null>(null);

    const [activeLine, setActiveLine] = useState(1);
    const bpSet = useMemo(() => new Set(breakpoints ?? []), [breakpoints]);

    const lineHeightPx = Math.round(fontSize * 1.6);
    const tokens = useMemo(() => tokenizePython(value), [value]);
    const lineCount = useMemo(() => Math.max(1, value.split('\n').length), [value]);

    const syncCursor = (ta: HTMLTextAreaElement, text = ta.value): void => {
      const pos = getCursorPos(text, ta.selectionStart ?? 0);
      setActiveLine(pos.line);
      onCursorChange?.(pos);
    };

    useImperativeHandle(ref, () => ({
      insertAtCursor: (snippet: string) => {
        const ta = textareaRef.current;
        if (!ta) {
          onChange(value ? `${value}\n${snippet}` : snippet);
          return;
        }
        const start = ta.selectionStart ?? value.length;
        const end = ta.selectionEnd ?? value.length;
        const next = value.slice(0, start) + snippet + value.slice(end);
        onChange(next);
        requestAnimationFrame(() => {
          ta.focus();
          const nextPos = start + snippet.length;
          ta.setSelectionRange(nextPos, nextPos);
          syncCursor(ta, next);
        });
      },
      focus: () => {
        textareaRef.current?.focus();
      },
      revealLine: (line: number) => {
        const clamped = Math.max(1, Math.min(lineCount, Math.floor(line)));
        setActiveLine(clamped);
        const ta = textareaRef.current;
        if (!ta) return;
        const targetTop = Math.max(0, (clamped - 1) * lineHeightPx - ta.clientHeight * 0.35);
        ta.scrollTop = targetTop;
        if (preRef.current) {
          preRef.current.scrollTop = targetTop;
        }
        if (gutterRef.current) {
          gutterRef.current.scrollTop = targetTop;
        }
        if (activeBandRef.current) {
          activeBandRef.current.style.transform = `translateY(${-targetTop}px)`;
        }
        if (errorBandRef.current) {
          errorBandRef.current.style.transform = `translateY(${-targetTop}px)`;
        }
        if (debugBandRef.current) {
          debugBandRef.current.style.transform = `translateY(${-targetTop}px)`;
        }
      },
    }));

    const handleScroll = (): void => {
      const ta = textareaRef.current;
      if (!ta) return;
      if (preRef.current) {
        preRef.current.scrollTop = ta.scrollTop;
        preRef.current.scrollLeft = ta.scrollLeft;
      }
      if (gutterRef.current) {
        gutterRef.current.scrollTop = ta.scrollTop;
      }
      if (activeBandRef.current) {
        activeBandRef.current.style.transform = `translateY(${-ta.scrollTop}px)`;
      }
      if (errorBandRef.current) {
        errorBandRef.current.style.transform = `translateY(${-ta.scrollTop}px)`;
      }
      if (debugBandRef.current) {
        debugBandRef.current.style.transform = `translateY(${-ta.scrollTop}px)`;
      }
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>): void => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onEscape?.();
        return;
      }

      const ta = e.currentTarget;
      const start = ta.selectionStart ?? 0;
      const end = ta.selectionEnd ?? 0;

      if (e.key === 'Tab') {
        e.preventDefault();
        if (start === end && !e.shiftKey) {
          const next = value.slice(0, start) + '    ' + value.slice(end);
          onChange(next);
          requestAnimationFrame(() => {
            ta.setSelectionRange(start + 4, start + 4);
            syncCursor(ta, next);
          });
          return;
        }

        // 複数行または Shift+Tab のインデント調整（PEP 8: 4スペース）
        const lineStart = value.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
        const lineEndIdx = value.indexOf('\n', end);
        const lineEnd = lineEndIdx === -1 ? value.length : lineEndIdx;
        const block = value.slice(lineStart, lineEnd);
        const lines = block.split('\n');

        let firstDelta = 0;
        let totalDelta = 0;
        const updated = lines.map((line, idx) => {
          if (e.shiftKey) {
            let removed = 0;
            while (removed < 4 && line[removed] === ' ') removed++;
            if (idx === 0) firstDelta = -removed;
            totalDelta -= removed;
            return line.slice(removed);
          }
          if (idx === 0) firstDelta = 4;
          totalDelta += 4;
          return `    ${line}`;
        });

        const next = value.slice(0, lineStart) + updated.join('\n') + value.slice(lineEnd);
        onChange(next);
        requestAnimationFrame(() => {
          const nextStart = Math.max(lineStart, start + firstDelta);
          const nextEnd = Math.max(nextStart, end + totalDelta);
          ta.setSelectionRange(nextStart, nextEnd);
          syncCursor(ta, next);
        });
        return;
      }

      if (e.key === 'Enter') {
        e.preventDefault();
        const lineStart = value.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
        const currentLineBeforeCursor = value.slice(lineStart, start);
        const indentMatch = currentLineBeforeCursor.match(/^(\s*)/);
        let indent = indentMatch ? indentMatch[1] : '';
        const trimmed = currentLineBeforeCursor.trimEnd();
        if (trimmed.endsWith(':')) {
          indent += '    ';
        }
        const insertion = `\n${indent}`;
        const next = value.slice(0, start) + insertion + value.slice(end);
        onChange(next);
        requestAnimationFrame(() => {
          const cursor = start + insertion.length;
          ta.setSelectionRange(cursor, cursor);
          syncCursor(ta, next);
        });
      }
    };

    const sharedTextMetrics: React.CSSProperties = {
      fontFamily: FONT_FAMILY,
      fontSize,
      lineHeight: `${lineHeightPx}px`,
      padding: `${PADDING_Y}px ${PADDING_X}px`,
      margin: 0,
      border: 0,
      tabSize: 4,
      whiteSpace: 'pre',
      letterSpacing: 0,
      boxSizing: 'border-box',
    };

    const activeBandTop = PADDING_Y + (activeLine - 1) * lineHeightPx;

    return (
      <div
        style={{
          display: 'flex',
          width: '100%',
          height,
          minHeight: 160,
          border: '1px solid #334155',
          borderRadius: 8,
          overflow: 'hidden',
          background: '#0d1117',
        }}
      >
        {/* 行番号ガター（クリックでブレイクポイント設定/解除） */}
        <div
          ref={gutterRef}
          style={{
            width: onToggleBreakpoint ? 64 : 48,
            flexShrink: 0,
            background: '#0b101b',
            borderRight: '1px solid #1e293b',
            overflow: 'hidden',
            userSelect: 'none',
            paddingTop: PADDING_Y,
            paddingBottom: PADDING_Y,
            fontFamily: FONT_FAMILY,
            fontSize,
            lineHeight: `${lineHeightPx}px`,
            textAlign: 'right',
            boxSizing: 'border-box',
          }}
        >
          {Array.from({ length: lineCount }, (_, idx) => {
            const num = idx + 1;
            const isActive = num === activeLine;
            const isError = errorLine !== null && num === errorLine;
            const isDebug = debugLine !== null && num === debugLine;
            const hasBp = bpSet.has(num);
            return (
              <div
                key={num}
                title={
                  onToggleBreakpoint
                    ? hasBp
                      ? `L${num} ブレイクポイントを解除`
                      : `L${num} にブレイクポイントを設定`
                    : undefined
                }
                onClick={onToggleBreakpoint ? () => onToggleBreakpoint(num) : undefined}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'flex-end',
                  gap: 4,
                  paddingLeft: 4,
                  paddingRight: 8,
                  height: lineHeightPx,
                  background: isDebug ? 'rgba(250, 204, 21, 0.14)' : 'transparent',
                  color: isError ? '#f87171' : isDebug ? '#fde047' : isActive ? '#38bdf8' : '#64748b',
                  fontWeight: isError || isDebug || isActive ? 700 : 400,
                  cursor: onToggleBreakpoint ? 'pointer' : 'default',
                }}
              >
                {onToggleBreakpoint && (
                  <span
                    aria-hidden="true"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      width: 12,
                      flexShrink: 0,
                      fontSize: 10,
                      lineHeight: 1,
                    }}
                  >
                    {hasBp ? (
                      <span
                        style={{
                          width: 9,
                          height: 9,
                          borderRadius: '50%',
                          background: '#ef4444',
                          boxShadow: isDebug
                            ? '0 0 0 2px #facc15'
                            : '0 0 0 1px rgba(254, 202, 202, 0.5)',
                          display: 'inline-block',
                        }}
                      />
                    ) : isDebug ? (
                      <span style={{ color: '#facc15' }}>▶</span>
                    ) : null}
                  </span>
                )}
                <span>{num}</span>
              </div>
            );
          })}
        </div>

        {/* コード編集エリア（アクティブ行/デバッグ行/エラー行強調 + ハイライト <pre> + 透明 <textarea>） */}
        <div style={{ position: 'relative', flex: 1, minWidth: 0, overflow: 'hidden' }}>
          {errorLine !== null && errorLine >= 1 && errorLine <= lineCount && (
            <div
              ref={errorBandRef}
              aria-hidden="true"
              style={{
                position: 'absolute',
                left: 0,
                right: 0,
                top: PADDING_Y + (errorLine - 1) * lineHeightPx,
                height: lineHeightPx,
                background: 'rgba(239, 68, 68, 0.22)',
                borderLeft: '3px solid #ef4444',
                willChange: 'transform',
                pointerEvents: 'none',
              }}
            />
          )}
          {debugLine !== null && debugLine >= 1 && debugLine <= lineCount && (
            <div
              ref={debugBandRef}
              aria-hidden="true"
              style={{
                position: 'absolute',
                left: 0,
                right: 0,
                top: PADDING_Y + (debugLine - 1) * lineHeightPx,
                height: lineHeightPx,
                background: 'rgba(250, 204, 21, 0.22)',
                borderLeft: '3px solid #facc15',
                willChange: 'transform',
                pointerEvents: 'none',
              }}
            />
          )}
          <div
            ref={activeBandRef}
            aria-hidden="true"
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              top: activeBandTop,
              height: lineHeightPx,
              background: 'rgba(56, 189, 248, 0.09)',
              willChange: 'transform',
              pointerEvents: 'none',
            }}
          />

          <pre
            ref={preRef}
            aria-hidden="true"
            style={{
              ...sharedTextMetrics,
              position: 'absolute',
              inset: 0,
              overflow: 'hidden',
              pointerEvents: 'none',
              color: TOKEN_COLORS.plain,
            }}
          >
            {tokens.map((tok, idx) => (
              <span key={idx} style={{ color: TOKEN_COLORS[tok.type] }}>
                {tok.text}
              </span>
            ))}
            {value.endsWith('\n') || value.length === 0 ? ' ' : ''}
          </pre>

          <textarea
            ref={textareaRef}
            value={value}
            placeholder={placeholder}
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            wrap="off"
            onChange={(e) => {
              onChange(e.target.value);
              syncCursor(e.target, e.target.value);
            }}
            onScroll={handleScroll}
            onKeyDown={handleKeyDown}
            onKeyUp={(e) => syncCursor(e.currentTarget)}
            onClick={(e) => syncCursor(e.currentTarget)}
            onSelect={(e) => syncCursor(e.currentTarget)}
            style={{
              ...sharedTextMetrics,
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              background: 'transparent',
              color: 'transparent',
              caretColor: '#f8fafc',
              resize: 'none',
              outline: 'none',
              overflow: 'auto',
            }}
          />
        </div>
      </div>
    );
  }
);

CodeEditor.displayName = 'CodeEditor';
