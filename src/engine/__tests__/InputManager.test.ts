import { describe, expect, it } from 'vitest';
import { InputManager, isEditableTarget } from '../core/InputManager';

describe('InputManager', () => {
  it('returns false for null or non-element targets in isEditableTarget', () => {
    expect(isEditableTarget(null)).toBe(false);
  });

  it('tracks key states cleanly without browser window', () => {
    const input = new InputManager();
    expect(input.isDown('Space')).toBe(false);
    expect(input.wasPressed('Space')).toBe(false);
    expect(input.isAnyDown(['KeyA', 'ArrowLeft'])).toBe(false);
    input.endFrame();
    input.reset();
    expect(input.isDown('Space')).toBe(false);
  });
});
