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
  ford: new Uint8Array(NCELL),     // gué : franchissable par tous, au ralenti
  conceal: new Uint8Array(NCELL),  // blés hauts : l'infanterie immobile y est plus dure à repérer
  keep: new Uint8Array(NCELL),     // cases à laisser libres (routes, bases)
  obstacles: [null], navDirty: true, ground: null, gctx: null, roads: [], hq: [], pts: [], craters: 0, fields: [], deco: [], wires: [], riverHW: new Float32Array(GH),
};
const GS = 0.5; // résolution du sol pré-rendu
const cidx = (cx, cy) => cx + cy * GW;
const inb = (cx, cy) => cx >= 0 && cy >= 0 && cx < GW && cy < GH;
function cellIdx(x, y) { const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL); return (cx < 0 || cy < 0 || cx >= GW || cy >= GH) ? -1 : cx + cy * GW; }
const cellX = i => (i % GW) * CELL + CELL / 2, cellY = i => Math.floor(i / GW) * CELL + CELL / 2;

const OBS_HP = { wall: 260, sandbag: 170, hedge: 60, tree: 150, rock: Infinity, crate: 80, fence: 40, car: 230, hay: 70, barrel: 30 };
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
  if (ob.garrison && ob.garrison.length) evictGarrison(ob);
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
  RAY.blocked = false; RAY.cover = 0; RAY.hill = false;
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
  if (World.relief && d > 30 && !G.ablRay) { reliefRay(sx, sy, tx, ty, d, ignA, ignB); if (RAY.blocked) return RAY; }
  // un écran de fumée coupe la vue et le tir direct, sauf à bout portant
  if (G.smokes && G.smokes.length && d > 60) for (const m of G.smokes) { if (m.t < 0.7) continue; const L = dx * dx + dy * dy, k = clamp(((m.x - sx) * dx + (m.y - sy) * dy) / L, 0, 1); if (Math.hypot(m.x - (sx + dx * k), m.y - (sy + dy * k)) < m.r * 0.85) { RAY.blocked = true; RAY.hx = sx + dx * k; RAY.hy = sy + dy * k; return RAY; } }
  return RAY;
}
// Couvert qu'offre une case face à une menace venant de (thx,thy)
function cellCover(i, thx, thy, team) {
  const px = cellX(i), py = cellY(i); let val = World.zone[i];
  let dx = thx - px, dy = thy - py; const L = Math.hypot(dx, dy) || 1; dx /= L; dy /= L;
  for (let k = 0; k < 3; k++) {
    const a = k === 0 ? 0 : k === 1 ? 0.6 : -0.6, ca = Math.cos(a), sa = Math.sin(a);
    const j = cellIdx(px + (dx * ca - dy * sa) * CELL, py + (dx * sa + dy * ca) * CELL);
    if (j < 0 || j === i) continue; const id = World.block[j]; if (!id) continue;
    const o = World.obstacles[id]; if (!o) continue;
    const v = (o.low ? o.cover : 0.3) * (k === 0 ? 1 : 0.85); if (v > val) val = v;
  }
  if (team !== undefined && val < 0.7 && typeof hullCover === 'function') { const h = hullCover(thx, thy, px, py, null, team); if (h && h.c > val) val = h.c; }   // caisse amie à l'arrêt ou épave entre la menace et la case
  return val;
}
// Meilleure case de couvert autour de (cx,cy) face à la menace
function findCover(u, cx, cy, rad, thx, thy, hide) {
  const c0x = Math.floor(cx / CELL), c0y = Math.floor(cy / CELL), R = Math.ceil(rad / CELL);
  let best = -1, bs = -1e9; const near = [], sp = (u.def && u.def.spread) || 31;
  // on s'abrite pour combattre : un abri d'où l'on ne voit plus sa cible, ou hors de portée, ne vaut rien — sauf pour qui est cloué
  const tg = u.target && !u.target.dead && u.target.kind !== 'air' && Math.abs(u.target.x - thx) < 2 && Math.abs(u.target.y - thy) < 2 && !(u.sup > 0.6) && !hide ? u.target : null, rng = tg ? rangeVs(u, tg) : 0;
  forNear(cx, cy, rad + 50, e => { if (e !== u && e.team === u.team && e.kind === 'inf' && !e.dead && !e.down && !e.inB && !e.inV) near.push(e.coverGo && e.coverCell >= 0 ? { x: cellX(e.coverCell), y: cellY(e.coverCell) } : e); });
  for (let yy = c0y - R; yy <= c0y + R; yy++) for (let xx = c0x - R; xx <= c0x + R; xx++) {
    if (!inb(xx, yy)) continue; const i = xx + yy * GW; if (World.block[i] || World.trench[i] === 2) continue;
    const rs = World.resv[i]; if (rs && rs !== u.id) { const o = G.byId.get(rs); if (o && !o.dead && !o.down && o.coverCell === i) continue; }
    const px = cellX(i), py = cellY(i), dd = dist(px, py, cx, cy); if (dd > rad) continue;
    if (dist(px, py, thx, thy) < 70) continue;
    const val = cellCover(i, thx, thy, u.team); if (val < 0.3) continue;
    let crowd = 0; for (const n of near) { const dn = dist(px, py, n.x, n.y); if (dn < sp) crowd += (sp - dn) / sp; }   // on ne s'entasse pas derrière le même muret
    const s = val * 130 - dd * 0.5 - dist(px, py, u.x, u.y) * 0.15 - crowd * 55 + Math.random() * 3;
    if (tg && rng > 0) { if (dist(px, py, thx, thy) > rng * 0.97) continue; if (s > bs && ray(px, py, thx, thy, 0, tg.obsId).blocked) continue; }   // mieux vaut rester où l'on est
    if (s > bs) { bs = s; best = i; }
  }
  return best;
}

