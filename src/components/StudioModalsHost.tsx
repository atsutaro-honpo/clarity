import React, { Suspense, lazy, type MutableRefObject } from 'react';
import {
  type AIBridgeStateSnapshot,
  type CharacterAppearance,
  type ClarityAIBridgeClient,
  DEFAULT_CHARACTER_APPEARANCE,
  type EngineSnapshot,
  type Entity,
  type GameEngine,
  type SampleRemixMission,
  type ScriptBehavior,
  createDefaultBehavior,
  normalizeCharacterAppearance,
} from '../engine';
import type { TutorialDefinition } from '../games/TutorialScenes';
import type { TimeOfDayKey, WorldBiomeKey } from '../games/WorldPresets';
import type { AIStudioLaunchIntent } from '../studios/aiStudioLaunch';
import type { SavedProjectRecord } from '../utils/myProjects';
import { ModalErrorBoundary } from './ModalErrorBoundary';
import { SampleGalleryModal } from './SampleGalleryModal';

function retryImport<M>(loader: () => Promise<M>, retries = 3): () => Promise<M> {
  return async () => {
    let lastError: unknown;
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        return await loader();
      } catch (err) {
        lastError = err;
        if (attempt < retries) {
          await new Promise<void>((resolve) => setTimeout(resolve, 250 * (attempt + 1)));
        }
      }
    }
    throw lastError;
  };
}

const CharacterStudioModal = lazy(
  retryImport(() =>
    import('./CharacterStudioModal').then((m) => ({
      default: m.CharacterStudioModal,
    }))
  )
);
const VfxStudioModal = lazy(
  retryImport(() =>
    import('../studios/VfxStudioModal').then((m) => ({
      default: m.VfxStudioModal,
    }))
  )
);
const ObjectStudioModal = lazy(
  retryImport(() =>
    import('../studios/ObjectStudioModal').then((m) => ({
      default: m.ObjectStudioModal,
    }))
  )
);
const BackgroundStudioModal = lazy(
  retryImport(() =>
    import('../studios/BackgroundStudioModal').then((m) => ({
      default: m.BackgroundStudioModal,
    }))
  )
);
const MyProjectsModal = lazy(
  retryImport(() =>
    import('./MyProjectsModal').then((m) => ({
      default: m.MyProjectsModal,
    }))
  )
);
const AIStudioModal = lazy(
  retryImport(() =>
    import('../studios/AIStudioModal').then((m) => ({
      default: m.AIStudioModal,
    }))
  )
);
const ScriptEditorModal = lazy(
  retryImport(() =>
    import('./ScriptEditorModal').then((m) => ({
      default: m.ScriptEditorModal,
    }))
  )
);
const LearningHubModal = lazy(
  retryImport(() =>
    import('./LearningHubModal').then((m) => ({
      default: m.LearningHubModal,
    }))
  )
);

export interface ScriptModalLaunchOptions {
  initialLine?: number | null;
  autoStartBlankDrill?: boolean;
  initialOneLineChallengeId?: string | null;
  missionBanner?: { titleJa: string; hintJa: string } | null;
}

export interface PendingAIConfirmState {
  id: number;
  toolName: string;
  summaryJa: string;
  queueLength: number;
}

export interface StudioModalsHostProps {
  isMobile: boolean;
  engineRef: MutableRefObject<GameEngine | null>;
  aiBridgeRef: MutableRefObject<ClarityAIBridgeClient | null>;
  snapshot: EngineSnapshot;
  characterStudioOpen: boolean;
  studioTargetEntity: Entity | null;
  onApplyCharacter: (
    entityId: string,
    name: string,
    appearance: CharacterAppearance
  ) => void;
  onSpawnCharacter: (
    role: 'player' | 'npc',
    name: string,
    appearance: CharacterAppearance
  ) => void;
  onSaveCharacterPrefab: (name: string, appearance: CharacterAppearance) => void;
  onCloseCharacterStudio: () => void;
  showVfxStudio: boolean;
  onCloseVfxStudio: () => void;
  showObjectStudio: boolean;
  onCloseObjectStudio: () => void;
  showBackgroundStudio: boolean;
  onCloseBackgroundStudio: () => void;
  showSampleGallery: boolean;
  activeTutorialId: string | null;
  onLoadTutorial: (tutorial: TutorialDefinition, options?: { autoPlay?: boolean }) => void;
  onCloseSampleGallery: () => void;
  showMyProjectsModal: boolean;
  activeProjectId: string | null;
  activeProjectName: string;
  onSaveMyProject: (name: string, overwriteId?: string) => Promise<SavedProjectRecord | null>;
  onLoadMyProject: (record: SavedProjectRecord, options?: { autoPlay?: boolean }) => void;
  onCloseMyProjectsModal: () => void;
  showAIStudio: boolean;
  aiStudioIntent?: AIStudioLaunchIntent | null;
  aiBridgeState: AIBridgeStateSnapshot;
  mcpRequireConfirm: boolean;
  onSetMcpRequireConfirm: (requireConfirm: boolean) => void;
  onLoadWorldPreset: (biome: WorldBiomeKey, timeOfDay: TimeOfDayKey) => void;
  onOpenAIStudio?: (intent?: AIStudioLaunchIntent) => void;
  onCloseAIStudio: () => void;
  onOpenScriptBlankDrill?: (entityId: string) => void;
  showLearningHub?: boolean;
  completedStages?: readonly number[];
  onStartLearningStage?: (stage: 1 | 2 | 3 | 4 | 5 | 6 | 7) => void;
  onStartOneLineChallenge?: (challengeId: string) => void;
  onStartRemixMission?: (mission: SampleRemixMission) => void;
  onCloseLearningHub?: () => void;
  scriptModalEntityId: string | null;
  scriptModalOptions?: ScriptModalLaunchOptions | null;
  onSelectScriptEntity: (entityId: string) => void;
  onCloseScriptModal: () => void;
  pendingAIConfirm: PendingAIConfirmState | null;
  onResolveAIConfirm: (accepted: boolean) => void;
}

