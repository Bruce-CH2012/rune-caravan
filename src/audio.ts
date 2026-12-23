/**
 * SoundManager:
 * - Calm, quiet ambient/strategy BGM synthesized cleanly via Web Audio API (soft pads + gentle arpeggios).
 * - Heavy, low-passed fantasy SE synthesized cleanly via Web Audio API (sine / triangle / filtered noise)
 *   routed through a dedicated SE bus tuned calmly beneath the BGM (~50% volume, zero harsh square waves).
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

  // Dedicated heavy fantasy SE bus (low-passed & restrained volume beneath BGM)
  private seMasterGain: GainNode | null = null;
  private seMasterFilter: BiquadFilterNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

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

  private ensureSeBus(): { ctx: AudioContext; input: AudioNode } | null {
    if (!this.seEnabled || !this.ctx) return null;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.seMasterGain || !this.seMasterFilter) {
      this.seMasterFilter = this.ctx.createBiquadFilter();
      this.seMasterFilter.type = 'lowpass';
      this.seMasterFilter.frequency.value = 1450;
      this.seMasterFilter.Q.value = 0.65;

      this.seMasterGain = this.ctx.createGain();
      // Restrained SE master volume (~50% of previous level, calm beneath BGM)
      this.seMasterGain.gain.value = 0.46;

      this.seMasterFilter.connect(this.seMasterGain);
      this.seMasterGain.connect(this.ctx.destination);
    }
    return { ctx: this.ctx, input: this.seMasterFilter };
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const length = Math.floor(ctx.sampleRate * 1.0);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    // Warm pink-tinted noise so stone/wood/magic textures never sound harsh or fizzy
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.18) * 1.4));
    }
    this.noiseBuffer = buffer;
    return buffer;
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

  /**
   * Button confirm: subtle, refined low wooden/stone click.
   */
  public playSelect(): void {
    const bus = this.ensureSeBus();
    if (!bus) return;
    const { ctx, input } = bus;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(235, now);
    osc.frequency.exponentialRampToValueAtTime(145, now + 0.05);
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(750, now);

    gain.gain.setValueAtTime(0.0008, now);
    gain.gain.linearRampToValueAtTime(0.085, now + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.065);

    osc.connect(lp);
    lp.connect(gain);
    gain.connect(input);
    osc.start(now);
    osc.stop(now + 0.075);

    // Soft tactile click transient
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(640, now);
    bp.Q.value = 1.6;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.0008, now);
    nGain.gain.linearRampToValueAtTime(0.032, now + 0.003);
    nGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.028);

    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(input);
    noise.start(now);
    noise.stop(now + 0.035);
  }

  /**
   * Recall to hand / soft undo: gentle low wooden slide-back.
   */
  public playUndo(): void {
    const bus = this.ensureSeBus();
    if (!bus) return;
    const { ctx, input } = bus;
    const now = ctx.currentTime;

    const freqs = [245, 178];
    freqs.forEach((f, i) => {
      const t = now + i * 0.048;
      const osc = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 0.82, t + 0.09);
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(680, t);

      gain.gain.setValueAtTime(0.0008, t);
      gain.gain.linearRampToValueAtTime(0.068, t + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.11);

      osc.connect(lp);
      lp.connect(gain);
      gain.connect(input);
      osc.start(t);
      osc.stop(t + 0.12);
    });
  }

  /**
   * Unit placement / action: calm, weighty stone tablet / wooden piece "thud / clack".
   */
  public playDeploy(): void {
    const bus = this.ensureSeBus();
    if (!bus) return;
    const { ctx, input } = bus;
    const now = ctx.currentTime;

    // 1) Low resonant board thud ("ドン")
    const thudOsc = ctx.createOscillator();
    const thudLp = ctx.createBiquadFilter();
    const thudGain = ctx.createGain();
    thudOsc.type = 'sine';
    thudOsc.frequency.setValueAtTime(122, now);
    thudOsc.frequency.exponentialRampToValueAtTime(52, now + 0.14);
    thudLp.type = 'lowpass';
    thudLp.frequency.setValueAtTime(340, now);

    thudGain.gain.setValueAtTime(0.001, now);
    thudGain.gain.linearRampToValueAtTime(0.16, now + 0.006);
    thudGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.17);

    thudOsc.connect(thudLp);
    thudLp.connect(thudGain);
    thudGain.connect(input);
    thudOsc.start(now);
    thudOsc.stop(now + 0.19);

    // 2) Wooden / stone tablet clack ("コツン")
    const clackOsc = ctx.createOscillator();
    const clackLp = ctx.createBiquadFilter();
    const clackGain = ctx.createGain();
    clackOsc.type = 'triangle';
    clackOsc.frequency.setValueAtTime(310, now);
    clackOsc.frequency.exponentialRampToValueAtTime(165, now + 0.055);
    clackLp.type = 'lowpass';
    clackLp.frequency.setValueAtTime(720, now);

    clackGain.gain.setValueAtTime(0.001, now);
    clackGain.gain.linearRampToValueAtTime(0.085, now + 0.004);
    clackGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.075);

    clackOsc.connect(clackLp);
    clackLp.connect(clackGain);
    clackGain.connect(input);
    clackOsc.start(now);
    clackOsc.stop(now + 0.085);

    // 3) Brief dry contact texture
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(480, now);
    bp.Q.value = 1.4;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.001, now);
    nGain.gain.linearRampToValueAtTime(0.055, now + 0.004);
    nGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.042);

    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(input);
    noise.start(now);
    noise.stop(now + 0.05);
  }

  /**
   * Board rotation: heavy stone mechanism friction / short rumble ("ゴゴッ／シュッ").
   */
  public playRotate(returning = false): void {
    const bus = this.ensureSeBus();
    if (!bus) return;
    const { ctx, input } = bus;
    const now = ctx.currentTime;

    const dur = returning ? 0.28 : 0.34;

    // 1) Stone scraping friction noise
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.8;
    if (returning) {
      bp.frequency.setValueAtTime(340, now);
      bp.frequency.exponentialRampToValueAtTime(160, now + dur);
    } else {
      bp.frequency.setValueAtTime(170, now);
      bp.frequency.exponentialRampToValueAtTime(420, now + dur * 0.72);
      bp.frequency.exponentialRampToValueAtTime(240, now + dur);
    }
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.0008, now);
    nGain.gain.linearRampToValueAtTime(0.13, now + 0.055);
    nGain.gain.exponentialRampToValueAtTime(0.0008, now + dur);

    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(input);
    noise.start(now);
    noise.stop(now + dur + 0.02);

    // 2) Deep stone gear rumble
    const rumbleOsc = ctx.createOscillator();
    const rumbleLp = ctx.createBiquadFilter();
    const rumbleGain = ctx.createGain();
    rumbleOsc.type = 'triangle';
    rumbleOsc.frequency.setValueAtTime(returning ? 96 : 74, now);
    rumbleOsc.frequency.exponentialRampToValueAtTime(returning ? 62 : 108, now + dur * 0.85);
    rumbleLp.type = 'lowpass';
    rumbleLp.frequency.setValueAtTime(260, now);

    rumbleGain.gain.setValueAtTime(0.0008, now);
    rumbleGain.gain.linearRampToValueAtTime(0.11, now + 0.06);
    rumbleGain.gain.exponentialRampToValueAtTime(0.0008, now + dur);

    rumbleOsc.connect(rumbleLp);
    rumbleLp.connect(rumbleGain);
    rumbleGain.connect(input);
    rumbleOsc.start(now);
    rumbleOsc.stop(now + dur + 0.02);

    // 3) Subtle stone lock settle at end
    const latchTime = now + dur * 0.72;
    const latchOsc = ctx.createOscillator();
    const latchGain = ctx.createGain();
    latchOsc.type = 'sine';
    latchOsc.frequency.setValueAtTime(125, latchTime);
    latchOsc.frequency.exponentialRampToValueAtTime(68, latchTime + 0.065);
    latchGain.gain.setValueAtTime(0.0008, latchTime);
    latchGain.gain.linearRampToValueAtTime(0.065, latchTime + 0.008);
    latchGain.gain.exponentialRampToValueAtTime(0.0008, latchTime + 0.075);

    latchOsc.connect(latchGain);
    latchGain.connect(input);
    latchOsc.start(latchTime);
    latchOsc.stop(latchTime + 0.085);
  }

  /**
   * Melee attack: tight, weighty metallic strike.
   */
  public playMelee(): void {
    const bus = this.ensureSeBus();
    if (!bus) return;
    const { ctx, input } = bus;
    const now = ctx.currentTime;

    // Heavy low impact body
    const bodyOsc = ctx.createOscillator();
    const bodyGain = ctx.createGain();
    bodyOsc.type = 'sine';
    bodyOsc.frequency.setValueAtTime(160, now);
    bodyOsc.frequency.exponentialRampToValueAtTime(54, now + 0.11);
    bodyGain.gain.setValueAtTime(0.001, now);
    bodyGain.gain.linearRampToValueAtTime(0.145, now + 0.005);
    bodyGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.13);
    bodyOsc.connect(bodyGain);
    bodyGain.connect(input);
    bodyOsc.start(now);
    bodyOsc.stop(now + 0.14);

    // Muted steel clang overtone pair
    [350, 528].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.84, now + 0.09);
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1050, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(idx === 0 ? 0.058 : 0.036, now + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.1);
      osc.connect(lp);
      lp.connect(gain);
      gain.connect(input);
      osc.start(now);
      osc.stop(now + 0.11);
    });

    // Crisp metallic scrape noise
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(780, now);
    bp.Q.value = 1.6;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.001, now);
    nGain.gain.linearRampToValueAtTime(0.068, now + 0.004);
    nGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.055);
    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(input);
    noise.start(now);
    noise.stop(now + 0.065);
  }

  /**
   * Ranged attack: taut bowstring / arcane bolt release (warm, low-mid, zero laser chirp).
   */
  public playRanged(): void {
    const bus = this.ensureSeBus();
    if (!bus) return;
    const { ctx, input } = bus;
    const now = ctx.currentTime;

    const twang = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    twang.type = 'triangle';
    twang.frequency.setValueAtTime(245, now);
    twang.frequency.exponentialRampToValueAtTime(112, now + 0.11);
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(860, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.1, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.13);
    twang.connect(lp);
    lp.connect(gain);
    gain.connect(input);
    twang.start(now);
    twang.stop(now + 0.14);

    // Short air whoosh
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(880, now);
    bp.frequency.exponentialRampToValueAtTime(380, now + 0.11);
    bp.Q.value = 1.5;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.001, now);
    nGain.gain.linearRampToValueAtTime(0.062, now + 0.015);
    nGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.12);
    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(input);
    noise.start(now);
    noise.stop(now + 0.13);
  }

  /**
   * AoE / arcane shockwave: deep magical pulse + warm filtered burst.
   */
  public playAoe(): void {
    const bus = this.ensureSeBus();
    if (!bus) return;
    const { ctx, input } = bus;
    const now = ctx.currentTime;

    // Deep arcane boom
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(132, now);
    sub.frequency.exponentialRampToValueAtTime(46, now + 0.25);
    subGain.gain.setValueAtTime(0.001, now);
    subGain.gain.linearRampToValueAtTime(0.15, now + 0.014);
    subGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.28);
    sub.connect(subGain);
    subGain.connect(input);
    sub.start(now);
    sub.stop(now + 0.3);

    // Harmonic arcane swell
    const harm = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const harmGain = ctx.createGain();
    harm.type = 'triangle';
    harm.frequency.setValueAtTime(215, now);
    harm.frequency.exponentialRampToValueAtTime(102, now + 0.22);
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(640, now);
    harmGain.gain.setValueAtTime(0.001, now);
    harmGain.gain.linearRampToValueAtTime(0.075, now + 0.018);
    harmGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.24);
    harm.connect(lp);
    lp.connect(harmGain);
    harmGain.connect(input);
    harm.start(now);
    harm.stop(now + 0.26);

    // Arcane wind/rumble tail
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    const nLp = ctx.createBiquadFilter();
    nLp.type = 'lowpass';
    nLp.frequency.setValueAtTime(820, now);
    nLp.frequency.exponentialRampToValueAtTime(190, now + 0.26);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.001, now);
    nGain.gain.linearRampToValueAtTime(0.075, now + 0.02);
    nGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.27);
    noise.connect(nLp);
    nLp.connect(nGain);
    nGain.connect(input);
    noise.start(now);
    noise.stop(now + 0.29);
  }

  /**
   * Damage / impact: tight, heavy metallic or stone impact (no square wave).
   */
  public playHit(heavy = false): void {
    const bus = this.ensureSeBus();
    if (!bus) return;
    const { ctx, input } = bus;
    const now = ctx.currentTime;

    const dur = heavy ? 0.16 : 0.11;

    // Tight low punch
    const punch = ctx.createOscillator();
    const punchGain = ctx.createGain();
    punch.type = 'sine';
    punch.frequency.setValueAtTime(heavy ? 118 : 148, now);
    punch.frequency.exponentialRampToValueAtTime(42, now + dur);
    punchGain.gain.setValueAtTime(0.001, now);
    punchGain.gain.linearRampToValueAtTime(heavy ? 0.165 : 0.115, now + 0.005);
    punchGain.gain.exponentialRampToValueAtTime(0.0008, now + dur + 0.02);
    punch.connect(punchGain);
    punchGain.connect(input);
    punch.start(now);
    punch.stop(now + dur + 0.03);

    // Armor/stone knock overtone
    const knock = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const knockGain = ctx.createGain();
    knock.type = 'triangle';
    knock.frequency.setValueAtTime(heavy ? 240 : 300, now);
    knock.frequency.exponentialRampToValueAtTime(105, now + dur * 0.75);
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(760, now);
    knockGain.gain.setValueAtTime(0.001, now);
    knockGain.gain.linearRampToValueAtTime(heavy ? 0.07 : 0.052, now + 0.004);
    knockGain.gain.exponentialRampToValueAtTime(0.0008, now + dur * 0.85);
    knock.connect(lp);
    lp.connect(knockGain);
    knockGain.connect(input);
    knock.start(now);
    knock.stop(now + dur);

    // Short crunch transient
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    const nLp = ctx.createBiquadFilter();
    nLp.type = 'lowpass';
    nLp.frequency.setValueAtTime(860, now);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.001, now);
    nGain.gain.linearRampToValueAtTime(heavy ? 0.075 : 0.048, now + 0.004);
    nGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.06);
    noise.connect(nLp);
    nLp.connect(nGain);
    nGain.connect(input);
    noise.start(now);
    noise.stop(now + 0.07);
  }

  /**
   * Defeat / unit retreat / forced dismiss: calm crumbling & dissipating decay.
   */
  public playDismiss(): void {
    const bus = this.ensureSeBus();
    if (!bus) return;
    const { ctx, input } = bus;
    const now = ctx.currentTime;

    // Gentle low descending resonance
    const osc = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(138, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.34);
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(420, now);

    gain.gain.setValueAtTime(0.0008, now);
    gain.gain.linearRampToValueAtTime(0.095, now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.36);

    osc.connect(lp);
    lp.connect(gain);
    gain.connect(input);
    osc.start(now);
    osc.stop(now + 0.38);

    // Soft dissipating mist / crumbling dust tail
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    const nLp = ctx.createBiquadFilter();
    nLp.type = 'lowpass';
    nLp.frequency.setValueAtTime(920, now);
    nLp.frequency.exponentialRampToValueAtTime(210, now + 0.38);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.0008, now);
    nGain.gain.linearRampToValueAtTime(0.068, now + 0.04);
    nGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.4);

    noise.connect(nLp);
    nLp.connect(nGain);
    nGain.connect(input);
    noise.start(now);
    noise.stop(now + 0.42);
  }

  /**
   * Sanctuary heal: warm, restrained fantasy chime.
   */
  public playHeal(): void {
    const bus = this.ensureSeBus();
    if (!bus) return;
    const { ctx, input } = bus;
    const now = ctx.currentTime;

    const notes = [293.66, 369.99, 440.0]; // D4, F#4, A4
    notes.forEach((f, i) => {
      const t = now + i * 0.07;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.0008, t);
      gain.gain.linearRampToValueAtTime(0.062, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.32);
      osc.connect(gain);
      gain.connect(input);
      osc.start(t);
      osc.stop(t + 0.34);
    });
  }

  /**
   * Stage victory: dignified low-mid fantasy horn triad.
   */
  public playVictory(): void {
    const bus = this.ensureSeBus();
    if (!bus) return;
    const { ctx, input } = bus;
    const now = ctx.currentTime;

    const notes = [196.0, 293.66, 369.99, 440.0]; // G3, D4, F#4, A4
    notes.forEach((f, idx) => {
      const t = now + idx * 0.12;
      const osc = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = idx === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(f, t);
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(920, t);
      gain.gain.setValueAtTime(0.0008, t);
      gain.gain.linearRampToValueAtTime(0.088, t + 0.035);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.52);
      osc.connect(lp);
      lp.connect(gain);
      gain.connect(input);
      osc.start(t);
      osc.stop(t + 0.55);
    });
  }

  /**
   * Match defeat: calm descending minor cadence + dissipating rumble.
   */
  public playDefeat(): void {
    const bus = this.ensureSeBus();
    if (!bus) return;
    const { ctx, input } = bus;
    const now = ctx.currentTime;

    const notes = [220.0, 196.0, 174.61, 146.83]; // A3, G3, F3, D3
    notes.forEach((f, idx) => {
      const t = now + idx * 0.16;
      const osc = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(580, t);
      gain.gain.setValueAtTime(0.0008, t);
      gain.gain.linearRampToValueAtTime(0.082, t + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.48);
      osc.connect(lp);
      lp.connect(gain);
      gain.connect(input);
      osc.start(t);
      osc.stop(t + 0.5);
    });
  }
}

export const sound = new SoundManager();
