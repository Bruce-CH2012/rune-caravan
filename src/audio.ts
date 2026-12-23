/**
 * SoundManager:
 * - Calm, quiet ambient/strategy BGM synthesized cleanly via Web Audio API (soft pads + gentle arpeggios).
 * - Heavy, grounded fantasy SE synthesized cleanly via Web Audio API:
 *   low-frequency pitch drops + filtered noise bursts + short stone-hall reverb tail,
 *   routed through a soft dynamics compressor at a restrained volume beneath the BGM.
 * - Polyphony/concurrency limiter + per-sound cooldown & smooth voice stealing
 *   so rapid multi-hit combat never clips or stacks loudly.
 * - Separate BGM ON/OFF and SE ON/OFF toggles.
 * - Starts audio only after first user interaction to respect browser autoplay policies.
 */
interface ActiveSeVoice {
  key: string;
  endTime: number;
  voiceGain: GainNode;
  reverbSend: GainNode | null;
}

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

  // Dedicated heavy fantasy SE bus (low-passed, compressed, short reverb tail, restrained beneath BGM)
  private seDryFilter: BiquadFilterNode | null = null;
  private seReverbInput: GainNode | null = null;
  private seCompressor: DynamicsCompressorNode | null = null;
  private seMasterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  // Polyphony & concurrency control
  private readonly maxConcurrentSeVoices = 4;
  private activeSeVoices: ActiveSeVoice[] = [];
  private lastPlayTimeByKey = new Map<string, number>();

  // Volume balance: BGM stays warm & audible while SE sits calmly beneath it
  private readonly bgmTargetGain = 0.12;
  private readonly seTargetGain = 0.22;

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

  private createShortReverbImpulse(ctx: AudioContext, durationSec = 0.34, decayPower = 3.1): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const length = Math.max(1, Math.floor(sampleRate * durationSec));
    const preDelaySamples = Math.floor(sampleRate * 0.012);
    const buffer = ctx.createBuffer(2, length, sampleRate);

    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < length; i++) {
        if (i < preDelaySamples) {
          data[i] = 0;
          continue;
        }
        const t = (i - preDelaySamples) / Math.max(1, length - preDelaySamples);
        const env = Math.pow(1 - t, decayPower);
        const white = Math.random() * 2 - 1;
        // One-pole dark room damping so the tail sounds like stone/wood hall, not metallic fizz
        lp = lp * 0.72 + white * 0.28;
        data[i] = lp * env * 0.85;
      }
    }
    return buffer;
  }

  private ensureSeBus(): {
    ctx: AudioContext;
    dryInput: AudioNode;
    reverbInput: AudioNode | null;
  } | null {
    if (!this.seEnabled || !this.ctx) return null;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.seMasterGain || !this.seDryFilter || !this.seCompressor) {
      const ctx = this.ctx;

      // Soft bus compressor/limiter to guarantee multi-hit bursts never clip
      this.seCompressor = ctx.createDynamicsCompressor();
      this.seCompressor.threshold.value = -18;
      this.seCompressor.knee.value = 14;
      this.seCompressor.ratio.value = 8;
      this.seCompressor.attack.value = 0.003;
      this.seCompressor.release.value = 0.12;

      // Master SE gain kept noticeably quieter than BGM
      this.seMasterGain = ctx.createGain();
      this.seMasterGain.gain.value = this.seTargetGain;

      // Dry path low-pass to keep all impacts warm and grounded
      this.seDryFilter = ctx.createBiquadFilter();
      this.seDryFilter.type = 'lowpass';
      this.seDryFilter.frequency.value = 1380;
      this.seDryFilter.Q.value = 0.6;

      this.seDryFilter.connect(this.seCompressor);
      this.seCompressor.connect(this.seMasterGain);
      this.seMasterGain.connect(ctx.destination);

      // Short stone-hall reverb send path
      try {
        const revInput = ctx.createGain();
        revInput.gain.value = 1.0;

        const convolver = ctx.createConvolver();
        convolver.buffer = this.createShortReverbImpulse(ctx, 0.34, 3.1);

        const revLowpass = ctx.createBiquadFilter();
        revLowpass.type = 'lowpass';
        revLowpass.frequency.value = 860;
        revLowpass.Q.value = 0.55;

        const revReturnGain = ctx.createGain();
        revReturnGain.gain.value = 0.52;

        revInput.connect(convolver);
        convolver.connect(revLowpass);
        revLowpass.connect(revReturnGain);
        revReturnGain.connect(this.seCompressor);

        this.seReverbInput = revInput;
      } catch {
        // Fallback short slapback delay tail if ConvolverNode is unavailable
        const revInput = ctx.createGain();
        const delay = ctx.createDelay(0.25);
        delay.delayTime.value = 0.068;
        const fb = ctx.createGain();
        fb.gain.value = 0.28;
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 780;
        const ret = ctx.createGain();
        ret.gain.value = 0.34;

        revInput.connect(delay);
        delay.connect(lp);
        lp.connect(fb);
        fb.connect(delay);
        lp.connect(ret);
        ret.connect(this.seCompressor);

        this.seReverbInput = revInput;
      }
    }
    return { ctx: this.ctx, dryInput: this.seDryFilter, reverbInput: this.seReverbInput };
  }

  /**
   * Acquires a polyphony-limited SE voice with per-key cooldown, smooth voice stealing,
   * overlap attenuation, and optional short reverb send.
   */
  private acquireSeVoice(
    key: string,
    durationSec: number,
    minGapMs: number,
    reverbAmount = 0.35
  ): { ctx: AudioContext; out: GainNode; now: number } | null {
    const bus = this.ensureSeBus();
    if (!bus) return null;
    const { ctx, dryInput, reverbInput } = bus;
    const now = ctx.currentTime;

    // 1) Prune finished voices
    this.activeSeVoices = this.activeSeVoices.filter((v) => v.endTime > now);

    // 2) Per-sound cooldown to prevent identical sounds stacking on the same frame
    const lastTime = this.lastPlayTimeByKey.get(key) ?? -Infinity;
    if (now - lastTime < minGapMs / 1000) {
      return null;
    }

    // 3) Polyphony cap: smoothly steal the oldest active voice if at max capacity
    while (this.activeSeVoices.length >= this.maxConcurrentSeVoices) {
      const oldest = this.activeSeVoices.shift();
      if (!oldest) break;
      try {
        oldest.voiceGain.gain.cancelScheduledValues(now);
        oldest.voiceGain.gain.setValueAtTime(Math.max(0.0001, oldest.voiceGain.gain.value), now);
        oldest.voiceGain.gain.linearRampToValueAtTime(0.0001, now + 0.018);
        if (oldest.reverbSend) {
          oldest.reverbSend.gain.cancelScheduledValues(now);
          oldest.reverbSend.gain.setValueAtTime(Math.max(0.0001, oldest.reverbSend.gain.value), now);
          oldest.reverbSend.gain.linearRampToValueAtTime(0.0001, now + 0.018);
        }
      } catch {
        // Ignore already-disconnected nodes
      }
    }

    // 4) Gentle overlap attenuation so simultaneous hits stay calm and never clip
    const overlapScale = 1 / Math.sqrt(1 + this.activeSeVoices.length * 0.55);
    const voiceGain = ctx.createGain();
    voiceGain.gain.setValueAtTime(overlapScale, now);
    voiceGain.connect(dryInput);

    let reverbSend: GainNode | null = null;
    if (reverbInput && reverbAmount > 0) {
      reverbSend = ctx.createGain();
      reverbSend.gain.setValueAtTime(reverbAmount, now);
      voiceGain.connect(reverbSend);
      reverbSend.connect(reverbInput);
    }

    this.lastPlayTimeByKey.set(key, now);
    this.activeSeVoices.push({
      key,
      endTime: now + durationSec + 0.06,
      voiceGain,
      reverbSend,
    });

    return { ctx, out: voiceGain, now };
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const length = Math.floor(ctx.sampleRate * 1.0);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    // Warm pink-tinted noise so stone/wood/magic impacts sound grounded rather than harsh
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
    const voice = this.acquireSeVoice('select', 0.08, 35, 0.14);
    if (!voice) return;
    const { ctx, out, now } = voice;

    const osc = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.exponentialRampToValueAtTime(125, now + 0.045);
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(640, now);

    gain.gain.setValueAtTime(0.0008, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.06);

    osc.connect(lp);
    lp.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.07);

    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(580, now);
    bp.Q.value = 1.5;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.0008, now);
    nGain.gain.linearRampToValueAtTime(0.045, now + 0.003);
    nGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.028);

    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(out);
    noise.start(now);
    noise.stop(now + 0.035);
  }

  /**
   * Recall to hand / soft undo: gentle low wooden slide-back.
   */
  public playUndo(): void {
    const voice = this.acquireSeVoice('undo', 0.18, 50, 0.2);
    if (!voice) return;
    const { ctx, out, now } = voice;

    const freqs = [215, 152];
    freqs.forEach((f, i) => {
      const t = now + i * 0.046;
      const osc = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 0.78, t + 0.09);
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(580, t);

      gain.gain.setValueAtTime(0.0008, t);
      gain.gain.linearRampToValueAtTime(0.09, t + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.11);

      osc.connect(lp);
      lp.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.12);
    });
  }

  /**
   * Unit placement: heavy stone-tablet drop (low-frequency drop + filtered stone noise + short reverb tail).
   */
  public playDeploy(): void {
    const voice = this.acquireSeVoice('deploy', 0.24, 50, 0.44);
    if (!voice) return;
    const { ctx, out, now } = voice;

    // 1) Deep sub-low pitch drop ("ドン")
    const subOsc = ctx.createOscillator();
    const subLp = ctx.createBiquadFilter();
    const subGain = ctx.createGain();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(118, now);
    subOsc.frequency.exponentialRampToValueAtTime(38, now + 0.16);
    subLp.type = 'lowpass';
    subLp.frequency.setValueAtTime(280, now);

    subGain.gain.setValueAtTime(0.001, now);
    subGain.gain.linearRampToValueAtTime(0.24, now + 0.006);
    subGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.2);

    subOsc.connect(subLp);
    subLp.connect(subGain);
    subGain.connect(out);
    subOsc.start(now);
    subOsc.stop(now + 0.22);

    // 2) Weighted stone/wood body knock ("ゴツン")
    const bodyOsc = ctx.createOscillator();
    const bodyLp = ctx.createBiquadFilter();
    const bodyGain = ctx.createGain();
    bodyOsc.type = 'triangle';
    bodyOsc.frequency.setValueAtTime(225, now);
    bodyOsc.frequency.exponentialRampToValueAtTime(86, now + 0.075);
    bodyLp.type = 'lowpass';
    bodyLp.frequency.setValueAtTime(480, now);

    bodyGain.gain.setValueAtTime(0.001, now);
    bodyGain.gain.linearRampToValueAtTime(0.11, now + 0.004);
    bodyGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.09);

    bodyOsc.connect(bodyLp);
    bodyLp.connect(bodyGain);
    bodyGain.connect(out);
    bodyOsc.start(now);
    bodyOsc.stop(now + 0.1);

    // 3) Filtered stone-on-rune contact noise burst
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(460, now);
    bp.frequency.exponentialRampToValueAtTime(180, now + 0.065);
    bp.Q.value = 1.25;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.001, now);
    nGain.gain.linearRampToValueAtTime(0.115, now + 0.004);
    nGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.07);

    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(out);
    noise.start(now);
    noise.stop(now + 0.08);
  }

  /**
   * Board rotation: heavy stone mechanism friction / short rumble ("ゴゴッ／シュッ").
   */
  public playRotate(returning = false): void {
    const dur = returning ? 0.28 : 0.34;
    const voice = this.acquireSeVoice('rotate', dur + 0.08, 80, 0.38);
    if (!voice) return;
    const { ctx, out, now } = voice;

    // 1) Stone scraping friction noise
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.6;
    if (returning) {
      bp.frequency.setValueAtTime(320, now);
      bp.frequency.exponentialRampToValueAtTime(150, now + dur);
    } else {
      bp.frequency.setValueAtTime(160, now);
      bp.frequency.exponentialRampToValueAtTime(380, now + dur * 0.72);
      bp.frequency.exponentialRampToValueAtTime(220, now + dur);
    }
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.0008, now);
    nGain.gain.linearRampToValueAtTime(0.15, now + 0.055);
    nGain.gain.exponentialRampToValueAtTime(0.0008, now + dur);

    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(out);
    noise.start(now);
    noise.stop(now + dur + 0.02);

    // 2) Deep stone gear rumble
    const rumbleOsc = ctx.createOscillator();
    const rumbleLp = ctx.createBiquadFilter();
    const rumbleGain = ctx.createGain();
    rumbleOsc.type = 'triangle';
    rumbleOsc.frequency.setValueAtTime(returning ? 92 : 70, now);
    rumbleOsc.frequency.exponentialRampToValueAtTime(returning ? 54 : 98, now + dur * 0.85);
    rumbleLp.type = 'lowpass';
    rumbleLp.frequency.setValueAtTime(240, now);

    rumbleGain.gain.setValueAtTime(0.0008, now);
    rumbleGain.gain.linearRampToValueAtTime(0.14, now + 0.06);
    rumbleGain.gain.exponentialRampToValueAtTime(0.0008, now + dur);

    rumbleOsc.connect(rumbleLp);
    rumbleLp.connect(rumbleGain);
    rumbleGain.connect(out);
    rumbleOsc.start(now);
    rumbleOsc.stop(now + dur + 0.02);

    // 3) Heavy stone lock thud at end
    const latchTime = now + dur * 0.72;
    const latchOsc = ctx.createOscillator();
    const latchGain = ctx.createGain();
    latchOsc.type = 'sine';
    latchOsc.frequency.setValueAtTime(118, latchTime);
    latchOsc.frequency.exponentialRampToValueAtTime(48, latchTime + 0.075);
    latchGain.gain.setValueAtTime(0.0008, latchTime);
    latchGain.gain.linearRampToValueAtTime(0.11, latchTime + 0.008);
    latchGain.gain.exponentialRampToValueAtTime(0.0008, latchTime + 0.085);

    latchOsc.connect(latchGain);
    latchGain.connect(out);
    latchOsc.start(latchTime);
    latchOsc.stop(latchTime + 0.095);
  }

  /**
   * Melee clash/attack: heavy grounded impact (low-frequency drop + filtered steel/impact noise + short reverb).
   */
  public playMelee(): void {
    const voice = this.acquireSeVoice('melee', 0.22, 65, 0.44);
    if (!voice) return;
    const { ctx, out, now } = voice;

    // 1) Heavy sub-low impact drop
    const subOsc = ctx.createOscillator();
    const subGain = ctx.createGain();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(148, now);
    subOsc.frequency.exponentialRampToValueAtTime(42, now + 0.14);
    subGain.gain.setValueAtTime(0.001, now);
    subGain.gain.linearRampToValueAtTime(0.22, now + 0.005);
    subGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.17);
    subOsc.connect(subGain);
    subGain.connect(out);
    subOsc.start(now);
    subOsc.stop(now + 0.19);

    // 2) Filtered noise impact / steel-on-armor burst
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(900, now);
    bp.frequency.exponentialRampToValueAtTime(260, now + 0.085);
    bp.Q.value = 1.3;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.001, now);
    nGain.gain.linearRampToValueAtTime(0.145, now + 0.004);
    nGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.095);
    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(out);
    noise.start(now);
    noise.stop(now + 0.11);

    // 3) Damped low-mid metallic body (subtle, non-retro)
    const bodyOsc = ctx.createOscillator();
    const bodyLp = ctx.createBiquadFilter();
    const bodyGain = ctx.createGain();
    bodyOsc.type = 'triangle';
    bodyOsc.frequency.setValueAtTime(270, now);
    bodyOsc.frequency.exponentialRampToValueAtTime(118, now + 0.085);
    bodyLp.type = 'lowpass';
    bodyLp.frequency.setValueAtTime(720, now);
    bodyGain.gain.setValueAtTime(0.001, now);
    bodyGain.gain.linearRampToValueAtTime(0.085, now + 0.004);
    bodyGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.1);
    bodyOsc.connect(bodyLp);
    bodyLp.connect(bodyGain);
    bodyGain.connect(out);
    bodyOsc.start(now);
    bodyOsc.stop(now + 0.11);
  }

  /**
   * Ranged clash/attack: grounded bowstring / arcane bolt release (low drop + filtered air burst + short tail).
   */
  public playRanged(): void {
    const voice = this.acquireSeVoice('ranged', 0.2, 65, 0.34);
    if (!voice) return;
    const { ctx, out, now } = voice;

    // 1) Low bowstring thump drop
    const thump = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    thump.type = 'triangle';
    thump.frequency.setValueAtTime(182, now);
    thump.frequency.exponentialRampToValueAtTime(64, now + 0.11);
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(640, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.15, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.13);
    thump.connect(lp);
    lp.connect(gain);
    gain.connect(out);
    thump.start(now);
    thump.stop(now + 0.14);

    // 2) Filtered air-cut noise burst
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(980, now);
    bp.frequency.exponentialRampToValueAtTime(300, now + 0.11);
    bp.Q.value = 1.4;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.001, now);
    nGain.gain.linearRampToValueAtTime(0.125, now + 0.012);
    nGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.125);
    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(out);
    noise.start(now);
    noise.stop(now + 0.14);
  }

  /**
   * AoE / arcane shockwave: deep sub-drop boom + filtered shock noise + stone-hall reverb tail.
   */
  public playAoe(): void {
    const voice = this.acquireSeVoice('aoe', 0.34, 95, 0.54);
    if (!voice) return;
    const { ctx, out, now } = voice;

    // 1) Deep arcane sub-drop
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(122, now);
    sub.frequency.exponentialRampToValueAtTime(34, now + 0.27);
    subGain.gain.setValueAtTime(0.001, now);
    subGain.gain.linearRampToValueAtTime(0.24, now + 0.012);
    subGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.31);
    sub.connect(subGain);
    subGain.connect(out);
    sub.start(now);
    sub.stop(now + 0.33);

    // 2) Filtered shockwave noise burst
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    const nLp = ctx.createBiquadFilter();
    nLp.type = 'lowpass';
    nLp.frequency.setValueAtTime(820, now);
    nLp.frequency.exponentialRampToValueAtTime(150, now + 0.27);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.001, now);
    nGain.gain.linearRampToValueAtTime(0.15, now + 0.016);
    nGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.29);
    noise.connect(nLp);
    nLp.connect(nGain);
    nGain.connect(out);
    noise.start(now);
    noise.stop(now + 0.31);

    // 3) Low-mid harmonic rumble body
    const harm = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const harmGain = ctx.createGain();
    harm.type = 'triangle';
    harm.frequency.setValueAtTime(176, now);
    harm.frequency.exponentialRampToValueAtTime(68, now + 0.22);
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(500, now);
    harmGain.gain.setValueAtTime(0.001, now);
    harmGain.gain.linearRampToValueAtTime(0.09, now + 0.016);
    harmGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.24);
    harm.connect(lp);
    lp.connect(harmGain);
    harmGain.connect(out);
    harm.start(now);
    harm.stop(now + 0.26);
  }

  /**
   * Damage / impact: heavy grounded strike (deep low-frequency drop + filtered crunch noise + short reverb).
   */
  public playHit(heavy = false): void {
    const dur = heavy ? 0.19 : 0.13;
    const voice = this.acquireSeVoice(
      heavy ? 'hit_heavy' : 'hit',
      dur + 0.06,
      55,
      heavy ? 0.5 : 0.38
    );
    if (!voice) return;
    const { ctx, out, now } = voice;

    // 1) Deep sub-bass impact drop
    const punch = ctx.createOscillator();
    const punchGain = ctx.createGain();
    punch.type = 'sine';
    punch.frequency.setValueAtTime(heavy ? 112 : 138, now);
    punch.frequency.exponentialRampToValueAtTime(heavy ? 32 : 42, now + dur);
    punchGain.gain.setValueAtTime(0.001, now);
    punchGain.gain.linearRampToValueAtTime(heavy ? 0.25 : 0.19, now + 0.005);
    punchGain.gain.exponentialRampToValueAtTime(0.0008, now + dur + 0.03);
    punch.connect(punchGain);
    punchGain.connect(out);
    punch.start(now);
    punch.stop(now + dur + 0.04);

    // 2) Filtered armor/stone crunch noise burst
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    const nLp = ctx.createBiquadFilter();
    nLp.type = 'lowpass';
    nLp.frequency.setValueAtTime(heavy ? 760 : 880, now);
    nLp.frequency.exponentialRampToValueAtTime(180, now + (heavy ? 0.09 : 0.065));
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.001, now);
    nGain.gain.linearRampToValueAtTime(heavy ? 0.145 : 0.105, now + 0.004);
    nGain.gain.exponentialRampToValueAtTime(0.0008, now + (heavy ? 0.095 : 0.07));
    noise.connect(nLp);
    nLp.connect(nGain);
    nGain.connect(out);
    noise.start(now);
    noise.stop(now + (heavy ? 0.11 : 0.085));

    // 3) Damped low-mid body knock
    const knock = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const knockGain = ctx.createGain();
    knock.type = 'triangle';
    knock.frequency.setValueAtTime(heavy ? 196 : 245, now);
    knock.frequency.exponentialRampToValueAtTime(78, now + dur * 0.78);
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(560, now);
    knockGain.gain.setValueAtTime(0.001, now);
    knockGain.gain.linearRampToValueAtTime(heavy ? 0.09 : 0.065, now + 0.004);
    knockGain.gain.exponentialRampToValueAtTime(0.0008, now + dur * 0.88);
    knock.connect(lp);
    lp.connect(knockGain);
    knockGain.connect(out);
    knock.start(now);
    knock.stop(now + dur);
  }

  /**
   * Defeat / unit retreat / forced dismiss: calm crumbling & dissipating decay.
   */
  public playDismiss(): void {
    const voice = this.acquireSeVoice('dismiss', 0.42, 70, 0.44);
    if (!voice) return;
    const { ctx, out, now } = voice;

    // Gentle low descending resonance
    const osc = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(126, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.34);
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(360, now);

    gain.gain.setValueAtTime(0.0008, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.36);

    osc.connect(lp);
    lp.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.38);

    // Soft dissipating mist / crumbling dust tail
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    const nLp = ctx.createBiquadFilter();
    nLp.type = 'lowpass';
    nLp.frequency.setValueAtTime(840, now);
    nLp.frequency.exponentialRampToValueAtTime(180, now + 0.38);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.0008, now);
    nGain.gain.linearRampToValueAtTime(0.1, now + 0.035);
    nGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.4);

    noise.connect(nLp);
    nLp.connect(nGain);
    nGain.connect(out);
    noise.start(now);
    noise.stop(now + 0.42);
  }

  /**
   * Sanctuary heal: warm, restrained fantasy chime.
   */
  public playHeal(): void {
    const voice = this.acquireSeVoice('heal', 0.5, 120, 0.38);
    if (!voice) return;
    const { ctx, out, now } = voice;

    const notes = [293.66, 369.99, 440.0]; // D4, F#4, A4
    notes.forEach((f, i) => {
      const t = now + i * 0.07;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.0008, t);
      gain.gain.linearRampToValueAtTime(0.08, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.32);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.34);
    });
  }

  /**
   * Stage victory: dignified low-mid fantasy horn triad.
   */
  public playVictory(): void {
    const voice = this.acquireSeVoice('victory', 0.95, 200, 0.46);
    if (!voice) return;
    const { ctx, out, now } = voice;

    const notes = [196.0, 293.66, 369.99, 440.0]; // G3, D4, F#4, A4
    notes.forEach((f, idx) => {
      const t = now + idx * 0.12;
      const osc = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = idx === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(f, t);
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(880, t);
      gain.gain.setValueAtTime(0.0008, t);
      gain.gain.linearRampToValueAtTime(0.11, t + 0.035);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.52);
      osc.connect(lp);
      lp.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.55);
    });
  }

  /**
   * Match defeat: calm descending minor cadence + dissipating rumble.
   */
  public playDefeat(): void {
    const voice = this.acquireSeVoice('defeat', 1.0, 200, 0.46);
    if (!voice) return;
    const { ctx, out, now } = voice;

    const notes = [220.0, 196.0, 174.61, 146.83]; // A3, G3, F3, D3
    notes.forEach((f, idx) => {
      const t = now + idx * 0.16;
      const osc = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(560, t);
      gain.gain.setValueAtTime(0.0008, t);
      gain.gain.linearRampToValueAtTime(0.105, t + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.48);
      osc.connect(lp);
      lp.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.5);
    });
  }
}

export const sound = new SoundManager();
