import { describe, expect, it } from 'vitest';
import { DEFAULT_CHARACTER_APPEARANCE } from '../core/CharacterModel';
import { createEntity } from '../core/Entity';
import { Scene } from '../core/Scene';
import { createUIWidget } from '../core/UIWidget';
import { buildStandaloneGameHtml } from '../../utils/exportHtml';
import { decodeProjectFromHash, encodeProjectToShareUrl } from '../../utils/shareUrl';
import {
  clearAutosave,
  formatAutosaveTime,
  loadAutosave,
  saveAutosave,
  type StorageLike,
} from '../../utils/autosave';

describe('shareUrl & exportHtml utilities', () => {
  it('encodes and decodes project JSON through #play= share URLs including Japanese & character3d', async () => {
    const scene = new Scene();
    scene.add(
      createEntity({
        name: '勇者キャラ',
        tag: 'player',
        renderable: {
          type: 'character3d',
          color: '#2563eb',
          character: {
            ...DEFAULT_CHARACTER_APPEARANCE,
            hatStyle: 'crown',
            accessory: 'sword',
          },
        },
      })
    );
    scene.addUIWidget(createUIWidget({ type: 'label', label: 'スコア', x: 5, y: 10 }));

    const rawJson = JSON.stringify({
      format: 'blocka-project',
      version: 1,
      activeLevelId: 'stage_1',
      levels: [{ id: 'stage_1', name: 'Stage 1', scene: scene.toJSON() }],
    });

    const url = await encodeProjectToShareUrl(rawJson, 'https://example.com/blocka/');
    expect(url.startsWith('https://example.com/blocka/#play=')).toBe(true);

    const hash = url.slice(url.indexOf('#play='));
    const decoded = await decodeProjectFromHash(hash);
    expect(decoded).toBe(rawJson);

    // raw. フォールバック形式もデコード可能であることを確認
    const bytes = new TextEncoder().encode(rawJson);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    const b64url = btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    expect(await decodeProjectFromHash(`#play=raw.${b64url}`)).toBe(rawJson);

    expect(await decodeProjectFromHash('')).toBeNull();
    expect(await decodeProjectFromHash('#other=123')).toBeNull();
    expect(await decodeProjectFromHash('#play=')).toBeNull();
  });

  it('builds safe standalone HTML documents escaping </script> and unsafe title chars', () => {
    const payload = JSON.stringify({
      version: 2,
      entities: [{ name: '</script><script>alert(1)</script>' }],
    });

    const html = buildStandaloneGameHtml(payload, 'My <Game> & "Demo"');
    expect(html.startsWith('<!doctype html>')).toBe(true);
    expect(html).toContain('<title>My Game  Demo - Powered by Clarity Engine</title>');
    expect(html).toContain('<script id="blocka-project" type="application/json">');
    expect(html).not.toContain('</script><script>alert(1)');
    expect(html).toContain('\\u003c/script>');
    // 旧来の簡易重複ランタイム (esm.sh/three) を含まない単一ソースパッケージであることを確認
    expect(html).not.toContain('esm.sh/three');
    expect(html).toContain('window.__CLARITY_PLAYER_CONFIG__');
    expect(html).toContain('clarity-player-fallback');
  });

  it('supports single-source playerBundleUrl, pyodideIndexURL, and inlineEngineJs options safely', () => {
    const payload = JSON.stringify({ format: 'blocka-project', version: 1, levels: [] });

    const bundledHtml = buildStandaloneGameHtml(payload, 'Bundled Game', {
      playerBundleUrl: './assets/player.js?v=1&x="bad"',
      pyodideIndexURL: './custom-pyodide/',
    });
    expect(bundledHtml).not.toContain('clarity-player-fallback');
    expect(bundledHtml).toContain('src="./assets/player.js?v=1&amp;x=&quot;bad&quot;"');
    expect(bundledHtml).toContain('"pyodideIndexURL":"./custom-pyodide/"');

    const inlineHtml = buildStandaloneGameHtml(payload, 'Inline Game', {
      inlineEngineJs: 'console.log("</script><script>x()");',
    });
    expect(inlineHtml).not.toContain('clarity-player-fallback');
    expect(inlineHtml).toContain('console.log("<\\/script><script>x()");');
    expect(inlineHtml).not.toContain('console.log("</script><script>x()");');
  });

  it('saves, loads, handles corrupt data, and clears autosave records safely', () => {
    const map = new Map<string, string>();
    const storage: StorageLike = {
      getItem: (k) => map.get(k) ?? null,
      setItem: (k, v) => {
        map.set(k, v);
      },
      removeItem: (k) => {
        map.delete(k);
      },
    };

    expect(loadAutosave(storage)).toBeNull();
    const savedAt = new Date(2026, 11, 20, 9, 5).getTime();
    expect(formatAutosaveTime(savedAt)).toBe('12/20 09:05');

    const ok = saveAutosave(
      { savedAt, projectJson: '{"format":"blocka-project"}', activeTutorialId: 'tut_1' },
      storage
    );
    expect(ok).toBe(true);

    const loaded = loadAutosave(storage);
    expect(loaded).toEqual({
      savedAt,
      projectJson: '{"format":"blocka-project"}',
      activeTutorialId: 'tut_1',
    });

    // 不正 JSON 耐性
    map.set('blocka_autosave_v1', '{broken-json');
    expect(loadAutosave(storage)).toBeNull();

    clearAutosave(storage);
    expect(map.size).toBe(0);
  });
});
