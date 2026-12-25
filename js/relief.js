'use strict';
// WT.06.RELIEF — altitude du terrain. Lot isolé : sans relief (World.relief faux), tout le reste du moteur se comporte comme avant.
//  World.elev  : altitude par case, en mètres ;
//  World.steep vaut 1 pour un talus (infranchissable aux véhicules) et 2 pour un à-pic (infranchissable à tous).
// Le relief coupe les lignes de vue et de tir, abrite derrière une crête, étend l'observation depuis les hauteurs,
// ralentit et fatigue en montée, et entre dans le calcul des trajets.
World.elev = new Float32Array(NCELL); World.steep = new Uint8Array(NCELL); World.relief = false;
const RELIEF = { eye: 2, bld: 3, vehStep: 5, cliffStep: 9, crest: 0.9, crestCover: 0.5, seeK: 0.02, seeMax: 0.3, upInf: 0.5, upVeh: 0.8, fat: 1.2, rangeK: 0.01, blast: 0.45, arcHigh: 0.45, arcLow: 0.14 };
function reliefReset() { World.elev.fill(0); World.steep.fill(0); World.relief = false; World.elevMax = 0; }
// Altitude en un point, interpolée entre les centres de cases
function elevAt(x, y) {
  const fx = clamp(x / CELL - 0.5, 0, GW - 1.001), fy = clamp(y / CELL - 0.5, 0, GH - 1.001), x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0, E = World.elev, i = x0 + y0 * GW;
  return (E[i] * (1 - tx) + E[i + 1] * tx) * (1 - ty) + (E[i + GW] * (1 - tx) + E[i + GW + 1] * tx) * ty;
}
// Ligne de vue par-dessus le terrain : coupée si le sol dépasse la droite œil-à-œil ; rasante près de la cible, elle vaut un abri (défilement de crête).
function reliefRay(sx, sy, tx, ty, d, upA, upB) {
  const h0 = elevAt(sx, sy) + RELIEF.eye + (upA ? RELIEF.bld : 0), h1 = elevAt(tx, ty) + RELIEF.eye + (upB ? RELIEF.bld : 0), n = Math.ceil(d / 12), dx = tx - sx, dy = ty - sy;
  for (let s = 1; s < n; s++) { const t = s / n, ds = d * t, dt = d - ds; if (ds < 14 || dt < 10) continue; const x = sx + dx * t, y = sy + dy * t, clr = h0 + (h1 - h0) * t - elevAt(x, y);
    if (clr < 0) { RAY.blocked = true; RAY.hx = x; RAY.hy = y; RAY.hill = true; return; }
    if (dt < 80 && clr < RELIEF.crest && RAY.cover < RELIEF.crestCover) { RAY.cover = RELIEF.crestCover; RAY.hx = x; RAY.hy = y; } }
}
// Tir courbe : flèche = arc × distance (mortier 0,45, canon 0,14). Renvoie la fraction du trajet où le sol dépasse la trajectoire, 1 si elle passe.
function reliefArc(sx, sy, tx, ty, arc) {
  const d = Math.hypot(tx - sx, ty - sy); if (d < 40) return 1; const H = Math.max(14, d * arc), h0 = elevAt(sx, sy) + RELIEF.eye, h1 = elevAt(tx, ty), n = Math.ceil(d / 14);
  for (let s = 1; s < n; s++) { const t = s / n; if (t * d < 20) continue; if (elevAt(sx + (tx - sx) * t, sy + (ty - sy) * t) > h0 + (h1 - h0) * t + 4 * H * t * (1 - t) + 0.3) return t; }
  return 1;
}
// Pente dans la direction de marche, en mètres par case (positive en montée)
function gradeAt(x, y, dx, dy) { return (elevAt(x + dx * 14, y + dy * 14) - elevAt(x, y)) * CELL / 14; }
function reliefSteep() {
  const E = World.elev, S = World.steep; S.fill(0); let mx = 0;
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) { const i = x + y * GW; let d = 0; if (E[i] > mx) mx = E[i];
    if (x > 0) d = Math.max(d, Math.abs(E[i] - E[i - 1])); if (x < GW - 1) d = Math.max(d, Math.abs(E[i] - E[i + 1])); if (y > 0) d = Math.max(d, Math.abs(E[i] - E[i - GW])); if (y < GH - 1) d = Math.max(d, Math.abs(E[i] - E[i + GW]));
    S[i] = World.keep[i] ? 0 : d > RELIEF.cliffStep ? 2 : d > RELIEF.vehStep ? 1 : 0; }
  World.elevMax = mx; World.navDirty = true;
}
function reliefReach(veh) {
  const P = World.hq.concat(World.pts), a = World.hq[0], s = nearestFree(a.cx, a.cy, veh); if (s < 0) return false;
  for (const p of P) { if (p === a) continue; const g = nearestFree(p.cx, p.cy, veh); if (g < 0) return false; const path = findPath(cellX(s), cellY(s), cellX(g), cellY(g), veh), e = path && path[path.length - 1]; if (!e || dist(e.x, e.y, cellX(g), cellY(g)) > CELL * 2.5) return false; }
  return true;
}
// Collines, crêtes, vallées, fossés et talus sur la carte « rivière et ponts », symétriques d'est en ouest.
function genRelief(seed, free) {
  if (free) return genReliefFree(seed);
  const Rn = mulberry32((seed ^ 0x51ed) >>> 0), rr = (a, b) => a + Rn() * (b - a), E = World.elev, M = cx => GW - 1 - cx; reliefReset();
  const bumps = [], lines = [], scarps = [];
  for (let k = 0; k < 6; k++) bumps.push([rr(22, 68), rr(6, 94), rr(6, 11), 1, rr(10, 24)]);                // collines
  for (let k = 0; k < 2; k++) bumps.push([rr(28, 62), rr(14, 86), rr(4, 6), rr(2.2, 3.2), rr(12, 18)]);      // crêtes allongées du nord au sud
  for (let k = 0; k < 2; k++) bumps.push([rr(26, 66), rr(10, 90), rr(6, 9), 1, -rr(5, 8)]);                  // vallées
  for (let k = 0; k < 3; k++) { const x = rr(26, 66), y = rr(10, 90), a = rr(0, Math.PI), l = rr(8, 14); lines.push([x, y, x + Math.cos(a) * l, y + Math.sin(a) * l]); }   // fossés
  for (let k = 0; k < 3; k++) { const x = rr(28, 64), y = rr(12, 88), a = rr(-0.5, 0.5) + Math.PI / 2, l = rr(6, 12); scarps.push([x, y, Math.cos(a), Math.sin(a), l, k === 0 ? 12 : 7]); }   // talus : le premier est un à-pic
  const h = (cx, cy) => { let v = 0; for (const b of bumps) { const dx = (cx - b[0]) / b[2], dy = (cy - b[1]) / (b[2] * b[3]); v += b[4] * Math.exp(-(dx * dx + dy * dy) / 2); } return 28 * Math.tanh(v / 28); };
  const mask = (cx, cy) => { let m = clamp((Math.abs(cx - GW / 2) - 6) / 7, 0, 1); for (const q of World.hq) m = Math.min(m, clamp((Math.hypot(cx - q.cx, cy - q.cy) - 10) / 6, 0, 1)); return m; };
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) { const sx = x < GW / 2 ? x : M(x); E[x + y * GW] = h(sx, y) * mask(x, y); }
  const fine = scale => {
    for (let y = 0; y < GH; y++) for (let x = 0; x < GW / 2; x++) { const m = mask(x, y); let v = h(x, y) * scale;
      for (const s of scarps) { const px = x - s[0], py = y - s[1], al = px * s[2] + py * s[3], sd = px * -s[3] + py * s[2]; if (Math.abs(al) <= s[4] / 2 && sd >= 0 && sd < 6) v += s[5] * scale * (1 - sd / 6); }
      for (const l of lines) { const dx = l[2] - l[0], dy = l[3] - l[1], L2 = dx * dx + dy * dy, t = clamp(((x - l[0]) * dx + (y - l[1]) * dy) / L2, 0, 1); if (Math.hypot(x - l[0] - dx * t, y - l[1] - dy * t) < 0.75) v -= 1.2; }
      v *= m; E[x + y * GW] = v; E[M(x) + y * GW] = v; }
    reliefSteep();
  };
  World.relief = true; let ok = false;
  for (const sc of [1, 0.8, 0.6]) { fine(sc); if (reliefReach(true) && reliefReach(false)) { ok = true; break; } }
  if (!ok) { World.steep.fill(0); World.navDirty = true; }   // en dernier recours on garde les pentes et on retire les talus
}
// Relief d'une carte sans symétrie (aérodrome) : collines, crêtes et vallées partout, aplanies sur les cases réservées (piste, routes, bâtiments, bases).
function genReliefFree(seed) {
  const Rn = mulberry32((seed ^ 0x7a31) >>> 0), rr = (a, b) => a + Rn() * (b - a), E = World.elev; reliefReset();
  const bumps = [], scarps = [];
  // Le relief est symétrique par demi-tour autour du centre, comme les deux bases : aucun camp n'a le terrain pour lui.
  for (let k = 0; k < 6; k++) bumps.push([rr(8, GW - 8), rr(6, GH - 6), rr(6, 11), 1, rr(9, 22)]);
  for (let k = 0; k < 2; k++) bumps.push([rr(16, GW - 16), rr(12, GH - 12), rr(4, 6), rr(2.2, 3.2), rr(10, 16)]);
  for (let k = 0; k < 2; k++) bumps.push([rr(16, GW - 16), rr(10, GH - 10), rr(6, 9), 1, -rr(4, 7)]);
  for (let k = 0; k < 3; k++) { const a = rr(0, Math.PI); scarps.push([rr(14, GW - 14), rr(10, GH - 10), Math.cos(a), Math.sin(a), rr(6, 11), k === 0 ? 12 : 7]); }
  for (const q of bumps.slice()) bumps.push([GW - 1 - q[0], GH - 1 - q[1], q[2], q[3], q[4]]);
  for (const q of scarps.slice()) scarps.push([GW - 1 - q[0], GH - 1 - q[1], -q[2], -q[3], q[4], q[5]]);
  if (typeof G !== 'undefined' && G.ablScarp) scarps.length = 0;   // diagnostic : relief sans talus
  let m = new Float32Array(NCELL); for (let i = 0; i < NCELL; i++) m[i] = World.keep[i] || World.block[i] && World.obstacles[World.block[i]] && World.obstacles[World.block[i]].type === 'building' ? 0 : 1;
  for (const q of World.hq) for (let dy = -12; dy <= 12; dy++) for (let dx = -12; dx <= 12; dx++) if (inb(q.cx + dx, q.cy + dy) && dx * dx + dy * dy < 144) m[q.cx + dx + (q.cy + dy) * GW] = 0;
  for (let pass = 0; pass < 5; pass++) { const n = new Float32Array(NCELL); for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) { let mn = 1, sum = 0, c = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (inb(x + dx, y + dy)) { const v = m[x + dx + (y + dy) * GW]; sum += v; c++; if (v < mn) mn = v; } n[x + y * GW] = Math.min(m[x + y * GW], (sum / c + mn) / 2); } m = n; }   // le plat s'étend en pente douce autour des cases réservées
  const h = (cx, cy) => { let v = 0; for (const b of bumps) { const dx = (cx - b[0]) / b[2], dy = (cy - b[1]) / (b[2] * b[3]); v += b[4] * Math.exp(-(dx * dx + dy * dy) / 2); } return 26 * Math.tanh(v / 26); };
  const fine = (scale, withScarps) => { for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) { let v = h(x, y) * scale; if (withScarps) for (const s of scarps) { const px = x - s[0], py = y - s[1], al = px * s[2] + py * s[3], sd = px * -s[3] + py * s[2]; if (Math.abs(al) <= s[4] / 2 && sd >= 0 && sd < 6) v += s[5] * scale * (1 - sd / 6); } const k = m[x + y * GW]; E[x + y * GW] = k < 0.999 && withScarps ? h(x, y) * scale * k : v * k; } reliefSteep(); };
  World.relief = true; let ok = false;
  for (const [sc, sp] of [[1, true], [0.8, true], [0.8, false], [0.6, false]]) { fine(sc, sp); if (reliefReach(true) && reliefReach(false)) { ok = true; break; } }
  if (!ok) { World.steep.fill(0); World.navDirty = true; }
}
// Estompage (lumière du nord-ouest), courbes de niveau tous les 4 m, hachures des talus
function paintRelief(g) {
  const E = World.elev, c = document.createElement('canvas'); c.width = GW; c.height = GH; const x2 = c.getContext('2d'), im = x2.createImageData(GW, GH), D = im.data;
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) { const i = x + y * GW, gx = E[Math.min(GW - 1, x + 1) + y * GW] - E[Math.max(0, x - 1) + y * GW], gy = E[x + Math.min(GH - 1, y + 1) * GW] - E[x + Math.max(0, y - 1) * GW], s = clamp((gx + gy) * 0.09, -1, 1), o = i * 4;
    const lit = s < 0; D[o] = D[o + 1] = D[o + 2] = lit ? 255 : 0; D[o + 3] = Math.round(Math.abs(s) * (lit ? 95 : 130) + (E[i] < -0.6 ? 40 : 0)); }
  x2.putImageData(im, 0, 0); g.save(); g.globalAlpha = 1; g.imageSmoothingEnabled = true; g.drawImage(c, 0, 0, GW, GH, 0, 0, WORLD_W, WORLD_H);
  g.strokeStyle = 'rgba(60,44,24,0.34)'; g.lineWidth = 1.5; g.beginPath();   // courbes de niveau lissées : croisements interpolés entre centres de cases
  let lo = 0; for (const v of E) if (v < lo) lo = v; const H = CELL / 2;
  for (let L = Math.ceil((lo + 0.5) / 4) * 4; L < World.elevMax; L += 4) for (let y = 0; y < GH - 1; y++) for (let x = 0; x < GW - 1; x++) {
    const i = x + y * GW, a = E[i], b = E[i + 1], c = E[i + GW + 1], d = E[i + GW]; if ((a < L) === (b < L) && (b < L) === (c < L) && (c < L) === (d < L)) continue;
    const X = x * CELL + H, Y = y * CELL + H, P = [];
    if ((a < L) !== (b < L)) P.push(X + (L - a) / (b - a) * CELL, Y); if ((b < L) !== (c < L)) P.push(X + CELL, Y + (L - b) / (c - b) * CELL);
    if ((d < L) !== (c < L)) P.push(X + (L - d) / (c - d) * CELL, Y + CELL); if ((a < L) !== (d < L)) P.push(X, Y + (L - a) / (d - a) * CELL);
    for (let k = 0; k + 3 < P.length; k += 4) { g.moveTo(P[k], P[k + 1]); g.lineTo(P[k + 2], P[k + 3]); } }
  g.stroke();
  for (let i = 0; i < NCELL; i++) { const s = World.steep[i]; if (!s) continue; const X = (i % GW) * CELL, Y = Math.floor(i / GW) * CELL; g.fillStyle = s === 2 ? 'rgba(40,30,20,0.55)' : 'rgba(70,52,30,0.3)'; g.fillRect(X, Y, CELL, CELL); g.strokeStyle = s === 2 ? 'rgba(20,14,8,0.8)' : 'rgba(40,28,14,0.55)'; g.lineWidth = 1.4; g.beginPath(); for (let k = 4; k < CELL; k += 7) { g.moveTo(X + k, Y + 2); g.lineTo(X + k - 3, Y + CELL - 2); } g.stroke(); }
  g.restore();
}
function reliefText(u) { return World.relief ? 'altitude ' + Math.round(elevAt(u.x, u.y)) + ' m' : ''; }
