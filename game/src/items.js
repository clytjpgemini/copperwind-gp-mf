// Six comeback items with spinning 3D prism crates, glowing homing Seeker Orbs
// with clear pre-hit lock-on telegraphs, hazard puddles, shields, and pulse rings.

import { applyBoost, applySingleSpinHit } from './physics.js';

export const ITEMS = {
  windburst: { id: 'windburst', label: 'WINDBURST', color: '#38bdf8' },
  seeker: { id: 'seeker', label: 'SEEKER ORB', color: '#06b6d4' },
  sap: { id: 'sap', label: 'MAPLE SAP', color: '#f59e0b' },
  aegis: { id: 'aegis', label: 'BRASS AEGIS', color: '#ffd166' },
  overdrive: { id: 'overdrive', label: 'GALE OVERDRIVE', color: '#fb7185' },
  pulse: { id: 'pulse', label: 'PULSE RING', color: '#a855f7' },
};

export function rollComebackItem(place, total = 8, rand = Math.random) {
  const r = rand();
  if (place <= 2) {
    if (r < 0.36) return 'sap';
    if (r < 0.68) return 'aegis';
    if (r < 0.90) return 'windburst';
    return 'pulse';
  }
  if (place <= 5) {
    if (r < 0.28) return 'seeker';
    if (r < 0.54) return 'windburst';
    if (r < 0.72) return 'sap';
    if (r < 0.86) return 'aegis';
    return 'pulse';
  }
  if (r < 0.38) return 'overdrive';
  if (r < 0.72) return 'seeker';
  if (r < 0.88) return 'pulse';
  return 'windburst';
}

export class ItemSystem {
  constructor(track) {
    this.crates = track.itemRows.map((p, idx) => ({
      id: idx,
      x: p.x, y: p.y, z: p.z, s: p.s,
      shortcut: p.shortcut,
      respawn: 0,
      phase: idx * 0.8,
    }));
    this.projectiles = [];
    this.hazards = [];
    this.pulses = [];
  }

  reset(track) {
    this.crates = track.itemRows.map((p, idx) => ({
      id: idx,
      x: p.x, y: p.y, z: p.z, s: p.s,
      shortcut: p.shortcut,
      respawn: 0,
      phase: idx * 0.8,
    }));
    this.projectiles = [];
    this.hazards = [];
    this.pulses = [];
  }

  useItem(kart, karts, audio, fxCallback) {
    const id = kart.heldItem;
    if (!id) return false;
    kart.heldItem = null;

    if (id === 'windburst') {
      applyBoost(kart, 1.55, 16.5, audio, true);
      if (fxCallback) fxCallback('windburst', kart);
    } else if (id === 'overdrive') {
      kart.overdriveTimer = 3.2;
      applyBoost(kart, 3.2, 16.5, audio, true);
      if (fxCallback) fxCallback('overdrive', kart);
    } else if (id === 'aegis') {
      kart.shieldActive = true;
      if (audio && kart.isPlayer) audio.playShieldBlock();
    } else if (id === 'sap') {
      const fx = Math.sin(kart.yaw), fz = Math.cos(kart.yaw);
      this.hazards.push({
        ownerId: kart.id,
        x: kart.x - fx * 3.8,
        y: kart.y + 0.04,
        z: kart.z - fz * 3.8,
        life: 18,
      });
    } else if (id === 'seeker') {
      // Pick closest kart ahead of caster (or leader if caster is 1st).
      let target = null, best = Infinity;
      for (const other of karts) {
        if (other.id === kart.id || other.finished) continue;
        const delta = other.progress - kart.progress;
        if (delta > 0 && delta < best) { best = delta; target = other; }
      }
      if (!target) {
        target = karts.find((k) => k.id !== kart.id && k.place === 1) ?? karts.find((k) => k.id !== kart.id);
      }
      if (target) {
        const fx = Math.sin(kart.yaw), fz = Math.cos(kart.yaw);
        this.projectiles.push({
          ownerId: kart.id,
          targetId: target.id,
          x: kart.x + fx * 2.2,
          y: kart.y + 1.4,
          z: kart.z + fz * 2.2,
          speed: 68,
          life: 6.5,
          trail: [],
        });
      }
    } else if (id === 'pulse') {
      this.pulses.push({
        ownerId: kart.id,
        x: kart.x, y: kart.y, z: kart.z,
        radius: 1.5, maxRadius: 15.5,
        hitIds: new Set([kart.id]),
      });
      if (audio && kart.isPlayer) audio.playBoost(1.2);
    }
    return true;
  }

  update(dt, karts, audio, fxCallback) {
    // Clear lock-on indicators before recomputing from active projectiles.
    for (const k of karts) k.lockThreat = Math.max(0, k.lockThreat - dt * 3);

    // Respawn & pickup spinning 3D item crates.
    for (const c of this.crates) {
      if (c.respawn > 0) {
        c.respawn = Math.max(0, c.respawn - dt);
        continue;
      }
      for (const k of karts) {
        if (k.heldItem || k.finished) continue;
        if (Math.hypot(k.x - c.x, k.z - c.z) < 2.25) {
          k.heldItem = rollComebackItem(k.place, karts.length);
          c.respawn = 4.2;
          if (audio && k.isPlayer) audio.playItemPickup();
          if (fxCallback) fxCallback('itemPickup', k);
          break;
        }
      }
    }

    // Update homing Seeker Orbs & paint lock-on warning on target!
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      const target = karts.find((k) => k.id === p.targetId);
      if (!target || p.life <= 0) {
        this.projectiles.splice(i, 1);
        continue;
      }
      target.lockThreat = Math.min(1, target.lockThreat + dt * 5);
      const dx = target.x - p.x;
      const dy = (target.y + 1.25) - p.y;
      const dz = target.z - p.z;
      const dist = Math.hypot(dx, dy, dz) || 1;
      p.x += (dx / dist) * p.speed * dt;
      p.y += (dy / dist) * p.speed * dt;
      p.z += (dz / dist) * p.speed * dt;
      p.trail.push([p.x, p.y, p.z]);
      if (p.trail.length > 26) p.trail.shift();

      if (dist < 1.95) {
        applySingleSpinHit(target, audio, fxCallback);
        this.projectiles.splice(i, 1);
      }
    }

    // Update Maple Sap Slick hazards.
    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const h = this.hazards[i];
      h.life -= dt;
      if (h.life <= 0) { this.hazards.splice(i, 1); continue; }
      for (const k of karts) {
        if (k.id === h.ownerId && h.life > 16.8) continue;
        if (Math.hypot(k.x - h.x, k.z - h.z) < 2.15) {
          if (applySingleSpinHit(k, audio, fxCallback)) {
            this.hazards.splice(i, 1);
            break;
          }
        }
      }
    }

    // Update expanding Pulse Ring shockwaves.
    for (let i = this.pulses.length - 1; i >= 0; i--) {
      const ring = this.pulses[i];
      ring.radius += dt * 32;
      for (const k of karts) {
        if (ring.hitIds.has(k.id)) continue;
        if (Math.hypot(k.x - ring.x, k.z - ring.z) <= ring.radius) {
          ring.hitIds.add(k.id);
          applySingleSpinHit(k, audio, fxCallback);
        }
      }
      if (ring.radius >= ring.maxRadius) this.pulses.splice(i, 1);
    }
  }
}
