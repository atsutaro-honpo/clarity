import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ACHIEVEMENT_TOAST_VAR_KEY,
  DIALOGUE_LAST_ID_VAR_KEY,
  DIALOGUE_VAR_KEY,
  GAME_ID_VAR_KEY,
  RESULT_VAR_KEY,
  type AIBridgeStateSnapshot,
  type AchievementToastPayload,
  ClarityAIBridgeClient,
  CombatRoyaleOverlays,
  type CameraMode,
  type CharacterAppearance,
  type ConsoleLogEntry,
  type CurriculumStageNumber,
  type EngineSnapshot,
  GameEngine,
  type GameResultPayload,
  type GizmoMode,
  type HudState,
  type SampleRemixMission,
  type ScriptBehavior,
  SimpleAABBPhysics,
  ThreeRenderer,
  type VariableValue,
  type VoxelBlockPreset,
  computeGameRank,
  createDefaultBehavior,
  createEntity,
  getPythonRuntimeError,
  getVoxelBlockIcons,
  isPythonRuntimeLoading,
  isPythonRuntimeReady,
  loadCompletedStages,
  markStageCompleted,
  onPythonRuntimeStatusChange,
  parseAchievementToast,
  parseDialogueState,
  parseResultPayload,
  preloadPythonRuntime,
  resolveMissionTarget,
  sampleSceneTerrainHeight,
} from './engine';
import {
  recordGameResult,
  unlockGameAchievement,
  type RecordGameResultSummary,
} from './utils/gameProgress';
import {
  clampUserSettings,
  loadUserSettings,
  saveUserSettings,
  type UserSettings,
} from './utils/userSettings';
import {
  formatKartTime,
  getKartBestTime,
  recordKartBestTime,
} from './utils/kartBestTimes';
import { SandboxGame } from './games/SandboxGame';
import type { TutorialDefinition } from './games/TutorialScenes';
import {
  WORLD_BIOME_PRESETS,
  createWorldPresetScene,
  type TimeOfDayKey,
  type WorldBiomeKey,
} from './games/WorldPresets';
import {
  DebugPanel,
  type GameKey,
  type PartPresetKey,
  type PhysicsKey,
} from './components/DebugPanel';
import type { UIExperienceMode } from './components/editor/editorStyles';
import type { TerrainScatterRequest } from './components/editor/InspectorPanel';
import { HelpTooltipLayer } from './components/HelpTooltipLayer';
import { ObjectBrowser } from './components/ObjectBrowser';
import { AssetBrowserDrawer, type StampTarget } from './components/AssetBrowserDrawer';
import { UIWidgetOverlay } from './components/UIWidgetOverlay';
import { MobileTouchControls } from './components/MobileTouchControls';
import { TopToolbar } from './components/TopToolbar';
import { ViewportOverlays } from './components/ViewportOverlays';
import { MobileBottomSheet, MobileWorkspaceNav } from './components/MobileWorkspaceNav';
import {
  CommandPaletteModal,
  buildEditorCommandPaletteActions,
} from './components/CommandPaletteModal';
import { StudioModalsHost, type ScriptModalLaunchOptions } from './components/StudioModalsHost';
import type { AIStudioLaunchIntent } from './studios/aiStudioLaunch';
import { SHOW_LEGACY_TUTORIALS, STAGE1_STORAGE_KEY } from './tutorials/tutorialConfig';
import { createBaseplateSceneJSON, createStarterScriptBoxOptions } from './tutorials/baseplateScene';
import type { Stage1StepId } from './tutorials/Stage1Tutorial';
import { TutorialStagesHost } from './tutorials/TutorialStagesHost';
import { useIsMobile } from './hooks/useIsMobile';
import { useEditorShortcuts } from './hooks/useEditorShortcuts';
import {
  INITIAL_HUD,
  INITIAL_SNAPSHOT,
  createGameByKey,
  createPresetOptions,
} from './components/editor/partPresets';
import { ASSET_CATALOG, getAssetById } from './games/AssetCatalog';
import { decodeProjectFromHash } from './utils/shareUrl';
import {
  clearAutosave,
  loadAutosave,
  saveAutosave,
  type AutosaveRecord,
} from './utils/autosave';
import {
  createCompactThumbnail,
  saveMyProject,
  type SavedProjectRecord,
} from './utils/myProjects';
import { FrameProfilerCard } from './components/PerfOverlay';

