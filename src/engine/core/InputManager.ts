export function isEditableTarget(target: EventTarget | null): boolean {
  if (!target || typeof HTMLElement === 'undefined' || !(target instanceof HTMLElement)) {
    return false;
  }
  if (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement
  ) {
    return true;
  }
  return target.isContentEditable;
}

function mouseButtonToCode(button: number): string | null {
  if (button === 0) return 'MouseLeft';
  if (button === 1) return 'MouseMiddle';
  if (button === 2) return 'MouseRight';
  return null;
}

export class InputManager {
  private readonly keysDown = new Set<string>();
  private readonly keysPressed = new Set<string>();
  private readonly keysReleased = new Set<string>();
  private target: Window | null = null;

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    // input / textarea / select にフォーカスがある場合は処理をスキップ
    if (
      isEditableTarget(event.target) ||
      isEditableTarget(document.activeElement)
    ) {
      return;
    }

    const code = event.code;
    // Space や矢印キーでフォーカス中のボタン（■ STOP 等）が誤押下されるのを防止
    if (
      code === 'Space' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight'
    ) {
      if (
        typeof document !== 'undefined' &&
        document.activeElement instanceof HTMLButtonElement
      ) {
        document.activeElement.blur();
      }
      event.preventDefault();
    }

    if (!this.keysDown.has(code)) {
      this.keysPressed.add(code);
    }
    this.keysDown.add(code);
  };

  private readonly handleKeyUp = (event: KeyboardEvent): void => {
    const code = event.code;
    if (this.keysDown.has(code)) {
      this.keysDown.delete(code);
      this.keysReleased.add(code);
    }
  };

  private readonly handleMouseDown = (event: MouseEvent): void => {
    const code = mouseButtonToCode(event.button);
    if (!code) return;
    const activeEl = typeof document !== 'undefined' ? document.activeElement : null;
    if (isEditableTarget(event.target) || isEditableTarget(activeEl)) {
      return;
    }
    const isPointerLocked =
      typeof document !== 'undefined' && document.pointerLockElement != null;
    const isCanvasTarget =
      typeof HTMLCanvasElement !== 'undefined' && event.target instanceof HTMLCanvasElement;
    if (!isPointerLocked && !isCanvasTarget) {
      return;
    }
    if (!this.keysDown.has(code)) {
      this.keysPressed.add(code);
    }
    this.keysDown.add(code);
  };

  private readonly handleMouseUp = (event: MouseEvent): void => {
    const code = mouseButtonToCode(event.button);
    if (!code) return;
    if (this.keysDown.has(code)) {
      this.keysDown.delete(code);
      this.keysReleased.add(code);
    }
  };

  private readonly handleBlur = (): void => {
    this.reset();
  };

  attach(target: Window = window): void {
    if (this.target) {
      this.detach();
    }
    this.target = target;
    target.addEventListener('keydown', this.handleKeyDown);
    target.addEventListener('keyup', this.handleKeyUp);
    target.addEventListener('mousedown', this.handleMouseDown);
    target.addEventListener('mouseup', this.handleMouseUp);
    target.addEventListener('blur', this.handleBlur);
  }

  detach(): void {
    if (!this.target) {
      return;
    }
    this.target.removeEventListener('keydown', this.handleKeyDown);
    this.target.removeEventListener('keyup', this.handleKeyUp);
    this.target.removeEventListener('mousedown', this.handleMouseDown);
    this.target.removeEventListener('mouseup', this.handleMouseUp);
    this.target.removeEventListener('blur', this.handleBlur);
    this.target = null;
    this.reset();
  }

  isDown(code: string): boolean {
    return this.keysDown.has(code);
  }

  isAnyDown(codes: readonly string[]): boolean {
    return codes.some((code) => this.keysDown.has(code));
  }

  wasPressed(code: string): boolean {
    return this.keysPressed.has(code);
  }

  wasAnyPressed(codes: readonly string[]): boolean {
    return codes.some((code) => this.keysPressed.has(code));
  }

  wasReleased(code: string): boolean {
    return this.keysReleased.has(code);
  }

  private readonly virtualKeysDown = new Set<string>();
  private readonly virtualAxes = new Map<string, number>();

  setVirtualKey(code: string, down: boolean): void {
    if (down) {
      if (!this.virtualKeysDown.has(code)) {
        this.virtualKeysDown.add(code);
        if (!this.keysDown.has(code)) {
          this.keysPressed.add(code);
        }
        this.keysDown.add(code);
      }
    } else if (this.virtualKeysDown.has(code)) {
      this.virtualKeysDown.delete(code);
      if (this.keysDown.has(code)) {
        this.keysDown.delete(code);
        this.keysReleased.add(code);
      }
    }
  }

  setVirtualAxis(name: string, value: number): void {
    if (!Number.isFinite(value)) {
      this.virtualAxes.delete(name);
      return;
    }
    const clamped = Math.max(-1, Math.min(1, value));
    if (Math.abs(clamped) < 1e-4) {
      this.virtualAxes.delete(name);
    } else {
      this.virtualAxes.set(name, clamped);
    }
  }

  getAxis(name: string): number {
    return this.virtualAxes.get(name) ?? 0;
  }

  clearVirtualKeys(): void {
    for (const code of Array.from(this.virtualKeysDown)) {
      this.setVirtualKey(code, false);
    }
    this.virtualAxes.clear();
  }

  endFrame(): void {
    this.keysPressed.clear();
    this.keysReleased.clear();
  }

  reset(): void {
    this.keysDown.clear();
    this.virtualKeysDown.clear();
    this.virtualAxes.clear();
    this.keysPressed.clear();
    this.keysReleased.clear();
  }
}
