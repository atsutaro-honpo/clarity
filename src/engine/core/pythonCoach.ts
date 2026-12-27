export interface PythonTeacherAdvice {
  errorType: string;
  line?: number;
  summaryJa: string;
  causeJa: string;
  fixHintJa: string;
  exampleCode?: string;
}

export interface PythonCodeSmell {
  id: string;
  severity: 'warn' | 'info';
  line: number;
  titleJa: string;
  hintJa: string;
}

export interface OneLineChallenge {
  id: string;
  title: string;
  goal: string;
  hint: string;
  starterCode: string;
  expectedCheck: 'jump_vy' | 'move_x_dt' | 'damage_25';
}

export interface BehaviorPythonEquivalent {
  key: string;
  title: string;
  summary: string;
  code: string;
}

/**
 * Python の英語エラー文を、初心者向けの平易な日本語（原因・該当行・修正案）へ変換する「先生モード」。
 */
export function explainPythonError(
  errorMessage: string | null | undefined,
  errorLine?: number
): PythonTeacherAdvice | null {
  if (!errorMessage || !errorMessage.trim()) return null;
  const raw = errorMessage.trim();
  const lineMatch = raw.match(/\(line (\d+)\)/);
  const line = errorLine ?? (lineMatch ? Number(lineMatch[1]) : undefined);

  if (raw.includes('IndentationError') || raw.includes('TabError')) {
    return {
      errorType: 'IndentationError',
      line,
      summaryJa: '字下げ（インデント）が揃っていません',
      causeJa:
        'Python は「スペースの数」でブロックの範囲を判断します。def / if / for の次の行が 4 スペース下がっていないか、タブとスペースが混ざっています。',
      fixHintJa: '該当行の先頭を 4 スペース単位に揃えてみてください（Tab キーで自動挿入できます）。',
      exampleCode: `def on_update(self, ctx, dt, collisions, state):\n    self.transform.x += 2.0 * dt`,
    };
  }

  if (raw.includes('NameError')) {
    const varMatch = raw.match(/name '([^']+)' is not defined/);
    const name = varMatch?.[1] ?? '変数名';
    return {
      errorType: 'NameError',
      line,
      summaryJa: `「${name}」が見つかりません`,
      causeJa:
        'タイプミス、まだ定義していない変数・関数、または camelCase（旧 JS 名）を使っている可能性があります。',
      fixHintJa: `スペルを確認し、必要なら先に ${name} = 0 のように初期化するか import を追加してください。`,
    };
  }

  if (raw.includes('AttributeError')) {
    const attrMatch = raw.match(/has no attribute '([^']+)'/);
    const attr = attrMatch?.[1] ?? '属性';
    return {
      errorType: 'AttributeError',
      line,
      summaryJa: `そのオブジェクトに「.${attr}」は存在しません`,
      causeJa:
        '変数の中身が None になっているか、メソッド名（snake_case）のスペルが違っています。',
      fixHintJa: `先に if target is not None: で確認し、ctx.input.is_down / ctx.set_variable など snake_case 名を確認してください。`,
    };
  }

  if (raw.includes('ZeroDivisionError')) {
    return {
      errorType: 'ZeroDivisionError',
      line,
      summaryJa: '0 で割り算をしています',
      causeJa: '分母（割る数）が 0 になったため計算を続けられませんでした。',
      fixHintJa: 'length = math.hypot(dx, dz) or 1.0 のように、0 を避けるチェックを入れてください。',
      exampleCode: `denom = max(0.001, value)\nresult = total / denom`,
    };
  }

  if (raw.includes('KeyError')) {
    return {
      errorType: 'KeyError',
      line,
      summaryJa: '辞書 (dict) に存在しないキーを参照しています',
      causeJa: 'data["key"] のキー名がまだ登録されていません。',
      fixHintJa: 'data.get("key", 0) を使うと、キーが無くても安全に初期値を受け取れます。',
    };
  }

  if (raw.includes('IndexError')) {
    return {
      errorType: 'IndexError',
      line,
      summaryJa: 'リストの範囲外の番号を指定しています',
      causeJa: '要素数より大きいインデックス、または空リストに対して [0] などを参照しました。',
      fixHintJa: 'if len(items) > 0: のように長さを確認してからアクセスしてください。',
    };
  }

  if (raw.includes('TypeError')) {
    return {
      errorType: 'TypeError',
      line,
      summaryJa: 'データの型（種類）または引数の数が合っていません',
      causeJa: '数値と文字列の足し算や、関数に渡す引数の個数ミス、None に対する演算などが考えられます。',
      fixHintJa: 'str(num) や float(val) で型を揃え、関数定義の引数（self, ctx, dt, collisions, state）を確認してください。',
    };
  }

  if (raw.includes('SyntaxError')) {
    return {
      errorType: 'SyntaxError',
      line,
      summaryJa: '文法の書き方にミスがあります',
      causeJa: 'カッコや引用符の閉じ忘れ、def / if / for 末尾のコロン「:」抜けがよくある原因です。',
      fixHintJa: '該当行とその 1 行上を見直し、コロン「:」と ( ) / " " の対応を確認してください。',
    };
  }

  if (raw.includes('ModuleNotFoundError') || raw.includes('ImportError')) {
    return {
      errorType: 'ImportError',
      line,
      summaryJa: '指定したモジュールを読み込めません',
      causeJa: 'モジュール名のスペルミス、または Pyodide 標準環境に同梱されていない外部ライブラリです。',
      fixHintJa: 'math / json / random / collections / dataclasses や from clarity import ... はすぐ使えます。',
    };
  }

  if (raw.includes('TimeoutError') || raw.includes('Loop iteration limit exceeded')) {
    return {
      errorType: 'TimeoutError',
      line,
      summaryJa: 'ループ回数が上限を超えて強制停止しました（無限ループ防止）',
      causeJa: 'while や for の終了条件が満たされず、1フレーム内で 100,000 回を超えました。',
      fixHintJa: 'カウンタの加算忘れや、break / return 条件が確実に成立するか確認してください。',
    };
  }

  if (raw.includes('RecursionError')) {
    return {
      errorType: 'RecursionError',
      line,
      summaryJa: '関数が自分自身を呼び出し続けて上限に達しました',
      causeJa: '再帰呼び出しに終了条件（ベースケース）がないか、深すぎる再帰になっています。',
      fixHintJa: 'if n <= 0: return のような終了条件を入れるか、for ループに書き換えてください。',
    };
  }

  return {
    errorType: 'RuntimeError',
    line,
    summaryJa: '実行中にエラーが発生しました',
    causeJa: raw,
    fixHintJa: 'デバッガで該当行にブレイクポイント（●）を置き、Locals / state の値を確認してみてください。',
  };
}

