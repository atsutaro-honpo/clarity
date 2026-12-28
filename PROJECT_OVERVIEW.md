# Clarity Engine / Clarity Studio (`clarity-engine` v0.1.0, 旧 BlockaGameEngine) — プロジェクト全体構成ガイド

TypeScript + React + Three.js による **2D / 2.5D / 3D / FPS ハイブリッド汎用ゲームエンジン 兼 ブラウザ上ノーコード／スクリプト拡張エディタ**。
コアエンジン（`src/engine/`）は「どのジャンルでも使える汎用プリミティブ（Raycast・スプライン経路・ハイトマップ地形・追従カメラ・VisualPresetRegistry・Custom Script ランタイム・物理・描画）」を提供し、ジャンル固有のゲームルールはエディタ内 `Script` Behavior（Pyodide CPython 3.14）や `IGameLogic`・Behavior Pack 拡張で自由に実装する **2 層ハイブリッド設計** を採用しています。`src/engine/` は単体の npm パッケージ（ES / CJS + `.d.ts`）としてビルド・再利用可能です。

- **リポジトリ種別**: Vite + React アプリケーション 兼 npm ライブラリパッケージ（`package.json`）
- **主要 npm スクリプト**:
  - `npm run dev`: Vite 開発サーバー起動
  - `npm run typecheck`: `tsc --noEmit`
  - `npm run lint`: `eslint src --max-warnings 0`（ESLint + `typescript-eslint` + `react-hooks` 警告 0 件チェック）
  - `npm test`: `vitest run`（現在 41 ファイル / 225 テスト）
  - `npm run build`: `vite build && tsc -p tsconfig.lib.json`（`dist/index.mjs`, `dist/index.cjs`, `dist/index.d.ts` を生成）
  - `npm run build:app`: `vite build --config vite.config.app.ts`（`dist-app/` へアプリ・Tauri 向け Web バンドルを生成）
  - `npm run build:player`: `node scripts/build-player-app.mjs`（Play 専用バンドル生成）
  - `npm run mcp`: 依存ゼロのローカル専用 MCP + WebSocket ブリッジ起動（`127.0.0.1:4175`・27 ツール / Resources / Prompts）
  - `npm run mcp:headless`: ブラウザ不要のヘッドレス直結 MCP モード起動（`--scene <file.json>` 対応）
  - `npm run test:mcp`: MCP サーバーのスモークテスト（27 ツール・Resources/Prompts・認証/Origin 拒否・大容量 PNG 分割中継・ヘッドレス直結検証）
  - `npm run test:e2e`: `node e2e/smoke.e2e.mjs`（ブラウザ E2E スモーク）
  - `npm run verify:scene -- <scene.json>`: ブラウザ不要のヘッドレス検証 CLI（`diagnoseScene` + Goal Contract 付き `play_and_inspect`）
  - `npm run eval:ai -- --min-pass-rate 100`: AI 生成ベンチマーク回帰スイート（代表 6 ケース / Goal Contract 検証・CI 組み込み済み）

---

## 1. 使用技術・主要ライブラリ（`package.json`）

### Runtime `dependencies`
| パッケージ | バージョン指定 | 用途 |
|---|---|---|
| `react` | `^18.3.1` | エディタ UI・HUD・オーバーレイ描画 |
| `react-dom` | `^18.3.1` | DOM マウント |
| `three` | `>=0.160.0`（`peerDependencies` にも指定） | WebGL 3D/2D 描画・カメラ・ギズモ・ポストプロセス・Instancing・glTF 読込 |
| `@dimforge/rapier3d-compat` | `^0.14.0` | WebAssembly 製 3D 剛体物理エンジン（`RapierPhysics` で任意切替） |
| `pyodide` | `^314.0.8` | WebAssembly 製 CPython 3.14 ランタイム（遅延／事前ロード、`public/pyodide/` へオフライン配信用アセット配置） |

### 開発ツール・型定義（`devDependencies` / `overrides`）
| パッケージ | バージョン指定 | 用途 |
|---|---|---|
| `typescript` | `^5.7.2` | 型チェック（`strict: true`）・`.d.ts` 生成 |
| `vite` | `^6.0.3` | 開発サーバー・ライブラリバンドル（`src/engine/index.ts` → ES/CJS） |
| `@vitejs/plugin-react` | `^4.3.4` | React JSX / Fast Refresh サポート |
| `vitest` | `^5.1.2` | ユニットテストランナー |
| `eslint` / `typescript-eslint` / `eslint-plugin-react-hooks` | `^10.17.0` / `^8.77.0` / `^7.1.1` | 静的解析・React Hooks 依存チェック（`eslint.config.mjs`） |
| `@types/three` / `@types/react` / `@types/react-dom` | `^0.170.0` / `^18.3.12` / `^18.3.1` | TypeScript 型定義 |
| `rollup` | `npm:@rollup/wasm-node@^4.71.1`（`overrides` あり） | Windows / Wasm 環境向け Rollup バンドラ |

