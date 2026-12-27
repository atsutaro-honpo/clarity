export type BgmPreset =
  | 'none'
  | 'adventure'
  | 'dungeon'
  | 'chill'
  | 'craft'
  | 'royale'
  | 'kart'
  | 'highlands'
  | 'hyrule_field';
export type SfxSlot = 'jump' | 'coin' | 'hit' | 'clear' | 'gameover';

export const BGM_PRESET_OPTIONS: ReadonlyArray<{ id: BgmPreset; label: string }> = [
  { id: 'none', label: 'None (無音)' },
  { id: 'adventure', label: 'Adventure (8-bit 冒険)' },
  { id: 'dungeon', label: 'Dungeon (ダンジョン)' },
  { id: 'chill', label: 'Chill (チル・環境音)' },
  { id: 'craft', label: 'BlockaCraft (のどかなボクセル冒険)' },
  { id: 'royale', label: 'Blocka Royale (緊迫シンセ・バトル)' },
  { id: 'kart', label: 'Blocka Kart GP (爽快リゾートレース)' },
  { id: 'highlands', label: 'Highlands (壮大オープンワールド)' },
  { id: 'hyrule_field', label: 'Hyrule Field (ゼルダ風ハイラル冒険オーケストラ)' },
];

export const BGM_PRESET_IDS: readonly BgmPreset[] = BGM_PRESET_OPTIONS.map((o) => o.id);

export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

interface BgmPattern {
  tempoMs: number;
  wave: OscillatorType;
  melody: number[];
  bass: number[];
  bassWave?: OscillatorType;
  harmony?: number[];
  harmonyWave?: OscillatorType;
  kick?: number[];
  hat?: number[];
  /** オーケストラ風のブラス重ね・ハープ倍音・ティンパニ響きを有効化 */
  orchestral?: boolean;
}

