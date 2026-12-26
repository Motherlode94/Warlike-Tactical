'use strict';
// ============================================================
//  Rendu Canvas 2D
// ============================================================
const Assets = {
  img: [{}, {}, {}, {}], base: 'assets/rts/',
  get(name, team) { return team >= 2 ? this.tint(name, team) : this.img[team === 1 ? 1 : 0][name] || this.img[0][name]; },
  // camps jaune et violet : les modèles rouges, dont seules les pièces rouges changent de teinte (calculé une fois par modèle)
  tint(name, team) {
    const c = this.img[team]; if (c[name] !== undefined) return c[name]; const src = this.img[1][name]; if (!src || !src.width) return c[name] = this.img[0][name];
    try {
      const cv = document.createElement('canvas'); cv.width = src.width; cv.height = src.height; const x = cv.getContext('2d'); x.drawImage(src, 0, 0);
      const im = x.getImageData(0, 0, cv.width, cv.height), d = im.data;
      for (let i = 0; i < d.length; i += 4) { const R0 = d[i], G0 = d[i + 1], B0 = d[i + 2]; if (d[i + 3] < 8 || R0 < 70 || R0 < G0 * 1.45 || R0 < B0 * 1.45) continue;
        if (team === 2) { d[i] = Math.min(255, R0 * 1.05); d[i + 1] = Math.min(255, R0 * 0.8 + G0 * 0.15); d[i + 2] = B0 * 0.45; } else { d[i] = R0 * 0.72; d[i + 1] = G0 * 0.75; d[i + 2] = Math.min(255, R0 * 0.98); } }
      x.putImageData(im, 0, 0); return c[name] = cv;
    } catch (e) { return c[name] = src; }
  },
  load(onProgress, done) {
    const list = []; for (const n of SPRITES) list.push([0, n, this.base + n + '.png']);
    for (const n of TEAM_SPRITES) list.push([1, n, this.base + 'red/' + n + '.png']);
    let left = list.length; const total = left;
    for (const [t, n, src] of list) {
      const im = new Image();
      im.onload = im.onerror = () => { left--; onProgress(1 - left / total); if (!left) done(); };
      im.src = src; this.img[t][n] = im;
    }
  }
};
const R = { cv: null, ctx: null, w: 0, h: 0, dpr: 1, fog: null, fctx: null, mini: null, mctx: null, miniBg: null, miniT: 0, ghost: null, box: null, markers: [], trench: null };
const FOG_S = 1 / 12;

function initRender() {
  R.cv = document.getElementById('game'); R.ctx = R.cv.getContext('2d');
  R.fog = document.createElement('canvas'); R.fog.width = Math.ceil(WORLD_W * FOG_S); R.fog.height = Math.ceil(WORLD_H * FOG_S); R.fctx = R.fog.getContext('2d');
  R.mini = document.getElementById('minimap'); R.mctx = R.mini.getContext('2d');
  R.miniBg = document.createElement('canvas'); R.miniBg.width = R.mini.width; R.miniBg.height = R.mini.height;
  resize(); window.addEventListener('resize', resize);
}
function resize() {
  R.dpr = R.dprCap ? Math.min(R.dprCap, Math.max(0.75, window.devicePixelRatio || 1)) : Math.min((typeof UI !== 'undefined' && UI.isTouch && Math.min(window.innerWidth, window.innerHeight) < 600) ? 1.5 : 2, window.devicePixelRatio || 1); R.w = window.innerWidth; R.h = window.innerHeight;   // téléphone : moins de pixels à peindre
  R.cv.width = Math.round(R.w * R.dpr); R.cv.height = Math.round(R.h * R.dpr);
}
const toWorld = (sx, sy) => ({ x: (sx - R.w / 2) / G.cam.z + G.cam.x, y: (sy - R.h / 2) / G.cam.z + G.cam.y });
function clampCam() {
  const c = G.cam; c.z = clamp(c.z, 0.45, 2.2);
  const hw = R.w / 2 / c.z, hh = R.h / 2 / c.z;
  c.x = hw * 2 >= WORLD_W + 400 ? WORLD_W / 2 : clamp(c.x, hw - 200, WORLD_W - hw + 200);
  c.y = hh * 2 >= WORLD_H + 400 ? WORLD_H / 2 : clamp(c.y, hh - 200, WORLD_H - hh + 260);
}
function shown(u) {
  if (u.inTent || u.inV) return false;
  if (u.team === G.view || G.reveal) return true;
  if (u.kind === 'struct' && !u.def.hidden && u.type !== 'site') return u.everSeen[G.view];
  return G.time - u.seenAt[G.view] < 0.7;
}

