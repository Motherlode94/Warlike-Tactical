'use strict';
// ============================================================
//  Entités : unités, combat, couverts, blessés, projectiles
// ============================================================
const G = { fsm: { trans: 0, blocked: 0, to: {}, block: {} }, units: [], byId: new Map(), projs: [], fx: [], tracers: [], points: [], teams: [], time: 0, nextId: 1, over: null,
  sel: [], squads: [], nextSq: 1, hash: new Map(), pathBudget: 0, msgs: [], reveal: false, paused: false, view: 0 };
const HCELL = 96;

function rebuildHash() {
  const h = G.hash; h.clear();
  for (const u of G.units) { if (u.dead) continue; const k = Math.floor(u.x / HCELL) + Math.floor(u.y / HCELL) * 1000; let a = h.get(k); if (!a) { a = []; h.set(k, a); } a.push(u); }
}
function forNear(x, y, r, fn) {
  const x0 = Math.max(0, Math.floor((x - r) / HCELL)), x1 = Math.floor((x + r) / HCELL), y0 = Math.max(0, Math.floor((y - r) / HCELL)), y1 = Math.floor((y + r) / HCELL);
  for (let yy = y0; yy <= y1; yy++) for (let xx = x0; xx <= x1; xx++) { const a = G.hash.get(xx + yy * 1000); if (a) for (let i = 0; i < a.length; i++) fn(a[i]); }
}
const visibleTo = (e, team) => G.time - e.seenAt[team] < 0.7;
function armorMult(ap, armor) { ap = ap || 0; return ap >= armor ? 1 : Math.pow(0.28, armor - ap); }
function say(text, cls) { G.msgs.push({ text, cls: cls || '', t: G.time }); if (G.msgs.length > 6) G.msgs.shift(); }

// ---------- Création ----------
function footprint(def, x, y, rot) {
  let fw = def.fw || 0, fh = def.fh || 0; if (rot) { const t = fw; fw = fh; fh = t; }
  const cx0 = Math.round(x / CELL - fw / 2), cy0 = Math.round(y / CELL - fh / 2), cells = [];
  for (let yy = 0; yy < fh; yy++) for (let xx = 0; xx < fw; xx++) cells.push({ cx: cx0 + xx, cy: cy0 + yy });
  return { cells, x: (cx0 + fw / 2) * CELL, y: (cy0 + fh / 2) * CELL, fw, fh };
}
function spawnUnit(type, team, x, y, o) {
  const d = UNITS[type];
  const u = { id: G.nextId++, type, def: d, team, kind: d.kind, x, y, ang: G.teams[team].dir < 0 ? Math.PI : 0, r: d.r, hp: d.hp, maxHp: d.hp,
    ammo: d.ammo || 0, cargo: d.cargo || 0, grenades: d.grenades || 0, smoke: d.smoke || 0, vx: 0, vy: 0, path: null, pi: 0, want: null, order: null, moving: false,
    target: null, cd: d.weapons.map(() => rand(0, 0.5)), bl: d.weapons.map(w => WEAPONS[w].burst || 1), sup: 0, prone: false,
    scanT: Math.random() * 0.4, roleT: Math.random() * 0.5, seenAt: [-9, -9, -9, -9], everSeen: [false, false, false, false], lastHitT: -9, fireT: -9, hitFrom: null,
    coverCell: -1, coverT: 0, coverGo: false, inCover: 0, down: false, dead: false, stuck: 0, stuckN: 0, anim: Math.random() * 10,
    grenT: rand(4, 9), battery: d.battery || 0, manualT: -9, engT: -9, queue: null, rot: 0, flash: 0 };
  if (o) Object.assign(u, o);
  if (d.hq || d.prod) { u.queue = []; u.rally = null; }
  if (d.tent || d.hq) u.patients = [];
  if (d.carry) u.pax = [];
  if (d.ambulance) u.load = [];
  G.units.push(u); logBorn(u); G.byId.set(u.id, u);
  if (d.kind === 'struct' && d.fw) {
    const f = footprint(d, x, y, u.rot); u.x = f.x; u.y = f.y;
    const cells = f.cells.filter(c => inb(c.cx, c.cy)).map(c => c.cx + c.cy * GW);
    const ob = addObs('struct', cells, { low: !!d.low, hp: Infinity, cover: 0.6, unit: u }); u.obsId = ob.id;
    evictFrom(cells);
  }
  return u;
}
function evictFrom(cells) {
  const set = new Set(cells);
  for (const u of G.units) {
    if (u.dead || u.kind === 'struct' || u.kind === 'air') continue;
    const i = cellIdx(u.x, u.y); if (!set.has(i)) continue;
    const f = nearestFree(Math.floor(u.x / CELL), Math.floor(u.y / CELL), false); if (f >= 0) { u.x = cellX(f); u.y = cellY(f); u.path = null; }
  }
}
function teamHQ(team, near) {
  let best = null, bd = 1e12;
  for (const u of G.units) { if (u.dead || u.team !== team || !u.def.hq) continue; const d = near ? dist2(u.x, u.y, near.x, near.y) : -u.maxHp + u.id; if (d < bd) { bd = d; best = u; } }
  return best;
}

// ---------- Ordres ----------
function releaseCover(u) { if (u.coverCell >= 0) { if (World.resv[u.coverCell] === u.id) World.resv[u.coverCell] = 0; u.coverCell = -1; } u.coverGo = false; }
function orderMove(u, x, y, type) {
  if (u.kind === 'struct' || u.inV) return; if (u.inB) leaveBuilding(u); releaseCover(u);
  u.order = { type: type || 'move', x: clamp(x, 10, WORLD_W - 10), y: clamp(y, 10, WORLD_H - 10) }; u.home = null; u.pinned = null;
  u.engaged = false; u.stuckN = 0; u.healT = null; u.busy = false; u.secure = null; u.bq = null; u.fetch = null; if (u.aid) endAid(u);
  if (u.kind !== 'air') { u.want = { x: u.order.x, y: u.order.y }; u.path = null; }
}
function orderAttack(u, t) {
  if (u.kind === 'struct' || u.inV) return; if (u.inB && dist(u.x, u.y, t.x, t.y) > rangeVs(u, t)) leaveBuilding(u); releaseCover(u);
  u.order = { type: 'attack', target: t }; u.repT = 0; u.stuckN = 0; u.healT = null; u.busy = false; u.path = null; u.want = null; u.secure = null; u.bq = null;
}
function orderBuild(u, site, queue) { if (u.inV) return; if (u.inB) leaveBuilding(u); releaseCover(u); u.order = { type: 'build', site }; u.path = null; u.want = null; u.stuckN = 0; u.secure = null; u.bq = queue || null; }
function orderStop(u) { u.order = null; u.path = null; u.want = null; u.coverGo = false; u.secure = null; u.bq = null; }
function threatPoint(u) {
  if (u.target && !u.target.dead) return u.target;
  if (u.hitFrom && !u.hitFrom.dead && G.time - u.lastHitT < 8) return u.hitFrom;
  if (u.watch) return u.watch;              // secteur de surveillance fixé par le joueur
  if (u.secure) return u.secure.out;        // zone sécurisée : chacun surveille son secteur, vers l'extérieur
  return G.teams[u.team].front;
}
// Fumigène : jeté entre soi et le tireur par celui qui en a encore, s'il n'y a pas déjà un écran à cet endroit
function popSmoke(u, th) {
  if (u.kind !== 'inf' || u.inB) return false; const a = Math.atan2(th.y - u.y, th.x - u.x), x = u.x + Math.cos(a) * 48, y = u.y + Math.sin(a) * 48;
  for (const m of G.smokes) if (dist(m.x, m.y, x, y) < 95) return false;
  let who = u.smoke > 0 ? u : null; if (!who) forNear(u.x, u.y, 70, e => { if (!who && e.team === u.team && e.kind === 'inf' && !e.dead && !e.down && e.smoke > 0 && dist(e.x, e.y, u.x, u.y) < 70) who = e; });
  if (!who) return false; who.smoke--;
  G.smokes.push({ x, y, r: 58, t: 0, T: 16, team: u.team, seed: Math.random() }); G.teams[u.team].smokes = (G.teams[u.team].smokes || 0) + 1; Sfx.at('click', x, y);
  return true;
}
function seekCover(u, cx, cy, rad, th, st) {
  if (u.kind === 'inf' && !stEnter(u, st || 'cover', 3)) return false;   // un comportement plus prioritaire est en cours
  let i = findCover(u, cx, cy, rad, th.x, th.y);
  if (i < 0 && G.time - Math.max(u.fireT || -9, u.lastHitT || -9) < 2.5) {   // sous le feu et pas de poste de tir abrité : on se cache d'abord
    i = findCover(u, cx, cy, Math.max(rad, 130), th.x, th.y, true);
    if (i < 0) i = findCover(u, cx, cy, 240, th.x, th.y, true);   // rien tout près : on décroche vers un abri plus lointain
    if (i < 0 || dist(cx, cy, cellX(i), cellY(i)) > 120) popSmoke(u, th);   // long trajet à découvert, ou rien du tout : fumigène
    if (i < 0) { u.proneT = G.time + 3.5; return false; }   // rien du tout : à plat ventre
  }
  if (i < 0) return false;
  if (i === u.coverCell && dist(u.x, u.y, cellX(i), cellY(i)) < 8) return true;
  releaseCover(u); u.coverCell = i; World.resv[i] = u.id;
  u.want = { x: cellX(i), y: cellY(i) }; u.path = null; u.coverGo = true;
  return true;
}

// ---------- Acquisition de cible ----------
function wOK(w, e) {
  if (e.kind === 'air') return !!(w.aa || w.airOnly);
  if (w.airOnly) return false;
  if (w.vsHard && e.kind === 'inf') return false;
  if (w.softOnly && e.kind !== 'inf') return false;
  return armorMult(w.ap, e.def.armor) >= 0.06;
}
function rangeVs(u, t) { let r = 0; for (const n of u.def.weapons) { const w = WEAPONS[n]; if (wOK(w, t)) { r = w.range; break; } } return r * altK(u, t); }
// Altitude : on porte un peu plus loin vers le bas, un peu moins vers le haut (1 % par mètre, de − 6 % à + 12 %)
function altK(u, t) { return World.relief && !G.ablAlt && u.kind !== 'air' && t.kind !== 'air' ? 1 + clamp((elevAt(u.x, u.y) - elevAt(t.x, t.y)) * RELIEF.rangeK, -0.06, 0.12) : 1; }
function acquire(u) {
  const ws = u.def.weapons; if (!ws.length) { u.target = null; return; }
  if (u.noGun) return;   // plus de tireur valide à bord
  if (u.holdFire && G.time - u.lastHitT > 4) { u.target = null; return; }   // feu retenu : on ne tire que si l'on vient d'être touché
  const w0 = WEAPONS[ws[0]]; let maxR = 0; for (const n of ws) maxR = Math.max(maxR, WEAPONS[n].range);
  const indirect = !!w0.indirect, R = indirect ? maxR : Math.max(maxR, Math.min(u.def.vision || 0, maxR + 90));
  const cur = u.target, team = u.team; let best = null, bs = -1e9;
  forNear(u.x, u.y, R, e => {
    if (e.team === team || e.dead || e.down || e.inV || e.abandoned || e.def.strike || e.type === 'site') return;
    if (G.time - e.seenAt[team] > 0.7) return;
    const d = dist(u.x, u.y, e.x, e.y); if (d > R) return;
    let ok = false, pw = false; for (let i = 0; i < ws.length; i++) if (wOK(WEAPONS[ws[i]], e)) { ok = true; if (i === 0) pw = true; }
    if (!ok) return;
    let s;
    if (indirect) { if (d < w0.minRange || e.kind === 'air') return; s = -d * 0.15 + (e.kind === 'struct' ? 70 : e.kind === 'veh' ? 40 : 0) + (e.moving ? -90 : 30) + (e === cur ? 50 : 0); }
    else { s = -d + (pw ? 120 : 0) + (e.kind === 'struct' ? -140 : 0) + (e === cur ? 40 : 0) + (e.target === u ? 30 : 0) + (e.def.kamikaze ? 220 : 0) + (d <= maxR ? 100 : 0) + (e.def.mine ? -60 : 0) + (u.kind === 'veh' && e.def.at ? 170 : 0); }
    if (u.supT > G.time && e === u.supFoe) s += 150;   // feu de couverture : celui qui a touché le camarade d'abord
    if (s > bs) { bs = s; best = e; }
  });
  const f = u.order && u.order.type === 'attack' ? u.order.target : null;
  if (f && !f.dead && !f.down && (visibleTo(f, team) || indirect)) best = f;
  u.target = best;
}

// ---------- Combat ----------
function combat(u, dt) {
  const ws = u.def.weapons, cd = u.cd; for (let i = 0; i < cd.length; i++) cd[i] -= dt;
  if (u.holdFire && G.time - u.lastHitT > 4) { u.target = null; return; }
  const t = u.target; if (!t) return;
  if (t.dead || t.down) { u.target = null; return; }
  if ((u.aid && u.aid.phase !== 'go') || u.carry || (u.def.launcher && (!u.armed || u.swT > 0))) return;   // console en main : pas de tir   // on ne tire pas en traînant ou en soignant un camarade
  const d = dist(u.x, u.y, t.x, t.y), a = Math.atan2(t.y - u.y, t.x - u.x);
  const w0 = WEAPONS[ws[0]];
  if (u.kind === 'inf') { if (d <= w0.range * 1.1 || !u.moving) u.ang = turnToward(u.ang, a, 10 * dt); }
  else if (u.kind === 'veh') { if (!u.moving && d <= rangeVs(u, t) * 1.05) u.ang = turnToward(u.ang, a, u.def.turn * dt); }
  else if (u.kind === 'struct') u.ang = a;
  if (u.def.turret) u.tur = turnToward(u.tur === undefined ? u.ang : u.tur, a, 2.8 * dt);
  let losDone = false, blocked = false, cover = 0, hx = 0, hy = 0;
  for (let i = 0; i < ws.length; i++) {
    const w = WEAPONS[ws[i]];
    if (cd[i] > 0 || !wOK(w, t) || d > w.range * (World.relief ? altK(u, t) : 1) || (w.minRange && d < w.minRange)) continue;
    if (w.still && u.moving) continue;
    if (u.inV && w.proj) continue;   // pas de roquette ni d'obus tirés de l'intérieur
    if (u.gunOut && i === 0) continue;   // armement principal hors service
    if (w.face && Math.abs(angDiff(u.def.turret ? u.tur : u.ang, a)) > 0.14) continue;
    if (u.def.ammo && u.ammo < w.use) continue;
    if (!w.indirect && t.kind !== 'air' && u.kind !== 'air') {
      if (!losDone) { const r = ray(u.x, u.y, t.x, t.y, u.obsId, t.obsId); blocked = r.blocked; cover = r.cover; hx = r.hx; hy = r.hy; losDone = true; }
      if (blocked) { u.noLos = G.time; continue; }
    }
    fireWeapon(u, i, w, t, d, a, cover, hx, hy);
  }
  // grenades : on déloge l'ennemi retranché
  if (u.grenades > 0 && !u.inV && t.kind === 'inf' && d > 45 && d < 115 && G.time > u.grenT && !u.moving && (t.inCover > 0.3 || Math.random() < 0.15) && !(losDone ? blocked : ray(u.x, u.y, t.x, t.y, u.obsId, t.obsId).blocked)) {
    u.grenades--; u.grenT = G.time + rand(7, 11);
    const tx = t.x + rand(-14, 14), ty = t.y + rand(-14, 14);
    G.projs.push({ kind: 'grenade', x: u.x, y: u.y, sx: u.x, sy: u.y, tx, ty, team: u.team, owner: u, dmg: 100, ap: 0, splash: 42, t: 0, T: 0.55 + d / 260 });
    forNear(tx, ty, 70, e => {   // les soldats visés tentent de s'écarter
      if (e.kind !== 'inf' || e.dead || e.down || e.team === u.team || e.prone || Math.random() > 0.55 || dist(e.x, e.y, tx, ty) > 60) return;
      const aa = Math.atan2(e.y - ty, e.x - tx) + rand(-0.5, 0.5), nx = e.x + Math.cos(aa) * 58, ny = e.y + Math.sin(aa) * 58, ci = cellIdx(nx, ny);
      if (ci >= 0 && !World.block[ci]) { releaseCover(e); e.want = { x: nx, y: ny }; e.path = null; e.coverGo = true; e.coverT = G.time + 2.5; }
    });
  }
}
function fireWeapon(u, i, w, t, d, a, cover, hx, hy) {
  const mx = u.x + Math.cos(a) * (Math.min(u.r, 30) + 5), my = u.y + Math.sin(a) * (Math.min(u.r, 30) + 5);
  if (u.def.ammo) u.ammo = Math.max(0, u.ammo - w.use);
  Sfx.at(w.snd, u.x, u.y); u.flash = 0.07; u.shotT = G.time;
  if (w.burst) { u.bl[i]--; if (u.bl[i] <= 0) { u.bl[i] = w.burst; u.cd[i] = w.burstCd * rand(0.85, 1.2); } else u.cd[i] = w.cd; }
  else u.cd[i] = w.cd * rand(0.9, 1.15);
  if (w.proj) { if ((w.proj === 'rocket' || w.proj === 'missile') && u.kind !== 'air') { for (let k = 0; k < G.teams.length; k++) if (k !== u.team) { u.seenAt[k] = G.time + 1.6; u.everSeen[k] = true; } }   // flamme et fumée du départ : on sait d'où ça vient
    spawnProj(w, u, t, mx, my, d); addFx('muzzle', mx, my, { rot: a, life: 0.1, s: 0.42 }); muzzleFx(w, mx, my, a, u); return; }
  let ch = w.acc * (1 - 0.55 * u.sup) * (1 - 0.3 * d / w.range) * (1 + 0.07 * (u.rank || 0));
  if (u.kind === 'inf') { ch *= condAcc(u); if (u.crouch && !u.moving) ch *= 1.05; }
  if (u.inV) ch *= 0.5; else if (u.kind === 'inf' && u.moving) ch *= 0.5;   // tir par une meurtrière ou une portière : peu précis
  if (t.kind === 'inf') {
    const zi = cellIdx(t.x, t.y), z = zi >= 0 && d > 60 ? World.zone[zi] : 0; if (z > cover) cover = z;
    if (t.inB && cover < 0.68) cover = 0.68;   // à l'abri derrière une fenêtre
    if (!t.inB && !t.inV) { const hc = hullCover(u.x, u.y, t.x, t.y, u.inV || u); if (hc && hc.c > cover) { cover = hc.c; hx = hc.x + rand(-8, 8); hy = hc.y + rand(-8, 8); } }   // caisse de véhicule ou épave entre le tireur et lui : la géométrie décide, pas la proximité
    ch *= (1 - cover); if (t.prone) ch *= 0.6; else if (t.crouch) ch *= 0.82;   // cible plus petite : moins souvent touchée, jamais protégée
  } else if (t.kind === 'air') ch *= w.aa * (t.def.kamikaze ? 0.5 : 1);
  else ch = Math.min(0.95, ch * 1.35);
  const hit = Math.random() < ch; let ex = t.x, ey = t.y;
  if (t.kind === 'inf') { t.sup = Math.min(1, t.sup + w.sup * (hit ? 1.3 : 1) * (u.supT > G.time ? 1.6 : 1)); t.fireT = G.time; if (!t.hitFrom || t.hitFrom.dead || G.time - t.lastHitT > 3) { t.hitFrom = u; } }
  let ifx = null;   // effet d'impact, déclenché quand la balle arrive
  const hitDmg = hit ? w.dmg * armorMult(w.ap, t.def.armor) : 0;   // appliqués quand la balle arrive, pas au départ du coup
  if (hit) { if (t.kind === 'inf') { if (Math.random() < 0.5) ifx = 'flesh'; } else if (t.kind !== 'air' || Math.random() < 0.5) { ifx = 'metal'; ex += rand(-6, 6); ey += rand(-6, 6); } }
  else if (cover > 0.3 && hx && Math.random() < cover) { ex = hx; ey = hy; ifx = 'stone'; }
  else { const o = rand(0, TAU), m = rand(8, 24), k = rand(1.0, 1.22); ex = u.x + (t.x + Math.cos(o) * m - u.x) * k; ey = u.y + (t.y + Math.sin(o) * m - u.y) * k; if (t.kind !== 'air' && Math.random() < 0.6) ifx = 'dirt'; }
  // la balle : un trait lumineux qui part de la bouche du canon et file jusqu'au point d'impact
  const bd = Math.hypot(ex - mx, ey - my);
  if (G.tracers.length < 500) G.tracers.push({ x1: mx, y1: my, x2: ex, y2: ey, d: bd, t: 0, T: Math.max(0.05, bd / (w.heavy ? 1500 : 1250)), heavy: !!w.heavy, team: u.team, fx: ifx, a, hit: hit ? { t, dmg: hitDmg, src: u } : null });
  else { if (hit) damage(t, hitDmg, u, false); if (ifx) hitFx(ifx, ex, ey, a); }
  if (Math.random() < (w.heavy ? 0.9 : 0.5)) addFx('muzzle', mx, my, { rot: a, life: 0.06, s: w.heavy ? 0.3 : 0.2 });
}
function spawnProj(w, u, t, mx, my, d) {
  const p = { spr: w.projSpr, kind: w.proj, x: mx, y: my, sx: mx, sy: my, tx: t.x, ty: t.y, target: t, team: u.team, owner: u, dmg: w.dmg, ap: w.ap || 0, splash: w.splash || 0, t: 0, trail: 0, air: t.kind === 'air' };
  if (w.proj === 'shell') { const sc = 5 + d * 0.025; p.tx += rand(-sc, sc); p.ty += rand(-sc, sc); p.speed = 1100; }
  else if (w.proj === 'arty') { const sc = w.scatter * (0.35 + d / w.range); const o = rand(0, TAU), m = Math.sqrt(Math.random()) * sc; p.tx += Math.cos(o) * m; p.ty += Math.sin(o) * m; p.T = 1.5 + d / 420; p.target = null;
    if (World.relief && !G.ablArc) { const k = reliefArc(mx, my, p.tx, p.ty, w.arc || (w.range < 560 ? RELIEF.arcHigh : RELIEF.arcLow)); if (k < 1) { p.tx = mx + (p.tx - mx) * k; p.ty = my + (p.ty - my) * k; p.T = 0.6 + (p.T - 0.6) * k; p.crest = true; G.teams[u.team].crestHits = (G.teams[u.team].crestHits || 0) + 1; } } }   // la trajectoire courbe touche une crête : l'obus tombe dessus
  else if (w.proj === 'rocket') { p.speed = 430; p.homing = t.kind !== 'inf'; if (!p.homing) { p.tx += rand(-10, 10); p.ty += rand(-10, 10); } }
  else if (w.proj === 'missile') { p.speed = 560; p.homing = true; }
  G.projs.push(p);
}
function updateProjs(dt) {
  for (const p of G.projs) {
    if (p.T) {   // trajectoire en cloche : obus d'artillerie, grenade, bombe
      p.t += dt; const f = Math.min(1, p.t / p.T); p.x = p.sx + (p.tx - p.sx) * f; p.y = p.sy + (p.ty - p.sy) * f; p.h = Math.sin(f * Math.PI);
      if (f >= 1) { p.done = true; explode(p.tx, p.ty, p.dmg, p.ap, p.splash, p.team, p.owner, null, false, 'top'); }
      continue;
    }
    if (p.homing && p.target && !p.target.dead) { p.tx = p.target.x; p.ty = p.target.y; }
    const dx = p.tx - p.x, dy = p.ty - p.y, L = Math.hypot(dx, dy), step = p.speed * dt; p.ang = Math.atan2(dy, dx);
    if (p.kind !== 'shell') { p.trail -= dt; if (p.trail <= 0) { p.trail = 0.035; addFx('smoke_small', p.x, p.y, { life: 0.45, s: 0.1, s1: 0.2, a: 0.6, rot: rand(0, TAU) }); } }
    if (L <= step) {
      p.done = true; const t = p.target;
      if (t && !t.dead && dist(t.x, t.y, p.tx, p.ty) <= t.r + 10 && (t.kind !== 'inf' || Math.random() < 0.5)) damage(t, p.dmg * armorMult(p.ap, t.def.armor), p.owner, true, { x: p.x, y: p.y });   // le côté touché est celui par où le projectile arrive
      explode(p.tx, p.ty, p.dmg * 0.55, p.ap, p.splash, p.team, p.owner, t, p.air);
    } else { p.x += dx / L * step; p.y += dy / L * step; }
  }
  if (G.projs.some(p => p.done)) G.projs = G.projs.filter(p => !p.done);
}
function explode(x, y, dmg, ap, splash, team, owner, skip, air, from) {
  if (splash > 0) {
    forNear(x, y, splash + 40, e => {
      if (e.dead || e === skip || (e.kind === 'air') !== !!air) return;
      const d = dist(x, y, e.x, e.y) - Math.min(e.r, 30) * 0.6; if (d > splash) return;
      let f = 1 - 0.7 * clamp(d / splash, 0, 1);
      if (e.inB) f *= 0.45;
      if (World.relief && d > 16 && !air) { reliefRay(x, y, e.x, e.y, dist(x, y, e.x, e.y), false, false); if (RAY.blocked) { RAY.blocked = false; f *= RELIEF.blast; } }   // contre-pente : le terrain arrête une partie du souffle et des éclats
      else if (e.order && e.order.type === 'escort') { const v = e.order.v; if (v && !v.dead && v.def.armor >= 1 && dist(e.x, e.y, v.x, v.y) < v.r + 50 && segPt(x, y, e.x, e.y, v.x, v.y) < Math.min(v.r, 30) * 0.85) f *= 0.4; }   // la caisse arrête le souffle et les éclats
      if (e.kind === 'inf') { const i = cellIdx(e.x, e.y), z = i >= 0 ? World.zone[i] : 0; if (e.down) f *= 0.6;   // un blessé est à plat au sol
        if (z > 0.3) f *= (1 - z * 0.85); else { if (e.inCover > 0.3) f *= 1 - 0.5 * e.inCover; if (e.prone) f *= 0.65; } e.sup = Math.min(1, e.sup + 0.5); e.fireT = G.time; }   // un muret ou des sacs de sable arrêtent une partie des éclats, se plaquer au sol aussi
      if (e.team === team) f *= 0.5;
      damage(e, dmg * f * armorMult(Math.max(0, ap - 1), e.def.armor), owner, true, from || { x, y });   // le souffle frappe le côté tourné vers l'explosion
    });
    if (!air) {   // terrain destructible
      const rr = splash * 0.6 + 10, seen = new Set();
      for (let yy = y - rr; yy <= y + rr; yy += CELL / 2) for (let xx = x - rr; xx <= x + rr; xx += CELL / 2) {
        const i = cellIdx(xx, yy); if (i < 0) continue; const id = World.block[i]; if (!id || seen.has(id)) continue; seen.add(id);
        const o = World.obstacles[id]; if (!o || o.hp === Infinity) continue;
        o.hp -= dmg * (o.type === 'building' ? 0.55 : 1) * (1 - 0.5 * clamp(dist(xx, yy, x, y) / rr, 0, 1));
        if (o.hp <= 0) { removeObs(o, true); if (o.type === 'barrel') { explode(o.x, o.y, 160, 1, 50, -1, null, null, false); addFire(o.x, o.y, 11, rand(8, 14)); } else if (o.type !== 'building' && fxOn(o.x, o.y)) { chunks(o.x, o.y, 6, 60, 240, o.type === 'sandbag' ? ['#c8a66c', '#b8955c'] : o.type === 'tree' || o.type === 'hedge' ? ['#35592c', '#5a4127', '#467338'] : o.type === 'crate' ? ['#6b4a2a', '#62733f'] : ['#8f8d85', '#a19e95'], 3); puffs(o.x, o.y, 3, 'dust', 10, 45, 0.9, 8, 16); } }
        else if (o.type === 'building') {   // touché mais debout : éclats de toiture, puis fumée quand il est très abîmé
          if (fxOn(xx, yy)) { chunks(xx, yy, 5, 60, 230, ['#c9c1ae', o.roof, '#8a857c'], 3); puffs(xx, yy, 2, 'dust', 10, 40, 1, 8, 16); }
          if (o.hp < o.maxHp * 0.4 && !o.smoking) { o.smoking = true; addFire(o.x + rand(-10, 10), o.y + rand(-10, 10), 10, 30); }
        }
      }
    }
  }
  if (splash >= 70 && !air) {   // un obus lourd comble la tranchée : la brèche redevient franchissable
    const rr = splash * 0.45; let hit = false;
    for (let yy = y - rr; yy <= y + rr; yy += CELL) for (let xx = x - rr; xx <= x + rr; xx += CELL) { const i = cellIdx(xx, yy); if (i >= 0 && World.trench[i] && dist(cellX(i), cellY(i), x, y) <= rr + 6) { World.trench[i] = 0; World.zone[i] = 0.5; hit = true; } }
    if (hit) paintCrater(x, y, rr + 8);
  }
  boom(x, y, splash, air ? 'air' : team === -1 ? 'fire' : 'he');
  if (!air) {
    paintScorch(x, y, splash * 0.7 + 12);
    if (splash >= 40 && World.craters < 220 && Math.random() < 0.75) { const i = cellIdx(x, y); if (i >= 0 && !World.block[i] && World.trench[i] !== 2) { World.craters++; addZone(x, y, 20, 0.5); paintCrater(x, y, 20); } }
  }
  if (G.shake !== undefined) { const L = Sfx.listener; if (L && dist(x, y, L.x, L.y) < L.r) G.shake = Math.min(8, G.shake + splash / 18); }
}
// ---- Dégâts localisés des véhicules (WT.VEH.01)
// Le côté touché compte : l'avant encaisse, l'arrière est fragile, le dessus aussi. Un coup sérieux peut casser un organe :
// chenille ou roue (immobilisé), moteur (demi-vitesse), armement principal (muet). Un sapeur ou un camion atelier les remet en état.
const HIT_ZONE = { front: { k: 0.75, nom: 'avant' }, side: { k: 1, nom: 'flanc' }, rear: { k: 1.45, nom: 'arrière' }, top: { k: 1.2, nom: 'dessus' }, belly: { k: 1.3, nom: 'dessous' },
  tfront: { k: 0.65, nom: 'tourelle, de face' }, tside: { k: 0.95, nom: 'tourelle, de flanc' }, trear: { k: 1.3, nom: 'tourelle, par l’arrière' } };
