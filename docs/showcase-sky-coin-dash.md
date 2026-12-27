# Showcase: Sky Coin Dash（1 プロンプト → MCP 自動制作 & 自己修復）

Clarity Engine の **27 MCP ツール** を使って、AI がゼロから 3D ジャンプアクションゲームを **設計 → 一括構築 → 静的診断 → 仮想入力プレイ検証 → 視点キャプチャ → バグ自己修復 → エクスポート＆ヘッドレス検証** した再現可能なショーケースです。

## 完成シーン概要
- **アセット**: 浮島 3 枚＋木橋＋コイン 6 枚＋ジャンプ台＋発光ゴール＋Python HUD コントローラ＋内蔵 `AssetCatalog`（`tree_oak` / `tree_pine` / `streetlamp`）、計 **43 Entity・2 UIWidget**
- **成果物フィクスチャ**:
  - [sky-coin-dash.scene.json](../e2e/fixtures/sky-coin-dash.scene.json)
  - [sky-coin-dash.inputs.json](../e2e/fixtures/sky-coin-dash.inputs.json)

## 実際に回した MCP ワークフロー
1. `get_ai_spec({ includePacks: ["core"] })` / `list_assets()` で最新仕様とアセットを確認（収録当時は 25 種、現在は 42 種）
2. `clear_scene({ all: true })` でまっさらな状態へリセット
3. `apply_batch`（13 操作・1 Undo 単位）で環境・浮島・橋・コイン・ジャンプ台・ゴール・`AssetCatalog` 装飾・Python HUD スクリプト・UI を一括構築（AST 安全チェック通過）
4. `validate_scene({ checkPythonSafety: true })` でスキーマ・AST・空間配置を診断（`valid: true`, `errors: []`, `warnings: []`）
5. `play_and_inspect`（`KeyW` 180 フレーム＋`traceEvery`＋`collisionSummary`）と `capture_viewport`（俯瞰・横視点・背後視点）を実行
   - **自動検出したバグ**: `dash_controller` 12 行目で `ctx.get_hud().phase` と記述 → `scriptErrors` と日本語 `teacherAdvice` が即座に `AttributeError: 'dict' object has no attribute 'phase'` を報告
6. **自己修復**: `set_entity_script` で `ctx.get_hud().get("phase")` へ修正し、あわせて `set_environment` で朝霧（`morning`）から視認性の高い青空（`day`）へ調整
7. **再検証**:
   - 前半 180 フレーム：`Coins: 6 / 6`、`score: 600`、`scriptErrors: []`、ジャンプ台頂点 `y: 5.995` で `Sky Deck` 着地 → `Sky Bridge` 到達
   - 後半 44 フレーム（ゴール接触で自動停止）：`phase: "clear"`、**`score: 1100`**、`scriptErrors: []`、`profile.totalMs: 0.8ms`
8. `export_scene()` で `SceneJSON (version: 2)` を書き出し、ブラウザ不要の CLI で再検証

## ブラウザなしで再検証するコマンド
```bash
npm run build
npm run verify:scene -- e2e/fixtures/sky-coin-dash.scene.json --frames 180 --trace-every 30 --inputs e2e/fixtures/sky-coin-dash.inputs.json
```

## 同じ手順を AI に依頼するプロンプト例
```text
Clarity の MCP を使って、浮島 3 枚＋ジャンプ台＋木橋＋コイン 6 枚＋ゴールの 3D アクション「Sky Coin Dash」を作って。
1. get_ai_spec({ includePacks: ["core"] }) と list_assets で仕様・アセットを確認
2. clear_scene({ all: true }) 後、apply_batch で一括構築（Python HUD スクリプト付き）
3. validate_scene で診断し、warning があれば修正
4. play_and_inspect（KeyW + traceEvery + collisionSummary）と capture_viewport（背後・俯瞰・横）で検証し、バグがあれば自己修復
5. export_scene で保存し、最後に stop_play で Edit モードへ戻して
```
