import React, { useEffect, useState } from 'react';
import {
  markStageCompleted,
  type CurriculumStageNumber,
  type EngineSnapshot,
  type GameEngine,
} from '../engine';
import type { UIExperienceMode } from '../components/editor/editorStyles';
import {
  FAST_SPIN_SCRIPT,
  createStarterBoxOptions,
  createStarterCoinOptions,
  createStarterEnemyOptions,
  createStarterGoalOptions,
  createStarterJumpPadOptions,
  createStarterPlayerOptions,
  createStarterScriptBoxOptions,
  createStarterTreeOptions,
  createStarterVfxEmitterOptions,
} from './baseplateScene';
import { Stage1Tutorial, type Stage1StepId } from './Stage1Tutorial';
import { Stage2Tutorial, type Stage2StepId } from './Stage2Tutorial';
import { Stage3Tutorial, type Stage3StepId } from './Stage3Tutorial';
import { Stage4Tutorial, type Stage4StepId } from './Stage4Tutorial';
import { Stage5Tutorial, type Stage5StepId } from './Stage5Tutorial';
import { Stage6Tutorial, type Stage6StepId } from './Stage6Tutorial';
import { Stage7Tutorial, type Stage7StepId } from './Stage7Tutorial';

export interface TutorialStagesHostProps {
  engineRef: React.MutableRefObject<GameEngine | null>;
  snapshot: EngineSnapshot;
  isMobile: boolean;
  playOnlyMode: boolean;
  stage1Step: Stage1StepId | null;
  requestedStage?: { stage: CurriculumStageNumber; token: number } | null;
  onStageCompleted?: (stage: CurriculumStageNumber) => void;
  onSetStage1Step: (step: Stage1StepId | null) => void;
  onMarkStage1Done: () => void;
  onChangeUIMode: (mode: UIExperienceMode) => void;
  onShowEditorPanel: (show: boolean) => void;
  onOpenVfxStudio: () => void;
  onOpenObjectStudio: () => void;
}