// from : le point d'où arrive réellement le coup (position du projectile juste avant l'impact, ou du tireur pour une balle), ou 'top' / 'mine'
function hitZone(t, src, from, noTurret) {
  if (from === 'top') return 'top'; if (from === 'mine') return 'belly';
  if (src && src.kind === 'air') return 'top';
  const p = from || src; if (!p) return 'side';
  const dir = Math.atan2(p.y - t.y, p.x - t.x), zone = a => { const rel = Math.abs(angDiff(dir, a)); return rel < 0.95 ? 'front' : rel > 2.2 ? 'rear' : 'side'; };
  if (!noTurret && t.def.turret && Math.random() < 0.35) return 't' + zone(t.tur === undefined ? t.ang : t.tur);   // un bon tiers des coups prend la tourelle, qui a son propre blindage et sa propre orientation
  return zone(t.ang);
}
function sysHit(t, zone, amt) {
  if (amt < t.maxHp * 0.07 || t.def.convoy) return; const r = Math.random(), T = G.teams[t.team]; if (t.kind === 'veh') crewHit(t, amt);
  let what = null;
  if (zone === 'belly') { if (r < 0.6) what = 'immob'; else if (r < 0.75) what = 'engine'; }
  else if (zone[0] === 't' && zone !== 'top') { if (r < (zone === 'tfront' ? 0.2 : 0.3) && t.def.weapons.length) what = 'gunOut'; }
  else if (zone === 'side') { if (r < 0.28) what = 'immob'; else if (r < 0.36) what = 'engine'; }
  else if (zone === 'rear') { if (r < 0.34) what = 'engine'; else if (r < 0.46) what = 'immob'; }
  else if (zone === 'front') { if (r < 0.13 && t.def.weapons.length) what = 'gunOut'; else if (r < 0.2) what = 'immob'; }
  else { if (r < 0.16) what = 'engine'; else if (r < 0.26 && t.def.weapons.length) what = 'gunOut'; }
  if (!what || t[what]) return; t[what] = true; t.sysFix = 0; T.sysHits = (T.sysHits || 0) + 1;
  if (what === 'immob') { t.path = null; t.want = null; }
  if (t.team === G.view && !G.observer) say(t.def.name + ' : ' + { immob: 'train de roulement touché, immobilisé', engine: 'moteur touché, demi-vitesse', gunOut: 'armement principal hors service' }[what], 'bad');
}
function sysRepair(t, dt) {   // appelé par ceux qui réparent : six secondes de travail par organe
  if (!(t.immob || t.engine || t.gunOut)) return; t.sysFix = (t.sysFix || 0) + dt; if (t.sysFix < 6) return; t.sysFix = 0;
  const what = t.immob ? 'immob' : t.gunOut ? 'gunOut' : 'engine'; t[what] = false;
  if (t.team === G.view && !G.observer) say(t.def.name + ' : ' + { immob: 'train de roulement réparé', engine: 'moteur réparé', gunOut: 'armement remis en service' }[what], 'good');
}
const RANKS = ['', 'aguerri', 'vétéran', 'élite'];
function damage(t, amt, src, explosive, from) {
  if (G.cheat && G.cheat.god && t.team === G.view) return;
  if (t.dead || amt <= 0 || t.inTent || t.inV) return;
  if (t.kind === 'veh' && !t.abandoned) { const z = hitZone(t, src, from); if (t.def.armor >= 1) amt *= HIT_ZONE[z].k;   // sans blindage, pas de côté plus solide qu'un autre, mais des organes à casser
    t.lastZone = z; sysHit(t, z, amt); }
  if (t.down) { if (explosive && amt > 100) killUnit(t); return; }   // un blessé à terre n'est achevé que par une explosion toute proche
  t.hp -= amt; t.lastHitT = G.time;
  if (t.kind === 'veh' && !t.abandoned && !t.bailRoll && t.hp > 0 && t.hp < t.maxHp * 0.3) { t.bailRoll = true; if (Math.random() < 0.55) abandonVehicle(t); }   // trop touché : l'équipage évacue
  if (src && !src.dead && src.team !== t.team) { t.hitFrom = src; if (!explosive && src.kind !== 'air' && src.seenAt[t.team] < G.time + 1.2) { src.seenAt[t.team] = G.time + 1.2; src.everSeen[t.team] = true; } }   // on sait d'où vient le coup : on peut riposter
  if (t.def.hq) G.teams[t.team].hqHitT = G.time;
  G.teams[t.team].hitT = G.time; G.teams[t.team].hitAt = t;
  if (t.team === G.view && !G.observer && (!G.alert || G.time - G.alert.t > 8 || dist(G.alert.x, G.alert.y, t.x, t.y) > 500)) G.alert = { x: t.x, y: t.y, t: G.time };   // alerte : où l'on se fait tirer dessus
  if (t.hp <= 0) {
    if (src && src.team !== t.team) { G.teams[src.team].kills++; src.xp = (src.xp || 0) + (t.kind === 'veh' || t.kind === 'struct' ? 3 : 1); const rk = src.xp >= 14 ? 3 : src.xp >= 7 ? 2 : src.xp >= 3 ? 1 : 0; if (rk > (src.rank || 0)) { src.rank = rk; if (src.team === G.view && !G.observer) say(src.def.name + ' : ' + RANKS[rk], 'good'); } }
    if (t.kind === 'inf' && !(explosive && amt > 150) && Math.random() < 0.72) goDown(t); else killUnit(t);
  }
}
function shockNear(t) { if (t.sq) t.sq.lostN = (t.sq.lostN || 0) + (t.down ? 0 : 1);
 forNear(t.x, t.y, 95, e => { if (e !== t && e.team === t.team && e.kind === 'inf' && !e.dead && !e.down && dist(e.x, e.y, t.x, t.y) < 95) e.shock = Math.min(1.2, (e.shock || 0) + 0.5); }); }
function goDown(t) {
  shockNear(t);
  t.down = true; t.downT = G.time; t.crawled = 0; t.hp = 0; { const g = Math.random(); t.bleed = 55 + g * g * 150; t.bleed0 = t.bleed; }   // gravité variable : de 55 s (grave) à plus de trois minutes (blessure légère), la moitié sous 95 s
  if (!G.ablDown) { t.treat = 0; t.path = null; t.want = null; t.order = null; t.target = null; t.moving = false; t.prone = false; }
  if (t.inB) leaveBuilding(t);   // ses camarades le sortent sur le pas de la porte
  releaseCover(t); t.downAng = rand(0, TAU);
  t.stab = false; t.aidId = 0; t.carrier = null; t.bearerId = 0; t.busy = false; t.healT = null; t.fetch = null;
  if (t.aid) { const c = t.aid.t; aidFailed(t, c && !c.stab ? c : null); } if (t.carry) { t.carry.carrier = null; t.carry = null; }
}
function revive(t) { t.down = false; t.stab = false; t.carrier = null; t.aidId = 0; t.inTent = null; t.hp = t.maxHp * 0.4; t.sup = 0.3; t.medicId = 0; addFx('text', t.x, t.y - 10, { life: 1, text: '+', color: '#7dff8a' }); G.teams[t.team].saved++; }
function killUnit(u) {
  if (u.vetId && !u.dead) (G.vetLost = G.vetLost || []).push(u.vetId);   // un vétéran du profil est tombé
  if (u.dead) return; u.dead = true; releaseCover(u); G.teams[u.team].lost++; G.teams[u.team].lostCost = (G.teams[u.team].lostCost || 0) + (u.def.cost || 0);
  if (u.aid) { const c = u.aid.t; aidFailed(u, c && !c.stab ? c : null); } if (u.carry) { u.carry.carrier = null; u.carry = null; }
  if (u.pax && u.pax.length) { const px = u.pax.slice(); unloadVehicle(u); for (const c of px) if (!c.dead) damage(c, u.kind === 'air' ? rand(70, 170) : rand(35, 120), null, true); }   // passagers éjectés de l'épave
  if (u.kind === 'inf') shockNear(u);
  logGone(u);
  if (u.kind === 'veh' && !u.abandoned && u.def.crew) bailCrew(u, 0.35, true);   // une partie de l'équipage s'extrait de l'épave
  if (u.def.convoy && u.haul > 0) { if (u.team === G.view) say('Convoi détruit : ' + Math.round(u.haul) + ' de ravitaillement perdu', 'bad'); else if (visibleTo(u, G.view)) say('Convoi ennemi détruit', 'good'); }
  if (u.patients) for (const p of u.patients) p.u.inTent = null;   // la tente tombe : les blessés restent à terre
  if (u.load) for (const c of u.load) { c.inTent = null; c.x = u.x + rand(-14, 14); c.y = u.y + rand(-14, 14); }
  const d = u.def;
  if (u.obsId) { const ob = World.obstacles[u.obsId]; if (ob) { const cells = ob.cells; removeObs(ob, false); for (const i of cells) World.zone[i] = Math.max(World.zone[i], 0.35); } }
  if (u.kind === 'inf') { const g = World.gctx; if (g) { g.fillStyle = 'rgba(90,20,16,0.4)'; g.beginPath(); g.ellipse(u.x, u.y, 8, 5, rand(0, 3), 0, TAU); g.fill(); paintWreck(d.sprite, u.team, u.x, u.y, rand(0, TAU), d.scale * 0.92, 0.6); } }
  else if (u.kind === 'veh') { (G.wrecks = G.wrecks || []).push({ x: u.x, y: u.y, r: u.r, c: d.armor >= 1 ? 0.6 : 0.45 }); if (G.wrecks.length > 80) G.wrecks.shift(); explode(u.x, u.y, 60, 0, 34, -1, null, u, false); paintWreck(d.sprite, u.team, u.x, u.y, u.ang, d.scale); addZone(u.x, u.y, 20, 0.45); addFire(u.x, u.y, 13, rand(16, 28)); if (fxOn(u.x, u.y)) { addFx('explosion', u.x + rand(-12, 12), u.y + rand(-12, 12), { life: 0.4, s: 0.14, s1: 0.34, delay: rand(0.35, 0.7), rot: rand(0, TAU) }); addFx('explosion', u.x + rand(-14, 14), u.y + rand(-14, 14), { life: 0.4, s: 0.12, s1: 0.3, delay: rand(0.9, 1.5), rot: rand(0, TAU) }); } }
  else if (u.kind === 'air') { if (!d.strike) { boom(u.x, u.y, d.kamikaze ? 16 : 48, 'air'); if (!d.kamikaze && fxOn(u.x, u.y)) chunks(u.x, u.y, 10, 60, 280, ['#2e3030', '#4a4d4c'], 3); if (!d.kamikaze && !d.orbit) { paintWreck(d.sprite, u.team, u.x + rand(-30, 30), u.y + rand(-30, 30), rand(0, TAU), d.scale); } } }
  else if (u.type !== 'site' && !d.mine) { explode(u.x, u.y, 40, 0, 46, -1, null, u, false); addFire(u.x, u.y, 11, rand(8, 14)); if (fxOn(u.x, u.y)) { puffs(u.x, u.y, 6, 'dust', 20, 80, 1.6, 12, 22, { high: true }); chunks(u.x, u.y, 10, 60, 260, ['#8a857c', '#57524a', '#c8a66c'], 3.4); } if (d.fw) { const g = World.gctx; g.fillStyle = 'rgba(45,40,34,0.7)'; g.fillRect(u.x - d.fw * CELL / 2, u.y - d.fh * CELL / 2, d.fw * CELL, d.fh * CELL); } }
  if (u.team === G.view && !d.mine && u.type !== 'site' && !d.kamikaze) { if (d.hq) say('QG détruit !', 'bad'); else if (u.kind !== 'inf') say(d.name + ' perdu', 'bad'); }
}

// ---------- Effets ----------
function addFx(name, x, y, o) { if (G.fx.length > 500) return; G.fx.push(Object.assign({ name, x, y, life: 0.4, t: 0, s: 0.3, a: 1, rot: 0, delay: 0 }, o)); }
function updateFx(dt) {
  updateParts(dt);
  for (const f of G.fx) { if (f.delay > 0) f.delay -= dt; else f.t += dt; }
  for (const t of G.tracers) { t.t += dt; if (t.t >= t.T) { if (t.hit) { const h = t.hit; t.hit = null; if (!h.t.dead) damage(h.t, h.dmg, h.src, false, { x: t.x1, y: t.y1 }); } if (t.fx) { hitFx(t.fx, t.x2, t.y2, t.a); t.fx = null; } } }
  let k = 0; for (let i = 0; i < G.fx.length; i++) if (G.fx[i].t < G.fx[i].life) G.fx[k++] = G.fx[i]; G.fx.length = k;
  k = 0; for (let i = 0; i < G.tracers.length; i++) if (G.tracers[i].t < G.tracers[i].T) G.tracers[k++] = G.tracers[i]; G.tracers.length = k;
}

// ---------- Déplacement au sol ----------
function blockedAt(x, y, u) {
  const i = cellIdx(x, y); if (i < 0) return true;
  if (u.kind === 'veh' && World.trench[i]) { const c = cellIdx(u.x, u.y); if (c < 0 || !World.trench[c]) return true; }   // un véhicule ne franchit pas une tranchée (mais peut en sortir)
  if (World.steep[i] > (u.kind === 'veh' ? 0 : 1)) { const c = cellIdx(u.x, u.y); if (c < 0 || World.steep[c] <= (u.kind === 'veh' ? 0 : 1)) return true; }   // talus ou à-pic (on peut en sortir si on y est)
  const id = World.block[i]; return id !== 0 && id !== u.obsId;
}
function pathDone(u) {
  u.path = null; u.stuck = 0;
  if (u.kind === 'inf' && G.time - u.fireT < 1.6) u.proneT = G.time + 2.5;
  if (u.aid || u.carry || u.fetch) return;
  const o = u.order, inf = u.kind === 'inf';
  if (u.coverGo) { u.coverGo = false; return; }
  if (!o) return;
  if (o.type === 'move' || (o.type === 'amove' && dist(u.x, u.y, o.x, o.y) < 60)) {
    u.order = null;
    // en formation et sans menace, on garde sa place dans le rang ; le couvert sera pris au premier contact
    const calm = o.form && !u.target && G.time - u.lastHitT > 8 && G.time - u.fireT > 8;
    if (inf && !u.def.medic && !calm) { u.coverT = G.time + 2; seekCover(u, u.x, u.y, o.cov || 72, threatPoint(u)); }
  }
}
function moveGround(u, dt) {
  u.moving = false; const path = u.path; if (!path) return;
  // coupe au plus court dès que le point suivant est en vue dégagée : trajectoires droites, pas d'escalier
  u.cutT = (u.cutT || 0) - dt;
  if (u.cutT <= 0) { u.cutT = 0.2; const vh = u.kind === 'veh'; while (u.pi < path.length - 1) { const q = path[u.pi + 1]; if (dist2(u.x, u.y, q.x, q.y) > 250000 || !lineFree(u.x, u.y, q.x, q.y, vh)) break; u.pi++; } }
  const p = path[u.pi]; let dx = p.x - u.x, dy = p.y - u.y; const L = Math.hypot(dx, dy);
  const last = u.pi === path.length - 1, veh = u.kind === 'veh', tol = last ? (veh ? 9 : 4) : (veh ? 16 : 8);
  if (L <= tol) { u.pi++; if (u.pi >= path.length) pathDone(u); return; }
  let sp = u.def.speed;
  if (u.immob || u.dry || u.noDrv) sp = 0; else if (u.engine) sp *= 0.5;
  if (u.escT > G.time) { sp = Math.min(sp, u.escSpd * 0.9); if (u.escLagT > G.time) sp *= 0.5; }   // le blindé règle son allure sur les soldats qui le suivent
  if (!veh) { if (u.aid && u.aid.phase === 'drag') sp *= 0.45; else if (u.carry) sp *= 0.6; u.sprinting = G.time < (u.sprintT || 0) && condCanSprint(u); if (u.sprinting) sp *= 1.7; u.walking = false; if (u.order && u.order.spd && !u.coverGo && u.order.spd < sp) { u.walking = u.order.spd < u.def.speed * 0.85; sp = u.order.spd; } if (u.prone) { sp *= 0.4; u.walking = true; } else { if (u.crouch) sp *= 0.7; if (u.sup > 0.3) sp *= 0.8; } sp *= condSpeed(u); } else if (u.kind === 'veh') { sp *= (G.envVeh || 1); if (u.order && u.order.convoy && u.order.spd < sp) sp = u.order.spd; }
  const want = Math.atan2(dy, dx);
  if (veh) {
    const grip = G.ablGrip ? 1 : (G.envGrip || 1);
    u.ang = turnToward(u.ang, want, u.def.turn * dt * (grip < 1 ? 0.5 + 0.5 * grip : 1)); const df = Math.abs(angDiff(u.ang, want));
    if (df > 0.75) sp = 0; else sp *= 1 - df * 0.6; dx = Math.cos(u.ang); dy = Math.sin(u.ang);
    // sol glissant : le véhicule braque moins vite (ligne précédente) et perd de la vitesse quand il vire sec ; u.skid mesure l'écart entre sa lancée et son cap.
    // Il ne quitte pas sa trajectoire : un déport latéral coinçait des véhicules contre les obstacles (mesuré : 13 immobilisations sur 764 relevés, contre 1 sur 899 sans).
    if (grip < 1 && sp > 0) { if (u.vAng === undefined || u.vAng === null) u.vAng = u.ang; u.vAng = turnToward(u.vAng, u.ang, u.def.turn * dt * grip * 0.55); const sl = clamp(angDiff(u.ang, u.vAng), -0.5, 0.5); u.vAng = u.ang + sl; u.skid = Math.abs(sl); if (u.skid > 0.12) sp *= 1 - u.skid * 0.6; } else { u.vAng = u.ang; u.skid = 0; }
  } else { u.ang = turnToward(u.ang, want, 12 * dt); dx /= L; dy /= L; }
  { const wi = cellIdx(u.x, u.y), fd = wi >= 0 && World.ford[wi]; u.wade = wi >= 0 && (fd || World.trench[wi] === 2); if (u.wade) sp *= veh ? 0.42 : fd ? 0.7 : 0.5; }   // traversée de la rivière : lent et à découvert
  let slope = 1; if (World.relief && sp > 0 && !G.ablSlope) { const gr = gradeAt(u.x, u.y, dx, dy); u.grade = gr; if (gr > 0.15) { slope = 1 + gr * RELIEF.fat * 0.25; sp /= 1 + gr * (veh ? RELIEF.upVeh : RELIEF.upInf) * 0.25; } }   // montée : plus lent, plus fatigant
  const step = Math.min(sp * dt, L);
  let nx = u.x + dx * step, ny = u.y + dy * step;
  if (blockedAt(nx, ny, u)) { if (!blockedAt(nx, u.y, u)) ny = u.y; else if (!blockedAt(u.x, ny, u)) nx = u.x; else { nx = u.x; ny = u.y; } }
  const moved = Math.hypot(nx - u.x, ny - u.y); u.x = nx; u.y = ny; u.moving = true; if (!veh) condMove(u, moved * slope, u.sprinting, u.walking);
  if (veh && u.def.fuel && !(G.cheat && G.cheat.fuel && u.team === G.view)) { if (u.fuel === undefined) u.fuel = u.def.fuel; u.fuel = Math.max(0, u.fuel - moved * (u.engine ? 1.3 : 1)); }   // un moteur touché consomme plus
  if (veh) { if (u.tkx === undefined) { u.tkx = u.x; u.tky = u.y; } else if (dist2(u.x, u.y, u.tkx, u.tky) > 196) { if (fxOn(u.x, u.y)) paintTrack(u.tkx, u.tky, u.x, u.y, u.r * 0.48); u.tkx = u.x; u.tky = u.y; } }
  if (sp > 0 && moved < sp * dt * 0.3) {
    u.stuck += dt;
    if (last && L < u.r * 3.5 && u.stuck > 0.5) { pathDone(u); return; }
    if (u.stuck > 1.1) { u.stuck = 0; u.stuckN++; const e = path[path.length - 1]; if (u.stuckN > 4) pathDone(u); else u.want = { x: e.x, y: e.y }; }
  } else u.stuck = Math.max(0, u.stuck - dt * 0.5);
}
function separate() {
  for (const u of G.units) {
    if (u.dead || u.down || u.inB || u.inV || u.kind === 'struct' || u.kind === 'air') continue;
    forNear(u.x, u.y, u.r + 32, n => {
      if (n.id <= u.id || n.dead || n.down || n.inB || n.inV || n.kind === 'struct' || n.kind === 'air') return;
      let dx = n.x - u.x, dy = n.y - u.y, d = Math.hypot(dx, dy); const min = (u.r + n.r) * 0.92; if (d >= min) return;
      if (d < 0.01) { dx = rand(-1, 1); dy = rand(-1, 1); d = Math.hypot(dx, dy) || 1; }
      const ov = (min - d) * 0.5, mu = (u.kind === 'veh' ? 14 : 1) * (u.moving ? 1 : 3), mn = (n.kind === 'veh' ? 14 : 1) * (n.moving ? 1 : 3);
      const su = mn / (mu + mn), sn = mu / (mu + mn); dx /= d; dy /= d;
      const ux = u.x - dx * ov * su, uy = u.y - dy * ov * su, vx = n.x + dx * ov * sn, vy = n.y + dy * ov * sn;
      if (!blockedAt(ux, uy, u)) { u.x = ux; u.y = uy; } if (!blockedAt(vx, vy, n)) { n.x = vx; n.y = vy; }
    });
  }
}

// ---------- Couvert dynamique : véhicules et épaves ----------
// Une caisse protège celui qui est juste derrière elle, vu du tireur. Valeur selon le blindage. Rien si l'on est sur le côté.
function hullCover(sx, sy, tx, ty, skip, choose) {
  let best = null; const ds = dist(sx, sy, tx, ty);
  const test = (vx, vy, vr, c, v) => { const dv = dist(tx, ty, vx, vy), r = Math.min(vr, 30); if (dv > vr + 50 || dv < r * 0.45 || dist(sx, sy, vx, vy) >= ds) return; if (segPt(sx, sy, tx, ty, vx, vy) < r * 0.85 && (!best || c > best.c)) best = { c, x: vx, y: vy, v }; };
  forNear(tx, ty, 100, v => { if (v.kind !== 'veh' || v.dead || v === skip || v.def.convoy) return; if (choose !== undefined && !(v.abandoned || (v.team === choose && !v.moving))) return; test(v.x, v.y, v.r, v.def.armor >= 1 ? 0.7 : 0.45, v); });   // pour choisir un abri : seulement une caisse amie à l'arrêt ou abandonnée
  for (const w of G.wrecks || []) if (Math.abs(w.x - tx) < 90 && Math.abs(w.y - ty) < 90) test(w.x, w.y, w.r, w.c, null);
  return best;
}
// Ordre « Se mettre à couvert » : chacun gagne le meilleur abri proche face à la menace ; à défaut, à plat ventre
function takeCover(units) {
  let ok = 0, none = 0; const open = [];
  for (const u of units) { if (u.dead || u.down || u.kind !== 'inf' || u.inV || u.inB || u.aid || u.carry) continue; const th = threatPoint(u), o = u.order, a = u.sq && u.sq.adv;
    if (!u.prevOrder) u.prevOrder = a ? { x: a.x, y: a.y, type: a.type, sq: true } : o && (o.type === 'move' || o.type === 'amove') ? { x: o.x, y: o.y, type: o.type } : { none: true };   // pour « quitter le couvert »
    u.oqId = 0; u.order = null; u.path = null; u.want = null; u.rest = false; u.manualT = G.time + 8; u.coverT = G.time + 6; u.st = null; u.tookCover = true;
    if (seekCover(u, u.x, u.y, 180, th, 'cover')) ok++; else { let i = findCover(u, u.x, u.y, 260, th.x, th.y, true); if (i >= 0) { releaseCover(u); u.coverCell = i; World.resv[i] = u.id; u.want = { x: cellX(i), y: cellY(i) }; u.coverGo = true; ok++; } else { open.push([u, th]); none++; } } }
  for (const u of units) if (u.sq) u.sq.adv = null;
  // aucun abri à portée : on s'arrête, on se plaque au sol et on s'écarte les uns des autres. Aucune protection fictive : seule l'exposition baisse (cible couchée, groupe dispersé).
  open.forEach(([u, th], k) => { u.proneT = G.time + 12; const a = Math.atan2(th.y - u.y, th.x - u.x) + Math.PI / 2, d = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 30; if (d) { const f = nearestFree(Math.floor((u.x + Math.cos(a) * d) / CELL), Math.floor((u.y + Math.sin(a) * d) / CELL), false); if (f >= 0) u.want = { x: cellX(f), y: cellY(f) }; } });
  return { ok, none };
}
// « Tenir l'abri » : se mettre à couvert et ne plus le quitter de soi-même
function holdCover(units) { const r = takeCover(units); for (const u of units) if (u.tookCover) u.holdPos = true; return r; }
// Secteur de surveillance : les soldats se tournent vers le point désigné et choisissent leurs abris face à lui
function setWatch(units, x, y) { let n = 0; for (const u of units) { if (u.dead || u.down || u.kind === 'struct') continue; if (x === null) { u.watch = null; continue; } u.watch = { x, y }; if (!u.moving) { u.ang = Math.atan2(y - u.y, x - u.x); if (u.tang !== undefined) u.tang = u.ang; } n++; } return n; }
// IA : une escouade arrêtée et sans ordre se met à couvert face à la menace, comme le ferait le joueur
function aiTakeCover(T) { let n = 0; for (const q of G.squads) { if (q.team !== T.id || q.adv || q.resting || G.time < (q.aiCovT || 0)) continue; const l = q.members.filter(m => !m.dead && !m.down && m.kind === 'inf' && !m.inV && !m.inB);
    if (l.length < 2 || l.some(m => m.order || m.path || m.want || m.aid || m.support || G.time - m.fireT < 5)) continue; if (l.filter(m => m.inCover >= 0.3).length * 2 >= l.length) { q.aiCovT = G.time + 20; continue; }
    q.aiCovT = G.time + 45; const r = takeCover(l); for (const m of l) { m.prevOrder = null; m.manualT = 0; } if (r.ok) { T.covers = (T.covers || 0) + 1; n++; } } return n; }
