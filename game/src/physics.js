// Arcade kart physics: late-apex surface grip, slipstream slingshots, intentional
// hop-and-drift with 3-tier mini-turbos, shortcut routing & exact single-spin hits.

export const SPIN_DURATION = 0.85;
export const MAX_BASE_SPEED = 46; // ~220 KM/H visual reading

export function createKartState(racer, index, track, isPlayer = false) {
  // Staggered 2x4 grid behind start line (s = totalLength - 18 .. -32).
  const row = Math.floor(index / 2);
  const col = index % 2 === 0 ? -1 : 1;
  const startS = track.totalLength - (7.5 + row * 4.8);
  const sp = track.sampleAt(startS);
  const lat = col * 3.1;
  return {
    id: index,
    racer,
    isPlayer,
    x: sp.x + sp.rightX * lat,
    y: sp.y,
    z: sp.z + sp.rightZ * lat,
    yaw: Math.atan2(sp.fwdX, sp.fwdZ),
    speed: 0,
    vy: 0,
    hopY: 0,
    steerVisual: 0,
    wheelSpin: 0,
    bodyRoll: 0,
    bodyPitch: 0,
    // Drift state.
    drifting: false,
    driftDir: 0,
    driftCharge: 0, // seconds charged
    driftTier: 0,   // 0, 1 (Cyan), 2 (Amber), 3 (Magenta)
    // Boost / slipstream / comeback state.
    boostTimer: 0,
    boostPower: 0,
    overdriveTimer: 0,
    slipstreamCharge: 0,
    slipstreaming: false,
    shieldActive: false,
    // Single-spin hit & recovery.
    spinTimer: 0,
    spinStartYaw: 0,
    spinAngleOffset: 0,
    invulnTimer: 0,
    // Items & telemetry.
    heldItem: null,
    lockThreat: 0, // > 0 when targeted by a Seeker Orb!
    // Track progress.
    s: startS,
    lap: 1,
    maxCheckpoint: 0,
    progress: startS - track.totalLength,
    place: index + 1,
    finished: false,
    finishTime: null,
    finishS: null,
    onShortcut: false,
    wasOnShortcut: false,
    shortcutsTaken: 0,
    boostsCount: 0,
    lastOffroad: false,
    padCooldown: 0,
    // AI memory.
    aiTargetLat: lat,
    aiNextItemDelay: 2.0,
    aiUseShortcut: index % 2 === 1,
    // Drift skid ribbon trail points.
    skidL: [],
    skidR: [],
    // Visual-only trail for slipstream/orb glow.
    windRibbon: [],
  };
}

export function applySingleSpinHit(kart, audio = null, fxCallback = null) {
  if (kart.invulnTimer > 0 || kart.overdriveTimer > 0) return false;
  if (kart.shieldActive) {
    kart.shieldActive = false;
    kart.invulnTimer = 0.7;
    if (audio && kart.isPlayer) audio.playShieldBlock();
    if (fxCallback) fxCallback('shieldBreak', kart);
    return false;
  }
  // Exact single 360-degree yaw rotation (0 -> 2*PI), never endless tumbling!
  kart.spinTimer = SPIN_DURATION;
  kart.spinStartYaw = kart.yaw;
  kart.spinAngleOffset = 0;
  kart.invulnTimer = SPIN_DURATION + 1.1;
  kart.drifting = false;
  kart.driftCharge = 0;
  kart.driftTier = 0;
  kart.speed = Math.min(kart.speed, 13);
  kart.boostTimer = 0;
  if (audio && kart.isPlayer) audio.playSpinHit();
  if (fxCallback) fxCallback('spinHit', kart);
  return true;
}

export function applyBoost(kart, duration, power, audio = null, countBoost = true) {
  kart.boostTimer = Math.max(kart.boostTimer, duration);
  kart.boostPower = Math.max(kart.boostPower, power);
  kart.speed = Math.max(kart.speed, MAX_BASE_SPEED + power * 0.92);
  if (countBoost) kart.boostsCount += 1;
  if (audio && kart.isPlayer) audio.playBoost(power / 16);
}

