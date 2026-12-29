# Clarity Engine — AI-Native Workflow Guide

Clarity Engine は、外部 AI（MCP クライアント）が **仕様取得 → シーン構築 → 静的診断 → 仮想入力プレイ検証 → 視点キャプチャ → 自己修復** を 1 ループで回せる AI-Native 3D ゲームエンジンです。

## 1. MCP ツール一覧（31 ツール）

| カテゴリ | ツール | 概要 |
|---|---|---|
| 仕様・資産 | `get_ai_spec` | Core / Genre パック別の最新仕様書をコード生成（最小例・Python 戻り値型・20キャラ/51ビジュアル/9地形/シェーダー/Level管理含む） |
| 仕様・資産 | `list_assets` | 内蔵 `AssetCatalog`（全 42 種）をカテゴリ / キーワード検索 |
| 仕様・資産 | `list_character_presets` | Character Studio の全 20 プリセット（`blocky`/`heroic`/`chibi`/`beast`/`animal`）を検索 |
| 仕様・資産 | `list_visual_presets` | 高品質プロシージャル 3D モデル（`renderable.visualPreset` 全 51 種）をカテゴリ検索 |
| 取得・診断 | `get_scene_summary` | 軽量なシーン構造サマリー（`characterPreset` / `characterProportions` 含む） |
| 取得・診断 | `validate_scene` | スキーマ + Python AST 安全検証 + Python API 誤用（dict 属性アクセス・camelCase・未存在 ID/変数）+ 空間/地形めり込み/浮遊/到達可能性診断 |
| 取得・診断 | `export_scene` | `SceneJSON (version: 2)` をそのまま取得 |
| 取得・診断 | `get_entity` | 単一 Entity の詳細と Python スクリプト全文 |
| 取得・診断 | `query_entities` | 空間（`near`）・タグ・コンポーネント・Python 変数/ID 参照検索＋親子/スクリプト/UI 依存グラフ |
| 取得・診断 | `sample_terrain_height` | シーン内 `terrain3d` ハイトマップ地形から指定座標 `(x, z)` の地表高さ `y` と法線を取得（読み取り専用） |
| 編集 | `spawn_entities` | `assetId` または Entity 配列（`characterPreset` ショートカット対応）の一括配置 |
| 編集 | `update_entity` | Transform / Renderable / `characterPreset` / 物理設定の更新（スキーマ検証付き） |
| 編集 | `delete_entity` | ID / IDs 削除（`includeChildren` 対応） |
| 編集 | `set_entity_script` | Python 3.14 スクリプト設定（AST 安全・構文検証付き） |
| 編集 | `patch_entity_script` | Python 3.14 スクリプトの差分パッチ編集（検索置換 / 行範囲・原子的適用・AST 検証・API 診断付き） |
| 編集 | `auto_fix_scene` | LLM 不要・0ms の決定論的オートフィクス（camelCase API / 無効 Transform / 床 `isStatic` / 地形めり込み / プリセット誤字） |
| 編集 | `set_variables` | シーンのグローバル変数（UI `bindVariable` 初期値等）を一括設定・削除 |
| 編集 | `set_ui_widget` / `delete_ui_widget` | HUD・ミニマップ等の追加/更新/削除（スキーマ検証付き） |
| 編集 | `set_environment` | 空・霧・BGM（全 9 種）・環境光・`visuals`（Bloom / 水面 / 空シェーダー）の設定 |
| 編集 | `scatter_on_terrain` | `terrain3d` 斜面に沿って木・岩・コイン・任意テンプレートを決定的に自動配置（1 Undo 記録付き） |
| 編集 | `manage_levels` | 複数ステージの `list` / `add` / `switch` / `rename` / `delete`（`list` は確認不要） |
| 編集 | `manage_checkpoints` | A/B 実験用の名前付きチェックポイント `save` / `list` / `restore` / `delete` / `compare`（`list` / `compare` は確認不要） |
| 編集 | `apply_batch` | `clear` / `set_variables` 含む最大 50 操作を 1 Undo 単位・失敗時自動ロールバックでアトミック実行 |
| 編集 | `clear_scene` | Entity 一括消去（`all: true` で UI/変数/環境も初期化） |
| 編集 | `load_sample` | 内蔵サンプル（例: `blocka-ocarina`, `blocka-odyssey`, `kart-grand-prix`, `br-battle-royale`）を直接読込 |
| 編集 | `load_world_preset` | 内蔵 9 バイオーム × 4 時間帯のワールド地形プリセットを読込 |
| 検証 | `play_and_inspect` | 仮想キー/軸注入、`traceEvery` 軌道、`collisionSummary`、Goal Contract `assertions` 自動合否判定、HUD/変数/エラー取得 |
| 検証 | `stop_play` | Edit モード（Play 前スナップショット）へ戻す |
| 検証 | `capture_viewport` | 任意 `cameraPose` から 3D ビューポート撮影 |
| 履歴 | `undo_last_action` | 直前操作を Undo |

