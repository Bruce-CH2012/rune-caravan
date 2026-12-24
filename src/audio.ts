/**
 * SoundManager:
 * - Calm, quiet ambient/strategy BGM synthesized cleanly via Web Audio API (soft pads + gentle arpeggios).
 * - External SE playback preloaded from ./sfx/*.mp3 (place.mp3, rotate.mp3, hit.mp3, ko.mp3,
 *   ui.mp3, recovery.mp3, melee.mp3, ranged.mp3, aoe.mp3, victory.mp3, defeat.mp3).
 * - Per-SE cooldown (~100ms) to prevent harsh rapid-fire overlapping.
 * - Silent fallback on missing files or load/decode/playback failure (never throws or stops gameplay).
 * - Separate BGM ON/OFF and SE ON/OFF toggles.
 * - Starts audio only after first user interaction to respect browser autoplay policies.
 */

export type SeKey =
  | 'place'
  | 'rotate'
  | 'hit'
  | 'ko'
  | 'ui'
  | 'recovery'
  | 'melee'
  | 'ranged'
  | 'aoe'
  | 'victory'
  | 'defeat';

const SFX_PATHS: Record<SeKey, string> = {
  place: './sfx/place.mp3',
  rotate: './sfx/rotate.mp3',
  hit: './sfx/hit.mp3',
  ko: './sfx/ko.mp3',
  ui: './sfx/ui.mp3',
  recovery: './sfx/recovery.mp3',
  melee: './sfx/melee.mp3',
  ranged: './sfx/ranged.mp3',
  aoe: './sfx/aoe.mp3',
  victory: './sfx/victory.mp3',
  defeat: './sfx/defeat.mp3',
};

const DEFAULT_SE_COOLDOWN_MS = 100;

class SoundManager {
  private ctx: AudioContext | null = null;
  private bgmEnabled = true;
  private seEnabled = true;
  private unlocked = false;

  // Ambient Web Audio BGM state
  private bgmMasterGain: GainNode | null = null;
  private bgmFilter: BiquadFilterNode | null = null;
  private bgmTimer: number | null = null;
  private bgmStep = 0;

  // External SE bus & preload caches
  private seMasterGain: GainNode | null = null;
  private seRawBuffers = new Map<SeKey, ArrayBuffer>();
  private seDecodedBuffers = new Map<SeKey, AudioBuffer>();
  private seLoadingKeys = new Set<SeKey>();
  private seDecodingKeys = new Set<SeKey>();
  private seFailedKeys = new Set<SeKey>();
  private sePreloadStarted = false;

  // Per-SE cooldown tracking (ms via performance.now())
  private lastPlayTimeMsByKey = new Map<string, number>();

  // Volume balance: BGM stays warm & audible while SE sits cleanly balanced
  private readonly bgmTargetGain = 0.12;
  private readonly seTargetGain = 0.42;

  // Calm D-Dorian / A-minor ambient chord progression (Hz)
  private readonly chords: { root: number; pad: number[]; arp: number[] }[] = [
    // Dm9
    {
      root: 73.42, // D2
      pad: [146.83, 220.0, 261.63, 329.63], // D3, A3, C4, E4
      arp: [293.66, 349.23, 440.0, 523.25, 659.25], // D4, F4, A4, C5, E5
    },
    // Bbmaj7
    {
      root: 58.27, // Bb1
      pad: [116.54, 174.61, 220.0, 293.66], // Bb2, F3, A3, D4
      arp: [233.08, 293.66, 349.23, 440.0, 587.33], // Bb3, D4, F4, A4, D5
    },
    // C6/9
    {
      root: 65.41, // C2
      pad: [130.81, 196.0, 220.0, 293.66], // C3, G3, A3, D4
      arp: [261.63, 329.63, 392.0, 440.0, 587.33], // C4, E4, G4, A4, D5
    },
    // Am7
    {
      root: 55.0, // A1
      pad: [110.0, 164.81, 196.0, 261.63], // A2, E3, G3, C4
      arp: [220.0, 261.63, 329.63, 392.0, 523.25], // A3, C4, E4, G4, C5
    },
  ];

  constructor() {
    // Begin preloading external ./sfx/ audio files silently in the background
    if (typeof window !== 'undefined' && typeof fetch === 'function') {
      this.preloadAllSfx();
    }
  }

