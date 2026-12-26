'use strict';
// WT.06 — Phase de déploiement : placer ses unités sur la carte avant le combat.
// La simulation est arrêtée tant que G.deploy existe. Trois modes : automatique (pas de phase), manuel (sa propre armée, dans sa zone), sandbox (les deux armées, partout).
// Le format d'un déploiement est une simple liste { k, t, x, y, a, q, c, v, hf, hp } : il servira tel quel à l'éditeur de missions (WT.16).
const DEPLOY_STRUCTS = ['sandbag', 'cover', 'medtent', 'fdepot', 'turret', 'pillbox', 'mine'];
function deployStart(mode, CU) { G.deploy = { mode, side: 0, pool: [{}, {}], fog: G.reveal, msg: '' }; for (let t = 0; t < 2; t++) if (mode === 'sandbox' || t === 0) G.deploy.pool[t] = Object.assign({}, CU.armies[t].units); if (mode === 'sandbox') { G.sandbox = true; G.reveal = true; } }
function deployResume() { if (!G.custom || G.custom.deploy !== 'sandbox' || G.over) return false; G.deploy = { mode: 'sandbox', side: G.view || 0, pool: [{}, {}], fog: G.custom.rules.fog === false, msg: '', edit: true }; G.reveal = true; return true; }
function deployLeft(t) { let n = 0; const p = G.deploy.pool[t]; for (const k in p) n += p[k]; return n; }
function deployFail(why) { if (G.deploy) G.deploy.msg = why; return null; }
// Zone autorisée : en manuel, nettement plus près de son QG que de celui d'en face
function deployZoneOk(team, x, y) { if (!G.deploy || G.deploy.mode === 'sandbox') return true; const a = teamHQ(team), b = enemyHQ(team); if (!a || !b) return true; return dist(x, y, a.x, a.y) < dist(x, y, b.x, b.y) * 0.62; }
function deploySpot(type, team, x, y) {   // case libre la plus proche ; refus si c'est un obstacle ou hors zone
  if (x < 20 || y < 20 || x > WORLD_W - 20 || y > WORLD_H - 20) return deployFail('hors de la carte'); if (!deployZoneOk(team, x, y)) return deployFail('hors de votre zone de déploiement');
  const d = UNITS[type]; if (d.kind === 'air') return { x, y }; const f = nearestFree(Math.floor(x / CELL), Math.floor(y / CELL), d.kind === 'veh'); if (f < 0) return deployFail('aucune place libre');
  const p = { x: cellX(f), y: cellY(f) }; if (dist(p.x, p.y, x, y) > (d.kind === 'veh' ? 60 : 34)) return deployFail('terrain occupé : obstacle, bâtiment ou eau'); if (!deployZoneOk(team, p.x, p.y)) return deployFail('hors de votre zone de déploiement');
  for (const u of G.units) if (!u.dead && u.kind !== 'air' && u.kind !== 'struct' && !u.inV && dist(u.x, u.y, p.x, p.y) < (d.kind === 'veh' || u.kind === 'veh' ? 30 : 9)) return deployFail('place déjà prise'); return p; }
function deployPlace(team, type, x, y, ang) {
  const D = G.deploy, d = UNITS[type]; if (!D || !d || d.kind === 'struct') return null; const p = D.pool[team];
  if (!(p[type] > 0) && !(D.mode === 'sandbox' && !FACTIONS[G.teams[team].fac].deny.includes(type) && G.units.filter(u => !u.dead && u.team === team && u.kind !== 'struct').length < CUSTOM_MAX)) return deployFail('plus de ' + (d.short || d.name).toLowerCase() + ' à déployer');
  const s = deploySpot(type, team, x, y); if (!s) return null; const u = spawnUnit(type, team, s.x, s.y, {}); u.ang = ang === undefined ? (G.teams[team].dir > 0 ? 0 : Math.PI) : ang; if (p[type] > 0) p[type]--; D.msg = ''; return u; }
function deployPlaceGroup(team, type, n, x, y, ang, f) { const sp = UNITS[type].kind === 'veh' ? 62 : 27, a = ang === undefined ? (G.teams[team].dir > 0 ? 0 : Math.PI) : ang, fx = Math.cos(a), fy = Math.sin(a), out = [];
  for (const s of formationSlots(n, f || 'line', sp)) { const u = deployPlace(team, type, x - fy * s.ox - fx * s.oy, y + fx * s.ox - fy * s.oy, a); if (u) out.push(u); } rebuildHash(); updateVision(); return out; }
