// WebGL2 multi-pass scene renderer: painterly sky, lit worlds, smooth continuous
// skid/slipstream ribbons, soft additive sparks/boost blooms/fireworks, and actors.

import { mat4Compose, mat4Identity } from './camera.js';
import { buildCommonMeshes, buildKartMeshes, buildRoadAndTerrain } from './meshes.js';
import { RACERS } from './ai.js';

export class SceneRenderer {
  constructor(glCtx, track) {
    this.ctx = glCtx; this.gl = glCtx.gl;
    this.common = buildCommonMeshes(this.gl);
    this.karts = buildKartMeshes(this.gl, RACERS);
    this.bannerCache = new Map();
    this.trackMeshes = null; this.track = null;
    this.setTrack(track);

    this.fxMaxVerts = 12000;
    this.fxData = new Float32Array(this.fxMaxVerts * 9);
    this.fxCount = 0;
    const gl = this.gl;
    this.fxVao = gl.createVertexArray(); gl.bindVertexArray(this.fxVao);
    this.fxVbo = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.fxVbo);
    gl.bufferData(gl.ARRAY_BUFFER, this.fxData.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 36, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 36, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 36, 20);
    gl.bindVertexArray(null);

    this.particles = []; this.confetti = []; this.fireworks = [];
    this.tmpMat = mat4Identity(); this.idMat = mat4Identity();
    this.camRight = [1, 0, 0]; this.camUp = [0, 1, 0];
  }

  setTrack(track) {
    if (this.track === track) return;
    this.track = track;
    this.trackMeshes = buildRoadAndTerrain(this.gl, track);
    if (!this.bannerCache.has(track.gantryTitle)) this.bannerCache.set(track.gantryTitle, this.ctx.makeBanner(track.gantryTitle));
    this.particles = []; this.confetti = []; this.fireworks = [];
  }

  spawnSpark(x, y, z, vx, vy, vz, r, g, b, size = 0.34, life = 0.32) {
    if (this.particles.length > 420) return;
    this.particles.push({ x, y, z, vx, vy, vz, r, g, b, size, life, maxLife: life, grav: -7.0 });
  }

  spawnGlowBurst(x, y, z, r, g, b, count = 16, speed = 11, size = 0.55) {
    for (let i = 0; i < count; i++) {
      const th = (i / count) * Math.PI * 2 + Math.random() * 0.4, el = (Math.random() - 0.2) * 1.2, sp = speed * (0.45 + Math.random() * 0.65);
      this.spawnSpark(x, y, z, Math.cos(th) * Math.cos(el) * sp, Math.sin(el) * sp + 3.2, Math.sin(th) * Math.cos(el) * sp, r, g, b, size * (0.7 + Math.random() * 0.5), 0.35 + Math.random() * 0.3);
    }
  }

  spawnFirework(x, y, z, color) {
    const [r, g, b] = color;
    for (let i = 0; i < 42; i++) {
      const u = Math.random() * 2 - 1, th = Math.random() * Math.PI * 2, s = Math.sqrt(1 - u * u), sp = 12 + Math.random() * 12;
      this.fireworks.push({ x, y, z, vx: s * Math.cos(th) * sp, vy: u * sp + 2, vz: s * Math.sin(th) * sp, r, g, b, size: 1.25 + Math.random() * 1.1, life: 1.3 + Math.random() * 0.55, maxLife: 1.85 });
    }
  }

  spawnConfetti(cx, cy, cz, count = 48) {
    const pal = [[1,0.82,0.2],[0.95,0.26,0.32],[0.22,0.82,1],[0.85,0.35,1],[0.3,0.92,0.55]];
    for (let i = 0; i < count; i++) {
      const c = pal[i % pal.length];
      this.confetti.push({ x: cx + (Math.random() - 0.5) * 32, y: cy + 6 + Math.random() * 14, z: cz + 4 + Math.random() * 24, vx: (Math.random() - 0.5) * 4, vy: -1.8 - Math.random() * 2.4, vz: (Math.random() - 0.5) * 4, r: c[0], g: c[1], b: c[2], spin: Math.random() * 6.28, size: 0.16 + Math.random() * 0.08 });
    }
  }

  updateFx(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i]; p.life -= dt; if (p.life <= 0) { this.particles.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vy += p.grav * dt;
    }
    for (let i = this.fireworks.length - 1; i >= 0; i--) {
      const f = this.fireworks[i]; f.life -= dt; if (f.life <= 0) { this.fireworks.splice(i, 1); continue; }
      f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt; f.vx *= Math.pow(0.28, dt); f.vz *= Math.pow(0.28, dt); f.vy -= 5.0 * dt;
    }
    for (const c of this.confetti) {
      c.x += c.vx * dt + Math.sin(c.spin * 2) * dt; c.y += c.vy * dt; c.z += c.vz * dt; c.spin += dt * 4.5;
      if (c.y < 1.5) c.y += 18;
    }
  }

  _draw(mesh, model, tex, o = {}) {
    const gl = this.gl, u = this.ctx.worldU;
    gl.uniformMatrix4fv(u.uModel, false, model);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex ?? this.ctx.textures.white); gl.uniform1i(u.uTex, 0);
    const tint = o.tint ?? [1, 1, 1], rc = o.rimCol ?? this.track.sunColor;
    gl.uniform3f(u.uTint, tint[0], tint[1], tint[2]);
    gl.uniform2f(u.uUvScroll, o.uvX ?? 0, o.uvY ?? 0);
    gl.uniform1f(u.uSpecStrength, o.spec ?? 0.10);
    gl.uniform1f(u.uShininess, o.shine ?? 24);
    gl.uniform1f(u.uRimStrength, o.rim ?? 0.05);
    gl.uniform3f(u.uRimColor, rc[0], rc[1], rc[2]);
    gl.uniform1f(u.uEmissive, o.emissive ?? 0);
    gl.uniform1f(u.uAlpha, o.alpha ?? 1);
    gl.uniform1f(u.uIsWater, o.water ? 1 : 0);
    gl.bindVertexArray(mesh.vao);
    gl.drawElements(gl.TRIANGLES, mesh.count, mesh.isUint32 ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, 0);
  }

  _quad(x0,y0,z0,x1,y1,z1,x2,y2,z2,x3,y3,z3,u0,v0,u1,v1,r,g,b,a) {
    if (this.fxCount + 6 >= this.fxMaxVerts) return;
    let o = this.fxCount * 9; const d = this.fxData;
    const p = (x,y,z,u,v)=>{ d[o++]=x; d[o++]=y; d[o++]=z; d[o++]=u; d[o++]=v; d[o++]=r; d[o++]=g; d[o++]=b; d[o++]=a; };
    p(x0,y0,z0,u0,v0); p(x1,y1,z1,u1,v0); p(x2,y2,z2,u1,v1);
    p(x0,y0,z0,u0,v0); p(x2,y2,z2,u1,v1); p(x3,y3,z3,u0,v1);
    this.fxCount += 6;
  }

  _bill(cx, cy, cz, sz, r, g, b, a) {
    const rx=this.camRight[0]*sz, ry=this.camRight[1]*sz, rz=this.camRight[2]*sz;
    const ux=this.camUp[0]*sz, uy=this.camUp[1]*sz, uz=this.camUp[2]*sz;
    this._quad(cx-rx-ux,cy-ry-uy,cz-rz-uz, cx+rx-ux,cy+ry-uy,cz+rz-uz, cx+rx+ux,cy+ry+uy,cz+rz+uz, cx-rx+ux,cy-ry+uy,cz-rz+uz, 0,0,1,1,r,g,b,a);
  }

  _flush(viewProj, tex, additive) {
    if (!this.fxCount) return;
    const gl = this.gl;
    gl.useProgram(this.ctx.fxProg);
    gl.uniformMatrix4fv(this.ctx.fxU.uViewProj, false, viewProj);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(this.ctx.fxU.uTex, 0);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, additive ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false); gl.disable(gl.CULL_FACE);
    gl.bindVertexArray(this.fxVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.fxVbo);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.fxData.subarray(0, this.fxCount * 9));
    gl.drawArrays(gl.TRIANGLES, 0, this.fxCount);
    gl.enable(gl.CULL_FACE); gl.depthMask(true);
    this.fxCount = 0;
  }

  render(camera, karts, items, time, aspect, countdownLights) {
    const gl = this.gl, t = this.track;
    let fx=camera.target[0]-camera.pos[0], fy=camera.target[1]-camera.pos[1], fz=camera.target[2]-camera.pos[2];
    const fl = Math.hypot(fx, fy, fz) || 1; fx /= fl; fy /= fl; fz /= fl;
    let rx=-fz, ry=0, rz=fx; const rl=Math.hypot(rx,rz)||1; rx/=rl; rz/=rl;
    const ux=ry*fz-rz*fy, uy=rz*fx-rx*fz, uz=rx*fy-ry*fx;
    this.camRight=[rx,ry,rz]; this.camUp=[ux,uy,uz];

    gl.clearColor(t.fogColor[0], t.fogColor[1], t.fogColor[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // 1. Sky dome.
    gl.disable(gl.DEPTH_TEST); gl.depthMask(false);
    gl.useProgram(this.ctx.skyProg);
    gl.uniform3f(this.ctx.skyU.uCamFwd,fx,fy,fz); gl.uniform3f(this.ctx.skyU.uCamRight,rx,ry,rz); gl.uniform3f(this.ctx.skyU.uCamUp,ux,uy,uz);
    gl.uniform1f(this.ctx.skyU.uTanHalfFov,Math.tan(camera.fov*0.5)); gl.uniform1f(this.ctx.skyU.uAspect,aspect);
    gl.uniform3fv(this.ctx.skyU.uSkyTop,t.skyTop); gl.uniform3fv(this.ctx.skyU.uSkyMid,t.skyMid); gl.uniform3fv(this.ctx.skyU.uSkyHorizon,t.skyHorizon);
    gl.uniform3fv(this.ctx.skyU.uSunDir,t.sunDir); gl.uniform3fv(this.ctx.skyU.uSunColor,t.sunColor);
    gl.uniform1f(this.ctx.skyU.uIsNight,t.isNight?1:0); gl.uniform1f(this.ctx.skyU.uTime,time);
    gl.bindVertexArray(this.ctx.skyVao); gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
    gl.depthMask(true); gl.enable(gl.DEPTH_TEST);

    // 2. Opaque world pass.
    gl.useProgram(this.ctx.worldProg); const u=this.ctx.worldU;
    gl.uniformMatrix4fv(u.uViewProj,false,camera.viewProj); gl.uniform3fv(u.uCamPos,camera.pos);
    gl.uniform3fv(u.uSunDir,t.sunDir); gl.uniform3fv(u.uSunColor,t.sunColor);
    gl.uniform3fv(u.uAmbSky,t.ambientSky); gl.uniform3fv(u.uAmbGround,t.ambientGround);
    gl.uniform3fv(u.uFogColor,t.fogColor); gl.uniform1f(u.uFogDensity,t.fogDensity); gl.uniform1f(u.uTime,time);
    gl.disable(gl.BLEND);

    this._draw(this.trackMeshes.terrain, this.idMat, this.ctx.textures.terrain, { spec:0.03, rim:0.01 });
    this._draw(this.trackMeshes.skirts, this.idMat, this.ctx.textures.terrain, { spec:0.03, rim:0.01 });
    this._draw(this.trackMeshes.road, this.idMat, this.ctx.textures.asphalt, { spec:0.12, shine:26, rim:0.03 });
    this._draw(this.trackMeshes.curbs, this.idMat, this.ctx.textures.white, { spec:0.14, shine:20, rim:0.04 });

    gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-1,-1);
    this._draw(this.trackMeshes.shortcutDeck, this.idMat, t.shortcutDeck==='timber'?this.ctx.textures.timber:this.ctx.textures.cobble, { spec:0.14, shine:24, rim:0.05 });
    gl.disable(gl.POLYGON_OFFSET_FILL);
    this._draw(this.trackMeshes.shortcutStruct, this.idMat, this.ctx.textures.white, { spec:0.08, rim:0.04 });

    if (this.trackMeshes.water) {
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      this._draw(this.trackMeshes.water, this.idMat, this.ctx.textures.white, { water:true, spec:0.82, shine:72, rim:0.32, alpha:0.9, rimCol:t.isNight?[0.62,0.48,0.92]:[0.85,0.95,1] });
      gl.disable(gl.BLEND);
    }

    const halos = [];
    for (const p of t.props) {
      if (p.type==='windmill') {
        this._draw(this.common.windmillTower, mat4Compose(p.x,p.y-0.8,p.z,p.yaw,0,0,p.scale,p.scale,p.scale,this.tmpMat), null, { spec:0.10, rim:0.06 });
        this._draw(this.common.windmillSails, mat4Compose(p.x+Math.sin(p.yaw)*3.1*p.scale,p.y-0.8+10.6*p.scale,p.z+Math.cos(p.yaw)*3.1*p.scale,p.yaw,0,time*0.85,p.scale,p.scale,p.scale,this.tmpMat), null, { spec:0.10, rim:0.08 });
      } else if (p.type==='chalet') {
        this._draw(this.common.chalet, mat4Compose(p.x,p.y-0.6,p.z,p.yaw,0,0,p.scale,p.scale,p.scale,this.tmpMat), null, { spec:0.08, rim:0.05 });
      } else if (p.type==='tree') {
        this._draw(this.common.trees[p.variant]??this.common.trees.oak, mat4Compose(p.x,p.y-0.6,p.z,p.yaw,0,0,p.scale,p.scale,p.scale,this.tmpMat), null, { spec:0.05, rim:0.10 });
      } else if (p.type==='clocktower') {
        this._draw(this.common.clocktower, mat4Compose(p.x,p.y-0.5,p.z,p.yaw,0,0,p.scale,p.scale,p.scale,this.tmpMat), null, { spec:0.22, shine:32, rim:0.18, rimCol:[1,0.78,0.34] });
        for (let k=0;k<4;k++){
          const ang=p.yaw+k*Math.PI*0.5, off=5.45*p.scale;
          this._draw(this.common.clockDial, mat4Compose(p.x+Math.sin(ang)*off,p.y-0.5+32.5*p.scale,p.z+Math.cos(ang)*off,ang,0,0,p.scale,p.scale,p.scale,this.tmpMat), this.ctx.textures.clockDial, { emissive:0.86 });
        }
        for (const side of [-1,1]){
          this._draw(this.common.brassGear, mat4Compose(p.x+Math.cos(p.yaw)*side*5.2*p.scale,p.y-0.5+24.5*p.scale,p.z-Math.sin(p.yaw)*side*5.2*p.scale,p.yaw+Math.PI*0.5,0,time*0.65*side,p.scale*0.9,p.scale*0.9,p.scale*0.9,this.tmpMat), null, { emissive:0.35, spec:0.8, shine:60 });
        }
        halos.push([p.x, p.y+32.5*p.scale, p.z, 13.5*p.scale, 1.0, 0.80, 0.36, 0.24]);
      } else if (p.type==='stoneArch') {
        this._draw(this.common.stoneArch, mat4Compose(p.x,p.y-0.5,p.z,p.yaw,0,0,p.scale,p.scale,p.scale,this.tmpMat), null, { spec:0.06, rim:0.06 });
      } else if (p.type==='grandstand') {
        this._draw(this.common.grandstand, mat4Compose(p.x,p.y,p.z,p.yaw+Math.PI*0.5,0,0,p.scale,p.scale,p.scale,this.tmpMat), null, { spec:0.08, rim:0.05 });
      } else if (p.type==='lamp') {
        this._draw(this.common.lamp, mat4Compose(p.x,p.y-0.2,p.z,p.yaw,0,0,p.scale,p.scale,p.scale,this.tmpMat), null, { emissive:t.isNight?0.35:0.1, spec:0.3 });
        halos.push([p.x, p.y+5.7*p.scale, p.z, t.isNight?3.8:1.5, 1.0, 0.80, 0.36, t.isNight?0.62:0.2]);
      } else if (p.type==='fairySpan') {
        const cs=Math.cos(p.yaw), sn=Math.sin(p.yaw);
        for (let b=-4;b<=4;b++){
          const fr=b/4, d=fr*p.width*0.5, pal=[[1,0.86,0.42],[1,0.46,0.68],[0.38,0.92,1]], pc=pal[(b+10)%3];
          halos.push([p.x+cs*d, p.y+6.9+fr*fr*1.4, p.z-sn*d, 1.35, pc[0], pc[1], pc[2], 0.9]);
        }
      } else if (p.type==='peak') {
        this._draw(this.common.peak, mat4Compose(p.x,p.y,p.z,p.yaw,0,0,p.scale,p.scale*1.1,p.scale,this.tmpMat), null, { spec:0.02, rim:0.05 });
      }
    }

    // Start/finish gantry & dynamic lights.
    const sf=t.sampleAt(0), sfYaw=Math.atan2(sf.fwdX,sf.fwdZ);
    this._draw(this.common.gantry, mat4Compose(sf.x,sf.y,sf.z,sfYaw,0,0,1,1,1,this.tmpMat), null, { spec:0.28, shine:36, rim:0.14 });
    this._draw(this.common.gantrySign, mat4Compose(sf.x,sf.y+8.7,sf.z,sfYaw,0,0,1,1,1,this.tmpMat), this.bannerCache.get(t.gantryTitle), { emissive:0.86 });
    for (let i=0;i<4;i++){
      const lx=-4.2+i*2.8, wx=sf.x+sf.rightX*lx-sf.fwdX*0.9, wz=sf.z+sf.rightZ*lx-sf.fwdZ*0.9, wy=sf.y+6.85;
      let col=[0.20,0.20,0.24], em=0;
      if (countdownLights==='go'){ col=[0.18,1,0.40]; em=1; halos.push([wx,wy,wz,1.95,0.20,1,0.45,0.82]); }
      else if (typeof countdownLights==='number' && i<countdownLights){ col=[1,0.20,0.14]; em=1; halos.push([wx,wy,wz,2.05,1,0.26,0.18,0.9]); }
      this._draw(this.common.lightPod, mat4Compose(wx,wy,wz,0,0,0,1,1,1,this.tmpMat), null, { tint:col, emissive:em });
    }

    // 3. Ground overlays (polygonOffset prevents ALL z-fighting!).
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-2,-2);
    this._draw(this.common.quadUnit, mat4Compose(sf.x,sf.y+0.05,sf.z,sfYaw,0,0,sf.halfWidth*2,1,3.4,this.tmpMat), this.ctx.textures.checkers, { emissive:t.isNight?0.48:0.22 });
    for (let i=0;i<8;i++){
      const row=Math.floor(i/2), col=i%2===0?-1:1, gs=t.sampleAt(t.totalLength-(7.5+row*4.8));
      this._draw(this.common.quadUnit, mat4Compose(gs.x+gs.rightX*(col*3.1),gs.y+0.045,gs.z+gs.rightZ*(col*3.1),Math.atan2(gs.fwdX,gs.fwdZ),0,0,2.7,1,3.8,this.tmpMat), this.ctx.textures.gridBox, { emissive:0.55, alpha:0.9 });
    }
    for (const pad of t.boostPads){
      this._draw(this.common.quadUnit, mat4Compose(pad.x,pad.y+0.05,pad.z,Math.atan2(pad.fwdX,pad.fwdZ),0,0,pad.width,1,pad.length,this.tmpMat), this.ctx.textures.chevron, { emissive:0.95, uvY:-time*1.45 });
    }
    for (const h of items.hazards){
      this._draw(this.common.quadUnit, mat4Compose(h.x,h.y+0.06,h.z,0,0,0,4.5,1,4.5,this.tmpMat), this.ctx.textures.sapWarn, { emissive:0.78 });
    }
    for (const k of karts){
      this._draw(this.common.quadUnit, mat4Compose(k.x,k.y+0.04,k.z,k.yaw,0,0,2.9,1,4.0,this.tmpMat), this.ctx.textures.contactShadow, { emissive:1, alpha:0.92 });
      if (k.lockThreat>0.05){
        const pulse=4.8+Math.sin(time*16)*0.5;
        this._draw(this.common.quadUnit, mat4Compose(k.x,k.y+0.09,k.z,time*2.5,0,0,pulse,1,pulse,this.tmpMat), this.ctx.textures.lockRing, { emissive:1, alpha:Math.min(1,0.78+Math.sin(time*18)*0.22) });
      }
    }
    gl.disable(gl.POLYGON_OFFSET_FILL); gl.depthMask(true); gl.disable(gl.BLEND);

    // 4. Sculpted glossy karts with rich saturated colors!
    for (const k of karts){
      if (k.invulnTimer>0 && k.spinTimer<=0 && Math.floor(time*16)%2===0) continue;
      const yawVis = k.spinTimer>0 ? k.spinStartYaw+k.spinAngleOffset : k.yaw-(k.drifting?k.driftDir*0.34:0);
      const yL=k.y+k.hopY, sinY=Math.sin(yawVis), cosY=Math.cos(yawVis);
      this._draw(this.karts.bodies[k.id], mat4Compose(k.x,yL,k.z,yawVis,k.bodyPitch,k.bodyRoll,1.08,1.08,1.08,this.tmpMat), null, { spec:0.44, shine:56, rim:0.16, rimCol:k.overdriveTimer>0?[1,0.85,0.28]:[0.9,0.94,1] });
      this._draw(this.karts.scarf, mat4Compose(k.x-sinY*0.34,yL+1.34,k.z-cosY*0.34,yawVis+Math.sin(time*14+k.id)*0.14,Math.sin(time*18)*0.18,0,1.15,1,1.15,this.tmpMat), null, { tint:[1,0.84,0.28], emissive:0.22 });
      for (const [lx,ly,lz,isF] of [[-0.98,0.38,0.88,true],[0.98,0.38,0.88,true],[-1.04,0.40,-0.80,false],[1.04,0.40,-0.80,false]]){
        const sA=isF?(-k.steerVisual*0.45+(k.drifting?k.driftDir*0.32:0)):0, ws=isF?0.94:1.08;
        this._draw(this.karts.wheel, mat4Compose(k.x+lx*cosY+lz*sinY,yL+ly,k.z-lx*sinY+lz*cosY,yawVis+sA,k.wheelSpin,0,ws,ws,ws,this.tmpMat), null, { spec:0.36, shine:32, rim:0.12 });
      }
      if (k.spinTimer>0){
        for (let s=0;s<4;s++){
          const ang=time*8+s*Math.PI*0.5;
          this._draw(this.common.dizzyStar, mat4Compose(k.x+Math.cos(ang)*1.38,yL+2.65+Math.sin(ang*2)*0.18,k.z+Math.sin(ang)*1.38,time*5,0,0,1.0,1.0,1.0,this.tmpMat), null, { emissive:0.95 });
        }
        halos.push([k.x,yL+1.1,k.z,2.4,1,0.72,0.24,0.45]);
      }
      if (k.shieldActive){
        gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
        this._draw(this.common.shieldDome, mat4Compose(k.x,yL,k.z,time*1.4,0,0,1.08,1.08,1.08,this.tmpMat), null, { emissive:0.65, alpha:0.30, rim:0.6 });
        gl.depthMask(true); gl.disable(gl.BLEND);
      }
      // Crisp tight plasma exhaust flames!
      if (k.boostTimer>0 || k.overdriveTimer>0){
        for (const side of [-0.36,0.36]){
          const ex=k.x+side*cosY-sinY*1.68, ez=k.z-side*sinY-cosY*1.68, ey=yL+0.80, flk=0.88+Math.sin(time*44+side*9)*0.14;
          halos.push([ex-sinY*0.18,ey,ez-cosY*0.18,0.62*flk,1,1,1,0.95]);
          halos.push([ex-sinY*0.55,ey,ez-cosY*0.55,0.95*flk,0.18,0.86,1,0.84]);
          halos.push([ex-sinY*1.05,ey,ez-cosY*1.05,0.85*flk,1,0.72,0.16,0.68]);
        }
      }
      if (k.drifting){
        const tc=[[0.95,0.92,0.65],[0.14,0.92,1],[1,0.72,0.14],[1,0.18,0.84]][k.driftTier];
        for (const side of [-1.0,1.0]){
          const sx=k.x+side*cosY-sinY*0.95, sz=k.z-side*sinY-cosY*0.95;
          halos.push([sx,yL+0.26,sz,0.58+k.driftTier*0.18,tc[0],tc[1],tc[2],0.85]);
          halos.push([sx,yL+0.26,sz,0.30+k.driftTier*0.09,1,1,1,0.95]);
        }
      }
    }

    for (const c of items.crates){
      if (c.respawn>0) continue;
      const bob=Math.sin(time*3.1+c.phase)*0.24;
      this._draw(this.common.itemPrism, mat4Compose(c.x,c.y+bob,c.z,time*1.9+c.phase,time*1.1,0,1,1,1,this.tmpMat), null, { spec:0.7, shine:56, rim:0.45, emissive:0.45 });
      halos.push([c.x,c.y+bob,c.z,1.75,0.32,0.92,1,0.38]);
    }
    for (const p of items.projectiles){
      this._draw(this.common.seekerOrb, mat4Compose(p.x,p.y,p.z,time*6,0.25,time*4,1.2,1.2,1.2,this.tmpMat), null, { emissive:0.88 });
      halos.push([p.x,p.y,p.z,2.1,0.18,0.92,1,0.86]); halos.push([p.x,p.y,p.z,1.2,1,0.88,0.42,0.92]);
    }
    for (const ring of items.pulses){
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA,gl.ONE); gl.depthMask(false);
      this._draw(this.common.pulseRing, mat4Compose(ring.x,ring.y+0.35,ring.z,0,0,0,ring.radius,1.8,ring.radius,this.tmpMat), null, { emissive:1, alpha:Math.max(0.15,1-ring.radius/ring.maxRadius) });
      gl.depthMask(true); gl.disable(gl.BLEND);
    }

    // 5A. Smooth continuous dark curved drift skid ribbons!
    this.fxCount = 0;
    for (const k of karts) for (const rib of [k.skidL, k.skidR]) for (let i=0;i<rib.length-1;i++){
      const a=rib[i], b=rib[i+1], dx=b[0]-a[0], dz=b[2]-a[2], len=Math.hypot(dx,dz);
      if (len<0.04 || len>5) continue;
      const nx=-dz/len*0.30, nz=dx/len*0.30, al=(0.25+(i/rib.length)*0.72);
      this._quad(a[0]-nx,a[1]+0.03,a[2]-nz, a[0]+nx,a[1]+0.03,a[2]+nz, b[0]+nx,b[1]+0.03,b[2]+nz, b[0]-nx,b[1]+0.03,b[2]-nz, 0,0,1,1,0.06,0.06,0.08,al);
    }
    this._flush(camera.viewProj, this.ctx.textures.skid, false);

    // 5B. Additive glow halos, crisp spark plumes, orb trails, slipstream ribbons & fireworks!
    for (const h of halos) this._bill(h[0],h[1],h[2],h[3],h[4],h[5],h[6],h[7]);
    for (const p of this.particles){ const r=p.life/p.maxLife; this._bill(p.x,p.y,p.z,p.size*(0.4+0.6*r),p.r,p.g,p.b,r*0.92); }
    for (const f of this.fireworks){ const r=f.life/f.maxLife; this._bill(f.x,f.y,f.z,f.size*(0.45+0.65*r),f.r,f.g,f.b,r); this._bill(f.x,f.y,f.z,f.size*0.28,1,1,1,r*0.95); }
    for (const pr of items.projectiles) for (let i=0;i<pr.trail.length;i++){
      const pt=pr.trail[i], fr=i/pr.trail.length;
      this._bill(pt[0],pt[1],pt[2],0.26+fr*0.72,0.14,0.92,1,fr*0.82);
    }
    for (const k of karts) if (k.slipstreaming || k.overdriveTimer>0){
      const sy=Math.sin(k.yaw), cy=Math.cos(k.yaw);
      for (const s of [-1.25,1.25]) for (let j=0;j<6;j++){
        const zO=1.8-j*1.1-((time*9+j)%1)*0.7;
        this._bill(k.x+s*cy+sy*zO, k.y+0.95+Math.sin(j+time*10)*0.12, k.z-s*sy+cy*zO, 0.42-j*0.04, 0.92, 0.98, 1, (1-j/6)*0.44);
      }
    }
    this._flush(camera.viewProj, this.ctx.textures.radialGlow, true);

    // 5C. Delicate celebratory confetti ribbons!
    for (const c of this.confetti){
      const sx=Math.cos(c.spin)*c.size, sz=Math.sin(c.spin)*c.size, h2=c.size*0.55;
      this._quad(c.x-sx,c.y-h2,c.z-sz, c.x+sx,c.y-h2,c.z+sz, c.x+sx,c.y+h2,c.z+sz, c.x-sx,c.y+h2,c.z-sz, 0,0,1,1,c.r,c.g,c.b,0.92);
    }
    this._flush(camera.viewProj, this.ctx.textures.white, false);
  }
}
