import React, { useMemo, useState } from 'react';

export interface ApiParamDoc {
  name: string;
  type: string;
  desc: string;
}

export interface ApiReturnDoc {
  type: string;
  desc: string;
}

export interface PythonApiItem {
  id: string;
  label: string;
  desc: string;
  params?: readonly ApiParamDoc[];
  returns?: ApiReturnDoc;
  note?: string;
  example: string;
  snippet: string;
}

export interface PythonApiGroup {
  title: string;
  items: readonly PythonApiItem[];
}

export const PYTHON_API_GROUPS: readonly PythonApiGroup[] = [
  {
    title: 'ライフサイクルフック',
    items: [
      {
        id: 'on_start',
        label: 'def on_start(self, ctx, state):',
        desc: 'Play 開始時に 1 回だけ実行（初期化・参照キャッシュ向け）',
        params: [
          {
            name: 'self',
            type: 'Entity',
            desc: 'このスクリプトが付いている自分自身のオブジェクト（self.transform, self.vx/vy/vz, self.tag など）',
          },
          {
            name: 'ctx',
            type: 'GameContext',
            desc: 'シーン・入力・サウンド・パーティクル・カメラ・UI変数へアクセスする窓口',
          },
          {
            name: 'state',
            type: 'State',
            desc: 'フレームをまたいで値を保持できる自由オブジェクト（state.score = 0 のように代入可能）',
          },
        ],
        note: '毎フレーム検索を避けるため、変わらない対象や SplinePath は on_start で state に保存しておくと高速です。',
        example: `def on_start(self, ctx, state):
    state.t = 0.0
    state.start_y = self.transform.y
    ctx.set_variable("coins", 0)
    print("start:", self.name)`,
        snippet: `def on_start(self, ctx, state):\n    state.t = 0.0\n    print("start:", self.name)\n`,
      },
      {
        id: 'on_update',
        label: 'def on_update(self, ctx, dt, collisions, state):',
        desc: '毎フレーム実行（通常 60Hz）。移動・入力判定・タイマー更新に使用',
        params: [
          {
            name: 'self',
            type: 'Entity',
            desc: '自分自身のオブジェクト（self.transform.x/y/z や self.vy などを書き換えて動かす）',
          },
          {
            name: 'ctx',
            type: 'GameContext',
            desc: '入力判定・レイキャスト・エフェクト・HUD 更新などのエンジン API',
          },
          {
            name: 'dt',
            type: 'float',
            desc: '前フレームからの経過時間（秒、約 0.0167）。移動量には必ず * dt を掛ける',
          },
          {
            name: 'collisions',
            type: 'list[CollisionEvent]',
            desc: 'このフレームで発生した全衝突イベント（ev.entityA, ev.entityB, ev.isTrigger）',
          },
          {
            name: 'state',
            type: 'State',
            desc: 'on_start で初期化した状態を共有するオブジェクト',
          },
        ],
        note: '他オブジェクトとの接触反応だけ書きたい場合は collisions 走査より on_collide を使う方が簡潔です。',
        example: `import math

def on_update(self, ctx, dt, collisions, state):
    state.t = state.get("t", 0.0) + dt
    # 上下にふわふわ浮遊しながら回転
    self.transform.y = state.start_y + math.sin(state.t * 3.0) * 0.4
    self.transform.rotationY += 1.5 * dt`,
        snippet: `def on_update(self, ctx, dt, collisions, state):\n    state.t = state.get("t", 0.0) + dt\n`,
      },
      {
        id: 'on_collide',
        label: 'def on_collide(self, other, ctx, state):',
        desc: '他のオブジェクトと接触した瞬間に自動で呼ばれるフック',
        params: [
          {
            name: 'self',
            type: 'Entity',
            desc: '自分自身のオブジェクト',
          },
          {
            name: 'other',
            type: 'Entity',
            desc: 'ぶつかった相手のオブジェクト（other.id, other.name, other.tag, other.transform 等）',
          },
          {
            name: 'ctx',
            type: 'GameContext',
            desc: '相手の削除（ctx.scene.remove）や効果音再生に使うコンテキスト',
          },
          {
            name: 'state',
            type: 'State',
            desc: 'スコアやクールダウン等を保持する状態オブジェクト',
          },
        ],
        example: `def on_collide(self, other, ctx, state):
    if other.tag == "coin":
        ctx.scene.remove(other.id)
        coins = (ctx.get_variable("coins") or 0) + 1
        ctx.set_variable("coins", coins)
        ctx.sound.play_coin()`,
        snippet: `def on_collide(self, other, ctx, state):\n    if other.tag == "player":\n        ctx.sound.play_coin()\n`,
      },
    ],
  },
  {
    title: '入力（ctx.input）',
    items: [
      {
        id: 'input_keys',
        label: 'ctx.input.is_down / is_any_down / was_pressed',
        desc: 'キーボード・仮想ボタンの押し続け／押した瞬間／離した瞬間を判定',
        params: [
          {
            name: 'code',
            type: 'str',
            desc: '物理キーコード（例: "KeyW", "KeyA", "Space", "ArrowUp", "ShiftLeft", "Mouse0"）',
          },
          {
            name: 'codes',
            type: 'list[str]',
            desc: 'is_any_down / was_any_pressed に渡すキーコード配列（いずれか 1 つでも該当すれば True）',
          },
          {
            name: 'name (get_axis)',
            type: 'str',
            desc: 'ctx.input.get_axis(name) で仮想スティック軸値を -1.0〜1.0 で取得（例: "steer"）',
          },
        ],
        returns: {
          type: 'bool（get_axis は float）',
          desc: 'is_down は押している間ずっと True、was_pressed / was_released はその 1 フレームだけ True',
        },
        example: `speed = 8.0
if ctx.input.is_any_down(["KeyW", "ArrowUp"]):
    self.transform.z -= speed * dt
if ctx.input.is_any_down(["KeyS", "ArrowDown"]):
    self.transform.z += speed * dt
if ctx.input.was_pressed("Space") and self.grounded:
    self.vy = 11.0
    ctx.sound.play_jump()`,
        snippet: `if ctx.input.is_any_down(["KeyW", "ArrowUp"]):\n    self.transform.z -= 8.0 * dt\nif ctx.input.was_pressed("Space"):\n    self.vy = 11.0\n    ctx.sound.play_jump()\n`,
      },
    ],
  },
  {
    title: 'エンティティ・シーン・地形',
    items: [
      {
        id: 'scene_query',
        label: 'ctx.scene.find_by_tag / find_one_by_tag / get',
        desc: 'シーン内のオブジェクトを検索・取得・追加・削除する',
        params: [
          {
            name: 'tag',
            type: 'str',
            desc: '検索するタグ名（例: "player", "enemy", "coin", "terrain"）',
          },
          {
            name: 'entity_id',
            type: 'str',
            desc: 'get(id) / has(id) / remove(id) に渡すオブジェクト固有 ID',
          },
          {
            name: 'entity',
            type: 'Entity',
            desc: 'ctx.scene.add(entity) に渡す新規エンティティ（create_entity で生成）',
          },
        ],
        returns: {
          type: 'Entity | list[Entity] | None',
          desc: 'find_by_tag / get_all は list、find_one_by_tag / get は見つからないと None',
        },
        example: `player = ctx.scene.find_one_by_tag("player")
if player is not None:
    dx = player.transform.x - self.transform.x
    dz = player.transform.z - self.transform.z
    dist = (dx * dx + dz * dz) ** 0.5
    if dist < 6.0 and dist > 0.1:
        self.transform.x += (dx / dist) * 3.0 * dt
        self.transform.z += (dz / dist) * 3.0 * dt`,
        snippet: `player = ctx.scene.find_one_by_tag("player")\nif player is not None:\n    dx = player.transform.x - self.transform.x\n    dz = player.transform.z - self.transform.z\n`,
      },
      {
        id: 'create_entity',
        label: 'create_entity(options) + ctx.scene.add(ent)',
        desc: '弾丸やアイテムなどを実行中に動的スポーンする',
        params: [
          {
            name: 'options',
            type: 'dict',
            desc: 'name, tag, transform({x,y,z,width,height,depth}), renderable({type,color}), isStatic, gravityScale 等を指定',
          },
        ],
        returns: {
          type: 'Entity',
          desc: '生成された Entity。ctx.scene.add(ent) を呼ぶとシーンへ出現します',
        },
        example: `bullet = create_entity({
    "name": "Spark",
    "tag": "projectile",
    "transform": {
        "x": self.transform.x,
        "y": self.transform.y + 1.0,
        "z": self.transform.z - 1.2,
        "width": 0.4, "height": 0.4, "depth": 0.4,
    },
    "renderable": {"type": "sphere3d", "color": "#38bdf8"},
    "gravityScale": 0.0,
})
bullet.vz = -18.0
ctx.scene.add(bullet)`,
        snippet: `ent = create_entity({\n    "name": "SpawnedBox",\n    "tag": "prop",\n    "transform": {"x": self.transform.x, "y": self.transform.y + 1.5, "z": self.transform.z, "width": 0.8, "height": 0.8, "depth": 0.8},\n    "renderable": {"type": "box3d", "color": "#38bdf8"},\n})\nctx.scene.add(ent)\n`,
      },
      {
        id: 'terrain_height',
        label: 'ctx.get_terrain_height(x, z, terrain_id=None)',
        desc: '起伏のある地形（terrain3d）上の正確な地表 Y 座標を取得',
        params: [
          { name: 'x', type: 'float', desc: '調べたいワールド X 座標' },
          { name: 'z', type: 'float', desc: '調べたいワールド Z 座標' },
          {
            name: 'terrain_id',
            type: 'str | None',
            desc: '特定の地形 ID を指定（省略時はシーン内の地形を自動検索）',
          },
        ],
        returns: {
          type: 'float | None',
          desc: 'その地点の地面の高さ Y。範囲外や地形が無い場合は None',
        },
        example: `ground_y = ctx.get_terrain_height(self.transform.x, self.transform.z)
if ground_y is not None:
    half_h = self.transform.height * 0.5
    if self.transform.y < ground_y + half_h:
        self.transform.y = ground_y + half_h
        self.vy = 0.0`,
        snippet: `ground_y = ctx.get_terrain_height(self.transform.x, self.transform.z)\nif ground_y is not None:\n    self.transform.y = ground_y + self.transform.height * 0.5\n`,
      },
    ],
  },
  {
    title: '戦闘・レイキャスト',
    items: [
      {
        id: 'raycast_damage',
        label: 'ctx.raycast + apply_damage',
        desc: 'カメラ照準や任意の方向へ光線を飛ばし、当たった敵へダメージを与える',
        params: [
          {
            name: 'origin',
            type: 'dict {x, y, z}',
            desc: '光線の開始地点（ctx.get_camera_aim_ray()["origin"] など）',
          },
          {
            name: 'direction',
            type: 'dict {x, y, z}',
            desc: '光線の進行方向ベクトル（ctx.get_camera_aim_ray()["direction"] など）',
          },
          {
            name: 'options (raycast)',
            type: 'dict | None',
            desc: 'maxDistance(最大距離), excludeIds(除外ID配列), includeTags(対象タグ配列), excludeTriggers(bool)',
          },
          {
            name: 'target, amount, attacker_team, ctx, options',
            type: 'apply_damage 引数',
            desc: '対象 Entity、ダメージ量(float)、攻撃側チーム("player"/"enemy"/"neutral")、ctx、任意オプション {"ignoreShield": True}',
          },
        ],
        returns: {
          type: 'raycast → State | None / apply_damage → dict',
          desc: 'hit は属性参照（hit.entity, hit.point.x, hit.normal.y, hit.distance）。res は dict（res["applied"], res["remainingHp"], res["defeated"]）',
        },
        note: 'ctx.get_camera_aim_ray() は dict（aim["origin"]）、hit は属性アクセス（hit.entity）なので区別に注意！',
        example: `if ctx.input.was_pressed("KeyF"):
    aim = ctx.get_camera_aim_ray()
    if aim is not None:
        hit = ctx.raycast(
            aim["origin"],
            aim["direction"],
            {"maxDistance": 80.0, "excludeIds": [self.id]},
        )
        if hit is not None:
            res = apply_damage(hit.entity, 25, "player", ctx)
            if res.get("defeated"):
                print("撃破:", hit.entity.name)`,
        snippet: `aim = ctx.get_camera_aim_ray()\nif aim is not None:\n    hit = ctx.raycast(aim["origin"], aim["direction"], {"maxDistance": 80.0, "excludeIds": [self.id]})\n    if hit is not None:\n        res = apply_damage(hit.entity, 25, "player", ctx)\n        print("hit:", hit.entity.name, res)\n`,
      },
    ],
  },
  {
    title: '演出・サウンド・カメラ・UI変数',
    items: [
      {
        id: 'particles_emit',
        label: 'ctx.particles.emit(options)',
        desc: '指定座標から火花・爆発・キラキラなどのパーティクルを放出',
        params: [
          { name: 'x, y, z', type: 'float', desc: '発生させるワールド座標（z は省略時 0）' },
          { name: 'color', type: 'str', desc: '粒の色（HEX 文字列、例: "#fde047"）' },
          { name: 'count', type: 'int', desc: '放出する粒の数（省略時 12）' },
          {
            name: 'speedMin / speedMax / size / life',
            type: 'float (任意)',
            desc: '初速範囲・粒サイズ(既定 0.25)・寿命秒(既定 0.5)・減速 drag(既定 3.5)',
          },
        ],
        example: `ctx.particles.emit({
    "x": self.transform.x,
    "y": self.transform.y + 0.8,
    "z": self.transform.z,
    "color": "#fde047",
    "count": 16,
    "speedMin": 3.0,
    "speedMax": 8.0,
    "size": 0.3,
    "life": 0.6,
})`,
        snippet: `ctx.particles.emit({"x": self.transform.x, "y": self.transform.y, "z": self.transform.z, "color": "#fde047", "count": 12})\n`,
      },
      {
        id: 'sound_api',
        label: 'ctx.sound.play_coin / play_tone / start_bgm',
        desc: '効果音・シンセ音・BGM を再生または制御する',
        params: [
          {
            name: 'プリセット SE',
            type: '引数なし',
            desc: 'play_coin() / play_jump() / play_hit() / play_clear() / play_game_over()',
          },
          {
            name: 'play_tone(...)',
            type: 'freq_start, freq_end, duration, wave_type="sine", volume=0.14',
            desc: '開始/終了周波数(Hz)、長さ(秒)、波形("sine"/"square"/"triangle"/"sawtooth")、音量(0〜1)',
          },
          {
            name: 'start_bgm(preset)',
            type: 'str',
            desc: 'BGM プリセット再生（"adventure" / "dungeon" / "chill"）。停止は stop_bgm()',
          },
        ],
        example: `ctx.sound.play_coin()
# レベルアップ風のカスタム効果音
ctx.sound.play_tone(440, 880, 0.25, "triangle", 0.18)`,
        snippet: `ctx.sound.play_tone(440, 880, 0.2, "triangle", 0.16)\n`,
      },
      {
        id: 'variables_hud',
        label: 'ctx.set_variable / get_variable / set_hud / get_hud',
        desc: 'UI ウィジェット連動変数とゲーム進行 HUD（score / phase）を更新',
        params: [
          {
            name: 'name, value',
            type: 'str, int|float|str|bool',
            desc: 'UI ラベルやゲージの bindVariable と一致する変数名と値',
          },
          {
            name: 'partial (set_hud)',
            type: 'dict',
            desc: '{"phase": "playing"|"clear"|"gameover", "score": int, "timeLeft": float, "message": str}',
          },
        ],
        returns: {
          type: 'get_hud() → dict / get_variable() → 値 | None',
          desc: 'get_hud() は Python の dict を返すため ctx.get_hud().get("phase") で参照します',
        },
        note: 'ctx.get_hud().phase のようにドット参照するとエラーになります。必ず .get("phase") を使ってください。',
        example: `if ctx.get_hud().get("phase") != "playing":
    return
score = (ctx.get_variable("score") or 0) + 10
ctx.set_variable("score", score)
if score >= 100:
    ctx.set_hud({"phase": "clear", "score": score, "message": "STAGE CLEAR!"})
    ctx.sound.play_clear()`,
        snippet: `score = (ctx.get_variable("score") or 0) + 10\nctx.set_variable("score", score)\n`,
      },
      {
        id: 'camera_api',
        label: 'ctx.shake_camera / set_camera_target / set_camera_pose',
        desc: '画面揺れ・注視点追従・カメラ位置の直接制御を行う',
        params: [
          {
            name: 'intensity, duration',
            type: 'float, float=0.2',
            desc: 'shake_camera の揺れの強さ（例: 0.35）と持続秒数',
          },
          {
            name: 'x, y, z=0.0',
            type: 'float',
            desc: 'set_camera_target でカメラが追いかける注視座標',
          },
          {
            name: 'pose',
            type: 'dict | None',
            desc: 'set_camera_pose({"x":..,"y":..,"z":..,"lookAtX":..,"lookAtY":..,"lookAtZ":..})。None で解除',
          },
        ],
        example: `ctx.shake_camera(0.4, 0.25)
ctx.set_camera_target(self.transform.x, self.transform.y + 1.2, self.transform.z)`,
        snippet: `ctx.shake_camera(0.35, 0.2)\nctx.set_camera_target(self.transform.x, self.transform.y + 1.0, self.transform.z)\n`,
      },
    ],
  },
  {
    title: '3D 経路・標準 Python 機能',
    items: [
      {
        id: 'spline_path',
        label: 'SplinePath / basis_to_euler_xyz',
        desc: '滑らかな 3D 曲線コースを生成し、位置サンプリング・投影・姿勢回転を行う',
        params: [
          {
            name: 'points',
            type: 'list[dict]',
            desc: '制御点リスト [{"x": 0, "y": 0, "z": 0}, ...]（bankDeg 等のオプションも可）',
          },
          {
            name: 'closed, segments',
            type: 'bool=True, int=64',
            desc: 'closed=True で周回コース、segments で曲線の分割精度を指定',
          },
          {
            name: 'rx,ry,rz, ux,uy,uz, fx,fy,fz',
            type: 'float × 9',
            desc: 'basis_to_euler_xyz に右・上・前ベクトルを渡すと rotationX/Y/Z を返す',
          },
        ],
        returns: {
          type: 'SplinePath（sample_at(s) / project_position(x,y,z)）',
          desc: 'sample は x/y/z、進行方向 tx/ty/tz、右 rx/ry/rz、上 ux/uy/uz を持つ State',
        },
        example: `def on_start(self, ctx, state):
    state.s = 0.0
    state.path = SplinePath(
        [{"x": 0, "y": 1, "z": 0}, {"x": 12, "y": 3, "z": -12}, {"x": -10, "y": 1, "z": -14}],
        closed=True,
        segments=96,
    )

def on_update(self, ctx, dt, collisions, state):
    state.s += 6.0 * dt
    smp = state.path.sample_at(state.s)
    self.transform.x, self.transform.y, self.transform.z = smp.x, smp.y, smp.z
    rot = basis_to_euler_xyz(smp.rx, smp.ry, smp.rz, smp.ux, smp.uy, smp.uz, smp.tx, smp.ty, smp.tz)
    self.transform.rotationX, self.transform.rotationY, self.transform.rotationZ = rot.rotationX, rot.rotationY, rot.rotationZ`,
        snippet: `path = SplinePath([{"x": 0, "y": 0, "z": 0}, {"x": 10, "y": 2, "z": -10}], closed=True, segments=64)\nproj = path.project_position(self.transform.x, self.transform.y, self.transform.z)\n`,
      },
      {
        id: 'python_stdlib',
        label: 'class / dataclass / math / random',
        desc: 'CPython 3.14 仕様準拠（標準ライブラリや構造化データ定義がそのまま利用可能）',
        params: [
          {
            name: '利用可能モジュール例',
            type: 'stdlib',
            desc: 'math, random, dataclasses, collections, itertools, json, enum, typing など',
          },
          {
            name: '安全のため制限対象',
            type: 'AST 検証',
            desc: 'os / sys / socket / urllib / open / eval / exec などの危険操作は自動ブロック',
          },
        ],
        example: `from dataclasses import dataclass
import math, random

@dataclass
class Bullet:
    speed: float
    life: float = 2.0

def on_start(self, ctx, state):
    state.bullets = [Bullet(speed=random.uniform(8.0, 12.0))]`,
        snippet: `from dataclasses import dataclass\nimport math\n\n@dataclass\nclass Bullet:\n    speed: float\n    life: float = 2.0\n`,
      },
    ],
  },
];

