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
const MODEL_V = 2;
const SND_V = 1;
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
  spino: { n: 'Spinosaurus', tr: 'Spinosaurus', e: '🐊', scale: 1, r: 2.8, walk: 2.2, run: 8.0, type: 'pack', snd: 1.1,
    f: ['Bilinen en uzun etçil dinozor: 15 metreyi geçebilirdi!', 'Sırtındaki dev yelkenle tanınır.', 'Timsah gibi uzun çenesiyle balık avlardı; suda yüzebiliyordu.'] },
  ptera: { n: 'Pteranodon', tr: 'Pteranodon', e: '🪽', scale: 1, r: 1.5, walk: 11, run: 15, type: 'flyer', snd: 0.4,
    f: ['Aslında dinozor değil, uçan bir sürüngendir (pterosaur).', 'Kanat açıklığı 6 metreyi geçerdi.', 'Denizden balık yakalayarak beslenirdi.'] },
};
const SPAWNS = [
  ['trex', 1, 300, -250, 70], ['raptor', 4, -400, -40, 90], ['triceratops', 4, 60, 120, 110], ['brachio', 3, 210, -110, 90], ['stego', 3, -200, 400, 90],
  ['parasaur', 5, 120, 30, 120], ['ankylo', 2, 120, 380, 70], ['galli', 7, 260, 180, 130], ['ptera', 4, -560, 120, 160], ['ptera', 2, 230, -20, 120], ['spino', 1, 120, -60, 40],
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
    buildSites(this); buildJeep(this); buildEggs(this); buildEffects(this); buildBlood(this); buildRain(this);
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
    SFX.stopAll(); SFX.ready = false; SFX.loading = false; SFX.bufs = {}; Audio_.close();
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
    Audio_.init(); Audio_.resume(); SFX.load();
    this.play = 'ranger'; this.jeep.obj.visible = true;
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
    if (this.hitStop > 0) { this.hitStop -= dt; dt *= 0.08; }
    if (this.slowmo > 0) { this.slowmo -= dt; dt *= 0.45; }
    const hunt = this.play === 'hunter' && (this.mode === 'hunt' || this.mode === 'cut');
    const playing = this.mode === 'drive' || this.mode === 'photo';
    if (this.mode === 'title') { this.titleT += dt; const a = this.titleT * 0.05; this.cam.position.set(Math.cos(a) * 420, 170, Math.sin(a) * 420 + 50); this.cam.lookAt(0, 40, -120); }
    if (playing) { updateJeep(this, dt); }
    if (hunt) { if (this.mode === 'hunt') updatePlayer(this, dt); updateWorldH(this, dt); }
    updateBlood(this, dt);
    updateDinos(this, dt);
    updateEggs(this, dt);
    updateEffects(this, dt);
    if (playing) { updateMission(this, dt); }
    if (this.cut) updateCut(this, dt);
    else if (this.mode === 'drive') updateChaseCam(this, dt);
    else if (hunt) updateDinoCam(this, dt);
    else if (this.mode === 'photo') updatePhotoCam(this, dt);
    updateGrass(this);
    updateSun(this);
    if (playing) updateHUD(this, dt);
    if (hunt && this.mode === 'hunt') { updateHHUD(this); if (this.save.hunt && (this.t % 1) < dt) H.checkQuest(this); }
    SFX.listener(this.cam);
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
  const p = g.mode === 'title' ? g.cam.position : g.play === 'hunter' && g.P ? g.P.d.obj.position : g.jeep.obj.position;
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
    }, undefined, e => { done++; onp(done / kinds.length); console.warn('model yok', k); res(); });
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
    if (!g.models[k]) return;
    for (let i = 0; i < n; i++) {
      let px = x + rand(-r, r) * 0.5, pz = z + rand(-r, r) * 0.5; let tries = 0;
      while ((Terrain.height(px, pz) < 3 || Math.hypot(px - LAKE.x, (pz - LAKE.z) * 1.25) < LAKE.r) && tries++ < 20) { px = x + rand(-r, r); pz = z + rand(-r, r); }
      const d = makeDino(g, k, px, pz, { hx: x, hz: z, hr: r });
      if (k === 'ptera') { d.alt = rand(35, 70); d.state = 'fly'; d.circle = { x, z, r: rand(60, r), w: rand(0.08, 0.16) * (Math.random() < 0.5 ? 1 : -1) }; play(d, Math.random() < 0.5 ? 'fly' : 'glide'); }
      if (k === 'trex') g.rex = d;
      if (k === 'spino') g.spino = d;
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
    d.obj.visible = !far || d.sp.type === 'flyer' || d.sp.type === 'giant' || d.isPlayer;
    const jd = Math.hypot(d.x - J.x, d.z - J.z);
    if (g.play === 'hunter') { if (!d.isPlayer) { thinkH(g, d, dt); moveH(g, d, dt); } }
    else { think(g, d, dt, jd, playing); move(g, d, dt); }
    // animasyon: uzaktakileri daha seyrek güncelle
    d.mixT += dt;
    const every = d.isPlayer || dist < 90 ? 1 : dist < 200 ? 2 : 4;
    if (d.obj.visible && (g.frameN + d.id) % every === 0) { d.mixer.update(d.mixT); d.mixT = 0; }
    if (d.onceEnd) { d.onceT += dt; if (d.onceT >= d.onceEnd - 0.05) { d.onceEnd = 0; if (!d.dead && !(d.isPlayer && g.P && g.P.dead)) d.cur = null; } }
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
  if (SFX.ready) voice(g, d); else if (d.kind === 'ptera') Audio_.screech(vol); else Audio_.roar(vol, d.sp.snd * d.size);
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
    d.stepT = (d.stepT || 0) + dt * d.speed / 3.2; if (d.stepT > 1) { d.stepT = 0; const jd = Math.hypot(d.x - g.jeep.x, d.z - g.jeep.z); if (jd < 90 && g.mode !== 'title') { if (SFX.ready) SFX.play('step_heavy', { pos: d.obj.position, vol: 0.9 }); else Audio_.thud(clamp(1 - jd / 90, 0, 1) * 0.8); g.shake = Math.max(g.shake || 0, 0.12 * (1 - jd / 90)); } }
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
  const J = g.play === 'hunter' && g.P ? { x: g.P.d.x, y: g.P.d.y, z: g.P.d.z, yaw: g.P.d.yaw, hitCd: g.P.inv } : g.jeep;
  g.ash.position.set(J.x, J.y, J.z); const p = g.ash.geometry.attributes.position; for (let i = 0; i < p.count; i++) { let y = p.getY(i) - dt * 3; if (y < 0) y += 40; p.setY(i, y); } p.needsUpdate = true;
  if (Math.random() < dt * 0.25) { if (SFX.ready) SFX.play('thunder', { vol: 0.7, rate: 0.6 }); else Audio_.boom(0.5); g.shake = Math.max(g.shake, 0.3); }
  g.craterLight.intensity = 7000 + Math.sin(g.t * 7) * 2500;
  for (const b of g.bombs) {
    if (!b.on) {
      if ((g.mode === 'drive' || g.mode === 'hunt') && Math.random() < dt * 0.35) {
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
      if (g.mode === 'hunt' && d < 6) { damage(g, g.P.d, g.P.maxHp * 0.22, { kind: null, x: b.tx, z: b.tz }, false); toast(g, '🔥 Ateş taşı çarptı!'); }
      else if (d < 4.6 && J.hitCd <= 0 && g.mode === 'drive') { hitPlayer(g, { kind: 'bomb' }); toast(g, '🔥 Ateş taşı çarptı!'); }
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
.dw-btn.big{font-size:clamp(1.2rem,4vh,1.6rem);padding:14px 28px}
.dw-hh .hbars{position:absolute;top:12px;left:72px;display:flex;flex-direction:column;gap:5px;width:clamp(160px,30vw,280px)}
.hb{position:relative;height:14px;border-radius:8px;background:#0008;overflow:hidden;box-shadow:0 2px 6px #0006}.hb i{position:absolute;inset:0 auto 0 0;transition:width .15s}
.hb span{position:absolute;left:6px;top:-1px;font-size:11px;font-weight:900;color:#fff;text-shadow:0 1px 2px #000}
.hb.hp{height:18px}.hb.hp i{background:linear-gradient(#ff5a5a,#b01c1c)}.hb.st i{background:linear-gradient(#ffe36a,#d9a400)}.hb.fd i{background:linear-gradient(#8fe36a,#3f9a1c)}
.hb.boss{height:16px;width:min(60vw,520px);margin:4px auto 0}.hb.boss i{background:linear-gradient(#ff7a3a,#a81010)}
.dw-hh .hboss{position:absolute;top:78px;left:50%;transform:translateX(-50%);text-align:center;color:#fff;font-weight:900;text-shadow:0 2px 4px #000}
.dw-hh .hlvl{position:absolute;top:84px;left:72px;color:#fff;font-weight:800;text-shadow:0 2px 4px #000;font-size:.9rem}
.dw-hh .hlvl .xp{width:120px;height:6px;background:#0007;border-radius:4px;overflow:hidden;margin-top:3px}.dw-hh .hlvl .xp i{display:block;height:100%;background:#7ad7ff}
.dw-hh .hq{position:absolute;top:10px;left:50%;transform:translateX(-50%);background:#0009;color:#fff;border-radius:16px;padding:6px 16px;font-weight:700;font-size:clamp(.8rem,2.4vh,1rem);max-width:44vw;text-align:center}
.dw-hh .hq small{display:block;color:#ffd34d;font-size:.78em}
.hbtn{position:absolute;right:3vw;bottom:4vh;display:grid;grid-template-columns:auto auto;gap:12px;align-items:end}
.dw-rb.big{width:clamp(84px,19vh,120px);height:clamp(84px,19vh,120px);font-size:clamp(2.2rem,7vh,3.2rem);background:linear-gradient(150deg,#ff6a5a,#b0201a);color:#fff;grid-row:span 2}
.dw-rb.eat.glow{background:linear-gradient(150deg,#9ef07a,#3f9a1c);animation:pulse 1s infinite}
.dw-rb.on{background:#ffd34d}
.hvig{position:absolute;inset:0;pointer-events:none;background:radial-gradient(ellipse at center,transparent 45%,rgba(150,0,0,.85) 100%);opacity:0;transition:opacity .3s}
.dw-root:after{content:'';position:absolute;inset:0;pointer-events:none;background:radial-gradient(ellipse at center,transparent 60%,rgba(0,0,0,.35) 100%);z-index:5}
.dw-pickg{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin:12px 0}.dw-pk{background:#f3eedf;border-radius:18px;padding:12px;cursor:pointer;border:3px solid transparent}
.dw-pk:hover{border-color:#ff8a3d}.dw-pk .e{font-size:3rem}.dw-pk b{display:block;font-size:1.15rem}.dw-pk small{color:#776}
@media (max-width:700px){.dw-pickg{grid-template-columns:1fr}}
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
  ui.title = el('div', 'dw-layer dw-title', `<h1>DİNO ADASI<small>AV VE HAYATTA KALMA</small></h1><div class="row"><button class="dw-btn go big" data-a="hpick">🦖 AVCI MODU</button><button class="dw-btn" data-a="cont">🚙 Korucu: Devam</button><button class="dw-btn" data-a="new">🚙 Korucu Macerası</button><button class="dw-btn" data-a="album">📖 Rehber</button></div>`, root);
  ui.pick = el('div', 'dw-layer dw-shade', '', root);
  ui.hhud = el('div', 'dw-hud dw-hh', `<div class="hlvl"></div><div class="hbars"></div><div class="hq"></div><div class="hboss" style="display:none"></div>
    <div class="dw-joy p"><i></i></div><div class="hbtn p"><button class="dw-rb big bite" data-h="bite">🦷<small>ISIR</small></button><button class="dw-rb" data-h="roar">🗣️<small>KÜKRE</small></button><button class="dw-rb eat" data-h="eat">🍖<small>YE</small></button><button class="dw-rb" data-h="sprint">🏃<small>KOŞ</small></button></div>
    <div class="dw-map p"><canvas width="200" height="200"></canvas></div><div class="hvig"></div>`, root);
  ui.hbars = ui.hhud.querySelector('.hbars'); ui.hlvl = ui.hhud.querySelector('.hlvl'); ui.hq = ui.hhud.querySelector('.hq'); ui.hboss = ui.hhud.querySelector('.hboss'); ui.hvig = ui.hhud.querySelector('.hvig');
  ui.eatBtn = ui.hhud.querySelector('.eat'); ui.hjoy = ui.hhud.querySelector('.dw-joy'); ui.hknob = ui.hjoy.querySelector('i'); ui.hmapC = ui.hhud.querySelector('canvas');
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
  if (a === 'hpick') {
    Audio_.init(); Audio_.resume(); SFX.load();
    const Hs = g.save.hunt;
    u.pick.innerHTML = `<div class="dw-card" style="max-width:min(94vw,760px)"><h2>🦖 Dinozorunu Seç</h2><p class="dw-small">Avlan, leş ye, büyü. Raptor sürülerini, rakip T-rex'i ve Nehrin Kralı'nı yen!</p>
      <div class="dw-pickg">${Object.entries(PLAYABLE).filter(([k]) => g.models[k]).map(([k, p]) => `<div class="dw-pk" data-a="hgo" data-k="${k}"><div class="e">${SPECIES[k].e}</div><b>${p.n}</b><small>${p.d}</small>${Hs && Hs.kind === k ? `<div style="margin-top:6px;font-weight:800;color:#c05a00">▶ Devam: Seviye ${Hs.lvl}, Görev ${Math.min(Hs.qi + 1, HQ.length)}</div>` : ''}</div>`).join('')}</div>
      <button class="dw-btn" data-a="hpickclose">Geri</button></div>`;
    u.pick.classList.add('show');
  }
  if (a === 'hpickclose') u.pick.classList.remove('show');
  if (a === 'hgo') { const k = b.dataset.k; g.camH = { yaw: Math.PI }; H.start(g, k, false); g.camH.yaw = g.P.d.yaw; }
  if (a === 'hrespawn') respawnPlayer(g);
  if (a === 'hfree') { u.end.classList.remove('show'); g.mode = 'hunt'; g.erupt = false; setEruption(g, false); Audio_.rumble(false); }
  if (a === 'htitle') { writeSave(g); const root = g.root, o = g.opts; g.stop(); g.start(root, o); }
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
  const x = cv.getContext('2d'), W = cv.width, J = g.play === 'hunter' && g.P ? g.P.d : g.jeep;
  x.save(); x.clearRect(0, 0, W, W);
  const scale = full ? W / WORLD : W / 420; const cx = full ? 0 : J.x, cz = full ? 0 : J.z;
  const toS = (wx, wz) => [W / 2 + (wx - cx) * scale, W / 2 + (wz - cz) * scale];
  const [ox, oz] = toS(-HALF, -HALF); x.imageSmoothingEnabled = true; x.drawImage(mapBase, ox, oz, WORLD * scale, WORLD * scale);
  x.font = `${full ? 22 : 18}px sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
  for (const s of Object.values(SITES)) { const [sx, sz] = toS(s.x, s.z); x.fillText(s.i, sx, sz); if (full) { x.fillStyle = '#fff'; x.font = 'bold 13px sans-serif'; x.fillText(s.name, sx, sz + 18); x.font = '22px sans-serif'; } }
  const [vx, vz] = toS(VOLC.x, VOLC.z); x.fillText('🌋', vx, vz);
  for (const m of (g.play === 'hunter' ? [] : markers(g))) { if (m.i !== '🥚') continue; const [mx, mz] = toS(m.x, m.z); x.fillText('🥚', mx, mz); }
  if (full) for (const d of g.dinos) { if ((!g.save.album[d.kind] && g.play !== 'hunter') || d.sp.type === 'flyer' || d.isPlayer || d.dead) continue; const [dx, dz] = toS(d.x, d.z); x.fillStyle = d.sp.type === 'apex' || d.sp.type === 'pack' ? '#ff4d4d' : '#ffe066'; x.beginPath(); x.arc(dx, dz, 3, 0, TAU); x.fill(); }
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
  inp.mx = 0; inp.my = 0; inp.sprint = false; inp.eat = false;
  let jid = null;
  [[g.ui.joy, g.ui.knob], [g.ui.hjoy, g.ui.hknob]].forEach(([joy, knob]) => {
    const joyMove = (x, y) => { const r = joy.getBoundingClientRect(), R = r.width / 2; let dx = (x - (r.left + R)) / R, dy = (y - (r.top + R)) / R; const m = Math.hypot(dx, dy); if (m > 1) { dx /= m; dy /= m; } knob.style.transform = `translate(${dx * R * 0.6}px,${dy * R * 0.6}px)`; inp.steer = dx; inp.thr = clamp(-dy * 1.25, -1, 1); if (Math.abs(inp.thr) < 0.12) inp.thr = 0; inp.mx = dx; inp.my = dy; };
    const joyEnd = () => { jid = null; knob.style.transform = ''; inp.steer = 0; inp.thr = 0; inp.mx = 0; inp.my = 0; };
    joy.addEventListener('pointerdown', e => { Audio_.resume(); jid = e.pointerId; joy.setPointerCapture(e.pointerId); joyMove(e.clientX, e.clientY); e.preventDefault(); });
    joy.addEventListener('pointermove', e => { if (e.pointerId === jid) joyMove(e.clientX, e.clientY); });
    joy.addEventListener('pointerup', e => { if (e.pointerId === jid) joyEnd(); }); joy.addEventListener('pointercancel', joyEnd);
  });
  g.ui.hhud.querySelectorAll('[data-h]').forEach(b => {
    const a = b.dataset.h;
    b.addEventListener('pointerdown', e => { e.preventDefault(); Audio_.resume(); try { b.setPointerCapture(e.pointerId); } catch (er) { } if (a === 'sprint') { inp.sprint = true; b.classList.add('on'); } else if (a === 'eat') inp.eat = true; else hAction(g, a); });
    const up = () => { if (a === 'sprint') { inp.sprint = false; b.classList.remove('on'); } if (a === 'eat') inp.eat = false; };
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
  });
  // kamera sürükleme (boş alanda)
  const cv = g.renderer.domElement; let did = null, lx = 0, ly = 0;
  const pd = e => { if (did != null) return; did = e.pointerId; lx = e.clientX; ly = e.clientY; inp.dragging = true; Audio_.resume(); };
  const pm = e => { if (e.pointerId !== did) return; const dx = e.clientX - lx, dy = e.clientY - ly; lx = e.clientX; ly = e.clientY;
    if (g.mode === 'photo') { const k = (1 - inp.zoom * 0.8) * 0.005; inp.lookYaw -= dx * k; inp.lookPitch = clamp(inp.lookPitch - dy * k, -0.6, 0.8); }
    else if (g.play === 'hunter' && g.camH) { g.camH.yaw -= dx * 0.006; inp.camPitch = clamp(inp.camPitch + dy * 0.004, -0.4, 1.4); }
    else { inp.camYaw -= dx * 0.006; inp.camPitch = clamp(inp.camPitch + dy * 0.004, -0.35, 1.2); } };
  const pu = e => { if (e.pointerId === did) { did = null; inp.dragging = false; } };
  cv.addEventListener('pointerdown', pd); window.addEventListener('pointermove', pm); window.addEventListener('pointerup', pu); window.addEventListener('pointercancel', pu);
  g.ui.zoom.addEventListener('input', () => inp.zoom = +g.ui.zoom.value);
  const kd = e => { const k = e.key.toLowerCase(); inp.keys[k] = true; keyApply();
    if (g.play === 'hunter') { if (k === ' ' || k === 'f') hAction(g, 'bite'); if (k === 'r') hAction(g, 'roar'); if (k === 'shift') inp.sprint = true; if (k === 'e') inp.eat = true; } if (k === ' ' && g.mode === 'photo') takePhoto(g); if (k === 'c' && (g.mode === 'drive' || g.mode === 'photo')) act(g, g.mode === 'drive' ? 'photo' : 'photoexit'); if (k === 'h') act(g, 'horn'); };
  const ku = e => { const k = e.key.toLowerCase(); inp.keys[k] = false; keyApply(); if (k === 'shift') inp.sprint = false; if (k === 'e') inp.eat = false; };
  const keyApply = () => { if (jid != null) return; const K = inp.keys; inp.thr = (K.w || K.arrowup ? 1 : 0) - (K.s || K.arrowdown ? 1 : 0); inp.steer = (K.d || K.arrowright ? 1 : 0) - (K.a || K.arrowleft ? 1 : 0); inp.mx = inp.steer; inp.my = -inp.thr; };
  window.addEventListener('keydown', kd); window.addEventListener('keyup', ku);
  const vis = () => { if (document.hidden) { Audio_.stopEngine(); writeSave(g); } };
  document.addEventListener('visibilitychange', vis);
  const autosave = setInterval(() => writeSave(g), 15000);
  g.unbind = () => { window.removeEventListener('pointermove', pm); window.removeEventListener('pointerup', pu); window.removeEventListener('pointercancel', pu); window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); document.removeEventListener('visibilitychange', vis); clearInterval(autosave); };
}
/* ================================================================
   ÖRNEK TABANLI 3B SES (dino/snd/*.mp3)
   ================================================================ */
const SND_LIST = ['trex_roar', 'trex_roar2', 'trex_growl', 'trex_breath', 'spino_roar', 'raptor_screech', 'raptor_call', 'raptor_hiss', 'tri_bellow', 'brachio_call',
  'para_honk', 'galli_squawk', 'herb_grunt', 'ptera_screech', 'hurt_big', 'hurt_small', 'death_big', 'bite_snap', 'bite_flesh', 'bone_crunch', 'tear', 'impact',
  'step_heavy', 'step_mid', 'step_light', 'body_fall', 'whoosh', 'splash', 'amb_day', 'amb_night', 'amb_rain', 'thunder', 'drums'];
const VOICE = { trex: ['trex_roar', 'trex_roar2'], spino: ['spino_roar'], raptor: ['raptor_screech', 'raptor_call'], triceratops: ['tri_bellow'], brachio: ['brachio_call'],
  parasaur: ['para_honk'], galli: ['galli_squawk'], stego: ['herb_grunt', 'tri_bellow'], ankylo: ['herb_grunt'], ptera: ['ptera_screech'] };
const SFX = {
  bufs: {}, loops: {},
  async load() {
    const c = Audio_.ctx; if (!c || this.loading) return; this.loading = true;
    await Promise.all(SND_LIST.map(async n => {
      try { const r = await fetch(BASE + 'snd/' + n + '.mp3?v=' + SND_V); const ab = await r.arrayBuffer(); this.bufs[n] = await new Promise((res, rej) => c.decodeAudioData(ab, res, rej)); } catch (e) { }
    }));
    this.ready = true;
  },
  has(n) { return !!this.bufs[n]; },
  listener(cam) {
    const c = Audio_.ctx; if (!c) return; const L = c.listener, p = cam.position, f = new T.Vector3(0, 0, -1).applyQuaternion(cam.quaternion), u = new T.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
    if (L.positionX) { const t = c.currentTime; L.positionX.setValueAtTime(p.x, t); L.positionY.setValueAtTime(p.y, t); L.positionZ.setValueAtTime(p.z, t); L.forwardX.setValueAtTime(f.x, t); L.forwardY.setValueAtTime(f.y, t); L.forwardZ.setValueAtTime(f.z, t); L.upX.setValueAtTime(u.x, t); L.upY.setValueAtTime(u.y, t); L.upZ.setValueAtTime(u.z, t); }
    else { L.setPosition(p.x, p.y, p.z); L.setOrientation(f.x, f.y, f.z, u.x, u.y, u.z); }
  },
  play(n, o = {}) {
    const c = Audio_.ctx, b = this.bufs[n]; if (!c || !b) return null;
    const src = c.createBufferSource(); src.buffer = b; src.playbackRate.value = (o.rate || 1) * (o.var === false ? 1 : rand(0.94, 1.06));
    const g = c.createGain(); g.gain.value = o.vol ?? 1; src.connect(g);
    if (o.pos) {
      const p = c.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = o.ref || 12; p.maxDistance = 2000; p.rolloffFactor = o.roll || 1.1;
      if (p.positionX) { p.positionX.value = o.pos.x; p.positionY.value = o.pos.y; p.positionZ.value = o.pos.z; } else p.setPosition(o.pos.x, o.pos.y, o.pos.z);
      g.connect(p); p.connect(Audio_.master);
    } else g.connect(Audio_.master);
    src.start(c.currentTime + (o.delay || 0)); return src;
  },
  loop(n, vol, fadeT = 2) {
    const c = Audio_.ctx, b = this.bufs[n]; if (!c || !b) return;
    let L = this.loops[n];
    if (!L) { const src = c.createBufferSource(); src.buffer = b; src.loop = true; const g = c.createGain(); g.gain.value = 0.0001; src.connect(g); g.connect(Audio_.master); src.start(); L = this.loops[n] = { src, g, v: 0 }; }
    if (Math.abs(L.v - vol) > 0.01) { L.v = vol; L.g.gain.setTargetAtTime(Math.max(0.0001, vol), c.currentTime, fadeT / 3); }
  },
  stopAll() { Object.values(this.loops).forEach(L => { try { L.src.stop(); } catch (e) { } }); this.loops = {}; },
};
function voice(g, d, kind = 'roar') {
  const names = VOICE[d.kind] || ['herb_grunt'];
  const n = names[Math.floor(Math.random() * names.length)], small = d.size < 0.5;
  const big = { trex: 1, spino: 1, brachio: 1.3, triceratops: 0.8, stego: 0.7, ankylo: 0.7, parasaur: 0.7 }[d.kind] || 0.4;
  if (SFX.has(n)) SFX.play(n, { pos: d.obj.position, vol: 1.0, rate: small ? 1.7 : (1 / Math.max(0.75, d.size)) ** 0.25, ref: 18 * big + 6 });
  else if (d.kind === 'ptera' || d.kind === 'raptor' || d.kind === 'galli') Audio_.screech(0.6); else Audio_.roar(0.7, big);
}

/* ================================================================
   AVCI MODU
   ================================================================ */
const COMBAT = {
  trex: { hp: 1100, dmg: 135, reach: 5.2, arc: 0.95, cd: 1.15, armor: 0.15, role: 'boss', food: 380 },
  spino: { hp: 1000, dmg: 115, reach: 6.0, arc: 0.8, cd: 1.0, armor: 0.1, role: 'boss', food: 340 },
  raptor: { hp: 220, dmg: 36, reach: 1.9, arc: 1.1, cd: 0.55, armor: 0, role: 'pack', food: 70 },
  triceratops: { hp: 700, dmg: 95, reach: 4.5, arc: 0.7, cd: 1.6, armor: 0.25, role: 'charge', food: 300 },
  ankylo: { hp: 820, dmg: 110, reach: 5.2, arc: 1.4, cd: 1.8, armor: 0.55, role: 'whip', food: 260 },
  stego: { hp: 520, dmg: 80, reach: 5.6, arc: 1.4, cd: 1.6, armor: 0.2, role: 'whip', food: 230 },
  parasaur: { hp: 340, dmg: 0, reach: 0, arc: 0, cd: 9, armor: 0, role: 'prey', food: 200 },
  galli: { hp: 95, dmg: 0, reach: 0, arc: 0, cd: 9, armor: 0, role: 'prey', food: 70 },
  brachio: { hp: 2800, dmg: 170, reach: 7, arc: 1.2, cd: 2.4, armor: 0.3, role: 'stomp', food: 900 },
  ptera: { hp: 60, dmg: 0, reach: 0, arc: 0, cd: 9, armor: 0, role: 'prey', food: 30 },
};
const PLAYABLE = {
  trex: { n: 'T-rex', d: 'Güçlü ısırık, yavaş ama ezici. Adanın kralı olmaya aday!', walk: 2.8, run: 8.8, cam: 15, ch: 'Kral ısırığı' },
  raptor: { n: 'Raptor', d: 'Çok hızlı ve çevik. Sıçrayarak saldırır ama kırılgan.', walk: 3.2, run: 12.5, cam: 6.5, ch: 'Sıçrayış' },
  spino: { n: 'Spinosaurus', d: 'Dev ve uzun çeneli. Suda da rakipsiz!', walk: 2.6, run: 8.2, cam: 17, ch: 'Nehir çenesi' },
};
const HQ = [
  { id: 'h1', t: 'İlk Av', d: 'Bir otçulu avla', need: 1, key: 'killsHerb' },
  { id: 'h2', t: 'Ziyafet', d: '150 birim et ye', need: 150, key: 'eaten' },
  { id: 'h3', t: 'Raptor Avcısı', d: '3 raptor yen', need: 3, key: 'killsRaptor' },
  { id: 'h4', t: 'Büyüme Çağı', d: 'Seviye 4\'e ulaş', need: 4, key: 'lvl' },
  { id: 'h5', t: 'Zırhlı Dev', d: 'Bir triceratops ya da ankylosaurus yen', need: 1, key: 'killsTank' },
  { id: 'h6', t: 'Rakip T-rex', d: 'Kuzeydoğunun hükümdarını yen', need: 1, key: 'killsRex', boss: 'trex' },
  { id: 'h7', t: 'Nehrin Kralı', d: 'Göldeki dev Spinosaurus\'u yen', need: 1, key: 'killsSpino', boss: 'spino' },
  { id: 'h8', t: 'Ateş ve Kül', d: 'Volkan patlarken 3 dakika hayatta kal', need: 180, key: 'surv' },
];
const LVL_XP = [0, 120, 300, 560, 900, 1350, 1900];
function newHunt(kind) { return { kind, lvl: 1, xp: 0, stats: { killsHerb: 0, eaten: 0, killsRaptor: 0, killsTank: 0, killsRex: 0, killsSpino: 0, surv: 0, kills: 0 }, qi: 0, best: 0 }; }

const H = {
  start(g, kind, fresh) {
    const S = g.save; if (fresh || !S.hunt || S.hunt.kind !== kind) S.hunt = newHunt(kind);
    g.play = 'hunter'; g.mode = 'hunt'; g.ui.title.classList.remove('show'); g.ui.pick.classList.remove('show');
    g.jeep.obj.visible = false; g.eggs.forEach(E => E.gr.visible = false); g.heli.visible = true;
    // oyuncu dinozoru
    const spawn = { trex: [60, 240], raptor: [-150, 240], spino: [150, 120] }[kind];
    const d = makeDino(g, kind, spawn[0], spawn[1], { size: 1 }); d.isPlayer = true; d.yaw = Math.PI; g.player = d;
    const P = g.P = { d, kind, hp: 1, maxHp: 1, st: 100, food: 80, atkT: 0, pend: null, eatT: 0, roarCd: 0, dead: false, inv: 0, pounce: 0, hurtT: 0, comboT: 0, lastHitBy: null };
    this.applyLevel(g, true);
    g.dinos.forEach(o => { if (o !== d) initCombat(o); });
    if (g.rex) { g.rex.boss = 'trex'; g.rex.hp = g.rex.maxHp = COMBAT.trex.hp * 1.15; g.rex.size = 1.08; g.rex.obj.scale.setScalar(1.08); }
    if (g.spino) { g.spino.boss = 'spino'; g.spino.hp = g.spino.maxHp = COMBAT.spino.hp * 1.25; }
    g.ui.hhud.classList.add('show'); g.ui.hud.classList.remove('show');
    g.clock = S.hunt.clock ?? 0.3; g.storm = 0; g.stormT = rand(120, 240);
    g.erupt = false; setEruption(g, false); Audio_.rumble(false);
    hRadio(g, `Sen bir ${PLAYABLE[kind].n}'sın! Avlan, ye, büyü ve adanın en güçlüsü ol. 🦷 ile ısır, 🍖 ile leş ye, 🏃 ile koş. Açlık çubuğunu dolu tut!`);
    this.questUI(g); writeSave(g);
  },
  applyLevel(g, full) {
    const P = g.P, Hs = g.save.hunt, base = COMBAT[P.kind];
    const size = 0.58 + (Hs.lvl - 1) * 0.08; P.size = Math.min(1.06, size);
    P.d.size = P.size; P.d.obj.scale.setScalar(P.size);
    const old = P.maxHp; P.maxHp = base.hp * (0.55 + Hs.lvl * 0.12) * (P.kind === 'raptor' ? 1.3 : 1); P.dmg = base.dmg * (0.6 + Hs.lvl * 0.1);
    P.hp = full ? P.maxHp : Math.min(P.maxHp, P.hp + (P.maxHp - old));
  },
  addXP(g, n) {
    const Hs = g.save.hunt; Hs.xp += n;
    while (Hs.lvl < LVL_XP.length && Hs.xp >= LVL_XP[Hs.lvl]) { Hs.lvl++; this.applyLevel(g, false); g.P.hp = g.P.maxHp; flash(g, 'rgba(255,220,80,0.45)'); toast(g, `⬆️ BÜYÜDÜN! Seviye ${Hs.lvl} — daha güçlü ve iri!`); voice(g, g.P.d); Audio_.ding(1.2); }
  },
  questUI(g) {
    const Hs = g.save.hunt, q = HQ[Hs.qi];
    if (!q) { g.ui.hq.innerHTML = '<small>Tüm görevler tamam</small>👑 Adanın Kralı sensin!'; return; }
    const v = q.key === 'lvl' ? Hs.lvl : Hs.stats[q.key] || 0;
    const h = `<small>Görev ${Hs.qi + 1}/${HQ.length}: ${q.t}</small>${q.d} <b>${Math.min(Math.floor(v), q.need)}/${q.need}</b>`;
    if (g.ui._hq !== h) { g.ui.hq.innerHTML = h; g.ui._hq = h; }
  },
  checkQuest(g) {
    const Hs = g.save.hunt, q = HQ[Hs.qi]; if (!q) return;
    const v = q.key === 'lvl' ? Hs.lvl : Hs.stats[q.key] || 0;
    if (q.id === 'h8' && !g.erupt) { startEruptionH(g); }
    if (v >= q.need) {
      Hs.qi++; Audio_.ding(1.3); flash(g, 'rgba(255,230,120,0.4)'); this.addXP(g, 150);
      const n = HQ[Hs.qi];
      if (q.id === 'h8') { winH(g); return; }
      toast(g, `⭐ Görev tamam: ${q.t}!`);
      if (n) setTimeout(() => G.running && hRadio(g, ({ h2: 'Karnını doyurmak güç verir. Leşlerin yanına git ve 🍖 düğmesine basılı tut.', h3: 'Ormanda raptor sürüsü var. Hızlılar ve beraber saldırırlar, dikkat!', h4: 'Yedikçe büyüyorsun. Büyüdükçe daha çok can ve daha güçlü ısırık!', h5: 'Zırhlı otçullar kolay lokma değil: triceratops boynuzuyla hücum eder, ankylosaurus kuyruk topuzuyla vurur!', h6: 'Kuzeydoğuda dev bir T-rex hüküm sürüyor. Onu yenersen bölge senin! Önce iyice büyü.', h7: 'Göldeki Spinosaurus sudan çıkıp saldırır. Gölün kralını alt et!', h8: 'Yer sarsılıyor… VOLKAN PATLIYOR! Ateş taşlarından kaç ve 3 dakika hayatta kal!' })[n.id] || n.d), 1500);
      writeSave(g);
    }
    this.questUI(g);
  },
};
function initCombat(d) {
  const C = COMBAT[d.kind]; if (!C) return; d.hp = d.maxHp = C.hp * d.size; d.dead = false; d.meat = C.food * d.size; d.aggro = null; d.aggroT = 0; d.fightCd = rand(0, 1); d.hurtT = 0;
}
function startEruptionH(g) { g.erupt = true; g.eruptT = 180; setEruption(g, true); Audio_.rumble(true); Audio_.boom(1); g.shake = 1.2; g.dinos.forEach(d => { if (!d.dead && !d.isPlayer && COMBAT[d.kind].role !== 'boss') { d.state = 'flee'; d.flee = 999; setTarget(d, d.x + rand(-80, 80), Math.min(HALF - 120, d.z + 320)); } }); }
function winH(g) {
  const Hs = g.save.hunt; g.mode = 'cut'; Audio_.rumble(false);
  g.ui.end.innerHTML = `<div class="dw-card"><div class="dw-big">👑</div><h2>Adanın Kralı!</h2><p>Volkanın gazabından bile sağ çıktın. Sisli Ada artık senin bölgen.</p>
    <div class="dw-stats"><span>🦴 <b>${Hs.stats.kills}</b> av</span><span>🍖 <b>${Math.round(Hs.stats.eaten)}</b> et</span><span>⬆️ Seviye <b>${Hs.lvl}</b></span></div>
    <button class="dw-btn go" data-a="hfree">🌋 Serbest Av</button><button class="dw-btn" data-a="htitle">🏠 Ana Menü</button></div>`;
  g.ui.end.classList.add('show'); Audio_.ding(1.5); writeSave(g);
}
let hRadioT = 0;
function hRadio(g, msg) { const r = g.ui.radio; r.querySelector('b').textContent = '🦖 Doğanın Sesi'; r.querySelector('p').textContent = msg; r.classList.add('show'); clearTimeout(hRadioT); hRadioT = setTimeout(() => r.classList.remove('show'), 8000 + msg.length * 40); }

/* ---- oyuncu kontrolü ---- */
function updatePlayer(g, dt) {
  const P = g.P, d = P.d, inp = g.input, sp = PLAYABLE[P.kind], C = COMBAT[P.kind], Hs = g.save.hunt;
  if (P.dead) { P.deadT += dt; return; }
  P.atkT -= dt; P.roarCd -= dt; P.inv -= dt; P.hurtT -= dt;
  // açlık / dayanıklılık
  const sprint = inp.sprint && P.st > 2 && (Math.abs(inp.mx) + Math.abs(inp.my) > 0.2);
  P.st = clamp(P.st + (sprint ? -20 : 13) * dt, 0, 100);
  P.food = Math.max(0, P.food - dt * (0.45 + (sprint ? 0.5 : 0)));
  if (P.food <= 0) { P.hp -= dt * P.maxHp * 0.012; if (!g._starve || g.t - g._starve > 8) { g._starve = g.t; toast(g, '🍖 Çok açsın! Bir şeyler avla ve ye!'); } }
  else if (P.food > 50) P.hp = Math.min(P.maxHp, P.hp + dt * P.maxHp * 0.006);
  if (P.hp <= 0) return killPlayer(g);
  // hareket (kameraya göre)
  let mx = inp.mx, my = inp.my; const m = Math.hypot(mx, my);
  const busy = d.onceEnd && (d.cur === 'bite' || d.cur === 'roar' || d.cur === 'hit');
  let want = 0;
  if (m > 0.12 && !P.eating) {
    const camYaw = g.camH.yaw; const ang = Math.atan2(mx, -my) + camYaw;
    d.yaw += clamp(angDiff(d.yaw, ang), -dt * (P.kind === 'raptor' ? 6 : 2.6), dt * (P.kind === 'raptor' ? 6 : 2.6));
    want = (sprint ? sp.run : sp.walk * 1.25) * Math.min(1, m) * (0.75 + P.size * 0.3);
    if (busy) want *= 0.35;
  }
  if (P.pounce > 0) { P.pounce -= dt; want = sp.run * 1.6; }
  d.speed = lerp(d.speed, want, 1 - Math.exp(-dt * (want > d.speed ? 3 : 5)));
  let nx = d.x + Math.sin(d.yaw) * d.speed * dt, nz = d.z + Math.cos(d.yaw) * d.speed * dt;
  if (Terrain.height(nx, nz) < 0.2 || Math.abs(nx) > HALF - 30 || Math.abs(nz) > HALF - 30) { nx = d.x; nz = d.z; }
  if (Terrain.normal(nx, nz).y < 0.55 && Terrain.height(nx, nz) > Terrain.height(d.x, d.z)) { nx = d.x; nz = d.z; }
  // ağaçlar
  const rr0 = C.reach * 0.35 * P.size + 0.6;
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
    const list = g.colliders.get((Math.floor(nx / 24) + a) + ',' + (Math.floor(nz / 24) + b)); if (!list) continue;
    for (const c of list) { const dx = nx - c.x, dz = nz - c.z, dd = Math.hypot(dx, dz), rr = c.r * 0.6 + rr0; if (dd < rr && dd > 0.001) { nx = c.x + dx / dd * rr; nz = c.z + dz / dd * rr; } }
  }
  d.x = nx; d.z = nz;
  // yemek
  if (inp.eat && !busy) {
    const c = nearestCarcass(g, d);
    if (c) { P.eating = c; d.yaw += clamp(angDiff(d.yaw, Math.atan2(c.x - d.x, c.z - d.z)), -dt * 3, dt * 3); eatTick(g, c, dt); }
    else { P.eating = null; if (!g._noMeat || g.t - g._noMeat > 3) { g._noMeat = g.t; toast(g, '🍖 Yakında yenecek leş yok. Önce avlan!'); } }
  } else P.eating = null;
  // poz
  d.y = lerp(d.y, Terrain.height(d.x, d.z), 1 - Math.exp(-dt * 12));
  d.obj.position.set(d.x, d.y, d.z); d.obj.rotation.y = d.yaw;
  if (!d.onceEnd) {
    if (P.eating) play(d, 'tear', 0.3);
    else if (d.speed > sp.walk * 1.5) play(d, 'run', 0.25);
    else if (d.speed > 0.3) play(d, 'walk', 0.3);
    else play(d, 'idle', 0.4);
    if (d.cur === 'walk') d.acts.walk.timeScale = clamp(d.speed / (sp.walk * (0.75 + P.size * 0.3)), 0.7, 1.7);
    if (d.cur === 'run') d.acts.run.timeScale = clamp(d.speed / (sp.run * (0.75 + P.size * 0.3)) * 1.1, 0.7, 1.5);
  }
  // adım sesleri
  if (d.speed > 0.6) { d.stepT = (d.stepT || 0) + dt * d.speed / (P.kind === 'raptor' ? 1.4 : 3.2 * P.size); if (d.stepT > 1) { d.stepT = 0; SFX.play(P.kind === 'raptor' ? 'step_light' : P.size > 0.8 ? 'step_heavy' : 'step_mid', { vol: P.kind === 'raptor' ? 0.35 : 0.6, rate: 1.1 - P.size * 0.15 }); if (P.kind !== 'raptor' && P.size > 0.8) g.shake = Math.max(g.shake, 0.08); } }
  // bekleyen ısırık vuruşu
  if (P.pend) { P.pend.t -= dt; if (P.pend.t <= 0) { resolveBite(g, d, P.pend.dmg, P.pend.reach, P.pend.arc, true); P.pend = null; } }
  if (P.pounce > 0 && P.pounceHit !== true) { const tgt = targetInFront(g, d, 2.2 + 1.5, 0.9); if (tgt) { P.pounceHit = true; damage(g, tgt, P.dmg * 1.8, d, true); SFX.play('bite_flesh', { pos: tgt.obj.position }); } }
  Hs.best = Math.max(Hs.best, Hs.lvl);
}
function hAction(g, a) {
  const P = g.P; if (!P || P.dead || g.mode !== 'hunt') return; const d = P.d, C = COMBAT[P.kind];
  if (a === 'bite' && P.atkT <= 0) {
    P.atkT = C.cd * (P.kind === 'raptor' ? 1 : 1.0); play(d, 'bite', 0.08, true); d.acts.bite.timeScale = P.kind === 'raptor' ? 1.5 : 1.15;
    SFX.play('whoosh', { vol: 0.4, rate: 1.4 - P.size * 0.4 });
    setTimeout(() => G.running && SFX.play('bite_snap', { pos: d.obj.position, vol: 0.9, rate: 1.2 - P.size * 0.35 }), 260);
    P.pend = { t: P.kind === 'raptor' ? 0.16 : 0.3, dmg: P.dmg, reach: C.reach * P.size + 1.2, arc: C.arc };
    // raptor: koşarken ısırık = sıçrayış
    if (P.kind === 'raptor' && d.speed > 7 && P.st > 25) { P.st -= 25; P.pounce = 0.45; P.pounceHit = false; SFX.play('raptor_hiss', { vol: 0.6 }); }
  }
  if (a === 'roar' && P.roarCd <= 0) {
    P.roarCd = 7; play(d, 'roar', 0.2, true); voice(g, d); g.shake = Math.max(g.shake, 0.3 * P.size);
    g.dinos.forEach(o => { if (o === d || o.dead || o.kind === 'ptera') return; const dist = Math.hypot(o.x - d.x, o.z - d.z), R = COMBAT[o.kind];
      if (dist < 45 * P.size && (R.role === 'prey' || (R.role === 'pack' && P.size > 0.85) || (R.role !== 'boss' && o.hp < o.maxHp * 0.5))) { scare(g, o, d.x, d.z); o.flee = rand(4, 7); o.aggro = null; } });
  }
}
function targetInFront(g, d, reach, arc) {
  let best = null, bd = 1e9; const fx = Math.sin(d.yaw), fz = Math.cos(d.yaw);
  for (const o of g.dinos) {
    if (o === d || o.dead || o.kind === 'ptera' && o.y - Terrain.height(o.x, o.z) > 6) continue;
    const dx = o.x - d.x, dz = o.z - d.z, dist = Math.hypot(dx, dz) - o.sp.r * o.size * 0.8; if (dist > reach) continue;
    // kafa önde: uzun hayvanlarda gövde ortasından da kontrol
    const ang = Math.acos(clamp((dx * fx + dz * fz) / (Math.hypot(dx, dz) || 1), -1, 1)); if (ang > arc) continue;
    if (dist < bd) { bd = dist; best = o; }
  }
  return best;
}
function resolveBite(g, d, dmg, reach, arc, byPlayer) {
  const o = targetInFront(g, d, reach + (byPlayer ? d.sp.r * d.size * 0.6 : 0), arc);
  if (!o) return false;
  damage(g, o, dmg * rand(0.85, 1.15), d, byPlayer);
  SFX.play(o.hp <= 0 ? 'bone_crunch' : 'bite_flesh', { pos: o.obj.position, vol: 1 });
  if (byPlayer) { g.hitStop = 0.07; g.shake = Math.max(g.shake, 0.35); }
  return true;
}
function damage(g, o, amount, from, byPlayer) {
  if (o.dead) return; const C = COMBAT[o.kind] || {};
  if (o.isPlayer) {
    const P = g.P; if (P.inv > 0 || P.dead) return; P.hp -= amount * (1 - (COMBAT[P.kind].armor || 0)); P.inv = 0.35; P.hurtT = 0.5; P.lastHitBy = from;
    g.shake = Math.max(g.shake, 0.5); flash(g, 'rgba(200,0,0,0.42)'); blood(g, o, 10);
    if (!o.onceEnd || o.cur !== 'bite') play(o, 'hit', 0.08, true);
    SFX.play(P.kind === 'raptor' ? 'hurt_small' : 'hurt_big', { vol: 0.7 });
    if (P.hp <= 0) killPlayer(g);
    return;
  }
  o.hp -= amount * (1 - (C.armor || 0)); o.hurtT = 0.5; blood(g, o, Math.min(18, 6 + amount / 12));
  if (o.hp <= 0) { kill(g, o, from, byPlayer); return; }
  if (!o.onceEnd) play(o, 'hit', 0.08, true);
  if (Math.random() < 0.4) SFX.play(o.size > 0.6 && (C.hp || 0) > 300 ? 'hurt_big' : 'hurt_small', { pos: o.obj.position, vol: 0.8, rate: o.kind === 'galli' || o.kind === 'raptor' ? 1.3 : 1 });
  // tepki: savaşanlar saldırana döner, avlar kaçar
  if (C.role === 'prey' || (C.role !== 'boss' && o.hp < o.maxHp * 0.25 && C.role !== 'pack')) { scare(g, o, from.x, from.z); o.flee = rand(6, 10); }
  else { o.aggro = from; o.aggroT = 18; o.state = 'fight'; }
  // sürü yardımı
  if (C.role === 'pack' || C.role === 'charge') g.dinos.forEach(p => { if (p !== o && p.kind === o.kind && !p.dead && Math.hypot(p.x - o.x, p.z - o.z) < 60) { p.aggro = from; p.aggroT = 15; p.state = 'fight'; } });
}
function kill(g, o, from, byPlayer) {
  o.dead = true; o.hp = 0; o.state = 'dead'; o.speed = 0; o.deadT = 0; play(o, 'death', 0.15, true); o.onceEnd = 0;
  if (!o.acts.death && o.kind !== 'ptera') { o.mixer.stopAllAction(); o.cur = null; o.obj.rotation.z = Math.PI / 2 * 0.92; o.obj.position.y = o.y + o.sp.r * o.size * 0.3; }
  SFX.play('body_fall', { pos: o.obj.position, vol: Math.min(1, 0.4 + o.size * (COMBAT[o.kind].hp / 1000)) }); SFX.play('death_big', { pos: o.obj.position, vol: 0.7, rate: o.kind === 'raptor' || o.kind === 'galli' ? 1.6 : 1 });
  blood(g, o, 24); g.shake = Math.max(g.shake, 0.4);
  if (o.kind === 'ptera') { o.fallV = 0; }
  if (byPlayer) {
    const Hs = g.save.hunt, C = COMBAT[o.kind]; Hs.stats.kills++;
    if (['parasaur', 'galli', 'triceratops', 'stego', 'ankylo', 'brachio'].includes(o.kind)) Hs.stats.killsHerb++;
    if (o.kind === 'raptor') Hs.stats.killsRaptor++;
    if (o.kind === 'triceratops' || o.kind === 'ankylo') Hs.stats.killsTank++;
    if (o.boss === 'trex') { Hs.stats.killsRex++; bossWin(g, 'trex'); }
    if (o.boss === 'spino') { Hs.stats.killsSpino++; bossWin(g, 'spino'); }
    H.addXP(g, Math.round(C.hp / 8 * o.size)); g.slowmo = 0.9;
    toast(g, `🦴 ${SPECIES[o.kind].tr} avlandı! 🍖 ile ye.`);
  }
  if (g.bossTarget === o) g.bossTarget = null;
}
function bossWin(g, b) { flash(g, 'rgba(255,220,80,0.6)'); setTimeout(() => G.running && hRadio(g, b === 'trex' ? 'Eski hükümdar düştü! Kuzeydoğu artık senin bölgen. 👑' : 'Gölün kralı yenildi! Sular artık sana ait. 🌊'), 1200); }
function killPlayer(g) {
  const P = g.P; if (P.dead) return; P.dead = true; P.deadT = 0; P.hp = 0; play(P.d, 'death', 0.15, true); P.d.onceEnd = 0;
  SFX.play('death_big', { vol: 1 }); SFX.play('body_fall', { vol: 1 }); g.shake = 1; flash(g, 'rgba(120,0,0,0.7)');
  setTimeout(() => { if (!G.running) return; g.ui.end.innerHTML = `<div class="dw-card sm"><div class="dw-big">💀</div><h2>Avlandın!</h2><p>${P.lastHitBy && !P.lastHitBy.isPlayer && P.lastHitBy.kind ? SPECIES[P.lastHitBy.kind].tr + ' seni alt etti.' : 'Açlık ve yaralar ağır bastı.'} Seviyen korunuyor; dinlenip yeniden doğabilirsin.</p><button class="dw-btn go" data-a="hrespawn">🔄 Yeniden Doğ</button><button class="dw-btn" data-a="htitle">🏠 Ana Menü</button></div>`; g.ui.end.classList.add('show'); }, 2600);
}
function respawnPlayer(g) {
  const P = g.P, d = P.d; g.ui.end.classList.remove('show');
  const nests = [[60, 240], [-150, 240], [150, 120], [-60, 360]]; const n = nests[Math.floor(Math.random() * nests.length)];
  d.x = n[0]; d.z = n[1]; d.y = Terrain.height(d.x, d.z); P.dead = false; P.hp = P.maxHp * 0.7; P.food = 60; P.st = 100; P.inv = 3; d.cur = null; d.onceEnd = 0; play(d, 'idle', 0);
  g.dinos.forEach(o => { if (o.aggro === d) { o.aggro = null; o.state = 'idle'; } });
}
function nearestCarcass(g, d) {
  let best = null, bd = 1e9;
  for (const o of g.dinos) { if (!o.dead || o.meat <= 0 || o === d) continue; const dist = Math.hypot(o.x - d.x, o.z - d.z) - o.sp.r * o.size; if (dist < COMBAT[g.P.kind].reach * g.P.size + 5 && dist < bd) { bd = dist; best = o; } }
  return best;
}
function eatTick(g, c, dt) {
  const P = g.P, Hs = g.save.hunt, rate = (P.kind === 'raptor' ? 9 : 16) * (0.6 + P.size * 0.5) * dt;
  const take = Math.min(rate, c.meat); c.meat -= take; P.food = Math.min(100, P.food + take * 0.55); P.hp = Math.min(P.maxHp, P.hp + take * P.maxHp * 0.004);
  Hs.stats.eaten += take; H.addXP(g, take * 0.6);
  P.eatT -= dt; if (P.eatT <= 0) { P.eatT = rand(0.6, 1.1); SFX.play(Math.random() < 0.3 ? 'bone_crunch' : 'tear', { pos: c.obj.position, vol: 0.8 }); blood(g, c, 4, true); }
  if (c.meat <= 0) { toast(g, '🦴 Leş bitti.'); P.eating = null; }
}

/* ---- yapay zekâ (avcı modu) ---- */
function thinkH(g, d, dt) {
  const C = COMBAT[d.kind], P = g.P, pd = P.d; d.timer -= dt; d.fightCd -= dt; d.roarCd -= dt; d.aggroT -= dt;
  if (d.dead) { d.deadT += dt; if (d.deadT > 140 || (d.meat <= 0 && d.deadT > 20)) respawnDino(g, d); return; }
  if (d.kind === 'ptera') return;
  if (d.state === 'roar') { d.speed = 0; if (d.timer <= 0) { d.state = d.next || 'idle'; d.timer = rand(1, 3); } return; }
  const pdist = Math.hypot(pd.x - d.x, pd.z - d.z), pAlive = !P.dead;
  // korku: oyuncu büyük avcıysa otçullar kaçar
  if (pAlive && C.role === 'prey' && pdist < (P.kind === 'raptor' ? 26 : 40) && d.state !== 'flee') { scare(g, d, pd.x, pd.z); d.flee = rand(5, 9); }
  // saldırganlık başlatma
  if (pAlive && !d.aggro) {
    const night = g.night > 0.5;
    if (C.role === 'pack' && pdist < (night ? 45 : 32) && (P.size < 0.95 || P.kind === 'raptor' || d.hp > d.maxHp * 0.7)) { d.aggro = pd; d.aggroT = 20; if (d.roarCd < 0) { voice(g, d); d.roarCd = 6; } }
    if (C.role === 'boss' && pdist < 55) { d.aggro = pd; d.aggroT = 30; roar(g, d, 'fight'); g.bossTarget = d; toast(g, d.boss === 'spino' ? '⚠️ NEHRİN KRALI: Spinosaurus!' : '⚠️ RAKİP T-REX SANA MEYDAN OKUYOR!'); return; }
    if ((C.role === 'charge' || C.role === 'whip' || C.role === 'stomp') && pdist < (C.role === 'stomp' ? 9 : 14) && P.size > 0.5 && Math.random() < dt * 0.6) { d.aggro = pd; d.aggroT = 8; d.state = 'fight'; if (d.roarCd < 0) { voice(g, d); d.roarCd = 8; } }
  }
  // NPC avcılar da avlanır
  if (!d.aggro && C.role === 'pack' && Math.random() < dt * 0.01) {
    const prey = g.dinos.find(o => !o.dead && (o.kind === 'galli' || o.kind === 'parasaur') && Math.hypot(o.x - d.x, o.z - d.z) < 140);
    if (prey) { d.aggro = prey; d.aggroT = 25; }
  }
  if (d.aggro) {
    const t = d.aggro; if (t.dead || (t.isPlayer && P.dead) || d.aggroT < 0 || Math.hypot(t.x - d.x, t.z - d.z) > 110) { d.aggro = null; d.state = 'back'; return; }
    // yemek: NPC leş üstünde
    fight(g, d, t, dt); return;
  }
  if (d.state === 'flee') { d.flee -= dt; if (d.flee <= 0 || Math.hypot(d.tx - d.x, d.tz - d.z) < 6) { d.state = 'idle'; d.timer = rand(2, 5); } return; }
  // NPC leş yiyor mu?
  if (C.role === 'pack' || C.role === 'boss') { const c = g.dinos.find(o => o.dead && o.meat > 0 && o !== d && Math.hypot(o.x - d.x, o.z - d.z) < 8); if (c && d.state !== 'eatc') { d.state = 'eatc'; d.timer = rand(6, 12); d.eatC = c; } }
  if (d.state === 'eatc') { if (d.timer <= 0 || !d.eatC || d.eatC.meat <= 0) { d.state = 'idle'; d.eatC = null; } else { d.eatC.meat -= dt * 3; d.speed = 0; } return; }
  if (d.state === 'back') { setTarget(d, d.home.x, d.home.z); if (Math.hypot(d.x - d.home.x, d.z - d.home.z) < d.home.r * 0.6) { d.state = 'idle'; d.timer = 2; } return; }
  if (d.timer <= 0) {
    const r = Math.random();
    if (r < 0.5) { d.state = 'wander'; const [x, z] = wanderPoint(d); setTarget(d, x, z); d.timer = rand(8, 20); }
    else if (r < 0.8 && C.role !== 'boss') { d.state = 'eat'; d.timer = rand(4, 9); }
    else if (r < 0.88 && d.roarCd < 0) { roar(g, d, 'idle'); d.roarCd = rand(20, 40); }
    else { d.state = 'idle'; d.timer = rand(3, 7); }
  }
}
function fight(g, d, t, dt) {
  const C = COMBAT[d.kind], dist = Math.hypot(t.x - d.x, t.z - d.z), reach = C.reach * d.size + (t.sp.r * t.size) * 0.7;
  const toT = Math.atan2(t.x - d.x, t.z - d.z);
  if (C.role === 'whip') {
    // kuyruğunu çevirip vurur: arkasını döner
    const away = toT + Math.PI; d.state = 'fight';
    if (dist > reach * 1.6) { setTarget(d, t.x, t.z); d.state = 'chase'; return; }
    d.speed = 0; d.yaw += clamp(angDiff(d.yaw, away), -dt * 2, dt * 2); d.state = 'fight';
    if (Math.abs(angDiff(d.yaw, away)) < 0.7 && d.fightCd < 0 && dist < reach * 1.3) {
      d.fightCd = C.cd; play(d, 'whip', 0.1, true); SFX.play('whoosh', { pos: d.obj.position, vol: 0.9, rate: 0.7 });
      setTimeout(() => { if (!G.running || d.dead) return; const dd = Math.hypot(t.x - d.x, t.z - d.z); if (dd < reach * 1.35) { damage(g, t, C.dmg * d.size, d, false); SFX.play('impact', { pos: t.obj.position }); if (t.isPlayer) knock(g, t, d, 6); } }, 450);
    }
    return;
  }
  if (C.role === 'charge') {
    if (!d.charging && dist > 8 && dist < 45 && d.fightCd < 0) { d.charging = 2.2; d.fightCd = C.cd + 2; voice(g, d); }
    if (d.charging > 0) {
      d.charging -= dt; d.state = 'charge'; setTarget(d, t.x, t.z);
      if (dist < reach) { d.charging = 0; damage(g, t, C.dmg * d.size, d, false); SFX.play('impact', { pos: t.obj.position, vol: 1 }); if (t.isPlayer) knock(g, t, d, 9); d.fightCd = C.cd + 1.5; d.state = 'back2'; setTarget(d, d.x - Math.sin(toT) * 25, d.z - Math.cos(toT) * 25); }
      return;
    }
    if (dist < reach * 1.1 && d.fightCd < 0) { d.fightCd = C.cd; play(d, 'attack', 0.1, true); setTimeout(() => { if (G.running && !d.dead && Math.hypot(t.x - d.x, t.z - d.z) < reach * 1.25) { damage(g, t, C.dmg * 0.6 * d.size, d, false); SFX.play('impact', { pos: t.obj.position }); } }, 350); }
    d.state = dist > reach * 0.9 ? 'chase' : 'fight'; setTarget(d, t.x, t.z); if (d.state === 'fight') { d.speed = 0; d.yaw += clamp(angDiff(d.yaw, toT), -dt * 2, dt * 2); }
    return;
  }
  // ısırıcılar (sürü, boss, dev ezici)
  if (dist > reach * 0.85) { d.state = 'chase'; setTarget(d, t.x - Math.sin(toT) * reach * 0.5, t.z - Math.cos(toT) * reach * 0.5); }
  else {
    d.state = 'fight'; d.speed = lerp(d.speed, 0, 0.2); d.yaw += clamp(angDiff(d.yaw, toT), -dt * 3, dt * 3);
    if (d.fightCd < 0 && Math.abs(angDiff(d.yaw, toT)) < 0.6) {
      d.fightCd = C.cd * rand(0.9, 1.4); const an = C.role === 'stomp' ? 'roar' : 'bite'; play(d, an, 0.1, true); if (d.acts[an]) d.acts[an].timeScale = C.role === 'pack' ? 1.5 : 1.1;
      setTimeout(() => G.running && !d.dead && SFX.play('bite_snap', { pos: d.obj.position, vol: 0.8, rate: d.kind === 'raptor' ? 1.4 : 0.9 }), 230);
      setTimeout(() => { if (!G.running || d.dead) return; if (resolveBite(g, d, C.dmg * d.size * (d.boss ? 1.1 : 1), C.reach * d.size + 0.8, C.arc + 0.3, false) && t.isPlayer && C.role !== 'pack') knock(g, t, d, 5); }, C.role === 'pack' ? 180 : 330);
    }
  }
  // NPC avcı av yakaladı: leşi yemeye başlar
  if (t.dead) { d.aggro = null; }
  // yaralı sürü üyesi geri çekilir
  if (C.role === 'pack' && d.hp < d.maxHp * 0.3 && t.isPlayer) { d.aggro = null; scare(g, d, t.x, t.z); d.flee = 8; }
}
function knock(g, t, from, f) { const a = Math.atan2(t.x - from.x, t.z - from.z); t.kbx = Math.sin(a) * f; t.kbz = Math.cos(a) * f; }
function respawnDino(g, d) {
  // leşi kaldır, yerine uzakta yenisini doğur
  const z = SPAWNS.find(s => s[0] === d.kind) || [d.kind, 1, d.home.x, d.home.z, d.home.r];
  let x = z[2] + rand(-z[4], z[4]) * 0.5, zz = z[3] + rand(-z[4], z[4]) * 0.5;
  if (Math.hypot(x - g.P.d.x, zz - g.P.d.z) < 120) { d.deadT = 100; return; }
  d.x = x; d.z = zz; d.y = Terrain.height(x, zz); d.state = 'idle'; d.timer = 3; d.cur = null; d.onceEnd = 0; d.obj.rotation.set(0, 0, 0);
  if (d.kind === 'ptera') { d.alt = rand(35, 70); }
  initCombat(d); if (d.boss) { d.hp = d.maxHp = COMBAT[d.kind].hp * (d.boss === 'spino' ? 1.25 : 1.15) * 1.0; }
  play(d, d.kind === 'ptera' ? 'fly' : 'idle', 0);
}
function moveH(g, d, dt) {
  if (d.dead) {
    if (d.kind === 'ptera' && d.y > Terrain.height(d.x, d.z) + 0.5) { d.fallV = (d.fallV || 0) + 9.8 * dt; d.y = Math.max(Terrain.height(d.x, d.z), d.y - d.fallV * dt); d.obj.position.y = d.y; }
    return;
  }
  if (d.kbx) { d.x += d.kbx * dt; d.z += d.kbz * dt; d.kbx *= Math.exp(-dt * 6); d.kbz *= Math.exp(-dt * 6); if (Math.abs(d.kbx) + Math.abs(d.kbz) < 0.1) d.kbx = d.kbz = 0; }
  if (d.state === 'fight' && !d.onceEnd) { d.obj.position.set(d.x, d.y, d.z); d.obj.rotation.y = d.yaw; play(d, 'idle', 0.3); return; }
  if (d.state === 'charge' && d.acts.charge) { move(g, d, dt); if (!d.onceEnd && d.speed > d.sp.walk) play(d, 'charge', 0.2); return; }
  if (d.state === 'eatc') { d.obj.position.set(d.x, d.y, d.z); if (!d.onceEnd) play(d, 'tear', 0.4); return; }
  move(g, d, dt);
}

/* ---- kan efekti ---- */
function buildBlood(g) {
  const tex = canvasTex(64, 64, (c, w, h) => { const gr = c.createRadialGradient(32, 32, 2, 32, 32, 30); gr.addColorStop(0, 'rgba(120,0,0,1)'); gr.addColorStop(0.6, 'rgba(90,0,0,0.85)'); gr.addColorStop(1, 'rgba(60,0,0,0)'); c.fillStyle = gr; c.fillRect(0, 0, w, h); });
  g.bloodP = []; const mat = new T.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  for (let i = 0; i < 140; i++) { const s = new T.Sprite(mat); s.visible = false; s.scale.setScalar(0.3); g.scene.add(s); g.bloodP.push({ s, v: new T.Vector3(), t: 0 }); }
  const dm = new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.85, polygonOffset: true, polygonOffsetFactor: -2 });
  g.decals = []; for (let i = 0; i < 40; i++) { const m = new T.Mesh(new T.PlaneGeometry(1, 1), dm.clone()); m.rotation.x = -Math.PI / 2; m.visible = false; g.scene.add(m); g.decals.push({ m, t: 0 }); }
  g.bi = 0; g.di = 0;
}
function blood(g, o, n, low) {
  if (!g.bloodP) return; const h = low ? 0.6 : (o.sp.r * o.size * 0.9 + 0.5);
  for (let i = 0; i < n; i++) { const p = g.bloodP[g.bi++ % g.bloodP.length]; p.s.visible = true; p.t = rand(0.6, 1.2); p.s.position.set(o.x + rand(-0.6, 0.6) * o.size, o.y + h * rand(0.6, 1.3), o.z + rand(-0.6, 0.6) * o.size); p.v.set(rand(-3, 3), rand(1.5, 5), rand(-3, 3)); p.s.scale.setScalar(rand(0.15, 0.45) * (0.6 + o.size * 0.5)); }
  const dc = g.decals[g.di++ % g.decals.length]; dc.m.visible = true; dc.t = 40; dc.m.material.opacity = 0.85; const s = rand(1, 2.4) * (0.5 + o.size * 0.7); dc.m.scale.set(s, s, 1);
  const x = o.x + rand(-1, 1), z = o.z + rand(-1, 1); dc.m.position.set(x, Terrain.height(x, z) + 0.06, z); dc.m.rotation.z = rand(0, TAU);
}
function updateBlood(g, dt) {
  if (!g.bloodP) return;
  for (const p of g.bloodP) { if (!p.s.visible) continue; p.t -= dt; p.v.y -= 12 * dt; p.s.position.addScaledVector(p.v, dt); if (p.t <= 0 || p.s.position.y < Terrain.height(p.s.position.x, p.s.position.z)) p.s.visible = false; }
  for (const d of g.decals) { if (!d.m.visible) continue; d.t -= dt; if (d.t < 8) d.m.material.opacity = d.t / 8 * 0.85; if (d.t <= 0) d.m.visible = false; }
}

/* ---- gece-gündüz ve fırtına ---- */
function buildRain(g) {
  const N = 1600, pos = new Float32Array(N * 6);
  for (let i = 0; i < N; i++) { const x = rand(-45, 45), y = rand(0, 40), z = rand(-45, 45); pos.set([x, y, z, x - 0.15, y - 1.2, z], i * 6); }
  const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(pos, 3));
  g.rain = new T.LineSegments(geo, new T.LineBasicMaterial({ color: 0xaabbcc, transparent: true, opacity: 0.45, fog: false })); g.rain.visible = false; g.rain.frustumCulled = false; g.scene.add(g.rain);
}
const C_DAY = { top: new T.Color(0x3d7cc9), mid: new T.Color(0xa9cbe6), bot: new T.Color(0xe8dcc4), fog: new T.Color(0xb9cfe0), sun: new T.Color(0xfff0d6), hemi: new T.Color(0xd6ebff) };
const C_SET = { top: new T.Color(0x2b3d70), mid: new T.Color(0xe39a5a), bot: new T.Color(0x7a4a3a), fog: new T.Color(0xb88466), sun: new T.Color(0xff9a50), hemi: new T.Color(0xffc8a0) };
const C_NIGHT = { top: new T.Color(0x060c22), mid: new T.Color(0x1c2e52), bot: new T.Color(0x1a2438), fog: new T.Color(0x1c2a44), sun: new T.Color(0xa8bfff), hemi: new T.Color(0x6a80b8) };
const C_STORM = { top: new T.Color(0x3a4048), mid: new T.Color(0x6c747c), bot: new T.Color(0x50555a), fog: new T.Color(0x6a7178), sun: new T.Color(0xb0b8c0), hemi: new T.Color(0x8a9098) };
const tmpC = new T.Color();
function updateWorldH(g, dt) {
  if (g.erupt) { g.eruptT -= dt; g.save.hunt.stats.surv = Math.max(g.save.hunt.stats.surv, 180 - g.eruptT); if (g.eruptT <= 0) { g.erupt = false; } }
  g.clock = (g.clock + dt / 480) % 1;     // 8 dakikalık gün
  const ang = g.clock * TAU, sy = Math.sin(ang);   // clock 0.25 öğle, 0.75 gece yarısı
  const dayK = smooth(-0.12, 0.25, sy), setK = 1 - Math.abs(smooth(-0.2, 0.35, sy) * 2 - 1);
  g.night = 1 - dayK;
  g.stormT -= dt; if (g.stormT <= 0) { if (g.storm > 0) { g.storm = 0; g.stormT = rand(200, 360); } else { g.storm = 1; g.stormT = rand(70, 130); } }
  g.stormK = lerp(g.stormK || 0, g.storm, 1 - Math.exp(-dt * 0.15));
  if (!g.erupt) {
    const u = g.sky.material.uniforms, mixC = (k) => { tmpC.copy(C_NIGHT[k]).lerp(C_DAY[k], dayK); tmpC.lerp(C_SET[k], setK * 0.6); tmpC.lerp(C_STORM[k], g.stormK * 0.8 * (0.4 + dayK * 0.6)); return tmpC; };
    u.top.value.copy(mixC('top')); u.mid.value.copy(mixC('mid')); u.bot.value.copy(mixC('bot'));
    g.scene.fog.color.copy(mixC('fog')); g.sun.color.copy(mixC('sun')); g.hemi.color.copy(mixC('hemi'));
    g.scene.fog.far = lerp(820, 380, Math.max(g.stormK, g.night * 0.6)); g.scene.fog.near = lerp(90, 40, g.stormK);
  }
  const sunH = Math.max(0.08, Math.abs(sy));
  g.sunDir.set(Math.cos(ang) * 0.7, sunH, -0.5).normalize(); u_sun(g);
  g.sun.intensity = lerp(1.0, 2.7, dayK) * (1 - g.stormK * 0.45); g.hemi.intensity = lerp(1.0, 1.35, dayK) * (1 - g.stormK * 0.25);
  g.renderer.toneMappingExposure = lerp(1.15, 1.05, dayK) + g.stormK * 0.1;
  // yağmur
  g.rain.visible = g.stormK > 0.2; if (g.rain.visible) { g.rain.material.opacity = 0.45 * g.stormK; const c = g.cam.position; g.rain.position.set(c.x, c.y - 15, c.z); g.rain.position.y -= (g.t * 30) % 1.2 * 0; const p = g.rain.geometry.attributes.position; for (let i = 0; i < p.count; i += 2) { let y = p.getY(i) - dt * 32; if (y < 0) y += 40; p.setY(i, y); p.setY(i + 1, y - 1.2); } p.needsUpdate = true; }
  if (g.stormK > 0.6 && Math.random() < dt * 0.05) { flash(g, 'rgba(220,230,255,0.55)'); setTimeout(() => G.running && SFX.play('thunder', { vol: 0.9 }), rand(300, 1800)); }
  // ortam sesleri
  SFX.loop('amb_day', 0.5 * dayK * (1 - g.stormK * 0.6)); SFX.loop('amb_night', 0.55 * g.night); SFX.loop('amb_rain', 0.6 * g.stormK);
  const combat = (g.bossTarget && !g.bossTarget.dead) || g.dinos.some(d => d.aggro === g.P.d && !d.dead);
  SFX.loop('drums', combat ? 0.35 : 0, combat ? 1 : 4);
  g.save.hunt.clock = g.clock;
}
function u_sun(g) { if (g.sky.material.uniforms.sunDir) g.sky.material.uniforms.sunDir.value.copy(g.sunDir); }

/* ---- kamera (dinozor) ---- */
function updateDinoCam(g, dt) {
  const P = g.P, d = P.d, c = g.cam, ch = g.camH, sp = PLAYABLE[P.kind];
  if (!g.input.dragging && d.speed > 1.5) ch.yaw += angDiff(ch.yaw, d.yaw) * (1 - Math.exp(-dt * 0.9));
  const dist = sp.cam * (0.65 + P.size * 0.4) * (1 + g.input.camPitch * 0.25) + d.speed * 0.25, hgt = (sp.cam * 0.38) * (0.7 + P.size * 0.35) + g.input.camPitch * 5;
  const yaw = ch.yaw + Math.PI;
  let tx = d.x + Math.sin(yaw) * dist, tz = d.z + Math.cos(yaw) * dist, ty = d.y + hgt;
  ty = Math.max(ty, Terrain.height(tx, tz) + 1.5);
  const k = 1 - Math.exp(-dt * 7); c.position.set(lerp(c.position.x, tx, k), lerp(c.position.y, ty, k), lerp(c.position.z, tz, k));
  if (g.shake > 0) { c.position.x += rand(-1, 1) * g.shake * 0.6; c.position.y += rand(-1, 1) * g.shake * 0.6; }
  const look = (sp.cam * 0.22) * (0.7 + P.size * 0.35);
  c.lookAt(d.x + Math.sin(d.yaw) * 2, d.y + look, d.z + Math.cos(d.yaw) * 2);
  const fov = 60 + Math.min(10, d.speed * 0.8); if (Math.abs(c.fov - fov) > 0.2) { c.fov = lerp(c.fov, fov, 0.1); c.updateProjectionMatrix(); }
}
function updateHHUD(g) {
  const P = g.P, u = g.ui, Hs = g.save.hunt;
  const bars = `<div class="hb hp"><i style="width:${clamp(P.hp / P.maxHp, 0, 1) * 100}%"></i><span>❤️ ${Math.max(0, Math.ceil(P.hp))}</span></div><div class="hb st"><i style="width:${P.st}%"></i><span>⚡</span></div><div class="hb fd"><i style="width:${P.food}%"></i><span>🍖</span></div>`;
  if (u._hb !== bars) { u.hbars.innerHTML = bars; u._hb = bars; }
  const nx = LVL_XP[Hs.lvl] || LVL_XP[LVL_XP.length - 1], pv = LVL_XP[Hs.lvl - 1] || 0, lv = `<b>${PLAYABLE[P.kind].n}</b> Sv ${Hs.lvl}<div class="xp"><i style="width:${clamp((Hs.xp - pv) / Math.max(1, nx - pv), 0, 1) * 100}%"></i></div>`;
  if (u._lv !== lv) { u.hlvl.innerHTML = lv; u._lv = lv; }
  const b = g.bossTarget && !g.bossTarget.dead && Math.hypot(g.bossTarget.x - P.d.x, g.bossTarget.z - P.d.z) < 120 ? g.bossTarget : null;
  const bh = b ? `<b>${b.boss === 'spino' ? '🌊 Nehrin Kralı — Spinosaurus' : '👑 Kuzeyin Hükümdarı — T-rex'}</b><div class="hb boss"><i style="width:${b.hp / b.maxHp * 100}%"></i></div>` : '';
  if (u._bh !== bh) { u.hboss.innerHTML = bh; u.hboss.style.display = b ? '' : 'none'; u._bh = bh; }
  u.eatBtn.classList.toggle('glow', !!nearestCarcass(g, P.d));
  u.hvig.style.opacity = clamp(1 - P.hp / P.maxHp * 1.6, 0, 0.85);
  const er = g.erupt ? `🌋 ${Math.floor(g.eruptT / 60)}:${String(Math.ceil(g.eruptT % 60) % 60).padStart(2, '0')}` : '';
  if (u._er !== er) { u.timer.textContent = er; u.timer.classList.toggle('show', !!er); u._er = er; }
  g.mapT = (g.mapT || 0) + 0.016; if (g.mapT > 0.2) { g.mapT = 0; drawMap(g, u.hmapC, false); }
  H.questUI(g);
}

G._dbg = { Terrain, SITES, SPECIES, CH, takePhoto, nextChapter, endScene, H, damage, kill, COMBAT };
})();
