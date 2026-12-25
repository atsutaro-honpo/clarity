# Clarity Engine — AI-Native Workflow Guide

Clarity Engine は、外部 AI（MCP クライアント）が **仕様取得 → シーン構築 → 静的診断 → 仮想入力プレイ検証 → 視点キャプチャ → 自己修復** を 1 ループで回せる AI-Native 3D ゲームエンジンです。

## 1. MCP ツール一覧（20 ツール）

| カテゴリ | ツール | 概要 |
|---|---|---|
| 仕様・資産 | `get_ai_spec` | Core / Genre パック別の最新仕様書をコード生成 |
| 仕様・資産 | `list_assets` | 内蔵 `AssetCatalog` をカテゴリ / キーワード検索 |
| 取得・診断 | `get_scene_summary` | 軽量なシーン構造サマリー |
| 取得・診断 | `validate_scene` | スキーマ + Python AST + 空間/ゲームプレイ診断（浮遊アイテム・重複配置・未接続トリガー・未初期化変数） |
| 取得・診断 | `export_scene` | `SceneJSON (version: 2)` をそのまま取得 |
| 取得・診断 | `get_entity` | 単一 Entity の詳細と Python スクリプト全文 |
| 編集 | `spawn_entities` | `assetId` または Entity 配列の一括配置 |
| 編集 | `update_entity` | Transform / Renderable / 物理設定の更新 |
| 編集 | `delete_entity` | ID / IDs 削除（`includeChildren` 対応） |
| 編集 | `set_entity_script` | Python 3.14 スクリプト設定（AST 安全・構文検証付き） |
| 編集 | `set_ui_widget` / `delete_ui_widget` | HUD・ミニマップ等の追加/更新/削除 |
| 編集 | `set_environment` | 空・霧・BGM・環境光の設定 |
| 編集 | `apply_batch` | 最大 50 操作を 1 Undo 単位・失敗時自動ロールバックでアトミック実行 |
| 編集 | `clear_scene` | Entity 一括消去（`all: true` で UI/変数/環境も初期化） |
| 編集 | `load_sample` | 内蔵サンプル（例: `kart-grand-prix`, `br-battle-royale`）を直接読込 |
| 検証 | `play_and_inspect` | 仮想キー/軸注入、`traceEvery` 軌道、`collisionSummary`、HUD/変数/エラー取得 |
| 検証 | `stop_play` | Edit モード（Play 前スナップショット）へ戻す |
| 検証 | `capture_viewport` | 任意 `cameraPose` から 3D ビューポート撮影 |
| 履歴 | `undo_last_action` | 直前操作を Undo |

## 2. 接続の安全性と開発体験

- **127.0.0.1 / localhost 限定 WebSocket** + セッショントークン認証（Opt-in 接続）
- **非ブロッキング確認モーダル**：確認待ち中も `get_scene_summary` / `validate_scene` / `capture_viewport` 等の読み取りツールをブロックしません（確認 ON/OFF は `localStorage` に保存）
- **HMR / リロード自動再接続**：同一タブの `sessionStorage` に接続情報を保持し、サーバー再起動や HMR リロード時に指数バックオフ（最大 12 回）で自動再接続します（「切断する」で即時破棄）

## 3. ヘッドレス CLI 検証（ブラウザ不要）

```bash
npm run build
npm run verify:scene -- e2e/fixtures/verify-sample.scene.json --frames 40 --trace-every 10
```

- `--inputs <file.json>`：仮想キー/軸スケジュールを注入
- `--skip-play`：スキーマ + AST + 空間診断のみ実行
- `--json`：機械可読 JSON で結果を出力
- 終了コード：`0`（`valid && scriptErrors.length === 0`）/ `1`（検証失敗）

## 4. 推奨 AI 制作ループ（1 プロンプト例）

1. `get_ai_spec({ includePacks: ["core"] })` と `list_assets` で仕様とアセットを確認
2. `apply_batch` でコース・プレイヤー・UI・Python スクリプトを一括構築
3. `validate_scene` で浮遊・重複・未接続トリガーを事前検出して修正
4. `play_and_inspect`（`traceEvery` + `collisionSummary` + `inputs`）で実挙動を検証
5. `capture_viewport` で俯瞰・横視点を確認し、問題があれば修正して `stop_play` で Edit へ戻す
