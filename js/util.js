'use strict';
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
const dist2 = (ax, ay, bx, by) => { const dx = ax - bx, dy = ay - by; return dx * dx + dy * dy; };
const rand = (a, b) => a + Math.random() * (b - a);
const TAU = Math.PI * 2;
function angDiff(a, b) { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; }
function turnToward(a, t, max) { const d = angDiff(a, t); return Math.abs(d) <= max ? t : a + Math.sign(d) * max; }

// ---------- Tas binaire (pathfinding) ----------
class MinHeap {
  constructor() { this.k = []; this.v = []; }
  get size() { return this.k.length; }
  clear() { this.k.length = 0; this.v.length = 0; }
  push(key, val) { const k = this.k, v = this.v; let i = k.length; k.push(key); v.push(val);
    while (i > 0) { const p = (i - 1) >> 1; if (k[p] <= key) break; k[i] = k[p]; v[i] = v[p]; i = p; } k[i] = key; v[i] = val; }
  pop() { const k = this.k, v = this.v, top = v[0], lk = k.pop(), lv = v.pop(), n = k.length;
    if (n > 0) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && k[c + 1] < k[c]) c++; if (k[c] >= lk) break; k[i] = k[c]; v[i] = v[c]; i = c; } k[i] = lk; v[i] = lv; }
    return top; }
}

// ---------- Sons synthétisés (WebAudio, aucun fichier) ----------
const Sfx = {
  ctx: null, muted: false, last: {}, noise: null, listener: null,
  init() {
    if (this.ctx) return;
    try {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      const n = this.ctx.sampleRate, b = this.ctx.createBuffer(1, n, n), d = b.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      this.noise = b; this.master = this.ctx.createGain(); this.master.gain.value = 0.5; this.master.connect(this.ctx.destination);
    } catch (e) { this.ctx = null; }
  },
  // kind: shot mg auto sniper cannon rocket boom bigboom click
  play(kind, vol) {
    if (!this.ctx || this.muted || vol <= 0.02) return;
    const now = this.ctx.currentTime, gap = { shot: 0.05, mg: 0.045, auto: 0.06, boom: 0.08, bigboom: 0.1, collapse: 0.4 }[kind] || 0.03;
    if (this.last[kind] && now - this.last[kind] < gap) return; this.last[kind] = now;
    const P = { shot: [1900, 0.07, 0.5, 'bandpass'], mg: [1300, 0.06, 0.55, 'bandpass'], auto: [700, 0.1, 0.7, 'lowpass'], sniper: [1100, 0.22, 0.9, 'bandpass'],
      cannon: [260, 0.45, 1.2, 'lowpass'], rocket: [900, 0.5, 0.5, 'bandpass'], boom: [330, 0.5, 1.1, 'lowpass'], bigboom: [170, 0.9, 1.5, 'lowpass'], collapse: [240, 1.7, 1.3, 'lowpass'], click: [2500, 0.03, 0.3, 'highpass'] }[kind];
    if (!P) return;
    const src = this.ctx.createBufferSource(); src.buffer = this.noise; src.playbackRate.value = 0.7 + Math.random() * 0.5;
    const f = this.ctx.createBiquadFilter(); f.type = P[3]; f.frequency.value = P[0];
    if (kind === 'rocket') f.frequency.linearRampToValueAtTime(300, now + P[1]);
    const g = this.ctx.createGain(); g.gain.setValueAtTime(P[2] * vol, now); g.gain.exponentialRampToValueAtTime(0.001, now + P[1]);
    src.connect(f); f.connect(g); g.connect(this.master); src.start(now, Math.random() * 0.5, P[1] + 0.05);
  },
  at(kind, x, y) {
    const L = this.listener; if (!L) return;
    const d = dist(x, y, L.x, L.y), v = clamp(1.15 - d / (L.r * 1.6), 0, 1);
    this.play(kind, v * v);
  }
};
