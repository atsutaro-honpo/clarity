import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import {
  type AIBridgeStateSnapshot,
  ClarityAIBridgeClient,
  VOXEL_HOTBAR_PRESETS,
  type CameraMode,
  type CharacterAppearance,
  type ConsoleLogEntry,
  DEFAULT_CHARACTER_APPEARANCE,
  ENGINE_VERSION,
  type EngineSnapshot,
  GameEngine,
  type GizmoMode,
  type HudState,
  SimpleAABBPhysics,
  type VariableValue,
  type VoxelBlockPreset,
  createDefaultBehavior,
  createEntity,
  getVoxelBlockIcons,
  isEditableTarget,
  normalizeCharacterAppearance,
} from './engine';
import { SandboxGame } from './games/SandboxGame';
import type { TutorialDefinition } from './games/TutorialScenes';
import {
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
import {
  UI_EXPERIENCE_MODES,
  type UIExperienceMode,
} from './components/editor/editorStyles';
import { HelpTooltipLayer } from './components/HelpTooltipLayer';
import { ObjectBrowser } from './components/ObjectBrowser';
import { AssetBrowserDrawer, type StampTarget } from './components/AssetBrowserDrawer';
import { UIWidgetOverlay } from './components/UIWidgetOverlay';
import { MobileTouchControls } from './components/MobileTouchControls';
import { SHOW_LEGACY_TUTORIALS, STAGE1_STORAGE_KEY } from './tutorials/tutorialConfig';
import {
  FAST_SPIN_SCRIPT,
  createBaseplateSceneJSON,
  createStarterBoxOptions,
  createStarterCoinOptions,
  createStarterEnemyOptions,
  createStarterGoalOptions,
  createStarterJumpPadOptions,
  createStarterPlayerOptions,
  createStarterScriptBoxOptions,
  createStarterTreeOptions,
  createStarterVfxEmitterOptions,
} from './tutorials/baseplateScene';
import { Stage1Tutorial, type Stage1StepId } from './tutorials/Stage1Tutorial';
import { Stage2Tutorial, type Stage2StepId } from './tutorials/Stage2Tutorial';
import { Stage3Tutorial, type Stage3StepId } from './tutorials/Stage3Tutorial';
import { Stage4Tutorial, type Stage4StepId } from './tutorials/Stage4Tutorial';
import { Stage5Tutorial, type Stage5StepId } from './tutorials/Stage5Tutorial';
import { Stage6Tutorial, type Stage6StepId } from './tutorials/Stage6Tutorial';
import { Stage7Tutorial, type Stage7StepId } from './tutorials/Stage7Tutorial';
import { useIsMobile } from './hooks/useIsMobile';

const CharacterStudioModal = lazy(() =>
  import('./components/CharacterStudioModal').then((m) => ({
    default: m.CharacterStudioModal,
  }))
);
const VfxStudioModal = lazy(() =>
  import('./studios/VfxStudioModal').then((m) => ({
    default: m.VfxStudioModal,
  }))
);
const ObjectStudioModal = lazy(() =>
  import('./studios/ObjectStudioModal').then((m) => ({
    default: m.ObjectStudioModal,
  }))
);
const BackgroundStudioModal = lazy(() =>
  import('./studios/BackgroundStudioModal').then((m) => ({
    default: m.BackgroundStudioModal,
  }))
);
const SampleGalleryModal = lazy(() =>
  import('./components/SampleGalleryModal').then((m) => ({
    default: m.SampleGalleryModal,
  }))
);
import {
  INITIAL_HUD,
  INITIAL_SNAPSHOT,
  createGameByKey,
  createPresetOptions,
} from './components/editor/partPresets';
import { getAssetById } from './games/AssetCatalog';
import { decodeProjectFromHash } from './utils/shareUrl';
import {
  clearAutosave,
  formatAutosaveTime,
  loadAutosave,
  saveAutosave,
  type AutosaveRecord,
} from './utils/autosave';
import { FrameProfilerCard, PerfStatsPill } from './components/PerfOverlay';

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
    lastDiff: null,
    recentActivities: [],
  });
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
  const [stage2Step, setStage2Step] = useState<Stage2StepId | null>(null);
  const [stage3Step, setStage3Step] = useState<Stage3StepId | null>(null);
  const [stage4Step, setStage4Step] = useState<Stage4StepId | null>(null);
  const [stage5Step, setStage5Step] = useState<Stage5StepId | null>(null);
  const [stage6Step, setStage6Step] = useState<Stage6StepId | null>(null);
  const [stage7Step, setStage7Step] = useState<Stage7StepId | null>(null);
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
  const [playOnlyMode, setPlayOnlyMode] = useState(false);
  const [voxelIcons] = useState<Record<VoxelBlockPreset, string>>(() => getVoxelBlockIcons());
  const [pendingAutosave, setPendingAutosave] = useState<AutosaveRecord | null>(null);
  const [lastAutosaveAt, setLastAutosaveAt] = useState<number | null>(null);
  const [consoleLogs, setConsoleLogs] = useState<readonly ConsoleLogEntry[]>([]);
  const autosaveArmedRef = useRef(false);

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
    prevModeRef.current = snapshot.mode;
  }, [snapshot.mode, isMobile]);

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
      physics: new SimpleAABBPhysics(),
      game: new SandboxGame(),
      initialCameraMode: '3d',
    });
    engineRef.current = engine;

    const unsubHud = engine.onHudChange(setHud);
    const unsubSnap = engine.onSnapshotChange(setSnapshot);
    const unsubVars = engine.onVariablesChange(setVariables);
    const unsubConsole = engine.onConsoleChange(setConsoleLogs);
    const aiBridge = new ClarityAIBridgeClient(engine, {
      resolveAsset: (assetId, x, y, z) =>
        getAssetById(assetId)?.buildEntities(x, y, z) ?? null,
      confirmAction: (_tool, summaryJa) =>
        typeof window !== 'undefined' ? window.confirm(summaryJa) : false,
    });
    aiBridgeRef.current = aiBridge;
    const unsubBridge = aiBridge.onChange(setAiBridgeState);

    void engine.start().then(async () => {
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
      unsubHud();
      unsubSnap();
      unsubVars();
      unsubConsole();
      unsubBridge();
      aiBridge.disconnect();
      aiBridgeRef.current = null;
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // エディタショートカット（Ctrl+Z/Y, Ctrl+D 複製, Delete 削除, W/E/R ギズモ切替, Esc 選択解除）
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (
        isEditableTarget(event.target) ||
        isEditableTarget(document.activeElement)
      ) {
        return;
      }

      const engine = engineRef.current;
      if (!engine) return;

      const mod = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();

      if (mod) {
        if (key === 'z' && !event.shiftKey) {
          event.preventDefault();
          engine.undo();
        } else if (key === 'y' || (key === 'z' && event.shiftKey)) {
          event.preventDefault();
          engine.redo();
        } else if (key === 'd' && engine.getMode() === 'edit') {
          if (engine.getSnapshot().selectedEntityIds.length > 0) {
            event.preventDefault();
            engine.duplicateSelectedEntities();
          }
        }
        return;
      }

      // Edit モード専用ショートカット
      if (engine.getMode() !== 'edit') {
        if (event.code.startsWith('Digit')) {
          const idx = Number(event.code.replace('Digit', '')) - 1;
          if (idx >= 0 && idx < VOXEL_HOTBAR_PRESETS.length) {
            engine.setActiveVoxelBlock(VOXEL_HOTBAR_PRESETS[idx]);
          }
        }
        return;
      }

      if (event.key === 'Delete' || event.key === 'Backspace') {
        if (engine.getSnapshot().selectedEntityIds.length > 0) {
          event.preventDefault();
          engine.removeSelectedEntities();
        }
      } else if (event.key === 'Escape') {
        setStampTarget(null);
        engine.selectEntity(null);
      } else if (key === 'f') {
        engine.focusSelectedEntity();
      } else if (key === 'w') {
        engine.setGizmoMode('translate');
      } else if (key === 'e') {
        engine.setGizmoMode('rotate');
      } else if (key === 'r') {
        engine.setGizmoMode('scale');
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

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

  const handleLoadTutorial = (
    tutorial: TutorialDefinition,
    options?: { autoPlay?: boolean }
  ): void => {
    const engine = engineRef.current;
    if (!engine) return;
    setShowSampleGallery(false);
    setActiveTutorial(tutorial);
    setCompletedSteps({});
    setShowTutorialGuide(!options?.autoPlay);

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

    if (options?.autoPlay) {
      setShowEditorPanel(false);
      setShowObjectBrowser(false);
      setShowAssetBrowser(false);
      if (tutorial.recommendedPhysics === 'rapier') {
        void physicsReady.then(() => {
          engineRef.current?.play();
        });
      } else {
        engine.play();
      }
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

  const studioTargetEntity = characterStudioState.targetEntityId
    ? snapshot.entities.find((e) => e.id === characterStudioState.targetEntityId) ?? null
    : null;

  const hasMobileOverlay =
    isMobile && !playOnlyMode && (showObjectBrowser || showAssetBrowser || showEditorPanel);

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
          onOpenCharacterStudio={(entityId) =>
            setCharacterStudioState({ open: true, targetEntityId: entityId ?? null })
          }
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

        {/* Top HUD Bar */}
        {isMobile ? (
          <div
            style={{
              position: 'absolute',
              top: 'max(8px, env(safe-area-inset-top))',
              left: 'max(8px, env(safe-area-inset-left))',
              right: 'max(8px, env(safe-area-inset-right))',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 6,
              pointerEvents: 'none',
              zIndex: 7,
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                minWidth: 0,
                background: 'rgba(15, 23, 42, 0.82)',
                border: '1px solid rgba(148, 163, 184, 0.28)',
                backdropFilter: 'blur(6px)',
                borderRadius: 10,
                padding: '6px 10px',
                fontSize: 12.5,
                fontWeight: 600,
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              <img
                src="./atsutaro-logo.png"
                alt="atsutaro"
                style={{ height: 15, width: 'auto', display: 'block', objectFit: 'contain', flexShrink: 0 }}
              />
              <span style={{ whiteSpace: 'nowrap' }}>{hud.score} pt</span>
              <span style={{ color: '#94a3b8' }}>·</span>
              <span style={{ whiteSpace: 'nowrap' }}>{hud.timeLeft.toFixed(1)}s</span>
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 5,
                pointerEvents: 'auto',
                flexShrink: 0,
              }}
            >
              {playOnlyMode ? (
                <button
                  type="button"
                  onClick={() => {
                    setPlayOnlyMode(false);
                    setShowEditorPanel(false);
                    engineRef.current?.stopPlay();
                  }}
                  style={{
                    minHeight: 38,
                    padding: '0 12px',
                    borderRadius: 9,
                    border: '1px solid #38bdf8',
                    background: 'rgba(15, 23, 42, 0.88)',
                    color: '#38bdf8',
                    fontSize: 12.5,
                    fontWeight: 700,
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                  }}
                >
                  Edit
                </button>
              ) : snapshot.mode === 'edit' ? (
                <>
                  <button
                    type="button"
                    aria-label="サンプルギャラリー"
                    title="サンプル"
                    onClick={() => setShowSampleGallery(true)}
                    style={{
                      minHeight: 38,
                      minWidth: 38,
                      padding: '0 8px',
                      borderRadius: 9,
                      border: '1px solid #818cf8',
                      background: 'rgba(49, 46, 129, 0.82)',
                      color: '#e0e7ff',
                      fontSize: 16,
                      fontWeight: 700,
                      cursor: 'pointer',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    🎮
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      engineRef.current?.play();
                    }}
                    style={{
                      minHeight: 38,
                      padding: '0 14px',
                      borderRadius: 9,
                      border: '1px solid #10b981',
                      background: '#047857',
                      color: '#ffffff',
                      fontSize: 13,
                      fontWeight: 700,
                      cursor: 'pointer',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    ▶ PLAY
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.stopPlay()}
                    style={{
                      minHeight: 38,
                      padding: '0 12px',
                      borderRadius: 9,
                      border: '1px solid #f87171',
                      background: '#991b1b',
                      color: '#ffffff',
                      fontSize: 12.5,
                      fontWeight: 700,
                      cursor: 'pointer',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    ■ STOP
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      engineRef.current?.setPaused(!snapshot.isPaused);
                    }}
                    style={{
                      minHeight: 38,
                      minWidth: 38,
                      padding: '0 9px',
                      borderRadius: 9,
                      border: `1px solid ${snapshot.isPaused ? '#facc15' : '#334155'}`,
                      background: snapshot.isPaused ? 'rgba(161, 98, 7, 0.88)' : 'rgba(15, 23, 42, 0.88)',
                      color: '#f8fafc',
                      fontSize: 13,
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                    aria-label={snapshot.isPaused ? '再開' : '一時停止'}
                  >
                    {snapshot.isPaused ? '▶' : '⏸'}
                  </button>
                </>
              )}
            </div>
          </div>
        ) : (
        <div
          style={{
            position: 'absolute',
            top: 12,
            left: 12,
            right: 12,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 8,
            pointerEvents: 'none',
            zIndex: 7,
          }}
        >
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              gap: 12,
              background: 'rgba(15, 23, 42, 0.78)',
              border: '1px solid rgba(148, 163, 184, 0.25)',
              backdropFilter: 'blur(6px)',
              borderRadius: 8,
              padding: '7px 14px',
              fontSize: 14,
              fontWeight: 600,
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 7,
                paddingRight: 10,
                borderRight: '1px solid rgba(148, 163, 184, 0.28)',
              }}
              title={`Clarity Engine v${ENGINE_VERSION} by atsutaro`}
            >
              <img
                src="./atsutaro-logo.png"
                alt="atsutaro"
                style={{ height: 18, width: 'auto', display: 'block', objectFit: 'contain' }}
              />
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 700,
                  padding: '1px 6px',
                  borderRadius: 999,
                  background: 'rgba(56, 189, 248, 0.16)',
                  border: '1px solid rgba(56, 189, 248, 0.45)',
                  color: '#7dd3fc',
                  letterSpacing: 0.3,
                }}
              >
                Clarity v{ENGINE_VERSION}
              </span>
            </div>
            <span>SCORE: {hud.score}</span>
            <span>TIME: {hud.timeLeft.toFixed(1)}s</span>
            <span style={{ color: '#38bdf8' }}>
              {snapshot.mode.toUpperCase()} / {snapshot.cameraMode.toUpperCase()}
            </span>
            {uiMode !== 'beginner' && <PerfStatsPill engineRef={engineRef} />}
            {lastAutosaveAt !== null && snapshot.mode === 'edit' && !playOnlyMode && (
              <span
                style={{
                  fontSize: 11.5,
                  color: '#86efac',
                  fontWeight: 500,
                }}
                title="ブラウザの localStorage へ自動保存されています"
              >
                💾 {formatAutosaveTime(lastAutosaveAt)}
              </span>
            )}
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              flexWrap: 'wrap',
              justifyContent: 'flex-end',
              gap: 6,
              pointerEvents: 'auto',
            }}
          >
            {playOnlyMode ? (
              <button
                type="button"
                data-help-title="エディタを開く"
                data-help="プレイ専用モードを終了し、エディタを開いてこのゲームを自由に編集・改造します。"
                onClick={() => {
                  setPlayOnlyMode(false);
                  setShowEditorPanel(true);
                  engineRef.current?.stopPlay();
                }}
                style={{
                  padding: '7px 13px',
                  borderRadius: 8,
                  border: '1px solid #38bdf8',
                  background: 'rgba(15, 23, 42, 0.85)',
                  color: '#38bdf8',
                  fontSize: 14,
                  fontWeight: 700,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                🛠️ Edit / Remix
              </button>
            ) : (
              <>
                {snapshot.mode === 'edit' ? (
                  <button
                    type="button"
                    data-help-title="テストプレイ開始"
                    data-help="ゲームを実行してテストプレイを開始します。■ STOP で編集前の状態に自動復元されます。"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      engineRef.current?.play();
                    }}
                    style={{
                      padding: '7px 13px',
                      borderRadius: 8,
                      border: '1px solid #10b981',
                      background: '#047857',
                      color: '#ffffff',
                      fontSize: 14,
                      fontWeight: 700,
                      cursor: 'pointer',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    ▶ PLAY
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      data-help-title="編集モードへ戻る"
                      data-help="テストプレイを終了し、PLAY 開始前の編集状態へ戻します。"
                      onClick={() => engineRef.current?.stopPlay()}
                      style={{
                        padding: '7px 12px',
                        borderRadius: 8,
                        border: '1px solid #f87171',
                        background: '#991b1b',
                        color: '#ffffff',
                        fontSize: 13.5,
                        fontWeight: 700,
                        cursor: 'pointer',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      ■ STOP
                    </button>
                    <button
                      type="button"
                      data-help-title="一時停止 / 再開"
                      data-help="Play 中の時間を止めたり再開したりします。"
                      onClick={(e) => {
                        e.currentTarget.blur();
                        engineRef.current?.setPaused(!snapshot.isPaused);
                      }}
                      style={{
                        padding: '7px 10px',
                        borderRadius: 8,
                        border: `1px solid ${snapshot.isPaused ? '#facc15' : '#334155'}`,
                        background: snapshot.isPaused ? 'rgba(161, 98, 7, 0.85)' : 'rgba(15, 23, 42, 0.85)',
                        color: '#f8fafc',
                        fontSize: 13,
                        fontWeight: 700,
                        cursor: 'pointer',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {snapshot.isPaused ? '▶ 再開' : '⏸ 停止'}
                    </button>
                    <button
                      type="button"
                      data-help-title="1フレーム実行 (1/60s)"
                      data-help="一時停止して正確に 1 固定フレーム（1/60 秒）だけ進めます。"
                      onClick={(e) => {
                        e.currentTarget.blur();
                        engineRef.current?.stepOneFrame();
                      }}
                      style={{
                        padding: '7px 9px',
                        borderRadius: 8,
                        border: '1px solid #334155',
                        background: 'rgba(15, 23, 42, 0.85)',
                        color: '#7dd3fc',
                        fontSize: 12.5,
                        fontWeight: 700,
                        cursor: 'pointer',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      ⏭ 1f
                    </button>
                    <select
                      aria-label="再生速度"
                      title="スローモーション速度切替"
                      value={String(snapshot.timeScale)}
                      onChange={(e) => {
                        e.currentTarget.blur();
                        engineRef.current?.setTimeScale(Number(e.target.value));
                      }}
                      style={{
                        padding: '6px 6px',
                        borderRadius: 8,
                        border: '1px solid #334155',
                        background: 'rgba(15, 23, 42, 0.9)',
                        color: snapshot.timeScale < 1 ? '#fde047' : '#e2e8f0',
                        fontSize: 12.5,
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      <option value="1">1.0×</option>
                      <option value="0.5">0.5×</option>
                      <option value="0.2">0.2×</option>
                    </select>
                  </>
                )}
                {uiMode !== 'beginner' && (
                  <button
                    type="button"
                    data-help-title="X線デバッグビュー (X-Ray)"
                    data-help="コライダー枠・速度/重力ベクトル矢印・Raycast 光線・SpatialHashGrid をゼロアロケーションで可視化します。"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      engineRef.current?.setXRayEnabled(!snapshot.xrayEnabled);
                    }}
                    style={{
                      padding: '7px 10px',
                      borderRadius: 8,
                      border: `1px solid ${snapshot.xrayEnabled ? '#22d3ee' : '#334155'}`,
                      background: snapshot.xrayEnabled ? 'rgba(8, 145, 178, 0.4)' : 'rgba(15, 23, 42, 0.85)',
                      color: snapshot.xrayEnabled ? '#a5f3fc' : '#e2e8f0',
                      fontSize: 13,
                      fontWeight: 600,
                      cursor: 'pointer',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    🦴 X-Ray
                  </button>
                )}
                {!(isTouch && snapshot.mode === 'play') && (
                  <>
                <button
                  type="button"
                  data-help-title="ゲーム・サンプル一覧"
                  data-help="マイクラ風・フォートナイト風・カートレースなど全 24 種のサンプルを開いて、すぐ遊ぶか編集できます。"
                  onClick={() => setShowSampleGallery(true)}
                  style={{
                    padding: '7px 11px',
                    borderRadius: 8,
                    border: '1px solid #818cf8',
                    background: 'rgba(49, 46, 129, 0.78)',
                    color: '#e0e7ff',
                    fontSize: 13.5,
                    fontWeight: 700,
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                  }}
                >
                  🎮 サンプル
                </button>
                <button
                  type="button"
                  data-help-title="Hierarchy（オブジェクトブラウザ）"
                  data-help="画面左側に全高の Hierarchy パネルを開閉し、シーン内の全アイテムをツリーやタグ別フォルダで俯瞰します。"
                  onClick={() => setShowObjectBrowser((v) => !v)}
                  style={{
                    padding: '7px 11px',
                    borderRadius: 8,
                    border: `1px solid ${showObjectBrowser ? '#38bdf8' : '#334155'}`,
                    background: showObjectBrowser ? '#0c4a6e' : 'rgba(15, 23, 42, 0.85)',
                    color: showObjectBrowser ? '#e0f2fe' : '#e2e8f0',
                    fontSize: 13.5,
                    fontWeight: 600,
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                  }}
                >
                  🌳 Hierarchy
                </button>
                <button
                  type="button"
                  data-help-title="Project / Assets ブラウザ"
                  data-help="画面下部に内蔵アセット（自然・建築・キャラ/敵・ギミック）と自作 Prefab の一覧を開閉します。地面クリックで連続配置もできます。"
                  onClick={() => setShowAssetBrowser((v) => !v)}
                  style={{
                    padding: '7px 11px',
                    borderRadius: 8,
                    border: `1px solid ${showAssetBrowser ? '#fb923c' : '#334155'}`,
                    background: showAssetBrowser ? '#7c2d12' : 'rgba(15, 23, 42, 0.85)',
                    color: showAssetBrowser ? '#ffedd5' : '#e2e8f0',
                    fontSize: 13.5,
                    fontWeight: 600,
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                  }}
                >
                  📦 Assets
                </button>
                <button
                  type="button"
                  data-help-title="Character Studio"
                  data-help="3D ブロック人形キャラクターをカスタマイズして、プレイヤー・NPC・Prefab としてシーンに追加できます。"
                  onClick={() =>
                    setCharacterStudioState({
                      open: true,
                      targetEntityId:
                        snapshot.entities.find((e) => e.id === snapshot.selectedEntityId)
                          ?.renderable.type === 'character3d'
                          ? snapshot.selectedEntityId
                          : null,
                    })
                  }
                  style={{
                    padding: '7px 11px',
                    borderRadius: 8,
                    border: '1px solid #a855f7',
                    background: 'rgba(88, 28, 135, 0.72)',
                    color: '#f3e8ff',
                    fontSize: 13.5,
                    fontWeight: 600,
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                  }}
                >
                  🧑 Character
                </button>
                <button
                  type="button"
                  data-help-title="VFX Studio"
                  data-help="爆発・火花・煙・魔法などのエフェクトをデザインして、シーンにテスト発射できます。"
                  onClick={() => setShowVfxStudio(true)}
                  style={{
                    padding: '7px 11px',
                    borderRadius: 8,
                    border: '1px solid #f97316',
                    background: 'rgba(154, 52, 18, 0.72)',
                    color: '#ffedd5',
                    fontSize: 13.5,
                    fontWeight: 600,
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                  }}
                >
                  ✨ VFX
                </button>
                <button
                  type="button"
                  data-help-title="Object Studio"
                  data-help="形・サイズ・色・質感（金属 / 発光）をデザインして自分だけのオブジェクトを配置できます。"
                  onClick={() => setShowObjectStudio(true)}
                  style={{
                    padding: '7px 11px',
                    borderRadius: 8,
                    border: '1px solid #10b981',
                    background: 'rgba(6, 78, 59, 0.72)',
                    color: '#d1fae5',
                    fontSize: 13.5,
                    fontWeight: 600,
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                  }}
                >
                  🧊 Object
                </button>
                <button
                  type="button"
                  data-help-title="Background Studio"
                  data-help="空・光・霧・地面の色やワールド地形をデザインしてシーンへ適用できます。"
                  onClick={() => setShowBackgroundStudio(true)}
                  style={{
                    padding: '7px 11px',
                    borderRadius: 8,
                    border: '1px solid #38bdf8',
                    background: 'rgba(12, 74, 110, 0.72)',
                    color: '#e0f2fe',
                    fontSize: 13.5,
                    fontWeight: 600,
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                  }}
                >
                  🌄 背景
                </button>
                  </>
                )}
                <div
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    background: 'rgba(15, 23, 42, 0.9)',
                    border: '1px solid #334155',
                    borderRadius: 8,
                    padding: 2,
                    gap: 2,
                  }}
                >
                  {UI_EXPERIENCE_MODES.map((m) => (
                    <button
                      key={m.key}
                      type="button"
                      data-help-title={`UIモード: ${m.label}`}
                      data-help={m.help}
                      onClick={() => handleChangeUIMode(m.key)}
                      style={{
                        padding: '4px 8px',
                        borderRadius: 6,
                        border: 'none',
                        background: uiMode === m.key ? '#0284c7' : 'transparent',
                        color: uiMode === m.key ? '#ffffff' : '#94a3b8',
                        fontSize: 12,
                        fontWeight: 700,
                        cursor: 'pointer',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {m.emoji} {m.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  data-help-title="エディタパネル開閉"
                  data-help="右側のエディタパネルを表示／非表示にして画面を広く使えます。"
                  onClick={() => setShowEditorPanel((v) => !v)}
                  style={{
                    padding: '7px 13px',
                    borderRadius: 8,
                    border: '1px solid #334155',
                    background: 'rgba(15, 23, 42, 0.85)',
                    color: '#e2e8f0',
                    fontSize: 14,
                    fontWeight: 600,
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {showEditorPanel ? 'Editor ▶' : '◀ Editor'}
                </button>
              </>
            )}
          </div>
        </div>
        )}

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
            onVoxelAction={handleVoxelAction}
            bottomOffset={snapshot.uiWidgets.some((w) => w.type === 'hotbar' && w.hotbarMode !== 'build') ? 96 : 16}
          />
        )}

        {!isMobile && (snapshot.xrayEnabled || (uiMode === 'engineer' && snapshot.mode === 'play')) && (
          <FrameProfilerCard
            engineRef={engineRef}
            isPlaying={snapshot.mode === 'play'}
            timeScale={snapshot.timeScale}
            isPaused={snapshot.isPaused}
          />
        )}

        {/* チュートリアル手順ガイドカード（ステップチェック＆前後チュートリアル切替付き） */}
        {SHOW_LEGACY_TUTORIALS && activeTutorial && stage1Step === null && (
          <div
            style={{
              position: 'absolute',
              top: isMobile ? 'calc(max(8px, env(safe-area-inset-top)) + 48px)' : 64,
              right: isMobile ? 'max(8px, env(safe-area-inset-right))' : 12,
              left: isMobile && showTutorialGuide ? 'max(8px, env(safe-area-inset-left))' : undefined,
              width: isMobile
                ? showTutorialGuide
                  ? 'auto'
                  : 'auto'
                : showTutorialGuide
                  ? 'min(420px, calc(100% - 24px))'
                  : 'auto',
              maxWidth: isMobile && !showTutorialGuide ? 'calc(100% - 20px)' : undefined,
              maxHeight: isMobile ? 'calc(100% - 140px)' : 'calc(100% - 120px)',
              overflowY: 'auto',
              background: 'rgba(15, 23, 42, 0.92)',
              border: '1px solid rgba(56, 189, 248, 0.45)',
              backdropFilter: 'blur(6px)',
              borderRadius: 10,
              padding: showTutorialGuide ? (isMobile ? '12px 13px' : '14px 16px') : (isMobile ? '6px 10px' : '8px 12px'),
              zIndex: showTutorialGuide && isMobile ? 11 : 6,
              fontSize: isMobile ? 13 : 14,
              color: '#e2e8f0',
              boxShadow: '0 6px 20px rgba(0,0,0,0.35)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <strong style={{ color: '#38bdf8', fontSize: 15 }}>
                📘 {activeTutorial.title}
              </strong>
              <button
                type="button"
                data-help-title="チュートリアルガイド表示切替"
                data-help="手順ガイドカードを折りたたんだり再表示したりします。"
                onClick={(e) => {
                  e.currentTarget.blur();
                  setShowTutorialGuide((v) => !v);
                }}
                style={{
                  background: '#1e293b',
                  border: '1px solid #334155',
                  color: '#cbd5e1',
                  borderRadius: 5,
                  padding: '4px 10px',
                  fontSize: 13,
                  cursor: 'pointer',
                  flexShrink: 0,
                }}
              >
                {showTutorialGuide ? '隠す' : 'ガイド表示'}
              </button>
            </div>
            {showTutorialGuide && (
              <>
                <div style={{ fontSize: 13, color: '#cbd5e1', lineHeight: 1.5, marginTop: 6 }}>
                  {activeTutorial.controls}
                </div>
                <div style={{ margin: '10px 0', display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {activeTutorial.steps.map((step, idx) => {
                    const done = Boolean(completedSteps[idx]);
                    return (
                      <div
                        key={idx}
                        onClick={() =>
                          setCompletedSteps((prev) => ({ ...prev, [idx]: !prev[idx] }))
                        }
                        style={{
                          display: 'flex',
                          alignItems: 'flex-start',
                          gap: 8,
                          padding: '7px 9px',
                          borderRadius: 6,
                          background: done ? 'rgba(16, 185, 129, 0.14)' : 'rgba(30, 41, 59, 0.55)',
                          border: `1px solid ${done ? 'rgba(16, 185, 129, 0.4)' : 'transparent'}`,
                          cursor: 'pointer',
                          fontSize: 14,
                          lineHeight: 1.55,
                          opacity: done ? 0.78 : 1,
                        }}
                        title="クリックで完了チェック"
                      >
                        <span style={{ color: done ? '#34d399' : '#38bdf8', fontWeight: 700 }}>
                          {done ? '✓' : `${idx + 1}.`}
                        </span>
                        <span style={{ textDecoration: done ? 'line-through' : 'none' }}>
                          {step}
                        </span>
                      </div>
                    );
                  })}
                </div>
                {(() => {
                  const curIdx = loadedTutorials.findIndex((t) => t.id === activeTutorial.id);
                  const prevTut = curIdx > 0 ? loadedTutorials[curIdx - 1] : null;
                  const nextTut =
                    curIdx >= 0 && curIdx < loadedTutorials.length - 1
                      ? loadedTutorials[curIdx + 1]
                      : null;
                  return (
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                      <button
                        type="button"
                        aria-disabled={!prevTut}
                        data-help-title="前のチュートリアル"
                        data-help={prevTut ? `「${prevTut.title}」へ切り替えます。` : '最初のチュートリアルです。'}
                        onClick={(e) => {
                          e.currentTarget.blur();
                          if (prevTut) handleLoadTutorial(prevTut);
                        }}
                        style={{
                          background: '#1e293b',
                          border: '1px solid #334155',
                          color: prevTut ? '#e2e8f0' : '#475569',
                          borderRadius: 5,
                          padding: '5px 12px',
                          fontSize: 13,
                          cursor: prevTut ? 'pointer' : 'not-allowed',
                        }}
                      >
                        ◀ Prev
                      </button>
                      <span style={{ fontSize: 13, color: '#cbd5e1' }}>
                        {curIdx + 1} / {loadedTutorials.length}
                      </span>
                      <button
                        type="button"
                        aria-disabled={!nextTut}
                        data-help-title="次のチュートリアル"
                        data-help={nextTut ? `「${nextTut.title}」へ切り替えます。` : '最後のチュートリアルです。'}
                        onClick={(e) => {
                          e.currentTarget.blur();
                          if (nextTut) handleLoadTutorial(nextTut);
                        }}
                        style={{
                          background: '#0c4a6e',
                          border: '1px solid #38bdf8',
                          color: nextTut ? '#f8fafc' : '#475569',
                          borderRadius: 5,
                          padding: '5px 12px',
                          fontSize: 13,
                          cursor: nextTut ? 'pointer' : 'not-allowed',
                        }}
                      >
                        Next ▶
                      </button>
                    </div>
                  );
                })()}
              </>
            )}
          </div>
        )}

        {/* Edit モード時はキャンバス操作を邪魔しない下部バナーを表示 */}
        {!isMobile && snapshot.mode === 'edit' && hud.message && (
          <div
            style={{
              position: 'absolute',
              bottom: 14,
              left: '50%',
              transform: 'translateX(-50%)',
              background: 'rgba(15, 23, 42, 0.82)',
              border: '1px solid rgba(56, 189, 248, 0.35)',
              borderRadius: 8,
              padding: '10px 18px',
              maxWidth: 'calc(100% - 24px)',
              textAlign: 'center',
              fontSize: 14,
              color: '#e2e8f0',
              pointerEvents: 'none',
            }}
          >
            EDIT MODE — {hud.message}（クリック選択・ギズモ移動後に ▶ PLAY でテスト、■ STOP で復元）
          </div>
        )}

        {/* Clear / GameOver Overlay */}
        {snapshot.mode === 'play' && hud.phase !== 'playing' && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              background: 'rgba(10, 15, 28, 0.55)',
              backdropFilter: 'blur(3px)',
              gap: 14,
              pointerEvents: 'auto',
            }}
          >
            <h1 style={{ margin: 0, fontSize: 32, color: '#f8fafc' }}>
              {hud.phase === 'clear' ? 'STAGE CLEAR!' : 'GAME OVER'}
            </h1>
            {hud.message && (
              <p style={{ margin: 0, fontSize: 16, color: '#cbd5e1' }}>{hud.message}</p>
            )}
            <div style={{ display: 'flex', gap: 10 }}>
              <button
                type="button"
                onClick={() => engineRef.current?.restartGame()}
                style={{
                  padding: '10px 24px',
                  borderRadius: 8,
                  border: '1px solid #38bdf8',
                  background: '#0284c7',
                  color: '#ffffff',
                  fontSize: 16,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                RETRY
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.stopPlay()}
                style={{
                  padding: '10px 24px',
                  borderRadius: 8,
                  border: '1px solid #64748b',
                  background: '#1e293b',
                  color: '#f1f5f9',
                  fontSize: 16,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                BACK TO EDIT
              </button>
            </div>
          </div>
        )}

        {/* Autosave Restore Banner */}
        {pendingAutosave && snapshot.mode === 'edit' && !playOnlyMode && (
          <div
            style={{
              position: 'absolute',
              top: isMobile ? 'calc(max(8px, env(safe-area-inset-top)) + 90px)' : 56,
              left: '50%',
              transform: 'translateX(-50%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexWrap: isMobile ? 'wrap' : 'nowrap',
              gap: isMobile ? 6 : 10,
              width: isMobile ? 'calc(100% - 20px)' : 'auto',
              maxWidth: 'calc(100% - 20px)',
              padding: isMobile ? '8px 12px' : '8px 14px',
              borderRadius: 10,
              background: 'rgba(15, 23, 42, 0.94)',
              border: '1px solid #38bdf8',
              color: '#f1f5f9',
              fontSize: isMobile ? 12.5 : 13,
              fontWeight: 600,
              boxShadow: '0 8px 24px rgba(0,0,0,0.45)',
              zIndex: 12,
              whiteSpace: isMobile ? 'normal' : 'nowrap',
              textAlign: isMobile ? 'center' : 'left',
            }}
          >
            <span>
              💾 前回の自動保存（{formatAutosaveTime(pendingAutosave.savedAt)}）を復元しますか？
            </span>
            <button
              type="button"
              onClick={() => {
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
              }}
              style={{
                padding: '4px 11px',
                borderRadius: 6,
                border: '1px solid #38bdf8',
                background: '#0284c7',
                color: '#ffffff',
                fontSize: 12.5,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              復元する
            </button>
            <button
              type="button"
              onClick={() => {
                clearAutosave();
                autosaveArmedRef.current = true;
                setPendingAutosave(null);
              }}
              style={{
                padding: '4px 10px',
                borderRadius: 6,
                border: '1px solid #475569',
                background: '#1e293b',
                color: '#cbd5e1',
                fontSize: 12.5,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              破棄
            </button>
          </div>
        )}

        {/* Stamp Placement Indicator */}
        {stampTarget && snapshot.mode === 'edit' && (
          <div
            style={{
              position: 'absolute',
              bottom: isMobile ? 'calc(66px + env(safe-area-inset-bottom))' : 14,
              left: '50%',
              transform: 'translateX(-50%)',
              display: 'flex',
              alignItems: 'center',
              flexWrap: isMobile ? 'wrap' : 'nowrap',
              justifyContent: 'center',
              gap: 8,
              maxWidth: 'calc(100% - 20px)',
              padding: '7px 14px',
              borderRadius: isMobile ? 12 : 999,
              background: 'rgba(124, 45, 18, 0.92)',
              border: '1px solid #fb923c',
              color: '#ffedd5',
              fontSize: isMobile ? 12 : 13,
              fontWeight: 700,
              boxShadow: '0 6px 18px rgba(0,0,0,0.4)',
              zIndex: 8,
            }}
          >
            <span>
              🖌 スタンプ:{' '}
              {stampTarget.kind === 'asset'
                ? getAssetById(stampTarget.id)?.name ?? stampTarget.id
                : stampTarget.name}{' '}
              — 地面をタップで配置
            </span>
            <button
              type="button"
              onClick={() => setStampTarget(null)}
              style={{
                padding: '2px 9px',
                borderRadius: 999,
                border: '1px solid #fdba74',
                background: '#431407',
                color: '#ffedd5',
                fontSize: 12,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              終了 (Esc)
            </button>
          </div>
        )}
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
            onSpawnAsset={(assetId) => {
              const engine = engineRef.current;
              const asset = getAssetById(assetId);
              if (!engine || !asset) return;
              const jitterX = Number(((Math.random() - 0.5) * 6).toFixed(2));
              const jitterZ = Number(((Math.random() - 0.5) * 6).toFixed(2));
              engine.spawnEntitiesBatch(asset.buildEntities(jitterX, 0, jitterZ));
            }}
            onSpawnPrefab={(name) => engineRef.current?.spawnPrefab(name)}
            onOpenCharacterStudio={() =>
              setCharacterStudioState({ open: true, targetEntityId: null })
            }
            onClose={() => {
              setStampTarget(null);
              setShowAssetBrowser(false);
            }}
          />
        )}
      </div>

      {/* Mobile Bottom Navigation Bar (Thumb Zone) */}
      {isMobile && !playOnlyMode && snapshot.mode === 'edit' && (
        <nav
          aria-label="モバイル編集メニュー"
          style={{
            position: 'fixed',
            left: 0,
            right: 0,
            bottom: 0,
            zIndex: 20,
            display: 'grid',
            gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
            background: 'rgba(13, 19, 34, 0.94)',
            borderTop: '1px solid #1e293b',
            backdropFilter: 'blur(10px)',
            paddingBottom: 'env(safe-area-inset-bottom)',
          }}
        >
          {(
            [
              ['hierarchy', '🌳', '一覧', showObjectBrowser],
              ['assets', '📦', '素材', showAssetBrowser],
              ['character', '🧑', 'キャラ', characterStudioState.open],
              ['object', '🧊', '物', showObjectStudio],
              ['background', '🌄', '背景', showBackgroundStudio],
              ['vfx', '✨', 'VFX', showVfxStudio],
              ['editor', '🛠️', '編集', showEditorPanel],
            ] as const
          ).map(([key, icon, label, active]) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                if (key === 'character') {
                  setShowObjectBrowser(false);
                  setShowAssetBrowser(false);
                  setShowEditorPanel(false);
                  setCharacterStudioState({
                    open: true,
                    targetEntityId:
                      snapshot.entities.find((e) => e.id === snapshot.selectedEntityId)
                        ?.renderable.type === 'character3d'
                        ? snapshot.selectedEntityId
                        : null,
                  });
                } else if (key === 'object') {
                  setShowObjectBrowser(false);
                  setShowAssetBrowser(false);
                  setShowEditorPanel(false);
                  setShowObjectStudio(true);
                } else if (key === 'background') {
                  setShowObjectBrowser(false);
                  setShowAssetBrowser(false);
                  setShowEditorPanel(false);
                  setShowBackgroundStudio(true);
                } else if (key === 'vfx') {
                  setShowObjectBrowser(false);
                  setShowAssetBrowser(false);
                  setShowEditorPanel(false);
                  setShowVfxStudio(true);
                } else {
                  handleToggleMobileSheet(key);
                }
              }}
              style={{
                minHeight: 52,
                border: 'none',
                background: 'transparent',
                color: active ? '#38bdf8' : '#cbd5e1',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 2,
                fontSize: 11,
                fontWeight: active ? 700 : 600,
                cursor: 'pointer',
              }}
            >
              <span style={{ fontSize: 17, lineHeight: 1 }}>{icon}</span>
              <span>{label}</span>
            </button>
          ))}
        </nav>
      )}

      {/* Mobile Overlay Sheet Backdrop */}
      {hasMobileOverlay && (
        <div
          onClick={() => {
            setShowObjectBrowser(false);
            setShowAssetBrowser(false);
            setShowEditorPanel(false);
          }}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 25,
            background: 'rgba(2, 6, 23, 0.55)',
            backdropFilter: 'blur(2px)',
          }}
        />
      )}

      {/* Mobile Hierarchy Bottom Sheet */}
      {isMobile && showObjectBrowser && !playOnlyMode && (
        <div
          style={{
            position: 'fixed',
            left: 0,
            right: 0,
            bottom: 0,
            height: '76dvh',
            zIndex: 30,
            display: 'flex',
            flexDirection: 'column',
            borderRadius: '16px 16px 0 0',
            overflow: 'hidden',
            background: '#0d1322',
            borderTop: '1px solid #334155',
            paddingBottom: 'env(safe-area-inset-bottom)',
            boxShadow: '0 -12px 32px rgba(0,0,0,0.55)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'center', paddingTop: 8, paddingBottom: 2 }}>
            <div style={{ width: 40, height: 4, borderRadius: 99, background: '#334155' }} />
          </div>
          <ObjectBrowser
            mode="dock"
            isMobile
            entities={snapshot.entities}
            selectedEntityId={snapshot.selectedEntityId}
            selectedEntityIds={snapshot.selectedEntityIds}
            onSelectEntity={(id, additive) => engineRef.current?.selectEntity(id, additive)}
            onSelectEntities={(ids) => engineRef.current?.selectEntities(ids)}
            onFocusEntity={(id) => {
              engineRef.current?.focusEntity(id);
              setShowObjectBrowser(false);
            }}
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
            onOpenCharacterStudio={(entityId) => {
              setShowObjectBrowser(false);
              setCharacterStudioState({ open: true, targetEntityId: entityId ?? null });
            }}
            onCloseDock={() => setShowObjectBrowser(false)}
          />
        </div>
      )}

      {/* Mobile Assets Bottom Sheet */}
      {isMobile && showAssetBrowser && !playOnlyMode && (
        <div
          style={{
            position: 'fixed',
            left: 0,
            right: 0,
            bottom: 0,
            height: '52dvh',
            zIndex: 30,
            display: 'flex',
            flexDirection: 'column',
            borderRadius: '16px 16px 0 0',
            overflow: 'hidden',
            background: '#0d1322',
            borderTop: '1px solid #334155',
            paddingBottom: 'env(safe-area-inset-bottom)',
            boxShadow: '0 -12px 32px rgba(0,0,0,0.55)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'center', paddingTop: 8, paddingBottom: 2 }}>
            <div style={{ width: 40, height: 4, borderRadius: 99, background: '#334155' }} />
          </div>
          <AssetBrowserDrawer
            isMobile
            prefabs={snapshot.prefabs}
            stampTarget={stampTarget}
            consoleLogs={consoleLogs}
            onClearConsole={() => engineRef.current?.clearConsoleLogs()}
            onSelectEntity={(id) => engineRef.current?.selectEntity(id)}
            onSetStampTarget={(target) => {
              setStampTarget(target);
              if (target) setShowAssetBrowser(false);
            }}
            onSpawnAsset={(assetId) => {
              const engine = engineRef.current;
              const asset = getAssetById(assetId);
              if (!engine || !asset) return;
              const jitterX = Number(((Math.random() - 0.5) * 6).toFixed(2));
              const jitterZ = Number(((Math.random() - 0.5) * 6).toFixed(2));
              engine.spawnEntitiesBatch(asset.buildEntities(jitterX, 0, jitterZ));
              setShowAssetBrowser(false);
            }}
            onSpawnPrefab={(name) => {
              engineRef.current?.spawnPrefab(name);
              setShowAssetBrowser(false);
            }}
            onOpenCharacterStudio={() => {
              setShowAssetBrowser(false);
              setCharacterStudioState({ open: true, targetEntityId: null });
            }}
            onClose={() => {
              setStampTarget(null);
              setShowAssetBrowser(false);
            }}
          />
        </div>
      )}

      {/* Right Editor Debug Panel (Desktop Side / Mobile Bottom Sheet) */}
      {showEditorPanel && (!isMobile || !playOnlyMode) && (
        <div
          style={
            isMobile
              ? {
                  position: 'fixed',
                  left: 0,
                  right: 0,
                  bottom: 0,
                  height: '82dvh',
                  zIndex: 30,
                  display: 'flex',
                  flexDirection: 'column',
                  borderRadius: '16px 16px 0 0',
                  overflow: 'hidden',
                  background: '#161b26',
                  borderTop: '1px solid #334155',
                  paddingBottom: 'env(safe-area-inset-bottom)',
                  boxShadow: '0 -12px 32px rgba(0,0,0,0.55)',
                }
              : { display: 'flex', height: '100%', flexShrink: 0 }
          }
        >
          {isMobile && (
            <div style={{ display: 'flex', justifyContent: 'center', paddingTop: 8, paddingBottom: 2, background: '#161b26' }}>
              <div style={{ width: 40, height: 4, borderRadius: 99, background: '#334155' }} />
            </div>
          )}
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
            if (isTouch) {
              setShowEditorPanel(false);
              setShowAssetBrowser(false);
              setShowObjectBrowser(false);
            }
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
          onSetGraphicsQuality={(quality) => {
            const isRealistic = quality === 'realistic';
            engineRef.current?.setRealisticWater(isRealistic);
            engineRef.current?.setRealisticEnvironment(isRealistic);
            engineRef.current?.setBloomEnabled(isRealistic);
            try {
              if (typeof window !== 'undefined') {
                window.localStorage.setItem('blocka_realistic_water_v1', isRealistic ? '1' : '0');
                window.localStorage.setItem('blocka_realistic_env_v1', isRealistic ? '1' : '0');
              }
            } catch {
              // ignore storage errors
            }
          }}
          onSetWaterShaderLab={(params) => engineRef.current?.setWaterShaderLab(params)}
          onSetSkyShaderLab={(params) => engineRef.current?.setSkyShaderLab(params)}
          aiBridgeState={aiBridgeState}
          onConnectAIBridge={(url, token, requireConfirm) => {
            aiBridgeRef.current?.setRequireConfirm(requireConfirm);
            aiBridgeRef.current?.connect(url, token);
          }}
          onDisconnectAIBridge={() => aiBridgeRef.current?.disconnect()}
          onSetAIBridgeConfirm={(requireConfirm) =>
            aiBridgeRef.current?.setRequireConfirm(requireConfirm)
          }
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
            engineRef.current?.setMasterVolume(vol);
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
          onOpenCharacterStudio={(entityId) =>
            setCharacterStudioState({ open: true, targetEntityId: entityId ?? null })
          }
          onSelectEntities={(ids) => engineRef.current?.selectEntities(ids)}
          onFocusEntity={(id) => engineRef.current?.focusEntity(id)}
          onGroupSelected={() => engineRef.current?.groupSelectedEntities()}
          onBulkUpdateEntities={(ids, patch) => engineRef.current?.updateEntitiesBulk(ids, patch)}
        />
        </div>
      )}

      {characterStudioState.open && (
        <Suspense fallback={null}>
          <CharacterStudioModal
            initialName={studioTargetEntity?.name ?? 'Hero Character'}
            initialAppearance={
              studioTargetEntity?.renderable.character
                ? normalizeCharacterAppearance(studioTargetEntity.renderable.character)
                : DEFAULT_CHARACTER_APPEARANCE
            }
            targetEntityId={studioTargetEntity?.id ?? null}
            onApplyToEntity={handleApplyCharacter}
            onSpawnCharacter={handleSpawnCharacter}
            onSavePrefab={handleSaveCharacterPrefab}
            onImportGlbModel={(modelName, dataUrl, options) => {
              const engine = engineRef.current;
              if (!engine) return;
              const role = options?.role ?? 'player';
              const scale = options?.scale ?? 1.0;
              const player = snapshot.entities.find(
                (e) => e.tag === 'player' || Boolean(e.components?.playerControl)
              );
              const spawnX = role === 'player' ? (player ? player.transform.x + 2.0 : 0) : (player ? player.transform.x + 2.5 : 0);
              const spawnZ = player ? player.transform.z : 0;
              const w = Number((1.2 * scale).toFixed(2));
              const h = Number((2.0 * scale).toFixed(2));
              const d = Number((1.2 * scale).toFixed(2));
              const added = engine.addEntity({
                name: modelName,
                tag: role,
                transform: { x: spawnX, y: h * 0.5, z: spawnZ, width: w, height: h, depth: d },
                renderable: { type: 'model3d', color: '#e2e8f0', modelUrl: dataUrl },
                isStatic: role === 'prop',
                gravityScale: role === 'prop' ? 0 : 1,
                colliderShape: role === 'prop' ? 'box' : 'capsule',
                components:
                  role === 'player'
                    ? { playerControl: createDefaultBehavior('playerControl') }
                    : undefined,
              });
              engine.focusEntity(added.id);
              setCharacterStudioState({ open: false, targetEntityId: null });
            }}
            onClose={() => setCharacterStudioState({ open: false, targetEntityId: null })}
          />
        </Suspense>
      )}

      {showVfxStudio && (
        <Suspense fallback={null}>
          <VfxStudioModal
            onFireInScene={(layers) => {
              const engine = engineRef.current;
              if (!engine) return;
              const player = snapshot.entities.find(
                (e) => e.tag === 'player' || Boolean(e.components?.playerControl)
              );
              const origin = player
                ? { x: player.transform.x, y: player.transform.y + 0.8, z: player.transform.z }
                : { x: 0, y: 1.5, z: 0 };
              for (const layer of layers) {
                engine.particles.emit({
                  ...layer,
                  x: origin.x,
                  y: origin.y,
                  z: origin.z,
                });
              }
              engine.sound.playHit();
              setShowVfxStudio(false);
            }}
            onClose={() => setShowVfxStudio(false)}
          />
        </Suspense>
      )}

      {showObjectStudio && (
        <Suspense fallback={null}>
          <ObjectStudioModal
            onSpawnObject={(options) => {
              const engine = engineRef.current;
              if (!engine) return;
              const player = snapshot.entities.find(
                (e) => e.tag === 'player' || Boolean(e.components?.playerControl)
              );
              const originX = player ? player.transform.x + 2.5 : 0;
              const originZ = player ? player.transform.z : 0;
              const added = engine.addEntity({
                ...options,
                transform: {
                  ...options.transform,
                  x: originX,
                  z: originZ,
                },
              });
              engine.focusEntity(added.id);
              setShowObjectStudio(false);
            }}
            onClose={() => setShowObjectStudio(false)}
          />
        </Suspense>
      )}

      {showBackgroundStudio && (
        <Suspense fallback={null}>
          <BackgroundStudioModal
            currentEnvironment={snapshot.environment}
            currentGroundColor={
              snapshot.entities.find(
                (e) =>
                  e.tag === 'terrain' ||
                  e.name === 'Baseplate' ||
                  e.name.toLowerCase().includes('ground') ||
                  e.name.toLowerCase().includes('floor')
              )?.renderable.color ?? '#4ade80'
            }
            onApplyEnvironment={(patch, groundColor) => {
              const engine = engineRef.current;
              if (!engine) return;
              engine.updateEnvironment(patch);
              if (groundColor) {
                const ground = snapshot.entities.find(
                  (e) =>
                    e.tag === 'terrain' ||
                    e.name === 'Baseplate' ||
                    e.name.toLowerCase().includes('ground') ||
                    e.name.toLowerCase().includes('floor')
                );
                if (ground) {
                  engine.updateEntity(ground.id, { renderable: { color: groundColor } });
                }
              }
            }}
            onLoadWorldPreset={handleLoadWorldPreset}
            onClose={() => setShowBackgroundStudio(false)}
          />
        </Suspense>
      )}

      {showSampleGallery && (
        <Suspense fallback={null}>
          <SampleGalleryModal
            activeTutorialId={activeTutorial?.id ?? null}
            onLoadTutorial={handleLoadTutorial}
            onClose={() => setShowSampleGallery(false)}
          />
        </Suspense>
      )}

      {!playOnlyMode && stage1Step !== null && (
        <Stage1Tutorial
          step={stage1Step}
          snapshot={snapshot}
          isMobile={isMobile}
          onSelectDifficulty={(mode) => {
            handleChangeUIMode(mode);
            if (mode === 'beginner') {
              setStage1Step('place_player');
            } else {
              // 標準 / エンジニアは空の広場ですぐ編集開始
              setShowEditorPanel(true);
              markStage1Done();
            }
          }}
          onPlacePlayer={() => {
            const added = engineRef.current?.addEntity(createStarterPlayerOptions());
            if (added) {
              engineRef.current?.focusEntity(added.id);
            }
          }}
          onStartPlay={() => {
            engineRef.current?.play();
          }}
          onStopPlay={() => {
            engineRef.current?.stopPlay();
          }}
          onPlaceCoin={() => {
            engineRef.current?.addEntity(createStarterCoinOptions());
          }}
          onPlaceGoal={() => {
            engineRef.current?.addEntity(createStarterGoalOptions());
          }}
          onQuickTweakSpeed={() => {
            const engine = engineRef.current;
            if (!engine) return;
            const player = snapshot.entities.find(
              (e) => e.tag === 'player' || Boolean(e.components?.playerControl)
            );
            if (!player) return;
            const pc = (player.components?.playerControl as Record<string, unknown> | undefined) ?? {};
            const prevSpeed = typeof pc.moveSpeed === 'number' ? pc.moveSpeed : 7;
            engine.setEntityComponent(player.id, 'playerControl', {
              ...pc,
              moveSpeed: prevSpeed + 4,
            });
          }}
          onQuickTweakSunset={() => {
            engineRef.current?.updateEnvironment({
              skyPreset: 'sunset',
              backgroundColor: '#fb923c',
              fogColor: '#fed7aa',
            });
          }}
          onAdvance={(next) => setStage1Step(next)}
          onStartStage2={() => {
            if (snapshot.mode === 'play') {
              engineRef.current?.stopPlay();
            }
            markStage1Done();
            setStage2Step('place_box');
          }}
          onFinish={() => markStage1Done()}
          onSkip={() => markStage1Done()}
        />
      )}

      {!playOnlyMode && stage2Step !== null && (
        <Stage2Tutorial
          step={stage2Step}
          snapshot={snapshot}
          isMobile={isMobile}
          onPlaceBox={() => {
            engineRef.current?.addEntity(createStarterBoxOptions());
          }}
          onPlaceJumpPad={() => {
            engineRef.current?.addEntity(createStarterJumpPadOptions());
          }}
          onPlaceTree={() => {
            engineRef.current?.addEntity(createStarterTreeOptions());
          }}
          onQuickMoveBox={() => {
            const engine = engineRef.current;
            if (!engine) return;
            const target = snapshot.entities.find(
              (e) => e.tag === 'prop' || e.tag === 'nature' || e.tag === 'jumppad'
            );
            if (!target) return;
            engine.updateEntity(target.id, {
              transform: {
                x: target.transform.x + 2,
                y: target.transform.y + 0.25,
                width: target.transform.width + 0.5,
                height: target.transform.height + 0.5,
                depth: target.transform.depth + 0.5,
              },
            });
          }}
          onQuickDuplicate={() => {
            const engine = engineRef.current;
            if (!engine) return;
            const target = snapshot.entities.find(
              (e) => e.tag === 'prop' || e.tag === 'nature' || e.tag === 'jumppad'
            );
            if (!target) return;
            engine.duplicateEntity(target.id);
          }}
          onStartPlay={() => {
            engineRef.current?.play();
          }}
          onAdvance={(next) => setStage2Step(next)}
          onStartStage3={() => {
            if (snapshot.mode === 'play') {
              engineRef.current?.stopPlay();
            }
            setStage2Step(null);
            setStage3Step('switch_2d');
          }}
          onFinish={() => setStage2Step(null)}
          onSkip={() => setStage2Step(null)}
        />
      )}

      {!playOnlyMode && stage3Step !== null && (
        <Stage3Tutorial
          step={stage3Step}
          snapshot={snapshot}
          isMobile={isMobile}
          onSetCameraMode={(mode) => {
            engineRef.current?.setCameraMode(mode);
          }}
          onFocusPlayer={() => {
            const player =
              snapshot.entities.find((e) => e.tag === 'player' || Boolean(e.components?.playerControl)) ??
              snapshot.entities.find((e) => e.tag !== 'ground');
            if (player) {
              engineRef.current?.focusEntity(player.id);
            }
          }}
          onStartPlay={() => {
            engineRef.current?.play();
          }}
          onAdvance={(next) => setStage3Step(next)}
          onStartStage4={() => {
            if (snapshot.mode === 'play') {
              engineRef.current?.stopPlay();
            }
            setStage3Step(null);
            setStage4Step('try_sunset');
          }}
          onFinish={() => setStage3Step(null)}
          onSkip={() => setStage3Step(null)}
        />
      )}

      {!playOnlyMode && stage4Step !== null && (
        <Stage4Tutorial
          step={stage4Step}
          snapshot={snapshot}
          isMobile={isMobile}
          onUpdateEnvironment={(partial) => {
            engineRef.current?.updateEnvironment(partial);
          }}
          onToggleBloom={() => {
            const next = !snapshot.bloomEnabled;
            engineRef.current?.setBloomEnabled(next);
          }}
          onToggleRealisticEnv={() => {
            const next = !snapshot.realisticEnvironment;
            engineRef.current?.setRealisticEnvironment(next);
          }}
          onStartPlay={() => {
            engineRef.current?.play();
          }}
          onAdvance={(next) => setStage4Step(next)}
          onStartStage5={() => {
            if (snapshot.mode === 'play') {
              engineRef.current?.stopPlay();
            }
            setStage4Step(null);
            setStage5Step('place_enemy');
          }}
          onFinish={() => setStage4Step(null)}
          onSkip={() => setStage4Step(null)}
        />
      )}

      {!playOnlyMode && stage5Step !== null && (
        <Stage5Tutorial
          step={stage5Step}
          snapshot={snapshot}
          isMobile={isMobile}
          onPlaceEnemy={() => {
            engineRef.current?.addEntity(createStarterEnemyOptions());
          }}
          onPlaceEmitter={() => {
            engineRef.current?.addEntity(createStarterVfxEmitterOptions());
          }}
          onOpenVfxStudio={() => {
            setShowVfxStudio(true);
          }}
          onQuickFireExplosion={() => {
            const engine = engineRef.current;
            if (!engine) return;
            const player = snapshot.entities.find(
              (e) => e.tag === 'player' || Boolean(e.components?.playerControl)
            );
            const origin = player
              ? { x: player.transform.x, y: player.transform.y + 0.8, z: player.transform.z }
              : { x: 0, y: 1.5, z: 0 };
            engine.particles.emit({
              x: origin.x,
              y: origin.y,
              z: origin.z,
              count: 28,
              color: '#ff7a18',
              speedMin: 3,
              speedMax: 11,
              size: 0.42,
              life: 0.72,
              drag: 2.8,
              spreadZ: 6,
            });
            engine.particles.emit({
              x: origin.x,
              y: origin.y,
              z: origin.z,
              count: 16,
              color: '#fde047',
              speedMin: 1.8,
              speedMax: 6,
              size: 0.56,
              life: 0.55,
              drag: 3.1,
              spreadZ: 5,
            });
            engine.sound.playHit();
          }}
          onAddUiWidget={() => {
            engineRef.current?.addUIWidget({
              type: 'label',
              label: 'Stage 5 プレイ中！',
              x: 50,
              y: 18,
            });
          }}
          onStartPlay={() => {
            engineRef.current?.play();
          }}
          onAdvance={(next) => setStage5Step(next)}
          onStartStage6={() => {
            if (snapshot.mode === 'play') {
              engineRef.current?.stopPlay();
            }
            setStage5Step(null);
            setStage6Step('place_script_obj');
          }}
          onFinish={() => setStage5Step(null)}
          onSkip={() => setStage5Step(null)}
        />
      )}

      {!playOnlyMode && stage6Step !== null && (
        <Stage6Tutorial
          step={stage6Step}
          snapshot={snapshot}
          isMobile={isMobile}
          onPlaceScriptCube={() => {
            const added = engineRef.current?.addEntity(createStarterScriptBoxOptions());
            if (added) {
              engineRef.current?.focusEntity(added.id);
            }
          }}
          onSelectScriptCube={() => {
            const engine = engineRef.current;
            if (!engine) return;
            const target = snapshot.entities.find((e) => Boolean(e.components?.script));
            if (target) {
              engine.selectEntities([target.id]);
              engine.focusEntity(target.id);
            }
            setShowEditorPanel(true);
          }}
          onQuickTweakScript={() => {
            const engine = engineRef.current;
            if (!engine) return;
            const target = snapshot.entities.find((e) => Boolean(e.components?.script));
            if (!target) return;
            engine.setEntityComponent(target.id, 'script', {
              enabled: true,
              language: 'python',
              code: FAST_SPIN_SCRIPT,
            });
          }}
          onStartPlay={() => {
            engineRef.current?.play();
          }}
          onStopPlay={() => {
            engineRef.current?.stopPlay();
          }}
          onAdvance={(next) => setStage6Step(next)}
          onStartStage7={() => {
            if (snapshot.mode === 'play') {
              engineRef.current?.stopPlay();
            }
            setStage6Step(null);
            setStage7Step('overview_mcp');
          }}
          onFinish={() => setStage6Step(null)}
          onSkip={() => setStage6Step(null)}
        />
      )}

      {!playOnlyMode && stage7Step !== null && (
        <Stage7Tutorial
          step={stage7Step}
          snapshot={snapshot}
          isMobile={isMobile}
          onCopySceneJson={() => {
            const json = engineRef.current?.exportSceneJSON();
            if (json && typeof navigator !== 'undefined' && navigator.clipboard) {
              void navigator.clipboard.writeText(json).catch(() => {});
            }
          }}
          onSpawnAiDemoObject={() => {
            const engine = engineRef.current;
            if (!engine) return;
            const added = engine.addEntity({
              name: 'AI Demo Beacon',
              tag: 'ai_demo',
              transform: { x: -3, y: 1.5, z: 3, width: 1.1, height: 2.2, depth: 1.1 },
              renderable: {
                type: 'cone3d',
                color: '#818cf8',
                emissive: '#6366f1',
                emissiveIntensity: 0.7,
              },
              isStatic: true,
              isTrigger: true,
            });
            engine.focusEntity(added.id);
          }}
          onAdvance={(next) => setStage7Step(next)}
          onOpenObjectStudio={() => {
            setStage7Step(null);
            setShowObjectStudio(true);
          }}
          onFinish={() => setStage7Step(null)}
          onSkip={() => setStage7Step(null)}
        />
      )}

      <HelpTooltipLayer />
    </div>
  );
};

export default App;
