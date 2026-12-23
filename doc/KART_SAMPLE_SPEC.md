# BlockaGameEngine 用 マリオカート風サンプル実装指示書

`@PROJECT_OVERVIEW.md` の構成と規約に従い、`src/engine/` の既存テスト（7ファイル/25件）と `npm run typecheck` を壊さずに、Switch版マリオカート水準のルール・操作感を備えた 3D カートレースサンプルを実装してください。

## 設計方針

1. コア分離の維持: レース固有ロジックは `src/games/KartSampleGame.ts` および `src/games/kart/` に集約する。
2. 物理の割り切り: `SimpleAABBPhysics` / `RapierPhysics` の現行制約（回転固定・レイキャスト未公開）を踏まえ、カートの走行・ドリフト・路面吸着は `KartPhysics.ts` のカスタムアーケード物理で制御する。
3. UI連携: 60fps ループ内で React を毎フレーム再描画しない。順位・ラップ・コイン・アイテム枠は `KartSampleGame` 側の購読または `Scene` 変数経由で `KartHudOverlay.tsx` に反映する。

## 実装ルール（マリオカート8DX準拠）

- 3周制・12台（プレイヤー1 + AI 11）
- カウントダウン中のアクセルでロケットスタート / 早すぎでストール
- コイン最大10枚（最高速補正・被弾/落下で3枚ドロップ）
- ホップ＋左右ステアでドリフト、3段階ミニターボ（青/橙/紫）
- 路面判定（舗装路/オフロード減衰/ダッシュボード/ジャンプアクション）、ジュゲム風復帰
- 反重力エリア（法線吸着＋スピンターボ）
- アイテム2枠・ルーレット・ケツ付け防御・順位別テーブル（バナナ/ミドリ・アカこうら/キノコ/スター/トゲゾー）
- 速度連動FOVカメラ、ShadowMap/Bloom 活用、最終ラップBGMテンポアップ

## 実装順序（段階実行）

- Phase 1: `TrackData.ts` + `KartPhysics.ts` + `KartSampleGame.ts`（1台走行・ドリフト3段階・ジャンプ・FOV）
- Phase 2: 12台AI・ラップ/順位計算・ロケットスタート・コイン10枚・`KartHudOverlay.tsx`
- Phase 3: `ItemSystem.ts`（2枠・ケツ付け・主要アイテム）
- Phase 4: 反重力エリア・`KartVisuals.ts`・ミニマップ・`KartSoundAdapter.ts`