### ライブラリビルド構成
- **`vite.config.ts`**: `build.lib` エントリ `src/engine/index.ts`、出力形式 `['es', 'cjs']`、`external: ['three', /^three\/.*/, '@dimforge/rapier3d-compat', 'pyodide', /^pyodide\/.*/]`。
- **`tsconfig.lib.json`**: `src/engine/**/*`（`__tests__` 除外）を対象に `declaration: true`, `emitDeclarationOnly: true` で `dist/` へ型定義を出力。

---

## 2. `src/` 配下のディレクトリ構造と各ファイルの役割

```text
src/
├── main.tsx                              # React アプリのエントリーポイント（#root へ <App /> をマウント）
├── index.css                             # グローバルリセット・ダーク背景・基本文字サイズ定義
├── App.tsx                               # 3D ビューポート・HUD・UIWidget・ショートカット・共有 URL 復元を統合するルート画面
├── hooks/
│   ├── useEditorShortcuts.ts             # グローバルショートカット（Ctrl+K コマンドパレット / Ctrl+S 保存 / Ctrl+C,V 複製貼付 / Ctrl+G グループ化 / Ctrl+A 全選択 / Ctrl+Enter 再生 / Undo,Redo / F,W,E,R,Q）
│   └── useIsMobile.ts                    # モバイル・タッチ端末判定フック
├── components/
│   ├── AssetBrowserDrawer.tsx            # Unity 風下部の内蔵アセット＆自作 Prefab ブラウザ＋スタンプ配置 UI
│   ├── CharacterStudioModal.tsx          # 3D ターンテーブルプレビュー・表情/帽子/装備/色/体格編集・GLB インポート付きキャラ作成モーダル
│   ├── CodeEditor.tsx                    # 行番号・構文ハイライト・4スペース Tab インデント・即時構文チェック付き Python 3 コードエディタ
│   ├── codeHighlight.ts                  # Python 3 用トークナイザ・シンタックスハイライト・CPython ast.parse 構文検証
│   ├── CommandPaletteModal.tsx           # Ctrl/Cmd+K で開くキーボード駆動コマンドパレット＆オブジェクト高速検索
│   ├── DebugPanel.tsx                    # Scene / UI / World タブ統合シェル・Viewport/Gizmo・Part Palette・複数選択一括編集（整列/均等配置/コピー貼付）
│   ├── HelpTooltipLayer.tsx              # data-help 属性のイベント委譲によるホバー＆フォーカス対応フローティング説明ツールチップ
│   ├── MinimapWidget.tsx                 # trackTag / playerTag / markerTag / terrain3d の Entity 群を 10Hz で SVG 描画する汎用ミニマップ
│   ├── MobileTouchControls.tsx           # モバイル・タブレット用バーチャルパッド（汎用 / Kart / BlockaCraft ボクセル＆剣 / Blocka Royale 武器・視点・建築モード対応）
│   ├── MobileWorkspaceNav.tsx            # モバイル向けボトムシート・パネル切替ナビゲーション
│   ├── ModalErrorBoundary.tsx            # 各スタジオ／モーダルを保護する React ErrorBoundary
│   ├── MyProjectsModal.tsx               # IndexedDB / localStorage ベースのマイプロジェクト保存・サムネイル付き一覧・読み込み・複製・削除モーダル
│   ├── ObjectBrowser.tsx                 # 親子ツリー＆タグ別フォルダ・検索・インライン名前変更・表示切替・フォーカス操作付きオブジェクトブラウザ
│   ├── OnboardingOverlay.tsx             # 初回ガイドオーバーレイ
│   ├── PerfOverlay.tsx                   # リアルタイム FPS / DrawCalls / フレームプロファイラ表示ピル＆カード
│   ├── PythonApiReferencePanel.tsx       # Script エディタ内蔵の Python API リファレンス＆挿入パネル
│   ├── SampleGalleryModal.tsx            # 7 大ハイライトゲーム＆全 11 厳選サンプル一覧モーダル（サムネイル・検索・即プレイ対応）
│   ├── SampleThumbnails.tsx              # サンプルカード用プロシージャル SVG サムネイル（Ocarina/Odyssey 含む）
│   ├── ScriptEditorModal.tsx             # 非ブロッキング Python 3 (Pyodide) Script エディタ（フローティング/ドック/全画面/ポップアウト・API リファレンス・BP/ステップデバッガ・先生モード）
│   ├── StudioModalsHost.tsx              # App.tsx から分離した遅延ロード型スタジオ・ギャラリー・マイプロジェクト・AI 確認ダイアログ統合ホスト
│   ├── TopToolbar.tsx                    # 上部ツールバー（Play/Stop/Pause/1f/スロー・Undo/Redo・⌘K 検索・X-Ray・各種スタジオ・UI モード切替）
│   ├── UIWidgetOverlay.tsx               # ゲーム内 UIWidget（button / label / bar / crosshair / hotbar / minimap）オーバーレイ描画
│   ├── ViewportOverlays.tsx              # リザルト・自動保存復元・スタンプ案内・Pyodide 読込ピル・FPS ポーズ設定メニュー（感度/Y軸反転/FOV/BGM/SE）
│   └── editor/                           # DebugPanel / Inspector から分割したタブ別 UI・専用インスペクタ群
│       ├── editorStyles.ts               # エディタ共通スタイル・プリセット定数・数値パースユーティリティ
│       ├── InspectorPanel.tsx            # 選択 Entity 詳細設定（クイック 90°回転/リセット・Transform・Shape・VisualPreset・Terrain・SplineRoad・Physics・Blueprint・Script）
│       ├── partPresets.ts                # 初期 HUD/Snapshot 定数・サンプルゲーム生成・汎用パーツプリセット生成ファクトリ
│       ├── SplineRoadInspectorSection.tsx# splineRoad3d 制御点・幅・縁石・バンク角インスペクタ
│       ├── TerrainInspectorSection.tsx   # terrain3d ハイトマップ地形・バイオーム・自動スキャッターインスペクタ
│       ├── UITab.tsx                     # ゲーム内 UIWidget 編集タブ
│       ├── VisualPresetInspectorSection.tsx # 高精細 3D ビジュアルプリセット（51種）選択・調整インスペクタ
│       └── WorldTab.tsx                  # マルチステージ・テンプレート・環境・BGM（9種）/カスタム音声・変数・Prefab・保存/共有/HTML 出力タブ
├── studios/                              # 専門クリエイティブスタジオモーダル群（lazy ロード）
│   ├── AIByokPanel.tsx                   # Web AI Studio 用 BYOK 直接生成設定パネル（sessionStorage のみ保持・折りたたみUI）
│   ├── aiStudioLaunch.ts                 # AI Studio の遅延ロードを保つ起動インテント／エラー修復コンテキスト型定義
│   ├── AIStudioModal.tsx                 # Web AI ビルダー（BYOK 自動修復・適用前 Diff）・MCP ブリッジ接続・仕様書＆プリセットスタジオ
│   ├── aiStudioPresets.ts                # AI Studio 用 4 種ブループリント（恐竜サバイバル遺跡 / もこもこ牧場ダッシュ / ネオン怪獣アリーナ / 広大ハイランド恐竜探索）
│   ├── BackgroundStudioModal.tsx         # 空・時間帯・霧・地面色・ワールドプリセット編集スタジオ
│   ├── ObjectStudioModal.tsx             # 高精細 3D オブジェクト配置スタジオ
│   └── VfxStudioModal.tsx                # マルチレイヤーパーティクル VFX プレビュー＆発射スタジオ
├── tutorials/                            # 段階的オンボーディングステージ（Stage 1〜7 + TutorialStagesHost）
├── engine/                               # 汎用ゲームエンジン本体（npm パッケージ化対象）
│   ├── index.ts                          # 公開 API のバレルエクスポート（ライブラリエントリーポイント）
│   ├── version.ts                        # エンジン名・バージョン（ENGINE_VERSION）・作者メタデータ定義
│   ├── audio/
│   │   └── SoundManager.ts               # Web Audio API によるプロシージャル効果音・3D 空間オーディオ・BGM シーケンサー（9種・hyrule_field 含む）・マスター/BGM/SE 独立音量
│   ├── core/
│   │   ├── Behaviors.ts                  # 固定 4 フェーズ（Input/AI → Movement → Combat/Build → Damage/Cleanup）オーケストレーター＆ファサード
│   │   ├── behaviors/                    # 汎用コア Behavior プラグイン群（Core 19 種）
│   │   │   ├── types.ts                  # 全 23 種 Behavior 型・BehaviorPackId・BehaviorPhase・BehaviorUIMode・BehaviorPlugin 契約
│   │   │   ├── catalog.ts                # BEHAVIOR_CATALOG / CORE_BEHAVIOR_CATALOG / GENRE_BEHAVIOR_CATALOG & createDefaultBehavior()
│   │   │   ├── registry.ts               # フェーズ別プラグインレジストリ（BehaviorRegistry）
│   │   │   ├── shared.ts                 # TransformTracker / carryPassengersOnPlatform / WaterSplashRunner
│   │   │   ├── health.ts                 # Health / Shield / applyDamage（無敵時間・誤射防止・onZeroEvent・被弾音分化・木/石/鉄ドロップ）
│   │   │   └── plugins/                  # 汎用 18 プラグイン（playerControl / chase / lookAt / patrol / particleEmitter / soundSource / spinner / pathFollower / chaseCamera / spawner / projectile / blueprint / script / jumpPad / collectible / triggerAction / hazard / goal）
│   │   ├── script/                       # ScriptRuntime から分離したテンプレート・Python ブートストラップ・WebWorker 分離層
│   │   │   ├── pythonBootstrap.ts        # Pyodide CPython 3.14 ブートストラップ・プロキシ・AST 検証・ラインデバッガ Python 実装
│   │   │   ├── PythonWorkerClient.ts     # Pyodide WebWorker RPC クライアント・Watchdog タイムアウト保護・localStorage 設定永続化
│   │   │   ├── pyodideWorkerHandler.ts   # Worker 内純 Python スナップショット・ランタイムアダプタ（raycast / apply_damage / get_camera_aim_ray / load_level / play_spatial_tone 対応）
│   │   │   ├── pyodideWorkerProtocol.ts  # Worker スナップショット/差分反映プロトコル・checkWorkerScriptCompatibility ハイブリッド自動ルーティング判定
│   │   │   └── scriptTemplates.ts        # 組み込み SCRIPT_TEMPLATES 定数・型定義
│   │   ├── CharacterModel.ts             # character3d 用の滑らかな曲面プロシージャル 3D キャラリグ生成（20プリセット・5体型・顔テクスチャ・アニメ）
│   │   ├── Engine.ts                     # 固定タイムステップループ（1/60s）・Edit/Play 切替・Undo/Redo・描画/物理/UI 通知を統括する GameEngine
│   │   ├── Entity.ts                     # Entity / Transform / Renderable / VisualPresetId 型定義、UUID 生成、複製、型付き components 操作ヘルパー
│   │   ├── EntityEditingOps.ts           # Engine.ts から分離した複数 Entity 編集ロジック（階層複製・クリップボードコピー/貼付・グループ化・一括編集・地形スナップ・整列・均等配置）
│   │   ├── GameContext.ts                # コアとゲームロジックを分離する IGameLogic / GameContext / HudState インターフェース
│   │   ├── HistoryManager.ts             # SceneJSON スナップショットによる Undo / Redo スタック（上限 50 件）
│   │   ├── InputManager.ts               # キーボード・バーチャル入力状態管理、フォーカス喪失／PointerLock 解除時の張り付き自動クリア、フォーム入力除外
│   │   ├── minimapPlot.ts                # ミニマップ SVG 座標計算・地形グリッドプロット
│   │   ├── Path.ts                       # Catmull-Rom 3D スプライン経路補間・投影・バンク角基底変換（SplinePath, basisToEulerXYZ）
│   │   ├── ProjectLevelManager.ts        # Engine.ts から分離したマルチステージ（ProjectJSON / レベル追加・切替・削除・復元）管理
│   │   ├── pythonCoach.ts                # 日本語エラー「先生モード」・コードの臭い診断・1行チャレンジ・Behavior→Python 解説
│   │   ├── educationPresets.ts           # 物理手触りプリセット 4 種 & Unity / Unreal 概念対応表
│   │   ├── sceneSchema.ts                # 外部 AI 連携 Step 1: SceneJSON 厳密バリデーター・diagnoseScene()・軽量サマリー・AI 仕様書自動生成
│   │   ├── aiBridge.ts                   # 外部 AI 連携 Step 2: 27 ツール制御コントローラ＆127.0.0.1 限定 WebSocket 自動再接続クライアント
│   │   ├── aiPayload.ts                  # AI ブリッジ用ペイロード正規化・変換・previewBatchOpsOnScene 非破壊プレビュー Diff ヘルパー
│   │   ├── aiEducation.ts                # 外部 AI 連携 Step 3: SceneJSON/Python Diff 日本語解説・作業リプレイ・穴あきゲーム課題生成
│   │   ├── Scene.ts                      # Entity 管理（Map）・親子階層（行列回転/スケール差分伝播）・Prefab・ゲーム変数・環境設定・UIWidget・JSON v2/v1 シリアライズ
│   │   ├── ScriptRuntime.ts              # Pyodide (CPython 3.14 Wasm) 遅延＆事前ロード実行基盤・snake_case API・仮想 clarity モジュール・sys.settrace ラインデバッガ
│   │   ├── Terrain.ts                    # ハイトマップ地形（terrain3d）高さ・法線サンプリング、バイオーム、スキャッター点生成、カメラ地形ガード
│   │   └── UIWidget.ts                   # ゲーム内オーバーレイ UI（button / label / bar / crosshair / hotbar / minimap）の型定義とファクトリ
│   ├── fx/
│   │   └── ParticleSystem.ts             # 寿命・空気抵抗・縮小付き 3D パーティクル管理（ThreeRenderer の InstancedMesh で描画）
│   ├── physics/
│   │   ├── Collision.ts                  # 3D AABB / Sphere の MTV 衝突判定・SpatialHashGrid・サブステップ対応 stepPhysics
│   │   ├── IPhysicsEngine.ts             # 物理エンジン差し替え用の共通インターフェース（Strategy パターン）
│   │   ├── RapierPhysics.ts              # @dimforge/rapier3d-compat（Wasm）を用いた 3D 剛体物理実装と Entity 双方向同期
│   │   ├── Raycast.ts                    # Scene 内全 Entity（AABB / Sphere / OBB / terrain3d）対象の汎用 3D レイキャスト（raycastScene）
│   │   └── SimpleAABBPhysics.ts          # Collision.ts の自作物理をラップしたデフォルト物理実装
│   ├── packs/                            # ジャンル固有拡張パック（コア層から物理分離）
│   │   ├── voxel/                        # registerVoxelPack / voxelBuilder
│   │   └── royale/                       # registerRoyalePack / botAI / buildGrid / safeZone / CombatRoyaleOverlays
│   ├── renderer/
│   │   ├── AdventureVisuals.ts           # オープンワールド・冒険系高精細 3D ビジュアルプリセット
│   │   ├── DebugVisuals.ts               # コライダーワイヤーフレーム & X線デバッグ可視化（速度/重力・Raycast 光線・グリッド）
│   │   ├── EntityMeshFactory.ts          # ThreeRenderer.ts から分離した Entity メッシュ生成・glTF アニメ同期・安全なリソース解放モジュール
│   │   ├── FpsEquipmentModels.ts         # FPS 武器・ツルハシ・ダイヤ剣・グライダーの純粋メッシュビルダー
│   │   ├── FpsWeaponRigView.ts           # ThreeRenderer.ts から分離した FPS/肩越しカメラ武器リグ・リコイル・スイング・グライダー描画
│   │   ├── IRenderer.ts                  # 描画層の抽象インターフェース（CameraMode・CameraPose・GizmoMode・感度/Y軸反転/FOV・RenderStats）
│   │   ├── KartVisuals.ts                # レースゲーム用高精細カート・コースオブジェクトビルダー
│   │   ├── OcarinaVisuals.ts             # Blocka Ocarina（時のオカリナ風）用 17 種高精細 3D ビジュアルプリセットビルダー
│   │   ├── OdysseyVisuals.ts             # Blocka Odyssey（箱庭アクション風）用 7 種高精細 3D ビジュアルプリセットビルダー
│   │   ├── PrimitiveGeometries.ts        # 汎用プリミティブジオメトリ生成・フォーカス距離計算・角度補間
│   │   ├── RendererEnvironmentSync.ts    # 空・フォグ・ライト・SkyDome・IBL 環境同期モジュール
│   │   ├── RoyaleVisuals.ts              # バトロワ用バトルバス・ラマ・宝箱・補給物資・建築プロップ高精細ビルダー
│   │   ├── SkyDome.ts                    # 時間帯プリセット別の GLSL 空ドーム＆PMREM 環境光反射（IBL）生成
│   │   ├── SplineHandleEditor.ts         # splineRoad3d 制御点 3D ドラッグハンドル管理
│   │   ├── SplineRoadMesh.ts             # SplinePath から連続ロード（アスファルト/縁石/路肩/立体デッキ/反重力レール）を生成するメッシュビルダー
│   │   ├── StaticBatchUtils.ts           # 静的バッチング対象判定ユーティリティ
│   │   ├── StaticBatcher.ts              # 静的 Voxel / プリミティブ InstancedMesh 自動バッチング管理
│   │   ├── SurfaceTextures.ts            # 草原・砂・岩・木・道路・雪の自動判定＆プロシージャル 256×256 タイリング材質/バンプマップパック
│   │   ├── TerrainMesh.ts                # terrain3d 用頂点カラー付き連続ハイトマップメッシュビルダー
│   │   ├── ThreeRenderer.ts              # Three.js 汎用描画コア（ThreeRendererOptions.overlays 注入・PointerLock/右ドラッグ視点・動的 FOV・非有限値ガード）
│   │   ├── VisualPresetInstancer.ts      # 静的・複数配置の visualPreset 向け GPU インスタンシング管理
│   │   ├── VisualPresetRegistry.ts       # 高精細 3D モデル基盤の汎用レジストリ（全 51 種・冒険/オカリナ/オデッセイ/レース/バトロワ共通）
│   │   ├── VoxelTextures.ts              # プロシージャル 16×16 ピクセルアートのボクセル材質パックとホットバーアイコン生成
│   │   └── WaterShader.ts                # GLSL リアル水面・滝シェーダー
│   └── __tests__/                        # Vitest 41 ファイル / 225 テスト（コア・物理・描画・Pyodide/WebWorker・AI MCP・BYOK・FPS/設定・編集操作・Ocarina/Odyssey・全11厳選サンプル検証）
├── games/                                # アプリ固有のゲームロジック & 体験コンテンツ
│   ├── AssetCatalog.ts                   # 自然・建築・キャラ/敵・ギミック・レース・オカリナ/オデッセイ等の内蔵アセットカタログ（全 42 種）
│   ├── BreakoutSampleGame.ts             # Custom Script + BehaviorSystem で構築した 3D ブロック崩し実装例
│   ├── DemoGame.ts / PlatformerGame.ts / SandboxGame.ts # 汎用 BehaviorSystem 構成のデモ＆サンドボックス
│   ├── KartSampleGame.ts                 # Blocka Kart GP（12台・3周レース・ベストラップ記録・SplinePath + Minimap）
│   ├── TutorialScenes.ts                 # STEP 1〜3 構成 全 11 種の厳選サンプル＆ハイライト統合カタログ
│   ├── WorldPresets.ts                   # 朝/昼/夕/夜 × 9 種広大ワールドのシーン生成プリセット
│   └── scenes/                           # 大型サンプルの分割モジュール
│       ├── BattleRoyaleScene.ts          # Blocka Royale（バトルバス降下・3武器・建築・ストーム・Bot 3体・肩越し視点）
│       ├── BlockaCraftScene.ts           # BlockaCraft（52×52 ボクセル谷・町・洞窟・要塞・ツルハシ＆ダイヤ剣）
│       ├── BrShared.ts                   # バトロワ共通スクリプト・ルール定数
│       ├── OcarinaKingdomScene.ts        # Blocka Ocarina（時のオカリナ風：コキリの森/ハイラル平原/時の神殿/Z注目/オカリナ演奏/ゴーマ戦＆万魔殿）
│       ├── OdysseyKingdomScene.ts        # Blocka Odyssey（マリオ オデッセイ風：3段ジャンプ/帽子投げ/カエル変身/2D壁土管/パワームーン6個）
│       └── OpenWorldQuestScene.ts        # 広大ハイランド恐竜探索（360m terrain3d オープンワールド）
├── utils/
│   ├── aiByokClient.ts                   # Web AI Studio 用 BYOK 直接呼び出しクライアント（Gemini / OpenAI / Anthropic / OpenAI互換・sessionStorage限定・自動修復ループ）
│   ├── autosave.ts                       # localStorage 自動保存・復元・不正データ耐性・時刻フォーマット
│   ├── buildInfo.ts                      # ビルド SHA 参照用ヘルパー（現在エントリポイント未接続・予備モジュール）
│   ├── exportHtml.ts                     # ProjectJSON を #blocka-project に埋め込む単一 HTML パッケージ生成
│   ├── kartBestTimes.ts                  # Blocka Kart GP のベストタイム永続化＆フォーマット
│   ├── myProjects.ts                     # IndexedDB / localStorage によるマイプロジェクト保存・一覧・サムネイル圧縮
│   ├── shareUrl.ts                       # CompressionStream('gzip') + Base64URL による #play=gz.... 共有プレイ URL
│   └── userSettings.ts                   # マウス感度・Y軸反転・FPS FOV・マスター/BGM/SE 音量の永続化＆クランプ
└── workers/
    └── pyodide.worker.ts                 # Vite Module Worker エントリーポイント（pyodideWorkerHandler 起動）
```

