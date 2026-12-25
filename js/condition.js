'use strict';
// WT.05 — Endurance, fatigue, moral, stress, cohésion.
// Quatre grandeurs distinctes par soldat, toutes entre 0 et 1 :
//   souffle  (u.stam) : endurance immédiate, se vide en courant, revient en quelques dizaines de secondes à l'arrêt ;
//   fatigue  (u.fat)  : s'accumule sur la durée de l'opération, ne part qu'au repos prolongé ;
//   stress   (u.strs) : monte sous le feu et à la vue des pertes, redescend lentement au calme ;
//   moral    (u.mor)  : glisse lentement vers une valeur cible faite de causes nommées.
// La suppression (u.sup) existait déjà : effet immédiat des tirs proches, quelques secondes.
// Personne ne meurt d'une jauge. Aucun bonus de protection. Tout est réversible quand la situation s'améliore.
const COND = { run: 5000, fatRun: 15000, fatFight: 0.0025, recov: 0.025, recovWalk: 0.008, fatRest: 0.0018, heavy: { machinegunner: 1.25, antiarmor: 1.25, mortar: 1.35, atgm_team: 1.35, team_mg: 1.35, manpads: 1.2, grenadier: 1.1, engineer: 1.1 } };
const COND_NAMES = { vigilant: 'Vigilant', engage: 'Engagé', fatigue: 'Fatigué', epuise: 'Épuisé', pression: 'Sous pression', desorg: 'Désorganisé', panique: 'Paniqué', repli: 'En repli', recup: 'En récupération' };
function condInit(u) { if (u.stam === undefined) { u.stam = 1; u.fat = 0; u.mor = 0.75; u.strs = 0; u.cond = 'vigilant'; u.condWhy = ''; } }
// Coût d'un déplacement, appelé par le code de marche : allure, terrain, blessure, charge
function condMove(u, moved, sprint, slow) {
  if (!moved || u.kind !== 'inf') return; condInit(u);
  let k = sprint ? 2.6 : slow ? 0.35 : 1; u.gait = sprint ? 2 : slow ? 0 : 1;
  k *= G.envCost || 1;   // pluie, neige, tempête : on se fatigue plus vite
  if (u.wade) k *= 1.8; else { const i = cellIdx(u.x, u.y); if (i >= 0 && World.conceal[i]) k *= 1.2; }
  if (u.hp < u.maxHp * 0.5) k *= 1.4; k *= COND.heavy[u.type] || 1; if (u.carry || (u.aid && u.aid.phase === 'drag')) k *= 1.5;
  u.runD = (u.runD || 0) + moved * k;
}
function condCanSprint(u) { return !(u.stam < 0.25) && !(u.fat > 0.85); }
function condSpeed(u) { if (u.stam === undefined) return G.envSpd || 1; return (G.envSpd || 1) * (u.stam < 0.08 ? 0.62 : u.stam < 0.25 ? 0.82 : 1) * (1 - 0.15 * Math.max(0, u.fat - 0.4) / 0.6); }
function condAcc(u) { if (u.stam === undefined) return 1; return (1 - 0.18 * u.fat) * (u.stam < 0.3 ? 0.88 : 1) * (u.cond === 'panique' ? 0.6 : u.cond === 'desorg' ? 0.85 : 1); }
function condNerve(u) { return u.mor === undefined ? 0 : Math.max(0, 0.4 - u.mor) * 0.8 + 0.2 * (u.strs || 0); }   // ce que le moral et le stress ajoutent au risque de refus
function condBase(u) { for (const e of G.units) if (!e.dead && e.team === u.team && e.kind === 'struct' && (e.def.hq || e.def.tent) && dist2(u.x, u.y, e.x, e.y) < 90000) return true; return false; }
// Cohésion et chef d'escouade, une fois par seconde
function squadCohesion() {
  for (const q of G.squads) {
    const live = q.members.filter(u => !u.dead && !u.down && u.kind === 'inf'); if (!live.length) { q.coh = 0; continue; }
    let cx = 0, cy = 0; for (const u of live) { cx += u.x; cy += u.y; } cx /= live.length; cy /= live.length; q.cx = cx; q.cy = cy;
    let sp = 0; for (const u of live) sp += dist(u.x, u.y, cx, cy); sp /= live.length;
    // chef : le plus gradé ; s'il tombe, l'escouade reste huit secondes sans chef avant qu'un autre prenne la suite
    if (q.chief && (q.chief.dead || q.chief.down || !q.members.includes(q.chief))) { q.chief = null; q.chiefLostT = G.time; }
    if (!q.chief && (q.chiefLostT === undefined || G.time - q.chiefLostT >= 8)) { q.chiefSet = false; let b = live[0]; for (const u of live) if ((u.rank || 0) * 100 + (u.xp || 0) + (u.def.leader ? 1000 : 0) > (b.rank || 0) * 100 + (b.xp || 0) + (b.def.leader ? 1000 : 0)) b = u; q.chief = b; if (q.chiefLostT !== undefined && q.team === G.view && !G.observer) say('Escouade ' + q.name + ' : un ' + b.def.name.toLowerCase() + ' prend le commandement'); }
    const peak = Math.max(q.peak || 0, live.length), loss = 1 - live.length / peak, noChief = !q.chief;
    const cSp = clamp((sp - 120) / 220, 0, 1), c = clamp(1 - 0.6 * cSp - 0.3 * loss - (noChief ? 0.25 : G.time - (q.chiefLostT || -99) < 60 ? 0.12 : 0), 0, 1);
    q.coh = q.coh === undefined ? c : q.coh + clamp(c - q.coh, -0.05, 0.05); q.cohWhy = noChief ? 'sans chef' : cSp > 0.5 ? 'escouade dispersée' : loss > 0.3 ? 'pertes' : '';
    // regroupement : un isolé sans ordre ni combat rejoint les siens
    if (live.length > 1) for (const u of live) { if (dist(u.x, u.y, cx, cy) < 150 || u.order || u.path || u.want || u.busy || u.aid || u.carry || u.inB || u.inV || u.holdPos || u.rest || G.time - u.fireT < 3 || G.time < (u.manualT || 0) || ST[stNow(u)] > ST.auto) continue;
      const f = nearestFree(Math.floor(cx / CELL), Math.floor(cy / CELL), false); if (f >= 0) { u.want = { x: cellX(f), y: cellY(f) }; u.path = null; q.regroupN = (q.regroupN || 0) + 1; } }
  }
}
// Toutes les demi-secondes
function conditionTick(dt) {
  envTick();
  G.cohT = (G.cohT || 0) - dt; if (G.cohT <= 0) { G.cohT = 1; squadCohesion(); }
  const ptsOf = G.teams.map(T => G.points.filter(p => p.owner === T.id).length);
  for (const u of G.units) {
    if (u.dead || u.kind !== 'inf') continue; condInit(u); const T = G.teams[u.team];
    if (u.down || u.inTent) { u.cond = 'vigilant'; u.runD = 0; continue; }
    const fire = G.time - u.fireT, moving = u.runD > 0, q = u.sq || null;
    if (u.rest && (u.order || (moving && u.gait > 0) || fire < 2)) u.rest = false;   // un ordre ou le feu met fin au repos
    // --- souffle ---
    if (moving) { u.stam = Math.max(0, u.stam - u.runD / COND.run); u.fat = Math.min(1, u.fat + u.runD / COND.fatRun); if (u.gait === 0) u.stam = Math.min(1, u.stam + COND.recovWalk * dt); }
    else if (!u.inV || true) u.stam = Math.min(1, u.stam + COND.recov * (G.envRecov || 1) * dt * (1 - 0.6 * u.fat) * (u.sup > 0.3 ? 0.4 : 1) * (u.rest ? 1.5 : 1));
    u.runD = 0;
    // --- fatigue ---
    if (fire < 3) u.fat = Math.min(1, u.fat + COND.fatFight * dt);
    else if (!moving && fire > 8) { const base = (u.baseT = (u.baseT || 0) - dt) <= 0 ? (u.baseT = 2, u.atBase = condBase(u)) : u.atBase; u.fat = Math.max(0, u.fat - COND.fatRest * dt * (base ? 3 : 1) * (u.rest ? 1.6 : 1)); }
    // --- stress ---
    u.engT = fire < 5 ? (u.engT || 0) + dt : Math.max(0, (u.engT || 0) - 2 * dt);
    let lead = false, allies = 0; forNear(u.x, u.y, 150, e => { if (e === u || e.dead || e.down || e.team !== u.team || e.kind !== 'inf') return; const d = dist(u.x, u.y, e.x, e.y); if (d < 150) allies++; if (e.def.leader && d < e.def.leader) lead = true; });
    const chiefNear = !!(q && q.chief && (q.chief === u || dist(u.x, u.y, q.chief.x, q.chief.y) < 130));
    u.strs = clamp(u.strs + dt * (0.06 * u.sup + 0.05 * (u.shock || 0) + (fire < 1.5 ? 0.008 : 0)) - (fire > 4 ? dt * 0.02 * (lead || chiefNear ? 1.6 : 1) : 0), 0, 1);
    // --- moral : une cible faite de causes nommées, vers laquelle il glisse lentement ---
    const causes = []; let tg = 0.75; const add = (v, why) => { tg += v; if (v <= -0.06) causes.push([v, why]); };
    if (q) { const live = q.members.filter(m => !m.dead && !m.down).length, peak = Math.max(q.peak || 0, live), loss = 1 - live / peak; if (loss > 0) add(-0.35 * loss, 'pertes dans l’escouade'); if (q.coh !== undefined && q.coh < 0.4) add(-0.08, q.cohWhy || 'cohésion faible'); if (!q.chief) add(-0.08, 'sans chef'); else if (chiefNear) add(0.06, ''); }
    if (u.hp < u.maxHp * 0.5) add(-0.10, 'blessé');
    if (!allies) add(-0.12, 'isolé'); else if (allies >= 3) add(0.05, '');
    if (u.def.ammo && u.ammo < u.def.ammo * 0.15) add(-0.10, 'munitions presque épuisées');
    if (lead) add(0.08, '');
    if (G.time - (u.supByT || -9) < 2) add(0.05, '');   // une unité le soutient
    add(-0.15 * u.strs, 'stress'); add(-0.10 * u.fat, 'fatigue'); if (u.engT > 60) add(-Math.min(0.12, u.engT / 600), 'combat prolongé');
    if (ptsOf[u.team] >= 3) add(0.04, ''); else if (!ptsOf[u.team] && G.time > 120) add(-0.06, 'aucun point tenu');
    tg = clamp(tg, 0, 1); u.mor += clamp(tg - u.mor, -0.008, 0.006); causes.sort((a, b) => a[0] - b[0]); u.morWhy = causes.length ? causes[0][1] : '';
    // --- panique : rare, jamais sous ordre impératif, toujours réversible ---
    if (u.mor < 0.15 && u.sup > 0.5 && G.time > (u.forceT || 0) && G.time > (u.panicT || 0) && !u.aid && !u.carry && !u.inB && stEnter(u, 'withdraw', 7)) {
      const th = threatPoint(u), a = Math.atan2(u.y - th.y, u.x - th.x), f = nearestFree(Math.floor((u.x + Math.cos(a) * 170) / CELL), Math.floor((u.y + Math.sin(a) * 170) / CELL), false);
      u.panicT = G.time + 30; u.panicUntil = G.time + 7; u.panicOrder = u.order && (u.order.type === 'move' || u.order.type === 'amove') ? u.order : null; releaseCover(u); u.path = null; u.pinned = null; if (f >= 0) u.want = { x: cellX(f), y: cellY(f) }; T.panics = (T.panics || 0) + 1;   // l'ordre n'est pas effacé : il reprend ensuite
      if (u.team === G.view && !G.observer && G.time > (T.panicSayT || 0)) { T.panicSayT = G.time + 20; say((q ? 'Escouade ' + q.name : u.def.name) + ' : un soldat panique et recule (' + (u.morWhy || 'moral au plus bas') + ')', 'bad'); G.alert = { x: u.x, y: u.y, t: G.time }; } }
    if (u.panicOrder && G.time >= (u.panicUntil || 0) && u.mor >= 0.15 && u.sup < 0.5) { const o = u.panicOrder; u.panicOrder = null; if (!u.order && !u.busy && !u.aid && dist(u.x, u.y, o.x, o.y) > 40) { u.order = o; u.want = { x: o.x, y: o.y }; u.path = null; } }   // la panique passée, l'ordre du joueur est repris
    // --- état lisible ---
    const st = stNow(u); let c, why = '';
    if (G.time < (u.panicUntil || 0)) { c = 'panique'; why = u.morWhy; }
    else if (st === 'withdraw') { c = 'repli'; why = 'escouade surclassée ou trop de pertes'; }
    else if (u.mor < 0.3 && (u.strs > 0.5 || (q && q.coh < 0.4))) { c = 'desorg'; why = u.morWhy; }
    else if (u.sup > 0.45 || u.strs > 0.6) { c = 'pression'; why = u.sup > 0.45 ? 'tirs proches' : 'stress accumulé'; }
    else if (u.stam < 0.1 || u.fat > 0.8) { c = 'epuise'; why = u.fat > 0.8 ? 'opération trop longue' : 'à bout de souffle'; }
    else if (u.stam < 0.3 || u.fat > 0.5) { c = 'fatigue'; why = u.fat > 0.5 ? 'fatigue accumulée' : 'essoufflé'; }
    else if (!moving && fire > 8 && (u.stam < 0.9 || u.fat > 0.2 || u.rest)) { c = 'recup'; why = u.atBase ? 'au repos près de la base' : 'au repos'; }
    else if (fire < 3 || u.target) c = 'engage'; else c = 'vigilant';
    u.cond = c; u.condWhy = why || '';
  }
  // alertes d'escouade, une par escouade et par minute au plus
  if (!G.observer) for (const q of G.squads) { if (q.team !== G.view || G.time < (q.condSayT || 0)) continue; const live = q.members.filter(u => !u.dead && !u.down && u.kind === 'inf'); if (live.length < 2) continue;
    const n = k => live.filter(u => u.cond === k).length; const w = n('desorg') * 2 >= live.length ? ['désorganisée', live.find(u => u.cond === 'desorg').condWhy] : n('epuise') * 2 >= live.length ? ['épuisée', 'mettez-la au repos'] : null;
    if (w) { q.condSayT = G.time + 60; say('Escouade ' + q.name + ' ' + w[0] + (w[1] ? ' : ' + w[1] : ''), 'bad'); } }
}
// Moyennes d'une escouade (ou d'un groupe) pour l'interface et pour l'IA
function condGroup(us) { const l = us.filter(u => !u.dead && !u.down && u.kind === 'inf' && u.stam !== undefined); if (!l.length) return null; const m = f => l.reduce((n, u) => n + u[f], 0) / l.length, cnt = {}; for (const u of l) cnt[u.cond] = (cnt[u.cond] || 0) + 1; let top = 'vigilant'; for (const k in cnt) if (cnt[k] > (cnt[top] || 0)) top = k;
  return { n: l.length, stam: m('stam'), fat: m('fat'), mor: m('mor'), strs: m('strs'), sup: m('sup'), top, cnt }; }
// L'IA fait tourner ses escouades : trop fatiguée ou essoufflée, une escouade souffle au lieu de repartir à l'assaut
function condTired(q) { const g = condGroup(q.members); if (!g) return false; return q.resting ? (g.fat > 0.4 || g.stam < 0.7) : (g.fat > 0.65 || g.stam < 0.2); }