// ---------- Obstacles dessinés à la main, dans le style des sprites ----------
const INK = '#1b1a17';
function drawObs(ctx, o) { drawObs0(ctx, o); if (World.snow) envSnowObs(ctx, o); }
function drawObs0(ctx, o) {
  const t = o.type;
  if (t === 'building') {
    const x = o.bx * CELL, y = o.by * CELL, w = o.bw * CELL, h = o.bh * CELL, dmg = o.hp / o.maxHp;
    // Volume : on voit la façade sud, sous le toit, comme dans une vue légèrement inclinée. Les unités passent devant.
    const FH = o.block ? 36 : 14, sd0 = k => Math.abs(Math.sin(o.seed * 57 + k * 9.3));
    ctx.fillStyle = 'rgba(0,0,0,0.26)'; ctx.beginPath(); ctx.moveTo(x + w, y + 4); ctx.lineTo(x + w + FH * 0.55, y + 4 + FH * 0.5); ctx.lineTo(x + w + FH * 0.55, y + h + FH); ctx.lineTo(x + 6, y + h + FH + FH * 0.3); ctx.lineTo(x + 6, y + h); ctx.closePath(); ctx.fill();   // ombre portée
    ctx.fillStyle = o.block ? ['#c8c5ba', '#bdb9ad', '#cfc9b8'][Math.floor(o.seed * 3)] : ['#e2d8bf', '#d5c59f', '#c6cdd0', '#dccab0'][Math.floor(o.seed * 4)];
    ctx.fillRect(x, y + h, w, FH); ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.strokeRect(x, y + h, w, FH);
    if (o.block) {
      ctx.fillStyle = 'rgba(120,70,40,0.16)'; ctx.fillRect(x + 1, y + h + FH - 9, w - 2, 8);   // soubassement taché
      const cols = Math.max(2, Math.floor((w - 10) / 15)), gap = (w - 10) / cols;
      for (let r = 0; r < 3; r++) for (let c = 0; c < cols; c++) {
        const wx = x + 5 + c * gap + (gap - 8) / 2, wy = y + h + 4 + r * 10.5, dead = dmg < 0.75 && sd0(r * 7 + c) > dmg;
        ctx.fillStyle = dead ? '#1d1a17' : (sd0(c + r * 3) > 0.8 ? '#e9d48a' : '#34424e'); ctx.fillRect(wx, wy, 8, 7); ctx.lineWidth = 1; ctx.strokeRect(wx, wy, 8, 7);
        if (!dead && r < 2 && c % 2 === 0) { ctx.fillStyle = '#6f7275'; ctx.fillRect(wx - 2, wy + 6.5, 12, 2); }   // balcon
        if (dead && sd0(c * 5 + r) > 0.5) { ctx.fillStyle = 'rgba(20,18,15,0.55)'; ctx.fillRect(wx - 1, wy - 5, 10, 5); }   // suie
      }
      ctx.fillStyle = '#4a3a2a'; ctx.fillRect(x + w / 2 - 5, y + h + FH - 11, 10, 11); ctx.strokeRect(x + w / 2 - 5, y + h + FH - 11, 10, 11);
    } else {
      const n = Math.max(1, Math.floor(w / 30));
      for (let c = 0; c < n; c++) { const wx = x + (c + 0.5) * w / n - 4 + (c === 0 ? -6 : 0); ctx.fillStyle = dmg < 0.6 && sd0(c) > 0.4 ? '#1d1a17' : '#3a4852'; ctx.fillRect(wx, y + h + 3, 8, 6); ctx.lineWidth = 1; ctx.strokeRect(wx, y + h + 3, 8, 6); }
      ctx.fillStyle = '#5a4127'; ctx.fillRect(x + w * (0.3 + sd0(3) * 0.4), y + h + 4, 7, 10); ctx.strokeRect(x + w * (0.3 + sd0(3) * 0.4), y + h + 4, 7, 10);
    }
    if (dmg < 0.5) { const bx = x + w * (0.2 + sd0(11) * 0.5); ctx.fillStyle = '#1d1a17'; ctx.beginPath(); ctx.moveTo(bx, y + h + 1); ctx.lineTo(bx + 16, y + h + 1); ctx.lineTo(bx + 21, y + h + FH * 0.55); ctx.lineTo(bx + 9, y + h + FH * 0.8); ctx.lineTo(bx - 4, y + h + FH * 0.5); ctx.closePath(); ctx.fill(); }   // brèche
    if (o.block) {   // immeuble : toit plat en béton, acrotère, édicules et mousse
      ctx.fillStyle = '#d9d6cc'; ctx.fillRect(x, y, w, h); ctx.fillStyle = o.roof; ctx.fillRect(x + 5, y + 5, w - 10, h - 10);
      ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.strokeRect(x, y, w, h); ctx.lineWidth = 1; ctx.strokeRect(x + 5, y + 5, w - 10, h - 10);
      const sd = k => Math.abs(Math.sin(o.seed * 91 + k * 12.7));
      ctx.fillStyle = 'rgba(92,118,62,0.45)'; for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.ellipse(x + 12 + sd(k) * (w - 24), y + 12 + sd(k + 9) * (h - 24), 8 + sd(k + 3) * 12, 5 + sd(k + 5) * 8, sd(k) * 3, 0, TAU); ctx.fill(); }
      ctx.fillStyle = 'rgba(60,58,54,0.25)'; for (let k = 0; k < 3; k++) ctx.fillRect(x + 8 + sd(k + 20) * (w - 30), y + 8 + sd(k + 23) * (h - 26), 14 + sd(k) * 10, 3);
      ctx.fillStyle = '#8d8f8a'; ctx.fillRect(x + w * 0.42, y + h * 0.36, w * 0.2, h * 0.3); ctx.lineWidth = 1.5; ctx.strokeRect(x + w * 0.42, y + h * 0.36, w * 0.2, h * 0.3);     // édicule d'escalier
      ctx.fillStyle = '#b9bbb5'; for (let k = 0; k < 4; k++) { const vx = x + 12 + sd(k + 30) * (w - 30), vy = y + 10 + sd(k + 40) * (h - 26); ctx.fillRect(vx, vy, 8, 8); ctx.strokeRect(vx, vy, 8, 8); }
    } else {
    ctx.fillStyle = '#c9c1ae'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = o.roof; ctx.fillRect(x + 3, y + 3, w - 6, h - 6);
    ctx.fillStyle = 'rgba(0,0,0,0.18)'; if (w >= h) ctx.fillRect(x + 3, y + h / 2, w - 6, h / 2 - 3); else ctx.fillRect(x + w / 2, y + 3, w / 2 - 3, h - 6);
    ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.strokeRect(x, y, w, h);
    ctx.lineWidth = 1.5; ctx.beginPath(); if (w >= h) { ctx.moveTo(x + 3, y + h / 2); ctx.lineTo(x + w - 3, y + h / 2); } else { ctx.moveTo(x + w / 2, y + 3); ctx.lineTo(x + w / 2, y + h - 3); } ctx.stroke();
    ctx.fillStyle = '#4a4138'; ctx.fillRect(x + w * (0.2 + o.seed * 0.5), y + h * 0.18, 8, 8); ctx.strokeRect(x + w * (0.2 + o.seed * 0.5), y + h * 0.18, 8, 8);
    }
    if (dmg < 0.45) {   // toiture éventrée : un angle effondré laisse voir la charpente
      const cxn = o.seed < 0.5 ? x + 3 : x + w - 3, cyn = (o.seed * 7) % 1 < 0.5 ? y + 3 : y + h - 3, sx = cxn === x + 3 ? 1 : -1, sy = cyn === y + 3 ? 1 : -1, a = w * 0.55, b = h * 0.6;
      ctx.fillStyle = '#2a251f'; ctx.beginPath(); ctx.moveTo(cxn, cyn); ctx.lineTo(cxn + sx * a, cyn); ctx.lineTo(cxn + sx * a * 0.6, cyn + sy * b * 0.45); ctx.lineTo(cxn + sx * a * 0.25, cyn + sy * b * 0.5); ctx.lineTo(cxn, cyn + sy * b); ctx.closePath(); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.strokeStyle = '#5d4326'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(cxn + sx * 4, cyn + sy * 5); ctx.lineTo(cxn + sx * a * 0.5, cyn + sy * b * 0.35); ctx.moveTo(cxn + sx * a * 0.3, cyn + sy * 3); ctx.lineTo(cxn + sx * 5, cyn + sy * b * 0.6); ctx.stroke();
    }
    if (dmg < 0.85) { ctx.strokeStyle = 'rgba(25,22,18,0.7)'; ctx.lineWidth = 1.2; ctx.beginPath(); for (let k = 0; k < 3; k++) { const s1 = Math.abs(Math.sin(o.seed * 31 + k * 4.1)), s2 = Math.abs(Math.sin(o.seed * 17 + k * 2.3)); let px = x + 6 + s1 * (w - 12), py = y + 6 + s2 * (h - 12); ctx.moveTo(px, py); for (let q = 0; q < 3; q++) { px += (s2 - 0.5) * 16 + 5; py += (s1 - 0.5) * 16 + 4; ctx.lineTo(clamp(px, x + 3, x + w - 3), clamp(py, y + 3, y + h - 3)); } } ctx.stroke(); }
    if (dmg < 0.7) { ctx.fillStyle = 'rgba(25,22,18,0.75)'; const n = Math.ceil((1 - dmg) * 7); for (let k = 0; k < n; k++) { const s = Math.abs(Math.sin(o.seed * 99 + k * 7.3)), s2 = Math.abs(Math.sin(o.seed * 51 + k * 3.1)); ctx.beginPath(); ctx.ellipse(x + 8 + s * (w - 16), y + 8 + s2 * (h - 16), 5 + s2 * 8, 4 + s * 6, s * 3, 0, TAU); ctx.fill(); } }
    return;
  }
  const x = o.x, y = o.y; ctx.lineWidth = 1.5; ctx.strokeStyle = INK;
  if (t === 'sandbag') {
    ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.fillRect(x - 11, y - 6, 24, 16);
    for (let k = 0; k < 2; k++) { const yy = y - 9 + k * 9, off = k ? 3 : -3; ctx.fillStyle = k ? '#c8a66c' : '#b8955c'; rr(ctx, x - 12 + off * 0.3, yy, 12, 9, 3.5); ctx.fill(); ctx.stroke(); rr(ctx, x + off * 0.3, yy, 12, 9, 3.5); ctx.fill(); ctx.stroke(); }
  } else if (t === 'wall') {
    ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.fillRect(x - 10, y - 7, 23, 19);
    ctx.fillStyle = o.seed < 0.5 ? '#8f8d85' : '#9c9990'; rr(ctx, x - 12, y - 11, 24, 12, 3); ctx.fill(); ctx.stroke();
    ctx.fillStyle = o.seed < 0.5 ? '#a19e95' : '#86847c'; rr(ctx, x - 12, y + 1, 14, 10, 3); ctx.fill(); ctx.stroke(); rr(ctx, x + 2, y + 1, 10, 10, 3); ctx.fill(); ctx.stroke();
  } else if (t === 'rock') {
    const s = 9 + o.seed * 5; ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.beginPath(); ctx.ellipse(x + 3, y + 5, s, s * 0.7, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#7e7f7a'; ctx.beginPath(); for (let k = 0; k < 7; k++) { const a = k / 7 * TAU + o.seed * 6, r = s * (0.8 + 0.3 * Math.sin(k * 2.7 + o.seed * 20)); k ? ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r) : ctx.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#a3a49d'; ctx.beginPath(); ctx.ellipse(x - s * 0.25, y - s * 0.25, s * 0.35, s * 0.25, 0.5, 0, TAU); ctx.fill();
  } else if (t === 'crate') {
    const im = Assets.get(o.spr || 'ammo', 0), w = 26, h = w * im.height / im.width; ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(x - w / 2 + 3, y - h / 2 + 4, w, h); ctx.drawImage(im, x - w / 2, y - h / 2, w, h);
  } else if (t === 'hedge') {
    ctx.fillStyle = '#35592c'; ctx.beginPath(); ctx.arc(x - 5, y + 1, 9, 0, TAU); ctx.arc(x + 6, y - 2, 9, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#467338'; ctx.beginPath(); ctx.arc(x - 4, y - 2, 5, 0, TAU); ctx.arc(x + 6, y - 4, 4.5, 0, TAU); ctx.fill();
  } else if (t === 'fence') {   // piquets et lisses, raccordés aux clôtures voisines
    const i = cellIdx(x, y), nb = (dx, dy) => { const id = World.block[i + dx + dy * GW], q = id && World.obstacles[id]; return q && q.type === 'fence'; };
    ctx.strokeStyle = INK; ctx.lineWidth = 4.5; ctx.beginPath(); let any = false;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (nb(dx, dy)) { ctx.moveTo(x, y); ctx.lineTo(x + dx * 12, y + dy * 12); any = true; }
    if (!any) { ctx.moveTo(x - 10, y); ctx.lineTo(x + 10, y); } ctx.stroke(); ctx.strokeStyle = '#a07a4a'; ctx.lineWidth = 2.2; ctx.stroke();
    ctx.fillStyle = '#6b4a2a'; ctx.fillRect(x - 3, y - 3, 6, 6); ctx.lineWidth = 1; ctx.strokeStyle = INK; ctx.strokeRect(x - 3, y - 3, 6, 6);
  } else if (t === 'car') {
    ctx.save(); ctx.translate(x, y); if (!o.hz) ctx.rotate(Math.PI / 2);
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; rr(ctx, -17, -7, 38, 20, 5); ctx.fill();
    ctx.fillStyle = o.burnt ? '#4a443c' : o.col; rr(ctx, -19, -10, 38, 20, 5); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.fillStyle = o.burnt ? '#2b2722' : '#2c3a48'; rr(ctx, -9, -8, 8, 16, 2); ctx.fill(); rr(ctx, 5, -8, 6, 16, 2); ctx.fill();
    ctx.fillStyle = o.burnt ? '#3a352e' : 'rgba(255,255,255,0.22)'; ctx.fillRect(-1, -8, 6, 16);
    if (o.burnt) { ctx.fillStyle = 'rgba(20,16,12,0.5)'; ctx.beginPath(); ctx.ellipse(6, 2, 9, 6, 0.4, 0, TAU); ctx.fill(); } else { ctx.fillStyle = '#f2d98a'; ctx.fillRect(17, -8, 2, 4); ctx.fillRect(17, 4, 2, 4); }
    ctx.restore();
  } else if (t === 'hay') {
    ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.beginPath(); ctx.arc(x + 3, y + 4, 11, 0, TAU); ctx.fill();
    ctx.fillStyle = '#d4b14c'; ctx.beginPath(); ctx.arc(x, y, 11, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#a98432'; ctx.lineWidth = 1.2; for (const r of [7.5, 4.5, 1.8]) { ctx.beginPath(); ctx.arc(x, y, r, o.seed * 6, o.seed * 6 + 5); ctx.stroke(); }
  } else if (t === 'barrel') {
    for (const [dx, dy, c] of [[-5, 2, '#a23a2c'], [5, -3, '#2f5f8a']]) { ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.beginPath(); ctx.arc(x + dx + 2, y + dy + 3, 7, 0, TAU); ctx.fill(); ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x + dx, y + dy, 7, 0, TAU); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 1.5; ctx.stroke(); ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x + dx, y + dy, 4, 0, TAU); ctx.stroke(); ctx.fillStyle = INK; ctx.fillRect(x + dx + 1, y + dy - 3, 2, 2); }
  } else if (t === 'tree') {
    ctx.fillStyle = '#5a4127'; ctx.beginPath(); ctx.arc(x, y, 5, 0, TAU); ctx.fill(); ctx.stroke();
  }
}
// feuillages selon le terrain : verts pleins l'été, verts ternes et bourgeons au printemps, secs au désert
const THEME_TONES = { summer: [['#2f5a2a', '#3f7437', '#56913f'], ['#35682c', '#4a8a3a', '#66a84a'], ['#3d7030', '#579640', '#78b658'], ['#2a5226', '#3a6e33', '#4f8d42']], mud: [['#3a5a30', '#4f7440', '#688f52'], ['#5a6a34', '#74863f', '#93a556'], ['#4d6238', '#668048', '#84a060'], ['#5c5338', '#766b46', '#93875a']], desert: [['#6a7038', '#858a48', '#a3a65c'], ['#8a7a44', '#a89656', '#c4b270'], ['#7d7440', '#9a9052', '#b8ad6a'], ['#6f5a36', '#8c7446', '#aa8f5a']] };
const TREE_TONES = [['#2f5a2a', '#3f7437', '#56913f'], ['#a85a1a', '#cc7f28', '#e8a23e'], ['#a2811d', '#c7a22b', '#e2c24c'], ['#74381b', '#99501f', '#bb6b2e']];
function drawDeco(ctx, d) {
  const x = d.x, y = d.y; ctx.strokeStyle = INK; ctx.lineWidth = 1.5;
  if (d.type === 'pole') { ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 16, y + 22); ctx.stroke(); ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(x - 9, y); ctx.lineTo(x + 9, y); ctx.stroke(); ctx.strokeStyle = '#6b4a2a'; ctx.lineWidth = 2; ctx.stroke(); ctx.fillStyle = '#4a3320'; ctx.beginPath(); ctx.arc(x, y, 3.5, 0, TAU); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 1.2; ctx.stroke(); }
  else if (d.type === 'sandbox') { ctx.fillStyle = '#7a5c38'; ctx.fillRect(x - 14, y - 12, 28, 24); ctx.strokeRect(x - 14, y - 12, 28, 24); ctx.fillStyle = '#dcc48a'; ctx.fillRect(x - 11, y - 9, 22, 18); ctx.fillStyle = '#c23b2e'; ctx.beginPath(); ctx.arc(x + 4, y + 2, 3, 0, TAU); ctx.fill(); }
  else if (d.type === 'swing') { ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(x - 16, y - 9); ctx.lineTo(x + 16, y - 9); ctx.stroke(); ctx.strokeStyle = '#3f6fb0'; ctx.lineWidth = 2; ctx.stroke(); ctx.strokeStyle = INK; ctx.lineWidth = 1.2; for (const sx of [-8, 8]) { ctx.beginPath(); ctx.moveTo(x + sx - 3, y - 9); ctx.lineTo(x + sx - 3, y + 6); ctx.moveTo(x + sx + 3, y - 9); ctx.lineTo(x + sx + 3, y + 6); ctx.stroke(); ctx.fillStyle = '#c9a227'; ctx.fillRect(x + sx - 4, y + 5, 8, 3); } for (const sx of [-16, 16]) { ctx.fillStyle = '#2c3a48'; ctx.fillRect(x + sx - 2, y - 11, 4, 4); } }
  else if (d.type === 'well') { ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.arc(x + 3, y + 4, 11, 0, TAU); ctx.fill(); ctx.fillStyle = '#9c9990'; ctx.beginPath(); ctx.arc(x, y, 11, 0, TAU); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#1d2b33'; ctx.beginPath(); ctx.arc(x, y, 6.5, 0, TAU); ctx.fill(); ctx.stroke(); ctx.strokeStyle = '#6b4a2a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x - 12, y); ctx.lineTo(x + 12, y); ctx.stroke(); }
}
function drawCanopy(ctx, o, fade) {
  const x = o.x, y = o.y, r = o.rad || 24, s = o.seed;
  ctx.globalAlpha = 0.2; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(x + 7, y + 10, r, 0, TAU); ctx.fill();
  ctx.globalAlpha = fade ? 0.34 : 0.86; ctx.lineWidth = 1.5; ctx.strokeStyle = INK;
  const tn = (THEME_TONES[World.theme] || TREE_TONES)[o.tone || 0];
  ctx.fillStyle = tn[0]; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.fillStyle = tn[1]; ctx.beginPath(); ctx.arc(x - r * 0.22, y - r * 0.25, r * 0.62, 0, TAU); ctx.fill();
  if (s > 0.4) { ctx.beginPath(); ctx.arc(x + r * 0.35, y + r * 0.28, r * 0.34, 0, TAU); ctx.fill(); }
  ctx.fillStyle = tn[2]; ctx.beginPath(); ctx.arc(x - r * 0.3, y - r * 0.35, r * 0.3, 0, TAU); ctx.fill();
  ctx.globalAlpha = 1;
}
function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

