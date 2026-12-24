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

  it('tracks, clamps, and clears virtual analog axes', () => {
    const input = new InputManager();
    expect(input.getAxis('steer')).toBe(0);

    input.setVirtualAxis('steer', 0.65);
    expect(input.getAxis('steer')).toBeCloseTo(0.65);

    input.setVirtualAxis('steer', 2.5);
    expect(input.getAxis('steer')).toBe(1);

    input.setVirtualAxis('steer', -3.0);
    expect(input.getAxis('steer')).toBe(-1);

    input.setVirtualAxis('steer', 0.00001);
    expect(input.getAxis('steer')).toBe(0);

    input.setVirtualAxis('steer', -0.4);
    input.setVirtualAxis('auto_accel', 1);
    input.setVirtualAxis('bad', Number.NaN);
    expect(input.getAxis('bad')).toBe(0);
    input.clearVirtualKeys();
    expect(input.getAxis('steer')).toBe(0);
    expect(input.getAxis('auto_accel')).toBe(0);

    input.setVirtualAxis('steer', 0.8);
    input.reset();
    expect(input.getAxis('steer')).toBe(0);
  });
});
