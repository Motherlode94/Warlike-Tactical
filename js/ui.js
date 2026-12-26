'use strict';
// ============================================================
//  Entrées souris / clavier et interface (HUD)
// ============================================================
const UI = { formation: 'line', stroke: null, mode: null, placeType: null, rot: false, drag: null, pan: null, keys: {}, mouse: { x: 0, y: 0, in: false }, lastClick: 0, lastType: null, sig: '', hudT: 0,
  keyLabel: { KeyQ: 'A', KeyW: 'Z', KeyA: 'Q', KeyS: 'S', KeyD: 'D' } };
const $ = id => document.getElementById(id);
const icon = n => Assets.base + n + '.png';

function myUnits() { return G.observer ? [] : G.sel.filter(u => u.team === G.view && !u.dead); }
function setMode(m, type) { if (UI.isTouch && (m === 'place' || m === 'strike')) { UI.mouse.x = R.w / 2; UI.mouse.y = R.h * 0.42; } if (m) UI.boxSel = false; UI.stroke = null; R.trench = null; UI.mode = m; UI.placeType = type || null; UI.rot = false; R.ghost = null; R.strikeAim = null; UI.sig = ''; }
function marker(kind, x, y) { R.markers.push({ kind, x, y, t: 0 }); }

function pickUnit(x, y, ownFirst) {
  let best = null, bd = 1e9;
  for (const u of G.units) {
    if (u.dead || u.def.strike || !shown(u)) continue;
    let d;
    if (u.kind === 'struct' && u.def.fw) { const hw = (u.rot ? u.def.fh : u.def.fw) * CELL / 2 + 2, hh = (u.rot ? u.def.fw : u.def.fh) * CELL / 2 + 2; if (Math.abs(x - u.x) > hw || Math.abs(y - u.y) > hh) continue; d = dist(x, y, u.x, u.y) * 0.5 + 20; }
    else { d = dist(x, y, u.x, u.y); if (d > Math.max(u.r, 11) + (UI.isTouch ? 13 / Math.max(0.6, G.cam.z) : 5)) continue; }
    if (u.kind === 'air') d -= 12; if (ownFirst && u.team === G.view) d -= 8;
    if (d < bd) { bd = d; best = u; }
  }
  return best;
}
// Escouades entièrement sélectionnées
function selSquads() {
  const set = new Set(G.sel), out = [];
  for (const u of G.sel) { const q = u.sq; if (q && q.team === G.view && !out.includes(q) && q.members.every(m => m.dead || set.has(m))) out.push(q); }
  return out;
}
function manualFlags(units) { for (const u of units) { u.oqId = 0; if (u.support) supportClear([u], false); u.supAuto = false; u.manualT = G.time + 6; u.returning = false; u.post = null; u.fixT = null; if (u.sq) u.sq.adv = null; } }
// Chaque escouade complète garde sa formation ; les unités isolées forment un groupe à part. Les groupes se rangent côte à côte.
// Aperçu : où irait chacun si l'ordre était donné ici, avec cette orientation (rien n'est ordonné)
function previewSlots(units, x, y, ang, form) {
  units = units.filter(u => u.kind !== 'struct' && !u.down && !u.dead && !u.inV && !u.inB); if (!units.length) return null;
  const set = new Set(units), squads = [], loose = [];
  for (const u of units) { const q = u.sq; if (q && q.members.every(m => m.dead || m.down || m.inV || m.inB || set.has(m))) { if (!squads.includes(q)) squads.push(q); } else loose.push(u); }
  let cx = 0, cy = 0; for (const u of units) { cx += u.x; cy += u.y; } cx /= units.length; cy /= units.length;
  const a = ang !== undefined && ang !== null ? ang : Math.atan2(y - cy, x - cx), px = -Math.sin(a), py = Math.cos(a);
  const groups = squads.map(q => ({ units: q.members.filter(m => !m.dead && !m.down && !m.inV && !m.inB), f: form || q.formation }));
  if (loose.length) groups.push({ units: loose, f: form || UI.formation });
  for (const g of groups) { g.w = formationWidth(g.units, g.f); let lx = 0; for (const u of g.units) lx += u.x * px + u.y * py; g.lat = lx / g.units.length; }
  groups.sort((g, h) => g.lat - h.lat); let total = -30; for (const g of groups) total += g.w + 30; let off = -total / 2; const out = [];
  for (const g of groups) { const c = off + g.w / 2; off += g.w + 30; const r = formationMove(g.units, x + px * c, y + py * c, g.f, 'move', { ang: a, dry: true }); if (r) for (const s of r) out.push(s); }
  return { slots: out, a, x, y };
}
function groupMove(units, x, y, type, ang) {
  { const stuck = units.filter(m => m.kind === 'veh' && !m.abandoned && (m.dry || m.immob)); if (stuck.length && stuck.length < units.length) { units = units.filter(m => !stuck.includes(m)); say(stuck.length + ' véhicule' + (stuck.length > 1 ? 's immobilisés restent' : ' immobilisé reste') + ' sur place : ' + stuck.map(m => (m.def.short || m.def.name) + (m.dry ? ' (panne sèche)' : ' (train roulant)')).join(', '), 'bad'); } }
  units = units.filter(u => u.kind !== 'struct' && !u.down && !u.dead); if (!units.length) return; coordLeave(units);
  const set = new Set(units), squads = [], loose = [];
  for (const u of units) { const q = u.sq; if (q && q.members.every(m => m.dead || m.down || set.has(m))) { if (!squads.includes(q)) squads.push(q); } else loose.push(u); }
  let cx = 0, cy = 0; for (const u of units) { cx += u.x; cy += u.y; } cx /= units.length; cy /= units.length;
  const a = ang !== undefined && ang !== null ? ang : Math.atan2(y - cy, x - cx), px = -Math.sin(a), py = Math.cos(a);
  const groups = squads.map(q => ({ units: q.members.filter(m => !m.dead && !m.down), f: q.formation, sq: q }));
  if (loose.length) groups.push({ units: loose, f: UI.formation });
  for (const g of groups) { g.w = formationWidth(g.units, g.f); let lx = 0; for (const u of g.units) lx += u.x * px + u.y * py; g.lat = lx / g.units.length; }
  groups.sort((g, h) => g.lat - h.lat);
  let total = -30; for (const g of groups) total += g.w + 30; let off = -total / 2;
  manualFlags(units);
  for (const g of groups) {
    const c = off + g.w / 2; off += g.w + 30;
    if (g.sq) squadAdvance(g.sq, x + px * c, y + py * c, type, null, ang !== undefined && ang !== null ? ang : undefined);   // l'escouade gère seule marche en formation et bonds au contact
    else formationMove(g.units, x + px * c, y + py * c, g.f, type, { ang: a });
  }
  marker(type === 'amove' ? 'amove' : 'move', x, y); Sfx.play('click', 0.5); ordLog(ordWho(units) + (type === 'amove' ? ' : attaque-déplacement' : ' : déplacement'));
}
function secureSel(w) {
  const mob = myUnits().filter(u => u.kind !== 'struct' && !u.down); if (!mob.length) return;
  const r = clamp(90 + mob.length * 9, 110, 210);
  manualFlags(mob); const qs = selSquads(), inq = new Set(); for (const q of qs) for (const m of q.members) inq.add(m);
  const loose = mob.filter(u => !inq.has(u)); if (loose.length) secureArea(loose, w.x, w.y, r, G.view);
  for (const q of qs) { squadAdvance(q, w.x, w.y, 'amove', { r }); q.secure = { x: w.x, y: w.y, r }; }   // approche (par bonds si contact), puis déploiement
  marker('amove', w.x, w.y); Sfx.play('click', 0.5); say('Zone à sécuriser désignée');
}
// Escouade à deux équipes de tir dont relève toute la sélection
function selTeamSquad() { const u0 = myUnits()[0], q = u0 && u0.sq; return q && q.teams === 2 && myUnits().every(u => u.sq === q) ? q : null; }
function selectTeam(q, k) { selectUnits(q.members.filter(m => !m.dead && !m.down && (!k || m.ft === k)), false, true); }
// Bâtiment sous le curseur (toit ou façade)
function pickBuilding(x, y) {
  for (const dy of [0, 14, 36]) { const i = cellIdx(x, y - dy); if (i < 0) continue; const o = World.obstacles[World.block[i]]; if (o && o.type === 'building' && (dy === 0 || dy <= (o.block ? 36 : 14))) return o; }
  return null;
}
function bridgeSel() {
  const bl = myUnits().filter(u => u.def.bridger); if (!bl.length) return;
  let msg = ''; for (const u of bl) { const r = orderBridge(u); if (r === 'ok') { say('Pont posé', 'good'); UI.sig = ''; return; } if (r === 'go') { say('Le char poseur de pont rejoint la berge', 'good'); return; } msg = r === 'used' ? 'Ce char a déjà posé son pont' : 'Pas de rivière sur cette ligne : placez le char face à l’eau'; }
  say(msg, 'bad');
}
function getOut() {
  let n = 0;
  for (const u of myUnits()) {
    if (u.pax && u.pax.length) { const px = unloadVehicle(u); n += px.length; for (const c of px) c.manualT = G.time + 3; }
    else if (u.inB) { leaveBuilding(u); n++; }
  }
  if (n) { Sfx.play('click', 0.6); UI.sig = ''; }
}
function formSquad() {
  const mob = myUnits().filter(u => (u.kind === 'inf' || u.kind === 'veh') && !u.down); if (mob.length < 2) { say('Sélectionnez au moins deux unités au sol', 'bad'); return; }
  const q = makeSquad(G.view, mob); pruneSquads(); q.formation = UI.formation; say('Escouade ' + q.name + ' formée (' + mob.length + ')', 'good'); UI.sig = '';
}
function disbandSel() { for (const q of selSquads()) { for (const m of q.members.slice()) leaveSquad(m); } pruneSquads(); UI.sig = ''; }
function setFormation(f) {
  UI.formation = f; UI.sig = '';
  for (const q of selSquads()) {
    q.formation = f; if (q.adv) { q.adv.mode = null; continue; }   // en route : la marche reprend dans la nouvelle formation
    const us = q.members.filter(m => !m.dead && !m.down); if (!us.length) continue;
    const o = us.map(u => u.order).find(o => o && (o.type === 'move' || o.type === 'amove'));
    let cx = 0, cy = 0; for (const u of us) { cx += u.x; cy += u.y; } cx /= us.length; cy /= us.length;
    const fr = G.teams[G.view].front;
    if (o) formationMove(us, o.x, o.y, f, o.type); else formationMove(us, cx, cy, f, 'move', { ang: Math.atan2(fr.y - cy, fr.x - cx) });
    manualFlags(us);
  }
}
// ---------- Tranchées tracées ----------
function strokeAdd(w) {
  const st = UI.stroke, cx = clamp(Math.floor(w.x / CELL), 0, GW - 1), cy = clamp(Math.floor(w.y / CELL), 0, GH - 1);
  if (!st.cells.length) { st.cells.push(cx + cy * GW); st.cx = cx; st.cy = cy; return; }
  if (cx === st.cx && cy === st.cy) return;
  for (const i of lineCells(st.cx, st.cy, cx, cy).slice(1)) { if (st.cells.length >= 48) break; if (!st.cells.includes(i)) st.cells.push(i); }
  st.cx = cx; st.cy = cy;
}
function strokeEnd(keep) {
  const st = UI.stroke; UI.stroke = null; if (!st) return;
  const eng = myUnits().filter(u => u.def.engineer && !u.down); if (!eng.length) { setMode(null); return; }
  const pend = pendingTrench(), ok = st.cells.filter(i => trenchCellOK(i, pend));
  if (!ok.length) { say('Emplacement impossible', 'bad'); return; }
  if (G.teams[G.view].supply < ok.length * UNITS.trench.cost) { say('Ravitaillement insuffisant (' + ok.length * UNITS.trench.cost + ')', 'bad'); return; }
  const sites = placeTrench(G.view, st.cells); if (!sites) return;
  for (const u of eng) { orderBuild(u, sites[0], sites); u.manualT = G.time + 4; }
  Sfx.play('click', 0.6); say('Tranchée tracée : ' + ok.length + ' cases'); if (!keep) setMode(null);
}
function queueOn() { return !!(UI.queueMode || UI.keys.ShiftLeft || UI.keys.ShiftRight); }
function ordLog(txt) { (G.orderLog = G.orderLog || []).unshift({ t: Math.round(G.time), txt }); if (G.orderLog.length > 20) G.orderLog.length = 20; }
function ordWho(us) { const q = [...new Set(us.map(m => m.sq).filter(Boolean))]; return q.length && us.every(m => m.sq) ? q.map(s => s.name).join(', ') : us.length === 1 ? us[0].def.name : us.length + ' unités'; }
function modeClick(w) {   // ordres qui attendent un point sur la carte
  if (G.deploy && !UI.mode && Dep.type) return depTap(w);
  const us = myUnits().filter(u => u.kind !== 'struct' && !u.down);
  if (UI.mode === 'watch') { const n = setWatch(us, w.x, w.y); say(n + ' en surveillance de ce secteur', 'good'); ordLog(ordWho(us) + ' : secteur de surveillance'); marker('amove', w.x, w.y); }
  else if (UI.mode === 'xfer') { let best = null, bd = 90; for (const e of G.units) { if (e.dead || e.team !== G.view || !e.def.store || e.site) continue; const d = dist(e.x, e.y, w.x, w.y); if (d < bd) { bd = d; best = e; } }
    if (!best) say('Touchez un dépôt avancé terminé', 'bad'); else { const tr = us.filter(m => m.def.supply); let n = 0; for (const m of tr) if (xferSet(m, best)) n++; say(n ? n + ' camion' + (n > 1 ? 's portent' : ' porte') + ' du ravitaillement au dépôt avancé' : 'Aucun camion de ravitaillement dans la sélection', n ? 'good' : 'bad'); if (n) { ordLog(ordWho(tr) + ' : transfert vers un dépôt avancé'); marker('move', best.x, best.y); } } }
  else if (UI.mode === 'rescue') { let best = null, bd = 60; for (const e of G.units) { if (e.dead || !e.down || e.team !== G.view || e.inTent) continue; const d = dist(e.x, e.y, w.x, w.y); if (d < bd) { bd = d; best = e; } }
    if (!best) say('Touchez un blessé ami à terre', 'bad'); else { const r = orderRescue(us, best); say(r ? (r.def.short || r.def.name) + ' va chercher le blessé (' + MED.names[medTriage(best)] + ')' : 'Personne dans la sélection ne peut le secourir', r ? 'good' : 'bad'); if (r) { ordLog(ordWho([r]) + ' : secourir un blessé'); marker('move', best.x, best.y); } } }
  else if (UI.mode === 'csync' || UI.mode === 'cbounds' || UI.mode === 'cback') { const kind = UI.mode.slice(1), p = coordStart(us, w.x, w.y, kind);
    if (!p || !p.groups) say(p && p.stuck ? 'Tous les véhicules sélectionnés sont immobilisés' : 'Aucune unité à coordonner', 'bad');
    else { const n = p.groups.length; say(COORD.names[kind] + ' : ' + n + ' groupe' + (n > 1 ? 's' : '') + (kind === 'sync' ? (n > 1 ? ' ; chacun gagne son point de rassemblement, départ quand tous y sont' : ' ; un seul groupe, il part directement') : n > 1 ? ' ; un groupe bouge, les autres appuient' : ' ; un seul groupe, il avance par bonds') + (p.stuck ? ' ; ' + p.stuck + ' véhicule' + (p.stuck > 1 ? 's immobilisés restent' : ' immobilisé reste') + ' sur place' : ''), p.stuck ? '' : 'good'); ordLog(ordWho(us) + ' : ' + COORD.names[kind].toLowerCase()); marker(kind === 'back' ? 'move' : 'amove', w.x, w.y); } }
  else if (UI.mode === 'convoy') { const r = convoyMove(us, w.x, w.y); if (!r.n) say(r.stuck ? 'Tous les véhicules sélectionnés sont immobilisés' : 'Aucun véhicule sélectionné', 'bad'); else { say('Convoi : ' + r.n + ' véhicule' + (r.n > 1 ? 's' : '') + ' en colonne à l’allure du plus lent' + (r.esc ? ', ' + r.esc + ' en escorte' : '') + (r.stuck ? ' ; ' + r.stuck + ' immobilisé' + (r.stuck > 1 ? 's restent' : ' reste') + ' sur place' : ''), r.stuck ? '' : 'good'); ordLog(ordWho(us) + ' : convoi'); marker('move', w.x, w.y); } }
  else if (UI.mode === 'support') { const a = pickUnit(w.x, w.y, true); if (!a || a.team !== G.view || a.kind === 'struct') say('Touchez l’unité alliée à soutenir', 'bad'); else { const n = orderSupport(us, a); say(n ? n + ' en soutien de ' + (a.sq ? 'l’escouade ' + a.sq.name : a.def.name.toLowerCase()) : 'Aucune unité armée à envoyer en soutien', n ? 'good' : 'bad'); if (n) ordLog(ordWho(us) + ' : soutien de ' + (a.sq ? a.sq.name : a.def.name)); } }
  else if (UI.mode === 'amove') { if (queueOn() && us.length) { const c = oqAdd(us, { x: w.x, y: w.y, type: 'amove' }, { f: UI.formation }); marker('amove', w.x, w.y); if (c) ordLog(ordWho(us) + ' : attaque ajoutée à la file'); } else groupMove(myUnits(), w.x, w.y, 'amove'); }
  else if (UI.mode === 'patrol') { manualFlags(us); const c = oqPatrol(us, w.x, w.y, UI.formation); marker('amove', w.x, w.y); if (c) { say('Patrouille : aller-retour jusqu’à nouvel ordre', 'good'); ordLog(ordWho(us) + ' : patrouille'); } }
  else if (UI.mode === 'drop') { const tr = us.filter(v => v.pax); if (!tr.length) say('Aucun transport sélectionné', 'bad'); else { manualFlags(tr); oqDrop(tr, w.x, w.y, UI.formation); marker('move', w.x, w.y); say('Transport : débarquement à l’arrivée', 'good'); ordLog(ordWho(tr) + ' : dépose à destination'); } }
  else return false;
  setMode(null); return true;
}
function contextOrder(w) {
  const sel = myUnits(); if (!sel.length) return;
  if (sel.every(u => u.kind === 'struct')) { for (const u of sel) if (u.queue) u.rally = { x: w.x, y: w.y }; marker('move', w.x, w.y); return; }
  const mob = sel.filter(u => u.kind !== 'struct' && !u.down), t = pickUnit(w.x, w.y, false);
  if (G.deploy && mob.length && depContext(w, mob)) return;   // phase de déploiement : on place, on n'ordonne pas (sauf « Ordres initiaux »)
  { let forced = false; for (const u of mob) if (G.time - (u.refT || -99) < 12 || stNow(u) === 'withdraw') { u.forceT = G.time + 25; u.st = null; if (u.sq) u.sq.holdT = 0; u.refT = -99; u.shock = 0; forced = true; } if (forced) say('Ordre impératif : ils y vont', 'bad'); }
  if (t && t.abandoned && !t.dead && (t.team === G.view || mob.some(u => u.kind === 'inf'))) {   // véhicule abandonné, ami ou ennemi : on y envoie de quoi le remettre en service
    const foot0 = mob.filter(u => u.kind === 'inf'); if (!foot0.length) { say('Il faut de l’infanterie pour reprendre un véhicule abandonné', 'bad'); return; }
    const need = crewNeed(t) - (t.capTeam === G.view ? t.crewIn : 0);
    foot0.sort((a, b) => (b.type === 'crewman') - (a.type === 'crewman') || dist(a.x, a.y, t.x, t.y) - dist(b.x, b.y, t.x, t.y));
    for (const u of foot0.slice(0, need)) { orderBoard(u, t); u.manualT = G.time + 10; if (u.sq) u.sq.adv = null; }
    marker('move', t.x, t.y); Sfx.play('click', 0.5); say(Math.min(need, foot0.length) + ' soldat(s) vont reprendre : ' + t.def.name + (foot0.length < need ? ' — il en faut ' + need : ''), 'good'); return;
  }
  if (t && t.team !== G.view) {
    for (const u of mob) { if (u.def.weapons.length || u.def.kamikaze) orderAttack(u, t); else orderMove(u, t.x, t.y); u.manualT = G.time + 6; if (u.sq) u.sq.adv = null; }
    marker('attack', t.x, t.y); Sfx.play('click', 0.5); return;
  }
  const foot = mob.filter(u => u.kind === 'inf');
  if (t && t.team === G.view && (t.pax || t.def.shield) && !t.dead && foot.some(u => u !== t)) {   // embarquer ; ceux qui n'ont pas de place suivent derrière le blindé
    let free = t.pax ? t.def.carry - livePax(t).length : 0; const rest = [], n0 = free; let esc = 0;
    for (const u of mob) { if (u === t) continue; if (u.kind === 'inf' && free > 0) { orderBoard(u, t); u.manualT = G.time + 8; if (u.sq) u.sq.adv = null; free--; } else rest.push(u); }
    if (t.def.shield) { const walk = rest.filter(u => u.kind === 'inf'); walk.forEach(u => { orderEscort(u, t, esc++); u.manualT = G.time + 8; if (u.sq) u.sq.adv = null; }); const oth = rest.filter(u => u.kind !== 'inf'); if (oth.length) groupMove(oth, t.x - Math.cos(t.ang) * 90, t.y - Math.sin(t.ang) * 90, 'move'); }
    else if (rest.length) groupMove(rest, t.x - Math.cos(t.ang) * 60, t.y - Math.sin(t.ang) * 60, 'move');
    marker('move', t.x, t.y); Sfx.play('click', 0.5);
    if (esc) say((n0 - free ? (n0 - free) + ' à bord, ' : '') + esc + ' à pied derrière le blindé'); else if (rest.some(u => u.kind === 'inf')) say('Véhicule complet : ' + t.def.carry + ' places'); return;
  }
  const ob = !t && foot.length ? pickBuilding(w.x, w.y) : null;
  if (ob) {   // occuper un bâtiment
    const g = liveGarrison(ob);
    if (g.length && g[0].team !== G.view) { groupMove(mob, w.x, w.y + 40, 'amove'); say('Bâtiment tenu par l’ennemi', 'bad'); return; }
    let free = bCap(ob) - g.length; const rest = [];
    for (const u of mob) { if (u.kind === 'inf' && free > 0 && u.inB !== ob) { orderEnter(u, ob); u.manualT = G.time + 8; if (u.sq) u.sq.adv = null; free--; } else if (u.inB !== ob) rest.push(u); }
    const dr = doorOf(ob); if (rest.length) groupMove(rest, dr.x, dr.y + 34, 'move');
    marker('move', dr.x, dr.y); Sfx.play('click', 0.5); return;
  }
  if (t && t.type === 'site') {
    const eng = mob.filter(u => u.def.engineer); if (eng.length) { for (const u of eng) orderBuild(u, t); marker('move', t.x, t.y); return; }
  }
  if (t && t.down) { const med = mob.filter(u => u.def.medic); if (med.length) { for (const u of med) { u.order = null; u.healT = t; t.medicId = u.id; u.healRep = 0; u.manualT = -9; } marker('move', t.x, t.y); return; } }
  if (queueOn() && mob.length) { const c = oqAdd(mob, { x: w.x, y: w.y, type: 'move' }, { f: UI.formation }); marker('move', w.x, w.y); Sfx.play('click', 0.5); if (c) { ordLog(ordWho(mob) + ' : étape ' + c.pts.length + ' ajoutée à la file'); say('Étape ' + c.pts.length + ' ajoutée à la file d’ordres'); } return; }
  groupMove(mob, w.x, w.y, 'move');
}
function tryPlace(w, keep) {
  const type = UI.placeType, d = UNITS[type], eng = myUnits().filter(u => u.def.engineer && !u.down && (!u.def.digger || type === 'plank'));
  if (!eng.length) { setMode(null); return; }
  if (G.teams[G.view].supply < d.cost) { say('Ravitaillement insuffisant', 'bad'); return; }
  const s = placeSite(type, G.view, w.x, w.y, UI.rot); if (!s) { say('Emplacement impossible', 'bad'); return; }
  for (const u of eng) { if (!keep || !u.order || u.order.type !== 'build') { orderBuild(u, s); u.manualT = G.time + 4; } }
  Sfx.play('click', 0.6); if (!keep) setMode(null);
}
function selectUnits(list, add, raw) {
  if (!raw) { const s = new Set(list); for (const u of list) if (u.sq && u.team === G.view) for (const m of u.sq.members) if (!m.dead && !m.down) s.add(m); list = [...s]; }   // un membre = toute l'escouade
  if (list.length && UI.isTouch && document.body.classList.contains('nopanel')) { document.body.classList.remove('nopanel'); const pb = document.querySelector('#tbar [data-t=pan]'); if (pb) pb.classList.add('on'); }   // nouvelle sélection : le panneau revient
  if (add) { const s = new Set(G.sel); for (const u of list) s.add(u); G.sel = [...s]; } else G.sel = list; UI.sig = ''; }