### MCP Resources & Prompts
- **Resources**（`resources/list`, `resources/read`）:
  - `clarity://spec/core`（最新 Core AI 仕様書 Markdown）
  - `clarity://spec/full`（全パック AI 仕様書 Markdown）
  - `clarity://scene/summary`（現在シーンの軽量サマリー JSON）
- **Prompts**（`prompts/list`, `prompts/get`）:
  - `build-3d-game` / `remix-current-scene` / `debug-and-repair-scene`

## 2. Web 版 AI 制作導線（`🤖 AIで作る` / Clarity AI Studio）

ローカル MCP サーバーを起動できないブラウザ環境（GitHub Pages / モバイル / 教育現場）でも、上部ツールバーの **`🤖 AIで作る`**（モバイルは **`🤖`**）から 3 タブの Clarity AI Studio を開いて AI 制作を体験できます。さらに、制作中の各画面から **1 クリックで AI Studio を起動** できます。

- **Inspector**: ヘッダーの **`🤖 AI改造`**（選択 Entity を対象に `scoped_remix` モードで起動）、および Python エラー枠内の **`🤖 AIで修復`**。
- **Script Editor**: 「AI Coach」タブおよび下部ステータスバーの **`🤖 AIでエラー修復`**（エラー全文＋現在コードを修復コンテキストとして引き継ぎ）。
- **Console**: エラーログ行の **`🤖 AI修復`**（モバイルはアセットドロワーを閉じて修復モードで起動）。

