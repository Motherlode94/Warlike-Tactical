'use strict';
// WT.06 — File d'ordres, patrouille, dépose à destination, regroupement, fusion et division d'escouades.
// Le joueur commande, les unités exécutent : tout se donne depuis la vue de commandement, rien ne se pilote à la main.
// G.oq : liste des files en cours { id, units, f, pts: [{x, y, type, unload}], i, loop, legT }. Données simples : la sauvegarde les garde.
function oqOf(u) { return u.oqId ? (G.oq || []).find(c => c.id === u.oqId) || null : null; }
function oqUnits(c) { return c.units.filter(u => !u.dead && !u.down && u.oqId === c.id); }
function oqClear(units) { for (const u of units) u.oqId = 0; }
function oqIdle(us) { for (const u of us) { if (u.inV) continue; if (u.path || u.want || (u.sq && u.sq.adv) || (u.order && (u.order.type === 'move' || u.order.type === 'amove' || u.order.type === 'board'))) return false; } return true; }
// Lance l'étape courante : les escouades complètes marchent en formation, les autres en groupe
function oqIssue(c) {
  const us = oqUnits(c).filter(u => !u.inV && u.kind !== 'struct'), p = c.pts[c.i]; if (!us.length || !p) return;
  const set = new Set(us), squads = [], loose = [];
  for (const u of us) { const q = u.sq; if (q && q.members.every(m => m.dead || m.down || m.inV || set.has(m))) { if (!squads.includes(q)) squads.push(q); } else loose.push(u); }
  for (const u of us) { u.manualT = G.time + 6; u.returning = false; u.post = null; u.rest = false; }
  let k = 0; const n = squads.length + (loose.length ? 1 : 0), a = Math.atan2(p.y - us[0].y, p.x - us[0].x), px = -Math.sin(a), py = Math.cos(a);
  for (const q of squads) { const off = (k++ - (n - 1) / 2) * 90; squadAdvance(q, p.x + px * off, p.y + py * off, p.type); }
  if (loose.length) { const off = (k - (n - 1) / 2) * 90; formationMove(loose, p.x + px * off, p.y + py * off, c.f || 'line', p.type); }
  c.legT = G.time;
}
// Ajoute une étape. Sans file en cours pour ce groupe, on en crée une ; l'étape attend la fin de l'ordre en cours.
function oqAdd(units, pt, o) {
  units = units.filter(u => !u.dead && !u.down && u.kind !== 'struct'); if (!units.length) return null; G.oq = G.oq || []; o = o || {};
  let c = !o.fresh && units[0].oqId && units.every(u => u.oqId === units[0].oqId) ? oqOf(units[0]) : null;
  if (c && !c.loop && c.pts.length < 12) { c.pts.push(pt); return c; }
  const moving = !o.fresh && !oqIdle(units);
  c = { id: (G.oqN = (G.oqN || 0) + 1), units: units.slice(), f: o.f || 'line', pts: [pt], i: moving ? -1 : 0, loop: !!o.loop, legT: G.time }; for (const u of units) u.oqId = c.id; G.oq.push(c);
  if (!moving) oqIssue(c); return c;
}
function oqPatrol(units, x, y, f) { units = units.filter(u => !u.dead && !u.down && u.kind !== 'struct'); if (!units.length) return null; let cx = 0, cy = 0; for (const u of units) { cx += u.x; cy += u.y; } cx /= units.length; cy /= units.length;
  const c = oqAdd(units, { x, y, type: 'amove' }, { fresh: true, loop: true, f }); if (c) c.pts.push({ x: cx, y: cy, type: 'amove' }); return c; }
// Transport : rouler jusqu'au point, puis faire descendre tout le monde
function oqDrop(units, x, y, f) { return oqAdd(units, { x, y, type: 'move', unload: true }, { fresh: true, f }); }
function oqTick() {
  supportTick();
  if (!G.oq || !G.oq.length) return;
  for (const c of G.oq.slice()) {
    const us = oqUnits(c); if (!us.length) { G.oq.splice(G.oq.indexOf(c), 1); continue; }
    if (G.time - c.legT < 1) continue; const p = c.pts[c.i];
    if (!oqIdle(us) && !(p && G.time - c.legT > 240)) continue;   // étape en cours (au bout de quatre minutes, on passe à la suite)
    if (p && p.unload) for (const u of us) if (u.pax && u.pax.length) unloadVehicle(u);
    c.i++; if (c.i >= c.pts.length) { if (c.loop) c.i = 0; else { oqClear(us); G.oq.splice(G.oq.indexOf(c), 1); continue; } }
    oqIssue(c);
  }
}
// ---- Organisation des escouades ----
function squadMerge(sqs) { sqs = sqs.filter(q => q && G.squads.includes(q)); if (sqs.length < 2) return null; sqs.sort((a, b) => b.members.length - a.members.length); const keep = sqs[0], all = []; for (const q of sqs) for (const m of q.members) if (!m.dead) all.push(m);
  const name = keep.name, f = keep.formation, gap = keep.gap, chief = keep.chief; const q = makeSquad(keep.team, all, name); q.formation = f; q.gap = gap; if (chief && !chief.dead) { q.chief = chief; q.chiefSet = true; } pruneSquads(); return q; }