// Équipage de remplacement : les fantassins libres les plus proches vont reprendre un véhicule abandonné
function crewSend(v) { if (!v || v.dead || !v.abandoned) return 0; const need = crewNeed(v), c = G.units.filter(u => !u.dead && !u.down && u.kind === 'inf' && !u.inV && !u.aid && !u.carry && !u.def.medic && (u.team === G.view || u.team === v.team) && !(u.order && u.order.type === 'board') && dist(u.x, u.y, v.x, v.y) < 700).sort((a, b) => dist(a.x, a.y, v.x, v.y) - dist(b.x, b.y, v.x, v.y)).slice(0, need);
  for (const u of c) { orderBoard(u, v); u.manualT = G.time + 6; } return c.length; }
// Convoi : les véhicules roulent en colonne à l'allure du plus lent ; ce qui est immobilisé reste sur place et est signalé
function convoyMove(units, x, y) { const veh = units.filter(u => !u.dead && u.kind === 'veh' && !u.abandoned), ok = veh.filter(u => !u.dry && !u.immob), stuck = veh.length - ok.length; if (!ok.length) return { n: 0, stuck };
  const spd = Math.min(...ok.map(u => u.def.speed * (u.engine ? 0.5 : 1))); formationMove(ok, x, y, 'column', 'move'); for (const u of ok) if (u.order) { u.order.convoy = true; u.order.spd = spd; u.manualT = G.time + 6; }
  const esc = units.filter(u => !u.dead && !u.down && u.kind === 'inf' && !u.inV); if (esc.length) orderSupport(esc, ok[0]); return { n: ok.length, stuck, esc: esc.length, spd }; }
// « Quitter le couvert » : on se relève et on reprend l'ordre qu'on avait avant
function leaveCover(units) { let n = 0; const sqs = new Set();
  for (const u of units) { if (u.dead || u.down || u.kind !== 'inf' || !u.tookCover) continue; const p = u.prevOrder; u.tookCover = false; u.prevOrder = null; releaseCover(u); u.proneT = 0; u.prone = false; u.holdPos = false; n++;
    if (p && !p.none) { if (p.sq && u.sq) { if (!sqs.has(u.sq)) { sqs.add(u.sq); squadAdvance(u.sq, p.x, p.y, p.type); } } else orderMove(u, p.x, p.y, p.type); } }
  return n; }

// ---------- Comportements autonomes ----------
function coverThink(u) {
  if (u.inB) { u.inCover = 0.7; return; }
  if (u.order && u.order.type === 'escort') { u.inCover = 0.6; if (!u.order.v.moving) engageThink(u); return; }   // son couvert, c'est le blindé
  const th = threatPoint(u), i = cellIdx(u.x, u.y);
  const was = u.inCover || 0; u.inCover = i >= 0 ? cellCover(i, th.x, th.y, u.team) : 0;
  if (was >= 0.3 && u.inCover < 0.3 && u.coverCell >= 0 && !u.coverGo && !u.moving && G.time - u.fireT < 6) { releaseCover(u); G.teams[u.team].coverLost = (G.teams[u.team].coverLost || 0) + 1; if (!u.holdPos && !u.order && !u.busy && !u.aid) seekCover(u, u.x, u.y, 120, th, 'cover'); }   // l'abri a disparu (véhicule reparti, obstacle détruit) : on en cherche un autre
  if (u.inCover < 0.3 && !u.moving && G.time - u.fireT < 1.6 && !(i >= 0 && World.zone[i] >= 0.3)) u.proneT = G.time + 2.5;   // en attendant mieux, on ne reste pas debout
  if (u.coverGo || u.want || u.path || u.busy || G.time < u.coverT) return;
  const o = u.order, free = !o || (o.type === 'amove' && u.engaged);
  if (!free) { if (u.pinned && !u.moving) engageThink(u); return; }
  const underFire = G.time - u.lastHitT < 2 || G.time - u.fireT < 2;
  if (u.def.at && u.sup < 0.45 && G.time - u.lastHitT > 1.5 && G.time > (u.flankT || 0)) {   // face à un blindé, un antichar ne tire pas dans la plaque avant s'il peut gagner le flanc
    const t = u.target;
    if (t && !t.dead && t.kind === 'veh' && t.def.armor >= 2 && !t.abandoned && hitZone(t, u, null, true) === 'front') {
      u.flankT = G.time + 9; const dd = dist(u.x, u.y, t.x, t.y), R = clamp(dd, 130, rangeVs(u, t) * 0.82), side = angDiff(t.ang, Math.atan2(u.y - t.y, u.x - t.x)) >= 0 ? 1 : -1;
      for (const off of [1.7, 1.3]) { const a = t.ang + side * off, px = t.x + Math.cos(a) * R, py = t.y + Math.sin(a) * R, ci = cellIdx(px, py);
        if (ci < 0 || World.block[ci] || World.trench[ci] === 2 || dist(px, py, u.x, u.y) > 330) continue;
        if (seekCover(u, px, py, 80, t)) { G.teams[u.team].flanks = (G.teams[u.team].flanks || 0) + 1; return; }
        if (stEnter(u, 'cover', 4)) { releaseCover(u); u.want = { x: px, y: py }; u.path = null; u.coverGo = true; u.coverT = G.time + 4; G.teams[u.team].flanks = (G.teams[u.team].flanks || 0) + 1; return; } }
    }
  }
  if (u.inCover < 0.3 && (u.target || underFire)) { u.coverT = G.time + 3.5; seekCover(u, u.x, u.y, 105, th); return; }
  if (engageThink(u)) return;
  if (!o && !u.secure && !u.aid && !u.carry && !u.def.medic && G.time > u.manualT && G.time > (u.autoT || 0)) autoThink(u, th);
}
// À l'abri mais incapable de tirer (pas de cible, hors de portée, ligne de tir masquée) alors qu'un ennemi est en vue :
// on ne reste pas là. On gagne un poste d'où l'on voit et d'où l'on porte, sans quitter le secteur.
function engageThink(u) {
  if (u.holdPos || u.hp < u.maxHp * 0.35) return false;   // tenir la position ; ou trop amoché pour aller chercher le tir
  if (G.time < (u.engT || 0) || !u.def.weapons.length || u.def.medic || u.def.engineer || u.aid || u.carry) return false; u.engT = G.time + 1.6 + Math.random() * 0.8;
  const st = stNow(u), o = u.order, escStop = st === 'order' && o && o.type === 'escort' && o.v && !o.v.dead && !o.v.moving, held = st === 'order' && o && o.type === 'amove' && u.engaged && !u.moving;
  if (st !== 'idle' && st !== 'cover' && st !== 'auto' && !(st === 'order' && u.pinned && !u.moving) && !escStop && !held) return false;
  if (u.inCover >= 0.3 && G.time - u.fireT < 2.5) return false;   // bien abrité et pris à partie : on ne sort pas maintenant
  if (G.time < u.manualT || G.time < (u.wdT || 0) || u.sup > 0.5 || G.time - (u.shotT || -9) < 3 || (u.def.ammo && u.ammo <= 0)) return false;
  let foe = null, fd = 1e9; forNear(u.x, u.y, u.def.vision + 40, e => { if (e.team === u.team || e.dead || e.down || e.abandoned || e.kind === 'air' || e.type === 'site' || e.def.mine || !visibleTo(e, u.team)) return; const r = rangeVs(u, e); if (r <= 0) return; const d = dist(u.x, u.y, e.x, e.y); if (d < fd) { fd = d; foe = e; } });
  if (!foe) return false; const rng = rangeVs(u, foe);
  if (fd <= rng * 0.97 && !ray(u.x, u.y, foe.x, foe.y, u.obsId, foe.obsId).blocked) { if (!u.target || u.target.dead) u.target = foe; return false; }   // il peut tirer d'ici : rien à changer
  if (held) { u.engaged = false; return false; }   // il tenait sa position pour tirer mais ne le peut plus : il reprend le bond
  if (escStop) u.escFreeT = G.time + 8;            // le blindé est à l'arrêt : on peut s'en écarter un peu pour tirer
  // ancre : le poste assigné, sinon le centre de l'escouade, sinon là où il s'est arrêté
  let ax = u.x, ay = u.y, leash = 230; if (escStop) { ax = o.v.x; ay = o.v.y; leash = 150; } else if (u.secure) { ax = u.secure.x; ay = u.secure.y; leash = 150; } else if (u.sq) { let n = 0, sx = 0, sy = 0; for (const m of u.sq.members) if (!m.dead && !m.down && m.kind === 'inf') { sx += m.x; sy += m.y; n++; } if (n) { ax = sx / n; ay = sy / n; } leash = 260; } else if (u.home) { ax = u.home.x; ay = u.home.y; }
  const want = Math.min(rng * 0.85, fd), k = (fd - want) / Math.max(fd, 1), px = fd > rng * 0.97 ? u.x + (foe.x - u.x) * k : u.x, py = fd > rng * 0.97 ? u.y + (foe.y - u.y) * k : u.y;
  if (dist(px, py, ax, ay) > leash) return false;
  u.target = foe; u.coverT = G.time + 3;
  if (seekCover(u, px, py, 95, foe)) { u.engN = (u.engN || 0) + 1; G.teams[u.team].engages = (G.teams[u.team].engages || 0) + 1; return true; }
  // aucun abri d'où tirer : la première place dégagée, à portée, avec vue sur lui
  for (const r of [0, 30, 55, 80]) for (let j = 0; j < (r ? 8 : 1); j++) { const a = j / 8 * TAU + (u.id % 7), x = px + Math.cos(a) * r, y = py + Math.sin(a) * r, i = cellIdx(x, y);
    if (i < 0 || World.block[i] || World.trench[i] === 2 || dist(x, y, foe.x, foe.y) > rng * 0.95 || dist(x, y, foe.x, foe.y) < 70 || ray(x, y, foe.x, foe.y, 0, foe.obsId).blocked) continue;
    if (!stEnter(u, 'cover', 3)) return false; releaseCover(u); u.want = { x, y }; u.path = null; u.coverGo = true; G.teams[u.team].engages = (G.teams[u.team].engages || 0) + 1; return true; }
  return false;
}
// Sans ordre, un soldat ne reste pas planté : il se rapproche à portée de ce qu'il voit, et s'écarte de ses voisins
function autoThink(u, th) {
  if (u.holdPos) return;
  u.autoT = G.time + 1.3 + Math.random();
  const h = u.home || (u.home = { x: u.x, y: u.y }), t = u.target;
  if (t && !t.dead && t.kind !== 'air') {
    const rng = rangeVs(u, t), dd = dist(u.x, u.y, t.x, t.y);
    if (rng > 0 && dd > rng * 0.95 && dd < rng + 160 && (u.ammo > 0 || !u.def.ammo)) {   // vu mais hors de portée : on gagne un poste de tir à couvert, sans s'éloigner
      const k = (dd - rng * 0.8) / dd, px = u.x + (t.x - u.x) * k, py = u.y + (t.y - u.y) * k;
      if (G.time > (u.wdT || 0) && dist(px, py, h.x, h.y) < 180) { u.coverT = G.time + 3; if (seekCover(u, px, py, 75, t, 'auto')) return;
        const s = pickCoverSlot(u, px, py, t); if (s) { releaseCover(u); u.want = { x: s.x, y: s.y }; u.path = null; u.coverGo = true; return; } }   // pas d'abri sur le chemin : on avance quand même à portée
    }
  }
  if (u.inCover < 0.3 && !u.prone) {
    let foe = null, fd = 420; forNear(u.x, u.y, 420, e => { if (e.team === u.team || e.dead || e.down || e.abandoned || e.kind === 'air' || !e.def.weapons.length || !visibleTo(e, u.team)) return; const d = dist(u.x, u.y, e.x, e.y); if (d < fd) { fd = d; foe = e; } });
    if (foe) { u.coverT = G.time + 3; if (seekCover(u, u.x, u.y, 110, foe)) return; if (findCover(u, u.x, u.y, 140, foe.x, foe.y, true) >= 0) { const i = findCover(u, u.x, u.y, 140, foe.x, foe.y, true); releaseCover(u); u.coverCell = i; World.resv[i] = u.id; u.want = { x: cellX(i), y: cellY(i) }; u.path = null; u.coverGo = true; return; } u.proneT = G.time + 3.5; }
  }
  const sp = u.def.spread || 31; let crowd = false;
  forNear(u.x, u.y, sp, e => { if (e !== u && e.team === u.team && e.kind === 'inf' && !e.dead && !e.down && !e.inB && !e.inV && !e.moving && e.id < u.id && dist(u.x, u.y, e.x, e.y) < sp * 0.8) crowd = true; });
  if (!crowd) return;
  const s = pickCoverSlot(u, u.x, u.y, th); if (!s) return;
  releaseCover(u); u.want = { x: s.x, y: s.y }; u.path = null; u.coverGo = true; u.coverT = G.time + 3;
}
// Meilleure place autour d'un point : couvert face à la menace, loin des camarades, pas trop loin de soi
function pickCoverSlot(u, ax, ay, th) {
  const sp = u.def.spread || 31, al = []; let best = null;
  forNear(ax, ay, 110, e => { if (e !== u && e.team === u.team && e.kind === 'inf' && !e.dead && !e.down && !e.inB && !e.inV) al.push(e.want && e.coverGo ? e.want : e); });
  for (const r of [28, 44, 62]) for (let k = 0; k < 12; k++) {
    const a = k / 12 * TAU, x = ax + Math.cos(a) * r, y = ay + Math.sin(a) * r, i = cellIdx(x, y);
    if (i < 0 || World.block[i] || World.trench[i] === 2 || !lineFree(u.x, u.y, x, y, false)) continue;
    let crowd = 0; for (const e of al) { const d = dist(e.x, e.y, x, y); if (d < sp) crowd += (sp - d) / sp; }
    const cov = Math.max(cellCover(i, th.x, th.y), World.zone[i]), sc = cov * 2 - crowd * 1.4 - dist(x, y, u.x, u.y) * 0.004 + Math.random() * 0.05;
    if (!best || sc > best.sc) best = { x, y, sc };
  }
  return best;
}
// ============================================================
//  Machine à états de l'infanterie (WT.AI.01)
//  Un seul état à la fois. Un comportement ne démarre que s'il est au moins aussi prioritaire que l'état en cours :
//  on ne quitte pas un blessé pour s'abriter, on ne reprend pas l'assaut pendant un décrochage.
//  L'ordre impératif change les règles de décision (pas de refus, pas d'arrêt à l'abri, pas de décrochage),
//  pas la physique : on esquive toujours un obus, on est toujours ralenti, touché, blessé.
// ============================================================
const ST = { down: 100, riding: 95, garrison: 95, aid: 85, dodge: 80, withdraw: 65, refuse: 60, pinned: 50, cover: 40, order: 20, auto: 10, idle: 0 };
const ST_FORCED_OFF = { refuse: 1, pinned: 1, cover: 1, auto: 1, withdraw: 1 };
function stBase(u) { return u.down || u.abandoned ? 'down' : u.inV ? 'riding' : u.inB ? 'garrison' : (u.aid || u.carry || u.healT || u.fetch) ? 'aid' : u.order ? 'order' : 'idle'; }
function stNow(u) { const b = stBase(u); return u.st && G.time < u.stUntil && ST[u.st] > ST[b] ? u.st : b; }
function stEnter(u, s, dur) {
  const cur = stNow(u), F = G.fsm;
  if (ST[s] < ST[cur] || (ST_FORCED_OFF[s] && G.time < (u.forceT || 0))) { F.blocked++; F.block[s + '<' + cur] = (F.block[s + '<' + cur] || 0) + 1; return false; }
  if (cur !== s) { F.trans++; F.to[s] = (F.to[s] || 0) + 1; }
  u.st = s; u.stUntil = G.time + dur; return true;
}
// Véhicules : mêmes états que l'infanterie (ordre, initiative, repli). Très endommagé ou sans arme sous le feu, l'engin se replie ;
// sans ordre, un engin armé qui voit un ennemi hors de portée s'avance jusqu'à pouvoir tirer, sans s'éloigner.
function vehThink(u) {
  const d = u.def, st = stNow(u); if (st === 'down' || st === 'riding') return;
  if (d.fuel && !u.dry && u.fuel !== undefined && u.fuel < d.fuel * 0.2 && G.time > (u.fuelGoT || 0) && G.time > u.manualT && G.time > (u.forceT || 0) && G.time - (u.lastHitT || -9) > 4 && !(u.pax && u.pax.length && u.target)) {
    // le plus proche : camion de ravitaillement chargé, dépôt ou QG, s'il reste de quoi l'atteindre
    let best = null, bd = 1e9; for (const e of G.units) { if (e.dead || e.team !== u.team || e === u) continue; if (!(e.def.hq || e.def.depot || (e.def.store && !e.site && e.stock > 20) || (e.def.cargo && e.cargo > 5 && e.kind === 'veh'))) continue; const dd = dist(u.x, u.y, e.x, e.y); if (dd < bd) { bd = dd; best = e; } }
    u.fuelGoT = G.time + 12;
    if (best && bd > (best.def.hq ? FUEL.hqReach : FUEL.reach) - 30) { const T = G.teams[u.team]; T.fuelRuns = (T.fuelRuns || 0) + 1; orderMove(u, best.x + (u.x - best.x) / bd * 70, best.y + (u.y - best.y) / bd * 70); u.fuelRun = true; return; }
  }
  if (st === 'withdraw') { if (!u.order && !u.path && !u.want) u.stUntil = 0; return; }
  const hit = G.time - (u.lastHitT || -9) < 1.5, src = u.hitFrom && !u.hitFrom.dead ? u.hitFrom : u.target;
  if (hit && src && G.time > (u.wdT || 0) && (u.hp < u.maxHp * 0.45 || (!d.weapons.length && !d.jam)) && stEnter(u, 'withdraw', 12)) {
    const hq = teamHQ(u.team), away = Math.atan2(u.y - src.y, u.x - src.x), home = hq ? Math.atan2(hq.y - u.y, hq.x - u.x) : away, a = away + angDiff(away, home) * 0.4;
    const f = nearestFree(Math.floor((u.x + Math.cos(a) * 260) / CELL), Math.floor((u.y + Math.sin(a) * 260) / CELL), true);
    if (u.sq && u.sq.adv) { for (const m of u.sq.members) if (m.order && m.order.type === 'escort' && m.order.v === u) m.order = null; }   // l'infanterie qui le suivait ne recule pas avec lui
    orderMove(u, cellX(f), cellY(f), 'move'); u.wdT = G.time + 35; u.manualT = G.time + 12; G.teams[u.team].vehWd = (G.teams[u.team].vehWd || 0) + 1;
    if (u.team === G.view && !G.observer) say(d.name + ' se replie : ' + (d.weapons.length ? 'trop endommagé' : 'pris sous le feu'), 'bad');
    return;
  }
  // blindé contre blindé : plutôt que d'échanger des coups plaque avant contre plaque avant, on cherche le flanc
  if (d.weapons.length && G.time > (u.flankT || 0) && u.hp > u.maxHp * 0.5 && !u.immob && G.time > u.manualT && G.time > (u.forceT || 0) && (st === 'idle' || (st === 'order' && u.order && u.order.type === 'amove'))) {
    const t = u.target, w0 = WEAPONS[d.weapons[0]];
    if (t && !t.dead && t.kind === 'veh' && t.def.armor >= 2 && !t.abandoned && w0.proj && (w0.ap || 0) >= 4 && !w0.indirect && hitZone(t, u, null, true) === 'front') {
      u.flankT = G.time + 14; const dd = dist(u.x, u.y, t.x, t.y), R = clamp(dd, 170, (w0.range || 300) * 0.8), side = angDiff(t.ang, Math.atan2(u.y - t.y, u.x - t.x)) >= 0 ? 1 : -1;
      for (const [sd, off] of [[side, 1.6], [side, 1.25], [-side, 1.6], [-side, 1.25], [side, 1.0], [-side, 1.0]]) { const a = t.ang + sd * off, px = t.x + Math.cos(a) * R, py = t.y + Math.sin(a) * R;
        if (px < 30 || py < 30 || px > WORLD_W - 30 || py > WORLD_H - 30 || dist(px, py, u.x, u.y) > 470) continue; const f = nearestFree(Math.floor(px / CELL), Math.floor(py / CELL), true); if (f < 0 || dist(cellX(f), cellY(f), px, py) > 90 || hitZone(t, { x: cellX(f), y: cellY(f) }, null, true) === 'front') continue;
        if (!stEnter(u, 'cover', 7)) break; u.want = { x: cellX(f), y: cellY(f) }; u.path = null; u.engaged = false; G.teams[u.team].flanks = (G.teams[u.team].flanks || 0) + 1; return; }
    }
  }
  if (st !== 'idle' || !d.weapons.length || d.weapons.some(n => WEAPONS[n].indirect) || G.time < u.manualT || G.time < (u.autoT || 0) || G.time < (u.wdT || 0) - 15) return;
  u.autoT = G.time + 2; const t = u.target; if (!t || t.dead || t.kind === 'air') return;
  const rng = rangeVs(u, t), dd = dist(u.x, u.y, t.x, t.y), h = u.home || (u.home = { x: u.x, y: u.y });
  if (!(rng > 0 && dd > rng * 0.97 && dd < rng + 200) || !(u.ammo > 0)) return;
  const k = (dd - rng * 0.85) / dd, px = u.x + (t.x - u.x) * k, py = u.y + (t.y - u.y) * k; if (dist(px, py, h.x, h.y) > 240 || !stEnter(u, 'auto', 3)) return;
  const f = nearestFree(Math.floor(px / CELL), Math.floor(py / CELL), true); u.want = { x: cellX(f), y: cellY(f) }; u.path = null;
}
// Décrochage d'escouade : trop de pertes ou nettement surclassée au contact, elle rompt derrière un fumigène et se replie hors de vue
function squadMorale() {
  const order = G.squads.slice(); for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)), t = order[i]; order[i] = order[j]; order[j] = t; }   // ordre tiré au sort : aucun camp ne décroche systématiquement le premier
  for (const q of order) {
    const inf = q.members.filter(u => !u.dead && u.kind === 'inf'), live = inf.filter(u => !u.down); if (!live.length) continue;
    q.peak = Math.max(q.peak || 0, inf.length + (q.lostN || 0)); if (G.time < (q.wdT || 0)) continue;
    if (G.teams[q.team].ai && G.time > 720) continue;   // partie qui s'éternise : l'IA joue son va-tout, plus de décrochage
    const fire = live.filter(u => G.time - u.fireT < 2).length; if (fire * 2 < live.length) continue;   // il faut que l'escouade soit vraiment prise à partie
    if (live.some(u => G.time < (u.forceT || 0)) || live.some(u => u.inB) || q.members.some(u => !u.dead && u.def.shield)) continue;   // ordre impératif, bâtiment tenu ou blindé d'appui : on tient
    let cx = 0, cy = 0; for (const u of live) { cx += u.x; cy += u.y; } cx /= live.length; cy /= live.length;
    let nE = 0, ex = 0, ey = 0; forNear(cx, cy, 340, e => { if (e.team === q.team || e.dead || e.down || e.abandoned || e.kind === 'air' || e.kind === 'struct' || !e.def.weapons.length || !visibleTo(e, q.team) || dist(cx, cy, e.x, e.y) > 340) return; nE += e.kind === 'veh' ? 3 : 1; ex += e.x; ey += e.y; });
    if (!nE) continue;
    const lost = 1 - live.length / Math.max(q.peak, live.length);
    if (!((lost >= 0.34 && nE >= live.length) || nE >= live.length * 1.7)) continue;
    // centre de la menace (moyenne simple des ennemis vus)
    let tx = 0, ty = 0, k = 0; forNear(cx, cy, 340, e => { if (e.team === q.team || e.dead || e.down || e.kind === 'air' || e.kind === 'struct' || !e.def.weapons.length || !visibleTo(e, q.team) || dist(cx, cy, e.x, e.y) > 340) return; tx += e.x; ty += e.y; k++; }); if (!k) continue; tx /= k; ty /= k;
    const hq = teamHQ(q.team), away = Math.atan2(cy - ty, cx - tx), home = hq ? Math.atan2(hq.y - cy, hq.x - cx) : away, ang = away + angDiff(away, home) * 0.35, th = { x: tx, y: ty };
    q.adv = null; q.secure = null; q.wdT = G.time + 45; q.refT = G.time; q.holdT = G.time + 40; q.peak = live.length; q.lostN = 0; q.wdN = (q.wdN || 0) + 1; G.teams[q.team].withdraws = (G.teams[q.team].withdraws || 0) + 1; let smoked = false;   // elle repart de son effectif du moment ; l'IA ne la relance pas avant 40 s
    for (const u of live) {
      if (!stEnter(u, 'withdraw', 9)) continue;   // celui qui porte un blessé finit son geste
      if (!smoked) smoked = popSmoke(u, th);
      const L = 200 + Math.random() * 70, f = nearestFree(Math.floor((u.x + Math.cos(ang) * L) / CELL), Math.floor((u.y + Math.sin(ang) * L) / CELL), false);
      releaseCover(u); orderMove(u, cellX(f), cellY(f), 'move'); u.manualT = G.time + 9; u.wdT = G.time + 20; u.sprintT = G.time + 6; u.pinned = null; u.prone = false; u.proneT = 0;
    }
    if (q.team === G.view && !G.observer) say('Escouade ' + q.name + ' décroche : ' + (lost >= 0.34 ? 'trop de pertes' : 'surclassée'), 'bad');
  }
}
// Le moral : cloué au sol, un soldat s'abrite et reprend l'ordre quand ça se calme ; trop de pertes, il refuse d'avancer
function nerveThink(u) {
  u.shock = Math.max(0, (u.shock || 0) - 0.012);
  if (ST[stNow(u)] >= ST.withdraw) return;   // décrochage, esquive, secours : on ne s'arrête pas pour autre chose
  { const o = u.order;   // un écart (esquive, bond à l'abri) ne doit pas faire oublier l'ordre : on reprend la route
    if (o && (o.type === 'move' || o.type === 'amove') && !u.path && !u.want && !u.coverGo && !u.pinned && !u.busy && !u.engaged && !u.aid && !u.carry && dist(u.x, u.y, o.x, o.y) > 40) { releaseCover(u); u.want = { x: o.x, y: o.y }; } }
  const o = u.order;
  if (u.pinned) {
    if (!o || o !== u.pinned.o) { u.pinned = null; return; }
    if (G.time > u.pinned.until && u.sup < 0.35 && G.time - u.fireT > 2.2 && !u.coverGo) { u.pinned = null; releaseCover(u); u.want = { x: o.x, y: o.y }; u.path = null; }
    return;
  }
  if (o && o.type === 'amove' && u.def.ammo && u.ammo <= 0 && u.target && G.time > (u.forceT || 0)) {
    const th = u.target; u.order = null; u.path = null; u.want = null; u.coverT = G.time + 4; seekCover(u, u.x, u.y, 100, th, 'pinned');
    const T = G.teams[u.team]; if (u.team === G.view && G.time > (T.drySayT || 0)) { T.drySayT = G.time + 8; say(u.def.name + ' à court de munitions : il s’abrite au lieu d’avancer', 'bad'); } return; }
  if (o && G.time < (u.forceT || 0) && G.time - u.fireT < 1.2) u.sprintT = G.time + 1.5;   // ordre impératif sous le feu : au pas de course
  if (!o || (o.type !== 'move' && o.type !== 'amove') || G.time < (u.forceT || 0) || u.aid || u.carry || u.coverGo || u.busy || (o.type === 'amove' && u.engaged)) return;
  if (G.time - u.fireT > 1.2) return;   // personne ne lui tire dessus
  const th = threatPoint(u), adv = Math.cos(Math.atan2(th.y - u.y, th.x - u.x) - Math.atan2(o.y - u.y, o.x - u.x)) > 0.25;
  const i = cellIdx(u.x, u.y), cov = i >= 0 ? Math.max(cellCover(i, th.x, th.y, u.team), World.zone[i]) : 0;
  const stress = u.sup + (u.shock || 0) + (u.hp < u.maxHp * 0.45 ? 0.25 : 0) + condNerve(u);
  if (adv && stress > 0.9 && (u.shock || 0) >= 0.45 && stEnter(u, 'refuse', 8)) {   // refus : on n'ira pas se faire tuer là-bas
    const a = Math.atan2(u.y - th.y, u.x - th.x); u.order = null; u.path = null; u.want = null; u.refT = G.time; u.coverT = G.time + 4; u.home = null;
    if (!seekCover(u, u.x + Math.cos(a) * 70, u.y + Math.sin(a) * 70, 100, th, 'refuse')) seekCover(u, u.x, u.y, 110, th, 'refuse');
    if (u.sq && u.sq.adv) { const q = u.sq, live = q.members.filter(m => !m.dead && !m.down && m.kind === 'inf'); if (live.filter(m => G.time - (m.refT || -99) < 6).length * 2 >= live.length) { q.adv = null; q.refT = G.time; } }
    const T = G.teams[u.team]; T.refused = (T.refused || 0) + 1;
    if (u.team === G.view && G.time > (T.refSayT || 0)) { T.refSayT = G.time + 6; say((u.sq ? 'Escouade ' + u.sq.name : u.def.name) + ' : trop de pertes, refuse d’avancer. Redonnez l’ordre pour l’imposer', 'bad'); }
  } else if (!adv && o.type === 'move') { u.sprintT = G.time + 1.5;   // on s'éloigne du tireur : on court, on ne s'arrête pas
  } else if (cov < 0.3 && (u.sup > 0.35 || o.type === 'amove' || adv)) {   // pris à découvert : un bond vers l'abri le plus proche, l'ordre attend
    if (!stEnter(u, 'pinned', 3)) return;
    u.pinned = { o, until: G.time + 3 }; u.path = null; u.want = null; u.coverT = G.time + 3;
    seekCover(u, u.x, u.y, 85, th, 'pinned');
  }
}
// Obus, bombe ou grenade en l'air : ceux qui sont dessous s'égaillent
function dodgeIncoming() {
  for (const p of G.projs) {
    if (p.tx === undefined || !(p.splash >= 30) || p.T === undefined) continue; const left = p.T - p.t; if (left < 0.35 || left > 2.4) continue;
    forNear(p.tx, p.ty, p.splash + 26, e => {
      if (e.kind !== 'inf' || e.dead || e.down || e.inB || e.inV || G.time < (e.dodgeT || 0)) return;
      const d = dist(e.x, e.y, p.tx, p.ty); if (d > p.splash + 26) return; const ci = cellIdx(e.x, e.y); if (ci >= 0 && World.zone[ci] >= 0.6) return;   // déjà au fond d'un trou
      e.dodgeT = G.time + 3; if (Math.random() < 0.15) return;
      const a = d > 3 ? Math.atan2(e.y - p.ty, e.x - p.tx) : rand(0, TAU), L = p.splash + 34 - d, x = e.x + Math.cos(a) * L, y = e.y + Math.sin(a) * L, i = cellIdx(x, y);
      if (i < 0 || World.block[i] || !lineFree(e.x, e.y, x, y, false)) return;
      if (!stEnter(e, 'dodge', 2.5)) return;
      releaseCover(e); e.path = [{ x, y }]; e.pi = 0; e.want = null; e.coverGo = true; e.coverT = G.time + 2.5; e.sprintT = G.time + 2.5; e.prone = false; e.dodged = (e.dodged || 0) + 1;
    });
  }
}
function medicThink(u, dt) {
  if (u.tent) { if (u.tent.dead) u.tent = null; else { bearerThink(u, dt); return; } }
  u.roleT -= dt;
  if (u.roleT <= 0) {
    u.roleT = 0.5;
    if (!u.healT && G.time > u.manualT) {
      let best = null, bs = 1e9;
      forNear(u.x, u.y, 650, e => {
        if (e.team !== u.team || e.dead || e === u || e.kind !== 'inf' || e.inTent || (e.carrier && e.carrier.tent)) return;
        const d = dist(u.x, u.y, e.x, e.y) + (e.down ? (G.ablTriage ? (e.stab ? 160 : 0) : medPrio(e, false)) : 0);   // triage : urgents, puis graves, puis stabilisés
        if (e.down) { if (d > 620) return; const m = e.medicId && G.byId.get(e.medicId); if (m && !m.dead && !m.down && m !== u && m.healT === e) return; if (d - 300 < bs) { bs = d - 300; best = e; } }
        else if (e.hp < e.maxHp * 0.65 && d < 200 && d < bs) { bs = d; best = e; }
      });
      if (best) { u.healT = best; if (best.down) best.medicId = u.id; if (!u.medBack) medSave(u); u.healRep = 0; }
    }
  }
  const t = u.healT; if (!t) { u.busy = false; if (u.medBack) medResume(u); return; }
  if (t.dead || t.inTent || (t.carrier && t.carrier.tent) || (!t.down && t.hp >= t.maxHp * 0.98)) { u.healT = null; u.busy = false; return; }
  u.busy = true; const d = dist(u.x, u.y, t.x, t.y);
  if (d > 20) { u.healRep -= dt; if (u.healRep <= 0 && !u.want) { u.healRep = t.down ? 2.5 : 0.9; releaseCover(u); u.want = { x: t.x, y: t.y }; } }
  else { u.path = null; u.want = null; u.ang = Math.atan2(t.y - u.y, t.x - u.x); if (t.down) { t.treat += dt; if (t.treat >= 3.5) { revive(t); u.healT = null; } } else t.hp = Math.min(t.maxHp, t.hp + 14 * dt); }
}
function engineerThink(u, dt) {
  u.working = false;
  const o = u.order;
  if (o && o.type === 'build') {
    const s = o.site;
    if (!s || s.dead || s.type !== 'site') { const nx = u.bq && u.bq.find(q => !q.dead && q.type === 'site'); if (nx) o.site = nx; else { u.order = null; u.bq = null; } return; }
    const reach = (s.reach || 30) + 14, d = dist(u.x, u.y, s.x, s.y);
    if (d > reach) { if (!u.path && !u.want) { u.repT = (u.repT || 0) - dt; if (u.repT <= 0) { u.repT = 1.5; u.want = { x: s.x, y: s.y }; } } }
    else {
      u.path = null; u.want = null; s.progress += dt * (u.def.digRate || 1) * (G.cheat && G.cheat.fast && u.team === G.view ? 40 : 1); u.working = true;
      const wa = Math.atan2(s.y - u.y, s.x - u.x); u.ang = u.kind === 'veh' ? turnToward(u.ang, wa, u.def.turn * dt) : wa;
      if (u.def.digger && Math.random() < dt * 9 && fxOn(u.x, u.y)) { const bx = u.x + Math.cos(u.ang) * 40, by = u.y + Math.sin(u.ang) * 40; chunks(bx, by, 2, 30, 120, ['#5b4630', '#3f3122'], 2.6); puffs(bx, by, 1, 'dust', 6, 26, 0.8, 6, 12, { a: 0.4 }); }
    }
    return;
  }
  if (o) { u.fixT = null; return; }
  u.roleT -= dt;
  if (u.roleT <= 0 && G.time > u.manualT) {
    u.roleT = 0.8; let site = null, sd = 340, fix = null, fd = 220;
    forNear(u.x, u.y, 340, e => {
      if (e.team !== u.team || e.dead) return; const d = dist(u.x, u.y, e.x, e.y);
      if (e.type === 'site') { if (d < sd && (!u.def.digger || e.tcells || e.build === 'plank')) { sd = d; site = e; } }
      else if (!u.def.digger && (e.kind === 'veh' || e.kind === 'struct') && e.hp < e.maxHp * 0.95 && d < fd) { fd = d; fix = e; }
    });
    if (site) { orderBuild(u, site); return; }
    u.fixT = fix;
  }
  const f = u.fixT;
  if (f) {
    if (f.dead || (f.hp >= f.maxHp && !(f.immob || f.engine || f.gunOut))) { u.fixT = null; return; }
    const d = dist(u.x, u.y, f.x, f.y), reach = Math.min(f.r, 50) + 22;
    if (d > reach) { if (!u.path && !u.want) { u.repT = (u.repT || 0) - dt; if (u.repT <= 0) { u.repT = 1.2; u.want = { x: f.x, y: f.y }; } } }
    else { u.path = null; f.hp = Math.min(f.maxHp, f.hp + 28 * dt); if (f.kind === 'veh') sysRepair(f, dt); u.working = true; u.ang = Math.atan2(f.y - u.y, f.x - u.x); }
  }
}
// Avec les munitions reviennent un fumigène et une grenade, pas plus d'un toutes les vingt secondes
function restock(e) { if (G.time < (e.restockT || 0)) return; let done = false; if (e.def.smoke && e.smoke < e.def.smoke) { e.smoke++; done = true; } if (e.def.grenades && e.grenades < e.def.grenades) { e.grenades++; done = true; } if (done) e.restockT = G.time + 20; }
// ---- Stocks des dépôts et comptabilité des cargaisons (WT.04c) ----
// Chaque dépôt (le QG en est un) a son propre stock. Les convois l'alimentent, les camions y chargent, et rien ne se crée ni ne se perd hors de ces écritures.
const DEPOT = { start: 1500, max: 3000, convoy: 200, fuelCargo: 0.012 };
function logLed(team) { const T = G.teams[team]; return T.led || (T.led = { in: 0, loaded: 0, spawn: 0, given: 0, lost: 0, lostStock: 0, over: 0 }); }
function depotInit(d) { if (d.stock === undefined) { d.stock = d.def.store ? 0 : DEPOT.start; logLed(d.team).in += d.stock; } return d; }
function depotAdd(d, q) { depotInit(d); const a = Math.min(q, depotMax(d) - d.stock); d.stock += a; const L = logLed(d.team); L.in += a; L.over += q - a; return a; }   // ce qui dépasse la capacité n'entre pas (compté à part)
function logBorn(u) { if (!G.teams || !G.teams[u.team]) return; if (u.kind === 'struct' && isDepot(u)) depotInit(u); else if (u.def.supply && u.cargo > 0) logLed(u.team).spawn += u.cargo; }
function logGone(u) { if (!G.teams || !G.teams[u.team]) return; if (u.kind === 'struct' && isDepot(u) && u.stock > 0) { logLed(u.team).lostStock += u.stock; u.stock = 0; } else if (u.def.supply && u.cargo > 0) { logLed(u.team).lost += u.cargo; u.cargo = 0; } }
// Vérification : (entrées) = (stocks + chargé + perdu) côté dépôts ; (dotation + chargé) = (à bord + livré + perdu) côté camions
function logCheck(team) { const L = logLed(team); let stock = 0, cargo = 0; for (const u of G.units) { if (u.dead || u.team !== team) continue; if (u.kind === 'struct' && isDepot(u)) stock += depotInit(u).stock; else if (u.def.supply) cargo += u.cargo; }
  return { depots: L.in - stock - L.loaded - L.lostStock, camions: L.spawn + L.loaded - cargo - L.given - L.lost, stock, cargo, led: L }; }
