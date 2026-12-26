# Clarity Engine / Clarity Studio (`clarity-engine` v0.1.0, 旧 BlockaGameEngine) — プロジェクト全体構成ガイド

TypeScript + React + Three.js による **2D / 2.5D / 3D / FPS ハイブリッド汎用ゲームエンジン 兼 ブラウザ上ノーコード／スクリプト拡張エディタ**。
コアエンジン（`src/engine/`）は「どのジャンルでも使える汎用プリミティブ（Raycast・スプライン経路・追従カメラ・Custom Script ランタイム・物理・描画）」を提供し、ジャンル固有のゲームルールはエディタ内 `Script` Behavior や `IGameLogic` 拡張で自由に実装する **2 層ハイブリッド設計** を採用しています。`src/engine/` は単体の npm パッケージ（ES / CJS + `.d.ts`）としてビルド・再利用可能です。

- **リポジトリ種別**: Vite + React アプリケーション 兼 npm ライブラリパッケージ（`package.json`）
- **主要 npm スクリプト**:
  - `npm run dev`: Vite 開発サーバー起動
  - `npm run typecheck`: `tsc --noEmit`
  - `npm test`: `vitest run`（現在 30 ファイル / 149 テスト）
  - `npm run build`: `vite build && tsc -p tsconfig.lib.json`（`dist/index.mjs`, `dist/index.cjs`, `dist/index.d.ts` を生成）
  - `npm run build:app`: `vite build --config vite.config.app.ts`（`dist-app/` へアプリ・Tauri 向け Web バンドルを生成）
  - `npm run mcp`: 依存ゼロのローカル専用 MCP + WebSocket ブリッジ起動（`127.0.0.1:4175`）
  - `npm run test:mcp`: MCP サーバーのスモークテスト（24 ツール・認証/Origin 拒否・大容量 PNG 分割中継）
  - `npm run verify:scene -- <scene.json>`: ブラウザ不要のヘッドレス検証 CLI（`diagnoseScene` + `play_and_inspect`）

---

## 1. 使用技術・主要ライブラリ（`package.json`）

### Runtime `dependencies`
| パッケージ | バージョン指定 | 用途 |
|---|---|---|
| `react` | `^18.3.1` | エディタ UI・HUD・オーバーレイ描画 |
| `react-dom` | `^18.3.1` | DOM マウント |
| `three` | `>=0.160.0`（`peerDependencies` にも指定） | WebGL 3D/2D 描画・カメラ・ギズモ・ポストプロセス・glTF 読込 |
| `@dimforge/rapier3d-compat` | `^0.14.0` | WebAssembly 製 3D 剛体物理エンジン（`RapierPhysics` で任意切替） |
| `pyodide` | `314.0.8` | WebAssembly 製 CPython 3.14 ランタイム（遅延ロード、`public/pyodide/` へオフライン配信用アセット配置） |

### 開発ツール・型定義（`devDependencies` / `overrides`）
| パッケージ | バージョン指定 | 用途 |
|---|---|---|
| `typescript` | `^5.7.2` | 型チェック（`strict: true`）・`.d.ts` 生成 |
| `vite` | `^6.0.3` | 開発サーバー・ライブラリバンドル（`src/engine/index.ts` → ES/CJS） |
| `@vitejs/plugin-react` | `^4.3.4` | React JSX / Fast Refresh サポート |
| `vitest` | `^5.1.2` | ユニットテストランナー |
| `@types/three` | `^0.170.0` | Three.js 型定義 |
| `@types/react` / `@types/react-dom` | `^18.3.12` / `^18.3.1` | React 18 型定義 |
| `rollup` | `npm:@rollup/wasm-node@^4.71.1`（`overrides` あり） | Windows / Wasm 環境向け Rollup バンドラ |

### ライブラリビルド構成
- **`vite.config.ts`**: `build.lib` エントリ `src/engine/index.ts`、出力形式 `['es', 'cjs']`、`external: ['three', /^three\/.*/, '@dimforge/rapier3d-compat', 'pyodide', /^pyodide\/.*/]`（OneDrive 同期ロック対策で一時ディレクトリを `cacheDir` に使用）。
- **`tsconfig.lib.json`**: `src/engine/**/*`（`__tests__` 除外）を対象に `declaration: true`, `emitDeclarationOnly: true` で `dist/` へ型定義を出力。

---

## 2. `src/` 配下のディレクトリ構造と各ファイルの役割