// Division d'une escouade. Cinq manières ; chacune renvoie les groupes qui quitteraient l'escouade (le premier noyau reste, avec le chef).
//   teams : la seconde équipe de tir · half : la moitié · spec : les armes d'appui · three : des trinômes équilibrés · pick : les soldats désignés
const SPLIT_MODES = [['teams', 'Par équipes', 'La seconde équipe de tir forme une nouvelle escouade.'], ['half', 'En deux', 'Deux moitiés égales, sans tenir compte des équipes.'],
  ['spec', 'Appui à part', 'Mitrailleuses, antichars, mortiers et tireurs forment une escouade d’appui ; les fusiliers restent.'], ['three', 'Trinômes', 'Des cellules de trois, chacune avec une arme d’appui quand il y en a assez.'],
  ['pick', 'Détacher', 'Les soldats sélectionnés quittent l’escouade et en forment une nouvelle.']];
function splitSpec(m) { return m.kind === 'inf' && !m.def.medic && !m.def.engineer && !m.def.leader && m.def.weapons.length > 0 && m.def.weapons[0] !== 'rifle'; }
function squadSplitPlan(q, mode, picked) {
  const live = q.members.filter(m => !m.dead), chief = q.chief && live.includes(q.chief) ? q.chief : null; let out = [];
  if (mode === 'pick') { const p = (picked || []).filter(m => live.includes(m)); if (!p.length || p.length >= live.length) return null; return [p]; }
  if (live.length < 4) return null;
  if (mode === 'teams') { const b = live.filter(m => m.ft === 2); if (b.length < 2 || b.length > live.length - 2) return null; out = [b]; }
  else if (mode === 'half') out = [live.slice(Math.ceil(live.length / 2))];
  else if (mode === 'spec') { const sp = live.filter(splitSpec); if (sp.length < 2 || live.length - sp.length < 2) return null; out = [sp]; }
  else if (mode === 'three') {
    const n = Math.floor(live.length / 3); if (n < 2) return null; const cells = []; for (let k = 0; k < n; k++) cells.push([]);
    const rest = live.filter(m => m !== chief), sp = rest.filter(splitSpec), oth = rest.filter(m => !splitSpec(m)); if (chief) cells[0].push(chief);
    for (const m of sp.concat(oth)) { let b = cells[0]; for (const c of cells) if (c.length < b.length) b = c; b.push(m); }   // on sert d'abord les armes d'appui, toujours à la cellule la moins fournie
    out = cells.slice(1);
  } else return null;
  if (chief && mode !== 'three') for (const g of out) if (g.includes(chief)) g.splice(g.indexOf(chief), 1);
  if (out.some(g => g.length < 2) || live.length - out.reduce((n, g) => n + g.length, 0) < 2) return null;
  return out;
}
function squadSplitDo(q, mode, picked) {
  const plan = squadSplitPlan(q, mode, picked); if (!plan) return null; const made = [], f = q.formation, gap = q.gap, sec = q.secure;
  for (const g of plan) { if (g.includes(q.chief)) { q.chief = null; q.chiefSet = false; q.chiefLostT = undefined; } const n = makeSquad(q.team, g); n.formation = f; n.gap = gap; n.from = q.name; if (q.type) n.type = q.type; made.push(n); }
  assignTeams(q); pruneSquads(); return made;
}
function squadSplit(q) { const m = squadSplitDo(q, 'teams') || squadSplitDo(q, 'half'); return m ? m[0] : null; }   // ancien appel : équipes, sinon moitié
function squadSetChief(u) { const q = u.sq; if (!q || u.dead || u.down || u.kind !== 'inf') return false; q.chief = u; q.chiefSet = true; q.chiefLostT = undefined; return true; }
function squadRegroup(q) { const live = q.members.filter(m => !m.dead && !m.down && !m.inV); if (live.length < 2) return false; const c = q.chief && !q.chief.dead && !q.chief.down ? q.chief : live[0]; q.adv = null; oqClear(live); formationMove(live, c.x, c.y, q.formation, 'move'); for (const u of live) { u.manualT = G.time + 6; u.rest = false; } return true; }

