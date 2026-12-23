// Three handcrafted storybook circuits with Catmull-Rom 3D splines, elevation,
// banking, flush diverging shortcut decks, and scenery layout.

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

function smoothstep(e0, e1, x) {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

function sampleRing(samples, totalLength, s) {
  let w = s % totalLength;
  if (w < 0) w += totalLength;
  const n = samples.length;
  const i0 = Math.floor((w / totalLength) * n) % n;
  const i1 = (i0 + 1) % n;
  const a = samples[i0], b = samples[i1];
  let ds = b.s - a.s; if (ds <= 0) ds += totalLength;
  let loc = w - a.s; if (loc < 0) loc += totalLength;
  const t = ds > 0 ? Math.max(0, Math.min(1, loc / ds)) : 0;
  let fx = a.fwdX + (b.fwdX - a.fwdX) * t, fy = a.fwdY + (b.fwdY - a.fwdY) * t, fz = a.fwdZ + (b.fwdZ - a.fwdZ) * t;
  const fl = Math.hypot(fx, fy, fz) || 1; fx /= fl; fy /= fl; fz /= fl;
  const hl = Math.hypot(fx, fz) || 1;
  return {
    s: w, x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t,
    fwdX: fx, fwdY: fy, fwdZ: fz, rightX: -fz / hl, rightZ: fx / hl,
    bank: a.bank + (b.bank - a.bank) * t, halfWidth: a.halfWidth + (b.halfWidth - a.halfWidth) * t,
  };
}

function buildClosedSamples(controlPts, sampleCount, halfWidth) {
  const n = controlPts.length, raw = [];
  for (let i = 0; i < sampleCount; i++) {
    const u = (i / sampleCount) * n, idx = Math.floor(u) % n, t = u - Math.floor(u);
    const p0 = controlPts[(idx - 1 + n) % n], p1 = controlPts[idx], p2 = controlPts[(idx + 1) % n], p3 = controlPts[(idx + 2) % n];
    raw.push({ x: catmullRom(p0[0], p1[0], p2[0], p3[0], t), y: catmullRom(p0[1], p1[1], p2[1], p3[1], t), z: catmullRom(p0[2], p1[2], p2[2], p3[2], t) });
  }
  const cum = [0];
  for (let i = 1; i <= sampleCount; i++) {
    const a = raw[i - 1], b = raw[i % sampleCount];
    cum.push(cum[i - 1] + Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z));
  }
  const samples = raw.map((cur, i) => {
    const prev = raw[(i - 1 + sampleCount) % sampleCount], next = raw[(i + 1) % sampleCount];
    let fx = next.x - prev.x, fy = next.y - prev.y, fz = next.z - prev.z;
    const fl = Math.hypot(fx, fy, fz) || 1; fx /= fl; fy /= fl; fz /= fl;
    const hl = Math.hypot(fx, fz) || 1;
    const f1x = cur.x - prev.x, f1z = cur.z - prev.z, f2x = next.x - cur.x, f2z = next.z - cur.z;
    const curv = (f1x * f2z - f1z * f2x) / Math.max(0.1, Math.hypot(f1x, f1z) * Math.hypot(f2x, f2z));
    return { s: cum[i], x: cur.x, y: cur.y, z: cur.z, fwdX: fx, fwdY: fy, fwdZ: fz, rightX: -fz / hl, rightZ: fx / hl, bank: Math.max(-0.1, Math.min(0.1, curv * 0.7)), halfWidth };
  });
  const bs = samples.map((_, i) => { let a = 0; for (let k = -4; k <= 4; k++) a += samples[(i + k + sampleCount) % sampleCount].bank; return a / 9; });
  samples.forEach((s, i) => { s.bank = bs[i]; });
  return { samples, totalLength: cum[sampleCount] };
}