function deployRemove(units) { const D = G.deploy; if (!D) return 0; let n = 0; for (const u of units.slice()) { if (u.dead || u.kind === 'struct' && u.def.hq) continue; if (u.pax) for (const m of u.pax.slice()) { m.inV = null; } if (u.inV) { u.inV.pax = u.inV.pax.filter(m => m !== u); u.inV = null; }
    if (u.kind !== 'struct') D.pool[u.team][u.type] = (D.pool[u.team][u.type] || 0) + 1; leaveSquad(u); u.dead = true; G.byId.delete(u.id); n++; }
  G.units = G.units.filter(u => !u.dead); G.sel = G.sel.filter(u => !u.dead); pruneSquads(); rebuildHash(); return n; }
function deployMove(units, x, y, ang) { units = units.filter(u => !u.dead && !u.inV && u.kind !== 'struct'); if (!units.length) return 0; let cx = 0, cy = 0; for (const u of units) { cx += u.x; cy += u.y; } cx /= units.length; cy /= units.length;
  const q = units[0].sq, f = q && units.every(u => u.sq === q) ? q.formation : 'line', a = ang === undefined || ang === null ? Math.atan2(y - cy, x - cx) : ang, slots = units.length === 1 ? [{ u: units[0], x, y, a }] : formationMove(units, x, y, f, 'move', { dry: true, ang: a }); let n = 0;
  for (const s of slots) { const u = s.u, ox = u.x, oy = u.y; u.x = -999; u.y = -999; const p = deploySpot(u.type, u.team, s.x, s.y); if (p) { u.x = p.x; u.y = p.y; u.ang = a; u.path = null; u.want = null; u.order = null; u.home = null; n++; } else { u.x = ox; u.y = oy; } }
  rebuildHash(); updateVision(); return n; }
function deployRotate(units, da) { for (const u of units) if (!u.dead && u.kind !== 'struct') { u.ang = (u.ang || 0) + da; if (u.tang !== undefined) u.tang = u.ang; } }
function deployDup(units) { const out = []; for (const u of units.filter(m => !m.dead && m.kind !== 'struct' && !m.inV)) { const c = deployPlace(u.team, u.type, u.x + 34, u.y + 26, u.ang); if (c) { c.holdFire = u.holdFire; c.holdPos = u.holdPos; out.push(c); } } rebuildHash(); return out; }
function deployBoard(units, v) { if (!v || !v.pax || v.dead) return 0; let n = 0; for (const u of units) { if (u.kind !== 'inf' || u.inV || u.team !== v.team || livePax(v).length >= v.def.carry) continue; boardVehicle(u, v); n++; } return n; }
// Les ouvrages posés avant la bataille ne coûtent rien.
function deployStruct(team, type, x, y, rot) { const D = G.deploy; if (!D || !DEPLOY_STRUCTS.includes(type)) return null; if (D.mode !== 'sandbox' && G.custom && G.custom.rules.build === false) return deployFail('construction interdite par les règles'); if (!deployZoneOk(team, x, y)) return deployFail('hors de votre zone de déploiement');
  const T = G.teams[team], c = UNITS[type].cost || 0; T.supply += c; const s = placeSite(type, team, x, y, !!rot); if (!s) { T.supply -= c; return deployFail('emplacement impossible'); } completeSite(s); G.units = G.units.filter(u => !u.dead); rebuildHash(); D.msg = ''; return true; }
function deployAuto(team) { const D = G.deploy; if (!D) return 0; const n = customSpawn(team, D.pool[team], t => (G.slotSwap ? 1 - t : t)); D.pool[team] = {}; rebuildHash(); updateVision(); return n; }
// ---- Enregistrer et recharger un déploiement ----
function deployExport() { const us = G.units.filter(u => !u.dead && u.kind !== 'struct' && !u.def.convoy && !u.def.strike), sq = G.squads.filter(q => q.members.some(m => !m.dead));
  return { map: World.map, units: us.map(u => ({ k: u.type, t: u.team, x: Math.round(u.x), y: Math.round(u.y), a: +(u.ang || 0).toFixed(2), q: u.sq ? sq.indexOf(u.sq) : -1, c: u.sq && u.sq.chief === u && u.sq.chiefSet ? 1 : 0, v: u.inV ? us.indexOf(u.inV) : -1, hf: u.holdFire ? 1 : 0, hp: u.holdPos ? 1 : 0 })), squads: sq.map(q => ({ f: q.formation, g: q.gap || 1 })) }; }