export const App: React.FC = () => {
  const canvasContainerRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const aiBridgeRef = useRef<ClarityAIBridgeClient | null>(null);

  const [hud, setHud] = useState<HudState>(INITIAL_HUD);
  const [aiBridgeState, setAiBridgeState] = useState<AIBridgeStateSnapshot>({
    status: 'disconnected',
    url: 'ws://127.0.0.1:4175',
    lastError: null,
    lastToolName: null,
    lastToolAt: null,
    toolCallCount: 0,
    reconnectAttempt: 0,
    autoReconnect: false,
    lastDiff: null,
    recentActivities: [],
  });
  const [mcpRequireConfirm, setMcpRequireConfirm] = useState<boolean>(() => {
    try {
      if (typeof window === 'undefined') return true;
      return window.localStorage.getItem('clarity_mcp_require_confirm_v1') !== '0';
    } catch {
      return true;
    }
  });
  const [showAIStudio, setShowAIStudio] = useState(false);
  const [aiStudioIntent, setAiStudioIntent] = useState<AIStudioLaunchIntent | null>(null);
  const [showLearningHub, setShowLearningHub] = useState(false);
  const [completedStages, setCompletedStages] = useState<CurriculumStageNumber[]>(() =>
    loadCompletedStages()
  );
  const [requestedTutorialStage, setRequestedTutorialStage] = useState<{
    stage: CurriculumStageNumber;
    token: number;
  } | null>(null);
  const [scriptModalEntityId, setScriptModalEntityId] = useState<string | null>(null);
  const [scriptModalOptions, setScriptModalOptions] = useState<ScriptModalLaunchOptions | null>(
    null
  );
  const [showCommandPalette, setShowCommandPalette] = useState(false);
  const [editorToast, setEditorToast] = useState<string | null>(null);
  const editorToastTimerRef = useRef<number | null>(null);
  const notifyEditorToast = useCallback((message: string) => {
    setEditorToast(message);
    if (editorToastTimerRef.current !== null) {
      window.clearTimeout(editorToastTimerRef.current);
    }
    editorToastTimerRef.current = window.setTimeout(() => {
      editorToastTimerRef.current = null;
      setEditorToast(null);
    }, 2200);
  }, []);
  const [userSettings, setUserSettings] = useState<UserSettings>(() => loadUserSettings());
  const [fpsPauseMenuOpen, setFpsPauseMenuOpen] = useState(false);
  const [fpsPointerLocked, setFpsPointerLocked] = useState(false);
  const [pyStatus, setPyStatus] = useState<{
    ready: boolean;
    loading: boolean;
    error: string | null;
  }>(() => ({
    ready: isPythonRuntimeReady(),
    loading: isPythonRuntimeLoading(),
    error: getPythonRuntimeError(),
  }));
  const [snapshot, setSnapshot] = useState<EngineSnapshot>(INITIAL_SNAPSHOT);
  const [variables, setVariables] = useState<Record<string, VariableValue>>({});
  const prevModeRef = useRef<EngineSnapshot['mode']>(INITIAL_SNAPSHOT.mode);
  const [activeGame, setActiveGame] = useState<GameKey>('sandbox');
  const [activePhysics, setActivePhysics] = useState<PhysicsKey>('aabb');
  const [activeTutorial, setActiveTutorial] = useState<TutorialDefinition | null>(null);
  const [loadedTutorials, setLoadedTutorials] = useState<readonly TutorialDefinition[]>([]);
  const { isMobile, isTouch } = useIsMobile();
  const [completedSteps, setCompletedSteps] = useState<Record<number, boolean>>({});
  const [showTutorialGuide, setShowTutorialGuide] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 900 : true
  );
  const [showEditorPanel, setShowEditorPanel] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 900 : true
  );
  const [uiMode, setUIMode] = useState<UIExperienceMode>(() => {
    try {
      if (typeof window !== 'undefined') {
        const saved = window.localStorage.getItem('clarity_ui_mode_v1');
        if (saved === 'beginner' || saved === 'standard' || saved === 'engineer') {
          return saved;
        }
      }
    } catch {
      // ignore storage errors
    }
    return 'standard';
  });
  const [stage1Step, setStage1Step] = useState<Stage1StepId | null>(() => {
    try {
      if (typeof window !== 'undefined') {
        if (window.localStorage.getItem(STAGE1_STORAGE_KEY) === '1') {
          return null;
        }
      }
    } catch {
      // ignore storage errors
    }
    return 'choose_mode';
  });
  const markStage1Done = useCallback((): void => {
    setStage1Step(null);
    try {
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(STAGE1_STORAGE_KEY, '1');
      }
    } catch {
      // ignore storage errors
    }
  }, []);
  const handleChangeUIMode = useCallback((next: UIExperienceMode): void => {
    setUIMode(next);
    try {
      if (typeof window !== 'undefined') {
        window.localStorage.setItem('clarity_ui_mode_v1', next);
      }
    } catch {
      // ignore storage errors
    }
  }, []);
  const [showObjectBrowser, setShowObjectBrowser] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1120 : false
  );
  const [showAssetBrowser, setShowAssetBrowser] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1120 : false
  );
  const [stampTarget, setStampTarget] = useState<StampTarget>(null);
  const [characterStudioState, setCharacterStudioState] = useState<{
    open: boolean;
    targetEntityId: string | null;
  }>({ open: false, targetEntityId: null });
  const [showVfxStudio, setShowVfxStudio] = useState(false);
  const [showObjectStudio, setShowObjectStudio] = useState(false);
  const [showBackgroundStudio, setShowBackgroundStudio] = useState(false);
  const [showSampleGallery, setShowSampleGallery] = useState(false);
  const [showMyProjectsModal, setShowMyProjectsModal] = useState(false);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [activeProjectName, setActiveProjectName] = useState<string>('マイワールド');
  const [playOnlyMode, setPlayOnlyMode] = useState(false);
  const [voxelIcons] = useState<Record<VoxelBlockPreset, string>>(() => getVoxelBlockIcons());
  const [pendingAutosave, setPendingAutosave] = useState<AutosaveRecord | null>(null);
  const [lastAutosaveAt, setLastAutosaveAt] = useState<number | null>(null);
  const [consoleLogs, setConsoleLogs] = useState<readonly ConsoleLogEntry[]>([]);
  const [pendingAIConfirm, setPendingAIConfirm] = useState<{
    id: number;
    toolName: string;
    summaryJa: string;
    queueLength: number;
  } | null>(null);
  const aiConfirmQueueRef = useRef<
    Array<{
      id: number;
      toolName: string;
      summaryJa: string;
      resolve: (allowed: boolean) => void;
    }>
  >([]);
  const nextAIConfirmIdRef = useRef(1);
  const loadTutorialRef = useRef<
    ((tutorial: TutorialDefinition, options?: { autoPlay?: boolean }) => Promise<void>) | null
  >(null);
  const autosaveArmedRef = useRef(false);

  const flushAIConfirmUI = useCallback((): void => {
    const head = aiConfirmQueueRef.current[0];
    setPendingAIConfirm(
      head
        ? {
            id: head.id,
            toolName: head.toolName,
            summaryJa: head.summaryJa,
            queueLength: aiConfirmQueueRef.current.length,
          }
        : null
    );
  }, []);

  const resolveCurrentAIConfirm = useCallback(
    (allowed: boolean): void => {
      const head = aiConfirmQueueRef.current.shift();
      if (head) {
        head.resolve(allowed);
      }
      flushAIConfirmUI();
    },
    [flushAIConfirmUI]
  );

  useEffect(() => {
    if (!pendingAIConfirm) return;
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        resolveCurrentAIConfirm(false);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [pendingAIConfirm, resolveCurrentAIConfirm]);

  const getScene = useCallback(() => engineRef.current?.scene ?? null, []);

  useEffect(() => {
    if (prevModeRef.current !== 'play' && snapshot.mode === 'play') {
      setShowTutorialGuide(false);
      setStampTarget(null);
      if (isMobile) {
        setShowEditorPanel(false);
        setShowObjectBrowser(false);
        setShowAssetBrowser(false);
      }
    }
    if (snapshot.mode !== 'play') {
      setFpsPointerLocked(false);
      setFpsPauseMenuOpen(false);
    }
    prevModeRef.current = snapshot.mode;
  }, [snapshot.mode, isMobile]);

  const lastRecordedKartFinishRef = useRef<string | null>(null);

  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const courseIdRaw = snapshot.variables.kart_course_id;
    if (typeof courseIdRaw !== 'string' || courseIdRaw.trim().length === 0) {
      lastRecordedKartFinishRef.current = null;
      return;
    }
    const courseId = courseIdRaw.trim();
    const finishTime = Number(snapshot.variables.kart_finish_time ?? 0);
    if (!Number.isFinite(finishTime) || finishTime <= 0) {
      lastRecordedKartFinishRef.current = null;
      const best = getKartBestTime(courseId);
      const expectedHud = `🏆 BEST ${formatKartTime(best)}`;
      if (snapshot.variables.kart_best_hud !== expectedHud) {
        engine.setVariable('kart_best_hud', expectedHud);
      }
      if (best !== null && snapshot.variables.kart_best_time !== best) {
        engine.setVariable('kart_best_time', best);
      }
      return;
    }
    const key = `${courseId}:${finishTime}`;
    if (lastRecordedKartFinishRef.current === key) return;
    lastRecordedKartFinishRef.current = key;
    const { bestTime, isNewRecord } = recordKartBestTime(courseId, finishTime);
    engine.setVariable('kart_best_time', bestTime);
    engine.setVariable(
      'kart_best_hud',
      isNewRecord
        ? `🏆 NEW RECORD! ${formatKartTime(bestTime)}`
        : `🏆 BEST ${formatKartTime(bestTime)}`
    );
  }, [
    snapshot.variables.kart_course_id,
    snapshot.variables.kart_finish_time,
    snapshot.variables.kart_best_hud,
    snapshot.variables.kart_best_time,
  ]);

  useEffect(() => {
    if (snapshot.mode !== 'play' || hud.phase !== 'playing') {
      setFpsPauseMenuOpen(false);
    }
  }, [snapshot.mode, hud.phase]);

  // === Phase 1 共通基盤: 会話 UI・実績トースト・リザルトランク永続セーブ ===
  const [achievementToast, setAchievementToast] = useState<AchievementToastPayload | null>(null);
  const lastAchievementKeyRef = useRef<string | null>(null);
  const [gameResultSummary, setGameResultSummary] = useState<RecordGameResultSummary | null>(null);
  const lastRecordedResultKeyRef = useRef<string | null>(null);

  const activeDialogue = useMemo(() => {
    if (snapshot.mode !== 'play' || hud.phase !== 'playing') return null;
    return parseDialogueState(variables[DIALOGUE_VAR_KEY]);
  }, [snapshot.mode, hud.phase, variables]);

  const handleDismissDialogue = useCallback((dialogueId: string): void => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setVariable(DIALOGUE_LAST_ID_VAR_KEY, dialogueId);
    engine.setVariable(DIALOGUE_VAR_KEY, '');
  }, []);

  const parsedResult = useMemo<GameResultPayload | null>(() => {
    const fromVar = parseResultPayload(variables[RESULT_VAR_KEY]);
    if (fromVar) return fromVar;
    if (snapshot.mode !== 'play' || (hud.phase !== 'clear' && hud.phase !== 'gameover')) {
      return null;
    }
    const gameIdRaw = variables[GAME_ID_VAR_KEY];
    const fallbackGameId =
      typeof gameIdRaw === 'string' && gameIdRaw.trim().length > 0
        ? gameIdRaw.trim()
        : activeTutorial?.id || activeProjectId || activeGame;
    const outcome: 'clear' | 'gameover' = hud.phase === 'clear' ? 'clear' : 'gameover';
    return {
      gameId: fallbackGameId,
      outcome,
      score: hud.score > 0 ? hud.score : undefined,
      rank: outcome === 'clear' && hud.score > 0 ? computeGameRank(hud.score) : undefined,
      subtitle: hud.message || undefined,
    };
  }, [snapshot.mode, hud.phase, hud.score, hud.message, variables, activeTutorial?.id, activeProjectId, activeGame]);

  useEffect(() => {
    if (snapshot.mode !== 'play') {
      lastAchievementKeyRef.current = null;
      setAchievementToast(null);
      return;
    }
    const rawToast = variables[ACHIEVEMENT_TOAST_VAR_KEY];
    if (typeof rawToast !== 'string' || !rawToast.trim()) return;
    if (lastAchievementKeyRef.current === rawToast) return;
    const parsed = parseAchievementToast(rawToast);
    if (!parsed) return;
    lastAchievementKeyRef.current = rawToast;
    const gameId =
      parsed.gameId ||
      (typeof variables[GAME_ID_VAR_KEY] === 'string' && variables[GAME_ID_VAR_KEY].trim()
        ? String(variables[GAME_ID_VAR_KEY]).trim()
        : activeTutorial?.id || activeProjectId || activeGame);
    unlockGameAchievement(gameId, parsed);
    setAchievementToast(parsed);
  }, [snapshot.mode, variables, activeTutorial?.id, activeProjectId, activeGame]);

  useEffect(() => {
    if (snapshot.mode !== 'play' || (hud.phase !== 'clear' && hud.phase !== 'gameover')) {
      lastRecordedResultKeyRef.current = null;
      setGameResultSummary(null);
      return;
    }
    if (!parsedResult) return;
    const runKey = `${parsedResult.gameId}:${parsedResult.outcome}:${parsedResult.score ?? ''}:${parsedResult.timeSeconds ?? ''}:${parsedResult.rank ?? ''}`;
    if (lastRecordedResultKeyRef.current === runKey) return;
    lastRecordedResultKeyRef.current = runKey;
    const summary = recordGameResult(parsedResult);
    setGameResultSummary(summary);
  }, [snapshot.mode, hud.phase, parsedResult]);

  const handleToggleMobileSheet = useCallback(
    (sheet: 'hierarchy' | 'assets' | 'editor'): void => {
      if (sheet === 'hierarchy') {
        setShowObjectBrowser((v) => {
          const next = !v;
          if (next) {
            setShowAssetBrowser(false);
            setShowEditorPanel(false);
          }
          return next;
        });
      } else if (sheet === 'assets') {
        setShowAssetBrowser((v) => {
          const next = !v;
          if (next) {
            setShowObjectBrowser(false);
            setShowEditorPanel(false);
          }
          return next;
        });
      } else {
        setShowEditorPanel((v) => {
          const next = !v;
          if (next) {
            setShowObjectBrowser(false);
            setShowAssetBrowser(false);
          }
          return next;
        });
      }
    },
    []
  );

  const handleVirtualKey = useCallback((code: string, down: boolean): void => {
    engineRef.current?.input.setVirtualKey(code, down);
  }, []);

  const handleVirtualAxis = useCallback((name: string, value: number): void => {
    engineRef.current?.input.setVirtualAxis(name, value);
  }, []);

  const handleClearVirtualKeys = useCallback((): void => {
    engineRef.current?.input.clearVirtualKeys();
  }, []);

  const handleVoxelAction = useCallback((action: 'break' | 'place'): void => {
    engineRef.current?.performVoxelAction(action);
  }, []);

  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    if (!stampTarget) {
      engine.setViewportClickInterceptor(null);
      return;
    }

    engine.setViewportClickInterceptor((point) => {
      const snap = engine.getSnapshot().gridSnap;
      const sx = snap ? Math.round(point.x / snap) * snap : point.x;
      const sz = snap ? Math.round(point.z / snap) * snap : point.z;
      const sy = point.y;

      if (stampTarget.kind === 'asset') {
        const asset = getAssetById(stampTarget.id);
        if (!asset) return false;
        engine.spawnEntitiesBatch(asset.buildEntities(sx, sy, sz));
        return true;
      }

      if (stampTarget.kind === 'prefab') {
        engine.spawnPrefabAt(stampTarget.name, { x: sx, y: sy + 0.8, z: sz });
        return true;
      }
      return false;
    });

    return () => {
      engine.setViewportClickInterceptor(null);
    };
  }, [stampTarget]);

  // Edit モードの 1.5 秒デバウンス自動保存（初回ロードで過去データを上書きしない）
  useEffect(() => {
    if (playOnlyMode || snapshot.mode !== 'edit') return;
    if (pendingAutosave) return;
    if (snapshot.history.pastCount > 0) {
      autosaveArmedRef.current = true;
    }
    if (!autosaveArmedRef.current) return;

    const timer = window.setTimeout(() => {
      const engine = engineRef.current;
      if (!engine || engine.getMode() !== 'edit') return;
      const now = Date.now();
      const ok = saveAutosave({
        savedAt: now,
        projectJson: engine.exportProjectJSON(),
        activeTutorialId: activeTutorial?.id ?? null,
      });
      if (ok) setLastAutosaveAt(now);
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [snapshot, activeTutorial, playOnlyMode, pendingAutosave]);

  useEffect(() => {
    const container = canvasContainerRef.current;
    if (!container) return;

    const engine = new GameEngine({
      container,
      renderer: new ThreeRenderer({ overlays: [new CombatRoyaleOverlays()] }),
      physics: new SimpleAABBPhysics(),
      game: new SandboxGame(),
      initialCameraMode: '3d',
    });
    engineRef.current = engine;

    const unsubHud = engine.onHudChange(setHud);
    const unsubSnap = engine.onSnapshotChange(setSnapshot);
    const unsubVars = engine.onVariablesChange(setVariables);
    const unsubConsole = engine.onConsoleChange(setConsoleLogs);
    const unsubPyStatus = onPythonRuntimeStatusChange(() => {
      setPyStatus({
        ready: isPythonRuntimeReady(),
        loading: isPythonRuntimeLoading(),
        error: getPythonRuntimeError(),
      });
    });
    const confirmQueue = aiConfirmQueueRef.current;
    const unsubPointerLock = engine.onFpsPointerLockChange((locked) => {
      setFpsPointerLocked(locked);
      if (locked) {
        setFpsPauseMenuOpen(false);
        engine.setPaused(false);
      } else if (engine.getMode() === 'play' && engine.getHud().phase === 'playing') {
        setFpsPauseMenuOpen(true);
      }
    });
    const aiBridge = new ClarityAIBridgeClient(engine, {
      resolveAsset: (assetId, x, y, z) =>
        getAssetById(assetId)?.buildEntities(x, y, z) ?? null,
      listAssets: () =>
        ASSET_CATALOG.map((a) => ({
          id: a.id,
          name: a.name,
          category: a.category,
          description: a.description,
        })),
      listSamples: async () => {
        const { TUTORIAL_SCENES } = await import('./games/TutorialScenes');
        return TUTORIAL_SCENES.map((t) => ({
          id: t.id,
          title: t.title,
          category: t.category,
          summary: t.summary,
        }));
      },
      loadSample: async (sampleId, opts) => {
        const { TUTORIAL_SCENES } = await import('./games/TutorialScenes');
        const target = TUTORIAL_SCENES.find((t) => t.id === sampleId);
        if (!target || !loadTutorialRef.current) return null;
        await loadTutorialRef.current(target, { autoPlay: Boolean(opts?.autoPlay) });
        const snap = engine.getSnapshot();
        return {
          id: target.id,
          title: target.title,
          entityCount: snap.entities.length,
          uiWidgetCount: snap.uiWidgets.length,
          mode: snap.mode,
        };
      },
      listWorldPresets: () =>
        WORLD_BIOME_PRESETS.map(({ key, label, description }) => ({
          key,
          label,
          description,
        })),
      loadWorldPreset: (biome, timeOfDay) => {
        const matched = WORLD_BIOME_PRESETS.find((b) => b.key === biome);
        if (!matched) return null;
        const safeTime =
          timeOfDay === 'morning' ||
          timeOfDay === 'day' ||
          timeOfDay === 'sunset' ||
          timeOfDay === 'night'
            ? timeOfDay
            : 'day';
        setActiveGame('sandbox');
        setActiveTutorial(null);
        engine.setGame(new SandboxGame());
        engine.importSceneJSON(JSON.stringify(createWorldPresetScene(matched.key, safeTime)));
        engine.setCameraMode('3d');
        return {
          biome: matched.key,
          timeOfDay: safeTime,
          entityCount: engine.scene.getAll().length,
        };
      },
      confirmAction: (toolName, summaryJa) =>
        new Promise<boolean>((resolve) => {
          aiConfirmQueueRef.current.push({
            id: nextAIConfirmIdRef.current++,
            toolName,
            summaryJa,
            resolve,
          });
          flushAIConfirmUI();
        }),
    });
    aiBridgeRef.current = aiBridge;
    const unsubBridge = aiBridge.onChange(setAiBridgeState);

    // 同一タブでの HMR / リロード時は sessionStorage に保持されたローカル MCP 接続情報を自動復元
    // また localhost/127.0.0.1 環境では ?mcpPort=4175&mcpToken=... によるワンクリック接続もサポート（トークンは即座に URL から除去）
    try {
      if (typeof window !== 'undefined') {
        const savedConfirm = window.localStorage.getItem('clarity_mcp_require_confirm_v1');
        if (savedConfirm === '0') aiBridge.setRequireConfirm(false);
        else if (savedConfirm === '1') aiBridge.setRequireConfirm(true);

        const isLocalHost =
          window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost';
        const params = new URLSearchParams(window.location.search);
        const queryToken = params.get('mcpToken')?.trim() ?? '';
        const queryPortRaw = params.get('mcpPort')?.trim() ?? '4175';
        const queryPort = Number(queryPortRaw);

        if (isLocalHost && queryToken && Number.isInteger(queryPort) && queryPort >= 1 && queryPort <= 65535) {
          const quickUrl = `ws://127.0.0.1:${queryPort}`;
          params.delete('mcpToken');
          params.delete('mcpPort');
          const nextSearch = params.toString();
          const cleanedUrl =
            window.location.pathname +
            (nextSearch ? `?${nextSearch}` : '') +
            window.location.hash;
          window.history.replaceState(null, '', cleanedUrl);
          window.sessionStorage.setItem(
            'clarity_mcp_session_v1',
            JSON.stringify({ url: quickUrl, token: queryToken })
          );
          aiBridge.connect(quickUrl, queryToken, { autoReconnect: true });
        } else {
          const rawSession = window.sessionStorage.getItem('clarity_mcp_session_v1');
          if (rawSession) {
            const parsed = JSON.parse(rawSession) as { url?: unknown; token?: unknown };
            if (typeof parsed.url === 'string' && typeof parsed.token === 'string' && parsed.token.trim()) {
              aiBridge.connect(parsed.url, parsed.token, { autoReconnect: true });
            }
          }
        }
      }
    } catch {
      // sessionStorage / localStorage 利用不可環境では自動再接続をスキップ
    }

    void engine.start().then(async () => {
      const initialSettings = loadUserSettings();
      engine.setMouseSensitivity(initialSettings.mouseSensitivity);
      engine.setInvertY(initialSettings.invertY);
      engine.setFpsFov(initialSettings.fpsFov);
      engine.setMasterVolume(initialSettings.masterVolume);
      engine.setBgmVolume(initialSettings.bgmVolume);
      engine.setSfxVolume(initialSettings.sfxVolume);

      try {
        if (typeof window !== 'undefined') {
          const savedWater = window.localStorage.getItem('blocka_realistic_water_v1');
          if (savedWater === '0' || savedWater === 'false') {
            engine.setRealisticWater(false);
          } else if (savedWater === '1' || savedWater === 'true') {
            engine.setRealisticWater(true);
          }
          const savedEnv = window.localStorage.getItem('blocka_realistic_env_v1');
          if (savedEnv === '0' || savedEnv === 'false') {
            engine.setRealisticEnvironment(false);
          } else if (savedEnv === '1' || savedEnv === 'true') {
            engine.setRealisticEnvironment(true);
          }
          const savedCinematic = window.localStorage.getItem('blocka_cinematic_gfx_v1');
          if (savedCinematic === '0' || savedCinematic === 'false') {
            engine.setCinematicGraphics(false);
          } else if (savedCinematic === '1' || savedCinematic === 'true') {
            engine.setCinematicGraphics(true);
          }
        }
      } catch {
        // localStorage 利用不可環境では既定値を使用
      }

      // 単体 HTML / Tauri EXE 埋め込み (<script id="blocka-project">) または #play=... 共有リンクで開かれた場合はプレイ専用フルスクリーンモードで自動起動
      const embeddedProjectEl =
        typeof document !== 'undefined' ? document.getElementById('blocka-project') : null;
      const embeddedJson =
        embeddedProjectEl?.textContent?.trim() &&
        embeddedProjectEl.getAttribute('type') === 'application/json'
          ? embeddedProjectEl.textContent.trim()
          : null;
      const sharedJson =
        embeddedJson ?? (await decodeProjectFromHash(window.location.hash).catch(() => null));
      if (sharedJson) {
        setPlayOnlyMode(true);
        setShowEditorPanel(false);
        setActiveTutorial(null);
        engine.importProjectJSON(sharedJson);
        engine.play();
        return;
      }

      // 新カリキュラムモードではシンプルな広場1枚（Baseplate）から開始する
      if (SHOW_LEGACY_TUTORIALS) {
        void import('./games/TutorialScenes').then(({ TUTORIAL_SCENES }) => {
          setLoadedTutorials(TUTORIAL_SCENES);
          const firstTutorial = TUTORIAL_SCENES[0];
          if (firstTutorial) {
            setActiveTutorial(firstTutorial);
            if (firstTutorial.createSceneJSON) {
              engine.importSceneJSON(JSON.stringify(firstTutorial.createSceneJSON()));
            }
            engine.setCameraMode(firstTutorial.cameraMode);
          }
        });
      } else {
        engine.importSceneJSON(JSON.stringify(createBaseplateSceneJSON()));
        engine.setCameraMode('3d');
      }

      // 前回の自動保存データがあれば非ブロッキング復元バナーを表示
      const saved = loadAutosave();
      if (saved) {
        setPendingAutosave(saved);
      }
    });

    return () => {
      while (confirmQueue.length > 0) {
        confirmQueue.shift()?.resolve(false);
      }
      setPendingAIConfirm(null);
      unsubHud();
      unsubSnap();
      unsubVars();
      unsubConsole();
      unsubPyStatus();
      unsubPointerLock();
      unsubBridge();
      aiBridge.disconnect();
      aiBridgeRef.current = null;
      engine.dispose();
      engineRef.current = null;
    };
  }, [flushAIConfirmUI]);

  useEffect(() => {
    return () => {
      if (editorToastTimerRef.current !== null) {
        window.clearTimeout(editorToastTimerRef.current);
      }
    };
  }, []);

  useEditorShortcuts(engineRef, {
    onClearStampTarget: () => setStampTarget(null),
    onToggleCommandPalette: () => setShowCommandPalette((v) => !v),
    onQuickSave: () => {
      if (playOnlyMode) return;
      void handleSaveMyProject(activeProjectName || 'マイプロジェクト', activeProjectId ?? undefined)
        .then((saved) => {
          if (saved) {
            notifyEditorToast(`💾 「${saved.name}」を保存しました`);
          }
        })
        .catch(() => {
          notifyEditorToast('保存に失敗しました');
        });
    },
    onNotifyToast: notifyEditorToast,
  });

  const handleSelectGame = (key: GameKey): void => {
    setActiveGame(key);
    setActiveTutorial(null);
    if (key === 'kart') {
      void import('./games/KartSampleGame').then(({ KartSampleGame }) => {
        engineRef.current?.setGame(new KartSampleGame());
      });
      return;
    }
    engineRef.current?.setGame(createGameByKey(key));
  };

  const applyPhysicsByKey = (key: PhysicsKey): Promise<void> => {
    const engine = engineRef.current;
    if (!engine) return Promise.resolve();
    setActivePhysics(key);
    if (key === 'rapier') {
      return import('./engine/physics/RapierPhysics')
        .then(({ RapierPhysics }) => engine.setPhysicsEngine(new RapierPhysics()))
        .catch((err) => {
          console.error('Failed to load RapierPhysics:', err);
          setActivePhysics('aabb');
          return engine.setPhysicsEngine(new SimpleAABBPhysics());
        });
    }
    return engine.setPhysicsEngine(new SimpleAABBPhysics());
  };

  const handleLoadTutorial = async (
    tutorial: TutorialDefinition,
    options?: { autoPlay?: boolean; playOnly?: boolean }
  ): Promise<void> => {
    const engine = engineRef.current;
    if (!engine) return;
    setShowSampleGallery(false);
    setActiveProjectId(null);
    setActiveProjectName(tutorial.title);
    setActiveTutorial(tutorial);
    setCompletedSteps({});
    setShowTutorialGuide(!options?.autoPlay);
    if (options?.playOnly) {
      setPlayOnlyMode(true);
      setShowObjectBrowser(false);
      setShowAssetBrowser(false);
      setShowEditorPanel(false);
      setStampTarget(null);
    } else if (options?.autoPlay === false) {
      setPlayOnlyMode(false);
    }

    const physicsReady = tutorial.recommendedPhysics
      ? applyPhysicsByKey(tutorial.recommendedPhysics)
      : Promise.resolve();

    if (tutorial.createCustomGame) {
      const custom = tutorial.createCustomGame();
      setActiveGame('sandbox');
      engine.setGame(custom);
    } else if (tutorial.createProjectJSON) {
      setActiveGame('sandbox');
      engine.setGame(new SandboxGame());
      engine.importProjectJSON(JSON.stringify(tutorial.createProjectJSON()));
    } else if (tutorial.createSceneJSON) {
      setActiveGame('sandbox');
      engine.setGame(new SandboxGame());
      engine.importSceneJSON(JSON.stringify(tutorial.createSceneJSON()));
    }
    engine.setCameraMode(tutorial.cameraMode);

    const hasScript =
      Boolean(options?.autoPlay) ||
      engine.scene.findByComponent('script').length > 0;
    if (hasScript) {
      void preloadPythonRuntime().catch(() => {});
    }

    if (options?.autoPlay) {
      closeAllMobileSheets();
      if (tutorial.recommendedPhysics === 'rapier') {
        await physicsReady;
        engineRef.current?.play();
      } else {
        engine.play();
      }
    }
  };
  loadTutorialRef.current = handleLoadTutorial;

  const handleSaveMyProject = async (
    name: string,
    overwriteId?: string
  ): Promise<SavedProjectRecord | null> => {
    const engine = engineRef.current;
    if (!engine) return null;
    const rawThumb = engine.captureViewport('image/jpeg');
    const thumbnailDataUrl = await createCompactThumbnail(rawThumb);
    const saved = await saveMyProject({
      id: overwriteId,
      name,
      projectJson: engine.exportProjectJSON(),
      entityCount: engine.scene.getAll().length,
      sourceTutorialId: activeTutorial?.id ?? null,
      thumbnailDataUrl,
    });
    setActiveProjectId(saved.id);
    setActiveProjectName(saved.name);
    return saved;
  };

  const handleLoadMyProject = (
    record: SavedProjectRecord,
    options?: { autoPlay?: boolean }
  ): void => {
    const engine = engineRef.current;
    if (!engine) return;
    setShowMyProjectsModal(false);
    setActiveGame('sandbox');
    engine.setGame(new SandboxGame());
    engine.importProjectJSON(record.projectJson);
    setActiveProjectId(record.id);
    setActiveProjectName(record.name);
    setActiveTutorial(null);
    setShowTutorialGuide(false);
    if (engine.scene.findByComponent('script').length > 0 || options?.autoPlay) {
      void preloadPythonRuntime().catch(() => {});
    }
    if (options?.autoPlay) {
      closeAllMobileSheets();
      engine.play();
    }
  };

  const handleSelectPhysics = (key: PhysicsKey): void => {
    void applyPhysicsByKey(key);
  };

  const handleSpawnPreset = (preset: PartPresetKey, voxelType?: VoxelBlockPreset): void => {
    engineRef.current?.addEntity(
      createPresetOptions(preset, snapshot.entities.length + 1, voxelType)
    );
  };

  const handleLoadWorldPreset = (biome: WorldBiomeKey, timeOfDay: TimeOfDayKey): void => {
    const engine = engineRef.current;
    if (!engine) return;
    setActiveGame('sandbox');
    setActiveTutorial(null);
    engine.setGame(new SandboxGame());
    engine.importSceneJSON(JSON.stringify(createWorldPresetScene(biome, timeOfDay)));
    engine.setCameraMode('3d');
  };

  const handleApplyCharacter = (
    entityId: string,
    name: string,
    appearance: CharacterAppearance
  ): void => {
    engineRef.current?.updateEntity(entityId, {
      name,
      renderable: {
        type: 'character3d',
        color: appearance.shirtColor,
        character: appearance,
      },
    });
    setCharacterStudioState({ open: false, targetEntityId: null });
  };

  const handleSpawnCharacter = (
    role: 'player' | 'npc',
    name: string,
    appearance: CharacterAppearance
  ): void => {
    const engine = engineRef.current;
    if (!engine) return;
    const jitterX = Number(((Math.random() - 0.5) * 3).toFixed(2));
    const isBeast = appearance.proportions === 'beast';
    const isAnimal = appearance.proportions === 'animal';
    const added = engine.addEntity({
      name,
      tag: role === 'player' ? 'player' : isAnimal ? 'animal' : 'enemy',
      transform: isBeast
        ? { x: jitterX, y: 1.8, z: 0, width: 1.4, height: 2.5, depth: 1.8 }
        : isAnimal
          ? { x: jitterX, y: 1.0, z: 0, width: 0.9, height: 1.15, depth: 1.25 }
          : { x: jitterX, y: 1.5, z: 0, width: 0.9, height: 1.8, depth: 0.75 },
      renderable: {
        type: 'character3d',
        color: appearance.shirtColor,
        character: appearance,
      },
      gravityScale: 1,
      components:
        role === 'player'
          ? { playerControl: createDefaultBehavior('playerControl') }
          : { patrol: createDefaultBehavior('patrol') },
    });
    engine.focusEntity(added.id);
    setCharacterStudioState({ open: false, targetEntityId: null });
  };

  const handleSaveCharacterPrefab = (
    name: string,
    appearance: CharacterAppearance
  ): void => {
    const engine = engineRef.current;
    if (!engine) return;
    const template = createEntity({
      name,
      tag: 'character',
      transform: { x: 0, y: 1.5, z: 0, width: 0.9, height: 1.8, depth: 0.75 },
      renderable: {
        type: 'character3d',
        color: appearance.shirtColor,
        character: appearance,
      },
      gravityScale: 1,
    });
    engine.registerPrefab(name, template);
  };

  const closeAllMobileSheets = useCallback((): void => {
    setShowObjectBrowser(false);
    setShowAssetBrowser(false);
    setShowEditorPanel(false);
  }, []);

  const handleOpenCharacterStudio = (entityId?: string | null): void => {
    const targetEntityId =
      entityId !== undefined
        ? entityId
        : snapshot.entities.find((e) => e.id === snapshot.selectedEntityId)
              ?.renderable.type === 'character3d'
          ? snapshot.selectedEntityId
          : null;
    setCharacterStudioState({ open: true, targetEntityId });
  };

  const handleOpenScriptModal = (entityId: string): void => {
    const engine = engineRef.current;
    if (!engine) return;
    const target = engine.scene.get(entityId);
    if (!target) return;
    if (!target.components.script) {
      engine.setEntityComponent(entityId, 'script', createDefaultBehavior('script'));
    }
    engine.selectEntity(entityId, false);
    void preloadPythonRuntime().catch(() => {});
    setScriptModalOptions(null);
    setScriptModalEntityId(entityId);
  };

  const handleOpenScriptBlankDrill = useCallback((entityId: string): void => {
    const engine = engineRef.current;
    if (!engine) return;
    const target = engine.scene.get(entityId);
    if (!target || !target.components.script) return;
    setShowAIStudio(false);
    setAiStudioIntent(null);
    engine.selectEntity(entityId, false);
    void preloadPythonRuntime().catch(() => {});
    setScriptModalOptions({ autoStartBlankDrill: true });
    setScriptModalEntityId(entityId);
  }, []);

  const handleStartLearningStage = useCallback((stage: CurriculumStageNumber): void => {
    setShowLearningHub(false);
    setPlayOnlyMode(false);
    setRequestedTutorialStage({ stage, token: Date.now() });
  }, []);

  const handleStartOneLineChallenge = useCallback((challengeId: string): void => {
    const engine = engineRef.current;
    if (!engine) return;
    setShowLearningHub(false);
    setPlayOnlyMode(false);
    if (engine.getSnapshot().mode === 'play') {
      engine.stopPlay();
    }
    let target = engine.getSnapshot().entities.find((e) => Boolean(e.components.script));
    if (!target) {
      target = engine.addEntity(createStarterScriptBoxOptions());
    }
    engine.selectEntity(target.id, false);
    engine.focusEntity(target.id);
    void preloadPythonRuntime().catch(() => {});
    setScriptModalOptions({ initialOneLineChallengeId: challengeId });
    setScriptModalEntityId(target.id);
  }, []);

  const handleStartRemixMission = async (mission: SampleRemixMission): Promise<void> => {
    const engine = engineRef.current;
    if (!engine) return;
    setShowLearningHub(false);
    setPlayOnlyMode(false);
    const { TUTORIAL_SCENES } = await import('./games/TutorialScenes');
    const tutorial = TUTORIAL_SCENES.find((t) => t.id === mission.tutorialId);
    if (!tutorial) {
      notifyEditorToast('対象サンプルが見つかりませんでした');
      return;
    }
    await handleLoadTutorial(tutorial, { autoPlay: false, playOnly: false });
    const target = resolveMissionTarget(engine.getSnapshot().entities, mission);
    if (!target) {
      notifyEditorToast('このサンプルにスクリプト Entity がありません');
      return;
    }
    engine.selectEntity(target.entity.id, false);
    void preloadPythonRuntime().catch(() => {});
    setScriptModalOptions({
      initialLine: target.line,
      missionBanner: { titleJa: mission.titleJa, hintJa: mission.hintJa },
    });
    setScriptModalEntityId(target.entity.id);
  };

  const handleOpenAIStudio = useCallback((intent?: AIStudioLaunchIntent): void => {
    setAiStudioIntent(intent ?? null);
    setShowAIStudio(true);
  }, []);

  const handleOpenAIStudioForEntity = useCallback(
    (entityId: string, repairError?: string): void => {
      const ent = engineRef.current?.scene.get(entityId);
      const entName = ent?.name ?? entityId;
      const code = (ent?.components.script as ScriptBehavior | undefined)?.code;
      if (repairError) {
        handleOpenAIStudio({
          mode: 'scoped_remix',
          targetEntityId: entityId,
          initialIdeaJa: `「${entName}」の Python エラーを修正して、意図通りに動くよう整えて`,
          repairContext: {
            entityId,
            entityName: entName,
            error: repairError,
            code,
          },
        });
      } else {
        handleOpenAIStudio({
          mode: 'scoped_remix',
          targetEntityId: entityId,
          initialIdeaJa: `「${entName}」の見た目・動き・スクリプトをアップグレードして`,
        });
      }
    },
    [handleOpenAIStudio]
  );

  const handleOpenAIRepairFromLog = useCallback(
    (entry: ConsoleLogEntry): void => {
      const ent = entry.entityId ? engineRef.current?.scene.get(entry.entityId) : undefined;
      const code = (ent?.components.script as ScriptBehavior | undefined)?.code;
      handleOpenAIStudio({
        mode: ent ? 'scoped_remix' : 'remix',
        targetEntityId: ent?.id,
        repairContext: {
          entityId: ent?.id,
          entityName: ent?.name ?? entry.source,
          error: entry.message,
          code,
        },
      });
    },
    [handleOpenAIStudio]
  );

  const handleEnterPlayOnly = useCallback((): void => {
    setPlayOnlyMode(true);
    setShowObjectBrowser(false);
    setShowAssetBrowser(false);
    setShowEditorPanel(false);
    setStampTarget(null);
    setShowCommandPalette(false);
    const engine = engineRef.current;
    if (engine && engine.getSnapshot().mode !== 'play') {
      engine.play();
    }
  }, []);

  const handleExitPlayOnly = (): void => {
    setPlayOnlyMode(false);
    setShowEditorPanel(!isMobile);
    engineRef.current?.stopPlay();
  };

  const handleSpawnAsset = (assetId: string): void => {
    const engine = engineRef.current;
    const asset = getAssetById(assetId);
    if (!engine || !asset) return;
    const jitterX = Number(((Math.random() - 0.5) * 6).toFixed(2));
    const jitterZ = Number(((Math.random() - 0.5) * 6).toFixed(2));
    const spawnY =
      assetId === 'open_world_terrain'
        ? 0
        : (sampleSceneTerrainHeight(engine.scene.getAll(), jitterX, jitterZ)?.y ?? 0);
    engine.spawnEntitiesBatch(asset.buildEntities(jitterX, spawnY, jitterZ));
  };

  const handleScatterOnTerrain = (
    req: TerrainScatterRequest,
  ): { placedPoints: number; spawnedCount: number } => {
    const engine = engineRef.current;
    if (!engine) return { placedPoints: 0, spawnedCount: 0 };
    const terrain = engine.scene.get(req.terrainId);
    const biome = terrain?.renderable.terrain?.biome ?? 'grassland';
    const mixPool: string[] =
      biome === 'island'
        ? ['tree_palm', 'tree_palm', 'boulder', 'bush']
        : biome === 'alpine' || biome === 'snow'
          ? ['tree_pine', 'tree_pine', 'boulder']
          : biome === 'desert'
            ? ['boulder', 'boulder', 'tree_palm']
            : biome === 'volcanic'
              ? ['boulder', 'boulder', 'tree_pine']
              : ['tree_oak', 'tree_pine', 'boulder', 'bush'];

    const isCollectible = req.preset === 'gimmick_coin' || req.preset === 'treasure_chest';
    const yOffset = isCollectible ? 0.15 : -0.15;

    return engine.scatterOnTerrain(
      req.terrainId,
      {
        count: req.count,
        minSpacing: req.minSpacing,
        maxSlopeDeg: req.maxSlopeDeg,
        seed: req.seed,
        scaleRange: isCollectible ? [1, 1] : [0.85, 1.3],
      },
      (pt, index) => {
        const assetId = req.preset === 'mix_forest' ? mixPool[index % mixPool.length] : req.preset;
        const asset = getAssetById(assetId);
        if (!asset) return [];
        const baseY = pt.y + yOffset;
        const built = asset.buildEntities(pt.x, baseY, pt.z);
        if (isCollectible || Math.abs(pt.scale - 1) < 1e-3) {
          return built;
        }
        const cosR = Math.cos(pt.rotationY);
        const sinR = Math.sin(pt.rotationY);
        const sc = pt.scale;
        return built.map((item) => {
          const t = item.transform ?? {};
          const dx = (t.x ?? pt.x) - pt.x;
          const dy = (t.y ?? baseY) - baseY;
          const dz = (t.z ?? pt.z) - pt.z;
          const rx = (dx * cosR - dz * sinR) * sc;
          const rz = (dx * sinR + dz * cosR) * sc;
          return {
            ...item,
            transform: {
              ...t,
              x: Math.round((pt.x + rx) * 100) / 100,
              y: Math.round((baseY + dy * sc) * 100) / 100,
              z: Math.round((pt.z + rz) * 100) / 100,
              width: (t.width ?? 1) * sc,
              height: (t.height ?? 1) * sc,
              depth: (t.depth ?? 1) * sc,
              rotationY: (t.rotationY ?? 0) + pt.rotationY,
            },
          };
        });
      },
    );
  };

  const handleRestoreAutosave = (): void => {
    if (!pendingAutosave) return;
    const engine = engineRef.current;
    if (engine) {
      engine.importProjectJSON(pendingAutosave.projectJson);
      const savedTutorialId = pendingAutosave.activeTutorialId;
      if (savedTutorialId) {
        void import('./games/TutorialScenes').then(({ TUTORIAL_SCENES }) => {
          setLoadedTutorials(TUTORIAL_SCENES);
          setActiveTutorial(
            TUTORIAL_SCENES.find((t) => t.id === savedTutorialId) ?? null
          );
        });
      } else {
        setActiveTutorial(null);
      }
      setLastAutosaveAt(pendingAutosave.savedAt);
    }
    autosaveArmedRef.current = true;
    setPendingAutosave(null);
  };

  const handleDiscardAutosave = (): void => {
    clearAutosave();
    autosaveArmedRef.current = true;
    setPendingAutosave(null);
  };

  const studioTargetEntity = characterStudioState.targetEntityId
    ? snapshot.entities.find((e) => e.id === characterStudioState.targetEntityId) ?? null
    : null;

  const hasMobileOverlay =
    isMobile && !playOnlyMode && (showObjectBrowser || showAssetBrowser || showEditorPanel);

  const commandPaletteActions = showCommandPalette
    ? buildEditorCommandPaletteActions({
        mode: snapshot.mode,
        canUndo: snapshot.history.canUndo,
        canRedo: snapshot.history.canRedo,
        selectedCount: snapshot.selectedEntityIds.length,
        hasClipboard: Boolean(engineRef.current?.hasClipboardEntities()),
        gridSnap: snapshot.gridSnap,
        onTogglePlay: () => {
          if (snapshot.mode === 'edit') engineRef.current?.play();
          else engineRef.current?.stopPlay();
        },
        onQuickSave: () => {
          void handleSaveMyProject(
            activeProjectName || 'マイプロジェクト',
            activeProjectId ?? undefined
          ).then((saved) => {
            if (saved) notifyEditorToast(`💾 「${saved.name}」を保存しました`);
          });
        },
        onUndo: () => engineRef.current?.undo(),
        onRedo: () => engineRef.current?.redo(),
        onCopySelected: () => {
          const count = engineRef.current?.copySelectedEntities() ?? 0;
          if (count > 0) notifyEditorToast(`📋 ${count} 件コピーしました`);
        },
        onPasteEntities: () => {
          const pasted = engineRef.current?.pasteEntities() ?? [];
          if (pasted.length > 0) notifyEditorToast(`📥 ${pasted.length} 件貼り付けました`);
        },
        onDuplicateSelected: () => engineRef.current?.duplicateSelectedEntities(),
        onGroupSelected: () => engineRef.current?.groupSelectedEntities(),
        onSelectAll: () => engineRef.current?.selectAllEntities(),
        onAlignXCenter: () => engineRef.current?.alignSelectedEntities('x', 'center'),
        onDistributeX: () => engineRef.current?.distributeSelectedEntities('x'),
        onCycleGridSnap: () => {
          const cur = engineRef.current?.getGridSnap() ?? null;
          const next = cur === null ? 0.5 : cur === 0.5 ? 1.0 : null;
          engineRef.current?.setGridSnap(next);
          notifyEditorToast(next === null ? 'グリッドスナップ: OFF' : `グリッドスナップ: ${next}m`);
        },
        onSetCameraMode: (mode) => engineRef.current?.setCameraMode(mode),
        onOpenSampleGallery: () => setShowSampleGallery(true),
        onOpenMyProjects: () => setShowMyProjectsModal(true),
        onOpenCharacterStudio: () => handleOpenCharacterStudio(),
        onOpenObjectStudio: () => setShowObjectStudio(true),
        onOpenVfxStudio: () => setShowVfxStudio(true),
        onOpenBackgroundStudio: () => setShowBackgroundStudio(true),
        onOpenAIStudio: () => setShowAIStudio(true),
        onSpawnPart: (preset) => handleSpawnPreset(preset),
      })
    : [];

  return (
    <div style={{ display: 'flex', width: '100%', height: '100%', overflow: 'hidden', position: 'relative' }}>
      {showObjectBrowser && !playOnlyMode && !isMobile && (
        <ObjectBrowser
          mode="dock"
          entities={snapshot.entities}
          selectedEntityId={snapshot.selectedEntityId}
          selectedEntityIds={snapshot.selectedEntityIds}
          onSelectEntity={(id, additive) => engineRef.current?.selectEntity(id, additive)}
          onSelectEntities={(ids) => engineRef.current?.selectEntities(ids)}
          onFocusEntity={(id) => engineRef.current?.focusEntity(id)}
          onToggleVisible={(id, visible) =>
            engineRef.current?.updateEntity(id, { renderable: { visible } })
          }
          onDuplicateSelected={() => {
            engineRef.current?.duplicateSelectedEntities();
          }}
          onRemoveSelected={() => {
            engineRef.current?.removeSelectedEntities();
          }}
          onGroupSelected={() => {
            engineRef.current?.groupSelectedEntities();
          }}
          onRemoveEntity={(id) => {
            engineRef.current?.removeEntity(id);
          }}
          onRenameEntity={(id, name) => {
            engineRef.current?.updateEntity(id, { name });
          }}
          onOpenCharacterStudio={(entityId) => handleOpenCharacterStudio(entityId ?? null)}
          onOpenScriptModal={handleOpenScriptModal}
          onCloseDock={() => setShowObjectBrowser(false)}
        />
      )}
      {/* Center Column: Scene/Game Viewport + Bottom Project/Asset Browser (Unity 3-pane layout) */}
      <div
        style={{
          flex: 1,
          minWidth: 0,
          minHeight: 0,
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        {/* Viewport + HUD (minWidth: 0 で縮小時にキャンバスが見切れないようにする) */}
        <div
          style={{
            position: 'relative',
            flex: 1,
            minWidth: 0,
            minHeight: 0,
            overflow: 'hidden',
            cursor: stampTarget && snapshot.mode === 'edit' ? 'crosshair' : undefined,
          }}
        >
        <div
          ref={canvasContainerRef}
          style={{ width: '100%', height: '100%', position: 'relative', overflow: 'hidden' }}
        />

        <TopToolbar
          isMobile={isMobile}
          isTouch={isTouch}
          playOnlyMode={playOnlyMode}
          hud={hud}
          mode={snapshot.mode}
          cameraMode={snapshot.cameraMode}
          isPaused={snapshot.isPaused}
          timeScale={snapshot.timeScale}
          xrayEnabled={snapshot.xrayEnabled}
          uiMode={uiMode}
          lastAutosaveAt={lastAutosaveAt}
          showObjectBrowser={showObjectBrowser}
          showAssetBrowser={showAssetBrowser}
          showEditorPanel={showEditorPanel}
          engineRef={engineRef}
          onExitPlayOnly={handleExitPlayOnly}
          onEnterPlayOnly={handleEnterPlayOnly}
          onPlay={() => engineRef.current?.play()}
          onStopPlay={() => engineRef.current?.stopPlay()}
          onTogglePause={() => engineRef.current?.setPaused(!snapshot.isPaused)}
          onStepOneFrame={() => engineRef.current?.stepOneFrame()}
          onChangeTimeScale={(scale) => engineRef.current?.setTimeScale(scale)}
          onToggleXRay={() => engineRef.current?.setXRayEnabled(!snapshot.xrayEnabled)}
          onOpenSampleGallery={() => setShowSampleGallery(true)}
          onOpenMyProjects={() => setShowMyProjectsModal(true)}
          onOpenLearningHub={() => setShowLearningHub(true)}
          onOpenAIStudio={() => setShowAIStudio(true)}
          aiConnected={aiBridgeState.status === 'connected'}
          onToggleObjectBrowser={() => setShowObjectBrowser((v) => !v)}
          onToggleAssetBrowser={() => setShowAssetBrowser((v) => !v)}
          onOpenCharacterStudio={() => handleOpenCharacterStudio()}
          onOpenVfxStudio={() => setShowVfxStudio(true)}
          onOpenObjectStudio={() => setShowObjectStudio(true)}
          onOpenBackgroundStudio={() => setShowBackgroundStudio(true)}
          onChangeUIMode={handleChangeUIMode}
          onToggleEditorPanel={() => setShowEditorPanel((v) => !v)}
          canUndo={snapshot.history.canUndo}
          canRedo={snapshot.history.canRedo}
          onUndo={() => engineRef.current?.undo()}
          onRedo={() => engineRef.current?.redo()}
          onOpenCommandPalette={() => setShowCommandPalette(true)}
          belowLeft={
            !isMobile &&
            (snapshot.xrayEnabled || (uiMode === 'engineer' && snapshot.mode === 'play')) ? (
              <FrameProfilerCard
                embedded
                engineRef={engineRef}
                isPlaying={snapshot.mode === 'play'}
                timeScale={snapshot.timeScale}
                isPaused={snapshot.isPaused}
              />
            ) : null
          }
        />

        {/* ゲーム内 UI ウィジェット（ボタン・ラベル・ゲージ・Crosshair・Hotbar・Minimap） */}
        <UIWidgetOverlay
          widgets={snapshot.uiWidgets}
          mode={snapshot.mode}
          activeVoxelBlock={snapshot.activeVoxelBlock}
          voxelIcons={voxelIcons}
          variables={variables}
          getScene={getScene}
          isMobile={isMobile}
          hasTouchControls={isMobile || isTouch}
          onTriggerWidget={(id) => engineRef.current?.triggerUIWidget(id)}
          onSelectVoxelBlock={(preset) => engineRef.current?.setActiveVoxelBlock(preset)}
        />

        {(isMobile || isTouch) && snapshot.mode === 'play' && hud.phase === 'playing' && (
          <MobileTouchControls
            onVirtualKey={handleVirtualKey}
            onVirtualAxis={handleVirtualAxis}
            onClearAll={handleClearVirtualKeys}
            cameraMode={snapshot.cameraMode}
            hasVoxelBuilder={snapshot.entities.some((e) => Boolean(e.components?.voxelBuilder))}
            isKartGame={snapshot.entities.some(
              (e) => e.name === 'KartRaceController' || e.tag === 'kart'
            )}
            isRoyaleGame={snapshot.entities.some(
              (e) => Boolean(e.components?.buildGrid) || Boolean(e.components?.safeZone)
            )}
            isOdysseyGame={snapshot.entities.some((e) => e.id === 'ody_cappy')}
            royaleBuildMode={String(variables.build_mode ?? 'combat')}
            royaleWeaponSlot={Number(variables.weapon_slot ?? 1)}
            onToggleShoulderView={() => engineRef.current?.toggleShoulderView()}
            onVoxelAction={handleVoxelAction}
            bottomOffset={snapshot.uiWidgets.some((w) => w.type === 'hotbar' && w.hotbarMode !== 'build') ? 96 : 16}
          />
        )}

        <ViewportOverlays
          isMobile={isMobile}
          playOnlyMode={playOnlyMode}
          mode={snapshot.mode}
          hud={hud}
          stage1Active={stage1Step !== null}
          activeTutorial={activeTutorial}
          loadedTutorials={loadedTutorials}
          showTutorialGuide={showTutorialGuide}
          completedSteps={completedSteps}
          pendingAutosave={pendingAutosave}
          stampTarget={stampTarget}
          onToggleTutorialGuide={() => setShowTutorialGuide((v) => !v)}
          onToggleCompletedStep={(idx) =>
            setCompletedSteps((prev) => ({ ...prev, [idx]: !prev[idx] }))
          }
          onLoadTutorial={handleLoadTutorial}
          onRestartGame={() => engineRef.current?.restartGame()}
          onStopPlay={() => engineRef.current?.stopPlay()}
          onRestoreAutosave={handleRestoreAutosave}
          onDiscardAutosave={handleDiscardAutosave}
          onClearStampTarget={() => setStampTarget(null)}
          showPythonLoading={
            snapshot.mode === 'play' &&
            !pyStatus.ready &&
            snapshot.entities.some((e) =>
              Boolean((e.components.script as { enabled?: boolean } | undefined)?.enabled)
            )
          }
          pythonLoadingError={pyStatus.error}
          fpsPauseOpen={
            fpsPauseMenuOpen &&
            snapshot.mode === 'play' &&
            snapshot.cameraMode === 'fps' &&
            hud.phase === 'playing'
          }
          fpsModeActive={
            snapshot.mode === 'play' &&
            snapshot.cameraMode === 'fps' &&
            hud.phase === 'playing'
          }
          fpsPointerLocked={fpsPointerLocked}
          hasTouchControls={isMobile || isTouch}
          hasBottomHotbar={snapshot.uiWidgets.some(
            (w) => w.type === 'hotbar' && w.hotbarMode !== 'build'
          )}
          mouseSensitivity={userSettings.mouseSensitivity}
          invertY={userSettings.invertY}
          fpsFov={userSettings.fpsFov}
          bgmVolume={userSettings.bgmVolume}
          sfxVolume={userSettings.sfxVolume}
          onResumeFps={() => {
            setFpsPauseMenuOpen(false);
            engineRef.current?.requestFpsPointerLock();
          }}
          onResumeFpsWithoutLock={() => {
            setFpsPauseMenuOpen(false);
            engineRef.current?.setPaused(false);
          }}
          onChangeMouseSensitivity={(scale) => {
            setUserSettings((prev) => {
              const next = clampUserSettings({ ...prev, mouseSensitivity: scale });
              engineRef.current?.setMouseSensitivity(next.mouseSensitivity);
              saveUserSettings(next);
              return next;
            });
          }}
          onChangeInvertY={(invert) => {
            setUserSettings((prev) => {
              const next = clampUserSettings({ ...prev, invertY: invert });
              engineRef.current?.setInvertY(next.invertY);
              saveUserSettings(next);
              return next;
            });
          }}
          onChangeFpsFov={(fov) => {
            setUserSettings((prev) => {
              const next = clampUserSettings({ ...prev, fpsFov: fov });
              engineRef.current?.setFpsFov(next.fpsFov);
              saveUserSettings(next);
              return next;
            });
          }}
          onChangeBgmVolume={(vol) => {
            setUserSettings((prev) => {
              const next = clampUserSettings({ ...prev, bgmVolume: vol });
              engineRef.current?.setBgmVolume(next.bgmVolume);
              saveUserSettings(next);
              return next;
            });
          }}
          onChangeSfxVolume={(vol) => {
            setUserSettings((prev) => {
              const next = clampUserSettings({ ...prev, sfxVolume: vol });
              engineRef.current?.setSfxVolume(next.sfxVolume);
              saveUserSettings(next);
              return next;
            });
          }}
          dialogue={activeDialogue}
          onDismissDialogue={handleDismissDialogue}
          achievementToast={achievementToast}
          onHideAchievementToast={() => setAchievementToast(null)}
          gameResult={parsedResult}
          gameResultSummary={gameResultSummary}
        />
        </div>

        {/* Bottom Unity-style Project / Asset & Prefab Browser + Console (Desktop) */}
        {showAssetBrowser && !playOnlyMode && !isMobile && (
          <AssetBrowserDrawer
            prefabs={snapshot.prefabs}
            stampTarget={stampTarget}
            consoleLogs={consoleLogs}
            onClearConsole={() => engineRef.current?.clearConsoleLogs()}
            onSelectEntity={(id) => engineRef.current?.selectEntity(id)}
            onSetStampTarget={setStampTarget}
            onSpawnAsset={handleSpawnAsset}
            onSpawnPrefab={(name) => engineRef.current?.spawnPrefab(name)}
            onOpenCharacterStudio={() => handleOpenCharacterStudio(null)}
            onOpenAIRepair={handleOpenAIRepairFromLog}
            onClose={() => {
              setStampTarget(null);
              setShowAssetBrowser(false);
            }}
          />
        )}
      </div>

      <MobileWorkspaceNav
        isMobile={isMobile}
        playOnlyMode={playOnlyMode}
        mode={snapshot.mode}
        hasMobileOverlay={hasMobileOverlay}
        showObjectBrowser={showObjectBrowser}
        showAssetBrowser={showAssetBrowser}
        showEditorPanel={showEditorPanel}
        characterStudioOpen={characterStudioState.open}
        showObjectStudio={showObjectStudio}
        showBackgroundStudio={showBackgroundStudio}
        showVfxStudio={showVfxStudio}
        entities={snapshot.entities}
        selectedEntityId={snapshot.selectedEntityId}
        selectedEntityIds={snapshot.selectedEntityIds}
        prefabs={snapshot.prefabs}
        stampTarget={stampTarget}
        consoleLogs={consoleLogs}
        onToggleMobileSheet={handleToggleMobileSheet}
        onCloseAllSheets={closeAllMobileSheets}
        onCloseObjectBrowser={() => setShowObjectBrowser(false)}
        onCloseAssetBrowser={() => setShowAssetBrowser(false)}
        onSelectEntity={(id, additive) => engineRef.current?.selectEntity(id, additive)}
        onSelectEntities={(ids) => engineRef.current?.selectEntities(ids)}
        onFocusEntity={(id) => engineRef.current?.focusEntity(id)}
        onToggleVisible={(id, visible) =>
          engineRef.current?.updateEntity(id, { renderable: { visible } })
        }
        onDuplicateSelected={() => engineRef.current?.duplicateSelectedEntities()}
        onRemoveSelected={() => engineRef.current?.removeSelectedEntities()}
        onGroupSelected={() => engineRef.current?.groupSelectedEntities()}
        onRemoveEntity={(id) => engineRef.current?.removeEntity(id)}
        onRenameEntity={(id, name) => engineRef.current?.updateEntity(id, { name })}
        onOpenCharacterStudio={handleOpenCharacterStudio}
        onOpenScriptModal={handleOpenScriptModal}
        onOpenObjectStudio={() => setShowObjectStudio(true)}
        onOpenBackgroundStudio={() => setShowBackgroundStudio(true)}
        onOpenVfxStudio={() => setShowVfxStudio(true)}
        onOpenAIRepair={handleOpenAIRepairFromLog}
        onClearConsole={() => engineRef.current?.clearConsoleLogs()}
        onSetStampTarget={setStampTarget}
        onSpawnAsset={handleSpawnAsset}
        onSpawnPrefab={(name) => engineRef.current?.spawnPrefab(name)}
      />

      {/* Right Editor Debug Panel (Desktop Side / Mobile Bottom Sheet) */}
      {showEditorPanel && !playOnlyMode && (
        (() => {
          const panel = (
          <DebugPanel
            isMobile={isMobile}
            onCloseMobile={() => setShowEditorPanel(false)}
            onChangeUIMode={handleChangeUIMode}
            onToggleXRay={() => engineRef.current?.setXRayEnabled(!snapshot.xrayEnabled)}
            snapshot={snapshot}
            uiMode={uiMode}
            activeGame={activeGame}
            activePhysics={activePhysics}
          onSelectGame={handleSelectGame}
          onSelectPhysics={handleSelectPhysics}
          onLoadWorldPreset={handleLoadWorldPreset}
          onPlay={() => {
            if (isTouch) closeAllMobileSheets();
            engineRef.current?.play();
          }}
          onStopPlay={() => engineRef.current?.stopPlay()}
          onTogglePause={() => engineRef.current?.setPaused(!snapshot.isPaused)}
          onUndo={() => {
            engineRef.current?.undo();
          }}
          onRedo={() => {
            engineRef.current?.redo();
          }}
          onChangeCameraMode={(mode: CameraMode) => engineRef.current?.setCameraMode(mode)}
          onChangeGizmoMode={(mode: GizmoMode) => engineRef.current?.setGizmoMode(mode)}
          onChangeGridSnap={(snap) => engineRef.current?.setGridSnap(snap)}
          onToggleBloom={() => engineRef.current?.setBloomEnabled(!snapshot.bloomEnabled)}
          onToggleRealisticWater={() => {
            const next = !snapshot.realisticWater;
            engineRef.current?.setRealisticWater(next);
            try {
              if (typeof window !== 'undefined') {
                window.localStorage.setItem('blocka_realistic_water_v1', next ? '1' : '0');
              }
            } catch {
              // ignore storage errors
            }
          }}
          onToggleRealisticEnvironment={() => {
            const next = !snapshot.realisticEnvironment;
            engineRef.current?.setRealisticEnvironment(next);
            try {
              if (typeof window !== 'undefined') {
                window.localStorage.setItem('blocka_realistic_env_v1', next ? '1' : '0');
              }
            } catch {
              // ignore storage errors
            }
          }}
          onToggleCinematicGraphics={() => {
            const next = !snapshot.cinematicGraphics;
            engineRef.current?.setCinematicGraphics(next);
            try {
              if (typeof window !== 'undefined') {
                window.localStorage.setItem('blocka_cinematic_gfx_v1', next ? '1' : '0');
              }
            } catch {
              // ignore storage errors
            }
          }}
          onSetGraphicsQuality={(quality) => {
            const isRealistic = quality === 'realistic' || quality === 'cinematic';
            const isCinematic = quality === 'cinematic';
            engineRef.current?.setRealisticWater(isRealistic);
            engineRef.current?.setRealisticEnvironment(isRealistic);
            engineRef.current?.setBloomEnabled(isRealistic);
            engineRef.current?.setCinematicGraphics(isCinematic);
            try {
              if (typeof window !== 'undefined') {
                window.localStorage.setItem('blocka_realistic_water_v1', isRealistic ? '1' : '0');
                window.localStorage.setItem('blocka_realistic_env_v1', isRealistic ? '1' : '0');
                window.localStorage.setItem('blocka_cinematic_gfx_v1', isCinematic ? '1' : '0');
              }
            } catch {
              // ignore storage errors
            }
          }}
          onSetWaterShaderLab={(params) => engineRef.current?.setWaterShaderLab(params)}
          onSetSkyShaderLab={(params) => engineRef.current?.setSkyShaderLab(params)}
          aiBridgeState={aiBridgeState}
          onConnectAIBridge={(url, token, requireConfirm) => {
            setMcpRequireConfirm(requireConfirm);
            aiBridgeRef.current?.setRequireConfirm(requireConfirm);
            try {
              if (typeof window !== 'undefined') {
                window.localStorage.setItem(
                  'clarity_mcp_require_confirm_v1',
                  requireConfirm ? '1' : '0'
                );
                window.sessionStorage.setItem(
                  'clarity_mcp_session_v1',
                  JSON.stringify({ url: url.trim(), token: token.trim() })
                );
              }
            } catch {
              // ignore storage errors
            }
            aiBridgeRef.current?.connect(url, token, { autoReconnect: true });
          }}
          onDisconnectAIBridge={() => {
            try {
              if (typeof window !== 'undefined') {
                window.sessionStorage.removeItem('clarity_mcp_session_v1');
              }
            } catch {
              // ignore storage errors
            }
            aiBridgeRef.current?.disconnect();
          }}
          onSetAIBridgeConfirm={(requireConfirm) => {
            setMcpRequireConfirm(requireConfirm);
            try {
              if (typeof window !== 'undefined') {
                window.localStorage.setItem(
                  'clarity_mcp_require_confirm_v1',
                  requireConfirm ? '1' : '0'
                );
              }
            } catch {
              // ignore storage errors
            }
            aiBridgeRef.current?.setRequireConfirm(requireConfirm);
          }}
          onGetHistoryTimeline={() => engineRef.current?.getHistoryTimeline() ?? []}
          onPreviewHistorySnapshot={(snap) => engineRef.current?.previewHistorySnapshot(snap)}
          onToggleDebugColliders={() =>
            engineRef.current?.setDebugCollidersVisible(!snapshot.debugColliders)
          }
          onFocusSelected={() => engineRef.current?.focusSelectedEntity()}
          onSelectEntity={(id, additive) => engineRef.current?.selectEntity(id, additive)}
          onDuplicateSelected={() => {
            engineRef.current?.duplicateSelectedEntities();
          }}
          onRemoveSelected={() => {
            engineRef.current?.removeSelectedEntities();
          }}
          onSpawnPreset={handleSpawnPreset}
          onClearScene={() => engineRef.current?.clearScene()}
          onUpdateEntity={(id, patch) => {
            engineRef.current?.updateEntity(id, patch);
          }}
          onSetEntityParent={(childId, parentId) => {
            engineRef.current?.setEntityParent(childId, parentId);
          }}
          onSetEntityComponent={(id, key, data) => {
            engineRef.current?.setEntityComponent(id, key, data);
          }}
          onRemoveEntityComponent={(id, key) => {
            engineRef.current?.removeEntityComponent(id, key);
          }}
          onDuplicateEntity={(id) => {
            engineRef.current?.duplicateEntity(id);
          }}
          onRemoveEntity={(id) => {
            engineRef.current?.removeEntity(id);
          }}
          onSavePrefab={(id, name) => {
            engineRef.current?.saveEntityAsPrefab(id, name);
          }}
          onSpawnPrefab={(name) => {
            engineRef.current?.spawnPrefab(name);
          }}
          onRemovePrefab={(name) => {
            engineRef.current?.removePrefab(name);
          }}
          onUpdateEnvironment={(partial) => {
            engineRef.current?.updateEnvironment(partial);
          }}
          onSetMuted={(muted) => {
            engineRef.current?.setMuted(muted);
          }}
          onSetMasterVolume={(vol) => {
            setUserSettings((prev) => {
              const next = clampUserSettings({ ...prev, masterVolume: vol });
              engineRef.current?.setMasterVolume(next.masterVolume);
              saveUserSettings(next);
              return next;
            });
          }}
          onSetVariable={(name, value) => {
            engineRef.current?.setVariable(name, value);
          }}
          onDeleteVariable={(name) => {
            engineRef.current?.deleteVariable(name);
          }}
          onAddLevel={(name) => {
            engineRef.current?.addLevel(name);
          }}
          onSwitchLevel={(id) => {
            engineRef.current?.switchLevel(id, false);
          }}
          onDeleteLevel={(id) => {
            engineRef.current?.deleteLevel(id);
          }}
          onAddUIWidget={(options) => {
            engineRef.current?.addUIWidget(options);
          }}
          onUpdateUIWidget={(id, patch) => {
            engineRef.current?.updateUIWidget(id, patch);
          }}
          onRemoveUIWidget={(id) => {
            engineRef.current?.removeUIWidget(id);
          }}
          onExportJSON={() => engineRef.current?.exportProjectJSON() ?? ''}
          onImportJSON={(json) => engineRef.current?.importProjectJSON(json)}
          showObjectBrowser={showObjectBrowser}
          onToggleObjectBrowser={() => setShowObjectBrowser((v) => !v)}
          onOpenCharacterStudio={(entityId) => handleOpenCharacterStudio(entityId ?? null)}
          onOpenScriptModal={handleOpenScriptModal}
          onOpenAIStudioForEntity={handleOpenAIStudioForEntity}
          onSelectEntities={(ids) => engineRef.current?.selectEntities(ids)}
          onFocusEntity={(id) => engineRef.current?.focusEntity(id)}
          onGroupSelected={() => engineRef.current?.groupSelectedEntities()}
          onCopySelected={() => {
            const copied = engineRef.current?.copySelectedEntities() ?? 0;
            if (copied > 0) notifyEditorToast(`📋 ${copied} 件コピーしました`);
          }}
          onPasteEntities={() => {
            const pasted = engineRef.current?.pasteEntities() ?? [];
            if (pasted.length > 0) notifyEditorToast(`📥 ${pasted.length} 件貼り付けました`);
          }}
          onAlignSelected={(axis, mode) => {
            engineRef.current?.alignSelectedEntities(axis, mode);
          }}
          onDistributeSelected={(axis) => {
            engineRef.current?.distributeSelectedEntities(axis);
          }}
          onBulkUpdateEntities={(ids, patch) => engineRef.current?.updateEntitiesBulk(ids, patch)}
          onSnapEntitiesToTerrain={(ids) => engineRef.current?.snapEntitiesToTerrain(ids) ?? 0}
          onScatterOnTerrain={handleScatterOnTerrain}
        />
          );
          return isMobile ? (
            <MobileBottomSheet height="82dvh" background="#161b26" handleBackground="#161b26">
              {panel}
            </MobileBottomSheet>
          ) : (
            <div style={{ display: 'flex', height: '100%', flexShrink: 0 }}>{panel}</div>
          );
        })()
      )}

      <StudioModalsHost
        isMobile={isMobile}
        engineRef={engineRef}
        aiBridgeRef={aiBridgeRef}
        snapshot={snapshot}
        characterStudioOpen={characterStudioState.open}
        studioTargetEntity={studioTargetEntity}
        onApplyCharacter={handleApplyCharacter}
        onSpawnCharacter={handleSpawnCharacter}
        onSaveCharacterPrefab={handleSaveCharacterPrefab}
        onCloseCharacterStudio={() =>
          setCharacterStudioState({ open: false, targetEntityId: null })
        }
        showVfxStudio={showVfxStudio}
        onCloseVfxStudio={() => setShowVfxStudio(false)}
        showObjectStudio={showObjectStudio}
        onCloseObjectStudio={() => setShowObjectStudio(false)}
        showBackgroundStudio={showBackgroundStudio}
        onCloseBackgroundStudio={() => setShowBackgroundStudio(false)}
        showSampleGallery={showSampleGallery}
        activeTutorialId={activeTutorial?.id ?? null}
        onLoadTutorial={handleLoadTutorial}
        onCloseSampleGallery={() => setShowSampleGallery(false)}
        showMyProjectsModal={showMyProjectsModal}
        activeProjectId={activeProjectId}
        activeProjectName={activeProjectName}
        onSaveMyProject={handleSaveMyProject}
        onLoadMyProject={handleLoadMyProject}
        onCloseMyProjectsModal={() => setShowMyProjectsModal(false)}
        showAIStudio={showAIStudio}
        aiStudioIntent={aiStudioIntent}
        aiBridgeState={aiBridgeState}
        mcpRequireConfirm={mcpRequireConfirm}
        onSetMcpRequireConfirm={setMcpRequireConfirm}
        onLoadWorldPreset={handleLoadWorldPreset}
        onOpenAIStudio={handleOpenAIStudio}
        onCloseAIStudio={() => {
          setShowAIStudio(false);
          setAiStudioIntent(null);
        }}
        onOpenScriptBlankDrill={handleOpenScriptBlankDrill}
        showLearningHub={showLearningHub}
        completedStages={completedStages}
        onStartLearningStage={handleStartLearningStage}
        onStartOneLineChallenge={handleStartOneLineChallenge}
        onStartRemixMission={(mission) => {
          void handleStartRemixMission(mission);
        }}
        onCloseLearningHub={() => setShowLearningHub(false)}
        scriptModalEntityId={scriptModalEntityId}
        scriptModalOptions={scriptModalOptions}
        onSelectScriptEntity={(id) => {
          setScriptModalOptions(null);
          setScriptModalEntityId(id);
        }}
        onCloseScriptModal={() => {
          setScriptModalEntityId(null);
          setScriptModalOptions(null);
        }}
        pendingAIConfirm={pendingAIConfirm}
        onResolveAIConfirm={resolveCurrentAIConfirm}
      />

      {showCommandPalette && !playOnlyMode && (
        <CommandPaletteModal
          entities={snapshot.entities}
          actions={commandPaletteActions}
          onSelectAndFocusEntity={(entityId) => {
            engineRef.current?.selectEntity(entityId, false);
            engineRef.current?.focusEntity(entityId);
          }}
          onClose={() => setShowCommandPalette(false)}
        />
      )}

      {editorToast && (
        <div
          role="status"
          aria-live="polite"
          style={{
            position: 'fixed',
            bottom: 20,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 1400,
            padding: '7px 14px',
            borderRadius: 8,
            background: 'rgba(15, 23, 42, 0.94)',
            border: '1px solid #38bdf8',
            color: '#f8fafc',
            fontSize: 12.5,
            fontWeight: 700,
            boxShadow: '0 8px 24px rgba(0, 0, 0, 0.45)',
            pointerEvents: 'none',
          }}
        >
          {editorToast}
        </div>
      )}

      <TutorialStagesHost
        engineRef={engineRef}
        snapshot={snapshot}
        isMobile={isMobile}
        playOnlyMode={playOnlyMode}
        stage1Step={stage1Step}
        requestedStage={requestedTutorialStage}
        onStageCompleted={(stage) => {
          const next = markStageCompleted(stage);
          setCompletedStages(next);
        }}
        onSetStage1Step={setStage1Step}
        onMarkStage1Done={markStage1Done}
        onChangeUIMode={handleChangeUIMode}
        onShowEditorPanel={setShowEditorPanel}
        onOpenVfxStudio={() => setShowVfxStudio(true)}
        onOpenObjectStudio={() => setShowObjectStudio(true)}
      />

      <HelpTooltipLayer />
    </div>
  );
};

export default App;