function buildShortcutBranch(mainSamples, totalLength, cfg) {
  const n = cfg.segments ?? 38, pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, s = cfg.sStart + (cfg.sEnd - cfg.sStart) * t;
    const m = sampleRing(mainSamples, totalLength, s);
    const off = cfg.side * (m.halfWidth * 0.70 + cfg.bulge * Math.sin(t * Math.PI) ** 1.12);
    pts.push({ t, s, x: m.x + m.rightX * off, y: m.y + Math.sin(t * Math.PI) * (cfg.archLift ?? 0), z: m.z + m.rightZ * off, halfWidth: cfg.halfWidth });
  }
  let len = 0;
  for (let i = 0; i < pts.length; i++) {
    if (i > 0) len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y, pts[i].z - pts[i - 1].z);
    pts[i].dist = len;
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    let fx = b.x - a.x, fy = b.y - a.y, fz = b.z - a.z;
    const fl = Math.hypot(fx, fy, fz) || 1; fx /= fl; fy /= fl; fz /= fl;
    const hl = Math.hypot(fx, fz) || 1;
    pts[i].fwdX = fx; pts[i].fwdY = fy; pts[i].fwdZ = fz; pts[i].rightX = -fz / hl; pts[i].rightZ = fx / hl;
  }
  return { ...cfg, pts, length: len };
}