function deployImport(data) { const D = G.deploy; if (!D || !data || !Array.isArray(data.units)) return -1; if (data.map !== World.map) return -2;
  const teams = D.mode === 'sandbox' ? [0, 1] : [0]; deployRemove(G.units.filter(u => u.kind !== 'struct' && teams.includes(u.team) && !u.def.convoy));
  const made = [], zone = D.mode; D.mode = 'sandbox'; let n = 0;   // les positions enregistrées ont déjà été validées
  for (const r of data.units) { let u = null; if (teams.includes(r.t) && UNITS[r.k] && (D.pool[r.t][r.k] > 0 || zone === 'sandbox')) { const p0 = D.pool[r.t][r.k] | 0; u = spawnUnit(r.k, r.t, r.x, r.y, {}); u.ang = r.a || 0; u.holdFire = !!r.hf; u.holdPos = !!r.hp; if (p0 > 0) D.pool[r.t][r.k] = p0 - 1; n++; } made.push(u); }
  D.mode = zone; const groups = {}; data.units.forEach((r, i) => { const u = made[i]; if (!u) return; if (r.v >= 0 && made[r.v] && made[r.v].pax) boardVehicle(u, made[r.v]); if (r.q >= 0) (groups[r.t + ':' + r.q] = groups[r.t + ':' + r.q] || []).push([u, r]); });
  for (const key in groups) { const g = groups[key]; if (g.length < 2) continue; const q = makeSquad(g[0][0].team, g.map(x => x[0])), s = (data.squads || [])[+key.split(':')[1]]; if (s) { q.formation = FORMATIONS[s.f] ? s.f : 'line'; q.gap = s.g || 1; } const ch = g.find(x => x[1].c); if (ch) squadSetChief(ch[0]); }
  rebuildHash(); updateVision(); return n; }
// ---- Lancement ----
function deployLaunch() { const D = G.deploy; if (!D) return ''; const armed = t => G.units.some(u => !u.dead && u.team === t && u.kind !== 'struct' && u.def.weapons && u.def.weapons.length);
  if (!armed(0)) return 'Votre armée n’a aucun combattant sur la carte.'; if (!armed(1) && G.custom && G.custom.rules.prod === false) return 'L’armée adverse n’a aucun combattant et ne peut rien produire.';
  for (const u of G.units) if (u.kind === 'inf' && !u.dead) { u.home = null; }
  G.reveal = !!D.fog; G.view = 0; G.deploy = null; G.winT = 1; rebuildHash(); updateVision(); return ''; }
// ---- Interface de déploiement : bandeau sous la barre du haut, le même sur tous les écrans ----
const Dep = { type: null, n: 1, orders: false, html: '', t: 0 };
function depSay(ok, txt) { say(txt, ok ? 'good' : 'bad'); }
function depTap(w) {   // toucher la carte avec une carte d'unité choisie : on pose
  const D = G.deploy, t = D.side; if (!Dep.type) return false;
  if (DEPLOY_STRUCTS.includes(Dep.type)) { if (!deployStruct(t, Dep.type, w.x, w.y, UI.rot)) depSay(false, 'Impossible : ' + D.msg); depDraw(true); return true; }
  const q = G.squads.find(s => s.team === t), f = UI.formation || 'line', made = Dep.n > 1 ? deployPlaceGroup(t, Dep.type, Dep.n, w.x, w.y, undefined, f) : [deployPlace(t, Dep.type, w.x, w.y)].filter(Boolean);
  if (!made.length) depSay(false, 'Impossible : ' + D.msg); else { if (made.length > 1 && made[0].kind === 'inf') makeSquad(t, made); rebuildHash(); updateVision(); if (made.length < Dep.n) depSay(false, made.length + ' posés sur ' + Dep.n + ' : ' + D.msg); }
  if (!(D.pool[t][Dep.type] > 0) && D.mode !== 'sandbox') Dep.type = null; depDraw(true); return true; }
function depContext(w, mob) {   // toucher la carte avec une sélection : on déplace, ou on embarque
  if (Dep.orders) return false; const v = pickUnit(w.x, w.y, true); if (v && v.pax && v.team === G.view && mob.some(u => u.kind === 'inf' && u !== v)) { const n = deployBoard(mob.filter(u => u !== v), v); depSay(n > 0, n ? n + ' à bord (' + livePax(v).length + '/' + v.def.carry + ')' : 'Véhicule complet'); return true; }
  const n = deployMove(mob, w.x, w.y); if (n < mob.filter(u => !u.inV).length) depSay(false, (n ? n + ' déplacés, les autres non : ' : 'Impossible : ') + (G.deploy.msg || 'emplacement refusé')); marker('move', w.x, w.y); return true; }
