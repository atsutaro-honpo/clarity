import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  animateCharacterRig,
  buildCharacterRig,
  CHARACTER_PRESETS,
  createRandomCharacterAppearance,
  DEFAULT_CHARACTER_APPEARANCE,
  disposeCharacterRig,
  normalizeCharacterAppearance,
  type CharacterAccessoryStyle,
  type CharacterAnimPreviewMode,
  type CharacterAppearance,
  type CharacterFaceStyle,
  type CharacterHatStyle,
  type CharacterRig,
} from '../engine';

export interface CharacterStudioModalProps {
  initialName?: string;
  initialAppearance?: CharacterAppearance;
  targetEntityId?: string | null;
  onApplyToEntity?: (entityId: string, name: string, appearance: CharacterAppearance) => void;
  onSpawnCharacter: (role: 'player' | 'npc', name: string, appearance: CharacterAppearance) => void;
  onSavePrefab: (name: string, appearance: CharacterAppearance) => void;
  onImportGlbModel?: (
    name: string,
    dataUrl: string,
    options?: { role: 'player' | 'npc' | 'prop'; scale: number }
  ) => void;
  onClose: () => void;
}

const FACE_OPTIONS: ReadonlyArray<readonly [CharacterFaceStyle, string]> = [
  ['smile', 'にっこり (Smile)'],
  ['determined', 'きりっと (Hero)'],
  ['cute', 'かわいい (Cute)'],
  ['visor', 'サイバー (Visor)'],
  ['cyclops', 'ひとつ目 (Cyclops)'],
  ['cat', 'ネコ顔 (Cat)'],
  ['skull', 'がいこつ (Skull)'],
];

const HAT_OPTIONS: ReadonlyArray<readonly [CharacterHatStyle, string]> = [
  ['none', 'なし (髪のみ)'],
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
  ['cape', 'マント'],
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

export const CharacterStudioModal: React.FC<CharacterStudioModalProps> = ({
  initialName = 'Hero Character',
  initialAppearance,
  targetEntityId,
  onApplyToEntity,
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
  const [importedGlb, setImportedGlb] = useState<{
    name: string;
    dataUrl: string;
    sizeKb: number;
    role: 'player' | 'npc' | 'prop';
    scale: number;
  } | null>(null);
  const glbInputRef = useRef<HTMLInputElement | null>(null);

  const handleGlbFileChange = (e: React.ChangeEvent<HTMLInputElement>): void => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !onImportGlbModel) return;
    if (file.size > 15 * 1024 * 1024) {
      setStatusMsg('15MB 以下の .glb / .gltf ファイルを選択してください');
      return;
    }
    const baseName = file.name.replace(/\.(glb|gltf)$/i, '').trim() || 'Imported Character';
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImportedGlb({
          name: baseName,
          dataUrl: reader.result,
          sizeKb: Math.max(1, Math.round(file.size / 1024)),
          role: 'player',
          scale: 1.0,
        });
        setStatusMsg(`「${baseName}」を読み込みました（役割とサイズを選んで配置）`);
      }
    };
    reader.onerror = () => {
      setStatusMsg('モデルの読み込みに失敗しました');
    };
    reader.readAsDataURL(file);
  };

  const previewMountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const rigRef = useRef<CharacterRig | null>(null);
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
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setSize(width, height);
    mount.innerHTML = '';
    mount.appendChild(renderer.domElement);

    const amb = new THREE.AmbientLight('#e0f2fe', 0.65);
    const hemi = new THREE.HemisphereLight('#bae6fd', '#86efac', 0.68);
    const keyLight = new THREE.DirectionalLight('#fff6d6', 1.75);
    keyLight.position.set(3.5, 5.5, 4.2);
    const rimLight = new THREE.DirectionalLight('#38bdf8', 0.85);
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

      if (rigRef.current) {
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

    const onResize = (): void => {
      const w = Math.max(200, mount.clientWidth);
      const h = Math.max(200, mount.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(onResize) : null;
    ro?.observe(mount);

    return () => {
      cancelAnimationFrame(rafId);
      ro?.disconnect();
      if (rigRef.current) {
        scene.remove(rigRef.current.root);
        disposePreviewRig(rigRef.current);
        rigRef.current = null;
      }
      pedestal.geometry.dispose();
      (pedestal.material as THREE.Material).dispose();
      renderer.dispose();
      sceneRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 外観変更時にリグを再構築
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    if (rigRef.current) {
      scene.remove(rigRef.current.root);
      disposePreviewRig(rigRef.current);
    }
    const nextRig = buildCharacterRig(appearance, 2.0);
    rigRef.current = nextRig;
    scene.add(nextRig.root);
  }, [appearance]);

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
                体型（プロポーション）
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(105px, 1fr))', gap: 6 }}>
                {(
                  [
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
                    onClick={() => updateField('proportions', val)}
                  >
                    {label}
                  </button>
                ))}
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
                  💡 よりリアルな 3D モデル（.glb / .gltf）をそのまま読み込めます（15MB以下推奨）。
                </span>
                {onImportGlbModel && (
                  <>
                    <input
                      ref={glbInputRef}
                      type="file"
                      accept=".glb,.gltf"
                      style={{ display: 'none' }}
                      onChange={handleGlbFileChange}
                    />
                    <button
                      type="button"
                      style={{
                        ...btnStyle(false),
                        borderColor: '#38bdf8',
                        color: '#e0f2fe',
                        background: 'rgba(2, 132, 199, 0.28)',
                        padding: '5px 10px',
                        fontSize: 11.5,
                        whiteSpace: 'nowrap',
                      }}
                      onClick={() => glbInputRef.current?.click()}
                    >
                      📥 .glb / .gltf を取り込む
                    </button>
                  </>
                )}
              </div>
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
                      }}
                      style={{ flex: 1 }}
                    />
                  </label>
                  <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                    <button
                      type="button"
                      style={{ ...btnStyle(false), padding: '5px 10px', fontSize: 11.5 }}
                      onClick={() => setImportedGlb(null)}
                    >
                      キャンセル
                    </button>
                    <button
                      type="button"
                      style={{
                        ...btnStyle(true),
                        padding: '5px 12px',
                        fontSize: 11.5,
                        background: '#0284c7',
                        borderColor: '#38bdf8',
                        color: '#ffffff',
                      }}
                      onClick={() => {
                        onImportGlbModel(importedGlb.name, importedGlb.dataUrl, {
                          role: importedGlb.role,
                          scale: importedGlb.scale,
                        });
                        setImportedGlb(null);
                      }}
                    >
                      シーンに配置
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
                      ...btnStyle(appearance.presetId === preset.id),
                      textAlign: 'left',
                      padding: '7px 9px',
                    }}
                    title={preset.description}
                    onClick={() => {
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
            {targetEntityId && onApplyToEntity && (
              <button
                type="button"
                style={{ ...btnStyle(true), background: '#0369a1', borderColor: '#38bdf8' }}
                onClick={() => onApplyToEntity(targetEntityId, name.trim() || 'Character', appearance)}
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
          </div>
        </div>
      </div>
    </div>
  );
};
