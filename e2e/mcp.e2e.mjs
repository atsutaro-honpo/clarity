import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import net from 'node:net';
import path from 'node:path';

function encodeWsClientFrame(opcode, fin, payload) {
  const mask = crypto.randomBytes(4);
  const masked = Buffer.alloc(payload.length);
  for (let i = 0; i < payload.length; i++) masked[i] = payload[i] ^ mask[i % 4];
  let header;
  const b0 = (fin ? 0x80 : 0x00) | opcode;
  if (payload.length < 126) {
    header = Buffer.alloc(2);
    header[0] = b0;
    header[1] = 0x80 | payload.length;
  } else {
    header = Buffer.alloc(4);
    header[0] = b0;
    header[1] = 0x80 | 126;
    header.writeUInt16BE(payload.length, 2);
  }
  return Buffer.concat([header, mask, masked]);
}

function sendRawWsClientText(socket, text) {
  socket.write(encodeWsClientFrame(0x1, true, Buffer.from(text, 'utf8')));
}

function sendRawWsClientTextFragmented(socket, text, chunkSize = 60000) {
  const payload = Buffer.from(text, 'utf8');
  let offset = 0;
  let first = true;
  while (offset < payload.length) {
    const end = Math.min(payload.length, offset + chunkSize);
    const fin = end >= payload.length;
    socket.write(encodeWsClientFrame(first ? 0x1 : 0x0, fin, payload.subarray(offset, end)));
    first = false;
    offset = end;
  }
}