// Barre d'escouades (écran tactile) : chaque escouade, le QG, les blindés et l'aérien à portée de pouce
function railGroups() {
  const out = [], hq = teamHQ(G.view), mine = u => u.team === G.view && !u.dead && !u.down && !u.inTent && !u.def.strike && !u.def.mine && u.type !== 'site';
  if (G.alert && G.time - G.alert.t < 12) out.push({ k: 'alert', n: '⚠ Alerte', us: [], alert: true });
  if (hq) out.push({ k: 'hq', n: 'QG', us: [hq], raw: true });
  for (const q of G.squads) { if (q.team !== G.view) continue; const us = q.members.filter(m => !m.dead && !m.down); if (us.length) out.push({ k: 'q' + G.squads.indexOf(q), n: q.name.slice(0, 7), us, q }); }
  const veh = G.units.filter(u => mine(u) && u.kind === 'veh' && !u.haul && u.type !== 'lorry'), air = G.units.filter(u => mine(u) && u.kind === 'air'), solo = G.units.filter(u => mine(u) && u.kind === 'inf' && !u.sq && !u.inV);
  if (solo.length) out.push({ k: 'solo', n: 'Isolés', us: solo, raw: true });
  if (veh.length) out.push({ k: 'veh', n: 'Blindés', us: veh, raw: true });
  if (air.length) out.push({ k: 'air', n: 'Aérien', us: air, raw: true });
  return out;
}
function updateRail() {
  const el = $('rail'); if (!UI.isTouch || G.observer || !G.teams.length) { if (el.innerHTML) el.innerHTML = ''; return; }
  const gs = UI.railG = railGroups(), sel = new Set(G.sel); let h = '';
  for (const g of gs) {
    if (g.alert) { h += `<button class="rc fire" data-r="alert"><b>${g.n}</b><i>y aller</i></button>`; continue; }
    let hp = 0, mx = 0, fire = false, pin = false; for (const u of g.us) { hp += u.hp; mx += u.def.hp; if (G.time - (u.fireT || -9) < 2.5 || (u.target && G.time - (u.shotT || -9) < 2.5)) fire = true; if (u.pinned) pin = true; }
    const lost = g.q ? (g.q.members.length - g.us.length) : 0, on = g.us.every(u => sel.has(u)) && g.us.length > 0 && sel.size <= g.us.length + 2, r = mx ? hp / mx : 1;
    h += `<button class="rc${on ? ' on' : ''}${pin ? ' pin' : fire ? ' fire' : ''}" data-r="${g.k}"><b>${g.n}</b><i>${g.k === 'hq' ? (g.us[0].queue.length ? '⚙ ' + g.us[0].queue.length : '+') : g.us.length + (lost ? '<s>−' + lost + '</s>' : '')}</i><em style="width:${Math.round(r * 100)}%;background:${r > 0.6 ? '#7dff8a' : r > 0.3 ? '#f0c23a' : '#ff6a5a'}"></em></button>`;
  }
  if (h !== UI.railH) { UI.railH = h; el.innerHTML = h; }
}
function railTap(k) {
  if (k === 'alert') { if (G.alert) { G.cam.x = G.alert.x; G.cam.y = G.alert.y; } return; }
  const g = (UI.railG || railGroups()).find(g => g.k === k); if (!g || !g.us.length) return;
  const same = g.us.every(u => G.sel.includes(u)) && G.sel.length === g.us.length;
  if (same) { let x = 0, y = 0; for (const u of g.us) { x += u.x; y += u.y; } G.cam.x = x / g.us.length; G.cam.y = y / g.us.length; }   // second toucher : la caméra y va
  else { setMode(null); selectUnits(g.us.slice(), false, true); }
  Sfx.play('click', 0.4); UI.railH = '';
}
function finishRd() {   // fin d'un ordre orienté (clic droit maintenu, ou appui long au doigt)
  const r = UI.rd; UI.rd = null; R.preview = null; if (!r) return;
  if (r.ang === null) contextOrder(r.w); else { for (const u of myUnits()) if (G.time - (u.refT || -99) < 12 || stNow(u) === 'withdraw') { u.forceT = G.time + 25; u.st = null; if (u.sq) u.sq.holdT = 0; } groupMove(myUnits(), r.w.x, r.w.y, 'move', r.ang); }
}
function boxSelect(b, add, raw) {
  const a = toWorld(b.x0, b.y0), c = toWorld(b.x1, b.y1); let list = [];
  for (const u of G.units) if (!u.dead && !u.inTent && !u.inV && u.team === G.view && !u.def.strike && !u.def.mine && u.type !== 'site' && u.x >= a.x && u.x <= c.x && u.y >= a.y && u.y <= c.y) list.push(u);
  if (list.some(u => u.kind !== 'struct')) list = list.filter(u => u.kind !== 'struct' && !u.down);
  if (list.length || !add) selectUnits(list, add, raw);
}
// Écran tactile : un doigt déplace la carte, un toucher sélectionne ou ordonne, deux doigts zooment, un appui long oriente
function initTouch() {
  const cv = R.cv, T = { one: null, pinch: null };
  const stamp = () => { UI.touchT = performance.now(); }; document.addEventListener('touchstart', stamp, { passive: true, capture: true }); document.addEventListener('touchend', stamp, { passive: true, capture: true });
  const setTouch = () => { if (!UI.isTouch) { UI.isTouch = true; document.body.classList.add('touch'); UI.sig = ''; } };
  if (window.matchMedia && matchMedia('(pointer: coarse)').matches) setTouch();
  const pinchOf = e => { const a = e.touches[0], b = e.touches[1]; return { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1, x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 }; };
  const cancel = () => { const o = T.one; if (o) clearTimeout(o.timer); T.one = null; UI.rd = null; R.preview = null; R.box = null; if (UI.stroke) { UI.stroke = null; R.trench = null; } };
  const hasMob = () => myUnits().some(u => u.kind !== 'struct' && !u.down);
  function tap(w) {
    if (G.over) return;
    if (UI.mode === 'secure') { secureSel(w); setMode(null); return; }
    if (modeClick(w)) return;
    if (UI.mode) return;
    const u = pickUnit(w.x, w.y, true), now = performance.now();
    if (u && (u.team === G.view || G.observer)) {
      if (now - UI.lastClick < 380 && UI.lastType === u.type && !G.observer) { const a = toWorld(0, 0), c = toWorld(R.w, R.h); selectUnits(G.units.filter(v => !v.dead && !v.down && v.team === G.view && v.type === u.type && v.x >= a.x && v.x <= c.x && v.y >= a.y && v.y <= c.y), false, true); }
      else if (UI.addSel && !G.observer && u.team === G.view) { if (G.sel.includes(u)) selectUnits(G.sel.filter(m => m !== u), false, true); else selectUnits([u], true); }
      else selectUnits([u]);
    } else if (hasMob() && !UI.addSel) { contextOrder(w); if (navigator.vibrate) navigator.vibrate(8); }
    else if (u) selectUnits([u]);
    else { const ob = pickBuilding(w.x, w.y), g = ob ? liveGarrison(ob).filter(m => m.team === G.view) : []; selectUnits(g.length ? g.slice() : [], false, true); }
    UI.lastClick = now; UI.lastType = u ? u.type : null;
  }
  // Début d'un toucher. Sert aussi quand un doigt « réapparaît » ailleurs sans que l'on ait vu le précédent se lever.
  const begin = (t, ts) => {
    const w = toWorld(t.clientX, t.clientY), o = T.one = { x0: t.clientX, y0: t.clientY, x: t.clientX, y: t.clientY, w, moved: false, kind: 'pan', ts };
    if (G.over) return;
    if (UI.mode === 'trench') { o.kind = 'stroke'; UI.stroke = { cells: [] }; strokeAdd(w); }
    else if (UI.mode === 'place' || UI.mode === 'strike') { o.kind = 'aim'; UI.mouse.x = o.x; UI.mouse.y = o.y; }
    else if (UI.boxSel) o.kind = 'box';
    else if (!UI.mode && !G.observer && myUnits().length) o.timer = setTimeout(() => {
      if (T.one !== o || o.moved) return; if (navigator.vibrate) navigator.vibrate(12);
      if (hasMob() && !pickUnit(w.x, w.y, false) && !pickBuilding(w.x, w.y)) { o.kind = 'face'; UI.rd = { w, x0: o.x0, y0: o.y0, ang: null }; R.preview = previewSlots(myUnits(), w.x, w.y, null); }
      else o.kind = 'ctx';
    }, 380);
  };
  cv.addEventListener('touchstart', e => {
    e.preventDefault(); setTouch(); Sfx.init(); if (!G.teams.length) return;
    if (e.touches.length >= 2) { cancel(); T.pinch = pinchOf(e); return; }
    cancel(); begin(e.touches[0], e.timeStamp);
  }, { passive: false });
  cv.addEventListener('touchmove', e => {
    e.preventDefault(); if (!G.teams.length) return; const c = G.cam;
    if (T.pinch && e.touches.length >= 2) {
      const p = pinchOf(e), q = T.pinch; c.x -= (p.x - q.x) / c.z; c.y -= (p.y - q.y) / c.z;
      const before = toWorld(p.x, p.y); c.z = clamp(c.z * p.d / q.d, 0.45, 2.2); const after = toWorld(p.x, p.y); c.x += before.x - after.x; c.y += before.y - after.y; T.pinch = p; return;
    }
    let o = T.one; const t = e.touches[0]; if (!t) return;
    // Un saut de plus de 120 px après un quart de seconde sans nouvelle n'est pas un glissement : la fin du toucher précédent s'est perdue
    // (navigateur saturé). On repart d'un toucher neuf à cet endroit au lieu de faire bondir la caméra ou de valider un ordre.
    if (!o || (e.timeStamp - o.ts > 250 && Math.hypot(t.clientX - o.x, t.clientY - o.y) > 120)) { cancel(); begin(t, e.timeStamp); return; }
    o.ts = e.timeStamp;
    if (!o.moved && Math.hypot(t.clientX - o.x0, t.clientY - o.y0) > 10) { o.moved = true; if (o.kind === 'pan') clearTimeout(o.timer); }
    if (o.kind === 'pan') { if (o.moved) { c.x -= (t.clientX - o.x) / c.z; c.y -= (t.clientY - o.y) / c.z; } }
    else if (o.kind === 'stroke') strokeAdd(toWorld(t.clientX, t.clientY));
    else if (o.kind === 'aim') { UI.mouse.x = t.clientX; UI.mouse.y = t.clientY - 46; }   // décalé au-dessus du doigt pour rester visible
    else if (o.kind === 'box') { if (o.moved) R.box = { x0: Math.min(o.x0, t.clientX), y0: Math.min(o.y0, t.clientY), x1: Math.max(o.x0, t.clientX), y1: Math.max(o.y0, t.clientY) }; }
    else if (o.kind === 'face' && UI.rd) { const r = UI.rd, w2 = toWorld(t.clientX, t.clientY); r.ang = Math.hypot(t.clientX - r.x0, t.clientY - r.y0) > 22 ? Math.atan2(w2.y - r.w.y, w2.x - r.w.x) : null; R.preview = previewSlots(myUnits(), r.w.x, r.w.y, r.ang); if (R.preview) R.preview.turn = r.ang !== null; }
    o.x = t.clientX; o.y = t.clientY;
  }, { passive: false });
  const end = e => {
    e.preventDefault();
    if (e.touches.length) { if (T.pinch) { T.pinch = null; T.one = null; } return; }   // un doigt reste après un pincement : on attend qu'il se lève
    T.pinch = null; const o = T.one; T.one = null; if (!o) return; clearTimeout(o.timer);
    if (o.kind === 'stroke') { if (UI.stroke) strokeEnd(false); }
    else if (o.kind === 'box') { const b = R.box; R.box = null; if (b) { boxSelect(b, false, false); UI.boxSel = false; } }
    else if (o.kind === 'face') finishRd();
    else if (o.kind === 'ctx') contextOrder(o.w);
    else if (o.kind === 'pan' && !o.moved) tap(o.w);
  };
  cv.addEventListener('touchend', end, { passive: false });
  cv.addEventListener('touchcancel', e => { cancel(); T.pinch = null; }, { passive: false });
  document.addEventListener('gesturestart', e => e.preventDefault());
  const mini = R.mini, mt = e => { e.preventDefault(); setTouch(); if (G.teams.length && e.touches[0]) miniGo(e.touches[0]); };
  mini.addEventListener('touchstart', mt, { passive: false }); mini.addEventListener('touchmove', mt, { passive: false });
  $('rail').addEventListener('click', e => { const b = e.target.closest('[data-r]'); if (b) railTap(b.dataset.r); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && UI.isTouch && G.teams.length && !G.over && !G.paused && !G.observer) togglePause(); });   // appel, changement d'appli : la partie attend
  $('tbar').addEventListener('click', e => {
    const b = e.target.closest('[data-t]'); if (!b || !G.teams.length) return; const a = b.dataset.t;
    if (a === 'box') { const v = !UI.boxSel; setMode(null); UI.boxSel = v; }
    else if (a === 'add') { UI.addSel = !UI.addSel; b.classList.toggle('on', UI.addSel); say(UI.addSel ? 'Sélection multiple : chaque toucher ajoute ou retire une unité' : 'Sélection multiple désactivée'); }
    else if (a === 'army') { if (!G.observer) boxSelect({ x0: 0, y0: 0, x1: R.w, y1: R.h }, false, false); }
    else if (a === 'none') { if (UI.mode || UI.boxSel) { setMode(null); UI.boxSel = false; } else selectUnits([]); }
    else if (a === 'rot') UI.rot = !UI.rot;
    else if (a === 'pan') b.classList.toggle('on', !document.body.classList.toggle('nopanel'));
    else if (a === 'ok') { const w = toWorld(UI.mouse.x, UI.mouse.y); if (UI.mode === 'place') tryPlace(w, false); else if (UI.mode === 'strike') { if (!callStrike(G.view, w.x, w.y, UI.strikeKind)) say('Frappe indisponible', 'bad'); setMode(null); } }
    else if (a === 'zin' || a === 'zout') G.cam.z = clamp(G.cam.z * (a === 'zin' ? 1.25 : 0.8), 0.45, 2.2);
  });
}
function initInput() {
  const cv = R.cv;
  if (navigator.keyboard && navigator.keyboard.getLayoutMap) navigator.keyboard.getLayoutMap().then(m => { for (const k in UI.keyLabel) { const v = m.get(k); if (v) UI.keyLabel[k] = v.toUpperCase(); } labelKeys(); }).catch(() => { });
  else if (!/^fr/i.test(navigator.language || 'fr')) { UI.keyLabel = { KeyQ: 'Q', KeyW: 'W', KeyA: 'A', KeyS: 'S', KeyD: 'D' }; }
  labelKeys();
  cv.addEventListener('contextmenu', e => e.preventDefault());
  cv.addEventListener('mousedown', e => {
    Sfx.init(); const w = toWorld(e.clientX, e.clientY); if (G.over || !G.teams.length) return;
    if (e.button === 0) {
      if (UI.mode === 'place') tryPlace(w, e.shiftKey);
      else if (UI.mode === 'trench') { UI.stroke = { cells: [] }; strokeAdd(w); }
      else if (UI.mode === 'secure') { secureSel(w); setMode(null); }
      else if (modeClick(w)) { }
      else if (UI.mode === 'strike') { if (!callStrike(G.view, w.x, w.y, UI.strikeKind)) say('Frappe indisponible', 'bad'); setMode(null); }
      else UI.drag = { x0: e.clientX, y0: e.clientY, moved: false };
    } else if (e.button === 2) { if (UI.mode) setMode(null); else if (myUnits().some(u => u.kind !== 'struct' && !u.down) && !pickUnit(w.x, w.y, false) && !pickBuilding(w.x, w.y)) { UI.rd = { w, x0: e.clientX, y0: e.clientY, ang: null }; R.preview = previewSlots(myUnits(), w.x, w.y, null); } else contextOrder(w); }
    else if (e.button === 1) { UI.pan = { x: e.clientX, y: e.clientY }; e.preventDefault(); }
  });
  window.addEventListener('mousemove', e => {
    if (performance.now() - (UI.touchT || -1e9) < 900) return;   // souris simulée par le navigateur après un toucher : on l'ignore
    const m = UI.mouse; m.x = e.clientX; m.y = e.clientY; m.in = true;
    if (UI.pan) { G.cam.x -= (e.clientX - UI.pan.x) / G.cam.z; G.cam.y -= (e.clientY - UI.pan.y) / G.cam.z; UI.pan = { x: e.clientX, y: e.clientY }; }
    if (UI.stroke) strokeAdd(toWorld(e.clientX, e.clientY));
    const d = UI.drag; if (d) { if (Math.hypot(e.clientX - d.x0, e.clientY - d.y0) > 5) d.moved = true; if (d.moved) R.box = { x0: Math.min(d.x0, e.clientX), y0: Math.min(d.y0, e.clientY), x1: Math.max(d.x0, e.clientX), y1: Math.max(d.y0, e.clientY) }; }
    if (UI.miniDrag) miniGo(e);
    if (UI.rd) { const r = UI.rd, w2 = toWorld(e.clientX, e.clientY); r.ang = Math.hypot(e.clientX - r.x0, e.clientY - r.y0) > 18 ? Math.atan2(w2.y - r.w.y, w2.x - r.w.x) : null; R.preview = previewSlots(myUnits(), r.w.x, r.w.y, r.ang); if (R.preview) R.preview.turn = r.ang !== null; }
    if (G.cam && G.teams.length) UI.hoverW = toWorld(e.clientX, e.clientY);
  });
  document.addEventListener('mouseleave', () => { UI.mouse.in = false; });
  window.addEventListener('blur', () => { UI.keys = {}; UI.mouse.in = false; });
  window.addEventListener('mouseup', e => {
    if (e.button === 1) UI.pan = null; UI.miniDrag = false;
    if (e.button === 2 && UI.rd) { finishRd(); return; }
    if (e.button === 0 && UI.stroke) { strokeEnd(e.shiftKey); return; }
    const d = UI.drag; if (e.button !== 0 || !d) return; UI.drag = null; const b = R.box; R.box = null;
    if (d.moved && b) {
      boxSelect(b, e.shiftKey, e.altKey);
    } else {
      const w = toWorld(e.clientX, e.clientY), u = pickUnit(w.x, w.y, true), now = performance.now();
      if (u && u.team === G.view && now - UI.lastClick < 320 && UI.lastType === u.type) {
        const a = toWorld(0, 0), c = toWorld(R.w, R.h); selectUnits(G.units.filter(v => !v.dead && !v.down && v.team === G.view && v.type === u.type && v.x >= a.x && v.x <= c.x && v.y >= a.y && v.y <= c.y), e.shiftKey, true);
      } else if (u) selectUnits([u], e.shiftKey && u.team === G.view, e.altKey);
      else { const ob = pickBuilding(w.x, w.y), g = ob ? liveGarrison(ob).filter(m => m.team === G.view) : []; if (g.length) selectUnits(g.slice(), e.shiftKey, true); else if (!e.shiftKey) selectUnits([]); }   // clic sur un bâtiment : ses occupants
      UI.lastClick = now; UI.lastType = u ? u.type : null;
    }
  });
  cv.addEventListener('wheel', e => {
    e.preventDefault(); const c = G.cam, before = toWorld(e.clientX, e.clientY);
    c.z = clamp(c.z * (e.deltaY < 0 ? 1.12 : 1 / 1.12), 0.45, 2.2);
    const after = toWorld(e.clientX, e.clientY); c.x += before.x - after.x; c.y += before.y - after.y;
  }, { passive: false });
  window.addEventListener('keydown', e => {
    if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
    UI.keys[e.code] = true; Sfx.init();
    if (KeyMap.waiting) { e.preventDefault(); keyMapSet(e.code); return; }
    const code = keyMapCode(e.code);
    if (!G.teams.length) return;
    if (code === 'Escape') { if (!$('help').classList.contains('hidden')) toggleHelp(false); else if (UI.mode) setMode(null); else selectUnits([]); }
    else if (code === 'KeyP') togglePause();
    else if (code === 'F2') { e.preventDefault(); toggleCheat(); }
    else if (code === 'F5') { e.preventDefault(); saveNow(); }
    else if (code === 'F9') { e.preventDefault(); const i = Save.latest(); if (i) resumeGame(Save.read(i.slot)); else say('Aucune sauvegarde', 'bad'); }
    else if (code === 'Backspace') { if (G.alert) { G.cam.x = G.alert.x; G.cam.y = G.alert.y; } }
    else if (code === 'KeyQ') { if (myUnits().some(u => u.kind !== 'struct')) setMode('amove'); }
    else if (code === 'KeyX') { oqClear(myUnits()); coordLeave(myUnits()); for (const u of myUnits()) { orderStop(u); u.manualT = G.time + 4; if (u.sq) u.sq.adv = null; } }
    else if (code === 'Tab') { e.preventDefault(); const q = selTeamSquad(); if (q) { const all = q.members.filter(m => !m.dead && !m.down), cur = G.sel.length >= all.length ? 0 : (G.sel[0] && G.sel[0].ft) || 0; selectTeam(q, cur === 0 ? 1 : cur === 1 ? 2 : 0); } }
    else if (code === 'KeyK') cmdPanelToggle();
    else if (code === 'KeyE') doAct('cover');
    else if (code === 'KeyY') { if (myUnits().some(m => m.kind !== 'struct')) setMode('support'); }
    else if (code === 'KeyT') { if (myUnits().some(u => u.kind !== 'struct')) setMode('patrol'); }
    else if (code === 'KeyJ') doAct('regroup');
    else if (code === 'KeyH') { const s = myUnits(); if (s.length) { let x = 0, y = 0; for (const m of s) { x += m.x; y += m.y; } G.cam.x = x / s.length; G.cam.y = y / s.length; } }
    else if (code === 'KeyF') startStrike(e.shiftKey ? 'cas' : 'bomb');
    else if (code === 'KeyG') formSquad();
    else if (code === 'KeyU') getOut();
    else if (code === 'KeyB') bridgeSel();
    else if (code === 'KeyV') { if (myUnits().some(u => u.kind !== 'struct')) setMode('secure'); }
    else if (code === 'KeyC') { const k = Object.keys(FORMATIONS), q = selSquads()[0]; setFormation(k[(k.indexOf(q ? q.formation : UI.formation) + 1) % k.length]); }
    else if (code === 'KeyR') { if (UI.mode === 'place') UI.rot = !UI.rot; }
    else if (code === 'Space') { const h = teamHQ(G.view); if (h) { G.cam.x = h.x + G.teams[G.view].dir * 200; G.cam.y = h.y; } e.preventDefault(); }
    else if (/^Digit[1-9]$/.test(code)) {
      const n = code.slice(5);
      if (e.ctrlKey || e.metaKey) { G.groups[n] = myUnits().slice(); e.preventDefault(); say('Groupe ' + n + ' créé'); }
      else if (G.groups[n]) { const g = G.groups[n] = G.groups[n].filter(u => !u.dead); if (g.length) { if (G.sel.length === g.length && g.every(u => G.sel.includes(u))) { let x = 0, y = 0; for (const u of g) { x += u.x; y += u.y; } G.cam.x = x / g.length; G.cam.y = y / g.length; } selectUnits(g.slice(), false, true); } }
    }
    if (code.startsWith('Arrow')) e.preventDefault();
  });
  window.addEventListener('keyup', e => { UI.keys[e.code] = false; });
  initTouch(); initCheat();
  // mini-carte
  const mini = R.mini;
  const miniPos = e => { const r = mini.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * WORLD_W, y: (e.clientY - r.top) / r.height * WORLD_H }; };
  window.miniGo = e => { const p = miniPos(e); G.cam.x = p.x; G.cam.y = p.y; };
  mini.addEventListener('mousedown', e => { if (e.button === 0) { UI.miniDrag = true; miniGo(e); } else if (e.button === 2) { const p = miniPos(e); groupMove(myUnits(), p.x, p.y, 'move'); } });
  mini.addEventListener('contextmenu', e => e.preventDefault());
  // boutons
  $('b-pause').onclick = togglePause; $('b-help').onclick = () => toggleHelp(true); $('b-help-close').onclick = () => toggleHelp(false);
  $('b-snd').onclick = () => { Sfx.init(); Sfx.muted = !Sfx.muted; $('b-snd').textContent = 'Son : ' + (Sfx.muted ? 'non' : 'oui'); };
  $('b-strike').onclick = () => startStrike('bomb'); $('b-cas').onclick = () => startStrike('cas');
  $('cmds').addEventListener('click', e => { const f = e.target.closest('[data-fold]'); if (f) { UiPref.toggle(f.dataset.fold); return; } const b = e.target.closest('[data-act]'); if (b) doAct(b.dataset.act, e.shiftKey); });
  UiPref.load(); window.addEventListener('resize', () => { UiPref.apply(); UiPref.placeAll(); }); for (const id of ['cmdp', 'logp']) { const el = document.getElementById(id); if (el) { UiPref.drag(el); UiPref.place(el); } }
  // survol d'un bouton de formation : aperçu des places autour de l'escouade, sans rien ordonner
  $('cmds').addEventListener('mouseover', e => { if (UI.isTouch) return; const b = e.target.closest('[data-act^="form:"]'); UI.hoverForm = b ? b.dataset.act.split(':')[1] : null; });
  $('cmds').addEventListener('mouseleave', () => { UI.hoverForm = null; });
  $('sel-info').addEventListener('click', e => { const b = e.target.closest('[data-type]'); if (b) selectUnits(G.sel.filter(u => u.type === b.dataset.type), false, true); });
  document.addEventListener('mouseover', e => {
    const b = e.target.closest && e.target.closest('[data-tip]'), tip = $('tip');
    if (!b) { tip.classList.add('hidden'); return; }
    const [t, s, c] = b.dataset.tip.split('|'); tip.innerHTML = '<b>' + t + (c ? ' — ' + c : '') + '</b><span>' + (s || '') + '</span>'; tip.classList.remove('hidden');
    const r = b.getBoundingClientRect(), tw = tip.offsetWidth, th = tip.offsetHeight;
    tip.style.left = clamp(r.left + r.width / 2 - tw / 2, 6, window.innerWidth - tw - 6) + 'px';
    tip.style.top = (r.top > th + 14 ? r.top - th - 8 : r.bottom + 8) + 'px';
    if (UI.isTouch) { clearTimeout(UI.tipT); UI.tipT = setTimeout(() => tip.classList.add('hidden'), 2600); }   // au doigt, pas de « survol » qui se termine : la bulle s'efface seule
  });
}
function labelKeys() { const L = UI.keyLabel; $('k-amove').textContent = L.KeyQ; $('k-pan').textContent = L.KeyW + L.KeyA + L.KeyS + L.KeyD; UI.sig = ''; }
// ---------- Table de triche ----------
function toggleCheat(v) { const el = $('cheat'); el.classList.toggle('hidden', v === undefined ? !el.classList.contains('hidden') : !v); }
function initCheat() {
  const sel = $('ch-unit'), ks = Object.keys(UNITS).filter(k => { const d = UNITS[k]; return d.kind !== 'squad' && d.kind !== 'struct' && !d.strike && !d.mine && k !== 'site'; });
  sel.innerHTML = ['inf', 'veh', 'air'].map(kd => `<optgroup label="${{ inf: 'Infanterie', veh: 'Véhicules', air: 'Aérien' }[kd]}">` + ks.filter(k => UNITS[k].kind === kd).map(k => `<option value="${k}">${UNITS[k].name}</option>`).join('') + '</optgroup>').join('');
  $('cheat').addEventListener('click', e => {
    const b = e.target.closest('[data-c]'); if (!b || !G.teams.length) return; const a = b.dataset.c, C = G.cheat, T = G.teams[G.view], wasUsed = C.used; C.used = true;
    const tog = k => { C[k] = !C[k]; b.classList.toggle('on', C[k]); };
    if (a === 'supply') T.supply += 1000;
    else if (a === 'fast' || a === 'god' || a === 'ammo' || a === 'fuel' || a === 'strike' || a === 'freeze') tog(a);
    else if (a === 'fps') { UI.showFps = !UI.showFps; b.classList.toggle('on', UI.showFps); $('fps').classList.toggle('hidden', !UI.showFps); C.used = wasUsed; }
    else if (a === 'reveal') { G.reveal = !G.reveal; b.classList.toggle('on', G.reveal); }
    else if (a === 'heal') { for (const u of G.units) if (!u.dead && u.team === G.view) { u.hp = u.def.hp; u.sup = 0; u.immob = u.engine = u.gunOut = false; if (u.def.fuel) { u.fuel = u.def.fuel; u.dry = false; } if (u.down) revive(u); } }
    else if (a === 'spawn') {
      const type = sel.value, team = +$('ch-team').value, n = +$('ch-n').value, d = UNITS[type]; if (team >= G.teams.length) { say('Ce camp n’existe pas dans ce mode', 'bad'); return; }
      for (let i = 0; i < n; i++) { const x = G.cam.x + rand(-60, 60), y = G.cam.y + rand(-60, 60), f = d.kind === 'air' ? -1 : nearestFree(Math.floor(x / CELL), Math.floor(y / CELL), d.kind === 'veh'); const u = spawnUnit(type, team, f >= 0 ? cellX(f) : x, f >= 0 ? cellY(f) : y, d.kind === 'air' ? { home: { x, y } } : {}); if (d.uav) { u.needOp = true; if (!linkDrone(u)) { u.op = spawnUnit('droneop', team, x + 20, y + 20, {}); } } }
      say(n + ' × ' + d.name + ' (' + TEAM_NAMES[team].toLowerCase() + ')');
    }
    else if (a === 'kill') { for (const u of G.sel.slice()) if (!u.dead && !u.def.hq) killUnit(u); }
    else if (a === 'nuke') { const p = toWorld(0, 0), q = toWorld(R.w, R.h); for (const u of G.units.slice()) if (!u.dead && u.team !== G.view && !u.def.hq && u.x >= p.x && u.x <= q.x && u.y >= p.y && u.y <= q.y) killUnit(u); }
    else if (a === 'points') { for (const p of G.points) { p.owner = G.view; p.cap = G.view; p.prog = 1; } }
    else if (a === 'win' || a === 'lose') { const h = a === 'win' ? G.units.filter(u => u.def.hq && u.team !== G.view) : G.units.filter(u => u.def.hq && u.team === G.view); for (const u of h) killUnit(u); G.winT = 0; }
    else if (a === 'view') { G.view = (G.view + 1) % G.teams.length; selectUnits([]); b.textContent = 'Jouer le camp : ' + TEAM_NAMES[G.view].toLowerCase(); UI.sig = ''; R.miniT = 0; say('Vous commandez maintenant le camp ' + TEAM_NAMES[G.view].toLowerCase()); }
    else if (a === 'speed') { Main.speed = Main.speed >= 8 ? 1 : Main.speed * 2; b.textContent = 'Vitesse ×' + Main.speed; $('b-speed').textContent = 'Vitesse ×' + Main.speed; }
    else if (a === 'close') { C.used = C.used && true; toggleCheat(false); }
    UI.sig = '';
  });
  $('b-cheat').onclick = () => toggleCheat();
}
// Boutons de logistique : demande pour les unités à ravitailler, pilotage des missions pour un camion
function logButtons() {
  const us = myUnits(); if (!us.length) return ''; const T = G.teams[G.view], trucks = us.filter(u => u.def.supply), others = us.filter(u => !u.def.supply && u.kind !== 'air' && u.kind !== 'struct'); let c = '';
  if (others.length) { const asked = (T.logReq || []).some(r => others.includes(r.u) || (r.sq && others.some(u => u.sq === r.sq)));
    c += `<div class="cgrp"><span class="cl">Logistique</span>` + (asked ? `<button class="cmd txt on" data-act="resupply-x" data-tip="Annuler la demande|Le camion en route est libéré.">Annuler ravit.</button>` : `<button class="cmd txt" data-act="resupply" data-tip="Ravitailler|Carburant et munitions : le camion libre le plus proche vient, avant ses missions automatiques.">Ravitailler</button>`) + `</div>`; }
  if (trucks.length) { const auto = !trucks.some(u => u.logAuto === false), job = trucks.some(u => u.job);
    c += `<div class="cgrp"><span class="cl">Missions</span><button class="cmd txt${auto ? ' on' : ''}" data-act="log-auto" data-tip="Missions automatiques|Activé : le camion va de lui-même vers les unités en panne ou à court de munitions. Coupé : il ne bouge que sur demande.">Auto</button>` + (job ? `<button class="cmd txt" data-act="log-cancel" data-tip="Annuler la mission|Le camion s’arrête et ne reprend pas de mission automatique pendant 25 secondes.">Annuler</button>` : '') + `</div>`; }
  return c;
}
function logText(u) {
  const j = u.job, w = u.logWait ? ' · ' + u.logWait + ' en attente' : '', cargo = 'Cargaison ' + Math.round(100 * u.cargo / u.def.cargo) + ' %';
  if (u.returning) return cargo + ' — retour au QG pour recharger' + (j ? ', puis ' + logName(j) : '');
  if (!j) return cargo + (u.logAuto === false ? ' — missions automatiques coupées' : ' — en attente d’une unité à ravitailler');
  const st = u.jobSt === 'danger' ? 'mission suspendue, menace proche' : u.jobSt === 'serve' ? 'ravitaille' : 'en route vers';
  return cargo + ' — ' + st + ' ' + logName(j) + ' (' + j.why + ')' + w;
}
function togglePause() { if (G.over) return; G.paused = !G.paused; $('b-pause').textContent = G.paused ? 'Reprendre' : 'Pause'; }
function toggleHelp(on) { $('help').classList.toggle('hidden', !on); G.paused = on; $('b-pause').textContent = on ? 'Reprendre' : 'Pause'; }
function startStrike(kind) { if (G.observer) return; const S = STRIKES[kind] || STRIKES.bomb; UI.strikeKind = S === STRIKES.cas ? 'cas' : 'bomb'; const T = G.teams[G.view]; if (!T.hasCommand) { say('Frappe aérienne : il faut un camion radar ou un radar fixe', 'bad'); return; } if (T.strikeT > 0) { say('Frappe disponible dans ' + Math.ceil(T.strikeT) + ' s', 'bad'); return; } if (T.supply < S.cost) { say('Ravitaillement insuffisant (' + S.cost + ')', 'bad'); return; } setMode('strike'); }
function doAct(act, shift) {
  const [a, type] = act.split(':'); Sfx.init(); if (G.observer) return;   // IA contre IA : on regarde
  if (a === 'tab') { UI.trainTab = type; UI.sig = ''; return; }
  if (a === 'train') {
    const b = prodPick(type); if (!b) { say('Aucun bâtiment sélectionné ne produit cette unité', 'bad'); return; } const n = shift ? 5 : 1; let ok = false;
    for (let i = 0; i < n; i++) if (queueUnit(b, type)) ok = true;
    if (!ok) { const T = G.teams[G.view], d = UNITS[type]; say(T.supply < d.cost ? 'Ravitaillement insuffisant' : T.pop + d.pop > T.popCap ? 'Effectif maximum atteint — capturez des points' : 'File de production pleine', 'bad'); } else Sfx.play('click', 0.6);
    UI.sig = '';
  } else if (a === 'build') { if (G.custom && G.custom.rules.build === false) { say('Construction interdite par les règles de cette bataille', 'bad'); return; } if (type === 'trench') setMode('trench'); else setMode('place', type); }
  else if (a === 'secure') setMode('secure');
  else if (a === 'form') setFormation(type);
  else if (a === 'squad') formSquad();
  else if (a === 'disband') disbandSel();
  else if (a === 'out') getOut();
  else if (a === 'bridge') bridgeSel();
  else if (a === 'amove') setMode('amove');
  else if (a === 'cover') { const us = myUnits().filter(m => m.kind === 'inf'), r = takeCover(us); if (r.ok + r.none) { say(r.ok + ' à couvert' + (r.none ? ', ' + r.none + ' sans abri à portée : à plat ventre' : ''), r.none ? '' : 'good'); ordLog(ordWho(us) + ' : se mettre à couvert'); } }
  else if (a === 'uncover') { const n = leaveCover(myUnits()); say(n ? 'On quitte le couvert : ordre précédent repris' : 'Personne n’était à couvert sur ordre'); if (n) ordLog(ordWho(myUnits()) + ' : quitter le couvert'); UI.sig = ''; }
  else if (a === 'stance') { for (const m of myUnits()) if (m.kind === 'inf') m.stance = type; say('Posture : ' + { auto: 'automatique', stand: 'debout', crouch: 'accroupi', prone: 'couché' }[type]); UI.sig = ''; }
  else if (a === 'holdcover') { const us = myUnits().filter(m => m.kind === 'inf'), r = holdCover(us); say(r.ok + ' tiennent leur abri' + (r.none ? ', ' + r.none + ' sans abri : à plat ventre' : ''), 'good'); ordLog(ordWho(us) + ' : tenir l’abri'); UI.sig = ''; }
  else if (a === 'coverview') { UI.coverView = !UI.coverView; UI.sig = ''; }
  else if (a === 'watch') setMode('watch');
  else if (a === 'watch-x') { setWatch(myUnits(), null); say('Secteur de surveillance levé'); UI.sig = ''; }
  else if (a === 'convoy') setMode('convoy');
  else if (a === 'rescue') setMode('rescue');
  else if (a === 'xfer') setMode('xfer');
  else if (a === 'medevac') { const vs = myUnits().filter(m => m.kind === 'veh' && m.def.carry && !m.def.ambulance), on = !vs.some(m => m.medevac); let n = 0; for (const m of vs) if (medevacSet(m, on)) n++; say(on ? n + ' véhicule' + (n > 1 ? 's' : '') + ' à l’évacuation des blessés' : 'Évacuation arrêtée : les blessés à bord sont déposés, stabilisés', on ? 'good' : ''); UI.sig = ''; }
  else if (a === 'aidpost') { const am = myUnits().filter(m => m.def.ambulance), on = !am.some(m => m.aidPost); let n = 0; for (const m of am) if (aidPostSet(m, on)) n++; say(on ? n + ' poste' + (n > 1 ? 's' : '') + ' de secours avancé' + (n > 1 ? 's' : '') + ' en place' : 'Poste de secours levé : les blessés restent sur place, stabilisés', on ? 'good' : ''); UI.sig = ''; }
  else if (a === 'csync' || a === 'cbounds' || a === 'cback') setMode(a);
  else if (a === 'coord-x') { const ps = []; for (const m of myUnits()) { const p = coordOf(m); if (p && !ps.includes(p)) ps.push(p); } for (const p of ps) coordCancel(p); say(ps.length ? 'Coordination annulée : tout le monde s’arrête' : 'Aucune coordination en cours'); UI.sig = ''; }
  else if (a === 'support') setMode('support');
  else if (a === 'support-x') { supportClear(myUnits()); say('Fin du soutien : ordre précédent repris'); UI.sig = ''; }
  else if (a === 'patrol') setMode('patrol');
  else if (a === 'drop') setMode('drop');
  else if (a === 'queue') { UI.queueMode = !UI.queueMode; say(UI.queueMode ? 'File d’ordres : chaque ordre s’ajoute à la suite' : 'File d’ordres : désactivée'); UI.sig = ''; }
  else if (a === 'queue-x') { const us = myUnits(); oqClear(us); say('File d’ordres annulée (l’ordre en cours se termine)'); ordLog(ordWho(us) + ' : file annulée'); UI.sig = ''; }
  else if (a === 'regroup') { let n = 0; for (const q of selSquads()) if (squadRegroup(q)) n++; say(n ? 'Regroupement sur le chef d’escouade' : 'Sélectionnez une escouade entière', n ? 'good' : 'bad'); if (n) ordLog(selSquads().map(q => q.name).join(', ') + ' : regroupement'); }
  else if (a === 'merge') { const q = squadMerge(selSquads()); if (q) { say('Escouades fusionnées : ' + q.name + ' (' + q.members.length + ')', 'good'); ordLog(q.name + ' : fusion'); selectUnits(q.members.filter(m => !m.dead && !m.down), false, true); } UI.sig = ''; }
  else if (a === 'split' && !type) { UI.splitOpen = !UI.splitOpen; UI.sig = ''; }
  else if (a === 'split' && type) { const us = myUnits().filter(u => !u.down), q0 = type === 'pick' ? (us[0] && us[0].sq) : selSquads()[0], made = q0 && squadSplitDo(q0, type, us);
    if (made) { say('Escouade ' + q0.name + ' divisée : ' + made.map(n => n.name + ' (' + n.members.length + ')').join(', ') + ' · reste ' + q0.members.filter(m => !m.dead).length, 'good'); ordLog(q0.name + ' : division, création de ' + made.map(n => n.name).join(', ')); UI.splitOpen = false; }
    else say('Division impossible : chaque groupe doit garder au moins deux soldats', 'bad'); UI.sig = ''; }
  else if (a === 'split0') { const q0 = selSquads()[0], q = q0 && squadSplit(q0); if (q) { say('Escouade ' + q0.name + ' scindée : nouvelle escouade ' + q.name + ' (' + q.members.length + ')', 'good'); ordLog(q0.name + ' : division, création de ' + q.name); } else say('Il faut au moins quatre soldats pour scinder', 'bad'); UI.sig = ''; }
  else if (a === 'chief') { const m = myUnits()[0]; if (m && squadSetChief(m)) { say(m.def.name + ' désigné chef de l’escouade ' + m.sq.name, 'good'); ordLog(m.sq.name + ' : nouveau chef désigné'); } UI.sig = ''; }
  else if (a === 'gap') { const v = +type; for (const q of selSquads()) q.gap = v; UI.gap = v; setFormation(selSquads()[0] ? selSquads()[0].formation : UI.formation); }
  else if (a === 'retreat') { const hq = teamHQ(G.view), T = G.teams[G.view], us = myUnits().filter(u => u.kind !== 'struct'); if (hq && us.length) { for (const u of us) { u.forceT = G.time + 30; u.st = null; if (u.sq) { u.sq.adv = null; u.sq.secure = null; u.sq.holdT = 0; } } groupMove(us, hq.x + T.dir * 170, hq.y, 'move'); say('Repli vers le QG'); } }
  else if (a === 'holdfire') { const us = myUnits(), v = !us.some(u => u.holdFire); for (const u of us) { u.holdFire = v; if (v) u.target = null; } say(v ? 'Feu retenu : on ne tire que si l’on est touché' : 'Feu à volonté'); UI.sig = ''; }
  else if (a === 'rest') { const us = myUnits().filter(m => m.kind === 'inf'), v = !us.some(m => m.rest); for (const m of us) { if (v) orderStop(m); m.rest = v; } say(v ? 'Repos : on souffle sur place (un ordre ou un tir y met fin)' : 'Fin du repos'); UI.sig = ''; }
  else if (a === 'condview') { UI.condView = !UI.condView; UI.sig = ''; }
  else if (a === 'holdpos') { const us = myUnits(), v = !us.some(u => u.holdPos); for (const u of us) u.holdPos = v; say(v ? 'On tient la position' : 'Initiative rendue'); UI.sig = ''; }
  else if (a === 'reinforce') { const q = selSquads()[0]; if (q) { const n = reinforceSquad(q); say(n ? n + ' renfort(s) en route pour ' + q.name : 'Ravitaillement insuffisant ou QG perdu', n ? 'good' : 'bad'); UI.sig = ''; } }
  else if (a === 'resupply') { const us = myUnits(); if (!G.units.some(u => !u.dead && u.team === G.view && u.def.supply)) say('Aucun camion de ravitaillement', 'bad'); else { const n = logRequest(G.view, us); say(n ? 'Ravitaillement demandé (' + n + ') : le camion libre le plus proche s’en charge' : 'Rien à ravitailler : pleins faits', n ? 'good' : ''); } UI.sig = ''; }
  else if (a === 'resupply-x') { const n = logCancelRequest(G.view, myUnits()); say(n ? 'Demande de ravitaillement annulée' : 'Aucune demande en cours'); UI.sig = ''; }
  else if (a === 'log-cancel') { for (const u of myUnits()) if (u.def.supply && u.job) { logDrop(u, 25); u.path = null; u.want = null; u.order = null; } say('Mission annulée'); UI.sig = ''; }
  else if (a === 'log-auto') { const ts = myUnits().filter(u => u.def.supply), v = ts.some(u => u.logAuto === false); for (const u of ts) { u.logAuto = v; if (!v && u.job && !u.job.manual) { logDrop(u, 0); u.path = null; u.want = null; u.order = null; } } say(v ? 'Missions automatiques activées' : 'Missions automatiques coupées : le camion n’ira que sur demande'); UI.sig = ''; }
  else if (a === 'stop') { for (const u of myUnits()) { orderStop(u); if (u.sq) u.sq.adv = null; } }
  else if (a === 'team') { const q = selTeamSquad(); if (q) selectTeam(q, +type); }
  else if (a === 'strike') startStrike();
}

