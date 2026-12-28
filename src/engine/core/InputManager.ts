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

function isModifierCode(code: string): boolean {
  return (
    code === 'MetaLeft' ||
    code === 'MetaRight' ||
    code === 'OSLeft' ||
    code === 'OSRight' ||
    code === 'ControlLeft' ||
    code === 'ControlRight' ||
    code === 'AltLeft' ||
    code === 'AltRight' ||
    code === 'ShiftLeft' ||
    code === 'ShiftRight'
  );
}

function isMetaCode(code: string): boolean {
  return (
    code === 'MetaLeft' ||
    code === 'MetaRight' ||
    code === 'OSLeft' ||
    code === 'OSRight'
  );
}

export class InputManager {
  private readonly physicalKeysDown = new Set<string>();
  private readonly virtualKeysDown = new Set<string>();
  private readonly virtualAxes = new Map<string, number>();
  private readonly keysPressed = new Set<string>();
  private readonly keysReleased = new Set<string>();
  private target: Window | null = null;
  private doc: Document | null = null;
  private hadFocusOnPhysicalInput = false;

  private isCodeDown(code: string): boolean {
    return this.physicalKeysDown.has(code) || this.virtualKeysDown.has(code);
  }

  private getDocument(): Document | null {
    if (this.doc) return this.doc;
    return typeof document !== 'undefined' ? document : null;
  }

  private recordFocusOnInput(): void {
    const doc = this.getDocument();
    if (doc && typeof doc.hasFocus === 'function' && doc.hasFocus()) {
      this.hadFocusOnPhysicalInput = true;
    }
  }

  private pressPhysicalCode(code: string): void {
    this.recordFocusOnInput();
    if (!this.isCodeDown(code)) {
      this.keysPressed.add(code);
    }
    this.physicalKeysDown.add(code);
  }

  private releasePhysicalCode(code: string): void {
    if (this.physicalKeysDown.delete(code)) {
      if (!this.virtualKeysDown.has(code)) {
        this.keysReleased.add(code);
      }
    }
    if (this.physicalKeysDown.size === 0) {
      this.hadFocusOnPhysicalInput = false;
    }
  }

  /**
   * 物理キーボード・マウスの押下状態をすべて解放する。
   * PointerLock 遷移・コンテキストメニュー・IME 変換・フォーカス喪失などで
   * keyup/mouseup がブラウザに握りつぶされてもキーが押しっぱなしにならないようにする。
   */
  clearPhysicalInputs(): void {
    if (this.physicalKeysDown.size === 0) {
      this.hadFocusOnPhysicalInput = false;
      return;
    }
    for (const code of Array.from(this.physicalKeysDown)) {
      this.physicalKeysDown.delete(code);
      if (!this.virtualKeysDown.has(code)) {
        this.keysReleased.add(code);
      }
    }
    this.hadFocusOnPhysicalInput = false;
  }

  private reconcileFocusState(): void {
    if (!this.hadFocusOnPhysicalInput || this.physicalKeysDown.size === 0) {
      return;
    }
    const doc = this.getDocument();
    if (!doc || typeof doc.hasFocus !== 'function') {
      return;
    }
    if (!doc.hasFocus() && doc.pointerLockElement == null) {
      this.clearPhysicalInputs();
    }
  }

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    const doc = this.getDocument();
    // input / textarea / select にフォーカスがある場合は処理をスキップ
    if (
      isEditableTarget(event.target) ||
      isEditableTarget(doc?.activeElement ?? null)
    ) {
      return;
    }

    const code = event.code;
    if (!code) return;

    // IME 変換中のキーはブラウザ側で keyup が握りつぶされやすいため登録しない
    if (event.isComposing) {
      return;
    }

    // Cmd / Ctrl / Alt 併用のショートカット（Cmd+Tab / Cmd+W / Ctrl+D 等）で
    // 移動キーが押しっぱなしになるのを防ぐ（Shift は飛行下降やドリフト用に許可）
    if ((event.metaKey || event.ctrlKey || event.altKey) && !isModifierCode(code)) {
      return;
    }

    // Space や矢印キーでフォーカス中のボタン（■ STOP 等）が誤押下されるのを防止
    if (
      code === 'Space' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight'
    ) {
      if (
        doc &&
        typeof HTMLButtonElement !== 'undefined' &&
        doc.activeElement instanceof HTMLButtonElement
      ) {
        doc.activeElement.blur();
      }
      event.preventDefault();
    }

