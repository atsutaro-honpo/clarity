import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import {
  animateCharacterRig,
  applyCelShadingToObject3D,
  buildCharacterRig,
  CHARACTER_PRESETS,
  createRandomCharacterAppearance,
  DEFAULT_CHARACTER_APPEARANCE,
  deleteModelAssetFromLibrary,
  disposeCharacterRig,
  listModelAssetsInLibrary,
  loadGltfOrVrmFromUrl,
  normalizeCharacterAppearance,
  onModelLibraryChange,
  parseGltfOrVrmArrayBuffer,
  saveModelAssetToLibrary,
  updateModelAssetMeta,
  wrapAndNormalizeExternalModel,
  type CharacterAccessoryStyle,
  type CharacterAnimPreviewMode,
  type CharacterAppearance,
  type CharacterFaceStyle,
  type CharacterHatStyle,
  type CharacterRig,
  type LoadedExternalModel,
  type StoredModelAssetMeta,
} from '../engine';

export interface CharacterStudioModalProps {
  initialName?: string;
  initialAppearance?: CharacterAppearance;
  targetEntityId?: string | null;
  onApplyToEntity?: (entityId: string, name: string, appearance: CharacterAppearance) => void;
  onApplyModelToEntity?: (
    entityId: string,
    name: string,
    modelUrl: string,
    options?: { scale: number; celShading?: boolean }
  ) => void;
  onSpawnCharacter: (role: 'player' | 'npc', name: string, appearance: CharacterAppearance) => void;
  onSavePrefab: (name: string, appearance: CharacterAppearance) => void;
  onImportGlbModel?: (
    name: string,
    modelUrl: string,
    options?: { role: 'player' | 'npc' | 'prop'; scale: number; celShading?: boolean }
  ) => void;
  onClose: () => void;
}

const FACE_OPTIONS: ReadonlyArray<readonly [CharacterFaceStyle, string]> = [
  ['anime_sparkle', '✨ キラキラ笑顔 (Anime)'],
  ['anime_pout', '😒 ジト目・むすっと (Pout)'],
  ['smile', 'にっこり (Smile)'],
  ['determined', 'きりっと (Hero)'],
  ['cute', 'かわいい (Cute)'],
  ['surprised', '😲 びっくり (Surprised)'],
  ['angry', '😠 激怒・気迫 (Angry)'],
  ['sad', '😢 かなしみ (Sad)'],
  ['visor', 'サイバー (Visor)'],
  ['cyclops', 'ひとつ目 (Cyclops)'],
  ['cat', 'ネコ顔 (Cat)'],
  ['skull', 'がいこつ (Skull)'],
];

const HAT_OPTIONS: ReadonlyArray<readonly [CharacterHatStyle, string]> = [
  ['none', 'なし (髪のみ)'],
  ['halo', '😇 浮遊ヘイロー'],
  ['cap', 'キャップ'],
  ['back_cap', '後ろキャップ（おさげ）'],
  ['helmet', 'ヘルメット'],
  ['crown', '王冠'],
  ['ears', 'ケモミミ'],
  ['antenna', 'ロボアンテナ'],
  ['wizard', '魔法使い帽子'],
  ['hero_cap', '時の勇者帽'],
];

const ACCESSORY_OPTIONS: ReadonlyArray<readonly [CharacterAccessoryStyle, string]> = [
  ['none', 'なし'],
  ['cape', 'マント（2段揺れ）'],
  ['hero_cape_sword', '勇者のマント＆剣盾'],
  ['royal_scarf', 'たなびく王家スカーフ'],
  ['backpack', 'ジェットパック'],
  ['sword', 'エネルギー剣'],
  ['sword_shield', '勇者の剣＆盾'],
  ['wings', 'つばさ'],
];

const btnStyle = (active = false): React.CSSProperties => ({
  padding: '6px 11px',
  borderRadius: 6,
  border: `1px solid ${active ? '#38bdf8' : '#334155'}`,
  background: active ? '#0c4a6e' : '#0f172a',
  color: '#f1f5f9',
  fontSize: 13,
  fontWeight: 600,
  cursor: 'pointer',
});

const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '6px 9px',
  borderRadius: 6,
  border: '1px solid #334155',
  background: '#0b101b',
  color: '#f1f5f9',
  fontSize: 13.5,
  boxSizing: 'border-box',
};

function disposePreviewRig(rig: CharacterRig): void {
  disposeCharacterRig(rig);
  rig.root.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.geometry.dispose();
      if (Array.isArray(child.material)) {
        child.material.forEach((m) => m.dispose());
      } else {
        child.material.dispose();
      }
    }
  });
}

function disposeObjectDeep(root: THREE.Object3D): void {
  const mats = new Set<THREE.Material>();
  root.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.geometry?.dispose();
      const arr = Array.isArray(child.material) ? child.material : [child.material];
      for (const m of arr) {
        if (m) mats.add(m);
      }
    }
  });
  for (const m of mats) {
    m.dispose();
  }
}