```text
src/
├── main.tsx                              # React アプリのエントリーポイント（#root へ <App /> をマウント）
├── index.css                             # グローバルリセット・ダーク背景・基本文字サイズ（15px）定義
├── App.tsx                               # 3D ビューポート・HUD・UIWidget 描画・チュートリアルガイド・共有 URL 復元を統合するルート画面
├── components/
│   ├── AssetBrowserDrawer.tsx            # Unity 風下部の内蔵アセット（自然・建築・キャラ/敵・ギミック）＆自作 Prefab ブラウザ＋スタンプ配置 UI
│   ├── CharacterStudioModal.tsx          # 3D ターンテーブルプレビュー・表情/帽子/装備/色/体格編集付きのキャラクター作成モーダル
│   ├── CodeEditor.tsx                    # 行番号・構文ハイライト・4スペース Tab インデント・即時構文チェック付きの汎用 Python 3 コードエディタ
│   ├── codeHighlight.ts                  # Python 3 用トークナイザ・シンタックスハイライト・CPython ast.parse 構文検証ユーティリティ
│   ├── DebugPanel.tsx                    # 4 タブ（Scene / UI / World / Games）統合シェル・Viewport/Gizmo・Part Palette 管理パネル
│   ├── HelpTooltipLayer.tsx              # data-help 属性のイベント委譲によるホバー＆キーボードフォーカス対応フローティング説明ツールチップ
│   ├── MinimapWidget.tsx                 # trackTag / playerTag / markerTag の Entity 群を 10Hz で SVG 描画する汎用ミニマップ UIWidget
│   ├── ObjectBrowser.tsx                 # 親子ツリー＆タグ別フォルダ折りたたみ・検索・表示切替・フォーカス操作付きのオブジェクトブラウザ
│   ├── ScriptEditorModal.tsx             # 非ブロッキング Python 3 (Pyodide) Script エディタ（フローティング移動/リサイズ/最小化・左/下ドック・全画面・別窓ポップアウト・ステータス表示・BP/ステップ/コールスタック/呼出履歴デバッガ）
│   ├── UIWidgetOverlay.tsx               # ゲーム内 UIWidget（button / label / bar / crosshair / hotbar / minimap）オーバーレイ描画コンポーネント
│   └── editor/                           # DebugPanel / App から分割したタブ別 UI・プリセットモジュール（React.memo 最適化）
│       ├── editorStyles.ts               # エディタ共通スタイル・プリセット定数・数値パースユーティリティ
│   ├── GamesTab.tsx                  # Featured Games & STEP 1〜4 構成 24 種チュートリアル一覧タブ
│       ├── InspectorPanel.tsx            # 選択 Entity 詳細設定（Transform・Shape・Texture・Physics・Blueprint・Script・PathFollower）
│       ├── partPresets.ts                # 初期 HUD/Snapshot 定数・サンプルゲーム生成・汎用パーツプリセット生成ファクトリ
│       ├── UITab.tsx                     # ゲーム内 UIWidget（button / label / bar / crosshair / hotbar / minimap）編集タブ
│       └── WorldTab.tsx                  # マルチステージ・テンプレート・環境・BGM/カスタム音声・変数・Prefab・保存/共有/HTML出力タブ
├── engine/                               # 汎用ゲームエンジン本体（npm パッケージ化対象）
│   ├── index.ts                          # 公開 API のバレルエクスポート（ライブラリエントリーポイント）
│   ├── version.ts                        # エンジン名・バージョン（ENGINE_VERSION）・作者メタデータ定義
│   ├── audio/
│   │   └── SoundManager.ts               # Web Audio API によるプロシージャル効果音・3D 空間オーディオ・BGM シーケンサー
│   ├── core/
│   │   ├── Behaviors.ts                  # 固定 4 フェーズ（Input/AI → Movement → Combat/Build → Damage/Cleanup）オーケストレーター＆ファサード
│   │   ├── behaviors/                    # 汎用コア Behavior プラグイン群（Core 19 種のみ）
│   │   │   ├── types.ts                  # 全 23 種 Behavior 型・BehaviorPackId・BehaviorPhase・BehaviorUIMode・BehaviorPlugin 契約
│   │   │   ├── catalog.ts                # BEHAVIOR_CATALOG / CORE_BEHAVIOR_CATALOG / GENRE_BEHAVIOR_CATALOG / パック別フィルタ & createDefaultBehavior()
│   │   │   ├── registry.ts               # フェーズ別プラグインレジストリ（BehaviorRegistry）
│   │   │   ├── shared.ts                 # TransformTracker / carryPassengersOnPlatform / WaterSplashRunner
│   │   │   ├── health.ts                 # Phase 1: Health / Shield / applyDamage（無敵時間・誤射防止・onZeroEvent・被弾音分化・木/石/鉄ドロップ）
│   │   │   └── plugins/                  # 汎用 18 プラグイン（playerControl / chase / lookAt / patrol / particleEmitter / soundSource / spinner / pathFollower / chaseCamera / spawner / projectile / blueprint / script / jumpPad / collectible / triggerAction / hazard / goal）
│   │   ├── script/                       # ScriptRuntime.ts から分離したテンプレート・Python ブートストラップ
│   │   │   ├── pythonBootstrap.ts        # Pyodide CPython 3.14 ブートストラップ・プロキシ・AST 検証・ラインデバッガ Python 実装
│   │   │   └── scriptTemplates.ts        # 組み込み SCRIPT_TEMPLATES 定数・型定義
│   │   ├── CharacterModel.ts             # character3d 用の滑らかな曲面プロシージャル 3D キャラリグ生成・256px 曲線顔テクスチャ・待機/歩行/走行/ジャンプアニメ
│   │   ├── Engine.ts                     # 固定タイムステップループ（1/60s）・Edit/Play 切替・マルチステージ・Undo/Redo・描画/物理/UI 通知を統括する GameEngine
│   │   ├── Entity.ts                     # Entity / Transform / Renderable 型定義、UUID 生成、複製、型付き components 操作ヘルパー
│   │   ├── GameContext.ts                # コアとゲームロジックを分離する IGameLogic / GameContext / HudState インターフェース
│   │   ├── HistoryManager.ts             # SceneJSON スナップショットによる Undo / Redo スタック（上限 50 件）
│   │   ├── InputManager.ts               # キーボード入力状態（押下中/瞬間押下/離上）管理とフォーム入力中の誤動作防止
│   │   ├── Path.ts                       # Catmull-Rom 3D スプライン経路補間・投影・バンク角基底変換（SplinePath, basisToEulerXYZ）
│   │   ├── pythonCoach.ts                # 日本語エラー「先生モード」・コードの臭い診断・1行チャレンジ・Behavior→Python 解説
│   │   ├── educationPresets.ts           # 物理手触りプリセット 4 種 & Unity / Unreal 概念対応表
│   │   ├── sceneSchema.ts                # 外部 AI 連携 Step 1: SceneJSON 厳密バリデーター・diagnoseScene() 空間/ゲームプレイ診断・軽量サマリー・AI仕様書自動生成
│   │   ├── aiBridge.ts                   # 外部 AI 連携 Step 2: 24 ツール制御コントローラ（get_ai_spec / list_assets / list_character_presets / validate_scene / export_scene / apply_batch / set_variables / load_sample / load_world_preset / manage_levels / clear_scene / delete_ui_widget / traceEvery / collisionSummary 等）& 127.0.0.1 限定 WebSocket 自動再接続クライアント（sessionStorage・非ブロッキング確認対応・接続時 Pyodide 事前ロード）
│   │   ├── aiEducation.ts                # 外部 AI 連携 Step 3: SceneJSON/Python Diff 日本語解説・作業リプレイ・穴あきゲーム課題生成
│   │   ├── Scene.ts                      # Entity 管理（Map）・親子階層（行列回転/スケール差分伝播）・Prefab・ゲーム変数・環境設定・UIWidget・JSON v2/v1 シリアライズ
│   │   ├── ScriptRuntime.ts              # Pyodide (CPython 3.14 Wasm) 遅延ロード実行基盤・snake_case API プロキシ・仮想 clarity モジュール・sys.settrace ラインデバッガ（BP/ステップ/コールスタック/呼出履歴）
│   │   └── UIWidget.ts                   # ゲーム内オーバーレイ UI（button / label / bar / crosshair / hotbar / minimap）の型定義とファクトリ
│   ├── fx/
│   │   └── ParticleSystem.ts             # 寿命・空気抵抗・縮小付き 3D パーティクル管理（ThreeRenderer の InstancedMesh で描画）
│   ├── physics/
│   │   ├── Collision.ts                  # 3D AABB / Sphere の MTV 衝突判定・SpatialHashGrid・サブステップ対応 stepPhysics
│   │   ├── IPhysicsEngine.ts             # 物理エンジン差し替え用の共通インターフェース（Strategy パターン）
│   │   ├── RapierPhysics.ts              # @dimforge/rapier3d-compat（Wasm）を用いた 3D 剛体物理実装と Entity 双方向同期
│   │   ├── Raycast.ts                    # Scene 内全 Entity（AABB / Sphere）対象の汎用 3D レイキャスト（raycastScene）
│   │   └── SimpleAABBPhysics.ts          # Collision.ts の自作物理をラップしたデフォルト物理実装
│   ├── packs/                            # ジャンル固有拡張パック（コア層から物理分離）
│   │   ├── voxel/
│   │   │   ├── index.ts                  # registerVoxelPack / VOXEL_PACK_ID
│   │   │   └── voxelBuilder.ts           # ボクセル破壊・設置・ホットバー切替プラグイン
│   │   └── royale/
│   │       ├── index.ts                  # registerRoyalePack / CombatRoyaleOverlays / ROYALE_PACK_ID
│   │       ├── botAI.ts                  # BotAI（DEFEND / ROTATE / COMBAT / ROAM 4状態FSM）
│   │       ├── buildGrid.ts              # BuildGrid（4m×3m グリッド建築）
│   │       ├── safeZone.ts               # SafeZone（縮小ストーム・貫通ダメージ）
│   │       └── CombatRoyaleOverlays.ts   # ThreeRendererOverlay 実装（頭上 HP/シールド・建築ゴースト・ストーム・Bot バッジ）
│   ├── renderer/
│   │   ├── DebugVisuals.ts               # コライダーワイヤーフレーム & X線デバッグ可視化（速度/重力・Raycast 光線・グリッド）
│   │   ├── FpsEquipmentModels.ts         # FPS 武器・グライダーの純粋メッシュビルダー
│   │   ├── IRenderer.ts                  # 描画層の抽象インターフェース、CameraMode（2d/3d/fps）・CameraPose・GizmoMode・RenderStats 定義
│   │   ├── PrimitiveGeometries.ts        # 汎用プリミティブ（角丸 box3d / sphere / cylinder / cone / capsule / torus / plane）ジオメトリ生成・角度補間
│   │   ├── SkyDome.ts                    # 時間帯プリセット（朝/昼/夕/夜）別の GLSL 空ドーム（太陽/月・FBM 雲・星空・レイヤー分解・GLSL連動）＆ PMREM 環境光反射（IBL）生成
│   │   ├── SplineHandleEditor.ts         # splineRoad3d 制御点 3D ドラッグハンドル管理
│   │   ├── SplineRoadMesh.ts             # SplinePath から継ぎ目のない連続ロード（アスファルト/赤白縁石/路肩/立体デッキ/反重力レール）を生成するメッシュビルダー
│   │   ├── StaticBatcher.ts              # 静的 Voxel / プリミティブ InstancedMesh 自動バッチング管理
│   │   ├── SurfaceTextures.ts            # 草原・砂・岩・木・道路・雪の自動判定＆プロシージャル 256×256 タイリング材質/バンプマップパック
│   │   ├── ThreeRenderer.ts              # Three.js 汎用描画コア（ThreeRendererOptions.overlays で拡張オーバーレイを注入）
│   │   ├── VoxelTextures.ts              # プロシージャル 16×16 ピクセルアートのボクセル材質パックとホットバーアイコン生成
│   │   └── WaterShader.ts                # GLSL リアル水面・滝シェーダー（波・空反射・コースティクス・太陽光・波紋・泡・レイヤー分解・GLSL連動）
│   └── __tests__/
│       ├── AIEducation.test.ts           # AI × 教育（Python/Scene Diff 日本語解説・穴あき教材生成/採点・履歴リプレイ）のテスト
│       ├── AIMcpBridge.test.ts           # AI 連携 Step 2（全 20 ツール・非ブロッキング確認・自動再接続・validate_scene/export_scene・apply_batch・load_sample・clear_scene・delete_ui_widget 等）のテスト
│       ├── BehaviorPacks.test.ts         # Behavior パック分類（Core 19 / Voxel 1 / Royale 3）・物理分離・overlay 注入のテスト
│       ├── AISchemaAndSafety.test.ts     # AI 連携 Step 1（SceneJSON 検証・循環検出・軽量サマリー・Python AST 安全ゲート・仕様書自動生成）のテスト
│       ├── AssetCatalog.test.ts          # AssetCatalog（20種マルチパーツ親子構造）＆スタンプ配置 API（spawnEntitiesBatch / spawnPrefabAt）のテスト
│       ├── Behaviors.test.ts             # BehaviorSystem（PlayerControl / Patrol / Chase / Blueprint 等）のユニットテスト
│       ├── BuildGrid.test.ts             # BuildGrid（スナップ/4方向ramp姿勢/資材消費/重複防止/弾遮蔽・破壊）のテスト
│       ├── CharacterAndBrowser.test.ts   # CharacterModel（生成/アニメ/JSON保存）＆ ObjectBrowser（親子ツリー/タググルーピング）のテスト
│       ├── CodeHighlight.test.ts         # codeHighlight.ts の Python トークン分割・CPython ast.parse 構文エラー行検出テスト
│       ├── Collision.test.ts             # AABB / Sphere MTV・SpatialHashGrid・stepPhysics のユニットテスト
│       ├── EndToEndFlow.test.ts          # 制作〜グループ化〜一括編集〜カスタム音声〜Play/Log〜Stop〜共有/HTML/自動保存の統合 E2E テスト
│       ├── EngineLifecycle.test.ts       # GameEngine の Undo/Redo・マルチステージ・Prefab・複数選択・変数通知バッチ・ロールバックテスト
│       ├── EnvironmentVisuals.test.ts    # SkyDome（GLSL太陽/雲/星/IBL）・SurfaceTextures（判定・タイル倍率）・GameEngine 環境切替のテスト
│       ├── GenericEngine.test.ts         # Raycast・SplinePath・ScriptRuntime（SplinePath連携＆キャッシュ上限）・SoundManager テンポ/トーン・minimap UIWidget のテスト
│       ├── HealthBehavior.test.ts        # Health / Shield / applyDamage / 射撃場 / Python 射撃スクリプト実行のユニット・統合テスト
│       ├── HistoryManager.test.ts        # HistoryManager の Undo / Redo・上限管理のユニットテスト
│       ├── InputManager.test.ts          # InputManager のキー状態遷移・フォーム入力除外のユニットテスト
│       ├── KartScriptGame.test.ts        # 汎用パーツ＋Script（KartRaceController）＋Minimap 構成の Blocka Kart GP シーン＆走行テスト
│       ├── Phase1Foundation.test.ts      # Clarity Engine メタ・4フェーズ実行順・全20プラグイン登録/minUIMode・親子回転/スケール伝播・OBB Raycast・Entity物理材質シリアライズのテスト
│       ├── Phase3Education.test.ts       # Phase 3（1f実行/スロー/プロファイラ/X-Ray/先生モード/臭い診断/1行課題/プリセット/対応表）のテスト
│       ├── PythonRuntime.test.ts         # Pyodide CPython 3.14 仕様準拠（class/@dataclass/match/with/yield/stdlib）・clarity 仮想モジュール・全テンプレート/サンプル検証・LRU上限テスト
│       ├── RapierPhysics.test.ts         # Rapier3D Wasm の Entity 別 friction / restitution / lockRotations テスト
│       ├── SafeZoneAndBotAI.test.ts      # SafeZone 縮小/貫通ダメージ・dropStone/dropMetal・BotAI 4状態FSM のテスト
│       ├── Scene.test.ts                 # Scene の親子階層・Prefab・変数・JSON v2/v1 復元のユニットテスト
│       ├── ShareAndExport.test.ts        # shareUrl.ts（gzip/#play=往復）＆ exportHtml.ts（HTML生成・XSSエスケープ）のユニットテスト
│       ├── SoundManager.test.ts          # SoundManager の音量・ミュート・BGM 制御のユニットテスト
│       ├── Tutorials.test.ts             # 全 17 チュートリアル（STEP 1〜4 ロードマップ・#1 広大マップ入門・#17 射撃場含む）の検証テスト
│       ├── WaterShader.test.ts           # WaterShader（判定・時間帯色・水平水面/円形池/滝・uniform更新・解放）＆ GameEngine 切替＆ Water プリセットのテスト
│       └── WorldPresets.test.ts          # 6 種ワールドバイオーム × 4 種時間帯（24 通り）の生成・JSON 往復検証テスト
├── games/                                # アプリ固有のゲームロジック & 体験コンテンツ
│   ├── AssetCatalog.ts                   # 自然・建築・キャラ/敵・ギミック・レース計 25 種の親子構造内蔵アセットカタログ（スタンプ配置対応）
│   ├── BreakoutSampleGame.ts             # Custom Script（Paddle/Ball）+ BehaviorSystem で構築した 3D ブロック崩し実装例
│   ├── DemoGame.ts                       # 汎用 BehaviorSystem 構成の見下ろし型アクションデモ
│   ├── KartSampleGame.ts                 # 汎用 Scene（SplinePath + KART_CONTROLLER_SCRIPT + UIWidget label/bar/minimap）で 12台・3周レースを組むサンプル＆薄い IGameLogic ラッパー
│   ├── PlatformerGame.ts                 # 汎用 BehaviorSystem 構成のマリオ風横スクロールデモ
│   ├── SandboxGame.ts                    # BehaviorSystem を駆動し、基準フロアから自由にゲーム構築できるサンドボックス用 IGameLogic
│   ├── TutorialScenes.ts                 # 広大マップ入門を #1 に据えた STEP 1〜4 構成 24 種の「〇〇を作ろう」チュートリアル定義（#17 射撃場＆建築・#18〜23 BR 6レッスン・#24 ミニバトロワ）
│   └── WorldPresets.ts                   # 朝/昼/夕/夜 × 6 種広大ワールド（平原・山と湖・海と島・川と渓谷・砂漠・街並み）のシーン生成プリセット
└── utils/
    ├── autosave.ts                       # localStorage 自動保存・復元・不正データ耐性・時刻フォーマットユーティリティ
    ├── exportHtml.ts                     # ProjectJSON を #blocka-project に埋め込む単一ソース HTML パッケージ生成（inlineEngineJs / playerBundleUrl / pyodideIndexURL 対応）
    └── shareUrl.ts                       # CompressionStream('gzip') + Base64URL による #play=gz.... 共有プレイ URL のエンコード/デコード

docs/
├── ai-native-workflow.md                 # AI-Native 制作ガイド（20 MCP ツール一覧・自動再接続・非ブロッキング確認・ヘッドレス検証 CLI）
├── showcase-sky-coin-dash.md             # MCP 20 ツール実演ショーケース（構築→診断→自己修復→エクスポート→CLI 検証）
└── TAURI_PACKAGING.md                    # Tauri v2 EXE 化ガイド（GitHub Actions クラウドビルド / ローカル / Play 専用 EXE）
scripts/
├── clarity-mcp-server.mjs                # 外部 AI 連携 Step 2: ゼロ依存ローカル MCP + WebSocket ブリッジ（127.0.0.1 限定・20 ツール）
├── clarity-verify.mjs                    # ヘッドレス AI シーン検証 CLI（dist/index.mjs ベース・diagnoseScene + play_and_inspect）
└── build-player-app.mjs                  # ProjectJSON を dist-app/index.html の #blocka-project へ安全に注入するスクリプト
.github/workflows/
├── ci.yml                                # push / PR 向け自動検証（typecheck・Vitest・build・test:mcp・verify:scene 2本）
└── build-tauri.yml                       # GitHub Actions (windows-latest) による Studio / Player EXE・インストーラ自動ビルド
src-tauri/
├── Cargo.toml / build.rs / src/          # Tauri v2 Rust エントリーポイント一式
├── capabilities/default.json             # 最小権限設定（core:default のみ）
├── icons/                                # Clarity PNG / ICO アイコン（32x32 / 128x128 / 256x256 / icon.ico）
└── tauri.conf.json                       # Tauri v2 設定（Wasm CSP・dist-app・アイコン登録）
```