function depDraw(force) {
  const el = document.getElementById('dep'), ed = document.getElementById('dep-edit'); if (!el) return; const D = G.deploy;
  if (ed) ed.classList.toggle('hidden', !!D || !G.custom || G.custom.deploy !== 'sandbox' || !!G.over || !!G.observer || !G.teams.length);
  if (!D) { if (!el.classList.contains('hidden')) { el.classList.add('hidden'); document.body.classList.remove('deploying'); } return; }
  if (G.view !== D.side) { G.view = D.side; selectUnits([]); UI.sig = ''; R.miniT = 0; }
  const t = D.side, p = D.pool[t], placed = {}; for (const u of G.units) if (!u.dead && u.team === t && u.kind !== 'struct') placed[u.type] = (placed[u.type] || 0) + 1;
  const keys = [...new Set(Object.keys(p).filter(k => p[k] > 0 || placed[k]).concat(Object.keys(placed)).concat(D.mode === 'sandbox' ? cfgTypes().filter(k => !FACTIONS[G.teams[t].fac].deny.includes(k)) : []))].filter(k => UNITS[k] && !UNITS[k].convoy && !UNITS[k].strike), sel = myUnits().filter(u => u.kind !== 'struct');
  let h = '<div class="dt"><b>' + (D.mode === 'sandbox' ? 'Sandbox' : 'Déploiement') + '</b>' + (D.mode === 'sandbox' ? [0, 1].map(s => '<button data-dp="side" data-v="' + s + '" class="' + (t === s ? 'on' : '') + '" style="color:' + TEAM_COLORS[s] + '">' + TEAM_NAMES[s] + '</button>').join('') : '') +
    [1, 4, 8].map(n => '<button data-dp="n" data-v="' + n + '" class="' + (Dep.n === n ? 'on' : '') + '">×' + n + '</button>').join('') + (sel.length ? '<button data-dp="rot">Pivoter</button><button data-dp="dup">Dupliquer</button><button data-dp="del">Retirer</button>' : '') +
    '<button data-dp="orders" class="' + (Dep.orders ? 'on' : '') + '">Ordres initiaux</button>' + (deployLeft(t) ? '<button data-dp="auto">Placer le reste</button>' : '') + '<button data-dp="save">Enregistrer</button><button data-dp="load">Recharger</button><button data-dp="export">Exporter</button><button data-dp="import">Importer</button><span class="sp"></span><span class="dc">' + deployLeft(t) + ' à placer · ' + Object.values(placed).reduce((a, b) => a + b, 0) + ' sur la carte</span><button data-dp="go" class="go">' + (D.edit ? 'Reprendre la bataille' : 'Lancer la bataille') + '</button></div><div class="dl">';
  for (const k of keys) { const d = UNITS[k], left = p[k] | 0; h += '<div class="uc' + (Dep.type === k ? ' on' : '') + (left || D.mode === 'sandbox' ? '' : ' off') + '" data-dp="pick" data-k="' + k + '"><img src="' + icon(d.sprite) + '" alt=""><span class="un">' + (d.short || d.name) + '</span><span class="uq">' + (D.mode === 'sandbox' && !left ? '+' : left) + '</span><span class="up">' + (placed[k] || 0) + ' posé' + ((placed[k] || 0) > 1 ? 's' : '') + '</span></div>'; }
  if (D.mode === 'sandbox' || !G.custom || G.custom.rules.build !== false) for (const k of DEPLOY_STRUCTS) { const d = UNITS[k]; if (!d) continue; h += '<div class="uc st' + (Dep.type === k ? ' on' : '') + '" data-dp="pick" data-k="' + k + '"><img src="' + icon(BUILD_ICON[k] || d.sprite) + '" alt=""><span class="un">' + d.name + '</span><span class="up">ouvrage</span></div>'; }
  h += '</div><div class="dh">' + (Dep.type ? 'Touchez la carte pour poser : ' + (UNITS[Dep.type].short || UNITS[Dep.type].name) + (Dep.n > 1 && !DEPLOY_STRUCTS.includes(Dep.type) ? ' ×' + Dep.n + ' en ' + FORMATIONS[UI.formation || 'line'].toLowerCase() : '') + '. Touchez de nouveau la carte de l’unité pour arrêter.' : sel.length ? (Dep.orders ? 'Ordres initiaux : vos ordres seront exécutés au lancement.' : 'Sélection : touchez la carte pour la déplacer, un transport pour y monter.') : 'Choisissez une unité à poser, ou sélectionnez des unités déjà placées.' + (D.mode === 'manual' ? ' Zone sombre : interdite.' : '')) + '</div>';
  if (force || h !== Dep.html) { const sc = el.querySelector('.dl'), x = sc ? sc.scrollLeft : 0; Dep.html = h; el.innerHTML = h; const s2 = el.querySelector('.dl'); if (s2) s2.scrollLeft = x; }
  if (el.classList.contains('hidden')) { el.classList.remove('hidden'); document.body.classList.add('deploying'); }
}
function depAct(b) {
  const D = G.deploy, a = b.dataset.dp, sel = myUnits().filter(u => u.kind !== 'struct');
  if (a === 'edit') { if (deployResume()) { Dep.type = null; depSay(true, 'Édition du champ de bataille : la bataille est suspendue'); } depDraw(true); return; }
  if (!D) return;
  if (a === 'side') { D.side = +b.dataset.v; Dep.type = null; }
  else if (a === 'n') Dep.n = +b.dataset.v;
  else if (a === 'pick') { Dep.type = Dep.type === b.dataset.k ? null : b.dataset.k; if (Dep.type) selectUnits([]); }
  else if (a === 'rot') deployRotate(sel, Math.PI / 4);
  else if (a === 'dup') { const c = deployDup(sel); depSay(c.length > 0, c.length ? c.length + ' dupliqué' + (c.length > 1 ? 's' : '') : 'Impossible : ' + (D.msg || 'rien à dupliquer')); }
  else if (a === 'del') { const n = deployRemove(sel); depSay(true, n + ' retiré' + (n > 1 ? 's' : '') + ' de la carte'); UI.sig = ''; }
  else if (a === 'orders') { Dep.orders = !Dep.orders; Dep.type = null; }
  else if (a === 'auto') { const n = deployAuto(D.side); depSay(true, n + ' unités placées automatiquement'); }
  else if (a === 'save') { try { localStorage.setItem('warlike.deploiement', JSON.stringify(deployExport())); depSay(true, 'Déploiement enregistré'); } catch (e) { depSay(false, 'Enregistrement refusé par le navigateur'); } }
  else if (a === 'load') { let d = null; try { d = JSON.parse(localStorage.getItem('warlike.deploiement') || 'null'); } catch (e) { } const n = d ? deployImport(d) : -1; depSay(n >= 0, n === -2 ? 'Ce déploiement a été fait sur une autre carte' : n < 0 ? 'Aucun déploiement enregistré' : n + ' unités replacées'); UI.sig = ''; }
  else if (a === 'export') { const blob = new Blob([JSON.stringify({ warlikeDeploiement: 1, config: G.custom, deploiement: deployExport() }, null, 1)], { type: 'application/json' }), l = document.createElement('a'); l.href = URL.createObjectURL(blob); l.download = 'warlike-deploiement.json'; document.body.appendChild(l); l.click(); l.remove(); depSay(true, 'Configuration complète exportée : règles, armées et positions'); return; }
  else if (a === 'import') { const i = document.createElement('input'); i.type = 'file'; i.accept = '.json,application/json'; i.onchange = () => { const f = i.files[0]; if (!f) return; const rd = new FileReader(); rd.onload = () => { let j = null; try { j = JSON.parse(rd.result); } catch (e) { } const n = j && j.deploiement ? deployImport(j.deploiement) : -1; depSay(n >= 0, n === -2 ? 'Ce déploiement a été fait sur une autre carte' : n < 0 ? 'Ce fichier ne contient pas de déploiement' : n + ' unités replacées depuis le fichier'); UI.sig = ''; depDraw(true); }; rd.readAsText(f); }; i.click(); return; }
  else if (a === 'go') { const err = deployLaunch(); if (err) { depSay(false, err); return; } Dep.type = null; Dep.orders = false; G.paused = false; $('b-pause').textContent = 'Pause'; UI.sig = ''; R.miniT = 0; selectUnits([]); depSay(true, 'La bataille commence'); }
  depDraw(true);
}
function depTick(dt) { if (typeof document === 'undefined') return; Dep.t -= dt; if (Dep.t <= 0) { Dep.t = 0.4; depDraw(); } }
function initDep() { const el = document.getElementById('dep'), ed = document.getElementById('dep-edit'); if (!el) return; for (const e of [el, ed]) { if (!e) continue; e.addEventListener('click', ev => { const b = ev.target.closest('[data-dp]'); if (b) { ev.stopPropagation(); depAct(b); } }); for (const n of ['pointerdown', 'mousedown', 'touchstart', 'wheel']) e.addEventListener(n, ev => ev.stopPropagation(), { passive: true }); } }
if (typeof document !== 'undefined') { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initDep); else initDep(); }
