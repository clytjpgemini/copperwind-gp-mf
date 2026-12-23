// Copperwind Grand Prix main controller: fixed-timestep loop, state machine,
// Cup points, UI binding, victory fireworks & deterministic inspection hook.

import { createAllTracks } from './tracks.js';
import { createGLContext } from './gl.js';
import { SceneRenderer } from './renderer.js';
import { HudRenderer } from './hud.js';
import { ChaseCamera } from './camera.js';
import { InputController } from './input.js';
import { SoundEngine } from './audio.js';
import { createKartState, resolveKartCollisions, stepKartPhysics } from './physics.js';
import { ItemSystem } from './items.js';
import { computeAiInput, RACERS } from './ai.js';

const CUP_POINTS = [15, 12, 10, 8, 6, 4, 2, 1];

export class CopperwindGame {
  constructor() {
    this.glCanvas = document.getElementById('gl-canvas');
    this.hudCanvas = document.getElementById('hud-canvas');
    this.tracks = createAllTracks();
    this.trackIndex = 0;
    this.playerRacerIndex = 0;
    this.mode = 'single';
    this.cupScores = new Array(8).fill(0);
    this.state = 'title';
    this.raceTime = 0;
    this.countdownTimer = 0;
    this.lastBeep = 4;
    this.totalTime = 0;
    this.accum = 0;
    this.lastFrame = performance.now();
    this.fireworkClock = 0;

    this.glCtx = createGLContext(this.glCanvas);
    this.renderer = new SceneRenderer(this.glCtx, this.tracks[0]);
    this.hud = new HudRenderer(this.hudCanvas);
    this.camera = new ChaseCamera();
    this.audio = new SoundEngine();
    this.items = new ItemSystem(this.tracks[0]);
    this.input = new InputController(this.glCanvas, {
      onPause: () => this.togglePause(),
      onRestart: () => { if (this.state !== 'title') this.startRace(this.trackIndex); },
      onMute: () => this.toggleMute(),
    });

    this.karts = [];
    this._resetGrid();
    this._bindDom();
    this._handleResize();
    window.addEventListener('resize', () => this._handleResize());

    this._raf = requestAnimationFrame((t) => this._loop(t));
  }

  get track() { return this.tracks[this.trackIndex]; }
  get playerKart() { return this.karts[this.playerRacerIndex] ?? this.karts[0]; }

  _resetGrid() {
    const t = this.track;
    this.renderer.setTrack(t);
    this.items.reset(t);
    this.karts = RACERS.map((r, i) => createKartState(r, i, t, i === this.playerRacerIndex));
    // Place player kart cleanly in slot 0 or chosen livery slot, all 8 in 2x4 grid.
    this.raceTime = 0;
    this.countdownTimer = 3.0;
    this.lastBeep = 4;
    this.fireworkClock = 0;
    this.camera.override = null;
    const s0 = t.sampleAt(t.totalLength - 24);
    const sf = t.sampleAt(16);
    this.camera.snap([s0.x + s0.rightX * 1.4, s0.y + 6.4, s0.z + s0.rightZ * 1.4], [sf.x, sf.y + 3.0, sf.z], 56);
  }