---

## 3. Scene / Entity / SoundManager / 物理 / UI 連携の仕組み

### 3-1. エントリーポイントと全体データフロー
- **アプリ起動**: `index.html` → `src/main.tsx` → `src/App.tsx` が `GameEngine` を生成し、`await engine.start()` で `physics.init()` → `renderer.init(container)` → `input.attach(window)` → `requestAnimationFrame` ループを開始します（URL ハッシュ `#play=...` がある場合は自動でプレイ専用モード起動）。
- **ライブラリ利用**: `src/engine/index.ts` から `GameEngine`（別名 `Engine`）、`Scene`、`Entity`、`EntityEditingOps`、`BehaviorSystem`、`ScriptRuntime`、`SplinePath`、`Terrain`、`raycastScene`、`ThreeRenderer`、`VisualPresetRegistry`、`SimpleAABBPhysics`、`RapierPhysics`、`SoundManager` 等をインポートして利用します。

```text
[App.tsx / TopToolbar / DebugPanel / CommandPaletteModal / StudioModalsHost]
   │ 1. 操作コールバック (play, stopPlay, copy/paste, align/distribute, switchLevel, ...)
   ▼
[GameEngine (Engine.ts + EntityEditingOps.ts + ProjectLevelManager.ts)] ──(60Hz 固定ステップ)──┐
   │                                                                                           │
   ├──► [IPhysicsEngine] (SimpleAABB / Rapier3D)                                               │
   │       └─ step(scene, dt) -> CollisionEvent[]                                              │
   ├──► [IGameLogic] (SandboxGame -> BehaviorSystem)                                           │
   │       ├─ 汎用 Behavior (Core 19 + Voxel 1 + Royale 3)                                     │
   │       └─ ScriptRuntime (Pyodide Python 3.14 実行)                                         │
   ├──► [ParticleSystem] / [SoundManager] (Master / BGM / SE 独立音量)                         │
   ├──► [IRenderer] (ThreeRenderer + EntityMeshFactory + FpsWeaponRigView + VisualPresetInstancer)
   │       └─ render(scene, particles, dt)                                                     │
   │                                                                                           │
   └──► リスナー通知（スナップショット / HUD / 変数 / PointerLock 分離通知） ──┴──► [React UI]
```