export interface PythonApiReferencePanelProps {
  onInsertSnippet: (snippet: string) => void;
}

export const PythonApiReferencePanel: React.FC<PythonApiReferencePanelProps> = ({
  onInsertSnippet,
}) => {
  const [query, setQuery] = useState('');
  const [expandedIds, setExpandedIds] = useState<ReadonlySet<string>>(
    () => new Set(['on_start', 'on_update'])
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const normalizedQuery = query.trim().toLowerCase();

  const filteredGroups = useMemo(() => {
    if (!normalizedQuery) return PYTHON_API_GROUPS;
    return PYTHON_API_GROUPS.map((group) => ({
      title: group.title,
      items: group.items.filter((item) => {
        const haystack = [
          group.title,
          item.label,
          item.desc,
          item.note ?? '',
          item.returns?.type ?? '',
          item.returns?.desc ?? '',
          ...(item.params?.flatMap((p) => [p.name, p.type, p.desc]) ?? []),
          item.example,
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(normalizedQuery);
      }),
    })).filter((g) => g.items.length > 0);
  }, [normalizedQuery]);

  const allVisibleIds = useMemo(
    () => filteredGroups.flatMap((g) => g.items.map((i) => i.id)),
    [filteredGroups]
  );

  const isAllExpanded =
    allVisibleIds.length > 0 && allVisibleIds.every((id) => expandedIds.has(id));

  const toggleExpand = (id: string): void => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const toggleExpandAll = (): void => {
    if (isAllExpanded) {
      setExpandedIds(new Set());
    } else {
      setExpandedIds(new Set(allVisibleIds));
    }
  };

  const handleCopyExample = (id: string, example: string): void => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(example).catch(() => {});
    }
    setCopiedId(id);
    window.setTimeout(() => {
      setCopiedId((curr) => (curr === id ? null : curr));
    }, 1200);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="関数・引数で検索 (例: dt, raycast)"
          aria-label="Python API を検索"
          style={{
            flex: 1,
            minWidth: 0,
            background: '#0b1220',
            color: '#f1f5f9',
            border: '1px solid #334155',
            borderRadius: 6,
            padding: '5px 8px',
            fontSize: 11.5,
            outline: 'none',
          }}
        />
        <button
          type="button"
          onClick={toggleExpandAll}
          style={{
            padding: '4px 7px',
            borderRadius: 6,
            border: '1px solid #334155',
            background: '#1e293b',
            color: '#cbd5e1',
            fontSize: 10.5,
            fontWeight: 600,
            cursor: 'pointer',
            whiteSpace: 'nowrap',
          }}
        >
          {isAllExpanded ? '全折畳' : '全展開'}
        </button>
      </div>

      <div style={{ fontSize: 10.5, color: '#64748b', lineHeight: 1.4 }}>
        カードをクリックで引数・戻り値・使用例を開閉、`＋ 挿入` でエディタへ挿入できます。
      </div>

      {filteredGroups.length === 0 ? (
        <div
          style={{
            background: '#1e293b',
            border: '1px solid #334155',
            borderRadius: 6,
            padding: 10,
            fontSize: 11.5,
            color: '#94a3b8',
            textAlign: 'center',
          }}
        >
          「{query}」に一致する API が見つかりませんでした。
        </div>
      ) : (
        filteredGroups.map((group) => (
          <div key={group.title} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ fontSize: 11.5, fontWeight: 700, color: '#94a3b8', marginTop: 2 }}>
              {group.title}
            </div>
            {group.items.map((item) => {
              const isOpen = Boolean(normalizedQuery) || expandedIds.has(item.id);
              return (
                <div
                  key={item.id}
                  style={{
                    background: '#172033',
                    border: `1px solid ${isOpen ? '#38bdf8' : '#334155'}`,
                    borderRadius: 7,
                    overflow: 'hidden',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: 6,
                      padding: '7px 8px',
                      background: isOpen ? '#1e293b' : '#172033',
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => toggleExpand(item.id)}
                      aria-expanded={isOpen}
                      style={{
                        flex: 1,
                        minWidth: 0,
                        textAlign: 'left',
                        background: 'transparent',
                        border: 'none',
                        padding: 0,
                        color: '#e2e8f0',
                        cursor: 'pointer',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'baseline',
                          gap: 5,
                          fontSize: 11.5,
                          fontWeight: 700,
                          color: '#7dd3fc',
                          fontFamily: 'ui-monospace, Menlo, monospace',
                          wordBreak: 'break-word',
                        }}
                      >
                        <span style={{ color: '#64748b', fontSize: 10, flexShrink: 0 }}>
                          {isOpen ? '▼' : '▶'}
                        </span>
                        <span>{item.label}</span>
                      </div>
                      <div style={{ fontSize: 11, color: '#cbd5e1', marginTop: 3, lineHeight: 1.4 }}>
                        {item.desc}
                      </div>
                    </button>
                    <button
                      type="button"
                      title="カーソル位置へスニペットを挿入"
                      onClick={() => onInsertSnippet(item.snippet)}
                      style={{
                        flexShrink: 0,
                        padding: '3px 7px',
                        borderRadius: 5,
                        border: '1px solid #0284c7',
                        background: '#0c4a6e',
                        color: '#e0f2fe',
                        fontSize: 10.5,
                        fontWeight: 700,
                        cursor: 'pointer',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      ＋ 挿入
                    </button>
                  </div>

                  {isOpen && (
                    <div
                      style={{
                        padding: '8px 9px',
                        borderTop: '1px solid #263449',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 8,
                        fontSize: 11,
                        lineHeight: 1.45,
                      }}
                    >
                      {item.params && item.params.length > 0 && (
                        <div>
                          <div style={{ fontSize: 10.5, fontWeight: 700, color: '#94a3b8', marginBottom: 4 }}>
                            引数・パラメータ
                          </div>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                            {item.params.map((p) => (
                              <div
                                key={p.name}
                                style={{
                                  background: '#0f172a',
                                  border: '1px solid #1e293b',
                                  borderRadius: 5,
                                  padding: '4px 6px',
                                }}
                              >
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, alignItems: 'baseline' }}>
                                  <code
                                    style={{
                                      color: '#fbbf24',
                                      fontFamily: 'ui-monospace, Menlo, monospace',
                                      fontWeight: 700,
                                      fontSize: 11,
                                    }}
                                  >
                                    {p.name}
                                  </code>
                                  <span
                                    style={{
                                      color: '#a78bfa',
                                      fontFamily: 'ui-monospace, Menlo, monospace',
                                      fontSize: 10,
                                    }}
                                  >
                                    : {p.type}
                                  </span>
                                </div>
                                <div style={{ color: '#cbd5e1', marginTop: 1 }}>{p.desc}</div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {item.returns && (
                        <div
                          style={{
                            background: 'rgba(16, 185, 129, 0.08)',
                            border: '1px solid rgba(16, 185, 129, 0.35)',
                            borderRadius: 5,
                            padding: '5px 7px',
                          }}
                        >
                          <span style={{ color: '#6ee7b7', fontWeight: 700, fontSize: 10.5 }}>
                            戻り値:{' '}
                          </span>
                          <code
                            style={{
                              color: '#a7f3d0',
                              fontFamily: 'ui-monospace, Menlo, monospace',
                              fontSize: 10.5,
                            }}
                          >
                            {item.returns.type}
                          </code>
                          <div style={{ color: '#d1fae5', marginTop: 2 }}>{item.returns.desc}</div>
                        </div>
                      )}

                      {item.note && (
                        <div
                          style={{
                            background: 'rgba(245, 158, 11, 0.1)',
                            border: '1px solid rgba(245, 158, 11, 0.35)',
                            borderRadius: 5,
                            padding: '5px 7px',
                            color: '#fde68a',
                            fontSize: 10.5,
                          }}
                        >
                          💡 {item.note}
                        </div>
                      )}

                      <div>
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            marginBottom: 4,
                          }}
                        >
                          <span style={{ fontSize: 10.5, fontWeight: 700, color: '#94a3b8' }}>
                            使い方の例
                          </span>
                          <div style={{ display: 'flex', gap: 4 }}>
                            <button
                              type="button"
                              onClick={() => handleCopyExample(item.id, item.example)}
                              style={{
                                padding: '2px 6px',
                                borderRadius: 4,
                                border: '1px solid #334155',
                                background: '#1e293b',
                                color: copiedId === item.id ? '#6ee7b7' : '#cbd5e1',
                                fontSize: 10,
                                fontWeight: 600,
                                cursor: 'pointer',
                              }}
                            >
                              {copiedId === item.id ? '✓ コピー済' : 'コピー'}
                            </button>
                            <button
                              type="button"
                              onClick={() => onInsertSnippet(`${item.example}\n`)}
                              style={{
                                padding: '2px 6px',
                                borderRadius: 4,
                                border: '1px solid #0284c7',
                                background: '#0c4a6e',
                                color: '#e0f2fe',
                                fontSize: 10,
                                fontWeight: 600,
                                cursor: 'pointer',
                              }}
                            >
                              例を挿入
                            </button>
                          </div>
                        </div>
                        <pre
                          style={{
                            margin: 0,
                            padding: '7px 8px',
                            borderRadius: 6,
                            background: '#090d16',
                            border: '1px solid #1e293b',
                            color: '#e2e8f0',
                            fontFamily: 'ui-monospace, Menlo, monospace',
                            fontSize: 10.5,
                            lineHeight: 1.5,
                            overflowX: 'auto',
                            whiteSpace: 'pre',
                          }}
                        >
                          {item.example}
                        </pre>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ))
      )}
    </div>
  );
};