  _bindDom() {
    this.titleEl = document.getElementById('title-overlay');
    this.pauseEl = document.getElementById('pause-overlay');
    this.finishEl = document.getElementById('finish-overlay');
    this.audioBtn = document.getElementById('audio-toggle');

    const trackCards = document.getElementById('track-cards');
    this.tracks.forEach((tr, idx) => {
      const btn = document.createElement('button');
      btn.className = 'track-card' + (idx === this.trackIndex ? ' selected' : '');
      btn.dataset.track = String(idx);
      btn.innerHTML = `<div class="tc-name">${tr.name}</div><div class="tc-meta">${tr.subtitle}</div>`;
      btn.addEventListener('click', () => {
        this.audio.unlock();
        this.trackIndex = idx;
        trackCards.querySelectorAll('.track-card').forEach((el, i) => el.classList.toggle('selected', i === idx));
        this._resetGrid();
      });
      trackCards.appendChild(btn);
    });

    const swatchBox = document.getElementById('racer-swatches');
    RACERS.forEach((r, idx) => {
      const chip = document.createElement('button');
      chip.className = 'racer-chip' + (idx === this.playerRacerIndex ? ' selected' : '');
      chip.innerHTML = `<span class="dot" style="background:${r.color}"></span>${r.name}`;
      chip.addEventListener('click', () => {
        this.playerRacerIndex = idx;
        swatchBox.querySelectorAll('.racer-chip').forEach((el, i) => el.classList.toggle('selected', i === idx));
        this._resetGrid();
      });
      swatchBox.appendChild(chip);
    });

    document.querySelectorAll('.pill-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.mode = btn.dataset.mode;
        document.querySelectorAll('.pill-btn').forEach((b) => b.classList.toggle('active', b === btn));
      });
    });

    document.getElementById('play-btn').addEventListener('click', () => {
      this.audio.unlock();
      if (this.mode === 'cup') this.cupScores.fill(0);
      this.startRace(this.trackIndex);
    });
    document.getElementById('resume-btn').addEventListener('click', () => this.togglePause());
    document.getElementById('restart-btn').addEventListener('click', () => this.startRace(this.trackIndex));
    document.getElementById('menu-btn').addEventListener('click', () => this.returnToTitle());
    document.getElementById('play-again-btn').addEventListener('click', () => this.startRace(this.trackIndex));
    document.getElementById('next-track-btn').addEventListener('click', () => {
      this.startRace((this.trackIndex + 1) % this.tracks.length);
    });
    this.audioBtn.addEventListener('click', () => this.toggleMute());
  }

  _handleResize() {
    const w = window.innerWidth || 1280;
    const h = window.innerHeight || 720;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.glCanvas.width = Math.round(w * dpr);
    this.glCanvas.height = Math.round(h * dpr);
    this.glCtx.gl.viewport(0, 0, this.glCanvas.width, this.glCanvas.height);
    this.hud.resize(w, h);
  }

  toggleMute() {
    this.audio.unlock();
    const m = this.audio.toggleMute();
    this.audioBtn.classList.toggle('muted', m);
  }

  togglePause() {
    if (this.state === 'racing') {
      this.state = 'paused';
      this.pauseEl.classList.remove('hidden');
    } else if (this.state === 'paused') {
      this.state = 'racing';
      this.pauseEl.classList.add('hidden');
    }
  }

  returnToTitle() {
    this.state = 'title';
    this.titleEl.classList.remove('hidden');
    this.pauseEl.classList.add('hidden');
    this.finishEl.classList.add('hidden');
    this._resetGrid();
  }

  startRace(idx = this.trackIndex) {
    this.trackIndex = idx;
    this._resetGrid();
    this.state = 'countdown';
    this.titleEl.classList.add('hidden');
    this.pauseEl.classList.add('hidden');
    this.finishEl.classList.add('hidden');
  }

  _onFxEvent(kind, kart, extra) {
    if (kind === 'driftRelease') {
      const col = extra === 3 ? [1.0, 0.25, 0.88] : extra === 2 ? [1.0, 0.72, 0.16] : [0.22, 0.92, 1.0];
      this.renderer.spawnGlowBurst(kart.x, kart.y + 0.6, kart.z, col[0], col[1], col[2], 22, 13, 1.05);
      if (kart.isPlayer) this.camera.shake = 0.26;
    } else if (kind === 'boostPad' || kind === 'slipstream' || kind === 'windburst' || kind === 'overdrive') {
      this.renderer.spawnGlowBurst(kart.x, kart.y + 0.75, kart.z, 0.22, 0.92, 1.0, 18, 12, 1.0);
      if (kart.isPlayer) this.camera.shake = 0.22;
    } else if (kind === 'spinHit') {
      this.renderer.spawnGlowBurst(kart.x, kart.y + 1.2, kart.z, 1.0, 0.56, 0.18, 28, 16, 1.25);
      if (kart.isPlayer) this.camera.shake = 0.45;
    } else if (kind === 'shieldBreak') {
      this.renderer.spawnGlowBurst(kart.x, kart.y + 1.0, kart.z, 0.35, 0.92, 1.0, 22, 14, 1.05);
    } else if (kind === 'itemPickup') {
      this.renderer.spawnGlowBurst(kart.x, kart.y + 1.2, kart.z, 1.0, 0.88, 0.32, 14, 9, 0.9);
    } else if (kind === 'finish' && kart.isPlayer) {
      this._finishRace();
    }
  }

  _finishRace() {
    this.state = 'finished';
    const player = this.playerKart;
    player.finishTime = this.raceTime;
    this._updateStandings();
    this.karts.forEach((k) => {
      if (k.finishTime === null) {
        const gap = Math.max(0.25, (player.progress - k.progress) / 42);
        k.finishTime = this.raceTime + gap;
      }
      this.cupScores[k.id] += CUP_POINTS[k.place - 1] ?? 1;
    });
    this.audio.playVictory(player.place === 1);
    const sf = this.track.sampleAt(0);
    this.renderer.spawnConfetti(sf.x, sf.y + 4, sf.z, 92);
    this._burstFinishFireworks();
    this._populateStandingsCard();
    this.finishEl.classList.remove('hidden');
  }

  _burstFinishFireworks() {
    const sf = this.track.sampleAt(0);
    const colors = [[1.0, 0.82, 0.22], [1.0, 0.28, 0.72], [0.24, 0.90, 1.0], [1.0, 0.48, 0.20]];
    for (let i = 0; i < 4; i++) {
      const off = -28 + i * 18;
      this.renderer.spawnFirework(
        sf.x + sf.rightX * off + sf.fwdX * 38,
        sf.y + 20 + (i % 2) * 8,
        sf.z + sf.rightZ * off + sf.fwdZ * 38,
        colors[i % colors.length],
      );
    }
  }

  _populateStandingsCard() {
    document.getElementById('standings-track').textContent = this.track.name.toUpperCase();
    const box = document.getElementById('standings-rows');
    box.innerHTML = '';
    const sorted = [...this.karts].sort((a, b) => a.place - b.place);
    sorted.forEach((k) => {
      const row = document.createElement('div');
      row.className = 'st-row' + (k.isPlayer ? ' player' : '');
      const t = k.finishTime ?? this.raceTime;
      const mins = Math.floor(t / 60);
      const sec = Math.floor(t % 60);
      const cs = Math.floor((t - Math.floor(t)) * 100);
      const tStr = `${String(mins).padStart(2, '0')}:${String(sec).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
      row.innerHTML = `
        <span class="st-pos">#${k.place}</span>
        <span class="st-swatch" style="background:${k.racer.color}"></span>
        <span>${k.racer.name}</span>
        <span class="st-time">${tStr}</span>
        <span class="st-stat">${k.boostsCount}B · ${k.shortcutsTaken}SC</span>
        <span class="st-pts">+${CUP_POINTS[k.place - 1] ?? 1}</span>
      `;
      box.appendChild(row);
    });
  }

  _updateStandings() {
    const sorted = [...this.karts].sort((a, b) => {
      if (a.finished && b.finished) return (a.finishTime ?? 0) - (b.finishTime ?? 0);
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    });
    sorted.forEach((k, i) => { k.place = i + 1; });
  }

  _emitDriftSparks(kart, dt) {
    if (!kart.drifting || kart.hopY > 0.08 || Math.random() > Math.min(1, dt * 42)) return;
    const cols = [[0.95, 0.92, 0.65], [0.16, 0.92, 1.0], [1.0, 0.72, 0.14], [1.0, 0.20, 0.88]];
    const c = cols[kart.driftTier];
    const yawV = kart.yaw - kart.driftDir * 0.34;
    const sx = Math.sin(yawV), cz = Math.cos(yawV), rx = -cz, rz = sx;
    for (const side of [-0.92, 0.92]) {
      const px = kart.x + rx * side - sx * 0.95;
      const pz = kart.z + rz * side - cz * 0.95;
      this.renderer.spawnSpark(px, kart.y + 0.18, pz, -sx * 6 + rx * side * 3.5 + (Math.random() - 0.5) * 4, 2.5 + Math.random() * 4.0, -cz * 6 + rz * side * 3.5 + (Math.random() - 0.5) * 4, c[0], c[1], c[2], 0.45 + kart.driftTier * 0.22, 0.28 + Math.random() * 0.18);
    }
  }

  _step(dt) {
    this.totalTime += dt;
    this.renderer.updateFx(dt);

    if (this.state === 'countdown') {
      this.countdownTimer -= dt;
      const ceilVal = Math.ceil(this.countdownTimer);
      if (ceilVal < this.lastBeep && ceilVal >= 1) {
        this.lastBeep = ceilVal;
        this.audio.playCountdown(false);
      }
      if (this.countdownTimer <= 0) {
        this.state = 'racing';
        this.audio.playCountdown(true);
      }
      this.audio.updateContinuous(0, false, 0, false, false, false, dt);
      return;
    }

    if (this.state === 'racing') {
      this.raceTime += dt;
      const pIn = this.input.sample();
      const player = this.playerKart;
      if (pIn.useItem) this.items.useItem(player, this.karts, this.audio, (e, k, x) => this._onFxEvent(e, k, x));

      for (const k of this.karts) {
        const inp = k.isPlayer ? pIn : computeAiInput(k, this.track, player, dt, true);
        if (!k.isPlayer && inp.useItem) {
          this.items.useItem(k, this.karts, this.audio, (e, kt, x) => this._onFxEvent(e, kt, x));
        }
        stepKartPhysics(k, inp, dt, this.track, this.karts, this.audio, (e, kt, x) => this._onFxEvent(e, kt, x));
        this._emitDriftSparks(k, dt);
      }
      resolveKartCollisions(this.karts);
      this.items.update(dt, this.karts, this.audio, (e, kt, x) => this._onFxEvent(e, kt, x));
      this._updateStandings();

      this.audio.updateContinuous(
        Math.min(1, player.speed / 56),
        player.drifting, player.driftTier,
        player.boostTimer > 0 || player.overdriveTimer > 0,
        true, player.lockThreat > 0.1, dt,
      );
    } else if (this.state === 'finished') {
      this.fireworkClock -= dt;
      if (this.fireworkClock <= 0) {
        this._burstFinishFireworks();
        this.fireworkClock = 1.65;
      }
      // Let rivals finish rolling past gently on final straight!
      for (const k of this.karts) {
        stepKartPhysics(k, { throttle: k.isPlayer ? 0.12 : 0.65, brake: 0, steer: 0, drift: false, hop: false }, dt, this.track, this.karts, null, null);
      }
      this.audio.updateContinuous(0, false, 0, false, false, false, dt);
    }
  }

  _loop(now) {
    const rawDt = Math.min(0.05, Math.max(0, (now - this.lastFrame) / 1000));
    this.lastFrame = now;
    if (this.state !== 'paused' && !this.freezeSim) {
      this.accum += rawDt;
      const fixed = 1 / 60;
      while (this.accum >= fixed) {
        this._step(fixed);
        this.accum -= fixed;
      }
    }

    const aspect = (this.glCanvas.width || 1280) / Math.max(1, this.glCanvas.height || 720);
    const cdVal = this.state === 'countdown' ? Math.max(0, Math.ceil(this.countdownTimer)) : 0;
    const gantryLights = this.state === 'finished' ? 'go' : this.state === 'countdown' ? (4 - Math.min(3, Math.max(1, cdVal))) : 'go';

    this.camera.update(rawDt, this.state, this.playerKart, this.track, this.totalTime, aspect);
    this.renderer.render(this.camera, this.karts, this.items, this.totalTime, aspect, gantryLights);
    this.hud.render(this.state, this.playerKart, this.karts, this.track, this.raceTime, cdVal, this.totalTime);

    this._raf = requestAnimationFrame((t) => this._loop(t));
  }
}

const game = new CopperwindGame();
window.__copperwind = game;
