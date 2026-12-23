import { BEHAVIOR_PHASE_ORDER, type BehaviorPhase, type BehaviorPlugin } from './types';

/**
 * 1ファイル1機能の Behavior プラグインをフェーズ別に管理するレジストリ。
 * 更新順序は常に BEHAVIOR_PHASE_ORDER に固定される。
 */
export class BehaviorRegistry {
  private readonly pluginsByKey = new Map<string, BehaviorPlugin>();
  private readonly buckets = new Map<BehaviorPhase, BehaviorPlugin[]>();

  constructor() {
    for (const phase of BEHAVIOR_PHASE_ORDER) {
      this.buckets.set(phase, []);
    }
  }

  register(plugin: BehaviorPlugin): void {
    if (this.pluginsByKey.has(plugin.key)) {
      this.unregister(plugin.key);
    }
    this.pluginsByKey.set(plugin.key, plugin);
    const list = this.buckets.get(plugin.phase);
    if (list) {
      list.push(plugin);
    }
  }

  unregister(key: string): boolean {
    const existing = this.pluginsByKey.get(key);
    if (!existing) return false;
    this.pluginsByKey.delete(key);
    const list = this.buckets.get(existing.phase);
    if (list) {
      const idx = list.indexOf(existing);
      if (idx !== -1) list.splice(idx, 1);
    }
    return true;
  }

  getByPhase(phase: BehaviorPhase): readonly BehaviorPlugin[] {
    return this.buckets.get(phase) ?? [];
  }

  resetAll(): void {
    for (const plugin of this.pluginsByKey.values()) {
      plugin.reset?.();
    }
  }

  listKeys(): string[] {
    return Array.from(this.pluginsByKey.keys());
  }
}