/**
 * Python スクリプトの「コードの臭い」・安全注意・snake_case 変換ヒントを静的検出する。
 */
export function analyzePythonCodeSmells(code: string): PythonCodeSmell[] {
  const smells: PythonCodeSmell[] = [];
  if (!code.trim()) return smells;

  const lines = code.split(/\r?\n/);
  let inOnUpdate = false;
  let onUpdateIndent = 0;

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const lineNum = i + 1;
    const trimmed = raw.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    const indent = raw.match(/^(\s*)/)?.[1].length ?? 0;
    const defMatch = trimmed.match(/^def\s+([a-zA-Z_]\w*)\s*\(/);
    if (defMatch) {
      inOnUpdate = defMatch[1] === 'on_update';
      onUpdateIndent = indent;
    } else if (inOnUpdate && indent <= onUpdateIndent && !trimmed.startsWith('@')) {
      inOnUpdate = false;
    }

    // 1. セキュリティ / 移植性注意（将来の外部 AI 連携チェックとも共通化）
    if (/\b(import\s+js|from\s+js\b|from\s+pyodide\b|import\s+pyodide\b)/.test(trimmed)) {
      smells.push({
        id: `sec_import_${lineNum}`,
        severity: 'warn',
        line: lineNum,
        titleJa: 'ブラウザ内部モジュールへの直接アクセス',
        hintJa: 'js / pyodide ではなく、安全な ctx / clarity API を使うと移植性・安全性が高まります。',
      });
    }
    if (/\b(eval|exec|__import__)\s*\(/.test(trimmed)) {
      smells.push({
        id: `sec_eval_${lineNum}`,
        severity: 'warn',
        line: lineNum,
        titleJa: '動的コード実行 (eval/exec) の使用',
        hintJa: '予期せぬエラーやセキュリティリスクの原因になるため、通常の関数や辞書分岐に置き換えましょう。',
      });
    }

    // 2. on_update 内の重い検索・再生成
    if (inOnUpdate) {
      if (/\bctx\.scene\.(get_all|find_by_tag|find_by_component)\s*\(/.test(trimmed)) {
        smells.push({
          id: `perf_scan_${lineNum}`,
          severity: 'warn',
          line: lineNum,
          titleJa: '毎フレームの全件検索 (on_update 内)',
          hintJa: '対象が変わらない場合は on_start で state に保存すると、毎フレームの計算量を減らせます。',
        });
      }
      if (/\bSplinePath\s*\(/.test(trimmed)) {
        smells.push({
          id: `perf_spline_${lineNum}`,
          severity: 'warn',
          line: lineNum,
          titleJa: '毎フレームの SplinePath 再生成',
          hintJa: '曲線サンプル計算は重い処理です。on_start で state.track = SplinePath(...) にキャッシュしましょう。',
        });
      }
      if (
        /self\.transform\.(x|y|z|rotationX|rotationY|rotationZ)\s*[+-]=\s*/.test(trimmed) &&
        !/\bdt\b/.test(trimmed)
      ) {
        smells.push({
          id: `dt_missing_${lineNum}`,
          severity: 'info',
          line: lineNum,
          titleJa: '移動・回転に dt を掛けていない可能性',
          hintJa: 'speed * dt を掛けると、PC の FPS 差に左右されない滑らかな動きになります。',
        });
      }
    }

    // 3. 無限ループ注意
    if (/^while\s+True\s*:/.test(trimmed)) {
      const blockSlice = lines.slice(i + 1, Math.min(lines.length, i + 15)).join('\n');
      if (!/\b(break|return)\b/.test(blockSlice)) {
        smells.push({
          id: `inf_loop_${lineNum}`,
          severity: 'warn',
          line: lineNum,
          titleJa: 'break の無い while True ループ',
          hintJa: 'ゲームがフリーズする恐れがあります。終了条件か break を必ず入れてください。',
        });
      }
    }

    // 4. 旧 camelCase フック/API 名ヒント
    if (/\bdef\s+(onStart|onUpdate|onCollide)\s*\(/.test(trimmed)) {
      smells.push({
        id: `hook_case_${lineNum}`,
        severity: 'warn',
        line: lineNum,
        titleJa: 'フック名が camelCase になっています',
        hintJa: 'Python 版では on_start / on_update / on_collide（snake_case）を使います。',
      });
    }
    if (/\b(ctx\.setVariable|ctx\.getVariable|ctx\.setHud|ctx\.getHud|ctx\.input\.isDown|ctx\.input\.wasPressed|ctx\.scene\.findByTag|applyDamage|createEntity)\s*\(/.test(trimmed)) {
      smells.push({
        id: `api_case_${lineNum}`,
        severity: 'info',
        line: lineNum,
        titleJa: 'API 名が旧 camelCase のままです',
        hintJa: 'ctx.set_variable / ctx.get_variable / ctx.get_hud / apply_damage / create_entity を使ってください。',
      });
    }

    // 5. dict 戻り値（get_hud / get_camera_aim_ray）への属性アクセス誤用
    const dictAttrMatch = trimmed.match(/\bctx\.(get_hud|get_camera_aim_ray)\s*\(\s*\)\.([a-zA-Z_]\w*)/);
    if (
      dictAttrMatch &&
      !['get', 'keys', 'values', 'items', 'copy', 'update', 'pop', 'setdefault', 'clear'].includes(dictAttrMatch[2])
    ) {
      smells.push({
        id: `dict_attr_${lineNum}`,
        severity: 'warn',
        line: lineNum,
        titleJa: `ctx.${dictAttrMatch[1]}() の戻り値は dict です`,
        hintJa: `".${dictAttrMatch[2]}" ではなく ctx.${dictAttrMatch[1]}().get("${dictAttrMatch[2]}") のようにキー参照してください。`,
      });
    }
  }

  return smells;
}

export const ONE_LINE_CHALLENGES: readonly OneLineChallenge[] = [
  {
    id: 'jump-vy',
    title: '① ジャンプさせよう',
    goal: 'on_start の 1 行を変えて、上向き速度 self.vy を 10 以上に設定してください。',
    hint: 'self.vy = 12.0 のように上向き(+Y)の速度を代入します。',
    starterCode: `def on_start(self, ctx, state):
    # 下の 0.0 を 12.0 などに書き換えてみよう！
    self.vy = 0.0
`,
    expectedCheck: 'jump_vy',
  },
  {
    id: 'move-x-dt',
    title: '② 右へ滑らかに動かそう',
    goal: 'on_update の 1 行を変えて、1 秒間に約 +5m 右（+X）へ動くようにしてください。',
    hint: 'self.transform.x += 5.0 * dt と書くと 60 フレームで +5m 進みます。',
    starterCode: `def on_update(self, ctx, dt, collisions, state):
    # dt を使って右(+X)へ秒速 5.0m で動かしてみよう！
    self.transform.x += 0.0 * dt
`,
    expectedCheck: 'move_x_dt',
  },
  {
    id: 'apply-damage-25',
    title: '③ 箱の HP を 25 減らそう',
    goal: 'on_start で target を取得し、apply_damage でダメージ 25 を与えて HP を 75 にしてください。',
    hint: 'apply_damage(target, 25, "player", ctx) を呼び出します。',
    starterCode: `def on_start(self, ctx, state):
    target = ctx.scene.get("challenge_box")
    if target is not None:
        # ここで target に 25 ダメージを与えよう！
        pass
`,
    expectedCheck: 'damage_25',
  },
];

export const BEHAVIOR_PYTHON_EQUIVALENTS: Readonly<Record<string, BehaviorPythonEquivalent>> = {
  patrol: {
    key: 'patrol',
    title: 'Patrol の中身（往復移動）',
    summary: '基準座標 origin から ±range の間を speed * dt で往復します。',
    code: `def on_start(self, ctx, state):
    state.origin = self.transform.x
    state.dir = 1.0

def on_update(self, ctx, dt, collisions, state):
    self.transform.x += state.dir * 2.2 * dt
    if abs(self.transform.x - state.origin) >= 3.0:
        state.dir *= -1.0`,
  },
  spinner: {
    key: 'spinner',
    title: 'Spinner の中身（継続回転）',
    summary: '毎フレームの経過時間 dt を角速度に掛けて回転させます。',
    code: `def on_update(self, ctx, dt, collisions, state):
    self.transform.rotationY += 3.0 * dt`,
  },
  jumpPad: {
    key: 'jumpPad',
    title: 'JumpPad の中身（バネ台）',
    summary: '接触した相手の上向き速度 vy に bounceForce を代入します。',
    code: `def on_collide(self, other, ctx, state):
    if other.tag == "player":
        other.vy = 17.0
        ctx.sound.play_jump()`,
  },
  collectible: {
    key: 'collectible',
    title: 'Collectible の中身（コイン）',
    summary: 'プレイヤーと触れたらスコアを増やして自身をシーンから削除します。',
    code: `def on_collide(self, other, ctx, state):
    if other.tag == "player":
        hud = ctx.get_hud()
        ctx.set_hud({"score": hud["score"] + 100})
        ctx.sound.play_coin()
        ctx.scene.remove(self.id)`,
  },
  chase: {
    key: 'chase',
    title: 'Chase AI の中身（ベクトル追跡）',
    summary: '相手までの差分ベクトルを正規化し、speed を掛けて追いかけます。',
    code: `import math

def on_update(self, ctx, dt, collisions, state):
    p = ctx.scene.find_one_by_tag("player")
    if p is None:
        return
    dx = p.transform.x - self.transform.x
    dz = p.transform.z - self.transform.z
    dist = math.hypot(dx, dz) or 1.0
    if 0.9 < dist < 9.0:
        self.vx = (dx / dist) * 3.6
        self.vz = (dz / dist) * 3.6`,
  },
  health: {
    key: 'health',
    title: 'Health の中身（共通ダメージ）',
    summary: '誤射防止・無敵時間・シールド吸収・0 到達時イベントを統一関数で処理します。',
    code: `res = apply_damage(target, 25, "player", ctx)
if res["defeated"]:
    print("撃破しました！", target.name)`,
  },
  buildGrid: {
    key: 'buildGrid',
    title: 'BuildGrid の中身（スナップ計算）',
    summary: '照準座標を round() で 4m×3m グリッドへ揃えて壁を生成します。',
    code: `gx = round(hit.point.x / 4.0) * 4.0
gz = round(hit.point.z / 4.0) * 4.0
gy = int(hit.point.y // 3.0) * 3.0`,
  },
  safeZone: {
    key: 'safeZone',
    title: 'SafeZone の中身（円内外判定）',
    summary: '中心からの距離が radius を超えたキャラへシールド貫通ダメージを与えます。',
    code: `import math

dist = math.hypot(player.transform.x - cx, player.transform.z - cz)
if dist > current_radius:
    apply_damage(player, 5, "neutral", ctx, {"ignoreShield": True})`,
  },
  botAI: {
    key: 'botAI',
    title: 'BotAI の中身（優先度 4 状態 FSM）',
    summary: '上から順に条件を見て DEFEND → ROTATE → COMBAT → ROAM を切り替えます。',
    code: `if just_hit and can_build:
    state = "DEFEND"
elif dist_from_zone > zone_radius * 0.85:
    state = "ROTATE"
elif sees_player:
    state = "COMBAT"
else:
    state = "ROAM"`,
  },
};