- `public/pyodide/`（ビルド時は `dist/pyodide/` に同梱）に `pyodide-lock.json`・`pyodide.asm.mjs`・`pyodide.asm.wasm`・`pyodide.mjs`・`python_stdlib.zip` を配置し、ブラウザからオフライン配信で遅延ロードします。

---

## 3. Scene / Entity / SoundManager / 物理 / UI 連携の仕組み

### 3-1. エントリーポイントと全体データフロー
- **アプリ起動**: `index.html` → `src/main.tsx` → `src/App.tsx` が `GameEngine` を生成し、`await engine.start()` で `physics.init()` → `renderer.init(container)` → `input.attach(window)` → `requestAnimationFrame` ループを開始します（URL ハッシュ `#play=...` がある場合は自動でプレイ専用モード起動）。
- **ライブラリ利用**: `src/engine/index.ts` から `GameEngine`（別名 `Engine`）、`Scene`、`Entity`、`BehaviorSystem`、`ScriptRuntime`、`SplinePath`、`raycastScene`、`ThreeRenderer`、`SimpleAABBPhysics`、`RapierPhysics`、`SoundManager` 等をインポートして利用します。

```text
[App.tsx / DebugPanel.tsx]
   │ 1. 操作コールバック (play, stopPlay, addEntity, updateEntity, switchLevel, ...)
   ▼
[GameEngine (Engine.ts)] ──(60Hz 固定ステップループ)──┐
   │                                                  │
   ├──► [IPhysicsEngine] (SimpleAABB / Rapier3D)      │
   │       └─ step(scene, dt) -> CollisionEvent[]     │
   ├──► [IGameLogic] (SandboxGame -> BehaviorSystem)  │
   │       ├─ 汎用 Behavior (player, AI, Path, Cam)   │
   │       └─ ScriptRuntime (Pyodide Python 3.14 実行)  │
   ├──► [ParticleSystem] / [SoundManager]             │
   ├──► [IRenderer] (ThreeRenderer)                   │
   │       └─ render(scene, particles, dt)            │
   │                                                  │
   └──► リスナー通知（スナップショット / HUD変化時のみ） ──┴──► [React State -> UI再描画]
```