async function main() {
  const serverScript = path.resolve(process.cwd(), 'scripts/clarity-mcp-server.mjs');
  const token = 'smoke-secret-token-9876';
  const child = spawn(process.execPath, [serverScript, '--port', '0', '--token', token], {
    stdio: ['pipe', 'pipe', 'pipe'],
  });

  const stdoutLines = [];
  const port = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('MCP server startup timeout')), 5000);
    child.stderr.on('data', (chunk) => {
      const m = String(chunk).match(/ws:\/\/127\.0\.0\.1:(\d+)/);
      if (m) {
        clearTimeout(timer);
        resolve(Number(m[1]));
      }
    });
    child.on('error', reject);
  });

  let lineBuf = '';
  child.stdout.on('data', (chunk) => {
    lineBuf += String(chunk);
    const parts = lineBuf.split('\n');
    lineBuf = parts.pop() ?? '';
    for (const p of parts) {
      if (p.trim()) stdoutLines.push(p.trim());
    }
  });

  const waitForRpcId = (targetId) =>
    new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`RPC ${targetId} timeout`)), 5000);
      const poll = setInterval(() => {
        const hit = stdoutLines.find((l) => {
          try {
            return JSON.parse(l).id === targetId;
          } catch {
            return false;
          }
        });
        if (hit) {
          clearInterval(poll);
          clearTimeout(timer);
          resolve(JSON.parse(hit));
        }
      }, 15);
    });

  try {
    // 1. initialize & tools/list
    child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} })}\n`);
    const initRes = await waitForRpcId(1);
    assert.equal(initRes.result.serverInfo.name, 'clarity-engine-mcp');

    child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list' })}\n`);
    const listRes = await waitForRpcId(2);
    const toolNames = listRes.result.tools.map((t) => t.name);
    assert.deepEqual(toolNames, [
      'get_ai_spec',
      'list_assets',
      'list_character_presets',
      'list_visual_presets',
      'get_scene_summary',
      'validate_scene',
      'export_scene',
      'get_entity',
      'query_entities',
      'spawn_entities',
      'update_entity',
      'delete_entity',
      'set_entity_script',
      'patch_entity_script',
      'auto_fix_scene',
      'set_variables',
      'set_ui_widget',
      'delete_ui_widget',
      'clear_scene',
      'load_sample',
      'load_world_preset',
      'sample_terrain_height',
      'scatter_on_terrain',
      'set_environment',
      'manage_levels',
      'manage_checkpoints',
      'apply_batch',
      'play_and_inspect',
      'stop_play',
      'capture_viewport',
      'undo_last_action',
    ]);
    const engineMod = await import('../dist/index.mjs');
    assert.deepEqual(
      toolNames,
      engineMod.AI_MCP_TOOL_CATALOG.map((t) => t.name),
      'MCP server TOOLS and AI_MCP_TOOL_CATALOG must stay in sync'
    );
    const toolByName = new Map(listRes.result.tools.map((t) => [t.name, t]));
    assert.deepEqual(
      toolByName.get('set_environment').inputSchema.properties.environment.properties.bgmPreset.enum,
      [...engineMod.BGM_PRESET_IDS],
      'set_environment.bgmPreset enum must match BGM_PRESET_IDS'
    );
    assert.ok(
      toolByName.get('spawn_entities').inputSchema.properties.entities.items.properties.renderable.properties.type.enum.includes('terrain3d'),
      'spawn_entities renderable.type enum must include terrain3d'
    );
    assert.deepEqual(
      toolByName.get('list_character_presets').inputSchema.properties.proportions.enum,
      ['blocky', 'heroic', 'chibi', 'anime', 'beast', 'animal'],
      'list_character_presets proportions enum must match engine presets'
    );
    assert.ok(
      toolByName.get('list_character_presets').description.includes('全 20 プリセット'),
      'list_character_presets description must mention 20 presets'
    );

    // 2. Reject invalid token (401)
    const status401 = await new Promise((resolve) => {
      const sock = net.createConnection({ host: '127.0.0.1', port }, () => {
        sock.write(
          `GET /?token=wrong HTTP/1.1\r\nHost: 127.0.0.1:${port}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n\r\n`
        );
      });
      sock.once('data', (d) => {
        resolve(String(d).split('\r\n')[0]);
        sock.destroy();
      });
    });
    assert.match(status401, /401/);

    // 3. Reject non-localhost Origin (403)
    const status403 = await new Promise((resolve) => {
      const sock = net.createConnection({ host: '127.0.0.1', port }, () => {
        sock.write(
          `GET /?token=${token} HTTP/1.1\r\nHost: 127.0.0.1:${port}\r\nOrigin: https://evil.example.com\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n\r\n`
        );
      });
      sock.once('data', (d) => {
        resolve(String(d).split('\r\n')[0]);
        sock.destroy();
      });
    });
    assert.match(status403, /403/);

    // 4. Authenticated handshake (101) & tool_call round-trip
    const wsSock = await new Promise((resolve, reject) => {
      const sock = net.createConnection({ host: '127.0.0.1', port }, () => {
        sock.write(
          `GET /?token=${token} HTTP/1.1\r\nHost: 127.0.0.1:${port}\r\nOrigin: http://127.0.0.1:5174\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n\r\n`
        );
      });
      sock.once('data', (d) => {
        const line = String(d).split('\r\n')[0];
        if (line.includes('101')) resolve(sock);
        else reject(new Error(`Unexpected handshake: ${line}`));
      });
    });

    wsSock.on('data', (buf) => {
      if (buf[0] === 0x81) {
        const len = buf[1] & 0x7f;
        const msg = JSON.parse(buf.subarray(2, 2 + len).toString('utf8'));
        if (msg.type === 'tool_call' && msg.tool === 'get_scene_summary') {
          sendRawWsClientText(
            wsSock,
            JSON.stringify({
              id: msg.id,
              type: 'tool_result',
              result: { ok: true, data: { entityCount: 42 } },
            })
          );
        } else if (msg.type === 'tool_call' && msg.tool === 'capture_viewport') {
          const fakePng = 'A'.repeat(180000);
          sendRawWsClientTextFragmented(
            wsSock,
            JSON.stringify({
              id: msg.id,
              type: 'tool_result',
              result: {
                ok: true,
                imageBase64: fakePng,
                imageMimeType: 'image/png',
                data: { bytesApprox: fakePng.length },
              },
            })
          );
        }
      }
    });

    child.stdin.write(
      `${JSON.stringify({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'get_scene_summary', arguments: {} } })}\n`
    );
    const callRes = await waitForRpcId(3);
    assert.equal(JSON.parse(callRes.result.content[0].text).entityCount, 42);

    // 5. Fragmented large payload (>128KB, e.g. PNG capture_viewport)
    child.stdin.write(
      `${JSON.stringify({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'capture_viewport', arguments: {} } })}\n`
    );
    const capRes = await waitForRpcId(4);
    assert.equal(capRes.result.content[0].type, 'image');
    assert.equal(capRes.result.content[0].data.length, 180000);

    // 6. MCP Resources & Prompts
    child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: 5, method: 'resources/list' })}\n`);
    const resList = await waitForRpcId(5);
    assert.deepEqual(
      resList.result.resources.map((r) => r.uri),
      ['clarity://spec/core', 'clarity://spec/full', 'clarity://scene/summary']
    );

    child.stdin.write(
      `${JSON.stringify({ jsonrpc: '2.0', id: 6, method: 'resources/read', params: { uri: 'clarity://spec/core' } })}\n`
    );
    const specRead = await waitForRpcId(6);
    assert.match(specRead.result.contents[0].text, /Clarity Engine/);
    assert.match(specRead.result.contents[0].text, /hyrule_field/);

    child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: 7, method: 'prompts/list' })}\n`);
    const promptList = await waitForRpcId(7);
    assert.deepEqual(
      promptList.result.prompts.map((p) => p.name),
      ['build-3d-game', 'remix-current-scene', 'debug-and-repair-scene']
    );

    child.stdin.write(
      `${JSON.stringify({
        jsonrpc: '2.0',
        id: 8,
        method: 'prompts/get',
        params: { name: 'build-3d-game', arguments: { goal: '恐竜アスレチック' } },
      })}\n`
    );
    const promptGet = await waitForRpcId(8);
    assert.match(promptGet.result.messages[0].content.text, /恐竜アスレチック/);
    assert.match(promptGet.result.messages[0].content.text, /assertions/);

    wsSock.destroy();
  } finally {
    child.stdin.end();
    child.kill();
  }

  // 7. Headless direct mode (--headless --scene) without browser/WebSocket
  const headlessChild = spawn(
    process.execPath,
    [serverScript, '--headless', '--scene', 'e2e/fixtures/verify-sample.scene.json'],
    { stdio: ['pipe', 'pipe', 'pipe'] }
  );
  const headlessLines = [];
  let headlessBuf = '';
  headlessChild.stdout.on('data', (chunk) => {
    headlessBuf += String(chunk);
    const parts = headlessBuf.split('\n');
    headlessBuf = parts.pop() ?? '';
    for (const p of parts) {
      if (p.trim()) headlessLines.push(p.trim());
    }
  });
  const waitHeadlessRpc = (targetId) =>
    new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`Headless RPC ${targetId} timeout`)), 15000);
      const poll = setInterval(() => {
        const hit = headlessLines.find((l) => {
          try {
            return JSON.parse(l).id === targetId;
          } catch {
            return false;
          }
        });
        if (hit) {
          clearInterval(poll);
          clearTimeout(timer);
          resolve(JSON.parse(hit));
        }
      }, 20);
    });

  try {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Headless MCP startup timeout')), 5000);
      headlessChild.stderr.on('data', (chunk) => {
        if (String(chunk).includes('Headless direct mode ready')) {
          clearTimeout(timer);
          resolve();
        }
      });
      headlessChild.on('error', reject);
    });

    headlessChild.stdin.write(
      `${JSON.stringify({ jsonrpc: '2.0', id: 101, method: 'resources/read', params: { uri: 'clarity://scene/summary' } })}\n`
    );
    const hSum = await waitHeadlessRpc(101);
    assert.equal(JSON.parse(hSum.result.contents[0].text).entityCount, 3);

    headlessChild.stdin.write(
      `${JSON.stringify({
        jsonrpc: '2.0',
        id: 102,
        method: 'tools/call',
        params: {
          name: 'play_and_inspect',
          arguments: {
            frames: 30,
            stopAfter: true,
            assertions: [
              { target: 'var.booted', op: '==', expected: true },
              { target: 'var.ticks', op: '==', expected: 30 },
              { target: 'scriptErrors', op: '==', expected: 0 },
            ],
          },
        },
      })}\n`
    );
    const hPlay = await waitHeadlessRpc(102);
    assert.equal(hPlay.result.isError, undefined);
    const hPlayData = JSON.parse(hPlay.result.content[0].text);
    assert.equal(hPlayData.assertionsPassed, true);
    assert.equal(hPlayData.variables.ticks, 30);

    headlessChild.stdin.write(
      `${JSON.stringify({ jsonrpc: '2.0', id: 103, method: 'tools/call', params: { name: 'export_scene', arguments: {} } })}\n`
    );
    const hExp = await waitHeadlessRpc(103);
    assert.equal(JSON.parse(hExp.result.content[0].text).scene.version, 2);

    console.log(
      'MCP bridge smoke test PASSED (31 tools, Resources/Prompts, 401/403/101 WS relay, fragmented PNG, headless direct mode).'
    );
  } finally {
    headlessChild.stdin.end();
    headlessChild.kill();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