// ---------- HUD ----------
const MAN = '<svg viewBox="0 0 10 12" width="9" height="11"><circle cx="5" cy="3" r="2.6"/><path d="M0.6 12c0-4 1.8-5.6 4.4-5.6s4.4 1.6 4.4 5.6z"/></svg>';
// Carte de recrutement : coût, effectif, silhouettes de l'équipe, nom
function trainCard(t) {
  const d = UNITS[t], mem = d.members || [t], pics = [...new Set(mem)].slice(0, 3).map(m => `<img src="${icon(UNITS[m].sprite)}" alt="">`).join('');
  const men = d.kind === 'squad' ? mem.length : d.kind === 'inf' ? 1 : (d.crew || 0), seats = d.carry ? ` · ${d.carry} places` : '';
  return `<button class="cmd card${d.members ? ' sq' : ''}" data-act="train:${t}" data-cost="${d.cost}" data-tip="${d.name}|${d.desc || ''} Maj+clic : ×5.|${d.cost}"><span class="top"><b>${d.cost}</b>${men ? `<i>${men}${MAN}</i>` : ''}</span><span class="pics">${pics}</span><span class="nm">${d.short || d.name}${seats}</span></button>`;
}
const TRAIN_TABS = [['team', 'Équipes'], ['inf', 'Soldats'], ['veh', 'Véhicules'], ['air', 'Aériens']];
// Le bâtiment qui recevra la commande : parmi les producteurs sélectionnés capables, celui dont la file est la plus courte.
function prodPick(type) { let b = null; for (const u of myUnits()) if (u.queue && u.type !== 'site' && prodCan(u, type) && (!b || u.queue.length < b.queue.length)) b = u; return b; }
function trainPanel() {
  const bs = myUnits().filter(u => u.queue && u.type !== 'site'), ok = t => !denied(G.view, t) && bs.some(b => prodCan(b, t)), inTab = (t, k) => (k === 'team' ? UNITS[t].kind === 'squad' : UNITS[t].kind === k);
  const tabs = TRAIN_TABS.filter(([k]) => TRAIN_LIST.some(t => ok(t) && inTab(t, k))); if (!tabs.length) return '';
  const tab = tabs.some(([k]) => k === UI.trainTab) ? UI.trainTab : tabs[0][0], list = TRAIN_LIST.filter(t => ok(t) && inTab(t, tab));
  return `<div class="tabs">${tabs.map(([k, n]) => `<button class="cmd txt sm tab${k === tab ? ' on' : ''}" data-act="tab:${k}">${n}</button>`).join('')}</div><div class="cards">${list.map(trainCard).join('')}</div>`;
}
// Fiche d'un véhicule ou d'un aéronef sélectionné : jauges nommées, organes, sièges d'équipage, passagers.
function vehCard(u) {
  const d = u.def, lv = f => (f > 0.6 ? 'ok' : f > 0.3 ? 'mid' : 'bad'), g = (l, f, cls, txt) => `<span class="vg ${cls}"><b>${l}</b><i><em style="width:${Math.round(clamp(f, 0, 1) * 100)}%"></em></i><u>${txt}</u></span>`;
  const hp = u.hp / u.maxHp; let h = '<div class="vgs">' + g('Coque', hp, lv(hp), Math.round(hp * 100) + ' %');
  if (d.fuel) { const f = (u.fuel === undefined ? d.fuel : u.fuel) / d.fuel; h += g('Carburant', f, u.dry ? 'bad' : lv(f + 0.15), u.dry ? 'à sec' : Math.round(f * 100) + ' %'); }
  if (d.ammo) { const f = u.ammo / d.ammo; h += g('Munitions', f, lv(f + 0.15), Math.round(u.ammo) + ''); }
  if (d.cargo) h += g('Chargement', u.cargo / d.cargo, 'cargo', Math.round(u.cargo) + '');
  if (d.battery) h += g('Batterie', u.battery / d.battery, lv(u.battery / d.battery + 0.15), Math.ceil(u.battery) + ' s');
  h += '</div><div class="vtags">'; const t = (l, cls, tip) => `<span class="vt ${cls}" title="${tip}">${l}</span>`;
  if (u.kind === 'veh') {
    h += t('Mobilité', u.immob ? 'bad' : 'ok', u.immob ? 'Train de roulement détruit : immobilisé' : 'Train de roulement intact') + t('Moteur', u.engine ? 'mid' : 'ok', u.engine ? 'Moteur touché : vitesse réduite' : 'Moteur intact');
    if (d.weapons.length) h += t('Armement', u.gunOut ? 'bad' : 'ok', u.gunOut ? 'Armement hors service' : 'Armement en état');
    if (d.crew && !u.abandoned) for (const s of crewSeats(u)) h += t(SEAT_SHORT[s.r], s.s === 1 ? 'seat ok' : s.s === 2 ? 'seat mid' : 'seat bad', SEAT_NAMES[s.r] + (s.s === 1 ? ' : valide' : s.s === 2 ? ' : blessé' : ' : siège vide'));
    if (u.abandoned) h += t('Abandonné', 'bad', 'Sans équipage : un soldat peut le reprendre');
  }
  if (d.carry) h += t('À bord ' + (u.pax ? u.pax.length : 0) + '/' + d.carry, 'pax', 'Passagers');
  if (d.seats) h += t('Blessés ' + (u.load ? u.load.length : 0) + '/' + d.seats, 'pax', 'Brancards occupés');
  return h + '</div>';
}
function cmdBtn(act, sprite, d, extra) {
  const src = d.terrain ? drawnIcon(d.terrain) : icon(sprite);
  const cost = d.perCell ? d.cost + '/case' : d.cost, n = d.members ? `<span class="n">×${d.members.length}</span>` : '';
  return `<button class="cmd${d.members ? ' sq' : ''}" data-act="${act}" data-cost="${d.cost}" data-tip="${d.name}|${d.desc || ''}${extra || ''}|${cost}"><img src="${src}" alt="">${n}<span class="cost">${cost}</span></button>`;
}
const ICONS = {};
function drawnIcon(type) {   // icônes dessinées pour ce qui n'a pas de sprite
  if (ICONS[type]) return ICONS[type];
  const c = document.createElement('canvas'); c.width = c.height = 96; const g = c.getContext('2d');
  if (type === 'plank') { g.fillStyle = '#2c2218'; g.fillRect(8, 30, 80, 36); for (let k = 0; k < 6; k++) { g.fillStyle = '#1c1a17'; g.fillRect(14 + k * 12, 14, 11, 68); g.fillStyle = k % 2 ? '#8c6c44' : '#9c7a4e'; g.fillRect(15.5 + k * 12, 15.5, 8, 65); } }
  else if (type === 'sandbag') { g.translate(48, 48); g.scale(1.25, 1.25); for (const x of [-24, 0, 24]) drawObs(g, { type: 'sandbag', x, y: 0, seed: 0.3 }); }
  else { g.lineCap = 'round'; for (const p of [[30, '#3a2e20'], [22, '#5b4832'], [13, '#2c2218']]) { g.strokeStyle = p[1]; g.lineWidth = p[0]; g.beginPath(); g.moveTo(20, 60); g.lineTo(46, 40); g.lineTo(76, 44); g.stroke(); } }
  return ICONS[type] = c.toDataURL();
}
const BUILD_ICON = { plank: 'crater', sandbag: 'cover', trench: 'crater', medtent: 'medkit', fdepot: 'cover', mine: 'mine', cover: 'cover', turret: 'turret', missile_turret: 'missile_turret', radar: 'radar', bunker: 'bunker', pillbox: 'pillbox', barracks: 'barracks', vfactory: 'vfactory', heliport: 'heliport', airstrip: 'airstrip' };
function rebuildPanel() {
  const sel = G.sel.filter(u => !u.dead), info = $('sel-info'), cmds = $('cmds');
  if (!sel.length) { info.innerHTML = ''; cmds.innerHTML = ''; return; }
  const own = sel[0].team === G.view && !G.observer, L = UI.keyLabel, sq = own ? selSquads() : []; let h = '', c = '';
  if (sel.length === 1) {
    const u = sel[0], d = u.type === 'site' ? Object.assign({}, UNITS[u.build], { name: 'Chantier : ' + UNITS[u.build].name }) : u.def;
    h = `<h3>${d.name}${own ? '' : G.observer ? ' <span style="color:' + TEAM_COLORS[u.team] + '">(' + TEAM_NAMES[u.team].toLowerCase() + ')</span>' : ' <span style="color:var(--bad)">(ennemi)</span>'}</h3><div id="si-state" class="st"></div><div class="bar"><i id="si-hp"></i></div>` +
      (own && u.def.ammo ? '<div class="bar am"><i id="si-am"></i></div>' : '') + `<div id="si-extra"></div>` + (u.queue ? '<div class="queue" id="si-queue"></div>' : '');
    if (own && (u.kind === 'veh' || u.kind === 'air') && u.type !== 'site') h = h.replace(/<div class="bar">.*<div id="si-extra"><\/div>/, '<div id="si-veh" class="vcard"></div>');
  } else {
    const by = {}; for (const u of sel) by[u.type] = (by[u.type] || 0) + 1;
    const one = sq.length === 1 && sel.every(u => u.sq === sq[0]), tq = selTeamSquad(), part = tq && !sq.length && sel.every(u => u.ft === sel[0].ft) ? sel[0].ft : 0;
    h = (one ? `<h3>Escouade ${sq[0].name} <span class="pill" id="sq-pill"></span></h3><div class="st" id="sq-state">${sel.length} · ${FORMATIONS[sq[0].formation]}${sq[0].secure ? ' · sécurise la zone' : ''}</div>` : part ? `<h3>${tq.name} — équipe ${part}</h3><div class="st">${part === 1 ? 'Appui' : 'Assaut'} · ${sel.length}</div>` : `<h3>${sel.length} unités${sq.length ? ' · ' + sq.map(q => q.name).join(', ') : ''}</h3>`) + `<div class="grp">` + Object.keys(by).map(t => `<button data-type="${t}" data-tip="${UNITS[t].name}|Cliquer pour ne garder que ce type"><img src="${icon(UNITS[t].sprite || 'repair')}" alt="">${by[t]}</button>`).join('') + '</div>' + '<div class="minis" id="minis"></div>';
  }
  if (own) {
    const hq = sel.find(u => u.queue && u.type !== 'site'), eng = sel.some(u => u.def.engineer), mob = sel.some(u => u.kind !== 'struct');
    if (hq && !mob) c += trainPanel();
    if (mob) c += `<div class="cgrp"><span class="cl">Ordres</span><button class="cmd txt${UI.mode === 'amove' ? ' on' : ''}" data-act="amove" data-tip="Attaque-déplacement|Avance vers le point et engage tout ennemi croisé. L’infanterie se met à couvert pour combattre.">Attaquer vers<kbd>${L.KeyQ}</kbd></button><button class="cmd txt" data-act="stop" data-tip="Halte|Annule l’ordre en cours.">Halte<kbd>X</kbd></button>` +
      `<button class="cmd txt${UI.mode === 'secure' ? ' on' : ''}" data-act="secure" data-tip="Sécuriser la zone|Le groupe rejoint la zone, se déploie en défense tous azimuts derrière les couverts et y revient après chaque accrochage.">Sécuriser<kbd>V</kbd></button><button class="cmd txt" data-act="retreat" data-tip="Repli|Retour vers le QG, sans discuter : l’ordre est impératif.">Repli</button></div>` +
      `<div class="cgrp"><span class="cl">Consignes</span><button class="cmd txt${myUnits().some(u => u.holdFire) ? ' on' : ''}" data-act="holdfire" data-tip="Feu retenu|Ne tire que si l’on vient d’être touché : embuscades, éclaireurs, tireurs d’élite.">Feu retenu</button><button class="cmd txt${myUnits().some(u => u.holdPos) ? ' on' : ''}" data-act="holdpos" data-tip="Tenir la position|Ne quitte pas son poste pour aller chercher le tir ou un meilleur abri.">Tenir</button></div>` + orderButtons() + condButtons() + logButtons();
    if (mob) {
      const cur = sq.length ? sq[0].formation : UI.formation, grd = sel.filter(u => u.kind === 'inf' || u.kind === 'veh').length;
      c += '<div class="cgrp"><span class="cl">Formation</span>' + Object.keys(FORMATIONS).map(f => `<button class="cmd txt sm${cur === f ? ' on' : ''}" data-act="form:${f}" data-tip="Formation : ${FORMATIONS[f]}|${{ line: 'De front : puissance de feu maximale vers l’avant.', column: 'En file : rapide sur route, vulnérable de face.', wedge: 'En pointe : bon compromis en terrain inconnu.', spread: 'Espacée : limite les pertes sous l’artillerie.', echelon: 'En biais : couvre l’avant et un flanc.', defense: 'En cercle : défense tous azimuts à l’arrêt.' }[f]} Touche C pour changer."><i class="fi fi-${f}"></i>${FORMATIONS[f]}</button>`).join('') + '</div>';
      if (grd >= 2 && !(sq.length === 1 && sel.every(u => u.sq === sq[0]))) c += `<button class="cmd txt" data-act="squad" data-tip="Former une escouade|Les unités sélectionnées deviennent une escouade : un clic les sélectionne toutes, elles se déplacent en formation. Alt+clic pour sélectionner un seul membre.">Former escouade [G]</button>`;
      const tq = selTeamSquad();
      if (tq) {
        const n1 = tq.members.filter(m => !m.dead && m.ft === 1).length, n2 = tq.members.filter(m => !m.dead && m.ft === 2).length, cur = sq.length ? 0 : sel.every(u => u.ft === sel[0].ft) ? sel[0].ft : -1;
        c += '<div class="cgrp"><span class="cl">Équipes de tir</span>' + `<button class="cmd txt sm${cur === 1 ? ' on' : ''}" data-act="team:1" data-tip="Équipe 1 — appui|Mitrailleur, antichar, éclaireur. Fixez l’ennemi avec elle pendant que l’autre contourne. Tab pour passer d’une équipe à l’autre.">Éq. 1 appui (${n1})</button><button class="cmd txt sm${cur === 2 ? ' on' : ''}" data-act="team:2" data-tip="Équipe 2 — assaut|Les fusiliers : l’équipe qui manœuvre et donne l’assaut.">Éq. 2 assaut (${n2})</button>` +
          (sq.length ? '' : `<button class="cmd txt sm" data-act="team:0" data-tip="Toute l’escouade|Resélectionne l’escouade entière.">Toute</button>`);
        c += '</div>';
      }
      if (sel.some(u => u.def.bridger && !u.bridgeUsed)) c += `<button class="cmd txt" data-act="bridge" data-tip="Poser le pont|Au bord de la rivière : jette une travée de trois cases de large, droit devant. Un seul pont par char.">Poser le pont [B]</button>`;
      if (sel.some(u => (u.pax && u.pax.length) || u.inB)) c += `<button class="cmd txt" data-act="out" data-tip="Débarquer / sortir|Les passagers descendent par l’arrière du véhicule ; les occupants quittent le bâtiment par la porte.">${sel.some(u => u.inB) ? 'Sortir' : 'Débarquer'} [U]</button>`;
      if (sq.length === 1) { const miss = squadMissing(sq[0]); if (miss.length) { const cost = miss.reduce((n, t) => n + UNITS[t].cost, 0); c += `<button class="cmd txt sm" data-act="reinforce" data-cost="${UNITS[miss[0]].cost}" data-tip="Compléter l’escouade|${miss.length} homme(s) manquant(s) partent du QG et rejoignent l’escouade.|${cost}">Compléter ${miss.length} · ${cost}</button>`; } }
      if (sq.length) c += `<button class="cmd txt sm ghost" data-act="disband" data-tip="Dissoudre l’escouade|Les membres redeviennent des unités isolées. Sans retour.">Dissoudre</button>`;
    }
    const sapper = sel.some(u => u.def.engineer && !u.def.digger);
    if (eng) c += '<span class="cmdsep"></span>' + BUILD_LIST.filter(t => sapper || t === 'trench' || t === 'plank').map(t => cmdBtn('build:' + t, BUILD_ICON[t], UNITS[t]).replace('class="cmd"', 'class="cmd' + ((UI.mode === 'place' && UI.placeType === t) || (UI.mode === 'trench' && t === 'trench') ? ' on' : '') + '"')).join('');
  }
  info.innerHTML = h; cmds.innerHTML = UiPref.html(c);
}
// Réglages d'interface gardés dans ce navigateur : taille des commandes tactiles, groupes de commandes repliés.
const UiPref = { size: 'auto', fold: {}, small: ['Posture', 'Secteur', 'Coordination', 'Hommes', 'Logistique'],
  load() { try { const o = JSON.parse(localStorage.getItem('warlike.ui') || '{}'); if (['auto', 's', 'm', 'l'].includes(o.size)) this.size = o.size; if (o.fold && typeof o.fold === 'object') this.fold = o.fold; if (o.pos && typeof o.pos === 'object') this.pos = o.pos; } catch (e) { } this.apply(); },
  save() { try { localStorage.setItem('warlike.ui', JSON.stringify({ size: this.size, fold: this.fold, pos: this.pos })); } catch (e) { } },
  eff() { return this.size !== 'auto' ? this.size : Math.min(window.innerWidth, window.innerHeight) < 380 ? 's' : 'm'; },
  apply() { if (typeof document === 'undefined') return; const b = document.body.classList, e = this.eff(); b.toggle('ui-s', e === 's'); b.toggle('ui-l', e === 'l'); },
  // Par défaut, les groupes secondaires sont repliés dès que la fenêtre n'est pas très grande : le bandeau d'ordres ne doit pas cacher le terrain.
  folded(name) { return name in this.fold ? !!this.fold[name] : this.small.includes(name) && (window.innerWidth < 1500 || window.innerHeight < 900); },
  html(c) { return c.replace(/<div class="cgrp"><span class="cl">([^<]+)<\/span>/g, (m, n) => '<div class="cgrp' + (this.folded(n) ? ' fold' : '') + '"><span class="cl" data-fold="' + n + '">' + n + '</span>'); },
  toggle(name) { this.fold[name] = !this.folded(name); this.save(); UI.sig = ''; },
  pos: {}, wide() { return window.innerWidth > 720 && window.innerHeight > 520; },
  place(el) { const p = this.pos[el.id]; if (!p || !this.wide()) { el.style.left = el.style.top = el.style.right = ''; return; } const w = el.offsetWidth || 400; el.style.left = clamp(p.x, 0, Math.max(0, window.innerWidth - w)) + 'px'; el.style.top = clamp(p.y, 40, Math.max(40, window.innerHeight - 80)) + 'px'; el.style.right = 'auto'; },
  placeAll() { for (const id of ['cmdp', 'logp']) { const el = document.getElementById(id); if (el) this.place(el); } },
  resetPos() { this.pos = {}; this.save(); this.placeAll(); },
  // Un panneau se déplace en le tirant par son titre (grand écran seulement ; sur téléphone il reste ancré en bas)
  drag(el) { let d = null; el.addEventListener('pointerdown', e => { if (!this.wide() || !e.target.closest('h4') || e.target.closest('button')) return; const r = el.getBoundingClientRect(); d = { dx: e.clientX - r.left, dy: e.clientY - r.top }; el.setPointerCapture(e.pointerId); e.preventDefault(); });
    el.addEventListener('pointermove', e => { if (!d) return; this.pos[el.id] = { x: e.clientX - d.dx, y: e.clientY - d.dy }; this.place(el); });
    const end = () => { if (d) { d = null; this.save(); } }; el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end); } };