// ---- Carburant ----
// Plein fait près d'un camion de ravitaillement (qui y laisse de sa cargaison), du QG ou d'un dépôt (payé sur le ravitaillement du camp)
function fuelThink(u, dt) {
  const d = u.def; if (!d.fuel || u.dead || u.abandoned) return; if (u.fuel === undefined) u.fuel = d.fuel;
  u.fuelT = (u.fuelT || 0) - dt; if (u.fuelT > 0) return; u.fuelT = 0.5;
  const T = G.teams[u.team];
  if (u.dry) { u.path = null; u.want = null; u.moving = false; }   // à sec : aucun ordre de mouvement ne tient
  if (u.fuel < d.fuel * 0.97 && (u.dry || !u.moving || d.supply || d.cargo)) {   // le camion de ravitaillement fait le plein en passant au QG, sans s'arrêter exprès
    let src = null; const hq = teamHQ(u.team); if (hq && dist(u.x, u.y, hq.x, hq.y) < FUEL.hqReach) src = hq;
    if (!src) forNear(u.x, u.y, FUEL.reach, e => { if (!src && e !== u && e.team === u.team && !e.dead && (e.def.cargo || e.def.depot || (e.def.store && !e.site && e.stock > 2 && !d.supply)) && (e.kind === 'struct' || e.cargo > 2) && dist(u.x, u.y, e.x, e.y) < FUEL.reach) src = e; });
    if (src) { const give = Math.min(d.fuel - u.fuel, FUEL.pump * 0.5 * (src.def.hq ? 4 : 1)), price = give * FUEL.cost; let ok = true;   // la pompe du QG débite quatre fois plus qu'un camion
      if (src.kind !== 'struct' && src.def.cargo) { const c = give * DEPOT.fuelCargo; if (src.cargo >= c) { src.cargo -= c; if (src.def.supply) { logLed(u.team).given += c; T.logFuel = (T.logFuel || 0) + c; if (src.job) src.job.fuel = (src.job.fuel || 0) + c; } } else ok = false; } else if (src.def.store) { const c = give * DEPOT.fuelCargo; if (src.stock >= c) { src.stock -= c; const L = logLed(u.team); L.loaded += c; L.given += c; T.logFuel = (T.logFuel || 0) + c; } else ok = false; } else if (T.supply >= price) T.supply -= price; else ok = false;
      if (ok) { u.fuel += give; u.refuelT = G.time; if (u.dry && u.fuel > d.fuel * 0.08) { u.dry = false; if (u.team === G.view && !G.observer) say(d.name + ' : plein en cours, il peut repartir', 'good'); } } }
  }
  if (!u.dry && u.fuel <= 0) { u.fuel = 0; u.dry = true; u.path = null; u.want = null; T.dryN = (T.dryN || 0) + 1; if (u.team === G.view && !G.observer) { say(d.name + ' : panne sèche, immobilisé', 'bad'); G.alert = { x: u.x, y: u.y, t: G.time }; } }
  else if (!u.lowSaid && u.fuel < d.fuel * FUEL.low) { u.lowSaid = true; if (u.team === G.view && !G.observer) say(d.name + ' : carburant bas (' + Math.round(100 * u.fuel / d.fuel) + ' %)', 'bad'); }
  else if (u.lowSaid && u.fuel > d.fuel * 0.5) u.lowSaid = false;
}
// ---- Logistique (WT.04b) : missions de ravitaillement des camions ----
// Besoin d'une unité : panne sèche, carburant bas, munitions basses. Renvoie { p: priorité, why } ou null.
function logNeed(e) {
  if (e.dead || e.down || e.inV || e.inTent || e.abandoned || e.kind === 'air' || e.kind === 'struct' || e.def.supply || e.def.convoy) return null;
  let p = 0, why = '';
  if (e.def.fuel && e.fuel !== undefined) { const f = e.fuel / e.def.fuel; if (e.dry) { p = 300; why = 'panne sèche'; } else if (f < 0.25) { p = 150; why = 'carburant bas'; } else if (f < 0.4) { p = 40; why = 'carburant'; } }
  if (e.def.ammo) { const a = e.ammo / e.def.ammo, q = a < 0.25 ? 120 + (e.kind === 'veh' ? 30 : 0) : a < 0.5 ? 50 : 0; if (q > p) { p = q; why = a < 0.25 ? 'munitions basses' : 'munitions'; } else if (q && p) why += ' et munitions'; }
  return p ? { p, why } : null;
}
function logServed(e) { return (!e.def.fuel || e.fuel === undefined || e.fuel >= e.def.fuel * 0.85) && (!e.def.ammo || e.ammo >= e.def.ammo * 0.85); }
// Cible d'une mission : une unité, ou une escouade (on sert alors tous ses membres)
function logTargets(job) { return job.sq ? job.sq.members.filter(m => !m.dead && !m.down && !m.inV) : (job.u.dead ? [] : [job.u]); }
function logDone(job) { const ts = logTargets(job); return !ts.length || ts.every(logServed); }
function logPoint(job) { const ts = logTargets(job); if (!ts.length) return null; let x = 0, y = 0; for (const t of ts) { x += t.x; y += t.y; } return { x: x / ts.length, y: y / ts.length }; }
function logClaimed(team, e, sq, me) { for (const o of G.units) if (!o.dead && o !== me && o.team === team && o.def.supply && o.job && (o.job.u === e || (sq && o.job.sq === sq))) return true; return false; }
// Demande manuelle (bouton « Ravitailler ») : passe avant tout le reste
function logRequest(team, units) {
  const T = G.teams[team]; T.logReq = (T.logReq || []).filter(r => !r.u.dead && !logDone(r)); let n = 0; const seen = new Set();
  for (const u of units) { if (u.dead || u.down || u.kind === 'air' || u.kind === 'struct' || u.def.supply) continue; const sq = u.sq && u.kind === 'inf' ? u.sq : null, key = sq || u; if (seen.has(key)) continue; seen.add(key);
    if (T.logReq.some(r => (sq ? r.sq === sq : r.u === u))) continue;
    const on = G.units.find(o => !o.dead && o.team === team && o.def.supply && o.job && (sq ? o.job.sq === sq : o.job.u === u)); if (on) { if (!on.job.manual) { on.job.manual = true; on.job.why = 'à la demande'; T.logReq.push(on.job); n++; } continue; }   // un camion y allait déjà de lui-même : sa mission devient une demande
    const job = { u, sq, manual: true, t: G.time, why: 'à la demande' }; if (logDone(job)) continue; T.logReq.push(job); n++; }
  return n;
}
function logCancelRequest(team, units) { const T = G.teams[team]; if (!T.logReq) return 0; const n0 = T.logReq.length; T.logReq = T.logReq.filter(r => !units.includes(r.u) && !(r.sq && units.some(u => u.sq === r.sq))); for (const o of G.units) if (!o.dead && o.team === team && o.job && o.job.manual && (units.includes(o.job.u) || (o.job.sq && units.some(u => u.sq === o.job.sq)))) logDrop(o, 0); return n0 - T.logReq.length; }
// File d'attente d'un camp, par priorité : demandes d'abord, puis pannes sèches, carburant bas, munitions basses ; à priorité égale, le plus proche
function logQueue(u) {
  const T = G.teams[u.team], out = [];
  for (const r of T.logReq || []) { if (r.u.dead && !r.sq) continue; if (logDone(r) || logClaimed(u.team, r.u, r.sq, u)) continue; const p = logPoint(r); if (p) out.push({ job: r, p: 1000 - dist(u.x, u.y, p.x, p.y) / 20 }); }
  if (u.logFor && !u.logFor.members.some(m => !m.dead)) u.logFor = null;   // l'escouade servie n'existe plus
  if (u.logFor) { for (let k = out.length - 1; k >= 0; k--) if (out[k].job.sq !== u.logFor) out.splice(k, 1); }   // camion affecté : il ne sert que son escouade
  if (u.logAuto !== false && !T.logAutoOff && !G.ablLog) { const sqSeen = new Set();
    for (const e of G.units) { if (e.team !== u.team) continue; const nd = logNeed(e); if (!nd) continue; const d = dist(u.x, u.y, e.x, e.y); if (d > 1500) continue;
      const sq = e.kind === 'inf' && e.sq ? e.sq : null; if (u.logFor && sq !== u.logFor) continue; if (sq) { if (sqSeen.has(sq)) continue; sqSeen.add(sq); }
      if (G.time < (e.logSkipT || 0) || logClaimed(u.team, e, sq, u)) continue;
      let near = false; for (const o of G.units) if (o !== u && !o.dead && o.team === u.team && o.def.supply && o.cargo > 5 && !o.returning && dist(o.x, o.y, e.x, e.y) < 135) { near = true; break; } if (near) continue;   // un autre camion est déjà sur place
      out.push({ job: { u: e, sq, manual: false, t: G.time, why: nd.why }, p: nd.p * logWeight(T, e, nd) * (!G.ablLogRoute && logIsolated(e) ? 1.3 : 1) - d / 20 }); } }
  out.sort((a, b) => b.p - a.p); return out;
}
// Priorité choisie par le camp : ce qui compte le plus passe devant (les demandes manuelles restent en tête)
const LOG_PRIOS = { equil: 'Équilibré', fuel: 'Carburant d’abord', ammo: 'Munitions d’abord', veh: 'Véhicules d’abord', inf: 'Infanterie d’abord' };
function logWeight(T, e, nd) { const p = T.logPrio || 'equil'; return p === 'fuel' && /carburant|panne/.test(nd.why) ? 1.8 : p === 'ammo' && /munitions/.test(nd.why) ? 1.8 : p === 'veh' && e.kind === 'veh' ? 1.8 : p === 'inf' && e.kind === 'inf' ? 1.8 : 1; }
// Envoi direct d'un camion vers une unité ou son escouade : remplace sa mission en cours (« modifier la destination »)
function logSend(truck, e) {
  if (!truck || truck.dead || !truck.def.supply || !e || e.dead || e.team !== truck.team || e.def.supply) return false; const T = G.teams[truck.team], sq = e.kind === 'inf' && e.sq ? e.sq : null;
  if (truck.job) logDrop(truck, 0); for (const o of G.units) if (!o.dead && o !== truck && o.team === truck.team && o.job && (sq ? o.job.sq === sq : o.job.u === e)) logDrop(o, 0);   // un seul camion par destinataire
  T.logReq = (T.logReq || []).filter(r => !(sq ? r.sq === sq : r.u === e)); const job = { u: e, sq, manual: true, t: G.time, why: 'à la demande' }; T.logReq.push(job);
  truck.job = job; truck.jobSt = truck.returning ? 'reload' : 'go'; truck.jobMoveT = 0; truck.logHoldT = 0; T.logJobs = (T.logJobs || 0) + 1; return true;
}
function logAssign(truck, sq) { if (!truck || truck.dead || !truck.def.supply) return false; if (truck.job && sq && truck.job.sq !== sq) logDrop(truck, 0); truck.logFor = sq || null; return true; }
// État logistique d'un camp : tout ce que montre le tableau de bord
function logSummary(team) {
  const T = G.teams[team], S = { supply: Math.floor(T.supply), pending: Math.round(T.pending || 0), convoy: Math.max(0, Math.ceil(T.convT || 0)), prio: T.logPrio || 'equil', autoOff: !!T.logAutoOff, trucks: [], needs: [], depots: 0, depotList: [], stock: 0, dry: 0, short: 0, missAmmo: 0, missFuel: 0, cargo: 0, cargoMax: 0, hist: (T.logHist || []).slice(), reqs: (T.logReq || []).filter(r => !logDone(r)).length };
  const groups = new Map();
  for (const u of G.units) { if (u.dead || u.team !== team) continue;
    if (u.kind === 'struct') { if (isDepot(u) && !u.site) { S.depots++; depotInit(u); S.stock += u.stock; S.depotList.push({ u, name: u.def.name, stock: u.stock, max: depotMax(u) }); } continue; }
    if (u.def.supply) { S.cargo += u.cargo; S.cargoMax += u.def.cargo; S.trucks.push({ u, cargo: u.cargo / u.def.cargo, fuel: u.def.fuel ? u.fuel / u.def.fuel : 1, st: u.dry ? 'à sec' : u.returning ? 'retour au QG' : !u.job ? (u.logAuto === false || T.logAutoOff ? 'à l’arrêt (auto coupé)' : 'disponible') : u.jobSt === 'danger' ? 'suspendu, menace' : u.jobSt === 'serve' ? 'ravitaille' : 'en route', dest: u.job ? logName(u.job) : '', why: u.job ? u.job.why : '', manual: !!(u.job && u.job.manual), auto: u.logAuto !== false, sq: u.logFor || null }); continue; }
    if (u.down || u.inV || u.inTent || u.abandoned || u.kind === 'air' || u.def.convoy) continue;
    const sq = u.kind === 'inf' && u.sq ? u.sq : null, key = sq || u; let g = groups.get(key);
    if (!g) { g = { u, sq, name: sq ? sq.name : u.def.short || u.def.name, n: 0, ammo: 0, ammoMax: 0, fuel: -1, dry: false, p: 0, why: '' }; groups.set(key, g); }
    g.n++; if (u.def.ammo) { g.ammo += u.ammo; g.ammoMax += u.def.ammo; S.missAmmo += u.def.ammo - u.ammo; } if (u.def.fuel && u.fuel !== undefined) { g.fuel = u.fuel / u.def.fuel; S.missFuel += u.def.fuel - u.fuel; if (u.dry) { g.dry = true; S.dry++; } }
    const nd = logNeed(u); if (nd && nd.p > g.p) { g.p = nd.p; g.why = nd.why; } }
  for (const g of groups.values()) { g.ammoK = g.ammoMax ? g.ammo / g.ammoMax : -1; g.asked = (T.logReq || []).some(r => g.sq ? r.sq === g.sq : r.u === g.u); g.truck = G.units.find(o => !o.dead && o.team === team && o.job && (g.sq ? o.job.sq === g.sq : o.job.u === g.u)) || null; if (g.p >= 100) S.short++; S.needs.push(g); }
  S.needs.sort((a, b) => b.p - a.p || (a.ammoK < 0 ? 1 : a.ammoK) - (b.ammoK < 0 ? 1 : b.ammoK));
  S.free = S.trucks.filter(t => t.st === 'disponible').length; S.busy = S.trucks.filter(t => t.dest).length;
  S.check = logCheck(team); S.missFuelCargo = S.missFuel * DEPOT.fuelCargo; S.needCargo = Math.round(S.missAmmo + S.missFuelCargo); S.cover = S.needCargo ? Math.min(1, S.cargo / S.needCargo) : 1;   // part des besoins que couvrent les cargaisons en route
  return S;
}
function logSay(u, txt, cls) { if (u.team === G.view && !G.observer) say('Ravitaillement : ' + txt, cls); }
function logName(job) { return job.sq ? 'escouade ' + job.sq.name : job.u.def.name; }
function logDrop(u, hold) { const T = G.teams[u.team], j = u.job; if (j && j.manual && T.logReq) T.logReq = T.logReq.filter(r => r !== j && !(r.u === j.u && r.sq === j.sq)); u.job = null; u.jobSt = null; if (hold) u.logHoldT = G.time + hold; }
function logDanger(u) {
  if (G.time - (u.lastHitT || -99) < 3) return true; let d = false;
  forNear(u.x, u.y, 250, e => { if (!d && e.team !== u.team && !e.dead && !e.down && e.def.weapons && e.def.weapons.length && !e.def.strike && G.time - e.seenAt[u.team] < 1 && dist(u.x, u.y, e.x, e.y) < 240) d = true; });
  return d;
}
function supplyThink(u, dt) {
  u.roleT -= dt; if (u.roleT > 0) return; u.roleT = 0.5;
  const cap = u.def.cargo, T = G.teams[u.team];
  if (u.cargo > 0) forNear(u.x, u.y, 135, e => {
    if (e.team !== u.team || e.dead || e.down || !e.def.ammo || e.ammo >= e.def.ammo || dist(u.x, u.y, e.x, e.y) > 135 || u.cargo <= 0) return;
    const give = Math.min(e.def.ammo - e.ammo, Math.max(10, e.def.ammo * 0.12), u.cargo); e.ammo += give; u.cargo -= give; e.resupT = G.time; restock(e); logLed(u.team).given += give; T.logAmmo = (T.logAmmo || 0) + give; if (u.job) u.job.ammo = (u.job.ammo || 0) + give;
  });
  if (u.xfer && xferThink(u)) return;   // transfert vers un dépôt avancé
  const depot = logDepot(u); if (!depot) return;
  const dd = dist(u.x, u.y, depot.x, depot.y);
  if (dd < 190 && u.cargo < cap) {
    depotInit(depot); const take = Math.min(cap - u.cargo, cap * 0.2, depot.stock); depot.stock -= take; u.cargo += take; logLed(u.team).loaded += take;   // le camion charge sur le stock du dépôt, pas plus
    if (take <= 0 && u.returning && u.team === G.view && !G.observer && G.time > (T.stockSayT || 0)) { T.stockSayT = G.time + 30; say('Dépôt vide : les camions attendent le prochain convoi', 'bad'); }
    if (u.cargo >= cap && u.returning) { u.returning = false; if (u.job) { u.jobSt = 'go'; u.jobMoveT = 0; logSay(u, 'cargaison refaite, le camion repart vers ' + logName(u.job)); } else if (u.post) { const p = u.post; u.post = null; orderMove(u, p.x, p.y); } }
  }
  // réserves épuisées : retour au QG, la mission attend le plein
  if (u.cargo <= 2 && !u.returning && G.time > u.manualT) { u.post = u.job ? null : { x: u.x, y: u.y }; u.returning = true; if (u.job) { u.jobSt = 'reload'; logSay(u, 'cargaison épuisée, retour au QG', 'bad'); } orderMove(u, depot.x, depot.y + 100); return; }
  if (u.returning || u.dry || G.time < u.manualT) return;   // un ordre direct du joueur passe avant la mission
  if (xferAuto(u)) return;
  // danger immédiat : la mission est suspendue, le camion s'écarte ; elle reprend six secondes après la dernière menace
  if (u.job && logDanger(u)) {
    u.jobSafeT = G.time + 6;
    if (u.jobSt !== 'danger') { u.jobSt = 'danger'; T.logPauses = (T.logPauses || 0) + 1; logSay(u, 'sous la menace, mission suspendue (' + logName(u.job) + ')', 'bad');
      const th = threatPoint(u), a = Math.atan2(u.y - th.y, u.x - th.x), f = nearestFree(Math.floor((u.x + Math.cos(a) * 240) / CELL), Math.floor((u.y + Math.sin(a) * 240) / CELL), true); if (f >= 0) orderMove(u, cellX(f), cellY(f)); }
    return;
  }
  if (u.job && u.jobSt === 'danger') { if (G.time < (u.jobSafeT || 0)) return; u.jobSt = 'go'; u.jobMoveT = 0; T.logResumes = (T.logResumes || 0) + 1; logSay(u, 'zone dégagée, mission reprise (' + logName(u.job) + ')', 'good'); }
  // mission en cours
  if (u.job) {
    const j = u.job, p = logPoint(j);
    if (!p || logDone(j)) { if (p) { T.logDone = (T.logDone || 0) + 1; (T.logHist = T.logHist || []).unshift({ t: Math.round(G.time), to: logName(j), why: j.why, manual: !!j.manual, ammo: Math.round(j.ammo || 0), fuel: Math.round(j.fuel || 0) }); if (T.logHist.length > 12) T.logHist.length = 12; logSay(u, logName(j) + ' ravitaillé' + (j.sq ? 'e' : ''), 'good'); } logDrop(u, 0); }
    else { const d = dist(u.x, u.y, p.x, p.y);
      if (d > 105) { u.jobSt = 'go'; if (G.time > (u.jobMoveT || 0)) { u.jobMoveT = G.time + 2.5; const w = logRoute(u, j, p), dw = dist(u.x, u.y, w.x, w.y) || 1; if (w === p) orderMove(u, p.x + (u.x - p.x) / d * 75, p.y + (u.y - p.y) / d * 75); else if (!w.follow || dw > 110) orderMove(u, w.x + (u.x - w.x) / dw * (w.follow ? 80 : 0), w.y + (u.y - w.y) / dw * (w.follow ? 80 : 0)); } if (G.time - j.t > 150) { for (const t of logTargets(j)) t.logSkipT = G.time + 60; logDrop(u, 5); } }   // inatteignable : on passe au suivant
      else { if (u.jobSt !== 'serve') { u.jobSt = 'serve'; u.jobServeT = G.time; u.path = null; u.want = null; u.order = null; } if (G.time - u.jobServeT > 45) { for (const t of logTargets(j)) t.logSkipT = G.time + 40; logDrop(u, 0); } } }
    if (u.job) return;
  }
  // nouvelle mission : la première de la file
  if (G.time < (u.logHoldT || 0) || u.cargo < cap * 0.08) return;
  const q = logQueue(u); u.logWait = q.length;
  if (!q.length && u.logFor && G.time > (u.jobMoveT || 0)) { const ms = u.logFor.members.filter(m => !m.dead && !m.down); if (ms.length) { let x = 0, y = 0; for (const m of ms) { x += m.x; y += m.y; } x /= ms.length; y /= ms.length; const d = dist(u.x, u.y, x, y), h = teamHQ(u.team); if (d > 300 && !logDanger(u)) { u.jobMoveT = G.time + 4; const a = h ? Math.atan2(h.y - y, h.x - x) : 0; orderMove(u, x + Math.cos(a) * 170, y + Math.sin(a) * 170); } } }   // camion affecté : il se tient 170 px derrière son escouade, côté QG
  if (q.length) { const j = q[0].job; j.t = G.time; u.job = j; u.jobSt = 'go'; u.jobMoveT = 0; u.logWait = q.length - 1; T.logJobs = (T.logJobs || 0) + 1; logSay(u, 'en route vers ' + logName(j) + ' (' + j.why + ')' + (q.length > 1 ? ', ' + (q.length - 1) + ' en attente' : '')); }
}