  public preloadAllSfx(): void {
    if (this.sePreloadStarted) return;
    this.sePreloadStarted = true;
    (Object.keys(SFX_PATHS) as SeKey[]).forEach((key) => {
      void this.preloadSingleSfx(key);
    });
  }

  private async preloadSingleSfx(key: SeKey): Promise<void> {
    if (
      this.seDecodedBuffers.has(key) ||
      this.seRawBuffers.has(key) ||
      this.seFailedKeys.has(key) ||
      this.seLoadingKeys.has(key)
    ) {
      return;
    }

    this.seLoadingKeys.add(key);
    try {
      const res = await fetch(SFX_PATHS[key], { cache: 'force-cache' });
      if (!res.ok) {
        this.seFailedKeys.add(key);
        return;
      }
      const arrayBuffer = await res.arrayBuffer();
      if (!arrayBuffer || arrayBuffer.byteLength === 0) {
        this.seFailedKeys.add(key);
        return;
      }
      this.seRawBuffers.set(key, arrayBuffer);
      if (this.ctx) {
        void this.decodeSfxBuffer(key);
      }
    } catch {
      // Missing file or network error -> silent fallback
      this.seFailedKeys.add(key);
    } finally {
      this.seLoadingKeys.delete(key);
    }
  }

  private async decodeSfxBuffer(key: SeKey): Promise<AudioBuffer | null> {
    if (this.seDecodedBuffers.has(key)) {
      return this.seDecodedBuffers.get(key) ?? null;
    }
    if (!this.ctx || this.seFailedKeys.has(key) || this.seDecodingKeys.has(key)) {
      return null;
    }
    const raw = this.seRawBuffers.get(key);
    if (!raw) return null;

    this.seDecodingKeys.add(key);
    try {
      // Clone the ArrayBuffer because decodeAudioData detaches its input
      const decoded = await this.ctx.decodeAudioData(raw.slice(0));
      this.seDecodedBuffers.set(key, decoded);
      this.seRawBuffers.delete(key);
      return decoded;
    } catch {
      this.seFailedKeys.add(key);
      this.seRawBuffers.delete(key);
      return null;
    } finally {
      this.seDecodingKeys.delete(key);
    }
  }

  private decodeAllPreloaded(): void {
    if (!this.ctx) return;
    for (const key of Array.from(this.seRawBuffers.keys())) {
      void this.decodeSfxBuffer(key);
    }
  }

  public unlock(): void {
    this.preloadAllSfx();
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        try {
          this.ctx = new AudioCtx();
        } catch {
          this.ctx = null;
        }
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (this.ctx) {
      this.ensureSeGain();
      this.decodeAllPreloaded();
    }
    if (!this.unlocked) {
      this.unlocked = true;
      if (this.bgmEnabled) {
        this.startBgmLoop();
      }
    } else if (this.bgmEnabled && this.bgmTimer === null) {
      this.startBgmLoop();
    }
  }

  public isBgmEnabled(): boolean {
    return this.bgmEnabled;
  }

  public isSeEnabled(): boolean {
    return this.seEnabled;
  }

  public toggleBgm(): boolean {
    this.bgmEnabled = !this.bgmEnabled;
    if (this.bgmEnabled) {
      if (this.unlocked) {
        this.startBgmLoop();
      }
    } else {
      this.stopBgmLoop();
    }
    return this.bgmEnabled;
  }

  public toggleSe(): boolean {
    this.seEnabled = !this.seEnabled;
    return this.seEnabled;
  }

  private ensureBgmBus(): { ctx: AudioContext; gain: GainNode; filter: BiquadFilterNode } | null {
    if (!this.ctx) return null;
    if (!this.bgmMasterGain || !this.bgmFilter) {
      this.bgmFilter = this.ctx.createBiquadFilter();
      this.bgmFilter.type = 'lowpass';
      this.bgmFilter.frequency.value = 920;
      this.bgmFilter.Q.value = 0.65;

      this.bgmMasterGain = this.ctx.createGain();
      this.bgmMasterGain.gain.value = 0.0001;

      this.bgmFilter.connect(this.bgmMasterGain);
      this.bgmMasterGain.connect(this.ctx.destination);
    }
    return { ctx: this.ctx, gain: this.bgmMasterGain, filter: this.bgmFilter };
  }

  private ensureSeGain(): GainNode | null {
    if (!this.ctx) return null;
    if (!this.seMasterGain) {
      this.seMasterGain = this.ctx.createGain();
      this.seMasterGain.gain.value = this.seTargetGain;
      this.seMasterGain.connect(this.ctx.destination);
    }
    return this.seMasterGain;
  }

