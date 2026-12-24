'use strict';
// WT.06.COORD — plans coordonnés entre plusieurs groupes (escouades complètes, véhicules isolés, fantassins isolés).
//  sync   : chaque groupe gagne son point de rassemblement, on attend les retardataires, puis tous partent à l'assaut ensemble ;
//  bounds : progression par bonds, un groupe avance pendant que les autres l'appuient ;
//  back   : retrait coordonné, même mécanique vers l'arrière, sans s'arrêter pour combattre en route.
// L'état (G.coord) n'est fait que de données et de références d'unités : il passe dans la sauvegarde.
const COORD = { rally: 260, wait: 75, leg: 170, legT: 16, names: { sync: 'Assaut synchronisé', bounds: 'Progression par bonds', back: 'Retrait coordonné' } };
function coordGroups(units) {
  const set = new Set(units), gs = [], loose = [];
  for (const u of units) { const q = u.sq; if (q && q.members.every(m => m.dead || m.down || m.inV || set.has(m))) { let g = gs.find(g => g.q === q); if (!g) gs.push(g = { q, units: [] }); g.units.push(u); } else loose.push(u); }
  const lv = loose.filter(u => u.kind === 'veh'), li = loose.filter(u => u.kind !== 'veh'); if (lv.length) gs.push({ q: null, units: lv }); if (li.length) gs.push({ q: null, units: li });
  return gs;
}
function coordOf(u) { return u.coordId ? (G.coord || []).find(p => p.id === u.coordId) || null : null; }
function coordLive(p, g) { return g.units.filter(u => !u.dead && !u.down && !u.inV && !u.abandoned && u.coordId === p.id && !(u.kind === 'veh' && (u.immob || u.dry || u.noDrv))); }
function coordMid(us) { let x = 0, y = 0; for (const u of us) { x += u.x; y += u.y; } return { x: x / us.length, y: y / us.length }; }
function coordGo(p, g, x, y, type) {
  const us = coordLive(p, g); if (!us.length) return; for (const u of us) { u.manualT = G.time + 6; u.returning = false; u.post = null; u.rest = false; if (u.holdPos) u.holdPos = false; }
  if (g.q && us.length > 1) squadAdvance(g.q, x, y, type); else formationMove(us, x, y, 'line', type);
  g.goT = G.time; g.gx = x; g.gy = y;
}
function coordArrived(p, g) { const us = coordLive(p, g); if (!us.length) return true; if (G.time - g.goT < 1) return false; const m = coordMid(us); return dist(m.x, m.y, g.gx, g.gy) < (p.phase === 'bound' ? 30 : 80) || (oqIdle(us) && dist(m.x, m.y, g.gx, g.gy) < 170) || (oqIdle(us) && G.time - g.goT > 8); }
// Annulation individuelle : toute unité qui reçoit un autre ordre quitte le plan ; le plan continue avec les autres.
function coordLeave(units) { for (const u of units) u.coordId = 0; }
// Annulation collective : tout le plan s'arrête sur place.
function coordCancel(p) { for (const g of p.groups) for (const u of g.units) if (u.coordId === p.id) { u.coordId = 0; if (!u.dead && !u.down) { orderStop(u); if (u.sq) u.sq.adv = null; } } G.coord.splice(G.coord.indexOf(p), 1); }
function coordStart(units, x, y, kind) {
  units = units.filter(u => !u.dead && !u.down && !u.inV && u.kind !== 'struct' && u.kind !== 'air'); if (!units.length) return null; G.coord = G.coord || [];
  const stuck = units.filter(u => u.kind === 'veh' && (u.immob || u.dry || u.noDrv)); units = units.filter(u => !stuck.includes(u)); if (!units.length) return { n: 0, stuck: stuck.length };
  oqClear(units); coordLeave(units);
  const p = { id: (G.coordN = (G.coordN || 0) + 1), team: units[0].team, kind, x, y, t: G.time, phase: kind === 'sync' ? 'rally' : 'bound', groups: coordGroups(units), front: 0, turn: -1, readyT: 0, stuck: stuck.length };
  for (const u of units) u.coordId = p.id; G.coord.push(p);
  const c = coordMid(units), a = Math.atan2(y - c.y, x - c.x), px = -Math.sin(a), py = Math.cos(a), n = p.groups.length, L = dist(c.x, c.y, x, y);
  // les groupes sont rangés de gauche à droite pour ne pas se croiser, chacun a son couloir
  p.groups.sort((A, B) => { const a1 = coordMid(A.units), b1 = coordMid(B.units); return ((a1.x - c.x) * px + (a1.y - c.y) * py) - ((b1.x - c.x) * px + (b1.y - c.y) * py); });
  p.groups.forEach((g, k) => { g.off = (k - (n - 1) / 2) * 100; g.tx = x + px * g.off; g.ty = y + py * g.off; g.goT = G.time; g.st = 'wait'; g.leg = 0; });
  if (kind === 'sync') {
    for (const g of p.groups) { const m = coordMid(g.units), d = dist(m.x, m.y, g.tx, g.ty);
      if (d < COORD.rally + 70) { g.rx = m.x; g.ry = m.y; g.gx = m.x; g.gy = m.y; g.goT = G.time - 9; }   // déjà à distance d'assaut : il attend sur place
      else { const ga = Math.atan2(m.y - g.ty, m.x - g.tx), f = nearestFree(Math.floor((g.tx + Math.cos(ga) * COORD.rally) / CELL), Math.floor((g.ty + Math.sin(ga) * COORD.rally) / CELL), g.units.some(u => u.kind === 'veh')); g.rx = f >= 0 ? cellX(f) : m.x; g.ry = f >= 0 ? cellY(f) : m.y; coordGo(p, g, g.rx, g.ry, 'move'); } }
  } else { p.legs = Math.max(1, Math.ceil(L / COORD.leg)); p.ox = c.x; p.oy = c.y; coordNextBound(p); }
  return p;
}
function coordLegPt(p, g, k) { const t = Math.min(1, k / p.legs); return { x: p.ox + (p.x - p.ox) * t + (g.tx - p.x), y: p.oy + (p.y - p.oy) * t + (g.ty - p.y) }; }
// Bond suivant : le groupe le plus en arrière dépasse la tête d'un bond ; les autres tiennent et l'appuient.
function coordNextBound(p) {
  const act = p.groups.filter(g => coordLive(p, g).length); if (!act.length) return false; const type = p.kind === 'back' ? 'move' : 'amove';
  if (p.front >= p.legs) { for (const g of act) if (g.leg < p.legs) { g.leg = p.legs; coordGo(p, g, g.tx, g.ty, type); } p.phase = 'end'; return true; }
  let g = act[0]; for (const h of act) if (h.leg < g.leg) g = h; if (act.length > 1 && g === p.groups[p.turn]) g = act.find(h => h !== g && h.leg <= g.leg) || g;
  p.front = Math.min(p.legs, Math.max(p.front, g.leg) + 1); if (act.length === 1) p.front = p.legs; g.leg = p.front; const q = coordLegPt(p, g, g.leg); coordGo(p, g, q.x, q.y, type); p.turn = p.groups.indexOf(g); p.legT = G.time;
  for (const h of act) if (h !== g) { const us = coordLive(p, h); if (oqIdle(us) && G.time - (h.covT || -99) > 10 && us.some(u => u.kind === 'inf')) { h.covT = G.time; takeCover(us.filter(u => u.kind === 'inf')); } }   // ceux qui appuient s'abritent
  return true;
}
function coordTick() {
  const L = G.coord; if (!L || !L.length) return;
  for (let i = L.length - 1; i >= 0; i--) {
    const p = L[i], act = p.groups.filter(g => coordLive(p, g).length), mine = p.team === G.view && !G.observer;
    if (!act.length || G.time - p.t > 600) { for (const g of p.groups) for (const u of g.units) if (u.coordId === p.id) u.coordId = 0; L.splice(i, 1); continue; }
    if (p.phase === 'rally') {
      const ready = act.filter(g => coordArrived(p, g)); if (ready.length && !p.readyT) p.readyT = G.time;
      const late = act.length - ready.length, timeout = p.readyT && G.time - p.readyT > COORD.wait;
      if (!late || timeout) { for (const g of act) coordGo(p, g, g.tx, g.ty, 'amove'); p.phase = 'end'; p.goT = G.time; p.late = late;
        if (mine) say('Assaut synchronisé : ' + act.length + ' groupe' + (act.length > 1 ? 's partent ensemble' : ' part') + (late ? ' (' + late + ' en retard, on ne l’attend plus)' : ''), late ? '' : 'good'); }
    } else if (p.phase === 'bound') {
      const g = p.groups[p.turn]; if (!g || !coordLive(p, g).length || coordArrived(p, g) || G.time - p.legT > COORD.legT) coordNextBound(p);
    } else if (act.every(g => coordArrived(p, g)) || G.time - (p.goT || p.legT || p.t) > 90) { for (const g of p.groups) for (const u of g.units) if (u.coordId === p.id) u.coordId = 0; L.splice(i, 1); if (mine) say(COORD.names[p.kind] + ' : terminé', 'good'); }
  }
}
function coordText(p) { const act = p.groups.filter(g => coordLive(p, g).length); return COORD.names[p.kind] + ' · ' + act.length + ' groupe' + (act.length > 1 ? 's' : '') + ' · ' + (p.phase === 'rally' ? 'rassemblement ' + act.filter(g => coordArrived(p, g)).length + '/' + act.length : p.phase === 'bound' ? 'bond ' + p.front + '/' + p.legs : 'phase finale'); }
