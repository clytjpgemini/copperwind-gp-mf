// Smooth 3D mesh builders: banked roads, flush shortcut bridges/trestles, sculpted
// karts, windmills, chalets, multi-sphere maple trees, clocktower, gantry & faceted peaks.

import { uploadMesh } from './gl.js';

const hexToRgb = (h) => { const n = parseInt(h.slice(1), 16); return [((n>>16)&255)/255, ((n>>8)&255)/255, (n&255)/255]; };

class MB {
  constructor() { this.v = []; this.i = []; }
  vert(x, y, z, nx, ny, nz, u, v, r, g, b, a = 1) { this.v.push(x, y, z, nx, ny, nz, u, v, r, g, b, a); return this.v.length / 12 - 1; }
  tri(a, b, c) { this.i.push(a, b, c); }
  quad(p0, p1, p2, p3, n, u0=[0,0], u1=[1,0], u2=[1,1], u3=[0,1], c=[1,1,1], a=1) {
    if (!n) {
      const ux=p1[0]-p0[0], uy=p1[1]-p0[1], uz=p1[2]-p0[2], vx=p3[0]-p0[0], vy=p3[1]-p0[1], vz=p3[2]-p0[2];
      const nx=uy*vz-uz*vy, ny=uz*vx-ux*vz, nz=ux*vy-uy*vx, l=Math.hypot(nx,ny,nz)||1;
      n=[nx/l, ny/l, nz/l];
    }
    const i0=this.vert(...p0,...n,...u0,...c,a), i1=this.vert(...p1,...n,...u1,...c,a), i2=this.vert(...p2,...n,...u2,...c,a), i3=this.vert(...p3,...n,...u3,...c,a);
    this.tri(i0,i1,i2); this.tri(i0,i2,i3);
  }
  fTri(p0, p1, p2, c=[1,1,1]) {
    const ux=p1[0]-p0[0], uy=p1[1]-p0[1], uz=p1[2]-p0[2], vx=p2[0]-p0[0], vy=p2[1]-p0[1], vz=p2[2]-p0[2];
    const nx=uy*vz-uz*vy, ny=uz*vx-ux*vz, nz=ux*vy-uy*vx, l=Math.hypot(nx,ny,nz)||1, n=[nx/l,ny/l,nz/l];
    this.tri(this.vert(...p0,...n,0,0,...c), this.vert(...p1,...n,1,0,...c), this.vert(...p2,...n,0.5,1,...c));
  }
  box(cx, cy, cz, sx, sy, sz, c=[1,1,1], yaw=0) {
    const hx=sx*0.5, hy=sy*0.5, hz=sz*0.5, cs=Math.cos(yaw), sn=Math.sin(yaw);
    const p=(x,y,z)=>[cx+x*cs+z*sn, cy+y, cz-x*sn+z*cs], rn=(x,y,z)=>[x*cs+z*sn,y,-x*sn+z*cs];
    this.quad(p(-hx,-hy,hz),p(hx,-hy,hz),p(hx,hy,hz),p(-hx,hy,hz),rn(0,0,1),undefined,undefined,undefined,undefined,c);
    this.quad(p(hx,-hy,-hz),p(-hx,-hy,-hz),p(-hx,hy,-hz),p(hx,hy,-hz),rn(0,0,-1),undefined,undefined,undefined,undefined,c);
    this.quad(p(-hx,-hy,-hz),p(-hx,-hy,hz),p(-hx,hy,hz),p(-hx,hy,-hz),rn(-1,0,0),undefined,undefined,undefined,undefined,c);
    this.quad(p(hx,-hy,hz),p(hx,-hy,-hz),p(hx,hy,-hz),p(hx,hy,hz),rn(1,0,0),undefined,undefined,undefined,undefined,c);
    this.quad(p(-hx,hy,hz),p(hx,hy,hz),p(hx,hy,-hz),p(-hx,hy,-hz),rn(0,1,0),undefined,undefined,undefined,undefined,c);
    this.quad(p(-hx,-hy,-hz),p(hx,-hy,-hz),p(hx,-hy,hz),p(-hx,-hy,hz),rn(0,-1,0),undefined,undefined,undefined,undefined,c);
  }
  cyl(cx, cy, cz, rb, rt, h, segs, cb, ct=cb, axis='y', cap=true) {
    const st=this.v.length/12;
    const tr=(x,y,z)=>axis==='z'?[cx+x,cy+z,cz+y]:axis==='x'?[cx+y,cy+x,cz+z]:[cx+x,cy+y,cz+z];
    const tn=(x,y,z)=>axis==='z'?[x,z,y]:axis==='x'?[y,x,z]:[x,y,z];
    for (let i=0;i<=segs;i++){
      const a=(i/segs)*Math.PI*2, ca=Math.cos(a), sa=Math.sin(a), sl=(rb-rt)/Math.max(0.01,h), nl=Math.hypot(1,sl);
      const n=tn(ca/nl,sl/nl,sa/nl);
      this.vert(...tr(ca*rb,-h*0.5,sa*rb),...n,i/segs,0,...cb);
      this.vert(...tr(ca*rt,h*0.5,sa*rt),...n,i/segs,1,...ct);
    }
    for (let i=0;i<segs;i++){ const a=st+i*2; this.tri(a,a+1,a+3); this.tri(a,a+3,a+2); }
    if (cap) {
      const nt=tn(0,1,0), ic=this.vert(...tr(0,h*0.5,0),...nt,0.5,0.5,...ct);
      for (let i=0;i<segs;i++){
        const a=(i/segs)*Math.PI*2, b=((i+1)/segs)*Math.PI*2;
        const i1=this.vert(...tr(Math.cos(a)*rt,h*0.5,Math.sin(a)*rt),...nt,0,0,...ct);
        const i2=this.vert(...tr(Math.cos(b)*rt,h*0.5,Math.sin(b)*rt),...nt,1,0,...ct);
        this.tri(ic,i2,i1);
      }
      const nb=tn(0,-1,0), ib=this.vert(...tr(0,-h*0.5,0),...nb,0.5,0.5,...cb);
      for (let i=0;i<segs;i++){
        const a=(i/segs)*Math.PI*2, b=((i+1)/segs)*Math.PI*2;
        const i1=this.vert(...tr(Math.cos(a)*rb,-h*0.5,Math.sin(a)*rb),...nb,0,0,...cb);
        const i2=this.vert(...tr(Math.cos(b)*rb,-h*0.5,Math.sin(b)*rb),...nb,1,0,...cb);
        this.tri(ib,i1,i2);
      }
    }
  }
  sph(cx, cy, cz, rx, ry, rz, rings, segs, cb, ct=cb) {
    const st=this.v.length/12;
    for (let r=0;r<=rings;r++){
      const vt=r/rings, phi=vt*Math.PI, sp=Math.sin(phi), cp=Math.cos(phi);
      const c=[cb[0]+(ct[0]-cb[0])*(1-vt), cb[1]+(ct[1]-cb[1])*(1-vt), cb[2]+(ct[2]-cb[2])*(1-vt)];
      for (let s=0;s<=segs;s++){
        const u=s/segs, th=u*Math.PI*2, nx=sp*Math.cos(th), ny=cp, nz=sp*Math.sin(th);
        this.vert(cx+nx*rx,cy+ny*ry,cz+nz*rz,nx,ny,nz,u,vt,...c);
      }
    }
    const stride=segs+1;
    for (let r=0;r<rings;r++) for (let s=0;s<segs;s++){ const a=st+r*stride+s, b=a+stride; this.tri(a,b,a+1); this.tri(a+1,b,b+1); }
  }
  build(gl) {
    const u32 = this.v.length / 12 > 65535;
    const m = uploadMesh(gl, { vertices: new Float32Array(this.v), indices: u32 ? new Uint32Array(this.i) : new Uint16Array(this.i) });
    m.isUint32 = u32; return m;
  }
}