export const CharacterStudioModal: React.FC<CharacterStudioModalProps> = ({
  initialName = 'Hero Character',
  initialAppearance,
  targetEntityId,
  onApplyToEntity,
  onApplyModelToEntity,
  onSpawnCharacter,
  onSavePrefab,
  onImportGlbModel,
  onClose,
}) => {
  const [name, setName] = useState(initialName);
  const [appearance, setAppearance] = useState<CharacterAppearance>(() =>
    normalizeCharacterAppearance(initialAppearance ?? DEFAULT_CHARACTER_APPEARANCE)
  );
  const [animMode, setAnimMode] = useState<Exclude<CharacterAnimPreviewMode, 'auto'>>('idle');
  const [statusMsg, setStatusMsg] = useState('');
  const [importError, setImportError] = useState('');
  const [importBusy, setImportBusy] = useState(false);
  const [savedModels, setSavedModels] = useState<StoredModelAssetMeta[]>([]);
  const [importedGlb, setImportedGlb] = useState<{
    id: string;
    uri: string;
    name: string;
    format: 'vrm' | 'glb' | 'gltf';
    sizeKb: number;
    role: 'player' | 'npc' | 'prop';
    scale: number;
    celShading: boolean;
  } | null>(null);
  const glbInputRef = useRef<HTMLInputElement | null>(null);
  const gltfLoaderRef = useRef<GLTFLoader | null>(null);
  const parsedModelCacheRef = useRef<Map<string, LoadedExternalModel>>(new Map());

  const getGltfLoader = (): GLTFLoader => {
    if (!gltfLoaderRef.current) {
      gltfLoaderRef.current = new GLTFLoader();
    }
    return gltfLoaderRef.current;
  };

  const refreshSavedModels = useCallback(async () => {
    const list = await listModelAssetsInLibrary();
    setSavedModels(list);
  }, []);

  useEffect(() => {
    void refreshSavedModels();
    return onModelLibraryChange(() => {
      void refreshSavedModels();
    });
  }, [refreshSavedModels]);

  const handleSelectSavedModel = (meta: StoredModelAssetMeta): void => {
    setImportError('');
    setImportedGlb({
      id: meta.id,
      uri: meta.uri,
      name: meta.name,
      format: meta.format,
      sizeKb: Math.max(1, Math.round(meta.sizeBytes / 1024)),
      role: 'player',
      scale: meta.defaultScale || 1.0,
      celShading: meta.celShading,
    });
    setStatusMsg(`保存済みモデル「${meta.name}」を 3D プレビューに表示しました`);
  };

  const handleGlbFileChange = async (e: React.ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportError('');
    if (file.size > 50 * 1024 * 1024) {
      setImportError('50MB 以下の .vrm / .glb / .gltf ファイルを選択してください');
      return;
    }

    setImportBusy(true);
    setStatusMsg(`「${file.name}」を読み込み・解析しています...`);
    try {
      const buffer = await file.arrayBuffer();
      const loaded = await parseGltfOrVrmArrayBuffer(getGltfLoader(), buffer.slice(0));
      const baseName = file.name.replace(/\.(vrm|glb|gltf)$/i, '').trim() || 'Imported Character';
      const saved = await saveModelAssetToLibrary({
        name: baseName,
        fileName: file.name,
        buffer,
        celShading: true,
        defaultScale: 1.0,
      });
      parsedModelCacheRef.current.set(saved.uri, loaded);
      setImportedGlb({
        id: saved.id,
        uri: saved.uri,
        name: saved.name,
        format: saved.format,
        sizeKb: Math.max(1, Math.round(saved.sizeBytes / 1024)),
        role: 'player',
        scale: saved.defaultScale,
        celShading: saved.celShading,
      });
      setStatusMsg(
        `「${saved.name}」を取り込み、内部ライブラリに保存しました（左の 3D プレビューで確認・配置できます）`
      );
      await refreshSavedModels();
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      setImportError(
        `モデルの読み込みに失敗しました（対応形式: .vrm / .glb / 単体 .gltf）。詳細: ${reason}`
      );
      setStatusMsg('');
    } finally {
      setImportBusy(false);
    }
  };

  const previewMountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rigRef = useRef<CharacterRig | null>(null);
  const externalPreviewRef = useRef<THREE.Group | null>(null);
  const externalMixerRef = useRef<THREE.AnimationMixer | null>(null);
  const animModeRef = useRef(animMode);
  animModeRef.current = animMode;
  const orbitRef = useRef({ yaw: 0.45, pitch: 0.22, dist: 3.9, dragging: false, lastX: 0, lastY: 0 });

  useEffect(() => {
    const handleKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  // 3D プレビュー WebGLRenderer セットアップ
  useEffect(() => {
    const mount = previewMountRef.current;
    if (!mount) return;

    const width = Math.max(260, mount.clientWidth || 340);
    const height = Math.max(280, mount.clientHeight || 380);

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 50);
    cameraRef.current = camera;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    rendererRef.current = renderer;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.96;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.setSize(width, height, false);
    mount.innerHTML = '';
    mount.appendChild(renderer.domElement);

    const amb = new THREE.AmbientLight('#e2ecff', 0.36);
    const hemi = new THREE.HemisphereLight('#dbeafe', '#475569', 0.42);
    const keyLight = new THREE.DirectionalLight('#fff7e6', 1.48);
    keyLight.position.set(3.5, 5.2, 4.4);
    const rimLight = new THREE.DirectionalLight('#7dd3fc', 0.48);
    rimLight.position.set(-4, 2.5, -3.5);
    scene.add(amb, hemi, keyLight, rimLight);

    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(1.15, 1.25, 0.14, 28),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.5, metalness: 0.3 })
    );
    pedestal.position.y = -1.07;
    scene.add(pedestal);

    const initialRig = buildCharacterRig(appearance, 2.0);
    rigRef.current = initialRig;
    scene.add(initialRig.root);

    let rafId = 0;
    let t = 0;
    let lastTs = performance.now();

    const tick = (now: number): void => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      t += dt;

      if (externalPreviewRef.current) {
        if (externalMixerRef.current) {
          externalMixerRef.current.update(dt);
        } else {
          // クリップが無い VRM / GLB も呼吸するように自然な待機揺れ
          externalPreviewRef.current.position.y = Math.sin(t * 2.1) * 0.025;
        }
      } else if (rigRef.current) {
        animateCharacterRig(rigRef.current, t, 0, 0, true, animModeRef.current);
      }

      const o = orbitRef.current;
      const cosP = Math.cos(o.pitch);
      camera.position.set(
        Math.sin(o.yaw) * cosP * o.dist,
        0.15 + Math.sin(o.pitch) * o.dist,
        Math.cos(o.yaw) * cosP * o.dist
      );
      camera.lookAt(0, 0.05, 0);
      renderer.render(scene, camera);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    let lastW = width;
    let lastH = height;
    let resizeRafId: number | null = null;
    const applyResize = (): void => {
      resizeRafId = null;
      const w = Math.max(1, Math.floor(mount.clientWidth));
      const h = Math.max(1, Math.floor(mount.clientHeight));
      if (w === lastW && h === lastH) return;
      lastW = w;
      lastH = h;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    const scheduleResize = (): void => {
      if (resizeRafId !== null) return;
      resizeRafId = requestAnimationFrame(applyResize);
    };
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(scheduleResize) : null;
    ro?.observe(mount);

    const parsedModelCache = parsedModelCacheRef.current;

    return () => {
      cancelAnimationFrame(rafId);
      if (resizeRafId !== null) {
        cancelAnimationFrame(resizeRafId);
        resizeRafId = null;
      }
      ro?.disconnect();
      if (externalMixerRef.current) {
        externalMixerRef.current.stopAllAction();
        externalMixerRef.current = null;
      }
      if (externalPreviewRef.current) {
        scene.remove(externalPreviewRef.current);
        disposeObjectDeep(externalPreviewRef.current);
        externalPreviewRef.current = null;
      }
      if (rigRef.current) {
        scene.remove(rigRef.current.root);
        disposePreviewRig(rigRef.current);
        rigRef.current = null;
      }
      for (const loaded of parsedModelCache.values()) {
        disposeObjectDeep(loaded.scene);
      }
      parsedModelCache.clear();
      pedestal.geometry.dispose();
      (pedestal.material as THREE.Material).dispose();
      renderer.dispose();
      rendererRef.current = null;
      cameraRef.current = null;
      sceneRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 外観変更時（外部モデル未選択時）にプロシージャルリグを再構築
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    if (rigRef.current) {
      scene.remove(rigRef.current.root);
      disposePreviewRig(rigRef.current);
      rigRef.current = null;
    }
    if (!importedGlb) {
      const nextRig = buildCharacterRig(appearance, 2.0);
      rigRef.current = nextRig;
      scene.add(nextRig.root);
    }
  }, [appearance, importedGlb]);

  // 取り込みモデル選択・セルシェーディング切替時に 3D プレビューへ即座に反映
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;

    const clearExternalPreview = (): void => {
      if (externalMixerRef.current) {
        externalMixerRef.current.stopAllAction();
        externalMixerRef.current = null;
      }
      if (externalPreviewRef.current) {
        scene.remove(externalPreviewRef.current);
        disposeObjectDeep(externalPreviewRef.current);
        externalPreviewRef.current = null;
      }
    };

    if (!importedGlb) {
      clearExternalPreview();
      return;
    }

    let cancelled = false;
    const mountPreview = async (): Promise<void> => {
      try {
        let loaded = parsedModelCacheRef.current.get(importedGlb.uri);
        if (!loaded) {
          loaded = await loadGltfOrVrmFromUrl(getGltfLoader(), importedGlb.uri);
          if (cancelled) {
            disposeObjectDeep(loaded.scene);
            return;
          }
          parsedModelCacheRef.current.set(importedGlb.uri, loaded);
        }
        if (cancelled) return;

        clearExternalPreview();
        const cloned = SkeletonUtils.clone(loaded.scene);
        const normalized = wrapAndNormalizeExternalModel(cloned, 2.0, {
          isVrm0: loaded.isVrm0,
        });
        if (importedGlb.celShading) {
          applyCelShadingToObject3D(normalized, {
            disposeOldMaterials: false,
            markOwnedCelAssets: true,
          });
        }
        externalPreviewRef.current = normalized;
        scene.add(normalized);

        if (loaded.animations.length > 0) {
          const mixer = new THREE.AnimationMixer(cloned);
          mixer.clipAction(loaded.animations[0]).play();
          externalMixerRef.current = mixer;
        }

        // サムネイル未保存なら 1 フレーム描画して自動保存
        const meta = savedModels.find((m) => m.id === importedGlb.id);
        if (meta && !meta.thumbnailDataUrl && rendererRef.current && cameraRef.current) {
          cameraRef.current.position.set(0.35, 0.35, 3.6);
          cameraRef.current.lookAt(0, 0.08, 0);
          rendererRef.current.render(scene, cameraRef.current);
          try {
            const thumb = rendererRef.current.domElement.toDataURL('image/png');
            if (thumb && thumb.length < 300_000) {
              void updateModelAssetMeta(importedGlb.id, { thumbnailDataUrl: thumb });
            }
          } catch {
            // ignore thumbnail capture failures
          }
        }
      } catch (err) {
        if (!cancelled) {
          const reason = err instanceof Error ? err.message : String(err);
          setImportError(`3D プレビューの表示に失敗しました: ${reason}`);
        }
      }
    };

    void mountPreview();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [importedGlb?.uri, importedGlb?.celShading]);

  const updateField = <K extends keyof CharacterAppearance>(
    key: K,
    value: CharacterAppearance[K]
  ): void => {
    setAppearance((prev) => ({ ...prev, [key]: value }));
  };

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9100,
        background: 'rgba(2, 6, 23, 0.8)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 'max(8px, env(safe-area-inset-top)) max(8px, env(safe-area-inset-right)) max(8px, env(safe-area-inset-bottom)) max(8px, env(safe-area-inset-left))',
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: 'min(1040px, 100%)',
          maxHeight: '100%',
          background: '#111827',
          border: '1px solid #38bdf8',
          borderRadius: 12,
          boxShadow: '0 24px 60px rgba(0,0,0,0.65)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          color: '#f1f5f9',
        }}
      >
        {/* ヘッダー */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 8,
            flexWrap: 'wrap',
            padding: '10px 12px',
            background: '#0b1120',
            borderBottom: '1px solid #1e293b',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', minWidth: 0 }}>
            <strong style={{ fontSize: 16, color: '#38bdf8', whiteSpace: 'nowrap' }}>🧑 Character Studio</strong>
          </div>
          <button type="button" style={btnStyle()} onClick={onClose}>
            ✕ 閉じる
          </button>
        </div>

        {/* 本体（左: 3D プレビュー / 右: カスタマイズ） */}
        <div style={{ flex: 1, minHeight: 0, display: 'flex', overflowY: 'auto', overflowX: 'hidden', flexWrap: 'wrap' }}>
          {/* 左: 3D プレビュー */}
          <div
            style={{
              flex: '1 1 320px',
              minHeight: 240,
              background: 'radial-gradient(circle at 50% 35%, #1e293b 0%, #090d16 100%)',
              borderRight: '1px solid #1e293b',
              borderBottom: '1px solid #1e293b',
              display: 'flex',
              flexDirection: 'column',
              padding: 10,
              gap: 8,
            }}
          >
            <div
              ref={previewMountRef}
              onPointerDown={(e) => {
                orbitRef.current.dragging = true;
                orbitRef.current.lastX = e.clientX;
                orbitRef.current.lastY = e.clientY;
                e.currentTarget.setPointerCapture(e.pointerId);
              }}
              onPointerMove={(e) => {
                if (!orbitRef.current.dragging) return;
                const dx = e.clientX - orbitRef.current.lastX;
                const dy = e.clientY - orbitRef.current.lastY;
                orbitRef.current.lastX = e.clientX;
                orbitRef.current.lastY = e.clientY;
                orbitRef.current.yaw -= dx * 0.012;
                orbitRef.current.pitch = Math.max(
                  -0.35,
                  Math.min(0.85, orbitRef.current.pitch + dy * 0.01)
                );
              }}
              onPointerUp={(e) => {
                orbitRef.current.dragging = false;
                if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                  e.currentTarget.releasePointerCapture(e.pointerId);
                }
              }}
              onWheel={(e) => {
                orbitRef.current.dist = Math.max(
                  2.4,
                  Math.min(6.0, orbitRef.current.dist + e.deltaY * 0.0025)
                );
              }}
              style={{
                flex: 1,
                minHeight: 280,
                cursor: 'grab',
                borderRadius: 8,
                overflow: 'hidden',
              }}
              title="ドラッグで回転 / ホイールでズーム"
            />
            {importedGlb ? (
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 12, color: '#7dd3fc', fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  📦 外部モデル表示中: {importedGlb.name}
                </span>
                <button
                  type="button"
                  style={btnStyle(false)}
                  onClick={() => setImportedGlb(null)}
                >
                  ↩ 内蔵キャラに戻る
                </button>
              </div>
            ) : (
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', gap: 4 }}>
                  {(
                    [
                      ['idle', '待機'],
                      ['walk', '歩行'],
                      ['run', 'ダッシュ'],
                      ['jump', 'ジャンプ'],
                    ] as const
                  ).map(([mode, label]) => (
                    <button
                      key={mode}
                      type="button"
                      style={btnStyle(animMode === mode)}
                      onClick={() => setAnimMode(mode)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  style={btnStyle()}
                  onClick={() => setAppearance(createRandomCharacterAppearance())}
                >
                  🎲 ランダム
                </button>
              </div>
            )}
          </div>

          {/* 右: パラメータ編集 */}
          <div
            style={{
              flex: '1.25 1 420px',
              overflowY: 'auto',
              padding: 14,
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
            }}
          >
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 13, color: '#cbd5e1' }}>
              キャラクター名
              <input
                type="text"
                style={inputStyle}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </label>

            <div>
              <div style={{ fontSize: 12.5, fontWeight: 700, color: '#94a3b8', marginBottom: 6 }}>
                体型（プロポーション）＆ セル調描画
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(105px, 1fr))', gap: 6 }}>
                {(
                  [
                    ['anime', '✨ アニメ調'],
                    ['blocky', '🧱 ブロック調'],
                    ['chibi', '🎩 3頭身'],
                    ['heroic', '⚔️ 8頭身'],
                    ['beast', '🦖 怪獣・恐竜'],
                    ['animal', '🐑 動物'],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    style={{
                      ...btnStyle((appearance.proportions ?? 'blocky') === val),
                      padding: '8px 10px',
                    }}
                    onClick={() => {
                      setImportedGlb(null);
                      setAppearance((prev) => ({
                        ...prev,
                        proportions: val,
                        celShading: val === 'anime' ? true : prev.celShading,
                      }));
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div
                style={{
                  marginTop: 6,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  padding: '6px 10px',
                  borderRadius: 7,
                  background: appearance.celShading ? 'rgba(56, 189, 248, 0.14)' : 'rgba(15, 23, 42, 0.55)',
                  border: `1px solid ${appearance.celShading ? 'rgba(56, 189, 248, 0.55)' : '#334155'}`,
                }}
              >
                <span style={{ fontSize: 12, color: '#e2e8f0' }}>
                  🎨 トゥーン陰影＆輪郭線（他の体型でもアニメ調にできます）
                </span>
                <button
                  type="button"
                  style={{
                    ...btnStyle(Boolean(appearance.celShading)),
                    padding: '4px 10px',
                    fontSize: 11.5,
                    whiteSpace: 'nowrap',
                  }}
                  onClick={() => updateField('celShading', !appearance.celShading)}
                >
                  {appearance.celShading ? 'ON' : 'OFF'}
                </button>
              </div>
              <div
                style={{
                  marginTop: 6,
                  padding: '7px 10px',
                  borderRadius: 7,
                  background: 'rgba(15, 23, 42, 0.55)',
                  border: '1px solid rgba(56, 189, 248, 0.25)',
                  fontSize: 11.5,
                  color: '#94a3b8',
                  lineHeight: 1.4,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  flexWrap: 'wrap',
                }}
              >
                <span>
                  💡 VRoid などの外部 3D モデル（.vrm / .glb / .gltf）を取り込むと内部に保存され、左の 3D プレビューで即確認＆何度でも再利用できます（50MB以下）。
                </span>
                {onImportGlbModel && (
                  <>
                    <input
                      ref={glbInputRef}
                      type="file"
                      accept=".vrm,.glb,.gltf,model/gltf-binary,model/gltf+json,application/octet-stream"
                      style={{ display: 'none' }}
                      onChange={(e) => {
                        void handleGlbFileChange(e);
                      }}
                    />
                    <button
                      type="button"
                      disabled={importBusy}
                      style={{
                        ...btnStyle(false),
                        borderColor: '#38bdf8',
                        color: '#e0f2fe',
                        background: 'rgba(2, 132, 199, 0.28)',
                        padding: '5px 10px',
                        fontSize: 11.5,
                        whiteSpace: 'nowrap',
                        opacity: importBusy ? 0.6 : 1,
                      }}
                      onClick={() => glbInputRef.current?.click()}
                    >
                      {importBusy ? '⏳ 読み込み中...' : '📥 .vrm / .glb / .gltf を取り込む'}
                    </button>
                  </>
                )}
              </div>
              {importError && (
                <div
                  style={{
                    marginTop: 6,
                    padding: '7px 10px',
                    borderRadius: 7,
                    background: 'rgba(127, 29, 29, 0.45)',
                    border: '1px solid rgba(248, 113, 113, 0.65)',
                    color: '#fecaca',
                    fontSize: 12,
                    fontWeight: 600,
                  }}
                >
                  ⚠️ {importError}
                </div>
              )}
              {statusMsg && !importError && (
                <div
                  style={{
                    marginTop: 6,
                    padding: '6px 10px',
                    borderRadius: 7,
                    background: 'rgba(6, 78, 59, 0.4)',
                    border: '1px solid rgba(52, 211, 153, 0.45)',
                    color: '#6ee7b7',
                    fontSize: 12,
                    fontWeight: 600,
                  }}
                >
                  ✅ {statusMsg}
                </div>
              )}
              {savedModels.length > 0 && (
                <div
                  style={{
                    marginTop: 8,
                    padding: '8px 10px',
                    borderRadius: 8,
                    background: 'rgba(15, 23, 42, 0.72)',
                    border: '1px solid #334155',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                  }}
                >
                  <div style={{ fontSize: 12, fontWeight: 700, color: '#7dd3fc' }}>
                    📦 保存済み 3D モデル（{savedModels.length}件・クリックで再利用）
                  </div>
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fill, minmax(136px, 1fr))',
                      gap: 6,
                      maxHeight: 165,
                      overflowY: 'auto',
                    }}
                  >
                    {savedModels.map((item) => {
                      const active = importedGlb?.id === item.id;
                      const sizeLabel =
                        item.sizeBytes >= 1024 * 1024
                          ? `${(item.sizeBytes / (1024 * 1024)).toFixed(1)} MB`
                          : `${Math.max(1, Math.round(item.sizeBytes / 1024))} KB`;
                      return (
                        <div
                          key={item.id}
                          style={{
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 4,
                            padding: 6,
                            borderRadius: 7,
                            border: `1px solid ${active ? '#38bdf8' : '#334155'}`,
                            background: active ? 'rgba(12, 74, 110, 0.48)' : '#0b1120',
                            cursor: 'pointer',
                          }}
                          onClick={() => handleSelectSavedModel(item)}
                        >
                          <div
                            style={{
                              height: 62,
                              borderRadius: 5,
                              background: 'radial-gradient(circle at 50% 40%, #1e293b 0%, #090d16 100%)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              overflow: 'hidden',
                              position: 'relative',
                            }}
                          >
                            {item.thumbnailDataUrl ? (
                              <img
                                src={item.thumbnailDataUrl}
                                alt={item.name}
                                style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                              />
                            ) : (
                              <span style={{ fontSize: 12, fontWeight: 700, color: '#94a3b8' }}>
                                {item.format.toUpperCase()}
                              </span>
                            )}
                            <button
                              type="button"
                              title="ライブラリから削除"
                              style={{
                                position: 'absolute',
                                top: 3,
                                right: 3,
                                border: '1px solid rgba(248, 113, 113, 0.5)',
                                background: 'rgba(15, 23, 42, 0.85)',
                                color: '#fca5a5',
                                borderRadius: 4,
                                fontSize: 10,
                                padding: '1px 5px',
                                cursor: 'pointer',
                              }}
                              onClick={(ev) => {
                                ev.stopPropagation();
                                void deleteModelAssetFromLibrary(item.id).then(() => {
                                  parsedModelCacheRef.current.delete(item.uri);
                                  if (importedGlb?.id === item.id) {
                                    setImportedGlb(null);
                                  }
                                });
                              }}
                            >
                              ✕
                            </button>
                          </div>
                          <div
                            style={{
                              fontSize: 11.5,
                              fontWeight: 700,
                              color: '#f1f5f9',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                            title={item.name}
                          >
                            {item.name}
                          </div>
                          <div style={{ fontSize: 10.5, color: '#94a3b8' }}>
                            {item.format.toUpperCase()} · {sizeLabel}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
              {importedGlb && onImportGlbModel && (
                <div
                  style={{
                    marginTop: 6,
                    padding: '9px 10px',
                    borderRadius: 8,
                    background: 'rgba(12, 74, 110, 0.28)',
                    border: '1px solid rgba(56, 189, 248, 0.5)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 7,
                    fontSize: 12,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <strong style={{ color: '#e0f2fe', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      📦 {importedGlb.name}
                    </strong>
                    <span style={{ color: '#7dd3fc', fontSize: 11, whiteSpace: 'nowrap' }}>
                      {importedGlb.format.toUpperCase()} ·{' '}
                      {importedGlb.sizeKb >= 1024
                        ? `${(importedGlb.sizeKb / 1024).toFixed(1)} MB`
                        : `${importedGlb.sizeKb} KB`}
                    </span>
                  </div>
                  <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                    {(
                      [
                        ['player', '🎮 操作キャラ'],
                        ['npc', '🧍 NPC'],
                        ['prop', '📦 装飾'],
                      ] as const
                    ).map(([roleKey, roleLabel]) => (
                      <button
                        key={roleKey}
                        type="button"
                        style={{
                          ...btnStyle(importedGlb.role === roleKey),
                          padding: '4px 8px',
                          fontSize: 11.5,
                        }}
                        onClick={() => setImportedGlb((prev) => (prev ? { ...prev, role: roleKey } : null))}
                      >
                        {roleLabel}
                      </button>
                    ))}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <span style={{ fontSize: 11.5, color: '#e0f2fe' }}>
                      🎨 アニメ調（セル陰影＆輪郭線）
                    </span>
                    <button
                      type="button"
                      style={{
                        ...btnStyle(importedGlb.celShading),
                        padding: '4px 10px',
                        fontSize: 11.5,
                        whiteSpace: 'nowrap',
                      }}
                      onClick={() => {
                        const nextCel = !importedGlb.celShading;
                        setImportedGlb((prev) => (prev ? { ...prev, celShading: nextCel } : null));
                        void updateModelAssetMeta(importedGlb.id, { celShading: nextCel });
                      }}
                    >
                      {importedGlb.celShading ? 'ON' : 'OFF'}
                    </button>
                  </div>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#cbd5e1', fontSize: 11.5 }}>
                    <span style={{ whiteSpace: 'nowrap' }}>サイズ: {importedGlb.scale.toFixed(1)}x</span>
                    <input
                      type="range"
                      min={0.4}
                      max={3.0}
                      step={0.1}
                      value={importedGlb.scale}
                      onChange={(e) => {
                        const scale = Number(e.target.value);
                        setImportedGlb((prev) => (prev ? { ...prev, scale } : null));
                        void updateModelAssetMeta(importedGlb.id, { defaultScale: scale });
                      }}
                      style={{ flex: 1 }}
                    />
                  </label>
                  <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      style={{ ...btnStyle(false), padding: '5px 10px', fontSize: 11.5 }}
                      onClick={() => setImportedGlb(null)}
                    >
                      プレビューを閉じる
                    </button>
                    {targetEntityId && onApplyModelToEntity && (
                      <button
                        type="button"
                        style={{
                          ...btnStyle(true),
                          padding: '5px 12px',
                          fontSize: 11.5,
                          background: '#0369a1',
                          borderColor: '#38bdf8',
                          color: '#ffffff',
                        }}
                        onClick={() => {
                          onApplyModelToEntity(targetEntityId, importedGlb.name, importedGlb.uri, {
                            scale: importedGlb.scale,
                            celShading: importedGlb.celShading,
                          });
                          setImportedGlb(null);
                        }}
                      >
                        ✅ 選択中キャラに適用
                      </button>
                    )}
                    <button
                      type="button"
                      style={{
                        ...btnStyle(true),
                        padding: '5px 12px',
                        fontSize: 11.5,
                        background: '#047857',
                        borderColor: '#10b981',
                        color: '#ffffff',
                      }}
                      onClick={() => {
                        onImportGlbModel(importedGlb.name, importedGlb.uri, {
                          role: importedGlb.role,
                          scale: importedGlb.scale,
                          celShading: importedGlb.celShading,
                        });
                        setImportedGlb(null);
                      }}
                    >
                      ✨ シーンに配置
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div>
              <div style={{ fontSize: 12.5, fontWeight: 700, color: '#94a3b8', marginBottom: 6 }}>
                プリセットベース
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 6 }}>
                {CHARACTER_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    style={{
                      ...btnStyle(!importedGlb && appearance.presetId === preset.id),
                      textAlign: 'left',
                      padding: '7px 9px',
                    }}
                    title={preset.description}
                    onClick={() => {
                      setImportedGlb(null);
                      setAppearance(normalizeCharacterAppearance(preset.appearance));
                      if (!targetEntityId) setName(preset.label);
                    }}
                  >
                    {preset.emoji} {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12.5, color: '#cbd5e1' }}>
                表情 (Face)
                <select
                  style={inputStyle}
                  value={appearance.faceStyle}
                  onChange={(e) => updateField('faceStyle', e.target.value as CharacterFaceStyle)}
                >
                  {FACE_OPTIONS.map(([val, label]) => (
                    <option key={val} value={val}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>

              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12.5, color: '#cbd5e1' }}>
                帽子 / 頭 (Hat)
                <select
                  style={inputStyle}
                  value={appearance.hatStyle}
                  onChange={(e) => updateField('hatStyle', e.target.value as CharacterHatStyle)}
                >
                  {HAT_OPTIONS.map(([val, label]) => (
                    <option key={val} value={val}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>

              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12.5, color: '#cbd5e1' }}>
                装備 (Accessory)
                <select
                  style={inputStyle}
                  value={appearance.accessory}
                  onChange={(e) => updateField('accessory', e.target.value as CharacterAccessoryStyle)}
                >
                  {ACCESSORY_OPTIONS.map(([val, label]) => (
                    <option key={val} value={val}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div>
              <div style={{ fontSize: 12.5, fontWeight: 700, color: '#94a3b8', marginBottom: 6 }}>
                カラーカスタマイズ
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 8 }}>
                {(
                  [
                    ['skinColor', '肌'],
                    ['shirtColor', '服 / メイン'],
                    ['pantsColor', 'ズボン'],
                    ['shoeColor', 'くつ'],
                    ['hairColor', 'かみ'],
                    ['accentColor', '装備/アクセント'],
                    ['eyeColor', 'ひとみ'],
                  ] as const
                ).map(([key, label]) => (
                  <label
                    key={key}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 3,
                      fontSize: 12,
                      color: '#cbd5e1',
                    }}
                  >
                    {label}
                    <input
                      type="color"
                      value={appearance[key]}
                      onChange={(e) => updateField(key, e.target.value)}
                      style={{ ...inputStyle, padding: 2, height: 30, cursor: 'pointer' }}
                    />
                  </label>
                ))}
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 10 }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: '#cbd5e1' }}>
                頭の大きさ ({appearance.headScale.toFixed(2)})
                <input
                  type="range"
                  min={0.75}
                  max={1.45}
                  step={0.05}
                  value={appearance.headScale}
                  onChange={(e) => updateField('headScale', Number(e.target.value))}
                />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: '#cbd5e1' }}>
                体の太さ ({appearance.bodyWidth.toFixed(2)})
                <input
                  type="range"
                  min={0.75}
                  max={1.35}
                  step={0.05}
                  value={appearance.bodyWidth}
                  onChange={(e) => updateField('bodyWidth', Number(e.target.value))}
                />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: '#cbd5e1' }}>
                手足の長さ ({appearance.limbLength.toFixed(2)})
                <input
                  type="range"
                  min={0.8}
                  max={1.35}
                  step={0.05}
                  value={appearance.limbLength}
                  onChange={(e) => updateField('limbLength', Number(e.target.value))}
                />
              </label>
            </div>

            {statusMsg && (
              <div style={{ fontSize: 13, color: '#34d399', fontWeight: 600 }}>{statusMsg}</div>
            )}
          </div>
        </div>

        {/* フッターアクション */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 8,
            flexWrap: 'wrap',
            padding: '10px 16px',
            background: '#0b1120',
            borderTop: '1px solid #1e293b',
          }}
        >
          <button
            type="button"
            style={btnStyle()}
            onClick={() => {
              const finalName = name.trim() || 'Character';
              onSavePrefab(finalName, appearance);
              setStatusMsg(`Prefab「${finalName}」として保存しました！（World タブから何度でも配置できます）`);
            }}
          >
            ★ Prefab に保存
          </button>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {importedGlb ? (
              <>
                {targetEntityId && onApplyModelToEntity && (
                  <button
                    type="button"
                    style={{ ...btnStyle(true), background: '#0369a1', borderColor: '#38bdf8' }}
                    onClick={() =>
                      onApplyModelToEntity(
                        targetEntityId,
                        importedGlb.name.trim() || '3D Model',
                        importedGlb.uri,
                        { scale: importedGlb.scale, celShading: importedGlb.celShading }
                      )
                    }
                  >
                    ✅ この 3D モデルを選択中オブジェクトに適用
                  </button>
                )}
                {onImportGlbModel && (
                  <>
                    <button
                      type="button"
                      style={{ ...btnStyle(true), background: '#047857', borderColor: '#10b981' }}
                      onClick={() =>
                        onImportGlbModel(
                          importedGlb.name.trim() || '3D Player',
                          importedGlb.uri,
                          {
                            role: 'player',
                            scale: importedGlb.scale,
                            celShading: importedGlb.celShading,
                          }
                        )
                      }
                    >
                      🧑 この 3D モデルをプレイヤーとして配置
                    </button>
                    <button
                      type="button"
                      style={{ ...btnStyle(true), background: '#6d28d9', borderColor: '#a855f7' }}
                      onClick={() =>
                        onImportGlbModel(
                          importedGlb.name.trim() || '3D NPC',
                          importedGlb.uri,
                          {
                            role: 'npc',
                            scale: importedGlb.scale,
                            celShading: importedGlb.celShading,
                          }
                        )
                      }
                    >
                      🤖 この 3D モデルを NPC / 敵として配置
                    </button>
                  </>
                )}
              </>
            ) : (
              <>
                {targetEntityId && onApplyToEntity && (
                  <button
                    type="button"
                    style={{ ...btnStyle(true), background: '#0369a1', borderColor: '#38bdf8' }}
                    onClick={() =>
                      onApplyToEntity(targetEntityId, name.trim() || 'Character', appearance)
                    }
                  >
                    ✅ 選択中オブジェクトに適用
                  </button>
                )}
                <button
                  type="button"
                  style={{ ...btnStyle(true), background: '#047857', borderColor: '#10b981' }}
                  onClick={() => onSpawnCharacter('player', name.trim() || 'Player', appearance)}
                >
                  🧑 プレイヤーとして配置
                </button>
                <button
                  type="button"
                  style={{ ...btnStyle(true), background: '#6d28d9', borderColor: '#a855f7' }}
                  onClick={() => onSpawnCharacter('npc', name.trim() || 'NPC', appearance)}
                >
                  🤖 NPC / 敵として配置
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