const BGM_PATTERNS: Record<Exclude<BgmPreset, 'none'>, BgmPattern> = {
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
  // BlockaCraft: のどかな C major → Am → F → G のボクセル探索BGM
  craft: {
    tempoMs: 240,
    wave: 'sine',
    bassWave: 'triangle',
    harmonyWave: 'triangle',
    melody: [
      523.25, 0, 659.25, 587.33, 523.25, 0, 392.0, 0,
      440.0, 0, 523.25, 659.25, 587.33, 0, 493.88, 0,
      523.25, 0, 698.46, 659.25, 587.33, 0, 523.25, 0,
      493.88, 523.25, 587.33, 0, 392.0, 0, 0, 0,
    ],
    harmony: [
      329.63, 0, 0, 392.0, 0, 0, 329.63, 0,
      261.63, 0, 0, 329.63, 0, 0, 293.66, 0,
      349.23, 0, 0, 440.0, 0, 0, 349.23, 0,
      293.66, 0, 392.0, 0, 246.94, 0, 0, 0,
    ],
    bass: [
      130.81, 0, 0, 0, 196.0, 0, 0, 0,
      110.0, 0, 0, 0, 164.81, 0, 0, 0,
      174.61, 0, 0, 0, 130.81, 0, 0, 0,
      196.0, 0, 0, 0, 146.83, 0, 196.0, 0,
    ],
  },
  // Blocka Royale: 緊迫感のある D minor シンセウェーブ・バトルBGM
  royale: {
    tempoMs: 140,
    wave: 'square',
    bassWave: 'sawtooth',
    harmonyWave: 'triangle',
    melody: [
      587.33, 0, 587.33, 698.46, 659.25, 0, 523.25, 0,
      440.0, 0, 523.25, 587.33, 659.25, 0, 587.33, 0,
      698.46, 0, 783.99, 698.46, 659.25, 0, 587.33, 523.25,
      440.0, 0, 440.0, 523.25, 587.33, 0, 0, 0,
    ],
    harmony: [
      293.66, 349.23, 440.0, 349.23, 293.66, 349.23, 440.0, 349.23,
      261.63, 329.63, 392.0, 329.63, 261.63, 329.63, 392.0, 329.63,
      233.08, 293.66, 349.23, 293.66, 233.08, 293.66, 349.23, 293.66,
      220.0, 261.63, 329.63, 261.63, 220.0, 277.18, 329.63, 0,
    ],
    bass: [
      73.42, 73.42, 146.83, 73.42, 73.42, 73.42, 146.83, 73.42,
      65.41, 65.41, 130.81, 65.41, 65.41, 65.41, 130.81, 65.41,
      58.27, 58.27, 116.54, 58.27, 58.27, 58.27, 116.54, 58.27,
      55.0, 55.0, 110.0, 55.0, 55.0, 65.41, 73.42, 0,
    ],
    kick: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
    hat: [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 1],
  },
  // Blocka Kart GP: 爽快でアップテンポな G major リゾートレースBGM
  kart: {
    tempoMs: 128,
    wave: 'triangle',
    bassWave: 'triangle',
    harmonyWave: 'square',
    melody: [
      783.99, 880.0, 987.77, 0, 783.99, 0, 659.25, 0,
      739.99, 783.99, 880.0, 0, 987.77, 0, 783.99, 0,
      659.25, 783.99, 1046.5, 0, 987.77, 880.0, 783.99, 0,
      739.99, 0, 880.0, 987.77, 1174.66, 0, 987.77, 0,
    ],
    harmony: [
      392.0, 0, 493.88, 0, 392.0, 0, 493.88, 0,
      329.63, 0, 392.0, 0, 493.88, 0, 392.0, 0,
      329.63, 0, 523.25, 0, 392.0, 0, 523.25, 0,
      293.66, 0, 440.0, 0, 587.33, 0, 493.88, 0,
    ],
    bass: [
      196.0, 0, 98.0, 196.0, 196.0, 0, 146.83, 0,
      164.81, 0, 82.41, 164.81, 164.81, 0, 123.47, 0,
      130.81, 0, 261.63, 130.81, 196.0, 0, 130.81, 0,
      146.83, 0, 220.0, 146.83, 196.0, 185.0, 146.83, 0,
    ],
    kick: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0],
    hat: [1, 0, 1, 0, 1, 0, 1, 1, 1, 0, 1, 0, 1, 0, 1, 1],
  },
  // Highlands: 壮大な F major → Dm → Bb → C のオープンワールド冒険BGM
  highlands: {
    tempoMs: 205,
    wave: 'triangle',
    bassWave: 'triangle',
    harmonyWave: 'sine',
    melody: [
      349.23, 0, 523.25, 0, 587.33, 523.25, 440.0, 0,
      440.0, 0, 523.25, 0, 698.46, 0, 659.25, 0,
      587.33, 0, 698.46, 0, 783.99, 698.46, 587.33, 0,
      523.25, 587.33, 659.25, 0, 523.25, 0, 0, 0,
    ],
    harmony: [
      261.63, 0, 349.23, 0, 261.63, 0, 349.23, 0,
      220.0, 0, 293.66, 0, 220.0, 0, 293.66, 0,
      233.08, 0, 349.23, 0, 233.08, 0, 349.23, 0,
      261.63, 0, 392.0, 0, 261.63, 0, 349.23, 0,
    ],
    bass: [
      174.61, 0, 0, 130.81, 174.61, 0, 0, 0,
      146.83, 0, 0, 110.0, 146.83, 0, 0, 0,
      116.54, 0, 0, 174.61, 116.54, 0, 0, 0,
      130.81, 0, 196.0, 0, 130.81, 0, 174.61, 0,
    ],
    kick: [1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0],
  },
  // Hyrule Field: ゼルダ風の英雄的ファンファーレ（Bb -> Ab -> Gb -> F 進行＋ハープ＋勇壮な行進曲）
  hyrule_field: {
    tempoMs: 162,
    wave: 'triangle',
    bassWave: 'triangle',
    harmonyWave: 'sine',
    orchestral: true,
    melody: [
      // Phrase A: Heroic Hyrule Overworld Brass Fanfare (Bb -> Ab -> Gb -> F)
      349.23, 0, 466.16, 0, 0, 349.23, 466.16, 523.25,
      587.33, 0, 0, 523.25, 466.16, 0, 415.3, 0,
      466.16, 0, 349.23, 0, 369.99, 0, 415.3, 0,
      349.23, 0, 0, 0, 0, 349.23, 392.0, 440.0,
      // Phrase B: Soaring Meadow Gallop (Bb -> Eb -> Cm -> F -> Bb)
      466.16, 0, 587.33, 0, 698.46, 0, 0, 587.33,
      622.25, 0, 783.99, 0, 698.46, 0, 622.25, 587.33,
      523.25, 0, 622.25, 0, 587.33, 0, 523.25, 0,
      587.33, 0, 523.25, 0, 466.16, 0, 0, 0,
      // Phrase C: Sacred Forest & Temple Mystery (Gm -> Dm -> Eb -> F)
      392.0, 0, 466.16, 0, 587.33, 0, 523.25, 466.16,
      440.0, 0, 349.23, 0, 587.33, 0, 0, 0,
      622.25, 0, 587.33, 0, 523.25, 0, 466.16, 0,
      523.25, 0, 0, 0, 698.46, 0, 622.25, 587.33,
      // Phrase D: Grand Heroic Climax & Resolve (Gm -> Eb -> Ab -> F7 -> Bb!)
      783.99, 0, 698.46, 0, 587.33, 0, 466.16, 0,
      622.25, 0, 587.33, 0, 523.25, 0, 466.16, 0,
      523.25, 0, 622.25, 0, 698.46, 0, 783.99, 880.0,
      932.33, 0, 0, 698.46, 587.33, 0, 0, 0,
    ],
    harmony: [
      // Sparkling Zelda-style harp & strings arpeggios
      233.08, 293.66, 349.23, 293.66, 233.08, 293.66, 349.23, 0,
      207.65, 261.63, 311.13, 261.63, 207.65, 261.63, 311.13, 0,
      185.0, 233.08, 277.18, 233.08, 207.65, 261.63, 311.13, 0,
      174.61, 220.0, 261.63, 349.23, 261.63, 220.0, 261.63, 0,
      233.08, 293.66, 349.23, 466.16, 349.23, 293.66, 349.23, 0,
      155.56, 196.0, 233.08, 311.13, 233.08, 196.0, 233.08, 0,
      130.81, 155.56, 196.0, 261.63, 174.61, 220.0, 261.63, 0,
      233.08, 293.66, 349.23, 293.66, 233.08, 0, 349.23, 0,
      196.0, 233.08, 293.66, 392.0, 293.66, 233.08, 293.66, 0,
      146.83, 174.61, 220.0, 293.66, 220.0, 174.61, 220.0, 0,
      155.56, 196.0, 233.08, 311.13, 233.08, 196.0, 233.08, 0,
      174.61, 220.0, 261.63, 349.23, 261.63, 220.0, 261.63, 0,
      196.0, 233.08, 293.66, 392.0, 174.61, 220.0, 261.63, 0,
      155.56, 196.0, 233.08, 311.13, 116.54, 146.83, 174.61, 0,
      207.65, 261.63, 311.13, 415.3, 174.61, 220.0, 261.63, 349.23,
      233.08, 293.66, 349.23, 466.16, 233.08, 0, 0, 0,
    ],
    bass: [
      116.54, 0, 116.54, 116.54, 174.61, 0, 116.54, 0,
      103.83, 0, 103.83, 103.83, 155.56, 0, 103.83, 0,
      92.5, 0, 92.5, 0, 103.83, 0, 103.83, 0,
      87.31, 0, 130.81, 0, 174.61, 0, 130.81, 0,
      116.54, 0, 174.61, 0, 116.54, 0, 146.83, 0,
      155.56, 0, 116.54, 0, 155.56, 0, 116.54, 0,
      130.81, 0, 196.0, 0, 174.61, 0, 130.81, 0,
      116.54, 0, 174.61, 0, 116.54, 0, 174.61, 0,
      98.0, 0, 146.83, 0, 98.0, 0, 146.83, 0,
      146.83, 0, 110.0, 0, 146.83, 0, 110.0, 0,
      155.56, 0, 116.54, 0, 155.56, 0, 116.54, 0,
      174.61, 0, 130.81, 0, 174.61, 0, 130.81, 0,
      98.0, 0, 146.83, 0, 87.31, 0, 130.81, 0,
      155.56, 0, 116.54, 0, 116.54, 0, 174.61, 0,
      103.83, 0, 155.56, 0, 174.61, 0, 130.81, 0,
      116.54, 0, 174.61, 0, 116.54, 0, 0, 0,
    ],
    // Equestrian Hyrule Field timpani & march snare cadence!
    kick: [1, 0, 0, 1, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 1, 0],
    hat: [0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 1, 0, 0, 1, 1, 1],
  },
};