// ---- Soutien entre unités (WT.SUPPORT) ----
// Quatre notions distinctes dans la simulation :
//   soutien       : rester près d'une unité ou d'une escouade et engager ce qui l'attaque (u.support) ;
//   escorte       : marcher derrière la caisse d'un blindé (ordre « escort », existant) ;
//   couvert       : protection physique donnée par un obstacle, une caisse ou une épave (cellCover, hullCover) ;
//   dissimulation : être moins visible sans être protégé (blés, fumée, nuit).
// Un soldat allié n'arrête jamais une balle : le soutien n'apporte que du feu, de la présence (moral), des soins ou du ravitaillement.
function supGroup(a) { const q = a.sq; if (q) { const l = q.members.filter(m => !m.dead && !m.down); if (l.length) { let x = 0, y = 0; for (const m of l) { x += m.x; y += m.y; } return { x: x / l.length, y: y / l.length, r: 40 + l.length * 6, units: l, veh: false }; } } const t = a.inV || a; return { x: t.x, y: t.y, r: (t.r || 10) + 20, units: [t], veh: t.kind === 'veh' }; }
function orderSupport(units, ally) { let n = 0; if (!ally || ally.dead) return 0;
  for (const u of units) { if (u.dead || u.down || u === ally || u.team !== ally.team || u.kind === 'struct' || u.inV || (ally.sq && u.sq === ally.sq)) continue; const armed = u.def.weapons && u.def.weapons.length; if (!armed && !u.def.medic && !u.def.supply) continue;
    if (!u.support) { const a = u.sq && u.sq.adv, o = u.order; u.supPrev = a ? { x: a.x, y: a.y, type: a.type, sq: true } : o && (o.type === 'move' || o.type === 'amove') ? { x: o.x, y: o.y, type: o.type } : null; }   // pour reprendre l'ordre interrompu
    if (u.sq) u.sq.adv = null; u.support = ally; u.oqId = 0; u.rest = false; u.supMoveT = 0; u.supCalmT = G.time; u.manualT = G.time + 4;
    if (u.def.supply && ally.sq) logAssign(u, ally.sq);   // un camion en soutien d'une escouade lui est affecté
    n++; }
  return n; }
// Fin du soutien : chacun reprend l'ordre qu'il avait avant
function supportClear(units, resume) { const sqs = new Set(); for (const u of units) { if (!u.support) continue; const p = u.supPrev; u.support = null; u.supPrev = null; u.supFoe = null; if (u.def.supply && u.logFor) logAssign(u, null);
    if (resume !== false && p && !u.dead && !u.down) { if (p.sq && u.sq) { if (!sqs.has(u.sq)) { sqs.add(u.sq); squadAdvance(u.sq, p.x, p.y, p.type); } } else orderMove(u, p.x, p.y, p.type); } } }