  private startBgmLoop(): void {
    const bus = this.ensureBgmBus();
    if (!bus) return;
    if (bus.ctx.state === 'suspended') {
      bus.ctx.resume().catch(() => {});
    }

    const now = bus.ctx.currentTime;
    bus.gain.gain.cancelScheduledValues(now);
    bus.gain.gain.setValueAtTime(Math.max(0.0001, bus.gain.gain.value), now);
    bus.gain.gain.linearRampToValueAtTime(this.bgmTargetGain, now + 0.8);

    if (this.bgmTimer !== null) return;

    // Play an immediate gentle chord & step every 1.2s (4 steps = 4.8s per chord)
    this.scheduleBgmBeat();
    this.bgmTimer = window.setInterval(() => {
      if (!this.bgmEnabled || !this.ctx || this.ctx.state !== 'running') return;
      this.scheduleBgmBeat();
    }, 1200);
  }

  private stopBgmLoop(): void {
    if (this.bgmTimer !== null) {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
    if (this.ctx && this.bgmMasterGain) {
      const now = this.ctx.currentTime;
      this.bgmMasterGain.gain.cancelScheduledValues(now);
      this.bgmMasterGain.gain.setValueAtTime(Math.max(0.0001, this.bgmMasterGain.gain.value), now);
      this.bgmMasterGain.gain.linearRampToValueAtTime(0.0001, now + 0.35);
    }
  }

  private scheduleBgmBeat(): void {
    const bus = this.ensureBgmBus();
    if (!bus) return;
    const { ctx, filter } = bus;
    const now = ctx.currentTime;

    const chordIdx = Math.floor(this.bgmStep / 4) % this.chords.length;
    const beatInBar = this.bgmStep % 4;
    const chord = this.chords[chordIdx];

    // On beat 0 of each 4-beat bar, bloom a warm slow pad + deep soft bass root
    if (beatInBar === 0) {
      const bassOsc = ctx.createOscillator();
      const bassGain = ctx.createGain();
      bassOsc.type = 'sine';
      bassOsc.frequency.setValueAtTime(chord.root, now);
      bassGain.gain.setValueAtTime(0.0001, now);
      bassGain.gain.linearRampToValueAtTime(0.28, now + 1.2);
      bassGain.gain.linearRampToValueAtTime(0.2, now + 3.6);
      bassGain.gain.exponentialRampToValueAtTime(0.0001, now + 5.2);
      bassOsc.connect(bassGain);
      bassGain.connect(filter);
      bassOsc.start(now);
      bassOsc.stop(now + 5.3);

      chord.pad.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const padGain = ctx.createGain();
        osc.type = i % 2 === 0 ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(freq, now);
        osc.detune.setValueAtTime(i % 2 === 0 ? -4 : 4, now);

        padGain.gain.setValueAtTime(0.0001, now);
        padGain.gain.linearRampToValueAtTime(0.11, now + 1.5);
        padGain.gain.linearRampToValueAtTime(0.08, now + 3.8);
        padGain.gain.exponentialRampToValueAtTime(0.0001, now + 5.4);

        osc.connect(padGain);
        padGain.connect(filter);
        osc.start(now);
        osc.stop(now + 5.5);
      });
    }

    // Sparse, meditative harp-like arpeggio note on beats 0, 1, 2 (leaving beat 3 airy)
    if (beatInBar !== 3) {
      const arpPattern = [0, 2, 4, 1, 3, 2, 4, 0];
      const noteFreq = chord.arp[arpPattern[(this.bgmStep + chordIdx) % arpPattern.length] % chord.arp.length];
      const pluckOsc = ctx.createOscillator();
      const pluckGain = ctx.createGain();
      pluckOsc.type = 'sine';
      pluckOsc.frequency.setValueAtTime(noteFreq, now + 0.04);

      pluckGain.gain.setValueAtTime(0.0001, now + 0.04);
      pluckGain.gain.linearRampToValueAtTime(0.14, now + 0.09);
      pluckGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.85);