export class SoundManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private muted = false;
  private masterVolume = 0.8;
  private bgmVolume = 0.35;
  private sfxVolume = 1.0;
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
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.masterVolume;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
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
    this.masterVolume = Math.max(0, Math.min(1, volume));
    this.syncMasterGain();
  }

  getMasterVolume(): number {
    return this.masterVolume;
  }

  setBgmVolume(volume: number): void {
    this.bgmVolume = Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 0.35));
    this.syncMasterGain();
  }

  getBgmVolume(): number {
    return this.bgmVolume;
  }

  setSfxVolume(volume: number): void {
    this.sfxVolume = Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 1.0));
  }

  getSfxVolume(): number {
    return this.sfxVolume;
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
        if (Math.abs(this.sfxVolume - 1.0) > 0.001) {
          const sfxGain = this.ctx.createGain();
          sfxGain.gain.value = this.sfxVolume;
          src.connect(sfxGain);
          sfxGain.connect(this.masterGain);
        } else {
          src.connect(this.masterGain);
        }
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
        el.volume = Math.max(0, Math.min(1, this.masterVolume * this.sfxVolume));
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
    this.playToneInternal(freqStart, freqEnd, duration, type, volume * this.sfxVolume, delay, pan);
  }

  private playToneInternal(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType = 'square',
    volume = 0.14,
    delay = 0,
    pan = 0
  ): void {
    const audio = this.ensureContext();
    if (!audio) {
      return;
    }
    const { ctx, out } = audio;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(Math.max(0.0002, volume), now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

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
    osc.stop(now + duration + 0.02);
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
    const pattern = BGM_PATTERNS[preset] ?? BGM_PATTERNS.adventure;
    const intervalMs = Math.max(55, Math.round(pattern.tempoMs / this.bgmTempoRate));

    this.bgmTimer = setInterval(() => {
      if (this.muted) return;
      const melFreq = pattern.melody[this.bgmStep % pattern.melody.length] * this.bgmPitchMul;
      const bassFreq = pattern.bass[this.bgmStep % pattern.bass.length] * this.bgmPitchMul;
      const noteDur = (intervalMs / 1000) * (pattern.orchestral ? 1.18 : 0.82);

      if (melFreq > 0) {
        if (pattern.orchestral) {
          // Warm heroic French horn + trumpet brass blend
          this.playToneInternal(melFreq, melFreq * 1.002, noteDur * 1.15, 'triangle', 0.095 * this.bgmVolume);
          this.playToneInternal(melFreq * 0.998, melFreq, noteDur * 0.9, 'sawtooth', 0.026 * this.bgmVolume);
        } else {
          this.playToneInternal(melFreq, melFreq, noteDur, pattern.wave, 0.08 * this.bgmVolume);
        }
      }
      if (bassFreq > 0) {
        this.playToneInternal(
          bassFreq,
          bassFreq,
          noteDur,
          pattern.bassWave ?? 'triangle',
          (pattern.orchestral ? 0.115 : 0.1) * this.bgmVolume
        );
        if (pattern.orchestral) {
          this.playToneInternal(bassFreq * 0.5, bassFreq * 0.5, noteDur * 1.05, 'sine', 0.065 * this.bgmVolume);
        }
      }
      if (pattern.harmony && pattern.harmony.length > 0) {
        const harmFreq = pattern.harmony[this.bgmStep % pattern.harmony.length] * this.bgmPitchMul;
        if (harmFreq > 0) {
          this.playToneInternal(
            harmFreq,
            harmFreq,
            noteDur * (pattern.orchestral ? 1.1 : 0.9),
            pattern.harmonyWave ?? 'sine',
            (pattern.orchestral ? 0.052 : 0.045) * this.bgmVolume
          );
          if (pattern.orchestral) {
            // Harp overtone shimmer
            this.playToneInternal(harmFreq * 2.0, harmFreq * 2.0, noteDur * 0.65, 'sine', 0.018 * this.bgmVolume);
          }
        }
      }
      if (pattern.kick && pattern.kick[this.bgmStep % pattern.kick.length]) {
        if (pattern.orchestral) {
          // Resonant orchestral timpani boom
          this.playToneInternal(98, 48, 0.15, 'sine', 0.13 * this.bgmVolume);
        } else {
          this.playToneInternal(115, 40, 0.085, 'sine', 0.11 * this.bgmVolume);
        }
      }
      if (pattern.hat && pattern.hat[this.bgmStep % pattern.hat.length]) {
        if (pattern.orchestral) {
          // Crisp marching snare tap
          this.playToneInternal(3800, 1400, 0.036, 'triangle', 0.022 * this.bgmVolume);
        } else {
          this.playToneInternal(5200, 2800, 0.024, 'triangle', 0.025 * this.bgmVolume);
        }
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