// ---------- Recherche de chemin (A*) ----------
const PF = { g: new Float32Array(NCELL), par: new Int32Array(NCELL), open: new Uint32Array(NCELL), closed: new Uint32Array(NCELL), cur: 0, heap: new MinHeap() };
function nearestFree(cx, cy, veh) {
  cx = clamp(cx, 0, GW - 1); cy = clamp(cy, 0, GH - 1);
  if (World.navDirty) rebuildNav();   // sinon la grille des véhicules est encore celle de la carte précédente
  const b = World.block, v = World.vblock;
  for (let r = 0; r <= 10; r++) {
    let best = -1, bd = 1e9;
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      const x = cx + dx, y = cy + dy; if (!inb(x, y)) continue; const i = x + y * GW;
      if (b[i] || (veh && (v[i] || World.trench[i])) || World.steep[i] > (veh ? 0 : 1)) continue; const d = dx * dx + dy * dy + Math.random() * 0.5; if (d < bd) { bd = d; best = i; }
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
    for (let k = -1; k <= 1; k++) { const i = cellIdx(x + px * k, y + py * k); if (i < 0 || b[i] || (veh && World.trench[i]) || World.steep[i] > (veh ? 0 : 1)) return false; }
  }
  return true;
}
function findPath(sx, sy, tx, ty, veh) {
  if (World.navDirty) rebuildNav();
  const b = World.block, v = World.vblock, tr = World.trench, st = World.steep, el = World.elev, rl = World.relief, stMax = veh ? 0 : 1;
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
      const ni = nx + ny * GW; if (b[ni] || closed[ni] === cur || (veh && tr[ni]) || st[ni] > stMax) continue;
      if (dx && dy && (b[cx + dx + cy * GW] || b[cx + ny * GW])) continue;
      let cost = (dx && dy) ? 1.4142 : 1; if (veh && v[ni]) cost += 7; if (World.ford[ni]) cost += 2.5; if (rl) { const up = el[ni] - el[c]; cost += up > 0 ? up * (veh ? 0.9 : 0.5) : -up * 0.15; }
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
function genMap(seed, nTeams, kind) {
  World.snow = typeof G !== 'undefined' && typeof envSnowy === 'function' && envSnowy(); World.theme = typeof envTheme === 'function' ? envTheme() : 'autumn';
  World.map = kind || 'classic'; if (typeof reliefReset === 'function') reliefReset(); World.reliefWant = kind === 'hills' || kind === 'airhills'; World.duel = kind === 'airduel'; if (kind === 'airfield' || kind === 'airhills' || kind === 'airduel') return genAirfield(seed);
  const Rn = mulberry32(seed), rr = (a, b) => a + Rn() * (b - a), ri = (a, b) => Math.floor(rr(a, b + 1));
  World.block.fill(0); World.trench.fill(0); World.ford.fill(0); World.conceal.fill(0); World.fields = []; World.deco = []; World.wires = []; World.zone.fill(0); World.resv.fill(0); World.keep.fill(0); World.obstacles = [null]; World.craters = 0;
  const M = cx => GW - 1 - cx;
  World.hq = [{ cx: 14, cy: 50 }, { cx: GW - 14, cy: 50 }]; if (nTeams > 2) World.hq.push({ cx: 52, cy: 9 }, { cx: GW - 52, cy: GH - 10 });   // escarmouche : deux camps de plus, au nord et au sud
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
  // Rivière le long de l'axe central : infranchissable pour les véhicules hors des trois ponts, l'infanterie la passe à gué
  const bridgeRows = new Set(); for (const by of [19, 50, 81]) for (let k = -1; k <= 1; k++) bridgeRows.add(by + k);
  for (let cy = 0; cy < GH; cy++) {
    const hw = 1.5 + (Math.sin(cy * 0.19 + seed * 1.3) > 0.2 ? 1 : 0); World.riverHW[cy] = hw; if (bridgeRows.has(cy)) continue;
    const fordRow = (cy >= 33 && cy <= 36) || (cy >= 64 && cy <= 67);   // deux gués entre les ponts
    for (let cx = 75; cx < 85; cx++) if (Math.abs(cx + 0.5 - 80) < hw) { const i = cx + cy * GW; keep[i] = 1; if (fordRow) World.ford[i] = 1; else World.trench[i] = 2; }
    if (fordRow) for (let cx = 70; cx < 90; cx++) keep[cx + cy * GW] = 1;   // abords dégagés
  }
  const free = (cx, cy, w, h, m) => {
    for (let y = cy - m; y < cy + h + m; y++) for (let x = cx - m; x < cx + w + m; x++) {
      if (!inb(x, y)) return false; const i = x + y * GW; if (World.block[i]) return false;
      if (keep[i] && x >= cx && x < cx + w && y >= cy && y < cy + h) return false;
    }
    return true;
  };
  const roofs = ['#74797f', '#9b5d45', '#a18d6b', '#7d6f5c', '#5f6d73'];
  const building = (cx, cy, w, h, block) => {
    if (cx < 2 || cx + w > 78 || !free(cx, cy, w, h, 2)) return false;
    const roof = block ? ['#a3a5a0', '#989a94', '#aaa79c'][ri(0, 2)] : roofs[ri(0, roofs.length - 1)], hp = block ? 1300 + w * h * 55 : 500 + w * h * 45;
    for (const x0 of [cx, GW - cx - w]) {
      const cells = []; for (let y = cy; y < cy + h; y++) for (let x = x0; x < x0 + w; x++) cells.push(x + y * GW);
      addObs('building', cells, { low: false, hp, roof, bx: x0, by: cy, bw: w, bh: h, cover: 0.3, block: !!block });
    }
    return true;
  };
  const both = fn => { fn(false); fn(true); };
  const fenceRect = (gx, gy, gw, gh, gap) => {   // enclos : clôture sur le pourtour, avec quelques ouvertures
    for (let x = gx; x < gx + gw; x++) for (const y of [gy, gy + gh - 1]) if (Rn() > gap && x !== gx + (gw >> 1)) cell('fence', x, y);
    for (let y = gy + 1; y < gy + gh - 1; y++) for (const x of [gx, gx + gw - 1]) if (Rn() > gap) cell('fence', x, y);
  };
  const cell = (type, cx, cy, o) => {
    if (cx < 1 || cx > 79 || cy < 1 || cy > GH - 2 || !free(cx, cy, 1, 1, 0)) return false;
    addObs(type, [cx + cy * GW], o); addObs(type, [M(cx) + cy * GW], o); return true;
  };
  // Villages autour des points de contrôle
  const villages = [{ cx: 46, cy: 50, n: 6, r: 10, blocks: 1 }, { cx: 71, cy: 19, n: 6, r: 8 }, { cx: 70, cy: 50, n: 5, r: 9, blocks: 2 }, { cx: 71, cy: 81, n: 6, r: 8 }, { cx: 30, cy: 24, n: 3, r: 6 }, { cx: 30, cy: 76, n: 3, r: 6 }];
  const carCols = ['#b23a30', '#2d5f9a', '#d8d6cc', '#3b3d3f', '#c9a227', '#4d7a4a'];
  for (const v of villages) {
    let n = 0, nb = 0;
    for (let t = 0; t < 60 && nb < (v.blocks || 0); t++) { const w = ri(6, 8), h = ri(4, 5); if (building(Math.round(v.cx + rr(-v.r, v.r) - w / 2), Math.round(v.cy + rr(-v.r, v.r) - h / 2), w, h, true)) nb++; }   // immeubles
    for (let t = 0; t < 160 && n < v.n; t++) { const w = ri(3, 5), h = ri(3, 4); if (building(Math.round(v.cx + rr(-v.r, v.r) - w / 2), Math.round(v.cy + rr(-v.r, v.r) - h / 2), w, h)) n++; }
    for (let t = 0; t < 12; t++) { if (Rn() < 0.5) cell('crate', Math.round(v.cx + rr(-v.r, v.r)), Math.round(v.cy + rr(-v.r, v.r)), { spr: ['ammo', 'medkit', 'repair'][ri(0, 2)] }); }
    // petits murets de sacs de sable
    for (let t = 0; t < 5; t++) { const a = rr(0, TAU), d = rr(4, v.r + 1), bx = Math.round(v.cx + Math.cos(a) * d), by = Math.round(v.cy + Math.sin(a) * d), hz = Rn() < 0.5; for (let k = 0; k < 3; k++) cell('sandbag', bx + (hz ? k : 0), by + (hz ? 0 : k)); }
    for (let t = 0, ng = 0; t < 40 && ng < 2; t++) { const gw = ri(4, 6), gh = ri(3, 4), gx = Math.round(v.cx + rr(-v.r, v.r)), gy = Math.round(v.cy + rr(-v.r, v.r)); if (gx > 3 && gx + gw < 77 && free(gx, gy, gw, gh, 1) ) { ng++; fenceRect(gx, gy, gw, gh, 0.12); both(m => World.fields.push({ cx: m ? GW - gx - gw + 1 : gx + 1, cy: gy + 1, w: gw - 2, h: gh - 2, kind: 'garden' })); } }   // potagers clôturés
    for (let t = 0; t < 24; t++) if (Rn() < 0.13) cell('car', Math.round(v.cx + rr(-v.r, v.r)), Math.round(v.cy + rr(-v.r, v.r)), { col: carCols[ri(0, 5)], hz: Rn() < 0.6, burnt: Rn() < 0.3 });
    for (let t = 0; t < 14; t++) if (Rn() < 0.2) cell('barrel', Math.round(v.cx + rr(-v.r, v.r)), Math.round(v.cy + rr(-v.r, v.r)));
  }
  // Murets de pierre et haies : le couvert des champs
  const dirs = [[1, 0], [0, 1], [1, 1], [1, -1]];
  for (let t = 0; t < 11; t++) { const [dx, dy] = dirs[ri(0, 3)]; let x = ri(20, 74), y = ri(4, 95); const len = ri(3, 9); for (let k = 0; k < len; k++) { if (Rn() > 0.14) cell('wall', x, y); x += dx; y += dy; } }
  for (let t = 0; t < 9; t++) { const [dx, dy] = dirs[ri(0, 1)]; let x = ri(18, 74), y = ri(4, 95); const len = ri(5, 12); for (let k = 0; k < len; k++) { if (Rn() > 0.1) cell('hedge', x, y); x += dx; y += dy; } }
  // Bosquets
  // Champs clôturés : blés hauts (dissimulent l'infanterie) ou prés fauchés avec leurs bottes de foin
  for (let t = 0, nf = 0; t < 140 && nf < 7; t++) {
    const fw = ri(9, 15), fh = ri(6, 10), fx = ri(16, 72 - fw), fy = ri(4, 94 - fh); if (!free(fx, fy, fw, fh, 1)) continue; nf++;
    const wheat = nf % 2 === 1; fenceRect(fx, fy, fw, fh, 0.22);
    both(m => World.fields.push({ cx: m ? GW - fx - fw + 1 : fx + 1, cy: fy + 1, w: fw - 2, h: fh - 2, kind: wheat ? 'wheat' : 'hay' }));
    if (wheat) { for (let y = fy + 1; y < fy + fh - 1; y++) for (let x = fx + 1; x < fx + fw - 1; x++) { World.conceal[x + y * GW] = 1; World.conceal[M(x) + y * GW] = 1; } }
    else for (let k = 0; k < ri(3, 6); k++) cell('hay', ri(fx + 1, fx + fw - 2), ri(fy + 1, fy + fh - 2));
  }
  // Ruines isolées : il ne reste que des soubassements
  for (let t = 0, nr = 0; t < 80 && nr < 4; t++) {
    const w = ri(4, 6), h = ri(3, 5), x0 = ri(18, 72 - w), y0 = ri(5, 93 - h); if (!free(x0, y0, w, h, 1)) continue; nr++;
    for (let x = x0; x < x0 + w; x++) for (const y of [y0, y0 + h - 1]) if (Rn() > 0.35) cell('wall', x, y);
    for (let y = y0 + 1; y < y0 + h - 1; y++) for (const x of [x0, x0 + w - 1]) if (Rn() > 0.35) cell('wall', x, y);
  }
  // Bosquets aux couleurs d'automne, et arbres le long de la rivière
  for (let t = 0; t < 17; t++) {
    const fx = ri(6, 74), fy = ri(5, 94), n = ri(8, 17), tone = Rn() < 0.3 ? 0 : ri(1, 3);
    for (let k = 0; k < n; k++) { const x = Math.round(fx + rr(-6, 6)), y = Math.round(fy + rr(-6, 6)); if (free(x, y, 1, 1, 1)) cell('tree', x, y, { rad: rr(20, 31), tone: Rn() < 0.7 ? tone : ri(0, 3) }); }
  }
  for (let y = 3; y < GH - 3; y += 2) if (Rn() < 0.42) { const x = 76 - ri(0, 2); if (free(x, y, 1, 1, 1)) cell('tree', x, y, { rad: rr(19, 27), tone: ri(0, 3) }); }
  for (let t = 0; t < 18; t++) cell('rock', ri(4, 74), ri(3, 96));
  // Décor sans collision : poteaux et fils le long de la grand-route, aire de jeux, puits
  const deco = (type, x, y, o) => both(m => World.deco.push(Object.assign({ type, x: m ? WORLD_W - x : x, y }, o)));
  let prev = null;
  for (let cx = 22; cx <= 74; cx += 6) { const x = cx * CELL, y = 47 * CELL + 6; deco('pole', x, y); if (prev) both(m => World.wires.push(m ? [WORLD_W - prev, y, WORLD_W - x, y] : [prev, y, x, y])); prev = x; }
  for (let t = 0; t < 60; t++) { const x = ri(38, 54), y = ri(42, 58); if (free(x, y, 3, 2, 1)) { deco('sandbox', x * CELL + 14, y * CELL + 24); deco('swing', x * CELL + 50, y * CELL + 22); break; } }
  for (let t = 0; t < 60; t++) { const x = ri(62, 74), y = ri(44, 56); if (free(x, y, 1, 1, 1)) { deco('well', x * CELL + 12, y * CELL + 12); break; } }
  // Traces de combats antérieurs : cratères et bouts de tranchées
  const oldCraters = [], oldTrench = [];
  for (let t = 0; t < 11; t++) { const x = ri(30, 74), y = ri(6, 93), i = x + y * GW; if (!World.block[i] && !keep[i] && !World.conceal[i]) oldCraters.push([x, y]); }
  for (const [tx, ty] of [[57, 38], [57, 58], [64, 28], [64, 68]]) { const cells = []; for (let k = 0; k < 6; k++) { const i = tx + (ty + k) * GW; if (!World.block[i] && !keep[i]) cells.push(i); } if (cells.length >= 4) oldTrench.push(cells); }
  // Défenses de départ devant chaque QG
  const raw = (type, cx, cy) => { if (inb(cx, cy) && !World.block[cx + cy * GW]) addObs(type, [cx + cy * GW]); };
  for (const yy of [43, 44, 45, 46, 54, 55, 56, 57]) { raw('sandbag', 26, yy); raw('sandbag', M(26), yy); }
  for (const xx of [20, 21, 22, 23]) for (const yy of [40, 60]) { raw('sandbag', xx, yy); raw('sandbag', M(xx), yy); }
  World.navDirty = true;
  if (World.reliefWant) genRelief(seed);
  paintGround(seed);
  for (const [x, y] of oldCraters) both(m => { const wx = (m ? M(x) : x) * CELL + 12, wy = y * CELL + 12; addZone(wx, wy, 20, 0.5); paintCrater(wx, wy, 20); });
  for (const cells of oldTrench) both(m => { const cs = m ? cells.map(i => M(i % GW) + Math.floor(i / GW) * GW) : cells; for (const i of cs) { World.zone[i] = 0.72; World.trench[i] = 1; } paintTrench(cs); });
}

// ---------- Carte « aérodrome » : piste, hangars, tour, dépôt, village. Pas de rivière, pas de symétrie. ----------
const AIRFIELD = { run: [34, 46, 126, 50], taxi: [50, 56, 118, 57], apron: [58, 35, 122, 45], links: [50, 84, 118] };
function genAirfield(seed) {
  const Rn = mulberry32(seed), rr = (a, b) => a + Rn() * (b - a), ri = (a, b) => Math.floor(rr(a, b + 1));
  World.block.fill(0); World.trench.fill(0); World.ford.fill(0); World.conceal.fill(0); World.fields = []; World.deco = []; World.wires = []; World.zone.fill(0); World.resv.fill(0); World.keep.fill(0); World.obstacles = [null]; World.craters = 0;
  for (let i = 0; i < World.riverHW.length; i++) World.riverHW[i] = 0;
  World.hq = [{ cx: 14, cy: 84 }, { cx: GW - 16, cy: 16 }];
  World.pts = [{ cx: 109, cy: 43, name: 'A' }, { cx: 80, cy: 40, name: 'B' }, { cx: 80, cy: 53, name: 'C' }, { cx: 114, cy: 66, name: 'D' }, { cx: 128, cy: 82, name: 'E' }];
  // Variante « duel » (batailles personnalisées seulement) : cinq objectifs placés symétriquement par demi-tour autour du centre, à égale distance des deux bases
  if (World.duel) World.pts = [{ cx: 45, cy: 33, name: 'A' }, { cx: 50, cy: 56, name: 'B' }, { cx: 80, cy: 50, name: 'C' }, { cx: 109, cy: 43, name: 'D' }, { cx: 114, cy: 66, name: 'E' }];
  World.roads = [[[2, 84], [14, 84], [40, 74], [80, 74], [112, 72], [128, 82], [158, 82]], [[80, 74], [80, 58]], [[GW - 16, 16], [126, 24], [112, 34]], [[GW - 16, 16], [150, 50], [128, 82]]];
  const keep = World.keep, K = (x, y) => { if (inb(x, y)) keep[x + y * GW] = 1; };
  const disc = (cx, cy, r) => { for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) if (Math.hypot(x - cx, y - cy) <= r) K(x, y); };
  const rect = (x0, y0, x1, y1) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) K(x, y); };
  for (const h of World.hq) disc(h.cx, h.cy, 11); for (const p of World.pts) disc(p.cx, p.cy, 2.6);
  for (const rd of World.roads) for (let k = 0; k < rd.length - 1; k++) { const [ax, ay] = rd[k], [bx, by] = rd[k + 1], n = Math.ceil(Math.hypot(bx - ax, by - ay) * 2); for (let s = 0; s <= n; s++) disc(ax + (bx - ax) * s / n, ay + (by - ay) * s / n, 1.7); }
  const A = AIRFIELD; rect(A.run[0], A.run[1], A.run[2], A.run[3]); rect(A.taxi[0], A.taxi[1], A.taxi[2], A.taxi[3]); rect(A.apron[0], A.apron[1], A.apron[2], A.apron[3]); for (const x of A.links) rect(x, A.run[3], x + 1, A.taxi[1]);
  const freeAt = (cx, cy, w, h, m) => { for (let y = cy - m; y < cy + h + m; y++) for (let x = cx - m; x < cx + w + m; x++) { if (!inb(x, y)) return false; const i = x + y * GW; if (World.block[i]) return false; if (keep[i] && x >= cx && x < cx + w && y >= cy && y < cy + h) return false; } return true; };
  const bld = (cx, cy, w, h, block, roof) => { if (!freeAt(cx, cy, w, h, 1)) return false; const cells = []; for (let y = cy; y < cy + h; y++) for (let x = cx; x < cx + w; x++) cells.push(x + y * GW); addObs('building', cells, { low: false, hp: block ? 1300 + w * h * 55 : 500 + w * h * 45, roof: roof || '#9b5d45', bx: cx, by: cy, bw: w, bh: h, cover: 0.3, block: !!block }); return true; };
  const one = (type, cx, cy, o) => { if (cx < 1 || cx > GW - 2 || cy < 1 || cy > GH - 2 || !freeAt(cx, cy, 1, 1, 0)) return false; addObs(type, [cx + cy * GW], o); return true; };
  // hangars au nord de l'aire de stationnement, tour et aérogare à l'est
  for (const x of [60, 72, 86, 98]) bld(x, 28, 9, 5, true, '#8e9499');
  bld(113, 37, 4, 4, true, '#a9aca6'); bld(112, 27, 10, 4, true, '#a3a5a0'); bld(52, 37, 4, 3, false, '#74797f'); bld(124, 40, 4, 3, false, '#74797f');
  // dépôt de carburant au sud-est de la piste
  bld(108, 61, 4, 3, false, '#5f6d73'); bld(118, 68, 5, 3, false, '#7d6f5c');
  for (let t = 0; t < 26; t++) { const x = ri(106, 122), y = ri(60, 71); if (Rn() < 0.6) one('barrel', x, y); else one('crate', x, y, { spr: ['ammo', 'repair'][ri(0, 1)] }); }
  // clôture d'enceinte, percée par endroits
  for (let x = 30; x <= 130; x++) for (const y of [24, 72]) if (Rn() > 0.3) one('fence', x, y);
  for (let y = 25; y < 72; y++) for (const x of [30, 130]) if (Rn() > 0.3) one('fence', x, y);
  // village au sud-est, hameau à l'ouest
  const roofs = ['#74797f', '#9b5d45', '#a18d6b', '#7d6f5c', '#5f6d73'], carCols = ['#b23a30', '#2d5f9a', '#d8d6cc', '#3b3d3f', '#c9a227'];
  for (const v of [{ cx: 128, cy: 84, n: 9, r: 9 }, { cx: 42, cy: 14, n: 5, r: 7 }, { cx: 138, cy: 56, n: 3, r: 5 }]) {
    let n = 0; for (let t = 0; t < 160 && n < v.n; t++) { const bw = ri(3, 5), bh = ri(3, 4); if (bld(Math.round(v.cx + rr(-v.r, v.r) - bw / 2), Math.round(v.cy + rr(-v.r, v.r) - bh / 2), bw, bh, false, roofs[ri(0, 4)])) n++; }
    for (let t = 0; t < 14; t++) { const x = Math.round(v.cx + rr(-v.r, v.r)), y = Math.round(v.cy + rr(-v.r, v.r)); if (Rn() < 0.3) one('car', x, y, { col: carCols[ri(0, 4)], hz: Rn() < 0.6, burnt: Rn() < 0.3 }); else if (Rn() < 0.4) one('wall', x, y); }
  }
  // positions de sacs de sable autour de la tour, des hangars et du dépôt
  for (const [px, py] of [[109, 43], [80, 40], [114, 66], [80, 53]]) for (let k = 0; k < 4; k++) { const a = rr(0, TAU), d = rr(4, 6), bx = Math.round(px + Math.cos(a) * d), by = Math.round(py + Math.sin(a) * d), hz = Rn() < 0.5; for (let q = 0; q < 3; q++) { const x = bx + (hz ? q : 0), y = by + (hz ? 0 : q); if (inb(x, y) && !World.block[x + y * GW] && !(y >= A.run[1] && y <= A.run[3])) addObs('sandbag', [x + y * GW]); } }
  // bois : approche couverte depuis le sud-ouest, lisières au nord et au sud
  const wood = (fx, fy, n, sp) => { const tone = Rn() < 0.3 ? 0 : ri(1, 3); for (let k = 0; k < n; k++) { const x = Math.round(fx + rr(-sp, sp)), y = Math.round(fy + rr(-sp, sp)); if (x > 1 && x < GW - 2 && y > 1 && y < GH - 2 && freeAt(x, y, 1, 1, 1)) addObs('tree', [x + y * GW], { rad: rr(20, 31), tone: Rn() < 0.7 ? tone : ri(0, 3) }); } };
  for (const [x, y, n, sp] of [[30, 66, 16, 6], [24, 50, 14, 6], [44, 82, 14, 6], [60, 86, 16, 7], [84, 88, 14, 6], [104, 90, 12, 5], [20, 30, 14, 6], [60, 12, 14, 6], [90, 14, 14, 6], [146, 70, 10, 5], [150, 92, 10, 5], [12, 62, 10, 5], [70, 66, 8, 3], [96, 66, 8, 3], [140, 34, 8, 4]]) wood(x, y, n, sp);
  for (let t = 0; t < 14; t++) { const dx = Rn() < 0.5 ? 1 : 0, dy = 1 - dx; let x = ri(8, 150), y = ri(76, 96); const len = ri(4, 9); for (let k = 0; k < len; k++) { if (Rn() > 0.12) one(Rn() < 0.5 ? 'hedge' : 'wall', x, y); x += dx; y += dy; } }
  for (let t = 0; t < 16; t++) one('rock', ri(4, GW - 5), ri(3, GH - 4));
  // champ de blé au sud de l'enceinte : on s'y dissimule pour approcher
  for (const [fx, fy, fw, fh] of [[46, 76, 14, 7], [92, 76, 12, 6]]) { let ok = true; for (let y = fy; y < fy + fh && ok; y++) for (let x = fx; x < fx + fw; x++) if (World.block[x + y * GW] || keep[x + y * GW]) { ok = false; break; } if (!ok) continue; World.fields.push({ cx: fx, cy: fy, w: fw, h: fh, kind: 'wheat' }); for (let y = fy; y < fy + fh; y++) for (let x = fx; x < fx + fw; x++) World.conceal[x + y * GW] = 1; }
  for (let x = 36; x <= 124; x += 8) World.deco.push({ type: 'pole', x: x * CELL, y: 44 * CELL + 12 });
  World.navDirty = true;
  if (World.reliefWant) genRelief(seed, true);
  paintGround(seed);
}
function paintAirfield(g) {
  const A = AIRFIELD, R = (r, m) => [r[0] * CELL - m, r[1] * CELL - m, (r[2] - r[0] + 1) * CELL + 2 * m, (r[3] - r[1] + 1) * CELL + 2 * m];
  g.globalAlpha = 1; g.fillStyle = '#8b8d86'; g.fillRect(...R(A.apron, 6));   // aire de stationnement en dalles de béton
  g.strokeStyle = 'rgba(60,62,58,0.35)'; g.lineWidth = 1; for (let x = A.apron[0]; x <= A.apron[2] + 1; x += 3) { g.beginPath(); g.moveTo(x * CELL, A.apron[1] * CELL); g.lineTo(x * CELL, (A.apron[3] + 1) * CELL); g.stroke(); }
  g.fillStyle = '#4b4d4f'; g.fillRect(...R(A.taxi, 4)); for (const x of A.links) g.fillRect(x * CELL - 4, A.run[3] * CELL, 2 * CELL + 8, (A.taxi[1] - A.run[3] + 1) * CELL);
  g.fillStyle = '#3d3f42'; g.fillRect(...R(A.run, 8));
  const y0 = A.run[1] * CELL, y1 = (A.run[3] + 1) * CELL, x0 = A.run[0] * CELL, x1 = (A.run[2] + 1) * CELL, ym = (y0 + y1) / 2;
  g.strokeStyle = 'rgba(235,235,225,0.75)'; g.lineWidth = 3; g.setLineDash([46, 34]); g.beginPath(); g.moveTo(x0 + 120, ym); g.lineTo(x1 - 120, ym); g.stroke(); g.setLineDash([]);
  g.lineWidth = 2; g.beginPath(); g.moveTo(x0, y0 + 4); g.lineTo(x1, y0 + 4); g.moveTo(x0, y1 - 4); g.lineTo(x1, y1 - 4); g.stroke();
  g.fillStyle = 'rgba(235,235,225,0.8)'; for (const xe of [x0 + 18, x1 - 78]) for (let k = 0; k < 6; k++) g.fillRect(xe, y0 + 14 + k * ((y1 - y0 - 28) / 5) - 4, 60, 8);   // seuils de piste
  g.strokeStyle = 'rgba(214,180,60,0.7)'; g.lineWidth = 2; g.beginPath(); g.moveTo(A.taxi[0] * CELL, (A.taxi[1] + 1) * CELL); g.lineTo((A.taxi[2] + 1) * CELL, (A.taxi[1] + 1) * CELL); g.stroke();
  g.fillStyle = 'rgba(20,20,20,0.25)'; for (let k = 0; k < 40; k++) g.fillRect(x0 + ((k * 977) % (x1 - x0 - 90)), y0 + 20 + ((k * 331) % (y1 - y0 - 40)), 60 + (k % 5) * 14, 3);   // traces de gomme
}