### 3-2. 主要クラス・インターフェースのシグネチャ

#### `GameEngine`（`src/engine/core/Engine.ts`）
```ts
export class GameEngine {
  readonly scene: Scene;
  readonly input: InputManager;
  readonly particles: ParticleSystem;
  readonly sound: SoundManager;
  readonly history: HistoryManager;

  constructor(options: GameEngineOptions);
  async start(): Promise<void>;
  stop(): void;
  dispose(): void;
  setGame(game: IGameLogic): void;
  play(): void;           // Play 前スナップショット保存 → 物理同期 → startGame + BGM開始
  stopPlay(): void;       // Play 前スナップショットへ自動復元 + BGM停止 + CameraPose解除
  restartGame(): void;
  setPaused(paused: boolean): void;
  async setPhysicsEngine(nextPhysics: IPhysicsEngine): Promise<void>;
  // Entity / 階層 / Prefab / 変数 / ステージ / UIWidget / History / 購読 API...
}
```

#### `GameContext` & `BehaviorSystem` & `ScriptRuntime`（`GameContext.ts`, `Behaviors.ts`, `ScriptRuntime.ts`）
```ts
export interface GameContext {
  readonly scene: Scene;
  readonly input: InputManager;
  readonly particles: ParticleSystem;
  readonly sound: SoundManager;
  setHud(partial: Partial<HudState>): void;
  getHud(): Readonly<HudState>;
  shakeCamera(intensity: number, duration?: number): void;
  setCameraTarget(x: number, y: number, z?: number): void;
  setCameraPose?(pose: CameraPose | null): void;
  setCameraMode(mode: CameraMode): void;
  getCameraYaw(): number;
  getVariable(name: string): VariableValue | undefined;
  setVariable(name: string, value: VariableValue): void;
  loadLevel(nameOrId: string): boolean;
  recordHistory(): void;
  raycast?(origin: Vec3, direction: Vec3, options?: RaycastOptions): RaycastHit | null;
}
```
- **汎用 Behavior（23 種 = Core 19 種 + Genre Packs 4 種）**: `core`（汎用プリミティブ 19 種：`health` 含む）、`voxel`（`voxelBuilder` 1 種）、`royale`（`buildGrid` / `safeZone` / `botAI` 3 種）を `BehaviorSystem({ enabledPacks })` で分離登録可能。既定（引数なし）は後方互換のため全パック有効。
- **`ScriptRuntime`**: Pyodide（CPython 3.14 Wasm）を遅延ロードし、`compile()` 結果をコード単位で LRU キャッシュ（最大 64 件）。各 Entity に独立した名前空間・`State(dict)` を割り当て、`on_start(self, ctx, state)` / `on_update(self, ctx, dt, collisions, state)` / `on_collide(self, other, ctx, state)` を実行（`snake_case` API プロキシ・`from clarity import create_entity, apply_damage, SplinePath, basis_to_euler_xyz, State` 仮想モジュールを提供。エラー・トレースバック行番号は `script.lastError` に記録）。
- **`SplinePath`（`Path.ts`） & `raycastScene`（`Raycast.ts`）**: `PathFollowerBehavior` や `ScriptRuntime` 内スクリプトが共通利用するスプライン経路補間と、AABB/Sphere 対象の 3D レイキャストを提供。