// Versions réduites des modèles : réduire une grande image à chaque dessin coûte cher, on le fait une fois
const MIPS = new WeakMap();
function mip(im, eff) {   // eff : taille à l'écran par rapport à l'image d'origine
  const k = eff < 0.2 ? 0.25 : eff < 0.42 ? 0.5 : 1; if (k === 1) return null;
  let m = MIPS.get(im); if (!m) { m = {}; MIPS.set(im, m); }
  if (!m[k]) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(im.width * k)); c.height = Math.max(1, Math.round(im.height * k)); const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, c.width, c.height); m[k] = c; }
  return m[k];
}
function drawSprite(ctx, name, team, x, y, rot, s, alpha) {
  const im = Assets.get(name, team); if (!im || !im.width) return;
  ctx.save(); ctx.translate(x, y); if (rot) ctx.rotate(rot); if (alpha !== undefined) ctx.globalAlpha = alpha;
  ctx.drawImage(im, -im.width * s / 2, -im.height * s / 2, im.width * s, im.height * s); ctx.restore();
}
function drawTent(ctx, u) {
  const x = u.x, y = u.y, w = 72, h = 48, red = u.team % 2 === 1;
  ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(x - w / 2 + 5, y - h / 2 + 7, w, h);
  ctx.fillStyle = red ? '#b9a37a' : '#6f7d4a'; rr(ctx, x - w / 2, y - h / 2, w, h, 6); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = red ? '#9f8a62' : '#5b683c'; rr(ctx, x - w / 2 + 3, y, w - 6, h / 2 - 3, 4); ctx.fill();
  ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x - w / 2 + 4, y); ctx.lineTo(x + w / 2 - 4, y); ctx.stroke();
  ctx.fillStyle = '#f4f1e6'; ctx.beginPath(); ctx.arc(x, y, 13, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#d22b2b'; ctx.fillRect(x - 3, y - 9, 6, 18); ctx.fillRect(x - 9, y - 3, 18, 6);
  ctx.fillStyle = TEAM_COLORS[u.team]; ctx.fillRect(x - w / 2 + 5, y - h / 2 + 4, 11, 5); ctx.lineWidth = 1; ctx.strokeRect(x - w / 2 + 5, y - h / 2 + 4, 11, 5);
  if (u.patients.length && u.team === G.view) { ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.7)'; const t = u.patients.length + ' en soins'; ctx.strokeText(t, x, y + h / 2 + 10); ctx.fillStyle = '#7dff8a'; ctx.fillText(t, x, y + h / 2 + 10); }
}
function drawUnit(ctx, u) {
  if (u.def.tent) { drawTent(ctx, u); return; }
  if (u.def.store) { drawDepot(ctx, u); return; }
  const d = u.def, im = Assets.get(u.armed && d.armedSprite ? d.armedSprite : u.bridgeUsed && d.emptySprite ? d.emptySprite : d.sprite, u.team); if (!im || !im.width) return;
  let s = d.scale; ctx.save(); ctx.translate(u.x, u.y);
  if (u.kind === 'inf') {
    if (u.down) { ctx.rotate(u.downAng); ctx.globalAlpha = 0.9; s *= 0.9; }
    else { ctx.rotate(u.ang - d.face); if (u.prone) s *= 0.88; else if (u.crouch) s *= 0.94; }
  } else if (u.kind === 'veh' || u.kind === 'air') ctx.rotate(u.ang + Math.PI / 2 + (d.rear ? Math.PI : 0));   // rear : sprite dessiné l'avant vers le bas
  else if (d.prod && !d.hq) { if (u.rot) ctx.rotate(Math.PI / 2); }   // bâtiment de production posé en travers
  else if (u.type === 'turret') { if (Math.cos(u.ang) < 0) ctx.scale(-1, 1); }
  else if (u.type === 'cover') { if (Math.cos(u.ang) > 0) ctx.scale(-1, 1); }
  ctx.drawImage(mip(im, s * G.cam.z * R.dpr) || im, -im.width * s / 2, -im.height * s / 2, im.width * s, im.height * s);
  if (d.digger) drawArm(ctx, u, im.width * s, im.height * s);
  ctx.restore();
  if (d.turret && u.tur !== undefined && !u.abandoned && u.target && !u.target.dead && Math.abs(angDiff(u.tur, u.ang)) > 0.18) {
    const L = Math.min(u.r, 30) * 1.25, x1 = u.x + Math.cos(u.tur) * L, y1 = u.y + Math.sin(u.tur) * L; ctx.lineCap = 'round';
    ctx.strokeStyle = INK; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(u.x, u.y); ctx.lineTo(x1, y1); ctx.stroke(); ctx.strokeStyle = u.team ? '#9a8f7c' : '#5d6b58'; ctx.lineWidth = 3.2; ctx.stroke();
    ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(u.x, u.y, 6.5, 0, TAU); ctx.fill(); ctx.fillStyle = u.team ? '#b3a892' : '#6f7e69'; ctx.beginPath(); ctx.arc(u.x, u.y, 4.5, 0, TAU); ctx.fill(); ctx.lineCap = 'butt'; }
}
// Bras de la pelleteuse, dans le repère du véhicule (l'avant est vers -y) : flèche, balancier, godet. Il balaie et plonge quand elle creuse.
function drawArm(ctx, u, w, h) {
  const tm = u.team === 1 ? ['#d03a34', '#a32a28'] : u.team === 0 ? ['#2478d6', '#1b5aa3'] : [TEAM_COLORS[u.team], TEAM_DARK[u.team]], k = u.working ? G.time * 2.6 + u.id : 0;
  const swing = u.working ? Math.sin(k) * 0.42 : 0, reach = u.working ? 0.72 + 0.28 * Math.sin(k * 1.31 + 1) : 0.8, px = w * 0.16, py = -h * 0.10;
  const a1 = -Math.PI / 2 + swing, L1 = 24 * reach + 6, ex = px + Math.cos(a1) * L1, ey = py + Math.sin(a1) * L1;
  const a2 = a1 - 0.55 + (1 - reach) * 1.5, L2 = 15, bx = ex + Math.cos(a2) * L2, by = ey + Math.sin(a2) * L2;
  const seg = (x0, y0, x1, y1, wd, col) => { ctx.strokeStyle = INK; ctx.lineWidth = wd + 2.4; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); ctx.strokeStyle = col; ctx.lineWidth = wd; ctx.stroke(); };
  seg(px, py, ex, ey, 4.6, tm[0]); seg(ex, ey, bx, by, 3.6, tm[1]);
  ctx.strokeStyle = '#d6dad8'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(px + 2, py - 3); ctx.lineTo(px + Math.cos(a1) * L1 * 0.6 + 2, py + Math.sin(a1) * L1 * 0.6); ctx.stroke();   // vérin
  ctx.save(); ctx.translate(bx, by); ctx.rotate(a2 + Math.PI / 2 + (u.working ? Math.sin(k * 1.31 + 1) * 0.5 : 0));
  ctx.fillStyle = INK; ctx.fillRect(-6.2, -5.2, 12.4, 9.4); ctx.fillStyle = '#8b8f8d'; ctx.fillRect(-5, -4, 10, 7); ctx.fillStyle = INK; for (let q = -4; q <= 3; q += 2.6) ctx.fillRect(q, -6.4, 1.5, 2.6);   // godet et dents
  ctx.restore(); ctx.lineCap = 'butt';
  ctx.fillStyle = '#4e5250'; ctx.beginPath(); ctx.arc(px, py, 3, 0, TAU); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 1; ctx.stroke();
}
// Vue éloignée : un véhicule devient une tache. Une étiquette de taille constante à l'écran dit ce que c'est.
const VEH_TAG = { tank: 'CHAR', ifv: 'VCI', apc: 'VTT', mrap: 'VTT', buggy: 'RECO', atgm_buggy: 'AC', artillery: 'ART', mlrs: 'LRM', tos: 'LRM', anti_air: 'AA', sam_apc: 'AA', ew_truck: 'GE', troop_truck: 'TRP', supply_truck: 'RAV', repair_truck: 'REP', excavator: 'GEN', bridgelayer: 'PONT', ambulance: 'SAN', command_truck: 'PC',
  helicopter: 'HÉLI', assault_helicopter: 'HÉLI', transport_helicopter: 'HÉLI-T' };