      pluckOsc.connect(pluckGain);
      pluckGain.connect(filter);
      pluckOsc.start(now + 0.04);
      pluckOsc.stop(now + 1.9);
    }

    this.bgmStep = (this.bgmStep + 1) % 64;
  }

  /**
   * Plays a preloaded external SE from ./sfx/<key>.mp3 with per-SE cooldown (~100ms).
   * Silently falls back to no-op if the file is missing or fails to load/decode/play.
   */
  public playSe(
    key: SeKey,
    opts?: { volume?: number; rate?: number; cooldownMs?: number }
  ): void {
    if (!this.seEnabled || this.seFailedKeys.has(key)) return;

    const cooldownMs = opts?.cooldownMs ?? DEFAULT_SE_COOLDOWN_MS;
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const lastMs = this.lastPlayTimeMsByKey.get(key) ?? -Infinity;
    if (nowMs - lastMs < cooldownMs) {
      return;
    }
    this.lastPlayTimeMsByKey.set(key, nowMs);

    const volume = Math.max(0, Math.min(1.5, opts?.volume ?? 1.0));
    const rate = Math.max(0.5, Math.min(2.0, opts?.rate ?? 1.0));

    // Prefer decoded Web Audio buffer for crisp, zero-latency polyphonic playback
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      const decoded = this.seDecodedBuffers.get(key);
      if (decoded) {
        this.playDecodedBuffer(decoded, volume, rate);
        return;
      }
      if (this.seRawBuffers.has(key)) {
        void this.decodeSfxBuffer(key).then((buf) => {
          if (buf && this.seEnabled) {
            this.playDecodedBuffer(buf, volume, rate);
          }
        });
        return;
      }
      // If not yet preloaded, trigger silent background preload (no blocking)
      if (!this.seLoadingKeys.has(key)) {
        void this.preloadSingleSfx(key);
      }
      return;
    }

    // Fallback: HTMLAudioElement if Web Audio API is unavailable
    try {
      const audio = new Audio(SFX_PATHS[key]);
      audio.volume = Math.max(0, Math.min(1, this.seTargetGain * volume));
      audio.playbackRate = rate;
      audio.play().catch(() => {});
    } catch {
      // Silent fallback
    }
  }

  private playDecodedBuffer(buffer: AudioBuffer, volume: number, rate: number): void {
    const ctx = this.ctx;
    const masterGain = this.ensureSeGain();
    if (!ctx || !masterGain) return;
    try {
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.playbackRate.value = rate;

      const gain = ctx.createGain();
      gain.gain.value = volume;

      src.connect(gain);
      gain.connect(masterGain);
      src.start(0);
    } catch {
      // Silent fallback
    }
  }

  public playSelect(): void {
    this.playSe('ui', { volume: 0.85, cooldownMs: DEFAULT_SE_COOLDOWN_MS });
  }

  public playUndo(): void {
    this.playSe('ui', { volume: 0.75, rate: 0.88, cooldownMs: DEFAULT_SE_COOLDOWN_MS });
  }

  public playDeploy(): void {
    this.playSe('place', { volume: 1.0, cooldownMs: DEFAULT_SE_COOLDOWN_MS });
  }

  public playRotate(returning = false): void {
    this.playSe('rotate', {
      volume: returning ? 0.72 : 0.95,
      rate: returning ? 0.92 : 1.0,
      cooldownMs: DEFAULT_SE_COOLDOWN_MS,
    });
  }

  public playMelee(): void {
    this.playSe('melee', { volume: 0.92, cooldownMs: DEFAULT_SE_COOLDOWN_MS });
  }

  public playRanged(): void {
    this.playSe('ranged', { volume: 0.9, cooldownMs: DEFAULT_SE_COOLDOWN_MS });
  }

  public playAoe(): void {
    this.playSe('aoe', { volume: 0.95, cooldownMs: DEFAULT_SE_COOLDOWN_MS });
  }

  public playHit(heavy = false): void {
    this.playSe('hit', {
      volume: heavy ? 1.05 : 0.85,
      rate: heavy ? 0.9 : 1.0,
      cooldownMs: DEFAULT_SE_COOLDOWN_MS,
    });
  }

  public playDismiss(): void {
    this.playSe('ko', { volume: 0.95, cooldownMs: DEFAULT_SE_COOLDOWN_MS });
  }

  public playHeal(): void {
    this.playSe('recovery', { volume: 0.9, cooldownMs: DEFAULT_SE_COOLDOWN_MS });
  }

  public playVictory(): void {
    this.playSe('victory', { volume: 1.0, cooldownMs: 150 });
  }

  public playDefeat(): void {
    this.playSe('defeat', { volume: 1.0, cooldownMs: 150 });
  }
}

export const sound = new SoundManager();
