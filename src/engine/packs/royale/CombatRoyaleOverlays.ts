import * as THREE from 'three';
import { getComponent, type Entity } from '../../core/Entity';
import type { BotAIBehavior, BotAIState } from './botAI';
import type { BuildGridBehavior } from './buildGrid';
import type { HealthBehavior } from '../../core/behaviors/health';
import type { SafeZoneBehavior } from './safeZone';
import type { Scene } from '../../core/Scene';
import type { ThreeRendererOverlay } from '../../renderer/ThreeRenderer';

/**
 * Combat / Battle Royale 向け 3D オーバーレイ描画管理クラス。
 * （頭上 HP・シールドバー / BuildGrid ゴースト / SafeZone ストーム円柱 / BotAI 思考バッジ）
 * ThreeRenderer 本体からジャンル固有コンポーネント依存を分離する。
 */
export class CombatRoyaleOverlays implements ThreeRendererOverlay {
  // 3D 頭上 HP / シールドバー（ジオメトリ共有・ビルボード更新）
  private readonly worldHpBarGroup = new THREE.Group();
  private readonly hpBarPlaneGeo = new THREE.PlaneGeometry(1, 1);
  private readonly hpBarBgMat = new THREE.MeshBasicMaterial({
    color: '#0f172a',
    transparent: true,
    opacity: 0.78,
  });
  private readonly hpBarShieldMat = new THREE.MeshBasicMaterial({
    color: '#38bdf8',
  });
  private readonly worldHpBarMap = new Map<
    string,
    {
      group: THREE.Group;
      hpBg: THREE.Mesh;
      hpFill: THREE.Mesh;
      hpMat: THREE.MeshBasicMaterial;
      shieldBg: THREE.Mesh;
      shieldFill: THREE.Mesh;
    }
  >();

  // BuildGrid 建築ゴースト＆足元グリッド（再利用・シーン非汚染）
  private readonly buildGhostGroup = new THREE.Group();
  private readonly buildGhostBoxGeo = new THREE.BoxGeometry(1, 1, 1);
  private readonly buildGhostEdgesGeo = new THREE.EdgesGeometry(this.buildGhostBoxGeo);
  private readonly buildGhostFillMat = new THREE.MeshBasicMaterial({
    color: '#38bdf8',
    transparent: true,
    opacity: 0.38,
    depthWrite: false,
  });
  private readonly buildGhostWireMat = new THREE.LineBasicMaterial({
    color: '#7dd3fc',
    transparent: true,
    opacity: 0.9,
  });
  private readonly buildGhostMesh = new THREE.Mesh(this.buildGhostBoxGeo, this.buildGhostFillMat);
  private readonly buildGhostWire = new THREE.LineSegments(
    this.buildGhostEdgesGeo,
    this.buildGhostWireMat
  );
  private readonly buildGridHelper = new THREE.GridHelper(32, 8, '#38bdf8', '#1e3a5f');
  private readonly buildGridHelperCellSize = 4;