#### `SoundManager`（`src/engine/audio/SoundManager.ts`）
- 外部音声ファイル不要で Web Audio API（`OscillatorNode` + `GainNode` + `StereoPannerNode`）のみで構成。`unlock()`, `setMuted()`, `setMasterVolume()`, `playTone()`, `playSpatialTone()`, `startBgm()`, `stopBgm()`, `setBgmTempo()`, `getBgmTempo()`, `playCoin()` 等を提供。

#### UI 連携（`App.tsx`, `DebugPanel.tsx`, `ObjectBrowser.tsx`, `CharacterStudioModal.tsx`, `MinimapWidget.tsx`, `ScriptEditorModal.tsx`, `HelpTooltipLayer.tsx`）
- `GameEngine` は `onHudChange` / `onSnapshotChange` / `onVariablesChange` で用途別に通知を分離しており、Play 中の `setVariable` 連打は全 Entity のディープクローンを伴わずフレーム末尾に 1 回だけ軽量通知されます。また `MinimapWidget` は 10Hz ポーリングで `getScene()` から `trackTag` / `markerTag` / `playerTag` を SVG 描画し、狭幅ビューポートでも画面内へクランプされます。
- `ObjectBrowser` はインライン表示と左ドック全高展開の両方に対応し、タグ別フォルダ自動折りたたみ・親子ツリー・検索・可視切替・グループ選択を提供します。`CharacterStudioModal` は 3D プレビュー付きで `character3d` エンティティや Prefab を作成・編集できます。
- `DebugPanel` の Part Palette は **Primitives（汎用基本パーツ + Voxel セレクタ）** と **Gameplay Presets** の 2 層に分かれ、Inspector ではシンタックスハイライト＆行番号付きの `CodeEditor` / `ScriptEditorModal`（`⛶ 大きく編集`）と `PathFollower` ウェイポイント編集をサポートします。

