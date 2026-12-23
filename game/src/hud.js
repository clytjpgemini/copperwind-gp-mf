// Crisp 2D canvas arcade HUD: position badge, lap timer, glowing item slot,
// lock-on alert, 3D-matched minimap w/ dotted shortcut, speedometer & 3-tier drift bar.

import { ITEMS } from './items.js';
import { kmhFromSpeed } from './physics.js';

const ord = (n) => (n === 1 ? 'ST' : n === 2 ? 'ND' : n === 3 ? 'RD' : 'TH');
const fmt = (sec) => {
  const s = Math.max(0, sec);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}.${String(Math.floor((s - Math.floor(s)) * 100)).padStart(2, '0')}`;
};
const rr = (c, x, y, w, h, r) => { c.beginPath(); c.roundRect(x, y, w, h, r); };

export class HudRenderer {
  constructor(canvas) { this.canvas = canvas; this.ctx = canvas.getContext('2d'); }
  resize(w, h) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(w * dpr); this.canvas.height = Math.round(h * dpr);
    this.w = w; this.h = h; this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  render(state, player, karts, track, raceTime, cdVal, time) {
    const ctx = this.ctx, w = this.w || 1280, h = this.h || 720;
    ctx.clearRect(0, 0, w, h);
    if (state === 'title') return;

    const boosting = player.boostTimer > 0 || player.overdriveTimer > 0;
    const kmh = kmhFromSpeed(player);
    // Crisp radial edge speed streaks during boosts!
    if ((boosting || kmh > 224) && state === 'racing') {
      const inten = boosting ? 0.68 : Math.min(0.42, (kmh - 224) / 70);
      const cx = w * 0.5, cy = h * 0.5;
      ctx.save();
      for (let i = 0; i < 28; i++) {
        const ang = (i / 28) * Math.PI * 2 + Math.sin(time * 9 + i) * 0.03;
        const r0 = 335 + ((i * 53 + Math.floor(time * 36)) % 105), r1 = 790;
        const g = ctx.createLinearGradient(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0, cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1);
        g.addColorStop(0, 'rgba(255,255,255,0)');
        g.addColorStop(1, i % 3 === 0 ? `rgba(105,235,255,${inten})` : `rgba(255,235,165,${inten})`);
        ctx.strokeStyle = g; ctx.lineWidth = i % 4 === 0 ? 4 : 2.2;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0);
        ctx.lineTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Top-left Position, Lap & Timer card.
    ctx.save();
    rr(ctx, 20, 18, 224, 90, 16);
    ctx.fillStyle = 'rgba(10,17,36,0.80)'; ctx.fill();
    ctx.lineWidth = 2.6; ctx.strokeStyle = player.place === 1 ? '#ffd166' : 'rgba(244,204,118,0.75)'; ctx.stroke();
    ctx.fillStyle = player.place === 1 ? '#ffd166' : '#fff6de';
    ctx.font = '900 50px "Trebuchet MS",system-ui,sans-serif'; ctx.textBaseline = 'top';
    ctx.fillText(String(player.place), 34, 24);
    ctx.font = '900 22px "Trebuchet MS",system-ui,sans-serif'; ctx.fillStyle = '#f6c25b';
    ctx.fillText(ord(player.place), 68, 32);
    ctx.font = '800 13px "Trebuchet MS",system-ui,sans-serif'; ctx.fillStyle = 'rgba(220,234,255,0.86)';
    ctx.fillText(`/ ${karts.length}`, 69, 58);
    ctx.fillStyle = '#fff'; ctx.font = '900 20px "Trebuchet MS",system-ui,sans-serif';
    ctx.fillText(`LAP ${Math.min(track.laps, player.lap)}/${track.laps}`, 124, 30);
    ctx.font = '800 18px "Trebuchet MS",system-ui,sans-serif'; ctx.fillStyle = '#cfe2ff';
    ctx.fillText(fmt(raceTime), 124, 58);
    if (player.onShortcut && state === 'racing') {
      rr(ctx, 20, 114, 178, 26, 999);
      ctx.fillStyle = 'rgba(14,116,144,0.92)'; ctx.fill();
      ctx.strokeStyle = '#67e8f9'; ctx.lineWidth = 1.8; ctx.stroke();
      ctx.font = '900 11px "Trebuchet MS",system-ui,sans-serif'; ctx.fillStyle = '#f0fdfa'; ctx.textAlign = 'center';
      ctx.fillText('SHORTCUT BOOST!', 109, 121); ctx.textAlign = 'left';
    }
    ctx.restore();

    // Top-center held Item Slot (hidden cleanly on countdown & finish!).
    if (state === 'racing') {
      const ix = w * 0.5, iy = 58, itemDef = player.heldItem ? ITEMS[player.heldItem] : null;
      ctx.save();
      rr(ctx, ix - 96, 16, 192, 82, 16);
      ctx.fillStyle = itemDef ? 'rgba(14,24,52,0.90)' : 'rgba(10,17,36,0.68)'; ctx.fill();
      ctx.lineWidth = itemDef ? 3.4 : 2; ctx.strokeStyle = itemDef ? itemDef.color : 'rgba(244,204,118,0.48)'; ctx.stroke();
      if (itemDef) {
        const g = ctx.createRadialGradient(ix - 50, iy - 1, 4, ix - 50, iy - 1, 34);
        g.addColorStop(0, itemDef.color + 'cc'); g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(ix - 50, iy - 1, 34, 0, Math.PI * 2); ctx.fill();
        this._icon(ctx, player.heldItem, ix - 50, iy - 1, 20);
        ctx.fillStyle = '#fff9e6'; ctx.font = '900 13px "Trebuchet MS",system-ui,sans-serif';
        ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.fillText(itemDef.label, ix - 20, iy - 8);
        ctx.fillStyle = '#ffd166'; ctx.font = '800 11px "Trebuchet MS",system-ui,sans-serif';
        ctx.fillText('[E] USE ITEM', ix - 20, iy + 12);
      } else {
        ctx.fillStyle = 'rgba(210,224,250,0.72)'; ctx.font = '800 12px "Trebuchet MS",system-ui,sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('ITEM SLOT', ix, iy - 2);
      }
      ctx.restore();
    }

    // Pulsing LOCK-ON! threat warning.
    if (player.lockThreat > 0.05 && state === 'racing') {
      const pulse = 0.78 + Math.sin(time * 18) * 0.22;
      ctx.save();
      rr(ctx, w * 0.5 - 108, 108, 216, 36, 999);
      ctx.fillStyle = `rgba(215,28,38,${0.88 * pulse})`; ctx.fill();
      ctx.lineWidth = 2.6; ctx.strokeStyle = '#ffd166'; ctx.stroke();
      ctx.font = '900 17px "Trebuchet MS",system-ui,sans-serif'; ctx.fillStyle = '#fff8dc';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('⚠  LOCK-ON!', w * 0.5, 126);
      ctx.restore();
    }

    this._minimap(ctx, w - 188, 18, 168, 132, track, karts, player);

    // Countdown number framed cleanly below gantry crossbar.
    if (state === 'countdown' && cdVal > 0) {
      ctx.save();
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '900 124px "Trebuchet MS",system-ui,sans-serif';
      ctx.lineWidth = 14; ctx.strokeStyle = '#10182b';
      ctx.strokeText(String(Math.min(3, cdVal)), w * 0.5, h * 0.52);
      const g = ctx.createLinearGradient(0, h * 0.44, 0, h * 0.60);
      g.addColorStop(0, '#fff7cc'); g.addColorStop(1, '#ff5938');
      ctx.fillStyle = g; ctx.fillText(String(Math.min(3, cdVal)), w * 0.5, h * 0.52);
      ctx.restore();
    }

    // Finish hero ribbon.
    if (state === 'finished') {
      ctx.save();
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const title = player.place === 1 ? '1ST PLACE!' : `${player.place}${ord(player.place)} PLACE`;
      ctx.font = '900 74px "Trebuchet MS",system-ui,sans-serif';
      ctx.lineWidth = 12; ctx.strokeStyle = '#0d152a'; ctx.strokeText(title, w * 0.5, 76);
      const g = ctx.createLinearGradient(0, 38, 0, 112);
      g.addColorStop(0, '#fffad9'); g.addColorStop(0.55, '#ffd166'); g.addColorStop(1, '#f59e0b');
      ctx.fillStyle = g; ctx.fillText(title, w * 0.5, 76);
      ctx.font = '900 16px "Trebuchet MS",system-ui,sans-serif'; ctx.fillStyle = '#edf3ff';
      ctx.fillText(`${track.name.toUpperCase()}  ·  ${fmt(player.finishTime ?? raceTime)}`, w * 0.5, 122);
      ctx.restore();
    }

    // Bottom-right Speedometer & 3-tier Drift Charge / Boost Gauge.
    if (state !== 'finished') {
      const gx = w - 252, gy = h - 104;
      ctx.save();
      rr(ctx, gx, gy, 232, 86, 16);
      ctx.fillStyle = 'rgba(10,17,36,0.82)'; ctx.fill();
      ctx.lineWidth = 2.4; ctx.strokeStyle = boosting ? '#ffd166' : 'rgba(244,204,118,0.68)'; ctx.stroke();
      ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'right';
      ctx.font = '900 44px "Trebuchet MS",system-ui,sans-serif'; ctx.fillStyle = boosting ? '#ffe066' : '#f8fafc';
      ctx.fillText(String(kmh), gx + 126, gy + 46);
      ctx.textAlign = 'left'; ctx.font = '900 14px "Trebuchet MS",system-ui,sans-serif'; ctx.fillStyle = '#b9d4ff';
      ctx.fillText('KM/H', gx + 134, gy + 30);
      if (boosting || player.overdriveTimer > 0) {
        rr(ctx, gx + 132, gy + 35, 86, 20, 999);
        ctx.fillStyle = player.overdriveTimer > 0 ? '#fb7185' : '#f59e0b'; ctx.fill();
        ctx.font = '900 10.5px "Trebuchet MS",system-ui,sans-serif'; ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
        ctx.fillText(player.overdriveTimer > 0 ? 'OVERDRIVE!' : 'BOOST!', gx + 175, gy + 49);
      }
      const bx = gx + 16, by = gy + 61, bw = 200, bh = 13;
      rr(ctx, bx, by, bw, bh, 7); ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fill();
      const fill = boosting ? 1 : player.drifting ? Math.min(1, player.driftCharge / 2.2) : Math.min(1, player.slipstreamCharge / 1.35);
      if (fill > 0.01) {
        rr(ctx, bx, by, Math.max(10, bw * fill), bh, 7);
        ctx.fillStyle = boosting ? '#ffd166' : player.driftTier === 3 ? '#f43f8e' : player.driftTier === 2 ? '#f59e0b' : '#06b6d4';
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(10,17,36,0.86)'; ctx.lineWidth = 2;
      for (const f of [0.22, 0.50, 0.90]) { ctx.beginPath(); ctx.moveTo(bx + bw * f, by); ctx.lineTo(bx + bw * f, by + bh); ctx.stroke(); }
      ctx.restore();
    }
  }

  _icon(ctx, id, cx, cy, r) {
    ctx.save(); ctx.translate(cx, cy);
    if (id === 'seeker') {
      ctx.fillStyle = '#06b6d4'; ctx.beginPath(); ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3.2; ctx.beginPath(); ctx.ellipse(0, 0, r * 1.15, r * 0.42, -0.45, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(-4, -4, r * 0.25, 0, Math.PI * 2); ctx.fill();
    } else if (id === 'windburst' || id === 'overdrive') {
      ctx.fillStyle = id === 'overdrive' ? '#fb7185' : '#38bdf8'; ctx.strokeStyle = '#fff5b8'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(4, -r); ctx.lineTo(-9, 2); ctx.lineTo(-1, 2); ctx.lineTo(-5, r); ctx.lineTo(10, -3); ctx.lineTo(1, -3); ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (id === 'sap') {
      ctx.fillStyle = '#ffd000'; ctx.beginPath(); ctx.arc(0, 0, r * 0.98, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#4a1d06'; ctx.beginPath(); ctx.arc(0, 1, r * 0.68, 0, Math.PI * 2); ctx.fill();
    } else if (id === 'aegis') {
      ctx.fillStyle = '#67e8f9'; ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(0, -r); ctx.lineTo(r * 0.86, -r * 0.35); ctx.lineTo(r * 0.62, r * 0.82); ctx.lineTo(0, r); ctx.lineTo(-r * 0.62, r * 0.82); ctx.lineTo(-r * 0.86, -r * 0.35); ctx.closePath(); ctx.fill(); ctx.stroke();
    } else {
      ctx.strokeStyle = '#c084fc'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(0, 0, r * 0.85, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(0, 0, r * 0.45, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
  }

  _minimap(ctx, x, y, w, h, track, karts, player) {
    ctx.save();
    rr(ctx, x, y, w, h, 14);
    ctx.fillStyle = 'rgba(10,17,36,0.76)'; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(244,204,118,0.65)'; ctx.stroke();
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const p of track.samples) {
      if (p.x < minX) minX = p.x; if (p.x > maxX) maxX = p.x;
      if (p.z < minZ) minZ = p.z; if (p.z > maxZ) maxZ = p.z;
    }
    const sc = Math.min((w - 32) / Math.max(1, maxX - minX), (h - 32) / Math.max(1, maxZ - minZ));
    const cx = x + w * 0.5, cy = y + h * 0.5, mx = (minX + maxX) * 0.5, mz = (minZ + maxZ) * 0.5;
    const pt = (wx, wz) => [cx - (wx - mx) * sc, cy - (wz - mz) * sc];
    ctx.beginPath();
    track.samples.forEach((p, i) => { const [px, py] = pt(p.x, p.z); if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py); });
    ctx.closePath(); ctx.strokeStyle = 'rgba(226,236,255,0.78)'; ctx.lineWidth = 7; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.save(); ctx.setLineDash([4, 4]); ctx.beginPath();
    track.shortcut.pts.forEach((p, i) => { const [px, py] = pt(p.x, p.z); if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py); });
    ctx.strokeStyle = '#38e8ff'; ctx.lineWidth = 3.2; ctx.stroke(); ctx.restore();
    const [fx, fy] = pt(track.samples[0].x, track.samples[0].z);
    ctx.fillStyle = '#ffd166'; ctx.fillRect(fx - 5, fy - 2, 10, 4);
    for (const k of karts) {
      if (k.id === player.id) continue;
      const [kx, ky] = pt(k.x, k.z);
      ctx.fillStyle = k.racer.color; ctx.beginPath(); ctx.arc(kx, ky, 4.2, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 1.2; ctx.stroke();
    }
    const [px, py] = pt(player.x, player.z);
    ctx.fillStyle = player.racer.color; ctx.beginPath(); ctx.arc(px, py, 6.2, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.2; ctx.stroke();
    ctx.restore();
  }
}
