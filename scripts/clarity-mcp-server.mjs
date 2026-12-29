#!/usr/bin/env node
/**
 * Clarity Engine — ローカル専用 MCP ブリッジサーバー (依存ゼロ・Node.js 標準ライブラリのみ)
 *
 * - MCP クライアント（Antigravity / Claude Desktop 等）とは stdio JSON-RPC 2.0 で通信
 * - Clarity Studio（ブラウザ / 将来の Tauri 版）とは 127.0.0.1 限定 WebSocket + ワンタイムトークンで通信
 *
 * 起動例:
 *   npm run mcp                                         # ブラウザ/Tauri ブリッジモード (127.0.0.1:4175)
 *   npm run mcp:headless                                # ブラウザ不要のヘッドレス直結モード
 *   node scripts/clarity-mcp-server.mjs --headless --scene e2e/fixtures/verify-sample.scene.json
 *   node scripts/clarity-mcp-server.mjs --port 4175
 *
 * 環境変数:
 *   CLARITY_MCP_PORT     (デフォルト: 4175)
 *   CLARITY_MCP_TOKEN    (未指定時は起動ごとにランダム生成し stderr へ出力)
 *   CLARITY_MCP_HEADLESS ("1" または "true" でヘッドレス直結モード)
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import readline from 'node:readline';
import { pathToFileURL } from 'node:url';

const args = process.argv.slice(2);
function getArg(flag, fallback) {
  const idx = args.indexOf(flag);
  if (idx !== -1 && idx + 1 < args.length) return args[idx + 1];
  return fallback;
}
function hasFlag(flag) {
  return args.includes(flag);
}

const HEADLESS =
  hasFlag('--headless') ||
  process.env.CLARITY_MCP_HEADLESS === '1' ||
  process.env.CLARITY_MCP_HEADLESS === 'true';
const INITIAL_SCENE_PATH = getArg('--scene', null);
const PORT = Number(getArg('--port', process.env.CLARITY_MCP_PORT ?? '4175'));
const HOST = '127.0.0.1';
const TOKEN = String(
  getArg('--token', process.env.CLARITY_MCP_TOKEN ?? crypto.randomBytes(16).toString('hex'))
);
const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

const MCP_TOOLS = [
  {
    name: 'get_ai_spec',
    description:
      '最新の Clarity Engine AI 仕様書（Behavior パック別・Python 3.14 API・安全制約）をコード生成で取得する。既定は core パックのみ。',
    inputSchema: {
      type: 'object',
      properties: {
        includePacks: {
          type: 'array',
          items: { type: 'string', enum: ['core', 'voxel', 'royale'] },
          description: '含める Behavior パック（デフォルト ["core"]）',
        },
        includeAssets: {
          type: 'boolean',
          description: 'AssetCatalog 一覧も仕様書に含めるか（デフォルト false）',
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'list_assets',
    description:
      'spawn_entities の assetId で使える内蔵 AssetCatalog の一覧をカテゴリ/キーワード検索で取得する。',
    inputSchema: {
      type: 'object',
      properties: {
        category: { type: 'string', description: '例: nature, building, character, gimmick, race' },
        query: { type: 'string', description: 'ID / 名前 / 説明のキーワード絞り込み' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'list_character_presets',
    description:
      'Character Studio の全 20 プリセット（blocky / heroic / chibi / anime / beast / animal）と顔・帽子・アクセサリ選択肢を取得する。spawn_entities / update_entity の characterPreset で使用可能。',
    inputSchema: {
      type: 'object',
      properties: {
        proportions: {
          type: 'string',
          enum: ['blocky', 'heroic', 'chibi', 'anime', 'beast', 'animal'],
          description: '体型プロポーションで絞り込む',
        },
        query: { type: 'string', description: 'ID / ラベル / 説明のキーワード絞り込み' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'list_visual_presets',
    description:
      '高品質プロシージャル3Dモデル（renderable.visualPreset）の全プリセット一覧を取得する。乗り物・自然・建築・アイテム・バトロワ・遺跡カテゴリで絞り込み可能。',
    inputSchema: {
      type: 'object',
      properties: {
        category: {
          type: 'string',
          enum: ['vehicle', 'nature', 'building', 'item', 'gimmick', 'royale', 'adventure'],
          description: 'カテゴリで絞り込む',
        },
        query: { type: 'string', description: 'ID / 名前 / 説明のキーワード絞り込み' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'get_scene_summary',
    description:
      '現在の Clarity Studio シーンの軽量サマリー（Entity 一覧・Behavior・変数・UIWidget・環境）を取得する。',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'validate_scene',
    description:
      '現在のシーンに対し、スキーマ検証・Python AST 安全検証・空間/ゲームプレイ静的診断（浮遊アイテム・重複配置・未接続トリガー・未初期化変数など）を実行する。',
    inputSchema: {
      type: 'object',
      properties: {
        checkPythonSafety: {
          type: 'boolean',
          description: 'Pyodide AST 安全検証を実行するか（デフォルト true）',
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'export_scene',
    description:
      '現在のシーンの SceneJSON (version: 2) を取得する。ヘッドレス検証 CLI (npm run verify:scene) への保存や差分比較に使用する。',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'get_entity',
    description:
      '指定 ID の Entity の詳細（Transform / Renderable / 物理 / Python スクリプト全文 / childrenIds）を取得する。',
    inputSchema: {
      type: 'object',
      required: ['id'],
      properties: {
        id: { type: 'string' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'query_entities',
    description:
      '大規模シーン向けに空間（near: { x, z, radius, y? }）・タグ・名前・コンポーネント・renderableType・Python 変数/ID 参照でピンポイント検索し、親子・スクリプト参照・UIバインドの影響グラフを返す（読み取り専用）。',
    inputSchema: {
      type: 'object',
      properties: {
        near: {
          type: 'object',
          required: ['x', 'z', 'radius'],
          properties: {
            x: { type: 'number' },
            y: { type: 'number' },
            z: { type: 'number' },
            radius: { type: 'number', minimum: 0 },
          },
          additionalProperties: false,
        },
        tag: { type: 'string' },
        nameContains: { type: 'string' },
        component: { type: 'string' },
        renderableType: { type: 'string' },
        hasScript: { type: 'boolean' },
        referencesVariable: { type: 'string', description: '指定グローバル変数名を Python/UI で参照している個体' },
        referencesEntityId: { type: 'string', description: 'parentId または Python ctx.scene.get で指定 ID を参照している個体' },
        includeScriptCode: { type: 'boolean', description: 'スクリプト全文を含めるか（デフォルト false）' },
        includeDependencies: { type: 'boolean', description: '影響関係グラフを含めるか（デフォルト true）' },
        limit: { type: 'number', description: '最大返却件数（1〜100、デフォルト 30）' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'spawn_entities',
    description:
      'AssetCatalog の assetId、または entities 配列（各要素に characterPreset ショートカット可）を指定して一括配置する（Undo 記録付き）。後続の set_script / update から参照する場合は id を明示指定すること。既定は軽量応答（entityCount のみ）で、includeSummary: true で全 summary も返す。',
    inputSchema: {
      type: 'object',
      properties: {
        assetId: { type: 'string', description: '例: house_cabin, tree_pine, race_kart' },
        x: { type: 'number' },
        y: { type: 'number' },
        z: { type: 'number' },
        entities: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string', description: '明示 ID（後続の set_script / parentId 等で参照する場合は指定推奨）' },
              name: { type: 'string' },
              tag: { type: 'string', description: '例: player, terrain, ground, water, coin, enemy, goal, prop' },
              parentId: { type: 'string' },
              isStatic: { type: 'boolean' },
              isTrigger: { type: 'boolean' },
              gravityScale: { type: 'number' },
              colliderShape: { type: 'string', enum: ['box', 'sphere', 'capsule'] },
              friction: { type: 'number' },
              restitution: { type: 'number' },
              characterPreset: { type: 'string', description: '例: heroic_knight, trex, kaiju_neon, sheep_white' },
              transform: {
                type: 'object',
                properties: {
                  x: { type: 'number' },
                  y: { type: 'number' },
                  z: { type: 'number' },
                  width: { type: 'number', exclusiveMinimum: 0 },
                  height: { type: 'number', exclusiveMinimum: 0 },
                  depth: { type: 'number', exclusiveMinimum: 0 },
                  rotationX: { type: 'number' },
                  rotationY: { type: 'number' },
                  rotationZ: { type: 'number' },
                  scaleX: { type: 'number' },
                  scaleY: { type: 'number' },
                  scaleZ: { type: 'number' },
                },
              },
              renderable: {
                type: 'object',
                properties: {
                  type: {
                    type: 'string',
                    enum: [
                      'box3d', 'plane2d', 'sphere3d', 'cylinder3d', 'cone3d',
                      'capsule3d', 'torus3d', 'splineRoad3d', 'terrain3d', 'voxelWorld', 'model3d',
                      'pointLight', 'character3d', 'empty',
                    ],
                  },
                  color: { type: 'string' },
                  visible: { type: 'boolean' },
                  roundness: { type: 'number' },
                  roughness: { type: 'number' },
                  metalness: { type: 'number' },
                  emissive: { type: 'string' },
                  emissiveIntensity: { type: 'number' },
                  opacity: { type: 'number' },
                  visualPreset: { type: 'string', description: 'list_visual_presets のプリセットID（例: racing_kart, palm_tree, treasure_chest, crystal_cluster）' },
                  visualAccent: { type: 'string', description: 'visualPreset のサブカラー（例: #facc15）' },
                  character: { type: 'object' },
                  splineRoad: { type: 'object' },
                },
              },
              components: { type: 'object', description: 'Core Behavior / script マップ（get_ai_spec 参照）' },
            },
          },
        },
        includeSummary: { type: 'boolean', description: '応答に全 scene summary を含めるか（デフォルト false、全体確認は get_scene_summary を推奨）' },
      },
    },
  },
  {
    name: 'update_entity',
    description: '指定 ID の Entity の transform / renderable / characterPreset / 物理設定をスキーマ検証付きで更新する（Undo 記録付き）。',
    inputSchema: {
      type: 'object',
      required: ['id', 'patch'],
      properties: {
        id: { type: 'string' },
        patch: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            tag: { type: 'string' },
            isStatic: { type: 'boolean' },
            isTrigger: { type: 'boolean' },
            gravityScale: { type: 'number' },
            colliderShape: { type: 'string', enum: ['box', 'sphere', 'capsule'] },
            friction: { type: 'number' },
            restitution: { type: 'number' },
            lockRotations: { type: 'boolean' },
            characterPreset: { type: 'string' },
            transform: { type: 'object' },
            renderable: { type: 'object' },
          },
        },
        includeSummary: { type: 'boolean', description: '応答に全 scene summary を含めるか（デフォルト false、全体確認は get_scene_summary を推奨）' },
      },
    },
  },
  {
    name: 'delete_entity',
    description:
      '指定した id または ids の Entity を削除する（includeChildren: true で子孫も同時削除、Undo 記録付き）。',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string' },
        ids: { type: 'array', items: { type: 'string' } },
        includeChildren: { type: 'boolean' },
        includeSummary: { type: 'boolean', description: '応答に全 scene summary を含めるか（デフォルト false、全体確認は get_scene_summary を推奨）' },
      },
    },
  },
  {
    name: 'set_entity_script',
    description:
      '対象 Entity に Python 3.14 スクリプトを書き込む。Pyodide AST 安全・構文検証を通過した場合のみ適用される（Undo 記録付き）。',
    inputSchema: {
      type: 'object',
      required: ['id', 'code'],
      properties: {
        id: { type: 'string' },
        code: { type: 'string' },
        enabled: { type: 'boolean' },
      },
    },
  },
  {
    name: 'patch_entity_script',
    description:
      '対象 Entity の Python 3.14 スクリプトを検索置換（search/replace）または行範囲置換（startLine/endLine/replace）で差分パッチ編集する。原子的適用＋AST 安全・API 診断付き（Undo 記録付き）。',
    inputSchema: {
      type: 'object',
      required: ['id', 'edits'],
      properties: {
        id: { type: 'string' },
        edits: {
          type: 'array',
          description: '1〜20 件のパッチ操作（search/replace または 1-indexed startLine/endLine/replace）',
          items: {
            type: 'object',
            required: ['replace'],
            properties: {
              search: { type: 'string', description: '置換対象の一意な文字列（replaceAll: true で全置換）' },
              replaceAll: { type: 'boolean' },
              startLine: { type: 'number', description: '開始行（1-indexed inclusive）' },
              endLine: { type: 'number', description: '終了行（1-indexed inclusive）' },
              replace: { type: 'string', description: '置換後のテキスト' },
            },
          },
        },
        enabled: { type: 'boolean' },
        autoValidate: { type: 'boolean', description: 'パッチ後に AST 安全検証を行うか（デフォルト true）' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'auto_fix_scene',
    description:
      'LLM 不要・0ms で安全に直せる定型問題（Python camelCase API/hook、無効な Transform 数値、床の isStatic 漏れ、terrain3d めり込み、プリセット名タイプミス）を決定論的に自動修復する。dryRun: true で変更プレビューのみ取得可能。',
    inputSchema: {
      type: 'object',
      properties: {
        dryRun: { type: 'boolean', description: 'true の場合はシーンを変更せず修正内容だけ返す（デフォルト false）' },
        fixPythonApi: { type: 'boolean', description: 'Python camelCase API/hook を自動修正するか（デフォルト true）' },
        fixStaticFloors: { type: 'boolean', description: '床オブジェクトの isStatic: true 漏れを補正するか（デフォルト true）' },
        fixTerrainBuried: { type: 'boolean', description: 'terrain3d めり込みを地表へ引き上げるか（デフォルト true）' },
        snapFloating: { type: 'boolean', description: 'terrain3d から大きく浮いた非静的 Entity を接地するか（デフォルト false）' },
        fixPresetTypos: { type: 'boolean', description: '軽微なプリセット名タイプミスを自動置換するか（デフォルト true）' },
        fixInvalidTransforms: { type: 'boolean', description: 'NaN/0以下の Transform 数値を補正するか（デフォルト true）' },
        includeSummary: { type: 'boolean', description: '応答に全 scene summary を含めるか（デフォルト false）' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'set_variables',
    description:
      'シーンのグローバル変数（UIWidget の bindVariable や Python ctx.get_variable で参照）を一括設定・削除する（Undo 記録付き）。値に null を指定するか deleteKeys で削除できる。',
    inputSchema: {
      type: 'object',
      properties: {
        variables: {
          type: 'object',
          description: 'キーと値（有限数値 / 文字列 / boolean / 削除用 null）のマップ',
          additionalProperties: {
            type: ['number', 'string', 'boolean', 'null'],
          },
        },
        deleteKeys: {
          type: 'array',
          items: { type: 'string' },
          description: '削除する変数キー名の配列',
        },
        includeSummary: {
          type: 'boolean',
          description: '応答に全 scene summary を含めるか（デフォルト false）',
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'set_ui_widget',
    description: 'HP バー・スコア・照準・ホットバー・ミニマップ等の UIWidget をスキーマ検証付きで追加または更新する。',
    inputSchema: {
      type: 'object',
      required: ['widget'],
      properties: {
        widget: {
          type: 'object',
          properties: {
            id: { type: 'string', description: '既存 ID を指定すると更新、新規または省略で追加' },
            type: { type: 'string', enum: ['button', 'label', 'bar', 'crosshair', 'hotbar', 'minimap'] },
            label: { type: 'string' },
            x: { type: 'number' },
            y: { type: 'number' },
            width: { type: 'number' },
            height: { type: 'number' },
            bindVariable: { type: 'string', description: '紐づけるシーン変数名（set_variables で初期値定義推奨）' },
            maxValue: { type: 'number' },
            color: { type: 'string' },
            hotbarMode: { type: 'string', enum: ['voxel', 'build'] },
            visible: { type: 'boolean' },
          },
        },
      },
    },
  },
  {
    name: 'delete_ui_widget',
    description: '指定 ID の UIWidget を削除する（Undo 記録付き）。',
    inputSchema: {
      type: 'object',
      required: ['id'],
      properties: {
        id: { type: 'string' },
        includeSummary: {
          type: 'boolean',
          description: '応答に全 scene summary を含めるか（デフォルト false、全体確認は get_scene_summary を推奨）',
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'clear_scene',
    description: '現在のシーンの Entity を一括消去する。all: true で UIWidget・変数・環境設定もリセット（Undo 記録付き）。',
    inputSchema: {
      type: 'object',
      properties: {
        all: {
          type: 'boolean',
          description: 'true の場合は UIWidget・変数・環境も初期状態へ戻す（デフォルト false）',
        },
        includeSummary: {
          type: 'boolean',
          description: '応答に全 scene summary を含めるか（デフォルト false、全体確認は get_scene_summary を推奨）',
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'load_sample',
    description:
      '内蔵サンプル（例: kart-grand-prix, br-battle-royale, native-blockacraft, open-world-first-game 等）をそのまま読み込む。未知または空の sampleId を渡すと利用可能な一覧を返す。',
    inputSchema: {
      type: 'object',
      required: ['sampleId'],
      properties: {
        sampleId: { type: 'string', description: '例: kart-grand-prix, br-battle-royale, open-world-first-game' },
        autoPlay: { type: 'boolean', description: '読み込み後に自動で Play モードへ入るか（デフォルト false）' },
        includeSummary: {
          type: 'boolean',
          description: '応答に全 scene summary を含めるか（デフォルト false、全体確認は get_scene_summary を推奨）',
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'load_world_preset',
    description:
      '内蔵 9 バイオーム（通常 6 種 + 広大 terrain3d オープンワールド 3 種: open_world_highlands / open_world_alpine / open_world_archipelago）× 4 時間帯（morning / day / sunset / night）のワールド地形プリセットを読み込む。',
    inputSchema: {
      type: 'object',
      required: ['biome'],
      properties: {
        biome: {
          type: 'string',
          enum: [
            'plains',
            'mountains_lake',
            'ocean_islands',
            'river_valley',
            'desert_oasis',
            'cityscape',
            'open_world_highlands',
            'open_world_alpine',
            'open_world_archipelago',
          ],
          description: 'ワールドバイオームキー',
        },
        timeOfDay: {
          type: 'string',
          enum: ['morning', 'day', 'sunset', 'night'],
          description: '時間帯（デフォルト "day"）',
        },
        includeSummary: {
          type: 'boolean',
          description: '応答に全 scene summary を含めるか（デフォルト false、全体確認は get_scene_summary を推奨）',
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'sample_terrain_height',
    description:
      'シーン内の terrain3d ハイトマップ地形から指定座標 (x, z) または points 配列の正確な地表高さ y と法線を取得する（読み取り専用）。',
    inputSchema: {
      type: 'object',
      properties: {
        x: { type: 'number', description: '単一点のワールド X 座標' },
        z: { type: 'number', description: '単一点のワールド Z 座標' },
        points: {
          type: 'array',
          description: '複数点を一括取得する場合の [{ x, z }] 配列（最大200点）',
          items: {
            type: 'object',
            required: ['x', 'z'],
            properties: {
              x: { type: 'number' },
              z: { type: 'number' },
            },
          },
        },
        terrainId: { type: 'string', description: '対象 terrain3d Entity ID（省略時はシーン内最上位地形）' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'scatter_on_terrain',
    description:
      'terrain3d ハイトマップ地形の斜面に沿って木・岩・コイン・任意テンプレートを決定的に自動配置する（傾斜・標高・中央平坦エリア除外・最小間隔対応、1 Undo 記録付き）。',
    inputSchema: {
      type: 'object',
      properties: {
        terrainId: { type: 'string', description: '対象 terrain3d Entity ID（省略時は最初の terrain3d）' },
        assetId: { type: 'string', description: '配置する AssetCatalog ID（例: tree_oak, tree_pine, tree_palm, boulder, bush, gimmick_coin）' },
        entityTemplate: { type: 'object', description: 'assetId の代わりに使う任意 Entity テンプレート' },
        count: { type: 'number', description: '配置個数（1〜200、デフォルト 25）' },
        seed: { type: 'number', description: '配置シード値' },
        minRadiusFromCenter: { type: 'number', description: '中央からの除外半径（既定: flatCenterRadius + 4）' },
        maxRadius: { type: 'number', description: '配置最大半径' },
        minSpacing: { type: 'number', description: '個体間の最小間隔（m）' },
        maxSlopeDeg: { type: 'number', description: '許容最大傾斜角度（既定 32°）' },
        minLocalHeight: { type: 'number', description: '配置する最小ローカル標高' },
        maxLocalHeight: { type: 'number', description: '配置する最大ローカル標高' },
        yOffset: { type: 'number', description: '地表からの Y 埋め込みオフセット（既定 -0.15）' },
        scaleRange: {
          type: 'array',
          items: { type: 'number' },
          description: 'entityTemplate 使用時のスケール範囲 [min, max]',
        },
        includeSummary: { type: 'boolean', description: '応答に scene summary を含めるか' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'set_environment',
    description:
      'シーン環境（backgroundColor / skyPreset / bgmPreset / fogEnabled / fogColor / fogNear / fogFar / ambientIntensity）と描画品質シェーダー設定（visuals）を更新する（Undo 記録付き）。',
    inputSchema: {
      type: 'object',
      properties: {
        environment: {
          type: 'object',
          properties: {
            backgroundColor: { type: 'string' },
            skyPreset: { type: 'string', enum: ['none', 'morning', 'day', 'sunset', 'night'] },
            bgmPreset: {
              type: 'string',
              enum: [
                'none',
                'adventure',
                'dungeon',
                'chill',
                'craft',
                'royale',
                'kart',
                'highlands',
                'hyrule_field',
              ],
            },
            fogEnabled: { type: 'boolean' },
            fogColor: { type: 'string' },
            fogNear: { type: 'number' },
            fogFar: { type: 'number' },
            ambientIntensity: { type: 'number' },
          },
          additionalProperties: false,
        },
        visuals: {
          type: 'object',
          properties: {
            bloomEnabled: { type: 'boolean' },
            realisticWater: { type: 'boolean' },
            realisticEnvironment: { type: 'boolean' },
            cloudScale: { type: 'number', minimum: 0, maximum: 3 },
            sunGlowScale: { type: 'number', minimum: 0, maximum: 3 },
            waveScale: { type: 'number', minimum: 0, maximum: 3 },
            fresnelScale: { type: 'number', minimum: 0, maximum: 3 },
          },
          additionalProperties: false,
        },
        includeSummary: { type: 'boolean', description: '応答に全 scene summary を含めるか（デフォルト false、全体確認は get_scene_summary を推奨）' },
      },
    },
  },
  {
    name: 'manage_levels',
    description:
      'プロジェクト内の複数ステージ（Level）を管理する（list / add / switch / rename / delete）。action: "list" は読み取り専用。',
    inputSchema: {
      type: 'object',
      required: ['action'],
      properties: {
        action: { type: 'string', enum: ['list', 'add', 'switch', 'rename', 'delete'] },
        id: { type: 'string', description: '対象ステージ ID（switch / rename / delete）' },
        name: { type: 'string', description: 'ステージ名（add / switch / rename）' },
        carryVariables: { type: 'boolean', description: 'switch 時にグローバル変数を引き継ぐか' },
        includeSummary: {
          type: 'boolean',
          description: 'switch 応答に全 scene summary を含めるか（デフォルト false）',
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'manage_checkpoints',
    description:
      'A/B 実験用の名前付きシーンチェックポイントを管理する（save / list / restore / delete / compare）。最大 12 件。list と compare は読み取り専用。',
    inputSchema: {
      type: 'object',
      required: ['action'],
      properties: {
        action: { type: 'string', enum: ['list', 'save', 'restore', 'delete', 'compare'] },
        name: { type: 'string', description: 'チェックポイント名（save / restore / delete）' },
        note: { type: 'string', description: 'save 時のメモ' },
        from: { type: 'string', description: 'compare 元のチェックポイント名' },
        to: { type: 'string', description: 'compare 先のチェックポイント名（省略時は現在シーン）' },
        includeSummary: { type: 'boolean', description: 'restore 応答に scene summary を含めるか' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'apply_batch',
    description:
      'clear / spawn / scatter_on_terrain / update / delete / set_script / patch_script / set_variables / set_ui / delete_ui / set_environment の複数操作（最大 50 件）を 1 回の Undo 履歴・失敗時自動ロールバック付きでアトミック実行する。',
    inputSchema: {
      type: 'object',
      required: ['ops'],
      properties: {
        ops: {
          type: 'array',
          description:
            '各要素は { op: "clear"|"spawn"|"scatter_on_terrain"|"update"|"delete"|"set_script"|"patch_script"|"set_variables"|"set_ui"|"delete_ui"|"set_environment", ...対応ツール引数 }（フル MCP ツール名も可）',
          items: {
            type: 'object',
            required: ['op'],
            properties: {
              op: {
                type: 'string',
                enum: [
                  'clear',
                  'clear_scene',
                  'spawn',
                  'spawn_entities',
                  'scatter_on_terrain',
                  'update',
                  'update_entity',
                  'delete',
                  'delete_entity',
                  'set_script',
                  'set_entity_script',
                  'patch_script',
                  'patch_entity_script',
                  'set_variables',
                  'set_ui',
                  'set_ui_widget',
                  'delete_ui',
                  'delete_ui_widget',
                  'set_environment',
                ],
              },
            },
          },
        },
        includeSummary: {
          type: 'boolean',
          description: '応答に全 scene summary を含めるか（デフォルト false、全体確認は get_scene_summary を推奨）',
        },
      },
    },
  },
  {
    name: 'play_and_inspect',
    description:
      'Play モードで指定フレーム数（1〜180）をステップ実行し、仮想キー/軸入力の注入結果・対象 Entity の移動差分（entityStates）・任意間隔の軌道トレース（traceEvery）・衝突要約（collisionSummary）・HUD・変数・scriptErrors・Goal Contract アサーション合否（assertions / assertionsPassed）を取得する。stopAfter: false の場合は capture_viewport で状態確認した後に stop_play で Edit へ戻せる。',
    inputSchema: {
      type: 'object',
      properties: {
        frames: { type: 'number', description: '実行フレーム数（デフォルト 30、上限 180）' },
        stopAfter: { type: 'boolean', description: '検証後に Edit モードへ戻すか' },
        inputs: {
          type: 'array',
          description: '仮想キー入力スケジュール（startFrame <= f < endFrame の間押下）',
          items: {
            type: 'object',
            required: ['key'],
            properties: {
              key: { type: 'string', description: '例: KeyW, ArrowUp, Space' },
              startFrame: { type: 'number' },
              endFrame: { type: 'number' },
            },
          },
        },
        axes: {
          type: 'array',
          description: '仮想軸入力スケジュール（値 -1〜1）',
          items: {
            type: 'object',
            required: ['name', 'value'],
            properties: {
              name: { type: 'string' },
              value: { type: 'number' },
              startFrame: { type: 'number' },
              endFrame: { type: 'number' },
            },
          },
        },
        trackEntityIds: {
          type: 'array',
          items: { type: 'string' },
          description: '前後差分を返す Entity ID 配列（省略時は playerControl / player タグを自動追跡）',
        },
        traceEvery: {
          type: 'number',
          description: '指定フレーム間隔ごとに [frame, x, y, z, vy, grounded] 軌道サンプルを entityStates[].trace へ記録する（最大 32 件）',
        },
        assertions: {
          type: 'array',
          description:
            'プレイ完了後に自動検証する Goal Contract アサーション配列（最大 30 件）。target 例: "score", "hud.phase", "var.boss_hp", "entity.hero.y", "entity.hero.distanceMoved", "entity.boss.hp", "collision.player:coin", "scriptErrors"',
          items: {
            type: 'object',
            required: ['target', 'op', 'expected'],
            properties: {
              label: { type: 'string', description: '任意の説明ラベル' },
              target: { type: 'string', description: '評価対象キー' },
              op: {
                type: 'string',
                enum: ['==', '!=', '>', '>=', '<', '<=', 'contains'],
                description: '比較演算子',
              },
              expected: {
                description: '期待値（number / string / boolean）',
              },
            },
          },
        },
        includeSummary: { type: 'boolean', description: '応答に全 scene summary を含めるか（デフォルト false、全体確認は get_scene_summary を推奨）' },
      },
    },
  },
  {
    name: 'stop_play',
    description: 'Play モードを終了し、Edit モード（Play 前スナップショット）へ戻す。',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'capture_viewport',
    description:
      '現在の 3D ビューポートを画像（base64）として取得する。cameraPose を指定すると一時的にその視点から撮影し、撮影後に元のカメラへ戻す。',
    inputSchema: {
      type: 'object',
      properties: {
        mimeType: { type: 'string', description: '例: image/jpeg（デフォルト）, image/png' },
        cameraPose: {
          type: 'object',
          required: ['x', 'y', 'z', 'lookAtX', 'lookAtY', 'lookAtZ'],
          properties: {
            x: { type: 'number' },
            y: { type: 'number' },
            z: { type: 'number' },
            lookAtX: { type: 'number' },
            lookAtY: { type: 'number' },
            lookAtZ: { type: 'number' },
            upX: { type: 'number' },
            upY: { type: 'number' },
            upZ: { type: 'number' },
            fov: { type: 'number' },
          },
          additionalProperties: false,
        },
      },
    },
  },
  {
    name: 'undo_last_action',
    description: 'HistoryManager.undo() で直前の変更を取り消す。',
    inputSchema: {
      type: 'object',
      properties: {
        includeSummary: { type: 'boolean', description: '応答に全 scene summary を含めるか（デフォルト false、全体確認は get_scene_summary を推奨）' },
      },
    },
  },
];

function isAllowedOrigin(origin) {
  if (!origin) return true; // CLI / test clients without Origin header
  try {
    const u = new URL(origin);
    return u.hostname === '127.0.0.1' || u.hostname === 'localhost';
  } catch {
    return false;
  }
}

function encodeWsTextFrame(text) {
  const payload = Buffer.from(text, 'utf8');
  const len = payload.length;
  let header;
  if (len < 126) {
    header = Buffer.alloc(2);
    header[0] = 0x81; // FIN + text
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x81;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x81;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payload]);
}

function encodeWsControlFrame(opcode, payload = Buffer.alloc(0)) {
  const header = Buffer.alloc(2);
  header[0] = 0x80 | opcode;
  header[1] = payload.length;
  return Buffer.concat([header, payload]);
}

let activeSocket = null;
let pendingCallId = 1;
const pendingCalls = new Map();

function rejectAllPending(reason) {
  for (const [, entry] of pendingCalls.entries()) {
    clearTimeout(entry.timer);
    entry.reject(new Error(reason));
  }
  pendingCalls.clear();
}

function sendToolCallToEditor(tool, toolArgs) {
  if (!activeSocket || activeSocket.destroyed) {
    return Promise.reject(
      new Error(
        `Clarity Studio が未接続です。上部ツールバー「🤖 AIで作る」→「🔌 ローカル MCP」タブで ws://${HOST}:${serverPort} とトークンを入力して接続してください（またはブラウザ URL に ?mcpPort=${serverPort}&mcpToken=<TOKEN> を付けて開けます）。`
      )
    );
  }
  const id = pendingCallId++;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pendingCalls.delete(id);
      reject(new Error(`ツール "${tool}" がタイムアウトしました (30s)`));
    }, 30000);
    pendingCalls.set(id, { resolve, reject, timer });
    activeSocket.write(
      encodeWsTextFrame(JSON.stringify({ id, type: 'tool_call', tool, args: toolArgs ?? {} }))
    );
  });
}

function handleEditorMessage(raw) {
  let msg;
  try {
    msg = JSON.parse(raw);
  } catch {
    return;
  }
  if (msg.type === 'tool_result' && pendingCalls.has(msg.id)) {
    const entry = pendingCalls.get(msg.id);
    pendingCalls.delete(msg.id);
    clearTimeout(entry.timer);
    entry.resolve(msg.result);
  }
}

function attachWsDecoder(socket) {
  let buf = Buffer.alloc(0);
  let fragChunks = [];
  let inFragText = false;

  socket.on('data', (chunk) => {
    buf = Buffer.concat([buf, chunk]);
    while (buf.length >= 2) {
      const b0 = buf[0];
      const b1 = buf[1];
      const fin = (b0 & 0x80) !== 0;
      const opcode = b0 & 0x0f;
      const masked = (b1 & 0x80) !== 0;
      let len = b1 & 0x7f;
      let offset = 2;

      if (len === 126) {
        if (buf.length < 4) return;
        len = buf.readUInt16BE(2);
        offset = 4;
      } else if (len === 127) {
        if (buf.length < 10) return;
        len = Number(buf.readBigUInt64BE(2));
        offset = 10;
      }

      const maskBytes = masked ? 4 : 0;
      if (buf.length < offset + maskBytes + len) return;

      let payload = buf.subarray(offset + maskBytes, offset + maskBytes + len);
      if (masked) {
        const mask = buf.subarray(offset, offset + 4);
        const unmasked = Buffer.alloc(len);
        for (let i = 0; i < len; i++) {
          unmasked[i] = payload[i] ^ mask[i % 4];
        }
        payload = unmasked;
      }

      buf = buf.subarray(offset + maskBytes + len);

      if (opcode === 0x8) {
        socket.end(encodeWsControlFrame(0x8));
        return;
      }
      if (opcode === 0x9) {
        socket.write(encodeWsControlFrame(0xa, payload));
        continue;
      }
      if (opcode === 0x1) {
        if (fin) {
          handleEditorMessage(payload.toString('utf8'));
        } else {
          inFragText = true;
          fragChunks = [payload];
        }
        continue;
      }
      if (opcode === 0x0 && inFragText) {
        fragChunks.push(payload);
        if (fin) {
          const full = Buffer.concat(fragChunks);
          fragChunks = [];
          inFragText = false;
          handleEditorMessage(full.toString('utf8'));
        }
      }
    }
  });
}

let serverPort = PORT;
const server = http.createServer((_req, res) => {
  res.writeHead(426, { 'Content-Type': 'text/plain' });
  res.end('Clarity Engine MCP WebSocket Bridge (127.0.0.1 only)');
});

server.on('upgrade', (req, socket) => {
  const origin = req.headers.origin;
  if (!isAllowedOrigin(origin)) {
    socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
    socket.destroy();
    return;
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(req.url ?? '/', `http://${HOST}:${serverPort}`);
  } catch {
    socket.write('HTTP/1.1 400 Bad Request\r\n\r\n');
    socket.destroy();
    return;
  }

  const clientToken = parsedUrl.searchParams.get('token') ?? '';
  if (clientToken !== TOKEN) {
    socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
    socket.destroy();
    return;
  }

  const key = req.headers['sec-websocket-key'];
  if (!key) {
    socket.write('HTTP/1.1 400 Bad Request\r\n\r\n');
    socket.destroy();
    return;
  }

  const accept = crypto.createHash('sha1').update(`${key}${WS_GUID}`).digest('base64');
  socket.write(
    [
      'HTTP/1.1 101 Switching Protocols',
      'Upgrade: websocket',
      'Connection: Upgrade',
      `Sec-WebSocket-Accept: ${accept}`,
      '\r\n',
    ].join('\r\n')
  );

  if (activeSocket && activeSocket !== socket) {
    try {
      activeSocket.end(encodeWsControlFrame(0x8));
    } catch {
      // ignore
    }
  }
  activeSocket = socket;
  process.stderr.write('[Clarity MCP] Clarity Studio connected.\n');

  attachWsDecoder(socket);
  socket.on('close', () => {
    if (activeSocket === socket) {
      activeSocket = null;
      rejectAllPending('Clarity Studio disconnected.');
      process.stderr.write('[Clarity MCP] Clarity Studio disconnected.\n');
    }
  });
  socket.on('error', () => {
    if (activeSocket === socket) {
      activeSocket = null;
      rejectAllPending('WebSocket error.');
    }
  });
});

function writeRpc(payload) {
  process.stdout.write(`${JSON.stringify(payload)}\n`);
}

const MCP_RESOURCES = [
  {
    uri: 'clarity://spec/core',
    name: 'Clarity AI Spec (Core)',
    description:
      'Clarity Engine の最新 Core AI 仕様書（SceneJSON v2・Core Behavior・20キャラ・51ビジュアル・9地形・Python 3.14 API・Goal Contract）。',
    mimeType: 'text/markdown',
  },
  {
    uri: 'clarity://spec/full',
    name: 'Clarity AI Spec (All Packs)',
    description: 'Core + Voxel + Royale 全パックを含む完全 AI 仕様書。',
    mimeType: 'text/markdown',
  },
  {
    uri: 'clarity://scene/summary',
    name: 'Current Scene Summary',
    description: '現在のシーンの軽量構造サマリー（JSON）。',
    mimeType: 'application/json',
  },
];

const MCP_PROMPTS = [
  {
    name: 'build-3d-game',
    description:
      'ゼロから 3D ゲームを構築し、静的診断・Goal Contract 付きプレイ検証・自己修復まで完結させるプロンプト。',
    arguments: [
      {
        name: 'goal',
        description: '作りたいゲームの内容（例: 夕焼け遺跡で恐竜から逃げながらコインを5枚集める3Dアクション）',
        required: true,
      },
      {
        name: 'genre',
        description: '任意ジャンル補助（core / voxel / royale / openworld）',
        required: false,
      },
    ],
  },
  {
    name: 'remix-current-scene',
    description: '現在のシーン要約を取得し、最小限の差分 apply_batch で安全に改造・検証するプロンプト。',
    arguments: [
      {
        name: 'instruction',
        description: '改造したい内容（例: 夜モードにして光るボス敵とHPバーを追加）',
        required: true,
      },
    ],
  },
  {
    name: 'debug-and-repair-scene',
    description: '現在のシーンを validate_scene と play_and_inspect で自動診断し、エラーや不備を自己修復するプロンプト。',
    arguments: [
      {
        name: 'symptom',
        description: '気になっている症状（任意）',
        required: false,
      },
    ],
  },
];

let cachedEngineModule = null;
let headlessEngine = null;

async function getEngineModule() {
  if (cachedEngineModule) return cachedEngineModule;
  const distPath = path.resolve(process.cwd(), 'dist/index.mjs');
  if (!fs.existsSync(distPath)) {
    throw new Error(
      'dist/index.mjs が見つかりません。先に "npm run build" を実行してください。'
    );
  }
  cachedEngineModule = await import(pathToFileURL(distPath).href);
  return cachedEngineModule;
}

function createHeadlessRenderer() {
  return {
    init: () => {},
    render: () => {},
    resize: () => {},
    setCameraMode: () => {},
    getCameraMode: () => '3d',
    setCameraTarget: () => {},
    setCameraPose: () => {},
    getCameraYaw: () => 0,
    setFpsActive: () => {},
    focusOnEntity: () => {},
    shakeCamera: () => {},
    setBloomEnabled: () => {},
    isBloomEnabled: () => false,
    setDebugCollidersVisible: () => {},
    isDebugCollidersVisible: () => false,
    getRenderStats: () => ({ fps: 60, drawCalls: 0, triangles: 0, geometries: 0 }),
    captureViewport: () => null,
    setGizmoMode: () => {},
    getGizmoMode: () => 'translate',
    setSnap: () => {},
    getSnap: () => null,
    attachGizmo: () => {},
    setSelectedEntityId: () => {},
    setSelectedEntityIds: () => {},
    dispose: () => {},
  };
}

async function getHeadlessEngine() {
  if (headlessEngine) return headlessEngine;
  const mod = await getEngineModule();
  class HeadlessMcpGame {
    name = 'HeadlessMcpGame';
    behaviors = new mod.BehaviorSystem();
    init() {
      this.behaviors.reset();
    }
    onRestart() {
      this.behaviors.reset();
    }
    update(ctx, dt, collisions) {
      this.behaviors.update(ctx, dt, collisions);
    }
  }
  const engine = new mod.GameEngine({
    container: {},
    renderer: createHeadlessRenderer(),
    physics: new mod.SimpleAABBPhysics(),
    game: new HeadlessMcpGame(),
  });
  if (INITIAL_SCENE_PATH) {
    const fullPath = path.resolve(process.cwd(), INITIAL_SCENE_PATH);
    const raw = fs.readFileSync(fullPath, 'utf8');
    engine.importSceneJSON(raw);
    process.stderr.write(`[Clarity MCP] Headless initial scene loaded: ${INITIAL_SCENE_PATH}\n`);
  }
  headlessEngine = engine;
  return headlessEngine;
}

async function executeHeadlessTool(toolName, toolArgs) {
  const mod = await getEngineModule();
  const engine = await getHeadlessEngine();
  if (
    toolName === 'set_entity_script' ||
    toolName === 'apply_batch' ||
    toolName === 'validate_scene' ||
    toolName === 'play_and_inspect'
  ) {
    await mod.preloadPythonRuntime();
  }
  return mod.executeAIBridgeTool(engine, toolName, toolArgs ?? {});
}

async function dispatchToolCall(toolName, toolArgs) {
  if (HEADLESS) {
    return executeHeadlessTool(toolName, toolArgs);
  }
  return sendToolCallToEditor(toolName, toolArgs);
}

async function readResource(uri) {
  if (uri === 'clarity://spec/core' || uri === 'clarity://spec/full') {
    const includePacks = uri === 'clarity://spec/core' ? ['core'] : undefined;
    try {
      const mod = await getEngineModule();
      const markdown = mod.generateAISpecMarkdown(includePacks ? { includePacks } : undefined);
      return { uri, mimeType: 'text/markdown', text: markdown };
    } catch (localErr) {
      if (activeSocket && !activeSocket.destroyed && !HEADLESS) {
        const res = await sendToolCallToEditor('get_ai_spec', includePacks ? { includePacks } : {});
        if (res?.ok && res.data?.markdown) {
          return { uri, mimeType: 'text/markdown', text: String(res.data.markdown) };
        }
      }
      throw localErr;
    }
  }
  if (uri === 'clarity://scene/summary') {
    const res = await dispatchToolCall('get_scene_summary', {});
    if (!res?.ok) {
      throw new Error(res?.error ?? 'Failed to fetch scene summary.');
    }
    return {
      uri,
      mimeType: 'application/json',
      text: JSON.stringify(res.data ?? {}, null, 2),
    };
  }
  throw new Error(`Unknown resource URI: ${uri}`);
}

function buildPromptResult(name, promptArgs) {
  const a = promptArgs ?? {};
  if (name === 'build-3d-game') {
    const goal = String(a.goal ?? 'コインを集めてゴールする3Dアクションゲーム');
    const genre = a.genre ? `（ジャンル補助: ${String(a.genre)}）` : '';
    const packs = a.genre === 'voxel' || a.genre === 'royale' ? `["core", "${String(a.genre)}"]` : '["core"]';
    return {
      description: 'ゼロから 3D ゲームを構築・検証・自己修復する標準ワークフロー',
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text:
              `Clarity Engine の MCP ツールを使って、次の 3D ゲームを作成してください: ${goal}${genre}\n\n` +
              `手順:\n` +
              `1. get_ai_spec({ includePacks: ${packs} }) と list_character_presets / list_visual_presets で仕様とプリセットを確認する。\n` +
              `2. clear_scene({ all: true }) または load_world_preset 後、apply_batch で地形・プレイヤー・ギミック・UI・Python 3.14 スクリプトを一括構築する（参照する Entity には明示 id を付与）。\n` +
              `3. validate_scene({ checkPythonSafety: true }) を実行し、errors や diagnostics（Python API 誤用・浮遊・地形めり込み・到達不能ゴール等）が 0 件になるまで修正する。\n` +
              `4. play_and_inspect に仮想入力 inputs と Goal Contract の assertions（score / var / entity 移動 / scriptErrors == 0 等）を渡して実プレイ検証し、assertionsPassed: true を確認する。\n` +
              `5. ブラウザ接続時は capture_viewport で見た目を確認し、最後に stop_play で Edit モードへ戻す。`,
          },
        },
      ],
    };
  }
  if (name === 'remix-current-scene') {
    const instruction = String(a.instruction ?? '現在のシーンを拡張してください');
    return {
      description: '既存シーンを最小差分で改造・検証するワークフロー',
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text:
              `現在の Clarity シーンに対して次の改造を行ってください: ${instruction}\n\n` +
              `手順:\n` +
              `1. get_scene_summary で現在の構造を確認し、必要な Entity のみ get_entity で詳細を読む。\n` +
              `2. 既存構造を壊さない最小限の apply_batch（1 Undo 単位）で変更を適用する。\n` +
              `3. validate_scene({ checkPythonSafety: true }) と play_and_inspect（assertions 付き）で回帰がないことを確認する。`,
          },
        },
      ],
    };
  }
  if (name === 'debug-and-repair-scene') {
    const symptom = a.symptom ? `\n報告されている症状: ${String(a.symptom)}` : '';
    return {
      description: '現在のシーンを診断・自己修復するワークフロー',
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text:
              `現在の Clarity シーンの問題を診断し、自己修復してください。${symptom}\n\n` +
              `手順:\n` +
              `1. validate_scene({ checkPythonSafety: true }) でスキーマ・Python AST・API 誤用・空間/地形/到達可能性の診断を実行する。\n` +
              `2. play_and_inspect({ frames: 60, traceEvery: 15, stopAfter: true }) で実行時エラー（scriptErrors / teacherAdvice）や挙動異常を確認する。\n` +
              `3. 検出された問題を update_entity / set_entity_script / apply_batch で修正し、再度 validate_scene と play_and_inspect でエラー 0 件を確認する。`,
          },
        },
      ],
    };
  }
  return null;
}

async function handleRpcMessage(line) {
  const trimmed = line.trim();
  if (!trimmed) return;
  let req;
  try {
    req = JSON.parse(trimmed);
  } catch {
    return;
  }

  const { id, method, params } = req;
  if (id === undefined) return; // notification

  if (method === 'initialize') {
    writeRpc({
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: '2024-11-05',
        capabilities: { tools: {}, resources: {}, prompts: {} },
        serverInfo: { name: 'clarity-engine-mcp', version: '0.1.0' },
      },
    });
    return;
  }

  if (method === 'ping') {
    writeRpc({ jsonrpc: '2.0', id, result: {} });
    return;
  }

  if (method === 'tools/list') {
    writeRpc({ jsonrpc: '2.0', id, result: { tools: MCP_TOOLS } });
    return;
  }

  if (method === 'resources/list') {
    writeRpc({ jsonrpc: '2.0', id, result: { resources: MCP_RESOURCES } });
    return;
  }

  if (method === 'resources/read') {
    const uri = params?.uri;
    try {
      const content = await readResource(uri);
      writeRpc({ jsonrpc: '2.0', id, result: { contents: [content] } });
    } catch (err) {
      writeRpc({
        jsonrpc: '2.0',
        id,
        error: { code: -32602, message: err instanceof Error ? err.message : String(err) },
      });
    }
    return;
  }

  if (method === 'prompts/list') {
    writeRpc({ jsonrpc: '2.0', id, result: { prompts: MCP_PROMPTS } });
    return;
  }

  if (method === 'prompts/get') {
    const promptRes = buildPromptResult(params?.name, params?.arguments);
    if (!promptRes) {
      writeRpc({
        jsonrpc: '2.0',
        id,
        error: { code: -32602, message: `Unknown prompt: ${String(params?.name ?? '')}` },
      });
      return;
    }
    writeRpc({ jsonrpc: '2.0', id, result: promptRes });
    return;
  }

  if (method === 'tools/call') {
    const toolName = params?.name;
    const toolArgs = params?.arguments ?? {};
    try {
      const res = await dispatchToolCall(toolName, toolArgs);
      if (!res?.ok) {
        writeRpc({
          jsonrpc: '2.0',
          id,
          result: {
            isError: true,
            content: [{ type: 'text', text: res?.error ?? 'Unknown tool error' }],
          },
        });
        return;
      }
      const content = [];
      if (res.imageBase64) {
        content.push({
          type: 'image',
          data: res.imageBase64,
          mimeType: res.imageMimeType ?? 'image/png',
        });
      }
      content.push({
        type: 'text',
        text: JSON.stringify(res.data ?? { ok: true }, null, 2),
      });
      writeRpc({ jsonrpc: '2.0', id, result: { content } });
    } catch (err) {
      writeRpc({
        jsonrpc: '2.0',
        id,
        result: {
          isError: true,
          content: [{ type: 'text', text: err instanceof Error ? err.message : String(err) }],
        },
      });
    }
    return;
  }

  writeRpc({
    jsonrpc: '2.0',
    id,
    error: { code: -32601, message: `Method not found: ${method}` },
  });
}

server.on('error', (err) => {
  if (err && err.code === 'EADDRINUSE') {
    process.stderr.write(
      `[Clarity MCP] ポート ${PORT} は既に使用中です（Antigravity 等が既に MCP サーバーを起動している可能性があります）。\n` +
        `[Clarity MCP] 別ポートで起動する場合: npm run mcp -- --port ${PORT + 1}\n`
    );
  } else {
    process.stderr.write(
      `[Clarity MCP] サーバー起動エラー: ${err instanceof Error ? err.message : String(err)}\n`
    );
  }
  process.exit(1);
});

if (HEADLESS) {
  process.stderr.write(
    '[Clarity MCP] Headless direct mode ready (no browser required).\n'
  );
} else {
  server.listen(PORT, HOST, () => {
    const addr = server.address();
    serverPort = typeof addr === 'object' && addr ? addr.port : PORT;
    process.stderr.write(
      `[Clarity MCP] Listening on ws://${HOST}:${serverPort} (127.0.0.1 only)\n`
    );
    process.stderr.write(`[Clarity MCP] Session Token: ${TOKEN}\n`);
    process.stderr.write(
      `[Clarity MCP] Quick Connect Query (localhost only): ?mcpPort=${serverPort}&mcpToken=${TOKEN}\n`
    );
  });
}

function shutdown(reason) {
  rejectAllPending(reason);
  if (headlessEngine) {
    try {
      headlessEngine.dispose();
    } catch {
      // ignore
    }
    headlessEngine = null;
  }
  if (server.listening) {
    server.close(() => process.exit(0));
  } else {
    process.exit(0);
  }
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on('line', (line) => {
  void handleRpcMessage(line);
});
rl.on('close', () => {
  shutdown('MCP stdin closed.');
});
process.on('SIGINT', () => {
  shutdown('SIGINT');
});
