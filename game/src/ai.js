// Eight distinct color-coded racers & competitive apex/drift/shortcut AI controller.

export const RACERS = [
  { name: 'Vega', color: '#E63946', accent: '#FFD166', num: '01' },
  { name: 'Kora', color: '#2563EB', accent: '#E0F2FE', num: '02' },
  { name: 'Bram', color: '#F59E0B', accent: '#FFF3C4', num: '03' },
  { name: 'Nyx', color: '#8B5CF6', accent: '#F5D0FE', num: '04' },
  { name: 'Taro', color: '#10B981', accent: '#FEF08A', num: '05' },
  { name: 'Sora', color: '#F43F5E', accent: '#FCE7F3', num: '06' },
  { name: 'Lio', color: '#06B6D4', accent: '#CFFAFE', num: '07' },
  { name: 'Mina', color: '#F97316', accent: '#FFEDD5', num: '08' },
];

export function computeAiInput(kart, track, playerKart, dt, allowItems = true) {
  if (kart.finished) return { throttle: 0.4, brake: 0, steer: 0, drift: false, hop: false, useItem: false };

  const sc = track.shortcut;
  const inShortcutWindow = kart.aiUseShortcut && kart.s > sc.sStart - 16 && kart.s < sc.sEnd - 8;

  let tx, tz;
  if (inShortcutWindow) {
    const q = track.closestShortcut(kart.x, kart.z);
    const nextIdx = Math.min(sc.pts.length - 1, q.index + 3);
    tx = sc.pts[nextIdx].x;
    tz = sc.pts[nextIdx].z;
  } else {
    const lookS = kart.s + 17 + Math.min(10, kart.speed * 0.16);
    const sp = track.sampleAt(lookS);
    // Hug corner inside apex smoothly!
    const apexBias = Math.max(-sp.halfWidth * 0.62, Math.min(sp.halfWidth * 0.62, sp.bank * 44));
    const laneOffset = apexBias + Math.sin(kart.id * 1.9 + kart.lap * 0.8) * 1.8;
    tx = sp.x + sp.rightX * laneOffset;
    tz = sp.z + sp.rightZ * laneOffset;
  }

  const dx = tx - kart.x, dz = tz - kart.z;
  const desiredYaw = Math.atan2(dx, dz);
  let err = desiredYaw - kart.yaw;
  while (err > Math.PI) err -= Math.PI * 2;
  while (err < -Math.PI) err += Math.PI * 2;

  // Match sign convention: steer > 0 turns RIGHT (-yaw).
  const steer = Math.max(-1, Math.min(1, -err * 2.15));
  const sharpTurn = Math.abs(err) > 0.36;
  const drift = sharpTurn && kart.speed > 28 && !inShortcutWindow;
  const hop = drift && !kart.drifting;

  // Gentle rubber-banding keeps packs exciting & visually close.
  const gap = kart.progress - playerKart.progress;
  let throttle = 1.0;
  if (gap > 65) throttle = 0.82;
  else if (gap < -45) throttle = 1.08;

  let useItem = false;
  if (allowItems && kart.heldItem) {
    kart.aiNextItemDelay -= dt;
    if (kart.aiNextItemDelay <= 0) {
      useItem = true;
      kart.aiNextItemDelay = 2.4 + (kart.id % 3) * 0.8;
    }
  }
  return { throttle, brake: 0, steer, drift, hop, useItem };
}