function finalizeTrack(def) {
  const { samples, totalLength } = buildClosedSamples(def.controlPts, 320, def.halfWidth);
  const shortcut = buildShortcutBranch(samples, totalLength, def.shortcutCfg);
  const sampleAt = (s) => sampleRing(samples, totalLength, s);

  const grid = new Map(), CELL = 26;
  const add = (x, y, z, hw, sc) => {
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      const k = `${cx + dx},${cz + dz}`;
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k).push([x, y, z, hw, sc]);
    }
  };
  for (let i = 0; i < samples.length; i += 2) add(samples[i].x, samples[i].y, samples[i].z, samples[i].halfWidth, 0);
  for (const p of shortcut.pts) add(p.x, p.y, p.z, p.halfWidth, 1);

  const terrainHeight = (x, z) => {
    const r = Math.hypot(x - 62, z - 8);
    const wave = Math.sin(x * 0.017 + def.seed) * Math.cos(z * 0.015 - def.seed * 0.5) + Math.sin((x + z) * 0.028 + def.seed) * 0.4;
    let h = def.baseTerrainY + wave * def.hillAmp;
    if (r > def.outerRimRadius) h += smoothstep(def.outerRimRadius, def.outerRimRadius + 125, r) * def.mountainHeight;
    if (def.waterY !== null && def.waterRadius > 0) {
      const wd = Math.hypot(x - def.waterCenter[0], z - def.waterCenter[1]);
      if (wd < def.waterRadius) {
        const basin = smoothstep(def.waterRadius, def.waterRadius - 24, wd);
        h = h * (1 - basin) + (def.waterY - 2.6) * basin;
      }
    }
    const near = grid.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`);
    if (near) {
      let best = Infinity, ry = h, hw = 9, isSc = 0;
      for (const p of near) {
        const d = Math.hypot(x - p[0], z - p[2]);
        if (d < best) { best = d; ry = p[1]; hw = p[3]; isSc = p[4]; }
      }
      const carve = isSc ? (def.shortcutCfg.carveDepth ?? 2.4) : 1.3;
      const flat = hw + (isSc ? 3.2 : 4.8), out = flat + 18;
      if (best < out) {
        const t = smoothstep(flat, out, best);
        h = Math.min(h, ry - carve) * (1 - t) + h * t;
      }
    }
    return h;
  };

  const closestMain = (x, z, hintS = null) => {
    const n = samples.length;
    let bi = 0, bd = Infinity;
    if (hintS !== null) {
      const c = Math.floor((((hintS % totalLength) + totalLength) % totalLength) / totalLength * n);
      for (let k = -26; k <= 26; k++) {
        const idx = (c + k + n) % n, p = samples[idx];
        const d2 = (x - p.x) ** 2 + (z - p.z) ** 2;
        if (d2 < bd) { bd = d2; bi = idx; }
      }
    }
    if (bd > 900 || hintS === null) for (let i = 0; i < n; i++) {
      const d2 = (x - samples[i].x) ** 2 + (z - samples[i].z) ** 2;
      if (d2 < bd) { bd = d2; bi = i; }
    }
    const sp = samples[bi];
    return { sample: sp, index: bi, dist: Math.sqrt(bd), lateral: (x - sp.x) * sp.rightX + (z - sp.z) * sp.rightZ };
  };

  const closestShortcut = (x, z) => {
    let bi = 0, bd = Infinity;
    for (let i = 0; i < shortcut.pts.length; i++) {
      const p = shortcut.pts[i], d2 = (x - p.x) ** 2 + (z - p.z) ** 2;
      if (d2 < bd) { bd = d2; bi = i; }
    }
    const sp = shortcut.pts[bi];
    return { sample: sp, index: bi, dist: Math.sqrt(bd), lateral: (x - sp.x) * sp.rightX + (z - sp.z) * sp.rightZ, t: sp.t };
  };

  const boostPads = def.mainPadFracs.map((f) => {
    const sp = sampleAt(f * totalLength);
    return { x: sp.x + sp.rightX * (def.padSide ?? 0), y: sp.y + 0.04, z: sp.z + sp.rightZ * (def.padSide ?? 0), fwdX: sp.fwdX, fwdY: sp.fwdY, fwdZ: sp.fwdZ, rightX: sp.rightX, rightZ: sp.rightZ, width: 4.4, length: 7.4, shortcut: false };
  });
  for (const tp of [0.22, 0.50, 0.78]) {
    const sp = shortcut.pts[Math.floor(tp * (shortcut.pts.length - 1))];
    boostPads.push({ x: sp.x, y: sp.y + 0.045, z: sp.z, fwdX: sp.fwdX, fwdY: sp.fwdY, fwdZ: sp.fwdZ, rightX: sp.rightX, rightZ: sp.rightZ, width: 3.8, length: 6.4, shortcut: true });
  }

  const itemRows = [];
  for (const row of def.itemRowFracs) {
    const sp = sampleAt(row.frac * totalLength);
    for (const off of row.offsets) itemRows.push({ x: sp.x + sp.rightX * off, y: sp.y + 1.25, z: sp.z + sp.rightZ * off, s: sp.s, shortcut: false });
  }
  const sm = shortcut.pts[Math.floor(shortcut.pts.length * 0.36)];
  itemRows.push({ x: sm.x, y: sm.y + 1.25, z: sm.z, s: sm.s, shortcut: true });

  return { ...def, samples, totalLength, shortcut, sampleAt, terrainHeight, closestMain, closestShortcut, boostPads, itemRows, props: def.buildProps({ sampleAt, shortcut, terrainHeight, totalLength }) };
}

export function buildWindmillMeadow() {
  return finalizeTrack({
    id: 0, key: 'windmill', name: 'Windmill Meadow', subtitle: 'Alpine Valley · Mill-Race Shortcut',
    gantryTitle: 'COPPERWIND GRAND PRIX', theme: 'meadow', laps: 3, halfWidth: 9.2, seed: 1.2,
    baseTerrainY: 0.2, hillAmp: 6.2, outerRimRadius: 196, mountainHeight: 28,
    waterY: -1.4, waterRadius: 52, waterCenter: [76, 12],
    skyTop: [0.06, 0.30, 0.78], skyMid: [0.18, 0.54, 0.94], skyHorizon: [0.58, 0.80, 0.97],
    fogColor: [0.56, 0.78, 0.96], fogDensity: 0.0019,
    sunDir: [0.56, 0.58, 0.59], sunColor: [1.0, 0.94, 0.78],
    ambientSky: [0.44, 0.60, 0.82], ambientGround: [0.22, 0.38, 0.18],
    curbA: [0.88, 0.16, 0.18], curbB: [0.97, 0.95, 0.90], roadTint: [0.88, 0.90, 0.94],
    terrainLow: [0.20, 0.58, 0.20], terrainHigh: [0.44, 0.78, 0.26],
    mountainColor: [0.44, 0.54, 0.68], snowColor: [0.95, 0.97, 1.0],
    shortcutDeck: 'cobble', shortcutRoof: 'coveredBridge', waterColor: [0.10, 0.44, 0.82], isNight: false,
    controlPts: [[0,1.2,-32],[0,1.2,42],[16,2.0,108],[66,3.4,136],[122,4.0,114],[148,3.4,54],[138,2.0,-16],[118,1.5,-78],[76,1.6,-118],[22,1.4,-108],[-4,1.2,-74]],
    shortcutCfg: { name: 'Mill-Race Covered Bridge', sStart: 92, sEnd: 235, side: 1, bulge: 26, halfWidth: 4.5, archLift: 0.35, carveDepth: 2.3, segments: 38 },
    mainPadFracs: [0.06, 0.46, 0.76], padSide: -1.8,
    itemRowFracs: [{ frac: 0.13, offsets: [-4.6,0,4.6] }, { frac: 0.39, offsets: [-4.4,0,4.4] }, { frac: 0.66, offsets: [-4.4,0,4.4] }, { frac: 0.89, offsets: [-3.8,0,3.8] }],
    buildProps({ sampleAt, shortcut, terrainHeight, totalLength }) {
      const props = [];
      for (const w of [{ s: 56, side: -1, dist: 24, sc: 1.35 }, { s: 122, side: -1, dist: 28, sc: 1.55 }, { s: 192, side: 1, dist: 34, sc: 1.35 }, { s: 335, side: 1, dist: 30, sc: 1.3 }, { s: 520, side: -1, dist: 32, sc: 1.4 }]) {
        const sp = sampleAt(w.s), x = sp.x + sp.rightX * w.side * w.dist, z = sp.z + sp.rightZ * w.side * w.dist;
        props.push({ type: 'windmill', x, y: terrainHeight(x, z), z, yaw: Math.atan2(-sp.rightX * w.side, -sp.rightZ * w.side), scale: w.sc });
      }
      for (const c of [{ s: 28, side: -1, d: 21 }, { s: 94, side: -1, d: 24 }, { s: 262, side: -1, d: 23 }, { s: 380, side: -1, d: 24 }, { s: 455, side: 1, d: 23 }, { s: 615, side: -1, d: 22 }]) {
        const sp = sampleAt(c.s), x = sp.x + sp.rightX * c.side * c.d, z = sp.z + sp.rightZ * c.side * c.d;
        props.push({ type: 'chalet', x, y: terrainHeight(x, z), z, yaw: Math.atan2(-sp.rightX * c.side, -sp.rightZ * c.side), scale: 1.15 });
      }
      for (const side of [-1, 1]) {
        const sp = sampleAt(totalLength - 10), x = sp.x + sp.rightX * side * 17.5, z = sp.z + sp.rightZ * side * 17.5;
        props.push({ type: 'grandstand', x, y: sp.y - 0.1, z, yaw: Math.atan2(-sp.rightX * side, -sp.rightZ * side), scale: 1 });
      }
      for (let i = 0; i < 96; i++) {
        const s = (i / 96) * totalLength, sp = sampleAt(s), side = i % 2 === 0 ? -1 : 1, dist = 16.5 + ((i * 37) % 34);
        const x = sp.x + sp.rightX * side * dist, z = sp.z + sp.rightZ * side * dist;
        if (shortcut.pts.some((p) => Math.hypot(x - p.x, z - p.z) < 12) || Math.hypot(x - 76, z - 12) < 42) continue;
        if ((s > totalLength - 36 || s < 32) && dist < 24) continue;
        props.push({ type: 'tree', variant: i % 3 === 0 ? 'cypress' : 'oak', x, y: terrainHeight(x, z), z, yaw: i * 1.7, scale: 0.92 + ((i * 19) % 7) * 0.11 });
      }
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 2 + 0.1, r = 278 + (i % 3) * 34;
        props.push({ type: 'peak', x: Math.cos(a) * r + 60, y: -4, z: Math.sin(a) * r + 8, yaw: a, scale: 1.05 + (i % 4) * 0.28 });
      }
      return props;
    },
  });
}

export function buildAmberMaplePass() {
  return finalizeTrack({
    id: 1, key: 'maple', name: 'Amber Maple Pass', subtitle: 'Golden Canyon · Timber-Trestle Shortcut',
    gantryTitle: 'AMBER MAPLE PASS', theme: 'maple', laps: 3, halfWidth: 8.8, seed: 3.7,
    baseTerrainY: 1.0, hillAmp: 6.4, outerRimRadius: 196, mountainHeight: 28,
    waterY: -3.2, waterRadius: 0, waterCenter: [0, 0],
    skyTop: [0.12, 0.24, 0.58], skyMid: [0.80, 0.40, 0.20], skyHorizon: [0.98, 0.68, 0.34],
    fogColor: [0.86, 0.58, 0.34], fogDensity: 0.0020,
    sunDir: [0.70, 0.38, 0.60], sunColor: [1.0, 0.84, 0.48],
    ambientSky: [0.62, 0.50, 0.46], ambientGround: [0.32, 0.18, 0.10],
    curbA: [0.96, 0.70, 0.14], curbB: [0.97, 0.94, 0.86], roadTint: [0.78, 0.78, 0.82],
    terrainLow: [0.44, 0.26, 0.13], terrainHigh: [0.78, 0.42, 0.16],
    mountainColor: [0.54, 0.30, 0.22], snowColor: [0.94, 0.76, 0.50],
    shortcutDeck: 'timber', shortcutRoof: 'trestle', waterColor: [0.22, 0.38, 0.54], isNight: false,
    controlPts: [[0,3.0,-34],[0,3.2,42],[22,5.0,108],[76,6.6,128],[134,5.8,92],[122,4.2,24],[146,3.4,-42],[114,2.8,-104],[54,2.4,-120],[2,2.6,-86]],
    shortcutCfg: { name: 'Sawdust Timber-Trestle', sStart: 105, sEnd: 268, side: 1, bulge: 27, halfWidth: 4.3, archLift: 0.25, carveDepth: 5.8, segments: 40 },
    mainPadFracs: [0.05, 0.42, 0.74], padSide: -1.4,
    itemRowFracs: [{ frac: 0.12, offsets: [-4.2,0,4.2] }, { frac: 0.36, offsets: [-4.2,0,4.2] }, { frac: 0.62, offsets: [-4.0,0,4.0] }, { frac: 0.86, offsets: [-3.8,0,3.8] }],
    buildProps({ sampleAt, shortcut, terrainHeight, totalLength }) {
      const props = [];
      for (const s of [286, 520]) {
        const a = sampleAt(s);
        props.push({ type: 'stoneArch', x: a.x, y: a.y, z: a.z, yaw: Math.atan2(a.fwdX, a.fwdZ), scale: 1 });
      }
      for (let i = 0; i < 136; i++) {
        const s = (i / 136) * totalLength, sp = sampleAt(s), side = i % 2 === 0 ? -1 : 1, dist = 14.5 + ((i * 29) % 32);
        const x = sp.x + sp.rightX * side * dist, z = sp.z + sp.rightZ * side * dist;
        if (shortcut.pts.some((p) => Math.hypot(x - p.x, z - p.z) < 10.5)) continue;
        if ((s > totalLength - 32 || s < 28) && dist < 21) continue;
        props.push({ type: 'tree', variant: ['mapleRed','mapleGold','mapleAmber'][i % 3], x, y: terrainHeight(x, z), z, yaw: i * 2.1, scale: 1.0 + ((i * 13) % 7) * 0.14 });
      }
      for (let i = 0; i < 20; i++) {
        const sp = sampleAt((i / 20) * totalLength), side = i % 2 === 0 ? -1 : 1;
        props.push({ type: 'lamp', x: sp.x + sp.rightX * side * (sp.halfWidth + 2.6), y: sp.y, z: sp.z + sp.rightZ * side * (sp.halfWidth + 2.6), yaw: 0, scale: 0.9 });
      }
      for (const side of [-1, 1]) {
        const sp = sampleAt(totalLength - 8);
        props.push({ type: 'grandstand', x: sp.x + sp.rightX * side * 16.5, y: sp.y - 0.1, z: sp.z + sp.rightZ * side * 16.5, yaw: Math.atan2(-sp.rightX * side, -sp.rightZ * side), scale: 1 });
      }
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2, r = 278 + (i % 3) * 32;
        props.push({ type: 'peak', x: Math.cos(a) * r + 62, y: -4, z: Math.sin(a) * r, yaw: a, scale: 1.0 + (i % 3) * 0.25 });
      }
      return props;
    },
  });
}

export function buildStarlightClocktower() {
  return finalizeTrack({
    id: 2, key: 'clocktower', name: 'Starlight Clocktower', subtitle: 'Night Festival · Lantern Viaduct',
    gantryTitle: 'STARLIGHT CLOCKTOWER', theme: 'night', laps: 3, halfWidth: 9.0, seed: 6.1,
    baseTerrainY: 0.4, hillAmp: 4.0, outerRimRadius: 196, mountainHeight: 24,
    waterY: -1.1, waterRadius: 88, waterCenter: [76, 12],
    skyTop: [0.04, 0.05, 0.19], skyMid: [0.10, 0.13, 0.36], skyHorizon: [0.46, 0.26, 0.50],
    fogColor: [0.13, 0.14, 0.32], fogDensity: 0.0022,
    sunDir: [0.35, 0.58, 0.74], sunColor: [0.98, 0.88, 0.68],
    ambientSky: [0.32, 0.38, 0.68], ambientGround: [0.18, 0.14, 0.24],
    curbA: [0.96, 0.74, 0.20], curbB: [0.14, 0.20, 0.46], roadTint: [0.72, 0.75, 0.88],
    terrainLow: [0.12, 0.15, 0.28], terrainHigh: [0.22, 0.23, 0.40],
    mountainColor: [0.15, 0.18, 0.34], snowColor: [0.52, 0.56, 0.78],
    shortcutDeck: 'cobble', shortcutRoof: 'lanternViaduct', waterColor: [0.05, 0.13, 0.34], isNight: true,
    controlPts: [[0,1.5,-36],[0,1.5,42],[16,2.2,108],[72,2.8,134],[132,3.0,104],[152,2.2,38],[142,1.8,-32],[104,1.6,-98],[42,1.5,-118],[-2,1.5,-80]],
    shortcutCfg: { name: 'Lantern Viaduct', sStart: 108, sEnd: 248, side: 1, bulge: 25, halfWidth: 4.4, archLift: 0.4, carveDepth: 3.4, segments: 38 },
    mainPadFracs: [0.06, 0.44, 0.78], padSide: 0,
    itemRowFracs: [{ frac: 0.14, offsets: [-4.4,0,4.4] }, { frac: 0.40, offsets: [-4.4,0,4.4] }, { frac: 0.68, offsets: [-4.2,0,4.2] }, { frac: 0.89, offsets: [-4.0,0,4.0] }],
    buildProps({ sampleAt, terrainHeight, totalLength }) {
      const props = [], sf = sampleAt(0);
      props.push({ type: 'clocktower', x: sf.x - sf.rightX * 22 + sf.fwdX * 56, y: -0.2, z: sf.z - sf.rightZ * 22 + sf.fwdZ * 56, yaw: Math.PI, scale: 1.08 });
      props.push({ type: 'clocktower', x: 68, y: -0.2, z: 18, yaw: 0.8, scale: 0.82 });
      for (let i = 0; i < 32; i++) {
        const sp = sampleAt((i / 32) * totalLength), side = i % 2 === 0 ? -1 : 1;
        props.push({ type: 'lamp', x: sp.x + sp.rightX * side * (sp.halfWidth + 2.4), y: sp.y, z: sp.z + sp.rightZ * side * (sp.halfWidth + 2.4), yaw: 0, scale: 1.05 });
      }
      for (const s of [totalLength - 22, 18, 42, 68]) {
        const sp = sampleAt(s);
        props.push({ type: 'fairySpan', x: sp.x, y: sp.y, z: sp.z, yaw: Math.atan2(sp.fwdX, sp.fwdZ), width: sp.halfWidth * 2 + 4.4 });
      }
      for (const side of [-1, 1]) {
        const sp = sampleAt(totalLength - 9);
        props.push({ type: 'grandstand', x: sp.x + sp.rightX * side * 17.5, y: sp.y - 0.1, z: sp.z + sp.rightZ * side * 17.5, yaw: Math.atan2(-sp.rightX * side, -sp.rightZ * side), scale: 1 });
      }
      for (let i = 0; i < 42; i++) {
        const sp = sampleAt((i / 42) * totalLength);
        const x = sp.x - sp.rightX * (22 + (i % 4) * 11), z = sp.z - sp.rightZ * (22 + (i % 4) * 11);
        if (Math.hypot(x - 76, z - 12) < 92) continue;
        props.push({ type: 'tree', variant: 'cypress', x, y: terrainHeight(x, z), z, yaw: i * 1.4, scale: 1.0 + (i % 3) * 0.2 });
      }
      return props;
    },
  });
}

export function createAllTracks() {
  return [buildWindmillMeadow(), buildAmberMaplePass(), buildStarlightClocktower()];
}
