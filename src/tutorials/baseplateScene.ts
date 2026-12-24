import {
  DEFAULT_CHARACTER_APPEARANCE,
  createEntity,
  serializeEntity,
  type CreateEntityOptions,
  type SceneJSON,
} from '../engine';

/**
 * 新チュートリアル Stage 1 用の「だだっ広いシンプルな広場（Baseplate）」シーン。
 * 初期ノイズを極力減らし、プレイヤーが自分の手で 1 つずつ配置して変化を実感できるようにする。
 */
export function createBaseplateSceneJSON(): SceneJSON {
  const ground = createEntity({
    name: 'Baseplate Ground',
    tag: 'ground',
    transform: { x: 0, y: -0.5, z: 0, width: 48, height: 1, depth: 48 },
    renderable: {
      type: 'box3d',
      color: '#4d7c4f',
      metalness: 0.04,
      roughness: 0.88,
    },
    isStatic: true,
    isTrigger: false,
  });

  return {
    version: 2,
    entities: [serializeEntity(ground)],
    environment: {
      skyPreset: 'day',
      backgroundColor: '#7dd3fc',
      ambientIntensity: 0.7,
      fogEnabled: true,
      fogColor: '#cfe8f7',
      fogNear: 28,
      fogFar: 95,
      bgmPreset: 'none',
    },
    uiWidgets: [],
    variables: {},
  };
}

export function createStarterPlayerOptions(): CreateEntityOptions {
  return {
    name: 'Player',
    tag: 'player',
    transform: { x: 0, y: 1.0, z: 0, width: 1, height: 1.8, depth: 1 },
    renderable: {
      type: 'character3d',
      color: '#38bdf8',
      character: {
        ...DEFAULT_CHARACTER_APPEARANCE,
      },
    },
    isStatic: false,
    isTrigger: false,
    components: {
      playerControl: {
        mode: 'tps',
        moveSpeed: 7,
        jumpForce: 10.5,
      },
    },
  };
}

export function createStarterCoinOptions(): CreateEntityOptions {
  return {
    name: 'Coin',
    tag: 'coin',
    transform: { x: 4, y: 1.0, z: 0, width: 0.9, height: 0.25, depth: 0.9 },
    renderable: {
      type: 'cylinder3d',
      color: '#facc15',
      emissive: '#f59e0b',
      emissiveIntensity: 0.35,
    },
    isStatic: true,
    isTrigger: true,
    components: {
      collectible: {
        score: 10,
      },
      animator: {
        preset: 'spin_float',
        speed: 1.2,
        amplitude: 0.25,
      },
    },
  };
}

export function createStarterGoalOptions(): CreateEntityOptions {
  return {
    name: 'Goal',
    tag: 'goal',
    transform: { x: 8, y: 1.2, z: 0, width: 1.4, height: 2.2, depth: 1.4 },
    renderable: {
      type: 'box3d',
      color: '#10b981',
      emissive: '#34d399',
      emissiveIntensity: 0.55,
    },
    isStatic: true,
    isTrigger: true,
    components: {
      goal: {
        message: 'Stage 1 クリア！ 🎉',
      },
    },
  };
}
