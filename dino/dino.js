/* =====================================================================
   DİNO ADASI — Alpasya açık dünya dinozor oyunu
   Three.js r160 (global THREE) + GLTFLoader/SkeletonUtils (dino/gltf.min.js)
   Modeller: dino/*.glb (Alpasya için Blender'da prosedürel üretildi)
   ===================================================================== */
(function () {
'use strict';
const T = window.THREE;
const BASE = (document.currentScript && document.currentScript.src) ? document.currentScript.src.replace(/[^/]*$/, '') : 'dino/';
const SAVE_KEY = 'alpasya_dino_v1';
const MODEL_V = 1;
const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const angDiff = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
const rand = (a = 0, b = 1) => a + Math.random() * (b - a);

/* ---------------- tohumlu gürültü ---------------- */
function mulberry(s) { return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const PERM = (() => { const r = mulberry(7331), p = Array.from({ length: 256 }, (_, i) => i); for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; } return p.concat(p); })();
function grad(h, x, y) { const g = h & 7; const u = g < 4 ? x : y, v = g < 4 ? y : x; return ((g & 1) ? -u : u) + ((g & 2) ? -2 * v : 2 * v); }
function noise2(x, y) {
  const X = Math.floor(x) & 255, Y = Math.floor(y) & 255; x -= Math.floor(x); y -= Math.floor(y);
  const u = x * x * (3 - 2 * x), v = y * y * (3 - 2 * y);
  const a = PERM[X] + Y, b = PERM[X + 1] + Y;
  return lerp(lerp(grad(PERM[a], x, y), grad(PERM[b], x - 1, y), u), lerp(grad(PERM[a + 1], x, y - 1), grad(PERM[b + 1], x - 1, y - 1), u), v) * 0.25;
}
function fbm(x, y, o = 5) { let s = 0, a = 1, f = 1, n = 0; for (let i = 0; i < o; i++) { s += noise2(x * f, y * f) * a; n += a; a *= 0.5; f *= 2.03; } return s / n; }

/* ---------------- dünya düzeni ---------------- */
const WORLD = 1600, GRID = 256, CELL = WORLD / GRID, HALF = WORLD / 2;
const SITES = {
  heli: { x: 330, z: 470, r: 34, h: 9, name: 'Helikopter Pisti', i: '🚁' },
  station: { x: 40, z: 330, r: 40, h: 14, name: 'Korucu İstasyonu', i: '🏠' },
  hatch: { x: -270, z: 170, r: 34, h: 16, name: 'Kuluçka Merkezi', i: '🥚' },
  nest: { x: 270, z: -300, r: 26, h: 34, name: 'T-rex Yuvası', i: '🪺' },
};
const VOLC = { x: -10, z: -470 };
const LAKE = { x: 230, z: -20, r: 115, h: 7 };
const ROAD = [[330, 470], [190, 420], [40, 330], [-90, 300], [-200, 230], [-270, 170], [-330, 60], [-300, -80], [-170, -160], [-20, -150], [110, -120], [200, -170], [270, -260],
  [360, -150], [380, 0], [370, 140], [330, 260], [250, 330], [190, 420]];
const FOREST = { x: -380, z: -60, r: 260 };

const Terrain = {
  h: null, raw: null,
  build() {
    const N = GRID + 1, raw = new Float32Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = -HALF + i * CELL, z = -HALF + j * CELL;
      let h = 16 + fbm(x * 0.0022, z * 0.0022, 5) * 52 + fbm(x * 0.011 + 40, z * 0.011, 3) * 7;
      const r = Math.hypot(x * 0.92, z * 0.88) / HALF;
      // batı yamaçları (kayalık sahil)
      if (x < -380) h += smooth(-380, -600, x) * 26 * (0.6 + fbm(z * 0.01, 3.3, 2));
      const edge = smooth(0.74, 0.97, r); h = h * (1 - edge) - edge * 22;
      const dv = Math.hypot(x - VOLC.x, z - VOLC.z);
      h += 210 * Math.exp(-((dv / 175) ** 2)) + 40 * Math.exp(-((dv / 320) ** 2));
      if (dv < 52) h -= (52 - dv) * 1.9;
      const dl = Math.hypot(x - LAKE.x, (z - LAKE.z) * 1.25);
      if (dl < LAKE.r * 1.7) h = lerp(h, LAKE.h - 5 + dl / LAKE.r * 4, smooth(LAKE.r * 1.7, LAKE.r * 0.85, dl));
      raw[j * N + i] = h;
    }
    // yol ve alan düzleştirme
    const blur = new Float32Array(N * N), R = 4;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      let s = 0, c = 0;
      for (let b = -R; b <= R; b += 2) for (let a = -R; a <= R; a += 2) { const ii = clamp(i + a, 0, N - 1), jj = clamp(j + b, 0, N - 1); s += raw[jj * N + ii]; c++; }
      blur[j * N + i] = s / c;
    }
    const h = new Float32Array(N * N), road = new Float32Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = -HALF + i * CELL, z = -HALF + j * CELL, k = j * N + i;
      const rd = roadDist(x, z); const rm = smooth(13, 5, rd); road[k] = smooth(7, 3.5, rd);
      let v = lerp(raw[k], Math.max(blur[k], LAKE.h + 1.5), rm);
      for (const s of Object.values(SITES)) { const d = Math.hypot(x - s.x, z - s.z); v = lerp(v, s.h, smooth(s.r * 1.9, s.r, d)); }
      h[k] = v;
    }
    this.h = h; this.road = road; this.N = N;
  },
  height(x, z) {
    const fx = clamp((x + HALF) / CELL, 0, GRID - 0.001), fz = clamp((z + HALF) / CELL, 0, GRID - 0.001);
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, N = this.N, h = this.h;
    const a = h[j * N + i], b = h[j * N + i + 1], c = h[(j + 1) * N + i], d = h[(j + 1) * N + i + 1];
    // üçgen eşleşmesi (PlaneGeometry köşegeni)
    return u + v <= 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
  },
  normal(x, z) { const e = 2; const hx = this.height(x + e, z) - this.height(x - e, z), hz = this.height(x, z + e) - this.height(x, z - e); return new T.Vector3(-hx, 2 * e, -hz).normalize(); },
  roadAt(x, z) { const fx = clamp(Math.round((x + HALF) / CELL), 0, GRID), fz = clamp(Math.round((z + HALF) / CELL), 0, GRID); return this.road[fz * this.N + fx]; },
};
function roadDist(x, z) {
  let m = 1e9;
  for (let i = 0; i < ROAD.length - 1; i++) {
    const [ax, az] = ROAD[i], [bx, bz] = ROAD[i + 1], dx = bx - ax, dz = bz - az;
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1); const d = Math.hypot(x - ax - dx * t, z - az - dz * t);
    if (d < m) m = d;
  }
  return m;
}
const forestAt = (x, z) => clamp(smooth(FOREST.r, FOREST.r * 0.55, Math.hypot(x - FOREST.x, z - FOREST.z)) * 0.9 + (fbm(x * 0.006 + 9, z * 0.006, 3) - 0.05) * 1.6, 0, 1);

/* ---------------- dokular (tuval) ---------------- */
function canvasTex(w, h, draw, rep) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; if (rep) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rep, rep); }
  t.anisotropy = 4; return t;
}
function detailTex() {
  return canvasTex(256, 256, (g, w, h) => {
    const id = g.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const n = fbm(x / 18, y / 18, 4) * 0.5 + fbm(x / 4.5 + 7, y / 4.5, 2) * 0.35 + (Math.random() - 0.5) * 0.12;
      const v = clamp(208 + n * 120, 150, 255), k = (y * w + x) * 4; id.data[k] = v; id.data[k + 1] = v; id.data[k + 2] = v; id.data[k + 3] = 255;
    }
    g.putImageData(id, 0, 0);
  }, 180);
}
function grassTex() {
  return canvasTex(128, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) {
      const x = rand(8, w - 8), bh = rand(h * 0.35, h * 0.95), lean = rand(-18, 18), c = Math.floor(rand(150, 215));
      g.strokeStyle = `rgb(${Math.floor(c * 0.62)},${c},${Math.floor(c * 0.32)})`; g.lineWidth = rand(2.5, 5);
      g.beginPath(); g.moveTo(x, h); g.quadraticCurveTo(x + lean * 0.3, h - bh * 0.6, x + lean, h - bh); g.stroke();
    }
  });
}
function eggTex(red) {
  return canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = red ? '#e9d6c0' : '#efe6d2'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < (red ? 90 : 50); i++) { g.fillStyle = red ? `rgba(${150 + rand(0, 60)},40,30,${rand(0.4, 0.9)})` : `rgba(110,90,60,${rand(0.2, 0.6)})`; g.beginPath(); g.ellipse(rand(0, w), rand(0, h), rand(1.5, 6), rand(1, 4), rand(0, 3), 0, TAU); g.fill(); }
  });
}

/* ---------------- ses (WebAudio sentez) ---------------- */
const Audio_ = {
  ctx: null, master: null, eng: null,
  init() {
    try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
    const c = this.ctx; this.master = c.createGain(); this.master.gain.value = this.muted() ? 0 : 0.8; this.master.connect(c.destination);
    const len = c.sampleRate * 2, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1; this.noise = buf;
    // motor
    const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 40;
    const o2 = c.createOscillator(); o2.type = 'square'; o2.frequency.value = 20;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 380; const g = c.createGain(); g.gain.value = 0;
    const g2 = c.createGain(); g2.gain.value = 0.35; o2.connect(g2); g2.connect(f);
    o.connect(f); f.connect(g); g.connect(this.master); o.start(); o2.start(); this.eng = { o, o2, f, g };
    // ortam (rüzgâr)
    const n = c.createBufferSource(); n.buffer = buf; n.loop = true; const nf = c.createBiquadFilter(); nf.type = 'lowpass'; nf.frequency.value = 500;
    const ng = c.createGain(); ng.gain.value = 0.04; n.connect(nf); nf.connect(ng); ng.connect(this.master); n.start(); this.amb = { ng, nf };
  },
  muted() { return !!(window.Sound && window.Sound.muted); },
  resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); },
  setMute() { if (this.master) this.master.gain.value = this.muted() ? 0 : 0.8; },
  engine(speed, thr) { if (!this.eng) return; const t = this.ctx.currentTime; this.eng.o.frequency.setTargetAtTime(38 + Math.abs(speed) * 5.5 + thr * 12, t, 0.1); this.eng.o2.frequency.setTargetAtTime(19 + Math.abs(speed) * 2.6, t, 0.1); this.eng.g.gain.setTargetAtTime(0.05 + Math.abs(thr) * 0.07 + Math.abs(speed) * 0.003, t, 0.15); },
  stopEngine() { if (this.eng) this.eng.g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.1); },
  env(node, t0, a, d, peak) { node.gain.setValueAtTime(0.0001, t0); node.gain.exponentialRampToValueAtTime(peak, t0 + a); node.gain.exponentialRampToValueAtTime(0.0001, t0 + a + d); },
  roar(vol = 1, big = 1) {
    if (!this.ctx || vol < 0.03) return; const c = this.ctx, t = c.currentTime, dur = 1.4 + big * 0.9;
    const n = c.createBufferSource(); n.buffer = this.noise; const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.2;
    bp.frequency.setValueAtTime(260 / big, t); bp.frequency.linearRampToValueAtTime(520 / big, t + 0.4); bp.frequency.linearRampToValueAtTime(180 / big, t + dur);
    const g = c.createGain(); this.env(g, t, 0.15, dur, 0.9 * vol); n.connect(bp); bp.connect(g); g.connect(this.master); n.start(t); n.stop(t + dur + 0.2);
    const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(95 / big, t); o.frequency.linearRampToValueAtTime(130 / big, t + 0.35); o.frequency.exponentialRampToValueAtTime(45 / big, t + dur);
    const ws = c.createWaveShaper(); const cv = new Float32Array(256); for (let i = 0; i < 256; i++) { const x = i / 128 - 1; cv[i] = Math.tanh(x * 3); } ws.curve = cv;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700; const g2 = c.createGain(); this.env(g2, t, 0.12, dur, 0.5 * vol);
    o.connect(ws); ws.connect(lp); lp.connect(g2); g2.connect(this.master); o.start(t); o.stop(t + dur + 0.2);
  },
  screech(vol = 1) {
    if (!this.ctx || vol < 0.03) return; const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(1400, t); o.frequency.exponentialRampToValueAtTime(700, t + 0.5);
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1600; bp.Q.value = 3; const g = c.createGain(); this.env(g, t, 0.03, 0.55, 0.25 * vol);
    o.connect(bp); bp.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.7);
  },
  chirp(vol = 1) {
    if (!this.ctx || vol < 0.03) return; const c = this.ctx, t = c.currentTime;
    for (let i = 0; i < 3; i++) { const o = c.createOscillator(); o.type = 'sine'; const t0 = t + i * 0.12; o.frequency.setValueAtTime(2400 + rand(-300, 300), t0); o.frequency.exponentialRampToValueAtTime(3600, t0 + 0.08); const g = c.createGain(); this.env(g, t0, 0.01, 0.08, 0.05 * vol); o.connect(g); g.connect(this.master); o.start(t0); o.stop(t0 + 0.12); }
  },
  thud(vol = 1) {
    if (!this.ctx || vol < 0.03) return; const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(70, t); o.frequency.exponentialRampToValueAtTime(30, t + 0.35);
    const g = c.createGain(); this.env(g, t, 0.01, 0.4, 0.7 * vol); o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.5);
  },
  boom(vol = 1) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime;
    const n = c.createBufferSource(); n.buffer = this.noise; const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(900, t); lp.frequency.exponentialRampToValueAtTime(80, t + 1.6);
    const g = c.createGain(); this.env(g, t, 0.02, 1.8, 0.9 * vol); n.connect(lp); lp.connect(g); g.connect(this.master); n.start(t); n.stop(t + 2);
  },
  click() {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime;
    const n = c.createBufferSource(); n.buffer = this.noise; const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 2500;
    const g = c.createGain(); this.env(g, t, 0.002, 0.07, 0.5); n.connect(hp); hp.connect(g); g.connect(this.master); n.start(t); n.stop(t + 0.1);
    const g2 = c.createGain(); this.env(g2, t + 0.09, 0.002, 0.06, 0.35); const n2 = c.createBufferSource(); n2.buffer = this.noise; n2.connect(hp); hp.connect(g2); g2.connect(this.master); n2.start(t + 0.09); n2.stop(t + 0.2);
  },
  horn() {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime;
    [330, 415].forEach(f => { const o = c.createOscillator(); o.type = 'square'; o.frequency.value = f; const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1500; const g = c.createGain(); this.env(g, t, 0.02, 0.55, 0.12); o.connect(lp); lp.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.65); });
  },
  ding(hi = 1) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime;
    [523, 659, 784, 1047].forEach((f, i) => { const o = c.createOscillator(); o.type = 'triangle'; o.frequency.value = f * hi; const g = c.createGain(); this.env(g, t + i * 0.09, 0.01, 0.35, 0.18); o.connect(g); g.connect(this.master); o.start(t + i * 0.09); o.stop(t + i * 0.09 + 0.45); });
  },
  rumble(on) {
    if (!this.ctx) return;
    if (on && !this.rum) { const c = this.ctx, n = c.createBufferSource(); n.buffer = this.noise; n.loop = true; const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 90; const g = c.createGain(); g.gain.value = 0.0001; g.gain.setTargetAtTime(0.45, c.currentTime, 2); n.connect(lp); lp.connect(g); g.connect(this.master); n.start(); this.rum = { n, g }; }
    if (!on && this.rum) { this.rum.g.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 1); const r = this.rum; setTimeout(() => { try { r.n.stop(); } catch (e) { } }, 4000); this.rum = null; }
  },
  close() { try { this.ctx && this.ctx.close(); } catch (e) { } this.ctx = null; this.eng = null; this.rum = null; },
};