---

## 4. 実装済み機能と、未実装・課題になっている部分

### 実装済み機能
- **汎用コア基盤**: 60Hz 固定ステップループ、Edit / Play 自動ロールバック、Undo/Redo（50件）、マルチステージ、Prefab、変数、JSON v2/v1 入出力、`raycastScene`、`SplinePath`、`ScriptRuntime`（Pyodide CPython 3.14・Python 一本化・全 23 種 Behavior プラグイン: Core 19 + Voxel 1 + Royale 3）。
- **描画（Three.js）**: `2d` ↔ `3d` ドリーズーム、`fps` PointerLock、`CameraPose` 追従カメラ＆動的 FOV、Orbit/TransformControls（W/E/R + スナップ）、ShadowMap、Bloom、Skybox/Fog、静的ボクセル `InstancedMesh` バッチング、`character3d` プロシージャルアニメ、glTF/SpriteSheet アニメーション、3D 頭上 HP/シールドバー。
- **物理**: `SimpleAABBPhysics`（`SpatialHashGrid` + ボクセル継ぎ目対策 + 回転 OBB スロープ判定）と `RapierPhysics`（Wasm・Entity 別 `friction`/`restitution`/`lockRotations`）の実行時切替。
- **ゲーム・サンプル（24 種チュートリアル・STEP 1〜4 ロードマップ）**: 起動デフォルト #1「広大な世界で最初の冒険ゲームを作ろう」、`SandboxGame` / `DemoGame` / `PlatformerGame`、`BreakoutSampleGame`、`KartSampleGame`、#17 `br-shooting-range`（`Health` + `BuildGrid`）、#18〜23 バトロワ教材 6 レッスン、#24 `br-battle-royale`（`Health` + `BuildGrid` + `SafeZone` + 3 `BotAI` + ミニマップ円描画 + ヒットマーカー + `VICTORY ROYALE!`）。
- **UX・配布**: 高視認性 UI、3 段階 UI モード（`入門` / `標準` / `エンジニア`）、オブジェクトブラウザ（タグ別＆親子ツリー・左ドック展開）、Character Studio（3D プレビュー付きキャラ作成）、行番号＆構文ハイライト＆CPython `ast.parse` 検証付き拡大 Python Script エディタ、`HelpTooltipLayer`＋`?`早見表、gzip 共有 URL（`#play=gz....`）、単体 HTML 書き出し。
- **品質保証**: `tsc --noEmit` エラー 0 件、Vitest 30 ファイル / 149 テストすべて Pass、`npm run test:mcp` Pass（20 ツール検証）、`npm run verify:scene` Pass（ブラウザ不要ヘッドレス検証）、`npm run build` 成功。

