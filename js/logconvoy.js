'use strict';
// WT.06.LOG — convois logistiques : itinéraire selon les menaces, escorte, colonne, unités isolées. Complète les missions de ravitaillement existantes.
// Itinéraire d'un camion en mission : direct, ou par un point de passage si le chemin direct longe des ennemis repérés. Réévalué toutes les vingt secondes.
function logRoute(u, j, p) {
  if (G.ablLogRoute) return p; const T = G.teams[u.team];
  if (!j.routeT || G.time >= j.routeT) { j.routeT = G.time + 20;
    if (!j.passed && dist(u.x, u.y, p.x, p.y) > 420) { const r = aiRoute(u.team, u, p, true), v = r && r.via ? r.via : null; j.danger = r ? r.danger : 0;
      if (v && (!j.via || j.via.name !== v.name)) { T.logReroutes = (T.logReroutes || 0) + 1; logSay(u, 'itinéraire détourné par ' + v.name + ' : la route directe est menacée'); } j.via = v; } else j.via = null; }
  if (j.via && dist(u.x, u.y, j.via.x, j.via.y) < 80) { j.via = null; j.passed = true; }
  if (j.via) return j.via;
  const L = u.convLead && G.byId.get(u.convLead);   // colonne : le camion suit celui de tête tant que leurs routes sont communes
  if (L && !L.dead && L.job && L.jobSt === 'go' && !L.returning && dist(L.x, L.y, p.x, p.y) < dist(u.x, u.y, p.x, p.y) && dist(u.x, u.y, L.x, L.y) < 500) return { x: L.x, y: L.y, follow: true };
  u.convLead = 0; return p;
}
// Une unité est isolée si aucun combattant ami hors de son escouade ne se trouve à moins de 350 px : elle passe devant dans la file.
function logIsolated(e) { let n = 0; forNear(e.x, e.y, 350, o => { if (o !== e && !o.dead && !o.down && o.team === e.team && o.kind !== 'struct' && o.def.weapons && o.def.weapons.length && !(e.sq && o.sq === e.sq) && dist(o.x, o.y, e.x, e.y) < 350) n++; }); return n === 0; }
// IA : escorte des camions exposés par des unités libres, mise en colonne des camions qui partent du même côté, relève des escortes devenues inutiles.
function aiLogConvoy(T) {
  if (G.ablLogConvoy) return; const team = T.id, tr = G.units.filter(u => !u.dead && u.team === team && u.def.supply && !u.abandoned), go = tr.filter(u => u.job && u.jobSt === 'go' && !u.returning);
  for (const u of G.units) { if (u.dead || u.team !== team || !u.logEsc) continue; const t = G.byId.get(u.logEsc); if (!t || t.dead || !t.job || t.returning || u.support !== t) { if (u.support === t || (u.support && u.support.dead)) supportClear([u]); u.logEsc = 0; } }
  for (const u of go) { const p = logPoint(u.job); if (!p) continue;
    const esc = G.units.filter(x => !x.dead && x.team === team && x.logEsc === u.id).length, far = dist(u.x, u.y, p.x, p.y) > 600;
    if (!esc && ((u.job.danger || 0) > 0 || far)) {
      const free = G.units.filter(x => !x.dead && !x.down && x.team === team && x.kind !== 'struct' && x.kind !== 'air' && !x.inV && !x.abandoned && x.def.weapons && x.def.weapons.length && !x.def.medic && !x.def.engineer && !x.def.kamikaze && !x.post0 && !x.support && !x.logEsc && (!x.squad || x.squad.dead) && dist(x.x, x.y, u.x, u.y) < 650).sort((a, b) => dist(a.x, a.y, u.x, u.y) - dist(b.x, b.y, u.x, u.y));
      const veh = free.find(x => x.kind === 'veh'); let pick = veh ? [veh] : free.slice(0, 3);
      // personne de libre et la route est menacée : une équipe de trois est prélevée sur l'escouade la plus proche, si elle compte au moins six valides et n'est pas au contact
      if (!pick.length && (u.job.danger || 0) > 0) { const s = T.squads.filter(q => q.cx !== undefined && q.units.filter(x => !x.down && x.kind === 'inf').length >= 6 && dist(q.cx, q.cy, u.x, u.y) < 900 && !q.units.some(x => G.time - (x.lastHitT || -99) < 8 || G.time - (x.fireT || -99) < 8)).sort((a, b) => dist(a.cx, a.cy, u.x, u.y) - dist(b.cx, b.cy, u.x, u.y))[0];
        if (s) { pick = s.units.filter(x => !x.down && x.kind === 'inf' && !x.def.medic && !x.def.engineer && x.def.weapons.length && !x.support).sort((a, b) => dist(a.x, a.y, u.x, u.y) - dist(b.x, b.y, u.x, u.y)).slice(0, 3); for (const x of pick) { s.units.splice(s.units.indexOf(x), 1); x.squad = null; if (x.sq) leaveSquad(x); } if (pick.length) T.logDetach = (T.logDetach || 0) + 1; } }
      if (pick.length && orderSupport(pick, u)) { for (const x of pick) x.logEsc = u.id; T.logEscorts = (T.logEscorts || 0) + 1; } }
    if (!u.convLead) { const L = go.find(o => o !== u && !o.convLead && o.id < u.id && dist(o.x, o.y, u.x, u.y) < 350 && logPoint(o.job) && dist(logPoint(o.job).x, logPoint(o.job).y, p.x, p.y) < 500); if (L) { u.convLead = L.id; T.logConvoys = (T.logConvoys || 0) + 1; } } }
}
