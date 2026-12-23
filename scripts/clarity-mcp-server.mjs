#!/usr/bin/env node
/**
 * Clarity Engine — ローカル専用 MCP ブリッジサーバー (依存ゼロ・Node.js 標準ライブラリのみ)
 *
 * - MCP クライアント（Antigravity / Claude Desktop 等）とは stdio JSON-RPC 2.0 で通信
 * - Clarity Studio（ブラウザ / 将来の Tauri 版）とは 127.0.0.1 限定 WebSocket + ワンタイムトークンで通信
 *
 * 起動例:
 *   npm run mcp
 *   node scripts/clarity-mcp-server.mjs --port 4175
 *
 * 環境変数:
 *   CLARITY_MCP_PORT  (デフォルト: 4175)
 *   CLARITY_MCP_TOKEN (未指定時は起動ごとにランダム生成し stderr へ出力)
 */
import crypto from 'node:crypto';
import http from 'node:http';
import readline from 'node:readline';

const args = process.argv.slice(2);
function getArg(flag, fallback) {
  const idx = args.indexOf(flag);
  if (idx !== -1 && idx + 1 < args.length) return args[idx + 1];
  return fallback;
}

const PORT = Number(getArg('--port', process.env.CLARITY_MCP_PORT ?? '4175'));
const HOST = '127.0.0.1';
const TOKEN = String(
  getArg('--token', process.env.CLARITY_MCP_TOKEN ?? crypto.randomBytes(16).toString('hex'))
);
const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

const MCP_TOOLS = [
  {
    name: 'get_scene_summary',
    description:
      '現在の Clarity Studio シーンの軽量サマリー（Entity 一覧・Behavior・変数・UIWidget・環境）を取得する。',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'spawn_entities',
    description:
      'AssetCatalog の assetId、または entities 配列を指定して一括配置する（Undo 記録付き）。',
    inputSchema: {
      type: 'object',
      properties: {
        assetId: { type: 'string', description: '例: house_cabin, tree_pine, race_kart' },
        x: { type: 'number' },
        y: { type: 'number' },
        z: { type: 'number' },
        entities: { type: 'array', items: { type: 'object' } },
      },
    },
  },
  {
    name: 'update_entity',
    description: '指定 ID の Entity の transform / renderable / 物理設定を更新する（Undo 記録付き）。',
    inputSchema: {
      type: 'object',
      required: ['id', 'patch'],
      properties: {
        id: { type: 'string' },
        patch: { type: 'object' },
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
    name: 'set_ui_widget',
    description: 'HP バー・スコア・照準・ホットバー・ミニマップ等の UIWidget を追加または更新する。',
    inputSchema: {
      type: 'object',
      required: ['widget'],
      properties: { widget: { type: 'object' } },
    },
  },
  {
    name: 'play_and_inspect',
    description:
      'Play モードで指定フレーム数（1〜180）をステップ実行し、HUD・変数・scriptErrors（日本語先生ヒント付き）・ログを取得する。',
    inputSchema: {
      type: 'object',
      properties: {
        frames: { type: 'number', description: '実行フレーム数（デフォルト 30）' },
        stopAfter: { type: 'boolean', description: '検証後に Edit モードへ戻すか' },
      },
    },
  },
  {
    name: 'capture_viewport',
    description: '現在の 3D ビューポートを PNG 画像（base64）として取得する。',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'undo_last_action',
    description: 'HistoryManager.undo() で直前の変更を取り消す。',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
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
        `Clarity Studio が未接続です。エディタ右側 World タブ「ローカル AI (MCP) 接続」に ws://${HOST}:${serverPort} とトークンを入力して接続してください。`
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
        capabilities: { tools: {} },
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

  if (method === 'tools/call') {
    const toolName = params?.name;
    const toolArgs = params?.arguments ?? {};
    try {
      const res = await sendToolCallToEditor(toolName, toolArgs);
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

server.listen(PORT, HOST, () => {
  const addr = server.address();
  serverPort = typeof addr === 'object' && addr ? addr.port : PORT;
  process.stderr.write(
    `[Clarity MCP] Listening on ws://${HOST}:${serverPort} (127.0.0.1 only)\n`
  );
  process.stderr.write(`[Clarity MCP] Session Token: ${TOKEN}\n`);
});

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on('line', (line) => {
  void handleRpcMessage(line);
});
rl.on('close', () => {
  rejectAllPending('MCP stdin closed.');
  server.close(() => process.exit(0));
});
process.on('SIGINT', () => {
  rejectAllPending('SIGINT');
  server.close(() => process.exit(0));
});
