import type React from 'react';
import type {
  GameEngine,
  RuntimePlaytestResult,
  SceneDiffReport,
  SceneJSON,
} from '../../engine';
import type { VisualInspectionResult } from '../../utils/aiByokClient';

export type AIStudioTab = 'builder' | 'mcp' | 'spec';
export type AIBuilderMode = 'new' | 'remix' | 'scoped_remix';

export interface AIChatTurn {
  id: string;
  turnNumber: number;
  timestamp: number;
  userPrompt: string;
  mode: AIBuilderMode;
  status: 'applied' | 'preview' | 'error';
  attempts: number;
  summaryJa: string;
  diff?: SceneDiffReport;
  playtest?: RuntimePlaytestResult;
  visualInspection?: VisualInspectionResult;
  beforeScene?: SceneJSON;
  afterScene?: SceneJSON;
  rawJson?: string;
  error?: string;
}

export const SCOPED_REMIX_QUICK_CHIPS: ReadonlyArray<{ label: string; prompt: string }> = [
  {
    label: '✨ 見た目・色を豪華に',
    prompt: 'このエンティティの見た目・色・マテリアルをより立体感と存在感のあるスタイルにアップグレードして',
  },
  {
    label: '🐍 Python で浮遊/回転演出',
    prompt: 'このエンティティに Python スクリプトを追加し、滑らかに上下浮遊しながらゆっくり回転させて',
  },
  {
    label: '🦖 恐竜(trex)に差し替え',
    prompt: 'このエンティティの見た目を characterPreset: "trex" に変更し、存在感のあるサイズに調整して',
  },
  {
    label: '⚡ 移動・ジャンプを強化',
    prompt: 'このエンティティの移動速度・ジャンプ力・当たり判定をキビキビ操作しやすい値に調整して',
  },
];

export const CHAT_FOLLOWUP_QUICK_CHIPS: ReadonlyArray<{ label: string; prompt: string }> = [
  {
    label: '⚔️ もう少し敵を強く',
    prompt: 'もう少し敵を強くして緊張感を上げて（移動速度アップや巡回・追跡の強化、または敵を1体追加）',
  },
  {
    label: '🪙 コイン・ギミック追加',
    prompt: 'コインとジャンプ台を追加して探索とアクションの楽しさを増やして',
  },
  {
    label: '🌅 空・ライティング・BGM変更',
    prompt: '夕焼けまたは夜空のドラマチックな雰囲気と合う BGM に変えて',
  },
  {
    label: '🎮 操作しやすく調整',
    prompt: '足場を少し広げてプレイヤーのジャンプ力と移動速度を遊びやすく調整して',
  },
];

export const DEFAULT_MCP_URL = 'ws://127.0.0.1:4175';

export function readInitialMcpField(key: 'url' | 'token'): string {
  try {
    if (typeof window === 'undefined') return key === 'url' ? DEFAULT_MCP_URL : '';
    const raw = window.sessionStorage.getItem('clarity_mcp_session_v1');
    if (!raw) return key === 'url' ? DEFAULT_MCP_URL : '';
    const parsed = JSON.parse(raw) as { url?: unknown; token?: unknown };
    if (key === 'url' && typeof parsed.url === 'string' && parsed.url.trim()) {
      return parsed.url.trim();
    }
    if (key === 'token' && typeof parsed.token === 'string') {
      return parsed.token;
    }
  } catch {
    // ignore storage errors
  }
  return key === 'url' ? DEFAULT_MCP_URL : '';
}

export function writeClipboardOrFallback(text: string, onDone: (ok: boolean) => void): void {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(text).then(
      () => onDone(true),
      () => onDone(false)
    );
  } else {
    onDone(false);
  }
}

export function createCardStyle(isMobile: boolean): React.CSSProperties {
  return {
    background: 'rgba(15, 23, 42, 0.78)',
    border: '1px solid rgba(148, 163, 184, 0.22)',
    borderRadius: 12,
    padding: isMobile ? 11 : 14,
  };
}

export function createActionBtnStyle(
  isMobile: boolean,
  busy: boolean,
  bg: string,
  border: string,
  color = '#ffffff'
): React.CSSProperties {
  return {
    padding: isMobile ? '9px 11px' : '9px 14px',
    borderRadius: 9,
    border: `1px solid ${border}`,
    background: bg,
    color,
    fontSize: isMobile ? 12 : 13,
    fontWeight: 700,
    cursor: busy ? 'wait' : 'pointer',
    opacity: busy ? 0.65 : 1,
    whiteSpace: 'nowrap',
  };
}

export function applyVisualsToEngine(
  engine: GameEngine,
  visuals?: Record<string, unknown>
): void {
  if (!visuals) return;
  if (typeof visuals.bloomEnabled === 'boolean') {
    engine.setBloomEnabled(visuals.bloomEnabled);
  }
  if (typeof visuals.realisticWater === 'boolean') {
    engine.setRealisticWater(visuals.realisticWater);
  }
  if (typeof visuals.realisticEnvironment === 'boolean') {
    engine.setRealisticEnvironment(visuals.realisticEnvironment);
  }
  const skyPatch: { cloudScale?: number; sunGlowScale?: number } = {};
  if (typeof visuals.cloudScale === 'number' && Number.isFinite(visuals.cloudScale)) {
    skyPatch.cloudScale = Math.max(0, Math.min(3, visuals.cloudScale));
  }
  if (typeof visuals.sunGlowScale === 'number' && Number.isFinite(visuals.sunGlowScale)) {
    skyPatch.sunGlowScale = Math.max(0, Math.min(3, visuals.sunGlowScale));
  }
  if (Object.keys(skyPatch).length > 0) {
    engine.setSkyShaderLab(skyPatch);
  }
  const waterPatch: { waveScale?: number; fresnelScale?: number } = {};
  if (typeof visuals.waveScale === 'number' && Number.isFinite(visuals.waveScale)) {
    waterPatch.waveScale = Math.max(0, Math.min(3, visuals.waveScale));
  }
  if (typeof visuals.fresnelScale === 'number' && Number.isFinite(visuals.fresnelScale)) {
    waterPatch.fresnelScale = Math.max(0, Math.min(3, visuals.fresnelScale));
  }
  if (Object.keys(waterPatch).length > 0) {
    engine.setWaterShaderLab(waterPatch);
  }
}