function unitCtx(u) { const a = []; if (u.vname) a.push('vétéran ' + u.vname); if (u.kind === 'veh' && u.def.crew && !u.abandoned) a.push(crewText(u)); if (World.relief) a.push(reliefText(u)); const p = coordOf(u); if (p) a.push(coordText(p)); return a.length ? ' · ' + a.join(' · ') : ''; }
function unitState(u) { return unitStateA(u) + unitCtx(u); }
function unitStateA(u) {
  if (u.support && !u.support.dead && !u.down && !u.aid) return (u.def.medic ? 'Soutien médical : ' : u.def.supply ? 'Soutien logistique : ' : 'Soutient ') + (u.support.sq ? 'l’escouade ' + u.support.sq.name : u.support.def.name.toLowerCase()) + (u.supFoe ? ' — engage son agresseur' : '') + ' — ' + unitState0(u);
  { const c = u.oqId ? oqOf(u) : null; if (c && !u.down && !u.aid) { const s = unitState0(u); return (c.loop ? 'Patrouille' : 'File d’ordres : étape ' + Math.max(1, c.i + 1) + ' sur ' + c.pts.length) + ' — ' + s; } } return unitState0(u);
}
function unitState0(u) { let s = unitState1(u); if (u.kind === 'inf' && !u.down && !u.inV) s += u.prone ? ' · couché' : u.crouch ? ' · accroupi' : ''; if (u.kind === 'inf' && !u.down && !u.inV && !u.inB) { const i = cellIdx(u.x, u.y); if (i >= 0 && World.conceal[i]) return s + ' · dissimulé (non protégé)'; } return s; }
function unitState1(u) {
  if (u.down) return u.stab ? (u.carrier ? 'Blessé — transporté vers la tente' : 'Blessé stabilisé — attend infirmier ou brancardiers') : u.carrier ? 'Blessé — un camarade le tire à couvert' : 'Blessé — saignement ' + Math.ceil(u.bleed) + ' s';
  if (u.aid) return { go: 'Court secourir un camarade', drag: 'Tire un blessé à couvert', treat: 'Premiers soins' }[u.aid.phase];
  if (u.tent) return u.carry ? 'Brancardier — ramène un blessé' : u.fetch ? 'Brancardier — va chercher un blessé' : 'Brancardier — en attente à la tente';
  if (u.def.tent) return u.patients.length ? 'Blessés en soins : ' + u.patients.length : 'Aucun blessé en soins';
  if (u.type === 'site') return 'Construction ' + Math.floor(100 * u.progress / u.need) + ' %';
  if (u.def.launcher) return u.swT > 0 ? (u.armed ? 'Reprend la console…' : 'Range la console, prend son arme…') : u.armed ? 'Arme en main — ne pilote pas' : u.lcd < 7 ? 'À la console — drone prêt, cherche une cible' : 'À la console — prépare un drone (' + Math.ceil(u.lcd - 6) + ' s)';
  if (u.inB) return 'Dans ' + (u.inB.block ? 'un immeuble' : 'une maison') + ' — tire par les fenêtres (' + liveGarrison(u.inB).length + '/' + bCap(u.inB) + ')';
  if (u.order && u.order.type === 'enter') return 'Va occuper un bâtiment'; if (u.order && u.order.type === 'board') return 'Va embarquer'; if (u.order && u.order.type === 'escort') return 'Progresse derrière le blindé';
  if (u.kind === 'inf') { if (u.wade && u.moving) return 'Passe à gué — lent et exposé'; if (!u.moving && World.conceal[cellIdx(u.x, u.y)]) return 'Tapi dans les blés — difficile à repérer'; if (u.prone) return 'Cloué au sol'; if (u.working) return 'Au travail'; if (u.busy) return 'Porte secours'; if (u.moving) return 'En mouvement'; if (u.inCover >= 0.4) return 'À couvert (' + Math.round(u.inCover * 100) + ' %)'; return u.target ? 'Engage — à découvert !' : 'À découvert'; }
  if (u.def.digger) return u.working ? 'Creuse' : u.order ? 'En route vers le chantier' : 'En attente d’un tracé de tranchée';
  if (u.def.ambulance && u.aidPost) return 'Poste de secours avancé (' + u.patients.length + '/' + MED.postCap + ' blessés en soins)';
  if (u.medevac) return (u.fetch ? 'Évacuation : va chercher un blessé' : u.load.length ? 'Évacuation : ramène les blessés' : 'Évacuation : en attente') + ' (' + u.load.length + '/' + MED.carrySeats + ')';
  if (u.def.ambulance) return (u.fetch ? 'Va chercher un blessé' : u.load.length ? 'Ramène les blessés au poste de secours' : 'En attente') + ' (' + u.load.length + '/' + u.def.seats + ')';
  if (u.def.supply) return u.dry ? 'Panne sèche — ' + logText(u) : logText(u);
  if (u.def.battery) return 'Batterie ' + Math.ceil(u.battery) + ' s';
  if (u.def.hq && u.patients.length && !u.queue.length) return 'Infirmerie : ' + u.patients.length + ' blessé(s) en soins';
  if (u.def.hq) return u.queue.length ? 'Production : ' + UNITS[u.queue[0].type].name : (UI.isTouch ? 'Appui long : point de ralliement' : 'Clic droit : point de ralliement');
  if (u.def.prod && u.queue) return u.queue.length ? 'Production : ' + UNITS[u.queue[0].type].name + (u.queue.length > 1 ? ' (+' + (u.queue.length - 1) + ')' : '') : 'Produit : ' + PROD_NAME[u.def.prod] + (UI.isTouch ? ' · appui long : ralliement' : ' · clic droit : ralliement');
  if (u.def.supply && !u.dry) return logText(u);
  if (u.dry) return (G.teams[u.team].logReq || []).some(r => r.u === u) || G.units.some(o => !o.dead && o.job && o.job.u === u) ? 'Panne sèche — un camion est en route' : 'Panne sèche — demandez un ravitaillement';
  if (u.kind === 'veh' && !u.abandoned && (u.immob || u.engine || u.gunOut)) { const p = []; if (u.immob) p.push('immobilisé'); if (u.engine) p.push('moteur touché'); if (u.gunOut) p.push('armement hors service'); if (stNow(u) !== 'withdraw') return 'Avarie : ' + p.join(', ') + ' — à réparer'; }
  if (u.abandoned) return 'Abandonné — clic droit avec ' + crewNeed(u) + ' fantassins pour le reprendre';
  if (u.def.bridger) return u.bridgeUsed ? 'Pont posé' : 'Pont replié — à poser au bord de la rivière';
  if (u.kind === 'veh' && !u.abandoned && stNow(u) === 'withdraw') return 'Se replie — ' + (u.def.weapons.length ? 'trop endommagé' : 'pris sous le feu');
  if (u.kind === 'inf') { const st = stNow(u); if (st === 'withdraw') return 'Décroche — se replie hors de vue'; if (st === 'dodge') return 'Se jette hors de la zone d’impact'; }
  if (u.kind === 'inf' && G.time - (u.refT || -99) < 8) return 'Refuse d’avancer — trop de pertes';
  if (u.pinned) return 'Cloué au sol — reprendra l’ordre';
  if (u.pax) return (u.target ? 'Engage l’ennemi' : u.moving ? 'En mouvement' : 'En attente') + ' — ' + u.pax.length + '/' + u.def.carry + ' à bord';
  return u.target ? 'Engage l’ennemi' : u.moving ? 'En mouvement' : 'En attente';
}
// Mode observateur : tableau de bord des deux camps, pour voir ce qui cloche pendant que les IA jouent
function updateObs() {
  const el = $('obs'); if (!el || el.classList.contains('hidden')) return; UI.obsT = (UI.obsT || 0) - 1; if (UI.obsT > 0) return; UI.obsT = 15;
  const row = T => { let inf = 0, veh = 0, air = 0, down = 0, idle = 0, pinned = 0, expo = 0, dry = 0, aband = 0, inB = 0, riding = 0;
    for (const u of G.units) { if (u.dead || u.team !== T.id || u.kind === 'struct') continue; if (u.abandoned) { aband++; continue; }
      if (u.kind === 'inf') { inf++; if (u.down) down++; else { if (u.pinned) pinned++; if (u.moving && !u.coverGo && !u.inB && !u.inV && G.time - u.fireT < 1.5 && u.inCover < 0.3 && stNow(u) !== 'withdraw' && stNow(u) !== 'dodge') expo++; if (u.inB) inB++; if (u.inV) riding++; if (!u.order && !u.target && !u.secure && !u.inB && !u.inV && !u.def.medic && !u.def.engineer) idle++; } } else if (u.kind === 'veh') veh++; else air++;
      if (u.def.ammo && u.ammo <= 0) dry++; }
    return `<tr class="t${T.id}"><th>${TEAM_NAMES[T.id]} · ${FACTIONS[T.fac].name}</th><td>${Math.floor(T.supply)}</td><td>${T.points}</td><td>${inf}</td><td>${veh}</td><td>${air}</td><td>${down}</td><td>${idle}</td><td>${pinned}</td><td>${expo}</td><td>${T.refused || 0}</td><td>${T.withdraws || 0}</td><td>${T.smokes || 0}</td><td>${dry}</td><td>${inB}</td><td>${riding}</td><td>${aband}</td><td>${T.captures || 0}</td><td>${T.sysHits || 0}</td><td>${T.flanks || 0}</td><td>${T.strikes || 0}</td><td>${T.lostCost || 0}</td></tr>`; };
  el.innerHTML = '<table><tr><th>IA contre IA</th><td>ravit.</td><td>points</td><td>inf.</td><td>véh.</td><td>air</td><td>blessés</td><td>sans ordre</td><td>cloués</td><td>exposés</td><td>refus</td><td>décroch.</td><td>fumig.</td><td>à sec</td><td>en bât.</td><td>à bord</td><td>abandonnés</td><td>captures</td><td>avaries</td><td>flancs</td><td>frappes</td><td>coût perdu</td></tr>' + G.teams.map(row).join('') + `</table><div class="perf">${Math.round(PERF.fps)} images/s · simulation ${PERF.sim.toFixed(2)} ms par pas (budget 33 ms) · ${G.units.length} unités · effets ${Math.round(PERF.q * 100)} %</div>`;
}
function updateHud(dt) {
  updateObs();
  if (typeof PERF !== 'undefined' && PERF.fps < 22 && PERF.q <= 0.5 && (R.dprCap || 9) > 0.75 && (R.lowT = (R.lowT || 0) + dt) > (R.dprCap ? 6 : 3)) { R.dprCap = R.dprCap ? 0.75 : 1; R.lowT = 0; resize(); }   // deux crans : un point par pixel d'écran, puis trois quarts
  if (UI.showFps && (UI.fpsT = (UI.fpsT || 0) - dt) <= 0) { UI.fpsT = 0.5; $('fps').textContent = Math.round(PERF.fps) + ' images/s · ' + G.units.length + ' unités · calcul ' + PERF.sim.toFixed(1) + ' ms · effets ' + Math.round(PERF.q * 100) + ' % · résolution ×' + R.dpr.toFixed(2); }   // toujours lent une fois les effets réduits : on peint moins de pixels
  if (UI.isTouch && (UI.railT = (UI.railT || 0) - dt) <= 0) { UI.railT = 0.3; updateRail(); }
  if (UI.isTouch) { const k = (UI.mode === 'place' ? 'p' : UI.mode === 'strike' ? 's' : '') + (UI.boxSel ? 'b' : '') + (UI.mode ? 'm' : ''); if (k !== UI.tbK) { UI.tbK = k; const tb = $('tbar'); tb.classList.toggle('aim', UI.mode === 'place' || UI.mode === 'strike'); tb.classList.toggle('plc', UI.mode === 'place'); tb.querySelector('[data-t=box]').classList.toggle('on', !!UI.boxSel); tb.querySelector('[data-t=ok]').textContent = UI.mode === 'strike' ? 'Tirer' : 'Poser'; } }
  if (!UI.rd) {   // aperçu au survol d'une formation : places autour du centre actuel, face à la direction moyenne du groupe
    const us = UI.hoverForm ? myUnits().filter(u => u.kind !== 'struct' && !u.down) : null;
    if (us && us.length) { let cx = 0, cy = 0, ax = 0, ay = 0; for (const u of us) { cx += u.x; cy += u.y; ax += Math.cos(u.ang); ay += Math.sin(u.ang); } R.preview = previewSlots(us, cx / us.length, cy / us.length, Math.atan2(ay, ax), UI.hoverForm); if (R.preview) R.preview.turn = true; }
    else R.preview = null;
  }
  UI.hudT -= dt; for (const m of R.markers) m.t += dt; R.markers = R.markers.filter(m => m.t < 0.5);
  // fantôme / visée
  const w = toWorld(UI.mouse.x, UI.mouse.y);
  if (UI.mode === 'place') { const f = canPlace(UI.placeType, w.x, w.y, UI.rot, G.view); R.ghost = { type: UI.placeType, rot: UI.rot, x: f ? f.x : w.x, y: f ? f.y : w.y, ok: !!f && G.teams[G.view].supply >= UNITS[UI.placeType].cost }; } else R.ghost = null;
  if ((UI.mode === 'place' || UI.mode === 'trench') && !myUnits().some(u => u.def.engineer)) setMode(null);
  if (UI.mode === 'secure' && !myUnits().some(u => u.kind !== 'struct')) setMode(null);
  if (UI.mode === 'trench') {
    const cells = UI.stroke ? UI.stroke.cells : [cellIdx(w.x, w.y)].filter(i => i >= 0), pend = pendingTrench(), ok = new Set(cells.filter(i => trenchCellOK(i, pend)));
    R.trench = { cells, ok, cost: ok.size * UNITS.trench.cost, afford: G.teams[G.view].supply >= ok.size * UNITS.trench.cost };
  } else R.trench = null;
  if ((UI.mode === 'amove' || UI.mode === 'patrol' || UI.mode === 'drop' || UI.mode === 'support' || UI.mode === 'watch' || UI.mode === 'convoy' || UI.mode === 'rescue' || UI.mode === 'xfer' || UI.mode === 'csync' || UI.mode === 'cbounds' || UI.mode === 'cback') && !myUnits().some(u => u.kind !== 'struct')) setMode(null);
  R.strikeAim = UI.mode === 'strike' ? w : null;
  R.cv.style.cursor = UI.mode ? 'cell' : 'crosshair';
  if (UI.hudT > 0) return; UI.hudT = 0.2;
  const T = G.teams[G.view];
  $('r-sup').textContent = Math.floor(T.supply); $('r-inc').textContent = '+' + Math.round(T.pending || 0) + ' dans ' + Math.max(0, Math.ceil(T.convT || 0)) + ' s'; $('r-pop').textContent = T.pop + ' / ' + T.popCap;
  logPanelTick(dt); cmdPanelTick(dt); depTick(dt);
  if ((UI.logT = (UI.logT || 0) - dt) <= 0) { UI.logT = 0.6; const tr = G.units.filter(u => !u.dead && u.team === G.view && u.def.supply); let txt = '';
    if (tr.length) { const cargo = Math.round(100 * tr.reduce((n, u) => n + u.cargo / u.def.cargo, 0) / tr.length), jobs = tr.filter(u => u.job).length, dry = G.units.filter(u => !u.dead && u.team === G.view && u.dry).length; let wait = 0; for (const u of G.units) if (!u.dead && u.team === G.view && logNeed(u) && logNeed(u).p >= 100 && !logClaimed(G.view, u, u.kind === 'inf' ? u.sq : null, null)) wait++;
      txt = tr.length + ' camion' + (tr.length > 1 ? 's' : '') + ' · ' + cargo + ' %' + (jobs ? ' · ' + jobs + ' mission' + (jobs > 1 ? 's' : '') : '') + (wait ? ' · ' + wait + ' en attente' : '') + (dry ? ' · ' + dry + ' à sec' : ''); }
    missionHud();
    const el = $('r-log'); if (el.textContent !== txt) { el.textContent = txt; el.style.color = /à sec/.test(txt) ? 'var(--bad)' : ''; } $('r-logw').classList.toggle('hidden', !txt || !!G.observer); }
  $('r-pts').innerHTML = G.points.map(p => `<span class="${p.owner >= 0 ? 't' + p.owner : ''}">${p.name}</span>`).join('');
  const t = G.limit && (G.mode === 'quick' || G.limit - G.time < 120) ? Math.max(0, Math.ceil(G.limit - G.time)) : Math.floor(G.time); $('r-time').textContent = String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0');
  const sm = UI.isTouch || window.innerWidth < 1300;
  const bc = $('b-cas'); bc.textContent = !T.hasCommand ? (sm ? 'Appui ✕' : 'Appui (radar requis)') : T.strikeT > 0 ? 'Appui ' + Math.ceil(T.strikeT) + ' s' : (sm ? 'Appui' : 'Appui rapproché [Maj+F]'); bc.classList.toggle('ready', T.hasCommand && T.strikeT <= 0 && T.supply >= STRIKES.cas.cost);
  const bs = $('b-strike'); bs.textContent = !T.hasCommand ? (sm ? 'Frappe ✕' : 'Frappe (radar requis)') : T.strikeT > 0 ? 'Frappe ' + Math.ceil(T.strikeT) + ' s' : (sm ? 'Frappe' : 'Frappe aérienne [F]'); bs.classList.toggle('ready', T.hasCommand && T.strikeT <= 0 && T.supply >= ECO.strikeCost);
  $('msgs').innerHTML = G.msgs.filter(m => G.time - m.t < 5).map(m => `<div class="${m.cls}">${m.text}</div>`).join('');
  if (UI.isTouch) $('mode').textContent = UI.boxSel ? 'Cadre — glissez pour entourer vos unités' : UI.mode === 'place' ? 'Construire : ' + UNITS[UI.placeType].name + ' — glissez pour viser, puis Poser' : UI.mode === 'trench' ? 'Tranchée — tracez au doigt' : UI.mode === 'secure' ? 'Sécuriser la zone — touchez le centre de la zone' : UI.mode === 'amove' ? 'Attaque-déplacement — touchez la destination' : UI.mode === 'strike' ? 'Frappe — glissez pour viser, puis Tirer' : '';
  else $('mode').textContent = UI.mode === 'place' ? 'Construire : ' + UNITS[UI.placeType].name + ' — clic pour placer, R pour pivoter, Échap pour annuler' : UI.mode === 'trench' ? 'Tranchée — maintenez le clic et tracez (Maj : enchaîner, Échap : annuler)' : UI.mode === 'secure' ? 'Sécuriser la zone — cliquez le centre de la zone' : UI.mode === 'amove' ? 'Attaque-déplacement — cliquez la destination' : UI.mode === 'strike' ? 'Frappe aérienne — cliquez la cible' : G.paused ? 'PAUSE' : '';
  // panneau
  const sig = G.sel.map(u => (u.inB ? 'B' : '') + (u.pax ? 'P' + u.pax.length : '') + u.id + (u.sq ? 'q' + u.sq.id + u.sq.formation + (u.sq.secure ? 's' : '') + u.sq.teams + u.ft : '')).join(',') + '|' + UI.mode + UI.placeType + UI.formation;
  if (sig !== UI.sig) { UI.sig = sig; rebuildPanel(); }
  const sel = G.sel;
  { const mi = $('minis'); if (mi) { const us = sel.filter(u => u.team === G.view && u.kind !== 'struct').slice(0, 14);
      mi.innerHTML = us.map(u => { const hp = clamp(u.hp / u.maxHp, 0, 1), am = u.def.ammo ? clamp(u.ammo / u.def.ammo, 0, 1) : -1, cv = u.kind !== 'inf' ? '' : u.down ? 'dn' : u.inB || u.inCover >= 0.55 ? 'c2' : u.inCover >= 0.3 ? 'c1' : (G.time - u.fireT < 2 ? 'c0' : '');
        return `<span class="mu ${cv}" title="${u.def.name} — ${unitState(u)}"><img src="${icon(u.def.sprite)}" alt=""><b style="width:${hp * 100}%;background:${hp > 0.6 ? '#5fe05a' : hp > 0.3 ? '#f0c23a' : '#f04a3a'}"></b>${u.kind === 'inf' ? `<u style="width:${clamp(u.sup, 0, 1) * 100}%"></u>` : ''}${am >= 0 ? `<em style="width:${am * 100}%"></em>` : ''}</span>`; }).join(''); }
    const pl = $('sq-pill'); if (pl && sel.length) { const q = sel[0].sq, live = sel.filter(u => !u.dead && !u.down);
      const st = !q ? '' : live.some(u => stNow(u) === 'withdraw') ? ['DÉCROCHE', 'bad'] : G.time - (q.refT || -99) < 8 ? ['REFUSE D’AVANCER', 'bad'] : live.some(u => u.pinned) ? ['CLOUÉE AU SOL', 'bad'] : q.adv && q.adv.mode === 'bound' ? ['EN BONDS', 'warn'] : live.some(u => G.time - u.fireT < 2) ? ['SOUS LE FEU', 'warn'] : live.some(u => G.time < (u.forceT || 0)) ? ['ORDRE IMPÉRATIF', 'warn'] : q.adv || live.some(u => u.order) ? ['ORDRE EN COURS', ''] : ['AUTONOME · À COUVERT', 'ok'];
      if (st) { pl.textContent = st[0]; pl.className = 'pill ' + st[1]; } } }
  if (sel.length === 1) {
    const u = sel[0], e = $('si-hp'); if (e) { e.style.width = clamp(u.hp / u.maxHp * 100, 0, 100) + '%'; $('si-state').textContent = unitState(u); }
    const vc = $('si-veh'); if (vc) { const ct = u.kind === 'veh' && u.def.crew ? crewText(u) : ''; $('si-state').textContent = ct ? unitState(u).replace(' · ' + ct, '').replace(ct, '') : unitState(u); const vh = vehCard(u); if (vc._h !== vh) { vc.innerHTML = vh; vc._h = vh; } }
    const am = $('si-am'); if (am) am.style.width = (u.ammo / u.def.ammo * 100) + '%';
    const ex = $('si-extra'); if (ex) ex.textContent = u.team === G.view ? (u.def.fuel ? 'Carburant ' + Math.round(100 * (u.fuel === undefined ? u.def.fuel : u.fuel) / u.def.fuel) + ' %' + (u.def.ammo ? ' · ' : '') : '') + (u.def.ammo ? 'Munitions ' + Math.round(u.ammo) + '/' + u.def.ammo : '') + (u.grenades ? ' · Grenades ' + u.grenades : '') : '';
    const q = $('si-queue'); if (q && u.queue) q.innerHTML = u.queue.map((it, i) => `<span><img src="${icon(UNITS[it.type].sprite)}" alt="">${i === 0 ? `<em style="width:${Math.min(100, it.t / UNITS[it.type].time * 100)}%"></em>` : ''}</span>`).join('');
  }
  condPanel(sel);
  for (const b of document.querySelectorAll('.cmd[data-cost]')) b.classList.toggle('off', T.supply < +b.dataset.cost);
}
function showEnd() {
  const win = G.over.winner === G.view, T = G.teams[G.view], t = Math.floor(G.over.time);
  $('end-title').innerHTML = G.observer ? 'Le camp ' + TEAM_NAMES[G.over.winner].toLowerCase() + ' l’emporte' : win ? 'VICTOIRE' : '<span>DÉFAITE</span>';
  $('end-table').innerHTML = '<tr><td>Camp</td><td>Points</td><td>Neutralisés</td><td>Pertes</td><td>Rendus</td><td>Frappes</td></tr>' + G.teams.map(X => `<tr><td style="color:${TEAM_COLORS[X.id]}">${TEAM_NAMES[X.id]} · ${FACTIONS[X.fac].name}${X.id === G.over.winner ? ' ★' : ''}</td><td>${G.points.filter(p => p.owner === X.id).length}</td><td>${X.kills}</td><td>${X.lost}</td><td>${X.surrendered || 0}</td><td>${X.strikes || 0}</td></tr>`).join('') + (G.cheat && G.cheat.used ? '<tr><td colspan="6" style="color:var(--mute)">Table de triche utilisée pendant cette partie</td></tr>' : '');
  $('end-stats').textContent = (G.over.byTime ? 'Fin du temps · ' : G.over.byDom ? 'Victoire par domination · ' : '') + `Durée ${Math.floor(t / 60)} min ${t % 60} s · Ennemis neutralisés ${T.kills} · Pertes ${T.lost} · Blessés sauvés ${T.saved}`;
  { const o = Prof.record(); $('end-prof').innerHTML = profEndHtml(o); profRefresh(); $('b-again').textContent = o && o.camp ? (o.camp.done ? 'Nouvelle campagne' : o.camp.won ? 'Mission suivante' : 'Rejouer la mission') : 'Rejouer'; }
  $('end').classList.remove('hidden');
}

