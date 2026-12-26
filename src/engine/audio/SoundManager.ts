export type BgmPreset = 'none' | 'adventure' | 'dungeon' | 'chill';
export type SfxSlot = 'jump' | 'coin' | 'hit' | 'clear' | 'gameover';

export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

const BGM_PATTERNS: Record<Exclude<BgmPreset, 'none'>, { tempoMs: number; melody: number[]; bass: number[]; wave: OscillatorType }> = {
  adventure: {
    tempoMs: 180,
    wave: 'triangle',
    melody: [523.25, 659.25, 783.99, 659.25, 880.0, 783.99, 659.25, 587.33],
    bass: [130.81, 0, 196.0, 0, 174.61, 0, 196.0, 0],
  },
  dungeon: {
    tempoMs: 260,
    wave: 'sawtooth',
    melody: [220.0, 0, 261.63, 246.94, 220.0, 0, 196.0, 164.81],
    bass: [110.0, 110.0, 0, 98.0, 82.41, 0, 98.0, 0],
  },
  chill: {
    tempoMs: 320,
    wave: 'sine',
    melody: [392.0, 440.0, 523.25, 659.25, 523.25, 440.0, 392.0, 329.63],
    bass: [130.81, 0, 0, 164.81, 146.83, 0, 0, 196.0],
  },
};

