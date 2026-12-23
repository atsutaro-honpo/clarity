import { describe, expect, it } from 'vitest';
import { SoundManager } from '../audio/SoundManager';

describe('SoundManager (BGM, Volume & Spatial Audio)', () => {
  it('manages master volume clamping, mute toggle, and BGM preset lifecycle', () => {
    const sound = new SoundManager();

    expect(sound.isMuted()).toBe(false);
    expect(sound.getMasterVolume()).toBeCloseTo(0.8, 3);

    sound.setMasterVolume(1.5);
    expect(sound.getMasterVolume()).toBe(1);
    sound.setMasterVolume(-0.2);
    expect(sound.getMasterVolume()).toBe(0);

    sound.setMuted(true);
    expect(sound.isMuted()).toBe(true);

    sound.startBgm('adventure');
    expect(sound.getBgmPreset()).toBe('adventure');
    sound.stopBgm();
    expect(sound.getBgmPreset()).toBe('none');

    // Does not throw in headless Node environment
    expect(() =>
      sound.playSpatialTone({ x: 5, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, { frequency: 440 })
    ).not.toThrow();
  });
});