### 3-2. 主要クラス・モジュールの責務
- **`GameEngine`（`Engine.ts` + `EntityEditingOps.ts` + `ProjectLevelManager.ts`）**: 60Hz 固定ステップループ、Edit/Play 自動ロールバック、Undo/Redo（50件）、階層複製・クリップボード（レベル跨ぎ貼付対応）・グループ化・整列・均等配置・地形スナップ、マルチステージ、Prefab、変数、JSON v2/v1 入出力。
- **`ThreeRenderer`（`ThreeRenderer.ts` + `EntityMeshFactory.ts` + `FpsWeaponRigView.ts` + `RendererEnvironmentSync.ts` + `VisualPresetInstancer.ts` + `StaticBatcher.ts`）**: 2D/3D/FPS カメラ、PointerLock＆右ドラッグ視点操作（感度・Y軸反転・FOV・肩越し視点）、高精細ビジュアルプリセット＆GPU インスタンシング、GLSL 空・水面・地形メッシュ、Gizmo/OrbitControls。
- **`ScriptRuntime`（`ScriptRuntime.ts` + `script/pythonBootstrap.ts` + `script/PythonWorkerClient.ts` + `script/pyodideWorkerHandler.ts`）**: Pyodide（CPython 3.14 Wasm）遅延＆事前ロード実行基盤、コード単位 LRU キャッシュ、`clarity` 仮想モジュール、`sys.settrace` ラインデバッガ、および **Pyodide WebWorker 分離実行**（AST 検証オフロード＋Play モード任意 Worker 分離＋Watchdog タイムアウト強制終了＆自動再起動）。
- **`SoundManager`（`SoundManager.ts`）**: Web Audio API プロシージャル効果音・3D 空間オーディオ・BGM シーケンサー（マスター / BGM / SE 独立音量制御）。