export class SoundManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private muted = false;
  private masterVolume = 0.8;
  private bgmVolume = 0.35;
  private bgmPreset: BgmPreset = 'none';
  private bgmTempoRate = 1.0;
  private bgmPitchMul = 1.0;
  private bgmTimer: ReturnType<typeof setInterval> | null = null;
  private bgmStep = 0;
  // 外部カスタム音声（.mp3 / .wav / .ogg URL・DataURL）
  private customBgmUrl: string | null = null;
  private customBgmAudio: HTMLAudioElement | null = null;
  private customBgmPlaying = false;
  private readonly customSfxUrls = new Map<SfxSlot, string>();
  private readonly customSfxBuffers = new Map<string, AudioBuffer>();
  private readonly loadingSfxUrls = new Set<string>();

  unlock(): void {
    if (typeof window === 'undefined') {
      return;
    }
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      return;
    }
    if (!this.ctx) {
      try {
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : this.masterVolume;
        this.masterGain.connect(this.ctx.destination);
      } catch {
        this.ctx = null;
        this.masterGain = null;
        return;
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.syncMasterGain();
  }

  isMuted(): boolean {
    return this.muted;
  }

  setMasterVolume(volume: number): void {
    if (!Number.isFinite(volume)) return;
    this.masterVolume = Math.max(0, Math.min(1, volume));
    this.syncMasterGain();
  }

  getMasterVolume(): number {
    return this.masterVolume;
  }

  private syncMasterGain(): void {
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setValueAtTime(
        this.muted ? 0 : this.masterVolume,
        this.ctx.currentTime
      );
    }
    if (this.customBgmAudio) {
      this.customBgmAudio.volume = this.muted
        ? 0
        : Math.max(0, Math.min(1, this.masterVolume * this.bgmVolume));
    }
  }

  setCustomBgmUrl(url: string | null): void {
    const normalized = url && url.trim() ? url.trim() : null;
    if (normalized === this.customBgmUrl) return;
    this.stopCustomBgmAudio();
    this.customBgmUrl = normalized;
  }

  getCustomBgmUrl(): string | null {
    return this.customBgmUrl;
  }

  setCustomSfxUrl(slot: SfxSlot, url: string | null): void {
    const normalized = url && url.trim() ? url.trim() : null;
    if (!normalized) {
      this.customSfxUrls.delete(slot);
      return;
    }
    this.customSfxUrls.set(slot, normalized);
    this.preloadCustomSfxBuffer(normalized);
  }

  getCustomSfxUrls(): Partial<Record<SfxSlot, string>> {
    const out: Partial<Record<SfxSlot, string>> = {};
    for (const [k, v] of this.customSfxUrls.entries()) {
      out[k] = v;
    }
    return out;
  }

  clearCustomAudio(): void {
    this.stopCustomBgmAudio();
    this.customBgmUrl = null;
    this.customSfxUrls.clear();
    this.customSfxBuffers.clear();
  }

  private stopCustomBgmAudio(): void {
    if (this.customBgmAudio) {
      try {
        this.customBgmAudio.pause();
        this.customBgmAudio.currentTime = 0;
      } catch {
        // ignore audio errors
      }
      this.customBgmAudio = null;
    }
    this.customBgmPlaying = false;
  }

  private preloadCustomSfxBuffer(url: string): void {
    if (
      this.customSfxBuffers.has(url) ||
      this.loadingSfxUrls.has(url) ||
      typeof fetch === 'undefined' ||
      !this.ctx
    ) {
      return;
    }
    this.loadingSfxUrls.add(url);
    const ctx = this.ctx;
    void fetch(url)
      .then((res) => res.arrayBuffer())
      .then((buf) => ctx.decodeAudioData(buf))
      .then((decoded) => {
        this.customSfxBuffers.set(url, decoded);
      })
      .catch(() => {
        // fallback to Audio element / synth on failure
      })
      .finally(() => {
        this.loadingSfxUrls.delete(url);
      });
  }

  private playCustomSfx(slot: SfxSlot): boolean {
    const url = this.customSfxUrls.get(slot);
    if (!url || this.muted) return false;

    const cached = this.customSfxBuffers.get(url);
    if (cached && this.ctx && this.masterGain && this.ctx.state === 'running') {
      try {
        const src = this.ctx.createBufferSource();
        src.buffer = cached;
        src.connect(this.masterGain);
        src.start(0);
        return true;
      } catch {
        // fall through to Audio element
      }
    }

    if (this.ctx && !this.customSfxBuffers.has(url)) {
      this.preloadCustomSfxBuffer(url);
    }

    if (typeof Audio !== 'undefined') {
      try {
        const el = new Audio(url);
        el.volume = Math.max(0, Math.min(1, this.masterVolume));
        void el.play().catch(() => {});
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }

  private ensureContext(): { ctx: AudioContext; out: AudioNode } | null {
    if (this.muted) {
      return null;
    }
    if (!this.ctx) {
      this.unlock();
    }
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') {
      return null;
    }
    return { ctx: this.ctx, out: this.masterGain };
  }

  public playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType = 'square',
    volume = 0.14,
    delay = 0,
    pan = 0
  ): void {
    if (
      !Number.isFinite(freqStart) ||
      !Number.isFinite(freqEnd) ||
      !Number.isFinite(duration) ||
      duration <= 0 ||
      !Number.isFinite(volume) ||
      !Number.isFinite(delay) ||
      !Number.isFinite(pan)
    ) {
      return;
    }
    const audio = this.ensureContext();
    if (!audio) {
      return;
    }
    const { ctx, out } = audio;
    const safeFreqStart = Math.max(20, freqStart);
    const safeFreqEnd = Math.max(20, freqEnd);
    const safeDur = Math.max(0.015, duration);
    const safeDelay = Math.max(0, delay);
    const safeVol = Math.max(0.0002, Math.min(2, volume));
    const now = ctx.currentTime + safeDelay;
    const attackEnd = now + Math.min(0.01, safeDur * 0.4);
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(safeFreqStart, now);
      if (safeFreqEnd !== safeFreqStart) {
        osc.frequency.exponentialRampToValueAtTime(safeFreqEnd, now + safeDur);
      }

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(safeVol, attackEnd);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + safeDur);

      osc.connect(gain);

      if (typeof ctx.createStereoPanner === 'function' && Math.abs(pan) > 0.01) {
        const panner = ctx.createStereoPanner();
        panner.pan.setValueAtTime(Math.max(-1, Math.min(1, pan)), now);
        gain.connect(panner);
        panner.connect(out);
      } else {
        gain.connect(out);
      }

      osc.start(now);
      osc.stop(now + safeDur + 0.02);
    } catch {
      // ignore WebAudio scheduling errors
    }
  }

  /**
   * 3D 空間オーディオ: 音源とリスナーの距離減衰・左右ステレオパンを計算して再生する。
   */
  playSpatialTone(
    sourcePos: Vec3Like,
    listenerPos: Vec3Like,
    options: {
      frequency?: number;
      duration?: number;
      maxDistance?: number;
      type?: OscillatorType;
      baseVolume?: number;
    } = {}
  ): void {
    const maxDist = Math.max(1, options.maxDistance ?? 16);
    const dx = sourcePos.x - listenerPos.x;
    const dy = sourcePos.y - listenerPos.y;
    const dz = sourcePos.z - listenerPos.z;
    const dist = Math.hypot(dx, dy, dz);
    if (dist > maxDist) return;

    const attenuation = Math.pow(1 - dist / maxDist, 1.8);
    const pan = Math.max(-1, Math.min(1, dx / (maxDist * 0.5)));
    const freq = options.frequency ?? 440;
    const duration = options.duration ?? 0.16;
    const volume = (options.baseVolume ?? 0.16) * attenuation;

    this.playTone(freq, freq * 0.92, duration, options.type ?? 'sine', volume, 0, pan);
  }

  // --- プロシージャル BGM シーケンサー ---

  setBgmTempo(rate: number, pitchMultiplier = 1.0): void {
    const nextRate = Math.max(0.5, Math.min(2.5, Number.isFinite(rate) ? rate : 1.0));
    const nextPitch = Math.max(0.5, Math.min(2.0, Number.isFinite(pitchMultiplier) ? pitchMultiplier : 1.0));
    if (nextRate === this.bgmTempoRate && nextPitch === this.bgmPitchMul) return;
    this.bgmTempoRate = nextRate;
    this.bgmPitchMul = nextPitch;
    if (this.customBgmAudio) {
      this.customBgmAudio.playbackRate = nextRate;
    }
    if (this.bgmPreset !== 'none' && this.bgmTimer !== null) {
      const preset = this.bgmPreset;
      this.scheduleBgmTimer(preset);
    }
  }

  getBgmTempo(): number {
    return this.bgmTempoRate;
  }

  private scheduleBgmTimer(preset: Exclude<BgmPreset, 'none'>): void {
    if (this.bgmTimer !== null) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
    const pattern = BGM_PATTERNS[preset];
    const intervalMs = Math.max(55, Math.round(pattern.tempoMs / this.bgmTempoRate));

    this.bgmTimer = setInterval(() => {
      if (this.muted) return;
      const idx = this.bgmStep % pattern.melody.length;
      const melFreq = pattern.melody[idx] * this.bgmPitchMul;
      const bassFreq = pattern.bass[idx] * this.bgmPitchMul;
      const noteDur = (intervalMs / 1000) * 0.82;

      if (melFreq > 0) {
        this.playTone(melFreq, melFreq, noteDur, pattern.wave, 0.08 * this.bgmVolume);
      }
      if (bassFreq > 0) {
        this.playTone(bassFreq, bassFreq, noteDur, 'triangle', 0.1 * this.bgmVolume);
      }
      this.bgmStep++;
    }, intervalMs);
  }

  startBgm(preset: BgmPreset): void {
    const savedRate = this.bgmTempoRate;
    const savedPitch = this.bgmPitchMul;
    this.stopBgm();
    this.bgmTempoRate = savedRate;
    this.bgmPitchMul = savedPitch;
    this.bgmPreset = preset;

    // カスタム BGM URL が設定されている場合は外部音源をループ再生（preset === 'none' でも再生可）
    if (this.customBgmUrl && typeof Audio !== 'undefined') {
      try {
        const el = new Audio(this.customBgmUrl);
        el.loop = true;
        el.playbackRate = this.bgmTempoRate;
        el.volume = this.muted
          ? 0
          : Math.max(0, Math.min(1, this.masterVolume * this.bgmVolume));
        this.customBgmAudio = el;
        this.customBgmPlaying = true;
        void el.play().catch(() => {});
        return;
      } catch {
        this.customBgmAudio = null;
        this.customBgmPlaying = false;
      }
    }

    if (preset === 'none') return;

    this.bgmStep = 0;
    this.scheduleBgmTimer(preset);
  }

  stopBgm(): void {
    if (this.bgmTimer !== null) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
    this.stopCustomBgmAudio();
    this.bgmPreset = 'none';
    this.bgmTempoRate = 1.0;
    this.bgmPitchMul = 1.0;
  }

  isCustomBgmPlaying(): boolean {
    return this.customBgmPlaying;
  }

  getBgmPreset(): BgmPreset {
    return this.bgmPreset;
  }

  playCoin(): void {
    if (this.playCustomSfx('coin')) return;
    this.playTone(987.77, 987.77, 0.08, 'sine', 0.14, 0);
    this.playTone(1318.51, 1318.51, 0.18, 'sine', 0.14, 0.07);
  }

  playJump(): void {
    if (this.playCustomSfx('jump')) return;
    this.playTone(260, 620, 0.14, 'triangle', 0.16, 0);
  }

  playHit(): void {
    if (this.playCustomSfx('hit')) return;
    this.playTone(180, 55, 0.16, 'sawtooth', 0.18, 0);
  }

  playGameOver(): void {
    if (this.playCustomSfx('gameover')) return;
    this.playTone(392.0, 392.0, 0.16, 'sawtooth', 0.12, 0);
    this.playTone(349.23, 349.23, 0.16, 'sawtooth', 0.12, 0.16);
    this.playTone(311.13, 261.63, 0.35, 'sawtooth', 0.12, 0.32);
  }

  playClear(): void {
    if (this.playCustomSfx('clear')) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      this.playTone(
        freq,
        freq,
        idx === notes.length - 1 ? 0.35 : 0.12,
        'triangle',
        0.15,
        idx * 0.11
      );
    });
  }
}