// ---------- Mise à jour d'une unité au sol ----------
function updateGround(u, dt) {
  const d = u.def, inf = u.kind === 'inf';
  if (u.abandoned) { u.moving = false; u.target = null; u.path = null; u.want = null; return; }
  if (u.immob) { u.path = null; u.want = null; u.moving = false; if (u.order && (u.order.type === 'move' || u.order.type === 'amove')) u.order = null; }   // immobilisé : il ne roule plus, mais il tire
  if (d.bridger && u.bridgeT > G.time && !u.bridgeUsed && layBridge(u) === 'ok') { u.bridgeT = 0; orderStop(u); if (u.team === G.view) say('Pont posé', 'good'); }
  if (inf) { const sc = u.stance || 'auto';   // posture : choisie par le joueur, ou automatique
    if (sc === 'prone' && !u.aid && !u.carry) u.prone = true;
    else if (sc === 'stand' || sc === 'crouch') { if (u.sup > 0.85) u.prone = true; else if (u.sup < 0.5) u.prone = false; }   // posture imposée : on ne se couche que sous un feu écrasant
    else if (u.sup > 0.6 || (G.time < (u.proneT || 0) && !u.moving)) u.prone = true; else if (u.sup < 0.3) u.prone = false;
    u.crouch = !u.prone && !u.aid && !u.carry && (sc === 'crouch' || (sc === 'auto' && !u.moving && (u.inCover >= 0.3 || G.time - u.fireT < 4))); }
  u.scanT -= dt;
  let scan = false;
  if (u.scanT <= 0) { u.scanT = 0.28 + Math.random() * 0.14; acquire(u); if (inf) coverThink(u); scan = true; }
  if (u.inB) {   // dans un bâtiment : on se poste à la fenêtre qui donne sur la cible et on tire
    const ob = u.inB; if (ob.gone) { u.inB = null; u.obsId = 0; return; }
    if (scan) { const t = u.target || (u.hitFrom && !u.hitFrom.dead && G.time - u.lastHitT < 6 ? u.hitFrom : null); if (t) { const p = windowPos(ob, t.x, t.y, u.id); u.x = p.x; u.y = p.y; } }
    u.moving = false; if (d.launcher) launcherThink(u, dt); if (d.weapons.length) combat(u, dt);
    return;
  }
  if (inf && !d.medic) aidThink(u, dt, scan);
  if (d.launcher) launcherThink(u, dt);
  if (d.medic) medicThink(u, dt); else if (d.engineer) engineerThink(u, dt); else if (d.supply) supplyThink(u, dt); else if (d.ambulance || u.medevac) ambThink(u, dt);
  // zone sécurisée : une fois le calme revenu, chacun regagne son poste
  if (u.secure && !u.order && !u.path && !u.want && !u.busy && !u.target && G.time > (u.secT || 0)) {
    u.secT = G.time + 3; const s = u.secure;
    if (dist(u.x, u.y, s.sx, s.sy) > 90) { orderMove(u, s.sx, s.sy, 'amove'); u.order.cov = 70; u.secure = s; }
  }
  // l'IA renvoie d'elle-même les unités à sec se ravitailler
  if (d.ammo && u.ammo <= 0 && G.teams[u.team].ai && !u.retreat) { const dp = teamHQ(u.team, u); if (dp) { u.retreat = true; orderMove(u, dp.x + rand(-80, 80), dp.y + 110); } }
  if (u.retreat && u.ammo > d.ammo * 0.5) u.retreat = false;

  if (!inf && d.fuel) fuelThink(u, dt);
  if (!inf && scan && !d.convoy) vehThink(u);
  if (inf && scan && !u.inB && (!d.medic || (!u.healT && !u.carry && !u.fetch))) nerveThink(u);
  const o = u.order, tgt = u.target; let hold = false;
  if (o && !u.busy) {
    if (o.type === 'amove') {
      const rng = tgt ? rangeVs(u, tgt) : 0, dd = tgt ? dist(u.x, u.y, tgt.x, tgt.y) : 0;
      if (tgt && rng > 0 && dd <= rng * 0.95 && (u.ammo > 0 || !d.ammo)) {
        u.engT = G.time;
        if (!u.engaged) { u.engaged = true; if (inf) { u.path = null; u.want = null; u.coverT = G.time + 3; seekCover(u, u.x, u.y, 95, tgt); } }
        hold = !u.coverGo;
      } else if (u.engaged && !u.coverGo && G.time - u.engT > 1.3) { u.engaged = false; releaseCover(u); u.want = { x: o.x, y: o.y }; u.path = null; }
      else if (u.engaged) hold = !u.coverGo;
      else if (!u.path && !u.want) { if (dist(u.x, u.y, o.x, o.y) < 60) u.order = null; else u.want = { x: o.x, y: o.y }; }
    } else if (o.type === 'enter') {
      const ob = o.ob;
      if (!ob || ob.gone) u.order = null;
      else if (edgeDist(u.x, u.y, ob) < 24) { if (canEnter(u, ob)) enterBuilding(u, ob); else { u.order = null; u.coverT = 0; } }
      else if (!u.path && !u.want) { o.tries = (o.tries || 0) + 1; if (o.tries > 4) u.order = null; else { const dr = doorOf(ob); u.want = { x: dr.x, y: dr.y }; } }
    } else if (o.type === 'escort') {
      const v = o.v;
      if (!v || v.dead) u.order = null;
      else if (o.adv && (!v.order || v.order.adv !== o.adv)) u.order = null;   // le blindé est arrivé
      else {
        if (u.hitFrom && !u.hitFrom.dead && u.hitFrom.kind !== 'air' && G.time - u.fireT < 1.5) { v.escThr = u.hitFrom; v.escThrT = G.time + 5; }
        const s = escortSlot(v, o.slot), dd = dist(u.x, u.y, s.x, s.y);
        if (!(G.time < v.escRst)) { v.escRst = G.time + 1; v.escSpd = 1e9; }
        v.escT = G.time + 0.6; v.escSpd = Math.min(v.escSpd, u.def.speed); if (dd > 75) v.escLagT = G.time + 0.4;
        if (dd > 6 && !(G.time < (u.escFreeT || 0) && !v.moving)) {
          if (dd < 170 && lineFree(u.x, u.y, s.x, s.y, false)) { u.path = [{ x: s.x, y: s.y }]; u.pi = 0; u.want = null; }
          else { u.repT -= dt; if (u.repT <= 0 && !u.want) { u.repT = 0.6; u.want = { x: s.x, y: s.y }; } }
        } else if (!v.moving) u.ang = turnToward(u.ang, v.ang, 6 * dt);
      }
    } else if (o.type === 'board') {
      const v = o.v;
      if (!v || v.dead || !(v.pax || v.abandoned || (v.kind === 'veh' && v.team === u.team && crewVacant(v)))) u.order = null;
      else if (dist(u.x, u.y, v.x, v.y) < Math.min(v.r, 30) + 18) { if (v.abandoned) captureVehicle(u, v); else if (v.team === u.team && v.kind === 'veh' && crewVacant(v) && (o.crew || !v.pax || u.type === 'crewman')) { if (!seatTake(u, v)) u.order = null; } else if (!v.pax) u.order = null; else if (livePax(v).length < v.def.carry) boardVehicle(u, v); else u.order = null; }
      else { u.repT -= dt; if (u.repT <= 0 && !u.want) { u.repT = 1; u.want = { x: v.x, y: v.y }; } }
    } else if (o.type === 'attack') {
      const t = o.target;
      if (!t || t.dead || t.down || (t.kind !== 'struct' && G.time - t.seenAt[u.team] > 4)) { u.order = null; u.path = null; u.want = null; }
      else {
        const rng = rangeVs(u, t) || 60, dd = dist(u.x, u.y, t.x, t.y);
        const clear = dd <= rng * 0.92 && (G.time - (u.noLos || -9) > 0.6);
        if (clear) { u.path = null; u.want = null; hold = true; }
        else { u.repT -= dt; if (u.repT <= 0 && !u.want) { u.repT = 1.1; u.want = { x: t.x, y: t.y }; } }
      }
    }
  }
  if (u.want && G.pathBudget > 0) {
    G.pathBudget--; const w = u.want; u.want = null;
    u.path = findPath(u.x, u.y, w.x, w.y, u.kind === 'veh'); u.pi = 0;
    if (!u.path) { if (u.coverGo) releaseCover(u); else if (u.order && u.order.type === 'move') u.order = null; }
  }
  if (!hold) moveGround(u, dt); else u.moving = false;
  if (d.weapons.length) combat(u, dt);
}

// ---------- Aérien ----------
function updateAir(u, dt) {
  const d = u.def; u.anim += dt;
  if (d.strike) { strikeUpdate(u, dt); return; }
  if (d.battery) { u.battery -= dt; if (u.battery <= 0) { killUnit(u); return; } }
  if (d.weapons.length) { u.scanT -= dt; if (u.scanT <= 0) { u.scanT = 0.3; acquire(u); } }
  if (d.supply) supplyThink(u, dt);
  if (d.medevac) { u.medT = (u.medT || 0) - dt; if (u.medT <= 0) { u.medT = 0.5; forNear(u.x, u.y, 90, e => { if (e.team === u.team && e.down && !e.dead && !e.inTent && !e.carrier && dist(u.x, u.y, e.x, e.y) < 90) { e.treat += 0.6; if (e.treat >= 3.5) revive(e); } }); } }
  let tx = u.x, ty = u.y; const sp = d.speed, o = u.order;
  if (d.kamikaze) {
    if (o && o.type === 'attack') {
      const t = o.target;
      if (!t || t.dead) u.order = o.keep && o.keep.x !== undefined ? { type: 'move', x: o.keep.x, y: o.keep.y } : null;   // cible perdue : la munition rôdeuse reprend sa ronde
      else { tx = t.x; ty = t.y; if (dist(u.x, u.y, t.x, t.y) < Math.min(t.r, 30) * 0.7 + 9) { const k = d.kamikaze; damage(t, k.dmg * armorMult(k.ap, t.def.armor), u, true); explode(u.x, u.y, k.dmg * 0.5, k.ap, k.splash, u.team, u, t, t.kind === 'air'); killUnit(u); return; } }
    } else if (d.loiter) {   // rôde en cercle et choisit seule sa cible
      const c = o || u.home || u; u.orb = (u.orb || 0) + dt * sp / d.orbit; tx = c.x + Math.cos(u.orb) * d.orbit; ty = c.y + Math.sin(u.orb) * d.orbit;
      u.roleT -= dt;
      if (u.roleT <= 0) { u.roleT = 0.5; const t = bestHardTarget(u, 560); if (t) { orderAttack(u, t); u.order.keep = c; } }
    } else if (o) { tx = o.x; ty = o.y; }
  } else if (d.orbit) {
    if (d.ammo) {   // drone armé : à court de missiles, il rentre se réarmer puis revient sur zone
      const need = WEAPONS[d.weapons[0]].use;
      if (u.ammo < need && !u.rearm) { const dp = teamHQ(u.team, u); if (dp) { u.rearm = o ? { x: o.x, y: o.y } : { x: u.x, y: u.y }; u.order = { type: 'move', x: dp.x, y: dp.y }; } }
      else if (u.rearm && u.ammo >= d.ammo) { u.order = { type: 'move', x: u.rearm.x, y: u.rearm.y }; u.rearm = null; }
    }
    if (u.order && u.order.type === 'attack' && (!u.order.target || u.order.target.dead)) u.order = { type: 'move', x: u.x, y: u.y };
    const c = u.order ? (u.order.target || u.order) : (u.home || u); u.orb = (u.orb || 0) + dt * sp / d.orbit; tx = c.x + Math.cos(u.orb) * d.orbit; ty = c.y + Math.sin(u.orb) * d.orbit; }
  else if (o) {
    if (o.type === 'attack') { const t = o.target; if (!t || t.dead || t.down) u.order = null; else if (dist(u.x, u.y, t.x, t.y) > (rangeVs(u, t) || 200) * 0.8) { tx = t.x; ty = t.y; } }
    else if (o.type === 'amove' && u.target && dist(u.x, u.y, u.target.x, u.target.y) <= rangeVs(u, u.target) * 0.85) { /* tient sa position et tire */ }
    else { tx = o.x; ty = o.y; }
  }
  const dx = tx - u.x, dy = ty - u.y, L = Math.hypot(dx, dy); let dvx = 0, dvy = 0;
  if (L > 5) { const s = (d.orbit || d.kamikaze) ? sp : Math.min(sp, L * 2.2); dvx = dx / L * s; dvy = dy / L * s; }
  const k = Math.min(1, dt * (d.kamikaze ? 5 : 2.4)); u.vx += (dvx - u.vx) * k; u.vy += (dvy - u.vy) * k;
  u.x = clamp(u.x + u.vx * dt, 5, WORLD_W - 5); u.y = clamp(u.y + u.vy * dt, 5, WORLD_H - 5);
  const v = Math.hypot(u.vx, u.vy); u.moving = v > 14;
  if (u.target && d.weapons.length && !d.orbit) u.ang = turnToward(u.ang, Math.atan2(u.target.y - u.y, u.target.x - u.x), 3.5 * dt);
  else if (v > 14) u.ang = turnToward(u.ang, Math.atan2(u.vy, u.vx), 5 * dt);
  if (d.weapons.length) combat(u, dt);
}
function callStrike(team, x, y, kind) {
  const S = STRIKES[kind] || STRIKES.bomb, T = G.teams[team]; if (T.strikeT > 0 || T.supply < S.cost) return false;
  T.supply -= S.cost; T.strikes = (T.strikes || 0) + 1; T.strikeT = ECO.strikeCd;
  const sx = T.dir > 0 ? -260 : WORLD_W + 260, sy = clamp(y + rand(-260, 260), 100, WORLD_H - 100), a = Math.atan2(y - sy, x - sx);
  const f = spawnUnit(S.plane, team, sx, sy, { ang: a, strikeAt: { x, y }, bombs: S.n, bombT: 0, sk: S });
  f.seenAt = [1e9, 1e9, 1e9, 1e9];
  if (team === G.view) say('Frappe aérienne en route', 'good'); else if (visibleAt(x, y)) say('Avion ennemi en approche !', 'bad');
  return true;
}
function visibleAt() { return true; }
function strikeUpdate(u, dt) {
  const sp = u.def.speed; u.x += Math.cos(u.ang) * sp * dt; u.y += Math.sin(u.ang) * sp * dt; u.seenAt[0] = u.seenAt[1] = G.time;
  const s = u.strikeAt, ahead = (s.x - u.x) * Math.cos(u.ang) + (s.y - u.y) * Math.sin(u.ang);
  if (u.bombs > 0 && ahead < 190 + ((u.sk ? u.sk.n * u.sk.gap : 276) - 276) / 2) {
    u.bombT -= dt;
    if (u.bombT <= 0) {
      const S = u.sk || STRIKES.bomb; u.bombT = S.int; const k = S.n - u.bombs; u.bombs--;
      const tx = s.x + Math.cos(u.ang) * (k - (S.n - 1) / 2) * S.gap + rand(-S.jit, S.jit), ty = s.y + Math.sin(u.ang) * (k - (S.n - 1) / 2) * S.gap + rand(-S.jit, S.jit);
      G.projs.push({ kind: 'bomb', x: u.x, y: u.y, sx: u.x, sy: u.y, tx, ty, team: u.team, owner: null, dmg: S.dmg, ap: S.ap, splash: S.splash, t: 0, T: 0.55 });
    }
  }
  if (u.x < -400 || u.x > WORLD_W + 400 || u.y < -400 || u.y > WORLD_H + 400) { u.dead = true; }
}

