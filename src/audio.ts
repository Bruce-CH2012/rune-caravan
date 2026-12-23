/**
 * SoundManager:
 * - Calm, quiet ambient/strategy BGM synthesized cleanly via Web Audio API (soft pads + gentle arpeggios).
 * - Separate BGM ON/OFF and SE ON/OFF toggles.
 * - Starts audio only after first user interaction to respect browser autoplay policies.
 */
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

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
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

  private startBgmLoop(): void {
    const bus = this.ensureBgmBus();
    if (!bus) return;
    if (bus.ctx.state === 'suspended') {
      bus.ctx.resume().catch(() => {});
    }

    const now = bus.ctx.currentTime;
    bus.gain.gain.cancelScheduledValues(now);
    bus.gain.gain.setValueAtTime(Math.max(0.0001, bus.gain.gain.value), now);
    bus.gain.gain.linearRampToValueAtTime(0.11, now + 0.8);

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
      // Soft bass root drone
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

      // Warm chord pad voices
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

  private getSeCtx(): AudioContext | null {
    if (!this.seEnabled) return null;
    if (!this.ctx) return null;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public playSelect(): void {
    const ctx = this.getSeCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(780, now + 0.07);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public playUndo(): void {
    const ctx = this.getSeCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [660, 495];
    notes.forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + i * 0.05);
      gain.gain.setValueAtTime(0.11, now + i * 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.05 + 0.12);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.05);
      osc.stop(now + i * 0.05 + 0.14);
    });
  }

  public playHeal(): void {
    const ctx = this.getSeCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + i * 0.055);
      gain.gain.setValueAtTime(0.09, now + i * 0.055);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.055);
      osc.stop(now + i * 0.055 + 0.27);
    });
  }

  public playRotate(returning = false): void {
    const ctx = this.getSeCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    filter.type = 'bandpass';
    filter.Q.value = 3.2;
    if (returning) {
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(175, now + 0.32);
      filter.frequency.setValueAtTime(620, now);
      filter.frequency.exponentialRampToValueAtTime(240, now + 0.32);
    } else {
      osc.frequency.setValueAtTime(160, now);
      osc.frequency.exponentialRampToValueAtTime(390, now + 0.36);
      filter.frequency.setValueAtTime(280, now);
      filter.frequency.exponentialRampToValueAtTime(840, now + 0.36);
    }
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.16, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.4);
  }

  private sfxCache = new Map<string, string>([
    ['deploy', 'assets/audio/sfx_deploy.wav'],
    ['melee', 'assets/audio/sfx_melee.wav'],
    ['ranged', 'assets/audio/sfx_ranged.wav'],
    ['aoe', 'assets/audio/sfx_aoe.wav'],
    ['hit', 'assets/audio/sfx_hit.wav'],
    ['victory', 'assets/audio/sfx_victory.wav'],
  ]);

  private playWav(key: string, volume = 0.55): boolean {
    if (!this.seEnabled || !this.unlocked) return false;
    const src = this.sfxCache.get(key);
    if (!src) return false;
    try {
      const el = new Audio(src);
      el.volume = volume;
      el.play().catch(() => {});
      return true;
    } catch {
      return false;
    }
  }

  public playDeploy(): void {
    if (this.playWav('deploy', 0.5)) return;
    const ctx = this.getSeCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const freqs = [261.63, 392.0, 523.25];
    freqs.forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f, now + i * 0.035);
      osc.frequency.exponentialRampToValueAtTime(f * 1.06, now + i * 0.035 + 0.16);
      gain.gain.setValueAtTime(0.11, now + i * 0.035);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.035 + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.035);
      osc.stop(now + i * 0.035 + 0.24);
    });
  }

  public playMelee(): void {
    if (this.playWav('melee', 0.55)) return;
    const ctx = this.getSeCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const oGain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(55, now + 0.12);
    oGain.gain.setValueAtTime(0.16, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(oGain);
    oGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  public playRanged(): void {
    if (this.playWav('ranged', 0.5)) return;
    const ctx = this.getSeCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1180, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.18);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.21);
  }

  public playAoe(): void {
    if (this.playWav('aoe', 0.55)) return;
    const ctx = this.getSeCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc1 = ctx.createOscillator();
    const gain = ctx.createGain();
    osc1.type = 'sawtooth';
    osc1.frequency.setValueAtTime(160, now);
    osc1.frequency.exponentialRampToValueAtTime(48, now + 0.34);
    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    osc1.connect(gain);
    gain.connect(ctx.destination);
    osc1.start(now);
    osc1.stop(now + 0.37);
  }

  public playHit(heavy = false): void {
    if (this.playWav('hit', heavy ? 0.65 : 0.45)) return;
    const ctx = this.getSeCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(heavy ? 120 : 170, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + (heavy ? 0.18 : 0.11));
    gain.gain.setValueAtTime(heavy ? 0.2 : 0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.2 : 0.12));
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + (heavy ? 0.21 : 0.13));
  }

  public playVictory(): void {
    if (this.playWav('victory', 0.6)) return;
    const ctx = this.getSeCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [392.0, 493.88, 587.33, 783.99];
    notes.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + idx * 0.11);
      gain.gain.setValueAtTime(0.15, now + idx * 0.11);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.11 + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.11);
      osc.stop(now + idx * 0.11 + 0.48);
    });
  }

  public playDefeat(): void {
    const ctx = this.getSeCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [349.23, 311.13, 277.18, 220.0];
    notes.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, now + idx * 0.15);
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(750, now + idx * 0.15);
      gain.gain.setValueAtTime(0.12, now + idx * 0.15);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.15 + 0.42);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.15);
      osc.stop(now + idx * 0.15 + 0.44);
    });
  }
}

export const sound = new SoundManager();