export function buildRoadAndTerrain(gl, track) {
  const sp = track.samples, n = sp.length;
  const road=new MB(), curb=new MB(), skirt=new MB(), scDeck=new MB(), scStr=new MB();
  const bp=(s,lat,dy=0)=>[s.x+s.rightX*lat, s.y+dy+Math.sin(s.bank)*lat*0.45, s.z+s.rightZ*lat];

  for (let i=0;i<n;i++){
    const a=sp[i], b=sp[(i+1)%n], ha=a.halfWidth, hb=b.halfWidth;
    const v0=a.s*0.08, v1=(i===n-1?track.totalLength:b.s)*0.08;
    const l0=bp(a,-ha), m0=bp(a,0,0.04), r0=bp(a,ha), l1=bp(b,-hb), m1=bp(b,0,0.04), r1=bp(b,hb);
    road.quad(l0,m0,m1,l1,[0,1,0],[0,v0],[0.5,v0],[0.5,v1],[0,v1],track.roadTint);
    road.quad(m0,r0,r1,m1,[0,1,0],[0.5,v0],[1,v0],[1,v1],[0.5,v1],track.roadTint);
    const cc = Math.floor(i/2)%2===0 ? track.curbA : track.curbB;
    for (const side of [-1,1]){
      const skip = side===track.shortcut.side && a.s>track.shortcut.sStart-12 && a.s<track.shortcut.sEnd+12;
      if (!skip){
        const ia=bp(a,side*(ha-0.02),0.02), tia=bp(a,side*(ha+0.16),0.20), toa=bp(a,side*(ha+1.05),0.18), oa=bp(a,side*(ha+1.45),-0.04);
        const ib=bp(b,side*(hb-0.02),0.02), tib=bp(b,side*(hb+0.16),0.20), tob=bp(b,side*(hb+1.05),0.18), ob=bp(b,side*(hb+1.45),-0.04);
        if (side>0){ curb.quad(ia,tia,tib,ib,null,undefined,undefined,undefined,undefined,cc); curb.quad(tia,toa,tob,tib,[0,1,0],undefined,undefined,undefined,undefined,cc); curb.quad(toa,oa,ob,tob,null,undefined,undefined,undefined,undefined,cc); }
        else { curb.quad(tia,ia,ib,tib,null,undefined,undefined,undefined,undefined,cc); curb.quad(toa,tia,tib,tob,[0,1,0],undefined,undefined,undefined,undefined,cc); curb.quad(oa,toa,tob,ob,null,undefined,undefined,undefined,undefined,cc); }
      }
      const ea=bp(a,side*(ha+(skip?0:1.38)),-0.03), da=bp(a,side*(ha+4.6),-4.2);
      const eb=bp(b,side*(hb+(skip?0:1.38)),-0.03), db=bp(b,side*(hb+4.6),-4.2);
      if (side>0) skirt.quad(ea,da,db,eb,null,[0,v0],[1,v0],[1,v1],[0,v1],track.terrainLow);
      else skirt.quad(da,ea,eb,db,null,[0,v0],[1,v0],[1,v1],[0,v1],track.terrainLow);
    }
  }

  // Flush diverging shortcut deck & crafted European bridge/trestle/viaduct!
  const pts=track.shortcut.pts, wood=[0.46,0.28,0.14], wd=[0.28,0.16,0.08], stone=[0.66,0.64,0.60], sd=[0.44,0.42,0.40], roof=[0.74,0.20,0.16], roofIn=[0.46,0.28,0.16], brass=[0.94,0.74,0.28];
  const putGable = (p, hw, yaw) => {
    const cs=Math.cos(yaw), sn=Math.sin(yaw);
    const tx=(x,y,z)=>[p.x+x*cs+z*sn, p.y+y, p.z-x*sn+z*cs];
    scStr.fTri(tx(-hw-0.9,5.0,0), tx(hw+0.9,5.0,0), tx(0,7.45,0), wood);
    scStr.fTri(tx(hw+0.9,5.0,0), tx(-hw-0.9,5.0,0), tx(0,7.45,0), wood);
    scStr.box(p.x, p.y+5.1, p.z, hw*2+1.9, 0.48, 0.55, wd, yaw);
  };
  let gableDoneStart=false, gableDoneEnd=false;
  for (let i=0;i<pts.length-1;i++){
    const a=pts[i], b=pts[i+1], hw=a.halfWidth, yaw=Math.atan2(a.fwdX,a.fwdZ);
    const l0=[a.x-a.rightX*hw,a.y+0.025,a.z-a.rightZ*hw], r0=[a.x+a.rightX*hw,a.y+0.025,a.z+a.rightZ*hw];
    const l1=[b.x-b.rightX*hw,b.y+0.025,b.z-b.rightZ*hw], r1=[b.x+b.rightX*hw,b.y+0.025,b.z+b.rightZ*hw];
    scDeck.quad(l0,r0,r1,l1,[0,1,0],[0,a.dist*0.12],[1,a.dist*0.12],[1,b.dist*0.12],[0,b.dist*0.12],[1,1,1]);
    const fa=track.shortcutDeck==='timber'?wd:sd, th=0.72;
    const dl0=[l0[0],l0[1]-th,l0[2]], dr0=[r0[0],r0[1]-th,r0[2]], dl1=[l1[0],l1[1]-th,l1[2]], dr1=[r1[0],r1[1]-th,r1[2]];
    scStr.quad(dl0,dl1,l1,l0,null,undefined,undefined,undefined,undefined,fa);
    scStr.quad(r0,r1,dr1,dr0,null,undefined,undefined,undefined,undefined,fa);
    scStr.quad(dr0,dl0,dl1,dr1,[0,-1,0],undefined,undefined,undefined,undefined,fa);

    if (a.t>0.16 && a.t<0.84) {
      if (track.shortcutRoof==='coveredBridge') {
        if (!gableDoneStart){ putGable(a, hw, yaw); gableDoneStart=true; }
        if (i%4===0){
          for (const side of [-1,1]){
            const px=a.x+a.rightX*side*(hw+0.18), pz=a.z+a.rightZ*side*(hw+0.18);
            scStr.box(px, a.y+2.55, pz, 0.44, 5.1, 0.44, wood, yaw);
            scStr.box(px, a.y+0.6, pz, 0.56, 1.2, 0.56, sd, yaw);
          }
          scStr.box(a.x, a.y+5.05, a.z, hw*2+1.2, 0.34, 0.42, wd, yaw);
        }
        // Double-sided pitched crimson roof with sturdy wood eaves so it never looks paper-thin!
        const rL0=[a.x-a.rightX*(hw+0.95),a.y+4.95,a.z-a.rightZ*(hw+0.95)], rR0=[a.x+a.rightX*(hw+0.95),a.y+4.95,a.z+a.rightZ*(hw+0.95)], rP0=[a.x,a.y+7.45,a.z];
        const rL1=[b.x-b.rightX*(hw+0.95),b.y+4.95,b.z-b.rightZ*(hw+0.95)], rR1=[b.x+b.rightX*(hw+0.95),b.y+4.95,b.z+b.rightZ*(hw+0.95)], rP1=[b.x,b.y+7.45,b.z];
        scStr.quad(rL0,rP0,rP1,rL1,null,undefined,undefined,undefined,undefined,roof);
        scStr.quad(rP0,rR0,rR1,rP1,null,undefined,undefined,undefined,undefined,roof);
        scStr.quad(rP0,rL0,rL1,rP1,null,undefined,undefined,undefined,undefined,roofIn);
        scStr.quad(rR0,rP0,rP1,rR1,null,undefined,undefined,undefined,undefined,roofIn);
      } else if (track.shortcutRoof==='trestle') {
        for (const side of [-1,1]){
          const rx0=a.x+a.rightX*side*(hw+0.1), rz0=a.z+a.rightZ*side*(hw+0.1);
          const rx1=b.x+b.rightX*side*(hw+0.1), rz1=b.z+b.rightZ*side*(hw+0.1);
          scStr.quad([rx0,a.y+0.55,rz0],[rx1,b.y+0.55,rz1],[rx1,b.y+0.85,rz1],[rx0,a.y+0.85,rz0],null,undefined,undefined,undefined,undefined,wood);
          if (i%3===0){
            const gy=track.terrainHeight(rx0,rz0)-1.4, ph=Math.max(2.0,a.y-gy);
            scStr.box(rx0, gy+ph*0.5, rz0, 0.48, ph, 0.48, wd, yaw);
            scStr.box(rx0, a.y+0.5, rz0, 0.36, 1.0, 0.36, wood, yaw);
          }
        }
        if (i%3===0){
          const mg=track.terrainHeight(a.x,a.z)-1.4;
          scStr.box(a.x,(a.y+mg)*0.5,a.z,hw*2+0.4,0.38,0.38,wd,yaw);
        }
      } else if (track.shortcutRoof==='lanternViaduct') {
        for (const side of [-1,1]){
          const px=a.x+a.rightX*side*(hw+0.15), pz=a.z+a.rightZ*side*(hw+0.15);
          if (i%4===0){
            const gy=track.terrainHeight(px,pz)-1.5, ph=Math.max(2.0,a.y-gy);
            scStr.box(px,gy+ph*0.5,pz,0.74,ph,0.74,sd,yaw);
            scStr.box(px,a.y+1.3,pz,0.24,2.6,0.24,brass,0);
            scStr.box(px,a.y+2.7,pz,0.52,0.52,0.52,[1.0,0.86,0.42],0);
          }
          const rx1=b.x+b.rightX*side*(hw+0.15), rz1=b.z+b.rightZ*side*(hw+0.15);
          scStr.quad([px,a.y+0.3,pz],[rx1,b.y+0.3,rz1],[rx1,b.y+0.92,rz1],[px,a.y+0.92,pz],null,undefined,undefined,undefined,undefined,stone);
        }
      }
    } else if (track.shortcutRoof==='coveredBridge' && gableDoneStart && !gableDoneEnd && a.t>=0.84) {
      putGable(a, hw, yaw); gableDoneEnd=true;
    }
  }

  // Smooth organic terrain grid carved cleanly below every road & shortcut.
  const terr=new MB(), minX=-245, maxX=355, minZ=-265, maxZ=275, gx=88, gz=88;
  const sx=(maxX-minX)/gx, sz=(maxZ-minZ)/gz, H=[];
  for (let z=0;z<=gz;z++){ const row=[]; for (let x=0;x<=gx;x++) row.push(track.terrainHeight(minX+x*sx,minZ+z*sz)); H.push(row); }
  const vCol=(y)=>{
    if (y>22) return track.snowColor;
    if (y>11){ const t=Math.min(1,(y-11)/11); return track.terrainHigh.map((c,i)=>c*(1-t)+track.mountainColor[i]*t); }
    const t=Math.max(0,Math.min(1,(y-track.baseTerrainY+2.5)/10));
    return track.terrainLow.map((c,i)=>c*(1-t)+track.terrainHigh[i]*t);
  };
  for (let z=0;z<=gz;z++) for (let x=0;x<=gx;x++){
    const wx=minX+x*sx, wz=minZ+z*sz, wy=H[z][x];
    const nx=H[z][Math.max(0,x-1)]-H[z][Math.min(gx,x+1)], ny=2*Math.min(sx,sz), nz=H[Math.max(0,z-1)][x]-H[Math.min(gz,z+1)][x], nl=Math.hypot(nx,ny,nz)||1;
    terr.vert(wx,wy,wz,nx/nl,ny/nl,nz/nl,wx*0.032,wz*0.032,...vCol(wy));
  }
  const stride=gx+1;
  for (let z=0;z<gz;z++) for (let x=0;x<gx;x++){ const a=z*stride+x; terr.tri(a,a+stride,a+1); terr.tri(a+1,a+stride,a+stride+1); }

  const water=new MB();
  if (track.waterY!==null && track.waterRadius>0) {
    const y=track.waterY, cx=track.waterCenter[0], cz=track.waterCenter[1], r=track.waterRadius+14;
    water.quad([cx-r,y,cz-r],[cx-r,y,cz+r],[cx+r,y,cz+r],[cx+r,y,cz-r],[0,1,0],[0,0],[0,6],[6,6],[6,0],track.waterColor,0.92);
  }
  return { road:road.build(gl), curbs:curb.build(gl), skirts:skirt.build(gl), shortcutDeck:scDeck.build(gl), shortcutStruct:scStr.build(gl), terrain:terr.build(gl), water:(track.waterY!==null&&track.waterRadius>0)?water.build(gl):null };
}

