import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ONE_LINE_CHALLENGES,
  SCRIPT_TEMPLATES,
  analyzePythonCodeSmells,
  createBlankChallenge,
  createEntity,
  createScriptDebugSession,
  evaluateBlankChallenge,
  explainPythonError,
  getPythonRuntimeError,
  isPythonRuntimeLoading,
  isPythonRuntimeReady,
  onPythonRuntimeStatusChange,
  preloadPythonRuntime,
  type BlankCheckResult,
  type BlankGameChallenge,
  type Entity,
  type OneLineChallenge,
  type ScriptDebugSession,
  type ScriptDebugStepResult,
} from '../engine';
import { CodeEditor, type CodeEditorHandle } from './CodeEditor';
import { validateScriptDetailed } from './codeHighlight';
import { PythonApiReferencePanel } from './PythonApiReferencePanel';

export type ScriptEditorLayoutMode =
  | 'floating'
  | 'dock-left'
  | 'dock-bottom'
  | 'fullscreen'
  | 'popout';

export interface ScriptEditorModalProps {
  entityName: string;
  entitySnapshot?: Entity;
  code: string;
  enabled: boolean;
  runtimeError?: string;
  isPlaying?: boolean;
  scriptEntities?: ReadonlyArray<{ id: string; name: string }>;
  activeEntityId?: string;
  initialLine?: number | null;
  autoStartBlankDrill?: boolean;
  initialOneLineChallengeId?: string | null;
  missionBanner?: { titleJa: string; hintJa: string } | null;
  onSelectScriptEntity?: (entityId: string) => void;
  onStopPlay?: () => void;
  onChangeCode: (nextCode: string) => void;
  onToggleEnabled: (enabled: boolean) => void;
  onOpenAIRepair?: (info: {
    entityId?: string;
    entityName: string;
    error: string;
    code: string;
  }) => void;
  onPlayAndClose: () => void;
  onClose: () => void;
}

const LAYOUT_STORAGE_KEY = 'blocka_script_editor_layout_v1';

function loadInitialLayout(): ScriptEditorLayoutMode {
  try {
    const saved = window.localStorage.getItem(LAYOUT_STORAGE_KEY);
    if (
      saved === 'floating' ||
      saved === 'dock-left' ||
      saved === 'dock-bottom' ||
      saved === 'fullscreen'
    ) {
      return saved;
    }
  } catch {
    // ignore storage errors
  }
  return 'floating';
}

function saveLayout(mode: ScriptEditorLayoutMode): void {
  if (mode === 'popout') return;
  try {
    window.localStorage.setItem(LAYOUT_STORAGE_KEY, mode);
  } catch {
    // ignore storage errors
  }
}

const btnStyle = (active = false): React.CSSProperties => ({
  padding: '4px 9px',
  borderRadius: 6,
  border: `1px solid ${active ? '#38bdf8' : '#334155'}`,
  background: active ? '#0c4a6e' : '#1e293b',
  color: active ? '#e0f2fe' : '#e2e8f0',
  fontSize: 12,
  fontWeight: 600,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
});