    this.pressPhysicalCode(code);
  };

  private readonly handleKeyUp = (event: KeyboardEvent): void => {
    const code = event.code;
    if (!code) return;

    this.releasePhysicalCode(code);

    // macOS では Meta(Cmd) 押下中に押した通常キーの keyup が発火しないため、
    // Meta を離したタイミングで非修飾キーの残留を確実に解除する
    if (isMetaCode(code)) {
      for (const held of Array.from(this.physicalKeysDown)) {
        if (!isModifierCode(held)) {
          this.releasePhysicalCode(held);
        }
      }
    }

    if (!event.shiftKey) {
      this.releasePhysicalCode('ShiftLeft');
      this.releasePhysicalCode('ShiftRight');
    }
  };

  private readonly handleMouseDown = (event: MouseEvent): void => {
    const code = mouseButtonToCode(event.button);
    if (!code) return;
    const doc = this.getDocument();
    const activeEl = doc ? doc.activeElement : null;
    if (isEditableTarget(event.target) || isEditableTarget(activeEl)) {
      return;
    }
    const isPointerLocked = doc != null && doc.pointerLockElement != null;
    const isCanvasTarget =
      typeof HTMLCanvasElement !== 'undefined' && event.target instanceof HTMLCanvasElement;
    if (!isPointerLocked && !isCanvasTarget) {
      return;
    }
    this.pressPhysicalCode(code);
  };

  private readonly handleMouseUp = (event: MouseEvent): void => {
    const code = mouseButtonToCode(event.button);
    if (!code) return;
    this.releasePhysicalCode(code);
  };

  private readonly handleMouseMove = (event: MouseEvent): void => {
    if (typeof event.buttons !== 'number') return;
    if (this.physicalKeysDown.has('MouseLeft') && (event.buttons & 1) === 0) {
      this.releasePhysicalCode('MouseLeft');
    }
    if (this.physicalKeysDown.has('MouseRight') && (event.buttons & 2) === 0) {
      this.releasePhysicalCode('MouseRight');
    }
    if (this.physicalKeysDown.has('MouseMiddle') && (event.buttons & 4) === 0) {
      this.releasePhysicalCode('MouseMiddle');
    }
  };

  private readonly handleBlur = (): void => {
    this.reset();
  };

  private readonly handleClearPhysical = (): void => {
    this.clearPhysicalInputs();
  };

  private readonly handleContextMenu = (event: MouseEvent): void => {
    if (event.defaultPrevented) return;
    this.clearPhysicalInputs();
  };

  private readonly handleVisibilityChange = (): void => {
    const doc = this.getDocument();
    if (doc?.hidden) {
      this.reset();
    }
  };

  attach(target: Window = window): void {
    if (this.target) {
      this.detach();
    }
    this.target = target;
    this.doc = target.document ?? (typeof document !== 'undefined' ? document : null);

    target.addEventListener('keydown', this.handleKeyDown);
    // keyup / mouseup / mousemove は capture フェーズで監視し、
    // UI 要素の stopPropagation() で離上イベントが失われるのを防ぐ
    target.addEventListener('keyup', this.handleKeyUp, true);
    target.addEventListener('mousedown', this.handleMouseDown);
    target.addEventListener('mouseup', this.handleMouseUp, true);
    target.addEventListener('mousemove', this.handleMouseMove, true);
    target.addEventListener('blur', this.handleBlur);
    target.addEventListener('pagehide', this.handleBlur);
    target.addEventListener('contextmenu', this.handleContextMenu);
    target.addEventListener('compositionstart', this.handleClearPhysical, true);
    target.addEventListener('compositionend', this.handleClearPhysical, true);

    if (this.doc && typeof this.doc.addEventListener === 'function') {
      this.doc.addEventListener('pointerlockchange', this.handleClearPhysical);
      this.doc.addEventListener('pointerlockerror', this.handleClearPhysical);
      this.doc.addEventListener('visibilitychange', this.handleVisibilityChange);
    }
  }

  detach(): void {
    if (!this.target) {
      return;
    }
    this.target.removeEventListener('keydown', this.handleKeyDown);
    this.target.removeEventListener('keyup', this.handleKeyUp, true);
    this.target.removeEventListener('mousedown', this.handleMouseDown);
    this.target.removeEventListener('mouseup', this.handleMouseUp, true);
    this.target.removeEventListener('mousemove', this.handleMouseMove, true);
    this.target.removeEventListener('blur', this.handleBlur);
    this.target.removeEventListener('pagehide', this.handleBlur);
    this.target.removeEventListener('contextmenu', this.handleContextMenu);
    this.target.removeEventListener('compositionstart', this.handleClearPhysical, true);
    this.target.removeEventListener('compositionend', this.handleClearPhysical, true);

    if (this.doc && typeof this.doc.removeEventListener === 'function') {
      this.doc.removeEventListener('pointerlockchange', this.handleClearPhysical);
      this.doc.removeEventListener('pointerlockerror', this.handleClearPhysical);
      this.doc.removeEventListener('visibilitychange', this.handleVisibilityChange);
    }

    this.target = null;
    this.doc = null;
    this.reset();
  }

  isDown(code: string): boolean {
    this.reconcileFocusState();
    return this.isCodeDown(code);
  }

  isAnyDown(codes: readonly string[]): boolean {
    this.reconcileFocusState();
    return codes.some((code) => this.isCodeDown(code));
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

  setVirtualKey(code: string, down: boolean): void {
    if (down) {
      if (!this.virtualKeysDown.has(code)) {
        if (!this.isCodeDown(code)) {
          this.keysPressed.add(code);
        }
        this.virtualKeysDown.add(code);
      }
    } else if (this.virtualKeysDown.delete(code)) {
      if (!this.physicalKeysDown.has(code)) {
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
    this.reconcileFocusState();
    this.keysPressed.clear();
    this.keysReleased.clear();
  }

  getSnapshot(): {
    downKeys: string[];
    pressedKeys: string[];
    releasedKeys: string[];
    axes: Record<string, number>;
  } {
    const down = new Set<string>(this.physicalKeysDown);
    for (const k of this.virtualKeysDown) down.add(k);
    const axes: Record<string, number> = {};
    for (const [k, v] of this.virtualAxes.entries()) {
      axes[k] = v;
    }
    return {
      downKeys: Array.from(down),
      pressedKeys: Array.from(this.keysPressed),
      releasedKeys: Array.from(this.keysReleased),
      axes,
    };
  }

  reset(): void {
    this.physicalKeysDown.clear();
    this.virtualKeysDown.clear();
    this.virtualAxes.clear();
    this.keysPressed.clear();
    this.keysReleased.clear();
    this.hadFocusOnPhysicalInput = false;
  }
}