// ---- WT.05 : état des hommes dans le panneau de sélection ----
function condButtons() {
  const us = myUnits().filter(u => u.kind === 'inf'); if (!us.length) return '';
  return `<div class="cgrp"><span class="cl">Hommes</span><button class="cmd txt${us.some(u => u.rest) ? ' on' : ''}" data-act="rest" data-tip="Repos|On s’arrête et on souffle : le souffle et la fatigue reviennent plus vite, surtout près du QG ou d’une tente. Un ordre ou un tir y met fin.">Repos</button><button class="cmd txt${UI.condView ? ' on' : ''}" data-act="condview" data-tip="Filtre états|Anneau par soldat : vert vigilant ou engagé, bleu en récupération, orange fatigué ou sous pression, rouge épuisé ou désorganisé, violet paniqué ou en repli.">Filtre</button></div>`;
}
const COND_COL = { vigilant: '#7dff8a', engage: '#7dff8a', recup: '#6fb6ff', fatigue: '#ffc247', pression: '#ffc247', epuise: '#ff6a5a', desorg: '#ff6a5a', panique: '#d08bff', repli: '#d08bff' };
function condGauge(lbl, k, bad) { const v = clamp(k, 0, 1), c = (bad ? v > 0.66 : v < 0.25) ? 'bad' : (bad ? v > 0.4 : v < 0.5) ? 'mid' : 'ok'; return '<span class="cg ' + c + '"><i style="width:' + Math.round(v * 100) + '%"></i><b>' + lbl + '</b></span>'; }
function condPanel(sel) {
  const info = $('sel-info'); if (!info) return; let el = $('si-cond');
  const own = sel.length && sel[0].team === G.view && !G.observer, inf = own ? sel.filter(u => u.kind === 'inf' && !u.dead && u.stam !== undefined) : [];
  if (!inf.length) { if (el) el.remove(); return; }
  if ((UI.condT = (UI.condT || 0) - 1) > 0 && el && el.parentNode === info) return; UI.condT = 12;   // rafraîchi quelques fois par seconde
  if (!el || el.parentNode !== info) { el = document.createElement('div'); el.id = 'si-cond'; info.appendChild(el); }
  let h = '';
  if (inf.length === 1) { const u = inf[0], q = u.sq;
    h = '<div class="ct" style="color:' + COND_COL[u.cond] + '">' + COND_NAMES[u.cond] + (u.condWhy ? ' <span>— ' + u.condWhy + '</span>' : '') + (u.rest ? ' <span>· au repos</span>' : '') + '</div><div class="cgs">' + condGauge('Souffle', u.stam) + condGauge('Fatigue', u.fat, true) + condGauge('Moral', u.mor) + condGauge('Stress', u.strs, true) + condGauge('Suppr.', u.sup, true) + '</div>' +
      (u.mor < 0.5 && u.morWhy ? '<div class="cw">Moral en baisse : ' + u.morWhy + '</div>' : '') + (q ? '<div class="cw">Escouade ' + q.name + ' · cohésion ' + Math.round((q.coh === undefined ? 1 : q.coh) * 100) + ' %' + (q.cohWhy ? ' (' + q.cohWhy + ')' : '') + (q.chief ? q.chief === u ? ' · chef d’escouade' : '' : ' · sans chef') + '</div>' : '');
  } else { const g = condGroup(inf), sqs = [...new Set(inf.map(u => u.sq).filter(Boolean))], worst = inf.slice().sort((a, b) => a.mor - b.mor)[0];
    const parts = Object.keys(g.cnt).sort((a, b) => g.cnt[b] - g.cnt[a]).map(k => '<span style="color:' + COND_COL[k] + '">' + g.cnt[k] + ' ' + COND_NAMES[k].toLowerCase() + '</span>').join(' · ');
    h = '<div class="ct">' + parts + '</div><div class="cgs">' + condGauge('Souffle', g.stam) + condGauge('Fatigue', g.fat, true) + condGauge('Moral', g.mor) + condGauge('Stress', g.strs, true) + condGauge('Suppr.', g.sup, true) + '</div>' +
      (sqs.length ? '<div class="cw">' + sqs.map(q => q.name + ' : cohésion ' + Math.round((q.coh === undefined ? 1 : q.coh) * 100) + ' %' + (q.cohWhy ? ' (' + q.cohWhy + ')' : '') + (q.chief ? '' : ', sans chef')).join(' · ') + '</div>' : '') + (worst.mor < 0.5 && worst.morWhy ? '<div class="cw">Moral le plus bas : ' + worst.morWhy + '</div>' : ''); }
  if (el.dataset.h !== h) { el.dataset.h = h; el.innerHTML = h; }
}

