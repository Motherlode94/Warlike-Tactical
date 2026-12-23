'use strict';
// ============================================================
//  Monde : grille, obstacles destructibles, couverts, chemins
// ============================================================
const NCELL = GW * GH;
const World = {
  block: new Uint16Array(NCELL),   // id d'obstacle par case (0 = libre)
  vblock: new Uint8Array(NCELL),   // case proche d'un obstacle (pénalité véhicules)
  zone: new Float32Array(NCELL),   // couvert de zone : cratère, tranchée, ruines, épave
  trench: new Uint8Array(NCELL),   // tranchée : infranchissable pour les véhicules
  resv: new Int32Array(NCELL),     // case de couvert réservée par une unité
  keep: new Uint8Array(NCELL),     // cases à laisser libres (routes, bases)
  obstacles: [null], navDirty: true, ground: null, gctx: null, roads: [], hq: [], pts: [], craters: 0,
};
const GS = 0.5; // résolution du sol pré-rendu
const cidx = (cx, cy) => cx + cy * GW;
const inb = (cx, cy) => cx >= 0 && cy >= 0 && cx < GW && cy < GH;
function cellIdx(x, y) { const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL); return (cx < 0 || cy < 0 || cx >= GW || cy >= GH) ? -1 : cx + cy * GW; }
const cellX = i => (i % GW) * CELL + CELL / 2, cellY = i => Math.floor(i / GW) * CELL + CELL / 2;

const OBS_HP = { wall: 260, sandbag: 170, hedge: 60, tree: 150, rock: Infinity, crate: 80 };
function addObs(type, cells, o) {
  const ob = Object.assign({ id: World.obstacles.length, type, cells, low: type !== 'building', hp: OBS_HP[type] || 400,
    cover: COVER_VAL[type] || 0.5, seed: Math.random() }, o || {});
  ob.maxHp = ob.hp;
  let sx = 0, sy = 0; for (const i of cells) { World.block[i] = ob.id; sx += cellX(i); sy += cellY(i); }
  ob.x = sx / cells.length; ob.y = sy / cells.length;
  World.obstacles.push(ob); World.navDirty = true; return ob;
}
function removeObs(ob, rubble) {
  if (!ob || ob.gone) return; ob.gone = true;
  for (const i of ob.cells) if (World.block[i] === ob.id) World.block[i] = 0;
  World.obstacles[ob.id] = null; World.navDirty = true;
  if (rubble) {
    if (ob.type === 'building') { for (const i of ob.cells) World.zone[i] = Math.max(World.zone[i], 0.45); paintRubble(ob); collapseFx(ob); }
    else if (ob.type !== 'hedge' && ob.type !== 'crate') { for (const i of ob.cells) World.zone[i] = Math.max(World.zone[i], 0.3); paintDebris(ob); }
    else paintDebris(ob);
  }
}
function rebuildNav() {
  const b = World.block, v = World.vblock; v.fill(0);
  for (let cy = 0; cy < GH; cy++) for (let cx = 0; cx < GW; cx++) {
    if (!b[cx + cy * GW]) continue;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const x = cx + dx, y = cy + dy; if (inb(x, y)) v[x + y * GW] = 1; }
  }
  World.navDirty = false;
}
function addZone(x, y, r, val) {
  const c0x = Math.floor((x - r) / CELL), c1x = Math.floor((x + r) / CELL), c0y = Math.floor((y - r) / CELL), c1y = Math.floor((y + r) / CELL);
  for (let cy = c0y; cy <= c1y; cy++) for (let cx = c0x; cx <= c1x; cx++) {
    if (!inb(cx, cy)) continue; const i = cx + cy * GW;
    if (dist(cellX(i), cellY(i), x, y) <= r + 4 && World.zone[i] < val) World.zone[i] = val;
  }
}

