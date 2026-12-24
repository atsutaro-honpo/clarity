import {
  DEFAULT_ENVIRONMENT,
  type CharacterAppearance,
  type Entity,
  type SceneJSON,
  createEntity,
  createUIWidget,
  serializeEntity,
} from '../../engine';
import { BR_MATCH_CONTROLLER_SCRIPT, createBrFpsPlayer, SHOOTING_RANGE_RIFLE_SCRIPT } from './BrShared';

export function createMiniBattleRoyaleScene(): SceneJSON {
  const worldEntities: Entity[] = [];
  let partIdx = 0;

  const part = (
    name: string,
    tag: string,
    x: number,
    y: number,
    z: number,
    width: number,
    height: number,
    depth: number,
    color: string,
    opts?: {
      type?: Entity['renderable']['type'];
      rotationX?: number;
      rotationY?: number;
      rotationZ?: number;
      isTrigger?: boolean;
      emissive?: string;
      emissiveIntensity?: number;
      metalness?: number;
      roughness?: number;
      opacity?: number;
      castShadow?: boolean;
      receiveShadow?: boolean;
      health?: {
        maxHp: number;
        onZeroEvent: string;
        team?: 'neutral' | 'enemy';
        damageParticle?: string;
      };
      id?: string;
    }
  ): Entity => {
    const ent = createEntity({
      id: opts?.id ?? `br_p_${partIdx++}`,
      name,
      tag,
      transform: {
        x,
        y,
        z,
        width,
        height,
        depth,
        rotationX: opts?.rotationX ?? 0,
        rotationY: opts?.rotationY ?? 0,
        rotationZ: opts?.rotationZ ?? 0,
      },
      renderable: {
        type: opts?.type ?? 'box3d',
        color,
        emissive: opts?.emissive,
        emissiveIntensity: opts?.emissiveIntensity,
        metalness: opts?.metalness ?? 0.08,
        roughness: opts?.roughness ?? 0.78,
        opacity: opts?.opacity,
        castShadow: opts?.castShadow ?? !opts?.isTrigger,
        receiveShadow: opts?.receiveShadow ?? !opts?.isTrigger,
      },
      isStatic: true,
      isTrigger: opts?.isTrigger ?? false,
      components: opts?.health
        ? {
            health: {
              maxHp: opts.health.maxHp,
              hp: opts.health.maxHp,
              team: opts.health.team ?? 'neutral',
              invincibleTime: 0,
              destroyOnZero: true,
              onZeroEvent: opts.health.onZeroEvent,
              damageParticle: opts.health.damageParticle ?? '#fde047',
              showWorldHpBar: true,
            },
          }
        : undefined,
    });
    worldEntities.push(ent);
    return ent;
  };

  // ==================== 1. VIBRANT STYLIZED ISLAND, BEACH & OCEAN ====================
  part('Turquoise Ocean', 'water', 0, -1.35, -4, 240, 0.7, 240, '#06b6d4', {
    isTrigger: true,
    opacity: 0.9,
    roughness: 0.14,
    metalness: 0.12,
    castShadow: false,
    receiveShadow: true,
    id: 'br_ocean',
  });
  part('Golden Beach Border', 'terrain', 0, -0.88, -4, 114, 0.75, 114, '#f3d98b', {
    id: 'br_beach',
    roughness: 0.92,
    castShadow: false,
  });
  // Main vibrant Fortnite emerald-lime island ground
  part('Island Meadow', 'ground', 0, -0.5, -4, 96, 1.0, 96, '#4ea832', {
    id: 'br_ground',
    roughness: 0.88,
    castShadow: false,
  });
  // Bright grassy corner hillocks (stylized Fortnite terrain silhouette)
  part('North Hill', 'terrain', -28, 1.1, -30, 28, 3.2, 24, '#65c443', { roughness: 0.9 });
  part('East Hill', 'terrain', 32, 0.9, -28, 24, 2.8, 26, '#5ebb3b', { roughness: 0.9 });
  part('South West Knoll', 'terrain', -34, 0.65, 22, 22, 2.3, 20, '#65c443', { roughness: 0.9 });
  part('South East Knoll', 'terrain', 32, 0.6, 24, 20, 2.2, 18, '#5ebb3b', { roughness: 0.9 });

  // Cobblestone Town Plaza & Dirt Roads connecting all 3 POIs
  part('Clocktower Plaza', 'decor', 0, 0.02, -16, 18, 0.08, 16, '#cbd5e1', {
    isTrigger: true,
    roughness: 0.88,
  });
  part('Central Plaza Trim', 'decor', 0, 0.04, -16, 12, 0.06, 10, '#94a3b8', {
    isTrigger: true,
    roughness: 0.88,
  });
  part('Main South Road', 'decor', 0, 0.015, 6, 6.2, 0.06, 30, '#c29b61', {
    isTrigger: true,
    roughness: 0.96,
  });
  part('West House Road', 'decor', -11, 0.015, -2, 18, 0.06, 4.8, '#c29b61', {
    isTrigger: true,
    roughness: 0.96,
  });
  part('East Retail Road', 'decor', 11, 0.015, -4, 18, 0.06, 4.8, '#c29b61', {
    isTrigger: true,
    roughness: 0.96,
  });

  // ==================== 2. FLOATING BATTLE BUS OVERHEAD (y=29..41, z=-20) ====================
  const bx = -4;
  const by = 29.5;
  const bz = -20;
  // Royal-blue armored bus chassis
  part('Battle Bus Body', 'decor', bx, by, bz, 11.5, 3.6, 4.4, '#1d4ed8', {
    isTrigger: true,
    metalness: 0.35,
    roughness: 0.38,
    id: 'br_battle_bus',
  });
  part('Battle Bus Nose', 'decor', bx + 6.4, by - 0.55, bz, 2.0, 2.3, 3.8, '#1e40af', {
    isTrigger: true,
    metalness: 0.38,
    roughness: 0.35,
  });
  // Iconic yellow trim stripe
  part('Battle Bus Stripe', 'decor', bx + 0.1, by - 0.3, bz, 11.9, 0.52, 4.55, '#facc15', {
    isTrigger: true,
    roughness: 0.4,
  });
  // Tinted side windows & front windshield
  part('Bus Side Windows', 'decor', bx - 0.2, by + 0.78, bz, 9.6, 1.18, 4.56, '#0f172a', {
    isTrigger: true,
    metalness: 0.6,
    roughness: 0.15,
  });
  part('Bus Windshield', 'decor', bx + 5.78, by + 0.72, bz, 0.32, 1.25, 3.6, '#38bdf8', {
    isTrigger: true,
    emissive: '#0284c7',
    emissiveIntensity: 0.45,
    roughness: 0.1,
  });
  // Glowing headlights
  for (const side of [-1.2, 1.2]) {
    part('Bus Headlight', 'decor', bx + 7.45, by - 0.85, bz + side, 0.35, 0.55, 0.65, '#fef08a', {
      isTrigger: true,
      emissive: '#facc15',
      emissiveIntensity: 2.0,
    });
  }
  // Wheels underneath bus
  for (const wx of [-3.6, 3.8]) {
    for (const wz of [-2.2, 2.2]) {
      part('Bus Wheel', 'decor', bx + wx, by - 1.9, bz + wz, 1.5, 1.5, 0.7, '#111827', {
        type: 'cylinder3d',
        rotationX: Math.PI / 2,
        isTrigger: true,
        roughness: 0.8,
      });
    }
  }
  // Twin rear jet thrusters + glowing cyan exhaust flames
  for (const side of [-1.15, 1.15]) {
    part('Bus Thruster', 'decor', bx - 6.3, by - 0.35, bz + side, 1.4, 1.15, 1.15, '#334155', {
      type: 'cylinder3d',
      rotationZ: Math.PI / 2,
      isTrigger: true,
      metalness: 0.65,
      roughness: 0.3,
    });
    part('Bus Flame', 'decor', bx - 8.2, by - 0.35, bz + side, 1.05, 3.2, 1.05, '#38bdf8', {
      type: 'cone3d',
      rotationZ: Math.PI / 2,
      isTrigger: true,
      emissive: '#0ea5e9',
      emissiveIntensity: 2.4,
    });
  }
  // Steel roof struts + glowing cyan burner core
  for (const sx of [-1.3, 1.3]) {
    for (const sz of [-1.0, 1.0]) {
      part('Balloon Strut', 'decor', bx + sx, by + 3.4, bz + sz, 0.22, 3.4, 0.22, '#64748b', {
        isTrigger: true,
        metalness: 0.7,
      });
    }
  }
  part('Burner Core', 'decor', bx, by + 3.5, bz, 1.3, 1.4, 1.3, '#22d3ee', {
    type: 'sphere3d',
    isTrigger: true,
    emissive: '#06b6d4',
    emissiveIntensity: 2.5,
  });
  // Huge striped blue-and-gold Hot-Air Balloon
  part('Battle Balloon', 'decor', bx, by + 8.9, bz, 9.6, 10.6, 9.6, '#1d4ed8', {
    type: 'sphere3d',
    isTrigger: true,
    roughness: 0.45,
    id: 'br_battle_balloon',
  });
  part('Balloon Gold Band', 'decor', bx, by + 8.9, bz, 9.9, 1.5, 9.9, '#facc15', {
    type: 'cylinder3d',
    isTrigger: true,
    emissive: '#ca8a04',
    emissiveIntensity: 0.35,
  });
  part('Balloon Crown Ring', 'decor', bx, by + 11.9, bz, 7.6, 1.0, 7.6, '#f8fafc', {
    type: 'cylinder3d',
    isTrigger: true,
    roughness: 0.5,
  });
  // White clouds drifting around sky
  const brClouds: ReadonlyArray<readonly [number, number, number, number, number]> = [
    [-32, 31, -36, 18, 10],
    [28, 33, -32, 20, 11],
    [-26, 30, 8, 14, 9],
    [34, 32, 12, 16, 10],
  ];
  brClouds.forEach(([cx, cy, cz, cw, cd]) => {
    part('Sky Cloud', 'decor', cx, cy, cz, cw, 2.6, cd, '#ffffff', {
      type: 'box3d',
      isTrigger: true,
      opacity: 0.88,
      roughness: 1.0,
      castShadow: false,
    });
  });

  // ==================== 3. CENTRAL POI: TILTED-STYLE CLOCKTOWER (x=0, z=-16) ====================
  const tx = 0;
  const tz = -16;
  part('Clocktower Base', 'wall', tx, 5.5, tz, 6.8, 11, 6.8, '#b45309', { roughness: 0.85 });
  part('Clocktower Trim Low', 'wall', tx, 1.0, tz, 7.3, 2.0, 7.3, '#e2e8f0', { roughness: 0.78 });
  part('Clocktower Trim Mid', 'wall', tx, 11.2, tz, 7.4, 0.8, 7.4, '#e2e8f0', { roughness: 0.78 });
  part('Clocktower Belfry', 'wall', tx, 14.0, tz, 6.2, 5.0, 6.2, '#d97706', { roughness: 0.82 });
  part('Clocktower Spire Base', 'wall', tx, 16.9, tz, 7.2, 0.8, 7.2, '#e2e8f0', { roughness: 0.78 });
  part('Clocktower Spire', 'decor', tx, 20.5, tz, 6.8, 6.6, 6.8, '#334155', {
    type: 'cone3d',
    isTrigger: true,
    roughness: 0.65,
  });
  // Glowing golden-cream clock faces on all 4 sides
  const clockOffsets: ReadonlyArray<readonly [number, number, number, number, number]> = [
    [0, 14.1, 3.16, 2.6, 0.25],
    [0, 14.1, -3.16, 2.6, 0.25],
    [3.16, 14.1, 0, 0.25, 2.6],
    [-3.16, 14.1, 0, 0.25, 2.6],
  ];
  clockOffsets.forEach(([ox, oy, oz, w, d]) => {
    part('Clock Face', 'decor', tx + ox, oy, tz + oz, w, 2.6, d, '#fef3c7', {
      isTrigger: true,
      emissive: '#f59e0b',
      emissiveIntensity: 0.85,
    });
  });
  // Doorway frame + wooden battle ramp beside tower
  part('Clocktower Doorway', 'decor', tx, 1.4, tz + 3.45, 2.4, 2.8, 0.3, '#1e293b', { isTrigger: true });
  part('Tower Wood Ramp', 'wall', tx - 5.6, 1.7, tz + 1.2, 3.8, 0.45, 5.8, '#b45309', {
    rotationX: 0.56,
    health: { maxHp: 90, onZeroEvent: 'dropWood:25', damageParticle: '#d97706' },
  });

  // ==================== 4. WEST POI: PLEASANT PARK BLUE HOUSE (x=-20, z=-2) ====================
  const hx = -20;
  const hz = -2;
  part('Pleasant House Floor', 'wall', hx, 0.2, hz, 10.6, 0.4, 8.6, '#e2e8f0', { roughness: 0.85 });
  part('Pleasant House Body', 'wall', hx, 3.2, hz, 9.6, 5.6, 7.6, '#3b82f6', { roughness: 0.72 });
  // Pitched red-brown gable roof (left & right slopes)
  part('House Roof Left', 'wall', hx - 2.9, 6.9, hz, 6.2, 0.65, 8.8, '#9a3412', {
    rotationZ: 0.52,
    roughness: 0.8,
  });
  part('House Roof Right', 'wall', hx + 2.9, 6.9, hz, 6.2, 0.65, 8.8, '#9a3412', {
    rotationZ: -0.52,
    roughness: 0.8,
  });
  part('House Gable Peak', 'wall', hx, 7.0, hz, 3.2, 2.2, 7.4, '#3b82f6', { roughness: 0.72 });
  // White trim windows & front door
  part('House Front Door', 'decor', hx + 0.5, 1.6, hz + 3.86, 1.8, 2.8, 0.22, '#78350f', { isTrigger: true });
  for (const wx of [-2.8, 3.1]) {
    part('House Window Frame', 'decor', hx + wx, 2.6, hz + 3.84, 2.1, 1.9, 0.18, '#f8fafc', { isTrigger: true });
    part('House Window Glass', 'decor', hx + wx, 2.6, hz + 3.9, 1.6, 1.4, 0.15, '#7dd3fc', {
      isTrigger: true,
      emissive: '#38bdf8',
      emissiveIntensity: 0.25,
      roughness: 0.12,
    });
  }
  for (const wx of [-2.5, 2.5]) {
    part('House Upper Window', 'decor', hx + wx, 4.9, hz + 3.86, 1.7, 1.2, 0.18, '#bae6fd', { isTrigger: true });
  }
  // Porch awning & pillars + white picket fence
  part('House Porch Awning', 'decor', hx + 0.5, 3.2, hz + 5.1, 5.2, 0.35, 2.4, '#f8fafc', { isTrigger: true });
  for (const px of [-1.8, 2.8]) {
    part('Porch Pillar', 'wall', hx + px, 1.6, hz + 5.9, 0.35, 3.0, 0.35, '#f8fafc');
  }
  part('Yard Fence North', 'wall', hx, 0.75, hz - 7.0, 14.0, 1.1, 0.3, '#f8fafc', {
    health: { maxHp: 45, onZeroEvent: 'dropWood:15', damageParticle: '#f8fafc' },
  });
  part('Yard Fence West', 'wall', hx - 7.0, 0.75, hz, 0.3, 1.1, 14.0, '#f8fafc', {
    health: { maxHp: 45, onZeroEvent: 'dropWood:15', damageParticle: '#f8fafc' },
  });
  part('Yard Fence South L', 'wall', hx - 4.2, 0.75, hz + 7.0, 5.6, 1.1, 0.3, '#f8fafc', {
    health: { maxHp: 45, onZeroEvent: 'dropWood:15', damageParticle: '#f8fafc' },
  });

  // ==================== 5. EAST POI: RETAIL SHOP, GAS STATION & SNIPER WATCHTOWER ====================
  const rx = 20;
  const rz = -4;
  part('Retail Shop Body', 'wall', rx, 2.8, rz, 10.0, 5.2, 7.6, '#eab308', { roughness: 0.72 });
  part('Retail Roof Trim', 'wall', rx, 5.6, rz, 10.6, 0.55, 8.2, '#f8fafc', { roughness: 0.65 });
  // Red & white striped awning
  for (let i = 0; i < 5; i++) {
    part('Shop Awning Stripe', 'decor', rx - 4 + i * 2, 3.1, rz + 4.6, 2.0, 0.35, 2.2, i % 2 === 0 ? '#ef4444' : '#f8fafc', {
      rotationX: 0.28,
      isTrigger: true,
    });
  }
  // Glowing cyan neon roof sign
  part('Retail Neon Sign', 'decor', rx, 6.8, rz + 3.8, 6.6, 1.5, 0.45, '#22d3ee', {
    isTrigger: true,
    emissive: '#06b6d4',
    emissiveIntensity: 1.5,
  });
  // Gas station pumps
  for (const gx of [rx - 3.0, rx + 3.0]) {
    part('Gas Pump', 'prop', gx, 1.1, rz + 7.8, 0.9, 2.2, 0.9, '#ef4444', {
      metalness: 0.4,
      health: { maxHp: 60, onZeroEvent: 'dropMetal:25,score+100', damageParticle: '#f87171' },
    });
  }
  // Sniper watchtower + pre-built Fortnite wooden 1×1 fort & ramp
  const sx = 18;
  const sz = 12;
  part('Watchtower Base', 'wall', sx, 2.5, sz, 4.2, 5.0, 4.2, '#a16207', {
    health: { maxHp: 120, onZeroEvent: 'dropWood:40', damageParticle: '#d97706' },
  });
  part('Watchtower Platform', 'wall', sx, 5.2, sz, 5.4, 0.5, 5.4, '#b45309');
  part('Watchtower Parapet N', 'wall', sx, 6.1, sz - 2.4, 5.4, 1.3, 0.45, '#a16207');
  part('Watchtower Parapet W', 'wall', sx - 2.4, 6.1, sz, 0.45, 1.3, 5.4, '#a16207');
  part('Prebuilt Wood Ramp', 'wall', sx - 4.8, 2.4, sz, 4.6, 0.45, 3.6, '#b45309', {
    rotationZ: 0.62,
    health: { maxHp: 90, onZeroEvent: 'dropWood:25', damageParticle: '#d97706' },
  });
  // Pre-built starter battle cover walls near center
  part('Starter Cover Wall W', 'wall', -5.5, 1.5, 11.5, 4.0, 3.0, 0.45, '#b45309', {
    health: { maxHp: 80, onZeroEvent: 'dropWood:25', damageParticle: '#d97706' },
  });
  part('Starter Cover Ramp E', 'wall', 5.8, 1.2, 11.5, 3.8, 0.45, 4.4, '#b45309', {
    rotationX: 0.55,
    health: { maxHp: 80, onZeroEvent: 'dropWood:25', damageParticle: '#d97706' },
  });

  // ==================== 6. SIGNATURE FORTNITE LOOT: LLAMA, CHESTS, SUPPLY DROP, SLURP ====================
  // Iconic Purple-Cyan Loot Llama (right ahead of player spawn at x=0, z=6!)
  const lx = 0;
  const lz = 6;
  part('Loot Llama Body', 'prop', lx, 1.55, lz, 1.35, 1.15, 1.85, '#9333ea', {
    id: 'br_loot_llama',
    health: { maxHp: 60, onZeroEvent: 'dropWood:50,dropStone:50,dropMetal:50,score+300', damageParticle: '#e879f9' },
  });
  part('Llama Saddle', 'decor', lx, 1.62, lz - 0.05, 1.48, 0.72, 0.92, '#22d3ee', {
    isTrigger: true,
    emissive: '#06b6d4',
    emissiveIntensity: 0.35,
  });
  part('Llama Neck', 'decor', lx, 2.55, lz + 0.65, 0.65, 1.25, 0.65, '#c026d3', { isTrigger: true });
  part('Llama Head', 'decor', lx, 3.15, lz + 0.95, 0.72, 0.62, 1.05, '#a855f7', { isTrigger: true });
  for (const earX of [-0.22, 0.22]) {
    part('Llama Ear', 'decor', lx + earX, 3.65, lz + 0.72, 0.16, 0.52, 0.22, '#f0abfc', { isTrigger: true });
  }
  for (const legX of [-0.42, 0.42]) {
    for (const legZ of [-0.58, 0.58]) {
      part('Llama Leg', 'decor', lx + legX, 0.55, lz + legZ, 0.34, 1.1, 0.34, '#38bdf8', { isTrigger: true });
    }
  }

  // 3 Glowing Golden Treasure Chests (Pleasant porch, Clocktower plaza, Retail watchtower)
  const chestSpots: ReadonlyArray<readonly [string, number, number, number]> = [
    ['Pleasant Chest', hx + 0.5, 0.85, hz + 5.2],
    ['Clocktower Chest', tx + 4.8, 0.6, tz + 4.2],
    ['Retail Tower Chest', sx, 5.9, sz],
  ];
  chestSpots.forEach(([label, cx, cy, cz]) => {
    part(label, 'prop', cx, cy, cz, 1.35, 1.0, 0.95, '#facc15', {
      emissive: '#f59e0b',
      emissiveIntensity: 1.25,
      metalness: 0.55,
      roughness: 0.25,
      health: { maxHp: 40, onZeroEvent: 'dropWood:40,dropStone:30,dropMetal:20,score+200', damageParticle: '#fde047' },
    });
  });

  // Blue Supply Drop Crate + Golden Balloon
  const dx = 11;
  const dz = 6;
  part('Supply Drop Crate', 'prop', dx, 1.0, dz, 2.0, 2.0, 2.0, '#0284c7', {
    id: 'br_supply_drop',
    emissive: '#0ea5e9',
    emissiveIntensity: 0.45,
    metalness: 0.45,
    health: { maxHp: 75, onZeroEvent: 'dropMetal:50,score+250', damageParticle: '#38bdf8' },
  });
  part('Supply Crate Straps', 'decor', dx, 1.0, dz, 2.12, 0.35, 2.12, '#facc15', { isTrigger: true });
  part('Supply Drop Cord', 'decor', dx, 3.8, dz, 0.14, 3.6, 0.14, '#e2e8f0', { isTrigger: true });
  part('Supply Drop Balloon', 'decor', dx, 6.8, dz, 3.6, 3.8, 3.6, '#facc15', {
    type: 'sphere3d',
    isTrigger: true,
    emissive: '#eab308',
    emissiveIntensity: 0.65,
  });

  // Glowing Cyan Slurp Barrel Cluster near Retail Shop
  const slurpSpots: ReadonlyArray<readonly [number, number]> = [
    [rx - 6.8, rz + 3.2],
    [rx - 6.2, rz + 4.4],
    [rx - 7.4, rz + 4.2],
  ];
  slurpSpots.forEach(([sx0, sz0]) => {
    part('Slurp Barrel', 'prop', sx0, 0.75, sz0, 0.95, 1.5, 0.95, '#06b6d4', {
      type: 'cylinder3d',
      emissive: '#22d3ee',
      emissiveIntensity: 1.0,
      metalness: 0.35,
      health: { maxHp: 35, onZeroEvent: 'dropMetal:20,score+100', damageParticle: '#67e8f9' },
    });
  });

  // ==================== 7. HARVESTABLE TREES, BOULDERS, CONTAINERS & BUGGY ====================
  const treeSpots: ReadonlyArray<readonly [number, number, 'pine' | 'broad']> = [
    [-11, 14, 'pine'],
    [-16, 12, 'broad'],
    [-26, 11, 'pine'],
    [-12, -16, 'pine'],
    [-28, -16, 'broad'],
    [9, -22, 'pine'],
    [28, -18, 'pine'],
    [32, 6, 'broad'],
    [26, 18, 'pine'],
    [-4, -32, 'broad'],
  ];
  treeSpots.forEach(([x, z, kind], i) => {
    part(`Harvest Tree ${i + 1}`, 'prop', x, 2.0, z, 1.05, 4.0, 1.05, '#78350f', {
      type: 'cylinder3d',
      health: { maxHp: 50, onZeroEvent: 'dropWood:30', damageParticle: '#a16207' },
    });
    if (kind === 'pine') {
      part('Pine Foliage Low', 'decor', x, 4.2, z, 4.4, 3.2, 4.4, '#15803d', { type: 'cone3d', isTrigger: true });
      part('Pine Foliage High', 'decor', x, 6.2, z, 3.2, 3.0, 3.2, '#22c55e', { type: 'cone3d', isTrigger: true });
    } else {
      part('Broadleaf Canopy', 'decor', x, 4.8, z, 4.2, 3.6, 4.2, '#22c55e', { type: 'sphere3d', isTrigger: true });
      part('Canopy Highlight', 'decor', x + 0.9, 5.5, z - 0.6, 2.8, 2.4, 2.8, '#4ade80', { type: 'sphere3d', isTrigger: true });
    }
  });

  // Stone Boulders (harvestable for Stone)
  const rockSpots: ReadonlyArray<readonly [number, number, number]> = [
    [6.8, -6.2, 2.2],
    [-9.5, -6.5, 2.5],
    [-21, -18, 2.8],
    [13, -18, 2.4],
  ];
  rockSpots.forEach(([x, z, size], i) => {
    part(`Stone Boulder ${i + 1}`, 'prop', x, size * 0.42, z, size, size * 0.85, size * 0.92, '#64748b', {
      type: 'sphere3d',
      roughness: 0.92,
      health: { maxHp: 75, onZeroEvent: 'dropStone:30', damageParticle: '#cbd5e1' },
    });
  });

  // Colorful corrugated shipping containers (harvestable for Metal)
  const containers: ReadonlyArray<readonly [string, number, number, string, number]> = [
    ['Red Container', rx + 8.5, rz - 10, '#dc2626', 0],
    ['Blue Container', rx - 7.5, rz - 11.5, '#0284c7', 0.25],
    ['Orange Container', -11, 2.5, '#ea580c', Math.PI / 2],
  ];
  containers.forEach(([label, x, z, color, ry]) => {
    part(label, 'prop', x, 1.5, z, 5.2, 3.0, 2.4, color, {
      rotationY: ry,
      metalness: 0.55,
      roughness: 0.4,
      health: { maxHp: 100, onZeroEvent: 'dropMetal:30', damageParticle: '#94a3b8' },
    });
  });

  // Stylized Off-Road Buggy parked on main plaza road
  const cx = -3.8;
  const cz = -6.2;
  part('Offroad Buggy', 'prop', cx, 0.9, cz, 2.4, 1.4, 4.2, '#f97316', {
    metalness: 0.5,
    roughness: 0.35,
    health: { maxHp: 90, onZeroEvent: 'dropMetal:30', damageParticle: '#fb923c' },
  });
  part('Buggy Cab', 'decor', cx, 1.8, cz - 0.3, 2.1, 0.95, 2.2, '#0f172a', {
    isTrigger: true,
    metalness: 0.65,
    roughness: 0.2,
  });

  // ==================== 8. EXACTLY 3 STYLIZED 8-HEAD FORTNITE BOTS (tag: 'enemy') ====================
  const botConfigs: ReadonlyArray<{
    id: string;
    name: string;
    x: number;
    z: number;
    preset: 'beginner' | 'normal' | 'pro';
    fireInterval: number;
    aimSpreadDeg: number;
    character: CharacterAppearance;
  }> = [
    {
      id: 'br_bot_1',
      name: 'Neon Drift',
      x: -14,
      z: -8,
      preset: 'beginner',
      fireInterval: 1.2,
      aimSpreadDeg: 12,
      character: {
        presetId: 'br_neon_drift',
        proportions: 'heroic',
        skinColor: '#fbbf8f',
        shirtColor: '#f8fafc',
        pantsColor: '#1e293b',
        shoeColor: '#ec4899',
        accentColor: '#facc15',
        hairColor: '#f472b6',
        eyeColor: '#22d3ee',
        faceStyle: 'determined',
        hatStyle: 'cap',
        accessory: 'backpack',
        headScale: 1.0,
        bodyWidth: 1.0,
        limbLength: 1.05,
      },
    },
    {
      id: 'br_bot_2',
      name: 'Shadow Ops',
      x: 14,
      z: -10,
      preset: 'normal',
      fireInterval: 0.7,
      aimSpreadDeg: 6,
      character: {
        presetId: 'br_shadow_ops',
        proportions: 'heroic',
        skinColor: '#e2e8f0',
        shirtColor: '#111827',
        pantsColor: '#0f172a',
        shoeColor: '#991b1b',
        accentColor: '#ef4444',
        hairColor: '#1f2937',
        eyeColor: '#f43f5e',
        faceStyle: 'visor',
        hatStyle: 'helmet',
        accessory: 'sword',
        headScale: 1.0,
        bodyWidth: 1.04,
        limbLength: 1.05,
      },
    },
    {
      id: 'br_bot_3',
      name: 'Blue Striker',
      x: 0,
      z: -25,
      preset: 'pro',
      fireInterval: 0.45,
      aimSpreadDeg: 3,
      character: {
        presetId: 'br_blue_striker',
        proportions: 'heroic',
        skinColor: '#fed7aa',
        shirtColor: '#2563eb',
        pantsColor: '#1e3a8a',
        shoeColor: '#0f172a',
        accentColor: '#facc15',
        hairColor: '#38bdf8',
        eyeColor: '#facc15',
        faceStyle: 'determined',
        hatStyle: 'helmet',
        accessory: 'cape',
        headScale: 1.0,
        bodyWidth: 1.06,
        limbLength: 1.08,
      },
    },
  ];

  const bots = botConfigs.map((b) =>
    createEntity({
      id: b.id,
      name: b.name,
      tag: 'enemy',
      transform: { x: b.x, y: 1.0, z: b.z, width: 1.0, height: 2.0, depth: 1.0 },
      renderable: {
        type: 'character3d',
        color: b.character.shirtColor,
        character: b.character,
      },
      colliderShape: 'capsule',
      isStatic: false,
      gravityScale: 1,
      components: {
        health: {
          maxHp: 100,
          hp: 100,
          maxShield: 50,
          shield: 50,
          team: 'enemy',
          invincibleTime: 0,
          destroyOnZero: true,
          onZeroEvent: 'score+250,dropWood:30',
          showWorldHpBar: true,
        },
        botAI: {
          skillPreset: b.preset,
          moveSpeed: 5.5,
          sightRange: 44,
          attackRange: 28,
          fireInterval: b.fireInterval,
          aimSpreadDeg: b.aimSpreadDeg,
          buildOnHitChance: 0.65,
          buildCooldown: 6,
          damage: 10,
          targetTags: ['player'],
          showThoughtBubble: true,
        },
      },
    })
  );

  // ==================== 9. PURPLE STORM, CONTROLLER & PLAYER ====================
  const zone = createEntity({
    id: 'br_safe_zone',
    name: 'Purple Storm SafeZone',
    tag: 'zone',
    transform: { x: 0, y: 1, z: -6 },
    renderable: { type: 'empty', color: '#9333ea', visible: false },
    isStatic: true,
    isTrigger: true,
    components: {
      safeZone: {
        centerX: 0,
        centerZ: -6,
        startRadius: 42,
        endRadius: 8,
        waitSeconds: 8,
        shrinkSeconds: 50,
        damagePerSecond: 6,
        targetTags: ['player', 'enemy'],
        visualColor: '#9333ea',
      },
    },
  });

  const controller = createEntity({
    id: 'br_match_ctrl',
    name: 'MatchController',
    tag: 'controller',
    transform: { x: 0, y: 6, z: 0 },
    renderable: { type: 'empty', color: '#a855f7', visible: false },
    isStatic: true,
    isTrigger: true,
    components: {
      script: { enabled: true, language: 'python', code: BR_MATCH_CONTROLLER_SCRIPT },
    },
  });

  const player = createBrFpsPlayer('br', SHOOTING_RANGE_RIFLE_SCRIPT, true);
  player.transform.z = 22;

  return {
    version: 2,
    environment: {
      ...DEFAULT_ENVIRONMENT,
      skyPreset: 'day',
      backgroundColor: '#5ec8ff',
      fogEnabled: true,
      fogColor: '#8ad8ff',
      fogNear: 55,
      fogFar: 175,
      ambientIntensity: 0.95,
    },
    variables: {
      player_hp: 100,
      player_shield: 100,
      wood: 60,
      stone: 20,
      metal: 10,
      alive_count: bots.length + 1,
      elim_count: 0,
      storm_status: 'ZONE WAIT 8s',
      build_mode: 'combat',
    },
    uiWidgets: [
      createUIWidget({ id: 'br_ch', type: 'crosshair', label: '+', x: 50, y: 50 }),
      createUIWidget({ id: 'br_storm', type: 'label', label: '⚡', x: 2, y: 18, color: 'rgba(107, 33, 168, 0.92)', textColor: '#f3e8ff', bindVariable: 'storm_status' }),
      createUIWidget({ id: 'br_map', type: 'minimap', label: 'Island', x: 82, y: 16, color: 'rgba(15, 23, 42, 0.88)', trackTag: 'wall', playerTag: 'player', markerTag: 'enemy' }),
      createUIWidget({ id: 'br_alive', type: 'label', label: '生存', x: 2, y: 25, color: 'rgba(15, 23, 42, 0.9)', textColor: '#f8fafc', bindVariable: 'alive_count' }),
      createUIWidget({ id: 'br_elims', type: 'label', label: '撃破', x: 2, y: 32, color: 'rgba(153, 27, 27, 0.92)', textColor: '#fecaca', bindVariable: 'elim_count' }),
      createUIWidget({ id: 'br_wood', type: 'label', label: '木', x: 2, y: 61, color: 'rgba(120, 53, 15, 0.92)', textColor: '#fde68a', bindVariable: 'wood' }),
      createUIWidget({ id: 'br_stone', type: 'label', label: '石', x: 11, y: 61, color: 'rgba(71, 85, 105, 0.92)', textColor: '#e2e8f0', bindVariable: 'stone' }),
      createUIWidget({ id: 'br_metal', type: 'label', label: '鉄', x: 20, y: 61, color: 'rgba(30, 41, 59, 0.92)', textColor: '#cbd5e1', bindVariable: 'metal' }),
      createUIWidget({ id: 'br_sh', type: 'bar', label: 'Shield', x: 2, y: 76, color: '#38bdf8', maxValue: 100, currentValue: 100, bindVariable: 'player_shield' }),
      createUIWidget({ id: 'br_hp', type: 'bar', label: 'HP', x: 2, y: 86, color: '#22c55e', maxValue: 100, currentValue: 100, bindVariable: 'player_hp' }),
      createUIWidget({ id: 'br_hotbar', type: 'hotbar', hotbarMode: 'build', label: 'Build', x: 80, y: 82 }),
    ],
    entities: [...worldEntities, ...bots, zone, controller, player].map(serializeEntity),
  };
}
