'use strict';
// WT.06.CREW — sièges d'équipage. Chaque véhicule a un conducteur, et selon sa taille un tireur et un chef.
// Un siège est vide (0), tenu par un valide (1) ou par un blessé (2). Tout reste un ordre RTS : on affecte, on ne pilote pas.
const SEAT_NAMES = { drv: 'Conducteur', gun: 'Tireur', cmd: 'Chef' }, SEAT_SHORT = { drv: 'Cond.', gun: 'Tireur', cmd: 'Chef' };
function crewSeats(v) {
  if (v.seats) return v.seats; const n = v.def.crew || 0, armed = !!(v.def.weapons && v.def.weapons.length);
  const roles = (armed ? ['drv', 'gun', 'cmd', 'cmd'] : ['drv', 'cmd', 'cmd', 'cmd']).slice(0, n);
  v.seats = roles.map(r => ({ r, s: v.abandoned ? 0 : 1 })); return v.seats;
}
function crewValid(v) { return crewSeats(v).filter(s => s.s === 1).length; }
function crewVacant(v) { return crewSeats(v).filter(s => s.s !== 1).length; }
// Conséquences : sans conducteur valide on ne roule pas, sans tireur on ne tire pas, sans chef on voit moins loin et on recharge moins vite.
function crewEval(v) {
  const S = crewSeats(v); if (!S.length) return; const ok = r => S.some(x => x.r === r && x.s === 1), has = r => S.some(x => x.r === r);
  v.noDrv = !ok('drv') || G.time < (v.crewBusyT || 0); v.noGun = has('gun') ? !ok('gun') || G.time < (v.crewBusyT || 0) : !ok('drv'); v.noCmd = has('cmd') && !ok('cmd');
  if (v.noDrv && !ok('drv')) { v.path = null; v.want = null; }
}
// Affectation automatique : un valide quitte un poste secondaire pour le poste vital laissé vide ; l'échange prend quatre secondes.
function crewAuto(v) {
  const S = crewSeats(v); if (v.crewAuto === false || v.abandoned) return false;
  for (const to of ['drv', 'gun']) {
    const need = S.find(x => x.r === to && x.s !== 1); if (!need) continue;
    const from = S.find(x => x.s === 1 && x.r === 'cmd') || (to === 'drv' ? S.find(x => x.s === 1 && x.r === 'gun') : null); if (!from) continue;
    const k = need.s; need.s = 1; from.s = k; v.crewBusyT = G.time + 4;
    if (v.team === G.view && !G.observer) say(v.def.name + ' : le ' + SEAT_NAMES[from.r].toLowerCase() + ' passe au poste de ' + SEAT_NAMES[to].toLowerCase(), 'info');
    return true;
  }
  return false;
}
function crewSpawn(v, hurt) {
  const a = v.ang + Math.PI + rand(-0.9, 0.9), f = nearestFree(Math.floor((v.x + Math.cos(a) * (v.r + 14)) / CELL), Math.floor((v.y + Math.sin(a) * (v.r + 14)) / CELL), false);
  const c = spawnUnit('crewman', v.team, f >= 0 ? cellX(f) : v.x, f >= 0 ? cellY(f) : v.y, {});
  if (hurt) { c.hp = rand(20, 45); goDown(c); c.fromV = v.id; } return c;
}
// Un coup pénétrant peut toucher un membre d'équipage : blessé (il reste à son poste, hors d'état) ou tué.
function crewHit(v, amt) {
  if (G.ablCrew || v.abandoned || !v.def.crew) return; const S = crewSeats(v).filter(x => x.s === 1); if (!S.length) return;
  if (Math.random() > clamp(amt / v.maxHp, 0.04, 0.35)) return;
  const x = S[Math.floor(Math.random() * S.length)], T = G.teams[v.team], dead = Math.random() < 0.35;
  x.s = dead ? 0 : 2; T.crewHits = (T.crewHits || 0) + 1; if (dead) T.crewLost = (T.crewLost || 0) + 1;
  if (v.team === G.view && !G.observer) say(v.def.name + ' : ' + SEAT_NAMES[x.r].toLowerCase() + (dead ? ' tué' : ' blessé'), 'bad');
  crewAuto(v); crewEval(v); if (!crewValid(v)) crewEmpty(v);
}
// Plus aucun valide à bord : l'engin reste sur place, il peut être repris comme un véhicule abandonné.
function crewEmpty(v) {
  if (v.abandoned) return; if (v.pax && v.pax.length) unloadVehicle(v); crewEvac(v); if (v.sq) leaveSquad(v);
  v.abandoned = true; v.capTeam = -1; v.crewIn = 0; v.order = null; v.path = null; v.want = null; v.target = null; v.moving = false; G.sel = G.sel.filter(u => u !== v);
  if (v.team === G.view && !G.observer) say(v.def.name + ' : plus d’équipage valide, véhicule à reprendre', 'bad');
}
// Sortir les blessés : ils sont déposés à l'arrière, à terre, pour les infirmiers et les brancardiers.
function crewEvac(v) { let n = 0; for (const x of crewSeats(v)) if (x.s === 2) { x.s = 0; crewSpawn(v, true); n++; } if (n) crewEval(v); return n; }
// Faire descendre le membre d'un siège : il redevient un fantassin, qu'on peut envoyer dans un autre véhicule.
function seatOut(v, i) {
  const x = crewSeats(v)[i]; if (!x || !x.s || v.dead) return null; const hurt = x.s === 2; x.s = 0; const c = crewSpawn(v, hurt);
  crewAuto(v); crewEval(v); if (!crewValid(v)) crewEmpty(v); return hurt ? null : c;
}
// Un fantassin prend un siège libre ou relève un blessé, sans que le véhicule soit abandonné.
function seatTake(u, v) {
  const S = crewSeats(v), x = ['drv', 'gun', 'cmd'].map(r => S.find(y => y.r === r && y.s !== 1)).find(Boolean); if (!x) return false;
  if (x.s === 2) crewSpawn(v, true); x.s = 1; v.crewBusyT = G.time + 2;
  releaseCover(u); if (u.sq) leaveSquad(u); u.dead = true; G.sel = G.sel.filter(y => y !== u); crewEval(v);
  if (v.team === G.view && !G.observer) say(v.def.name + ' : ' + SEAT_NAMES[x.r].toLowerCase() + ' remplacé', 'good'); return true;
}
// Transfert : le membre descend et va prendre un siège dans un autre véhicule.
function crewTransfer(v, i, w) { if (!w || w === v || w.dead || !crewVacant(w)) return false; const c = seatOut(v, i); if (!c) return false; orderBoard(c, w); if (c.order) c.order.crew = true; c.manualT = G.time + 8; return true; }
// Compléter l'équipage : les fantassins libres les plus proches viennent tenir les sièges vides.
function crewFill(v) {
  if (!v || v.dead) return 0; if (v.abandoned) return crewSend(v); const need = crewVacant(v); if (!need) return 0;
  const c = G.units.filter(u => !u.dead && !u.down && u.kind === 'inf' && !u.inV && !u.aid && !u.carry && !u.def.medic && u.team === v.team && !(u.order && u.order.type === 'board') && dist(u.x, u.y, v.x, v.y) < 700).sort((a, b) => (b.type === 'crewman') - (a.type === 'crewman') || dist(a.x, a.y, v.x, v.y) - dist(b.x, b.y, v.x, v.y)).slice(0, need);
  for (const u of c) { orderBoard(u, v); if (u.order) u.order.crew = true; u.manualT = G.time + 8; } return c.length;
}
function crewTick() {
  for (const v of G.units) { if (v.dead || v.kind !== 'veh' || !v.def.crew) continue;
    if (v.abandoned) { if (v.seats) for (const x of v.seats) if (x.s === 1) x.s = 0; continue; }
    if (!v.seats) { crewSeats(v); continue; }
    if (crewVacant(v)) { crewAuto(v); if (v.crewEvacAuto !== false && !v.moving && G.time - (v.lastHitT || -9) > 6) crewEvac(v);   // à l'arrêt et au calme, les blessés sont sortis
      if (G.teams[v.team].ai && G.time > (v.crewAskT || 0) && !G.ablCrew) { v.crewAskT = G.time + 20; crewFill(v); } }
    crewEval(v); }
}
function crewText(v) { return crewSeats(v).map(x => SEAT_SHORT[x.r] + (x.s === 1 ? ' ✓' : x.s === 2 ? ' ✚' : ' —')).join(' · '); }
