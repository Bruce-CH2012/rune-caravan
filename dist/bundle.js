(() => {
  // src/audio.ts
  var SoundManager = class {
    ctx = null;
    bgmEnabled = true;
    seEnabled = true;
    unlocked = false;
    // Ambient Web Audio BGM state
    bgmMasterGain = null;
    bgmFilter = null;
    bgmTimer = null;
    bgmStep = 0;
    // Calm D-Dorian / A-minor ambient chord progression (Hz)
    chords = [
      // Dm9
      {
        root: 73.42,
        // D2
        pad: [146.83, 220, 261.63, 329.63],
        // D3, A3, C4, E4
        arp: [293.66, 349.23, 440, 523.25, 659.25]
        // D4, F4, A4, C5, E5
      },
      // Bbmaj7
      {
        root: 58.27,
        // Bb1
        pad: [116.54, 174.61, 220, 293.66],
        // Bb2, F3, A3, D4
        arp: [233.08, 293.66, 349.23, 440, 587.33]
        // Bb3, D4, F4, A4, D5
      },
      // C6/9
      {
        root: 65.41,
        // C2
        pad: [130.81, 196, 220, 293.66],
        // C3, G3, A3, D4
        arp: [261.63, 329.63, 392, 440, 587.33]
        // C4, E4, G4, A4, D5
      },
      // Am7
      {
        root: 55,
        // A1
        pad: [110, 164.81, 196, 261.63],
        // A2, E3, G3, C4
        arp: [220, 261.63, 329.63, 392, 523.25]
        // A3, C4, E4, G4, C5
      }
    ];
    unlock() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          this.ctx = new AudioCtx();
        }
      }
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {
        });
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
    isBgmEnabled() {
      return this.bgmEnabled;
    }
    isSeEnabled() {
      return this.seEnabled;
    }
    toggleBgm() {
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
    toggleSe() {
      this.seEnabled = !this.seEnabled;
      return this.seEnabled;
    }
    ensureBgmBus() {
      if (!this.ctx) return null;
      if (!this.bgmMasterGain || !this.bgmFilter) {
        this.bgmFilter = this.ctx.createBiquadFilter();
        this.bgmFilter.type = "lowpass";
        this.bgmFilter.frequency.value = 920;
        this.bgmFilter.Q.value = 0.65;
        this.bgmMasterGain = this.ctx.createGain();
        this.bgmMasterGain.gain.value = 1e-4;
        this.bgmFilter.connect(this.bgmMasterGain);
        this.bgmMasterGain.connect(this.ctx.destination);
      }
      return { ctx: this.ctx, gain: this.bgmMasterGain, filter: this.bgmFilter };
    }
    startBgmLoop() {
      const bus = this.ensureBgmBus();
      if (!bus) return;
      if (bus.ctx.state === "suspended") {
        bus.ctx.resume().catch(() => {
        });
      }
      const now = bus.ctx.currentTime;
      bus.gain.gain.cancelScheduledValues(now);
      bus.gain.gain.setValueAtTime(Math.max(1e-4, bus.gain.gain.value), now);
      bus.gain.gain.linearRampToValueAtTime(0.11, now + 0.8);
      if (this.bgmTimer !== null) return;
      this.scheduleBgmBeat();
      this.bgmTimer = window.setInterval(() => {
        if (!this.bgmEnabled || !this.ctx || this.ctx.state !== "running") return;
        this.scheduleBgmBeat();
      }, 1200);
    }
    stopBgmLoop() {
      if (this.bgmTimer !== null) {
        window.clearInterval(this.bgmTimer);
        this.bgmTimer = null;
      }
      if (this.ctx && this.bgmMasterGain) {
        const now = this.ctx.currentTime;
        this.bgmMasterGain.gain.cancelScheduledValues(now);
        this.bgmMasterGain.gain.setValueAtTime(Math.max(1e-4, this.bgmMasterGain.gain.value), now);
        this.bgmMasterGain.gain.linearRampToValueAtTime(1e-4, now + 0.35);
      }
    }
    scheduleBgmBeat() {
      const bus = this.ensureBgmBus();
      if (!bus) return;
      const { ctx, filter } = bus;
      const now = ctx.currentTime;
      const chordIdx = Math.floor(this.bgmStep / 4) % this.chords.length;
      const beatInBar = this.bgmStep % 4;
      const chord = this.chords[chordIdx];
      if (beatInBar === 0) {
        const bassOsc = ctx.createOscillator();
        const bassGain = ctx.createGain();
        bassOsc.type = "sine";
        bassOsc.frequency.setValueAtTime(chord.root, now);
        bassGain.gain.setValueAtTime(1e-4, now);
        bassGain.gain.linearRampToValueAtTime(0.28, now + 1.2);
        bassGain.gain.linearRampToValueAtTime(0.2, now + 3.6);
        bassGain.gain.exponentialRampToValueAtTime(1e-4, now + 5.2);
        bassOsc.connect(bassGain);
        bassGain.connect(filter);
        bassOsc.start(now);
        bassOsc.stop(now + 5.3);
        chord.pad.forEach((freq, i) => {
          const osc = ctx.createOscillator();
          const padGain = ctx.createGain();
          osc.type = i % 2 === 0 ? "sine" : "triangle";
          osc.frequency.setValueAtTime(freq, now);
          osc.detune.setValueAtTime(i % 2 === 0 ? -4 : 4, now);
          padGain.gain.setValueAtTime(1e-4, now);
          padGain.gain.linearRampToValueAtTime(0.11, now + 1.5);
          padGain.gain.linearRampToValueAtTime(0.08, now + 3.8);
          padGain.gain.exponentialRampToValueAtTime(1e-4, now + 5.4);
          osc.connect(padGain);
          padGain.connect(filter);
          osc.start(now);
          osc.stop(now + 5.5);
        });
      }
      if (beatInBar !== 3) {
        const arpPattern = [0, 2, 4, 1, 3, 2, 4, 0];
        const noteFreq = chord.arp[arpPattern[(this.bgmStep + chordIdx) % arpPattern.length] % chord.arp.length];
        const pluckOsc = ctx.createOscillator();
        const pluckGain = ctx.createGain();
        pluckOsc.type = "sine";
        pluckOsc.frequency.setValueAtTime(noteFreq, now + 0.04);
        pluckGain.gain.setValueAtTime(1e-4, now + 0.04);
        pluckGain.gain.linearRampToValueAtTime(0.14, now + 0.09);
        pluckGain.gain.exponentialRampToValueAtTime(1e-4, now + 1.85);
        pluckOsc.connect(pluckGain);
        pluckGain.connect(filter);
        pluckOsc.start(now + 0.04);
        pluckOsc.stop(now + 1.9);
      }
      this.bgmStep = (this.bgmStep + 1) % 64;
    }
    getSeCtx() {
      if (!this.seEnabled) return null;
      if (!this.ctx) return null;
      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {
        });
      }
      return this.ctx;
    }
    playSelect() {
      const ctx = this.getSeCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(780, now + 0.07);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(1e-3, now + 0.09);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.1);
    }
    playUndo() {
      const ctx = this.getSeCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      const notes = [660, 495];
      notes.forEach((f, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(f, now + i * 0.05);
        gain.gain.setValueAtTime(0.11, now + i * 0.05);
        gain.gain.exponentialRampToValueAtTime(1e-3, now + i * 0.05 + 0.12);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.05);
        osc.stop(now + i * 0.05 + 0.14);
      });
    }
    playHeal() {
      const ctx = this.getSeCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      const notes = [523.25, 659.25, 783.99];
      notes.forEach((f, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(f, now + i * 0.055);
        gain.gain.setValueAtTime(0.09, now + i * 0.055);
        gain.gain.exponentialRampToValueAtTime(1e-3, now + i * 0.055 + 0.25);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.055);
        osc.stop(now + i * 0.055 + 0.27);
      });
    }
    playRotate(returning = false) {
      const ctx = this.getSeCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = "triangle";
      filter.type = "bandpass";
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
      gain.gain.setValueAtTime(1e-3, now);
      gain.gain.linearRampToValueAtTime(0.16, now + 0.08);
      gain.gain.exponentialRampToValueAtTime(1e-3, now + 0.38);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.4);
    }
    sfxCache = /* @__PURE__ */ new Map([
      ["deploy", "assets/audio/sfx_deploy.wav"],
      ["melee", "assets/audio/sfx_melee.wav"],
      ["ranged", "assets/audio/sfx_ranged.wav"],
      ["aoe", "assets/audio/sfx_aoe.wav"],
      ["hit", "assets/audio/sfx_hit.wav"],
      ["victory", "assets/audio/sfx_victory.wav"]
    ]);
    playWav(key, volume = 0.55) {
      if (!this.seEnabled || !this.unlocked) return false;
      const src = this.sfxCache.get(key);
      if (!src) return false;
      try {
        const el = new Audio(src);
        el.volume = volume;
        el.play().catch(() => {
        });
        return true;
      } catch {
        return false;
      }
    }
    playDeploy() {
      if (this.playWav("deploy", 0.5)) return;
      const ctx = this.getSeCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      const freqs = [261.63, 392, 523.25];
      freqs.forEach((f, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = i === 0 ? "triangle" : "sine";
        osc.frequency.setValueAtTime(f, now + i * 0.035);
        osc.frequency.exponentialRampToValueAtTime(f * 1.06, now + i * 0.035 + 0.16);
        gain.gain.setValueAtTime(0.11, now + i * 0.035);
        gain.gain.exponentialRampToValueAtTime(1e-3, now + i * 0.035 + 0.22);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.035);
        osc.stop(now + i * 0.035 + 0.24);
      });
    }
    playMelee() {
      if (this.playWav("melee", 0.55)) return;
      const ctx = this.getSeCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const oGain = ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(190, now);
      osc.frequency.exponentialRampToValueAtTime(55, now + 0.12);
      oGain.gain.setValueAtTime(0.16, now);
      oGain.gain.exponentialRampToValueAtTime(1e-3, now + 0.13);
      osc.connect(oGain);
      oGain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.14);
    }
    playRanged() {
      if (this.playWav("ranged", 0.5)) return;
      const ctx = this.getSeCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(1180, now);
      osc.frequency.exponentialRampToValueAtTime(340, now + 0.18);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(1e-3, now + 0.2);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.21);
    }
    playAoe() {
      if (this.playWav("aoe", 0.55)) return;
      const ctx = this.getSeCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc1 = ctx.createOscillator();
      const gain = ctx.createGain();
      osc1.type = "sawtooth";
      osc1.frequency.setValueAtTime(160, now);
      osc1.frequency.exponentialRampToValueAtTime(48, now + 0.34);
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(1e-3, now + 0.36);
      osc1.connect(gain);
      gain.connect(ctx.destination);
      osc1.start(now);
      osc1.stop(now + 0.37);
    }
    playHit(heavy = false) {
      if (this.playWav("hit", heavy ? 0.65 : 0.45)) return;
      const ctx = this.getSeCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "square";
      osc.frequency.setValueAtTime(heavy ? 120 : 170, now);
      osc.frequency.exponentialRampToValueAtTime(38, now + (heavy ? 0.18 : 0.11));
      gain.gain.setValueAtTime(heavy ? 0.2 : 0.12, now);
      gain.gain.exponentialRampToValueAtTime(1e-3, now + (heavy ? 0.2 : 0.12));
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + (heavy ? 0.21 : 0.13));
    }
    playVictory() {
      if (this.playWav("victory", 0.6)) return;
      const ctx = this.getSeCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      const notes = [392, 493.88, 587.33, 783.99];
      notes.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(f, now + idx * 0.11);
        gain.gain.setValueAtTime(0.15, now + idx * 0.11);
        gain.gain.exponentialRampToValueAtTime(1e-3, now + idx * 0.11 + 0.45);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.11);
        osc.stop(now + idx * 0.11 + 0.48);
      });
    }
    playDefeat() {
      const ctx = this.getSeCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      const notes = [349.23, 311.13, 277.18, 220];
      notes.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(f, now + idx * 0.15);
        const filter = ctx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.setValueAtTime(750, now + idx * 0.15);
        gain.gain.setValueAtTime(0.12, now + idx * 0.15);
        gain.gain.exponentialRampToValueAtTime(1e-3, now + idx * 0.15 + 0.42);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.15);
        osc.stop(now + idx * 0.15 + 0.44);
      });
    }
  };
  var sound = new SoundManager();

  // src/cards.ts
  var ATTACK_TYPE_LABEL = {
    melee: "\u8FD1\u63A5",
    ranged: "\u5C04\u6483",
    aoe: "\u7BC4\u56F2"
  };
  var ATTACK_TYPE_ICON = {
    melee: "\u2694",
    ranged: "\u27A4",
    aoe: "\u2726"
  };
  var ATTACK_RANGE_LABEL = {
    front: "\u6B63\u9762",
    line: "\u76F4\u7DDA",
    around: "\u5468\u56F2"
  };
  var ATTRIBUTE_LABEL = {
    ground: "\u5730\u4E0A",
    air: "\u7A7A\u4E2D"
  };
  var ATTRIBUTE_ICON = {
    ground: "\u25B2",
    air: "\u2727"
  };
  var FACING_LABEL = {
    north: "\u5317\u9762",
    east: "\u6771\u9762",
    south: "\u5357\u9762",
    west: "\u897F\u9762"
  };
  var FACING_SHORT_LABEL = {
    north: "\u5317",
    east: "\u6771",
    south: "\u5357",
    west: "\u897F"
  };
  var FACING_CELLS = {
    north: [0, 1, 2],
    east: [2, 5, 8],
    south: [6, 7, 8],
    west: [0, 3, 6]
  };
  var INITIAL_BASE_DECK_SIZE = 12;
  var DRAFT_PICK_COUNT = 3;
  var INITIAL_TOTAL_DECK_SIZE = INITIAL_BASE_DECK_SIZE + DRAFT_PICK_COUNT;
  function getBoardRotationDeg(side, facing, verticalLayout = false) {
    if (!facing) return 0;
    if (verticalLayout) {
      if (side === "player") {
        switch (facing) {
          case "north":
            return 0;
          case "west":
            return 90;
          case "east":
            return -90;
          case "south":
            return 180;
        }
      } else {
        switch (facing) {
          case "south":
            return 0;
          case "east":
            return 90;
          case "west":
            return -90;
          case "north":
            return 180;
        }
      }
    }
    if (side === "player") {
      switch (facing) {
        case "east":
          return 0;
        case "north":
          return 90;
        case "south":
          return -90;
        case "west":
          return 180;
      }
    } else {
      switch (facing) {
        case "west":
          return 0;
        case "north":
          return -90;
        case "south":
          return 90;
        case "east":
          return -180;
      }
    }
  }
  function getOrderedFaceCells(side, facing) {
    if (side === "player") {
      switch (facing) {
        case "east":
          return [2, 5, 8];
        case "north":
          return [0, 1, 2];
        case "south":
          return [8, 7, 6];
        case "west":
          return [6, 3, 0];
      }
    } else {
      switch (facing) {
        case "west":
          return [0, 3, 6];
        case "north":
          return [2, 1, 0];
        case "south":
          return [6, 7, 8];
        case "east":
          return [8, 5, 2];
      }
    }
  }
  function getOpposingFaceCell(attackerSide, cellIndex, attackerFacing, defenderFacing) {
    const defenderSide = attackerSide === "player" ? "enemy" : "player";
    const attackerOrdered = getOrderedFaceCells(attackerSide, attackerFacing);
    const defenderOrdered = getOrderedFaceCells(defenderSide, defenderFacing);
    const slotIdx = attackerOrdered.indexOf(cellIndex);
    if (slotIdx === -1) return defenderOrdered[1];
    return defenderOrdered[slotIdx];
  }
  function getForwardLineCells(attackerSide, cellIndex, attackerFacing, defenderFacing) {
    const startCell = getOpposingFaceCell(attackerSide, cellIndex, attackerFacing, defenderFacing);
    let step = 0;
    switch (defenderFacing) {
      case "north":
        step = 3;
        break;
      case "south":
        step = -3;
        break;
      case "west":
        step = 1;
        break;
      case "east":
        step = -1;
        break;
    }
    return [startCell, startCell + step, startCell + step * 2];
  }
  function getCardTraitBadges(c) {
    const list = [];
    if (c.firstStrike) {
      list.push({ text: "\u26A1\u5148\u5236", tipKey: "first_strike", cssClass: "pill-first-strike" });
    }
    if (c.armor && c.armor > 0) {
      list.push({ text: `\u{1F6E1}\u91CD\u88C5-${c.armor}`, tipKey: "heavy_armor", cssClass: "pill-armor" });
    }
    if (c.pierce) {
      list.push({ text: "\u27B6\u8CAB\u901A", tipKey: "pierce", cssClass: "pill-pierce" });
    }
    if (c.antiAirBonus && c.antiAirBonus > 2) {
      list.push({ text: `\u25CE\u5BFE\u7A7A+${c.antiAirBonus}`, tipKey: "anti_air", cssClass: "pill-trait" });
    } else if (c.antiAirBonus && c.antiAirBonus > 0 && c.attackType !== "ranged") {
      list.push({ text: `\u25CE\u5BFE\u7A7A+${c.antiAirBonus}`, tipKey: "anti_air", cssClass: "pill-trait" });
    }
    if (c.antiGroundBonus && c.antiGroundBonus > 0) {
      list.push({ text: `\u2756\u5BFE\u5730+${c.antiGroundBonus}`, tipKey: "anti_ground", cssClass: "pill-trait" });
    }
    if (c.adjacentBuff) {
      const parts = [];
      if (c.adjacentBuff.at) parts.push(`AT+${c.adjacentBuff.at}`);
      if (c.adjacentBuff.hp) parts.push(`HP+${c.adjacentBuff.hp}`);
      list.push({ text: `\u2727\u96A3\u63A5${parts.join("/")}`, tipKey: "adjacent_buff", cssClass: "pill-buff" });
    }
    if (c.onKillEffect) {
      const ok = c.onKillEffect;
      let label = "\u2605\u6483\u7834\u6642";
      if (ok.type === "gain_mana") label = `\u2605\u6483\u7834:\uFF7A\uFF7D\uFF84+${ok.amount}`;
      else if (ok.type === "heal_vehicle") label = `\u2605\u6483\u7834:\u56DE\u5FA9+${ok.amount}`;
      else if (ok.type === "damage_vehicle") label = `\u2605\u6483\u7834:\u8FFD\u6483${ok.amount}`;
      else if (ok.type === "buff_self_at") label = `\u2605\u6483\u7834:AT+${ok.amount}`;
      list.push({ text: label, tipKey: "on_kill", cssClass: "pill-onkill" });
    }
    return list;
  }
  var DEFAULT_VEHICLE_DEF = {
    id: "standard",
    name: "\u6C4E\u7528\u30D3\u30FC\u30AF\u30EB",
    shortName: "\u6C4E\u7528\u30B3\u30A2",
    badge: "AT2 / HP25 / \u80FD\u529B\u306A\u3057",
    shortBadge: "\u80FD\u529B\u306A\u3057",
    hp: 25,
    at: 2,
    icon: "vehicle",
    accent: "#e9c46a",
    merit: "\u6271\u3044\u3084\u3059\u3044\u6A19\u6E96\u30B9\u30DA\u30C3\u30AF\uFF08AT 2 / HP 25\uFF09",
    demerit: "\u7279\u6B8A\u80FD\u529B\u306A\u3057\uFF08\u7279\u6B8A\u30D3\u30FC\u30AF\u30EB5\u7A2E\u306F\u30C9\u30E9\u30D5\u30C8\u30E2\u30FC\u30C9\u5C02\u7528\uFF09",
    desc: "\u7279\u6B8A\u80FD\u529B\u3092\u6301\u305F\u306A\u3044\u6A19\u6E96\u306E\u6C4E\u7528\u30D3\u30FC\u30AF\u30EB\uFF08AT 2 / HP 25\uFF09\u3002\u6BCE\u30BF\u30FC\u30F3\u4EA4\u6226\u9762\u3078\u63F4\u8B77\u7832\u6483\u3092\u884C\u3046\u3002"
  };
  var VEHICLE_DEFS = [
    {
      id: "heavy",
      name: "\u91CD\u88C5\u7532\u8981\u585E",
      shortName: "\u91CD\u88C5\u7532\u8981\u585E",
      badge: "HP45\u30FB\u91CD\u88C5-1 / \u6700\u5927\uFF7A\uFF7D\uFF84-1",
      shortBadge: "\u{1F6E1}\u91CD\u88C5-1",
      hp: 45,
      at: 3,
      armor: 1,
      maxCostDelta: -1,
      icon: "vehicle_heavy",
      accent: "#f0b86e",
      merit: "\u521D\u671FHP45 \uFF06 \u81EA\u8EAB\u306B\u88AB\u30C0\u30E1\u30FC\u30B8-1\u300C\u91CD\u88C5\u300D",
      demerit: "\u6700\u5927\u30B3\u30B9\u30C8\u4E0A\u9650\u304C1\u4F4E\u3044\uFF08\u4E0A\u96507\uFF09",
      desc: "\u521D\u671FHP45\u3068\u300C\u91CD\u88C5-1\u300D\u3067\u5727\u5012\u7684\u8010\u4E45\u3092\u8A87\u308B\u8981\u585E\u3002\u305F\u3060\u3057\u6700\u5927\u30B3\u30B9\u30C8\u4E0A\u9650\u304C7\uFF08-1\uFF09\u306B\u5236\u9650\u3055\u308C\u308B\u6301\u4E45\u6226\u7279\u5316\u578B\u3002"
    },
    {
      id: "support",
      name: "\u8056\u57DF\u306E\u796D\u58C7",
      shortName: "\u8056\u57DF\u796D\u58C7",
      badge: "\u6BCET\u96A3\u63A5\u56DE\u5FA9+2 / AT0",
      shortBadge: "\u2726\u56DE\u5FA9+2",
      hp: 30,
      at: 0,
      healAdjacent: 2,
      icon: "vehicle_support",
      accent: "#5ce6a0",
      merit: "\u6BCE\u30BF\u30FC\u30F3\u7D42\u4E86\u6642\u306B\u5468\u56F2\u5473\u65B9\u5168\u54E1\u306EHP\u30922\u56DE\u5FA9",
      demerit: "\u30D3\u30FC\u30AF\u30EB\u81EA\u4F53\u306E\u653B\u6483\u30FB\u53CD\u6483\u529B\u304C0",
      desc: "\u6BCE\u30BF\u30FC\u30F3\u7D42\u4E86\u6642\u306B\u96A3\u63A5\u3059\u308B\u5473\u65B9\u5168\u54E1\u306EHP\u30922\u56DE\u5FA9\u3059\u308B\u652F\u63F4\u578B\u3002\u81EA\u8EAB\u306F\u653B\u6483\u529B0\u306E\u305F\u3081\u30E6\u30CB\u30C3\u30C8\u306E\u7DAD\u6301\u529B\u304C\u9375\u3068\u306A\u308B\u3002"
    },
    {
      id: "armed",
      name: "\u7D05\u84EE\u306E\u7A81\u6483\u6226\u8ECA",
      shortName: "\u7D05\u84EE\u6226\u8ECA",
      badge: "AT4\u30FB\u26A1\u5148\u5236 / HP20",
      shortBadge: "\u26A1\u5148\u5236AT4",
      hp: 20,
      at: 4,
      firstStrike: true,
      icon: "vehicle_armed",
      accent: "#ff7b6b",
      merit: "\u81EA\u8EAB\u304CAT4\u30FB\u26A1\u5148\u5236\u3092\u6301\u3061\u4EA4\u6226\u9762\u3078\u5148\u5236\u7832\u6483",
      demerit: "\u521D\u671FHP20\u3068\u975E\u5E38\u306B\u8106\u3044",
      desc: "\u30D3\u30FC\u30AF\u30EB\u81EA\u4F53\u304CAT4\u3068\u300C\u5148\u5236\u300D\u3092\u6301\u3061\u3001\u6575\u3088\u308A\u5148\u306B\u4EA4\u6226\u9762\u3092\u713C\u304D\u6255\u3046\u8D85\u653B\u6483\u578B\u3002\u521D\u671FHP20\u3068\u8106\u3044\u305F\u3081\u77ED\u671F\u6C7A\u6226\u3092\u72D9\u3048\u3002"
    },
    {
      id: "command",
      name: "\u9B54\u5C0E\u53F8\u4EE4\u8266",
      shortName: "\u9B54\u5C0E\u53F8\u4EE4\u8266",
      badge: "\u958B\u59CB&\u4E0A\u9650\uFF7A\uFF7D\uFF84+1 / HP22\u30FB\u6D88\u53BBHP2",
      shortBadge: "\uFF7A\uFF7D\uFF84+1",
      hp: 22,
      at: 3,
      startCostDelta: 1,
      maxCostDelta: 1,
      dismissHpCost: 2,
      icon: "vehicle_command",
      accent: "#5cd6ff",
      merit: "\u6BCE\u30BF\u30FC\u30F3\u958B\u59CB\u30B3\u30B9\u30C8\uFF06\u6700\u5927\u30B3\u30B9\u30C8\u4E0A\u9650\u304C+1\uFF084\u301C9\uFF09",
      demerit: "\u521D\u671FHP22 \uFF06 \u5F37\u5236\u6D88\u53BB\u306EHP\u4EE3\u511F\u304C2\u306B\u5897\u52A0",
      desc: "\u6BCE\u30BF\u30FC\u30F3\u306E\u958B\u59CB\u30FB\u6700\u5927\u30B3\u30B9\u30C8\u304C+1\u3055\u308C\u308B\u5927\u578B\u52A0\u901F\u578B\u3002\u305F\u3060\u3057\u521D\u671FHP22\u3068\u4F4E\u304F\u3001\u30E6\u30CB\u30C3\u30C8\u5F37\u5236\u6D88\u53BB\u306E\u4EE3\u511F\u3082HP2\u306B\u5897\u3048\u308B\u3002"
    },
    {
      id: "carrier",
      name: "\u5929\u7A7A\u6BCD\u8266",
      shortName: "\u5929\u7A7A\u6BCD\u8266",
      badge: "\u7A7A\u4E2D\uFF7A\uFF7D\uFF84-1&AT+1 / \u5730\u4E0AAT-1",
      shortBadge: "\u2727\u7A7A\u7279\u5316",
      hp: 30,
      at: 3,
      airCostDelta: -1,
      airAtDelta: 1,
      groundAtDelta: -1,
      icon: "vehicle_carrier",
      accent: "#c78dff",
      merit: "\u5473\u65B9\u300C\u7A7A\u4E2D\u300D\u30E6\u30CB\u30C3\u30C8\u306E\u30B3\u30B9\u30C8-1\uFF08\u6700\u4F4E1\uFF09\uFF06AT+1",
      demerit: "\u5473\u65B9\u300C\u5730\u4E0A\u300D\u30E6\u30CB\u30C3\u30C8\u306EAT\u304C-1\u3055\u308C\u308B\uFF08\u6700\u4F4E1\uFF09",
      desc: "\u5473\u65B9\u306E\u300C\u7A7A\u4E2D\u300D\u30E6\u30CB\u30C3\u30C8\u3092\u30B3\u30B9\u30C8-1\u30FBAT+1\u3067\u5927\u5E45\u5F37\u5316\u3059\u308B\u7A7A\u6226\u7279\u5316\u6BCD\u8266\u3002\u4EE3\u308F\u308A\u306B\u300C\u5730\u4E0A\u300D\u30E6\u30CB\u30C3\u30C8\u306EAT\u304C-1\u3055\u308C\u308B\u3002"
    }
  ];
  function getVehicleDefById(id) {
    return VEHICLE_DEFS.find((v) => v.id === id) ?? DEFAULT_VEHICLE_DEF;
  }
  function getRandomVehicleDef() {
    return VEHICLE_DEFS[Math.floor(Math.random() * VEHICLE_DEFS.length)];
  }
  function getEffectiveCardCostForVehicle(card, veh) {
    let cost = card.cost;
    if (card.attribute === "air" && veh.airCostDelta) {
      cost = Math.max(1, cost + veh.airCostDelta);
    }
    return cost;
  }
  function getEffectiveCardAtForVehicle(card, veh) {
    let at = card.at;
    if (card.attribute === "air" && veh.airAtDelta) {
      at += veh.airAtDelta;
    } else if (card.attribute === "ground" && veh.groundAtDelta) {
      at = Math.max(1, at + veh.groundAtDelta);
    }
    return at;
  }
  function buildVehicleCardDef(v, side) {
    const prefix = side === "player" ? "\u81EA\u8ECD" : "\u6575\u8ECD";
    return {
      id: `${side}_vehicle_${v.id}`,
      name: v.name,
      shortName: v.shortName,
      cost: 0,
      at: v.at,
      hp: v.hp,
      armor: v.armor,
      firstStrike: v.firstStrike,
      attackType: "aoe",
      attackRange: "around",
      attribute: "ground",
      icon: v.icon,
      desc: `${prefix}\u4E2D\u592E\u8981\u585E\u3010${v.badge}\u3011\uFF1A${v.desc}`
    };
  }
  var PLAYER_VEHICLE_DEF = buildVehicleCardDef(DEFAULT_VEHICLE_DEF, "player");
  var ENEMY_VEHICLE_DEF = buildVehicleCardDef(DEFAULT_VEHICLE_DEF, "enemy");
  function renderCardSvgIcon(icon) {
    switch (icon) {
      case "knight":
        return `<svg viewBox="0 0 48 48" class="card-svg-icon" aria-hidden="true">
        <path d="M24 6 L38 12 V24 C38 33 31 39 24 43 C17 39 10 33 10 24 V12 Z" fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-width="2.6"/>
        <path d="M24 12 V34 M16 22 H32" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>
      </svg>`;
      case "assassin":
        return `<svg viewBox="0 0 48 48" class="card-svg-icon" aria-hidden="true">
        <path d="M12 36 L36 10 L32 22 L22 32 Z" fill="currentColor" fill-opacity="0.28" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"/>
        <path d="M10 14 L22 26 M26 22 L38 34" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/>
        <circle cx="13" cy="35" r="2.5" fill="currentColor"/>
      </svg>`;
      case "fairy":
        return `<svg viewBox="0 0 48 48" class="card-svg-icon" aria-hidden="true">
        <path d="M24 22 C16 10 6 12 8 22 C10 29 18 28 24 25 C30 28 38 29 40 22 C42 12 32 10 24 22 Z" fill="currentColor" fill-opacity="0.26" stroke="currentColor" stroke-width="2.3"/>
        <path d="M24 25 C18 32 13 38 18 40 C22 41 24 34 24 30 C24 34 26 41 30 40 C35 38 30 32 24 25 Z" fill="currentColor" fill-opacity="0.2" stroke="currentColor" stroke-width="2"/>
        <circle cx="24" cy="18" r="3" fill="currentColor"/>
      </svg>`;
      case "shield":
        return `<svg viewBox="0 0 48 48" class="card-svg-icon" aria-hidden="true">
        <path d="M10 10 H38 V26 C38 35 24 42 24 42 C24 42 10 35 10 26 Z" fill="currentColor" fill-opacity="0.28" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/>
        <rect x="19" y="16" width="10" height="14" rx="2" fill="currentColor" fill-opacity="0.55" stroke="currentColor" stroke-width="2"/>
      </svg>`;
      case "crusader":
        return `<svg viewBox="0 0 48 48" class="card-svg-icon" aria-hidden="true">
        <path d="M13 14 C13 8 35 8 35 14 V30 C35 37 24 42 24 42 C24 42 13 37 13 30 Z" fill="currentColor" fill-opacity="0.24" stroke="currentColor" stroke-width="2.8"/>
        <path d="M14 21 H34 M24 12 V36" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>
        <path d="M18 16 H30" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      </svg>`;
      case "lancer":
        return `<svg viewBox="0 0 48 48" class="card-svg-icon" aria-hidden="true">
        <path d="M10 38 L34 14" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/>
        <path d="M39 9 L35 22 L26 13 Z" fill="currentColor"/>
        <path d="M16 26 L22 32" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>
      </svg>`;
      case "archer":
        return `<svg viewBox="0 0 48 48" class="card-svg-icon" aria-hidden="true">
        <path d="M16 10 C32 14 32 34 16 38" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/>
        <line x1="16" y1="10" x2="16" y2="38" stroke="currentColor" stroke-width="1.6" stroke-dasharray="3 2"/>
        <line x1="12" y1="24" x2="38" y2="24" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/>
        <polygon points="41,24 33,19 33,29" fill="currentColor"/>
      </svg>`;
      case "sniper":
        return `<svg viewBox="0 0 48 48" class="card-svg-icon" aria-hidden="true">
        <circle cx="24" cy="24" r="14" fill="currentColor" fill-opacity="0.14" stroke="currentColor" stroke-width="2.4"/>
        <circle cx="24" cy="24" r="5" fill="none" stroke="currentColor" stroke-width="2.2"/>
        <path d="M24 5 V15 M24 33 V43 M5 24 H15 M33 24 H43" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>
      </svg>`;
      case "ballista":
        return `<svg viewBox="0 0 48 48" class="card-svg-icon" aria-hidden="true">
        <path d="M9 28 L24 14 L39 28" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
        <line x1="24" y1="8" x2="24" y2="40" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>
        <polygon points="24,5 18,15 30,15" fill="currentColor"/>
        <path d="M13 38 L24 32 L35 38" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>
      </svg>`;
      case "cannon":
        return `<svg viewBox="0 0 48 48" class="card-svg-icon" aria-hidden="true">
        <path d="M10 28 L30 14 L37 22 L17 36 Z" fill="currentColor" fill-opacity="0.28" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"/>
        <circle cx="17" cy="35" r="5" fill="currentColor" fill-opacity="0.3" stroke="currentColor" stroke-width="2.4"/>
        <circle cx="38" cy="12" r="4" fill="currentColor"/>
      </svg>`;
      case "mage":
        return `<svg viewBox="0 0 48 48" class="card-svg-icon" aria-hidden="true">
        <circle cx="24" cy="24" r="14" fill="currentColor" fill-opacity="0.16" stroke="currentColor" stroke-width="2.2" stroke-dasharray="5 3"/>
        <polygon points="24,8 28,20 40,24 28,28 24,40 20,28 8,24 20,20" fill="currentColor"/>
      </svg>`;
      case "sage":
        return `<svg viewBox="0 0 48 48" class="card-svg-icon" aria-hidden="true">
        <polygon points="24,6 40,34 8,34" fill="currentColor" fill-opacity="0.16" stroke="currentColor" stroke-width="2.2"/>
        <polygon points="24,42 40,14 8,14" fill="currentColor" fill-opacity="0.16" stroke="currentColor" stroke-width="2.2"/>
        <circle cx="24" cy="24" r="5" fill="currentColor"/>
      </svg>`;
      case "griffin":
        return `<svg viewBox="0 0 48 48" class="card-svg-icon" aria-hidden="true">
        <path d="M8 28 C12 16 20 12 24 20 C28 12 36 16 40 28 C33 25 28 28 24 34 C20 28 15 25 8 28 Z" fill="currentColor" fill-opacity="0.28" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"/>
        <circle cx="24" cy="15" r="3.5" fill="currentColor"/>
      </svg>`;
      case "wyvern":
        return `<svg viewBox="0 0 48 48" class="card-svg-icon" aria-hidden="true">
        <path d="M6 22 L18 12 L24 22 L30 12 L42 22 L32 32 L24 26 L16 32 Z" fill="currentColor" fill-opacity="0.25" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/>
        <path d="M26 24 L20 33 H26 L22 42" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>`;
      case "valkyrie":
        return `<svg viewBox="0 0 48 48" class="card-svg-icon" aria-hidden="true">
        <path d="M10 18 L24 26 L38 18 L34 30 L24 24 L14 30 Z" fill="currentColor" fill-opacity="0.25" stroke="currentColor" stroke-width="2.3" stroke-linejoin="round"/>
        <path d="M24 8 V38 M18 16 H30" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/>
      </svg>`;
      case "golem":
        return `<svg viewBox="0 0 48 48" class="card-svg-icon" aria-hidden="true">
        <polygon points="24,7 38,15 38,33 24,41 10,33 10,15" fill="currentColor" fill-opacity="0.24" stroke="currentColor" stroke-width="2.8" stroke-linejoin="round"/>
        <rect x="18" y="18" width="12" height="12" rx="2" fill="currentColor"/>
      </svg>`;
      case "axe":
        return `<svg viewBox="0 0 48 48" class="card-svg-icon" aria-hidden="true">
        <line x1="24" y1="8" x2="24" y2="42" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/>
        <path d="M24 14 C32 10 40 12 40 20 C40 26 32 28 24 24 C16 28 8 26 8 20 C8 12 16 10 24 14 Z" fill="currentColor" fill-opacity="0.3" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"/>
      </svg>`;
      case "phoenix":
        return `<svg viewBox="0 0 48 48" class="card-svg-icon" aria-hidden="true">
        <path d="M24 7 C28 14 38 14 41 24 C34 24 31 29 24 38 C17 29 14 24 7 24 C10 14 20 14 24 7 Z" fill="currentColor" fill-opacity="0.28" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/>
        <path d="M24 14 L27 23 L24 31 L21 23 Z" fill="currentColor"/>
      </svg>`;
      case "dragon_knight":
        return `<svg viewBox="0 0 48 48" class="card-svg-icon" aria-hidden="true">
        <path d="M7 26 L18 11 L24 19 L30 11 L41 26 L31 28 L24 23 L17 28 Z" fill="currentColor" fill-opacity="0.26" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/>
        <path d="M12 40 L38 10" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/>
        <polygon points="41,7 37,19 29,11" fill="currentColor"/>
      </svg>`;
      case "siege_golem":
        return `<svg viewBox="0 0 48 48" class="card-svg-icon" aria-hidden="true">
        <polygon points="24,4 42,13 42,33 24,44 6,33 6,13" fill="currentColor" fill-opacity="0.24" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/>
        <path d="M14 17 H34 V31 H14 Z" fill="currentColor" fill-opacity="0.36" stroke="currentColor" stroke-width="2.4"/>
        <path d="M18 24 H30 M24 18 V30" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/>
      </svg>`;
      case "blade_saint":
        return `<svg viewBox="0 0 48 48" class="card-svg-icon" aria-hidden="true">
        <path d="M9 39 L37 9" stroke="currentColor" stroke-width="3.4" stroke-linecap="round"/>
        <path d="M20 8 C30 12 36 18 40 28" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-dasharray="4 3"/>
        <path d="M13 28 L20 35" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>
        <polygon points="40,6 37,16 30,9" fill="currentColor"/>
      </svg>`;
      case "sky_lord":
        return `<svg viewBox="0 0 48 48" class="card-svg-icon" aria-hidden="true">
        <path d="M5 25 C11 12 19 10 24 18 C29 10 37 12 43 25 C35 23 30 28 24 38 C18 28 13 23 5 25 Z" fill="currentColor" fill-opacity="0.3" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"/>
        <polygon points="24,6 28,14 24,18 20,14" fill="currentColor"/>
        <path d="M16 14 L24 9 L32 14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>
      </svg>`;
      case "archmage":
        return `<svg viewBox="0 0 48 48" class="card-svg-icon" aria-hidden="true">
        <circle cx="24" cy="24" r="17" fill="currentColor" fill-opacity="0.14" stroke="currentColor" stroke-width="2.2" stroke-dasharray="5 3"/>
        <polygon points="24,5 29,18 43,24 29,30 24,43 19,30 5,24 19,18" fill="currentColor" fill-opacity="0.38" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/>
        <circle cx="24" cy="24" r="4.5" fill="currentColor"/>
      </svg>`;
      case "ancient_dragon":
        return `<svg viewBox="0 0 48 48" class="card-svg-icon" aria-hidden="true">
        <path d="M4 21 L16 8 L24 18 L32 8 L44 21 L35 33 L24 27 L13 33 Z" fill="currentColor" fill-opacity="0.32" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"/>
        <path d="M18 14 L24 24 L30 14 M24 24 L20 35 H28 L24 43" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="24" cy="18" r="3" fill="currentColor"/>
      </svg>`;
      case "mythic_titan":
        return `<svg viewBox="0 0 48 48" class="card-svg-icon" aria-hidden="true">
        <polygon points="24,4 39,12 43,28 33,42 15,42 5,28 9,12" fill="currentColor" fill-opacity="0.26" stroke="currentColor" stroke-width="2.8" stroke-linejoin="round"/>
        <polygon points="24,11 33,20 24,35 15,20" fill="currentColor" fill-opacity="0.48" stroke="currentColor" stroke-width="2.2"/>
        <circle cx="24" cy="21" r="3.5" fill="currentColor"/>
      </svg>`;
      case "vehicle_heavy":
        return `<svg viewBox="0 0 48 48" class="card-svg-icon" aria-hidden="true">
        <polygon points="24,5 41,13 41,31 24,43 7,31 7,13" fill="currentColor" fill-opacity="0.26" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/>
        <polygon points="24,12 34,17 34,28 24,35 14,28 14,17" fill="currentColor" fill-opacity="0.35" stroke="currentColor" stroke-width="2"/>
        <path d="M24 16 V30 M18 22 H30" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/>
      </svg>`;
      case "vehicle_support":
        return `<svg viewBox="0 0 48 48" class="card-svg-icon" aria-hidden="true">
        <circle cx="24" cy="24" r="17" fill="currentColor" fill-opacity="0.2" stroke="currentColor" stroke-width="2.6"/>
        <path d="M20 12 H28 V20 H36 V28 H28 V36 H20 V28 H12 V20 H20 Z" fill="currentColor" fill-opacity="0.55" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>
      </svg>`;
      case "vehicle_armed":
        return `<svg viewBox="0 0 48 48" class="card-svg-icon" aria-hidden="true">
        <polygon points="24,6 40,16 36,36 12,36 8,16" fill="currentColor" fill-opacity="0.24" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"/>
        <path d="M13 13 L35 35 M35 13 L13 35" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>
        <circle cx="24" cy="24" r="5" fill="currentColor"/>
      </svg>`;
      case "vehicle_command":
        return `<svg viewBox="0 0 48 48" class="card-svg-icon" aria-hidden="true">
        <polygon points="24,5 30,17 43,19 33,28 36,41 24,34 12,41 15,28 5,19 18,17" fill="currentColor" fill-opacity="0.26" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/>
        <circle cx="24" cy="24" r="5.5" fill="currentColor"/>
      </svg>`;
      case "vehicle_carrier":
        return `<svg viewBox="0 0 48 48" class="card-svg-icon" aria-hidden="true">
        <path d="M6 26 L18 14 L24 20 L30 14 L42 26 L34 34 L24 28 L14 34 Z" fill="currentColor" fill-opacity="0.28" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"/>
        <path d="M24 8 V38 M17 14 L24 8 L31 14" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>`;
      case "vehicle":
      default:
        return `<svg viewBox="0 0 48 48" class="card-svg-icon" aria-hidden="true">
        <polygon points="24,5 41,14 41,34 24,43 7,34 7,14" fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-width="2.8" stroke-linejoin="round"/>
        <circle cx="24" cy="24" r="9" fill="currentColor" fill-opacity="0.35" stroke="currentColor" stroke-width="2.5"/>
        <circle cx="24" cy="24" r="4" fill="currentColor"/>
      </svg>`;
    }
  }
  var CARD_POOL = [
    // ==================== COST 1 (6種) ====================
    {
      id: "vanguard_squire",
      name: "\u9B54\u5C0E\u5F93\u9A0E\u58EB",
      shortName: "\u9B54\u5C0E\u5F93\u58EB",
      cost: 1,
      at: 3,
      hp: 4,
      attackType: "melee",
      attackRange: "front",
      attribute: "ground",
      icon: "knight",
      desc: "\u8EFD\u91CF\u30B3\u30B9\u30C8\u3067\u5C55\u958B\u3067\u304D\u308B\u524D\u885B\u5175\u3002\u5E8F\u76E4\u306E\u9762\u57CB\u3081\u3068\u6B63\u9762\u65AC\u6483\u306B\u6D3B\u8E8D\u3002"
    },
    {
      id: "shadow_scout",
      name: "\u5F71\u6B69\u304D\u306E\u65A5\u5019",
      shortName: "\u5F71\u65A5\u5019",
      cost: 1,
      at: 4,
      hp: 2,
      attackType: "melee",
      attackRange: "front",
      attribute: "ground",
      icon: "assassin",
      firstStrike: true,
      desc: "\u3010\u5148\u5236\u3011\u901A\u5E38\u30E6\u30CB\u30C3\u30C8\u3088\u308A\u5148\u306B\u653B\u6483\u3002\u4F4E\u8010\u4E45\u306A\u304C\u3089\u9AD8\u706B\u529B\u306E1\u30B3\u30B9\u30C8\u901F\u653B\u67A0\u3002"
    },
    {
      id: "wind_fairy",
      name: "\u75BE\u98A8\u306E\u5996\u7CBE\u65A5\u5019",
      shortName: "\u5996\u7CBE\u65A5\u5019",
      cost: 1,
      at: 2,
      hp: 3,
      attackType: "ranged",
      attackRange: "front",
      attribute: "air",
      icon: "fairy",
      firstStrike: true,
      desc: "\u3010\u5148\u5236\u3011\u901A\u5E38\u30E6\u30CB\u30C3\u30C8\u3088\u308A\u5148\u306B\u653B\u6483\u30021\u30B3\u30B9\u30C8\u306E\u8EFD\u91CF\u98DB\u884C\u5075\u5BDF\u3001\u5BFE\u7A7A+2\u3002"
    },
    {
      id: "rune_acolyte",
      name: "\u30EB\u30FC\u30F3\u898B\u7FD2\u3044\u50E7",
      shortName: "\u898B\u7FD2\u3044\u50E7",
      cost: 1,
      at: 2,
      hp: 4,
      attackType: "ranged",
      attackRange: "front",
      attribute: "ground",
      icon: "sage",
      adjacentBuff: { at: 1 },
      desc: "\u3010\u96A3\u63A5\u30D0\u30D5\u3011\u4E0A\u4E0B\u5DE6\u53F3\u306B\u96A3\u63A5\u3059\u308B\u5473\u65B9\u30E6\u30CB\u30C3\u30C8\u306EAT\u3092+1\u5F37\u5316\u3059\u308B\u8EFD\u91CF\u652F\u63F4\u8853\u5E2B\u3002"
    },
    {
      id: "moss_sentinel",
      name: "\u82D4\u3080\u3059\u5C0F\u76FE\u5175",
      shortName: "\u5C0F\u76FE\u5175",
      cost: 1,
      at: 1,
      hp: 6,
      attackType: "melee",
      attackRange: "front",
      attribute: "ground",
      icon: "shield",
      armor: 1,
      desc: "\u3010\u91CD\u88C5-1\u30111\u30B3\u30B9\u30C8\u3067\u7F6E\u3051\u308B\u5805\u7262\u306A\u76FE\u5F79\u3002\u88AB\u30C0\u30E1\u30FC\u30B8\u30921\u8EFD\u6E1B\u3057\u3066\u5E8F\u76E4\u3092\u5B88\u308B\u3002"
    },
    {
      id: "ember_imp",
      name: "\u71BE\u706B\u306E\u5C0F\u60AA\u9B54",
      shortName: "\u5C0F\u60AA\u9B54",
      cost: 1,
      at: 3,
      hp: 2,
      attackType: "ranged",
      attackRange: "front",
      attribute: "air",
      icon: "phoenix",
      onKillEffect: { type: "damage_vehicle", amount: 1 },
      desc: "\u3010\u6483\u7834\u6642\u3011\u6575\u3092\u6483\u7834\u3059\u308B\u3068\u6575\u30D3\u30FC\u30AF\u30EB\u3078\u8FFD\u52A0\u30671\u30C0\u30E1\u30FC\u30B8\u3092\u4E0E\u3048\u308B\u708E\u306E\u98DB\u884C\u5C0F\u9B3C\u3002"
    },
    // ==================== COST 2 (8種) ====================
    {
      id: "sky_scout",
      name: "\u84BC\u7FFC\u306E\u5075\u5BDF\u9A0E\u58EB",
      shortName: "\u5075\u5BDF\u9A0E\u58EB",
      cost: 2,
      at: 3,
      hp: 4,
      attackType: "ranged",
      attackRange: "front",
      attribute: "air",
      icon: "valkyrie",
      firstStrike: true,
      desc: "\u3010\u5148\u5236\u3011\u5730\u4E0A\u8FD1\u63A5\u3092\u56DE\u907F\u3059\u308B\u98DB\u884C\u5C04\u624B\u3002\u5BFE\u7A7A+2\u3067\u7A7A\u6226\u306E\u4E3B\u5C0E\u6A29\u3092\u63E1\u308B\u3002"
    },
    {
      id: "elven_archer",
      name: "\u7CBE\u970A\u306E\u5F13\u4F7F\u3044",
      shortName: "\u5F13\u4F7F\u3044",
      cost: 2,
      at: 3,
      hp: 4,
      attackType: "ranged",
      attackRange: "line",
      attribute: "ground",
      icon: "archer",
      desc: "\u3010\u76F4\u7DDA\u3011\u524D\u65B9\u76F4\u7DDA3\u30DE\u30B9\u3092\u4E00\u6589\u5C04\u6483\u3059\u308B\u9B54\u529B\u77E2\u3002\u4E2D\u592E\u5217\u306A\u3089\u30D3\u30FC\u30AF\u30EB\u306B\u3082\u547D\u4E2D\u3002\u5BFE\u7A7A+2\u3002"
    },
    {
      id: "iron_bastion",
      name: "\u9244\u58C1\u306E\u76FE\u5175",
      shortName: "\u9244\u58C1\u76FE\u5175",
      cost: 2,
      at: 2,
      hp: 8,
      attackType: "melee",
      attackRange: "front",
      attribute: "ground",
      icon: "shield",
      armor: 1,
      desc: "\u3010\u91CD\u88C5-1\u3011\u88AB\u30C0\u30E1\u30FC\u30B8\u30921\u8EFD\u6E1B\u3059\u308B\u91CD\u88C5\u76FE\u5175\u3002\u4F4E\u30B3\u30B9\u30C8\u3067\u4EA4\u6226\u9762\u3092\u5805\u5B88\u3059\u308B\u3002"
    },
    {
      id: "paladin_knight",
      name: "\u8056\u9A0E\u58EB\u30D1\u30E9\u30C7\u30A3\u30F3",
      shortName: "\u8056\u9A0E\u58EB",
      cost: 2,
      at: 4,
      hp: 7,
      attackType: "melee",
      attackRange: "front",
      attribute: "ground",
      icon: "knight",
      desc: "\u9AD8\u8010\u4E45\u306E\u524D\u885B\u306E\u8981\u3002\u4EA4\u6226\u9762\u306E\u76FE\u3068\u306A\u308A\u6575\u30D3\u30FC\u30AF\u30EB\u3078\u306E\u7A81\u7834\u3092\u9632\u3050\u3002"
    },
    {
      id: "pierce_fencer",
      name: "\u9280\u9583\u306E\u7D30\u5263\u58EB",
      shortName: "\u7D30\u5263\u58EB",
      cost: 2,
      at: 4,
      hp: 4,
      attackType: "melee",
      attackRange: "front",
      attribute: "ground",
      icon: "assassin",
      firstStrike: true,
      pierce: true,
      desc: "\u3010\u5148\u5236\u3011\u3010\u8CAB\u901A\u3011\u91CD\u88C5\u3092\u7121\u8996\u3057\u3001\u6483\u7834\u6642\u306E\u4F59\u5270\u30C0\u30E1\u30FC\u30B8\u3092\u6575\u30D3\u30FC\u30AF\u30EB\u3078\u8CAB\u901A\u3055\u305B\u308B\u5263\u58EB\u3002"
    },
    {
      id: "war_drummer",
      name: "\u6226\u9F13\u306E\u9F13\u821E\u5175",
      shortName: "\u9F13\u821E\u5175",
      cost: 2,
      at: 2,
      hp: 6,
      attackType: "melee",
      attackRange: "front",
      attribute: "ground",
      icon: "crusader",
      adjacentBuff: { at: 1 },
      desc: "\u3010\u96A3\u63A5\u30D0\u30D5\u3011\u4E0A\u4E0B\u5DE6\u53F3\u306E\u5473\u65B9\u30E6\u30CB\u30C3\u30C8\u306EAT\u3092+1\u3059\u308B\u6226\u5834\u306E\u9F13\u624B\u3002\u89D2\u4EE5\u5916\u306E\u8FBA\u30DE\u30B9\u304C\u5F37\u529B\u3002"
    },
    {
      id: "bounty_hunter",
      name: "\u8CDE\u91D1\u7A3C\u304E\u306E\u72E9\u4EBA",
      shortName: "\u8CDE\u91D1\u72E9\u4EBA",
      cost: 2,
      at: 4,
      hp: 4,
      attackType: "ranged",
      attackRange: "front",
      attribute: "ground",
      icon: "sniper",
      onKillEffect: { type: "gain_mana", amount: 1 },
      desc: "\u3010\u6483\u7834\u6642\u3011\u6575\u30E6\u30CB\u30C3\u30C8\u3092\u6483\u7834\u3059\u308B\u3068\u6B21\u30BF\u30FC\u30F3\u958B\u59CB\u6642\u306E\u30B3\u30B9\u30C8\u304C+1\u5897\u52A0\u3059\u308B\u72E9\u4EBA\u3002"
    },
    {
      id: "cloud_herald",
      name: "\u96F2\u6D77\u306E\u4F1D\u4EE4\u9CE5",
      shortName: "\u4F1D\u4EE4\u9CE5",
      cost: 2,
      at: 3,
      hp: 5,
      attackType: "melee",
      attackRange: "front",
      attribute: "air",
      icon: "griffin",
      adjacentBuff: { at: 1 },
      desc: "\u3010\u7A7A\u4E2D\u3011\u3010\u96A3\u63A5\u30D0\u30D5\u3011\u7A7A\u304B\u3089\u5473\u65B9\u3092\u9F13\u821E\u3057\u3001\u4E0A\u4E0B\u5DE6\u53F3\u306E\u96A3\u63A5\u5473\u65B9\u306EAT\u3092+1\u5F37\u5316\u3002"
    },
    // ==================== COST 3 (9種) ====================
    {
      id: "royal_lancer",
      name: "\u84BC\u7A79\u306E\u7ADC\u69CD\u5175",
      shortName: "\u7ADC\u69CD\u5175",
      cost: 3,
      at: 5,
      hp: 7,
      attackType: "melee",
      attackRange: "line",
      attribute: "ground",
      icon: "lancer",
      desc: "\u3010\u76F4\u7DDA\u3011\u524D\u65B9\u76F4\u7DDA3\u30DE\u30B9\u306E\u5730\u4E0A\u6575\u3092\u4E00\u6589\u306B\u7A7F\u3064\u9577\u69CD\u7A81\u6483\u3002\u4E2D\u592E\u5217\u306A\u3089\u30D3\u30FC\u30AF\u30EB\u306B\u3082\u547D\u4E2D\u3002"
    },
    {
      id: "flame_bomber",
      name: "\u7D05\u84EE\u306E\u9B54\u5C0E\u7832\u624B",
      shortName: "\u9B54\u5C0E\u7832\u624B",
      cost: 3,
      at: 4,
      hp: 4,
      attackType: "aoe",
      attackRange: "around",
      attribute: "ground",
      icon: "cannon",
      antiGroundBonus: 1,
      desc: "\u3010\u7BC4\u56F2\u3011\u3010\u5BFE\u5730+1\u3011\u4EA4\u6226\u9762\u5168\u4F53\u3078\u9B54\u5C0E\u7832\u5F3E\u3092\u6483\u3061\u8FBC\u3080\u3002\u5730\u4E0A\u6575\u306B\u5F37\u3044\u7832\u6483\u67A0\u3002"
    },
    {
      id: "sky_griffin",
      name: "\u5929\u7A7A\u306E\u30B0\u30EA\u30D5\u30A9\u30F3",
      shortName: "\u30B0\u30EA\u30D5\u30A9\u30F3",
      cost: 3,
      at: 5,
      hp: 5,
      attackType: "melee",
      attackRange: "front",
      attribute: "air",
      icon: "griffin",
      firstStrike: true,
      desc: "\u3010\u5148\u5236\u3011\u3010\u7A7A\u4E2D\u3011\u5730\u4E0A\u8FD1\u63A5\u3092\u53D7\u3051\u4ED8\u3051\u306A\u3044\u98DB\u884C\u9A0E\u5175\u3002\u5148\u5236\u306E\u4E00\u6483\u3067\u6575\u524D\u885B\u3092\u5D29\u3059\u3002"
    },
    {
      id: "celestial_valkyrie",
      name: "\u661F\u7FFC\u306E\u30F4\u30A1\u30EB\u30AD\u30EA\u30FC",
      shortName: "\u6226\u4E59\u5973",
      cost: 3,
      at: 4,
      hp: 5,
      attackType: "ranged",
      attackRange: "front",
      attribute: "air",
      icon: "valkyrie",
      desc: "\u7A7A\u4E2D\u304B\u3089\u9AD8\u7CBE\u5EA6\u306E\u9B54\u5C0E\u5F29\u3092\u653E\u3064\u3002\u5BFE\u7A7A+2\u306E\u5236\u7A7A\u30E6\u30CB\u30C3\u30C8\u3002"
    },
    {
      id: "flak_ballista",
      name: "\u5BFE\u7A7A\u9B54\u5C0E\u30D0\u30EA\u30B9\u30BF",
      shortName: "\u30D0\u30EA\u30B9\u30BF",
      cost: 3,
      at: 4,
      hp: 5,
      attackType: "ranged",
      attackRange: "front",
      attribute: "ground",
      icon: "ballista",
      antiAirBonus: 4,
      desc: "\u3010\u5BFE\u7A7A+4\u3011\u7A7A\u4E2D\u30E6\u30CB\u30C3\u30C8\u3092\u5FB9\u5E95\u6483\u589C\u3059\u308B\u5BFE\u7A7A\u7279\u5316\u5175\u5668\u3002"
    },
    {
      id: "earth_shaker",
      name: "\u5730\u88C2\u306E\u91CD\u65A7\u6226\u58EB",
      shortName: "\u91CD\u65A7\u6226\u58EB",
      cost: 3,
      at: 5,
      hp: 6,
      attackType: "melee",
      attackRange: "front",
      attribute: "ground",
      icon: "axe",
      antiGroundBonus: 2,
      pierce: true,
      desc: "\u3010\u8CAB\u901A\u3011\u3010\u5BFE\u5730+2\u3011\u91CD\u88C5\u3092\u7C89\u7815\u3057\u5730\u4E0A\u6575\u30FB\u30D3\u30FC\u30AF\u30EB\u306B\u5927\u6253\u6483\u3092\u4E0E\u3048\u308B\u6226\u65A7\u6226\u58EB\u3002"
    },
    {
      id: "sanctuary_cleric",
      name: "\u8056\u5802\u306E\u6CBB\u7652\u8853\u5E2B",
      shortName: "\u6CBB\u7652\u8853\u5E2B",
      cost: 3,
      at: 3,
      hp: 6,
      attackType: "ranged",
      attackRange: "front",
      attribute: "ground",
      icon: "sage",
      onKillEffect: { type: "heal_vehicle", amount: 2 },
      desc: "\u3010\u6483\u7834\u6642\u3011\u6575\u30E6\u30CB\u30C3\u30C8\u3092\u6483\u7834\u3059\u308B\u3068\u81EA\u8ECD\u30D3\u30FC\u30AF\u30EB\u306EHP\u30922\u56DE\u5FA9\u3059\u308B\u7948\u308A\u306E\u8853\u5E2B\u3002"
    },
    {
      id: "banner_captain",
      name: "\u9EC4\u91D1\u65D7\u306E\u6307\u63EE\u5B98",
      shortName: "\u6307\u63EE\u5B98",
      cost: 3,
      at: 3,
      hp: 7,
      attackType: "melee",
      attackRange: "front",
      attribute: "ground",
      icon: "knight",
      adjacentBuff: { at: 2 },
      rarity: "elite",
      desc: "\u3010\u96A3\u63A5\u30D0\u30D5\u3011\u4E0A\u4E0B\u5DE6\u53F3\u306B\u96A3\u63A5\u3059\u308B\u5473\u65B9\u30E6\u30CB\u30C3\u30C8\u306EAT\u3092+2\u3082\u5F15\u304D\u4E0A\u3052\u308B\u7CBE\u92ED\u6307\u63EE\u5B98\u3002"
    },
    {
      id: "frost_harpy",
      name: "\u6C37\u7FFC\u306E\u30CF\u30FC\u30D4\u30FC",
      shortName: "\u30CF\u30FC\u30D4\u30FC",
      cost: 3,
      at: 4,
      hp: 5,
      attackType: "aoe",
      attackRange: "around",
      attribute: "air",
      icon: "fairy",
      firstStrike: true,
      rarity: "elite",
      desc: "\u3010\u5148\u5236\u3011\u3010\u7A7A\u4E2D\u3011\u3010\u7BC4\u56F2\u3011\u51CD\u3066\u3064\u304F\u66B4\u98A8\u3067\u6575\u4EA4\u6226\u9762\u5168\u4F53\u3092\u6700\u901F\u3067\u8599\u304E\u6255\u3046\u602A\u9CE5\u3002"
    },
    // ==================== COST 4 (8種) ====================
    {
      id: "fortress_crusader",
      name: "\u92FC\u9244\u306E\u91CD\u88C5\u9A0E\u58EB",
      shortName: "\u91CD\u9A0E\u58EB",
      cost: 4,
      at: 5,
      hp: 10,
      attackType: "melee",
      attackRange: "front",
      attribute: "ground",
      icon: "crusader",
      armor: 1,
      rarity: "elite",
      desc: "\u3010\u91CD\u88C5-1\u3011\u88AB\u30C0\u30E1\u30FC\u30B8-1\u306E\u91CD\u93A7\u3092\u7E8F\u3046\u9244\u58C1\u306E\u9A0E\u58EB\u3002\u89D2\u30DE\u30B9\u914D\u7F6E\u30672\u9762\u3092\u540C\u6642\u9632\u885B\u3002"
    },
    {
      id: "arcane_mage",
      name: "\u7D05\u84EE\u306E\u9B54\u5C0E\u5E2B",
      shortName: "\u9B54\u5C0E\u5E2B",
      cost: 4,
      at: 4,
      hp: 5,
      attackType: "aoe",
      attackRange: "around",
      attribute: "ground",
      icon: "mage",
      desc: "\u3010\u7BC4\u56F2\u3011\u6575\u306E\u4EA4\u6226\u97623\u30DE\u30B9\u5168\u4F53\u3092\u696D\u706B\u3067\u713C\u304F\u3002\u5730\u4E0A\u30FB\u7A7A\u4E2D\u3092\u554F\u308F\u305A\u547D\u4E2D\u3002"
    },
    {
      id: "astral_sniper",
      name: "\u661F\u8A60\u307F\u306E\u72D9\u6483\u624B",
      shortName: "\u72D9\u6483\u624B",
      cost: 4,
      at: 6,
      hp: 5,
      attackType: "ranged",
      attackRange: "front",
      attribute: "ground",
      icon: "sniper",
      antiAirBonus: 3,
      pierce: true,
      rarity: "elite",
      desc: "\u3010\u8CAB\u901A\u3011\u3010\u5BFE\u7A7A+3\u3011\u91CD\u88C5\u3092\u7121\u8996\u3057\u3001\u6483\u7834\u6642\u306E\u4F59\u5270\u30C0\u30E1\u30FC\u30B8\u3092\u6575\u30D3\u30FC\u30AF\u30EB\u3078\u8CAB\u901A\u3055\u305B\u308B\u72D9\u6483\u624B\u3002"
    },
    {
      id: "storm_wyvern",
      name: "\u96F7\u9CF4\u306E\u30EF\u30A4\u30D0\u30FC\u30F3",
      shortName: "\u30EF\u30A4\u30D0\u30FC\u30F3",
      cost: 4,
      at: 4,
      hp: 7,
      attackType: "aoe",
      attackRange: "line",
      attribute: "air",
      icon: "wyvern",
      rarity: "elite",
      desc: "\u3010\u7A7A\u4E2D\u3011\u3010\u76F4\u7DDA\u3011\u524D\u65B9\u76F4\u7DDA3\u30DE\u30B9\u3078\u96F7\u6483\u30D6\u30EC\u30B9\u3092\u653E\u3064\u98DB\u7ADC\u3002\u5730\u4E0A\u30FB\u7A7A\u4E2D\u3092\u554F\u308F\u305A\u4E00\u6589\u653B\u6483\u3002"
    },
    {
      id: "vampire_duelist",
      name: "\u6DF1\u7D05\u306E\u8840\u5263\u58EB",
      shortName: "\u8840\u5263\u58EB",
      cost: 4,
      at: 6,
      hp: 6,
      attackType: "melee",
      attackRange: "front",
      attribute: "ground",
      icon: "blade_saint",
      firstStrike: true,
      onKillEffect: { type: "heal_vehicle", amount: 2 },
      rarity: "elite",
      desc: "\u3010\u5148\u5236\u3011\u3010\u6483\u7834\u6642\u3011\u6700\u901F\u306E\u5263\u9583\u3067\u6575\u3092\u65AC\u308A\u4F0F\u305B\u3001\u6483\u7834\u6642\u306B\u81EA\u8ECD\u30D3\u30FC\u30AF\u30EBHP\u30922\u56DE\u5FA9\u3002"
    },
    {
      id: "aegis_warden",
      name: "\u8056\u76FE\u306E\u5B88\u8B77\u8005",
      shortName: "\u5B88\u8B77\u8005",
      cost: 4,
      at: 3,
      hp: 10,
      attackType: "melee",
      attackRange: "front",
      attribute: "ground",
      icon: "shield",
      armor: 1,
      adjacentBuff: { hp: 2 },
      rarity: "elite",
      desc: "\u3010\u91CD\u88C5-1\u3011\u3010\u96A3\u63A5\u30D0\u30D5\u3011\u914D\u7F6E\u6642\u306B\u4E0A\u4E0B\u5DE6\u53F3\u306E\u5473\u65B9\u30E6\u30CB\u30C3\u30C8\u306E\u6700\u5927HP\u3068HP\u3092+2\u5F37\u5316\u3059\u308B\u5B88\u8B77\u8005\u3002"
    },
    {
      id: "gale_falconer",
      name: "\u70C8\u98A8\u306E\u9DF9\u5320",
      shortName: "\u70C8\u98A8\u9DF9\u5320",
      cost: 4,
      at: 5,
      hp: 6,
      attackType: "ranged",
      attackRange: "front",
      attribute: "air",
      icon: "archer",
      antiAirBonus: 3,
      onKillEffect: { type: "gain_mana", amount: 1 },
      rarity: "elite",
      desc: "\u3010\u7A7A\u4E2D\u3011\u3010\u5BFE\u7A7A+3\u3011\u3010\u6483\u7834\u6642\u3011\u6575\u3092\u6483\u589C\u3059\u308B\u3068\u6B21\u30BF\u30FC\u30F3\u306E\u30B3\u30B9\u30C8\u304C+1\u5897\u52A0\u3059\u308B\u5236\u7A7A\u72E9\u4EBA\u3002"
    },
    {
      id: "rune_breaker",
      name: "\u7834\u93A7\u306E\u30EB\u30FC\u30F3\u9A0E\u58EB",
      shortName: "\u7834\u93A7\u9A0E\u58EB",
      cost: 4,
      at: 6,
      hp: 7,
      attackType: "melee",
      attackRange: "front",
      attribute: "ground",
      icon: "axe",
      pierce: true,
      onKillEffect: { type: "buff_self_at", amount: 1 },
      rarity: "elite",
      desc: "\u3010\u8CAB\u901A\u3011\u3010\u6483\u7834\u6642\u3011\u91CD\u88C5\u3092\u7815\u304D\u3001\u6575\u3092\u6483\u7834\u3059\u308B\u305F\u3073\u306B\u81EA\u8EAB\u306EAT\u304C\u6C38\u7D9A+1\u3055\u308C\u308B\u6210\u9577\u9A0E\u58EB\u3002"
    },
    // ==================== COST 5 (7種) ====================
    {
      id: "runic_golem",
      name: "\u53E4\u4EE3\u30EB\u30FC\u30F3\u30B4\u30FC\u30EC\u30E0",
      shortName: "\u30B4\u30FC\u30EC\u30E0",
      cost: 5,
      at: 6,
      hp: 12,
      attackType: "aoe",
      attackRange: "around",
      attribute: "ground",
      icon: "golem",
      armor: 1,
      rarity: "elite",
      desc: "\u3010\u91CD\u88C5-1\u3011\u3010\u7BC4\u56F2\u3011\u88AB\u30C0\u30E1\u30FC\u30B8-1\u306E\u5727\u5012\u7684\u8010\u4E45\u3068\u3001\u4EA4\u6226\u9762\u5168\u4F53\u3078\u306E\u885D\u6483\u6CE2\u3092\u653E\u3064\u53E4\u4EE3\u5DE8\u5175\u3002"
    },
    {
      id: "cataclysm_sage",
      name: "\u7834\u6EC5\u306E\u8CE2\u8005",
      shortName: "\u7834\u6EC5\u8CE2\u8005",
      cost: 5,
      at: 6,
      hp: 6,
      attackType: "aoe",
      attackRange: "around",
      attribute: "ground",
      icon: "sage",
      rarity: "elite",
      desc: "\u3010\u7BC4\u56F2\u3011\u4EA4\u6226\u9762\u5168\u4F53\u3068\u30D3\u30FC\u30AF\u30EB\u3092\u5DFB\u304D\u8FBC\u3080\u7981\u546A\u306E\u4F7F\u3044\u624B\u3002"
    },
    {
      id: "solar_phoenix",
      name: "\u967D\u708E\u306E\u9CF3\u51F0\u9A0E\u58EB",
      shortName: "\u9CF3\u51F0\u9A0E\u58EB",
      cost: 5,
      at: 6,
      hp: 7,
      attackType: "aoe",
      attackRange: "around",
      attribute: "air",
      icon: "phoenix",
      antiGroundBonus: 2,
      rarity: "elite",
      desc: "\u3010\u7A7A\u4E2D\u3011\u3010\u7BC4\u56F2\u3011\u3010\u5BFE\u5730+2\u3011\u7A7A\u304B\u3089\u5730\u4E0A\u8ECD\u3092\u713C\u304D\u6255\u3046\u4F1D\u8AAC\u306E\u98DB\u7FD4\u4F53\u3002"
    },
    {
      id: "thunder_halberdier",
      name: "\u96F7\u69CD\u306E\u8FD1\u885B\u5C06\u8ECD",
      shortName: "\u96F7\u69CD\u5C06\u8ECD",
      cost: 5,
      at: 7,
      hp: 8,
      attackType: "melee",
      attackRange: "line",
      attribute: "ground",
      icon: "lancer",
      firstStrike: true,
      rarity: "elite",
      desc: "\u3010\u5148\u5236\u3011\u3010\u76F4\u7DDA\u3011\u96F7\u5149\u3092\u7E8F\u3046\u6700\u901F\u306E\u524D\u65B9\u76F4\u7DDA3\u30DE\u30B9\u69CD\u6483\u3002\u4E2D\u592E\u5217\u306A\u3089\u6575\u30D3\u30FC\u30AF\u30EB\u3082\u7A7F\u3064\u3002"
    },
    {
      id: "sky_admiral",
      name: "\u84BC\u5929\u306E\u8266\u968A\u63D0\u7763",
      shortName: "\u8266\u968A\u63D0\u7763",
      cost: 5,
      at: 5,
      hp: 9,
      attackType: "ranged",
      attackRange: "line",
      attribute: "air",
      icon: "valkyrie",
      adjacentBuff: { at: 2 },
      rarity: "elite",
      desc: "\u3010\u7A7A\u4E2D\u3011\u3010\u76F4\u7DDA\u3011\u3010\u96A3\u63A5\u30D0\u30D5\u3011\u524D\u65B9\u76F4\u7DDA3\u30DE\u30B9\u5C04\u6483\u3068\u96A3\u63A5\u5473\u65B9AT+2\u3092\u4F75\u305B\u6301\u3064\u7A7A\u6226\u8266\u968A\u306E\u6307\u63EE\u5B98\u3002"
    },
    {
      id: "obsidian_reaper",
      name: "\u9ED2\u66DC\u306E\u6B7B\u795E\u9A0E\u58EB",
      shortName: "\u6B7B\u795E\u9A0E\u58EB",
      cost: 5,
      at: 7,
      hp: 7,
      attackType: "melee",
      attackRange: "front",
      attribute: "ground",
      icon: "assassin",
      pierce: true,
      onKillEffect: { type: "damage_vehicle", amount: 2 },
      rarity: "elite",
      desc: "\u3010\u8CAB\u901A\u3011\u3010\u6483\u7834\u6642\u3011\u6575\u3092\u846C\u308B\u3068\u6575\u30D3\u30FC\u30AF\u30EB\u30782\u30C0\u30E1\u30FC\u30B8\u306E\u8FFD\u6483\u546A\u8A5B\u3092\u53E9\u304D\u8FBC\u3080\u6B7B\u795E\u3002"
    },
    {
      id: "flak_fortress",
      name: "\u5BFE\u7A7A\u8981\u585E\u7832\u53F0",
      shortName: "\u5BFE\u7A7A\u7832\u53F0",
      cost: 5,
      at: 5,
      hp: 11,
      attackType: "ranged",
      attackRange: "around",
      attribute: "ground",
      icon: "ballista",
      armor: 1,
      antiAirBonus: 4,
      rarity: "elite",
      desc: "\u3010\u91CD\u88C5-1\u3011\u3010\u5BFE\u7A7A+4\u3011\u4EA4\u6226\u9762\u5168\u4F53\u3078\u5BFE\u7A7A\u5F3E\u5E55\u3092\u6D74\u3073\u305B\u308B\u91CD\u88C5\u8FCE\u6483\u8981\u585E\u3002"
    },
    // ==================== COST 6 (5種) ====================
    {
      id: "azure_dragon_knight",
      name: "\u84BC\u7A79\u306E\u7ADC\u9A0E\u58EB",
      shortName: "\u7ADC\u9A0E\u58EB",
      cost: 6,
      at: 7,
      hp: 10,
      attackType: "melee",
      attackRange: "line",
      attribute: "air",
      icon: "dragon_knight",
      firstStrike: true,
      rarity: "legend",
      desc: "\u3010\u5148\u5236\u3011\u3010\u7A7A\u4E2D\u3011\u3010\u76F4\u7DDA\u3011\u7A7A\u3092\u99C6\u3051\u308B\u7ADC\u9A0E\u58EB\u3002\u6700\u901F\u306E\u7A81\u6483\u3067\u524D\u65B9\u76F4\u7DDA3\u30DE\u30B9\u3092\u4E00\u6589\u306B\u7A7F\u3064\u5207\u308A\u672D\u3002"
    },
    {
      id: "siege_colossus",
      name: "\u653B\u57CE\u30B4\u30FC\u30EC\u30E0",
      shortName: "\u653B\u57CE\u5DE8\u5175",
      cost: 6,
      at: 7,
      hp: 15,
      attackType: "aoe",
      attackRange: "around",
      attribute: "ground",
      icon: "siege_golem",
      armor: 2,
      antiGroundBonus: 2,
      rarity: "legend",
      desc: "\u3010\u91CD\u88C5-2\u3011\u3010\u7BC4\u56F2\u3011\u3010\u5BFE\u5730+2\u3011\u88AB\u30C0\u30E1\u30FC\u30B8\u30922\u8EFD\u6E1B\u3059\u308B\u653B\u57CE\u5DE8\u5175\u3002\u4EA4\u6226\u9762\u5168\u4F53\u3092\u7C89\u7815\u3002"
    },
    {
      id: "flash_blade_saint",
      name: "\u9583\u5149\u306E\u5263\u8056",
      shortName: "\u9583\u5149\u5263\u8056",
      cost: 6,
      at: 8,
      hp: 10,
      attackType: "melee",
      attackRange: "front",
      attribute: "ground",
      icon: "blade_saint",
      firstStrike: true,
      pierce: true,
      antiGroundBonus: 2,
      rarity: "legend",
      desc: "\u3010\u5148\u5236\u3011\u3010\u8CAB\u901A\u3011\u3010\u5BFE\u5730+2\u3011\u795E\u901F\u306E\u5263\u9583\u3067\u91CD\u88C5\u3092\u65AD\u3061\u5207\u308A\u3001\u4F59\u5270\u30C0\u30E1\u30FC\u30B8\u3092\u6575\u30D3\u30FC\u30AF\u30EB\u3078\u8CAB\u901A\u3055\u305B\u308B\u5263\u8056\u3002"
    },
    {
      id: "radiant_seraph",
      name: "\u71BE\u5929\u4F7F\u30BB\u30E9\u30D5\u30A3\u30E0",
      shortName: "\u71BE\u5929\u4F7F",
      cost: 6,
      at: 6,
      hp: 11,
      attackType: "aoe",
      attackRange: "around",
      attribute: "air",
      icon: "phoenix",
      adjacentBuff: { at: 2 },
      onKillEffect: { type: "heal_vehicle", amount: 3 },
      rarity: "legend",
      desc: "\u3010\u7A7A\u4E2D\u3011\u3010\u96A3\u63A5\u30D0\u30D5\u3011\u3010\u6483\u7834\u6642\u3011\u96A3\u63A5\u5473\u65B9AT+2\uFF06\u6575\u6483\u7834\u3067\u81EA\u8ECD\u30D3\u30FC\u30AF\u30EBHP\u30923\u56DE\u5FA9\u3059\u308B\u8056\u5929\u4F7F\u3002"
    },
    {
      id: "inferno_cannon",
      name: "\u696D\u706B\u306E\u9B54\u5C0E\u5DE8\u7832",
      shortName: "\u9B54\u5C0E\u5DE8\u7832",
      cost: 6,
      at: 8,
      hp: 9,
      attackType: "ranged",
      attackRange: "line",
      attribute: "ground",
      icon: "cannon",
      onKillEffect: { type: "damage_vehicle", amount: 2 },
      rarity: "legend",
      desc: "\u3010\u76F4\u7DDA\u3011\u3010\u6483\u7834\u6642\u3011\u524D\u65B9\u76F4\u7DDA3\u30DE\u30B9\u3092\u713C\u304D\u6255\u3046\u9B54\u5C0E\u5DE8\u7832\u3002\u6483\u7834\u3054\u3068\u306B\u6575\u30D3\u30FC\u30AF\u30EB\u30782\u8FFD\u6483\u3002"
    },
    // ==================== COST 7 (4種) ====================
    {
      id: "sky_overlord",
      name: "\u5929\u7A7A\u306E\u8987\u738B",
      shortName: "\u5929\u7A7A\u8987\u738B",
      cost: 7,
      at: 8,
      hp: 11,
      attackType: "aoe",
      attackRange: "around",
      attribute: "air",
      icon: "sky_lord",
      firstStrike: true,
      antiAirBonus: 3,
      rarity: "legend",
      desc: "\u3010\u5148\u5236\u3011\u3010\u7A7A\u4E2D\u3011\u3010\u7BC4\u56F2\u3011\u3010\u5BFE\u7A7A+3\u3011\u84BC\u7A79\u3092\u7D71\u3079\u308B\u8987\u738B\u3002\u6700\u901F\u306E\u70C8\u98A8\u3067\u4EA4\u6226\u9762\u5168\u4F53\u3092\u5236\u5727\u3002"
    },
    {
      id: "grand_archmage",
      name: "\u661F\u754C\u306E\u5927\u9B54\u5C0E\u5E2B",
      shortName: "\u5927\u9B54\u5C0E\u5E2B",
      cost: 7,
      at: 8,
      hp: 9,
      attackType: "aoe",
      attackRange: "around",
      attribute: "ground",
      icon: "archmage",
      antiAirBonus: 2,
      antiGroundBonus: 2,
      rarity: "legend",
      desc: "\u3010\u7BC4\u56F2\u3011\u3010\u5BFE\u7A7A+2\u3011\u3010\u5BFE\u5730+2\u3011\u661F\u8FB0\u306E\u7981\u546A\u3092\u64CD\u308B\u5927\u9B54\u5C0E\u5E2B\u3002\u5168\u5C5E\u6027\u306B\u7279\u52B9\u306E\u5E83\u57DF\u6BB2\u6EC5\u9B54\u6CD5\u3002"
    },
    {
      id: "immortal_paladin",
      name: "\u4E0D\u6EC5\u306E\u8056\u738B\u9A0E\u58EB",
      shortName: "\u8056\u738B\u9A0E\u58EB",
      cost: 7,
      at: 8,
      hp: 15,
      attackType: "melee",
      attackRange: "front",
      attribute: "ground",
      icon: "crusader",
      armor: 2,
      adjacentBuff: { at: 2 },
      rarity: "legend",
      desc: "\u3010\u91CD\u88C5-2\u3011\u3010\u96A3\u63A5\u30D0\u30D5\u3011\u4E0D\u843D\u306E\u8056\u93A7\u3068\u96A3\u63A5\u5473\u65B9AT+2\u306E\u5A01\u5149\u3067\u6226\u7DDA\u3092\u652F\u914D\u3059\u308B\u4F1D\u8AAC\u306E\u8056\u738B\u3002"
    },
    {
      id: "void_assassin",
      name: "\u865A\u7121\u306E\u5F71\u7687",
      shortName: "\u865A\u7121\u5F71\u7687",
      cost: 7,
      at: 9,
      hp: 9,
      attackType: "melee",
      attackRange: "front",
      attribute: "air",
      icon: "assassin",
      firstStrike: true,
      pierce: true,
      onKillEffect: { type: "gain_mana", amount: 1 },
      rarity: "legend",
      desc: "\u3010\u5148\u5236\u3011\u3010\u7A7A\u4E2D\u3011\u3010\u8CAB\u901A\u3011\u3010\u6483\u7834\u6642\u3011\u91CD\u88C5\u3092\u7121\u8996\u3059\u308B\u5FC5\u6BBA\u306E\u4E00\u9583\u3067\u4F59\u5270\u30C0\u30E1\u3092\u8CAB\u901A\u3002\u6483\u7834\u3067\u6B21\u30BF\u30FC\u30F3\u30B3\u30B9\u30C8+1\u3002"
    },
    // ==================== COST 8 (3種) ====================
    {
      id: "apocalypse_dragon",
      name: "\u7D42\u672B\u306E\u53E4\u9F8D",
      shortName: "\u7D42\u672B\u53E4\u9F8D",
      cost: 8,
      at: 10,
      hp: 14,
      attackType: "aoe",
      attackRange: "around",
      attribute: "air",
      icon: "ancient_dragon",
      firstStrike: true,
      armor: 1,
      rarity: "legend",
      desc: "\u3010\u5148\u5236\u3011\u3010\u7A7A\u4E2D\u3011\u3010\u7BC4\u56F2\u3011\u3010\u91CD\u88C5-1\u3011\u7D42\u672B\u3092\u544A\u3052\u308B\u53E4\u9F8D\u3002\u6700\u901F\u306E\u6EC5\u3073\u306E\u696D\u706B\u3067\u6575\u4EA4\u6226\u9762\u3092\u7126\u571F\u3068\u5316\u3059\u3002"
    },
    {
      id: "mythic_titan",
      name: "\u795E\u8A71\u306E\u5DE8\u795E",
      shortName: "\u795E\u8A71\u5DE8\u795E",
      cost: 8,
      at: 11,
      hp: 18,
      attackType: "ranged",
      attackRange: "line",
      attribute: "ground",
      icon: "mythic_titan",
      armor: 2,
      antiGroundBonus: 2,
      rarity: "legend",
      desc: "\u3010\u76F4\u7DDA\u3011\u3010\u91CD\u88C5-2\u3011\u3010\u5BFE\u5730+2\u3011\u795E\u4EE3\u3088\u308A\u8607\u308A\u3057\u5DE8\u795E\u3002\u5149\u6761\u7832\u3067\u524D\u65B9\u76F4\u7DDA3\u30DE\u30B9\u3092\u4E00\u6589\u306B\u6BB2\u6EC5\u3059\u308B\u3002"
    },
    {
      id: "celestial_emperor",
      name: "\u661F\u8FB0\u306E\u5275\u4E16\u7687\u5E1D",
      shortName: "\u5275\u4E16\u7687\u5E1D",
      cost: 8,
      at: 9,
      hp: 16,
      attackType: "aoe",
      attackRange: "around",
      attribute: "air",
      icon: "sky_lord",
      armor: 1,
      adjacentBuff: { at: 2 },
      onKillEffect: { type: "heal_vehicle", amount: 3 },
      rarity: "legend",
      desc: "\u3010\u7A7A\u4E2D\u3011\u3010\u7BC4\u56F2\u3011\u3010\u91CD\u88C5-1\u3011\u3010\u96A3\u63A5\u30D0\u30D5\u3011\u3010\u6483\u7834\u6642\u3011\u4E07\u8C61\u3092\u7D71\u3079\u308B\u7687\u5E1D\u3002\u5473\u65B9\u5F37\u5316\u30FB\u5E83\u57DF\u6BB2\u6EC5\u30FB\u30D3\u30FC\u30AF\u30EB\u56DE\u5FA9\u3092\u5168\u3066\u3053\u306A\u3059\u3002"
    }
  ];
  for (const card of CARD_POOL) {
    if (card.attackRange === "line" && card.pierce) {
      throw new Error(`Invalid card "${card.id}": attackRange 'line' and pierce cannot be combined.`);
    }
  }
  var HIGH_COST_CARDS = CARD_POOL.filter((c) => c.cost >= 6);
  function getCpuPoolForStage(stage) {
    const maxCost = stage <= 1 ? 5 : stage === 2 ? 6 : stage === 3 ? 7 : 8;
    return CARD_POOL.filter((c) => c.cost <= maxCost);
  }
  function buildStarterDeck() {
    const pickRandom = (cost, count, used2) => {
      const candidates = CARD_POOL.filter((c) => c.cost === cost && !used2.has(c.id));
      const shuffled = [...candidates].sort(() => Math.random() - 0.5);
      const picked = shuffled.slice(0, count);
      picked.forEach((c) => used2.add(c.id));
      return picked;
    };
    const used = /* @__PURE__ */ new Set();
    const deck = [
      ...pickRandom(1, 3, used),
      ...pickRandom(2, 3, used),
      ...pickRandom(3, 2, used),
      ...pickRandom(4, 2, used),
      ...pickRandom(5, 1, used),
      ...pickRandom(6, 1, used)
    ];
    return deck;
  }
  function getDraftChoices(excludeIds = /* @__PURE__ */ new Set()) {
    const available = CARD_POOL.filter((c) => !excludeIds.has(c.id));
    const pool = available.length >= 3 ? available : [...CARD_POOL];
    const shuffled = [...pool].sort(() => Math.random() - 0.5);
    return shuffled.slice(0, 3);
  }
  function getStageRewardChoices(stage) {
    const highPool = [...HIGH_COST_CARDS].sort(() => Math.random() - 0.5);
    const midPool = CARD_POOL.filter((c) => c.cost >= 3 && c.cost <= 5).sort(() => Math.random() - 0.5);
    const lowPool = CARD_POOL.filter((c) => c.cost <= 2).sort(() => Math.random() - 0.5);
    const picks = [];
    const usedIds = /* @__PURE__ */ new Set();
    const addFrom = (arr) => {
      const found = arr.find((c) => !usedIds.has(c.id));
      if (found) {
        usedIds.add(found.id);
        picks.push(found);
      }
    };
    addFrom(highPool);
    if (stage >= 2) {
      addFrom(highPool);
      addFrom(Math.random() < 0.7 ? midPool : lowPool);
    } else {
      addFrom(midPool);
      addFrom(Math.random() < 0.5 ? highPool : lowPool);
    }
    const allShuffled = [...CARD_POOL].sort(() => Math.random() - 0.5);
    while (picks.length < 3) {
      addFrom(allShuffled);
    }
    return picks;
  }

  // src/engine.ts
  var CENTER_CELL = 4;
  var MAX_TURNS = 15;
  var VEHICLE_MAX_HP = DEFAULT_VEHICLE_DEF.hp;
  var MAX_HAND_SIZE = 5;
  var MAX_MANA_CAP = 8;
  var STAGE_CLEAR_HEAL = 5;
  var STAGE_ENEMY_HP_STEP = 5;
  var ALL_FACINGS = ["north", "east", "south", "west"];
  var uidCounter = 1;
  function nextUid(prefix) {
    return `${prefix}_${uidCounter++}`;
  }
  function getOrthogonalNeighbors(cellIndex) {
    const row = Math.floor(cellIndex / 3);
    const col = cellIndex % 3;
    const neighbors = [];
    const dirs = [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1]
    ];
    for (const [dr, dc] of dirs) {
      const nr = row + dr;
      const nc = col + dc;
      if (nr >= 0 && nr < 3 && nc >= 0 && nc < 3) {
        const idx = nr * 3 + nc;
        if (idx !== CENTER_CELL) {
          neighbors.push(idx);
        }
      }
    }
    return neighbors;
  }
  function canHitTarget(attackerType, attackerAttr, targetAttr) {
    if (attackerType === "melee" && attackerAttr === "ground" && targetAttr === "air") {
      return false;
    }
    return true;
  }
  function computeDamage(attacker, target) {
    let dmg = attacker.at;
    const tags = [];
    if (target.attribute === "air") {
      const antiAir = attacker.antiAirBonus ?? (attacker.attackType === "ranged" ? 2 : 0);
      if (antiAir > 0) {
        dmg += antiAir;
        tags.push(`\u5BFE\u7A7A+${antiAir}`);
      }
    }
    if (target.attribute === "ground" && attacker.antiGroundBonus && attacker.antiGroundBonus > 0) {
      dmg += attacker.antiGroundBonus;
      tags.push(`\u5BFE\u5730+${attacker.antiGroundBonus}`);
    }
    if (target.armor && target.armor > 0) {
      if (attacker.pierce) {
        tags.push("\u8CAB\u901A!");
      } else {
        const reduced = Math.max(1, dmg - target.armor);
        if (reduced < dmg) {
          dmg = reduced;
          tags.push(`\u91CD\u88C5-${target.armor}`);
        }
      }
    }
    return { amount: Math.max(0, dmg), bonusText: tags.length > 0 ? tags.join("/") : void 0 };
  }
  function getFacesForCell(cell) {
    const faces = [];
    for (const dir of ALL_FACINGS) {
      if (FACING_CELLS[dir].includes(cell)) {
        faces.push(dir);
      }
    }
    return faces;
  }
  var GameEngine = class {
    screen = "title";
    phase = "deploy";
    stage = 1;
    stagesCleared = 0;
    turn = 1;
    totalRunTurns = 0;
    enemiesDefeated = 0;
    baseMaxMana = 3;
    mana = 3;
    maxMana = 3;
    playerNextTurnBonusMana = 0;
    score = 0;
    isQuickStartRun = false;
    playerVehicleDef = DEFAULT_VEHICLE_DEF;
    enemyVehicleDef = DEFAULT_VEHICLE_DEF;
    playerBoard = Array(9).fill(null);
    enemyBoard = Array(9).fill(null);
    playerFacing = null;
    enemyFacing = null;
    get currentFacing() {
      return this.playerFacing;
    }
    // Persistent gauntlet run deck & reward state
    runDeck = [];
    acquiredRewardCards = [];
    stageClearSummary = null;
    carriedPlayerHp = null;
    deck = [];
    hand = [];
    selectedHandIndex = null;
    hoveredPlayerCell = null;
    logs = [];
    logId = 1;
    // Per-turn vehicle HP tracking for end-of-turn summary log
    turnStartPlayerVehHp = VEHICLE_MAX_HP;
    turnStartEnemyVehHp = VEHICLE_MAX_HP;
    // Decisive attack tracking & final report
    lastEnemyVehicleHit = "\u4EA4\u6226\u306B\u3088\u308B\u7D2F\u7A4D\u30C0\u30E1\u30FC\u30B8";
    lastPlayerVehicleHit = "\u4EA4\u6226\u306B\u3088\u308B\u7D2F\u7A4D\u30C0\u30E1\u30FC\u30B8";
    matchReport = null;
    // Draft state
    draftStage = "vehicle";
    draftRound = 0;
    draftMaxRounds = 3;
    draftChoices = [];
    draftBonusCards = [];
    selectedDraftVehicle = DEFAULT_VEHICLE_DEF;
    draftSeenIds = /* @__PURE__ */ new Set();
    constructor() {
      this.initBoards();
    }
    getEffectiveCardCost(card, side = "player") {
      const veh = side === "player" ? this.playerVehicleDef : this.enemyVehicleDef;
      return getEffectiveCardCostForVehicle(card, veh);
    }
    getEffectiveCardAt(card, side = "player") {
      const veh = side === "player" ? this.playerVehicleDef : this.enemyVehicleDef;
      return getEffectiveCardAtForVehicle(card, veh);
    }
    getDismissHpCost() {
      return this.playerVehicleDef.dismissHpCost ?? 1;
    }
    getDeckRemainingCount() {
      return this.deck.length;
    }
    getDeckTotalCount() {
      return this.runDeck.length;
    }
    getEnemyVehicleScaledMaxHp() {
      return this.enemyVehicleDef.hp + Math.max(0, this.stage - 1) * STAGE_ENEMY_HP_STEP;
    }
    initBoards() {
      this.playerBoard = Array(9).fill(null);
      this.enemyBoard = Array(9).fill(null);
      const pDef = buildVehicleCardDef(this.playerVehicleDef, "player");
      const eDef = buildVehicleCardDef(this.enemyVehicleDef, "enemy");
      const pMaxHp = this.playerVehicleDef.hp;
      const pStartHp = this.carriedPlayerHp !== null ? Math.max(1, Math.min(pMaxHp, this.carriedPlayerHp)) : pMaxHp;
      const eMaxHp = this.getEnemyVehicleScaledMaxHp();
      const enemyVehAt = this.enemyVehicleDef.at === 0 ? 0 : this.enemyVehicleDef.at + (this.stage >= 4 ? 1 : 0);
      this.playerBoard[CENTER_CELL] = {
        uid: nextUid("p_veh"),
        def: pDef,
        side: "player",
        isVehicle: true,
        vehicleId: this.playerVehicleDef.id,
        vehicleDef: this.playerVehicleDef,
        cellIndex: CENTER_CELL,
        hp: pStartHp,
        maxHp: pMaxHp,
        at: this.playerVehicleDef.at,
        armor: this.playerVehicleDef.armor,
        firstStrike: this.playerVehicleDef.firstStrike,
        attackType: pDef.attackType,
        attackRange: pDef.attackRange,
        attribute: pDef.attribute
      };
      this.enemyBoard[CENTER_CELL] = {
        uid: nextUid("e_veh"),
        def: { ...eDef, hp: eMaxHp, at: enemyVehAt },
        side: "enemy",
        isVehicle: true,
        vehicleId: this.enemyVehicleDef.id,
        vehicleDef: this.enemyVehicleDef,
        cellIndex: CENTER_CELL,
        hp: eMaxHp,
        maxHp: eMaxHp,
        at: enemyVehAt,
        armor: this.enemyVehicleDef.armor,
        firstStrike: this.enemyVehicleDef.firstStrike,
        attackType: eDef.attackType,
        attackRange: eDef.attackRange,
        attribute: eDef.attribute
      };
    }
    syncBoardAuras(side) {
      const board = this.getBoard(side);
      const veh = side === "player" ? this.playerVehicleDef : this.enemyVehicleDef;
      for (let i = 0; i < 9; i++) {
        if (i === CENTER_CELL) continue;
        const unit = board[i];
        if (!unit || unit.isVehicle) continue;
        let auraAt = 0;
        for (const nIdx of getOrthogonalNeighbors(i)) {
          const neighbor = board[nIdx];
          if (neighbor && !neighbor.isVehicle && neighbor.hp > 0 && neighbor.adjacentBuff?.at) {
            auraAt += neighbor.adjacentBuff.at;
          }
        }
        const vehicleAdjustedAt = getEffectiveCardAtForVehicle(unit.def, veh);
        unit.baseAt = unit.def.at;
        unit.at = Math.max(1, vehicleAdjustedAt + (unit.permanentAtBonus ?? 0) + auraAt);
      }
    }
    getBoard(side) {
      return side === "player" ? this.playerBoard : this.enemyBoard;
    }
    getOppositeSide(side) {
      return side === "player" ? "enemy" : "player";
    }
    getPlayerVehicleHp() {
      return this.playerBoard[CENTER_CELL]?.hp ?? 0;
    }
    getPlayerVehicleMaxHp() {
      return this.playerBoard[CENTER_CELL]?.maxHp ?? this.playerVehicleDef.hp;
    }
    getEnemyVehicleHp() {
      return this.enemyBoard[CENTER_CELL]?.hp ?? 0;
    }
    getEnemyVehicleMaxHp() {
      return this.enemyBoard[CENTER_CELL]?.maxHp ?? this.getEnemyVehicleScaledMaxHp();
    }
    addLog(text, kind = "info") {
      this.logs.unshift({
        id: this.logId++,
        stage: this.stage,
        turn: this.turn,
        text,
        kind
      });
      if (this.logs.length > 600) {
        this.logs.length = 600;
      }
    }
    startDraft() {
      this.screen = "draft";
      this.draftStage = "vehicle";
      this.draftRound = 0;
      this.draftBonusCards = [];
      this.draftChoices = [];
      this.draftSeenIds.clear();
    }
    pickDraftVehicle(vehicleId) {
      if (this.screen !== "draft" || this.draftStage !== "vehicle") return;
      this.selectedDraftVehicle = getVehicleDefById(vehicleId);
      this.draftStage = "cards";
      this.draftRound = 1;
      this.draftChoices = getDraftChoices(this.draftSeenIds);
      this.draftChoices.forEach((c) => this.draftSeenIds.add(c.id));
    }
    pickDraftCard(index) {
      if (this.screen !== "draft" || this.draftStage !== "cards") return false;
      const card = this.draftChoices[index];
      if (!card) return false;
      this.draftBonusCards.push(card);
      if (this.draftRound >= this.draftMaxRounds) {
        this.startMatch([], {
          guaranteedOpeningHand: [...this.draftBonusCards],
          playerVehicle: this.selectedDraftVehicle,
          enemyVehicle: getRandomVehicleDef(),
          isQuickStart: false
        });
        return true;
      }
      this.draftRound += 1;
      this.draftChoices = getDraftChoices(this.draftSeenIds);
      this.draftChoices.forEach((c) => this.draftSeenIds.add(c.id));
      return false;
    }
    getSideMaxManaCap(side) {
      const veh = side === "player" ? this.playerVehicleDef : this.enemyVehicleDef;
      return MAX_MANA_CAP + (veh.maxCostDelta ?? 0);
    }
    getSideMaxMana(side) {
      const veh = side === "player" ? this.playerVehicleDef : this.enemyVehicleDef;
      const startDelta = veh.startCostDelta ?? 0;
      const cap = this.getSideMaxManaCap(side);
      return Math.min(cap, this.baseMaxMana + startDelta);
    }
    startMatch(bonusCards = [], options = {}) {
      this.stage = 1;
      this.stagesCleared = 0;
      this.totalRunTurns = 0;
      this.enemiesDefeated = 0;
      this.score = 0;
      this.logs = [];
      this.logId = 1;
      this.matchReport = null;
      this.stageClearSummary = null;
      this.acquiredRewardCards = [];
      this.carriedPlayerHp = null;
      this.playerNextTurnBonusMana = 0;
      const isQuick = options.isQuickStart ?? (!(options.guaranteedOpeningHand && options.guaranteedOpeningHand.length > 0) && !options.playerVehicle);
      this.isQuickStartRun = isQuick;
      this.playerVehicleDef = options.playerVehicle ?? (isQuick ? DEFAULT_VEHICLE_DEF : getRandomVehicleDef());
      this.enemyVehicleDef = options.enemyVehicle ?? (isQuick ? DEFAULT_VEHICLE_DEF : getRandomVehicleDef());
      const base12 = buildStarterDeck();
      let extraCards = [];
      if (options.guaranteedOpeningHand && options.guaranteedOpeningHand.length > 0) {
        extraCards = [...options.guaranteedOpeningHand];
      } else if (bonusCards.length > 0) {
        extraCards = [...bonusCards];
      }
      this.runDeck = [...base12, ...extraCards];
      this.setupStageBattle(options.guaranteedOpeningHand);
    }
    setupStageBattle(guaranteedOpeningHand, newlyAcquiredCard) {
      this.screen = "playing";
      this.phase = "deploy";
      this.turn = 1;
      this.baseMaxMana = 3;
      this.playerNextTurnBonusMana = 0;
      this.selectedHandIndex = null;
      this.hoveredPlayerCell = null;
      this.playerFacing = null;
      this.enemyFacing = null;
      this.stageClearSummary = null;
      this.lastEnemyVehicleHit = "\u4EA4\u6226\u306B\u3088\u308B\u7D2F\u7A4D\u30C0\u30E1\u30FC\u30B8";
      this.lastPlayerVehicleHit = "\u4EA4\u6226\u306B\u3088\u308B\u7D2F\u7A4D\u30C0\u30E1\u30FC\u30B8";
      this.maxMana = this.getSideMaxMana("player");
      this.mana = this.maxMana;
      this.initBoards();
      this.turnStartPlayerVehHp = this.getPlayerVehicleHp();
      this.turnStartEnemyVehHp = this.getEnemyVehicleHp();
      const starterPool = [...this.runDeck];
      this.hand = [];
      if (guaranteedOpeningHand && guaranteedOpeningHand.length > 0) {
        const remainingPool = [...starterPool];
        for (const drafted of guaranteedOpeningHand) {
          this.hand.push({ uid: nextUid("hand"), def: drafted, fromDraft: true });
          const remIdx = remainingPool.findIndex((c) => c.id === drafted.id);
          if (remIdx !== -1) {
            remainingPool.splice(remIdx, 1);
          }
        }
        this.deck = this.shuffle(remainingPool);
        const hasLowCost = this.hand.some((h) => this.getEffectiveCardCost(h.def, "player") <= 2);
        if (!hasLowCost) {
          const lowIdx = this.deck.findIndex((c) => this.getEffectiveCardCost(c, "player") <= 2);
          if (lowIdx !== -1) {
            const [card] = this.deck.splice(lowIdx, 1);
            this.hand.push({ uid: nextUid("hand"), def: card });
          }
        }
        if (this.hand.length < 4) {
          this.drawCards(4 - this.hand.length);
        }
      } else {
        const remainingPool = [...starterPool];
        if (newlyAcquiredCard) {
          const idx = remainingPool.findIndex((c) => c.id === newlyAcquiredCard.id);
          if (idx !== -1) remainingPool.splice(idx, 1);
          this.hand.push({ uid: nextUid("hand"), def: newlyAcquiredCard, fromReward: true });
        }
        this.deck = this.shuffle(remainingPool);
        const lowNeeded = Math.max(
          0,
          2 - this.hand.filter((h) => this.getEffectiveCardCost(h.def, "player") <= 2).length
        );
        for (let k = 0; k < lowNeeded; k++) {
          const pickIdx = this.deck.findIndex((c) => this.getEffectiveCardCost(c, "player") <= 2);
          if (pickIdx !== -1) {
            const [card] = this.deck.splice(pickIdx, 1);
            this.hand.push({ uid: nextUid("hand"), def: card });
          }
        }
        if (this.hand.length < 4) {
          this.drawCards(4 - this.hand.length);
        }
      }
      const cpuPool = getCpuPoolForStage(this.stage);
      const starterMaxCost = this.stage <= 1 ? 2 : this.stage === 2 ? 3 : 4;
      const starterCount = this.stage >= 4 ? 3 : 2;
      const starterCells = this.shuffle([0, 1, 2, 3, 5, 6, 7, 8]).slice(0, starterCount);
      const eligibleStarters = this.shuffle(
        cpuPool.filter((c) => this.getEffectiveCardCost(c, "enemy") <= starterMaxCost)
      );
      starterCells.forEach((cell, i) => {
        const def = eligibleStarters[i % Math.max(1, eligibleStarters.length)] ?? cpuPool[0];
        this.enemyBoard[cell] = this.createUnitFromDef(def, "enemy", cell, false);
      });
      this.syncBoardAuras("enemy");
      const eMaxHp = this.getEnemyVehicleMaxHp();
      const enemyTierNote = this.stage <= 1 ? "" : this.stage === 2 ? "\u3010\u30B3\u30B9\u30C86\u5F37\u6575\u89E3\u7981\u3011" : this.stage === 3 ? "\u3010\u30B3\u30B9\u30C87\u5F37\u6575\u89E3\u7981\u3011" : "\u3010\u30B3\u30B9\u30C88\u795E\u8A71\u7D1A\u89E3\u7981\u3011";
      this.addLog(
        `\u2550\u2550\u2550 STAGE ${this.stage} \u958B\u6226\uFF01${enemyTierNote} \u81EA\u8ECD\u3010${this.playerVehicleDef.name} HP ${this.getPlayerVehicleHp()}/${this.getPlayerVehicleMaxHp()}\u3011 vs \u6575\u8ECD\u3010${this.enemyVehicleDef.name} HP ${eMaxHp}\u3011 (\u30C7\u30C3\u30AD${this.runDeck.length}\u679A) \u2550\u2550\u2550`,
        "system"
      );
      if (guaranteedOpeningHand && guaranteedOpeningHand.length > 0) {
        const names = guaranteedOpeningHand.map((c) => `\u300C${c.name}\u300D`).join("\u30FB");
        this.addLog(`\u30C9\u30E9\u30D5\u30C8\u9078\u51FA\u306E3\u679A\uFF08${names}\uFF09\u304C\u7B2C1\u30BF\u30FC\u30F3\u306E\u521D\u671F\u624B\u672D\u306B\u78BA\u5B9A\uFF01`, "player");
      }
      if (newlyAcquiredCard) {
        this.addLog(
          `\u5831\u916C\u30AB\u30FC\u30C9\u300C${newlyAcquiredCard.name}\u300D\uFF08\u30B3\u30B9\u30C8${newlyAcquiredCard.cost}\uFF09\u3092\u30C7\u30C3\u30AD\u3068\u521D\u671F\u624B\u672D\u306B\u8FFD\u52A0\uFF01`,
          "player"
        );
      }
      const cellNames = starterCells.map((c) => `[${this.cellLabel(c)}]`).join("\u30FB");
      this.addLog(`\u6575\u8ECD\u304C ${cellNames} \u306B\u524D\u885B\u3092\u5148\u884C\u914D\u7F6E\u3002`, "enemy");
    }
    pickRewardCard(index) {
      if (this.screen !== "reward" || !this.stageClearSummary) return false;
      let picked;
      if (index !== null && index >= 0 && index < this.stageClearSummary.rewardChoices.length) {
        picked = this.stageClearSummary.rewardChoices[index];
        this.runDeck.push(picked);
        this.acquiredRewardCards.push(picked.name);
      }
      this.carriedPlayerHp = this.stageClearSummary.hpAfterHeal;
      this.stage += 1;
      this.enemyVehicleDef = this.isQuickStartRun ? DEFAULT_VEHICLE_DEF : getRandomVehicleDef();
      this.setupStageBattle(void 0, picked);
      return true;
    }
    createUnitFromDef(def, side, cellIndex, justDeployed, deployedFromDraft = false, deployedFromReward = false, paidCost) {
      const sideVehicle = side === "player" ? this.playerVehicleDef : this.enemyVehicleDef;
      const effectiveAt = getEffectiveCardAtForVehicle(def, sideVehicle);
      return {
        uid: nextUid(side === "player" ? "p" : "e"),
        def,
        side,
        isVehicle: false,
        cellIndex,
        hp: def.hp,
        maxHp: def.hp,
        at: effectiveAt,
        baseAt: def.at,
        permanentAtBonus: 0,
        attackType: def.attackType,
        attackRange: def.attackRange,
        attribute: def.attribute,
        armor: def.armor,
        antiAirBonus: def.antiAirBonus,
        antiGroundBonus: def.antiGroundBonus,
        firstStrike: def.firstStrike,
        pierce: def.attackRange === "line" ? false : def.pierce,
        adjacentBuff: def.adjacentBuff,
        onKillEffect: def.onKillEffect,
        justDeployed,
        deployedFromDraft,
        deployedFromReward,
        paidCost: paidCost ?? getEffectiveCardCostForVehicle(def, sideVehicle)
      };
    }
    shuffle(arr) {
      const copy = [...arr];
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    }
    drawCards(count) {
      for (let i = 0; i < count; i++) {
        if (this.hand.length >= MAX_HAND_SIZE) break;
        if (this.deck.length === 0) {
          this.deck = this.shuffle(this.runDeck.length > 0 ? this.runDeck : buildStarterDeck());
          this.addLog(`\u5C71\u672D\u304C\u5C3D\u304D\u305F\u305F\u3081\u30C7\u30C3\u30AD\uFF08\u5168${this.deck.length}\u679A\uFF09\u3092\u518D\u30B7\u30E3\u30C3\u30D5\u30EB\uFF01`, "info");
        }
        const next = this.deck.pop();
        if (next) {
          this.hand.push({ uid: nextUid("hand"), def: next });
        }
      }
    }
    selectHandCard(index) {
      if (this.phase !== "deploy") return;
      if (index === null) {
        this.selectedHandIndex = null;
        return;
      }
      const card = this.hand[index];
      if (!card) return;
      if (this.selectedHandIndex === index) {
        this.selectedHandIndex = null;
        return;
      }
      this.selectedHandIndex = index;
    }
    canDeployTo(handIndex, cellIndex) {
      if (this.screen !== "playing" || this.phase !== "deploy") return false;
      if (cellIndex < 0 || cellIndex > 8 || cellIndex === CENTER_CELL) return false;
      if (this.playerBoard[cellIndex] !== null) return false;
      const card = this.hand[handIndex];
      if (!card) return false;
      const effCost = this.getEffectiveCardCost(card.def, "player");
      return this.mana >= effCost;
    }
    deployPlayerCard(handIndex, cellIndex) {
      if (!this.canDeployTo(handIndex, cellIndex)) return null;
      const [card] = this.hand.splice(handIndex, 1);
      const effCost = this.getEffectiveCardCost(card.def, "player");
      this.mana -= effCost;
      this.selectedHandIndex = null;
      const unit = this.createUnitFromDef(
        card.def,
        "player",
        cellIndex,
        true,
        Boolean(card.fromDraft),
        Boolean(card.fromReward),
        effCost
      );
      this.playerBoard[cellIndex] = unit;
      if (unit.adjacentBuff?.hp) {
        const hpBonus = unit.adjacentBuff.hp;
        const buffedNames = [];
        for (const nIdx of getOrthogonalNeighbors(cellIndex)) {
          const neighbor = this.playerBoard[nIdx];
          if (neighbor && !neighbor.isVehicle && neighbor.hp > 0) {
            neighbor.maxHp += hpBonus;
            neighbor.hp += hpBonus;
            buffedNames.push(neighbor.def.name);
          }
        }
        if (buffedNames.length > 0) {
          this.addLog(
            `\u3010\u96A3\u63A5\u30D0\u30D5\u3011\u300C${unit.def.name}\u300D\u914D\u7F6E\u52B9\u679C \u2192 \u96A3\u63A5\u5473\u65B9\uFF08${buffedNames.join("\u30FB")}\uFF09\u306EHP+${hpBonus}\uFF01`,
            "player"
          );
        }
      }
      this.syncBoardAuras("player");
      const facesStr = getFacesForCell(cellIndex).map((f) => FACING_LABEL[f]).join("\u30FB");
      const atDiff = unit.at - unit.def.at;
      const buffStr = atDiff > 0 ? ` [AT+${atDiff}\u2192${unit.at}]` : atDiff < 0 ? ` [AT${atDiff}\u2192${unit.at}]` : "";
      const fsStr = unit.firstStrike ? " [\u26A1\u5148\u5236]" : "";
      const pierceStr = unit.pierce ? " [\u27B6\u8CAB\u901A]" : "";
      this.addLog(
        `\u81EA\u8ECD [${this.cellLabel(cellIndex)}/${facesStr}] \u306B\u300C${unit.def.name}\u300D(${ATTACK_TYPE_LABEL[unit.attackType]}/${ATTACK_RANGE_LABEL[unit.attackRange]}/${ATTRIBUTE_LABEL[unit.attribute]})${fsStr}${pierceStr}${buffStr} \u3092\u914D\u7F6E\uFF01`,
        "player"
      );
      return unit;
    }
    canRecallPlayerUnit(cellIndex) {
      if (this.screen !== "playing" || this.phase !== "deploy") return false;
      if (cellIndex < 0 || cellIndex > 8 || cellIndex === CENTER_CELL) return false;
      const unit = this.playerBoard[cellIndex];
      return Boolean(unit && !unit.isVehicle && unit.justDeployed);
    }
    recallPlayerUnit(cellIndex) {
      if (!this.canRecallPlayerUnit(cellIndex)) return null;
      const unit = this.playerBoard[cellIndex];
      const refund = unit.paidCost ?? this.getEffectiveCardCost(unit.def, "player");
      this.playerBoard[cellIndex] = null;
      if (unit.adjacentBuff?.hp) {
        const hpBonus = unit.adjacentBuff.hp;
        for (const nIdx of getOrthogonalNeighbors(cellIndex)) {
          const neighbor = this.playerBoard[nIdx];
          if (neighbor && !neighbor.isVehicle) {
            neighbor.maxHp = Math.max(1, neighbor.maxHp - hpBonus);
            neighbor.hp = Math.min(neighbor.maxHp, Math.max(1, neighbor.hp - hpBonus));
          }
        }
      }
      this.syncBoardAuras("player");
      this.mana += refund;
      this.hand.push({
        uid: nextUid("hand"),
        def: unit.def,
        fromDraft: unit.deployedFromDraft,
        fromReward: unit.deployedFromReward
      });
      this.selectedHandIndex = null;
      this.addLog(
        `\u81EA\u8ECD [${this.cellLabel(cellIndex)}] \u306E\u300C${unit.def.name}\u300D\u3092\u624B\u672D\u3078\u623B\u3057\u305F\uFF08\u30B3\u30B9\u30C8 +${refund} \u8FD4\u9084\uFF09\u3002`,
        "info"
      );
      return unit;
    }
    canDismissPlayerUnit(cellIndex) {
      const hpCost = this.getDismissHpCost();
      if (this.screen !== "playing" || this.phase !== "deploy") {
        return { ok: false, reason: "\u914D\u7F6E\u30D5\u30A7\u30FC\u30BA\u4E2D\u306E\u307F\u4F7F\u7528\u3067\u304D\u307E\u3059\u3002", hpCost };
      }
      if (cellIndex < 0 || cellIndex > 8 || cellIndex === CENTER_CELL) {
        return { ok: false, reason: "\u4E2D\u592E\u30D3\u30FC\u30AF\u30EB\u306F\u6D88\u53BB\u3067\u304D\u307E\u305B\u3093\u3002", hpCost };
      }
      const unit = this.playerBoard[cellIndex];
      if (!unit || unit.isVehicle) {
        return { ok: false, reason: "\u5BFE\u8C61\u30E6\u30CB\u30C3\u30C8\u304C\u5B58\u5728\u3057\u307E\u305B\u3093\u3002", hpCost };
      }
      if (unit.justDeployed) {
        return { ok: false, reason: "\u4ECA\u30BF\u30FC\u30F3\u914D\u7F6E\u3057\u305F\u30E6\u30CB\u30C3\u30C8\u306F\u7121\u6599\u3067\u624B\u672D\u306B\u623B\u305B\u307E\u3059\u3002", hpCost };
      }
      const minHpNeeded = hpCost + 1;
      if (this.getPlayerVehicleHp() < minHpNeeded) {
        return {
          ok: false,
          reason: `\u81EA\u8ECD\u30D3\u30FC\u30AF\u30EB\u306EHP\u304C\u4E0D\u8DB3\u3057\u3066\u3044\u307E\u3059\uFF08\u5F37\u5236\u6D88\u53BB\u306B\u306FHP${minHpNeeded}\u4EE5\u4E0A\u304C\u5FC5\u8981\uFF0F\u6D88\u8CBBHP${hpCost}\uFF09\u3002`,
          hpCost
        };
      }
      return { ok: true, hpCost };
    }
    dismissPlayerUnit(cellIndex) {
      const check = this.canDismissPlayerUnit(cellIndex);
      if (!check.ok) return null;
      const unit = this.playerBoard[cellIndex];
      const veh = this.playerBoard[CENTER_CELL];
      if (!veh || veh.hp < check.hpCost + 1) return null;
      veh.hp -= check.hpCost;
      this.playerBoard[cellIndex] = null;
      this.syncBoardAuras("player");
      this.selectedHandIndex = null;
      this.addLog(
        `\u3010\u5F37\u5236\u6D88\u53BB\u3011\u81EA\u8ECD\u30D3\u30FC\u30AF\u30EBHP\u3092${check.hpCost}\u6D88\u8CBB\uFF08\u6B8BHP ${veh.hp}/${veh.maxHp}\uFF09\u3057\u3001[${this.cellLabel(cellIndex)}] \u306E\u300C${unit.def.name}\u300D\u3092\u6D88\u53BB\uFF01`,
        "system"
      );
      return unit;
    }
    performCpuDeploy() {
      const deployed = [];
      const stageManaBonus = this.stage >= 3 ? 1 : 0;
      const cpuBudget = Math.min(
        this.getSideMaxManaCap("enemy") + 1,
        this.getSideMaxMana("enemy") + stageManaBonus
      );
      let remaining = cpuBudget;
      const maxDeploys = this.stage >= 4 && this.turn >= 5 ? 3 : this.turn >= 3 ? 2 : 1;
      const stagePool = getCpuPoolForStage(this.stage);
      for (let n = 0; n < maxDeploys; n++) {
        const emptyCells = [];
        for (let i = 0; i < 9; i++) {
          if (i !== CENTER_CELL && this.enemyBoard[i] === null) {
            emptyCells.push(i);
          }
        }
        if (emptyCells.length === 0) break;
        const affordable = stagePool.filter((c) => this.getEffectiveCardCost(c, "enemy") <= remaining);
        if (affordable.length === 0) break;
        const highTier = affordable.filter((c) => c.cost >= 6);
        const useHighTier = n === 0 && highTier.length > 0 && this.stage >= 2 && Math.random() < Math.min(0.68, 0.35 + (this.stage - 2) * 0.12);
        const pickPool = useHighTier ? highTier : affordable;
        const chosenDef = pickPool[Math.floor(Math.random() * pickPool.length)];
        const effCost = this.getEffectiveCardCost(chosenDef, "enemy");
        const playerOccupiedEmpty = emptyCells.filter((c) => this.playerBoard[c] !== null);
        const pool = playerOccupiedEmpty.length > 0 && Math.random() < 0.55 ? playerOccupiedEmpty : emptyCells;
        const cell = pool[Math.floor(Math.random() * pool.length)];
        remaining -= effCost;
        const unit = this.createUnitFromDef(chosenDef, "enemy", cell, true, false, false, effCost);
        this.enemyBoard[cell] = unit;
        if (unit.adjacentBuff?.hp) {
          const hpBonus = unit.adjacentBuff.hp;
          for (const nIdx of getOrthogonalNeighbors(cell)) {
            const neighbor = this.enemyBoard[nIdx];
            if (neighbor && !neighbor.isVehicle && neighbor.hp > 0) {
              neighbor.maxHp += hpBonus;
              neighbor.hp += hpBonus;
            }
          }
        }
        deployed.push(unit);
        this.syncBoardAuras("enemy");
        const bossTag = chosenDef.cost >= 6 ? `\u3010\u2605\u30B3\u30B9\u30C8${chosenDef.cost}\u3011` : "";
        this.addLog(`\u6575\u8ECD\u304C [${this.cellLabel(cell)}] \u306B${bossTag}\u300C${unit.def.name}\u300D\u3092\u5C55\u958B\uFF01`, "enemy");
      }
      return deployed;
    }
    snapshotTurnStartVehicleHp() {
      this.turnStartPlayerVehHp = this.getPlayerVehicleHp();
      this.turnStartEnemyVehHp = this.getEnemyVehicleHp();
    }
    applyTurnEndVehicleAbilities() {
      const heals = [];
      const sides = ["player", "enemy"];
      for (const side of sides) {
        const board = this.getBoard(side);
        const veh = board[CENTER_CELL];
        const healAmt = veh?.vehicleDef?.healAdjacent ?? 0;
        if (!veh || veh.hp <= 0 || healAmt <= 0) continue;
        const healedNames = [];
        for (let i = 0; i < 9; i++) {
          if (i === CENTER_CELL) continue;
          const unit = board[i];
          if (unit && unit.hp > 0 && unit.hp < unit.maxHp) {
            const actual = Math.min(healAmt, unit.maxHp - unit.hp);
            unit.hp += actual;
            heals.push({ side, cell: i, amount: actual, unitName: unit.def.name });
            healedNames.push(unit.def.name);
          }
        }
        if (healedNames.length > 0) {
          const sideLabel = side === "player" ? "\u81EA\u8ECD" : "\u6575\u8ECD";
          this.addLog(
            `\u3010${sideLabel}\u30FB${veh.vehicleDef.name}\u3011\u96A3\u63A5\u5473\u65B9${healedNames.length}\u4F53\uFF08${healedNames.join("\u30FB")}\uFF09\u306EHP\u3092+${healAmt}\u56DE\u5FA9\uFF01`,
            side === "player" ? "player" : "enemy"
          );
        }
      }
      return heals;
    }
    logTurnSummary() {
      const pNow = this.getPlayerVehicleHp();
      const pMax = this.getPlayerVehicleMaxHp();
      const eNow = this.getEnemyVehicleHp();
      const eMax = this.getEnemyVehicleMaxHp();
      const pDiff = pNow - this.turnStartPlayerVehHp;
      const eDiff = eNow - this.turnStartEnemyVehHp;
      const pDeltaStr = pDiff !== 0 ? ` (${pDiff > 0 ? "+" : ""}${pDiff})` : " (\xB10)";
      const eDeltaStr = eDiff !== 0 ? ` (${eDiff > 0 ? "+" : ""}${eDiff})` : " (\xB10)";
      this.addLog(
        `\u30BF\u30FC\u30F3${this.turn}\u7D50\u679C\uFF1A\u81EA\u8ECD${this.playerVehicleDef.shortName} HP ${pNow}/${pMax}${pDeltaStr} \uFF5C \u6575\u8ECD${this.enemyVehicleDef.shortName} HP ${eNow}/${eMax}${eDeltaStr}`,
        "system"
      );
    }
    pickRandomFacings() {
      const playerFacing = ALL_FACINGS[Math.floor(Math.random() * ALL_FACINGS.length)];
      const enemyFacing = ALL_FACINGS[Math.floor(Math.random() * ALL_FACINGS.length)];
      this.playerFacing = playerFacing;
      this.enemyFacing = enemyFacing;
      this.addLog(
        `\u2605 \u4ECA\u30BF\u30FC\u30F3\u306E\u4EA4\u6226\u9762\u6C7A\u5B9A\uFF01\u81EA\u8ECD\uFF1A${FACING_LABEL[playerFacing]} vs \u6575\u8ECD\uFF1A${FACING_LABEL[enemyFacing]}\uFF08\u4E21\u8ECD\u76E4\u9762\u304C\u56DE\u8EE2\u3057\u3066\u6B63\u9762\u5BFE\u5CD9\uFF01\uFF09`,
        "facing"
      );
      return { playerFacing, enemyFacing };
    }
    getTurnCombatQueue() {
      if (!this.playerFacing || !this.enemyFacing) return [];
      const playerFaceCells = FACING_CELLS[this.playerFacing];
      const enemyFaceCells = FACING_CELLS[this.enemyFacing];
      const firstStrikeUnits = [];
      const normalUnits = [];
      const vehicles = [];
      for (const cell of playerFaceCells) {
        const pu = this.playerBoard[cell];
        if (pu && pu.hp > 0) {
          if (pu.firstStrike) firstStrikeUnits.push(pu);
          else normalUnits.push(pu);
        }
      }
      for (const cell of enemyFaceCells) {
        const eu = this.enemyBoard[cell];
        if (eu && eu.hp > 0) {
          if (eu.firstStrike) firstStrikeUnits.push(eu);
          else normalUnits.push(eu);
        }
      }
      const pVeh = this.playerBoard[CENTER_CELL];
      if (pVeh && pVeh.hp > 0 && pVeh.at > 0) {
        if (pVeh.firstStrike) firstStrikeUnits.push(pVeh);
        else vehicles.push(pVeh);
      }
      const eVeh = this.enemyBoard[CENTER_CELL];
      if (eVeh && eVeh.hp > 0 && eVeh.at > 0) {
        if (eVeh.firstStrike) firstStrikeUnits.push(eVeh);
        else vehicles.push(eVeh);
      }
      const ordered = [
        ...this.shuffle(firstStrikeUnits),
        ...this.shuffle(normalUnits),
        ...this.shuffle(vehicles)
      ];
      return ordered.map((u) => ({ uid: u.uid, side: u.side }));
    }
    resolveSingleAttack(attackerUid, attackerSide) {
      if (!this.playerFacing || !this.enemyFacing) return null;
      const myBoard = this.getBoard(attackerSide);
      const enemySide = this.getOppositeSide(attackerSide);
      const oppBoard = this.getBoard(enemySide);
      const attacker = myBoard.find((u) => u?.uid === attackerUid);
      if (!attacker || attacker.hp <= 0) return null;
      const attackerFacing = attackerSide === "player" ? this.playerFacing : this.enemyFacing;
      const defenderFacing = enemySide === "player" ? this.playerFacing : this.enemyFacing;
      const defenderFaceCells = FACING_CELLS[defenderFacing];
      const oppVehicle = oppBoard[CENTER_CELL];
      if (attacker.isVehicle) {
        return this.resolveVehicleAttack(attacker, enemySide, oppBoard, defenderFaceCells, oppVehicle);
      }
      const targets = this.selectTargetsAcrossFace(
        attacker,
        oppBoard,
        defenderFaceCells,
        oppVehicle,
        attackerFacing,
        defenderFacing
      );
      const sideLabel = attackerSide === "player" ? "\u81EA\u8ECD" : "\u6575\u8ECD";
      const fsPrefix = attacker.firstStrike ? "\u26A1[\u5148\u5236] " : "";
      if (targets.length === 0) {
        let missText = `${fsPrefix}${sideLabel}\u300C${attacker.def.name}\u300D\u306E\u653B\u6483\u306F\u6709\u52B9\u306A\u76EE\u6A19\u306B\u5C4A\u304B\u306A\u304B\u3063\u305F\uFF08\u5730\u4E0A\u8FD1\u63A5\u306F\u7A7A\u4E2D\u4E0D\u53EF\uFF09\u3002`;
        if (attacker.attackRange === "line") {
          const lineCells = getForwardLineCells(
            attacker.side,
            attacker.cellIndex,
            attackerFacing,
            defenderFacing
          );
          const hasAnyUnitInLine = lineCells.some((c) => {
            const u = oppBoard[c];
            return u !== null && u.hp > 0;
          });
          missText = hasAnyUnitInLine ? `${fsPrefix}${sideLabel}\u300C${attacker.def.name}\u300D\u306E\u524D\u65B9\u76F4\u7DDA3\u30DE\u30B9\u653B\u6483\u306F\u6709\u52B9\u306A\u76EE\u6A19\u306B\u5C4A\u304B\u306A\u304B\u3063\u305F\uFF08\u5730\u4E0A\u8FD1\u63A5\u306F\u7A7A\u4E2D\u4E0D\u53EF\uFF09\u3002` : `${fsPrefix}${sideLabel}\u300C${attacker.def.name}\u300D\u306E\u524D\u65B9\u76F4\u7DDA3\u30DE\u30B9\u306B\u6575\u304C\u304A\u3089\u305A\u7A7A\u632F\u308A\u3057\u305F\u3002`;
        }
        return {
          attackerUid: attacker.uid,
          attackerSide,
          attackerCell: attacker.cellIndex,
          attackerIsVehicle: false,
          attackerFirstStrike: Boolean(attacker.firstStrike),
          attackType: attacker.attackType,
          hits: [],
          logText: missText,
          logKind: "info"
        };
      }
      const hits = [];
      const hitSummaries = [];
      const extraLogs = [];
      let enemyUnitsKilledThisAttack = 0;
      for (const target of targets) {
        const preHp = target.hp;
        const { amount, bonusText } = computeDamage(attacker, target);
        target.hp = Math.max(0, target.hp - amount);
        const killed = target.hp <= 0;
        if (killed && !target.isVehicle) {
          oppBoard[target.cellIndex] = null;
          this.syncBoardAuras(enemySide);
          enemyUnitsKilledThisAttack += 1;
          if (attackerSide === "player") {
            this.enemiesDefeated += 1;
            this.score += target.def.cost >= 6 ? 160 : 100;
          }
        }
        if (target.isVehicle && attackerSide === "player") {
          this.score += amount * 30;
        }
        hits.push({
          side: enemySide,
          cell: target.cellIndex,
          amount,
          bonusText,
          killed
        });
        const tag = bonusText ? `(${bonusText})` : "";
        const killTag = killed ? "\u3010\u6483\u7834\u3011" : "";
        const targetName = target.isVehicle ? enemySide === "enemy" ? `\u6575${this.enemyVehicleDef.shortName}` : `\u81EA\u8ECD${this.playerVehicleDef.shortName}` : target.def.name;
        hitSummaries.push(`${targetName}\u306B${amount}${tag}${killTag}`);
        if (target.isVehicle) {
          const summary = `${fsPrefix}${sideLabel}\u300C${attacker.def.name}\u300D(${ATTACK_TYPE_LABEL[attacker.attackType]}/${ATTACK_RANGE_LABEL[attacker.attackRange]}) \u2192 ${targetName}\u306B${amount}${tag}\u30C0\u30E1\u30FC\u30B8${killTag}`;
          if (enemySide === "enemy") {
            this.lastEnemyVehicleHit = summary;
          } else {
            this.lastPlayerVehicleHit = summary;
          }
        }
        if (attacker.pierce && attacker.attackRange === "front" && !target.isVehicle && killed && amount > preHp && oppVehicle && oppVehicle.hp > 0) {
          const overflow = amount - preHp;
          oppVehicle.hp = Math.max(0, oppVehicle.hp - overflow);
          const vehKilled = oppVehicle.hp <= 0;
          if (attackerSide === "player") {
            this.score += overflow * 30;
          }
          hits.push({
            side: enemySide,
            cell: CENTER_CELL,
            amount: overflow,
            bonusText: "\u8CAB\u901A\u4F59\u5270!",
            killed: vehKilled
          });
          const vName = enemySide === "enemy" ? `\u6575${this.enemyVehicleDef.shortName}` : `\u81EA\u8ECD${this.playerVehicleDef.shortName}`;
          extraLogs.push({
            text: `\u3010\u27B6\u8CAB\u901A\u4F59\u5270\u3011\u300C${attacker.def.name}\u300D\u306E\u4F59\u5270\u30C0\u30E1\u30FC\u30B8\u304C${vName}\u3078${overflow}\u8CAB\u901A${vehKilled ? "\u3010\u6483\u7834\u3011" : ""}\uFF01`,
            kind: attackerSide === "player" ? "player" : "enemy"
          });
          const summary = `\u3010\u8CAB\u901A\u4F59\u5270\u3011${sideLabel}\u300C${attacker.def.name}\u300D\u2192 ${vName}\u306B${overflow}\u30C0\u30E1\u30FC\u30B8${vehKilled ? "\u3010\u6483\u7834\u3011" : ""}`;
          if (enemySide === "enemy") this.lastEnemyVehicleHit = summary;
          else this.lastPlayerVehicleHit = summary;
        }
      }
      if (enemyUnitsKilledThisAttack > 0 && attacker.onKillEffect && attacker.hp > 0) {
        const eff = attacker.onKillEffect;
        const totalAmount = eff.amount * enemyUnitsKilledThisAttack;
        const myVeh = myBoard[CENTER_CELL];
        const logKind = attackerSide === "player" ? "player" : "enemy";
        if (eff.type === "gain_mana") {
          if (attackerSide === "player") {
            this.playerNextTurnBonusMana += totalAmount;
          }
          extraLogs.push({
            text: `\u3010\u2605\u6483\u7834\u6642\u3011${sideLabel}\u300C${attacker.def.name}\u300D\u2192 \u6B21\u30BF\u30FC\u30F3\u958B\u59CB\u30B3\u30B9\u30C8+${totalAmount}\uFF01`,
            kind: logKind
          });
        } else if (eff.type === "heal_vehicle" && myVeh && myVeh.hp > 0) {
          const actualHeal = Math.min(totalAmount, myVeh.maxHp - myVeh.hp);
          myVeh.hp += actualHeal;
          if (actualHeal > 0) {
            extraLogs.push({
              text: `\u3010\u2605\u6483\u7834\u6642\u3011${sideLabel}\u300C${attacker.def.name}\u300D\u2192 ${sideLabel}\u30D3\u30FC\u30AF\u30EBHP\u3092+${actualHeal}\u56DE\u5FA9\uFF01`,
              kind: logKind
            });
          }
        } else if (eff.type === "damage_vehicle" && oppVehicle && oppVehicle.hp > 0) {
          oppVehicle.hp = Math.max(0, oppVehicle.hp - totalAmount);
          const vehKilled = oppVehicle.hp <= 0;
          if (attackerSide === "player") {
            this.score += totalAmount * 30;
          }
          hits.push({
            side: enemySide,
            cell: CENTER_CELL,
            amount: totalAmount,
            bonusText: "\u6483\u7834\u8FFD\u6483!",
            killed: vehKilled
          });
          const vName = enemySide === "enemy" ? `\u6575${this.enemyVehicleDef.shortName}` : `\u81EA\u8ECD${this.playerVehicleDef.shortName}`;
          extraLogs.push({
            text: `\u3010\u2605\u6483\u7834\u6642\u3011${sideLabel}\u300C${attacker.def.name}\u300D\u2192 ${vName}\u3078\u8FFD\u52A0${totalAmount}\u30C0\u30E1\u30FC\u30B8${vehKilled ? "\u3010\u6483\u7834\u3011" : ""}\uFF01`,
            kind: logKind
          });
          const summary = `\u3010\u6483\u7834\u6642\u8FFD\u6483\u3011${sideLabel}\u300C${attacker.def.name}\u300D\u2192 ${vName}\u306B${totalAmount}\u30C0\u30E1\u30FC\u30B8${vehKilled ? "\u3010\u6483\u7834\u3011" : ""}`;
          if (enemySide === "enemy") this.lastEnemyVehicleHit = summary;
          else this.lastPlayerVehicleHit = summary;
        } else if (eff.type === "buff_self_at") {
          attacker.permanentAtBonus = (attacker.permanentAtBonus ?? 0) + totalAmount;
          this.syncBoardAuras(attackerSide);
          extraLogs.push({
            text: `\u3010\u2605\u6483\u7834\u6642\u3011${sideLabel}\u300C${attacker.def.name}\u300D\u2192 \u81EA\u8EAB\u306EAT\u304C+${totalAmount}\u5F37\u5316\uFF08\u73FE\u5728AT ${attacker.at}\uFF09\uFF01`,
            kind: logKind
          });
        }
      }
      return {
        attackerUid: attacker.uid,
        attackerSide,
        attackerCell: attacker.cellIndex,
        attackerIsVehicle: false,
        attackerFirstStrike: Boolean(attacker.firstStrike),
        attackType: attacker.attackType,
        hits,
        extraLogs: extraLogs.length > 0 ? extraLogs : void 0,
        logText: `${fsPrefix}${sideLabel}\u300C${attacker.def.name}\u300D(${ATTACK_TYPE_LABEL[attacker.attackType]}/${ATTACK_RANGE_LABEL[attacker.attackRange]}) \u2192 ${hitSummaries.join("\u3001")}`,
        logKind: attackerSide === "player" ? "player" : "enemy"
      };
    }
    resolveVehicleAttack(vehicle, enemySide, oppBoard, faceCells, oppVehicle) {
      const faceEnemies = faceCells.map((c) => oppBoard[c]).filter((u) => u !== null && u.hp > 0);
      const targets = [];
      let modeText = vehicle.firstStrike ? "\u26A1\u5148\u5236\u7A81\u6483\u7832\u6483" : "\u63F4\u8B77\u7832\u6483";
      if (faceEnemies.length > 0) {
        const picked = this.shuffle(faceEnemies).slice(0, Math.min(2, faceEnemies.length));
        targets.push(...picked);
      } else if (oppVehicle && oppVehicle.hp > 0) {
        targets.push(oppVehicle);
        modeText = vehicle.firstStrike ? "\u26A1\u7121\u9632\u5099\u9762\u3078\u5148\u5236\u76F4\u6483" : "\u7121\u9632\u5099\u9762\u3078\u76F4\u63A5\u7832\u6483";
      }
      const hits = [];
      const hitSummaries = [];
      const vehLabel = vehicle.side === "player" ? `\u81EA\u8ECD${this.playerVehicleDef.shortName}` : `\u6575\u8ECD${this.enemyVehicleDef.shortName}`;
      for (const target of targets) {
        const { amount, bonusText } = computeDamage(vehicle, target);
        target.hp = Math.max(0, target.hp - amount);
        const killed = target.hp <= 0;
        if (killed && !target.isVehicle) {
          oppBoard[target.cellIndex] = null;
          this.syncBoardAuras(enemySide);
          if (vehicle.side === "player") {
            this.enemiesDefeated += 1;
            this.score += target.def.cost >= 6 ? 160 : 100;
          }
        }
        if (target.isVehicle && vehicle.side === "player") {
          this.score += amount * 30;
        }
        hits.push({
          side: enemySide,
          cell: target.cellIndex,
          amount,
          bonusText: target.isVehicle ? "\u76F4\u6483!" : bonusText,
          killed
        });
        const tag = bonusText ? `(${bonusText})` : "";
        const targetName = target.isVehicle ? enemySide === "enemy" ? `\u6575${this.enemyVehicleDef.shortName}` : `\u81EA\u8ECD${this.playerVehicleDef.shortName}` : target.def.name;
        hitSummaries.push(`${targetName}\u306B${amount}${tag}${killed ? "\u3010\u6483\u7834\u3011" : ""}`);
        if (target.isVehicle) {
          const summary = `\u3010${vehLabel}\u3011${modeText} \u2192 ${targetName}\u306B${amount}${tag}\u30C0\u30E1\u30FC\u30B8${killed ? "\u3010\u6483\u7834\u3011" : ""}`;
          if (enemySide === "enemy") {
            this.lastEnemyVehicleHit = summary;
          } else {
            this.lastPlayerVehicleHit = summary;
          }
        }
      }
      return {
        attackerUid: vehicle.uid,
        attackerSide: vehicle.side,
        attackerCell: CENTER_CELL,
        attackerIsVehicle: true,
        attackerFirstStrike: Boolean(vehicle.firstStrike),
        attackType: "aoe",
        hits,
        logText: `\u3010${vehLabel}\u3011${modeText} \u2192 ${hitSummaries.join("\u3001")}`,
        logKind: vehicle.side === "player" ? "player" : "enemy"
      };
    }
    selectTargetsAcrossFace(attacker, oppBoard, defenderFaceCells, oppVehicle, attackerFacing, defenderFacing) {
      const isHittable = (u) => {
        if (!u || u.hp <= 0) return false;
        return canHitTarget(attacker.attackType, attacker.attribute, u.attribute);
      };
      const faceLivingAll = defenderFaceCells.map((c) => oppBoard[c]).filter((u) => u !== null && u.hp > 0);
      const faceHittable = faceLivingAll.filter((u) => isHittable(u));
      const opposingCell = getOpposingFaceCell(
        attacker.side,
        attacker.cellIndex,
        attackerFacing,
        defenderFacing
      );
      const directOpp = oppBoard[opposingCell];
      if (attacker.attackRange === "around") {
        const targets = [...faceHittable];
        if (faceLivingAll.length <= 1 && isHittable(oppVehicle)) {
          targets.push(oppVehicle);
        }
        return targets;
      }
      if (attacker.attackRange === "line") {
        const lineCells = getForwardLineCells(
          attacker.side,
          attacker.cellIndex,
          attackerFacing,
          defenderFacing
        );
        const targets = [];
        for (const cell of lineCells) {
          const u = oppBoard[cell];
          if (isHittable(u)) {
            targets.push(u);
          }
        }
        return targets;
      }
      if (isHittable(directOpp)) {
        return [directOpp];
      }
      if (faceHittable.length > 0) {
        return [faceHittable[0]];
      }
      if (faceLivingAll.length === 0 && isHittable(oppVehicle)) {
        return [oppVehicle];
      }
      if (!directOpp && isHittable(oppVehicle)) {
        return [oppVehicle];
      }
      return [];
    }
    finalizeStageClear(decisiveAttack, isJudgeWin = false) {
      const pHp = this.getPlayerVehicleHp();
      const pMax = this.getPlayerVehicleMaxHp();
      const clearBonus = isJudgeWin ? 350 + (this.stage - 1) * 150 : 500 + (this.stage - 1) * 200;
      const speedBonus = Math.max(0, (MAX_TURNS - this.turn) * 60);
      const hpBonus = Math.max(0, pHp) * 35;
      const stageTotalBonus = clearBonus + speedBonus + hpBonus;
      this.score += stageTotalBonus;
      this.stagesCleared += 1;
      this.totalRunTurns += this.turn;
      const hpBeforeHeal = Math.max(0, pHp);
      const hpAfterHeal = Math.min(pMax, Math.max(STAGE_CLEAR_HEAL, hpBeforeHeal + STAGE_CLEAR_HEAL));
      const healAmount = hpAfterHeal - hpBeforeHeal;
      const rewardChoices = getStageRewardChoices(this.stage);
      this.stageClearSummary = {
        stage: this.stage,
        turnsUsed: this.turn,
        decisiveAttack,
        clearBonus,
        speedBonus,
        hpBonus,
        stageTotalBonus,
        totalScore: this.score,
        hpBeforeHeal,
        hpAfterHeal,
        hpMax: pMax,
        healAmount,
        rewardChoices
      };
      this.phase = "victory";
      this.screen = "playing";
      this.addLog(
        `\u2605 STAGE ${this.stage} \u30AF\u30EA\u30A2\uFF01\uFF08+${stageTotalBonus} pt\uFF1A\u52DD\u5229+${clearBonus} / \u901F\u653B+${speedBonus} / \u6B8BHP+${hpBonus}\uFF09\u7D2F\u8A08 ${this.score} pt`,
        "system"
      );
      this.addLog(
        `\u6B21\u30B9\u30C6\u30FC\u30B8\u9032\u51FA\u6642\u306B\u81EA\u8ECD\u30D3\u30FC\u30AF\u30EB\u4FEE\u5FA9\uFF1AHP ${hpBeforeHeal} \u2192 ${hpAfterHeal}/${pMax}\uFF08+${healAmount}\u56DE\u5FA9\uFF09`,
        "player"
      );
    }
    isWaitingForResult() {
      return this.screen === "playing" && (this.phase === "victory" || this.phase === "defeat");
    }
    openStageResult() {
      if (this.screen !== "playing") return null;
      if (this.phase === "victory") {
        if (this.stageClearSummary) {
          const pVeh = this.playerBoard[CENTER_CELL];
          if (pVeh) {
            pVeh.hp = this.stageClearSummary.hpAfterHeal;
          }
        }
        this.screen = "reward";
        return "reward";
      }
      if (this.phase === "defeat") {
        this.screen = "gameover";
        return "gameover";
      }
      return null;
    }
    finalizeReport(outcome, decisiveAttack) {
      const pHp = this.getPlayerVehicleHp();
      const pMax = this.getPlayerVehicleMaxHp();
      const eHp = this.getEnemyVehicleHp();
      const eMax = this.getEnemyVehicleMaxHp();
      this.totalRunTurns += this.turn;
      this.matchReport = {
        outcome,
        decisiveAttack,
        stageReached: this.stage,
        stagesCleared: this.stagesCleared,
        totalTurns: this.turn,
        totalRunTurns: this.totalRunTurns,
        enemiesDefeated: this.enemiesDefeated,
        playerVehicleName: this.playerVehicleDef.name,
        playerVehicleHp: pHp,
        playerVehicleMaxHp: pMax,
        enemyVehicleName: this.enemyVehicleDef.name,
        enemyVehicleHp: eHp,
        enemyVehicleMaxHp: eMax,
        score: this.score,
        acquiredCards: [...this.acquiredRewardCards]
      };
      const label = outcome === "victory" ? "\u52DD\u56E0\u30EC\u30DD\u30FC\u30C8" : "\u6557\u56E0\u30EC\u30DD\u30FC\u30C8";
      this.addLog(
        `\u3010${label}\u3011\u5230\u9054 STAGE ${this.stage} \uFF5C \u7D2F\u8A08 ${this.score} pt \uFF5C \u6C7A\u3081\u624B\uFF1A${decisiveAttack}`,
        "system"
      );
    }
    checkOutcome() {
      const enemyHp = this.getEnemyVehicleHp();
      const playerHp = this.getPlayerVehicleHp();
      if (enemyHp <= 0 && playerHp <= 0) {
        this.addLog(`\u76F8\u8A0E\u3061\u306E\u672B\u3001STAGE ${this.stage} \u306E\u6575\u8ECD\u30D3\u30FC\u30AF\u30EB\u3092\u5148\u306B\u6483\u7834\uFF01`, "system");
        this.finalizeStageClear(this.lastEnemyVehicleHit, false);
        return "victory";
      }
      if (enemyHp <= 0) {
        this.addLog(`STAGE ${this.stage} \u5B8C\u5168\u52DD\u5229\uFF01\u6575\u8ECD\u30D3\u30FC\u30AF\u30EB\u3092\u6483\u7834\u3057\u305F\uFF01`, "system");
        this.finalizeStageClear(this.lastEnemyVehicleHit, false);
        return "victory";
      }
      if (playerHp <= 0) {
        this.phase = "defeat";
        this.screen = "playing";
        this.addLog(`STAGE ${this.stage} \u306B\u3066\u6557\u5317\u2026 \u81EA\u8ECD\u30D3\u30FC\u30AF\u30EB\u304C\u6483\u7834\u3055\u308C\u3066\u3057\u307E\u3063\u305F\u3002`, "system");
        this.finalizeReport("defeat", this.lastPlayerVehicleHit);
        return "defeat";
      }
      if (this.turn >= MAX_TURNS && (this.phase === "battle" || this.phase === "turn_end")) {
        const judgeText = `\u898F\u5B9A${MAX_TURNS}\u30BF\u30FC\u30F3\u7D42\u4E86\u306B\u3088\u308B\u6B8BHP\u5224\u5B9A\uFF08\u81EA\u8ECD ${playerHp} vs \u6575\u8ECD ${enemyHp}\uFF09`;
        if (playerHp > enemyHp) {
          this.addLog(
            `\u898F\u5B9A\u30BF\u30FC\u30F3\u7D42\u4E86\uFF01\u6B8BHP\u5224\u5B9A\u3067 STAGE ${this.stage} \u52DD\u5229\uFF08\u81EA\u8ECD ${playerHp} vs \u6575\u8ECD ${enemyHp}\uFF09`,
            "system"
          );
          this.finalizeStageClear(judgeText, true);
          return "victory";
        }
        this.phase = "defeat";
        this.screen = "playing";
        this.addLog(`\u898F\u5B9A\u30BF\u30FC\u30F3\u7D42\u4E86\u2026 \u6B8BHP\u5224\u5B9A\u3067\u6557\u5317\uFF08\u81EA\u8ECD ${playerHp} vs \u6575\u8ECD ${enemyHp}\uFF09`, "system");
        this.finalizeReport("defeat", judgeText);
        return "defeat";
      }
      return null;
    }
    advanceToNextTurn() {
      this.turn += 1;
      this.baseMaxMana = Math.min(MAX_MANA_CAP, this.baseMaxMana + 1);
      this.maxMana = this.getSideMaxMana("player");
      const bonusMana = this.playerNextTurnBonusMana;
      this.playerNextTurnBonusMana = 0;
      this.mana = this.maxMana + bonusMana;
      this.phase = "deploy";
      this.selectedHandIndex = null;
      this.playerFacing = null;
      this.enemyFacing = null;
      for (const u of this.playerBoard) {
        if (u) u.justDeployed = false;
      }
      for (const u of this.enemyBoard) {
        if (u) u.justDeployed = false;
      }
      this.drawCards(2);
      const cmdTag = this.playerVehicleDef.id === "command" ? " [\u9B54\u5C0E\u53F8\u4EE4+1]" : "";
      const heavyTag = this.playerVehicleDef.id === "heavy" ? " [\u91CD\u88C5\u4E0A\u96507]" : "";
      const bonusTag = bonusMana > 0 ? ` [\u6483\u7834\u30DC\u30FC\u30CA\u30B9+${bonusMana}]` : "";
      this.addLog(
        `\u2015\u2015 \u30BF\u30FC\u30F3 ${this.turn} \u958B\u59CB\uFF08\u30B3\u30B9\u30C8 ${this.mana}/${this.maxMana}${cmdTag}${heavyTag}${bonusTag}\uFF09\u2015\u2015`,
        "system"
      );
    }
    cellLabel(cellIndex) {
      const labels = ["\u5317\u897F", "\u5317", "\u5317\u6771", "\u897F", "\u4E2D\u592E", "\u6771", "\u5357\u897F", "\u5357", "\u5357\u6771"];
      return labels[cellIndex] ?? `${cellIndex + 1}`;
    }
  };

  // src/flavor.ts
  var WORLD_FLAVOR_LINES = [
    "\u53E4\u306E\u9B54\u5C0E\u56DE\u8DEF\u304C\u523B\u307E\u308C\u305F\u56DE\u8EE2\u9663\u306F\u3001\u6226\u5834\u306E\u98A8\u5411\u304D\u3072\u3068\u3064\u3067\u653B\u5B88\u3092\u53CD\u8EE2\u3055\u305B\u308B\u3002",
    "\u30EB\u30FC\u30F3\u30AD\u30E3\u30E9\u30D0\u30F3\u306F\u6EC5\u3073\u305F\u738B\u56FD\u306E\u907A\u7269\u3092\u904B\u3073\u3001\u4ECA\u65E5\u3082\u540D\u3082\u306A\u304D\u8352\u91CE\u3092\u9032\u8ECD\u3059\u308B\u3002",
    "\u4E2D\u592E\u30D3\u30FC\u30AF\u30EB\u306E\u7089\u5FC3\u304C\u8108\u6253\u3064\u9650\u308A\u3001\u9A0E\u58EB\u305F\u3061\u306E\u5263\u306B\u5BBF\u308B\u9B54\u529B\u306F\u7D76\u3048\u308B\u3053\u3068\u304C\u306A\u3044\u3002",
    "\u661F\u8AAD\u307F\u306E\u9B54\u5C0E\u5E2B\u305F\u3061\u306F\u3001\u56DB\u65B9\u3078\u5DE1\u308B\u65B9\u9663\u306E\u5411\u304D\u306B\u904B\u547D\u306E\u5146\u3057\u3092\u898B\u51FA\u3059\u3068\u3044\u3046\u3002",
    "\u304B\u3064\u3066\u5927\u7802\u6F20\u3092\u6A2A\u65AD\u3057\u305F\u9EC4\u91D1\u306E\u968A\u5546\u306F\u3001\u52D5\u304F\u8981\u585E\u3068\u3057\u3066\u5E1D\u56FD\u8ECD\u3092\u9000\u3051\u305F\u3002",
    "\u7A7A\u3092\u88C2\u304F\u30B0\u30EA\u30D5\u30A9\u30F3\u306E\u7FBD\u97F3\u306F\u3001\u5730\u4E0A\u306E\u76FE\u5175\u306B\u3068\u3063\u3066\u4F55\u3088\u308A\u6050\u308D\u3057\u3044\u958B\u6226\u306E\u5408\u56F3\u3060\u3002",
    "\u89D2\u30DE\u30B9\u3092\u5B88\u308B\u53E4\u53C2\u5175\u306F\u300C\u4E8C\u3064\u306E\u6226\u7DDA\u3092\u80CC\u8CA0\u3046\u8005\u3053\u305D\u771F\u306E\u76FE\u3060\u300D\u3068\u8A9E\u308A\u7D99\u3050\u3002",
    "\u9B54\u77F3\u306E\u4F9B\u7D66\u306F\u6226\u304C\u9577\u5F15\u304F\u307B\u3069\u306B\u5897\u3057\u3001\u3084\u304C\u3066\u795E\u8A71\u7D1A\u306E\u82F1\u96C4\u3092\u547C\u3073\u899A\u307E\u3059\u3002",
    "\u56DE\u8EE2\u3059\u308B\u77F3\u76E4\u306E\u8ECB\u307F\u306F\u3001\u304B\u3064\u3066\u5DE8\u4EBA\u304C\u7BC9\u3044\u305F\u79FB\u52D5\u795E\u6BBF\u306E\u540D\u6B8B\u3060\u3068\u5642\u3055\u308C\u308B\u3002",
    "\u5F13\u5175\u968A\u306E\u653E\u3064\u9B54\u5C0E\u77E2\u306F\u3001\u96F2\u9593\u3092\u821E\u3046\u98DB\u7ADC\u306E\u9C57\u3055\u3048\u3082\u7684\u78BA\u306B\u5C04\u629C\u304F\u3002",
    "\u6575\u306E\u968A\u5546\u3082\u307E\u305F\u3001\u81EA\u3089\u306E\u7089\u5FC3\u3068\u8A87\u308A\u3092\u5B88\u308B\u305F\u3081\u306B\u3053\u306E\u5730\u3078\u8FBF\u308A\u7740\u3044\u305F\u65C5\u4EBA\u305F\u3061\u3060\u3002",
    "\u5148\u5236\u306E\u4E00\u6483\u3092\u5236\u3059\u308B\u8005\u306F\u3001\u53CD\u6483\u306E\u5203\u3092\u53D7\u3051\u308B\u524D\u306B\u6226\u5C40\u3092\u5857\u308A\u66FF\u3048\u308B\u3002",
    "\u91CD\u88C5\u306E\u93A7\u306B\u523B\u307E\u308C\u305F\u53E4\u30EB\u30FC\u30F3\u306F\u3001\u4E26\u306E\u65AC\u6483\u3092\u706B\u82B1\u3072\u3068\u3064\u3067\u5F3E\u304D\u8FD4\u3059\u3002",
    "\u8CAB\u901A\u306E\u69CD\u3092\u632F\u308B\u3046\u9A0E\u58EB\u56E3\u306F\u3001\u6575\u306E\u76FE\u3054\u3068\u305D\u306E\u5965\u306B\u3042\u308B\u7089\u5FC3\u3092\u72D9\u3044\u6483\u3064\u3002",
    "\u8FBA\u5883\u306E\u4EA4\u6613\u8DEF\u3067\u306F\u3001\u91D1\u8CA8\u3088\u308A\u3082\u300C\u58CA\u308C\u306A\u3044\u30D3\u30FC\u30AF\u30EB\u300D\u306E\u65B9\u304C\u9AD8\u304F\u53D6\u5F15\u3055\u308C\u308B\u3002",
    "\u8056\u57DF\u306E\u796D\u58C7\u3092\u7A4D\u3093\u3060\u968A\u5546\u306F\u3001\u50B7\u3064\u3044\u305F\u5175\u3092\u7652\u3084\u3057\u306A\u304C\u3089\u679C\u3066\u306A\u304D\u8352\u91CE\u3092\u8D8A\u3048\u308B\u3002",
    "\u7D05\u84EE\u306E\u7A81\u6483\u6226\u8ECA\u304C\u5730\u97FF\u304D\u3092\u7ACB\u3066\u308B\u3068\u304D\u3001\u524D\u885B\u306E\u6575\u306F\u69CB\u3048\u308B\u9593\u3082\u306A\u304F\u5439\u304D\u98DB\u3076\u3002",
    "\u84BC\u7A79\u306E\u7A7A\u6BCD\u306F\u98A8\u3092\u64CD\u308A\u3001\u7FFC\u3042\u308B\u6226\u58EB\u305F\u3061\u3092\u8AB0\u3088\u308A\u3082\u901F\u304F\u6226\u5834\u3078\u9001\u308A\u8FBC\u3080\u3002",
    "\u9B54\u5C0E\u53F8\u4EE4\u8266\u306E\u7532\u677F\u3067\u306F\u3001\u6BCE\u30BF\u30FC\u30F3\u3054\u3068\u306B\u65B0\u305F\u306A\u9B54\u529B\u56DE\u8DEF\u304C\u9759\u304B\u306B\u706F\u308B\u3002",
    "\u9244\u58C1\u306E\u91CD\u88C5\u7532\u8ECA\u306F\u920D\u91CD\u3060\u304C\u3001\u305D\u306E\u539A\u3044\u5916\u58C1\u3092\u7815\u3044\u305F\u6575\u306F\u7247\u624B\u3067\u6570\u3048\u308B\u307B\u3069\u3057\u304B\u3044\u306A\u3044\u3002",
    "\u591C\u9727\u306E\u5411\u3053\u3046\u304B\u3089\u97FF\u304F\u8ECA\u8F2A\u306E\u97F3\u306F\u3001\u6B21\u306E\u4EA4\u6226\u76F8\u624B\u304C\u8FD1\u3065\u3044\u305F\u8A3C\u3060\u3002",
    "\u53E4\u7ADC\u306E\u9C57\u3092\u52A0\u5DE5\u3057\u305F\u76FE\u306F\u3001\u708E\u306E\u9B54\u6CD5\u3059\u3089\u6DE1\u3044\u71D0\u5149\u3078\u3068\u5909\u3048\u3066\u3057\u307E\u3046\u3002",
    "\u6226\u5834\u3092\u9000\u3044\u305F\u82F1\u96C4\u306E\u9B42\u306F\u3001\u518D\u3073\u30C7\u30C3\u30AD\u306E\u5965\u3067\u53EC\u559A\u306E\u6642\u3092\u9759\u304B\u306B\u5F85\u3063\u3066\u3044\u308B\u3002",
    "\u9B54\u5C0E\u9663\u306E\u56DB\u9685\u306B\u7ACB\u3064\u8005\u306F\u3001\u6771\u897F\u5357\u5317\u3044\u305A\u308C\u306E\u53F7\u4EE4\u306B\u3082\u5373\u5EA7\u306B\u5FDC\u3048\u3089\u308C\u308B\u3002",
    "\u968A\u5546\u306E\u65D7\u5370\u306F\u3001\u304B\u3064\u3066\u306E\u4E3B\u3092\u5931\u3063\u305F\u4ECA\u3082\u8A87\u308A\u9AD8\u304F\u7802\u5875\u306E\u4E2D\u306B\u7FFB\u308B\u3002",
    "\u6226\u8ECA\u5175\u305F\u3061\u306F\u51FA\u6483\u524D\u3001\u7089\u5FC3\u306E\u7D50\u6676\u306B\u984D\u3092\u5F53\u3066\u3066\u7121\u4E8B\u3092\u7948\u308B\u7FD2\u6163\u3092\u6301\u3064\u3002",
    "\u7BC4\u56F2\u9B54\u6CD5\u306E\u8A60\u5531\u304C\u7D42\u308F\u308B\u3068\u304D\u3001\u6575\u306E\u524D\u7DDA\u306B\u306F\u4E00\u77AC\u3060\u3051\u9759\u5BC2\u304C\u8A2A\u308C\u308B\u3068\u3044\u3046\u3002",
    "\u8352\u91CE\u306E\u76D7\u8CCA\u56E3\u3067\u3055\u3048\u3001\u30EB\u30FC\u30F3\u306E\u8F1D\u304D\u3092\u5E2F\u3073\u305F\u968A\u5546\u306B\u306F\u8FC2\u95CA\u306B\u624B\u3092\u51FA\u3055\u306A\u3044\u3002",
    "\u52DD\u5229\u306E\u305F\u3073\u306B\u7A4D\u307F\u4E0A\u304C\u308B\u8A18\u9332\u306F\u3001\u3084\u304C\u3066\u541F\u904A\u8A69\u4EBA\u306E\u6B4C\u3068\u306A\u3063\u3066\u5927\u9678\u306B\u5E83\u307E\u308B\u3002",
    "\u5C0F\u3055\u306A\u6B69\u5175\u306E\u4E00\u6483\u304C\u3001\u6570\u591A\u306E\u6FC0\u6226\u306E\u679C\u3066\u306B\u5DE8\u5927\u306A\u8981\u585E\u3092\u6C88\u3081\u308B\u3053\u3068\u3082\u3042\u308B\u3002",
    "\u6226\u5834\u306B\u6563\u3063\u305F\u5175\u306E\u907A\u5FD7\u306F\u3001\u6483\u7834\u306E\u77AC\u9593\u306B\u5473\u65B9\u306E\u9B54\u529B\u3084\u5263\u3078\u3068\u53D7\u3051\u7D99\u304C\u308C\u308B\u3002",
    "\u53E4\u6226\u5834\u306E\u77F3\u7573\u306B\u306F\u3001\u304B\u3064\u3066\u56DE\u8EE2\u6FC0\u7A81\u3057\u305F\u7121\u6570\u306E\u30D3\u30FC\u30AF\u30EB\u306E\u8F4D\u304C\u4ECA\u3082\u6B8B\u308B\u3002",
    "\u96A3\u63A5\u3059\u308B\u4EF2\u9593\u306E\u9F13\u821E\u3092\u53D7\u3051\u3001\u65B0\u7C73\u306E\u69CD\u5175\u306F\u719F\u7DF4\u306E\u9A0E\u58EB\u306B\u5339\u6575\u3059\u308B\u529B\u3092\u632F\u308B\u3046\u3002",
    "\u9B54\u5C0E\u7089\u3092\u524A\u3063\u3066\u307E\u3067\u7A7A\u304D\u30DE\u30B9\u3092\u3053\u3058\u958B\u3051\u308B\u6C7A\u65AD\u306F\u3001\u53F8\u4EE4\u5B98\u3060\u3051\u306E\u82E6\u3044\u7279\u6A29\u3060\u3002",
    "\u96F2\u6D77\u306E\u4E0A\u3092\u5DE1\u56DE\u3059\u308B\u98DB\u7A7A\u8247\u56E3\u306F\u3001\u5730\u4E0A\u306E\u968A\u5546\u540C\u58EB\u306E\u6FC0\u7A81\u3092\u305F\u3060\u9ED9\u3063\u3066\u898B\u5B88\u308B\u3002",
    "\u4F1D\u8AAC\u306E\u82F1\u96C4\u3092\u547C\u3073\u51FA\u3059\u306B\u306F\u81A8\u5927\u306A\u30B3\u30B9\u30C8\u304C\u8981\u308B\u304C\u3001\u305D\u306E\u4E00\u632F\u308A\u306F\u6226\u5C40\u3092\u4E00\u5909\u3055\u305B\u308B\u3002",
    "\u6771\u897F\u306E\u95A2\u6240\u304C\u9589\u3056\u3055\u308C\u305F\u6642\u4EE3\u3001\u4EBA\u3005\u3092\u7E4B\u3044\u3060\u306E\u306F\u6B66\u88C5\u3057\u305F\u30EB\u30FC\u30F3\u30AD\u30E3\u30E9\u30D0\u30F3\u3060\u3063\u305F\u3002",
    "\u92FC\u306E\u30B4\u30FC\u30EC\u30E0\u306F\u8A00\u8449\u3092\u6301\u305F\u306A\u3044\u304C\u3001\u4E3B\u306E\u30D3\u30FC\u30AF\u30EB\u3092\u5B88\u308B\u76FE\u3068\u3057\u3066\u6C7A\u3057\u3066\u9000\u304B\u306A\u3044\u3002",
    "\u6226\u3044\u306E\u5408\u9593\u306B\u7089\u5FC3\u3092\u4FEE\u5FA9\u3059\u308B\u9752\u3044\u5149\u306F\u3001\u75B2\u5F0A\u3057\u305F\u968A\u5546\u306B\u308F\u305A\u304B\u306A\u5B89\u606F\u3092\u3082\u305F\u3089\u3059\u3002",
    "\u3069\u308C\u307B\u3069\u5F37\u56FA\u306A\u5E03\u9663\u3067\u3082\u3001\u4E88\u671F\u305B\u306C\u9762\u304C\u6B63\u9762\u306B\u56DE\u308C\u3070\u4E00\u77AC\u3067\u307B\u3053\u308D\u3073\u304C\u751F\u3058\u308B\u3002",
    "\u53F8\u4EE4\u5B98\u306E\u6307\u63EE\u68D2\u304C\u632F\u308A\u4E0B\u308D\u3055\u308C\u305F\u77AC\u9593\u3001\u4E8C\u3064\u306E3\xD73\u65B9\u9663\u304C\u8F5F\u97F3\u3068\u3068\u3082\u306B\u56DE\u308A\u51FA\u3059\u3002",
    "\u679C\u3066\u306A\u304D\u9023\u6226\u306E\u5148\u306B\u4F55\u304C\u5F85\u3064\u306E\u304B\u2015\u2015\u305D\u308C\u3092\u77E5\u308B\u8005\u306F\u3001\u307E\u3060\u8AB0\u3072\u3068\u308A\u623B\u3063\u3066\u3044\u306A\u3044\u3002"
  ];
  function pickRandomFlavorLine(exclude) {
    const pool = WORLD_FLAVOR_LINES;
    if (pool.length === 0) return "";
    if (pool.length === 1) return pool[0];
    let chosen = pool[Math.floor(Math.random() * pool.length)];
    if (exclude && chosen === exclude) {
      const idx = pool.indexOf(chosen);
      chosen = pool[(idx + 1 + Math.floor(Math.random() * (pool.length - 1))) % pool.length];
    }
    return chosen;
  }

  // src/platform.ts
  var memoryStore = /* @__PURE__ */ new Map();
  var STORAGE_KEY = "rune_caravan_stats_v2";
  var LEGACY_STORAGE_KEY = "tactical_core_battler_stats_v1";
  var DEFAULT_STATS = {
    wins: 0,
    losses: 0,
    bestTurnWin: 0,
    bestScore: 0,
    bestStage: 0,
    tutorialCompleted: false
  };
  function normalizeStats(parsed) {
    if (!parsed || typeof parsed !== "object") return { ...DEFAULT_STATS };
    return {
      wins: Number.isFinite(parsed.wins) ? Number(parsed.wins) : 0,
      losses: Number.isFinite(parsed.losses) ? Number(parsed.losses) : 0,
      bestTurnWin: Number.isFinite(parsed.bestTurnWin) ? Number(parsed.bestTurnWin) : 0,
      bestScore: Number.isFinite(parsed.bestScore) ? Number(parsed.bestScore) : 0,
      bestStage: Number.isFinite(parsed.bestStage) ? Number(parsed.bestStage) : 0,
      tutorialCompleted: Boolean(parsed.tutorialCompleted)
    };
  }
  function loadStatsSync() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY) ?? window.localStorage.getItem(LEGACY_STORAGE_KEY);
      if (raw) {
        return normalizeStats(JSON.parse(raw));
      }
    } catch {
      const mem = memoryStore.get(STORAGE_KEY) ?? memoryStore.get(LEGACY_STORAGE_KEY);
      if (mem) {
        try {
          return normalizeStats(JSON.parse(mem));
        } catch {
        }
      }
    }
    return { ...DEFAULT_STATS };
  }
  async function readKey(key) {
    try {
      const pfStorage = window.pillowfort?.storage;
      if (pfStorage && typeof pfStorage.get === "function") {
        const val = await Promise.race([
          pfStorage.get(key, void 0),
          new Promise((resolve) => setTimeout(() => resolve(null), 600))
        ]);
        if (val) {
          if (typeof val === "string") {
            return JSON.parse(val);
          }
          if (typeof val === "object") {
            return val;
          }
        }
      }
      try {
        const raw = window.localStorage.getItem(key);
        if (raw) return JSON.parse(raw);
      } catch {
        const mem = memoryStore.get(key);
        if (mem) return JSON.parse(mem);
      }
    } catch {
    }
    return null;
  }
  async function loadStats() {
    const current = await readKey(STORAGE_KEY);
    if (current) {
      return normalizeStats(current);
    }
    const legacy = await readKey(LEGACY_STORAGE_KEY);
    if (legacy) {
      return normalizeStats(legacy);
    }
    return { ...DEFAULT_STATS };
  }
  async function saveStats(stats) {
    const normalized = normalizeStats(stats);
    const raw = JSON.stringify(normalized);
    memoryStore.set(STORAGE_KEY, raw);
    try {
      try {
        window.localStorage.setItem(STORAGE_KEY, raw);
      } catch {
      }
      const pfStorage = window.pillowfort?.storage;
      if (pfStorage && typeof pfStorage.set === "function") {
        await pfStorage.set(STORAGE_KEY, normalized);
      }
    } catch {
    }
  }
  async function resetStats() {
    const fresh = { ...DEFAULT_STATS };
    const raw = JSON.stringify(fresh);
    memoryStore.set(STORAGE_KEY, raw);
    memoryStore.delete(LEGACY_STORAGE_KEY);
    try {
      try {
        window.localStorage.setItem(STORAGE_KEY, raw);
        window.localStorage.removeItem(LEGACY_STORAGE_KEY);
      } catch {
      }
      const pfStorage = window.pillowfort?.storage;
      if (pfStorage) {
        if (typeof pfStorage.set === "function") {
          await pfStorage.set(STORAGE_KEY, fresh);
        }
        if (typeof pfStorage.delete === "function") {
          await pfStorage.delete(LEGACY_STORAGE_KEY);
        }
      }
    } catch {
    }
    return fresh;
  }

  // src/ranking.ts
  var RANKING_ENDPOINT_URL = "https://script.google.com/macros/s/AKfycbwfwO-D9BDo2bUmT_Zth3odPshbzIEk-FeSAD67x05T3ucc_vsMeGJtLroRuWuDcKFu/exec";
  var NICKNAME_STORAGE_KEY = "rune_caravan_nickname_v1";
  var REQUEST_TIMEOUT_MS = 1e4;
  var memoryNickname = "";
  function sanitizeNickname(raw) {
    const trimmed = raw.replace(/[\r\n\t]+/g, " ").trim();
    if (!trimmed) return "AAA";
    return Array.from(trimmed).slice(0, 20).join("");
  }
  function loadSavedNickname() {
    try {
      const val = window.localStorage.getItem(NICKNAME_STORAGE_KEY);
      if (typeof val === "string") {
        return Array.from(val.trim()).slice(0, 20).join("");
      }
    } catch {
    }
    return memoryNickname;
  }
  function saveNickname(raw) {
    const cleaned = Array.from(raw.replace(/[\r\n\t]+/g, " ").trim()).slice(0, 20).join("");
    memoryNickname = cleaned;
    try {
      if (cleaned) {
        window.localStorage.setItem(NICKNAME_STORAGE_KEY, cleaned);
      } else {
        window.localStorage.removeItem(NICKNAME_STORAGE_KEY);
      }
    } catch {
    }
  }
  function generateRunId() {
    try {
      if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
        return `rc_${crypto.randomUUID()}`;
      }
    } catch {
    }
    const ts = Date.now().toString(36);
    const rand = Math.random().toString(36).slice(2, 10);
    const rand2 = Math.random().toString(36).slice(2, 6);
    return `rc_${ts}_${rand}${rand2}`;
  }
  function formatModeLabel(mode) {
    const normalized = mode.trim().toLowerCase();
    if (normalized === "draft") return "\u30C9\u30E9\u30D5\u30C8";
    if (normalized === "quick") return "\u30AF\u30A4\u30C3\u30AF";
    return mode || "-";
  }
  function classifyFetchError(err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      return "\u901A\u4FE1\u304C\u30BF\u30A4\u30E0\u30A2\u30A6\u30C8\u3057\u307E\u3057\u305F\u3002";
    }
    if (err instanceof Error) {
      const msg = err.message.toLowerCase();
      if (msg.includes("failed to fetch") || msg.includes("networkerror") || msg.includes("load failed") || msg.includes("csp") || msg.includes("content security policy") || msg.includes("refused to connect") || msg.includes("blocked")) {
        return "\u901A\u4FE1\u30A8\u30E9\u30FC\u307E\u305F\u306F\u30B5\u30F3\u30C9\u30DC\u30C3\u30AF\u30B9\u5236\u9650\u306B\u3088\u308A\u5916\u90E8\u63A5\u7D9A\u3067\u304D\u307E\u305B\u3093\u3002";
      }
      if (msg.startsWith("http ")) {
        return `\u30B5\u30FC\u30D0\u30FC\u5FDC\u7B54\u30A8\u30E9\u30FC\uFF08${err.message}\uFF09`;
      }
    }
    return "\u901A\u4FE1\u30A8\u30E9\u30FC\u306B\u3088\u308A\u30AA\u30F3\u30E9\u30A4\u30F3\u30E9\u30F3\u30AD\u30F3\u30B0\u306B\u63A5\u7D9A\u3067\u304D\u307E\u305B\u3093\u3067\u3057\u305F\u3002";
  }
  function extractRawList(data) {
    if (Array.isArray(data)) return data;
    if (data && typeof data === "object") {
      const obj = data;
      const candidateKeys = ["rankings", "ranking", "data", "items", "rows", "records", "entries", "leaderboard", "list"];
      for (const key of candidateKeys) {
        if (Array.isArray(obj[key])) {
          return obj[key];
        }
      }
    }
    return [];
  }
  function normalizeEntry(raw, index) {
    if (!raw || typeof raw !== "object") return null;
    const r = raw;
    const nicknameRaw = r.nickname ?? r.name ?? r.player ?? "AAA";
    const nickname = sanitizeNickname(String(nicknameRaw));
    const score = Number(r.score ?? 0);
    const stage = Number(r.stage ?? r.stageReached ?? 1);
    const vehicle = String(r.vehicle ?? r.vehicleName ?? "\u6C4E\u7528\u30D3\u30FC\u30AF\u30EB").trim() || "\u6C4E\u7528\u30D3\u30FC\u30AF\u30EB";
    const modeRaw = String(r.mode ?? "quick").trim().toLowerCase();
    const mode = modeRaw === "draft" ? "draft" : modeRaw === "quick" ? "quick" : String(r.mode ?? "quick");
    const runId = typeof r.runId === "string" ? r.runId : typeof r.run_id === "string" ? r.run_id : void 0;
    const createdAt = typeof r.createdAt === "string" ? r.createdAt : typeof r.timestamp === "string" ? r.timestamp : void 0;
    return {
      rank: Number.isFinite(Number(r.rank)) && Number(r.rank) > 0 ? Number(r.rank) : index + 1,
      nickname,
      score: Number.isFinite(score) ? Math.max(0, Math.floor(score)) : 0,
      stage: Number.isFinite(stage) ? Math.max(1, Math.floor(stage)) : 1,
      vehicle,
      mode,
      runId,
      createdAt
    };
  }
  async function fetchOnlineRankings() {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const res = await fetch(RANKING_ENDPOINT_URL, {
        method: "GET",
        cache: "no-store",
        signal: controller.signal
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const text = await res.text();
      let parsed;
      try {
        parsed = JSON.parse(text);
      } catch {
        return {
          ok: false,
          entries: [],
          errorMessage: "\u30E9\u30F3\u30AD\u30F3\u30B0\u5FDC\u7B54\u306E\u5F62\u5F0F\u3092\u89E3\u6790\u3067\u304D\u307E\u305B\u3093\u3067\u3057\u305F\u3002"
        };
      }
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        const obj = parsed;
        if (obj.ok === false || obj.error) {
          return {
            ok: false,
            entries: [],
            errorMessage: typeof obj.error === "string" ? obj.error : "\u30E9\u30F3\u30AD\u30F3\u30B0\u53D6\u5F97\u306B\u5931\u6557\u3057\u307E\u3057\u305F\u3002"
          };
        }
      }
      const rawList = extractRawList(parsed);
      const entries = rawList.map((item, idx) => normalizeEntry(item, idx)).filter((item) => item !== null).sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        return b.stage - a.stage;
      }).map((entry, idx) => ({ ...entry, rank: idx + 1 }));
      return { ok: true, entries };
    } catch (err) {
      return {
        ok: false,
        entries: [],
        errorMessage: classifyFetchError(err)
      };
    } finally {
      window.clearTimeout(timer);
    }
  }
  async function submitOnlineScore(payload) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const res = await fetch(RANKING_ENDPOINT_URL, {
        method: "POST",
        headers: {
          "Content-Type": "text/plain;charset=utf-8"
        },
        body: JSON.stringify(payload),
        signal: controller.signal
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const text = await res.text();
      if (text.trim()) {
        try {
          const parsed = JSON.parse(text);
          if (parsed && typeof parsed === "object" && (parsed.ok === false || parsed.error)) {
            return {
              ok: false,
              errorMessage: typeof parsed.error === "string" ? parsed.error : "\u30B9\u30B3\u30A2\u767B\u9332\u306B\u5931\u6557\u3057\u307E\u3057\u305F\u3002"
            };
          }
        } catch {
        }
      }
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        errorMessage: classifyFetchError(err)
      };
    } finally {
      window.clearTimeout(timer);
    }
  }
  function buildShareScoreText(opts) {
    if (opts.hasCurrentRun) {
      const nick = sanitizeNickname(opts.nickname);
      return `\u3010Rune Caravan\u3011\u30CB\u30C3\u30AF\u30CD\u30FC\u30E0: ${nick} / SCORE: ${opts.score.toLocaleString()} pt / \u5230\u9054: STAGE ${opts.stage} / \u30D3\u30FC\u30AF\u30EB: ${opts.vehicle} / \u30E2\u30FC\u30C9: ${formatModeLabel(opts.mode)}`;
    }
    const bestStage = Math.max(1, opts.bestStage);
    return `\u3010Rune Caravan\u3011\u81EA\u5DF1\u30D9\u30B9\u30C8: ${opts.bestScore.toLocaleString()} pt / \u6700\u9AD8\u5230\u9054: STAGE ${bestStage} / \u901A\u7B97\u30AF\u30EA\u30A2: ${opts.wins}`;
  }
  async function copyTextToClipboard(text) {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
    }
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.left = "-9999px";
      ta.style.top = "0";
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  }

  // src/tips.ts
  var KEYWORD_TIPS = {
    heavy_armor: {
      key: "heavy_armor",
      label: "\u91CD\u88C5",
      icon: "\u{1F6E1}",
      category: "keyword",
      shortDesc: "\u53D7\u3051\u308B\u30C0\u30E1\u30FC\u30B8\u3092\u6570\u5024\u5206\u8EFD\u6E1B\uFF08\u6700\u4F4E1\uFF09",
      detailDesc: "\u3010\u91CD\u88C5-N\u3011\u6575\u304B\u3089\u53D7\u3051\u308B\u30C0\u30E1\u30FC\u30B8\u3092N\u8EFD\u6E1B\u3059\u308B\uFF08\u6700\u4F4E1\u30C0\u30E1\u30FC\u30B8\u306F\u53D7\u3051\u308B\uFF09\u3002\u305F\u3060\u3057\u300C\u8CAB\u901A\u300D\u3092\u6301\u3064\u653B\u6483\u306B\u306F\u8EFD\u6E1B\u304C\u7121\u52B9\u5316\u3055\u308C\u308B\u3002"
    },
    first_strike: {
      key: "first_strike",
      label: "\u5148\u5236",
      icon: "\u26A1",
      category: "keyword",
      shortDesc: "\u901A\u5E38\u30E6\u30CB\u30C3\u30C8\u3088\u308A\u5148\u306B\u653B\u6483\u3059\u308B",
      detailDesc: "\u3010\u5148\u5236\u3011\u4EA4\u6226\u6642\u3001\u901A\u5E38\u30E6\u30CB\u30C3\u30C8\u3084\u901A\u5E38\u30D3\u30FC\u30AF\u30EB\u3088\u308A\u5148\u306B\u653B\u6483\u3092\u884C\u3046\u3002\u5148\u5236\u653B\u6483\u3067\u6575\u3092\u6483\u7834\u3059\u308C\u3070\u3001\u305D\u306E\u6575\u304B\u3089\u306E\u653B\u6483\u3092\u53D7\u3051\u305A\u306B\u6E08\u3080\u3002"
    },
    pierce: {
      key: "pierce",
      label: "\u8CAB\u901A",
      icon: "\u27B6",
      category: "keyword",
      shortDesc: "\u91CD\u88C5\u3092\u7121\u8996\uFF06\u4F59\u5270\u30C0\u30E1\u304C\u6575\u30D3\u30FC\u30AF\u30EB\u3078\u8CAB\u901A",
      detailDesc: "\u3010\u8CAB\u901A\u3011\u76F8\u624B\u306E\u300C\u91CD\u88C5\u300D\u306B\u3088\u308B\u30C0\u30E1\u30FC\u30B8\u8EFD\u6E1B\u3092\u5B8C\u5168\u306B\u7121\u8996\u3059\u308B\u3002\u3055\u3089\u306B\u6B63\u9762\u653B\u6483\u3067\u6575\u30E6\u30CB\u30C3\u30C8\u3092\u6483\u7834\u3057\u305F\u969B\u3001\u4F59\u5270\u30C0\u30E1\u30FC\u30B8\u304C\u305D\u306E\u307E\u307E\u6575\u30D3\u30FC\u30AF\u30EB\u306B\u8CAB\u901A\u3059\u308B\u3002"
    },
    anti_air: {
      key: "anti_air",
      label: "\u5BFE\u7A7A",
      icon: "\u25CE",
      category: "keyword",
      shortDesc: "\u7A7A\u4E2D\u30E6\u30CB\u30C3\u30C8\u3078\u306E\u30C0\u30E1\u30FC\u30B8\u304C\u5897\u52A0",
      detailDesc: "\u3010\u5BFE\u7A7A+N\u3011\u300C\u7A7A\u4E2D\u300D\u5C5E\u6027\u306E\u30E6\u30CB\u30C3\u30C8\u3092\u653B\u6483\u3059\u308B\u969B\u3001\u30C0\u30E1\u30FC\u30B8\u304C+N\u5897\u52A0\u3059\u308B\u3002\u5C04\u6483\u30E6\u30CB\u30C3\u30C8\u306F\u6A19\u6E96\u3067\u5BFE\u7A7A+2\u3092\u6301\u3064\u3002"
    },
    anti_ground: {
      key: "anti_ground",
      label: "\u5BFE\u5730",
      icon: "\u2756",
      category: "keyword",
      shortDesc: "\u5730\u4E0A\u30E6\u30CB\u30C3\u30C8\u30FB\u30D3\u30FC\u30AF\u30EB\u3078\u306E\u30C0\u30E1\u30FC\u30B8\u5897\u52A0",
      detailDesc: "\u3010\u5BFE\u5730+N\u3011\u300C\u5730\u4E0A\u300D\u5C5E\u6027\u306E\u30E6\u30CB\u30C3\u30C8\u304A\u3088\u3073\u4E2D\u592E\u30D3\u30FC\u30AF\u30EB\u3092\u653B\u6483\u3059\u308B\u969B\u3001\u30C0\u30E1\u30FC\u30B8\u304C+N\u5897\u52A0\u3059\u308B\u3002"
    },
    adjacent_buff: {
      key: "adjacent_buff",
      label: "\u96A3\u63A5\u30D0\u30D5",
      icon: "\u2727",
      category: "keyword",
      shortDesc: "\u4E0A\u4E0B\u5DE6\u53F3\u306B\u96A3\u63A5\u3059\u308B\u5473\u65B9\u3092\u5F37\u5316",
      detailDesc: "\u3010\u96A3\u63A5\u30D0\u30D5\u3011\u81EA\u8ECD\u76E4\u9762\u3067\u4E0A\u4E0B\u5DE6\u53F3\u306B\u96A3\u63A5\u3059\u308B\u5473\u65B9\u30E6\u30CB\u30C3\u30C8\u3092\u5F37\u5316\u3059\u308B\u3002AT\u5F37\u5316\u306F\u5834\u306B\u3044\u308B\u9593\u305A\u3063\u3068\u6709\u52B9\u306A\u30AA\u30FC\u30E9\u52B9\u679C\u3001HP\u5F37\u5316\u306F\u914D\u7F6E\u6642\u306B\u4ED8\u4E0E\u3055\u308C\u308B\u3002"
    },
    on_kill: {
      key: "on_kill",
      label: "\u6483\u7834\u6642",
      icon: "\u2605",
      category: "keyword",
      shortDesc: "\u6575\u30E6\u30CB\u30C3\u30C8\u6483\u7834\u6642\u306B\u8FFD\u52A0\u52B9\u679C\u304C\u767A\u52D5",
      detailDesc: "\u3010\u6483\u7834\u6642\u52B9\u679C\u3011\u81EA\u8EAB\u306E\u653B\u6483\u3067\u6575\u30E6\u30CB\u30C3\u30C8\u3092\u6483\u7834\u3057\u305F\u969B\u3001\u6B21\u30BF\u30FC\u30F3\u30B3\u30B9\u30C8\u5897\u52A0\u30FB\u81EA\u8ECD\u30D3\u30FC\u30AF\u30EB\u56DE\u5FA9\u30FB\u6575\u30D3\u30FC\u30AF\u30EB\u8FFD\u6483\u30FB\u81EA\u5DF1AT\u5F37\u5316\u306A\u3069\u306E\u7279\u6B8A\u52B9\u679C\u304C\u767A\u52D5\u3059\u308B\u3002"
    },
    melee: {
      key: "melee",
      label: "\u8FD1\u63A5",
      icon: "\u2694",
      category: "attack",
      shortDesc: "\u9AD8\u706B\u529B\u3060\u304C\u5730\u4E0A\u8FD1\u63A5\u306F\u7A7A\u4E2D\u306B\u5C4A\u304B\u306A\u3044",
      detailDesc: "\u3010\u8FD1\u63A5\u3011\u76F4\u63A5\u65AC\u308A\u8FBC\u3080\u653B\u6483\u7A2E\u5225\u3002\u5730\u4E0A\u30E6\u30CB\u30C3\u30C8\u306E\u8FD1\u63A5\u653B\u6483\u306F\u300C\u7A7A\u4E2D\u300D\u30E6\u30CB\u30C3\u30C8\u306B\u547D\u4E2D\u3057\u306A\u3044\u3002\u7A7A\u4E2D\u30E6\u30CB\u30C3\u30C8\u306E\u8FD1\u63A5\u653B\u6483\u306F\u5730\u4E0A\u30FB\u7A7A\u4E2D\u3069\u3061\u3089\u306B\u3082\u547D\u4E2D\u3059\u308B\u3002"
    },
    ranged: {
      key: "ranged",
      label: "\u5C04\u6483",
      icon: "\u27A4",
      category: "attack",
      shortDesc: "\u5730\u4E0A\u30FB\u7A7A\u4E2D\u4E21\u5BFE\u5FDC\uFF06\u6A19\u6E96\u3067\u5BFE\u7A7A+2",
      detailDesc: "\u3010\u5C04\u6483\u3011\u9060\u8DDD\u96E2\u304B\u3089\u77E2\u3084\u9B54\u5F3E\u3092\u653E\u3064\u653B\u6483\u7A2E\u5225\u3002\u5730\u4E0A\u30FB\u7A7A\u4E2D\u3069\u3061\u3089\u306B\u3082\u547D\u4E2D\u3057\u3001\u7A7A\u4E2D\u30E6\u30CB\u30C3\u30C8\u306B\u5BFE\u3057\u3066\u306F\u6A19\u6E96\u3067\u300C\u5BFE\u7A7A+2\u300D\u306E\u30DC\u30FC\u30CA\u30B9\u3092\u5F97\u308B\u3002"
    },
    aoe: {
      key: "aoe",
      label: "\u7BC4\u56F2",
      icon: "\u2726",
      category: "attack",
      shortDesc: "\u5730\u4E0A\u30FB\u7A7A\u4E2D\u3092\u554F\u308F\u305A\u8907\u6570\u76EE\u6A19\u3092\u653B\u6483",
      detailDesc: "\u3010\u7BC4\u56F2\u3011\u5E83\u57DF\u9B54\u6CD5\u3084\u30D6\u30EC\u30B9\u306B\u3088\u308B\u653B\u6483\u7A2E\u5225\u3002\u5730\u4E0A\u30FB\u7A7A\u4E2D\u3092\u554F\u308F\u305A\u547D\u4E2D\u3057\u3001\u7BC4\u56F2\u6307\u5B9A\uFF08\u5468\u56F2\u30FB\u76F4\u7DDA\uFF09\u5185\u306E\u8907\u6570\u306E\u6575\u3092\u540C\u6642\u306B\u653B\u6483\u3067\u304D\u308B\u3002"
    },
    front: {
      key: "front",
      label: "\u6B63\u9762",
      icon: "\u25B8",
      category: "range",
      shortDesc: "\u5411\u304B\u3044\u5408\u3046\u6B63\u9762\u306E\u65751\u4F53\u3092\u653B\u6483",
      detailDesc: "\u3010\u6B63\u9762\u3011\u56DE\u8EE2\u5F8C\u306B\u771F\u6B63\u9762\u3067\u5BFE\u5CD9\u3059\u308B\u65751\u4F53\u3092\u653B\u6483\u3059\u308B\u3002\u6B63\u9762\u304C\u7A7A\u3044\u3066\u3044\u308B\u5834\u5408\u306F\u3001\u4EA4\u6226\u9762\u306E\u5225\u306E\u6575\u3084\u6575\u30D3\u30FC\u30AF\u30EB\u3092\u653B\u6483\u3059\u308B\u3002"
    },
    line: {
      key: "line",
      label: "\u76F4\u7DDA",
      icon: "\u21D2",
      category: "range",
      shortDesc: "\u524D\u65B9\u76F4\u7DDA3\u30DE\u30B9\u3092\u4E00\u6589\u653B\u6483",
      detailDesc: "\u3010\u76F4\u7DDA\u3011\u4EA4\u6226\u9762\u304B\u3089\u524D\u65B9\u3078\u7D9A\u304F\u76F4\u7DDA\u4E0A\u306E3\u30DE\u30B9\u3092\u4E00\u6589\u653B\u6483\u3059\u308B\u3002\u89D2\u30FB\u7AEF\u306E\u5217\u304B\u3089\u306F\u305D\u306E\u76F4\u7DDA3\u30DE\u30B9\u3092\u653B\u6483\u3057\u3001\u4E2D\u592E\u30D3\u30FC\u30AF\u30EB\u3068\u4E26\u3076\u5217\uFF08\u8FBA\u306E\u4E2D\u592E\u30DE\u30B9\uFF09\u306B\u914D\u7F6E\u3057\u305F\u6642\u306E\u307F\u30D3\u30FC\u30AF\u30EB\u306B\u3082\u547D\u4E2D\u3059\u308B\u3002"
    },
    around: {
      key: "around",
      label: "\u5468\u56F2",
      icon: "\u25CE",
      category: "range",
      shortDesc: "\u6575\u4EA4\u6226\u9762\u306E3\u30DE\u30B9\u5168\u4F53\u3092\u540C\u6642\u653B\u6483",
      detailDesc: "\u3010\u5468\u56F2\u3011\u6575\u306E\u4EA4\u6226\u97623\u30DE\u30B9\u306B\u3044\u308B\u5168\u3066\u306E\u30E6\u30CB\u30C3\u30C8\u3092\u540C\u6642\u653B\u6483\u3059\u308B\u3002\u6575\u4EA4\u6226\u9762\u306E\u751F\u5B58\u30E6\u30CB\u30C3\u30C8\u304C1\u4F53\u4EE5\u4E0B\u306E\u5834\u5408\u3001\u6575\u30D3\u30FC\u30AF\u30EB\u3082\u5DFB\u304D\u8FBC\u3080\u3002"
    },
    ground: {
      key: "ground",
      label: "\u5730\u4E0A",
      icon: "\u25B2",
      category: "attribute",
      shortDesc: "\u57FA\u672C\u5C5E\u6027\u3002\u9AD8\u8010\u4E45\u30E6\u30CB\u30C3\u30C8\u304C\u591A\u3044",
      detailDesc: "\u3010\u5730\u4E0A\u3011\u5927\u5730\u306B\u7ACB\u3064\u30E6\u30CB\u30C3\u30C8\u5C5E\u6027\u3002\u5168\u3066\u306E\u653B\u6483\u7A2E\u5225\u306E\u5BFE\u8C61\u3068\u306A\u308B\u304C\u3001HP\u3084\u91CD\u88C5\u306B\u512A\u308C\u305F\u30E6\u30CB\u30C3\u30C8\u304C\u591A\u3044\u3002"
    },
    air: {
      key: "air",
      label: "\u7A7A\u4E2D",
      icon: "\u2727",
      category: "attribute",
      shortDesc: "\u5730\u4E0A\u8FD1\u63A5\u3092\u5B8C\u5168\u56DE\u907F\u3059\u308B\u304C\u5BFE\u7A7A\u306B\u5F31\u3044",
      detailDesc: "\u3010\u7A7A\u4E2D\u3011\u7A7A\u3092\u98DB\u3076\u30E6\u30CB\u30C3\u30C8\u5C5E\u6027\u3002\u6575\u306E\u300C\u5730\u4E0A\u30FB\u8FD1\u63A5\u300D\u653B\u6483\u3092\u5B8C\u5168\u306B\u56DE\u907F\u3067\u304D\u308B\u3002\u305F\u3060\u3057\u300C\u5C04\u6483\uFF08\u5BFE\u7A7A+2\uFF09\u300D\u3084\u5BFE\u7A7A\u7279\u52B9\u30E6\u30CB\u30C3\u30C8\u304B\u3089\u5927\u30C0\u30E1\u30FC\u30B8\u3092\u53D7\u3051\u3084\u3059\u3044\u3002"
    }
  };
  var KEYWORD_TIP_LIST = [
    KEYWORD_TIPS.first_strike,
    KEYWORD_TIPS.heavy_armor,
    KEYWORD_TIPS.pierce,
    KEYWORD_TIPS.adjacent_buff,
    KEYWORD_TIPS.on_kill,
    KEYWORD_TIPS.anti_air,
    KEYWORD_TIPS.anti_ground,
    KEYWORD_TIPS.melee,
    KEYWORD_TIPS.ranged,
    KEYWORD_TIPS.aoe,
    KEYWORD_TIPS.front,
    KEYWORD_TIPS.line,
    KEYWORD_TIPS.around,
    KEYWORD_TIPS.ground,
    KEYWORD_TIPS.air
  ];
  function getTipDef(key) {
    return KEYWORD_TIPS[key];
  }

  // src/vfx.ts
  var VfxCanvas = class {
    canvas;
    ctx;
    width = 1280;
    height = 720;
    dpr = 1;
    time = 0;
    shakeTime = 0;
    shakeIntensity = 0;
    particles = [];
    projectiles = [];
    shockwaves = [];
    slashes = [];
    texts = [];
    motes = [];
    boardCircles = [];
    constructor(canvas) {
      this.canvas = canvas;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        throw new Error("Could not initialize 2D context for VFX canvas");
      }
      this.ctx = ctx;
      this.resize();
      this.initAmbientMotes();
    }
    initAmbientMotes() {
      this.motes = [];
      for (let i = 0; i < 34; i++) {
        this.motes.push({
          x: Math.random() * this.width,
          y: Math.random() * this.height,
          vx: (Math.random() - 0.5) * 14,
          vy: -8 - Math.random() * 16,
          size: 1.5 + Math.random() * 2.2,
          phase: Math.random() * Math.PI * 2,
          color: i % 3 === 0 ? "#5ce1ff" : i % 3 === 1 ? "#f6c96c" : "#ff6b81"
        });
      }
    }
    resize() {
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.width = window.innerWidth;
      this.height = window.innerHeight;
      this.canvas.width = Math.floor(this.width * this.dpr);
      this.canvas.height = Math.floor(this.height * this.dpr);
      this.canvas.style.width = `${this.width}px`;
      this.canvas.style.height = `${this.height}px`;
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    }
    setBoardCenters(circles) {
      this.boardCircles = circles;
    }
    triggerShake(intensity = 5, duration = 0.2) {
      this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
      this.shakeTime = Math.max(this.shakeTime, duration);
    }
    spawnDeployEffect(x, y, side) {
      const color = side === "player" ? "#4de2ff" : "#ff5868";
      this.shockwaves.push({
        x,
        y,
        radius: 8,
        maxRadius: 62,
        color,
        alpha: 0.9,
        lineWidth: 3
      });
      for (let i = 0; i < 16; i++) {
        const a = Math.PI * 2 * i / 16 + Math.random() * 0.2;
        const spd = 40 + Math.random() * 85;
        this.particles.push({
          x,
          y,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          size: 2 + Math.random() * 2.8,
          color,
          alpha: 1,
          life: 0,
          maxLife: 0.38 + Math.random() * 0.22
        });
      }
    }
    spawnFacingClash(x, y, span = 220, verticalLayout = false) {
      this.shockwaves.push({
        x,
        y,
        radius: 10,
        maxRadius: 92,
        color: "#ffd166",
        alpha: 0.95,
        lineWidth: 4
      });
      for (let i = 0; i < 24; i++) {
        const px = verticalLayout ? x + (Math.random() - 0.5) * span : x + (Math.random() - 0.5) * 10;
        const py = verticalLayout ? y + (Math.random() - 0.5) * 10 : y + (Math.random() - 0.5) * span;
        const vx = verticalLayout ? (Math.random() - 0.5) * 90 : (Math.random() - 0.5) * 210;
        const vy = verticalLayout ? (Math.random() - 0.5) * 210 : (Math.random() - 0.5) * 90;
        this.particles.push({
          x: px,
          y: py,
          vx,
          vy,
          size: 2.2 + Math.random() * 3.2,
          color: i % 2 === 0 ? "#ffe699" : "#6ce8ff",
          alpha: 1,
          life: 0,
          maxLife: 0.42 + Math.random() * 0.25
        });
      }
      this.triggerShake(4, 0.16);
    }
    spawnAttackEffect(x0, y0, x1, y1, kind, side, isVehicle = false, onImpact) {
      const color = isVehicle ? side === "player" ? "#7ceeff" : "#ff8a5b" : side === "player" ? kind === "aoe" ? "#c77dff" : "#5ce8ff" : kind === "aoe" ? "#ff9e44" : "#ff5468";
      const glow = side === "player" ? "#1e90ff" : "#c9184a";
      if (kind === "melee") {
        this.projectiles.push({
          x0,
          y0,
          x1,
          y1,
          progress: 0,
          duration: 0.2,
          color,
          glow,
          kind,
          onImpact: () => {
            const baseAngle = Math.atan2(y1 - y0, x1 - x0);
            this.slashes.push({
              x: x1,
              y: y1,
              angle: baseAngle,
              progress: 0,
              duration: 0.26,
              color
            });
            this.slashes.push({
              x: x1,
              y: y1,
              angle: baseAngle + Math.PI * 0.55,
              progress: 0,
              duration: 0.22,
              color: "#ffe89e"
            });
            this.shockwaves.push({
              x: x1,
              y: y1,
              radius: 6,
              maxRadius: 48,
              color,
              alpha: 0.85,
              lineWidth: 2.8
            });
            this.spawnHitBurst(x1, y1, color, 18);
            this.triggerShake(5.5, 0.18);
            onImpact?.();
          }
        });
      } else if (kind === "ranged") {
        this.projectiles.push({
          x0,
          y0,
          x1,
          y1,
          progress: 0,
          duration: 0.26,
          color,
          glow,
          kind,
          onImpact: () => {
            this.shockwaves.push({
              x: x1,
              y: y1,
              radius: 6,
              maxRadius: 44,
              color,
              alpha: 0.85,
              lineWidth: 2.5
            });
            this.spawnHitBurst(x1, y1, color, 12);
            this.triggerShake(3.5, 0.14);
            onImpact?.();
          }
        });
      } else {
        this.shockwaves.push({
          x: x0,
          y: y0,
          radius: 12,
          maxRadius: 78,
          color,
          alpha: 0.85,
          lineWidth: 3.5
        });
        this.projectiles.push({
          x0,
          y0,
          x1,
          y1,
          progress: 0,
          duration: 0.28,
          color,
          glow,
          kind,
          onImpact: () => {
            this.shockwaves.push({
              x: x1,
              y: y1,
              radius: 8,
              maxRadius: 60,
              color,
              alpha: 0.95,
              lineWidth: 3.2
            });
            this.spawnHitBurst(x1, y1, color, 18);
            this.triggerShake(5.5, 0.18);
            onImpact?.();
          }
        });
      }
    }
    spawnHitBurst(x, y, color, count = 14) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = 40 + Math.random() * 130;
        this.particles.push({
          x,
          y,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          size: 2 + Math.random() * 3.2,
          color,
          alpha: 1,
          life: 0,
          maxLife: 0.3 + Math.random() * 0.24
        });
      }
    }
    spawnDamageText(x, y, text, color = "#ffdd66", subtext) {
      this.texts.push({
        x: x + (Math.random() - 0.5) * 16,
        y: y - 10,
        vy: -44,
        text,
        subtext,
        color,
        life: 0,
        maxLife: 1.05,
        scale: 1.12
      });
    }
    update(dt) {
      const safeDt = Math.min(dt, 0.05);
      this.time += safeDt;
      if (this.shakeTime > 0) {
        this.shakeTime = Math.max(0, this.shakeTime - safeDt);
        if (this.shakeTime === 0) this.shakeIntensity = 0;
      }
      for (const m of this.motes) {
        m.x += m.vx * safeDt + Math.sin(this.time * 1.4 + m.phase) * 6 * safeDt;
        m.y += m.vy * safeDt;
        if (m.y < -10) {
          m.y = this.height + 10;
          m.x = Math.random() * this.width;
        }
        if (m.x < -10) m.x = this.width + 10;
        if (m.x > this.width + 10) m.x = -10;
      }
      for (let i = this.projectiles.length - 1; i >= 0; i--) {
        const p = this.projectiles[i];
        p.progress += safeDt / p.duration;
        if (p.progress >= 1) {
          if (!p.impacted) {
            p.impacted = true;
            p.onImpact?.();
          }
          this.projectiles.splice(i, 1);
        }
      }
      for (let i = this.shockwaves.length - 1; i >= 0; i--) {
        const s = this.shockwaves[i];
        s.radius += (s.maxRadius - s.radius) * Math.min(1, safeDt * 11) + 40 * safeDt;
        s.alpha -= safeDt * 2.2;
        if (s.alpha <= 0 || s.radius >= s.maxRadius) {
          this.shockwaves.splice(i, 1);
        }
      }
      for (let i = this.slashes.length - 1; i >= 0; i--) {
        const sl = this.slashes[i];
        sl.progress += safeDt / sl.duration;
        if (sl.progress >= 1) {
          this.slashes.splice(i, 1);
        }
      }
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const pt = this.particles[i];
        pt.life += safeDt;
        pt.x += pt.vx * safeDt;
        pt.y += pt.vy * safeDt;
        pt.vx *= 0.94;
        pt.vy *= 0.94;
        pt.alpha = Math.max(0, 1 - pt.life / pt.maxLife);
        if (pt.life >= pt.maxLife) {
          this.particles.splice(i, 1);
        }
      }
      for (let i = this.texts.length - 1; i >= 0; i--) {
        const t = this.texts[i];
        t.life += safeDt;
        t.y += t.vy * safeDt;
        t.vy *= 0.94;
        if (t.life >= t.maxLife) {
          this.texts.splice(i, 1);
        }
      }
    }
    render() {
      const ctx = this.ctx;
      ctx.clearRect(0, 0, this.width, this.height);
      ctx.save();
      if (this.shakeTime > 0 && this.shakeIntensity > 0) {
        const dx = (Math.random() - 0.5) * this.shakeIntensity * 2;
        const dy = (Math.random() - 0.5) * this.shakeIntensity * 2;
        ctx.translate(dx, dy);
      }
      for (const circle of this.boardCircles) {
        this.drawMagicCircle(ctx, circle);
      }
      this.drawAmbientMotes(ctx);
      this.drawShockwaves(ctx);
      this.drawProjectiles(ctx);
      this.drawSlashes(ctx);
      this.drawParticles(ctx);
      this.drawFloatingTexts(ctx);
      ctx.restore();
    }
    drawMagicCircle(ctx, circle) {
      const { x, y, radius, tint } = circle;
      if (radius <= 0) return;
      ctx.save();
      ctx.translate(x, y);
      ctx.save();
      ctx.rotate(this.time * 0.08);
      ctx.strokeStyle = tint;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, radius * 1.12, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([8, 8]);
      ctx.beginPath();
      ctx.arc(0, 0, radius * 1.18, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
      ctx.restore();
    }
    drawAmbientMotes(ctx) {
      for (const m of this.motes) {
        const pulse = 0.25 + 0.35 * Math.sin(this.time * 2.2 + m.phase);
        ctx.save();
        ctx.globalAlpha = pulse;
        ctx.fillStyle = m.color;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
    drawShockwaves(ctx) {
      for (const s of this.shockwaves) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, s.alpha);
        ctx.strokeStyle = s.color;
        ctx.lineWidth = s.lineWidth;
        ctx.shadowColor = s.color;
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }
    drawProjectiles(ctx) {
      for (const p of this.projectiles) {
        const t = p.progress;
        const cx = p.x0 + (p.x1 - p.x0) * t;
        const cy = p.y0 + (p.y1 - p.y0) * t;
        const tailT = Math.max(0, t - 0.28);
        const tx = p.x0 + (p.x1 - p.x0) * tailT;
        const ty = p.y0 + (p.y1 - p.y0) * tailT;
        ctx.save();
        ctx.shadowColor = p.glow;
        ctx.shadowBlur = 16;
        const grad = ctx.createLinearGradient(tx, ty, cx, cy);
        grad.addColorStop(0, "rgba(255,255,255,0)");
        grad.addColorStop(1, p.color);
        ctx.strokeStyle = grad;
        ctx.lineWidth = p.kind === "aoe" ? 7 : p.kind === "ranged" ? 4.5 : 5.5;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(cx, cy);
        ctx.stroke();
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(cx, cy, p.kind === "aoe" ? 7.5 : 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
    drawSlashes(ctx) {
      for (const sl of this.slashes) {
        const alpha = Math.max(0, 1 - sl.progress);
        ctx.save();
        ctx.translate(sl.x, sl.y);
        ctx.rotate(sl.angle);
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = sl.color;
        ctx.shadowColor = sl.color;
        ctx.shadowBlur = 16;
        ctx.lineWidth = 6 * (1 - sl.progress * 0.5);
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.arc(0, 0, 32, -Math.PI * 0.45, Math.PI * 0.45);
        ctx.stroke();
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(2, 0, 30, -Math.PI * 0.35, Math.PI * 0.35);
        ctx.stroke();
        ctx.restore();
      }
    }
    drawParticles(ctx) {
      for (const pt of this.particles) {
        ctx.save();
        ctx.globalAlpha = pt.alpha;
        ctx.fillStyle = pt.color;
        ctx.shadowColor = pt.color;
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
    drawFloatingTexts(ctx) {
      for (const t of this.texts) {
        const alpha = t.life < 0.7 ? 1 : Math.max(0, 1 - (t.life - 0.7) / 0.35);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.font = `700 ${Math.round(23 * t.scale)}px "Spectral", "Noto Sans JP", sans-serif`;
        ctx.lineWidth = 4;
        ctx.strokeStyle = "rgba(10, 12, 24, 0.92)";
        ctx.strokeText(t.text, t.x, t.y);
        ctx.fillStyle = t.color;
        ctx.fillText(t.text, t.x, t.y);
        if (t.subtext) {
          ctx.font = '700 13px "Noto Sans JP", sans-serif';
          ctx.lineWidth = 3;
          ctx.strokeText(t.subtext, t.x, t.y - 20);
          ctx.fillStyle = "#ffe999";
          ctx.fillText(t.subtext, t.x, t.y - 20);
        }
        ctx.restore();
      }
    }
  };

  // src/main.ts
  var RuneCaravanApp = class {
    engine = new GameEngine();
    vfx;
    stats = loadStatsSync();
    runStartBestScore = 0;
    paused = false;
    rafId = 0;
    lastTs = 0;
    // Board rotation & engagement state
    playerBoardRot = 0;
    enemyBoardRot = 0;
    boardsEngaged = false;
    // Stage 1 Quick Start tutorial state
    tutorialStep = "inactive";
    tutorialSkipped = false;
    // Random world-building flavor overlay state
    flavorOverlayOpen = false;
    currentFlavorText = "";
    // Battle log ON/OFF toggle state
    logEnabled = true;
    // Post-match result view state
    resultTab = "report";
    resultMinimized = false;
    // Deck & Help modal states
    deckModalOpen = false;
    deckModalTab = "pile";
    helpModalOpen = false;
    helpModalTab = "keywords";
    // Online ranking state
    rankingModalOpen = false;
    rankingLoading = false;
    rankingEntries = [];
    rankingError = null;
    currentRunId = generateRunId();
    submittedRunIds = /* @__PURE__ */ new Set();
    submittingRanking = false;
    lastSubmittedRunId = null;
    rankingSubmitMessage = null;
    // Floating Tips popover state
    activeTipKey = null;
    tipPinned = false;
    // Pending forced-dismiss target cell
    pendingDismissCell = null;
    resetScoreModalOpen = false;
    statsResetRequested = false;
    // Mobile tap-to-inspect unit detail modal target
    unitDetailTarget = null;
    // Battle playback queue (deterministic timer driven by update(dt))
    battleQueue = [];
    battleStepTimer = 0;
    phaseTimer = 0;
    activeAttacker = null;
    hitCells = /* @__PURE__ */ new Set();
    hitClearTimer = 0;
    vehicleFlashTimer = { player: 0, enemy: 0 };
    // DOM elements
    elStageText;
    elScoreText;
    elPlayerVehiclePlate;
    elEnemyVehiclePlate;
    elPlayerVehicleLabel;
    elEnemyVehicleLabel;
    elPlayerBoardSub;
    elEnemyBoardSub;
    elPlayerHpBar;
    elPlayerHpText;
    elEnemyHpBar;
    elEnemyHpText;
    elTurnText;
    elPhasePill;
    elBoardsRow;
    elPlayerGrid;
    elEnemyGrid;
    elPlayerCompass;
    elEnemyCompass;
    elVsDivider;
    elFacingBanner;
    elVsFacingBox;
    elVsFacingLabel;
    elVsFacingValue;
    elLogPanel;
    elLogList;
    elBtnHelpOpen;
    elBtnLogToggle;
    elBtnBgmToggle;
    elBtnSeToggle;
    elManaText;
    elManaGems;
    elDeckPileText;
    elBtnDeckOpen;
    elHandCards;
    elHudBottom;
    elBtnBattle;
    elInspectBar;
    // Tips popover
    elTipPopover;
    elTipPopoverTitle;
    elTipPopoverBody;
    elBtnTipClose;
    elTitleOverlay;
    elTitleRecord;
    elDraftOverlay;
    elDraftFrame;
    elDraftTitleText;
    elDraftStep;
    elDraftSub;
    elDraftSelectedVehicle;
    elDraftChoices;
    elRewardOverlay;
    elRewardBadge;
    elRewardTitle;
    elRewardSummaryStrip;
    elRewardHealBanner;
    elRewardChoices;
    elBtnRewardDeck;
    elBtnRewardSkip;
    elResultOverlay;
    elResultBadge;
    elResultTitle;
    elResultDesc;
    elBtnTabReport;
    elBtnTabLog;
    elResultPanelReport;
    elResultPanelLog;
    elResultReportBox;
    elResultLogMeta;
    elResultLogList;
    elResultMiniBar;
    elResultMiniLabel;
    elDismissModal;
    elDismissUnitInfo;
    elDismissDesc;
    elDismissHpPreview;
    elBtnDismissConfirm;
    elBtnDismissCancel;
    // Score reset confirmation modal
    elResetScoreModal;
    elBtnResetScoreConfirm;
    elBtnResetScoreCancel;
    // Mobile unit detail modal
    elUnitDetailModal;
    elUnitDetailKicker;
    elUnitDetailTitle;
    elUnitDetailBody;
    elUnitDetailActions;
    elBtnUnitDetailClose;
    // Deck viewer modal
    elDeckModal;
    elDeckSummaryStrip;
    elBtnDeckTabPile;
    elBtnDeckTabFull;
    elDeckCardList;
    // Help modal
    elHelpModal;
    elBtnHelpTabKeywords;
    elBtnHelpTabRules;
    elBtnHelpTabVehicles;
    elHelpBody;
    // Online ranking UI & modal
    elRankingNicknameInput;
    elBtnSubmitRanking;
    elBtnResultRanking;
    elRankingSubmitStatus;
    elRankingModal;
    elBtnRankingRefresh;
    elRankingModalBody;
    // Stage 1 Quick Start tutorial
    elManaPanel;
    elTutorialLayer;
    elTutorialBubble;
    elTutorialStepBadge;
    elTutorialText;
    elTutorialActions;
    elBtnTutorialNext;
    elBtnTutorialSkip;
    // Final board pause bar & world-building flavor overlay
    elStageEndBar;
    elStageEndBadge;
    elStageEndText;
    elBtnToResult;
    elFlavorOverlay;
    elFlavorText;
    elBtnFlavorProceed;
    playerCellEls = [];
    enemyCellEls = [];
    constructor() {
      const canvas = document.getElementById("vfx-canvas");
      this.vfx = new VfxCanvas(canvas);
      this.logEnabled = window.innerWidth >= 1160;
      this.bindDom();
      this.buildGridsDom();
      this.bindEvents();
      this.registerWindowHandle();
      this.hydrateStats();
      this.applyLogVisibility();
      this.applyAudioButtons();
      this.applyBoardRotation();
      this.renderAll();
      this.syncBoardCenters();
      this.lastTs = performance.now();
      this.loop(this.lastTs);
    }
    isVerticalClashLayout() {
      return window.matchMedia("(max-width: 768px) and (orientation: portrait), (max-width: 540px)").matches;
    }
    isMobileTouchInspectMode() {
      return window.matchMedia("(max-width: 720px), (hover: none) and (pointer: coarse)").matches;
    }
    bindDom() {
      this.elStageText = document.getElementById("stage-text");
      this.elScoreText = document.getElementById("score-text");
      this.elPlayerVehiclePlate = document.getElementById("player-vehicle-plate");
      this.elEnemyVehiclePlate = document.getElementById("enemy-vehicle-plate");
      this.elPlayerVehicleLabel = document.getElementById("player-vehicle-label");
      this.elEnemyVehicleLabel = document.getElementById("enemy-vehicle-label");
      this.elPlayerBoardSub = document.getElementById("player-board-sub");
      this.elEnemyBoardSub = document.getElementById("enemy-board-sub");
      this.elPlayerHpBar = document.getElementById("player-hp-bar");
      this.elPlayerHpText = document.getElementById("player-hp-text");
      this.elEnemyHpBar = document.getElementById("enemy-hp-bar");
      this.elEnemyHpText = document.getElementById("enemy-hp-text");
      this.elTurnText = document.getElementById("turn-text");
      this.elPhasePill = document.getElementById("phase-pill");
      this.elBoardsRow = document.getElementById("boards-row");
      this.elPlayerGrid = document.getElementById("player-grid");
      this.elEnemyGrid = document.getElementById("enemy-grid");
      this.elPlayerCompass = document.getElementById("player-compass-wrap");
      this.elEnemyCompass = document.getElementById("enemy-compass-wrap");
      this.elVsDivider = document.getElementById("vs-divider");
      this.elFacingBanner = document.getElementById("facing-banner");
      this.elVsFacingBox = document.getElementById("vs-facing-box");
      this.elVsFacingLabel = this.elVsFacingBox.querySelector(".vs-facing-label");
      this.elVsFacingValue = document.getElementById("vs-facing-value");
      this.elLogPanel = document.getElementById("battle-log-panel");
      this.elLogList = document.getElementById("log-list");
      this.elBtnHelpOpen = document.getElementById("btn-help-open");
      this.elBtnLogToggle = document.getElementById("btn-log-toggle");
      this.elBtnBgmToggle = document.getElementById("btn-bgm-toggle");
      this.elBtnSeToggle = document.getElementById("btn-se-toggle");
      this.elManaPanel = document.querySelector(".mana-panel");
      this.elManaText = document.getElementById("mana-text");
      this.elManaGems = document.getElementById("mana-gems");
      this.elDeckPileText = document.getElementById("deck-pile-text");
      this.elBtnDeckOpen = document.getElementById("btn-deck-open");
      this.elHandCards = document.getElementById("hand-cards");
      this.elHudBottom = document.getElementById("hud-bottom");
      this.elBtnBattle = document.getElementById("btn-battle");
      this.elInspectBar = document.getElementById("inspect-bar");
      this.elTipPopover = document.getElementById("tip-popover");
      this.elTipPopoverTitle = document.getElementById("tip-popover-title");
      this.elTipPopoverBody = document.getElementById("tip-popover-body");
      this.elBtnTipClose = document.getElementById("btn-tip-close");
      this.elTitleOverlay = document.getElementById("title-overlay");
      this.elTitleRecord = document.getElementById("title-record");
      this.elDraftOverlay = document.getElementById("draft-overlay");
      this.elDraftFrame = document.getElementById("draft-frame");
      this.elDraftTitleText = document.getElementById("draft-title-text");
      this.elDraftStep = document.getElementById("draft-step");
      this.elDraftSub = document.getElementById("draft-sub");
      this.elDraftSelectedVehicle = document.getElementById("draft-selected-vehicle");
      this.elDraftChoices = document.getElementById("draft-choices");
      this.elRewardOverlay = document.getElementById("reward-overlay");
      this.elRewardBadge = document.getElementById("reward-badge");
      this.elRewardTitle = document.getElementById("reward-title");
      this.elRewardSummaryStrip = document.getElementById("reward-summary-strip");
      this.elRewardHealBanner = document.getElementById("reward-heal-banner");
      this.elRewardChoices = document.getElementById("reward-choices");
      this.elBtnRewardDeck = document.getElementById("btn-reward-deck");
      this.elBtnRewardSkip = document.getElementById("btn-reward-skip");
      this.elResultOverlay = document.getElementById("result-overlay");
      this.elResultBadge = document.getElementById("result-badge");
      this.elResultTitle = document.getElementById("result-title");
      this.elResultDesc = document.getElementById("result-desc");
      this.elBtnTabReport = document.getElementById("btn-tab-report");
      this.elBtnTabLog = document.getElementById("btn-tab-log");
      this.elResultPanelReport = document.getElementById("result-panel-report");
      this.elResultPanelLog = document.getElementById("result-panel-log");
      this.elResultReportBox = document.getElementById("result-report-box");
      this.elResultLogMeta = document.getElementById("result-log-meta");
      this.elResultLogList = document.getElementById("result-log-list");
      this.elResultMiniBar = document.getElementById("result-mini-bar");
      this.elResultMiniLabel = document.getElementById("result-mini-label");
      this.elDismissModal = document.getElementById("dismiss-modal");
      this.elDismissUnitInfo = document.getElementById("dismiss-unit-info");
      this.elDismissDesc = document.getElementById("dismiss-modal-desc");
      this.elDismissHpPreview = document.getElementById("dismiss-hp-preview");
      this.elBtnDismissConfirm = document.getElementById("btn-dismiss-confirm");
      this.elBtnDismissCancel = document.getElementById("btn-dismiss-cancel");
      this.elResetScoreModal = document.getElementById("reset-score-modal");
      this.elBtnResetScoreConfirm = document.getElementById("btn-reset-score-confirm");
      this.elBtnResetScoreCancel = document.getElementById("btn-reset-score-cancel");
      this.elUnitDetailModal = document.getElementById("unit-detail-modal");
      this.elUnitDetailKicker = document.getElementById("unit-detail-kicker");
      this.elUnitDetailTitle = document.getElementById("unit-detail-title");
      this.elUnitDetailBody = document.getElementById("unit-detail-body");
      this.elUnitDetailActions = document.getElementById("unit-detail-actions");
      this.elBtnUnitDetailClose = document.getElementById("btn-unit-detail-close");
      this.elDeckModal = document.getElementById("deck-modal");
      this.elDeckSummaryStrip = document.getElementById("deck-summary-strip");
      this.elBtnDeckTabPile = document.getElementById("btn-deck-tab-pile");
      this.elBtnDeckTabFull = document.getElementById("btn-deck-tab-full");
      this.elDeckCardList = document.getElementById("deck-card-list");
      this.elHelpModal = document.getElementById("help-modal");
      this.elBtnHelpTabKeywords = document.getElementById("btn-help-tab-keywords");
      this.elBtnHelpTabRules = document.getElementById("btn-help-tab-rules");
      this.elBtnHelpTabVehicles = document.getElementById("btn-help-tab-vehicles");
      this.elHelpBody = document.getElementById("help-body");
      this.elRankingNicknameInput = document.getElementById("ranking-nickname-input");
      this.elBtnSubmitRanking = document.getElementById("btn-submit-ranking");
      this.elBtnResultRanking = document.getElementById("btn-result-ranking");
      this.elRankingSubmitStatus = document.getElementById("ranking-submit-status");
      this.elRankingModal = document.getElementById("ranking-modal");
      this.elBtnRankingRefresh = document.getElementById("btn-ranking-refresh");
      this.elRankingModalBody = document.getElementById("ranking-modal-body");
      this.elRankingNicknameInput.value = loadSavedNickname();
      this.elTutorialLayer = document.getElementById("tutorial-layer");
      this.elTutorialBubble = document.getElementById("tutorial-bubble");
      this.elTutorialStepBadge = document.getElementById("tutorial-step-badge");
      this.elTutorialText = document.getElementById("tutorial-text");
      this.elTutorialActions = document.getElementById("tutorial-actions");
      this.elBtnTutorialNext = document.getElementById("btn-tutorial-next");
      this.elBtnTutorialSkip = document.getElementById("btn-tutorial-skip");
      this.elStageEndBar = document.getElementById("stage-end-bar");
      this.elStageEndBadge = document.getElementById("stage-end-badge");
      this.elStageEndText = document.getElementById("stage-end-text");
      this.elBtnToResult = document.getElementById("btn-to-result");
      this.elFlavorOverlay = document.getElementById("flavor-overlay");
      this.elFlavorText = document.getElementById("flavor-text");
      this.elBtnFlavorProceed = document.getElementById("btn-flavor-proceed");
    }
    buildGridsDom() {
      this.elPlayerGrid.innerHTML = "";
      this.elEnemyGrid.innerHTML = "";
      this.playerCellEls = [];
      this.enemyCellEls = [];
      for (let i = 0; i < 9; i++) {
        const pCell = document.createElement("div");
        pCell.className = "grid-cell";
        pCell.dataset.cell = String(i);
        pCell.setAttribute("role", "gridcell");
        pCell.addEventListener("click", () => this.onPlayerCellClick(i));
        pCell.addEventListener("mouseenter", () => this.onCellHover("player", i));
        pCell.addEventListener("mouseleave", () => this.onCellHover(null, null));
        this.elPlayerGrid.appendChild(pCell);
        this.playerCellEls.push(pCell);
        const eCell = document.createElement("div");
        eCell.className = "grid-cell";
        eCell.dataset.cell = String(i);
        eCell.setAttribute("role", "gridcell");
        eCell.addEventListener("click", () => this.onEnemyCellClick(i));
        eCell.addEventListener("mouseenter", () => this.onCellHover("enemy", i));
        eCell.addEventListener("mouseleave", () => this.onCellHover(null, null));
        this.elEnemyGrid.appendChild(eCell);
        this.enemyCellEls.push(eCell);
      }
    }
    bindEvents() {
      const unlockOnce = () => {
        sound.unlock();
        window.removeEventListener("pointerdown", unlockOnce);
        window.removeEventListener("keydown", unlockOnce);
      };
      window.addEventListener("pointerdown", unlockOnce);
      window.addEventListener("keydown", unlockOnce);
      window.addEventListener("resize", () => {
        this.vfx.resize();
        if (this.boardsEngaged && this.engine.playerFacing && this.engine.enemyFacing) {
          const vertical = this.isVerticalClashLayout();
          const pRot = getBoardRotationDeg("player", this.engine.playerFacing, vertical);
          const eRot = getBoardRotationDeg("enemy", this.engine.enemyFacing, vertical);
          this.setBoardRotation(pRot, eRot, true);
        }
        this.syncBoardCenters();
        this.hideTipPopover();
        this.updateTutorialUI();
        this.positionInspectBar();
      });
      this.elBtnTutorialSkip.addEventListener("click", () => {
        sound.unlock();
        sound.playSelect();
        this.skipTutorial();
      });
      this.elBtnTutorialNext.addEventListener("click", () => {
        sound.unlock();
        sound.playSelect();
        this.advanceTutorialByButton();
      });
      this.elBtnToResult.addEventListener("click", () => {
        sound.unlock();
        this.proceedToResult();
      });
      this.elBtnFlavorProceed.addEventListener("click", () => {
        sound.unlock();
        sound.playSelect();
        this.dismissFlavorOverlay();
      });
      document.addEventListener("pointerover", (e) => {
        if (e.pointerType !== "mouse" || this.tipPinned) return;
        const target = e.target?.closest("[data-tip]");
        if (target && target.dataset.tip) {
          this.showTipPopover(target.dataset.tip, target, false);
        }
      });
      document.addEventListener("pointerout", (e) => {
        if (e.pointerType !== "mouse" || this.tipPinned) return;
        const target = e.target?.closest("[data-tip]");
        if (target) {
          const related = e.relatedTarget;
          if (related && (related.closest("[data-tip]") === target || this.elTipPopover.contains(related))) {
            return;
          }
          this.hideTipPopover();
        }
      });
      document.addEventListener("click", (e) => {
        const target = e.target;
        if (!target) return;
        if (this.elTipPopover.contains(target)) return;
        const tipEl = target.closest("[data-tip]");
        if (tipEl && tipEl.dataset.tip) {
          e.stopPropagation();
          e.preventDefault();
          sound.playSelect();
          if (this.tipPinned && this.activeTipKey === tipEl.dataset.tip) {
            this.hideTipPopover();
          } else {
            this.showTipPopover(tipEl.dataset.tip, tipEl, true);
          }
          return;
        }
        if (this.activeTipKey !== null) {
          this.hideTipPopover();
        }
      }, true);
      this.elBtnTipClose.addEventListener("click", () => {
        this.hideTipPopover();
      });
      document.getElementById("btn-start-quick").addEventListener("click", () => {
        sound.unlock();
        sound.playSelect();
        this.startQuickBattle();
      });
      document.getElementById("btn-start-draft").addEventListener("click", () => {
        sound.unlock();
        sound.playSelect();
        this.startDraftMode();
      });
      document.getElementById("btn-title-help").addEventListener("click", () => {
        sound.unlock();
        sound.playSelect();
        this.openHelpModal("keywords");
      });
      document.getElementById("btn-title-ranking").addEventListener("click", () => {
        sound.unlock();
        sound.playSelect();
        this.openRankingModal();
      });
      document.getElementById("btn-score-reset").addEventListener("click", () => {
        sound.unlock();
        sound.playSelect();
        this.openResetScoreModal();
      });
      this.elBtnResetScoreConfirm.addEventListener("click", () => {
        sound.unlock();
        sound.playSelect();
        this.closeResetScoreModal();
        void this.resetAllStats();
      });
      this.elBtnResetScoreCancel.addEventListener("click", () => {
        sound.playSelect();
        this.closeResetScoreModal();
      });
      this.elResetScoreModal.addEventListener("click", (e) => {
        if (e.target === this.elResetScoreModal) {
          this.closeResetScoreModal();
        }
      });
      document.getElementById("btn-replay").addEventListener("click", () => {
        sound.unlock();
        sound.playSelect();
        this.startQuickBattle();
      });
      document.getElementById("btn-mini-replay").addEventListener("click", () => {
        sound.unlock();
        sound.playSelect();
        this.startQuickBattle();
      });
      document.getElementById("btn-to-draft").addEventListener("click", () => {
        sound.unlock();
        sound.playSelect();
        this.startDraftMode();
      });
      this.elBtnRewardDeck.addEventListener("click", () => {
        sound.unlock();
        sound.playSelect();
        this.openDeckModal("full");
      });
      this.elBtnRewardSkip.addEventListener("click", () => {
        sound.unlock();
        sound.playSelect();
        this.pickRewardCard(null);
      });
      this.elBtnTabReport.addEventListener("click", () => {
        sound.playSelect();
        this.resultTab = "report";
        this.applyResultViewState();
      });
      this.elBtnTabLog.addEventListener("click", () => {
        sound.playSelect();
        this.resultTab = "log";
        this.applyResultViewState();
      });
      document.getElementById("btn-result-minimize").addEventListener("click", () => {
        sound.playSelect();
        this.resultMinimized = true;
        if (!this.logEnabled) {
          this.setLogEnabled(true);
        }
        this.applyResultViewState();
      });
      document.getElementById("btn-result-restore").addEventListener("click", () => {
        sound.playSelect();
        this.resultMinimized = false;
        this.applyResultViewState();
      });
      this.elBtnDismissConfirm.addEventListener("click", () => {
        sound.unlock();
        if (this.pendingDismissCell !== null) {
          const cell = this.pendingDismissCell;
          this.closeDismissModal();
          this.dismissUnit(cell);
        }
      });
      this.elBtnDismissCancel.addEventListener("click", () => {
        sound.playSelect();
        this.closeDismissModal();
      });
      this.elDismissModal.addEventListener("click", (e) => {
        if (e.target === this.elDismissModal) {
          this.closeDismissModal();
        }
      });
      this.elBtnUnitDetailClose.addEventListener("click", () => {
        sound.playSelect();
        this.closeUnitDetailModal();
      });
      this.elUnitDetailModal.addEventListener("click", (e) => {
        if (e.target === this.elUnitDetailModal) {
          this.closeUnitDetailModal();
        }
      });
      this.elBtnDeckOpen.addEventListener("click", () => {
        sound.unlock();
        sound.playSelect();
        this.openDeckModal("pile");
      });
      document.getElementById("btn-deck-close").addEventListener("click", () => {
        sound.playSelect();
        this.closeDeckModal();
      });
      this.elDeckModal.addEventListener("click", (e) => {
        if (e.target === this.elDeckModal) {
          this.closeDeckModal();
        }
      });
      this.elBtnDeckTabPile.addEventListener("click", () => {
        sound.playSelect();
        this.deckModalTab = "pile";
        this.renderDeckModal();
      });
      this.elBtnDeckTabFull.addEventListener("click", () => {
        sound.playSelect();
        this.deckModalTab = "full";
        this.renderDeckModal();
      });
      this.elBtnHelpOpen.addEventListener("click", () => {
        sound.unlock();
        sound.playSelect();
        this.openHelpModal("keywords");
      });
      document.getElementById("btn-help-close").addEventListener("click", () => {
        sound.playSelect();
        this.closeHelpModal();
      });
      this.elHelpModal.addEventListener("click", (e) => {
        if (e.target === this.elHelpModal) {
          this.closeHelpModal();
        }
      });
      this.elBtnHelpTabKeywords.addEventListener("click", () => {
        sound.playSelect();
        this.helpModalTab = "keywords";
        this.renderHelpModal();
      });
      this.elBtnHelpTabRules.addEventListener("click", () => {
        sound.playSelect();
        this.helpModalTab = "rules";
        this.renderHelpModal();
      });
      this.elBtnHelpTabVehicles.addEventListener("click", () => {
        sound.playSelect();
        this.helpModalTab = "vehicles";
        this.renderHelpModal();
      });
      this.elBtnResultRanking.addEventListener("click", () => {
        sound.unlock();
        sound.playSelect();
        this.openRankingModal();
      });
      this.elBtnSubmitRanking.addEventListener("click", () => {
        sound.unlock();
        sound.playSelect();
        void this.submitCurrentRunRanking();
      });
      this.elRankingNicknameInput.addEventListener("input", () => {
        saveNickname(this.elRankingNicknameInput.value);
      });
      this.elRankingNicknameInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && !this.elBtnSubmitRanking.disabled) {
          e.preventDefault();
          sound.unlock();
          sound.playSelect();
          void this.submitCurrentRunRanking();
        }
      });
      document.getElementById("btn-ranking-close").addEventListener("click", () => {
        sound.playSelect();
        this.closeRankingModal();
      });
      this.elBtnRankingRefresh.addEventListener("click", () => {
        sound.unlock();
        sound.playSelect();
        void this.refreshRankingModal();
      });
      this.elRankingModal.addEventListener("click", (e) => {
        if (e.target === this.elRankingModal) {
          this.closeRankingModal();
        }
      });
      this.elBtnBattle.addEventListener("click", () => {
        sound.unlock();
        this.startBattlePhase();
      });
      this.elBtnLogToggle.addEventListener("click", () => {
        sound.unlock();
        sound.playSelect();
        this.toggleLog();
      });
      document.getElementById("btn-log-close").addEventListener("click", () => {
        sound.unlock();
        sound.playSelect();
        this.setLogEnabled(false);
      });
      this.elBtnBgmToggle.addEventListener("click", () => {
        sound.unlock();
        this.toggleBgm();
        sound.playSelect();
      });
      this.elBtnSeToggle.addEventListener("click", () => {
        sound.unlock();
        const enabled = this.toggleSe();
        if (enabled) sound.playSelect();
      });
      window.addEventListener("keydown", (e) => {
        const activeEl = document.activeElement;
        if (activeEl && (activeEl.tagName === "INPUT" || activeEl.tagName === "TEXTAREA")) {
          if (e.key === "Escape") {
            activeEl.blur();
          }
          return;
        }
        if (this.flavorOverlayOpen) {
          if (e.key === "Enter" || e.key === " " || e.key === "Escape") {
            e.preventDefault();
            sound.unlock();
            sound.playSelect();
            this.dismissFlavorOverlay();
          }
          return;
        }
        if (e.key === "Escape") {
          if (this.activeTipKey !== null) {
            this.hideTipPopover();
            return;
          }
          if (this.rankingModalOpen) {
            this.closeRankingModal();
            return;
          }
          if (this.resetScoreModalOpen) {
            this.closeResetScoreModal();
            return;
          }
          if (this.helpModalOpen) {
            this.closeHelpModal();
            return;
          }
          if (this.deckModalOpen) {
            this.closeDeckModal();
            return;
          }
          if (this.unitDetailTarget !== null) {
            this.closeUnitDetailModal();
            return;
          }
          if (this.pendingDismissCell !== null) {
            this.closeDismissModal();
            return;
          }
        }
        if (this.rankingModalOpen || this.resetScoreModalOpen || this.pendingDismissCell !== null || this.unitDetailTarget !== null || this.deckModalOpen || this.helpModalOpen) {
          return;
        }
        if (this.engine.isWaitingForResult() && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          sound.unlock();
          this.proceedToResult();
          return;
        }
        if (e.key === "?" || e.key === "/") {
          this.openHelpModal("keywords");
          return;
        }
        if (e.key === "b" || e.key === "B") {
          sound.unlock();
          this.toggleBgm();
          return;
        }
        if (e.key === "m" || e.key === "M") {
          sound.unlock();
          this.toggleSe();
          return;
        }
        if (this.engine.screen !== "playing") return;
        if (e.key >= "1" && e.key <= "5") {
          const idx = Number(e.key) - 1;
          if (idx < this.engine.hand.length) {
            this.onHandCardClick(idx);
          }
        } else if (e.key === "ArrowRight" && this.engine.phase === "deploy") {
          if (this.engine.hand.length > 0) {
            const next = this.engine.selectedHandIndex === null ? 0 : (this.engine.selectedHandIndex + 1) % this.engine.hand.length;
            this.onHandCardClick(next);
          }
        } else if (e.key === "ArrowLeft" && this.engine.phase === "deploy") {
          if (this.engine.hand.length > 0) {
            const prev = this.engine.selectedHandIndex === null ? this.engine.hand.length - 1 : (this.engine.selectedHandIndex - 1 + this.engine.hand.length) % this.engine.hand.length;
            this.onHandCardClick(prev);
          }
        } else if ((e.key === " " || e.key === "Enter") && this.engine.phase === "deploy") {
          e.preventDefault();
          this.startBattlePhase();
        } else if (e.key === "l" || e.key === "L") {
          this.toggleLog();
        } else if (e.key === "d" || e.key === "D") {
          this.openDeckModal("pile");
        }
      });
    }
    // ==================== TIPS POPOVER ====================
    showTipPopover(tipKey, anchorEl, pinned) {
      const def = getTipDef(tipKey);
      if (!def) return;
      this.activeTipKey = tipKey;
      this.tipPinned = pinned;
      this.elTipPopoverTitle.textContent = `${def.icon} ${def.label}`;
      this.elTipPopoverBody.textContent = def.detailDesc;
      this.elTipPopover.classList.remove("hidden");
      const anchor = anchorEl.getBoundingClientRect();
      const popRect = this.elTipPopover.getBoundingClientRect();
      const pad = 10;
      let left = anchor.left + anchor.width / 2 - popRect.width / 2;
      left = Math.max(pad, Math.min(window.innerWidth - popRect.width - pad, left));
      let top = anchor.top - popRect.height - 10;
      if (top < pad) {
        top = anchor.bottom + 10;
      }
      if (top + popRect.height > window.innerHeight - pad) {
        top = Math.max(pad, window.innerHeight - popRect.height - pad);
      }
      this.elTipPopover.style.left = `${Math.round(left)}px`;
      this.elTipPopover.style.top = `${Math.round(top)}px`;
    }
    hideTipPopover() {
      this.activeTipKey = null;
      this.tipPinned = false;
      if (this.elTipPopover) {
        this.elTipPopover.classList.add("hidden");
      }
    }
    // ==================== DECK VIEWER MODAL ====================
    openDeckModal(defaultTab = "pile") {
      this.hideTipPopover();
      this.deckModalOpen = true;
      this.deckModalTab = defaultTab;
      this.elDeckModal.classList.remove("hidden");
      this.renderDeckModal();
      this.updateTutorialUI();
    }
    closeDeckModal() {
      this.deckModalOpen = false;
      this.hideTipPopover();
      if (this.elDeckModal) {
        this.elDeckModal.classList.add("hidden");
      }
      this.updateTutorialUI();
    }
    renderDeckModal() {
      const remainingCount = this.engine.getDeckRemainingCount();
      const totalCount = this.engine.getDeckTotalCount();
      const isPile = this.deckModalTab === "pile";
      this.elBtnDeckTabPile.textContent = `\u6B8B\u308A\u5C71\u672D\uFF08${remainingCount}\u679A\uFF09`;
      this.elBtnDeckTabFull.textContent = `\u30C7\u30C3\u30AD\u5168\u4F53\uFF08${totalCount}\u679A\uFF09`;
      this.elBtnDeckTabPile.classList.toggle("active", isPile);
      this.elBtnDeckTabPile.setAttribute("aria-selected", String(isPile));
      this.elBtnDeckTabFull.classList.toggle("active", !isPile);
      this.elBtnDeckTabFull.setAttribute("aria-selected", String(!isPile));
      const sourceList = isPile ? this.engine.deck : this.engine.runDeck;
      const airCount = sourceList.filter((c) => c.attribute === "air").length;
      const groundCount = sourceList.length - airCount;
      const highCount = sourceList.filter((c) => c.cost >= 6).length;
      this.elDeckSummaryStrip.innerHTML = `
      <span class="deck-stat-chip">\u5C71\u672D <strong>${remainingCount}</strong> / \u7DCF\u6570 <strong>${totalCount}</strong>\u679A</span>
      <span class="deck-stat-chip">\u25B2\u5730\u4E0A <strong>${groundCount}</strong> / \u2727\u7A7A\u4E2D <strong>${airCount}</strong></span>
      <span class="deck-stat-chip">\u2605\u9AD8\uFF7A\uFF7D\uFF84(6\u301C8) <strong>${highCount}</strong>\u679A</span>
    `;
      const grouped = /* @__PURE__ */ new Map();
      for (const c of sourceList) {
        const existing = grouped.get(c.id);
        if (existing) existing.count += 1;
        else grouped.set(c.id, { def: c, count: 1 });
      }
      const sorted = Array.from(grouped.values()).sort((a, b) => {
        const ca = this.engine.getEffectiveCardCost(a.def, "player");
        const cb = this.engine.getEffectiveCardCost(b.def, "player");
        if (ca !== cb) return ca - cb;
        return a.def.name.localeCompare(b.def.name, "ja");
      });
      if (sorted.length === 0) {
        this.elDeckCardList.innerHTML = '<div class="deck-empty-msg">\u73FE\u5728\u306E\u6B8B\u308A\u5C71\u672D\u306F0\u679A\u3067\u3059\uFF08\u6B21\u56DE\u30C9\u30ED\u30FC\u6642\u306B\u30C7\u30C3\u30AD\u5168\u4F53\u304C\u81EA\u52D5\u30EA\u30B7\u30E3\u30C3\u30D5\u30EB\u3055\u308C\u307E\u3059\uFF09</div>';
        return;
      }
      const veh = this.engine.playerVehicleDef;
      this.elDeckCardList.innerHTML = sorted.map(({ def: c, count }) => {
        const effCost = getEffectiveCardCostForVehicle(c, veh);
        const effAt = getEffectiveCardAtForVehicle(c, veh);
        const costClass = effCost < c.cost ? " cost-reduced" : "";
        const atClass = effAt > c.at ? " buffed" : effAt < c.at ? " debuffed" : "";
        const traits = getCardTraitBadges(c);
        const traitHtml = traits.map(
          (t) => `<span class="card-trait-pill tip-badge ${t.cssClass ?? ""}" data-tip="${t.tipKey}">${t.text}</span>`
        ).join("");
        return `
          <div class="deck-card-row type-${c.attackType}${c.cost >= 6 ? " cost-legend" : ""}">
            <div class="deck-row-left">
              <span class="card-cost-gem${c.cost >= 6 ? " cost-gem-legend" : ""}${costClass}">${effCost}</span>
              <div class="deck-row-icon type-${c.attackType}">${renderCardSvgIcon(c.icon)}</div>
              <div class="deck-row-info">
                <div class="deck-row-name-line">
                  <strong class="deck-row-name">${c.name}</strong>
                  <span class="deck-row-count">\xD7${count}</span>
                </div>
                <div class="deck-row-badges">
                  <span class="card-attr-pill pill-attr-${c.attribute} tip-badge" data-tip="${c.attribute}">${ATTRIBUTE_ICON[c.attribute]}${ATTRIBUTE_LABEL[c.attribute]}</span>
                  <span class="card-type-pill pill-type-${c.attackType} tip-badge" data-tip="${c.attackType}">${ATTACK_TYPE_ICON[c.attackType]}${ATTACK_TYPE_LABEL[c.attackType]}</span>
                  <span class="card-range-pill tip-badge" data-tip="${c.attackRange}">${ATTACK_RANGE_LABEL[c.attackRange]}</span>
                  ${traitHtml}
                </div>
              </div>
            </div>
            <div class="deck-row-stats">
              <span class="card-stat-box stat-at${atClass}">AT ${effAt}</span>
              <span class="card-stat-box stat-hp">HP ${c.hp}</span>
            </div>
          </div>
        `;
      }).join("");
    }
    // ==================== HELP MODAL (?) ====================
    openHelpModal(defaultTab = "keywords") {
      this.hideTipPopover();
      this.helpModalOpen = true;
      this.helpModalTab = defaultTab;
      this.elHelpModal.classList.remove("hidden");
      this.renderHelpModal();
      this.updateTutorialUI();
    }
    closeHelpModal() {
      this.helpModalOpen = false;
      this.hideTipPopover();
      if (this.elHelpModal) {
        this.elHelpModal.classList.add("hidden");
      }
      this.updateTutorialUI();
    }
    renderHelpModal() {
      this.elBtnHelpTabKeywords.classList.toggle("active", this.helpModalTab === "keywords");
      this.elBtnHelpTabKeywords.setAttribute("aria-selected", String(this.helpModalTab === "keywords"));
      this.elBtnHelpTabRules.classList.toggle("active", this.helpModalTab === "rules");
      this.elBtnHelpTabRules.setAttribute("aria-selected", String(this.helpModalTab === "rules"));
      this.elBtnHelpTabVehicles.classList.toggle("active", this.helpModalTab === "vehicles");
      this.elBtnHelpTabVehicles.setAttribute("aria-selected", String(this.helpModalTab === "vehicles"));
      if (this.helpModalTab === "keywords") {
        const kwHtml = KEYWORD_TIP_LIST.map(
          (k) => `
          <div class="help-kw-card">
            <div class="help-kw-head">
              <span class="help-kw-badge cat-${k.category}">${k.icon} ${k.label}</span>
              <span class="help-kw-short">${k.shortDesc}</span>
            </div>
            <p class="help-kw-desc">${k.detailDesc}</p>
          </div>
        `
        ).join("");
        this.elHelpBody.innerHTML = `
        <p class="help-intro">\u30B2\u30FC\u30E0\u4E2D\u306E\u30AD\u30FC\u30EF\u30FC\u30C9\u3084\u5C5E\u6027\u30D0\u30C3\u30B8\u3092\u30BF\u30C3\u30D7\uFF08PC\u3067\u306F\u30DB\u30D0\u30FC\uFF09\u3059\u308B\u3068\u3001\u3044\u3064\u3067\u3082\u52B9\u679CTips\u3092\u78BA\u8A8D\u3067\u304D\u307E\u3059\u3002</p>
        <div class="help-kw-grid">${kwHtml}</div>
      `;
      } else if (this.helpModalTab === "rules") {
        this.elHelpBody.innerHTML = `
        <div class="help-rules-list">
          <div class="help-rule-block">
            <h3>1. 3\xD73\u76E4\u9762\u306E\u56DE\u8EE2\u3068\u30E9\u30F3\u30C0\u30E0\u4EA4\u6226\u9762</h3>
            <p>\u300C\u30D0\u30C8\u30EB\u958B\u59CB\u300D\u3092\u62BC\u3059\u3068\u3001\u81EA\u8ECD\u30FB\u6575\u8ECD\u305D\u308C\u305E\u308C\u3067\u300C\u5317\u30FB\u6771\u30FB\u5357\u30FB\u897F\u300D\u304B\u3089\u4EA4\u6226\u9762\u304C\u30E9\u30F3\u30C0\u30E0\u306B1\u9762\u9078\u3070\u308C\u3001\u4E21\u76E4\u9762\u304C\u56DE\u8EE2\u3057\u3066\u6B63\u9762\u5BFE\u5CD9\u3057\u307E\u3059\u3002\u9078\u3070\u308C\u305F3\u30DE\u30B9\u306E\u30E6\u30CB\u30C3\u30C8\u540C\u58EB\u304C\u6FC0\u7A81\u3057\u307E\u3059\u3002</p>
          </div>
          <div class="help-rule-block">
            <h3>2. \u89D2\u30DE\u30B9\u306F\u300C2\u9762\u517C\u4EFB\u300D\u306E\u8981\u6240</h3>
            <p>\u56DB\u9685\uFF08\u5317\u897F\u30FB\u5317\u6771\u30FB\u5357\u897F\u30FB\u5357\u6771\uFF09\u306B\u914D\u7F6E\u3057\u305F\u30E6\u30CB\u30C3\u30C8\u306F\u3001\u96A3\u63A5\u3059\u308B2\u3064\u306E\u4EA4\u6226\u9762\u3069\u3061\u3089\u304C\u9078\u3070\u308C\u3066\u3082\u6226\u95D8\u306B\u53C2\u52A0\u3067\u304D\u307E\u3059\u3002\u4E3B\u529B\u3084\u91CD\u88C5\u30BF\u30F3\u30AF\u306F\u89D2\u30DE\u30B9\u914D\u7F6E\u304C\u5F37\u529B\u3067\u3059\u3002</p>
          </div>
          <div class="help-rule-block">
            <h3>3. \u4EA4\u6226\u6642\u306E\u884C\u52D5\u9806\uFF08\u26A1\u5148\u5236 \u2192 \u901A\u5E38 \u2192 \u30D3\u30FC\u30AF\u30EB\uFF09</h3>
            <p>\u2460\u3010\u5148\u5236\u3011\u3092\u6301\u3064\u30E6\u30CB\u30C3\u30C8\uFF08\u304A\u3088\u3073\u7D05\u84EE\u306E\u7A81\u6483\u6226\u8ECA\uFF09\u304C\u6700\u901F\u3067\u653B\u6483 \u2192 \u2461\u901A\u5E38\u30E6\u30CB\u30C3\u30C8 \u2192 \u2462\u6700\u5F8C\u306B\u901A\u5E38\u306E\u4E2D\u592E\u30D3\u30FC\u30AF\u30EB\u306E\u9806\u306B\u884C\u52D5\u3057\u307E\u3059\u3002\u653B\u6483\u9806\u306F\u6575\u5473\u65B9\u30E9\u30F3\u30C0\u30E0\u3067\u3059\u3002\u5148\u5236\u3067\u6575\u3092\u5012\u305B\u3070\u53CD\u6483\u3092\u53D7\u3051\u307E\u305B\u3093\u3002</p>
          </div>
          <div class="help-rule-block">
            <h3>4. \u624B\u672D\u623B\u3057\uFF06\u5F37\u5236\u6D88\u53BB</h3>
            <p>\u540C\u3058\u30BF\u30FC\u30F3\u306B\u914D\u7F6E\u3057\u305F\u30E6\u30CB\u30C3\u30C8\u306F\u30BF\u30C3\u30D7\u3067\u7121\u6599\u56DE\u53CE\uFF08\u30B3\u30B9\u30C8\u5168\u984D\u8FD4\u9084\uFF09\u53EF\u80FD\u3002\u524D\u30BF\u30FC\u30F3\u4EE5\u524D\u304B\u3089\u3044\u308B\u30E6\u30CB\u30C3\u30C8\u306F\u3001\u81EA\u8ECD\u30D3\u30FC\u30AF\u30EBHP\u3092\u6D88\u8CBB\uFF08\u901A\u5E38HP1\uFF0F\u9B54\u5C0E\u53F8\u4EE4\u8266\u306FHP2\uFF09\u3057\u3066\u5F37\u5236\u6D88\u53BB\u3057\u7A7A\u304D\u30DE\u30B9\u3092\u4F5C\u308C\u307E\u3059\u3002</p>
          </div>
          <div class="help-rule-block">
            <h3>5. \u30C7\u30C3\u30AD\u69CB\u6210\u3068\u52DD\u3061\u629C\u304D\u9023\u6226</h3>
            <p>\u30AF\u30A4\u30C3\u30AF\u30B9\u30BF\u30FC\u30C8\u306F\u300C\u57FA\u672C12\u679A\uFF0B\u6C4E\u7528\u30D3\u30FC\u30AF\u30EB\uFF08AT 2 / HP 25\uFF09\u300D\u3067\u958B\u59CB\u3002\u30C9\u30E9\u30D5\u30C8\u30E2\u30FC\u30C9\u306F\u300C\u57FA\u672C12\u679A\uFF0B\u30C9\u30E9\u30D5\u30C83\u679A\uFF1D15\u679A\u300D\uFF06\u7279\u6B8A\u30D3\u30FC\u30AF\u30EB5\u7A2E\u304B\u3089\u9078\u629E\u3067\u304D\u307E\u3059\u3002\u6575\u30D3\u30FC\u30AF\u30EB\u6483\u7834\u3067\u30B9\u30C6\u30FC\u30B8\u30AF\u30EA\u30A2\u3068\u306A\u308A\u3001\u5831\u916C\u30AB\u30FC\u30C91\u679A\u3092\u30C7\u30C3\u30AD\u306B\u8FFD\u52A0\u3057\u3066\u6B21\u30B9\u30C6\u30FC\u30B8\u3078\u9032\u307F\u307E\u3059\u3002</p>
          </div>
        </div>
      `;
      } else {
        const vehHtml = VEHICLE_DEFS.map(
          (v) => `
          <div class="help-veh-card" style="border-color:${v.accent}88;">
            <div class="help-veh-head">
              <div class="help-veh-icon" style="color:${v.accent};">${renderCardSvgIcon(v.icon)}</div>
              <div>
                <div class="help-veh-name">${v.name}</div>
                <div class="help-veh-stats">\u521D\u671FHP <strong>${v.hp}</strong> \uFF0F AT <strong>${v.at}</strong>${v.firstStrike ? "\uFF08\u26A1\u5148\u5236\uFF09" : ""}${v.armor ? `\uFF08\u{1F6E1}\u91CD\u88C5-${v.armor}\uFF09` : ""}</div>
              </div>
            </div>
            <div class="help-veh-merit">\u25B2 \u5F37\u307F\uFF1A${v.merit}</div>
            <div class="help-veh-demerit">\u25BC \u5236\u7D04\uFF1A${v.demerit}</div>
          </div>
        `
        ).join("");
        this.elHelpBody.innerHTML = `
        <p class="help-intro">\u7279\u6B8A\u30D3\u30FC\u30AF\u30EB5\u7A2E\u306F<strong>\u30C9\u30E9\u30D5\u30C8\u30E2\u30FC\u30C9\u5C02\u7528</strong>\u3067\u3059\uFF08\u30AF\u30A4\u30C3\u30AF\u30B9\u30BF\u30FC\u30C8\u3067\u306F\u6575\u5473\u65B9\u3068\u3082\u306B\u80FD\u529B\u306A\u3057\u306E\u300C\u6C4E\u7528\u30D3\u30FC\u30AF\u30EB AT2/HP25\u300D\u3092\u4F7F\u7528\u3057\u307E\u3059\uFF09\u3002</p>
        <div class="help-veh-grid">${vehHtml}</div>
      `;
      }
    }
    // ==================== ONLINE RANKING MODAL & SUBMISSION ====================
    escapeHtml(str) {
      return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
    }
    getCurrentRunRankingSummary() {
      const report = this.engine.matchReport;
      const hasCurrentRun = this.engine.screen === "gameover" || report !== null;
      const score = report?.score ?? this.engine.score;
      const stage = report?.stageReached ?? this.engine.stage;
      const vehicle = report?.playerVehicleName ?? this.engine.playerVehicleDef.name;
      const mode = this.engine.isQuickStartRun ? "quick" : "draft";
      return { hasCurrentRun, score, stage, vehicle, mode };
    }
    openRankingModal() {
      this.hideTipPopover();
      this.rankingModalOpen = true;
      this.elRankingModal.classList.remove("hidden");
      this.updateTutorialUI();
      void this.refreshRankingModal();
    }
    closeRankingModal() {
      this.rankingModalOpen = false;
      this.hideTipPopover();
      if (this.elRankingModal) {
        this.elRankingModal.classList.add("hidden");
      }
      this.updateTutorialUI();
    }
    async refreshRankingModal() {
      this.rankingLoading = true;
      this.rankingError = null;
      this.elBtnRankingRefresh.disabled = true;
      this.renderRankingModal();
      const result = await fetchOnlineRankings();
      this.rankingLoading = false;
      this.elBtnRankingRefresh.disabled = false;
      if (result.ok) {
        this.rankingEntries = result.entries;
        this.rankingError = null;
      } else {
        this.rankingError = result.errorMessage ?? "\u30AA\u30F3\u30E9\u30A4\u30F3\u30E9\u30F3\u30AD\u30F3\u30B0\u3092\u53D6\u5F97\u3067\u304D\u307E\u305B\u3093\u3067\u3057\u305F\u3002";
      }
      this.renderRankingModal();
    }
    buildLocalFallbackHtml(errorText, copyBtnId, feedbackId) {
      const run = this.getCurrentRunRankingSummary();
      const highScoreVal = Math.max(this.stats.bestScore, run.hasCurrentRun ? run.score : 0);
      const bestStageVal = Math.max(1, this.stats.bestStage, run.hasCurrentRun ? run.stage : 1);
      const currentRunLine = run.hasCurrentRun ? `<span>\u4ECA\u56DE\u306E\u8A18\u9332\uFF1A<strong>${run.score.toLocaleString()} pt</strong>\uFF08STAGE ${run.stage}\uFF0F${this.escapeHtml(run.vehicle)}\uFF0F${formatModeLabel(run.mode)}\uFF09</span>` : "";
      return `
      <div class="ranking-fallback-box">
        <div class="ranking-error-banner">\u26A0 ${this.escapeHtml(errorText)}</div>
        <div class="ranking-local-best">
          <div class="ranking-local-best-title">\u2726 \u30ED\u30FC\u30AB\u30EB\u81EA\u5DF1\u30D9\u30B9\u30C8\u8A18\u9332\uFF08\u30AA\u30D5\u30E9\u30A4\u30F3\u8868\u793A\uFF09</div>
          <div class="ranking-local-best-stats">
            <span>\u81EA\u5DF1\u30D9\u30B9\u30C8\uFF1A<strong>${highScoreVal.toLocaleString()} pt</strong></span>
            <span>\u6700\u9AD8\u5230\u9054\uFF1A<strong>STAGE ${bestStageVal}</strong></span>
            <span>\u901A\u7B97\u30AF\u30EA\u30A2\uFF1A<strong>${this.stats.wins}</strong></span>
            ${currentRunLine}
          </div>
        </div>
        <div class="ranking-copy-row">
          <button type="button" id="${copyBtnId}" class="ranking-copy-btn">\u{1F4CB} \u30B9\u30B3\u30A2\u30C6\u30AD\u30B9\u30C8\u30B3\u30D4\u30FC</button>
          <span id="${feedbackId}" class="ranking-copy-feedback" aria-live="polite"></span>
        </div>
      </div>
    `;
    }
    async copyCurrentScoreText(feedbackEl) {
      const run = this.getCurrentRunRankingSummary();
      const nickname = this.elRankingNicknameInput?.value ?? loadSavedNickname();
      const text = buildShareScoreText({
        hasCurrentRun: run.hasCurrentRun,
        nickname,
        score: run.score,
        stage: run.stage,
        vehicle: run.vehicle,
        mode: run.mode,
        bestScore: Math.max(this.stats.bestScore, run.hasCurrentRun ? run.score : 0),
        bestStage: Math.max(this.stats.bestStage, run.hasCurrentRun ? run.stage : 1),
        wins: this.stats.wins
      });
      const ok = await copyTextToClipboard(text);
      if (feedbackEl) {
        feedbackEl.textContent = ok ? "\u30B9\u30B3\u30A2\u30C6\u30AD\u30B9\u30C8\u3092\u30B3\u30D4\u30FC\u3057\u307E\u3057\u305F\uFF01" : "\u30B3\u30D4\u30FC\u306B\u5931\u6557\u3057\u307E\u3057\u305F\uFF08\u30D6\u30E9\u30A6\u30B6\u6A29\u9650\u3092\u3054\u78BA\u8A8D\u304F\u3060\u3055\u3044\uFF09";
      }
    }
    renderRankingModal() {
      if (this.rankingLoading) {
        this.elRankingModalBody.innerHTML = '<div class="ranking-loading">\u2726 \u30AA\u30F3\u30E9\u30A4\u30F3\u30E9\u30F3\u30AD\u30F3\u30B0\u3092\u8AAD\u307F\u8FBC\u307F\u4E2D\u2026</div>';
        return;
      }
      if (this.rankingError) {
        this.elRankingModalBody.innerHTML = this.buildLocalFallbackHtml(
          this.rankingError,
          "btn-ranking-modal-copy",
          "ranking-modal-copy-feedback"
        );
        const copyBtn = document.getElementById("btn-ranking-modal-copy");
        const feedbackEl = document.getElementById("ranking-modal-copy-feedback");
        copyBtn?.addEventListener("click", () => {
          sound.playSelect();
          void this.copyCurrentScoreText(feedbackEl);
        });
        return;
      }
      if (this.rankingEntries.length === 0) {
        this.elRankingModalBody.innerHTML = '<div class="ranking-empty">\u307E\u3060\u767B\u9332\u3055\u308C\u305F\u30B9\u30B3\u30A2\u304C\u3042\u308A\u307E\u305B\u3093\u3002\u6700\u521D\u306E\u8A18\u9332\u3092\u523B\u307F\u307E\u3057\u3087\u3046\uFF01</div>';
        return;
      }
      const rowsHtml = this.rankingEntries.map((entry) => {
        const rankClass = entry.rank === 1 ? " rank-1" : entry.rank === 2 ? " rank-2" : entry.rank === 3 ? " rank-3" : "";
        const isMine = Boolean(this.lastSubmittedRunId && entry.runId && entry.runId === this.lastSubmittedRunId);
        const modeNorm = String(entry.mode).toLowerCase() === "draft" ? "draft" : "quick";
        return `
          <tr class="${isMine ? "ranking-row-mine" : ""}">
            <td class="ranking-rank-cell"><span class="rank-badge${rankClass}">${entry.rank}</span></td>
            <td class="ranking-name-cell" title="${this.escapeHtml(entry.nickname)}">${this.escapeHtml(entry.nickname)}</td>
            <td class="ranking-score-cell">${entry.score.toLocaleString()} pt</td>
            <td class="ranking-stage-cell">STAGE ${entry.stage}</td>
            <td class="ranking-vehicle-cell">${this.escapeHtml(entry.vehicle)}</td>
            <td><span class="ranking-mode-pill mode-${modeNorm}">${this.escapeHtml(formatModeLabel(entry.mode))}</span></td>
          </tr>
        `;
      }).join("");
      this.elRankingModalBody.innerHTML = `
      <div class="ranking-table-wrap">
        <table class="ranking-table" aria-label="\u30AA\u30F3\u30E9\u30A4\u30F3\u30E9\u30F3\u30AD\u30F3\u30B0\u4E00\u89A7">
          <thead>
            <tr>
              <th>\u9806\u4F4D</th>
              <th>\u30CB\u30C3\u30AF\u30CD\u30FC\u30E0</th>
              <th>SCORE</th>
              <th>STAGE</th>
              <th>\u30D3\u30FC\u30AF\u30EB</th>
              <th>\u30E2\u30FC\u30C9</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    `;
    }
    renderResultRankingBox() {
      const alreadySubmitted = this.submittedRunIds.has(this.currentRunId);
      if (document.activeElement !== this.elRankingNicknameInput && !this.elRankingNicknameInput.value) {
        this.elRankingNicknameInput.value = loadSavedNickname();
      }
      this.elRankingNicknameInput.disabled = this.submittingRanking || alreadySubmitted;
      this.elBtnSubmitRanking.disabled = this.submittingRanking || alreadySubmitted;
      this.elBtnSubmitRanking.classList.toggle("submitted", alreadySubmitted);
      if (this.submittingRanking) {
        this.elBtnSubmitRanking.textContent = "\u9001\u4FE1\u4E2D\u2026";
      } else if (alreadySubmitted) {
        this.elBtnSubmitRanking.textContent = "\u767B\u9332\u6E08\u307F \u2713";
      } else {
        this.elBtnSubmitRanking.textContent = "\u30E9\u30F3\u30AD\u30F3\u30B0\u306B\u767B\u9332";
      }
      if (!this.rankingSubmitMessage) {
        this.elRankingSubmitStatus.innerHTML = "";
        return;
      }
      if (this.rankingSubmitMessage.kind === "ok") {
        this.elRankingSubmitStatus.innerHTML = `<span class="ranking-status-ok">\u2726 ${this.escapeHtml(this.rankingSubmitMessage.text)}</span>`;
      } else if (this.rankingSubmitMessage.kind === "info") {
        this.elRankingSubmitStatus.innerHTML = `<span>${this.escapeHtml(this.rankingSubmitMessage.text)}</span>`;
      } else {
        const highScoreVal = Math.max(this.stats.bestScore, this.engine.score);
        const bestStageVal = Math.max(1, this.stats.bestStage, this.engine.matchReport?.stageReached ?? this.engine.stage);
        this.elRankingSubmitStatus.innerHTML = `
        <span class="ranking-status-err">\u26A0 ${this.escapeHtml(this.rankingSubmitMessage.text)}</span>
        <div class="ranking-inline-fallback">
          <span>\u30ED\u30FC\u30AB\u30EB\u81EA\u5DF1\u30D9\u30B9\u30C8\uFF1A<strong>${highScoreVal.toLocaleString()} pt</strong>\uFF08\u6700\u9AD8 STAGE ${bestStageVal}\uFF09</span>
          <button type="button" id="btn-result-copy-score" class="ranking-copy-btn">\u{1F4CB} \u30B9\u30B3\u30A2\u30C6\u30AD\u30B9\u30C8\u30B3\u30D4\u30FC</button>
          <span id="result-copy-feedback" class="ranking-copy-feedback" aria-live="polite"></span>
        </div>
      `;
        const copyBtn = document.getElementById("btn-result-copy-score");
        const feedbackEl = document.getElementById("result-copy-feedback");
        copyBtn?.addEventListener("click", () => {
          sound.playSelect();
          void this.copyCurrentScoreText(feedbackEl);
        });
      }
    }
    async submitCurrentRunRanking() {
      if (this.submittingRanking || this.submittedRunIds.has(this.currentRunId)) {
        return;
      }
      const rawInput = this.elRankingNicknameInput.value;
      const nickname = sanitizeNickname(rawInput);
      saveNickname(rawInput.trim() ? nickname : "");
      if (!rawInput.trim()) {
        this.elRankingNicknameInput.value = nickname;
      }
      const run = this.getCurrentRunRankingSummary();
      const runId = this.currentRunId;
      this.submittingRanking = true;
      this.rankingSubmitMessage = { kind: "info", text: "\u30AA\u30F3\u30E9\u30A4\u30F3\u30E9\u30F3\u30AD\u30F3\u30B0\u3078\u9001\u4FE1\u4E2D\u2026" };
      this.renderResultRankingBox();
      const res = await submitOnlineScore({
        nickname,
        score: run.score,
        stage: run.stage,
        vehicle: run.vehicle,
        mode: run.mode,
        runId
      });
      this.submittingRanking = false;
      if (res.ok) {
        this.submittedRunIds.add(runId);
        this.lastSubmittedRunId = runId;
        this.rankingSubmitMessage = {
          kind: "ok",
          text: `\u300C${nickname}\u300D\u3067\u30E9\u30F3\u30AD\u30F3\u30B0\u306B\u767B\u9332\u3057\u307E\u3057\u305F\uFF01\u4E00\u89A7\u3092\u66F4\u65B0\u3057\u307E\u3059\u3002`
        };
        this.renderResultRankingBox();
        this.openRankingModal();
      } else {
        this.rankingSubmitMessage = {
          kind: "err",
          text: res.errorMessage ?? "\u9001\u4FE1\u3067\u304D\u307E\u305B\u3093\u3067\u3057\u305F\u3002\u4E0B\u306E\u30B3\u30D4\u30FC\u6A5F\u80FD\u3092\u3054\u5229\u7528\u304F\u3060\u3055\u3044\u3002"
        };
        this.renderResultRankingBox();
      }
    }
    toggleBgm() {
      const enabled = sound.toggleBgm();
      this.applyAudioButtons();
      this.syncWindowState();
      return enabled;
    }
    toggleSe() {
      const enabled = sound.toggleSe();
      this.applyAudioButtons();
      this.syncWindowState();
      return enabled;
    }
    applyAudioButtons() {
      const bgmOn = sound.isBgmEnabled();
      this.elBtnBgmToggle.textContent = bgmOn ? "BGM ON" : "BGM OFF";
      this.elBtnBgmToggle.classList.toggle("active", bgmOn);
      this.elBtnBgmToggle.setAttribute("aria-pressed", String(bgmOn));
      const seOn = sound.isSeEnabled();
      this.elBtnSeToggle.textContent = seOn ? "SE ON" : "SE OFF";
      this.elBtnSeToggle.classList.toggle("active", seOn);
      this.elBtnSeToggle.setAttribute("aria-pressed", String(seOn));
    }
    setLogEnabled(enabled) {
      this.logEnabled = enabled;
      this.applyLogVisibility();
      this.syncWindowState();
      requestAnimationFrame(() => this.syncBoardCenters());
    }
    toggleLog() {
      this.setLogEnabled(!this.logEnabled);
      return this.logEnabled;
    }
    applyLogVisibility() {
      this.elLogPanel.classList.toggle("log-hidden", !this.logEnabled);
      this.elLogPanel.classList.toggle("open", this.logEnabled);
      this.elBtnLogToggle.textContent = this.logEnabled ? "\u30ED\u30B0 ON" : "\u30ED\u30B0 OFF";
      this.elBtnLogToggle.classList.toggle("active", this.logEnabled);
      this.elBtnLogToggle.setAttribute("aria-pressed", String(this.logEnabled));
    }
    applyResultViewState() {
      this.elResultOverlay.classList.toggle("minimized", this.resultMinimized);
      this.elResultMiniBar.classList.toggle("hidden", !this.resultMinimized);
      const isReport = this.resultTab === "report";
      this.elBtnTabReport.classList.toggle("active", isReport);
      this.elBtnTabReport.setAttribute("aria-selected", String(isReport));
      this.elBtnTabLog.classList.toggle("active", !isReport);
      this.elBtnTabLog.setAttribute("aria-selected", String(!isReport));
      this.elResultPanelReport.classList.toggle("hidden", !isReport);
      this.elResultPanelLog.classList.toggle("hidden", isReport);
    }
    setBoardRotation(playerDeg, enemyDeg, engaged) {
      this.playerBoardRot = playerDeg;
      this.enemyBoardRot = enemyDeg;
      this.boardsEngaged = engaged;
      this.applyBoardRotation();
    }
    applyBoardRotation() {
      this.elPlayerCompass.style.setProperty("--board-rot", `${this.playerBoardRot}deg`);
      this.elEnemyCompass.style.setProperty("--board-rot", `${this.enemyBoardRot}deg`);
      this.elBoardsRow.classList.toggle("boards-engaged", this.boardsEngaged);
    }
    async hydrateStats() {
      const loaded = await loadStats();
      if (this.statsResetRequested) {
        return;
      }
      this.stats = {
        wins: Math.max(this.stats.wins, loaded.wins),
        losses: Math.max(this.stats.losses, loaded.losses),
        bestTurnWin: this.stats.bestTurnWin > 0 && loaded.bestTurnWin > 0 ? Math.min(this.stats.bestTurnWin, loaded.bestTurnWin) : Math.max(this.stats.bestTurnWin, loaded.bestTurnWin),
        bestScore: Math.max(this.stats.bestScore, loaded.bestScore),
        bestStage: Math.max(this.stats.bestStage, loaded.bestStage),
        tutorialCompleted: this.stats.tutorialCompleted || loaded.tutorialCompleted
      };
      if (this.stats.tutorialCompleted && this.tutorialStep !== "inactive") {
        this.tutorialSkipped = true;
        this.tutorialStep = "inactive";
        this.updateTutorialUI();
      }
      this.renderTitleRecord();
      this.syncWindowState();
    }
    openResetScoreModal() {
      this.resetScoreModalOpen = true;
      this.elResetScoreModal.classList.remove("hidden");
    }
    closeResetScoreModal() {
      this.resetScoreModalOpen = false;
      this.elResetScoreModal.classList.add("hidden");
    }
    async resetAllStats() {
      this.statsResetRequested = true;
      this.stats = await resetStats();
      this.runStartBestScore = 0;
      this.tutorialSkipped = false;
      this.tutorialStep = "inactive";
      this.renderTitleRecord();
      this.syncWindowState();
    }
    renderTitleRecord() {
      if (this.stats.bestScore > 0 || this.stats.bestStage > 0 || this.stats.wins > 0 || this.stats.losses > 0) {
        const stageStr = this.stats.bestStage > 0 ? `\u6700\u9AD8\u5230\u9054 STAGE ${this.stats.bestStage}` : "\u6700\u9AD8\u5230\u9054 STAGE 1";
        const scoreStr = `\u81EA\u5DF1\u30D9\u30B9\u30C8 ${this.stats.bestScore.toLocaleString()} pt`;
        this.elTitleRecord.textContent = `\u2726 \u5192\u967A\u306E\u8A18\u9332\uFF1A${scoreStr} \uFF5C ${stageStr}\uFF08\u901A\u7B97\u30AF\u30EA\u30A2 ${this.stats.wins}\uFF09`;
      } else {
        this.elTitleRecord.textContent = `\u2726 \u30AF\u30A4\u30C3\u30AF\u30B9\u30BF\u30FC\u30C8\uFF08${INITIAL_BASE_DECK_SIZE}\u679A\u30FB\u6C4E\u7528\u30D3\u30FC\u30AF\u30EB\uFF09\uFF0F\u30C9\u30E9\u30D5\u30C8\u30E2\u30FC\u30C9\uFF08${INITIAL_BASE_DECK_SIZE}\u679A\uFF0B\u30C9\u30E9\u30D5\u30C83\u679A\u30FB\u7279\u6B8A\u30D3\u30FC\u30AF\u30EB5\u7A2E\uFF09`;
      }
    }
    // ==================== RANDOM WORLD-BUILDING FLAVOR OVERLAY ====================
    openFlavorOverlay() {
      this.currentFlavorText = pickRandomFlavorLine(this.currentFlavorText);
      this.flavorOverlayOpen = true;
      this.elFlavorText.textContent = this.currentFlavorText;
      this.elFlavorOverlay.classList.remove("hidden");
      this.updateTutorialUI();
      this.syncWindowState();
    }
    dismissFlavorOverlay() {
      if (!this.flavorOverlayOpen) return;
      this.flavorOverlayOpen = false;
      this.elFlavorOverlay.classList.add("hidden");
      this.updateTutorialUI();
      this.syncBoardCenters();
      this.syncWindowState();
    }
    // ==================== STAGE 1 SPEECH-BUBBLE TUTORIAL ====================
    markTutorialCompleted() {
      this.tutorialSkipped = true;
      this.tutorialStep = "inactive";
      if (!this.stats.tutorialCompleted) {
        this.stats.tutorialCompleted = true;
        saveStats(this.stats).catch(() => {
        });
      }
    }
    skipTutorial() {
      this.markTutorialCompleted();
      this.updateTutorialUI();
      this.syncWindowState();
    }
    advanceTutorialByButton() {
      if (this.tutorialStep === "t1_vehicle") {
        this.tutorialStep = "t1_hand";
      } else if (this.tutorialStep === "t1_hand") {
        this.tutorialStep = "t1_deploy";
      } else if (this.tutorialStep === "t3_clash_1") {
        this.tutorialStep = "t3_clash_2";
      } else if (this.tutorialStep === "t4_turn_end") {
        this.markTutorialCompleted();
      }
      this.updateTutorialUI();
      this.syncWindowState();
    }
    clearTutorialHighlights() {
      document.querySelectorAll(".tutorial-highlight").forEach((el) => {
        el.classList.remove("tutorial-highlight");
      });
    }
    updateTutorialUI() {
      this.clearTutorialHighlights();
      if (!this.elTutorialLayer || !this.elTutorialBubble) return;
      const active = this.tutorialStep !== "inactive" && !this.tutorialSkipped && !this.flavorOverlayOpen && !this.engine.isWaitingForResult() && this.engine.screen === "playing" && this.engine.stage === 1 && !this.deckModalOpen && !this.helpModalOpen && !this.rankingModalOpen && this.unitDetailTarget === null && this.pendingDismissCell === null;
      if (!active) {
        this.elTutorialLayer.classList.add("hidden");
        return;
      }
      const vertical = this.isVerticalClashLayout();
      let badge = "STEP 1 / 4";
      let text = "";
      let buttonLabel = null;
      let anchorEl = null;
      let placement = "above";
      const highlightEls = [];
      switch (this.tutorialStep) {
        case "t1_vehicle":
          badge = "STEP 1 / 4";
          text = "\u3053\u3053\u304C\u3042\u306A\u305F\u306E\u30D3\u30FC\u30AF\u30EB\u3067\u3059\u3002\u4E2D\u592E\u306E\u30D3\u30FC\u30AF\u30EB\u3092\u5B88\u308A\u629C\u304D\u307E\u3057\u3087\u3046";
          buttonLabel = "\u6B21\u3078 \u25B6";
          anchorEl = this.playerCellEls[CENTER_CELL] ?? this.elPlayerGrid;
          if (this.playerCellEls[CENTER_CELL]) highlightEls.push(this.playerCellEls[CENTER_CELL]);
          placement = vertical ? "above" : "right";
          break;
        case "t1_hand":
          badge = "STEP 1 / 4";
          text = "\u3053\u3061\u3089\u304C\u624B\u672D\u3067\u3059\u3002\u30B3\u30B9\u30C8\u5185\u306E\u30AB\u30FC\u30C9\u3092\u9078\u629E\u3067\u304D\u307E\u3059";
          buttonLabel = "\u6B21\u3078 \u25B6";
          anchorEl = this.elHandCards;
          highlightEls.push(this.elHandCards);
          placement = "above";
          break;
        case "t1_deploy":
          badge = "STEP 1 / 4";
          text = "\u30D3\u30FC\u30AF\u30EB\u306E\u5468\u56F2\u306E\u7A7A\u304D\u30DE\u30B9\u306B\u30E6\u30CB\u30C3\u30C8\u3092\u914D\u7F6E\u3057\u307E\u3057\u3087\u3046";
          buttonLabel = null;
          anchorEl = this.elPlayerGrid;
          for (let i = 0; i < 9; i++) {
            if (i !== CENTER_CELL && this.engine.playerBoard[i] === null && this.playerCellEls[i]) {
              highlightEls.push(this.playerCellEls[i]);
            }
          }
          placement = vertical ? "above" : "right";
          break;
        case "t2_battle_btn":
          badge = "STEP 2 / 4";
          text = "\u6E96\u5099\u304C\u3067\u304D\u305F\u3089\u300E\u30D0\u30C8\u30EB\u958B\u59CB\u300F\u30DC\u30BF\u30F3\u3092\u62BC\u3057\u307E\u3057\u3087\u3046\uFF01";
          buttonLabel = null;
          anchorEl = this.elBtnBattle;
          highlightEls.push(this.elBtnBattle);
          placement = "above";
          break;
        case "t3_clash_1":
          badge = "STEP 3 / 4";
          text = "\u304A\u4E92\u3044\u306E\u9663\u5730\u304C\u30E9\u30F3\u30C0\u30E0\u306B\u56DE\u8EE2\u3057\u3001\u5411\u304D\u5408\u3063\u305F\u9762\u540C\u58EB\u3067\u6BB4\u308A\u5408\u3044\u307E\u3059\uFF01";
          buttonLabel = "\u6B21\u3078 \u25B6";
          anchorEl = this.elVsDivider;
          highlightEls.push(this.elVsDivider);
          placement = vertical ? "bottom-bar" : "above";
          break;
        case "t3_clash_2":
          badge = "STEP 3 / 4";
          text = "\u653B\u6483\u9806\u306F\u6575\u5473\u65B9\u30E9\u30F3\u30C0\u30E0(\u30D3\u30FC\u30AF\u30EB\u306F\u6700\u5F8C)\u3067\u3059";
          buttonLabel = null;
          anchorEl = this.elVsDivider;
          highlightEls.push(this.elVsDivider);
          placement = vertical ? "bottom-bar" : "above";
          break;
        case "t4_turn_end":
          badge = "STEP 4 / 4";
          text = "\u30BF\u30FC\u30F3\u7D42\u4E86\u5F8C\u3001\u6700\u5927\u30B3\u30B9\u30C8\u304C1\u5897\u3048\u307E\u3059\u3002\u5F37\u529B\u306A\u30E6\u30CB\u30C3\u30C8\u3092\u51FA\u3057\u3066\u3044\u304D\u307E\u3057\u3087\u3046\uFF01";
          buttonLabel = "OK\uFF01\u7D9A\u3051\u308B";
          anchorEl = this.elManaPanel;
          if (this.elManaPanel) highlightEls.push(this.elManaPanel);
          placement = "above";
          break;
        default:
          this.elTutorialLayer.classList.add("hidden");
          return;
      }
      highlightEls.forEach((el) => el.classList.add("tutorial-highlight"));
      this.elTutorialStepBadge.textContent = badge;
      this.elTutorialText.textContent = text;
      if (buttonLabel) {
        this.elBtnTutorialNext.textContent = buttonLabel;
        this.elTutorialActions.classList.remove("hidden");
      } else {
        this.elTutorialActions.classList.add("hidden");
      }
      this.elTutorialLayer.classList.remove("hidden");
      this.positionTutorialBubble(anchorEl, placement);
    }
    positionTutorialBubble(anchorEl, placement) {
      const bubble = this.elTutorialBubble;
      bubble.classList.remove("arrow-top", "arrow-bottom", "arrow-left", "arrow-right", "arrow-none");
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const pad = 10;
      const gap = 14;
      const bRect = bubble.getBoundingClientRect();
      const bw = bRect.width || 280;
      const bh = bRect.height || 100;
      if (placement === "bottom-bar" || !anchorEl) {
        const left2 = Math.max(pad, Math.min(vw - bw - pad, (vw - bw) / 2));
        const top2 = Math.max(pad, vh - bh - 16);
        bubble.style.left = `${Math.round(left2)}px`;
        bubble.style.top = `${Math.round(top2)}px`;
        bubble.classList.add("arrow-top");
        bubble.style.setProperty("--arrow-offset", "50%");
        return;
      }
      const a = anchorEl.getBoundingClientRect();
      const ax = a.left + a.width / 2;
      const ay = a.top + a.height / 2;
      let left = ax - bw / 2;
      let top = a.top - bh - gap;
      let arrowClass = "arrow-bottom";
      if (placement === "right" && a.right + gap + bw <= vw - pad) {
        left = a.right + gap;
        top = ay - bh / 2;
        arrowClass = "arrow-left";
      } else if (placement === "below" && a.bottom + gap + bh <= vh - pad) {
        left = ax - bw / 2;
        top = a.bottom + gap;
        arrowClass = "arrow-top";
      } else {
        left = ax - bw / 2;
        top = a.top - bh - gap;
        arrowClass = "arrow-bottom";
        if (top < 54) {
          top = a.bottom + gap;
          arrowClass = "arrow-top";
        }
      }
      left = Math.max(pad, Math.min(vw - bw - pad, left));
      top = Math.max(54, Math.min(vh - bh - pad, top));
      bubble.style.left = `${Math.round(left)}px`;
      bubble.style.top = `${Math.round(top)}px`;
      bubble.classList.add(arrowClass);
      if (arrowClass === "arrow-top" || arrowClass === "arrow-bottom") {
        const relX = Math.max(22, Math.min(bw - 22, ax - left));
        bubble.style.setProperty("--arrow-offset", `${Math.round(relX)}px`);
      } else {
        const relY = Math.max(20, Math.min(bh - 20, ay - top));
        bubble.style.setProperty("--arrow-offset", `${Math.round(relY)}px`);
      }
    }
    syncBoardCenters() {
      const circles = [];
      const pRect = this.elPlayerGrid.getBoundingClientRect();
      if (pRect.width > 0 && pRect.height > 0) {
        circles.push({
          x: pRect.left + pRect.width / 2,
          y: pRect.top + pRect.height / 2,
          radius: Math.min(pRect.width, pRect.height) * 0.5,
          tint: "rgba(72, 217, 255, 0.16)"
        });
      }
      const eRect = this.elEnemyGrid.getBoundingClientRect();
      if (eRect.width > 0 && eRect.height > 0) {
        circles.push({
          x: eRect.left + eRect.width / 2,
          y: eRect.top + eRect.height / 2,
          radius: Math.min(eRect.width, eRect.height) * 0.5,
          tint: "rgba(255, 87, 109, 0.16)"
        });
      }
      this.vfx.setBoardCenters(circles);
    }
    getCellCenter(side, cellIndex) {
      const arr = side === "player" ? this.playerCellEls : this.enemyCellEls;
      const el = arr[cellIndex];
      if (!el) return { x: window.innerWidth / 2, y: window.innerHeight / 2 };
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }
    startDraftMode() {
      this.battleQueue = [];
      this.battleStepTimer = 0;
      this.phaseTimer = 0;
      this.activeAttacker = null;
      this.hitCells.clear();
      this.resultMinimized = false;
      this.resultTab = "report";
      this.tutorialStep = "inactive";
      this.flavorOverlayOpen = false;
      this.runStartBestScore = this.stats.bestScore;
      this.currentRunId = generateRunId();
      this.submittingRanking = false;
      this.rankingSubmitMessage = null;
      this.closeDismissModal();
      this.closeUnitDetailModal();
      this.closeDeckModal();
      this.closeHelpModal();
      this.closeRankingModal();
      this.hideTipPopover();
      this.setBoardRotation(0, 0, false);
      this.engine.startDraft();
      this.renderAll();
    }
    startQuickBattle() {
      this.battleQueue = [];
      this.battleStepTimer = 0;
      this.phaseTimer = 0;
      this.activeAttacker = null;
      this.hitCells.clear();
      this.resultMinimized = false;
      this.resultTab = "report";
      this.runStartBestScore = this.stats.bestScore;
      this.currentRunId = generateRunId();
      this.submittingRanking = false;
      this.rankingSubmitMessage = null;
      const shouldShowTutorial = !this.stats.tutorialCompleted;
      this.tutorialSkipped = !shouldShowTutorial;
      this.tutorialStep = shouldShowTutorial ? "t1_vehicle" : "inactive";
      this.closeDismissModal();
      this.closeUnitDetailModal();
      this.closeDeckModal();
      this.closeHelpModal();
      this.closeRankingModal();
      this.hideTipPopover();
      this.setBoardRotation(0, 0, false);
      this.engine.startMatch([], {
        playerVehicle: DEFAULT_VEHICLE_DEF,
        enemyVehicle: DEFAULT_VEHICLE_DEF,
        isQuickStart: true
      });
      this.openFlavorOverlay();
      this.renderAll();
      this.syncBoardCenters();
      requestAnimationFrame(() => this.updateTutorialUI());
    }
    onHandCardClick(index) {
      if (this.engine.screen !== "playing" || this.engine.phase !== "deploy") return;
      const card = this.engine.hand[index];
      if (!card) return;
      const effCost = this.engine.getEffectiveCardCost(card.def, "player");
      if (effCost > this.engine.mana) {
        this.showInspect(`\u30B3\u30B9\u30C8\u4E0D\u8DB3\uFF01\u300C${card.def.name}\u300D\u306B\u306F\u30B3\u30B9\u30C8 ${effCost} \u304C\u5FC5\u8981\u3067\u3059\u3002`);
        return;
      }
      sound.playSelect();
      this.engine.selectHandCard(index);
      if (this.engine.selectedHandIndex !== null) {
        this.showInspect(this.formatCardInspect(card.def));
      } else {
        this.hideInspect();
      }
      this.renderAll();
    }
    onCellHover(side, cellIndex) {
      if (this.isMobileTouchInspectMode()) {
        this.engine.hoveredPlayerCell = null;
        return;
      }
      this.engine.hoveredPlayerCell = side === "player" ? cellIndex : null;
      if (side !== null && cellIndex !== null) {
        const unit = this.engine.getBoard(side)[cellIndex];
        if (unit && this.engine.selectedHandIndex === null) {
          this.showInspect(this.formatUnitInspect(unit));
        } else if (side === "player" && this.engine.selectedHandIndex !== null && cellIndex !== CENTER_CELL) {
          const faces = getFacesForCell(cellIndex).map((f) => FACING_LABEL[f]).join("\u30FB");
          const card = this.engine.hand[this.engine.selectedHandIndex];
          if (card) {
            this.showInspect(
              `[${this.engine.cellLabel(cellIndex)}]\uFF08\u5BFE\u5FDC\u9762\uFF1A${faces}\uFF09\u306B\u300C${card.def.name}\u300D\u3092\u914D\u7F6E\u53EF\u80FD`
            );
          }
        }
      } else if (this.engine.selectedHandIndex === null) {
        this.hideInspect();
      }
      this.renderGrids();
    }
    onPlayerCellClick(cellIndex) {
      if (this.engine.screen !== "playing" && this.engine.screen !== "gameover") return;
      if (this.engine.screen === "playing" && this.engine.phase === "deploy") {
        if (this.engine.selectedHandIndex !== null) {
          const deployed = this.deployCard(this.engine.selectedHandIndex, cellIndex);
          if (deployed) return;
        }
        if (this.isMobileTouchInspectMode()) {
          const unit2 = this.engine.playerBoard[cellIndex];
          if (unit2) {
            this.openUnitDetailModal("player", cellIndex);
          }
          return;
        }
        if (this.engine.canRecallPlayerUnit(cellIndex)) {
          this.recallUnit(cellIndex);
          return;
        }
        const existing = this.engine.playerBoard[cellIndex];
        if (existing && !existing.isVehicle && !existing.justDeployed) {
          this.openDismissModal(cellIndex);
          return;
        }
      }
      const unit = this.engine.playerBoard[cellIndex];
      if (unit) {
        if (this.isMobileTouchInspectMode()) {
          this.openUnitDetailModal("player", cellIndex);
        } else {
          this.showInspect(this.formatUnitInspect(unit));
        }
      }
    }
    onEnemyCellClick(cellIndex) {
      if (this.engine.screen !== "playing" && this.engine.screen !== "gameover") return;
      const unit = this.engine.enemyBoard[cellIndex];
      if (unit) {
        if (this.isMobileTouchInspectMode()) {
          this.openUnitDetailModal("enemy", cellIndex);
        } else {
          this.showInspect(this.formatUnitInspect(unit));
        }
      }
    }
    openUnitDetailModal(side, cellIndex) {
      const unit = this.engine.getBoard(side)[cellIndex];
      if (!unit) return;
      this.hideTipPopover();
      this.hideInspect();
      this.unitDetailTarget = { side, cellIndex };
      const sideLabel = side === "player" ? "\u81EA\u8ECD" : "\u6575\u8ECD";
      const roleLabel = unit.isVehicle ? "\u30D3\u30FC\u30AF\u30EB" : "\u30E6\u30CB\u30C3\u30C8";
      this.elUnitDetailKicker.textContent = `${sideLabel}${roleLabel} \uFF5C [${this.engine.cellLabel(cellIndex)}]`;
      const fullName = unit.isVehicle && unit.vehicleDef ? unit.vehicleDef.name : unit.def.name;
      const shortName = unit.isVehicle && unit.vehicleDef ? unit.vehicleDef.shortName : unit.def.shortName;
      this.elUnitDetailTitle.textContent = fullName;
      const damaged = unit.hp < unit.maxHp;
      const atBuffed = unit.baseAt !== void 0 && unit.at > unit.baseAt;
      const atDebuffed = unit.baseAt !== void 0 && unit.at < unit.baseAt;
      const atNote = atBuffed && unit.baseAt !== void 0 ? ` (\u57FA\u672C${unit.baseAt})` : atDebuffed && unit.baseAt !== void 0 ? ` (\u57FA\u672C${unit.baseAt})` : "";
      const iconStyle = unit.isVehicle && unit.vehicleDef ? `style="color:${unit.vehicleDef.accent}"` : "";
      const iconTypeClass = unit.isVehicle ? "" : ` type-${unit.attackType}`;
      let costStatHtml = "";
      if (!unit.isVehicle) {
        const effCost = this.engine.getEffectiveCardCost(unit.def, side);
        const costText = effCost !== unit.def.cost ? `${unit.def.cost}\u2192${effCost}` : `${unit.def.cost}`;
        costStatHtml = `<span class="unit-detail-stat stat-cost">\u30B3\u30B9\u30C8 ${costText}</span>`;
      }
      let badgesHtml = "";
      let descHtml = "";
      let traitsDetailHtml = "";
      if (unit.isVehicle && unit.vehicleDef) {
        const vDef = unit.vehicleDef;
        const extraBadges = [];
        if (vDef.firstStrike) {
          extraBadges.push('<span class="card-trait-pill pill-first-strike tip-badge" data-tip="first_strike">\u26A1\u5148\u5236</span>');
        }
        if (vDef.armor) {
          extraBadges.push(`<span class="card-trait-pill pill-armor tip-badge" data-tip="heavy_armor">\u{1F6E1}\u91CD\u88C5-${vDef.armor}</span>`);
        }
        badgesHtml = `
        <span class="card-attr-pill pill-attr-ground tip-badge" data-tip="ground">${ATTRIBUTE_ICON.ground}${ATTRIBUTE_LABEL.ground}</span>
        <span class="card-type-pill pill-type-aoe tip-badge" data-tip="aoe">${ATTACK_TYPE_ICON.aoe}${ATTACK_TYPE_LABEL.aoe}</span>
        <span class="card-range-pill tip-badge" data-tip="around">${ATTACK_RANGE_LABEL.around}</span>
        ${extraBadges.join("")}
      `;
        descHtml = `
        <div class="unit-detail-desc-box">
          <div>${vDef.desc}</div>
          <div class="unit-detail-tradeoff">
            <div class="veh-merit">\u25B2 \u5F37\u307F\uFF1A${vDef.merit}</div>
            <div class="veh-demerit">\u25BC \u5236\u7D04\uFF1A${vDef.demerit}</div>
          </div>
        </div>
      `;
      } else {
        const traits = getCardTraitBadges(unit.def);
        const traitBadgesHtml = traits.map(
          (t) => `<span class="card-trait-pill tip-badge ${t.cssClass ?? ""}" data-tip="${t.tipKey}">${t.text}</span>`
        ).join("");
        badgesHtml = `
        <span class="card-attr-pill pill-attr-${unit.attribute} tip-badge" data-tip="${unit.attribute}">${ATTRIBUTE_ICON[unit.attribute]}${ATTRIBUTE_LABEL[unit.attribute]}</span>
        <span class="card-type-pill pill-type-${unit.attackType} tip-badge" data-tip="${unit.attackType}">${ATTACK_TYPE_ICON[unit.attackType]}${ATTACK_TYPE_LABEL[unit.attackType]}</span>
        <span class="card-range-pill tip-badge" data-tip="${unit.attackRange}">${ATTACK_RANGE_LABEL[unit.attackRange]}</span>
        ${traitBadgesHtml}
      `;
        descHtml = `<div class="unit-detail-desc-box">${unit.def.desc}</div>`;
        const seenKeys = /* @__PURE__ */ new Set();
        const detailItems = [];
        for (const t of traits) {
          if (seenKeys.has(t.tipKey)) continue;
          seenKeys.add(t.tipKey);
          const tip = getTipDef(t.tipKey);
          if (tip) {
            detailItems.push(
              `<div class="unit-detail-trait-item"><strong>${tip.icon} ${tip.label}\uFF1A</strong>${tip.detailDesc}</div>`
            );
          }
        }
        if (detailItems.length > 0) {
          traitsDetailHtml = `<div class="unit-detail-traits-list">${detailItems.join("")}</div>`;
        }
      }
      this.elUnitDetailBody.innerHTML = `
      <div class="unit-detail-hero side-${side}">
        <div class="unit-detail-icon${iconTypeClass}" ${iconStyle}>
          ${renderCardSvgIcon(unit.def.icon)}
        </div>
        <div class="unit-detail-identity">
          <div class="unit-detail-name-row">
            <span class="unit-detail-fullname">${fullName}</span>
            <span class="unit-detail-shortname">\u7C21\u6613\u540D\uFF1A${shortName}</span>
          </div>
          <div class="unit-detail-stats-row">
            ${costStatHtml}
            <span class="unit-detail-stat stat-at${atBuffed ? " buffed" : atDebuffed ? " debuffed" : ""}">AT ${unit.at}${atNote}</span>
            <span class="unit-detail-stat stat-hp${damaged ? " damaged" : ""}">HP ${unit.hp} / ${unit.maxHp}</span>
          </div>
        </div>
      </div>
      <div class="unit-detail-badges">${badgesHtml}</div>
      ${descHtml}
      ${traitsDetailHtml}
    `;
      this.elUnitDetailActions.innerHTML = "";
      const canManagePlayerUnit = side === "player" && !unit.isVehicle && this.engine.screen === "playing" && this.engine.phase === "deploy";
      if (canManagePlayerUnit) {
        if (unit.justDeployed) {
          const refund = unit.paidCost ?? this.engine.getEffectiveCardCost(unit.def, "player");
          const btnRecall = document.createElement("button");
          btnRecall.type = "button";
          btnRecall.className = "primary-cta";
          btnRecall.textContent = `\u624B\u672D\u306B\u623B\u3059\uFF08\u30B3\u30B9\u30C8 +${refund} \u8FD4\u9084\uFF09`;
          btnRecall.addEventListener("click", () => {
            sound.unlock();
            this.closeUnitDetailModal();
            this.recallUnit(cellIndex);
          });
          this.elUnitDetailActions.appendChild(btnRecall);
        } else {
          const check = this.engine.canDismissPlayerUnit(cellIndex);
          if (!check.ok) {
            const note = document.createElement("div");
            note.className = "unit-detail-note";
            note.textContent = check.reason ?? `\u81EA\u8ECD\u30D3\u30FC\u30AF\u30EBHP\u4E0D\u8DB3\uFF08HP${check.hpCost + 1}\u4EE5\u4E0A\u304C\u5FC5\u8981\uFF09\u306E\u305F\u3081\u64A4\u9000\u3067\u304D\u307E\u305B\u3093\u3002`;
            this.elUnitDetailActions.appendChild(note);
          }
          const btnRetreat = document.createElement("button");
          btnRetreat.type = "button";
          btnRetreat.className = "danger-cta";
          btnRetreat.textContent = `\u64A4\u9000\u3059\u308B\uFF08HP -${check.hpCost}\uFF09`;
          btnRetreat.disabled = !check.ok;
          btnRetreat.addEventListener("click", () => {
            sound.unlock();
            this.closeUnitDetailModal();
            this.openDismissModal(cellIndex);
          });
          this.elUnitDetailActions.appendChild(btnRetreat);
        }
      }
      sound.playSelect();
      this.elUnitDetailModal.classList.remove("hidden");
      this.updateTutorialUI();
      this.syncWindowState();
    }
    closeUnitDetailModal() {
      this.unitDetailTarget = null;
      this.hideTipPopover();
      if (this.elUnitDetailModal) {
        this.elUnitDetailModal.classList.add("hidden");
      }
      this.updateTutorialUI();
      this.syncWindowState();
    }
    deployCard(handIndex, cellIndex) {
      const unit = this.engine.deployPlayerCard(handIndex, cellIndex);
      if (!unit) return false;
      sound.playDeploy();
      const pos = this.getCellCenter("player", cellIndex);
      this.vfx.spawnDeployEffect(pos.x, pos.y, "player");
      this.hideInspect();
      if (!this.tutorialSkipped && this.engine.stage === 1) {
        if (this.engine.turn === 1 && (this.tutorialStep === "t1_vehicle" || this.tutorialStep === "t1_hand" || this.tutorialStep === "t1_deploy")) {
          this.tutorialStep = "t2_battle_btn";
        } else if (this.tutorialStep === "t4_turn_end") {
          this.markTutorialCompleted();
        }
      }
      this.renderAll();
      return true;
    }
    recallUnit(cellIndex) {
      const unit = this.engine.recallPlayerUnit(cellIndex);
      if (!unit) return false;
      sound.playUndo();
      const refund = unit.paidCost ?? this.engine.getEffectiveCardCost(unit.def, "player");
      const pos = this.getCellCenter("player", cellIndex);
      this.vfx.spawnDamageText(pos.x, pos.y, `+${refund}`, "#4dffb8", "\u624B\u672D\u3078\u623B\u3059");
      this.showInspect(`\u300C${unit.def.name}\u300D\u3092\u624B\u672D\u306B\u623B\u3057\u307E\u3057\u305F\uFF08\u30B3\u30B9\u30C8 +${refund} \u8FD4\u9084\uFF09\u3002`);
      this.renderAll();
      return true;
    }
    openDismissModal(cellIndex) {
      const unit = this.engine.playerBoard[cellIndex];
      if (!unit || unit.isVehicle || unit.justDeployed) return;
      this.pendingDismissCell = cellIndex;
      const check = this.engine.canDismissPlayerUnit(cellIndex);
      const pHp = this.engine.getPlayerVehicleHp();
      const pMax = this.engine.getPlayerVehicleMaxHp();
      const hpCost = check.hpCost;
      this.elDismissUnitInfo.textContent = `[${this.engine.cellLabel(cellIndex)}] ${unit.def.name}\uFF08AT ${unit.at} / HP ${unit.hp}/${unit.maxHp}\uFF09`;
      this.elBtnDismissConfirm.textContent = `\u5F37\u5236\u6D88\u53BB\u3059\u308B\uFF08HP -${hpCost}\uFF09`;
      if (check.ok) {
        this.elDismissDesc.textContent = `\u81EA\u8ECD\u30D3\u30FC\u30AF\u30EB\u306EHP\u3092 ${hpCost} \u6D88\u8CBB\u3057\u3066\u3001\u3053\u306E\u30E6\u30CB\u30C3\u30C8\u3092\u5F37\u5236\u6D88\u53BB\u3057\u307E\u3059\u304B\uFF1F\u6D88\u53BB\u3057\u305F\u30DE\u30B9\u306F\u7A7A\u304D\u30DE\u30B9\u306B\u306A\u308A\u3001\u3053\u306E\u30BF\u30FC\u30F3\u4E2D\u306B\u65B0\u3057\u3044\u30E6\u30CB\u30C3\u30C8\u3092\u914D\u7F6E\u3067\u304D\u307E\u3059\u3002`;
        this.elDismissHpPreview.textContent = `\u81EA\u8ECD\u30D3\u30FC\u30AF\u30EB HP\uFF1A${pHp} \u2192 ${pHp - hpCost} / ${pMax}`;
        this.elDismissHpPreview.classList.remove("blocked");
        this.elBtnDismissConfirm.classList.remove("hidden");
        this.elBtnDismissCancel.textContent = "\u30AD\u30E3\u30F3\u30BB\u30EB";
      } else {
        this.elDismissDesc.textContent = check.reason ?? `\u81EA\u8ECD\u30D3\u30FC\u30AF\u30EB\u306EHP\u304C\u4E0D\u8DB3\u3057\u3066\u3044\u308B\u305F\u3081\u3001\u5F37\u5236\u6D88\u53BB\u306F\u5B9F\u884C\u3067\u304D\u307E\u305B\u3093\u3002`;
        this.elDismissHpPreview.textContent = `\u81EA\u8ECD\u30D3\u30FC\u30AF\u30EB HP\uFF1A${pHp} / ${pMax}\uFF08HP${hpCost + 1}\u4EE5\u4E0A\u304C\u5FC5\u8981\uFF09`;
        this.elDismissHpPreview.classList.add("blocked");
        this.elBtnDismissConfirm.classList.add("hidden");
        this.elBtnDismissCancel.textContent = "\u9589\u3058\u308B";
      }
      sound.playSelect();
      this.elDismissModal.classList.remove("hidden");
    }
    closeDismissModal() {
      this.pendingDismissCell = null;
      if (this.elDismissModal) {
        this.elDismissModal.classList.add("hidden");
      }
    }
    dismissUnit(cellIndex) {
      const hpCost = this.engine.getDismissHpCost();
      const unit = this.engine.dismissPlayerUnit(cellIndex);
      if (!unit) return false;
      sound.playHit(true);
      const cellPos = this.getCellCenter("player", cellIndex);
      this.vfx.spawnDamageText(cellPos.x, cellPos.y, "\u6D88\u53BB", "#ff8c9b", "\u7A7A\u304D\u30DE\u30B9\u78BA\u4FDD");
      const vehPos = this.getCellCenter("player", CENTER_CELL);
      this.vfx.spawnDamageText(vehPos.x, vehPos.y, `-${hpCost}`, "#ffd166", "\u5F37\u5236\u6D88\u53BB\u4EE3\u511F");
      this.vehicleFlashTimer.player = 0.36;
      this.updateVehicleFlash();
      this.showInspect(
        `\u81EA\u8ECD\u30D3\u30FC\u30AF\u30EBHP\u3092${hpCost}\u6D88\u8CBB\u3057\u3001[${this.engine.cellLabel(cellIndex)}] \u306E\u300C${unit.def.name}\u300D\u3092\u5F37\u5236\u6D88\u53BB\u3057\u307E\u3057\u305F\u3002`
      );
      this.renderAll();
      return true;
    }
    startBattlePhase() {
      if (this.engine.screen !== "playing" || this.engine.phase !== "deploy") return;
      this.closeDismissModal();
      this.closeUnitDetailModal();
      this.closeDeckModal();
      this.hideTipPopover();
      this.engine.selectedHandIndex = null;
      this.hideInspect();
      if (!this.tutorialSkipped && this.engine.stage === 1) {
        if (this.engine.turn === 1 && (this.tutorialStep === "t1_vehicle" || this.tutorialStep === "t1_hand" || this.tutorialStep === "t1_deploy" || this.tutorialStep === "t2_battle_btn")) {
          this.tutorialStep = "t3_clash_1";
        } else if (this.tutorialStep === "t4_turn_end") {
          this.markTutorialCompleted();
        }
      }
      this.engine.snapshotTurnStartVehicleHp();
      this.engine.phase = "cpu_deploy";
      this.phaseTimer = 0.35;
      this.engine.addLog(`\u2015\u2015 \u30BF\u30FC\u30F3 ${this.engine.turn} \u4EA4\u6226\u958B\u59CB\uFF01 \u2015\u2015`, "system");
      sound.playSelect();
      this.renderAll();
    }
    executeCpuDeploy() {
      const deployed = this.engine.performCpuDeploy();
      for (const u of deployed) {
        const pos = this.getCellCenter("enemy", u.cellIndex);
        this.vfx.spawnDeployEffect(pos.x, pos.y, "enemy");
      }
      if (deployed.length > 0) {
        sound.playDeploy();
      }
      const { playerFacing, enemyFacing } = this.engine.pickRandomFacings();
      const vertical = this.isVerticalClashLayout();
      const pRot = getBoardRotationDeg("player", playerFacing, vertical);
      const eRot = getBoardRotationDeg("enemy", enemyFacing, vertical);
      this.setBoardRotation(pRot, eRot, true);
      sound.playRotate(false);
      const vsRect = this.elVsDivider.getBoundingClientRect();
      if (vsRect.width > 0) {
        this.vfx.spawnFacingClash(
          vsRect.left + vsRect.width / 2,
          vsRect.top + vsRect.height / 2,
          vertical ? Math.max(160, vsRect.width * 1.1) : Math.max(160, Math.min(vsRect.width, vsRect.height) * 1.4),
          vertical
        );
      }
      this.engine.phase = "facing_reveal";
      this.phaseTimer = this.tutorialStep === "t3_clash_1" ? 1.85 : 0.92;
      this.renderAll();
    }
    beginCombatExchange() {
      this.syncBoardCenters();
      this.engine.phase = "battle";
      if (this.tutorialStep === "t3_clash_1") {
        this.tutorialStep = "t3_clash_2";
      }
      this.battleQueue = this.engine.getTurnCombatQueue();
      this.battleStepTimer = 0.22;
      this.renderAll();
    }
    stepBattleQueue() {
      while (this.battleQueue.length > 0) {
        const next = this.battleQueue.shift();
        const ev = this.engine.resolveSingleAttack(next.uid, next.side);
        if (!ev) continue;
        this.activeAttacker = {
          side: ev.attackerSide,
          cell: ev.attackerCell,
          attackType: ev.attackType
        };
        this.engine.addLog(ev.logText, ev.logKind);
        if (ev.extraLogs) {
          for (const ex of ev.extraLogs) {
            this.engine.addLog(ex.text, ex.kind);
          }
        }
        if (ev.hits.length > 0) {
          if (ev.attackType === "melee") sound.playMelee();
          else if (ev.attackType === "ranged") sound.playRanged();
          else sound.playAoe();
          const from = this.getCellCenter(ev.attackerSide, ev.attackerCell);
          ev.hits.forEach((hit) => {
            const to = this.getCellCenter(hit.side, hit.cell);
            this.vfx.spawnAttackEffect(
              from.x,
              from.y,
              to.x,
              to.y,
              ev.attackType,
              ev.attackerSide,
              ev.attackerIsVehicle,
              () => {
                sound.playHit(hit.killed || hit.cell === CENTER_CELL);
                const color = hit.cell === CENTER_CELL ? "#ffd166" : ev.attackerSide === "player" ? "#6ce8ff" : "#ff7084";
                const sub = hit.killed ? "\u6483\u7834!" : hit.bonusText;
                this.vfx.spawnDamageText(to.x, to.y, `-${hit.amount}`, color, sub);
                this.hitCells.add(`${hit.side}:${hit.cell}`);
                this.hitClearTimer = 0.34;
                if (hit.cell === CENTER_CELL) {
                  this.vehicleFlashTimer[hit.side] = 0.38;
                  this.updateVehicleFlash();
                }
                this.renderGrids();
              }
            );
          });
        }
        const outcome2 = this.engine.checkOutcome();
        this.renderAll();
        if (outcome2) {
          this.battleQueue = [];
          this.activeAttacker = null;
          this.onMatchEnded(outcome2);
          return;
        }
        this.battleStepTimer = 0.56;
        return;
      }
      this.activeAttacker = null;
      const heals = this.engine.applyTurnEndVehicleAbilities();
      if (heals.length > 0) {
        sound.playHeal();
        heals.forEach((h) => {
          const pos = this.getCellCenter(h.side, h.cell);
          this.vfx.spawnDamageText(pos.x, pos.y, `+${h.amount}`, "#5ce6a0", "\u8056\u57DF\u56DE\u5FA9");
        });
      }
      this.engine.logTurnSummary();
      const outcome = this.engine.checkOutcome();
      if (outcome) {
        this.renderAll();
        this.onMatchEnded(outcome);
        return;
      }
      this.engine.phase = "turn_end";
      this.phaseTimer = 0.78;
      this.setBoardRotation(0, 0, false);
      sound.playRotate(true);
      this.renderAll();
    }
    finishTurnReturn() {
      const wasTurn1 = this.engine.turn === 1;
      this.engine.advanceToNextTurn();
      if (wasTurn1 && this.engine.stage === 1 && !this.tutorialSkipped && (this.tutorialStep === "t3_clash_1" || this.tutorialStep === "t3_clash_2")) {
        this.tutorialStep = "t4_turn_end";
      }
      this.renderAll();
      this.syncBoardCenters();
    }
    updateVehicleFlash() {
      this.elPlayerVehiclePlate.classList.toggle("plate-hit", this.vehicleFlashTimer.player > 0);
      this.elEnemyVehiclePlate.classList.toggle("plate-hit", this.vehicleFlashTimer.enemy > 0);
    }
    pickRewardCard(index) {
      const ok = this.engine.pickRewardCard(index);
      if (!ok) return false;
      this.battleQueue = [];
      this.battleStepTimer = 0;
      this.phaseTimer = 0;
      this.activeAttacker = null;
      this.hitCells.clear();
      this.tutorialStep = "inactive";
      this.closeDeckModal();
      this.hideTipPopover();
      this.setBoardRotation(0, 0, false);
      sound.playDeploy();
      this.renderAll();
      this.syncBoardCenters();
      return true;
    }
    onMatchEnded(outcome) {
      this.resultTab = "report";
      this.resultMinimized = false;
      if (outcome === "victory" && this.engine.stage === 1) {
        this.markTutorialCompleted();
      } else {
        this.tutorialStep = "inactive";
      }
      if (this.engine.score > this.stats.bestScore) {
        this.stats.bestScore = this.engine.score;
      }
      if (this.engine.stage > this.stats.bestStage) {
        this.stats.bestStage = this.engine.stage;
      }
      if (outcome === "victory") {
        sound.playVictory();
        this.stats.wins += 1;
        if (this.stats.bestTurnWin === 0 || this.engine.turn < this.stats.bestTurnWin) {
          this.stats.bestTurnWin = this.engine.turn;
        }
      } else {
        sound.playDefeat();
        this.stats.losses += 1;
        if (this.engine.matchReport) {
          this.engine.matchReport.isNewBestScore = this.engine.score > 0 && this.engine.score > this.runStartBestScore;
        }
      }
      saveStats(this.stats).catch(() => {
      });
      this.renderAll();
    }
    proceedToResult() {
      const nextScreen = this.engine.openStageResult();
      if (!nextScreen) return;
      sound.playSelect();
      if (nextScreen === "reward") {
        this.setBoardRotation(0, 0, false);
      }
      this.renderAll();
    }
    formatCardInspect(c) {
      const traits = getCardTraitBadges(c).map((t) => t.text);
      const traitStr = traits.length > 0 ? ` / ${traits.join("\u30FB")}` : "";
      const effCost = this.engine.getEffectiveCardCost(c, "player");
      const effAt = this.engine.getEffectiveCardAt(c, "player");
      const costNote = effCost !== c.cost ? `\u2192${effCost}` : "";
      const atNote = effAt !== c.at ? `\u2192${effAt}` : "";
      return `\u3010${c.name}\u3011\u30B3\u30B9\u30C8${c.cost}${costNote} / AT ${c.at}${atNote} / HP ${c.hp} / ${ATTACK_TYPE_LABEL[c.attackType]}\u30FB${ATTACK_RANGE_LABEL[c.attackRange]}\u30FB${ATTRIBUTE_LABEL[c.attribute]}${traitStr} \u2014 ${c.desc}`;
    }
    formatUnitInspect(u) {
      const side = u.side === "player" ? "\u81EA\u8ECD" : "\u6575\u8ECD";
      if (u.isVehicle && u.vehicleDef) {
        return `[${side}] ${u.vehicleDef.name}\u3010${u.vehicleDef.badge}\u3011(AT ${u.at} / HP ${u.hp}/${u.maxHp}) \u2014 ${u.vehicleDef.desc}`;
      }
      const traits = getCardTraitBadges(u.def).map((t) => t.text);
      const traitStr = traits.length > 0 ? ` / ${traits.join("\u30FB")}` : "";
      let actionHint = "";
      if (this.engine.screen === "playing" && this.engine.phase === "deploy" && u.side === "player") {
        const dismissCost = this.engine.getDismissHpCost();
        if (u.justDeployed) {
          actionHint = " \u3010\u30BF\u30C3\u30D7\u3067\u624B\u672D\u3078\u623B\u3059\uFF08\u30B3\u30B9\u30C8\u8FD4\u9084\uFF09\u3011";
        } else if (this.engine.getPlayerVehicleHp() >= dismissCost + 1) {
          actionHint = ` \u3010\u30BF\u30C3\u30D7\u3067\u5F37\u5236\u6D88\u53BB\uFF08\u81EA\u8ECDHP -${dismissCost}\uFF09\u3011`;
        } else {
          actionHint = ` \u3010\u81EA\u8ECDHP\u4E0D\u8DB3\u306E\u305F\u3081\u5F37\u5236\u6D88\u53BB\u4E0D\u53EF\u3011`;
        }
      }
      return `[${side}] ${u.def.name} (AT ${u.at} / HP ${u.hp}/${u.maxHp} / ${ATTACK_TYPE_LABEL[u.attackType]}\u30FB${ATTACK_RANGE_LABEL[u.attackRange]}\u30FB${ATTRIBUTE_LABEL[u.attribute]}${traitStr}) \u2014 ${u.def.desc}${actionHint}`;
    }
    showInspect(msg) {
      this.elInspectBar.textContent = msg;
      this.elInspectBar.classList.remove("hidden");
      this.positionInspectBar();
    }
    positionInspectBar() {
      if (!this.elInspectBar || this.elInspectBar.classList.contains("hidden")) return;
      if (!this.elHudBottom || !this.elBoardsRow) return;
      const handRect = this.elHudBottom.getBoundingClientRect();
      const boardsRect = this.elBoardsRow.getBoundingClientRect();
      const barRect = this.elInspectBar.getBoundingClientRect();
      const barH = barRect.height || 30;
      if (handRect.height > 0 && boardsRect.height > 0) {
        const gap = handRect.top - boardsRect.bottom;
        let top;
        if (gap >= barH + 4) {
          top = boardsRect.bottom + (gap - barH) / 2;
        } else {
          top = handRect.top - barH - 6;
        }
        top = Math.max(54, Math.min(handRect.top - barH - 4, top));
        this.elInspectBar.style.top = `${Math.round(top)}px`;
        this.elInspectBar.style.bottom = "auto";
      }
    }
    hideInspect() {
      this.elInspectBar.classList.add("hidden");
    }
    update(dt) {
      if (this.paused) return;
      this.vfx.update(dt);
      if (this.hitClearTimer > 0) {
        this.hitClearTimer -= dt;
        if (this.hitClearTimer <= 0) {
          this.hitCells.clear();
          this.renderGrids();
        }
      }
      if (this.vehicleFlashTimer.player > 0 || this.vehicleFlashTimer.enemy > 0) {
        this.vehicleFlashTimer.player = Math.max(0, this.vehicleFlashTimer.player - dt);
        this.vehicleFlashTimer.enemy = Math.max(0, this.vehicleFlashTimer.enemy - dt);
        this.updateVehicleFlash();
      }
      if (this.engine.screen === "playing") {
        if (this.engine.phase === "cpu_deploy") {
          this.phaseTimer -= dt;
          if (this.phaseTimer <= 0) {
            this.executeCpuDeploy();
          }
        } else if (this.engine.phase === "facing_reveal") {
          this.phaseTimer -= dt;
          if (this.phaseTimer <= 0) {
            this.beginCombatExchange();
          }
        } else if (this.engine.phase === "battle") {
          this.battleStepTimer -= dt;
          if (this.battleStepTimer <= 0) {
            this.stepBattleQueue();
          }
        } else if (this.engine.phase === "turn_end") {
          this.phaseTimer -= dt;
          if (this.phaseTimer <= 0) {
            this.finishTurnReturn();
          }
        }
      }
    }
    loop = (ts) => {
      const dt = Math.min(0.05, Math.max(0, (ts - this.lastTs) / 1e3));
      this.lastTs = ts;
      this.update(dt);
      this.vfx.render();
      this.rafId = requestAnimationFrame(this.loop);
    };
    renderAll() {
      this.renderHud();
      this.renderGrids();
      this.renderHand();
      this.renderLog();
      this.renderOverlays();
      if (this.deckModalOpen) {
        this.renderDeckModal();
      }
      this.updateTutorialUI();
      this.syncWindowState();
    }
    renderHud() {
      this.elStageText.textContent = String(this.engine.stage);
      this.elScoreText.textContent = this.engine.score.toLocaleString();
      const pHp = this.engine.getPlayerVehicleHp();
      const pMax = this.engine.getPlayerVehicleMaxHp();
      const pPct = Math.max(0, Math.min(100, pHp / pMax * 100));
      this.elPlayerVehicleLabel.textContent = `\u81EA:${this.engine.playerVehicleDef.shortName}`;
      this.elPlayerHpBar.style.width = `${pPct}%`;
      this.elPlayerHpText.textContent = `${pHp}/${pMax}`;
      this.elPlayerBoardSub.textContent = `${this.engine.playerVehicleDef.name}\uFF08${this.engine.playerVehicleDef.badge}\uFF09`;
      const eHp = this.engine.getEnemyVehicleHp();
      const eMax = this.engine.getEnemyVehicleMaxHp();
      const ePct = Math.max(0, Math.min(100, eHp / eMax * 100));
      this.elEnemyVehicleLabel.textContent = `\u6575:${this.engine.enemyVehicleDef.shortName}`;
      this.elEnemyHpBar.style.width = `${ePct}%`;
      this.elEnemyHpText.textContent = `${eHp}/${eMax}`;
      const stageThreat = this.engine.stage <= 1 ? "" : this.engine.stage === 2 ? " [\u2605\uFF7A\uFF7D\uFF846]" : this.engine.stage === 3 ? " [\u2605\uFF7A\uFF7D\uFF847]" : " [\u2605\uFF7A\uFF7D\uFF848]";
      this.elEnemyBoardSub.textContent = `S${this.engine.stage}\uFF5C${this.engine.enemyVehicleDef.name}${stageThreat}`;
      this.elTurnText.textContent = `${this.engine.turn}/${MAX_TURNS}`;
      const isBattle = this.engine.phase === "battle" || this.engine.phase === "cpu_deploy" || this.engine.phase === "facing_reveal" || this.engine.phase === "turn_end";
      const pFacing = this.engine.playerFacing;
      const eFacing = this.engine.enemyFacing;
      const hasFacings = Boolean(pFacing && eFacing);
      if (this.engine.phase === "turn_end") {
        this.elPhasePill.textContent = "\u76E4\u9762\u5FA9\u5E30\u4E2D";
      } else if (hasFacings && isBattle) {
        this.elPhasePill.textContent = `\u81EA:${FACING_SHORT_LABEL[pFacing]} vs \u6575:${FACING_SHORT_LABEL[eFacing]}`;
      } else {
        this.elPhasePill.textContent = this.engine.phase === "deploy" ? "\u914D\u7F6E\u30D5\u30A7\u30FC\u30BA" : this.engine.phase === "cpu_deploy" ? "\u6575\u8ECD\u5C55\u958B\u4E2D" : this.engine.phase === "victory" ? "\u30B9\u30C6\u30FC\u30B8\u5236\u8987" : "\u9060\u5F81\u7D42\u4E86";
      }
      this.elPhasePill.classList.toggle("battle-mode", isBattle);
      if (hasFacings && this.engine.phase !== "turn_end") {
        this.elVsFacingBox.classList.add("active");
        this.elVsFacingLabel.textContent = "\u81EA vs \u6575";
        this.elVsFacingValue.textContent = `${FACING_SHORT_LABEL[pFacing]} vs ${FACING_SHORT_LABEL[eFacing]}`;
      } else {
        this.elVsFacingBox.classList.remove("active");
        this.elVsFacingLabel.textContent = "\u4EA4\u6226\u9762";
        this.elVsFacingValue.textContent = this.engine.phase === "turn_end" ? "\u5FA9\u5E30\u4E2D" : "\u30E9\u30F3\u30C0\u30E0";
      }
      this.elFacingBanner.classList.toggle(
        "facing-active",
        hasFacings && this.engine.phase !== "turn_end"
      );
      const dismissCost = this.engine.getDismissHpCost();
      if (this.engine.phase === "deploy") {
        if (this.engine.selectedHandIndex !== null) {
          const chosen = this.engine.hand[this.engine.selectedHandIndex];
          this.elFacingBanner.textContent = `\u300C${chosen.def.name}\u300D\u3092\u914D\u7F6E\u3059\u308B\u81EA\u8ECD3\xD73\u306E\u7A7A\u304D\u30DE\u30B9\u3092\u30BF\u30C3\u30D7\u3057\u3066\u304F\u3060\u3055\u3044\uFF08\u89D2\u30DE\u30B9\u306F2\u9762\u517C\u4EFB\uFF01\uFF09`;
        } else {
          this.elFacingBanner.textContent = `STAGE ${this.engine.stage}\uFF1A\u624B\u672D\u3092\u9078\u3093\u3067\u914D\u7F6E\uFF08\u4ECAT\u914D\u7F6E\u306F\u623B\u3059\u30FB\u65E2\u5B58\u306FHP-${dismissCost}\u3067\u6D88\u53BB\u53EF\uFF09\uFF0F\u300C\u30D0\u30C8\u30EB\u958B\u59CB\u300D\u3067\u56DE\u8EE2\u4EA4\u6226\uFF01`;
        }
      } else if (this.engine.phase === "cpu_deploy") {
        this.elFacingBanner.textContent = "\u6575\u8ECD\u304C3\xD73\u9663\u5730\u306B\u30E6\u30CB\u30C3\u30C8\u3092\u5C55\u958B\u3057\u3066\u3044\u307E\u3059\u2026";
      } else if (this.engine.phase === "facing_reveal" && hasFacings) {
        this.elFacingBanner.textContent = `\u2605 \u4EA4\u6226\u9762\u6C7A\u5B9A\uFF01\u81EA\u8ECD\u3010${FACING_LABEL[pFacing]}\u3011 vs \u6575\u8ECD\u3010${FACING_LABEL[eFacing]}\u3011\u2014 \u6B63\u9762\u5BFE\u5CD9\uFF01 \u2605`;
      } else if (this.engine.phase === "battle" && hasFacings) {
        this.elFacingBanner.textContent = `\u4EA4\u6226\u4E2D\uFF01\u81EA\u8ECD\u3010${FACING_LABEL[pFacing]}\u3011 vs \u6575\u8ECD\u3010${FACING_LABEL[eFacing]}\u3011\u2014 \u26A1\u5148\u5236\u304B\u3089\u9806\u306B\u6FC0\u7A81\uFF01`;
      } else if (this.engine.phase === "turn_end") {
        this.elFacingBanner.textContent = "\u30BF\u30FC\u30F3\u4EA4\u6226\u7D42\u4E86 \u2014 \u4E21\u8ECD\u76E4\u9762\u304C\u5143\u306E\u5411\u304D\u3078\u623B\u308A\u307E\u3059\u2026";
      } else if (this.engine.phase === "victory") {
        this.elFacingBanner.textContent = `\u2726 STAGE ${this.engine.stage} \u6C7A\u7740\uFF01\u6575\u8ECD\u30D3\u30FC\u30AF\u30EB\u6483\u7834 \u2014 \u6700\u7D42\u76E4\u9762\u3092\u78BA\u8A8D\u3057\u300C\u30EA\u30B6\u30EB\u30C8\u3078\u300D\u3092\u62BC\u3057\u3066\u304F\u3060\u3055\u3044 \u2726`;
      } else if (this.engine.phase === "defeat") {
        this.elFacingBanner.textContent = `\u2716 STAGE ${this.engine.stage} \u6C7A\u7740\u2026 \u81EA\u8ECD\u30D3\u30FC\u30AF\u30EB\u6483\u7834 \u2014 \u6700\u7D42\u76E4\u9762\u3092\u78BA\u8A8D\u3057\u300C\u30EA\u30B6\u30EB\u30C8\u3078\u300D\u3092\u62BC\u3057\u3066\u304F\u3060\u3055\u3044`;
      }
      this.elManaText.textContent = `${this.engine.mana} / ${this.engine.maxMana}`;
      this.elManaGems.innerHTML = "";
      const gemTotal = Math.max(this.engine.maxMana, this.engine.mana);
      for (let i = 0; i < gemTotal; i++) {
        const gem = document.createElement("span");
        gem.className = `mana-gem${i < this.engine.mana ? " filled" : ""}`;
        this.elManaGems.appendChild(gem);
      }
      const rem = this.engine.getDeckRemainingCount();
      const tot = this.engine.getDeckTotalCount();
      this.elDeckPileText.textContent = `\u5C71\u672D ${rem} / ${tot}`;
      this.elBtnBattle.disabled = this.engine.screen !== "playing" || this.engine.phase !== "deploy";
    }
    renderGrids() {
      const showFacings = this.engine.phase !== "turn_end";
      const playerActiveFaceCells = showFacings && this.engine.playerFacing ? new Set(FACING_CELLS[this.engine.playerFacing]) : /* @__PURE__ */ new Set();
      const enemyActiveFaceCells = showFacings && this.engine.enemyFacing ? new Set(FACING_CELLS[this.engine.enemyFacing]) : /* @__PURE__ */ new Set();
      this.elPlayerCompass.querySelectorAll(".compass-tag").forEach((tag) => {
        tag.classList.toggle(
          "active-facing",
          showFacings && tag.dataset.dir === this.engine.playerFacing
        );
      });
      this.elEnemyCompass.querySelectorAll(".compass-tag").forEach((tag) => {
        tag.classList.toggle(
          "active-facing",
          showFacings && tag.dataset.dir === this.engine.enemyFacing
        );
      });
      const hoveredFaces = this.engine.phase === "deploy" && this.engine.selectedHandIndex !== null && this.engine.hoveredPlayerCell !== null && this.engine.canDeployTo(this.engine.selectedHandIndex, this.engine.hoveredPlayerCell) ? new Set(getFacesForCell(this.engine.hoveredPlayerCell)) : /* @__PURE__ */ new Set();
      this.renderSingleGrid("player", this.playerCellEls, playerActiveFaceCells, hoveredFaces);
      this.renderSingleGrid("enemy", this.enemyCellEls, enemyActiveFaceCells, /* @__PURE__ */ new Set());
    }
    renderSingleGrid(side, cellEls, activeFaceCells, hoveredFaces) {
      const board = this.engine.getBoard(side);
      const isDeployPhase = this.engine.screen === "playing" && this.engine.phase === "deploy";
      for (let i = 0; i < 9; i++) {
        const el = cellEls[i];
        const unit = board[i];
        const deployable = side === "player" && this.engine.selectedHandIndex !== null && this.engine.canDeployTo(this.engine.selectedHandIndex, i);
        const isActiveFace = activeFaceCells.has(i);
        const isAttacking = this.activeAttacker !== null && this.activeAttacker.side === side && this.activeAttacker.cell === i;
        const isHit = this.hitCells.has(`${side}:${i}`);
        const isVehicle = i === CENTER_CELL;
        const isRecallable = Boolean(
          side === "player" && isDeployPhase && unit && !unit.isVehicle && unit.justDeployed
        );
        const isDismissible = Boolean(
          side === "player" && isDeployPhase && unit && !unit.isVehicle && !unit.justDeployed
        );
        const isLegend = Boolean(unit && !unit.isVehicle && unit.def.cost >= 6);
        let isPreviewFace = false;
        if (side === "player" && hoveredFaces.size > 0 && i !== CENTER_CELL) {
          const faces = getFacesForCell(i);
          if (faces.some((f) => hoveredFaces.has(f))) {
            isPreviewFace = true;
          }
        }
        el.className = "grid-cell";
        if (isVehicle) el.classList.add("cell-vehicle", `vehicle-${side}`);
        if (isLegend) el.classList.add("cell-legend");
        if (deployable) el.classList.add("cell-deployable");
        if (isRecallable) el.classList.add("cell-recallable");
        if (isDismissible) el.classList.add("cell-dismissible");
        if (isPreviewFace) el.classList.add("cell-face-preview");
        if (isActiveFace) el.classList.add("cell-active-face");
        if (isAttacking) el.classList.add("cell-attacking");
        if (isHit) el.classList.add("cell-hit");
        const vertical = this.isVerticalClashLayout();
        const lungeDir = vertical ? side === "player" ? "up" : "down" : side === "player" ? "right" : "left";
        const recoilDir = vertical ? side === "player" ? "down" : "up" : side === "player" ? "left" : "right";
        const lungeClass = isAttacking ? ` token-lunge-${this.activeAttacker.attackType} token-lunge-${lungeDir}` : "";
        const recoilClass = isHit ? ` token-hit-recoil token-recoil-${recoilDir}` : "";
        if (!unit) {
          el.innerHTML = `
          <div class="cell-upright">
            <span class="cell-coord">${this.engine.cellLabel(i)}</span>
            <span class="cell-empty-rune">${deployable ? "\uFF0B" : "\xB7"}</span>
          </div>
        `;
        } else if (unit.isVehicle) {
          const hpPct = Math.max(0, Math.min(100, unit.hp / unit.maxHp * 100));
          const vDef = unit.vehicleDef;
          const badgeText = vDef ? vDef.shortBadge : "\u2726\u6A19\u6E96";
          const shortName = vDef ? vDef.shortName : unit.side === "player" ? "\u81EA\u8ECD\u30B3\u30A2" : "\u6575\u8ECD\u30B3\u30A2";
          const emblemColor = vDef ? `style="color:${vDef.accent}"` : "";
          const vehTip = vDef?.armor ? "heavy_armor" : vDef?.firstStrike ? "first_strike" : "";
          const vehTipAttr = vehTip ? `data-tip="${vehTip}"` : "";
          el.innerHTML = `
          <div class="cell-upright">
            <div class="unit-token vehicle-token side-${unit.side}${lungeClass}${recoilClass}">
              <div class="token-top-row">
                <span class="token-pill pill-vehicle">${shortName}</span>
                <span class="token-pill pill-type-aoe${vehTip ? " tip-badge" : ""}" ${vehTipAttr}>${badgeText}</span>
              </div>
              <div class="token-emblem emblem-vehicle side-${unit.side}" ${emblemColor}>
                ${renderCardSvgIcon(unit.def.icon)}
              </div>
              <div class="token-name token-vehicle-mobile-name">${shortName}</div>
              <div class="vehicle-hp-bar-wrap">
                <div class="vehicle-hp-fill side-${unit.side}" style="width:${hpPct}%"></div>
              </div>
              <div class="token-stats-row">
                <span class="stat-pill stat-at">AT ${unit.at}</span>
                <span class="stat-pill stat-hp${unit.hp < unit.maxHp ? " damaged" : ""}">HP ${unit.hp}</span>
              </div>
            </div>
          </div>
        `;
        } else {
          const damaged = unit.hp < unit.maxHp;
          const atBuffed = unit.baseAt !== void 0 && unit.at > unit.baseAt;
          const atDebuffed = unit.baseAt !== void 0 && unit.at < unit.baseAt;
          const armorBadge = unit.armor ? `<span class="token-armor-pip tip-badge" data-tip="heavy_armor">\u{1F6E1}${unit.armor > 1 ? unit.armor : ""}</span>` : "";
          const firstStrikePip = unit.firstStrike ? '<span class="token-first-strike-pip tip-badge" data-tip="first_strike">\u26A1\u5148\u5236</span>' : "";
          const piercePip = unit.pierce && !unit.firstStrike ? '<span class="token-pierce-pip tip-badge" data-tip="pierce">\u27B6\u8CAB\u901A</span>' : "";
          const recallPip = isRecallable ? '<span class="token-recall-badge" title="\u30BF\u30C3\u30D7\u3067\u624B\u672D\u3078\u623B\u3059">\u21A9\u623B\u3059</span>' : "";
          const dismissPip = isDismissible ? `<span class="token-dismiss-pip" title="\u30BF\u30C3\u30D7\u3067\u5F37\u5236\u6D88\u53BB\uFF08HP -${this.engine.getDismissHpCost()}\uFF09">\u2715</span>` : "";
          const legendClass = isLegend ? " token-legend" : "";
          el.innerHTML = `
          <div class="cell-upright">
            <div class="unit-token side-${unit.side} type-${unit.attackType} attr-${unit.attribute}${legendClass}${lungeClass}${recoilClass}">
              <div class="token-top-row">
                <span class="token-pill pill-attr-${unit.attribute}">${ATTRIBUTE_ICON[unit.attribute]}${ATTRIBUTE_LABEL[unit.attribute]}</span>
                <span class="token-pill pill-type-${unit.attackType}">${ATTACK_TYPE_ICON[unit.attackType]}${ATTACK_RANGE_LABEL[unit.attackRange]}</span>
              </div>
              <div class="token-emblem type-${unit.attackType}">
                ${renderCardSvgIcon(unit.def.icon)}
                ${firstStrikePip}
                ${piercePip}
                ${recallPip}
                ${dismissPip}
                ${armorBadge}
              </div>
              <div class="token-name"><span class="token-name-full">${unit.def.name}</span><span class="token-name-short">${unit.def.shortName}</span></div>
              <div class="token-stats-row">
                <span class="stat-pill stat-at${atBuffed ? " buffed" : atDebuffed ? " debuffed" : ""}">AT ${unit.at}</span>
                <span class="stat-pill stat-hp${damaged ? " damaged" : ""}">HP ${unit.hp}</span>
              </div>
            </div>
          </div>
        `;
        }
      }
    }
    renderCardBadgesHtml(c, maxExtra = 2) {
      const traits = getCardTraitBadges(c).slice(0, maxExtra);
      const extraHtml = traits.map(
        (t) => `<span class="card-trait-pill tip-badge ${t.cssClass ?? ""}" data-tip="${t.tipKey}">${t.text}</span>`
      ).join("");
      return `
      <span class="card-type-pill pill-type-${c.attackType} tip-badge" data-tip="${c.attackType}">${ATTACK_TYPE_ICON[c.attackType]}${ATTACK_TYPE_LABEL[c.attackType]}</span>
      <span class="card-range-pill tip-badge" data-tip="${c.attackRange}">${ATTACK_RANGE_LABEL[c.attackRange]}</span>
      ${extraHtml}
    `;
    }
    renderHand() {
      this.elHandCards.innerHTML = "";
      const veh = this.engine.playerVehicleDef;
      this.engine.hand.forEach((hc, idx) => {
        const c = hc.def;
        const effCost = getEffectiveCardCostForVehicle(c, veh);
        const effAt = getEffectiveCardAtForVehicle(c, veh);
        const affordable = this.engine.phase === "deploy" && this.engine.mana >= effCost;
        const selected = this.engine.selectedHandIndex === idx;
        const costReduced = effCost < c.cost;
        const atBuffed = effAt > c.at;
        const atDebuffed = effAt < c.at;
        const isLegend = c.cost >= 6;
        const ribbonHtml = hc.fromReward ? '<span class="card-draft-ribbon reward-ribbon">\u2605\u5831\u916C</span>' : hc.fromDraft ? '<span class="card-draft-ribbon">\u30C9\u30E9\u30D5\u30C8</span>' : isLegend ? '<span class="card-draft-ribbon legend-ribbon">\u2605\u4F1D\u8AAC</span>' : "";
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `hand-card type-${c.attackType} attr-${c.attribute}${selected ? " selected" : ""}${affordable ? "" : " unaffordable"}${hc.fromDraft || hc.fromReward ? " from-draft" : ""}${isLegend ? " cost-legend" : ""}`;
        btn.innerHTML = `
        ${ribbonHtml}
        <div class="card-top-bar">
          <span class="card-cost-gem${isLegend ? " cost-gem-legend" : ""}${costReduced ? " cost-reduced" : ""}" title="\u30B3\u30B9\u30C8">${effCost}</span>
          <span class="card-attr-pill pill-attr-${c.attribute} tip-badge" data-tip="${c.attribute}">${ATTRIBUTE_ICON[c.attribute]} ${ATTRIBUTE_LABEL[c.attribute]}</span>
        </div>
        <div class="card-emblem-row type-${c.attackType}">
          ${renderCardSvgIcon(c.icon)}
        </div>
        <div class="card-title">${c.name}</div>
        <div class="card-tags-row">
          ${this.renderCardBadgesHtml(c, 2)}
        </div>
        <div class="card-stats-footer">
          <span class="card-stat-box stat-at${atBuffed ? " buffed" : atDebuffed ? " debuffed" : ""}">AT ${effAt}</span>
          <span class="card-stat-box stat-hp">HP ${c.hp}</span>
        </div>
      `;
        btn.addEventListener("click", () => this.onHandCardClick(idx));
        btn.addEventListener("mouseenter", () => {
          if (this.engine.selectedHandIndex === null) {
            this.showInspect(this.formatCardInspect(c));
          }
        });
        btn.addEventListener("mouseleave", () => {
          if (this.engine.selectedHandIndex === null) {
            this.hideInspect();
          }
        });
        this.elHandCards.appendChild(btn);
      });
    }
    renderLog() {
      this.elLogList.innerHTML = "";
      for (const entry of this.engine.logs) {
        const li = document.createElement("li");
        li.className = `log-item kind-${entry.kind}`;
        li.textContent = `[S${entry.stage}-T${entry.turn}] ${entry.text}`;
        this.elLogList.appendChild(li);
      }
    }
    renderOverlays() {
      const appEl = document.getElementById("app");
      if (appEl) {
        appEl.classList.toggle("overlay-active", this.engine.screen === "title" || this.engine.screen === "draft");
      }
      this.elTitleOverlay.classList.toggle("hidden", this.engine.screen !== "title");
      this.elDraftOverlay.classList.toggle("hidden", this.engine.screen !== "draft");
      this.elRewardOverlay.classList.toggle("hidden", this.engine.screen !== "reward");
      this.elResultOverlay.classList.toggle("hidden", this.engine.screen !== "gameover");
      this.elFlavorOverlay.classList.toggle("hidden", !this.flavorOverlayOpen);
      const waitingResult = this.engine.isWaitingForResult();
      this.elStageEndBar.classList.toggle("hidden", !waitingResult);
      if (waitingResult) {
        const isWin = this.engine.phase === "victory";
        this.elStageEndBar.classList.toggle("defeat", !isWin);
        this.elStageEndBadge.textContent = isWin ? `\u2726 STAGE ${this.engine.stage} CLEAR \u2726` : `\u2716 STAGE ${this.engine.stage} DEFEAT`;
        this.elStageEndText.textContent = isWin ? "\u6575\u8ECD\u30D3\u30FC\u30AF\u30EB\u3092\u6483\u7834\uFF01\u6700\u7D42\u76E4\u9762\u3092\u78BA\u8A8D\u3057\u305F\u3089\u300C\u30EA\u30B6\u30EB\u30C8\u3078\u300D\u3092\u62BC\u3057\u3066\u304F\u3060\u3055\u3044" : "\u81EA\u8ECD\u30D3\u30FC\u30AF\u30EB\u304C\u6483\u7834\u3055\u308C\u307E\u3057\u305F\u2026 \u6700\u7D42\u76E4\u9762\u3092\u78BA\u8A8D\u3057\u305F\u3089\u300C\u30EA\u30B6\u30EB\u30C8\u3078\u300D\u3092\u62BC\u3057\u3066\u304F\u3060\u3055\u3044";
      }
      if (this.engine.screen === "title") {
        this.renderTitleRecord();
      }
      if (this.engine.screen === "draft") {
        this.renderDraftOverlay();
      }
      if (this.engine.screen === "reward") {
        this.renderRewardOverlay();
      }
      if (this.engine.screen === "gameover") {
        this.renderResultOverlay();
      }
    }
    renderChoiceCardHtml(c, veh, isReward) {
      const effCost = getEffectiveCardCostForVehicle(c, veh);
      const effAt = getEffectiveCardAtForVehicle(c, veh);
      const costReduced = effCost < c.cost;
      const atBuffed = effAt > c.at;
      const atDebuffed = effAt < c.at;
      const isLegend = c.cost >= 6;
      const ribbonText = isReward ? `\u2605\u30B3\u30B9\u30C8${c.cost} \u4F1D\u8AAC\u7D1A` : `\u2605\u30B3\u30B9\u30C8${c.cost} \u5207\u308A\u672D`;
      return `
      ${isLegend ? `<span class="draft-legend-ribbon">${ribbonText}</span>` : ""}
      <div class="card-top-bar" style="width:100%">
        <span class="card-cost-gem${isLegend ? " cost-gem-legend" : ""}${costReduced ? " cost-reduced" : ""}">${effCost}</span>
        <span class="card-attr-pill pill-attr-${c.attribute} tip-badge" data-tip="${c.attribute}">${ATTRIBUTE_ICON[c.attribute]} ${ATTRIBUTE_LABEL[c.attribute]}</span>
      </div>
      <div class="draft-emblem type-${c.attackType}">
        ${renderCardSvgIcon(c.icon)}
      </div>
      <div class="draft-card-name">${c.name}</div>
      <div class="card-tags-row">
        ${this.renderCardBadgesHtml(c, 3)}
      </div>
      <div class="card-stats-footer" style="gap:8px;">
        <span class="card-stat-box stat-at${atBuffed ? " buffed" : atDebuffed ? " debuffed" : ""}">AT ${effAt}${atBuffed ? "\u2191" : atDebuffed ? "\u2193" : ""}</span>
        <span class="card-stat-box stat-hp">HP ${c.hp}</span>
      </div>
      <p class="draft-card-desc">${c.desc}</p>
      ${isReward ? '<span class="reward-pick-cta">\u3053\u306E\u30AB\u30FC\u30C9\u3092\u7372\u5F97\u3057\u3066\u6B21\u6226\u3078</span>' : ""}
    `;
    }
    renderDraftOverlay() {
      const isVehicleStage = this.engine.draftStage === "vehicle";
      this.elDraftFrame.classList.toggle("vehicle-mode", isVehicleStage);
      this.elDraftChoices.classList.toggle("vehicle-choices", isVehicleStage);
      this.elDraftChoices.innerHTML = "";
      if (isVehicleStage) {
        this.elDraftTitleText.textContent = "\u521D\u671F\u30D3\u30FC\u30AF\u30EB\u9078\u629E";
        this.elDraftStep.textContent = "STEP 1 / 4";
        this.elDraftSub.textContent = `\u5F37\u307F\u3068\u660E\u78BA\u306A\u5236\u7D04\u3092\u6301\u30645\u7A2E\u30D3\u30FC\u30AF\u30EB\u304B\u30891\u3064\u9078\u629E\uFF08\u521D\u671F\u30C7\u30C3\u30AD\u306F\u57FA\u672C${INITIAL_BASE_DECK_SIZE}\u679A\uFF0B\u30C9\u30E9\u30D5\u30C83\u679A\uFF1D\u8A08${INITIAL_TOTAL_DECK_SIZE}\u679A\uFF09`;
        this.elDraftSelectedVehicle.classList.add("hidden");
        VEHICLE_DEFS.forEach((v) => {
          const card = document.createElement("button");
          card.type = "button";
          card.className = "draft-card vehicle-card";
          card.style.borderColor = v.accent;
          card.innerHTML = `
          <div class="draft-emblem" style="color:${v.accent};border-color:${v.accent}66;">
            ${renderCardSvgIcon(v.icon)}
          </div>
          <div class="draft-card-name">${v.name}</div>
          <div class="card-stats-footer" style="gap:6px;">
            <span class="card-stat-box stat-at">AT ${v.at}${v.firstStrike ? "\u26A1" : ""}</span>
            <span class="card-stat-box stat-hp">HP ${v.hp}${v.armor ? "\u{1F6E1}" : ""}</span>
          </div>
          <div class="veh-tradeoff-box">
            <div class="veh-merit">\u25B2 ${v.merit}</div>
            <div class="veh-demerit">\u25BC ${v.demerit}</div>
          </div>
        `;
          card.addEventListener("click", () => {
            sound.unlock();
            sound.playSelect();
            this.engine.pickDraftVehicle(v.id);
            this.renderAll();
          });
          this.elDraftChoices.appendChild(card);
        });
        return;
      }
      this.elDraftTitleText.textContent = "\u78BA\u5B9A\u521D\u671F\u624B\u672D\u30C9\u30E9\u30D5\u30C8";
      this.elDraftStep.textContent = `${this.engine.draftRound} / ${this.engine.draftMaxRounds}`;
      this.elDraftSub.textContent = `\u9078\u3093\u30603\u679A\u306F\u57FA\u672C${INITIAL_BASE_DECK_SIZE}\u679A\u306B\u52A0\u308F\u308A\u8A08${INITIAL_TOTAL_DECK_SIZE}\u679A\u306E\u30C7\u30C3\u30AD\u306B\u306A\u308A\u307E\u3059\uFF08\u7B2C1\u30BF\u30FC\u30F3\u521D\u671F\u624B\u672D\u306B\u78BA\u5B9A\uFF01\uFF09`;
      const sv = this.engine.selectedDraftVehicle;
      this.elDraftSelectedVehicle.textContent = `\u9078\u629E\u30D3\u30FC\u30AF\u30EB\uFF1A${sv.name}\uFF08HP ${sv.hp} / AT ${sv.at}\uFF5C${sv.badge}\uFF09`;
      this.elDraftSelectedVehicle.classList.remove("hidden");
      this.engine.draftChoices.forEach((c, idx) => {
        const isLegend = c.cost >= 6;
        const card = document.createElement("button");
        card.type = "button";
        card.className = `draft-card type-${c.attackType}${isLegend ? " cost-legend" : ""}`;
        card.innerHTML = this.renderChoiceCardHtml(c, sv, false);
        card.addEventListener("click", () => {
          sound.unlock();
          sound.playSelect();
          const completed = this.engine.pickDraftCard(idx);
          if (completed) {
            this.runStartBestScore = this.stats.bestScore;
            this.openFlavorOverlay();
          }
          this.renderAll();
          this.syncBoardCenters();
        });
        this.elDraftChoices.appendChild(card);
      });
    }
    renderRewardOverlay() {
      const summary = this.engine.stageClearSummary;
      if (!summary) return;
      this.elRewardBadge.textContent = `\u2726 STAGE ${summary.stage} CLEAR \u2726`;
      this.elRewardTitle.textContent = `STAGE ${summary.stage} \u5236\u8987\uFF01 \u2192 \u6B21\u306F STAGE ${summary.stage + 1}`;
      this.elBtnRewardDeck.textContent = `\u{1F4DA} \u73FE\u5728\u306E\u30C7\u30C3\u30AD\u78BA\u8A8D\uFF08\u5168${this.engine.getDeckTotalCount()}\u679A\uFF09`;
      const displayHighScore = Math.max(this.stats.bestScore, summary.totalScore);
      this.elRewardSummaryStrip.innerHTML = `
      <div class="reward-score-chip">
        <span>\u30B9\u30C6\u30FC\u30B8\u52DD\u5229</span>
        <strong>+${summary.clearBonus.toLocaleString()}</strong>
      </div>
      <div class="reward-score-chip">
        <span>\u901F\u653B\u30DC\u30FC\u30CA\u30B9 (${summary.turnsUsed}T)</span>
        <strong>+${summary.speedBonus.toLocaleString()}</strong>
      </div>
      <div class="reward-score-chip">
        <span>\u6B8BHP\u30DC\u30FC\u30CA\u30B9</span>
        <strong>+${summary.hpBonus.toLocaleString()}</strong>
      </div>
      <div class="reward-score-chip total-chip">
        <span>\u7D2F\u7A4D\u30B9\u30B3\u30A2 / \u6700\u9AD8 ${displayHighScore.toLocaleString()}</span>
        <strong>${summary.totalScore.toLocaleString()} pt</strong>
      </div>
    `;
      this.elRewardHealBanner.innerHTML = summary.healAmount > 0 ? `\u{1F6E1} \u81EA\u8ECD\u30D3\u30FC\u30AF\u30EB\u4FEE\u5FA9\uFF1AHP <strong>${summary.hpBeforeHeal} \u2192 ${summary.hpAfterHeal} / ${summary.hpMax}</strong>\uFF08+${summary.healAmount} \u56DE\u5FA9\uFF09` : `\u{1F6E1} \u81EA\u8ECD\u30D3\u30FC\u30AF\u30EB\u4FEE\u5FA9\uFF1AHP <strong>${summary.hpAfterHeal} / ${summary.hpMax}</strong>\uFF08\u6E80\u30BF\u30F3\u7DAD\u6301\uFF01\uFF09`;
      this.elRewardChoices.innerHTML = "";
      const veh = this.engine.playerVehicleDef;
      summary.rewardChoices.forEach((c, idx) => {
        const isLegend = c.cost >= 6;
        const card = document.createElement("button");
        card.type = "button";
        card.className = `draft-card reward-card type-${c.attackType}${isLegend ? " cost-legend" : ""}`;
        card.innerHTML = this.renderChoiceCardHtml(c, veh, true);
        card.addEventListener("click", () => {
          sound.unlock();
          sound.playSelect();
          this.pickRewardCard(idx);
        });
        this.elRewardChoices.appendChild(card);
      });
    }
    renderResultOverlay() {
      const pHp = this.engine.getPlayerVehicleHp();
      const pMax = this.engine.getPlayerVehicleMaxHp();
      const eHp = this.engine.getEnemyVehicleHp();
      const eMax = this.engine.getEnemyVehicleMaxHp();
      const report = this.engine.matchReport;
      const stageReached = report?.stageReached ?? this.engine.stage;
      const stagesCleared = report?.stagesCleared ?? this.engine.stagesCleared;
      const isNewRecord = Boolean(report?.isNewBestScore);
      this.elResultBadge.textContent = "GAME OVER";
      this.elResultTitle.textContent = `\u9060\u5F81\u7D42\u4E86 \u2014 STAGE ${stageReached} \u5230\u9054`;
      this.elResultTitle.classList.add("defeat");
      this.elResultMiniLabel.textContent = `STAGE ${stageReached} / ${this.engine.score.toLocaleString()} pt`;
      this.elResultMiniLabel.classList.add("defeat");
      this.elResultDesc.textContent = pHp <= 0 ? `STAGE ${stageReached} \u306B\u3066\u81EA\u8ECD\u30D3\u30FC\u30AF\u30EB\u304C\u6483\u7834\u3055\u308C\u307E\u3057\u305F\uFF08\u30AF\u30EA\u30A2\u6570\uFF1A${stagesCleared} \u30B9\u30C6\u30FC\u30B8\uFF09\u3002` : `STAGE ${stageReached} \u306E\u898F\u5B9A${MAX_TURNS}\u30BF\u30FC\u30F3\u304C\u7D42\u4E86\u3057\u307E\u3057\u305F\uFF08\u81EA\u8ECD ${pHp} vs \u6575\u8ECD ${eHp}\uFF09\u3002`;
      const scoreText = `${this.engine.score.toLocaleString()} pt${isNewRecord ? " \u2605NEW RECORD!" : ""}`;
      const highScoreVal = Math.max(this.stats.bestScore, this.engine.score);
      const bestStageVal = Math.max(this.stats.bestStage, stageReached);
      const decisiveText = report?.decisiveAttack ?? "\u4EA4\u6226\u306B\u3088\u308B\u6C7A\u7740";
      const acquiredStr = report && report.acquiredCards.length > 0 ? report.acquiredCards.join("\u30FB") : "\u306A\u3057";
      this.elResultReportBox.innerHTML = `
      <div class="result-score-strip" aria-label="\u30B9\u30B3\u30A2\u30A2\u30BF\u30C3\u30AF\u8A18\u9332">
        <div class="result-score-card">
          <span class="result-score-kicker">\u5230\u9054 STAGE</span>
          <strong class="result-score-main">STAGE ${stageReached}</strong>
          <span class="result-score-sub">\u30AF\u30EA\u30A2 ${stagesCleared} \uFF5C \u6700\u9AD8 S${bestStageVal}</span>
        </div>
        <div class="result-score-card score-primary">
          <span class="result-score-kicker">\u7D2F\u7A4D\u30B9\u30B3\u30A2</span>
          <strong class="result-score-main">${this.engine.score.toLocaleString()} pt</strong>
          ${isNewRecord ? '<span class="result-new-record-pill">\u2605 NEW RECORD!</span>' : `<span class="result-score-sub">\u6483\u7834 ${report?.enemiesDefeated ?? this.engine.enemiesDefeated} \u4F53</span>`}
        </div>
        <div class="result-score-card score-high">
          <span class="result-score-kicker">\u30CF\u30A4\u30B9\u30B3\u30A2</span>
          <strong class="result-score-main">${highScoreVal.toLocaleString()} pt</strong>
          <span class="result-score-sub">\u81EA\u5DF1\u30D9\u30B9\u30C8\u8A18\u9332</span>
        </div>
      </div>
      <div class="report-decisive-row">
        <div class="report-decisive-label">\u6557\u56E0\u30EC\u30DD\u30FC\u30C8 \u2014 \u6C7A\u3081\u624B\u3068\u306A\u3063\u305F\u653B\u6483</div>
        <div class="report-decisive-text">${decisiveText}</div>
      </div>
      <div class="report-grid">
        <div class="report-cell">
          <span class="report-cell-label">\u5230\u9054\u30B9\u30C6\u30FC\u30B8 / \u7D2F\u7A4D\u30B9\u30B3\u30A2</span>
          <span class="report-cell-value">STAGE ${stageReached}\uFF08\u30AF\u30EA\u30A2 ${stagesCleared}\uFF09\uFF5C ${scoreText}</span>
        </div>
        <div class="report-cell">
          <span class="report-cell-label">\u7D2F\u8A08\u30BF\u30FC\u30F3\u6570 / \u6483\u7834\u6570</span>
          <span class="report-cell-value">\u8A08 ${report?.totalRunTurns ?? this.engine.turn} \u30BF\u30FC\u30F3 \uFF5C \u6483\u7834 ${report?.enemiesDefeated ?? this.engine.enemiesDefeated} \u4F53</span>
        </div>
        <div class="report-cell">
          <span class="report-cell-label">\u81EA\u8ECD\uFF1A${this.engine.playerVehicleDef.name}</span>
          <span class="report-cell-value player-val">\u6B8BHP ${pHp} / ${pMax}\uFF08${this.engine.playerVehicleDef.badge}\uFF09</span>
        </div>
        <div class="report-cell">
          <span class="report-cell-label">\u6700\u7D42\u6575\u8ECD\uFF1A${this.engine.enemyVehicleDef.name}</span>
          <span class="report-cell-value enemy-val">\u6B8BHP ${eHp} / ${eMax}\uFF08STAGE ${stageReached}\uFF09</span>
        </div>
        <div class="report-cell">
          <span class="report-cell-label">\u7372\u5F97\u3057\u305F\u5831\u916C\u30AB\u30FC\u30C9</span>
          <span class="report-cell-value">${acquiredStr}</span>
        </div>
      </div>
    `;
      const chronological = [...this.engine.logs].reverse();
      this.elResultLogMeta.textContent = `STAGE 1\u301CSTAGE ${stageReached} \u306E\u5168\u6226\u95D8\u30ED\u30B0\uFF08\u5168${chronological.length}\u4EF6\uFF09\u2014 \u4E0A\u4E0B\u306B\u30B9\u30AF\u30ED\u30FC\u30EB\u3057\u3066\u78BA\u8A8D\u3067\u304D\u307E\u3059`;
      this.elResultLogList.innerHTML = "";
      for (const entry of chronological) {
        const li = document.createElement("li");
        li.className = `log-item kind-${entry.kind}`;
        li.textContent = `[S${entry.stage}-T${entry.turn}] ${entry.text}`;
        this.elResultLogList.appendChild(li);
      }
      this.renderResultRankingBox();
      this.applyResultViewState();
    }
    syncWindowState() {
      if (!window.game) return;
      const playerUnits = this.engine.playerBoard.filter((u) => u && !u.isVehicle).length;
      const enemyUnits = this.engine.enemyBoard.filter((u) => u && !u.isVehicle).length;
      const pHp = this.engine.getPlayerVehicleHp();
      const pMax = this.engine.getPlayerVehicleMaxHp();
      const eHp = this.engine.getEnemyVehicleHp();
      const eMax = this.engine.getEnemyVehicleMaxHp();
      const pendingStageEnd = this.engine.isWaitingForResult() ? this.engine.phase === "victory" ? "victory" : "defeat" : null;
      window.game.state.screen = this.engine.screen;
      window.game.state.phase = this.engine.phase;
      window.game.state.draftStage = this.engine.draftStage;
      window.game.state.stage = this.engine.stage;
      window.game.state.stagesCleared = this.engine.stagesCleared;
      window.game.state.turn = this.engine.turn;
      window.game.state.maxTurns = MAX_TURNS;
      window.game.state.score = this.engine.score;
      window.game.state.bestScore = this.stats.bestScore;
      window.game.state.bestStage = this.stats.bestStage;
      window.game.state.enemiesDefeated = this.engine.enemiesDefeated;
      window.game.state.rewardChoicesCount = this.engine.stageClearSummary?.rewardChoices.length ?? 0;
      window.game.state.lives = pHp;
      window.game.state.playerHp = pHp;
      window.game.state.playerVehicleHp = pHp;
      window.game.state.playerVehicleMaxHp = pMax;
      window.game.state.playerVehicleId = this.engine.playerVehicleDef.id;
      window.game.state.enemyVehicleHp = eHp;
      window.game.state.enemyVehicleMaxHp = eMax;
      window.game.state.enemyVehicleId = this.engine.enemyVehicleDef.id;
      window.game.state.coreHp = eHp;
      window.game.state.coreMaxHp = eMax;
      window.game.state.currentFacing = this.engine.currentFacing;
      window.game.state.playerFacing = this.engine.playerFacing;
      window.game.state.enemyFacing = this.engine.enemyFacing;
      window.game.state.playerBoardRot = this.playerBoardRot;
      window.game.state.enemyBoardRot = this.enemyBoardRot;
      window.game.state.isVerticalClash = this.isVerticalClashLayout();
      window.game.state.isQuickStart = this.engine.isQuickStartRun;
      window.game.state.tutorialStep = this.tutorialStep;
      window.game.state.tutorialCompleted = this.stats.tutorialCompleted;
      window.game.state.flavorOverlayOpen = this.flavorOverlayOpen;
      window.game.state.currentFlavorText = this.currentFlavorText;
      window.game.state.pendingStageEnd = pendingStageEnd;
      window.game.state.unitDetailModalOpen = this.unitDetailTarget !== null;
      window.game.state.logEnabled = this.logEnabled;
      window.game.state.bgmEnabled = sound.isBgmEnabled();
      window.game.state.seEnabled = sound.isSeEnabled();
      window.game.state.cardPoolSize = CARD_POOL.length;
      window.game.state.deckRemaining = this.engine.getDeckRemainingCount();
      window.game.state.deckTotal = this.engine.getDeckTotalCount();
      window.game.state.mana = this.engine.mana;
      window.game.state.maxMana = this.engine.maxMana;
      window.game.state.handCount = this.engine.hand.length;
      window.game.state.playerUnits = playerUnits;
      window.game.state.enemyUnits = enemyUnits;
      window.game.state.player = { x: 0, y: 0, hp: pHp };
    }
    registerWindowHandle() {
      window.game = {
        state: {
          screen: this.engine.screen,
          phase: this.engine.phase,
          draftStage: this.engine.draftStage,
          stage: this.engine.stage,
          stagesCleared: this.engine.stagesCleared,
          turn: this.engine.turn,
          maxTurns: MAX_TURNS,
          score: this.engine.score,
          bestScore: this.stats.bestScore,
          bestStage: this.stats.bestStage,
          enemiesDefeated: this.engine.enemiesDefeated,
          rewardChoicesCount: 0,
          lives: VEHICLE_MAX_HP,
          playerHp: VEHICLE_MAX_HP,
          playerVehicleHp: VEHICLE_MAX_HP,
          playerVehicleMaxHp: VEHICLE_MAX_HP,
          playerVehicleId: this.engine.playerVehicleDef.id,
          enemyVehicleHp: VEHICLE_MAX_HP,
          enemyVehicleMaxHp: VEHICLE_MAX_HP,
          enemyVehicleId: this.engine.enemyVehicleDef.id,
          coreHp: VEHICLE_MAX_HP,
          coreMaxHp: VEHICLE_MAX_HP,
          currentFacing: null,
          playerFacing: null,
          enemyFacing: null,
          playerBoardRot: 0,
          enemyBoardRot: 0,
          isVerticalClash: this.isVerticalClashLayout(),
          isQuickStart: this.engine.isQuickStartRun,
          tutorialStep: this.tutorialStep,
          tutorialCompleted: this.stats.tutorialCompleted,
          flavorOverlayOpen: this.flavorOverlayOpen,
          currentFlavorText: this.currentFlavorText,
          pendingStageEnd: null,
          logEnabled: this.logEnabled,
          bgmEnabled: sound.isBgmEnabled(),
          seEnabled: sound.isSeEnabled(),
          cardPoolSize: CARD_POOL.length,
          deckRemaining: this.engine.getDeckRemainingCount(),
          deckTotal: this.engine.getDeckTotalCount(),
          mana: this.engine.mana,
          maxMana: this.engine.maxMana,
          handCount: this.engine.hand.length,
          playerUnits: 0,
          enemyUnits: 0,
          player: { x: 0, y: 0, hp: VEHICLE_MAX_HP }
        },
        sim: (seconds) => {
          const steps = Math.max(1, Math.ceil(seconds / 0.05));
          const dt = seconds / steps;
          for (let i = 0; i < steps; i++) {
            this.update(dt);
          }
          this.vfx.render();
        },
        pause: () => {
          this.paused = true;
        },
        resume: () => {
          this.paused = false;
        },
        startQuickBattle: () => this.startQuickBattle(),
        startDraftMode: () => this.startDraftMode(),
        deployCard: (handIndex, cellIndex) => this.deployCard(handIndex, cellIndex),
        recallUnit: (cellIndex) => this.recallUnit(cellIndex),
        dismissUnit: (cellIndex) => this.dismissUnit(cellIndex),
        startBattlePhase: () => this.startBattlePhase(),
        pickRewardCard: (index) => this.pickRewardCard(index),
        toggleLog: () => this.toggleLog(),
        toggleBgm: () => this.toggleBgm(),
        toggleSe: () => this.toggleSe(),
        skipTutorial: () => this.skipTutorial(),
        proceedToResult: () => this.proceedToResult(),
        dismissFlavorOverlay: () => this.dismissFlavorOverlay(),
        openDeckModal: () => this.openDeckModal("pile"),
        openHelpModal: () => this.openHelpModal("keywords"),
        openRankingModal: () => this.openRankingModal()
      };
    }
  };
  window.addEventListener("DOMContentLoaded", () => {
    new RuneCaravanApp();
  });
})();
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vc3JjL2F1ZGlvLnRzIiwgIi4uL3NyYy9jYXJkcy50cyIsICIuLi9zcmMvZW5naW5lLnRzIiwgIi4uL3NyYy9mbGF2b3IudHMiLCAiLi4vc3JjL3BsYXRmb3JtLnRzIiwgIi4uL3NyYy9yYW5raW5nLnRzIiwgIi4uL3NyYy90aXBzLnRzIiwgIi4uL3NyYy92ZngudHMiLCAiLi4vc3JjL21haW4udHMiXSwKICAic291cmNlc0NvbnRlbnQiOiBbIi8qKlxuICogU291bmRNYW5hZ2VyOlxuICogLSBDYWxtLCBxdWlldCBhbWJpZW50L3N0cmF0ZWd5IEJHTSBzeW50aGVzaXplZCBjbGVhbmx5IHZpYSBXZWIgQXVkaW8gQVBJIChzb2Z0IHBhZHMgKyBnZW50bGUgYXJwZWdnaW9zKS5cbiAqIC0gU2VwYXJhdGUgQkdNIE9OL09GRiBhbmQgU0UgT04vT0ZGIHRvZ2dsZXMuXG4gKiAtIFN0YXJ0cyBhdWRpbyBvbmx5IGFmdGVyIGZpcnN0IHVzZXIgaW50ZXJhY3Rpb24gdG8gcmVzcGVjdCBicm93c2VyIGF1dG9wbGF5IHBvbGljaWVzLlxuICovXG5jbGFzcyBTb3VuZE1hbmFnZXIge1xuICBwcml2YXRlIGN0eDogQXVkaW9Db250ZXh0IHwgbnVsbCA9IG51bGw7XG4gIHByaXZhdGUgYmdtRW5hYmxlZCA9IHRydWU7XG4gIHByaXZhdGUgc2VFbmFibGVkID0gdHJ1ZTtcbiAgcHJpdmF0ZSB1bmxvY2tlZCA9IGZhbHNlO1xuXG4gIC8vIEFtYmllbnQgV2ViIEF1ZGlvIEJHTSBzdGF0ZVxuICBwcml2YXRlIGJnbU1hc3RlckdhaW46IEdhaW5Ob2RlIHwgbnVsbCA9IG51bGw7XG4gIHByaXZhdGUgYmdtRmlsdGVyOiBCaXF1YWRGaWx0ZXJOb2RlIHwgbnVsbCA9IG51bGw7XG4gIHByaXZhdGUgYmdtVGltZXI6IG51bWJlciB8IG51bGwgPSBudWxsO1xuICBwcml2YXRlIGJnbVN0ZXAgPSAwO1xuXG4gIC8vIENhbG0gRC1Eb3JpYW4gLyBBLW1pbm9yIGFtYmllbnQgY2hvcmQgcHJvZ3Jlc3Npb24gKEh6KVxuICBwcml2YXRlIHJlYWRvbmx5IGNob3JkczogeyByb290OiBudW1iZXI7IHBhZDogbnVtYmVyW107IGFycDogbnVtYmVyW10gfVtdID0gW1xuICAgIC8vIERtOVxuICAgIHtcbiAgICAgIHJvb3Q6IDczLjQyLCAvLyBEMlxuICAgICAgcGFkOiBbMTQ2LjgzLCAyMjAuMCwgMjYxLjYzLCAzMjkuNjNdLCAvLyBEMywgQTMsIEM0LCBFNFxuICAgICAgYXJwOiBbMjkzLjY2LCAzNDkuMjMsIDQ0MC4wLCA1MjMuMjUsIDY1OS4yNV0sIC8vIEQ0LCBGNCwgQTQsIEM1LCBFNVxuICAgIH0sXG4gICAgLy8gQmJtYWo3XG4gICAge1xuICAgICAgcm9vdDogNTguMjcsIC8vIEJiMVxuICAgICAgcGFkOiBbMTE2LjU0LCAxNzQuNjEsIDIyMC4wLCAyOTMuNjZdLCAvLyBCYjIsIEYzLCBBMywgRDRcbiAgICAgIGFycDogWzIzMy4wOCwgMjkzLjY2LCAzNDkuMjMsIDQ0MC4wLCA1ODcuMzNdLCAvLyBCYjMsIEQ0LCBGNCwgQTQsIEQ1XG4gICAgfSxcbiAgICAvLyBDNi85XG4gICAge1xuICAgICAgcm9vdDogNjUuNDEsIC8vIEMyXG4gICAgICBwYWQ6IFsxMzAuODEsIDE5Ni4wLCAyMjAuMCwgMjkzLjY2XSwgLy8gQzMsIEczLCBBMywgRDRcbiAgICAgIGFycDogWzI2MS42MywgMzI5LjYzLCAzOTIuMCwgNDQwLjAsIDU4Ny4zM10sIC8vIEM0LCBFNCwgRzQsIEE0LCBENVxuICAgIH0sXG4gICAgLy8gQW03XG4gICAge1xuICAgICAgcm9vdDogNTUuMCwgLy8gQTFcbiAgICAgIHBhZDogWzExMC4wLCAxNjQuODEsIDE5Ni4wLCAyNjEuNjNdLCAvLyBBMiwgRTMsIEczLCBDNFxuICAgICAgYXJwOiBbMjIwLjAsIDI2MS42MywgMzI5LjYzLCAzOTIuMCwgNTIzLjI1XSwgLy8gQTMsIEM0LCBFNCwgRzQsIEM1XG4gICAgfSxcbiAgXTtcblxuICBwdWJsaWMgdW5sb2NrKCk6IHZvaWQge1xuICAgIGlmICghdGhpcy5jdHgpIHtcbiAgICAgIGNvbnN0IEF1ZGlvQ3R4ID1cbiAgICAgICAgd2luZG93LkF1ZGlvQ29udGV4dCB8fFxuICAgICAgICAod2luZG93IGFzIHVua25vd24gYXMgeyB3ZWJraXRBdWRpb0NvbnRleHQ6IHR5cGVvZiBBdWRpb0NvbnRleHQgfSkud2Via2l0QXVkaW9Db250ZXh0O1xuICAgICAgaWYgKEF1ZGlvQ3R4KSB7XG4gICAgICAgIHRoaXMuY3R4ID0gbmV3IEF1ZGlvQ3R4KCk7XG4gICAgICB9XG4gICAgfVxuICAgIGlmICh0aGlzLmN0eCAmJiB0aGlzLmN0eC5zdGF0ZSA9PT0gJ3N1c3BlbmRlZCcpIHtcbiAgICAgIHRoaXMuY3R4LnJlc3VtZSgpLmNhdGNoKCgpID0+IHt9KTtcbiAgICB9XG4gICAgaWYgKCF0aGlzLnVubG9ja2VkKSB7XG4gICAgICB0aGlzLnVubG9ja2VkID0gdHJ1ZTtcbiAgICAgIGlmICh0aGlzLmJnbUVuYWJsZWQpIHtcbiAgICAgICAgdGhpcy5zdGFydEJnbUxvb3AoKTtcbiAgICAgIH1cbiAgICB9IGVsc2UgaWYgKHRoaXMuYmdtRW5hYmxlZCAmJiB0aGlzLmJnbVRpbWVyID09PSBudWxsKSB7XG4gICAgICB0aGlzLnN0YXJ0QmdtTG9vcCgpO1xuICAgIH1cbiAgfVxuXG4gIHB1YmxpYyBpc0JnbUVuYWJsZWQoKTogYm9vbGVhbiB7XG4gICAgcmV0dXJuIHRoaXMuYmdtRW5hYmxlZDtcbiAgfVxuXG4gIHB1YmxpYyBpc1NlRW5hYmxlZCgpOiBib29sZWFuIHtcbiAgICByZXR1cm4gdGhpcy5zZUVuYWJsZWQ7XG4gIH1cblxuICBwdWJsaWMgdG9nZ2xlQmdtKCk6IGJvb2xlYW4ge1xuICAgIHRoaXMuYmdtRW5hYmxlZCA9ICF0aGlzLmJnbUVuYWJsZWQ7XG4gICAgaWYgKHRoaXMuYmdtRW5hYmxlZCkge1xuICAgICAgaWYgKHRoaXMudW5sb2NrZWQpIHtcbiAgICAgICAgdGhpcy5zdGFydEJnbUxvb3AoKTtcbiAgICAgIH1cbiAgICB9IGVsc2Uge1xuICAgICAgdGhpcy5zdG9wQmdtTG9vcCgpO1xuICAgIH1cbiAgICByZXR1cm4gdGhpcy5iZ21FbmFibGVkO1xuICB9XG5cbiAgcHVibGljIHRvZ2dsZVNlKCk6IGJvb2xlYW4ge1xuICAgIHRoaXMuc2VFbmFibGVkID0gIXRoaXMuc2VFbmFibGVkO1xuICAgIHJldHVybiB0aGlzLnNlRW5hYmxlZDtcbiAgfVxuXG4gIHByaXZhdGUgZW5zdXJlQmdtQnVzKCk6IHsgY3R4OiBBdWRpb0NvbnRleHQ7IGdhaW46IEdhaW5Ob2RlOyBmaWx0ZXI6IEJpcXVhZEZpbHRlck5vZGUgfSB8IG51bGwge1xuICAgIGlmICghdGhpcy5jdHgpIHJldHVybiBudWxsO1xuICAgIGlmICghdGhpcy5iZ21NYXN0ZXJHYWluIHx8ICF0aGlzLmJnbUZpbHRlcikge1xuICAgICAgdGhpcy5iZ21GaWx0ZXIgPSB0aGlzLmN0eC5jcmVhdGVCaXF1YWRGaWx0ZXIoKTtcbiAgICAgIHRoaXMuYmdtRmlsdGVyLnR5cGUgPSAnbG93cGFzcyc7XG4gICAgICB0aGlzLmJnbUZpbHRlci5mcmVxdWVuY3kudmFsdWUgPSA5MjA7XG4gICAgICB0aGlzLmJnbUZpbHRlci5RLnZhbHVlID0gMC42NTtcblxuICAgICAgdGhpcy5iZ21NYXN0ZXJHYWluID0gdGhpcy5jdHguY3JlYXRlR2FpbigpO1xuICAgICAgdGhpcy5iZ21NYXN0ZXJHYWluLmdhaW4udmFsdWUgPSAwLjAwMDE7XG5cbiAgICAgIHRoaXMuYmdtRmlsdGVyLmNvbm5lY3QodGhpcy5iZ21NYXN0ZXJHYWluKTtcbiAgICAgIHRoaXMuYmdtTWFzdGVyR2Fpbi5jb25uZWN0KHRoaXMuY3R4LmRlc3RpbmF0aW9uKTtcbiAgICB9XG4gICAgcmV0dXJuIHsgY3R4OiB0aGlzLmN0eCwgZ2FpbjogdGhpcy5iZ21NYXN0ZXJHYWluLCBmaWx0ZXI6IHRoaXMuYmdtRmlsdGVyIH07XG4gIH1cblxuICBwcml2YXRlIHN0YXJ0QmdtTG9vcCgpOiB2b2lkIHtcbiAgICBjb25zdCBidXMgPSB0aGlzLmVuc3VyZUJnbUJ1cygpO1xuICAgIGlmICghYnVzKSByZXR1cm47XG4gICAgaWYgKGJ1cy5jdHguc3RhdGUgPT09ICdzdXNwZW5kZWQnKSB7XG4gICAgICBidXMuY3R4LnJlc3VtZSgpLmNhdGNoKCgpID0+IHt9KTtcbiAgICB9XG5cbiAgICBjb25zdCBub3cgPSBidXMuY3R4LmN1cnJlbnRUaW1lO1xuICAgIGJ1cy5nYWluLmdhaW4uY2FuY2VsU2NoZWR1bGVkVmFsdWVzKG5vdyk7XG4gICAgYnVzLmdhaW4uZ2Fpbi5zZXRWYWx1ZUF0VGltZShNYXRoLm1heCgwLjAwMDEsIGJ1cy5nYWluLmdhaW4udmFsdWUpLCBub3cpO1xuICAgIGJ1cy5nYWluLmdhaW4ubGluZWFyUmFtcFRvVmFsdWVBdFRpbWUoMC4xMSwgbm93ICsgMC44KTtcblxuICAgIGlmICh0aGlzLmJnbVRpbWVyICE9PSBudWxsKSByZXR1cm47XG5cbiAgICAvLyBQbGF5IGFuIGltbWVkaWF0ZSBnZW50bGUgY2hvcmQgJiBzdGVwIGV2ZXJ5IDEuMnMgKDQgc3RlcHMgPSA0LjhzIHBlciBjaG9yZClcbiAgICB0aGlzLnNjaGVkdWxlQmdtQmVhdCgpO1xuICAgIHRoaXMuYmdtVGltZXIgPSB3aW5kb3cuc2V0SW50ZXJ2YWwoKCkgPT4ge1xuICAgICAgaWYgKCF0aGlzLmJnbUVuYWJsZWQgfHwgIXRoaXMuY3R4IHx8IHRoaXMuY3R4LnN0YXRlICE9PSAncnVubmluZycpIHJldHVybjtcbiAgICAgIHRoaXMuc2NoZWR1bGVCZ21CZWF0KCk7XG4gICAgfSwgMTIwMCk7XG4gIH1cblxuICBwcml2YXRlIHN0b3BCZ21Mb29wKCk6IHZvaWQge1xuICAgIGlmICh0aGlzLmJnbVRpbWVyICE9PSBudWxsKSB7XG4gICAgICB3aW5kb3cuY2xlYXJJbnRlcnZhbCh0aGlzLmJnbVRpbWVyKTtcbiAgICAgIHRoaXMuYmdtVGltZXIgPSBudWxsO1xuICAgIH1cbiAgICBpZiAodGhpcy5jdHggJiYgdGhpcy5iZ21NYXN0ZXJHYWluKSB7XG4gICAgICBjb25zdCBub3cgPSB0aGlzLmN0eC5jdXJyZW50VGltZTtcbiAgICAgIHRoaXMuYmdtTWFzdGVyR2Fpbi5nYWluLmNhbmNlbFNjaGVkdWxlZFZhbHVlcyhub3cpO1xuICAgICAgdGhpcy5iZ21NYXN0ZXJHYWluLmdhaW4uc2V0VmFsdWVBdFRpbWUoTWF0aC5tYXgoMC4wMDAxLCB0aGlzLmJnbU1hc3RlckdhaW4uZ2Fpbi52YWx1ZSksIG5vdyk7XG4gICAgICB0aGlzLmJnbU1hc3RlckdhaW4uZ2Fpbi5saW5lYXJSYW1wVG9WYWx1ZUF0VGltZSgwLjAwMDEsIG5vdyArIDAuMzUpO1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgc2NoZWR1bGVCZ21CZWF0KCk6IHZvaWQge1xuICAgIGNvbnN0IGJ1cyA9IHRoaXMuZW5zdXJlQmdtQnVzKCk7XG4gICAgaWYgKCFidXMpIHJldHVybjtcbiAgICBjb25zdCB7IGN0eCwgZmlsdGVyIH0gPSBidXM7XG4gICAgY29uc3Qgbm93ID0gY3R4LmN1cnJlbnRUaW1lO1xuXG4gICAgY29uc3QgY2hvcmRJZHggPSBNYXRoLmZsb29yKHRoaXMuYmdtU3RlcCAvIDQpICUgdGhpcy5jaG9yZHMubGVuZ3RoO1xuICAgIGNvbnN0IGJlYXRJbkJhciA9IHRoaXMuYmdtU3RlcCAlIDQ7XG4gICAgY29uc3QgY2hvcmQgPSB0aGlzLmNob3Jkc1tjaG9yZElkeF07XG5cbiAgICAvLyBPbiBiZWF0IDAgb2YgZWFjaCA0LWJlYXQgYmFyLCBibG9vbSBhIHdhcm0gc2xvdyBwYWQgKyBkZWVwIHNvZnQgYmFzcyByb290XG4gICAgaWYgKGJlYXRJbkJhciA9PT0gMCkge1xuICAgICAgLy8gU29mdCBiYXNzIHJvb3QgZHJvbmVcbiAgICAgIGNvbnN0IGJhc3NPc2MgPSBjdHguY3JlYXRlT3NjaWxsYXRvcigpO1xuICAgICAgY29uc3QgYmFzc0dhaW4gPSBjdHguY3JlYXRlR2FpbigpO1xuICAgICAgYmFzc09zYy50eXBlID0gJ3NpbmUnO1xuICAgICAgYmFzc09zYy5mcmVxdWVuY3kuc2V0VmFsdWVBdFRpbWUoY2hvcmQucm9vdCwgbm93KTtcbiAgICAgIGJhc3NHYWluLmdhaW4uc2V0VmFsdWVBdFRpbWUoMC4wMDAxLCBub3cpO1xuICAgICAgYmFzc0dhaW4uZ2Fpbi5saW5lYXJSYW1wVG9WYWx1ZUF0VGltZSgwLjI4LCBub3cgKyAxLjIpO1xuICAgICAgYmFzc0dhaW4uZ2Fpbi5saW5lYXJSYW1wVG9WYWx1ZUF0VGltZSgwLjIsIG5vdyArIDMuNik7XG4gICAgICBiYXNzR2Fpbi5nYWluLmV4cG9uZW50aWFsUmFtcFRvVmFsdWVBdFRpbWUoMC4wMDAxLCBub3cgKyA1LjIpO1xuICAgICAgYmFzc09zYy5jb25uZWN0KGJhc3NHYWluKTtcbiAgICAgIGJhc3NHYWluLmNvbm5lY3QoZmlsdGVyKTtcbiAgICAgIGJhc3NPc2Muc3RhcnQobm93KTtcbiAgICAgIGJhc3NPc2Muc3RvcChub3cgKyA1LjMpO1xuXG4gICAgICAvLyBXYXJtIGNob3JkIHBhZCB2b2ljZXNcbiAgICAgIGNob3JkLnBhZC5mb3JFYWNoKChmcmVxLCBpKSA9PiB7XG4gICAgICAgIGNvbnN0IG9zYyA9IGN0eC5jcmVhdGVPc2NpbGxhdG9yKCk7XG4gICAgICAgIGNvbnN0IHBhZEdhaW4gPSBjdHguY3JlYXRlR2FpbigpO1xuICAgICAgICBvc2MudHlwZSA9IGkgJSAyID09PSAwID8gJ3NpbmUnIDogJ3RyaWFuZ2xlJztcbiAgICAgICAgb3NjLmZyZXF1ZW5jeS5zZXRWYWx1ZUF0VGltZShmcmVxLCBub3cpO1xuICAgICAgICBvc2MuZGV0dW5lLnNldFZhbHVlQXRUaW1lKGkgJSAyID09PSAwID8gLTQgOiA0LCBub3cpO1xuXG4gICAgICAgIHBhZEdhaW4uZ2Fpbi5zZXRWYWx1ZUF0VGltZSgwLjAwMDEsIG5vdyk7XG4gICAgICAgIHBhZEdhaW4uZ2Fpbi5saW5lYXJSYW1wVG9WYWx1ZUF0VGltZSgwLjExLCBub3cgKyAxLjUpO1xuICAgICAgICBwYWRHYWluLmdhaW4ubGluZWFyUmFtcFRvVmFsdWVBdFRpbWUoMC4wOCwgbm93ICsgMy44KTtcbiAgICAgICAgcGFkR2Fpbi5nYWluLmV4cG9uZW50aWFsUmFtcFRvVmFsdWVBdFRpbWUoMC4wMDAxLCBub3cgKyA1LjQpO1xuXG4gICAgICAgIG9zYy5jb25uZWN0KHBhZEdhaW4pO1xuICAgICAgICBwYWRHYWluLmNvbm5lY3QoZmlsdGVyKTtcbiAgICAgICAgb3NjLnN0YXJ0KG5vdyk7XG4gICAgICAgIG9zYy5zdG9wKG5vdyArIDUuNSk7XG4gICAgICB9KTtcbiAgICB9XG5cbiAgICAvLyBTcGFyc2UsIG1lZGl0YXRpdmUgaGFycC1saWtlIGFycGVnZ2lvIG5vdGUgb24gYmVhdHMgMCwgMSwgMiAobGVhdmluZyBiZWF0IDMgYWlyeSlcbiAgICBpZiAoYmVhdEluQmFyICE9PSAzKSB7XG4gICAgICBjb25zdCBhcnBQYXR0ZXJuID0gWzAsIDIsIDQsIDEsIDMsIDIsIDQsIDBdO1xuICAgICAgY29uc3Qgbm90ZUZyZXEgPSBjaG9yZC5hcnBbYXJwUGF0dGVyblsodGhpcy5iZ21TdGVwICsgY2hvcmRJZHgpICUgYXJwUGF0dGVybi5sZW5ndGhdICUgY2hvcmQuYXJwLmxlbmd0aF07XG4gICAgICBjb25zdCBwbHVja09zYyA9IGN0eC5jcmVhdGVPc2NpbGxhdG9yKCk7XG4gICAgICBjb25zdCBwbHVja0dhaW4gPSBjdHguY3JlYXRlR2FpbigpO1xuICAgICAgcGx1Y2tPc2MudHlwZSA9ICdzaW5lJztcbiAgICAgIHBsdWNrT3NjLmZyZXF1ZW5jeS5zZXRWYWx1ZUF0VGltZShub3RlRnJlcSwgbm93ICsgMC4wNCk7XG5cbiAgICAgIHBsdWNrR2Fpbi5nYWluLnNldFZhbHVlQXRUaW1lKDAuMDAwMSwgbm93ICsgMC4wNCk7XG4gICAgICBwbHVja0dhaW4uZ2Fpbi5saW5lYXJSYW1wVG9WYWx1ZUF0VGltZSgwLjE0LCBub3cgKyAwLjA5KTtcbiAgICAgIHBsdWNrR2Fpbi5nYWluLmV4cG9uZW50aWFsUmFtcFRvVmFsdWVBdFRpbWUoMC4wMDAxLCBub3cgKyAxLjg1KTtcblxuICAgICAgcGx1Y2tPc2MuY29ubmVjdChwbHVja0dhaW4pO1xuICAgICAgcGx1Y2tHYWluLmNvbm5lY3QoZmlsdGVyKTtcbiAgICAgIHBsdWNrT3NjLnN0YXJ0KG5vdyArIDAuMDQpO1xuICAgICAgcGx1Y2tPc2Muc3RvcChub3cgKyAxLjkpO1xuICAgIH1cblxuICAgIHRoaXMuYmdtU3RlcCA9ICh0aGlzLmJnbVN0ZXAgKyAxKSAlIDY0O1xuICB9XG5cbiAgcHJpdmF0ZSBnZXRTZUN0eCgpOiBBdWRpb0NvbnRleHQgfCBudWxsIHtcbiAgICBpZiAoIXRoaXMuc2VFbmFibGVkKSByZXR1cm4gbnVsbDtcbiAgICBpZiAoIXRoaXMuY3R4KSByZXR1cm4gbnVsbDtcbiAgICBpZiAodGhpcy5jdHguc3RhdGUgPT09ICdzdXNwZW5kZWQnKSB7XG4gICAgICB0aGlzLmN0eC5yZXN1bWUoKS5jYXRjaCgoKSA9PiB7fSk7XG4gICAgfVxuICAgIHJldHVybiB0aGlzLmN0eDtcbiAgfVxuXG4gIHB1YmxpYyBwbGF5U2VsZWN0KCk6IHZvaWQge1xuICAgIGNvbnN0IGN0eCA9IHRoaXMuZ2V0U2VDdHgoKTtcbiAgICBpZiAoIWN0eCkgcmV0dXJuO1xuICAgIGNvbnN0IG5vdyA9IGN0eC5jdXJyZW50VGltZTtcbiAgICBjb25zdCBvc2MgPSBjdHguY3JlYXRlT3NjaWxsYXRvcigpO1xuICAgIGNvbnN0IGdhaW4gPSBjdHguY3JlYXRlR2FpbigpO1xuICAgIG9zYy50eXBlID0gJ3RyaWFuZ2xlJztcbiAgICBvc2MuZnJlcXVlbmN5LnNldFZhbHVlQXRUaW1lKDUyMCwgbm93KTtcbiAgICBvc2MuZnJlcXVlbmN5LmV4cG9uZW50aWFsUmFtcFRvVmFsdWVBdFRpbWUoNzgwLCBub3cgKyAwLjA3KTtcbiAgICBnYWluLmdhaW4uc2V0VmFsdWVBdFRpbWUoMC4xMiwgbm93KTtcbiAgICBnYWluLmdhaW4uZXhwb25lbnRpYWxSYW1wVG9WYWx1ZUF0VGltZSgwLjAwMSwgbm93ICsgMC4wOSk7XG4gICAgb3NjLmNvbm5lY3QoZ2Fpbik7XG4gICAgZ2Fpbi5jb25uZWN0KGN0eC5kZXN0aW5hdGlvbik7XG4gICAgb3NjLnN0YXJ0KG5vdyk7XG4gICAgb3NjLnN0b3Aobm93ICsgMC4xKTtcbiAgfVxuXG4gIHB1YmxpYyBwbGF5VW5kbygpOiB2b2lkIHtcbiAgICBjb25zdCBjdHggPSB0aGlzLmdldFNlQ3R4KCk7XG4gICAgaWYgKCFjdHgpIHJldHVybjtcbiAgICBjb25zdCBub3cgPSBjdHguY3VycmVudFRpbWU7XG4gICAgY29uc3Qgbm90ZXMgPSBbNjYwLCA0OTVdO1xuICAgIG5vdGVzLmZvckVhY2goKGYsIGkpID0+IHtcbiAgICAgIGNvbnN0IG9zYyA9IGN0eC5jcmVhdGVPc2NpbGxhdG9yKCk7XG4gICAgICBjb25zdCBnYWluID0gY3R4LmNyZWF0ZUdhaW4oKTtcbiAgICAgIG9zYy50eXBlID0gJ3RyaWFuZ2xlJztcbiAgICAgIG9zYy5mcmVxdWVuY3kuc2V0VmFsdWVBdFRpbWUoZiwgbm93ICsgaSAqIDAuMDUpO1xuICAgICAgZ2Fpbi5nYWluLnNldFZhbHVlQXRUaW1lKDAuMTEsIG5vdyArIGkgKiAwLjA1KTtcbiAgICAgIGdhaW4uZ2Fpbi5leHBvbmVudGlhbFJhbXBUb1ZhbHVlQXRUaW1lKDAuMDAxLCBub3cgKyBpICogMC4wNSArIDAuMTIpO1xuICAgICAgb3NjLmNvbm5lY3QoZ2Fpbik7XG4gICAgICBnYWluLmNvbm5lY3QoY3R4LmRlc3RpbmF0aW9uKTtcbiAgICAgIG9zYy5zdGFydChub3cgKyBpICogMC4wNSk7XG4gICAgICBvc2Muc3RvcChub3cgKyBpICogMC4wNSArIDAuMTQpO1xuICAgIH0pO1xuICB9XG5cbiAgcHVibGljIHBsYXlIZWFsKCk6IHZvaWQge1xuICAgIGNvbnN0IGN0eCA9IHRoaXMuZ2V0U2VDdHgoKTtcbiAgICBpZiAoIWN0eCkgcmV0dXJuO1xuICAgIGNvbnN0IG5vdyA9IGN0eC5jdXJyZW50VGltZTtcbiAgICBjb25zdCBub3RlcyA9IFs1MjMuMjUsIDY1OS4yNSwgNzgzLjk5XTtcbiAgICBub3Rlcy5mb3JFYWNoKChmLCBpKSA9PiB7XG4gICAgICBjb25zdCBvc2MgPSBjdHguY3JlYXRlT3NjaWxsYXRvcigpO1xuICAgICAgY29uc3QgZ2FpbiA9IGN0eC5jcmVhdGVHYWluKCk7XG4gICAgICBvc2MudHlwZSA9ICdzaW5lJztcbiAgICAgIG9zYy5mcmVxdWVuY3kuc2V0VmFsdWVBdFRpbWUoZiwgbm93ICsgaSAqIDAuMDU1KTtcbiAgICAgIGdhaW4uZ2Fpbi5zZXRWYWx1ZUF0VGltZSgwLjA5LCBub3cgKyBpICogMC4wNTUpO1xuICAgICAgZ2Fpbi5nYWluLmV4cG9uZW50aWFsUmFtcFRvVmFsdWVBdFRpbWUoMC4wMDEsIG5vdyArIGkgKiAwLjA1NSArIDAuMjUpO1xuICAgICAgb3NjLmNvbm5lY3QoZ2Fpbik7XG4gICAgICBnYWluLmNvbm5lY3QoY3R4LmRlc3RpbmF0aW9uKTtcbiAgICAgIG9zYy5zdGFydChub3cgKyBpICogMC4wNTUpO1xuICAgICAgb3NjLnN0b3Aobm93ICsgaSAqIDAuMDU1ICsgMC4yNyk7XG4gICAgfSk7XG4gIH1cblxuICBwdWJsaWMgcGxheVJvdGF0ZShyZXR1cm5pbmcgPSBmYWxzZSk6IHZvaWQge1xuICAgIGNvbnN0IGN0eCA9IHRoaXMuZ2V0U2VDdHgoKTtcbiAgICBpZiAoIWN0eCkgcmV0dXJuO1xuICAgIGNvbnN0IG5vdyA9IGN0eC5jdXJyZW50VGltZTtcbiAgICBjb25zdCBvc2MgPSBjdHguY3JlYXRlT3NjaWxsYXRvcigpO1xuICAgIGNvbnN0IGZpbHRlciA9IGN0eC5jcmVhdGVCaXF1YWRGaWx0ZXIoKTtcbiAgICBjb25zdCBnYWluID0gY3R4LmNyZWF0ZUdhaW4oKTtcbiAgICBvc2MudHlwZSA9ICd0cmlhbmdsZSc7XG4gICAgZmlsdGVyLnR5cGUgPSAnYmFuZHBhc3MnO1xuICAgIGZpbHRlci5RLnZhbHVlID0gMy4yO1xuICAgIGlmIChyZXR1cm5pbmcpIHtcbiAgICAgIG9zYy5mcmVxdWVuY3kuc2V0VmFsdWVBdFRpbWUoMzQwLCBub3cpO1xuICAgICAgb3NjLmZyZXF1ZW5jeS5leHBvbmVudGlhbFJhbXBUb1ZhbHVlQXRUaW1lKDE3NSwgbm93ICsgMC4zMik7XG4gICAgICBmaWx0ZXIuZnJlcXVlbmN5LnNldFZhbHVlQXRUaW1lKDYyMCwgbm93KTtcbiAgICAgIGZpbHRlci5mcmVxdWVuY3kuZXhwb25lbnRpYWxSYW1wVG9WYWx1ZUF0VGltZSgyNDAsIG5vdyArIDAuMzIpO1xuICAgIH0gZWxzZSB7XG4gICAgICBvc2MuZnJlcXVlbmN5LnNldFZhbHVlQXRUaW1lKDE2MCwgbm93KTtcbiAgICAgIG9zYy5mcmVxdWVuY3kuZXhwb25lbnRpYWxSYW1wVG9WYWx1ZUF0VGltZSgzOTAsIG5vdyArIDAuMzYpO1xuICAgICAgZmlsdGVyLmZyZXF1ZW5jeS5zZXRWYWx1ZUF0VGltZSgyODAsIG5vdyk7XG4gICAgICBmaWx0ZXIuZnJlcXVlbmN5LmV4cG9uZW50aWFsUmFtcFRvVmFsdWVBdFRpbWUoODQwLCBub3cgKyAwLjM2KTtcbiAgICB9XG4gICAgZ2Fpbi5nYWluLnNldFZhbHVlQXRUaW1lKDAuMDAxLCBub3cpO1xuICAgIGdhaW4uZ2Fpbi5saW5lYXJSYW1wVG9WYWx1ZUF0VGltZSgwLjE2LCBub3cgKyAwLjA4KTtcbiAgICBnYWluLmdhaW4uZXhwb25lbnRpYWxSYW1wVG9WYWx1ZUF0VGltZSgwLjAwMSwgbm93ICsgMC4zOCk7XG4gICAgb3NjLmNvbm5lY3QoZmlsdGVyKTtcbiAgICBmaWx0ZXIuY29ubmVjdChnYWluKTtcbiAgICBnYWluLmNvbm5lY3QoY3R4LmRlc3RpbmF0aW9uKTtcbiAgICBvc2Muc3RhcnQobm93KTtcbiAgICBvc2Muc3RvcChub3cgKyAwLjQpO1xuICB9XG5cbiAgcHJpdmF0ZSBzZnhDYWNoZSA9IG5ldyBNYXA8c3RyaW5nLCBzdHJpbmc+KFtcbiAgICBbJ2RlcGxveScsICdhc3NldHMvYXVkaW8vc2Z4X2RlcGxveS53YXYnXSxcbiAgICBbJ21lbGVlJywgJ2Fzc2V0cy9hdWRpby9zZnhfbWVsZWUud2F2J10sXG4gICAgWydyYW5nZWQnLCAnYXNzZXRzL2F1ZGlvL3NmeF9yYW5nZWQud2F2J10sXG4gICAgWydhb2UnLCAnYXNzZXRzL2F1ZGlvL3NmeF9hb2Uud2F2J10sXG4gICAgWydoaXQnLCAnYXNzZXRzL2F1ZGlvL3NmeF9oaXQud2F2J10sXG4gICAgWyd2aWN0b3J5JywgJ2Fzc2V0cy9hdWRpby9zZnhfdmljdG9yeS53YXYnXSxcbiAgXSk7XG5cbiAgcHJpdmF0ZSBwbGF5V2F2KGtleTogc3RyaW5nLCB2b2x1bWUgPSAwLjU1KTogYm9vbGVhbiB7XG4gICAgaWYgKCF0aGlzLnNlRW5hYmxlZCB8fCAhdGhpcy51bmxvY2tlZCkgcmV0dXJuIGZhbHNlO1xuICAgIGNvbnN0IHNyYyA9IHRoaXMuc2Z4Q2FjaGUuZ2V0KGtleSk7XG4gICAgaWYgKCFzcmMpIHJldHVybiBmYWxzZTtcbiAgICB0cnkge1xuICAgICAgY29uc3QgZWwgPSBuZXcgQXVkaW8oc3JjKTtcbiAgICAgIGVsLnZvbHVtZSA9IHZvbHVtZTtcbiAgICAgIGVsLnBsYXkoKS5jYXRjaCgoKSA9PiB7fSk7XG4gICAgICByZXR1cm4gdHJ1ZTtcbiAgICB9IGNhdGNoIHtcbiAgICAgIHJldHVybiBmYWxzZTtcbiAgICB9XG4gIH1cblxuICBwdWJsaWMgcGxheURlcGxveSgpOiB2b2lkIHtcbiAgICBpZiAodGhpcy5wbGF5V2F2KCdkZXBsb3knLCAwLjUpKSByZXR1cm47XG4gICAgY29uc3QgY3R4ID0gdGhpcy5nZXRTZUN0eCgpO1xuICAgIGlmICghY3R4KSByZXR1cm47XG4gICAgY29uc3Qgbm93ID0gY3R4LmN1cnJlbnRUaW1lO1xuICAgIGNvbnN0IGZyZXFzID0gWzI2MS42MywgMzkyLjAsIDUyMy4yNV07XG4gICAgZnJlcXMuZm9yRWFjaCgoZiwgaSkgPT4ge1xuICAgICAgY29uc3Qgb3NjID0gY3R4LmNyZWF0ZU9zY2lsbGF0b3IoKTtcbiAgICAgIGNvbnN0IGdhaW4gPSBjdHguY3JlYXRlR2FpbigpO1xuICAgICAgb3NjLnR5cGUgPSBpID09PSAwID8gJ3RyaWFuZ2xlJyA6ICdzaW5lJztcbiAgICAgIG9zYy5mcmVxdWVuY3kuc2V0VmFsdWVBdFRpbWUoZiwgbm93ICsgaSAqIDAuMDM1KTtcbiAgICAgIG9zYy5mcmVxdWVuY3kuZXhwb25lbnRpYWxSYW1wVG9WYWx1ZUF0VGltZShmICogMS4wNiwgbm93ICsgaSAqIDAuMDM1ICsgMC4xNik7XG4gICAgICBnYWluLmdhaW4uc2V0VmFsdWVBdFRpbWUoMC4xMSwgbm93ICsgaSAqIDAuMDM1KTtcbiAgICAgIGdhaW4uZ2Fpbi5leHBvbmVudGlhbFJhbXBUb1ZhbHVlQXRUaW1lKDAuMDAxLCBub3cgKyBpICogMC4wMzUgKyAwLjIyKTtcbiAgICAgIG9zYy5jb25uZWN0KGdhaW4pO1xuICAgICAgZ2Fpbi5jb25uZWN0KGN0eC5kZXN0aW5hdGlvbik7XG4gICAgICBvc2Muc3RhcnQobm93ICsgaSAqIDAuMDM1KTtcbiAgICAgIG9zYy5zdG9wKG5vdyArIGkgKiAwLjAzNSArIDAuMjQpO1xuICAgIH0pO1xuICB9XG5cbiAgcHVibGljIHBsYXlNZWxlZSgpOiB2b2lkIHtcbiAgICBpZiAodGhpcy5wbGF5V2F2KCdtZWxlZScsIDAuNTUpKSByZXR1cm47XG4gICAgY29uc3QgY3R4ID0gdGhpcy5nZXRTZUN0eCgpO1xuICAgIGlmICghY3R4KSByZXR1cm47XG4gICAgY29uc3Qgbm93ID0gY3R4LmN1cnJlbnRUaW1lO1xuICAgIGNvbnN0IG9zYyA9IGN0eC5jcmVhdGVPc2NpbGxhdG9yKCk7XG4gICAgY29uc3Qgb0dhaW4gPSBjdHguY3JlYXRlR2FpbigpO1xuICAgIG9zYy50eXBlID0gJ3Nhd3Rvb3RoJztcbiAgICBvc2MuZnJlcXVlbmN5LnNldFZhbHVlQXRUaW1lKDE5MCwgbm93KTtcbiAgICBvc2MuZnJlcXVlbmN5LmV4cG9uZW50aWFsUmFtcFRvVmFsdWVBdFRpbWUoNTUsIG5vdyArIDAuMTIpO1xuICAgIG9HYWluLmdhaW4uc2V0VmFsdWVBdFRpbWUoMC4xNiwgbm93KTtcbiAgICBvR2Fpbi5nYWluLmV4cG9uZW50aWFsUmFtcFRvVmFsdWVBdFRpbWUoMC4wMDEsIG5vdyArIDAuMTMpO1xuICAgIG9zYy5jb25uZWN0KG9HYWluKTtcbiAgICBvR2Fpbi5jb25uZWN0KGN0eC5kZXN0aW5hdGlvbik7XG4gICAgb3NjLnN0YXJ0KG5vdyk7XG4gICAgb3NjLnN0b3Aobm93ICsgMC4xNCk7XG4gIH1cblxuICBwdWJsaWMgcGxheVJhbmdlZCgpOiB2b2lkIHtcbiAgICBpZiAodGhpcy5wbGF5V2F2KCdyYW5nZWQnLCAwLjUpKSByZXR1cm47XG4gICAgY29uc3QgY3R4ID0gdGhpcy5nZXRTZUN0eCgpO1xuICAgIGlmICghY3R4KSByZXR1cm47XG4gICAgY29uc3Qgbm93ID0gY3R4LmN1cnJlbnRUaW1lO1xuICAgIGNvbnN0IG9zYyA9IGN0eC5jcmVhdGVPc2NpbGxhdG9yKCk7XG4gICAgY29uc3QgZ2FpbiA9IGN0eC5jcmVhdGVHYWluKCk7XG4gICAgb3NjLnR5cGUgPSAnc2luZSc7XG4gICAgb3NjLmZyZXF1ZW5jeS5zZXRWYWx1ZUF0VGltZSgxMTgwLCBub3cpO1xuICAgIG9zYy5mcmVxdWVuY3kuZXhwb25lbnRpYWxSYW1wVG9WYWx1ZUF0VGltZSgzNDAsIG5vdyArIDAuMTgpO1xuICAgIGdhaW4uZ2Fpbi5zZXRWYWx1ZUF0VGltZSgwLjE0LCBub3cpO1xuICAgIGdhaW4uZ2Fpbi5leHBvbmVudGlhbFJhbXBUb1ZhbHVlQXRUaW1lKDAuMDAxLCBub3cgKyAwLjIpO1xuICAgIG9zYy5jb25uZWN0KGdhaW4pO1xuICAgIGdhaW4uY29ubmVjdChjdHguZGVzdGluYXRpb24pO1xuICAgIG9zYy5zdGFydChub3cpO1xuICAgIG9zYy5zdG9wKG5vdyArIDAuMjEpO1xuICB9XG5cbiAgcHVibGljIHBsYXlBb2UoKTogdm9pZCB7XG4gICAgaWYgKHRoaXMucGxheVdhdignYW9lJywgMC41NSkpIHJldHVybjtcbiAgICBjb25zdCBjdHggPSB0aGlzLmdldFNlQ3R4KCk7XG4gICAgaWYgKCFjdHgpIHJldHVybjtcbiAgICBjb25zdCBub3cgPSBjdHguY3VycmVudFRpbWU7XG4gICAgY29uc3Qgb3NjMSA9IGN0eC5jcmVhdGVPc2NpbGxhdG9yKCk7XG4gICAgY29uc3QgZ2FpbiA9IGN0eC5jcmVhdGVHYWluKCk7XG4gICAgb3NjMS50eXBlID0gJ3Nhd3Rvb3RoJztcbiAgICBvc2MxLmZyZXF1ZW5jeS5zZXRWYWx1ZUF0VGltZSgxNjAsIG5vdyk7XG4gICAgb3NjMS5mcmVxdWVuY3kuZXhwb25lbnRpYWxSYW1wVG9WYWx1ZUF0VGltZSg0OCwgbm93ICsgMC4zNCk7XG4gICAgZ2Fpbi5nYWluLnNldFZhbHVlQXRUaW1lKDAuMiwgbm93KTtcbiAgICBnYWluLmdhaW4uZXhwb25lbnRpYWxSYW1wVG9WYWx1ZUF0VGltZSgwLjAwMSwgbm93ICsgMC4zNik7XG4gICAgb3NjMS5jb25uZWN0KGdhaW4pO1xuICAgIGdhaW4uY29ubmVjdChjdHguZGVzdGluYXRpb24pO1xuICAgIG9zYzEuc3RhcnQobm93KTtcbiAgICBvc2MxLnN0b3Aobm93ICsgMC4zNyk7XG4gIH1cblxuICBwdWJsaWMgcGxheUhpdChoZWF2eSA9IGZhbHNlKTogdm9pZCB7XG4gICAgaWYgKHRoaXMucGxheVdhdignaGl0JywgaGVhdnkgPyAwLjY1IDogMC40NSkpIHJldHVybjtcbiAgICBjb25zdCBjdHggPSB0aGlzLmdldFNlQ3R4KCk7XG4gICAgaWYgKCFjdHgpIHJldHVybjtcbiAgICBjb25zdCBub3cgPSBjdHguY3VycmVudFRpbWU7XG4gICAgY29uc3Qgb3NjID0gY3R4LmNyZWF0ZU9zY2lsbGF0b3IoKTtcbiAgICBjb25zdCBnYWluID0gY3R4LmNyZWF0ZUdhaW4oKTtcbiAgICBvc2MudHlwZSA9ICdzcXVhcmUnO1xuICAgIG9zYy5mcmVxdWVuY3kuc2V0VmFsdWVBdFRpbWUoaGVhdnkgPyAxMjAgOiAxNzAsIG5vdyk7XG4gICAgb3NjLmZyZXF1ZW5jeS5leHBvbmVudGlhbFJhbXBUb1ZhbHVlQXRUaW1lKDM4LCBub3cgKyAoaGVhdnkgPyAwLjE4IDogMC4xMSkpO1xuICAgIGdhaW4uZ2Fpbi5zZXRWYWx1ZUF0VGltZShoZWF2eSA/IDAuMiA6IDAuMTIsIG5vdyk7XG4gICAgZ2Fpbi5nYWluLmV4cG9uZW50aWFsUmFtcFRvVmFsdWVBdFRpbWUoMC4wMDEsIG5vdyArIChoZWF2eSA/IDAuMiA6IDAuMTIpKTtcbiAgICBvc2MuY29ubmVjdChnYWluKTtcbiAgICBnYWluLmNvbm5lY3QoY3R4LmRlc3RpbmF0aW9uKTtcbiAgICBvc2Muc3RhcnQobm93KTtcbiAgICBvc2Muc3RvcChub3cgKyAoaGVhdnkgPyAwLjIxIDogMC4xMykpO1xuICB9XG5cbiAgcHVibGljIHBsYXlWaWN0b3J5KCk6IHZvaWQge1xuICAgIGlmICh0aGlzLnBsYXlXYXYoJ3ZpY3RvcnknLCAwLjYpKSByZXR1cm47XG4gICAgY29uc3QgY3R4ID0gdGhpcy5nZXRTZUN0eCgpO1xuICAgIGlmICghY3R4KSByZXR1cm47XG4gICAgY29uc3Qgbm93ID0gY3R4LmN1cnJlbnRUaW1lO1xuICAgIGNvbnN0IG5vdGVzID0gWzM5Mi4wLCA0OTMuODgsIDU4Ny4zMywgNzgzLjk5XTtcbiAgICBub3Rlcy5mb3JFYWNoKChmLCBpZHgpID0+IHtcbiAgICAgIGNvbnN0IG9zYyA9IGN0eC5jcmVhdGVPc2NpbGxhdG9yKCk7XG4gICAgICBjb25zdCBnYWluID0gY3R4LmNyZWF0ZUdhaW4oKTtcbiAgICAgIG9zYy50eXBlID0gJ3RyaWFuZ2xlJztcbiAgICAgIG9zYy5mcmVxdWVuY3kuc2V0VmFsdWVBdFRpbWUoZiwgbm93ICsgaWR4ICogMC4xMSk7XG4gICAgICBnYWluLmdhaW4uc2V0VmFsdWVBdFRpbWUoMC4xNSwgbm93ICsgaWR4ICogMC4xMSk7XG4gICAgICBnYWluLmdhaW4uZXhwb25lbnRpYWxSYW1wVG9WYWx1ZUF0VGltZSgwLjAwMSwgbm93ICsgaWR4ICogMC4xMSArIDAuNDUpO1xuICAgICAgb3NjLmNvbm5lY3QoZ2Fpbik7XG4gICAgICBnYWluLmNvbm5lY3QoY3R4LmRlc3RpbmF0aW9uKTtcbiAgICAgIG9zYy5zdGFydChub3cgKyBpZHggKiAwLjExKTtcbiAgICAgIG9zYy5zdG9wKG5vdyArIGlkeCAqIDAuMTEgKyAwLjQ4KTtcbiAgICB9KTtcbiAgfVxuXG4gIHB1YmxpYyBwbGF5RGVmZWF0KCk6IHZvaWQge1xuICAgIGNvbnN0IGN0eCA9IHRoaXMuZ2V0U2VDdHgoKTtcbiAgICBpZiAoIWN0eCkgcmV0dXJuO1xuICAgIGNvbnN0IG5vdyA9IGN0eC5jdXJyZW50VGltZTtcbiAgICBjb25zdCBub3RlcyA9IFszNDkuMjMsIDMxMS4xMywgMjc3LjE4LCAyMjAuMF07XG4gICAgbm90ZXMuZm9yRWFjaCgoZiwgaWR4KSA9PiB7XG4gICAgICBjb25zdCBvc2MgPSBjdHguY3JlYXRlT3NjaWxsYXRvcigpO1xuICAgICAgY29uc3QgZ2FpbiA9IGN0eC5jcmVhdGVHYWluKCk7XG4gICAgICBvc2MudHlwZSA9ICdzYXd0b290aCc7XG4gICAgICBvc2MuZnJlcXVlbmN5LnNldFZhbHVlQXRUaW1lKGYsIG5vdyArIGlkeCAqIDAuMTUpO1xuICAgICAgY29uc3QgZmlsdGVyID0gY3R4LmNyZWF0ZUJpcXVhZEZpbHRlcigpO1xuICAgICAgZmlsdGVyLnR5cGUgPSAnbG93cGFzcyc7XG4gICAgICBmaWx0ZXIuZnJlcXVlbmN5LnNldFZhbHVlQXRUaW1lKDc1MCwgbm93ICsgaWR4ICogMC4xNSk7XG4gICAgICBnYWluLmdhaW4uc2V0VmFsdWVBdFRpbWUoMC4xMiwgbm93ICsgaWR4ICogMC4xNSk7XG4gICAgICBnYWluLmdhaW4uZXhwb25lbnRpYWxSYW1wVG9WYWx1ZUF0VGltZSgwLjAwMSwgbm93ICsgaWR4ICogMC4xNSArIDAuNDIpO1xuICAgICAgb3NjLmNvbm5lY3QoZmlsdGVyKTtcbiAgICAgIGZpbHRlci5jb25uZWN0KGdhaW4pO1xuICAgICAgZ2Fpbi5jb25uZWN0KGN0eC5kZXN0aW5hdGlvbik7XG4gICAgICBvc2Muc3RhcnQobm93ICsgaWR4ICogMC4xNSk7XG4gICAgICBvc2Muc3RvcChub3cgKyBpZHggKiAwLjE1ICsgMC40NCk7XG4gICAgfSk7XG4gIH1cbn1cblxuZXhwb3J0IGNvbnN0IHNvdW5kID0gbmV3IFNvdW5kTWFuYWdlcigpO1xuIiwgImltcG9ydCB7XG4gIEF0dGFja1JhbmdlLFxuICBBdHRhY2tUeXBlLFxuICBCb2FyZFNpZGUsXG4gIENhcmREZWYsXG4gIENhcmRJY29uS2V5LFxuICBGYWNpbmdEaXJlY3Rpb24sXG4gIFVuaXRBdHRyaWJ1dGUsXG4gIFZlaGljbGVEZWYsXG4gIFZlaGljbGVJZCxcbn0gZnJvbSAnLi90eXBlcyc7XG5cbmV4cG9ydCBjb25zdCBBVFRBQ0tfVFlQRV9MQUJFTDogUmVjb3JkPEF0dGFja1R5cGUsIHN0cmluZz4gPSB7XG4gIG1lbGVlOiAnXHU4RkQxXHU2M0E1JyxcbiAgcmFuZ2VkOiAnXHU1QzA0XHU2NDgzJyxcbiAgYW9lOiAnXHU3QkM0XHU1NkYyJyxcbn07XG5cbmV4cG9ydCBjb25zdCBBVFRBQ0tfVFlQRV9JQ09OOiBSZWNvcmQ8QXR0YWNrVHlwZSwgc3RyaW5nPiA9IHtcbiAgbWVsZWU6ICdcdTI2OTQnLFxuICByYW5nZWQ6ICdcdTI3QTQnLFxuICBhb2U6ICdcdTI3MjYnLFxufTtcblxuZXhwb3J0IGNvbnN0IEFUVEFDS19SQU5HRV9MQUJFTDogUmVjb3JkPEF0dGFja1JhbmdlLCBzdHJpbmc+ID0ge1xuICBmcm9udDogJ1x1NkI2M1x1OTc2MicsXG4gIGxpbmU6ICdcdTc2RjRcdTdEREEnLFxuICBhcm91bmQ6ICdcdTU0NjhcdTU2RjInLFxufTtcblxuZXhwb3J0IGNvbnN0IEFUVFJJQlVURV9MQUJFTDogUmVjb3JkPFVuaXRBdHRyaWJ1dGUsIHN0cmluZz4gPSB7XG4gIGdyb3VuZDogJ1x1NTczMFx1NEUwQScsXG4gIGFpcjogJ1x1N0E3QVx1NEUyRCcsXG59O1xuXG5leHBvcnQgY29uc3QgQVRUUklCVVRFX0lDT046IFJlY29yZDxVbml0QXR0cmlidXRlLCBzdHJpbmc+ID0ge1xuICBncm91bmQ6ICdcdTI1QjInLFxuICBhaXI6ICdcdTI3MjcnLFxufTtcblxuZXhwb3J0IGNvbnN0IEZBQ0lOR19MQUJFTDogUmVjb3JkPEZhY2luZ0RpcmVjdGlvbiwgc3RyaW5nPiA9IHtcbiAgbm9ydGg6ICdcdTUzMTdcdTk3NjInLFxuICBlYXN0OiAnXHU2NzcxXHU5NzYyJyxcbiAgc291dGg6ICdcdTUzNTdcdTk3NjInLFxuICB3ZXN0OiAnXHU4OTdGXHU5NzYyJyxcbn07XG5cbmV4cG9ydCBjb25zdCBGQUNJTkdfU0hPUlRfTEFCRUw6IFJlY29yZDxGYWNpbmdEaXJlY3Rpb24sIHN0cmluZz4gPSB7XG4gIG5vcnRoOiAnXHU1MzE3JyxcbiAgZWFzdDogJ1x1Njc3MScsXG4gIHNvdXRoOiAnXHU1MzU3JyxcbiAgd2VzdDogJ1x1ODk3RicsXG59O1xuXG5leHBvcnQgY29uc3QgRkFDSU5HX1NVQkxBQkVMOiBSZWNvcmQ8RmFjaW5nRGlyZWN0aW9uLCBzdHJpbmc+ID0ge1xuICBub3J0aDogJ1x1NEUwQVx1NkJCNTNcdTMwREVcdTMwQjknLFxuICBlYXN0OiAnXHU1M0YzXHU1MjE3M1x1MzBERVx1MzBCOScsXG4gIHNvdXRoOiAnXHU0RTBCXHU2QkI1M1x1MzBERVx1MzBCOScsXG4gIHdlc3Q6ICdcdTVERTZcdTUyMTczXHUzMERFXHUzMEI5Jyxcbn07XG5cbmV4cG9ydCBjb25zdCBGQUNJTkdfQ0VMTFM6IFJlY29yZDxGYWNpbmdEaXJlY3Rpb24sIFtudW1iZXIsIG51bWJlciwgbnVtYmVyXT4gPSB7XG4gIG5vcnRoOiBbMCwgMSwgMl0sXG4gIGVhc3Q6IFsyLCA1LCA4XSxcbiAgc291dGg6IFs2LCA3LCA4XSxcbiAgd2VzdDogWzAsIDMsIDZdLFxufTtcblxuZXhwb3J0IGNvbnN0IElOSVRJQUxfQkFTRV9ERUNLX1NJWkUgPSAxMjtcbmV4cG9ydCBjb25zdCBEUkFGVF9QSUNLX0NPVU5UID0gMztcbmV4cG9ydCBjb25zdCBJTklUSUFMX1RPVEFMX0RFQ0tfU0laRSA9IElOSVRJQUxfQkFTRV9ERUNLX1NJWkUgKyBEUkFGVF9QSUNLX0NPVU5UO1xuXG5leHBvcnQgZnVuY3Rpb24gZ2V0Qm9hcmRSb3RhdGlvbkRlZyhcbiAgc2lkZTogQm9hcmRTaWRlLFxuICBmYWNpbmc6IEZhY2luZ0RpcmVjdGlvbiB8IG51bGwsXG4gIHZlcnRpY2FsTGF5b3V0ID0gZmFsc2Vcbik6IG51bWJlciB7XG4gIGlmICghZmFjaW5nKSByZXR1cm4gMDtcbiAgaWYgKHZlcnRpY2FsTGF5b3V0KSB7XG4gICAgLy8gUG9ydHJhaXQgc3RhY2tlZCBsYXlvdXQ6IEVuZW15IG9uIHRvcCAoY2hvc2VuIGZhY2UgLT4gYm90dG9tL3NvdXRoIGVkZ2UpLFxuICAgIC8vIFBsYXllciBvbiBib3R0b20gKGNob3NlbiBmYWNlIC0+IHRvcC9ub3J0aCBlZGdlKS5cbiAgICBpZiAoc2lkZSA9PT0gJ3BsYXllcicpIHtcbiAgICAgIHN3aXRjaCAoZmFjaW5nKSB7XG4gICAgICAgIGNhc2UgJ25vcnRoJzpcbiAgICAgICAgICByZXR1cm4gMDtcbiAgICAgICAgY2FzZSAnd2VzdCc6XG4gICAgICAgICAgcmV0dXJuIDkwO1xuICAgICAgICBjYXNlICdlYXN0JzpcbiAgICAgICAgICByZXR1cm4gLTkwO1xuICAgICAgICBjYXNlICdzb3V0aCc6XG4gICAgICAgICAgcmV0dXJuIDE4MDtcbiAgICAgIH1cbiAgICB9IGVsc2Uge1xuICAgICAgc3dpdGNoIChmYWNpbmcpIHtcbiAgICAgICAgY2FzZSAnc291dGgnOlxuICAgICAgICAgIHJldHVybiAwO1xuICAgICAgICBjYXNlICdlYXN0JzpcbiAgICAgICAgICByZXR1cm4gOTA7XG4gICAgICAgIGNhc2UgJ3dlc3QnOlxuICAgICAgICAgIHJldHVybiAtOTA7XG4gICAgICAgIGNhc2UgJ25vcnRoJzpcbiAgICAgICAgICByZXR1cm4gMTgwO1xuICAgICAgfVxuICAgIH1cbiAgfVxuXG4gIGlmIChzaWRlID09PSAncGxheWVyJykge1xuICAgIHN3aXRjaCAoZmFjaW5nKSB7XG4gICAgICBjYXNlICdlYXN0JzpcbiAgICAgICAgcmV0dXJuIDA7XG4gICAgICBjYXNlICdub3J0aCc6XG4gICAgICAgIHJldHVybiA5MDtcbiAgICAgIGNhc2UgJ3NvdXRoJzpcbiAgICAgICAgcmV0dXJuIC05MDtcbiAgICAgIGNhc2UgJ3dlc3QnOlxuICAgICAgICByZXR1cm4gMTgwO1xuICAgIH1cbiAgfSBlbHNlIHtcbiAgICBzd2l0Y2ggKGZhY2luZykge1xuICAgICAgY2FzZSAnd2VzdCc6XG4gICAgICAgIHJldHVybiAwO1xuICAgICAgY2FzZSAnbm9ydGgnOlxuICAgICAgICByZXR1cm4gLTkwO1xuICAgICAgY2FzZSAnc291dGgnOlxuICAgICAgICByZXR1cm4gOTA7XG4gICAgICBjYXNlICdlYXN0JzpcbiAgICAgICAgcmV0dXJuIC0xODA7XG4gICAgfVxuICB9XG59XG5cbmV4cG9ydCBmdW5jdGlvbiBnZXRPcmRlcmVkRmFjZUNlbGxzKFxuICBzaWRlOiBCb2FyZFNpZGUsXG4gIGZhY2luZzogRmFjaW5nRGlyZWN0aW9uXG4pOiBbbnVtYmVyLCBudW1iZXIsIG51bWJlcl0ge1xuICBpZiAoc2lkZSA9PT0gJ3BsYXllcicpIHtcbiAgICBzd2l0Y2ggKGZhY2luZykge1xuICAgICAgY2FzZSAnZWFzdCc6XG4gICAgICAgIHJldHVybiBbMiwgNSwgOF07XG4gICAgICBjYXNlICdub3J0aCc6XG4gICAgICAgIHJldHVybiBbMCwgMSwgMl07XG4gICAgICBjYXNlICdzb3V0aCc6XG4gICAgICAgIHJldHVybiBbOCwgNywgNl07XG4gICAgICBjYXNlICd3ZXN0JzpcbiAgICAgICAgcmV0dXJuIFs2LCAzLCAwXTtcbiAgICB9XG4gIH0gZWxzZSB7XG4gICAgc3dpdGNoIChmYWNpbmcpIHtcbiAgICAgIGNhc2UgJ3dlc3QnOlxuICAgICAgICByZXR1cm4gWzAsIDMsIDZdO1xuICAgICAgY2FzZSAnbm9ydGgnOlxuICAgICAgICByZXR1cm4gWzIsIDEsIDBdO1xuICAgICAgY2FzZSAnc291dGgnOlxuICAgICAgICByZXR1cm4gWzYsIDcsIDhdO1xuICAgICAgY2FzZSAnZWFzdCc6XG4gICAgICAgIHJldHVybiBbOCwgNSwgMl07XG4gICAgfVxuICB9XG59XG5cbmV4cG9ydCBmdW5jdGlvbiBnZXRPcHBvc2luZ0ZhY2VDZWxsKFxuICBhdHRhY2tlclNpZGU6IEJvYXJkU2lkZSxcbiAgY2VsbEluZGV4OiBudW1iZXIsXG4gIGF0dGFja2VyRmFjaW5nOiBGYWNpbmdEaXJlY3Rpb24sXG4gIGRlZmVuZGVyRmFjaW5nOiBGYWNpbmdEaXJlY3Rpb25cbik6IG51bWJlciB7XG4gIGNvbnN0IGRlZmVuZGVyU2lkZTogQm9hcmRTaWRlID0gYXR0YWNrZXJTaWRlID09PSAncGxheWVyJyA/ICdlbmVteScgOiAncGxheWVyJztcbiAgY29uc3QgYXR0YWNrZXJPcmRlcmVkID0gZ2V0T3JkZXJlZEZhY2VDZWxscyhhdHRhY2tlclNpZGUsIGF0dGFja2VyRmFjaW5nKTtcbiAgY29uc3QgZGVmZW5kZXJPcmRlcmVkID0gZ2V0T3JkZXJlZEZhY2VDZWxscyhkZWZlbmRlclNpZGUsIGRlZmVuZGVyRmFjaW5nKTtcbiAgY29uc3Qgc2xvdElkeCA9IGF0dGFja2VyT3JkZXJlZC5pbmRleE9mKGNlbGxJbmRleCk7XG4gIGlmIChzbG90SWR4ID09PSAtMSkgcmV0dXJuIGRlZmVuZGVyT3JkZXJlZFsxXTtcbiAgcmV0dXJuIGRlZmVuZGVyT3JkZXJlZFtzbG90SWR4XTtcbn1cblxuZXhwb3J0IGZ1bmN0aW9uIGdldEZvcndhcmRMaW5lQ2VsbHMoXG4gIGF0dGFja2VyU2lkZTogQm9hcmRTaWRlLFxuICBjZWxsSW5kZXg6IG51bWJlcixcbiAgYXR0YWNrZXJGYWNpbmc6IEZhY2luZ0RpcmVjdGlvbixcbiAgZGVmZW5kZXJGYWNpbmc6IEZhY2luZ0RpcmVjdGlvblxuKTogW251bWJlciwgbnVtYmVyLCBudW1iZXJdIHtcbiAgY29uc3Qgc3RhcnRDZWxsID0gZ2V0T3Bwb3NpbmdGYWNlQ2VsbChhdHRhY2tlclNpZGUsIGNlbGxJbmRleCwgYXR0YWNrZXJGYWNpbmcsIGRlZmVuZGVyRmFjaW5nKTtcbiAgbGV0IHN0ZXAgPSAwO1xuICBzd2l0Y2ggKGRlZmVuZGVyRmFjaW5nKSB7XG4gICAgY2FzZSAnbm9ydGgnOlxuICAgICAgc3RlcCA9IDM7XG4gICAgICBicmVhaztcbiAgICBjYXNlICdzb3V0aCc6XG4gICAgICBzdGVwID0gLTM7XG4gICAgICBicmVhaztcbiAgICBjYXNlICd3ZXN0JzpcbiAgICAgIHN0ZXAgPSAxO1xuICAgICAgYnJlYWs7XG4gICAgY2FzZSAnZWFzdCc6XG4gICAgICBzdGVwID0gLTE7XG4gICAgICBicmVhaztcbiAgfVxuICByZXR1cm4gW3N0YXJ0Q2VsbCwgc3RhcnRDZWxsICsgc3RlcCwgc3RhcnRDZWxsICsgc3RlcCAqIDJdO1xufVxuXG5leHBvcnQgaW50ZXJmYWNlIFRyYWl0QmFkZ2VJbmZvIHtcbiAgdGV4dDogc3RyaW5nO1xuICB0aXBLZXk6IHN0cmluZztcbiAgY3NzQ2xhc3M/OiBzdHJpbmc7XG59XG5cbmV4cG9ydCBmdW5jdGlvbiBnZXRDYXJkVHJhaXRCYWRnZXMoYzogQ2FyZERlZik6IFRyYWl0QmFkZ2VJbmZvW10ge1xuICBjb25zdCBsaXN0OiBUcmFpdEJhZGdlSW5mb1tdID0gW107XG4gIGlmIChjLmZpcnN0U3RyaWtlKSB7XG4gICAgbGlzdC5wdXNoKHsgdGV4dDogJ1x1MjZBMVx1NTE0OFx1NTIzNicsIHRpcEtleTogJ2ZpcnN0X3N0cmlrZScsIGNzc0NsYXNzOiAncGlsbC1maXJzdC1zdHJpa2UnIH0pO1xuICB9XG4gIGlmIChjLmFybW9yICYmIGMuYXJtb3IgPiAwKSB7XG4gICAgbGlzdC5wdXNoKHsgdGV4dDogYFx1RDgzRFx1REVFMVx1OTFDRFx1ODhDNS0ke2MuYXJtb3J9YCwgdGlwS2V5OiAnaGVhdnlfYXJtb3InLCBjc3NDbGFzczogJ3BpbGwtYXJtb3InIH0pO1xuICB9XG4gIGlmIChjLnBpZXJjZSkge1xuICAgIGxpc3QucHVzaCh7IHRleHQ6ICdcdTI3QjZcdThDQUJcdTkwMUEnLCB0aXBLZXk6ICdwaWVyY2UnLCBjc3NDbGFzczogJ3BpbGwtcGllcmNlJyB9KTtcbiAgfVxuICBpZiAoYy5hbnRpQWlyQm9udXMgJiYgYy5hbnRpQWlyQm9udXMgPiAyKSB7XG4gICAgbGlzdC5wdXNoKHsgdGV4dDogYFx1MjVDRVx1NUJGRVx1N0E3QSske2MuYW50aUFpckJvbnVzfWAsIHRpcEtleTogJ2FudGlfYWlyJywgY3NzQ2xhc3M6ICdwaWxsLXRyYWl0JyB9KTtcbiAgfSBlbHNlIGlmIChjLmFudGlBaXJCb251cyAmJiBjLmFudGlBaXJCb251cyA+IDAgJiYgYy5hdHRhY2tUeXBlICE9PSAncmFuZ2VkJykge1xuICAgIGxpc3QucHVzaCh7IHRleHQ6IGBcdTI1Q0VcdTVCRkVcdTdBN0ErJHtjLmFudGlBaXJCb251c31gLCB0aXBLZXk6ICdhbnRpX2FpcicsIGNzc0NsYXNzOiAncGlsbC10cmFpdCcgfSk7XG4gIH1cbiAgaWYgKGMuYW50aUdyb3VuZEJvbnVzICYmIGMuYW50aUdyb3VuZEJvbnVzID4gMCkge1xuICAgIGxpc3QucHVzaCh7IHRleHQ6IGBcdTI3NTZcdTVCRkVcdTU3MzArJHtjLmFudGlHcm91bmRCb251c31gLCB0aXBLZXk6ICdhbnRpX2dyb3VuZCcsIGNzc0NsYXNzOiAncGlsbC10cmFpdCcgfSk7XG4gIH1cbiAgaWYgKGMuYWRqYWNlbnRCdWZmKSB7XG4gICAgY29uc3QgcGFydHM6IHN0cmluZ1tdID0gW107XG4gICAgaWYgKGMuYWRqYWNlbnRCdWZmLmF0KSBwYXJ0cy5wdXNoKGBBVCske2MuYWRqYWNlbnRCdWZmLmF0fWApO1xuICAgIGlmIChjLmFkamFjZW50QnVmZi5ocCkgcGFydHMucHVzaChgSFArJHtjLmFkamFjZW50QnVmZi5ocH1gKTtcbiAgICBsaXN0LnB1c2goeyB0ZXh0OiBgXHUyNzI3XHU5NkEzXHU2M0E1JHtwYXJ0cy5qb2luKCcvJyl9YCwgdGlwS2V5OiAnYWRqYWNlbnRfYnVmZicsIGNzc0NsYXNzOiAncGlsbC1idWZmJyB9KTtcbiAgfVxuICBpZiAoYy5vbktpbGxFZmZlY3QpIHtcbiAgICBjb25zdCBvayA9IGMub25LaWxsRWZmZWN0O1xuICAgIGxldCBsYWJlbCA9ICdcdTI2MDVcdTY0ODNcdTc4MzRcdTY2NDInO1xuICAgIGlmIChvay50eXBlID09PSAnZ2Fpbl9tYW5hJykgbGFiZWwgPSBgXHUyNjA1XHU2NDgzXHU3ODM0Olx1RkY3QVx1RkY3RFx1RkY4NCske29rLmFtb3VudH1gO1xuICAgIGVsc2UgaWYgKG9rLnR5cGUgPT09ICdoZWFsX3ZlaGljbGUnKSBsYWJlbCA9IGBcdTI2MDVcdTY0ODNcdTc4MzQ6XHU1NkRFXHU1RkE5KyR7b2suYW1vdW50fWA7XG4gICAgZWxzZSBpZiAob2sudHlwZSA9PT0gJ2RhbWFnZV92ZWhpY2xlJykgbGFiZWwgPSBgXHUyNjA1XHU2NDgzXHU3ODM0Olx1OEZGRFx1NjQ4MyR7b2suYW1vdW50fWA7XG4gICAgZWxzZSBpZiAob2sudHlwZSA9PT0gJ2J1ZmZfc2VsZl9hdCcpIGxhYmVsID0gYFx1MjYwNVx1NjQ4M1x1NzgzNDpBVCske29rLmFtb3VudH1gO1xuICAgIGxpc3QucHVzaCh7IHRleHQ6IGxhYmVsLCB0aXBLZXk6ICdvbl9raWxsJywgY3NzQ2xhc3M6ICdwaWxsLW9ua2lsbCcgfSk7XG4gIH1cbiAgcmV0dXJuIGxpc3Q7XG59XG5cbmV4cG9ydCBmdW5jdGlvbiBnZXRDYXJkVHJhaXRCYWRnZShjOiBDYXJkRGVmKTogc3RyaW5nIHwgbnVsbCB7XG4gIGNvbnN0IGJhZGdlcyA9IGdldENhcmRUcmFpdEJhZGdlcyhjKS5maWx0ZXIoKGIpID0+IGIudGlwS2V5ICE9PSAnZmlyc3Rfc3RyaWtlJyk7XG4gIHJldHVybiBiYWRnZXMubGVuZ3RoID4gMCA/IGJhZGdlc1swXS50ZXh0IDogbnVsbDtcbn1cblxuZXhwb3J0IGNvbnN0IERFRkFVTFRfVkVISUNMRV9ERUY6IFZlaGljbGVEZWYgPSB7XG4gIGlkOiAnc3RhbmRhcmQnLFxuICBuYW1lOiAnXHU2QzRFXHU3NTI4XHUzMEQzXHUzMEZDXHUzMEFGXHUzMEVCJyxcbiAgc2hvcnROYW1lOiAnXHU2QzRFXHU3NTI4XHUzMEIzXHUzMEEyJyxcbiAgYmFkZ2U6ICdBVDIgLyBIUDI1IC8gXHU4MEZEXHU1MjlCXHUzMDZBXHUzMDU3JyxcbiAgc2hvcnRCYWRnZTogJ1x1ODBGRFx1NTI5Qlx1MzA2QVx1MzA1NycsXG4gIGhwOiAyNSxcbiAgYXQ6IDIsXG4gIGljb246ICd2ZWhpY2xlJyxcbiAgYWNjZW50OiAnI2U5YzQ2YScsXG4gIG1lcml0OiAnXHU2MjcxXHUzMDQ0XHUzMDg0XHUzMDU5XHUzMDQ0XHU2QTE5XHU2RTk2XHUzMEI5XHUzMERBXHUzMEMzXHUzMEFGXHVGRjA4QVQgMiAvIEhQIDI1XHVGRjA5JyxcbiAgZGVtZXJpdDogJ1x1NzI3OVx1NkI4QVx1ODBGRFx1NTI5Qlx1MzA2QVx1MzA1N1x1RkYwOFx1NzI3OVx1NkI4QVx1MzBEM1x1MzBGQ1x1MzBBRlx1MzBFQjVcdTdBMkVcdTMwNkZcdTMwQzlcdTMwRTlcdTMwRDVcdTMwQzhcdTMwRTJcdTMwRkNcdTMwQzlcdTVDMDJcdTc1MjhcdUZGMDknLFxuICBkZXNjOiAnXHU3Mjc5XHU2QjhBXHU4MEZEXHU1MjlCXHUzMDkyXHU2MzAxXHUzMDVGXHUzMDZBXHUzMDQ0XHU2QTE5XHU2RTk2XHUzMDZFXHU2QzRFXHU3NTI4XHUzMEQzXHUzMEZDXHUzMEFGXHUzMEVCXHVGRjA4QVQgMiAvIEhQIDI1XHVGRjA5XHUzMDAyXHU2QkNFXHUzMEJGXHUzMEZDXHUzMEYzXHU0RUE0XHU2MjI2XHU5NzYyXHUzMDc4XHU2M0Y0XHU4Qjc3XHU3ODMyXHU2NDgzXHUzMDkyXHU4ODRDXHUzMDQ2XHUzMDAyJyxcbn07XG5cbmV4cG9ydCBjb25zdCBWRUhJQ0xFX0RFRlM6IFZlaGljbGVEZWZbXSA9IFtcbiAge1xuICAgIGlkOiAnaGVhdnknLFxuICAgIG5hbWU6ICdcdTkxQ0RcdTg4QzVcdTc1MzJcdTg5ODFcdTU4NUUnLFxuICAgIHNob3J0TmFtZTogJ1x1OTFDRFx1ODhDNVx1NzUzMlx1ODk4MVx1NTg1RScsXG4gICAgYmFkZ2U6ICdIUDQ1XHUzMEZCXHU5MUNEXHU4OEM1LTEgLyBcdTY3MDBcdTU5MjdcdUZGN0FcdUZGN0RcdUZGODQtMScsXG4gICAgc2hvcnRCYWRnZTogJ1x1RDgzRFx1REVFMVx1OTFDRFx1ODhDNS0xJyxcbiAgICBocDogNDUsXG4gICAgYXQ6IDMsXG4gICAgYXJtb3I6IDEsXG4gICAgbWF4Q29zdERlbHRhOiAtMSxcbiAgICBpY29uOiAndmVoaWNsZV9oZWF2eScsXG4gICAgYWNjZW50OiAnI2YwYjg2ZScsXG4gICAgbWVyaXQ6ICdcdTUyMURcdTY3MUZIUDQ1IFx1RkYwNiBcdTgxRUFcdThFQUJcdTMwNkJcdTg4QUJcdTMwQzBcdTMwRTFcdTMwRkNcdTMwQjgtMVx1MzAwQ1x1OTFDRFx1ODhDNVx1MzAwRCcsXG4gICAgZGVtZXJpdDogJ1x1NjcwMFx1NTkyN1x1MzBCM1x1MzBCOVx1MzBDOFx1NEUwQVx1OTY1MFx1MzA0QzFcdTRGNEVcdTMwNDRcdUZGMDhcdTRFMEFcdTk2NTA3XHVGRjA5JyxcbiAgICBkZXNjOiAnXHU1MjFEXHU2NzFGSFA0NVx1MzA2OFx1MzAwQ1x1OTFDRFx1ODhDNS0xXHUzMDBEXHUzMDY3XHU1NzI3XHU1MDEyXHU3Njg0XHU4MDEwXHU0RTQ1XHUzMDkyXHU4QTg3XHUzMDhCXHU4OTgxXHU1ODVFXHUzMDAyXHUzMDVGXHUzMDYwXHUzMDU3XHU2NzAwXHU1OTI3XHUzMEIzXHUzMEI5XHUzMEM4XHU0RTBBXHU5NjUwXHUzMDRDN1x1RkYwOC0xXHVGRjA5XHUzMDZCXHU1MjM2XHU5NjUwXHUzMDU1XHUzMDhDXHUzMDhCXHU2MzAxXHU0RTQ1XHU2MjI2XHU3Mjc5XHU1MzE2XHU1NzhCXHUzMDAyJyxcbiAgfSxcbiAge1xuICAgIGlkOiAnc3VwcG9ydCcsXG4gICAgbmFtZTogJ1x1ODA1Nlx1NTdERlx1MzA2RVx1Nzk2RFx1NThDNycsXG4gICAgc2hvcnROYW1lOiAnXHU4MDU2XHU1N0RGXHU3OTZEXHU1OEM3JyxcbiAgICBiYWRnZTogJ1x1NkJDRVRcdTk2QTNcdTYzQTVcdTU2REVcdTVGQTkrMiAvIEFUMCcsXG4gICAgc2hvcnRCYWRnZTogJ1x1MjcyNlx1NTZERVx1NUZBOSsyJyxcbiAgICBocDogMzAsXG4gICAgYXQ6IDAsXG4gICAgaGVhbEFkamFjZW50OiAyLFxuICAgIGljb246ICd2ZWhpY2xlX3N1cHBvcnQnLFxuICAgIGFjY2VudDogJyM1Y2U2YTAnLFxuICAgIG1lcml0OiAnXHU2QkNFXHUzMEJGXHUzMEZDXHUzMEYzXHU3RDQyXHU0RTg2XHU2NjQyXHUzMDZCXHU1NDY4XHU1NkYyXHU1NDczXHU2NUI5XHU1MTY4XHU1NEUxXHUzMDZFSFBcdTMwOTIyXHU1NkRFXHU1RkE5JyxcbiAgICBkZW1lcml0OiAnXHUzMEQzXHUzMEZDXHUzMEFGXHUzMEVCXHU4MUVBXHU0RjUzXHUzMDZFXHU2NTNCXHU2NDgzXHUzMEZCXHU1M0NEXHU2NDgzXHU1MjlCXHUzMDRDMCcsXG4gICAgZGVzYzogJ1x1NkJDRVx1MzBCRlx1MzBGQ1x1MzBGM1x1N0Q0Mlx1NEU4Nlx1NjY0Mlx1MzA2Qlx1OTZBM1x1NjNBNVx1MzA1OVx1MzA4Qlx1NTQ3M1x1NjVCOVx1NTE2OFx1NTRFMVx1MzA2RUhQXHUzMDkyMlx1NTZERVx1NUZBOVx1MzA1OVx1MzA4Qlx1NjUyRlx1NjNGNFx1NTc4Qlx1MzAwMlx1ODFFQVx1OEVBQlx1MzA2Rlx1NjUzQlx1NjQ4M1x1NTI5QjBcdTMwNkVcdTMwNUZcdTMwODFcdTMwRTZcdTMwQ0JcdTMwQzNcdTMwQzhcdTMwNkVcdTdEQURcdTYzMDFcdTUyOUJcdTMwNENcdTkzNzVcdTMwNjhcdTMwNkFcdTMwOEJcdTMwMDInLFxuICB9LFxuICB7XG4gICAgaWQ6ICdhcm1lZCcsXG4gICAgbmFtZTogJ1x1N0QwNVx1ODRFRVx1MzA2RVx1N0E4MVx1NjQ4M1x1NjIyNlx1OEVDQScsXG4gICAgc2hvcnROYW1lOiAnXHU3RDA1XHU4NEVFXHU2MjI2XHU4RUNBJyxcbiAgICBiYWRnZTogJ0FUNFx1MzBGQlx1MjZBMVx1NTE0OFx1NTIzNiAvIEhQMjAnLFxuICAgIHNob3J0QmFkZ2U6ICdcdTI2QTFcdTUxNDhcdTUyMzZBVDQnLFxuICAgIGhwOiAyMCxcbiAgICBhdDogNCxcbiAgICBmaXJzdFN0cmlrZTogdHJ1ZSxcbiAgICBpY29uOiAndmVoaWNsZV9hcm1lZCcsXG4gICAgYWNjZW50OiAnI2ZmN2I2YicsXG4gICAgbWVyaXQ6ICdcdTgxRUFcdThFQUJcdTMwNENBVDRcdTMwRkJcdTI2QTFcdTUxNDhcdTUyMzZcdTMwOTJcdTYzMDFcdTMwNjFcdTRFQTRcdTYyMjZcdTk3NjJcdTMwNzhcdTUxNDhcdTUyMzZcdTc4MzJcdTY0ODMnLFxuICAgIGRlbWVyaXQ6ICdcdTUyMURcdTY3MUZIUDIwXHUzMDY4XHU5NzVFXHU1RTM4XHUzMDZCXHU4MTA2XHUzMDQ0JyxcbiAgICBkZXNjOiAnXHUzMEQzXHUzMEZDXHUzMEFGXHUzMEVCXHU4MUVBXHU0RjUzXHUzMDRDQVQ0XHUzMDY4XHUzMDBDXHU1MTQ4XHU1MjM2XHUzMDBEXHUzMDkyXHU2MzAxXHUzMDYxXHUzMDAxXHU2NTc1XHUzMDg4XHUzMDhBXHU1MTQ4XHUzMDZCXHU0RUE0XHU2MjI2XHU5NzYyXHUzMDkyXHU3MTNDXHUzMDREXHU2MjU1XHUzMDQ2XHU4RDg1XHU2NTNCXHU2NDgzXHU1NzhCXHUzMDAyXHU1MjFEXHU2NzFGSFAyMFx1MzA2OFx1ODEwNlx1MzA0NFx1MzA1Rlx1MzA4MVx1NzdFRFx1NjcxRlx1NkM3QVx1NjIyNlx1MzA5Mlx1NzJEOVx1MzA0OFx1MzAwMicsXG4gIH0sXG4gIHtcbiAgICBpZDogJ2NvbW1hbmQnLFxuICAgIG5hbWU6ICdcdTlCNTRcdTVDMEVcdTUzRjhcdTRFRTRcdTgyNjYnLFxuICAgIHNob3J0TmFtZTogJ1x1OUI1NFx1NUMwRVx1NTNGOFx1NEVFNFx1ODI2NicsXG4gICAgYmFkZ2U6ICdcdTk1OEJcdTU5Q0ImXHU0RTBBXHU5NjUwXHVGRjdBXHVGRjdEXHVGRjg0KzEgLyBIUDIyXHUzMEZCXHU2RDg4XHU1M0JCSFAyJyxcbiAgICBzaG9ydEJhZGdlOiAnXHVGRjdBXHVGRjdEXHVGRjg0KzEnLFxuICAgIGhwOiAyMixcbiAgICBhdDogMyxcbiAgICBzdGFydENvc3REZWx0YTogMSxcbiAgICBtYXhDb3N0RGVsdGE6IDEsXG4gICAgZGlzbWlzc0hwQ29zdDogMixcbiAgICBpY29uOiAndmVoaWNsZV9jb21tYW5kJyxcbiAgICBhY2NlbnQ6ICcjNWNkNmZmJyxcbiAgICBtZXJpdDogJ1x1NkJDRVx1MzBCRlx1MzBGQ1x1MzBGM1x1OTU4Qlx1NTlDQlx1MzBCM1x1MzBCOVx1MzBDOFx1RkYwNlx1NjcwMFx1NTkyN1x1MzBCM1x1MzBCOVx1MzBDOFx1NEUwQVx1OTY1MFx1MzA0QysxXHVGRjA4NFx1MzAxQzlcdUZGMDknLFxuICAgIGRlbWVyaXQ6ICdcdTUyMURcdTY3MUZIUDIyIFx1RkYwNiBcdTVGMzdcdTUyMzZcdTZEODhcdTUzQkJcdTMwNkVIUFx1NEVFM1x1NTExRlx1MzA0QzJcdTMwNkJcdTU4OTdcdTUyQTAnLFxuICAgIGRlc2M6ICdcdTZCQ0VcdTMwQkZcdTMwRkNcdTMwRjNcdTMwNkVcdTk1OEJcdTU5Q0JcdTMwRkJcdTY3MDBcdTU5MjdcdTMwQjNcdTMwQjlcdTMwQzhcdTMwNEMrMVx1MzA1NVx1MzA4Q1x1MzA4Qlx1NTkyN1x1NTc4Qlx1NTJBMFx1OTAxRlx1NTc4Qlx1MzAwMlx1MzA1Rlx1MzA2MFx1MzA1N1x1NTIxRFx1NjcxRkhQMjJcdTMwNjhcdTRGNEVcdTMwNEZcdTMwMDFcdTMwRTZcdTMwQ0JcdTMwQzNcdTMwQzhcdTVGMzdcdTUyMzZcdTZEODhcdTUzQkJcdTMwNkVcdTRFRTNcdTUxMUZcdTMwODJIUDJcdTMwNkJcdTU4OTdcdTMwNDhcdTMwOEJcdTMwMDInLFxuICB9LFxuICB7XG4gICAgaWQ6ICdjYXJyaWVyJyxcbiAgICBuYW1lOiAnXHU1OTI5XHU3QTdBXHU2QkNEXHU4MjY2JyxcbiAgICBzaG9ydE5hbWU6ICdcdTU5MjlcdTdBN0FcdTZCQ0RcdTgyNjYnLFxuICAgIGJhZGdlOiAnXHU3QTdBXHU0RTJEXHVGRjdBXHVGRjdEXHVGRjg0LTEmQVQrMSAvIFx1NTczMFx1NEUwQUFULTEnLFxuICAgIHNob3J0QmFkZ2U6ICdcdTI3MjdcdTdBN0FcdTcyNzlcdTUzMTYnLFxuICAgIGhwOiAzMCxcbiAgICBhdDogMyxcbiAgICBhaXJDb3N0RGVsdGE6IC0xLFxuICAgIGFpckF0RGVsdGE6IDEsXG4gICAgZ3JvdW5kQXREZWx0YTogLTEsXG4gICAgaWNvbjogJ3ZlaGljbGVfY2FycmllcicsXG4gICAgYWNjZW50OiAnI2M3OGRmZicsXG4gICAgbWVyaXQ6ICdcdTU0NzNcdTY1QjlcdTMwMENcdTdBN0FcdTRFMkRcdTMwMERcdTMwRTZcdTMwQ0JcdTMwQzNcdTMwQzhcdTMwNkVcdTMwQjNcdTMwQjlcdTMwQzgtMVx1RkYwOFx1NjcwMFx1NEY0RTFcdUZGMDlcdUZGMDZBVCsxJyxcbiAgICBkZW1lcml0OiAnXHU1NDczXHU2NUI5XHUzMDBDXHU1NzMwXHU0RTBBXHUzMDBEXHUzMEU2XHUzMENCXHUzMEMzXHUzMEM4XHUzMDZFQVRcdTMwNEMtMVx1MzA1NVx1MzA4Q1x1MzA4Qlx1RkYwOFx1NjcwMFx1NEY0RTFcdUZGMDknLFxuICAgIGRlc2M6ICdcdTU0NzNcdTY1QjlcdTMwNkVcdTMwMENcdTdBN0FcdTRFMkRcdTMwMERcdTMwRTZcdTMwQ0JcdTMwQzNcdTMwQzhcdTMwOTJcdTMwQjNcdTMwQjlcdTMwQzgtMVx1MzBGQkFUKzFcdTMwNjdcdTU5MjdcdTVFNDVcdTVGMzdcdTUzMTZcdTMwNTlcdTMwOEJcdTdBN0FcdTYyMjZcdTcyNzlcdTUzMTZcdTZCQ0RcdTgyNjZcdTMwMDJcdTRFRTNcdTMwOEZcdTMwOEFcdTMwNkJcdTMwMENcdTU3MzBcdTRFMEFcdTMwMERcdTMwRTZcdTMwQ0JcdTMwQzNcdTMwQzhcdTMwNkVBVFx1MzA0Qy0xXHUzMDU1XHUzMDhDXHUzMDhCXHUzMDAyJyxcbiAgfSxcbl07XG5cbmV4cG9ydCBmdW5jdGlvbiBnZXRWZWhpY2xlRGVmQnlJZChpZDogVmVoaWNsZUlkKTogVmVoaWNsZURlZiB7XG4gIHJldHVybiBWRUhJQ0xFX0RFRlMuZmluZCgodikgPT4gdi5pZCA9PT0gaWQpID8/IERFRkFVTFRfVkVISUNMRV9ERUY7XG59XG5cbmV4cG9ydCBmdW5jdGlvbiBnZXRSYW5kb21WZWhpY2xlRGVmKCk6IFZlaGljbGVEZWYge1xuICByZXR1cm4gVkVISUNMRV9ERUZTW01hdGguZmxvb3IoTWF0aC5yYW5kb20oKSAqIFZFSElDTEVfREVGUy5sZW5ndGgpXTtcbn1cblxuZXhwb3J0IGZ1bmN0aW9uIGdldEVmZmVjdGl2ZUNhcmRDb3N0Rm9yVmVoaWNsZShjYXJkOiBDYXJkRGVmLCB2ZWg6IFZlaGljbGVEZWYpOiBudW1iZXIge1xuICBsZXQgY29zdCA9IGNhcmQuY29zdDtcbiAgaWYgKGNhcmQuYXR0cmlidXRlID09PSAnYWlyJyAmJiB2ZWguYWlyQ29zdERlbHRhKSB7XG4gICAgY29zdCA9IE1hdGgubWF4KDEsIGNvc3QgKyB2ZWguYWlyQ29zdERlbHRhKTtcbiAgfVxuICByZXR1cm4gY29zdDtcbn1cblxuZXhwb3J0IGZ1bmN0aW9uIGdldEVmZmVjdGl2ZUNhcmRBdEZvclZlaGljbGUoY2FyZDogQ2FyZERlZiwgdmVoOiBWZWhpY2xlRGVmKTogbnVtYmVyIHtcbiAgbGV0IGF0ID0gY2FyZC5hdDtcbiAgaWYgKGNhcmQuYXR0cmlidXRlID09PSAnYWlyJyAmJiB2ZWguYWlyQXREZWx0YSkge1xuICAgIGF0ICs9IHZlaC5haXJBdERlbHRhO1xuICB9IGVsc2UgaWYgKGNhcmQuYXR0cmlidXRlID09PSAnZ3JvdW5kJyAmJiB2ZWguZ3JvdW5kQXREZWx0YSkge1xuICAgIGF0ID0gTWF0aC5tYXgoMSwgYXQgKyB2ZWguZ3JvdW5kQXREZWx0YSk7XG4gIH1cbiAgcmV0dXJuIGF0O1xufVxuXG5leHBvcnQgZnVuY3Rpb24gYnVpbGRWZWhpY2xlQ2FyZERlZih2OiBWZWhpY2xlRGVmLCBzaWRlOiBCb2FyZFNpZGUpOiBDYXJkRGVmIHtcbiAgY29uc3QgcHJlZml4ID0gc2lkZSA9PT0gJ3BsYXllcicgPyAnXHU4MUVBXHU4RUNEJyA6ICdcdTY1NzVcdThFQ0QnO1xuICByZXR1cm4ge1xuICAgIGlkOiBgJHtzaWRlfV92ZWhpY2xlXyR7di5pZH1gLFxuICAgIG5hbWU6IHYubmFtZSxcbiAgICBzaG9ydE5hbWU6IHYuc2hvcnROYW1lLFxuICAgIGNvc3Q6IDAsXG4gICAgYXQ6IHYuYXQsXG4gICAgaHA6IHYuaHAsXG4gICAgYXJtb3I6IHYuYXJtb3IsXG4gICAgZmlyc3RTdHJpa2U6IHYuZmlyc3RTdHJpa2UsXG4gICAgYXR0YWNrVHlwZTogJ2FvZScsXG4gICAgYXR0YWNrUmFuZ2U6ICdhcm91bmQnLFxuICAgIGF0dHJpYnV0ZTogJ2dyb3VuZCcsXG4gICAgaWNvbjogdi5pY29uLFxuICAgIGRlc2M6IGAke3ByZWZpeH1cdTRFMkRcdTU5MkVcdTg5ODFcdTU4NUVcdTMwMTAke3YuYmFkZ2V9XHUzMDExXHVGRjFBJHt2LmRlc2N9YCxcbiAgfTtcbn1cblxuZXhwb3J0IGNvbnN0IFBMQVlFUl9WRUhJQ0xFX0RFRjogQ2FyZERlZiA9IGJ1aWxkVmVoaWNsZUNhcmREZWYoREVGQVVMVF9WRUhJQ0xFX0RFRiwgJ3BsYXllcicpO1xuZXhwb3J0IGNvbnN0IEVORU1ZX1ZFSElDTEVfREVGOiBDYXJkRGVmID0gYnVpbGRWZWhpY2xlQ2FyZERlZihERUZBVUxUX1ZFSElDTEVfREVGLCAnZW5lbXknKTtcblxuZXhwb3J0IGZ1bmN0aW9uIHJlbmRlckNhcmRTdmdJY29uKGljb246IENhcmRJY29uS2V5KTogc3RyaW5nIHtcbiAgc3dpdGNoIChpY29uKSB7XG4gICAgY2FzZSAna25pZ2h0JzpcbiAgICAgIHJldHVybiBgPHN2ZyB2aWV3Qm94PVwiMCAwIDQ4IDQ4XCIgY2xhc3M9XCJjYXJkLXN2Zy1pY29uXCIgYXJpYS1oaWRkZW49XCJ0cnVlXCI+XG4gICAgICAgIDxwYXRoIGQ9XCJNMjQgNiBMMzggMTIgVjI0IEMzOCAzMyAzMSAzOSAyNCA0MyBDMTcgMzkgMTAgMzMgMTAgMjQgVjEyIFpcIiBmaWxsPVwiY3VycmVudENvbG9yXCIgZmlsbC1vcGFjaXR5PVwiMC4yMlwiIHN0cm9rZT1cImN1cnJlbnRDb2xvclwiIHN0cm9rZS13aWR0aD1cIjIuNlwiLz5cbiAgICAgICAgPHBhdGggZD1cIk0yNCAxMiBWMzQgTTE2IDIyIEgzMlwiIHN0cm9rZT1cImN1cnJlbnRDb2xvclwiIHN0cm9rZS13aWR0aD1cIjNcIiBzdHJva2UtbGluZWNhcD1cInJvdW5kXCIvPlxuICAgICAgPC9zdmc+YDtcbiAgICBjYXNlICdhc3Nhc3Npbic6XG4gICAgICByZXR1cm4gYDxzdmcgdmlld0JveD1cIjAgMCA0OCA0OFwiIGNsYXNzPVwiY2FyZC1zdmctaWNvblwiIGFyaWEtaGlkZGVuPVwidHJ1ZVwiPlxuICAgICAgICA8cGF0aCBkPVwiTTEyIDM2IEwzNiAxMCBMMzIgMjIgTDIyIDMyIFpcIiBmaWxsPVwiY3VycmVudENvbG9yXCIgZmlsbC1vcGFjaXR5PVwiMC4yOFwiIHN0cm9rZT1cImN1cnJlbnRDb2xvclwiIHN0cm9rZS13aWR0aD1cIjIuNVwiIHN0cm9rZS1saW5lam9pbj1cInJvdW5kXCIvPlxuICAgICAgICA8cGF0aCBkPVwiTTEwIDE0IEwyMiAyNiBNMjYgMjIgTDM4IDM0XCIgc3Ryb2tlPVwiY3VycmVudENvbG9yXCIgc3Ryb2tlLXdpZHRoPVwiMi44XCIgc3Ryb2tlLWxpbmVjYXA9XCJyb3VuZFwiLz5cbiAgICAgICAgPGNpcmNsZSBjeD1cIjEzXCIgY3k9XCIzNVwiIHI9XCIyLjVcIiBmaWxsPVwiY3VycmVudENvbG9yXCIvPlxuICAgICAgPC9zdmc+YDtcbiAgICBjYXNlICdmYWlyeSc6XG4gICAgICByZXR1cm4gYDxzdmcgdmlld0JveD1cIjAgMCA0OCA0OFwiIGNsYXNzPVwiY2FyZC1zdmctaWNvblwiIGFyaWEtaGlkZGVuPVwidHJ1ZVwiPlxuICAgICAgICA8cGF0aCBkPVwiTTI0IDIyIEMxNiAxMCA2IDEyIDggMjIgQzEwIDI5IDE4IDI4IDI0IDI1IEMzMCAyOCAzOCAyOSA0MCAyMiBDNDIgMTIgMzIgMTAgMjQgMjIgWlwiIGZpbGw9XCJjdXJyZW50Q29sb3JcIiBmaWxsLW9wYWNpdHk9XCIwLjI2XCIgc3Ryb2tlPVwiY3VycmVudENvbG9yXCIgc3Ryb2tlLXdpZHRoPVwiMi4zXCIvPlxuICAgICAgICA8cGF0aCBkPVwiTTI0IDI1IEMxOCAzMiAxMyAzOCAxOCA0MCBDMjIgNDEgMjQgMzQgMjQgMzAgQzI0IDM0IDI2IDQxIDMwIDQwIEMzNSAzOCAzMCAzMiAyNCAyNSBaXCIgZmlsbD1cImN1cnJlbnRDb2xvclwiIGZpbGwtb3BhY2l0eT1cIjAuMlwiIHN0cm9rZT1cImN1cnJlbnRDb2xvclwiIHN0cm9rZS13aWR0aD1cIjJcIi8+XG4gICAgICAgIDxjaXJjbGUgY3g9XCIyNFwiIGN5PVwiMThcIiByPVwiM1wiIGZpbGw9XCJjdXJyZW50Q29sb3JcIi8+XG4gICAgICA8L3N2Zz5gO1xuICAgIGNhc2UgJ3NoaWVsZCc6XG4gICAgICByZXR1cm4gYDxzdmcgdmlld0JveD1cIjAgMCA0OCA0OFwiIGNsYXNzPVwiY2FyZC1zdmctaWNvblwiIGFyaWEtaGlkZGVuPVwidHJ1ZVwiPlxuICAgICAgICA8cGF0aCBkPVwiTTEwIDEwIEgzOCBWMjYgQzM4IDM1IDI0IDQyIDI0IDQyIEMyNCA0MiAxMCAzNSAxMCAyNiBaXCIgZmlsbD1cImN1cnJlbnRDb2xvclwiIGZpbGwtb3BhY2l0eT1cIjAuMjhcIiBzdHJva2U9XCJjdXJyZW50Q29sb3JcIiBzdHJva2Utd2lkdGg9XCIzXCIgc3Ryb2tlLWxpbmVqb2luPVwicm91bmRcIi8+XG4gICAgICAgIDxyZWN0IHg9XCIxOVwiIHk9XCIxNlwiIHdpZHRoPVwiMTBcIiBoZWlnaHQ9XCIxNFwiIHJ4PVwiMlwiIGZpbGw9XCJjdXJyZW50Q29sb3JcIiBmaWxsLW9wYWNpdHk9XCIwLjU1XCIgc3Ryb2tlPVwiY3VycmVudENvbG9yXCIgc3Ryb2tlLXdpZHRoPVwiMlwiLz5cbiAgICAgIDwvc3ZnPmA7XG4gICAgY2FzZSAnY3J1c2FkZXInOlxuICAgICAgcmV0dXJuIGA8c3ZnIHZpZXdCb3g9XCIwIDAgNDggNDhcIiBjbGFzcz1cImNhcmQtc3ZnLWljb25cIiBhcmlhLWhpZGRlbj1cInRydWVcIj5cbiAgICAgICAgPHBhdGggZD1cIk0xMyAxNCBDMTMgOCAzNSA4IDM1IDE0IFYzMCBDMzUgMzcgMjQgNDIgMjQgNDIgQzI0IDQyIDEzIDM3IDEzIDMwIFpcIiBmaWxsPVwiY3VycmVudENvbG9yXCIgZmlsbC1vcGFjaXR5PVwiMC4yNFwiIHN0cm9rZT1cImN1cnJlbnRDb2xvclwiIHN0cm9rZS13aWR0aD1cIjIuOFwiLz5cbiAgICAgICAgPHBhdGggZD1cIk0xNCAyMSBIMzQgTTI0IDEyIFYzNlwiIHN0cm9rZT1cImN1cnJlbnRDb2xvclwiIHN0cm9rZS13aWR0aD1cIjNcIiBzdHJva2UtbGluZWNhcD1cInJvdW5kXCIvPlxuICAgICAgICA8cGF0aCBkPVwiTTE4IDE2IEgzMFwiIHN0cm9rZT1cImN1cnJlbnRDb2xvclwiIHN0cm9rZS13aWR0aD1cIjJcIiBzdHJva2UtbGluZWNhcD1cInJvdW5kXCIvPlxuICAgICAgPC9zdmc+YDtcbiAgICBjYXNlICdsYW5jZXInOlxuICAgICAgcmV0dXJuIGA8c3ZnIHZpZXdCb3g9XCIwIDAgNDggNDhcIiBjbGFzcz1cImNhcmQtc3ZnLWljb25cIiBhcmlhLWhpZGRlbj1cInRydWVcIj5cbiAgICAgICAgPHBhdGggZD1cIk0xMCAzOCBMMzQgMTRcIiBzdHJva2U9XCJjdXJyZW50Q29sb3JcIiBzdHJva2Utd2lkdGg9XCIzLjJcIiBzdHJva2UtbGluZWNhcD1cInJvdW5kXCIvPlxuICAgICAgICA8cGF0aCBkPVwiTTM5IDkgTDM1IDIyIEwyNiAxMyBaXCIgZmlsbD1cImN1cnJlbnRDb2xvclwiLz5cbiAgICAgICAgPHBhdGggZD1cIk0xNiAyNiBMMjIgMzJcIiBzdHJva2U9XCJjdXJyZW50Q29sb3JcIiBzdHJva2Utd2lkdGg9XCIyLjZcIiBzdHJva2UtbGluZWNhcD1cInJvdW5kXCIvPlxuICAgICAgPC9zdmc+YDtcbiAgICBjYXNlICdhcmNoZXInOlxuICAgICAgcmV0dXJuIGA8c3ZnIHZpZXdCb3g9XCIwIDAgNDggNDhcIiBjbGFzcz1cImNhcmQtc3ZnLWljb25cIiBhcmlhLWhpZGRlbj1cInRydWVcIj5cbiAgICAgICAgPHBhdGggZD1cIk0xNiAxMCBDMzIgMTQgMzIgMzQgMTYgMzhcIiBmaWxsPVwibm9uZVwiIHN0cm9rZT1cImN1cnJlbnRDb2xvclwiIHN0cm9rZS13aWR0aD1cIjIuOFwiIHN0cm9rZS1saW5lY2FwPVwicm91bmRcIi8+XG4gICAgICAgIDxsaW5lIHgxPVwiMTZcIiB5MT1cIjEwXCIgeDI9XCIxNlwiIHkyPVwiMzhcIiBzdHJva2U9XCJjdXJyZW50Q29sb3JcIiBzdHJva2Utd2lkdGg9XCIxLjZcIiBzdHJva2UtZGFzaGFycmF5PVwiMyAyXCIvPlxuICAgICAgICA8bGluZSB4MT1cIjEyXCIgeTE9XCIyNFwiIHgyPVwiMzhcIiB5Mj1cIjI0XCIgc3Ryb2tlPVwiY3VycmVudENvbG9yXCIgc3Ryb2tlLXdpZHRoPVwiMi44XCIgc3Ryb2tlLWxpbmVjYXA9XCJyb3VuZFwiLz5cbiAgICAgICAgPHBvbHlnb24gcG9pbnRzPVwiNDEsMjQgMzMsMTkgMzMsMjlcIiBmaWxsPVwiY3VycmVudENvbG9yXCIvPlxuICAgICAgPC9zdmc+YDtcbiAgICBjYXNlICdzbmlwZXInOlxuICAgICAgcmV0dXJuIGA8c3ZnIHZpZXdCb3g9XCIwIDAgNDggNDhcIiBjbGFzcz1cImNhcmQtc3ZnLWljb25cIiBhcmlhLWhpZGRlbj1cInRydWVcIj5cbiAgICAgICAgPGNpcmNsZSBjeD1cIjI0XCIgY3k9XCIyNFwiIHI9XCIxNFwiIGZpbGw9XCJjdXJyZW50Q29sb3JcIiBmaWxsLW9wYWNpdHk9XCIwLjE0XCIgc3Ryb2tlPVwiY3VycmVudENvbG9yXCIgc3Ryb2tlLXdpZHRoPVwiMi40XCIvPlxuICAgICAgICA8Y2lyY2xlIGN4PVwiMjRcIiBjeT1cIjI0XCIgcj1cIjVcIiBmaWxsPVwibm9uZVwiIHN0cm9rZT1cImN1cnJlbnRDb2xvclwiIHN0cm9rZS13aWR0aD1cIjIuMlwiLz5cbiAgICAgICAgPHBhdGggZD1cIk0yNCA1IFYxNSBNMjQgMzMgVjQzIE01IDI0IEgxNSBNMzMgMjQgSDQzXCIgc3Ryb2tlPVwiY3VycmVudENvbG9yXCIgc3Ryb2tlLXdpZHRoPVwiMi42XCIgc3Ryb2tlLWxpbmVjYXA9XCJyb3VuZFwiLz5cbiAgICAgIDwvc3ZnPmA7XG4gICAgY2FzZSAnYmFsbGlzdGEnOlxuICAgICAgcmV0dXJuIGA8c3ZnIHZpZXdCb3g9XCIwIDAgNDggNDhcIiBjbGFzcz1cImNhcmQtc3ZnLWljb25cIiBhcmlhLWhpZGRlbj1cInRydWVcIj5cbiAgICAgICAgPHBhdGggZD1cIk05IDI4IEwyNCAxNCBMMzkgMjhcIiBmaWxsPVwibm9uZVwiIHN0cm9rZT1cImN1cnJlbnRDb2xvclwiIHN0cm9rZS13aWR0aD1cIjNcIiBzdHJva2UtbGluZWNhcD1cInJvdW5kXCIgc3Ryb2tlLWxpbmVqb2luPVwicm91bmRcIi8+XG4gICAgICAgIDxsaW5lIHgxPVwiMjRcIiB5MT1cIjhcIiB4Mj1cIjI0XCIgeTI9XCI0MFwiIHN0cm9rZT1cImN1cnJlbnRDb2xvclwiIHN0cm9rZS13aWR0aD1cIjNcIiBzdHJva2UtbGluZWNhcD1cInJvdW5kXCIvPlxuICAgICAgICA8cG9seWdvbiBwb2ludHM9XCIyNCw1IDE4LDE1IDMwLDE1XCIgZmlsbD1cImN1cnJlbnRDb2xvclwiLz5cbiAgICAgICAgPHBhdGggZD1cIk0xMyAzOCBMMjQgMzIgTDM1IDM4XCIgZmlsbD1cIm5vbmVcIiBzdHJva2U9XCJjdXJyZW50Q29sb3JcIiBzdHJva2Utd2lkdGg9XCIyLjZcIiBzdHJva2UtbGluZWNhcD1cInJvdW5kXCIvPlxuICAgICAgPC9zdmc+YDtcbiAgICBjYXNlICdjYW5ub24nOlxuICAgICAgcmV0dXJuIGA8c3ZnIHZpZXdCb3g9XCIwIDAgNDggNDhcIiBjbGFzcz1cImNhcmQtc3ZnLWljb25cIiBhcmlhLWhpZGRlbj1cInRydWVcIj5cbiAgICAgICAgPHBhdGggZD1cIk0xMCAyOCBMMzAgMTQgTDM3IDIyIEwxNyAzNiBaXCIgZmlsbD1cImN1cnJlbnRDb2xvclwiIGZpbGwtb3BhY2l0eT1cIjAuMjhcIiBzdHJva2U9XCJjdXJyZW50Q29sb3JcIiBzdHJva2Utd2lkdGg9XCIyLjZcIiBzdHJva2UtbGluZWpvaW49XCJyb3VuZFwiLz5cbiAgICAgICAgPGNpcmNsZSBjeD1cIjE3XCIgY3k9XCIzNVwiIHI9XCI1XCIgZmlsbD1cImN1cnJlbnRDb2xvclwiIGZpbGwtb3BhY2l0eT1cIjAuM1wiIHN0cm9rZT1cImN1cnJlbnRDb2xvclwiIHN0cm9rZS13aWR0aD1cIjIuNFwiLz5cbiAgICAgICAgPGNpcmNsZSBjeD1cIjM4XCIgY3k9XCIxMlwiIHI9XCI0XCIgZmlsbD1cImN1cnJlbnRDb2xvclwiLz5cbiAgICAgIDwvc3ZnPmA7XG4gICAgY2FzZSAnbWFnZSc6XG4gICAgICByZXR1cm4gYDxzdmcgdmlld0JveD1cIjAgMCA0OCA0OFwiIGNsYXNzPVwiY2FyZC1zdmctaWNvblwiIGFyaWEtaGlkZGVuPVwidHJ1ZVwiPlxuICAgICAgICA8Y2lyY2xlIGN4PVwiMjRcIiBjeT1cIjI0XCIgcj1cIjE0XCIgZmlsbD1cImN1cnJlbnRDb2xvclwiIGZpbGwtb3BhY2l0eT1cIjAuMTZcIiBzdHJva2U9XCJjdXJyZW50Q29sb3JcIiBzdHJva2Utd2lkdGg9XCIyLjJcIiBzdHJva2UtZGFzaGFycmF5PVwiNSAzXCIvPlxuICAgICAgICA8cG9seWdvbiBwb2ludHM9XCIyNCw4IDI4LDIwIDQwLDI0IDI4LDI4IDI0LDQwIDIwLDI4IDgsMjQgMjAsMjBcIiBmaWxsPVwiY3VycmVudENvbG9yXCIvPlxuICAgICAgPC9zdmc+YDtcbiAgICBjYXNlICdzYWdlJzpcbiAgICAgIHJldHVybiBgPHN2ZyB2aWV3Qm94PVwiMCAwIDQ4IDQ4XCIgY2xhc3M9XCJjYXJkLXN2Zy1pY29uXCIgYXJpYS1oaWRkZW49XCJ0cnVlXCI+XG4gICAgICAgIDxwb2x5Z29uIHBvaW50cz1cIjI0LDYgNDAsMzQgOCwzNFwiIGZpbGw9XCJjdXJyZW50Q29sb3JcIiBmaWxsLW9wYWNpdHk9XCIwLjE2XCIgc3Ryb2tlPVwiY3VycmVudENvbG9yXCIgc3Ryb2tlLXdpZHRoPVwiMi4yXCIvPlxuICAgICAgICA8cG9seWdvbiBwb2ludHM9XCIyNCw0MiA0MCwxNCA4LDE0XCIgZmlsbD1cImN1cnJlbnRDb2xvclwiIGZpbGwtb3BhY2l0eT1cIjAuMTZcIiBzdHJva2U9XCJjdXJyZW50Q29sb3JcIiBzdHJva2Utd2lkdGg9XCIyLjJcIi8+XG4gICAgICAgIDxjaXJjbGUgY3g9XCIyNFwiIGN5PVwiMjRcIiByPVwiNVwiIGZpbGw9XCJjdXJyZW50Q29sb3JcIi8+XG4gICAgICA8L3N2Zz5gO1xuICAgIGNhc2UgJ2dyaWZmaW4nOlxuICAgICAgcmV0dXJuIGA8c3ZnIHZpZXdCb3g9XCIwIDAgNDggNDhcIiBjbGFzcz1cImNhcmQtc3ZnLWljb25cIiBhcmlhLWhpZGRlbj1cInRydWVcIj5cbiAgICAgICAgPHBhdGggZD1cIk04IDI4IEMxMiAxNiAyMCAxMiAyNCAyMCBDMjggMTIgMzYgMTYgNDAgMjggQzMzIDI1IDI4IDI4IDI0IDM0IEMyMCAyOCAxNSAyNSA4IDI4IFpcIiBmaWxsPVwiY3VycmVudENvbG9yXCIgZmlsbC1vcGFjaXR5PVwiMC4yOFwiIHN0cm9rZT1cImN1cnJlbnRDb2xvclwiIHN0cm9rZS13aWR0aD1cIjIuNlwiIHN0cm9rZS1saW5lam9pbj1cInJvdW5kXCIvPlxuICAgICAgICA8Y2lyY2xlIGN4PVwiMjRcIiBjeT1cIjE1XCIgcj1cIjMuNVwiIGZpbGw9XCJjdXJyZW50Q29sb3JcIi8+XG4gICAgICA8L3N2Zz5gO1xuICAgIGNhc2UgJ3d5dmVybic6XG4gICAgICByZXR1cm4gYDxzdmcgdmlld0JveD1cIjAgMCA0OCA0OFwiIGNsYXNzPVwiY2FyZC1zdmctaWNvblwiIGFyaWEtaGlkZGVuPVwidHJ1ZVwiPlxuICAgICAgICA8cGF0aCBkPVwiTTYgMjIgTDE4IDEyIEwyNCAyMiBMMzAgMTIgTDQyIDIyIEwzMiAzMiBMMjQgMjYgTDE2IDMyIFpcIiBmaWxsPVwiY3VycmVudENvbG9yXCIgZmlsbC1vcGFjaXR5PVwiMC4yNVwiIHN0cm9rZT1cImN1cnJlbnRDb2xvclwiIHN0cm9rZS13aWR0aD1cIjIuNFwiIHN0cm9rZS1saW5lam9pbj1cInJvdW5kXCIvPlxuICAgICAgICA8cGF0aCBkPVwiTTI2IDI0IEwyMCAzMyBIMjYgTDIyIDQyXCIgZmlsbD1cIm5vbmVcIiBzdHJva2U9XCJjdXJyZW50Q29sb3JcIiBzdHJva2Utd2lkdGg9XCIyLjhcIiBzdHJva2UtbGluZWNhcD1cInJvdW5kXCIgc3Ryb2tlLWxpbmVqb2luPVwicm91bmRcIi8+XG4gICAgICA8L3N2Zz5gO1xuICAgIGNhc2UgJ3ZhbGt5cmllJzpcbiAgICAgIHJldHVybiBgPHN2ZyB2aWV3Qm94PVwiMCAwIDQ4IDQ4XCIgY2xhc3M9XCJjYXJkLXN2Zy1pY29uXCIgYXJpYS1oaWRkZW49XCJ0cnVlXCI+XG4gICAgICAgIDxwYXRoIGQ9XCJNMTAgMTggTDI0IDI2IEwzOCAxOCBMMzQgMzAgTDI0IDI0IEwxNCAzMCBaXCIgZmlsbD1cImN1cnJlbnRDb2xvclwiIGZpbGwtb3BhY2l0eT1cIjAuMjVcIiBzdHJva2U9XCJjdXJyZW50Q29sb3JcIiBzdHJva2Utd2lkdGg9XCIyLjNcIiBzdHJva2UtbGluZWpvaW49XCJyb3VuZFwiLz5cbiAgICAgICAgPHBhdGggZD1cIk0yNCA4IFYzOCBNMTggMTYgSDMwXCIgc3Ryb2tlPVwiY3VycmVudENvbG9yXCIgc3Ryb2tlLXdpZHRoPVwiMi44XCIgc3Ryb2tlLWxpbmVjYXA9XCJyb3VuZFwiLz5cbiAgICAgIDwvc3ZnPmA7XG4gICAgY2FzZSAnZ29sZW0nOlxuICAgICAgcmV0dXJuIGA8c3ZnIHZpZXdCb3g9XCIwIDAgNDggNDhcIiBjbGFzcz1cImNhcmQtc3ZnLWljb25cIiBhcmlhLWhpZGRlbj1cInRydWVcIj5cbiAgICAgICAgPHBvbHlnb24gcG9pbnRzPVwiMjQsNyAzOCwxNSAzOCwzMyAyNCw0MSAxMCwzMyAxMCwxNVwiIGZpbGw9XCJjdXJyZW50Q29sb3JcIiBmaWxsLW9wYWNpdHk9XCIwLjI0XCIgc3Ryb2tlPVwiY3VycmVudENvbG9yXCIgc3Ryb2tlLXdpZHRoPVwiMi44XCIgc3Ryb2tlLWxpbmVqb2luPVwicm91bmRcIi8+XG4gICAgICAgIDxyZWN0IHg9XCIxOFwiIHk9XCIxOFwiIHdpZHRoPVwiMTJcIiBoZWlnaHQ9XCIxMlwiIHJ4PVwiMlwiIGZpbGw9XCJjdXJyZW50Q29sb3JcIi8+XG4gICAgICA8L3N2Zz5gO1xuICAgIGNhc2UgJ2F4ZSc6XG4gICAgICByZXR1cm4gYDxzdmcgdmlld0JveD1cIjAgMCA0OCA0OFwiIGNsYXNzPVwiY2FyZC1zdmctaWNvblwiIGFyaWEtaGlkZGVuPVwidHJ1ZVwiPlxuICAgICAgICA8bGluZSB4MT1cIjI0XCIgeTE9XCI4XCIgeDI9XCIyNFwiIHkyPVwiNDJcIiBzdHJva2U9XCJjdXJyZW50Q29sb3JcIiBzdHJva2Utd2lkdGg9XCIzLjJcIiBzdHJva2UtbGluZWNhcD1cInJvdW5kXCIvPlxuICAgICAgICA8cGF0aCBkPVwiTTI0IDE0IEMzMiAxMCA0MCAxMiA0MCAyMCBDNDAgMjYgMzIgMjggMjQgMjQgQzE2IDI4IDggMjYgOCAyMCBDOCAxMiAxNiAxMCAyNCAxNCBaXCIgZmlsbD1cImN1cnJlbnRDb2xvclwiIGZpbGwtb3BhY2l0eT1cIjAuM1wiIHN0cm9rZT1cImN1cnJlbnRDb2xvclwiIHN0cm9rZS13aWR0aD1cIjIuNVwiIHN0cm9rZS1saW5lam9pbj1cInJvdW5kXCIvPlxuICAgICAgPC9zdmc+YDtcbiAgICBjYXNlICdwaG9lbml4JzpcbiAgICAgIHJldHVybiBgPHN2ZyB2aWV3Qm94PVwiMCAwIDQ4IDQ4XCIgY2xhc3M9XCJjYXJkLXN2Zy1pY29uXCIgYXJpYS1oaWRkZW49XCJ0cnVlXCI+XG4gICAgICAgIDxwYXRoIGQ9XCJNMjQgNyBDMjggMTQgMzggMTQgNDEgMjQgQzM0IDI0IDMxIDI5IDI0IDM4IEMxNyAyOSAxNCAyNCA3IDI0IEMxMCAxNCAyMCAxNCAyNCA3IFpcIiBmaWxsPVwiY3VycmVudENvbG9yXCIgZmlsbC1vcGFjaXR5PVwiMC4yOFwiIHN0cm9rZT1cImN1cnJlbnRDb2xvclwiIHN0cm9rZS13aWR0aD1cIjIuNFwiIHN0cm9rZS1saW5lam9pbj1cInJvdW5kXCIvPlxuICAgICAgICA8cGF0aCBkPVwiTTI0IDE0IEwyNyAyMyBMMjQgMzEgTDIxIDIzIFpcIiBmaWxsPVwiY3VycmVudENvbG9yXCIvPlxuICAgICAgPC9zdmc+YDtcbiAgICBjYXNlICdkcmFnb25fa25pZ2h0JzpcbiAgICAgIHJldHVybiBgPHN2ZyB2aWV3Qm94PVwiMCAwIDQ4IDQ4XCIgY2xhc3M9XCJjYXJkLXN2Zy1pY29uXCIgYXJpYS1oaWRkZW49XCJ0cnVlXCI+XG4gICAgICAgIDxwYXRoIGQ9XCJNNyAyNiBMMTggMTEgTDI0IDE5IEwzMCAxMSBMNDEgMjYgTDMxIDI4IEwyNCAyMyBMMTcgMjggWlwiIGZpbGw9XCJjdXJyZW50Q29sb3JcIiBmaWxsLW9wYWNpdHk9XCIwLjI2XCIgc3Ryb2tlPVwiY3VycmVudENvbG9yXCIgc3Ryb2tlLXdpZHRoPVwiMi40XCIgc3Ryb2tlLWxpbmVqb2luPVwicm91bmRcIi8+XG4gICAgICAgIDxwYXRoIGQ9XCJNMTIgNDAgTDM4IDEwXCIgc3Ryb2tlPVwiY3VycmVudENvbG9yXCIgc3Ryb2tlLXdpZHRoPVwiMy4yXCIgc3Ryb2tlLWxpbmVjYXA9XCJyb3VuZFwiLz5cbiAgICAgICAgPHBvbHlnb24gcG9pbnRzPVwiNDEsNyAzNywxOSAyOSwxMVwiIGZpbGw9XCJjdXJyZW50Q29sb3JcIi8+XG4gICAgICA8L3N2Zz5gO1xuICAgIGNhc2UgJ3NpZWdlX2dvbGVtJzpcbiAgICAgIHJldHVybiBgPHN2ZyB2aWV3Qm94PVwiMCAwIDQ4IDQ4XCIgY2xhc3M9XCJjYXJkLXN2Zy1pY29uXCIgYXJpYS1oaWRkZW49XCJ0cnVlXCI+XG4gICAgICAgIDxwb2x5Z29uIHBvaW50cz1cIjI0LDQgNDIsMTMgNDIsMzMgMjQsNDQgNiwzMyA2LDEzXCIgZmlsbD1cImN1cnJlbnRDb2xvclwiIGZpbGwtb3BhY2l0eT1cIjAuMjRcIiBzdHJva2U9XCJjdXJyZW50Q29sb3JcIiBzdHJva2Utd2lkdGg9XCIzXCIgc3Ryb2tlLWxpbmVqb2luPVwicm91bmRcIi8+XG4gICAgICAgIDxwYXRoIGQ9XCJNMTQgMTcgSDM0IFYzMSBIMTQgWlwiIGZpbGw9XCJjdXJyZW50Q29sb3JcIiBmaWxsLW9wYWNpdHk9XCIwLjM2XCIgc3Ryb2tlPVwiY3VycmVudENvbG9yXCIgc3Ryb2tlLXdpZHRoPVwiMi40XCIvPlxuICAgICAgICA8cGF0aCBkPVwiTTE4IDI0IEgzMCBNMjQgMTggVjMwXCIgc3Ryb2tlPVwiY3VycmVudENvbG9yXCIgc3Ryb2tlLXdpZHRoPVwiMi44XCIgc3Ryb2tlLWxpbmVjYXA9XCJyb3VuZFwiLz5cbiAgICAgIDwvc3ZnPmA7XG4gICAgY2FzZSAnYmxhZGVfc2FpbnQnOlxuICAgICAgcmV0dXJuIGA8c3ZnIHZpZXdCb3g9XCIwIDAgNDggNDhcIiBjbGFzcz1cImNhcmQtc3ZnLWljb25cIiBhcmlhLWhpZGRlbj1cInRydWVcIj5cbiAgICAgICAgPHBhdGggZD1cIk05IDM5IEwzNyA5XCIgc3Ryb2tlPVwiY3VycmVudENvbG9yXCIgc3Ryb2tlLXdpZHRoPVwiMy40XCIgc3Ryb2tlLWxpbmVjYXA9XCJyb3VuZFwiLz5cbiAgICAgICAgPHBhdGggZD1cIk0yMCA4IEMzMCAxMiAzNiAxOCA0MCAyOFwiIGZpbGw9XCJub25lXCIgc3Ryb2tlPVwiY3VycmVudENvbG9yXCIgc3Ryb2tlLXdpZHRoPVwiMi40XCIgc3Ryb2tlLWxpbmVjYXA9XCJyb3VuZFwiIHN0cm9rZS1kYXNoYXJyYXk9XCI0IDNcIi8+XG4gICAgICAgIDxwYXRoIGQ9XCJNMTMgMjggTDIwIDM1XCIgc3Ryb2tlPVwiY3VycmVudENvbG9yXCIgc3Ryb2tlLXdpZHRoPVwiM1wiIHN0cm9rZS1saW5lY2FwPVwicm91bmRcIi8+XG4gICAgICAgIDxwb2x5Z29uIHBvaW50cz1cIjQwLDYgMzcsMTYgMzAsOVwiIGZpbGw9XCJjdXJyZW50Q29sb3JcIi8+XG4gICAgICA8L3N2Zz5gO1xuICAgIGNhc2UgJ3NreV9sb3JkJzpcbiAgICAgIHJldHVybiBgPHN2ZyB2aWV3Qm94PVwiMCAwIDQ4IDQ4XCIgY2xhc3M9XCJjYXJkLXN2Zy1pY29uXCIgYXJpYS1oaWRkZW49XCJ0cnVlXCI+XG4gICAgICAgIDxwYXRoIGQ9XCJNNSAyNSBDMTEgMTIgMTkgMTAgMjQgMTggQzI5IDEwIDM3IDEyIDQzIDI1IEMzNSAyMyAzMCAyOCAyNCAzOCBDMTggMjggMTMgMjMgNSAyNSBaXCIgZmlsbD1cImN1cnJlbnRDb2xvclwiIGZpbGwtb3BhY2l0eT1cIjAuM1wiIHN0cm9rZT1cImN1cnJlbnRDb2xvclwiIHN0cm9rZS13aWR0aD1cIjIuNVwiIHN0cm9rZS1saW5lam9pbj1cInJvdW5kXCIvPlxuICAgICAgICA8cG9seWdvbiBwb2ludHM9XCIyNCw2IDI4LDE0IDI0LDE4IDIwLDE0XCIgZmlsbD1cImN1cnJlbnRDb2xvclwiLz5cbiAgICAgICAgPHBhdGggZD1cIk0xNiAxNCBMMjQgOSBMMzIgMTRcIiBmaWxsPVwibm9uZVwiIHN0cm9rZT1cImN1cnJlbnRDb2xvclwiIHN0cm9rZS13aWR0aD1cIjIuNFwiIHN0cm9rZS1saW5lY2FwPVwicm91bmRcIi8+XG4gICAgICA8L3N2Zz5gO1xuICAgIGNhc2UgJ2FyY2htYWdlJzpcbiAgICAgIHJldHVybiBgPHN2ZyB2aWV3Qm94PVwiMCAwIDQ4IDQ4XCIgY2xhc3M9XCJjYXJkLXN2Zy1pY29uXCIgYXJpYS1oaWRkZW49XCJ0cnVlXCI+XG4gICAgICAgIDxjaXJjbGUgY3g9XCIyNFwiIGN5PVwiMjRcIiByPVwiMTdcIiBmaWxsPVwiY3VycmVudENvbG9yXCIgZmlsbC1vcGFjaXR5PVwiMC4xNFwiIHN0cm9rZT1cImN1cnJlbnRDb2xvclwiIHN0cm9rZS13aWR0aD1cIjIuMlwiIHN0cm9rZS1kYXNoYXJyYXk9XCI1IDNcIi8+XG4gICAgICAgIDxwb2x5Z29uIHBvaW50cz1cIjI0LDUgMjksMTggNDMsMjQgMjksMzAgMjQsNDMgMTksMzAgNSwyNCAxOSwxOFwiIGZpbGw9XCJjdXJyZW50Q29sb3JcIiBmaWxsLW9wYWNpdHk9XCIwLjM4XCIgc3Ryb2tlPVwiY3VycmVudENvbG9yXCIgc3Ryb2tlLXdpZHRoPVwiMi4yXCIgc3Ryb2tlLWxpbmVqb2luPVwicm91bmRcIi8+XG4gICAgICAgIDxjaXJjbGUgY3g9XCIyNFwiIGN5PVwiMjRcIiByPVwiNC41XCIgZmlsbD1cImN1cnJlbnRDb2xvclwiLz5cbiAgICAgIDwvc3ZnPmA7XG4gICAgY2FzZSAnYW5jaWVudF9kcmFnb24nOlxuICAgICAgcmV0dXJuIGA8c3ZnIHZpZXdCb3g9XCIwIDAgNDggNDhcIiBjbGFzcz1cImNhcmQtc3ZnLWljb25cIiBhcmlhLWhpZGRlbj1cInRydWVcIj5cbiAgICAgICAgPHBhdGggZD1cIk00IDIxIEwxNiA4IEwyNCAxOCBMMzIgOCBMNDQgMjEgTDM1IDMzIEwyNCAyNyBMMTMgMzMgWlwiIGZpbGw9XCJjdXJyZW50Q29sb3JcIiBmaWxsLW9wYWNpdHk9XCIwLjMyXCIgc3Ryb2tlPVwiY3VycmVudENvbG9yXCIgc3Ryb2tlLXdpZHRoPVwiMi41XCIgc3Ryb2tlLWxpbmVqb2luPVwicm91bmRcIi8+XG4gICAgICAgIDxwYXRoIGQ9XCJNMTggMTQgTDI0IDI0IEwzMCAxNCBNMjQgMjQgTDIwIDM1IEgyOCBMMjQgNDNcIiBmaWxsPVwibm9uZVwiIHN0cm9rZT1cImN1cnJlbnRDb2xvclwiIHN0cm9rZS13aWR0aD1cIjIuNlwiIHN0cm9rZS1saW5lY2FwPVwicm91bmRcIiBzdHJva2UtbGluZWpvaW49XCJyb3VuZFwiLz5cbiAgICAgICAgPGNpcmNsZSBjeD1cIjI0XCIgY3k9XCIxOFwiIHI9XCIzXCIgZmlsbD1cImN1cnJlbnRDb2xvclwiLz5cbiAgICAgIDwvc3ZnPmA7XG4gICAgY2FzZSAnbXl0aGljX3RpdGFuJzpcbiAgICAgIHJldHVybiBgPHN2ZyB2aWV3Qm94PVwiMCAwIDQ4IDQ4XCIgY2xhc3M9XCJjYXJkLXN2Zy1pY29uXCIgYXJpYS1oaWRkZW49XCJ0cnVlXCI+XG4gICAgICAgIDxwb2x5Z29uIHBvaW50cz1cIjI0LDQgMzksMTIgNDMsMjggMzMsNDIgMTUsNDIgNSwyOCA5LDEyXCIgZmlsbD1cImN1cnJlbnRDb2xvclwiIGZpbGwtb3BhY2l0eT1cIjAuMjZcIiBzdHJva2U9XCJjdXJyZW50Q29sb3JcIiBzdHJva2Utd2lkdGg9XCIyLjhcIiBzdHJva2UtbGluZWpvaW49XCJyb3VuZFwiLz5cbiAgICAgICAgPHBvbHlnb24gcG9pbnRzPVwiMjQsMTEgMzMsMjAgMjQsMzUgMTUsMjBcIiBmaWxsPVwiY3VycmVudENvbG9yXCIgZmlsbC1vcGFjaXR5PVwiMC40OFwiIHN0cm9rZT1cImN1cnJlbnRDb2xvclwiIHN0cm9rZS13aWR0aD1cIjIuMlwiLz5cbiAgICAgICAgPGNpcmNsZSBjeD1cIjI0XCIgY3k9XCIyMVwiIHI9XCIzLjVcIiBmaWxsPVwiY3VycmVudENvbG9yXCIvPlxuICAgICAgPC9zdmc+YDtcbiAgICBjYXNlICd2ZWhpY2xlX2hlYXZ5JzpcbiAgICAgIHJldHVybiBgPHN2ZyB2aWV3Qm94PVwiMCAwIDQ4IDQ4XCIgY2xhc3M9XCJjYXJkLXN2Zy1pY29uXCIgYXJpYS1oaWRkZW49XCJ0cnVlXCI+XG4gICAgICAgIDxwb2x5Z29uIHBvaW50cz1cIjI0LDUgNDEsMTMgNDEsMzEgMjQsNDMgNywzMSA3LDEzXCIgZmlsbD1cImN1cnJlbnRDb2xvclwiIGZpbGwtb3BhY2l0eT1cIjAuMjZcIiBzdHJva2U9XCJjdXJyZW50Q29sb3JcIiBzdHJva2Utd2lkdGg9XCIzXCIgc3Ryb2tlLWxpbmVqb2luPVwicm91bmRcIi8+XG4gICAgICAgIDxwb2x5Z29uIHBvaW50cz1cIjI0LDEyIDM0LDE3IDM0LDI4IDI0LDM1IDE0LDI4IDE0LDE3XCIgZmlsbD1cImN1cnJlbnRDb2xvclwiIGZpbGwtb3BhY2l0eT1cIjAuMzVcIiBzdHJva2U9XCJjdXJyZW50Q29sb3JcIiBzdHJva2Utd2lkdGg9XCIyXCIvPlxuICAgICAgICA8cGF0aCBkPVwiTTI0IDE2IFYzMCBNMTggMjIgSDMwXCIgc3Ryb2tlPVwiY3VycmVudENvbG9yXCIgc3Ryb2tlLXdpZHRoPVwiMi44XCIgc3Ryb2tlLWxpbmVjYXA9XCJyb3VuZFwiLz5cbiAgICAgIDwvc3ZnPmA7XG4gICAgY2FzZSAndmVoaWNsZV9zdXBwb3J0JzpcbiAgICAgIHJldHVybiBgPHN2ZyB2aWV3Qm94PVwiMCAwIDQ4IDQ4XCIgY2xhc3M9XCJjYXJkLXN2Zy1pY29uXCIgYXJpYS1oaWRkZW49XCJ0cnVlXCI+XG4gICAgICAgIDxjaXJjbGUgY3g9XCIyNFwiIGN5PVwiMjRcIiByPVwiMTdcIiBmaWxsPVwiY3VycmVudENvbG9yXCIgZmlsbC1vcGFjaXR5PVwiMC4yXCIgc3Ryb2tlPVwiY3VycmVudENvbG9yXCIgc3Ryb2tlLXdpZHRoPVwiMi42XCIvPlxuICAgICAgICA8cGF0aCBkPVwiTTIwIDEyIEgyOCBWMjAgSDM2IFYyOCBIMjggVjM2IEgyMCBWMjggSDEyIFYyMCBIMjAgWlwiIGZpbGw9XCJjdXJyZW50Q29sb3JcIiBmaWxsLW9wYWNpdHk9XCIwLjU1XCIgc3Ryb2tlPVwiY3VycmVudENvbG9yXCIgc3Ryb2tlLXdpZHRoPVwiMlwiIHN0cm9rZS1saW5lam9pbj1cInJvdW5kXCIvPlxuICAgICAgPC9zdmc+YDtcbiAgICBjYXNlICd2ZWhpY2xlX2FybWVkJzpcbiAgICAgIHJldHVybiBgPHN2ZyB2aWV3Qm94PVwiMCAwIDQ4IDQ4XCIgY2xhc3M9XCJjYXJkLXN2Zy1pY29uXCIgYXJpYS1oaWRkZW49XCJ0cnVlXCI+XG4gICAgICAgIDxwb2x5Z29uIHBvaW50cz1cIjI0LDYgNDAsMTYgMzYsMzYgMTIsMzYgOCwxNlwiIGZpbGw9XCJjdXJyZW50Q29sb3JcIiBmaWxsLW9wYWNpdHk9XCIwLjI0XCIgc3Ryb2tlPVwiY3VycmVudENvbG9yXCIgc3Ryb2tlLXdpZHRoPVwiMi42XCIgc3Ryb2tlLWxpbmVqb2luPVwicm91bmRcIi8+XG4gICAgICAgIDxwYXRoIGQ9XCJNMTMgMTMgTDM1IDM1IE0zNSAxMyBMMTMgMzVcIiBzdHJva2U9XCJjdXJyZW50Q29sb3JcIiBzdHJva2Utd2lkdGg9XCIzXCIgc3Ryb2tlLWxpbmVjYXA9XCJyb3VuZFwiLz5cbiAgICAgICAgPGNpcmNsZSBjeD1cIjI0XCIgY3k9XCIyNFwiIHI9XCI1XCIgZmlsbD1cImN1cnJlbnRDb2xvclwiLz5cbiAgICAgIDwvc3ZnPmA7XG4gICAgY2FzZSAndmVoaWNsZV9jb21tYW5kJzpcbiAgICAgIHJldHVybiBgPHN2ZyB2aWV3Qm94PVwiMCAwIDQ4IDQ4XCIgY2xhc3M9XCJjYXJkLXN2Zy1pY29uXCIgYXJpYS1oaWRkZW49XCJ0cnVlXCI+XG4gICAgICAgIDxwb2x5Z29uIHBvaW50cz1cIjI0LDUgMzAsMTcgNDMsMTkgMzMsMjggMzYsNDEgMjQsMzQgMTIsNDEgMTUsMjggNSwxOSAxOCwxN1wiIGZpbGw9XCJjdXJyZW50Q29sb3JcIiBmaWxsLW9wYWNpdHk9XCIwLjI2XCIgc3Ryb2tlPVwiY3VycmVudENvbG9yXCIgc3Ryb2tlLXdpZHRoPVwiMi40XCIgc3Ryb2tlLWxpbmVqb2luPVwicm91bmRcIi8+XG4gICAgICAgIDxjaXJjbGUgY3g9XCIyNFwiIGN5PVwiMjRcIiByPVwiNS41XCIgZmlsbD1cImN1cnJlbnRDb2xvclwiLz5cbiAgICAgIDwvc3ZnPmA7XG4gICAgY2FzZSAndmVoaWNsZV9jYXJyaWVyJzpcbiAgICAgIHJldHVybiBgPHN2ZyB2aWV3Qm94PVwiMCAwIDQ4IDQ4XCIgY2xhc3M9XCJjYXJkLXN2Zy1pY29uXCIgYXJpYS1oaWRkZW49XCJ0cnVlXCI+XG4gICAgICAgIDxwYXRoIGQ9XCJNNiAyNiBMMTggMTQgTDI0IDIwIEwzMCAxNCBMNDIgMjYgTDM0IDM0IEwyNCAyOCBMMTQgMzQgWlwiIGZpbGw9XCJjdXJyZW50Q29sb3JcIiBmaWxsLW9wYWNpdHk9XCIwLjI4XCIgc3Ryb2tlPVwiY3VycmVudENvbG9yXCIgc3Ryb2tlLXdpZHRoPVwiMi42XCIgc3Ryb2tlLWxpbmVqb2luPVwicm91bmRcIi8+XG4gICAgICAgIDxwYXRoIGQ9XCJNMjQgOCBWMzggTTE3IDE0IEwyNCA4IEwzMSAxNFwiIGZpbGw9XCJub25lXCIgc3Ryb2tlPVwiY3VycmVudENvbG9yXCIgc3Ryb2tlLXdpZHRoPVwiMi42XCIgc3Ryb2tlLWxpbmVjYXA9XCJyb3VuZFwiIHN0cm9rZS1saW5lam9pbj1cInJvdW5kXCIvPlxuICAgICAgPC9zdmc+YDtcbiAgICBjYXNlICd2ZWhpY2xlJzpcbiAgICBkZWZhdWx0OlxuICAgICAgcmV0dXJuIGA8c3ZnIHZpZXdCb3g9XCIwIDAgNDggNDhcIiBjbGFzcz1cImNhcmQtc3ZnLWljb25cIiBhcmlhLWhpZGRlbj1cInRydWVcIj5cbiAgICAgICAgPHBvbHlnb24gcG9pbnRzPVwiMjQsNSA0MSwxNCA0MSwzNCAyNCw0MyA3LDM0IDcsMTRcIiBmaWxsPVwiY3VycmVudENvbG9yXCIgZmlsbC1vcGFjaXR5PVwiMC4yMlwiIHN0cm9rZT1cImN1cnJlbnRDb2xvclwiIHN0cm9rZS13aWR0aD1cIjIuOFwiIHN0cm9rZS1saW5lam9pbj1cInJvdW5kXCIvPlxuICAgICAgICA8Y2lyY2xlIGN4PVwiMjRcIiBjeT1cIjI0XCIgcj1cIjlcIiBmaWxsPVwiY3VycmVudENvbG9yXCIgZmlsbC1vcGFjaXR5PVwiMC4zNVwiIHN0cm9rZT1cImN1cnJlbnRDb2xvclwiIHN0cm9rZS13aWR0aD1cIjIuNVwiLz5cbiAgICAgICAgPGNpcmNsZSBjeD1cIjI0XCIgY3k9XCIyNFwiIHI9XCI0XCIgZmlsbD1cImN1cnJlbnRDb2xvclwiLz5cbiAgICAgIDwvc3ZnPmA7XG4gIH1cbn1cblxuLyoqXG4gKiBGdWxsIDUwLXVuaXQgb3JpZ2luYWwgZmFudGFzeSBjYXJkIHJvc3RlciBhY3Jvc3MgQ29zdHMgMSB0byA4OlxuICogQ29zdCAxICg2KSwgQ29zdCAyICg4KSwgQ29zdCAzICg5KSwgQ29zdCA0ICg4KSwgQ29zdCA1ICg3KSwgQ29zdCA2ICg1KSwgQ29zdCA3ICg0KSwgQ29zdCA4ICgzKSA9IDUwIHRvdGFsXG4gKi9cbmV4cG9ydCBjb25zdCBDQVJEX1BPT0w6IENhcmREZWZbXSA9IFtcbiAgLy8gPT09PT09PT09PT09PT09PT09PT0gQ09TVCAxICg2XHU3QTJFKSA9PT09PT09PT09PT09PT09PT09PVxuICB7XG4gICAgaWQ6ICd2YW5ndWFyZF9zcXVpcmUnLFxuICAgIG5hbWU6ICdcdTlCNTRcdTVDMEVcdTVGOTNcdTlBMEVcdTU4RUInLFxuICAgIHNob3J0TmFtZTogJ1x1OUI1NFx1NUMwRVx1NUY5M1x1NThFQicsXG4gICAgY29zdDogMSxcbiAgICBhdDogMyxcbiAgICBocDogNCxcbiAgICBhdHRhY2tUeXBlOiAnbWVsZWUnLFxuICAgIGF0dGFja1JhbmdlOiAnZnJvbnQnLFxuICAgIGF0dHJpYnV0ZTogJ2dyb3VuZCcsXG4gICAgaWNvbjogJ2tuaWdodCcsXG4gICAgZGVzYzogJ1x1OEVGRFx1OTFDRlx1MzBCM1x1MzBCOVx1MzBDOFx1MzA2N1x1NUM1NVx1OTU4Qlx1MzA2N1x1MzA0RFx1MzA4Qlx1NTI0RFx1ODg1Qlx1NTE3NVx1MzAwMlx1NUU4Rlx1NzZFNFx1MzA2RVx1OTc2Mlx1NTdDQlx1MzA4MVx1MzA2OFx1NkI2M1x1OTc2Mlx1NjVBQ1x1NjQ4M1x1MzA2Qlx1NkQzQlx1OEU4RFx1MzAwMicsXG4gIH0sXG4gIHtcbiAgICBpZDogJ3NoYWRvd19zY291dCcsXG4gICAgbmFtZTogJ1x1NUY3MVx1NkI2OVx1MzA0RFx1MzA2RVx1NjVBNVx1NTAxOScsXG4gICAgc2hvcnROYW1lOiAnXHU1RjcxXHU2NUE1XHU1MDE5JyxcbiAgICBjb3N0OiAxLFxuICAgIGF0OiA0LFxuICAgIGhwOiAyLFxuICAgIGF0dGFja1R5cGU6ICdtZWxlZScsXG4gICAgYXR0YWNrUmFuZ2U6ICdmcm9udCcsXG4gICAgYXR0cmlidXRlOiAnZ3JvdW5kJyxcbiAgICBpY29uOiAnYXNzYXNzaW4nLFxuICAgIGZpcnN0U3RyaWtlOiB0cnVlLFxuICAgIGRlc2M6ICdcdTMwMTBcdTUxNDhcdTUyMzZcdTMwMTFcdTkwMUFcdTVFMzhcdTMwRTZcdTMwQ0JcdTMwQzNcdTMwQzhcdTMwODhcdTMwOEFcdTUxNDhcdTMwNkJcdTY1M0JcdTY0ODNcdTMwMDJcdTRGNEVcdTgwMTBcdTRFNDVcdTMwNkFcdTMwNENcdTMwODlcdTlBRDhcdTcwNkJcdTUyOUJcdTMwNkUxXHUzMEIzXHUzMEI5XHUzMEM4XHU5MDFGXHU2NTNCXHU2N0EwXHUzMDAyJyxcbiAgfSxcbiAge1xuICAgIGlkOiAnd2luZF9mYWlyeScsXG4gICAgbmFtZTogJ1x1NzVCRVx1OThBOFx1MzA2RVx1NTk5Nlx1N0NCRVx1NjVBNVx1NTAxOScsXG4gICAgc2hvcnROYW1lOiAnXHU1OTk2XHU3Q0JFXHU2NUE1XHU1MDE5JyxcbiAgICBjb3N0OiAxLFxuICAgIGF0OiAyLFxuICAgIGhwOiAzLFxuICAgIGF0dGFja1R5cGU6ICdyYW5nZWQnLFxuICAgIGF0dGFja1JhbmdlOiAnZnJvbnQnLFxuICAgIGF0dHJpYnV0ZTogJ2FpcicsXG4gICAgaWNvbjogJ2ZhaXJ5JyxcbiAgICBmaXJzdFN0cmlrZTogdHJ1ZSxcbiAgICBkZXNjOiAnXHUzMDEwXHU1MTQ4XHU1MjM2XHUzMDExXHU5MDFBXHU1RTM4XHUzMEU2XHUzMENCXHUzMEMzXHUzMEM4XHUzMDg4XHUzMDhBXHU1MTQ4XHUzMDZCXHU2NTNCXHU2NDgzXHUzMDAyMVx1MzBCM1x1MzBCOVx1MzBDOFx1MzA2RVx1OEVGRFx1OTFDRlx1OThEQlx1ODg0Q1x1NTA3NVx1NUJERlx1MzAwMVx1NUJGRVx1N0E3QSsyXHUzMDAyJyxcbiAgfSxcbiAge1xuICAgIGlkOiAncnVuZV9hY29seXRlJyxcbiAgICBuYW1lOiAnXHUzMEVCXHUzMEZDXHUzMEYzXHU4OThCXHU3RkQyXHUzMDQ0XHU1MEU3JyxcbiAgICBzaG9ydE5hbWU6ICdcdTg5OEJcdTdGRDJcdTMwNDRcdTUwRTcnLFxuICAgIGNvc3Q6IDEsXG4gICAgYXQ6IDIsXG4gICAgaHA6IDQsXG4gICAgYXR0YWNrVHlwZTogJ3JhbmdlZCcsXG4gICAgYXR0YWNrUmFuZ2U6ICdmcm9udCcsXG4gICAgYXR0cmlidXRlOiAnZ3JvdW5kJyxcbiAgICBpY29uOiAnc2FnZScsXG4gICAgYWRqYWNlbnRCdWZmOiB7IGF0OiAxIH0sXG4gICAgZGVzYzogJ1x1MzAxMFx1OTZBM1x1NjNBNVx1MzBEMFx1MzBENVx1MzAxMVx1NEUwQVx1NEUwQlx1NURFNlx1NTNGM1x1MzA2Qlx1OTZBM1x1NjNBNVx1MzA1OVx1MzA4Qlx1NTQ3M1x1NjVCOVx1MzBFNlx1MzBDQlx1MzBDM1x1MzBDOFx1MzA2RUFUXHUzMDkyKzFcdTVGMzdcdTUzMTZcdTMwNTlcdTMwOEJcdThFRkRcdTkxQ0ZcdTY1MkZcdTYzRjRcdTg4NTNcdTVFMkJcdTMwMDInLFxuICB9LFxuICB7XG4gICAgaWQ6ICdtb3NzX3NlbnRpbmVsJyxcbiAgICBuYW1lOiAnXHU4MkQ0XHUzMDgwXHUzMDU5XHU1QzBGXHU3NkZFXHU1MTc1JyxcbiAgICBzaG9ydE5hbWU6ICdcdTVDMEZcdTc2RkVcdTUxNzUnLFxuICAgIGNvc3Q6IDEsXG4gICAgYXQ6IDEsXG4gICAgaHA6IDYsXG4gICAgYXR0YWNrVHlwZTogJ21lbGVlJyxcbiAgICBhdHRhY2tSYW5nZTogJ2Zyb250JyxcbiAgICBhdHRyaWJ1dGU6ICdncm91bmQnLFxuICAgIGljb246ICdzaGllbGQnLFxuICAgIGFybW9yOiAxLFxuICAgIGRlc2M6ICdcdTMwMTBcdTkxQ0RcdTg4QzUtMVx1MzAxMTFcdTMwQjNcdTMwQjlcdTMwQzhcdTMwNjdcdTdGNkVcdTMwNTFcdTMwOEJcdTU4MDVcdTcyNjJcdTMwNkFcdTc2RkVcdTVGNzlcdTMwMDJcdTg4QUJcdTMwQzBcdTMwRTFcdTMwRkNcdTMwQjhcdTMwOTIxXHU4RUZEXHU2RTFCXHUzMDU3XHUzMDY2XHU1RThGXHU3NkU0XHUzMDkyXHU1Qjg4XHUzMDhCXHUzMDAyJyxcbiAgfSxcbiAge1xuICAgIGlkOiAnZW1iZXJfaW1wJyxcbiAgICBuYW1lOiAnXHU3MUJFXHU3MDZCXHUzMDZFXHU1QzBGXHU2MEFBXHU5QjU0JyxcbiAgICBzaG9ydE5hbWU6ICdcdTVDMEZcdTYwQUFcdTlCNTQnLFxuICAgIGNvc3Q6IDEsXG4gICAgYXQ6IDMsXG4gICAgaHA6IDIsXG4gICAgYXR0YWNrVHlwZTogJ3JhbmdlZCcsXG4gICAgYXR0YWNrUmFuZ2U6ICdmcm9udCcsXG4gICAgYXR0cmlidXRlOiAnYWlyJyxcbiAgICBpY29uOiAncGhvZW5peCcsXG4gICAgb25LaWxsRWZmZWN0OiB7IHR5cGU6ICdkYW1hZ2VfdmVoaWNsZScsIGFtb3VudDogMSB9LFxuICAgIGRlc2M6ICdcdTMwMTBcdTY0ODNcdTc4MzRcdTY2NDJcdTMwMTFcdTY1NzVcdTMwOTJcdTY0ODNcdTc4MzRcdTMwNTlcdTMwOEJcdTMwNjhcdTY1NzVcdTMwRDNcdTMwRkNcdTMwQUZcdTMwRUJcdTMwNzhcdThGRkRcdTUyQTBcdTMwNjcxXHUzMEMwXHUzMEUxXHUzMEZDXHUzMEI4XHUzMDkyXHU0RTBFXHUzMDQ4XHUzMDhCXHU3MDhFXHUzMDZFXHU5OERCXHU4ODRDXHU1QzBGXHU5QjNDXHUzMDAyJyxcbiAgfSxcblxuICAvLyA9PT09PT09PT09PT09PT09PT09PSBDT1NUIDIgKDhcdTdBMkUpID09PT09PT09PT09PT09PT09PT09XG4gIHtcbiAgICBpZDogJ3NreV9zY291dCcsXG4gICAgbmFtZTogJ1x1ODRCQ1x1N0ZGQ1x1MzA2RVx1NTA3NVx1NUJERlx1OUEwRVx1NThFQicsXG4gICAgc2hvcnROYW1lOiAnXHU1MDc1XHU1QkRGXHU5QTBFXHU1OEVCJyxcbiAgICBjb3N0OiAyLFxuICAgIGF0OiAzLFxuICAgIGhwOiA0LFxuICAgIGF0dGFja1R5cGU6ICdyYW5nZWQnLFxuICAgIGF0dGFja1JhbmdlOiAnZnJvbnQnLFxuICAgIGF0dHJpYnV0ZTogJ2FpcicsXG4gICAgaWNvbjogJ3ZhbGt5cmllJyxcbiAgICBmaXJzdFN0cmlrZTogdHJ1ZSxcbiAgICBkZXNjOiAnXHUzMDEwXHU1MTQ4XHU1MjM2XHUzMDExXHU1NzMwXHU0RTBBXHU4RkQxXHU2M0E1XHUzMDkyXHU1NkRFXHU5MDdGXHUzMDU5XHUzMDhCXHU5OERCXHU4ODRDXHU1QzA0XHU2MjRCXHUzMDAyXHU1QkZFXHU3QTdBKzJcdTMwNjdcdTdBN0FcdTYyMjZcdTMwNkVcdTRFM0JcdTVDMEVcdTZBMjlcdTMwOTJcdTYzRTFcdTMwOEJcdTMwMDInLFxuICB9LFxuICB7XG4gICAgaWQ6ICdlbHZlbl9hcmNoZXInLFxuICAgIG5hbWU6ICdcdTdDQkVcdTk3MEFcdTMwNkVcdTVGMTNcdTRGN0ZcdTMwNDQnLFxuICAgIHNob3J0TmFtZTogJ1x1NUYxM1x1NEY3Rlx1MzA0NCcsXG4gICAgY29zdDogMixcbiAgICBhdDogMyxcbiAgICBocDogNCxcbiAgICBhdHRhY2tUeXBlOiAncmFuZ2VkJyxcbiAgICBhdHRhY2tSYW5nZTogJ2xpbmUnLFxuICAgIGF0dHJpYnV0ZTogJ2dyb3VuZCcsXG4gICAgaWNvbjogJ2FyY2hlcicsXG4gICAgZGVzYzogJ1x1MzAxMFx1NzZGNFx1N0REQVx1MzAxMVx1NTI0RFx1NjVCOVx1NzZGNFx1N0REQTNcdTMwREVcdTMwQjlcdTMwOTJcdTRFMDBcdTY1ODlcdTVDMDRcdTY0ODNcdTMwNTlcdTMwOEJcdTlCNTRcdTUyOUJcdTc3RTJcdTMwMDJcdTRFMkRcdTU5MkVcdTUyMTdcdTMwNkFcdTMwODlcdTMwRDNcdTMwRkNcdTMwQUZcdTMwRUJcdTMwNkJcdTMwODJcdTU0N0RcdTRFMkRcdTMwMDJcdTVCRkVcdTdBN0ErMlx1MzAwMicsXG4gIH0sXG4gIHtcbiAgICBpZDogJ2lyb25fYmFzdGlvbicsXG4gICAgbmFtZTogJ1x1OTI0NFx1NThDMVx1MzA2RVx1NzZGRVx1NTE3NScsXG4gICAgc2hvcnROYW1lOiAnXHU5MjQ0XHU1OEMxXHU3NkZFXHU1MTc1JyxcbiAgICBjb3N0OiAyLFxuICAgIGF0OiAyLFxuICAgIGhwOiA4LFxuICAgIGF0dGFja1R5cGU6ICdtZWxlZScsXG4gICAgYXR0YWNrUmFuZ2U6ICdmcm9udCcsXG4gICAgYXR0cmlidXRlOiAnZ3JvdW5kJyxcbiAgICBpY29uOiAnc2hpZWxkJyxcbiAgICBhcm1vcjogMSxcbiAgICBkZXNjOiAnXHUzMDEwXHU5MUNEXHU4OEM1LTFcdTMwMTFcdTg4QUJcdTMwQzBcdTMwRTFcdTMwRkNcdTMwQjhcdTMwOTIxXHU4RUZEXHU2RTFCXHUzMDU5XHUzMDhCXHU5MUNEXHU4OEM1XHU3NkZFXHU1MTc1XHUzMDAyXHU0RjRFXHUzMEIzXHUzMEI5XHUzMEM4XHUzMDY3XHU0RUE0XHU2MjI2XHU5NzYyXHUzMDkyXHU1ODA1XHU1Qjg4XHUzMDU5XHUzMDhCXHUzMDAyJyxcbiAgfSxcbiAge1xuICAgIGlkOiAncGFsYWRpbl9rbmlnaHQnLFxuICAgIG5hbWU6ICdcdTgwNTZcdTlBMEVcdTU4RUJcdTMwRDFcdTMwRTlcdTMwQzdcdTMwQTNcdTMwRjMnLFxuICAgIHNob3J0TmFtZTogJ1x1ODA1Nlx1OUEwRVx1NThFQicsXG4gICAgY29zdDogMixcbiAgICBhdDogNCxcbiAgICBocDogNyxcbiAgICBhdHRhY2tUeXBlOiAnbWVsZWUnLFxuICAgIGF0dGFja1JhbmdlOiAnZnJvbnQnLFxuICAgIGF0dHJpYnV0ZTogJ2dyb3VuZCcsXG4gICAgaWNvbjogJ2tuaWdodCcsXG4gICAgZGVzYzogJ1x1OUFEOFx1ODAxMFx1NEU0NVx1MzA2RVx1NTI0RFx1ODg1Qlx1MzA2RVx1ODk4MVx1MzAwMlx1NEVBNFx1NjIyNlx1OTc2Mlx1MzA2RVx1NzZGRVx1MzA2OFx1MzA2QVx1MzA4QVx1NjU3NVx1MzBEM1x1MzBGQ1x1MzBBRlx1MzBFQlx1MzA3OFx1MzA2RVx1N0E4MVx1NzgzNFx1MzA5Mlx1OTYzMlx1MzA1MFx1MzAwMicsXG4gIH0sXG4gIHtcbiAgICBpZDogJ3BpZXJjZV9mZW5jZXInLFxuICAgIG5hbWU6ICdcdTkyODBcdTk1ODNcdTMwNkVcdTdEMzBcdTUyNjNcdTU4RUInLFxuICAgIHNob3J0TmFtZTogJ1x1N0QzMFx1NTI2M1x1NThFQicsXG4gICAgY29zdDogMixcbiAgICBhdDogNCxcbiAgICBocDogNCxcbiAgICBhdHRhY2tUeXBlOiAnbWVsZWUnLFxuICAgIGF0dGFja1JhbmdlOiAnZnJvbnQnLFxuICAgIGF0dHJpYnV0ZTogJ2dyb3VuZCcsXG4gICAgaWNvbjogJ2Fzc2Fzc2luJyxcbiAgICBmaXJzdFN0cmlrZTogdHJ1ZSxcbiAgICBwaWVyY2U6IHRydWUsXG4gICAgZGVzYzogJ1x1MzAxMFx1NTE0OFx1NTIzNlx1MzAxMVx1MzAxMFx1OENBQlx1OTAxQVx1MzAxMVx1OTFDRFx1ODhDNVx1MzA5Mlx1NzEyMVx1ODk5Nlx1MzA1N1x1MzAwMVx1NjQ4M1x1NzgzNFx1NjY0Mlx1MzA2RVx1NEY1OVx1NTI3MFx1MzBDMFx1MzBFMVx1MzBGQ1x1MzBCOFx1MzA5Mlx1NjU3NVx1MzBEM1x1MzBGQ1x1MzBBRlx1MzBFQlx1MzA3OFx1OENBQlx1OTAxQVx1MzA1NVx1MzA1Qlx1MzA4Qlx1NTI2M1x1NThFQlx1MzAwMicsXG4gIH0sXG4gIHtcbiAgICBpZDogJ3dhcl9kcnVtbWVyJyxcbiAgICBuYW1lOiAnXHU2MjI2XHU5RjEzXHUzMDZFXHU5RjEzXHU4MjFFXHU1MTc1JyxcbiAgICBzaG9ydE5hbWU6ICdcdTlGMTNcdTgyMUVcdTUxNzUnLFxuICAgIGNvc3Q6IDIsXG4gICAgYXQ6IDIsXG4gICAgaHA6IDYsXG4gICAgYXR0YWNrVHlwZTogJ21lbGVlJyxcbiAgICBhdHRhY2tSYW5nZTogJ2Zyb250JyxcbiAgICBhdHRyaWJ1dGU6ICdncm91bmQnLFxuICAgIGljb246ICdjcnVzYWRlcicsXG4gICAgYWRqYWNlbnRCdWZmOiB7IGF0OiAxIH0sXG4gICAgZGVzYzogJ1x1MzAxMFx1OTZBM1x1NjNBNVx1MzBEMFx1MzBENVx1MzAxMVx1NEUwQVx1NEUwQlx1NURFNlx1NTNGM1x1MzA2RVx1NTQ3M1x1NjVCOVx1MzBFNlx1MzBDQlx1MzBDM1x1MzBDOFx1MzA2RUFUXHUzMDkyKzFcdTMwNTlcdTMwOEJcdTYyMjZcdTU4MzRcdTMwNkVcdTlGMTNcdTYyNEJcdTMwMDJcdTg5RDJcdTRFRTVcdTU5MTZcdTMwNkVcdThGQkFcdTMwREVcdTMwQjlcdTMwNENcdTVGMzdcdTUyOUJcdTMwMDInLFxuICB9LFxuICB7XG4gICAgaWQ6ICdib3VudHlfaHVudGVyJyxcbiAgICBuYW1lOiAnXHU4Q0RFXHU5MUQxXHU3QTNDXHUzMDRFXHUzMDZFXHU3MkU5XHU0RUJBJyxcbiAgICBzaG9ydE5hbWU6ICdcdThDREVcdTkxRDFcdTcyRTlcdTRFQkEnLFxuICAgIGNvc3Q6IDIsXG4gICAgYXQ6IDQsXG4gICAgaHA6IDQsXG4gICAgYXR0YWNrVHlwZTogJ3JhbmdlZCcsXG4gICAgYXR0YWNrUmFuZ2U6ICdmcm9udCcsXG4gICAgYXR0cmlidXRlOiAnZ3JvdW5kJyxcbiAgICBpY29uOiAnc25pcGVyJyxcbiAgICBvbktpbGxFZmZlY3Q6IHsgdHlwZTogJ2dhaW5fbWFuYScsIGFtb3VudDogMSB9LFxuICAgIGRlc2M6ICdcdTMwMTBcdTY0ODNcdTc4MzRcdTY2NDJcdTMwMTFcdTY1NzVcdTMwRTZcdTMwQ0JcdTMwQzNcdTMwQzhcdTMwOTJcdTY0ODNcdTc4MzRcdTMwNTlcdTMwOEJcdTMwNjhcdTZCMjFcdTMwQkZcdTMwRkNcdTMwRjNcdTk1OEJcdTU5Q0JcdTY2NDJcdTMwNkVcdTMwQjNcdTMwQjlcdTMwQzhcdTMwNEMrMVx1NTg5N1x1NTJBMFx1MzA1OVx1MzA4Qlx1NzJFOVx1NEVCQVx1MzAwMicsXG4gIH0sXG4gIHtcbiAgICBpZDogJ2Nsb3VkX2hlcmFsZCcsXG4gICAgbmFtZTogJ1x1OTZGMlx1NkQ3N1x1MzA2RVx1NEYxRFx1NEVFNFx1OUNFNScsXG4gICAgc2hvcnROYW1lOiAnXHU0RjFEXHU0RUU0XHU5Q0U1JyxcbiAgICBjb3N0OiAyLFxuICAgIGF0OiAzLFxuICAgIGhwOiA1LFxuICAgIGF0dGFja1R5cGU6ICdtZWxlZScsXG4gICAgYXR0YWNrUmFuZ2U6ICdmcm9udCcsXG4gICAgYXR0cmlidXRlOiAnYWlyJyxcbiAgICBpY29uOiAnZ3JpZmZpbicsXG4gICAgYWRqYWNlbnRCdWZmOiB7IGF0OiAxIH0sXG4gICAgZGVzYzogJ1x1MzAxMFx1N0E3QVx1NEUyRFx1MzAxMVx1MzAxMFx1OTZBM1x1NjNBNVx1MzBEMFx1MzBENVx1MzAxMVx1N0E3QVx1MzA0Qlx1MzA4OVx1NTQ3M1x1NjVCOVx1MzA5Mlx1OUYxM1x1ODIxRVx1MzA1N1x1MzAwMVx1NEUwQVx1NEUwQlx1NURFNlx1NTNGM1x1MzA2RVx1OTZBM1x1NjNBNVx1NTQ3M1x1NjVCOVx1MzA2RUFUXHUzMDkyKzFcdTVGMzdcdTUzMTZcdTMwMDInLFxuICB9LFxuXG4gIC8vID09PT09PT09PT09PT09PT09PT09IENPU1QgMyAoOVx1N0EyRSkgPT09PT09PT09PT09PT09PT09PT1cbiAge1xuICAgIGlkOiAncm95YWxfbGFuY2VyJyxcbiAgICBuYW1lOiAnXHU4NEJDXHU3QTc5XHUzMDZFXHU3QURDXHU2OUNEXHU1MTc1JyxcbiAgICBzaG9ydE5hbWU6ICdcdTdBRENcdTY5Q0RcdTUxNzUnLFxuICAgIGNvc3Q6IDMsXG4gICAgYXQ6IDUsXG4gICAgaHA6IDcsXG4gICAgYXR0YWNrVHlwZTogJ21lbGVlJyxcbiAgICBhdHRhY2tSYW5nZTogJ2xpbmUnLFxuICAgIGF0dHJpYnV0ZTogJ2dyb3VuZCcsXG4gICAgaWNvbjogJ2xhbmNlcicsXG4gICAgZGVzYzogJ1x1MzAxMFx1NzZGNFx1N0REQVx1MzAxMVx1NTI0RFx1NjVCOVx1NzZGNFx1N0REQTNcdTMwREVcdTMwQjlcdTMwNkVcdTU3MzBcdTRFMEFcdTY1NzVcdTMwOTJcdTRFMDBcdTY1ODlcdTMwNkJcdTdBN0ZcdTMwNjRcdTk1NzdcdTY5Q0RcdTdBODFcdTY0ODNcdTMwMDJcdTRFMkRcdTU5MkVcdTUyMTdcdTMwNkFcdTMwODlcdTMwRDNcdTMwRkNcdTMwQUZcdTMwRUJcdTMwNkJcdTMwODJcdTU0N0RcdTRFMkRcdTMwMDInLFxuICB9LFxuICB7XG4gICAgaWQ6ICdmbGFtZV9ib21iZXInLFxuICAgIG5hbWU6ICdcdTdEMDVcdTg0RUVcdTMwNkVcdTlCNTRcdTVDMEVcdTc4MzJcdTYyNEInLFxuICAgIHNob3J0TmFtZTogJ1x1OUI1NFx1NUMwRVx1NzgzMlx1NjI0QicsXG4gICAgY29zdDogMyxcbiAgICBhdDogNCxcbiAgICBocDogNCxcbiAgICBhdHRhY2tUeXBlOiAnYW9lJyxcbiAgICBhdHRhY2tSYW5nZTogJ2Fyb3VuZCcsXG4gICAgYXR0cmlidXRlOiAnZ3JvdW5kJyxcbiAgICBpY29uOiAnY2Fubm9uJyxcbiAgICBhbnRpR3JvdW5kQm9udXM6IDEsXG4gICAgZGVzYzogJ1x1MzAxMFx1N0JDNFx1NTZGMlx1MzAxMVx1MzAxMFx1NUJGRVx1NTczMCsxXHUzMDExXHU0RUE0XHU2MjI2XHU5NzYyXHU1MTY4XHU0RjUzXHUzMDc4XHU5QjU0XHU1QzBFXHU3ODMyXHU1RjNFXHUzMDkyXHU2NDgzXHUzMDYxXHU4RkJDXHUzMDgwXHUzMDAyXHU1NzMwXHU0RTBBXHU2NTc1XHUzMDZCXHU1RjM3XHUzMDQ0XHU3ODMyXHU2NDgzXHU2N0EwXHUzMDAyJyxcbiAgfSxcbiAge1xuICAgIGlkOiAnc2t5X2dyaWZmaW4nLFxuICAgIG5hbWU6ICdcdTU5MjlcdTdBN0FcdTMwNkVcdTMwQjBcdTMwRUFcdTMwRDVcdTMwQTlcdTMwRjMnLFxuICAgIHNob3J0TmFtZTogJ1x1MzBCMFx1MzBFQVx1MzBENVx1MzBBOVx1MzBGMycsXG4gICAgY29zdDogMyxcbiAgICBhdDogNSxcbiAgICBocDogNSxcbiAgICBhdHRhY2tUeXBlOiAnbWVsZWUnLFxuICAgIGF0dGFja1JhbmdlOiAnZnJvbnQnLFxuICAgIGF0dHJpYnV0ZTogJ2FpcicsXG4gICAgaWNvbjogJ2dyaWZmaW4nLFxuICAgIGZpcnN0U3RyaWtlOiB0cnVlLFxuICAgIGRlc2M6ICdcdTMwMTBcdTUxNDhcdTUyMzZcdTMwMTFcdTMwMTBcdTdBN0FcdTRFMkRcdTMwMTFcdTU3MzBcdTRFMEFcdThGRDFcdTYzQTVcdTMwOTJcdTUzRDdcdTMwNTFcdTRFRDhcdTMwNTFcdTMwNkFcdTMwNDRcdTk4REJcdTg4NENcdTlBMEVcdTUxNzVcdTMwMDJcdTUxNDhcdTUyMzZcdTMwNkVcdTRFMDBcdTY0ODNcdTMwNjdcdTY1NzVcdTUyNERcdTg4NUJcdTMwOTJcdTVEMjlcdTMwNTlcdTMwMDInLFxuICB9LFxuICB7XG4gICAgaWQ6ICdjZWxlc3RpYWxfdmFsa3lyaWUnLFxuICAgIG5hbWU6ICdcdTY2MUZcdTdGRkNcdTMwNkVcdTMwRjRcdTMwQTFcdTMwRUJcdTMwQURcdTMwRUFcdTMwRkMnLFxuICAgIHNob3J0TmFtZTogJ1x1NjIyNlx1NEU1OVx1NTk3MycsXG4gICAgY29zdDogMyxcbiAgICBhdDogNCxcbiAgICBocDogNSxcbiAgICBhdHRhY2tUeXBlOiAncmFuZ2VkJyxcbiAgICBhdHRhY2tSYW5nZTogJ2Zyb250JyxcbiAgICBhdHRyaWJ1dGU6ICdhaXInLFxuICAgIGljb246ICd2YWxreXJpZScsXG4gICAgZGVzYzogJ1x1N0E3QVx1NEUyRFx1MzA0Qlx1MzA4OVx1OUFEOFx1N0NCRVx1NUVBNlx1MzA2RVx1OUI1NFx1NUMwRVx1NUYyOVx1MzA5Mlx1NjUzRVx1MzA2NFx1MzAwMlx1NUJGRVx1N0E3QSsyXHUzMDZFXHU1MjM2XHU3QTdBXHUzMEU2XHUzMENCXHUzMEMzXHUzMEM4XHUzMDAyJyxcbiAgfSxcbiAge1xuICAgIGlkOiAnZmxha19iYWxsaXN0YScsXG4gICAgbmFtZTogJ1x1NUJGRVx1N0E3QVx1OUI1NFx1NUMwRVx1MzBEMFx1MzBFQVx1MzBCOVx1MzBCRicsXG4gICAgc2hvcnROYW1lOiAnXHUzMEQwXHUzMEVBXHUzMEI5XHUzMEJGJyxcbiAgICBjb3N0OiAzLFxuICAgIGF0OiA0LFxuICAgIGhwOiA1LFxuICAgIGF0dGFja1R5cGU6ICdyYW5nZWQnLFxuICAgIGF0dGFja1JhbmdlOiAnZnJvbnQnLFxuICAgIGF0dHJpYnV0ZTogJ2dyb3VuZCcsXG4gICAgaWNvbjogJ2JhbGxpc3RhJyxcbiAgICBhbnRpQWlyQm9udXM6IDQsXG4gICAgZGVzYzogJ1x1MzAxMFx1NUJGRVx1N0E3QSs0XHUzMDExXHU3QTdBXHU0RTJEXHUzMEU2XHUzMENCXHUzMEMzXHUzMEM4XHUzMDkyXHU1RkI5XHU1RTk1XHU2NDgzXHU1ODlDXHUzMDU5XHUzMDhCXHU1QkZFXHU3QTdBXHU3Mjc5XHU1MzE2XHU1MTc1XHU1NjY4XHUzMDAyJyxcbiAgfSxcbiAge1xuICAgIGlkOiAnZWFydGhfc2hha2VyJyxcbiAgICBuYW1lOiAnXHU1NzMwXHU4OEMyXHUzMDZFXHU5MUNEXHU2NUE3XHU2MjI2XHU1OEVCJyxcbiAgICBzaG9ydE5hbWU6ICdcdTkxQ0RcdTY1QTdcdTYyMjZcdTU4RUInLFxuICAgIGNvc3Q6IDMsXG4gICAgYXQ6IDUsXG4gICAgaHA6IDYsXG4gICAgYXR0YWNrVHlwZTogJ21lbGVlJyxcbiAgICBhdHRhY2tSYW5nZTogJ2Zyb250JyxcbiAgICBhdHRyaWJ1dGU6ICdncm91bmQnLFxuICAgIGljb246ICdheGUnLFxuICAgIGFudGlHcm91bmRCb251czogMixcbiAgICBwaWVyY2U6IHRydWUsXG4gICAgZGVzYzogJ1x1MzAxMFx1OENBQlx1OTAxQVx1MzAxMVx1MzAxMFx1NUJGRVx1NTczMCsyXHUzMDExXHU5MUNEXHU4OEM1XHUzMDkyXHU3Qzg5XHU3ODE1XHUzMDU3XHU1NzMwXHU0RTBBXHU2NTc1XHUzMEZCXHUzMEQzXHUzMEZDXHUzMEFGXHUzMEVCXHUzMDZCXHU1OTI3XHU2MjUzXHU2NDgzXHUzMDkyXHU0RTBFXHUzMDQ4XHUzMDhCXHU2MjI2XHU2NUE3XHU2MjI2XHU1OEVCXHUzMDAyJyxcbiAgfSxcbiAge1xuICAgIGlkOiAnc2FuY3R1YXJ5X2NsZXJpYycsXG4gICAgbmFtZTogJ1x1ODA1Nlx1NTgwMlx1MzA2RVx1NkNCQlx1NzY1Mlx1ODg1M1x1NUUyQicsXG4gICAgc2hvcnROYW1lOiAnXHU2Q0JCXHU3NjUyXHU4ODUzXHU1RTJCJyxcbiAgICBjb3N0OiAzLFxuICAgIGF0OiAzLFxuICAgIGhwOiA2LFxuICAgIGF0dGFja1R5cGU6ICdyYW5nZWQnLFxuICAgIGF0dGFja1JhbmdlOiAnZnJvbnQnLFxuICAgIGF0dHJpYnV0ZTogJ2dyb3VuZCcsXG4gICAgaWNvbjogJ3NhZ2UnLFxuICAgIG9uS2lsbEVmZmVjdDogeyB0eXBlOiAnaGVhbF92ZWhpY2xlJywgYW1vdW50OiAyIH0sXG4gICAgZGVzYzogJ1x1MzAxMFx1NjQ4M1x1NzgzNFx1NjY0Mlx1MzAxMVx1NjU3NVx1MzBFNlx1MzBDQlx1MzBDM1x1MzBDOFx1MzA5Mlx1NjQ4M1x1NzgzNFx1MzA1OVx1MzA4Qlx1MzA2OFx1ODFFQVx1OEVDRFx1MzBEM1x1MzBGQ1x1MzBBRlx1MzBFQlx1MzA2RUhQXHUzMDkyMlx1NTZERVx1NUZBOVx1MzA1OVx1MzA4Qlx1Nzk0OFx1MzA4QVx1MzA2RVx1ODg1M1x1NUUyQlx1MzAwMicsXG4gIH0sXG4gIHtcbiAgICBpZDogJ2Jhbm5lcl9jYXB0YWluJyxcbiAgICBuYW1lOiAnXHU5RUM0XHU5MUQxXHU2NUQ3XHUzMDZFXHU2MzA3XHU2M0VFXHU1Qjk4JyxcbiAgICBzaG9ydE5hbWU6ICdcdTYzMDdcdTYzRUVcdTVCOTgnLFxuICAgIGNvc3Q6IDMsXG4gICAgYXQ6IDMsXG4gICAgaHA6IDcsXG4gICAgYXR0YWNrVHlwZTogJ21lbGVlJyxcbiAgICBhdHRhY2tSYW5nZTogJ2Zyb250JyxcbiAgICBhdHRyaWJ1dGU6ICdncm91bmQnLFxuICAgIGljb246ICdrbmlnaHQnLFxuICAgIGFkamFjZW50QnVmZjogeyBhdDogMiB9LFxuICAgIHJhcml0eTogJ2VsaXRlJyxcbiAgICBkZXNjOiAnXHUzMDEwXHU5NkEzXHU2M0E1XHUzMEQwXHUzMEQ1XHUzMDExXHU0RTBBXHU0RTBCXHU1REU2XHU1M0YzXHUzMDZCXHU5NkEzXHU2M0E1XHUzMDU5XHUzMDhCXHU1NDczXHU2NUI5XHUzMEU2XHUzMENCXHUzMEMzXHUzMEM4XHUzMDZFQVRcdTMwOTIrMlx1MzA4Mlx1NUYxNVx1MzA0RFx1NEUwQVx1MzA1Mlx1MzA4Qlx1N0NCRVx1OTJFRFx1NjMwN1x1NjNFRVx1NUI5OFx1MzAwMicsXG4gIH0sXG4gIHtcbiAgICBpZDogJ2Zyb3N0X2hhcnB5JyxcbiAgICBuYW1lOiAnXHU2QzM3XHU3RkZDXHUzMDZFXHUzMENGXHUzMEZDXHUzMEQ0XHUzMEZDJyxcbiAgICBzaG9ydE5hbWU6ICdcdTMwQ0ZcdTMwRkNcdTMwRDRcdTMwRkMnLFxuICAgIGNvc3Q6IDMsXG4gICAgYXQ6IDQsXG4gICAgaHA6IDUsXG4gICAgYXR0YWNrVHlwZTogJ2FvZScsXG4gICAgYXR0YWNrUmFuZ2U6ICdhcm91bmQnLFxuICAgIGF0dHJpYnV0ZTogJ2FpcicsXG4gICAgaWNvbjogJ2ZhaXJ5JyxcbiAgICBmaXJzdFN0cmlrZTogdHJ1ZSxcbiAgICByYXJpdHk6ICdlbGl0ZScsXG4gICAgZGVzYzogJ1x1MzAxMFx1NTE0OFx1NTIzNlx1MzAxMVx1MzAxMFx1N0E3QVx1NEUyRFx1MzAxMVx1MzAxMFx1N0JDNFx1NTZGMlx1MzAxMVx1NTFDRFx1MzA2Nlx1MzA2NFx1MzA0Rlx1NjZCNFx1OThBOFx1MzA2N1x1NjU3NVx1NEVBNFx1NjIyNlx1OTc2Mlx1NTE2OFx1NEY1M1x1MzA5Mlx1NjcwMFx1OTAxRlx1MzA2N1x1ODU5OVx1MzA0RVx1NjI1NVx1MzA0Nlx1NjAyQVx1OUNFNVx1MzAwMicsXG4gIH0sXG5cbiAgLy8gPT09PT09PT09PT09PT09PT09PT0gQ09TVCA0ICg4XHU3QTJFKSA9PT09PT09PT09PT09PT09PT09PVxuICB7XG4gICAgaWQ6ICdmb3J0cmVzc19jcnVzYWRlcicsXG4gICAgbmFtZTogJ1x1OTJGQ1x1OTI0NFx1MzA2RVx1OTFDRFx1ODhDNVx1OUEwRVx1NThFQicsXG4gICAgc2hvcnROYW1lOiAnXHU5MUNEXHU5QTBFXHU1OEVCJyxcbiAgICBjb3N0OiA0LFxuICAgIGF0OiA1LFxuICAgIGhwOiAxMCxcbiAgICBhdHRhY2tUeXBlOiAnbWVsZWUnLFxuICAgIGF0dGFja1JhbmdlOiAnZnJvbnQnLFxuICAgIGF0dHJpYnV0ZTogJ2dyb3VuZCcsXG4gICAgaWNvbjogJ2NydXNhZGVyJyxcbiAgICBhcm1vcjogMSxcbiAgICByYXJpdHk6ICdlbGl0ZScsXG4gICAgZGVzYzogJ1x1MzAxMFx1OTFDRFx1ODhDNS0xXHUzMDExXHU4OEFCXHUzMEMwXHUzMEUxXHUzMEZDXHUzMEI4LTFcdTMwNkVcdTkxQ0RcdTkzQTdcdTMwOTJcdTdFOEZcdTMwNDZcdTkyNDRcdTU4QzFcdTMwNkVcdTlBMEVcdTU4RUJcdTMwMDJcdTg5RDJcdTMwREVcdTMwQjlcdTkxNERcdTdGNkVcdTMwNjcyXHU5NzYyXHUzMDkyXHU1NDBDXHU2NjQyXHU5NjMyXHU4ODVCXHUzMDAyJyxcbiAgfSxcbiAge1xuICAgIGlkOiAnYXJjYW5lX21hZ2UnLFxuICAgIG5hbWU6ICdcdTdEMDVcdTg0RUVcdTMwNkVcdTlCNTRcdTVDMEVcdTVFMkInLFxuICAgIHNob3J0TmFtZTogJ1x1OUI1NFx1NUMwRVx1NUUyQicsXG4gICAgY29zdDogNCxcbiAgICBhdDogNCxcbiAgICBocDogNSxcbiAgICBhdHRhY2tUeXBlOiAnYW9lJyxcbiAgICBhdHRhY2tSYW5nZTogJ2Fyb3VuZCcsXG4gICAgYXR0cmlidXRlOiAnZ3JvdW5kJyxcbiAgICBpY29uOiAnbWFnZScsXG4gICAgZGVzYzogJ1x1MzAxMFx1N0JDNFx1NTZGMlx1MzAxMVx1NjU3NVx1MzA2RVx1NEVBNFx1NjIyNlx1OTc2MjNcdTMwREVcdTMwQjlcdTUxNjhcdTRGNTNcdTMwOTJcdTY5NkRcdTcwNkJcdTMwNjdcdTcxM0NcdTMwNEZcdTMwMDJcdTU3MzBcdTRFMEFcdTMwRkJcdTdBN0FcdTRFMkRcdTMwOTJcdTU1NEZcdTMwOEZcdTMwNUFcdTU0N0RcdTRFMkRcdTMwMDInLFxuICB9LFxuICB7XG4gICAgaWQ6ICdhc3RyYWxfc25pcGVyJyxcbiAgICBuYW1lOiAnXHU2NjFGXHU4QTYwXHUzMDdGXHUzMDZFXHU3MkQ5XHU2NDgzXHU2MjRCJyxcbiAgICBzaG9ydE5hbWU6ICdcdTcyRDlcdTY0ODNcdTYyNEInLFxuICAgIGNvc3Q6IDQsXG4gICAgYXQ6IDYsXG4gICAgaHA6IDUsXG4gICAgYXR0YWNrVHlwZTogJ3JhbmdlZCcsXG4gICAgYXR0YWNrUmFuZ2U6ICdmcm9udCcsXG4gICAgYXR0cmlidXRlOiAnZ3JvdW5kJyxcbiAgICBpY29uOiAnc25pcGVyJyxcbiAgICBhbnRpQWlyQm9udXM6IDMsXG4gICAgcGllcmNlOiB0cnVlLFxuICAgIHJhcml0eTogJ2VsaXRlJyxcbiAgICBkZXNjOiAnXHUzMDEwXHU4Q0FCXHU5MDFBXHUzMDExXHUzMDEwXHU1QkZFXHU3QTdBKzNcdTMwMTFcdTkxQ0RcdTg4QzVcdTMwOTJcdTcxMjFcdTg5OTZcdTMwNTdcdTMwMDFcdTY0ODNcdTc4MzRcdTY2NDJcdTMwNkVcdTRGNTlcdTUyNzBcdTMwQzBcdTMwRTFcdTMwRkNcdTMwQjhcdTMwOTJcdTY1NzVcdTMwRDNcdTMwRkNcdTMwQUZcdTMwRUJcdTMwNzhcdThDQUJcdTkwMUFcdTMwNTVcdTMwNUJcdTMwOEJcdTcyRDlcdTY0ODNcdTYyNEJcdTMwMDInLFxuICB9LFxuICB7XG4gICAgaWQ6ICdzdG9ybV93eXZlcm4nLFxuICAgIG5hbWU6ICdcdTk2RjdcdTlDRjRcdTMwNkVcdTMwRUZcdTMwQTRcdTMwRDBcdTMwRkNcdTMwRjMnLFxuICAgIHNob3J0TmFtZTogJ1x1MzBFRlx1MzBBNFx1MzBEMFx1MzBGQ1x1MzBGMycsXG4gICAgY29zdDogNCxcbiAgICBhdDogNCxcbiAgICBocDogNyxcbiAgICBhdHRhY2tUeXBlOiAnYW9lJyxcbiAgICBhdHRhY2tSYW5nZTogJ2xpbmUnLFxuICAgIGF0dHJpYnV0ZTogJ2FpcicsXG4gICAgaWNvbjogJ3d5dmVybicsXG4gICAgcmFyaXR5OiAnZWxpdGUnLFxuICAgIGRlc2M6ICdcdTMwMTBcdTdBN0FcdTRFMkRcdTMwMTFcdTMwMTBcdTc2RjRcdTdEREFcdTMwMTFcdTUyNERcdTY1QjlcdTc2RjRcdTdEREEzXHUzMERFXHUzMEI5XHUzMDc4XHU5NkY3XHU2NDgzXHUzMEQ2XHUzMEVDXHUzMEI5XHUzMDkyXHU2NTNFXHUzMDY0XHU5OERCXHU3QURDXHUzMDAyXHU1NzMwXHU0RTBBXHUzMEZCXHU3QTdBXHU0RTJEXHUzMDkyXHU1NTRGXHUzMDhGXHUzMDVBXHU0RTAwXHU2NTg5XHU2NTNCXHU2NDgzXHUzMDAyJyxcbiAgfSxcbiAge1xuICAgIGlkOiAndmFtcGlyZV9kdWVsaXN0JyxcbiAgICBuYW1lOiAnXHU2REYxXHU3RDA1XHUzMDZFXHU4ODQwXHU1MjYzXHU1OEVCJyxcbiAgICBzaG9ydE5hbWU6ICdcdTg4NDBcdTUyNjNcdTU4RUInLFxuICAgIGNvc3Q6IDQsXG4gICAgYXQ6IDYsXG4gICAgaHA6IDYsXG4gICAgYXR0YWNrVHlwZTogJ21lbGVlJyxcbiAgICBhdHRhY2tSYW5nZTogJ2Zyb250JyxcbiAgICBhdHRyaWJ1dGU6ICdncm91bmQnLFxuICAgIGljb246ICdibGFkZV9zYWludCcsXG4gICAgZmlyc3RTdHJpa2U6IHRydWUsXG4gICAgb25LaWxsRWZmZWN0OiB7IHR5cGU6ICdoZWFsX3ZlaGljbGUnLCBhbW91bnQ6IDIgfSxcbiAgICByYXJpdHk6ICdlbGl0ZScsXG4gICAgZGVzYzogJ1x1MzAxMFx1NTE0OFx1NTIzNlx1MzAxMVx1MzAxMFx1NjQ4M1x1NzgzNFx1NjY0Mlx1MzAxMVx1NjcwMFx1OTAxRlx1MzA2RVx1NTI2M1x1OTU4M1x1MzA2N1x1NjU3NVx1MzA5Mlx1NjVBQ1x1MzA4QVx1NEYwRlx1MzA1Qlx1MzAwMVx1NjQ4M1x1NzgzNFx1NjY0Mlx1MzA2Qlx1ODFFQVx1OEVDRFx1MzBEM1x1MzBGQ1x1MzBBRlx1MzBFQkhQXHUzMDkyMlx1NTZERVx1NUZBOVx1MzAwMicsXG4gIH0sXG4gIHtcbiAgICBpZDogJ2FlZ2lzX3dhcmRlbicsXG4gICAgbmFtZTogJ1x1ODA1Nlx1NzZGRVx1MzA2RVx1NUI4OFx1OEI3N1x1ODAwNScsXG4gICAgc2hvcnROYW1lOiAnXHU1Qjg4XHU4Qjc3XHU4MDA1JyxcbiAgICBjb3N0OiA0LFxuICAgIGF0OiAzLFxuICAgIGhwOiAxMCxcbiAgICBhdHRhY2tUeXBlOiAnbWVsZWUnLFxuICAgIGF0dGFja1JhbmdlOiAnZnJvbnQnLFxuICAgIGF0dHJpYnV0ZTogJ2dyb3VuZCcsXG4gICAgaWNvbjogJ3NoaWVsZCcsXG4gICAgYXJtb3I6IDEsXG4gICAgYWRqYWNlbnRCdWZmOiB7IGhwOiAyIH0sXG4gICAgcmFyaXR5OiAnZWxpdGUnLFxuICAgIGRlc2M6ICdcdTMwMTBcdTkxQ0RcdTg4QzUtMVx1MzAxMVx1MzAxMFx1OTZBM1x1NjNBNVx1MzBEMFx1MzBENVx1MzAxMVx1OTE0RFx1N0Y2RVx1NjY0Mlx1MzA2Qlx1NEUwQVx1NEUwQlx1NURFNlx1NTNGM1x1MzA2RVx1NTQ3M1x1NjVCOVx1MzBFNlx1MzBDQlx1MzBDM1x1MzBDOFx1MzA2RVx1NjcwMFx1NTkyN0hQXHUzMDY4SFBcdTMwOTIrMlx1NUYzN1x1NTMxNlx1MzA1OVx1MzA4Qlx1NUI4OFx1OEI3N1x1ODAwNVx1MzAwMicsXG4gIH0sXG4gIHtcbiAgICBpZDogJ2dhbGVfZmFsY29uZXInLFxuICAgIG5hbWU6ICdcdTcwQzhcdTk4QThcdTMwNkVcdTlERjlcdTUzMjAnLFxuICAgIHNob3J0TmFtZTogJ1x1NzBDOFx1OThBOFx1OURGOVx1NTMyMCcsXG4gICAgY29zdDogNCxcbiAgICBhdDogNSxcbiAgICBocDogNixcbiAgICBhdHRhY2tUeXBlOiAncmFuZ2VkJyxcbiAgICBhdHRhY2tSYW5nZTogJ2Zyb250JyxcbiAgICBhdHRyaWJ1dGU6ICdhaXInLFxuICAgIGljb246ICdhcmNoZXInLFxuICAgIGFudGlBaXJCb251czogMyxcbiAgICBvbktpbGxFZmZlY3Q6IHsgdHlwZTogJ2dhaW5fbWFuYScsIGFtb3VudDogMSB9LFxuICAgIHJhcml0eTogJ2VsaXRlJyxcbiAgICBkZXNjOiAnXHUzMDEwXHU3QTdBXHU0RTJEXHUzMDExXHUzMDEwXHU1QkZFXHU3QTdBKzNcdTMwMTFcdTMwMTBcdTY0ODNcdTc4MzRcdTY2NDJcdTMwMTFcdTY1NzVcdTMwOTJcdTY0ODNcdTU4OUNcdTMwNTlcdTMwOEJcdTMwNjhcdTZCMjFcdTMwQkZcdTMwRkNcdTMwRjNcdTMwNkVcdTMwQjNcdTMwQjlcdTMwQzhcdTMwNEMrMVx1NTg5N1x1NTJBMFx1MzA1OVx1MzA4Qlx1NTIzNlx1N0E3QVx1NzJFOVx1NEVCQVx1MzAwMicsXG4gIH0sXG4gIHtcbiAgICBpZDogJ3J1bmVfYnJlYWtlcicsXG4gICAgbmFtZTogJ1x1NzgzNFx1OTNBN1x1MzA2RVx1MzBFQlx1MzBGQ1x1MzBGM1x1OUEwRVx1NThFQicsXG4gICAgc2hvcnROYW1lOiAnXHU3ODM0XHU5M0E3XHU5QTBFXHU1OEVCJyxcbiAgICBjb3N0OiA0LFxuICAgIGF0OiA2LFxuICAgIGhwOiA3LFxuICAgIGF0dGFja1R5cGU6ICdtZWxlZScsXG4gICAgYXR0YWNrUmFuZ2U6ICdmcm9udCcsXG4gICAgYXR0cmlidXRlOiAnZ3JvdW5kJyxcbiAgICBpY29uOiAnYXhlJyxcbiAgICBwaWVyY2U6IHRydWUsXG4gICAgb25LaWxsRWZmZWN0OiB7IHR5cGU6ICdidWZmX3NlbGZfYXQnLCBhbW91bnQ6IDEgfSxcbiAgICByYXJpdHk6ICdlbGl0ZScsXG4gICAgZGVzYzogJ1x1MzAxMFx1OENBQlx1OTAxQVx1MzAxMVx1MzAxMFx1NjQ4M1x1NzgzNFx1NjY0Mlx1MzAxMVx1OTFDRFx1ODhDNVx1MzA5Mlx1NzgxNVx1MzA0RFx1MzAwMVx1NjU3NVx1MzA5Mlx1NjQ4M1x1NzgzNFx1MzA1OVx1MzA4Qlx1MzA1Rlx1MzA3M1x1MzA2Qlx1ODFFQVx1OEVBQlx1MzA2RUFUXHUzMDRDXHU2QzM4XHU3RDlBKzFcdTMwNTVcdTMwOENcdTMwOEJcdTYyMTBcdTk1NzdcdTlBMEVcdTU4RUJcdTMwMDInLFxuICB9LFxuXG4gIC8vID09PT09PT09PT09PT09PT09PT09IENPU1QgNSAoN1x1N0EyRSkgPT09PT09PT09PT09PT09PT09PT1cbiAge1xuICAgIGlkOiAncnVuaWNfZ29sZW0nLFxuICAgIG5hbWU6ICdcdTUzRTRcdTRFRTNcdTMwRUJcdTMwRkNcdTMwRjNcdTMwQjRcdTMwRkNcdTMwRUNcdTMwRTAnLFxuICAgIHNob3J0TmFtZTogJ1x1MzBCNFx1MzBGQ1x1MzBFQ1x1MzBFMCcsXG4gICAgY29zdDogNSxcbiAgICBhdDogNixcbiAgICBocDogMTIsXG4gICAgYXR0YWNrVHlwZTogJ2FvZScsXG4gICAgYXR0YWNrUmFuZ2U6ICdhcm91bmQnLFxuICAgIGF0dHJpYnV0ZTogJ2dyb3VuZCcsXG4gICAgaWNvbjogJ2dvbGVtJyxcbiAgICBhcm1vcjogMSxcbiAgICByYXJpdHk6ICdlbGl0ZScsXG4gICAgZGVzYzogJ1x1MzAxMFx1OTFDRFx1ODhDNS0xXHUzMDExXHUzMDEwXHU3QkM0XHU1NkYyXHUzMDExXHU4OEFCXHUzMEMwXHUzMEUxXHUzMEZDXHUzMEI4LTFcdTMwNkVcdTU3MjdcdTUwMTJcdTc2ODRcdTgwMTBcdTRFNDVcdTMwNjhcdTMwMDFcdTRFQTRcdTYyMjZcdTk3NjJcdTUxNjhcdTRGNTNcdTMwNzhcdTMwNkVcdTg4NURcdTY0ODNcdTZDRTJcdTMwOTJcdTY1M0VcdTMwNjRcdTUzRTRcdTRFRTNcdTVERThcdTUxNzVcdTMwMDInLFxuICB9LFxuICB7XG4gICAgaWQ6ICdjYXRhY2x5c21fc2FnZScsXG4gICAgbmFtZTogJ1x1NzgzNFx1NkVDNVx1MzA2RVx1OENFMlx1ODAwNScsXG4gICAgc2hvcnROYW1lOiAnXHU3ODM0XHU2RUM1XHU4Q0UyXHU4MDA1JyxcbiAgICBjb3N0OiA1LFxuICAgIGF0OiA2LFxuICAgIGhwOiA2LFxuICAgIGF0dGFja1R5cGU6ICdhb2UnLFxuICAgIGF0dGFja1JhbmdlOiAnYXJvdW5kJyxcbiAgICBhdHRyaWJ1dGU6ICdncm91bmQnLFxuICAgIGljb246ICdzYWdlJyxcbiAgICByYXJpdHk6ICdlbGl0ZScsXG4gICAgZGVzYzogJ1x1MzAxMFx1N0JDNFx1NTZGMlx1MzAxMVx1NEVBNFx1NjIyNlx1OTc2Mlx1NTE2OFx1NEY1M1x1MzA2OFx1MzBEM1x1MzBGQ1x1MzBBRlx1MzBFQlx1MzA5Mlx1NURGQlx1MzA0RFx1OEZCQ1x1MzA4MFx1Nzk4MVx1NTQ2QVx1MzA2RVx1NEY3Rlx1MzA0NFx1NjI0Qlx1MzAwMicsXG4gIH0sXG4gIHtcbiAgICBpZDogJ3NvbGFyX3Bob2VuaXgnLFxuICAgIG5hbWU6ICdcdTk2N0RcdTcwOEVcdTMwNkVcdTlDRjNcdTUxRjBcdTlBMEVcdTU4RUInLFxuICAgIHNob3J0TmFtZTogJ1x1OUNGM1x1NTFGMFx1OUEwRVx1NThFQicsXG4gICAgY29zdDogNSxcbiAgICBhdDogNixcbiAgICBocDogNyxcbiAgICBhdHRhY2tUeXBlOiAnYW9lJyxcbiAgICBhdHRhY2tSYW5nZTogJ2Fyb3VuZCcsXG4gICAgYXR0cmlidXRlOiAnYWlyJyxcbiAgICBpY29uOiAncGhvZW5peCcsXG4gICAgYW50aUdyb3VuZEJvbnVzOiAyLFxuICAgIHJhcml0eTogJ2VsaXRlJyxcbiAgICBkZXNjOiAnXHUzMDEwXHU3QTdBXHU0RTJEXHUzMDExXHUzMDEwXHU3QkM0XHU1NkYyXHUzMDExXHUzMDEwXHU1QkZFXHU1NzMwKzJcdTMwMTFcdTdBN0FcdTMwNEJcdTMwODlcdTU3MzBcdTRFMEFcdThFQ0RcdTMwOTJcdTcxM0NcdTMwNERcdTYyNTVcdTMwNDZcdTRGMURcdThBQUNcdTMwNkVcdTk4REJcdTdGRDRcdTRGNTNcdTMwMDInLFxuICB9LFxuICB7XG4gICAgaWQ6ICd0aHVuZGVyX2hhbGJlcmRpZXInLFxuICAgIG5hbWU6ICdcdTk2RjdcdTY5Q0RcdTMwNkVcdThGRDFcdTg4NUJcdTVDMDZcdThFQ0QnLFxuICAgIHNob3J0TmFtZTogJ1x1OTZGN1x1NjlDRFx1NUMwNlx1OEVDRCcsXG4gICAgY29zdDogNSxcbiAgICBhdDogNyxcbiAgICBocDogOCxcbiAgICBhdHRhY2tUeXBlOiAnbWVsZWUnLFxuICAgIGF0dGFja1JhbmdlOiAnbGluZScsXG4gICAgYXR0cmlidXRlOiAnZ3JvdW5kJyxcbiAgICBpY29uOiAnbGFuY2VyJyxcbiAgICBmaXJzdFN0cmlrZTogdHJ1ZSxcbiAgICByYXJpdHk6ICdlbGl0ZScsXG4gICAgZGVzYzogJ1x1MzAxMFx1NTE0OFx1NTIzNlx1MzAxMVx1MzAxMFx1NzZGNFx1N0REQVx1MzAxMVx1OTZGN1x1NTE0OVx1MzA5Mlx1N0U4Rlx1MzA0Nlx1NjcwMFx1OTAxRlx1MzA2RVx1NTI0RFx1NjVCOVx1NzZGNFx1N0REQTNcdTMwREVcdTMwQjlcdTY5Q0RcdTY0ODNcdTMwMDJcdTRFMkRcdTU5MkVcdTUyMTdcdTMwNkFcdTMwODlcdTY1NzVcdTMwRDNcdTMwRkNcdTMwQUZcdTMwRUJcdTMwODJcdTdBN0ZcdTMwNjRcdTMwMDInLFxuICB9LFxuICB7XG4gICAgaWQ6ICdza3lfYWRtaXJhbCcsXG4gICAgbmFtZTogJ1x1ODRCQ1x1NTkyOVx1MzA2RVx1ODI2Nlx1OTY4QVx1NjNEMFx1Nzc2MycsXG4gICAgc2hvcnROYW1lOiAnXHU4MjY2XHU5NjhBXHU2M0QwXHU3NzYzJyxcbiAgICBjb3N0OiA1LFxuICAgIGF0OiA1LFxuICAgIGhwOiA5LFxuICAgIGF0dGFja1R5cGU6ICdyYW5nZWQnLFxuICAgIGF0dGFja1JhbmdlOiAnbGluZScsXG4gICAgYXR0cmlidXRlOiAnYWlyJyxcbiAgICBpY29uOiAndmFsa3lyaWUnLFxuICAgIGFkamFjZW50QnVmZjogeyBhdDogMiB9LFxuICAgIHJhcml0eTogJ2VsaXRlJyxcbiAgICBkZXNjOiAnXHUzMDEwXHU3QTdBXHU0RTJEXHUzMDExXHUzMDEwXHU3NkY0XHU3RERBXHUzMDExXHUzMDEwXHU5NkEzXHU2M0E1XHUzMEQwXHUzMEQ1XHUzMDExXHU1MjREXHU2NUI5XHU3NkY0XHU3RERBM1x1MzBERVx1MzBCOVx1NUMwNFx1NjQ4M1x1MzA2OFx1OTZBM1x1NjNBNVx1NTQ3M1x1NjVCOUFUKzJcdTMwOTJcdTRGNzVcdTMwNUJcdTYzMDFcdTMwNjRcdTdBN0FcdTYyMjZcdTgyNjZcdTk2OEFcdTMwNkVcdTYzMDdcdTYzRUVcdTVCOThcdTMwMDInLFxuICB9LFxuICB7XG4gICAgaWQ6ICdvYnNpZGlhbl9yZWFwZXInLFxuICAgIG5hbWU6ICdcdTlFRDJcdTY2RENcdTMwNkVcdTZCN0JcdTc5NUVcdTlBMEVcdTU4RUInLFxuICAgIHNob3J0TmFtZTogJ1x1NkI3Qlx1Nzk1RVx1OUEwRVx1NThFQicsXG4gICAgY29zdDogNSxcbiAgICBhdDogNyxcbiAgICBocDogNyxcbiAgICBhdHRhY2tUeXBlOiAnbWVsZWUnLFxuICAgIGF0dGFja1JhbmdlOiAnZnJvbnQnLFxuICAgIGF0dHJpYnV0ZTogJ2dyb3VuZCcsXG4gICAgaWNvbjogJ2Fzc2Fzc2luJyxcbiAgICBwaWVyY2U6IHRydWUsXG4gICAgb25LaWxsRWZmZWN0OiB7IHR5cGU6ICdkYW1hZ2VfdmVoaWNsZScsIGFtb3VudDogMiB9LFxuICAgIHJhcml0eTogJ2VsaXRlJyxcbiAgICBkZXNjOiAnXHUzMDEwXHU4Q0FCXHU5MDFBXHUzMDExXHUzMDEwXHU2NDgzXHU3ODM0XHU2NjQyXHUzMDExXHU2NTc1XHUzMDkyXHU4NDZDXHUzMDhCXHUzMDY4XHU2NTc1XHUzMEQzXHUzMEZDXHUzMEFGXHUzMEVCXHUzMDc4Mlx1MzBDMFx1MzBFMVx1MzBGQ1x1MzBCOFx1MzA2RVx1OEZGRFx1NjQ4M1x1NTQ2QVx1OEE1Qlx1MzA5Mlx1NTNFOVx1MzA0RFx1OEZCQ1x1MzA4MFx1NkI3Qlx1Nzk1RVx1MzAwMicsXG4gIH0sXG4gIHtcbiAgICBpZDogJ2ZsYWtfZm9ydHJlc3MnLFxuICAgIG5hbWU6ICdcdTVCRkVcdTdBN0FcdTg5ODFcdTU4NUVcdTc4MzJcdTUzRjAnLFxuICAgIHNob3J0TmFtZTogJ1x1NUJGRVx1N0E3QVx1NzgzMlx1NTNGMCcsXG4gICAgY29zdDogNSxcbiAgICBhdDogNSxcbiAgICBocDogMTEsXG4gICAgYXR0YWNrVHlwZTogJ3JhbmdlZCcsXG4gICAgYXR0YWNrUmFuZ2U6ICdhcm91bmQnLFxuICAgIGF0dHJpYnV0ZTogJ2dyb3VuZCcsXG4gICAgaWNvbjogJ2JhbGxpc3RhJyxcbiAgICBhcm1vcjogMSxcbiAgICBhbnRpQWlyQm9udXM6IDQsXG4gICAgcmFyaXR5OiAnZWxpdGUnLFxuICAgIGRlc2M6ICdcdTMwMTBcdTkxQ0RcdTg4QzUtMVx1MzAxMVx1MzAxMFx1NUJGRVx1N0E3QSs0XHUzMDExXHU0RUE0XHU2MjI2XHU5NzYyXHU1MTY4XHU0RjUzXHUzMDc4XHU1QkZFXHU3QTdBXHU1RjNFXHU1RTU1XHUzMDkyXHU2RDc0XHUzMDczXHUzMDVCXHUzMDhCXHU5MUNEXHU4OEM1XHU4RkNFXHU2NDgzXHU4OTgxXHU1ODVFXHUzMDAyJyxcbiAgfSxcblxuICAvLyA9PT09PT09PT09PT09PT09PT09PSBDT1NUIDYgKDVcdTdBMkUpID09PT09PT09PT09PT09PT09PT09XG4gIHtcbiAgICBpZDogJ2F6dXJlX2RyYWdvbl9rbmlnaHQnLFxuICAgIG5hbWU6ICdcdTg0QkNcdTdBNzlcdTMwNkVcdTdBRENcdTlBMEVcdTU4RUInLFxuICAgIHNob3J0TmFtZTogJ1x1N0FEQ1x1OUEwRVx1NThFQicsXG4gICAgY29zdDogNixcbiAgICBhdDogNyxcbiAgICBocDogMTAsXG4gICAgYXR0YWNrVHlwZTogJ21lbGVlJyxcbiAgICBhdHRhY2tSYW5nZTogJ2xpbmUnLFxuICAgIGF0dHJpYnV0ZTogJ2FpcicsXG4gICAgaWNvbjogJ2RyYWdvbl9rbmlnaHQnLFxuICAgIGZpcnN0U3RyaWtlOiB0cnVlLFxuICAgIHJhcml0eTogJ2xlZ2VuZCcsXG4gICAgZGVzYzogJ1x1MzAxMFx1NTE0OFx1NTIzNlx1MzAxMVx1MzAxMFx1N0E3QVx1NEUyRFx1MzAxMVx1MzAxMFx1NzZGNFx1N0REQVx1MzAxMVx1N0E3QVx1MzA5Mlx1OTlDNlx1MzA1MVx1MzA4Qlx1N0FEQ1x1OUEwRVx1NThFQlx1MzAwMlx1NjcwMFx1OTAxRlx1MzA2RVx1N0E4MVx1NjQ4M1x1MzA2N1x1NTI0RFx1NjVCOVx1NzZGNFx1N0REQTNcdTMwREVcdTMwQjlcdTMwOTJcdTRFMDBcdTY1ODlcdTMwNkJcdTdBN0ZcdTMwNjRcdTUyMDdcdTMwOEFcdTY3MkRcdTMwMDInLFxuICB9LFxuICB7XG4gICAgaWQ6ICdzaWVnZV9jb2xvc3N1cycsXG4gICAgbmFtZTogJ1x1NjUzQlx1NTdDRVx1MzBCNFx1MzBGQ1x1MzBFQ1x1MzBFMCcsXG4gICAgc2hvcnROYW1lOiAnXHU2NTNCXHU1N0NFXHU1REU4XHU1MTc1JyxcbiAgICBjb3N0OiA2LFxuICAgIGF0OiA3LFxuICAgIGhwOiAxNSxcbiAgICBhdHRhY2tUeXBlOiAnYW9lJyxcbiAgICBhdHRhY2tSYW5nZTogJ2Fyb3VuZCcsXG4gICAgYXR0cmlidXRlOiAnZ3JvdW5kJyxcbiAgICBpY29uOiAnc2llZ2VfZ29sZW0nLFxuICAgIGFybW9yOiAyLFxuICAgIGFudGlHcm91bmRCb251czogMixcbiAgICByYXJpdHk6ICdsZWdlbmQnLFxuICAgIGRlc2M6ICdcdTMwMTBcdTkxQ0RcdTg4QzUtMlx1MzAxMVx1MzAxMFx1N0JDNFx1NTZGMlx1MzAxMVx1MzAxMFx1NUJGRVx1NTczMCsyXHUzMDExXHU4OEFCXHUzMEMwXHUzMEUxXHUzMEZDXHUzMEI4XHUzMDkyMlx1OEVGRFx1NkUxQlx1MzA1OVx1MzA4Qlx1NjUzQlx1NTdDRVx1NURFOFx1NTE3NVx1MzAwMlx1NEVBNFx1NjIyNlx1OTc2Mlx1NTE2OFx1NEY1M1x1MzA5Mlx1N0M4OVx1NzgxNVx1MzAwMicsXG4gIH0sXG4gIHtcbiAgICBpZDogJ2ZsYXNoX2JsYWRlX3NhaW50JyxcbiAgICBuYW1lOiAnXHU5NTgzXHU1MTQ5XHUzMDZFXHU1MjYzXHU4MDU2JyxcbiAgICBzaG9ydE5hbWU6ICdcdTk1ODNcdTUxNDlcdTUyNjNcdTgwNTYnLFxuICAgIGNvc3Q6IDYsXG4gICAgYXQ6IDgsXG4gICAgaHA6IDEwLFxuICAgIGF0dGFja1R5cGU6ICdtZWxlZScsXG4gICAgYXR0YWNrUmFuZ2U6ICdmcm9udCcsXG4gICAgYXR0cmlidXRlOiAnZ3JvdW5kJyxcbiAgICBpY29uOiAnYmxhZGVfc2FpbnQnLFxuICAgIGZpcnN0U3RyaWtlOiB0cnVlLFxuICAgIHBpZXJjZTogdHJ1ZSxcbiAgICBhbnRpR3JvdW5kQm9udXM6IDIsXG4gICAgcmFyaXR5OiAnbGVnZW5kJyxcbiAgICBkZXNjOiAnXHUzMDEwXHU1MTQ4XHU1MjM2XHUzMDExXHUzMDEwXHU4Q0FCXHU5MDFBXHUzMDExXHUzMDEwXHU1QkZFXHU1NzMwKzJcdTMwMTFcdTc5NUVcdTkwMUZcdTMwNkVcdTUyNjNcdTk1ODNcdTMwNjdcdTkxQ0RcdTg4QzVcdTMwOTJcdTY1QURcdTMwNjFcdTUyMDdcdTMwOEFcdTMwMDFcdTRGNTlcdTUyNzBcdTMwQzBcdTMwRTFcdTMwRkNcdTMwQjhcdTMwOTJcdTY1NzVcdTMwRDNcdTMwRkNcdTMwQUZcdTMwRUJcdTMwNzhcdThDQUJcdTkwMUFcdTMwNTVcdTMwNUJcdTMwOEJcdTUyNjNcdTgwNTZcdTMwMDInLFxuICB9LFxuICB7XG4gICAgaWQ6ICdyYWRpYW50X3NlcmFwaCcsXG4gICAgbmFtZTogJ1x1NzFCRVx1NTkyOVx1NEY3Rlx1MzBCQlx1MzBFOVx1MzBENVx1MzBBM1x1MzBFMCcsXG4gICAgc2hvcnROYW1lOiAnXHU3MUJFXHU1OTI5XHU0RjdGJyxcbiAgICBjb3N0OiA2LFxuICAgIGF0OiA2LFxuICAgIGhwOiAxMSxcbiAgICBhdHRhY2tUeXBlOiAnYW9lJyxcbiAgICBhdHRhY2tSYW5nZTogJ2Fyb3VuZCcsXG4gICAgYXR0cmlidXRlOiAnYWlyJyxcbiAgICBpY29uOiAncGhvZW5peCcsXG4gICAgYWRqYWNlbnRCdWZmOiB7IGF0OiAyIH0sXG4gICAgb25LaWxsRWZmZWN0OiB7IHR5cGU6ICdoZWFsX3ZlaGljbGUnLCBhbW91bnQ6IDMgfSxcbiAgICByYXJpdHk6ICdsZWdlbmQnLFxuICAgIGRlc2M6ICdcdTMwMTBcdTdBN0FcdTRFMkRcdTMwMTFcdTMwMTBcdTk2QTNcdTYzQTVcdTMwRDBcdTMwRDVcdTMwMTFcdTMwMTBcdTY0ODNcdTc4MzRcdTY2NDJcdTMwMTFcdTk2QTNcdTYzQTVcdTU0NzNcdTY1QjlBVCsyXHVGRjA2XHU2NTc1XHU2NDgzXHU3ODM0XHUzMDY3XHU4MUVBXHU4RUNEXHUzMEQzXHUzMEZDXHUzMEFGXHUzMEVCSFBcdTMwOTIzXHU1NkRFXHU1RkE5XHUzMDU5XHUzMDhCXHU4MDU2XHU1OTI5XHU0RjdGXHUzMDAyJyxcbiAgfSxcbiAge1xuICAgIGlkOiAnaW5mZXJub19jYW5ub24nLFxuICAgIG5hbWU6ICdcdTY5NkRcdTcwNkJcdTMwNkVcdTlCNTRcdTVDMEVcdTVERThcdTc4MzInLFxuICAgIHNob3J0TmFtZTogJ1x1OUI1NFx1NUMwRVx1NURFOFx1NzgzMicsXG4gICAgY29zdDogNixcbiAgICBhdDogOCxcbiAgICBocDogOSxcbiAgICBhdHRhY2tUeXBlOiAncmFuZ2VkJyxcbiAgICBhdHRhY2tSYW5nZTogJ2xpbmUnLFxuICAgIGF0dHJpYnV0ZTogJ2dyb3VuZCcsXG4gICAgaWNvbjogJ2Nhbm5vbicsXG4gICAgb25LaWxsRWZmZWN0OiB7IHR5cGU6ICdkYW1hZ2VfdmVoaWNsZScsIGFtb3VudDogMiB9LFxuICAgIHJhcml0eTogJ2xlZ2VuZCcsXG4gICAgZGVzYzogJ1x1MzAxMFx1NzZGNFx1N0REQVx1MzAxMVx1MzAxMFx1NjQ4M1x1NzgzNFx1NjY0Mlx1MzAxMVx1NTI0RFx1NjVCOVx1NzZGNFx1N0REQTNcdTMwREVcdTMwQjlcdTMwOTJcdTcxM0NcdTMwNERcdTYyNTVcdTMwNDZcdTlCNTRcdTVDMEVcdTVERThcdTc4MzJcdTMwMDJcdTY0ODNcdTc4MzRcdTMwNTRcdTMwNjhcdTMwNkJcdTY1NzVcdTMwRDNcdTMwRkNcdTMwQUZcdTMwRUJcdTMwNzgyXHU4RkZEXHU2NDgzXHUzMDAyJyxcbiAgfSxcblxuICAvLyA9PT09PT09PT09PT09PT09PT09PSBDT1NUIDcgKDRcdTdBMkUpID09PT09PT09PT09PT09PT09PT09XG4gIHtcbiAgICBpZDogJ3NreV9vdmVybG9yZCcsXG4gICAgbmFtZTogJ1x1NTkyOVx1N0E3QVx1MzA2RVx1ODk4N1x1NzM4QicsXG4gICAgc2hvcnROYW1lOiAnXHU1OTI5XHU3QTdBXHU4OTg3XHU3MzhCJyxcbiAgICBjb3N0OiA3LFxuICAgIGF0OiA4LFxuICAgIGhwOiAxMSxcbiAgICBhdHRhY2tUeXBlOiAnYW9lJyxcbiAgICBhdHRhY2tSYW5nZTogJ2Fyb3VuZCcsXG4gICAgYXR0cmlidXRlOiAnYWlyJyxcbiAgICBpY29uOiAnc2t5X2xvcmQnLFxuICAgIGZpcnN0U3RyaWtlOiB0cnVlLFxuICAgIGFudGlBaXJCb251czogMyxcbiAgICByYXJpdHk6ICdsZWdlbmQnLFxuICAgIGRlc2M6ICdcdTMwMTBcdTUxNDhcdTUyMzZcdTMwMTFcdTMwMTBcdTdBN0FcdTRFMkRcdTMwMTFcdTMwMTBcdTdCQzRcdTU2RjJcdTMwMTFcdTMwMTBcdTVCRkVcdTdBN0ErM1x1MzAxMVx1ODRCQ1x1N0E3OVx1MzA5Mlx1N0Q3MVx1MzA3OVx1MzA4Qlx1ODk4N1x1NzM4Qlx1MzAwMlx1NjcwMFx1OTAxRlx1MzA2RVx1NzBDOFx1OThBOFx1MzA2N1x1NEVBNFx1NjIyNlx1OTc2Mlx1NTE2OFx1NEY1M1x1MzA5Mlx1NTIzNlx1NTcyN1x1MzAwMicsXG4gIH0sXG4gIHtcbiAgICBpZDogJ2dyYW5kX2FyY2htYWdlJyxcbiAgICBuYW1lOiAnXHU2NjFGXHU3NTRDXHUzMDZFXHU1OTI3XHU5QjU0XHU1QzBFXHU1RTJCJyxcbiAgICBzaG9ydE5hbWU6ICdcdTU5MjdcdTlCNTRcdTVDMEVcdTVFMkInLFxuICAgIGNvc3Q6IDcsXG4gICAgYXQ6IDgsXG4gICAgaHA6IDksXG4gICAgYXR0YWNrVHlwZTogJ2FvZScsXG4gICAgYXR0YWNrUmFuZ2U6ICdhcm91bmQnLFxuICAgIGF0dHJpYnV0ZTogJ2dyb3VuZCcsXG4gICAgaWNvbjogJ2FyY2htYWdlJyxcbiAgICBhbnRpQWlyQm9udXM6IDIsXG4gICAgYW50aUdyb3VuZEJvbnVzOiAyLFxuICAgIHJhcml0eTogJ2xlZ2VuZCcsXG4gICAgZGVzYzogJ1x1MzAxMFx1N0JDNFx1NTZGMlx1MzAxMVx1MzAxMFx1NUJGRVx1N0E3QSsyXHUzMDExXHUzMDEwXHU1QkZFXHU1NzMwKzJcdTMwMTFcdTY2MUZcdThGQjBcdTMwNkVcdTc5ODFcdTU0NkFcdTMwOTJcdTY0Q0RcdTMwOEJcdTU5MjdcdTlCNTRcdTVDMEVcdTVFMkJcdTMwMDJcdTUxNjhcdTVDNUVcdTYwMjdcdTMwNkJcdTcyNzlcdTUyQjlcdTMwNkVcdTVFODNcdTU3REZcdTZCQjJcdTZFQzVcdTlCNTRcdTZDRDVcdTMwMDInLFxuICB9LFxuICB7XG4gICAgaWQ6ICdpbW1vcnRhbF9wYWxhZGluJyxcbiAgICBuYW1lOiAnXHU0RTBEXHU2RUM1XHUzMDZFXHU4MDU2XHU3MzhCXHU5QTBFXHU1OEVCJyxcbiAgICBzaG9ydE5hbWU6ICdcdTgwNTZcdTczOEJcdTlBMEVcdTU4RUInLFxuICAgIGNvc3Q6IDcsXG4gICAgYXQ6IDgsXG4gICAgaHA6IDE1LFxuICAgIGF0dGFja1R5cGU6ICdtZWxlZScsXG4gICAgYXR0YWNrUmFuZ2U6ICdmcm9udCcsXG4gICAgYXR0cmlidXRlOiAnZ3JvdW5kJyxcbiAgICBpY29uOiAnY3J1c2FkZXInLFxuICAgIGFybW9yOiAyLFxuICAgIGFkamFjZW50QnVmZjogeyBhdDogMiB9LFxuICAgIHJhcml0eTogJ2xlZ2VuZCcsXG4gICAgZGVzYzogJ1x1MzAxMFx1OTFDRFx1ODhDNS0yXHUzMDExXHUzMDEwXHU5NkEzXHU2M0E1XHUzMEQwXHUzMEQ1XHUzMDExXHU0RTBEXHU4NDNEXHUzMDZFXHU4MDU2XHU5M0E3XHUzMDY4XHU5NkEzXHU2M0E1XHU1NDczXHU2NUI5QVQrMlx1MzA2RVx1NUEwMVx1NTE0OVx1MzA2N1x1NjIyNlx1N0REQVx1MzA5Mlx1NjUyRlx1OTE0RFx1MzA1OVx1MzA4Qlx1NEYxRFx1OEFBQ1x1MzA2RVx1ODA1Nlx1NzM4Qlx1MzAwMicsXG4gIH0sXG4gIHtcbiAgICBpZDogJ3ZvaWRfYXNzYXNzaW4nLFxuICAgIG5hbWU6ICdcdTg2NUFcdTcxMjFcdTMwNkVcdTVGNzFcdTc2ODcnLFxuICAgIHNob3J0TmFtZTogJ1x1ODY1QVx1NzEyMVx1NUY3MVx1NzY4NycsXG4gICAgY29zdDogNyxcbiAgICBhdDogOSxcbiAgICBocDogOSxcbiAgICBhdHRhY2tUeXBlOiAnbWVsZWUnLFxuICAgIGF0dGFja1JhbmdlOiAnZnJvbnQnLFxuICAgIGF0dHJpYnV0ZTogJ2FpcicsXG4gICAgaWNvbjogJ2Fzc2Fzc2luJyxcbiAgICBmaXJzdFN0cmlrZTogdHJ1ZSxcbiAgICBwaWVyY2U6IHRydWUsXG4gICAgb25LaWxsRWZmZWN0OiB7IHR5cGU6ICdnYWluX21hbmEnLCBhbW91bnQ6IDEgfSxcbiAgICByYXJpdHk6ICdsZWdlbmQnLFxuICAgIGRlc2M6ICdcdTMwMTBcdTUxNDhcdTUyMzZcdTMwMTFcdTMwMTBcdTdBN0FcdTRFMkRcdTMwMTFcdTMwMTBcdThDQUJcdTkwMUFcdTMwMTFcdTMwMTBcdTY0ODNcdTc4MzRcdTY2NDJcdTMwMTFcdTkxQ0RcdTg4QzVcdTMwOTJcdTcxMjFcdTg5OTZcdTMwNTlcdTMwOEJcdTVGQzVcdTZCQkFcdTMwNkVcdTRFMDBcdTk1ODNcdTMwNjdcdTRGNTlcdTUyNzBcdTMwQzBcdTMwRTFcdTMwOTJcdThDQUJcdTkwMUFcdTMwMDJcdTY0ODNcdTc4MzRcdTMwNjdcdTZCMjFcdTMwQkZcdTMwRkNcdTMwRjNcdTMwQjNcdTMwQjlcdTMwQzgrMVx1MzAwMicsXG4gIH0sXG5cbiAgLy8gPT09PT09PT09PT09PT09PT09PT0gQ09TVCA4ICgzXHU3QTJFKSA9PT09PT09PT09PT09PT09PT09PVxuICB7XG4gICAgaWQ6ICdhcG9jYWx5cHNlX2RyYWdvbicsXG4gICAgbmFtZTogJ1x1N0Q0Mlx1NjcyQlx1MzA2RVx1NTNFNFx1OUY4RCcsXG4gICAgc2hvcnROYW1lOiAnXHU3RDQyXHU2NzJCXHU1M0U0XHU5RjhEJyxcbiAgICBjb3N0OiA4LFxuICAgIGF0OiAxMCxcbiAgICBocDogMTQsXG4gICAgYXR0YWNrVHlwZTogJ2FvZScsXG4gICAgYXR0YWNrUmFuZ2U6ICdhcm91bmQnLFxuICAgIGF0dHJpYnV0ZTogJ2FpcicsXG4gICAgaWNvbjogJ2FuY2llbnRfZHJhZ29uJyxcbiAgICBmaXJzdFN0cmlrZTogdHJ1ZSxcbiAgICBhcm1vcjogMSxcbiAgICByYXJpdHk6ICdsZWdlbmQnLFxuICAgIGRlc2M6ICdcdTMwMTBcdTUxNDhcdTUyMzZcdTMwMTFcdTMwMTBcdTdBN0FcdTRFMkRcdTMwMTFcdTMwMTBcdTdCQzRcdTU2RjJcdTMwMTFcdTMwMTBcdTkxQ0RcdTg4QzUtMVx1MzAxMVx1N0Q0Mlx1NjcyQlx1MzA5Mlx1NTQ0QVx1MzA1Mlx1MzA4Qlx1NTNFNFx1OUY4RFx1MzAwMlx1NjcwMFx1OTAxRlx1MzA2RVx1NkVDNVx1MzA3M1x1MzA2RVx1Njk2RFx1NzA2Qlx1MzA2N1x1NjU3NVx1NEVBNFx1NjIyNlx1OTc2Mlx1MzA5Mlx1NzEyNlx1NTcxRlx1MzA2OFx1NTMxNlx1MzA1OVx1MzAwMicsXG4gIH0sXG4gIHtcbiAgICBpZDogJ215dGhpY190aXRhbicsXG4gICAgbmFtZTogJ1x1Nzk1RVx1OEE3MVx1MzA2RVx1NURFOFx1Nzk1RScsXG4gICAgc2hvcnROYW1lOiAnXHU3OTVFXHU4QTcxXHU1REU4XHU3OTVFJyxcbiAgICBjb3N0OiA4LFxuICAgIGF0OiAxMSxcbiAgICBocDogMTgsXG4gICAgYXR0YWNrVHlwZTogJ3JhbmdlZCcsXG4gICAgYXR0YWNrUmFuZ2U6ICdsaW5lJyxcbiAgICBhdHRyaWJ1dGU6ICdncm91bmQnLFxuICAgIGljb246ICdteXRoaWNfdGl0YW4nLFxuICAgIGFybW9yOiAyLFxuICAgIGFudGlHcm91bmRCb251czogMixcbiAgICByYXJpdHk6ICdsZWdlbmQnLFxuICAgIGRlc2M6ICdcdTMwMTBcdTc2RjRcdTdEREFcdTMwMTFcdTMwMTBcdTkxQ0RcdTg4QzUtMlx1MzAxMVx1MzAxMFx1NUJGRVx1NTczMCsyXHUzMDExXHU3OTVFXHU0RUUzXHUzMDg4XHUzMDhBXHU4NjA3XHUzMDhBXHUzMDU3XHU1REU4XHU3OTVFXHUzMDAyXHU1MTQ5XHU2NzYxXHU3ODMyXHUzMDY3XHU1MjREXHU2NUI5XHU3NkY0XHU3RERBM1x1MzBERVx1MzBCOVx1MzA5Mlx1NEUwMFx1NjU4OVx1MzA2Qlx1NkJCMlx1NkVDNVx1MzA1OVx1MzA4Qlx1MzAwMicsXG4gIH0sXG4gIHtcbiAgICBpZDogJ2NlbGVzdGlhbF9lbXBlcm9yJyxcbiAgICBuYW1lOiAnXHU2NjFGXHU4RkIwXHUzMDZFXHU1Mjc1XHU0RTE2XHU3Njg3XHU1RTFEJyxcbiAgICBzaG9ydE5hbWU6ICdcdTUyNzVcdTRFMTZcdTc2ODdcdTVFMUQnLFxuICAgIGNvc3Q6IDgsXG4gICAgYXQ6IDksXG4gICAgaHA6IDE2LFxuICAgIGF0dGFja1R5cGU6ICdhb2UnLFxuICAgIGF0dGFja1JhbmdlOiAnYXJvdW5kJyxcbiAgICBhdHRyaWJ1dGU6ICdhaXInLFxuICAgIGljb246ICdza3lfbG9yZCcsXG4gICAgYXJtb3I6IDEsXG4gICAgYWRqYWNlbnRCdWZmOiB7IGF0OiAyIH0sXG4gICAgb25LaWxsRWZmZWN0OiB7IHR5cGU6ICdoZWFsX3ZlaGljbGUnLCBhbW91bnQ6IDMgfSxcbiAgICByYXJpdHk6ICdsZWdlbmQnLFxuICAgIGRlc2M6ICdcdTMwMTBcdTdBN0FcdTRFMkRcdTMwMTFcdTMwMTBcdTdCQzRcdTU2RjJcdTMwMTFcdTMwMTBcdTkxQ0RcdTg4QzUtMVx1MzAxMVx1MzAxMFx1OTZBM1x1NjNBNVx1MzBEMFx1MzBENVx1MzAxMVx1MzAxMFx1NjQ4M1x1NzgzNFx1NjY0Mlx1MzAxMVx1NEUwN1x1OEM2MVx1MzA5Mlx1N0Q3MVx1MzA3OVx1MzA4Qlx1NzY4N1x1NUUxRFx1MzAwMlx1NTQ3M1x1NjVCOVx1NUYzN1x1NTMxNlx1MzBGQlx1NUU4M1x1NTdERlx1NkJCMlx1NkVDNVx1MzBGQlx1MzBEM1x1MzBGQ1x1MzBBRlx1MzBFQlx1NTZERVx1NUZBOVx1MzA5Mlx1NTE2OFx1MzA2Nlx1MzA1M1x1MzA2QVx1MzA1OVx1MzAwMicsXG4gIH0sXG5dO1xuXG4vLyBTcGVjIGd1YXJkOiBcdTMwMENcdTc2RjRcdTdEREFcdTMwMEQobGluZSkgYW5kIFx1MzAwQ1x1OENBQlx1OTAxQVx1MzAwRChwaWVyY2UpIGFyZSBtdXR1YWxseSBleGNsdXNpdmUgb24gYW55IHVuaXQuXG5mb3IgKGNvbnN0IGNhcmQgb2YgQ0FSRF9QT09MKSB7XG4gIGlmIChjYXJkLmF0dGFja1JhbmdlID09PSAnbGluZScgJiYgY2FyZC5waWVyY2UpIHtcbiAgICB0aHJvdyBuZXcgRXJyb3IoYEludmFsaWQgY2FyZCBcIiR7Y2FyZC5pZH1cIjogYXR0YWNrUmFuZ2UgJ2xpbmUnIGFuZCBwaWVyY2UgY2Fubm90IGJlIGNvbWJpbmVkLmApO1xuICB9XG59XG5cbmV4cG9ydCBjb25zdCBISUdIX0NPU1RfQ0FSRFM6IENhcmREZWZbXSA9IENBUkRfUE9PTC5maWx0ZXIoKGMpID0+IGMuY29zdCA+PSA2KTtcblxuZXhwb3J0IGZ1bmN0aW9uIGdldENwdVBvb2xGb3JTdGFnZShzdGFnZTogbnVtYmVyKTogQ2FyZERlZltdIHtcbiAgLy8gU3RhZ2UgMTogQ29zdCAxLTU7IFN0YWdlIDI6IHVwIHRvIENvc3QgNjsgU3RhZ2UgMzogdXAgdG8gQ29zdCA3OyBTdGFnZSA0KzogdXAgdG8gQ29zdCA4XG4gIGNvbnN0IG1heENvc3QgPSBzdGFnZSA8PSAxID8gNSA6IHN0YWdlID09PSAyID8gNiA6IHN0YWdlID09PSAzID8gNyA6IDg7XG4gIHJldHVybiBDQVJEX1BPT0wuZmlsdGVyKChjKSA9PiBjLmNvc3QgPD0gbWF4Q29zdCk7XG59XG5cbi8qKlxuICogQnVpbGRzIHRoZSBleHBsaWNpdCAxMi1jYXJkIGJhc2Ugc3RhcnRlciBkZWNrIGFjcm9zcyBjb3N0cyAxLTZcbiAqIChzbyBCYXNlIDEyICsgRHJhZnQgMyA9IDE1IGNhcmRzIHRvdGFsKS5cbiAqL1xuZXhwb3J0IGZ1bmN0aW9uIGJ1aWxkU3RhcnRlckRlY2soKTogQ2FyZERlZltdIHtcbiAgY29uc3QgcGlja1JhbmRvbSA9IChjb3N0OiBudW1iZXIsIGNvdW50OiBudW1iZXIsIHVzZWQ6IFNldDxzdHJpbmc+KTogQ2FyZERlZltdID0+IHtcbiAgICBjb25zdCBjYW5kaWRhdGVzID0gQ0FSRF9QT09MLmZpbHRlcigoYykgPT4gYy5jb3N0ID09PSBjb3N0ICYmICF1c2VkLmhhcyhjLmlkKSk7XG4gICAgY29uc3Qgc2h1ZmZsZWQgPSBbLi4uY2FuZGlkYXRlc10uc29ydCgoKSA9PiBNYXRoLnJhbmRvbSgpIC0gMC41KTtcbiAgICBjb25zdCBwaWNrZWQgPSBzaHVmZmxlZC5zbGljZSgwLCBjb3VudCk7XG4gICAgcGlja2VkLmZvckVhY2goKGMpID0+IHVzZWQuYWRkKGMuaWQpKTtcbiAgICByZXR1cm4gcGlja2VkO1xuICB9O1xuXG4gIGNvbnN0IHVzZWQgPSBuZXcgU2V0PHN0cmluZz4oKTtcbiAgY29uc3QgZGVjazogQ2FyZERlZltdID0gW1xuICAgIC4uLnBpY2tSYW5kb20oMSwgMywgdXNlZCksXG4gICAgLi4ucGlja1JhbmRvbSgyLCAzLCB1c2VkKSxcbiAgICAuLi5waWNrUmFuZG9tKDMsIDIsIHVzZWQpLFxuICAgIC4uLnBpY2tSYW5kb20oNCwgMiwgdXNlZCksXG4gICAgLi4ucGlja1JhbmRvbSg1LCAxLCB1c2VkKSxcbiAgICAuLi5waWNrUmFuZG9tKDYsIDEsIHVzZWQpLFxuICBdO1xuICByZXR1cm4gZGVjaztcbn1cblxuZXhwb3J0IGZ1bmN0aW9uIGdldERyYWZ0Q2hvaWNlcyhleGNsdWRlSWRzOiBTZXQ8c3RyaW5nPiA9IG5ldyBTZXQoKSk6IENhcmREZWZbXSB7XG4gIGNvbnN0IGF2YWlsYWJsZSA9IENBUkRfUE9PTC5maWx0ZXIoKGMpID0+ICFleGNsdWRlSWRzLmhhcyhjLmlkKSk7XG4gIGNvbnN0IHBvb2wgPSBhdmFpbGFibGUubGVuZ3RoID49IDMgPyBhdmFpbGFibGUgOiBbLi4uQ0FSRF9QT09MXTtcbiAgY29uc3Qgc2h1ZmZsZWQgPSBbLi4ucG9vbF0uc29ydCgoKSA9PiBNYXRoLnJhbmRvbSgpIC0gMC41KTtcbiAgcmV0dXJuIHNodWZmbGVkLnNsaWNlKDAsIDMpO1xufVxuXG5leHBvcnQgZnVuY3Rpb24gZ2V0U3RhZ2VSZXdhcmRDaG9pY2VzKHN0YWdlOiBudW1iZXIpOiBDYXJkRGVmW10ge1xuICBjb25zdCBoaWdoUG9vbCA9IFsuLi5ISUdIX0NPU1RfQ0FSRFNdLnNvcnQoKCkgPT4gTWF0aC5yYW5kb20oKSAtIDAuNSk7XG4gIGNvbnN0IG1pZFBvb2wgPSBDQVJEX1BPT0wuZmlsdGVyKChjKSA9PiBjLmNvc3QgPj0gMyAmJiBjLmNvc3QgPD0gNSkuc29ydCgoKSA9PiBNYXRoLnJhbmRvbSgpIC0gMC41KTtcbiAgY29uc3QgbG93UG9vbCA9IENBUkRfUE9PTC5maWx0ZXIoKGMpID0+IGMuY29zdCA8PSAyKS5zb3J0KCgpID0+IE1hdGgucmFuZG9tKCkgLSAwLjUpO1xuXG4gIGNvbnN0IHBpY2tzOiBDYXJkRGVmW10gPSBbXTtcbiAgY29uc3QgdXNlZElkcyA9IG5ldyBTZXQ8c3RyaW5nPigpO1xuICBjb25zdCBhZGRGcm9tID0gKGFycjogQ2FyZERlZltdKSA9PiB7XG4gICAgY29uc3QgZm91bmQgPSBhcnIuZmluZCgoYykgPT4gIXVzZWRJZHMuaGFzKGMuaWQpKTtcbiAgICBpZiAoZm91bmQpIHtcbiAgICAgIHVzZWRJZHMuYWRkKGZvdW5kLmlkKTtcbiAgICAgIHBpY2tzLnB1c2goZm91bmQpO1xuICAgIH1cbiAgfTtcblxuICBhZGRGcm9tKGhpZ2hQb29sKTtcbiAgaWYgKHN0YWdlID49IDIpIHtcbiAgICBhZGRGcm9tKGhpZ2hQb29sKTtcbiAgICBhZGRGcm9tKE1hdGgucmFuZG9tKCkgPCAwLjcgPyBtaWRQb29sIDogbG93UG9vbCk7XG4gIH0gZWxzZSB7XG4gICAgYWRkRnJvbShtaWRQb29sKTtcbiAgICBhZGRGcm9tKE1hdGgucmFuZG9tKCkgPCAwLjUgPyBoaWdoUG9vbCA6IGxvd1Bvb2wpO1xuICB9XG5cbiAgY29uc3QgYWxsU2h1ZmZsZWQgPSBbLi4uQ0FSRF9QT09MXS5zb3J0KCgpID0+IE1hdGgucmFuZG9tKCkgLSAwLjUpO1xuICB3aGlsZSAocGlja3MubGVuZ3RoIDwgMykge1xuICAgIGFkZEZyb20oYWxsU2h1ZmZsZWQpO1xuICB9XG4gIHJldHVybiBwaWNrcztcbn1cbiIsICJpbXBvcnQge1xuICBBVFRBQ0tfUkFOR0VfTEFCRUwsXG4gIEFUVEFDS19UWVBFX0xBQkVMLFxuICBBVFRSSUJVVEVfTEFCRUwsXG4gIGJ1aWxkU3RhcnRlckRlY2ssXG4gIGJ1aWxkVmVoaWNsZUNhcmREZWYsXG4gIERFRkFVTFRfVkVISUNMRV9ERUYsXG4gIEZBQ0lOR19DRUxMUyxcbiAgRkFDSU5HX0xBQkVMLFxuICBnZXRDcHVQb29sRm9yU3RhZ2UsXG4gIGdldERyYWZ0Q2hvaWNlcyxcbiAgZ2V0RWZmZWN0aXZlQ2FyZEF0Rm9yVmVoaWNsZSxcbiAgZ2V0RWZmZWN0aXZlQ2FyZENvc3RGb3JWZWhpY2xlLFxuICBnZXRGb3J3YXJkTGluZUNlbGxzLFxuICBnZXRPcHBvc2luZ0ZhY2VDZWxsLFxuICBnZXRSYW5kb21WZWhpY2xlRGVmLFxuICBnZXRTdGFnZVJld2FyZENob2ljZXMsXG4gIGdldFZlaGljbGVEZWZCeUlkLFxufSBmcm9tICcuL2NhcmRzJztcbmltcG9ydCB7XG4gIEF0dGFja1R5cGUsXG4gIEJhdHRsZUxvZ0VudHJ5LFxuICBCb2FyZFNpZGUsXG4gIEJvYXJkVW5pdCxcbiAgQ2FyZERlZixcbiAgQ29tYmF0RXZlbnQsXG4gIENvbWJhdFRhcmdldEhpdCxcbiAgRHJhZnRTdGFnZSxcbiAgRmFjaW5nRGlyZWN0aW9uLFxuICBHYW1lU2NyZWVuLFxuICBIYW5kQ2FyZCxcbiAgSGVhbEVmZmVjdCxcbiAgTWF0Y2hSZXBvcnQsXG4gIFN0YWdlQ2xlYXJTdW1tYXJ5LFxuICBUdXJuUGhhc2UsXG4gIFVuaXRBdHRyaWJ1dGUsXG4gIFZlaGljbGVEZWYsXG4gIFZlaGljbGVJZCxcbn0gZnJvbSAnLi90eXBlcyc7XG5cbmV4cG9ydCBjb25zdCBDRU5URVJfQ0VMTCA9IDQ7XG5leHBvcnQgY29uc3QgTUFYX1RVUk5TID0gMTU7XG5leHBvcnQgY29uc3QgVkVISUNMRV9NQVhfSFAgPSBERUZBVUxUX1ZFSElDTEVfREVGLmhwO1xuZXhwb3J0IGNvbnN0IE1BWF9IQU5EX1NJWkUgPSA1O1xuZXhwb3J0IGNvbnN0IE1BWF9NQU5BX0NBUCA9IDg7XG5leHBvcnQgY29uc3QgU1RBR0VfQ0xFQVJfSEVBTCA9IDU7XG5leHBvcnQgY29uc3QgU1RBR0VfRU5FTVlfSFBfU1RFUCA9IDU7XG5cbmNvbnN0IEFMTF9GQUNJTkdTOiBGYWNpbmdEaXJlY3Rpb25bXSA9IFsnbm9ydGgnLCAnZWFzdCcsICdzb3V0aCcsICd3ZXN0J107XG5cbmxldCB1aWRDb3VudGVyID0gMTtcbmZ1bmN0aW9uIG5leHRVaWQocHJlZml4OiBzdHJpbmcpOiBzdHJpbmcge1xuICByZXR1cm4gYCR7cHJlZml4fV8ke3VpZENvdW50ZXIrK31gO1xufVxuXG5leHBvcnQgZnVuY3Rpb24gZ2V0T3J0aG9nb25hbE5laWdoYm9ycyhjZWxsSW5kZXg6IG51bWJlcik6IG51bWJlcltdIHtcbiAgY29uc3Qgcm93ID0gTWF0aC5mbG9vcihjZWxsSW5kZXggLyAzKTtcbiAgY29uc3QgY29sID0gY2VsbEluZGV4ICUgMztcbiAgY29uc3QgbmVpZ2hib3JzOiBudW1iZXJbXSA9IFtdO1xuICBjb25zdCBkaXJzID0gW1xuICAgIFstMSwgMF0sXG4gICAgWzEsIDBdLFxuICAgIFswLCAtMV0sXG4gICAgWzAsIDFdLFxuICBdO1xuICBmb3IgKGNvbnN0IFtkciwgZGNdIG9mIGRpcnMpIHtcbiAgICBjb25zdCBuciA9IHJvdyArIGRyO1xuICAgIGNvbnN0IG5jID0gY29sICsgZGM7XG4gICAgaWYgKG5yID49IDAgJiYgbnIgPCAzICYmIG5jID49IDAgJiYgbmMgPCAzKSB7XG4gICAgICBjb25zdCBpZHggPSBuciAqIDMgKyBuYztcbiAgICAgIGlmIChpZHggIT09IENFTlRFUl9DRUxMKSB7XG4gICAgICAgIG5laWdoYm9ycy5wdXNoKGlkeCk7XG4gICAgICB9XG4gICAgfVxuICB9XG4gIHJldHVybiBuZWlnaGJvcnM7XG59XG5cbmV4cG9ydCBmdW5jdGlvbiBjYW5IaXRUYXJnZXQoXG4gIGF0dGFja2VyVHlwZTogQXR0YWNrVHlwZSxcbiAgYXR0YWNrZXJBdHRyOiBVbml0QXR0cmlidXRlLFxuICB0YXJnZXRBdHRyOiBVbml0QXR0cmlidXRlXG4pOiBib29sZWFuIHtcbiAgLy8gR3JvdW5kIE1lbGVlIGNhbm5vdCBoaXQgQWlyIHVuaXRzXG4gIGlmIChhdHRhY2tlclR5cGUgPT09ICdtZWxlZScgJiYgYXR0YWNrZXJBdHRyID09PSAnZ3JvdW5kJyAmJiB0YXJnZXRBdHRyID09PSAnYWlyJykge1xuICAgIHJldHVybiBmYWxzZTtcbiAgfVxuICByZXR1cm4gdHJ1ZTtcbn1cblxuZXhwb3J0IGZ1bmN0aW9uIGNvbXB1dGVEYW1hZ2UoXG4gIGF0dGFja2VyOiBCb2FyZFVuaXQsXG4gIHRhcmdldDogQm9hcmRVbml0XG4pOiB7IGFtb3VudDogbnVtYmVyOyBib251c1RleHQ/OiBzdHJpbmcgfSB7XG4gIGxldCBkbWcgPSBhdHRhY2tlci5hdDtcbiAgY29uc3QgdGFnczogc3RyaW5nW10gPSBbXTtcblxuICAvLyBSYW5nZWQgZ2FpbnMgQW50aS1BaXIgYm9udXMgYWdhaW5zdCBBaXIgdW5pdHMgKGRlZmF1bHQgKzIsIG9yIHVuaXQtc3BlY2lmaWMgYW50aUFpckJvbnVzKVxuICBpZiAodGFyZ2V0LmF0dHJpYnV0ZSA9PT0gJ2FpcicpIHtcbiAgICBjb25zdCBhbnRpQWlyID1cbiAgICAgIGF0dGFja2VyLmFudGlBaXJCb251cyA/PyAoYXR0YWNrZXIuYXR0YWNrVHlwZSA9PT0gJ3JhbmdlZCcgPyAyIDogMCk7XG4gICAgaWYgKGFudGlBaXIgPiAwKSB7XG4gICAgICBkbWcgKz0gYW50aUFpcjtcbiAgICAgIHRhZ3MucHVzaChgXHU1QkZFXHU3QTdBKyR7YW50aUFpcn1gKTtcbiAgICB9XG4gIH1cblxuICAvLyBBbnRpLUdyb3VuZCBib251cyBhZ2FpbnN0IEdyb3VuZCB1bml0cyAvIEdyb3VuZCBWZWhpY2xlc1xuICBpZiAodGFyZ2V0LmF0dHJpYnV0ZSA9PT0gJ2dyb3VuZCcgJiYgYXR0YWNrZXIuYW50aUdyb3VuZEJvbnVzICYmIGF0dGFja2VyLmFudGlHcm91bmRCb251cyA+IDApIHtcbiAgICBkbWcgKz0gYXR0YWNrZXIuYW50aUdyb3VuZEJvbnVzO1xuICAgIHRhZ3MucHVzaChgXHU1QkZFXHU1NzMwKyR7YXR0YWNrZXIuYW50aUdyb3VuZEJvbnVzfWApO1xuICB9XG5cbiAgLy8gSGVhdnkgYXJtb3IgZGFtYWdlIHJlZHVjdGlvbiAobWluIDEgZGFtYWdlKSBcdTIwMTQgYnlwYXNzZWQgYnkgUGllcmNlIVxuICBpZiAodGFyZ2V0LmFybW9yICYmIHRhcmdldC5hcm1vciA+IDApIHtcbiAgICBpZiAoYXR0YWNrZXIucGllcmNlKSB7XG4gICAgICB0YWdzLnB1c2goJ1x1OENBQlx1OTAxQSEnKTtcbiAgICB9IGVsc2Uge1xuICAgICAgY29uc3QgcmVkdWNlZCA9IE1hdGgubWF4KDEsIGRtZyAtIHRhcmdldC5hcm1vcik7XG4gICAgICBpZiAocmVkdWNlZCA8IGRtZykge1xuICAgICAgICBkbWcgPSByZWR1Y2VkO1xuICAgICAgICB0YWdzLnB1c2goYFx1OTFDRFx1ODhDNS0ke3RhcmdldC5hcm1vcn1gKTtcbiAgICAgIH1cbiAgICB9XG4gIH1cblxuICByZXR1cm4geyBhbW91bnQ6IE1hdGgubWF4KDAsIGRtZyksIGJvbnVzVGV4dDogdGFncy5sZW5ndGggPiAwID8gdGFncy5qb2luKCcvJykgOiB1bmRlZmluZWQgfTtcbn1cblxuZXhwb3J0IGZ1bmN0aW9uIGdldEZhY2VzRm9yQ2VsbChjZWxsOiBudW1iZXIpOiBGYWNpbmdEaXJlY3Rpb25bXSB7XG4gIGNvbnN0IGZhY2VzOiBGYWNpbmdEaXJlY3Rpb25bXSA9IFtdO1xuICBmb3IgKGNvbnN0IGRpciBvZiBBTExfRkFDSU5HUykge1xuICAgIGlmIChGQUNJTkdfQ0VMTFNbZGlyXS5pbmNsdWRlcyhjZWxsKSkge1xuICAgICAgZmFjZXMucHVzaChkaXIpO1xuICAgIH1cbiAgfVxuICByZXR1cm4gZmFjZXM7XG59XG5cbmV4cG9ydCBpbnRlcmZhY2UgU3RhcnRNYXRjaE9wdGlvbnMge1xuICBndWFyYW50ZWVkT3BlbmluZ0hhbmQ/OiBDYXJkRGVmW107XG4gIHBsYXllclZlaGljbGU/OiBWZWhpY2xlRGVmO1xuICBlbmVteVZlaGljbGU/OiBWZWhpY2xlRGVmO1xuICBpc1F1aWNrU3RhcnQ/OiBib29sZWFuO1xufVxuXG5leHBvcnQgY2xhc3MgR2FtZUVuZ2luZSB7XG4gIHB1YmxpYyBzY3JlZW46IEdhbWVTY3JlZW4gPSAndGl0bGUnO1xuICBwdWJsaWMgcGhhc2U6IFR1cm5QaGFzZSA9ICdkZXBsb3knO1xuICBwdWJsaWMgc3RhZ2UgPSAxO1xuICBwdWJsaWMgc3RhZ2VzQ2xlYXJlZCA9IDA7XG4gIHB1YmxpYyB0dXJuID0gMTtcbiAgcHVibGljIHRvdGFsUnVuVHVybnMgPSAwO1xuICBwdWJsaWMgZW5lbWllc0RlZmVhdGVkID0gMDtcbiAgcHJpdmF0ZSBiYXNlTWF4TWFuYSA9IDM7XG4gIHB1YmxpYyBtYW5hID0gMztcbiAgcHVibGljIG1heE1hbmEgPSAzO1xuICBwdWJsaWMgcGxheWVyTmV4dFR1cm5Cb251c01hbmEgPSAwO1xuICBwdWJsaWMgc2NvcmUgPSAwO1xuICBwdWJsaWMgaXNRdWlja1N0YXJ0UnVuID0gZmFsc2U7XG5cbiAgcHVibGljIHBsYXllclZlaGljbGVEZWY6IFZlaGljbGVEZWYgPSBERUZBVUxUX1ZFSElDTEVfREVGO1xuICBwdWJsaWMgZW5lbXlWZWhpY2xlRGVmOiBWZWhpY2xlRGVmID0gREVGQVVMVF9WRUhJQ0xFX0RFRjtcblxuICBwdWJsaWMgcGxheWVyQm9hcmQ6IChCb2FyZFVuaXQgfCBudWxsKVtdID0gQXJyYXkoOSkuZmlsbChudWxsKTtcbiAgcHVibGljIGVuZW15Qm9hcmQ6IChCb2FyZFVuaXQgfCBudWxsKVtdID0gQXJyYXkoOSkuZmlsbChudWxsKTtcblxuICBwdWJsaWMgcGxheWVyRmFjaW5nOiBGYWNpbmdEaXJlY3Rpb24gfCBudWxsID0gbnVsbDtcbiAgcHVibGljIGVuZW15RmFjaW5nOiBGYWNpbmdEaXJlY3Rpb24gfCBudWxsID0gbnVsbDtcblxuICBwdWJsaWMgZ2V0IGN1cnJlbnRGYWNpbmcoKTogRmFjaW5nRGlyZWN0aW9uIHwgbnVsbCB7XG4gICAgcmV0dXJuIHRoaXMucGxheWVyRmFjaW5nO1xuICB9XG5cbiAgLy8gUGVyc2lzdGVudCBnYXVudGxldCBydW4gZGVjayAmIHJld2FyZCBzdGF0ZVxuICBwdWJsaWMgcnVuRGVjazogQ2FyZERlZltdID0gW107XG4gIHB1YmxpYyBhY3F1aXJlZFJld2FyZENhcmRzOiBzdHJpbmdbXSA9IFtdO1xuICBwdWJsaWMgc3RhZ2VDbGVhclN1bW1hcnk6IFN0YWdlQ2xlYXJTdW1tYXJ5IHwgbnVsbCA9IG51bGw7XG4gIHByaXZhdGUgY2FycmllZFBsYXllckhwOiBudW1iZXIgfCBudWxsID0gbnVsbDtcblxuICBwdWJsaWMgZGVjazogQ2FyZERlZltdID0gW107XG4gIHB1YmxpYyBoYW5kOiBIYW5kQ2FyZFtdID0gW107XG4gIHB1YmxpYyBzZWxlY3RlZEhhbmRJbmRleDogbnVtYmVyIHwgbnVsbCA9IG51bGw7XG4gIHB1YmxpYyBob3ZlcmVkUGxheWVyQ2VsbDogbnVtYmVyIHwgbnVsbCA9IG51bGw7XG5cbiAgcHVibGljIGxvZ3M6IEJhdHRsZUxvZ0VudHJ5W10gPSBbXTtcbiAgcHJpdmF0ZSBsb2dJZCA9IDE7XG5cbiAgLy8gUGVyLXR1cm4gdmVoaWNsZSBIUCB0cmFja2luZyBmb3IgZW5kLW9mLXR1cm4gc3VtbWFyeSBsb2dcbiAgcHJpdmF0ZSB0dXJuU3RhcnRQbGF5ZXJWZWhIcCA9IFZFSElDTEVfTUFYX0hQO1xuICBwcml2YXRlIHR1cm5TdGFydEVuZW15VmVoSHAgPSBWRUhJQ0xFX01BWF9IUDtcblxuICAvLyBEZWNpc2l2ZSBhdHRhY2sgdHJhY2tpbmcgJiBmaW5hbCByZXBvcnRcbiAgcHJpdmF0ZSBsYXN0RW5lbXlWZWhpY2xlSGl0ID0gJ1x1NEVBNFx1NjIyNlx1MzA2Qlx1MzA4OFx1MzA4Qlx1N0QyRlx1N0E0RFx1MzBDMFx1MzBFMVx1MzBGQ1x1MzBCOCc7XG4gIHByaXZhdGUgbGFzdFBsYXllclZlaGljbGVIaXQgPSAnXHU0RUE0XHU2MjI2XHUzMDZCXHUzMDg4XHUzMDhCXHU3RDJGXHU3QTREXHUzMEMwXHUzMEUxXHUzMEZDXHUzMEI4JztcbiAgcHVibGljIG1hdGNoUmVwb3J0OiBNYXRjaFJlcG9ydCB8IG51bGwgPSBudWxsO1xuXG4gIC8vIERyYWZ0IHN0YXRlXG4gIHB1YmxpYyBkcmFmdFN0YWdlOiBEcmFmdFN0YWdlID0gJ3ZlaGljbGUnO1xuICBwdWJsaWMgZHJhZnRSb3VuZCA9IDA7XG4gIHB1YmxpYyBkcmFmdE1heFJvdW5kcyA9IDM7XG4gIHB1YmxpYyBkcmFmdENob2ljZXM6IENhcmREZWZbXSA9IFtdO1xuICBwdWJsaWMgZHJhZnRCb251c0NhcmRzOiBDYXJkRGVmW10gPSBbXTtcbiAgcHVibGljIHNlbGVjdGVkRHJhZnRWZWhpY2xlOiBWZWhpY2xlRGVmID0gREVGQVVMVF9WRUhJQ0xFX0RFRjtcbiAgcHJpdmF0ZSBkcmFmdFNlZW5JZHMgPSBuZXcgU2V0PHN0cmluZz4oKTtcblxuICBjb25zdHJ1Y3RvcigpIHtcbiAgICB0aGlzLmluaXRCb2FyZHMoKTtcbiAgfVxuXG4gIHB1YmxpYyBnZXRFZmZlY3RpdmVDYXJkQ29zdChjYXJkOiBDYXJkRGVmLCBzaWRlOiBCb2FyZFNpZGUgPSAncGxheWVyJyk6IG51bWJlciB7XG4gICAgY29uc3QgdmVoID0gc2lkZSA9PT0gJ3BsYXllcicgPyB0aGlzLnBsYXllclZlaGljbGVEZWYgOiB0aGlzLmVuZW15VmVoaWNsZURlZjtcbiAgICByZXR1cm4gZ2V0RWZmZWN0aXZlQ2FyZENvc3RGb3JWZWhpY2xlKGNhcmQsIHZlaCk7XG4gIH1cblxuICBwdWJsaWMgZ2V0RWZmZWN0aXZlQ2FyZEF0KGNhcmQ6IENhcmREZWYsIHNpZGU6IEJvYXJkU2lkZSA9ICdwbGF5ZXInKTogbnVtYmVyIHtcbiAgICBjb25zdCB2ZWggPSBzaWRlID09PSAncGxheWVyJyA/IHRoaXMucGxheWVyVmVoaWNsZURlZiA6IHRoaXMuZW5lbXlWZWhpY2xlRGVmO1xuICAgIHJldHVybiBnZXRFZmZlY3RpdmVDYXJkQXRGb3JWZWhpY2xlKGNhcmQsIHZlaCk7XG4gIH1cblxuICBwdWJsaWMgZ2V0RGlzbWlzc0hwQ29zdCgpOiBudW1iZXIge1xuICAgIHJldHVybiB0aGlzLnBsYXllclZlaGljbGVEZWYuZGlzbWlzc0hwQ29zdCA/PyAxO1xuICB9XG5cbiAgcHVibGljIGdldERlY2tSZW1haW5pbmdDb3VudCgpOiBudW1iZXIge1xuICAgIHJldHVybiB0aGlzLmRlY2subGVuZ3RoO1xuICB9XG5cbiAgcHVibGljIGdldERlY2tUb3RhbENvdW50KCk6IG51bWJlciB7XG4gICAgcmV0dXJuIHRoaXMucnVuRGVjay5sZW5ndGg7XG4gIH1cblxuICBwcml2YXRlIGdldEVuZW15VmVoaWNsZVNjYWxlZE1heEhwKCk6IG51bWJlciB7XG4gICAgcmV0dXJuIHRoaXMuZW5lbXlWZWhpY2xlRGVmLmhwICsgTWF0aC5tYXgoMCwgdGhpcy5zdGFnZSAtIDEpICogU1RBR0VfRU5FTVlfSFBfU1RFUDtcbiAgfVxuXG4gIHByaXZhdGUgaW5pdEJvYXJkcygpOiB2b2lkIHtcbiAgICB0aGlzLnBsYXllckJvYXJkID0gQXJyYXkoOSkuZmlsbChudWxsKTtcbiAgICB0aGlzLmVuZW15Qm9hcmQgPSBBcnJheSg5KS5maWxsKG51bGwpO1xuXG4gICAgY29uc3QgcERlZiA9IGJ1aWxkVmVoaWNsZUNhcmREZWYodGhpcy5wbGF5ZXJWZWhpY2xlRGVmLCAncGxheWVyJyk7XG4gICAgY29uc3QgZURlZiA9IGJ1aWxkVmVoaWNsZUNhcmREZWYodGhpcy5lbmVteVZlaGljbGVEZWYsICdlbmVteScpO1xuICAgIGNvbnN0IHBNYXhIcCA9IHRoaXMucGxheWVyVmVoaWNsZURlZi5ocDtcbiAgICBjb25zdCBwU3RhcnRIcCA9XG4gICAgICB0aGlzLmNhcnJpZWRQbGF5ZXJIcCAhPT0gbnVsbFxuICAgICAgICA/IE1hdGgubWF4KDEsIE1hdGgubWluKHBNYXhIcCwgdGhpcy5jYXJyaWVkUGxheWVySHApKVxuICAgICAgICA6IHBNYXhIcDtcbiAgICBjb25zdCBlTWF4SHAgPSB0aGlzLmdldEVuZW15VmVoaWNsZVNjYWxlZE1heEhwKCk7XG5cbiAgICAvLyBTdXBwb3J0IEFsdGFyIGtlZXBzIEFUIDAgZXZlbiBvbiBoaWdoZXIgc3RhZ2VzXG4gICAgY29uc3QgZW5lbXlWZWhBdCA9XG4gICAgICB0aGlzLmVuZW15VmVoaWNsZURlZi5hdCA9PT0gMFxuICAgICAgICA/IDBcbiAgICAgICAgOiB0aGlzLmVuZW15VmVoaWNsZURlZi5hdCArICh0aGlzLnN0YWdlID49IDQgPyAxIDogMCk7XG5cbiAgICB0aGlzLnBsYXllckJvYXJkW0NFTlRFUl9DRUxMXSA9IHtcbiAgICAgIHVpZDogbmV4dFVpZCgncF92ZWgnKSxcbiAgICAgIGRlZjogcERlZixcbiAgICAgIHNpZGU6ICdwbGF5ZXInLFxuICAgICAgaXNWZWhpY2xlOiB0cnVlLFxuICAgICAgdmVoaWNsZUlkOiB0aGlzLnBsYXllclZlaGljbGVEZWYuaWQsXG4gICAgICB2ZWhpY2xlRGVmOiB0aGlzLnBsYXllclZlaGljbGVEZWYsXG4gICAgICBjZWxsSW5kZXg6IENFTlRFUl9DRUxMLFxuICAgICAgaHA6IHBTdGFydEhwLFxuICAgICAgbWF4SHA6IHBNYXhIcCxcbiAgICAgIGF0OiB0aGlzLnBsYXllclZlaGljbGVEZWYuYXQsXG4gICAgICBhcm1vcjogdGhpcy5wbGF5ZXJWZWhpY2xlRGVmLmFybW9yLFxuICAgICAgZmlyc3RTdHJpa2U6IHRoaXMucGxheWVyVmVoaWNsZURlZi5maXJzdFN0cmlrZSxcbiAgICAgIGF0dGFja1R5cGU6IHBEZWYuYXR0YWNrVHlwZSxcbiAgICAgIGF0dGFja1JhbmdlOiBwRGVmLmF0dGFja1JhbmdlLFxuICAgICAgYXR0cmlidXRlOiBwRGVmLmF0dHJpYnV0ZSxcbiAgICB9O1xuXG4gICAgdGhpcy5lbmVteUJvYXJkW0NFTlRFUl9DRUxMXSA9IHtcbiAgICAgIHVpZDogbmV4dFVpZCgnZV92ZWgnKSxcbiAgICAgIGRlZjogeyAuLi5lRGVmLCBocDogZU1heEhwLCBhdDogZW5lbXlWZWhBdCB9LFxuICAgICAgc2lkZTogJ2VuZW15JyxcbiAgICAgIGlzVmVoaWNsZTogdHJ1ZSxcbiAgICAgIHZlaGljbGVJZDogdGhpcy5lbmVteVZlaGljbGVEZWYuaWQsXG4gICAgICB2ZWhpY2xlRGVmOiB0aGlzLmVuZW15VmVoaWNsZURlZixcbiAgICAgIGNlbGxJbmRleDogQ0VOVEVSX0NFTEwsXG4gICAgICBocDogZU1heEhwLFxuICAgICAgbWF4SHA6IGVNYXhIcCxcbiAgICAgIGF0OiBlbmVteVZlaEF0LFxuICAgICAgYXJtb3I6IHRoaXMuZW5lbXlWZWhpY2xlRGVmLmFybW9yLFxuICAgICAgZmlyc3RTdHJpa2U6IHRoaXMuZW5lbXlWZWhpY2xlRGVmLmZpcnN0U3RyaWtlLFxuICAgICAgYXR0YWNrVHlwZTogZURlZi5hdHRhY2tUeXBlLFxuICAgICAgYXR0YWNrUmFuZ2U6IGVEZWYuYXR0YWNrUmFuZ2UsXG4gICAgICBhdHRyaWJ1dGU6IGVEZWYuYXR0cmlidXRlLFxuICAgIH07XG4gIH1cblxuICBwdWJsaWMgc3luY0JvYXJkQXVyYXMoc2lkZTogQm9hcmRTaWRlKTogdm9pZCB7XG4gICAgY29uc3QgYm9hcmQgPSB0aGlzLmdldEJvYXJkKHNpZGUpO1xuICAgIGNvbnN0IHZlaCA9IHNpZGUgPT09ICdwbGF5ZXInID8gdGhpcy5wbGF5ZXJWZWhpY2xlRGVmIDogdGhpcy5lbmVteVZlaGljbGVEZWY7XG5cbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IDk7IGkrKykge1xuICAgICAgaWYgKGkgPT09IENFTlRFUl9DRUxMKSBjb250aW51ZTtcbiAgICAgIGNvbnN0IHVuaXQgPSBib2FyZFtpXTtcbiAgICAgIGlmICghdW5pdCB8fCB1bml0LmlzVmVoaWNsZSkgY29udGludWU7XG5cbiAgICAgIGxldCBhdXJhQXQgPSAwO1xuICAgICAgZm9yIChjb25zdCBuSWR4IG9mIGdldE9ydGhvZ29uYWxOZWlnaGJvcnMoaSkpIHtcbiAgICAgICAgY29uc3QgbmVpZ2hib3IgPSBib2FyZFtuSWR4XTtcbiAgICAgICAgaWYgKG5laWdoYm9yICYmICFuZWlnaGJvci5pc1ZlaGljbGUgJiYgbmVpZ2hib3IuaHAgPiAwICYmIG5laWdoYm9yLmFkamFjZW50QnVmZj8uYXQpIHtcbiAgICAgICAgICBhdXJhQXQgKz0gbmVpZ2hib3IuYWRqYWNlbnRCdWZmLmF0O1xuICAgICAgICB9XG4gICAgICB9XG5cbiAgICAgIGNvbnN0IHZlaGljbGVBZGp1c3RlZEF0ID0gZ2V0RWZmZWN0aXZlQ2FyZEF0Rm9yVmVoaWNsZSh1bml0LmRlZiwgdmVoKTtcbiAgICAgIHVuaXQuYmFzZUF0ID0gdW5pdC5kZWYuYXQ7XG4gICAgICB1bml0LmF0ID0gTWF0aC5tYXgoMSwgdmVoaWNsZUFkanVzdGVkQXQgKyAodW5pdC5wZXJtYW5lbnRBdEJvbnVzID8/IDApICsgYXVyYUF0KTtcbiAgICB9XG4gIH1cblxuICBwdWJsaWMgZ2V0Qm9hcmQoc2lkZTogQm9hcmRTaWRlKTogKEJvYXJkVW5pdCB8IG51bGwpW10ge1xuICAgIHJldHVybiBzaWRlID09PSAncGxheWVyJyA/IHRoaXMucGxheWVyQm9hcmQgOiB0aGlzLmVuZW15Qm9hcmQ7XG4gIH1cblxuICBwdWJsaWMgZ2V0T3Bwb3NpdGVTaWRlKHNpZGU6IEJvYXJkU2lkZSk6IEJvYXJkU2lkZSB7XG4gICAgcmV0dXJuIHNpZGUgPT09ICdwbGF5ZXInID8gJ2VuZW15JyA6ICdwbGF5ZXInO1xuICB9XG5cbiAgcHVibGljIGdldFBsYXllclZlaGljbGVIcCgpOiBudW1iZXIge1xuICAgIHJldHVybiB0aGlzLnBsYXllckJvYXJkW0NFTlRFUl9DRUxMXT8uaHAgPz8gMDtcbiAgfVxuXG4gIHB1YmxpYyBnZXRQbGF5ZXJWZWhpY2xlTWF4SHAoKTogbnVtYmVyIHtcbiAgICByZXR1cm4gdGhpcy5wbGF5ZXJCb2FyZFtDRU5URVJfQ0VMTF0/Lm1heEhwID8/IHRoaXMucGxheWVyVmVoaWNsZURlZi5ocDtcbiAgfVxuXG4gIHB1YmxpYyBnZXRFbmVteVZlaGljbGVIcCgpOiBudW1iZXIge1xuICAgIHJldHVybiB0aGlzLmVuZW15Qm9hcmRbQ0VOVEVSX0NFTExdPy5ocCA/PyAwO1xuICB9XG5cbiAgcHVibGljIGdldEVuZW15VmVoaWNsZU1heEhwKCk6IG51bWJlciB7XG4gICAgcmV0dXJuIHRoaXMuZW5lbXlCb2FyZFtDRU5URVJfQ0VMTF0/Lm1heEhwID8/IHRoaXMuZ2V0RW5lbXlWZWhpY2xlU2NhbGVkTWF4SHAoKTtcbiAgfVxuXG4gIHB1YmxpYyBhZGRMb2codGV4dDogc3RyaW5nLCBraW5kOiBCYXR0bGVMb2dFbnRyeVsna2luZCddID0gJ2luZm8nKTogdm9pZCB7XG4gICAgdGhpcy5sb2dzLnVuc2hpZnQoe1xuICAgICAgaWQ6IHRoaXMubG9nSWQrKyxcbiAgICAgIHN0YWdlOiB0aGlzLnN0YWdlLFxuICAgICAgdHVybjogdGhpcy50dXJuLFxuICAgICAgdGV4dCxcbiAgICAgIGtpbmQsXG4gICAgfSk7XG4gICAgaWYgKHRoaXMubG9ncy5sZW5ndGggPiA2MDApIHtcbiAgICAgIHRoaXMubG9ncy5sZW5ndGggPSA2MDA7XG4gICAgfVxuICB9XG5cbiAgcHVibGljIHN0YXJ0RHJhZnQoKTogdm9pZCB7XG4gICAgdGhpcy5zY3JlZW4gPSAnZHJhZnQnO1xuICAgIHRoaXMuZHJhZnRTdGFnZSA9ICd2ZWhpY2xlJztcbiAgICB0aGlzLmRyYWZ0Um91bmQgPSAwO1xuICAgIHRoaXMuZHJhZnRCb251c0NhcmRzID0gW107XG4gICAgdGhpcy5kcmFmdENob2ljZXMgPSBbXTtcbiAgICB0aGlzLmRyYWZ0U2Vlbklkcy5jbGVhcigpO1xuICB9XG5cbiAgcHVibGljIHBpY2tEcmFmdFZlaGljbGUodmVoaWNsZUlkOiBWZWhpY2xlSWQpOiB2b2lkIHtcbiAgICBpZiAodGhpcy5zY3JlZW4gIT09ICdkcmFmdCcgfHwgdGhpcy5kcmFmdFN0YWdlICE9PSAndmVoaWNsZScpIHJldHVybjtcbiAgICB0aGlzLnNlbGVjdGVkRHJhZnRWZWhpY2xlID0gZ2V0VmVoaWNsZURlZkJ5SWQodmVoaWNsZUlkKTtcbiAgICB0aGlzLmRyYWZ0U3RhZ2UgPSAnY2FyZHMnO1xuICAgIHRoaXMuZHJhZnRSb3VuZCA9IDE7XG4gICAgdGhpcy5kcmFmdENob2ljZXMgPSBnZXREcmFmdENob2ljZXModGhpcy5kcmFmdFNlZW5JZHMpO1xuICAgIHRoaXMuZHJhZnRDaG9pY2VzLmZvckVhY2goKGMpID0+IHRoaXMuZHJhZnRTZWVuSWRzLmFkZChjLmlkKSk7XG4gIH1cblxuICBwdWJsaWMgcGlja0RyYWZ0Q2FyZChpbmRleDogbnVtYmVyKTogYm9vbGVhbiB7XG4gICAgaWYgKHRoaXMuc2NyZWVuICE9PSAnZHJhZnQnIHx8IHRoaXMuZHJhZnRTdGFnZSAhPT0gJ2NhcmRzJykgcmV0dXJuIGZhbHNlO1xuICAgIGNvbnN0IGNhcmQgPSB0aGlzLmRyYWZ0Q2hvaWNlc1tpbmRleF07XG4gICAgaWYgKCFjYXJkKSByZXR1cm4gZmFsc2U7XG4gICAgdGhpcy5kcmFmdEJvbnVzQ2FyZHMucHVzaChjYXJkKTtcbiAgICBpZiAodGhpcy5kcmFmdFJvdW5kID49IHRoaXMuZHJhZnRNYXhSb3VuZHMpIHtcbiAgICAgIHRoaXMuc3RhcnRNYXRjaChbXSwge1xuICAgICAgICBndWFyYW50ZWVkT3BlbmluZ0hhbmQ6IFsuLi50aGlzLmRyYWZ0Qm9udXNDYXJkc10sXG4gICAgICAgIHBsYXllclZlaGljbGU6IHRoaXMuc2VsZWN0ZWREcmFmdFZlaGljbGUsXG4gICAgICAgIGVuZW15VmVoaWNsZTogZ2V0UmFuZG9tVmVoaWNsZURlZigpLFxuICAgICAgICBpc1F1aWNrU3RhcnQ6IGZhbHNlLFxuICAgICAgfSk7XG4gICAgICByZXR1cm4gdHJ1ZTtcbiAgICB9XG4gICAgdGhpcy5kcmFmdFJvdW5kICs9IDE7XG4gICAgdGhpcy5kcmFmdENob2ljZXMgPSBnZXREcmFmdENob2ljZXModGhpcy5kcmFmdFNlZW5JZHMpO1xuICAgIHRoaXMuZHJhZnRDaG9pY2VzLmZvckVhY2goKGMpID0+IHRoaXMuZHJhZnRTZWVuSWRzLmFkZChjLmlkKSk7XG4gICAgcmV0dXJuIGZhbHNlO1xuICB9XG5cbiAgcHVibGljIGdldFNpZGVNYXhNYW5hQ2FwKHNpZGU6IEJvYXJkU2lkZSk6IG51bWJlciB7XG4gICAgY29uc3QgdmVoID0gc2lkZSA9PT0gJ3BsYXllcicgPyB0aGlzLnBsYXllclZlaGljbGVEZWYgOiB0aGlzLmVuZW15VmVoaWNsZURlZjtcbiAgICByZXR1cm4gTUFYX01BTkFfQ0FQICsgKHZlaC5tYXhDb3N0RGVsdGEgPz8gMCk7XG4gIH1cblxuICBwcml2YXRlIGdldFNpZGVNYXhNYW5hKHNpZGU6IEJvYXJkU2lkZSk6IG51bWJlciB7XG4gICAgY29uc3QgdmVoID0gc2lkZSA9PT0gJ3BsYXllcicgPyB0aGlzLnBsYXllclZlaGljbGVEZWYgOiB0aGlzLmVuZW15VmVoaWNsZURlZjtcbiAgICBjb25zdCBzdGFydERlbHRhID0gdmVoLnN0YXJ0Q29zdERlbHRhID8/IDA7XG4gICAgY29uc3QgY2FwID0gdGhpcy5nZXRTaWRlTWF4TWFuYUNhcChzaWRlKTtcbiAgICByZXR1cm4gTWF0aC5taW4oY2FwLCB0aGlzLmJhc2VNYXhNYW5hICsgc3RhcnREZWx0YSk7XG4gIH1cblxuICBwdWJsaWMgc3RhcnRNYXRjaChib251c0NhcmRzOiBDYXJkRGVmW10gPSBbXSwgb3B0aW9uczogU3RhcnRNYXRjaE9wdGlvbnMgPSB7fSk6IHZvaWQge1xuICAgIHRoaXMuc3RhZ2UgPSAxO1xuICAgIHRoaXMuc3RhZ2VzQ2xlYXJlZCA9IDA7XG4gICAgdGhpcy50b3RhbFJ1blR1cm5zID0gMDtcbiAgICB0aGlzLmVuZW1pZXNEZWZlYXRlZCA9IDA7XG4gICAgdGhpcy5zY29yZSA9IDA7XG4gICAgdGhpcy5sb2dzID0gW107XG4gICAgdGhpcy5sb2dJZCA9IDE7XG4gICAgdGhpcy5tYXRjaFJlcG9ydCA9IG51bGw7XG4gICAgdGhpcy5zdGFnZUNsZWFyU3VtbWFyeSA9IG51bGw7XG4gICAgdGhpcy5hY3F1aXJlZFJld2FyZENhcmRzID0gW107XG4gICAgdGhpcy5jYXJyaWVkUGxheWVySHAgPSBudWxsO1xuICAgIHRoaXMucGxheWVyTmV4dFR1cm5Cb251c01hbmEgPSAwO1xuXG4gICAgY29uc3QgaXNRdWljayA9XG4gICAgICBvcHRpb25zLmlzUXVpY2tTdGFydCA/P1xuICAgICAgKCEob3B0aW9ucy5ndWFyYW50ZWVkT3BlbmluZ0hhbmQgJiYgb3B0aW9ucy5ndWFyYW50ZWVkT3BlbmluZ0hhbmQubGVuZ3RoID4gMCkgJiZcbiAgICAgICAgIW9wdGlvbnMucGxheWVyVmVoaWNsZSk7XG4gICAgdGhpcy5pc1F1aWNrU3RhcnRSdW4gPSBpc1F1aWNrO1xuXG4gICAgLy8gUXVpY2sgU3RhcnQgdXNlcyBzdGFuZGFyZCBcdTZDNEVcdTc1MjhcdTMwRDNcdTMwRkNcdTMwQUZcdTMwRUIgKEFUIDIgLyBIUCAyNSAvIG5vIGFiaWxpdHkpIGZvciBib3RoIHNpZGVzO1xuICAgIC8vIHRoZSA1IHNwZWNpYWwgdmVoaWNsZXMgYXJlIGV4Y2x1c2l2ZSB0byBEcmFmdCBNb2RlLlxuICAgIHRoaXMucGxheWVyVmVoaWNsZURlZiA9IG9wdGlvbnMucGxheWVyVmVoaWNsZSA/PyAoaXNRdWljayA/IERFRkFVTFRfVkVISUNMRV9ERUYgOiBnZXRSYW5kb21WZWhpY2xlRGVmKCkpO1xuICAgIHRoaXMuZW5lbXlWZWhpY2xlRGVmID0gb3B0aW9ucy5lbmVteVZlaGljbGUgPz8gKGlzUXVpY2sgPyBERUZBVUxUX1ZFSElDTEVfREVGIDogZ2V0UmFuZG9tVmVoaWNsZURlZigpKTtcblxuICAgIC8vIFF1aWNrIFN0YXJ0OiBCYXNlIDEyIGNhcmRzOyBEcmFmdCBNb2RlOiBCYXNlIDEyIGNhcmRzICsgMyBkcmFmdGVkIGNhcmRzID0gMTUgY2FyZHNcbiAgICBjb25zdCBiYXNlMTIgPSBidWlsZFN0YXJ0ZXJEZWNrKCk7XG4gICAgbGV0IGV4dHJhQ2FyZHM6IENhcmREZWZbXSA9IFtdO1xuICAgIGlmIChvcHRpb25zLmd1YXJhbnRlZWRPcGVuaW5nSGFuZCAmJiBvcHRpb25zLmd1YXJhbnRlZWRPcGVuaW5nSGFuZC5sZW5ndGggPiAwKSB7XG4gICAgICBleHRyYUNhcmRzID0gWy4uLm9wdGlvbnMuZ3VhcmFudGVlZE9wZW5pbmdIYW5kXTtcbiAgICB9IGVsc2UgaWYgKGJvbnVzQ2FyZHMubGVuZ3RoID4gMCkge1xuICAgICAgZXh0cmFDYXJkcyA9IFsuLi5ib251c0NhcmRzXTtcbiAgICB9XG5cbiAgICB0aGlzLnJ1bkRlY2sgPSBbLi4uYmFzZTEyLCAuLi5leHRyYUNhcmRzXTtcbiAgICB0aGlzLnNldHVwU3RhZ2VCYXR0bGUob3B0aW9ucy5ndWFyYW50ZWVkT3BlbmluZ0hhbmQpO1xuICB9XG5cbiAgcHJpdmF0ZSBzZXR1cFN0YWdlQmF0dGxlKGd1YXJhbnRlZWRPcGVuaW5nSGFuZD86IENhcmREZWZbXSwgbmV3bHlBY3F1aXJlZENhcmQ/OiBDYXJkRGVmKTogdm9pZCB7XG4gICAgdGhpcy5zY3JlZW4gPSAncGxheWluZyc7XG4gICAgdGhpcy5waGFzZSA9ICdkZXBsb3knO1xuICAgIHRoaXMudHVybiA9IDE7XG4gICAgdGhpcy5iYXNlTWF4TWFuYSA9IDM7XG4gICAgdGhpcy5wbGF5ZXJOZXh0VHVybkJvbnVzTWFuYSA9IDA7XG4gICAgdGhpcy5zZWxlY3RlZEhhbmRJbmRleCA9IG51bGw7XG4gICAgdGhpcy5ob3ZlcmVkUGxheWVyQ2VsbCA9IG51bGw7XG4gICAgdGhpcy5wbGF5ZXJGYWNpbmcgPSBudWxsO1xuICAgIHRoaXMuZW5lbXlGYWNpbmcgPSBudWxsO1xuICAgIHRoaXMuc3RhZ2VDbGVhclN1bW1hcnkgPSBudWxsO1xuICAgIHRoaXMubGFzdEVuZW15VmVoaWNsZUhpdCA9ICdcdTRFQTRcdTYyMjZcdTMwNkJcdTMwODhcdTMwOEJcdTdEMkZcdTdBNERcdTMwQzBcdTMwRTFcdTMwRkNcdTMwQjgnO1xuICAgIHRoaXMubGFzdFBsYXllclZlaGljbGVIaXQgPSAnXHU0RUE0XHU2MjI2XHUzMDZCXHUzMDg4XHUzMDhCXHU3RDJGXHU3QTREXHUzMEMwXHUzMEUxXHUzMEZDXHUzMEI4JztcblxuICAgIHRoaXMubWF4TWFuYSA9IHRoaXMuZ2V0U2lkZU1heE1hbmEoJ3BsYXllcicpO1xuICAgIHRoaXMubWFuYSA9IHRoaXMubWF4TWFuYTtcblxuICAgIHRoaXMuaW5pdEJvYXJkcygpO1xuICAgIHRoaXMudHVyblN0YXJ0UGxheWVyVmVoSHAgPSB0aGlzLmdldFBsYXllclZlaGljbGVIcCgpO1xuICAgIHRoaXMudHVyblN0YXJ0RW5lbXlWZWhIcCA9IHRoaXMuZ2V0RW5lbXlWZWhpY2xlSHAoKTtcblxuICAgIGNvbnN0IHN0YXJ0ZXJQb29sID0gWy4uLnRoaXMucnVuRGVja107XG4gICAgdGhpcy5oYW5kID0gW107XG5cbiAgICBpZiAoZ3VhcmFudGVlZE9wZW5pbmdIYW5kICYmIGd1YXJhbnRlZWRPcGVuaW5nSGFuZC5sZW5ndGggPiAwKSB7XG4gICAgICBjb25zdCByZW1haW5pbmdQb29sID0gWy4uLnN0YXJ0ZXJQb29sXTtcbiAgICAgIGZvciAoY29uc3QgZHJhZnRlZCBvZiBndWFyYW50ZWVkT3BlbmluZ0hhbmQpIHtcbiAgICAgICAgdGhpcy5oYW5kLnB1c2goeyB1aWQ6IG5leHRVaWQoJ2hhbmQnKSwgZGVmOiBkcmFmdGVkLCBmcm9tRHJhZnQ6IHRydWUgfSk7XG4gICAgICAgIGNvbnN0IHJlbUlkeCA9IHJlbWFpbmluZ1Bvb2wuZmluZEluZGV4KChjKSA9PiBjLmlkID09PSBkcmFmdGVkLmlkKTtcbiAgICAgICAgaWYgKHJlbUlkeCAhPT0gLTEpIHtcbiAgICAgICAgICByZW1haW5pbmdQb29sLnNwbGljZShyZW1JZHgsIDEpO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgICB0aGlzLmRlY2sgPSB0aGlzLnNodWZmbGUocmVtYWluaW5nUG9vbCk7XG5cbiAgICAgIGNvbnN0IGhhc0xvd0Nvc3QgPSB0aGlzLmhhbmQuc29tZSgoaCkgPT4gdGhpcy5nZXRFZmZlY3RpdmVDYXJkQ29zdChoLmRlZiwgJ3BsYXllcicpIDw9IDIpO1xuICAgICAgaWYgKCFoYXNMb3dDb3N0KSB7XG4gICAgICAgIGNvbnN0IGxvd0lkeCA9IHRoaXMuZGVjay5maW5kSW5kZXgoKGMpID0+IHRoaXMuZ2V0RWZmZWN0aXZlQ2FyZENvc3QoYywgJ3BsYXllcicpIDw9IDIpO1xuICAgICAgICBpZiAobG93SWR4ICE9PSAtMSkge1xuICAgICAgICAgIGNvbnN0IFtjYXJkXSA9IHRoaXMuZGVjay5zcGxpY2UobG93SWR4LCAxKTtcbiAgICAgICAgICB0aGlzLmhhbmQucHVzaCh7IHVpZDogbmV4dFVpZCgnaGFuZCcpLCBkZWY6IGNhcmQgfSk7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICAgIGlmICh0aGlzLmhhbmQubGVuZ3RoIDwgNCkge1xuICAgICAgICB0aGlzLmRyYXdDYXJkcyg0IC0gdGhpcy5oYW5kLmxlbmd0aCk7XG4gICAgICB9XG4gICAgfSBlbHNlIHtcbiAgICAgIGNvbnN0IHJlbWFpbmluZ1Bvb2wgPSBbLi4uc3RhcnRlclBvb2xdO1xuICAgICAgaWYgKG5ld2x5QWNxdWlyZWRDYXJkKSB7XG4gICAgICAgIGNvbnN0IGlkeCA9IHJlbWFpbmluZ1Bvb2wuZmluZEluZGV4KChjKSA9PiBjLmlkID09PSBuZXdseUFjcXVpcmVkQ2FyZC5pZCk7XG4gICAgICAgIGlmIChpZHggIT09IC0xKSByZW1haW5pbmdQb29sLnNwbGljZShpZHgsIDEpO1xuICAgICAgICB0aGlzLmhhbmQucHVzaCh7IHVpZDogbmV4dFVpZCgnaGFuZCcpLCBkZWY6IG5ld2x5QWNxdWlyZWRDYXJkLCBmcm9tUmV3YXJkOiB0cnVlIH0pO1xuICAgICAgfVxuICAgICAgdGhpcy5kZWNrID0gdGhpcy5zaHVmZmxlKHJlbWFpbmluZ1Bvb2wpO1xuICAgICAgY29uc3QgbG93TmVlZGVkID0gTWF0aC5tYXgoXG4gICAgICAgIDAsXG4gICAgICAgIDIgLSB0aGlzLmhhbmQuZmlsdGVyKChoKSA9PiB0aGlzLmdldEVmZmVjdGl2ZUNhcmRDb3N0KGguZGVmLCAncGxheWVyJykgPD0gMikubGVuZ3RoXG4gICAgICApO1xuICAgICAgZm9yIChsZXQgayA9IDA7IGsgPCBsb3dOZWVkZWQ7IGsrKykge1xuICAgICAgICBjb25zdCBwaWNrSWR4ID0gdGhpcy5kZWNrLmZpbmRJbmRleCgoYykgPT4gdGhpcy5nZXRFZmZlY3RpdmVDYXJkQ29zdChjLCAncGxheWVyJykgPD0gMik7XG4gICAgICAgIGlmIChwaWNrSWR4ICE9PSAtMSkge1xuICAgICAgICAgIGNvbnN0IFtjYXJkXSA9IHRoaXMuZGVjay5zcGxpY2UocGlja0lkeCwgMSk7XG4gICAgICAgICAgdGhpcy5oYW5kLnB1c2goeyB1aWQ6IG5leHRVaWQoJ2hhbmQnKSwgZGVmOiBjYXJkIH0pO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgICBpZiAodGhpcy5oYW5kLmxlbmd0aCA8IDQpIHtcbiAgICAgICAgdGhpcy5kcmF3Q2FyZHMoNCAtIHRoaXMuaGFuZC5sZW5ndGgpO1xuICAgICAgfVxuICAgIH1cblxuICAgIC8vIFNlZWQgc3RhcnRlciBlbmVteSBkZWZlbmRlcnMgb24gZGlmZmVyZW50IGZhY2VzIChzY2FsZXMgd2l0aCBzdGFnZSlcbiAgICBjb25zdCBjcHVQb29sID0gZ2V0Q3B1UG9vbEZvclN0YWdlKHRoaXMuc3RhZ2UpO1xuICAgIGNvbnN0IHN0YXJ0ZXJNYXhDb3N0ID0gdGhpcy5zdGFnZSA8PSAxID8gMiA6IHRoaXMuc3RhZ2UgPT09IDIgPyAzIDogNDtcbiAgICBjb25zdCBzdGFydGVyQ291bnQgPSB0aGlzLnN0YWdlID49IDQgPyAzIDogMjtcbiAgICBjb25zdCBzdGFydGVyQ2VsbHMgPSB0aGlzLnNodWZmbGUoWzAsIDEsIDIsIDMsIDUsIDYsIDcsIDhdKS5zbGljZSgwLCBzdGFydGVyQ291bnQpO1xuICAgIGNvbnN0IGVsaWdpYmxlU3RhcnRlcnMgPSB0aGlzLnNodWZmbGUoXG4gICAgICBjcHVQb29sLmZpbHRlcigoYykgPT4gdGhpcy5nZXRFZmZlY3RpdmVDYXJkQ29zdChjLCAnZW5lbXknKSA8PSBzdGFydGVyTWF4Q29zdClcbiAgICApO1xuICAgIHN0YXJ0ZXJDZWxscy5mb3JFYWNoKChjZWxsLCBpKSA9PiB7XG4gICAgICBjb25zdCBkZWYgPSBlbGlnaWJsZVN0YXJ0ZXJzW2kgJSBNYXRoLm1heCgxLCBlbGlnaWJsZVN0YXJ0ZXJzLmxlbmd0aCldID8/IGNwdVBvb2xbMF07XG4gICAgICB0aGlzLmVuZW15Qm9hcmRbY2VsbF0gPSB0aGlzLmNyZWF0ZVVuaXRGcm9tRGVmKGRlZiwgJ2VuZW15JywgY2VsbCwgZmFsc2UpO1xuICAgIH0pO1xuICAgIHRoaXMuc3luY0JvYXJkQXVyYXMoJ2VuZW15Jyk7XG5cbiAgICBjb25zdCBlTWF4SHAgPSB0aGlzLmdldEVuZW15VmVoaWNsZU1heEhwKCk7XG4gICAgY29uc3QgZW5lbXlUaWVyTm90ZSA9XG4gICAgICB0aGlzLnN0YWdlIDw9IDFcbiAgICAgICAgPyAnJ1xuICAgICAgICA6IHRoaXMuc3RhZ2UgPT09IDJcbiAgICAgICAgPyAnXHUzMDEwXHUzMEIzXHUzMEI5XHUzMEM4Nlx1NUYzN1x1NjU3NVx1ODlFM1x1Nzk4MVx1MzAxMSdcbiAgICAgICAgOiB0aGlzLnN0YWdlID09PSAzXG4gICAgICAgID8gJ1x1MzAxMFx1MzBCM1x1MzBCOVx1MzBDODdcdTVGMzdcdTY1NzVcdTg5RTNcdTc5ODFcdTMwMTEnXG4gICAgICAgIDogJ1x1MzAxMFx1MzBCM1x1MzBCOVx1MzBDODhcdTc5NUVcdThBNzFcdTdEMUFcdTg5RTNcdTc5ODFcdTMwMTEnO1xuXG4gICAgdGhpcy5hZGRMb2coXG4gICAgICBgXHUyNTUwXHUyNTUwXHUyNTUwIFNUQUdFICR7dGhpcy5zdGFnZX0gXHU5NThCXHU2MjI2XHVGRjAxJHtlbmVteVRpZXJOb3RlfSBcdTgxRUFcdThFQ0RcdTMwMTAke3RoaXMucGxheWVyVmVoaWNsZURlZi5uYW1lfSBIUCAke3RoaXMuZ2V0UGxheWVyVmVoaWNsZUhwKCl9LyR7dGhpcy5nZXRQbGF5ZXJWZWhpY2xlTWF4SHAoKX1cdTMwMTEgdnMgXHU2NTc1XHU4RUNEXHUzMDEwJHt0aGlzLmVuZW15VmVoaWNsZURlZi5uYW1lfSBIUCAke2VNYXhIcH1cdTMwMTEgKFx1MzBDN1x1MzBDM1x1MzBBRCR7dGhpcy5ydW5EZWNrLmxlbmd0aH1cdTY3OUEpIFx1MjU1MFx1MjU1MFx1MjU1MGAsXG4gICAgICAnc3lzdGVtJ1xuICAgICk7XG4gICAgaWYgKGd1YXJhbnRlZWRPcGVuaW5nSGFuZCAmJiBndWFyYW50ZWVkT3BlbmluZ0hhbmQubGVuZ3RoID4gMCkge1xuICAgICAgY29uc3QgbmFtZXMgPSBndWFyYW50ZWVkT3BlbmluZ0hhbmQubWFwKChjKSA9PiBgXHUzMDBDJHtjLm5hbWV9XHUzMDBEYCkuam9pbignXHUzMEZCJyk7XG4gICAgICB0aGlzLmFkZExvZyhgXHUzMEM5XHUzMEU5XHUzMEQ1XHUzMEM4XHU5MDc4XHU1MUZBXHUzMDZFM1x1Njc5QVx1RkYwOCR7bmFtZXN9XHVGRjA5XHUzMDRDXHU3QjJDMVx1MzBCRlx1MzBGQ1x1MzBGM1x1MzA2RVx1NTIxRFx1NjcxRlx1NjI0Qlx1NjcyRFx1MzA2Qlx1NzhCQVx1NUI5QVx1RkYwMWAsICdwbGF5ZXInKTtcbiAgICB9XG4gICAgaWYgKG5ld2x5QWNxdWlyZWRDYXJkKSB7XG4gICAgICB0aGlzLmFkZExvZyhcbiAgICAgICAgYFx1NTgzMVx1OTE2Q1x1MzBBQlx1MzBGQ1x1MzBDOVx1MzAwQyR7bmV3bHlBY3F1aXJlZENhcmQubmFtZX1cdTMwMERcdUZGMDhcdTMwQjNcdTMwQjlcdTMwQzgke25ld2x5QWNxdWlyZWRDYXJkLmNvc3R9XHVGRjA5XHUzMDkyXHUzMEM3XHUzMEMzXHUzMEFEXHUzMDY4XHU1MjFEXHU2NzFGXHU2MjRCXHU2NzJEXHUzMDZCXHU4RkZEXHU1MkEwXHVGRjAxYCxcbiAgICAgICAgJ3BsYXllcidcbiAgICAgICk7XG4gICAgfVxuICAgIGNvbnN0IGNlbGxOYW1lcyA9IHN0YXJ0ZXJDZWxscy5tYXAoKGMpID0+IGBbJHt0aGlzLmNlbGxMYWJlbChjKX1dYCkuam9pbignXHUzMEZCJyk7XG4gICAgdGhpcy5hZGRMb2coYFx1NjU3NVx1OEVDRFx1MzA0QyAke2NlbGxOYW1lc30gXHUzMDZCXHU1MjREXHU4ODVCXHUzMDkyXHU1MTQ4XHU4ODRDXHU5MTREXHU3RjZFXHUzMDAyYCwgJ2VuZW15Jyk7XG4gIH1cblxuICBwdWJsaWMgcGlja1Jld2FyZENhcmQoaW5kZXg6IG51bWJlciB8IG51bGwpOiBib29sZWFuIHtcbiAgICBpZiAodGhpcy5zY3JlZW4gIT09ICdyZXdhcmQnIHx8ICF0aGlzLnN0YWdlQ2xlYXJTdW1tYXJ5KSByZXR1cm4gZmFsc2U7XG4gICAgbGV0IHBpY2tlZDogQ2FyZERlZiB8IHVuZGVmaW5lZDtcbiAgICBpZiAoaW5kZXggIT09IG51bGwgJiYgaW5kZXggPj0gMCAmJiBpbmRleCA8IHRoaXMuc3RhZ2VDbGVhclN1bW1hcnkucmV3YXJkQ2hvaWNlcy5sZW5ndGgpIHtcbiAgICAgIHBpY2tlZCA9IHRoaXMuc3RhZ2VDbGVhclN1bW1hcnkucmV3YXJkQ2hvaWNlc1tpbmRleF07XG4gICAgICB0aGlzLnJ1bkRlY2sucHVzaChwaWNrZWQpO1xuICAgICAgdGhpcy5hY3F1aXJlZFJld2FyZENhcmRzLnB1c2gocGlja2VkLm5hbWUpO1xuICAgIH1cblxuICAgIHRoaXMuY2FycmllZFBsYXllckhwID0gdGhpcy5zdGFnZUNsZWFyU3VtbWFyeS5ocEFmdGVySGVhbDtcbiAgICB0aGlzLnN0YWdlICs9IDE7XG4gICAgdGhpcy5lbmVteVZlaGljbGVEZWYgPSB0aGlzLmlzUXVpY2tTdGFydFJ1biA/IERFRkFVTFRfVkVISUNMRV9ERUYgOiBnZXRSYW5kb21WZWhpY2xlRGVmKCk7XG4gICAgdGhpcy5zZXR1cFN0YWdlQmF0dGxlKHVuZGVmaW5lZCwgcGlja2VkKTtcbiAgICByZXR1cm4gdHJ1ZTtcbiAgfVxuXG4gIHByaXZhdGUgY3JlYXRlVW5pdEZyb21EZWYoXG4gICAgZGVmOiBDYXJkRGVmLFxuICAgIHNpZGU6IEJvYXJkU2lkZSxcbiAgICBjZWxsSW5kZXg6IG51bWJlcixcbiAgICBqdXN0RGVwbG95ZWQ6IGJvb2xlYW4sXG4gICAgZGVwbG95ZWRGcm9tRHJhZnQgPSBmYWxzZSxcbiAgICBkZXBsb3llZEZyb21SZXdhcmQgPSBmYWxzZSxcbiAgICBwYWlkQ29zdD86IG51bWJlclxuICApOiBCb2FyZFVuaXQge1xuICAgIGNvbnN0IHNpZGVWZWhpY2xlID0gc2lkZSA9PT0gJ3BsYXllcicgPyB0aGlzLnBsYXllclZlaGljbGVEZWYgOiB0aGlzLmVuZW15VmVoaWNsZURlZjtcbiAgICBjb25zdCBlZmZlY3RpdmVBdCA9IGdldEVmZmVjdGl2ZUNhcmRBdEZvclZlaGljbGUoZGVmLCBzaWRlVmVoaWNsZSk7XG4gICAgcmV0dXJuIHtcbiAgICAgIHVpZDogbmV4dFVpZChzaWRlID09PSAncGxheWVyJyA/ICdwJyA6ICdlJyksXG4gICAgICBkZWYsXG4gICAgICBzaWRlLFxuICAgICAgaXNWZWhpY2xlOiBmYWxzZSxcbiAgICAgIGNlbGxJbmRleCxcbiAgICAgIGhwOiBkZWYuaHAsXG4gICAgICBtYXhIcDogZGVmLmhwLFxuICAgICAgYXQ6IGVmZmVjdGl2ZUF0LFxuICAgICAgYmFzZUF0OiBkZWYuYXQsXG4gICAgICBwZXJtYW5lbnRBdEJvbnVzOiAwLFxuICAgICAgYXR0YWNrVHlwZTogZGVmLmF0dGFja1R5cGUsXG4gICAgICBhdHRhY2tSYW5nZTogZGVmLmF0dGFja1JhbmdlLFxuICAgICAgYXR0cmlidXRlOiBkZWYuYXR0cmlidXRlLFxuICAgICAgYXJtb3I6IGRlZi5hcm1vcixcbiAgICAgIGFudGlBaXJCb251czogZGVmLmFudGlBaXJCb251cyxcbiAgICAgIGFudGlHcm91bmRCb251czogZGVmLmFudGlHcm91bmRCb251cyxcbiAgICAgIGZpcnN0U3RyaWtlOiBkZWYuZmlyc3RTdHJpa2UsXG4gICAgICBwaWVyY2U6IGRlZi5hdHRhY2tSYW5nZSA9PT0gJ2xpbmUnID8gZmFsc2UgOiBkZWYucGllcmNlLFxuICAgICAgYWRqYWNlbnRCdWZmOiBkZWYuYWRqYWNlbnRCdWZmLFxuICAgICAgb25LaWxsRWZmZWN0OiBkZWYub25LaWxsRWZmZWN0LFxuICAgICAganVzdERlcGxveWVkLFxuICAgICAgZGVwbG95ZWRGcm9tRHJhZnQsXG4gICAgICBkZXBsb3llZEZyb21SZXdhcmQsXG4gICAgICBwYWlkQ29zdDogcGFpZENvc3QgPz8gZ2V0RWZmZWN0aXZlQ2FyZENvc3RGb3JWZWhpY2xlKGRlZiwgc2lkZVZlaGljbGUpLFxuICAgIH07XG4gIH1cblxuICBwcml2YXRlIHNodWZmbGU8VD4oYXJyOiBUW10pOiBUW10ge1xuICAgIGNvbnN0IGNvcHkgPSBbLi4uYXJyXTtcbiAgICBmb3IgKGxldCBpID0gY29weS5sZW5ndGggLSAxOyBpID4gMDsgaS0tKSB7XG4gICAgICBjb25zdCBqID0gTWF0aC5mbG9vcihNYXRoLnJhbmRvbSgpICogKGkgKyAxKSk7XG4gICAgICBbY29weVtpXSwgY29weVtqXV0gPSBbY29weVtqXSwgY29weVtpXV07XG4gICAgfVxuICAgIHJldHVybiBjb3B5O1xuICB9XG5cbiAgcHVibGljIGRyYXdDYXJkcyhjb3VudDogbnVtYmVyKTogdm9pZCB7XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBjb3VudDsgaSsrKSB7XG4gICAgICBpZiAodGhpcy5oYW5kLmxlbmd0aCA+PSBNQVhfSEFORF9TSVpFKSBicmVhaztcbiAgICAgIGlmICh0aGlzLmRlY2subGVuZ3RoID09PSAwKSB7XG4gICAgICAgIHRoaXMuZGVjayA9IHRoaXMuc2h1ZmZsZSh0aGlzLnJ1bkRlY2subGVuZ3RoID4gMCA/IHRoaXMucnVuRGVjayA6IGJ1aWxkU3RhcnRlckRlY2soKSk7XG4gICAgICAgIHRoaXMuYWRkTG9nKGBcdTVDNzFcdTY3MkRcdTMwNENcdTVDM0RcdTMwNERcdTMwNUZcdTMwNUZcdTMwODFcdTMwQzdcdTMwQzNcdTMwQURcdUZGMDhcdTUxNjgke3RoaXMuZGVjay5sZW5ndGh9XHU2NzlBXHVGRjA5XHUzMDkyXHU1MThEXHUzMEI3XHUzMEUzXHUzMEMzXHUzMEQ1XHUzMEVCXHVGRjAxYCwgJ2luZm8nKTtcbiAgICAgIH1cbiAgICAgIGNvbnN0IG5leHQgPSB0aGlzLmRlY2sucG9wKCk7XG4gICAgICBpZiAobmV4dCkge1xuICAgICAgICB0aGlzLmhhbmQucHVzaCh7IHVpZDogbmV4dFVpZCgnaGFuZCcpLCBkZWY6IG5leHQgfSk7XG4gICAgICB9XG4gICAgfVxuICB9XG5cbiAgcHVibGljIHNlbGVjdEhhbmRDYXJkKGluZGV4OiBudW1iZXIgfCBudWxsKTogdm9pZCB7XG4gICAgaWYgKHRoaXMucGhhc2UgIT09ICdkZXBsb3knKSByZXR1cm47XG4gICAgaWYgKGluZGV4ID09PSBudWxsKSB7XG4gICAgICB0aGlzLnNlbGVjdGVkSGFuZEluZGV4ID0gbnVsbDtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgY29uc3QgY2FyZCA9IHRoaXMuaGFuZFtpbmRleF07XG4gICAgaWYgKCFjYXJkKSByZXR1cm47XG4gICAgaWYgKHRoaXMuc2VsZWN0ZWRIYW5kSW5kZXggPT09IGluZGV4KSB7XG4gICAgICB0aGlzLnNlbGVjdGVkSGFuZEluZGV4ID0gbnVsbDtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgdGhpcy5zZWxlY3RlZEhhbmRJbmRleCA9IGluZGV4O1xuICB9XG5cbiAgcHVibGljIGNhbkRlcGxveVRvKGhhbmRJbmRleDogbnVtYmVyLCBjZWxsSW5kZXg6IG51bWJlcik6IGJvb2xlYW4ge1xuICAgIGlmICh0aGlzLnNjcmVlbiAhPT0gJ3BsYXlpbmcnIHx8IHRoaXMucGhhc2UgIT09ICdkZXBsb3knKSByZXR1cm4gZmFsc2U7XG4gICAgaWYgKGNlbGxJbmRleCA8IDAgfHwgY2VsbEluZGV4ID4gOCB8fCBjZWxsSW5kZXggPT09IENFTlRFUl9DRUxMKSByZXR1cm4gZmFsc2U7XG4gICAgaWYgKHRoaXMucGxheWVyQm9hcmRbY2VsbEluZGV4XSAhPT0gbnVsbCkgcmV0dXJuIGZhbHNlO1xuICAgIGNvbnN0IGNhcmQgPSB0aGlzLmhhbmRbaGFuZEluZGV4XTtcbiAgICBpZiAoIWNhcmQpIHJldHVybiBmYWxzZTtcbiAgICBjb25zdCBlZmZDb3N0ID0gdGhpcy5nZXRFZmZlY3RpdmVDYXJkQ29zdChjYXJkLmRlZiwgJ3BsYXllcicpO1xuICAgIHJldHVybiB0aGlzLm1hbmEgPj0gZWZmQ29zdDtcbiAgfVxuXG4gIHB1YmxpYyBkZXBsb3lQbGF5ZXJDYXJkKGhhbmRJbmRleDogbnVtYmVyLCBjZWxsSW5kZXg6IG51bWJlcik6IEJvYXJkVW5pdCB8IG51bGwge1xuICAgIGlmICghdGhpcy5jYW5EZXBsb3lUbyhoYW5kSW5kZXgsIGNlbGxJbmRleCkpIHJldHVybiBudWxsO1xuICAgIGNvbnN0IFtjYXJkXSA9IHRoaXMuaGFuZC5zcGxpY2UoaGFuZEluZGV4LCAxKTtcbiAgICBjb25zdCBlZmZDb3N0ID0gdGhpcy5nZXRFZmZlY3RpdmVDYXJkQ29zdChjYXJkLmRlZiwgJ3BsYXllcicpO1xuICAgIHRoaXMubWFuYSAtPSBlZmZDb3N0O1xuICAgIHRoaXMuc2VsZWN0ZWRIYW5kSW5kZXggPSBudWxsO1xuXG4gICAgY29uc3QgdW5pdCA9IHRoaXMuY3JlYXRlVW5pdEZyb21EZWYoXG4gICAgICBjYXJkLmRlZixcbiAgICAgICdwbGF5ZXInLFxuICAgICAgY2VsbEluZGV4LFxuICAgICAgdHJ1ZSxcbiAgICAgIEJvb2xlYW4oY2FyZC5mcm9tRHJhZnQpLFxuICAgICAgQm9vbGVhbihjYXJkLmZyb21SZXdhcmQpLFxuICAgICAgZWZmQ29zdFxuICAgICk7XG4gICAgdGhpcy5wbGF5ZXJCb2FyZFtjZWxsSW5kZXhdID0gdW5pdDtcblxuICAgIC8vIEFwcGx5IG9uLWRlcGxveSBhZGphY2VudCBIUCBidWZmIGlmIGFueVxuICAgIGlmICh1bml0LmFkamFjZW50QnVmZj8uaHApIHtcbiAgICAgIGNvbnN0IGhwQm9udXMgPSB1bml0LmFkamFjZW50QnVmZi5ocDtcbiAgICAgIGNvbnN0IGJ1ZmZlZE5hbWVzOiBzdHJpbmdbXSA9IFtdO1xuICAgICAgZm9yIChjb25zdCBuSWR4IG9mIGdldE9ydGhvZ29uYWxOZWlnaGJvcnMoY2VsbEluZGV4KSkge1xuICAgICAgICBjb25zdCBuZWlnaGJvciA9IHRoaXMucGxheWVyQm9hcmRbbklkeF07XG4gICAgICAgIGlmIChuZWlnaGJvciAmJiAhbmVpZ2hib3IuaXNWZWhpY2xlICYmIG5laWdoYm9yLmhwID4gMCkge1xuICAgICAgICAgIG5laWdoYm9yLm1heEhwICs9IGhwQm9udXM7XG4gICAgICAgICAgbmVpZ2hib3IuaHAgKz0gaHBCb251cztcbiAgICAgICAgICBidWZmZWROYW1lcy5wdXNoKG5laWdoYm9yLmRlZi5uYW1lKTtcbiAgICAgICAgfVxuICAgICAgfVxuICAgICAgaWYgKGJ1ZmZlZE5hbWVzLmxlbmd0aCA+IDApIHtcbiAgICAgICAgdGhpcy5hZGRMb2coXG4gICAgICAgICAgYFx1MzAxMFx1OTZBM1x1NjNBNVx1MzBEMFx1MzBENVx1MzAxMVx1MzAwQyR7dW5pdC5kZWYubmFtZX1cdTMwMERcdTkxNERcdTdGNkVcdTUyQjlcdTY3OUMgXHUyMTkyIFx1OTZBM1x1NjNBNVx1NTQ3M1x1NjVCOVx1RkYwOCR7YnVmZmVkTmFtZXMuam9pbignXHUzMEZCJyl9XHVGRjA5XHUzMDZFSFArJHtocEJvbnVzfVx1RkYwMWAsXG4gICAgICAgICAgJ3BsYXllcidcbiAgICAgICAgKTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICB0aGlzLnN5bmNCb2FyZEF1cmFzKCdwbGF5ZXInKTtcblxuICAgIGNvbnN0IGZhY2VzU3RyID0gZ2V0RmFjZXNGb3JDZWxsKGNlbGxJbmRleClcbiAgICAgIC5tYXAoKGYpID0+IEZBQ0lOR19MQUJFTFtmXSlcbiAgICAgIC5qb2luKCdcdTMwRkInKTtcbiAgICBjb25zdCBhdERpZmYgPSB1bml0LmF0IC0gdW5pdC5kZWYuYXQ7XG4gICAgY29uc3QgYnVmZlN0ciA9IGF0RGlmZiA+IDAgPyBgIFtBVCske2F0RGlmZn1cdTIxOTIke3VuaXQuYXR9XWAgOiBhdERpZmYgPCAwID8gYCBbQVQke2F0RGlmZn1cdTIxOTIke3VuaXQuYXR9XWAgOiAnJztcbiAgICBjb25zdCBmc1N0ciA9IHVuaXQuZmlyc3RTdHJpa2UgPyAnIFtcdTI2QTFcdTUxNDhcdTUyMzZdJyA6ICcnO1xuICAgIGNvbnN0IHBpZXJjZVN0ciA9IHVuaXQucGllcmNlID8gJyBbXHUyN0I2XHU4Q0FCXHU5MDFBXScgOiAnJztcbiAgICB0aGlzLmFkZExvZyhcbiAgICAgIGBcdTgxRUFcdThFQ0QgWyR7dGhpcy5jZWxsTGFiZWwoY2VsbEluZGV4KX0vJHtmYWNlc1N0cn1dIFx1MzA2Qlx1MzAwQyR7dW5pdC5kZWYubmFtZX1cdTMwMEQoJHtBVFRBQ0tfVFlQRV9MQUJFTFt1bml0LmF0dGFja1R5cGVdfS8ke0FUVEFDS19SQU5HRV9MQUJFTFt1bml0LmF0dGFja1JhbmdlXX0vJHtBVFRSSUJVVEVfTEFCRUxbdW5pdC5hdHRyaWJ1dGVdfSkke2ZzU3RyfSR7cGllcmNlU3RyfSR7YnVmZlN0cn0gXHUzMDkyXHU5MTREXHU3RjZFXHVGRjAxYCxcbiAgICAgICdwbGF5ZXInXG4gICAgKTtcbiAgICByZXR1cm4gdW5pdDtcbiAgfVxuXG4gIHB1YmxpYyBjYW5SZWNhbGxQbGF5ZXJVbml0KGNlbGxJbmRleDogbnVtYmVyKTogYm9vbGVhbiB7XG4gICAgaWYgKHRoaXMuc2NyZWVuICE9PSAncGxheWluZycgfHwgdGhpcy5waGFzZSAhPT0gJ2RlcGxveScpIHJldHVybiBmYWxzZTtcbiAgICBpZiAoY2VsbEluZGV4IDwgMCB8fCBjZWxsSW5kZXggPiA4IHx8IGNlbGxJbmRleCA9PT0gQ0VOVEVSX0NFTEwpIHJldHVybiBmYWxzZTtcbiAgICBjb25zdCB1bml0ID0gdGhpcy5wbGF5ZXJCb2FyZFtjZWxsSW5kZXhdO1xuICAgIHJldHVybiBCb29sZWFuKHVuaXQgJiYgIXVuaXQuaXNWZWhpY2xlICYmIHVuaXQuanVzdERlcGxveWVkKTtcbiAgfVxuXG4gIHB1YmxpYyByZWNhbGxQbGF5ZXJVbml0KGNlbGxJbmRleDogbnVtYmVyKTogQm9hcmRVbml0IHwgbnVsbCB7XG4gICAgaWYgKCF0aGlzLmNhblJlY2FsbFBsYXllclVuaXQoY2VsbEluZGV4KSkgcmV0dXJuIG51bGw7XG4gICAgY29uc3QgdW5pdCA9IHRoaXMucGxheWVyQm9hcmRbY2VsbEluZGV4XSE7XG4gICAgY29uc3QgcmVmdW5kID0gdW5pdC5wYWlkQ29zdCA/PyB0aGlzLmdldEVmZmVjdGl2ZUNhcmRDb3N0KHVuaXQuZGVmLCAncGxheWVyJyk7XG4gICAgdGhpcy5wbGF5ZXJCb2FyZFtjZWxsSW5kZXhdID0gbnVsbDtcblxuICAgIC8vIFJldmVydCBvbi1kZXBsb3kgYWRqYWNlbnQgSFAgYnVmZiBpZiBhcHBsaWNhYmxlXG4gICAgaWYgKHVuaXQuYWRqYWNlbnRCdWZmPy5ocCkge1xuICAgICAgY29uc3QgaHBCb251cyA9IHVuaXQuYWRqYWNlbnRCdWZmLmhwO1xuICAgICAgZm9yIChjb25zdCBuSWR4IG9mIGdldE9ydGhvZ29uYWxOZWlnaGJvcnMoY2VsbEluZGV4KSkge1xuICAgICAgICBjb25zdCBuZWlnaGJvciA9IHRoaXMucGxheWVyQm9hcmRbbklkeF07XG4gICAgICAgIGlmIChuZWlnaGJvciAmJiAhbmVpZ2hib3IuaXNWZWhpY2xlKSB7XG4gICAgICAgICAgbmVpZ2hib3IubWF4SHAgPSBNYXRoLm1heCgxLCBuZWlnaGJvci5tYXhIcCAtIGhwQm9udXMpO1xuICAgICAgICAgIG5laWdoYm9yLmhwID0gTWF0aC5taW4obmVpZ2hib3IubWF4SHAsIE1hdGgubWF4KDEsIG5laWdoYm9yLmhwIC0gaHBCb251cykpO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgfVxuXG4gICAgdGhpcy5zeW5jQm9hcmRBdXJhcygncGxheWVyJyk7XG4gICAgdGhpcy5tYW5hICs9IHJlZnVuZDtcbiAgICB0aGlzLmhhbmQucHVzaCh7XG4gICAgICB1aWQ6IG5leHRVaWQoJ2hhbmQnKSxcbiAgICAgIGRlZjogdW5pdC5kZWYsXG4gICAgICBmcm9tRHJhZnQ6IHVuaXQuZGVwbG95ZWRGcm9tRHJhZnQsXG4gICAgICBmcm9tUmV3YXJkOiB1bml0LmRlcGxveWVkRnJvbVJld2FyZCxcbiAgICB9KTtcbiAgICB0aGlzLnNlbGVjdGVkSGFuZEluZGV4ID0gbnVsbDtcbiAgICB0aGlzLmFkZExvZyhcbiAgICAgIGBcdTgxRUFcdThFQ0QgWyR7dGhpcy5jZWxsTGFiZWwoY2VsbEluZGV4KX1dIFx1MzA2RVx1MzAwQyR7dW5pdC5kZWYubmFtZX1cdTMwMERcdTMwOTJcdTYyNEJcdTY3MkRcdTMwNzhcdTYyM0JcdTMwNTdcdTMwNUZcdUZGMDhcdTMwQjNcdTMwQjlcdTMwQzggKyR7cmVmdW5kfSBcdThGRDRcdTkwODRcdUZGMDlcdTMwMDJgLFxuICAgICAgJ2luZm8nXG4gICAgKTtcbiAgICByZXR1cm4gdW5pdDtcbiAgfVxuXG4gIHB1YmxpYyBjYW5EaXNtaXNzUGxheWVyVW5pdChjZWxsSW5kZXg6IG51bWJlcik6IHsgb2s6IGJvb2xlYW47IHJlYXNvbj86IHN0cmluZzsgaHBDb3N0OiBudW1iZXIgfSB7XG4gICAgY29uc3QgaHBDb3N0ID0gdGhpcy5nZXREaXNtaXNzSHBDb3N0KCk7XG4gICAgaWYgKHRoaXMuc2NyZWVuICE9PSAncGxheWluZycgfHwgdGhpcy5waGFzZSAhPT0gJ2RlcGxveScpIHtcbiAgICAgIHJldHVybiB7IG9rOiBmYWxzZSwgcmVhc29uOiAnXHU5MTREXHU3RjZFXHUzMEQ1XHUzMEE3XHUzMEZDXHUzMEJBXHU0RTJEXHUzMDZFXHUzMDdGXHU0RjdGXHU3NTI4XHUzMDY3XHUzMDREXHUzMDdFXHUzMDU5XHUzMDAyJywgaHBDb3N0IH07XG4gICAgfVxuICAgIGlmIChjZWxsSW5kZXggPCAwIHx8IGNlbGxJbmRleCA+IDggfHwgY2VsbEluZGV4ID09PSBDRU5URVJfQ0VMTCkge1xuICAgICAgcmV0dXJuIHsgb2s6IGZhbHNlLCByZWFzb246ICdcdTRFMkRcdTU5MkVcdTMwRDNcdTMwRkNcdTMwQUZcdTMwRUJcdTMwNkZcdTZEODhcdTUzQkJcdTMwNjdcdTMwNERcdTMwN0VcdTMwNUJcdTMwOTNcdTMwMDInLCBocENvc3QgfTtcbiAgICB9XG4gICAgY29uc3QgdW5pdCA9IHRoaXMucGxheWVyQm9hcmRbY2VsbEluZGV4XTtcbiAgICBpZiAoIXVuaXQgfHwgdW5pdC5pc1ZlaGljbGUpIHtcbiAgICAgIHJldHVybiB7IG9rOiBmYWxzZSwgcmVhc29uOiAnXHU1QkZFXHU4QzYxXHUzMEU2XHUzMENCXHUzMEMzXHUzMEM4XHUzMDRDXHU1QjU4XHU1NzI4XHUzMDU3XHUzMDdFXHUzMDVCXHUzMDkzXHUzMDAyJywgaHBDb3N0IH07XG4gICAgfVxuICAgIGlmICh1bml0Lmp1c3REZXBsb3llZCkge1xuICAgICAgcmV0dXJuIHsgb2s6IGZhbHNlLCByZWFzb246ICdcdTRFQ0FcdTMwQkZcdTMwRkNcdTMwRjNcdTkxNERcdTdGNkVcdTMwNTdcdTMwNUZcdTMwRTZcdTMwQ0JcdTMwQzNcdTMwQzhcdTMwNkZcdTcxMjFcdTY1OTlcdTMwNjdcdTYyNEJcdTY3MkRcdTMwNkJcdTYyM0JcdTMwNUJcdTMwN0VcdTMwNTlcdTMwMDInLCBocENvc3QgfTtcbiAgICB9XG4gICAgY29uc3QgbWluSHBOZWVkZWQgPSBocENvc3QgKyAxO1xuICAgIGlmICh0aGlzLmdldFBsYXllclZlaGljbGVIcCgpIDwgbWluSHBOZWVkZWQpIHtcbiAgICAgIHJldHVybiB7XG4gICAgICAgIG9rOiBmYWxzZSxcbiAgICAgICAgcmVhc29uOiBgXHU4MUVBXHU4RUNEXHUzMEQzXHUzMEZDXHUzMEFGXHUzMEVCXHUzMDZFSFBcdTMwNENcdTRFMERcdThEQjNcdTMwNTdcdTMwNjZcdTMwNDRcdTMwN0VcdTMwNTlcdUZGMDhcdTVGMzdcdTUyMzZcdTZEODhcdTUzQkJcdTMwNkJcdTMwNkZIUCR7bWluSHBOZWVkZWR9XHU0RUU1XHU0RTBBXHUzMDRDXHU1RkM1XHU4OTgxXHVGRjBGXHU2RDg4XHU4Q0JCSFAke2hwQ29zdH1cdUZGMDlcdTMwMDJgLFxuICAgICAgICBocENvc3QsXG4gICAgICB9O1xuICAgIH1cbiAgICByZXR1cm4geyBvazogdHJ1ZSwgaHBDb3N0IH07XG4gIH1cblxuICBwdWJsaWMgZGlzbWlzc1BsYXllclVuaXQoY2VsbEluZGV4OiBudW1iZXIpOiBCb2FyZFVuaXQgfCBudWxsIHtcbiAgICBjb25zdCBjaGVjayA9IHRoaXMuY2FuRGlzbWlzc1BsYXllclVuaXQoY2VsbEluZGV4KTtcbiAgICBpZiAoIWNoZWNrLm9rKSByZXR1cm4gbnVsbDtcbiAgICBjb25zdCB1bml0ID0gdGhpcy5wbGF5ZXJCb2FyZFtjZWxsSW5kZXhdITtcbiAgICBjb25zdCB2ZWggPSB0aGlzLnBsYXllckJvYXJkW0NFTlRFUl9DRUxMXTtcbiAgICBpZiAoIXZlaCB8fCB2ZWguaHAgPCBjaGVjay5ocENvc3QgKyAxKSByZXR1cm4gbnVsbDtcblxuICAgIHZlaC5ocCAtPSBjaGVjay5ocENvc3Q7XG4gICAgdGhpcy5wbGF5ZXJCb2FyZFtjZWxsSW5kZXhdID0gbnVsbDtcbiAgICB0aGlzLnN5bmNCb2FyZEF1cmFzKCdwbGF5ZXInKTtcbiAgICB0aGlzLnNlbGVjdGVkSGFuZEluZGV4ID0gbnVsbDtcbiAgICB0aGlzLmFkZExvZyhcbiAgICAgIGBcdTMwMTBcdTVGMzdcdTUyMzZcdTZEODhcdTUzQkJcdTMwMTFcdTgxRUFcdThFQ0RcdTMwRDNcdTMwRkNcdTMwQUZcdTMwRUJIUFx1MzA5MiR7Y2hlY2suaHBDb3N0fVx1NkQ4OFx1OENCQlx1RkYwOFx1NkI4QkhQICR7dmVoLmhwfS8ke3ZlaC5tYXhIcH1cdUZGMDlcdTMwNTdcdTMwMDFbJHt0aGlzLmNlbGxMYWJlbChjZWxsSW5kZXgpfV0gXHUzMDZFXHUzMDBDJHt1bml0LmRlZi5uYW1lfVx1MzAwRFx1MzA5Mlx1NkQ4OFx1NTNCQlx1RkYwMWAsXG4gICAgICAnc3lzdGVtJ1xuICAgICk7XG4gICAgcmV0dXJuIHVuaXQ7XG4gIH1cblxuICBwdWJsaWMgcGVyZm9ybUNwdURlcGxveSgpOiBCb2FyZFVuaXRbXSB7XG4gICAgY29uc3QgZGVwbG95ZWQ6IEJvYXJkVW5pdFtdID0gW107XG4gICAgY29uc3Qgc3RhZ2VNYW5hQm9udXMgPSB0aGlzLnN0YWdlID49IDMgPyAxIDogMDtcbiAgICBjb25zdCBjcHVCdWRnZXQgPSBNYXRoLm1pbihcbiAgICAgIHRoaXMuZ2V0U2lkZU1heE1hbmFDYXAoJ2VuZW15JykgKyAxLFxuICAgICAgdGhpcy5nZXRTaWRlTWF4TWFuYSgnZW5lbXknKSArIHN0YWdlTWFuYUJvbnVzXG4gICAgKTtcbiAgICBsZXQgcmVtYWluaW5nID0gY3B1QnVkZ2V0O1xuICAgIGNvbnN0IG1heERlcGxveXMgPSB0aGlzLnN0YWdlID49IDQgJiYgdGhpcy50dXJuID49IDUgPyAzIDogdGhpcy50dXJuID49IDMgPyAyIDogMTtcbiAgICBjb25zdCBzdGFnZVBvb2wgPSBnZXRDcHVQb29sRm9yU3RhZ2UodGhpcy5zdGFnZSk7XG5cbiAgICBmb3IgKGxldCBuID0gMDsgbiA8IG1heERlcGxveXM7IG4rKykge1xuICAgICAgY29uc3QgZW1wdHlDZWxsczogbnVtYmVyW10gPSBbXTtcbiAgICAgIGZvciAobGV0IGkgPSAwOyBpIDwgOTsgaSsrKSB7XG4gICAgICAgIGlmIChpICE9PSBDRU5URVJfQ0VMTCAmJiB0aGlzLmVuZW15Qm9hcmRbaV0gPT09IG51bGwpIHtcbiAgICAgICAgICBlbXB0eUNlbGxzLnB1c2goaSk7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICAgIGlmIChlbXB0eUNlbGxzLmxlbmd0aCA9PT0gMCkgYnJlYWs7XG5cbiAgICAgIGNvbnN0IGFmZm9yZGFibGUgPSBzdGFnZVBvb2wuZmlsdGVyKChjKSA9PiB0aGlzLmdldEVmZmVjdGl2ZUNhcmRDb3N0KGMsICdlbmVteScpIDw9IHJlbWFpbmluZyk7XG4gICAgICBpZiAoYWZmb3JkYWJsZS5sZW5ndGggPT09IDApIGJyZWFrO1xuXG4gICAgICBjb25zdCBoaWdoVGllciA9IGFmZm9yZGFibGUuZmlsdGVyKChjKSA9PiBjLmNvc3QgPj0gNik7XG4gICAgICBjb25zdCB1c2VIaWdoVGllciA9XG4gICAgICAgIG4gPT09IDAgJiZcbiAgICAgICAgaGlnaFRpZXIubGVuZ3RoID4gMCAmJlxuICAgICAgICB0aGlzLnN0YWdlID49IDIgJiZcbiAgICAgICAgTWF0aC5yYW5kb20oKSA8IE1hdGgubWluKDAuNjgsIDAuMzUgKyAodGhpcy5zdGFnZSAtIDIpICogMC4xMik7XG4gICAgICBjb25zdCBwaWNrUG9vbCA9IHVzZUhpZ2hUaWVyID8gaGlnaFRpZXIgOiBhZmZvcmRhYmxlO1xuICAgICAgY29uc3QgY2hvc2VuRGVmID0gcGlja1Bvb2xbTWF0aC5mbG9vcihNYXRoLnJhbmRvbSgpICogcGlja1Bvb2wubGVuZ3RoKV07XG4gICAgICBjb25zdCBlZmZDb3N0ID0gdGhpcy5nZXRFZmZlY3RpdmVDYXJkQ29zdChjaG9zZW5EZWYsICdlbmVteScpO1xuXG4gICAgICBjb25zdCBwbGF5ZXJPY2N1cGllZEVtcHR5ID0gZW1wdHlDZWxscy5maWx0ZXIoKGMpID0+IHRoaXMucGxheWVyQm9hcmRbY10gIT09IG51bGwpO1xuICAgICAgY29uc3QgcG9vbCA9XG4gICAgICAgIHBsYXllck9jY3VwaWVkRW1wdHkubGVuZ3RoID4gMCAmJiBNYXRoLnJhbmRvbSgpIDwgMC41NSA/IHBsYXllck9jY3VwaWVkRW1wdHkgOiBlbXB0eUNlbGxzO1xuICAgICAgY29uc3QgY2VsbCA9IHBvb2xbTWF0aC5mbG9vcihNYXRoLnJhbmRvbSgpICogcG9vbC5sZW5ndGgpXTtcblxuICAgICAgcmVtYWluaW5nIC09IGVmZkNvc3Q7XG4gICAgICBjb25zdCB1bml0ID0gdGhpcy5jcmVhdGVVbml0RnJvbURlZihjaG9zZW5EZWYsICdlbmVteScsIGNlbGwsIHRydWUsIGZhbHNlLCBmYWxzZSwgZWZmQ29zdCk7XG4gICAgICB0aGlzLmVuZW15Qm9hcmRbY2VsbF0gPSB1bml0O1xuICAgICAgaWYgKHVuaXQuYWRqYWNlbnRCdWZmPy5ocCkge1xuICAgICAgICBjb25zdCBocEJvbnVzID0gdW5pdC5hZGphY2VudEJ1ZmYuaHA7XG4gICAgICAgIGZvciAoY29uc3QgbklkeCBvZiBnZXRPcnRob2dvbmFsTmVpZ2hib3JzKGNlbGwpKSB7XG4gICAgICAgICAgY29uc3QgbmVpZ2hib3IgPSB0aGlzLmVuZW15Qm9hcmRbbklkeF07XG4gICAgICAgICAgaWYgKG5laWdoYm9yICYmICFuZWlnaGJvci5pc1ZlaGljbGUgJiYgbmVpZ2hib3IuaHAgPiAwKSB7XG4gICAgICAgICAgICBuZWlnaGJvci5tYXhIcCArPSBocEJvbnVzO1xuICAgICAgICAgICAgbmVpZ2hib3IuaHAgKz0gaHBCb251cztcbiAgICAgICAgICB9XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICAgIGRlcGxveWVkLnB1c2godW5pdCk7XG4gICAgICB0aGlzLnN5bmNCb2FyZEF1cmFzKCdlbmVteScpO1xuICAgICAgY29uc3QgYm9zc1RhZyA9IGNob3NlbkRlZi5jb3N0ID49IDYgPyBgXHUzMDEwXHUyNjA1XHUzMEIzXHUzMEI5XHUzMEM4JHtjaG9zZW5EZWYuY29zdH1cdTMwMTFgIDogJyc7XG4gICAgICB0aGlzLmFkZExvZyhgXHU2NTc1XHU4RUNEXHUzMDRDIFske3RoaXMuY2VsbExhYmVsKGNlbGwpfV0gXHUzMDZCJHtib3NzVGFnfVx1MzAwQyR7dW5pdC5kZWYubmFtZX1cdTMwMERcdTMwOTJcdTVDNTVcdTk1OEJcdUZGMDFgLCAnZW5lbXknKTtcbiAgICB9XG5cbiAgICByZXR1cm4gZGVwbG95ZWQ7XG4gIH1cblxuICBwdWJsaWMgc25hcHNob3RUdXJuU3RhcnRWZWhpY2xlSHAoKTogdm9pZCB7XG4gICAgdGhpcy50dXJuU3RhcnRQbGF5ZXJWZWhIcCA9IHRoaXMuZ2V0UGxheWVyVmVoaWNsZUhwKCk7XG4gICAgdGhpcy50dXJuU3RhcnRFbmVteVZlaEhwID0gdGhpcy5nZXRFbmVteVZlaGljbGVIcCgpO1xuICB9XG5cbiAgcHVibGljIGFwcGx5VHVybkVuZFZlaGljbGVBYmlsaXRpZXMoKTogSGVhbEVmZmVjdFtdIHtcbiAgICBjb25zdCBoZWFsczogSGVhbEVmZmVjdFtdID0gW107XG4gICAgY29uc3Qgc2lkZXM6IEJvYXJkU2lkZVtdID0gWydwbGF5ZXInLCAnZW5lbXknXTtcblxuICAgIGZvciAoY29uc3Qgc2lkZSBvZiBzaWRlcykge1xuICAgICAgY29uc3QgYm9hcmQgPSB0aGlzLmdldEJvYXJkKHNpZGUpO1xuICAgICAgY29uc3QgdmVoID0gYm9hcmRbQ0VOVEVSX0NFTExdO1xuICAgICAgY29uc3QgaGVhbEFtdCA9IHZlaD8udmVoaWNsZURlZj8uaGVhbEFkamFjZW50ID8/IDA7XG4gICAgICBpZiAoIXZlaCB8fCB2ZWguaHAgPD0gMCB8fCBoZWFsQW10IDw9IDApIGNvbnRpbnVlO1xuXG4gICAgICBjb25zdCBoZWFsZWROYW1lczogc3RyaW5nW10gPSBbXTtcbiAgICAgIGZvciAobGV0IGkgPSAwOyBpIDwgOTsgaSsrKSB7XG4gICAgICAgIGlmIChpID09PSBDRU5URVJfQ0VMTCkgY29udGludWU7XG4gICAgICAgIGNvbnN0IHVuaXQgPSBib2FyZFtpXTtcbiAgICAgICAgaWYgKHVuaXQgJiYgdW5pdC5ocCA+IDAgJiYgdW5pdC5ocCA8IHVuaXQubWF4SHApIHtcbiAgICAgICAgICBjb25zdCBhY3R1YWwgPSBNYXRoLm1pbihoZWFsQW10LCB1bml0Lm1heEhwIC0gdW5pdC5ocCk7XG4gICAgICAgICAgdW5pdC5ocCArPSBhY3R1YWw7XG4gICAgICAgICAgaGVhbHMucHVzaCh7IHNpZGUsIGNlbGw6IGksIGFtb3VudDogYWN0dWFsLCB1bml0TmFtZTogdW5pdC5kZWYubmFtZSB9KTtcbiAgICAgICAgICBoZWFsZWROYW1lcy5wdXNoKHVuaXQuZGVmLm5hbWUpO1xuICAgICAgICB9XG4gICAgICB9XG5cbiAgICAgIGlmIChoZWFsZWROYW1lcy5sZW5ndGggPiAwKSB7XG4gICAgICAgIGNvbnN0IHNpZGVMYWJlbCA9IHNpZGUgPT09ICdwbGF5ZXInID8gJ1x1ODFFQVx1OEVDRCcgOiAnXHU2NTc1XHU4RUNEJztcbiAgICAgICAgdGhpcy5hZGRMb2coXG4gICAgICAgICAgYFx1MzAxMCR7c2lkZUxhYmVsfVx1MzBGQiR7dmVoLnZlaGljbGVEZWYhLm5hbWV9XHUzMDExXHU5NkEzXHU2M0E1XHU1NDczXHU2NUI5JHtoZWFsZWROYW1lcy5sZW5ndGh9XHU0RjUzXHVGRjA4JHtoZWFsZWROYW1lcy5qb2luKCdcdTMwRkInKX1cdUZGMDlcdTMwNkVIUFx1MzA5Miske2hlYWxBbXR9XHU1NkRFXHU1RkE5XHVGRjAxYCxcbiAgICAgICAgICBzaWRlID09PSAncGxheWVyJyA/ICdwbGF5ZXInIDogJ2VuZW15J1xuICAgICAgICApO1xuICAgICAgfVxuICAgIH1cblxuICAgIHJldHVybiBoZWFscztcbiAgfVxuXG4gIHB1YmxpYyBsb2dUdXJuU3VtbWFyeSgpOiB2b2lkIHtcbiAgICBjb25zdCBwTm93ID0gdGhpcy5nZXRQbGF5ZXJWZWhpY2xlSHAoKTtcbiAgICBjb25zdCBwTWF4ID0gdGhpcy5nZXRQbGF5ZXJWZWhpY2xlTWF4SHAoKTtcbiAgICBjb25zdCBlTm93ID0gdGhpcy5nZXRFbmVteVZlaGljbGVIcCgpO1xuICAgIGNvbnN0IGVNYXggPSB0aGlzLmdldEVuZW15VmVoaWNsZU1heEhwKCk7XG4gICAgY29uc3QgcERpZmYgPSBwTm93IC0gdGhpcy50dXJuU3RhcnRQbGF5ZXJWZWhIcDtcbiAgICBjb25zdCBlRGlmZiA9IGVOb3cgLSB0aGlzLnR1cm5TdGFydEVuZW15VmVoSHA7XG4gICAgY29uc3QgcERlbHRhU3RyID0gcERpZmYgIT09IDAgPyBgICgke3BEaWZmID4gMCA/ICcrJyA6ICcnfSR7cERpZmZ9KWAgOiAnIChcdTAwQjEwKSc7XG4gICAgY29uc3QgZURlbHRhU3RyID0gZURpZmYgIT09IDAgPyBgICgke2VEaWZmID4gMCA/ICcrJyA6ICcnfSR7ZURpZmZ9KWAgOiAnIChcdTAwQjEwKSc7XG4gICAgdGhpcy5hZGRMb2coXG4gICAgICBgXHUzMEJGXHUzMEZDXHUzMEYzJHt0aGlzLnR1cm59XHU3RDUwXHU2NzlDXHVGRjFBXHU4MUVBXHU4RUNEJHt0aGlzLnBsYXllclZlaGljbGVEZWYuc2hvcnROYW1lfSBIUCAke3BOb3d9LyR7cE1heH0ke3BEZWx0YVN0cn0gXHVGRjVDIFx1NjU3NVx1OEVDRCR7dGhpcy5lbmVteVZlaGljbGVEZWYuc2hvcnROYW1lfSBIUCAke2VOb3d9LyR7ZU1heH0ke2VEZWx0YVN0cn1gLFxuICAgICAgJ3N5c3RlbSdcbiAgICApO1xuICB9XG5cbiAgcHVibGljIHBpY2tSYW5kb21GYWNpbmdzKCk6IHsgcGxheWVyRmFjaW5nOiBGYWNpbmdEaXJlY3Rpb247IGVuZW15RmFjaW5nOiBGYWNpbmdEaXJlY3Rpb24gfSB7XG4gICAgY29uc3QgcGxheWVyRmFjaW5nID0gQUxMX0ZBQ0lOR1NbTWF0aC5mbG9vcihNYXRoLnJhbmRvbSgpICogQUxMX0ZBQ0lOR1MubGVuZ3RoKV07XG4gICAgY29uc3QgZW5lbXlGYWNpbmcgPSBBTExfRkFDSU5HU1tNYXRoLmZsb29yKE1hdGgucmFuZG9tKCkgKiBBTExfRkFDSU5HUy5sZW5ndGgpXTtcbiAgICB0aGlzLnBsYXllckZhY2luZyA9IHBsYXllckZhY2luZztcbiAgICB0aGlzLmVuZW15RmFjaW5nID0gZW5lbXlGYWNpbmc7XG4gICAgdGhpcy5hZGRMb2coXG4gICAgICBgXHUyNjA1IFx1NEVDQVx1MzBCRlx1MzBGQ1x1MzBGM1x1MzA2RVx1NEVBNFx1NjIyNlx1OTc2Mlx1NkM3QVx1NUI5QVx1RkYwMVx1ODFFQVx1OEVDRFx1RkYxQSR7RkFDSU5HX0xBQkVMW3BsYXllckZhY2luZ119IHZzIFx1NjU3NVx1OEVDRFx1RkYxQSR7RkFDSU5HX0xBQkVMW2VuZW15RmFjaW5nXX1cdUZGMDhcdTRFMjFcdThFQ0RcdTc2RTRcdTk3NjJcdTMwNENcdTU2REVcdThFRTJcdTMwNTdcdTMwNjZcdTZCNjNcdTk3NjJcdTVCRkVcdTVDRDlcdUZGMDFcdUZGMDlgLFxuICAgICAgJ2ZhY2luZydcbiAgICApO1xuICAgIHJldHVybiB7IHBsYXllckZhY2luZywgZW5lbXlGYWNpbmcgfTtcbiAgfVxuXG4gIHB1YmxpYyBnZXRUdXJuQ29tYmF0UXVldWUoKTogeyB1aWQ6IHN0cmluZzsgc2lkZTogQm9hcmRTaWRlIH1bXSB7XG4gICAgaWYgKCF0aGlzLnBsYXllckZhY2luZyB8fCAhdGhpcy5lbmVteUZhY2luZykgcmV0dXJuIFtdO1xuICAgIGNvbnN0IHBsYXllckZhY2VDZWxscyA9IEZBQ0lOR19DRUxMU1t0aGlzLnBsYXllckZhY2luZ107XG4gICAgY29uc3QgZW5lbXlGYWNlQ2VsbHMgPSBGQUNJTkdfQ0VMTFNbdGhpcy5lbmVteUZhY2luZ107XG5cbiAgICBjb25zdCBmaXJzdFN0cmlrZVVuaXRzOiBCb2FyZFVuaXRbXSA9IFtdO1xuICAgIGNvbnN0IG5vcm1hbFVuaXRzOiBCb2FyZFVuaXRbXSA9IFtdO1xuICAgIGNvbnN0IHZlaGljbGVzOiBCb2FyZFVuaXRbXSA9IFtdO1xuXG4gICAgZm9yIChjb25zdCBjZWxsIG9mIHBsYXllckZhY2VDZWxscykge1xuICAgICAgY29uc3QgcHUgPSB0aGlzLnBsYXllckJvYXJkW2NlbGxdO1xuICAgICAgaWYgKHB1ICYmIHB1LmhwID4gMCkge1xuICAgICAgICBpZiAocHUuZmlyc3RTdHJpa2UpIGZpcnN0U3RyaWtlVW5pdHMucHVzaChwdSk7XG4gICAgICAgIGVsc2Ugbm9ybWFsVW5pdHMucHVzaChwdSk7XG4gICAgICB9XG4gICAgfVxuICAgIGZvciAoY29uc3QgY2VsbCBvZiBlbmVteUZhY2VDZWxscykge1xuICAgICAgY29uc3QgZXUgPSB0aGlzLmVuZW15Qm9hcmRbY2VsbF07XG4gICAgICBpZiAoZXUgJiYgZXUuaHAgPiAwKSB7XG4gICAgICAgIGlmIChldS5maXJzdFN0cmlrZSkgZmlyc3RTdHJpa2VVbml0cy5wdXNoKGV1KTtcbiAgICAgICAgZWxzZSBub3JtYWxVbml0cy5wdXNoKGV1KTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICAvLyBDZW50ZXIgdmVoaWNsZXM6XG4gICAgLy8gLSBJZiBBVCA8PSAwIChlLmcuIFNhbmN0dWFyeSBBbHRhciksIGRvZXMgbm90IGF0dGFjay5cbiAgICAvLyAtIElmIGZpcnN0U3RyaWtlIChlLmcuIENyaW1zb24gQXNzYXVsdCBDaGFyaW90KSwgYWN0cyBpbiBGaXJzdCBTdHJpa2UgcHJpb3JpdHkhXG4gICAgY29uc3QgcFZlaCA9IHRoaXMucGxheWVyQm9hcmRbQ0VOVEVSX0NFTExdO1xuICAgIGlmIChwVmVoICYmIHBWZWguaHAgPiAwICYmIHBWZWguYXQgPiAwKSB7XG4gICAgICBpZiAocFZlaC5maXJzdFN0cmlrZSkgZmlyc3RTdHJpa2VVbml0cy5wdXNoKHBWZWgpO1xuICAgICAgZWxzZSB2ZWhpY2xlcy5wdXNoKHBWZWgpO1xuICAgIH1cbiAgICBjb25zdCBlVmVoID0gdGhpcy5lbmVteUJvYXJkW0NFTlRFUl9DRUxMXTtcbiAgICBpZiAoZVZlaCAmJiBlVmVoLmhwID4gMCAmJiBlVmVoLmF0ID4gMCkge1xuICAgICAgaWYgKGVWZWguZmlyc3RTdHJpa2UpIGZpcnN0U3RyaWtlVW5pdHMucHVzaChlVmVoKTtcbiAgICAgIGVsc2UgdmVoaWNsZXMucHVzaChlVmVoKTtcbiAgICB9XG5cbiAgICBjb25zdCBvcmRlcmVkID0gW1xuICAgICAgLi4udGhpcy5zaHVmZmxlKGZpcnN0U3RyaWtlVW5pdHMpLFxuICAgICAgLi4udGhpcy5zaHVmZmxlKG5vcm1hbFVuaXRzKSxcbiAgICAgIC4uLnRoaXMuc2h1ZmZsZSh2ZWhpY2xlcyksXG4gICAgXTtcblxuICAgIHJldHVybiBvcmRlcmVkLm1hcCgodSkgPT4gKHsgdWlkOiB1LnVpZCwgc2lkZTogdS5zaWRlIH0pKTtcbiAgfVxuXG4gIHB1YmxpYyByZXNvbHZlU2luZ2xlQXR0YWNrKGF0dGFja2VyVWlkOiBzdHJpbmcsIGF0dGFja2VyU2lkZTogQm9hcmRTaWRlKTogQ29tYmF0RXZlbnQgfCBudWxsIHtcbiAgICBpZiAoIXRoaXMucGxheWVyRmFjaW5nIHx8ICF0aGlzLmVuZW15RmFjaW5nKSByZXR1cm4gbnVsbDtcbiAgICBjb25zdCBteUJvYXJkID0gdGhpcy5nZXRCb2FyZChhdHRhY2tlclNpZGUpO1xuICAgIGNvbnN0IGVuZW15U2lkZSA9IHRoaXMuZ2V0T3Bwb3NpdGVTaWRlKGF0dGFja2VyU2lkZSk7XG4gICAgY29uc3Qgb3BwQm9hcmQgPSB0aGlzLmdldEJvYXJkKGVuZW15U2lkZSk7XG5cbiAgICBjb25zdCBhdHRhY2tlciA9IG15Qm9hcmQuZmluZCgodSkgPT4gdT8udWlkID09PSBhdHRhY2tlclVpZCk7XG4gICAgaWYgKCFhdHRhY2tlciB8fCBhdHRhY2tlci5ocCA8PSAwKSByZXR1cm4gbnVsbDtcblxuICAgIGNvbnN0IGF0dGFja2VyRmFjaW5nID0gYXR0YWNrZXJTaWRlID09PSAncGxheWVyJyA/IHRoaXMucGxheWVyRmFjaW5nIDogdGhpcy5lbmVteUZhY2luZztcbiAgICBjb25zdCBkZWZlbmRlckZhY2luZyA9IGVuZW15U2lkZSA9PT0gJ3BsYXllcicgPyB0aGlzLnBsYXllckZhY2luZyA6IHRoaXMuZW5lbXlGYWNpbmc7XG4gICAgY29uc3QgZGVmZW5kZXJGYWNlQ2VsbHMgPSBGQUNJTkdfQ0VMTFNbZGVmZW5kZXJGYWNpbmddO1xuICAgIGNvbnN0IG9wcFZlaGljbGUgPSBvcHBCb2FyZFtDRU5URVJfQ0VMTF07XG5cbiAgICBpZiAoYXR0YWNrZXIuaXNWZWhpY2xlKSB7XG4gICAgICByZXR1cm4gdGhpcy5yZXNvbHZlVmVoaWNsZUF0dGFjayhhdHRhY2tlciwgZW5lbXlTaWRlLCBvcHBCb2FyZCwgZGVmZW5kZXJGYWNlQ2VsbHMsIG9wcFZlaGljbGUpO1xuICAgIH1cblxuICAgIGNvbnN0IHRhcmdldHMgPSB0aGlzLnNlbGVjdFRhcmdldHNBY3Jvc3NGYWNlKFxuICAgICAgYXR0YWNrZXIsXG4gICAgICBvcHBCb2FyZCxcbiAgICAgIGRlZmVuZGVyRmFjZUNlbGxzLFxuICAgICAgb3BwVmVoaWNsZSxcbiAgICAgIGF0dGFja2VyRmFjaW5nLFxuICAgICAgZGVmZW5kZXJGYWNpbmdcbiAgICApO1xuICAgIGNvbnN0IHNpZGVMYWJlbCA9IGF0dGFja2VyU2lkZSA9PT0gJ3BsYXllcicgPyAnXHU4MUVBXHU4RUNEJyA6ICdcdTY1NzVcdThFQ0QnO1xuICAgIGNvbnN0IGZzUHJlZml4ID0gYXR0YWNrZXIuZmlyc3RTdHJpa2UgPyAnXHUyNkExW1x1NTE0OFx1NTIzNl0gJyA6ICcnO1xuXG4gICAgaWYgKHRhcmdldHMubGVuZ3RoID09PSAwKSB7XG4gICAgICBsZXQgbWlzc1RleHQgPSBgJHtmc1ByZWZpeH0ke3NpZGVMYWJlbH1cdTMwMEMke2F0dGFja2VyLmRlZi5uYW1lfVx1MzAwRFx1MzA2RVx1NjUzQlx1NjQ4M1x1MzA2Rlx1NjcwOVx1NTJCOVx1MzA2QVx1NzZFRVx1NkExOVx1MzA2Qlx1NUM0QVx1MzA0Qlx1MzA2QVx1MzA0Qlx1MzA2M1x1MzA1Rlx1RkYwOFx1NTczMFx1NEUwQVx1OEZEMVx1NjNBNVx1MzA2Rlx1N0E3QVx1NEUyRFx1NEUwRFx1NTNFRlx1RkYwOVx1MzAwMmA7XG4gICAgICBpZiAoYXR0YWNrZXIuYXR0YWNrUmFuZ2UgPT09ICdsaW5lJykge1xuICAgICAgICBjb25zdCBsaW5lQ2VsbHMgPSBnZXRGb3J3YXJkTGluZUNlbGxzKFxuICAgICAgICAgIGF0dGFja2VyLnNpZGUsXG4gICAgICAgICAgYXR0YWNrZXIuY2VsbEluZGV4LFxuICAgICAgICAgIGF0dGFja2VyRmFjaW5nLFxuICAgICAgICAgIGRlZmVuZGVyRmFjaW5nXG4gICAgICAgICk7XG4gICAgICAgIGNvbnN0IGhhc0FueVVuaXRJbkxpbmUgPSBsaW5lQ2VsbHMuc29tZSgoYykgPT4ge1xuICAgICAgICAgIGNvbnN0IHUgPSBvcHBCb2FyZFtjXTtcbiAgICAgICAgICByZXR1cm4gdSAhPT0gbnVsbCAmJiB1LmhwID4gMDtcbiAgICAgICAgfSk7XG4gICAgICAgIG1pc3NUZXh0ID0gaGFzQW55VW5pdEluTGluZVxuICAgICAgICAgID8gYCR7ZnNQcmVmaXh9JHtzaWRlTGFiZWx9XHUzMDBDJHthdHRhY2tlci5kZWYubmFtZX1cdTMwMERcdTMwNkVcdTUyNERcdTY1QjlcdTc2RjRcdTdEREEzXHUzMERFXHUzMEI5XHU2NTNCXHU2NDgzXHUzMDZGXHU2NzA5XHU1MkI5XHUzMDZBXHU3NkVFXHU2QTE5XHUzMDZCXHU1QzRBXHUzMDRCXHUzMDZBXHUzMDRCXHUzMDYzXHUzMDVGXHVGRjA4XHU1NzMwXHU0RTBBXHU4RkQxXHU2M0E1XHUzMDZGXHU3QTdBXHU0RTJEXHU0RTBEXHU1M0VGXHVGRjA5XHUzMDAyYFxuICAgICAgICAgIDogYCR7ZnNQcmVmaXh9JHtzaWRlTGFiZWx9XHUzMDBDJHthdHRhY2tlci5kZWYubmFtZX1cdTMwMERcdTMwNkVcdTUyNERcdTY1QjlcdTc2RjRcdTdEREEzXHUzMERFXHUzMEI5XHUzMDZCXHU2NTc1XHUzMDRDXHUzMDRBXHUzMDg5XHUzMDVBXHU3QTdBXHU2MzJGXHUzMDhBXHUzMDU3XHUzMDVGXHUzMDAyYDtcbiAgICAgIH1cbiAgICAgIHJldHVybiB7XG4gICAgICAgIGF0dGFja2VyVWlkOiBhdHRhY2tlci51aWQsXG4gICAgICAgIGF0dGFja2VyU2lkZSxcbiAgICAgICAgYXR0YWNrZXJDZWxsOiBhdHRhY2tlci5jZWxsSW5kZXgsXG4gICAgICAgIGF0dGFja2VySXNWZWhpY2xlOiBmYWxzZSxcbiAgICAgICAgYXR0YWNrZXJGaXJzdFN0cmlrZTogQm9vbGVhbihhdHRhY2tlci5maXJzdFN0cmlrZSksXG4gICAgICAgIGF0dGFja1R5cGU6IGF0dGFja2VyLmF0dGFja1R5cGUsXG4gICAgICAgIGhpdHM6IFtdLFxuICAgICAgICBsb2dUZXh0OiBtaXNzVGV4dCxcbiAgICAgICAgbG9nS2luZDogJ2luZm8nLFxuICAgICAgfTtcbiAgICB9XG5cbiAgICBjb25zdCBoaXRzOiBDb21iYXRUYXJnZXRIaXRbXSA9IFtdO1xuICAgIGNvbnN0IGhpdFN1bW1hcmllczogc3RyaW5nW10gPSBbXTtcbiAgICBjb25zdCBleHRyYUxvZ3M6IHsgdGV4dDogc3RyaW5nOyBraW5kOiBCYXR0bGVMb2dFbnRyeVsna2luZCddIH1bXSA9IFtdO1xuICAgIGxldCBlbmVteVVuaXRzS2lsbGVkVGhpc0F0dGFjayA9IDA7XG5cbiAgICBmb3IgKGNvbnN0IHRhcmdldCBvZiB0YXJnZXRzKSB7XG4gICAgICBjb25zdCBwcmVIcCA9IHRhcmdldC5ocDtcbiAgICAgIGNvbnN0IHsgYW1vdW50LCBib251c1RleHQgfSA9IGNvbXB1dGVEYW1hZ2UoYXR0YWNrZXIsIHRhcmdldCk7XG4gICAgICB0YXJnZXQuaHAgPSBNYXRoLm1heCgwLCB0YXJnZXQuaHAgLSBhbW91bnQpO1xuICAgICAgY29uc3Qga2lsbGVkID0gdGFyZ2V0LmhwIDw9IDA7XG5cbiAgICAgIGlmIChraWxsZWQgJiYgIXRhcmdldC5pc1ZlaGljbGUpIHtcbiAgICAgICAgb3BwQm9hcmRbdGFyZ2V0LmNlbGxJbmRleF0gPSBudWxsO1xuICAgICAgICB0aGlzLnN5bmNCb2FyZEF1cmFzKGVuZW15U2lkZSk7XG4gICAgICAgIGVuZW15VW5pdHNLaWxsZWRUaGlzQXR0YWNrICs9IDE7XG4gICAgICAgIGlmIChhdHRhY2tlclNpZGUgPT09ICdwbGF5ZXInKSB7XG4gICAgICAgICAgdGhpcy5lbmVtaWVzRGVmZWF0ZWQgKz0gMTtcbiAgICAgICAgICB0aGlzLnNjb3JlICs9IHRhcmdldC5kZWYuY29zdCA+PSA2ID8gMTYwIDogMTAwO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgICBpZiAodGFyZ2V0LmlzVmVoaWNsZSAmJiBhdHRhY2tlclNpZGUgPT09ICdwbGF5ZXInKSB7XG4gICAgICAgIHRoaXMuc2NvcmUgKz0gYW1vdW50ICogMzA7XG4gICAgICB9XG5cbiAgICAgIGhpdHMucHVzaCh7XG4gICAgICAgIHNpZGU6IGVuZW15U2lkZSxcbiAgICAgICAgY2VsbDogdGFyZ2V0LmNlbGxJbmRleCxcbiAgICAgICAgYW1vdW50LFxuICAgICAgICBib251c1RleHQsXG4gICAgICAgIGtpbGxlZCxcbiAgICAgIH0pO1xuXG4gICAgICBjb25zdCB0YWcgPSBib251c1RleHQgPyBgKCR7Ym9udXNUZXh0fSlgIDogJyc7XG4gICAgICBjb25zdCBraWxsVGFnID0ga2lsbGVkID8gJ1x1MzAxMFx1NjQ4M1x1NzgzNFx1MzAxMScgOiAnJztcbiAgICAgIGNvbnN0IHRhcmdldE5hbWUgPSB0YXJnZXQuaXNWZWhpY2xlXG4gICAgICAgID8gZW5lbXlTaWRlID09PSAnZW5lbXknXG4gICAgICAgICAgPyBgXHU2NTc1JHt0aGlzLmVuZW15VmVoaWNsZURlZi5zaG9ydE5hbWV9YFxuICAgICAgICAgIDogYFx1ODFFQVx1OEVDRCR7dGhpcy5wbGF5ZXJWZWhpY2xlRGVmLnNob3J0TmFtZX1gXG4gICAgICAgIDogdGFyZ2V0LmRlZi5uYW1lO1xuICAgICAgaGl0U3VtbWFyaWVzLnB1c2goYCR7dGFyZ2V0TmFtZX1cdTMwNkIke2Ftb3VudH0ke3RhZ30ke2tpbGxUYWd9YCk7XG5cbiAgICAgIGlmICh0YXJnZXQuaXNWZWhpY2xlKSB7XG4gICAgICAgIGNvbnN0IHN1bW1hcnkgPSBgJHtmc1ByZWZpeH0ke3NpZGVMYWJlbH1cdTMwMEMke2F0dGFja2VyLmRlZi5uYW1lfVx1MzAwRCgke0FUVEFDS19UWVBFX0xBQkVMW2F0dGFja2VyLmF0dGFja1R5cGVdfS8ke0FUVEFDS19SQU5HRV9MQUJFTFthdHRhY2tlci5hdHRhY2tSYW5nZV19KSBcdTIxOTIgJHt0YXJnZXROYW1lfVx1MzA2QiR7YW1vdW50fSR7dGFnfVx1MzBDMFx1MzBFMVx1MzBGQ1x1MzBCOCR7a2lsbFRhZ31gO1xuICAgICAgICBpZiAoZW5lbXlTaWRlID09PSAnZW5lbXknKSB7XG4gICAgICAgICAgdGhpcy5sYXN0RW5lbXlWZWhpY2xlSGl0ID0gc3VtbWFyeTtcbiAgICAgICAgfSBlbHNlIHtcbiAgICAgICAgICB0aGlzLmxhc3RQbGF5ZXJWZWhpY2xlSGl0ID0gc3VtbWFyeTtcbiAgICAgICAgfVxuICAgICAgfVxuXG4gICAgICAvLyBQaWVyY2Ugb3ZlcmZsb3c6IG9uICdmcm9udCcgYXR0YWNrLCBpZiBub24tdmVoaWNsZSB0YXJnZXQgaXMga2lsbGVkIHdpdGggZXhjZXNzIGRhbWFnZSxcbiAgICAgIC8vIGV4Y2VzcyBkYW1hZ2UgcGllcmNlcyBpbnRvIHRoZSBvcHBvc2luZyB2ZWhpY2xlIVxuICAgICAgaWYgKFxuICAgICAgICBhdHRhY2tlci5waWVyY2UgJiZcbiAgICAgICAgYXR0YWNrZXIuYXR0YWNrUmFuZ2UgPT09ICdmcm9udCcgJiZcbiAgICAgICAgIXRhcmdldC5pc1ZlaGljbGUgJiZcbiAgICAgICAga2lsbGVkICYmXG4gICAgICAgIGFtb3VudCA+IHByZUhwICYmXG4gICAgICAgIG9wcFZlaGljbGUgJiZcbiAgICAgICAgb3BwVmVoaWNsZS5ocCA+IDBcbiAgICAgICkge1xuICAgICAgICBjb25zdCBvdmVyZmxvdyA9IGFtb3VudCAtIHByZUhwO1xuICAgICAgICBvcHBWZWhpY2xlLmhwID0gTWF0aC5tYXgoMCwgb3BwVmVoaWNsZS5ocCAtIG92ZXJmbG93KTtcbiAgICAgICAgY29uc3QgdmVoS2lsbGVkID0gb3BwVmVoaWNsZS5ocCA8PSAwO1xuICAgICAgICBpZiAoYXR0YWNrZXJTaWRlID09PSAncGxheWVyJykge1xuICAgICAgICAgIHRoaXMuc2NvcmUgKz0gb3ZlcmZsb3cgKiAzMDtcbiAgICAgICAgfVxuICAgICAgICBoaXRzLnB1c2goe1xuICAgICAgICAgIHNpZGU6IGVuZW15U2lkZSxcbiAgICAgICAgICBjZWxsOiBDRU5URVJfQ0VMTCxcbiAgICAgICAgICBhbW91bnQ6IG92ZXJmbG93LFxuICAgICAgICAgIGJvbnVzVGV4dDogJ1x1OENBQlx1OTAxQVx1NEY1OVx1NTI3MCEnLFxuICAgICAgICAgIGtpbGxlZDogdmVoS2lsbGVkLFxuICAgICAgICB9KTtcbiAgICAgICAgY29uc3Qgdk5hbWUgPVxuICAgICAgICAgIGVuZW15U2lkZSA9PT0gJ2VuZW15J1xuICAgICAgICAgICAgPyBgXHU2NTc1JHt0aGlzLmVuZW15VmVoaWNsZURlZi5zaG9ydE5hbWV9YFxuICAgICAgICAgICAgOiBgXHU4MUVBXHU4RUNEJHt0aGlzLnBsYXllclZlaGljbGVEZWYuc2hvcnROYW1lfWA7XG4gICAgICAgIGV4dHJhTG9ncy5wdXNoKHtcbiAgICAgICAgICB0ZXh0OiBgXHUzMDEwXHUyN0I2XHU4Q0FCXHU5MDFBXHU0RjU5XHU1MjcwXHUzMDExXHUzMDBDJHthdHRhY2tlci5kZWYubmFtZX1cdTMwMERcdTMwNkVcdTRGNTlcdTUyNzBcdTMwQzBcdTMwRTFcdTMwRkNcdTMwQjhcdTMwNEMke3ZOYW1lfVx1MzA3OCR7b3ZlcmZsb3d9XHU4Q0FCXHU5MDFBJHt2ZWhLaWxsZWQgPyAnXHUzMDEwXHU2NDgzXHU3ODM0XHUzMDExJyA6ICcnfVx1RkYwMWAsXG4gICAgICAgICAga2luZDogYXR0YWNrZXJTaWRlID09PSAncGxheWVyJyA/ICdwbGF5ZXInIDogJ2VuZW15JyxcbiAgICAgICAgfSk7XG4gICAgICAgIGNvbnN0IHN1bW1hcnkgPSBgXHUzMDEwXHU4Q0FCXHU5MDFBXHU0RjU5XHU1MjcwXHUzMDExJHtzaWRlTGFiZWx9XHUzMDBDJHthdHRhY2tlci5kZWYubmFtZX1cdTMwMERcdTIxOTIgJHt2TmFtZX1cdTMwNkIke292ZXJmbG93fVx1MzBDMFx1MzBFMVx1MzBGQ1x1MzBCOCR7dmVoS2lsbGVkID8gJ1x1MzAxMFx1NjQ4M1x1NzgzNFx1MzAxMScgOiAnJ31gO1xuICAgICAgICBpZiAoZW5lbXlTaWRlID09PSAnZW5lbXknKSB0aGlzLmxhc3RFbmVteVZlaGljbGVIaXQgPSBzdW1tYXJ5O1xuICAgICAgICBlbHNlIHRoaXMubGFzdFBsYXllclZlaGljbGVIaXQgPSBzdW1tYXJ5O1xuICAgICAgfVxuICAgIH1cblxuICAgIC8vIFRyaWdnZXIgT24tS2lsbCBlZmZlY3RzIGlmIGFueSBlbmVteSB1bml0IHdhcyBraWxsZWRcbiAgICBpZiAoZW5lbXlVbml0c0tpbGxlZFRoaXNBdHRhY2sgPiAwICYmIGF0dGFja2VyLm9uS2lsbEVmZmVjdCAmJiBhdHRhY2tlci5ocCA+IDApIHtcbiAgICAgIGNvbnN0IGVmZiA9IGF0dGFja2VyLm9uS2lsbEVmZmVjdDtcbiAgICAgIGNvbnN0IHRvdGFsQW1vdW50ID0gZWZmLmFtb3VudCAqIGVuZW15VW5pdHNLaWxsZWRUaGlzQXR0YWNrO1xuICAgICAgY29uc3QgbXlWZWggPSBteUJvYXJkW0NFTlRFUl9DRUxMXTtcbiAgICAgIGNvbnN0IGxvZ0tpbmQ6IEJhdHRsZUxvZ0VudHJ5WydraW5kJ10gPSBhdHRhY2tlclNpZGUgPT09ICdwbGF5ZXInID8gJ3BsYXllcicgOiAnZW5lbXknO1xuXG4gICAgICBpZiAoZWZmLnR5cGUgPT09ICdnYWluX21hbmEnKSB7XG4gICAgICAgIGlmIChhdHRhY2tlclNpZGUgPT09ICdwbGF5ZXInKSB7XG4gICAgICAgICAgdGhpcy5wbGF5ZXJOZXh0VHVybkJvbnVzTWFuYSArPSB0b3RhbEFtb3VudDtcbiAgICAgICAgfVxuICAgICAgICBleHRyYUxvZ3MucHVzaCh7XG4gICAgICAgICAgdGV4dDogYFx1MzAxMFx1MjYwNVx1NjQ4M1x1NzgzNFx1NjY0Mlx1MzAxMSR7c2lkZUxhYmVsfVx1MzAwQyR7YXR0YWNrZXIuZGVmLm5hbWV9XHUzMDBEXHUyMTkyIFx1NkIyMVx1MzBCRlx1MzBGQ1x1MzBGM1x1OTU4Qlx1NTlDQlx1MzBCM1x1MzBCOVx1MzBDOCske3RvdGFsQW1vdW50fVx1RkYwMWAsXG4gICAgICAgICAga2luZDogbG9nS2luZCxcbiAgICAgICAgfSk7XG4gICAgICB9IGVsc2UgaWYgKGVmZi50eXBlID09PSAnaGVhbF92ZWhpY2xlJyAmJiBteVZlaCAmJiBteVZlaC5ocCA+IDApIHtcbiAgICAgICAgY29uc3QgYWN0dWFsSGVhbCA9IE1hdGgubWluKHRvdGFsQW1vdW50LCBteVZlaC5tYXhIcCAtIG15VmVoLmhwKTtcbiAgICAgICAgbXlWZWguaHAgKz0gYWN0dWFsSGVhbDtcbiAgICAgICAgaWYgKGFjdHVhbEhlYWwgPiAwKSB7XG4gICAgICAgICAgZXh0cmFMb2dzLnB1c2goe1xuICAgICAgICAgICAgdGV4dDogYFx1MzAxMFx1MjYwNVx1NjQ4M1x1NzgzNFx1NjY0Mlx1MzAxMSR7c2lkZUxhYmVsfVx1MzAwQyR7YXR0YWNrZXIuZGVmLm5hbWV9XHUzMDBEXHUyMTkyICR7c2lkZUxhYmVsfVx1MzBEM1x1MzBGQ1x1MzBBRlx1MzBFQkhQXHUzMDkyKyR7YWN0dWFsSGVhbH1cdTU2REVcdTVGQTlcdUZGMDFgLFxuICAgICAgICAgICAga2luZDogbG9nS2luZCxcbiAgICAgICAgICB9KTtcbiAgICAgICAgfVxuICAgICAgfSBlbHNlIGlmIChlZmYudHlwZSA9PT0gJ2RhbWFnZV92ZWhpY2xlJyAmJiBvcHBWZWhpY2xlICYmIG9wcFZlaGljbGUuaHAgPiAwKSB7XG4gICAgICAgIG9wcFZlaGljbGUuaHAgPSBNYXRoLm1heCgwLCBvcHBWZWhpY2xlLmhwIC0gdG90YWxBbW91bnQpO1xuICAgICAgICBjb25zdCB2ZWhLaWxsZWQgPSBvcHBWZWhpY2xlLmhwIDw9IDA7XG4gICAgICAgIGlmIChhdHRhY2tlclNpZGUgPT09ICdwbGF5ZXInKSB7XG4gICAgICAgICAgdGhpcy5zY29yZSArPSB0b3RhbEFtb3VudCAqIDMwO1xuICAgICAgICB9XG4gICAgICAgIGhpdHMucHVzaCh7XG4gICAgICAgICAgc2lkZTogZW5lbXlTaWRlLFxuICAgICAgICAgIGNlbGw6IENFTlRFUl9DRUxMLFxuICAgICAgICAgIGFtb3VudDogdG90YWxBbW91bnQsXG4gICAgICAgICAgYm9udXNUZXh0OiAnXHU2NDgzXHU3ODM0XHU4RkZEXHU2NDgzIScsXG4gICAgICAgICAga2lsbGVkOiB2ZWhLaWxsZWQsXG4gICAgICAgIH0pO1xuICAgICAgICBjb25zdCB2TmFtZSA9XG4gICAgICAgICAgZW5lbXlTaWRlID09PSAnZW5lbXknXG4gICAgICAgICAgICA/IGBcdTY1NzUke3RoaXMuZW5lbXlWZWhpY2xlRGVmLnNob3J0TmFtZX1gXG4gICAgICAgICAgICA6IGBcdTgxRUFcdThFQ0Qke3RoaXMucGxheWVyVmVoaWNsZURlZi5zaG9ydE5hbWV9YDtcbiAgICAgICAgZXh0cmFMb2dzLnB1c2goe1xuICAgICAgICAgIHRleHQ6IGBcdTMwMTBcdTI2MDVcdTY0ODNcdTc4MzRcdTY2NDJcdTMwMTEke3NpZGVMYWJlbH1cdTMwMEMke2F0dGFja2VyLmRlZi5uYW1lfVx1MzAwRFx1MjE5MiAke3ZOYW1lfVx1MzA3OFx1OEZGRFx1NTJBMCR7dG90YWxBbW91bnR9XHUzMEMwXHUzMEUxXHUzMEZDXHUzMEI4JHt2ZWhLaWxsZWQgPyAnXHUzMDEwXHU2NDgzXHU3ODM0XHUzMDExJyA6ICcnfVx1RkYwMWAsXG4gICAgICAgICAga2luZDogbG9nS2luZCxcbiAgICAgICAgfSk7XG4gICAgICAgIGNvbnN0IHN1bW1hcnkgPSBgXHUzMDEwXHU2NDgzXHU3ODM0XHU2NjQyXHU4RkZEXHU2NDgzXHUzMDExJHtzaWRlTGFiZWx9XHUzMDBDJHthdHRhY2tlci5kZWYubmFtZX1cdTMwMERcdTIxOTIgJHt2TmFtZX1cdTMwNkIke3RvdGFsQW1vdW50fVx1MzBDMFx1MzBFMVx1MzBGQ1x1MzBCOCR7dmVoS2lsbGVkID8gJ1x1MzAxMFx1NjQ4M1x1NzgzNFx1MzAxMScgOiAnJ31gO1xuICAgICAgICBpZiAoZW5lbXlTaWRlID09PSAnZW5lbXknKSB0aGlzLmxhc3RFbmVteVZlaGljbGVIaXQgPSBzdW1tYXJ5O1xuICAgICAgICBlbHNlIHRoaXMubGFzdFBsYXllclZlaGljbGVIaXQgPSBzdW1tYXJ5O1xuICAgICAgfSBlbHNlIGlmIChlZmYudHlwZSA9PT0gJ2J1ZmZfc2VsZl9hdCcpIHtcbiAgICAgICAgYXR0YWNrZXIucGVybWFuZW50QXRCb251cyA9IChhdHRhY2tlci5wZXJtYW5lbnRBdEJvbnVzID8/IDApICsgdG90YWxBbW91bnQ7XG4gICAgICAgIHRoaXMuc3luY0JvYXJkQXVyYXMoYXR0YWNrZXJTaWRlKTtcbiAgICAgICAgZXh0cmFMb2dzLnB1c2goe1xuICAgICAgICAgIHRleHQ6IGBcdTMwMTBcdTI2MDVcdTY0ODNcdTc4MzRcdTY2NDJcdTMwMTEke3NpZGVMYWJlbH1cdTMwMEMke2F0dGFja2VyLmRlZi5uYW1lfVx1MzAwRFx1MjE5MiBcdTgxRUFcdThFQUJcdTMwNkVBVFx1MzA0Qyske3RvdGFsQW1vdW50fVx1NUYzN1x1NTMxNlx1RkYwOFx1NzNGRVx1NTcyOEFUICR7YXR0YWNrZXIuYXR9XHVGRjA5XHVGRjAxYCxcbiAgICAgICAgICBraW5kOiBsb2dLaW5kLFxuICAgICAgICB9KTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICByZXR1cm4ge1xuICAgICAgYXR0YWNrZXJVaWQ6IGF0dGFja2VyLnVpZCxcbiAgICAgIGF0dGFja2VyU2lkZSxcbiAgICAgIGF0dGFja2VyQ2VsbDogYXR0YWNrZXIuY2VsbEluZGV4LFxuICAgICAgYXR0YWNrZXJJc1ZlaGljbGU6IGZhbHNlLFxuICAgICAgYXR0YWNrZXJGaXJzdFN0cmlrZTogQm9vbGVhbihhdHRhY2tlci5maXJzdFN0cmlrZSksXG4gICAgICBhdHRhY2tUeXBlOiBhdHRhY2tlci5hdHRhY2tUeXBlLFxuICAgICAgaGl0cyxcbiAgICAgIGV4dHJhTG9nczogZXh0cmFMb2dzLmxlbmd0aCA+IDAgPyBleHRyYUxvZ3MgOiB1bmRlZmluZWQsXG4gICAgICBsb2dUZXh0OiBgJHtmc1ByZWZpeH0ke3NpZGVMYWJlbH1cdTMwMEMke2F0dGFja2VyLmRlZi5uYW1lfVx1MzAwRCgke0FUVEFDS19UWVBFX0xBQkVMW2F0dGFja2VyLmF0dGFja1R5cGVdfS8ke0FUVEFDS19SQU5HRV9MQUJFTFthdHRhY2tlci5hdHRhY2tSYW5nZV19KSBcdTIxOTIgJHtoaXRTdW1tYXJpZXMuam9pbignXHUzMDAxJyl9YCxcbiAgICAgIGxvZ0tpbmQ6IGF0dGFja2VyU2lkZSA9PT0gJ3BsYXllcicgPyAncGxheWVyJyA6ICdlbmVteScsXG4gICAgfTtcbiAgfVxuXG4gIHByaXZhdGUgcmVzb2x2ZVZlaGljbGVBdHRhY2soXG4gICAgdmVoaWNsZTogQm9hcmRVbml0LFxuICAgIGVuZW15U2lkZTogQm9hcmRTaWRlLFxuICAgIG9wcEJvYXJkOiAoQm9hcmRVbml0IHwgbnVsbClbXSxcbiAgICBmYWNlQ2VsbHM6IFtudW1iZXIsIG51bWJlciwgbnVtYmVyXSxcbiAgICBvcHBWZWhpY2xlOiBCb2FyZFVuaXQgfCBudWxsXG4gICk6IENvbWJhdEV2ZW50IHtcbiAgICBjb25zdCBmYWNlRW5lbWllcyA9IGZhY2VDZWxsc1xuICAgICAgLm1hcCgoYykgPT4gb3BwQm9hcmRbY10pXG4gICAgICAuZmlsdGVyKCh1KTogdSBpcyBCb2FyZFVuaXQgPT4gdSAhPT0gbnVsbCAmJiB1LmhwID4gMCk7XG5cbiAgICBjb25zdCB0YXJnZXRzOiBCb2FyZFVuaXRbXSA9IFtdO1xuICAgIGxldCBtb2RlVGV4dCA9IHZlaGljbGUuZmlyc3RTdHJpa2UgPyAnXHUyNkExXHU1MTQ4XHU1MjM2XHU3QTgxXHU2NDgzXHU3ODMyXHU2NDgzJyA6ICdcdTYzRjRcdThCNzdcdTc4MzJcdTY0ODMnO1xuXG4gICAgaWYgKGZhY2VFbmVtaWVzLmxlbmd0aCA+IDApIHtcbiAgICAgIGNvbnN0IHBpY2tlZCA9IHRoaXMuc2h1ZmZsZShmYWNlRW5lbWllcykuc2xpY2UoMCwgTWF0aC5taW4oMiwgZmFjZUVuZW1pZXMubGVuZ3RoKSk7XG4gICAgICB0YXJnZXRzLnB1c2goLi4ucGlja2VkKTtcbiAgICB9IGVsc2UgaWYgKG9wcFZlaGljbGUgJiYgb3BwVmVoaWNsZS5ocCA+IDApIHtcbiAgICAgIHRhcmdldHMucHVzaChvcHBWZWhpY2xlKTtcbiAgICAgIG1vZGVUZXh0ID0gdmVoaWNsZS5maXJzdFN0cmlrZSA/ICdcdTI2QTFcdTcxMjFcdTk2MzJcdTUwOTlcdTk3NjJcdTMwNzhcdTUxNDhcdTUyMzZcdTc2RjRcdTY0ODMnIDogJ1x1NzEyMVx1OTYzMlx1NTA5OVx1OTc2Mlx1MzA3OFx1NzZGNFx1NjNBNVx1NzgzMlx1NjQ4Myc7XG4gICAgfVxuXG4gICAgY29uc3QgaGl0czogQ29tYmF0VGFyZ2V0SGl0W10gPSBbXTtcbiAgICBjb25zdCBoaXRTdW1tYXJpZXM6IHN0cmluZ1tdID0gW107XG5cbiAgICBjb25zdCB2ZWhMYWJlbCA9XG4gICAgICB2ZWhpY2xlLnNpZGUgPT09ICdwbGF5ZXInXG4gICAgICAgID8gYFx1ODFFQVx1OEVDRCR7dGhpcy5wbGF5ZXJWZWhpY2xlRGVmLnNob3J0TmFtZX1gXG4gICAgICAgIDogYFx1NjU3NVx1OEVDRCR7dGhpcy5lbmVteVZlaGljbGVEZWYuc2hvcnROYW1lfWA7XG5cbiAgICBmb3IgKGNvbnN0IHRhcmdldCBvZiB0YXJnZXRzKSB7XG4gICAgICBjb25zdCB7IGFtb3VudCwgYm9udXNUZXh0IH0gPSBjb21wdXRlRGFtYWdlKHZlaGljbGUsIHRhcmdldCk7XG4gICAgICB0YXJnZXQuaHAgPSBNYXRoLm1heCgwLCB0YXJnZXQuaHAgLSBhbW91bnQpO1xuICAgICAgY29uc3Qga2lsbGVkID0gdGFyZ2V0LmhwIDw9IDA7XG4gICAgICBpZiAoa2lsbGVkICYmICF0YXJnZXQuaXNWZWhpY2xlKSB7XG4gICAgICAgIG9wcEJvYXJkW3RhcmdldC5jZWxsSW5kZXhdID0gbnVsbDtcbiAgICAgICAgdGhpcy5zeW5jQm9hcmRBdXJhcyhlbmVteVNpZGUpO1xuICAgICAgICBpZiAodmVoaWNsZS5zaWRlID09PSAncGxheWVyJykge1xuICAgICAgICAgIHRoaXMuZW5lbWllc0RlZmVhdGVkICs9IDE7XG4gICAgICAgICAgdGhpcy5zY29yZSArPSB0YXJnZXQuZGVmLmNvc3QgPj0gNiA/IDE2MCA6IDEwMDtcbiAgICAgICAgfVxuICAgICAgfVxuICAgICAgaWYgKHRhcmdldC5pc1ZlaGljbGUgJiYgdmVoaWNsZS5zaWRlID09PSAncGxheWVyJykge1xuICAgICAgICB0aGlzLnNjb3JlICs9IGFtb3VudCAqIDMwO1xuICAgICAgfVxuXG4gICAgICBoaXRzLnB1c2goe1xuICAgICAgICBzaWRlOiBlbmVteVNpZGUsXG4gICAgICAgIGNlbGw6IHRhcmdldC5jZWxsSW5kZXgsXG4gICAgICAgIGFtb3VudCxcbiAgICAgICAgYm9udXNUZXh0OiB0YXJnZXQuaXNWZWhpY2xlID8gJ1x1NzZGNFx1NjQ4MyEnIDogYm9udXNUZXh0LFxuICAgICAgICBraWxsZWQsXG4gICAgICB9KTtcblxuICAgICAgY29uc3QgdGFnID0gYm9udXNUZXh0ID8gYCgke2JvbnVzVGV4dH0pYCA6ICcnO1xuICAgICAgY29uc3QgdGFyZ2V0TmFtZSA9IHRhcmdldC5pc1ZlaGljbGVcbiAgICAgICAgPyBlbmVteVNpZGUgPT09ICdlbmVteSdcbiAgICAgICAgICA/IGBcdTY1NzUke3RoaXMuZW5lbXlWZWhpY2xlRGVmLnNob3J0TmFtZX1gXG4gICAgICAgICAgOiBgXHU4MUVBXHU4RUNEJHt0aGlzLnBsYXllclZlaGljbGVEZWYuc2hvcnROYW1lfWBcbiAgICAgICAgOiB0YXJnZXQuZGVmLm5hbWU7XG4gICAgICBoaXRTdW1tYXJpZXMucHVzaChgJHt0YXJnZXROYW1lfVx1MzA2QiR7YW1vdW50fSR7dGFnfSR7a2lsbGVkID8gJ1x1MzAxMFx1NjQ4M1x1NzgzNFx1MzAxMScgOiAnJ31gKTtcblxuICAgICAgaWYgKHRhcmdldC5pc1ZlaGljbGUpIHtcbiAgICAgICAgY29uc3Qgc3VtbWFyeSA9IGBcdTMwMTAke3ZlaExhYmVsfVx1MzAxMSR7bW9kZVRleHR9IFx1MjE5MiAke3RhcmdldE5hbWV9XHUzMDZCJHthbW91bnR9JHt0YWd9XHUzMEMwXHUzMEUxXHUzMEZDXHUzMEI4JHtraWxsZWQgPyAnXHUzMDEwXHU2NDgzXHU3ODM0XHUzMDExJyA6ICcnfWA7XG4gICAgICAgIGlmIChlbmVteVNpZGUgPT09ICdlbmVteScpIHtcbiAgICAgICAgICB0aGlzLmxhc3RFbmVteVZlaGljbGVIaXQgPSBzdW1tYXJ5O1xuICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgIHRoaXMubGFzdFBsYXllclZlaGljbGVIaXQgPSBzdW1tYXJ5O1xuICAgICAgICB9XG4gICAgICB9XG4gICAgfVxuXG4gICAgcmV0dXJuIHtcbiAgICAgIGF0dGFja2VyVWlkOiB2ZWhpY2xlLnVpZCxcbiAgICAgIGF0dGFja2VyU2lkZTogdmVoaWNsZS5zaWRlLFxuICAgICAgYXR0YWNrZXJDZWxsOiBDRU5URVJfQ0VMTCxcbiAgICAgIGF0dGFja2VySXNWZWhpY2xlOiB0cnVlLFxuICAgICAgYXR0YWNrZXJGaXJzdFN0cmlrZTogQm9vbGVhbih2ZWhpY2xlLmZpcnN0U3RyaWtlKSxcbiAgICAgIGF0dGFja1R5cGU6ICdhb2UnLFxuICAgICAgaGl0cyxcbiAgICAgIGxvZ1RleHQ6IGBcdTMwMTAke3ZlaExhYmVsfVx1MzAxMSR7bW9kZVRleHR9IFx1MjE5MiAke2hpdFN1bW1hcmllcy5qb2luKCdcdTMwMDEnKX1gLFxuICAgICAgbG9nS2luZDogdmVoaWNsZS5zaWRlID09PSAncGxheWVyJyA/ICdwbGF5ZXInIDogJ2VuZW15JyxcbiAgICB9O1xuICB9XG5cbiAgcHJpdmF0ZSBzZWxlY3RUYXJnZXRzQWNyb3NzRmFjZShcbiAgICBhdHRhY2tlcjogQm9hcmRVbml0LFxuICAgIG9wcEJvYXJkOiAoQm9hcmRVbml0IHwgbnVsbClbXSxcbiAgICBkZWZlbmRlckZhY2VDZWxsczogW251bWJlciwgbnVtYmVyLCBudW1iZXJdLFxuICAgIG9wcFZlaGljbGU6IEJvYXJkVW5pdCB8IG51bGwsXG4gICAgYXR0YWNrZXJGYWNpbmc6IEZhY2luZ0RpcmVjdGlvbixcbiAgICBkZWZlbmRlckZhY2luZzogRmFjaW5nRGlyZWN0aW9uXG4gICk6IEJvYXJkVW5pdFtdIHtcbiAgICBjb25zdCBpc0hpdHRhYmxlID0gKHU6IEJvYXJkVW5pdCB8IG51bGwpOiB1IGlzIEJvYXJkVW5pdCA9PiB7XG4gICAgICBpZiAoIXUgfHwgdS5ocCA8PSAwKSByZXR1cm4gZmFsc2U7XG4gICAgICByZXR1cm4gY2FuSGl0VGFyZ2V0KGF0dGFja2VyLmF0dGFja1R5cGUsIGF0dGFja2VyLmF0dHJpYnV0ZSwgdS5hdHRyaWJ1dGUpO1xuICAgIH07XG5cbiAgICBjb25zdCBmYWNlTGl2aW5nQWxsID0gZGVmZW5kZXJGYWNlQ2VsbHNcbiAgICAgIC5tYXAoKGMpID0+IG9wcEJvYXJkW2NdKVxuICAgICAgLmZpbHRlcigodSk6IHUgaXMgQm9hcmRVbml0ID0+IHUgIT09IG51bGwgJiYgdS5ocCA+IDApO1xuICAgIGNvbnN0IGZhY2VIaXR0YWJsZSA9IGZhY2VMaXZpbmdBbGwuZmlsdGVyKCh1KSA9PiBpc0hpdHRhYmxlKHUpKTtcblxuICAgIGNvbnN0IG9wcG9zaW5nQ2VsbCA9IGdldE9wcG9zaW5nRmFjZUNlbGwoXG4gICAgICBhdHRhY2tlci5zaWRlLFxuICAgICAgYXR0YWNrZXIuY2VsbEluZGV4LFxuICAgICAgYXR0YWNrZXJGYWNpbmcsXG4gICAgICBkZWZlbmRlckZhY2luZ1xuICAgICk7XG4gICAgY29uc3QgZGlyZWN0T3BwID0gb3BwQm9hcmRbb3Bwb3NpbmdDZWxsXTtcblxuICAgIGlmIChhdHRhY2tlci5hdHRhY2tSYW5nZSA9PT0gJ2Fyb3VuZCcpIHtcbiAgICAgIGNvbnN0IHRhcmdldHM6IEJvYXJkVW5pdFtdID0gWy4uLmZhY2VIaXR0YWJsZV07XG4gICAgICBpZiAoZmFjZUxpdmluZ0FsbC5sZW5ndGggPD0gMSAmJiBpc0hpdHRhYmxlKG9wcFZlaGljbGUpKSB7XG4gICAgICAgIHRhcmdldHMucHVzaChvcHBWZWhpY2xlKTtcbiAgICAgIH1cbiAgICAgIHJldHVybiB0YXJnZXRzO1xuICAgIH1cblxuICAgIGlmIChhdHRhY2tlci5hdHRhY2tSYW5nZSA9PT0gJ2xpbmUnKSB7XG4gICAgICBjb25zdCBsaW5lQ2VsbHMgPSBnZXRGb3J3YXJkTGluZUNlbGxzKFxuICAgICAgICBhdHRhY2tlci5zaWRlLFxuICAgICAgICBhdHRhY2tlci5jZWxsSW5kZXgsXG4gICAgICAgIGF0dGFja2VyRmFjaW5nLFxuICAgICAgICBkZWZlbmRlckZhY2luZ1xuICAgICAgKTtcbiAgICAgIGNvbnN0IHRhcmdldHM6IEJvYXJkVW5pdFtdID0gW107XG4gICAgICBmb3IgKGNvbnN0IGNlbGwgb2YgbGluZUNlbGxzKSB7XG4gICAgICAgIGNvbnN0IHUgPSBvcHBCb2FyZFtjZWxsXTtcbiAgICAgICAgaWYgKGlzSGl0dGFibGUodSkpIHtcbiAgICAgICAgICB0YXJnZXRzLnB1c2godSk7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICAgIHJldHVybiB0YXJnZXRzO1xuICAgIH1cblxuICAgIC8vICdmcm9udCcgcmFuZ2U6XG4gICAgaWYgKGlzSGl0dGFibGUoZGlyZWN0T3BwKSkge1xuICAgICAgcmV0dXJuIFtkaXJlY3RPcHBdO1xuICAgIH1cbiAgICBpZiAoZmFjZUhpdHRhYmxlLmxlbmd0aCA+IDApIHtcbiAgICAgIHJldHVybiBbZmFjZUhpdHRhYmxlWzBdXTtcbiAgICB9XG4gICAgaWYgKGZhY2VMaXZpbmdBbGwubGVuZ3RoID09PSAwICYmIGlzSGl0dGFibGUob3BwVmVoaWNsZSkpIHtcbiAgICAgIHJldHVybiBbb3BwVmVoaWNsZV07XG4gICAgfVxuICAgIGlmICghZGlyZWN0T3BwICYmIGlzSGl0dGFibGUob3BwVmVoaWNsZSkpIHtcbiAgICAgIHJldHVybiBbb3BwVmVoaWNsZV07XG4gICAgfVxuICAgIHJldHVybiBbXTtcbiAgfVxuXG4gIHByaXZhdGUgZmluYWxpemVTdGFnZUNsZWFyKGRlY2lzaXZlQXR0YWNrOiBzdHJpbmcsIGlzSnVkZ2VXaW4gPSBmYWxzZSk6IHZvaWQge1xuICAgIGNvbnN0IHBIcCA9IHRoaXMuZ2V0UGxheWVyVmVoaWNsZUhwKCk7XG4gICAgY29uc3QgcE1heCA9IHRoaXMuZ2V0UGxheWVyVmVoaWNsZU1heEhwKCk7XG4gICAgY29uc3QgY2xlYXJCb251cyA9IGlzSnVkZ2VXaW5cbiAgICAgID8gMzUwICsgKHRoaXMuc3RhZ2UgLSAxKSAqIDE1MFxuICAgICAgOiA1MDAgKyAodGhpcy5zdGFnZSAtIDEpICogMjAwO1xuICAgIGNvbnN0IHNwZWVkQm9udXMgPSBNYXRoLm1heCgwLCAoTUFYX1RVUk5TIC0gdGhpcy50dXJuKSAqIDYwKTtcbiAgICBjb25zdCBocEJvbnVzID0gTWF0aC5tYXgoMCwgcEhwKSAqIDM1O1xuICAgIGNvbnN0IHN0YWdlVG90YWxCb251cyA9IGNsZWFyQm9udXMgKyBzcGVlZEJvbnVzICsgaHBCb251cztcblxuICAgIHRoaXMuc2NvcmUgKz0gc3RhZ2VUb3RhbEJvbnVzO1xuICAgIHRoaXMuc3RhZ2VzQ2xlYXJlZCArPSAxO1xuICAgIHRoaXMudG90YWxSdW5UdXJucyArPSB0aGlzLnR1cm47XG5cbiAgICBjb25zdCBocEJlZm9yZUhlYWwgPSBNYXRoLm1heCgwLCBwSHApO1xuICAgIGNvbnN0IGhwQWZ0ZXJIZWFsID0gTWF0aC5taW4ocE1heCwgTWF0aC5tYXgoU1RBR0VfQ0xFQVJfSEVBTCwgaHBCZWZvcmVIZWFsICsgU1RBR0VfQ0xFQVJfSEVBTCkpO1xuICAgIGNvbnN0IGhlYWxBbW91bnQgPSBocEFmdGVySGVhbCAtIGhwQmVmb3JlSGVhbDtcblxuICAgIGNvbnN0IHJld2FyZENob2ljZXMgPSBnZXRTdGFnZVJld2FyZENob2ljZXModGhpcy5zdGFnZSk7XG4gICAgdGhpcy5zdGFnZUNsZWFyU3VtbWFyeSA9IHtcbiAgICAgIHN0YWdlOiB0aGlzLnN0YWdlLFxuICAgICAgdHVybnNVc2VkOiB0aGlzLnR1cm4sXG4gICAgICBkZWNpc2l2ZUF0dGFjayxcbiAgICAgIGNsZWFyQm9udXMsXG4gICAgICBzcGVlZEJvbnVzLFxuICAgICAgaHBCb251cyxcbiAgICAgIHN0YWdlVG90YWxCb251cyxcbiAgICAgIHRvdGFsU2NvcmU6IHRoaXMuc2NvcmUsXG4gICAgICBocEJlZm9yZUhlYWwsXG4gICAgICBocEFmdGVySGVhbCxcbiAgICAgIGhwTWF4OiBwTWF4LFxuICAgICAgaGVhbEFtb3VudCxcbiAgICAgIHJld2FyZENob2ljZXMsXG4gICAgfTtcblxuICAgIC8vIFBhdXNlIG9uIGZpbmFsIGJvYXJkIHN0YXRlIHVudGlsIHRoZSBwbGF5ZXIgY2xpY2tzIFx1MzAwQ1x1MzBFQVx1MzBCNlx1MzBFQlx1MzBDOFx1MzA3OFx1MzAwRFxuICAgIHRoaXMucGhhc2UgPSAndmljdG9yeSc7XG4gICAgdGhpcy5zY3JlZW4gPSAncGxheWluZyc7XG5cbiAgICB0aGlzLmFkZExvZyhcbiAgICAgIGBcdTI2MDUgU1RBR0UgJHt0aGlzLnN0YWdlfSBcdTMwQUZcdTMwRUFcdTMwQTJcdUZGMDFcdUZGMDgrJHtzdGFnZVRvdGFsQm9udXN9IHB0XHVGRjFBXHU1MkREXHU1MjI5KyR7Y2xlYXJCb251c30gLyBcdTkwMUZcdTY1M0IrJHtzcGVlZEJvbnVzfSAvIFx1NkI4QkhQKyR7aHBCb251c31cdUZGMDlcdTdEMkZcdThBMDggJHt0aGlzLnNjb3JlfSBwdGAsXG4gICAgICAnc3lzdGVtJ1xuICAgICk7XG4gICAgdGhpcy5hZGRMb2coXG4gICAgICBgXHU2QjIxXHUzMEI5XHUzMEM2XHUzMEZDXHUzMEI4XHU5MDMyXHU1MUZBXHU2NjQyXHUzMDZCXHU4MUVBXHU4RUNEXHUzMEQzXHUzMEZDXHUzMEFGXHUzMEVCXHU0RkVFXHU1RkE5XHVGRjFBSFAgJHtocEJlZm9yZUhlYWx9IFx1MjE5MiAke2hwQWZ0ZXJIZWFsfS8ke3BNYXh9XHVGRjA4KyR7aGVhbEFtb3VudH1cdTU2REVcdTVGQTlcdUZGMDlgLFxuICAgICAgJ3BsYXllcidcbiAgICApO1xuICB9XG5cbiAgcHVibGljIGlzV2FpdGluZ0ZvclJlc3VsdCgpOiBib29sZWFuIHtcbiAgICByZXR1cm4gdGhpcy5zY3JlZW4gPT09ICdwbGF5aW5nJyAmJiAodGhpcy5waGFzZSA9PT0gJ3ZpY3RvcnknIHx8IHRoaXMucGhhc2UgPT09ICdkZWZlYXQnKTtcbiAgfVxuXG4gIHB1YmxpYyBvcGVuU3RhZ2VSZXN1bHQoKTogJ3Jld2FyZCcgfCAnZ2FtZW92ZXInIHwgbnVsbCB7XG4gICAgaWYgKHRoaXMuc2NyZWVuICE9PSAncGxheWluZycpIHJldHVybiBudWxsO1xuICAgIGlmICh0aGlzLnBoYXNlID09PSAndmljdG9yeScpIHtcbiAgICAgIGlmICh0aGlzLnN0YWdlQ2xlYXJTdW1tYXJ5KSB7XG4gICAgICAgIGNvbnN0IHBWZWggPSB0aGlzLnBsYXllckJvYXJkW0NFTlRFUl9DRUxMXTtcbiAgICAgICAgaWYgKHBWZWgpIHtcbiAgICAgICAgICBwVmVoLmhwID0gdGhpcy5zdGFnZUNsZWFyU3VtbWFyeS5ocEFmdGVySGVhbDtcbiAgICAgICAgfVxuICAgICAgfVxuICAgICAgdGhpcy5zY3JlZW4gPSAncmV3YXJkJztcbiAgICAgIHJldHVybiAncmV3YXJkJztcbiAgICB9XG4gICAgaWYgKHRoaXMucGhhc2UgPT09ICdkZWZlYXQnKSB7XG4gICAgICB0aGlzLnNjcmVlbiA9ICdnYW1lb3Zlcic7XG4gICAgICByZXR1cm4gJ2dhbWVvdmVyJztcbiAgICB9XG4gICAgcmV0dXJuIG51bGw7XG4gIH1cblxuICBwcml2YXRlIGZpbmFsaXplUmVwb3J0KG91dGNvbWU6ICd2aWN0b3J5JyB8ICdkZWZlYXQnLCBkZWNpc2l2ZUF0dGFjazogc3RyaW5nKTogdm9pZCB7XG4gICAgY29uc3QgcEhwID0gdGhpcy5nZXRQbGF5ZXJWZWhpY2xlSHAoKTtcbiAgICBjb25zdCBwTWF4ID0gdGhpcy5nZXRQbGF5ZXJWZWhpY2xlTWF4SHAoKTtcbiAgICBjb25zdCBlSHAgPSB0aGlzLmdldEVuZW15VmVoaWNsZUhwKCk7XG4gICAgY29uc3QgZU1heCA9IHRoaXMuZ2V0RW5lbXlWZWhpY2xlTWF4SHAoKTtcbiAgICB0aGlzLnRvdGFsUnVuVHVybnMgKz0gdGhpcy50dXJuO1xuXG4gICAgdGhpcy5tYXRjaFJlcG9ydCA9IHtcbiAgICAgIG91dGNvbWUsXG4gICAgICBkZWNpc2l2ZUF0dGFjayxcbiAgICAgIHN0YWdlUmVhY2hlZDogdGhpcy5zdGFnZSxcbiAgICAgIHN0YWdlc0NsZWFyZWQ6IHRoaXMuc3RhZ2VzQ2xlYXJlZCxcbiAgICAgIHRvdGFsVHVybnM6IHRoaXMudHVybixcbiAgICAgIHRvdGFsUnVuVHVybnM6IHRoaXMudG90YWxSdW5UdXJucyxcbiAgICAgIGVuZW1pZXNEZWZlYXRlZDogdGhpcy5lbmVtaWVzRGVmZWF0ZWQsXG4gICAgICBwbGF5ZXJWZWhpY2xlTmFtZTogdGhpcy5wbGF5ZXJWZWhpY2xlRGVmLm5hbWUsXG4gICAgICBwbGF5ZXJWZWhpY2xlSHA6IHBIcCxcbiAgICAgIHBsYXllclZlaGljbGVNYXhIcDogcE1heCxcbiAgICAgIGVuZW15VmVoaWNsZU5hbWU6IHRoaXMuZW5lbXlWZWhpY2xlRGVmLm5hbWUsXG4gICAgICBlbmVteVZlaGljbGVIcDogZUhwLFxuICAgICAgZW5lbXlWZWhpY2xlTWF4SHA6IGVNYXgsXG4gICAgICBzY29yZTogdGhpcy5zY29yZSxcbiAgICAgIGFjcXVpcmVkQ2FyZHM6IFsuLi50aGlzLmFjcXVpcmVkUmV3YXJkQ2FyZHNdLFxuICAgIH07XG5cbiAgICBjb25zdCBsYWJlbCA9IG91dGNvbWUgPT09ICd2aWN0b3J5JyA/ICdcdTUyRERcdTU2RTBcdTMwRUNcdTMwRERcdTMwRkNcdTMwQzgnIDogJ1x1NjU1N1x1NTZFMFx1MzBFQ1x1MzBERFx1MzBGQ1x1MzBDOCc7XG4gICAgdGhpcy5hZGRMb2coXG4gICAgICBgXHUzMDEwJHtsYWJlbH1cdTMwMTFcdTUyMzBcdTkwNTQgU1RBR0UgJHt0aGlzLnN0YWdlfSBcdUZGNUMgXHU3RDJGXHU4QTA4ICR7dGhpcy5zY29yZX0gcHQgXHVGRjVDIFx1NkM3QVx1MzA4MVx1NjI0Qlx1RkYxQSR7ZGVjaXNpdmVBdHRhY2t9YCxcbiAgICAgICdzeXN0ZW0nXG4gICAgKTtcbiAgfVxuXG4gIHB1YmxpYyBjaGVja091dGNvbWUoKTogJ3ZpY3RvcnknIHwgJ2RlZmVhdCcgfCBudWxsIHtcbiAgICBjb25zdCBlbmVteUhwID0gdGhpcy5nZXRFbmVteVZlaGljbGVIcCgpO1xuICAgIGNvbnN0IHBsYXllckhwID0gdGhpcy5nZXRQbGF5ZXJWZWhpY2xlSHAoKTtcblxuICAgIGlmIChlbmVteUhwIDw9IDAgJiYgcGxheWVySHAgPD0gMCkge1xuICAgICAgdGhpcy5hZGRMb2coYFx1NzZGOFx1OEEwRVx1MzA2MVx1MzA2RVx1NjcyQlx1MzAwMVNUQUdFICR7dGhpcy5zdGFnZX0gXHUzMDZFXHU2NTc1XHU4RUNEXHUzMEQzXHUzMEZDXHUzMEFGXHUzMEVCXHUzMDkyXHU1MTQ4XHUzMDZCXHU2NDgzXHU3ODM0XHVGRjAxYCwgJ3N5c3RlbScpO1xuICAgICAgdGhpcy5maW5hbGl6ZVN0YWdlQ2xlYXIodGhpcy5sYXN0RW5lbXlWZWhpY2xlSGl0LCBmYWxzZSk7XG4gICAgICByZXR1cm4gJ3ZpY3RvcnknO1xuICAgIH1cbiAgICBpZiAoZW5lbXlIcCA8PSAwKSB7XG4gICAgICB0aGlzLmFkZExvZyhgU1RBR0UgJHt0aGlzLnN0YWdlfSBcdTVCOENcdTUxNjhcdTUyRERcdTUyMjlcdUZGMDFcdTY1NzVcdThFQ0RcdTMwRDNcdTMwRkNcdTMwQUZcdTMwRUJcdTMwOTJcdTY0ODNcdTc4MzRcdTMwNTdcdTMwNUZcdUZGMDFgLCAnc3lzdGVtJyk7XG4gICAgICB0aGlzLmZpbmFsaXplU3RhZ2VDbGVhcih0aGlzLmxhc3RFbmVteVZlaGljbGVIaXQsIGZhbHNlKTtcbiAgICAgIHJldHVybiAndmljdG9yeSc7XG4gICAgfVxuICAgIGlmIChwbGF5ZXJIcCA8PSAwKSB7XG4gICAgICB0aGlzLnBoYXNlID0gJ2RlZmVhdCc7XG4gICAgICB0aGlzLnNjcmVlbiA9ICdwbGF5aW5nJztcbiAgICAgIHRoaXMuYWRkTG9nKGBTVEFHRSAke3RoaXMuc3RhZ2V9IFx1MzA2Qlx1MzA2Nlx1NjU1N1x1NTMxN1x1MjAyNiBcdTgxRUFcdThFQ0RcdTMwRDNcdTMwRkNcdTMwQUZcdTMwRUJcdTMwNENcdTY0ODNcdTc4MzRcdTMwNTVcdTMwOENcdTMwNjZcdTMwNTdcdTMwN0VcdTMwNjNcdTMwNUZcdTMwMDJgLCAnc3lzdGVtJyk7XG4gICAgICB0aGlzLmZpbmFsaXplUmVwb3J0KCdkZWZlYXQnLCB0aGlzLmxhc3RQbGF5ZXJWZWhpY2xlSGl0KTtcbiAgICAgIHJldHVybiAnZGVmZWF0JztcbiAgICB9XG4gICAgaWYgKHRoaXMudHVybiA+PSBNQVhfVFVSTlMgJiYgKHRoaXMucGhhc2UgPT09ICdiYXR0bGUnIHx8IHRoaXMucGhhc2UgPT09ICd0dXJuX2VuZCcpKSB7XG4gICAgICBjb25zdCBqdWRnZVRleHQgPSBgXHU4OThGXHU1QjlBJHtNQVhfVFVSTlN9XHUzMEJGXHUzMEZDXHUzMEYzXHU3RDQyXHU0RTg2XHUzMDZCXHUzMDg4XHUzMDhCXHU2QjhCSFBcdTUyMjRcdTVCOUFcdUZGMDhcdTgxRUFcdThFQ0QgJHtwbGF5ZXJIcH0gdnMgXHU2NTc1XHU4RUNEICR7ZW5lbXlIcH1cdUZGMDlgO1xuICAgICAgaWYgKHBsYXllckhwID4gZW5lbXlIcCkge1xuICAgICAgICB0aGlzLmFkZExvZyhcbiAgICAgICAgICBgXHU4OThGXHU1QjlBXHUzMEJGXHUzMEZDXHUzMEYzXHU3RDQyXHU0RTg2XHVGRjAxXHU2QjhCSFBcdTUyMjRcdTVCOUFcdTMwNjcgU1RBR0UgJHt0aGlzLnN0YWdlfSBcdTUyRERcdTUyMjlcdUZGMDhcdTgxRUFcdThFQ0QgJHtwbGF5ZXJIcH0gdnMgXHU2NTc1XHU4RUNEICR7ZW5lbXlIcH1cdUZGMDlgLFxuICAgICAgICAgICdzeXN0ZW0nXG4gICAgICAgICk7XG4gICAgICAgIHRoaXMuZmluYWxpemVTdGFnZUNsZWFyKGp1ZGdlVGV4dCwgdHJ1ZSk7XG4gICAgICAgIHJldHVybiAndmljdG9yeSc7XG4gICAgICB9XG4gICAgICB0aGlzLnBoYXNlID0gJ2RlZmVhdCc7XG4gICAgICB0aGlzLnNjcmVlbiA9ICdwbGF5aW5nJztcbiAgICAgIHRoaXMuYWRkTG9nKGBcdTg5OEZcdTVCOUFcdTMwQkZcdTMwRkNcdTMwRjNcdTdENDJcdTRFODZcdTIwMjYgXHU2QjhCSFBcdTUyMjRcdTVCOUFcdTMwNjdcdTY1NTdcdTUzMTdcdUZGMDhcdTgxRUFcdThFQ0QgJHtwbGF5ZXJIcH0gdnMgXHU2NTc1XHU4RUNEICR7ZW5lbXlIcH1cdUZGMDlgLCAnc3lzdGVtJyk7XG4gICAgICB0aGlzLmZpbmFsaXplUmVwb3J0KCdkZWZlYXQnLCBqdWRnZVRleHQpO1xuICAgICAgcmV0dXJuICdkZWZlYXQnO1xuICAgIH1cbiAgICByZXR1cm4gbnVsbDtcbiAgfVxuXG4gIHB1YmxpYyBhZHZhbmNlVG9OZXh0VHVybigpOiB2b2lkIHtcbiAgICB0aGlzLnR1cm4gKz0gMTtcbiAgICB0aGlzLmJhc2VNYXhNYW5hID0gTWF0aC5taW4oTUFYX01BTkFfQ0FQLCB0aGlzLmJhc2VNYXhNYW5hICsgMSk7XG4gICAgdGhpcy5tYXhNYW5hID0gdGhpcy5nZXRTaWRlTWF4TWFuYSgncGxheWVyJyk7XG4gICAgY29uc3QgYm9udXNNYW5hID0gdGhpcy5wbGF5ZXJOZXh0VHVybkJvbnVzTWFuYTtcbiAgICB0aGlzLnBsYXllck5leHRUdXJuQm9udXNNYW5hID0gMDtcbiAgICB0aGlzLm1hbmEgPSB0aGlzLm1heE1hbmEgKyBib251c01hbmE7XG4gICAgdGhpcy5waGFzZSA9ICdkZXBsb3knO1xuICAgIHRoaXMuc2VsZWN0ZWRIYW5kSW5kZXggPSBudWxsO1xuICAgIHRoaXMucGxheWVyRmFjaW5nID0gbnVsbDtcbiAgICB0aGlzLmVuZW15RmFjaW5nID0gbnVsbDtcbiAgICBmb3IgKGNvbnN0IHUgb2YgdGhpcy5wbGF5ZXJCb2FyZCkge1xuICAgICAgaWYgKHUpIHUuanVzdERlcGxveWVkID0gZmFsc2U7XG4gICAgfVxuICAgIGZvciAoY29uc3QgdSBvZiB0aGlzLmVuZW15Qm9hcmQpIHtcbiAgICAgIGlmICh1KSB1Lmp1c3REZXBsb3llZCA9IGZhbHNlO1xuICAgIH1cbiAgICB0aGlzLmRyYXdDYXJkcygyKTtcbiAgICBjb25zdCBjbWRUYWcgPSB0aGlzLnBsYXllclZlaGljbGVEZWYuaWQgPT09ICdjb21tYW5kJyA/ICcgW1x1OUI1NFx1NUMwRVx1NTNGOFx1NEVFNCsxXScgOiAnJztcbiAgICBjb25zdCBoZWF2eVRhZyA9IHRoaXMucGxheWVyVmVoaWNsZURlZi5pZCA9PT0gJ2hlYXZ5JyA/ICcgW1x1OTFDRFx1ODhDNVx1NEUwQVx1OTY1MDddJyA6ICcnO1xuICAgIGNvbnN0IGJvbnVzVGFnID0gYm9udXNNYW5hID4gMCA/IGAgW1x1NjQ4M1x1NzgzNFx1MzBEQ1x1MzBGQ1x1MzBDQVx1MzBCOSske2JvbnVzTWFuYX1dYCA6ICcnO1xuICAgIHRoaXMuYWRkTG9nKFxuICAgICAgYFx1MjAxNVx1MjAxNSBcdTMwQkZcdTMwRkNcdTMwRjMgJHt0aGlzLnR1cm59IFx1OTU4Qlx1NTlDQlx1RkYwOFx1MzBCM1x1MzBCOVx1MzBDOCAke3RoaXMubWFuYX0vJHt0aGlzLm1heE1hbmF9JHtjbWRUYWd9JHtoZWF2eVRhZ30ke2JvbnVzVGFnfVx1RkYwOVx1MjAxNVx1MjAxNWAsXG4gICAgICAnc3lzdGVtJ1xuICAgICk7XG4gIH1cblxuICBwdWJsaWMgY2VsbExhYmVsKGNlbGxJbmRleDogbnVtYmVyKTogc3RyaW5nIHtcbiAgICBjb25zdCBsYWJlbHMgPSBbJ1x1NTMxN1x1ODk3RicsICdcdTUzMTcnLCAnXHU1MzE3XHU2NzcxJywgJ1x1ODk3RicsICdcdTRFMkRcdTU5MkUnLCAnXHU2NzcxJywgJ1x1NTM1N1x1ODk3RicsICdcdTUzNTcnLCAnXHU1MzU3XHU2NzcxJ107XG4gICAgcmV0dXJuIGxhYmVsc1tjZWxsSW5kZXhdID8/IGAke2NlbGxJbmRleCArIDF9YDtcbiAgfVxufVxuIiwgImV4cG9ydCBjb25zdCBXT1JMRF9GTEFWT1JfTElORVM6IHJlYWRvbmx5IHN0cmluZ1tdID0gW1xuICAnXHU1M0U0XHUzMDZFXHU5QjU0XHU1QzBFXHU1NkRFXHU4REVGXHUzMDRDXHU1MjNCXHUzMDdFXHUzMDhDXHUzMDVGXHU1NkRFXHU4RUUyXHU5NjYzXHUzMDZGXHUzMDAxXHU2MjI2XHU1ODM0XHUzMDZFXHU5OEE4XHU1NDExXHUzMDREXHUzMDcyXHUzMDY4XHUzMDY0XHUzMDY3XHU2NTNCXHU1Qjg4XHUzMDkyXHU1M0NEXHU4RUUyXHUzMDU1XHUzMDVCXHUzMDhCXHUzMDAyJyxcbiAgJ1x1MzBFQlx1MzBGQ1x1MzBGM1x1MzBBRFx1MzBFM1x1MzBFOVx1MzBEMFx1MzBGM1x1MzA2Rlx1NkVDNVx1MzA3M1x1MzA1Rlx1NzM4Qlx1NTZGRFx1MzA2RVx1OTA3QVx1NzI2OVx1MzA5Mlx1OTA0Qlx1MzA3M1x1MzAwMVx1NEVDQVx1NjVFNVx1MzA4Mlx1NTQwRFx1MzA4Mlx1MzA2QVx1MzA0RFx1ODM1Mlx1OTFDRVx1MzA5Mlx1OTAzMlx1OEVDRFx1MzA1OVx1MzA4Qlx1MzAwMicsXG4gICdcdTRFMkRcdTU5MkVcdTMwRDNcdTMwRkNcdTMwQUZcdTMwRUJcdTMwNkVcdTcwODlcdTVGQzNcdTMwNENcdTgxMDhcdTYyNTNcdTMwNjRcdTk2NTBcdTMwOEFcdTMwMDFcdTlBMEVcdTU4RUJcdTMwNUZcdTMwNjFcdTMwNkVcdTUyNjNcdTMwNkJcdTVCQkZcdTMwOEJcdTlCNTRcdTUyOUJcdTMwNkZcdTdENzZcdTMwNDhcdTMwOEJcdTMwNTNcdTMwNjhcdTMwNENcdTMwNkFcdTMwNDRcdTMwMDInLFxuICAnXHU2NjFGXHU4QUFEXHUzMDdGXHUzMDZFXHU5QjU0XHU1QzBFXHU1RTJCXHUzMDVGXHUzMDYxXHUzMDZGXHUzMDAxXHU1NkRCXHU2NUI5XHUzMDc4XHU1REUxXHUzMDhCXHU2NUI5XHU5NjYzXHUzMDZFXHU1NDExXHUzMDREXHUzMDZCXHU5MDRCXHU1NDdEXHUzMDZFXHU1MTQ2XHUzMDU3XHUzMDkyXHU4OThCXHU1MUZBXHUzMDU5XHUzMDY4XHUzMDQ0XHUzMDQ2XHUzMDAyJyxcbiAgJ1x1MzA0Qlx1MzA2NFx1MzA2Nlx1NTkyN1x1NzgwMlx1NkYyMFx1MzA5Mlx1NkEyQVx1NjVBRFx1MzA1N1x1MzA1Rlx1OUVDNFx1OTFEMVx1MzA2RVx1OTY4QVx1NTU0Nlx1MzA2Rlx1MzAwMVx1NTJENVx1MzA0Rlx1ODk4MVx1NTg1RVx1MzA2OFx1MzA1N1x1MzA2Nlx1NUUxRFx1NTZGRFx1OEVDRFx1MzA5Mlx1OTAwMFx1MzA1MVx1MzA1Rlx1MzAwMicsXG4gICdcdTdBN0FcdTMwOTJcdTg4QzJcdTMwNEZcdTMwQjBcdTMwRUFcdTMwRDVcdTMwQTlcdTMwRjNcdTMwNkVcdTdGQkRcdTk3RjNcdTMwNkZcdTMwMDFcdTU3MzBcdTRFMEFcdTMwNkVcdTc2RkVcdTUxNzVcdTMwNkJcdTMwNjhcdTMwNjNcdTMwNjZcdTRGNTVcdTMwODhcdTMwOEFcdTYwNTBcdTMwOERcdTMwNTdcdTMwNDRcdTk1OEJcdTYyMjZcdTMwNkVcdTU0MDhcdTU2RjNcdTMwNjBcdTMwMDInLFxuICAnXHU4OUQyXHUzMERFXHUzMEI5XHUzMDkyXHU1Qjg4XHUzMDhCXHU1M0U0XHU1M0MyXHU1MTc1XHUzMDZGXHUzMDBDXHU0RThDXHUzMDY0XHUzMDZFXHU2MjI2XHU3RERBXHUzMDkyXHU4MENDXHU4Q0EwXHUzMDQ2XHU4MDA1XHUzMDUzXHUzMDVEXHU3NzFGXHUzMDZFXHU3NkZFXHUzMDYwXHUzMDBEXHUzMDY4XHU4QTlFXHUzMDhBXHU3RDk5XHUzMDUwXHUzMDAyJyxcbiAgJ1x1OUI1NFx1NzdGM1x1MzA2RVx1NEY5Qlx1N0Q2Nlx1MzA2Rlx1NjIyNlx1MzA0Q1x1OTU3N1x1NUYxNVx1MzA0Rlx1MzA3Qlx1MzA2OVx1MzA2Qlx1NTg5N1x1MzA1N1x1MzAwMVx1MzA4NFx1MzA0Q1x1MzA2Nlx1Nzk1RVx1OEE3MVx1N0QxQVx1MzA2RVx1ODJGMVx1OTZDNFx1MzA5Mlx1NTQ3Q1x1MzA3M1x1ODk5QVx1MzA3RVx1MzA1OVx1MzAwMicsXG4gICdcdTU2REVcdThFRTJcdTMwNTlcdTMwOEJcdTc3RjNcdTc2RTRcdTMwNkVcdThFQ0JcdTMwN0ZcdTMwNkZcdTMwMDFcdTMwNEJcdTMwNjRcdTMwNjZcdTVERThcdTRFQkFcdTMwNENcdTdCQzlcdTMwNDRcdTMwNUZcdTc5RkJcdTUyRDVcdTc5NUVcdTZCQkZcdTMwNkVcdTU0MERcdTZCOEJcdTMwNjBcdTMwNjhcdTU2NDJcdTMwNTVcdTMwOENcdTMwOEJcdTMwMDInLFxuICAnXHU1RjEzXHU1MTc1XHU5NjhBXHUzMDZFXHU2NTNFXHUzMDY0XHU5QjU0XHU1QzBFXHU3N0UyXHUzMDZGXHUzMDAxXHU5NkYyXHU5NTkzXHUzMDkyXHU4MjFFXHUzMDQ2XHU5OERCXHU3QURDXHUzMDZFXHU5QzU3XHUzMDU1XHUzMDQ4XHUzMDgyXHU3Njg0XHU3OEJBXHUzMDZCXHU1QzA0XHU2MjlDXHUzMDRGXHUzMDAyJyxcbiAgJ1x1NjU3NVx1MzA2RVx1OTY4QVx1NTU0Nlx1MzA4Mlx1MzA3RVx1MzA1Rlx1MzAwMVx1ODFFQVx1MzA4OVx1MzA2RVx1NzA4OVx1NUZDM1x1MzA2OFx1OEE4N1x1MzA4QVx1MzA5Mlx1NUI4OFx1MzA4Qlx1MzA1Rlx1MzA4MVx1MzA2Qlx1MzA1M1x1MzA2RVx1NTczMFx1MzA3OFx1OEZCRlx1MzA4QVx1Nzc0MFx1MzA0NFx1MzA1Rlx1NjVDNVx1NEVCQVx1MzA1Rlx1MzA2MVx1MzA2MFx1MzAwMicsXG4gICdcdTUxNDhcdTUyMzZcdTMwNkVcdTRFMDBcdTY0ODNcdTMwOTJcdTUyMzZcdTMwNTlcdTMwOEJcdTgwMDVcdTMwNkZcdTMwMDFcdTUzQ0RcdTY0ODNcdTMwNkVcdTUyMDNcdTMwOTJcdTUzRDdcdTMwNTFcdTMwOEJcdTUyNERcdTMwNkJcdTYyMjZcdTVDNDBcdTMwOTJcdTU4NTdcdTMwOEFcdTY2RkZcdTMwNDhcdTMwOEJcdTMwMDInLFxuICAnXHU5MUNEXHU4OEM1XHUzMDZFXHU5M0E3XHUzMDZCXHU1MjNCXHUzMDdFXHUzMDhDXHUzMDVGXHU1M0U0XHUzMEVCXHUzMEZDXHUzMEYzXHUzMDZGXHUzMDAxXHU0RTI2XHUzMDZFXHU2NUFDXHU2NDgzXHUzMDkyXHU3MDZCXHU4MkIxXHUzMDcyXHUzMDY4XHUzMDY0XHUzMDY3XHU1RjNFXHUzMDREXHU4RkQ0XHUzMDU5XHUzMDAyJyxcbiAgJ1x1OENBQlx1OTAxQVx1MzA2RVx1NjlDRFx1MzA5Mlx1NjMyRlx1MzA4Qlx1MzA0Nlx1OUEwRVx1NThFQlx1NTZFM1x1MzA2Rlx1MzAwMVx1NjU3NVx1MzA2RVx1NzZGRVx1MzA1NFx1MzA2OFx1MzA1RFx1MzA2RVx1NTk2NVx1MzA2Qlx1MzA0Mlx1MzA4Qlx1NzA4OVx1NUZDM1x1MzA5Mlx1NzJEOVx1MzA0NFx1NjQ4M1x1MzA2NFx1MzAwMicsXG4gICdcdThGQkFcdTU4ODNcdTMwNkVcdTRFQTRcdTY2MTNcdThERUZcdTMwNjdcdTMwNkZcdTMwMDFcdTkxRDFcdThDQThcdTMwODhcdTMwOEFcdTMwODJcdTMwMENcdTU4Q0FcdTMwOENcdTMwNkFcdTMwNDRcdTMwRDNcdTMwRkNcdTMwQUZcdTMwRUJcdTMwMERcdTMwNkVcdTY1QjlcdTMwNENcdTlBRDhcdTMwNEZcdTUzRDZcdTVGMTVcdTMwNTVcdTMwOENcdTMwOEJcdTMwMDInLFxuICAnXHU4MDU2XHU1N0RGXHUzMDZFXHU3OTZEXHU1OEM3XHUzMDkyXHU3QTREXHUzMDkzXHUzMDYwXHU5NjhBXHU1NTQ2XHUzMDZGXHUzMDAxXHU1MEI3XHUzMDY0XHUzMDQ0XHUzMDVGXHU1MTc1XHUzMDkyXHU3NjUyXHUzMDg0XHUzMDU3XHUzMDZBXHUzMDRDXHUzMDg5XHU2NzlDXHUzMDY2XHUzMDZBXHUzMDREXHU4MzUyXHU5MUNFXHUzMDkyXHU4RDhBXHUzMDQ4XHUzMDhCXHUzMDAyJyxcbiAgJ1x1N0QwNVx1ODRFRVx1MzA2RVx1N0E4MVx1NjQ4M1x1NjIyNlx1OEVDQVx1MzA0Q1x1NTczMFx1OTdGRlx1MzA0RFx1MzA5Mlx1N0FDQlx1MzA2Nlx1MzA4Qlx1MzA2OFx1MzA0RFx1MzAwMVx1NTI0RFx1ODg1Qlx1MzA2RVx1NjU3NVx1MzA2Rlx1NjlDQlx1MzA0OFx1MzA4Qlx1OTU5M1x1MzA4Mlx1MzA2QVx1MzA0Rlx1NTQzOVx1MzA0RFx1OThEQlx1MzA3Nlx1MzAwMicsXG4gICdcdTg0QkNcdTdBNzlcdTMwNkVcdTdBN0FcdTZCQ0RcdTMwNkZcdTk4QThcdTMwOTJcdTY0Q0RcdTMwOEFcdTMwMDFcdTdGRkNcdTMwNDJcdTMwOEJcdTYyMjZcdTU4RUJcdTMwNUZcdTMwNjFcdTMwOTJcdThBQjBcdTMwODhcdTMwOEFcdTMwODJcdTkwMUZcdTMwNEZcdTYyMjZcdTU4MzRcdTMwNzhcdTkwMDFcdTMwOEFcdThGQkNcdTMwODBcdTMwMDInLFxuICAnXHU5QjU0XHU1QzBFXHU1M0Y4XHU0RUU0XHU4MjY2XHUzMDZFXHU3NTMyXHU2NzdGXHUzMDY3XHUzMDZGXHUzMDAxXHU2QkNFXHUzMEJGXHUzMEZDXHUzMEYzXHUzMDU0XHUzMDY4XHUzMDZCXHU2NUIwXHUzMDVGXHUzMDZBXHU5QjU0XHU1MjlCXHU1NkRFXHU4REVGXHUzMDRDXHU5NzU5XHUzMDRCXHUzMDZCXHU3MDZGXHUzMDhCXHUzMDAyJyxcbiAgJ1x1OTI0NFx1NThDMVx1MzA2RVx1OTFDRFx1ODhDNVx1NzUzMlx1OEVDQVx1MzA2Rlx1OTIwRFx1OTFDRFx1MzA2MFx1MzA0Q1x1MzAwMVx1MzA1RFx1MzA2RVx1NTM5QVx1MzA0NFx1NTkxNlx1NThDMVx1MzA5Mlx1NzgxNVx1MzA0NFx1MzA1Rlx1NjU3NVx1MzA2Rlx1NzI0N1x1NjI0Qlx1MzA2N1x1NjU3MFx1MzA0OFx1MzA4Qlx1MzA3Qlx1MzA2OVx1MzA1N1x1MzA0Qlx1MzA0NFx1MzA2QVx1MzA0NFx1MzAwMicsXG4gICdcdTU5MUNcdTk3MjdcdTMwNkVcdTU0MTFcdTMwNTNcdTMwNDZcdTMwNEJcdTMwODlcdTk3RkZcdTMwNEZcdThFQ0FcdThGMkFcdTMwNkVcdTk3RjNcdTMwNkZcdTMwMDFcdTZCMjFcdTMwNkVcdTRFQTRcdTYyMjZcdTc2RjhcdTYyNEJcdTMwNENcdThGRDFcdTMwNjVcdTMwNDRcdTMwNUZcdThBM0NcdTMwNjBcdTMwMDInLFxuICAnXHU1M0U0XHU3QURDXHUzMDZFXHU5QzU3XHUzMDkyXHU1MkEwXHU1REU1XHUzMDU3XHUzMDVGXHU3NkZFXHUzMDZGXHUzMDAxXHU3MDhFXHUzMDZFXHU5QjU0XHU2Q0Q1XHUzMDU5XHUzMDg5XHU2REUxXHUzMDQ0XHU3MUQwXHU1MTQ5XHUzMDc4XHUzMDY4XHU1OTA5XHUzMDQ4XHUzMDY2XHUzMDU3XHUzMDdFXHUzMDQ2XHUzMDAyJyxcbiAgJ1x1NjIyNlx1NTgzNFx1MzA5Mlx1OTAwMFx1MzA0NFx1MzA1Rlx1ODJGMVx1OTZDNFx1MzA2RVx1OUI0Mlx1MzA2Rlx1MzAwMVx1NTE4RFx1MzA3M1x1MzBDN1x1MzBDM1x1MzBBRFx1MzA2RVx1NTk2NVx1MzA2N1x1NTNFQ1x1NTU5QVx1MzA2RVx1NjY0Mlx1MzA5Mlx1OTc1OVx1MzA0Qlx1MzA2Qlx1NUY4NVx1MzA2M1x1MzA2Nlx1MzA0NFx1MzA4Qlx1MzAwMicsXG4gICdcdTlCNTRcdTVDMEVcdTk2NjNcdTMwNkVcdTU2REJcdTk2ODVcdTMwNkJcdTdBQ0JcdTMwNjRcdTgwMDVcdTMwNkZcdTMwMDFcdTY3NzFcdTg5N0ZcdTUzNTdcdTUzMTdcdTMwNDRcdTMwNUFcdTMwOENcdTMwNkVcdTUzRjdcdTRFRTRcdTMwNkJcdTMwODJcdTUzNzNcdTVFQTdcdTMwNkJcdTVGRENcdTMwNDhcdTMwODlcdTMwOENcdTMwOEJcdTMwMDInLFxuICAnXHU5NjhBXHU1NTQ2XHUzMDZFXHU2NUQ3XHU1MzcwXHUzMDZGXHUzMDAxXHUzMDRCXHUzMDY0XHUzMDY2XHUzMDZFXHU0RTNCXHUzMDkyXHU1OTMxXHUzMDYzXHUzMDVGXHU0RUNBXHUzMDgyXHU4QTg3XHUzMDhBXHU5QUQ4XHUzMDRGXHU3ODAyXHU1ODc1XHUzMDZFXHU0RTJEXHUzMDZCXHU3RkZCXHUzMDhCXHUzMDAyJyxcbiAgJ1x1NjIyNlx1OEVDQVx1NTE3NVx1MzA1Rlx1MzA2MVx1MzA2Rlx1NTFGQVx1NjQ4M1x1NTI0RFx1MzAwMVx1NzA4OVx1NUZDM1x1MzA2RVx1N0Q1MFx1NjY3Nlx1MzA2Qlx1OTg0RFx1MzA5Mlx1NUY1M1x1MzA2Nlx1MzA2Nlx1NzEyMVx1NEU4Qlx1MzA5Mlx1Nzk0OFx1MzA4Qlx1N0ZEMlx1NjE2M1x1MzA5Mlx1NjMwMVx1MzA2NFx1MzAwMicsXG4gICdcdTdCQzRcdTU2RjJcdTlCNTRcdTZDRDVcdTMwNkVcdThBNjBcdTU1MzFcdTMwNENcdTdENDJcdTMwOEZcdTMwOEJcdTMwNjhcdTMwNERcdTMwMDFcdTY1NzVcdTMwNkVcdTUyNERcdTdEREFcdTMwNkJcdTMwNkZcdTRFMDBcdTc3QUNcdTMwNjBcdTMwNTFcdTk3NTlcdTVCQzJcdTMwNENcdThBMkFcdTMwOENcdTMwOEJcdTMwNjhcdTMwNDRcdTMwNDZcdTMwMDInLFxuICAnXHU4MzUyXHU5MUNFXHUzMDZFXHU3NkQ3XHU4Q0NBXHU1NkUzXHUzMDY3XHUzMDU1XHUzMDQ4XHUzMDAxXHUzMEVCXHUzMEZDXHUzMEYzXHUzMDZFXHU4RjFEXHUzMDREXHUzMDkyXHU1RTJGXHUzMDczXHUzMDVGXHU5NjhBXHU1NTQ2XHUzMDZCXHUzMDZGXHU4RkMyXHU5NUNBXHUzMDZCXHU2MjRCXHUzMDkyXHU1MUZBXHUzMDU1XHUzMDZBXHUzMDQ0XHUzMDAyJyxcbiAgJ1x1NTJERFx1NTIyOVx1MzA2RVx1MzA1Rlx1MzA3M1x1MzA2Qlx1N0E0RFx1MzA3Rlx1NEUwQVx1MzA0Q1x1MzA4Qlx1OEExOFx1OTMzMlx1MzA2Rlx1MzAwMVx1MzA4NFx1MzA0Q1x1MzA2Nlx1NTQxRlx1OTA0QVx1OEE2OVx1NEVCQVx1MzA2RVx1NkI0Q1x1MzA2OFx1MzA2QVx1MzA2M1x1MzA2Nlx1NTkyN1x1OTY3OFx1MzA2Qlx1NUU4M1x1MzA3RVx1MzA4Qlx1MzAwMicsXG4gICdcdTVDMEZcdTMwNTVcdTMwNkFcdTZCNjlcdTUxNzVcdTMwNkVcdTRFMDBcdTY0ODNcdTMwNENcdTMwMDFcdTY1NzBcdTU5MUFcdTMwNkVcdTZGQzBcdTYyMjZcdTMwNkVcdTY3OUNcdTMwNjZcdTMwNkJcdTVERThcdTU5MjdcdTMwNkFcdTg5ODFcdTU4NUVcdTMwOTJcdTZDODhcdTMwODFcdTMwOEJcdTMwNTNcdTMwNjhcdTMwODJcdTMwNDJcdTMwOEJcdTMwMDInLFxuICAnXHU2MjI2XHU1ODM0XHUzMDZCXHU2NTYzXHUzMDYzXHUzMDVGXHU1MTc1XHUzMDZFXHU5MDdBXHU1RkQ3XHUzMDZGXHUzMDAxXHU2NDgzXHU3ODM0XHUzMDZFXHU3N0FDXHU5NTkzXHUzMDZCXHU1NDczXHU2NUI5XHUzMDZFXHU5QjU0XHU1MjlCXHUzMDg0XHU1MjYzXHUzMDc4XHUzMDY4XHU1M0Q3XHUzMDUxXHU3RDk5XHUzMDRDXHUzMDhDXHUzMDhCXHUzMDAyJyxcbiAgJ1x1NTNFNFx1NjIyNlx1NTgzNFx1MzA2RVx1NzdGM1x1NzU3M1x1MzA2Qlx1MzA2Rlx1MzAwMVx1MzA0Qlx1MzA2NFx1MzA2Nlx1NTZERVx1OEVFMlx1NkZDMFx1N0E4MVx1MzA1N1x1MzA1Rlx1NzEyMVx1NjU3MFx1MzA2RVx1MzBEM1x1MzBGQ1x1MzBBRlx1MzBFQlx1MzA2RVx1OEY0RFx1MzA0Q1x1NEVDQVx1MzA4Mlx1NkI4Qlx1MzA4Qlx1MzAwMicsXG4gICdcdTk2QTNcdTYzQTVcdTMwNTlcdTMwOEJcdTRFRjJcdTk1OTNcdTMwNkVcdTlGMTNcdTgyMUVcdTMwOTJcdTUzRDdcdTMwNTFcdTMwMDFcdTY1QjBcdTdDNzNcdTMwNkVcdTY5Q0RcdTUxNzVcdTMwNkZcdTcxOUZcdTdERjRcdTMwNkVcdTlBMEVcdTU4RUJcdTMwNkJcdTUzMzlcdTY1NzVcdTMwNTlcdTMwOEJcdTUyOUJcdTMwOTJcdTYzMkZcdTMwOEJcdTMwNDZcdTMwMDInLFxuICAnXHU5QjU0XHU1QzBFXHU3MDg5XHUzMDkyXHU1MjRBXHUzMDYzXHUzMDY2XHUzMDdFXHUzMDY3XHU3QTdBXHUzMDREXHUzMERFXHUzMEI5XHUzMDkyXHUzMDUzXHUzMDU4XHU5NThCXHUzMDUxXHUzMDhCXHU2QzdBXHU2NUFEXHUzMDZGXHUzMDAxXHU1M0Y4XHU0RUU0XHU1Qjk4XHUzMDYwXHUzMDUxXHUzMDZFXHU4MkU2XHUzMDQ0XHU3Mjc5XHU2QTI5XHUzMDYwXHUzMDAyJyxcbiAgJ1x1OTZGMlx1NkQ3N1x1MzA2RVx1NEUwQVx1MzA5Mlx1NURFMVx1NTZERVx1MzA1OVx1MzA4Qlx1OThEQlx1N0E3QVx1ODI0N1x1NTZFM1x1MzA2Rlx1MzAwMVx1NTczMFx1NEUwQVx1MzA2RVx1OTY4QVx1NTU0Nlx1NTQwQ1x1NThFQlx1MzA2RVx1NkZDMFx1N0E4MVx1MzA5Mlx1MzA1Rlx1MzA2MFx1OUVEOVx1MzA2M1x1MzA2Nlx1ODk4Qlx1NUI4OFx1MzA4Qlx1MzAwMicsXG4gICdcdTRGMURcdThBQUNcdTMwNkVcdTgyRjFcdTk2QzRcdTMwOTJcdTU0N0NcdTMwNzNcdTUxRkFcdTMwNTlcdTMwNkJcdTMwNkZcdTgxQThcdTU5MjdcdTMwNkFcdTMwQjNcdTMwQjlcdTMwQzhcdTMwNENcdTg5ODFcdTMwOEJcdTMwNENcdTMwMDFcdTMwNURcdTMwNkVcdTRFMDBcdTYzMkZcdTMwOEFcdTMwNkZcdTYyMjZcdTVDNDBcdTMwOTJcdTRFMDBcdTU5MDlcdTMwNTVcdTMwNUJcdTMwOEJcdTMwMDInLFxuICAnXHU2NzcxXHU4OTdGXHUzMDZFXHU5NUEyXHU2MjQwXHUzMDRDXHU5NTg5XHUzMDU2XHUzMDU1XHUzMDhDXHUzMDVGXHU2NjQyXHU0RUUzXHUzMDAxXHU0RUJBXHUzMDA1XHUzMDkyXHU3RTRCXHUzMDQ0XHUzMDYwXHUzMDZFXHUzMDZGXHU2QjY2XHU4OEM1XHUzMDU3XHUzMDVGXHUzMEVCXHUzMEZDXHUzMEYzXHUzMEFEXHUzMEUzXHUzMEU5XHUzMEQwXHUzMEYzXHUzMDYwXHUzMDYzXHUzMDVGXHUzMDAyJyxcbiAgJ1x1OTJGQ1x1MzA2RVx1MzBCNFx1MzBGQ1x1MzBFQ1x1MzBFMFx1MzA2Rlx1OEEwMFx1ODQ0OVx1MzA5Mlx1NjMwMVx1MzA1Rlx1MzA2QVx1MzA0NFx1MzA0Q1x1MzAwMVx1NEUzQlx1MzA2RVx1MzBEM1x1MzBGQ1x1MzBBRlx1MzBFQlx1MzA5Mlx1NUI4OFx1MzA4Qlx1NzZGRVx1MzA2OFx1MzA1N1x1MzA2Nlx1NkM3QVx1MzA1N1x1MzA2Nlx1OTAwMFx1MzA0Qlx1MzA2QVx1MzA0NFx1MzAwMicsXG4gICdcdTYyMjZcdTMwNDRcdTMwNkVcdTU0MDhcdTk1OTNcdTMwNkJcdTcwODlcdTVGQzNcdTMwOTJcdTRGRUVcdTVGQTlcdTMwNTlcdTMwOEJcdTk3NTJcdTMwNDRcdTUxNDlcdTMwNkZcdTMwMDFcdTc1QjJcdTVGMEFcdTMwNTdcdTMwNUZcdTk2OEFcdTU1NDZcdTMwNkJcdTMwOEZcdTMwNUFcdTMwNEJcdTMwNkFcdTVCODlcdTYwNkZcdTMwOTJcdTMwODJcdTMwNUZcdTMwODlcdTMwNTlcdTMwMDInLFxuICAnXHUzMDY5XHUzMDhDXHUzMDdCXHUzMDY5XHU1RjM3XHU1NkZBXHUzMDZBXHU1RTAzXHU5NjYzXHUzMDY3XHUzMDgyXHUzMDAxXHU0RTg4XHU2NzFGXHUzMDVCXHUzMDZDXHU5NzYyXHUzMDRDXHU2QjYzXHU5NzYyXHUzMDZCXHU1NkRFXHUzMDhDXHUzMDcwXHU0RTAwXHU3N0FDXHUzMDY3XHUzMDdCXHUzMDUzXHUzMDhEXHUzMDczXHUzMDRDXHU3NTFGXHUzMDU4XHUzMDhCXHUzMDAyJyxcbiAgJ1x1NTNGOFx1NEVFNFx1NUI5OFx1MzA2RVx1NjMwN1x1NjNFRVx1NjhEMlx1MzA0Q1x1NjMyRlx1MzA4QVx1NEUwQlx1MzA4RFx1MzA1NVx1MzA4Q1x1MzA1Rlx1NzdBQ1x1OTU5M1x1MzAwMVx1NEU4Q1x1MzA2NFx1MzA2RTNcdTAwRDczXHU2NUI5XHU5NjYzXHUzMDRDXHU4RjVGXHU5N0YzXHUzMDY4XHUzMDY4XHUzMDgyXHUzMDZCXHU1NkRFXHUzMDhBXHU1MUZBXHUzMDU5XHUzMDAyJyxcbiAgJ1x1Njc5Q1x1MzA2Nlx1MzA2QVx1MzA0RFx1OTAyM1x1NjIyNlx1MzA2RVx1NTE0OFx1MzA2Qlx1NEY1NVx1MzA0Q1x1NUY4NVx1MzA2NFx1MzA2RVx1MzA0Qlx1MjAxNVx1MjAxNVx1MzA1RFx1MzA4Q1x1MzA5Mlx1NzdFNVx1MzA4Qlx1ODAwNVx1MzA2Rlx1MzAwMVx1MzA3RVx1MzA2MFx1OEFCMFx1MzA3Mlx1MzA2OFx1MzA4QVx1NjIzQlx1MzA2M1x1MzA2Nlx1MzA0NFx1MzA2QVx1MzA0NFx1MzAwMicsXG5dO1xuXG5leHBvcnQgZnVuY3Rpb24gcGlja1JhbmRvbUZsYXZvckxpbmUoZXhjbHVkZT86IHN0cmluZyB8IG51bGwpOiBzdHJpbmcge1xuICBjb25zdCBwb29sID0gV09STERfRkxBVk9SX0xJTkVTO1xuICBpZiAocG9vbC5sZW5ndGggPT09IDApIHJldHVybiAnJztcbiAgaWYgKHBvb2wubGVuZ3RoID09PSAxKSByZXR1cm4gcG9vbFswXTtcbiAgbGV0IGNob3NlbiA9IHBvb2xbTWF0aC5mbG9vcihNYXRoLnJhbmRvbSgpICogcG9vbC5sZW5ndGgpXTtcbiAgaWYgKGV4Y2x1ZGUgJiYgY2hvc2VuID09PSBleGNsdWRlKSB7XG4gICAgY29uc3QgaWR4ID0gcG9vbC5pbmRleE9mKGNob3Nlbik7XG4gICAgY2hvc2VuID0gcG9vbFsoaWR4ICsgMSArIE1hdGguZmxvb3IoTWF0aC5yYW5kb20oKSAqIChwb29sLmxlbmd0aCAtIDEpKSkgJSBwb29sLmxlbmd0aF07XG4gIH1cbiAgcmV0dXJuIGNob3Nlbjtcbn1cbiIsICJjb25zdCBtZW1vcnlTdG9yZSA9IG5ldyBNYXA8c3RyaW5nLCBzdHJpbmc+KCk7XG5cbmV4cG9ydCBpbnRlcmZhY2UgU2F2ZWRTdGF0cyB7XG4gIHdpbnM6IG51bWJlcjtcbiAgbG9zc2VzOiBudW1iZXI7XG4gIGJlc3RUdXJuV2luOiBudW1iZXI7XG4gIGJlc3RTY29yZTogbnVtYmVyO1xuICBiZXN0U3RhZ2U6IG51bWJlcjtcbiAgdHV0b3JpYWxDb21wbGV0ZWQ6IGJvb2xlYW47XG59XG5cbmNvbnN0IFNUT1JBR0VfS0VZID0gJ3J1bmVfY2FyYXZhbl9zdGF0c192Mic7XG5jb25zdCBMRUdBQ1lfU1RPUkFHRV9LRVkgPSAndGFjdGljYWxfY29yZV9iYXR0bGVyX3N0YXRzX3YxJztcblxuY29uc3QgREVGQVVMVF9TVEFUUzogU2F2ZWRTdGF0cyA9IHtcbiAgd2luczogMCxcbiAgbG9zc2VzOiAwLFxuICBiZXN0VHVybldpbjogMCxcbiAgYmVzdFNjb3JlOiAwLFxuICBiZXN0U3RhZ2U6IDAsXG4gIHR1dG9yaWFsQ29tcGxldGVkOiBmYWxzZSxcbn07XG5cbmZ1bmN0aW9uIG5vcm1hbGl6ZVN0YXRzKHBhcnNlZDogUGFydGlhbDxTYXZlZFN0YXRzPiB8IG51bGwgfCB1bmRlZmluZWQpOiBTYXZlZFN0YXRzIHtcbiAgaWYgKCFwYXJzZWQgfHwgdHlwZW9mIHBhcnNlZCAhPT0gJ29iamVjdCcpIHJldHVybiB7IC4uLkRFRkFVTFRfU1RBVFMgfTtcbiAgcmV0dXJuIHtcbiAgICB3aW5zOiBOdW1iZXIuaXNGaW5pdGUocGFyc2VkLndpbnMpID8gTnVtYmVyKHBhcnNlZC53aW5zKSA6IDAsXG4gICAgbG9zc2VzOiBOdW1iZXIuaXNGaW5pdGUocGFyc2VkLmxvc3NlcykgPyBOdW1iZXIocGFyc2VkLmxvc3NlcykgOiAwLFxuICAgIGJlc3RUdXJuV2luOiBOdW1iZXIuaXNGaW5pdGUocGFyc2VkLmJlc3RUdXJuV2luKSA/IE51bWJlcihwYXJzZWQuYmVzdFR1cm5XaW4pIDogMCxcbiAgICBiZXN0U2NvcmU6IE51bWJlci5pc0Zpbml0ZShwYXJzZWQuYmVzdFNjb3JlKSA/IE51bWJlcihwYXJzZWQuYmVzdFNjb3JlKSA6IDAsXG4gICAgYmVzdFN0YWdlOiBOdW1iZXIuaXNGaW5pdGUocGFyc2VkLmJlc3RTdGFnZSkgPyBOdW1iZXIocGFyc2VkLmJlc3RTdGFnZSkgOiAwLFxuICAgIHR1dG9yaWFsQ29tcGxldGVkOiBCb29sZWFuKHBhcnNlZC50dXRvcmlhbENvbXBsZXRlZCksXG4gIH07XG59XG5cbmV4cG9ydCBmdW5jdGlvbiBsb2FkU3RhdHNTeW5jKCk6IFNhdmVkU3RhdHMge1xuICB0cnkge1xuICAgIGNvbnN0IHJhdyA9IHdpbmRvdy5sb2NhbFN0b3JhZ2UuZ2V0SXRlbShTVE9SQUdFX0tFWSkgPz8gd2luZG93LmxvY2FsU3RvcmFnZS5nZXRJdGVtKExFR0FDWV9TVE9SQUdFX0tFWSk7XG4gICAgaWYgKHJhdykge1xuICAgICAgcmV0dXJuIG5vcm1hbGl6ZVN0YXRzKEpTT04ucGFyc2UocmF3KSBhcyBQYXJ0aWFsPFNhdmVkU3RhdHM+KTtcbiAgICB9XG4gIH0gY2F0Y2gge1xuICAgIGNvbnN0IG1lbSA9IG1lbW9yeVN0b3JlLmdldChTVE9SQUdFX0tFWSkgPz8gbWVtb3J5U3RvcmUuZ2V0KExFR0FDWV9TVE9SQUdFX0tFWSk7XG4gICAgaWYgKG1lbSkge1xuICAgICAgdHJ5IHtcbiAgICAgICAgcmV0dXJuIG5vcm1hbGl6ZVN0YXRzKEpTT04ucGFyc2UobWVtKSBhcyBQYXJ0aWFsPFNhdmVkU3RhdHM+KTtcbiAgICAgIH0gY2F0Y2gge1xuICAgICAgICAvLyBpZ25vcmVcbiAgICAgIH1cbiAgICB9XG4gIH1cbiAgcmV0dXJuIHsgLi4uREVGQVVMVF9TVEFUUyB9O1xufVxuXG5hc3luYyBmdW5jdGlvbiByZWFkS2V5KGtleTogc3RyaW5nKTogUHJvbWlzZTxQYXJ0aWFsPFNhdmVkU3RhdHM+IHwgbnVsbD4ge1xuICB0cnkge1xuICAgIGNvbnN0IHBmU3RvcmFnZSA9IHdpbmRvdy5waWxsb3dmb3J0Py5zdG9yYWdlO1xuICAgIGlmIChwZlN0b3JhZ2UgJiYgdHlwZW9mIHBmU3RvcmFnZS5nZXQgPT09ICdmdW5jdGlvbicpIHtcbiAgICAgIGNvbnN0IHZhbCA9IGF3YWl0IFByb21pc2UucmFjZShbXG4gICAgICAgIHBmU3RvcmFnZS5nZXQ8UGFydGlhbDxTYXZlZFN0YXRzPiB8IHN0cmluZz4oa2V5LCB1bmRlZmluZWQpLFxuICAgICAgICBuZXcgUHJvbWlzZTxudWxsPigocmVzb2x2ZSkgPT4gc2V0VGltZW91dCgoKSA9PiByZXNvbHZlKG51bGwpLCA2MDApKSxcbiAgICAgIF0pO1xuICAgICAgaWYgKHZhbCkge1xuICAgICAgICBpZiAodHlwZW9mIHZhbCA9PT0gJ3N0cmluZycpIHtcbiAgICAgICAgICByZXR1cm4gSlNPTi5wYXJzZSh2YWwpIGFzIFBhcnRpYWw8U2F2ZWRTdGF0cz47XG4gICAgICAgIH1cbiAgICAgICAgaWYgKHR5cGVvZiB2YWwgPT09ICdvYmplY3QnKSB7XG4gICAgICAgICAgcmV0dXJuIHZhbCBhcyBQYXJ0aWFsPFNhdmVkU3RhdHM+O1xuICAgICAgICB9XG4gICAgICB9XG4gICAgfVxuICAgIHRyeSB7XG4gICAgICBjb25zdCByYXcgPSB3aW5kb3cubG9jYWxTdG9yYWdlLmdldEl0ZW0oa2V5KTtcbiAgICAgIGlmIChyYXcpIHJldHVybiBKU09OLnBhcnNlKHJhdykgYXMgUGFydGlhbDxTYXZlZFN0YXRzPjtcbiAgICB9IGNhdGNoIHtcbiAgICAgIGNvbnN0IG1lbSA9IG1lbW9yeVN0b3JlLmdldChrZXkpO1xuICAgICAgaWYgKG1lbSkgcmV0dXJuIEpTT04ucGFyc2UobWVtKSBhcyBQYXJ0aWFsPFNhdmVkU3RhdHM+O1xuICAgIH1cbiAgfSBjYXRjaCB7XG4gICAgLy8gaWdub3JlXG4gIH1cbiAgcmV0dXJuIG51bGw7XG59XG5cbmV4cG9ydCBhc3luYyBmdW5jdGlvbiBsb2FkU3RhdHMoKTogUHJvbWlzZTxTYXZlZFN0YXRzPiB7XG4gIGNvbnN0IGN1cnJlbnQgPSBhd2FpdCByZWFkS2V5KFNUT1JBR0VfS0VZKTtcbiAgaWYgKGN1cnJlbnQpIHtcbiAgICByZXR1cm4gbm9ybWFsaXplU3RhdHMoY3VycmVudCk7XG4gIH1cbiAgY29uc3QgbGVnYWN5ID0gYXdhaXQgcmVhZEtleShMRUdBQ1lfU1RPUkFHRV9LRVkpO1xuICBpZiAobGVnYWN5KSB7XG4gICAgcmV0dXJuIG5vcm1hbGl6ZVN0YXRzKGxlZ2FjeSk7XG4gIH1cbiAgcmV0dXJuIHsgLi4uREVGQVVMVF9TVEFUUyB9O1xufVxuXG5leHBvcnQgYXN5bmMgZnVuY3Rpb24gc2F2ZVN0YXRzKHN0YXRzOiBTYXZlZFN0YXRzKTogUHJvbWlzZTx2b2lkPiB7XG4gIGNvbnN0IG5vcm1hbGl6ZWQgPSBub3JtYWxpemVTdGF0cyhzdGF0cyk7XG4gIGNvbnN0IHJhdyA9IEpTT04uc3RyaW5naWZ5KG5vcm1hbGl6ZWQpO1xuICBtZW1vcnlTdG9yZS5zZXQoU1RPUkFHRV9LRVksIHJhdyk7XG4gIHRyeSB7XG4gICAgdHJ5IHtcbiAgICAgIHdpbmRvdy5sb2NhbFN0b3JhZ2Uuc2V0SXRlbShTVE9SQUdFX0tFWSwgcmF3KTtcbiAgICB9IGNhdGNoIHtcbiAgICAgIC8vIHNhbmRib3hlZCBpZnJhbWUgZmFsbGJhY2sgYWxyZWFkeSBzdG9yZWQgaW4gbWVtb3J5U3RvcmVcbiAgICB9XG4gICAgY29uc3QgcGZTdG9yYWdlID0gd2luZG93LnBpbGxvd2ZvcnQ/LnN0b3JhZ2U7XG4gICAgaWYgKHBmU3RvcmFnZSAmJiB0eXBlb2YgcGZTdG9yYWdlLnNldCA9PT0gJ2Z1bmN0aW9uJykge1xuICAgICAgYXdhaXQgcGZTdG9yYWdlLnNldChTVE9SQUdFX0tFWSwgbm9ybWFsaXplZCk7XG4gICAgfVxuICB9IGNhdGNoIHtcbiAgICAvLyBpZ25vcmUgc3RvcmFnZSBlcnJvcnNcbiAgfVxufVxuXG5leHBvcnQgYXN5bmMgZnVuY3Rpb24gcmVzZXRTdGF0cygpOiBQcm9taXNlPFNhdmVkU3RhdHM+IHtcbiAgY29uc3QgZnJlc2g6IFNhdmVkU3RhdHMgPSB7IC4uLkRFRkFVTFRfU1RBVFMgfTtcbiAgY29uc3QgcmF3ID0gSlNPTi5zdHJpbmdpZnkoZnJlc2gpO1xuICBtZW1vcnlTdG9yZS5zZXQoU1RPUkFHRV9LRVksIHJhdyk7XG4gIG1lbW9yeVN0b3JlLmRlbGV0ZShMRUdBQ1lfU1RPUkFHRV9LRVkpO1xuICB0cnkge1xuICAgIHRyeSB7XG4gICAgICB3aW5kb3cubG9jYWxTdG9yYWdlLnNldEl0ZW0oU1RPUkFHRV9LRVksIHJhdyk7XG4gICAgICB3aW5kb3cubG9jYWxTdG9yYWdlLnJlbW92ZUl0ZW0oTEVHQUNZX1NUT1JBR0VfS0VZKTtcbiAgICB9IGNhdGNoIHtcbiAgICAgIC8vIHNhbmRib3hlZCBpZnJhbWUgZmFsbGJhY2sgYWxyZWFkeSB1cGRhdGVkIGluIG1lbW9yeVN0b3JlXG4gICAgfVxuICAgIGNvbnN0IHBmU3RvcmFnZSA9IHdpbmRvdy5waWxsb3dmb3J0Py5zdG9yYWdlO1xuICAgIGlmIChwZlN0b3JhZ2UpIHtcbiAgICAgIGlmICh0eXBlb2YgcGZTdG9yYWdlLnNldCA9PT0gJ2Z1bmN0aW9uJykge1xuICAgICAgICBhd2FpdCBwZlN0b3JhZ2Uuc2V0KFNUT1JBR0VfS0VZLCBmcmVzaCk7XG4gICAgICB9XG4gICAgICBpZiAodHlwZW9mIHBmU3RvcmFnZS5kZWxldGUgPT09ICdmdW5jdGlvbicpIHtcbiAgICAgICAgYXdhaXQgcGZTdG9yYWdlLmRlbGV0ZShMRUdBQ1lfU1RPUkFHRV9LRVkpO1xuICAgICAgfVxuICAgIH1cbiAgfSBjYXRjaCB7XG4gICAgLy8gaWdub3JlIHN0b3JhZ2UgZXJyb3JzXG4gIH1cbiAgcmV0dXJuIGZyZXNoO1xufVxuXG4iLCAiZXhwb3J0IGNvbnN0IFJBTktJTkdfRU5EUE9JTlRfVVJMID1cbiAgJ2h0dHBzOi8vc2NyaXB0Lmdvb2dsZS5jb20vbWFjcm9zL3MvQUtmeWNid2Z3Ty1EOUJEbzJiVW1UX1p0aDNvZFBzaGJ6SUVrLUZlU0FENjd4MDVUM3VjY192c01lR0p0THJvUnVXdURjS0Z1L2V4ZWMnO1xuXG5jb25zdCBOSUNLTkFNRV9TVE9SQUdFX0tFWSA9ICdydW5lX2NhcmF2YW5fbmlja25hbWVfdjEnO1xuY29uc3QgUkVRVUVTVF9USU1FT1VUX01TID0gMTAwMDA7XG5cbmxldCBtZW1vcnlOaWNrbmFtZSA9ICcnO1xuXG5leHBvcnQgdHlwZSBSYW5raW5nTW9kZSA9ICdxdWljaycgfCAnZHJhZnQnO1xuXG5leHBvcnQgaW50ZXJmYWNlIFJhbmtpbmdFbnRyeSB7XG4gIHJhbms6IG51bWJlcjtcbiAgbmlja25hbWU6IHN0cmluZztcbiAgc2NvcmU6IG51bWJlcjtcbiAgc3RhZ2U6IG51bWJlcjtcbiAgdmVoaWNsZTogc3RyaW5nO1xuICBtb2RlOiBSYW5raW5nTW9kZSB8IHN0cmluZztcbiAgcnVuSWQ/OiBzdHJpbmc7XG4gIGNyZWF0ZWRBdD86IHN0cmluZztcbn1cblxuZXhwb3J0IGludGVyZmFjZSBSYW5raW5nU3VibWl0UGF5bG9hZCB7XG4gIG5pY2tuYW1lOiBzdHJpbmc7XG4gIHNjb3JlOiBudW1iZXI7XG4gIHN0YWdlOiBudW1iZXI7XG4gIHZlaGljbGU6IHN0cmluZztcbiAgbW9kZTogUmFua2luZ01vZGU7XG4gIHJ1bklkOiBzdHJpbmc7XG59XG5cbmV4cG9ydCBpbnRlcmZhY2UgUmFua2luZ0ZldGNoUmVzdWx0IHtcbiAgb2s6IGJvb2xlYW47XG4gIGVudHJpZXM6IFJhbmtpbmdFbnRyeVtdO1xuICBlcnJvck1lc3NhZ2U/OiBzdHJpbmc7XG59XG5cbmV4cG9ydCBpbnRlcmZhY2UgUmFua2luZ1N1Ym1pdFJlc3VsdCB7XG4gIG9rOiBib29sZWFuO1xuICBlcnJvck1lc3NhZ2U/OiBzdHJpbmc7XG59XG5cbmV4cG9ydCBmdW5jdGlvbiBzYW5pdGl6ZU5pY2tuYW1lKHJhdzogc3RyaW5nKTogc3RyaW5nIHtcbiAgY29uc3QgdHJpbW1lZCA9IHJhdy5yZXBsYWNlKC9bXFxyXFxuXFx0XSsvZywgJyAnKS50cmltKCk7XG4gIGlmICghdHJpbW1lZCkgcmV0dXJuICdBQUEnO1xuICByZXR1cm4gQXJyYXkuZnJvbSh0cmltbWVkKS5zbGljZSgwLCAyMCkuam9pbignJyk7XG59XG5cbmV4cG9ydCBmdW5jdGlvbiBsb2FkU2F2ZWROaWNrbmFtZSgpOiBzdHJpbmcge1xuICB0cnkge1xuICAgIGNvbnN0IHZhbCA9IHdpbmRvdy5sb2NhbFN0b3JhZ2UuZ2V0SXRlbShOSUNLTkFNRV9TVE9SQUdFX0tFWSk7XG4gICAgaWYgKHR5cGVvZiB2YWwgPT09ICdzdHJpbmcnKSB7XG4gICAgICByZXR1cm4gQXJyYXkuZnJvbSh2YWwudHJpbSgpKS5zbGljZSgwLCAyMCkuam9pbignJyk7XG4gICAgfVxuICB9IGNhdGNoIHtcbiAgICAvLyBzYW5kYm94ZWQgaWZyYW1lIGZhbGxiYWNrXG4gIH1cbiAgcmV0dXJuIG1lbW9yeU5pY2tuYW1lO1xufVxuXG5leHBvcnQgZnVuY3Rpb24gc2F2ZU5pY2tuYW1lKHJhdzogc3RyaW5nKTogdm9pZCB7XG4gIGNvbnN0IGNsZWFuZWQgPSBBcnJheS5mcm9tKHJhdy5yZXBsYWNlKC9bXFxyXFxuXFx0XSsvZywgJyAnKS50cmltKCkpLnNsaWNlKDAsIDIwKS5qb2luKCcnKTtcbiAgbWVtb3J5Tmlja25hbWUgPSBjbGVhbmVkO1xuICB0cnkge1xuICAgIGlmIChjbGVhbmVkKSB7XG4gICAgICB3aW5kb3cubG9jYWxTdG9yYWdlLnNldEl0ZW0oTklDS05BTUVfU1RPUkFHRV9LRVksIGNsZWFuZWQpO1xuICAgIH0gZWxzZSB7XG4gICAgICB3aW5kb3cubG9jYWxTdG9yYWdlLnJlbW92ZUl0ZW0oTklDS05BTUVfU1RPUkFHRV9LRVkpO1xuICAgIH1cbiAgfSBjYXRjaCB7XG4gICAgLy8gaWdub3JlIHN0b3JhZ2UgZXJyb3JzIGluIHJlc3RyaWN0ZWQgZW52aXJvbm1lbnRzXG4gIH1cbn1cblxuZXhwb3J0IGZ1bmN0aW9uIGdlbmVyYXRlUnVuSWQoKTogc3RyaW5nIHtcbiAgdHJ5IHtcbiAgICBpZiAodHlwZW9mIGNyeXB0byAhPT0gJ3VuZGVmaW5lZCcgJiYgdHlwZW9mIGNyeXB0by5yYW5kb21VVUlEID09PSAnZnVuY3Rpb24nKSB7XG4gICAgICByZXR1cm4gYHJjXyR7Y3J5cHRvLnJhbmRvbVVVSUQoKX1gO1xuICAgIH1cbiAgfSBjYXRjaCB7XG4gICAgLy8gZmFsbGJhY2sgYmVsb3dcbiAgfVxuICBjb25zdCB0cyA9IERhdGUubm93KCkudG9TdHJpbmcoMzYpO1xuICBjb25zdCByYW5kID0gTWF0aC5yYW5kb20oKS50b1N0cmluZygzNikuc2xpY2UoMiwgMTApO1xuICBjb25zdCByYW5kMiA9IE1hdGgucmFuZG9tKCkudG9TdHJpbmcoMzYpLnNsaWNlKDIsIDYpO1xuICByZXR1cm4gYHJjXyR7dHN9XyR7cmFuZH0ke3JhbmQyfWA7XG59XG5cbmV4cG9ydCBmdW5jdGlvbiBmb3JtYXRNb2RlTGFiZWwobW9kZTogc3RyaW5nKTogc3RyaW5nIHtcbiAgY29uc3Qgbm9ybWFsaXplZCA9IG1vZGUudHJpbSgpLnRvTG93ZXJDYXNlKCk7XG4gIGlmIChub3JtYWxpemVkID09PSAnZHJhZnQnKSByZXR1cm4gJ1x1MzBDOVx1MzBFOVx1MzBENVx1MzBDOCc7XG4gIGlmIChub3JtYWxpemVkID09PSAncXVpY2snKSByZXR1cm4gJ1x1MzBBRlx1MzBBNFx1MzBDM1x1MzBBRic7XG4gIHJldHVybiBtb2RlIHx8ICctJztcbn1cblxuZnVuY3Rpb24gY2xhc3NpZnlGZXRjaEVycm9yKGVycjogdW5rbm93bik6IHN0cmluZyB7XG4gIGlmIChlcnIgaW5zdGFuY2VvZiBET01FeGNlcHRpb24gJiYgZXJyLm5hbWUgPT09ICdBYm9ydEVycm9yJykge1xuICAgIHJldHVybiAnXHU5MDFBXHU0RkUxXHUzMDRDXHUzMEJGXHUzMEE0XHUzMEUwXHUzMEEyXHUzMEE2XHUzMEM4XHUzMDU3XHUzMDdFXHUzMDU3XHUzMDVGXHUzMDAyJztcbiAgfVxuICBpZiAoZXJyIGluc3RhbmNlb2YgRXJyb3IpIHtcbiAgICBjb25zdCBtc2cgPSBlcnIubWVzc2FnZS50b0xvd2VyQ2FzZSgpO1xuICAgIGlmIChcbiAgICAgIG1zZy5pbmNsdWRlcygnZmFpbGVkIHRvIGZldGNoJykgfHxcbiAgICAgIG1zZy5pbmNsdWRlcygnbmV0d29ya2Vycm9yJykgfHxcbiAgICAgIG1zZy5pbmNsdWRlcygnbG9hZCBmYWlsZWQnKSB8fFxuICAgICAgbXNnLmluY2x1ZGVzKCdjc3AnKSB8fFxuICAgICAgbXNnLmluY2x1ZGVzKCdjb250ZW50IHNlY3VyaXR5IHBvbGljeScpIHx8XG4gICAgICBtc2cuaW5jbHVkZXMoJ3JlZnVzZWQgdG8gY29ubmVjdCcpIHx8XG4gICAgICBtc2cuaW5jbHVkZXMoJ2Jsb2NrZWQnKVxuICAgICkge1xuICAgICAgcmV0dXJuICdcdTkwMUFcdTRGRTFcdTMwQThcdTMwRTlcdTMwRkNcdTMwN0VcdTMwNUZcdTMwNkZcdTMwQjVcdTMwRjNcdTMwQzlcdTMwRENcdTMwQzNcdTMwQUZcdTMwQjlcdTUyMzZcdTk2NTBcdTMwNkJcdTMwODhcdTMwOEFcdTU5MTZcdTkwRThcdTYzQTVcdTdEOUFcdTMwNjdcdTMwNERcdTMwN0VcdTMwNUJcdTMwOTNcdTMwMDInO1xuICAgIH1cbiAgICBpZiAobXNnLnN0YXJ0c1dpdGgoJ2h0dHAgJykpIHtcbiAgICAgIHJldHVybiBgXHUzMEI1XHUzMEZDXHUzMEQwXHUzMEZDXHU1RkRDXHU3QjU0XHUzMEE4XHUzMEU5XHUzMEZDXHVGRjA4JHtlcnIubWVzc2FnZX1cdUZGMDlgO1xuICAgIH1cbiAgfVxuICByZXR1cm4gJ1x1OTAxQVx1NEZFMVx1MzBBOFx1MzBFOVx1MzBGQ1x1MzA2Qlx1MzA4OFx1MzA4QVx1MzBBQVx1MzBGM1x1MzBFOVx1MzBBNFx1MzBGM1x1MzBFOVx1MzBGM1x1MzBBRFx1MzBGM1x1MzBCMFx1MzA2Qlx1NjNBNVx1N0Q5QVx1MzA2N1x1MzA0RFx1MzA3RVx1MzA1Qlx1MzA5M1x1MzA2N1x1MzA1N1x1MzA1Rlx1MzAwMic7XG59XG5cbmZ1bmN0aW9uIGV4dHJhY3RSYXdMaXN0KGRhdGE6IHVua25vd24pOiB1bmtub3duW10ge1xuICBpZiAoQXJyYXkuaXNBcnJheShkYXRhKSkgcmV0dXJuIGRhdGE7XG4gIGlmIChkYXRhICYmIHR5cGVvZiBkYXRhID09PSAnb2JqZWN0Jykge1xuICAgIGNvbnN0IG9iaiA9IGRhdGEgYXMgUmVjb3JkPHN0cmluZywgdW5rbm93bj47XG4gICAgY29uc3QgY2FuZGlkYXRlS2V5cyA9IFsncmFua2luZ3MnLCAncmFua2luZycsICdkYXRhJywgJ2l0ZW1zJywgJ3Jvd3MnLCAncmVjb3JkcycsICdlbnRyaWVzJywgJ2xlYWRlcmJvYXJkJywgJ2xpc3QnXTtcbiAgICBmb3IgKGNvbnN0IGtleSBvZiBjYW5kaWRhdGVLZXlzKSB7XG4gICAgICBpZiAoQXJyYXkuaXNBcnJheShvYmpba2V5XSkpIHtcbiAgICAgICAgcmV0dXJuIG9ialtrZXldIGFzIHVua25vd25bXTtcbiAgICAgIH1cbiAgICB9XG4gIH1cbiAgcmV0dXJuIFtdO1xufVxuXG5mdW5jdGlvbiBub3JtYWxpemVFbnRyeShyYXc6IHVua25vd24sIGluZGV4OiBudW1iZXIpOiBSYW5raW5nRW50cnkgfCBudWxsIHtcbiAgaWYgKCFyYXcgfHwgdHlwZW9mIHJhdyAhPT0gJ29iamVjdCcpIHJldHVybiBudWxsO1xuICBjb25zdCByID0gcmF3IGFzIFJlY29yZDxzdHJpbmcsIHVua25vd24+O1xuXG4gIGNvbnN0IG5pY2tuYW1lUmF3ID0gci5uaWNrbmFtZSA/PyByLm5hbWUgPz8gci5wbGF5ZXIgPz8gJ0FBQSc7XG4gIGNvbnN0IG5pY2tuYW1lID0gc2FuaXRpemVOaWNrbmFtZShTdHJpbmcobmlja25hbWVSYXcpKTtcbiAgY29uc3Qgc2NvcmUgPSBOdW1iZXIoci5zY29yZSA/PyAwKTtcbiAgY29uc3Qgc3RhZ2UgPSBOdW1iZXIoci5zdGFnZSA/PyByLnN0YWdlUmVhY2hlZCA/PyAxKTtcbiAgY29uc3QgdmVoaWNsZSA9IFN0cmluZyhyLnZlaGljbGUgPz8gci52ZWhpY2xlTmFtZSA/PyAnXHU2QzRFXHU3NTI4XHUzMEQzXHUzMEZDXHUzMEFGXHUzMEVCJykudHJpbSgpIHx8ICdcdTZDNEVcdTc1MjhcdTMwRDNcdTMwRkNcdTMwQUZcdTMwRUInO1xuICBjb25zdCBtb2RlUmF3ID0gU3RyaW5nKHIubW9kZSA/PyAncXVpY2snKS50cmltKCkudG9Mb3dlckNhc2UoKTtcbiAgY29uc3QgbW9kZSA9IG1vZGVSYXcgPT09ICdkcmFmdCcgPyAnZHJhZnQnIDogbW9kZVJhdyA9PT0gJ3F1aWNrJyA/ICdxdWljaycgOiBTdHJpbmcoci5tb2RlID8/ICdxdWljaycpO1xuICBjb25zdCBydW5JZCA9IHR5cGVvZiByLnJ1bklkID09PSAnc3RyaW5nJyA/IHIucnVuSWQgOiB0eXBlb2Ygci5ydW5faWQgPT09ICdzdHJpbmcnID8gci5ydW5faWQgOiB1bmRlZmluZWQ7XG4gIGNvbnN0IGNyZWF0ZWRBdCA9XG4gICAgdHlwZW9mIHIuY3JlYXRlZEF0ID09PSAnc3RyaW5nJ1xuICAgICAgPyByLmNyZWF0ZWRBdFxuICAgICAgOiB0eXBlb2Ygci50aW1lc3RhbXAgPT09ICdzdHJpbmcnXG4gICAgICA/IHIudGltZXN0YW1wXG4gICAgICA6IHVuZGVmaW5lZDtcblxuICByZXR1cm4ge1xuICAgIHJhbms6IE51bWJlci5pc0Zpbml0ZShOdW1iZXIoci5yYW5rKSkgJiYgTnVtYmVyKHIucmFuaykgPiAwID8gTnVtYmVyKHIucmFuaykgOiBpbmRleCArIDEsXG4gICAgbmlja25hbWUsXG4gICAgc2NvcmU6IE51bWJlci5pc0Zpbml0ZShzY29yZSkgPyBNYXRoLm1heCgwLCBNYXRoLmZsb29yKHNjb3JlKSkgOiAwLFxuICAgIHN0YWdlOiBOdW1iZXIuaXNGaW5pdGUoc3RhZ2UpID8gTWF0aC5tYXgoMSwgTWF0aC5mbG9vcihzdGFnZSkpIDogMSxcbiAgICB2ZWhpY2xlLFxuICAgIG1vZGUsXG4gICAgcnVuSWQsXG4gICAgY3JlYXRlZEF0LFxuICB9O1xufVxuXG5leHBvcnQgYXN5bmMgZnVuY3Rpb24gZmV0Y2hPbmxpbmVSYW5raW5ncygpOiBQcm9taXNlPFJhbmtpbmdGZXRjaFJlc3VsdD4ge1xuICBjb25zdCBjb250cm9sbGVyID0gbmV3IEFib3J0Q29udHJvbGxlcigpO1xuICBjb25zdCB0aW1lciA9IHdpbmRvdy5zZXRUaW1lb3V0KCgpID0+IGNvbnRyb2xsZXIuYWJvcnQoKSwgUkVRVUVTVF9USU1FT1VUX01TKTtcblxuICB0cnkge1xuICAgIGNvbnN0IHJlcyA9IGF3YWl0IGZldGNoKFJBTktJTkdfRU5EUE9JTlRfVVJMLCB7XG4gICAgICBtZXRob2Q6ICdHRVQnLFxuICAgICAgY2FjaGU6ICduby1zdG9yZScsXG4gICAgICBzaWduYWw6IGNvbnRyb2xsZXIuc2lnbmFsLFxuICAgIH0pO1xuXG4gICAgaWYgKCFyZXMub2spIHtcbiAgICAgIHRocm93IG5ldyBFcnJvcihgSFRUUCAke3Jlcy5zdGF0dXN9YCk7XG4gICAgfVxuXG4gICAgY29uc3QgdGV4dCA9IGF3YWl0IHJlcy50ZXh0KCk7XG4gICAgbGV0IHBhcnNlZDogdW5rbm93bjtcbiAgICB0cnkge1xuICAgICAgcGFyc2VkID0gSlNPTi5wYXJzZSh0ZXh0KTtcbiAgICB9IGNhdGNoIHtcbiAgICAgIHJldHVybiB7XG4gICAgICAgIG9rOiBmYWxzZSxcbiAgICAgICAgZW50cmllczogW10sXG4gICAgICAgIGVycm9yTWVzc2FnZTogJ1x1MzBFOVx1MzBGM1x1MzBBRFx1MzBGM1x1MzBCMFx1NUZEQ1x1N0I1NFx1MzA2RVx1NUY2Mlx1NUYwRlx1MzA5Mlx1ODlFM1x1Njc5MFx1MzA2N1x1MzA0RFx1MzA3RVx1MzA1Qlx1MzA5M1x1MzA2N1x1MzA1N1x1MzA1Rlx1MzAwMicsXG4gICAgICB9O1xuICAgIH1cblxuICAgIGlmIChwYXJzZWQgJiYgdHlwZW9mIHBhcnNlZCA9PT0gJ29iamVjdCcgJiYgIUFycmF5LmlzQXJyYXkocGFyc2VkKSkge1xuICAgICAgY29uc3Qgb2JqID0gcGFyc2VkIGFzIFJlY29yZDxzdHJpbmcsIHVua25vd24+O1xuICAgICAgaWYgKG9iai5vayA9PT0gZmFsc2UgfHwgb2JqLmVycm9yKSB7XG4gICAgICAgIHJldHVybiB7XG4gICAgICAgICAgb2s6IGZhbHNlLFxuICAgICAgICAgIGVudHJpZXM6IFtdLFxuICAgICAgICAgIGVycm9yTWVzc2FnZTogdHlwZW9mIG9iai5lcnJvciA9PT0gJ3N0cmluZycgPyBvYmouZXJyb3IgOiAnXHUzMEU5XHUzMEYzXHUzMEFEXHUzMEYzXHUzMEIwXHU1M0Q2XHU1Rjk3XHUzMDZCXHU1OTMxXHU2NTU3XHUzMDU3XHUzMDdFXHUzMDU3XHUzMDVGXHUzMDAyJyxcbiAgICAgICAgfTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICBjb25zdCByYXdMaXN0ID0gZXh0cmFjdFJhd0xpc3QocGFyc2VkKTtcbiAgICBjb25zdCBlbnRyaWVzID0gcmF3TGlzdFxuICAgICAgLm1hcCgoaXRlbSwgaWR4KSA9PiBub3JtYWxpemVFbnRyeShpdGVtLCBpZHgpKVxuICAgICAgLmZpbHRlcigoaXRlbSk6IGl0ZW0gaXMgUmFua2luZ0VudHJ5ID0+IGl0ZW0gIT09IG51bGwpXG4gICAgICAuc29ydCgoYSwgYikgPT4ge1xuICAgICAgICBpZiAoYi5zY29yZSAhPT0gYS5zY29yZSkgcmV0dXJuIGIuc2NvcmUgLSBhLnNjb3JlO1xuICAgICAgICByZXR1cm4gYi5zdGFnZSAtIGEuc3RhZ2U7XG4gICAgICB9KVxuICAgICAgLm1hcCgoZW50cnksIGlkeCkgPT4gKHsgLi4uZW50cnksIHJhbms6IGlkeCArIDEgfSkpO1xuXG4gICAgcmV0dXJuIHsgb2s6IHRydWUsIGVudHJpZXMgfTtcbiAgfSBjYXRjaCAoZXJyKSB7XG4gICAgcmV0dXJuIHtcbiAgICAgIG9rOiBmYWxzZSxcbiAgICAgIGVudHJpZXM6IFtdLFxuICAgICAgZXJyb3JNZXNzYWdlOiBjbGFzc2lmeUZldGNoRXJyb3IoZXJyKSxcbiAgICB9O1xuICB9IGZpbmFsbHkge1xuICAgIHdpbmRvdy5jbGVhclRpbWVvdXQodGltZXIpO1xuICB9XG59XG5cbmV4cG9ydCBhc3luYyBmdW5jdGlvbiBzdWJtaXRPbmxpbmVTY29yZShwYXlsb2FkOiBSYW5raW5nU3VibWl0UGF5bG9hZCk6IFByb21pc2U8UmFua2luZ1N1Ym1pdFJlc3VsdD4ge1xuICBjb25zdCBjb250cm9sbGVyID0gbmV3IEFib3J0Q29udHJvbGxlcigpO1xuICBjb25zdCB0aW1lciA9IHdpbmRvdy5zZXRUaW1lb3V0KCgpID0+IGNvbnRyb2xsZXIuYWJvcnQoKSwgUkVRVUVTVF9USU1FT1VUX01TKTtcblxuICB0cnkge1xuICAgIGNvbnN0IHJlcyA9IGF3YWl0IGZldGNoKFJBTktJTkdfRU5EUE9JTlRfVVJMLCB7XG4gICAgICBtZXRob2Q6ICdQT1NUJyxcbiAgICAgIGhlYWRlcnM6IHtcbiAgICAgICAgJ0NvbnRlbnQtVHlwZSc6ICd0ZXh0L3BsYWluO2NoYXJzZXQ9dXRmLTgnLFxuICAgICAgfSxcbiAgICAgIGJvZHk6IEpTT04uc3RyaW5naWZ5KHBheWxvYWQpLFxuICAgICAgc2lnbmFsOiBjb250cm9sbGVyLnNpZ25hbCxcbiAgICB9KTtcblxuICAgIGlmICghcmVzLm9rKSB7XG4gICAgICB0aHJvdyBuZXcgRXJyb3IoYEhUVFAgJHtyZXMuc3RhdHVzfWApO1xuICAgIH1cblxuICAgIGNvbnN0IHRleHQgPSBhd2FpdCByZXMudGV4dCgpO1xuICAgIGlmICh0ZXh0LnRyaW0oKSkge1xuICAgICAgdHJ5IHtcbiAgICAgICAgY29uc3QgcGFyc2VkID0gSlNPTi5wYXJzZSh0ZXh0KSBhcyBSZWNvcmQ8c3RyaW5nLCB1bmtub3duPjtcbiAgICAgICAgaWYgKHBhcnNlZCAmJiB0eXBlb2YgcGFyc2VkID09PSAnb2JqZWN0JyAmJiAocGFyc2VkLm9rID09PSBmYWxzZSB8fCBwYXJzZWQuZXJyb3IpKSB7XG4gICAgICAgICAgcmV0dXJuIHtcbiAgICAgICAgICAgIG9rOiBmYWxzZSxcbiAgICAgICAgICAgIGVycm9yTWVzc2FnZTogdHlwZW9mIHBhcnNlZC5lcnJvciA9PT0gJ3N0cmluZycgPyBwYXJzZWQuZXJyb3IgOiAnXHUzMEI5XHUzMEIzXHUzMEEyXHU3NjdCXHU5MzMyXHUzMDZCXHU1OTMxXHU2NTU3XHUzMDU3XHUzMDdFXHUzMDU3XHUzMDVGXHUzMDAyJyxcbiAgICAgICAgICB9O1xuICAgICAgICB9XG4gICAgICB9IGNhdGNoIHtcbiAgICAgICAgLy8gTm9uLUpTT04gMjAwIE9LIHRleHQgZnJvbSBHQVMgaXMgc3RpbGwgdHJlYXRlZCBhcyBzdWNjZXNzXG4gICAgICB9XG4gICAgfVxuXG4gICAgcmV0dXJuIHsgb2s6IHRydWUgfTtcbiAgfSBjYXRjaCAoZXJyKSB7XG4gICAgcmV0dXJuIHtcbiAgICAgIG9rOiBmYWxzZSxcbiAgICAgIGVycm9yTWVzc2FnZTogY2xhc3NpZnlGZXRjaEVycm9yKGVyciksXG4gICAgfTtcbiAgfSBmaW5hbGx5IHtcbiAgICB3aW5kb3cuY2xlYXJUaW1lb3V0KHRpbWVyKTtcbiAgfVxufVxuXG5leHBvcnQgZnVuY3Rpb24gYnVpbGRTaGFyZVNjb3JlVGV4dChvcHRzOiB7XG4gIGhhc0N1cnJlbnRSdW46IGJvb2xlYW47XG4gIG5pY2tuYW1lOiBzdHJpbmc7XG4gIHNjb3JlOiBudW1iZXI7XG4gIHN0YWdlOiBudW1iZXI7XG4gIHZlaGljbGU6IHN0cmluZztcbiAgbW9kZTogUmFua2luZ01vZGU7XG4gIGJlc3RTY29yZTogbnVtYmVyO1xuICBiZXN0U3RhZ2U6IG51bWJlcjtcbiAgd2luczogbnVtYmVyO1xufSk6IHN0cmluZyB7XG4gIGlmIChvcHRzLmhhc0N1cnJlbnRSdW4pIHtcbiAgICBjb25zdCBuaWNrID0gc2FuaXRpemVOaWNrbmFtZShvcHRzLm5pY2tuYW1lKTtcbiAgICByZXR1cm4gYFx1MzAxMFJ1bmUgQ2FyYXZhblx1MzAxMVx1MzBDQlx1MzBDM1x1MzBBRlx1MzBDRFx1MzBGQ1x1MzBFMDogJHtuaWNrfSAvIFNDT1JFOiAke29wdHMuc2NvcmUudG9Mb2NhbGVTdHJpbmcoKX0gcHQgLyBcdTUyMzBcdTkwNTQ6IFNUQUdFICR7b3B0cy5zdGFnZX0gLyBcdTMwRDNcdTMwRkNcdTMwQUZcdTMwRUI6ICR7b3B0cy52ZWhpY2xlfSAvIFx1MzBFMlx1MzBGQ1x1MzBDOTogJHtmb3JtYXRNb2RlTGFiZWwob3B0cy5tb2RlKX1gO1xuICB9XG4gIGNvbnN0IGJlc3RTdGFnZSA9IE1hdGgubWF4KDEsIG9wdHMuYmVzdFN0YWdlKTtcbiAgcmV0dXJuIGBcdTMwMTBSdW5lIENhcmF2YW5cdTMwMTFcdTgxRUFcdTVERjFcdTMwRDlcdTMwQjlcdTMwQzg6ICR7b3B0cy5iZXN0U2NvcmUudG9Mb2NhbGVTdHJpbmcoKX0gcHQgLyBcdTY3MDBcdTlBRDhcdTUyMzBcdTkwNTQ6IFNUQUdFICR7YmVzdFN0YWdlfSAvIFx1OTAxQVx1N0I5N1x1MzBBRlx1MzBFQVx1MzBBMjogJHtvcHRzLndpbnN9YDtcbn1cblxuZXhwb3J0IGFzeW5jIGZ1bmN0aW9uIGNvcHlUZXh0VG9DbGlwYm9hcmQodGV4dDogc3RyaW5nKTogUHJvbWlzZTxib29sZWFuPiB7XG4gIHRyeSB7XG4gICAgaWYgKG5hdmlnYXRvci5jbGlwYm9hcmQgJiYgdHlwZW9mIG5hdmlnYXRvci5jbGlwYm9hcmQud3JpdGVUZXh0ID09PSAnZnVuY3Rpb24nKSB7XG4gICAgICBhd2FpdCBuYXZpZ2F0b3IuY2xpcGJvYXJkLndyaXRlVGV4dCh0ZXh0KTtcbiAgICAgIHJldHVybiB0cnVlO1xuICAgIH1cbiAgfSBjYXRjaCB7XG4gICAgLy8gZmFsbGJhY2sgYmVsb3dcbiAgfVxuXG4gIHRyeSB7XG4gICAgY29uc3QgdGEgPSBkb2N1bWVudC5jcmVhdGVFbGVtZW50KCd0ZXh0YXJlYScpO1xuICAgIHRhLnZhbHVlID0gdGV4dDtcbiAgICB0YS5zZXRBdHRyaWJ1dGUoJ3JlYWRvbmx5JywgJycpO1xuICAgIHRhLnN0eWxlLnBvc2l0aW9uID0gJ2ZpeGVkJztcbiAgICB0YS5zdHlsZS5sZWZ0ID0gJy05OTk5cHgnO1xuICAgIHRhLnN0eWxlLnRvcCA9ICcwJztcbiAgICBkb2N1bWVudC5ib2R5LmFwcGVuZENoaWxkKHRhKTtcbiAgICB0YS5mb2N1cygpO1xuICAgIHRhLnNlbGVjdCgpO1xuICAgIGNvbnN0IG9rID0gZG9jdW1lbnQuZXhlY0NvbW1hbmQoJ2NvcHknKTtcbiAgICBkb2N1bWVudC5ib2R5LnJlbW92ZUNoaWxkKHRhKTtcbiAgICByZXR1cm4gb2s7XG4gIH0gY2F0Y2gge1xuICAgIHJldHVybiBmYWxzZTtcbiAgfVxufVxuIiwgImV4cG9ydCBpbnRlcmZhY2UgS2V5d29yZFRpcERlZiB7XG4gIGtleTogc3RyaW5nO1xuICBsYWJlbDogc3RyaW5nO1xuICBpY29uOiBzdHJpbmc7XG4gIGNhdGVnb3J5OiAna2V5d29yZCcgfCAnYXR0YWNrJyB8ICdyYW5nZScgfCAnYXR0cmlidXRlJztcbiAgc2hvcnREZXNjOiBzdHJpbmc7XG4gIGRldGFpbERlc2M6IHN0cmluZztcbn1cblxuZXhwb3J0IGNvbnN0IEtFWVdPUkRfVElQUzogUmVjb3JkPHN0cmluZywgS2V5d29yZFRpcERlZj4gPSB7XG4gIGhlYXZ5X2FybW9yOiB7XG4gICAga2V5OiAnaGVhdnlfYXJtb3InLFxuICAgIGxhYmVsOiAnXHU5MUNEXHU4OEM1JyxcbiAgICBpY29uOiAnXHVEODNEXHVERUUxJyxcbiAgICBjYXRlZ29yeTogJ2tleXdvcmQnLFxuICAgIHNob3J0RGVzYzogJ1x1NTNEN1x1MzA1MVx1MzA4Qlx1MzBDMFx1MzBFMVx1MzBGQ1x1MzBCOFx1MzA5Mlx1NjU3MFx1NTAyNFx1NTIwNlx1OEVGRFx1NkUxQlx1RkYwOFx1NjcwMFx1NEY0RTFcdUZGMDknLFxuICAgIGRldGFpbERlc2M6XG4gICAgICAnXHUzMDEwXHU5MUNEXHU4OEM1LU5cdTMwMTFcdTY1NzVcdTMwNEJcdTMwODlcdTUzRDdcdTMwNTFcdTMwOEJcdTMwQzBcdTMwRTFcdTMwRkNcdTMwQjhcdTMwOTJOXHU4RUZEXHU2RTFCXHUzMDU5XHUzMDhCXHVGRjA4XHU2NzAwXHU0RjRFMVx1MzBDMFx1MzBFMVx1MzBGQ1x1MzBCOFx1MzA2Rlx1NTNEN1x1MzA1MVx1MzA4Qlx1RkYwOVx1MzAwMlx1MzA1Rlx1MzA2MFx1MzA1N1x1MzAwQ1x1OENBQlx1OTAxQVx1MzAwRFx1MzA5Mlx1NjMwMVx1MzA2NFx1NjUzQlx1NjQ4M1x1MzA2Qlx1MzA2Rlx1OEVGRFx1NkUxQlx1MzA0Q1x1NzEyMVx1NTJCOVx1NTMxNlx1MzA1NVx1MzA4Q1x1MzA4Qlx1MzAwMicsXG4gIH0sXG4gIGZpcnN0X3N0cmlrZToge1xuICAgIGtleTogJ2ZpcnN0X3N0cmlrZScsXG4gICAgbGFiZWw6ICdcdTUxNDhcdTUyMzYnLFxuICAgIGljb246ICdcdTI2QTEnLFxuICAgIGNhdGVnb3J5OiAna2V5d29yZCcsXG4gICAgc2hvcnREZXNjOiAnXHU5MDFBXHU1RTM4XHUzMEU2XHUzMENCXHUzMEMzXHUzMEM4XHUzMDg4XHUzMDhBXHU1MTQ4XHUzMDZCXHU2NTNCXHU2NDgzXHUzMDU5XHUzMDhCJyxcbiAgICBkZXRhaWxEZXNjOlxuICAgICAgJ1x1MzAxMFx1NTE0OFx1NTIzNlx1MzAxMVx1NEVBNFx1NjIyNlx1NjY0Mlx1MzAwMVx1OTAxQVx1NUUzOFx1MzBFNlx1MzBDQlx1MzBDM1x1MzBDOFx1MzA4NFx1OTAxQVx1NUUzOFx1MzBEM1x1MzBGQ1x1MzBBRlx1MzBFQlx1MzA4OFx1MzA4QVx1NTE0OFx1MzA2Qlx1NjUzQlx1NjQ4M1x1MzA5Mlx1ODg0Q1x1MzA0Nlx1MzAwMlx1NTE0OFx1NTIzNlx1NjUzQlx1NjQ4M1x1MzA2N1x1NjU3NVx1MzA5Mlx1NjQ4M1x1NzgzNFx1MzA1OVx1MzA4Q1x1MzA3MFx1MzAwMVx1MzA1RFx1MzA2RVx1NjU3NVx1MzA0Qlx1MzA4OVx1MzA2RVx1NjUzQlx1NjQ4M1x1MzA5Mlx1NTNEN1x1MzA1MVx1MzA1QVx1MzA2Qlx1NkUwOFx1MzA4MFx1MzAwMicsXG4gIH0sXG4gIHBpZXJjZToge1xuICAgIGtleTogJ3BpZXJjZScsXG4gICAgbGFiZWw6ICdcdThDQUJcdTkwMUEnLFxuICAgIGljb246ICdcdTI3QjYnLFxuICAgIGNhdGVnb3J5OiAna2V5d29yZCcsXG4gICAgc2hvcnREZXNjOiAnXHU5MUNEXHU4OEM1XHUzMDkyXHU3MTIxXHU4OTk2XHVGRjA2XHU0RjU5XHU1MjcwXHUzMEMwXHUzMEUxXHUzMDRDXHU2NTc1XHUzMEQzXHUzMEZDXHUzMEFGXHUzMEVCXHUzMDc4XHU4Q0FCXHU5MDFBJyxcbiAgICBkZXRhaWxEZXNjOlxuICAgICAgJ1x1MzAxMFx1OENBQlx1OTAxQVx1MzAxMVx1NzZGOFx1NjI0Qlx1MzA2RVx1MzAwQ1x1OTFDRFx1ODhDNVx1MzAwRFx1MzA2Qlx1MzA4OFx1MzA4Qlx1MzBDMFx1MzBFMVx1MzBGQ1x1MzBCOFx1OEVGRFx1NkUxQlx1MzA5Mlx1NUI4Q1x1NTE2OFx1MzA2Qlx1NzEyMVx1ODk5Nlx1MzA1OVx1MzA4Qlx1MzAwMlx1MzA1NVx1MzA4OVx1MzA2Qlx1NkI2M1x1OTc2Mlx1NjUzQlx1NjQ4M1x1MzA2N1x1NjU3NVx1MzBFNlx1MzBDQlx1MzBDM1x1MzBDOFx1MzA5Mlx1NjQ4M1x1NzgzNFx1MzA1N1x1MzA1Rlx1OTY5Qlx1MzAwMVx1NEY1OVx1NTI3MFx1MzBDMFx1MzBFMVx1MzBGQ1x1MzBCOFx1MzA0Q1x1MzA1RFx1MzA2RVx1MzA3RVx1MzA3RVx1NjU3NVx1MzBEM1x1MzBGQ1x1MzBBRlx1MzBFQlx1MzA2Qlx1OENBQlx1OTAxQVx1MzA1OVx1MzA4Qlx1MzAwMicsXG4gIH0sXG4gIGFudGlfYWlyOiB7XG4gICAga2V5OiAnYW50aV9haXInLFxuICAgIGxhYmVsOiAnXHU1QkZFXHU3QTdBJyxcbiAgICBpY29uOiAnXHUyNUNFJyxcbiAgICBjYXRlZ29yeTogJ2tleXdvcmQnLFxuICAgIHNob3J0RGVzYzogJ1x1N0E3QVx1NEUyRFx1MzBFNlx1MzBDQlx1MzBDM1x1MzBDOFx1MzA3OFx1MzA2RVx1MzBDMFx1MzBFMVx1MzBGQ1x1MzBCOFx1MzA0Q1x1NTg5N1x1NTJBMCcsXG4gICAgZGV0YWlsRGVzYzpcbiAgICAgICdcdTMwMTBcdTVCRkVcdTdBN0ErTlx1MzAxMVx1MzAwQ1x1N0E3QVx1NEUyRFx1MzAwRFx1NUM1RVx1NjAyN1x1MzA2RVx1MzBFNlx1MzBDQlx1MzBDM1x1MzBDOFx1MzA5Mlx1NjUzQlx1NjQ4M1x1MzA1OVx1MzA4Qlx1OTY5Qlx1MzAwMVx1MzBDMFx1MzBFMVx1MzBGQ1x1MzBCOFx1MzA0QytOXHU1ODk3XHU1MkEwXHUzMDU5XHUzMDhCXHUzMDAyXHU1QzA0XHU2NDgzXHUzMEU2XHUzMENCXHUzMEMzXHUzMEM4XHUzMDZGXHU2QTE5XHU2RTk2XHUzMDY3XHU1QkZFXHU3QTdBKzJcdTMwOTJcdTYzMDFcdTMwNjRcdTMwMDInLFxuICB9LFxuICBhbnRpX2dyb3VuZDoge1xuICAgIGtleTogJ2FudGlfZ3JvdW5kJyxcbiAgICBsYWJlbDogJ1x1NUJGRVx1NTczMCcsXG4gICAgaWNvbjogJ1x1Mjc1NicsXG4gICAgY2F0ZWdvcnk6ICdrZXl3b3JkJyxcbiAgICBzaG9ydERlc2M6ICdcdTU3MzBcdTRFMEFcdTMwRTZcdTMwQ0JcdTMwQzNcdTMwQzhcdTMwRkJcdTMwRDNcdTMwRkNcdTMwQUZcdTMwRUJcdTMwNzhcdTMwNkVcdTMwQzBcdTMwRTFcdTMwRkNcdTMwQjhcdTU4OTdcdTUyQTAnLFxuICAgIGRldGFpbERlc2M6XG4gICAgICAnXHUzMDEwXHU1QkZFXHU1NzMwK05cdTMwMTFcdTMwMENcdTU3MzBcdTRFMEFcdTMwMERcdTVDNUVcdTYwMjdcdTMwNkVcdTMwRTZcdTMwQ0JcdTMwQzNcdTMwQzhcdTMwNEFcdTMwODhcdTMwNzNcdTRFMkRcdTU5MkVcdTMwRDNcdTMwRkNcdTMwQUZcdTMwRUJcdTMwOTJcdTY1M0JcdTY0ODNcdTMwNTlcdTMwOEJcdTk2OUJcdTMwMDFcdTMwQzBcdTMwRTFcdTMwRkNcdTMwQjhcdTMwNEMrTlx1NTg5N1x1NTJBMFx1MzA1OVx1MzA4Qlx1MzAwMicsXG4gIH0sXG4gIGFkamFjZW50X2J1ZmY6IHtcbiAgICBrZXk6ICdhZGphY2VudF9idWZmJyxcbiAgICBsYWJlbDogJ1x1OTZBM1x1NjNBNVx1MzBEMFx1MzBENScsXG4gICAgaWNvbjogJ1x1MjcyNycsXG4gICAgY2F0ZWdvcnk6ICdrZXl3b3JkJyxcbiAgICBzaG9ydERlc2M6ICdcdTRFMEFcdTRFMEJcdTVERTZcdTUzRjNcdTMwNkJcdTk2QTNcdTYzQTVcdTMwNTlcdTMwOEJcdTU0NzNcdTY1QjlcdTMwOTJcdTVGMzdcdTUzMTYnLFxuICAgIGRldGFpbERlc2M6XG4gICAgICAnXHUzMDEwXHU5NkEzXHU2M0E1XHUzMEQwXHUzMEQ1XHUzMDExXHU4MUVBXHU4RUNEXHU3NkU0XHU5NzYyXHUzMDY3XHU0RTBBXHU0RTBCXHU1REU2XHU1M0YzXHUzMDZCXHU5NkEzXHU2M0E1XHUzMDU5XHUzMDhCXHU1NDczXHU2NUI5XHUzMEU2XHUzMENCXHUzMEMzXHUzMEM4XHUzMDkyXHU1RjM3XHU1MzE2XHUzMDU5XHUzMDhCXHUzMDAyQVRcdTVGMzdcdTUzMTZcdTMwNkZcdTU4MzRcdTMwNkJcdTMwNDRcdTMwOEJcdTk1OTNcdTMwNUFcdTMwNjNcdTMwNjhcdTY3MDlcdTUyQjlcdTMwNkFcdTMwQUFcdTMwRkNcdTMwRTlcdTUyQjlcdTY3OUNcdTMwMDFIUFx1NUYzN1x1NTMxNlx1MzA2Rlx1OTE0RFx1N0Y2RVx1NjY0Mlx1MzA2Qlx1NEVEOFx1NEUwRVx1MzA1NVx1MzA4Q1x1MzA4Qlx1MzAwMicsXG4gIH0sXG4gIG9uX2tpbGw6IHtcbiAgICBrZXk6ICdvbl9raWxsJyxcbiAgICBsYWJlbDogJ1x1NjQ4M1x1NzgzNFx1NjY0MicsXG4gICAgaWNvbjogJ1x1MjYwNScsXG4gICAgY2F0ZWdvcnk6ICdrZXl3b3JkJyxcbiAgICBzaG9ydERlc2M6ICdcdTY1NzVcdTMwRTZcdTMwQ0JcdTMwQzNcdTMwQzhcdTY0ODNcdTc4MzRcdTY2NDJcdTMwNkJcdThGRkRcdTUyQTBcdTUyQjlcdTY3OUNcdTMwNENcdTc2N0FcdTUyRDUnLFxuICAgIGRldGFpbERlc2M6XG4gICAgICAnXHUzMDEwXHU2NDgzXHU3ODM0XHU2NjQyXHU1MkI5XHU2NzlDXHUzMDExXHU4MUVBXHU4RUFCXHUzMDZFXHU2NTNCXHU2NDgzXHUzMDY3XHU2NTc1XHUzMEU2XHUzMENCXHUzMEMzXHUzMEM4XHUzMDkyXHU2NDgzXHU3ODM0XHUzMDU3XHUzMDVGXHU5NjlCXHUzMDAxXHU2QjIxXHUzMEJGXHUzMEZDXHUzMEYzXHUzMEIzXHUzMEI5XHUzMEM4XHU1ODk3XHU1MkEwXHUzMEZCXHU4MUVBXHU4RUNEXHUzMEQzXHUzMEZDXHUzMEFGXHUzMEVCXHU1NkRFXHU1RkE5XHUzMEZCXHU2NTc1XHUzMEQzXHUzMEZDXHUzMEFGXHUzMEVCXHU4RkZEXHU2NDgzXHUzMEZCXHU4MUVBXHU1REYxQVRcdTVGMzdcdTUzMTZcdTMwNkFcdTMwNjlcdTMwNkVcdTcyNzlcdTZCOEFcdTUyQjlcdTY3OUNcdTMwNENcdTc2N0FcdTUyRDVcdTMwNTlcdTMwOEJcdTMwMDInLFxuICB9LFxuICBtZWxlZToge1xuICAgIGtleTogJ21lbGVlJyxcbiAgICBsYWJlbDogJ1x1OEZEMVx1NjNBNScsXG4gICAgaWNvbjogJ1x1MjY5NCcsXG4gICAgY2F0ZWdvcnk6ICdhdHRhY2snLFxuICAgIHNob3J0RGVzYzogJ1x1OUFEOFx1NzA2Qlx1NTI5Qlx1MzA2MFx1MzA0Q1x1NTczMFx1NEUwQVx1OEZEMVx1NjNBNVx1MzA2Rlx1N0E3QVx1NEUyRFx1MzA2Qlx1NUM0QVx1MzA0Qlx1MzA2QVx1MzA0NCcsXG4gICAgZGV0YWlsRGVzYzpcbiAgICAgICdcdTMwMTBcdThGRDFcdTYzQTVcdTMwMTFcdTc2RjRcdTYzQTVcdTY1QUNcdTMwOEFcdThGQkNcdTMwODBcdTY1M0JcdTY0ODNcdTdBMkVcdTUyMjVcdTMwMDJcdTU3MzBcdTRFMEFcdTMwRTZcdTMwQ0JcdTMwQzNcdTMwQzhcdTMwNkVcdThGRDFcdTYzQTVcdTY1M0JcdTY0ODNcdTMwNkZcdTMwMENcdTdBN0FcdTRFMkRcdTMwMERcdTMwRTZcdTMwQ0JcdTMwQzNcdTMwQzhcdTMwNkJcdTU0N0RcdTRFMkRcdTMwNTdcdTMwNkFcdTMwNDRcdTMwMDJcdTdBN0FcdTRFMkRcdTMwRTZcdTMwQ0JcdTMwQzNcdTMwQzhcdTMwNkVcdThGRDFcdTYzQTVcdTY1M0JcdTY0ODNcdTMwNkZcdTU3MzBcdTRFMEFcdTMwRkJcdTdBN0FcdTRFMkRcdTMwNjlcdTMwNjFcdTMwODlcdTMwNkJcdTMwODJcdTU0N0RcdTRFMkRcdTMwNTlcdTMwOEJcdTMwMDInLFxuICB9LFxuICByYW5nZWQ6IHtcbiAgICBrZXk6ICdyYW5nZWQnLFxuICAgIGxhYmVsOiAnXHU1QzA0XHU2NDgzJyxcbiAgICBpY29uOiAnXHUyN0E0JyxcbiAgICBjYXRlZ29yeTogJ2F0dGFjaycsXG4gICAgc2hvcnREZXNjOiAnXHU1NzMwXHU0RTBBXHUzMEZCXHU3QTdBXHU0RTJEXHU0RTIxXHU1QkZFXHU1RkRDXHVGRjA2XHU2QTE5XHU2RTk2XHUzMDY3XHU1QkZFXHU3QTdBKzInLFxuICAgIGRldGFpbERlc2M6XG4gICAgICAnXHUzMDEwXHU1QzA0XHU2NDgzXHUzMDExXHU5MDYwXHU4REREXHU5NkUyXHUzMDRCXHUzMDg5XHU3N0UyXHUzMDg0XHU5QjU0XHU1RjNFXHUzMDkyXHU2NTNFXHUzMDY0XHU2NTNCXHU2NDgzXHU3QTJFXHU1MjI1XHUzMDAyXHU1NzMwXHU0RTBBXHUzMEZCXHU3QTdBXHU0RTJEXHUzMDY5XHUzMDYxXHUzMDg5XHUzMDZCXHUzMDgyXHU1NDdEXHU0RTJEXHUzMDU3XHUzMDAxXHU3QTdBXHU0RTJEXHUzMEU2XHUzMENCXHUzMEMzXHUzMEM4XHUzMDZCXHU1QkZFXHUzMDU3XHUzMDY2XHUzMDZGXHU2QTE5XHU2RTk2XHUzMDY3XHUzMDBDXHU1QkZFXHU3QTdBKzJcdTMwMERcdTMwNkVcdTMwRENcdTMwRkNcdTMwQ0FcdTMwQjlcdTMwOTJcdTVGOTdcdTMwOEJcdTMwMDInLFxuICB9LFxuICBhb2U6IHtcbiAgICBrZXk6ICdhb2UnLFxuICAgIGxhYmVsOiAnXHU3QkM0XHU1NkYyJyxcbiAgICBpY29uOiAnXHUyNzI2JyxcbiAgICBjYXRlZ29yeTogJ2F0dGFjaycsXG4gICAgc2hvcnREZXNjOiAnXHU1NzMwXHU0RTBBXHUzMEZCXHU3QTdBXHU0RTJEXHUzMDkyXHU1NTRGXHUzMDhGXHUzMDVBXHU4OTA3XHU2NTcwXHU3NkVFXHU2QTE5XHUzMDkyXHU2NTNCXHU2NDgzJyxcbiAgICBkZXRhaWxEZXNjOlxuICAgICAgJ1x1MzAxMFx1N0JDNFx1NTZGMlx1MzAxMVx1NUU4M1x1NTdERlx1OUI1NFx1NkNENVx1MzA4NFx1MzBENlx1MzBFQ1x1MzBCOVx1MzA2Qlx1MzA4OFx1MzA4Qlx1NjUzQlx1NjQ4M1x1N0EyRVx1NTIyNVx1MzAwMlx1NTczMFx1NEUwQVx1MzBGQlx1N0E3QVx1NEUyRFx1MzA5Mlx1NTU0Rlx1MzA4Rlx1MzA1QVx1NTQ3RFx1NEUyRFx1MzA1N1x1MzAwMVx1N0JDNFx1NTZGMlx1NjMwN1x1NUI5QVx1RkYwOFx1NTQ2OFx1NTZGMlx1MzBGQlx1NzZGNFx1N0REQVx1RkYwOVx1NTE4NVx1MzA2RVx1ODkwN1x1NjU3MFx1MzA2RVx1NjU3NVx1MzA5Mlx1NTQwQ1x1NjY0Mlx1MzA2Qlx1NjUzQlx1NjQ4M1x1MzA2N1x1MzA0RFx1MzA4Qlx1MzAwMicsXG4gIH0sXG4gIGZyb250OiB7XG4gICAga2V5OiAnZnJvbnQnLFxuICAgIGxhYmVsOiAnXHU2QjYzXHU5NzYyJyxcbiAgICBpY29uOiAnXHUyNUI4JyxcbiAgICBjYXRlZ29yeTogJ3JhbmdlJyxcbiAgICBzaG9ydERlc2M6ICdcdTU0MTFcdTMwNEJcdTMwNDRcdTU0MDhcdTMwNDZcdTZCNjNcdTk3NjJcdTMwNkVcdTY1NzUxXHU0RjUzXHUzMDkyXHU2NTNCXHU2NDgzJyxcbiAgICBkZXRhaWxEZXNjOlxuICAgICAgJ1x1MzAxMFx1NkI2M1x1OTc2Mlx1MzAxMVx1NTZERVx1OEVFMlx1NUY4Q1x1MzA2Qlx1NzcxRlx1NkI2M1x1OTc2Mlx1MzA2N1x1NUJGRVx1NUNEOVx1MzA1OVx1MzA4Qlx1NjU3NTFcdTRGNTNcdTMwOTJcdTY1M0JcdTY0ODNcdTMwNTlcdTMwOEJcdTMwMDJcdTZCNjNcdTk3NjJcdTMwNENcdTdBN0FcdTMwNDRcdTMwNjZcdTMwNDRcdTMwOEJcdTU4MzRcdTU0MDhcdTMwNkZcdTMwMDFcdTRFQTRcdTYyMjZcdTk3NjJcdTMwNkVcdTUyMjVcdTMwNkVcdTY1NzVcdTMwODRcdTY1NzVcdTMwRDNcdTMwRkNcdTMwQUZcdTMwRUJcdTMwOTJcdTY1M0JcdTY0ODNcdTMwNTlcdTMwOEJcdTMwMDInLFxuICB9LFxuICBsaW5lOiB7XG4gICAga2V5OiAnbGluZScsXG4gICAgbGFiZWw6ICdcdTc2RjRcdTdEREEnLFxuICAgIGljb246ICdcdTIxRDInLFxuICAgIGNhdGVnb3J5OiAncmFuZ2UnLFxuICAgIHNob3J0RGVzYzogJ1x1NTI0RFx1NjVCOVx1NzZGNFx1N0REQTNcdTMwREVcdTMwQjlcdTMwOTJcdTRFMDBcdTY1ODlcdTY1M0JcdTY0ODMnLFxuICAgIGRldGFpbERlc2M6XG4gICAgICAnXHUzMDEwXHU3NkY0XHU3RERBXHUzMDExXHU0RUE0XHU2MjI2XHU5NzYyXHUzMDRCXHUzMDg5XHU1MjREXHU2NUI5XHUzMDc4XHU3RDlBXHUzMDRGXHU3NkY0XHU3RERBXHU0RTBBXHUzMDZFM1x1MzBERVx1MzBCOVx1MzA5Mlx1NEUwMFx1NjU4OVx1NjUzQlx1NjQ4M1x1MzA1OVx1MzA4Qlx1MzAwMlx1ODlEMlx1MzBGQlx1N0FFRlx1MzA2RVx1NTIxN1x1MzA0Qlx1MzA4OVx1MzA2Rlx1MzA1RFx1MzA2RVx1NzZGNFx1N0REQTNcdTMwREVcdTMwQjlcdTMwOTJcdTY1M0JcdTY0ODNcdTMwNTdcdTMwMDFcdTRFMkRcdTU5MkVcdTMwRDNcdTMwRkNcdTMwQUZcdTMwRUJcdTMwNjhcdTRFMjZcdTMwNzZcdTUyMTdcdUZGMDhcdThGQkFcdTMwNkVcdTRFMkRcdTU5MkVcdTMwREVcdTMwQjlcdUZGMDlcdTMwNkJcdTkxNERcdTdGNkVcdTMwNTdcdTMwNUZcdTY2NDJcdTMwNkVcdTMwN0ZcdTMwRDNcdTMwRkNcdTMwQUZcdTMwRUJcdTMwNkJcdTMwODJcdTU0N0RcdTRFMkRcdTMwNTlcdTMwOEJcdTMwMDInLFxuICB9LFxuICBhcm91bmQ6IHtcbiAgICBrZXk6ICdhcm91bmQnLFxuICAgIGxhYmVsOiAnXHU1NDY4XHU1NkYyJyxcbiAgICBpY29uOiAnXHUyNUNFJyxcbiAgICBjYXRlZ29yeTogJ3JhbmdlJyxcbiAgICBzaG9ydERlc2M6ICdcdTY1NzVcdTRFQTRcdTYyMjZcdTk3NjJcdTMwNkUzXHUzMERFXHUzMEI5XHU1MTY4XHU0RjUzXHUzMDkyXHU1NDBDXHU2NjQyXHU2NTNCXHU2NDgzJyxcbiAgICBkZXRhaWxEZXNjOlxuICAgICAgJ1x1MzAxMFx1NTQ2OFx1NTZGMlx1MzAxMVx1NjU3NVx1MzA2RVx1NEVBNFx1NjIyNlx1OTc2MjNcdTMwREVcdTMwQjlcdTMwNkJcdTMwNDRcdTMwOEJcdTUxNjhcdTMwNjZcdTMwNkVcdTMwRTZcdTMwQ0JcdTMwQzNcdTMwQzhcdTMwOTJcdTU0MENcdTY2NDJcdTY1M0JcdTY0ODNcdTMwNTlcdTMwOEJcdTMwMDJcdTY1NzVcdTRFQTRcdTYyMjZcdTk3NjJcdTMwNkVcdTc1MUZcdTVCNThcdTMwRTZcdTMwQ0JcdTMwQzNcdTMwQzhcdTMwNEMxXHU0RjUzXHU0RUU1XHU0RTBCXHUzMDZFXHU1ODM0XHU1NDA4XHUzMDAxXHU2NTc1XHUzMEQzXHUzMEZDXHUzMEFGXHUzMEVCXHUzMDgyXHU1REZCXHUzMDREXHU4RkJDXHUzMDgwXHUzMDAyJyxcbiAgfSxcbiAgZ3JvdW5kOiB7XG4gICAga2V5OiAnZ3JvdW5kJyxcbiAgICBsYWJlbDogJ1x1NTczMFx1NEUwQScsXG4gICAgaWNvbjogJ1x1MjVCMicsXG4gICAgY2F0ZWdvcnk6ICdhdHRyaWJ1dGUnLFxuICAgIHNob3J0RGVzYzogJ1x1NTdGQVx1NjcyQ1x1NUM1RVx1NjAyN1x1MzAwMlx1OUFEOFx1ODAxMFx1NEU0NVx1MzBFNlx1MzBDQlx1MzBDM1x1MzBDOFx1MzA0Q1x1NTkxQVx1MzA0NCcsXG4gICAgZGV0YWlsRGVzYzpcbiAgICAgICdcdTMwMTBcdTU3MzBcdTRFMEFcdTMwMTFcdTU5MjdcdTU3MzBcdTMwNkJcdTdBQ0JcdTMwNjRcdTMwRTZcdTMwQ0JcdTMwQzNcdTMwQzhcdTVDNUVcdTYwMjdcdTMwMDJcdTUxNjhcdTMwNjZcdTMwNkVcdTY1M0JcdTY0ODNcdTdBMkVcdTUyMjVcdTMwNkVcdTVCRkVcdThDNjFcdTMwNjhcdTMwNkFcdTMwOEJcdTMwNENcdTMwMDFIUFx1MzA4NFx1OTFDRFx1ODhDNVx1MzA2Qlx1NTEyQVx1MzA4Q1x1MzA1Rlx1MzBFNlx1MzBDQlx1MzBDM1x1MzBDOFx1MzA0Q1x1NTkxQVx1MzA0NFx1MzAwMicsXG4gIH0sXG4gIGFpcjoge1xuICAgIGtleTogJ2FpcicsXG4gICAgbGFiZWw6ICdcdTdBN0FcdTRFMkQnLFxuICAgIGljb246ICdcdTI3MjcnLFxuICAgIGNhdGVnb3J5OiAnYXR0cmlidXRlJyxcbiAgICBzaG9ydERlc2M6ICdcdTU3MzBcdTRFMEFcdThGRDFcdTYzQTVcdTMwOTJcdTVCOENcdTUxNjhcdTU2REVcdTkwN0ZcdTMwNTlcdTMwOEJcdTMwNENcdTVCRkVcdTdBN0FcdTMwNkJcdTVGMzFcdTMwNDQnLFxuICAgIGRldGFpbERlc2M6XG4gICAgICAnXHUzMDEwXHU3QTdBXHU0RTJEXHUzMDExXHU3QTdBXHUzMDkyXHU5OERCXHUzMDc2XHUzMEU2XHUzMENCXHUzMEMzXHUzMEM4XHU1QzVFXHU2MDI3XHUzMDAyXHU2NTc1XHUzMDZFXHUzMDBDXHU1NzMwXHU0RTBBXHUzMEZCXHU4RkQxXHU2M0E1XHUzMDBEXHU2NTNCXHU2NDgzXHUzMDkyXHU1QjhDXHU1MTY4XHUzMDZCXHU1NkRFXHU5MDdGXHUzMDY3XHUzMDREXHUzMDhCXHUzMDAyXHUzMDVGXHUzMDYwXHUzMDU3XHUzMDBDXHU1QzA0XHU2NDgzXHVGRjA4XHU1QkZFXHU3QTdBKzJcdUZGMDlcdTMwMERcdTMwODRcdTVCRkVcdTdBN0FcdTcyNzlcdTUyQjlcdTMwRTZcdTMwQ0JcdTMwQzNcdTMwQzhcdTMwNEJcdTMwODlcdTU5MjdcdTMwQzBcdTMwRTFcdTMwRkNcdTMwQjhcdTMwOTJcdTUzRDdcdTMwNTFcdTMwODRcdTMwNTlcdTMwNDRcdTMwMDInLFxuICB9LFxufTtcblxuZXhwb3J0IGNvbnN0IEtFWVdPUkRfVElQX0xJU1Q6IEtleXdvcmRUaXBEZWZbXSA9IFtcbiAgS0VZV09SRF9USVBTLmZpcnN0X3N0cmlrZSxcbiAgS0VZV09SRF9USVBTLmhlYXZ5X2FybW9yLFxuICBLRVlXT1JEX1RJUFMucGllcmNlLFxuICBLRVlXT1JEX1RJUFMuYWRqYWNlbnRfYnVmZixcbiAgS0VZV09SRF9USVBTLm9uX2tpbGwsXG4gIEtFWVdPUkRfVElQUy5hbnRpX2FpcixcbiAgS0VZV09SRF9USVBTLmFudGlfZ3JvdW5kLFxuICBLRVlXT1JEX1RJUFMubWVsZWUsXG4gIEtFWVdPUkRfVElQUy5yYW5nZWQsXG4gIEtFWVdPUkRfVElQUy5hb2UsXG4gIEtFWVdPUkRfVElQUy5mcm9udCxcbiAgS0VZV09SRF9USVBTLmxpbmUsXG4gIEtFWVdPUkRfVElQUy5hcm91bmQsXG4gIEtFWVdPUkRfVElQUy5ncm91bmQsXG4gIEtFWVdPUkRfVElQUy5haXIsXG5dO1xuXG5leHBvcnQgZnVuY3Rpb24gZ2V0VGlwRGVmKGtleTogc3RyaW5nKTogS2V5d29yZFRpcERlZiB8IHVuZGVmaW5lZCB7XG4gIHJldHVybiBLRVlXT1JEX1RJUFNba2V5XTtcbn1cbiIsICJpbXBvcnQgeyBBdHRhY2tUeXBlLCBCb2FyZFNpZGUgfSBmcm9tICcuL3R5cGVzJztcblxuaW50ZXJmYWNlIFBhcnRpY2xlIHtcbiAgeDogbnVtYmVyO1xuICB5OiBudW1iZXI7XG4gIHZ4OiBudW1iZXI7XG4gIHZ5OiBudW1iZXI7XG4gIHNpemU6IG51bWJlcjtcbiAgY29sb3I6IHN0cmluZztcbiAgYWxwaGE6IG51bWJlcjtcbiAgbGlmZTogbnVtYmVyO1xuICBtYXhMaWZlOiBudW1iZXI7XG59XG5cbmludGVyZmFjZSBQcm9qZWN0aWxlIHtcbiAgeDA6IG51bWJlcjtcbiAgeTA6IG51bWJlcjtcbiAgeDE6IG51bWJlcjtcbiAgeTE6IG51bWJlcjtcbiAgcHJvZ3Jlc3M6IG51bWJlcjtcbiAgZHVyYXRpb246IG51bWJlcjtcbiAgY29sb3I6IHN0cmluZztcbiAgZ2xvdzogc3RyaW5nO1xuICBraW5kOiBBdHRhY2tUeXBlO1xuICBvbkltcGFjdD86ICgpID0+IHZvaWQ7XG4gIGltcGFjdGVkPzogYm9vbGVhbjtcbn1cblxuaW50ZXJmYWNlIFNob2Nrd2F2ZSB7XG4gIHg6IG51bWJlcjtcbiAgeTogbnVtYmVyO1xuICByYWRpdXM6IG51bWJlcjtcbiAgbWF4UmFkaXVzOiBudW1iZXI7XG4gIGNvbG9yOiBzdHJpbmc7XG4gIGFscGhhOiBudW1iZXI7XG4gIGxpbmVXaWR0aDogbnVtYmVyO1xufVxuXG5pbnRlcmZhY2UgU2xhc2hBcmMge1xuICB4OiBudW1iZXI7XG4gIHk6IG51bWJlcjtcbiAgYW5nbGU6IG51bWJlcjtcbiAgcHJvZ3Jlc3M6IG51bWJlcjtcbiAgZHVyYXRpb246IG51bWJlcjtcbiAgY29sb3I6IHN0cmluZztcbn1cblxuaW50ZXJmYWNlIEZsb2F0aW5nVGV4dCB7XG4gIHg6IG51bWJlcjtcbiAgeTogbnVtYmVyO1xuICB2eTogbnVtYmVyO1xuICB0ZXh0OiBzdHJpbmc7XG4gIHN1YnRleHQ/OiBzdHJpbmc7XG4gIGNvbG9yOiBzdHJpbmc7XG4gIGxpZmU6IG51bWJlcjtcbiAgbWF4TGlmZTogbnVtYmVyO1xuICBzY2FsZTogbnVtYmVyO1xufVxuXG5pbnRlcmZhY2UgQW1iaWVudE1vdGUge1xuICB4OiBudW1iZXI7XG4gIHk6IG51bWJlcjtcbiAgdng6IG51bWJlcjtcbiAgdnk6IG51bWJlcjtcbiAgc2l6ZTogbnVtYmVyO1xuICBwaGFzZTogbnVtYmVyO1xuICBjb2xvcjogc3RyaW5nO1xufVxuXG5pbnRlcmZhY2UgQm9hcmRDaXJjbGUge1xuICB4OiBudW1iZXI7XG4gIHk6IG51bWJlcjtcbiAgcmFkaXVzOiBudW1iZXI7XG4gIHRpbnQ6IHN0cmluZztcbn1cblxuZXhwb3J0IGNsYXNzIFZmeENhbnZhcyB7XG4gIHByaXZhdGUgY2FudmFzOiBIVE1MQ2FudmFzRWxlbWVudDtcbiAgcHJpdmF0ZSBjdHg6IENhbnZhc1JlbmRlcmluZ0NvbnRleHQyRDtcbiAgcHJpdmF0ZSB3aWR0aCA9IDEyODA7XG4gIHByaXZhdGUgaGVpZ2h0ID0gNzIwO1xuICBwcml2YXRlIGRwciA9IDE7XG4gIHByaXZhdGUgdGltZSA9IDA7XG4gIHByaXZhdGUgc2hha2VUaW1lID0gMDtcbiAgcHJpdmF0ZSBzaGFrZUludGVuc2l0eSA9IDA7XG5cbiAgcHJpdmF0ZSBwYXJ0aWNsZXM6IFBhcnRpY2xlW10gPSBbXTtcbiAgcHJpdmF0ZSBwcm9qZWN0aWxlczogUHJvamVjdGlsZVtdID0gW107XG4gIHByaXZhdGUgc2hvY2t3YXZlczogU2hvY2t3YXZlW10gPSBbXTtcbiAgcHJpdmF0ZSBzbGFzaGVzOiBTbGFzaEFyY1tdID0gW107XG4gIHByaXZhdGUgdGV4dHM6IEZsb2F0aW5nVGV4dFtdID0gW107XG4gIHByaXZhdGUgbW90ZXM6IEFtYmllbnRNb3RlW10gPSBbXTtcblxuICBwcml2YXRlIGJvYXJkQ2lyY2xlczogQm9hcmRDaXJjbGVbXSA9IFtdO1xuXG4gIGNvbnN0cnVjdG9yKGNhbnZhczogSFRNTENhbnZhc0VsZW1lbnQpIHtcbiAgICB0aGlzLmNhbnZhcyA9IGNhbnZhcztcbiAgICBjb25zdCBjdHggPSBjYW52YXMuZ2V0Q29udGV4dCgnMmQnKTtcbiAgICBpZiAoIWN0eCkge1xuICAgICAgdGhyb3cgbmV3IEVycm9yKCdDb3VsZCBub3QgaW5pdGlhbGl6ZSAyRCBjb250ZXh0IGZvciBWRlggY2FudmFzJyk7XG4gICAgfVxuICAgIHRoaXMuY3R4ID0gY3R4O1xuICAgIHRoaXMucmVzaXplKCk7XG4gICAgdGhpcy5pbml0QW1iaWVudE1vdGVzKCk7XG4gIH1cblxuICBwcml2YXRlIGluaXRBbWJpZW50TW90ZXMoKTogdm9pZCB7XG4gICAgdGhpcy5tb3RlcyA9IFtdO1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgMzQ7IGkrKykge1xuICAgICAgdGhpcy5tb3Rlcy5wdXNoKHtcbiAgICAgICAgeDogTWF0aC5yYW5kb20oKSAqIHRoaXMud2lkdGgsXG4gICAgICAgIHk6IE1hdGgucmFuZG9tKCkgKiB0aGlzLmhlaWdodCxcbiAgICAgICAgdng6IChNYXRoLnJhbmRvbSgpIC0gMC41KSAqIDE0LFxuICAgICAgICB2eTogLTggLSBNYXRoLnJhbmRvbSgpICogMTYsXG4gICAgICAgIHNpemU6IDEuNSArIE1hdGgucmFuZG9tKCkgKiAyLjIsXG4gICAgICAgIHBoYXNlOiBNYXRoLnJhbmRvbSgpICogTWF0aC5QSSAqIDIsXG4gICAgICAgIGNvbG9yOiBpICUgMyA9PT0gMCA/ICcjNWNlMWZmJyA6IGkgJSAzID09PSAxID8gJyNmNmM5NmMnIDogJyNmZjZiODEnLFxuICAgICAgfSk7XG4gICAgfVxuICB9XG5cbiAgcHVibGljIHJlc2l6ZSgpOiB2b2lkIHtcbiAgICB0aGlzLmRwciA9IE1hdGgubWluKHdpbmRvdy5kZXZpY2VQaXhlbFJhdGlvIHx8IDEsIDIpO1xuICAgIHRoaXMud2lkdGggPSB3aW5kb3cuaW5uZXJXaWR0aDtcbiAgICB0aGlzLmhlaWdodCA9IHdpbmRvdy5pbm5lckhlaWdodDtcbiAgICB0aGlzLmNhbnZhcy53aWR0aCA9IE1hdGguZmxvb3IodGhpcy53aWR0aCAqIHRoaXMuZHByKTtcbiAgICB0aGlzLmNhbnZhcy5oZWlnaHQgPSBNYXRoLmZsb29yKHRoaXMuaGVpZ2h0ICogdGhpcy5kcHIpO1xuICAgIHRoaXMuY2FudmFzLnN0eWxlLndpZHRoID0gYCR7dGhpcy53aWR0aH1weGA7XG4gICAgdGhpcy5jYW52YXMuc3R5bGUuaGVpZ2h0ID0gYCR7dGhpcy5oZWlnaHR9cHhgO1xuICAgIHRoaXMuY3R4LnNldFRyYW5zZm9ybSh0aGlzLmRwciwgMCwgMCwgdGhpcy5kcHIsIDAsIDApO1xuICB9XG5cbiAgcHVibGljIHNldEJvYXJkQ2VudGVycyhjaXJjbGVzOiBCb2FyZENpcmNsZVtdKTogdm9pZCB7XG4gICAgdGhpcy5ib2FyZENpcmNsZXMgPSBjaXJjbGVzO1xuICB9XG5cbiAgcHVibGljIHRyaWdnZXJTaGFrZShpbnRlbnNpdHkgPSA1LCBkdXJhdGlvbiA9IDAuMik6IHZvaWQge1xuICAgIHRoaXMuc2hha2VJbnRlbnNpdHkgPSBNYXRoLm1heCh0aGlzLnNoYWtlSW50ZW5zaXR5LCBpbnRlbnNpdHkpO1xuICAgIHRoaXMuc2hha2VUaW1lID0gTWF0aC5tYXgodGhpcy5zaGFrZVRpbWUsIGR1cmF0aW9uKTtcbiAgfVxuXG4gIHB1YmxpYyBzcGF3bkRlcGxveUVmZmVjdCh4OiBudW1iZXIsIHk6IG51bWJlciwgc2lkZTogQm9hcmRTaWRlKTogdm9pZCB7XG4gICAgY29uc3QgY29sb3IgPSBzaWRlID09PSAncGxheWVyJyA/ICcjNGRlMmZmJyA6ICcjZmY1ODY4JztcbiAgICB0aGlzLnNob2Nrd2F2ZXMucHVzaCh7XG4gICAgICB4LFxuICAgICAgeSxcbiAgICAgIHJhZGl1czogOCxcbiAgICAgIG1heFJhZGl1czogNjIsXG4gICAgICBjb2xvcixcbiAgICAgIGFscGhhOiAwLjksXG4gICAgICBsaW5lV2lkdGg6IDMsXG4gICAgfSk7XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCAxNjsgaSsrKSB7XG4gICAgICBjb25zdCBhID0gKE1hdGguUEkgKiAyICogaSkgLyAxNiArIE1hdGgucmFuZG9tKCkgKiAwLjI7XG4gICAgICBjb25zdCBzcGQgPSA0MCArIE1hdGgucmFuZG9tKCkgKiA4NTtcbiAgICAgIHRoaXMucGFydGljbGVzLnB1c2goe1xuICAgICAgICB4LFxuICAgICAgICB5LFxuICAgICAgICB2eDogTWF0aC5jb3MoYSkgKiBzcGQsXG4gICAgICAgIHZ5OiBNYXRoLnNpbihhKSAqIHNwZCxcbiAgICAgICAgc2l6ZTogMiArIE1hdGgucmFuZG9tKCkgKiAyLjgsXG4gICAgICAgIGNvbG9yLFxuICAgICAgICBhbHBoYTogMSxcbiAgICAgICAgbGlmZTogMCxcbiAgICAgICAgbWF4TGlmZTogMC4zOCArIE1hdGgucmFuZG9tKCkgKiAwLjIyLFxuICAgICAgfSk7XG4gICAgfVxuICB9XG5cbiAgcHVibGljIHNwYXduRmFjaW5nQ2xhc2goeDogbnVtYmVyLCB5OiBudW1iZXIsIHNwYW4gPSAyMjAsIHZlcnRpY2FsTGF5b3V0ID0gZmFsc2UpOiB2b2lkIHtcbiAgICB0aGlzLnNob2Nrd2F2ZXMucHVzaCh7XG4gICAgICB4LFxuICAgICAgeSxcbiAgICAgIHJhZGl1czogMTAsXG4gICAgICBtYXhSYWRpdXM6IDkyLFxuICAgICAgY29sb3I6ICcjZmZkMTY2JyxcbiAgICAgIGFscGhhOiAwLjk1LFxuICAgICAgbGluZVdpZHRoOiA0LFxuICAgIH0pO1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgMjQ7IGkrKykge1xuICAgICAgY29uc3QgcHggPSB2ZXJ0aWNhbExheW91dCA/IHggKyAoTWF0aC5yYW5kb20oKSAtIDAuNSkgKiBzcGFuIDogeCArIChNYXRoLnJhbmRvbSgpIC0gMC41KSAqIDEwO1xuICAgICAgY29uc3QgcHkgPSB2ZXJ0aWNhbExheW91dCA/IHkgKyAoTWF0aC5yYW5kb20oKSAtIDAuNSkgKiAxMCA6IHkgKyAoTWF0aC5yYW5kb20oKSAtIDAuNSkgKiBzcGFuO1xuICAgICAgY29uc3QgdnggPSB2ZXJ0aWNhbExheW91dCA/IChNYXRoLnJhbmRvbSgpIC0gMC41KSAqIDkwIDogKE1hdGgucmFuZG9tKCkgLSAwLjUpICogMjEwO1xuICAgICAgY29uc3QgdnkgPSB2ZXJ0aWNhbExheW91dCA/IChNYXRoLnJhbmRvbSgpIC0gMC41KSAqIDIxMCA6IChNYXRoLnJhbmRvbSgpIC0gMC41KSAqIDkwO1xuICAgICAgdGhpcy5wYXJ0aWNsZXMucHVzaCh7XG4gICAgICAgIHg6IHB4LFxuICAgICAgICB5OiBweSxcbiAgICAgICAgdngsXG4gICAgICAgIHZ5LFxuICAgICAgICBzaXplOiAyLjIgKyBNYXRoLnJhbmRvbSgpICogMy4yLFxuICAgICAgICBjb2xvcjogaSAlIDIgPT09IDAgPyAnI2ZmZTY5OScgOiAnIzZjZThmZicsXG4gICAgICAgIGFscGhhOiAxLFxuICAgICAgICBsaWZlOiAwLFxuICAgICAgICBtYXhMaWZlOiAwLjQyICsgTWF0aC5yYW5kb20oKSAqIDAuMjUsXG4gICAgICB9KTtcbiAgICB9XG4gICAgdGhpcy50cmlnZ2VyU2hha2UoNCwgMC4xNik7XG4gIH1cblxuICBwdWJsaWMgc3Bhd25BdHRhY2tFZmZlY3QoXG4gICAgeDA6IG51bWJlcixcbiAgICB5MDogbnVtYmVyLFxuICAgIHgxOiBudW1iZXIsXG4gICAgeTE6IG51bWJlcixcbiAgICBraW5kOiBBdHRhY2tUeXBlLFxuICAgIHNpZGU6IEJvYXJkU2lkZSxcbiAgICBpc1ZlaGljbGUgPSBmYWxzZSxcbiAgICBvbkltcGFjdD86ICgpID0+IHZvaWRcbiAgKTogdm9pZCB7XG4gICAgY29uc3QgY29sb3IgPSBpc1ZlaGljbGVcbiAgICAgID8gc2lkZSA9PT0gJ3BsYXllcidcbiAgICAgICAgPyAnIzdjZWVmZidcbiAgICAgICAgOiAnI2ZmOGE1YidcbiAgICAgIDogc2lkZSA9PT0gJ3BsYXllcidcbiAgICAgID8ga2luZCA9PT0gJ2FvZSdcbiAgICAgICAgPyAnI2M3N2RmZidcbiAgICAgICAgOiAnIzVjZThmZidcbiAgICAgIDoga2luZCA9PT0gJ2FvZSdcbiAgICAgID8gJyNmZjllNDQnXG4gICAgICA6ICcjZmY1NDY4JztcbiAgICBjb25zdCBnbG93ID0gc2lkZSA9PT0gJ3BsYXllcicgPyAnIzFlOTBmZicgOiAnI2M5MTg0YSc7XG5cbiAgICBpZiAoa2luZCA9PT0gJ21lbGVlJykge1xuICAgICAgdGhpcy5wcm9qZWN0aWxlcy5wdXNoKHtcbiAgICAgICAgeDAsXG4gICAgICAgIHkwLFxuICAgICAgICB4MSxcbiAgICAgICAgeTEsXG4gICAgICAgIHByb2dyZXNzOiAwLFxuICAgICAgICBkdXJhdGlvbjogMC4yLFxuICAgICAgICBjb2xvcixcbiAgICAgICAgZ2xvdyxcbiAgICAgICAga2luZCxcbiAgICAgICAgb25JbXBhY3Q6ICgpID0+IHtcbiAgICAgICAgICBjb25zdCBiYXNlQW5nbGUgPSBNYXRoLmF0YW4yKHkxIC0geTAsIHgxIC0geDApO1xuICAgICAgICAgIHRoaXMuc2xhc2hlcy5wdXNoKHtcbiAgICAgICAgICAgIHg6IHgxLFxuICAgICAgICAgICAgeTogeTEsXG4gICAgICAgICAgICBhbmdsZTogYmFzZUFuZ2xlLFxuICAgICAgICAgICAgcHJvZ3Jlc3M6IDAsXG4gICAgICAgICAgICBkdXJhdGlvbjogMC4yNixcbiAgICAgICAgICAgIGNvbG9yLFxuICAgICAgICAgIH0pO1xuICAgICAgICAgIHRoaXMuc2xhc2hlcy5wdXNoKHtcbiAgICAgICAgICAgIHg6IHgxLFxuICAgICAgICAgICAgeTogeTEsXG4gICAgICAgICAgICBhbmdsZTogYmFzZUFuZ2xlICsgTWF0aC5QSSAqIDAuNTUsXG4gICAgICAgICAgICBwcm9ncmVzczogMCxcbiAgICAgICAgICAgIGR1cmF0aW9uOiAwLjIyLFxuICAgICAgICAgICAgY29sb3I6ICcjZmZlODllJyxcbiAgICAgICAgICB9KTtcbiAgICAgICAgICB0aGlzLnNob2Nrd2F2ZXMucHVzaCh7XG4gICAgICAgICAgICB4OiB4MSxcbiAgICAgICAgICAgIHk6IHkxLFxuICAgICAgICAgICAgcmFkaXVzOiA2LFxuICAgICAgICAgICAgbWF4UmFkaXVzOiA0OCxcbiAgICAgICAgICAgIGNvbG9yLFxuICAgICAgICAgICAgYWxwaGE6IDAuODUsXG4gICAgICAgICAgICBsaW5lV2lkdGg6IDIuOCxcbiAgICAgICAgICB9KTtcbiAgICAgICAgICB0aGlzLnNwYXduSGl0QnVyc3QoeDEsIHkxLCBjb2xvciwgMTgpO1xuICAgICAgICAgIHRoaXMudHJpZ2dlclNoYWtlKDUuNSwgMC4xOCk7XG4gICAgICAgICAgb25JbXBhY3Q/LigpO1xuICAgICAgICB9LFxuICAgICAgfSk7XG4gICAgfSBlbHNlIGlmIChraW5kID09PSAncmFuZ2VkJykge1xuICAgICAgdGhpcy5wcm9qZWN0aWxlcy5wdXNoKHtcbiAgICAgICAgeDAsXG4gICAgICAgIHkwLFxuICAgICAgICB4MSxcbiAgICAgICAgeTEsXG4gICAgICAgIHByb2dyZXNzOiAwLFxuICAgICAgICBkdXJhdGlvbjogMC4yNixcbiAgICAgICAgY29sb3IsXG4gICAgICAgIGdsb3csXG4gICAgICAgIGtpbmQsXG4gICAgICAgIG9uSW1wYWN0OiAoKSA9PiB7XG4gICAgICAgICAgdGhpcy5zaG9ja3dhdmVzLnB1c2goe1xuICAgICAgICAgICAgeDogeDEsXG4gICAgICAgICAgICB5OiB5MSxcbiAgICAgICAgICAgIHJhZGl1czogNixcbiAgICAgICAgICAgIG1heFJhZGl1czogNDQsXG4gICAgICAgICAgICBjb2xvcixcbiAgICAgICAgICAgIGFscGhhOiAwLjg1LFxuICAgICAgICAgICAgbGluZVdpZHRoOiAyLjUsXG4gICAgICAgICAgfSk7XG4gICAgICAgICAgdGhpcy5zcGF3bkhpdEJ1cnN0KHgxLCB5MSwgY29sb3IsIDEyKTtcbiAgICAgICAgICB0aGlzLnRyaWdnZXJTaGFrZSgzLjUsIDAuMTQpO1xuICAgICAgICAgIG9uSW1wYWN0Py4oKTtcbiAgICAgICAgfSxcbiAgICAgIH0pO1xuICAgIH0gZWxzZSB7XG4gICAgICB0aGlzLnNob2Nrd2F2ZXMucHVzaCh7XG4gICAgICAgIHg6IHgwLFxuICAgICAgICB5OiB5MCxcbiAgICAgICAgcmFkaXVzOiAxMixcbiAgICAgICAgbWF4UmFkaXVzOiA3OCxcbiAgICAgICAgY29sb3IsXG4gICAgICAgIGFscGhhOiAwLjg1LFxuICAgICAgICBsaW5lV2lkdGg6IDMuNSxcbiAgICAgIH0pO1xuICAgICAgdGhpcy5wcm9qZWN0aWxlcy5wdXNoKHtcbiAgICAgICAgeDAsXG4gICAgICAgIHkwLFxuICAgICAgICB4MSxcbiAgICAgICAgeTEsXG4gICAgICAgIHByb2dyZXNzOiAwLFxuICAgICAgICBkdXJhdGlvbjogMC4yOCxcbiAgICAgICAgY29sb3IsXG4gICAgICAgIGdsb3csXG4gICAgICAgIGtpbmQsXG4gICAgICAgIG9uSW1wYWN0OiAoKSA9PiB7XG4gICAgICAgICAgdGhpcy5zaG9ja3dhdmVzLnB1c2goe1xuICAgICAgICAgICAgeDogeDEsXG4gICAgICAgICAgICB5OiB5MSxcbiAgICAgICAgICAgIHJhZGl1czogOCxcbiAgICAgICAgICAgIG1heFJhZGl1czogNjAsXG4gICAgICAgICAgICBjb2xvcixcbiAgICAgICAgICAgIGFscGhhOiAwLjk1LFxuICAgICAgICAgICAgbGluZVdpZHRoOiAzLjIsXG4gICAgICAgICAgfSk7XG4gICAgICAgICAgdGhpcy5zcGF3bkhpdEJ1cnN0KHgxLCB5MSwgY29sb3IsIDE4KTtcbiAgICAgICAgICB0aGlzLnRyaWdnZXJTaGFrZSg1LjUsIDAuMTgpO1xuICAgICAgICAgIG9uSW1wYWN0Py4oKTtcbiAgICAgICAgfSxcbiAgICAgIH0pO1xuICAgIH1cbiAgfVxuXG4gIHB1YmxpYyBzcGF3bkhpdEJ1cnN0KHg6IG51bWJlciwgeTogbnVtYmVyLCBjb2xvcjogc3RyaW5nLCBjb3VudCA9IDE0KTogdm9pZCB7XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBjb3VudDsgaSsrKSB7XG4gICAgICBjb25zdCBhID0gTWF0aC5yYW5kb20oKSAqIE1hdGguUEkgKiAyO1xuICAgICAgY29uc3Qgc3BkID0gNDAgKyBNYXRoLnJhbmRvbSgpICogMTMwO1xuICAgICAgdGhpcy5wYXJ0aWNsZXMucHVzaCh7XG4gICAgICAgIHgsXG4gICAgICAgIHksXG4gICAgICAgIHZ4OiBNYXRoLmNvcyhhKSAqIHNwZCxcbiAgICAgICAgdnk6IE1hdGguc2luKGEpICogc3BkLFxuICAgICAgICBzaXplOiAyICsgTWF0aC5yYW5kb20oKSAqIDMuMixcbiAgICAgICAgY29sb3IsXG4gICAgICAgIGFscGhhOiAxLFxuICAgICAgICBsaWZlOiAwLFxuICAgICAgICBtYXhMaWZlOiAwLjMgKyBNYXRoLnJhbmRvbSgpICogMC4yNCxcbiAgICAgIH0pO1xuICAgIH1cbiAgfVxuXG4gIHB1YmxpYyBzcGF3bkRhbWFnZVRleHQoeDogbnVtYmVyLCB5OiBudW1iZXIsIHRleHQ6IHN0cmluZywgY29sb3IgPSAnI2ZmZGQ2NicsIHN1YnRleHQ/OiBzdHJpbmcpOiB2b2lkIHtcbiAgICB0aGlzLnRleHRzLnB1c2goe1xuICAgICAgeDogeCArIChNYXRoLnJhbmRvbSgpIC0gMC41KSAqIDE2LFxuICAgICAgeTogeSAtIDEwLFxuICAgICAgdnk6IC00NCxcbiAgICAgIHRleHQsXG4gICAgICBzdWJ0ZXh0LFxuICAgICAgY29sb3IsXG4gICAgICBsaWZlOiAwLFxuICAgICAgbWF4TGlmZTogMS4wNSxcbiAgICAgIHNjYWxlOiAxLjEyLFxuICAgIH0pO1xuICB9XG5cbiAgcHVibGljIHVwZGF0ZShkdDogbnVtYmVyKTogdm9pZCB7XG4gICAgY29uc3Qgc2FmZUR0ID0gTWF0aC5taW4oZHQsIDAuMDUpO1xuICAgIHRoaXMudGltZSArPSBzYWZlRHQ7XG5cbiAgICBpZiAodGhpcy5zaGFrZVRpbWUgPiAwKSB7XG4gICAgICB0aGlzLnNoYWtlVGltZSA9IE1hdGgubWF4KDAsIHRoaXMuc2hha2VUaW1lIC0gc2FmZUR0KTtcbiAgICAgIGlmICh0aGlzLnNoYWtlVGltZSA9PT0gMCkgdGhpcy5zaGFrZUludGVuc2l0eSA9IDA7XG4gICAgfVxuXG4gICAgZm9yIChjb25zdCBtIG9mIHRoaXMubW90ZXMpIHtcbiAgICAgIG0ueCArPSBtLnZ4ICogc2FmZUR0ICsgTWF0aC5zaW4odGhpcy50aW1lICogMS40ICsgbS5waGFzZSkgKiA2ICogc2FmZUR0O1xuICAgICAgbS55ICs9IG0udnkgKiBzYWZlRHQ7XG4gICAgICBpZiAobS55IDwgLTEwKSB7XG4gICAgICAgIG0ueSA9IHRoaXMuaGVpZ2h0ICsgMTA7XG4gICAgICAgIG0ueCA9IE1hdGgucmFuZG9tKCkgKiB0aGlzLndpZHRoO1xuICAgICAgfVxuICAgICAgaWYgKG0ueCA8IC0xMCkgbS54ID0gdGhpcy53aWR0aCArIDEwO1xuICAgICAgaWYgKG0ueCA+IHRoaXMud2lkdGggKyAxMCkgbS54ID0gLTEwO1xuICAgIH1cblxuICAgIGZvciAobGV0IGkgPSB0aGlzLnByb2plY3RpbGVzLmxlbmd0aCAtIDE7IGkgPj0gMDsgaS0tKSB7XG4gICAgICBjb25zdCBwID0gdGhpcy5wcm9qZWN0aWxlc1tpXTtcbiAgICAgIHAucHJvZ3Jlc3MgKz0gc2FmZUR0IC8gcC5kdXJhdGlvbjtcbiAgICAgIGlmIChwLnByb2dyZXNzID49IDEpIHtcbiAgICAgICAgaWYgKCFwLmltcGFjdGVkKSB7XG4gICAgICAgICAgcC5pbXBhY3RlZCA9IHRydWU7XG4gICAgICAgICAgcC5vbkltcGFjdD8uKCk7XG4gICAgICAgIH1cbiAgICAgICAgdGhpcy5wcm9qZWN0aWxlcy5zcGxpY2UoaSwgMSk7XG4gICAgICB9XG4gICAgfVxuXG4gICAgZm9yIChsZXQgaSA9IHRoaXMuc2hvY2t3YXZlcy5sZW5ndGggLSAxOyBpID49IDA7IGktLSkge1xuICAgICAgY29uc3QgcyA9IHRoaXMuc2hvY2t3YXZlc1tpXTtcbiAgICAgIHMucmFkaXVzICs9IChzLm1heFJhZGl1cyAtIHMucmFkaXVzKSAqIE1hdGgubWluKDEsIHNhZmVEdCAqIDExKSArIDQwICogc2FmZUR0O1xuICAgICAgcy5hbHBoYSAtPSBzYWZlRHQgKiAyLjI7XG4gICAgICBpZiAocy5hbHBoYSA8PSAwIHx8IHMucmFkaXVzID49IHMubWF4UmFkaXVzKSB7XG4gICAgICAgIHRoaXMuc2hvY2t3YXZlcy5zcGxpY2UoaSwgMSk7XG4gICAgICB9XG4gICAgfVxuXG4gICAgZm9yIChsZXQgaSA9IHRoaXMuc2xhc2hlcy5sZW5ndGggLSAxOyBpID49IDA7IGktLSkge1xuICAgICAgY29uc3Qgc2wgPSB0aGlzLnNsYXNoZXNbaV07XG4gICAgICBzbC5wcm9ncmVzcyArPSBzYWZlRHQgLyBzbC5kdXJhdGlvbjtcbiAgICAgIGlmIChzbC5wcm9ncmVzcyA+PSAxKSB7XG4gICAgICAgIHRoaXMuc2xhc2hlcy5zcGxpY2UoaSwgMSk7XG4gICAgICB9XG4gICAgfVxuXG4gICAgZm9yIChsZXQgaSA9IHRoaXMucGFydGljbGVzLmxlbmd0aCAtIDE7IGkgPj0gMDsgaS0tKSB7XG4gICAgICBjb25zdCBwdCA9IHRoaXMucGFydGljbGVzW2ldO1xuICAgICAgcHQubGlmZSArPSBzYWZlRHQ7XG4gICAgICBwdC54ICs9IHB0LnZ4ICogc2FmZUR0O1xuICAgICAgcHQueSArPSBwdC52eSAqIHNhZmVEdDtcbiAgICAgIHB0LnZ4ICo9IDAuOTQ7XG4gICAgICBwdC52eSAqPSAwLjk0O1xuICAgICAgcHQuYWxwaGEgPSBNYXRoLm1heCgwLCAxIC0gcHQubGlmZSAvIHB0Lm1heExpZmUpO1xuICAgICAgaWYgKHB0LmxpZmUgPj0gcHQubWF4TGlmZSkge1xuICAgICAgICB0aGlzLnBhcnRpY2xlcy5zcGxpY2UoaSwgMSk7XG4gICAgICB9XG4gICAgfVxuXG4gICAgZm9yIChsZXQgaSA9IHRoaXMudGV4dHMubGVuZ3RoIC0gMTsgaSA+PSAwOyBpLS0pIHtcbiAgICAgIGNvbnN0IHQgPSB0aGlzLnRleHRzW2ldO1xuICAgICAgdC5saWZlICs9IHNhZmVEdDtcbiAgICAgIHQueSArPSB0LnZ5ICogc2FmZUR0O1xuICAgICAgdC52eSAqPSAwLjk0O1xuICAgICAgaWYgKHQubGlmZSA+PSB0Lm1heExpZmUpIHtcbiAgICAgICAgdGhpcy50ZXh0cy5zcGxpY2UoaSwgMSk7XG4gICAgICB9XG4gICAgfVxuICB9XG5cbiAgcHVibGljIHJlbmRlcigpOiB2b2lkIHtcbiAgICBjb25zdCBjdHggPSB0aGlzLmN0eDtcbiAgICBjdHguY2xlYXJSZWN0KDAsIDAsIHRoaXMud2lkdGgsIHRoaXMuaGVpZ2h0KTtcblxuICAgIGN0eC5zYXZlKCk7XG4gICAgaWYgKHRoaXMuc2hha2VUaW1lID4gMCAmJiB0aGlzLnNoYWtlSW50ZW5zaXR5ID4gMCkge1xuICAgICAgY29uc3QgZHggPSAoTWF0aC5yYW5kb20oKSAtIDAuNSkgKiB0aGlzLnNoYWtlSW50ZW5zaXR5ICogMjtcbiAgICAgIGNvbnN0IGR5ID0gKE1hdGgucmFuZG9tKCkgLSAwLjUpICogdGhpcy5zaGFrZUludGVuc2l0eSAqIDI7XG4gICAgICBjdHgudHJhbnNsYXRlKGR4LCBkeSk7XG4gICAgfVxuXG4gICAgZm9yIChjb25zdCBjaXJjbGUgb2YgdGhpcy5ib2FyZENpcmNsZXMpIHtcbiAgICAgIHRoaXMuZHJhd01hZ2ljQ2lyY2xlKGN0eCwgY2lyY2xlKTtcbiAgICB9XG4gICAgdGhpcy5kcmF3QW1iaWVudE1vdGVzKGN0eCk7XG4gICAgdGhpcy5kcmF3U2hvY2t3YXZlcyhjdHgpO1xuICAgIHRoaXMuZHJhd1Byb2plY3RpbGVzKGN0eCk7XG4gICAgdGhpcy5kcmF3U2xhc2hlcyhjdHgpO1xuICAgIHRoaXMuZHJhd1BhcnRpY2xlcyhjdHgpO1xuICAgIHRoaXMuZHJhd0Zsb2F0aW5nVGV4dHMoY3R4KTtcblxuICAgIGN0eC5yZXN0b3JlKCk7XG4gIH1cblxuICBwcml2YXRlIGRyYXdNYWdpY0NpcmNsZShjdHg6IENhbnZhc1JlbmRlcmluZ0NvbnRleHQyRCwgY2lyY2xlOiBCb2FyZENpcmNsZSk6IHZvaWQge1xuICAgIGNvbnN0IHsgeCwgeSwgcmFkaXVzLCB0aW50IH0gPSBjaXJjbGU7XG4gICAgaWYgKHJhZGl1cyA8PSAwKSByZXR1cm47XG5cbiAgICBjdHguc2F2ZSgpO1xuICAgIGN0eC50cmFuc2xhdGUoeCwgeSk7XG5cbiAgICBjdHguc2F2ZSgpO1xuICAgIGN0eC5yb3RhdGUodGhpcy50aW1lICogMC4wOCk7XG4gICAgY3R4LnN0cm9rZVN0eWxlID0gdGludDtcbiAgICBjdHgubGluZVdpZHRoID0gMS42O1xuICAgIGN0eC5iZWdpblBhdGgoKTtcbiAgICBjdHguYXJjKDAsIDAsIHJhZGl1cyAqIDEuMTIsIDAsIE1hdGguUEkgKiAyKTtcbiAgICBjdHguc3Ryb2tlKCk7XG5cbiAgICBjdHguc2V0TGluZURhc2goWzgsIDhdKTtcbiAgICBjdHguYmVnaW5QYXRoKCk7XG4gICAgY3R4LmFyYygwLCAwLCByYWRpdXMgKiAxLjE4LCAwLCBNYXRoLlBJICogMik7XG4gICAgY3R4LnN0cm9rZSgpO1xuICAgIGN0eC5zZXRMaW5lRGFzaChbXSk7XG4gICAgY3R4LnJlc3RvcmUoKTtcblxuICAgIGN0eC5yZXN0b3JlKCk7XG4gIH1cblxuICBwcml2YXRlIGRyYXdBbWJpZW50TW90ZXMoY3R4OiBDYW52YXNSZW5kZXJpbmdDb250ZXh0MkQpOiB2b2lkIHtcbiAgICBmb3IgKGNvbnN0IG0gb2YgdGhpcy5tb3Rlcykge1xuICAgICAgY29uc3QgcHVsc2UgPSAwLjI1ICsgMC4zNSAqIE1hdGguc2luKHRoaXMudGltZSAqIDIuMiArIG0ucGhhc2UpO1xuICAgICAgY3R4LnNhdmUoKTtcbiAgICAgIGN0eC5nbG9iYWxBbHBoYSA9IHB1bHNlO1xuICAgICAgY3R4LmZpbGxTdHlsZSA9IG0uY29sb3I7XG4gICAgICBjdHguYmVnaW5QYXRoKCk7XG4gICAgICBjdHguYXJjKG0ueCwgbS55LCBtLnNpemUsIDAsIE1hdGguUEkgKiAyKTtcbiAgICAgIGN0eC5maWxsKCk7XG4gICAgICBjdHgucmVzdG9yZSgpO1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgZHJhd1Nob2Nrd2F2ZXMoY3R4OiBDYW52YXNSZW5kZXJpbmdDb250ZXh0MkQpOiB2b2lkIHtcbiAgICBmb3IgKGNvbnN0IHMgb2YgdGhpcy5zaG9ja3dhdmVzKSB7XG4gICAgICBjdHguc2F2ZSgpO1xuICAgICAgY3R4Lmdsb2JhbEFscGhhID0gTWF0aC5tYXgoMCwgcy5hbHBoYSk7XG4gICAgICBjdHguc3Ryb2tlU3R5bGUgPSBzLmNvbG9yO1xuICAgICAgY3R4LmxpbmVXaWR0aCA9IHMubGluZVdpZHRoO1xuICAgICAgY3R4LnNoYWRvd0NvbG9yID0gcy5jb2xvcjtcbiAgICAgIGN0eC5zaGFkb3dCbHVyID0gMTQ7XG4gICAgICBjdHguYmVnaW5QYXRoKCk7XG4gICAgICBjdHguYXJjKHMueCwgcy55LCBzLnJhZGl1cywgMCwgTWF0aC5QSSAqIDIpO1xuICAgICAgY3R4LnN0cm9rZSgpO1xuICAgICAgY3R4LnJlc3RvcmUoKTtcbiAgICB9XG4gIH1cblxuICBwcml2YXRlIGRyYXdQcm9qZWN0aWxlcyhjdHg6IENhbnZhc1JlbmRlcmluZ0NvbnRleHQyRCk6IHZvaWQge1xuICAgIGZvciAoY29uc3QgcCBvZiB0aGlzLnByb2plY3RpbGVzKSB7XG4gICAgICBjb25zdCB0ID0gcC5wcm9ncmVzcztcbiAgICAgIGNvbnN0IGN4ID0gcC54MCArIChwLngxIC0gcC54MCkgKiB0O1xuICAgICAgY29uc3QgY3kgPSBwLnkwICsgKHAueTEgLSBwLnkwKSAqIHQ7XG4gICAgICBjb25zdCB0YWlsVCA9IE1hdGgubWF4KDAsIHQgLSAwLjI4KTtcbiAgICAgIGNvbnN0IHR4ID0gcC54MCArIChwLngxIC0gcC54MCkgKiB0YWlsVDtcbiAgICAgIGNvbnN0IHR5ID0gcC55MCArIChwLnkxIC0gcC55MCkgKiB0YWlsVDtcblxuICAgICAgY3R4LnNhdmUoKTtcbiAgICAgIGN0eC5zaGFkb3dDb2xvciA9IHAuZ2xvdztcbiAgICAgIGN0eC5zaGFkb3dCbHVyID0gMTY7XG5cbiAgICAgIGNvbnN0IGdyYWQgPSBjdHguY3JlYXRlTGluZWFyR3JhZGllbnQodHgsIHR5LCBjeCwgY3kpO1xuICAgICAgZ3JhZC5hZGRDb2xvclN0b3AoMCwgJ3JnYmEoMjU1LDI1NSwyNTUsMCknKTtcbiAgICAgIGdyYWQuYWRkQ29sb3JTdG9wKDEsIHAuY29sb3IpO1xuICAgICAgY3R4LnN0cm9rZVN0eWxlID0gZ3JhZDtcbiAgICAgIGN0eC5saW5lV2lkdGggPSBwLmtpbmQgPT09ICdhb2UnID8gNyA6IHAua2luZCA9PT0gJ3JhbmdlZCcgPyA0LjUgOiA1LjU7XG4gICAgICBjdHgubGluZUNhcCA9ICdyb3VuZCc7XG4gICAgICBjdHguYmVnaW5QYXRoKCk7XG4gICAgICBjdHgubW92ZVRvKHR4LCB0eSk7XG4gICAgICBjdHgubGluZVRvKGN4LCBjeSk7XG4gICAgICBjdHguc3Ryb2tlKCk7XG5cbiAgICAgIGN0eC5maWxsU3R5bGUgPSAnI2ZmZmZmZic7XG4gICAgICBjdHguYmVnaW5QYXRoKCk7XG4gICAgICBjdHguYXJjKGN4LCBjeSwgcC5raW5kID09PSAnYW9lJyA/IDcuNSA6IDUsIDAsIE1hdGguUEkgKiAyKTtcbiAgICAgIGN0eC5maWxsKCk7XG4gICAgICBjdHgucmVzdG9yZSgpO1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgZHJhd1NsYXNoZXMoY3R4OiBDYW52YXNSZW5kZXJpbmdDb250ZXh0MkQpOiB2b2lkIHtcbiAgICBmb3IgKGNvbnN0IHNsIG9mIHRoaXMuc2xhc2hlcykge1xuICAgICAgY29uc3QgYWxwaGEgPSBNYXRoLm1heCgwLCAxIC0gc2wucHJvZ3Jlc3MpO1xuICAgICAgY3R4LnNhdmUoKTtcbiAgICAgIGN0eC50cmFuc2xhdGUoc2wueCwgc2wueSk7XG4gICAgICBjdHgucm90YXRlKHNsLmFuZ2xlKTtcbiAgICAgIGN0eC5nbG9iYWxBbHBoYSA9IGFscGhhO1xuICAgICAgY3R4LnN0cm9rZVN0eWxlID0gc2wuY29sb3I7XG4gICAgICBjdHguc2hhZG93Q29sb3IgPSBzbC5jb2xvcjtcbiAgICAgIGN0eC5zaGFkb3dCbHVyID0gMTY7XG4gICAgICBjdHgubGluZVdpZHRoID0gNiAqICgxIC0gc2wucHJvZ3Jlc3MgKiAwLjUpO1xuICAgICAgY3R4LmxpbmVDYXAgPSAncm91bmQnO1xuICAgICAgY3R4LmJlZ2luUGF0aCgpO1xuICAgICAgY3R4LmFyYygwLCAwLCAzMiwgLU1hdGguUEkgKiAwLjQ1LCBNYXRoLlBJICogMC40NSk7XG4gICAgICBjdHguc3Ryb2tlKCk7XG5cbiAgICAgIGN0eC5zdHJva2VTdHlsZSA9ICcjZmZmZmZmJztcbiAgICAgIGN0eC5saW5lV2lkdGggPSAyLjU7XG4gICAgICBjdHguYmVnaW5QYXRoKCk7XG4gICAgICBjdHguYXJjKDIsIDAsIDMwLCAtTWF0aC5QSSAqIDAuMzUsIE1hdGguUEkgKiAwLjM1KTtcbiAgICAgIGN0eC5zdHJva2UoKTtcbiAgICAgIGN0eC5yZXN0b3JlKCk7XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSBkcmF3UGFydGljbGVzKGN0eDogQ2FudmFzUmVuZGVyaW5nQ29udGV4dDJEKTogdm9pZCB7XG4gICAgZm9yIChjb25zdCBwdCBvZiB0aGlzLnBhcnRpY2xlcykge1xuICAgICAgY3R4LnNhdmUoKTtcbiAgICAgIGN0eC5nbG9iYWxBbHBoYSA9IHB0LmFscGhhO1xuICAgICAgY3R4LmZpbGxTdHlsZSA9IHB0LmNvbG9yO1xuICAgICAgY3R4LnNoYWRvd0NvbG9yID0gcHQuY29sb3I7XG4gICAgICBjdHguc2hhZG93Qmx1ciA9IDg7XG4gICAgICBjdHguYmVnaW5QYXRoKCk7XG4gICAgICBjdHguYXJjKHB0LngsIHB0LnksIHB0LnNpemUsIDAsIE1hdGguUEkgKiAyKTtcbiAgICAgIGN0eC5maWxsKCk7XG4gICAgICBjdHgucmVzdG9yZSgpO1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgZHJhd0Zsb2F0aW5nVGV4dHMoY3R4OiBDYW52YXNSZW5kZXJpbmdDb250ZXh0MkQpOiB2b2lkIHtcbiAgICBmb3IgKGNvbnN0IHQgb2YgdGhpcy50ZXh0cykge1xuICAgICAgY29uc3QgYWxwaGEgPSB0LmxpZmUgPCAwLjcgPyAxIDogTWF0aC5tYXgoMCwgMSAtICh0LmxpZmUgLSAwLjcpIC8gMC4zNSk7XG4gICAgICBjdHguc2F2ZSgpO1xuICAgICAgY3R4Lmdsb2JhbEFscGhhID0gYWxwaGE7XG4gICAgICBjdHgudGV4dEFsaWduID0gJ2NlbnRlcic7XG4gICAgICBjdHgudGV4dEJhc2VsaW5lID0gJ21pZGRsZSc7XG5cbiAgICAgIGN0eC5mb250ID0gYDcwMCAke01hdGgucm91bmQoMjMgKiB0LnNjYWxlKX1weCBcIlNwZWN0cmFsXCIsIFwiTm90byBTYW5zIEpQXCIsIHNhbnMtc2VyaWZgO1xuICAgICAgY3R4LmxpbmVXaWR0aCA9IDQ7XG4gICAgICBjdHguc3Ryb2tlU3R5bGUgPSAncmdiYSgxMCwgMTIsIDI0LCAwLjkyKSc7XG4gICAgICBjdHguc3Ryb2tlVGV4dCh0LnRleHQsIHQueCwgdC55KTtcbiAgICAgIGN0eC5maWxsU3R5bGUgPSB0LmNvbG9yO1xuICAgICAgY3R4LmZpbGxUZXh0KHQudGV4dCwgdC54LCB0LnkpO1xuXG4gICAgICBpZiAodC5zdWJ0ZXh0KSB7XG4gICAgICAgIGN0eC5mb250ID0gJzcwMCAxM3B4IFwiTm90byBTYW5zIEpQXCIsIHNhbnMtc2VyaWYnO1xuICAgICAgICBjdHgubGluZVdpZHRoID0gMztcbiAgICAgICAgY3R4LnN0cm9rZVRleHQodC5zdWJ0ZXh0LCB0LngsIHQueSAtIDIwKTtcbiAgICAgICAgY3R4LmZpbGxTdHlsZSA9ICcjZmZlOTk5JztcbiAgICAgICAgY3R4LmZpbGxUZXh0KHQuc3VidGV4dCwgdC54LCB0LnkgLSAyMCk7XG4gICAgICB9XG4gICAgICBjdHgucmVzdG9yZSgpO1xuICAgIH1cbiAgfVxufVxuIiwgImltcG9ydCB7IHNvdW5kIH0gZnJvbSAnLi9hdWRpbyc7XG5pbXBvcnQge1xuICBBVFRBQ0tfUkFOR0VfTEFCRUwsXG4gIEFUVEFDS19UWVBFX0lDT04sXG4gIEFUVEFDS19UWVBFX0xBQkVMLFxuICBBVFRSSUJVVEVfSUNPTixcbiAgQVRUUklCVVRFX0xBQkVMLFxuICBDQVJEX1BPT0wsXG4gIERFRkFVTFRfVkVISUNMRV9ERUYsXG4gIEZBQ0lOR19DRUxMUyxcbiAgRkFDSU5HX0xBQkVMLFxuICBGQUNJTkdfU0hPUlRfTEFCRUwsXG4gIGdldEJvYXJkUm90YXRpb25EZWcsXG4gIGdldENhcmRUcmFpdEJhZGdlcyxcbiAgZ2V0RWZmZWN0aXZlQ2FyZEF0Rm9yVmVoaWNsZSxcbiAgZ2V0RWZmZWN0aXZlQ2FyZENvc3RGb3JWZWhpY2xlLFxuICBJTklUSUFMX0JBU0VfREVDS19TSVpFLFxuICBJTklUSUFMX1RPVEFMX0RFQ0tfU0laRSxcbiAgcmVuZGVyQ2FyZFN2Z0ljb24sXG4gIFZFSElDTEVfREVGUyxcbn0gZnJvbSAnLi9jYXJkcyc7XG5pbXBvcnQge1xuICBDRU5URVJfQ0VMTCxcbiAgR2FtZUVuZ2luZSxcbiAgZ2V0RmFjZXNGb3JDZWxsLFxuICBNQVhfVFVSTlMsXG4gIFZFSElDTEVfTUFYX0hQLFxufSBmcm9tICcuL2VuZ2luZSc7XG5pbXBvcnQgeyBwaWNrUmFuZG9tRmxhdm9yTGluZSB9IGZyb20gJy4vZmxhdm9yJztcbmltcG9ydCB7IGxvYWRTdGF0cywgbG9hZFN0YXRzU3luYywgcmVzZXRTdGF0cywgU2F2ZWRTdGF0cywgc2F2ZVN0YXRzIH0gZnJvbSAnLi9wbGF0Zm9ybSc7XG5pbXBvcnQge1xuICBidWlsZFNoYXJlU2NvcmVUZXh0LFxuICBjb3B5VGV4dFRvQ2xpcGJvYXJkLFxuICBmZXRjaE9ubGluZVJhbmtpbmdzLFxuICBmb3JtYXRNb2RlTGFiZWwsXG4gIGdlbmVyYXRlUnVuSWQsXG4gIGxvYWRTYXZlZE5pY2tuYW1lLFxuICBSYW5raW5nRW50cnksXG4gIFJhbmtpbmdNb2RlLFxuICBzYW5pdGl6ZU5pY2tuYW1lLFxuICBzYXZlTmlja25hbWUsXG4gIHN1Ym1pdE9ubGluZVNjb3JlLFxufSBmcm9tICcuL3JhbmtpbmcnO1xuaW1wb3J0IHsgZ2V0VGlwRGVmLCBLRVlXT1JEX1RJUF9MSVNUIH0gZnJvbSAnLi90aXBzJztcbmltcG9ydCB7IEF0dGFja1R5cGUsIEJvYXJkU2lkZSwgQm9hcmRVbml0LCBDYXJkRGVmLCBUdXRvcmlhbFN0ZXAsIFZlaGljbGVEZWYgfSBmcm9tICcuL3R5cGVzJztcbmltcG9ydCB7IFZmeENhbnZhcyB9IGZyb20gJy4vdmZ4JztcblxuY2xhc3MgUnVuZUNhcmF2YW5BcHAge1xuICBwcml2YXRlIGVuZ2luZSA9IG5ldyBHYW1lRW5naW5lKCk7XG4gIHByaXZhdGUgdmZ4OiBWZnhDYW52YXM7XG4gIHByaXZhdGUgc3RhdHM6IFNhdmVkU3RhdHMgPSBsb2FkU3RhdHNTeW5jKCk7XG4gIHByaXZhdGUgcnVuU3RhcnRCZXN0U2NvcmUgPSAwO1xuXG4gIHByaXZhdGUgcGF1c2VkID0gZmFsc2U7XG4gIHByaXZhdGUgcmFmSWQgPSAwO1xuICBwcml2YXRlIGxhc3RUcyA9IDA7XG5cbiAgLy8gQm9hcmQgcm90YXRpb24gJiBlbmdhZ2VtZW50IHN0YXRlXG4gIHByaXZhdGUgcGxheWVyQm9hcmRSb3QgPSAwO1xuICBwcml2YXRlIGVuZW15Qm9hcmRSb3QgPSAwO1xuICBwcml2YXRlIGJvYXJkc0VuZ2FnZWQgPSBmYWxzZTtcblxuICAvLyBTdGFnZSAxIFF1aWNrIFN0YXJ0IHR1dG9yaWFsIHN0YXRlXG4gIHByaXZhdGUgdHV0b3JpYWxTdGVwOiBUdXRvcmlhbFN0ZXAgPSAnaW5hY3RpdmUnO1xuICBwcml2YXRlIHR1dG9yaWFsU2tpcHBlZCA9IGZhbHNlO1xuXG4gIC8vIFJhbmRvbSB3b3JsZC1idWlsZGluZyBmbGF2b3Igb3ZlcmxheSBzdGF0ZVxuICBwcml2YXRlIGZsYXZvck92ZXJsYXlPcGVuID0gZmFsc2U7XG4gIHByaXZhdGUgY3VycmVudEZsYXZvclRleHQgPSAnJztcblxuICAvLyBCYXR0bGUgbG9nIE9OL09GRiB0b2dnbGUgc3RhdGVcbiAgcHJpdmF0ZSBsb2dFbmFibGVkID0gdHJ1ZTtcblxuICAvLyBQb3N0LW1hdGNoIHJlc3VsdCB2aWV3IHN0YXRlXG4gIHByaXZhdGUgcmVzdWx0VGFiOiAncmVwb3J0JyB8ICdsb2cnID0gJ3JlcG9ydCc7XG4gIHByaXZhdGUgcmVzdWx0TWluaW1pemVkID0gZmFsc2U7XG5cbiAgLy8gRGVjayAmIEhlbHAgbW9kYWwgc3RhdGVzXG4gIHByaXZhdGUgZGVja01vZGFsT3BlbiA9IGZhbHNlO1xuICBwcml2YXRlIGRlY2tNb2RhbFRhYjogJ3BpbGUnIHwgJ2Z1bGwnID0gJ3BpbGUnO1xuICBwcml2YXRlIGhlbHBNb2RhbE9wZW4gPSBmYWxzZTtcbiAgcHJpdmF0ZSBoZWxwTW9kYWxUYWI6ICdrZXl3b3JkcycgfCAncnVsZXMnIHwgJ3ZlaGljbGVzJyA9ICdrZXl3b3Jkcyc7XG5cbiAgLy8gT25saW5lIHJhbmtpbmcgc3RhdGVcbiAgcHJpdmF0ZSByYW5raW5nTW9kYWxPcGVuID0gZmFsc2U7XG4gIHByaXZhdGUgcmFua2luZ0xvYWRpbmcgPSBmYWxzZTtcbiAgcHJpdmF0ZSByYW5raW5nRW50cmllczogUmFua2luZ0VudHJ5W10gPSBbXTtcbiAgcHJpdmF0ZSByYW5raW5nRXJyb3I6IHN0cmluZyB8IG51bGwgPSBudWxsO1xuICBwcml2YXRlIGN1cnJlbnRSdW5JZCA9IGdlbmVyYXRlUnVuSWQoKTtcbiAgcHJpdmF0ZSBzdWJtaXR0ZWRSdW5JZHMgPSBuZXcgU2V0PHN0cmluZz4oKTtcbiAgcHJpdmF0ZSBzdWJtaXR0aW5nUmFua2luZyA9IGZhbHNlO1xuICBwcml2YXRlIGxhc3RTdWJtaXR0ZWRSdW5JZDogc3RyaW5nIHwgbnVsbCA9IG51bGw7XG4gIHByaXZhdGUgcmFua2luZ1N1Ym1pdE1lc3NhZ2U6IHsga2luZDogJ29rJyB8ICdlcnInIHwgJ2luZm8nOyB0ZXh0OiBzdHJpbmcgfSB8IG51bGwgPSBudWxsO1xuXG4gIC8vIEZsb2F0aW5nIFRpcHMgcG9wb3ZlciBzdGF0ZVxuICBwcml2YXRlIGFjdGl2ZVRpcEtleTogc3RyaW5nIHwgbnVsbCA9IG51bGw7XG4gIHByaXZhdGUgdGlwUGlubmVkID0gZmFsc2U7XG5cbiAgLy8gUGVuZGluZyBmb3JjZWQtZGlzbWlzcyB0YXJnZXQgY2VsbFxuICBwcml2YXRlIHBlbmRpbmdEaXNtaXNzQ2VsbDogbnVtYmVyIHwgbnVsbCA9IG51bGw7XG4gIHByaXZhdGUgcmVzZXRTY29yZU1vZGFsT3BlbiA9IGZhbHNlO1xuICBwcml2YXRlIHN0YXRzUmVzZXRSZXF1ZXN0ZWQgPSBmYWxzZTtcblxuICAvLyBNb2JpbGUgdGFwLXRvLWluc3BlY3QgdW5pdCBkZXRhaWwgbW9kYWwgdGFyZ2V0XG4gIHByaXZhdGUgdW5pdERldGFpbFRhcmdldDogeyBzaWRlOiBCb2FyZFNpZGU7IGNlbGxJbmRleDogbnVtYmVyIH0gfCBudWxsID0gbnVsbDtcblxuICAvLyBCYXR0bGUgcGxheWJhY2sgcXVldWUgKGRldGVybWluaXN0aWMgdGltZXIgZHJpdmVuIGJ5IHVwZGF0ZShkdCkpXG4gIHByaXZhdGUgYmF0dGxlUXVldWU6IHsgdWlkOiBzdHJpbmc7IHNpZGU6IEJvYXJkU2lkZSB9W10gPSBbXTtcbiAgcHJpdmF0ZSBiYXR0bGVTdGVwVGltZXIgPSAwO1xuICBwcml2YXRlIHBoYXNlVGltZXIgPSAwO1xuICBwcml2YXRlIGFjdGl2ZUF0dGFja2VyOiB7IHNpZGU6IEJvYXJkU2lkZTsgY2VsbDogbnVtYmVyOyBhdHRhY2tUeXBlOiBBdHRhY2tUeXBlIH0gfCBudWxsID0gbnVsbDtcbiAgcHJpdmF0ZSBoaXRDZWxscyA9IG5ldyBTZXQ8c3RyaW5nPigpO1xuICBwcml2YXRlIGhpdENsZWFyVGltZXIgPSAwO1xuICBwcml2YXRlIHZlaGljbGVGbGFzaFRpbWVyOiB7IHBsYXllcjogbnVtYmVyOyBlbmVteTogbnVtYmVyIH0gPSB7IHBsYXllcjogMCwgZW5lbXk6IDAgfTtcblxuICAvLyBET00gZWxlbWVudHNcbiAgcHJpdmF0ZSBlbFN0YWdlVGV4dCE6IEhUTUxFbGVtZW50O1xuICBwcml2YXRlIGVsU2NvcmVUZXh0ITogSFRNTEVsZW1lbnQ7XG4gIHByaXZhdGUgZWxQbGF5ZXJWZWhpY2xlUGxhdGUhOiBIVE1MRWxlbWVudDtcbiAgcHJpdmF0ZSBlbEVuZW15VmVoaWNsZVBsYXRlITogSFRNTEVsZW1lbnQ7XG4gIHByaXZhdGUgZWxQbGF5ZXJWZWhpY2xlTGFiZWwhOiBIVE1MRWxlbWVudDtcbiAgcHJpdmF0ZSBlbEVuZW15VmVoaWNsZUxhYmVsITogSFRNTEVsZW1lbnQ7XG4gIHByaXZhdGUgZWxQbGF5ZXJCb2FyZFN1YiE6IEhUTUxFbGVtZW50O1xuICBwcml2YXRlIGVsRW5lbXlCb2FyZFN1YiE6IEhUTUxFbGVtZW50O1xuICBwcml2YXRlIGVsUGxheWVySHBCYXIhOiBIVE1MRWxlbWVudDtcbiAgcHJpdmF0ZSBlbFBsYXllckhwVGV4dCE6IEhUTUxFbGVtZW50O1xuICBwcml2YXRlIGVsRW5lbXlIcEJhciE6IEhUTUxFbGVtZW50O1xuICBwcml2YXRlIGVsRW5lbXlIcFRleHQhOiBIVE1MRWxlbWVudDtcbiAgcHJpdmF0ZSBlbFR1cm5UZXh0ITogSFRNTEVsZW1lbnQ7XG4gIHByaXZhdGUgZWxQaGFzZVBpbGwhOiBIVE1MRWxlbWVudDtcbiAgcHJpdmF0ZSBlbEJvYXJkc1JvdyE6IEhUTUxFbGVtZW50O1xuICBwcml2YXRlIGVsUGxheWVyR3JpZCE6IEhUTUxFbGVtZW50O1xuICBwcml2YXRlIGVsRW5lbXlHcmlkITogSFRNTEVsZW1lbnQ7XG4gIHByaXZhdGUgZWxQbGF5ZXJDb21wYXNzITogSFRNTEVsZW1lbnQ7XG4gIHByaXZhdGUgZWxFbmVteUNvbXBhc3MhOiBIVE1MRWxlbWVudDtcbiAgcHJpdmF0ZSBlbFZzRGl2aWRlciE6IEhUTUxFbGVtZW50O1xuICBwcml2YXRlIGVsRmFjaW5nQmFubmVyITogSFRNTEVsZW1lbnQ7XG4gIHByaXZhdGUgZWxWc0ZhY2luZ0JveCE6IEhUTUxFbGVtZW50O1xuICBwcml2YXRlIGVsVnNGYWNpbmdMYWJlbCE6IEhUTUxFbGVtZW50O1xuICBwcml2YXRlIGVsVnNGYWNpbmdWYWx1ZSE6IEhUTUxFbGVtZW50O1xuICBwcml2YXRlIGVsTG9nUGFuZWwhOiBIVE1MRWxlbWVudDtcbiAgcHJpdmF0ZSBlbExvZ0xpc3QhOiBIVE1MRWxlbWVudDtcbiAgcHJpdmF0ZSBlbEJ0bkhlbHBPcGVuITogSFRNTEJ1dHRvbkVsZW1lbnQ7XG4gIHByaXZhdGUgZWxCdG5Mb2dUb2dnbGUhOiBIVE1MQnV0dG9uRWxlbWVudDtcbiAgcHJpdmF0ZSBlbEJ0bkJnbVRvZ2dsZSE6IEhUTUxCdXR0b25FbGVtZW50O1xuICBwcml2YXRlIGVsQnRuU2VUb2dnbGUhOiBIVE1MQnV0dG9uRWxlbWVudDtcbiAgcHJpdmF0ZSBlbE1hbmFUZXh0ITogSFRNTEVsZW1lbnQ7XG4gIHByaXZhdGUgZWxNYW5hR2VtcyE6IEhUTUxFbGVtZW50O1xuICBwcml2YXRlIGVsRGVja1BpbGVUZXh0ITogSFRNTEVsZW1lbnQ7XG4gIHByaXZhdGUgZWxCdG5EZWNrT3BlbiE6IEhUTUxCdXR0b25FbGVtZW50O1xuICBwcml2YXRlIGVsSGFuZENhcmRzITogSFRNTEVsZW1lbnQ7XG4gIHByaXZhdGUgZWxIdWRCb3R0b20hOiBIVE1MRWxlbWVudDtcbiAgcHJpdmF0ZSBlbEJ0bkJhdHRsZSE6IEhUTUxCdXR0b25FbGVtZW50O1xuICBwcml2YXRlIGVsSW5zcGVjdEJhciE6IEhUTUxFbGVtZW50O1xuXG4gIC8vIFRpcHMgcG9wb3ZlclxuICBwcml2YXRlIGVsVGlwUG9wb3ZlciE6IEhUTUxFbGVtZW50O1xuICBwcml2YXRlIGVsVGlwUG9wb3ZlclRpdGxlITogSFRNTEVsZW1lbnQ7XG4gIHByaXZhdGUgZWxUaXBQb3BvdmVyQm9keSE6IEhUTUxFbGVtZW50O1xuICBwcml2YXRlIGVsQnRuVGlwQ2xvc2UhOiBIVE1MQnV0dG9uRWxlbWVudDtcblxuICBwcml2YXRlIGVsVGl0bGVPdmVybGF5ITogSFRNTEVsZW1lbnQ7XG4gIHByaXZhdGUgZWxUaXRsZVJlY29yZCE6IEhUTUxFbGVtZW50O1xuICBwcml2YXRlIGVsRHJhZnRPdmVybGF5ITogSFRNTEVsZW1lbnQ7XG4gIHByaXZhdGUgZWxEcmFmdEZyYW1lITogSFRNTEVsZW1lbnQ7XG4gIHByaXZhdGUgZWxEcmFmdFRpdGxlVGV4dCE6IEhUTUxFbGVtZW50O1xuICBwcml2YXRlIGVsRHJhZnRTdGVwITogSFRNTEVsZW1lbnQ7XG4gIHByaXZhdGUgZWxEcmFmdFN1YiE6IEhUTUxFbGVtZW50O1xuICBwcml2YXRlIGVsRHJhZnRTZWxlY3RlZFZlaGljbGUhOiBIVE1MRWxlbWVudDtcbiAgcHJpdmF0ZSBlbERyYWZ0Q2hvaWNlcyE6IEhUTUxFbGVtZW50O1xuXG4gIHByaXZhdGUgZWxSZXdhcmRPdmVybGF5ITogSFRNTEVsZW1lbnQ7XG4gIHByaXZhdGUgZWxSZXdhcmRCYWRnZSE6IEhUTUxFbGVtZW50O1xuICBwcml2YXRlIGVsUmV3YXJkVGl0bGUhOiBIVE1MRWxlbWVudDtcbiAgcHJpdmF0ZSBlbFJld2FyZFN1bW1hcnlTdHJpcCE6IEhUTUxFbGVtZW50O1xuICBwcml2YXRlIGVsUmV3YXJkSGVhbEJhbm5lciE6IEhUTUxFbGVtZW50O1xuICBwcml2YXRlIGVsUmV3YXJkQ2hvaWNlcyE6IEhUTUxFbGVtZW50O1xuICBwcml2YXRlIGVsQnRuUmV3YXJkRGVjayE6IEhUTUxCdXR0b25FbGVtZW50O1xuICBwcml2YXRlIGVsQnRuUmV3YXJkU2tpcCE6IEhUTUxCdXR0b25FbGVtZW50O1xuXG4gIHByaXZhdGUgZWxSZXN1bHRPdmVybGF5ITogSFRNTEVsZW1lbnQ7XG4gIHByaXZhdGUgZWxSZXN1bHRCYWRnZSE6IEhUTUxFbGVtZW50O1xuICBwcml2YXRlIGVsUmVzdWx0VGl0bGUhOiBIVE1MRWxlbWVudDtcbiAgcHJpdmF0ZSBlbFJlc3VsdERlc2MhOiBIVE1MRWxlbWVudDtcbiAgcHJpdmF0ZSBlbEJ0blRhYlJlcG9ydCE6IEhUTUxCdXR0b25FbGVtZW50O1xuICBwcml2YXRlIGVsQnRuVGFiTG9nITogSFRNTEJ1dHRvbkVsZW1lbnQ7XG4gIHByaXZhdGUgZWxSZXN1bHRQYW5lbFJlcG9ydCE6IEhUTUxFbGVtZW50O1xuICBwcml2YXRlIGVsUmVzdWx0UGFuZWxMb2chOiBIVE1MRWxlbWVudDtcbiAgcHJpdmF0ZSBlbFJlc3VsdFJlcG9ydEJveCE6IEhUTUxFbGVtZW50O1xuICBwcml2YXRlIGVsUmVzdWx0TG9nTWV0YSE6IEhUTUxFbGVtZW50O1xuICBwcml2YXRlIGVsUmVzdWx0TG9nTGlzdCE6IEhUTUxFbGVtZW50O1xuICBwcml2YXRlIGVsUmVzdWx0TWluaUJhciE6IEhUTUxFbGVtZW50O1xuICBwcml2YXRlIGVsUmVzdWx0TWluaUxhYmVsITogSFRNTEVsZW1lbnQ7XG5cbiAgcHJpdmF0ZSBlbERpc21pc3NNb2RhbCE6IEhUTUxFbGVtZW50O1xuICBwcml2YXRlIGVsRGlzbWlzc1VuaXRJbmZvITogSFRNTEVsZW1lbnQ7XG4gIHByaXZhdGUgZWxEaXNtaXNzRGVzYyE6IEhUTUxFbGVtZW50O1xuICBwcml2YXRlIGVsRGlzbWlzc0hwUHJldmlldyE6IEhUTUxFbGVtZW50O1xuICBwcml2YXRlIGVsQnRuRGlzbWlzc0NvbmZpcm0hOiBIVE1MQnV0dG9uRWxlbWVudDtcbiAgcHJpdmF0ZSBlbEJ0bkRpc21pc3NDYW5jZWwhOiBIVE1MQnV0dG9uRWxlbWVudDtcblxuICAvLyBTY29yZSByZXNldCBjb25maXJtYXRpb24gbW9kYWxcbiAgcHJpdmF0ZSBlbFJlc2V0U2NvcmVNb2RhbCE6IEhUTUxFbGVtZW50O1xuICBwcml2YXRlIGVsQnRuUmVzZXRTY29yZUNvbmZpcm0hOiBIVE1MQnV0dG9uRWxlbWVudDtcbiAgcHJpdmF0ZSBlbEJ0blJlc2V0U2NvcmVDYW5jZWwhOiBIVE1MQnV0dG9uRWxlbWVudDtcblxuICAvLyBNb2JpbGUgdW5pdCBkZXRhaWwgbW9kYWxcbiAgcHJpdmF0ZSBlbFVuaXREZXRhaWxNb2RhbCE6IEhUTUxFbGVtZW50O1xuICBwcml2YXRlIGVsVW5pdERldGFpbEtpY2tlciE6IEhUTUxFbGVtZW50O1xuICBwcml2YXRlIGVsVW5pdERldGFpbFRpdGxlITogSFRNTEVsZW1lbnQ7XG4gIHByaXZhdGUgZWxVbml0RGV0YWlsQm9keSE6IEhUTUxFbGVtZW50O1xuICBwcml2YXRlIGVsVW5pdERldGFpbEFjdGlvbnMhOiBIVE1MRWxlbWVudDtcbiAgcHJpdmF0ZSBlbEJ0blVuaXREZXRhaWxDbG9zZSE6IEhUTUxCdXR0b25FbGVtZW50O1xuXG4gIC8vIERlY2sgdmlld2VyIG1vZGFsXG4gIHByaXZhdGUgZWxEZWNrTW9kYWwhOiBIVE1MRWxlbWVudDtcbiAgcHJpdmF0ZSBlbERlY2tTdW1tYXJ5U3RyaXAhOiBIVE1MRWxlbWVudDtcbiAgcHJpdmF0ZSBlbEJ0bkRlY2tUYWJQaWxlITogSFRNTEJ1dHRvbkVsZW1lbnQ7XG4gIHByaXZhdGUgZWxCdG5EZWNrVGFiRnVsbCE6IEhUTUxCdXR0b25FbGVtZW50O1xuICBwcml2YXRlIGVsRGVja0NhcmRMaXN0ITogSFRNTEVsZW1lbnQ7XG5cbiAgLy8gSGVscCBtb2RhbFxuICBwcml2YXRlIGVsSGVscE1vZGFsITogSFRNTEVsZW1lbnQ7XG4gIHByaXZhdGUgZWxCdG5IZWxwVGFiS2V5d29yZHMhOiBIVE1MQnV0dG9uRWxlbWVudDtcbiAgcHJpdmF0ZSBlbEJ0bkhlbHBUYWJSdWxlcyE6IEhUTUxCdXR0b25FbGVtZW50O1xuICBwcml2YXRlIGVsQnRuSGVscFRhYlZlaGljbGVzITogSFRNTEJ1dHRvbkVsZW1lbnQ7XG4gIHByaXZhdGUgZWxIZWxwQm9keSE6IEhUTUxFbGVtZW50O1xuXG4gIC8vIE9ubGluZSByYW5raW5nIFVJICYgbW9kYWxcbiAgcHJpdmF0ZSBlbFJhbmtpbmdOaWNrbmFtZUlucHV0ITogSFRNTElucHV0RWxlbWVudDtcbiAgcHJpdmF0ZSBlbEJ0blN1Ym1pdFJhbmtpbmchOiBIVE1MQnV0dG9uRWxlbWVudDtcbiAgcHJpdmF0ZSBlbEJ0blJlc3VsdFJhbmtpbmchOiBIVE1MQnV0dG9uRWxlbWVudDtcbiAgcHJpdmF0ZSBlbFJhbmtpbmdTdWJtaXRTdGF0dXMhOiBIVE1MRWxlbWVudDtcbiAgcHJpdmF0ZSBlbFJhbmtpbmdNb2RhbCE6IEhUTUxFbGVtZW50O1xuICBwcml2YXRlIGVsQnRuUmFua2luZ1JlZnJlc2ghOiBIVE1MQnV0dG9uRWxlbWVudDtcbiAgcHJpdmF0ZSBlbFJhbmtpbmdNb2RhbEJvZHkhOiBIVE1MRWxlbWVudDtcblxuICAvLyBTdGFnZSAxIFF1aWNrIFN0YXJ0IHR1dG9yaWFsXG4gIHByaXZhdGUgZWxNYW5hUGFuZWwhOiBIVE1MRWxlbWVudDtcbiAgcHJpdmF0ZSBlbFR1dG9yaWFsTGF5ZXIhOiBIVE1MRWxlbWVudDtcbiAgcHJpdmF0ZSBlbFR1dG9yaWFsQnViYmxlITogSFRNTEVsZW1lbnQ7XG4gIHByaXZhdGUgZWxUdXRvcmlhbFN0ZXBCYWRnZSE6IEhUTUxFbGVtZW50O1xuICBwcml2YXRlIGVsVHV0b3JpYWxUZXh0ITogSFRNTEVsZW1lbnQ7XG4gIHByaXZhdGUgZWxUdXRvcmlhbEFjdGlvbnMhOiBIVE1MRWxlbWVudDtcbiAgcHJpdmF0ZSBlbEJ0blR1dG9yaWFsTmV4dCE6IEhUTUxCdXR0b25FbGVtZW50O1xuICBwcml2YXRlIGVsQnRuVHV0b3JpYWxTa2lwITogSFRNTEJ1dHRvbkVsZW1lbnQ7XG5cbiAgLy8gRmluYWwgYm9hcmQgcGF1c2UgYmFyICYgd29ybGQtYnVpbGRpbmcgZmxhdm9yIG92ZXJsYXlcbiAgcHJpdmF0ZSBlbFN0YWdlRW5kQmFyITogSFRNTEVsZW1lbnQ7XG4gIHByaXZhdGUgZWxTdGFnZUVuZEJhZGdlITogSFRNTEVsZW1lbnQ7XG4gIHByaXZhdGUgZWxTdGFnZUVuZFRleHQhOiBIVE1MRWxlbWVudDtcbiAgcHJpdmF0ZSBlbEJ0blRvUmVzdWx0ITogSFRNTEJ1dHRvbkVsZW1lbnQ7XG4gIHByaXZhdGUgZWxGbGF2b3JPdmVybGF5ITogSFRNTEVsZW1lbnQ7XG4gIHByaXZhdGUgZWxGbGF2b3JUZXh0ITogSFRNTEVsZW1lbnQ7XG4gIHByaXZhdGUgZWxCdG5GbGF2b3JQcm9jZWVkITogSFRNTEJ1dHRvbkVsZW1lbnQ7XG5cbiAgcHJpdmF0ZSBwbGF5ZXJDZWxsRWxzOiBIVE1MRWxlbWVudFtdID0gW107XG4gIHByaXZhdGUgZW5lbXlDZWxsRWxzOiBIVE1MRWxlbWVudFtdID0gW107XG5cbiAgY29uc3RydWN0b3IoKSB7XG4gICAgY29uc3QgY2FudmFzID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ3ZmeC1jYW52YXMnKSBhcyBIVE1MQ2FudmFzRWxlbWVudDtcbiAgICB0aGlzLnZmeCA9IG5ldyBWZnhDYW52YXMoY2FudmFzKTtcbiAgICB0aGlzLmxvZ0VuYWJsZWQgPSB3aW5kb3cuaW5uZXJXaWR0aCA+PSAxMTYwO1xuICAgIHRoaXMuYmluZERvbSgpO1xuICAgIHRoaXMuYnVpbGRHcmlkc0RvbSgpO1xuICAgIHRoaXMuYmluZEV2ZW50cygpO1xuICAgIHRoaXMucmVnaXN0ZXJXaW5kb3dIYW5kbGUoKTtcbiAgICB0aGlzLmh5ZHJhdGVTdGF0cygpO1xuXG4gICAgdGhpcy5hcHBseUxvZ1Zpc2liaWxpdHkoKTtcbiAgICB0aGlzLmFwcGx5QXVkaW9CdXR0b25zKCk7XG4gICAgdGhpcy5hcHBseUJvYXJkUm90YXRpb24oKTtcbiAgICB0aGlzLnJlbmRlckFsbCgpO1xuICAgIHRoaXMuc3luY0JvYXJkQ2VudGVycygpO1xuXG4gICAgdGhpcy5sYXN0VHMgPSBwZXJmb3JtYW5jZS5ub3coKTtcbiAgICB0aGlzLmxvb3AodGhpcy5sYXN0VHMpO1xuICB9XG5cbiAgcHJpdmF0ZSBpc1ZlcnRpY2FsQ2xhc2hMYXlvdXQoKTogYm9vbGVhbiB7XG4gICAgcmV0dXJuIHdpbmRvdy5tYXRjaE1lZGlhKCcobWF4LXdpZHRoOiA3NjhweCkgYW5kIChvcmllbnRhdGlvbjogcG9ydHJhaXQpLCAobWF4LXdpZHRoOiA1NDBweCknKS5tYXRjaGVzO1xuICB9XG5cbiAgcHJpdmF0ZSBpc01vYmlsZVRvdWNoSW5zcGVjdE1vZGUoKTogYm9vbGVhbiB7XG4gICAgcmV0dXJuIHdpbmRvdy5tYXRjaE1lZGlhKCcobWF4LXdpZHRoOiA3MjBweCksIChob3Zlcjogbm9uZSkgYW5kIChwb2ludGVyOiBjb2Fyc2UpJykubWF0Y2hlcztcbiAgfVxuXG4gIHByaXZhdGUgYmluZERvbSgpOiB2b2lkIHtcbiAgICB0aGlzLmVsU3RhZ2VUZXh0ID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ3N0YWdlLXRleHQnKSE7XG4gICAgdGhpcy5lbFNjb3JlVGV4dCA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdzY29yZS10ZXh0JykhO1xuICAgIHRoaXMuZWxQbGF5ZXJWZWhpY2xlUGxhdGUgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgncGxheWVyLXZlaGljbGUtcGxhdGUnKSE7XG4gICAgdGhpcy5lbEVuZW15VmVoaWNsZVBsYXRlID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2VuZW15LXZlaGljbGUtcGxhdGUnKSE7XG4gICAgdGhpcy5lbFBsYXllclZlaGljbGVMYWJlbCA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdwbGF5ZXItdmVoaWNsZS1sYWJlbCcpITtcbiAgICB0aGlzLmVsRW5lbXlWZWhpY2xlTGFiZWwgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnZW5lbXktdmVoaWNsZS1sYWJlbCcpITtcbiAgICB0aGlzLmVsUGxheWVyQm9hcmRTdWIgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgncGxheWVyLWJvYXJkLXN1YicpITtcbiAgICB0aGlzLmVsRW5lbXlCb2FyZFN1YiA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdlbmVteS1ib2FyZC1zdWInKSE7XG4gICAgdGhpcy5lbFBsYXllckhwQmFyID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ3BsYXllci1ocC1iYXInKSE7XG4gICAgdGhpcy5lbFBsYXllckhwVGV4dCA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdwbGF5ZXItaHAtdGV4dCcpITtcbiAgICB0aGlzLmVsRW5lbXlIcEJhciA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdlbmVteS1ocC1iYXInKSE7XG4gICAgdGhpcy5lbEVuZW15SHBUZXh0ID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2VuZW15LWhwLXRleHQnKSE7XG4gICAgdGhpcy5lbFR1cm5UZXh0ID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ3R1cm4tdGV4dCcpITtcbiAgICB0aGlzLmVsUGhhc2VQaWxsID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ3BoYXNlLXBpbGwnKSE7XG4gICAgdGhpcy5lbEJvYXJkc1JvdyA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdib2FyZHMtcm93JykhO1xuICAgIHRoaXMuZWxQbGF5ZXJHcmlkID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ3BsYXllci1ncmlkJykhO1xuICAgIHRoaXMuZWxFbmVteUdyaWQgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnZW5lbXktZ3JpZCcpITtcbiAgICB0aGlzLmVsUGxheWVyQ29tcGFzcyA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdwbGF5ZXItY29tcGFzcy13cmFwJykhO1xuICAgIHRoaXMuZWxFbmVteUNvbXBhc3MgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnZW5lbXktY29tcGFzcy13cmFwJykhO1xuICAgIHRoaXMuZWxWc0RpdmlkZXIgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgndnMtZGl2aWRlcicpITtcbiAgICB0aGlzLmVsRmFjaW5nQmFubmVyID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2ZhY2luZy1iYW5uZXInKSE7XG4gICAgdGhpcy5lbFZzRmFjaW5nQm94ID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ3ZzLWZhY2luZy1ib3gnKSE7XG4gICAgdGhpcy5lbFZzRmFjaW5nTGFiZWwgPSB0aGlzLmVsVnNGYWNpbmdCb3gucXVlcnlTZWxlY3RvcignLnZzLWZhY2luZy1sYWJlbCcpIGFzIEhUTUxFbGVtZW50O1xuICAgIHRoaXMuZWxWc0ZhY2luZ1ZhbHVlID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ3ZzLWZhY2luZy12YWx1ZScpITtcbiAgICB0aGlzLmVsTG9nUGFuZWwgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnYmF0dGxlLWxvZy1wYW5lbCcpITtcbiAgICB0aGlzLmVsTG9nTGlzdCA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdsb2ctbGlzdCcpITtcbiAgICB0aGlzLmVsQnRuSGVscE9wZW4gPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnYnRuLWhlbHAtb3BlbicpIGFzIEhUTUxCdXR0b25FbGVtZW50O1xuICAgIHRoaXMuZWxCdG5Mb2dUb2dnbGUgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnYnRuLWxvZy10b2dnbGUnKSBhcyBIVE1MQnV0dG9uRWxlbWVudDtcbiAgICB0aGlzLmVsQnRuQmdtVG9nZ2xlID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2J0bi1iZ20tdG9nZ2xlJykgYXMgSFRNTEJ1dHRvbkVsZW1lbnQ7XG4gICAgdGhpcy5lbEJ0blNlVG9nZ2xlID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2J0bi1zZS10b2dnbGUnKSBhcyBIVE1MQnV0dG9uRWxlbWVudDtcbiAgICB0aGlzLmVsTWFuYVBhbmVsID0gZG9jdW1lbnQucXVlcnlTZWxlY3RvcignLm1hbmEtcGFuZWwnKSBhcyBIVE1MRWxlbWVudDtcbiAgICB0aGlzLmVsTWFuYVRleHQgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnbWFuYS10ZXh0JykhO1xuICAgIHRoaXMuZWxNYW5hR2VtcyA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdtYW5hLWdlbXMnKSE7XG4gICAgdGhpcy5lbERlY2tQaWxlVGV4dCA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdkZWNrLXBpbGUtdGV4dCcpITtcbiAgICB0aGlzLmVsQnRuRGVja09wZW4gPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnYnRuLWRlY2stb3BlbicpIGFzIEhUTUxCdXR0b25FbGVtZW50O1xuICAgIHRoaXMuZWxIYW5kQ2FyZHMgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnaGFuZC1jYXJkcycpITtcbiAgICB0aGlzLmVsSHVkQm90dG9tID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2h1ZC1ib3R0b20nKSE7XG4gICAgdGhpcy5lbEJ0bkJhdHRsZSA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdidG4tYmF0dGxlJykgYXMgSFRNTEJ1dHRvbkVsZW1lbnQ7XG4gICAgdGhpcy5lbEluc3BlY3RCYXIgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnaW5zcGVjdC1iYXInKSE7XG5cbiAgICB0aGlzLmVsVGlwUG9wb3ZlciA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCd0aXAtcG9wb3ZlcicpITtcbiAgICB0aGlzLmVsVGlwUG9wb3ZlclRpdGxlID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ3RpcC1wb3BvdmVyLXRpdGxlJykhO1xuICAgIHRoaXMuZWxUaXBQb3BvdmVyQm9keSA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCd0aXAtcG9wb3Zlci1ib2R5JykhO1xuICAgIHRoaXMuZWxCdG5UaXBDbG9zZSA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdidG4tdGlwLWNsb3NlJykgYXMgSFRNTEJ1dHRvbkVsZW1lbnQ7XG5cbiAgICB0aGlzLmVsVGl0bGVPdmVybGF5ID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ3RpdGxlLW92ZXJsYXknKSE7XG4gICAgdGhpcy5lbFRpdGxlUmVjb3JkID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ3RpdGxlLXJlY29yZCcpITtcbiAgICB0aGlzLmVsRHJhZnRPdmVybGF5ID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2RyYWZ0LW92ZXJsYXknKSE7XG4gICAgdGhpcy5lbERyYWZ0RnJhbWUgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnZHJhZnQtZnJhbWUnKSE7XG4gICAgdGhpcy5lbERyYWZ0VGl0bGVUZXh0ID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2RyYWZ0LXRpdGxlLXRleHQnKSE7XG4gICAgdGhpcy5lbERyYWZ0U3RlcCA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdkcmFmdC1zdGVwJykhO1xuICAgIHRoaXMuZWxEcmFmdFN1YiA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdkcmFmdC1zdWInKSE7XG4gICAgdGhpcy5lbERyYWZ0U2VsZWN0ZWRWZWhpY2xlID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2RyYWZ0LXNlbGVjdGVkLXZlaGljbGUnKSE7XG4gICAgdGhpcy5lbERyYWZ0Q2hvaWNlcyA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdkcmFmdC1jaG9pY2VzJykhO1xuXG4gICAgdGhpcy5lbFJld2FyZE92ZXJsYXkgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgncmV3YXJkLW92ZXJsYXknKSE7XG4gICAgdGhpcy5lbFJld2FyZEJhZGdlID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ3Jld2FyZC1iYWRnZScpITtcbiAgICB0aGlzLmVsUmV3YXJkVGl0bGUgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgncmV3YXJkLXRpdGxlJykhO1xuICAgIHRoaXMuZWxSZXdhcmRTdW1tYXJ5U3RyaXAgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgncmV3YXJkLXN1bW1hcnktc3RyaXAnKSE7XG4gICAgdGhpcy5lbFJld2FyZEhlYWxCYW5uZXIgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgncmV3YXJkLWhlYWwtYmFubmVyJykhO1xuICAgIHRoaXMuZWxSZXdhcmRDaG9pY2VzID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ3Jld2FyZC1jaG9pY2VzJykhO1xuICAgIHRoaXMuZWxCdG5SZXdhcmREZWNrID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2J0bi1yZXdhcmQtZGVjaycpIGFzIEhUTUxCdXR0b25FbGVtZW50O1xuICAgIHRoaXMuZWxCdG5SZXdhcmRTa2lwID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2J0bi1yZXdhcmQtc2tpcCcpIGFzIEhUTUxCdXR0b25FbGVtZW50O1xuXG4gICAgdGhpcy5lbFJlc3VsdE92ZXJsYXkgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgncmVzdWx0LW92ZXJsYXknKSE7XG4gICAgdGhpcy5lbFJlc3VsdEJhZGdlID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ3Jlc3VsdC1iYWRnZScpITtcbiAgICB0aGlzLmVsUmVzdWx0VGl0bGUgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgncmVzdWx0LXRpdGxlJykhO1xuICAgIHRoaXMuZWxSZXN1bHREZXNjID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ3Jlc3VsdC1kZXNjJykhO1xuICAgIHRoaXMuZWxCdG5UYWJSZXBvcnQgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnYnRuLXRhYi1yZXBvcnQnKSBhcyBIVE1MQnV0dG9uRWxlbWVudDtcbiAgICB0aGlzLmVsQnRuVGFiTG9nID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2J0bi10YWItbG9nJykgYXMgSFRNTEJ1dHRvbkVsZW1lbnQ7XG4gICAgdGhpcy5lbFJlc3VsdFBhbmVsUmVwb3J0ID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ3Jlc3VsdC1wYW5lbC1yZXBvcnQnKSE7XG4gICAgdGhpcy5lbFJlc3VsdFBhbmVsTG9nID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ3Jlc3VsdC1wYW5lbC1sb2cnKSE7XG4gICAgdGhpcy5lbFJlc3VsdFJlcG9ydEJveCA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdyZXN1bHQtcmVwb3J0LWJveCcpITtcbiAgICB0aGlzLmVsUmVzdWx0TG9nTWV0YSA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdyZXN1bHQtbG9nLW1ldGEnKSE7XG4gICAgdGhpcy5lbFJlc3VsdExvZ0xpc3QgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgncmVzdWx0LWxvZy1saXN0JykhO1xuICAgIHRoaXMuZWxSZXN1bHRNaW5pQmFyID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ3Jlc3VsdC1taW5pLWJhcicpITtcbiAgICB0aGlzLmVsUmVzdWx0TWluaUxhYmVsID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ3Jlc3VsdC1taW5pLWxhYmVsJykhO1xuXG4gICAgdGhpcy5lbERpc21pc3NNb2RhbCA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdkaXNtaXNzLW1vZGFsJykhO1xuICAgIHRoaXMuZWxEaXNtaXNzVW5pdEluZm8gPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnZGlzbWlzcy11bml0LWluZm8nKSE7XG4gICAgdGhpcy5lbERpc21pc3NEZXNjID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2Rpc21pc3MtbW9kYWwtZGVzYycpITtcbiAgICB0aGlzLmVsRGlzbWlzc0hwUHJldmlldyA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdkaXNtaXNzLWhwLXByZXZpZXcnKSE7XG4gICAgdGhpcy5lbEJ0bkRpc21pc3NDb25maXJtID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2J0bi1kaXNtaXNzLWNvbmZpcm0nKSBhcyBIVE1MQnV0dG9uRWxlbWVudDtcbiAgICB0aGlzLmVsQnRuRGlzbWlzc0NhbmNlbCA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdidG4tZGlzbWlzcy1jYW5jZWwnKSBhcyBIVE1MQnV0dG9uRWxlbWVudDtcblxuICAgIHRoaXMuZWxSZXNldFNjb3JlTW9kYWwgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgncmVzZXQtc2NvcmUtbW9kYWwnKSE7XG4gICAgdGhpcy5lbEJ0blJlc2V0U2NvcmVDb25maXJtID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2J0bi1yZXNldC1zY29yZS1jb25maXJtJykgYXMgSFRNTEJ1dHRvbkVsZW1lbnQ7XG4gICAgdGhpcy5lbEJ0blJlc2V0U2NvcmVDYW5jZWwgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnYnRuLXJlc2V0LXNjb3JlLWNhbmNlbCcpIGFzIEhUTUxCdXR0b25FbGVtZW50O1xuXG4gICAgdGhpcy5lbFVuaXREZXRhaWxNb2RhbCA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCd1bml0LWRldGFpbC1tb2RhbCcpITtcbiAgICB0aGlzLmVsVW5pdERldGFpbEtpY2tlciA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCd1bml0LWRldGFpbC1raWNrZXInKSE7XG4gICAgdGhpcy5lbFVuaXREZXRhaWxUaXRsZSA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCd1bml0LWRldGFpbC10aXRsZScpITtcbiAgICB0aGlzLmVsVW5pdERldGFpbEJvZHkgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgndW5pdC1kZXRhaWwtYm9keScpITtcbiAgICB0aGlzLmVsVW5pdERldGFpbEFjdGlvbnMgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgndW5pdC1kZXRhaWwtYWN0aW9ucycpITtcbiAgICB0aGlzLmVsQnRuVW5pdERldGFpbENsb3NlID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2J0bi11bml0LWRldGFpbC1jbG9zZScpIGFzIEhUTUxCdXR0b25FbGVtZW50O1xuXG4gICAgdGhpcy5lbERlY2tNb2RhbCA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdkZWNrLW1vZGFsJykhO1xuICAgIHRoaXMuZWxEZWNrU3VtbWFyeVN0cmlwID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2RlY2stc3VtbWFyeS1zdHJpcCcpITtcbiAgICB0aGlzLmVsQnRuRGVja1RhYlBpbGUgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnYnRuLWRlY2stdGFiLXBpbGUnKSBhcyBIVE1MQnV0dG9uRWxlbWVudDtcbiAgICB0aGlzLmVsQnRuRGVja1RhYkZ1bGwgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnYnRuLWRlY2stdGFiLWZ1bGwnKSBhcyBIVE1MQnV0dG9uRWxlbWVudDtcbiAgICB0aGlzLmVsRGVja0NhcmRMaXN0ID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2RlY2stY2FyZC1saXN0JykhO1xuXG4gICAgdGhpcy5lbEhlbHBNb2RhbCA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdoZWxwLW1vZGFsJykhO1xuICAgIHRoaXMuZWxCdG5IZWxwVGFiS2V5d29yZHMgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnYnRuLWhlbHAtdGFiLWtleXdvcmRzJykgYXMgSFRNTEJ1dHRvbkVsZW1lbnQ7XG4gICAgdGhpcy5lbEJ0bkhlbHBUYWJSdWxlcyA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdidG4taGVscC10YWItcnVsZXMnKSBhcyBIVE1MQnV0dG9uRWxlbWVudDtcbiAgICB0aGlzLmVsQnRuSGVscFRhYlZlaGljbGVzID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2J0bi1oZWxwLXRhYi12ZWhpY2xlcycpIGFzIEhUTUxCdXR0b25FbGVtZW50O1xuICAgIHRoaXMuZWxIZWxwQm9keSA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdoZWxwLWJvZHknKSE7XG5cbiAgICB0aGlzLmVsUmFua2luZ05pY2tuYW1lSW5wdXQgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgncmFua2luZy1uaWNrbmFtZS1pbnB1dCcpIGFzIEhUTUxJbnB1dEVsZW1lbnQ7XG4gICAgdGhpcy5lbEJ0blN1Ym1pdFJhbmtpbmcgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnYnRuLXN1Ym1pdC1yYW5raW5nJykgYXMgSFRNTEJ1dHRvbkVsZW1lbnQ7XG4gICAgdGhpcy5lbEJ0blJlc3VsdFJhbmtpbmcgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnYnRuLXJlc3VsdC1yYW5raW5nJykgYXMgSFRNTEJ1dHRvbkVsZW1lbnQ7XG4gICAgdGhpcy5lbFJhbmtpbmdTdWJtaXRTdGF0dXMgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgncmFua2luZy1zdWJtaXQtc3RhdHVzJykhO1xuICAgIHRoaXMuZWxSYW5raW5nTW9kYWwgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgncmFua2luZy1tb2RhbCcpITtcbiAgICB0aGlzLmVsQnRuUmFua2luZ1JlZnJlc2ggPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnYnRuLXJhbmtpbmctcmVmcmVzaCcpIGFzIEhUTUxCdXR0b25FbGVtZW50O1xuICAgIHRoaXMuZWxSYW5raW5nTW9kYWxCb2R5ID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ3JhbmtpbmctbW9kYWwtYm9keScpITtcbiAgICB0aGlzLmVsUmFua2luZ05pY2tuYW1lSW5wdXQudmFsdWUgPSBsb2FkU2F2ZWROaWNrbmFtZSgpO1xuXG4gICAgdGhpcy5lbFR1dG9yaWFsTGF5ZXIgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgndHV0b3JpYWwtbGF5ZXInKSE7XG4gICAgdGhpcy5lbFR1dG9yaWFsQnViYmxlID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ3R1dG9yaWFsLWJ1YmJsZScpITtcbiAgICB0aGlzLmVsVHV0b3JpYWxTdGVwQmFkZ2UgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgndHV0b3JpYWwtc3RlcC1iYWRnZScpITtcbiAgICB0aGlzLmVsVHV0b3JpYWxUZXh0ID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ3R1dG9yaWFsLXRleHQnKSE7XG4gICAgdGhpcy5lbFR1dG9yaWFsQWN0aW9ucyA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCd0dXRvcmlhbC1hY3Rpb25zJykhO1xuICAgIHRoaXMuZWxCdG5UdXRvcmlhbE5leHQgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnYnRuLXR1dG9yaWFsLW5leHQnKSBhcyBIVE1MQnV0dG9uRWxlbWVudDtcbiAgICB0aGlzLmVsQnRuVHV0b3JpYWxTa2lwID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2J0bi10dXRvcmlhbC1za2lwJykgYXMgSFRNTEJ1dHRvbkVsZW1lbnQ7XG5cbiAgICB0aGlzLmVsU3RhZ2VFbmRCYXIgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnc3RhZ2UtZW5kLWJhcicpITtcbiAgICB0aGlzLmVsU3RhZ2VFbmRCYWRnZSA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdzdGFnZS1lbmQtYmFkZ2UnKSE7XG4gICAgdGhpcy5lbFN0YWdlRW5kVGV4dCA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdzdGFnZS1lbmQtdGV4dCcpITtcbiAgICB0aGlzLmVsQnRuVG9SZXN1bHQgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnYnRuLXRvLXJlc3VsdCcpIGFzIEhUTUxCdXR0b25FbGVtZW50O1xuXG4gICAgdGhpcy5lbEZsYXZvck92ZXJsYXkgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnZmxhdm9yLW92ZXJsYXknKSE7XG4gICAgdGhpcy5lbEZsYXZvclRleHQgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnZmxhdm9yLXRleHQnKSE7XG4gICAgdGhpcy5lbEJ0bkZsYXZvclByb2NlZWQgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnYnRuLWZsYXZvci1wcm9jZWVkJykgYXMgSFRNTEJ1dHRvbkVsZW1lbnQ7XG4gIH1cblxuICBwcml2YXRlIGJ1aWxkR3JpZHNEb20oKTogdm9pZCB7XG4gICAgdGhpcy5lbFBsYXllckdyaWQuaW5uZXJIVE1MID0gJyc7XG4gICAgdGhpcy5lbEVuZW15R3JpZC5pbm5lckhUTUwgPSAnJztcbiAgICB0aGlzLnBsYXllckNlbGxFbHMgPSBbXTtcbiAgICB0aGlzLmVuZW15Q2VsbEVscyA9IFtdO1xuXG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCA5OyBpKyspIHtcbiAgICAgIGNvbnN0IHBDZWxsID0gZG9jdW1lbnQuY3JlYXRlRWxlbWVudCgnZGl2Jyk7XG4gICAgICBwQ2VsbC5jbGFzc05hbWUgPSAnZ3JpZC1jZWxsJztcbiAgICAgIHBDZWxsLmRhdGFzZXQuY2VsbCA9IFN0cmluZyhpKTtcbiAgICAgIHBDZWxsLnNldEF0dHJpYnV0ZSgncm9sZScsICdncmlkY2VsbCcpO1xuICAgICAgcENlbGwuYWRkRXZlbnRMaXN0ZW5lcignY2xpY2snLCAoKSA9PiB0aGlzLm9uUGxheWVyQ2VsbENsaWNrKGkpKTtcbiAgICAgIHBDZWxsLmFkZEV2ZW50TGlzdGVuZXIoJ21vdXNlZW50ZXInLCAoKSA9PiB0aGlzLm9uQ2VsbEhvdmVyKCdwbGF5ZXInLCBpKSk7XG4gICAgICBwQ2VsbC5hZGRFdmVudExpc3RlbmVyKCdtb3VzZWxlYXZlJywgKCkgPT4gdGhpcy5vbkNlbGxIb3ZlcihudWxsLCBudWxsKSk7XG4gICAgICB0aGlzLmVsUGxheWVyR3JpZC5hcHBlbmRDaGlsZChwQ2VsbCk7XG4gICAgICB0aGlzLnBsYXllckNlbGxFbHMucHVzaChwQ2VsbCk7XG5cbiAgICAgIGNvbnN0IGVDZWxsID0gZG9jdW1lbnQuY3JlYXRlRWxlbWVudCgnZGl2Jyk7XG4gICAgICBlQ2VsbC5jbGFzc05hbWUgPSAnZ3JpZC1jZWxsJztcbiAgICAgIGVDZWxsLmRhdGFzZXQuY2VsbCA9IFN0cmluZyhpKTtcbiAgICAgIGVDZWxsLnNldEF0dHJpYnV0ZSgncm9sZScsICdncmlkY2VsbCcpO1xuICAgICAgZUNlbGwuYWRkRXZlbnRMaXN0ZW5lcignY2xpY2snLCAoKSA9PiB0aGlzLm9uRW5lbXlDZWxsQ2xpY2soaSkpO1xuICAgICAgZUNlbGwuYWRkRXZlbnRMaXN0ZW5lcignbW91c2VlbnRlcicsICgpID0+IHRoaXMub25DZWxsSG92ZXIoJ2VuZW15JywgaSkpO1xuICAgICAgZUNlbGwuYWRkRXZlbnRMaXN0ZW5lcignbW91c2VsZWF2ZScsICgpID0+IHRoaXMub25DZWxsSG92ZXIobnVsbCwgbnVsbCkpO1xuICAgICAgdGhpcy5lbEVuZW15R3JpZC5hcHBlbmRDaGlsZChlQ2VsbCk7XG4gICAgICB0aGlzLmVuZW15Q2VsbEVscy5wdXNoKGVDZWxsKTtcbiAgICB9XG4gIH1cblxuICBwcml2YXRlIGJpbmRFdmVudHMoKTogdm9pZCB7XG4gICAgY29uc3QgdW5sb2NrT25jZSA9ICgpID0+IHtcbiAgICAgIHNvdW5kLnVubG9jaygpO1xuICAgICAgd2luZG93LnJlbW92ZUV2ZW50TGlzdGVuZXIoJ3BvaW50ZXJkb3duJywgdW5sb2NrT25jZSk7XG4gICAgICB3aW5kb3cucmVtb3ZlRXZlbnRMaXN0ZW5lcigna2V5ZG93bicsIHVubG9ja09uY2UpO1xuICAgIH07XG4gICAgd2luZG93LmFkZEV2ZW50TGlzdGVuZXIoJ3BvaW50ZXJkb3duJywgdW5sb2NrT25jZSk7XG4gICAgd2luZG93LmFkZEV2ZW50TGlzdGVuZXIoJ2tleWRvd24nLCB1bmxvY2tPbmNlKTtcblxuICAgIHdpbmRvdy5hZGRFdmVudExpc3RlbmVyKCdyZXNpemUnLCAoKSA9PiB7XG4gICAgICB0aGlzLnZmeC5yZXNpemUoKTtcbiAgICAgIGlmICh0aGlzLmJvYXJkc0VuZ2FnZWQgJiYgdGhpcy5lbmdpbmUucGxheWVyRmFjaW5nICYmIHRoaXMuZW5naW5lLmVuZW15RmFjaW5nKSB7XG4gICAgICAgIGNvbnN0IHZlcnRpY2FsID0gdGhpcy5pc1ZlcnRpY2FsQ2xhc2hMYXlvdXQoKTtcbiAgICAgICAgY29uc3QgcFJvdCA9IGdldEJvYXJkUm90YXRpb25EZWcoJ3BsYXllcicsIHRoaXMuZW5naW5lLnBsYXllckZhY2luZywgdmVydGljYWwpO1xuICAgICAgICBjb25zdCBlUm90ID0gZ2V0Qm9hcmRSb3RhdGlvbkRlZygnZW5lbXknLCB0aGlzLmVuZ2luZS5lbmVteUZhY2luZywgdmVydGljYWwpO1xuICAgICAgICB0aGlzLnNldEJvYXJkUm90YXRpb24ocFJvdCwgZVJvdCwgdHJ1ZSk7XG4gICAgICB9XG4gICAgICB0aGlzLnN5bmNCb2FyZENlbnRlcnMoKTtcbiAgICAgIHRoaXMuaGlkZVRpcFBvcG92ZXIoKTtcbiAgICAgIHRoaXMudXBkYXRlVHV0b3JpYWxVSSgpO1xuICAgICAgdGhpcy5wb3NpdGlvbkluc3BlY3RCYXIoKTtcbiAgICB9KTtcblxuICAgIHRoaXMuZWxCdG5UdXRvcmlhbFNraXAuYWRkRXZlbnRMaXN0ZW5lcignY2xpY2snLCAoKSA9PiB7XG4gICAgICBzb3VuZC51bmxvY2soKTtcbiAgICAgIHNvdW5kLnBsYXlTZWxlY3QoKTtcbiAgICAgIHRoaXMuc2tpcFR1dG9yaWFsKCk7XG4gICAgfSk7XG5cbiAgICB0aGlzLmVsQnRuVHV0b3JpYWxOZXh0LmFkZEV2ZW50TGlzdGVuZXIoJ2NsaWNrJywgKCkgPT4ge1xuICAgICAgc291bmQudW5sb2NrKCk7XG4gICAgICBzb3VuZC5wbGF5U2VsZWN0KCk7XG4gICAgICB0aGlzLmFkdmFuY2VUdXRvcmlhbEJ5QnV0dG9uKCk7XG4gICAgfSk7XG5cbiAgICB0aGlzLmVsQnRuVG9SZXN1bHQuYWRkRXZlbnRMaXN0ZW5lcignY2xpY2snLCAoKSA9PiB7XG4gICAgICBzb3VuZC51bmxvY2soKTtcbiAgICAgIHRoaXMucHJvY2VlZFRvUmVzdWx0KCk7XG4gICAgfSk7XG5cbiAgICB0aGlzLmVsQnRuRmxhdm9yUHJvY2VlZC5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsICgpID0+IHtcbiAgICAgIHNvdW5kLnVubG9jaygpO1xuICAgICAgc291bmQucGxheVNlbGVjdCgpO1xuICAgICAgdGhpcy5kaXNtaXNzRmxhdm9yT3ZlcmxheSgpO1xuICAgIH0pO1xuXG4gICAgLy8gR2xvYmFsIGRlbGVnYXRlZCBLZXl3b3JkIFRpcHMgKGhvdmVyIG9uIG1vdXNlLCB0YXAvY2xpY2sgb24gdG91Y2ggJiBkZXNrdG9wKVxuICAgIGRvY3VtZW50LmFkZEV2ZW50TGlzdGVuZXIoJ3BvaW50ZXJvdmVyJywgKGUpID0+IHtcbiAgICAgIGlmIChlLnBvaW50ZXJUeXBlICE9PSAnbW91c2UnIHx8IHRoaXMudGlwUGlubmVkKSByZXR1cm47XG4gICAgICBjb25zdCB0YXJnZXQgPSAoZS50YXJnZXQgYXMgSFRNTEVsZW1lbnQgfCBudWxsKT8uY2xvc2VzdDxIVE1MRWxlbWVudD4oJ1tkYXRhLXRpcF0nKTtcbiAgICAgIGlmICh0YXJnZXQgJiYgdGFyZ2V0LmRhdGFzZXQudGlwKSB7XG4gICAgICAgIHRoaXMuc2hvd1RpcFBvcG92ZXIodGFyZ2V0LmRhdGFzZXQudGlwLCB0YXJnZXQsIGZhbHNlKTtcbiAgICAgIH1cbiAgICB9KTtcblxuICAgIGRvY3VtZW50LmFkZEV2ZW50TGlzdGVuZXIoJ3BvaW50ZXJvdXQnLCAoZSkgPT4ge1xuICAgICAgaWYgKGUucG9pbnRlclR5cGUgIT09ICdtb3VzZScgfHwgdGhpcy50aXBQaW5uZWQpIHJldHVybjtcbiAgICAgIGNvbnN0IHRhcmdldCA9IChlLnRhcmdldCBhcyBIVE1MRWxlbWVudCB8IG51bGwpPy5jbG9zZXN0PEhUTUxFbGVtZW50PignW2RhdGEtdGlwXScpO1xuICAgICAgaWYgKHRhcmdldCkge1xuICAgICAgICBjb25zdCByZWxhdGVkID0gZS5yZWxhdGVkVGFyZ2V0IGFzIEhUTUxFbGVtZW50IHwgbnVsbDtcbiAgICAgICAgaWYgKHJlbGF0ZWQgJiYgKHJlbGF0ZWQuY2xvc2VzdCgnW2RhdGEtdGlwXScpID09PSB0YXJnZXQgfHwgdGhpcy5lbFRpcFBvcG92ZXIuY29udGFpbnMocmVsYXRlZCkpKSB7XG4gICAgICAgICAgcmV0dXJuO1xuICAgICAgICB9XG4gICAgICAgIHRoaXMuaGlkZVRpcFBvcG92ZXIoKTtcbiAgICAgIH1cbiAgICB9KTtcblxuICAgIGRvY3VtZW50LmFkZEV2ZW50TGlzdGVuZXIoJ2NsaWNrJywgKGUpID0+IHtcbiAgICAgIGNvbnN0IHRhcmdldCA9IGUudGFyZ2V0IGFzIEhUTUxFbGVtZW50IHwgbnVsbDtcbiAgICAgIGlmICghdGFyZ2V0KSByZXR1cm47XG4gICAgICBpZiAodGhpcy5lbFRpcFBvcG92ZXIuY29udGFpbnModGFyZ2V0KSkgcmV0dXJuO1xuXG4gICAgICBjb25zdCB0aXBFbCA9IHRhcmdldC5jbG9zZXN0PEhUTUxFbGVtZW50PignW2RhdGEtdGlwXScpO1xuICAgICAgaWYgKHRpcEVsICYmIHRpcEVsLmRhdGFzZXQudGlwKSB7XG4gICAgICAgIC8vIFN0b3AgcHJvcGFnYXRpb24gc28gdGFwcGluZyBhIGtleXdvcmQgYmFkZ2UgaW5zaWRlIGEgY2FyZC9tb2RhbCBzaG93cyB0aGUgdGlwIGNsZWFubHlcbiAgICAgICAgZS5zdG9wUHJvcGFnYXRpb24oKTtcbiAgICAgICAgZS5wcmV2ZW50RGVmYXVsdCgpO1xuICAgICAgICBzb3VuZC5wbGF5U2VsZWN0KCk7XG4gICAgICAgIGlmICh0aGlzLnRpcFBpbm5lZCAmJiB0aGlzLmFjdGl2ZVRpcEtleSA9PT0gdGlwRWwuZGF0YXNldC50aXApIHtcbiAgICAgICAgICB0aGlzLmhpZGVUaXBQb3BvdmVyKCk7XG4gICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgdGhpcy5zaG93VGlwUG9wb3Zlcih0aXBFbC5kYXRhc2V0LnRpcCwgdGlwRWwsIHRydWUpO1xuICAgICAgICB9XG4gICAgICAgIHJldHVybjtcbiAgICAgIH1cblxuICAgICAgaWYgKHRoaXMuYWN0aXZlVGlwS2V5ICE9PSBudWxsKSB7XG4gICAgICAgIHRoaXMuaGlkZVRpcFBvcG92ZXIoKTtcbiAgICAgIH1cbiAgICB9LCB0cnVlKTtcblxuICAgIHRoaXMuZWxCdG5UaXBDbG9zZS5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsICgpID0+IHtcbiAgICAgIHRoaXMuaGlkZVRpcFBvcG92ZXIoKTtcbiAgICB9KTtcblxuICAgIC8vIFRpdGxlICYgZmxvdyBidXR0b25zXG4gICAgZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2J0bi1zdGFydC1xdWljaycpIS5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsICgpID0+IHtcbiAgICAgIHNvdW5kLnVubG9jaygpO1xuICAgICAgc291bmQucGxheVNlbGVjdCgpO1xuICAgICAgdGhpcy5zdGFydFF1aWNrQmF0dGxlKCk7XG4gICAgfSk7XG5cbiAgICBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnYnRuLXN0YXJ0LWRyYWZ0JykhLmFkZEV2ZW50TGlzdGVuZXIoJ2NsaWNrJywgKCkgPT4ge1xuICAgICAgc291bmQudW5sb2NrKCk7XG4gICAgICBzb3VuZC5wbGF5U2VsZWN0KCk7XG4gICAgICB0aGlzLnN0YXJ0RHJhZnRNb2RlKCk7XG4gICAgfSk7XG5cbiAgICBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnYnRuLXRpdGxlLWhlbHAnKSEuYWRkRXZlbnRMaXN0ZW5lcignY2xpY2snLCAoKSA9PiB7XG4gICAgICBzb3VuZC51bmxvY2soKTtcbiAgICAgIHNvdW5kLnBsYXlTZWxlY3QoKTtcbiAgICAgIHRoaXMub3BlbkhlbHBNb2RhbCgna2V5d29yZHMnKTtcbiAgICB9KTtcblxuICAgIGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdidG4tdGl0bGUtcmFua2luZycpIS5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsICgpID0+IHtcbiAgICAgIHNvdW5kLnVubG9jaygpO1xuICAgICAgc291bmQucGxheVNlbGVjdCgpO1xuICAgICAgdGhpcy5vcGVuUmFua2luZ01vZGFsKCk7XG4gICAgfSk7XG5cbiAgICBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnYnRuLXNjb3JlLXJlc2V0JykhLmFkZEV2ZW50TGlzdGVuZXIoJ2NsaWNrJywgKCkgPT4ge1xuICAgICAgc291bmQudW5sb2NrKCk7XG4gICAgICBzb3VuZC5wbGF5U2VsZWN0KCk7XG4gICAgICB0aGlzLm9wZW5SZXNldFNjb3JlTW9kYWwoKTtcbiAgICB9KTtcblxuICAgIHRoaXMuZWxCdG5SZXNldFNjb3JlQ29uZmlybS5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsICgpID0+IHtcbiAgICAgIHNvdW5kLnVubG9jaygpO1xuICAgICAgc291bmQucGxheVNlbGVjdCgpO1xuICAgICAgdGhpcy5jbG9zZVJlc2V0U2NvcmVNb2RhbCgpO1xuICAgICAgdm9pZCB0aGlzLnJlc2V0QWxsU3RhdHMoKTtcbiAgICB9KTtcblxuICAgIHRoaXMuZWxCdG5SZXNldFNjb3JlQ2FuY2VsLmFkZEV2ZW50TGlzdGVuZXIoJ2NsaWNrJywgKCkgPT4ge1xuICAgICAgc291bmQucGxheVNlbGVjdCgpO1xuICAgICAgdGhpcy5jbG9zZVJlc2V0U2NvcmVNb2RhbCgpO1xuICAgIH0pO1xuXG4gICAgdGhpcy5lbFJlc2V0U2NvcmVNb2RhbC5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsIChlKSA9PiB7XG4gICAgICBpZiAoZS50YXJnZXQgPT09IHRoaXMuZWxSZXNldFNjb3JlTW9kYWwpIHtcbiAgICAgICAgdGhpcy5jbG9zZVJlc2V0U2NvcmVNb2RhbCgpO1xuICAgICAgfVxuICAgIH0pO1xuXG4gICAgZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2J0bi1yZXBsYXknKSEuYWRkRXZlbnRMaXN0ZW5lcignY2xpY2snLCAoKSA9PiB7XG4gICAgICBzb3VuZC51bmxvY2soKTtcbiAgICAgIHNvdW5kLnBsYXlTZWxlY3QoKTtcbiAgICAgIHRoaXMuc3RhcnRRdWlja0JhdHRsZSgpO1xuICAgIH0pO1xuXG4gICAgZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2J0bi1taW5pLXJlcGxheScpIS5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsICgpID0+IHtcbiAgICAgIHNvdW5kLnVubG9jaygpO1xuICAgICAgc291bmQucGxheVNlbGVjdCgpO1xuICAgICAgdGhpcy5zdGFydFF1aWNrQmF0dGxlKCk7XG4gICAgfSk7XG5cbiAgICBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnYnRuLXRvLWRyYWZ0JykhLmFkZEV2ZW50TGlzdGVuZXIoJ2NsaWNrJywgKCkgPT4ge1xuICAgICAgc291bmQudW5sb2NrKCk7XG4gICAgICBzb3VuZC5wbGF5U2VsZWN0KCk7XG4gICAgICB0aGlzLnN0YXJ0RHJhZnRNb2RlKCk7XG4gICAgfSk7XG5cbiAgICB0aGlzLmVsQnRuUmV3YXJkRGVjay5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsICgpID0+IHtcbiAgICAgIHNvdW5kLnVubG9jaygpO1xuICAgICAgc291bmQucGxheVNlbGVjdCgpO1xuICAgICAgdGhpcy5vcGVuRGVja01vZGFsKCdmdWxsJyk7XG4gICAgfSk7XG5cbiAgICB0aGlzLmVsQnRuUmV3YXJkU2tpcC5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsICgpID0+IHtcbiAgICAgIHNvdW5kLnVubG9jaygpO1xuICAgICAgc291bmQucGxheVNlbGVjdCgpO1xuICAgICAgdGhpcy5waWNrUmV3YXJkQ2FyZChudWxsKTtcbiAgICB9KTtcblxuICAgIHRoaXMuZWxCdG5UYWJSZXBvcnQuYWRkRXZlbnRMaXN0ZW5lcignY2xpY2snLCAoKSA9PiB7XG4gICAgICBzb3VuZC5wbGF5U2VsZWN0KCk7XG4gICAgICB0aGlzLnJlc3VsdFRhYiA9ICdyZXBvcnQnO1xuICAgICAgdGhpcy5hcHBseVJlc3VsdFZpZXdTdGF0ZSgpO1xuICAgIH0pO1xuXG4gICAgdGhpcy5lbEJ0blRhYkxvZy5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsICgpID0+IHtcbiAgICAgIHNvdW5kLnBsYXlTZWxlY3QoKTtcbiAgICAgIHRoaXMucmVzdWx0VGFiID0gJ2xvZyc7XG4gICAgICB0aGlzLmFwcGx5UmVzdWx0Vmlld1N0YXRlKCk7XG4gICAgfSk7XG5cbiAgICBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnYnRuLXJlc3VsdC1taW5pbWl6ZScpIS5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsICgpID0+IHtcbiAgICAgIHNvdW5kLnBsYXlTZWxlY3QoKTtcbiAgICAgIHRoaXMucmVzdWx0TWluaW1pemVkID0gdHJ1ZTtcbiAgICAgIGlmICghdGhpcy5sb2dFbmFibGVkKSB7XG4gICAgICAgIHRoaXMuc2V0TG9nRW5hYmxlZCh0cnVlKTtcbiAgICAgIH1cbiAgICAgIHRoaXMuYXBwbHlSZXN1bHRWaWV3U3RhdGUoKTtcbiAgICB9KTtcblxuICAgIGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdidG4tcmVzdWx0LXJlc3RvcmUnKSEuYWRkRXZlbnRMaXN0ZW5lcignY2xpY2snLCAoKSA9PiB7XG4gICAgICBzb3VuZC5wbGF5U2VsZWN0KCk7XG4gICAgICB0aGlzLnJlc3VsdE1pbmltaXplZCA9IGZhbHNlO1xuICAgICAgdGhpcy5hcHBseVJlc3VsdFZpZXdTdGF0ZSgpO1xuICAgIH0pO1xuXG4gICAgLy8gRGlzbWlzcyBtb2RhbFxuICAgIHRoaXMuZWxCdG5EaXNtaXNzQ29uZmlybS5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsICgpID0+IHtcbiAgICAgIHNvdW5kLnVubG9jaygpO1xuICAgICAgaWYgKHRoaXMucGVuZGluZ0Rpc21pc3NDZWxsICE9PSBudWxsKSB7XG4gICAgICAgIGNvbnN0IGNlbGwgPSB0aGlzLnBlbmRpbmdEaXNtaXNzQ2VsbDtcbiAgICAgICAgdGhpcy5jbG9zZURpc21pc3NNb2RhbCgpO1xuICAgICAgICB0aGlzLmRpc21pc3NVbml0KGNlbGwpO1xuICAgICAgfVxuICAgIH0pO1xuXG4gICAgdGhpcy5lbEJ0bkRpc21pc3NDYW5jZWwuYWRkRXZlbnRMaXN0ZW5lcignY2xpY2snLCAoKSA9PiB7XG4gICAgICBzb3VuZC5wbGF5U2VsZWN0KCk7XG4gICAgICB0aGlzLmNsb3NlRGlzbWlzc01vZGFsKCk7XG4gICAgfSk7XG5cbiAgICB0aGlzLmVsRGlzbWlzc01vZGFsLmFkZEV2ZW50TGlzdGVuZXIoJ2NsaWNrJywgKGUpID0+IHtcbiAgICAgIGlmIChlLnRhcmdldCA9PT0gdGhpcy5lbERpc21pc3NNb2RhbCkge1xuICAgICAgICB0aGlzLmNsb3NlRGlzbWlzc01vZGFsKCk7XG4gICAgICB9XG4gICAgfSk7XG5cbiAgICAvLyBNb2JpbGUgdW5pdCBkZXRhaWwgbW9kYWxcbiAgICB0aGlzLmVsQnRuVW5pdERldGFpbENsb3NlLmFkZEV2ZW50TGlzdGVuZXIoJ2NsaWNrJywgKCkgPT4ge1xuICAgICAgc291bmQucGxheVNlbGVjdCgpO1xuICAgICAgdGhpcy5jbG9zZVVuaXREZXRhaWxNb2RhbCgpO1xuICAgIH0pO1xuXG4gICAgdGhpcy5lbFVuaXREZXRhaWxNb2RhbC5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsIChlKSA9PiB7XG4gICAgICBpZiAoZS50YXJnZXQgPT09IHRoaXMuZWxVbml0RGV0YWlsTW9kYWwpIHtcbiAgICAgICAgdGhpcy5jbG9zZVVuaXREZXRhaWxNb2RhbCgpO1xuICAgICAgfVxuICAgIH0pO1xuXG4gICAgLy8gRGVjayBtb2RhbFxuICAgIHRoaXMuZWxCdG5EZWNrT3Blbi5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsICgpID0+IHtcbiAgICAgIHNvdW5kLnVubG9jaygpO1xuICAgICAgc291bmQucGxheVNlbGVjdCgpO1xuICAgICAgdGhpcy5vcGVuRGVja01vZGFsKCdwaWxlJyk7XG4gICAgfSk7XG5cbiAgICBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnYnRuLWRlY2stY2xvc2UnKSEuYWRkRXZlbnRMaXN0ZW5lcignY2xpY2snLCAoKSA9PiB7XG4gICAgICBzb3VuZC5wbGF5U2VsZWN0KCk7XG4gICAgICB0aGlzLmNsb3NlRGVja01vZGFsKCk7XG4gICAgfSk7XG5cbiAgICB0aGlzLmVsRGVja01vZGFsLmFkZEV2ZW50TGlzdGVuZXIoJ2NsaWNrJywgKGUpID0+IHtcbiAgICAgIGlmIChlLnRhcmdldCA9PT0gdGhpcy5lbERlY2tNb2RhbCkge1xuICAgICAgICB0aGlzLmNsb3NlRGVja01vZGFsKCk7XG4gICAgICB9XG4gICAgfSk7XG5cbiAgICB0aGlzLmVsQnRuRGVja1RhYlBpbGUuYWRkRXZlbnRMaXN0ZW5lcignY2xpY2snLCAoKSA9PiB7XG4gICAgICBzb3VuZC5wbGF5U2VsZWN0KCk7XG4gICAgICB0aGlzLmRlY2tNb2RhbFRhYiA9ICdwaWxlJztcbiAgICAgIHRoaXMucmVuZGVyRGVja01vZGFsKCk7XG4gICAgfSk7XG5cbiAgICB0aGlzLmVsQnRuRGVja1RhYkZ1bGwuYWRkRXZlbnRMaXN0ZW5lcignY2xpY2snLCAoKSA9PiB7XG4gICAgICBzb3VuZC5wbGF5U2VsZWN0KCk7XG4gICAgICB0aGlzLmRlY2tNb2RhbFRhYiA9ICdmdWxsJztcbiAgICAgIHRoaXMucmVuZGVyRGVja01vZGFsKCk7XG4gICAgfSk7XG5cbiAgICAvLyBIZWxwIG1vZGFsXG4gICAgdGhpcy5lbEJ0bkhlbHBPcGVuLmFkZEV2ZW50TGlzdGVuZXIoJ2NsaWNrJywgKCkgPT4ge1xuICAgICAgc291bmQudW5sb2NrKCk7XG4gICAgICBzb3VuZC5wbGF5U2VsZWN0KCk7XG4gICAgICB0aGlzLm9wZW5IZWxwTW9kYWwoJ2tleXdvcmRzJyk7XG4gICAgfSk7XG5cbiAgICBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnYnRuLWhlbHAtY2xvc2UnKSEuYWRkRXZlbnRMaXN0ZW5lcignY2xpY2snLCAoKSA9PiB7XG4gICAgICBzb3VuZC5wbGF5U2VsZWN0KCk7XG4gICAgICB0aGlzLmNsb3NlSGVscE1vZGFsKCk7XG4gICAgfSk7XG5cbiAgICB0aGlzLmVsSGVscE1vZGFsLmFkZEV2ZW50TGlzdGVuZXIoJ2NsaWNrJywgKGUpID0+IHtcbiAgICAgIGlmIChlLnRhcmdldCA9PT0gdGhpcy5lbEhlbHBNb2RhbCkge1xuICAgICAgICB0aGlzLmNsb3NlSGVscE1vZGFsKCk7XG4gICAgICB9XG4gICAgfSk7XG5cbiAgICB0aGlzLmVsQnRuSGVscFRhYktleXdvcmRzLmFkZEV2ZW50TGlzdGVuZXIoJ2NsaWNrJywgKCkgPT4ge1xuICAgICAgc291bmQucGxheVNlbGVjdCgpO1xuICAgICAgdGhpcy5oZWxwTW9kYWxUYWIgPSAna2V5d29yZHMnO1xuICAgICAgdGhpcy5yZW5kZXJIZWxwTW9kYWwoKTtcbiAgICB9KTtcblxuICAgIHRoaXMuZWxCdG5IZWxwVGFiUnVsZXMuYWRkRXZlbnRMaXN0ZW5lcignY2xpY2snLCAoKSA9PiB7XG4gICAgICBzb3VuZC5wbGF5U2VsZWN0KCk7XG4gICAgICB0aGlzLmhlbHBNb2RhbFRhYiA9ICdydWxlcyc7XG4gICAgICB0aGlzLnJlbmRlckhlbHBNb2RhbCgpO1xuICAgIH0pO1xuXG4gICAgdGhpcy5lbEJ0bkhlbHBUYWJWZWhpY2xlcy5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsICgpID0+IHtcbiAgICAgIHNvdW5kLnBsYXlTZWxlY3QoKTtcbiAgICAgIHRoaXMuaGVscE1vZGFsVGFiID0gJ3ZlaGljbGVzJztcbiAgICAgIHRoaXMucmVuZGVySGVscE1vZGFsKCk7XG4gICAgfSk7XG5cbiAgICAvLyBPbmxpbmUgcmFua2luZyBtb2RhbCAmIHJlc3VsdCBzdWJtaXNzaW9uXG4gICAgdGhpcy5lbEJ0blJlc3VsdFJhbmtpbmcuYWRkRXZlbnRMaXN0ZW5lcignY2xpY2snLCAoKSA9PiB7XG4gICAgICBzb3VuZC51bmxvY2soKTtcbiAgICAgIHNvdW5kLnBsYXlTZWxlY3QoKTtcbiAgICAgIHRoaXMub3BlblJhbmtpbmdNb2RhbCgpO1xuICAgIH0pO1xuXG4gICAgdGhpcy5lbEJ0blN1Ym1pdFJhbmtpbmcuYWRkRXZlbnRMaXN0ZW5lcignY2xpY2snLCAoKSA9PiB7XG4gICAgICBzb3VuZC51bmxvY2soKTtcbiAgICAgIHNvdW5kLnBsYXlTZWxlY3QoKTtcbiAgICAgIHZvaWQgdGhpcy5zdWJtaXRDdXJyZW50UnVuUmFua2luZygpO1xuICAgIH0pO1xuXG4gICAgdGhpcy5lbFJhbmtpbmdOaWNrbmFtZUlucHV0LmFkZEV2ZW50TGlzdGVuZXIoJ2lucHV0JywgKCkgPT4ge1xuICAgICAgc2F2ZU5pY2tuYW1lKHRoaXMuZWxSYW5raW5nTmlja25hbWVJbnB1dC52YWx1ZSk7XG4gICAgfSk7XG5cbiAgICB0aGlzLmVsUmFua2luZ05pY2tuYW1lSW5wdXQuYWRkRXZlbnRMaXN0ZW5lcigna2V5ZG93bicsIChlKSA9PiB7XG4gICAgICBpZiAoZS5rZXkgPT09ICdFbnRlcicgJiYgIXRoaXMuZWxCdG5TdWJtaXRSYW5raW5nLmRpc2FibGVkKSB7XG4gICAgICAgIGUucHJldmVudERlZmF1bHQoKTtcbiAgICAgICAgc291bmQudW5sb2NrKCk7XG4gICAgICAgIHNvdW5kLnBsYXlTZWxlY3QoKTtcbiAgICAgICAgdm9pZCB0aGlzLnN1Ym1pdEN1cnJlbnRSdW5SYW5raW5nKCk7XG4gICAgICB9XG4gICAgfSk7XG5cbiAgICBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnYnRuLXJhbmtpbmctY2xvc2UnKSEuYWRkRXZlbnRMaXN0ZW5lcignY2xpY2snLCAoKSA9PiB7XG4gICAgICBzb3VuZC5wbGF5U2VsZWN0KCk7XG4gICAgICB0aGlzLmNsb3NlUmFua2luZ01vZGFsKCk7XG4gICAgfSk7XG5cbiAgICB0aGlzLmVsQnRuUmFua2luZ1JlZnJlc2guYWRkRXZlbnRMaXN0ZW5lcignY2xpY2snLCAoKSA9PiB7XG4gICAgICBzb3VuZC51bmxvY2soKTtcbiAgICAgIHNvdW5kLnBsYXlTZWxlY3QoKTtcbiAgICAgIHZvaWQgdGhpcy5yZWZyZXNoUmFua2luZ01vZGFsKCk7XG4gICAgfSk7XG5cbiAgICB0aGlzLmVsUmFua2luZ01vZGFsLmFkZEV2ZW50TGlzdGVuZXIoJ2NsaWNrJywgKGUpID0+IHtcbiAgICAgIGlmIChlLnRhcmdldCA9PT0gdGhpcy5lbFJhbmtpbmdNb2RhbCkge1xuICAgICAgICB0aGlzLmNsb3NlUmFua2luZ01vZGFsKCk7XG4gICAgICB9XG4gICAgfSk7XG5cbiAgICAvLyBCYXR0bGUgJiB1dGlsaXR5IGJ1dHRvbnNcbiAgICB0aGlzLmVsQnRuQmF0dGxlLmFkZEV2ZW50TGlzdGVuZXIoJ2NsaWNrJywgKCkgPT4ge1xuICAgICAgc291bmQudW5sb2NrKCk7XG4gICAgICB0aGlzLnN0YXJ0QmF0dGxlUGhhc2UoKTtcbiAgICB9KTtcblxuICAgIHRoaXMuZWxCdG5Mb2dUb2dnbGUuYWRkRXZlbnRMaXN0ZW5lcignY2xpY2snLCAoKSA9PiB7XG4gICAgICBzb3VuZC51bmxvY2soKTtcbiAgICAgIHNvdW5kLnBsYXlTZWxlY3QoKTtcbiAgICAgIHRoaXMudG9nZ2xlTG9nKCk7XG4gICAgfSk7XG5cbiAgICBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnYnRuLWxvZy1jbG9zZScpIS5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsICgpID0+IHtcbiAgICAgIHNvdW5kLnVubG9jaygpO1xuICAgICAgc291bmQucGxheVNlbGVjdCgpO1xuICAgICAgdGhpcy5zZXRMb2dFbmFibGVkKGZhbHNlKTtcbiAgICB9KTtcblxuICAgIHRoaXMuZWxCdG5CZ21Ub2dnbGUuYWRkRXZlbnRMaXN0ZW5lcignY2xpY2snLCAoKSA9PiB7XG4gICAgICBzb3VuZC51bmxvY2soKTtcbiAgICAgIHRoaXMudG9nZ2xlQmdtKCk7XG4gICAgICBzb3VuZC5wbGF5U2VsZWN0KCk7XG4gICAgfSk7XG5cbiAgICB0aGlzLmVsQnRuU2VUb2dnbGUuYWRkRXZlbnRMaXN0ZW5lcignY2xpY2snLCAoKSA9PiB7XG4gICAgICBzb3VuZC51bmxvY2soKTtcbiAgICAgIGNvbnN0IGVuYWJsZWQgPSB0aGlzLnRvZ2dsZVNlKCk7XG4gICAgICBpZiAoZW5hYmxlZCkgc291bmQucGxheVNlbGVjdCgpO1xuICAgIH0pO1xuXG4gICAgd2luZG93LmFkZEV2ZW50TGlzdGVuZXIoJ2tleWRvd24nLCAoZSkgPT4ge1xuICAgICAgY29uc3QgYWN0aXZlRWwgPSBkb2N1bWVudC5hY3RpdmVFbGVtZW50IGFzIEhUTUxFbGVtZW50IHwgbnVsbDtcbiAgICAgIGlmIChhY3RpdmVFbCAmJiAoYWN0aXZlRWwudGFnTmFtZSA9PT0gJ0lOUFVUJyB8fCBhY3RpdmVFbC50YWdOYW1lID09PSAnVEVYVEFSRUEnKSkge1xuICAgICAgICBpZiAoZS5rZXkgPT09ICdFc2NhcGUnKSB7XG4gICAgICAgICAgYWN0aXZlRWwuYmx1cigpO1xuICAgICAgICB9XG4gICAgICAgIHJldHVybjtcbiAgICAgIH1cblxuICAgICAgaWYgKHRoaXMuZmxhdm9yT3ZlcmxheU9wZW4pIHtcbiAgICAgICAgaWYgKGUua2V5ID09PSAnRW50ZXInIHx8IGUua2V5ID09PSAnICcgfHwgZS5rZXkgPT09ICdFc2NhcGUnKSB7XG4gICAgICAgICAgZS5wcmV2ZW50RGVmYXVsdCgpO1xuICAgICAgICAgIHNvdW5kLnVubG9jaygpO1xuICAgICAgICAgIHNvdW5kLnBsYXlTZWxlY3QoKTtcbiAgICAgICAgICB0aGlzLmRpc21pc3NGbGF2b3JPdmVybGF5KCk7XG4gICAgICAgIH1cbiAgICAgICAgcmV0dXJuO1xuICAgICAgfVxuICAgICAgaWYgKGUua2V5ID09PSAnRXNjYXBlJykge1xuICAgICAgICBpZiAodGhpcy5hY3RpdmVUaXBLZXkgIT09IG51bGwpIHtcbiAgICAgICAgICB0aGlzLmhpZGVUaXBQb3BvdmVyKCk7XG4gICAgICAgICAgcmV0dXJuO1xuICAgICAgICB9XG4gICAgICAgIGlmICh0aGlzLnJhbmtpbmdNb2RhbE9wZW4pIHtcbiAgICAgICAgICB0aGlzLmNsb3NlUmFua2luZ01vZGFsKCk7XG4gICAgICAgICAgcmV0dXJuO1xuICAgICAgICB9XG4gICAgICAgIGlmICh0aGlzLnJlc2V0U2NvcmVNb2RhbE9wZW4pIHtcbiAgICAgICAgICB0aGlzLmNsb3NlUmVzZXRTY29yZU1vZGFsKCk7XG4gICAgICAgICAgcmV0dXJuO1xuICAgICAgICB9XG4gICAgICAgIGlmICh0aGlzLmhlbHBNb2RhbE9wZW4pIHtcbiAgICAgICAgICB0aGlzLmNsb3NlSGVscE1vZGFsKCk7XG4gICAgICAgICAgcmV0dXJuO1xuICAgICAgICB9XG4gICAgICAgIGlmICh0aGlzLmRlY2tNb2RhbE9wZW4pIHtcbiAgICAgICAgICB0aGlzLmNsb3NlRGVja01vZGFsKCk7XG4gICAgICAgICAgcmV0dXJuO1xuICAgICAgICB9XG4gICAgICAgIGlmICh0aGlzLnVuaXREZXRhaWxUYXJnZXQgIT09IG51bGwpIHtcbiAgICAgICAgICB0aGlzLmNsb3NlVW5pdERldGFpbE1vZGFsKCk7XG4gICAgICAgICAgcmV0dXJuO1xuICAgICAgICB9XG4gICAgICAgIGlmICh0aGlzLnBlbmRpbmdEaXNtaXNzQ2VsbCAhPT0gbnVsbCkge1xuICAgICAgICAgIHRoaXMuY2xvc2VEaXNtaXNzTW9kYWwoKTtcbiAgICAgICAgICByZXR1cm47XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICAgIGlmIChcbiAgICAgICAgdGhpcy5yYW5raW5nTW9kYWxPcGVuIHx8XG4gICAgICAgIHRoaXMucmVzZXRTY29yZU1vZGFsT3BlbiB8fFxuICAgICAgICB0aGlzLnBlbmRpbmdEaXNtaXNzQ2VsbCAhPT0gbnVsbCB8fFxuICAgICAgICB0aGlzLnVuaXREZXRhaWxUYXJnZXQgIT09IG51bGwgfHxcbiAgICAgICAgdGhpcy5kZWNrTW9kYWxPcGVuIHx8XG4gICAgICAgIHRoaXMuaGVscE1vZGFsT3BlblxuICAgICAgKSB7XG4gICAgICAgIHJldHVybjtcbiAgICAgIH1cblxuICAgICAgaWYgKHRoaXMuZW5naW5lLmlzV2FpdGluZ0ZvclJlc3VsdCgpICYmIChlLmtleSA9PT0gJ0VudGVyJyB8fCBlLmtleSA9PT0gJyAnKSkge1xuICAgICAgICBlLnByZXZlbnREZWZhdWx0KCk7XG4gICAgICAgIHNvdW5kLnVubG9jaygpO1xuICAgICAgICB0aGlzLnByb2NlZWRUb1Jlc3VsdCgpO1xuICAgICAgICByZXR1cm47XG4gICAgICB9XG5cbiAgICAgIGlmIChlLmtleSA9PT0gJz8nIHx8IGUua2V5ID09PSAnLycpIHtcbiAgICAgICAgdGhpcy5vcGVuSGVscE1vZGFsKCdrZXl3b3JkcycpO1xuICAgICAgICByZXR1cm47XG4gICAgICB9XG4gICAgICBpZiAoZS5rZXkgPT09ICdiJyB8fCBlLmtleSA9PT0gJ0InKSB7XG4gICAgICAgIHNvdW5kLnVubG9jaygpO1xuICAgICAgICB0aGlzLnRvZ2dsZUJnbSgpO1xuICAgICAgICByZXR1cm47XG4gICAgICB9XG4gICAgICBpZiAoZS5rZXkgPT09ICdtJyB8fCBlLmtleSA9PT0gJ00nKSB7XG4gICAgICAgIHNvdW5kLnVubG9jaygpO1xuICAgICAgICB0aGlzLnRvZ2dsZVNlKCk7XG4gICAgICAgIHJldHVybjtcbiAgICAgIH1cbiAgICAgIGlmICh0aGlzLmVuZ2luZS5zY3JlZW4gIT09ICdwbGF5aW5nJykgcmV0dXJuO1xuICAgICAgaWYgKGUua2V5ID49ICcxJyAmJiBlLmtleSA8PSAnNScpIHtcbiAgICAgICAgY29uc3QgaWR4ID0gTnVtYmVyKGUua2V5KSAtIDE7XG4gICAgICAgIGlmIChpZHggPCB0aGlzLmVuZ2luZS5oYW5kLmxlbmd0aCkge1xuICAgICAgICAgIHRoaXMub25IYW5kQ2FyZENsaWNrKGlkeCk7XG4gICAgICAgIH1cbiAgICAgIH0gZWxzZSBpZiAoZS5rZXkgPT09ICdBcnJvd1JpZ2h0JyAmJiB0aGlzLmVuZ2luZS5waGFzZSA9PT0gJ2RlcGxveScpIHtcbiAgICAgICAgaWYgKHRoaXMuZW5naW5lLmhhbmQubGVuZ3RoID4gMCkge1xuICAgICAgICAgIGNvbnN0IG5leHQgPVxuICAgICAgICAgICAgdGhpcy5lbmdpbmUuc2VsZWN0ZWRIYW5kSW5kZXggPT09IG51bGxcbiAgICAgICAgICAgICAgPyAwXG4gICAgICAgICAgICAgIDogKHRoaXMuZW5naW5lLnNlbGVjdGVkSGFuZEluZGV4ICsgMSkgJSB0aGlzLmVuZ2luZS5oYW5kLmxlbmd0aDtcbiAgICAgICAgICB0aGlzLm9uSGFuZENhcmRDbGljayhuZXh0KTtcbiAgICAgICAgfVxuICAgICAgfSBlbHNlIGlmIChlLmtleSA9PT0gJ0Fycm93TGVmdCcgJiYgdGhpcy5lbmdpbmUucGhhc2UgPT09ICdkZXBsb3knKSB7XG4gICAgICAgIGlmICh0aGlzLmVuZ2luZS5oYW5kLmxlbmd0aCA+IDApIHtcbiAgICAgICAgICBjb25zdCBwcmV2ID1cbiAgICAgICAgICAgIHRoaXMuZW5naW5lLnNlbGVjdGVkSGFuZEluZGV4ID09PSBudWxsXG4gICAgICAgICAgICAgID8gdGhpcy5lbmdpbmUuaGFuZC5sZW5ndGggLSAxXG4gICAgICAgICAgICAgIDogKHRoaXMuZW5naW5lLnNlbGVjdGVkSGFuZEluZGV4IC0gMSArIHRoaXMuZW5naW5lLmhhbmQubGVuZ3RoKSAlIHRoaXMuZW5naW5lLmhhbmQubGVuZ3RoO1xuICAgICAgICAgIHRoaXMub25IYW5kQ2FyZENsaWNrKHByZXYpO1xuICAgICAgICB9XG4gICAgICB9IGVsc2UgaWYgKChlLmtleSA9PT0gJyAnIHx8IGUua2V5ID09PSAnRW50ZXInKSAmJiB0aGlzLmVuZ2luZS5waGFzZSA9PT0gJ2RlcGxveScpIHtcbiAgICAgICAgZS5wcmV2ZW50RGVmYXVsdCgpO1xuICAgICAgICB0aGlzLnN0YXJ0QmF0dGxlUGhhc2UoKTtcbiAgICAgIH0gZWxzZSBpZiAoZS5rZXkgPT09ICdsJyB8fCBlLmtleSA9PT0gJ0wnKSB7XG4gICAgICAgIHRoaXMudG9nZ2xlTG9nKCk7XG4gICAgICB9IGVsc2UgaWYgKGUua2V5ID09PSAnZCcgfHwgZS5rZXkgPT09ICdEJykge1xuICAgICAgICB0aGlzLm9wZW5EZWNrTW9kYWwoJ3BpbGUnKTtcbiAgICAgIH1cbiAgICB9KTtcbiAgfVxuXG4gIC8vID09PT09PT09PT09PT09PT09PT09IFRJUFMgUE9QT1ZFUiA9PT09PT09PT09PT09PT09PT09PVxuICBwcml2YXRlIHNob3dUaXBQb3BvdmVyKHRpcEtleTogc3RyaW5nLCBhbmNob3JFbDogSFRNTEVsZW1lbnQsIHBpbm5lZDogYm9vbGVhbik6IHZvaWQge1xuICAgIGNvbnN0IGRlZiA9IGdldFRpcERlZih0aXBLZXkpO1xuICAgIGlmICghZGVmKSByZXR1cm47XG4gICAgdGhpcy5hY3RpdmVUaXBLZXkgPSB0aXBLZXk7XG4gICAgdGhpcy50aXBQaW5uZWQgPSBwaW5uZWQ7XG5cbiAgICB0aGlzLmVsVGlwUG9wb3ZlclRpdGxlLnRleHRDb250ZW50ID0gYCR7ZGVmLmljb259ICR7ZGVmLmxhYmVsfWA7XG4gICAgdGhpcy5lbFRpcFBvcG92ZXJCb2R5LnRleHRDb250ZW50ID0gZGVmLmRldGFpbERlc2M7XG4gICAgdGhpcy5lbFRpcFBvcG92ZXIuY2xhc3NMaXN0LnJlbW92ZSgnaGlkZGVuJyk7XG5cbiAgICBjb25zdCBhbmNob3IgPSBhbmNob3JFbC5nZXRCb3VuZGluZ0NsaWVudFJlY3QoKTtcbiAgICBjb25zdCBwb3BSZWN0ID0gdGhpcy5lbFRpcFBvcG92ZXIuZ2V0Qm91bmRpbmdDbGllbnRSZWN0KCk7XG4gICAgY29uc3QgcGFkID0gMTA7XG5cbiAgICBsZXQgbGVmdCA9IGFuY2hvci5sZWZ0ICsgYW5jaG9yLndpZHRoIC8gMiAtIHBvcFJlY3Qud2lkdGggLyAyO1xuICAgIGxlZnQgPSBNYXRoLm1heChwYWQsIE1hdGgubWluKHdpbmRvdy5pbm5lcldpZHRoIC0gcG9wUmVjdC53aWR0aCAtIHBhZCwgbGVmdCkpO1xuXG4gICAgbGV0IHRvcCA9IGFuY2hvci50b3AgLSBwb3BSZWN0LmhlaWdodCAtIDEwO1xuICAgIGlmICh0b3AgPCBwYWQpIHtcbiAgICAgIHRvcCA9IGFuY2hvci5ib3R0b20gKyAxMDtcbiAgICB9XG4gICAgaWYgKHRvcCArIHBvcFJlY3QuaGVpZ2h0ID4gd2luZG93LmlubmVySGVpZ2h0IC0gcGFkKSB7XG4gICAgICB0b3AgPSBNYXRoLm1heChwYWQsIHdpbmRvdy5pbm5lckhlaWdodCAtIHBvcFJlY3QuaGVpZ2h0IC0gcGFkKTtcbiAgICB9XG5cbiAgICB0aGlzLmVsVGlwUG9wb3Zlci5zdHlsZS5sZWZ0ID0gYCR7TWF0aC5yb3VuZChsZWZ0KX1weGA7XG4gICAgdGhpcy5lbFRpcFBvcG92ZXIuc3R5bGUudG9wID0gYCR7TWF0aC5yb3VuZCh0b3ApfXB4YDtcbiAgfVxuXG4gIHByaXZhdGUgaGlkZVRpcFBvcG92ZXIoKTogdm9pZCB7XG4gICAgdGhpcy5hY3RpdmVUaXBLZXkgPSBudWxsO1xuICAgIHRoaXMudGlwUGlubmVkID0gZmFsc2U7XG4gICAgaWYgKHRoaXMuZWxUaXBQb3BvdmVyKSB7XG4gICAgICB0aGlzLmVsVGlwUG9wb3Zlci5jbGFzc0xpc3QuYWRkKCdoaWRkZW4nKTtcbiAgICB9XG4gIH1cblxuICAvLyA9PT09PT09PT09PT09PT09PT09PSBERUNLIFZJRVdFUiBNT0RBTCA9PT09PT09PT09PT09PT09PT09PVxuICBwdWJsaWMgb3BlbkRlY2tNb2RhbChkZWZhdWx0VGFiOiAncGlsZScgfCAnZnVsbCcgPSAncGlsZScpOiB2b2lkIHtcbiAgICB0aGlzLmhpZGVUaXBQb3BvdmVyKCk7XG4gICAgdGhpcy5kZWNrTW9kYWxPcGVuID0gdHJ1ZTtcbiAgICB0aGlzLmRlY2tNb2RhbFRhYiA9IGRlZmF1bHRUYWI7XG4gICAgdGhpcy5lbERlY2tNb2RhbC5jbGFzc0xpc3QucmVtb3ZlKCdoaWRkZW4nKTtcbiAgICB0aGlzLnJlbmRlckRlY2tNb2RhbCgpO1xuICAgIHRoaXMudXBkYXRlVHV0b3JpYWxVSSgpO1xuICB9XG5cbiAgcHJpdmF0ZSBjbG9zZURlY2tNb2RhbCgpOiB2b2lkIHtcbiAgICB0aGlzLmRlY2tNb2RhbE9wZW4gPSBmYWxzZTtcbiAgICB0aGlzLmhpZGVUaXBQb3BvdmVyKCk7XG4gICAgaWYgKHRoaXMuZWxEZWNrTW9kYWwpIHtcbiAgICAgIHRoaXMuZWxEZWNrTW9kYWwuY2xhc3NMaXN0LmFkZCgnaGlkZGVuJyk7XG4gICAgfVxuICAgIHRoaXMudXBkYXRlVHV0b3JpYWxVSSgpO1xuICB9XG5cbiAgcHJpdmF0ZSByZW5kZXJEZWNrTW9kYWwoKTogdm9pZCB7XG4gICAgY29uc3QgcmVtYWluaW5nQ291bnQgPSB0aGlzLmVuZ2luZS5nZXREZWNrUmVtYWluaW5nQ291bnQoKTtcbiAgICBjb25zdCB0b3RhbENvdW50ID0gdGhpcy5lbmdpbmUuZ2V0RGVja1RvdGFsQ291bnQoKTtcbiAgICBjb25zdCBpc1BpbGUgPSB0aGlzLmRlY2tNb2RhbFRhYiA9PT0gJ3BpbGUnO1xuXG4gICAgdGhpcy5lbEJ0bkRlY2tUYWJQaWxlLnRleHRDb250ZW50ID0gYFx1NkI4Qlx1MzA4QVx1NUM3MVx1NjcyRFx1RkYwOCR7cmVtYWluaW5nQ291bnR9XHU2NzlBXHVGRjA5YDtcbiAgICB0aGlzLmVsQnRuRGVja1RhYkZ1bGwudGV4dENvbnRlbnQgPSBgXHUzMEM3XHUzMEMzXHUzMEFEXHU1MTY4XHU0RjUzXHVGRjA4JHt0b3RhbENvdW50fVx1Njc5QVx1RkYwOWA7XG4gICAgdGhpcy5lbEJ0bkRlY2tUYWJQaWxlLmNsYXNzTGlzdC50b2dnbGUoJ2FjdGl2ZScsIGlzUGlsZSk7XG4gICAgdGhpcy5lbEJ0bkRlY2tUYWJQaWxlLnNldEF0dHJpYnV0ZSgnYXJpYS1zZWxlY3RlZCcsIFN0cmluZyhpc1BpbGUpKTtcbiAgICB0aGlzLmVsQnRuRGVja1RhYkZ1bGwuY2xhc3NMaXN0LnRvZ2dsZSgnYWN0aXZlJywgIWlzUGlsZSk7XG4gICAgdGhpcy5lbEJ0bkRlY2tUYWJGdWxsLnNldEF0dHJpYnV0ZSgnYXJpYS1zZWxlY3RlZCcsIFN0cmluZyghaXNQaWxlKSk7XG5cbiAgICBjb25zdCBzb3VyY2VMaXN0ID0gaXNQaWxlID8gdGhpcy5lbmdpbmUuZGVjayA6IHRoaXMuZW5naW5lLnJ1bkRlY2s7XG4gICAgY29uc3QgYWlyQ291bnQgPSBzb3VyY2VMaXN0LmZpbHRlcigoYykgPT4gYy5hdHRyaWJ1dGUgPT09ICdhaXInKS5sZW5ndGg7XG4gICAgY29uc3QgZ3JvdW5kQ291bnQgPSBzb3VyY2VMaXN0Lmxlbmd0aCAtIGFpckNvdW50O1xuICAgIGNvbnN0IGhpZ2hDb3VudCA9IHNvdXJjZUxpc3QuZmlsdGVyKChjKSA9PiBjLmNvc3QgPj0gNikubGVuZ3RoO1xuXG4gICAgdGhpcy5lbERlY2tTdW1tYXJ5U3RyaXAuaW5uZXJIVE1MID0gYFxuICAgICAgPHNwYW4gY2xhc3M9XCJkZWNrLXN0YXQtY2hpcFwiPlx1NUM3MVx1NjcyRCA8c3Ryb25nPiR7cmVtYWluaW5nQ291bnR9PC9zdHJvbmc+IC8gXHU3RENGXHU2NTcwIDxzdHJvbmc+JHt0b3RhbENvdW50fTwvc3Ryb25nPlx1Njc5QTwvc3Bhbj5cbiAgICAgIDxzcGFuIGNsYXNzPVwiZGVjay1zdGF0LWNoaXBcIj5cdTI1QjJcdTU3MzBcdTRFMEEgPHN0cm9uZz4ke2dyb3VuZENvdW50fTwvc3Ryb25nPiAvIFx1MjcyN1x1N0E3QVx1NEUyRCA8c3Ryb25nPiR7YWlyQ291bnR9PC9zdHJvbmc+PC9zcGFuPlxuICAgICAgPHNwYW4gY2xhc3M9XCJkZWNrLXN0YXQtY2hpcFwiPlx1MjYwNVx1OUFEOFx1RkY3QVx1RkY3RFx1RkY4NCg2XHUzMDFDOCkgPHN0cm9uZz4ke2hpZ2hDb3VudH08L3N0cm9uZz5cdTY3OUE8L3NwYW4+XG4gICAgYDtcblxuICAgIC8vIEdyb3VwIGNhcmRzIGJ5IGlkIGFuZCBzb3J0IGJ5IGVmZmVjdGl2ZSBjb3N0IGFzY2VuZGluZ1xuICAgIGNvbnN0IGdyb3VwZWQgPSBuZXcgTWFwPHN0cmluZywgeyBkZWY6IENhcmREZWY7IGNvdW50OiBudW1iZXIgfT4oKTtcbiAgICBmb3IgKGNvbnN0IGMgb2Ygc291cmNlTGlzdCkge1xuICAgICAgY29uc3QgZXhpc3RpbmcgPSBncm91cGVkLmdldChjLmlkKTtcbiAgICAgIGlmIChleGlzdGluZykgZXhpc3RpbmcuY291bnQgKz0gMTtcbiAgICAgIGVsc2UgZ3JvdXBlZC5zZXQoYy5pZCwgeyBkZWY6IGMsIGNvdW50OiAxIH0pO1xuICAgIH1cblxuICAgIGNvbnN0IHNvcnRlZCA9IEFycmF5LmZyb20oZ3JvdXBlZC52YWx1ZXMoKSkuc29ydCgoYSwgYikgPT4ge1xuICAgICAgY29uc3QgY2EgPSB0aGlzLmVuZ2luZS5nZXRFZmZlY3RpdmVDYXJkQ29zdChhLmRlZiwgJ3BsYXllcicpO1xuICAgICAgY29uc3QgY2IgPSB0aGlzLmVuZ2luZS5nZXRFZmZlY3RpdmVDYXJkQ29zdChiLmRlZiwgJ3BsYXllcicpO1xuICAgICAgaWYgKGNhICE9PSBjYikgcmV0dXJuIGNhIC0gY2I7XG4gICAgICByZXR1cm4gYS5kZWYubmFtZS5sb2NhbGVDb21wYXJlKGIuZGVmLm5hbWUsICdqYScpO1xuICAgIH0pO1xuXG4gICAgaWYgKHNvcnRlZC5sZW5ndGggPT09IDApIHtcbiAgICAgIHRoaXMuZWxEZWNrQ2FyZExpc3QuaW5uZXJIVE1MID1cbiAgICAgICAgJzxkaXYgY2xhc3M9XCJkZWNrLWVtcHR5LW1zZ1wiPlx1NzNGRVx1NTcyOFx1MzA2RVx1NkI4Qlx1MzA4QVx1NUM3MVx1NjcyRFx1MzA2RjBcdTY3OUFcdTMwNjdcdTMwNTlcdUZGMDhcdTZCMjFcdTU2REVcdTMwQzlcdTMwRURcdTMwRkNcdTY2NDJcdTMwNkJcdTMwQzdcdTMwQzNcdTMwQURcdTUxNjhcdTRGNTNcdTMwNENcdTgxRUFcdTUyRDVcdTMwRUFcdTMwQjdcdTMwRTNcdTMwQzNcdTMwRDVcdTMwRUJcdTMwNTVcdTMwOENcdTMwN0VcdTMwNTlcdUZGMDk8L2Rpdj4nO1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIGNvbnN0IHZlaCA9IHRoaXMuZW5naW5lLnBsYXllclZlaGljbGVEZWY7XG4gICAgdGhpcy5lbERlY2tDYXJkTGlzdC5pbm5lckhUTUwgPSBzb3J0ZWRcbiAgICAgIC5tYXAoKHsgZGVmOiBjLCBjb3VudCB9KSA9PiB7XG4gICAgICAgIGNvbnN0IGVmZkNvc3QgPSBnZXRFZmZlY3RpdmVDYXJkQ29zdEZvclZlaGljbGUoYywgdmVoKTtcbiAgICAgICAgY29uc3QgZWZmQXQgPSBnZXRFZmZlY3RpdmVDYXJkQXRGb3JWZWhpY2xlKGMsIHZlaCk7XG4gICAgICAgIGNvbnN0IGNvc3RDbGFzcyA9IGVmZkNvc3QgPCBjLmNvc3QgPyAnIGNvc3QtcmVkdWNlZCcgOiAnJztcbiAgICAgICAgY29uc3QgYXRDbGFzcyA9IGVmZkF0ID4gYy5hdCA/ICcgYnVmZmVkJyA6IGVmZkF0IDwgYy5hdCA/ICcgZGVidWZmZWQnIDogJyc7XG4gICAgICAgIGNvbnN0IHRyYWl0cyA9IGdldENhcmRUcmFpdEJhZGdlcyhjKTtcbiAgICAgICAgY29uc3QgdHJhaXRIdG1sID0gdHJhaXRzXG4gICAgICAgICAgLm1hcChcbiAgICAgICAgICAgICh0KSA9PlxuICAgICAgICAgICAgICBgPHNwYW4gY2xhc3M9XCJjYXJkLXRyYWl0LXBpbGwgdGlwLWJhZGdlICR7dC5jc3NDbGFzcyA/PyAnJ31cIiBkYXRhLXRpcD1cIiR7dC50aXBLZXl9XCI+JHt0LnRleHR9PC9zcGFuPmBcbiAgICAgICAgICApXG4gICAgICAgICAgLmpvaW4oJycpO1xuICAgICAgICByZXR1cm4gYFxuICAgICAgICAgIDxkaXYgY2xhc3M9XCJkZWNrLWNhcmQtcm93IHR5cGUtJHtjLmF0dGFja1R5cGV9JHtjLmNvc3QgPj0gNiA/ICcgY29zdC1sZWdlbmQnIDogJyd9XCI+XG4gICAgICAgICAgICA8ZGl2IGNsYXNzPVwiZGVjay1yb3ctbGVmdFwiPlxuICAgICAgICAgICAgICA8c3BhbiBjbGFzcz1cImNhcmQtY29zdC1nZW0ke2MuY29zdCA+PSA2ID8gJyBjb3N0LWdlbS1sZWdlbmQnIDogJyd9JHtjb3N0Q2xhc3N9XCI+JHtlZmZDb3N0fTwvc3Bhbj5cbiAgICAgICAgICAgICAgPGRpdiBjbGFzcz1cImRlY2stcm93LWljb24gdHlwZS0ke2MuYXR0YWNrVHlwZX1cIj4ke3JlbmRlckNhcmRTdmdJY29uKGMuaWNvbil9PC9kaXY+XG4gICAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJkZWNrLXJvdy1pbmZvXCI+XG4gICAgICAgICAgICAgICAgPGRpdiBjbGFzcz1cImRlY2stcm93LW5hbWUtbGluZVwiPlxuICAgICAgICAgICAgICAgICAgPHN0cm9uZyBjbGFzcz1cImRlY2stcm93LW5hbWVcIj4ke2MubmFtZX08L3N0cm9uZz5cbiAgICAgICAgICAgICAgICAgIDxzcGFuIGNsYXNzPVwiZGVjay1yb3ctY291bnRcIj5cdTAwRDcke2NvdW50fTwvc3Bhbj5cbiAgICAgICAgICAgICAgICA8L2Rpdj5cbiAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzPVwiZGVjay1yb3ctYmFkZ2VzXCI+XG4gICAgICAgICAgICAgICAgICA8c3BhbiBjbGFzcz1cImNhcmQtYXR0ci1waWxsIHBpbGwtYXR0ci0ke2MuYXR0cmlidXRlfSB0aXAtYmFkZ2VcIiBkYXRhLXRpcD1cIiR7Yy5hdHRyaWJ1dGV9XCI+JHtBVFRSSUJVVEVfSUNPTltjLmF0dHJpYnV0ZV19JHtBVFRSSUJVVEVfTEFCRUxbYy5hdHRyaWJ1dGVdfTwvc3Bhbj5cbiAgICAgICAgICAgICAgICAgIDxzcGFuIGNsYXNzPVwiY2FyZC10eXBlLXBpbGwgcGlsbC10eXBlLSR7Yy5hdHRhY2tUeXBlfSB0aXAtYmFkZ2VcIiBkYXRhLXRpcD1cIiR7Yy5hdHRhY2tUeXBlfVwiPiR7QVRUQUNLX1RZUEVfSUNPTltjLmF0dGFja1R5cGVdfSR7QVRUQUNLX1RZUEVfTEFCRUxbYy5hdHRhY2tUeXBlXX08L3NwYW4+XG4gICAgICAgICAgICAgICAgICA8c3BhbiBjbGFzcz1cImNhcmQtcmFuZ2UtcGlsbCB0aXAtYmFkZ2VcIiBkYXRhLXRpcD1cIiR7Yy5hdHRhY2tSYW5nZX1cIj4ke0FUVEFDS19SQU5HRV9MQUJFTFtjLmF0dGFja1JhbmdlXX08L3NwYW4+XG4gICAgICAgICAgICAgICAgICAke3RyYWl0SHRtbH1cbiAgICAgICAgICAgICAgICA8L2Rpdj5cbiAgICAgICAgICAgICAgPC9kaXY+XG4gICAgICAgICAgICA8L2Rpdj5cbiAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJkZWNrLXJvdy1zdGF0c1wiPlxuICAgICAgICAgICAgICA8c3BhbiBjbGFzcz1cImNhcmQtc3RhdC1ib3ggc3RhdC1hdCR7YXRDbGFzc31cIj5BVCAke2VmZkF0fTwvc3Bhbj5cbiAgICAgICAgICAgICAgPHNwYW4gY2xhc3M9XCJjYXJkLXN0YXQtYm94IHN0YXQtaHBcIj5IUCAke2MuaHB9PC9zcGFuPlxuICAgICAgICAgICAgPC9kaXY+XG4gICAgICAgICAgPC9kaXY+XG4gICAgICAgIGA7XG4gICAgICB9KVxuICAgICAgLmpvaW4oJycpO1xuICB9XG5cbiAgLy8gPT09PT09PT09PT09PT09PT09PT0gSEVMUCBNT0RBTCAoPykgPT09PT09PT09PT09PT09PT09PT1cbiAgcHVibGljIG9wZW5IZWxwTW9kYWwoZGVmYXVsdFRhYjogJ2tleXdvcmRzJyB8ICdydWxlcycgfCAndmVoaWNsZXMnID0gJ2tleXdvcmRzJyk6IHZvaWQge1xuICAgIHRoaXMuaGlkZVRpcFBvcG92ZXIoKTtcbiAgICB0aGlzLmhlbHBNb2RhbE9wZW4gPSB0cnVlO1xuICAgIHRoaXMuaGVscE1vZGFsVGFiID0gZGVmYXVsdFRhYjtcbiAgICB0aGlzLmVsSGVscE1vZGFsLmNsYXNzTGlzdC5yZW1vdmUoJ2hpZGRlbicpO1xuICAgIHRoaXMucmVuZGVySGVscE1vZGFsKCk7XG4gICAgdGhpcy51cGRhdGVUdXRvcmlhbFVJKCk7XG4gIH1cblxuICBwcml2YXRlIGNsb3NlSGVscE1vZGFsKCk6IHZvaWQge1xuICAgIHRoaXMuaGVscE1vZGFsT3BlbiA9IGZhbHNlO1xuICAgIHRoaXMuaGlkZVRpcFBvcG92ZXIoKTtcbiAgICBpZiAodGhpcy5lbEhlbHBNb2RhbCkge1xuICAgICAgdGhpcy5lbEhlbHBNb2RhbC5jbGFzc0xpc3QuYWRkKCdoaWRkZW4nKTtcbiAgICB9XG4gICAgdGhpcy51cGRhdGVUdXRvcmlhbFVJKCk7XG4gIH1cblxuICBwcml2YXRlIHJlbmRlckhlbHBNb2RhbCgpOiB2b2lkIHtcbiAgICB0aGlzLmVsQnRuSGVscFRhYktleXdvcmRzLmNsYXNzTGlzdC50b2dnbGUoJ2FjdGl2ZScsIHRoaXMuaGVscE1vZGFsVGFiID09PSAna2V5d29yZHMnKTtcbiAgICB0aGlzLmVsQnRuSGVscFRhYktleXdvcmRzLnNldEF0dHJpYnV0ZSgnYXJpYS1zZWxlY3RlZCcsIFN0cmluZyh0aGlzLmhlbHBNb2RhbFRhYiA9PT0gJ2tleXdvcmRzJykpO1xuICAgIHRoaXMuZWxCdG5IZWxwVGFiUnVsZXMuY2xhc3NMaXN0LnRvZ2dsZSgnYWN0aXZlJywgdGhpcy5oZWxwTW9kYWxUYWIgPT09ICdydWxlcycpO1xuICAgIHRoaXMuZWxCdG5IZWxwVGFiUnVsZXMuc2V0QXR0cmlidXRlKCdhcmlhLXNlbGVjdGVkJywgU3RyaW5nKHRoaXMuaGVscE1vZGFsVGFiID09PSAncnVsZXMnKSk7XG4gICAgdGhpcy5lbEJ0bkhlbHBUYWJWZWhpY2xlcy5jbGFzc0xpc3QudG9nZ2xlKCdhY3RpdmUnLCB0aGlzLmhlbHBNb2RhbFRhYiA9PT0gJ3ZlaGljbGVzJyk7XG4gICAgdGhpcy5lbEJ0bkhlbHBUYWJWZWhpY2xlcy5zZXRBdHRyaWJ1dGUoJ2FyaWEtc2VsZWN0ZWQnLCBTdHJpbmcodGhpcy5oZWxwTW9kYWxUYWIgPT09ICd2ZWhpY2xlcycpKTtcblxuICAgIGlmICh0aGlzLmhlbHBNb2RhbFRhYiA9PT0gJ2tleXdvcmRzJykge1xuICAgICAgY29uc3Qga3dIdG1sID0gS0VZV09SRF9USVBfTElTVC5tYXAoXG4gICAgICAgIChrKSA9PiBgXG4gICAgICAgICAgPGRpdiBjbGFzcz1cImhlbHAta3ctY2FyZFwiPlxuICAgICAgICAgICAgPGRpdiBjbGFzcz1cImhlbHAta3ctaGVhZFwiPlxuICAgICAgICAgICAgICA8c3BhbiBjbGFzcz1cImhlbHAta3ctYmFkZ2UgY2F0LSR7ay5jYXRlZ29yeX1cIj4ke2suaWNvbn0gJHtrLmxhYmVsfTwvc3Bhbj5cbiAgICAgICAgICAgICAgPHNwYW4gY2xhc3M9XCJoZWxwLWt3LXNob3J0XCI+JHtrLnNob3J0RGVzY308L3NwYW4+XG4gICAgICAgICAgICA8L2Rpdj5cbiAgICAgICAgICAgIDxwIGNsYXNzPVwiaGVscC1rdy1kZXNjXCI+JHtrLmRldGFpbERlc2N9PC9wPlxuICAgICAgICAgIDwvZGl2PlxuICAgICAgICBgXG4gICAgICApLmpvaW4oJycpO1xuICAgICAgdGhpcy5lbEhlbHBCb2R5LmlubmVySFRNTCA9IGBcbiAgICAgICAgPHAgY2xhc3M9XCJoZWxwLWludHJvXCI+XHUzMEIyXHUzMEZDXHUzMEUwXHU0RTJEXHUzMDZFXHUzMEFEXHUzMEZDXHUzMEVGXHUzMEZDXHUzMEM5XHUzMDg0XHU1QzVFXHU2MDI3XHUzMEQwXHUzMEMzXHUzMEI4XHUzMDkyXHUzMEJGXHUzMEMzXHUzMEQ3XHVGRjA4UENcdTMwNjdcdTMwNkZcdTMwREJcdTMwRDBcdTMwRkNcdUZGMDlcdTMwNTlcdTMwOEJcdTMwNjhcdTMwMDFcdTMwNDRcdTMwNjRcdTMwNjdcdTMwODJcdTUyQjlcdTY3OUNUaXBzXHUzMDkyXHU3OEJBXHU4QThEXHUzMDY3XHUzMDREXHUzMDdFXHUzMDU5XHUzMDAyPC9wPlxuICAgICAgICA8ZGl2IGNsYXNzPVwiaGVscC1rdy1ncmlkXCI+JHtrd0h0bWx9PC9kaXY+XG4gICAgICBgO1xuICAgIH0gZWxzZSBpZiAodGhpcy5oZWxwTW9kYWxUYWIgPT09ICdydWxlcycpIHtcbiAgICAgIHRoaXMuZWxIZWxwQm9keS5pbm5lckhUTUwgPSBgXG4gICAgICAgIDxkaXYgY2xhc3M9XCJoZWxwLXJ1bGVzLWxpc3RcIj5cbiAgICAgICAgICA8ZGl2IGNsYXNzPVwiaGVscC1ydWxlLWJsb2NrXCI+XG4gICAgICAgICAgICA8aDM+MS4gM1x1MDBENzNcdTc2RTRcdTk3NjJcdTMwNkVcdTU2REVcdThFRTJcdTMwNjhcdTMwRTlcdTMwRjNcdTMwQzBcdTMwRTBcdTRFQTRcdTYyMjZcdTk3NjI8L2gzPlxuICAgICAgICAgICAgPHA+XHUzMDBDXHUzMEQwXHUzMEM4XHUzMEVCXHU5NThCXHU1OUNCXHUzMDBEXHUzMDkyXHU2MkJDXHUzMDU5XHUzMDY4XHUzMDAxXHU4MUVBXHU4RUNEXHUzMEZCXHU2NTc1XHU4RUNEXHUzMDVEXHUzMDhDXHUzMDVFXHUzMDhDXHUzMDY3XHUzMDBDXHU1MzE3XHUzMEZCXHU2NzcxXHUzMEZCXHU1MzU3XHUzMEZCXHU4OTdGXHUzMDBEXHUzMDRCXHUzMDg5XHU0RUE0XHU2MjI2XHU5NzYyXHUzMDRDXHUzMEU5XHUzMEYzXHUzMEMwXHUzMEUwXHUzMDZCMVx1OTc2Mlx1OTA3OFx1MzA3MFx1MzA4Q1x1MzAwMVx1NEUyMVx1NzZFNFx1OTc2Mlx1MzA0Q1x1NTZERVx1OEVFMlx1MzA1N1x1MzA2Nlx1NkI2M1x1OTc2Mlx1NUJGRVx1NUNEOVx1MzA1N1x1MzA3RVx1MzA1OVx1MzAwMlx1OTA3OFx1MzA3MFx1MzA4Q1x1MzA1RjNcdTMwREVcdTMwQjlcdTMwNkVcdTMwRTZcdTMwQ0JcdTMwQzNcdTMwQzhcdTU0MENcdTU4RUJcdTMwNENcdTZGQzBcdTdBODFcdTMwNTdcdTMwN0VcdTMwNTlcdTMwMDI8L3A+XG4gICAgICAgICAgPC9kaXY+XG4gICAgICAgICAgPGRpdiBjbGFzcz1cImhlbHAtcnVsZS1ibG9ja1wiPlxuICAgICAgICAgICAgPGgzPjIuIFx1ODlEMlx1MzBERVx1MzBCOVx1MzA2Rlx1MzAwQzJcdTk3NjJcdTUxN0NcdTRFRkJcdTMwMERcdTMwNkVcdTg5ODFcdTYyNDA8L2gzPlxuICAgICAgICAgICAgPHA+XHU1NkRCXHU5Njg1XHVGRjA4XHU1MzE3XHU4OTdGXHUzMEZCXHU1MzE3XHU2NzcxXHUzMEZCXHU1MzU3XHU4OTdGXHUzMEZCXHU1MzU3XHU2NzcxXHVGRjA5XHUzMDZCXHU5MTREXHU3RjZFXHUzMDU3XHUzMDVGXHUzMEU2XHUzMENCXHUzMEMzXHUzMEM4XHUzMDZGXHUzMDAxXHU5NkEzXHU2M0E1XHUzMDU5XHUzMDhCMlx1MzA2NFx1MzA2RVx1NEVBNFx1NjIyNlx1OTc2Mlx1MzA2OVx1MzA2MVx1MzA4OVx1MzA0Q1x1OTA3OFx1MzA3MFx1MzA4Q1x1MzA2Nlx1MzA4Mlx1NjIyNlx1OTVEOFx1MzA2Qlx1NTNDMlx1NTJBMFx1MzA2N1x1MzA0RFx1MzA3RVx1MzA1OVx1MzAwMlx1NEUzQlx1NTI5Qlx1MzA4NFx1OTFDRFx1ODhDNVx1MzBCRlx1MzBGM1x1MzBBRlx1MzA2Rlx1ODlEMlx1MzBERVx1MzBCOVx1OTE0RFx1N0Y2RVx1MzA0Q1x1NUYzN1x1NTI5Qlx1MzA2N1x1MzA1OVx1MzAwMjwvcD5cbiAgICAgICAgICA8L2Rpdj5cbiAgICAgICAgICA8ZGl2IGNsYXNzPVwiaGVscC1ydWxlLWJsb2NrXCI+XG4gICAgICAgICAgICA8aDM+My4gXHU0RUE0XHU2MjI2XHU2NjQyXHUzMDZFXHU4ODRDXHU1MkQ1XHU5ODA2XHVGRjA4XHUyNkExXHU1MTQ4XHU1MjM2IFx1MjE5MiBcdTkwMUFcdTVFMzggXHUyMTkyIFx1MzBEM1x1MzBGQ1x1MzBBRlx1MzBFQlx1RkYwOTwvaDM+XG4gICAgICAgICAgICA8cD5cdTI0NjBcdTMwMTBcdTUxNDhcdTUyMzZcdTMwMTFcdTMwOTJcdTYzMDFcdTMwNjRcdTMwRTZcdTMwQ0JcdTMwQzNcdTMwQzhcdUZGMDhcdTMwNEFcdTMwODhcdTMwNzNcdTdEMDVcdTg0RUVcdTMwNkVcdTdBODFcdTY0ODNcdTYyMjZcdThFQ0FcdUZGMDlcdTMwNENcdTY3MDBcdTkwMUZcdTMwNjdcdTY1M0JcdTY0ODMgXHUyMTkyIFx1MjQ2MVx1OTAxQVx1NUUzOFx1MzBFNlx1MzBDQlx1MzBDM1x1MzBDOCBcdTIxOTIgXHUyNDYyXHU2NzAwXHU1RjhDXHUzMDZCXHU5MDFBXHU1RTM4XHUzMDZFXHU0RTJEXHU1OTJFXHUzMEQzXHUzMEZDXHUzMEFGXHUzMEVCXHUzMDZFXHU5ODA2XHUzMDZCXHU4ODRDXHU1MkQ1XHUzMDU3XHUzMDdFXHUzMDU5XHUzMDAyXHU2NTNCXHU2NDgzXHU5ODA2XHUzMDZGXHU2NTc1XHU1NDczXHU2NUI5XHUzMEU5XHUzMEYzXHUzMEMwXHUzMEUwXHUzMDY3XHUzMDU5XHUzMDAyXHU1MTQ4XHU1MjM2XHUzMDY3XHU2NTc1XHUzMDkyXHU1MDEyXHUzMDVCXHUzMDcwXHU1M0NEXHU2NDgzXHUzMDkyXHU1M0Q3XHUzMDUxXHUzMDdFXHUzMDVCXHUzMDkzXHUzMDAyPC9wPlxuICAgICAgICAgIDwvZGl2PlxuICAgICAgICAgIDxkaXYgY2xhc3M9XCJoZWxwLXJ1bGUtYmxvY2tcIj5cbiAgICAgICAgICAgIDxoMz40LiBcdTYyNEJcdTY3MkRcdTYyM0JcdTMwNTdcdUZGMDZcdTVGMzdcdTUyMzZcdTZEODhcdTUzQkI8L2gzPlxuICAgICAgICAgICAgPHA+XHU1NDBDXHUzMDU4XHUzMEJGXHUzMEZDXHUzMEYzXHUzMDZCXHU5MTREXHU3RjZFXHUzMDU3XHUzMDVGXHUzMEU2XHUzMENCXHUzMEMzXHUzMEM4XHUzMDZGXHUzMEJGXHUzMEMzXHUzMEQ3XHUzMDY3XHU3MTIxXHU2NTk5XHU1NkRFXHU1M0NFXHVGRjA4XHUzMEIzXHUzMEI5XHUzMEM4XHU1MTY4XHU5ODREXHU4RkQ0XHU5MDg0XHVGRjA5XHU1M0VGXHU4MEZEXHUzMDAyXHU1MjREXHUzMEJGXHUzMEZDXHUzMEYzXHU0RUU1XHU1MjREXHUzMDRCXHUzMDg5XHUzMDQ0XHUzMDhCXHUzMEU2XHUzMENCXHUzMEMzXHUzMEM4XHUzMDZGXHUzMDAxXHU4MUVBXHU4RUNEXHUzMEQzXHUzMEZDXHUzMEFGXHUzMEVCSFBcdTMwOTJcdTZEODhcdThDQkJcdUZGMDhcdTkwMUFcdTVFMzhIUDFcdUZGMEZcdTlCNTRcdTVDMEVcdTUzRjhcdTRFRTRcdTgyNjZcdTMwNkZIUDJcdUZGMDlcdTMwNTdcdTMwNjZcdTVGMzdcdTUyMzZcdTZEODhcdTUzQkJcdTMwNTdcdTdBN0FcdTMwNERcdTMwREVcdTMwQjlcdTMwOTJcdTRGNUNcdTMwOENcdTMwN0VcdTMwNTlcdTMwMDI8L3A+XG4gICAgICAgICAgPC9kaXY+XG4gICAgICAgICAgPGRpdiBjbGFzcz1cImhlbHAtcnVsZS1ibG9ja1wiPlxuICAgICAgICAgICAgPGgzPjUuIFx1MzBDN1x1MzBDM1x1MzBBRFx1NjlDQlx1NjIxMFx1MzA2OFx1NTJERFx1MzA2MVx1NjI5Q1x1MzA0RFx1OTAyM1x1NjIyNjwvaDM+XG4gICAgICAgICAgICA8cD5cdTMwQUZcdTMwQTRcdTMwQzNcdTMwQUZcdTMwQjlcdTMwQkZcdTMwRkNcdTMwQzhcdTMwNkZcdTMwMENcdTU3RkFcdTY3MkMxMlx1Njc5QVx1RkYwQlx1NkM0RVx1NzUyOFx1MzBEM1x1MzBGQ1x1MzBBRlx1MzBFQlx1RkYwOEFUIDIgLyBIUCAyNVx1RkYwOVx1MzAwRFx1MzA2N1x1OTU4Qlx1NTlDQlx1MzAwMlx1MzBDOVx1MzBFOVx1MzBENVx1MzBDOFx1MzBFMlx1MzBGQ1x1MzBDOVx1MzA2Rlx1MzAwQ1x1NTdGQVx1NjcyQzEyXHU2NzlBXHVGRjBCXHUzMEM5XHUzMEU5XHUzMEQ1XHUzMEM4M1x1Njc5QVx1RkYxRDE1XHU2NzlBXHUzMDBEXHVGRjA2XHU3Mjc5XHU2QjhBXHUzMEQzXHUzMEZDXHUzMEFGXHUzMEVCNVx1N0EyRVx1MzA0Qlx1MzA4OVx1OTA3OFx1NjI5RVx1MzA2N1x1MzA0RFx1MzA3RVx1MzA1OVx1MzAwMlx1NjU3NVx1MzBEM1x1MzBGQ1x1MzBBRlx1MzBFQlx1NjQ4M1x1NzgzNFx1MzA2N1x1MzBCOVx1MzBDNlx1MzBGQ1x1MzBCOFx1MzBBRlx1MzBFQVx1MzBBMlx1MzA2OFx1MzA2QVx1MzA4QVx1MzAwMVx1NTgzMVx1OTE2Q1x1MzBBQlx1MzBGQ1x1MzBDOTFcdTY3OUFcdTMwOTJcdTMwQzdcdTMwQzNcdTMwQURcdTMwNkJcdThGRkRcdTUyQTBcdTMwNTdcdTMwNjZcdTZCMjFcdTMwQjlcdTMwQzZcdTMwRkNcdTMwQjhcdTMwNzhcdTkwMzJcdTMwN0ZcdTMwN0VcdTMwNTlcdTMwMDI8L3A+XG4gICAgICAgICAgPC9kaXY+XG4gICAgICAgIDwvZGl2PlxuICAgICAgYDtcbiAgICB9IGVsc2Uge1xuICAgICAgY29uc3QgdmVoSHRtbCA9IFZFSElDTEVfREVGUy5tYXAoXG4gICAgICAgICh2KSA9PiBgXG4gICAgICAgICAgPGRpdiBjbGFzcz1cImhlbHAtdmVoLWNhcmRcIiBzdHlsZT1cImJvcmRlci1jb2xvcjoke3YuYWNjZW50fTg4O1wiPlxuICAgICAgICAgICAgPGRpdiBjbGFzcz1cImhlbHAtdmVoLWhlYWRcIj5cbiAgICAgICAgICAgICAgPGRpdiBjbGFzcz1cImhlbHAtdmVoLWljb25cIiBzdHlsZT1cImNvbG9yOiR7di5hY2NlbnR9O1wiPiR7cmVuZGVyQ2FyZFN2Z0ljb24odi5pY29uKX08L2Rpdj5cbiAgICAgICAgICAgICAgPGRpdj5cbiAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzPVwiaGVscC12ZWgtbmFtZVwiPiR7di5uYW1lfTwvZGl2PlxuICAgICAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJoZWxwLXZlaC1zdGF0c1wiPlx1NTIxRFx1NjcxRkhQIDxzdHJvbmc+JHt2LmhwfTwvc3Ryb25nPiBcdUZGMEYgQVQgPHN0cm9uZz4ke3YuYXR9PC9zdHJvbmc+JHt2LmZpcnN0U3RyaWtlID8gJ1x1RkYwOFx1MjZBMVx1NTE0OFx1NTIzNlx1RkYwOScgOiAnJ30ke3YuYXJtb3IgPyBgXHVGRjA4XHVEODNEXHVERUUxXHU5MUNEXHU4OEM1LSR7di5hcm1vcn1cdUZGMDlgIDogJyd9PC9kaXY+XG4gICAgICAgICAgICAgIDwvZGl2PlxuICAgICAgICAgICAgPC9kaXY+XG4gICAgICAgICAgICA8ZGl2IGNsYXNzPVwiaGVscC12ZWgtbWVyaXRcIj5cdTI1QjIgXHU1RjM3XHUzMDdGXHVGRjFBJHt2Lm1lcml0fTwvZGl2PlxuICAgICAgICAgICAgPGRpdiBjbGFzcz1cImhlbHAtdmVoLWRlbWVyaXRcIj5cdTI1QkMgXHU1MjM2XHU3RDA0XHVGRjFBJHt2LmRlbWVyaXR9PC9kaXY+XG4gICAgICAgICAgPC9kaXY+XG4gICAgICAgIGBcbiAgICAgICkuam9pbignJyk7XG4gICAgICB0aGlzLmVsSGVscEJvZHkuaW5uZXJIVE1MID0gYFxuICAgICAgICA8cCBjbGFzcz1cImhlbHAtaW50cm9cIj5cdTcyNzlcdTZCOEFcdTMwRDNcdTMwRkNcdTMwQUZcdTMwRUI1XHU3QTJFXHUzMDZGPHN0cm9uZz5cdTMwQzlcdTMwRTlcdTMwRDVcdTMwQzhcdTMwRTJcdTMwRkNcdTMwQzlcdTVDMDJcdTc1Mjg8L3N0cm9uZz5cdTMwNjdcdTMwNTlcdUZGMDhcdTMwQUZcdTMwQTRcdTMwQzNcdTMwQUZcdTMwQjlcdTMwQkZcdTMwRkNcdTMwQzhcdTMwNjdcdTMwNkZcdTY1NzVcdTU0NzNcdTY1QjlcdTMwNjhcdTMwODJcdTMwNkJcdTgwRkRcdTUyOUJcdTMwNkFcdTMwNTdcdTMwNkVcdTMwMENcdTZDNEVcdTc1MjhcdTMwRDNcdTMwRkNcdTMwQUZcdTMwRUIgQVQyL0hQMjVcdTMwMERcdTMwOTJcdTRGN0ZcdTc1MjhcdTMwNTdcdTMwN0VcdTMwNTlcdUZGMDlcdTMwMDI8L3A+XG4gICAgICAgIDxkaXYgY2xhc3M9XCJoZWxwLXZlaC1ncmlkXCI+JHt2ZWhIdG1sfTwvZGl2PlxuICAgICAgYDtcbiAgICB9XG4gIH1cblxuICAvLyA9PT09PT09PT09PT09PT09PT09PSBPTkxJTkUgUkFOS0lORyBNT0RBTCAmIFNVQk1JU1NJT04gPT09PT09PT09PT09PT09PT09PT1cbiAgcHJpdmF0ZSBlc2NhcGVIdG1sKHN0cjogc3RyaW5nKTogc3RyaW5nIHtcbiAgICByZXR1cm4gc3RyXG4gICAgICAucmVwbGFjZSgvJi9nLCAnJmFtcDsnKVxuICAgICAgLnJlcGxhY2UoLzwvZywgJyZsdDsnKVxuICAgICAgLnJlcGxhY2UoLz4vZywgJyZndDsnKVxuICAgICAgLnJlcGxhY2UoL1wiL2csICcmcXVvdDsnKVxuICAgICAgLnJlcGxhY2UoLycvZywgJyYjMzk7Jyk7XG4gIH1cblxuICBwcml2YXRlIGdldEN1cnJlbnRSdW5SYW5raW5nU3VtbWFyeSgpOiB7XG4gICAgaGFzQ3VycmVudFJ1bjogYm9vbGVhbjtcbiAgICBzY29yZTogbnVtYmVyO1xuICAgIHN0YWdlOiBudW1iZXI7XG4gICAgdmVoaWNsZTogc3RyaW5nO1xuICAgIG1vZGU6IFJhbmtpbmdNb2RlO1xuICB9IHtcbiAgICBjb25zdCByZXBvcnQgPSB0aGlzLmVuZ2luZS5tYXRjaFJlcG9ydDtcbiAgICBjb25zdCBoYXNDdXJyZW50UnVuID0gdGhpcy5lbmdpbmUuc2NyZWVuID09PSAnZ2FtZW92ZXInIHx8IHJlcG9ydCAhPT0gbnVsbDtcbiAgICBjb25zdCBzY29yZSA9IHJlcG9ydD8uc2NvcmUgPz8gdGhpcy5lbmdpbmUuc2NvcmU7XG4gICAgY29uc3Qgc3RhZ2UgPSByZXBvcnQ/LnN0YWdlUmVhY2hlZCA/PyB0aGlzLmVuZ2luZS5zdGFnZTtcbiAgICBjb25zdCB2ZWhpY2xlID0gcmVwb3J0Py5wbGF5ZXJWZWhpY2xlTmFtZSA/PyB0aGlzLmVuZ2luZS5wbGF5ZXJWZWhpY2xlRGVmLm5hbWU7XG4gICAgY29uc3QgbW9kZTogUmFua2luZ01vZGUgPSB0aGlzLmVuZ2luZS5pc1F1aWNrU3RhcnRSdW4gPyAncXVpY2snIDogJ2RyYWZ0JztcbiAgICByZXR1cm4geyBoYXNDdXJyZW50UnVuLCBzY29yZSwgc3RhZ2UsIHZlaGljbGUsIG1vZGUgfTtcbiAgfVxuXG4gIHB1YmxpYyBvcGVuUmFua2luZ01vZGFsKCk6IHZvaWQge1xuICAgIHRoaXMuaGlkZVRpcFBvcG92ZXIoKTtcbiAgICB0aGlzLnJhbmtpbmdNb2RhbE9wZW4gPSB0cnVlO1xuICAgIHRoaXMuZWxSYW5raW5nTW9kYWwuY2xhc3NMaXN0LnJlbW92ZSgnaGlkZGVuJyk7XG4gICAgdGhpcy51cGRhdGVUdXRvcmlhbFVJKCk7XG4gICAgdm9pZCB0aGlzLnJlZnJlc2hSYW5raW5nTW9kYWwoKTtcbiAgfVxuXG4gIHByaXZhdGUgY2xvc2VSYW5raW5nTW9kYWwoKTogdm9pZCB7XG4gICAgdGhpcy5yYW5raW5nTW9kYWxPcGVuID0gZmFsc2U7XG4gICAgdGhpcy5oaWRlVGlwUG9wb3ZlcigpO1xuICAgIGlmICh0aGlzLmVsUmFua2luZ01vZGFsKSB7XG4gICAgICB0aGlzLmVsUmFua2luZ01vZGFsLmNsYXNzTGlzdC5hZGQoJ2hpZGRlbicpO1xuICAgIH1cbiAgICB0aGlzLnVwZGF0ZVR1dG9yaWFsVUkoKTtcbiAgfVxuXG4gIHByaXZhdGUgYXN5bmMgcmVmcmVzaFJhbmtpbmdNb2RhbCgpOiBQcm9taXNlPHZvaWQ+IHtcbiAgICB0aGlzLnJhbmtpbmdMb2FkaW5nID0gdHJ1ZTtcbiAgICB0aGlzLnJhbmtpbmdFcnJvciA9IG51bGw7XG4gICAgdGhpcy5lbEJ0blJhbmtpbmdSZWZyZXNoLmRpc2FibGVkID0gdHJ1ZTtcbiAgICB0aGlzLnJlbmRlclJhbmtpbmdNb2RhbCgpO1xuXG4gICAgY29uc3QgcmVzdWx0ID0gYXdhaXQgZmV0Y2hPbmxpbmVSYW5raW5ncygpO1xuICAgIHRoaXMucmFua2luZ0xvYWRpbmcgPSBmYWxzZTtcbiAgICB0aGlzLmVsQnRuUmFua2luZ1JlZnJlc2guZGlzYWJsZWQgPSBmYWxzZTtcblxuICAgIGlmIChyZXN1bHQub2spIHtcbiAgICAgIHRoaXMucmFua2luZ0VudHJpZXMgPSByZXN1bHQuZW50cmllcztcbiAgICAgIHRoaXMucmFua2luZ0Vycm9yID0gbnVsbDtcbiAgICB9IGVsc2Uge1xuICAgICAgdGhpcy5yYW5raW5nRXJyb3IgPSByZXN1bHQuZXJyb3JNZXNzYWdlID8/ICdcdTMwQUFcdTMwRjNcdTMwRTlcdTMwQTRcdTMwRjNcdTMwRTlcdTMwRjNcdTMwQURcdTMwRjNcdTMwQjBcdTMwOTJcdTUzRDZcdTVGOTdcdTMwNjdcdTMwNERcdTMwN0VcdTMwNUJcdTMwOTNcdTMwNjdcdTMwNTdcdTMwNUZcdTMwMDInO1xuICAgIH1cbiAgICB0aGlzLnJlbmRlclJhbmtpbmdNb2RhbCgpO1xuICB9XG5cbiAgcHJpdmF0ZSBidWlsZExvY2FsRmFsbGJhY2tIdG1sKGVycm9yVGV4dDogc3RyaW5nLCBjb3B5QnRuSWQ6IHN0cmluZywgZmVlZGJhY2tJZDogc3RyaW5nKTogc3RyaW5nIHtcbiAgICBjb25zdCBydW4gPSB0aGlzLmdldEN1cnJlbnRSdW5SYW5raW5nU3VtbWFyeSgpO1xuICAgIGNvbnN0IGhpZ2hTY29yZVZhbCA9IE1hdGgubWF4KHRoaXMuc3RhdHMuYmVzdFNjb3JlLCBydW4uaGFzQ3VycmVudFJ1biA/IHJ1bi5zY29yZSA6IDApO1xuICAgIGNvbnN0IGJlc3RTdGFnZVZhbCA9IE1hdGgubWF4KDEsIHRoaXMuc3RhdHMuYmVzdFN0YWdlLCBydW4uaGFzQ3VycmVudFJ1biA/IHJ1bi5zdGFnZSA6IDEpO1xuICAgIGNvbnN0IGN1cnJlbnRSdW5MaW5lID0gcnVuLmhhc0N1cnJlbnRSdW5cbiAgICAgID8gYDxzcGFuPlx1NEVDQVx1NTZERVx1MzA2RVx1OEExOFx1OTMzMlx1RkYxQTxzdHJvbmc+JHtydW4uc2NvcmUudG9Mb2NhbGVTdHJpbmcoKX0gcHQ8L3N0cm9uZz5cdUZGMDhTVEFHRSAke3J1bi5zdGFnZX1cdUZGMEYke3RoaXMuZXNjYXBlSHRtbChydW4udmVoaWNsZSl9XHVGRjBGJHtmb3JtYXRNb2RlTGFiZWwocnVuLm1vZGUpfVx1RkYwOTwvc3Bhbj5gXG4gICAgICA6ICcnO1xuXG4gICAgcmV0dXJuIGBcbiAgICAgIDxkaXYgY2xhc3M9XCJyYW5raW5nLWZhbGxiYWNrLWJveFwiPlxuICAgICAgICA8ZGl2IGNsYXNzPVwicmFua2luZy1lcnJvci1iYW5uZXJcIj5cdTI2QTAgJHt0aGlzLmVzY2FwZUh0bWwoZXJyb3JUZXh0KX08L2Rpdj5cbiAgICAgICAgPGRpdiBjbGFzcz1cInJhbmtpbmctbG9jYWwtYmVzdFwiPlxuICAgICAgICAgIDxkaXYgY2xhc3M9XCJyYW5raW5nLWxvY2FsLWJlc3QtdGl0bGVcIj5cdTI3MjYgXHUzMEVEXHUzMEZDXHUzMEFCXHUzMEVCXHU4MUVBXHU1REYxXHUzMEQ5XHUzMEI5XHUzMEM4XHU4QTE4XHU5MzMyXHVGRjA4XHUzMEFBXHUzMEQ1XHUzMEU5XHUzMEE0XHUzMEYzXHU4ODY4XHU3OTNBXHVGRjA5PC9kaXY+XG4gICAgICAgICAgPGRpdiBjbGFzcz1cInJhbmtpbmctbG9jYWwtYmVzdC1zdGF0c1wiPlxuICAgICAgICAgICAgPHNwYW4+XHU4MUVBXHU1REYxXHUzMEQ5XHUzMEI5XHUzMEM4XHVGRjFBPHN0cm9uZz4ke2hpZ2hTY29yZVZhbC50b0xvY2FsZVN0cmluZygpfSBwdDwvc3Ryb25nPjwvc3Bhbj5cbiAgICAgICAgICAgIDxzcGFuPlx1NjcwMFx1OUFEOFx1NTIzMFx1OTA1NFx1RkYxQTxzdHJvbmc+U1RBR0UgJHtiZXN0U3RhZ2VWYWx9PC9zdHJvbmc+PC9zcGFuPlxuICAgICAgICAgICAgPHNwYW4+XHU5MDFBXHU3Qjk3XHUzMEFGXHUzMEVBXHUzMEEyXHVGRjFBPHN0cm9uZz4ke3RoaXMuc3RhdHMud2luc308L3N0cm9uZz48L3NwYW4+XG4gICAgICAgICAgICAke2N1cnJlbnRSdW5MaW5lfVxuICAgICAgICAgIDwvZGl2PlxuICAgICAgICA8L2Rpdj5cbiAgICAgICAgPGRpdiBjbGFzcz1cInJhbmtpbmctY29weS1yb3dcIj5cbiAgICAgICAgICA8YnV0dG9uIHR5cGU9XCJidXR0b25cIiBpZD1cIiR7Y29weUJ0bklkfVwiIGNsYXNzPVwicmFua2luZy1jb3B5LWJ0blwiPlx1RDgzRFx1RENDQiBcdTMwQjlcdTMwQjNcdTMwQTJcdTMwQzZcdTMwQURcdTMwQjlcdTMwQzhcdTMwQjNcdTMwRDRcdTMwRkM8L2J1dHRvbj5cbiAgICAgICAgICA8c3BhbiBpZD1cIiR7ZmVlZGJhY2tJZH1cIiBjbGFzcz1cInJhbmtpbmctY29weS1mZWVkYmFja1wiIGFyaWEtbGl2ZT1cInBvbGl0ZVwiPjwvc3Bhbj5cbiAgICAgICAgPC9kaXY+XG4gICAgICA8L2Rpdj5cbiAgICBgO1xuICB9XG5cbiAgcHJpdmF0ZSBhc3luYyBjb3B5Q3VycmVudFNjb3JlVGV4dChmZWVkYmFja0VsOiBIVE1MRWxlbWVudCB8IG51bGwpOiBQcm9taXNlPHZvaWQ+IHtcbiAgICBjb25zdCBydW4gPSB0aGlzLmdldEN1cnJlbnRSdW5SYW5raW5nU3VtbWFyeSgpO1xuICAgIGNvbnN0IG5pY2tuYW1lID0gdGhpcy5lbFJhbmtpbmdOaWNrbmFtZUlucHV0Py52YWx1ZSA/PyBsb2FkU2F2ZWROaWNrbmFtZSgpO1xuICAgIGNvbnN0IHRleHQgPSBidWlsZFNoYXJlU2NvcmVUZXh0KHtcbiAgICAgIGhhc0N1cnJlbnRSdW46IHJ1bi5oYXNDdXJyZW50UnVuLFxuICAgICAgbmlja25hbWUsXG4gICAgICBzY29yZTogcnVuLnNjb3JlLFxuICAgICAgc3RhZ2U6IHJ1bi5zdGFnZSxcbiAgICAgIHZlaGljbGU6IHJ1bi52ZWhpY2xlLFxuICAgICAgbW9kZTogcnVuLm1vZGUsXG4gICAgICBiZXN0U2NvcmU6IE1hdGgubWF4KHRoaXMuc3RhdHMuYmVzdFNjb3JlLCBydW4uaGFzQ3VycmVudFJ1biA/IHJ1bi5zY29yZSA6IDApLFxuICAgICAgYmVzdFN0YWdlOiBNYXRoLm1heCh0aGlzLnN0YXRzLmJlc3RTdGFnZSwgcnVuLmhhc0N1cnJlbnRSdW4gPyBydW4uc3RhZ2UgOiAxKSxcbiAgICAgIHdpbnM6IHRoaXMuc3RhdHMud2lucyxcbiAgICB9KTtcbiAgICBjb25zdCBvayA9IGF3YWl0IGNvcHlUZXh0VG9DbGlwYm9hcmQodGV4dCk7XG4gICAgaWYgKGZlZWRiYWNrRWwpIHtcbiAgICAgIGZlZWRiYWNrRWwudGV4dENvbnRlbnQgPSBva1xuICAgICAgICA/ICdcdTMwQjlcdTMwQjNcdTMwQTJcdTMwQzZcdTMwQURcdTMwQjlcdTMwQzhcdTMwOTJcdTMwQjNcdTMwRDRcdTMwRkNcdTMwNTdcdTMwN0VcdTMwNTdcdTMwNUZcdUZGMDEnXG4gICAgICAgIDogJ1x1MzBCM1x1MzBENFx1MzBGQ1x1MzA2Qlx1NTkzMVx1NjU1N1x1MzA1N1x1MzA3RVx1MzA1N1x1MzA1Rlx1RkYwOFx1MzBENlx1MzBFOVx1MzBBNlx1MzBCNlx1NkEyOVx1OTY1MFx1MzA5Mlx1MzA1NFx1NzhCQVx1OEE4RFx1MzA0Rlx1MzA2MFx1MzA1NVx1MzA0NFx1RkYwOSc7XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSByZW5kZXJSYW5raW5nTW9kYWwoKTogdm9pZCB7XG4gICAgaWYgKHRoaXMucmFua2luZ0xvYWRpbmcpIHtcbiAgICAgIHRoaXMuZWxSYW5raW5nTW9kYWxCb2R5LmlubmVySFRNTCA9XG4gICAgICAgICc8ZGl2IGNsYXNzPVwicmFua2luZy1sb2FkaW5nXCI+XHUyNzI2IFx1MzBBQVx1MzBGM1x1MzBFOVx1MzBBNFx1MzBGM1x1MzBFOVx1MzBGM1x1MzBBRFx1MzBGM1x1MzBCMFx1MzA5Mlx1OEFBRFx1MzA3Rlx1OEZCQ1x1MzA3Rlx1NEUyRFx1MjAyNjwvZGl2Pic7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgaWYgKHRoaXMucmFua2luZ0Vycm9yKSB7XG4gICAgICB0aGlzLmVsUmFua2luZ01vZGFsQm9keS5pbm5lckhUTUwgPSB0aGlzLmJ1aWxkTG9jYWxGYWxsYmFja0h0bWwoXG4gICAgICAgIHRoaXMucmFua2luZ0Vycm9yLFxuICAgICAgICAnYnRuLXJhbmtpbmctbW9kYWwtY29weScsXG4gICAgICAgICdyYW5raW5nLW1vZGFsLWNvcHktZmVlZGJhY2snXG4gICAgICApO1xuICAgICAgY29uc3QgY29weUJ0biA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdidG4tcmFua2luZy1tb2RhbC1jb3B5Jyk7XG4gICAgICBjb25zdCBmZWVkYmFja0VsID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ3JhbmtpbmctbW9kYWwtY29weS1mZWVkYmFjaycpO1xuICAgICAgY29weUJ0bj8uYWRkRXZlbnRMaXN0ZW5lcignY2xpY2snLCAoKSA9PiB7XG4gICAgICAgIHNvdW5kLnBsYXlTZWxlY3QoKTtcbiAgICAgICAgdm9pZCB0aGlzLmNvcHlDdXJyZW50U2NvcmVUZXh0KGZlZWRiYWNrRWwpO1xuICAgICAgfSk7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgaWYgKHRoaXMucmFua2luZ0VudHJpZXMubGVuZ3RoID09PSAwKSB7XG4gICAgICB0aGlzLmVsUmFua2luZ01vZGFsQm9keS5pbm5lckhUTUwgPVxuICAgICAgICAnPGRpdiBjbGFzcz1cInJhbmtpbmctZW1wdHlcIj5cdTMwN0VcdTMwNjBcdTc2N0JcdTkzMzJcdTMwNTVcdTMwOENcdTMwNUZcdTMwQjlcdTMwQjNcdTMwQTJcdTMwNENcdTMwNDJcdTMwOEFcdTMwN0VcdTMwNUJcdTMwOTNcdTMwMDJcdTY3MDBcdTUyMURcdTMwNkVcdThBMThcdTkzMzJcdTMwOTJcdTUyM0JcdTMwN0ZcdTMwN0VcdTMwNTdcdTMwODdcdTMwNDZcdUZGMDE8L2Rpdj4nO1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIGNvbnN0IHJvd3NIdG1sID0gdGhpcy5yYW5raW5nRW50cmllc1xuICAgICAgLm1hcCgoZW50cnkpID0+IHtcbiAgICAgICAgY29uc3QgcmFua0NsYXNzID1cbiAgICAgICAgICBlbnRyeS5yYW5rID09PSAxID8gJyByYW5rLTEnIDogZW50cnkucmFuayA9PT0gMiA/ICcgcmFuay0yJyA6IGVudHJ5LnJhbmsgPT09IDMgPyAnIHJhbmstMycgOiAnJztcbiAgICAgICAgY29uc3QgaXNNaW5lID1cbiAgICAgICAgICBCb29sZWFuKHRoaXMubGFzdFN1Ym1pdHRlZFJ1bklkICYmIGVudHJ5LnJ1bklkICYmIGVudHJ5LnJ1bklkID09PSB0aGlzLmxhc3RTdWJtaXR0ZWRSdW5JZCk7XG4gICAgICAgIGNvbnN0IG1vZGVOb3JtID0gU3RyaW5nKGVudHJ5Lm1vZGUpLnRvTG93ZXJDYXNlKCkgPT09ICdkcmFmdCcgPyAnZHJhZnQnIDogJ3F1aWNrJztcbiAgICAgICAgcmV0dXJuIGBcbiAgICAgICAgICA8dHIgY2xhc3M9XCIke2lzTWluZSA/ICdyYW5raW5nLXJvdy1taW5lJyA6ICcnfVwiPlxuICAgICAgICAgICAgPHRkIGNsYXNzPVwicmFua2luZy1yYW5rLWNlbGxcIj48c3BhbiBjbGFzcz1cInJhbmstYmFkZ2Uke3JhbmtDbGFzc31cIj4ke2VudHJ5LnJhbmt9PC9zcGFuPjwvdGQ+XG4gICAgICAgICAgICA8dGQgY2xhc3M9XCJyYW5raW5nLW5hbWUtY2VsbFwiIHRpdGxlPVwiJHt0aGlzLmVzY2FwZUh0bWwoZW50cnkubmlja25hbWUpfVwiPiR7dGhpcy5lc2NhcGVIdG1sKGVudHJ5Lm5pY2tuYW1lKX08L3RkPlxuICAgICAgICAgICAgPHRkIGNsYXNzPVwicmFua2luZy1zY29yZS1jZWxsXCI+JHtlbnRyeS5zY29yZS50b0xvY2FsZVN0cmluZygpfSBwdDwvdGQ+XG4gICAgICAgICAgICA8dGQgY2xhc3M9XCJyYW5raW5nLXN0YWdlLWNlbGxcIj5TVEFHRSAke2VudHJ5LnN0YWdlfTwvdGQ+XG4gICAgICAgICAgICA8dGQgY2xhc3M9XCJyYW5raW5nLXZlaGljbGUtY2VsbFwiPiR7dGhpcy5lc2NhcGVIdG1sKGVudHJ5LnZlaGljbGUpfTwvdGQ+XG4gICAgICAgICAgICA8dGQ+PHNwYW4gY2xhc3M9XCJyYW5raW5nLW1vZGUtcGlsbCBtb2RlLSR7bW9kZU5vcm19XCI+JHt0aGlzLmVzY2FwZUh0bWwoZm9ybWF0TW9kZUxhYmVsKGVudHJ5Lm1vZGUpKX08L3NwYW4+PC90ZD5cbiAgICAgICAgICA8L3RyPlxuICAgICAgICBgO1xuICAgICAgfSlcbiAgICAgIC5qb2luKCcnKTtcblxuICAgIHRoaXMuZWxSYW5raW5nTW9kYWxCb2R5LmlubmVySFRNTCA9IGBcbiAgICAgIDxkaXYgY2xhc3M9XCJyYW5raW5nLXRhYmxlLXdyYXBcIj5cbiAgICAgICAgPHRhYmxlIGNsYXNzPVwicmFua2luZy10YWJsZVwiIGFyaWEtbGFiZWw9XCJcdTMwQUFcdTMwRjNcdTMwRTlcdTMwQTRcdTMwRjNcdTMwRTlcdTMwRjNcdTMwQURcdTMwRjNcdTMwQjBcdTRFMDBcdTg5QTdcIj5cbiAgICAgICAgICA8dGhlYWQ+XG4gICAgICAgICAgICA8dHI+XG4gICAgICAgICAgICAgIDx0aD5cdTk4MDZcdTRGNEQ8L3RoPlxuICAgICAgICAgICAgICA8dGg+XHUzMENCXHUzMEMzXHUzMEFGXHUzMENEXHUzMEZDXHUzMEUwPC90aD5cbiAgICAgICAgICAgICAgPHRoPlNDT1JFPC90aD5cbiAgICAgICAgICAgICAgPHRoPlNUQUdFPC90aD5cbiAgICAgICAgICAgICAgPHRoPlx1MzBEM1x1MzBGQ1x1MzBBRlx1MzBFQjwvdGg+XG4gICAgICAgICAgICAgIDx0aD5cdTMwRTJcdTMwRkNcdTMwQzk8L3RoPlxuICAgICAgICAgICAgPC90cj5cbiAgICAgICAgICA8L3RoZWFkPlxuICAgICAgICAgIDx0Ym9keT4ke3Jvd3NIdG1sfTwvdGJvZHk+XG4gICAgICAgIDwvdGFibGU+XG4gICAgICA8L2Rpdj5cbiAgICBgO1xuICB9XG5cbiAgcHJpdmF0ZSByZW5kZXJSZXN1bHRSYW5raW5nQm94KCk6IHZvaWQge1xuICAgIGNvbnN0IGFscmVhZHlTdWJtaXR0ZWQgPSB0aGlzLnN1Ym1pdHRlZFJ1bklkcy5oYXModGhpcy5jdXJyZW50UnVuSWQpO1xuXG4gICAgaWYgKGRvY3VtZW50LmFjdGl2ZUVsZW1lbnQgIT09IHRoaXMuZWxSYW5raW5nTmlja25hbWVJbnB1dCAmJiAhdGhpcy5lbFJhbmtpbmdOaWNrbmFtZUlucHV0LnZhbHVlKSB7XG4gICAgICB0aGlzLmVsUmFua2luZ05pY2tuYW1lSW5wdXQudmFsdWUgPSBsb2FkU2F2ZWROaWNrbmFtZSgpO1xuICAgIH1cblxuICAgIHRoaXMuZWxSYW5raW5nTmlja25hbWVJbnB1dC5kaXNhYmxlZCA9IHRoaXMuc3VibWl0dGluZ1JhbmtpbmcgfHwgYWxyZWFkeVN1Ym1pdHRlZDtcbiAgICB0aGlzLmVsQnRuU3VibWl0UmFua2luZy5kaXNhYmxlZCA9IHRoaXMuc3VibWl0dGluZ1JhbmtpbmcgfHwgYWxyZWFkeVN1Ym1pdHRlZDtcbiAgICB0aGlzLmVsQnRuU3VibWl0UmFua2luZy5jbGFzc0xpc3QudG9nZ2xlKCdzdWJtaXR0ZWQnLCBhbHJlYWR5U3VibWl0dGVkKTtcblxuICAgIGlmICh0aGlzLnN1Ym1pdHRpbmdSYW5raW5nKSB7XG4gICAgICB0aGlzLmVsQnRuU3VibWl0UmFua2luZy50ZXh0Q29udGVudCA9ICdcdTkwMDFcdTRGRTFcdTRFMkRcdTIwMjYnO1xuICAgIH0gZWxzZSBpZiAoYWxyZWFkeVN1Ym1pdHRlZCkge1xuICAgICAgdGhpcy5lbEJ0blN1Ym1pdFJhbmtpbmcudGV4dENvbnRlbnQgPSAnXHU3NjdCXHU5MzMyXHU2RTA4XHUzMDdGIFx1MjcxMyc7XG4gICAgfSBlbHNlIHtcbiAgICAgIHRoaXMuZWxCdG5TdWJtaXRSYW5raW5nLnRleHRDb250ZW50ID0gJ1x1MzBFOVx1MzBGM1x1MzBBRFx1MzBGM1x1MzBCMFx1MzA2Qlx1NzY3Qlx1OTMzMic7XG4gICAgfVxuXG4gICAgaWYgKCF0aGlzLnJhbmtpbmdTdWJtaXRNZXNzYWdlKSB7XG4gICAgICB0aGlzLmVsUmFua2luZ1N1Ym1pdFN0YXR1cy5pbm5lckhUTUwgPSAnJztcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICBpZiAodGhpcy5yYW5raW5nU3VibWl0TWVzc2FnZS5raW5kID09PSAnb2snKSB7XG4gICAgICB0aGlzLmVsUmFua2luZ1N1Ym1pdFN0YXR1cy5pbm5lckhUTUwgPSBgPHNwYW4gY2xhc3M9XCJyYW5raW5nLXN0YXR1cy1va1wiPlx1MjcyNiAke3RoaXMuZXNjYXBlSHRtbCh0aGlzLnJhbmtpbmdTdWJtaXRNZXNzYWdlLnRleHQpfTwvc3Bhbj5gO1xuICAgIH0gZWxzZSBpZiAodGhpcy5yYW5raW5nU3VibWl0TWVzc2FnZS5raW5kID09PSAnaW5mbycpIHtcbiAgICAgIHRoaXMuZWxSYW5raW5nU3VibWl0U3RhdHVzLmlubmVySFRNTCA9IGA8c3Bhbj4ke3RoaXMuZXNjYXBlSHRtbCh0aGlzLnJhbmtpbmdTdWJtaXRNZXNzYWdlLnRleHQpfTwvc3Bhbj5gO1xuICAgIH0gZWxzZSB7XG4gICAgICBjb25zdCBoaWdoU2NvcmVWYWwgPSBNYXRoLm1heCh0aGlzLnN0YXRzLmJlc3RTY29yZSwgdGhpcy5lbmdpbmUuc2NvcmUpO1xuICAgICAgY29uc3QgYmVzdFN0YWdlVmFsID0gTWF0aC5tYXgoMSwgdGhpcy5zdGF0cy5iZXN0U3RhZ2UsIHRoaXMuZW5naW5lLm1hdGNoUmVwb3J0Py5zdGFnZVJlYWNoZWQgPz8gdGhpcy5lbmdpbmUuc3RhZ2UpO1xuICAgICAgdGhpcy5lbFJhbmtpbmdTdWJtaXRTdGF0dXMuaW5uZXJIVE1MID0gYFxuICAgICAgICA8c3BhbiBjbGFzcz1cInJhbmtpbmctc3RhdHVzLWVyclwiPlx1MjZBMCAke3RoaXMuZXNjYXBlSHRtbCh0aGlzLnJhbmtpbmdTdWJtaXRNZXNzYWdlLnRleHQpfTwvc3Bhbj5cbiAgICAgICAgPGRpdiBjbGFzcz1cInJhbmtpbmctaW5saW5lLWZhbGxiYWNrXCI+XG4gICAgICAgICAgPHNwYW4+XHUzMEVEXHUzMEZDXHUzMEFCXHUzMEVCXHU4MUVBXHU1REYxXHUzMEQ5XHUzMEI5XHUzMEM4XHVGRjFBPHN0cm9uZz4ke2hpZ2hTY29yZVZhbC50b0xvY2FsZVN0cmluZygpfSBwdDwvc3Ryb25nPlx1RkYwOFx1NjcwMFx1OUFEOCBTVEFHRSAke2Jlc3RTdGFnZVZhbH1cdUZGMDk8L3NwYW4+XG4gICAgICAgICAgPGJ1dHRvbiB0eXBlPVwiYnV0dG9uXCIgaWQ9XCJidG4tcmVzdWx0LWNvcHktc2NvcmVcIiBjbGFzcz1cInJhbmtpbmctY29weS1idG5cIj5cdUQ4M0RcdURDQ0IgXHUzMEI5XHUzMEIzXHUzMEEyXHUzMEM2XHUzMEFEXHUzMEI5XHUzMEM4XHUzMEIzXHUzMEQ0XHUzMEZDPC9idXR0b24+XG4gICAgICAgICAgPHNwYW4gaWQ9XCJyZXN1bHQtY29weS1mZWVkYmFja1wiIGNsYXNzPVwicmFua2luZy1jb3B5LWZlZWRiYWNrXCIgYXJpYS1saXZlPVwicG9saXRlXCI+PC9zcGFuPlxuICAgICAgICA8L2Rpdj5cbiAgICAgIGA7XG4gICAgICBjb25zdCBjb3B5QnRuID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2J0bi1yZXN1bHQtY29weS1zY29yZScpO1xuICAgICAgY29uc3QgZmVlZGJhY2tFbCA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdyZXN1bHQtY29weS1mZWVkYmFjaycpO1xuICAgICAgY29weUJ0bj8uYWRkRXZlbnRMaXN0ZW5lcignY2xpY2snLCAoKSA9PiB7XG4gICAgICAgIHNvdW5kLnBsYXlTZWxlY3QoKTtcbiAgICAgICAgdm9pZCB0aGlzLmNvcHlDdXJyZW50U2NvcmVUZXh0KGZlZWRiYWNrRWwpO1xuICAgICAgfSk7XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSBhc3luYyBzdWJtaXRDdXJyZW50UnVuUmFua2luZygpOiBQcm9taXNlPHZvaWQ+IHtcbiAgICBpZiAodGhpcy5zdWJtaXR0aW5nUmFua2luZyB8fCB0aGlzLnN1Ym1pdHRlZFJ1bklkcy5oYXModGhpcy5jdXJyZW50UnVuSWQpKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgY29uc3QgcmF3SW5wdXQgPSB0aGlzLmVsUmFua2luZ05pY2tuYW1lSW5wdXQudmFsdWU7XG4gICAgY29uc3Qgbmlja25hbWUgPSBzYW5pdGl6ZU5pY2tuYW1lKHJhd0lucHV0KTtcbiAgICBzYXZlTmlja25hbWUocmF3SW5wdXQudHJpbSgpID8gbmlja25hbWUgOiAnJyk7XG4gICAgaWYgKCFyYXdJbnB1dC50cmltKCkpIHtcbiAgICAgIHRoaXMuZWxSYW5raW5nTmlja25hbWVJbnB1dC52YWx1ZSA9IG5pY2tuYW1lO1xuICAgIH1cblxuICAgIGNvbnN0IHJ1biA9IHRoaXMuZ2V0Q3VycmVudFJ1blJhbmtpbmdTdW1tYXJ5KCk7XG4gICAgY29uc3QgcnVuSWQgPSB0aGlzLmN1cnJlbnRSdW5JZDtcblxuICAgIHRoaXMuc3VibWl0dGluZ1JhbmtpbmcgPSB0cnVlO1xuICAgIHRoaXMucmFua2luZ1N1Ym1pdE1lc3NhZ2UgPSB7IGtpbmQ6ICdpbmZvJywgdGV4dDogJ1x1MzBBQVx1MzBGM1x1MzBFOVx1MzBBNFx1MzBGM1x1MzBFOVx1MzBGM1x1MzBBRFx1MzBGM1x1MzBCMFx1MzA3OFx1OTAwMVx1NEZFMVx1NEUyRFx1MjAyNicgfTtcbiAgICB0aGlzLnJlbmRlclJlc3VsdFJhbmtpbmdCb3goKTtcblxuICAgIGNvbnN0IHJlcyA9IGF3YWl0IHN1Ym1pdE9ubGluZVNjb3JlKHtcbiAgICAgIG5pY2tuYW1lLFxuICAgICAgc2NvcmU6IHJ1bi5zY29yZSxcbiAgICAgIHN0YWdlOiBydW4uc3RhZ2UsXG4gICAgICB2ZWhpY2xlOiBydW4udmVoaWNsZSxcbiAgICAgIG1vZGU6IHJ1bi5tb2RlLFxuICAgICAgcnVuSWQsXG4gICAgfSk7XG5cbiAgICB0aGlzLnN1Ym1pdHRpbmdSYW5raW5nID0gZmFsc2U7XG5cbiAgICBpZiAocmVzLm9rKSB7XG4gICAgICB0aGlzLnN1Ym1pdHRlZFJ1bklkcy5hZGQocnVuSWQpO1xuICAgICAgdGhpcy5sYXN0U3VibWl0dGVkUnVuSWQgPSBydW5JZDtcbiAgICAgIHRoaXMucmFua2luZ1N1Ym1pdE1lc3NhZ2UgPSB7XG4gICAgICAgIGtpbmQ6ICdvaycsXG4gICAgICAgIHRleHQ6IGBcdTMwMEMke25pY2tuYW1lfVx1MzAwRFx1MzA2N1x1MzBFOVx1MzBGM1x1MzBBRFx1MzBGM1x1MzBCMFx1MzA2Qlx1NzY3Qlx1OTMzMlx1MzA1N1x1MzA3RVx1MzA1N1x1MzA1Rlx1RkYwMVx1NEUwMFx1ODlBN1x1MzA5Mlx1NjZGNFx1NjVCMFx1MzA1N1x1MzA3RVx1MzA1OVx1MzAwMmAsXG4gICAgICB9O1xuICAgICAgdGhpcy5yZW5kZXJSZXN1bHRSYW5raW5nQm94KCk7XG4gICAgICB0aGlzLm9wZW5SYW5raW5nTW9kYWwoKTtcbiAgICB9IGVsc2Uge1xuICAgICAgdGhpcy5yYW5raW5nU3VibWl0TWVzc2FnZSA9IHtcbiAgICAgICAga2luZDogJ2VycicsXG4gICAgICAgIHRleHQ6IHJlcy5lcnJvck1lc3NhZ2UgPz8gJ1x1OTAwMVx1NEZFMVx1MzA2N1x1MzA0RFx1MzA3RVx1MzA1Qlx1MzA5M1x1MzA2N1x1MzA1N1x1MzA1Rlx1MzAwMlx1NEUwQlx1MzA2RVx1MzBCM1x1MzBENFx1MzBGQ1x1NkE1Rlx1ODBGRFx1MzA5Mlx1MzA1NFx1NTIyOVx1NzUyOFx1MzA0Rlx1MzA2MFx1MzA1NVx1MzA0NFx1MzAwMicsXG4gICAgICB9O1xuICAgICAgdGhpcy5yZW5kZXJSZXN1bHRSYW5raW5nQm94KCk7XG4gICAgfVxuICB9XG5cbiAgcHVibGljIHRvZ2dsZUJnbSgpOiBib29sZWFuIHtcbiAgICBjb25zdCBlbmFibGVkID0gc291bmQudG9nZ2xlQmdtKCk7XG4gICAgdGhpcy5hcHBseUF1ZGlvQnV0dG9ucygpO1xuICAgIHRoaXMuc3luY1dpbmRvd1N0YXRlKCk7XG4gICAgcmV0dXJuIGVuYWJsZWQ7XG4gIH1cblxuICBwdWJsaWMgdG9nZ2xlU2UoKTogYm9vbGVhbiB7XG4gICAgY29uc3QgZW5hYmxlZCA9IHNvdW5kLnRvZ2dsZVNlKCk7XG4gICAgdGhpcy5hcHBseUF1ZGlvQnV0dG9ucygpO1xuICAgIHRoaXMuc3luY1dpbmRvd1N0YXRlKCk7XG4gICAgcmV0dXJuIGVuYWJsZWQ7XG4gIH1cblxuICBwcml2YXRlIGFwcGx5QXVkaW9CdXR0b25zKCk6IHZvaWQge1xuICAgIGNvbnN0IGJnbU9uID0gc291bmQuaXNCZ21FbmFibGVkKCk7XG4gICAgdGhpcy5lbEJ0bkJnbVRvZ2dsZS50ZXh0Q29udGVudCA9IGJnbU9uID8gJ0JHTSBPTicgOiAnQkdNIE9GRic7XG4gICAgdGhpcy5lbEJ0bkJnbVRvZ2dsZS5jbGFzc0xpc3QudG9nZ2xlKCdhY3RpdmUnLCBiZ21Pbik7XG4gICAgdGhpcy5lbEJ0bkJnbVRvZ2dsZS5zZXRBdHRyaWJ1dGUoJ2FyaWEtcHJlc3NlZCcsIFN0cmluZyhiZ21PbikpO1xuXG4gICAgY29uc3Qgc2VPbiA9IHNvdW5kLmlzU2VFbmFibGVkKCk7XG4gICAgdGhpcy5lbEJ0blNlVG9nZ2xlLnRleHRDb250ZW50ID0gc2VPbiA/ICdTRSBPTicgOiAnU0UgT0ZGJztcbiAgICB0aGlzLmVsQnRuU2VUb2dnbGUuY2xhc3NMaXN0LnRvZ2dsZSgnYWN0aXZlJywgc2VPbik7XG4gICAgdGhpcy5lbEJ0blNlVG9nZ2xlLnNldEF0dHJpYnV0ZSgnYXJpYS1wcmVzc2VkJywgU3RyaW5nKHNlT24pKTtcbiAgfVxuXG4gIHB1YmxpYyBzZXRMb2dFbmFibGVkKGVuYWJsZWQ6IGJvb2xlYW4pOiB2b2lkIHtcbiAgICB0aGlzLmxvZ0VuYWJsZWQgPSBlbmFibGVkO1xuICAgIHRoaXMuYXBwbHlMb2dWaXNpYmlsaXR5KCk7XG4gICAgdGhpcy5zeW5jV2luZG93U3RhdGUoKTtcbiAgICByZXF1ZXN0QW5pbWF0aW9uRnJhbWUoKCkgPT4gdGhpcy5zeW5jQm9hcmRDZW50ZXJzKCkpO1xuICB9XG5cbiAgcHVibGljIHRvZ2dsZUxvZygpOiBib29sZWFuIHtcbiAgICB0aGlzLnNldExvZ0VuYWJsZWQoIXRoaXMubG9nRW5hYmxlZCk7XG4gICAgcmV0dXJuIHRoaXMubG9nRW5hYmxlZDtcbiAgfVxuXG4gIHByaXZhdGUgYXBwbHlMb2dWaXNpYmlsaXR5KCk6IHZvaWQge1xuICAgIHRoaXMuZWxMb2dQYW5lbC5jbGFzc0xpc3QudG9nZ2xlKCdsb2ctaGlkZGVuJywgIXRoaXMubG9nRW5hYmxlZCk7XG4gICAgdGhpcy5lbExvZ1BhbmVsLmNsYXNzTGlzdC50b2dnbGUoJ29wZW4nLCB0aGlzLmxvZ0VuYWJsZWQpO1xuICAgIHRoaXMuZWxCdG5Mb2dUb2dnbGUudGV4dENvbnRlbnQgPSB0aGlzLmxvZ0VuYWJsZWQgPyAnXHUzMEVEXHUzMEIwIE9OJyA6ICdcdTMwRURcdTMwQjAgT0ZGJztcbiAgICB0aGlzLmVsQnRuTG9nVG9nZ2xlLmNsYXNzTGlzdC50b2dnbGUoJ2FjdGl2ZScsIHRoaXMubG9nRW5hYmxlZCk7XG4gICAgdGhpcy5lbEJ0bkxvZ1RvZ2dsZS5zZXRBdHRyaWJ1dGUoJ2FyaWEtcHJlc3NlZCcsIFN0cmluZyh0aGlzLmxvZ0VuYWJsZWQpKTtcbiAgfVxuXG4gIHByaXZhdGUgYXBwbHlSZXN1bHRWaWV3U3RhdGUoKTogdm9pZCB7XG4gICAgdGhpcy5lbFJlc3VsdE92ZXJsYXkuY2xhc3NMaXN0LnRvZ2dsZSgnbWluaW1pemVkJywgdGhpcy5yZXN1bHRNaW5pbWl6ZWQpO1xuICAgIHRoaXMuZWxSZXN1bHRNaW5pQmFyLmNsYXNzTGlzdC50b2dnbGUoJ2hpZGRlbicsICF0aGlzLnJlc3VsdE1pbmltaXplZCk7XG5cbiAgICBjb25zdCBpc1JlcG9ydCA9IHRoaXMucmVzdWx0VGFiID09PSAncmVwb3J0JztcbiAgICB0aGlzLmVsQnRuVGFiUmVwb3J0LmNsYXNzTGlzdC50b2dnbGUoJ2FjdGl2ZScsIGlzUmVwb3J0KTtcbiAgICB0aGlzLmVsQnRuVGFiUmVwb3J0LnNldEF0dHJpYnV0ZSgnYXJpYS1zZWxlY3RlZCcsIFN0cmluZyhpc1JlcG9ydCkpO1xuICAgIHRoaXMuZWxCdG5UYWJMb2cuY2xhc3NMaXN0LnRvZ2dsZSgnYWN0aXZlJywgIWlzUmVwb3J0KTtcbiAgICB0aGlzLmVsQnRuVGFiTG9nLnNldEF0dHJpYnV0ZSgnYXJpYS1zZWxlY3RlZCcsIFN0cmluZyghaXNSZXBvcnQpKTtcblxuICAgIHRoaXMuZWxSZXN1bHRQYW5lbFJlcG9ydC5jbGFzc0xpc3QudG9nZ2xlKCdoaWRkZW4nLCAhaXNSZXBvcnQpO1xuICAgIHRoaXMuZWxSZXN1bHRQYW5lbExvZy5jbGFzc0xpc3QudG9nZ2xlKCdoaWRkZW4nLCBpc1JlcG9ydCk7XG4gIH1cblxuICBwcml2YXRlIHNldEJvYXJkUm90YXRpb24ocGxheWVyRGVnOiBudW1iZXIsIGVuZW15RGVnOiBudW1iZXIsIGVuZ2FnZWQ6IGJvb2xlYW4pOiB2b2lkIHtcbiAgICB0aGlzLnBsYXllckJvYXJkUm90ID0gcGxheWVyRGVnO1xuICAgIHRoaXMuZW5lbXlCb2FyZFJvdCA9IGVuZW15RGVnO1xuICAgIHRoaXMuYm9hcmRzRW5nYWdlZCA9IGVuZ2FnZWQ7XG4gICAgdGhpcy5hcHBseUJvYXJkUm90YXRpb24oKTtcbiAgfVxuXG4gIHByaXZhdGUgYXBwbHlCb2FyZFJvdGF0aW9uKCk6IHZvaWQge1xuICAgIHRoaXMuZWxQbGF5ZXJDb21wYXNzLnN0eWxlLnNldFByb3BlcnR5KCctLWJvYXJkLXJvdCcsIGAke3RoaXMucGxheWVyQm9hcmRSb3R9ZGVnYCk7XG4gICAgdGhpcy5lbEVuZW15Q29tcGFzcy5zdHlsZS5zZXRQcm9wZXJ0eSgnLS1ib2FyZC1yb3QnLCBgJHt0aGlzLmVuZW15Qm9hcmRSb3R9ZGVnYCk7XG4gICAgdGhpcy5lbEJvYXJkc1Jvdy5jbGFzc0xpc3QudG9nZ2xlKCdib2FyZHMtZW5nYWdlZCcsIHRoaXMuYm9hcmRzRW5nYWdlZCk7XG4gIH1cblxuICBwcml2YXRlIGFzeW5jIGh5ZHJhdGVTdGF0cygpOiBQcm9taXNlPHZvaWQ+IHtcbiAgICBjb25zdCBsb2FkZWQgPSBhd2FpdCBsb2FkU3RhdHMoKTtcbiAgICBpZiAodGhpcy5zdGF0c1Jlc2V0UmVxdWVzdGVkKSB7XG4gICAgICByZXR1cm47XG4gICAgfVxuICAgIHRoaXMuc3RhdHMgPSB7XG4gICAgICB3aW5zOiBNYXRoLm1heCh0aGlzLnN0YXRzLndpbnMsIGxvYWRlZC53aW5zKSxcbiAgICAgIGxvc3NlczogTWF0aC5tYXgodGhpcy5zdGF0cy5sb3NzZXMsIGxvYWRlZC5sb3NzZXMpLFxuICAgICAgYmVzdFR1cm5XaW46XG4gICAgICAgIHRoaXMuc3RhdHMuYmVzdFR1cm5XaW4gPiAwICYmIGxvYWRlZC5iZXN0VHVybldpbiA+IDBcbiAgICAgICAgICA/IE1hdGgubWluKHRoaXMuc3RhdHMuYmVzdFR1cm5XaW4sIGxvYWRlZC5iZXN0VHVybldpbilcbiAgICAgICAgICA6IE1hdGgubWF4KHRoaXMuc3RhdHMuYmVzdFR1cm5XaW4sIGxvYWRlZC5iZXN0VHVybldpbiksXG4gICAgICBiZXN0U2NvcmU6IE1hdGgubWF4KHRoaXMuc3RhdHMuYmVzdFNjb3JlLCBsb2FkZWQuYmVzdFNjb3JlKSxcbiAgICAgIGJlc3RTdGFnZTogTWF0aC5tYXgodGhpcy5zdGF0cy5iZXN0U3RhZ2UsIGxvYWRlZC5iZXN0U3RhZ2UpLFxuICAgICAgdHV0b3JpYWxDb21wbGV0ZWQ6IHRoaXMuc3RhdHMudHV0b3JpYWxDb21wbGV0ZWQgfHwgbG9hZGVkLnR1dG9yaWFsQ29tcGxldGVkLFxuICAgIH07XG4gICAgaWYgKHRoaXMuc3RhdHMudHV0b3JpYWxDb21wbGV0ZWQgJiYgdGhpcy50dXRvcmlhbFN0ZXAgIT09ICdpbmFjdGl2ZScpIHtcbiAgICAgIHRoaXMudHV0b3JpYWxTa2lwcGVkID0gdHJ1ZTtcbiAgICAgIHRoaXMudHV0b3JpYWxTdGVwID0gJ2luYWN0aXZlJztcbiAgICAgIHRoaXMudXBkYXRlVHV0b3JpYWxVSSgpO1xuICAgIH1cbiAgICB0aGlzLnJlbmRlclRpdGxlUmVjb3JkKCk7XG4gICAgdGhpcy5zeW5jV2luZG93U3RhdGUoKTtcbiAgfVxuXG4gIHByaXZhdGUgb3BlblJlc2V0U2NvcmVNb2RhbCgpOiB2b2lkIHtcbiAgICB0aGlzLnJlc2V0U2NvcmVNb2RhbE9wZW4gPSB0cnVlO1xuICAgIHRoaXMuZWxSZXNldFNjb3JlTW9kYWwuY2xhc3NMaXN0LnJlbW92ZSgnaGlkZGVuJyk7XG4gIH1cblxuICBwcml2YXRlIGNsb3NlUmVzZXRTY29yZU1vZGFsKCk6IHZvaWQge1xuICAgIHRoaXMucmVzZXRTY29yZU1vZGFsT3BlbiA9IGZhbHNlO1xuICAgIHRoaXMuZWxSZXNldFNjb3JlTW9kYWwuY2xhc3NMaXN0LmFkZCgnaGlkZGVuJyk7XG4gIH1cblxuICBwdWJsaWMgYXN5bmMgcmVzZXRBbGxTdGF0cygpOiBQcm9taXNlPHZvaWQ+IHtcbiAgICB0aGlzLnN0YXRzUmVzZXRSZXF1ZXN0ZWQgPSB0cnVlO1xuICAgIHRoaXMuc3RhdHMgPSBhd2FpdCByZXNldFN0YXRzKCk7XG4gICAgdGhpcy5ydW5TdGFydEJlc3RTY29yZSA9IDA7XG4gICAgdGhpcy50dXRvcmlhbFNraXBwZWQgPSBmYWxzZTtcbiAgICB0aGlzLnR1dG9yaWFsU3RlcCA9ICdpbmFjdGl2ZSc7XG4gICAgdGhpcy5yZW5kZXJUaXRsZVJlY29yZCgpO1xuICAgIHRoaXMuc3luY1dpbmRvd1N0YXRlKCk7XG4gIH1cblxuICBwcml2YXRlIHJlbmRlclRpdGxlUmVjb3JkKCk6IHZvaWQge1xuICAgIGlmICh0aGlzLnN0YXRzLmJlc3RTY29yZSA+IDAgfHwgdGhpcy5zdGF0cy5iZXN0U3RhZ2UgPiAwIHx8IHRoaXMuc3RhdHMud2lucyA+IDAgfHwgdGhpcy5zdGF0cy5sb3NzZXMgPiAwKSB7XG4gICAgICBjb25zdCBzdGFnZVN0ciA9IHRoaXMuc3RhdHMuYmVzdFN0YWdlID4gMCA/IGBcdTY3MDBcdTlBRDhcdTUyMzBcdTkwNTQgU1RBR0UgJHt0aGlzLnN0YXRzLmJlc3RTdGFnZX1gIDogJ1x1NjcwMFx1OUFEOFx1NTIzMFx1OTA1NCBTVEFHRSAxJztcbiAgICAgIGNvbnN0IHNjb3JlU3RyID0gYFx1ODFFQVx1NURGMVx1MzBEOVx1MzBCOVx1MzBDOCAke3RoaXMuc3RhdHMuYmVzdFNjb3JlLnRvTG9jYWxlU3RyaW5nKCl9IHB0YDtcbiAgICAgIHRoaXMuZWxUaXRsZVJlY29yZC50ZXh0Q29udGVudCA9IGBcdTI3MjYgXHU1MTkyXHU5NjdBXHUzMDZFXHU4QTE4XHU5MzMyXHVGRjFBJHtzY29yZVN0cn0gXHVGRjVDICR7c3RhZ2VTdHJ9XHVGRjA4XHU5MDFBXHU3Qjk3XHUzMEFGXHUzMEVBXHUzMEEyICR7dGhpcy5zdGF0cy53aW5zfVx1RkYwOWA7XG4gICAgfSBlbHNlIHtcbiAgICAgIHRoaXMuZWxUaXRsZVJlY29yZC50ZXh0Q29udGVudCA9IGBcdTI3MjYgXHUzMEFGXHUzMEE0XHUzMEMzXHUzMEFGXHUzMEI5XHUzMEJGXHUzMEZDXHUzMEM4XHVGRjA4JHtJTklUSUFMX0JBU0VfREVDS19TSVpFfVx1Njc5QVx1MzBGQlx1NkM0RVx1NzUyOFx1MzBEM1x1MzBGQ1x1MzBBRlx1MzBFQlx1RkYwOVx1RkYwRlx1MzBDOVx1MzBFOVx1MzBENVx1MzBDOFx1MzBFMlx1MzBGQ1x1MzBDOVx1RkYwOCR7SU5JVElBTF9CQVNFX0RFQ0tfU0laRX1cdTY3OUFcdUZGMEJcdTMwQzlcdTMwRTlcdTMwRDVcdTMwQzgzXHU2NzlBXHUzMEZCXHU3Mjc5XHU2QjhBXHUzMEQzXHUzMEZDXHUzMEFGXHUzMEVCNVx1N0EyRVx1RkYwOWA7XG4gICAgfVxuICB9XG5cbiAgLy8gPT09PT09PT09PT09PT09PT09PT0gUkFORE9NIFdPUkxELUJVSUxESU5HIEZMQVZPUiBPVkVSTEFZID09PT09PT09PT09PT09PT09PT09XG4gIHByaXZhdGUgb3BlbkZsYXZvck92ZXJsYXkoKTogdm9pZCB7XG4gICAgdGhpcy5jdXJyZW50Rmxhdm9yVGV4dCA9IHBpY2tSYW5kb21GbGF2b3JMaW5lKHRoaXMuY3VycmVudEZsYXZvclRleHQpO1xuICAgIHRoaXMuZmxhdm9yT3ZlcmxheU9wZW4gPSB0cnVlO1xuICAgIHRoaXMuZWxGbGF2b3JUZXh0LnRleHRDb250ZW50ID0gdGhpcy5jdXJyZW50Rmxhdm9yVGV4dDtcbiAgICB0aGlzLmVsRmxhdm9yT3ZlcmxheS5jbGFzc0xpc3QucmVtb3ZlKCdoaWRkZW4nKTtcbiAgICB0aGlzLnVwZGF0ZVR1dG9yaWFsVUkoKTtcbiAgICB0aGlzLnN5bmNXaW5kb3dTdGF0ZSgpO1xuICB9XG5cbiAgcHVibGljIGRpc21pc3NGbGF2b3JPdmVybGF5KCk6IHZvaWQge1xuICAgIGlmICghdGhpcy5mbGF2b3JPdmVybGF5T3BlbikgcmV0dXJuO1xuICAgIHRoaXMuZmxhdm9yT3ZlcmxheU9wZW4gPSBmYWxzZTtcbiAgICB0aGlzLmVsRmxhdm9yT3ZlcmxheS5jbGFzc0xpc3QuYWRkKCdoaWRkZW4nKTtcbiAgICB0aGlzLnVwZGF0ZVR1dG9yaWFsVUkoKTtcbiAgICB0aGlzLnN5bmNCb2FyZENlbnRlcnMoKTtcbiAgICB0aGlzLnN5bmNXaW5kb3dTdGF0ZSgpO1xuICB9XG5cbiAgLy8gPT09PT09PT09PT09PT09PT09PT0gU1RBR0UgMSBTUEVFQ0gtQlVCQkxFIFRVVE9SSUFMID09PT09PT09PT09PT09PT09PT09XG4gIHByaXZhdGUgbWFya1R1dG9yaWFsQ29tcGxldGVkKCk6IHZvaWQge1xuICAgIHRoaXMudHV0b3JpYWxTa2lwcGVkID0gdHJ1ZTtcbiAgICB0aGlzLnR1dG9yaWFsU3RlcCA9ICdpbmFjdGl2ZSc7XG4gICAgaWYgKCF0aGlzLnN0YXRzLnR1dG9yaWFsQ29tcGxldGVkKSB7XG4gICAgICB0aGlzLnN0YXRzLnR1dG9yaWFsQ29tcGxldGVkID0gdHJ1ZTtcbiAgICAgIHNhdmVTdGF0cyh0aGlzLnN0YXRzKS5jYXRjaCgoKSA9PiB7fSk7XG4gICAgfVxuICB9XG5cbiAgcHVibGljIHNraXBUdXRvcmlhbCgpOiB2b2lkIHtcbiAgICB0aGlzLm1hcmtUdXRvcmlhbENvbXBsZXRlZCgpO1xuICAgIHRoaXMudXBkYXRlVHV0b3JpYWxVSSgpO1xuICAgIHRoaXMuc3luY1dpbmRvd1N0YXRlKCk7XG4gIH1cblxuICBwcml2YXRlIGFkdmFuY2VUdXRvcmlhbEJ5QnV0dG9uKCk6IHZvaWQge1xuICAgIGlmICh0aGlzLnR1dG9yaWFsU3RlcCA9PT0gJ3QxX3ZlaGljbGUnKSB7XG4gICAgICB0aGlzLnR1dG9yaWFsU3RlcCA9ICd0MV9oYW5kJztcbiAgICB9IGVsc2UgaWYgKHRoaXMudHV0b3JpYWxTdGVwID09PSAndDFfaGFuZCcpIHtcbiAgICAgIHRoaXMudHV0b3JpYWxTdGVwID0gJ3QxX2RlcGxveSc7XG4gICAgfSBlbHNlIGlmICh0aGlzLnR1dG9yaWFsU3RlcCA9PT0gJ3QzX2NsYXNoXzEnKSB7XG4gICAgICB0aGlzLnR1dG9yaWFsU3RlcCA9ICd0M19jbGFzaF8yJztcbiAgICB9IGVsc2UgaWYgKHRoaXMudHV0b3JpYWxTdGVwID09PSAndDRfdHVybl9lbmQnKSB7XG4gICAgICB0aGlzLm1hcmtUdXRvcmlhbENvbXBsZXRlZCgpO1xuICAgIH1cbiAgICB0aGlzLnVwZGF0ZVR1dG9yaWFsVUkoKTtcbiAgICB0aGlzLnN5bmNXaW5kb3dTdGF0ZSgpO1xuICB9XG5cbiAgcHJpdmF0ZSBjbGVhclR1dG9yaWFsSGlnaGxpZ2h0cygpOiB2b2lkIHtcbiAgICBkb2N1bWVudC5xdWVyeVNlbGVjdG9yQWxsKCcudHV0b3JpYWwtaGlnaGxpZ2h0JykuZm9yRWFjaCgoZWwpID0+IHtcbiAgICAgIGVsLmNsYXNzTGlzdC5yZW1vdmUoJ3R1dG9yaWFsLWhpZ2hsaWdodCcpO1xuICAgIH0pO1xuICB9XG5cbiAgcHJpdmF0ZSB1cGRhdGVUdXRvcmlhbFVJKCk6IHZvaWQge1xuICAgIHRoaXMuY2xlYXJUdXRvcmlhbEhpZ2hsaWdodHMoKTtcbiAgICBpZiAoIXRoaXMuZWxUdXRvcmlhbExheWVyIHx8ICF0aGlzLmVsVHV0b3JpYWxCdWJibGUpIHJldHVybjtcblxuICAgIGNvbnN0IGFjdGl2ZSA9XG4gICAgICB0aGlzLnR1dG9yaWFsU3RlcCAhPT0gJ2luYWN0aXZlJyAmJlxuICAgICAgIXRoaXMudHV0b3JpYWxTa2lwcGVkICYmXG4gICAgICAhdGhpcy5mbGF2b3JPdmVybGF5T3BlbiAmJlxuICAgICAgIXRoaXMuZW5naW5lLmlzV2FpdGluZ0ZvclJlc3VsdCgpICYmXG4gICAgICB0aGlzLmVuZ2luZS5zY3JlZW4gPT09ICdwbGF5aW5nJyAmJlxuICAgICAgdGhpcy5lbmdpbmUuc3RhZ2UgPT09IDEgJiZcbiAgICAgICF0aGlzLmRlY2tNb2RhbE9wZW4gJiZcbiAgICAgICF0aGlzLmhlbHBNb2RhbE9wZW4gJiZcbiAgICAgICF0aGlzLnJhbmtpbmdNb2RhbE9wZW4gJiZcbiAgICAgIHRoaXMudW5pdERldGFpbFRhcmdldCA9PT0gbnVsbCAmJlxuICAgICAgdGhpcy5wZW5kaW5nRGlzbWlzc0NlbGwgPT09IG51bGw7XG5cbiAgICBpZiAoIWFjdGl2ZSkge1xuICAgICAgdGhpcy5lbFR1dG9yaWFsTGF5ZXIuY2xhc3NMaXN0LmFkZCgnaGlkZGVuJyk7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgY29uc3QgdmVydGljYWwgPSB0aGlzLmlzVmVydGljYWxDbGFzaExheW91dCgpO1xuICAgIGxldCBiYWRnZSA9ICdTVEVQIDEgLyA0JztcbiAgICBsZXQgdGV4dCA9ICcnO1xuICAgIGxldCBidXR0b25MYWJlbDogc3RyaW5nIHwgbnVsbCA9IG51bGw7XG4gICAgbGV0IGFuY2hvckVsOiBIVE1MRWxlbWVudCB8IG51bGwgPSBudWxsO1xuICAgIGxldCBwbGFjZW1lbnQ6ICdhYm92ZScgfCAnYmVsb3cnIHwgJ3JpZ2h0JyB8ICdib3R0b20tYmFyJyA9ICdhYm92ZSc7XG4gICAgY29uc3QgaGlnaGxpZ2h0RWxzOiBIVE1MRWxlbWVudFtdID0gW107XG5cbiAgICBzd2l0Y2ggKHRoaXMudHV0b3JpYWxTdGVwKSB7XG4gICAgICBjYXNlICd0MV92ZWhpY2xlJzpcbiAgICAgICAgYmFkZ2UgPSAnU1RFUCAxIC8gNCc7XG4gICAgICAgIHRleHQgPSAnXHUzMDUzXHUzMDUzXHUzMDRDXHUzMDQyXHUzMDZBXHUzMDVGXHUzMDZFXHUzMEQzXHUzMEZDXHUzMEFGXHUzMEVCXHUzMDY3XHUzMDU5XHUzMDAyXHU0RTJEXHU1OTJFXHUzMDZFXHUzMEQzXHUzMEZDXHUzMEFGXHUzMEVCXHUzMDkyXHU1Qjg4XHUzMDhBXHU2MjlDXHUzMDREXHUzMDdFXHUzMDU3XHUzMDg3XHUzMDQ2JztcbiAgICAgICAgYnV0dG9uTGFiZWwgPSAnXHU2QjIxXHUzMDc4IFx1MjVCNic7XG4gICAgICAgIGFuY2hvckVsID0gdGhpcy5wbGF5ZXJDZWxsRWxzW0NFTlRFUl9DRUxMXSA/PyB0aGlzLmVsUGxheWVyR3JpZDtcbiAgICAgICAgaWYgKHRoaXMucGxheWVyQ2VsbEVsc1tDRU5URVJfQ0VMTF0pIGhpZ2hsaWdodEVscy5wdXNoKHRoaXMucGxheWVyQ2VsbEVsc1tDRU5URVJfQ0VMTF0pO1xuICAgICAgICBwbGFjZW1lbnQgPSB2ZXJ0aWNhbCA/ICdhYm92ZScgOiAncmlnaHQnO1xuICAgICAgICBicmVhaztcbiAgICAgIGNhc2UgJ3QxX2hhbmQnOlxuICAgICAgICBiYWRnZSA9ICdTVEVQIDEgLyA0JztcbiAgICAgICAgdGV4dCA9ICdcdTMwNTNcdTMwNjFcdTMwODlcdTMwNENcdTYyNEJcdTY3MkRcdTMwNjdcdTMwNTlcdTMwMDJcdTMwQjNcdTMwQjlcdTMwQzhcdTUxODVcdTMwNkVcdTMwQUJcdTMwRkNcdTMwQzlcdTMwOTJcdTkwNzhcdTYyOUVcdTMwNjdcdTMwNERcdTMwN0VcdTMwNTknO1xuICAgICAgICBidXR0b25MYWJlbCA9ICdcdTZCMjFcdTMwNzggXHUyNUI2JztcbiAgICAgICAgYW5jaG9yRWwgPSB0aGlzLmVsSGFuZENhcmRzO1xuICAgICAgICBoaWdobGlnaHRFbHMucHVzaCh0aGlzLmVsSGFuZENhcmRzKTtcbiAgICAgICAgcGxhY2VtZW50ID0gJ2Fib3ZlJztcbiAgICAgICAgYnJlYWs7XG4gICAgICBjYXNlICd0MV9kZXBsb3knOlxuICAgICAgICBiYWRnZSA9ICdTVEVQIDEgLyA0JztcbiAgICAgICAgdGV4dCA9ICdcdTMwRDNcdTMwRkNcdTMwQUZcdTMwRUJcdTMwNkVcdTU0NjhcdTU2RjJcdTMwNkVcdTdBN0FcdTMwNERcdTMwREVcdTMwQjlcdTMwNkJcdTMwRTZcdTMwQ0JcdTMwQzNcdTMwQzhcdTMwOTJcdTkxNERcdTdGNkVcdTMwNTdcdTMwN0VcdTMwNTdcdTMwODdcdTMwNDYnO1xuICAgICAgICBidXR0b25MYWJlbCA9IG51bGw7XG4gICAgICAgIGFuY2hvckVsID0gdGhpcy5lbFBsYXllckdyaWQ7XG4gICAgICAgIGZvciAobGV0IGkgPSAwOyBpIDwgOTsgaSsrKSB7XG4gICAgICAgICAgaWYgKGkgIT09IENFTlRFUl9DRUxMICYmIHRoaXMuZW5naW5lLnBsYXllckJvYXJkW2ldID09PSBudWxsICYmIHRoaXMucGxheWVyQ2VsbEVsc1tpXSkge1xuICAgICAgICAgICAgaGlnaGxpZ2h0RWxzLnB1c2godGhpcy5wbGF5ZXJDZWxsRWxzW2ldKTtcbiAgICAgICAgICB9XG4gICAgICAgIH1cbiAgICAgICAgcGxhY2VtZW50ID0gdmVydGljYWwgPyAnYWJvdmUnIDogJ3JpZ2h0JztcbiAgICAgICAgYnJlYWs7XG4gICAgICBjYXNlICd0Ml9iYXR0bGVfYnRuJzpcbiAgICAgICAgYmFkZ2UgPSAnU1RFUCAyIC8gNCc7XG4gICAgICAgIHRleHQgPSAnXHU2RTk2XHU1MDk5XHUzMDRDXHUzMDY3XHUzMDREXHUzMDVGXHUzMDg5XHUzMDBFXHUzMEQwXHUzMEM4XHUzMEVCXHU5NThCXHU1OUNCXHUzMDBGXHUzMERDXHUzMEJGXHUzMEYzXHUzMDkyXHU2MkJDXHUzMDU3XHUzMDdFXHUzMDU3XHUzMDg3XHUzMDQ2XHVGRjAxJztcbiAgICAgICAgYnV0dG9uTGFiZWwgPSBudWxsO1xuICAgICAgICBhbmNob3JFbCA9IHRoaXMuZWxCdG5CYXR0bGU7XG4gICAgICAgIGhpZ2hsaWdodEVscy5wdXNoKHRoaXMuZWxCdG5CYXR0bGUpO1xuICAgICAgICBwbGFjZW1lbnQgPSAnYWJvdmUnO1xuICAgICAgICBicmVhaztcbiAgICAgIGNhc2UgJ3QzX2NsYXNoXzEnOlxuICAgICAgICBiYWRnZSA9ICdTVEVQIDMgLyA0JztcbiAgICAgICAgdGV4dCA9ICdcdTMwNEFcdTRFOTJcdTMwNDRcdTMwNkVcdTk2NjNcdTU3MzBcdTMwNENcdTMwRTlcdTMwRjNcdTMwQzBcdTMwRTBcdTMwNkJcdTU2REVcdThFRTJcdTMwNTdcdTMwMDFcdTU0MTFcdTMwNERcdTU0MDhcdTMwNjNcdTMwNUZcdTk3NjJcdTU0MENcdTU4RUJcdTMwNjdcdTZCQjRcdTMwOEFcdTU0MDhcdTMwNDRcdTMwN0VcdTMwNTlcdUZGMDEnO1xuICAgICAgICBidXR0b25MYWJlbCA9ICdcdTZCMjFcdTMwNzggXHUyNUI2JztcbiAgICAgICAgYW5jaG9yRWwgPSB0aGlzLmVsVnNEaXZpZGVyO1xuICAgICAgICBoaWdobGlnaHRFbHMucHVzaCh0aGlzLmVsVnNEaXZpZGVyKTtcbiAgICAgICAgcGxhY2VtZW50ID0gdmVydGljYWwgPyAnYm90dG9tLWJhcicgOiAnYWJvdmUnO1xuICAgICAgICBicmVhaztcbiAgICAgIGNhc2UgJ3QzX2NsYXNoXzInOlxuICAgICAgICBiYWRnZSA9ICdTVEVQIDMgLyA0JztcbiAgICAgICAgdGV4dCA9ICdcdTY1M0JcdTY0ODNcdTk4MDZcdTMwNkZcdTY1NzVcdTU0NzNcdTY1QjlcdTMwRTlcdTMwRjNcdTMwQzBcdTMwRTAoXHUzMEQzXHUzMEZDXHUzMEFGXHUzMEVCXHUzMDZGXHU2NzAwXHU1RjhDKVx1MzA2N1x1MzA1OSc7XG4gICAgICAgIGJ1dHRvbkxhYmVsID0gbnVsbDtcbiAgICAgICAgYW5jaG9yRWwgPSB0aGlzLmVsVnNEaXZpZGVyO1xuICAgICAgICBoaWdobGlnaHRFbHMucHVzaCh0aGlzLmVsVnNEaXZpZGVyKTtcbiAgICAgICAgcGxhY2VtZW50ID0gdmVydGljYWwgPyAnYm90dG9tLWJhcicgOiAnYWJvdmUnO1xuICAgICAgICBicmVhaztcbiAgICAgIGNhc2UgJ3Q0X3R1cm5fZW5kJzpcbiAgICAgICAgYmFkZ2UgPSAnU1RFUCA0IC8gNCc7XG4gICAgICAgIHRleHQgPSAnXHUzMEJGXHUzMEZDXHUzMEYzXHU3RDQyXHU0RTg2XHU1RjhDXHUzMDAxXHU2NzAwXHU1OTI3XHUzMEIzXHUzMEI5XHUzMEM4XHUzMDRDMVx1NTg5N1x1MzA0OFx1MzA3RVx1MzA1OVx1MzAwMlx1NUYzN1x1NTI5Qlx1MzA2QVx1MzBFNlx1MzBDQlx1MzBDM1x1MzBDOFx1MzA5Mlx1NTFGQVx1MzA1N1x1MzA2Nlx1MzA0NFx1MzA0RFx1MzA3RVx1MzA1N1x1MzA4N1x1MzA0Nlx1RkYwMSc7XG4gICAgICAgIGJ1dHRvbkxhYmVsID0gJ09LXHVGRjAxXHU3RDlBXHUzMDUxXHUzMDhCJztcbiAgICAgICAgYW5jaG9yRWwgPSB0aGlzLmVsTWFuYVBhbmVsO1xuICAgICAgICBpZiAodGhpcy5lbE1hbmFQYW5lbCkgaGlnaGxpZ2h0RWxzLnB1c2godGhpcy5lbE1hbmFQYW5lbCk7XG4gICAgICAgIHBsYWNlbWVudCA9ICdhYm92ZSc7XG4gICAgICAgIGJyZWFrO1xuICAgICAgZGVmYXVsdDpcbiAgICAgICAgdGhpcy5lbFR1dG9yaWFsTGF5ZXIuY2xhc3NMaXN0LmFkZCgnaGlkZGVuJyk7XG4gICAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICBoaWdobGlnaHRFbHMuZm9yRWFjaCgoZWwpID0+IGVsLmNsYXNzTGlzdC5hZGQoJ3R1dG9yaWFsLWhpZ2hsaWdodCcpKTtcbiAgICB0aGlzLmVsVHV0b3JpYWxTdGVwQmFkZ2UudGV4dENvbnRlbnQgPSBiYWRnZTtcbiAgICB0aGlzLmVsVHV0b3JpYWxUZXh0LnRleHRDb250ZW50ID0gdGV4dDtcblxuICAgIGlmIChidXR0b25MYWJlbCkge1xuICAgICAgdGhpcy5lbEJ0blR1dG9yaWFsTmV4dC50ZXh0Q29udGVudCA9IGJ1dHRvbkxhYmVsO1xuICAgICAgdGhpcy5lbFR1dG9yaWFsQWN0aW9ucy5jbGFzc0xpc3QucmVtb3ZlKCdoaWRkZW4nKTtcbiAgICB9IGVsc2Uge1xuICAgICAgdGhpcy5lbFR1dG9yaWFsQWN0aW9ucy5jbGFzc0xpc3QuYWRkKCdoaWRkZW4nKTtcbiAgICB9XG5cbiAgICB0aGlzLmVsVHV0b3JpYWxMYXllci5jbGFzc0xpc3QucmVtb3ZlKCdoaWRkZW4nKTtcbiAgICB0aGlzLnBvc2l0aW9uVHV0b3JpYWxCdWJibGUoYW5jaG9yRWwsIHBsYWNlbWVudCk7XG4gIH1cblxuICBwcml2YXRlIHBvc2l0aW9uVHV0b3JpYWxCdWJibGUoXG4gICAgYW5jaG9yRWw6IEhUTUxFbGVtZW50IHwgbnVsbCxcbiAgICBwbGFjZW1lbnQ6ICdhYm92ZScgfCAnYmVsb3cnIHwgJ3JpZ2h0JyB8ICdib3R0b20tYmFyJ1xuICApOiB2b2lkIHtcbiAgICBjb25zdCBidWJibGUgPSB0aGlzLmVsVHV0b3JpYWxCdWJibGU7XG4gICAgYnViYmxlLmNsYXNzTGlzdC5yZW1vdmUoJ2Fycm93LXRvcCcsICdhcnJvdy1ib3R0b20nLCAnYXJyb3ctbGVmdCcsICdhcnJvdy1yaWdodCcsICdhcnJvdy1ub25lJyk7XG5cbiAgICBjb25zdCB2dyA9IHdpbmRvdy5pbm5lcldpZHRoO1xuICAgIGNvbnN0IHZoID0gd2luZG93LmlubmVySGVpZ2h0O1xuICAgIGNvbnN0IHBhZCA9IDEwO1xuICAgIGNvbnN0IGdhcCA9IDE0O1xuICAgIGNvbnN0IGJSZWN0ID0gYnViYmxlLmdldEJvdW5kaW5nQ2xpZW50UmVjdCgpO1xuICAgIGNvbnN0IGJ3ID0gYlJlY3Qud2lkdGggfHwgMjgwO1xuICAgIGNvbnN0IGJoID0gYlJlY3QuaGVpZ2h0IHx8IDEwMDtcblxuICAgIGlmIChwbGFjZW1lbnQgPT09ICdib3R0b20tYmFyJyB8fCAhYW5jaG9yRWwpIHtcbiAgICAgIGNvbnN0IGxlZnQgPSBNYXRoLm1heChwYWQsIE1hdGgubWluKHZ3IC0gYncgLSBwYWQsICh2dyAtIGJ3KSAvIDIpKTtcbiAgICAgIGNvbnN0IHRvcCA9IE1hdGgubWF4KHBhZCwgdmggLSBiaCAtIDE2KTtcbiAgICAgIGJ1YmJsZS5zdHlsZS5sZWZ0ID0gYCR7TWF0aC5yb3VuZChsZWZ0KX1weGA7XG4gICAgICBidWJibGUuc3R5bGUudG9wID0gYCR7TWF0aC5yb3VuZCh0b3ApfXB4YDtcbiAgICAgIGJ1YmJsZS5jbGFzc0xpc3QuYWRkKCdhcnJvdy10b3AnKTtcbiAgICAgIGJ1YmJsZS5zdHlsZS5zZXRQcm9wZXJ0eSgnLS1hcnJvdy1vZmZzZXQnLCAnNTAlJyk7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgY29uc3QgYSA9IGFuY2hvckVsLmdldEJvdW5kaW5nQ2xpZW50UmVjdCgpO1xuICAgIGNvbnN0IGF4ID0gYS5sZWZ0ICsgYS53aWR0aCAvIDI7XG4gICAgY29uc3QgYXkgPSBhLnRvcCArIGEuaGVpZ2h0IC8gMjtcblxuICAgIGxldCBsZWZ0ID0gYXggLSBidyAvIDI7XG4gICAgbGV0IHRvcCA9IGEudG9wIC0gYmggLSBnYXA7XG4gICAgbGV0IGFycm93Q2xhc3M6ICdhcnJvdy10b3AnIHwgJ2Fycm93LWJvdHRvbScgfCAnYXJyb3ctbGVmdCcgfCAnYXJyb3ctcmlnaHQnID0gJ2Fycm93LWJvdHRvbSc7XG5cbiAgICBpZiAocGxhY2VtZW50ID09PSAncmlnaHQnICYmIGEucmlnaHQgKyBnYXAgKyBidyA8PSB2dyAtIHBhZCkge1xuICAgICAgbGVmdCA9IGEucmlnaHQgKyBnYXA7XG4gICAgICB0b3AgPSBheSAtIGJoIC8gMjtcbiAgICAgIGFycm93Q2xhc3MgPSAnYXJyb3ctbGVmdCc7XG4gICAgfSBlbHNlIGlmIChwbGFjZW1lbnQgPT09ICdiZWxvdycgJiYgYS5ib3R0b20gKyBnYXAgKyBiaCA8PSB2aCAtIHBhZCkge1xuICAgICAgbGVmdCA9IGF4IC0gYncgLyAyO1xuICAgICAgdG9wID0gYS5ib3R0b20gKyBnYXA7XG4gICAgICBhcnJvd0NsYXNzID0gJ2Fycm93LXRvcCc7XG4gICAgfSBlbHNlIHtcbiAgICAgIC8vIERlZmF1bHQ6IHBsYWNlIGFib3ZlIGFuY2hvcjsgZmFsbCBiYWNrIHRvIGJlbG93IGlmIGNsaXBwZWQgYXQgdG9wXG4gICAgICBsZWZ0ID0gYXggLSBidyAvIDI7XG4gICAgICB0b3AgPSBhLnRvcCAtIGJoIC0gZ2FwO1xuICAgICAgYXJyb3dDbGFzcyA9ICdhcnJvdy1ib3R0b20nO1xuICAgICAgaWYgKHRvcCA8IDU0KSB7XG4gICAgICAgIHRvcCA9IGEuYm90dG9tICsgZ2FwO1xuICAgICAgICBhcnJvd0NsYXNzID0gJ2Fycm93LXRvcCc7XG4gICAgICB9XG4gICAgfVxuXG4gICAgbGVmdCA9IE1hdGgubWF4KHBhZCwgTWF0aC5taW4odncgLSBidyAtIHBhZCwgbGVmdCkpO1xuICAgIHRvcCA9IE1hdGgubWF4KDU0LCBNYXRoLm1pbih2aCAtIGJoIC0gcGFkLCB0b3ApKTtcblxuICAgIGJ1YmJsZS5zdHlsZS5sZWZ0ID0gYCR7TWF0aC5yb3VuZChsZWZ0KX1weGA7XG4gICAgYnViYmxlLnN0eWxlLnRvcCA9IGAke01hdGgucm91bmQodG9wKX1weGA7XG4gICAgYnViYmxlLmNsYXNzTGlzdC5hZGQoYXJyb3dDbGFzcyk7XG5cbiAgICBpZiAoYXJyb3dDbGFzcyA9PT0gJ2Fycm93LXRvcCcgfHwgYXJyb3dDbGFzcyA9PT0gJ2Fycm93LWJvdHRvbScpIHtcbiAgICAgIGNvbnN0IHJlbFggPSBNYXRoLm1heCgyMiwgTWF0aC5taW4oYncgLSAyMiwgYXggLSBsZWZ0KSk7XG4gICAgICBidWJibGUuc3R5bGUuc2V0UHJvcGVydHkoJy0tYXJyb3ctb2Zmc2V0JywgYCR7TWF0aC5yb3VuZChyZWxYKX1weGApO1xuICAgIH0gZWxzZSB7XG4gICAgICBjb25zdCByZWxZID0gTWF0aC5tYXgoMjAsIE1hdGgubWluKGJoIC0gMjAsIGF5IC0gdG9wKSk7XG4gICAgICBidWJibGUuc3R5bGUuc2V0UHJvcGVydHkoJy0tYXJyb3ctb2Zmc2V0JywgYCR7TWF0aC5yb3VuZChyZWxZKX1weGApO1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgc3luY0JvYXJkQ2VudGVycygpOiB2b2lkIHtcbiAgICBjb25zdCBjaXJjbGVzOiB7IHg6IG51bWJlcjsgeTogbnVtYmVyOyByYWRpdXM6IG51bWJlcjsgdGludDogc3RyaW5nIH1bXSA9IFtdO1xuICAgIGNvbnN0IHBSZWN0ID0gdGhpcy5lbFBsYXllckdyaWQuZ2V0Qm91bmRpbmdDbGllbnRSZWN0KCk7XG4gICAgaWYgKHBSZWN0LndpZHRoID4gMCAmJiBwUmVjdC5oZWlnaHQgPiAwKSB7XG4gICAgICBjaXJjbGVzLnB1c2goe1xuICAgICAgICB4OiBwUmVjdC5sZWZ0ICsgcFJlY3Qud2lkdGggLyAyLFxuICAgICAgICB5OiBwUmVjdC50b3AgKyBwUmVjdC5oZWlnaHQgLyAyLFxuICAgICAgICByYWRpdXM6IE1hdGgubWluKHBSZWN0LndpZHRoLCBwUmVjdC5oZWlnaHQpICogMC41LFxuICAgICAgICB0aW50OiAncmdiYSg3MiwgMjE3LCAyNTUsIDAuMTYpJyxcbiAgICAgIH0pO1xuICAgIH1cbiAgICBjb25zdCBlUmVjdCA9IHRoaXMuZWxFbmVteUdyaWQuZ2V0Qm91bmRpbmdDbGllbnRSZWN0KCk7XG4gICAgaWYgKGVSZWN0LndpZHRoID4gMCAmJiBlUmVjdC5oZWlnaHQgPiAwKSB7XG4gICAgICBjaXJjbGVzLnB1c2goe1xuICAgICAgICB4OiBlUmVjdC5sZWZ0ICsgZVJlY3Qud2lkdGggLyAyLFxuICAgICAgICB5OiBlUmVjdC50b3AgKyBlUmVjdC5oZWlnaHQgLyAyLFxuICAgICAgICByYWRpdXM6IE1hdGgubWluKGVSZWN0LndpZHRoLCBlUmVjdC5oZWlnaHQpICogMC41LFxuICAgICAgICB0aW50OiAncmdiYSgyNTUsIDg3LCAxMDksIDAuMTYpJyxcbiAgICAgIH0pO1xuICAgIH1cbiAgICB0aGlzLnZmeC5zZXRCb2FyZENlbnRlcnMoY2lyY2xlcyk7XG4gIH1cblxuICBwcml2YXRlIGdldENlbGxDZW50ZXIoc2lkZTogQm9hcmRTaWRlLCBjZWxsSW5kZXg6IG51bWJlcik6IHsgeDogbnVtYmVyOyB5OiBudW1iZXIgfSB7XG4gICAgY29uc3QgYXJyID0gc2lkZSA9PT0gJ3BsYXllcicgPyB0aGlzLnBsYXllckNlbGxFbHMgOiB0aGlzLmVuZW15Q2VsbEVscztcbiAgICBjb25zdCBlbCA9IGFycltjZWxsSW5kZXhdO1xuICAgIGlmICghZWwpIHJldHVybiB7IHg6IHdpbmRvdy5pbm5lcldpZHRoIC8gMiwgeTogd2luZG93LmlubmVySGVpZ2h0IC8gMiB9O1xuICAgIGNvbnN0IHIgPSBlbC5nZXRCb3VuZGluZ0NsaWVudFJlY3QoKTtcbiAgICByZXR1cm4geyB4OiByLmxlZnQgKyByLndpZHRoIC8gMiwgeTogci50b3AgKyByLmhlaWdodCAvIDIgfTtcbiAgfVxuXG4gIHB1YmxpYyBzdGFydERyYWZ0TW9kZSgpOiB2b2lkIHtcbiAgICB0aGlzLmJhdHRsZVF1ZXVlID0gW107XG4gICAgdGhpcy5iYXR0bGVTdGVwVGltZXIgPSAwO1xuICAgIHRoaXMucGhhc2VUaW1lciA9IDA7XG4gICAgdGhpcy5hY3RpdmVBdHRhY2tlciA9IG51bGw7XG4gICAgdGhpcy5oaXRDZWxscy5jbGVhcigpO1xuICAgIHRoaXMucmVzdWx0TWluaW1pemVkID0gZmFsc2U7XG4gICAgdGhpcy5yZXN1bHRUYWIgPSAncmVwb3J0JztcbiAgICB0aGlzLnR1dG9yaWFsU3RlcCA9ICdpbmFjdGl2ZSc7XG4gICAgdGhpcy5mbGF2b3JPdmVybGF5T3BlbiA9IGZhbHNlO1xuICAgIHRoaXMucnVuU3RhcnRCZXN0U2NvcmUgPSB0aGlzLnN0YXRzLmJlc3RTY29yZTtcbiAgICB0aGlzLmN1cnJlbnRSdW5JZCA9IGdlbmVyYXRlUnVuSWQoKTtcbiAgICB0aGlzLnN1Ym1pdHRpbmdSYW5raW5nID0gZmFsc2U7XG4gICAgdGhpcy5yYW5raW5nU3VibWl0TWVzc2FnZSA9IG51bGw7XG4gICAgdGhpcy5jbG9zZURpc21pc3NNb2RhbCgpO1xuICAgIHRoaXMuY2xvc2VVbml0RGV0YWlsTW9kYWwoKTtcbiAgICB0aGlzLmNsb3NlRGVja01vZGFsKCk7XG4gICAgdGhpcy5jbG9zZUhlbHBNb2RhbCgpO1xuICAgIHRoaXMuY2xvc2VSYW5raW5nTW9kYWwoKTtcbiAgICB0aGlzLmhpZGVUaXBQb3BvdmVyKCk7XG4gICAgdGhpcy5zZXRCb2FyZFJvdGF0aW9uKDAsIDAsIGZhbHNlKTtcbiAgICB0aGlzLmVuZ2luZS5zdGFydERyYWZ0KCk7XG4gICAgdGhpcy5yZW5kZXJBbGwoKTtcbiAgfVxuXG4gIHB1YmxpYyBzdGFydFF1aWNrQmF0dGxlKCk6IHZvaWQge1xuICAgIHRoaXMuYmF0dGxlUXVldWUgPSBbXTtcbiAgICB0aGlzLmJhdHRsZVN0ZXBUaW1lciA9IDA7XG4gICAgdGhpcy5waGFzZVRpbWVyID0gMDtcbiAgICB0aGlzLmFjdGl2ZUF0dGFja2VyID0gbnVsbDtcbiAgICB0aGlzLmhpdENlbGxzLmNsZWFyKCk7XG4gICAgdGhpcy5yZXN1bHRNaW5pbWl6ZWQgPSBmYWxzZTtcbiAgICB0aGlzLnJlc3VsdFRhYiA9ICdyZXBvcnQnO1xuICAgIHRoaXMucnVuU3RhcnRCZXN0U2NvcmUgPSB0aGlzLnN0YXRzLmJlc3RTY29yZTtcbiAgICB0aGlzLmN1cnJlbnRSdW5JZCA9IGdlbmVyYXRlUnVuSWQoKTtcbiAgICB0aGlzLnN1Ym1pdHRpbmdSYW5raW5nID0gZmFsc2U7XG4gICAgdGhpcy5yYW5raW5nU3VibWl0TWVzc2FnZSA9IG51bGw7XG4gICAgY29uc3Qgc2hvdWxkU2hvd1R1dG9yaWFsID0gIXRoaXMuc3RhdHMudHV0b3JpYWxDb21wbGV0ZWQ7XG4gICAgdGhpcy50dXRvcmlhbFNraXBwZWQgPSAhc2hvdWxkU2hvd1R1dG9yaWFsO1xuICAgIHRoaXMudHV0b3JpYWxTdGVwID0gc2hvdWxkU2hvd1R1dG9yaWFsID8gJ3QxX3ZlaGljbGUnIDogJ2luYWN0aXZlJztcbiAgICB0aGlzLmNsb3NlRGlzbWlzc01vZGFsKCk7XG4gICAgdGhpcy5jbG9zZVVuaXREZXRhaWxNb2RhbCgpO1xuICAgIHRoaXMuY2xvc2VEZWNrTW9kYWwoKTtcbiAgICB0aGlzLmNsb3NlSGVscE1vZGFsKCk7XG4gICAgdGhpcy5jbG9zZVJhbmtpbmdNb2RhbCgpO1xuICAgIHRoaXMuaGlkZVRpcFBvcG92ZXIoKTtcbiAgICB0aGlzLnNldEJvYXJkUm90YXRpb24oMCwgMCwgZmFsc2UpO1xuICAgIHRoaXMuZW5naW5lLnN0YXJ0TWF0Y2goW10sIHtcbiAgICAgIHBsYXllclZlaGljbGU6IERFRkFVTFRfVkVISUNMRV9ERUYsXG4gICAgICBlbmVteVZlaGljbGU6IERFRkFVTFRfVkVISUNMRV9ERUYsXG4gICAgICBpc1F1aWNrU3RhcnQ6IHRydWUsXG4gICAgfSk7XG4gICAgdGhpcy5vcGVuRmxhdm9yT3ZlcmxheSgpO1xuICAgIHRoaXMucmVuZGVyQWxsKCk7XG4gICAgdGhpcy5zeW5jQm9hcmRDZW50ZXJzKCk7XG4gICAgcmVxdWVzdEFuaW1hdGlvbkZyYW1lKCgpID0+IHRoaXMudXBkYXRlVHV0b3JpYWxVSSgpKTtcbiAgfVxuXG4gIHByaXZhdGUgb25IYW5kQ2FyZENsaWNrKGluZGV4OiBudW1iZXIpOiB2b2lkIHtcbiAgICBpZiAodGhpcy5lbmdpbmUuc2NyZWVuICE9PSAncGxheWluZycgfHwgdGhpcy5lbmdpbmUucGhhc2UgIT09ICdkZXBsb3knKSByZXR1cm47XG4gICAgY29uc3QgY2FyZCA9IHRoaXMuZW5naW5lLmhhbmRbaW5kZXhdO1xuICAgIGlmICghY2FyZCkgcmV0dXJuO1xuICAgIGNvbnN0IGVmZkNvc3QgPSB0aGlzLmVuZ2luZS5nZXRFZmZlY3RpdmVDYXJkQ29zdChjYXJkLmRlZiwgJ3BsYXllcicpO1xuICAgIGlmIChlZmZDb3N0ID4gdGhpcy5lbmdpbmUubWFuYSkge1xuICAgICAgdGhpcy5zaG93SW5zcGVjdChgXHUzMEIzXHUzMEI5XHUzMEM4XHU0RTBEXHU4REIzXHVGRjAxXHUzMDBDJHtjYXJkLmRlZi5uYW1lfVx1MzAwRFx1MzA2Qlx1MzA2Rlx1MzBCM1x1MzBCOVx1MzBDOCAke2VmZkNvc3R9IFx1MzA0Q1x1NUZDNVx1ODk4MVx1MzA2N1x1MzA1OVx1MzAwMmApO1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICBzb3VuZC5wbGF5U2VsZWN0KCk7XG4gICAgdGhpcy5lbmdpbmUuc2VsZWN0SGFuZENhcmQoaW5kZXgpO1xuICAgIGlmICh0aGlzLmVuZ2luZS5zZWxlY3RlZEhhbmRJbmRleCAhPT0gbnVsbCkge1xuICAgICAgdGhpcy5zaG93SW5zcGVjdCh0aGlzLmZvcm1hdENhcmRJbnNwZWN0KGNhcmQuZGVmKSk7XG4gICAgfSBlbHNlIHtcbiAgICAgIHRoaXMuaGlkZUluc3BlY3QoKTtcbiAgICB9XG4gICAgdGhpcy5yZW5kZXJBbGwoKTtcbiAgfVxuXG4gIHByaXZhdGUgb25DZWxsSG92ZXIoc2lkZTogQm9hcmRTaWRlIHwgbnVsbCwgY2VsbEluZGV4OiBudW1iZXIgfCBudWxsKTogdm9pZCB7XG4gICAgaWYgKHRoaXMuaXNNb2JpbGVUb3VjaEluc3BlY3RNb2RlKCkpIHtcbiAgICAgIHRoaXMuZW5naW5lLmhvdmVyZWRQbGF5ZXJDZWxsID0gbnVsbDtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgdGhpcy5lbmdpbmUuaG92ZXJlZFBsYXllckNlbGwgPSBzaWRlID09PSAncGxheWVyJyA/IGNlbGxJbmRleCA6IG51bGw7XG4gICAgaWYgKHNpZGUgIT09IG51bGwgJiYgY2VsbEluZGV4ICE9PSBudWxsKSB7XG4gICAgICBjb25zdCB1bml0ID0gdGhpcy5lbmdpbmUuZ2V0Qm9hcmQoc2lkZSlbY2VsbEluZGV4XTtcbiAgICAgIGlmICh1bml0ICYmIHRoaXMuZW5naW5lLnNlbGVjdGVkSGFuZEluZGV4ID09PSBudWxsKSB7XG4gICAgICAgIHRoaXMuc2hvd0luc3BlY3QodGhpcy5mb3JtYXRVbml0SW5zcGVjdCh1bml0KSk7XG4gICAgICB9IGVsc2UgaWYgKHNpZGUgPT09ICdwbGF5ZXInICYmIHRoaXMuZW5naW5lLnNlbGVjdGVkSGFuZEluZGV4ICE9PSBudWxsICYmIGNlbGxJbmRleCAhPT0gQ0VOVEVSX0NFTEwpIHtcbiAgICAgICAgY29uc3QgZmFjZXMgPSBnZXRGYWNlc0ZvckNlbGwoY2VsbEluZGV4KVxuICAgICAgICAgIC5tYXAoKGYpID0+IEZBQ0lOR19MQUJFTFtmXSlcbiAgICAgICAgICAuam9pbignXHUzMEZCJyk7XG4gICAgICAgIGNvbnN0IGNhcmQgPSB0aGlzLmVuZ2luZS5oYW5kW3RoaXMuZW5naW5lLnNlbGVjdGVkSGFuZEluZGV4XTtcbiAgICAgICAgaWYgKGNhcmQpIHtcbiAgICAgICAgICB0aGlzLnNob3dJbnNwZWN0KFxuICAgICAgICAgICAgYFske3RoaXMuZW5naW5lLmNlbGxMYWJlbChjZWxsSW5kZXgpfV1cdUZGMDhcdTVCRkVcdTVGRENcdTk3NjJcdUZGMUEke2ZhY2VzfVx1RkYwOVx1MzA2Qlx1MzAwQyR7Y2FyZC5kZWYubmFtZX1cdTMwMERcdTMwOTJcdTkxNERcdTdGNkVcdTUzRUZcdTgwRkRgXG4gICAgICAgICAgKTtcbiAgICAgICAgfVxuICAgICAgfVxuICAgIH0gZWxzZSBpZiAodGhpcy5lbmdpbmUuc2VsZWN0ZWRIYW5kSW5kZXggPT09IG51bGwpIHtcbiAgICAgIHRoaXMuaGlkZUluc3BlY3QoKTtcbiAgICB9XG4gICAgdGhpcy5yZW5kZXJHcmlkcygpO1xuICB9XG5cbiAgcHJpdmF0ZSBvblBsYXllckNlbGxDbGljayhjZWxsSW5kZXg6IG51bWJlcik6IHZvaWQge1xuICAgIGlmICh0aGlzLmVuZ2luZS5zY3JlZW4gIT09ICdwbGF5aW5nJyAmJiB0aGlzLmVuZ2luZS5zY3JlZW4gIT09ICdnYW1lb3ZlcicpIHJldHVybjtcblxuICAgIGlmICh0aGlzLmVuZ2luZS5zY3JlZW4gPT09ICdwbGF5aW5nJyAmJiB0aGlzLmVuZ2luZS5waGFzZSA9PT0gJ2RlcGxveScpIHtcbiAgICAgIGlmICh0aGlzLmVuZ2luZS5zZWxlY3RlZEhhbmRJbmRleCAhPT0gbnVsbCkge1xuICAgICAgICBjb25zdCBkZXBsb3llZCA9IHRoaXMuZGVwbG95Q2FyZCh0aGlzLmVuZ2luZS5zZWxlY3RlZEhhbmRJbmRleCwgY2VsbEluZGV4KTtcbiAgICAgICAgaWYgKGRlcGxveWVkKSByZXR1cm47XG4gICAgICB9XG5cbiAgICAgIC8vIE1vYmlsZSAvIHRvdWNoOiB0YXAgYSBwbGFjZWQgdW5pdCBvciB2ZWhpY2xlIHRvIGluc3BlY3QgZGV0YWlscyBmaXJzdCAobm8gaW5zdGFudCByZWNhbGwvcmV0cmVhdClcbiAgICAgIGlmICh0aGlzLmlzTW9iaWxlVG91Y2hJbnNwZWN0TW9kZSgpKSB7XG4gICAgICAgIGNvbnN0IHVuaXQgPSB0aGlzLmVuZ2luZS5wbGF5ZXJCb2FyZFtjZWxsSW5kZXhdO1xuICAgICAgICBpZiAodW5pdCkge1xuICAgICAgICAgIHRoaXMub3BlblVuaXREZXRhaWxNb2RhbCgncGxheWVyJywgY2VsbEluZGV4KTtcbiAgICAgICAgfVxuICAgICAgICByZXR1cm47XG4gICAgICB9XG5cbiAgICAgIGlmICh0aGlzLmVuZ2luZS5jYW5SZWNhbGxQbGF5ZXJVbml0KGNlbGxJbmRleCkpIHtcbiAgICAgICAgdGhpcy5yZWNhbGxVbml0KGNlbGxJbmRleCk7XG4gICAgICAgIHJldHVybjtcbiAgICAgIH1cblxuICAgICAgY29uc3QgZXhpc3RpbmcgPSB0aGlzLmVuZ2luZS5wbGF5ZXJCb2FyZFtjZWxsSW5kZXhdO1xuICAgICAgaWYgKGV4aXN0aW5nICYmICFleGlzdGluZy5pc1ZlaGljbGUgJiYgIWV4aXN0aW5nLmp1c3REZXBsb3llZCkge1xuICAgICAgICB0aGlzLm9wZW5EaXNtaXNzTW9kYWwoY2VsbEluZGV4KTtcbiAgICAgICAgcmV0dXJuO1xuICAgICAgfVxuICAgIH1cblxuICAgIGNvbnN0IHVuaXQgPSB0aGlzLmVuZ2luZS5wbGF5ZXJCb2FyZFtjZWxsSW5kZXhdO1xuICAgIGlmICh1bml0KSB7XG4gICAgICBpZiAodGhpcy5pc01vYmlsZVRvdWNoSW5zcGVjdE1vZGUoKSkge1xuICAgICAgICB0aGlzLm9wZW5Vbml0RGV0YWlsTW9kYWwoJ3BsYXllcicsIGNlbGxJbmRleCk7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICB0aGlzLnNob3dJbnNwZWN0KHRoaXMuZm9ybWF0VW5pdEluc3BlY3QodW5pdCkpO1xuICAgICAgfVxuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgb25FbmVteUNlbGxDbGljayhjZWxsSW5kZXg6IG51bWJlcik6IHZvaWQge1xuICAgIGlmICh0aGlzLmVuZ2luZS5zY3JlZW4gIT09ICdwbGF5aW5nJyAmJiB0aGlzLmVuZ2luZS5zY3JlZW4gIT09ICdnYW1lb3ZlcicpIHJldHVybjtcbiAgICBjb25zdCB1bml0ID0gdGhpcy5lbmdpbmUuZW5lbXlCb2FyZFtjZWxsSW5kZXhdO1xuICAgIGlmICh1bml0KSB7XG4gICAgICBpZiAodGhpcy5pc01vYmlsZVRvdWNoSW5zcGVjdE1vZGUoKSkge1xuICAgICAgICB0aGlzLm9wZW5Vbml0RGV0YWlsTW9kYWwoJ2VuZW15JywgY2VsbEluZGV4KTtcbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIHRoaXMuc2hvd0luc3BlY3QodGhpcy5mb3JtYXRVbml0SW5zcGVjdCh1bml0KSk7XG4gICAgICB9XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSBvcGVuVW5pdERldGFpbE1vZGFsKHNpZGU6IEJvYXJkU2lkZSwgY2VsbEluZGV4OiBudW1iZXIpOiB2b2lkIHtcbiAgICBjb25zdCB1bml0ID0gdGhpcy5lbmdpbmUuZ2V0Qm9hcmQoc2lkZSlbY2VsbEluZGV4XTtcbiAgICBpZiAoIXVuaXQpIHJldHVybjtcblxuICAgIHRoaXMuaGlkZVRpcFBvcG92ZXIoKTtcbiAgICB0aGlzLmhpZGVJbnNwZWN0KCk7XG4gICAgdGhpcy51bml0RGV0YWlsVGFyZ2V0ID0geyBzaWRlLCBjZWxsSW5kZXggfTtcblxuICAgIGNvbnN0IHNpZGVMYWJlbCA9IHNpZGUgPT09ICdwbGF5ZXInID8gJ1x1ODFFQVx1OEVDRCcgOiAnXHU2NTc1XHU4RUNEJztcbiAgICBjb25zdCByb2xlTGFiZWwgPSB1bml0LmlzVmVoaWNsZSA/ICdcdTMwRDNcdTMwRkNcdTMwQUZcdTMwRUInIDogJ1x1MzBFNlx1MzBDQlx1MzBDM1x1MzBDOCc7XG4gICAgdGhpcy5lbFVuaXREZXRhaWxLaWNrZXIudGV4dENvbnRlbnQgPSBgJHtzaWRlTGFiZWx9JHtyb2xlTGFiZWx9IFx1RkY1QyBbJHt0aGlzLmVuZ2luZS5jZWxsTGFiZWwoY2VsbEluZGV4KX1dYDtcblxuICAgIGNvbnN0IGZ1bGxOYW1lID0gdW5pdC5pc1ZlaGljbGUgJiYgdW5pdC52ZWhpY2xlRGVmID8gdW5pdC52ZWhpY2xlRGVmLm5hbWUgOiB1bml0LmRlZi5uYW1lO1xuICAgIGNvbnN0IHNob3J0TmFtZSA9IHVuaXQuaXNWZWhpY2xlICYmIHVuaXQudmVoaWNsZURlZiA/IHVuaXQudmVoaWNsZURlZi5zaG9ydE5hbWUgOiB1bml0LmRlZi5zaG9ydE5hbWU7XG4gICAgdGhpcy5lbFVuaXREZXRhaWxUaXRsZS50ZXh0Q29udGVudCA9IGZ1bGxOYW1lO1xuXG4gICAgY29uc3QgZGFtYWdlZCA9IHVuaXQuaHAgPCB1bml0Lm1heEhwO1xuICAgIGNvbnN0IGF0QnVmZmVkID0gdW5pdC5iYXNlQXQgIT09IHVuZGVmaW5lZCAmJiB1bml0LmF0ID4gdW5pdC5iYXNlQXQ7XG4gICAgY29uc3QgYXREZWJ1ZmZlZCA9IHVuaXQuYmFzZUF0ICE9PSB1bmRlZmluZWQgJiYgdW5pdC5hdCA8IHVuaXQuYmFzZUF0O1xuICAgIGNvbnN0IGF0Tm90ZSA9XG4gICAgICBhdEJ1ZmZlZCAmJiB1bml0LmJhc2VBdCAhPT0gdW5kZWZpbmVkXG4gICAgICAgID8gYCAoXHU1N0ZBXHU2NzJDJHt1bml0LmJhc2VBdH0pYFxuICAgICAgICA6IGF0RGVidWZmZWQgJiYgdW5pdC5iYXNlQXQgIT09IHVuZGVmaW5lZFxuICAgICAgICA/IGAgKFx1NTdGQVx1NjcyQyR7dW5pdC5iYXNlQXR9KWBcbiAgICAgICAgOiAnJztcblxuICAgIGNvbnN0IGljb25TdHlsZSA9XG4gICAgICB1bml0LmlzVmVoaWNsZSAmJiB1bml0LnZlaGljbGVEZWYgPyBgc3R5bGU9XCJjb2xvcjoke3VuaXQudmVoaWNsZURlZi5hY2NlbnR9XCJgIDogJyc7XG4gICAgY29uc3QgaWNvblR5cGVDbGFzcyA9IHVuaXQuaXNWZWhpY2xlID8gJycgOiBgIHR5cGUtJHt1bml0LmF0dGFja1R5cGV9YDtcblxuICAgIGxldCBjb3N0U3RhdEh0bWwgPSAnJztcbiAgICBpZiAoIXVuaXQuaXNWZWhpY2xlKSB7XG4gICAgICBjb25zdCBlZmZDb3N0ID0gdGhpcy5lbmdpbmUuZ2V0RWZmZWN0aXZlQ2FyZENvc3QodW5pdC5kZWYsIHNpZGUpO1xuICAgICAgY29uc3QgY29zdFRleHQgPSBlZmZDb3N0ICE9PSB1bml0LmRlZi5jb3N0ID8gYCR7dW5pdC5kZWYuY29zdH1cdTIxOTIke2VmZkNvc3R9YCA6IGAke3VuaXQuZGVmLmNvc3R9YDtcbiAgICAgIGNvc3RTdGF0SHRtbCA9IGA8c3BhbiBjbGFzcz1cInVuaXQtZGV0YWlsLXN0YXQgc3RhdC1jb3N0XCI+XHUzMEIzXHUzMEI5XHUzMEM4ICR7Y29zdFRleHR9PC9zcGFuPmA7XG4gICAgfVxuXG4gICAgbGV0IGJhZGdlc0h0bWwgPSAnJztcbiAgICBsZXQgZGVzY0h0bWwgPSAnJztcbiAgICBsZXQgdHJhaXRzRGV0YWlsSHRtbCA9ICcnO1xuXG4gICAgaWYgKHVuaXQuaXNWZWhpY2xlICYmIHVuaXQudmVoaWNsZURlZikge1xuICAgICAgY29uc3QgdkRlZiA9IHVuaXQudmVoaWNsZURlZjtcbiAgICAgIGNvbnN0IGV4dHJhQmFkZ2VzOiBzdHJpbmdbXSA9IFtdO1xuICAgICAgaWYgKHZEZWYuZmlyc3RTdHJpa2UpIHtcbiAgICAgICAgZXh0cmFCYWRnZXMucHVzaCgnPHNwYW4gY2xhc3M9XCJjYXJkLXRyYWl0LXBpbGwgcGlsbC1maXJzdC1zdHJpa2UgdGlwLWJhZGdlXCIgZGF0YS10aXA9XCJmaXJzdF9zdHJpa2VcIj5cdTI2QTFcdTUxNDhcdTUyMzY8L3NwYW4+Jyk7XG4gICAgICB9XG4gICAgICBpZiAodkRlZi5hcm1vcikge1xuICAgICAgICBleHRyYUJhZGdlcy5wdXNoKGA8c3BhbiBjbGFzcz1cImNhcmQtdHJhaXQtcGlsbCBwaWxsLWFybW9yIHRpcC1iYWRnZVwiIGRhdGEtdGlwPVwiaGVhdnlfYXJtb3JcIj5cdUQ4M0RcdURFRTFcdTkxQ0RcdTg4QzUtJHt2RGVmLmFybW9yfTwvc3Bhbj5gKTtcbiAgICAgIH1cbiAgICAgIGJhZGdlc0h0bWwgPSBgXG4gICAgICAgIDxzcGFuIGNsYXNzPVwiY2FyZC1hdHRyLXBpbGwgcGlsbC1hdHRyLWdyb3VuZCB0aXAtYmFkZ2VcIiBkYXRhLXRpcD1cImdyb3VuZFwiPiR7QVRUUklCVVRFX0lDT04uZ3JvdW5kfSR7QVRUUklCVVRFX0xBQkVMLmdyb3VuZH08L3NwYW4+XG4gICAgICAgIDxzcGFuIGNsYXNzPVwiY2FyZC10eXBlLXBpbGwgcGlsbC10eXBlLWFvZSB0aXAtYmFkZ2VcIiBkYXRhLXRpcD1cImFvZVwiPiR7QVRUQUNLX1RZUEVfSUNPTi5hb2V9JHtBVFRBQ0tfVFlQRV9MQUJFTC5hb2V9PC9zcGFuPlxuICAgICAgICA8c3BhbiBjbGFzcz1cImNhcmQtcmFuZ2UtcGlsbCB0aXAtYmFkZ2VcIiBkYXRhLXRpcD1cImFyb3VuZFwiPiR7QVRUQUNLX1JBTkdFX0xBQkVMLmFyb3VuZH08L3NwYW4+XG4gICAgICAgICR7ZXh0cmFCYWRnZXMuam9pbignJyl9XG4gICAgICBgO1xuICAgICAgZGVzY0h0bWwgPSBgXG4gICAgICAgIDxkaXYgY2xhc3M9XCJ1bml0LWRldGFpbC1kZXNjLWJveFwiPlxuICAgICAgICAgIDxkaXY+JHt2RGVmLmRlc2N9PC9kaXY+XG4gICAgICAgICAgPGRpdiBjbGFzcz1cInVuaXQtZGV0YWlsLXRyYWRlb2ZmXCI+XG4gICAgICAgICAgICA8ZGl2IGNsYXNzPVwidmVoLW1lcml0XCI+XHUyNUIyIFx1NUYzN1x1MzA3Rlx1RkYxQSR7dkRlZi5tZXJpdH08L2Rpdj5cbiAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJ2ZWgtZGVtZXJpdFwiPlx1MjVCQyBcdTUyMzZcdTdEMDRcdUZGMUEke3ZEZWYuZGVtZXJpdH08L2Rpdj5cbiAgICAgICAgICA8L2Rpdj5cbiAgICAgICAgPC9kaXY+XG4gICAgICBgO1xuICAgIH0gZWxzZSB7XG4gICAgICBjb25zdCB0cmFpdHMgPSBnZXRDYXJkVHJhaXRCYWRnZXModW5pdC5kZWYpO1xuICAgICAgY29uc3QgdHJhaXRCYWRnZXNIdG1sID0gdHJhaXRzXG4gICAgICAgIC5tYXAoXG4gICAgICAgICAgKHQpID0+XG4gICAgICAgICAgICBgPHNwYW4gY2xhc3M9XCJjYXJkLXRyYWl0LXBpbGwgdGlwLWJhZGdlICR7dC5jc3NDbGFzcyA/PyAnJ31cIiBkYXRhLXRpcD1cIiR7dC50aXBLZXl9XCI+JHt0LnRleHR9PC9zcGFuPmBcbiAgICAgICAgKVxuICAgICAgICAuam9pbignJyk7XG4gICAgICBiYWRnZXNIdG1sID0gYFxuICAgICAgICA8c3BhbiBjbGFzcz1cImNhcmQtYXR0ci1waWxsIHBpbGwtYXR0ci0ke3VuaXQuYXR0cmlidXRlfSB0aXAtYmFkZ2VcIiBkYXRhLXRpcD1cIiR7dW5pdC5hdHRyaWJ1dGV9XCI+JHtBVFRSSUJVVEVfSUNPTlt1bml0LmF0dHJpYnV0ZV19JHtBVFRSSUJVVEVfTEFCRUxbdW5pdC5hdHRyaWJ1dGVdfTwvc3Bhbj5cbiAgICAgICAgPHNwYW4gY2xhc3M9XCJjYXJkLXR5cGUtcGlsbCBwaWxsLXR5cGUtJHt1bml0LmF0dGFja1R5cGV9IHRpcC1iYWRnZVwiIGRhdGEtdGlwPVwiJHt1bml0LmF0dGFja1R5cGV9XCI+JHtBVFRBQ0tfVFlQRV9JQ09OW3VuaXQuYXR0YWNrVHlwZV19JHtBVFRBQ0tfVFlQRV9MQUJFTFt1bml0LmF0dGFja1R5cGVdfTwvc3Bhbj5cbiAgICAgICAgPHNwYW4gY2xhc3M9XCJjYXJkLXJhbmdlLXBpbGwgdGlwLWJhZGdlXCIgZGF0YS10aXA9XCIke3VuaXQuYXR0YWNrUmFuZ2V9XCI+JHtBVFRBQ0tfUkFOR0VfTEFCRUxbdW5pdC5hdHRhY2tSYW5nZV19PC9zcGFuPlxuICAgICAgICAke3RyYWl0QmFkZ2VzSHRtbH1cbiAgICAgIGA7XG4gICAgICBkZXNjSHRtbCA9IGA8ZGl2IGNsYXNzPVwidW5pdC1kZXRhaWwtZGVzYy1ib3hcIj4ke3VuaXQuZGVmLmRlc2N9PC9kaXY+YDtcblxuICAgICAgLy8gU2hvdyBjb25jaXNlIGtleXdvcmQgZWZmZWN0IGV4cGxhbmF0aW9ucyBmb3IgZWFjaCB0cmFpdFxuICAgICAgY29uc3Qgc2VlbktleXMgPSBuZXcgU2V0PHN0cmluZz4oKTtcbiAgICAgIGNvbnN0IGRldGFpbEl0ZW1zOiBzdHJpbmdbXSA9IFtdO1xuICAgICAgZm9yIChjb25zdCB0IG9mIHRyYWl0cykge1xuICAgICAgICBpZiAoc2VlbktleXMuaGFzKHQudGlwS2V5KSkgY29udGludWU7XG4gICAgICAgIHNlZW5LZXlzLmFkZCh0LnRpcEtleSk7XG4gICAgICAgIGNvbnN0IHRpcCA9IGdldFRpcERlZih0LnRpcEtleSk7XG4gICAgICAgIGlmICh0aXApIHtcbiAgICAgICAgICBkZXRhaWxJdGVtcy5wdXNoKFxuICAgICAgICAgICAgYDxkaXYgY2xhc3M9XCJ1bml0LWRldGFpbC10cmFpdC1pdGVtXCI+PHN0cm9uZz4ke3RpcC5pY29ufSAke3RpcC5sYWJlbH1cdUZGMUE8L3N0cm9uZz4ke3RpcC5kZXRhaWxEZXNjfTwvZGl2PmBcbiAgICAgICAgICApO1xuICAgICAgICB9XG4gICAgICB9XG4gICAgICBpZiAoZGV0YWlsSXRlbXMubGVuZ3RoID4gMCkge1xuICAgICAgICB0cmFpdHNEZXRhaWxIdG1sID0gYDxkaXYgY2xhc3M9XCJ1bml0LWRldGFpbC10cmFpdHMtbGlzdFwiPiR7ZGV0YWlsSXRlbXMuam9pbignJyl9PC9kaXY+YDtcbiAgICAgIH1cbiAgICB9XG5cbiAgICB0aGlzLmVsVW5pdERldGFpbEJvZHkuaW5uZXJIVE1MID0gYFxuICAgICAgPGRpdiBjbGFzcz1cInVuaXQtZGV0YWlsLWhlcm8gc2lkZS0ke3NpZGV9XCI+XG4gICAgICAgIDxkaXYgY2xhc3M9XCJ1bml0LWRldGFpbC1pY29uJHtpY29uVHlwZUNsYXNzfVwiICR7aWNvblN0eWxlfT5cbiAgICAgICAgICAke3JlbmRlckNhcmRTdmdJY29uKHVuaXQuZGVmLmljb24pfVxuICAgICAgICA8L2Rpdj5cbiAgICAgICAgPGRpdiBjbGFzcz1cInVuaXQtZGV0YWlsLWlkZW50aXR5XCI+XG4gICAgICAgICAgPGRpdiBjbGFzcz1cInVuaXQtZGV0YWlsLW5hbWUtcm93XCI+XG4gICAgICAgICAgICA8c3BhbiBjbGFzcz1cInVuaXQtZGV0YWlsLWZ1bGxuYW1lXCI+JHtmdWxsTmFtZX08L3NwYW4+XG4gICAgICAgICAgICA8c3BhbiBjbGFzcz1cInVuaXQtZGV0YWlsLXNob3J0bmFtZVwiPlx1N0MyMVx1NjYxM1x1NTQwRFx1RkYxQSR7c2hvcnROYW1lfTwvc3Bhbj5cbiAgICAgICAgICA8L2Rpdj5cbiAgICAgICAgICA8ZGl2IGNsYXNzPVwidW5pdC1kZXRhaWwtc3RhdHMtcm93XCI+XG4gICAgICAgICAgICAke2Nvc3RTdGF0SHRtbH1cbiAgICAgICAgICAgIDxzcGFuIGNsYXNzPVwidW5pdC1kZXRhaWwtc3RhdCBzdGF0LWF0JHthdEJ1ZmZlZCA/ICcgYnVmZmVkJyA6IGF0RGVidWZmZWQgPyAnIGRlYnVmZmVkJyA6ICcnfVwiPkFUICR7dW5pdC5hdH0ke2F0Tm90ZX08L3NwYW4+XG4gICAgICAgICAgICA8c3BhbiBjbGFzcz1cInVuaXQtZGV0YWlsLXN0YXQgc3RhdC1ocCR7ZGFtYWdlZCA/ICcgZGFtYWdlZCcgOiAnJ31cIj5IUCAke3VuaXQuaHB9IC8gJHt1bml0Lm1heEhwfTwvc3Bhbj5cbiAgICAgICAgICA8L2Rpdj5cbiAgICAgICAgPC9kaXY+XG4gICAgICA8L2Rpdj5cbiAgICAgIDxkaXYgY2xhc3M9XCJ1bml0LWRldGFpbC1iYWRnZXNcIj4ke2JhZGdlc0h0bWx9PC9kaXY+XG4gICAgICAke2Rlc2NIdG1sfVxuICAgICAgJHt0cmFpdHNEZXRhaWxIdG1sfVxuICAgIGA7XG5cbiAgICAvLyBBY3Rpb24gYnV0dG9uc1xuICAgIHRoaXMuZWxVbml0RGV0YWlsQWN0aW9ucy5pbm5lckhUTUwgPSAnJztcbiAgICBjb25zdCBjYW5NYW5hZ2VQbGF5ZXJVbml0ID1cbiAgICAgIHNpZGUgPT09ICdwbGF5ZXInICYmXG4gICAgICAhdW5pdC5pc1ZlaGljbGUgJiZcbiAgICAgIHRoaXMuZW5naW5lLnNjcmVlbiA9PT0gJ3BsYXlpbmcnICYmXG4gICAgICB0aGlzLmVuZ2luZS5waGFzZSA9PT0gJ2RlcGxveSc7XG5cbiAgICBpZiAoY2FuTWFuYWdlUGxheWVyVW5pdCkge1xuICAgICAgaWYgKHVuaXQuanVzdERlcGxveWVkKSB7XG4gICAgICAgIGNvbnN0IHJlZnVuZCA9IHVuaXQucGFpZENvc3QgPz8gdGhpcy5lbmdpbmUuZ2V0RWZmZWN0aXZlQ2FyZENvc3QodW5pdC5kZWYsICdwbGF5ZXInKTtcbiAgICAgICAgY29uc3QgYnRuUmVjYWxsID0gZG9jdW1lbnQuY3JlYXRlRWxlbWVudCgnYnV0dG9uJyk7XG4gICAgICAgIGJ0blJlY2FsbC50eXBlID0gJ2J1dHRvbic7XG4gICAgICAgIGJ0blJlY2FsbC5jbGFzc05hbWUgPSAncHJpbWFyeS1jdGEnO1xuICAgICAgICBidG5SZWNhbGwudGV4dENvbnRlbnQgPSBgXHU2MjRCXHU2NzJEXHUzMDZCXHU2MjNCXHUzMDU5XHVGRjA4XHUzMEIzXHUzMEI5XHUzMEM4ICske3JlZnVuZH0gXHU4RkQ0XHU5MDg0XHVGRjA5YDtcbiAgICAgICAgYnRuUmVjYWxsLmFkZEV2ZW50TGlzdGVuZXIoJ2NsaWNrJywgKCkgPT4ge1xuICAgICAgICAgIHNvdW5kLnVubG9jaygpO1xuICAgICAgICAgIHRoaXMuY2xvc2VVbml0RGV0YWlsTW9kYWwoKTtcbiAgICAgICAgICB0aGlzLnJlY2FsbFVuaXQoY2VsbEluZGV4KTtcbiAgICAgICAgfSk7XG4gICAgICAgIHRoaXMuZWxVbml0RGV0YWlsQWN0aW9ucy5hcHBlbmRDaGlsZChidG5SZWNhbGwpO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgY29uc3QgY2hlY2sgPSB0aGlzLmVuZ2luZS5jYW5EaXNtaXNzUGxheWVyVW5pdChjZWxsSW5kZXgpO1xuICAgICAgICBpZiAoIWNoZWNrLm9rKSB7XG4gICAgICAgICAgY29uc3Qgbm90ZSA9IGRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoJ2RpdicpO1xuICAgICAgICAgIG5vdGUuY2xhc3NOYW1lID0gJ3VuaXQtZGV0YWlsLW5vdGUnO1xuICAgICAgICAgIG5vdGUudGV4dENvbnRlbnQgPVxuICAgICAgICAgICAgY2hlY2sucmVhc29uID8/IGBcdTgxRUFcdThFQ0RcdTMwRDNcdTMwRkNcdTMwQUZcdTMwRUJIUFx1NEUwRFx1OERCM1x1RkYwOEhQJHtjaGVjay5ocENvc3QgKyAxfVx1NEVFNVx1NEUwQVx1MzA0Q1x1NUZDNVx1ODk4MVx1RkYwOVx1MzA2RVx1MzA1Rlx1MzA4MVx1NjRBNFx1OTAwMFx1MzA2N1x1MzA0RFx1MzA3RVx1MzA1Qlx1MzA5M1x1MzAwMmA7XG4gICAgICAgICAgdGhpcy5lbFVuaXREZXRhaWxBY3Rpb25zLmFwcGVuZENoaWxkKG5vdGUpO1xuICAgICAgICB9XG4gICAgICAgIGNvbnN0IGJ0blJldHJlYXQgPSBkb2N1bWVudC5jcmVhdGVFbGVtZW50KCdidXR0b24nKTtcbiAgICAgICAgYnRuUmV0cmVhdC50eXBlID0gJ2J1dHRvbic7XG4gICAgICAgIGJ0blJldHJlYXQuY2xhc3NOYW1lID0gJ2Rhbmdlci1jdGEnO1xuICAgICAgICBidG5SZXRyZWF0LnRleHRDb250ZW50ID0gYFx1NjRBNFx1OTAwMFx1MzA1OVx1MzA4Qlx1RkYwOEhQIC0ke2NoZWNrLmhwQ29zdH1cdUZGMDlgO1xuICAgICAgICBidG5SZXRyZWF0LmRpc2FibGVkID0gIWNoZWNrLm9rO1xuICAgICAgICBidG5SZXRyZWF0LmFkZEV2ZW50TGlzdGVuZXIoJ2NsaWNrJywgKCkgPT4ge1xuICAgICAgICAgIHNvdW5kLnVubG9jaygpO1xuICAgICAgICAgIHRoaXMuY2xvc2VVbml0RGV0YWlsTW9kYWwoKTtcbiAgICAgICAgICB0aGlzLm9wZW5EaXNtaXNzTW9kYWwoY2VsbEluZGV4KTtcbiAgICAgICAgfSk7XG4gICAgICAgIHRoaXMuZWxVbml0RGV0YWlsQWN0aW9ucy5hcHBlbmRDaGlsZChidG5SZXRyZWF0KTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICBzb3VuZC5wbGF5U2VsZWN0KCk7XG4gICAgdGhpcy5lbFVuaXREZXRhaWxNb2RhbC5jbGFzc0xpc3QucmVtb3ZlKCdoaWRkZW4nKTtcbiAgICB0aGlzLnVwZGF0ZVR1dG9yaWFsVUkoKTtcbiAgICB0aGlzLnN5bmNXaW5kb3dTdGF0ZSgpO1xuICB9XG5cbiAgcHJpdmF0ZSBjbG9zZVVuaXREZXRhaWxNb2RhbCgpOiB2b2lkIHtcbiAgICB0aGlzLnVuaXREZXRhaWxUYXJnZXQgPSBudWxsO1xuICAgIHRoaXMuaGlkZVRpcFBvcG92ZXIoKTtcbiAgICBpZiAodGhpcy5lbFVuaXREZXRhaWxNb2RhbCkge1xuICAgICAgdGhpcy5lbFVuaXREZXRhaWxNb2RhbC5jbGFzc0xpc3QuYWRkKCdoaWRkZW4nKTtcbiAgICB9XG4gICAgdGhpcy51cGRhdGVUdXRvcmlhbFVJKCk7XG4gICAgdGhpcy5zeW5jV2luZG93U3RhdGUoKTtcbiAgfVxuXG4gIHB1YmxpYyBkZXBsb3lDYXJkKGhhbmRJbmRleDogbnVtYmVyLCBjZWxsSW5kZXg6IG51bWJlcik6IGJvb2xlYW4ge1xuICAgIGNvbnN0IHVuaXQgPSB0aGlzLmVuZ2luZS5kZXBsb3lQbGF5ZXJDYXJkKGhhbmRJbmRleCwgY2VsbEluZGV4KTtcbiAgICBpZiAoIXVuaXQpIHJldHVybiBmYWxzZTtcblxuICAgIHNvdW5kLnBsYXlEZXBsb3koKTtcbiAgICBjb25zdCBwb3MgPSB0aGlzLmdldENlbGxDZW50ZXIoJ3BsYXllcicsIGNlbGxJbmRleCk7XG4gICAgdGhpcy52Znguc3Bhd25EZXBsb3lFZmZlY3QocG9zLngsIHBvcy55LCAncGxheWVyJyk7XG4gICAgdGhpcy5oaWRlSW5zcGVjdCgpO1xuXG4gICAgaWYgKCF0aGlzLnR1dG9yaWFsU2tpcHBlZCAmJiB0aGlzLmVuZ2luZS5zdGFnZSA9PT0gMSkge1xuICAgICAgaWYgKFxuICAgICAgICB0aGlzLmVuZ2luZS50dXJuID09PSAxICYmXG4gICAgICAgICh0aGlzLnR1dG9yaWFsU3RlcCA9PT0gJ3QxX3ZlaGljbGUnIHx8XG4gICAgICAgICAgdGhpcy50dXRvcmlhbFN0ZXAgPT09ICd0MV9oYW5kJyB8fFxuICAgICAgICAgIHRoaXMudHV0b3JpYWxTdGVwID09PSAndDFfZGVwbG95JylcbiAgICAgICkge1xuICAgICAgICB0aGlzLnR1dG9yaWFsU3RlcCA9ICd0Ml9iYXR0bGVfYnRuJztcbiAgICAgIH0gZWxzZSBpZiAodGhpcy50dXRvcmlhbFN0ZXAgPT09ICd0NF90dXJuX2VuZCcpIHtcbiAgICAgICAgdGhpcy5tYXJrVHV0b3JpYWxDb21wbGV0ZWQoKTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICB0aGlzLnJlbmRlckFsbCgpO1xuICAgIHJldHVybiB0cnVlO1xuICB9XG5cbiAgcHVibGljIHJlY2FsbFVuaXQoY2VsbEluZGV4OiBudW1iZXIpOiBib29sZWFuIHtcbiAgICBjb25zdCB1bml0ID0gdGhpcy5lbmdpbmUucmVjYWxsUGxheWVyVW5pdChjZWxsSW5kZXgpO1xuICAgIGlmICghdW5pdCkgcmV0dXJuIGZhbHNlO1xuXG4gICAgc291bmQucGxheVVuZG8oKTtcbiAgICBjb25zdCByZWZ1bmQgPSB1bml0LnBhaWRDb3N0ID8/IHRoaXMuZW5naW5lLmdldEVmZmVjdGl2ZUNhcmRDb3N0KHVuaXQuZGVmLCAncGxheWVyJyk7XG4gICAgY29uc3QgcG9zID0gdGhpcy5nZXRDZWxsQ2VudGVyKCdwbGF5ZXInLCBjZWxsSW5kZXgpO1xuICAgIHRoaXMudmZ4LnNwYXduRGFtYWdlVGV4dChwb3MueCwgcG9zLnksIGArJHtyZWZ1bmR9YCwgJyM0ZGZmYjgnLCAnXHU2MjRCXHU2NzJEXHUzMDc4XHU2MjNCXHUzMDU5Jyk7XG4gICAgdGhpcy5zaG93SW5zcGVjdChgXHUzMDBDJHt1bml0LmRlZi5uYW1lfVx1MzAwRFx1MzA5Mlx1NjI0Qlx1NjcyRFx1MzA2Qlx1NjIzQlx1MzA1N1x1MzA3RVx1MzA1N1x1MzA1Rlx1RkYwOFx1MzBCM1x1MzBCOVx1MzBDOCArJHtyZWZ1bmR9IFx1OEZENFx1OTA4NFx1RkYwOVx1MzAwMmApO1xuICAgIHRoaXMucmVuZGVyQWxsKCk7XG4gICAgcmV0dXJuIHRydWU7XG4gIH1cblxuICBwcml2YXRlIG9wZW5EaXNtaXNzTW9kYWwoY2VsbEluZGV4OiBudW1iZXIpOiB2b2lkIHtcbiAgICBjb25zdCB1bml0ID0gdGhpcy5lbmdpbmUucGxheWVyQm9hcmRbY2VsbEluZGV4XTtcbiAgICBpZiAoIXVuaXQgfHwgdW5pdC5pc1ZlaGljbGUgfHwgdW5pdC5qdXN0RGVwbG95ZWQpIHJldHVybjtcblxuICAgIHRoaXMucGVuZGluZ0Rpc21pc3NDZWxsID0gY2VsbEluZGV4O1xuICAgIGNvbnN0IGNoZWNrID0gdGhpcy5lbmdpbmUuY2FuRGlzbWlzc1BsYXllclVuaXQoY2VsbEluZGV4KTtcbiAgICBjb25zdCBwSHAgPSB0aGlzLmVuZ2luZS5nZXRQbGF5ZXJWZWhpY2xlSHAoKTtcbiAgICBjb25zdCBwTWF4ID0gdGhpcy5lbmdpbmUuZ2V0UGxheWVyVmVoaWNsZU1heEhwKCk7XG4gICAgY29uc3QgaHBDb3N0ID0gY2hlY2suaHBDb3N0O1xuXG4gICAgdGhpcy5lbERpc21pc3NVbml0SW5mby50ZXh0Q29udGVudCA9IGBbJHt0aGlzLmVuZ2luZS5jZWxsTGFiZWwoY2VsbEluZGV4KX1dICR7dW5pdC5kZWYubmFtZX1cdUZGMDhBVCAke3VuaXQuYXR9IC8gSFAgJHt1bml0LmhwfS8ke3VuaXQubWF4SHB9XHVGRjA5YDtcbiAgICB0aGlzLmVsQnRuRGlzbWlzc0NvbmZpcm0udGV4dENvbnRlbnQgPSBgXHU1RjM3XHU1MjM2XHU2RDg4XHU1M0JCXHUzMDU5XHUzMDhCXHVGRjA4SFAgLSR7aHBDb3N0fVx1RkYwOWA7XG5cbiAgICBpZiAoY2hlY2sub2spIHtcbiAgICAgIHRoaXMuZWxEaXNtaXNzRGVzYy50ZXh0Q29udGVudCA9XG4gICAgICAgIGBcdTgxRUFcdThFQ0RcdTMwRDNcdTMwRkNcdTMwQUZcdTMwRUJcdTMwNkVIUFx1MzA5MiAke2hwQ29zdH0gXHU2RDg4XHU4Q0JCXHUzMDU3XHUzMDY2XHUzMDAxXHUzMDUzXHUzMDZFXHUzMEU2XHUzMENCXHUzMEMzXHUzMEM4XHUzMDkyXHU1RjM3XHU1MjM2XHU2RDg4XHU1M0JCXHUzMDU3XHUzMDdFXHUzMDU5XHUzMDRCXHVGRjFGXHU2RDg4XHU1M0JCXHUzMDU3XHUzMDVGXHUzMERFXHUzMEI5XHUzMDZGXHU3QTdBXHUzMDREXHUzMERFXHUzMEI5XHUzMDZCXHUzMDZBXHUzMDhBXHUzMDAxXHUzMDUzXHUzMDZFXHUzMEJGXHUzMEZDXHUzMEYzXHU0RTJEXHUzMDZCXHU2NUIwXHUzMDU3XHUzMDQ0XHUzMEU2XHUzMENCXHUzMEMzXHUzMEM4XHUzMDkyXHU5MTREXHU3RjZFXHUzMDY3XHUzMDREXHUzMDdFXHUzMDU5XHUzMDAyYDtcbiAgICAgIHRoaXMuZWxEaXNtaXNzSHBQcmV2aWV3LnRleHRDb250ZW50ID0gYFx1ODFFQVx1OEVDRFx1MzBEM1x1MzBGQ1x1MzBBRlx1MzBFQiBIUFx1RkYxQSR7cEhwfSBcdTIxOTIgJHtwSHAgLSBocENvc3R9IC8gJHtwTWF4fWA7XG4gICAgICB0aGlzLmVsRGlzbWlzc0hwUHJldmlldy5jbGFzc0xpc3QucmVtb3ZlKCdibG9ja2VkJyk7XG4gICAgICB0aGlzLmVsQnRuRGlzbWlzc0NvbmZpcm0uY2xhc3NMaXN0LnJlbW92ZSgnaGlkZGVuJyk7XG4gICAgICB0aGlzLmVsQnRuRGlzbWlzc0NhbmNlbC50ZXh0Q29udGVudCA9ICdcdTMwQURcdTMwRTNcdTMwRjNcdTMwQkJcdTMwRUInO1xuICAgIH0gZWxzZSB7XG4gICAgICB0aGlzLmVsRGlzbWlzc0Rlc2MudGV4dENvbnRlbnQgPVxuICAgICAgICBjaGVjay5yZWFzb24gPz8gYFx1ODFFQVx1OEVDRFx1MzBEM1x1MzBGQ1x1MzBBRlx1MzBFQlx1MzA2RUhQXHUzMDRDXHU0RTBEXHU4REIzXHUzMDU3XHUzMDY2XHUzMDQ0XHUzMDhCXHUzMDVGXHUzMDgxXHUzMDAxXHU1RjM3XHU1MjM2XHU2RDg4XHU1M0JCXHUzMDZGXHU1QjlGXHU4ODRDXHUzMDY3XHUzMDREXHUzMDdFXHUzMDVCXHUzMDkzXHUzMDAyYDtcbiAgICAgIHRoaXMuZWxEaXNtaXNzSHBQcmV2aWV3LnRleHRDb250ZW50ID0gYFx1ODFFQVx1OEVDRFx1MzBEM1x1MzBGQ1x1MzBBRlx1MzBFQiBIUFx1RkYxQSR7cEhwfSAvICR7cE1heH1cdUZGMDhIUCR7aHBDb3N0ICsgMX1cdTRFRTVcdTRFMEFcdTMwNENcdTVGQzVcdTg5ODFcdUZGMDlgO1xuICAgICAgdGhpcy5lbERpc21pc3NIcFByZXZpZXcuY2xhc3NMaXN0LmFkZCgnYmxvY2tlZCcpO1xuICAgICAgdGhpcy5lbEJ0bkRpc21pc3NDb25maXJtLmNsYXNzTGlzdC5hZGQoJ2hpZGRlbicpO1xuICAgICAgdGhpcy5lbEJ0bkRpc21pc3NDYW5jZWwudGV4dENvbnRlbnQgPSAnXHU5NTg5XHUzMDU4XHUzMDhCJztcbiAgICB9XG5cbiAgICBzb3VuZC5wbGF5U2VsZWN0KCk7XG4gICAgdGhpcy5lbERpc21pc3NNb2RhbC5jbGFzc0xpc3QucmVtb3ZlKCdoaWRkZW4nKTtcbiAgfVxuXG4gIHByaXZhdGUgY2xvc2VEaXNtaXNzTW9kYWwoKTogdm9pZCB7XG4gICAgdGhpcy5wZW5kaW5nRGlzbWlzc0NlbGwgPSBudWxsO1xuICAgIGlmICh0aGlzLmVsRGlzbWlzc01vZGFsKSB7XG4gICAgICB0aGlzLmVsRGlzbWlzc01vZGFsLmNsYXNzTGlzdC5hZGQoJ2hpZGRlbicpO1xuICAgIH1cbiAgfVxuXG4gIHB1YmxpYyBkaXNtaXNzVW5pdChjZWxsSW5kZXg6IG51bWJlcik6IGJvb2xlYW4ge1xuICAgIGNvbnN0IGhwQ29zdCA9IHRoaXMuZW5naW5lLmdldERpc21pc3NIcENvc3QoKTtcbiAgICBjb25zdCB1bml0ID0gdGhpcy5lbmdpbmUuZGlzbWlzc1BsYXllclVuaXQoY2VsbEluZGV4KTtcbiAgICBpZiAoIXVuaXQpIHJldHVybiBmYWxzZTtcblxuICAgIHNvdW5kLnBsYXlIaXQodHJ1ZSk7XG4gICAgY29uc3QgY2VsbFBvcyA9IHRoaXMuZ2V0Q2VsbENlbnRlcigncGxheWVyJywgY2VsbEluZGV4KTtcbiAgICB0aGlzLnZmeC5zcGF3bkRhbWFnZVRleHQoY2VsbFBvcy54LCBjZWxsUG9zLnksICdcdTZEODhcdTUzQkInLCAnI2ZmOGM5YicsICdcdTdBN0FcdTMwNERcdTMwREVcdTMwQjlcdTc4QkFcdTRGREQnKTtcblxuICAgIGNvbnN0IHZlaFBvcyA9IHRoaXMuZ2V0Q2VsbENlbnRlcigncGxheWVyJywgQ0VOVEVSX0NFTEwpO1xuICAgIHRoaXMudmZ4LnNwYXduRGFtYWdlVGV4dCh2ZWhQb3MueCwgdmVoUG9zLnksIGAtJHtocENvc3R9YCwgJyNmZmQxNjYnLCAnXHU1RjM3XHU1MjM2XHU2RDg4XHU1M0JCXHU0RUUzXHU1MTFGJyk7XG4gICAgdGhpcy52ZWhpY2xlRmxhc2hUaW1lci5wbGF5ZXIgPSAwLjM2O1xuICAgIHRoaXMudXBkYXRlVmVoaWNsZUZsYXNoKCk7XG5cbiAgICB0aGlzLnNob3dJbnNwZWN0KFxuICAgICAgYFx1ODFFQVx1OEVDRFx1MzBEM1x1MzBGQ1x1MzBBRlx1MzBFQkhQXHUzMDkyJHtocENvc3R9XHU2RDg4XHU4Q0JCXHUzMDU3XHUzMDAxWyR7dGhpcy5lbmdpbmUuY2VsbExhYmVsKGNlbGxJbmRleCl9XSBcdTMwNkVcdTMwMEMke3VuaXQuZGVmLm5hbWV9XHUzMDBEXHUzMDkyXHU1RjM3XHU1MjM2XHU2RDg4XHU1M0JCXHUzMDU3XHUzMDdFXHUzMDU3XHUzMDVGXHUzMDAyYFxuICAgICk7XG4gICAgdGhpcy5yZW5kZXJBbGwoKTtcbiAgICByZXR1cm4gdHJ1ZTtcbiAgfVxuXG4gIHB1YmxpYyBzdGFydEJhdHRsZVBoYXNlKCk6IHZvaWQge1xuICAgIGlmICh0aGlzLmVuZ2luZS5zY3JlZW4gIT09ICdwbGF5aW5nJyB8fCB0aGlzLmVuZ2luZS5waGFzZSAhPT0gJ2RlcGxveScpIHJldHVybjtcbiAgICB0aGlzLmNsb3NlRGlzbWlzc01vZGFsKCk7XG4gICAgdGhpcy5jbG9zZVVuaXREZXRhaWxNb2RhbCgpO1xuICAgIHRoaXMuY2xvc2VEZWNrTW9kYWwoKTtcbiAgICB0aGlzLmhpZGVUaXBQb3BvdmVyKCk7XG4gICAgdGhpcy5lbmdpbmUuc2VsZWN0ZWRIYW5kSW5kZXggPSBudWxsO1xuICAgIHRoaXMuaGlkZUluc3BlY3QoKTtcblxuICAgIGlmICghdGhpcy50dXRvcmlhbFNraXBwZWQgJiYgdGhpcy5lbmdpbmUuc3RhZ2UgPT09IDEpIHtcbiAgICAgIGlmIChcbiAgICAgICAgdGhpcy5lbmdpbmUudHVybiA9PT0gMSAmJlxuICAgICAgICAodGhpcy50dXRvcmlhbFN0ZXAgPT09ICd0MV92ZWhpY2xlJyB8fFxuICAgICAgICAgIHRoaXMudHV0b3JpYWxTdGVwID09PSAndDFfaGFuZCcgfHxcbiAgICAgICAgICB0aGlzLnR1dG9yaWFsU3RlcCA9PT0gJ3QxX2RlcGxveScgfHxcbiAgICAgICAgICB0aGlzLnR1dG9yaWFsU3RlcCA9PT0gJ3QyX2JhdHRsZV9idG4nKVxuICAgICAgKSB7XG4gICAgICAgIHRoaXMudHV0b3JpYWxTdGVwID0gJ3QzX2NsYXNoXzEnO1xuICAgICAgfSBlbHNlIGlmICh0aGlzLnR1dG9yaWFsU3RlcCA9PT0gJ3Q0X3R1cm5fZW5kJykge1xuICAgICAgICB0aGlzLm1hcmtUdXRvcmlhbENvbXBsZXRlZCgpO1xuICAgICAgfVxuICAgIH1cblxuICAgIHRoaXMuZW5naW5lLnNuYXBzaG90VHVyblN0YXJ0VmVoaWNsZUhwKCk7XG4gICAgdGhpcy5lbmdpbmUucGhhc2UgPSAnY3B1X2RlcGxveSc7XG4gICAgdGhpcy5waGFzZVRpbWVyID0gMC4zNTtcbiAgICB0aGlzLmVuZ2luZS5hZGRMb2coYFx1MjAxNVx1MjAxNSBcdTMwQkZcdTMwRkNcdTMwRjMgJHt0aGlzLmVuZ2luZS50dXJufSBcdTRFQTRcdTYyMjZcdTk1OEJcdTU5Q0JcdUZGMDEgXHUyMDE1XHUyMDE1YCwgJ3N5c3RlbScpO1xuICAgIHNvdW5kLnBsYXlTZWxlY3QoKTtcbiAgICB0aGlzLnJlbmRlckFsbCgpO1xuICB9XG5cbiAgcHJpdmF0ZSBleGVjdXRlQ3B1RGVwbG95KCk6IHZvaWQge1xuICAgIGNvbnN0IGRlcGxveWVkID0gdGhpcy5lbmdpbmUucGVyZm9ybUNwdURlcGxveSgpO1xuICAgIGZvciAoY29uc3QgdSBvZiBkZXBsb3llZCkge1xuICAgICAgY29uc3QgcG9zID0gdGhpcy5nZXRDZWxsQ2VudGVyKCdlbmVteScsIHUuY2VsbEluZGV4KTtcbiAgICAgIHRoaXMudmZ4LnNwYXduRGVwbG95RWZmZWN0KHBvcy54LCBwb3MueSwgJ2VuZW15Jyk7XG4gICAgfVxuICAgIGlmIChkZXBsb3llZC5sZW5ndGggPiAwKSB7XG4gICAgICBzb3VuZC5wbGF5RGVwbG95KCk7XG4gICAgfVxuXG4gICAgY29uc3QgeyBwbGF5ZXJGYWNpbmcsIGVuZW15RmFjaW5nIH0gPSB0aGlzLmVuZ2luZS5waWNrUmFuZG9tRmFjaW5ncygpO1xuICAgIGNvbnN0IHZlcnRpY2FsID0gdGhpcy5pc1ZlcnRpY2FsQ2xhc2hMYXlvdXQoKTtcbiAgICBjb25zdCBwUm90ID0gZ2V0Qm9hcmRSb3RhdGlvbkRlZygncGxheWVyJywgcGxheWVyRmFjaW5nLCB2ZXJ0aWNhbCk7XG4gICAgY29uc3QgZVJvdCA9IGdldEJvYXJkUm90YXRpb25EZWcoJ2VuZW15JywgZW5lbXlGYWNpbmcsIHZlcnRpY2FsKTtcbiAgICB0aGlzLnNldEJvYXJkUm90YXRpb24ocFJvdCwgZVJvdCwgdHJ1ZSk7XG4gICAgc291bmQucGxheVJvdGF0ZShmYWxzZSk7XG5cbiAgICBjb25zdCB2c1JlY3QgPSB0aGlzLmVsVnNEaXZpZGVyLmdldEJvdW5kaW5nQ2xpZW50UmVjdCgpO1xuICAgIGlmICh2c1JlY3Qud2lkdGggPiAwKSB7XG4gICAgICB0aGlzLnZmeC5zcGF3bkZhY2luZ0NsYXNoKFxuICAgICAgICB2c1JlY3QubGVmdCArIHZzUmVjdC53aWR0aCAvIDIsXG4gICAgICAgIHZzUmVjdC50b3AgKyB2c1JlY3QuaGVpZ2h0IC8gMixcbiAgICAgICAgdmVydGljYWwgPyBNYXRoLm1heCgxNjAsIHZzUmVjdC53aWR0aCAqIDEuMSkgOiBNYXRoLm1heCgxNjAsIE1hdGgubWluKHZzUmVjdC53aWR0aCwgdnNSZWN0LmhlaWdodCkgKiAxLjQpLFxuICAgICAgICB2ZXJ0aWNhbFxuICAgICAgKTtcbiAgICB9XG5cbiAgICB0aGlzLmVuZ2luZS5waGFzZSA9ICdmYWNpbmdfcmV2ZWFsJztcbiAgICB0aGlzLnBoYXNlVGltZXIgPSB0aGlzLnR1dG9yaWFsU3RlcCA9PT0gJ3QzX2NsYXNoXzEnID8gMS44NSA6IDAuOTI7XG4gICAgdGhpcy5yZW5kZXJBbGwoKTtcbiAgfVxuXG4gIHByaXZhdGUgYmVnaW5Db21iYXRFeGNoYW5nZSgpOiB2b2lkIHtcbiAgICB0aGlzLnN5bmNCb2FyZENlbnRlcnMoKTtcbiAgICB0aGlzLmVuZ2luZS5waGFzZSA9ICdiYXR0bGUnO1xuICAgIGlmICh0aGlzLnR1dG9yaWFsU3RlcCA9PT0gJ3QzX2NsYXNoXzEnKSB7XG4gICAgICB0aGlzLnR1dG9yaWFsU3RlcCA9ICd0M19jbGFzaF8yJztcbiAgICB9XG4gICAgdGhpcy5iYXR0bGVRdWV1ZSA9IHRoaXMuZW5naW5lLmdldFR1cm5Db21iYXRRdWV1ZSgpO1xuICAgIHRoaXMuYmF0dGxlU3RlcFRpbWVyID0gMC4yMjtcbiAgICB0aGlzLnJlbmRlckFsbCgpO1xuICB9XG5cbiAgcHJpdmF0ZSBzdGVwQmF0dGxlUXVldWUoKTogdm9pZCB7XG4gICAgd2hpbGUgKHRoaXMuYmF0dGxlUXVldWUubGVuZ3RoID4gMCkge1xuICAgICAgY29uc3QgbmV4dCA9IHRoaXMuYmF0dGxlUXVldWUuc2hpZnQoKSE7XG4gICAgICBjb25zdCBldiA9IHRoaXMuZW5naW5lLnJlc29sdmVTaW5nbGVBdHRhY2sobmV4dC51aWQsIG5leHQuc2lkZSk7XG4gICAgICBpZiAoIWV2KSBjb250aW51ZTtcblxuICAgICAgdGhpcy5hY3RpdmVBdHRhY2tlciA9IHtcbiAgICAgICAgc2lkZTogZXYuYXR0YWNrZXJTaWRlLFxuICAgICAgICBjZWxsOiBldi5hdHRhY2tlckNlbGwsXG4gICAgICAgIGF0dGFja1R5cGU6IGV2LmF0dGFja1R5cGUsXG4gICAgICB9O1xuICAgICAgdGhpcy5lbmdpbmUuYWRkTG9nKGV2LmxvZ1RleHQsIGV2LmxvZ0tpbmQpO1xuICAgICAgaWYgKGV2LmV4dHJhTG9ncykge1xuICAgICAgICBmb3IgKGNvbnN0IGV4IG9mIGV2LmV4dHJhTG9ncykge1xuICAgICAgICAgIHRoaXMuZW5naW5lLmFkZExvZyhleC50ZXh0LCBleC5raW5kKTtcbiAgICAgICAgfVxuICAgICAgfVxuXG4gICAgICBpZiAoZXYuaGl0cy5sZW5ndGggPiAwKSB7XG4gICAgICAgIGlmIChldi5hdHRhY2tUeXBlID09PSAnbWVsZWUnKSBzb3VuZC5wbGF5TWVsZWUoKTtcbiAgICAgICAgZWxzZSBpZiAoZXYuYXR0YWNrVHlwZSA9PT0gJ3JhbmdlZCcpIHNvdW5kLnBsYXlSYW5nZWQoKTtcbiAgICAgICAgZWxzZSBzb3VuZC5wbGF5QW9lKCk7XG5cbiAgICAgICAgY29uc3QgZnJvbSA9IHRoaXMuZ2V0Q2VsbENlbnRlcihldi5hdHRhY2tlclNpZGUsIGV2LmF0dGFja2VyQ2VsbCk7XG4gICAgICAgIGV2LmhpdHMuZm9yRWFjaCgoaGl0KSA9PiB7XG4gICAgICAgICAgY29uc3QgdG8gPSB0aGlzLmdldENlbGxDZW50ZXIoaGl0LnNpZGUsIGhpdC5jZWxsKTtcbiAgICAgICAgICB0aGlzLnZmeC5zcGF3bkF0dGFja0VmZmVjdChcbiAgICAgICAgICAgIGZyb20ueCxcbiAgICAgICAgICAgIGZyb20ueSxcbiAgICAgICAgICAgIHRvLngsXG4gICAgICAgICAgICB0by55LFxuICAgICAgICAgICAgZXYuYXR0YWNrVHlwZSxcbiAgICAgICAgICAgIGV2LmF0dGFja2VyU2lkZSxcbiAgICAgICAgICAgIGV2LmF0dGFja2VySXNWZWhpY2xlLFxuICAgICAgICAgICAgKCkgPT4ge1xuICAgICAgICAgICAgICBzb3VuZC5wbGF5SGl0KGhpdC5raWxsZWQgfHwgaGl0LmNlbGwgPT09IENFTlRFUl9DRUxMKTtcbiAgICAgICAgICAgICAgY29uc3QgY29sb3IgPVxuICAgICAgICAgICAgICAgIGhpdC5jZWxsID09PSBDRU5URVJfQ0VMTFxuICAgICAgICAgICAgICAgICAgPyAnI2ZmZDE2NidcbiAgICAgICAgICAgICAgICAgIDogZXYuYXR0YWNrZXJTaWRlID09PSAncGxheWVyJ1xuICAgICAgICAgICAgICAgICAgPyAnIzZjZThmZidcbiAgICAgICAgICAgICAgICAgIDogJyNmZjcwODQnO1xuICAgICAgICAgICAgICBjb25zdCBzdWIgPSBoaXQua2lsbGVkID8gJ1x1NjQ4M1x1NzgzNCEnIDogaGl0LmJvbnVzVGV4dDtcbiAgICAgICAgICAgICAgdGhpcy52Znguc3Bhd25EYW1hZ2VUZXh0KHRvLngsIHRvLnksIGAtJHtoaXQuYW1vdW50fWAsIGNvbG9yLCBzdWIpO1xuICAgICAgICAgICAgICB0aGlzLmhpdENlbGxzLmFkZChgJHtoaXQuc2lkZX06JHtoaXQuY2VsbH1gKTtcbiAgICAgICAgICAgICAgdGhpcy5oaXRDbGVhclRpbWVyID0gMC4zNDtcbiAgICAgICAgICAgICAgaWYgKGhpdC5jZWxsID09PSBDRU5URVJfQ0VMTCkge1xuICAgICAgICAgICAgICAgIHRoaXMudmVoaWNsZUZsYXNoVGltZXJbaGl0LnNpZGVdID0gMC4zODtcbiAgICAgICAgICAgICAgICB0aGlzLnVwZGF0ZVZlaGljbGVGbGFzaCgpO1xuICAgICAgICAgICAgICB9XG4gICAgICAgICAgICAgIHRoaXMucmVuZGVyR3JpZHMoKTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgICApO1xuICAgICAgICB9KTtcbiAgICAgIH1cblxuICAgICAgY29uc3Qgb3V0Y29tZSA9IHRoaXMuZW5naW5lLmNoZWNrT3V0Y29tZSgpO1xuICAgICAgdGhpcy5yZW5kZXJBbGwoKTtcblxuICAgICAgaWYgKG91dGNvbWUpIHtcbiAgICAgICAgdGhpcy5iYXR0bGVRdWV1ZSA9IFtdO1xuICAgICAgICB0aGlzLmFjdGl2ZUF0dGFja2VyID0gbnVsbDtcbiAgICAgICAgdGhpcy5vbk1hdGNoRW5kZWQob3V0Y29tZSk7XG4gICAgICAgIHJldHVybjtcbiAgICAgIH1cblxuICAgICAgdGhpcy5iYXR0bGVTdGVwVGltZXIgPSAwLjU2O1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIC8vIFF1ZXVlIGZpbmlzaGVkIC0+IHRyaWdnZXIgU2FuY3R1YXJ5IEFsdGFyIGVuZC1vZi10dXJuIGFkamFjZW50IGhlYWxpbmcgKCsyKVxuICAgIHRoaXMuYWN0aXZlQXR0YWNrZXIgPSBudWxsO1xuICAgIGNvbnN0IGhlYWxzID0gdGhpcy5lbmdpbmUuYXBwbHlUdXJuRW5kVmVoaWNsZUFiaWxpdGllcygpO1xuICAgIGlmIChoZWFscy5sZW5ndGggPiAwKSB7XG4gICAgICBzb3VuZC5wbGF5SGVhbCgpO1xuICAgICAgaGVhbHMuZm9yRWFjaCgoaCkgPT4ge1xuICAgICAgICBjb25zdCBwb3MgPSB0aGlzLmdldENlbGxDZW50ZXIoaC5zaWRlLCBoLmNlbGwpO1xuICAgICAgICB0aGlzLnZmeC5zcGF3bkRhbWFnZVRleHQocG9zLngsIHBvcy55LCBgKyR7aC5hbW91bnR9YCwgJyM1Y2U2YTAnLCAnXHU4MDU2XHU1N0RGXHU1NkRFXHU1RkE5Jyk7XG4gICAgICB9KTtcbiAgICB9XG5cbiAgICB0aGlzLmVuZ2luZS5sb2dUdXJuU3VtbWFyeSgpO1xuICAgIGNvbnN0IG91dGNvbWUgPSB0aGlzLmVuZ2luZS5jaGVja091dGNvbWUoKTtcbiAgICBpZiAob3V0Y29tZSkge1xuICAgICAgdGhpcy5yZW5kZXJBbGwoKTtcbiAgICAgIHRoaXMub25NYXRjaEVuZGVkKG91dGNvbWUpO1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIHRoaXMuZW5naW5lLnBoYXNlID0gJ3R1cm5fZW5kJztcbiAgICB0aGlzLnBoYXNlVGltZXIgPSAwLjc4O1xuICAgIHRoaXMuc2V0Qm9hcmRSb3RhdGlvbigwLCAwLCBmYWxzZSk7XG4gICAgc291bmQucGxheVJvdGF0ZSh0cnVlKTtcbiAgICB0aGlzLnJlbmRlckFsbCgpO1xuICB9XG5cbiAgcHJpdmF0ZSBmaW5pc2hUdXJuUmV0dXJuKCk6IHZvaWQge1xuICAgIGNvbnN0IHdhc1R1cm4xID0gdGhpcy5lbmdpbmUudHVybiA9PT0gMTtcbiAgICB0aGlzLmVuZ2luZS5hZHZhbmNlVG9OZXh0VHVybigpO1xuICAgIGlmIChcbiAgICAgIHdhc1R1cm4xICYmXG4gICAgICB0aGlzLmVuZ2luZS5zdGFnZSA9PT0gMSAmJlxuICAgICAgIXRoaXMudHV0b3JpYWxTa2lwcGVkICYmXG4gICAgICAodGhpcy50dXRvcmlhbFN0ZXAgPT09ICd0M19jbGFzaF8xJyB8fCB0aGlzLnR1dG9yaWFsU3RlcCA9PT0gJ3QzX2NsYXNoXzInKVxuICAgICkge1xuICAgICAgdGhpcy50dXRvcmlhbFN0ZXAgPSAndDRfdHVybl9lbmQnO1xuICAgIH1cbiAgICB0aGlzLnJlbmRlckFsbCgpO1xuICAgIHRoaXMuc3luY0JvYXJkQ2VudGVycygpO1xuICB9XG5cbiAgcHJpdmF0ZSB1cGRhdGVWZWhpY2xlRmxhc2goKTogdm9pZCB7XG4gICAgdGhpcy5lbFBsYXllclZlaGljbGVQbGF0ZS5jbGFzc0xpc3QudG9nZ2xlKCdwbGF0ZS1oaXQnLCB0aGlzLnZlaGljbGVGbGFzaFRpbWVyLnBsYXllciA+IDApO1xuICAgIHRoaXMuZWxFbmVteVZlaGljbGVQbGF0ZS5jbGFzc0xpc3QudG9nZ2xlKCdwbGF0ZS1oaXQnLCB0aGlzLnZlaGljbGVGbGFzaFRpbWVyLmVuZW15ID4gMCk7XG4gIH1cblxuICBwdWJsaWMgcGlja1Jld2FyZENhcmQoaW5kZXg6IG51bWJlciB8IG51bGwpOiBib29sZWFuIHtcbiAgICBjb25zdCBvayA9IHRoaXMuZW5naW5lLnBpY2tSZXdhcmRDYXJkKGluZGV4KTtcbiAgICBpZiAoIW9rKSByZXR1cm4gZmFsc2U7XG4gICAgdGhpcy5iYXR0bGVRdWV1ZSA9IFtdO1xuICAgIHRoaXMuYmF0dGxlU3RlcFRpbWVyID0gMDtcbiAgICB0aGlzLnBoYXNlVGltZXIgPSAwO1xuICAgIHRoaXMuYWN0aXZlQXR0YWNrZXIgPSBudWxsO1xuICAgIHRoaXMuaGl0Q2VsbHMuY2xlYXIoKTtcbiAgICB0aGlzLnR1dG9yaWFsU3RlcCA9ICdpbmFjdGl2ZSc7XG4gICAgdGhpcy5jbG9zZURlY2tNb2RhbCgpO1xuICAgIHRoaXMuaGlkZVRpcFBvcG92ZXIoKTtcbiAgICB0aGlzLnNldEJvYXJkUm90YXRpb24oMCwgMCwgZmFsc2UpO1xuICAgIHNvdW5kLnBsYXlEZXBsb3koKTtcbiAgICB0aGlzLnJlbmRlckFsbCgpO1xuICAgIHRoaXMuc3luY0JvYXJkQ2VudGVycygpO1xuICAgIHJldHVybiB0cnVlO1xuICB9XG5cbiAgcHJpdmF0ZSBvbk1hdGNoRW5kZWQob3V0Y29tZTogJ3ZpY3RvcnknIHwgJ2RlZmVhdCcpOiB2b2lkIHtcbiAgICB0aGlzLnJlc3VsdFRhYiA9ICdyZXBvcnQnO1xuICAgIHRoaXMucmVzdWx0TWluaW1pemVkID0gZmFsc2U7XG4gICAgaWYgKG91dGNvbWUgPT09ICd2aWN0b3J5JyAmJiB0aGlzLmVuZ2luZS5zdGFnZSA9PT0gMSkge1xuICAgICAgdGhpcy5tYXJrVHV0b3JpYWxDb21wbGV0ZWQoKTtcbiAgICB9IGVsc2Uge1xuICAgICAgdGhpcy50dXRvcmlhbFN0ZXAgPSAnaW5hY3RpdmUnO1xuICAgIH1cblxuICAgIGlmICh0aGlzLmVuZ2luZS5zY29yZSA+IHRoaXMuc3RhdHMuYmVzdFNjb3JlKSB7XG4gICAgICB0aGlzLnN0YXRzLmJlc3RTY29yZSA9IHRoaXMuZW5naW5lLnNjb3JlO1xuICAgIH1cbiAgICBpZiAodGhpcy5lbmdpbmUuc3RhZ2UgPiB0aGlzLnN0YXRzLmJlc3RTdGFnZSkge1xuICAgICAgdGhpcy5zdGF0cy5iZXN0U3RhZ2UgPSB0aGlzLmVuZ2luZS5zdGFnZTtcbiAgICB9XG5cbiAgICBpZiAob3V0Y29tZSA9PT0gJ3ZpY3RvcnknKSB7XG4gICAgICBzb3VuZC5wbGF5VmljdG9yeSgpO1xuICAgICAgdGhpcy5zdGF0cy53aW5zICs9IDE7XG4gICAgICBpZiAodGhpcy5zdGF0cy5iZXN0VHVybldpbiA9PT0gMCB8fCB0aGlzLmVuZ2luZS50dXJuIDwgdGhpcy5zdGF0cy5iZXN0VHVybldpbikge1xuICAgICAgICB0aGlzLnN0YXRzLmJlc3RUdXJuV2luID0gdGhpcy5lbmdpbmUudHVybjtcbiAgICAgIH1cbiAgICB9IGVsc2Uge1xuICAgICAgc291bmQucGxheURlZmVhdCgpO1xuICAgICAgdGhpcy5zdGF0cy5sb3NzZXMgKz0gMTtcbiAgICAgIGlmICh0aGlzLmVuZ2luZS5tYXRjaFJlcG9ydCkge1xuICAgICAgICB0aGlzLmVuZ2luZS5tYXRjaFJlcG9ydC5pc05ld0Jlc3RTY29yZSA9XG4gICAgICAgICAgdGhpcy5lbmdpbmUuc2NvcmUgPiAwICYmIHRoaXMuZW5naW5lLnNjb3JlID4gdGhpcy5ydW5TdGFydEJlc3RTY29yZTtcbiAgICAgIH1cbiAgICB9XG4gICAgc2F2ZVN0YXRzKHRoaXMuc3RhdHMpLmNhdGNoKCgpID0+IHt9KTtcbiAgICB0aGlzLnJlbmRlckFsbCgpO1xuICB9XG5cbiAgcHVibGljIHByb2NlZWRUb1Jlc3VsdCgpOiB2b2lkIHtcbiAgICBjb25zdCBuZXh0U2NyZWVuID0gdGhpcy5lbmdpbmUub3BlblN0YWdlUmVzdWx0KCk7XG4gICAgaWYgKCFuZXh0U2NyZWVuKSByZXR1cm47XG4gICAgc291bmQucGxheVNlbGVjdCgpO1xuICAgIGlmIChuZXh0U2NyZWVuID09PSAncmV3YXJkJykge1xuICAgICAgdGhpcy5zZXRCb2FyZFJvdGF0aW9uKDAsIDAsIGZhbHNlKTtcbiAgICB9XG4gICAgdGhpcy5yZW5kZXJBbGwoKTtcbiAgfVxuXG4gIHByaXZhdGUgZm9ybWF0Q2FyZEluc3BlY3QoYzogQ2FyZERlZik6IHN0cmluZyB7XG4gICAgY29uc3QgdHJhaXRzID0gZ2V0Q2FyZFRyYWl0QmFkZ2VzKGMpLm1hcCgodCkgPT4gdC50ZXh0KTtcbiAgICBjb25zdCB0cmFpdFN0ciA9IHRyYWl0cy5sZW5ndGggPiAwID8gYCAvICR7dHJhaXRzLmpvaW4oJ1x1MzBGQicpfWAgOiAnJztcbiAgICBjb25zdCBlZmZDb3N0ID0gdGhpcy5lbmdpbmUuZ2V0RWZmZWN0aXZlQ2FyZENvc3QoYywgJ3BsYXllcicpO1xuICAgIGNvbnN0IGVmZkF0ID0gdGhpcy5lbmdpbmUuZ2V0RWZmZWN0aXZlQ2FyZEF0KGMsICdwbGF5ZXInKTtcbiAgICBjb25zdCBjb3N0Tm90ZSA9IGVmZkNvc3QgIT09IGMuY29zdCA/IGBcdTIxOTIke2VmZkNvc3R9YCA6ICcnO1xuICAgIGNvbnN0IGF0Tm90ZSA9IGVmZkF0ICE9PSBjLmF0ID8gYFx1MjE5MiR7ZWZmQXR9YCA6ICcnO1xuICAgIHJldHVybiBgXHUzMDEwJHtjLm5hbWV9XHUzMDExXHUzMEIzXHUzMEI5XHUzMEM4JHtjLmNvc3R9JHtjb3N0Tm90ZX0gLyBBVCAke2MuYXR9JHthdE5vdGV9IC8gSFAgJHtjLmhwfSAvICR7QVRUQUNLX1RZUEVfTEFCRUxbYy5hdHRhY2tUeXBlXX1cdTMwRkIke0FUVEFDS19SQU5HRV9MQUJFTFtjLmF0dGFja1JhbmdlXX1cdTMwRkIke0FUVFJJQlVURV9MQUJFTFtjLmF0dHJpYnV0ZV19JHt0cmFpdFN0cn0gXHUyMDE0ICR7Yy5kZXNjfWA7XG4gIH1cblxuICBwcml2YXRlIGZvcm1hdFVuaXRJbnNwZWN0KHU6IEJvYXJkVW5pdCk6IHN0cmluZyB7XG4gICAgY29uc3Qgc2lkZSA9IHUuc2lkZSA9PT0gJ3BsYXllcicgPyAnXHU4MUVBXHU4RUNEJyA6ICdcdTY1NzVcdThFQ0QnO1xuICAgIGlmICh1LmlzVmVoaWNsZSAmJiB1LnZlaGljbGVEZWYpIHtcbiAgICAgIHJldHVybiBgWyR7c2lkZX1dICR7dS52ZWhpY2xlRGVmLm5hbWV9XHUzMDEwJHt1LnZlaGljbGVEZWYuYmFkZ2V9XHUzMDExKEFUICR7dS5hdH0gLyBIUCAke3UuaHB9LyR7dS5tYXhIcH0pIFx1MjAxNCAke3UudmVoaWNsZURlZi5kZXNjfWA7XG4gICAgfVxuICAgIGNvbnN0IHRyYWl0cyA9IGdldENhcmRUcmFpdEJhZGdlcyh1LmRlZikubWFwKCh0KSA9PiB0LnRleHQpO1xuICAgIGNvbnN0IHRyYWl0U3RyID0gdHJhaXRzLmxlbmd0aCA+IDAgPyBgIC8gJHt0cmFpdHMuam9pbignXHUzMEZCJyl9YCA6ICcnO1xuICAgIGxldCBhY3Rpb25IaW50ID0gJyc7XG4gICAgaWYgKHRoaXMuZW5naW5lLnNjcmVlbiA9PT0gJ3BsYXlpbmcnICYmIHRoaXMuZW5naW5lLnBoYXNlID09PSAnZGVwbG95JyAmJiB1LnNpZGUgPT09ICdwbGF5ZXInKSB7XG4gICAgICBjb25zdCBkaXNtaXNzQ29zdCA9IHRoaXMuZW5naW5lLmdldERpc21pc3NIcENvc3QoKTtcbiAgICAgIGlmICh1Lmp1c3REZXBsb3llZCkge1xuICAgICAgICBhY3Rpb25IaW50ID0gJyBcdTMwMTBcdTMwQkZcdTMwQzNcdTMwRDdcdTMwNjdcdTYyNEJcdTY3MkRcdTMwNzhcdTYyM0JcdTMwNTlcdUZGMDhcdTMwQjNcdTMwQjlcdTMwQzhcdThGRDRcdTkwODRcdUZGMDlcdTMwMTEnO1xuICAgICAgfSBlbHNlIGlmICh0aGlzLmVuZ2luZS5nZXRQbGF5ZXJWZWhpY2xlSHAoKSA+PSBkaXNtaXNzQ29zdCArIDEpIHtcbiAgICAgICAgYWN0aW9uSGludCA9IGAgXHUzMDEwXHUzMEJGXHUzMEMzXHUzMEQ3XHUzMDY3XHU1RjM3XHU1MjM2XHU2RDg4XHU1M0JCXHVGRjA4XHU4MUVBXHU4RUNESFAgLSR7ZGlzbWlzc0Nvc3R9XHVGRjA5XHUzMDExYDtcbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIGFjdGlvbkhpbnQgPSBgIFx1MzAxMFx1ODFFQVx1OEVDREhQXHU0RTBEXHU4REIzXHUzMDZFXHUzMDVGXHUzMDgxXHU1RjM3XHU1MjM2XHU2RDg4XHU1M0JCXHU0RTBEXHU1M0VGXHUzMDExYDtcbiAgICAgIH1cbiAgICB9XG4gICAgcmV0dXJuIGBbJHtzaWRlfV0gJHt1LmRlZi5uYW1lfSAoQVQgJHt1LmF0fSAvIEhQICR7dS5ocH0vJHt1Lm1heEhwfSAvICR7QVRUQUNLX1RZUEVfTEFCRUxbdS5hdHRhY2tUeXBlXX1cdTMwRkIke0FUVEFDS19SQU5HRV9MQUJFTFt1LmF0dGFja1JhbmdlXX1cdTMwRkIke0FUVFJJQlVURV9MQUJFTFt1LmF0dHJpYnV0ZV19JHt0cmFpdFN0cn0pIFx1MjAxNCAke3UuZGVmLmRlc2N9JHthY3Rpb25IaW50fWA7XG4gIH1cblxuICBwcml2YXRlIHNob3dJbnNwZWN0KG1zZzogc3RyaW5nKTogdm9pZCB7XG4gICAgdGhpcy5lbEluc3BlY3RCYXIudGV4dENvbnRlbnQgPSBtc2c7XG4gICAgdGhpcy5lbEluc3BlY3RCYXIuY2xhc3NMaXN0LnJlbW92ZSgnaGlkZGVuJyk7XG4gICAgdGhpcy5wb3NpdGlvbkluc3BlY3RCYXIoKTtcbiAgfVxuXG4gIHByaXZhdGUgcG9zaXRpb25JbnNwZWN0QmFyKCk6IHZvaWQge1xuICAgIGlmICghdGhpcy5lbEluc3BlY3RCYXIgfHwgdGhpcy5lbEluc3BlY3RCYXIuY2xhc3NMaXN0LmNvbnRhaW5zKCdoaWRkZW4nKSkgcmV0dXJuO1xuICAgIGlmICghdGhpcy5lbEh1ZEJvdHRvbSB8fCAhdGhpcy5lbEJvYXJkc1JvdykgcmV0dXJuO1xuXG4gICAgY29uc3QgaGFuZFJlY3QgPSB0aGlzLmVsSHVkQm90dG9tLmdldEJvdW5kaW5nQ2xpZW50UmVjdCgpO1xuICAgIGNvbnN0IGJvYXJkc1JlY3QgPSB0aGlzLmVsQm9hcmRzUm93LmdldEJvdW5kaW5nQ2xpZW50UmVjdCgpO1xuICAgIGNvbnN0IGJhclJlY3QgPSB0aGlzLmVsSW5zcGVjdEJhci5nZXRCb3VuZGluZ0NsaWVudFJlY3QoKTtcbiAgICBjb25zdCBiYXJIID0gYmFyUmVjdC5oZWlnaHQgfHwgMzA7XG5cbiAgICBpZiAoaGFuZFJlY3QuaGVpZ2h0ID4gMCAmJiBib2FyZHNSZWN0LmhlaWdodCA+IDApIHtcbiAgICAgIGNvbnN0IGdhcCA9IGhhbmRSZWN0LnRvcCAtIGJvYXJkc1JlY3QuYm90dG9tO1xuICAgICAgbGV0IHRvcDogbnVtYmVyO1xuICAgICAgaWYgKGdhcCA+PSBiYXJIICsgNCkge1xuICAgICAgICAvLyBDZW50ZXIgY2xlYW5seSBpbiB0aGUgdmVydGljYWwgc3BhY2UgYmV0d2VlbiB0aGUgM3gzIGJvYXJkcyBhbmQgdGhlIGhhbmQgcm93XG4gICAgICAgIHRvcCA9IGJvYXJkc1JlY3QuYm90dG9tICsgKGdhcCAtIGJhckgpIC8gMjtcbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIC8vIFRpZ2h0IHZpZXdwb3J0OiBzaXQgcmlnaHQgYWJvdmUgdGhlIGhhbmQgY2FyZHMgcm93IHdpdGhvdXQgY292ZXJpbmcgdGhlbVxuICAgICAgICB0b3AgPSBoYW5kUmVjdC50b3AgLSBiYXJIIC0gNjtcbiAgICAgIH1cbiAgICAgIHRvcCA9IE1hdGgubWF4KDU0LCBNYXRoLm1pbihoYW5kUmVjdC50b3AgLSBiYXJIIC0gNCwgdG9wKSk7XG4gICAgICB0aGlzLmVsSW5zcGVjdEJhci5zdHlsZS50b3AgPSBgJHtNYXRoLnJvdW5kKHRvcCl9cHhgO1xuICAgICAgdGhpcy5lbEluc3BlY3RCYXIuc3R5bGUuYm90dG9tID0gJ2F1dG8nO1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgaGlkZUluc3BlY3QoKTogdm9pZCB7XG4gICAgdGhpcy5lbEluc3BlY3RCYXIuY2xhc3NMaXN0LmFkZCgnaGlkZGVuJyk7XG4gIH1cblxuICBwcml2YXRlIHVwZGF0ZShkdDogbnVtYmVyKTogdm9pZCB7XG4gICAgaWYgKHRoaXMucGF1c2VkKSByZXR1cm47XG4gICAgdGhpcy52ZngudXBkYXRlKGR0KTtcblxuICAgIGlmICh0aGlzLmhpdENsZWFyVGltZXIgPiAwKSB7XG4gICAgICB0aGlzLmhpdENsZWFyVGltZXIgLT0gZHQ7XG4gICAgICBpZiAodGhpcy5oaXRDbGVhclRpbWVyIDw9IDApIHtcbiAgICAgICAgdGhpcy5oaXRDZWxscy5jbGVhcigpO1xuICAgICAgICB0aGlzLnJlbmRlckdyaWRzKCk7XG4gICAgICB9XG4gICAgfVxuXG4gICAgaWYgKHRoaXMudmVoaWNsZUZsYXNoVGltZXIucGxheWVyID4gMCB8fCB0aGlzLnZlaGljbGVGbGFzaFRpbWVyLmVuZW15ID4gMCkge1xuICAgICAgdGhpcy52ZWhpY2xlRmxhc2hUaW1lci5wbGF5ZXIgPSBNYXRoLm1heCgwLCB0aGlzLnZlaGljbGVGbGFzaFRpbWVyLnBsYXllciAtIGR0KTtcbiAgICAgIHRoaXMudmVoaWNsZUZsYXNoVGltZXIuZW5lbXkgPSBNYXRoLm1heCgwLCB0aGlzLnZlaGljbGVGbGFzaFRpbWVyLmVuZW15IC0gZHQpO1xuICAgICAgdGhpcy51cGRhdGVWZWhpY2xlRmxhc2goKTtcbiAgICB9XG5cbiAgICBpZiAodGhpcy5lbmdpbmUuc2NyZWVuID09PSAncGxheWluZycpIHtcbiAgICAgIGlmICh0aGlzLmVuZ2luZS5waGFzZSA9PT0gJ2NwdV9kZXBsb3knKSB7XG4gICAgICAgIHRoaXMucGhhc2VUaW1lciAtPSBkdDtcbiAgICAgICAgaWYgKHRoaXMucGhhc2VUaW1lciA8PSAwKSB7XG4gICAgICAgICAgdGhpcy5leGVjdXRlQ3B1RGVwbG95KCk7XG4gICAgICAgIH1cbiAgICAgIH0gZWxzZSBpZiAodGhpcy5lbmdpbmUucGhhc2UgPT09ICdmYWNpbmdfcmV2ZWFsJykge1xuICAgICAgICB0aGlzLnBoYXNlVGltZXIgLT0gZHQ7XG4gICAgICAgIGlmICh0aGlzLnBoYXNlVGltZXIgPD0gMCkge1xuICAgICAgICAgIHRoaXMuYmVnaW5Db21iYXRFeGNoYW5nZSgpO1xuICAgICAgICB9XG4gICAgICB9IGVsc2UgaWYgKHRoaXMuZW5naW5lLnBoYXNlID09PSAnYmF0dGxlJykge1xuICAgICAgICB0aGlzLmJhdHRsZVN0ZXBUaW1lciAtPSBkdDtcbiAgICAgICAgaWYgKHRoaXMuYmF0dGxlU3RlcFRpbWVyIDw9IDApIHtcbiAgICAgICAgICB0aGlzLnN0ZXBCYXR0bGVRdWV1ZSgpO1xuICAgICAgICB9XG4gICAgICB9IGVsc2UgaWYgKHRoaXMuZW5naW5lLnBoYXNlID09PSAndHVybl9lbmQnKSB7XG4gICAgICAgIHRoaXMucGhhc2VUaW1lciAtPSBkdDtcbiAgICAgICAgaWYgKHRoaXMucGhhc2VUaW1lciA8PSAwKSB7XG4gICAgICAgICAgdGhpcy5maW5pc2hUdXJuUmV0dXJuKCk7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9XG4gIH1cblxuICBwcml2YXRlIGxvb3AgPSAodHM6IG51bWJlcik6IHZvaWQgPT4ge1xuICAgIGNvbnN0IGR0ID0gTWF0aC5taW4oMC4wNSwgTWF0aC5tYXgoMCwgKHRzIC0gdGhpcy5sYXN0VHMpIC8gMTAwMCkpO1xuICAgIHRoaXMubGFzdFRzID0gdHM7XG4gICAgdGhpcy51cGRhdGUoZHQpO1xuICAgIHRoaXMudmZ4LnJlbmRlcigpO1xuICAgIHRoaXMucmFmSWQgPSByZXF1ZXN0QW5pbWF0aW9uRnJhbWUodGhpcy5sb29wKTtcbiAgfTtcblxuICBwcml2YXRlIHJlbmRlckFsbCgpOiB2b2lkIHtcbiAgICB0aGlzLnJlbmRlckh1ZCgpO1xuICAgIHRoaXMucmVuZGVyR3JpZHMoKTtcbiAgICB0aGlzLnJlbmRlckhhbmQoKTtcbiAgICB0aGlzLnJlbmRlckxvZygpO1xuICAgIHRoaXMucmVuZGVyT3ZlcmxheXMoKTtcbiAgICBpZiAodGhpcy5kZWNrTW9kYWxPcGVuKSB7XG4gICAgICB0aGlzLnJlbmRlckRlY2tNb2RhbCgpO1xuICAgIH1cbiAgICB0aGlzLnVwZGF0ZVR1dG9yaWFsVUkoKTtcbiAgICB0aGlzLnN5bmNXaW5kb3dTdGF0ZSgpO1xuICB9XG5cbiAgcHJpdmF0ZSByZW5kZXJIdWQoKTogdm9pZCB7XG4gICAgdGhpcy5lbFN0YWdlVGV4dC50ZXh0Q29udGVudCA9IFN0cmluZyh0aGlzLmVuZ2luZS5zdGFnZSk7XG4gICAgdGhpcy5lbFNjb3JlVGV4dC50ZXh0Q29udGVudCA9IHRoaXMuZW5naW5lLnNjb3JlLnRvTG9jYWxlU3RyaW5nKCk7XG5cbiAgICBjb25zdCBwSHAgPSB0aGlzLmVuZ2luZS5nZXRQbGF5ZXJWZWhpY2xlSHAoKTtcbiAgICBjb25zdCBwTWF4ID0gdGhpcy5lbmdpbmUuZ2V0UGxheWVyVmVoaWNsZU1heEhwKCk7XG4gICAgY29uc3QgcFBjdCA9IE1hdGgubWF4KDAsIE1hdGgubWluKDEwMCwgKHBIcCAvIHBNYXgpICogMTAwKSk7XG4gICAgdGhpcy5lbFBsYXllclZlaGljbGVMYWJlbC50ZXh0Q29udGVudCA9IGBcdTgxRUE6JHt0aGlzLmVuZ2luZS5wbGF5ZXJWZWhpY2xlRGVmLnNob3J0TmFtZX1gO1xuICAgIHRoaXMuZWxQbGF5ZXJIcEJhci5zdHlsZS53aWR0aCA9IGAke3BQY3R9JWA7XG4gICAgdGhpcy5lbFBsYXllckhwVGV4dC50ZXh0Q29udGVudCA9IGAke3BIcH0vJHtwTWF4fWA7XG4gICAgdGhpcy5lbFBsYXllckJvYXJkU3ViLnRleHRDb250ZW50ID0gYCR7dGhpcy5lbmdpbmUucGxheWVyVmVoaWNsZURlZi5uYW1lfVx1RkYwOCR7dGhpcy5lbmdpbmUucGxheWVyVmVoaWNsZURlZi5iYWRnZX1cdUZGMDlgO1xuXG4gICAgY29uc3QgZUhwID0gdGhpcy5lbmdpbmUuZ2V0RW5lbXlWZWhpY2xlSHAoKTtcbiAgICBjb25zdCBlTWF4ID0gdGhpcy5lbmdpbmUuZ2V0RW5lbXlWZWhpY2xlTWF4SHAoKTtcbiAgICBjb25zdCBlUGN0ID0gTWF0aC5tYXgoMCwgTWF0aC5taW4oMTAwLCAoZUhwIC8gZU1heCkgKiAxMDApKTtcbiAgICB0aGlzLmVsRW5lbXlWZWhpY2xlTGFiZWwudGV4dENvbnRlbnQgPSBgXHU2NTc1OiR7dGhpcy5lbmdpbmUuZW5lbXlWZWhpY2xlRGVmLnNob3J0TmFtZX1gO1xuICAgIHRoaXMuZWxFbmVteUhwQmFyLnN0eWxlLndpZHRoID0gYCR7ZVBjdH0lYDtcbiAgICB0aGlzLmVsRW5lbXlIcFRleHQudGV4dENvbnRlbnQgPSBgJHtlSHB9LyR7ZU1heH1gO1xuICAgIGNvbnN0IHN0YWdlVGhyZWF0ID1cbiAgICAgIHRoaXMuZW5naW5lLnN0YWdlIDw9IDFcbiAgICAgICAgPyAnJ1xuICAgICAgICA6IHRoaXMuZW5naW5lLnN0YWdlID09PSAyXG4gICAgICAgID8gJyBbXHUyNjA1XHVGRjdBXHVGRjdEXHVGRjg0Nl0nXG4gICAgICAgIDogdGhpcy5lbmdpbmUuc3RhZ2UgPT09IDNcbiAgICAgICAgPyAnIFtcdTI2MDVcdUZGN0FcdUZGN0RcdUZGODQ3XSdcbiAgICAgICAgOiAnIFtcdTI2MDVcdUZGN0FcdUZGN0RcdUZGODQ4XSc7XG4gICAgdGhpcy5lbEVuZW15Qm9hcmRTdWIudGV4dENvbnRlbnQgPSBgUyR7dGhpcy5lbmdpbmUuc3RhZ2V9XHVGRjVDJHt0aGlzLmVuZ2luZS5lbmVteVZlaGljbGVEZWYubmFtZX0ke3N0YWdlVGhyZWF0fWA7XG5cbiAgICB0aGlzLmVsVHVyblRleHQudGV4dENvbnRlbnQgPSBgJHt0aGlzLmVuZ2luZS50dXJufS8ke01BWF9UVVJOU31gO1xuXG4gICAgY29uc3QgaXNCYXR0bGUgPVxuICAgICAgdGhpcy5lbmdpbmUucGhhc2UgPT09ICdiYXR0bGUnIHx8XG4gICAgICB0aGlzLmVuZ2luZS5waGFzZSA9PT0gJ2NwdV9kZXBsb3knIHx8XG4gICAgICB0aGlzLmVuZ2luZS5waGFzZSA9PT0gJ2ZhY2luZ19yZXZlYWwnIHx8XG4gICAgICB0aGlzLmVuZ2luZS5waGFzZSA9PT0gJ3R1cm5fZW5kJztcblxuICAgIGNvbnN0IHBGYWNpbmcgPSB0aGlzLmVuZ2luZS5wbGF5ZXJGYWNpbmc7XG4gICAgY29uc3QgZUZhY2luZyA9IHRoaXMuZW5naW5lLmVuZW15RmFjaW5nO1xuICAgIGNvbnN0IGhhc0ZhY2luZ3MgPSBCb29sZWFuKHBGYWNpbmcgJiYgZUZhY2luZyk7XG5cbiAgICBpZiAodGhpcy5lbmdpbmUucGhhc2UgPT09ICd0dXJuX2VuZCcpIHtcbiAgICAgIHRoaXMuZWxQaGFzZVBpbGwudGV4dENvbnRlbnQgPSAnXHU3NkU0XHU5NzYyXHU1RkE5XHU1RTMwXHU0RTJEJztcbiAgICB9IGVsc2UgaWYgKGhhc0ZhY2luZ3MgJiYgaXNCYXR0bGUpIHtcbiAgICAgIHRoaXMuZWxQaGFzZVBpbGwudGV4dENvbnRlbnQgPSBgXHU4MUVBOiR7RkFDSU5HX1NIT1JUX0xBQkVMW3BGYWNpbmchXX0gdnMgXHU2NTc1OiR7RkFDSU5HX1NIT1JUX0xBQkVMW2VGYWNpbmchXX1gO1xuICAgIH0gZWxzZSB7XG4gICAgICB0aGlzLmVsUGhhc2VQaWxsLnRleHRDb250ZW50ID1cbiAgICAgICAgdGhpcy5lbmdpbmUucGhhc2UgPT09ICdkZXBsb3knXG4gICAgICAgICAgPyAnXHU5MTREXHU3RjZFXHUzMEQ1XHUzMEE3XHUzMEZDXHUzMEJBJ1xuICAgICAgICAgIDogdGhpcy5lbmdpbmUucGhhc2UgPT09ICdjcHVfZGVwbG95J1xuICAgICAgICAgID8gJ1x1NjU3NVx1OEVDRFx1NUM1NVx1OTU4Qlx1NEUyRCdcbiAgICAgICAgICA6IHRoaXMuZW5naW5lLnBoYXNlID09PSAndmljdG9yeSdcbiAgICAgICAgICA/ICdcdTMwQjlcdTMwQzZcdTMwRkNcdTMwQjhcdTUyMzZcdTg5ODcnXG4gICAgICAgICAgOiAnXHU5MDYwXHU1RjgxXHU3RDQyXHU0RTg2JztcbiAgICB9XG4gICAgdGhpcy5lbFBoYXNlUGlsbC5jbGFzc0xpc3QudG9nZ2xlKCdiYXR0bGUtbW9kZScsIGlzQmF0dGxlKTtcblxuICAgIGlmIChoYXNGYWNpbmdzICYmIHRoaXMuZW5naW5lLnBoYXNlICE9PSAndHVybl9lbmQnKSB7XG4gICAgICB0aGlzLmVsVnNGYWNpbmdCb3guY2xhc3NMaXN0LmFkZCgnYWN0aXZlJyk7XG4gICAgICB0aGlzLmVsVnNGYWNpbmdMYWJlbC50ZXh0Q29udGVudCA9ICdcdTgxRUEgdnMgXHU2NTc1JztcbiAgICAgIHRoaXMuZWxWc0ZhY2luZ1ZhbHVlLnRleHRDb250ZW50ID0gYCR7RkFDSU5HX1NIT1JUX0xBQkVMW3BGYWNpbmchXX0gdnMgJHtGQUNJTkdfU0hPUlRfTEFCRUxbZUZhY2luZyFdfWA7XG4gICAgfSBlbHNlIHtcbiAgICAgIHRoaXMuZWxWc0ZhY2luZ0JveC5jbGFzc0xpc3QucmVtb3ZlKCdhY3RpdmUnKTtcbiAgICAgIHRoaXMuZWxWc0ZhY2luZ0xhYmVsLnRleHRDb250ZW50ID0gJ1x1NEVBNFx1NjIyNlx1OTc2Mic7XG4gICAgICB0aGlzLmVsVnNGYWNpbmdWYWx1ZS50ZXh0Q29udGVudCA9IHRoaXMuZW5naW5lLnBoYXNlID09PSAndHVybl9lbmQnID8gJ1x1NUZBOVx1NUUzMFx1NEUyRCcgOiAnXHUzMEU5XHUzMEYzXHUzMEMwXHUzMEUwJztcbiAgICB9XG5cbiAgICB0aGlzLmVsRmFjaW5nQmFubmVyLmNsYXNzTGlzdC50b2dnbGUoXG4gICAgICAnZmFjaW5nLWFjdGl2ZScsXG4gICAgICBoYXNGYWNpbmdzICYmIHRoaXMuZW5naW5lLnBoYXNlICE9PSAndHVybl9lbmQnXG4gICAgKTtcbiAgICBjb25zdCBkaXNtaXNzQ29zdCA9IHRoaXMuZW5naW5lLmdldERpc21pc3NIcENvc3QoKTtcbiAgICBpZiAodGhpcy5lbmdpbmUucGhhc2UgPT09ICdkZXBsb3knKSB7XG4gICAgICBpZiAodGhpcy5lbmdpbmUuc2VsZWN0ZWRIYW5kSW5kZXggIT09IG51bGwpIHtcbiAgICAgICAgY29uc3QgY2hvc2VuID0gdGhpcy5lbmdpbmUuaGFuZFt0aGlzLmVuZ2luZS5zZWxlY3RlZEhhbmRJbmRleF07XG4gICAgICAgIHRoaXMuZWxGYWNpbmdCYW5uZXIudGV4dENvbnRlbnQgPSBgXHUzMDBDJHtjaG9zZW4uZGVmLm5hbWV9XHUzMDBEXHUzMDkyXHU5MTREXHU3RjZFXHUzMDU5XHUzMDhCXHU4MUVBXHU4RUNEM1x1MDBENzNcdTMwNkVcdTdBN0FcdTMwNERcdTMwREVcdTMwQjlcdTMwOTJcdTMwQkZcdTMwQzNcdTMwRDdcdTMwNTdcdTMwNjZcdTMwNEZcdTMwNjBcdTMwNTVcdTMwNDRcdUZGMDhcdTg5RDJcdTMwREVcdTMwQjlcdTMwNkYyXHU5NzYyXHU1MTdDXHU0RUZCXHVGRjAxXHVGRjA5YDtcbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIHRoaXMuZWxGYWNpbmdCYW5uZXIudGV4dENvbnRlbnQgPVxuICAgICAgICAgIGBTVEFHRSAke3RoaXMuZW5naW5lLnN0YWdlfVx1RkYxQVx1NjI0Qlx1NjcyRFx1MzA5Mlx1OTA3OFx1MzA5M1x1MzA2N1x1OTE0RFx1N0Y2RVx1RkYwOFx1NEVDQVRcdTkxNERcdTdGNkVcdTMwNkZcdTYyM0JcdTMwNTlcdTMwRkJcdTY1RTJcdTVCNThcdTMwNkZIUC0ke2Rpc21pc3NDb3N0fVx1MzA2N1x1NkQ4OFx1NTNCQlx1NTNFRlx1RkYwOVx1RkYwRlx1MzAwQ1x1MzBEMFx1MzBDOFx1MzBFQlx1OTU4Qlx1NTlDQlx1MzAwRFx1MzA2N1x1NTZERVx1OEVFMlx1NEVBNFx1NjIyNlx1RkYwMWA7XG4gICAgICB9XG4gICAgfSBlbHNlIGlmICh0aGlzLmVuZ2luZS5waGFzZSA9PT0gJ2NwdV9kZXBsb3knKSB7XG4gICAgICB0aGlzLmVsRmFjaW5nQmFubmVyLnRleHRDb250ZW50ID0gJ1x1NjU3NVx1OEVDRFx1MzA0QzNcdTAwRDczXHU5NjYzXHU1NzMwXHUzMDZCXHUzMEU2XHUzMENCXHUzMEMzXHUzMEM4XHUzMDkyXHU1QzU1XHU5NThCXHUzMDU3XHUzMDY2XHUzMDQ0XHUzMDdFXHUzMDU5XHUyMDI2JztcbiAgICB9IGVsc2UgaWYgKHRoaXMuZW5naW5lLnBoYXNlID09PSAnZmFjaW5nX3JldmVhbCcgJiYgaGFzRmFjaW5ncykge1xuICAgICAgdGhpcy5lbEZhY2luZ0Jhbm5lci50ZXh0Q29udGVudCA9IGBcdTI2MDUgXHU0RUE0XHU2MjI2XHU5NzYyXHU2QzdBXHU1QjlBXHVGRjAxXHU4MUVBXHU4RUNEXHUzMDEwJHtGQUNJTkdfTEFCRUxbcEZhY2luZyFdfVx1MzAxMSB2cyBcdTY1NzVcdThFQ0RcdTMwMTAke0ZBQ0lOR19MQUJFTFtlRmFjaW5nIV19XHUzMDExXHUyMDE0IFx1NkI2M1x1OTc2Mlx1NUJGRVx1NUNEOVx1RkYwMSBcdTI2MDVgO1xuICAgIH0gZWxzZSBpZiAodGhpcy5lbmdpbmUucGhhc2UgPT09ICdiYXR0bGUnICYmIGhhc0ZhY2luZ3MpIHtcbiAgICAgIHRoaXMuZWxGYWNpbmdCYW5uZXIudGV4dENvbnRlbnQgPSBgXHU0RUE0XHU2MjI2XHU0RTJEXHVGRjAxXHU4MUVBXHU4RUNEXHUzMDEwJHtGQUNJTkdfTEFCRUxbcEZhY2luZyFdfVx1MzAxMSB2cyBcdTY1NzVcdThFQ0RcdTMwMTAke0ZBQ0lOR19MQUJFTFtlRmFjaW5nIV19XHUzMDExXHUyMDE0IFx1MjZBMVx1NTE0OFx1NTIzNlx1MzA0Qlx1MzA4OVx1OTgwNlx1MzA2Qlx1NkZDMFx1N0E4MVx1RkYwMWA7XG4gICAgfSBlbHNlIGlmICh0aGlzLmVuZ2luZS5waGFzZSA9PT0gJ3R1cm5fZW5kJykge1xuICAgICAgdGhpcy5lbEZhY2luZ0Jhbm5lci50ZXh0Q29udGVudCA9ICdcdTMwQkZcdTMwRkNcdTMwRjNcdTRFQTRcdTYyMjZcdTdENDJcdTRFODYgXHUyMDE0IFx1NEUyMVx1OEVDRFx1NzZFNFx1OTc2Mlx1MzA0Q1x1NTE0M1x1MzA2RVx1NTQxMVx1MzA0RFx1MzA3OFx1NjIzQlx1MzA4QVx1MzA3RVx1MzA1OVx1MjAyNic7XG4gICAgfSBlbHNlIGlmICh0aGlzLmVuZ2luZS5waGFzZSA9PT0gJ3ZpY3RvcnknKSB7XG4gICAgICB0aGlzLmVsRmFjaW5nQmFubmVyLnRleHRDb250ZW50ID0gYFx1MjcyNiBTVEFHRSAke3RoaXMuZW5naW5lLnN0YWdlfSBcdTZDN0FcdTc3NDBcdUZGMDFcdTY1NzVcdThFQ0RcdTMwRDNcdTMwRkNcdTMwQUZcdTMwRUJcdTY0ODNcdTc4MzQgXHUyMDE0IFx1NjcwMFx1N0Q0Mlx1NzZFNFx1OTc2Mlx1MzA5Mlx1NzhCQVx1OEE4RFx1MzA1N1x1MzAwQ1x1MzBFQVx1MzBCNlx1MzBFQlx1MzBDOFx1MzA3OFx1MzAwRFx1MzA5Mlx1NjJCQ1x1MzA1N1x1MzA2Nlx1MzA0Rlx1MzA2MFx1MzA1NVx1MzA0NCBcdTI3MjZgO1xuICAgIH0gZWxzZSBpZiAodGhpcy5lbmdpbmUucGhhc2UgPT09ICdkZWZlYXQnKSB7XG4gICAgICB0aGlzLmVsRmFjaW5nQmFubmVyLnRleHRDb250ZW50ID0gYFx1MjcxNiBTVEFHRSAke3RoaXMuZW5naW5lLnN0YWdlfSBcdTZDN0FcdTc3NDBcdTIwMjYgXHU4MUVBXHU4RUNEXHUzMEQzXHUzMEZDXHUzMEFGXHUzMEVCXHU2NDgzXHU3ODM0IFx1MjAxNCBcdTY3MDBcdTdENDJcdTc2RTRcdTk3NjJcdTMwOTJcdTc4QkFcdThBOERcdTMwNTdcdTMwMENcdTMwRUFcdTMwQjZcdTMwRUJcdTMwQzhcdTMwNzhcdTMwMERcdTMwOTJcdTYyQkNcdTMwNTdcdTMwNjZcdTMwNEZcdTMwNjBcdTMwNTVcdTMwNDRgO1xuICAgIH1cblxuICAgIHRoaXMuZWxNYW5hVGV4dC50ZXh0Q29udGVudCA9IGAke3RoaXMuZW5naW5lLm1hbmF9IC8gJHt0aGlzLmVuZ2luZS5tYXhNYW5hfWA7XG4gICAgdGhpcy5lbE1hbmFHZW1zLmlubmVySFRNTCA9ICcnO1xuICAgIGNvbnN0IGdlbVRvdGFsID0gTWF0aC5tYXgodGhpcy5lbmdpbmUubWF4TWFuYSwgdGhpcy5lbmdpbmUubWFuYSk7XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCBnZW1Ub3RhbDsgaSsrKSB7XG4gICAgICBjb25zdCBnZW0gPSBkb2N1bWVudC5jcmVhdGVFbGVtZW50KCdzcGFuJyk7XG4gICAgICBnZW0uY2xhc3NOYW1lID0gYG1hbmEtZ2VtJHtpIDwgdGhpcy5lbmdpbmUubWFuYSA/ICcgZmlsbGVkJyA6ICcnfWA7XG4gICAgICB0aGlzLmVsTWFuYUdlbXMuYXBwZW5kQ2hpbGQoZ2VtKTtcbiAgICB9XG5cbiAgICBjb25zdCByZW0gPSB0aGlzLmVuZ2luZS5nZXREZWNrUmVtYWluaW5nQ291bnQoKTtcbiAgICBjb25zdCB0b3QgPSB0aGlzLmVuZ2luZS5nZXREZWNrVG90YWxDb3VudCgpO1xuICAgIHRoaXMuZWxEZWNrUGlsZVRleHQudGV4dENvbnRlbnQgPSBgXHU1QzcxXHU2NzJEICR7cmVtfSAvICR7dG90fWA7XG5cbiAgICB0aGlzLmVsQnRuQmF0dGxlLmRpc2FibGVkID0gdGhpcy5lbmdpbmUuc2NyZWVuICE9PSAncGxheWluZycgfHwgdGhpcy5lbmdpbmUucGhhc2UgIT09ICdkZXBsb3knO1xuICB9XG5cbiAgcHJpdmF0ZSByZW5kZXJHcmlkcygpOiB2b2lkIHtcbiAgICBjb25zdCBzaG93RmFjaW5ncyA9IHRoaXMuZW5naW5lLnBoYXNlICE9PSAndHVybl9lbmQnO1xuICAgIGNvbnN0IHBsYXllckFjdGl2ZUZhY2VDZWxscyA9XG4gICAgICBzaG93RmFjaW5ncyAmJiB0aGlzLmVuZ2luZS5wbGF5ZXJGYWNpbmdcbiAgICAgICAgPyBuZXcgU2V0PG51bWJlcj4oRkFDSU5HX0NFTExTW3RoaXMuZW5naW5lLnBsYXllckZhY2luZ10pXG4gICAgICAgIDogbmV3IFNldDxudW1iZXI+KCk7XG4gICAgY29uc3QgZW5lbXlBY3RpdmVGYWNlQ2VsbHMgPVxuICAgICAgc2hvd0ZhY2luZ3MgJiYgdGhpcy5lbmdpbmUuZW5lbXlGYWNpbmdcbiAgICAgICAgPyBuZXcgU2V0PG51bWJlcj4oRkFDSU5HX0NFTExTW3RoaXMuZW5naW5lLmVuZW15RmFjaW5nXSlcbiAgICAgICAgOiBuZXcgU2V0PG51bWJlcj4oKTtcblxuICAgIHRoaXMuZWxQbGF5ZXJDb21wYXNzLnF1ZXJ5U2VsZWN0b3JBbGw8SFRNTEVsZW1lbnQ+KCcuY29tcGFzcy10YWcnKS5mb3JFYWNoKCh0YWcpID0+IHtcbiAgICAgIHRhZy5jbGFzc0xpc3QudG9nZ2xlKFxuICAgICAgICAnYWN0aXZlLWZhY2luZycsXG4gICAgICAgIHNob3dGYWNpbmdzICYmIHRhZy5kYXRhc2V0LmRpciA9PT0gdGhpcy5lbmdpbmUucGxheWVyRmFjaW5nXG4gICAgICApO1xuICAgIH0pO1xuICAgIHRoaXMuZWxFbmVteUNvbXBhc3MucXVlcnlTZWxlY3RvckFsbDxIVE1MRWxlbWVudD4oJy5jb21wYXNzLXRhZycpLmZvckVhY2goKHRhZykgPT4ge1xuICAgICAgdGFnLmNsYXNzTGlzdC50b2dnbGUoXG4gICAgICAgICdhY3RpdmUtZmFjaW5nJyxcbiAgICAgICAgc2hvd0ZhY2luZ3MgJiYgdGFnLmRhdGFzZXQuZGlyID09PSB0aGlzLmVuZ2luZS5lbmVteUZhY2luZ1xuICAgICAgKTtcbiAgICB9KTtcblxuICAgIGNvbnN0IGhvdmVyZWRGYWNlcyA9XG4gICAgICB0aGlzLmVuZ2luZS5waGFzZSA9PT0gJ2RlcGxveScgJiZcbiAgICAgIHRoaXMuZW5naW5lLnNlbGVjdGVkSGFuZEluZGV4ICE9PSBudWxsICYmXG4gICAgICB0aGlzLmVuZ2luZS5ob3ZlcmVkUGxheWVyQ2VsbCAhPT0gbnVsbCAmJlxuICAgICAgdGhpcy5lbmdpbmUuY2FuRGVwbG95VG8odGhpcy5lbmdpbmUuc2VsZWN0ZWRIYW5kSW5kZXgsIHRoaXMuZW5naW5lLmhvdmVyZWRQbGF5ZXJDZWxsKVxuICAgICAgICA/IG5ldyBTZXQoZ2V0RmFjZXNGb3JDZWxsKHRoaXMuZW5naW5lLmhvdmVyZWRQbGF5ZXJDZWxsKSlcbiAgICAgICAgOiBuZXcgU2V0KCk7XG5cbiAgICB0aGlzLnJlbmRlclNpbmdsZUdyaWQoJ3BsYXllcicsIHRoaXMucGxheWVyQ2VsbEVscywgcGxheWVyQWN0aXZlRmFjZUNlbGxzLCBob3ZlcmVkRmFjZXMpO1xuICAgIHRoaXMucmVuZGVyU2luZ2xlR3JpZCgnZW5lbXknLCB0aGlzLmVuZW15Q2VsbEVscywgZW5lbXlBY3RpdmVGYWNlQ2VsbHMsIG5ldyBTZXQoKSk7XG4gIH1cblxuICBwcml2YXRlIHJlbmRlclNpbmdsZUdyaWQoXG4gICAgc2lkZTogQm9hcmRTaWRlLFxuICAgIGNlbGxFbHM6IEhUTUxFbGVtZW50W10sXG4gICAgYWN0aXZlRmFjZUNlbGxzOiBTZXQ8bnVtYmVyPixcbiAgICBob3ZlcmVkRmFjZXM6IFNldDx1bmtub3duPlxuICApOiB2b2lkIHtcbiAgICBjb25zdCBib2FyZCA9IHRoaXMuZW5naW5lLmdldEJvYXJkKHNpZGUpO1xuICAgIGNvbnN0IGlzRGVwbG95UGhhc2UgPSB0aGlzLmVuZ2luZS5zY3JlZW4gPT09ICdwbGF5aW5nJyAmJiB0aGlzLmVuZ2luZS5waGFzZSA9PT0gJ2RlcGxveSc7XG5cbiAgICBmb3IgKGxldCBpID0gMDsgaSA8IDk7IGkrKykge1xuICAgICAgY29uc3QgZWwgPSBjZWxsRWxzW2ldO1xuICAgICAgY29uc3QgdW5pdCA9IGJvYXJkW2ldO1xuICAgICAgY29uc3QgZGVwbG95YWJsZSA9XG4gICAgICAgIHNpZGUgPT09ICdwbGF5ZXInICYmXG4gICAgICAgIHRoaXMuZW5naW5lLnNlbGVjdGVkSGFuZEluZGV4ICE9PSBudWxsICYmXG4gICAgICAgIHRoaXMuZW5naW5lLmNhbkRlcGxveVRvKHRoaXMuZW5naW5lLnNlbGVjdGVkSGFuZEluZGV4LCBpKTtcblxuICAgICAgY29uc3QgaXNBY3RpdmVGYWNlID0gYWN0aXZlRmFjZUNlbGxzLmhhcyhpKTtcbiAgICAgIGNvbnN0IGlzQXR0YWNraW5nID1cbiAgICAgICAgdGhpcy5hY3RpdmVBdHRhY2tlciAhPT0gbnVsbCAmJlxuICAgICAgICB0aGlzLmFjdGl2ZUF0dGFja2VyLnNpZGUgPT09IHNpZGUgJiZcbiAgICAgICAgdGhpcy5hY3RpdmVBdHRhY2tlci5jZWxsID09PSBpO1xuICAgICAgY29uc3QgaXNIaXQgPSB0aGlzLmhpdENlbGxzLmhhcyhgJHtzaWRlfToke2l9YCk7XG4gICAgICBjb25zdCBpc1ZlaGljbGUgPSBpID09PSBDRU5URVJfQ0VMTDtcbiAgICAgIGNvbnN0IGlzUmVjYWxsYWJsZSA9IEJvb2xlYW4oXG4gICAgICAgIHNpZGUgPT09ICdwbGF5ZXInICYmIGlzRGVwbG95UGhhc2UgJiYgdW5pdCAmJiAhdW5pdC5pc1ZlaGljbGUgJiYgdW5pdC5qdXN0RGVwbG95ZWRcbiAgICAgICk7XG4gICAgICBjb25zdCBpc0Rpc21pc3NpYmxlID0gQm9vbGVhbihcbiAgICAgICAgc2lkZSA9PT0gJ3BsYXllcicgJiYgaXNEZXBsb3lQaGFzZSAmJiB1bml0ICYmICF1bml0LmlzVmVoaWNsZSAmJiAhdW5pdC5qdXN0RGVwbG95ZWRcbiAgICAgICk7XG4gICAgICBjb25zdCBpc0xlZ2VuZCA9IEJvb2xlYW4odW5pdCAmJiAhdW5pdC5pc1ZlaGljbGUgJiYgdW5pdC5kZWYuY29zdCA+PSA2KTtcblxuICAgICAgbGV0IGlzUHJldmlld0ZhY2UgPSBmYWxzZTtcbiAgICAgIGlmIChzaWRlID09PSAncGxheWVyJyAmJiBob3ZlcmVkRmFjZXMuc2l6ZSA+IDAgJiYgaSAhPT0gQ0VOVEVSX0NFTEwpIHtcbiAgICAgICAgY29uc3QgZmFjZXMgPSBnZXRGYWNlc0ZvckNlbGwoaSk7XG4gICAgICAgIGlmIChmYWNlcy5zb21lKChmKSA9PiBob3ZlcmVkRmFjZXMuaGFzKGYpKSkge1xuICAgICAgICAgIGlzUHJldmlld0ZhY2UgPSB0cnVlO1xuICAgICAgICB9XG4gICAgICB9XG5cbiAgICAgIGVsLmNsYXNzTmFtZSA9ICdncmlkLWNlbGwnO1xuICAgICAgaWYgKGlzVmVoaWNsZSkgZWwuY2xhc3NMaXN0LmFkZCgnY2VsbC12ZWhpY2xlJywgYHZlaGljbGUtJHtzaWRlfWApO1xuICAgICAgaWYgKGlzTGVnZW5kKSBlbC5jbGFzc0xpc3QuYWRkKCdjZWxsLWxlZ2VuZCcpO1xuICAgICAgaWYgKGRlcGxveWFibGUpIGVsLmNsYXNzTGlzdC5hZGQoJ2NlbGwtZGVwbG95YWJsZScpO1xuICAgICAgaWYgKGlzUmVjYWxsYWJsZSkgZWwuY2xhc3NMaXN0LmFkZCgnY2VsbC1yZWNhbGxhYmxlJyk7XG4gICAgICBpZiAoaXNEaXNtaXNzaWJsZSkgZWwuY2xhc3NMaXN0LmFkZCgnY2VsbC1kaXNtaXNzaWJsZScpO1xuICAgICAgaWYgKGlzUHJldmlld0ZhY2UpIGVsLmNsYXNzTGlzdC5hZGQoJ2NlbGwtZmFjZS1wcmV2aWV3Jyk7XG4gICAgICBpZiAoaXNBY3RpdmVGYWNlKSBlbC5jbGFzc0xpc3QuYWRkKCdjZWxsLWFjdGl2ZS1mYWNlJyk7XG4gICAgICBpZiAoaXNBdHRhY2tpbmcpIGVsLmNsYXNzTGlzdC5hZGQoJ2NlbGwtYXR0YWNraW5nJyk7XG4gICAgICBpZiAoaXNIaXQpIGVsLmNsYXNzTGlzdC5hZGQoJ2NlbGwtaGl0Jyk7XG5cbiAgICAgIGNvbnN0IHZlcnRpY2FsID0gdGhpcy5pc1ZlcnRpY2FsQ2xhc2hMYXlvdXQoKTtcbiAgICAgIGNvbnN0IGx1bmdlRGlyID0gdmVydGljYWxcbiAgICAgICAgPyBzaWRlID09PSAncGxheWVyJ1xuICAgICAgICAgID8gJ3VwJ1xuICAgICAgICAgIDogJ2Rvd24nXG4gICAgICAgIDogc2lkZSA9PT0gJ3BsYXllcidcbiAgICAgICAgPyAncmlnaHQnXG4gICAgICAgIDogJ2xlZnQnO1xuICAgICAgY29uc3QgcmVjb2lsRGlyID0gdmVydGljYWxcbiAgICAgICAgPyBzaWRlID09PSAncGxheWVyJ1xuICAgICAgICAgID8gJ2Rvd24nXG4gICAgICAgICAgOiAndXAnXG4gICAgICAgIDogc2lkZSA9PT0gJ3BsYXllcidcbiAgICAgICAgPyAnbGVmdCdcbiAgICAgICAgOiAncmlnaHQnO1xuXG4gICAgICBjb25zdCBsdW5nZUNsYXNzID0gaXNBdHRhY2tpbmdcbiAgICAgICAgPyBgIHRva2VuLWx1bmdlLSR7dGhpcy5hY3RpdmVBdHRhY2tlciEuYXR0YWNrVHlwZX0gdG9rZW4tbHVuZ2UtJHtsdW5nZURpcn1gXG4gICAgICAgIDogJyc7XG4gICAgICBjb25zdCByZWNvaWxDbGFzcyA9IGlzSGl0XG4gICAgICAgID8gYCB0b2tlbi1oaXQtcmVjb2lsIHRva2VuLXJlY29pbC0ke3JlY29pbERpcn1gXG4gICAgICAgIDogJyc7XG5cbiAgICAgIGlmICghdW5pdCkge1xuICAgICAgICBlbC5pbm5lckhUTUwgPSBgXG4gICAgICAgICAgPGRpdiBjbGFzcz1cImNlbGwtdXByaWdodFwiPlxuICAgICAgICAgICAgPHNwYW4gY2xhc3M9XCJjZWxsLWNvb3JkXCI+JHt0aGlzLmVuZ2luZS5jZWxsTGFiZWwoaSl9PC9zcGFuPlxuICAgICAgICAgICAgPHNwYW4gY2xhc3M9XCJjZWxsLWVtcHR5LXJ1bmVcIj4ke2RlcGxveWFibGUgPyAnXHVGRjBCJyA6ICdcdTAwQjcnfTwvc3Bhbj5cbiAgICAgICAgICA8L2Rpdj5cbiAgICAgICAgYDtcbiAgICAgIH0gZWxzZSBpZiAodW5pdC5pc1ZlaGljbGUpIHtcbiAgICAgICAgY29uc3QgaHBQY3QgPSBNYXRoLm1heCgwLCBNYXRoLm1pbigxMDAsICh1bml0LmhwIC8gdW5pdC5tYXhIcCkgKiAxMDApKTtcbiAgICAgICAgY29uc3QgdkRlZiA9IHVuaXQudmVoaWNsZURlZjtcbiAgICAgICAgY29uc3QgYmFkZ2VUZXh0ID0gdkRlZiA/IHZEZWYuc2hvcnRCYWRnZSA6ICdcdTI3MjZcdTZBMTlcdTZFOTYnO1xuICAgICAgICBjb25zdCBzaG9ydE5hbWUgPSB2RGVmID8gdkRlZi5zaG9ydE5hbWUgOiB1bml0LnNpZGUgPT09ICdwbGF5ZXInID8gJ1x1ODFFQVx1OEVDRFx1MzBCM1x1MzBBMicgOiAnXHU2NTc1XHU4RUNEXHUzMEIzXHUzMEEyJztcbiAgICAgICAgY29uc3QgZW1ibGVtQ29sb3IgPSB2RGVmID8gYHN0eWxlPVwiY29sb3I6JHt2RGVmLmFjY2VudH1cImAgOiAnJztcbiAgICAgICAgY29uc3QgdmVoVGlwID0gdkRlZj8uYXJtb3IgPyAnaGVhdnlfYXJtb3InIDogdkRlZj8uZmlyc3RTdHJpa2UgPyAnZmlyc3Rfc3RyaWtlJyA6ICcnO1xuICAgICAgICBjb25zdCB2ZWhUaXBBdHRyID0gdmVoVGlwID8gYGRhdGEtdGlwPVwiJHt2ZWhUaXB9XCJgIDogJyc7XG4gICAgICAgIGVsLmlubmVySFRNTCA9IGBcbiAgICAgICAgICA8ZGl2IGNsYXNzPVwiY2VsbC11cHJpZ2h0XCI+XG4gICAgICAgICAgICA8ZGl2IGNsYXNzPVwidW5pdC10b2tlbiB2ZWhpY2xlLXRva2VuIHNpZGUtJHt1bml0LnNpZGV9JHtsdW5nZUNsYXNzfSR7cmVjb2lsQ2xhc3N9XCI+XG4gICAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJ0b2tlbi10b3Atcm93XCI+XG4gICAgICAgICAgICAgICAgPHNwYW4gY2xhc3M9XCJ0b2tlbi1waWxsIHBpbGwtdmVoaWNsZVwiPiR7c2hvcnROYW1lfTwvc3Bhbj5cbiAgICAgICAgICAgICAgICA8c3BhbiBjbGFzcz1cInRva2VuLXBpbGwgcGlsbC10eXBlLWFvZSR7dmVoVGlwID8gJyB0aXAtYmFkZ2UnIDogJyd9XCIgJHt2ZWhUaXBBdHRyfT4ke2JhZGdlVGV4dH08L3NwYW4+XG4gICAgICAgICAgICAgIDwvZGl2PlxuICAgICAgICAgICAgICA8ZGl2IGNsYXNzPVwidG9rZW4tZW1ibGVtIGVtYmxlbS12ZWhpY2xlIHNpZGUtJHt1bml0LnNpZGV9XCIgJHtlbWJsZW1Db2xvcn0+XG4gICAgICAgICAgICAgICAgJHtyZW5kZXJDYXJkU3ZnSWNvbih1bml0LmRlZi5pY29uKX1cbiAgICAgICAgICAgICAgPC9kaXY+XG4gICAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJ0b2tlbi1uYW1lIHRva2VuLXZlaGljbGUtbW9iaWxlLW5hbWVcIj4ke3Nob3J0TmFtZX08L2Rpdj5cbiAgICAgICAgICAgICAgPGRpdiBjbGFzcz1cInZlaGljbGUtaHAtYmFyLXdyYXBcIj5cbiAgICAgICAgICAgICAgICA8ZGl2IGNsYXNzPVwidmVoaWNsZS1ocC1maWxsIHNpZGUtJHt1bml0LnNpZGV9XCIgc3R5bGU9XCJ3aWR0aDoke2hwUGN0fSVcIj48L2Rpdj5cbiAgICAgICAgICAgICAgPC9kaXY+XG4gICAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJ0b2tlbi1zdGF0cy1yb3dcIj5cbiAgICAgICAgICAgICAgICA8c3BhbiBjbGFzcz1cInN0YXQtcGlsbCBzdGF0LWF0XCI+QVQgJHt1bml0LmF0fTwvc3Bhbj5cbiAgICAgICAgICAgICAgICA8c3BhbiBjbGFzcz1cInN0YXQtcGlsbCBzdGF0LWhwJHt1bml0LmhwIDwgdW5pdC5tYXhIcCA/ICcgZGFtYWdlZCcgOiAnJ31cIj5IUCAke3VuaXQuaHB9PC9zcGFuPlxuICAgICAgICAgICAgICA8L2Rpdj5cbiAgICAgICAgICAgIDwvZGl2PlxuICAgICAgICAgIDwvZGl2PlxuICAgICAgICBgO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgY29uc3QgZGFtYWdlZCA9IHVuaXQuaHAgPCB1bml0Lm1heEhwO1xuICAgICAgICBjb25zdCBhdEJ1ZmZlZCA9IHVuaXQuYmFzZUF0ICE9PSB1bmRlZmluZWQgJiYgdW5pdC5hdCA+IHVuaXQuYmFzZUF0O1xuICAgICAgICBjb25zdCBhdERlYnVmZmVkID0gdW5pdC5iYXNlQXQgIT09IHVuZGVmaW5lZCAmJiB1bml0LmF0IDwgdW5pdC5iYXNlQXQ7XG4gICAgICAgIGNvbnN0IGFybW9yQmFkZ2UgPSB1bml0LmFybW9yXG4gICAgICAgICAgPyBgPHNwYW4gY2xhc3M9XCJ0b2tlbi1hcm1vci1waXAgdGlwLWJhZGdlXCIgZGF0YS10aXA9XCJoZWF2eV9hcm1vclwiPlx1RDgzRFx1REVFMSR7dW5pdC5hcm1vciA+IDEgPyB1bml0LmFybW9yIDogJyd9PC9zcGFuPmBcbiAgICAgICAgICA6ICcnO1xuICAgICAgICBjb25zdCBmaXJzdFN0cmlrZVBpcCA9IHVuaXQuZmlyc3RTdHJpa2VcbiAgICAgICAgICA/ICc8c3BhbiBjbGFzcz1cInRva2VuLWZpcnN0LXN0cmlrZS1waXAgdGlwLWJhZGdlXCIgZGF0YS10aXA9XCJmaXJzdF9zdHJpa2VcIj5cdTI2QTFcdTUxNDhcdTUyMzY8L3NwYW4+J1xuICAgICAgICAgIDogJyc7XG4gICAgICAgIGNvbnN0IHBpZXJjZVBpcCA9IHVuaXQucGllcmNlICYmICF1bml0LmZpcnN0U3RyaWtlXG4gICAgICAgICAgPyAnPHNwYW4gY2xhc3M9XCJ0b2tlbi1waWVyY2UtcGlwIHRpcC1iYWRnZVwiIGRhdGEtdGlwPVwicGllcmNlXCI+XHUyN0I2XHU4Q0FCXHU5MDFBPC9zcGFuPidcbiAgICAgICAgICA6ICcnO1xuICAgICAgICBjb25zdCByZWNhbGxQaXAgPSBpc1JlY2FsbGFibGVcbiAgICAgICAgICA/ICc8c3BhbiBjbGFzcz1cInRva2VuLXJlY2FsbC1iYWRnZVwiIHRpdGxlPVwiXHUzMEJGXHUzMEMzXHUzMEQ3XHUzMDY3XHU2MjRCXHU2NzJEXHUzMDc4XHU2MjNCXHUzMDU5XCI+XHUyMUE5XHU2MjNCXHUzMDU5PC9zcGFuPidcbiAgICAgICAgICA6ICcnO1xuICAgICAgICBjb25zdCBkaXNtaXNzUGlwID0gaXNEaXNtaXNzaWJsZVxuICAgICAgICAgID8gYDxzcGFuIGNsYXNzPVwidG9rZW4tZGlzbWlzcy1waXBcIiB0aXRsZT1cIlx1MzBCRlx1MzBDM1x1MzBEN1x1MzA2N1x1NUYzN1x1NTIzNlx1NkQ4OFx1NTNCQlx1RkYwOEhQIC0ke3RoaXMuZW5naW5lLmdldERpc21pc3NIcENvc3QoKX1cdUZGMDlcIj5cdTI3MTU8L3NwYW4+YFxuICAgICAgICAgIDogJyc7XG4gICAgICAgIGNvbnN0IGxlZ2VuZENsYXNzID0gaXNMZWdlbmQgPyAnIHRva2VuLWxlZ2VuZCcgOiAnJztcbiAgICAgICAgZWwuaW5uZXJIVE1MID0gYFxuICAgICAgICAgIDxkaXYgY2xhc3M9XCJjZWxsLXVwcmlnaHRcIj5cbiAgICAgICAgICAgIDxkaXYgY2xhc3M9XCJ1bml0LXRva2VuIHNpZGUtJHt1bml0LnNpZGV9IHR5cGUtJHt1bml0LmF0dGFja1R5cGV9IGF0dHItJHt1bml0LmF0dHJpYnV0ZX0ke2xlZ2VuZENsYXNzfSR7bHVuZ2VDbGFzc30ke3JlY29pbENsYXNzfVwiPlxuICAgICAgICAgICAgICA8ZGl2IGNsYXNzPVwidG9rZW4tdG9wLXJvd1wiPlxuICAgICAgICAgICAgICAgIDxzcGFuIGNsYXNzPVwidG9rZW4tcGlsbCBwaWxsLWF0dHItJHt1bml0LmF0dHJpYnV0ZX1cIj4ke0FUVFJJQlVURV9JQ09OW3VuaXQuYXR0cmlidXRlXX0ke0FUVFJJQlVURV9MQUJFTFt1bml0LmF0dHJpYnV0ZV19PC9zcGFuPlxuICAgICAgICAgICAgICAgIDxzcGFuIGNsYXNzPVwidG9rZW4tcGlsbCBwaWxsLXR5cGUtJHt1bml0LmF0dGFja1R5cGV9XCI+JHtBVFRBQ0tfVFlQRV9JQ09OW3VuaXQuYXR0YWNrVHlwZV19JHtBVFRBQ0tfUkFOR0VfTEFCRUxbdW5pdC5hdHRhY2tSYW5nZV19PC9zcGFuPlxuICAgICAgICAgICAgICA8L2Rpdj5cbiAgICAgICAgICAgICAgPGRpdiBjbGFzcz1cInRva2VuLWVtYmxlbSB0eXBlLSR7dW5pdC5hdHRhY2tUeXBlfVwiPlxuICAgICAgICAgICAgICAgICR7cmVuZGVyQ2FyZFN2Z0ljb24odW5pdC5kZWYuaWNvbil9XG4gICAgICAgICAgICAgICAgJHtmaXJzdFN0cmlrZVBpcH1cbiAgICAgICAgICAgICAgICAke3BpZXJjZVBpcH1cbiAgICAgICAgICAgICAgICAke3JlY2FsbFBpcH1cbiAgICAgICAgICAgICAgICAke2Rpc21pc3NQaXB9XG4gICAgICAgICAgICAgICAgJHthcm1vckJhZGdlfVxuICAgICAgICAgICAgICA8L2Rpdj5cbiAgICAgICAgICAgICAgPGRpdiBjbGFzcz1cInRva2VuLW5hbWVcIj48c3BhbiBjbGFzcz1cInRva2VuLW5hbWUtZnVsbFwiPiR7dW5pdC5kZWYubmFtZX08L3NwYW4+PHNwYW4gY2xhc3M9XCJ0b2tlbi1uYW1lLXNob3J0XCI+JHt1bml0LmRlZi5zaG9ydE5hbWV9PC9zcGFuPjwvZGl2PlxuICAgICAgICAgICAgICA8ZGl2IGNsYXNzPVwidG9rZW4tc3RhdHMtcm93XCI+XG4gICAgICAgICAgICAgICAgPHNwYW4gY2xhc3M9XCJzdGF0LXBpbGwgc3RhdC1hdCR7YXRCdWZmZWQgPyAnIGJ1ZmZlZCcgOiBhdERlYnVmZmVkID8gJyBkZWJ1ZmZlZCcgOiAnJ31cIj5BVCAke3VuaXQuYXR9PC9zcGFuPlxuICAgICAgICAgICAgICAgIDxzcGFuIGNsYXNzPVwic3RhdC1waWxsIHN0YXQtaHAke2RhbWFnZWQgPyAnIGRhbWFnZWQnIDogJyd9XCI+SFAgJHt1bml0LmhwfTwvc3Bhbj5cbiAgICAgICAgICAgICAgPC9kaXY+XG4gICAgICAgICAgICA8L2Rpdj5cbiAgICAgICAgICA8L2Rpdj5cbiAgICAgICAgYDtcbiAgICAgIH1cbiAgICB9XG4gIH1cblxuICBwcml2YXRlIHJlbmRlckNhcmRCYWRnZXNIdG1sKGM6IENhcmREZWYsIG1heEV4dHJhID0gMik6IHN0cmluZyB7XG4gICAgY29uc3QgdHJhaXRzID0gZ2V0Q2FyZFRyYWl0QmFkZ2VzKGMpLnNsaWNlKDAsIG1heEV4dHJhKTtcbiAgICBjb25zdCBleHRyYUh0bWwgPSB0cmFpdHNcbiAgICAgIC5tYXAoXG4gICAgICAgICh0KSA9PlxuICAgICAgICAgIGA8c3BhbiBjbGFzcz1cImNhcmQtdHJhaXQtcGlsbCB0aXAtYmFkZ2UgJHt0LmNzc0NsYXNzID8/ICcnfVwiIGRhdGEtdGlwPVwiJHt0LnRpcEtleX1cIj4ke3QudGV4dH08L3NwYW4+YFxuICAgICAgKVxuICAgICAgLmpvaW4oJycpO1xuICAgIHJldHVybiBgXG4gICAgICA8c3BhbiBjbGFzcz1cImNhcmQtdHlwZS1waWxsIHBpbGwtdHlwZS0ke2MuYXR0YWNrVHlwZX0gdGlwLWJhZGdlXCIgZGF0YS10aXA9XCIke2MuYXR0YWNrVHlwZX1cIj4ke0FUVEFDS19UWVBFX0lDT05bYy5hdHRhY2tUeXBlXX0ke0FUVEFDS19UWVBFX0xBQkVMW2MuYXR0YWNrVHlwZV19PC9zcGFuPlxuICAgICAgPHNwYW4gY2xhc3M9XCJjYXJkLXJhbmdlLXBpbGwgdGlwLWJhZGdlXCIgZGF0YS10aXA9XCIke2MuYXR0YWNrUmFuZ2V9XCI+JHtBVFRBQ0tfUkFOR0VfTEFCRUxbYy5hdHRhY2tSYW5nZV19PC9zcGFuPlxuICAgICAgJHtleHRyYUh0bWx9XG4gICAgYDtcbiAgfVxuXG4gIHByaXZhdGUgcmVuZGVySGFuZCgpOiB2b2lkIHtcbiAgICB0aGlzLmVsSGFuZENhcmRzLmlubmVySFRNTCA9ICcnO1xuICAgIGNvbnN0IHZlaCA9IHRoaXMuZW5naW5lLnBsYXllclZlaGljbGVEZWY7XG5cbiAgICB0aGlzLmVuZ2luZS5oYW5kLmZvckVhY2goKGhjLCBpZHgpID0+IHtcbiAgICAgIGNvbnN0IGMgPSBoYy5kZWY7XG4gICAgICBjb25zdCBlZmZDb3N0ID0gZ2V0RWZmZWN0aXZlQ2FyZENvc3RGb3JWZWhpY2xlKGMsIHZlaCk7XG4gICAgICBjb25zdCBlZmZBdCA9IGdldEVmZmVjdGl2ZUNhcmRBdEZvclZlaGljbGUoYywgdmVoKTtcbiAgICAgIGNvbnN0IGFmZm9yZGFibGUgPSB0aGlzLmVuZ2luZS5waGFzZSA9PT0gJ2RlcGxveScgJiYgdGhpcy5lbmdpbmUubWFuYSA+PSBlZmZDb3N0O1xuICAgICAgY29uc3Qgc2VsZWN0ZWQgPSB0aGlzLmVuZ2luZS5zZWxlY3RlZEhhbmRJbmRleCA9PT0gaWR4O1xuICAgICAgY29uc3QgY29zdFJlZHVjZWQgPSBlZmZDb3N0IDwgYy5jb3N0O1xuICAgICAgY29uc3QgYXRCdWZmZWQgPSBlZmZBdCA+IGMuYXQ7XG4gICAgICBjb25zdCBhdERlYnVmZmVkID0gZWZmQXQgPCBjLmF0O1xuICAgICAgY29uc3QgaXNMZWdlbmQgPSBjLmNvc3QgPj0gNjtcblxuICAgICAgY29uc3QgcmliYm9uSHRtbCA9IGhjLmZyb21SZXdhcmRcbiAgICAgICAgPyAnPHNwYW4gY2xhc3M9XCJjYXJkLWRyYWZ0LXJpYmJvbiByZXdhcmQtcmliYm9uXCI+XHUyNjA1XHU1ODMxXHU5MTZDPC9zcGFuPidcbiAgICAgICAgOiBoYy5mcm9tRHJhZnRcbiAgICAgICAgPyAnPHNwYW4gY2xhc3M9XCJjYXJkLWRyYWZ0LXJpYmJvblwiPlx1MzBDOVx1MzBFOVx1MzBENVx1MzBDODwvc3Bhbj4nXG4gICAgICAgIDogaXNMZWdlbmRcbiAgICAgICAgPyAnPHNwYW4gY2xhc3M9XCJjYXJkLWRyYWZ0LXJpYmJvbiBsZWdlbmQtcmliYm9uXCI+XHUyNjA1XHU0RjFEXHU4QUFDPC9zcGFuPidcbiAgICAgICAgOiAnJztcblxuICAgICAgY29uc3QgYnRuID0gZG9jdW1lbnQuY3JlYXRlRWxlbWVudCgnYnV0dG9uJyk7XG4gICAgICBidG4udHlwZSA9ICdidXR0b24nO1xuICAgICAgYnRuLmNsYXNzTmFtZSA9IGBoYW5kLWNhcmQgdHlwZS0ke2MuYXR0YWNrVHlwZX0gYXR0ci0ke2MuYXR0cmlidXRlfSR7c2VsZWN0ZWQgPyAnIHNlbGVjdGVkJyA6ICcnfSR7XG4gICAgICAgIGFmZm9yZGFibGUgPyAnJyA6ICcgdW5hZmZvcmRhYmxlJ1xuICAgICAgfSR7aGMuZnJvbURyYWZ0IHx8IGhjLmZyb21SZXdhcmQgPyAnIGZyb20tZHJhZnQnIDogJyd9JHtpc0xlZ2VuZCA/ICcgY29zdC1sZWdlbmQnIDogJyd9YDtcbiAgICAgIGJ0bi5pbm5lckhUTUwgPSBgXG4gICAgICAgICR7cmliYm9uSHRtbH1cbiAgICAgICAgPGRpdiBjbGFzcz1cImNhcmQtdG9wLWJhclwiPlxuICAgICAgICAgIDxzcGFuIGNsYXNzPVwiY2FyZC1jb3N0LWdlbSR7aXNMZWdlbmQgPyAnIGNvc3QtZ2VtLWxlZ2VuZCcgOiAnJ30ke2Nvc3RSZWR1Y2VkID8gJyBjb3N0LXJlZHVjZWQnIDogJyd9XCIgdGl0bGU9XCJcdTMwQjNcdTMwQjlcdTMwQzhcIj4ke2VmZkNvc3R9PC9zcGFuPlxuICAgICAgICAgIDxzcGFuIGNsYXNzPVwiY2FyZC1hdHRyLXBpbGwgcGlsbC1hdHRyLSR7Yy5hdHRyaWJ1dGV9IHRpcC1iYWRnZVwiIGRhdGEtdGlwPVwiJHtjLmF0dHJpYnV0ZX1cIj4ke0FUVFJJQlVURV9JQ09OW2MuYXR0cmlidXRlXX0gJHtBVFRSSUJVVEVfTEFCRUxbYy5hdHRyaWJ1dGVdfTwvc3Bhbj5cbiAgICAgICAgPC9kaXY+XG4gICAgICAgIDxkaXYgY2xhc3M9XCJjYXJkLWVtYmxlbS1yb3cgdHlwZS0ke2MuYXR0YWNrVHlwZX1cIj5cbiAgICAgICAgICAke3JlbmRlckNhcmRTdmdJY29uKGMuaWNvbil9XG4gICAgICAgIDwvZGl2PlxuICAgICAgICA8ZGl2IGNsYXNzPVwiY2FyZC10aXRsZVwiPiR7Yy5uYW1lfTwvZGl2PlxuICAgICAgICA8ZGl2IGNsYXNzPVwiY2FyZC10YWdzLXJvd1wiPlxuICAgICAgICAgICR7dGhpcy5yZW5kZXJDYXJkQmFkZ2VzSHRtbChjLCAyKX1cbiAgICAgICAgPC9kaXY+XG4gICAgICAgIDxkaXYgY2xhc3M9XCJjYXJkLXN0YXRzLWZvb3RlclwiPlxuICAgICAgICAgIDxzcGFuIGNsYXNzPVwiY2FyZC1zdGF0LWJveCBzdGF0LWF0JHthdEJ1ZmZlZCA/ICcgYnVmZmVkJyA6IGF0RGVidWZmZWQgPyAnIGRlYnVmZmVkJyA6ICcnfVwiPkFUICR7ZWZmQXR9PC9zcGFuPlxuICAgICAgICAgIDxzcGFuIGNsYXNzPVwiY2FyZC1zdGF0LWJveCBzdGF0LWhwXCI+SFAgJHtjLmhwfTwvc3Bhbj5cbiAgICAgICAgPC9kaXY+XG4gICAgICBgO1xuICAgICAgYnRuLmFkZEV2ZW50TGlzdGVuZXIoJ2NsaWNrJywgKCkgPT4gdGhpcy5vbkhhbmRDYXJkQ2xpY2soaWR4KSk7XG4gICAgICBidG4uYWRkRXZlbnRMaXN0ZW5lcignbW91c2VlbnRlcicsICgpID0+IHtcbiAgICAgICAgaWYgKHRoaXMuZW5naW5lLnNlbGVjdGVkSGFuZEluZGV4ID09PSBudWxsKSB7XG4gICAgICAgICAgdGhpcy5zaG93SW5zcGVjdCh0aGlzLmZvcm1hdENhcmRJbnNwZWN0KGMpKTtcbiAgICAgICAgfVxuICAgICAgfSk7XG4gICAgICBidG4uYWRkRXZlbnRMaXN0ZW5lcignbW91c2VsZWF2ZScsICgpID0+IHtcbiAgICAgICAgaWYgKHRoaXMuZW5naW5lLnNlbGVjdGVkSGFuZEluZGV4ID09PSBudWxsKSB7XG4gICAgICAgICAgdGhpcy5oaWRlSW5zcGVjdCgpO1xuICAgICAgICB9XG4gICAgICB9KTtcblxuICAgICAgdGhpcy5lbEhhbmRDYXJkcy5hcHBlbmRDaGlsZChidG4pO1xuICAgIH0pO1xuICB9XG5cbiAgcHJpdmF0ZSByZW5kZXJMb2coKTogdm9pZCB7XG4gICAgdGhpcy5lbExvZ0xpc3QuaW5uZXJIVE1MID0gJyc7XG4gICAgZm9yIChjb25zdCBlbnRyeSBvZiB0aGlzLmVuZ2luZS5sb2dzKSB7XG4gICAgICBjb25zdCBsaSA9IGRvY3VtZW50LmNyZWF0ZUVsZW1lbnQoJ2xpJyk7XG4gICAgICBsaS5jbGFzc05hbWUgPSBgbG9nLWl0ZW0ga2luZC0ke2VudHJ5LmtpbmR9YDtcbiAgICAgIGxpLnRleHRDb250ZW50ID0gYFtTJHtlbnRyeS5zdGFnZX0tVCR7ZW50cnkudHVybn1dICR7ZW50cnkudGV4dH1gO1xuICAgICAgdGhpcy5lbExvZ0xpc3QuYXBwZW5kQ2hpbGQobGkpO1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgcmVuZGVyT3ZlcmxheXMoKTogdm9pZCB7XG4gICAgY29uc3QgYXBwRWwgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnYXBwJyk7XG4gICAgaWYgKGFwcEVsKSB7XG4gICAgICBhcHBFbC5jbGFzc0xpc3QudG9nZ2xlKCdvdmVybGF5LWFjdGl2ZScsIHRoaXMuZW5naW5lLnNjcmVlbiA9PT0gJ3RpdGxlJyB8fCB0aGlzLmVuZ2luZS5zY3JlZW4gPT09ICdkcmFmdCcpO1xuICAgIH1cbiAgICB0aGlzLmVsVGl0bGVPdmVybGF5LmNsYXNzTGlzdC50b2dnbGUoJ2hpZGRlbicsIHRoaXMuZW5naW5lLnNjcmVlbiAhPT0gJ3RpdGxlJyk7XG4gICAgdGhpcy5lbERyYWZ0T3ZlcmxheS5jbGFzc0xpc3QudG9nZ2xlKCdoaWRkZW4nLCB0aGlzLmVuZ2luZS5zY3JlZW4gIT09ICdkcmFmdCcpO1xuICAgIHRoaXMuZWxSZXdhcmRPdmVybGF5LmNsYXNzTGlzdC50b2dnbGUoJ2hpZGRlbicsIHRoaXMuZW5naW5lLnNjcmVlbiAhPT0gJ3Jld2FyZCcpO1xuICAgIHRoaXMuZWxSZXN1bHRPdmVybGF5LmNsYXNzTGlzdC50b2dnbGUoJ2hpZGRlbicsIHRoaXMuZW5naW5lLnNjcmVlbiAhPT0gJ2dhbWVvdmVyJyk7XG4gICAgdGhpcy5lbEZsYXZvck92ZXJsYXkuY2xhc3NMaXN0LnRvZ2dsZSgnaGlkZGVuJywgIXRoaXMuZmxhdm9yT3ZlcmxheU9wZW4pO1xuXG4gICAgY29uc3Qgd2FpdGluZ1Jlc3VsdCA9IHRoaXMuZW5naW5lLmlzV2FpdGluZ0ZvclJlc3VsdCgpO1xuICAgIHRoaXMuZWxTdGFnZUVuZEJhci5jbGFzc0xpc3QudG9nZ2xlKCdoaWRkZW4nLCAhd2FpdGluZ1Jlc3VsdCk7XG4gICAgaWYgKHdhaXRpbmdSZXN1bHQpIHtcbiAgICAgIGNvbnN0IGlzV2luID0gdGhpcy5lbmdpbmUucGhhc2UgPT09ICd2aWN0b3J5JztcbiAgICAgIHRoaXMuZWxTdGFnZUVuZEJhci5jbGFzc0xpc3QudG9nZ2xlKCdkZWZlYXQnLCAhaXNXaW4pO1xuICAgICAgdGhpcy5lbFN0YWdlRW5kQmFkZ2UudGV4dENvbnRlbnQgPSBpc1dpblxuICAgICAgICA/IGBcdTI3MjYgU1RBR0UgJHt0aGlzLmVuZ2luZS5zdGFnZX0gQ0xFQVIgXHUyNzI2YFxuICAgICAgICA6IGBcdTI3MTYgU1RBR0UgJHt0aGlzLmVuZ2luZS5zdGFnZX0gREVGRUFUYDtcbiAgICAgIHRoaXMuZWxTdGFnZUVuZFRleHQudGV4dENvbnRlbnQgPSBpc1dpblxuICAgICAgICA/ICdcdTY1NzVcdThFQ0RcdTMwRDNcdTMwRkNcdTMwQUZcdTMwRUJcdTMwOTJcdTY0ODNcdTc4MzRcdUZGMDFcdTY3MDBcdTdENDJcdTc2RTRcdTk3NjJcdTMwOTJcdTc4QkFcdThBOERcdTMwNTdcdTMwNUZcdTMwODlcdTMwMENcdTMwRUFcdTMwQjZcdTMwRUJcdTMwQzhcdTMwNzhcdTMwMERcdTMwOTJcdTYyQkNcdTMwNTdcdTMwNjZcdTMwNEZcdTMwNjBcdTMwNTVcdTMwNDQnXG4gICAgICAgIDogJ1x1ODFFQVx1OEVDRFx1MzBEM1x1MzBGQ1x1MzBBRlx1MzBFQlx1MzA0Q1x1NjQ4M1x1NzgzNFx1MzA1NVx1MzA4Q1x1MzA3RVx1MzA1N1x1MzA1Rlx1MjAyNiBcdTY3MDBcdTdENDJcdTc2RTRcdTk3NjJcdTMwOTJcdTc4QkFcdThBOERcdTMwNTdcdTMwNUZcdTMwODlcdTMwMENcdTMwRUFcdTMwQjZcdTMwRUJcdTMwQzhcdTMwNzhcdTMwMERcdTMwOTJcdTYyQkNcdTMwNTdcdTMwNjZcdTMwNEZcdTMwNjBcdTMwNTVcdTMwNDQnO1xuICAgIH1cblxuICAgIGlmICh0aGlzLmVuZ2luZS5zY3JlZW4gPT09ICd0aXRsZScpIHtcbiAgICAgIHRoaXMucmVuZGVyVGl0bGVSZWNvcmQoKTtcbiAgICB9XG5cbiAgICBpZiAodGhpcy5lbmdpbmUuc2NyZWVuID09PSAnZHJhZnQnKSB7XG4gICAgICB0aGlzLnJlbmRlckRyYWZ0T3ZlcmxheSgpO1xuICAgIH1cblxuICAgIGlmICh0aGlzLmVuZ2luZS5zY3JlZW4gPT09ICdyZXdhcmQnKSB7XG4gICAgICB0aGlzLnJlbmRlclJld2FyZE92ZXJsYXkoKTtcbiAgICB9XG5cbiAgICBpZiAodGhpcy5lbmdpbmUuc2NyZWVuID09PSAnZ2FtZW92ZXInKSB7XG4gICAgICB0aGlzLnJlbmRlclJlc3VsdE92ZXJsYXkoKTtcbiAgICB9XG4gIH1cblxuICBwcml2YXRlIHJlbmRlckNob2ljZUNhcmRIdG1sKGM6IENhcmREZWYsIHZlaDogVmVoaWNsZURlZiwgaXNSZXdhcmQ6IGJvb2xlYW4pOiBzdHJpbmcge1xuICAgIGNvbnN0IGVmZkNvc3QgPSBnZXRFZmZlY3RpdmVDYXJkQ29zdEZvclZlaGljbGUoYywgdmVoKTtcbiAgICBjb25zdCBlZmZBdCA9IGdldEVmZmVjdGl2ZUNhcmRBdEZvclZlaGljbGUoYywgdmVoKTtcbiAgICBjb25zdCBjb3N0UmVkdWNlZCA9IGVmZkNvc3QgPCBjLmNvc3Q7XG4gICAgY29uc3QgYXRCdWZmZWQgPSBlZmZBdCA+IGMuYXQ7XG4gICAgY29uc3QgYXREZWJ1ZmZlZCA9IGVmZkF0IDwgYy5hdDtcbiAgICBjb25zdCBpc0xlZ2VuZCA9IGMuY29zdCA+PSA2O1xuICAgIGNvbnN0IHJpYmJvblRleHQgPSBpc1Jld2FyZCA/IGBcdTI2MDVcdTMwQjNcdTMwQjlcdTMwQzgke2MuY29zdH0gXHU0RjFEXHU4QUFDXHU3RDFBYCA6IGBcdTI2MDVcdTMwQjNcdTMwQjlcdTMwQzgke2MuY29zdH0gXHU1MjA3XHUzMDhBXHU2NzJEYDtcblxuICAgIHJldHVybiBgXG4gICAgICAke2lzTGVnZW5kID8gYDxzcGFuIGNsYXNzPVwiZHJhZnQtbGVnZW5kLXJpYmJvblwiPiR7cmliYm9uVGV4dH08L3NwYW4+YCA6ICcnfVxuICAgICAgPGRpdiBjbGFzcz1cImNhcmQtdG9wLWJhclwiIHN0eWxlPVwid2lkdGg6MTAwJVwiPlxuICAgICAgICA8c3BhbiBjbGFzcz1cImNhcmQtY29zdC1nZW0ke2lzTGVnZW5kID8gJyBjb3N0LWdlbS1sZWdlbmQnIDogJyd9JHtjb3N0UmVkdWNlZCA/ICcgY29zdC1yZWR1Y2VkJyA6ICcnfVwiPiR7ZWZmQ29zdH08L3NwYW4+XG4gICAgICAgIDxzcGFuIGNsYXNzPVwiY2FyZC1hdHRyLXBpbGwgcGlsbC1hdHRyLSR7Yy5hdHRyaWJ1dGV9IHRpcC1iYWRnZVwiIGRhdGEtdGlwPVwiJHtjLmF0dHJpYnV0ZX1cIj4ke0FUVFJJQlVURV9JQ09OW2MuYXR0cmlidXRlXX0gJHtBVFRSSUJVVEVfTEFCRUxbYy5hdHRyaWJ1dGVdfTwvc3Bhbj5cbiAgICAgIDwvZGl2PlxuICAgICAgPGRpdiBjbGFzcz1cImRyYWZ0LWVtYmxlbSB0eXBlLSR7Yy5hdHRhY2tUeXBlfVwiPlxuICAgICAgICAke3JlbmRlckNhcmRTdmdJY29uKGMuaWNvbil9XG4gICAgICA8L2Rpdj5cbiAgICAgIDxkaXYgY2xhc3M9XCJkcmFmdC1jYXJkLW5hbWVcIj4ke2MubmFtZX08L2Rpdj5cbiAgICAgIDxkaXYgY2xhc3M9XCJjYXJkLXRhZ3Mtcm93XCI+XG4gICAgICAgICR7dGhpcy5yZW5kZXJDYXJkQmFkZ2VzSHRtbChjLCAzKX1cbiAgICAgIDwvZGl2PlxuICAgICAgPGRpdiBjbGFzcz1cImNhcmQtc3RhdHMtZm9vdGVyXCIgc3R5bGU9XCJnYXA6OHB4O1wiPlxuICAgICAgICA8c3BhbiBjbGFzcz1cImNhcmQtc3RhdC1ib3ggc3RhdC1hdCR7YXRCdWZmZWQgPyAnIGJ1ZmZlZCcgOiBhdERlYnVmZmVkID8gJyBkZWJ1ZmZlZCcgOiAnJ31cIj5BVCAke2VmZkF0fSR7YXRCdWZmZWQgPyAnXHUyMTkxJyA6IGF0RGVidWZmZWQgPyAnXHUyMTkzJyA6ICcnfTwvc3Bhbj5cbiAgICAgICAgPHNwYW4gY2xhc3M9XCJjYXJkLXN0YXQtYm94IHN0YXQtaHBcIj5IUCAke2MuaHB9PC9zcGFuPlxuICAgICAgPC9kaXY+XG4gICAgICA8cCBjbGFzcz1cImRyYWZ0LWNhcmQtZGVzY1wiPiR7Yy5kZXNjfTwvcD5cbiAgICAgICR7aXNSZXdhcmQgPyAnPHNwYW4gY2xhc3M9XCJyZXdhcmQtcGljay1jdGFcIj5cdTMwNTNcdTMwNkVcdTMwQUJcdTMwRkNcdTMwQzlcdTMwOTJcdTczNzJcdTVGOTdcdTMwNTdcdTMwNjZcdTZCMjFcdTYyMjZcdTMwNzg8L3NwYW4+JyA6ICcnfVxuICAgIGA7XG4gIH1cblxuICBwcml2YXRlIHJlbmRlckRyYWZ0T3ZlcmxheSgpOiB2b2lkIHtcbiAgICBjb25zdCBpc1ZlaGljbGVTdGFnZSA9IHRoaXMuZW5naW5lLmRyYWZ0U3RhZ2UgPT09ICd2ZWhpY2xlJztcbiAgICB0aGlzLmVsRHJhZnRGcmFtZS5jbGFzc0xpc3QudG9nZ2xlKCd2ZWhpY2xlLW1vZGUnLCBpc1ZlaGljbGVTdGFnZSk7XG4gICAgdGhpcy5lbERyYWZ0Q2hvaWNlcy5jbGFzc0xpc3QudG9nZ2xlKCd2ZWhpY2xlLWNob2ljZXMnLCBpc1ZlaGljbGVTdGFnZSk7XG4gICAgdGhpcy5lbERyYWZ0Q2hvaWNlcy5pbm5lckhUTUwgPSAnJztcblxuICAgIGlmIChpc1ZlaGljbGVTdGFnZSkge1xuICAgICAgdGhpcy5lbERyYWZ0VGl0bGVUZXh0LnRleHRDb250ZW50ID0gJ1x1NTIxRFx1NjcxRlx1MzBEM1x1MzBGQ1x1MzBBRlx1MzBFQlx1OTA3OFx1NjI5RSc7XG4gICAgICB0aGlzLmVsRHJhZnRTdGVwLnRleHRDb250ZW50ID0gJ1NURVAgMSAvIDQnO1xuICAgICAgdGhpcy5lbERyYWZ0U3ViLnRleHRDb250ZW50ID1cbiAgICAgICAgYFx1NUYzN1x1MzA3Rlx1MzA2OFx1NjYwRVx1NzhCQVx1MzA2QVx1NTIzNlx1N0QwNFx1MzA5Mlx1NjMwMVx1MzA2NDVcdTdBMkVcdTMwRDNcdTMwRkNcdTMwQUZcdTMwRUJcdTMwNEJcdTMwODkxXHUzMDY0XHU5MDc4XHU2MjlFXHVGRjA4XHU1MjFEXHU2NzFGXHUzMEM3XHUzMEMzXHUzMEFEXHUzMDZGXHU1N0ZBXHU2NzJDJHtJTklUSUFMX0JBU0VfREVDS19TSVpFfVx1Njc5QVx1RkYwQlx1MzBDOVx1MzBFOVx1MzBENVx1MzBDODNcdTY3OUFcdUZGMURcdThBMDgke0lOSVRJQUxfVE9UQUxfREVDS19TSVpFfVx1Njc5QVx1RkYwOWA7XG4gICAgICB0aGlzLmVsRHJhZnRTZWxlY3RlZFZlaGljbGUuY2xhc3NMaXN0LmFkZCgnaGlkZGVuJyk7XG5cbiAgICAgIFZFSElDTEVfREVGUy5mb3JFYWNoKCh2KSA9PiB7XG4gICAgICAgIGNvbnN0IGNhcmQgPSBkb2N1bWVudC5jcmVhdGVFbGVtZW50KCdidXR0b24nKTtcbiAgICAgICAgY2FyZC50eXBlID0gJ2J1dHRvbic7XG4gICAgICAgIGNhcmQuY2xhc3NOYW1lID0gJ2RyYWZ0LWNhcmQgdmVoaWNsZS1jYXJkJztcbiAgICAgICAgY2FyZC5zdHlsZS5ib3JkZXJDb2xvciA9IHYuYWNjZW50O1xuICAgICAgICBjYXJkLmlubmVySFRNTCA9IGBcbiAgICAgICAgICA8ZGl2IGNsYXNzPVwiZHJhZnQtZW1ibGVtXCIgc3R5bGU9XCJjb2xvcjoke3YuYWNjZW50fTtib3JkZXItY29sb3I6JHt2LmFjY2VudH02NjtcIj5cbiAgICAgICAgICAgICR7cmVuZGVyQ2FyZFN2Z0ljb24odi5pY29uKX1cbiAgICAgICAgICA8L2Rpdj5cbiAgICAgICAgICA8ZGl2IGNsYXNzPVwiZHJhZnQtY2FyZC1uYW1lXCI+JHt2Lm5hbWV9PC9kaXY+XG4gICAgICAgICAgPGRpdiBjbGFzcz1cImNhcmQtc3RhdHMtZm9vdGVyXCIgc3R5bGU9XCJnYXA6NnB4O1wiPlxuICAgICAgICAgICAgPHNwYW4gY2xhc3M9XCJjYXJkLXN0YXQtYm94IHN0YXQtYXRcIj5BVCAke3YuYXR9JHt2LmZpcnN0U3RyaWtlID8gJ1x1MjZBMScgOiAnJ308L3NwYW4+XG4gICAgICAgICAgICA8c3BhbiBjbGFzcz1cImNhcmQtc3RhdC1ib3ggc3RhdC1ocFwiPkhQICR7di5ocH0ke3YuYXJtb3IgPyAnXHVEODNEXHVERUUxJyA6ICcnfTwvc3Bhbj5cbiAgICAgICAgICA8L2Rpdj5cbiAgICAgICAgICA8ZGl2IGNsYXNzPVwidmVoLXRyYWRlb2ZmLWJveFwiPlxuICAgICAgICAgICAgPGRpdiBjbGFzcz1cInZlaC1tZXJpdFwiPlx1MjVCMiAke3YubWVyaXR9PC9kaXY+XG4gICAgICAgICAgICA8ZGl2IGNsYXNzPVwidmVoLWRlbWVyaXRcIj5cdTI1QkMgJHt2LmRlbWVyaXR9PC9kaXY+XG4gICAgICAgICAgPC9kaXY+XG4gICAgICAgIGA7XG4gICAgICAgIGNhcmQuYWRkRXZlbnRMaXN0ZW5lcignY2xpY2snLCAoKSA9PiB7XG4gICAgICAgICAgc291bmQudW5sb2NrKCk7XG4gICAgICAgICAgc291bmQucGxheVNlbGVjdCgpO1xuICAgICAgICAgIHRoaXMuZW5naW5lLnBpY2tEcmFmdFZlaGljbGUodi5pZCk7XG4gICAgICAgICAgdGhpcy5yZW5kZXJBbGwoKTtcbiAgICAgICAgfSk7XG4gICAgICAgIHRoaXMuZWxEcmFmdENob2ljZXMuYXBwZW5kQ2hpbGQoY2FyZCk7XG4gICAgICB9KTtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICB0aGlzLmVsRHJhZnRUaXRsZVRleHQudGV4dENvbnRlbnQgPSAnXHU3OEJBXHU1QjlBXHU1MjFEXHU2NzFGXHU2MjRCXHU2NzJEXHUzMEM5XHUzMEU5XHUzMEQ1XHUzMEM4JztcbiAgICB0aGlzLmVsRHJhZnRTdGVwLnRleHRDb250ZW50ID0gYCR7dGhpcy5lbmdpbmUuZHJhZnRSb3VuZH0gLyAke3RoaXMuZW5naW5lLmRyYWZ0TWF4Um91bmRzfWA7XG4gICAgdGhpcy5lbERyYWZ0U3ViLnRleHRDb250ZW50ID1cbiAgICAgIGBcdTkwNzhcdTMwOTNcdTMwNjAzXHU2NzlBXHUzMDZGXHU1N0ZBXHU2NzJDJHtJTklUSUFMX0JBU0VfREVDS19TSVpFfVx1Njc5QVx1MzA2Qlx1NTJBMFx1MzA4Rlx1MzA4QVx1OEEwOCR7SU5JVElBTF9UT1RBTF9ERUNLX1NJWkV9XHU2NzlBXHUzMDZFXHUzMEM3XHUzMEMzXHUzMEFEXHUzMDZCXHUzMDZBXHUzMDhBXHUzMDdFXHUzMDU5XHVGRjA4XHU3QjJDMVx1MzBCRlx1MzBGQ1x1MzBGM1x1NTIxRFx1NjcxRlx1NjI0Qlx1NjcyRFx1MzA2Qlx1NzhCQVx1NUI5QVx1RkYwMVx1RkYwOWA7XG4gICAgY29uc3Qgc3YgPSB0aGlzLmVuZ2luZS5zZWxlY3RlZERyYWZ0VmVoaWNsZTtcbiAgICB0aGlzLmVsRHJhZnRTZWxlY3RlZFZlaGljbGUudGV4dENvbnRlbnQgPSBgXHU5MDc4XHU2MjlFXHUzMEQzXHUzMEZDXHUzMEFGXHUzMEVCXHVGRjFBJHtzdi5uYW1lfVx1RkYwOEhQICR7c3YuaHB9IC8gQVQgJHtzdi5hdH1cdUZGNUMke3N2LmJhZGdlfVx1RkYwOWA7XG4gICAgdGhpcy5lbERyYWZ0U2VsZWN0ZWRWZWhpY2xlLmNsYXNzTGlzdC5yZW1vdmUoJ2hpZGRlbicpO1xuXG4gICAgdGhpcy5lbmdpbmUuZHJhZnRDaG9pY2VzLmZvckVhY2goKGMsIGlkeCkgPT4ge1xuICAgICAgY29uc3QgaXNMZWdlbmQgPSBjLmNvc3QgPj0gNjtcbiAgICAgIGNvbnN0IGNhcmQgPSBkb2N1bWVudC5jcmVhdGVFbGVtZW50KCdidXR0b24nKTtcbiAgICAgIGNhcmQudHlwZSA9ICdidXR0b24nO1xuICAgICAgY2FyZC5jbGFzc05hbWUgPSBgZHJhZnQtY2FyZCB0eXBlLSR7Yy5hdHRhY2tUeXBlfSR7aXNMZWdlbmQgPyAnIGNvc3QtbGVnZW5kJyA6ICcnfWA7XG4gICAgICBjYXJkLmlubmVySFRNTCA9IHRoaXMucmVuZGVyQ2hvaWNlQ2FyZEh0bWwoYywgc3YsIGZhbHNlKTtcbiAgICAgIGNhcmQuYWRkRXZlbnRMaXN0ZW5lcignY2xpY2snLCAoKSA9PiB7XG4gICAgICAgIHNvdW5kLnVubG9jaygpO1xuICAgICAgICBzb3VuZC5wbGF5U2VsZWN0KCk7XG4gICAgICAgIGNvbnN0IGNvbXBsZXRlZCA9IHRoaXMuZW5naW5lLnBpY2tEcmFmdENhcmQoaWR4KTtcbiAgICAgICAgaWYgKGNvbXBsZXRlZCkge1xuICAgICAgICAgIHRoaXMucnVuU3RhcnRCZXN0U2NvcmUgPSB0aGlzLnN0YXRzLmJlc3RTY29yZTtcbiAgICAgICAgICB0aGlzLm9wZW5GbGF2b3JPdmVybGF5KCk7XG4gICAgICAgIH1cbiAgICAgICAgdGhpcy5yZW5kZXJBbGwoKTtcbiAgICAgICAgdGhpcy5zeW5jQm9hcmRDZW50ZXJzKCk7XG4gICAgICB9KTtcbiAgICAgIHRoaXMuZWxEcmFmdENob2ljZXMuYXBwZW5kQ2hpbGQoY2FyZCk7XG4gICAgfSk7XG4gIH1cblxuICBwcml2YXRlIHJlbmRlclJld2FyZE92ZXJsYXkoKTogdm9pZCB7XG4gICAgY29uc3Qgc3VtbWFyeSA9IHRoaXMuZW5naW5lLnN0YWdlQ2xlYXJTdW1tYXJ5O1xuICAgIGlmICghc3VtbWFyeSkgcmV0dXJuO1xuXG4gICAgdGhpcy5lbFJld2FyZEJhZGdlLnRleHRDb250ZW50ID0gYFx1MjcyNiBTVEFHRSAke3N1bW1hcnkuc3RhZ2V9IENMRUFSIFx1MjcyNmA7XG4gICAgdGhpcy5lbFJld2FyZFRpdGxlLnRleHRDb250ZW50ID0gYFNUQUdFICR7c3VtbWFyeS5zdGFnZX0gXHU1MjM2XHU4OTg3XHVGRjAxIFx1MjE5MiBcdTZCMjFcdTMwNkYgU1RBR0UgJHtzdW1tYXJ5LnN0YWdlICsgMX1gO1xuICAgIHRoaXMuZWxCdG5SZXdhcmREZWNrLnRleHRDb250ZW50ID0gYFx1RDgzRFx1RENEQSBcdTczRkVcdTU3MjhcdTMwNkVcdTMwQzdcdTMwQzNcdTMwQURcdTc4QkFcdThBOERcdUZGMDhcdTUxNjgke3RoaXMuZW5naW5lLmdldERlY2tUb3RhbENvdW50KCl9XHU2NzlBXHVGRjA5YDtcblxuICAgIGNvbnN0IGRpc3BsYXlIaWdoU2NvcmUgPSBNYXRoLm1heCh0aGlzLnN0YXRzLmJlc3RTY29yZSwgc3VtbWFyeS50b3RhbFNjb3JlKTtcbiAgICB0aGlzLmVsUmV3YXJkU3VtbWFyeVN0cmlwLmlubmVySFRNTCA9IGBcbiAgICAgIDxkaXYgY2xhc3M9XCJyZXdhcmQtc2NvcmUtY2hpcFwiPlxuICAgICAgICA8c3Bhbj5cdTMwQjlcdTMwQzZcdTMwRkNcdTMwQjhcdTUyRERcdTUyMjk8L3NwYW4+XG4gICAgICAgIDxzdHJvbmc+KyR7c3VtbWFyeS5jbGVhckJvbnVzLnRvTG9jYWxlU3RyaW5nKCl9PC9zdHJvbmc+XG4gICAgICA8L2Rpdj5cbiAgICAgIDxkaXYgY2xhc3M9XCJyZXdhcmQtc2NvcmUtY2hpcFwiPlxuICAgICAgICA8c3Bhbj5cdTkwMUZcdTY1M0JcdTMwRENcdTMwRkNcdTMwQ0FcdTMwQjkgKCR7c3VtbWFyeS50dXJuc1VzZWR9VCk8L3NwYW4+XG4gICAgICAgIDxzdHJvbmc+KyR7c3VtbWFyeS5zcGVlZEJvbnVzLnRvTG9jYWxlU3RyaW5nKCl9PC9zdHJvbmc+XG4gICAgICA8L2Rpdj5cbiAgICAgIDxkaXYgY2xhc3M9XCJyZXdhcmQtc2NvcmUtY2hpcFwiPlxuICAgICAgICA8c3Bhbj5cdTZCOEJIUFx1MzBEQ1x1MzBGQ1x1MzBDQVx1MzBCOTwvc3Bhbj5cbiAgICAgICAgPHN0cm9uZz4rJHtzdW1tYXJ5LmhwQm9udXMudG9Mb2NhbGVTdHJpbmcoKX08L3N0cm9uZz5cbiAgICAgIDwvZGl2PlxuICAgICAgPGRpdiBjbGFzcz1cInJld2FyZC1zY29yZS1jaGlwIHRvdGFsLWNoaXBcIj5cbiAgICAgICAgPHNwYW4+XHU3RDJGXHU3QTREXHUzMEI5XHUzMEIzXHUzMEEyIC8gXHU2NzAwXHU5QUQ4ICR7ZGlzcGxheUhpZ2hTY29yZS50b0xvY2FsZVN0cmluZygpfTwvc3Bhbj5cbiAgICAgICAgPHN0cm9uZz4ke3N1bW1hcnkudG90YWxTY29yZS50b0xvY2FsZVN0cmluZygpfSBwdDwvc3Ryb25nPlxuICAgICAgPC9kaXY+XG4gICAgYDtcblxuICAgIHRoaXMuZWxSZXdhcmRIZWFsQmFubmVyLmlubmVySFRNTCA9XG4gICAgICBzdW1tYXJ5LmhlYWxBbW91bnQgPiAwXG4gICAgICAgID8gYFx1RDgzRFx1REVFMSBcdTgxRUFcdThFQ0RcdTMwRDNcdTMwRkNcdTMwQUZcdTMwRUJcdTRGRUVcdTVGQTlcdUZGMUFIUCA8c3Ryb25nPiR7c3VtbWFyeS5ocEJlZm9yZUhlYWx9IFx1MjE5MiAke3N1bW1hcnkuaHBBZnRlckhlYWx9IC8gJHtzdW1tYXJ5LmhwTWF4fTwvc3Ryb25nPlx1RkYwOCske3N1bW1hcnkuaGVhbEFtb3VudH0gXHU1NkRFXHU1RkE5XHVGRjA5YFxuICAgICAgICA6IGBcdUQ4M0RcdURFRTEgXHU4MUVBXHU4RUNEXHUzMEQzXHUzMEZDXHUzMEFGXHUzMEVCXHU0RkVFXHU1RkE5XHVGRjFBSFAgPHN0cm9uZz4ke3N1bW1hcnkuaHBBZnRlckhlYWx9IC8gJHtzdW1tYXJ5LmhwTWF4fTwvc3Ryb25nPlx1RkYwOFx1NkU4MFx1MzBCRlx1MzBGM1x1N0RBRFx1NjMwMVx1RkYwMVx1RkYwOWA7XG5cbiAgICB0aGlzLmVsUmV3YXJkQ2hvaWNlcy5pbm5lckhUTUwgPSAnJztcbiAgICBjb25zdCB2ZWggPSB0aGlzLmVuZ2luZS5wbGF5ZXJWZWhpY2xlRGVmO1xuXG4gICAgc3VtbWFyeS5yZXdhcmRDaG9pY2VzLmZvckVhY2goKGMsIGlkeCkgPT4ge1xuICAgICAgY29uc3QgaXNMZWdlbmQgPSBjLmNvc3QgPj0gNjtcbiAgICAgIGNvbnN0IGNhcmQgPSBkb2N1bWVudC5jcmVhdGVFbGVtZW50KCdidXR0b24nKTtcbiAgICAgIGNhcmQudHlwZSA9ICdidXR0b24nO1xuICAgICAgY2FyZC5jbGFzc05hbWUgPSBgZHJhZnQtY2FyZCByZXdhcmQtY2FyZCB0eXBlLSR7Yy5hdHRhY2tUeXBlfSR7aXNMZWdlbmQgPyAnIGNvc3QtbGVnZW5kJyA6ICcnfWA7XG4gICAgICBjYXJkLmlubmVySFRNTCA9IHRoaXMucmVuZGVyQ2hvaWNlQ2FyZEh0bWwoYywgdmVoLCB0cnVlKTtcbiAgICAgIGNhcmQuYWRkRXZlbnRMaXN0ZW5lcignY2xpY2snLCAoKSA9PiB7XG4gICAgICAgIHNvdW5kLnVubG9jaygpO1xuICAgICAgICBzb3VuZC5wbGF5U2VsZWN0KCk7XG4gICAgICAgIHRoaXMucGlja1Jld2FyZENhcmQoaWR4KTtcbiAgICAgIH0pO1xuICAgICAgdGhpcy5lbFJld2FyZENob2ljZXMuYXBwZW5kQ2hpbGQoY2FyZCk7XG4gICAgfSk7XG4gIH1cblxuICBwcml2YXRlIHJlbmRlclJlc3VsdE92ZXJsYXkoKTogdm9pZCB7XG4gICAgY29uc3QgcEhwID0gdGhpcy5lbmdpbmUuZ2V0UGxheWVyVmVoaWNsZUhwKCk7XG4gICAgY29uc3QgcE1heCA9IHRoaXMuZW5naW5lLmdldFBsYXllclZlaGljbGVNYXhIcCgpO1xuICAgIGNvbnN0IGVIcCA9IHRoaXMuZW5naW5lLmdldEVuZW15VmVoaWNsZUhwKCk7XG4gICAgY29uc3QgZU1heCA9IHRoaXMuZW5naW5lLmdldEVuZW15VmVoaWNsZU1heEhwKCk7XG4gICAgY29uc3QgcmVwb3J0ID0gdGhpcy5lbmdpbmUubWF0Y2hSZXBvcnQ7XG4gICAgY29uc3Qgc3RhZ2VSZWFjaGVkID0gcmVwb3J0Py5zdGFnZVJlYWNoZWQgPz8gdGhpcy5lbmdpbmUuc3RhZ2U7XG4gICAgY29uc3Qgc3RhZ2VzQ2xlYXJlZCA9IHJlcG9ydD8uc3RhZ2VzQ2xlYXJlZCA/PyB0aGlzLmVuZ2luZS5zdGFnZXNDbGVhcmVkO1xuICAgIGNvbnN0IGlzTmV3UmVjb3JkID0gQm9vbGVhbihyZXBvcnQ/LmlzTmV3QmVzdFNjb3JlKTtcblxuICAgIHRoaXMuZWxSZXN1bHRCYWRnZS50ZXh0Q29udGVudCA9ICdHQU1FIE9WRVInO1xuICAgIHRoaXMuZWxSZXN1bHRUaXRsZS50ZXh0Q29udGVudCA9IGBcdTkwNjBcdTVGODFcdTdENDJcdTRFODYgXHUyMDE0IFNUQUdFICR7c3RhZ2VSZWFjaGVkfSBcdTUyMzBcdTkwNTRgO1xuICAgIHRoaXMuZWxSZXN1bHRUaXRsZS5jbGFzc0xpc3QuYWRkKCdkZWZlYXQnKTtcbiAgICB0aGlzLmVsUmVzdWx0TWluaUxhYmVsLnRleHRDb250ZW50ID0gYFNUQUdFICR7c3RhZ2VSZWFjaGVkfSAvICR7dGhpcy5lbmdpbmUuc2NvcmUudG9Mb2NhbGVTdHJpbmcoKX0gcHRgO1xuICAgIHRoaXMuZWxSZXN1bHRNaW5pTGFiZWwuY2xhc3NMaXN0LmFkZCgnZGVmZWF0Jyk7XG5cbiAgICB0aGlzLmVsUmVzdWx0RGVzYy50ZXh0Q29udGVudCA9XG4gICAgICBwSHAgPD0gMFxuICAgICAgICA/IGBTVEFHRSAke3N0YWdlUmVhY2hlZH0gXHUzMDZCXHUzMDY2XHU4MUVBXHU4RUNEXHUzMEQzXHUzMEZDXHUzMEFGXHUzMEVCXHUzMDRDXHU2NDgzXHU3ODM0XHUzMDU1XHUzMDhDXHUzMDdFXHUzMDU3XHUzMDVGXHVGRjA4XHUzMEFGXHUzMEVBXHUzMEEyXHU2NTcwXHVGRjFBJHtzdGFnZXNDbGVhcmVkfSBcdTMwQjlcdTMwQzZcdTMwRkNcdTMwQjhcdUZGMDlcdTMwMDJgXG4gICAgICAgIDogYFNUQUdFICR7c3RhZ2VSZWFjaGVkfSBcdTMwNkVcdTg5OEZcdTVCOUEke01BWF9UVVJOU31cdTMwQkZcdTMwRkNcdTMwRjNcdTMwNENcdTdENDJcdTRFODZcdTMwNTdcdTMwN0VcdTMwNTdcdTMwNUZcdUZGMDhcdTgxRUFcdThFQ0QgJHtwSHB9IHZzIFx1NjU3NVx1OEVDRCAke2VIcH1cdUZGMDlcdTMwMDJgO1xuXG4gICAgY29uc3Qgc2NvcmVUZXh0ID0gYCR7dGhpcy5lbmdpbmUuc2NvcmUudG9Mb2NhbGVTdHJpbmcoKX0gcHQke2lzTmV3UmVjb3JkID8gJyBcdTI2MDVORVcgUkVDT1JEIScgOiAnJ31gO1xuICAgIGNvbnN0IGhpZ2hTY29yZVZhbCA9IE1hdGgubWF4KHRoaXMuc3RhdHMuYmVzdFNjb3JlLCB0aGlzLmVuZ2luZS5zY29yZSk7XG4gICAgY29uc3QgYmVzdFN0YWdlVmFsID0gTWF0aC5tYXgodGhpcy5zdGF0cy5iZXN0U3RhZ2UsIHN0YWdlUmVhY2hlZCk7XG4gICAgY29uc3QgZGVjaXNpdmVUZXh0ID0gcmVwb3J0Py5kZWNpc2l2ZUF0dGFjayA/PyAnXHU0RUE0XHU2MjI2XHUzMDZCXHUzMDg4XHUzMDhCXHU2QzdBXHU3NzQwJztcbiAgICBjb25zdCBhY3F1aXJlZFN0ciA9XG4gICAgICByZXBvcnQgJiYgcmVwb3J0LmFjcXVpcmVkQ2FyZHMubGVuZ3RoID4gMFxuICAgICAgICA/IHJlcG9ydC5hY3F1aXJlZENhcmRzLmpvaW4oJ1x1MzBGQicpXG4gICAgICAgIDogJ1x1MzA2QVx1MzA1Nyc7XG5cbiAgICB0aGlzLmVsUmVzdWx0UmVwb3J0Qm94LmlubmVySFRNTCA9IGBcbiAgICAgIDxkaXYgY2xhc3M9XCJyZXN1bHQtc2NvcmUtc3RyaXBcIiBhcmlhLWxhYmVsPVwiXHUzMEI5XHUzMEIzXHUzMEEyXHUzMEEyXHUzMEJGXHUzMEMzXHUzMEFGXHU4QTE4XHU5MzMyXCI+XG4gICAgICAgIDxkaXYgY2xhc3M9XCJyZXN1bHQtc2NvcmUtY2FyZFwiPlxuICAgICAgICAgIDxzcGFuIGNsYXNzPVwicmVzdWx0LXNjb3JlLWtpY2tlclwiPlx1NTIzMFx1OTA1NCBTVEFHRTwvc3Bhbj5cbiAgICAgICAgICA8c3Ryb25nIGNsYXNzPVwicmVzdWx0LXNjb3JlLW1haW5cIj5TVEFHRSAke3N0YWdlUmVhY2hlZH08L3N0cm9uZz5cbiAgICAgICAgICA8c3BhbiBjbGFzcz1cInJlc3VsdC1zY29yZS1zdWJcIj5cdTMwQUZcdTMwRUFcdTMwQTIgJHtzdGFnZXNDbGVhcmVkfSBcdUZGNUMgXHU2NzAwXHU5QUQ4IFMke2Jlc3RTdGFnZVZhbH08L3NwYW4+XG4gICAgICAgIDwvZGl2PlxuICAgICAgICA8ZGl2IGNsYXNzPVwicmVzdWx0LXNjb3JlLWNhcmQgc2NvcmUtcHJpbWFyeVwiPlxuICAgICAgICAgIDxzcGFuIGNsYXNzPVwicmVzdWx0LXNjb3JlLWtpY2tlclwiPlx1N0QyRlx1N0E0RFx1MzBCOVx1MzBCM1x1MzBBMjwvc3Bhbj5cbiAgICAgICAgICA8c3Ryb25nIGNsYXNzPVwicmVzdWx0LXNjb3JlLW1haW5cIj4ke3RoaXMuZW5naW5lLnNjb3JlLnRvTG9jYWxlU3RyaW5nKCl9IHB0PC9zdHJvbmc+XG4gICAgICAgICAgJHtcbiAgICAgICAgICAgIGlzTmV3UmVjb3JkXG4gICAgICAgICAgICAgID8gJzxzcGFuIGNsYXNzPVwicmVzdWx0LW5ldy1yZWNvcmQtcGlsbFwiPlx1MjYwNSBORVcgUkVDT1JEITwvc3Bhbj4nXG4gICAgICAgICAgICAgIDogYDxzcGFuIGNsYXNzPVwicmVzdWx0LXNjb3JlLXN1YlwiPlx1NjQ4M1x1NzgzNCAke3JlcG9ydD8uZW5lbWllc0RlZmVhdGVkID8/IHRoaXMuZW5naW5lLmVuZW1pZXNEZWZlYXRlZH0gXHU0RjUzPC9zcGFuPmBcbiAgICAgICAgICB9XG4gICAgICAgIDwvZGl2PlxuICAgICAgICA8ZGl2IGNsYXNzPVwicmVzdWx0LXNjb3JlLWNhcmQgc2NvcmUtaGlnaFwiPlxuICAgICAgICAgIDxzcGFuIGNsYXNzPVwicmVzdWx0LXNjb3JlLWtpY2tlclwiPlx1MzBDRlx1MzBBNFx1MzBCOVx1MzBCM1x1MzBBMjwvc3Bhbj5cbiAgICAgICAgICA8c3Ryb25nIGNsYXNzPVwicmVzdWx0LXNjb3JlLW1haW5cIj4ke2hpZ2hTY29yZVZhbC50b0xvY2FsZVN0cmluZygpfSBwdDwvc3Ryb25nPlxuICAgICAgICAgIDxzcGFuIGNsYXNzPVwicmVzdWx0LXNjb3JlLXN1YlwiPlx1ODFFQVx1NURGMVx1MzBEOVx1MzBCOVx1MzBDOFx1OEExOFx1OTMzMjwvc3Bhbj5cbiAgICAgICAgPC9kaXY+XG4gICAgICA8L2Rpdj5cbiAgICAgIDxkaXYgY2xhc3M9XCJyZXBvcnQtZGVjaXNpdmUtcm93XCI+XG4gICAgICAgIDxkaXYgY2xhc3M9XCJyZXBvcnQtZGVjaXNpdmUtbGFiZWxcIj5cdTY1NTdcdTU2RTBcdTMwRUNcdTMwRERcdTMwRkNcdTMwQzggXHUyMDE0IFx1NkM3QVx1MzA4MVx1NjI0Qlx1MzA2OFx1MzA2QVx1MzA2M1x1MzA1Rlx1NjUzQlx1NjQ4MzwvZGl2PlxuICAgICAgICA8ZGl2IGNsYXNzPVwicmVwb3J0LWRlY2lzaXZlLXRleHRcIj4ke2RlY2lzaXZlVGV4dH08L2Rpdj5cbiAgICAgIDwvZGl2PlxuICAgICAgPGRpdiBjbGFzcz1cInJlcG9ydC1ncmlkXCI+XG4gICAgICAgIDxkaXYgY2xhc3M9XCJyZXBvcnQtY2VsbFwiPlxuICAgICAgICAgIDxzcGFuIGNsYXNzPVwicmVwb3J0LWNlbGwtbGFiZWxcIj5cdTUyMzBcdTkwNTRcdTMwQjlcdTMwQzZcdTMwRkNcdTMwQjggLyBcdTdEMkZcdTdBNERcdTMwQjlcdTMwQjNcdTMwQTI8L3NwYW4+XG4gICAgICAgICAgPHNwYW4gY2xhc3M9XCJyZXBvcnQtY2VsbC12YWx1ZVwiPlNUQUdFICR7c3RhZ2VSZWFjaGVkfVx1RkYwOFx1MzBBRlx1MzBFQVx1MzBBMiAke3N0YWdlc0NsZWFyZWR9XHVGRjA5XHVGRjVDICR7c2NvcmVUZXh0fTwvc3Bhbj5cbiAgICAgICAgPC9kaXY+XG4gICAgICAgIDxkaXYgY2xhc3M9XCJyZXBvcnQtY2VsbFwiPlxuICAgICAgICAgIDxzcGFuIGNsYXNzPVwicmVwb3J0LWNlbGwtbGFiZWxcIj5cdTdEMkZcdThBMDhcdTMwQkZcdTMwRkNcdTMwRjNcdTY1NzAgLyBcdTY0ODNcdTc4MzRcdTY1NzA8L3NwYW4+XG4gICAgICAgICAgPHNwYW4gY2xhc3M9XCJyZXBvcnQtY2VsbC12YWx1ZVwiPlx1OEEwOCAke3JlcG9ydD8udG90YWxSdW5UdXJucyA/PyB0aGlzLmVuZ2luZS50dXJufSBcdTMwQkZcdTMwRkNcdTMwRjMgXHVGRjVDIFx1NjQ4M1x1NzgzNCAke3JlcG9ydD8uZW5lbWllc0RlZmVhdGVkID8/IHRoaXMuZW5naW5lLmVuZW1pZXNEZWZlYXRlZH0gXHU0RjUzPC9zcGFuPlxuICAgICAgICA8L2Rpdj5cbiAgICAgICAgPGRpdiBjbGFzcz1cInJlcG9ydC1jZWxsXCI+XG4gICAgICAgICAgPHNwYW4gY2xhc3M9XCJyZXBvcnQtY2VsbC1sYWJlbFwiPlx1ODFFQVx1OEVDRFx1RkYxQSR7dGhpcy5lbmdpbmUucGxheWVyVmVoaWNsZURlZi5uYW1lfTwvc3Bhbj5cbiAgICAgICAgICA8c3BhbiBjbGFzcz1cInJlcG9ydC1jZWxsLXZhbHVlIHBsYXllci12YWxcIj5cdTZCOEJIUCAke3BIcH0gLyAke3BNYXh9XHVGRjA4JHt0aGlzLmVuZ2luZS5wbGF5ZXJWZWhpY2xlRGVmLmJhZGdlfVx1RkYwOTwvc3Bhbj5cbiAgICAgICAgPC9kaXY+XG4gICAgICAgIDxkaXYgY2xhc3M9XCJyZXBvcnQtY2VsbFwiPlxuICAgICAgICAgIDxzcGFuIGNsYXNzPVwicmVwb3J0LWNlbGwtbGFiZWxcIj5cdTY3MDBcdTdENDJcdTY1NzVcdThFQ0RcdUZGMUEke3RoaXMuZW5naW5lLmVuZW15VmVoaWNsZURlZi5uYW1lfTwvc3Bhbj5cbiAgICAgICAgICA8c3BhbiBjbGFzcz1cInJlcG9ydC1jZWxsLXZhbHVlIGVuZW15LXZhbFwiPlx1NkI4QkhQICR7ZUhwfSAvICR7ZU1heH1cdUZGMDhTVEFHRSAke3N0YWdlUmVhY2hlZH1cdUZGMDk8L3NwYW4+XG4gICAgICAgIDwvZGl2PlxuICAgICAgICA8ZGl2IGNsYXNzPVwicmVwb3J0LWNlbGxcIj5cbiAgICAgICAgICA8c3BhbiBjbGFzcz1cInJlcG9ydC1jZWxsLWxhYmVsXCI+XHU3MzcyXHU1Rjk3XHUzMDU3XHUzMDVGXHU1ODMxXHU5MTZDXHUzMEFCXHUzMEZDXHUzMEM5PC9zcGFuPlxuICAgICAgICAgIDxzcGFuIGNsYXNzPVwicmVwb3J0LWNlbGwtdmFsdWVcIj4ke2FjcXVpcmVkU3RyfTwvc3Bhbj5cbiAgICAgICAgPC9kaXY+XG4gICAgICA8L2Rpdj5cbiAgICBgO1xuXG4gICAgY29uc3QgY2hyb25vbG9naWNhbCA9IFsuLi50aGlzLmVuZ2luZS5sb2dzXS5yZXZlcnNlKCk7XG4gICAgdGhpcy5lbFJlc3VsdExvZ01ldGEudGV4dENvbnRlbnQgPSBgU1RBR0UgMVx1MzAxQ1NUQUdFICR7c3RhZ2VSZWFjaGVkfSBcdTMwNkVcdTUxNjhcdTYyMjZcdTk1RDhcdTMwRURcdTMwQjBcdUZGMDhcdTUxNjgke2Nocm9ub2xvZ2ljYWwubGVuZ3RofVx1NEVGNlx1RkYwOVx1MjAxNCBcdTRFMEFcdTRFMEJcdTMwNkJcdTMwQjlcdTMwQUZcdTMwRURcdTMwRkNcdTMwRUJcdTMwNTdcdTMwNjZcdTc4QkFcdThBOERcdTMwNjdcdTMwNERcdTMwN0VcdTMwNTlgO1xuICAgIHRoaXMuZWxSZXN1bHRMb2dMaXN0LmlubmVySFRNTCA9ICcnO1xuICAgIGZvciAoY29uc3QgZW50cnkgb2YgY2hyb25vbG9naWNhbCkge1xuICAgICAgY29uc3QgbGkgPSBkb2N1bWVudC5jcmVhdGVFbGVtZW50KCdsaScpO1xuICAgICAgbGkuY2xhc3NOYW1lID0gYGxvZy1pdGVtIGtpbmQtJHtlbnRyeS5raW5kfWA7XG4gICAgICBsaS50ZXh0Q29udGVudCA9IGBbUyR7ZW50cnkuc3RhZ2V9LVQke2VudHJ5LnR1cm59XSAke2VudHJ5LnRleHR9YDtcbiAgICAgIHRoaXMuZWxSZXN1bHRMb2dMaXN0LmFwcGVuZENoaWxkKGxpKTtcbiAgICB9XG5cbiAgICB0aGlzLnJlbmRlclJlc3VsdFJhbmtpbmdCb3goKTtcbiAgICB0aGlzLmFwcGx5UmVzdWx0Vmlld1N0YXRlKCk7XG4gIH1cblxuICBwcml2YXRlIHN5bmNXaW5kb3dTdGF0ZSgpOiB2b2lkIHtcbiAgICBpZiAoIXdpbmRvdy5nYW1lKSByZXR1cm47XG4gICAgY29uc3QgcGxheWVyVW5pdHMgPSB0aGlzLmVuZ2luZS5wbGF5ZXJCb2FyZC5maWx0ZXIoKHUpID0+IHUgJiYgIXUuaXNWZWhpY2xlKS5sZW5ndGg7XG4gICAgY29uc3QgZW5lbXlVbml0cyA9IHRoaXMuZW5naW5lLmVuZW15Qm9hcmQuZmlsdGVyKCh1KSA9PiB1ICYmICF1LmlzVmVoaWNsZSkubGVuZ3RoO1xuICAgIGNvbnN0IHBIcCA9IHRoaXMuZW5naW5lLmdldFBsYXllclZlaGljbGVIcCgpO1xuICAgIGNvbnN0IHBNYXggPSB0aGlzLmVuZ2luZS5nZXRQbGF5ZXJWZWhpY2xlTWF4SHAoKTtcbiAgICBjb25zdCBlSHAgPSB0aGlzLmVuZ2luZS5nZXRFbmVteVZlaGljbGVIcCgpO1xuICAgIGNvbnN0IGVNYXggPSB0aGlzLmVuZ2luZS5nZXRFbmVteVZlaGljbGVNYXhIcCgpO1xuICAgIGNvbnN0IHBlbmRpbmdTdGFnZUVuZDogJ3ZpY3RvcnknIHwgJ2RlZmVhdCcgfCBudWxsID0gdGhpcy5lbmdpbmUuaXNXYWl0aW5nRm9yUmVzdWx0KClcbiAgICAgID8gdGhpcy5lbmdpbmUucGhhc2UgPT09ICd2aWN0b3J5J1xuICAgICAgICA/ICd2aWN0b3J5J1xuICAgICAgICA6ICdkZWZlYXQnXG4gICAgICA6IG51bGw7XG5cbiAgICB3aW5kb3cuZ2FtZS5zdGF0ZS5zY3JlZW4gPSB0aGlzLmVuZ2luZS5zY3JlZW47XG4gICAgd2luZG93LmdhbWUuc3RhdGUucGhhc2UgPSB0aGlzLmVuZ2luZS5waGFzZTtcbiAgICB3aW5kb3cuZ2FtZS5zdGF0ZS5kcmFmdFN0YWdlID0gdGhpcy5lbmdpbmUuZHJhZnRTdGFnZTtcbiAgICB3aW5kb3cuZ2FtZS5zdGF0ZS5zdGFnZSA9IHRoaXMuZW5naW5lLnN0YWdlO1xuICAgIHdpbmRvdy5nYW1lLnN0YXRlLnN0YWdlc0NsZWFyZWQgPSB0aGlzLmVuZ2luZS5zdGFnZXNDbGVhcmVkO1xuICAgIHdpbmRvdy5nYW1lLnN0YXRlLnR1cm4gPSB0aGlzLmVuZ2luZS50dXJuO1xuICAgIHdpbmRvdy5nYW1lLnN0YXRlLm1heFR1cm5zID0gTUFYX1RVUk5TO1xuICAgIHdpbmRvdy5nYW1lLnN0YXRlLnNjb3JlID0gdGhpcy5lbmdpbmUuc2NvcmU7XG4gICAgd2luZG93LmdhbWUuc3RhdGUuYmVzdFNjb3JlID0gdGhpcy5zdGF0cy5iZXN0U2NvcmU7XG4gICAgd2luZG93LmdhbWUuc3RhdGUuYmVzdFN0YWdlID0gdGhpcy5zdGF0cy5iZXN0U3RhZ2U7XG4gICAgd2luZG93LmdhbWUuc3RhdGUuZW5lbWllc0RlZmVhdGVkID0gdGhpcy5lbmdpbmUuZW5lbWllc0RlZmVhdGVkO1xuICAgIHdpbmRvdy5nYW1lLnN0YXRlLnJld2FyZENob2ljZXNDb3VudCA9IHRoaXMuZW5naW5lLnN0YWdlQ2xlYXJTdW1tYXJ5Py5yZXdhcmRDaG9pY2VzLmxlbmd0aCA/PyAwO1xuICAgIHdpbmRvdy5nYW1lLnN0YXRlLmxpdmVzID0gcEhwO1xuICAgIHdpbmRvdy5nYW1lLnN0YXRlLnBsYXllckhwID0gcEhwO1xuICAgIHdpbmRvdy5nYW1lLnN0YXRlLnBsYXllclZlaGljbGVIcCA9IHBIcDtcbiAgICB3aW5kb3cuZ2FtZS5zdGF0ZS5wbGF5ZXJWZWhpY2xlTWF4SHAgPSBwTWF4O1xuICAgIHdpbmRvdy5nYW1lLnN0YXRlLnBsYXllclZlaGljbGVJZCA9IHRoaXMuZW5naW5lLnBsYXllclZlaGljbGVEZWYuaWQ7XG4gICAgd2luZG93LmdhbWUuc3RhdGUuZW5lbXlWZWhpY2xlSHAgPSBlSHA7XG4gICAgd2luZG93LmdhbWUuc3RhdGUuZW5lbXlWZWhpY2xlTWF4SHAgPSBlTWF4O1xuICAgIHdpbmRvdy5nYW1lLnN0YXRlLmVuZW15VmVoaWNsZUlkID0gdGhpcy5lbmdpbmUuZW5lbXlWZWhpY2xlRGVmLmlkO1xuICAgIHdpbmRvdy5nYW1lLnN0YXRlLmNvcmVIcCA9IGVIcDtcbiAgICB3aW5kb3cuZ2FtZS5zdGF0ZS5jb3JlTWF4SHAgPSBlTWF4O1xuICAgIHdpbmRvdy5nYW1lLnN0YXRlLmN1cnJlbnRGYWNpbmcgPSB0aGlzLmVuZ2luZS5jdXJyZW50RmFjaW5nO1xuICAgIHdpbmRvdy5nYW1lLnN0YXRlLnBsYXllckZhY2luZyA9IHRoaXMuZW5naW5lLnBsYXllckZhY2luZztcbiAgICB3aW5kb3cuZ2FtZS5zdGF0ZS5lbmVteUZhY2luZyA9IHRoaXMuZW5naW5lLmVuZW15RmFjaW5nO1xuICAgIHdpbmRvdy5nYW1lLnN0YXRlLnBsYXllckJvYXJkUm90ID0gdGhpcy5wbGF5ZXJCb2FyZFJvdDtcbiAgICB3aW5kb3cuZ2FtZS5zdGF0ZS5lbmVteUJvYXJkUm90ID0gdGhpcy5lbmVteUJvYXJkUm90O1xuICAgIHdpbmRvdy5nYW1lLnN0YXRlLmlzVmVydGljYWxDbGFzaCA9IHRoaXMuaXNWZXJ0aWNhbENsYXNoTGF5b3V0KCk7XG4gICAgd2luZG93LmdhbWUuc3RhdGUuaXNRdWlja1N0YXJ0ID0gdGhpcy5lbmdpbmUuaXNRdWlja1N0YXJ0UnVuO1xuICAgIHdpbmRvdy5nYW1lLnN0YXRlLnR1dG9yaWFsU3RlcCA9IHRoaXMudHV0b3JpYWxTdGVwO1xuICAgIHdpbmRvdy5nYW1lLnN0YXRlLnR1dG9yaWFsQ29tcGxldGVkID0gdGhpcy5zdGF0cy50dXRvcmlhbENvbXBsZXRlZDtcbiAgICB3aW5kb3cuZ2FtZS5zdGF0ZS5mbGF2b3JPdmVybGF5T3BlbiA9IHRoaXMuZmxhdm9yT3ZlcmxheU9wZW47XG4gICAgd2luZG93LmdhbWUuc3RhdGUuY3VycmVudEZsYXZvclRleHQgPSB0aGlzLmN1cnJlbnRGbGF2b3JUZXh0O1xuICAgIHdpbmRvdy5nYW1lLnN0YXRlLnBlbmRpbmdTdGFnZUVuZCA9IHBlbmRpbmdTdGFnZUVuZDtcbiAgICB3aW5kb3cuZ2FtZS5zdGF0ZS51bml0RGV0YWlsTW9kYWxPcGVuID0gdGhpcy51bml0RGV0YWlsVGFyZ2V0ICE9PSBudWxsO1xuICAgIHdpbmRvdy5nYW1lLnN0YXRlLmxvZ0VuYWJsZWQgPSB0aGlzLmxvZ0VuYWJsZWQ7XG4gICAgd2luZG93LmdhbWUuc3RhdGUuYmdtRW5hYmxlZCA9IHNvdW5kLmlzQmdtRW5hYmxlZCgpO1xuICAgIHdpbmRvdy5nYW1lLnN0YXRlLnNlRW5hYmxlZCA9IHNvdW5kLmlzU2VFbmFibGVkKCk7XG4gICAgd2luZG93LmdhbWUuc3RhdGUuY2FyZFBvb2xTaXplID0gQ0FSRF9QT09MLmxlbmd0aDtcbiAgICB3aW5kb3cuZ2FtZS5zdGF0ZS5kZWNrUmVtYWluaW5nID0gdGhpcy5lbmdpbmUuZ2V0RGVja1JlbWFpbmluZ0NvdW50KCk7XG4gICAgd2luZG93LmdhbWUuc3RhdGUuZGVja1RvdGFsID0gdGhpcy5lbmdpbmUuZ2V0RGVja1RvdGFsQ291bnQoKTtcbiAgICB3aW5kb3cuZ2FtZS5zdGF0ZS5tYW5hID0gdGhpcy5lbmdpbmUubWFuYTtcbiAgICB3aW5kb3cuZ2FtZS5zdGF0ZS5tYXhNYW5hID0gdGhpcy5lbmdpbmUubWF4TWFuYTtcbiAgICB3aW5kb3cuZ2FtZS5zdGF0ZS5oYW5kQ291bnQgPSB0aGlzLmVuZ2luZS5oYW5kLmxlbmd0aDtcbiAgICB3aW5kb3cuZ2FtZS5zdGF0ZS5wbGF5ZXJVbml0cyA9IHBsYXllclVuaXRzO1xuICAgIHdpbmRvdy5nYW1lLnN0YXRlLmVuZW15VW5pdHMgPSBlbmVteVVuaXRzO1xuICAgIHdpbmRvdy5nYW1lLnN0YXRlLnBsYXllciA9IHsgeDogMCwgeTogMCwgaHA6IHBIcCB9O1xuICB9XG5cbiAgcHJpdmF0ZSByZWdpc3RlcldpbmRvd0hhbmRsZSgpOiB2b2lkIHtcbiAgICB3aW5kb3cuZ2FtZSA9IHtcbiAgICAgIHN0YXRlOiB7XG4gICAgICAgIHNjcmVlbjogdGhpcy5lbmdpbmUuc2NyZWVuLFxuICAgICAgICBwaGFzZTogdGhpcy5lbmdpbmUucGhhc2UsXG4gICAgICAgIGRyYWZ0U3RhZ2U6IHRoaXMuZW5naW5lLmRyYWZ0U3RhZ2UsXG4gICAgICAgIHN0YWdlOiB0aGlzLmVuZ2luZS5zdGFnZSxcbiAgICAgICAgc3RhZ2VzQ2xlYXJlZDogdGhpcy5lbmdpbmUuc3RhZ2VzQ2xlYXJlZCxcbiAgICAgICAgdHVybjogdGhpcy5lbmdpbmUudHVybixcbiAgICAgICAgbWF4VHVybnM6IE1BWF9UVVJOUyxcbiAgICAgICAgc2NvcmU6IHRoaXMuZW5naW5lLnNjb3JlLFxuICAgICAgICBiZXN0U2NvcmU6IHRoaXMuc3RhdHMuYmVzdFNjb3JlLFxuICAgICAgICBiZXN0U3RhZ2U6IHRoaXMuc3RhdHMuYmVzdFN0YWdlLFxuICAgICAgICBlbmVtaWVzRGVmZWF0ZWQ6IHRoaXMuZW5naW5lLmVuZW1pZXNEZWZlYXRlZCxcbiAgICAgICAgcmV3YXJkQ2hvaWNlc0NvdW50OiAwLFxuICAgICAgICBsaXZlczogVkVISUNMRV9NQVhfSFAsXG4gICAgICAgIHBsYXllckhwOiBWRUhJQ0xFX01BWF9IUCxcbiAgICAgICAgcGxheWVyVmVoaWNsZUhwOiBWRUhJQ0xFX01BWF9IUCxcbiAgICAgICAgcGxheWVyVmVoaWNsZU1heEhwOiBWRUhJQ0xFX01BWF9IUCxcbiAgICAgICAgcGxheWVyVmVoaWNsZUlkOiB0aGlzLmVuZ2luZS5wbGF5ZXJWZWhpY2xlRGVmLmlkLFxuICAgICAgICBlbmVteVZlaGljbGVIcDogVkVISUNMRV9NQVhfSFAsXG4gICAgICAgIGVuZW15VmVoaWNsZU1heEhwOiBWRUhJQ0xFX01BWF9IUCxcbiAgICAgICAgZW5lbXlWZWhpY2xlSWQ6IHRoaXMuZW5naW5lLmVuZW15VmVoaWNsZURlZi5pZCxcbiAgICAgICAgY29yZUhwOiBWRUhJQ0xFX01BWF9IUCxcbiAgICAgICAgY29yZU1heEhwOiBWRUhJQ0xFX01BWF9IUCxcbiAgICAgICAgY3VycmVudEZhY2luZzogbnVsbCxcbiAgICAgICAgcGxheWVyRmFjaW5nOiBudWxsLFxuICAgICAgICBlbmVteUZhY2luZzogbnVsbCxcbiAgICAgICAgcGxheWVyQm9hcmRSb3Q6IDAsXG4gICAgICAgIGVuZW15Qm9hcmRSb3Q6IDAsXG4gICAgICAgIGlzVmVydGljYWxDbGFzaDogdGhpcy5pc1ZlcnRpY2FsQ2xhc2hMYXlvdXQoKSxcbiAgICAgICAgaXNRdWlja1N0YXJ0OiB0aGlzLmVuZ2luZS5pc1F1aWNrU3RhcnRSdW4sXG4gICAgICAgIHR1dG9yaWFsU3RlcDogdGhpcy50dXRvcmlhbFN0ZXAsXG4gICAgICAgIHR1dG9yaWFsQ29tcGxldGVkOiB0aGlzLnN0YXRzLnR1dG9yaWFsQ29tcGxldGVkLFxuICAgICAgICBmbGF2b3JPdmVybGF5T3BlbjogdGhpcy5mbGF2b3JPdmVybGF5T3BlbixcbiAgICAgICAgY3VycmVudEZsYXZvclRleHQ6IHRoaXMuY3VycmVudEZsYXZvclRleHQsXG4gICAgICAgIHBlbmRpbmdTdGFnZUVuZDogbnVsbCxcbiAgICAgICAgbG9nRW5hYmxlZDogdGhpcy5sb2dFbmFibGVkLFxuICAgICAgICBiZ21FbmFibGVkOiBzb3VuZC5pc0JnbUVuYWJsZWQoKSxcbiAgICAgICAgc2VFbmFibGVkOiBzb3VuZC5pc1NlRW5hYmxlZCgpLFxuICAgICAgICBjYXJkUG9vbFNpemU6IENBUkRfUE9PTC5sZW5ndGgsXG4gICAgICAgIGRlY2tSZW1haW5pbmc6IHRoaXMuZW5naW5lLmdldERlY2tSZW1haW5pbmdDb3VudCgpLFxuICAgICAgICBkZWNrVG90YWw6IHRoaXMuZW5naW5lLmdldERlY2tUb3RhbENvdW50KCksXG4gICAgICAgIG1hbmE6IHRoaXMuZW5naW5lLm1hbmEsXG4gICAgICAgIG1heE1hbmE6IHRoaXMuZW5naW5lLm1heE1hbmEsXG4gICAgICAgIGhhbmRDb3VudDogdGhpcy5lbmdpbmUuaGFuZC5sZW5ndGgsXG4gICAgICAgIHBsYXllclVuaXRzOiAwLFxuICAgICAgICBlbmVteVVuaXRzOiAwLFxuICAgICAgICBwbGF5ZXI6IHsgeDogMCwgeTogMCwgaHA6IFZFSElDTEVfTUFYX0hQIH0sXG4gICAgICB9LFxuICAgICAgc2ltOiAoc2Vjb25kczogbnVtYmVyKSA9PiB7XG4gICAgICAgIGNvbnN0IHN0ZXBzID0gTWF0aC5tYXgoMSwgTWF0aC5jZWlsKHNlY29uZHMgLyAwLjA1KSk7XG4gICAgICAgIGNvbnN0IGR0ID0gc2Vjb25kcyAvIHN0ZXBzO1xuICAgICAgICBmb3IgKGxldCBpID0gMDsgaSA8IHN0ZXBzOyBpKyspIHtcbiAgICAgICAgICB0aGlzLnVwZGF0ZShkdCk7XG4gICAgICAgIH1cbiAgICAgICAgdGhpcy52ZngucmVuZGVyKCk7XG4gICAgICB9LFxuICAgICAgcGF1c2U6ICgpID0+IHtcbiAgICAgICAgdGhpcy5wYXVzZWQgPSB0cnVlO1xuICAgICAgfSxcbiAgICAgIHJlc3VtZTogKCkgPT4ge1xuICAgICAgICB0aGlzLnBhdXNlZCA9IGZhbHNlO1xuICAgICAgfSxcbiAgICAgIHN0YXJ0UXVpY2tCYXR0bGU6ICgpID0+IHRoaXMuc3RhcnRRdWlja0JhdHRsZSgpLFxuICAgICAgc3RhcnREcmFmdE1vZGU6ICgpID0+IHRoaXMuc3RhcnREcmFmdE1vZGUoKSxcbiAgICAgIGRlcGxveUNhcmQ6IChoYW5kSW5kZXg6IG51bWJlciwgY2VsbEluZGV4OiBudW1iZXIpID0+IHRoaXMuZGVwbG95Q2FyZChoYW5kSW5kZXgsIGNlbGxJbmRleCksXG4gICAgICByZWNhbGxVbml0OiAoY2VsbEluZGV4OiBudW1iZXIpID0+IHRoaXMucmVjYWxsVW5pdChjZWxsSW5kZXgpLFxuICAgICAgZGlzbWlzc1VuaXQ6IChjZWxsSW5kZXg6IG51bWJlcikgPT4gdGhpcy5kaXNtaXNzVW5pdChjZWxsSW5kZXgpLFxuICAgICAgc3RhcnRCYXR0bGVQaGFzZTogKCkgPT4gdGhpcy5zdGFydEJhdHRsZVBoYXNlKCksXG4gICAgICBwaWNrUmV3YXJkQ2FyZDogKGluZGV4OiBudW1iZXIpID0+IHRoaXMucGlja1Jld2FyZENhcmQoaW5kZXgpLFxuICAgICAgdG9nZ2xlTG9nOiAoKSA9PiB0aGlzLnRvZ2dsZUxvZygpLFxuICAgICAgdG9nZ2xlQmdtOiAoKSA9PiB0aGlzLnRvZ2dsZUJnbSgpLFxuICAgICAgdG9nZ2xlU2U6ICgpID0+IHRoaXMudG9nZ2xlU2UoKSxcbiAgICAgIHNraXBUdXRvcmlhbDogKCkgPT4gdGhpcy5za2lwVHV0b3JpYWwoKSxcbiAgICAgIHByb2NlZWRUb1Jlc3VsdDogKCkgPT4gdGhpcy5wcm9jZWVkVG9SZXN1bHQoKSxcbiAgICAgIGRpc21pc3NGbGF2b3JPdmVybGF5OiAoKSA9PiB0aGlzLmRpc21pc3NGbGF2b3JPdmVybGF5KCksXG4gICAgICBvcGVuRGVja01vZGFsOiAoKSA9PiB0aGlzLm9wZW5EZWNrTW9kYWwoJ3BpbGUnKSxcbiAgICAgIG9wZW5IZWxwTW9kYWw6ICgpID0+IHRoaXMub3BlbkhlbHBNb2RhbCgna2V5d29yZHMnKSxcbiAgICAgIG9wZW5SYW5raW5nTW9kYWw6ICgpID0+IHRoaXMub3BlblJhbmtpbmdNb2RhbCgpLFxuICAgIH07XG4gIH1cbn1cblxud2luZG93LmFkZEV2ZW50TGlzdGVuZXIoJ0RPTUNvbnRlbnRMb2FkZWQnLCAoKSA9PiB7XG4gIG5ldyBSdW5lQ2FyYXZhbkFwcCgpO1xufSk7XG4iXSwKICAibWFwcGluZ3MiOiAiOztBQU1BLE1BQU0sZUFBTixNQUFtQjtBQUFBLElBQ1QsTUFBMkI7QUFBQSxJQUMzQixhQUFhO0FBQUEsSUFDYixZQUFZO0FBQUEsSUFDWixXQUFXO0FBQUE7QUFBQSxJQUdYLGdCQUFpQztBQUFBLElBQ2pDLFlBQXFDO0FBQUEsSUFDckMsV0FBMEI7QUFBQSxJQUMxQixVQUFVO0FBQUE7QUFBQSxJQUdELFNBQTJEO0FBQUE7QUFBQSxNQUUxRTtBQUFBLFFBQ0UsTUFBTTtBQUFBO0FBQUEsUUFDTixLQUFLLENBQUMsUUFBUSxLQUFPLFFBQVEsTUFBTTtBQUFBO0FBQUEsUUFDbkMsS0FBSyxDQUFDLFFBQVEsUUFBUSxLQUFPLFFBQVEsTUFBTTtBQUFBO0FBQUEsTUFDN0M7QUFBQTtBQUFBLE1BRUE7QUFBQSxRQUNFLE1BQU07QUFBQTtBQUFBLFFBQ04sS0FBSyxDQUFDLFFBQVEsUUFBUSxLQUFPLE1BQU07QUFBQTtBQUFBLFFBQ25DLEtBQUssQ0FBQyxRQUFRLFFBQVEsUUFBUSxLQUFPLE1BQU07QUFBQTtBQUFBLE1BQzdDO0FBQUE7QUFBQSxNQUVBO0FBQUEsUUFDRSxNQUFNO0FBQUE7QUFBQSxRQUNOLEtBQUssQ0FBQyxRQUFRLEtBQU8sS0FBTyxNQUFNO0FBQUE7QUFBQSxRQUNsQyxLQUFLLENBQUMsUUFBUSxRQUFRLEtBQU8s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Q0gsZUFBTztBQUFBO0FBQUE7QUFBQTtBQUFBLE1BSVQsS0FBSztBQUNILGVBQU87QUFBQTtBQUFBO0FBQUE7QUFBQSxNQUlULEtBQUs7QUFDSCxlQUFPO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxNQUtULEtBQUs7QUFDSCxlQUFPO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxNQUtULEtBQUs7QUFDSCxlQUFPO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLE1BTVQsS0FBSztBQUNILGVBQU87QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLE1BS1QsS0FBSztBQUNILGVBQU87QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLE1BS1QsS0FBSztBQUNILGVBQU87QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLE1BS1QsS0FBSztBQUNILGVBQU87QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLE1BS1QsS0FBSztBQUNILGVBQU87QUFBQTtBQUFBO0FBQUE7QUFBQTtBQUFBLE1BS1QsS0FBSztBQUNILGVBQU87QUFBQTtBQUFBO0FBQUE7QUFBQSxNQUlULEtBQUs7QUFDSCxlQUFPO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxNQUtULEtBQUs7QUFDSCxlQUFPO0FBQUE7QUFBQTtBQUFBO0FBQUEsTUFJVCxLQUFLO0FBQ0gsZUFBTztBQUFBO0FBQUE7QUFBQTtBQUFBLE1BSVQsS0FBSztBQUFBLE1BQ0w7QUFDRSxlQUFPO0FBQUE7QUFBQTtBQUFBO0FBQUE7QUFBQSxJQUtYO0FBQUEsRUFDRjtBQU1PLE1BQU0sWUFBdUI7QUFBQTtBQUFBLElBRWxDO0FBQUEsTUFDRSxJQUFJO0FBQUEsTUFDSixNQUFNO0FBQUEsTUFDTixXQUFXO0FBQUEsTUFDWCxNQUFNO0FBQUEsTUFDTixJQUFJO0FBQUEsTUFDSixJQUFJO0FBQUEsTUFDSixZQUFZO0FBQUEsTUFDWixhQUFhO0FBQUEsTUFDYixXQUFXO0FBQUEsTUFDWCxNQUFNO0FBQUEsTUFDTixNQUFNO0FBQUEsSUFDUjtBQUFBLElBQ0E7QUFBQSxNQUNFLElBQUk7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QUNBO0FBQUEsTUFDRSxJQUFJO0FBQUEsTUFDSixNQUFNO0FBQUEsTUFDTixXQUFXO0FBQUEsTUFDWCxNQUFNO0FBQUEsTUFDTixJQUFJO0FBQUEsTUFDSixJQUFJO0FBQUEsTUFDSixZQUFZO0FBQUEsTUFDWixhQUFhO0FBQUEsTUFDYixXQUFXO0FBQUEsTUFDWCxNQUFNO0FBQUEsTUFDTixhQUFhO0FBQUEsTUFDYixRQUFRO0FBQUEsTUFDUixNQUFNO0FBQUEsSUFDUjtBQUFBLElBQ0E7QUFBQSxNQUNFLElBQUk7QUFBQSxNQUNKLE1BQU07QUFBQSxNQUNOLFdBQVc7QUFBQSxNQUNYLE1BQU07QUFBQSxNQUNOLElBQUk7QUFBQSxNQUNKLElBQUk7QUFBQSxNQUNKLFlBQVk7QUFBQSxNQUNaLGFBQWE7QUFBQSxNQUNiLFdBQVc7QUFBQSxNQUNYLE1BQU07QUFBQSxNQUNOLGNBQWMsRUFBRSxJQUFJLEVBQUU7QUFBQSxNQUN0QixNQUFNO0FBQUEsSUFDUjtBQUFBLElBQ0E7QUFBQSxNQUNFLElBQUk7QUFBQSxNQUNKLE1BQU07QUFBQSxNQUNOLFdBQVc7QUFBQSxNQUNYLE1BQU07QUFBQSxNQUNOLElBQUk7QUFBQSxNQUNKLElBQUk7QUFBQSxNQUNKLFlBQVk7QUFBQSxNQUNaLGFBQWE7QUFBQSxNQUNiLFdBQVc7QUFBQSxNQUNYLE1BQU07QUFBQSxNQUNOLGNBQWMsRUFBRSxNQUFNLGFBQWEsUUFBUSxFQUFFO0FBQUEsTUFDN0MsTUFBTTtBQUFBLElBQ1I7QUFBQSxJQUNBO0FBQUEsTUFDRSxJQUFJO0FBQUEsTUFDSixNQUFNO0FBQUEsTUFDTixXQUFXO0FBQUEsTUFDWCxNQUFNO0FBQUEsTUFDTixJQUFJO0FBQUEsTUFDSixJQUFJO0FBQUEsTUFDSixZQUFZO0FBQUEsTUFDWixhQUFhO0FBQUEsTUFDYixXQUFXO0FBQUEsTUFDWCxNQUFNO0FBQUEsTUFDTixjQUFjLEVBQUUsSUFBSSxFQUFFO0FBQUEsTUFDdEIsTUFBTTtBQUFBLElBQ1I7QUFBQTtBQUFBLElBR0E7QUFBQSxNQUNFLElBQUk7QUFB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QUFBLElBQ0E7QUFBQSxJQUNBO0FBQUEsSUFDQTtBQUFBLElBQ0E7QUFBQSxJQUNBO0FBQUEsSUFDQTtBQUFBLElBQ0E7QUFBQSxJQUNBO0FBQUEsSUFDQTtBQUFBLElBQ0E7QUFBQSxJQUNBO0FBQUEsSUFDQTtBQUFBLElBQ0E7QUFBQSxJQUNBO0FBQUEsSUFDQTtBQUFBLElBQ0E7QUFBQSxJQUNBO0FBQUEsSUFDQTtBQUFBLElBQ0E7QUFBQSxJQUNBO0FBQUEsSUFDQTtBQUFBLElBQ0E7QUFBQSxJQUNBO0FBQUEsSUFDQTtBQUFBLElBQ0E7QUFBQSxJQUNBO0FBQUEsSUFDQTtBQUFBLElBQ0E7QUFBQSxJQUNBO0FBQUEsSUFDQTtBQUFBLElBQ0E7QUFBQSxJQUNBO0FBQUEsSUFDQTtBQUFBLElBQ0E7QUFBQTtBQUFBLElBR0E7QUFBQSxJQUNBO0FBQUEsSUFDQTtBQUFBLElBQ0E7QUFBQSxJQUVBO0FBQUEsSUFDQTtBQUFBLElBQ0E7QUFBQSxJQUNBO0FBQUEsSUFDQTtBQUFBLElBQ0E7QUFBQSxJQUNBO0FBQUEsSUFDQTtBQUFBLElBQ0E7QUFBQSxJQUVBO0FBQUEsSUFDQTtBQUFBLElBQ0E7QUFBQSxJQUNBO0FBQUEsSUFDQTtBQUFBLElBQ0E7QUFBQSxJQUNBO0FBQUEsSUFDQTtBQUFBLElBRUE7QUFBQSxJQUNBO0FBQUEsSUFDQTtBQUFBLElBQ0E7QUFBQSxJQUNBO0FBQUEsSUFDQTtBQUFBLElBQ0E7QUFBQSxJQUNBO0FBQUEsSUFDQTtBQUFBLElBQ0E7QUFBQSxJQUNBO0FBQUEsSUFDQTtBQUFBLElBQ0E7QUFBQSxJQUVBO0FBQUEsSUFDQTtBQUFBLElBQ0E7QUFBQSxJQUNBO0FBQUEsSUFDQTtBQUFBLElBQ0E7QUFBQTtBQUFBLElBR0E7QUFBQSxJQUNBO0FBQUEsSUFDQTtBQUFBO0FBQUEsSUFHQTtBQUFBLElBQ0E7QUFBQSxJQUNBO0FBQUEsSUFDQTtBQUFBLElBQ0E7QUFBQSxJQUNBO0FBQUE7QUFBQSxJQUdBO0FBQUEsSUFDQTtBQUFBLElBQ0E7QUFBQSxJQUNBO0FBQUEsSUFDQTtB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