function drawVehTag(ctx, u, sel) {
  const z = G.cam.z, t = VEH_TAG[u.type]; if (!t || u.abandoned || (z >= 0.85 && !sel)) return;
  const k = 1 / z, fs = 9.5 * k, y = u.y + u.r + (u.def.fuel && sel ? 13 : 5) + fs * 0.6; ctx.font = 'bold ' + fs + 'px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const w = ctx.measureText(t).width + 7 * k, h = fs + 3.5 * k; ctx.fillStyle = INK; ctx.fillRect(u.x - w / 2 - k, y - h / 2 - k, w + 2 * k, h + 2 * k);
  ctx.fillStyle = TEAM_DARK[u.team] || '#555'; ctx.fillRect(u.x - w / 2, y - h / 2, w, h); ctx.fillStyle = '#fff'; ctx.fillText(t, u.x, y + 0.5 * k); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
}
function drawBars(ctx, u, sel) {
  if (u.kind !== 'inf' && u.kind !== 'struct') drawVehTag(ctx, u, sel);
  const own = u.team === G.view, w = clamp(u.r * 1.8, 16, 54), x = u.x - w / 2, y = u.y - Math.min(u.r, 36) - (u.kind === 'inf' ? 13 : 10);
  if (u.down && u.stab) {   // stabilisé : ne saigne plus, attend infirmier ou brancardiers
    ctx.fillStyle = '#eef3e6'; ctx.beginPath(); ctx.arc(u.x, y, 6.5, 0, TAU); ctx.fill(); ctx.strokeStyle = '#3fae55'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#3fae55'; ctx.fillRect(u.x - 1.6, y - 4.5, 3.2, 9); ctx.fillRect(u.x - 4.5, y - 1.6, 9, 3.2);
    if (u.treat > 0) { ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(u.x - 9, y + 8, 18, 2.5); ctx.fillStyle = '#6dff86'; ctx.fillRect(u.x - 9, y + 8, 18 * clamp(u.treat / 3.5, 0, 1), 2.5); }
    return;
  }
  if (u.down) {
    const p = 0.5 + 0.5 * Math.sin(G.time * 6); ctx.fillStyle = `rgba(255,255,255,${0.75 + 0.25 * p})`; ctx.beginPath(); ctx.arc(u.x, y, 6.5, 0, TAU); ctx.fill();
    ctx.fillStyle = '#e02a2a'; ctx.fillRect(u.x - 1.6, y - 4.5, 3.2, 9); ctx.fillRect(u.x - 4.5, y - 1.6, 9, 3.2);
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(u.x - 9, y + 8, 18, 2.5); ctx.fillStyle = '#ff8b3d'; ctx.fillRect(u.x - 9, y + 8, 18 * clamp(u.bleed / (u.bleed0 || 55), 0, 1), 2.5);
    if (u.treat > 0) { ctx.fillStyle = '#6dff86'; ctx.fillRect(u.x - 9, y + 11, 18 * clamp(u.treat / 3.5, 0, 1), 2.5); }
    return;
  }
  if (u.type === 'site') {
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(u.x - 18, u.y + 12, 36, 4); ctx.fillStyle = '#ffd24a'; ctx.fillRect(u.x - 18, u.y + 12, 36 * clamp(u.progress / u.need, 0, 1), 4); return;
  }
  if (own && u.def.hq) {   // prochains camions, comme un tableau d'arrivées au-dessus du dépôt
    const T = G.teams[u.team]; ctx.font = '600 10px system-ui, sans-serif'; ctx.textAlign = 'center';
    for (let k = 0; k < 3; k++) { const s = Math.max(0, Math.ceil((T.convT || 0) + k * ECO.convoy)), px = u.x + (k - 1) * 74, py = u.y - u.r - 34;
      ctx.fillStyle = 'rgba(16,20,14,0.82)'; ctx.fillRect(px - 34, py - 9, 68, 16); ctx.fillStyle = k ? '#b9c2ac' : '#f0d58a'; ctx.fillText('CAMION ' + s + ' S', px, py + 3); }
    ctx.textAlign = 'left';
  }
  const f = u.hp / u.maxHp;
  if (sel || f < 0.999) {
    ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.fillRect(x - 1, y - 1, w + 2, 5);
    ctx.fillStyle = f > 0.6 ? '#5fe05a' : f > 0.3 ? '#f0c23a' : '#f04a3a'; ctx.fillRect(x, y, w * clamp(f, 0, 1), 3);
  }
  if (u.rank && !u.inV && !u.inB) { ctx.strokeStyle = '#ffd24a'; ctx.lineWidth = 1.6; for (let k = 0; k < u.rank; k++) { const cx = u.x + u.r + 4, cy = u.y - u.r - 2 + k * 4; ctx.beginPath(); ctx.moveTo(cx - 3.5, cy + 2); ctx.lineTo(cx, cy - 1); ctx.lineTo(cx + 3.5, cy + 2); ctx.stroke(); } }   // chevrons de grade
  if (u.def.fuel && !u.abandoned && u.team === G.view && u.fuel !== undefined && (u.fuel < u.def.fuel * 0.35 || G.sel.includes(u))) {   // jauge de carburant : sous 35 %, ou véhicule sélectionné
    const f = clamp(u.fuel / u.def.fuel, 0, 1), w = Math.max(22, u.r * 1.3), y0 = u.y + u.r + 7; ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(u.x - w / 2, y0, w, 3); ctx.fillStyle = u.dry ? '#ff4a3a' : f < 0.25 ? '#ff9a3a' : '#e8d27a'; ctx.fillRect(u.x - w / 2, y0, Math.max(1.5, w * f), 3);
    if (u.dry) { ctx.font = 'bold 9px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillStyle = '#ff6a5a'; ctx.fillText('PANNE SÈCHE', u.x, y0 + 5); }
  }
  if (u.kind === 'veh' && !u.abandoned && (u.immob || u.engine || u.gunOut)) {   // avaries : pastilles orange C (chenille), M (moteur), A (armement)
    const L = (u.immob ? 'C' : '') + (u.engine ? 'M' : '') + (u.gunOut ? 'A' : ''); ctx.font = 'bold 9px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (let k = 0; k < L.length; k++) { const px = u.x - (L.length - 1) * 6.5 + k * 13, py = y - 15; ctx.fillStyle = INK; ctx.fillRect(px - 6, py - 6, 12, 12); ctx.fillStyle = '#ff9a2e'; ctx.fillRect(px - 5, py - 5, 10, 10); ctx.fillStyle = INK; ctx.fillText(L[k], px, py + 0.5); } ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; }
  if (u.abandoned) { ctx.fillStyle = INK; ctx.fillRect(u.x - 1.5, y - 22, 3, 18); ctx.fillStyle = '#f4f1e6'; ctx.strokeStyle = INK; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(u.x + 1.5, y - 22); ctx.lineTo(u.x + 17, y - 17); ctx.lineTo(u.x + 1.5, y - 12); ctx.closePath(); ctx.fill(); ctx.stroke(); }   // drapeau blanc : véhicule abandonné
  if (own && u.kind === 'veh' && !u.abandoned && !u.bailRoll && f < 0.42 && Math.sin(G.time * 9) > -0.2) {   // bientôt sous 30 % : l'équipage risque d'évacuer
    ctx.fillStyle = '#ff9a2e'; ctx.strokeStyle = INK; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(u.x, y - 19); ctx.lineTo(u.x + 8, y - 5); ctx.lineTo(u.x - 8, y - 5); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.fillStyle = INK; ctx.fillRect(u.x - 1, y - 14, 2, 5); ctx.fillRect(u.x - 1, y - 8, 2, 2); }
  if (own && sel && u.kind === 'inf' && !u.inB && u.inCover >= 0.3) {   // arc de couvert : de quel côté le soldat est protégé
    const th = threatPoint(u), a = Math.atan2(th.y - u.y, th.x - u.x); ctx.strokeStyle = u.inCover >= 0.55 ? 'rgba(95,224,90,0.9)' : 'rgba(240,194,58,0.9)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(u.x, u.y, 13, a - 0.85, a + 0.85); ctx.stroke(); }
  if (!own) return;
  if (sel && u.def.ammo) { ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.fillRect(x - 1, y + 4, w + 2, 3.5); ctx.fillStyle = '#f2d98a'; ctx.fillRect(x, y + 4.5, w * u.ammo / u.def.ammo, 2); }
  if (sel && u.def.cargo) { ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.fillRect(x - 1, y + 4, w + 2, 3.5); ctx.fillStyle = '#6fc4ff'; ctx.fillRect(x, y + 4.5, w * u.cargo / u.def.cargo, 2); }
  if (u.pax && u.pax.length) for (let k = 0; k < u.pax.length; k++) { const per = Math.min(u.pax.length, 9), px = u.x - per * 3.5 + (k % 9) * 7, py = y - 7 - Math.floor(k / 9) * 7; ctx.fillStyle = INK; ctx.fillRect(px - 0.8, py - 0.8, 6.6, 5.6); ctx.fillStyle = '#9fe0ff'; ctx.fillRect(px, py, 5, 4); }
  if (u.def.seats) for (let k = 0; k < u.def.seats; k++) { ctx.fillStyle = k < u.load.length ? '#ff5a4a' : 'rgba(0,0,0,0.55)'; ctx.fillRect(u.x - 10 + k * 7.5, y + 5, 5.5, 4); ctx.strokeStyle = '#f4f1e6'; ctx.lineWidth = 0.8; ctx.strokeRect(u.x - 10 + k * 7.5, y + 5, 5.5, 4); }
  if (u.def.battery) { ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.fillRect(x - 1, y + 4, w + 2, 3.5); ctx.fillStyle = '#9df'; ctx.fillRect(x, y + 4.5, w * u.battery / u.def.battery, 2); }
  if (u.kind === 'inf') {
    const ix = u.x + w / 2 + 5;
    if (u.prone) { ctx.fillStyle = '#ff9d2e'; ctx.beginPath(); ctx.moveTo(ix - 4, y - 3); ctx.lineTo(ix, y + 2); ctx.lineTo(ix + 4, y - 3); ctx.lineTo(ix + 4, y + 1); ctx.lineTo(ix, y + 6); ctx.lineTo(ix - 4, y + 1); ctx.closePath(); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 1; ctx.stroke(); }
    else if (u.inCover >= 0.4 && !u.moving) { ctx.fillStyle = u.inCover >= 0.6 ? '#57d66a' : '#c6d857'; ctx.beginPath(); ctx.moveTo(ix - 4, y - 3); ctx.lineTo(ix + 4, y - 3); ctx.lineTo(ix + 4, y + 2); ctx.lineTo(ix, y + 6); ctx.lineTo(ix - 4, y + 2); ctx.closePath(); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 1; ctx.stroke(); }
  }
  if (u.def.ammo && u.ammo < (WEAPONS[u.def.weapons[0]].use || 1) && Math.sin(G.time * 7) > -0.3) drawSprite(ctx, 'ammo', 0, u.x, y - 11, 0, 0.13);
  if (u.working) drawSprite(ctx, 'repair', 0, u.x, y - 11, 0, 0.12);
  if (u.aid || u.carry) drawSprite(ctx, 'medkit', 0, u.x, y - 11, 0, 0.11);
}

// ---- Calque des obstacles : murs, bâtiments, arbres ne sont plus redessinés à chaque image.
// Ils sont peints une fois dans une grande image ; seule la zone d'un obstacle qui change (dégâts, destruction, construction) est refaite.
const OBS = { cv: null, ctx: null, ref: null, sig: [], box: [] };
function obsSig(o) { return !o || o.type === 'struct' ? 0 : o.type === 'building' ? 1 + Math.floor(8 * Math.max(0, o.hp) / (o.maxHp || 1)) : 1; }
function obsBox(o) {
  if (o.type === 'building') return [o.bx * CELL - 12, o.by * CELL - 16, (o.bx + o.bw) * CELL + 40, (o.by + o.bh) * CELL + 56];
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const i of o.cells) { const x = (i % GW) * CELL, y = Math.floor(i / GW) * CELL; if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
  if (x0 > x1) { x0 = x1 = o.x; y0 = y1 = o.y; } return [x0 - 44, y0 - 44, x1 + CELL + 44, y1 + CELL + 50];
}
function obsBake(rect) {
  const c = OBS.ctx, obs = World.obstacles; c.save(); c.setTransform(1, 0, 0, 1, 0, 0);
  if (rect) { c.beginPath(); c.rect(rect[0], rect[1], rect[2] - rect[0], rect[3] - rect[1]); c.clip(); c.clearRect(rect[0], rect[1], rect[2] - rect[0], rect[3] - rect[1]); } else c.clearRect(0, 0, WORLD_W, WORLD_H);
  const hit = i => { const b = OBS.box[i]; return OBS.sig[i] && b && (!rect || (b[0] < rect[2] && b[2] > rect[0] && b[1] < rect[3] && b[3] > rect[1])); };
  for (let i = 1; i < obs.length; i++) if (hit(i) && obs[i].type === 'building') drawObs(c, obs[i]);   // bâtiments d'abord : leur façade passe sous le reste
  for (let i = 1; i < obs.length; i++) if (hit(i) && obs[i].type !== 'building') drawObs(c, obs[i]);
  c.restore();
}
function obsSync() {
  const obs = World.obstacles;
  if (!OBS.cv) { OBS.cv = document.createElement('canvas'); OBS.cv.width = WORLD_W; OBS.cv.height = WORLD_H; OBS.ctx = OBS.cv.getContext('2d'); }
  if (OBS.ref !== obs) {   // nouvelle carte : tout repeindre
    OBS.ref = obs; OBS.sig = []; OBS.box = []; for (let i = 1; i < obs.length; i++) { OBS.sig[i] = obsSig(obs[i]); if (OBS.sig[i]) OBS.box[i] = obsBox(obs[i]); } obsBake(null); return;
  }
  let dirty = null;
  for (let i = 1; i < obs.length; i++) { const s = obsSig(obs[i]); if (s === (OBS.sig[i] || 0)) continue; (dirty || (dirty = [])).push(OBS.box[i] || obsBox(obs[i])); OBS.sig[i] = s; if (s) { OBS.box[i] = obsBox(obs[i]); dirty.push(OBS.box[i]); } }
  if (!dirty) return; if (dirty.length > 60) { obsBake(null); return; }
  for (const r of dirty) obsBake([Math.max(0, Math.floor(r[0])), Math.max(0, Math.floor(r[1])), Math.min(WORLD_W, Math.ceil(r[2])), Math.min(WORLD_H, Math.ceil(r[3]))]);
}
// Mesure en continu : images par seconde, coût de la simulation, et qualité des effets ajustée pour tenir la cadence
const PERF = { q: 1, ft: 16.7, sim: 0, fps: 60, steps: 0 };
function perfFrame(dtMs, simMs, steps) {
  PERF.ft += (Math.min(dtMs, 200) - PERF.ft) * 0.06; PERF.fps = 1000 / PERF.ft; if (steps) PERF.sim += (simMs / steps - PERF.sim) * 0.06; PERF.steps = steps;
  if (PERF.ft > 26) PERF.q = Math.max(0.3, PERF.q - 0.01); else if (PERF.ft < 19) PERF.q = Math.min(1, PERF.q + 0.004);
}
function draw() {
  const ctx = R.ctx, cam = G.cam, z = cam.z; clampCam();
  Sfx.listener = { x: cam.x, y: cam.y, r: Math.max(R.w, R.h) / z * 0.6 };
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#0e110d'; ctx.fillRect(0, 0, R.cv.width, R.cv.height);
  const sh = G.shake > 0.3 ? G.shake : 0, ox = R.w / 2 - cam.x * z + rand(-sh, sh), oy = R.h / 2 - cam.y * z + rand(-sh, sh);
  ctx.setTransform(R.dpr * z, 0, 0, R.dpr * z, R.dpr * ox, R.dpr * oy);
  const hw = R.w / 2 / z + 60, hh = R.h / 2 / z + 60, vx0 = cam.x - hw, vx1 = cam.x + hw, vy0 = cam.y - hh, vy1 = cam.y + hh;
  const inView = (x, y, m) => x > vx0 - m && x < vx1 + m && y > vy0 - m && y < vy1 + m;
  // sol
  const gx0 = clamp(vx0, 0, WORLD_W), gy0 = clamp(vy0, 0, WORLD_H), gx1 = clamp(vx1, 0, WORLD_W), gy1 = clamp(vy1, 0, WORLD_H);
  if (gx1 > gx0 && gy1 > gy0) ctx.drawImage(World.ground, gx0 * GS, gy0 * GS, (gx1 - gx0) * GS, (gy1 - gy0) * GS, gx0, gy0, gx1 - gx0, gy1 - gy0);
  // points de contrôle
  for (const p of G.points) {
    if (!inView(p.x, p.y, 140)) continue;
    const col = (p.owner >= 0 ? TEAM_COLORS[p.owner] : '#e8e4d0');
    ctx.globalAlpha = 0.1; ctx.fillStyle = col; ctx.beginPath(); ctx.arc(p.x, p.y, 118, 0, TAU); ctx.fill();
    ctx.globalAlpha = 0.55; ctx.strokeStyle = col; ctx.lineWidth = 2.5; ctx.setLineDash([14, 10]); ctx.beginPath(); ctx.arc(p.x, p.y, 118, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    ctx.globalAlpha = 1;
    if (Math.abs(p.v) > 0.01 && Math.abs(p.v) < 0.999) { ctx.strokeStyle = TEAM_COLORS[p.cap >= 0 ? p.cap : 0]; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(p.x, p.y, 20, -Math.PI / 2, -Math.PI / 2 + TAU * Math.abs(p.v)); ctx.stroke(); }
    ctx.fillStyle = 'rgba(14,17,13,0.8)'; ctx.beginPath(); ctx.arc(p.x, p.y, 15, 0, TAU); ctx.fill(); ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = col; ctx.font = 'bold 17px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(p.name, p.x, p.y + 1);
  }
  // obstacles
  const obs = World.obstacles, trees = [];
  obsSync(); if (gx1 > gx0 && gy1 > gy0) ctx.drawImage(OBS.cv, gx0, gy0, gx1 - gx0, gy1 - gy0, gx0, gy0, gx1 - gx0, gy1 - gy0);   // une seule copie d'image au lieu de centaines de tracés
  for (let i = 1; i < obs.length; i++) { const o = obs[i]; if (o && o.type === 'tree' && inView(o.x, o.y, 120)) trees.push(o); }
  for (const d of World.deco) if (inView(d.x, d.y, 40)) drawDeco(ctx, d);
  // unités par couche
  const selSet = new Set(G.sel), structs = [], inf = [], veh = [], air = [], vis = [];
  for (const u of G.units) {
    if (u.dead || !inView(u.x, u.y, 140) || !shown(u)) continue; vis.push(u);
    (u.kind === 'struct' ? structs : u.kind === 'inf' ? inf : u.kind === 'veh' ? veh : air).push(u);
  }
  const ring = u => {
    ctx.strokeStyle = u.team === G.view ? '#7dff8a' : '#ff6a5a'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(u.x, u.y, Math.min(u.r, 44) + 4, 0, TAU); ctx.stroke();
    if (u.ft && u.sq && u.sq.teams === 2 && u.team === G.view) { ctx.fillStyle = u.ft === 1 ? '#ffc247' : '#6fd3ff'; ctx.font = 'bold 9px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(u.ft, u.x, u.y + Math.min(u.r, 44) + 11); }
  };
  for (const u of structs) {
    if (u.tcells) {   // chantier de tranchée : les cases à creuser
      const k = clamp(u.progress / u.need, 0, 1);
      for (const i of u.tcells) { ctx.fillStyle = `rgba(74,56,36,${0.25 + 0.5 * k})`; ctx.fillRect(cellX(i) - 11, cellY(i) - 11, 22, 22); ctx.strokeStyle = 'rgba(255,210,74,0.7)'; ctx.lineWidth = 1; ctx.setLineDash([4, 3]); ctx.strokeRect(cellX(i) - 11, cellY(i) - 11, 22, 22); ctx.setLineDash([]); }
      continue;
    }
    if (u.type === 'site') {
      const d = UNITS[u.build], w = Math.max(1, u.rot ? d.fh : d.fw) * CELL, h = Math.max(1, u.rot ? d.fw : d.fh) * CELL;
      ctx.fillStyle = 'rgba(255,210,74,0.14)'; ctx.fillRect(u.x - w / 2, u.y - h / 2, w, h); ctx.strokeStyle = '#ffd24a'; ctx.lineWidth = 1.5; ctx.setLineDash([5, 4]); ctx.strokeRect(u.x - w / 2, u.y - h / 2, w, h); ctx.setLineDash([]);
      if (d.sprite) drawSprite(ctx, d.sprite, u.team, u.x, u.y, d.prod && !d.hq && u.rot ? Math.PI / 2 : 0, d.scale, 0.3 + 0.5 * clamp(u.progress / u.need, 0, 1)); else drawSprite(ctx, 'repair', 0, u.x, u.y, 0, 0.14, 0.9);
    } else { if (selSet.has(u)) ring(u); drawUnit(ctx, u); if (u.def.mine && u.team !== G.view) { ctx.strokeStyle = '#ff5546'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(u.x, u.y, 12, 0, TAU); ctx.stroke(); } }
  }
  for (const u of inf) if (u.down) drawUnit(ctx, u);
  for (const u of inf) if (!u.down && !u.inB) {
    if (selSet.has(u)) ring(u);
    // le drone de l'opérateur, posé à ses pieds tant qu'il n'a pas décollé
    if (u.def.launcher && !u.armed && u.lcd !== undefined && u.lcd < 7) drawSprite(ctx, 'drone', u.team, u.x - 15, u.y - 13, 0.4, 0.105, clamp((7 - u.lcd) / 1.5, 0, 1));
    drawUnit(ctx, u);
  }
  for (const u of veh) { if (selSet.has(u)) ring(u); drawUnit(ctx, u); }
  // traçantes
  ctx.lineCap = 'round';
  ctx.globalCompositeOperation = 'lighter';
  for (const t of G.tracers) {   // la balle en vol : tête vive, traînée qui s'estompe
    const k = t.t / t.T, len = (t.heavy ? 46 : 32) / (t.d || 1), h1 = Math.min(1, k), h0 = Math.max(0, k - len), dx = t.x2 - t.x1, dy = t.y2 - t.y1;
    const xa = t.x1 + dx * h0, ya = t.y1 + dy * h0, xb = t.x1 + dx * h1, yb = t.y1 + dy * h1; if (!inView(xb, yb, 60)) continue;
    ctx.globalAlpha = 0.3; ctx.strokeStyle = (t.team % 2 ? '#ff7a3a' : '#ffd060'); ctx.lineWidth = t.heavy ? 6 : 4; ctx.beginPath(); ctx.moveTo(xa, ya); ctx.lineTo(xb, yb); ctx.stroke();
    ctx.globalAlpha = 0.95; ctx.strokeStyle = (t.team % 2 ? '#ffd2b0' : '#fff6cf'); ctx.lineWidth = t.heavy ? 2.2 : 1.4; ctx.beginPath(); ctx.moveTo(xa + (xb - xa) * 0.45, ya + (yb - ya) * 0.45); ctx.lineTo(xb, yb); ctx.stroke();
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(xb, yb, t.heavy ? 1.8 : 1.2, 0, TAU); ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  // projectiles au sol
  for (const p of G.projs) {
    if (!inView(p.x, p.y, 80)) continue;
    if (p.T) continue;
    drawSprite(ctx, p.kind === 'shell' ? 'shell' : p.kind, 0, p.x, p.y, p.ang + Math.PI / 2, p.kind === 'shell' ? 0.13 : p.kind === 'missile' ? 0.2 : 0.17);
  }
  drawParts(ctx, false, inView);
  for (const f of G.fx) {
    if (f.name === 'text' || f.delay > 0 || !inView(f.x, f.y, 200)) continue; const k = f.t / f.life;
    if (f.name === 'flash') {   // éclair : halo additif très bref
      const r = f.s * (0.6 + 0.4 * k), gr = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, r); gr.addColorStop(0, `rgba(255,244,210,${0.9 * (1 - k)})`); gr.addColorStop(0.4, `rgba(255,170,70,${0.45 * (1 - k)})`); gr.addColorStop(1, 'rgba(255,120,40,0)');
      ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(f.x, f.y, r, 0, TAU); ctx.fill(); ctx.globalCompositeOperation = 'source-over';
    } else if (f.name === 'ring') {   // onde de choc
      const r = f.s + (f.s1 - f.s) * (1 - (1 - k) * (1 - k)); ctx.globalAlpha = (1 - k) * (f.dust ? 0.5 : 0.6); ctx.strokeStyle = f.dust ? '#b9a77f' : '#fff3d6'; ctx.lineWidth = (f.dust ? 9 : 5) * (1 - k) + 1; ctx.beginPath(); ctx.arc(f.x, f.y, r, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1;
    } else { const s = f.s1 !== undefined ? f.s + (f.s1 - f.s) * k : f.s; drawSprite(ctx, f.name, 0, f.x, f.y, f.rot, s, f.a * (1 - k * k)); }
  }
  // le feuillage devient translucide au-dessus de vos troupes : on voit qui est dessous
  for (const m of G.smokes || []) {   // écrans de fumée : bouffées grises qui gonflent puis se dissipent
    const k = m.t / m.T, a = Math.min(1, m.t / 1.2) * (k > 0.75 ? (1 - k) / 0.25 : 1), R0 = m.r * (0.55 + 0.45 * Math.min(1, m.t / 2.5));
    for (let j = 0; j < 7; j++) { const an = m.seed * 6.283 + j * 0.9 + G.time * 0.05 * (j % 2 ? 1 : -1), rr2 = j ? R0 * 0.45 : 0, x = m.x + Math.cos(an) * rr2, y = m.y + Math.sin(an) * rr2 * 0.8, r = R0 * (j ? 0.62 : 0.8);
      const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(214,214,206,${0.62 * a})`); g.addColorStop(0.7, `rgba(196,196,188,${0.42 * a})`); g.addColorStop(1, 'rgba(190,190,182,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); }
  }
  const under = G.units.filter(u => u.team === G.view && !u.dead && u.kind !== 'air' && u.kind !== 'struct' && !u.inB && !u.inV);
  for (const o of trees) { const R = (o.rad || 24) + 8; let f = false; for (const u of under) { const dx = u.x - o.x, dy = u.y - o.y; if (dx * dx + dy * dy < R * R) { f = true; break; } } drawCanopy(ctx, o, f); if (World.snow) envSnowTree(ctx, o, f); }
  if (World.wires.length) { ctx.strokeStyle = 'rgba(20,20,18,0.5)'; ctx.lineWidth = 1; ctx.beginPath(); for (const wv of World.wires) { if (!inView((wv[0] + wv[2]) / 2, wv[1], 120)) continue; for (const off of [-7, 7]) { ctx.moveTo(wv[0] + off, wv[1]); ctx.quadraticCurveTo((wv[0] + wv[2]) / 2 + off, wv[1] + 7, wv[2] + off, wv[3]); } } ctx.stroke(); }
  // foyers : lueur vacillante au sol
  if (G.fires.length) { ctx.globalCompositeOperation = 'lighter'; for (const f of G.fires) { if (!inView(f.x, f.y, 80)) continue; const r = f.r * (2.6 + 0.5 * Math.sin(G.time * 17 + f.x)), a = Math.min(1, f.life / 3) * 0.34, gr = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, r); gr.addColorStop(0, `rgba(255,170,60,${a})`); gr.addColorStop(1, 'rgba(255,90,20,0)'); ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(f.x, f.y, r, 0, TAU); ctx.fill(); } ctx.globalCompositeOperation = 'source-over'; }
  drawParts(ctx, true, inView);
  // aérien
  for (const u of air) {
    const alt = u.def.strike ? 60 : u.def.kamikaze ? 16 : 34;
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(u.x + alt * 0.45, u.y + alt, u.r * 0.9, u.r * 0.6, u.ang, 0, TAU); ctx.fill();
    if (selSet.has(u)) ring(u); drawUnit(ctx, u);
    if (u.type === 'helicopter' || u.type === 'transport_helicopter') {
      const rr2 = u.r * 1.75; ctx.save(); ctx.translate(u.x, u.y); ctx.rotate(u.anim * 26); ctx.globalAlpha = 0.16; ctx.fillStyle = '#dfe6df'; ctx.beginPath(); ctx.arc(0, 0, rr2, 0, TAU); ctx.fill();
      ctx.globalAlpha = 0.35; ctx.strokeStyle = '#20241f'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-rr2, 0); ctx.lineTo(rr2, 0); ctx.moveTo(0, -rr2); ctx.lineTo(0, rr2); ctx.stroke(); ctx.restore();
    }
  }
  for (const p of G.projs) {   // tirs en cloche
    if (!p.T || !inView(p.x, p.y, 120)) continue; const h = p.h || 0;
    ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(p.x, p.y, 4 + h * 3, 3 + h * 2, 0, 0, TAU); ctx.fill();
    const lift = p.kind === 'grenade' ? 26 : 90, a = Math.atan2(p.ty - p.sy - lift * Math.cos((p.t / p.T) * Math.PI) * 0, p.tx - p.sx);
    if (p.kind === 'grenade') drawSprite(ctx, 'grenade', 0, p.x, p.y - h * lift, p.t * 9, 0.09 + h * 0.05);
    else drawSprite(ctx, p.spr || 'shell', 0, p.x, p.y - h * lift, a + Math.PI / 2 + (0.5 - p.t / p.T) * -1.2 * Math.sign(Math.cos(a)), (p.kind === 'bomb' ? 0.2 : 0.14) * (1 + h * 0.8));
  }
  // brouillard de guerre
  if (!G.reveal) {
    const f = R.fctx; f.globalCompositeOperation = 'source-over'; f.clearRect(0, 0, R.fog.width, R.fog.height); f.fillStyle = 'rgba(6,10,8,0.6)'; f.fillRect(0, 0, R.fog.width, R.fog.height);
    f.globalCompositeOperation = 'destination-out';
    for (const u of G.units) {
      if (u.dead || u.down || u.team !== G.view || !u.def.vision) continue;
      const x = u.x * FOG_S, y = u.y * FOG_S, r = u.def.vision * FOG_S * 1.08;
      const gr = f.createRadialGradient(x, y, r * 0.55, x, y, r); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      f.fillStyle = gr; f.beginPath(); f.arc(x, y, r, 0, TAU); f.fill();
    }
    ctx.imageSmoothingEnabled = true; if (gx1 > gx0 && gy1 > gy0) ctx.drawImage(R.fog, gx0 * FOG_S, gy0 * FOG_S, (gx1 - gx0) * FOG_S, (gy1 - gy0) * FOG_S, gx0, gy0, gx1 - gx0, gy1 - gy0);   // seulement la partie visible
  }
  // ---- lisibilité tactique (WT.UI.01)
  const selInf = !G.observer && G.sel.some(u => u.team === G.view && u.kind === 'inf' && !u.dead);
  const uiThreat = (x, y) => { let b = null, bd = 520; for (const e of G.units) { if (e.team === G.view || e.dead || e.down || e.kind === 'air' || !visibleTo(e, G.view)) continue; const d = dist(x, y, e.x, e.y); if (d < bd) { bd = d; b = e; } } return b || G.teams[G.view].front; };
  const covCol = c => c >= 0.55 ? '95,224,90' : c >= 0.3 ? '240,194,58' : '232,84,70';
  // abris autour du curseur : un petit arc du côté protégé, vert ou jaune selon la qualité
  if (selInf && UI.hoverW && UI.mouse.in && !UI.mode && !R.box && !R.preview) {
    const w = UI.hoverW, th = uiThreat(w.x, w.y), c0x = Math.floor(w.x / CELL), c0y = Math.floor(w.y / CELL);
    for (let yy = c0y - 4; yy <= c0y + 4; yy++) for (let xx = c0x - 4; xx <= c0x + 4; xx++) { if (!inb(xx, yy)) continue; const i = xx + yy * GW; if (World.block[i]) continue; const x = cellX(i), y = cellY(i), d = dist(x, y, w.x, w.y); if (d > 100) continue;
      const c = Math.max(cellCover(i, th.x, th.y, G.view), World.zone[i]); if (c < 0.3) continue; const a = Math.atan2(th.y - y, th.x - x);
      ctx.strokeStyle = `rgba(${covCol(c)},${0.85 * (1 - d / 130)})`; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(x, y, 8, a - 0.9, a + 0.9); ctx.stroke(); }
  }
  // aperçu de placement : une silhouette par unité, cerclée selon l'abri qu'elle trouverait là, et la direction de la formation
  if (R.preview && R.preview.slots.length) {
    const P = R.preview, th = uiThreat(P.x, P.y);
    for (const s of P.slots) { const u = s.u, i = cellIdx(s.x, s.y), bad = i < 0 || World.block[i] || (u.kind !== 'inf' && World.trench[i]);
      if (u.kind === 'inf') { const c = bad ? 0 : Math.max(cellCover(i, th.x, th.y, G.view), World.zone[i]);
        ctx.fillStyle = 'rgba(255,255,255,0.20)'; ctx.beginPath(); ctx.arc(s.x, s.y, 6, 0, TAU); ctx.fill(); ctx.strokeStyle = bad ? 'rgba(160,160,160,0.7)' : `rgba(${covCol(c)},0.95)`; ctx.lineWidth = 2; ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(s.x + Math.cos(P.a) * 6, s.y + Math.sin(P.a) * 6); ctx.lineTo(s.x + Math.cos(P.a) * 11, s.y + Math.sin(P.a) * 11); ctx.stroke();
      } else { ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(P.a); const L = Math.min(u.r, 30); ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.strokeStyle = bad ? 'rgba(160,160,160,0.7)' : 'rgba(255,255,255,0.8)'; ctx.lineWidth = 2; ctx.fillRect(-L, -L * 0.6, L * 2, L * 1.2); ctx.strokeRect(-L, -L * 0.6, L * 2, L * 1.2); ctx.beginPath(); ctx.moveTo(L, 0); ctx.lineTo(L + 9, 0); ctx.stroke(); ctx.restore(); }
    }
    if (P.turn) { const ax = P.x + Math.cos(P.a) * 46, ay = P.y + Math.sin(P.a) * 46; ctx.strokeStyle = 'rgba(255,214,102,0.95)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(P.x, P.y); ctx.lineTo(ax, ay); ctx.stroke();
      ctx.fillStyle = 'rgba(255,214,102,0.95)'; ctx.beginPath(); ctx.moveTo(ax + Math.cos(P.a) * 12, ay + Math.sin(P.a) * 12); ctx.lineTo(ax + Math.cos(P.a + 2.5) * 9, ay + Math.sin(P.a + 2.5) * 9); ctx.lineTo(ax + Math.cos(P.a - 2.5) * 9, ay + Math.sin(P.a - 2.5) * 9); ctx.closePath(); ctx.fill(); }
  }
  // liaison opérateur ↔ drones : un pointillé bleu quand l'un des deux est sélectionné
  for (const u of G.sel) { if (u.dead || u.team !== G.view) continue; const ls = u.op && !u.op.dead ? [[u.op, u]] : u.type === 'droneop' ? G.units.filter(x => !x.dead && x.op === u).map(x => [u, x]) : [];
    for (const [a, b] of ls) { ctx.strokeStyle = 'rgba(110,190,255,0.7)'; ctx.lineWidth = 1.2; ctx.setLineDash([3, 5]); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); ctx.setLineDash([]); ctx.strokeStyle = 'rgba(110,190,255,0.9)'; ctx.beginPath(); ctx.arc(a.x, a.y, a.r + 5, 0, TAU); ctx.stroke(); } }
  // missions de ravitaillement : un pointillé vert du camion vers l'unité servie, quand l'un des deux est sélectionné
  if (!G.observer) for (const u of G.sel) { if (u.dead || u.down || u.team !== G.view || u.kind !== 'inf' || u.inV || u.inB) continue; const th = threatPoint(u), a = Math.atan2(th.y - u.y, th.x - u.x), c = u.inCover || 0;   // arc du côté de la menace : vert abrité, orange abri léger, rouge à découvert
    ctx.strokeStyle = c >= 0.55 ? 'rgba(125,255,138,0.95)' : c >= 0.3 ? 'rgba(255,194,71,0.95)' : 'rgba(255,106,90,0.9)'; ctx.lineWidth = c >= 0.3 ? 3 : 1.6; ctx.beginPath(); ctx.arc(u.x, u.y, (u.r || 8) + 9, a - 0.6, a + 0.6); ctx.stroke();
    const ci = cellIdx(u.x, u.y); if (ci >= 0 && World.conceal[ci]) { ctx.strokeStyle = 'rgba(208,139,255,0.9)'; ctx.lineWidth = 1.4; ctx.setLineDash([2, 4]); ctx.beginPath(); ctx.arc(u.x, u.y, (u.r || 8) + 13, 0, TAU); ctx.stroke(); ctx.setLineDash([]); } }   // cercle pointillé violet : dissimulé, pas protégé
  if (!G.observer) { const zf = G.cam.z, done = new Set();   // soutien : trait vers le groupe appuyé si l'on voit d'assez près, simple pastille sinon
    for (const u of G.units) { const a = u.support; if (!a || u.dead || a.dead || u.team !== G.view) continue; const sel = G.sel.includes(u) || G.sel.includes(a) || (a.sq && a.sq.members.some(m => G.sel.includes(m))); const g = supGroup(a);
      if (sel && zf >= 0.55) { ctx.strokeStyle = 'rgba(110,190,255,0.9)'; ctx.lineWidth = 1.6; ctx.setLineDash([3, 5]); ctx.beginPath(); ctx.moveTo(u.x, u.y); ctx.lineTo(g.x, g.y); ctx.stroke(); ctx.setLineDash([]); if (!done.has(a.sq || a)) { done.add(a.sq || a); ctx.beginPath(); ctx.arc(g.x, g.y, g.r + 8, 0, TAU); ctx.stroke(); } }
      else if (inView(u.x, u.y, 20)) { ctx.fillStyle = 'rgba(110,190,255,0.95)'; ctx.beginPath(); ctx.arc(u.x - (u.r || 8) - 2, u.y - (u.r || 8) - 2, 2.6 / Math.max(0.5, zf), 0, TAU); ctx.fill(); } } }
  if (World.snow && !EnvFx.low) { ctx.fillStyle = 'rgba(244,247,250,0.4)'; for (const u of G.units) { if (u.dead || u.kind !== 'veh' || u.moving || u.inV || !inView(u.x, u.y, 60) || !shown(u)) continue; ctx.beginPath(); ctx.ellipse(u.x, u.y, (u.r || 16) * 0.7, (u.r || 16) * 0.42, u.ang || 0, 0, TAU); ctx.fill(); } }   // la neige se pose sur les véhicules à l'arrêt
  if (!G.observer && G.cam.z >= 0.5) for (const u of G.sel) { if (u.dead || !u.watch || u.team !== G.view) continue; const a = Math.atan2(u.watch.y - u.y, u.watch.x - u.x);   // secteur de surveillance : un éventail vers le point désigné
    ctx.fillStyle = 'rgba(255,233,168,0.10)'; ctx.strokeStyle = 'rgba(255,233,168,0.55)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(u.x, u.y); ctx.arc(u.x, u.y, 95, a - 0.5, a + 0.5); ctx.closePath(); ctx.fill(); ctx.stroke(); }
  if (UI.coverView && !G.observer && G.cam.z >= 0.55) { const us = G.sel.filter(u => !u.dead && u.kind === 'inf' && u.team === G.view); if (us.length) { let cx = 0, cy = 0; for (const u of us) { cx += u.x; cy += u.y; } cx /= us.length; cy /= us.length; const th = threatPoint(us[0]), R0 = 9;   // abris proches : vert libre, bleu occupé ou réservé
      for (let yy = -R0; yy <= R0; yy++) for (let xx = -R0; xx <= R0; xx++) { const i = cellIdx(cx + xx * CELL, cy + yy * CELL); if (i < 0 || World.block[i]) continue; const v = Math.max(cellCover(i, th.x, th.y, G.view), World.zone[i]); if (v < 0.3) continue; const o = World.resv[i] ? G.byId.get(World.resv[i]) : null, taken = o && !o.dead && !o.down && o.coverCell === i;
        ctx.fillStyle = taken ? 'rgba(110,190,255,0.75)' : v >= 0.55 ? 'rgba(125,255,138,0.7)' : 'rgba(255,194,71,0.65)'; ctx.fillRect(cellX(i) - 4, cellY(i) - 4, 8, 8); } } }
  if (G.deploy && G.deploy.mode === 'manual') { ctx.fillStyle = 'rgba(8,10,6,0.42)'; const st = 96; for (let y = 0; y < WORLD_H; y += st) for (let x = 0; x < WORLD_W; x += st) if (!deployZoneOk(G.deploy.side, x + st / 2, y + st / 2)) ctx.fillRect(x, y, st + 1, st + 1); }   // zone interdite au déploiement
  if (!G.observer) for (const e of G.units) { if (e.dead || !e.down || e.team !== G.view || e.inTent) continue; const c = medTriage(e); ctx.fillStyle = MED.cols[c]; ctx.fillRect(e.x - 1.5, e.y - 15, 3, 9); ctx.fillRect(e.x - 4.5, e.y - 12, 9, 3); }   // triage : croix rouge urgent, orange grave, verte stabilisé
  if (!G.observer && G.coord) for (const p of G.coord) { if (p.team !== G.view) continue; ctx.lineWidth = 1.5; ctx.setLineDash([4, 6]);   // plan coordonné : points de rassemblement et objectif
    for (const g of p.groups) { const us = coordLive(p, g); if (!us.length) continue; const m = coordMid(us), rx = p.phase === 'rally' ? g.rx : g.gx, ry = p.phase === 'rally' ? g.ry : g.gy; ctx.strokeStyle = 'rgba(255,214,110,0.8)'; ctx.beginPath(); ctx.moveTo(m.x, m.y); ctx.lineTo(rx, ry); if (p.phase === 'rally') ctx.lineTo(g.tx, g.ty); ctx.stroke(); ctx.beginPath(); ctx.arc(rx, ry, 9, 0, TAU); ctx.stroke(); }
    ctx.setLineDash([]); ctx.strokeStyle = 'rgba(255,120,90,0.9)'; ctx.beginPath(); ctx.arc(p.x, p.y, 16, 0, TAU); ctx.moveTo(p.x - 22, p.y); ctx.lineTo(p.x + 22, p.y); ctx.moveTo(p.x, p.y - 22); ctx.lineTo(p.x, p.y + 22); ctx.stroke(); }
  if (!G.observer && G.oq) for (const c of G.oq) { const us = oqUnits(c); if (!us.length || us[0].team !== G.view || !us.some(u => G.sel.includes(u))) continue;   // file d'ordres du groupe sélectionné : étapes numérotées
    let x = 0, y = 0; for (const u of us) { x += u.x; y += u.y; } x /= us.length; y /= us.length; ctx.strokeStyle = c.loop ? 'rgba(255,194,71,0.85)' : 'rgba(140,200,255,0.85)'; ctx.fillStyle = ctx.strokeStyle; ctx.lineWidth = 1.5; ctx.setLineDash([8, 6]); ctx.beginPath(); ctx.moveTo(x, y); const i0 = Math.max(0, c.i);
    for (let k = i0; k < c.pts.length; k++) ctx.lineTo(c.pts[k].x, c.pts[k].y); if (c.loop) for (let k = 0; k <= i0 && k < c.pts.length; k++) ctx.lineTo(c.pts[k].x, c.pts[k].y); ctx.stroke(); ctx.setLineDash([]);
    ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; for (let k = 0; k < c.pts.length; k++) { const p = c.pts[k]; ctx.globalAlpha = k < i0 ? 0.4 : 1; ctx.beginPath(); ctx.arc(p.x, p.y, 9, 0, TAU); ctx.fill(); ctx.fillStyle = '#10140e'; ctx.fillText(p.unload ? '▼' : String(k + 1), p.x, p.y + 0.5); ctx.fillStyle = ctx.strokeStyle; } ctx.globalAlpha = 1; }
  if (!G.observer) for (const u of G.units) { if (u.dead || u.down || u.team !== G.view || u.kind !== 'inf' || u.inV || u.inB || !u.cond) continue;   // état des hommes : anneau si le filtre est actif, simple point sinon quand ça va mal
    const col = COND_COL[u.cond]; if (UI.condView) { ctx.lineWidth = 2.2; ctx.strokeStyle = col; ctx.beginPath(); ctx.arc(u.x, u.y, (u.r || 8) + 5, 0, TAU); ctx.stroke(); } else if (u.cond !== 'vigilant' && u.cond !== 'engage' && u.cond !== 'recup') { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(u.x + (u.r || 8) + 2, u.y - (u.r || 8) - 2, 2.6, 0, TAU); ctx.fill(); } }
  if (UI.logView && !G.observer) for (const u of G.units) { if (u.dead || u.down || u.team !== G.view || u.inV) continue;   // filtre logistique : anneau rouge = pénurie ou panne, orange = à surveiller, vert = camion
    const nd = u.def.supply ? null : logNeed(u); if (!nd && !u.def.supply) continue; ctx.lineWidth = 2.4; ctx.strokeStyle = u.def.supply ? 'rgba(140,230,130,0.95)' : nd.p >= 100 ? 'rgba(255,90,70,0.95)' : 'rgba(255,190,70,0.9)'; ctx.beginPath(); ctx.arc(u.x, u.y, (u.r || 8) + 7, 0, TAU); ctx.stroke(); }
  for (const u of G.units) { if (u.dead || u.team !== G.view || !u.job) continue; const p = logPoint(u.job); if (!p) continue; const ts = logTargets(u.job); if (!UI.logView && !G.sel.includes(u) && !ts.some(t => G.sel.includes(t))) continue;
    ctx.strokeStyle = u.jobSt === 'danger' ? 'rgba(255,120,90,0.8)' : 'rgba(140,230,130,0.8)'; ctx.lineWidth = 1.4; ctx.setLineDash([6, 5]); ctx.beginPath(); ctx.moveTo(u.x, u.y); ctx.lineTo(p.x, p.y); ctx.stroke(); ctx.setLineDash([]); ctx.beginPath(); ctx.arc(p.x, p.y, 16, 0, TAU); ctx.stroke(); }
  // direction de tir des unités sélectionnées : un trait fin vers la cible, indépendant de l'orientation de la caisse
  for (const u of G.sel) { const t = u.target; if (u.dead || u.inV || !t || t.dead || u.team !== G.view || !visibleTo(t, G.view)) continue;
    ctx.strokeStyle = 'rgba(255,120,90,0.55)'; ctx.lineWidth = 1.2; ctx.setLineDash([5, 6]); ctx.beginPath(); ctx.moveTo(u.x, u.y); ctx.lineTo(t.x, t.y); ctx.stroke(); ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(255,120,90,0.9)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(t.x, t.y, Math.min(t.r, 22) + 5, 0, TAU); ctx.stroke(); }
  // interface dans le monde
  for (const u of vis) { if (u.def.strike || u.def.mine || u.inB) continue; drawBars(ctx, u, selSet.has(u)); }
  // bâtiments occupés : un pion par occupant sur le toit, contour vert si sélectionnés
  for (let i = 1; i < obs.length; i++) {
    const o = obs[i]; if (!o || o.type !== 'building' || !o.garrison || !o.garrison.length || !inView(o.x, o.y, 140)) continue;
    const g = o.garrison.filter(m => !m.dead && m.inB === o); if (!g.length || !(g[0].team === G.view || G.reveal || g.some(m => G.time - m.seenAt[G.view] < 0.7))) continue;
    const x = o.bx * CELL, y = o.by * CELL, w = o.bw * CELL, h = o.bh * CELL;
    if (g.some(m => selSet.has(m))) { ctx.strokeStyle = '#7dff8a'; ctx.lineWidth = 2; ctx.setLineDash([7, 5]); ctx.strokeRect(x - 3, y - 3, w + 6, h + (o.block ? 36 : 14) + 6); ctx.setLineDash([]); }
    g.forEach((m, k) => { const px = x + 5 + (k % 7) * 9, py = y + 5 + Math.floor(k / 7) * 9; ctx.fillStyle = INK; ctx.fillRect(px - 1, py - 1, 8, 8); ctx.fillStyle = TEAM_COLORS[m.team]; ctx.fillRect(px, py, 6, 6); if (m.hp < m.maxHp * 0.5) { ctx.fillStyle = '#f04a3a'; ctx.fillRect(px, py + 4, 6, 2); } });
  }
  // fanions d'escouade, portés par le premier membre valide
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const q of G.squads) {
    if (q.members.length < 2) continue; let L = null;
    for (const m of q.members) if (!m.dead && !m.down && shown(m)) { L = m; break; }
    if (!L || !inView(L.x, L.y, 40)) continue;
    const on = q.team === G.view && q.members.every(m => m.dead || selSet.has(m)), x = L.x - 14, y = L.y - Math.min(L.r, 36) - 25;
    ctx.fillStyle = INK; ctx.fillRect(x - 1, y - 1, 2, 19);
    ctx.fillStyle = TEAM_COLORS[q.team]; ctx.beginPath(); ctx.moveTo(x + 1, y); ctx.lineTo(x + 15, y + 1.5); ctx.lineTo(x + 15, y + 10.5); ctx.lineTo(x + 1, y + 12); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = on ? '#fff' : INK; ctx.lineWidth = on ? 1.6 : 1; ctx.stroke();
    ctx.fillStyle = '#0e110d'; ctx.font = 'bold 9.5px sans-serif'; ctx.fillText(q.name[0], x + 8, y + 6.5);
  }
  // zones sécurisées des unités sélectionnées
  if (G.sel.length) {
    const seen = new Set();
    for (const u of G.sel) { const s = u.secure || (u.sq && u.sq.secure); if (!s || u.team !== G.view) continue; const k = Math.round(s.x) + '|' + Math.round(s.y); if (seen.has(k)) continue; seen.add(k);
      ctx.fillStyle = 'rgba(255,194,71,0.06)'; ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(255,194,71,0.75)'; ctx.lineWidth = 2; ctx.setLineDash([10, 8]); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(255,194,71,0.9)'; ctx.font = 'bold 11px sans-serif'; ctx.fillText('ZONE SÉCURISÉE', s.x, s.y - s.r - 9); }
  }
  // tracé de tranchée en cours
  const tr = R.trench;
  if (tr && tr.cells.length) {
    for (const i of tr.cells) { const ok = tr.ok.has(i); ctx.fillStyle = ok ? (tr.afford ? 'rgba(110,255,130,0.3)' : 'rgba(255,194,71,0.3)') : 'rgba(255,80,60,0.35)'; ctx.fillRect(cellX(i) - 11, cellY(i) - 11, 22, 22); ctx.strokeStyle = ok ? (tr.afford ? '#7dff8a' : '#ffc247') : '#ff5546'; ctx.lineWidth = 1.2; ctx.strokeRect(cellX(i) - 11, cellY(i) - 11, 22, 22); }
    const l = tr.cells[tr.cells.length - 1]; ctx.font = 'bold 13px sans-serif'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.75)'; const txt = tr.ok.size + ' cases · ' + tr.cost;
    ctx.strokeText(txt, cellX(l), cellY(l) - 22); ctx.fillStyle = tr.afford ? '#7dff8a' : '#ffc247'; ctx.fillText(txt, cellX(l), cellY(l) - 22);
  }
  for (const f of G.fx) if (f.name === 'text') { ctx.globalAlpha = 1 - f.t / f.life; ctx.fillStyle = f.color || '#fff'; ctx.font = 'bold 16px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(f.text, f.x, f.y - f.t * 22); ctx.globalAlpha = 1; }
  // ordres des unités sélectionnées
  if (G.sel.length && G.sel.length <= 40) {
    ctx.lineWidth = 1; ctx.setLineDash([4, 5]);
    for (const u of G.sel) {
      const o = u.order; if (!o || u.team !== G.view) continue;
      let tx, ty; if (o.type === 'attack' || o.type === 'build') { const t = o.target || o.site; if (!t || t.dead) continue; tx = t.x; ty = t.y; } else { tx = o.x; ty = o.y; }
      ctx.strokeStyle = o.type === 'attack' ? 'rgba(255,90,70,0.6)' : o.type === 'amove' ? 'rgba(255,170,60,0.55)' : 'rgba(125,255,138,0.45)';
      ctx.beginPath(); ctx.moveTo(u.x, u.y); ctx.lineTo(tx, ty); ctx.stroke();
    }
    ctx.setLineDash([]);
    for (const u of G.sel) if (u.rally) { ctx.strokeStyle = '#7dff8a'; ctx.setLineDash([4, 5]); ctx.beginPath(); ctx.moveTo(u.x, u.y); ctx.lineTo(u.rally.x, u.rally.y); ctx.stroke(); ctx.setLineDash([]); drawSprite(ctx, 'selection', 0, u.rally.x, u.rally.y, 0, 0.3); }
  }
  for (const m of R.markers) { const k = m.t / 0.5; if (m.kind === 'attack') drawSprite(ctx, 'target', 0, m.x, m.y, 0, 0.32 - k * 0.1, 1 - k); else { ctx.strokeStyle = m.kind === 'amove' ? '#ffb347' : '#7dff8a'; ctx.globalAlpha = 1 - k; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(m.x, m.y, 5 + k * 16, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1; } }
  // fantôme de construction
  const gh = R.ghost;
  if (gh) {
    const d = UNITS[gh.type], w = Math.max(1, gh.rot ? d.fh : d.fw) * CELL, h = Math.max(1, gh.rot ? d.fw : d.fh) * CELL;
    ctx.fillStyle = gh.ok ? 'rgba(110,255,130,0.25)' : 'rgba(255,80,60,0.3)'; ctx.strokeStyle = gh.ok ? '#7dff8a' : '#ff5546'; ctx.lineWidth = 2;
    ctx.fillRect(gh.x - w / 2, gh.y - h / 2, w, h); ctx.strokeRect(gh.x - w / 2, gh.y - h / 2, w, h);
    if (d.sprite) drawSprite(ctx, d.sprite, G.view, gh.x, gh.y, d.prod && !d.hq && gh.rot ? Math.PI / 2 : 0, d.scale, 0.65);
    const w0 = d.weapons[0] && WEAPONS[d.weapons[0]]; if (w0) { ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.setLineDash([6, 6]); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(gh.x, gh.y, w0.range, 0, TAU); ctx.stroke(); ctx.setLineDash([]); }
  }
  if (R.strikeAim) { drawSprite(ctx, 'target', 0, R.strikeAim.x, R.strikeAim.y, 0, 0.5, 0.9); ctx.strokeStyle = 'rgba(255,80,60,0.6)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(R.strikeAim.x, R.strikeAim.y, 120, 0, TAU); ctx.stroke(); }
  // rectangle de sélection (écran)
  ctx.setTransform(R.dpr, 0, 0, R.dpr, 0, 0);
  if (R.box) { const b = R.box; ctx.fillStyle = 'rgba(125,255,138,0.1)'; ctx.strokeStyle = '#7dff8a'; ctx.lineWidth = 1; ctx.fillRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0); ctx.strokeRect(b.x0 + 0.5, b.y0 + 0.5, b.x1 - b.x0, b.y1 - b.y0); }
}

function drawMini(dt) {
  const m = R.mctx, W = R.mini.width, H = R.mini.height, sx = W / WORLD_W, sy = H / WORLD_H;
  R.miniT -= dt;
  if (R.miniT <= 0) {
    R.miniT = 10; const b = R.miniBg.getContext('2d'); b.drawImage(World.ground, 0, 0, W, H);
    b.fillStyle = 'rgba(40,36,30,0.9)'; const obs = World.obstacles;
    for (let i = 1; i < obs.length; i++) { const o = obs[i]; if (!o) continue; if (o.type === 'building') b.fillRect(o.bx * CELL * sx, o.by * CELL * sy, o.bw * CELL * sx, o.bh * CELL * sy); else if (o.type === 'tree') { b.fillStyle = 'rgba(35,70,32,0.9)'; b.fillRect(o.x * sx - 1.5, o.y * sy - 1.5, 3, 3); b.fillStyle = 'rgba(40,36,30,0.9)'; } }
  }
  m.drawImage(R.miniBg, 0, 0);
  m.fillStyle = 'rgba(6,10,8,0.35)'; m.fillRect(0, 0, W, H);
  if (G.alert && G.time - G.alert.t < 5) { const k = (G.time - G.alert.t) % 1; m.strokeStyle = 'rgba(255,90,70,' + (1 - k) + ')'; m.lineWidth = 2; m.beginPath(); m.arc(G.alert.x * sx, G.alert.y * sy, 4 + k * 12, 0, TAU); m.stroke(); }   // alerte : on nous tire dessus ici
  for (const p of G.points) { m.fillStyle = (p.owner >= 0 ? TEAM_COLORS[p.owner] : '#e8e4d0'); m.beginPath(); m.arc(p.x * sx, p.y * sy, 5, 0, TAU); m.fill(); m.strokeStyle = '#111'; m.lineWidth = 1; m.stroke(); }
  for (const u of G.units) {
    if (u.dead || u.def.mine && u.team !== G.view || !shown(u) || u.def.strike) continue;
    m.fillStyle = u.down ? '#fff' : TEAM_COLORS[u.team]; const s = u.kind === 'struct' ? (u.def.hq ? 7 : 4) : u.kind === 'inf' ? 2.2 : 3.4;
    m.fillRect(u.x * sx - s / 2, u.y * sy - s / 2, s, s);
  }
  const T = G.teams[G.view]; if (T && G.time - T.hitT < 3 && T.hitAt && Math.sin(G.time * 12) > 0) { m.strokeStyle = '#fff'; m.lineWidth = 1.5; m.beginPath(); m.arc(T.hitAt.x * sx, T.hitAt.y * sy, 7, 0, TAU); m.stroke(); }
  const c = G.cam, w = R.w / c.z * sx, h = R.h / c.z * sy; m.strokeStyle = '#fff'; m.lineWidth = 1; m.strokeRect(c.x * sx - w / 2 + 0.5, c.y * sy - h / 2 + 0.5, w, h);
}

// ---------- Particules ----------
const PUFF = {}, PUFF_RGB = { dust: '178,154,114', smokeD: '48,46,44', smokeL: '150,150,146', fire: '255,160,50', blood: '150,22,22' };
function puffTex(col) {
  if (PUFF[col]) return PUFF[col];
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), rgb = PUFF_RGB[col] || PUFF_RGB.dust;
  const gr = g.createRadialGradient(32, 32, 2, 32, 32, 31); gr.addColorStop(0, `rgba(${rgb},1)`); gr.addColorStop(0.55, `rgba(${rgb},0.72)`); gr.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return PUFF[col] = c;
}
function drawParts(ctx, high, inView) {
  const ps = G.parts; if (!ps.length) return;
  for (let i = 0; i < ps.length; i++) {
    const p = ps[i]; if (p.high !== high || p.t < 0 || !inView(p.x, p.y, 60)) continue; if (PERF.q < 1 && p.rot > PERF.q * TAU) continue;   // machine à la peine : on dessine moins d'effets, toujours les mêmes
    const k = p.t / p.life;
    if (p.kind === 'puff') {
      const s = Math.max(1, p.size); ctx.globalAlpha = p.a * (k < 0.15 ? k / 0.15 : 1 - (k - 0.15) / 0.85);
      if (p.add) ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(puffTex(p.col), p.x - s, p.y - s, s * 2, s * 2);
      if (p.add) ctx.globalCompositeOperation = 'source-over';
    } else if (p.kind === 'chunk') {
      const s = p.size * (k > 0.7 ? (1 - k) / 0.3 : 1), h = Math.sin(Math.min(1, k * 1.4) * Math.PI) * 7;   // petit saut : l'éclat retombe
      ctx.globalAlpha = 1; ctx.save(); ctx.translate(p.x, p.y - h); ctx.rotate(p.rot); ctx.fillStyle = '#1b1a17'; ctx.fillRect(-s - 0.8, -s * 0.7 - 0.8, s * 2 + 1.6, s * 1.4 + 1.6); ctx.fillStyle = p.col; ctx.fillRect(-s, -s * 0.7, s * 2, s * 1.4); ctx.restore();
    } else {   // étincelle
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 1 - k; ctx.strokeStyle = k < 0.4 ? '#fff3c4' : '#ffb347'; ctx.lineWidth = p.size; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.045, p.y - p.vy * 0.045); ctx.stroke(); ctx.globalCompositeOperation = 'source-over';
    }
  }
  ctx.globalAlpha = 1;
}

// habillage météo et nuit, par-dessus la scène
const drawScene = draw; draw = function () { drawScene(); if (typeof document !== 'undefined') { envNight(); envOverlay(); } };