export const TutorialStagesHost: React.FC<TutorialStagesHostProps> = ({
  engineRef,
  snapshot,
  isMobile,
  playOnlyMode,
  stage1Step,
  requestedStage = null,
  onStageCompleted,
  onSetStage1Step,
  onMarkStage1Done,
  onChangeUIMode,
  onShowEditorPanel,
  onOpenVfxStudio,
  onOpenObjectStudio,
}) => {
  const [stage2Step, setStage2Step] = useState<Stage2StepId | null>(null);
  const [stage3Step, setStage3Step] = useState<Stage3StepId | null>(null);
  const [stage4Step, setStage4Step] = useState<Stage4StepId | null>(null);
  const [stage5Step, setStage5Step] = useState<Stage5StepId | null>(null);
  const [stage6Step, setStage6Step] = useState<Stage6StepId | null>(null);
  const [stage7Step, setStage7Step] = useState<Stage7StepId | null>(null);

  const recordStageDone = (stage: CurriculumStageNumber): void => {
    markStageCompleted(stage);
    onStageCompleted?.(stage);
  };

  useEffect(() => {
    if (!requestedStage) return;
    setStage2Step(null);
    setStage3Step(null);
    setStage4Step(null);
    setStage5Step(null);
    setStage6Step(null);
    setStage7Step(null);
    if (requestedStage.stage === 1) {
      onSetStage1Step('place_player');
    } else {
      onSetStage1Step(null);
      if (requestedStage.stage === 2) setStage2Step('place_box');
      else if (requestedStage.stage === 3) setStage3Step('switch_2d');
      else if (requestedStage.stage === 4) setStage4Step('try_sunset');
      else if (requestedStage.stage === 5) setStage5Step('place_enemy');
      else if (requestedStage.stage === 6) setStage6Step('place_script_obj');
      else if (requestedStage.stage === 7) setStage7Step('overview_mcp');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestedStage?.token]);

  if (playOnlyMode) return null;

  return (
    <>
      {stage1Step !== null && (
        <Stage1Tutorial
          step={stage1Step}
          snapshot={snapshot}
          isMobile={isMobile}
          onSelectDifficulty={(mode) => {
            onChangeUIMode(mode);
            if (mode === 'beginner') {
              onSetStage1Step('place_player');
            } else {
              // 標準 / エンジニアは空の広場ですぐ編集開始
              onShowEditorPanel(true);
              onMarkStage1Done();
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
            const pc =
              (player.components?.playerControl as
                | Record<string, unknown>
                | undefined) ?? {};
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
          onAdvance={(next) => onSetStage1Step(next)}
          onStartStage2={() => {
            if (snapshot.mode === 'play') {
              engineRef.current?.stopPlay();
            }
            recordStageDone(1);
            onMarkStage1Done();
            setStage2Step('place_box');
          }}
          onFinish={() => {
            recordStageDone(1);
            onMarkStage1Done();
          }}
          onSkip={onMarkStage1Done}
        />
      )}

      {stage2Step !== null && (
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
              (e) =>
                e.tag === 'prop' || e.tag === 'nature' || e.tag === 'jumppad'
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
              (e) =>
                e.tag === 'prop' || e.tag === 'nature' || e.tag === 'jumppad'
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
            recordStageDone(2);
            setStage2Step(null);
            setStage3Step('switch_2d');
          }}
          onFinish={() => {
            recordStageDone(2);
            setStage2Step(null);
          }}
          onSkip={() => setStage2Step(null)}
        />
      )}

      {stage3Step !== null && (
        <Stage3Tutorial
          step={stage3Step}
          snapshot={snapshot}
          isMobile={isMobile}
          onSetCameraMode={(mode) => {
            engineRef.current?.setCameraMode(mode);
          }}
          onFocusPlayer={() => {
            const player =
              snapshot.entities.find(
                (e) => e.tag === 'player' || Boolean(e.components?.playerControl)
              ) ?? snapshot.entities.find((e) => e.tag !== 'ground');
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
            recordStageDone(3);
            setStage3Step(null);
            setStage4Step('try_sunset');
          }}
          onFinish={() => {
            recordStageDone(3);
            setStage3Step(null);
          }}
          onSkip={() => setStage3Step(null)}
        />
      )}

      {stage4Step !== null && (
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
            recordStageDone(4);
            setStage4Step(null);
            setStage5Step('place_enemy');
          }}
          onFinish={() => {
            recordStageDone(4);
            setStage4Step(null);
          }}
          onSkip={() => setStage4Step(null)}
        />
      )}

      {stage5Step !== null && (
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
          onOpenVfxStudio={onOpenVfxStudio}
          onQuickFireExplosion={() => {
            const engine = engineRef.current;
            if (!engine) return;
            const player = snapshot.entities.find(
              (e) => e.tag === 'player' || Boolean(e.components?.playerControl)
            );
            const origin = player
              ? {
                  x: player.transform.x,
                  y: player.transform.y + 0.8,
                  z: player.transform.z,
                }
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
            recordStageDone(5);
            setStage5Step(null);
            setStage6Step('place_script_obj');
          }}
          onFinish={() => {
            recordStageDone(5);
            setStage5Step(null);
          }}
          onSkip={() => setStage5Step(null)}
        />
      )}

      {stage6Step !== null && (
        <Stage6Tutorial
          step={stage6Step}
          snapshot={snapshot}
          isMobile={isMobile}
          onPlaceScriptCube={() => {
            const added = engineRef.current?.addEntity(
              createStarterScriptBoxOptions()
            );
            if (added) {
              engineRef.current?.focusEntity(added.id);
            }
          }}
          onSelectScriptCube={() => {
            const engine = engineRef.current;
            if (!engine) return;
            const target = snapshot.entities.find((e) =>
              Boolean(e.components?.script)
            );
            if (target) {
              engine.selectEntities([target.id]);
              engine.focusEntity(target.id);
            }
            onShowEditorPanel(true);
          }}
          onQuickTweakScript={() => {
            const engine = engineRef.current;
            if (!engine) return;
            const target = snapshot.entities.find((e) =>
              Boolean(e.components?.script)
            );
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
            recordStageDone(6);
            setStage6Step(null);
            setStage7Step('overview_mcp');
          }}
          onFinish={() => {
            recordStageDone(6);
            setStage6Step(null);
          }}
          onSkip={() => setStage6Step(null)}
        />
      )}

      {stage7Step !== null && (
        <Stage7Tutorial
          step={stage7Step}
          snapshot={snapshot}
          isMobile={isMobile}
          onCopySceneJson={() => {
            const json = engineRef.current?.exportSceneJSON();
            if (
              json &&
              typeof navigator !== 'undefined' &&
              navigator.clipboard
            ) {
              void navigator.clipboard.writeText(json).catch(() => {});
            }
          }}
          onSpawnAiDemoObject={() => {
            const engine = engineRef.current;
            if (!engine) return;
            const added = engine.addEntity({
              name: 'AI Demo Beacon',
              tag: 'ai_demo',
              transform: {
                x: -3,
                y: 1.5,
                z: 3,
                width: 1.1,
                height: 2.2,
                depth: 1.1,
              },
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
            recordStageDone(7);
            setStage7Step(null);
            onOpenObjectStudio();
          }}
          onFinish={() => {
            recordStageDone(7);
            setStage7Step(null);
          }}
          onSkip={() => setStage7Step(null)}
        />
      )}
    </>
  );
};
