import { describe, expect, it } from 'vitest';
import { InputManager, isEditableTarget } from '../core/InputManager';

type ListenerRecord = {
  listener: EventListener;
  capture: boolean;
};

function createFakeWindowAndDocument() {
  const winListeners = new Map<string, ListenerRecord[]>();
  const docListeners = new Map<string, ListenerRecord[]>();
  let hidden = false;
  let focused = true;
  let pointerLockElement: unknown = null;

  const add = (
    map: Map<string, ListenerRecord[]>,
    type: string,
    listener: EventListenerOrEventListenerObject,
    options?: boolean | AddEventListenerOptions
  ) => {
    const capture = typeof options === 'boolean' ? options : Boolean(options?.capture);
    const fn =
      typeof listener === 'function' ? listener : listener.handleEvent.bind(listener);
    const list = map.get(type) ?? [];
    list.push({ listener: fn, capture });
    map.set(type, list);
  };

  const remove = (
    map: Map<string, ListenerRecord[]>,
    type: string,
    listener: EventListenerOrEventListenerObject,
    options?: boolean | EventListenerOptions
  ) => {
    const capture = typeof options === 'boolean' ? options : Boolean(options?.capture);
    const list = map.get(type);
    if (!list) return;
    map.set(
      type,
      list.filter((entry) => entry.listener !== listener || entry.capture !== capture)
    );
  };

  const dispatch = (
    map: Map<string, ListenerRecord[]>,
    type: string,
    event: Record<string, unknown> = {},
    captureFilter?: boolean
  ) => {
    const list = map.get(type) ?? [];
    for (const entry of [...list]) {
      if (captureFilter !== undefined && entry.capture !== captureFilter) continue;
      entry.listener(event as unknown as Event);
    }
  };

  const fakeDoc = {
    get hidden() {
      return hidden;
    },
    get pointerLockElement() {
      return pointerLockElement;
    },
    activeElement: null,
    hasFocus: () => focused,
    addEventListener: (
      type: string,
      listener: EventListenerOrEventListenerObject,
      options?: boolean | AddEventListenerOptions
    ) => add(docListeners, type, listener, options),
    removeEventListener: (
      type: string,
      listener: EventListenerOrEventListenerObject,
      options?: boolean | EventListenerOptions
    ) => remove(docListeners, type, listener, options),
  };

  const fakeWin = {
    document: fakeDoc,
    addEventListener: (
      type: string,
      listener: EventListenerOrEventListenerObject,
      options?: boolean | AddEventListenerOptions
    ) => add(winListeners, type, listener, options),
    removeEventListener: (
      type: string,
      listener: EventListenerOrEventListenerObject,
      options?: boolean | EventListenerOptions
    ) => remove(winListeners, type, listener, options),
  };

  return {
    fakeWin: fakeWin as unknown as Window,
    setHidden: (v: boolean) => {
      hidden = v;
    },
    setFocused: (v: boolean) => {
      focused = v;
    },
    setPointerLockElement: (el: unknown) => {
      pointerLockElement = el;
    },
    dispatchWin: (type: string, event: Record<string, unknown> = {}, capture?: boolean) =>
      dispatch(winListeners, type, event, capture),
    dispatchDoc: (type: string, event: Record<string, unknown> = {}) =>
      dispatch(docListeners, type, event),
  };
}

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

  it('clears held physical keys and mouse buttons on pointerlockchange without breaking virtual keys', () => {
    const env = createFakeWindowAndDocument();
    const input = new InputManager();
    input.attach(env.fakeWin);

    env.setPointerLockElement({});
    env.dispatchWin('keydown', { code: 'KeyW', preventDefault: () => {} });
    env.dispatchWin('mousedown', { button: 0 });
    input.setVirtualKey('Space', true);

    expect(input.isDown('KeyW')).toBe(true);
    expect(input.isDown('MouseLeft')).toBe(true);
    expect(input.isDown('Space')).toBe(true);

    // Exiting pointer lock clears physical inputs so keys cannot stick
    env.setPointerLockElement(null);
    env.dispatchDoc('pointerlockchange');

    expect(input.isDown('KeyW')).toBe(false);
    expect(input.isDown('MouseLeft')).toBe(false);
    expect(input.wasReleased('KeyW')).toBe(true);
    expect(input.isDown('Space')).toBe(true);

    input.detach();
  });

  it('ignores IME composing keydown and modifier shortcuts, and releases stuck keys on Meta keyup', () => {
    const env = createFakeWindowAndDocument();
    const input = new InputManager();
    input.attach(env.fakeWin);

    env.dispatchWin('keydown', { code: 'KeyW', isComposing: true, preventDefault: () => {} });
    expect(input.isDown('KeyW')).toBe(false);

    env.dispatchWin('keydown', { code: 'KeyD', metaKey: true, preventDefault: () => {} });
    env.dispatchWin('keydown', { code: 'KeyS', ctrlKey: true, preventDefault: () => {} });
    env.dispatchWin('keydown', { code: 'KeyA', altKey: true, preventDefault: () => {} });
    expect(input.isAnyDown(['KeyD', 'KeyS', 'KeyA'])).toBe(false);

    // Shift + W is allowed for flying/drifting
    env.dispatchWin('keydown', { code: 'KeyW', shiftKey: true, preventDefault: () => {} });
    expect(input.isDown('KeyW')).toBe(true);

    // Releasing Meta clears any lingering non-modifier keys (macOS Cmd safety net)
    env.dispatchWin('keyup', { code: 'MetaLeft', shiftKey: false }, true);
    expect(input.isDown('KeyW')).toBe(false);

    input.detach();
  });

  it('self-heals stuck mouse buttons via mousemove bitmask and clears on unprevented contextmenu', () => {
    const env = createFakeWindowAndDocument();
    const input = new InputManager();
    input.attach(env.fakeWin);

    env.setPointerLockElement({});
    env.dispatchWin('mousedown', { button: 0 });
    env.dispatchWin('keydown', { code: 'KeyW', preventDefault: () => {} });
    expect(input.isDown('MouseLeft')).toBe(true);

    // Prevented contextmenu (FPS right-click placement) keeps WASD active
    env.dispatchWin('contextmenu', { defaultPrevented: true });
    expect(input.isDown('KeyW')).toBe(true);

    // Mouse moved with buttons === 0 self-heals dropped mouseup
    env.dispatchWin('mousemove', { buttons: 0 }, true);
    expect(input.isDown('MouseLeft')).toBe(false);

    // Unprevented contextmenu clears held keys
    env.dispatchWin('contextmenu', { defaultPrevented: false });
    expect(input.isDown('KeyW')).toBe(false);

    input.detach();
  });

  it('self-heals stuck keys when iframe focus is lost without blur and resets on visibility hidden', () => {
    const env = createFakeWindowAndDocument();
    const input = new InputManager();
    input.attach(env.fakeWin);

    env.setFocused(true);
    env.dispatchWin('keydown', { code: 'KeyW', preventDefault: () => {} });
    expect(input.isDown('KeyW')).toBe(true);

    // Focus leaves iframe without firing blur or keyup
    env.setFocused(false);
    expect(input.isDown('KeyW')).toBe(false);

    // Visibility change to hidden resets everything
    env.setFocused(true);
    env.dispatchWin('keydown', { code: 'KeyA', preventDefault: () => {} });
    input.setVirtualKey('KeyD', true);
    env.setHidden(true);
    env.dispatchDoc('visibilitychange');
    expect(input.isDown('KeyA')).toBe(false);
    expect(input.isDown('KeyD')).toBe(false);

    input.detach();
  });
});
