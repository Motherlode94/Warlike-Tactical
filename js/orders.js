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
function squadSplit(q) { const live = q.members.filter(m => !m.dead); if (live.length < 4) return null; const b = live.filter(m => m.ft === 2); const half = b.length >= 2 && b.length <= live.length - 2 ? b : live.slice(Math.ceil(live.length / 2)); if (q.chief && half.includes(q.chief)) half.splice(half.indexOf(q.chief), 1); if (half.length < 2) return null;
  const n = makeSquad(q.team, half); n.formation = q.formation; n.gap = q.gap; assignTeams(q); pruneSquads(); return n; }
function squadSetChief(u) { const q = u.sq; if (!q || u.dead || u.down || u.kind !== 'inf') return false; q.chief = u; q.chiefSet = true; q.chiefLostT = undefined; return true; }
function squadRegroup(q) { const live = q.members.filter(m => !m.dead && !m.down && !m.inV); if (live.length < 2) return false; const c = q.chief && !q.chief.dead && !q.chief.down ? q.chief : live[0]; q.adv = null; oqClear(live); formationMove(live, c.x, c.y, q.formation, 'move'); for (const u of live) { u.manualT = G.time + 6; u.rest = false; } return true; }

// ---- Soutien entre unités (WT.06e) ----
// Un état de simulation à part entière, distinct du couvert : l'unité qui soutient reste près de celle qu'elle appuie et prend pour cible ce qui l'attaque.
// Un soldat allié n'arrête jamais une balle : le soutien n'apporte que du feu et de la présence (moral), aucune protection physique.
function orderSupport(units, ally) { let n = 0; if (!ally || ally.dead) return 0; for (const u of units) { if (u.dead || u.down || u === ally || u.team !== ally.team || u.kind === 'struct' || u.inV || !(u.def.weapons && u.def.weapons.length)) continue; u.support = ally; u.oqId = 0; u.rest = false; u.supMoveT = 0; u.manualT = G.time + 4; n++; } return n; }
function supportClear(units) { for (const u of units) u.support = null; }
function supportTick() {
  for (const u of G.units) { const a = u.support; if (!a) continue; if (u.dead || a.dead || u.down || u.team !== a.team) { u.support = null; continue; }
    const tgt = a.inV || a; tgt.supByT = G.time; const foe = a.hitFrom && !a.hitFrom.dead && G.time - (a.lastHitT || -99) < 6 ? a.hitFrom : a.target && !a.target.dead ? a.target : null;
    if (foe && foe.team !== u.team) { if (!u.target || u.target.dead) { u.hitFrom = foe; u.lastHitT = G.time; } u.supFoe = foe; } else u.supFoe = null;
    if (G.time < (u.supMoveT || 0) || u.busy || u.aid || u.carry || u.inB) continue; const d = dist(u.x, u.y, tgt.x, tgt.y), far = u.kind === 'veh' ? 190 : 130;
    if (foe && dist(u.x, u.y, foe.x, foe.y) > rangeVs(u, foe) * 0.95) { u.supMoveT = G.time + 2.5; const an = Math.atan2(tgt.y - foe.y, tgt.x - foe.x) + (u.id % 2 ? 0.6 : -0.6); orderMove(u, tgt.x + Math.cos(an) * 60, tgt.y + Math.sin(an) * 60, 'amove'); }   // se porter à portée, de part et d'autre de l'unité soutenue
    else if (d > far && G.time - u.fireT > 2) { u.supMoveT = G.time + 2.5; const th = foe || threatPoint(tgt), an = Math.atan2(tgt.y - th.y, tgt.x - th.x) + (u.id % 3 - 1) * 0.7; orderMove(u, tgt.x + Math.cos(an) * 70, tgt.y + Math.sin(an) * 70, foe ? 'amove' : 'move'); }
  }
}