// ---------- Ligne de tir : renvoie blocage + couvert de la cible ----------
const RAY = { blocked: false, cover: 0, hx: 0, hy: 0 };
function ray(sx, sy, tx, ty, ignA, ignB) {
  RAY.blocked = false; RAY.cover = 0;
  const dx = tx - sx, dy = ty - sy, d = Math.hypot(dx, dy); if (d < 1) return RAY;
  const n = Math.ceil(d / 9); let last = -1;
  for (let s = 1; s < n; s++) {
    const t = s / n, x = sx + dx * t, y = sy + dy * t, i = cellIdx(x, y);
    if (i < 0 || i === last) continue; last = i;
    const id = World.block[i]; if (!id || id === ignA || id === ignB) continue;
    const o = World.obstacles[id]; if (!o) continue;
    const ds = d * t, dt = d - ds;
    if (!o.low) { if (ds < 16) continue; RAY.blocked = true; RAY.hx = x; RAY.hy = y; return RAY; }
    if (ds < 34) continue;                       // le tireur est collé à son propre couvert : il tire par-dessus
    const c = dt < 54 ? o.cover : o.cover * 0.4; // couvert plein si la cible est juste derrière
    if (c > RAY.cover) { RAY.cover = c; RAY.hx = x; RAY.hy = y; }
  }
  return RAY;
}
// Couvert qu'offre une case face à une menace venant de (thx,thy)
function cellCover(i, thx, thy) {
  const px = cellX(i), py = cellY(i); let val = World.zone[i];
  let dx = thx - px, dy = thy - py; const L = Math.hypot(dx, dy) || 1; dx /= L; dy /= L;
  for (let k = 0; k < 3; k++) {
    const a = k === 0 ? 0 : k === 1 ? 0.6 : -0.6, ca = Math.cos(a), sa = Math.sin(a);
    const j = cellIdx(px + (dx * ca - dy * sa) * CELL, py + (dx * sa + dy * ca) * CELL);
    if (j < 0 || j === i) continue; const id = World.block[j]; if (!id) continue;
    const o = World.obstacles[id]; if (!o) continue;
    const v = (o.low ? o.cover : 0.3) * (k === 0 ? 1 : 0.85); if (v > val) val = v;
  }
  return val;
}
// Meilleure case de couvert autour de (cx,cy) face à la menace
function findCover(u, cx, cy, rad, thx, thy) {
  const c0x = Math.floor(cx / CELL), c0y = Math.floor(cy / CELL), R = Math.ceil(rad / CELL);
  let best = -1, bs = -1e9;
  for (let yy = c0y - R; yy <= c0y + R; yy++) for (let xx = c0x - R; xx <= c0x + R; xx++) {
    if (!inb(xx, yy)) continue; const i = xx + yy * GW; if (World.block[i]) continue;
    const rs = World.resv[i]; if (rs && rs !== u.id) { const o = G.byId.get(rs); if (o && !o.dead && !o.down && o.coverCell === i) continue; }
    const px = cellX(i), py = cellY(i), dd = dist(px, py, cx, cy); if (dd > rad) continue;
    if (dist(px, py, thx, thy) < 70) continue;
    const val = cellCover(i, thx, thy); if (val < 0.3) continue;
    const s = val * 130 - dd * 0.5 - dist(px, py, u.x, u.y) * 0.15 + Math.random() * 3;
    if (s > bs) { bs = s; best = i; }
  }
  return best;
}