/* ---------------- tür bilgileri ---------------- */
const SPECIES = {
  trex: { n: 'Tyrannosaurus rex', tr: 'T-rex', e: '🦖', scale: 1, r: 3.2, walk: 2.4, run: 9.2, type: 'apex', snd: 1.2,
    f: ['Boyu 12 metreyi aşan, karada yaşamış en büyük etçillerden biri.', 'Isırma kuvveti bir arabayı ezecek kadar güçlüydü!', 'Yaklaşık 68-66 milyon yıl önce, Kretase döneminde yaşadı.'] },
  raptor: { n: 'Deinonychus', tr: 'Raptor', e: '🦎', scale: 1, r: 0.9, walk: 2.6, run: 10.5, type: 'pack', snd: 0.45,
    f: ['Arka ayağındaki büyük orak pençesiyle ünlüdür.', 'Bilim insanları sürüler hâlinde avlandığını düşünüyor.', 'Bugünkü kuşların akrabasıydı; muhtemelen tüyleri de vardı.'] },
  triceratops: { n: 'Triceratops', tr: 'Triceratops', e: '🦏', scale: 1, r: 2.8, walk: 1.7, run: 6.5, type: 'herd', snd: 0.9,
    f: ['Adı "üç boynuzlu yüz" demek.', 'Başındaki dev yaka kalkan gibi korurdu.', 'T-rex ile aynı zamanda yaşadı.'] },
  brachio: { n: 'Brachiosaurus', tr: 'Brachiosaurus', e: '🦕', scale: 1, r: 4.5, walk: 1.5, run: 3.4, type: 'giant', snd: 1.6,
    f: ['Başını 12-13 metre yükseğe kaldırabilirdi — 4 katlı bina boyu!', 'Ön bacakları arka bacaklarından uzundu.', 'Günde yüzlerce kilo yaprak yerdi.'] },
  stego: { n: 'Stegosaurus', tr: 'Stegosaurus', e: '🦔', scale: 1, r: 2.4, walk: 1.5, run: 4.8, type: 'herd', snd: 0.8,
    f: ['Sırtındaki plakalar onu büyük ve korkutucu gösterirdi.', 'Kuyruğundaki 4 sivri dikenle kendini korurdu.', 'Beyni bir ceviz büyüklüğündeydi!'] },
  parasaur: { n: 'Parasaurolophus', tr: 'Parasaurolophus', e: '🎺', scale: 1, r: 2.4, walk: 1.9, run: 7.5, type: 'herd', snd: 0.7,
    f: ['Başındaki boru gibi ibikle trompet sesine benzer sesler çıkarırdı.', 'Hem iki hem dört ayak üstünde yürüyebilirdi.', 'Ördek gagalı dinozorlar ailesindendi.'] },
  ankylo: { n: 'Ankylosaurus', tr: 'Ankylosaurus', e: '🛡️', scale: 1, r: 2.4, walk: 1.2, run: 3.4, type: 'herd', snd: 0.8,
    f: ['Vücudu kemik zırh plakalarıyla kaplıydı — yaşayan bir tank!', 'Kuyruğunun ucundaki topuz çok güçlü bir silahtı.', 'Ot yiyen ama kimsenin bulaşamadığı bir dinozordu.'] },
  galli: { n: 'Gallimimus', tr: 'Gallimimus', e: '🐦', scale: 1, r: 1.0, walk: 2.6, run: 13, type: 'flock', snd: 0.35,
    f: ['Devekuşuna benzeyen, çok hızlı koşan bir dinozor.', 'Saatte 50 km hızla koşabildiği düşünülüyor.', 'Dişsiz bir gagası vardı.'] },
  ptera: { n: 'Pteranodon', tr: 'Pteranodon', e: '🪽', scale: 1, r: 1.5, walk: 11, run: 15, type: 'flyer', snd: 0.4,
    f: ['Aslında dinozor değil, uçan bir sürüngendir (pterosaur).', 'Kanat açıklığı 6 metreyi geçerdi.', 'Denizden balık yakalayarak beslenirdi.'] },
};
const SPAWNS = [
  ['trex', 1, 300, -250, 70], ['raptor', 4, -400, -40, 90], ['triceratops', 4, 60, 120, 110], ['brachio', 3, 210, -110, 90], ['stego', 3, -200, 400, 90],
  ['parasaur', 5, 120, 30, 120], ['ankylo', 2, 120, 380, 70], ['galli', 7, 260, 180, 130], ['ptera', 4, -560, 120, 160], ['ptera', 2, 230, -20, 120],
];

/* ---------------- görevler ---------------- */
const EGGS = [
  { id: 'e1', x: 150, z: -95, kind: 'parasaur', note: 'gölün kıyısında' },
  { id: 'e2', x: 20, z: 170, kind: 'triceratops', note: 'otlakların ortasında' },
  { id: 'e3', x: -170, z: 430, kind: 'stego', note: 'güney tepelerinde' },
  { id: 'e4', x: -430, z: -120, kind: 'raptor', note: 'raptor ormanının içinde' },
];
const CH = [
  { id: 0, t: 'Hoş geldin, Korucu!', goal: 'Korucu İstasyonu\'na git 🏠', radio: 'Sisli Ada\'ya hoş geldin! Ben Ada Şefi Deniz. Cipine bin ve yolu takip ederek Korucu İstasyonu\'na gel. Sol taraftaki çubukla sürersin.' },
  { id: 1, t: 'Dino Rehberi', goal: '3 farklı dinozorun fotoğrafını çek 📷', radio: 'Harika! Adadaki dinozorları tanımamız lazım. 📷 düğmesiyle fotoğraf çek. Ne kadar yakın ve ortada olursa o kadar çok yıldız! Gölün yanında dev boyunlular var. Ama dikkat: kuzeydoğuya, T-rex bölgesine yaklaşma!' },
  { id: 2, t: 'Kayıp Yumurtalar', goal: '4 kayıp yumurtayı bul ve Kuluçka Merkezi\'ne getir 🥚', radio: 'Volkan son günlerde homurdanıyor, dinozorlar huzursuz. Yuvalarından 4 yumurta yuvarlanmış! Işık sütunlarının olduğu yerlerde onları bul ve Kuluçka Merkezi\'ne getir. Ormandakine dikkat — orası raptor bölgesi!' },
  { id: 3, t: 'Kırmızı Yumurta', goal: 'Kırmızı yumurtayı T-rex yuvasına geri götür 🪺', radio: 'Bir dakika… Kuluçkada 5. bir yumurta var: kırmızı benekli ve kocaman. Bu bir T-REX yumurtası! Annesi onu her yerde arıyor. Yumurtayı al ve T-rex yuvasına geri götür. Yumurta sende olduğu sürece anne sana saldırmaz… sanırım!' },
  { id: 4, t: 'Volkan Uyanıyor!', goal: 'Helikopter Pisti\'ne yetiş! 🚁', radio: 'ACİL DURUM! Volkan patlıyor! Dinozorlar güneye kaçıyor. Hemen Helikopter Pisti\'ne gel, seni buradan çıkaralım! Düşen ateş taşlarından kaç!' },
  { id: 5, t: 'Serbest Keşif', goal: 'Dino Rehberi\'ni 27 yıldızla tamamla ⭐', radio: 'Volkan sakinleşti ve herkes güvende. Ada artık senin! İstediğin gibi gez, bütün dinozorların 3 yıldızlı fotoğrafını çek.' },
];

/* ================================================================
   ANA NESNE
   ================================================================ */
const G = window.DinoWorld = {
  running: false,
  start(container, opts = {}) {
    this.opts = opts; this.root = container; container.innerHTML = ''; container.classList.add('dw-root');
    injectCSS(); buildUI(this);
    this.ui.load.classList.add('show'); this.ui.loadTxt.textContent = 'Ada hazırlanıyor…';
    this.save = loadSave();
    setTimeout(() => this.boot().catch(e => { console.error(e); this.ui.loadTxt.innerHTML = '😟 Oyun yüklenemedi.<br><small>' + String(e && e.message || e).slice(0, 80) + '</small>'; }), 30);
  },
  async boot() {
    const r = this.renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.quality = (navigator.hardwareConcurrency || 4) <= 4 ? 0 : 1;
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.quality ? 1.5 : 1.15));
    r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap;
    r.outputColorSpace = T.SRGBColorSpace; r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
    this.root.prepend(r.domElement); r.domElement.className = 'dw-canvas';
    const sc = this.scene = new T.Scene();
    this.cam = new T.PerspectiveCamera(58, 1, 0.3, 2400);
    Terrain.build(); this.prog(0.15, 'Arazi oluşturuluyor…'); await tick();
    buildSky(this); buildTerrainMesh(this); buildWater(this); this.prog(0.25, 'Ormanlar büyüyor…'); await tick();
    buildVegetation(this); this.prog(0.4, 'Yapılar kuruluyor…'); await tick();
    buildSites(this); buildJeep(this); buildEggs(this); buildEffects(this);
    this.prog(0.45, 'Dinozorlar uyanıyor…');
    await loadModels(this, p => this.prog(0.45 + p * 0.5, 'Dinozorlar uyanıyor… ' + Math.round(p * 100) + '%'));
    spawnDinos(this);
    this.resize(); bindInput(this);
    this.prog(1, 'Hazır!'); await tick();
    this.ui.load.classList.remove('show');
    this.running = true; this.last = performance.now(); this.fpsT = 0; this.fpsN = 0; this.t = 0;
    this.onResize = () => this.resize(); window.addEventListener('resize', this.onResize);
    this.showTitle();
    const loop = now => { if (!this.running) return; this.raf = requestAnimationFrame(loop); const dt = Math.min(this.maxDt || 0.05, (now - this.last) / 1000); this.last = now; this.frame(dt); };
    this.raf = requestAnimationFrame(loop);
  },
  prog(p, txt) { this.ui.loadBar.style.width = Math.round(p * 100) + '%'; if (txt) this.ui.loadTxt.textContent = txt; },
  resize() {
    if (!this.renderer) return; const w = this.root.clientWidth || innerWidth, h = this.root.clientHeight || innerHeight;
    this.renderer.setSize(w, h, false); this.renderer.domElement.style.width = w + 'px'; this.renderer.domElement.style.height = h + 'px';
    this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.W = w; this.H = h;
  },
  stop() {
    this.running = false; cancelAnimationFrame(this.raf); window.removeEventListener('resize', this.onResize);
    if (this.unbind) this.unbind(); writeSave(this);
    Audio_.close();
    try { this.renderer.dispose(); this.renderer.forceContextLoss && this.renderer.forceContextLoss(); } catch (e) { }
    this.scene && this.scene.traverse(o => { if (o.geometry) o.geometry.dispose(); });
    this.root.innerHTML = ''; this.renderer = null; this.scene = null; this.dinos = [];
  },

  /* ---------------- başlangıç ekranı ---------------- */
  showTitle() {
    const S = this.save, u = this.ui;
    this.mode = 'title'; u.title.classList.add('show');
    u.titleCont.style.display = S.started ? '' : 'none';
    u.titleNew.textContent = S.started ? '🔄 Baştan Başla' : '▶ Maceraya Başla';
    this.titleT = 0;
  },
  begin(fresh) {
    Audio_.init(); Audio_.resume();
    if (fresh) { const al = this.save.album; this.save = newSave(); this.save.album = al; }
    this.save.started = true;
    this.ui.title.classList.remove('show');
    const S = this.save;
    const p = S.pos || { x: SITES.heli.x - 10, z: SITES.heli.z - 18, h: -2.2 };
    this.jeep.x = p.x; this.jeep.z = p.z; this.jeep.yaw = p.h; this.jeep.v = 0;
    this.hearts = 3; this.carry = S.carry || []; this.mode = 'drive';
    this.setupChapter(true);
    writeSave(this);
  },

  /* ---------------- ana döngü ---------------- */
  frame(dt) {
    this.t += dt;
    this.fpsT += dt; this.fpsN++;
    if (this.fpsT > 4) { const fps = this.fpsN / this.fpsT; this.fpsT = 0; this.fpsN = 0; this.autoQuality(fps); }
    const playing = this.mode === 'drive' || this.mode === 'photo';
    if (this.mode === 'title') { this.titleT += dt; const a = this.titleT * 0.05; this.cam.position.set(Math.cos(a) * 420, 170, Math.sin(a) * 420 + 50); this.cam.lookAt(0, 40, -120); }
    if (playing) { updateJeep(this, dt); }
    updateDinos(this, dt);
    updateEggs(this, dt);
    updateEffects(this, dt);
    if (playing) { updateMission(this, dt); }
    if (this.cut) updateCut(this, dt);
    else if (this.mode === 'drive') updateChaseCam(this, dt);
    else if (this.mode === 'photo') updatePhotoCam(this, dt);
    updateGrass(this);
    updateSun(this);
    if (playing) updateHUD(this, dt);
    this.renderer.render(this.scene, this.cam);
    if (this.pendingShot) { const f = this.pendingShot; this.pendingShot = null; f(); }
  },
  autoQuality(fps) {
    if (this.noAuto) return;
    if (fps < 24 && this.quality > -1) {
      this.quality--; const r = this.renderer;
      if (this.quality === 0) { r.setPixelRatio(1); this.resize(); this.grassN = Math.floor(this.grassN * 0.6); }
      else { r.setPixelRatio(0.8); this.resize(); this.sun.castShadow = false; r.shadowMap.enabled = false; this.scene.traverse(o => { if (o.material) o.material.needsUpdate = true; }); }
    }
  },
};
const tick = () => new Promise(r => setTimeout(r, 0));

/* ---------------- kayıt ---------------- */
function newSave() { return { v: 1, started: false, ch: 0, photos: {}, eggs: {}, album: {}, carry: [], pos: null, done: false, baby: false }; }
function loadSave() { try { const s = JSON.parse(localStorage.getItem(SAVE_KEY)); if (s && s.v === 1) return Object.assign(newSave(), s); } catch (e) { } return newSave(); }
function writeSave(g) {
  if (!g.save) return;
  if (g.jeep && g.mode !== 'title') g.save.pos = { x: Math.round(g.jeep.x), z: Math.round(g.jeep.z), h: +g.jeep.yaw.toFixed(2) };
  g.save.carry = g.carry || [];
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(g.save)); } catch (e) {
    // fotoğraflar çok yer kaplarsa küçük resimleri at
    try { const s = JSON.parse(JSON.stringify(g.save)); Object.values(s.album).forEach(a => delete a.img); localStorage.setItem(SAVE_KEY, JSON.stringify(s)); } catch (e2) { }
  }
}

/* ================================================================
   SAHNE
   ================================================================ */
function buildSky(g) {
  const sc = g.scene;
  const geo = new T.SphereGeometry(2000, 32, 16);
  const mat = new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new T.Color(0x3d7cc9) }, mid: { value: new T.Color(0xa9cbe6) }, bot: { value: new T.Color(0xe8dcc4) }, sunDir: { value: new T.Vector3(0.4, 0.5, -0.6).normalize() }, sunCol: { value: new T.Color(0xfff1d0) } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); gl_Position.z = gl_Position.w; }',
    fragmentShader: `uniform vec3 top, mid, bot, sunDir, sunCol; varying vec3 vP;
      void main(){ float h = vP.y; vec3 c = h > 0.0 ? mix(mid, top, pow(smoothstep(0.0, 0.6, h), 0.8)) : mix(mid, bot, smoothstep(0.0, -0.2, h));
        float s = max(dot(normalize(vP), sunDir), 0.0); c += sunCol * (pow(s, 600.0) * 2.5 + pow(s, 12.0) * 0.25);
        gl_FragColor = vec4(c, 1.0); }`,
  });
  g.sky = new T.Mesh(geo, mat); g.sky.renderOrder = -1; sc.add(g.sky);
  sc.fog = new T.Fog(0xb9cfe0, 90, 820);
  g.hemi = new T.HemisphereLight(0xd6ebff, 0x6a6040, 1.35); sc.add(g.hemi);
  const sun = g.sun = new T.DirectionalLight(0xfff0d6, 2.6); sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024); const S = 70; Object.assign(sun.shadow.camera, { left: -S, right: S, top: S, bottom: -S, near: 10, far: 400 });
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.6; sc.add(sun); sc.add(sun.target);
  g.sunDir = new T.Vector3(0.45, 0.55, -0.7).normalize();
  // uzak bulutlar
  const ct = canvasTex(256, 128, (c, w, h) => { for (let i = 0; i < 40; i++) { const x = rand(20, w - 20), y = rand(30, h - 20), r = rand(14, 34); const gr = c.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(255,255,255,0.75)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = gr; c.fillRect(x - r, y - r, r * 2, r * 2); } });
  g.clouds = [];
  for (let i = 0; i < 14; i++) {
    const m = new T.Mesh(new T.PlaneGeometry(420, 160), new T.MeshBasicMaterial({ map: ct, transparent: true, depthWrite: false, fog: false, opacity: 0.85 }));
    const a = rand(0, TAU), d = rand(900, 1500); m.position.set(Math.cos(a) * d, rand(260, 420), Math.sin(a) * d); m.lookAt(0, m.position.y * 0.6, 0); sc.add(m); g.clouds.push(m);
  }
}
function updateSun(g) {
  const p = g.mode === 'title' ? g.cam.position : g.jeep.obj.position;
  g.sun.position.set(p.x + g.sunDir.x * 200, p.y + g.sunDir.y * 200, p.z + g.sunDir.z * 200); g.sun.target.position.copy(p); g.sun.target.updateMatrixWorld();
  g.sky.position.copy(g.cam.position);
}