  // SafeZone 半透明ストーム円柱＋発光グラウンドリング（再利用・シーン非汚染）
  private readonly safeZoneGeo = new THREE.CylinderGeometry(1, 1, 1, 48, 1, true);
  private safeZoneTex: THREE.CanvasTexture | null = null;
  private readonly safeZoneMat = new THREE.MeshBasicMaterial({
    color: '#9333ea',
    transparent: true,
    opacity: 0.34,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  private readonly safeZoneMesh = new THREE.Mesh(this.safeZoneGeo, this.safeZoneMat);
  private readonly safeZoneRingGeo = new THREE.RingGeometry(0.985, 1.018, 64);
  private readonly safeZoneRingMat = new THREE.MeshBasicMaterial({
    color: '#d8b4fe',
    transparent: true,
    opacity: 0.88,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  private readonly safeZoneRingMesh = new THREE.Mesh(this.safeZoneRingGeo, this.safeZoneRingMat);

  // BotAI 頭上思考バッジ（状態別 CanvasTexture キャッシュ + 10Hz 間引き更新）
  private readonly botBubbleGroup = new THREE.Group();
  private readonly botBubbleMaterials = new Map<BotAIState, THREE.SpriteMaterial>();
  private readonly botBubbleMap = new Map<string, { sprite: THREE.Sprite; state: BotAIState }>();
  private botBubbleAccum = 0;

  attach(threeScene: THREE.Scene): void {
    threeScene.add(this.worldHpBarGroup);
    this.buildGhostGroup.add(this.buildGhostMesh, this.buildGhostWire);
    this.buildGhostGroup.visible = false;
    this.buildGridHelper.visible = false;
    const gridMats = Array.isArray(this.buildGridHelper.material)
      ? this.buildGridHelper.material
      : [this.buildGridHelper.material];
    for (const gm of gridMats) {
      gm.transparent = true;
      gm.opacity = 0.35;
    }
    threeScene.add(this.buildGhostGroup);
    threeScene.add(this.buildGridHelper);
    if (typeof document !== 'undefined' && !this.safeZoneTex) {
      const c = document.createElement('canvas');
      c.width = 128;
      c.height = 128;
      const g = c.getContext('2d');
      if (g) {
        const grad = g.createLinearGradient(0, 0, 0, 128);
        grad.addColorStop(0, 'rgba(255,255,255,0.22)');
        grad.addColorStop(0.5, 'rgba(255,255,255,0.72)');
        grad.addColorStop(1, 'rgba(255,255,255,0.95)');
        g.fillStyle = grad;
        g.fillRect(0, 0, 128, 128);
        g.strokeStyle = 'rgba(255,255,255,0.55)';
        g.lineWidth = 4;
        for (let i = -128; i < 256; i += 24) {
          g.beginPath();
          g.moveTo(i, 0);
          g.lineTo(i + 56, 128);
          g.stroke();
        }
        g.fillStyle = 'rgba(255,255,255,0.32)';
        g.fillRect(0, 108, 128, 10);
      }
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(24, 3);
      tex.needsUpdate = true;
      this.safeZoneTex = tex;
      this.safeZoneMat.map = tex;
      this.safeZoneMat.needsUpdate = true;
    }
    this.safeZoneMesh.visible = false;
    threeScene.add(this.safeZoneMesh);
    this.safeZoneRingMesh.rotation.x = -Math.PI / 2;
    this.safeZoneRingMesh.visible = false;
    threeScene.add(this.safeZoneRingMesh);
    threeScene.add(this.botBubbleGroup);
  }

  sync(scene: Scene, activeCamera: THREE.Camera, dt: number, elapsedTime: number): void {
    this.syncWorldHpBars(scene, activeCamera);
    this.syncBuildPreview(scene, elapsedTime);
    this.syncSafeZoneVisual(scene, dt);
    this.syncBotThoughtBubbles(scene, dt);
  }

  private syncWorldHpBars(scene: Scene, activeCamera: THREE.Camera): void {
    const seenIds = new Set<string>();
    const camQuat = activeCamera.quaternion;

    for (const entity of scene.findByComponent('health')) {
      if (
        entity.renderable.type === 'pointLight' ||
        entity.renderable.type === 'empty' ||
        entity.renderable.visible === false
      ) {
        continue;
      }
      const health = getComponent<HealthBehavior>(entity, 'health');
      if (!health || !health.showWorldHpBar || health.maxHp <= 0) continue;

      seenIds.add(entity.id);
      let rig = this.worldHpBarMap.get(entity.id);
      if (!rig) {
        const group = new THREE.Group();
        const hpBg = new THREE.Mesh(this.hpBarPlaneGeo, this.hpBarBgMat);
        const hpMat = new THREE.MeshBasicMaterial({ color: '#10b981' });
        const hpFill = new THREE.Mesh(this.hpBarPlaneGeo, hpMat);
        const shieldBg = new THREE.Mesh(this.hpBarPlaneGeo, this.hpBarBgMat);
        const shieldFill = new THREE.Mesh(this.hpBarPlaneGeo, this.hpBarShieldMat);
        hpFill.position.z = 0.005;
        shieldFill.position.z = 0.005;
        group.add(hpBg, hpFill, shieldBg, shieldFill);
        this.worldHpBarGroup.add(group);
        rig = { group, hpBg, hpFill, hpMat, shieldBg, shieldFill };
        this.worldHpBarMap.set(entity.id, rig);
      }

      const t = entity.transform;
      const sx = Math.max(0.2, t.width * Math.abs(t.scaleX));
      const sy = Math.max(0.2, t.height * Math.abs(t.scaleY));
      const sz = Math.max(0.2, t.depth * Math.abs(t.scaleZ));
      const barW = Math.max(1.1, Math.min(2.8, Math.max(sx, sz) * 0.95));
      const barH = 0.16;

      rig.group.position.set(t.x, t.y + sy * 0.5 + 0.55, t.z);
      rig.group.quaternion.copy(camQuat);

      const hpRatio = Math.max(0, Math.min(1, health.hp / health.maxHp));
      rig.hpBg.scale.set(barW + 0.08, barH + 0.06, 1);
      rig.hpFill.visible = hpRatio > 0;
      if (hpRatio > 0) {
        rig.hpFill.scale.set(barW * hpRatio, barH, 1);
        rig.hpFill.position.x = -barW * (1 - hpRatio) * 0.5;
        rig.hpMat.color.set(
          hpRatio > 0.5 ? '#10b981' : hpRatio > 0.25 ? '#f59e0b' : '#ef4444'
        );
      }

      const maxShield = health.maxShield ?? 0;
      const curShield = Math.max(0, health.shield ?? 0);
      const hasShieldBar = maxShield > 0 && curShield > 0;
      rig.shieldBg.visible = hasShieldBar;
      rig.shieldFill.visible = hasShieldBar;
      if (hasShieldBar) {
        const shieldRatio = Math.max(0, Math.min(1, curShield / maxShield));
        const shieldH = 0.11;
        const shieldY = barH + 0.06;
        rig.shieldBg.position.y = shieldY;
        rig.shieldBg.scale.set(barW + 0.08, shieldH + 0.04, 1);
        rig.shieldFill.position.y = shieldY;
        rig.shieldFill.position.x = -barW * (1 - shieldRatio) * 0.5;
        rig.shieldFill.scale.set(barW * shieldRatio, shieldH, 1);
      }
    }

    for (const [id, rig] of this.worldHpBarMap.entries()) {
      if (!seenIds.has(id)) {
        this.worldHpBarGroup.remove(rig.group);
        rig.hpMat.dispose();
        this.worldHpBarMap.delete(id);
      }
    }
  }

  private syncBuildPreview(scene: Scene, elapsedTime: number): void {
    const builders = scene.findByComponent('buildGrid');
    let activeBuilder: Entity | null = null;
    let activeCfg: BuildGridBehavior | null = null;

    for (const b of builders) {
      const cfg = getComponent<BuildGridBehavior>(b, 'buildGrid');
      if (cfg && cfg.enabled && cfg.active !== false && cfg.previewPlacement) {
        activeBuilder = b;
        activeCfg = cfg;
        break;
      }
    }

    if (!activeBuilder || !activeCfg || !activeCfg.previewPlacement) {
      this.buildGhostGroup.visible = false;
      this.buildGridHelper.visible = false;
      return;
    }

    const p = activeCfg.previewPlacement;
    this.buildGhostGroup.visible = true;
    this.buildGhostGroup.position.set(p.x, p.y, p.z);
    this.buildGhostGroup.rotation.set(p.rotationX, p.rotationY, p.rotationZ, 'XYZ');
    this.buildGhostGroup.scale.set(p.width, p.height, p.depth);

    if (activeCfg.previewValid) {
      this.buildGhostFillMat.color.set('#38bdf8');
      this.buildGhostFillMat.opacity = 0.36;
      this.buildGhostWireMat.color.set('#7dd3fc');
    } else if (activeCfg.previewReason === 'insufficient_material') {
      const pulse = 0.28 + 0.3 * (0.5 + 0.5 * Math.sin(elapsedTime * 14));
      this.buildGhostFillMat.color.set('#ef4444');
      this.buildGhostFillMat.opacity = pulse;
      this.buildGhostWireMat.color.set('#fca5a5');
    } else {
      this.buildGhostFillMat.color.set('#ef4444');
      this.buildGhostFillMat.opacity = 0.44;
      this.buildGhostWireMat.color.set('#f87171');
    }

    if (activeCfg.showGridOverlay) {
      const cell = Math.max(1, activeCfg.cellSize || 4);
      const scale = cell / this.buildGridHelperCellSize;
      this.buildGridHelper.visible = true;
      this.buildGridHelper.scale.set(scale, 1, scale);
      const snapX = Math.round(activeBuilder.transform.x / cell) * cell;
      const snapZ = Math.round(activeBuilder.transform.z / cell) * cell;
      this.buildGridHelper.position.set(snapX, p.gy + 0.04, snapZ);
    } else {
      this.buildGridHelper.visible = false;
    }
  }

  private syncSafeZoneVisual(scene: Scene, dt: number): void {
    const zones = scene.findByComponent('safeZone');
    let activeZone: SafeZoneBehavior | null = null;
    for (const z of zones) {
      const cfg = getComponent<SafeZoneBehavior>(z, 'safeZone');
      if (cfg) {
        activeZone = cfg;
        break;
      }
    }

    if (!activeZone) {
      this.safeZoneMesh.visible = false;
      this.safeZoneRingMesh.visible = false;
      return;
    }

    const radius = Math.max(0.5, activeZone.currentRadius ?? activeZone.startRadius ?? 80);
    const stormColor = activeZone.visualColor || '#9333ea';
    this.safeZoneMesh.visible = true;
    this.safeZoneMesh.position.set(activeZone.centerX, 30, activeZone.centerZ);
    this.safeZoneMesh.scale.set(radius, 64, radius);
    this.safeZoneMat.color.set(stormColor);
    if (this.safeZoneTex) {
      this.safeZoneTex.offset.x = (this.safeZoneTex.offset.x + dt * 0.25) % 1;
      this.safeZoneTex.offset.y = (this.safeZoneTex.offset.y + dt * 0.08) % 1;
    }

    this.safeZoneRingMesh.visible = true;
    this.safeZoneRingMesh.position.set(activeZone.centerX, 0.18, activeZone.centerZ);
    this.safeZoneRingMesh.scale.set(radius, radius, 1);
    this.safeZoneRingMat.color.set(stormColor);
  }

  private getOrCreateBotBubbleMaterial(state: BotAIState): THREE.SpriteMaterial {
    const cached = this.botBubbleMaterials.get(state);
    if (cached) return cached;

    let mat: THREE.SpriteMaterial;
    if (typeof document !== 'undefined') {
      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 64;
      const c = canvas.getContext('2d');
      if (c) {
        const bg =
          state === 'DEFEND'
            ? 'rgba(180, 83, 9, 0.92)'
            : state === 'ROTATE'
              ? 'rgba(14, 116, 144, 0.92)'
              : state === 'COMBAT'
                ? 'rgba(185, 28, 28, 0.92)'
                : 'rgba(30, 41, 59, 0.9)';
        const label =
          state === 'DEFEND'
            ? '🛡 DEFEND'
            : state === 'ROTATE'
              ? '🌀 ROTATE'
              : state === 'COMBAT'
                ? '⚔ COMBAT'
                : '🚶 ROAM';
        c.fillStyle = bg;
        c.fillRect(6, 6, 244, 52);
        c.strokeStyle = '#f8fafc';
        c.lineWidth = 3;
        c.strokeRect(6, 6, 244, 52);
        c.fillStyle = '#f8fafc';
        c.font = 'bold 28px system-ui, sans-serif';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText(label, 128, 33);
      }
      const tex = new THREE.CanvasTexture(canvas);
      tex.needsUpdate = true;
      mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    } else {
      mat = new THREE.SpriteMaterial({ color: '#f8fafc', transparent: true });
    }
    this.botBubbleMaterials.set(state, mat);
    return mat;
  }

  private syncBotThoughtBubbles(scene: Scene, dt: number): void {
    this.botBubbleAccum += dt;
    const refreshState = this.botBubbleAccum >= 0.1;
    if (refreshState) {
      this.botBubbleAccum = 0;
    }

    const seenIds = new Set<string>();
    for (const bot of scene.findByComponent('botAI')) {
      if (bot.renderable.visible === false) continue;
      const cfg = getComponent<BotAIBehavior>(bot, 'botAI');
      if (!cfg || !cfg.showThoughtBubble) continue;

      const state: BotAIState = cfg.state ?? 'ROAM';
      seenIds.add(bot.id);
      let rec = this.botBubbleMap.get(bot.id);
      if (!rec) {
        const mat = this.getOrCreateBotBubbleMaterial(state);
        const sprite = new THREE.Sprite(mat);
        sprite.scale.set(2.2, 0.55, 1);
        this.botBubbleGroup.add(sprite);
        rec = { sprite, state };
        this.botBubbleMap.set(bot.id, rec);
      } else if (refreshState && rec.state !== state) {
        rec.state = state;
        rec.sprite.material = this.getOrCreateBotBubbleMaterial(state);
      }

      const sy = Math.max(0.4, bot.transform.height * Math.abs(bot.transform.scaleY));
      rec.sprite.position.set(bot.transform.x, bot.transform.y + sy * 0.5 + 1.25, bot.transform.z);
    }

    if (refreshState) {
      for (const [id, rec] of this.botBubbleMap.entries()) {
        if (!seenIds.has(id)) {
          this.botBubbleGroup.remove(rec.sprite);
          this.botBubbleMap.delete(id);
        }
      }
    }
  }

  dispose(threeScene: THREE.Scene): void {
    threeScene.remove(this.worldHpBarGroup);
    for (const rig of this.worldHpBarMap.values()) {
      this.worldHpBarGroup.remove(rig.group);
      rig.hpMat.dispose();
    }
    this.worldHpBarMap.clear();
    this.hpBarPlaneGeo.dispose();
    this.hpBarBgMat.dispose();
    this.hpBarShieldMat.dispose();
    threeScene.remove(this.buildGhostGroup);
    this.buildGhostBoxGeo.dispose();
    this.buildGhostEdgesGeo.dispose();
    this.buildGhostFillMat.dispose();
    this.buildGhostWireMat.dispose();
    threeScene.remove(this.buildGridHelper);
    this.buildGridHelper.geometry.dispose();
    if (Array.isArray(this.buildGridHelper.material)) {
      this.buildGridHelper.material.forEach((m) => m.dispose());
    } else {
      this.buildGridHelper.material.dispose();
    }
    threeScene.remove(this.safeZoneMesh);
    this.safeZoneGeo.dispose();
    this.safeZoneMat.dispose();
    if (this.safeZoneTex) {
      this.safeZoneTex.dispose();
      this.safeZoneTex = null;
    }
    threeScene.remove(this.safeZoneRingMesh);
    this.safeZoneRingGeo.dispose();
    this.safeZoneRingMat.dispose();
    threeScene.remove(this.botBubbleGroup);
    this.botBubbleMap.clear();
    for (const mat of this.botBubbleMaterials.values()) {
      mat.map?.dispose();
      mat.dispose();
    }
    this.botBubbleMaterials.clear();
  }
}
