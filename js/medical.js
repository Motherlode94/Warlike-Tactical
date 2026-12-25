'use strict';
// WT.06.MED — triage et poste de secours avancé. Complète la chaîne existante (soins sur place, brancardiers, ambulance, tente) sans la doubler.
const MED = { carrySeats: 4, urgent: 40, postNeed: 22, postCap: 6, names: ['urgent', 'grave', 'stabilisé'], cols: ['#ff4a3a', '#ffb347', '#7dff8a'] };
// Classe de triage : 0 urgent (moins de 40 s à vivre), 1 grave (saigne encore), 2 stabilisé
function medTriage(e) { if (e.stab) return 2; return e.bleed < MED.urgent ? 0 : 1; }
function medHot(e) { return e.sup > 0.3 || G.time - (e.lastHitT || -9) < 5; }
// Poids ajouté à la distance dans le choix d'un blessé : les urgents d'abord, les stabilisés en dernier ;
// un véhicule sanitaire ne va sous le feu que pour un urgent.
function medPrio(e, vehicle) { const c = medTriage(e); return vehicle ? [-200, 0, 300][c] + (c > 0 && medHot(e) ? 400 : 0) : [-120, 0, 160][c]; }
function medCount(team) { const n = [0, 0, 0]; for (const e of G.units) if (!e.dead && e.down && e.team === team && !e.inTent && !(e.carrier && e.carrier.tent)) n[medTriage(e)]++; return n; }
// Poste de secours avancé : une ambulance à l'arrêt reçoit et soigne jusqu'à six blessés, plus lentement qu'une tente.
function aidPostSet(u, on) {
  if (!u.def.ambulance || u.dead) return false;
  if (on) { u.aidPost = true; u.patients = u.patients || []; for (const c of u.load) { c.inTent = u; u.patients.push({ u: c, t: 0 }); } u.load = []; u.fetch = null; u.homing = false; orderStop(u); return true; }
  if (!u.aidPost) return false; u.aidPost = false;
  for (const p of u.patients || []) { const c = p.u; if (c.dead || !c.down) continue; c.inTent = null; c.stab = true; c.x = u.x + rand(-22, 22); c.y = u.y + rand(-22, 22); } u.patients = []; return true;   // le poste est levé : les blessés restent sur place, stabilisés
}
function aidPostTick(u) { if (u.path || u.want || (u.order && u.order.type)) { aidPostSet(u, false); return; } if (u.patients.length) treatPatients(u, MED.postNeed); }
// Reprise après intervention : l'infirmier retourne d'où il vient, ou reprend l'ordre qu'il exécutait.
function medSave(u) { const o = u.order; u.medBack = { x: u.x, y: u.y, o: o && (o.type === 'move' || o.type === 'amove') && o.x !== undefined ? { x: o.x, y: o.y, type: o.type } : null }; }
function medResume(u) {
  const b = u.medBack; if (!b) return; if (u.dead || u.down || u.tent || G.time < u.manualT) { u.medBack = null; return; }
  { const o = u.order; if (o && (o.type === 'move' || o.type === 'amove') && !u.coverGo) { if (b.o && Math.abs(o.x - b.o.x) < 3 && Math.abs(o.y - b.o.y) < 3 && !u.path && !u.want) orderMove(u, b.o.x, b.o.y, b.o.type); u.medBack = null; return; } }   // il a déjà une route : on la relance seulement si elle s'est perdue
  if (u.order || u.coverGo || u.sup > 0.5) return;   // occupé un instant (abri, feu) : on réessaie au prochain passage
  u.medBack = null;
  if (b.o) { orderMove(u, b.o.x, b.o.y, b.o.type); u.medResumed = (u.medResumed || 0) + 1; }
  else if (dist(u.x, u.y, b.x, b.y) > 70 && !(u.sq && u.sq.adv)) { orderMove(u, b.x, b.y, 'move'); u.medResumed = (u.medResumed || 0) + 1; }
}
function medText(team) { const n = medCount(team), t = n[0] + n[1] + n[2]; return t ? 'Blessés à terre : ' + n.map((k, i) => k ? k + ' ' + MED.names[i] + (k > 1 ? 's' : '') : '').filter(Boolean).join(' · ') : ''; }
// Évacuation par un véhicule de troupe : sur ordre, un transport vide ramasse jusqu'à quatre blessés et les porte au poste de secours, comme une ambulance.
function medevacSet(v, on) {
  if (v.dead || v.kind !== 'veh' || !v.def.carry || v.def.ambulance || v.abandoned) return false;
  if (on) { if (v.pax && v.pax.length) unloadVehicle(v); v.medevac = true; v.load = v.load || []; v.fetch = null; v.homing = false; v.roleT = 0; return true; }
  if (!v.medevac) return false; v.medevac = false; for (const c of v.load || []) { c.inTent = null; c.stab = true; c.x = v.x + rand(-20, 20); c.y = v.y + rand(-20, 20); } v.load = []; v.fetch = null; if (v.order && v.order.amb) orderStop(v); return true;
}