1. **✨ Web AI ビルダー**:
   - 4 種の実行可能ブループリント（🦖 恐竜サバイバル遺跡 / 🐑 もこもこ牧場ダッシュ / ⚡ ネオン怪獣アリーナ / ⛰️ 広大ハイランド恐竜探索）を 1 クリックで読込＆即プレイ。
   - 「新規ゲーム生成」「現在のシーンを改造」「**🎯 選択エンティティ限定**（既存シーンを壊さずに選択 Entity＋任意で子パーツだけを変更する `validateScopedBatchOps` スコープガード付き）」の 3 モードに対応。
   - **🔑 BYOK 直接生成＆自動自己修復ループ**（折りたたみパネル・任意設定）: 自分の API キー（Google Gemini / OpenAI / Anthropic Claude / OpenAI 互換・Ollama 等）を使って **`✨ AI で直接生成（自動修復付き）`** や **`🩹 AI で直接エラー修復`** をブラウザから直接実行できます。応答は **Pyodide WebWorker AST 安全ゲート**＋スキーマ＋スコープガードで自動検証され、失敗時は修復プロンプトを再投入して最大 0〜3 回まで自動修復します（中止ボタン・任意 auto-apply 対応。**API キーはタブ内 `sessionStorage` のみに保持し、`localStorage` や外部サーバーへは保存しません**）。
   - コピー＆貼り付け運用も継続対応: ChatGPT / Claude / Gemini へプロンプトを貼り、返ってきた `SceneJSON (version: 2)` または `{ "ops": [...] }`（短縮 op 名 `update` / `set_script` とフル MCP 名 `update_entity` / `set_entity_script` の双方対応・Markdown ```` ```json ```` 付き回答のまま可）を貼り付けて検証・反映できます。
   - **適用前プレビュー Diff（非破壊）**: 「🔍 検証・診断」（および BYOK 生成完了時）に `previewBatchOpsOnScene` でスクラッチ `Scene` へ仮適用し、実際のシーンを書き換える前に **`👀 適用前プレビュー Diff（未反映）`** バッジと **`⚠️ 削除予定 Entity`** 警告を表示します。
   - エラー・診断警告・スコープ違反がある場合は「📋 修正依頼プロンプトをコピー」（または BYOK 直接エラー修復）で 1 ターン自己修復ループが可能です。
   - 上部バーの **🧵 Pyodide WebWorker 分離** により、AST 安全・API 診断を自動的に別スレッドへオフロードします。Play モードの Worker 分離設定は `localStorage`（`clarity_python_worker_play_v1`）に永続化され、Worker 内で `raycast` / `apply_damage` / `get_camera_aim_ray` / `load_level` / `play_spatial_tone`（`start_bgm` / `play_game_over` エイリアス含む）に対応します。`SplinePath` / `get_terrain_height` / `record_history` を使用するスクリプトは `checkWorkerScriptCompatibility` によって自動でメインスレッド実行へ **ハイブリッドルーティング** されます（Watchdog 強制終了＆自動再起動付き）。
2. **🔌 ローカル MCP**: `npm run mcp` コマンドコピー・Claude Desktop / Cursor / Antigravity 用設定 JSON コピー・接続・確認ゲート ON/OFF・全 27 ツール一覧（単一情報源 `AI_MCP_TOOL_CATALOG`）・操作ログ。
3. **📖 仕様書 & プリセット**: Core / 全パック+Assets の最新 Markdown 仕様書プレビュー、20 キャラプリセット即時配置、9 バイオーム × 4 時間帯ワールド読込。

## 3. 接続の安全性とヘッドレス直結モード

- **127.0.0.1 / localhost 限定 WebSocket** + セッショントークン認証（Opt-in 接続。localhost 環境では `?mcpPort=4175&mcpToken=...` でのワンクリック接続にも対応し、トークンは即座に URL から除去）
- **ヘッドレス直結モード（ブラウザ不要）**: `npm run mcp:headless`（または `--headless --scene <file.json>` / `CLARITY_MCP_HEADLESS=1`）で起動すると、WebSocket ポートを使わずに Node 上のヘッドレス `GameEngine` へ 27 ツールを直結実行でき、CLI エージェントや並列 CI からそのまま編集・Goal Contract 検証・`export_scene` が完結します（事前に `npm run build` が必要）。
- **非ブロッキング確認モーダル**：確認待ち中も `get_scene_summary` / `validate_scene` / `capture_viewport` / `sample_terrain_height` / `list_visual_presets` / `manage_levels(list)` 等の読み取りツールをブロックしません（確認 ON/OFF は `localStorage` に保存）
- **HMR / リロード自動再接続**：同一タブの `sessionStorage` に接続情報を保持し、サーバー再起動や HMR リロード時に指数バックオフ（最大 12 回）で自動再接続します（「切断する」で即時破棄）

## 4. ヘッドレス CLI 検証 & AI Eval 回帰ベンチマーク（ブラウザ不要）

### 単一シーン検証（Goal Contract 対応）
```bash
npm run build
npm run verify:scene -- e2e/fixtures/sky-coin-dash.scene.json --frames 180 --trace-every 30 --inputs e2e/fixtures/sky-coin-dash.inputs.json
```

- `--inputs <file.json>`：仮想キー/軸スケジュール（および任意の `assertions` 配列）を注入
- `--assertions <file.json>`：別ファイルから Goal Contract アサーション配列を追加注入
- `--skip-play`：スキーマ + AST + Python API 誤用 + 空間/地形/到達可能性診断のみ実行
- `--json`：機械可読 JSON で結果を出力
- 終了コード：`0`（`valid && scriptErrors.length === 0 && assertionsPassed`）/ `1`（検証失敗）

### AI 生成ベンチマーク（Eval 回帰スイート）
```bash
npm run build
npm run eval:ai -- --min-pass-rate 100
```

- `e2e/evals/cases.json` の代表 6 ケース（プラットフォーマー / Python ライフサイクル / Raycast ボス戦 / `terrain3d` 探索 / 選択エンティティ限定リミックス / ネガティブ安全ガードレール回帰）をヘッドレス一括実行し、Goal Contract 合格率・Python 0 エラー率・所要時間を計測（GitHub Actions CI 組み込み済み）。
- `--candidate <ai-scene.json> --case <caseId>` で外部 AI が生成した候補シーンをそのまま既存 Goal Contract に対して採点可能。
- `--json` / `--out <report.json>` で機械可読レポートを保存可能。

## 5. 推奨 AI 制作ループ（1 プロンプト例）

1. `clarity://spec/core` リソースまたは `get_ai_spec({ includePacks: ["core"] })` と `list_assets` / `list_character_presets` / `list_visual_presets` で仕様とアセットを確認
2. `load_world_preset` / `scatter_on_terrain` または `apply_batch` で地形・キャラ（`characterPreset`）・UI・Python スクリプトを一括構築
3. `validate_scene`（ブラウザ UI からは `diagnoseSceneAsync` で WebWorker オフロード）で Python API 誤用・浮遊・地形めり込み・到達不能ゴール・未接続トリガーを事前検出して修正
4. `play_and_inspect`（`traceEvery` + `collisionSummary` + `inputs` + Goal Contract `assertions`）で実挙動と達成条件を自動検証
5. ブラウザ接続時は `capture_viewport` で俯瞰・横視点を確認し、問題があれば修正して `stop_play` で Edit へ戻す
