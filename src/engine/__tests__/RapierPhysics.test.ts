import { describe, expect, it } from 'vitest';
import { createEntity } from '../core/Entity';
import { Scene } from '../core/Scene';
import { RapierPhysics } from '../physics/RapierPhysics';

describe('RapierPhysics material & rotation controls', () => {
  it('applies per-entity restitution (bounciness) when bouncing off a floor', async () => {
    const physics = new RapierPhysics({ gravity: -20 });
    await physics.init();
    try {
      const scene = new Scene();
      scene.add(
        createEntity({
          id: 'floor',
          isStatic: true,
          transform: { x: 0, y: -0.5, z: 0, width: 30, height: 1, depth: 30 },
          restitution: 0.9,
          friction: 0.2,
        })
      );
      const deadBall = scene.add(
        createEntity({
          id: 'dead_ball',
          colliderShape: 'sphere',
          gravityScale: 1,
          transform: { x: -3, y: 4, z: 0, width: 1, height: 1, depth: 1 },
          restitution: 0.0,
        })
      );
      const bouncyBall = scene.add(
        createEntity({
          id: 'bouncy_ball',
          colliderShape: 'sphere',
          gravityScale: 1,
          transform: { x: 3, y: 4, z: 0, width: 1, height: 1, depth: 1 },
          restitution: 0.95,
        })
      );

      let deadMaxReboundY = 0;
      let bouncyMaxReboundY = 0;
      let deadHit = false;
      let bouncyHit = false;

      for (let i = 0; i < 90; i++) {
        physics.step(scene, 1 / 60);
        if (deadBall.vy > 0.2) deadHit = true;
        if (bouncyBall.vy > 0.2) bouncyHit = true;
        if (deadHit) deadMaxReboundY = Math.max(deadMaxReboundY, deadBall.transform.y);
        if (bouncyHit) bouncyMaxReboundY = Math.max(bouncyMaxReboundY, bouncyBall.transform.y);
      }

      expect(bouncyMaxReboundY).toBeGreaterThan(deadMaxReboundY + 0.8);
    } finally {
      physics.dispose();
    }
  });

  it('applies per-entity friction to sliding dynamic bodies', async () => {
    const physics = new RapierPhysics({ gravity: -20 });
    await physics.init();
    try {
      const scene = new Scene();
      scene.add(
        createEntity({
          id: 'ice_floor',
          isStatic: true,
          transform: { x: -5, y: -0.5, z: 0, width: 8, height: 1, depth: 40 },
          friction: 0.0,
        })
      );
      scene.add(
        createEntity({
          id: 'rough_floor',
          isStatic: true,
          transform: { x: 5, y: -0.5, z: 0, width: 8, height: 1, depth: 40 },
          friction: 1.5,
        })
      );

      const iceBox = scene.add(
        createEntity({
          id: 'ice_box',
          gravityScale: 1,
          transform: { x: -5, y: 0.52, z: 0, width: 1, height: 1, depth: 1 },
          vx: 0,
          vz: 8,
          friction: 0.0,
        })
      );
      const roughBox = scene.add(
        createEntity({
          id: 'rough_box',
          gravityScale: 1,
          transform: { x: 5, y: 0.52, z: 0, width: 1, height: 1, depth: 1 },
          vx: 0,
          vz: 8,
          friction: 1.5,
        })
      );

      for (let i = 0; i < 60; i++) {
        physics.step(scene, 1 / 60);
      }

      expect(iceBox.transform.z).toBeGreaterThan(roughBox.transform.z + 2.0);
    } finally {
      physics.dispose();
    }
  });

  it('unlocks rotation per entity when lockRotations is false', async () => {
    const physics = new RapierPhysics({ gravity: -20, lockRotations: true });
    await physics.init();
    try {
      const scene = new Scene();
      scene.add(
        createEntity({
          id: 'floor',
          isStatic: true,
          transform: { x: 0, y: -0.5, z: 0, width: 30, height: 1, depth: 30 },
          friction: 0.6,
        })
      );
      // 斜めに落として回転する箱 vs 回転ロックされた箱
      const freeBox = scene.add(
        createEntity({
          id: 'free_box',
          gravityScale: 1,
          transform: { x: -2, y: 3.0, z: 0, width: 1, height: 2, depth: 1, rotationZ: 0.5 },
          lockRotations: false,
          friction: 0.6,
        })
      );
      const lockedBox = scene.add(
        createEntity({
          id: 'locked_box',
          gravityScale: 1,
          transform: { x: 2, y: 3.0, z: 0, width: 1, height: 2, depth: 1, rotationZ: 0.5 },
          lockRotations: true,
          friction: 0.6,
        })
      );

      for (let i = 0; i < 90; i++) {
        physics.step(scene, 1 / 60);
      }

      expect(Math.abs(freeBox.transform.rotationZ - 0.5)).toBeGreaterThan(0.2);
      expect(lockedBox.transform.rotationZ).toBeCloseTo(0.5, 4);
    } finally {
      physics.dispose();
    }
  });
});