function buildTerrainMesh(g) {
  const N = GRID + 1, geo = new T.PlaneGeometry(WORLD, WORLD, GRID, GRID); geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position, col = new Float32Array(pos.count * 3);
  const cSand = new T.Color(0xc8b48a), cGrass = new T.Color(0x6b8a3a), cGrass2 = new T.Color(0x8b9a48), cForest = new T.Color(0x3f5a26), cRock = new T.Color(0x7b7368), cAsh = new T.Color(0x4a443f), cRoad = new T.Color(0x9b7f5a), cMud = new T.Color(0x6f6a4c);
  const tmp = new T.Color();
  for (let k = 0; k < pos.count; k++) {
    const x = pos.getX(k), z = pos.getZ(k); const i = Math.round((x + HALF) / CELL), j = Math.round((z + HALF) / CELL);
    const h = Terrain.h[j * N + i]; pos.setY(k, h);
    const n = Terrain.normal(x, z), slope = 1 - n.y, dv = Math.hypot(x - VOLC.x, z - VOLC.z), f = forestAt(x, z), var_ = fbm(x * 0.02, z * 0.02, 3);
    tmp.copy(cGrass).lerp(cGrass2, clamp(0.5 + var_ * 1.5, 0, 1));
    tmp.lerp(cForest, f * 0.85);
    if (h < 3.5) tmp.lerp(cSand, smooth(3.5, 1.2, h));
    if (Math.hypot(x - LAKE.x, (z - LAKE.z) * 1.25) < LAKE.r * 1.15 && h < LAKE.h + 2.5) tmp.lerp(cMud, 0.6);
    tmp.lerp(cRock, smooth(0.28, 0.5, slope));
    tmp.lerp(cAsh, smooth(260, 150, dv) * smooth(40, 90, h));
    tmp.lerp(cRoad, Terrain.road[j * N + i] * 0.92);
    col[k * 3] = tmp.r; col[k * 3 + 1] = tmp.g; col[k * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new T.BufferAttribute(col, 3)); geo.computeVertexNormals();
  const mat = new T.MeshStandardMaterial({ vertexColors: true, map: detailTex(), roughness: 0.96, metalness: 0 });
  const m = g.terrain = new T.Mesh(geo, mat); m.receiveShadow = true; g.scene.add(m);
}
function buildWater(g) {
  const nt = canvasTex(256, 256, (c, w, h) => { const id = c.createImageData(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const a = fbm(x / 16, y / 16, 3) * 2, b = fbm(x / 16 + 30, y / 16, 3) * 2, k = (y * w + x) * 4; id.data[k] = 128 + a * 90; id.data[k + 1] = 128 + b * 90; id.data[k + 2] = 255; id.data[k + 3] = 255; } c.putImageData(id, 0, 0); }, 60);
  nt.colorSpace = T.NoColorSpace;
  const mat = new T.MeshStandardMaterial({ color: 0x2d6f8a, roughness: 0.12, metalness: 0.35, normalMap: nt, normalScale: new T.Vector2(0.35, 0.35), transparent: true, opacity: 0.88 });
  const sea = new T.Mesh(new T.PlaneGeometry(5000, 5000), mat); sea.rotation.x = -Math.PI / 2; sea.position.y = 0.4; g.scene.add(sea);
  const lake = new T.Mesh(new T.CircleGeometry(LAKE.r * 1.3, 48), mat.clone()); lake.material.color.set(0x3b7a7a); lake.material.normalMap = nt;
  lake.rotation.x = -Math.PI / 2; lake.scale.set(1, 1 / 1.25, 1); lake.position.set(LAKE.x, LAKE.h - 0.4, LAKE.z); g.scene.add(lake);
  g.water = { nt };
}

/* ---- bitki örtüsü: parçalara bölünmüş instanced ağaçlar ---- */
function mergeGeos(parts, keepUV) {
  // parts: [geometry, color]
  const list = parts.map(([gg, c]) => [gg.index ? gg.toNonIndexed() : gg, c]);
  let n = 0; list.forEach(([gg]) => n += gg.attributes.position.count);
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), uv = keepUV ? new Float32Array(n * 2) : null; let o = 0;
  list.forEach(([gg, c]) => {
    if (!keepUV) gg.computeVertexNormals(); const p = gg.attributes.position, q = gg.attributes.normal, u = gg.attributes.uv, cc = new T.Color(c);
    for (let i = 0; i < p.count; i++) { pos[o * 3] = p.getX(i); pos[o * 3 + 1] = p.getY(i); pos[o * 3 + 2] = p.getZ(i); nor[o * 3] = q.getX(i); nor[o * 3 + 1] = q.getY(i); nor[o * 3 + 2] = q.getZ(i); col[o * 3] = cc.r; col[o * 3 + 1] = cc.g; col[o * 3 + 2] = cc.b; if (uv) { uv[o * 2] = u.getX(i); uv[o * 2 + 1] = u.getY(i); } o++; }
  });
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('normal', new T.BufferAttribute(nor, 3)); g.setAttribute('color', new T.BufferAttribute(col, 3));
  if (uv) g.setAttribute('uv', new T.BufferAttribute(uv, 2));
  g.computeBoundingSphere(); return g;
}
function jitter(geo, amt) { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + rand(-amt, amt), p.getY(i) + rand(-amt, amt) * 0.6, p.getZ(i) + rand(-amt, amt)); return geo; }
function treeGeos() {
  const trunk = c => new T.CylinderGeometry(0.22, 0.42, 7, 6).translate(0, 3.5, 0);
  const conifer = mergeGeos([[trunk(), 0x5a4330],
    [jitter(new T.ConeGeometry(3.6, 6, 8, 2).translate(0, 6.5, 0), 0.35), 0x2f4a24], [jitter(new T.ConeGeometry(2.9, 5, 8, 2).translate(0, 9.3, 0), 0.3), 0x34522a], [jitter(new T.ConeGeometry(2.0, 4.2, 7, 1).translate(0, 12, 0), 0.25), 0x3b5c2e]]);
  const broad = mergeGeos([[new T.CylinderGeometry(0.3, 0.55, 6, 6).translate(0, 3, 0), 0x5b4632],
    [jitter(new T.IcosahedronGeometry(3.4, 1).translate(0, 8, 0), 0.6), 0x4b6b2c], [jitter(new T.IcosahedronGeometry(2.6, 1).translate(2.2, 7, 1), 0.5), 0x557a33], [jitter(new T.IcosahedronGeometry(2.4, 1).translate(-2, 7.2, -1.3), 0.5), 0x4a6a2a]]);
  const palmParts = [];
  for (let i = 0; i < 5; i++) palmParts.push([new T.CylinderGeometry(0.22, 0.28, 1.9, 6).translate(0, 1, 0).rotateZ(i * 0.06).translate(i * 0.1, i * 1.85, 0), 0x7a6142]);
  for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; const l = new T.ConeGeometry(0.9, 5, 4, 1).rotateZ(-Math.PI / 2 - 0.55).translate(2.4, 0, 0).rotateY(a).scale(1, 0.25, 1).translate(0.5, 9.2, 0); palmParts.push([l, 0x4f7a2e]); }
  const palm = mergeGeos(palmParts);
  const fern = mergeGeos([[jitter(new T.IcosahedronGeometry(1.2, 0).scale(1.3, 0.7, 1.3).translate(0, 0.6, 0), 0.2), 0x4d6e2c], [jitter(new T.IcosahedronGeometry(0.9, 0).scale(1.2, 0.6, 1.2).translate(0.9, 0.5, 0.4), 0.15), 0x5a7c33]]);
  const rock = mergeGeos([[jitter(new T.DodecahedronGeometry(1.6, 0).scale(1.2, 0.75, 1), 0.3), 0x8a8276]]);
  const cyc = mergeGeos([[new T.CylinderGeometry(0.4, 0.6, 1.6, 6).translate(0, 0.8, 0), 0x5e4a30], ...Array.from({ length: 8 }, (_, i) => [new T.ConeGeometry(0.45, 3.6, 3, 1).rotateZ(-Math.PI / 2 + 0.7).translate(1.6, 0, 0).rotateY(i / 8 * TAU).scale(1, 0.3, 1).translate(0, 2.1, 0), 0x5b8a2f])]);
  return { conifer, broad, palm, fern, rock, cyc };
}
function buildVegetation(g) {
  const geos = treeGeos(), mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 });
  const TILE = 200, tiles = {}; g.colliders = new Map(); const CC = 24;
  const add = (type, x, z, s, rot, r) => {
    const key = Math.floor((x + HALF) / TILE) + ',' + Math.floor((z + HALF) / TILE) + ',' + type;
    (tiles[key] = tiles[key] || []).push([x, Terrain.height(x, z) - 0.3, z, s, rot]);
    if (r) { const ck = Math.floor(x / CC) + ',' + Math.floor(z / CC); const a = g.colliders.get(ck) || []; a.push({ x, z, r: r * s }); g.colliders.set(ck, a); }
  };
  const rng = mulberry(42); const R = (a, b) => a + rng() * (b - a);
  const okSpot = (x, z, minH = 2.5) => {
    const h = Terrain.height(x, z); if (h < minH || h > 120) return false;
    if (Terrain.roadAt(x, z) > 0.05 || roadDist(x, z) < 9) return false;
    for (const s of Object.values(SITES)) if (Math.hypot(x - s.x, z - s.z) < s.r + 8) return false;
    if (Math.hypot(x - LAKE.x, (z - LAKE.z) * 1.25) < LAKE.r * 1.05) return false;
    return Terrain.normal(x, z).y > 0.78;
  };
  for (let i = 0; i < 9000; i++) {
    const x = R(-HALF + 20, HALF - 20), z = R(-HALF + 20, HALF - 20); if (!okSpot(x, z)) continue;
    const f = forestAt(x, z), h = Terrain.height(x, z);
    if (rng() < f * 0.75) { add(rng() < 0.55 ? 'conifer' : 'broad', x, z, R(0.8, 1.5), R(0, TAU), 1.0); continue; }
    if (h < 7 && rng() < 0.18) { add('palm', x, z, R(0.85, 1.25), R(0, TAU), 0.6); continue; }
    if (rng() < 0.05) add(rng() < 0.5 ? 'broad' : 'cyc', x, z, R(0.8, 1.3), R(0, TAU), 0.8);
    else if (rng() < 0.09) add('fern', x, z, R(0.8, 1.8), R(0, TAU), 0);
    else if (rng() < 0.03) add('rock', x, z, R(0.6, 2.2), R(0, TAU), 1.6);
  }
  // göl çevresi ve volkan eteği kayaları
  for (let i = 0; i < 260; i++) { const a = rng() * TAU, d = R(170, 320); const x = VOLC.x + Math.cos(a) * d, z = VOLC.z + Math.sin(a) * d; if (Terrain.height(x, z) > 2 && roadDist(x, z) > 9) add('rock', x, z, R(1, 3.2), R(0, TAU), 1.6); }
  const m4 = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), sv = new T.Vector3(), pv = new T.Vector3();
  g.veg = [];
  for (const [key, list] of Object.entries(tiles)) {
    const type = key.split(',')[2]; const im = new T.InstancedMesh(geos[type], mat, list.length);
    list.forEach(([x, y, z, s, rot], i) => { e.set(type === 'rock' ? rot * 0.3 : 0, rot, 0); q.setFromEuler(e); pv.set(x, y, z); sv.set(s, s * (type === 'rock' ? 0.8 : 1), s); m4.compose(pv, q, sv); im.setMatrixAt(i, m4); });
    im.castShadow = type !== 'fern'; im.receiveShadow = true; im.computeBoundingSphere(); g.scene.add(im); g.veg.push(im);
  }
  // çimen (oyuncunun çevresinde yeniden dağıtılır)
  const gt = grassTex();
  const gparts = [];
  for (let k = 0; k < 3; k++) {
    const a = new T.PlaneGeometry(1.4, 1.1); a.translate(0, 0.5, 0); a.rotateY(k * Math.PI / 3); gparts.push([a, 0xffffff]);
    const b = a.clone(); const ix = b.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i + 2]; ix[i + 2] = t; } gparts.push([b, 0xffffff]);
  }
  const gg = mergeGeos(gparts, true); const gn = gg.attributes.normal; for (let i = 0; i < gn.count; i++) gn.setXYZ(i, 0, 1, 0);
  gt.generateMipmaps = false; gt.minFilter = T.LinearFilter;
  const gm = new T.MeshStandardMaterial({ map: gt, alphaTest: 0.5, roughness: 1, color: 0xb8cf88 });
  g.grassN = g.quality ? 3600 : 2400;
  g.grass = new T.InstancedMesh(gg, gm, 5000); g.grass.count = 0; g.grass.frustumCulled = false; g.scene.add(g.grass); g.grassAt = null;
}
function updateGrass(g) {
  const c = g.mode === 'title' ? null : g.jeep; if (!c) return;
  if (g.grassAt && Math.hypot(c.x - g.grassAt.x, c.z - g.grassAt.z) < 18) return;
  g.grassAt = { x: c.x, z: c.z };
  const m4 = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), sv = new T.Vector3(), pv = new T.Vector3(), col = new T.Color();
  let n = 0; const R = 70;
  for (let i = 0; i < g.grassN * 2.5 && n < g.grassN; i++) {
    const gx = Math.floor((c.x + rand(-R, R)) / 1.3) * 1.3, gz = Math.floor((c.z + rand(-R, R)) / 1.3) * 1.3;
    const hsh = Math.sin(gx * 12.9898 + gz * 78.233) * 43758.5453; const fr = hsh - Math.floor(hsh);
    const x = gx + fr * 1.2, z = gz + (fr * 7 % 1) * 1.2, h = Terrain.height(x, z);
    if (h < 2.5 || Terrain.roadAt(x, z) > 0.25 || Terrain.normal(x, z).y < 0.8) continue;
    if (Math.hypot(x - LAKE.x, (z - LAKE.z) * 1.25) < LAKE.r * 1.0) continue;
    const dv = Math.hypot(x - VOLC.x, z - VOLC.z); if (dv < 220) continue;
    e.set(0, fr * TAU, 0); q.setFromEuler(e); pv.set(x, h - 0.05, z); const s = 0.55 + fr * 0.6; sv.set(s, s * (0.7 + forestAt(x, z) * 0.5), s);
    m4.compose(pv, q, sv); g.grass.setMatrixAt(n, m4); col.setHSL(0.2 + fr * 0.05, 0.35, 0.55 + fr * 0.2); g.grass.setColorAt(n, col); n++;
  }
  g.grass.count = n; g.grass.instanceMatrix.needsUpdate = true; if (g.grass.instanceColor) g.grass.instanceColor.needsUpdate = true;
}

