// Offline procedural Web Audio API sound synthesizer for Copperwind Grand Prix.

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.unlocked = false;
    this.master = null;
    this.engineOsc = null;
    this.engineSub = null;
    this.engineGain = null;
    this.driftGain = null;
    this.lockTimer = 0;
  }

  unlock() {
    if (this.unlocked) {
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.28;
      this.master.connect(this.ctx.destination);

      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0.0;
      const engFilter = this.ctx.createBiquadFilter();
      engFilter.type = 'lowpass';
      engFilter.frequency.value = 540;
      this.engineOsc = this.ctx.createOscillator();
      this.engineOsc.type = 'sawtooth';
      this.engineOsc.frequency.value = 72;
      this.engineSub = this.ctx.createOscillator();
      this.engineSub.type = 'triangle';
      this.engineSub.frequency.value = 36;
      this.engineOsc.connect(engFilter);
      this.engineSub.connect(engFilter);
      engFilter.connect(this.engineGain);
      this.engineGain.connect(this.master);
      this.engineOsc.start();
      this.engineSub.start();

      // Filtered noise loop for drift spark hiss.
      const len = this.ctx.sampleRate;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      const noise = this.ctx.createBufferSource();
      noise.buffer = buf;
      noise.loop = true;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1800;
      bp.Q.value = 1.6;
      this.driftGain = this.ctx.createGain();
      this.driftGain.gain.value = 0;
      noise.connect(bp);
      bp.connect(this.driftGain);
      this.driftGain.connect(this.master);
      noise.start();

      this.unlocked = true;
    } catch {
      this.unlocked = false;
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.28, this.ctx.currentTime, 0.04);
    }
    return this.muted;
  }

  updateContinuous(speedNorm, drifting, driftTier, boosting, active, lockWarning, dt) {
    if (!this.unlocked || !this.ctx || !this.engineOsc) return;
    const now = this.ctx.currentTime;
    const targetGain = active ? 0.09 + speedNorm * 0.09 : 0.0;
    const baseFreq = 64 + speedNorm * 145 + (boosting ? 38 : 0);
    this.engineGain.gain.setTargetAtTime(targetGain, now, 0.05);
    this.engineOsc.frequency.setTargetAtTime(baseFreq, now, 0.04);
    this.engineSub.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.04);

    const dGain = active && drifting ? 0.045 + driftTier * 0.025 : 0;
    this.driftGain.gain.setTargetAtTime(dGain, now, 0.04);

    if (active && lockWarning) {
      this.lockTimer -= dt;
      if (this.lockTimer <= 0) {
        this._tone(1040, 1320, 0.08, 'sine', 0.14);
        this.lockTimer = 0.26;
      }
    } else {
      this.lockTimer = 0;
    }
  }

  _tone(f0, f1, dur, type = 'triangle', vol = 0.18, delay = 0) {
    if (!this.unlocked || !this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
    g.gain.setValueAtTime(0.001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  playCountdown(go) {
    if (go) {
      this._tone(523.25, 1046.5, 0.34, 'sawtooth', 0.16);
      this._tone(659.25, 1318.5, 0.34, 'triangle', 0.14, 0.02);
    } else {
      this._tone(440, 440, 0.18, 'triangle', 0.2);
    }
  }

  playHop() { this._tone(190, 320, 0.09, 'sine', 0.15); }
  playBoost(power = 1) {
    this._tone(210, 620 + power * 180, 0.28, 'sawtooth', 0.16);
    this._tone(420, 980, 0.22, 'triangle', 0.11, 0.03);
  }
  playItemPickup() {
    this._tone(587.3, 880, 0.11, 'sine', 0.16);
    this._tone(880, 1174.6, 0.14, 'triangle', 0.16, 0.07);
  }
  playSpinHit() {
    this._tone(520, 115, 0.42, 'sawtooth', 0.19);
    this._tone(340, 90, 0.36, 'square', 0.08, 0.04);
  }
  playShieldBlock() { this._tone(740, 1180, 0.2, 'sine', 0.18); }
  playLap(finalLap) {
    const notes = finalLap ? [523, 659, 784, 1046] : [440, 554, 659];
    notes.forEach((n, i) => this._tone(n, n * 1.02, 0.18, 'triangle', 0.16, i * 0.08));
  }
  playVictory(first) {
    const chord = first ? [523.25, 659.25, 783.99, 1046.5, 1318.5] : [440, 554.37, 659.25, 880];
    chord.forEach((n, i) => this._tone(n, n, 0.45, 'triangle', 0.16, i * 0.09));
  }
}