export function stepKartPhysics(kart, input, dt, track, allKarts, audio, fxCallback) {
  if (kart.invulnTimer > 0) kart.invulnTimer = Math.max(0, kart.invulnTimer - dt);
  if (kart.padCooldown > 0) kart.padCooldown = Math.max(0, kart.padCooldown - dt);
  if (kart.boostTimer > 0) kart.boostTimer = Math.max(0, kart.boostTimer - dt);
  else kart.boostPower = 0;
  if (kart.overdriveTimer > 0) kart.overdriveTimer = Math.max(0, kart.overdriveTimer - dt);

  // Handle exact single-spin recovery animation.
  if (kart.spinTimer > 0) {
    kart.spinTimer = Math.max(0, kart.spinTimer - dt);
    const p = 1 - kart.spinTimer / SPIN_DURATION;
    // Smooth eased single revolution: 0 -> 2*PI exactly once!
    const eased = 1 - Math.pow(1 - p, 2.2);
    kart.spinAngleOffset = eased * Math.PI * 2;
    kart.speed *= Math.pow(0.28, dt);
    kart.bodyRoll = Math.sin(p * Math.PI * 2) * 0.14;
    if (kart.spinTimer === 0) kart.spinAngleOffset = 0;
  } else {
    // Hop launch on fresh drift press.
    if (input.hop && kart.hopY <= 0.01 && kart.speed > 12) {
      kart.vy = 5.4;
      if (audio && kart.isPlayer) audio.playHop();
    }
    if (kart.hopY > 0 || kart.vy !== 0) {
      kart.hopY += kart.vy * dt;
      kart.vy -= 26 * dt;
      if (kart.hopY <= 0) {
        kart.hopY = 0;
        kart.vy = 0;
      }
    }

    // Start, hold, or release intentional drift with 3 mini-turbo tiers!
    if (input.drift && kart.speed > 18 && Math.abs(input.steer) > 0.15 && !kart.drifting) {
      kart.drifting = true;
      kart.driftDir = input.steer > 0 ? 1 : -1;
      kart.driftCharge = 0;
      kart.driftTier = 0;
    } else if (kart.drifting && (!input.drift || kart.speed < 12)) {
      if (kart.driftTier > 0) {
        const dur = [0, 0.72, 1.25, 1.85][kart.driftTier];
        const pwr = [0, 9.5, 13.5, 18.0][kart.driftTier];
        applyBoost(kart, dur, pwr, audio, true);
        if (fxCallback) fxCallback('driftRelease', kart, kart.driftTier);
      }
      kart.drifting = false;
      kart.driftDir = 0;
      kart.driftCharge = 0;
      kart.driftTier = 0;
    }

    if (kart.drifting) {
      // Bonus charge when carving tightly into corner apex.
      const tighten = Math.max(0.4, input.steer * kart.driftDir * 0.9 + 0.65);
      kart.driftCharge += dt * tighten;
      kart.driftTier = kart.driftCharge >= 2.0 ? 3 : kart.driftCharge >= 1.1 ? 2 : kart.driftCharge >= 0.45 ? 1 : 0;
    }

    // Surface detection: shortcut branch takes priority when smoothly inside bounds!
    const scq = track.closestShortcut(kart.x, kart.z);
    const onSc = scq.dist <= track.shortcut.halfWidth + 0.65 && scq.t > 0.01 && scq.t < 0.99;
    if (onSc && !kart.wasOnShortcut && scq.t < 0.55) {
      kart.shortcutsTaken += 1;
    }
    kart.wasOnShortcut = kart.onShortcut;
    kart.onShortcut = onSc;

    const mq = track.closestMain(kart.x, kart.z, kart.s);
    const offRoad = !onSc && Math.abs(mq.lateral) > mq.sample.halfWidth + 1.05;
    kart.lastOffroad = offRoad;

    // Acceleration & top speed with boost/overdrive/off-road modifiers.
    let targetTop = MAX_BASE_SPEED;
    if (kart.overdriveTimer > 0) targetTop += 15.5;
    else if (kart.boostTimer > 0) targetTop += kart.boostPower;
    else if (offRoad) targetTop *= 0.64;

    if (input.throttle > 0) {
      const accel = (kart.boostTimer > 0 || kart.overdriveTimer > 0) ? 48 : 28;
      kart.speed += (targetTop - kart.speed) * Math.min(1, dt * (accel / 18));
    } else if (input.brake > 0) {
      kart.speed -= 34 * dt;
      if (kart.speed < -12) kart.speed = -12;
    } else {
      kart.speed *= Math.pow(0.45, dt);
    }

    // Responsive steering with authentic drift slip angle!
    const speedFactor = Math.min(1, Math.abs(kart.speed) / 14);
    if (kart.drifting) {
      const steerMod = input.steer * kart.driftDir; // +1 into turn, -1 countersteer
      const rate = (1.32 + steerMod * 0.62) * kart.driftDir;
      kart.yaw -= rate * dt * speedFactor;
    } else {
      const turnRate = 1.92 * speedFactor * (kart.speed >= 0 ? 1 : -1);
      kart.yaw -= input.steer * turnRate * dt;
    }
    kart.steerVisual += (input.steer - kart.steerVisual) * Math.min(1, dt * 12);
    const targetRoll = kart.drifting ? kart.driftDir * 0.14 : input.steer * 0.06;
    kart.bodyRoll += (targetRoll - kart.bodyRoll) * Math.min(1, dt * 10);
    kart.bodyPitch += ((kart.boostTimer > 0 ? -0.055 : 0) - kart.bodyPitch) * Math.min(1, dt * 8);

    // Slipstream / draft detection when trailing closely behind another kart!
    let drafting = false;
    const fx = Math.sin(kart.yaw), fz = Math.cos(kart.yaw);
    if (kart.speed > 24 && !kart.finished) {
      for (const other of allKarts) {
        if (other.id === kart.id) continue;
        const dx = other.x - kart.x, dz = other.z - kart.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 3.8 && dist < 21) {
          const dot = (dx * fx + dz * fz) / dist;
          if (dot > 0.89) { drafting = true; break; }
        }
      }
    }
    kart.slipstreaming = drafting;
    if (drafting) {
      kart.slipstreamCharge += dt;
      if (kart.slipstreamCharge > 1.35) {
        applyBoost(kart, 0.9, 11.5, audio, true);
        kart.slipstreamCharge = 0;
        if (fxCallback) fxCallback('slipstream', kart);
      }
    } else {
      kart.slipstreamCharge = Math.max(0, kart.slipstreamCharge - dt * 1.4);
    }

    // Integrate horizontal motion.
    kart.x += fx * kart.speed * dt;
    kart.z += fz * kart.speed * dt;

    // Gentle soft barrier clamp keeping racers inside scenic corridor.
    const postSc = track.closestShortcut(kart.x, kart.z);
    if (onSc) {
      const lim = track.shortcut.halfWidth - 0.55;
      if (Math.abs(postSc.lateral) > lim && postSc.t > 0.08 && postSc.t < 0.92) {
        const push = (postSc.lateral > 0 ? 1 : -1) * lim;
        kart.x = postSc.sample.x + postSc.sample.rightX * push;
        kart.z = postSc.sample.z + postSc.sample.rightZ * push;
      }
      kart.y += (postSc.sample.y - kart.y) * Math.min(1, dt * 18);
    } else {
      const postMain = track.closestMain(kart.x, kart.z, kart.s);
      const maxLat = postMain.sample.halfWidth + 4.8;
      if (Math.abs(postMain.lateral) > maxLat) {
        const push = (postMain.lateral > 0 ? 1 : -1) * maxLat;
        kart.x = postMain.sample.x + postMain.sample.rightX * push;
        kart.z = postMain.sample.z + postMain.sample.rightZ * push;
        kart.speed *= 0.94;
      }
      const bankLift = Math.sin(postMain.sample.bank) * Math.max(-postMain.sample.halfWidth, Math.min(postMain.sample.halfWidth, postMain.lateral)) * 0.45;
      const groundY = postMain.sample.y + bankLift;
      kart.y += (groundY - kart.y) * Math.min(1, dt * 18);
    }

    // Check boost pads on main track & flush shortcut decks.
    if (kart.padCooldown <= 0) {
      for (const pad of track.boostPads) {
        if (Math.hypot(kart.x - pad.x, kart.z - pad.z) < pad.width * 0.85) {
          applyBoost(kart, pad.shortcut ? 1.15 : 0.95, pad.shortcut ? 15.5 : 13.0, audio, true);
          kart.padCooldown = 0.7;
          if (fxCallback) fxCallback('boostPad', kart);
          break;
        }
      }
    }

    // Update lap & checkpoint progress cleanly across loop wrap.
    const prevS = kart.s;
    const updated = track.closestMain(kart.x, kart.z, kart.s);
    kart.s = updated.sample.s;
    const frac = kart.s / track.totalLength;
    if (frac > 0.25 && frac < 0.45 && kart.maxCheckpoint === 0) kart.maxCheckpoint = 1;
    if (frac > 0.50 && frac < 0.72 && kart.maxCheckpoint === 1) kart.maxCheckpoint = 2;
    if (frac > 0.75 && frac < 0.95 && kart.maxCheckpoint === 2) kart.maxCheckpoint = 3;

    if (prevS > track.totalLength * 0.82 && kart.s < track.totalLength * 0.18 && kart.maxCheckpoint >= 2) {
      kart.lap += 1;
      kart.maxCheckpoint = 0;
      if (kart.lap > track.laps && !kart.finished) {
        kart.finished = true;
        kart.finishS = kart.s;
        if (fxCallback) fxCallback('finish', kart);
      } else if (audio && kart.isPlayer) {
        audio.playLap(kart.lap === track.laps);
      }
    }
    // Monotonic progress value for accurate 1st..8th standings.
    const adjS = (kart.maxCheckpoint === 0 && kart.s > track.totalLength * 0.78) ? (kart.s - track.totalLength) : kart.s;
    kart.progress = (kart.lap - 1) * track.totalLength + adjS;
  }

  kart.wheelSpin += kart.speed * dt * 2.1;

  // Record smooth continuous quad-ribbon drift skid points.
  if (kart.drifting && kart.hopY < 0.08) {
    const yawVis = kart.yaw - kart.driftDir * 0.34;
    const rx = -Math.cos(yawVis), rz = Math.sin(yawVis);
    const fx = Math.sin(yawVis), fz = Math.cos(yawVis);
    const bx = kart.x - fx * 0.92, bz = kart.z - fz * 0.92;
    kart.skidL.push([bx - rx * 0.82, kart.y + 0.035, bz - rz * 0.82]);
    kart.skidR.push([bx + rx * 0.82, kart.y + 0.035, bz + rz * 0.82]);
    if (kart.skidL.length > 52) kart.skidL.shift();
    if (kart.skidR.length > 52) kart.skidR.shift();
  } else if (kart.skidL.length > 0 && kart.speed > 5) {
    // Gradually retire old skid tails after drift finishes.
    if (Math.random() < 0.25) { kart.skidL.shift(); kart.skidR.shift(); }
  }
}

export function resolveKartCollisions(karts) {
  for (let i = 0; i < karts.length; i++) {
    for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i], b = karts[j];
      const dx = b.x - a.x, dz = b.z - a.z;
      const dist = Math.hypot(dx, dz);
      const minD = 2.05;
      if (dist > 0.01 && dist < minD) {
        const push = (minD - dist) * 0.5;
        const nx = dx / dist, nz = dz / dist;
        a.x -= nx * push; a.z -= nz * push;
        b.x += nx * push; b.z += nz * push;
      }
    }
  }
}

export function kmhFromSpeed(kart) {
  return Math.round(Math.max(0, kart.speed) * 4.82);
}
