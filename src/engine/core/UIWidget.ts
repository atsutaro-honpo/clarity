import { generateEntityId } from './Entity';

export type UIWidgetType = 'button' | 'label' | 'bar' | 'crosshair' | 'hotbar' | 'minimap';

export type UIWidgetActionType =
  | 'triggerTarget'
  | 'spawnPrefab'
  | 'addScore'
  | 'shakeCamera'
  | 'restartGame'
  | 'loadLevel'
  | 'toggleCamera';

export type UITargetAction = 'destroy' | 'moveUp' | 'moveDown' | 'toggleVisible';

export interface UIWidgetAction {
  type: UIWidgetActionType;
  targetName?: string;
  targetAction?: UITargetAction;
  prefabName?: string;
  amount?: number;
}

export interface UIWidget {
  id: string;
  type: UIWidgetType;
  label: string;
  /** ビューポート左からの位置（%） */
  x: number;
  /** ビューポート上からの位置（%） */
  y: number;
  color: string;
  textColor: string;
  fontSize?: number;
  action?: UIWidgetAction;
  /** bar 用: 最大値・現在値 */
  maxValue?: number;
  currentValue?: number;
  /** Scene の Game Variable 名にバインド（例: 'hp', 'keys'） */
  bindVariable?: string;
  /** minimap 用: 地形タグ / プレイヤータグ / マーカータグ / 目標・ランドマークタグ */
  trackTag?: string;
  playerTag?: string;
  markerTag?: string;
  landmarkTag?: string;
  /** minimap 表示モード: 'auto' (terrain3d では自動でレーダー) / 'overview' (全体俯瞰) / 'radar' (プレイヤー中心) */
  minimapMode?: 'auto' | 'overview' | 'radar';
  /** minimap レーダーモード時の表示半径（メートル、デフォルト 90） */
  radarRange?: number;
  /** hotbar 用: 'voxel' (デフォルト) または 'build' (Z/X/C建築スロット) */
  hotbarMode?: 'voxel' | 'build';
}

export interface CreateUIWidgetOptions {
  id?: string;
  type?: UIWidgetType;
  label?: string;
  x?: number;
  y?: number;
  color?: string;
  textColor?: string;
  fontSize?: number;
  action?: UIWidgetAction;
  maxValue?: number;
  currentValue?: number;
  bindVariable?: string;
  trackTag?: string;
  playerTag?: string;
  markerTag?: string;
  landmarkTag?: string;
  minimapMode?: 'auto' | 'overview' | 'radar';
  radarRange?: number;
  hotbarMode?: 'voxel' | 'build';
}

export function createUIWidget(options: CreateUIWidgetOptions = {}): UIWidget {
  const type = options.type ?? 'button';
  return {
    id: options.id ?? generateEntityId('ui'),
    type,
    label:
      options.label ??
      (type === 'button'
        ? 'Action Button'
        : type === 'bar'
          ? 'HP'
          : type === 'minimap'
            ? 'Minimap'
            : 'Label Text'),
    x: options.x ?? (type === 'minimap' ? 84 : 8),
    y: options.y ?? (type === 'minimap' ? 14 : 78),
    color:
      options.color ??
      (type === 'button' ? '#0284c7' : type === 'bar' ? '#10b981' : '#1e293b'),
    textColor: options.textColor ?? '#ffffff',
    fontSize: options.fontSize,
    action:
      options.action ??
      (type === 'button'
        ? {
            type: 'triggerTarget',
            targetName: 'Door',
            targetAction: 'moveUp',
            amount: 3,
          }
        : undefined),
    maxValue: options.maxValue ?? (type === 'bar' ? 100 : undefined),
    currentValue: options.currentValue ?? (type === 'bar' ? 100 : undefined),
    bindVariable: options.bindVariable,
    trackTag: options.trackTag ?? (type === 'minimap' ? 'road' : undefined),
    playerTag: options.playerTag ?? (type === 'minimap' ? 'player' : undefined),
    markerTag: options.markerTag ?? (type === 'minimap' ? 'ai_kart' : undefined),
    landmarkTag: options.landmarkTag,
    minimapMode: options.minimapMode,
    radarRange: options.radarRange,
    hotbarMode: options.hotbarMode ?? (type === 'hotbar' ? 'voxel' : undefined),
  };
}
