// Procedural Web Audio API sound effects + upbeat playful chiptune BGM

export class AudioManager {
  constructor(muted = false, bgmEnabled = true) {
    this.ctx = null;
    this.muted = muted;
    this.bgmEnabled = bgmEnabled;
    this.bgmTimer = null;
    this.bgmStep = 0;
    this.bgmTempoScale = 1.0;
    this.isPlayingBgm = false;
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setMuted(muted) {
    this.muted = muted;
    if (muted) this.stopBgm();
  }

  setBgmEnabled(enabled) {
    this.bgmEnabled = enabled;
    if (!enabled) this.stopBgm();
  }

  tone(freq, dur, type = 'triangle', gainVal = 0.14, slideTo = null, delay = 0) {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;

    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), now + dur);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainVal, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  noise(dur, gainVal = 0.12, filterFreq = 900) {
    if (this.muted) return;
    this.unlock();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const bufferSize = Math.floor(this.ctx.sampleRate * dur);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now);
  }

  playLaneSwitch() {
    this.tone(360, 0.07, 'sine', 0.08, 520);
  }

  playJump(isSuper = false, fatness = 0) {
    const pitchScale = 1 - (fatness / 100) * 0.25;
    if (isSuper) {
      this.tone(320 * pitchScale, 0.22, 'triangle', 0.15, 920);
      this.tone(480 * pitchScale, 0.18, 'sine', 0.1, 1180, 0.05);
    } else {
      this.tone(280 * pitchScale, 0.14, 'triangle', 0.12, 580 * pitchScale);
    }
  }

  playRoll(isChonk = false) {
    if (isChonk) {
      // Heavy bowling ball roll!
      this.tone(170, 0.22, 'sawtooth', 0.13, 85);
      this.noise(0.14, 0.09, 320);
    } else {
      this.tone(300, 0.11, 'sine', 0.09, 150);
    }
  }

  playFish(combo = 1) {
    const semitone = Math.min(14, combo % 15);
    const base = 660 * Math.pow(2, semitone / 24);
    this.tone(base, 0.09, 'triangle', 0.12, base * 1.12);
    this.tone(base * 1.5, 0.07, 'sine', 0.06, base * 1.6, 0.03);
  }

  playCanEat(fatness = 50) {
    // Chomp + funny elastic belly bloat boing!
    this.tone(420, 0.07, 'square', 0.1, 260);
    this.tone(540, 0.08, 'square', 0.09, 300, 0.06);
    const low = Math.max(95, 220 - fatness * 1.1);
    this.tone(low, 0.26, 'sine', 0.17, low * 0.65, 0.11);
    this.tone(low * 1.35, 0.18, 'triangle', 0.12, low * 0.85, 0.16);
  }

  playDiet() {
    // Sparkly slim-down arpeggio!
    this.tone(523, 0.09, 'triangle', 0.12, 659);
    this.tone(659, 0.09, 'triangle', 0.12, 784, 0.06);
    this.tone(784, 0.14, 'sine', 0.14, 1046, 0.12);
  }

  playPowerup() {
    [523, 659, 784, 1046].forEach((f, i) => {
      this.tone(f, 0.11, 'triangle', 0.12, f * 1.05, i * 0.055);
    });
  }

  playSmash() {
    this.noise(0.18, 0.2, 480);
    this.tone(180, 0.18, 'sawtooth', 0.15, 70);
    this.tone(520, 0.12, 'triangle', 0.11, 780, 0.04);
  }

  playShieldBreak() {
    this.noise(0.22, 0.18, 1200);
    this.tone(600, 0.18, 'sawtooth', 0.14, 160);
  }

  playStumble() {
    this.noise(0.14, 0.16, 400);
    this.tone(220, 0.16, 'sawtooth', 0.14, 110);
    this.playMeow(0.82);
  }

  playCrash() {
    this.noise(0.32, 0.24, 340);
    this.tone(190, 0.3, 'sawtooth', 0.18, 55);
    this.tone(390, 0.24, 'triangle', 0.13, 210, 0.12);
  }

  playMeow(pitch = 1.0) {
    // Cute synthesized cat meow!
    const f1 = 580 * pitch;
    const f2 = 860 * pitch;
    const f3 = 520 * pitch;
    this.tone(f1, 0.11, 'triangle', 0.14, f2);
    this.tone(f2, 0.18, 'triangle', 0.13, f3, 0.1);
  }

  playBubbleSplash() {
    this.tone(360, 0.09, 'sine', 0.12, 620);
    this.tone(500, 0.11, 'sine', 0.1, 280, 0.06);
    this.noise(0.14, 0.08, 1600);
  }

  playUiClick() {
    this.tone(620, 0.05, 'triangle', 0.08, 760);
  }

  playBuySuccess() {
    this.tone(587, 0.08, 'triangle', 0.12);
    this.tone(880, 0.14, 'triangle', 0.14, 1175, 0.07);
  }

  playNearMiss() {
    // Crisp high-speed dodge whoosh + chime!
    this.noise(0.08, 0.08, 2200);
    this.tone(740, 0.08, 'sine', 0.1, 1120);
    this.tone(1120, 0.1, 'triangle', 0.09, 1480, 0.04);
  }

  playFeverStart() {
    // Triumphant rising rainbow Fever fanfare!
    [523, 659, 784, 1046, 1318].forEach((f, i) => {
      this.tone(f, 0.16, 'triangle', 0.14, f * 1.06, i * 0.05);
    });
  }

  playMysteryBox() {
    // Exciting mystery box jingle!
    [587, 740, 880, 1175, 1480].forEach((f, i) => {
      this.tone(f, 0.12, 'sine', 0.12, f * 1.04, i * 0.045);
    });
  }

  playSlam(isChonk = false) {
    // Meaty fast-drop landing thud!
    this.noise(0.12, isChonk ? 0.18 : 0.1, isChonk ? 260 : 520);
    this.tone(isChonk ? 120 : 165, 0.14, 'sine', isChonk ? 0.18 : 0.11, 48);
  }

  playHeadstart() {
    // Rocket ignition swoosh!
    this.noise(0.45, 0.16, 1200);
    this.tone(240, 0.38, 'sawtooth', 0.12, 980);
    this.tone(480, 0.35, 'triangle', 0.11, 1440, 0.06);
  }

  playCountdown(go = false) {
    if (go) {
      this.tone(880, 0.22, 'triangle', 0.16, 1175);
      this.tone(1175, 0.25, 'sine', 0.12, 1318, 0.06);
    } else {
      this.tone(523, 0.12, 'triangle', 0.12);
    }
  }

  playAttackSend() {
    this.tone(440, 0.09, 'triangle', 0.11, 880);
    this.tone(880, 0.1, 'sine', 0.09, 1180, 0.05);
  }

  playAttackHit() {
    this.tone(320, 0.15, 'sawtooth', 0.13, 140);
    this.tone(180, 0.22, 'sine', 0.14, 90, 0.08);
  }

  playVictory() {
    [523, 659, 784, 1046, 784, 1046].forEach((f, i) => {
      this.tone(f, 0.16, 'triangle', 0.14, f * 1.03, i * 0.09);
    });
  }

  startBgm() {
    if (this.muted || !this.bgmEnabled || this.isPlayingBgm) return;
    this.unlock();
    this.isPlayingBgm = true;
    this.bgmStep = 0;

    // Cheerful bouncy Tokyo-alley chiptune loop (C major / A minor playful groove)
    const melody = [
      523, 0, 659, 587, 523, 0, 784, 0,
      659, 587, 523, 440, 523, 0, 392, 0,
      440, 0, 523, 659, 784, 0, 880, 784,
      659, 0, 587, 523, 587, 0, 0, 0,
    ];
    const bass = [
      131, 0, 196, 0, 131, 0, 196, 0,
      110, 0, 165, 0, 110, 0, 165, 0,
      175, 0, 220, 0, 175, 0, 220, 0,
      196, 0, 247, 0, 196, 147, 165, 196,
    ];

    const scheduleNext = () => {
      if (!this.isPlayingBgm || this.muted || !this.bgmEnabled) return;
      const idx = this.bgmStep % melody.length;
      const m = melody[idx];
      const b = bass[idx];
      if (m > 0) this.tone(m, 0.12, 'triangle', 0.042);
      if (b > 0) this.tone(b, 0.14, 'sine', 0.055);
      // Light hi-hat tick
      if (idx % 2 === 1) this.noise(0.028, 0.015, 4200);
      this.bgmStep++;
      const ms = Math.max(105, Math.min(200, Math.round(155 / this.bgmTempoScale)));
      this.bgmTimer = setTimeout(scheduleNext, ms);
    };
    scheduleNext();
  }

  setBgmTempo(scale) {
    this.bgmTempoScale = Math.max(0.72, Math.min(1.38, scale));
  }

  stopBgm() {
    this.isPlayingBgm = false;
    if (this.bgmTimer) {
      clearTimeout(this.bgmTimer);
      this.bgmTimer = null;
    }
  }
}