// ---------- Recherche de chemin (A*) ----------
const PF = { g: new Float32Array(NCELL), par: new Int32Array(NCELL), open: new Uint32Array(NCELL), closed: new Uint32Array(NCELL), cur: 0, heap: new MinHeap() };
function nearestFree(cx, cy, veh) {
  cx = clamp(cx, 0, GW - 1); cy = clamp(cy, 0, GH - 1);
  const b = World.block, v = World.vblock;
  for (let r = 0; r <= 10; r++) {
    let best = -1, bd = 1e9;
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      const x = cx + dx, y = cy + dy; if (!inb(x, y)) continue; const i = x + y * GW;
      if (b[i] || (veh && (v[i] || World.trench[i]))) continue; const d = dx * dx + dy * dy + Math.random() * 0.5; if (d < bd) { bd = d; best = i; }
    }
    if (best >= 0) return best;
  }
  return -1;
}
function lineFree(ax, ay, bx, by, veh) {
  const dx = bx - ax, dy = by - ay, d = Math.hypot(dx, dy), n = Math.ceil(d / 6); if (n === 0) return true;
  // couloir libre de la largeur de l'unité : 6 px de marge pour un soldat, une demi-caisse pour un véhicule
  const hw = veh ? 17 : 6, px = -dy / (d || 1) * hw, py = dx / (d || 1) * hw, b = World.block;
  for (let s = 0; s <= n; s++) {
    const x = ax + dx * s / n, y = ay + dy * s / n;
    for (let k = -1; k <= 1; k++) { const i = cellIdx(x + px * k, y + py * k); if (i < 0 || b[i] || (veh && World.trench[i])) return false; }
  }
  return true;
}
function findPath(sx, sy, tx, ty, veh) {
  if (World.navDirty) rebuildNav();
  const b = World.block, v = World.vblock, tr = World.trench;
  const scx = clamp(Math.floor(sx / CELL), 0, GW - 1), scy = clamp(Math.floor(sy / CELL), 0, GH - 1), start = scx + scy * GW;
  const tcx = clamp(Math.floor(tx / CELL), 0, GW - 1), tcy = clamp(Math.floor(ty / CELL), 0, GH - 1);
  const goal = nearestFree(tcx, tcy, veh); if (goal < 0) return null;
  const exact = goal === tcx + tcy * GW && tx >= 0 && ty >= 0 && tx < WORLD_W && ty < WORLD_H;
  const endPt = exact ? { x: tx, y: ty } : { x: cellX(goal), y: cellY(goal) };
  if (start === goal) return [endPt];
  const gx = goal % GW, gy = Math.floor(goal / GW);
  const cur = ++PF.cur, g = PF.g, par = PF.par, open = PF.open, closed = PF.closed, heap = PF.heap; heap.clear();
  const H = (x, y) => { const ax = Math.abs(x - gx), ay = Math.abs(y - gy); return (ax + ay) + (1.4142 - 2) * Math.min(ax, ay); };
  g[start] = 0; par[start] = -1; open[start] = cur; heap.push(H(scx, scy), start);
  let found = false, bestN = start, bestH = H(scx, scy), iter = 0;
  while (heap.size) {
    const c = heap.pop(); if (closed[c] === cur) continue; closed[c] = cur;
    if (c === goal) { found = true; break; }
    if (++iter > 14000) break;
    const cx = c % GW, cy = (c - cx) / GW, gc = g[c];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue; const nx = cx + dx, ny = cy + dy; if (!inb(nx, ny)) continue;
      const ni = nx + ny * GW; if (b[ni] || closed[ni] === cur || (veh && tr[ni])) continue;
      if (dx && dy && (b[cx + dx + cy * GW] || b[cx + ny * GW])) continue;
      let cost = (dx && dy) ? 1.4142 : 1; if (veh && v[ni]) cost += 7;
      const ng = gc + cost;
      if (open[ni] === cur && ng >= g[ni]) continue;
      g[ni] = ng; par[ni] = c; open[ni] = cur; const h = H(nx, ny); heap.push(ng + h * 1.05, ni);
      if (h < bestH) { bestH = h; bestN = ni; }
    }
  }
  let end = found ? goal : bestN; if (end === start) return null;
  const cells = []; for (let c = end; c !== -1 && cells.length < 4000; c = par[c]) cells.push(c); cells.reverse();
  const pts = cells.map(c => ({ x: cellX(c), y: cellY(c) })); pts[0] = { x: sx, y: sy };
  if (found) pts[pts.length - 1] = endPt;
  // lissage : on saute les points intermédiaires quand la ligne est dégagée
  const out = []; let i = 0;
  while (i < pts.length - 1) {
    let j = Math.min(pts.length - 1, i + 40);
    while (j > i + 1 && !lineFree(pts[i].x, pts[i].y, pts[j].x, pts[j].y, veh)) j--;
    out.push(pts[j]); i = j;
  }
  return out.length ? out : null;
}