function supportTick() {
  const by = new Map();   // soutiens regroupés par groupe appuyé, pour se répartir autour sans s'entasser
  for (const u of G.units) { const a = u.support; if (!a) continue; if (u.dead || u.down) { u.support = null; continue; }
    let t = a; if (t.dead || t.team !== u.team) { const q = t.sq; t = q ? q.members.find(m => !m.dead && !m.down) : null; if (!t) { supportClear([u]); continue; } u.support = t; }   // le soldat appuyé tombe : on soutient le reste de son escouade
    const key = t.sq || (t.inV || t); let l = by.get(key); if (!l) by.set(key, l = { a: t, us: [] }); l.us.push(u); }
  for (const { a, us } of by.values()) {
    const g = supGroup(a); let foe = null, hot = false; for (const m of g.units) { m.supByT = G.time; if (G.time - m.fireT < 4) hot = true; const f = m.hitFrom && !m.hitFrom.dead && G.time - (m.lastHitT || -99) < 6 ? m.hitFrom : m.target && !m.target.dead ? m.target : null; if (f && f.team !== m.team && (!foe || dist(f.x, f.y, g.x, g.y) < dist(foe.x, foe.y, g.x, g.y))) foe = f; }
    const th = foe || threatPoint(g.units[0]), back = Math.atan2(g.y - th.y, g.x - th.x); us.sort((p, q) => p.id - q.id);
    us.forEach((u, k) => { u.supFoe = foe; if (hot) u.supCalmT = G.time;
      if (foe && (!u.target || u.target.dead) && !u.holdFire && u.def.weapons && u.def.weapons.length && dist(u.x, u.y, foe.x, foe.y) <= rangeVs(u, foe) && !ray(u.x, u.y, foe.x, foe.y, u.obsId, foe.obsId).blocked) u.target = foe;   // l'agresseur du groupe appuyé devient la cible, sans faire croire au soutien qu'il est lui-même touché
      if (G.teams[u.team].ai && u.supAuto && G.time - (u.supCalmT || 0) > 20) { supportClear([u]); return; }   // soutien décidé par l'IA : levé quand le calme revient
      if (G.time < (u.supMoveT || 0) || u.busy || u.aid || u.carry || u.inB || u.def.supply) return;
      const veh = u.kind === 'veh', sup = u.def.medic || !(u.def.weapons && u.def.weapons.length), n = us.length, arc = sup ? 0 : g.veh && !veh ? (k % 2 ? 0.3 : -0.3) * Math.ceil((k % 3) / 2) : (k - (n - 1) / 2) * Math.min(0.75, 2.4 / n);
      // place : en arc derrière le groupe appuyé, côté opposé à la menace ; derrière la caisse si c'est un blindé (couvert mobile réel) ; véhicules plus loin
      const R0 = g.veh && !veh ? g.r + 26 + Math.floor(k / 3) * 16 : g.r + (veh ? 95 : sup ? 18 : 48 + Math.floor(k / 5) * 26), px = g.x + Math.cos(back + arc) * R0, py = g.y + Math.sin(back + arc) * R0, d = dist(u.x, u.y, px, py), band = veh ? 80 : g.veh ? 26 : 46;
      if (foe && !sup && dist(u.x, u.y, foe.x, foe.y) > rangeVs(u, foe) * 0.95 && !g.veh) { u.supMoveT = G.time + 2.5; const side = back + (k % 2 ? 1 : -1) * (1.1 + 0.25 * Math.floor(k / 2)), R1 = g.r + 40; orderMove(u, g.x + Math.cos(side) * R1, g.y + Math.sin(side) * R1, 'amove'); }   // hors de portée : se porter sur un flanc du groupe, pas devant lui
      else if (d > band && (G.time - u.fireT > 2 || g.veh)) { const p = u.supP, going = p && ((u.path && u.path.length) || u.want) && dist(p.x, p.y, px, py) < 22; u.supMoveT = G.time + (g.veh ? 1.2 : 2.5); if (!going) { u.supP = { x: px, y: py }; orderMove(u, px, py, foe && !g.veh ? 'amove' : 'move'); } }   // on ne redonne pas l'ordre tant que la place visée n'a pas bougé
    });
  }
}
// L'IA emploie le soutien : une escouade inoccupée vient appuyer une escouade amie prise à partie à moins de 650 px
function aiSquadSupport(T) {
  const sq = G.squads.filter(q => q.team === T.id), live = q => q.members.filter(m => !m.dead && !m.down && m.kind === 'inf'); let n = 0;
  const hot = sq.filter(q => { const l = live(q); return l.length && l.some(m => G.time - m.fireT < 3) && l.length < (q.peak || l.length) + 1; });
  if (!hot.length) return 0;
  for (const q of sq) { const l = live(q); if (l.length < 3 || hot.includes(q) || q.adv || q.resting || l.some(m => m.support || m.order || m.aid || G.time - m.fireT < 8 || m.holdPos)) continue;
    let best = null, bd = 650; for (const h of hot) { if ([...G.units].some(u => u.support && u.support.sq === h && u.sq !== q && !u.dead)) continue; const d = dist(q.cx || l[0].x, q.cy || l[0].y, h.cx || live(h)[0].x, h.cy || live(h)[0].y); if (d < bd) { bd = d; best = h; } }
    if (!best) continue; const k = orderSupport(l, best.chief && !best.chief.dead && !best.chief.down ? best.chief : live(best)[0]); if (k) { for (const m of l) m.supAuto = true; T.supports = (T.supports || 0) + 1; n++; } }
  return n;
}