---

## 4. 実装済み機能と、残っている今後の拡張余地

### 実装済み機能
- **汎用コア＆パフォーマンス基盤**: 60Hz 固定ステップループ、Edit / Play 自動ロールバック、Undo/Redo（50件）、マルチステージ、Prefab、変数、`raycastScene`、`SplinePath`、`terrain3d` ハイトマップ地形、`VisualPresetRegistry`（全 51 種）＋`VisualPresetInstancer`（GPU インスタンシング）、静的ボクセル `InstancedMesh` 自動バッチング、`CharacterModel`（20 プリセット・5 体型）、`ScriptRuntime`（Pyodide CPython 3.14・WebWorker 分離＆Watchdog 保護対応・全 23 種 Behavior プラグイン）。
- **エディタ制作体験**: `Ctrl/Cmd+K` コマンドパレット＆オブジェクト高速検索、`Ctrl/Cmd+S` クイック保存、`Ctrl/Cmd+C/V` クリップボード（レベル跨ぎ＆親子構造維持）、`Ctrl/Cmd+G` グループ化、`Ctrl/Cmd+A` 全選択、`Q` スナップ切替、複数選択の **整列（Align X/Y/Z）＆均等配置（Distribute X/Y/Z）**、Inspector の **±90°回転／位置・回転・サイズ一発リセット**、ObjectBrowser の **インライン名前変更**、3 段階 UI モード、マイプロジェクト保存（サムネイル付き）、4 種専門スタジオ（Character / Object / VFX / Background）＋ AI Studio（Web AI ビルダー・選択エンティティ限定リミックスガード・4 種ブループリント・27 MCP ツール連携・Pyodide WebWorker 切替）。
- **操作性＆マルチデバイス対応**: FPS ポーズメニュー＆設定永続化（マウス感度・Y軸反転・FOV・BGM/SE 音量）、PointerLock 中ヒント自動非表示＆ホットバー回避、右ドラッグ視点の解除漏れガード、フォーカス喪失時のキー張り付き防止、モバイル／タブレット向け専用タッチ UI（Kart / BlockaCraft 剣対応 / Blocka Royale 武器・視点・建築モード対応）。
- **ゲーム・サンプル（7 大ハイライト＋全 11 厳選サンプル）**: `Blocka Ocarina`（時のオカリナ風：Z注目・オカリナ演奏・時の扉・マスターソード・ゴーマ戦＆万魔殿）、`Blocka Odyssey`（オデッセイ風：3段ジャンプ・帽子投げ・カエル変身・2D 壁土管・パワームーン 6 個）、`BlockaCraft`（52×52 広大ボクセル谷・町・洞窟・要塞）、`Blocka Royale`（バトルバス降下・3武器・建築・ストーム・Bot 3体・肩越し視点）、`Blocka Kart GP`（12台・3周レース・ベストラップ記録）、`広大ハイランド恐竜探索`（360m `terrain3d` オープンワールド）、3D ブロック崩し、ほか全 11 サンプル（STEP 1〜3）。
- **品質保証＆CI**: `npm run typecheck`（エラー 0 件）、`npm run lint`（`eslint src --max-warnings 0` 警告 0 件）、Vitest **41 ファイル / 225 テスト** 全 Pass、`npm run test:mcp`（27 ツール・Resources/Prompts・ヘッドレス直結検証）、`npm run verify:scene`、`npm run eval:ai`（AI 生成ベンチマーク 6 ケース / 29 Goal Contracts）、`npm run build` / `npm run build:app`、GitHub Actions CI & Tauri v2 EXE ビルドワークフロー。

### 今後の拡張余地
1. **単体 HTML 書き出し（`src/utils/exportHtml.ts`）のフル機能化**
   - 簡易スタンドアロン HTML 出力は軽量シーン向けであり、Pyodide スクリプト・`RapierPhysics`・全シェーダーを含む完全版には `npm run build:player`（アプリバンドル注入）を利用する構成です。
2. **残り大型モジュールのさらなる分割余地**
   - `ThreeRenderer.ts`（`EntityMeshFactory` / `FpsWeaponRigView` / `RendererEnvironmentSync` / `DebugVisuals` / `StaticBatcher` 分離済み）、`Engine.ts`（`EntityEditingOps` / `ProjectLevelManager` 分離済み）、`App.tsx`（`StudioModalsHost` 分離済み）に続き、`CharacterModel.ts`・`InspectorPanel.tsx`・`ScriptEditorModal.tsx`・`KartVisuals.ts` には今後の分割余地があります。
3. **大容量アセットの外部ストレージ／クラウド同期**
   - 現在は IndexedDB / localStorage と Data URL によるローカル完結構成のため、大容量 `.glb` モデルやプロジェクトのクラウド共有には外部オブジェクトストレージ連携が拡張候補となります。