// ---------- Bâtiments, chantiers, production ----------
function canPlace(type, x, y, rot, team) {
  const d = UNITS[type], f = footprint(d, x, y, rot);
  if (x < 40 || y < 40 || x > WORLD_W - 40 || y > WORLD_H - 40) return null;
  for (const c of f.cells) { if (!inb(c.cx, c.cy)) return null; const i = c.cx + c.cy * GW; if (World.block[i]) return null; if (d.terrain === 'trench' && World.zone[i] >= 0.7) return null;
    if (d.terrain === 'plank' ? World.trench[i] !== 1 : World.trench[i] === 2) return null; }   // passerelle : sur une tranchée ; rien ne se bâtit dans l'eau
  for (const u of G.units) { if (u.dead) continue; if (u.type === 'site' && dist(u.x, u.y, f.x || x, f.y || y) < 30) return null; if (d.fw && u.kind === 'struct' && u.type !== 'site' && !u.def.fw && dist(u.x, u.y, f.x, f.y) < 20) return null; }
  return d.fw ? f : { cells: [], x, y, fw: 0, fh: 0 };
}
function placeSite(type, team, x, y, rot) {
  const d = UNITS[type], T = G.teams[team], f = canPlace(type, x, y, rot, team);
  if (!f || T.supply < d.cost) return null;
  T.supply -= d.cost;
  const s = spawnUnit('site', team, f.x, f.y, { build: type, progress: 0, need: d.time, rot: rot ? 1 : 0, reach: Math.max(f.fw, f.fh) * CELL / 2 + 16, r: Math.max(16, Math.max(f.fw, f.fh) * CELL / 2), fcells: f.cells, seenAt: [-9, -9] });
  s.hp = s.maxHp = 150; return s;
}
function completeSite(s) {
  const d = UNITS[s.build]; s.dead = true; s.silent = true;
  const cells = s.tcells || (s.fcells || []).filter(c => inb(c.cx, c.cy)).map(c => c.cx + c.cy * GW);
  if (d.terrain === 'sandbag') { for (const i of cells) if (!World.block[i]) addObs('sandbag', [i]); evictFrom(cells); }
  else if (d.terrain === 'plank') { for (const i of cells) if (World.trench[i] === 1) { World.trench[i] = 0; paintPlank(i); } }
  else if (d.terrain === 'trench') { for (const i of cells) { World.zone[i] = Math.max(World.zone[i], 0.72); World.trench[i] = 1; } paintTrench(cells); }
  else { const u = spawnUnit(s.build, s.team, s.x, s.y, { rot: s.rot }); if (d.hq) say(s.team === G.view ? 'Nouveau QG opérationnel' : 'L’ennemi a établi un nouveau QG', s.team === G.view ? 'good' : 'bad'); u.everSeen[s.team] = true;
    if (d.tent) for (let k = 0; k < 2; k++) { const f = nearestFree(Math.floor(u.x / CELL) + (k ? 2 : -2), Math.floor(u.y / CELL) + 2, false); if (f >= 0) spawnUnit('medic', s.team, cellX(f), cellY(f), { tent: u }); } }
  Sfx.at('click', s.x, s.y);
}
// ---- Équipages, véhicules abandonnés et reprise
function crewNeed(v) { return Math.min(2, v.def.crew || 1); }
function bailCrew(v, p, hurt) {
  const out = [];
  for (let k = 0, kn = v.seats ? v.seats.filter(x => x.s === 1).length : (v.def.crew || 0); k < kn; k++) { if (Math.random() > p) continue; const a = rand(0, TAU), f = nearestFree(Math.floor((v.x + Math.cos(a) * (v.r + 12)) / CELL), Math.floor((v.y + Math.sin(a) * (v.r + 12)) / CELL), false);
    const c = spawnUnit('crewman', v.team, cellX(f), cellY(f), {}); if (hurt) c.hp = rand(25, 60); c.sup = 0.5; out.push(c); }
  return out;
}
function abandonVehicle(v) {
  if (v.pax && v.pax.length) unloadVehicle(v);
  if (typeof crewEvac === 'function') crewEvac(v); const crew = bailCrew(v, 1, false); if (v.seats) for (const x of v.seats) x.s = 0; const hq = teamHQ(v.team); if (hq && G.teams[v.team].ai) { const a = Math.atan2(hq.y - v.y, hq.x - v.x); for (const c of crew) orderMove(c, v.x + Math.cos(a) * 150 + rand(-30, 30), v.y + Math.sin(a) * 150 + rand(-30, 30), 'move'); }   // l'équipage se replie d'une centaine de mètres et attend
  if (v.sq) leaveSquad(v);
  G.teams[v.team].abandons = (G.teams[v.team].abandons || 0) + 1; v.abandoned = true; v.capTeam = -1; v.crewIn = 0; v.order = null; v.path = null; v.want = null; v.target = null; v.moving = false; v.escT = 0;
  G.sel = G.sel.filter(u => u !== v);
  if (v.team === G.view) say(v.def.name + ' : l’équipage a évacué', 'bad'); else if (visibleTo(v, G.view)) say(v.def.name + ' ennemi abandonné — il peut être repris', 'good');
}
// Un fantassin monte dans un véhicule abandonné ; quand il y en a assez, l'engin repart sous leurs couleurs
function captureVehicle(u, v) {
  if (v.capTeam !== u.team) { v.capTeam = u.team; v.crewIn = 0; }
  v.crewIn++; releaseCover(u); if (u.sq) leaveSquad(u); u.dead = true; G.sel = G.sel.filter(x => x !== u);
  if (v.crewIn < crewNeed(v)) return;
  const was = v.team; G.teams[u.team].captures = (G.teams[u.team].captures || 0) + (was !== u.team ? 1 : 0); if (was !== u.team && v.def.supply && v.cargo > 0) { logLed(was).lost += v.cargo; logLed(u.team).spawn += v.cargo; if (v.job) logDrop(v, 0); v.logFor = null; }   // camion capturé : sa cargaison change de comptes
  v.team = u.team; v.abandoned = false; { const S = crewSeats(v); let k = v.crewIn; for (const x of S) { x.s = k-- > 0 ? 1 : 0; } crewAuto(v); crewEval(v); } v.target = null; v.order = null; v.seenAt = [G.time, G.time, G.time, G.time]; if (v.cd) v.cd = v.cd.map(() => 2);
  if (u.team === G.view) say(was === u.team ? v.def.name + ' remis en service' : v.def.name + ' ennemi capturé !', 'good'); else if (was === G.view) say('L’ennemi a capturé votre ' + v.def.name, 'bad');
  Sfx.at('click', v.x, v.y);
}
// Pose du pont : une travée de trois cases de large sur toute la largeur de l'eau, droit devant
function layBridge(u) {
  if (!u.def.bridger || u.abandoned) return 'no'; if (u.bridgeUsed) return 'used';
  const cx0 = Math.floor(u.x / CELL), cy = Math.floor(u.y / CELL); let dir = 0, start = -1;
  for (let k = 1; k <= 3 && !dir; k++) for (const s of [1, -1]) { const cx = cx0 + s * k; if (inb(cx, cy) && World.trench[cx + cy * GW] === 2) { dir = s; start = cx; break; } }
  if (!dir) return 'far';
  let end = start, n = 0; while (inb(end + dir, cy) && n < 18 && World.trench[end + dir + cy * GW] === 2) { end += dir; n++; }
  for (let r = cy - 1; r <= cy + 1; r++) for (let cx = Math.min(start, end) - 1; cx <= Math.max(start, end) + 1; cx++) { if (!inb(cx, r)) continue; const i = cx + r * GW; if (World.trench[i] === 2) { World.trench[i] = 0; paintPlank(i); } }
  u.bridgeUsed = true; Sfx.at('collapse', u.x, u.y); if (fxOn(u.x, u.y)) puffs((cellX(start + cy * GW) + cellX(end + cy * GW)) / 2, u.y, 10, 'dust', 20, 90, 1.4, 12, 22);
  return 'ok';
}
// Ordre « poser le pont » : le char roule jusqu'à la berge la plus proche sur sa ligne, puis jette la travée
function orderBridge(u) {
  if (!u.def.bridger || u.abandoned) return 'no'; if (u.bridgeUsed) return 'used';
  const r = layBridge(u); if (r !== 'far') return r;
  const cx0 = Math.floor(u.x / CELL), cy = Math.floor(u.y / CELL);
  for (let k = 4; k <= 60; k++) for (const s of [1, -1]) { const cx = cx0 + s * k; if (inb(cx, cy) && World.trench[cx + cy * GW] === 2) {
    orderMove(u, (cx - s * 2 + 0.5) * CELL, u.y, 'move'); u.bridgeT = G.time + 60; return 'go'; } }
  return 'none';
}
// IA : reprendre les véhicules abandonnés à portée quand le calme est revenu, et jeter le pont entre deux passages
function aiSupport() {
  for (const v of G.units) {
    if (v.dead) continue;
    if (v.abandoned) {
      if (G.time < (v.capT || 0) || G.time - (v.lastHitT || -9) < 6) continue;
      for (const A of G.teams) { if (!A.ai) continue;
        let foe = false; forNear(v.x, v.y, 300, e => { if (!e.dead && !e.down && e.team !== A.id && !e.abandoned && e.kind !== 'struct' && e.def.weapons.length && dist(e.x, e.y, v.x, v.y) < 300) foe = true; }); if (foe) continue;
        const c = []; forNear(v.x, v.y, 280, u => { if (u.team === A.id && u.kind === 'inf' && !u.dead && !u.down && !u.inV && !u.inB && !u.def.medic && dist(u.x, u.y, v.x, v.y) < 280) c.push(u); });
        const need = crewNeed(v) - (v.capTeam === A.id ? v.crewIn : 0); if (c.length < need) continue;
        c.sort((a, b) => (b.type === 'crewman') - (a.type === 'crewman') || dist(a.x, a.y, v.x, v.y) - dist(b.x, b.y, v.x, v.y));
        for (const u of c.slice(0, need)) { orderBoard(u, v); u.manualT = G.time + 12; } v.capT = G.time + 14; break; }
    } else if (v.def.bridger && !v.bridgeUsed && G.teams[v.team].ai && !(v.bridgeT > G.time)) {
      if (v.brRow === undefined) { let b = 0, bd = 1e9; for (const r of [27, 42, 58, 73]) { const dd = Math.abs(r * CELL - v.y); if (dd < bd) { bd = dd; b = r; } } v.brRow = b; }
      const ry = v.brRow * CELL + 12;
      if (Math.abs(v.y - ry) > 30) { if (!v.order) orderMove(v, v.x, ry, 'move'); } else orderBridge(v);
    }
  }
}
function denied(team, type) { if (G.teams[team] && G.teams[team].noProd) return true;   // mission à force fixe : aucune production
  const F = FACTIONS[G.teams[team] ? G.teams[team].fac : team]; if (!F) return false; if (F.deny.includes(type)) return true; const d = UNITS[type]; return !!(d.members && d.members.some(k => F.deny.includes(k))); }
// Camion atelier et brouilleur : effets de zone, deux fois par seconde
// Un drone a un pilote : l'opérateur le moins chargé (trois appareils au plus). Sans pilote, la liaison est perdue.
function linkDrone(d) {
  let best = null, bn = 3; for (const o of G.units) { if (o.dead || o.down || o.team !== d.team || o.type !== 'droneop') continue; let n = 0; for (const x of G.units) if (!x.dead && x.op === o && x !== d) n++; if (n < bn) { bn = n; best = o; } }
  if (best) { d.op = best; d.lostT = 0; } return best;
}
function droneLinks(dt) {
  for (const u of G.units) {
    if (u.dead || !u.needOp) continue;
    if (u.op && !u.op.dead && !u.op.down && u.op.team === u.team) { u.lostT = 0; continue; }
    if (linkDrone(u)) { if (u.team === G.view && !G.observer) say(u.def.name + ' repris par un autre opérateur'); continue; }
    u.lostT = (u.lostT || 0) + dt; if (u.lostT >= 5) { if (u.team === G.view && !G.observer) say(u.def.name + ' : liaison perdue, plus d’opérateur', 'bad'); G.teams[u.team].lostLinks = (G.teams[u.team].lostLinks || 0) + 1; killUnit(u); }
  }
}
// Une recrue rejoint une escouade existante
function joinSquad(q, u) { leaveSquad(u); q.members.push(u); u.sq = q; assignTeams(q); }
// Compléter une escouade : ce qui manque par rapport à sa dotation d'origine
function squadMissing(q) {
  const d = UNITS[q.type || 'squad_rifle']; if (!d || !d.members) return []; const have = {}; for (const m of q.members) if (!m.dead) have[m.type] = (have[m.type] || 0) + 1;
  const miss = []; for (const t of d.members) { if (have[t] > 0) have[t]--; else miss.push(t); } return miss;
}
function reinforceSquad(q) {
  const T = G.teams[q.team], hq = teamHQ(q.team), miss = squadMissing(q); if (!hq || !miss.length) return 0;
  let n = 0; for (const t of miss) { const c = UNITS[t].cost; if (T.supply < c) break; T.supply -= c; const f = nearestFree(Math.floor((hq.x + T.dir * rand(60, 120)) / CELL), Math.floor((hq.y + rand(-90, 90)) / CELL), false), u = spawnUnit(t, q.team, f >= 0 ? cellX(f) : hq.x, f >= 0 ? cellY(f) : hq.y + 60, {}); joinSquad(q, u); let x = 0, y = 0, k = 0; for (const m of q.members) if (m !== u && !m.dead && !m.down) { x += m.x; y += m.y; k++; } if (k) orderMove(u, x / k, y / k); T.made++; n++; }
  return n;
}
function supportAuras(dt) {
  for (const s of G.units) { if (s.dead || s.down || s.inV || !s.def.leader) continue;   // chef de section : ses hommes se remettent plus vite du feu
    forNear(s.x, s.y, s.def.leader, e => { if (e.team === s.team && e.kind === 'inf' && !e.dead && e.sup > 0) e.sup = Math.max(0, e.sup - 0.07); }); }
  for (const s of G.units) {
    if (s.dead || s.inV) continue; const d = s.def;
    if (d.repair && !s.moving) {
      for (const e of G.units) { if (e.dead || e.team !== s.team || e === s || (e.kind !== 'veh' && e.kind !== 'struct') || e.type === 'site' || (e.hp >= e.maxHp && !(e.immob || e.engine || e.gunOut)) || e.moving) continue;
        if (dist(s.x, s.y, e.x, e.y) < d.aura + Math.min(e.r, 40) && G.time - (e.lastHitT || -9) > 3) { e.hp = Math.min(e.maxHp, e.hp + d.repair * dt * (e.kind === 'struct' ? 2 : 1)); if (e.kind === 'veh') sysRepair(e, dt); if (Math.random() < 0.35 && fxOn(e.x, e.y)) sparks(e.x + rand(-10, 10), e.y + rand(-10, 10), 3, 40, 130); } }
    }
    if (d.clear && !s.down) {   // déminage : la mine ennemie la plus proche, deux secondes de travail
      let best = null, bd = d.clear; for (const e of G.units) { if (e.dead || !e.def.mine || e.team === s.team) continue; const dd = dist(s.x, s.y, e.x, e.y); if (dd < bd) { bd = dd; best = e; } }
      if (best) { s.clearT = (s.clearT || 0) + dt; if (s.clearT >= 2) { s.clearT = 0; if (fxOn(best.x, best.y)) puffs(best.x, best.y, 4, 'dust', 10, 40, 0.8, 6, 10); killUnit(best); G.teams[s.team].cleared = (G.teams[s.team].cleared || 0) + 1; if (s.team === G.view) say('Mine neutralisée', 'good'); } } else s.clearT = 0;
    }
    if (d.jam) {
      for (const e of G.units) { if (e.dead || e.team === s.team || e.kind !== 'air' || e.def.strike || !(e.def.battery || e.def.kamikaze || e.def.drone || e.type === 'ucav' || e.type === 'fixed_drone')) continue;
        if (dist(s.x, s.y, e.x, e.y) > d.jam * (e.def.kamikaze ? 1 : 1.45)) continue;   // les drones armés sont brouillés de plus loin que leur portée de tir
        e.jamT = G.time + 1.2; e.jam = (e.jam || 0) + dt;
        if (e.cd) for (let i = 0; i < e.cd.length; i++) e.cd[i] = Math.max(e.cd[i], 1.5);
        if ((e.def.kamikaze || e.def.battery) && e.jam > 0.9) { if (e.team === G.view) say(e.def.name + ' brouillé : liaison perdue', 'bad'); killUnit(e); } }
    }
  }
}
function queueUnit(b, type) {
  const d = UNITS[type], T = G.teams[b.team];
  if (denied(b.team, type) || !prodCan(b, type)) return false;
  if (!b.queue || b.queue.length >= 8 || T.supply < d.cost) return false;
  let qp = 0; for (const u of G.units) if (!u.dead && u.team === b.team && u.queue) for (const q of u.queue) qp += UNITS[q.type].pop;
  if (T.pop + qp + d.pop > T.popCap) return false;
  T.supply -= d.cost; b.queue.push({ type, t: 0 }); return true;
}
function updateStruct(u, dt) {
  const d = u.def;
  if (u.type === 'site') { if (u.progress >= u.need) completeSite(u); return; }
  if (d.mine) {
    u.roleT -= dt; if (u.roleT > 0) return; u.roleT = 0.12; let hit = null;
    forNear(u.x, u.y, 40, e => { if (!hit && e.team !== u.team && !e.dead && e.kind === 'veh' && dist(u.x, u.y, e.x, e.y) < e.r + 4) hit = e; });
    if (hit) { const m = d.mine; damage(hit, m.dmg * armorMult(m.ap, hit.def.armor), u, true, 'mine'); explode(u.x, u.y, m.dmg * 0.4, m.ap, m.splash, u.team, u, hit, false); killUnit(u); }
    return;
  }
  if (d.tent) {
    u.roleT -= dt; if (u.roleT > 0) return; u.roleT = 0.5;
    forNear(u.x, u.y, 140, e => { if (e.team === u.team && e.kind === 'inf' && !e.down && !e.dead && e.hp < e.maxHp && dist(u.x, u.y, e.x, e.y) < 140) e.hp = Math.min(e.maxHp, e.hp + 5); });
    treatPatients(u, 9);
    return;
  }
  if (d.store) { if (!u.site) storeTick(u, dt); return; }
  if (d.depot) {
    u.roleT -= dt;
    if (u.roleT <= 0) { u.roleT = 0.5; if (u.patients.length) treatPatients(u, 16);   // à défaut de tente, le QG sert d'infirmerie, plus lente
 forNear(u.x, u.y, 180, e => { if (e.team === u.team && !e.dead && e.def.ammo && e.ammo < e.def.ammo && dist(u.x, u.y, e.x, e.y) < 180) { restock(e); e.ammo = Math.min(e.def.ammo, e.ammo + e.def.ammo * 0.15); e.resupT = G.time; } }); }
  }
  if (u.queue) {   // production : le QG et les bâtiments spécialisés, chacun sa file
    const q = u.queue[0];
    if (q) {
      q.t += dt / (d.prodK || 1) * (G.cheat && G.cheat.fast && u.team === G.view ? 40 : 1); const ud = UNITS[q.type];
      if (q.t >= ud.time) {
        u.queue.shift(); const dir = G.teams[u.team].dir; let nu;
        if (ud.kind === 'squad') {
          const made = ud.members.map(t => { const f = nearestFree(Math.floor((u.x + dir * rand(60, 140)) / CELL), Math.floor((u.y + rand(-110, 110)) / CELL), false); return spawnUnit(t, u.team, f >= 0 ? cellX(f) : u.x, f >= 0 ? cellY(f) : u.y + 70, {}); });
          const sq = makeSquad(u.team, made), r = u.rally || { x: u.x + dir * 250, y: u.y + rand(-90, 90) }; sq.type = q.type;
          for (const wt of ud.with || []) {   // matériel de dotation
            const wd = UNITS[wt], f = nearestFree(Math.floor((u.x + dir * rand(70, 130)) / CELL), Math.floor((u.y + rand(-120, 120)) / CELL), wd.kind === 'veh');
            const x = wd.kind === 'air' ? { home: { x: r.x, y: r.y } } : {}, v = spawnUnit(wt, u.team, wd.kind === 'air' ? made[0].x : (f >= 0 ? cellX(f) : u.x), wd.kind === 'air' ? made[0].y : (f >= 0 ? cellY(f) : u.y + 80), x);
            if (wd.uav) { v.needOp = true; linkDrone(v); } else if (wd.carry) { let free = wd.carry, k = 0; for (const m of made) { if (free > 0) { orderBoard(m, v); free--; } else orderEscort(m, v, k++); } sq.ride = v; }   // les places sont comptées : le reste suit à pied derrière le blindé
            else if (!G.ablSq) orderMove(v, r.x - dir * 50, r.y + 40);
          }
          if (sq.ride) { G.teams[u.team].made += made.length; if (u.team === G.view) say('Escouade ' + sq.name + ' prête, elle embarque', 'good'); return; }
          formationMove(made, r.x, r.y, sq.formation, 'move'); G.teams[u.team].made += made.length;
          if (u.team === G.view) say('Escouade ' + sq.name + ' prête', 'good');
          return;
        }
        if (ud.kind === 'air') { nu = spawnUnit(q.type, u.team, u.x, u.y, { home: { x: u.x + dir * 150, y: u.y } });
          if (ud.uav) { nu.needOp = true; if (!linkDrone(nu)) { const f = nearestFree(Math.floor((u.x + dir * 90) / CELL), Math.floor((u.y + rand(-60, 60)) / CELL), false), op = spawnUnit('droneop', u.team, f >= 0 ? cellX(f) : u.x, f >= 0 ? cellY(f) : u.y + 60, {}); nu.op = op; if (u.team === G.view) say('Un opérateur accompagne le drone', 'good'); } } }
        else { const f = nearestFree(Math.floor((u.x + dir * rand(60, 130)) / CELL), Math.floor((u.y + rand(60, 100) * (Math.random() < 0.5 ? -1 : 1)) / CELL), ud.kind === 'veh'); nu = spawnUnit(q.type, u.team, f >= 0 ? cellX(f) : u.x, f >= 0 ? cellY(f) : u.y + 70, {}); }
        const r = u.rally || { x: u.x + dir * 230 + rand(-60, 60), y: u.y + rand(-110, 110) };
        orderMove(nu, r.x + rand(-30, 30), r.y + rand(-30, 30)); if (ud.orbit) nu.order = { type: 'move', x: r.x, y: r.y };
        G.teams[u.team].made++; if (G.onSpawn) G.onSpawn(nu);
      }
    }
  }
  if (d.weapons.length) { u.scanT -= dt; if (u.scanT <= 0) { u.scanT = 0.3; acquire(u); } combat(u, dt); }
}

// ---------- Vision ----------
function updateVision() {
  for (const u of G.units) {
    if (u.dead || u.down || u.inV || u.abandoned || !u.def.vision) continue;
    const V = u.def.vision * (u.inB && u.inB.block ? 1.2 : 1) * (G.visMul || 1) * (u.noCmd ? 0.8 : 1), team = u.team, eng = u.def.engineer, det = u.def.detector, air = u.kind === 'air';
    forNear(u.x, u.y, V * Math.max(World.relief ? 1 + RELIEF.seeMax : 1, 1 + (G.envDust || 0)), e => {
      if (e.team === team || e.dead || e.inV) return;
      const d = dist(u.x, u.y, e.x, e.y); let r = V;
      if (e.inB && d > 130 && G.time - (e.shotT || -9) > 4) return;   // invisible derrière les murs tant qu'il ne tire pas
      if (e.def.hidden) { if (!(det || (eng && d < 100) || d < 26)) return; }
      else if (e.kind === 'inf' && !air && !det) { const ci = cellIdx(e.x, e.y); if (ci >= 0 && World.conceal[ci] && !e.moving && G.time - (e.shotT || -9) > 2) r *= 0.6;   // tapi dans les blés
        if (e.def.stealth && !e.moving) r *= 0.55; else if (e.prone || (e.inCover > 0.5 && !e.moving && G.time - (e.shotT || -9) > 2)) r *= 0.8; }
      if (G.envDust && e.kind === 'veh' && e.moving) r *= 1 + G.envDust;   // poussière soulevée par un véhicule qui roule
      if (World.relief && !air && !G.ablSee) r *= 1 + clamp((elevAt(u.x, u.y) - elevAt(e.x, e.y)) * RELIEF.seeK, -0.1, RELIEF.seeMax);   // on voit plus loin d'en haut, moins bien d'en bas
      if (d <= r + Math.min(e.r, 40)) {
        if (!air && !det && e.kind !== 'air' && d > 70 && ray(u.x, u.y, e.x, e.y, u.obsId, e.obsId).blocked) return;   // même règle que pour le tir : ce qu'on ne peut pas viser, on ne le voit pas
        if (e.seenAt[team] < G.time) e.seenAt[team] = G.time; e.everSeen[team] = true; }   // sans écourter une révélation en cours (départ de roquette)
    });
  }
}
// ---------- Points de contrôle ----------
function updatePoints(dt) {
  for (const p of G.points) {
    const n = p.n || (p.n = [0, 0, 0, 0]); n[0] = n[1] = n[2] = n[3] = 0;
    forNear(p.x, p.y, 120, e => { if (e.dead || e.down || e.inV || e.kind === 'air' || e.kind === 'struct' || dist(p.x, p.y, e.x, e.y) > 118) return; n[e.team]++; });
    p.n0 = n[0]; p.n1 = n[1];
    let top = -1, second = 0; for (let k = 0; k < 4; k++) if (top < 0 || n[k] > n[top]) { if (top >= 0) second = Math.max(second, n[top]); top = k; } else second = Math.max(second, n[k]);
    const prev = p.owner, lead = n[top] - second;
    if (lead > 0) {   // le camp le plus nombreux fait d'abord tomber le drapeau adverse, puis monte le sien
      const k = Math.sqrt(Math.min(4, lead)) * dt / 22; if (p.cap === undefined || p.cap < 0) { p.cap = top; p.prog = 0; }
      if (p.cap !== top) { p.prog -= k; if (p.prog <= 0) { p.prog = 0; p.cap = top; if (p.owner !== top) p.owner = -1; } } else p.prog = Math.min(1, p.prog + k);
      if (p.cap === top && p.prog >= 0.999) p.owner = top;
    }
    p.v = (p.cap === 0 ? -1 : 1) * (p.prog || 0);
    if (p.owner !== prev) {
      if (p.owner === G.view) say('Point ' + p.name + ' capturé', 'good'); else if (p.owner >= 0) say('L’ennemi tient le point ' + p.name, 'bad'); else if (prev === G.view) say('Point ' + p.name + ' perdu', 'bad');
    }
  }
}

// ============================================================
//  Escouades, formations, sécurisation de zone
// ============================================================
function leaveSquad(u) { const s = u.sq; if (!s) return; s.members = s.members.filter(m => m !== u); u.sq = null; u.ft = 0; s.adv = null; assignTeams(s); }
function makeSquad(team, units, name) {
  const T = G.teams[team];
  for (const u of units) leaveSquad(u);
  if (!name) { const n = T.sqN++; name = SQUAD_NAMES[n % SQUAD_NAMES.length] + (n >= SQUAD_NAMES.length ? ' ' + (Math.floor(n / SQUAD_NAMES.length) + 1) : ''); }
  const s = { id: G.nextSq++, team, name, members: units.slice(), formation: 'line', secure: null };
  for (const u of units) u.sq = s;
  assignTeams(s); G.squads.push(s); return s;
}
function pruneSquads() {
  for (const s of G.squads) if (s.members.some(m => m.dead)) { s.members = s.members.filter(m => !m.dead); assignTeams(s); }
  if (G.squads.some(s => !s.members.length)) G.squads = G.squads.filter(s => s.members.length);
}
// Positions relatives : ox = latéral, oy = profondeur vers l'arrière
function formationSlots(n, f, sp) {
  const out = [];
  for (let i = 0; i < n; i++) {
    if (f === 'column') out.push({ ox: (i % 2 ? 0.35 : -0.35) * sp, oy: i * sp * 0.85 });
    else if (f === 'echelon') out.push({ ox: (i - (n - 1) / 2) * sp * 0.95, oy: i * sp * 0.7 });   // en biais : chacun voit et tire vers l'avant et vers un flanc
    else if (f === 'defense') { const r = Math.max(sp * 0.9, n * sp * 1.1 / TAU), a = i / n * TAU; out.push({ ox: Math.cos(a) * r, oy: r + Math.sin(a) * r }); }   // hérisson : en cercle, tous azimuts
    else if (f === 'wedge') { const k = Math.ceil(i / 2), sd = i % 2 ? 1 : -1; out.push({ ox: sd * k * sp * 0.9, oy: k * sp * 0.75 }); }
    else if (f === 'spread') out.push({ ox: (i - (n - 1) / 2) * sp * 1.9, oy: (i % 2) * sp * 1.6 });
    else { const per = Math.min(n, 10), r = Math.floor(i / per), c = i % per, rowN = Math.min(per, n - r * per); out.push({ ox: (c - (rowN - 1) / 2) * sp * 1.15, oy: r * sp * 1.2 }); }
  }
  return out;
}
function formationWidth(units, f) {
  let w = 0; const inf = units.filter(u => u.kind === 'inf').length, veh = units.filter(u => u.kind === 'veh').length;
  for (const [n, sp] of [[inf, 27], [veh, 62]]) { if (!n) continue; let a = 1e9, b = -1e9; for (const s of formationSlots(n, f, sp)) { a = Math.min(a, s.ox); b = Math.max(b, s.ox); } w = Math.max(w, b - a + sp); }
  return Math.max(w, 60);
}
// Déplace un groupe en formation : véhicules devant, combattants, puis soutien (infirmiers, sapeurs) à l'arrière
function formationMove(units, x, y, f, type, opt) {
  units = units.filter(u => u.kind !== 'struct' && !u.down && !u.dead && !u.inV); if (!units.length) return;
  let cx = 0, cy = 0; for (const u of units) { cx += u.x; cy += u.y; } cx /= units.length; cy /= units.length;
  const a = opt && opt.ang !== undefined ? opt.ang : Math.atan2(y - cy, x - cx), fx = Math.cos(a), fy = Math.sin(a), px = -fy, py = fx;
  const veh = units.filter(u => u.kind === 'veh'), air = units.filter(u => u.kind === 'air'), inf = units.filter(u => u.kind === 'inf');
  const fighters = inf.filter(u => !u.def.medic && !u.def.engineer), support = inf.filter(u => u.def.medic || u.def.engineer);
  let spd = Infinity; if (inf.length > 1) for (const u of inf) spd = Math.min(spd, u.def.speed);   // l'escouade avance au pas du plus lent
  let depth = 0; const dry = opt && opt.dry ? [] : null;
  const sq0 = units[0].sq, gap = (opt && opt.gap) || (sq0 && sq0.gap && units.every(u => u.sq === sq0) ? sq0.gap : 1);   // espacement réglable par escouade
  const lay = (arr, sp, form) => {
    if (!arr.length) return; const slots = formationSlots(arr.length, form, sp);
    if (form === 'column') arr.sort((u, v) => (v.x * fx + v.y * fy) - (u.x * fx + u.y * fy));
    else { arr.sort((u, v) => (u.x * px + u.y * py) - (v.x * px + v.y * py)); slots.sort((s, t) => s.ox - t.ox || s.oy - t.oy); }
    let maxD = 0;
    arr.forEach((u, i) => {
      const s = slots[i], oy = depth + s.oy; if (s.oy > maxD) maxD = s.oy;
      if (dry) { dry.push({ u, x: x + px * s.ox - fx * oy, y: y + py * s.ox - fy * oy, a }); return; }
      orderMove(u, x + px * s.ox - fx * oy, y + py * s.ox - fy * oy, type);
      if (u.kind === 'inf') { if (isFinite(spd)) u.order.spd = spd; u.order.cov = 48; u.order.form = true; }
    });
    depth += maxD + sp;
  };
  lay(veh, 62 * gap, f); lay(fighters, 27 * gap, f); lay(support, 27 * gap, 'line'); depth = 0; lay(air, 60 * gap, f);
  if (dry) return dry;
}
// Défense tous azimuts d'une zone : les deux tiers face à l'ennemi, le reste sur les flancs et l'arrière
function secureArea(units, x, y, r, team, key) {
  units = units.filter(u => u.kind !== 'struct' && !u.down && !u.dead && !u.inV); if (!units.length) return;
  const front = G.teams[team].front, base = Math.atan2(front.y - y, front.x - x);
  const post = (u, a, rad) => {
    const sx = clamp(x + Math.cos(a) * rad, 20, WORLD_W - 20), sy = clamp(y + Math.sin(a) * rad, 20, WORLD_H - 20);
    orderMove(u, sx, sy, 'amove'); u.order.cov = 70; if (key) u.order.key = key;
    u.secure = { x, y, r, sx, sy, out: { x: x + Math.cos(a) * 900, y: y + Math.sin(a) * 900 } };
  };
  const support = units.filter(u => u.kind === 'air' || u.def.medic || u.def.engineer || !u.def.weapons.length), fighters = units.filter(u => !support.includes(u));
  // les armes lourdes au centre du dispositif avant
  const heavy = u => (u.kind === 'veh' ? 3 : u.type === 'machinegunner' || u.type === 'antiarmor' ? 2 : 1);
  fighters.sort((u, v) => heavy(v) - heavy(u));
  const n = fighters.length, nF = Math.ceil(n * 0.65), order = [];
  for (let i = 0; i < nF; i++) order.push(Math.floor((nF - 1) / 2) + (i % 2 ? 1 : -1) * Math.ceil(i / 2));   // du centre vers les ailes
  fighters.forEach((u, i) => {
    if (i < nF) {
      const k = clamp(order[i], 0, nF - 1), a = base + (nF > 1 ? k / (nF - 1) - 0.5 : 0) * 2.3, rad = r * (u.kind === 'veh' ? 0.5 : 0.74); post(u, a, rad);
      if (u.kind === 'inf' && !u.def.launcher && i % 2 === 0) {   // un poste sur deux s'installe dans la maison la plus proche, si elle est libre
        const sc = u.secure, ob = nearBuilding(sc.sx, sc.sy, 100);
        if (ob && canEnter(u, ob) && edgeDist(x, y, ob) < r + 20) { orderEnter(u, ob); if (key) u.order.key = key; u.secure = sc; }
      }
    }
    else { const k = i - nF, m = n - nF; post(u, base + Math.PI + (m > 1 ? k / (m - 1) - 0.5 : 0) * 2.5, r * 0.6); }
  });
  support.forEach((u, i) => post(u, base + Math.PI + (i - (support.length - 1) / 2) * 0.9, u.kind === 'air' ? 10 : r * 0.22));
}

