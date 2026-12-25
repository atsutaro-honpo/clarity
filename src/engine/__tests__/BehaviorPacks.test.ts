import { describe, expect, it } from 'vitest';
import {
  ALL_BEHAVIOR_PACKS,
  BEHAVIOR_CATALOG,
  BEHAVIOR_PACK_META,
  CORE_BEHAVIOR_CATALOG,
  GENRE_BEHAVIOR_CATALOG,
  BehaviorRegistry,
  BehaviorSystem,
  CombatRoyaleOverlays,
  ROYALE_PACK_ID,
  ThreeRenderer,
  VOXEL_PACK_ID,
  generateAISpecMarkdown,
  getBehaviorCatalogByPack,
  getBehaviorPack,
  registerRoyalePack,
  registerVoxelPack,
} from '../index';

describe('Behavior Pack Separation (Core vs Genre Packs)', () => {
  it('partitions all behaviors cleanly into core (19) and genre packs (4)', () => {
    expect(ALL_BEHAVIOR_PACKS).toEqual(['core', 'voxel', 'royale']);
    expect(CORE_BEHAVIOR_CATALOG).toHaveLength(19);
    expect(GENRE_BEHAVIOR_CATALOG).toHaveLength(4);
    expect(CORE_BEHAVIOR_CATALOG.length + GENRE_BEHAVIOR_CATALOG.length).toBe(
      BEHAVIOR_CATALOG.length
    );

    expect(BEHAVIOR_PACK_META.core.isCore).toBe(true);
    expect(BEHAVIOR_PACK_META.voxel.isCore).toBe(false);
    expect(BEHAVIOR_PACK_META.royale.isCore).toBe(false);

    expect(getBehaviorCatalogByPack('voxel').map((b) => b.key)).toEqual(['voxelBuilder']);
    expect(getBehaviorCatalogByPack('royale').map((b) => b.key).sort()).toEqual([
      'botAI',
      'buildGrid',
      'safeZone',
    ]);

    expect(getBehaviorPack('playerControl')).toBe('core');
    expect(getBehaviorPack('script')).toBe('core');
    expect(getBehaviorPack('health')).toBe('core');
    expect(getBehaviorPack('voxelBuilder')).toBe('voxel');
    expect(getBehaviorPack('buildGrid')).toBe('royale');
    expect(getBehaviorPack('safeZone')).toBe('royale');
    expect(getBehaviorPack('botAI')).toBe('royale');
  });

  it('registers only core plugins when enabledPacks is ["core"] and keeps full default compatibility', () => {
    const coreOnly = new BehaviorSystem({ enabledPacks: ['core'] });
    expect(coreOnly.getEnabledPacks()).toEqual(['core']);
    const coreKeys = coreOnly.getRegistry().listKeys();
    expect(coreKeys).toContain('playerControl');
    expect(coreKeys).toContain('script');
    expect(coreKeys).toContain('health');
    expect(coreKeys).not.toContain('voxelBuilder');
    expect(coreKeys).not.toContain('buildGrid');
    expect(coreKeys).not.toContain('safeZone');
    expect(coreKeys).not.toContain('botAI');

    // Dynamic opt-in registration adds only the requested genre pack
    coreOnly.registerPack('royale');
    expect(coreOnly.getEnabledPacks()).toEqual(['core', 'royale']);
    const afterRoyale = coreOnly.getRegistry().listKeys();
    expect(afterRoyale).toContain('buildGrid');
    expect(afterRoyale).toContain('safeZone');
    expect(afterRoyale).toContain('botAI');
    expect(afterRoyale).not.toContain('voxelBuilder');

    // Default constructor stays 100% backwards-compatible
    const full = new BehaviorSystem();
    expect(full.getEnabledPacks()).toEqual(['core', 'voxel', 'royale']);
    const fullKeys = full.getRegistry().listKeys();
    expect(fullKeys).toContain('voxelBuilder');
    expect(fullKeys).toContain('buildGrid');
    expect(fullKeys).toContain('safeZone');
    expect(fullKeys).toContain('botAI');
  });

  it('separates Core and Genre Packs in generateAISpecMarkdown and supports core-only specs', () => {
    const fullMd = generateAISpecMarkdown();
    expect(fullMd).toContain('## Core Behavior 一覧 (19 種');
    expect(fullMd).toContain('## ジャンル固有拡張パック');
    expect(fullMd).toContain('Pack: Voxel / Craft');
    expect(fullMd).toContain('Pack: Battle Royale');
    expect(fullMd).toContain('`environment.bgmPreset`');
    expect(fullMd).toContain('dungeon');

    const coreMd = generateAISpecMarkdown({ includePacks: ['core'] });
    expect(coreMd).toContain('## Core Behavior 一覧 (19 種');
    expect(coreMd).not.toContain('## ジャンル固有拡張パック');
    for (const item of CORE_BEHAVIOR_CATALOG) {
      expect(coreMd).toContain(`\`${item.key}\``);
    }
    for (const item of GENRE_BEHAVIOR_CATALOG) {
      expect(coreMd).not.toContain(`\`${item.key}\``);
    }
  });

  it('registers physically separated pack modules and injects CombatRoyaleOverlays optionally into ThreeRenderer', () => {
    expect(VOXEL_PACK_ID).toBe('voxel');
    expect(ROYALE_PACK_ID).toBe('royale');

    const registry = new BehaviorRegistry();
    registerVoxelPack(registry);
    expect(registry.listKeys()).toEqual(['voxelBuilder']);

    registerRoyalePack(registry);
    expect(registry.listKeys().sort()).toEqual(['botAI', 'buildGrid', 'safeZone', 'voxelBuilder']);

    // Generic renderer works with zero genre overlays; Royale overlay plugs in cleanly
    const bareRenderer = new ThreeRenderer();
    const royaleRenderer = new ThreeRenderer({ overlays: [new CombatRoyaleOverlays()] });
    expect(bareRenderer).toBeDefined();
    expect(royaleRenderer).toBeDefined();
  });
});
