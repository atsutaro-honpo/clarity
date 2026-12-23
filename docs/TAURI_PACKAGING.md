# Clarity Engine / Clarity Studio — Tauri v2 EXE パッケージングガイド

Clarity Engine は WebView2 を利用する **Tauri v2** によって、Windows 向けの軽量 EXE（およそ 3〜10 MB、Pyodide オフライン同梱時は別途 `./pyodide/` アセットを含む）として配布できます。

このガイドでは **単一ソース設計** に基づき、以下の 2 パターンを説明します。

1. **エディタ EXE（Clarity Studio）**: 制作環境そのものをデスクトップアプリ化
2. **プレイ専用ゲーム EXE（Clarity Player）**: 制作した `ProjectJSON` を `<script id="blocka-project" type="application/json">` に注入し、Web エディタ / `#play=gz...` 共有 URL と **100% 同じ実ランタイム** で起動

---

## 1. 前提条件

- **Node.js**（18+ / 現行リポジトリで動作中のバージョン）
- **Rust toolchain**（`rustup` 経由で `rustc` / `cargo` を導入）
- **Windows WebView2 Runtime**（Windows 11 は標準搭載）
- **Visual Studio Build Tools**（C++ デスクトップ開発ワークロード）

> [!NOTE]
> 本リポジトリでは Rust / Tauri CLI は必須依存に含めていません。EXE 化が必要になったタイミングで導入してください。

---

## 2. テンプレート設定ファイル

最小構成の Tauri v2 設定を [`src-tauri/tauri.conf.json`](../src-tauri/tauri.conf.json) に配置済みです。

- `build.frontendDist`: `../dist-app`（または Vite アプリビルド出力先）
- `app.windows[0]`: 1280×800 のデスクトップウィンドウ
- `app.security.csp`: **Pyodide (CPython 3.14 Wasm) および Rapier3D (Wasm)** を動作させるため `'wasm-unsafe-eval'` を許可しつつ、外部任意スクリプトを制限しています。

---

## 3. GitHub Actions でクラウド EXE ビルド（おすすめ・ローカル軽量）

ローカル PC に Rust / VS C++ Build Tools を入れずに、GitHub の `windows-latest` ランナーで `.exe` / `.msi` を自動ビルドするワークフローを [`.github/workflows/build-tauri.yml`](../.github/workflows/build-tauri.yml) に用意済みです。

1. リポジトリを GitHub へ push する（`main` ブランチ push / `v*` タグで自動実行）。
2. または GitHub の **Actions → Build Tauri Windows EXE → Run workflow** から手動実行:
   - `mode = studio`: エディタ EXE（Clarity Studio）をビルド
   - `mode = player`: `project_json_path` にリポジトリ内の JSON パス、`title` にウィンドウタイトルを指定し、[scripts/build-player-app.mjs](../scripts/build-player-app.mjs) で Play 専用 EXE をビルド
3. 完了後、Actions 実行画面の **Artifacts** から `clarity-windows-studio`（または `clarity-windows-player`）をダウンロードすると、`NSIS (.exe)` / `MSI (.msi)` / 単体 `.exe` が取得できます。

---

## 4. ローカル PC でエディタ EXE をビルドする場合

```powershell
# 1. Rust / VS C++ Build Tools を導入後、Tauri CLI を導入（任意）
npm install -D @tauri-apps/cli

# 2. アプリ（UI 含む）を Vite でビルド（vite.config.app.ts 使用）
npm run build:app

# 3. Pyodide オフラインアセットを確認（public/pyodide は自動で dist-app/pyodide にコピーされます）

# 4. Windows EXE をビルド（src-tauri/ 一式は配置済み）
npx tauri build
```

> [!TIP]
> 既存の `npm run build` は npm パッケージ用のライブラリビルド（`src/engine/index.ts` → `dist/index.mjs` / `dist/index.cjs`）です。Tauri へ渡すアプリビルドは上記の通り `npm run build:app`（`dist-app/`）で分離しています。

---

## 5. プレイ専用ゲーム EXE テンプレート（ProjectJSON 注入）

`src/App.tsx` は起動時に DOM 内の **`<script id="blocka-project" type="application/json">`** を自動検出し、存在する場合は即座に **Play 専用フルスクリーンモード**（エディタ UI 非表示・`engine.importProjectJSON` → `engine.play()`）で起動します。

### 手順

1. エディタの **World タブ** から `Download .json` または `📦 Export .html`（中の JSON 保存ボタン）でプロジェクトデータを取得します。
2. `npm run build:app` 実行後、`scripts/build-player-app.mjs` で `dist-app/index.html` に安全に注入します。

```powershell
npm run build:app
npm run build:player -- --project path\to\my-game.json --title "My Clarity Game"
```

3. `dist-app/pyodide/` が同梱された状態で、GitHub Actions（`mode=player`）またはローカルの `npx tauri build` を実行します。

これにより、**Web エディタ / `#play=gz...` 共有 URL / 単体 HTML / Tauri EXE** のすべてが同一の `GameEngine` + `BehaviorSystem` + `SimpleAABBPhysics` / `RapierPhysics` + `ThreeRenderer` + `Pyodide` スタックで動作します。

---

## 5. オフライン Pyodide & セキュリティ注意点

- `public/pyodide/` に配置された `pyodide.asm.wasm`・`python_stdlib.zip` 等を `dist-app/pyodide/` にそのままコピーすれば、**完全オフライン環境**で Python 3.14 スクリプトが動作します。
- `localStorage` を使う自動保存は、Play 専用モード（`#blocka-project` 注入時）では無効化されるため、プレイヤー環境を汚しません。
- 外部 AI 連携（`npm run mcp`）は `127.0.0.1` / `localhost` 限定かつユーザーが **Opt-in** で接続ボタンを押した場合のみ有効になります。プレイ専用 EXE では接続 UI 自体が表示されません。