// ============================================================
//  Génération de la carte (symétrique gauche / droite)
// ============================================================
function genMap(seed) {
  const Rn = mulberry32(seed), rr = (a, b) => a + Rn() * (b - a), ri = (a, b) => Math.floor(rr(a, b + 1));
  World.block.fill(0); World.trench.fill(0); World.zone.fill(0); World.resv.fill(0); World.keep.fill(0); World.obstacles = [null]; World.craters = 0;
  const M = cx => GW - 1 - cx;
  World.hq = [{ cx: 14, cy: 50 }, { cx: GW - 14, cy: 50 }];
  World.pts = [{ cx: 46, cy: 50, name: 'A' }, { cx: 80, cy: 19, name: 'B' }, { cx: 80, cy: 50, name: 'C' }, { cx: 80, cy: 81, name: 'D' }, { cx: GW - 46, cy: 50, name: 'E' }];
  World.roads = [
    [[2, 50], [14, 50], [46, 50], [80, 50], [114, 50], [146, 50], [158, 50]],
    [[46, 50], [58, 30], [80, 19], [102, 30], [114, 50]],
    [[46, 50], [58, 70], [80, 81], [102, 70], [114, 50]],
  ];
  const keep = World.keep;
  const markDisc = (cx, cy, r) => { for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) if (inb(x, y) && Math.hypot(x - cx, y - cy) <= r) keep[x + y * GW] = 1; };
  for (const h of World.hq) markDisc(h.cx, h.cy, 11);
  for (const p of World.pts) markDisc(p.cx, p.cy, 2.6);
  for (const rd of World.roads) for (let k = 0; k < rd.length - 1; k++) {
    const [ax, ay] = rd[k], [bx, by] = rd[k + 1], n = Math.ceil(Math.hypot(bx - ax, by - ay) * 2);
    for (let s = 0; s <= n; s++) markDisc(ax + (bx - ax) * s / n, ay + (by - ay) * s / n, 1.7);
  }
  const free = (cx, cy, w, h, m) => {
    for (let y = cy - m; y < cy + h + m; y++) for (let x = cx - m; x < cx + w + m; x++) {
      if (!inb(x, y)) return false; const i = x + y * GW; if (World.block[i]) return false;
      if (keep[i] && x >= cx && x < cx + w && y >= cy && y < cy + h) return false;
    }
    return true;
  };
  const roofs = ['#74797f', '#9b5d45', '#a18d6b', '#7d6f5c', '#5f6d73'];
  const building = (cx, cy, w, h) => {
    if (cx < 2 || cx + w > 79 || !free(cx, cy, w, h, 2)) return false;
    const roof = roofs[ri(0, roofs.length - 1)], hp = 500 + w * h * 45;
    for (const x0 of [cx, GW - cx - w]) {
      const cells = []; for (let y = cy; y < cy + h; y++) for (let x = x0; x < x0 + w; x++) cells.push(x + y * GW);
      addObs('building', cells, { low: false, hp, roof, bx: x0, by: cy, bw: w, bh: h, cover: 0.3 });
    }
    return true;
  };
  const cell = (type, cx, cy, o) => {
    if (cx < 1 || cx > 79 || cy < 1 || cy > GH - 2 || !free(cx, cy, 1, 1, 0)) return false;
    addObs(type, [cx + cy * GW], o); addObs(type, [M(cx) + cy * GW], o); return true;
  };
  // Villages autour des points de contrôle
  const villages = [{ cx: 46, cy: 50, n: 5, r: 9 }, { cx: 73, cy: 19, n: 5, r: 8 }, { cx: 72, cy: 50, n: 6, r: 9 }, { cx: 73, cy: 81, n: 5, r: 8 }, { cx: 30, cy: 24, n: 2, r: 5 }, { cx: 30, cy: 76, n: 2, r: 5 }];
  for (const v of villages) {
    let n = 0;
    for (let t = 0; t < 90 && n < v.n; t++) { const w = ri(3, 6), h = ri(3, 5); if (building(Math.round(v.cx + rr(-v.r, v.r) - w / 2), Math.round(v.cy + rr(-v.r, v.r) - h / 2), w, h)) n++; }
    for (let t = 0; t < 40; t++) { if (Rn() < 0.5) cell('crate', Math.round(v.cx + rr(-v.r, v.r)), Math.round(v.cy + rr(-v.r, v.r)), { spr: ['ammo', 'medkit', 'repair'][ri(0, 2)] }); }
    // petits murets de sacs de sable
    for (let t = 0; t < 5; t++) { const a = rr(0, TAU), d = rr(4, v.r + 1), bx = Math.round(v.cx + Math.cos(a) * d), by = Math.round(v.cy + Math.sin(a) * d), hz = Rn() < 0.5; for (let k = 0; k < 3; k++) cell('sandbag', bx + (hz ? k : 0), by + (hz ? 0 : k)); }
  }
  // Murets de pierre et haies : le couvert des champs
  const dirs = [[1, 0], [0, 1], [1, 1], [1, -1]];
  for (let t = 0; t < 34; t++) { const [dx, dy] = dirs[ri(0, 3)]; let x = ri(20, 76), y = ri(4, 95); const len = ri(3, 9); for (let k = 0; k < len; k++) { if (Rn() > 0.14) cell('wall', x, y); x += dx; y += dy; } }
  for (let t = 0; t < 18; t++) { const [dx, dy] = dirs[ri(0, 1)]; let x = ri(18, 76), y = ri(4, 95); const len = ri(5, 12); for (let k = 0; k < len; k++) { if (Rn() > 0.1) cell('hedge', x, y); x += dx; y += dy; } }
  // Bosquets
  for (let t = 0; t < 13; t++) {
    const fx = ri(6, 76), fy = ri(5, 94), n = ri(6, 13);
    for (let k = 0; k < n; k++) { const x = Math.round(fx + rr(-5, 5)), y = Math.round(fy + rr(-5, 5)); if (free(x, y, 1, 1, 1)) cell('tree', x, y, { rad: rr(20, 30) }); }
  }
  for (let t = 0; t < 44; t++) cell('rock', ri(4, 78), ri(3, 96));
  // Défenses de départ devant chaque QG
  const raw = (type, cx, cy) => { if (inb(cx, cy) && !World.block[cx + cy * GW]) addObs(type, [cx + cy * GW]); };
  for (const yy of [43, 44, 45, 46, 54, 55, 56, 57]) { raw('sandbag', 26, yy); raw('sandbag', M(26), yy); }
  for (const xx of [20, 21, 22, 23]) for (const yy of [40, 60]) { raw('sandbag', xx, yy); raw('sandbag', M(xx), yy); }
  World.navDirty = true;
  paintGround(seed);
}