export function buildKartMeshes(gl, racers) {
  const bodies = racers.map((r) => {
    const m=new MB(), p=hexToRgb(r.color), a=hexToRgb(r.accent), w=[0.96,0.96,0.98], d=[0.11,0.13,0.17], ch=[0.82,0.86,0.92], gd=[0.96,0.74,0.24];
    m.box(0,0.40,-0.05,1.56,0.26,2.38,d);
    m.sph(0,0.54,0.92,0.66,0.28,0.88,8,14,p,p);
    m.sph(0,0.66,0.26,0.62,0.28,0.72,7,12,p,a);
    m.box(0,0.78,0.88,0.24,0.08,1.06,w);
    m.box(0,0.79,0.35,0.18,0.08,0.52,gd);
    for (const s of [-1,1]){ m.sph(s*0.74,0.52,-0.1,0.30,0.26,0.95,8,12,p,p); m.box(s*0.84,0.56,-0.1,0.22,0.10,1.25,a); }
    m.sph(0,0.66,-0.78,0.56,0.30,0.58,7,12,d,p);
    for (const s of [-1,1]){ m.cyl(s*0.34,0.78,-1.28,0.11,0.14,0.62,10,d,ch,'z'); }
    for (const s of [-1,1]){ m.box(s*0.44,1.06,-1.16,0.08,0.62,0.22,d); m.box(s*0.92,1.38,-1.18,0.08,0.40,0.52,a); }
    m.box(0,1.36,-1.18,1.88,0.11,0.44,p); m.box(0,1.43,-1.22,1.82,0.04,0.16,gd);
    m.sph(0,1.02,-0.14,0.34,0.36,0.28,7,12,p,p);
    m.sph(0,1.54,-0.10,0.34,0.32,0.36,10,16,p,w);
    m.sph(0,1.56,0.14,0.28,0.14,0.22,6,12,[0.06,0.10,0.18],[0.14,0.26,0.46]);
    m.box(0,0.94,-0.98,0.44,0.24,0.06,w);
    return m.build(gl);
  });
  const wm=new MB();
  wm.cyl(0,0,0,0.38,0.38,0.36,14,[0.10,0.11,0.14],[0.15,0.16,0.19],'x');
  wm.cyl(0,0,0,0.24,0.24,0.39,12,[0.86,0.89,0.94],[0.95,0.97,1.0],'x');
  wm.box(0,0,0,0.41,0.07,0.42,[0.62,0.66,0.72]); wm.box(0,0,0,0.41,0.42,0.07,[0.62,0.66,0.72]);
  const sm=new MB();
  sm.quad([-0.12,0,0],[0.12,0,0],[0.10,-0.05,-0.64],[-0.10,-0.05,-0.64],[0,1,0]);
  sm.quad([0.12,0,0],[-0.12,0,0],[-0.10,-0.05,-0.64],[0.10,-0.05,-0.64],[0,-1,0]);
  return { bodies, wheel:wm.build(gl), scarf:sm.build(gl) };
}

