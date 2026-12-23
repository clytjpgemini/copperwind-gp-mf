// Smooth 3D chase camera, countdown/victory framing, and matrix math utilities.

export function mat4Identity() {
  return new Float32Array([1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]);
}

export function mat4Multiply(a, b, out = new Float32Array(16)) {
  for (let c = 0; c < 4; c++) {
    const b0 = b[c*4], b1 = b[c*4+1], b2 = b[c*4+2], b3 = b[c*4+3];
    out[c*4]   = a[0]*b0 + a[4]*b1 + a[8]*b2  + a[12]*b3;
    out[c*4+1] = a[1]*b0 + a[5]*b1 + a[9]*b2  + a[13]*b3;
    out[c*4+2] = a[2]*b0 + a[6]*b1 + a[10]*b2 + a[14]*b3;
    out[c*4+3] = a[3]*b0 + a[7]*b1 + a[11]*b2 + a[15]*b3;
  }
  return out;
}

export function mat4Perspective(fovRad, aspect, near, far) {
  const f = 1 / Math.tan(fovRad * 0.5), nf = 1 / (near - far);
  const o = new Float32Array(16);
  o[0] = f / aspect; o[5] = f; o[10] = (far + near) * nf; o[11] = -1; o[14] = 2 * far * near * nf;
  return o;
}

export function mat4LookAt(eye, target, up = [0, 1, 0]) {
  let zx = eye[0] - target[0], zy = eye[1] - target[1], zz = eye[2] - target[2];
  let l = Math.hypot(zx, zy, zz) || 1; zx /= l; zy /= l; zz /= l;
  let xx = up[1] * zz - up[2] * zy, xy = up[2] * zx - up[0] * zz, xz = up[0] * zy - up[1] * zx;
  l = Math.hypot(xx, xy, xz) || 1; xx /= l; xy /= l; xz /= l;
  const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
  return new Float32Array([
    xx, yx, zx, 0, xy, yy, zy, 0, xz, yz, zz, 0,
    -(xx * eye[0] + xy * eye[1] + xz * eye[2]),
    -(yx * eye[0] + yy * eye[1] + yz * eye[2]),
    -(zx * eye[0] + zy * eye[1] + zz * eye[2]), 1,
  ]);
}

export function mat4Compose(tx, ty, tz, yaw = 0, pitch = 0, roll = 0, sx = 1, sy = 1, sz = 1, out = new Float32Array(16)) {
  const cy = Math.cos(yaw), syw = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll);
  out[0] = (cy * cr + syw * sp * sr) * sx; out[1] = (cp * sr) * sx; out[2] = (-syw * cr + cy * sp * sr) * sx; out[3] = 0;
  out[4] = (-cy * sr + syw * sp * cr) * sy; out[5] = (cp * cr) * sy; out[6] = (syw * sr + cy * sp * cr) * sy; out[7] = 0;
  out[8] = (syw * cp) * sz; out[9] = (-sp) * sz; out[10] = (cy * cp) * sz; out[11] = 0;
  out[12] = tx; out[13] = ty; out[14] = tz; out[15] = 1;
  return out;
}

export class ChaseCamera {
  constructor() {
    this.pos = [0, 8, -16]; this.target = [0, 2, 10];
    this.fov = 58 * Math.PI / 180; this.shake = 0; this.override = null;
    this.view = mat4Identity(); this.proj = mat4Identity(); this.viewProj = mat4Identity();
  }
  snap(pos, target, fovDeg = 58) {
    this.pos = [...pos]; this.target = [...target]; this.fov = fovDeg * Math.PI / 180;
  }
  update(dt, state, player, track, time, aspect) {
    let dp, dtgt, dfov = 58;
    if (this.override) {
      this.pos = [...this.override.pos]; this.target = [...this.override.target];
      this.fov = (this.override.fov ?? 58) * Math.PI / 180;
    } else if (state === 'title') {
      const s = (time * 18) % track.totalLength, sp = track.sampleAt(s), lk = track.sampleAt(s + 34);
      dp = [sp.x + sp.rightX * (Math.sin(time * 0.25) * 18 + 14), sp.y + 11.5, sp.z + sp.rightZ * (Math.sin(time * 0.25) * 18 + 14)];
      dtgt = [lk.x, lk.y + 1.8, lk.z]; dfov = 54;
    } else if (state === 'countdown') {
      const s0 = track.sampleAt(track.totalLength - 32.5), sf = track.sampleAt(16);
      dp = [s0.x + s0.rightX * 0.8, s0.y + 7.2, s0.z + s0.rightZ * 0.8];
      dtgt = [sf.x, sf.y + 3.0, sf.z]; dfov = 60;
    } else if (state === 'finished') {
      const f = track.sampleAt(player.finishS ?? 2);
      dp = [player.x - f.fwdX * 19.5 + f.rightX * 4.5, player.y + 4.4, player.z - f.fwdZ * 19.5 + f.rightZ * 4.5];
      dtgt = [f.x + f.fwdX * 30 - f.rightX * 6, f.y + 12.5, f.z + f.fwdZ * 30 - f.rightZ * 6]; dfov = 62;
    } else {
      const fx = Math.sin(player.yaw), fz = Math.cos(player.yaw), rx = -fz, rz = fx;
      const boost = player.boostTimer > 0 || player.overdriveTimer > 0 ? 1 : 0;
      const spd = Math.min(1, player.speed / 56);
      const driftSwing = player.drifting ? -player.driftDir * 2.2 : 0;
      const dist = 10.6 + boost * 1.4 + spd * 0.6;
      dp = [player.x - fx * dist + rx * driftSwing, player.y + 4.65, player.z - fz * dist + rz * driftSwing];
      dtgt = [player.x + fx * 13.5, player.y + 1.85, player.z + fz * 13.5];
      dfov = 58 + spd * 6 + boost * 10;
    }
    if (!this.override) {
      const k = Math.min(1, dt * (state === 'racing' ? 8.5 : 4.2));
      for (let i = 0; i < 3; i++) {
        this.pos[i] += (dp[i] - this.pos[i]) * k;
        this.target[i] += (dtgt[i] - this.target[i]) * k;
      }
      this.fov += (dfov * Math.PI / 180 - this.fov) * k;
    }
    const sh = this.shake > 0 ? Math.sin(time * 91) * this.shake : 0;
    this.shake = Math.max(0, this.shake - dt * 2.6);
    this.view = mat4LookAt([this.pos[0] + sh, this.pos[1] + sh * 0.6, this.pos[2]], this.target, [0, 1, 0]);
    this.proj = mat4Perspective(this.fov, aspect, 0.5, 920);
    this.viewProj = mat4Multiply(this.proj, this.view);
  }
}