### 未実装・課題になっている部分
1. **単体 HTML 書き出し（`src/utils/exportHtml.ts`）の機能サブセット制限**
   - 書き出されるスタンドアロン HTML 内の簡易ランタイムは、`script`（Pyodide）・`chaseCamera`・`pathFollower`・`RapierPhysics`・`blueprint`・Skybox・`VoxelTextures`・glTF・空間音響/BGM 等には未対応で、Three.js 読込も `esm.sh` CDN に依存します。
2. **一部大型ファイルのモジュール分割余地**
   - `ScriptRuntime.ts`（`script/` 配下分離で半減済み）や `ThreeRenderer.ts`（`DebugVisuals` / `StaticBatcher` / `FpsEquipmentModels` / `SplineHandleEditor` / `packs/royale/CombatRoyaleOverlays` へ分離で 2,690 非空行まで縮小済み）に続き、`TutorialScenes.ts`、`CharacterModel.ts`、`Engine.ts`、`KartSampleGame.ts` に今後の分割余地があります。
3. **ブラウザ実機 WebGL / Pyodide 読込の E2E 検証**
   - Node / Vitest では Pyodide CPython 3.14・`RapierPhysics`・`SplinePath`・`KartSampleGame` 等を自動検証済みですが、ブラウザ実機での `./pyodide/` 遅延フェッチ、3D HP バー表示、FPS PointerLock 操作の目視・E2E 検証は未実施です。
4. **アセット永続化・Phase 2 以降の未着手項目**
   - 画像/`.glb` アセットは Data URL / Blob URL 依存のため容量制限の影響を受けやすく、Phase 2 残件（`BuildGrid`、`SafeZone`、`BotAI`、汎用 `hotbar`/`crosshair`/`MinimapWidget` 拡張）以降は未着手です。
5. **スクリプト実行のセキュリティ境界**
   - Pyodide AST 安全チェックはブラックリスト方式であり、AI 生成時の誤操作や教育上の事故防止には有効ですが、悪意あるコードを完全隔離する WebWorker サンドボックス構成は未実装です。