export function buildCommonMeshes(gl) {
  const mkQ=(w,l)=>{ const m=new MB(); m.quad([-w/2,0,-l/2],[w/2,0,-l/2],[w/2,0,l/2],[-w/2,0,l/2],[0,1,0]); return m.build(gl); };
  const prism=new MB(); prism.box(0,0,0,1.32,1.32,1.32,[0.98,0.82,0.26]); prism.box(0,0,0,1.48,0.22,1.48,[1.0,0.95,0.72]); prism.box(0,0,0,0.22,1.48,1.48,[0.38,0.92,1.0]);
  const orb=new MB(); orb.sph(0,0,0,0.62,0.62,0.62,10,14,[0.04,0.70,1.0],[1.0,0.98,0.86]); orb.cyl(0,0,0,0.98,0.98,0.14,16,[0.98,0.76,0.22],[1.0,0.92,0.56],'y',false);
  const dome=new MB(); dome.sph(0,0.95,0,1.95,1.65,2.25,10,16,[0.32,0.86,1.0],[1.0,0.84,0.34]);
  const star=new MB(); for (let i=0;i<5;i++){ const a=(i/5)*Math.PI*2; star.box(Math.cos(a)*0.24,Math.sin(a)*0.24,0,0.18,0.42,0.14,[1.0,0.88,0.24]); }
  const pulse=new MB(); pulse.cyl(0,0.15,0,1,1,0.38,28,[0.20,0.92,1.0],[1.0,0.82,0.24],'y',false);

  // Grand checkered start/finish gantry with recessed dark housing so signage sits 0.22m proud (ZERO z-fighting!).
  const ga=new MB(), st=[0.76,0.72,0.66], br=[0.94,0.72,0.26], nv=[0.12,0.18,0.34];
  for (const s of [-1,1]){ ga.box(s*11.2,5.0,0,1.65,10.0,1.65,st); ga.box(s*11.2,0.8,0,2.2,1.6,2.2,br); ga.box(s*11.2,9.7,0,2.2,0.65,2.2,br); }
  ga.box(0,8.7,0,24.4,2.35,1.35,nv);
  ga.box(0,9.95,0,24.8,0.28,1.72,br); ga.box(0,7.45,0,24.8,0.28,1.72,br);
  const pod=new MB(); pod.sph(0,0,0,0.54,0.54,0.54,8,12,[1,1,1],[1,1,1]);
  const sgn=new MB();
  // Face -Z (seen from racers on starting grid looking toward +Z) & +Z (from behind).
  sgn.quad([9.4,-1.05,-0.92],[-9.4,-1.05,-0.92],[-9.4,1.05,-0.92],[9.4,1.05,-0.92],[0,0,-1],[0,1],[1,1],[1,0],[0,0]);
  sgn.quad([-9.4,-1.05,0.92],[9.4,-1.05,0.92],[9.4,1.05,0.92],[-9.4,1.05,0.92],[0,0,1],[0,1],[1,1],[1,0],[0,0]);

  const wmt=new MB();
  wmt.cyl(0,3.0,0,4.4,3.7,6.0,12,[0.56,0.54,0.52],[0.76,0.72,0.66]);
  wmt.cyl(0,8.8,0,3.7,2.6,5.8,12,[0.94,0.88,0.76],[0.96,0.92,0.82]);
  wmt.cyl(0,12.8,0,3.0,0.25,3.0,12,[0.74,0.20,0.16],[0.54,0.14,0.12]);
  wmt.box(0,2.2,3.9,1.6,3.4,0.6,[0.38,0.22,0.12]); wmt.box(0,7.6,3.2,1.1,1.4,0.5,[1.0,0.84,0.42]);
  const wms=new MB();
  for (let i=0;i<4;i++){
    const a=(i/4)*Math.PI*2, ca=Math.cos(a), sa=Math.sin(a), pt=(x,y,z)=>[x*ca-y*sa,x*sa+y*ca,z];
    wms.quad(pt(0.2,0.8,0),pt(0.2,8.6,0),pt(1.9,8.3,0.15),pt(1.5,1.8,0.15),[0,0,1],undefined,undefined,undefined,undefined,[0.97,0.93,0.82]);
    wms.quad(pt(0.2,8.6,0),pt(0.2,0.8,0),pt(1.5,1.8,0.15),pt(1.9,8.3,0.15),[0,0,-1],undefined,undefined,undefined,undefined,[0.90,0.86,0.74]);
    wms.quad(pt(-0.18,0,0.08),pt(0.22,0,0.08),pt(0.22,8.8,0.08),pt(-0.18,8.8,0.08),[0,0,1],undefined,undefined,undefined,undefined,[0.40,0.24,0.12]);
  }
  wms.cyl(0,0,0.1,0.65,0.65,0.8,10,[0.40,0.24,0.12],[0.94,0.74,0.28],'z');

  // Alpine chalet with closed cream gable triangles & double-sided crimson roof!
  const ch=new MB();
  ch.box(0,1.5,0,8.0,3.0,6.4,[0.62,0.59,0.56]);
  ch.box(0,4.2,0,8.4,2.8,6.8,[0.95,0.90,0.78]);
  for (const x of [-2.4,0,2.4]) ch.box(x,4.2,3.44,1.2,1.2,0.12,[1.0,0.84,0.40]);
  ch.fTri([4.2,5.6,3.4],[4.2,5.6,-3.4],[4.2,8.7,0],[0.95,0.90,0.78]);
  ch.fTri([-4.2,5.6,-3.4],[-4.2,5.6,3.4],[-4.2,8.7,0],[0.95,0.90,0.78]);
  ch.quad([-5.0,5.3,4.2],[5.0,5.3,4.2],[5.0,8.8,0],[-5.0,8.8,0],null,undefined,undefined,undefined,undefined,[0.78,0.20,0.17]);
  ch.quad([5.0,5.3,4.2],[-5.0,5.3,4.2],[-5.0,8.8,0],[5.0,8.8,0],null,undefined,undefined,undefined,undefined,[0.46,0.22,0.14]);
  ch.quad([5.0,5.3,-4.2],[-5.0,5.3,-4.2],[-5.0,8.8,0],[5.0,8.8,0],null,undefined,undefined,undefined,undefined,[0.68,0.17,0.15]);
  ch.quad([-5.0,5.3,-4.2],[5.0,5.3,-4.2],[5.0,8.8,0],[-5.0,8.8,0],null,undefined,undefined,undefined,undefined,[0.46,0.22,0.14]);
  ch.box(2.6,7.9,-1.6,1.0,2.8,1.0,[0.52,0.49,0.46]);

  const mkTree=(cl,chh,tall=false)=>{
    const m=new MB(); m.cyl(0,1.2,0,0.68,0.36,5.8,8,[0.34,0.20,0.10],[0.44,0.28,0.15]);
    if (tall){ m.sph(0,5.6,0,1.9,2.8,1.9,8,12,cl,chh); m.sph(0,8.4,0,1.35,2.5,1.35,8,10,cl,chh); m.sph(0,10.6,0,0.78,1.8,0.78,7,10,chh,chh); }
    else { m.sph(0,5.5,0,3.0,2.4,3.0,8,12,cl,chh); m.sph(1.8,4.8,1.1,2.1,1.8,2.1,7,10,cl,chh); m.sph(-1.7,5.0,-1.0,2.2,1.9,2.2,7,10,cl,chh); m.sph(-0.8,7.2,0.8,2.0,1.8,2.0,7,10,chh,chh); m.sph(1.1,6.9,-1.1,1.9,1.6,1.9,7,10,chh,chh); }
    return m.build(gl);
  };
  const trees={ oak:mkTree([0.14,0.46,0.17],[0.42,0.78,0.24]), cypress:mkTree([0.12,0.36,0.20],[0.26,0.56,0.26],true), mapleRed:mkTree([0.62,0.10,0.10],[0.96,0.26,0.16]), mapleGold:mkTree([0.78,0.42,0.06],[1.0,0.78,0.16]), mapleAmber:mkTree([0.70,0.22,0.08],[0.98,0.50,0.12]) };

  const ct=new MB(), cs=[0.44,0.42,0.52], ctm=[0.76,0.68,0.54], cg=[0.98,0.78,0.28], cc=[0.20,0.54,0.52];
  ct.box(0,5,0,11.2,10,11.2,cs); ct.box(0,10.2,0,12.2,0.9,12.2,ctm); ct.box(0,19.5,0,9.4,18,9.4,cs);
  for (const sx of [-1,1]) for (const sz of [-1,1]) ct.box(sx*4.9,19,sz*4.9,1.3,19,1.3,ctm);
  for (const s of [-1,1]){ ct.box(0,16.5,s*4.82,2.2,5.6,0.2,[1.0,0.80,0.36]); ct.box(s*4.82,16.5,0,0.2,5.6,2.2,[1.0,0.80,0.36]); }
  ct.box(0,32.5,0,10.6,8.6,10.6,ctm); ct.box(0,37.2,0,11.6,0.8,11.6,cg);
  ct.cyl(0,40.5,0,6.2,4.6,6.0,8,cc,[0.30,0.68,0.62]); ct.cyl(0,47,0,4.4,0.25,8.5,8,cc,cg); ct.sph(0,51.6,0,0.72,0.72,0.72,6,10,cg,cg);
  const dial=new MB(); dial.quad([-3.6,-3.6,0],[3.6,-3.6,0],[3.6,3.6,0],[-3.6,3.6,0],[0,0,1],[0,1],[1,1],[1,0],[0,0]);
  const gear=new MB(); gear.cyl(0,0,0,2,2,0.38,16,cg,[0.84,0.58,0.16],'z');
  for (let i=0;i<10;i++){ const a=(i/10)*Math.PI*2; gear.box(Math.cos(a)*2.25,Math.sin(a)*2.25,0,0.56,0.56,0.42,cg); }

  const arch=new MB(), as=[0.58,0.45,0.36], at=[0.70,0.55,0.40];
  for (const s of [-1,1]) arch.box(s*12.2,5.2,0,4.2,11.4,5.4,as);
  for (let i=0;i<=10;i++){ const ang=(i/10)*Math.PI; arch.box(Math.cos(ang)*11.8,8.4+Math.sin(ang)*5.2,0,4.4,2.8,5.8,i%2===0?as:at); }

  // Detailed grandstand with tiered benches, awning posts & cheering crowd!
  const gs=new MB();
  gs.box(0,1.2,0,4.8,2.4,16.2,[0.48,0.36,0.26]); gs.box(0,3.2,1.9,4.2,1.6,16.2,[0.58,0.44,0.32]);
  for (let i=0;i<18;i++){
    const z=-7.0+i*0.82, col=[[0.92,0.22,0.22],[0.98,0.82,0.24],[0.20,0.62,0.96],[0.96,0.95,0.90]][i%4];
    gs.sph(-0.8,2.95,z,0.36,0.38,0.36,5,8,col,col); gs.sph(0.9,4.55,z,0.36,0.38,0.36,5,8,col,col);
  }
  gs.quad([-3.4,6.2,-8.8],[3.6,7.6,-8.8],[3.6,7.6,8.8],[-3.4,6.2,8.8],[0,1,0],undefined,undefined,undefined,undefined,[0.86,0.20,0.20]);
  gs.quad([3.6,7.6,-8.8],[-3.4,6.2,-8.8],[-3.4,6.2,8.8],[3.6,7.6,8.8],[0,-1,0],undefined,undefined,undefined,undefined,[0.62,0.16,0.16]);
  gs.box(-3.2,6.1,0,0.35,0.55,17.8,[0.96,0.92,0.82]);
  for (const z of [-7.8,0,7.8]){ gs.box(-2.2,3.8,z,0.28,5.4,0.28,[0.95,0.92,0.86]); gs.box(2.6,4.6,z,0.28,6.2,0.28,[0.95,0.92,0.86]); }

  const lp=new MB(); lp.cyl(0,2.8,0,0.26,0.14,5.6,8,[0.16,0.18,0.24],[0.26,0.30,0.36]); lp.sph(0,5.8,0,0.46,0.50,0.46,7,10,[1.0,0.82,0.34],[1.0,0.96,0.78]);

  // Natural multi-ridge mountain massif (wide overlapping rocky shoulders + snow caps, zero cracks!).
  const pk=new MB(), rock=[0.32,0.40,0.54], rockD=[0.24,0.30,0.44], snow=[0.93,0.96,1.0];
  const ridge=(ox,oz,rx,rz,h)=>{
    const seg=10, ptsB=[], ptsM=[];
    for (let i=0;i<seg;i++){
      const a=(i/seg)*Math.PI*2, w=0.86+Math.sin(i*2.1)*0.16;
      ptsB.push([ox+Math.cos(a)*rx*w, -2, oz+Math.sin(a)*rz*w]);
      ptsM.push([ox+Math.cos(a)*rx*0.46*w, h*0.64, oz+Math.sin(a)*rz*0.46*w]);
    }
    const tip=[ox, h, oz];
    for (let i=0;i<seg;i++){
      const j=(i+1)%seg, c=i%2===0?rock:rockD;
      pk.fTri(ptsB[i],ptsB[j],ptsM[j],c); pk.fTri(ptsB[i],ptsM[j],ptsM[i],c); pk.fTri(ptsM[i],ptsM[j],tip,snow);
    }
  };
  ridge(0,0,66,54,48); ridge(-38,14,48,40,34); ridge(36,-10,50,42,38);

  return {
    quadUnit:mkQ(1,1), itemPrism:prism.build(gl), seekerOrb:orb.build(gl), shieldDome:dome.build(gl), dizzyStar:star.build(gl), pulseRing:pulse.build(gl),
    gantry:ga.build(gl), lightPod:pod.build(gl), gantrySign:sgn.build(gl), windmillTower:wmt.build(gl), windmillSails:wms.build(gl),
    chalet:ch.build(gl), trees, clocktower:ct.build(gl), clockDial:dial.build(gl), brassGear:gear.build(gl), stoneArch:arch.build(gl), grandstand:gs.build(gl), lamp:lp.build(gl), peak:pk.build(gl),
  };
}
