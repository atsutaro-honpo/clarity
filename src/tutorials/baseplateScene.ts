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
        mode: '3d',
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

export function createStarterBoxOptions(x = 2, z = -2): CreateEntityOptions {
  return {
    name: 'Box Block',
    tag: 'prop',
    transform: { x, y: 0.75, z, width: 1.5, height: 1.5, depth: 1.5 },
    renderable: {
      type: 'box3d',
      color: '#f97316',
      roughness: 0.72,
      metalness: 0.08,
    },
    isStatic: true,
    isTrigger: false,
  };
}

export function createStarterJumpPadOptions(x = 6, z = 2): CreateEntityOptions {
  return {
    name: 'Jump Pad',
    tag: 'jumppad',
    transform: { x, y: 0.2, z, width: 2.0, height: 0.4, depth: 2.0 },
    renderable: {
      type: 'cylinder3d',
      color: '#38bdf8',
      emissive: '#0284c7',
      emissiveIntensity: 0.45,
    },
    isStatic: true,
    isTrigger: true,
    components: {
      bouncePad: {
        force: 15,
      },
    },
  };
}

export function createStarterTreeOptions(x = -4, z = -4): CreateEntityOptions {
  return {
    name: 'Park Tree',
    tag: 'nature',
    transform: { x, y: 1.5, z, width: 1.6, height: 3.0, depth: 1.6 },
    renderable: {
      type: 'cone3d',
      color: '#16a34a',
      roughness: 0.9,
      metalness: 0.0,
    },
    isStatic: true,
    isTrigger: false,
  };
}

export function createStarterEnemyOptions(x = 5, z = -3): CreateEntityOptions {
  return {
    name: 'Patrol Enemy',
    tag: 'enemy',
    transform: { x, y: 0.75, z, width: 1.2, height: 1.2, depth: 1.2 },
    renderable: {
      type: 'box3d',
      color: '#ef4444',
      emissive: '#991b1b',
      emissiveIntensity: 0.3,
    },
    isStatic: false,
    isTrigger: false,
    components: {
      patrol: {
        axis: 'x',
        range: 3.5,
        speed: 3.2,
      },
      hazard: {
        stompToDefeat: true,
        stompBounce: 12,
        score: 50,
      },
    },
  };
}

export function createStarterVfxEmitterOptions(x = 0, z = -4): CreateEntityOptions {
  return {
    name: 'Magic Torch VFX',
    tag: 'vfx',
    transform: { x, y: 1.0, z, width: 0.7, height: 0.7, depth: 0.7 },
    renderable: {
      type: 'sphere3d',
      color: '#f97316',
      emissive: '#fb923c',
      emissiveIntensity: 0.85,
    },
    isStatic: true,
    isTrigger: true,
    components: {
      particleEmitter: {
        color: '#fb923c',
        rate: 12,
        speed: 4.5,
        size: 0.25,
        life: 0.7,
        spreadZ: 3.5,
        active: true,
      },
    },
  };
}

export const STARTER_SPIN_SCRIPT = `import math

def on_start(self, ctx, state):
    state.t = 0.0
    state.speed = 1.6

def on_update(self, ctx, dt, collisions, state):
    state.t += dt
    self.transform.rotationY += dt * state.speed
    self.transform.y = 2.0 + math.sin(state.t * 2.5) * 0.45
`;

export const FAST_SPIN_SCRIPT = `import math

def on_start(self, ctx, state):
    state.t = 0.0
    state.speed = 5.0

def on_update(self, ctx, dt, collisions, state):
    state.t += dt
    self.transform.rotationY += dt * state.speed
    self.transform.rotationX += dt * 1.4
    self.transform.y = 2.2 + math.sin(state.t * 4.5) * 0.7
`;

export function createStarterScriptBoxOptions(x = 0, z = 4): CreateEntityOptions {
  return {
    name: 'Script Cube',
    tag: 'script',
    transform: { x, y: 2.0, z, width: 1.3, height: 1.3, depth: 1.3 },
    renderable: {
      type: 'box3d',
      color: '#22d3ee',
      emissive: '#0891b2',
      emissiveIntensity: 0.45,
    },
    isStatic: true,
    isTrigger: true,
    components: {
      script: {
        enabled: true,
        language: 'python',
        code: STARTER_SPIN_SCRIPT,
      },
    },
  };
}