// ---------- Rendu du sol dans un canevas hors écran ----------
function paintGround(seed) {
  const Rn = mulberry32(seed * 7 + 3), rr = (a, b) => a + Rn() * (b - a);
  const c = World.ground || document.createElement('canvas'); c.width = WORLD_W * GS; c.height = WORLD_H * GS;
  const g = c.getContext('2d'); World.ground = c; World.gctx = g;
  g.setTransform(GS, 0, 0, GS, 0, 0);
  // herbe sèche d'arrière-saison, avec des plaques plus vertes
  g.fillStyle = '#8f8a47'; g.fillRect(0, 0, WORLD_W, WORLD_H);
  const pal = ['#9c9448', '#a59a4a', '#7f8443', '#6f7d40', '#b0a24f', '#86803f', '#5f7a3c'];
  for (let i = 0; i < 1300; i++) { g.globalAlpha = rr(0.05, 0.15); g.fillStyle = pal[Math.floor(rr(0, pal.length))]; g.beginPath(); g.ellipse(rr(0, WORLD_W), rr(0, WORLD_H), rr(30, 180), rr(25, 120), rr(0, 3), 0, TAU); g.fill(); }
  // l'herbe reste verte près de l'eau
  g.globalAlpha = 1; { const gr = g.createLinearGradient(WORLD_W / 2 - 330, 0, WORLD_W / 2 + 330, 0); gr.addColorStop(0, 'rgba(84,120,62,0)'); gr.addColorStop(0.5, 'rgba(84,120,62,0.55)'); gr.addColorStop(1, 'rgba(84,120,62,0)'); g.fillStyle = gr; g.fillRect(WORLD_W / 2 - 330, 0, 660, WORLD_H); }
  // champs et potagers, alignés sur leurs clôtures
  for (const f of World.fields) {
    const x = f.cx * CELL - 6, y = f.cy * CELL - 6, w = f.w * CELL + 12, h = f.h * CELL + 12;
    if (f.kind === 'wheat') { g.fillStyle = '#c9a942'; g.fillRect(x, y, w, h); g.strokeStyle = 'rgba(120,92,30,0.33)'; g.lineWidth = 2; for (let k = y + 4; k < y + h; k += 7) { g.beginPath(); g.moveTo(x, k); g.lineTo(x + w, k); g.stroke(); } g.fillStyle = 'rgba(232,206,110,0.5)'; for (let k = 0; k < w * h / 60; k++) g.fillRect(x + rr(0, w), y + rr(0, h), 2, 5); }
    else if (f.kind === 'hay') { g.fillStyle = '#9fa24f'; g.fillRect(x, y, w, h); g.strokeStyle = 'rgba(70,84,40,0.3)'; g.lineWidth = 5; for (let k = x + 8; k < x + w; k += 18) { g.beginPath(); g.moveTo(k, y); g.lineTo(k, y + h); g.stroke(); } }
    else { g.fillStyle = '#6a5236'; g.fillRect(x, y, w, h); for (let k = y + 5; k < y + h - 3; k += 9) { g.fillStyle = '#4c3a25'; g.fillRect(x + 4, k, w - 8, 4); g.fillStyle = Rn() < 0.5 ? '#5e9440' : '#86a83f'; for (let q = x + 7; q < x + w - 6; q += 7) if (Rn() < 0.8) g.fillRect(q, k - 1, 3.5, 3.5); } }
  }
  // terre battue autour des bases et des villes
  g.globalAlpha = 1;
  const dirt = (x, y, r, a) => { const gr = g.createRadialGradient(x, y, r * 0.2, x, y, r); gr.addColorStop(0, `rgba(122,104,72,${a})`); gr.addColorStop(1, 'rgba(122,104,72,0)'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
  for (const h of World.hq) dirt(h.cx * CELL, h.cy * CELL, 330, 0.75);
  for (const p of World.pts) dirt(p.cx * CELL, p.cy * CELL, 240, 0.4);
  // sentiers : chaque bâtiment est relié à la route la plus proche
  g.lineCap = 'round'; g.lineJoin = 'round';
  for (const o of World.obstacles) {
    if (!o || o.type !== 'building') continue; let bx = 0, by = 0, bd = 1e12;
    for (const rd of World.roads) for (let k = 0; k < rd.length - 1; k++) for (let q = 0; q <= 10; q++) { const x = (rd[k][0] + (rd[k + 1][0] - rd[k][0]) * q / 10) * CELL, y = (rd[k][1] + (rd[k + 1][1] - rd[k][1]) * q / 10) * CELL, d = dist2(x, y, o.x, o.y); if (d < bd) { bd = d; bx = x; by = y; } }
    if (bd > 520 * 520) continue; const mx = (o.x + bx) / 2 + rr(-26, 26), my = (o.y + by) / 2 + rr(-26, 26);
    for (const ps of [[11, 'rgba(104,88,58,0.55)'], [6, 'rgba(140,121,84,0.6)']]) { g.lineWidth = ps[0]; g.strokeStyle = ps[1]; g.beginPath(); g.moveTo(o.x, o.y); g.quadraticCurveTo(mx, my, bx, by); g.stroke(); }
  }
  if (World.map !== 'airfield') {   // rivière, gués
  const edge = sgn => { const pts = []; for (let cy = 0; cy < GH; cy++) pts.push([WORLD_W / 2 + sgn * World.riverHW[cy] * CELL, cy * CELL + CELL / 2]); return pts; };
  const L = edge(-1), Rg = edge(1), trace = () => { g.beginPath(); g.moveTo(L[0][0], 0); for (let k = 0; k < L.length - 1; k++) g.quadraticCurveTo(L[k][0], L[k][1], (L[k][0] + L[k + 1][0]) / 2, (L[k][1] + L[k + 1][1]) / 2); g.lineTo(L[GH - 1][0], WORLD_H); g.lineTo(Rg[GH - 1][0], WORLD_H); for (let k = GH - 1; k > 0; k--) g.quadraticCurveTo(Rg[k][0], Rg[k][1], (Rg[k][0] + Rg[k - 1][0]) / 2, (Rg[k][1] + Rg[k - 1][1]) / 2); g.lineTo(Rg[0][0], 0); g.closePath(); };
  trace(); g.strokeStyle = '#4c5a32'; g.lineWidth = 16; g.stroke(); g.strokeStyle = '#6e6444'; g.lineWidth = 7; g.stroke();
  g.fillStyle = '#3e6f86'; g.fill();
  g.save(); trace(); g.clip();
  { const gr = g.createLinearGradient(WORLD_W / 2 - 60, 0, WORLD_W / 2 + 60, 0); gr.addColorStop(0, 'rgba(30,52,60,0.45)'); gr.addColorStop(0.5, 'rgba(90,150,170,0.25)'); gr.addColorStop(1, 'rgba(30,52,60,0.45)'); g.fillStyle = gr; g.fillRect(WORLD_W / 2 - 80, 0, 160, WORLD_H); }
  g.strokeStyle = 'rgba(190,225,235,0.35)'; g.lineWidth = 1.5; for (let k = 0; k < 420; k++) { const x = WORLD_W / 2 + rr(-55, 55), y = rr(0, WORLD_H), l = rr(8, 22); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + rr(-4, 4), y + l / 2, x, y + l); g.stroke(); }
  g.restore();
  // gués : eau peu profonde sur lit de galets, rampes de terre de chaque côté
  for (const fy of [33, 64]) {
    const y0 = fy * CELL, y1 = (fy + 4) * CELL, xc = WORLD_W / 2;
    for (const sd of [-1, 1]) { const gr = g.createLinearGradient(xc + sd * 60, 0, xc + sd * 230, 0); gr.addColorStop(0, 'rgba(118,100,68,0.8)'); gr.addColorStop(1, 'rgba(118,100,68,0)'); g.fillStyle = gr; g.fillRect(Math.min(xc + sd * 60, xc + sd * 230), y0 + 8, 170, y1 - y0 - 16); }
    g.save(); trace(); g.clip();
    g.fillStyle = 'rgba(176,186,160,0.62)'; g.fillRect(xc - 90, y0, 180, y1 - y0);
    for (let k = 0; k < 150; k++) { g.fillStyle = ['#8c8f86', '#a3a59b', '#74776f'][Math.floor(rr(0, 3))]; g.beginPath(); g.ellipse(xc + rr(-66, 66), rr(y0 + 3, y1 - 3), rr(2, 5.5), rr(1.6, 4), rr(0, 3), 0, TAU); g.fill(); }
    g.strokeStyle = 'rgba(235,245,245,0.5)'; g.lineWidth = 1.5; for (let k = 0; k < 26; k++) { const x = xc + rr(-62, 62), y = rr(y0, y1); g.beginPath(); g.moveTo(x - 6, y); g.quadraticCurveTo(x, y + 3, x + 6, y); g.stroke(); }
    g.restore();
  }
  }
  if (World.map === 'airfield') paintAirfield(g);
  // routes
  for (const pass of [[40, '#6e5f43', 0.9], [32, '#927f5b', 1], [3, '#7c6b4a', 0.5]]) {
    g.lineWidth = pass[0]; g.strokeStyle = pass[1]; g.globalAlpha = pass[2];
    for (const off of pass[0] === 3 ? [-8, 8] : [0]) for (const rd of World.roads) { g.beginPath(); rd.forEach((p, i) => { const x = p[0] * CELL, y = p[1] * CELL + off; i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke(); }
  }
  g.globalAlpha = 1; g.lineCap = 'butt';
  // ponts de bois
  for (const by of World.map === 'airfield' ? [] : [19, 50, 81]) {
    const x0 = WORLD_W / 2 - 3.6 * CELL, x1 = WORLD_W / 2 + 3.6 * CELL, y0 = (by - 1) * CELL - 2, y1 = (by + 2) * CELL + 2;
    g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(x0 + 5, y0 + 8, x1 - x0, y1 - y0);
    g.fillStyle = '#8c6c44'; g.fillRect(x0, y0, x1 - x0, y1 - y0);
    for (let x = x0; x < x1; x += 9) { g.fillStyle = Rn() < 0.5 ? '#7d5f3a' : '#99774b'; g.fillRect(x + 0.5, y0, 8, y1 - y0); } g.strokeStyle = 'rgba(40,28,16,0.55)'; g.lineWidth = 1; for (let x = x0; x <= x1; x += 9) { g.beginPath(); g.moveTo(x, y0); g.lineTo(x, y1); g.stroke(); }
    for (const y of [y0, y1]) { g.strokeStyle = '#1c1a17'; g.lineWidth = 8; g.beginPath(); g.moveTo(x0 - 4, y); g.lineTo(x1 + 4, y); g.stroke(); g.strokeStyle = '#5d4326'; g.lineWidth = 4.5; g.stroke(); }
  }
  for (let i = 0; i < 9000; i++) { g.globalAlpha = rr(0.05, 0.16); g.fillStyle = Rn() < 0.5 ? '#3f4a24' : '#c9c07a'; const sz = rr(1.5, 4); g.fillRect(rr(0, WORLD_W), rr(0, WORLD_H), sz, sz); }
  g.globalAlpha = 1;
  if (World.theme && World.theme !== 'autumn') paintTheme(g, seed, World.theme);
  if (World.relief) paintRelief(g);
  if (World.snow) paintSnow(g, seed);
}
// Terrains : le sol d'automne est reteinté, puis reçoit ses détails propres (herbe drue, flaques et ornières, dunes et cailloux)
function paintTheme(g, seed, th) {
  const Rn = mulberry32(seed + 131), rr = (a, b) => a + Rn() * (b - a), blob = (n, cols, a0, a1, w0, w1) => { for (let i = 0; i < n; i++) { g.globalAlpha = rr(a0, a1); g.fillStyle = cols[Math.floor(Rn() * cols.length)]; g.beginPath(); g.ellipse(rr(0, WORLD_W), rr(0, WORLD_H), rr(w0, w1), rr(w0, w1) * rr(0.35, 0.6), rr(0, 3.14), 0, 6.283); g.fill(); } };
  if (th === 'summer') { g.globalAlpha = 0.42; g.fillStyle = '#5b9a3c'; g.fillRect(0, 0, WORLD_W, WORLD_H); blob(420, ['#6fae48', '#4c8a34', '#7fbb55'], 0.08, 0.2, 30, 120); for (let i = 0; i < 2600; i++) { g.globalAlpha = rr(0.15, 0.4); g.fillStyle = Rn() < 0.12 ? '#f1e36a' : Rn() < 0.2 ? '#e8e8e8' : '#3f7a2c'; const s = rr(1.5, 3.2); g.fillRect(rr(0, WORLD_W), rr(0, WORLD_H), s, s); } }
  else if (th === 'mud') { g.globalAlpha = 0.46; g.fillStyle = '#6a5638'; g.fillRect(0, 0, WORLD_W, WORLD_H); blob(360, ['#5a4a30', '#77643f', '#4f4a36'], 0.1, 0.24, 30, 130); blob(150, ['#4a5560', '#3f4a52'], 0.3, 0.5, 10, 34); g.strokeStyle = '#3f3423'; for (let i = 0; i < 260; i++) { g.globalAlpha = rr(0.12, 0.3); g.lineWidth = rr(1.5, 3); const x = rr(0, WORLD_W), y = rr(0, WORLD_H), a = rr(0, 3.14), l = rr(30, 110); g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.moveTo(x + 7, y + 4); g.lineTo(x + 7 + Math.cos(a) * l, y + 4 + Math.sin(a) * l); g.stroke(); } }
  else if (th === 'desert') { g.globalAlpha = 0.7; g.fillStyle = '#d8b878'; g.fillRect(0, 0, WORLD_W, WORLD_H); blob(300, ['#e6c98a', '#c9a565', '#f0d9a0'], 0.12, 0.3, 50, 190); g.strokeStyle = '#b8935a'; for (let i = 0; i < 420; i++) { g.globalAlpha = rr(0.1, 0.25); g.lineWidth = 1.5; const x = rr(0, WORLD_W), y = rr(0, WORLD_H), l = rr(40, 140); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l / 2, y - rr(4, 12), x + l, y); g.stroke(); } for (let i = 0; i < 2200; i++) { g.globalAlpha = rr(0.2, 0.5); g.fillStyle = Rn() < 0.5 ? '#8d7a5a' : '#a58f62'; const s = rr(1.5, 3.5); g.fillRect(rr(0, WORLD_W), rr(0, WORLD_H), s, s); } }
  g.globalAlpha = 1;
}
// Hiver : un manteau de neige inégal sur tout le terrain. Les traces de combat viendront ensuite le noircir.
function paintSnow(g, seed) {
  const Rn = mulberry32(seed + 77), rr = (a, b) => a + Rn() * (b - a);
  g.globalAlpha = 0.66; g.fillStyle = '#e9eef2'; g.fillRect(0, 0, WORLD_W, WORLD_H);
  for (let i = 0; i < 520; i++) { g.globalAlpha = rr(0.08, 0.2); g.fillStyle = Rn() < 0.6 ? '#ffffff' : '#c3ccd6'; g.beginPath(); g.ellipse(rr(0, WORLD_W), rr(0, WORLD_H), rr(30, 130), rr(16, 60), rr(0, 3.14), 0, 6.283); g.fill(); }
  for (let i = 0; i < 2600; i++) { g.globalAlpha = rr(0.1, 0.3); g.fillStyle = '#7f8a78'; const s = rr(1.5, 3.5); g.fillRect(rr(0, WORLD_W), rr(0, WORLD_H), s, s); }   // touffes d'herbe qui dépassent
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
  // boisage : planches le long des parois
  g.strokeStyle = '#7a5c38'; g.lineWidth = 2;
  for (let k = 0; k < cells.length; k++) {
    const i = cells[k], n = cells[Math.min(cells.length - 1, k + 1)], p = cells[Math.max(0, k - 1)], a = Math.atan2(cellY(n) - cellY(p), cellX(n) - cellX(p)), px = -Math.sin(a), py = Math.cos(a);
    for (const off of [-8, 0, 8]) for (const sd of [-1, 1]) { const x = cellX(i) + Math.cos(a) * off + px * sd * 8.5, y = cellY(i) + Math.sin(a) * off + py * sd * 8.5; g.beginPath(); g.moveTo(x - px * 2.5, y - py * 2.5); g.lineTo(x + px * 2.5, y + py * 2.5); g.stroke(); }
  }
}
function paintPlank(i) {
  const g = World.gctx; if (!g) return; const x = cellX(i), y = cellY(i);
  g.fillStyle = '#1c1a17'; g.fillRect(x - 16, y - 16, 32, 32);
  for (let k = 0; k < 4; k++) { g.fillStyle = k % 2 ? '#8c6c44' : '#9c7a4e'; g.fillRect(x - 14, y - 14 + k * 7.2, 28, 6.4); }
}
// Traces de roues et de chenilles laissées dans l'herbe
function paintTrack(x0, y0, x1, y1, half) {
  const g = World.gctx; if (!g) return; const d = Math.hypot(x1 - x0, y1 - y0) || 1, px = -(y1 - y0) / d * half, py = (x1 - x0) / d * half;
  g.strokeStyle = 'rgba(52,44,30,0.16)'; g.lineWidth = 3.4; g.lineCap = 'butt';
  for (const sd of [-1, 1]) { g.beginPath(); g.moveTo(x0 + px * sd, y0 + py * sd); g.lineTo(x1 + px * sd, y1 + py * sd); g.stroke(); }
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