export const StudioModalsHost: React.FC<StudioModalsHostProps> = ({
  isMobile,
  engineRef,
  aiBridgeRef,
  snapshot,
  characterStudioOpen,
  studioTargetEntity,
  onApplyCharacter,
  onSpawnCharacter,
  onSaveCharacterPrefab,
  onCloseCharacterStudio,
  showVfxStudio,
  onCloseVfxStudio,
  showObjectStudio,
  onCloseObjectStudio,
  showBackgroundStudio,
  onCloseBackgroundStudio,
  showSampleGallery,
  activeTutorialId,
  onLoadTutorial,
  onCloseSampleGallery,
  showMyProjectsModal,
  activeProjectId,
  activeProjectName,
  onSaveMyProject,
  onLoadMyProject,
  onCloseMyProjectsModal,
  showAIStudio,
  aiStudioIntent = null,
  aiBridgeState,
  mcpRequireConfirm,
  onSetMcpRequireConfirm,
  onLoadWorldPreset,
  onOpenAIStudio,
  onCloseAIStudio,
  onOpenScriptBlankDrill,
  showLearningHub = false,
  completedStages = [],
  onStartLearningStage,
  onStartOneLineChallenge,
  onStartRemixMission,
  onCloseLearningHub,
  scriptModalEntityId,
  scriptModalOptions = null,
  onSelectScriptEntity,
  onCloseScriptModal,
  pendingAIConfirm,
  onResolveAIConfirm,
}) => {
  const modalScriptEntity = scriptModalEntityId
    ? snapshot.entities.find((e) => e.id === scriptModalEntityId) ?? null
    : null;
  const modalScriptComp = modalScriptEntity
    ? (modalScriptEntity.components.script as ScriptBehavior | undefined)
    : undefined;

  return (
    <>
      {characterStudioOpen && (
        <ModalErrorBoundary title="Character Studio" onClose={onCloseCharacterStudio}>
          <Suspense fallback={null}>
            <CharacterStudioModal
              initialName={studioTargetEntity?.name ?? 'Hero Character'}
              initialAppearance={
                studioTargetEntity?.renderable.character
                  ? normalizeCharacterAppearance(studioTargetEntity.renderable.character)
                  : DEFAULT_CHARACTER_APPEARANCE
              }
              targetEntityId={studioTargetEntity?.id ?? null}
              onApplyToEntity={onApplyCharacter}
              onApplyModelToEntity={(entityId, modelName, modelUrl, options) => {
                const engine = engineRef.current;
                if (!engine) return;
                const scale = options?.scale ?? 1.0;
                const w = Number((1.2 * scale).toFixed(2));
                const h = Number((2.0 * scale).toFixed(2));
                const d = Number((1.2 * scale).toFixed(2));
                engine.updateEntity(entityId, {
                  name: modelName,
                  transform: { width: w, height: h, depth: d },
                  renderable: {
                    type: 'model3d',
                    color: '#e2e8f0',
                    modelUrl,
                    celShading: options?.celShading ?? true,
                  },
                });
                engine.focusEntity(entityId);
                onCloseCharacterStudio();
              }}
              onSpawnCharacter={onSpawnCharacter}
              onSavePrefab={onSaveCharacterPrefab}
              onImportGlbModel={(modelName, dataUrl, options) => {
                const engine = engineRef.current;
                if (!engine) return;
                const role = options?.role ?? 'player';
                const scale = options?.scale ?? 1.0;
                const player = snapshot.entities.find(
                  (e) => e.tag === 'player' || Boolean(e.components?.playerControl)
                );
                const spawnX =
                  role === 'player'
                    ? player
                      ? player.transform.x + 2.0
                      : 0
                    : player
                      ? player.transform.x + 2.5
                      : 0;
                const spawnZ = player ? player.transform.z : 0;
                const w = Number((1.2 * scale).toFixed(2));
                const h = Number((2.0 * scale).toFixed(2));
                const d = Number((1.2 * scale).toFixed(2));
                const added = engine.addEntity({
                  name: modelName,
                  tag: role,
                  transform: { x: spawnX, y: h * 0.5, z: spawnZ, width: w, height: h, depth: d },
                  renderable: {
                    type: 'model3d',
                    color: '#e2e8f0',
                    modelUrl: dataUrl,
                    celShading: options?.celShading ?? true,
                  },
                  isStatic: role === 'prop',
                  gravityScale: role === 'prop' ? 0 : 1,
                  colliderShape: role === 'prop' ? 'box' : 'capsule',
                  components:
                    role === 'player'
                      ? { playerControl: createDefaultBehavior('playerControl') }
                      : undefined,
                });
                engine.focusEntity(added.id);
                onCloseCharacterStudio();
              }}
              onClose={onCloseCharacterStudio}
            />
          </Suspense>
        </ModalErrorBoundary>
      )}

      {showVfxStudio && (
        <ModalErrorBoundary title="VFX Studio" onClose={onCloseVfxStudio}>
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
                onCloseVfxStudio();
              }}
              onClose={onCloseVfxStudio}
            />
          </Suspense>
        </ModalErrorBoundary>
      )}

      {showObjectStudio && (
        <ModalErrorBoundary title="Object Studio" onClose={onCloseObjectStudio}>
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
                onCloseObjectStudio();
              }}
              onClose={onCloseObjectStudio}
            />
          </Suspense>
        </ModalErrorBoundary>
      )}

      {showBackgroundStudio && (
        <ModalErrorBoundary title="Background Studio" onClose={onCloseBackgroundStudio}>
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
              onLoadWorldPreset={onLoadWorldPreset}
              onClose={onCloseBackgroundStudio}
            />
          </Suspense>
        </ModalErrorBoundary>
      )}

      {showSampleGallery && (
        <ModalErrorBoundary title="ゲーム・サンプル一覧" onClose={onCloseSampleGallery}>
          <Suspense fallback={null}>
            <SampleGalleryModal
              activeTutorialId={activeTutorialId}
              onLoadTutorial={onLoadTutorial}
              onClose={onCloseSampleGallery}
            />
          </Suspense>
        </ModalErrorBoundary>
      )}

      {showMyProjectsModal && (
        <ModalErrorBoundary title="マイプロジェクト" onClose={onCloseMyProjectsModal}>
          <Suspense fallback={null}>
            <MyProjectsModal
              activeProjectId={activeProjectId}
              defaultProjectName={activeProjectName}
              onSaveProject={onSaveMyProject}
              onLoadProject={onLoadMyProject}
              onClose={onCloseMyProjectsModal}
            />
          </Suspense>
        </ModalErrorBoundary>
      )}

      {showAIStudio && (
        <ModalErrorBoundary title="Clarity AI Studio" onClose={onCloseAIStudio}>
          <Suspense fallback={null}>
            <AIStudioModal
              isMobile={isMobile}
              engineRef={engineRef}
              selectedEntityId={snapshot.selectedEntityId}
              selectedEntityIds={snapshot.selectedEntityIds}
              launchIntent={aiStudioIntent}
              aiBridgeState={aiBridgeState}
              mcpRequireConfirm={mcpRequireConfirm}
              onConnectAIBridge={(url, token, requireConfirm) => {
                onSetMcpRequireConfirm(requireConfirm);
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
                onSetMcpRequireConfirm(requireConfirm);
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
              onSpawnPresetCharacter={(name, appearance) => {
                const engine = engineRef.current;
                if (!engine) return;
                const isBeast = appearance.proportions === 'beast';
                const isAnimal = appearance.proportions === 'animal';
                const jitterX = Number(((Math.random() - 0.5) * 4).toFixed(2));
                const added = engine.addEntity({
                  name,
                  tag: isAnimal ? 'animal' : isBeast ? 'enemy' : 'npc',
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
                  components: { patrol: createDefaultBehavior('patrol') },
                });
                engine.focusEntity(added.id);
              }}
              onLoadWorldPreset={onLoadWorldPreset}
              onOpenScriptBlankDrill={onOpenScriptBlankDrill}
              onPlayNow={() => {
                onCloseAIStudio();
                engineRef.current?.play();
              }}
              onClose={onCloseAIStudio}
            />
          </Suspense>
        </ModalErrorBoundary>
      )}

      {showLearningHub && onCloseLearningHub && onStartLearningStage && onStartOneLineChallenge && onStartRemixMission && (
        <ModalErrorBoundary title="Learning Hub" onClose={onCloseLearningHub}>
          <Suspense fallback={null}>
            <LearningHubModal
              isMobile={isMobile}
              completedStages={completedStages}
              onStartStage={onStartLearningStage}
              onStartOneLineChallenge={onStartOneLineChallenge}
              onStartRemixMission={onStartRemixMission}
              onClose={onCloseLearningHub}
            />
          </Suspense>
        </ModalErrorBoundary>
      )}

      {modalScriptEntity && modalScriptComp && (
        <ModalErrorBoundary title="Script Editor" onClose={onCloseScriptModal}>
          <Suspense fallback={null}>
            <ScriptEditorModal
              key={`${modalScriptEntity.id}:${scriptModalOptions?.initialLine ?? ''}:${scriptModalOptions?.autoStartBlankDrill ? 'blank' : ''}:${scriptModalOptions?.initialOneLineChallengeId ?? ''}`}
              entityName={modalScriptEntity.name}
              entitySnapshot={modalScriptEntity}
              code={modalScriptComp.code ?? ''}
              enabled={modalScriptComp.enabled !== false}
              runtimeError={modalScriptComp.lastError}
              isPlaying={snapshot.mode === 'play'}
              initialLine={scriptModalOptions?.initialLine ?? null}
              autoStartBlankDrill={scriptModalOptions?.autoStartBlankDrill ?? false}
              initialOneLineChallengeId={scriptModalOptions?.initialOneLineChallengeId ?? null}
              missionBanner={scriptModalOptions?.missionBanner ?? null}
              onStopPlay={() => engineRef.current?.stopPlay()}
              scriptEntities={snapshot.entities
                .filter((e) => Boolean(e.components.script))
                .map((e) => ({ id: e.id, name: e.name }))}
              activeEntityId={modalScriptEntity.id}
              onSelectScriptEntity={(id) => {
                onSelectScriptEntity(id);
                engineRef.current?.selectEntity(id, false);
              }}
              onChangeCode={(nextCode) =>
                engineRef.current?.setEntityComponent(modalScriptEntity.id, 'script', {
                  ...modalScriptComp,
                  language: 'python',
                  code: nextCode,
                })
              }
              onToggleEnabled={(enabled) =>
                engineRef.current?.setEntityComponent(modalScriptEntity.id, 'script', {
                  ...modalScriptComp,
                  enabled,
                })
              }
              onOpenAIRepair={
                onOpenAIStudio
                  ? (info) => {
                      onCloseScriptModal();
                      onOpenAIStudio({
                        mode: info.entityId ? 'scoped_remix' : 'remix',
                        targetEntityId: info.entityId,
                        repairContext: info,
                      });
                    }
                  : undefined
              }
              onPlayAndClose={() => {
                engineRef.current?.play();
              }}
              onClose={onCloseScriptModal}
            />
          </Suspense>
        </ModalErrorBoundary>
      )}

      {pendingAIConfirm && (
        <div
          role="dialog"
          aria-modal="false"
          aria-label="MCP 変更の確認"
          style={{
            position: 'fixed',
            top: 56,
            right: 16,
            width: 'min(380px, calc(100vw - 32px))',
            zIndex: 1200,
            padding: 14,
            borderRadius: 10,
            background: 'rgba(15, 23, 42, 0.96)',
            border: '1px solid #38bdf8',
            boxShadow: '0 12px 32px rgba(0, 0, 0, 0.5)',
            color: '#e2e8f0',
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 13, fontWeight: 700, color: '#7dd3fc' }}>
              🤖 AI (MCP) 変更の確認
            </span>
            <span style={{ fontSize: 11, color: '#94a3b8' }}>
              {pendingAIConfirm.toolName}
              {pendingAIConfirm.queueLength > 1 ? ` (+${pendingAIConfirm.queueLength - 1})` : ''}
            </span>
          </div>
          <div style={{ fontSize: 12.5, lineHeight: 1.5, color: '#f1f5f9' }}>
            {pendingAIConfirm.summaryJa}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button
              type="button"
              onClick={() => onResolveAIConfirm(false)}
              style={{
                padding: '6px 12px',
                borderRadius: 6,
                border: '1px solid #475569',
                background: '#1e293b',
                color: '#cbd5e1',
                fontSize: 12,
                cursor: 'pointer',
              }}
            >
              キャンセル (Esc)
            </button>
            <button
              type="button"
              onClick={() => onResolveAIConfirm(true)}
              style={{
                padding: '6px 12px',
                borderRadius: 6,
                border: '1px solid #38bdf8',
                background: '#0284c7',
                color: '#f8fafc',
                fontSize: 12,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              実行する
            </button>
          </div>
        </div>
      )}
    </>
  );
};