// ---- WT.06 : file d'ordres, patrouille, dépose, organisation des escouades ----
function orderButtons() {
  const us = myUnits().filter(u => u.kind !== 'struct' && !u.down); if (!us.length) return ''; const sq = selSquads(), one = us.length === 1 ? us[0] : null, queued = us.some(u => u.oqId), tr = us.some(v => v.pax), gap = sq[0] ? sq[0].gap || 1 : UI.gap || 1;
  let c = `<div class="cgrp"><span class="cl">Manœuvre</span>` + (us.some(m => m.kind === 'inf') ? `<button class="cmd txt" data-act="cover" data-tip="Se mettre à couvert|Chacun gagne le meilleur abri proche face à la menace : muret, sacs de sable, bâtiment, véhicule ami à l’arrêt, épave. Sans abri à portée : à plat ventre. « Tenir » empêche ensuite de le quitter.">À couvert</button>` + `<button class="cmd txt" data-act="holdcover" data-tip="Tenir l’abri|Se mettre à couvert et ne plus le quitter de soi-même, même si un meilleur poste de tir existe ailleurs.">Tenir l’abri</button><button class="cmd txt${UI.coverView ? ' on' : ''}" data-act="coverview" data-tip="Abris|Montre les abris proches face à la menace : vert solide, orange léger, bleu déjà pris.">Abris</button>` + (us.some(m => m.tookCover) ? `<button class="cmd txt" data-act="uncover" data-tip="Quitter le couvert|On se relève et on reprend l’ordre donné avant la mise à couvert.">Quitter</button>` : '') : '') + `<button class="cmd txt${UI.mode === 'patrol' ? ' on' : ''}" data-act="patrol" data-tip="Patrouille|Aller-retour entre la position actuelle et le point choisi, en engageant ce qui se présente, jusqu’à nouvel ordre.">Patrouille</button>` +
    `<button class="cmd txt${UI.mode === 'support' ? ' on' : ''}" data-act="support" data-tip="Soutenir|Touchez ensuite une unité alliée : la sélection reste près d’elle et prend pour cible ce qui l’attaque. Aucune protection physique : du feu et de la présence.">Soutenir</button>` + (us.some(m => m.support) ? `<button class="cmd txt" data-act="support-x" data-tip="Fin du soutien|Les unités reprennent leur autonomie.">Fin soutien</button>` : '') +
    `<button class="cmd txt${UI.queueMode ? ' on' : ''}" data-act="queue" data-tip="File d’ordres|Activée : chaque ordre de déplacement s’ajoute à la suite du précédent (douze étapes au plus). Au clavier : maintenir Maj.">File</button>` +
    (queued ? `<button class="cmd txt" data-act="queue-x" data-tip="Annuler la file|Les étapes suivantes sont abandonnées ; l’ordre en cours se termine. « Stop » arrête tout.">Annuler file</button>` : '') +
    (tr ? `<button class="cmd txt${UI.mode === 'drop' ? ' on' : ''}" data-act="drop" data-tip="Déposer|Le transport roule jusqu’au point choisi, puis tout le monde descend.">Déposer</button>` : '') + '</div>';
  { const inf = us.filter(m => m.kind === 'inf'), st = inf.length ? inf[0].stance || 'auto' : '', same = inf.every(m => (m.stance || 'auto') === st);
    if (inf.length) c += '<div class="cgrp"><span class="cl">Posture</span>' + [['auto', 'Auto'], ['stand', 'Debout'], ['crouch', 'Accroupi'], ['prone', 'Couché']].map(([v, l]) => `<button class="cmd txt sm${same && st === v ? ' on' : ''}" data-act="stance:${v}" data-tip="Posture ${l.toLowerCase()}|Auto : le soldat choisit. Accroupi : cible plus petite, allure × 0,7. Couché : cible encore plus petite, on rampe. Aucune posture ne protège comme un abri.">${l}</button>`).join('') + '</div>';
    c += `<div class="cgrp"><span class="cl">Secteur</span><button class="cmd txt${UI.mode === 'watch' ? ' on' : ''}" data-act="watch" data-tip="Secteur de surveillance|Touchez ensuite un point : la sélection se tourne vers lui et choisit ses abris face à lui.">Surveiller</button>` + (us.some(m => m.watch) ? `<button class="cmd txt" data-act="watch-x" data-tip="Lever le secteur|Les unités reprennent leur surveillance habituelle.">Lever</button>` : '') + (us.some(m => m.kind === 'veh') ? `<button class="cmd txt${UI.mode === 'convoy' ? ' on' : ''}" data-act="convoy" data-tip="Convoi|Les véhicules sélectionnés roulent en colonne à l’allure du plus lent ; l’infanterie sélectionnée les escorte. Les véhicules immobilisés restent sur place.">Convoi</button>` : '') + (us.some(m => m.def.supply) && G.units.some(e => !e.dead && e.team === G.view && e.def.store && !e.site) ? `<button class="cmd txt${UI.mode === 'xfer' ? ' on' : ''}" data-act="xfer" data-tip="Transférer|Touchez un dépôt avancé : le camion y décharge sa cargaison, puis retourne charger au poste de commandement. Un camion libre le fait de lui-même quand un dépôt tombe sous 35 %.">Transférer</button>` : '') + (us.some(m => (m.kind === 'inf' && !m.def.crew) || m.def.ambulance || m.medevac) ? `<button class="cmd txt${UI.mode === 'rescue' ? ' on' : ''}" data-act="rescue" data-tip="Secourir|Touchez un blessé ami : parmi la sélection, l’infirmier, sinon l’ambulance, sinon le fantassin le plus proche va le chercher. Un ordre, pas une garantie : sous le feu il peut être repoussé.">Secourir</button>` : '') + (us.some(m => m.kind === 'veh' && m.def.carry && !m.def.ambulance) ? `<button class="cmd txt${us.some(m => m.medevac) ? ' on' : ''}" data-act="medevac" data-tip="Évacuer les blessés|Le véhicule de troupe débarque ses passagers, ramasse jusqu’à quatre blessés, les plus urgents d’abord, et les porte au poste de secours. Touchez de nouveau pour arrêter.">Évacuer</button>` : '') + (us.some(m => m.def.ambulance) ? `<button class="cmd txt${us.some(m => m.aidPost) ? ' on' : ''}" data-act="aidpost" data-tip="Poste de secours avancé|L’ambulance s’arrête et devient un poste de secours : brancardiers et autres ambulances y déposent les blessés, soignés sur place (six au plus, plus lentement qu’une tente). Un ordre de mouvement lève le poste.">Poste avancé</button>` : '') + '</div>';
    c += `<div class="cgrp"><span class="cl">Coordination</span><button class="cmd txt${UI.mode === 'csync' ? ' on' : ''}" data-act="csync" data-tip="Assaut synchronisé|Touchez l’objectif : chaque groupe gagne un point de rassemblement à distance d’assaut, attend les autres, puis tous partent ensemble. Un groupe immobilisé ou détruit n’est plus attendu.">Synchro</button><button class="cmd txt${UI.mode === 'cbounds' ? ' on' : ''}" data-act="cbounds" data-tip="Progression par bonds|Un groupe avance d’un bond pendant que les autres s’abritent et l’appuient, puis on alterne jusqu’à l’objectif.">Bonds</button><button class="cmd txt${UI.mode === 'cback' ? ' on' : ''}" data-act="cback" data-tip="Retrait coordonné|Vers le point touché : un groupe décroche pendant que les autres tiennent, puis on alterne.">Repli</button>` + (us.some(m => m.coordId) ? `<button class="cmd txt" data-act="coord-x" data-tip="Annuler la coordination|Tout le plan s’arrête. Pour retirer un seul groupe, donnez-lui simplement un autre ordre.">Annuler</button>` : '') + '</div>'; }
  const pq = !sq.length && us[0].sq && us[0].sq.team === G.view && us.every(m => m.sq === us[0].sq) ? us[0].sq : null;
  if (sq.length || (one && one.sq) || pq) { c += '<div class="cgrp"><span class="cl">Escouade</span>';
    if (sq.length) c += `<button class="cmd txt" data-act="regroup" data-tip="Regrouper|L’escouade se reforme autour de son chef, dans sa formation.">Regrouper</button>`;
    if (sq.length >= 2) c += `<button class="cmd txt" data-act="merge" data-tip="Fusionner|Les escouades sélectionnées n’en font plus qu’une, sous le nom de la plus nombreuse.">Fusionner</button>`;
    if (sq.length === 1) { const n0 = sq[0].members.filter(m => !m.dead).length, opts = SPLIT_MODES.map(m => [m, m[0] === 'pick' ? null : squadSplitPlan(sq[0], m[0])]).filter(o => o[1]);
      if (opts.length) { c += `<button class="cmd txt${UI.splitOpen ? ' on' : ''}" data-act="split" data-tip="Diviser|Montre les manières de diviser l’escouade, avec les effectifs obtenus. Pour détacher des soldats précis, sélectionnez-les seuls.">Diviser ${UI.splitOpen ? '▴' : '▾'}</button>`;
        if (UI.splitOpen) c += '<span class="splitrow">' + opts.map(([m, p]) => `<button class="cmd txt sm" data-act="split:${m[0]}" data-tip="${m[1]}|${m[2]}">${m[1]} <i class="cnt">${[n0 - p.reduce((n, g) => n + g.length, 0)].concat(p.map(g => g.length)).join('+')}</i></button>`).join('') + '</span>'; } }
    if (pq && squadSplitPlan(pq, 'pick', us)) c += `<button class="cmd txt" data-act="split:pick" data-tip="Détacher|Les ${us.length} soldat(s) sélectionné(s) quittent l’escouade ${pq.name} et forment la leur.">Détacher (${us.length})</button>`;
    if (one && one.sq && one.kind === 'inf' && one.sq.chief !== one) c += `<button class="cmd txt" data-act="chief" data-tip="Nommer chef|Ce soldat commande l’escouade. Sa présence soutient le moral et la cohésion.">Nommer chef</button>`;
    if (sq.length) c += [[0.7, 'Serré'], [1, 'Normal'], [1.5, 'Large']].map(([v, l]) => `<button class="cmd txt sm${Math.abs(gap - v) < 0.01 ? ' on' : ''}" data-act="gap:${v}" data-tip="Espacement ${l.toLowerCase()}|Distance entre les soldats dans la formation.">${l}</button>`).join('');
    c += '</div>'; }
  return c;
}