/* ---- yapılar ---- */
function box(w, h, d, c, rough = 0.8) { const m = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshStandardMaterial({ color: c, roughness: rough })); m.castShadow = true; m.receiveShadow = true; return m; }
function signTex(txt, bg = '#2f5d34', fg = '#fff') { return canvasTex(512, 128, (c, w, h) => { c.fillStyle = bg; c.fillRect(0, 0, w, h); c.strokeStyle = '#d9c28a'; c.lineWidth = 8; c.strokeRect(6, 6, w - 12, h - 12); c.fillStyle = fg; c.font = 'bold 58px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(txt, w / 2, h / 2 + 3); }); }
function buildSites(g) {
  const sc = g.scene; g.siteObjs = {};
  const place = (o, s, rot = 0) => { o.position.set(s.x, s.h, s.z); o.rotation.y = rot; sc.add(o); return o; };
  // korucu istasyonu
  {
    const s = SITES.station, gr = new T.Group();
    const base = box(16, 5, 10, 0xb9a27a); base.position.y = 2.5; gr.add(base);
    const roof = new T.Mesh(new T.ConeGeometry(11.5, 4, 4), new T.MeshStandardMaterial({ color: 0x6b3d2a, roughness: 0.7 })); roof.rotation.y = Math.PI / 4; roof.scale.set(1.05, 1, 0.66); roof.position.y = 7; roof.castShadow = true; gr.add(roof);
    const door = box(2.4, 3.2, 0.3, 0x4a3524); door.position.set(0, 1.6, 5.05); gr.add(door);
    for (const x of [-5, 5]) { const w = box(3, 1.6, 0.25, 0x9fd2ee, 0.15); w.position.set(x, 3, 5.05); gr.add(w); }
    const sign = new T.Mesh(new T.PlaneGeometry(9, 2.2), new T.MeshStandardMaterial({ map: signTex('KORUCU İSTASYONU') })); sign.position.set(0, 5.6, 5.2); gr.add(sign);
    const tower = box(0.5, 16, 0.5, 0x6c6c6c); tower.position.set(10, 8, -2); gr.add(tower);
    const dish = new T.Mesh(new T.SphereGeometry(1.3, 12, 8, 0, TAU, 0, 1.2), new T.MeshStandardMaterial({ color: 0xdddddd, side: T.DoubleSide })); dish.position.set(10, 15.5, -2); dish.rotation.x = -1; gr.add(dish);
    for (let i = 0; i < 2; i++) { const t = box(2.4, 2.4, 2.4, 0x6a5a3a); t.position.set(-11 - i * 0.4, 1.2 + i * 2.4, 2); t.rotation.y = i * 0.4; gr.add(t); }
    g.siteObjs.station = place(gr, s, Math.PI * 0.05);
  }
  // kuluçka merkezi (cam kubbe)
  {
    const s = SITES.hatch, gr = new T.Group();
    const ring = new T.Mesh(new T.CylinderGeometry(10.5, 11, 1.6, 32), new T.MeshStandardMaterial({ color: 0xcfc7b5, roughness: 0.6 })); ring.position.y = 0.8; ring.receiveShadow = true; ring.castShadow = true; gr.add(ring);
    const dome = new T.Mesh(new T.SphereGeometry(10, 28, 14, 0, TAU, 0, Math.PI / 2), new T.MeshStandardMaterial({ color: 0xbfe8ff, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.35 })); dome.position.y = 1.6; gr.add(dome);
    const frame = new T.Mesh(new T.SphereGeometry(10.05, 14, 7, 0, TAU, 0, Math.PI / 2), new T.MeshStandardMaterial({ color: 0xffffff, wireframe: true })); frame.position.y = 1.6; gr.add(frame);
    const nest = new T.Mesh(new T.TorusGeometry(2.4, 0.7, 8, 20), new T.MeshStandardMaterial({ color: 0xc2a46a, roughness: 1 })); nest.rotation.x = Math.PI / 2; nest.position.y = 2.1; gr.add(nest);
    const lamp = new T.PointLight(0xffb266, 30, 22); lamp.position.y = 6; gr.add(lamp);
    const sign = new T.Mesh(new T.PlaneGeometry(10, 2.4), new T.MeshStandardMaterial({ map: signTex('KULUÇKA MERKEZİ', '#7a4b1f') })); sign.position.set(0, 3.8, 11.2); gr.add(sign);
    g.siteObjs.hatch = place(gr, s, 0.6); g.hatchSlots = [];
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; g.hatchSlots.push(new T.Vector3(Math.cos(a) * 2.3, 2.5, Math.sin(a) * 2.3)); }
  }
  // helikopter pisti + helikopter
  {
    const s = SITES.heli, gr = new T.Group();
    const pad = new T.Mesh(new T.CylinderGeometry(13, 13, 0.4, 40), new T.MeshStandardMaterial({ map: canvasTex(256, 256, (c, w, h) => { c.fillStyle = '#5d5d5d'; c.fillRect(0, 0, w, h); c.strokeStyle = '#ffd23a'; c.lineWidth = 10; c.beginPath(); c.arc(128, 128, 110, 0, TAU); c.stroke(); c.fillStyle = '#fff'; c.font = 'bold 150px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('H', 128, 136); }), roughness: 0.8 }));
    pad.position.y = 0.2; pad.receiveShadow = true; gr.add(pad);
    g.heli = buildHeli(); g.heli.position.set(0, 0.4, 0); gr.add(g.heli);
    g.siteObjs.heli = place(gr, s, 0.3);
  }
  // T-rex yuvası
  {
    const s = SITES.nest, gr = new T.Group();
    const nm = new T.MeshStandardMaterial({ color: 0x8a6a42, roughness: 1, flatShading: true });
    for (let i = 0; i < 26; i++) { const a = i / 26 * TAU; const st = new T.Mesh(new T.CylinderGeometry(0.15, 0.25, rand(3, 5), 5), nm); st.position.set(Math.cos(a) * 4.5, 0.6, Math.sin(a) * 4.5); st.rotation.set(Math.PI / 2 - 0.3, 0, a); st.rotation.order = 'YXZ'; st.rotation.y = -a + Math.PI / 2; gr.add(st); }
    const mound = new T.Mesh(new T.CylinderGeometry(5.5, 6.5, 1.2, 20), nm); mound.position.y = 0.2; mound.receiveShadow = true; gr.add(mound);
    for (let i = 0; i < 9; i++) { const r = new T.Mesh(new T.DodecahedronGeometry(rand(1.2, 2.4), 0), new T.MeshStandardMaterial({ color: 0x7d756a, flatShading: true })); const a = rand(0, TAU); r.position.set(Math.cos(a) * rand(9, 14), 0.3, Math.sin(a) * rand(9, 14)); r.castShadow = true; gr.add(r); }
    g.siteObjs.nest = place(gr, s, 0);
  }
  // volkan krateri parıltısı
  const cr = new T.Mesh(new T.CircleGeometry(48, 32), new T.MeshBasicMaterial({ color: 0xff5a1a, fog: false }));
  cr.rotation.x = -Math.PI / 2; cr.position.set(VOLC.x, Terrain.height(VOLC.x, VOLC.z) + 3, VOLC.z); g.scene.add(cr); g.crater = cr;
  const cl = new T.PointLight(0xff5a1a, 0, 500, 1.4); cl.position.set(VOLC.x, cr.position.y + 40, VOLC.z); g.scene.add(cl); g.craterLight = cl;
  // yol tabelaları
  const posts = [[SITES.station, 'İstasyon'], [SITES.hatch, 'Kuluçka'], [SITES.heli, 'Helikopter']];
  posts.forEach(([s]) => { const p = box(0.3, 3, 0.3, 0x6b4f30); p.position.set(s.x + s.r * 0.9, s.h + 1.5, s.z + s.r * 0.5); sc.add(p); });
}
function buildHeli() {
  const gr = new T.Group(), body = new T.MeshStandardMaterial({ color: 0xd8a032, roughness: 0.45, metalness: 0.2 });
  const cab = new T.Mesh(new T.SphereGeometry(2.2, 18, 12), body); cab.scale.set(1, 0.85, 1.5); cab.position.y = 2.2; cab.castShadow = true; gr.add(cab);
  const glass = new T.Mesh(new T.SphereGeometry(1.7, 16, 10, 0, TAU, 0, 1.4), new T.MeshStandardMaterial({ color: 0x223344, roughness: 0.05, metalness: 0.6 })); glass.position.set(0, 2.5, 1.6); glass.rotation.x = 1.2; gr.add(glass);
  const tail = new T.Mesh(new T.CylinderGeometry(0.25, 0.55, 6.5, 8), body); tail.rotation.x = Math.PI / 2; tail.position.set(0, 2.6, -5.5); tail.castShadow = true; gr.add(tail);
  const fin = box(0.15, 1.6, 0.9, 0xd8a032); fin.position.set(0, 3.3, -8.4); gr.add(fin);
  for (const x of [-1.3, 1.3]) { const sk = box(0.15, 0.15, 4.6, 0x333333); sk.position.set(x, 0.3, 0); gr.add(sk); }
  const rotor = new T.Group(); for (let i = 0; i < 4; i++) { const b = box(10, 0.08, 0.4, 0x222222); b.rotation.y = i * Math.PI / 2; b.position.x = 0; rotor.add(b); } rotor.position.y = 4.2; gr.add(rotor); gr.userData.rotor = rotor;
  const tr = new T.Group(); const tb = box(0.08, 2, 0.25, 0x222222); tr.add(tb); tr.position.set(0.3, 3.2, -8.5); gr.add(tr); gr.userData.trotor = tr;
  return gr;
}

/* ---- cip ---- */
function buildJeep(g) {
  const gr = new T.Group(), paint = new T.MeshStandardMaterial({ color: 0xd9c48f, roughness: 0.5, metalness: 0.15 }), dark = new T.MeshStandardMaterial({ color: 0x2b2b2b, roughness: 0.8 });
  const stripe = new T.MeshStandardMaterial({ color: 0x2b6cb0, roughness: 0.5 });
  const body = new T.Mesh(new T.BoxGeometry(2.1, 0.9, 4.4), paint); body.position.y = 1.05; body.castShadow = true; gr.add(body);
  const hood = new T.Mesh(new T.BoxGeometry(2.0, 0.35, 1.5), paint); hood.position.set(0, 1.62, 1.35); hood.castShadow = true; gr.add(hood);
  for (const x of [-1.06, 1.06]) { const s = new T.Mesh(new T.BoxGeometry(0.04, 0.22, 4.2), stripe); s.position.set(x, 1.2, 0); gr.add(s); }
  const cabin = new T.Mesh(new T.BoxGeometry(2.0, 1.0, 1.8), paint); cabin.position.set(0, 2.0, -0.6); cabin.castShadow = true; gr.add(cabin);
  const ws = new T.Mesh(new T.BoxGeometry(1.85, 0.8, 0.06), new T.MeshStandardMaterial({ color: 0x8fb8d0, roughness: 0.05, metalness: 0.5, transparent: true, opacity: 0.55 })); ws.position.set(0, 2.05, 0.31); ws.rotation.x = -0.25; gr.add(ws);
  const bar = new T.Mesh(new T.TorusGeometry(0.95, 0.06, 6, 16, Math.PI), dark); bar.position.set(0, 2.4, -1.75); gr.add(bar);
  const bump = new T.Mesh(new T.BoxGeometry(2.2, 0.3, 0.3), dark); bump.position.set(0, 0.75, 2.25); gr.add(bump);
  for (const x of [-0.7, 0.7]) { const l = new T.Mesh(new T.CylinderGeometry(0.16, 0.16, 0.08, 12), new T.MeshStandardMaterial({ color: 0xffffee, emissive: 0xfff4c0, emissiveIntensity: 0.6 })); l.rotation.x = Math.PI / 2; l.position.set(x, 1.3, 2.21); gr.add(l); }
  for (const [x, z] of [[-1.08, 1.45], [1.08, 1.45], [-1.08, -1.45], [1.08, -1.45]]) { const f = new T.Mesh(new T.BoxGeometry(0.5, 0.16, 1.3), paint); f.position.set(x * 1.02, 1.12, z); f.castShadow = true; gr.add(f); }
  const grille = new T.Mesh(new T.BoxGeometry(1.3, 0.55, 0.08), dark); grille.position.set(0, 1.18, 2.22); gr.add(grille);
  for (let i = 0; i < 6; i++) { const sl = new T.Mesh(new T.BoxGeometry(0.06, 0.45, 0.04), paint); sl.position.set(-0.5 + i * 0.2, 1.18, 2.27); gr.add(sl); }
  for (const x of [-1.15, 1.15]) { const mi = new T.Mesh(new T.BoxGeometry(0.12, 0.22, 0.32), dark); mi.position.set(x, 2.1, 0.25); gr.add(mi); }
  const rack = new T.Mesh(new T.BoxGeometry(1.8, 0.06, 1.6), dark); rack.position.set(0, 2.55, -0.6); gr.add(rack);
  const spare = new T.Mesh(new T.CylinderGeometry(0.45, 0.45, 0.3, 14), dark); spare.rotation.x = Math.PI / 2; spare.position.set(0, 1.4, -2.35); gr.add(spare);
  const lb = new T.Mesh(new T.BoxGeometry(0.6, 0.12, 0.25), new T.MeshStandardMaterial({ color: 0xff8a1a, emissive: 0xff6a00, emissiveIntensity: 0.4 })); lb.position.set(0, 2.56, -0.6); gr.add(lb);
  const wheels = [];
  const wg = new T.CylinderGeometry(0.52, 0.52, 0.42, 16); wg.rotateZ(Math.PI / 2);
  for (const [x, z] of [[-1.08, 1.45], [1.08, 1.45], [-1.08, -1.45], [1.08, -1.45]]) { const w = new T.Mesh(wg, dark); w.position.set(x, 0.52, z); w.castShadow = true; gr.add(w); wheels.push(w); }
  // yumurta sepeti
  const crate = new T.Group(); crate.position.set(0, 1.55, -1.6); gr.add(crate);
  g.scene.add(gr);
  g.jeep = { obj: gr, wheels, crate, x: 0, z: 0, y: 0, yaw: 0, v: 0, steer: 0, pitch: 0, roll: 0, hitCd: 0, shake: 0 };
}
function updateJeep(g, dt) {
  const J = g.jeep, inp = g.input; const photo = g.mode === 'photo';
  let thr = photo ? 0 : inp.thr, st = photo ? 0 : inp.steer;
  if (g.cut) { thr = 0; st = 0; }
  const maxV = 17, acc = thr > 0 ? (J.v < 0 ? 16 : 7.5) : thr < 0 ? (J.v > 0 ? 16 : 5) : 0;
  J.v += thr * acc * dt; if (!thr) J.v -= Math.sign(J.v) * Math.min(Math.abs(J.v), 4.5 * dt);
  // eğim etkisi
  const n = Terrain.normal(J.x, J.z), fx = Math.sin(J.yaw), fz = Math.cos(J.yaw);
  const up = -(n.x * fx + n.z * fz); J.v -= up * 9 * dt;
  J.v = clamp(J.v, -6, maxV * (Terrain.roadAt(J.x, J.z) > 0.3 ? 1 : 0.82));
  J.steer = lerp(J.steer, st, 1 - Math.exp(-dt * 8));
  J.yaw -= J.steer * dt * clamp(Math.abs(J.v) / 5, 0, 1) * 1.25 * Math.sign(J.v || 1);
  let nx = J.x + fx * J.v * dt, nz = J.z + fz * J.v * dt;
  // deniz/kenar
  if (Terrain.height(nx, nz) < 1.2 || Math.abs(nx) > HALF - 30 || Math.abs(nz) > HALF - 30) { nx = J.x; nz = J.z; J.v *= -0.2; if (!g._seaMsg || g.t - g._seaMsg > 4) { g._seaMsg = g.t; toast(g, '🌊 Cip suya giremez!'); } }
  // dik yamaç
  if (Terrain.normal(nx, nz).y < 0.62) { const hd = Terrain.height(nx, nz) - Terrain.height(J.x, J.z); if (hd > 0) { nx = J.x; nz = J.z; J.v *= -0.25; } }
  // ağaç/kaya çarpışma
  const ck = (x, z) => Math.floor(x / 24) + ',' + Math.floor(z / 24);
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
    const list = g.colliders.get((Math.floor(nx / 24) + a) + ',' + (Math.floor(nz / 24) + b)); if (!list) continue;
    for (const c of list) { const dx = nx - c.x, dz = nz - c.z, d = Math.hypot(dx, dz), rr = c.r + 1.3; if (d < rr && d > 0.001) { nx = c.x + dx / d * rr; nz = c.z + dz / d * rr; if (Math.abs(J.v) > 6) { J.shake = 0.4; Audio_.thud(0.5); } J.v *= 0.4; } }
  }
  // dinozor çarpışma
  for (const d of g.dinos) {
    if (d.sp.type === 'flyer' || !d.obj.visible) continue; const dx = nx - d.x, dz = nz - d.z, dd = Math.hypot(dx, dz), rr = d.sp.r * d.size + 1.4;
    if (dd < rr && dd > 0.01) { nx = d.x + dx / dd * rr; nz = d.z + dz / dd * rr; if (Math.abs(J.v) > 4) { J.shake = 0.5; Audio_.thud(0.6); if (d.sp.type !== 'apex' && d.sp.type !== 'pack') scare(g, d, J.x, J.z); } J.v *= 0.3; }
  }
  J.x = nx; J.z = nz;
  // yerleşim (4 tekerlek)
  const hF = Terrain.height(J.x + fx * 1.45, J.z + fz * 1.45), hB = Terrain.height(J.x - fx * 1.45, J.z - fz * 1.45);
  const rx = Math.cos(J.yaw), rz = -Math.sin(J.yaw), hL = Terrain.height(J.x - rx * 1.1, J.z - rz * 1.1), hR = Terrain.height(J.x + rx * 1.1, J.z + rz * 1.1);
  const ty = Math.max((hF + hB + hL + hR) / 4, (hF + hB) / 2) ;
  J.y = lerp(J.y || ty, ty, 1 - Math.exp(-dt * 18));
  J.pitch = lerp(J.pitch, Math.atan2(hB - hF, 2.9), 1 - Math.exp(-dt * 10)); J.roll = lerp(J.roll, Math.atan2(hR - hL, 2.2), 1 - Math.exp(-dt * 10));
  const o = J.obj; o.position.set(J.x, J.y, J.z); o.rotation.set(0, 0, 0); o.rotation.order = 'YXZ'; o.rotation.y = J.yaw; o.rotation.x = J.pitch; o.rotation.z = -J.roll;
  if (J.shake > 0) { J.shake -= dt; o.position.y += Math.sin(g.t * 60) * 0.05; }
  const spin = J.v * dt / 0.52; J.wheels.forEach((w, i) => { w.rotation.x += spin; if (i < 2) w.rotation.y = -J.steer * 0.45; });
  J.hitCd = Math.max(0, J.hitCd - dt);
  if (!photo) Audio_.engine(J.v, Math.abs(thr)); else Audio_.stopEngine();
}

/* ---- kamera ---- */
function updateChaseCam(g, dt) {
  const J = g.jeep, c = g.cam, inp = g.input;
  if (!inp.dragging) inp.camYaw = lerp(inp.camYaw, 0, 1 - Math.exp(-dt * (Math.abs(J.v) > 2 ? 1.6 : 0.3)));
  const yaw = J.yaw + Math.PI + inp.camYaw, dist = 10.5 + Math.abs(J.v) * 0.12, hgt = 4.2 + inp.camPitch * 6;
  const tx = J.x + Math.sin(yaw) * dist, tz = J.z + Math.cos(yaw) * dist;
  let ty = J.y + hgt; ty = Math.max(ty, Terrain.height(tx, tz) + 1.8);
  const k = 1 - Math.exp(-dt * 6); c.position.x = lerp(c.position.x, tx, k); c.position.z = lerp(c.position.z, tz, k); c.position.y = lerp(c.position.y, ty, k);
  if (g.shake > 0) { c.position.x += rand(-1, 1) * g.shake; c.position.y += rand(-1, 1) * g.shake; }
  c.lookAt(J.x, J.y + 2.0, J.z);
  if (c.fov !== 58) { c.fov = 58; c.updateProjectionMatrix(); }
}
function updatePhotoCam(g, dt) {
  const J = g.jeep, c = g.cam, inp = g.input;
  const fx = Math.sin(J.yaw), fz = Math.cos(J.yaw);
  c.position.set(J.x + fx * 0.3, J.y + 2.6, J.z + fz * 0.3);
  const yaw = J.yaw + inp.lookYaw, pit = inp.lookPitch;
  c.lookAt(c.position.x + Math.sin(yaw) * Math.cos(pit) * 10, c.position.y + Math.sin(pit) * 10, c.position.z + Math.cos(yaw) * Math.cos(pit) * 10);
  const fov = lerp(60, 14, inp.zoom); if (Math.abs(c.fov - fov) > 0.05) { c.fov = fov; c.updateProjectionMatrix(); }
}

/* ================================================================
   DİNOZORLAR
   ================================================================ */
async function loadModels(g, onp) {
  const loader = new T.GLTFLoader(); g.models = {};
  const kinds = Object.keys(SPECIES); let done = 0;
  await Promise.all(kinds.map(k => new Promise((res, rej) => {
    loader.load(BASE + k + '.glb?v=' + MODEL_V, gl => {
      gl.scene.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; o.frustumCulled = false; if (o.material) { o.material.envMapIntensity = 0.8; if (k === 'ptera') o.material.side = T.DoubleSide; } } });
      g.models[k] = { scene: gl.scene, clips: gl.animations }; done++; onp(done / kinds.length); res();
    }, undefined, e => rej(new Error('Model indirilemedi: ' + k)));
  })));
}
function makeDino(g, kind, x, z, opts = {}) {
  const M = g.models[kind], sp = SPECIES[kind];
  const inner = T.SkeletonUtils.clone(M.scene); inner.rotation.y = Math.PI;   // model -Z'ye bakıyor
  const obj = new T.Group(); obj.add(inner); const size = opts.size || rand(0.9, 1.08); obj.scale.setScalar(size);
  g.scene.add(obj);
  const mixer = new T.AnimationMixer(inner), acts = {};
  M.clips.forEach(c => { const a = mixer.clipAction(c); acts[c.name] = a; });
  const d = { kind, sp, obj, mixer, acts, cur: null, x, z, y: Terrain.height(x, z), yaw: rand(0, TAU), size, state: 'idle', timer: rand(1, 5), tx: x, tz: z,
    home: { x: opts.hx ?? x, z: opts.hz ?? z, r: opts.hr ?? 80 }, speed: 0, alt: 0, phase: rand(0, TAU), roarCd: rand(5, 15), atkCd: 0, chaseT: 0, flee: 0, id: g.dinos.length, tame: false, mixT: 0 };
  play(d, 'idle', 0); d.mixer.update(rand(0, 3));
  g.dinos.push(d); return d;
}
function play(d, name, fade = 0.35, once = false) {
  if (!d.acts[name]) name = d.acts.idle ? 'idle' : Object.keys(d.acts)[0];
  if (d.cur === name && !once) return;
  const a = d.acts[name], prev = d.cur && d.acts[d.cur];
  a.reset(); a.setLoop(once ? T.LoopOnce : T.LoopRepeat); a.clampWhenFinished = once; a.enabled = true; a.setEffectiveWeight(1); a.play();
  if (prev && prev !== a) prev.crossFadeTo(a, fade, false);
  d.cur = name; d.onceEnd = once ? a.getClip().duration : 0; d.onceT = 0;
}
function spawnDinos(g) {
  g.dinos = [];
  SPAWNS.forEach(([k, n, x, z, r]) => {
    for (let i = 0; i < n; i++) {
      let px = x + rand(-r, r) * 0.5, pz = z + rand(-r, r) * 0.5; let tries = 0;
      while ((Terrain.height(px, pz) < 3 || Math.hypot(px - LAKE.x, (pz - LAKE.z) * 1.25) < LAKE.r) && tries++ < 20) { px = x + rand(-r, r); pz = z + rand(-r, r); }
      const d = makeDino(g, k, px, pz, { hx: x, hz: z, hr: r });
      if (k === 'ptera') { d.alt = rand(35, 70); d.state = 'fly'; d.circle = { x, z, r: rand(60, r), w: rand(0.08, 0.16) * (Math.random() < 0.5 ? 1 : -1) }; play(d, Math.random() < 0.5 ? 'fly' : 'glide'); }
      if (k === 'trex') g.rex = d;
    }
  });
  if (g.save.baby) spawnBaby(g);
}
function spawnBaby(g) {
  if (g.baby) return;
  const s = SITES.nest; g.baby = makeDino(g, 'trex', s.x + 2, s.z + 1, { size: 0.16, hx: s.x, hz: s.z, hr: 12 }); g.baby.isBaby = true; g.baby.sp = Object.assign({}, SPECIES.trex, { type: 'baby', walk: 1.2, run: 3, r: 0.5 });
}
function scare(g, d, fx, fz) { if (d.sp.type === 'giant') return; d.state = 'flee'; d.flee = rand(5, 9); const a = Math.atan2(d.x - fx, d.z - fz); d.tx = d.x + Math.sin(a) * 120; d.tz = d.z + Math.cos(a) * 120; }

function updateDinos(g, dt) {
  const J = g.jeep, P = g.cam.position; const playing = g.mode === 'drive' || g.mode === 'photo';
  g.frameN = (g.frameN || 0) + 1;
  for (const d of g.dinos) {
    const dist = Math.hypot(d.x - P.x, d.z - P.z), far = dist > 330;
    d.obj.visible = !far || d.sp.type === 'flyer' || d.sp.type === 'giant';
    const jd = Math.hypot(d.x - J.x, d.z - J.z);
    think(g, d, dt, jd, playing);
    move(g, d, dt);
    // animasyon: uzaktakileri daha seyrek güncelle
    d.mixT += dt;
    const every = dist < 90 ? 1 : dist < 200 ? 2 : 4;
    if (d.obj.visible && (g.frameN + d.id) % every === 0) { d.mixer.update(d.mixT); d.mixT = 0; }
    if (d.onceEnd) { d.onceT += dt; if (d.onceT >= d.onceEnd - 0.05) { d.onceEnd = 0; d.cur = null; } }
  }
}
function setTarget(d, x, z) { d.tx = x; d.tz = z; }
function wanderPoint(d) { const a = rand(0, TAU), r = rand(0.2, 1) * d.home.r; let x = d.home.x + Math.cos(a) * r, z = d.home.z + Math.sin(a) * r; for (let i = 0; i < 6 && (Terrain.height(x, z) < 3 || Math.hypot(x - LAKE.x, (z - LAKE.z) * 1.25) < LAKE.r * 0.95); i++) { x = d.home.x + rand(-1, 1) * d.home.r; z = d.home.z + rand(-1, 1) * d.home.r; } return [x, z]; }
function think(g, d, dt, jd, playing) {
  const sp = d.sp, J = g.jeep; d.timer -= dt; d.roarCd -= dt; d.atkCd -= dt;
  const t = sp.type;
  if (t === 'flyer') return;
  if (g.erupt && t !== 'apex' && t !== 'pack' && t !== 'baby' && d.state !== 'flee') { d.state = 'flee'; d.flee = 999; setTarget(d, d.x + rand(-80, 80), Math.min(HALF - 120, d.z + 300)); }
  if (d.state === 'roar') { d.speed = 0; if (d.timer <= 0) { d.state = d.next || 'idle'; d.timer = rand(2, 4); } return; }
  if (d.state === 'attack') { d.speed = 0; if (d.timer <= 0) { d.state = d.next || 'chase'; } return; }
  if (d.state === 'cut') return;
  // tehditler
  if ((t === 'herd' || t === 'flock') && g.rex && !g.rex.tame) {
    const rd = Math.hypot(d.x - g.rex.x, d.z - g.rex.z); if (rd < 45 && d.state !== 'flee') scare(g, d, g.rex.x, g.rex.z);
  }
  if (playing && (t === 'herd' || t === 'flock') && d.state !== 'flee' && jd < (t === 'flock' ? 28 : 10) && Math.abs(J.v) > 7) scare(g, d, J.x, J.z);
  if (d.state === 'flee') { d.flee -= dt; if (d.flee <= 0 || Math.hypot(d.tx - d.x, d.tz - d.z) < 6) { d.state = 'idle'; d.timer = rand(2, 5); } return; }
  // yırtıcılar
  const safe = playing && inSafe(J.x, J.z);
  if (t === 'pack' && playing && !g.cut) {
    if (d.state !== 'chase' && jd < 32 && !safe && d.atkCd < 0) { d.state = 'chase'; d.chaseT = 14; if (d.roarCd < 0) { Audio_.screech(clamp(1 - jd / 80, 0, 1) * 0.9); d.roarCd = 6; } }
    if (d.state === 'chase') {
      d.chaseT -= dt; setTarget(d, J.x, J.z);
      if (jd < 3.6 && J.hitCd <= 0) { hitPlayer(g, d); d.state = 'attack'; d.timer = 0.9; d.next = 'back'; play(d, 'attack', 0.15, true); d.atkCd = 6; return; }
      if (d.chaseT < 0 || jd > 75 || safe || Math.hypot(d.x - d.home.x, d.z - d.home.z) > d.home.r * 2.6) { d.state = 'back'; d.atkCd = 5; }
      return;
    }
  }
  if (t === 'apex' && playing && !g.cut) {
    const carrying = g.carry.includes('rex');
    if (d.tame) { if (d.state === 'chase') d.state = 'idle'; }
    else if (carrying) {
      if (jd < 70) { d.state = 'follow'; setTarget(d, J.x - Math.sin(J.yaw) * 16, J.z - Math.cos(J.yaw) * 16); if (d.roarCd < 0 && jd < 45) { roar(g, d, 'follow'); d.roarCd = 14; toast(g, '😱 Anne T-rex seni takip ediyor! Yumurtayı yuvaya götür!'); } return; }
    } else {
      if (d.state !== 'chase' && jd < 55 && !safe && d.atkCd < 0) { roar(g, d, 'chase'); d.chaseT = 16; toast(g, '⚠️ T-REX! Hızlan ve uzaklaş!'); return; }
      if (d.state === 'chase') {
        d.chaseT -= dt; setTarget(d, J.x, J.z);
        if (jd < 7.5 && J.hitCd <= 0) { hitPlayer(g, d); d.state = 'attack'; d.timer = 1.2; d.next = 'back'; play(d, 'attack', 0.15, true); d.atkCd = 10; return; }
        if (d.chaseT < 0 || jd > 95 || safe || Math.hypot(d.x - d.home.x, d.z - d.home.z) > 260) { d.state = 'back'; d.atkCd = 8; roar(g, d, 'back'); }
        return;
      }
    }
  }
  if (d.state === 'back') { setTarget(d, d.home.x, d.home.z); if (Math.hypot(d.x - d.home.x, d.z - d.home.z) < d.home.r * 0.6) { d.state = 'idle'; d.timer = 2; } return; }
  if (d.state === 'follow') { d.state = 'idle'; }
  // sakin davranış
  if (d.timer <= 0) {
    const r = Math.random();
    if (r < 0.45) { d.state = 'wander'; const [x, z] = wanderPoint(d); setTarget(d, x, z); d.timer = rand(8, 20); }
    else if (r < 0.75 && t !== 'apex') { d.state = 'eat'; d.timer = rand(4, 9); }
    else if (r < 0.85 && d.roarCd < 0 && !d.isBaby) { roar(g, d, 'idle'); d.roarCd = rand(15, 35); }
    else { d.state = 'idle'; d.timer = rand(3, 7); }
    // sürü: grubu yakın tut
    if (t === 'herd' || t === 'flock') { const lead = g.dinos.find(o => o.kind === d.kind && o.home === d.home && o !== d && o.state === 'wander'); if (lead && d.state === 'wander' && Math.random() < 0.6) setTarget(d, lead.tx + rand(-10, 10), lead.tz + rand(-10, 10)); }
  }
}
function roar(g, d, next) {
  d.state = 'roar'; d.next = next; d.timer = (d.acts.roar ? d.acts.roar.getClip().duration : 2) * 0.95; play(d, 'roar', 0.2, true);
  const jd = Math.hypot(d.x - g.jeep.x, d.z - g.jeep.z), vol = clamp(1 - jd / (220 * d.sp.snd), 0, 1);
  if (d.kind === 'ptera') Audio_.screech(vol); else Audio_.roar(vol, d.sp.snd * d.size);
  if (d.sp.type === 'apex' && jd < 80) g.shake = Math.max(g.shake || 0, 0.25 * (1 - jd / 80));
}
function inSafe(x, z) { for (const k of ['station', 'hatch', 'heli']) { const s = SITES[k]; if (Math.hypot(x - s.x, z - s.z) < s.r + 6) return true; } return false; }
function move(g, d, dt) {
  const sp = d.sp;
  if (sp.type === 'flyer') {
    const c = d.circle; d.phase += dt * c.w * (g.erupt ? 1.8 : 1);
    const nx = c.x + Math.cos(d.phase) * c.r, nz = c.z + Math.sin(d.phase) * c.r;
    const yaw = Math.atan2(nx - d.x, nz - d.z); d.x = nx; d.z = nz; d.yaw = yaw;
    const gh = Math.max(Terrain.height(d.x, d.z), 0) + d.alt + Math.sin(d.phase * 3) * 6;
    d.y = lerp(d.y, gh, 1 - Math.exp(-dt * 0.8));
    d.obj.position.set(d.x, d.y, d.z); d.obj.rotation.set(0, d.yaw, -Math.sign(c.w) * 0.35);
    if (Math.random() < dt * 0.06) play(d, d.cur === 'fly' ? 'glide' : 'fly', 0.8);
    return;
  }
  let want = 0;
  const dx = d.tx - d.x, dz = d.tz - d.z, dd = Math.hypot(dx, dz);
  const st = d.state;
  if ((st === 'wander' || st === 'flee' || st === 'chase' || st === 'back' || st === 'follow') && dd > 2) {
    want = st === 'flee' || st === 'chase' ? sp.run : st === 'follow' ? Math.min(sp.run, Math.max(sp.walk, Math.hypot(g.jeep.v, 0) * 0.95)) : sp.walk;
    const ty = Math.atan2(dx, dz); d.yaw += clamp(angDiff(d.yaw, ty), -dt * 1.8, dt * 1.8);
  } else if (st === 'wander' && dd <= 2) { d.state = 'idle'; d.timer = rand(2, 5); }
  d.speed = lerp(d.speed, want, 1 - Math.exp(-dt * 2.5));
  let nx = d.x + Math.sin(d.yaw) * d.speed * dt, nz = d.z + Math.cos(d.yaw) * d.speed * dt;
  if (Terrain.height(nx, nz) < 2 || Terrain.normal(nx, nz).y < 0.6) { nx = d.x; nz = d.z; d.yaw += 0.8; if (st === 'wander') d.timer = 0; }
  d.x = nx; d.z = nz;
  // diğer dinozorlardan ayrıl
  if (g.frameN % 3 === d.id % 3) for (const o of g.dinos) { if (o === d || o.sp.type === 'flyer') continue; const ox = d.x - o.x, oz = d.z - o.z, od = Math.hypot(ox, oz), rr = (d.sp.r * d.size + o.sp.r * o.size) * 0.9; if (od < rr && od > 0.01) { d.x += ox / od * (rr - od) * 0.5; d.z += oz / od * (rr - od) * 0.5; } }
  d.y = lerp(d.y, Terrain.height(d.x, d.z), 1 - Math.exp(-dt * 10));
  d.obj.position.set(d.x, d.y, d.z); d.obj.rotation.y = d.yaw;
  // animasyon seçimi
  if (d.onceEnd) return;
  if (d.speed > sp.walk * 1.35) play(d, 'run', 0.3);
  else if (d.speed > 0.35) play(d, 'walk', 0.4);
  else if (st === 'eat') play(d, 'eat', 0.5);
  else play(d, 'idle', 0.5);
  if (d.cur === 'walk' && d.acts.walk) d.acts.walk.timeScale = clamp(d.speed / sp.walk, 0.6, 1.6);
  if (d.cur === 'run' && d.acts.run) d.acts.run.timeScale = clamp(d.speed / sp.run, 0.6, 1.4);
  // T-rex adım sarsıntısı
  if (d.kind === 'trex' && !d.isBaby && d.speed > 1) {
    d.stepT = (d.stepT || 0) + dt * d.speed / 3.2; if (d.stepT > 1) { d.stepT = 0; const jd = Math.hypot(d.x - g.jeep.x, d.z - g.jeep.z); if (jd < 90 && g.mode !== 'title') { Audio_.thud(clamp(1 - jd / 90, 0, 1) * 0.8); g.shake = Math.max(g.shake || 0, 0.12 * (1 - jd / 90)); } }
  }
}
function hitPlayer(g, d) {
  const J = g.jeep; J.hitCd = 3; g.hearts--; J.shake = 0.6; g.shake = 0.6; J.v = -J.v * 0.3;
  Audio_.thud(1); flash(g, 'rgba(255,40,40,0.45)');
  if (g.hearts <= 0) { rescue(g); return; }
  toast(g, d.kind === 'trex' ? '💥 T-rex cipe çarptı! Kaç!' : '💥 Raptor saldırdı! Uzaklaş!');
}
function rescue(g) {
  g.mode = 'cut'; g.cut = { kind: 'rescue', t: 0 };
  fade(g, true); setTimeout(() => {
    const s = SITES.station; g.jeep.x = s.x + 6; g.jeep.z = s.z + 22; g.jeep.yaw = Math.PI; g.jeep.v = 0; g.hearts = 3; g.cut = null; g.mode = 'drive';
    g.dinos.forEach(d => { if (d.state === 'chase') d.state = 'back'; });
    // T-rex görevi sırasında yumurta kucakta kalır
    fade(g, false); radio(g, 'Kurtarma ekibi seni istasyona getirdi. Cipin tamir edildi! ❤️❤️❤️ Daha dikkatli ol, Korucu!');
  }, 1300);
}

/* ================================================================
   YUMURTALAR, GÖREVLER
   ================================================================ */
function buildEggs(g) {
  const tex = eggTex(false), texR = eggTex(true);
  g.eggMat = new T.MeshStandardMaterial({ map: tex, roughness: 0.55 }); g.eggMatR = new T.MeshStandardMaterial({ map: texR, roughness: 0.5 });
  g.eggGeo = new T.SphereGeometry(0.5, 18, 14); g.eggGeo.scale(1, 1.3, 1);
  const beamMat = new T.MeshBasicMaterial({ color: 0xffe28a, transparent: true, opacity: 0.28, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, fog: false });
  g.eggs = EGGS.map(E => {
    const gr = new T.Group(); const egg = new T.Mesh(g.eggGeo, g.eggMat); egg.castShadow = true; egg.position.y = 0.65; gr.add(egg);
    const nest = new T.Mesh(new T.TorusGeometry(0.8, 0.28, 6, 14), new T.MeshStandardMaterial({ color: 0xb8975e, roughness: 1 })); nest.rotation.x = Math.PI / 2; nest.position.y = 0.15; gr.add(nest);
    const beam = new T.Mesh(new T.CylinderGeometry(1.2, 1.2, 160, 12, 1, true), beamMat); beam.position.y = 80; gr.add(beam);
    gr.position.set(E.x, Terrain.height(E.x, E.z), E.z); g.scene.add(gr);
    gr.visible = false; return Object.assign({ gr, egg, beam }, E);
  });
  g.carryMeshes = [];
}
function refreshEggs(g) {
  const S = g.save, ch = S.ch;
  g.eggs.forEach(E => { E.gr.visible = ch === 2 && !S.eggs[E.id] && !g.carry.includes(E.id); });
  // cipteki yumurtalar
  g.carryMeshes.forEach(m => g.jeep.crate.remove(m)); g.carryMeshes = [];
  g.carry.forEach((id, i) => { const m = new T.Mesh(g.eggGeo, id === 'rex' ? g.eggMatR : g.eggMat); if (id === 'rex') m.scale.setScalar(1.5); m.position.set((i % 3 - 1) * 0.55, 0.25, Math.floor(i / 3) * 0.5); g.jeep.crate.add(m); g.carryMeshes.push(m); });
  // kuluçkadaki yumurtalar
  if (g.hatchEggs) g.hatchEggs.forEach(m => g.siteObjs.hatch.remove(m)); g.hatchEggs = [];
  const inHatch = Object.keys(S.eggs).filter(k => S.eggs[k]);
  if (ch === 3 && !g.carry.includes('rex') && !S.rexDone) inHatch.push('rex');
  inHatch.forEach((id, i) => { const m = new T.Mesh(g.eggGeo, id === 'rex' ? g.eggMatR : g.eggMat); if (id === 'rex') m.scale.setScalar(1.6); m.position.copy(id === 'rex' ? new T.Vector3(0, 2.8, 0) : g.hatchSlots[i % 6]); g.siteObjs.hatch.add(m); g.hatchEggs.push(m); });
}
function updateEggs(g, dt) {
  if (!g.eggs) return; const t = g.t;
  g.eggs.forEach((E, i) => { if (!E.gr.visible) return; E.egg.rotation.z = Math.sin(t * 2 + i) * 0.12; E.beam.material.opacity = 0.22 + Math.sin(t * 3 + i) * 0.08; });
}
function updateMission(g, dt) {
  const S = g.save, J = g.jeep; if (g.cut) return;
  const near = s => Math.hypot(J.x - s.x, J.z - s.z) < s.r + 4;
  if (S.ch === 0 && near(SITES.station)) { Audio_.ding(); nextChapter(g); return; }
  if (S.ch === 1) { const n = Object.keys(S.photos).length; if (n >= 3) { Audio_.ding(); nextChapter(g); return; } }
  if (S.ch === 2) {
    for (const E of g.eggs) { if (!E.gr.visible) continue; if (Math.hypot(J.x - E.x, J.z - E.z) < 6.5) { g.carry.push(E.id); E.gr.visible = false; Audio_.ding(1.2); toast(g, `🥚 Yumurta alındı! (${SPECIES[E.kind].tr} yumurtası)`); refreshEggs(g); writeSave(g); } }
    if (near(SITES.hatch) && g.carry.length) {
      g.carry.forEach(id => S.eggs[id] = true); const n = g.carry.length; g.carry = []; Audio_.ding(); refreshEggs(g);
      toast(g, `🏥 ${n} yumurta kuluçkaya bırakıldı! (${Object.keys(S.eggs).length}/4)`); writeSave(g);
      if (Object.keys(S.eggs).length >= 4) setTimeout(() => nextChapter(g), 1800);
    }
  }
  if (S.ch === 3) {
    if (!g.carry.includes('rex') && !S.rexDone && near(SITES.hatch)) { g.carry.push('rex'); refreshEggs(g); Audio_.ding(0.8); toast(g, '🔴 Kırmızı T-rex yumurtası cipte! Yuvaya götür!'); writeSave(g); }
    if (g.carry.includes('rex') && Math.hypot(J.x - SITES.nest.x, J.z - SITES.nest.z) < SITES.nest.r) { nestScene(g); return; }
  }
  if (S.ch === 4) {
    g.eruptT -= dt; if (g.eruptT <= 0) { g.eruptT = 0; if (!g._lost) { g._lost = true; toast(g, '⏰ Çok geç oldu… ama helikopter seni almaya geliyor!'); setTimeout(() => { g._lost = false; endScene(g); }, 1500); } }
    if (near(SITES.heli)) { endScene(g); return; }
  }
}
function nextChapter(g) {
  const S = g.save; S.ch = Math.min(5, S.ch + 1); writeSave(g); g.setupChapter && G.setupChapter.call(g);
}
G.setupChapter = function (first) {
  const g = this, S = g.save, ch = CH[S.ch];
  refreshEggs(g);
  g.erupt = S.ch === 4; setEruption(g, g.erupt);
  if (S.ch === 4) { g.eruptT = 240; Audio_.rumble(true); Audio_.boom(1); g.shake = 1; }
  else Audio_.rumble(false);
  if (g.rex) g.rex.tame = !!S.rexDone;
  radio(g, ch.radio, ch.t);
  updateHUD(g, 0, true);
};
function markers(g) {
  const S = g.save, out = [];
  if (S.ch === 0) out.push(SITES.station);
  if (S.ch === 2) { g.eggs.forEach(E => { if (E.gr.visible) out.push({ x: E.x, z: E.z, i: '🥚', name: 'Yumurta' }); }); if (g.carry.length) out.push(SITES.hatch); }
  if (S.ch === 3) out.push(g.carry.includes('rex') ? SITES.nest : SITES.hatch);
  if (S.ch === 4) out.push(SITES.heli);
  return out;
}

/* ---- ara sahneler ---- */
function nestScene(g) {
  const S = g.save, J = g.jeep, s = SITES.nest; g.mode = 'cut'; J.v = 0; Audio_.stopEngine();
  { const a = Math.atan2(J.x - s.x, J.z - s.z); J.x = s.x + Math.sin(a) * 15; J.z = s.z + Math.cos(a) * 15; J.yaw = a + Math.PI; J.obj.position.set(J.x, Terrain.height(J.x, J.z), J.z); J.obj.rotation.y = J.yaw; }
  g.carry = g.carry.filter(c => c !== 'rex'); refreshEggs(g);
  const egg = new T.Mesh(g.eggGeo, g.eggMatR); egg.scale.setScalar(1.6); egg.position.set(s.x, s.h + 1.6, s.z); g.scene.add(egg);
  const rex = g.rex; rex.state = 'cut'; rex.x = s.x - 30; rex.z = s.z - 18; rex.yaw = Math.atan2(s.x - rex.x, s.z - rex.z); rex.obj.visible = true;
  letterbox(g, true);
  g.cut = { kind: 'nest', t: 0, egg, step: 0 };
}
function updateCut(g, dt) {
  const c = g.cut; c.t += dt; const cam = g.cam;
  if (c.kind === 'nest') {
    const s = SITES.nest, rex = g.rex;
    const a = 0.6 + c.t * 0.08; cam.position.set(s.x + Math.cos(a) * 26, s.h + 9, s.z + Math.sin(a) * 26); cam.lookAt(s.x, s.h + 3, s.z);
    if (c.t < 6) { const tx = s.x - 6, tz = s.z - 4, d = Math.hypot(tx - rex.x, tz - rex.z); if (d > 0.5) { rex.yaw = Math.atan2(tx - rex.x, tz - rex.z); rex.x += Math.sin(rex.yaw) * Math.min(d, 3.2 * dt); rex.z += Math.cos(rex.yaw) * Math.min(d, 3.2 * dt); play(rex, 'walk'); } else play(rex, 'idle'); rex.y = Terrain.height(rex.x, rex.z); rex.obj.position.set(rex.x, rex.y, rex.z); rex.obj.rotation.y = rex.yaw; }
    if (c.step === 0 && c.t > 0.5) { c.step = 1; subtitle(g, 'Anne T-rex yumurtasının kokusunu aldı…'); }
    if (c.step === 1 && c.t > 6.2) { c.step = 2; rex.yaw = Math.atan2(s.x - rex.x, s.z - rex.z); rex.obj.rotation.y = rex.yaw; play(rex, 'eat', 0.4); subtitle(g, 'Yumurtayı yokluyor…'); }
    if (c.step === 2 && c.t > 9) { c.step = 3; c.egg.rotation.z = 0.3; Audio_.click(); subtitle(g, 'Çatırt! 🥚💥'); }
    if (c.step >= 3 && c.step < 5) c.egg.rotation.z = Math.sin(c.t * 30) * 0.25 * (c.t < 11 ? 1 : 0);
    if (c.step === 3 && c.t > 11) { c.step = 4; g.scene.remove(c.egg); g.save.baby = true; spawnBaby(g); const b = g.baby; b.x = s.x; b.z = s.z; b.y = s.h + 0.6; b.yaw = Math.atan2(rex.x - s.x, rex.z - s.z); b.obj.position.set(b.x, b.y, b.z); b.obj.rotation.y = b.yaw; b.state = 'cut'; play(b, 'roar', 0.2, true); Audio_.screech(0.6); subtitle(g, 'Yavru T-rex dünyaya geldi! Ona "Minik" diyelim 🦖💛'); }
    if (c.step === 4 && c.t > 14) { c.step = 5; roar(g, rex, 'cut'); rex.state = 'cut'; subtitle(g, 'Anne T-rex mutlu! Artık sana güveniyor.'); }
    if (c.step === 5 && c.t > 18.5) {
      c.step = 6; g.save.rexDone = true; rex.tame = true; rex.state = 'idle'; rex.home = { x: s.x, z: s.z, r: 50 }; g.baby.state = 'idle'; g.baby.home = { x: s.x, z: s.z, r: 10 };
      letterbox(g, false); g.cut = null; g.mode = 'drive';
      // sürpriz: volkan!
      setTimeout(() => { if (G.running) { nextChapter(g); } }, 2500);
      toast(g, '⭐ Görev tamam! Anne ve yavru T-rex güvende.'); writeSave(g);
    }
    return;
  }
  if (c.kind === 'end') {
    const s = SITES.heli, h = g.heli;
    const k = Math.max(0, c.t - 3); h.position.y = 0.4 + k * k * 1.6; h.rotation.y = k * 0.15; h.userData.rotor.rotation.y += dt * 30; h.userData.trotor.rotation.x += dt * 40;
    g.jeep.obj.visible = c.t < 2.5;
    const hp = new T.Vector3(); h.getWorldPosition(hp);
    const a = 0.3 + c.t * 0.05; cam.position.set(hp.x + Math.cos(a) * 40, Math.max(hp.y + 12, s.h + 14) + c.t * 2, hp.z + Math.sin(a) * 40); cam.lookAt(c.t < 9 ? hp : new T.Vector3(VOLC.x, 150, VOLC.z).lerp(hp, clamp(1 - (c.t - 9) / 4, 0, 1)));
    if (c.step === 0 && c.t > 0.3) { c.step = 1; subtitle(g, 'Helikopter havalanıyor! 🚁'); }
    if (c.step === 1 && c.t > 7) { c.step = 2; subtitle(g, 'Bütün dinozorlar volkandan uzakta, güvende… 🦕🦖'); }
    if (c.step === 2 && c.t > 13) { c.step = 3; showEnd(g); }
    return;
  }
}
function endScene(g) {
  const S = g.save; if (g.cut) return; g.mode = 'cut'; Audio_.stopEngine(); g.jeep.v = 0;
  letterbox(g, true); g.cut = { kind: 'end', t: 0, step: 0 };
  // cip helikoptere
  const s = SITES.heli; g.jeep.x = s.x + 8; g.jeep.z = s.z + 6; g.jeep.obj.position.set(g.jeep.x, s.h, g.jeep.z);
}
function showEnd(g) {
  const S = g.save; const stars = Object.values(S.album).reduce((a, b) => a + (b.stars || 0), 0);
  g.ui.end.innerHTML = `<div class="dw-card"><div class="dw-big">🏆</div><h2>Ada Kurtarıldı!</h2>
    <p>Volkan patladı ama bütün dinozorlar güvende. Minik T-rex ve annesi de!</p>
    <div class="dw-stats"><span>📷 <b>${Object.keys(S.album).length}</b>/9 tür</span><span>⭐ <b>${stars}</b>/27 yıldız</span><span>🥚 <b>5</b>/5 yumurta</span></div>
    <p class="dw-small">Volkan sakinleşince adaya geri dönebilirsin: Serbest Keşif açıldı!</p>
    <button class="dw-btn go" data-a="free">🌴 Serbest Keşfe Dön</button><button class="dw-btn" data-a="album">📖 Dino Rehberi</button></div>`;
  g.ui.end.classList.add('show'); Audio_.ding(); Audio_.rumble(false);
  S.done = true; S.ch = 5; writeSave(g);
}
function freeRoam(g) {
  g.ui.end.classList.remove('show'); letterbox(g, false); g.cut = null;
  g.heli.position.set(0, 0.4, 0); g.heli.rotation.y = 0; g.jeep.obj.visible = true;
  const s = SITES.heli; g.jeep.x = s.x - 10; g.jeep.z = s.z - 20; g.jeep.yaw = -2.2; g.mode = 'drive';
  g.dinos.forEach(d => { if (d.state === 'flee') { d.state = 'back'; d.flee = 0; } });
  G.setupChapter.call(g);
}

/* ---- volkan patlaması ---- */
function buildEffects(g) {
  // ateş taşları
  g.bombs = []; const bm = new T.MeshBasicMaterial({ color: 0xff7a2a, fog: false });
  const bg = new T.IcosahedronGeometry(1.4, 0);
  for (let i = 0; i < 14; i++) { const m = new T.Mesh(bg, bm); m.visible = false; g.scene.add(m); const ring = new T.Mesh(new T.RingGeometry(3.2, 4.2, 24), new T.MeshBasicMaterial({ color: 0xff3a1a, transparent: true, opacity: 0.7, side: T.DoubleSide, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.visible = false; g.scene.add(ring); g.bombs.push({ m, ring, t: 0, on: false }); }
  // kül
  const N = 900, pos = new Float32Array(N * 3); for (let i = 0; i < N; i++) { pos[i * 3] = rand(-60, 60); pos[i * 3 + 1] = rand(0, 40); pos[i * 3 + 2] = rand(-60, 60); }
  const ag = new T.BufferGeometry(); ag.setAttribute('position', new T.BufferAttribute(pos, 3));
  g.ash = new T.Points(ag, new T.PointsMaterial({ color: 0x555049, size: 0.35, transparent: true, opacity: 0.8, depthWrite: false })); g.ash.visible = false; g.scene.add(g.ash);
  // duman sütunu
  const st = canvasTex(128, 128, (c, w, h) => { const gr = c.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(60,55,50,0.9)'); gr.addColorStop(1, 'rgba(60,55,50,0)'); c.fillStyle = gr; c.fillRect(0, 0, w, h); });
  g.smoke = []; const top = Terrain.height(VOLC.x, VOLC.z) + 10;
  for (let i = 0; i < 26; i++) { const s = new T.Sprite(new T.SpriteMaterial({ map: st, transparent: true, depthWrite: false, opacity: 0.0, fog: false })); s.position.set(VOLC.x, top, VOLC.z); s.scale.setScalar(60); s.userData.t = i / 26; g.scene.add(s); g.smoke.push(s); }
}
function setEruption(g, on) {
  const sky = g.sky.material.uniforms;
  if (on) { sky.top.value.set(0x3a1d1a); sky.mid.value.set(0xc0603a); sky.bot.value.set(0x6a3a2a); g.scene.fog.color.set(0x8a5a44); g.scene.fog.far = 520; g.sun.color.set(0xffa070); g.hemi.color.set(0xffb08a); g.craterLight.intensity = 9000; g.crater.material.color.set(0xff6a1a); }
  else { sky.top.value.set(0x3d7cc9); sky.mid.value.set(0xa9cbe6); sky.bot.value.set(0xe8dcc4); g.scene.fog.color.set(0xb9cfe0); g.scene.fog.far = 820; g.sun.color.set(0xfff0d6); g.hemi.color.set(0xcfe6ff); g.craterLight.intensity = 0; g.crater.material.color.set(0xb4461a); }
  g.ash.visible = on; g.smoke.forEach(s => s.material.opacity = on ? 0.5 : 0.18);
}
function updateEffects(g, dt) {
  g.shake = Math.max(0, (g.shake || 0) - dt * 0.8);
  if (g.water) { g.water.nt.offset.x += dt * 0.01; g.water.nt.offset.y += dt * 0.006; }
  g.clouds && g.clouds.forEach((c, i) => { c.position.x += dt * 1.2; if (c.position.x > 1600) c.position.x = -1600; });
  // duman
  const top = Terrain.height(VOLC.x, VOLC.z) + 10;
  g.smoke.forEach(s => { s.userData.t = (s.userData.t + dt * (g.erupt ? 0.05 : 0.02)) % 1; const k = s.userData.t; s.position.set(VOLC.x + Math.sin(k * 7 + s.id) * 30 * k, top + k * (g.erupt ? 420 : 200), VOLC.z + k * 120); s.scale.setScalar(40 + k * (g.erupt ? 260 : 140)); s.material.opacity = (g.erupt ? 0.55 : 0.18) * Math.sin(k * Math.PI); });
  if (g.heli && g.mode !== 'cut') { g.heli.userData.rotor.rotation.y += dt * (g.erupt ? 22 : 0.0); }
  if (!g.erupt) return;
  const J = g.jeep;
  g.ash.position.set(J.x, J.y, J.z); const p = g.ash.geometry.attributes.position; for (let i = 0; i < p.count; i++) { let y = p.getY(i) - dt * 3; if (y < 0) y += 40; p.setY(i, y); } p.needsUpdate = true;
  if (Math.random() < dt * 0.25) { Audio_.boom(0.5); g.shake = Math.max(g.shake, 0.3); }
  g.craterLight.intensity = 7000 + Math.sin(g.t * 7) * 2500;
  for (const b of g.bombs) {
    if (!b.on) {
      if (g.mode === 'drive' && Math.random() < dt * 0.35) {
        b.on = true; b.t = 0; b.dur = rand(3, 4.2);
        const near = Math.random() < 0.55; const a = rand(0, TAU), r = near ? rand(8, 45) : rand(40, 200);
        b.tx = J.x + Math.sin(J.yaw) * (near ? 25 : 0) + Math.cos(a) * r; b.tz = J.z + Math.cos(J.yaw) * (near ? 25 : 0) + Math.sin(a) * r; b.ty = Terrain.height(b.tx, b.tz);
        b.sx = VOLC.x; b.sz = VOLC.z; b.sy = top + 20; b.m.visible = true; b.ring.visible = true; b.ring.position.set(b.tx, b.ty + 0.3, b.tz);
      }
      continue;
    }
    b.t += dt; const k = b.t / b.dur;
    b.m.position.set(lerp(b.sx, b.tx, k), lerp(b.sy, b.ty, k) + Math.sin(k * Math.PI) * 260, lerp(b.sz, b.tz, k)); b.m.rotation.x += dt * 4;
    b.ring.material.opacity = 0.35 + Math.sin(b.t * 12) * 0.3;
    if (k >= 1) {
      b.on = false; b.m.visible = false; b.ring.visible = false;
      const d = Math.hypot(J.x - b.tx, J.z - b.tz); Audio_.boom(clamp(1 - d / 150, 0.15, 1)); g.shake = Math.max(g.shake, clamp(1 - d / 60, 0, 1) * 0.8);
      if (d < 4.6 && J.hitCd <= 0 && g.mode === 'drive') { hitPlayer(g, { kind: 'bomb' }); toast(g, '🔥 Ateş taşı çarptı!'); }
    }
  }
}

/* ================================================================
   FOTOĞRAF
   ================================================================ */
function takePhoto(g) {
  if (g.mode !== 'photo' || g._shooting) return; g._shooting = true;
  Audio_.click(); flash(g, 'rgba(255,255,255,0.9)');
  const cam = g.cam; cam.updateMatrixWorld(); const v = new T.Vector3(), best = { score: 0 };
  for (const d of g.dinos) {
    if (!d.obj.visible || d.isBaby && !g.save.baby) continue;
    const h = (d.kind === 'brachio' ? 7 : d.kind === 'trex' ? 3.4 : d.kind === 'ptera' ? 0 : d.kind === 'raptor' || d.kind === 'galli' ? 1.1 : 1.8) * d.size;
    v.set(d.x, d.y + h, d.z); const dist = v.distanceTo(cam.position); if (dist > 160) continue;
    v.project(cam); if (v.z > 1 || Math.abs(v.x) > 1 || Math.abs(v.y) > 1) continue;
    // görüş hattı
    let blocked = false; for (let i = 1; i < 8; i++) { const k = i / 8; const px = lerp(cam.position.x, d.x, k), pz = lerp(cam.position.z, d.z, k), py = lerp(cam.position.y, d.y + h, k); if (Terrain.height(px, pz) > py + 0.5) { blocked = true; break; } } if (blocked) continue;
    const span = (d.kind === 'brachio' ? 18 : d.kind === 'trex' ? 12 : d.kind === 'ptera' ? 6 : d.kind === 'raptor' ? 3.2 : d.kind === 'galli' ? 5 : 8) * d.size;
    const cover = span / (2 * dist * Math.tan(cam.fov * Math.PI / 360));
    const center = 1 - Math.min(1, Math.hypot(v.x, v.y));
    const action = ['roar', 'run', 'eat', 'fly', 'attack'].includes(d.cur) ? 1 : 0;
    let stars = 1; if (cover > 0.18 && center > 0.55) stars = 2; if (stars === 2 && (action || cover > 0.4) && center > 0.6) stars = 3; if (cover < 0.06) stars = 0;
    const score = stars * 10 + cover * 5 + center;
    if (stars > 0 && score > best.score) Object.assign(best, { d, stars, score, action });
  }
  // küçük resim: bir sonraki çizimden hemen sonra al
  g.pendingShot = () => {
    let img = null;
    try { const c = document.createElement('canvas'); c.width = 320; c.height = 200; const x = c.getContext('2d'); const src = g.renderer.domElement; const sw = src.width, sh = src.height, ar = 320 / 200;
      let w = sw, h = sw / ar; if (h > sh) { h = sh; w = sh * ar; } x.drawImage(src, (sw - w) / 2, (sh - h) / 2, w, h, 0, 0, 320, 200); img = c.toDataURL('image/jpeg', 0.72); } catch (e) { }
    g._shooting = false; photoResult(g, best, img);
  };
}
function photoResult(g, best, img) {
  const S = g.save, u = g.ui;
  if (!best.d) { u.shot.innerHTML = `<div class="dw-card sm"><div class="dw-big">🤷</div><b>Fotoğrafta dinozor yok!</b><p>Bir dinozora yaklaş, ortala ve tekrar dene. Yakınlaştırmak için kaydırıcıyı kullan.</p><button class="dw-btn go" data-a="shotok">Tamam</button></div>`; u.shot.classList.add('show'); return; }
  const k = best.d.isBaby ? 'trex' : best.d.kind, sp = SPECIES[k], old = S.album[k], isNew = !old, better = old && best.stars > (old.stars || 0);
  if (isNew || better) { S.album[k] = { stars: best.stars, img, t: Date.now() }; }
  S.photos[k] = true; writeSave(g);
  const fact = sp.f[Math.floor(Math.random() * sp.f.length)];
  u.shot.innerHTML = `<div class="dw-card sm">${img ? `<img class="dw-photo" src="${img}">` : ''}
    <div class="dw-stars">${'★'.repeat(best.stars)}<span>${'★'.repeat(3 - best.stars)}</span></div>
    <b>${sp.e} ${sp.tr}${best.d.isBaby ? ' (yavru Minik!)' : ''}</b>${isNew ? '<i class="dw-new">YENİ TÜR!</i>' : better ? '<i class="dw-new">REKOR!</i>' : ''}
    <p>💡 ${fact}</p>${best.stars < 3 ? `<p class="dw-small">${best.stars < 2 ? 'İpucu: daha yaklaş ve dinozoru ortala.' : 'İpucu: kükrerken, koşarken ya da yemek yerken çek!'}</p>` : ''}
    <button class="dw-btn go" data-a="shotok">Harika!</button></div>`;
  u.shot.classList.add('show'); Audio_.ding(best.stars >= 3 ? 1.5 : 1);
}

/* ================================================================
   ARAYÜZ
   ================================================================ */
function injectCSS() {
  if (document.getElementById('dwCSS')) return;
  const s = document.createElement('style'); s.id = 'dwCSS'; s.textContent = `
.dw-root{position:absolute;inset:0;overflow:hidden;background:#9cc3e0;touch-action:none;user-select:none;-webkit-user-select:none;font-family:inherit}
.dw-canvas{position:absolute;inset:0;display:block}
.dw-ui{position:absolute;inset:0;pointer-events:none}
.dw-ui>*{pointer-events:auto}
.dw-layer{position:absolute;inset:0;display:none;align-items:center;justify-content:center;z-index:30}.dw-layer.show{display:flex}
.dw-load{background:radial-gradient(circle at 50% 40%,#2c4a2c,#0f1d12);color:#fff;flex-direction:column;gap:14px;z-index:60}
.dw-load .bar{width:min(70vw,420px);height:14px;border-radius:8px;background:#ffffff22;overflow:hidden}.dw-load .bar i{display:block;height:100%;width:0;background:linear-gradient(90deg,#ffd34d,#ff8a3d);transition:width .3s}
.dw-load .t{font-size:clamp(1rem,3vh,1.3rem);opacity:.9;text-align:center}.dw-load .egg{font-size:4rem;animation:dwWob 1.2s infinite}
@keyframes dwWob{0%,100%{transform:rotate(-8deg)}50%{transform:rotate(8deg)}}
.dw-title{background:linear-gradient(180deg,#0006,#0000 35%,#0000 60%,#000a);flex-direction:column;justify-content:space-between;padding:6vh 4vw 5vh}
.dw-title h1{margin:0;color:#fff;font-size:clamp(2.4rem,10vh,5.4rem);letter-spacing:2px;text-shadow:0 4px 0 #0006,0 0 30px #ff8a3d88;text-align:center;line-height:1}
.dw-title h1 small{display:block;font-size:.32em;letter-spacing:6px;color:#ffd34d;margin-top:6px}
.dw-title .row{display:flex;gap:12px;flex-wrap:wrap;justify-content:center}
.dw-btn{border:none;border-radius:18px;padding:12px 22px;font-weight:800;font-size:clamp(1rem,3vh,1.25rem);background:#fff;color:#2b2b2b;box-shadow:0 5px 0 #0003;cursor:pointer;font-family:inherit;margin:4px}
.dw-btn.go{background:linear-gradient(150deg,#ffd34d,#ff8a3d);color:#3a1d00}.dw-btn:active{transform:translateY(3px)}
.dw-hud{position:absolute;inset:0;pointer-events:none;display:none}.dw-hud.show{display:block}.dw-hud .p{pointer-events:auto}
.dw-quest{position:absolute;top:10px;left:50%;transform:translateX(-50%);background:#0009;color:#fff;border-radius:16px;padding:6px 16px;font-weight:700;font-size:clamp(.85rem,2.6vh,1.1rem);max-width:60vw;text-align:center;backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px)}
.dw-quest small{display:block;color:#ffd34d;font-size:.78em}
.dw-hearts{position:absolute;top:10px;left:70px;font-size:clamp(1.1rem,3.4vh,1.6rem);text-shadow:0 2px 4px #0008}
.dw-carry{position:absolute;top:50px;left:72px;color:#fff;font-weight:800;text-shadow:0 2px 4px #000a;font-size:1rem}
.dw-map{position:absolute;top:62px;right:10px;width:clamp(110px,24vh,180px);height:clamp(110px,24vh,180px);border-radius:50%;overflow:hidden;border:4px solid #fff;box-shadow:0 4px 14px #0006;background:#3a6a8a}
.dw-map canvas{width:100%;height:100%}
.dw-joy{position:absolute;left:3vw;bottom:5vh;width:clamp(120px,28vh,190px);height:clamp(120px,28vh,190px);border-radius:50%;background:#ffffff2a;border:3px solid #ffffff66;touch-action:none}
.dw-joy i{position:absolute;left:50%;top:50%;width:42%;height:42%;margin:-21% 0 0 -21%;border-radius:50%;background:#fffd;box-shadow:0 4px 10px #0005}
.dw-btns{position:absolute;right:3vw;bottom:5vh;display:grid;grid-template-columns:auto auto;gap:12px}
.dw-rb{width:clamp(58px,13vh,84px);height:clamp(58px,13vh,84px);border-radius:50%;border:none;background:#fffe;font-size:clamp(1.6rem,5vh,2.4rem);box-shadow:0 5px 0 #0004;display:flex;align-items:center;justify-content:center;flex-direction:column;line-height:1}
.dw-rb small{font-size:.32em;font-weight:800;margin-top:2px}
.dw-rb.cam{background:linear-gradient(150deg,#ffd34d,#ff8a3d)}.dw-rb:active{transform:translateY(3px)}
.dw-pedals{position:absolute;right:3vw;bottom:calc(5vh + clamp(130px,30vh,190px));display:flex;flex-direction:column;gap:10px}
.dw-photo-ui{position:absolute;inset:0;display:none;pointer-events:none}.dw-photo-ui.show{display:block}
.dw-photo-ui .frame{position:absolute;inset:7vh 8vw;border:3px solid #fff8;border-radius:18px;pointer-events:none}
.dw-photo-ui .frame:before{content:'';position:absolute;left:50%;top:50%;width:40px;height:40px;margin:-20px;border:3px solid #fffb;border-radius:50%}
.dw-photo-ui .shutter{position:absolute;right:5vw;top:50%;transform:translateY(-50%);width:clamp(76px,17vh,110px);height:clamp(76px,17vh,110px);border-radius:50%;border:6px solid #fff;background:#ff4d5e;pointer-events:auto;box-shadow:0 0 0 4px #0004}
.dw-photo-ui .zoom{position:absolute;left:4vw;top:50%;transform:translateY(-50%) rotate(-90deg);width:clamp(140px,40vh,260px);pointer-events:auto;accent-color:#ffd34d}
.dw-photo-ui .exit{position:absolute;left:4vw;bottom:5vh;pointer-events:auto}
.dw-photo-ui .hint{position:absolute;top:10px;left:50%;transform:translateX(-50%);color:#fff;background:#0008;border-radius:12px;padding:4px 14px;font-weight:700}
.dw-toast{position:absolute;top:22%;left:50%;transform:translateX(-50%);background:#000b;color:#fff;padding:8px 18px;border-radius:16px;font-weight:800;font-size:clamp(.95rem,3vh,1.25rem);opacity:0;transition:opacity .3s;pointer-events:none;text-align:center;max-width:80vw;z-index:40}
.dw-toast.show{opacity:1}
.dw-radio{position:absolute;left:50%;bottom:4vh;transform:translateX(-50%);width:min(88vw,640px);background:#0f1d12ee;color:#fff;border-radius:20px;padding:12px 16px 12px 72px;display:none;z-index:35;border:3px solid #ffd34d;box-shadow:0 8px 30px #0008}
.dw-radio.show{display:block;animation:dwUp .35s}.dw-radio .dw-btn{padding:6px 16px}.dw-radio .av{position:absolute;left:12px;top:12px;font-size:2.6rem}
.dw-radio b{color:#ffd34d;display:block;font-size:1.05rem}.dw-radio p{margin:4px 0 8px;font-size:clamp(.9rem,2.7vh,1.08rem);line-height:1.35}
@keyframes dwUp{from{transform:translate(-50%,30px);opacity:0}}
.dw-card{background:#fffef8;color:#2b2b2b;border-radius:24px;padding:18px 24px;text-align:center;max-width:min(92vw,520px);box-shadow:0 12px 40px #0008;max-height:90vh;overflow:auto}
.dw-card.sm{max-width:min(90vw,420px)}.dw-card h2{margin:4px 0}.dw-card p{margin:6px 0}.dw-big{font-size:3.4rem}
.dw-photo{width:100%;border-radius:14px;box-shadow:0 4px 0 #0002;transform:rotate(-1.5deg);border:6px solid #fff}
.dw-stars{font-size:2.2rem;color:#ffb400;letter-spacing:4px}.dw-stars span{color:#ddd}
.dw-new{display:inline-block;margin-left:8px;background:#ff4d5e;color:#fff;font-style:normal;border-radius:10px;padding:1px 8px;font-size:.8rem;font-weight:800}
.dw-small{font-size:.85rem;color:#777}
.dw-stats{display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin:10px 0}.dw-stats span{background:#f3eedf;border-radius:12px;padding:6px 12px}
.dw-shade{background:#0007}
.dw-album{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px;margin:10px 0;text-align:left}
.dw-al{background:#f3eedf;border-radius:16px;padding:8px;position:relative}.dw-al .im{height:86px;border-radius:10px;background:#d8d0bc center/cover;display:flex;align-items:center;justify-content:center;font-size:2.4rem}
.dw-al b{display:block;margin-top:4px}.dw-al small{color:#887}.dw-al .st{position:absolute;right:10px;top:10px;color:#ffb400;text-shadow:0 1px 2px #0008;font-size:1.1rem}
.dw-al.no .im{filter:grayscale(1) brightness(.5)}.dw-al.no b{color:#999}
.dw-lb{position:absolute;left:0;right:0;height:0;background:#000;transition:height .5s;z-index:20;pointer-events:none}.dw-lb.t{top:0}.dw-lb.b{bottom:0}.dw-lb.on{height:11vh}
.dw-sub{position:absolute;left:50%;bottom:13vh;transform:translateX(-50%);color:#fff;font-size:clamp(1.1rem,3.6vh,1.6rem);font-weight:800;text-shadow:0 2px 6px #000;z-index:25;text-align:center;opacity:0;transition:opacity .4s;pointer-events:none;width:90vw}
.dw-sub.show{opacity:1}
.dw-flash{position:absolute;inset:0;pointer-events:none;opacity:0;transition:opacity .5s;z-index:22}
.dw-fade{position:absolute;inset:0;background:#000;opacity:0;transition:opacity 1s;pointer-events:none;z-index:50}.dw-fade.on{opacity:1}
.dw-mk{position:absolute;transform:translate(-50%,-100%);font-size:1.6rem;text-shadow:0 2px 6px #000;pointer-events:none;text-align:center;color:#fff;font-weight:800;line-height:1}
.dw-mk small{display:block;font-size:.55rem;background:#0008;border-radius:8px;padding:1px 6px;margin-top:2px}
.dw-timer{position:absolute;top:56px;left:50%;transform:translateX(-50%);background:#c0281a;color:#fff;border-radius:14px;padding:4px 14px;font-weight:900;font-size:clamp(1rem,3.4vh,1.4rem);display:none}
.dw-timer.show{display:block;animation:pulse 1s infinite}
.dw-speed{position:absolute;left:calc(3vw + clamp(120px,28vh,190px) + 14px);bottom:6vh;color:#fff;font-weight:900;font-size:1.3rem;text-shadow:0 2px 4px #000a}
.dw-speed small{font-size:.6em}
@media (max-height:520px){.dw-map{top:54px;width:96px;height:96px}.dw-radio{padding:8px 12px 8px 60px;width:min(56vw,560px);bottom:auto;top:52px}.dw-radio .av{font-size:2rem}.dw-radio p{font-size:.82rem}.dw-quest{max-width:46vw}}
`; document.head.appendChild(s);
}
function el(tag, cls, html, parent) { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; if (parent) parent.appendChild(e); return e; }
function buildUI(g) {
  const ui = g.ui = {}, root = el('div', 'dw-ui', null, g.root);
  ui.root = root;
  ui.load = el('div', 'dw-layer dw-load', '<div class="egg">🥚</div><div class="t"></div><div class="bar"><i></i></div>', root); ui.loadTxt = ui.load.querySelector('.t'); ui.loadBar = ui.load.querySelector('i');
  ui.title = el('div', 'dw-layer dw-title', `<h1>DİNO ADASI<small>VOLKANIN SIRRI</small></h1><div class="row"><button class="dw-btn go" data-a="cont">▶ Devam Et</button><button class="dw-btn" data-a="new">▶ Maceraya Başla</button><button class="dw-btn" data-a="album">📖 Dino Rehberi</button></div>`, root);
  ui.titleCont = ui.title.querySelector('[data-a=cont]'); ui.titleNew = ui.title.querySelector('[data-a=new]');
  ui.hud = el('div', 'dw-hud', '', root);
  ui.quest = el('div', 'dw-quest', '', ui.hud); ui.hearts = el('div', 'dw-hearts', '', ui.hud); ui.carry = el('div', 'dw-carry', '', ui.hud);
  ui.timer = el('div', 'dw-timer', '', ui.hud);
  ui.map = el('div', 'dw-map p', '<canvas width="200" height="200"></canvas>', ui.hud); ui.mapC = ui.map.querySelector('canvas');
  ui.joy = el('div', 'dw-joy p', '<i></i>', ui.hud); ui.knob = ui.joy.querySelector('i');
  ui.speed = el('div', 'dw-speed', '', ui.hud);
  ui.btns = el('div', 'dw-btns p', `<button class="dw-rb" data-a="horn">📯<small>KORNA</small></button><button class="dw-rb cam" data-a="photo">📷<small>FOTO</small></button><button class="dw-rb" data-a="album">📖<small>REHBER</small></button><button class="dw-rb" data-a="bigmap">🗺️<small>HARİTA</small></button>`, ui.hud);
  ui.marks = el('div', '', '', ui.hud); ui.marks.style.cssText = 'position:absolute;inset:0;pointer-events:none';
  ui.photo = el('div', 'dw-photo-ui', `<div class="frame"></div><div class="hint">📷 Sürükleyerek bak • kaydırıcıyla yakınlaş</div><input class="zoom" type="range" min="0" max="1" step="0.01" value="0.2"><button class="shutter" data-a="shoot"></button><button class="dw-btn exit" data-a="photoexit">🚙 Cipe Dön</button>`, root);
  ui.zoom = ui.photo.querySelector('.zoom');
  ui.toast = el('div', 'dw-toast', '', root);
  ui.radio = el('div', 'dw-radio', '<div class="av">👩‍🚀</div><b></b><p></p><button class="dw-btn go" data-a="radiook">Anlaşıldı!</button>', root);
  ui.shot = el('div', 'dw-layer dw-shade', '', root); ui.album = el('div', 'dw-layer dw-shade', '', root); ui.end = el('div', 'dw-layer dw-shade', '', root); ui.bigmap = el('div', 'dw-layer dw-shade', '', root);
  ui.lbT = el('div', 'dw-lb t', '', root); ui.lbB = el('div', 'dw-lb b', '', root); ui.sub = el('div', 'dw-sub', '', root);
  ui.flash = el('div', 'dw-flash', '', root); ui.fade = el('div', 'dw-fade', '', root);
  root.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (!b) return; Audio_.resume(); act(g, b.dataset.a, b); });
}
function act(g, a, b) {
  const u = g.ui;
  if (a === 'new') { if (g.save.started && !confirm('Macera baştan başlasın mı? (Dino Rehberi\'ndeki fotoğrafların korunur)')) return; g.begin(true); }
  if (a === 'cont') g.begin(false);
  if (a === 'horn') { Audio_.horn(); g.dinos.forEach(d => { const jd = Math.hypot(d.x - g.jeep.x, d.z - g.jeep.z); if (jd < 45 && (d.sp.type === 'herd' || d.sp.type === 'flock')) scare(g, d, g.jeep.x, g.jeep.z); if (jd < 45 && d.sp.type === 'pack' && d.state === 'chase') { d.state = 'back'; d.atkCd = 8; } }); }
  if (a === 'photo') { g.mode = 'photo'; g.input.lookYaw = 0; g.input.lookPitch = 0.05; g.input.zoom = +u.zoom.value; u.photo.classList.add('show'); u.hud.classList.remove('show'); }
  if (a === 'photoexit') { g.mode = 'drive'; u.photo.classList.remove('show'); u.hud.classList.add('show'); }
  if (a === 'shoot') takePhoto(g);
  if (a === 'shotok') u.shot.classList.remove('show');
  if (a === 'radiook') { u.radio.classList.remove('show'); if (g.mode === 'title') return; }
  if (a === 'album') showAlbum(g);
  if (a === 'albumclose') u.album.classList.remove('show');
  if (a === 'bigmap') showBigMap(g);
  if (a === 'mapclose') u.bigmap.classList.remove('show');
  if (a === 'free') freeRoam(g);
}
function showAlbum(g) {
  const S = g.save; const stars = Object.values(S.album).reduce((a, b) => a + (b.stars || 0), 0);
  g.ui.album.innerHTML = `<div class="dw-card" style="max-width:min(94vw,760px)"><h2>📖 Dino Rehberi <small style="color:#999">⭐ ${stars}/27</small></h2>
    <div class="dw-album">${Object.entries(SPECIES).map(([k, sp]) => { const a = S.album[k]; return `<div class="dw-al ${a ? '' : 'no'}"><div class="im" ${a && a.img ? `style="background-image:url(${a.img})"` : ''}>${a && a.img ? '' : a ? sp.e : '❓'}</div>
      ${a ? `<span class="st">${'★'.repeat(a.stars)}</span>` : ''}<b>${a ? sp.tr : '???'}</b><small>${a ? sp.f[0] : 'Henüz fotoğrafı çekilmedi'}</small></div>`; }).join('')}</div>
    <button class="dw-btn go" data-a="albumclose">Kapat</button></div>`;
  g.ui.album.classList.add('show');
}
function showBigMap(g) {
  g.ui.bigmap.innerHTML = `<div class="dw-card" style="padding:12px"><canvas width="520" height="520" style="width:min(80vh,86vw);height:min(80vh,86vw);border-radius:16px"></canvas><br><button class="dw-btn go" data-a="mapclose">Kapat</button></div>`;
  g.ui.bigmap.classList.add('show'); drawMap(g, g.ui.bigmap.querySelector('canvas'), true);
}
let mapBase = null;
function drawMapBase() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'), id = x.createImageData(256, 256);
  for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) {
    const wx = -HALF + (i + 0.5) * CELL, wz = -HALF + (j + 0.5) * CELL, h = Terrain.height(wx, wz), k = (j * 256 + i) * 4;
    let r, gg, b;
    if (h < 1) { r = 58; gg = 112; b = 150; } else if (Math.hypot(wx - LAKE.x, (wz - LAKE.z) * 1.25) < LAKE.r * 0.95 && h < LAKE.h) { r = 70; gg = 130; b = 150; }
    else { const f = forestAt(wx, wz); r = 110 - f * 50 + h * 0.3; gg = 140 - f * 40 + h * 0.15; b = 70 - f * 20 + h * 0.4; if (h < 4) { r = 200; gg = 185; b = 140; } if (h > 90) { r = 120 + h * 0.2; gg = 110 + h * 0.15; b = 100 + h * 0.15; } if (Terrain.roadAt(wx, wz) > 0.4) { r = 200; gg = 170; b = 120; } }
    id.data[k] = r; id.data[k + 1] = gg; id.data[k + 2] = b; id.data[k + 3] = 255;
  }
  x.putImageData(id, 0, 0); return c;
}
function drawMap(g, cv, full) {
  if (!mapBase) mapBase = drawMapBase();
  const x = cv.getContext('2d'), W = cv.width, J = g.jeep;
  x.save(); x.clearRect(0, 0, W, W);
  const scale = full ? W / WORLD : W / 420; const cx = full ? 0 : J.x, cz = full ? 0 : J.z;
  const toS = (wx, wz) => [W / 2 + (wx - cx) * scale, W / 2 + (wz - cz) * scale];
  const [ox, oz] = toS(-HALF, -HALF); x.imageSmoothingEnabled = true; x.drawImage(mapBase, ox, oz, WORLD * scale, WORLD * scale);
  x.font = `${full ? 22 : 18}px sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
  for (const s of Object.values(SITES)) { const [sx, sz] = toS(s.x, s.z); x.fillText(s.i, sx, sz); if (full) { x.fillStyle = '#fff'; x.font = 'bold 13px sans-serif'; x.fillText(s.name, sx, sz + 18); x.font = '22px sans-serif'; } }
  const [vx, vz] = toS(VOLC.x, VOLC.z); x.fillText('🌋', vx, vz);
  for (const m of markers(g)) { if (m.i !== '🥚') continue; const [mx, mz] = toS(m.x, m.z); x.fillText('🥚', mx, mz); }
  if (full) for (const d of g.dinos) { if (!g.save.album[d.kind] || d.sp.type === 'flyer') continue; const [dx, dz] = toS(d.x, d.z); x.fillStyle = d.sp.type === 'apex' || d.sp.type === 'pack' ? '#ff4d4d' : '#ffe066'; x.beginPath(); x.arc(dx, dz, 3, 0, TAU); x.fill(); }
  // oyuncu oku
  const [px, pz] = toS(J.x, J.z); x.translate(px, pz); x.rotate(-J.yaw + Math.PI); x.fillStyle = '#ff3b30'; x.strokeStyle = '#fff'; x.lineWidth = 2;
  x.beginPath(); x.moveTo(0, -9); x.lineTo(7, 8); x.lineTo(0, 4); x.lineTo(-7, 8); x.closePath(); x.fill(); x.stroke();
  x.restore();
}
function updateHUD(g, dt, force) {
  const u = g.ui, S = g.save; if (g.mode === 'drive' || force) u.hud.classList.add('show');
  const ch = CH[S.ch]; let goal = ch.goal;
  if (S.ch === 1) goal += ` (${Object.keys(S.photos).length}/3)`;
  if (S.ch === 2) goal = `Yumurtaları bul 🥚 ${Object.keys(S.eggs).length + g.carry.length}/4` + (g.carry.length ? ' • Kuluçkaya götür!' : '');
  if (S.ch === 3) goal = g.carry.includes('rex') ? 'Kırmızı yumurtayı T-rex yuvasına götür 🪺' : 'Kuluçka Merkezi\'nden kırmızı yumurtayı al 🔴';
  const qh = `<small>${ch.t}</small>${goal}`; if (u._q !== qh) { u.quest.innerHTML = qh; u._q = qh; }
  const hh = '❤️'.repeat(Math.max(0, g.hearts)) + '🤍'.repeat(Math.max(0, 3 - g.hearts)); if (u._h !== hh) { u.hearts.textContent = hh; u._h = hh; }
  const cc = g.carry.length ? '🥚'.repeat(g.carry.filter(c => c !== 'rex').length) + (g.carry.includes('rex') ? '🔴' : '') : ''; if (u._c !== cc) { u.carry.textContent = cc; u._c = cc; }
  u.timer.classList.toggle('show', S.ch === 4 && !g.cut); if (S.ch === 4) { const s = Math.ceil(g.eruptT); u.timer.textContent = `🌋 ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }
  const sp = Math.round(Math.abs(g.jeep.v) * 3.6); if (u._sp !== sp) { u.speed.innerHTML = `${sp}<small> km/s</small>`; u._sp = sp; }
  g.mapT = (g.mapT || 0) + dt; if (g.mapT > 0.15 || force) { g.mapT = 0; drawMap(g, u.mapC, false); }
  // ekranda hedef işaretleri
  const ms = markers(g); let h = ''; const v = new T.Vector3();
  for (const m of ms) {
    const y = Terrain.height(m.x, m.z) + (m.i === '🥚' ? 4 : 14); v.set(m.x, y, m.z); const d = Math.hypot(m.x - g.jeep.x, m.z - g.jeep.z); v.project(g.cam);
    if (v.z > 1) continue; let sx = (v.x * 0.5 + 0.5) * g.W, sy = (-v.y * 0.5 + 0.5) * g.H;
    sx = clamp(sx, 30, g.W - 30); sy = clamp(sy, 70, g.H - 30);
    h += `<div class="dw-mk" style="left:${sx}px;top:${sy}px">${m.i || '📍'}<small>${Math.round(d)} m</small></div>`;
  }
  if (u._m !== h) { u.marks.innerHTML = h; u._m = h; }
}
let toastT = 0;
function toast(g, msg) { const t = g.ui.toast; t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2800); }
let radioT = 0;
function radio(g, msg, title) { const r = g.ui.radio; r.querySelector('b').textContent = '📻 Ada Şefi Deniz' + (title ? ' — ' + title : ''); r.querySelector('p').textContent = msg; r.classList.add('show'); Audio_.chirp(0.8); clearTimeout(radioT); radioT = setTimeout(() => r.classList.remove('show'), 9000 + msg.length * 45); }
let subT = 0;
function subtitle(g, msg) { const s = g.ui.sub; s.textContent = msg; s.classList.add('show'); clearTimeout(subT); subT = setTimeout(() => s.classList.remove('show'), 3200); }
function flash(g, col) { const f = g.ui.flash; f.style.transition = 'none'; f.style.background = col; f.style.opacity = 1; requestAnimationFrame(() => { f.style.transition = 'opacity .6s'; f.style.opacity = 0; }); }
function fade(g, on) { g.ui.fade.classList.toggle('on', on); }
function letterbox(g, on) { g.ui.lbT.classList.toggle('on', on); g.ui.lbB.classList.toggle('on', on); g.ui.hud.classList.toggle('show', !on); g.ui.timer.classList.remove('show'); }

/* ---------------- giriş ---------------- */
function bindInput(g) {
  const inp = g.input = { thr: 0, steer: 0, camYaw: 0, camPitch: 0, lookYaw: 0, lookPitch: 0, zoom: 0.2, dragging: false, keys: {} };
  const joy = g.ui.joy, knob = g.ui.knob; let jid = null, jc = null;
  const joyMove = (x, y) => { const r = joy.getBoundingClientRect(), R = r.width / 2; let dx = (x - (r.left + R)) / R, dy = (y - (r.top + R)) / R; const m = Math.hypot(dx, dy); if (m > 1) { dx /= m; dy /= m; } knob.style.transform = `translate(${dx * R * 0.6}px,${dy * R * 0.6}px)`; inp.steer = dx; inp.thr = clamp(-dy * 1.25, -1, 1); if (Math.abs(inp.thr) < 0.12) inp.thr = 0; };
  const joyEnd = () => { jid = null; knob.style.transform = ''; inp.steer = 0; inp.thr = 0; };
  joy.addEventListener('pointerdown', e => { Audio_.resume(); jid = e.pointerId; joy.setPointerCapture(e.pointerId); joyMove(e.clientX, e.clientY); e.preventDefault(); });
  joy.addEventListener('pointermove', e => { if (e.pointerId === jid) joyMove(e.clientX, e.clientY); });
  joy.addEventListener('pointerup', e => { if (e.pointerId === jid) joyEnd(); }); joy.addEventListener('pointercancel', joyEnd);
  // kamera sürükleme (boş alanda)
  const cv = g.renderer.domElement; let did = null, lx = 0, ly = 0;
  const pd = e => { if (did != null) return; did = e.pointerId; lx = e.clientX; ly = e.clientY; inp.dragging = true; Audio_.resume(); };
  const pm = e => { if (e.pointerId !== did) return; const dx = e.clientX - lx, dy = e.clientY - ly; lx = e.clientX; ly = e.clientY;
    if (g.mode === 'photo') { const k = (1 - inp.zoom * 0.8) * 0.005; inp.lookYaw -= dx * k; inp.lookPitch = clamp(inp.lookPitch - dy * k, -0.6, 0.8); }
    else { inp.camYaw -= dx * 0.006; inp.camPitch = clamp(inp.camPitch + dy * 0.004, -0.35, 1.2); } };
  const pu = e => { if (e.pointerId === did) { did = null; inp.dragging = false; } };
  cv.addEventListener('pointerdown', pd); window.addEventListener('pointermove', pm); window.addEventListener('pointerup', pu); window.addEventListener('pointercancel', pu);
  g.ui.zoom.addEventListener('input', () => inp.zoom = +g.ui.zoom.value);
  const kd = e => { const k = e.key.toLowerCase(); inp.keys[k] = true; keyApply(); if (k === ' ' && g.mode === 'photo') takePhoto(g); if (k === 'c' && (g.mode === 'drive' || g.mode === 'photo')) act(g, g.mode === 'drive' ? 'photo' : 'photoexit'); if (k === 'h') act(g, 'horn'); };
  const ku = e => { inp.keys[e.key.toLowerCase()] = false; keyApply(); };
  const keyApply = () => { if (jid != null) return; const K = inp.keys; inp.thr = (K.w || K.arrowup ? 1 : 0) - (K.s || K.arrowdown ? 1 : 0); inp.steer = (K.d || K.arrowright ? 1 : 0) - (K.a || K.arrowleft ? 1 : 0); };
  window.addEventListener('keydown', kd); window.addEventListener('keyup', ku);
  const vis = () => { if (document.hidden) { Audio_.stopEngine(); writeSave(g); } };
  document.addEventListener('visibilitychange', vis);
  const autosave = setInterval(() => writeSave(g), 15000);
  g.unbind = () => { window.removeEventListener('pointermove', pm); window.removeEventListener('pointerup', pu); window.removeEventListener('pointercancel', pu); window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); document.removeEventListener('visibilitychange', vis); clearInterval(autosave); };
}
G._dbg = { Terrain, SITES, SPECIES, CH, takePhoto, nextChapter, endScene };
})();
