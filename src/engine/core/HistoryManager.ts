import type { SceneJSON } from './Scene';

export interface HistoryState {
  canUndo: boolean;
  canRedo: boolean;
  pastCount: number;
  futureCount: number;
}

export class HistoryManager {
  private past: SceneJSON[] = [];
  private future: SceneJSON[] = [];
  private readonly maxSize: number;

  constructor(maxSize = 50) {
    this.maxSize = maxSize;
  }

  push(snapshot: SceneJSON): void {
    this.past.push(structuredClone(snapshot));
    if (this.past.length > this.maxSize) {
      this.past.shift();
    }
    this.future = [];
  }

  undo(currentSnapshot: SceneJSON): SceneJSON | null {
    const previous = this.past.pop();
    if (!previous) {
      return null;
    }
    this.future.push(structuredClone(currentSnapshot));
    if (this.future.length > this.maxSize) {
      this.future.shift();
    }
    return structuredClone(previous);
  }

  redo(currentSnapshot: SceneJSON): SceneJSON | null {
    const next = this.future.pop();
    if (!next) {
      return null;
    }
    this.past.push(structuredClone(currentSnapshot));
    if (this.past.length > this.maxSize) {
      this.past.shift();
    }
    return structuredClone(next);
  }

  canUndo(): boolean {
    return this.past.length > 0;
  }

  canRedo(): boolean {
    return this.future.length > 0;
  }

  clear(): void {
    this.past = [];
    this.future = [];
  }

  getState(): HistoryState {
    return {
      canUndo: this.canUndo(),
      canRedo: this.canRedo(),
      pastCount: this.past.length,
      futureCount: this.future.length,
    };
  }

  /** 作業履歴リプレイ用に過去の SceneJSON スナップショット一覧（古い順）を安全に複製して返す。 */
  getPastSnapshots(): SceneJSON[] {
    return this.past.map((snap) => structuredClone(snap));
  }
}