// ---------- Rendu du sol dans un canevas hors écran ----------
function paintGround(seed) {
  const Rn = mulberry32(seed * 7 + 3), rr = (a, b) => a + Rn() * (b - a);
  const c = World.ground || document.createElement('canvas'); c.width = WORLD_W * GS; c.height = WORLD_H * GS;
  const g = c.getContext('2d'); World.ground = c; World.gctx = g;
  g.setTransform(GS, 0, 0, GS, 0, 0);
  g.fillStyle = '#5b7a44'; g.fillRect(0, 0, WORLD_W, WORLD_H);
  const pal = ['#4c6c3a', '#668649', '#6f8a4a', '#557540', '#7b8f52', '#4a6a3e'];
  for (let i = 0; i < 1100; i++) { g.globalAlpha = rr(0.05, 0.14); g.fillStyle = pal[Math.floor(rr(0, pal.length))]; g.beginPath(); g.ellipse(rr(0, WORLD_W), rr(0, WORLD_H), rr(30, 170), rr(25, 120), rr(0, 3), 0, TAU); g.fill(); }
  // champs
  for (let i = 0; i < 9; i++) {
    const w = rr(240, 520), h = rr(160, 360), x = rr(100, WORLD_W / 2 - w), y = rr(60, WORLD_H - h - 60), a = rr(-0.3, 0.3), wheat = Rn() < 0.5;
    for (const mx of [0, 1]) {
      g.save(); g.translate(mx ? WORLD_W - x - w / 2 : x + w / 2, y + h / 2); g.rotate(mx ? -a : a);
      g.globalAlpha = 0.34; g.fillStyle = wheat ? '#a39a52' : '#6d5b3c'; g.fillRect(-w / 2, -h / 2, w, h);
      g.globalAlpha = 0.16; g.strokeStyle = wheat ? '#6f6a35' : '#3f3423'; g.lineWidth = 3;
      for (let k = -h / 2 + 6; k < h / 2; k += 11) { g.beginPath(); g.moveTo(-w / 2, k); g.lineTo(w / 2, k); g.stroke(); }
      g.restore();
    }
  }
  // terre battue autour des bases et villages
  g.globalAlpha = 1;
  const dirt = (x, y, r, a) => { const gr = g.createRadialGradient(x, y, r * 0.2, x, y, r); gr.addColorStop(0, `rgba(122,104,72,${a})`); gr.addColorStop(1, 'rgba(122,104,72,0)'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
  for (const h of World.hq) dirt(h.cx * CELL, h.cy * CELL, 330, 0.75);
  for (const p of World.pts) dirt(p.cx * CELL, p.cy * CELL, 260, 0.55);
  // routes
  g.lineJoin = 'round'; g.lineCap = 'round';
  for (const pass of [[40, '#6e5f43', 0.9], [32, '#927f5b', 1], [3, '#7c6b4a', 0.5]]) {
    g.lineWidth = pass[0]; g.strokeStyle = pass[1]; g.globalAlpha = pass[2];
    for (const off of pass[0] === 3 ? [-8, 8] : [0]) for (const rd of World.roads) { g.beginPath(); rd.forEach((p, i) => { const x = p[0] * CELL, y = p[1] * CELL + off; i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke(); }
  }
  for (let i = 0; i < 9000; i++) { g.globalAlpha = rr(0.05, 0.16); g.fillStyle = Rn() < 0.5 ? '#2f4424' : '#9fb06a'; const s = rr(1.5, 4); g.fillRect(rr(0, WORLD_W), rr(0, WORLD_H), s, s); }
  g.globalAlpha = 1;
}
function paintCrater(x, y, r) {
  const g = World.gctx, im = Assets.get('crater', 0); if (!g) return;
  g.save(); g.translate(x, y); g.rotate(Math.random() * TAU); g.globalAlpha = 0.95;
  const w = r * 2.9, h = w * im.height / im.width; g.drawImage(im, -w / 2, -h / 2, w, h); g.restore();
}
function paintScorch(x, y, r) {
  const g = World.gctx; if (!g) return;
  const gr = g.createRadialGradient(x, y, r * 0.15, x, y, r); gr.addColorStop(0, 'rgba(20,16,12,0.5)'); gr.addColorStop(1, 'rgba(20,16,12,0)');
  g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
}
// Ruine : dalle noircie, pans de murs restés debout, poutres, tuiles et moellons éparpillés
function paintRubble(ob) {
  const g = World.gctx; if (!g) return;
  const x = ob.bx * CELL, y = ob.by * CELL, w = ob.bw * CELL, h = ob.bh * CELL;
  paintScorch(ob.x, ob.y, Math.max(w, h) * 0.85);
  g.fillStyle = 'rgba(58,52,44,0.82)'; g.fillRect(x + 3, y + 3, w - 6, h - 6);
  g.fillStyle = 'rgba(30,26,22,0.5)'; for (let i = 0; i < 4; i++) { g.beginPath(); g.ellipse(x + rand(8, w - 8), y + rand(8, h - 8), rand(8, w * 0.3), rand(6, h * 0.25), rand(0, 3), 0, TAU); g.fill(); }
  g.lineCap = 'butt';
  for (let i = 0; i < 2 + ob.bw; i++) {   // poutres de charpente
    const bx = x + rand(4, w - 4), by = y + rand(4, h - 4), a = rand(0, Math.PI), L = rand(14, Math.min(w, h) * 0.7);
    g.strokeStyle = '#1c1a17'; g.lineWidth = 6; g.beginPath(); g.moveTo(bx - Math.cos(a) * L / 2, by - Math.sin(a) * L / 2); g.lineTo(bx + Math.cos(a) * L / 2, by + Math.sin(a) * L / 2); g.stroke();
    g.strokeStyle = Math.random() < 0.5 ? '#5d4326' : '#3a2a19'; g.lineWidth = 3.5; g.stroke();
  }
  for (let i = 0; i < ob.bw * ob.bh * 6; i++) {   // tuiles et moellons, jusque dans la rue
    g.fillStyle = ['#8a857c', '#6b655c', '#a39c8f', '#57524a', ob.roof, ob.roof, '#c9c1ae'][Math.floor(Math.random() * 7)];
    const s = rand(3, 10); g.save(); g.translate(x + rand(-14, w + 14), y + rand(-14, h + 14)); g.rotate(rand(0, 3)); g.fillRect(-s / 2, -s / 2, s, s * rand(0.5, 1)); g.strokeStyle = '#1c1a17'; g.lineWidth = 1; g.strokeRect(-s / 2, -s / 2, s, s * 0.8); g.restore();
  }
  // pans de murs encore debout sur le pourtour
  const seg = (x0, y0, x1, y1) => { g.strokeStyle = '#1c1a17'; g.lineWidth = 8; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); g.strokeStyle = '#c4bca8'; g.lineWidth = 4.5; g.stroke(); };
  g.lineCap = 'square';
  for (let k = 0; k < ob.bw; k++) { if (Math.random() < 0.5) seg(x + k * CELL + rand(0, 6), y + 2, x + (k + 1) * CELL - rand(0, 8), y + 2); if (Math.random() < 0.5) seg(x + k * CELL + rand(0, 6), y + h - 2, x + (k + 1) * CELL - rand(0, 8), y + h - 2); }
  for (let k = 0; k < ob.bh; k++) { if (Math.random() < 0.5) seg(x + 2, y + k * CELL + rand(0, 6), x + 2, y + (k + 1) * CELL - rand(0, 8)); if (Math.random() < 0.5) seg(x + w - 2, y + k * CELL + rand(0, 6), x + w - 2, y + (k + 1) * CELL - rand(0, 8)); }
}
function paintDebris(ob) {
  const g = World.gctx; if (!g) return;
  for (const i of ob.cells) for (let k = 0; k < 7; k++) {
    g.fillStyle = ob.type === 'sandbag' ? '#b59a68' : ob.type === 'tree' || ob.type === 'hedge' ? '#3c4a2a' : '#7f7a72';
    const s = rand(3, 7); g.fillRect(cellX(i) + rand(-12, 12), cellY(i) + rand(-12, 12), s, s * 0.7);
  }
}
function paintTrench(cells) {
  const g = World.gctx; if (!g) return;
  g.lineCap = 'round'; g.lineJoin = 'round';
  for (const pass of [[26, '#3a2e20'], [20, '#5b4832'], [13, '#2c2218']]) {
    g.strokeStyle = pass[1]; g.lineWidth = pass[0]; g.beginPath();
    cells.forEach((i, k) => k ? g.lineTo(cellX(i), cellY(i)) : g.moveTo(cellX(i), cellY(i)));
    if (cells.length === 1) g.lineTo(cellX(cells[0]) + 0.1, cellY(cells[0])); g.stroke();
  }
}
function paintWreck(name, team, x, y, ang, scale, bright) {
  const g = World.gctx, im = Assets.get(name, team); if (!g || !im) return;
  g.save(); g.translate(x, y); g.rotate(ang + Math.PI / 2 + (UNITS[name] && UNITS[name].rear ? Math.PI : 0));
  const w = im.width * scale, h = im.height * scale;
  try { g.filter = bright ? 'brightness(' + bright + ') saturate(0.5)' : 'brightness(0.32) saturate(0.25)'; } catch (e) { }
  g.drawImage(im, -w / 2, -h / 2, w, h); g.filter = 'none'; g.restore();
  if (!bright) paintScorch(x, y, Math.max(w, h) * 0.75);
}

// Cases traversées par un segment (Bresenham, 8-connexe) — tracé des tranchées
function lineCells(cx0, cy0, cx1, cy1) {
  const out = []; let dx = Math.abs(cx1 - cx0), dy = -Math.abs(cy1 - cy0), sx = cx0 < cx1 ? 1 : -1, sy = cy0 < cy1 ? 1 : -1, err = dx + dy;
  for (let n = 0; n < 400; n++) {
    if (inb(cx0, cy0)) out.push(cx0 + cy0 * GW);
    if (cx0 === cx1 && cy0 === cy1) break;
    const e2 = 2 * err; if (e2 >= dy) { err += dy; cx0 += sx; } if (e2 <= dx) { err += dx; cy0 += sy; }
  }
  return out;
}