// ============================================================
//  Tranchées tracées
// ============================================================
function pendingTrench() { const set = new Set(); for (const u of G.units) if (!u.dead && u.type === 'site' && u.tcells) for (const i of u.tcells) set.add(i); return set; }
function trenchCellOK(i, pend) { return i >= 0 && !World.block[i] && !World.trench[i] && World.zone[i] < 0.7 && !(pend && pend.has(i)); }
// cells : indices de cases dans l'ordre du tracé. Découpé en chantiers de 6 cases.
function placeTrench(team, cells) {
  const T = G.teams[team], per = UNITS.trench.cost, pend = pendingTrench();
  cells = cells.filter((i, k) => cells.indexOf(i) === k && trenchCellOK(i, pend));
  if (!cells.length || T.supply < per * cells.length) return null;
  T.supply -= per * cells.length; const sites = [];
  for (let k = 0; k < cells.length; k += 6) {
    const part = cells.slice(Math.max(0, k - 1), k + 6);   // une case de recouvrement : le dessin reste continu
    let sx = 0, sy = 0; for (const i of part) { sx += cellX(i); sy += cellY(i); } sx /= part.length; sy /= part.length;
    let rad = 16; for (const i of part) rad = Math.max(rad, dist(sx, sy, cellX(i), cellY(i)) + 12);
    const s = spawnUnit('site', team, sx, sy, { build: 'trench', progress: 0, need: Math.min(6, cells.length - k) * UNITS.trench.time + 0.5, reach: rad + 8, r: rad, tcells: part });
    s.hp = s.maxHp = 150; sites.push(s);
  }
  return sites;
}

// ============================================================
//  Équipes de tir et progression par bonds
// ============================================================
// Équipe 1 = appui (mitrailleur, antichar, éclaireur, véhicules), équipe 2 = assaut. Le soutien (ft 0) suit.
function assignTeams(q) {
  for (const u of q.members) u.ft = 0;
  const f = q.members.filter(u => !u.dead && (u.kind === 'veh' || (u.kind === 'inf' && !u.def.medic && !u.def.engineer)));
  if (f.length < 4) { for (const u of f) u.ft = 1; q.teams = 1; q.adv = null; return; }
  const heavy = u => (u.kind === 'veh' || u.type === 'machinegunner' || u.type === 'antiarmor' || u.type === 'scout') ? 1 : 0;
  f.sort((a, b) => heavy(b) - heavy(a) || a.id - b.id);
  const n1 = Math.ceil(f.length / 2); f.forEach((u, i) => { u.ft = i < n1 ? 1 : 2; }); q.teams = 2;
}
// Ordre d'escouade. fin = { r, key } pour terminer par une sécurisation de zone.
function squadAdvance(q, x, y, type, fin, ang) { q.adv = { x, y, type, ang, fin: fin || null, key: fin && fin.key, mode: null, mover: 2, t: 0, legs: 0, calm: 0 }; q.secure = null; G.boundT = 0; }
function squadContact(q, live, c) {
  for (const u of live) if (u.target || G.time - u.lastHitT < 6 || G.time - u.fireT < 6) return true;
  let seen = false;
  forNear(c.x, c.y, 440, e => { if (!seen && e.team !== q.team && !e.dead && !e.down && e.kind !== 'air' && e.type !== 'site' && !e.def.mine && visibleTo(e, q.team) && dist(c.x, c.y, e.x, e.y) < 440) seen = true; });
  return seen;
}
// Automatique : tant que c'est calme, l'escouade marche en formation. Au contact (ennemi en vue ou tirs reçus), elle passe
// d'elle-même en bonds alternés : une équipe avance d'une centaine de pas et se met à couvert pendant que l'autre la protège.
function updateBounds() {
  const cen = arr => { let x = 0, y = 0; for (const u of arr) { x += u.x; y += u.y; } return { x: x / arr.length, y: y / arr.length }; };
  // filet de sécurité (IA) : un blindé à l'arrêt, sans ordre de progression, ne garde personne à bord
  for (const v of G.units) if (!v.dead && v.kind === 'veh' && v.pax && v.pax.length && G.teams[v.team].ai && !v.moving) {
    const q = G.squads.find(q => q.members.includes(v)); if (!q || !q.adv) unloadVehicle(v);
  }
  for (const q of G.squads) {
    const a = q.adv; if (!a) continue; a.t += 0.3;
    const live = q.members.filter(u => !u.dead && !u.down && !u.inV && !u.retreat && stNow(u) !== 'withdraw' && u.kind !== 'air'); if (!live.length) { q.adv = null; continue; }
    const t1 = live.filter(u => u.ft === 1), t2 = live.filter(u => u.ft === 2), sup = live.filter(u => !u.ft);
    const tag = arr => { for (const u of arr) if (u.order) { u.order.adv = a; if (a.key) u.order.key = a.key; } };
    const dismount = () => { let n = 0; for (const v of q.members) if (!v.dead && v.pax && v.pax.length) n += unloadVehicle(v).length; a.riding = false; return n; };
    const finish = () => { q.adv = null; dismount(); if (a.fin) { secureArea(q.members.filter(u => !u.dead && !u.down && !u.retreat && stNow(u) !== 'withdraw' && u.kind !== 'air'), a.x, a.y, a.fin.r, q.team, a.key); q.secure = { x: a.x, y: a.y, r: a.fin.r }; } };
    // ---- escouade portée (IA) : on monte dans les blindés pour un long trajet, on descend au contact ou à l'arrivée
    if (q.autoMount && a.mode !== 'mount') {   // état relu à chaque fois : un nouvel ordre en route ne laisse personne enfermé
      const carr = q.members.filter(v => !v.dead && v.pax && v.pax.length), cl = cen(live);
      a.riding = carr.length > 0;
      if (a.riding && (squadContact(q, live, cl) || carr.some(v => dist(v.x, v.y, a.x, a.y) < 250 || G.time - v.lastHitT < 2))) { dismount(); a.mounted = true; a.mode = null; continue; }
    }
    if (a.mode === 'mount') {   // on attend que tout le monde soit monté (14 s au plus)
      if (a.t < 14 && q.members.some(u => !u.dead && !u.down && u.order && u.order.type === 'board')) continue;
      for (const u of q.members) if (u.order && u.order.type === 'board') u.order = null;
      a.mode = null; a.riding = q.members.some(v => !v.dead && v.pax && v.pax.length); a.mounted = true; continue;
    }
    const two = t1.length > 0 && t2.length > 0, contact = two && squadContact(q, live, cen(live));
    if (contact) a.calm = 0; else a.calm += 0.3;
    if (a.shV && a.shV.some(v => v.dead)) { a.shV = null; if (a.mode === 'march') a.mode = null; }   // blindé perdu : on se réorganise
    const hasSh = live.some(v => v.def.shield) && live.some(u => u.kind === 'inf');
    if (hasSh || !(two && (contact || (a.mode === 'bound' && a.calm < 5)))) {
      // ---- marche en formation
      if (a.mode !== 'march') {
        if (q.autoMount && !a.mounted && !squadContact(q, live, cen(live))) {
          const carr = live.filter(v => v.kind === 'veh' && v.pax), foot = live.filter(u => u.kind === 'inf'), cl = cen(live);
          if (carr.length && foot.length >= 2 && dist(cl.x, cl.y, a.x, a.y) > 700) {
            let k = 0; for (const v of carr) { orderStop(v); let free = v.def.carry - livePax(v).length; while (free > 0 && k < foot.length) { orderBoard(foot[k++], v); free--; } }
            a.mode = 'mount'; a.t = 0; continue;
          }
        }
        a.mode = 'march'; a.t = 0;
        const sh = live.filter(v => v.def.shield), foot = live.filter(u => u.kind === 'inf');
        if (sh.length && foot.length) {   // à la Defilade : les blindés ouvrent la route, l'infanterie à pied marche dans leur sillage
          formationMove(live.filter(u => u.kind !== 'inf'), a.x, a.y, q.formation, a.type, a.ang !== undefined ? { ang: a.ang } : undefined);
          const cnt = sh.map(() => 0), over = [];
          for (const u of foot) { let bi = -1, bd = 1e9; sh.forEach((v, i) => { if (cnt[i] < 9) { const d = dist(u.x, u.y, v.x, v.y) + cnt[i] * 40; if (d < bd) { bd = d; bi = i; } } }); if (bi < 0) over.push(u); else orderEscort(u, sh[bi], cnt[bi]++); }
          if (over.length) formationMove(over, a.x, a.y, q.formation, a.type, a.ang !== undefined ? { ang: a.ang } : undefined);
          a.shV = sh;
        } else formationMove(live, a.x, a.y, q.formation, a.type, a.ang !== undefined ? { ang: a.ang } : undefined);
        tag(live);
      }
      else if (a.t > 0.8 && !live.some(u => u.order && u.order.adv === a)) finish();
      continue;
    }
    // ---- bonds alternés
    if (a.mode !== 'bound') { a.mode = 'bound'; a.legs = 0; a.mover = 2; }
    if (a.legs) {
      const mv = a.mover === 1 ? t1 : t2, cv = a.mover === 1 ? t2 : t1;
      if (a.t < 0.9 || (a.t < 11 && mv.some(u => u.order && u.order.adv === a && u.order.leg === a.legs))) continue;
      const c1 = cen(mv), c2 = cen(cv);
      if (dist(c1.x, c1.y, a.x, a.y) < 80 && dist(c2.x, c2.y, a.x, a.y) < 120) { finish(); continue; }
      a.mover = a.mover === 1 ? 2 : 1;
    }
    const M = a.mover === 1 ? t1 : t2, C = a.mover === 1 ? t2 : t1, cc = cen(C), dC = dist(cc.x, cc.y, a.x, a.y);
    const ang = dC > 30 ? Math.atan2(a.y - cc.y, a.x - cc.x) : Math.atan2(a.y - cen(M).y, a.x - cen(M).x), step = Math.min(135, dC), side = (a.mover === 1 ? -1 : 1) * 36;
    const px = cc.x + Math.cos(ang) * step - Math.sin(ang) * side, py = cc.y + Math.sin(ang) * step + Math.cos(ang) * side;
    // tenir à distance : on ne se rue pas au contact d'un ennemi qu'on ne domine pas nettement ; on le fixe depuis les abris
    { let ne = null, nd = 1e9, nE = 0; forNear(px, py, 330, e => { if (e.team === q.team || e.dead || e.down || e.abandoned || e.kind === 'air' || e.kind === 'struct' || !e.def.weapons.length || !visibleTo(e, q.team)) return; const d = dist(px, py, e.x, e.y); if (d < 330) { nE++; if (d < nd) { nd = d; ne = e; } } });
      const nI = live.filter(u => u.kind === 'inf').length, armor = live.some(u => u.def.shield);
      if (ne && nd < 235 && !armor && nI < nE * 1.6 && !(G.teams[q.team].ai && G.time > 720) && (a.held = (a.held || 0) + 1) <= 40) {
        for (const u of live) if (u.kind === 'inf' && !u.coverGo && !u.path && u.inCover < 0.3 && G.time > u.coverT) { u.coverT = G.time + 3; seekCover(u, u.x, u.y, 95, ne); }
        if (a.legs) a.mover = a.mover === 1 ? 2 : 1; a.t = 0; a.standoff = G.time; continue;
      }
      if (a.held > 40) a.held = -12; }   // après 25 s de fixation, on retente quelques bonds
    // l'équipe qui couvre s'arrête et prend un couvert face à la menace
    for (const u of C) if (u.order && u.order.adv === a) { const k = u.order.key; orderStop(u); if (u.kind === 'inf') { u.coverT = G.time + 3; seekCover(u, u.x, u.y, 85, threatPoint(u)); } if (k) u.aiKey = k; }
    a.legs++; a.t = 0;
    formationMove(M, px, py, 'line', a.type, { ang }); tag(M);
    for (const u of M) if (u.order) { u.order.leg = a.legs; u.order.form = false; }   // fin de bond : chacun prend un couvert
    if (sup.length) { formationMove(sup, cc.x - Math.cos(ang) * 28, cc.y - Math.sin(ang) * 28, 'line', 'move', { ang }); for (const u of sup) if (u.order) u.order.leg = -1; }
  }
}

// ============================================================
//  Secours aux blessés : camarade -> infirmier -> brancardiers et tente
// ============================================================
function endAid(u) { const a = u.aid; if (!a) return; const t = a.t; if (t) { if (t.aidId === u.id) t.aidId = 0; if (t.carrier === u) t.carrier = null; } u.aid = null; u.busy = false; }
// Tout soldat valide secourt un camarade tombé près de lui : il le rejoint, le tire à couvert, puis stoppe le saignement.
// Le secteur du blessé est-il battu par le feu ? (il vient de tomber, ou le sauveteur est lui-même pris à partie)
function aidHot(u, e) {
  if (G.time - (e.downT || -99) < 5 || G.time - (u.fireT || -99) < 2.5 || u.sup > 0.45) return true;
  let hot = false; forNear(e.x, e.y, 420, o => { if (hot || o.team === e.team || o.dead || o.down || !o.def.weapons || !o.def.weapons.length) return; const tg = o.target; if (tg && !tg.dead && !tg.down && tg.team === e.team && dist(tg.x, tg.y, e.x, e.y) < 110 && G.time - (tg.fireT || -99) < 4) hot = true; });   // un ennemi a pris pour cible quelqu'un tout près de lui
  return hot;
}
function aidScreened(e) { for (const m of G.smokes) if (m.t < m.T - 2 && dist(m.x, m.y, e.x, e.y) < 80) return true; const th = (e.hitFrom && !e.hitFrom.dead) ? e.hitFrom : null; if (!th) return false; const ci = cellIdx(e.x, e.y); return ci >= 0 && cellCover(ci, th.x, th.y) >= 0.4; }
function aidSmokeHolder(e) { let who = null; forNear(e.x, e.y, 150, o => { if (!who && o.team === e.team && o.kind === 'inf' && !o.dead && !o.down && o.smoke > 0 && dist(o.x, o.y, e.x, e.y) < 140) who = o; }); return who; }
// Un blessé qui en a la force rampe vers les siens, ou à défaut s'éloigne de la menace
function crawlDown(u, dt) {
  if (u.stab || u.carrier || u.inTent || u.bleed < 10 || (u.crawled || 0) > 70) return;
  u.crawlT = (u.crawlT || 0) - dt; if (u.crawlT <= 0) { u.crawlT = 1.2; let b = null, bd = 230; forNear(u.x, u.y, 230, e => { if (e.team !== u.team || e.kind !== 'inf' || e.dead || e.down) return; const d = dist(u.x, u.y, e.x, e.y); if (d < bd) { bd = d; b = e; } }); u.crawlTo = b; }
  let tx, ty; const b = u.crawlTo;
  if (b && !b.dead && !b.down) { if (dist(u.x, u.y, b.x, b.y) < 22) return; tx = b.x; ty = b.y; }
  else { const th = u.hitFrom && !u.hitFrom.dead ? u.hitFrom : null; if (!th) return; tx = u.x * 2 - th.x; ty = u.y * 2 - th.y; }
  const d = dist(u.x, u.y, tx, ty) || 1, k = 5.5 * dt, nx = u.x + (tx - u.x) / d * k, ny = u.y + (ty - u.y) / d * k, ci = cellIdx(nx, ny);
  if (ci >= 0 && !World.block[ci]) { u.x = nx; u.y = ny; u.crawled = (u.crawled || 0) + k; u.downAng = Math.atan2(ty - u.y, tx - u.x); }
}
// Secours manqué : le sauveteur renonce (ou tombe) ; l'échec est noté sur le blessé pour ne pas renvoyer quelqu'un au même endroit aussitôt
function aidFailed(u, t) { if (G.ablRelease) { endAid(u); return; } if (t) { t.aidFails = (t.aidFails || 0) + 1; t.aidFailT = G.time; G.teams[u.team].aidFails = (G.teams[u.team].aidFails || 0) + 1; } u.prone = u.sup > 0.5; endAid(u); u.aidCd = G.time + 8; }
function medNear(t) { for (const e of G.units) if (!e.dead && !e.down && e.team === t.team && (e.def.medic || e.def.medevac || e.def.tent) && dist(e.x, e.y, t.x, t.y) < 420) return true; return false; }
function aidThink(u, dt, scan) {
  const a = u.aid;
  if (!a) {
    if (!scan || u.busy || G.time < u.manualT || G.time < (u.aidCd || 0) || u.sup > 0.85 || u.def.crew) return;   // couché ou en route vers un abri, on se relève pour un camarade ; cloué au sol, non
    let best = null, bd = u.sq ? 175 : 120; const calm = G.time - (u.fireT || -99) > 6 && u.sup < 0.2;   // au calme, on va chercher plus loin
    if (calm) bd = 420;
    forNear(u.x, u.y, calm ? 450 : 240, e => {
      if (e.team !== u.team || !e.down || e.dead || e.carrier || e.inTent) return;
      if (e.stab && (G.time - (e.fireT || -99) < 6 || G.time - (u.fireT || -99) < 4 || (medNear(e) && G.time - (e.stabT || 0) < 25))) return;   // l'infirmier attendu n'est pas venu en 25 s : un camarade s'en charge   // stabilisé : on n'y retourne que si aucun infirmier ne viendra et que le coin est calme
      if (e.aidId) { const o = G.byId.get(e.aidId); if (o && !o.dead && !o.down && o.aid && o.aid.t === e) { if (!(o.aid.phase === 'go' && dist(o.x, o.y, e.x, e.y) > 110 && dist(u.x, u.y, e.x, e.y) < 70)) return; endAid(o); o.aidCd = G.time + 4; } }   // un camarade bien plus proche prend le relais d'un sauveteur encore loin
      if (e.medicId) { const m = G.byId.get(e.medicId); if (m && !m.dead && !m.down && m.healT === e && dist(m.x, m.y, e.x, e.y) < 110) return; }   // l'infirmier est là
      const d0 = dist(u.x, u.y, e.x, e.y), d = d0 - (u.sq && e.sq === u.sq ? 60 : 0); if (d >= bd || (d0 > 300 && !(u.sq && e.sq === u.sq))) return;   // au-delà de 300 px, seulement pour un homme de sa propre escouade
      // Sous le feu, on ne court pas à découvert : il faut une corde lancée depuis l'abri, un écran de fumée, ou un blessé déjà abrité
      if (!G.ablFails && !e.stab && d0 > 30 && (e.aidFails || 0) >= 2 && G.time - (e.aidFailT || -99) < 15 && aidHot(u, e) && !(d0 <= 85 && u.inCover >= 0.4) && !aidScreened(e)) { G.teams[u.team].aidHeld = (G.teams[u.team].aidHeld || 0) + 1; return; }   // deux échecs coup sur coup : on n'y retourne pas sans écran ni corde
      if (!e.stab && d0 > 30 && aidHot(u, e) && !(d0 <= 85 && u.inCover >= 0.4) && !aidScreened(e) && !aidSmokeHolder(e)) { G.teams[u.team].aidHeld = (G.teams[u.team].aidHeld || 0) + 1; return; }
      bd = d; best = e;
    });
    if (!best) return;
    best.aidId = u.id; u.aid = { t: best, phase: 'go', T: 0, rep: 0, again: best.stab }; u.busy = true; u.prone = false; u.coverGo = false; releaseCover(u); u.path = null; u.want = null;
    // Les autres couvrent : feu nourri sur celui qui a touché le blessé, et un fumigène entre le blessé et la menace si l'on est sous le feu
    const foe = best.hitFrom && !best.hitFrom.dead ? best.hitFrom : null, th = foe || threatPoint(best), hot = G.time - (best.lastHitT || -99) < 12 || G.time - (best.fireT || -99) < 4;
    if (hot) { forNear(best.x, best.y, 230, e => { if (e.team === u.team && e !== u && e.kind === 'inf' && !e.dead && !e.down && !e.aid && !e.def.medic && dist(e.x, e.y, best.x, best.y) < 220) { e.supT = G.time + 12; e.supFoe = foe; } });
      if (dist(best.x, best.y, th.x, th.y) > 70 && !aidScreened(best)) { const h = aidSmokeHolder(best); if (h) { h.smoke--; const dd = dist(best.x, best.y, th.x, th.y) || 1; G.smokes.push({ x: best.x + (th.x - best.x) / dd * 42, y: best.y + (th.y - best.y) / dd * 42, r: 58, t: 0, T: 16, team: u.team, seed: Math.random() }); G.teams[u.team].smokes = (G.teams[u.team].smokes || 0) + 1; G.teams[u.team].aidSmokes = (G.teams[u.team].aidSmokes || 0) + 1; u.aid.wait = 1.3; } } }
    return;
  }
  const t = a.t;
  if (t.dead || !t.down || (t.stab && a.phase !== 'tend') || t.inTent || (t.carrier && t.carrier !== u)) { endAid(u); u.aidCd = G.time + 2; return; }
  u.busy = true; const d = dist(u.x, u.y, t.x, t.y);
  if (a.phase === 'go') {
    a.T += dt; if (a.T > 25) { endAid(u); u.aidCd = G.time + 6; return; }
    if (a.wait > 0 && !G.ablWait) { a.wait -= dt; return; }   // le fumigène vient de partir : on laisse l'écran se former avant de sortir
    u.prone = !G.ablCrawl && u.sup > 0.5 && d > 22;   // cloué par le feu, il continue en rampant plutôt que de rester debout ou de renoncer tout de suite
    if (G.ablGiveup) { if (d > 40) { if (u.sup > 0.6) { a.pin = (a.pin || 0) + dt; if (a.pin > 4) { endAid(u); u.aidCd = G.time + 5; return; } } else a.pin = 0; } }   // ancienne règle, gardée pour les essais d'ablation
    else if (d > 60) { if (u.sup > 0.6) { a.pin = (a.pin || 0) + dt; if (a.pin > 8) { aidFailed(u, t); return; } } else a.pin = 0; }   // cloué en chemin : il renonce, un autre mieux placé pourra y aller
    if (!a.again && d > 17 && d <= 85 && u.inCover >= 0.4 && aidHot(u, t) && !aidScreened(t)) { a.phase = 'rope'; a.T = 0; u.path = null; u.want = null; t.carrier = u; G.teams[u.team].ropes = (G.teams[u.team].ropes || 0) + 1; return; }
    if (d > 17) { a.rep -= dt; if (a.rep <= 0 && !u.want) { a.rep = 1.5; u.want = { x: t.x, y: t.y }; } return; }
    u.path = null; u.want = null; a.T = 0;
    if (a.again) { a.phase = 'tend'; a.T = 3.5; return; }   // déjà stabilisé : on reprend les soins sur place
    const foe = t.hitFrom && !t.hitFrom.dead ? t.hitFrom : null, th = foe || threatPoint(u), ci = cellIdx(t.x, t.y), cur = ci >= 0 ? cellCover(ci, th.x, th.y) : 0;
    // On tire le blessé vers l'arrière, jamais vers l'ennemi : un abri cherché derrière lui, sinon une cinquantaine de pas en retrait
    const dth = dist(t.x, t.y, th.x, th.y) || 1, bx = (t.x - th.x) / dth, by = (t.y - th.y) / dth; let c = -1;
    if (cur < 0.4) { c = findCover(u, t.x + bx * 60, t.y + by * 60, 110, th.x, th.y, true); if (c >= 0 && dist(cellX(c), cellY(c), th.x, th.y) < dth + 10) c = -1; }
    if (c >= 0) { a.phase = 'drag'; t.carrier = u; u.want = { x: cellX(c), y: cellY(c) }; }
    else if (cur < 0.4 && dth < 420) { const f = nearestFree(Math.floor((t.x + bx * 55) / CELL), Math.floor((t.y + by * 55) / CELL), false); if (f >= 0 && dist(cellX(f), cellY(f), th.x, th.y) > dth + 20) { a.phase = 'drag'; t.carrier = u; u.want = { x: cellX(f), y: cellY(f) }; } else a.phase = 'treat'; }
    else a.phase = 'treat';
  } else if (a.phase === 'rope') {   // il reste à l'abri et hale le blessé jusqu'à lui
    a.T += dt; u.path = null; u.want = null; u.ang = Math.atan2(t.y - u.y, t.x - u.x);
    if (d > 15) { const k = Math.min(d - 14, 15 * dt), nx = t.x + (u.x - t.x) / d * k, ny = t.y + (u.y - t.y) / d * k, ci = cellIdx(nx, ny); if (ci >= 0 && !World.block[ci]) { t.x = nx; t.y = ny; } else a.T += dt * 3; }
    if (d <= 16 || a.T > 11) { t.carrier = null; if (d <= 30) { a.phase = 'treat'; a.T = 0; } else { endAid(u); u.aidCd = G.time + 4; } }
  } else if (a.phase === 'drag') {
    u.prone = !G.ablCrawl && u.sup > 0.6;   // sous le feu, il tire le blessé en rampant
    a.T += dt; const k = Math.min(1, dt * 8); t.x += (u.x - Math.cos(u.ang) * 13 - t.x) * k; t.y += (u.y - Math.sin(u.ang) * 13 - t.y) * k;
    if ((!u.path && !u.want) || a.T > (u.prone ? 26 : 14)) { u.prone = false; u.path = null; u.want = null; t.carrier = null; a.phase = 'treat'; a.T = 0; }
  } else {
    u.path = null; u.want = null; u.ang = Math.atan2(t.y - u.y, t.x - u.x); a.T += dt;
    if (!t.stab && a.T >= 3.5) {
      t.stab = true; t.stabT = G.time; t.treat = 0; addFx('text', t.x, t.y - 10, { life: 1.2, text: 'stabilisé', color: '#ffe9a8' });
      // Pas d'infirmier ni de tente à portée : le camarade continue les soins lui-même, deux fois plus lentement qu'un infirmier
      if (medNear(t) || G.time - (u.fireT || -99) < 2.5) { t.aidId = 0; endAid(u); u.aidCd = G.time + 1; } else a.phase = 'tend';
    }
  }
  if (u.aid && u.aid.phase === 'tend') {
    const a2 = u.aid; if (u.sup > 0.7 || G.time - u.lastHitT < 1.5) { t.aidId = 0; endAid(u); u.aidCd = G.time + 5; return; }   // pris à partie : il lâche, le blessé reste stabilisé
    u.path = null; u.want = null;   // le temps de soin court déjà dans la branche ci-dessus
    if (a2.T >= 3.5 + 9) { revive(t); t.hp = t.maxHp * 0.3; G.teams[u.team].buddySaved = (G.teams[u.team].buddySaved || 0) + 1; endAid(u); u.aidCd = G.time + 2; }
  }
}
// Brancardier d'une tente : va chercher un blessé, le charge et le ramène.
function bearerThink(u, dt) {
  const tent = u.tent, c = u.carry; u.busy = false;
  if (c) {
    if (c.dead || !c.down) { if (c.carrier === u) c.carrier = null; u.carry = null; return; }
    u.busy = true; c.x = u.x - Math.cos(u.ang) * 11; c.y = u.y - Math.sin(u.ang) * 11;
    if (dist(u.x, u.y, tent.x, tent.y) < tent.r + 34) { c.carrier = null; c.inTent = tent; c.x = tent.x; c.y = tent.y; tent.patients.push({ u: c, t: 0 }); u.carry = null; u.path = null; u.want = null; }
    else if (!u.path && !u.want) { u.healRep = (u.healRep || 0) - dt; if (u.healRep <= 0) { u.healRep = 1.5; u.want = { x: tent.x, y: tent.y + 44 }; } }
    return;
  }
  let f = u.fetch;
  if (f && (f.dead || !f.down || f.inTent || (f.carrier && f.carrier.tent))) f = u.fetch = null;
  u.roleT -= dt;
  if (!f && u.roleT <= 0 && G.time > u.manualT) {
    u.roleT = 0.6; let best = null, bs = 1e9;
    for (const e of G.units) {
      if (e.team !== u.team || !e.down || e.dead || e.inTent || (e.carrier && e.carrier.tent) || dist(tent.x, tent.y, e.x, e.y) > 820) continue;
      if (e.bearerId && e.bearerId !== u.id) { const o = G.byId.get(e.bearerId); if (o && !o.dead && !o.down && o.fetch === e) continue; }
      const s = dist(u.x, u.y, e.x, e.y) + (e.stab ? 260 : 0); if (s < bs) { bs = s; best = e; }
    }
    if (best) { f = u.fetch = best; best.bearerId = u.id; u.healRep = 0; releaseCover(u); u.order = null; u.path = null; u.want = null; }
    else if (!u.order && !u.path && !u.want && dist(u.x, u.y, tent.x, tent.y) > 150) u.want = { x: tent.x + rand(-40, 40), y: tent.y + 50 };
  }
  if (f) {
    u.busy = true;
    if (dist(u.x, u.y, f.x, f.y) > 17) { u.healRep -= dt; if (u.healRep <= 0 && !u.want) { u.healRep = 1.5; u.want = { x: f.x, y: f.y }; } }
    else { u.path = null; u.want = null; if (f.carrier && f.carrier.aid) endAid(f.carrier); f.carrier = u; f.stab = true; f.aidId = 0; u.carry = f; u.fetch = null; u.healRep = 0; }
  }
}

