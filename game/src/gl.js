// WebGL2 shader core: ACES-tonemapped Blinn-Phong + Fresnel rim shader,
// painterly sky dome w/ pinpoint stars & cumulus clouds, additive glow FX, procedural textures.

function compileShader(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
  return s;
}

function linkProgram(gl, vs, fs) {
  const p = gl.createProgram();
  gl.attachShader(p, compileShader(gl, gl.VERTEX_SHADER, vs));
  gl.attachShader(p, compileShader(gl, gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  return p;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const WORLD_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNorm;
layout(location=2) in vec2 aUv;
layout(location=3) in vec4 aColor;
uniform mat4 uModel, uViewProj;
uniform vec2 uUvScroll;
out vec3 vWorldPos, vNorm;
out vec2 vUv;
out vec4 vColor;
void main() {
  vec4 wp = uModel * vec4(aPos, 1.0);
  vWorldPos = wp.xyz;
  vNorm = normalize(mat3(uModel) * aNorm);
  vUv = aUv + uUvScroll;
  vColor = aColor;
  gl_Position = uViewProj * wp;
}`;

const WORLD_FS = `#version 300 es
precision highp float;
in vec3 vWorldPos, vNorm;
in vec2 vUv;
in vec4 vColor;
uniform sampler2D uTex;
uniform vec3 uTint, uCamPos, uSunDir, uSunColor, uAmbSky, uAmbGround, uFogColor, uRimColor;
uniform float uFogDensity, uSpecStrength, uShininess, uRimStrength, uEmissive, uAlpha, uIsWater, uTime;
out vec4 fragColor;
vec3 aces(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}
void main() {
  vec4 tex = texture(uTex, vUv);
  vec3 srgb = tex.rgb * vColor.rgb * uTint;
  vec3 base = pow(max(srgb, vec3(0.0)), vec3(1.85));
  vec3 n = normalize(vNorm);
  if (uIsWater > 0.5) {
    float r1 = sin(vWorldPos.x * 0.25 + uTime * 1.9) * cos(vWorldPos.z * 0.22 - uTime * 1.3);
    float r2 = sin((vWorldPos.x - vWorldPos.z) * 0.39 + uTime * 2.5);
    n = normalize(vec3(r1 * 0.14 + r2 * 0.08, 1.0, r2 * 0.12 - r1 * 0.07));
    base += vec3(0.02, 0.06, 0.10) * (0.5 + 0.5 * r1);
  }
  vec3 l = normalize(uSunDir);
  vec3 v = normalize(uCamPos - vWorldPos);
  float ndl = max(dot(n, l), 0.0);
  vec3 hemi = mix(uAmbGround, uAmbSky, n.y * 0.5 + 0.5) * 0.72;
  vec3 lit = base * (hemi + uSunColor * ndl * 1.18);
  vec3 h = normalize(l + v);
  float spec = pow(max(dot(n, h), 0.0), uShininess) * uSpecStrength * 0.58 * (0.35 + 0.65 * ndl);
  float rim = pow(1.0 - max(dot(n, v), 0.0), 3.4) * uRimStrength * 0.42;
  vec3 col = pow(aces(lit + uSunColor * spec + uRimColor * rim), vec3(1.0 / 2.05));
  col = mix(col, srgb, uEmissive);
  float dist = length(vWorldPos - uCamPos);
  float fog = clamp(1.0 - exp(-pow(dist * uFogDensity, 1.42)), 0.0, 1.0);
  col = mix(col, uFogColor, fog * (1.0 - uEmissive * 0.66));
  fragColor = vec4(col, tex.a * vColor.a * uAlpha);
}`;

const SKY_VS = `#version 300 es
precision highp float;
layout(location=0) in vec2 aPos;
out vec2 vClip;
void main() { vClip = aPos; gl_Position = vec4(aPos, 0.9999, 1.0); }`;

const SKY_FS = `#version 300 es
precision highp float;
in vec2 vClip;
uniform vec3 uCamFwd, uCamRight, uCamUp, uSkyTop, uSkyMid, uSkyHorizon, uSunDir, uSunColor;
uniform float uTanHalfFov, uAspect, uIsNight, uTime;
out vec4 fragColor;
float h21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.12);
  return fract(p.x * p.y);
}
void main() {
  vec3 d = normalize(uCamFwd + uCamRight * (vClip.x * uAspect * uTanHalfFov) + uCamUp * (vClip.y * uTanHalfFov));
  float h = clamp(d.y, -0.1, 1.0);
  vec3 col = mix(uSkyHorizon, uSkyMid, smoothstep(0.0, 0.24, h));
  col = mix(col, uSkyTop, smoothstep(0.18, 0.72, h));
  if (d.y > 0.02) {
    vec2 cuv = d.xz / (d.y + 0.18);
    float w = sin(cuv.x * 1.1 + uTime * 0.02) * cos(cuv.y * 0.9 - uTime * 0.012)
            + sin(cuv.x * 2.2 - cuv.y * 1.8) * 0.45
            + cos(cuv.x * 3.9 + cuv.y * 2.9) * 0.22;
    float cl = smoothstep(0.28, 0.92, w) * smoothstep(0.02, 0.18, d.y) * smoothstep(0.92, 0.30, d.y);
    vec3 cCol = mix(uSkyHorizon + vec3(0.06), vec3(1.0, 0.97, 0.93), 0.78 - uIsNight * 0.62);
    col = mix(col, cCol, cl * (uIsNight > 0.5 ? 0.16 : 0.34));
  }
  if (uIsNight > 0.5 && d.y > 0.05) {
    vec2 suv = d.xz / (d.y + 0.24) * 26.0;
    vec2 cell = floor(suv), f = fract(suv) - 0.5;
    float st = h21(cell);
    if (st > 0.88) {
      vec2 off = vec2(h21(cell + 7.1), h21(cell + 13.7)) - 0.5;
      float r = length(f - off * 0.55);
      float dot = smoothstep(0.075, 0.012, r);
      float tw = 0.62 + 0.38 * sin(uTime * 3.1 + st * 80.0);
      col += mix(vec3(0.95, 0.93, 1.0), vec3(1.0, 0.88, 0.68), fract(st * 19.0)) * dot * tw * smoothstep(0.05, 0.22, d.y);
    }
  }
  float sDot = max(dot(d, normalize(uSunDir)), 0.0);
  float halo = pow(sDot, 22.0) * 0.22 + pow(sDot, 96.0) * 0.34;
  float disc = smoothstep(0.9978, 0.9992, sDot);
  col += uSunColor * halo * (uIsNight > 0.5 ? 0.32 : 0.45);
  col = mix(col, mix(uSunColor, vec3(1.0), 0.72), disc);
  fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;

const FX_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec2 aUv;
layout(location=2) in vec4 aColor;
uniform mat4 uViewProj;
out vec2 vUv;
out vec4 vColor;
void main() { vUv = aUv; vColor = aColor; gl_Position = uViewProj * vec4(aPos, 1.0); }`;

const FX_FS = `#version 300 es
precision highp float;
in vec2 vUv;
in vec4 vColor;
uniform sampler2D uTex;
out vec4 fragColor;
void main() { vec4 t = texture(uTex, vUv); fragColor = vec4(t.rgb * vColor.rgb, t.a * vColor.a); }`;

function makeTex(gl, w, h, draw, repeat = true) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
  return t;
}

export function createRadialGlowTexture(gl) {
  return makeTex(gl, 128, 128, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 1, w / 2, h / 2, w / 2);
    g.addColorStop(0.0, 'rgba(255,255,255,1)');
    g.addColorStop(0.22, 'rgba(255,255,255,0.86)');
    g.addColorStop(0.54, 'rgba(255,255,255,0.24)');
    g.addColorStop(1.0, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }, false);
}

export function createGLContext(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, preserveDrawingBuffer: true });
  if (!gl) throw new Error('WebGL2 is required.');
  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.CULL_FACE);
  gl.cullFace(gl.BACK);

  const worldProg = linkProgram(gl, WORLD_VS, WORLD_FS);
  const skyProg = linkProgram(gl, SKY_VS, SKY_FS);
  const fxProg = linkProgram(gl, FX_VS, FX_FS);
  const locs = (p, names) => Object.fromEntries(names.map((n) => [n, gl.getUniformLocation(p, n)]));

  const textures = {
    white: makeTex(gl, 4, 4, (ctx) => { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, 4, 4); }),
    asphalt: makeTex(gl, 256, 256, (ctx, w, h) => {
      const rnd = mulberry32(4201);
      ctx.fillStyle = '#424959';
      ctx.fillRect(0, 0, w, h);
      // Soft twin rubber racing-line wear lanes.
      const g = ctx.createLinearGradient(0, 0, w, 0);
      g.addColorStop(0.0, 'rgba(18,22,30,0.34)');
      g.addColorStop(0.24, 'rgba(16,19,26,0.22)');
      g.addColorStop(0.40, 'rgba(84,92,108,0.10)');
      g.addColorStop(0.50, 'rgba(28,32,42,0.18)');
      g.addColorStop(0.60, 'rgba(84,92,108,0.10)');
      g.addColorStop(0.76, 'rgba(16,19,26,0.22)');
      g.addColorStop(1.0, 'rgba(18,22,30,0.34)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      // True pseudo-random micro-aggregate grain (zero polka-dot lattice!).
      for (let i = 0; i < 6500; i++) {
        const x = rnd() * w, y = rnd() * h;
        const lum = rnd() > 0.5 ? 255 : 14;
        ctx.fillStyle = `rgba(${lum},${lum},${lum},${0.025 + rnd() * 0.05})`;
        ctx.fillRect(x, y, 1 + rnd() * 2, 1 + rnd() * 2);
      }
      ctx.fillStyle = '#f6f3ea';
      ctx.fillRect(6, 0, 9, h);
      ctx.fillRect(w - 15, 0, 9, h);
      ctx.fillStyle = 'rgba(250,224,145,0.42)';
      ctx.fillRect(w / 2 - 3, 24, 6, 86);
      ctx.fillRect(w / 2 - 3, 152, 6, 80);
    }),
    cobble: makeTex(gl, 256, 256, (ctx, w, h) => {
      const rnd = mulberry32(8111);
      ctx.fillStyle = '#534538';
      ctx.fillRect(0, 0, w, h);
      const rows = 8, cols = 6, rh = h / rows, cw = w / cols;
      for (let r = 0; r < rows; r++) {
        const shift = (r % 2) * (cw * 0.5);
        for (let c = -1; c <= cols; c++) {
          const s = 142 + Math.floor((rnd() - 0.5) * 44);
          ctx.fillStyle = `rgb(${s + 22},${s + 8},${s - 10})`;
          ctx.fillRect(c * cw + shift + 3, r * rh + 3, cw - 6, rh - 6);
          ctx.fillStyle = 'rgba(255,244,218,0.16)';
          ctx.fillRect(c * cw + shift + 4, r * rh + 4, cw - 8, 5);
        }
      }
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(5, 0, 8, h);
      ctx.fillRect(w - 13, 0, 8, h);
    }),
    timber: makeTex(gl, 256, 256, (ctx, w, h) => {
      const rnd = mulberry32(5521);
      ctx.fillStyle = '#361e10';
      ctx.fillRect(0, 0, w, h);
      const ph = h / 10;
      for (let i = 0; i < 10; i++) {
        const t = 146 + Math.floor((rnd() - 0.5) * 32);
        ctx.fillStyle = `rgb(${t + 36},${t - 10},${Math.floor(t * 0.44)})`;
        ctx.fillRect(0, i * ph + 2, w, ph - 4);
        for (let s = 0; s < 5; s++) {
          ctx.fillStyle = 'rgba(56,28,12,0.18)';
          ctx.fillRect(0, i * ph + 4 + rnd() * (ph - 8), w, 1.5);
        }
        ctx.fillStyle = 'rgba(34,18,10,0.8)';
        ctx.fillRect(20, i * ph + ph * 0.5 - 2, 5, 5);
        ctx.fillRect(w - 25, i * ph + ph * 0.5 - 2, 5, 5);
      }
      ctx.fillStyle = '#f8c55c';
      ctx.fillRect(4, 0, 8, h);
      ctx.fillRect(w - 12, 0, 8, h);
    }),
    terrain: makeTex(gl, 256, 256, (ctx, w, h) => {
      // Smooth organic mottled meadow/soil texture using seeded PRNG (ZERO stripes!).
      const rnd = mulberry32(9307);
      ctx.fillStyle = '#ececec';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 240; i++) {
        const x = rnd() * w, y = rnd() * h, rad = 14 + rnd() * 34;
        const g = ctx.createRadialGradient(x, y, 1, x, y, rad);
        const shade = rnd() > 0.5 ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.065)';
        g.addColorStop(0, shade);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill();
      }
    }),
    checkers: makeTex(gl, 256, 128, (ctx, w, h) => {
      for (let y = 0; y < 4; y++) for (let x = 0; x < 8; x++) {
        ctx.fillStyle = (x + y) % 2 === 0 ? '#fcfaf2' : '#181c28';
        ctx.fillRect(x * 32, y * 32, 32, 32);
      }
    }),
    gridBox: makeTex(gl, 128, 128, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(255,250,232,0.92)';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(14, h - 10); ctx.lineTo(14, 14); ctx.lineTo(w - 14, 14); ctx.lineTo(w - 14, h - 10);
      ctx.stroke();
    }, false),
    chevron: makeTex(gl, 128, 256, (ctx, w, h) => {
      ctx.fillStyle = 'rgba(10,36,64,0.78)';
      ctx.fillRect(0, 0, w, h);
      for (let k = 0; k < 3; k++) {
        const yy = 46 + k * 84;
        const g = ctx.createLinearGradient(0, yy - 28, 0, yy + 36);
        g.addColorStop(0, '#00f5ff'); g.addColorStop(0.55, '#fff6a6'); g.addColorStop(1, '#ff9f1c');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(10, yy + 22); ctx.lineTo(w / 2, yy - 24); ctx.lineTo(w - 10, yy + 22);
        ctx.lineTo(w - 10, yy + 44); ctx.lineTo(w / 2, yy - 2); ctx.lineTo(10, yy + 44);
        ctx.closePath(); ctx.fill();
      }
    }),
    radialGlow: createRadialGlowTexture(gl),
    contactShadow: makeTex(gl, 128, 128, (ctx, w, h) => {
      const g = ctx.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w / 2);
      g.addColorStop(0.0, 'rgba(6,10,18,0.76)');
      g.addColorStop(0.62, 'rgba(6,10,18,0.38)');
      g.addColorStop(1.0, 'rgba(6,10,18,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    }, false),
    sapWarn: makeTex(gl, 256, 256, (ctx, w, h) => {
      const cx = w / 2, cy = h / 2;
      ctx.clearRect(0, 0, w, h);
      for (let i = 0; i < 16; i++) {
        ctx.beginPath(); ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, 120, (i / 16) * Math.PI * 2, ((i + 1) / 16) * Math.PI * 2);
        ctx.closePath();
        ctx.fillStyle = i % 2 === 0 ? '#ffd000' : '#141414';
        ctx.fill();
      }
      ctx.beginPath(); ctx.arc(cx, cy, 94, 0, Math.PI * 2);
      ctx.fillStyle = '#2d1205'; ctx.fill();
      const g = ctx.createRadialGradient(cx - 18, cy - 20, 8, cx, cy, 86);
      g.addColorStop(0, '#a8470e'); g.addColorStop(0.45, '#461a05'); g.addColorStop(1, '#1a0903');
      ctx.fillStyle = g;
      ctx.beginPath();
      for (let i = 0; i <= 32; i++) {
        const a = (i / 32) * Math.PI * 2;
        const r = 74 + Math.sin(a * 5) * 9 + Math.cos(a * 3) * 7;
        const px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,220,145,0.5)';
      ctx.beginPath(); ctx.ellipse(cx - 24, cy - 26, 22, 11, -0.5, 0, Math.PI * 2); ctx.fill();
    }, false),
    lockRing: makeTex(gl, 256, 256, (ctx, w, h) => {
      const cx = w / 2, cy = h / 2;
      ctx.clearRect(0, 0, w, h);
      ctx.strokeStyle = '#ff2f3d'; ctx.lineWidth = 15;
      ctx.beginPath(); ctx.arc(cx, cy, 98, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 6; ctx.setLineDash([22, 14]);
      ctx.beginPath(); ctx.arc(cx, cy, 78, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        ctx.strokeStyle = '#fff5c0'; ctx.lineWidth = 11;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * 60, cy + Math.sin(a) * 60);
        ctx.lineTo(cx + Math.cos(a) * 118, cy + Math.sin(a) * 118);
        ctx.stroke();
      }
    }, false),
    clockDial: makeTex(gl, 256, 256, (ctx, w, h) => {
      const cx = w / 2, cy = h / 2;
      const g = ctx.createRadialGradient(cx, cy, 8, cx, cy, 126);
      g.addColorStop(0, '#fff9db'); g.addColorStop(0.75, '#f6c85f'); g.addColorStop(1, '#c47b1d');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, 124, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#2d1c08'; ctx.lineWidth = 10; ctx.stroke();
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        ctx.strokeStyle = '#2b1a09'; ctx.lineWidth = i % 3 === 0 ? 9 : 5;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * 82, cy + Math.sin(a) * 82);
        ctx.lineTo(cx + Math.cos(a) * 108, cy + Math.sin(a) * 108);
        ctx.stroke();
      }
      // Classic clock hands at 11:55 for festival excitement.
      ctx.strokeStyle = '#1f1306'; ctx.lineWidth = 10; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx - 22, cy - 52); ctx.stroke();
      ctx.lineWidth = 7;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx - 44, cy - 84); ctx.stroke();
      ctx.fillStyle = '#2b1a09'; ctx.beginPath(); ctx.arc(cx, cy, 12, 0, Math.PI * 2); ctx.fill();
    }, false),
    skid: makeTex(gl, 64, 64, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, w, 0);
      g.addColorStop(0, 'rgba(12,12,16,0)'); g.addColorStop(0.2, 'rgba(12,12,16,0.88)');
      g.addColorStop(0.8, 'rgba(12,12,16,0.88)'); g.addColorStop(1, 'rgba(12,12,16,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    }, false),
  };

  const makeBanner = (title) => makeTex(gl, 640, 108, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#182442'); grad.addColorStop(1, '#0c1324');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);
    const sq = 18;
    for (let y = 0; y < h / sq; y++) for (let x = 0; x < 3; x++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? '#fcf8ec' : '#181c28';
      ctx.fillRect(x * sq, y * sq, sq, sq);
      ctx.fillRect(w - (x + 1) * sq, y * sq, sq, sq);
    }
    ctx.strokeStyle = '#f6c85f'; ctx.lineWidth = 6; ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.font = '900 32px "Trebuchet MS", system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffdf85'; ctx.fillText(title, w / 2, h / 2 + 2);
  }, false);

  const skyVao = gl.createVertexArray();
  gl.bindVertexArray(skyVao);
  const skyBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, skyBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);

  return {
    gl, worldProg, skyProg, fxProg, skyVao, textures, makeBanner,
    worldU: locs(worldProg, ['uModel','uViewProj','uUvScroll','uTex','uTint','uCamPos','uSunDir','uSunColor','uAmbSky','uAmbGround','uFogColor','uFogDensity','uSpecStrength','uShininess','uRimStrength','uRimColor','uEmissive','uAlpha','uIsWater','uTime']),
    skyU: locs(skyProg, ['uCamFwd','uCamRight','uCamUp','uTanHalfFov','uAspect','uSkyTop','uSkyMid','uSkyHorizon','uSunDir','uSunColor','uIsNight','uTime']),
    fxU: locs(fxProg, ['uViewProj','uTex']),
  };
}

export function uploadMesh(gl, data) {
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const vbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, data.vertices, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 48, 0);
  gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 48, 12);
  gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 48, 24);
  gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 4, gl.FLOAT, false, 48, 32);
  const ibo = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, data.indices, gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  return { vao, count: data.indices.length, vbo, ibo };
}
