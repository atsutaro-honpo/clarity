import { getComponent, setComponent } from '../../Entity';
import type { BehaviorPlugin, PlayerControlBehavior } from '../types';

export function createPlayerControlPlugin(): BehaviorPlugin {
  return {
    key: 'playerControl',
    phase: 'input_ai',
    update(ctx, dt, _collisions, shared): void {
      const players = ctx.scene.findByComponent('playerControl');
      for (const player of players) {
        const ctrl = getComponent<PlayerControlBehavior>(player, 'playerControl');
        if (!ctrl) continue;
        if (!shared.primaryPlayer) shared.primaryPlayer = player;

        let mx = 0;
        let my = 0;
        if (ctx.input.isAnyDown(['KeyA', 'ArrowLeft'])) mx -= 1;
        if (ctx.input.isAnyDown(['KeyD', 'ArrowRight'])) mx += 1;
        if (ctx.input.isAnyDown(['KeyW', 'ArrowUp'])) my += 1;
        if (ctx.input.isAnyDown(['KeyS', 'ArrowDown'])) my -= 1;

        if (ctrl.mode === 'topdown') {
          const len = Math.hypot(mx, my);
          if (len > 0) {
            mx /= len;
            my /= len;
          }
          player.gravityScale = 0;
          player.vx = mx * ctrl.moveSpeed;
          player.vy = my * ctrl.moveSpeed;
        } else if (ctrl.mode === '3d') {
          let forward = 0;
          let right = 0;
          if (ctx.input.isAnyDown(['KeyW', 'ArrowUp'])) forward += 1;
          if (ctx.input.isAnyDown(['KeyS', 'ArrowDown'])) forward -= 1;
          if (ctx.input.isAnyDown(['KeyD', 'ArrowRight'])) right += 1;
          if (ctx.input.isAnyDown(['KeyA', 'ArrowLeft'])) right -= 1;
          const len = Math.hypot(forward, right);
          let worldX = 0;
          let worldZ = 0;
          if (len > 0) {
            forward /= len;
            right /= len;
            const yaw = ctx.getCameraYaw();
            const sinY = Math.sin(yaw);
            const cosY = Math.cos(yaw);
            worldX = -sinY * forward + cosY * right;
            worldZ = -cosY * forward - sinY * right;
            const targetYaw = Math.atan2(worldX, worldZ);
            let diff = targetYaw - player.transform.rotationY;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            player.transform.rotationY += diff * Math.min(1, 16 * dt);
          }
          player.vx = worldX * ctrl.moveSpeed;
          player.vz = worldZ * ctrl.moveSpeed;
          if (ctx.input.wasPressed('Space') && player.grounded) {
            player.vy = ctrl.jumpForce;
            player.grounded = false;
            ctx.sound.playJump();
            ctx.particles.emit({
              x: player.transform.x,
              y: player.transform.y - player.transform.height * 0.5,
              z: player.transform.z,
              color: '#bae6fd',
              count: 8,
              speedMin: 1,
              speedMax: 3.5,
              spreadZ: 2,
            });
          }
          if (player.transform.y < -18) {
            ctx.sound.playGameOver();
            ctx.shakeCamera(0.45, 0.3);
            ctx.setHud({
              phase: 'gameover',
              score: shared.score,
              message: '落下してしまった！',
            });
            shared.shouldAbortFrame = true;
            return;
          }
        } else if (ctrl.mode === 'fps') {
          player.renderable.visible = false;
          let forward = 0;
          let right = 0;
          if (ctx.input.isAnyDown(['KeyW', 'ArrowUp'])) forward += 1;
          if (ctx.input.isAnyDown(['KeyS', 'ArrowDown'])) forward -= 1;
          if (ctx.input.isAnyDown(['KeyD', 'ArrowRight'])) right += 1;
          if (ctx.input.isAnyDown(['KeyA', 'ArrowLeft'])) right -= 1;

          const len = Math.hypot(forward, right);
          if (len > 0) {
            forward /= len;
            right /= len;
          }

          if (ctx.input.wasPressed('KeyF')) {
            setComponent<PlayerControlBehavior>(player, 'playerControl', {
              ...ctrl,
              flyMode: !ctrl.flyMode,
            });
            player.vy = 0;
          }

          const isFlying = Boolean(
            getComponent<PlayerControlBehavior>(player, 'playerControl')?.flyMode
          );
          const yaw = ctx.getCameraYaw();
          const sinY = Math.sin(yaw);
          const cosY = Math.cos(yaw);
          const speed = isFlying ? ctrl.moveSpeed * 1.45 : ctrl.moveSpeed;

          player.vx = (-sinY * forward + cosY * right) * speed;
          player.vz = (-cosY * forward - sinY * right) * speed;

          if (isFlying) {
            player.gravityScale = 0;
            let vy = 0;
            if (ctx.input.isDown('Space')) vy += speed;
            if (ctx.input.isAnyDown(['ShiftLeft', 'ShiftRight'])) vy -= speed;
            player.vy = vy;
          } else {
            player.gravityScale = 1;
            if (ctx.input.wasPressed('Space') && player.grounded) {
              player.vy = ctrl.jumpForce;
              player.grounded = false;
              ctx.sound.playJump();
            }
            if (player.transform.y < -18) {
              ctx.sound.playGameOver();
              ctx.shakeCamera(0.45, 0.3);
              ctx.setHud({
                phase: 'gameover',
                score: shared.score,
                message: '落下してしまった！',
              });
              shared.shouldAbortFrame = true;
              return;
            }
          }
        } else {
          if (mx !== 0) {
            player.transform.rotationY = mx > 0 ? Math.PI / 2 : -Math.PI / 2;
          }
          player.vx = mx * ctrl.moveSpeed;
          if (ctx.input.wasAnyPressed(['Space', 'KeyW', 'ArrowUp']) && player.grounded) {
            player.vy = ctrl.jumpForce;
            player.grounded = false;
            ctx.sound.playJump();
            ctx.particles.emit({
              x: player.transform.x,
              y: player.transform.y - player.transform.height * 0.5,
              z: player.transform.z,
              color: '#bae6fd',
              count: 8,
              speedMin: 1,
              speedMax: 3.5,
            });
          }

          if (player.transform.y < -18) {
            ctx.sound.playGameOver();
            ctx.shakeCamera(0.45, 0.3);
            ctx.setHud({
              phase: 'gameover',
              score: shared.score,
              message: '落下してしまった！',
            });
            shared.shouldAbortFrame = true;
            return;
          }
        }
      }
    },
  };
}