// Blessés admis dans une tente (ou au QG) : rétablis après `need` secondes, ils rejoignent leur escouade. Appelé toutes les 0,5 s.
function treatPatients(u, need) {
  for (const p of u.patients) {
    p.t += 0.5; const c = p.u; if (c.dead) { p.done = true; continue; }
    if (p.t >= need) {
      p.done = true; revive(c); c.hp = c.maxHp;
      const f = nearestFree(Math.floor(u.x / CELL) + Math.round(rand(-2, 2)), Math.floor(u.y / CELL) + (u.def.fh > 2 ? 3 : 2), false); if (f >= 0) { c.x = cellX(f); c.y = cellY(f); }
      if (c.team === G.view) say(c.def.name + ' rétabli', 'good');
      const mates = c.sq ? c.sq.members.filter(m => m !== c && !m.dead && !m.down) : [];
      if (mates.length) { let mx = 0, my = 0; for (const m of mates) { mx += m.x; my += m.y; } orderMove(c, mx / mates.length + rand(-20, 20), my / mates.length + rand(-20, 20), 'amove'); }
    }
  }
  if (u.patients.some(p => p.done)) u.patients = u.patients.filter(p => !p.done);
}
function nearestAid(u) {   // tente médicale la plus proche, sinon le QG
  let best = null, bd = 1e12;
  for (const e of G.units) { if (e.dead || e.team !== u.team || e === u || !(e.def.tent || e.def.hq || (e.aidPost && e.patients.length < MED.postCap))) continue; const d = dist2(u.x, u.y, e.x, e.y) + (e.def.hq ? 9e5 : e.aidPost ? 2e5 : 0); if (d < bd) { bd = d; best = e; } }
  return best;
}
// Ambulance : ramasse jusqu'à trois blessés puis les dépose au poste de secours.
function ambThink(u, dt) {
  if (u.aidPost) { u.roleT -= dt; if (u.roleT <= 0) { u.roleT = 0.5; aidPostTick(u); } return; }
  const home = nearestAid(u); if (!home) return;
  const seats = u.def.seats || MED.carrySeats, hd = dist(u.x, u.y, home.x, home.y);
  if (u.load.length && hd < Math.min(home.r, 60) + 62) {
    for (const c of u.load) { c.inTent = home; c.x = home.x; c.y = home.y; home.patients.push({ u: c, t: 0 }); }
    u.load = []; u.homing = false; if (u.order && u.order.amb) { u.order = null; u.path = null; u.want = null; }
  }
  let f = u.fetch;
  if (f && (f.dead || !f.down || f.inTent || (f.carrier && f.carrier.tent))) { f = u.fetch = null; }
  if (f) {
    u.fetchT += dt;
    if (dist(u.x, u.y, f.x, f.y) < u.r + 40) {   // à portée : on charge
      u.path = null; u.want = null; u.order = null; u.loadT = (u.loadT || 0) + dt;
      if (u.loadT >= 1.6) { if (f.carrier && f.carrier.aid) endAid(f.carrier); f.carrier = null; f.aidId = 0; f.stab = true; f.inTent = u; u.load.push(f); u.fetch = null; u.loadT = 0; G.teams[u.team].ambLoads = (G.teams[u.team].ambLoads || 0) + 1; Sfx.at('click', u.x, u.y); }
    } else if (u.fetchT > 28) { f.ambSkip = G.time + 25; u.fetch = null; }   // inaccessible : on laisse les brancardiers s'en charger
    else if (!u.order && !u.path && !u.want) { orderMove(u, f.x, f.y); u.order.amb = true; u.fetch = f; }
    return;
  }
  u.roleT -= dt; if (u.roleT > 0 || G.time < u.manualT) return; u.roleT = 0.5;
  let best = null, bs = 1e9;
  if (u.load.length < seats) for (const e of G.units) {
    if (e.team !== u.team || !e.down || e.dead || e.inTent || (e.carrier && e.carrier.tent) || G.time < (e.ambSkip || 0)) continue;
    if (e.bearerId && e.bearerId !== u.id) { const o = G.byId.get(e.bearerId); if (o && !o.dead && !o.down && o.fetch === e) continue; }
    const s = dist(u.x, u.y, e.x, e.y) + (G.ablTriage ? (e.stab ? 300 : 0) : medPrio(e, true)); if (s < bs && s < 1500) { bs = s; best = e; }
  }
  if (best) { orderMove(u, best.x, best.y); u.order.amb = true; u.fetch = best; best.bearerId = u.id; u.fetchT = 0; u.loadT = 0; u.homing = false; }
  else if ((u.load.length || hd > 280) && !u.homing) { u.homing = true; orderMove(u, home.x + rand(-30, 30), home.y + (home.def.fh || 2) * CELL / 2 + 46); u.order.amb = true; }
  else if (u.homing && !u.order && !u.path && !u.want && (u.load.length || hd > 280)) u.homing = false;
}

// Cible « dure » la plus rentable en vue de l'équipe : véhicule, poste d'arme, hélicoptère posé... (pour drones et munitions rôdeuses)
function bestHardTarget(u, range) {
  let best = null, bv = 40;
  for (const e of G.units) {
    if (e.dead || e.abandoned || e.team === u.team || e.kind === 'inf' || e.kind === 'air' || e.def.mine || e.def.strike || e.type === 'site' || !visibleTo(e, u.team)) continue;
    const d = dist(u.x, u.y, e.x, e.y); if (d > range) continue;
    const v = (e.def.hq ? 90 : e.def.cost || 0) - d * 0.08; if (v > bv) { bv = v; best = e; }
  }
  return best;
}
// Opérateur drone. À la console : il prépare puis lance un FPV sur la meilleure cible dure à portée.
// Menacé de près ou pris pour cible, il range la console (1,3 s) et prend sa carabine ; il ne pilote plus tant qu'il est armé.
function launcherThink(u, dt) {
  if (u.lcd === undefined) { u.lcd = 6; u.armed = false; u.swT = 0; }
  const t = u.target;
  if (G.time - u.lastHitT < 4 || G.time - u.fireT < 3 || (t && !t.dead && t.kind === 'inf' && dist(u.x, u.y, t.x, t.y) < 190)) u.calmT = G.time + 5;
  const want = G.time < (u.calmT || 0);
  if (want !== u.armed) { u.swT += dt; if (u.swT >= 1.3) { u.armed = want; u.swT = 0; if (!want) u.lcd = Math.max(u.lcd, 3); } return; }
  u.swT = 0; if (u.armed) return;
  u.lcd -= dt;
  if (u.lcd > 0 || u.moving || u.prone || u.busy) return;
  u.lcd = 1.5; const tg = bestHardTarget(u, u.def.launcher.range); if (!tg) return;
  const dr = spawnUnit('drone', u.team, u.x - 15, u.y - 13, {}); orderAttack(dr, tg); dr.auto = true; dr.op = u; dr.needOp = true;   // le drone posé à ses pieds décolle
  u.lcd = u.def.launcher.cd; Sfx.at('click', u.x, u.y); puffs(u.x - 15, u.y - 13, 5, 'dust', 8, 26, 0.6, 5, 10);
}

// ============================================================
//  Effets visuels : particules, impacts, explosions, effondrements
// ============================================================
G.parts = []; G.fires = [];
function fxOn(x, y) { const L = Sfx.listener; return !!L && dist(x, y, L.x, L.y) < L.r * 1.3; }   // rien hors champ : ce n'est que du visuel
function part(kind, x, y, vx, vy, life, size, o) {
  if (G.parts.length > 1300) return;
  const p = { kind, x, y, vx, vy, life, t: 0, size, grow: 0, drag: 2.5, col: 'dust', a: 1, rot: Math.random() * TAU, spin: rand(-7, 7), high: false, add: false };
  if (o) Object.assign(p, o); G.parts.push(p);
}
function chunks(x, y, n, s0, s1, col, size) { for (let i = 0; i < n; i++) { const a = rand(0, TAU), s = rand(s0, s1); part('chunk', x, y, Math.cos(a) * s, Math.sin(a) * s, rand(0.5, 1.1), (size || 3) * rand(0.6, 1.5), { col: Array.isArray(col) ? col[Math.floor(Math.random() * col.length)] : col, drag: 3.4 }); } }
function sparks(x, y, n, s0, s1, ang, spread) { for (let i = 0; i < n; i++) { const a = ang === undefined ? rand(0, TAU) : ang + rand(-spread, spread), s = rand(s0, s1); part('spark', x, y, Math.cos(a) * s, Math.sin(a) * s, rand(0.15, 0.4), rand(1, 2), { drag: 3.5, add: true }); } }
function puffs(x, y, n, col, s0, s1, life, size, grow, o) { for (let i = 0; i < n; i++) { const a = rand(0, TAU), s = rand(s0, s1); part('puff', x + rand(-3, 3), y + rand(-3, 3), Math.cos(a) * s, Math.sin(a) * s, life * rand(0.7, 1.3), size * rand(0.7, 1.3), Object.assign({ col, grow, a: 0.55, drag: 2.2 }, o)); } }
function plume(x, y, n, size, spreadR) { for (let i = 0; i < n; i++) part('puff', x + rand(-spreadR, spreadR), y + rand(-spreadR, spreadR), rand(5, 18), -rand(12, 34), rand(1.8, 3.6), size * rand(0.7, 1.2), { col: i % 3 ? 'smokeD' : 'smokeL', grow: size * 1.1, a: 0.5, drag: 0.45, high: true, t: -rand(0, 0.3) }); }
function updateParts(dt) {
  const ps = G.parts; let k = 0;
  for (let i = 0; i < ps.length; i++) {
    const p = ps[i]; p.t += dt; if (p.t >= p.life) continue;
    if (p.t > 0) { const d = Math.exp(-p.drag * dt); p.vx *= d; p.vy *= d; p.x += p.vx * dt; p.y += p.vy * dt; p.size += p.grow * dt; p.rot += p.spin * dt; }
    ps[k++] = p;
  }
  ps.length = k;
  if (G.fires.length) {
    for (const f of G.fires) {
      f.life -= dt; f.e -= dt;
      if (f.e <= 0 && fxOn(f.x, f.y)) {
        f.e = 0.08; const r = f.r * Math.min(1, f.life / 4 + 0.35);
        part('puff', f.x + rand(-r, r) * 0.6, f.y + rand(-r, r) * 0.4, rand(-5, 8), -rand(16, 34), rand(0.35, 0.6), r * rand(0.5, 0.8), { col: 'fire', grow: -r * 0.5, a: 0.85, drag: 0.5, add: true, high: true });
        if (Math.random() < 0.4) part('puff', f.x + rand(-r, r) * 0.4, f.y - r * 0.5, rand(6, 18), -rand(20, 40), rand(2, 3.4), r * 0.7, { col: 'smokeD', grow: r * 1.1, a: 0.42, drag: 0.4, high: true });
        if (Math.random() < 0.12) sparks(f.x, f.y, 1, 30, 80, -Math.PI / 2, 0.9);
      }
    }
    if (G.fires.some(f => f.life <= 0)) G.fires = G.fires.filter(f => f.life > 0);
  }
}
function addFire(x, y, r, life) { if (G.fires.length < 40) G.fires.push({ x, y, r, life, e: 0 }); }
// Impact d'une balle
function hitFx(kind, x, y, ang) {
  if (!fxOn(x, y)) return;
  if (kind === 'metal') { sparks(x, y, 4, 90, 260, ang + Math.PI, 1.1); addFx('spark', x, y, { life: 0.1, s: 0.11, rot: rand(0, TAU) }); }
  else if (kind === 'flesh') puffs(x, y, 2, 'blood', 6, 24, 0.35, 3.5, 6, { a: 0.6 });
  else if (kind === 'stone') { chunks(x, y, 3, 40, 150, ['#8f8d85', '#a19e95', '#c8a66c'], 2.2); puffs(x, y, 1, 'dust', 4, 18, 0.5, 5, 9); }
  else { puffs(x, y, 1, 'dust', 4, 22, 0.45, 4, 10, { a: 0.5 }); if (Math.random() < 0.5) chunks(x, y, 2, 30, 110, '#5b4630', 1.8); }
}
// Départ de coup d'une arme lourde
function muzzleFx(w, x, y, a, u) {
  if (!fxOn(x, y)) return;
  const fx = Math.cos(a), fy = Math.sin(a);
  if (w.proj === 'shell' || (w.proj === 'arty' && !w.projSpr && w.splash > 55)) {   // canon, obusier : langue de feu, anneau de poussière
    addFx('flash', x, y, { life: 0.1, s: 46 }); addFx('muzzle', x + fx * 10, y + fy * 10, { rot: a, life: 0.12, s: 0.8 });
    for (let i = 0; i < 6; i++) part('puff', x, y, fx * rand(60, 190) + rand(-30, 30), fy * rand(60, 190) + rand(-30, 30), rand(0.5, 1), 6, { col: 'smokeL', grow: 22, a: 0.5, drag: 3 });
    puffs(u.x, u.y, 7, 'dust', 40, 110, 0.9, 7, 20, { a: 0.4 });
  } else if (w.proj === 'arty' && !w.projSpr) { addFx('flash', x, y, { life: 0.08, s: 22 }); puffs(x, y, 3, 'smokeL', 10, 40, 0.7, 5, 14); }   // mortier
  else if (w.proj) {   // roquette, missile : souffle arrière
    addFx('flash', x, y, { life: 0.08, s: 26 });
    for (let i = 0; i < 6; i++) part('puff', u.x, u.y, -fx * rand(50, 200) + rand(-25, 25), -fy * rand(50, 200) + rand(-25, 25), rand(0.5, 1.1), 5, { col: i % 2 ? 'smokeL' : 'dust', grow: 20, a: 0.5, drag: 2.6 });
  }
}
// Explosion. kind : 'he' (au sol), 'fire' (véhicule, carburant), 'air'
function boom(x, y, s, kind) {
  Sfx.at(s >= 60 ? 'bigboom' : 'boom', x, y);
  if (!fxOn(x, y)) return;
  const big = s >= 40;
  addFx('flash', x, y, { life: 0.14, s: s * 2.1 });
  addFx(big ? 'explosion' : 'blast', x, y, { life: big ? 0.42 : 0.26, s: (s + 22) / 190, s1: (s + 22) / 100, rot: rand(0, TAU) });
  if (s >= 55 || kind === 'fire') addFx('explosion', x + rand(-s, s) * 0.3, y + rand(-s, s) * 0.3, { life: 0.5, s: (s + 10) / 260, s1: (s + 10) / 130, rot: rand(0, TAU), delay: 0.07 });
  addFx('ring', x, y, { life: 0.32, s: s * 0.35, s1: s * 2 });
  sparks(x, y, 5 + Math.round(s / 7), 140, 260 + s * 3.2);
  if (kind !== 'air') {
    chunks(x, y, 6 + Math.round(s / 5), 70, 90 + s * 4.5, kind === 'fire' ? ['#2e3030', '#4a4d4c', '#1f2020'] : ['#5b4630', '#6e5a3e', '#3f3122'], 3.2);
    puffs(x, y, 5 + Math.round(s / 9), 'dust', 14, 50 + s * 1.3, 1.1, s * 0.34, s * 0.55);
  }
  plume(x, y, 3 + Math.round(s / 16), s * 0.34, s * 0.3);
  if (kind === 'fire') puffs(x, y, 5, 'fire', 10, 60, 0.6, s * 0.4, -s * 0.2, { add: true, a: 0.8, high: true });
}
// Effondrement d'un bâtiment : nuage de poussière qui roule vers l'extérieur, tuiles et moellons projetés, foyers d'incendie
function collapseFx(ob) {
  Sfx.at('collapse', ob.x, ob.y);
  if (!fxOn(ob.x, ob.y)) return;
  if (G.shake !== undefined) G.shake = Math.min(11, G.shake + 7);
  const big = Math.max(ob.bw, ob.bh) * CELL;
  addFx('ring', ob.x, ob.y, { life: 0.6, s: big * 0.3, s1: big * 1.25, dust: true });
  for (const i of ob.cells) {
    const cx = cellX(i), cy = cellY(i), a = Math.atan2(cy - ob.y, cx - ob.x) + rand(-0.6, 0.6), sp = rand(18, 85);
    part('puff', cx + rand(-8, 8), cy + rand(-8, 8), Math.cos(a) * sp, Math.sin(a) * sp - 6, rand(2, 3.8), rand(13, 19), { col: Math.random() < 0.7 ? 'dust' : 'smokeL', grow: rand(18, 30), a: 0.62, drag: 1.1, high: true, t: -rand(0, 0.35) });
    chunks(cx, cy, 3, 60, 300, ['#c9c1ae', '#8a857c', ob.roof, '#6b4a2a', '#57524a'], 3.6);
  }
  plume(ob.x, ob.y, 5, big * 0.2, big * 0.3);
  for (let k = 0; k < 1 + Math.floor(ob.cells.length / 12); k++) { const i = ob.cells[Math.floor(Math.random() * ob.cells.length)]; addFire(cellX(i), cellY(i), rand(9, 14), rand(9, 20)); }
}

// ============================================================
//  Bâtiments occupés et transport de troupes
// ============================================================
function bCap(ob) { return ob.block ? clamp(Math.floor(ob.bw * ob.bh / 3), 6, 14) : clamp(Math.floor(ob.bw * ob.bh / 3), 2, 6); }
function doorOf(ob) { return { x: ob.x, y: (ob.by + ob.bh) * CELL + 16 }; }   // la porte est sur la façade sud
function edgeDist(x, y, ob) { const x0 = ob.bx * CELL, y0 = ob.by * CELL, x1 = x0 + ob.bw * CELL, y1 = y0 + ob.bh * CELL; return Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(y0 - y, 0, y - y1)); }
function liveGarrison(ob) { if (!ob.garrison) return []; if (ob.garrison.some(u => u.dead || u.inB !== ob)) ob.garrison = ob.garrison.filter(u => !u.dead && u.inB === ob); return ob.garrison; }
function canEnter(u, ob) { if (!ob || ob.gone || ob.type !== 'building' || u.kind !== 'inf') return false; const g = liveGarrison(ob); return g.length < bCap(ob) && (!g.length || g[0].team === u.team); }
function nearBuilding(x, y, rad) { let best = null, bd = rad; for (const o of World.obstacles) { if (!o || o.type !== 'building') continue; const d = edgeDist(x, y, o); if (d < bd) { bd = d; best = o; } } return best; }
// Poste de tir : le point du pourtour intérieur le plus proche de la cible, décalé selon le soldat
function windowPos(ob, tx, ty, id) {
  const x0 = ob.bx * CELL + 9, y0 = ob.by * CELL + 9, x1 = (ob.bx + ob.bw) * CELL - 9, y1 = (ob.by + ob.bh) * CELL - 9, j = ((id * 37) % 21) - 10;
  let x = clamp(tx, x0, x1), y = clamp(ty, y0, y1);
  if (tx > x0 && tx < x1 && ty > y0 && ty < y1) y = y1;
  if (x === x0 || x === x1) y = clamp(y + j, y0, y1); else x = clamp(x + j, x0, x1);
  return { x, y };
}
function orderEnter(u, ob) {
  if (u.kind !== 'inf' || u.inV || u.down || u.inB === ob) return;
  const d = doorOf(ob); orderMove(u, d.x, d.y, 'move'); u.order.type = 'enter'; u.order.ob = ob;
}
function enterBuilding(u, ob) {
  releaseCover(u); if (u.aid) endAid(u);
  u.inB = ob; u.obsId = ob.id; (ob.garrison || (ob.garrison = [])).push(u);
  u.order = null; u.path = null; u.want = null; u.moving = false; u.coverGo = false;
  const th = threatPoint(u), p = windowPos(ob, th.x, th.y, u.id); u.x = p.x; u.y = p.y;
}
function leaveBuilding(u) {
  const ob = u.inB; if (!ob) return; u.inB = null; u.obsId = 0;
  if (ob.garrison) ob.garrison = ob.garrison.filter(m => m !== u);
  const d = doorOf(ob), f = nearestFree(Math.floor(d.x / CELL) + Math.round(rand(-1, 1)), Math.floor(d.y / CELL), false);
  if (f >= 0) { u.x = cellX(f); u.y = cellY(f); }
}
// Le bâtiment s'effondre sur ses occupants
function evictGarrison(ob) { const g = (ob.garrison || []).filter(u => !u.dead && u.inB === ob); ob.garrison = []; for (const u of g) { u.inB = null; u.obsId = 0; damage(u, rand(30, 115), null, true); } }

function livePax(v) { if (v.pax.some(u => u.dead || u.inV !== v)) v.pax = v.pax.filter(u => !u.dead && u.inV === v); return v.pax; }
// Progression derrière un blindé : le soldat tient une place dans son sillage
function escortThreat(v) {   // d'où vient le danger : celui qui tire sur l'escorte, sinon la cible du blindé
  if (v.escThr && !v.escThr.dead && G.time < v.escThrT) return v.escThr;
  return v.target && !v.target.dead && v.target.kind !== 'air' ? v.target : null;
}
function escortSlot(v, k) {
  // sans menace : dans le sillage ; menace connue : du côté opposé de la caisse, d'où qu'elle vienne
  const th = escortThreat(v); let a = v.ang;
  if (th) { const want = Math.atan2(th.y - v.y, th.x - v.x); v.escAng = v.escAng === undefined || G.time > v.escAngT + 2 ? want : turnToward(v.escAng, want, 0.05); v.escAngT = G.time; a = v.escAng; }
  const c = Math.cos(a), s = Math.sin(a), back = Math.min(v.r, 30) + 16 + Math.floor(k / 3) * 19, side = ((k % 3) - 1) * 18;
  const x = v.x - c * back - s * side, y = v.y - s * back + c * side, i = cellIdx(x, y);
  if (i >= 0 && World.block[i]) { const f = nearestFree(Math.floor(x / CELL), Math.floor(y / CELL), false); return { x: cellX(f), y: cellY(f) }; }
  return { x, y };
}
function orderEscort(u, v, k) {
  if (u.kind !== 'inf' || u.inV || u.down) return;
  orderMove(u, v.x, v.y, 'move'); u.path = null; u.want = null; u.order.type = 'escort'; u.order.v = v; u.order.slot = k; u.repT = 0;
}
function segPt(x1, y1, x2, y2, px, py) {
  const dx = x2 - x1, dy = y2 - y1, L = dx * dx + dy * dy, t = L ? clamp(((px - x1) * dx + (py - y1) * dy) / L, 0, 1) : 0;
  return Math.hypot(px - (x1 + dx * t), py - (y1 + dy * t));
}
function orderBoard(u, v) {
  if (u.kind !== 'inf' || u.inV || u.down || !(v.pax || v.abandoned || (v.kind === 'veh' && v.team === u.team && crewVacant(v)))) return;
  orderMove(u, v.x, v.y, 'move'); u.order.type = 'board'; u.order.v = v; u.repT = 0;
}
function boardVehicle(u, v) {
  releaseCover(u); if (u.aid) endAid(u);
  if (v.medevac) medevacSet(v, false);   // on embarque de la troupe : l'évacuation s'arrête
  u.inV = v; v.pax.push(u); u.order = null; u.path = null; u.want = null; u.target = null; u.moving = false; u.coverGo = false; u.secure = null;
  Sfx.at('click', v.x, v.y);
}
// Débarquement par l'arrière, en éventail
function unloadVehicle(v) {
  const px = livePax(v).slice(); v.pax = [];
  px.forEach((u, i) => {
    u.inV = null; const a = v.ang + Math.PI + (i - (px.length - 1) / 2) * 0.45, rr = Math.min(v.r, 30) + 16 + (i % 2) * 14;
    const f = nearestFree(Math.floor((v.x + Math.cos(a) * rr) / CELL), Math.floor((v.y + Math.sin(a) * rr) / CELL), false);
    if (f >= 0) { u.x = cellX(f); u.y = cellY(f); } else { u.x = v.x; u.y = v.y; }
    u.ang = a; u.coverT = 0; u.scanT = 0;
  });
  return px;
}