export const ScriptEditorModal: React.FC<ScriptEditorModalProps> = ({
  entityName,
  entitySnapshot,
  code,
  enabled,
  runtimeError,
  isPlaying = false,
  scriptEntities,
  activeEntityId,
  initialLine = null,
  autoStartBlankDrill = false,
  initialOneLineChallengeId = null,
  missionBanner = null,
  onSelectScriptEntity,
  onStopPlay,
  onChangeCode,
  onToggleEnabled,
  onOpenAIRepair,
  onPlayAndClose,
  onClose,
}) => {
  const editorRef = useRef<CodeEditorHandle | null>(null);
  const debugSessionRef = useRef<ScriptDebugSession | null>(null);
  const popoutWinRef = useRef<Window | null>(null);
  const autoBlankStartedKeyRef = useRef<string | null>(null);
  const lastRuntimeErrorRef = useRef<string | undefined>(undefined);
  const [missionBannerDismissed, setMissionBannerDismissed] = useState(false);

  const isNarrowViewport = typeof window !== 'undefined' && window.innerWidth < 900;
  const [layoutMode, setLayoutMode] = useState<ScriptEditorLayoutMode>(() =>
    isNarrowViewport ? 'fullscreen' : loadInitialLayout()
  );
  const [lastInlineMode, setLastInlineMode] = useState<ScriptEditorLayoutMode>(() =>
    isNarrowViewport ? 'fullscreen' : loadInitialLayout()
  );
  const [minimized, setMinimized] = useState(false);
  const [popoutContainer, setPopoutContainer] = useState<HTMLElement | null>(null);
  const [showSidebar, setShowSidebar] = useState(!isNarrowViewport);
  const [sidebarTab, setSidebarTab] = useState<'api' | 'coach' | 'challenge'>('api');
  const [activeChallengeId, setActiveChallengeId] = useState<string>(ONE_LINE_CHALLENGES[0].id);
  const [challengeStatus, setChallengeStatus] = useState<{ ok: boolean; message: string } | null>(
    null
  );
  const [blankChallenge, setBlankChallenge] = useState<BlankGameChallenge | null>(null);
  const [blankResult, setBlankResult] = useState<BlankCheckResult | null>(null);
  const [showDebugger, setShowDebugger] = useState(false);
  const [heldKeys, setHeldKeys] = useState<string[]>([]);
  const [breakpoints, setBreakpoints] = useState<number[]>([]);
  const [selectedStackIdx, setSelectedStackIdx] = useState<number | null>(null);
  const [debugResult, setDebugResult] = useState<ScriptDebugStepResult | null>(null);
  const [cursor, setCursor] = useState({ line: 1, col: 1, lineCount: Math.max(1, code.split('\n').length) });
  const [pyReady, setPyReady] = useState(() => isPythonRuntimeReady());
  const [pyLoading, setPyLoading] = useState(() => isPythonRuntimeLoading());
  const [pyError, setPyError] = useState<string | null>(() => getPythonRuntimeError());
  const [validation, setValidation] = useState(() => validateScriptDetailed(code));

  const [floatRect, setFloatRect] = useState(() => {
    const w = typeof window !== 'undefined' ? Math.min(1040, window.innerWidth - 48) : 960;
    const h = typeof window !== 'undefined' ? Math.min(680, window.innerHeight - 72) : 640;
    return {
      x: typeof window !== 'undefined' ? Math.max(16, Math.round((window.innerWidth - w) * 0.5)) : 40,
      y: typeof window !== 'undefined' ? Math.max(16, Math.round((window.innerHeight - h) * 0.5)) : 40,
      width: w,
      height: h,
    };
  });
  const [dockLeftWidth, setDockLeftWidth] = useState(640);
  const [dockBottomHeight, setDockBottomHeight] = useState(380);

  // モーダルを開いたタイミングでバックグラウンド Pyodide 読込を開始
  useEffect(() => {
    const unsub = onPythonRuntimeStatusChange(() => {
      setPyReady(isPythonRuntimeReady());
      setPyLoading(isPythonRuntimeLoading());
      setPyError(getPythonRuntimeError());
    });
    if (!isPythonRuntimeReady() && !isPythonRuntimeLoading()) {
      void preloadPythonRuntime().catch(() => {});
    }
    return unsub;
  }, []);

  // Pyodide 準備完了またはコード変更で CPython ast.parse 検証を更新
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setValidation(validateScriptDetailed(code));
    }, 180);
    return () => window.clearTimeout(timer);
  }, [code, pyReady]);

  // 指定行へジャンプ（サンプル改造ミッション等）
  useEffect(() => {
    if (!initialLine || initialLine < 1) return;
    const timer = window.setTimeout(() => {
      editorRef.current?.revealLine(initialLine);
    }, 140);
    return () => window.clearTimeout(timer);
  }, [initialLine, activeEntityId]);

  // 1行改造チャレンジの直接起動
  useEffect(() => {
    if (!initialOneLineChallengeId) return;
    setShowSidebar(true);
    setSidebarTab('challenge');
    setActiveChallengeId(initialOneLineChallengeId);
  }, [initialOneLineChallengeId]);

  // AI生成直後の穴埋めドリル自動起動（StrictMode二重実行ガード付き）
  useEffect(() => {
    if (!autoStartBlankDrill) {
      autoBlankStartedKeyRef.current = null;
      return;
    }
    const key = `${activeEntityId ?? entityName}:autoBlank`;
    if (autoBlankStartedKeyRef.current === key) return;
    autoBlankStartedKeyRef.current = key;
    setShowSidebar(true);
    setSidebarTab('challenge');
    const generated = createBlankChallenge(code, 2);
    if (!generated) {
      setBlankResult(null);
      setChallengeStatus({
        ok: false,
        message: '穴あき対象（apply_damage / raycast / self.vy / set_variable / transform 等）が見つかりませんでした。別のスクリプトを試すかコードを読んでみましょう。',
      });
      return;
    }
    setBlankChallenge(generated);
    setBlankResult(null);
    setChallengeStatus(null);
    onChangeCode(generated.blankedCode);
  }, [autoStartBlankDrill, activeEntityId, entityName, code, onChangeCode]);

  // 新規ランタイムエラー発生時に先生モード（診断タブ）を自動で開く
  useEffect(() => {
    const trimmed = runtimeError?.trim() || '';
    if (trimmed && trimmed !== lastRuntimeErrorRef.current) {
      setShowSidebar(true);
      setSidebarTab('coach');
    }
    lastRuntimeErrorRef.current = trimmed || undefined;
  }, [runtimeError]);

  useEffect(() => {
    setMissionBannerDismissed(false);
  }, [missionBanner?.titleJa]);

  // コード変更でデバッグセッションを自動リセット（ブレイクポイントは維持しつつ範囲外だけ除外）
  useEffect(() => {
    debugSessionRef.current = null;
    setDebugResult(null);
    setSelectedStackIdx(null);
    const maxLine = Math.max(1, code.split('\n').length);
    setBreakpoints((prev) => {
      const next = prev.filter((ln) => ln >= 1 && ln <= maxLine);
      return next.length === prev.length ? prev : next;
    });
  }, [code, activeEntityId]);

  useEffect(() => {
    debugSessionRef.current?.setBreakpoints(breakpoints);
  }, [breakpoints]);

  const closePopoutWindow = useCallback((): void => {
    const win = popoutWinRef.current;
    popoutWinRef.current = null;
    setPopoutContainer(null);
    if (win && !win.closed) {
      win.close();
    }
  }, []);

  useEffect(() => {
    return () => {
      closePopoutWindow();
    };
  }, [closePopoutWindow]);

  const switchLayoutMode = (nextMode: ScriptEditorLayoutMode): void => {
    setMinimized(false);
    if (nextMode === 'popout') {
      if (typeof window === 'undefined') return;
      try {
        const win = window.open(
          '',
          'blocka-script-editor',
          'width=1200,height=840,resizable=yes,scrollbars=no'
        );
        if (!win) return;
        const doc = win.document;
        doc.title = `Python Script Editor — ${entityName}`;
        doc.body.style.margin = '0';
        doc.body.style.padding = '0';
        doc.body.style.overflow = 'hidden';
        doc.body.style.background = '#111827';
        doc.body.style.color = '#f1f5f9';
        doc.body.style.fontFamily =
          'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

        let root = doc.getElementById('blocka-script-popout-root');
        if (!root) {
          root = doc.createElement('div');
          root.id = 'blocka-script-popout-root';
          root.style.width = '100vw';
          root.style.height = '100vh';
          root.style.display = 'flex';
          root.style.flexDirection = 'column';
          doc.body.appendChild(root);
        }

        const handleUnload = (): void => {
          popoutWinRef.current = null;
          setPopoutContainer(null);
          setLayoutMode((curr) => (curr === 'popout' ? lastInlineMode : curr));
        };
        win.addEventListener('beforeunload', handleUnload);

        popoutWinRef.current = win;
        setPopoutContainer(root);
        setLayoutMode('popout');
        win.focus();
      } catch {
        // ignore popup errors
      }
      return;
    }

    if (layoutMode === 'popout') {
      closePopoutWindow();
    }
    setLastInlineMode(nextMode);
    setLayoutMode(nextMode);
    saveLayout(nextMode);
  };

  const startHeaderDrag = (e: React.PointerEvent<HTMLDivElement>): void => {
    if (layoutMode !== 'floating') return;
    const target = e.target as HTMLElement;
    if (target.closest('button, select, input, label, a')) return;
    e.preventDefault();
    const startX = e.clientX;
    const startY = e.clientY;
    const origX = floatRect.x;
    const origY = floatRect.y;

    const onMove = (ev: PointerEvent): void => {
      const maxX = Math.max(0, window.innerWidth - 180);
      const maxY = Math.max(0, window.innerHeight - 60);
      setFloatRect((prev) => ({
        ...prev,
        x: Math.max(0, Math.min(maxX, origX + (ev.clientX - startX))),
        y: Math.max(0, Math.min(maxY, origY + (ev.clientY - startY))),
      }));
    };
    const onUp = (): void => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const startResize = (
    edge: 'right' | 'bottom' | 'corner' | 'top'
  ) => (e: React.PointerEvent<HTMLDivElement>): void => {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startY = e.clientY;
    const origFloat = { ...floatRect };
    const origDockLeft = dockLeftWidth;
    const origDockBottom = dockBottomHeight;

    const onMove = (ev: PointerEvent): void => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      if (layoutMode === 'dock-left') {
        const minW = 420;
        const maxW = Math.max(minW, Math.round(window.innerWidth * 0.85));
        setDockLeftWidth(Math.max(minW, Math.min(maxW, origDockLeft + dx)));
      } else if (layoutMode === 'dock-bottom') {
        const minH = 260;
        const maxH = Math.max(minH, Math.round(window.innerHeight * 0.82));
        setDockBottomHeight(Math.max(minH, Math.min(maxH, origDockBottom - dy)));
      } else if (layoutMode === 'floating') {
        const nextW =
          edge === 'right' || edge === 'corner'
            ? Math.max(480, Math.min(window.innerWidth - origFloat.x, origFloat.width + dx))
            : origFloat.width;
        const nextH =
          edge === 'bottom' || edge === 'corner'
            ? Math.max(300, Math.min(window.innerHeight - origFloat.y, origFloat.height + dy))
            : origFloat.height;
        setFloatRect((prev) => ({ ...prev, width: nextW, height: nextH }));
      }
    };
    const onUp = (): void => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const ensureDebugSession = (): ScriptDebugSession => {
    if (!debugSessionRef.current) {
      debugSessionRef.current = createScriptDebugSession({
        code,
        entityTemplate: entitySnapshot,
      });
    }
    debugSessionRef.current.setBreakpoints(breakpoints);
    return debugSessionRef.current;
  };

  const applyDebugResult = (res: ScriptDebugStepResult): void => {
    setDebugResult(res);
    setSelectedStackIdx(res.callStack.length > 0 ? res.callStack.length - 1 : null);
    if (res.currentLine !== null) {
      editorRef.current?.revealLine(res.currentLine);
    }
  };

  const toggleBreakpoint = (line: number): void => {
    const maxLine = Math.max(1, code.split('\n').length);
    if (line < 1 || line > maxLine) return;
    setBreakpoints((prev) => {
      const exists = prev.includes(line);
      if (!exists) {
        setShowDebugger(true);
        return [...prev, line].sort((a, b) => a - b);
      }
      return prev.filter((l) => l !== line);
    });
  };

  const handleRunToBreakpoint = (): void => {
    setShowDebugger(true);
    const session = ensureDebugSession();
    applyDebugResult(session.runToBreakpoint({ dt: 1 / 60, pressedKeys: heldKeys, maxFrames: 60 }));
  };

  const handleStepInto = (): void => {
    setShowDebugger(true);
    const session = ensureDebugSession();
    applyDebugResult(session.stepInto({ dt: 1 / 60, pressedKeys: heldKeys }));
  };

  const handleStepOver = (): void => {
    setShowDebugger(true);
    const session = ensureDebugSession();
    applyDebugResult(session.stepOver({ dt: 1 / 60, pressedKeys: heldKeys }));
  };

  const handleStepOut = (): void => {
    setShowDebugger(true);
    const session = ensureDebugSession();
    applyDebugResult(session.stepOut({ dt: 1 / 60, pressedKeys: heldKeys }));
  };

  const handleStepBack = (): void => {
    if (!debugSessionRef.current) return;
    applyDebugResult(debugSessionRef.current.stepBack());
  };

  const handleJumpToCall = (eventIndex: number): void => {
    if (!debugSessionRef.current) return;
    applyDebugResult(debugSessionRef.current.jumpToEvent(eventIndex));
  };

  const handleDebugStep = (frames: number): void => {
    const session = ensureDebugSession();
    applyDebugResult(session.step(frames, { dt: 1 / 60, pressedKeys: heldKeys }));
  };

  const handleDebugReset = (): void => {
    if (debugSessionRef.current) {
      debugSessionRef.current.reset();
      debugSessionRef.current.setBreakpoints(breakpoints);
    }
    setSelectedStackIdx(null);
    setDebugResult(null);
  };

  const handleDebuggerKeyDown = (e: React.KeyboardEvent<HTMLDivElement>): void => {
    if (e.key === 'F9') {
      e.preventDefault();
      toggleBreakpoint(cursor.line);
      return;
    }
    if (!showDebugger && breakpoints.length === 0) return;
    if (e.key === 'F5') {
      e.preventDefault();
      handleRunToBreakpoint();
    } else if (e.key === 'F10') {
      e.preventDefault();
      handleStepOver();
    } else if (e.key === 'F11') {
      e.preventDefault();
      if (e.shiftKey) {
        handleStepOut();
      } else {
        handleStepInto();
      }
    }
  };

  const toggleHeldKey = (keyCode: string): void => {
    setHeldKeys((prev) =>
      prev.includes(keyCode) ? prev.filter((k) => k !== keyCode) : [...prev, keyCode]
    );
  };

  const codeSmells = useMemo(() => analyzePythonCodeSmells(code), [code]);
  const activeError = debugResult?.error ?? validation.error ?? runtimeError;
  const teacherAdvice = useMemo(
    () =>
      explainPythonError(
        activeError,
        debugResult?.errorLine ?? validation.errorLine
      ),
    [activeError, debugResult?.errorLine, validation.errorLine]
  );

  if (minimized && layoutMode !== 'popout') {
    const pill = (
      <div
        style={{
          position: 'fixed',
          left: 14,
          bottom: 14,
          zIndex: 8500,
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          padding: '7px 12px',
          borderRadius: 10,
          background: 'rgba(15, 23, 42, 0.96)',
          border: '1px solid #38bdf8',
          boxShadow: '0 8px 24px rgba(0,0,0,0.5)',
          color: '#f1f5f9',
          fontSize: 12.5,
        }}
      >
        <strong style={{ color: '#38bdf8' }}>🐍 {entityName}</strong>
        <button type="button" style={btnStyle(true)} onClick={() => setMinimized(false)}>
          元に戻す
        </button>
        <button type="button" style={btnStyle()} onClick={onClose}>
          ✕
        </button>
      </div>
    );
    return typeof document !== 'undefined' ? createPortal(pill, document.body) : pill;
  }

  const isPopout = layoutMode === 'popout';
  const containerStyle: React.CSSProperties = isPopout
    ? {
        position: 'relative',
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        background: '#111827',
        color: '#f1f5f9',
      }
    : layoutMode === 'fullscreen'
      ? {
          position: 'fixed',
          inset: 0,
          zIndex: 8400,
          display: 'flex',
          flexDirection: 'column',
          background: '#111827',
          color: '#f1f5f9',
        }
      : layoutMode === 'dock-left'
        ? {
            position: 'fixed',
            left: 0,
            top: 0,
            bottom: 0,
            width: dockLeftWidth,
            zIndex: 8400,
            display: 'flex',
            flexDirection: 'column',
            background: '#111827',
            borderRight: '2px solid #38bdf8',
            boxShadow: '8px 0 32px rgba(0,0,0,0.45)',
            color: '#f1f5f9',
          }
        : layoutMode === 'dock-bottom'
          ? {
              position: 'fixed',
              left: 0,
              right: 0,
              bottom: 0,
              height: dockBottomHeight,
              zIndex: 8400,
              display: 'flex',
              flexDirection: 'column',
              background: '#111827',
              borderTop: '2px solid #38bdf8',
              boxShadow: '0 -8px 32px rgba(0,0,0,0.45)',
              color: '#f1f5f9',
            }
          : {
              position: 'fixed',
              left: floatRect.x,
              top: floatRect.y,
              width: floatRect.width,
              height: floatRect.height,
              zIndex: 8400,
              display: 'flex',
              flexDirection: 'column',
              background: '#111827',
              border: '1px solid #38bdf8',
              borderRadius: 10,
              overflow: 'hidden',
              boxShadow: '0 20px 60px rgba(0,0,0,0.65)',
              color: '#f1f5f9',
            };

  const runChallengeCheck = (challenge: OneLineChallenge): void => {
    const testTemplate =
      challenge.expectedCheck === 'damage_25'
        ? createEntity({ id: 'challenge_box', name: 'ChallengeBox', tag: 'enemy' })
        : undefined;
    if (!isPythonRuntimeReady()) {
      void preloadPythonRuntime().catch(() => {});
      setChallengeStatus({ ok: false, message: 'Pyodide 読込中です。数秒後にもう一度お試しください。' });
      return;
    }

    if (challenge.expectedCheck === 'jump_vy') {
      const s = createScriptDebugSession({ code, entityTemplate: testTemplate });
      const r = s.step(1, { dt: 1 / 60 });
      if (r.error) {
        setChallengeStatus({ ok: false, message: `エラー: ${r.error}` });
      } else if (r.velocity.vy >= 10) {
        setChallengeStatus({ ok: true, message: `🎉 クリア！ vy = ${r.velocity.vy} でジャンプ成功！` });
      } else {
        setChallengeStatus({ ok: false, message: `おしい！現在の vy は ${r.velocity.vy} です（10 以上にしよう）。` });
      }
      return;
    }

    if (challenge.expectedCheck === 'move_x_dt') {
      const s = createScriptDebugSession({ code, entityTemplate: testTemplate });
      const r = s.step(60, { dt: 1 / 60 });
      if (r.error) {
        setChallengeStatus({ ok: false, message: `エラー: ${r.error}` });
      } else if (r.transform.x >= 4.5 && r.transform.x <= 5.5) {
        setChallengeStatus({ ok: true, message: `🎉 クリア！ 1 秒で X = ${r.transform.x}m 移動しました！` });
      } else {
        setChallengeStatus({ ok: false, message: `おしい！1 秒後の X は ${r.transform.x}m です（4.5〜5.5m を目指そう）。` });
      }
      return;
    }

    const s = createScriptDebugSession({
      code,
      entityTemplate: createEntity({
        id: 'challenge_box',
        name: 'ChallengeBox',
        tag: 'enemy',
        components: {
          health: {
            maxHp: 100,
            hp: 100,
            team: 'enemy',
            invincibleTime: 0,
            destroyOnZero: false,
            showWorldHpBar: true,
          },
        },
      }),
    });
    const res = s.step(1, { dt: 1 / 60 });
    void testTemplate;
    if (res.error) {
      setChallengeStatus({ ok: false, message: `エラー: ${res.error}` });
    } else if (/apply_damage\s*\(/.test(code) && /25/.test(code)) {
      setChallengeStatus({ ok: true, message: '🎉 クリア！ apply_damage で 25 ダメージを呼べました！' });
    } else {
      setChallengeStatus({ ok: false, message: 'おしい！apply_damage(target, 25, "player", ctx) を書いてみましょう。' });
    }
  };

  const activeFrame =
    debugResult && debugResult.callStack.length > 0
      ? debugResult.callStack[
          selectedStackIdx !== null && selectedStackIdx < debugResult.callStack.length
            ? selectedStackIdx
            : debugResult.callStack.length - 1
        ]
      : null;

  const pauseBadgeText = (() => {
    if (!debugResult) return '待機中';
    if (debugResult.pauseReason === 'breakpoint' && debugResult.currentLine !== null) {
      return `● BP 停止 L${debugResult.currentLine}`;
    }
    if (debugResult.pauseReason === 'step' && debugResult.currentLine !== null) {
      return `⏸ Step L${debugResult.currentLine}`;
    }
    if (debugResult.pauseReason === 'exception') {
      return debugResult.errorLine ? `✗ 例外 L${debugResult.errorLine}` : '✗ 例外';
    }
    if (debugResult.pauseReason === 'max_frames') {
      return '60f BP未到達';
    }
    return `Frame ${debugResult.frameCount} 完了`;
  })();

  const editorBody = (
    <div style={containerStyle} onKeyDown={handleDebuggerKeyDown}>
      {/* リサイズハンドル */}
      {layoutMode === 'dock-left' && (
        <div
          onPointerDown={startResize('right')}
          style={{ position: 'absolute', top: 0, right: -4, bottom: 0, width: 8, cursor: 'ew-resize', zIndex: 10 }}
        />
      )}
      {layoutMode === 'dock-bottom' && (
        <div
          onPointerDown={startResize('top')}
          style={{ position: 'absolute', top: -4, left: 0, right: 0, height: 8, cursor: 'ns-resize', zIndex: 10 }}
        />
      )}
      {layoutMode === 'floating' && (
        <>
          <div
            onPointerDown={startResize('right')}
            style={{ position: 'absolute', top: 44, right: 0, bottom: 14, width: 7, cursor: 'ew-resize', zIndex: 10 }}
          />
          <div
            onPointerDown={startResize('bottom')}
            style={{ position: 'absolute', left: 14, right: 14, bottom: 0, height: 7, cursor: 'ns-resize', zIndex: 10 }}
          />
          <div
            onPointerDown={startResize('corner')}
            style={{ position: 'absolute', right: 0, bottom: 0, width: 14, height: 14, cursor: 'nwse-resize', zIndex: 11 }}
          />
        </>
      )}

      {/* ヘッダー */}
      <div
        onPointerDown={startHeaderDrag}
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 8,
          padding: '8px 12px',
          background: '#0f172a',
          borderBottom: '1px solid #1e293b',
          cursor: layoutMode === 'floating' ? 'move' : 'default',
          userSelect: 'none',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <strong style={{ color: '#38bdf8', fontSize: 13.5 }}>
            🐍 Python Script
          </strong>
          {scriptEntities && scriptEntities.length > 1 && onSelectScriptEntity ? (
            <select
              value={activeEntityId ?? ''}
              onChange={(e) => onSelectScriptEntity(e.target.value)}
              style={{
                background: '#1e293b',
                color: '#f1f5f9',
                border: '1px solid #334155',
                borderRadius: 5,
                padding: '3px 6px',
                fontSize: 12,
              }}
            >
              {scriptEntities.map((se) => (
                <option key={se.id} value={se.id}>
                  {se.name}
                </option>
              ))}
            </select>
          ) : (
            <span style={{ color: '#cbd5e1', fontSize: 12.5 }}>{entityName}</span>
          )}
          <span
            style={{
              fontSize: 11,
              fontWeight: 700,
              padding: '2px 7px',
              borderRadius: 999,
              background: pyReady
                ? 'rgba(16, 185, 129, 0.18)'
                : pyError
                  ? 'rgba(239, 68, 68, 0.2)'
                  : 'rgba(245, 158, 11, 0.18)',
              border: `1px solid ${pyReady ? '#10b981' : pyError ? '#ef4444' : '#f59e0b'}`,
              color: pyReady ? '#6ee7b7' : pyError ? '#fca5a5' : '#fde68a',
            }}
          >
            {pyReady ? 'CPython 3.14 Ready' : pyError ? 'Pyodide Error' : pyLoading ? 'Loading Pyodide...' : 'Pyodide Standby'}
          </span>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12 }}>
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => onToggleEnabled(e.target.checked)}
            />
            enabled
          </label>
          <select
            value=""
            onChange={(e) => {
              const tpl = SCRIPT_TEMPLATES.find((t) => t.key === e.target.value);
              if (tpl) onChangeCode(tpl.code);
            }}
            style={{
              background: '#1e293b',
              color: '#f1f5f9',
              border: '1px solid #334155',
              borderRadius: 5,
              padding: '3px 6px',
              fontSize: 12,
            }}
          >
            <option value="">テンプレート挿入...</option>
            {SCRIPT_TEMPLATES.map((tpl) => (
              <option key={tpl.key} value={tpl.key}>
                {tpl.label}
              </option>
            ))}
          </select>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
          <button type="button" style={btnStyle(showSidebar && sidebarTab === 'api')} onClick={() => { setShowSidebar(true); setSidebarTab('api'); }}>
            API
          </button>
          <button
            type="button"
            style={btnStyle(showSidebar && sidebarTab === 'coach')}
            onClick={() => {
              setShowSidebar(true);
              setSidebarTab('coach');
            }}
          >
            🧑‍🏫 診断{teacherAdvice ? '!' : codeSmells.length > 0 ? `(${codeSmells.length})` : ''}
          </button>
          <button
            type="button"
            style={btnStyle(showSidebar && sidebarTab === 'challenge')}
            onClick={() => {
              setShowSidebar(true);
              setSidebarTab('challenge');
            }}
          >
            🎯 1行課題
          </button>
          <button type="button" style={btnStyle(showDebugger)} onClick={() => setShowDebugger((v) => !v)}>
            🐞 デバッグ
          </button>
          {isPlaying && onStopPlay ? (
            <button
              type="button"
              style={{ ...btnStyle(true), background: '#991b1b', borderColor: '#f87171' }}
              onClick={onStopPlay}
            >
              ■ Stop
            </button>
          ) : (
            <button
              type="button"
              style={{ ...btnStyle(true), background: '#047857', borderColor: '#10b981' }}
              onClick={onPlayAndClose}
            >
              ▶ Play
            </button>
          )}
          {!isPopout && (
            <>
              <button type="button" style={btnStyle(layoutMode === 'dock-left')} title="左ドック" onClick={() => switchLayoutMode('dock-left')}>◧</button>
              <button type="button" style={btnStyle(layoutMode === 'dock-bottom')} title="下ドック" onClick={() => switchLayoutMode('dock-bottom')}>⬓</button>
              <button type="button" style={btnStyle(layoutMode === 'floating')} title="フローティング" onClick={() => switchLayoutMode('floating')}>❐</button>
              <button type="button" style={btnStyle(layoutMode === 'fullscreen')} title="全画面" onClick={() => switchLayoutMode('fullscreen')}>⛶</button>
              <button type="button" style={btnStyle()} title="別ウィンドウ" onClick={() => switchLayoutMode('popout')}>↗</button>
              <button type="button" style={btnStyle()} title="最小化" onClick={() => setMinimized(true)}>_</button>
            </>
          )}
          <button type="button" style={btnStyle()} onClick={onClose}>
            ✕
          </button>
        </div>
      </div>

      {/* ミッションバナー（サンプル改造ミッション起動時） */}
      {missionBanner && !missionBannerDismissed && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            padding: '7px 12px',
            background: 'linear-gradient(90deg, rgba(14, 116, 144, 0.45), rgba(67, 56, 202, 0.42))',
            borderBottom: '1px solid rgba(56, 189, 248, 0.4)',
            color: '#e0f2fe',
            fontSize: 12,
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
            <div style={{ fontWeight: 700, color: '#7dd3fc' }}>
              🛠️ ミッション: {missionBanner.titleJa}
              {initialLine ? ` (L${initialLine})` : ''}
            </div>
            <div style={{ fontSize: 11.5, color: '#e2e8f0', lineHeight: 1.4 }}>
              💡 {missionBanner.hintJa}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
            {initialLine && (
              <button
                type="button"
                style={btnStyle(true)}
                onClick={() => editorRef.current?.revealLine(initialLine)}
              >
                📍 L{initialLine}へ
              </button>
            )}
            <button
              type="button"
              style={btnStyle()}
              onClick={() => setMissionBannerDismissed(true)}
            >
              閉じる
            </button>
          </div>
        </div>
      )}

      {/* メイン編集領域 */}
      <div
        style={{
          flex: 1,
          minHeight: 0,
          display: 'flex',
          flexDirection: isNarrowViewport ? 'column' : 'row',
          overflow: 'hidden',
        }}
      >
        <div style={{ flex: 1, minWidth: 0, minHeight: 0, display: 'flex', padding: isNarrowViewport ? 4 : 8 }}>
          <CodeEditor
            ref={editorRef}
            value={code}
            onChange={onChangeCode}
            errorLine={debugResult?.errorLine ?? validation.errorLine ?? null}
            debugLine={debugResult?.paused ? debugResult.currentLine : null}
            breakpoints={breakpoints}
            onToggleBreakpoint={toggleBreakpoint}
            height="100%"
            fontSize={isNarrowViewport ? 14 : 13.5}
            onCursorChange={setCursor}
          />
        </div>

        {showSidebar && (
          <div
            style={{
              width: isNarrowViewport ? '100%' : sidebarTab === 'api' ? 350 : 280,
              maxHeight: isNarrowViewport ? '45%' : undefined,
              flexShrink: 0,
              background: '#0f172a',
              borderLeft: isNarrowViewport ? 'none' : '1px solid #1e293b',
              borderTop: isNarrowViewport ? '1px solid #334155' : 'none',
              overflowY: 'auto',
              padding: 10,
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}>
              <strong style={{ fontSize: 11.5, color: '#94a3b8' }}>
                {sidebarTab === 'api'
                  ? 'Python API リファレンス'
                  : sidebarTab === 'coach'
                    ? '🧑‍🏫 先生モード & 診断'
                    : '🎯 1行チャレンジ'}
              </strong>
              <button type="button" style={{ ...btnStyle(), padding: '2px 6px', fontSize: 10.5 }} onClick={() => setShowSidebar(false)}>
                閉じる
              </button>
            </div>

            {sidebarTab === 'api' && (
              <PythonApiReferencePanel
                onInsertSnippet={(snippet) => editorRef.current?.insertAtCursor(snippet)}
              />
            )}

            {sidebarTab === 'coach' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {teacherAdvice ? (
                  <div
                    style={{
                      background: 'rgba(127, 29, 29, 0.35)',
                      border: '1px solid #ef4444',
                      borderRadius: 8,
                      padding: 9,
                      fontSize: 11.5,
                      lineHeight: 1.5,
                    }}
                  >
                    <div style={{ color: '#fecaca', fontWeight: 700, marginBottom: 4 }}>
                      {teacherAdvice.errorType}
                      {teacherAdvice.line ? ` (L${teacherAdvice.line})` : ''}:{' '}
                      {teacherAdvice.summaryJa}
                    </div>
                    <div style={{ color: '#e2e8f0', marginBottom: 4 }}>
                      <strong>原因:</strong> {teacherAdvice.causeJa}
                    </div>
                    <div style={{ color: '#bbf7d0' }}>
                      <strong>直し方:</strong> {teacherAdvice.fixHintJa}
                    </div>
                    {teacherAdvice.exampleCode && (
                      <pre
                        style={{
                          margin: '6px 0 0',
                          padding: 6,
                          borderRadius: 5,
                          background: '#0b101b',
                          color: '#7dd3fc',
                          fontSize: 10.5,
                          overflowX: 'auto',
                        }}
                      >
                        {teacherAdvice.exampleCode}
                      </pre>
                    )}
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
                      {teacherAdvice.line && (
                        <button
                          type="button"
                          style={{ ...btnStyle(true), fontSize: 11 }}
                          onClick={() => editorRef.current?.revealLine(teacherAdvice.line!)}
                        >
                          L{teacherAdvice.line} へ移動
                        </button>
                      )}
                      {onOpenAIRepair && activeError && (
                        <button
                          type="button"
                          style={{
                            ...btnStyle(false),
                            fontSize: 11,
                            borderColor: '#f59e0b',
                            background: 'rgba(120, 53, 15, 0.82)',
                            color: '#fef3c7',
                          }}
                          onClick={() =>
                            onOpenAIRepair({
                              entityId: activeEntityId,
                              entityName,
                              error: activeError,
                              code,
                            })
                          }
                        >
                          🤖 AIでエラー修復
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div
                    style={{
                      background: 'rgba(6, 78, 59, 0.32)',
                      border: '1px solid #10b981',
                      borderRadius: 8,
                      padding: 8,
                      fontSize: 11.5,
                      color: '#a7f3d0',
                    }}
                  >
                    ✓ 現在エラーはありません！
                  </div>
                )}

                <div style={{ fontSize: 11.5, fontWeight: 700, color: '#94a3b8' }}>
                  コードの臭い診断 ({codeSmells.length})
                </div>
                {codeSmells.length === 0 ? (
                  <div style={{ fontSize: 11, color: '#64748b' }}>
                    気になる書き方・毎フレーム重い検索は見つかりませんでした。
                  </div>
                ) : (
                  codeSmells.map((sm) => (
                    <button
                      key={sm.id}
                      type="button"
                      onClick={() => editorRef.current?.revealLine(sm.line)}
                      style={{
                        textAlign: 'left',
                        background: sm.severity === 'warn' ? 'rgba(120, 53, 15, 0.3)' : '#1e293b',
                        border: `1px solid ${sm.severity === 'warn' ? '#f59e0b' : '#334155'}`,
                        borderRadius: 6,
                        padding: '6px 8px',
                        color: '#e2e8f0',
                        cursor: 'pointer',
                        fontSize: 11,
                        lineHeight: 1.45,
                      }}
                    >
                      <div style={{ color: sm.severity === 'warn' ? '#fde68a' : '#7dd3fc', fontWeight: 700 }}>
                        L{sm.line}: {sm.titleJa}
                      </div>
                      <div style={{ color: '#cbd5e1', marginTop: 2 }}>{sm.hintJa}</div>
                    </button>
                  ))
                )}
              </div>
            )}

            {sidebarTab === 'challenge' && (() => {
              const active =
                ONE_LINE_CHALLENGES.find((c) => c.id === activeChallengeId) ??
                ONE_LINE_CHALLENGES[0];
              return (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 11.5 }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    {ONE_LINE_CHALLENGES.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        style={{
                          ...btnStyle(c.id === active.id),
                          textAlign: 'left',
                          fontSize: 11.5,
                        }}
                        onClick={() => {
                          setActiveChallengeId(c.id);
                          setChallengeStatus(null);
                          onChangeCode(c.starterCode);
                        }}
                      >
                        {c.title}
                      </button>
                    ))}
                  </div>
                  <div style={{ background: '#1e293b', border: '1px solid #334155', borderRadius: 6, padding: 8, lineHeight: 1.5 }}>
                    <div style={{ color: '#fde68a', fontWeight: 700 }}>{active.title}</div>
                    <div style={{ color: '#e2e8f0', marginTop: 3 }}>{active.goal}</div>
                    <div style={{ color: '#94a3b8', marginTop: 4, fontSize: 11 }}>
                      💡 ヒント: {active.hint}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      style={{ ...btnStyle(), flex: 1 }}
                      onClick={() => {
                        setChallengeStatus(null);
                        onChangeCode(active.starterCode);
                      }}
                    >
                      お題をセット
                    </button>
                    <button
                      type="button"
                      style={{ ...btnStyle(true), flex: 1, background: '#047857', borderColor: '#10b981' }}
                      onClick={() => runChallengeCheck(active)}
                    >
                      ✓ 判定する
                    </button>
                  </div>
                  {challengeStatus && (
                    <div
                      style={{
                        borderRadius: 6,
                        padding: 8,
                        background: challengeStatus.ok ? 'rgba(6, 78, 59, 0.45)' : 'rgba(127, 29, 29, 0.4)',
                        border: `1px solid ${challengeStatus.ok ? '#10b981' : '#ef4444'}`,
                        color: challengeStatus.ok ? '#bbf7d0' : '#fecaca',
                        fontWeight: 700,
                      }}
                    >
                      {challengeStatus.message}
                    </div>
                  )}

                  {/* 今のコードから自動生成する「穴あきゲーム課題」 */}
                  <div
                    style={{
                      marginTop: 6,
                      paddingTop: 10,
                      borderTop: '1px solid #334155',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 6,
                    }}
                  >
                    <div style={{ color: '#c4b5fd', fontWeight: 700, fontSize: 12 }}>
                      🧩 穴あきゲーム生成（今のコード）
                    </div>
                    <div style={{ color: '#94a3b8', fontSize: 11, lineHeight: 1.45 }}>
                      開いている Python コードから重要な 1〜2 行を自動で空欄化し、AI が作ったゲームの核を体験学習できます。
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        style={{ ...btnStyle(true), flex: 1, background: '#5b21b6', borderColor: '#a78bfa' }}
                        onClick={() => {
                          const generated = createBlankChallenge(code, 2);
                          if (!generated) {
                            setBlankResult(null);
                            setChallengeStatus({
                              ok: false,
                              message: '穴あき対象（apply_damage / raycast / self.vy / set_variable / transform 等）が見つかりませんでした。',
                            });
                            return;
                          }
                          setBlankChallenge(generated);
                          setBlankResult(null);
                          onChangeCode(generated.blankedCode);
                        }}
                      >
                        穴あき化
                      </button>
                      {blankChallenge && (
                        <>
                          <button
                            type="button"
                            style={{ ...btnStyle(true), flex: 1, background: '#047857', borderColor: '#10b981' }}
                            onClick={() => setBlankResult(evaluateBlankChallenge(blankChallenge, code))}
                          >
                            答え合わせ
                          </button>
                          <button
                            type="button"
                            style={btnStyle()}
                            onClick={() => {
                              onChangeCode(blankChallenge.sourceCode);
                              setBlankChallenge(null);
                              setBlankResult(null);
                            }}
                          >
                            解答復元
                          </button>
                        </>
                      )}
                    </div>
                    {blankChallenge && (
                      <div
                        style={{
                          background: '#1e293b',
                          border: '1px solid #475569',
                          borderRadius: 6,
                          padding: 7,
                          fontSize: 11,
                          lineHeight: 1.45,
                        }}
                      >
                        {blankChallenge.blanks.map((b) => {
                          const slotRes = blankResult?.slots.find((s) => s.index === b.index);
                          return (
                            <div key={b.index} style={{ marginBottom: 4 }}>
                              <span style={{ color: slotRes?.solved ? '#86efac' : '#fde68a', fontWeight: 700 }}>
                                {slotRes ? (slotRes.solved ? '✓ ' : '○ ') : '○ '}穴 {b.index} (L{b.lineNumber}): {b.categoryJa}
                              </span>
                              <div style={{ color: '#94a3b8' }}>💡 {b.hintJa}</div>
                            </div>
                          );
                        })}
                        {blankResult && (
                          <div
                            style={{
                              marginTop: 5,
                              color: blankResult.passed ? '#86efac' : '#fca5a5',
                              fontWeight: 700,
                            }}
                          >
                            {blankResult.feedbackJa}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })()}
          </div>
        )}
      </div>

      {/* インエディタ・ラインデバッガ（ブレイクポイント / ステップ実行 / コールスタック / 呼び出し階層履歴） */}
      {showDebugger && (
        <div
          style={{
            height: 270,
            flexShrink: 0,
            borderTop: '1px solid #334155',
            background: '#0b101b',
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 5,
              padding: '5px 10px',
              borderBottom: '1px solid #1e293b',
              flexWrap: 'wrap',
              fontSize: 12,
            }}
          >
            <button
              type="button"
              style={{ ...btnStyle(true), background: '#047857', borderColor: '#10b981' }}
              title="ブレイクポイントまで続行（未設定時は1フレーム実行） [F5]"
              onClick={handleRunToBreakpoint}
            >
              ▶ 続行
            </button>
            <button
              type="button"
              style={btnStyle()}
              title="関数呼び出しを跨いで次の行へ [F10]"
              onClick={handleStepOver}
            >
              ⤵ Over
            </button>
            <button
              type="button"
              style={btnStyle()}
              title="次の実行行へ（関数の中に入る） [F11]"
              onClick={handleStepInto}
            >
              ↓ Into
            </button>
            <button
              type="button"
              style={btnStyle()}
              title="現在の関数を抜けるまで実行 [Shift+F11]"
              onClick={handleStepOut}
            >
              ↑ Out
            </button>
            <button
              type="button"
              disabled={!debugResult?.canStepBack}
              style={{
                ...btnStyle(),
                opacity: debugResult?.canStepBack ? 1 : 0.45,
                cursor: debugResult?.canStepBack ? 'pointer' : 'not-allowed',
              }}
              title="同一フレーム内で1行戻る"
              onClick={handleStepBack}
            >
              ← 戻る
            </button>
            <button type="button" style={btnStyle()} onClick={() => handleDebugStep(10)}>
              ⏩ 10f
            </button>
            <button type="button" style={btnStyle()} onClick={handleDebugReset}>
              ↺
            </button>
            <span style={{ color: '#64748b', marginLeft: 4, fontSize: 11 }}>キー:</span>
            {['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'KeyF'].map((k) => (
              <button
                key={k}
                type="button"
                style={{ ...btnStyle(heldKeys.includes(k)), padding: '2px 5px', fontSize: 11 }}
                onClick={() => toggleHeldKey(k)}
              >
                {k.replace('Key', '')}
              </button>
            ))}
            {breakpoints.length > 0 && (
              <button
                type="button"
                style={{ ...btnStyle(), padding: '2px 6px', fontSize: 11, color: '#fca5a5', borderColor: '#7f1d1d' }}
                title="すべてのブレイクポイントを解除"
                onClick={() => setBreakpoints([])}
              >
                ● BP:{breakpoints.length} 解除
              </button>
            )}
            <span
              style={{
                marginLeft: 'auto',
                fontSize: 11.5,
                fontWeight: 700,
                color:
                  debugResult?.pauseReason === 'breakpoint'
                    ? '#fde047'
                    : debugResult?.pauseReason === 'exception'
                      ? '#fca5a5'
                      : '#7dd3fc',
              }}
            >
              {pauseBadgeText} · F{debugResult?.frameCount ?? 0}
              {debugResult?.currentFunc ? ` · ${debugResult.currentFunc}` : ''}
              {debugResult?.traceTruncated ? ' · ⚠トレース上限' : ''}
            </span>
          </div>

          <div
            style={{
              flex: 1,
              minHeight: 0,
              display: 'grid',
              gridTemplateColumns: isNarrowViewport
                ? 'repeat(auto-fit, minmax(150px, 1fr))'
                : '0.95fr 1.25fr 1.1fr 1.05fr',
              gap: 8,
              padding: '6px 10px',
              overflowY: isNarrowViewport ? 'auto' : 'hidden',
              overflowX: 'hidden',
              fontFamily: 'ui-monospace, Menlo, Consolas, monospace',
              fontSize: 11.5,
            }}
          >
            {/* 1. コールスタック */}
            <div style={{ minWidth: 0, overflowY: 'auto', borderRight: '1px solid #1e293b', paddingRight: 8 }}>
              <div style={{ color: '#94a3b8', fontWeight: 700, marginBottom: 4 }}>
                コールスタック ({debugResult?.callStack.length ?? 0})
              </div>
              {!debugResult || debugResult.callStack.length === 0 ? (
                <div style={{ color: '#475569', lineHeight: 1.5 }}>
                  行番号をクリックで BP 設定（●）、
                  <br />
                  Into / 続行 で停止位置を表示
                </div>
              ) : (
                [...debugResult.callStack]
                  .map((frame, origIdx) => ({ frame, origIdx }))
                  .reverse()
                  .map(({ frame, origIdx }) => {
                    const isSelected =
                      selectedStackIdx !== null
                        ? origIdx === selectedStackIdx
                        : origIdx === debugResult.callStack.length - 1;
                    return (
                      <button
                        key={`${frame.func}-${frame.line}-${origIdx}`}
                        type="button"
                        onClick={() => {
                          setSelectedStackIdx(origIdx);
                          editorRef.current?.revealLine(frame.line);
                        }}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          width: '100%',
                          textAlign: 'left',
                          padding: '3px 6px',
                          marginBottom: 2,
                          borderRadius: 4,
                          border: `1px solid ${isSelected ? '#facc15' : 'transparent'}`,
                          background: isSelected ? 'rgba(250, 204, 21, 0.16)' : 'transparent',
                          color: isSelected ? '#fef08a' : '#cbd5e1',
                          cursor: 'pointer',
                          fontFamily: 'inherit',
                          fontSize: 11.5,
                        }}
                      >
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {frame.func}()
                        </span>
                        <span style={{ color: '#94a3b8', marginLeft: 6, flexShrink: 0 }}>
                          L{frame.line}
                        </span>
                      </button>
                    );
                  })
              )}
            </div>

            {/* 2. 呼び出し階層履歴 */}
            <div style={{ minWidth: 0, overflowY: 'auto', borderRight: '1px solid #1e293b', paddingRight: 8 }}>
              <div style={{ color: '#94a3b8', fontWeight: 700, marginBottom: 4 }}>
                呼び出し階層履歴 ({debugResult?.callHistory.length ?? 0})
              </div>
              {!debugResult || debugResult.callHistory.length === 0 ? (
                <div style={{ color: '#475569' }}>実行すると関数呼び出し階層を記録します</div>
              ) : (
                debugResult.callHistory.map((entry) => {
                  const isCurrFrame = entry.frameNumber === debugResult.frameCount;
                  const jumpIdx = entry.firstLineEventIndex ?? entry.eventIndex;
                  const isActiveCall =
                    isCurrFrame && debugResult.traceIndex === jumpIdx;
                  return (
                    <button
                      key={entry.id}
                      type="button"
                      disabled={!isCurrFrame}
                      title={
                        isCurrFrame
                          ? `この呼び出しへジャンプ (${entry.func} L${entry.line})`
                          : `過去フレーム (F${entry.frameNumber}) の履歴`
                      }
                      onClick={() => handleJumpToCall(jumpIdx)}
                      style={{
                        display: 'block',
                        width: '100%',
                        textAlign: 'left',
                        padding: '2px 4px',
                        paddingLeft: 4 + Math.min(entry.depth, 6) * 12,
                        marginBottom: 2,
                        borderRadius: 4,
                        border: `1px solid ${isActiveCall ? '#38bdf8' : 'transparent'}`,
                        background: isActiveCall ? 'rgba(56, 189, 248, 0.14)' : 'transparent',
                        color: isCurrFrame ? '#e2e8f0' : '#64748b',
                        cursor: isCurrFrame ? 'pointer' : 'default',
                        fontFamily: 'inherit',
                        fontSize: 11,
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      <span style={{ color: '#64748b', marginRight: 4 }}>F{entry.frameNumber}</span>
                      <span style={{ color: isCurrFrame ? '#7dd3fc' : '#64748b', fontWeight: 700 }}>
                        {entry.func}
                      </span>
                      <span style={{ color: '#94a3b8' }}>({entry.argsPreview})</span>
                      {entry.callerFunc && (
                        <span style={{ color: '#64748b' }}>
                          {' '}← {entry.callerFunc}:L{entry.callerLine}
                        </span>
                      )}
                      {entry.returnPreview !== undefined && (
                        <span style={{ color: '#86efac' }}> ⇒ {entry.returnPreview}</span>
                      )}
                      {entry.exception && (
                        <span style={{ color: '#f87171' }}> ✗ {entry.exception}</span>
                      )}
                    </button>
                  );
                })
              )}
            </div>

            {/* 3. ローカル変数 / Entity / state */}
            <div style={{ minWidth: 0, overflowY: 'auto', borderRight: '1px solid #1e293b', paddingRight: 8 }}>
              <div style={{ color: '#94a3b8', fontWeight: 700, marginBottom: 4 }}>
                変数ウォッチ
                {activeFrame ? ` (${activeFrame.func} L${activeFrame.line})` : ''}
              </div>
              {activeFrame && Object.keys(activeFrame.locals).length > 0 && (
                <div style={{ marginBottom: 6 }}>
                  <div style={{ color: '#fde68a', fontSize: 10.5, fontWeight: 700 }}>Locals</div>
                  {Object.entries(activeFrame.locals).map(([k, v]) => (
                    <div key={k} style={{ color: '#e2e8f0', lineHeight: 1.45, wordBreak: 'break-word' }}>
                      <span style={{ color: '#7dd3fc' }}>{k}</span> = {v}
                    </div>
                  ))}
                </div>
              )}
              {debugResult && (
                <div style={{ color: '#86efac', lineHeight: 1.45, marginBottom: 6 }}>
                  <div style={{ color: '#94a3b8', fontSize: 10.5, fontWeight: 700 }}>Entity</div>
                  <div>
                    pos: ({debugResult.transform.x}, {debugResult.transform.y}, {debugResult.transform.z}) · rotY: {debugResult.transform.rotationY}
                  </div>
                  <div>
                    vel: ({debugResult.velocity.vx}, {debugResult.velocity.vy}, {debugResult.velocity.vz})
                  </div>
                </div>
              )}
              <div style={{ color: '#94a3b8', fontSize: 10.5, fontWeight: 700 }}>state</div>
              <pre
                style={{
                  margin: 0,
                  color: '#cbd5e1',
                  whiteSpace: 'pre-wrap',
                  wordBreak: 'break-word',
                }}
              >
                {debugResult ? JSON.stringify(debugResult.state, null, 2) : '{}'}
              </pre>
            </div>

            {/* 4. 出力ログ */}
            <div style={{ minWidth: 0, overflowY: 'auto' }}>
              <div style={{ color: '#94a3b8', fontWeight: 700, marginBottom: 4 }}>
                出力ログ ({debugResult?.logs.length ?? 0})
              </div>
              {debugResult?.error && (
                <div style={{ color: '#f87171', marginBottom: 3, whiteSpace: 'pre-wrap' }}>
                  ✗ {debugResult.error}
                </div>
              )}
              {!debugResult || debugResult.logs.length === 0 ? (
                <div style={{ color: '#475569' }}>
                  本番シーンに影響せず実行できます（F5: 続行 / F9: BP / F10: Over / F11: Into）
                </div>
              ) : (
                debugResult.logs.map((l) => (
                  <div
                    key={l.id}
                    style={{
                      color:
                        l.level === 'error'
                          ? '#f87171'
                          : l.level === 'warn'
                            ? '#fbbf24'
                            : '#e2e8f0',
                      whiteSpace: 'pre-wrap',
                    }}
                  >
                    [{l.level}] {l.message}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* 下部ステータスバー */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 8,
          padding: '5px 12px',
          background: '#0b101b',
          borderTop: '1px solid #1e293b',
          fontSize: 11.5,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flexWrap: 'wrap' }}>
          {validation.error ? (
            <span style={{ color: '#fca5a5', fontWeight: 700 }}>
              ✗ {validation.errorLine ? `(L${validation.errorLine}) ` : ''}
              {validation.error}
            </span>
          ) : pyReady ? (
            <span style={{ color: '#4ade80', fontWeight: 700 }}>
              ✓ CPython 3.14 Syntax OK
            </span>
          ) : (
            <span style={{ color: '#fde68a', fontWeight: 600 }}>
              {pyError ? `Pyodide Error: ${pyError}` : '⏳ Pyodide 読込後に構文チェックが有効になります'}
            </span>
          )}
          {runtimeError && (
            <span
              style={{
                background: '#450a0a',
                border: '1px solid #ef4444',
                color: '#fecaca',
                padding: '1px 7px',
                borderRadius: 4,
                fontWeight: 600,
              }}
            >
              Runtime: {runtimeError}
            </span>
          )}
          {onOpenAIRepair && activeError && (
            <button
              type="button"
              onClick={() =>
                onOpenAIRepair({
                  entityId: activeEntityId,
                  entityName,
                  error: activeError,
                  code,
                })
              }
              style={{
                padding: '2px 8px',
                borderRadius: 5,
                border: '1px solid #f59e0b',
                background: 'rgba(120, 53, 15, 0.85)',
                color: '#fef3c7',
                fontSize: 11,
                fontWeight: 700,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              🤖 AIでエラー修復
            </button>
          )}
        </div>
        <div style={{ color: '#94a3b8', fontFamily: 'ui-monospace, Menlo, Consolas, monospace' }}>
          Ln {cursor.line}, Col {cursor.col} · {cursor.lineCount} 行 · Tab: 4スペース
        </div>
      </div>
    </div>
  );

  if (isPopout && popoutContainer) {
    const mainPill = (
      <div
        style={{
          position: 'fixed',
          left: 14,
          bottom: 14,
          zIndex: 8500,
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          padding: '7px 12px',
          borderRadius: 10,
          background: 'rgba(15, 23, 42, 0.96)',
          border: '1px solid #38bdf8',
          boxShadow: '0 8px 24px rgba(0,0,0,0.5)',
          color: '#f1f5f9',
          fontSize: 12.5,
        }}
      >
        <strong style={{ color: '#38bdf8' }}>↗ 別ウィンドウで編集中: {entityName}</strong>
        <button type="button" style={btnStyle(true)} onClick={() => popoutWinRef.current?.focus()}>
          前面表示
        </button>
        <button type="button" style={btnStyle()} onClick={() => switchLayoutMode(lastInlineMode)}>
          ↙ メインへ戻す
        </button>
        <button type="button" style={btnStyle()} onClick={onClose}>
          ✕
        </button>
      </div>
    );
    return (
      <>
        {createPortal(editorBody, popoutContainer)}
        {typeof document !== 'undefined' ? createPortal(mainPill, document.body) : mainPill}
      </>
    );
  }

  return typeof document !== 'undefined' ? createPortal(editorBody, document.body) : editorBody;
};
