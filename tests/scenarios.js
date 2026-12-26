'use strict';
// WT.CERT.01 — Scénarios de non-régression, reproductibles.
// Chaque scénario repart d'une carte neuve (graine fixe) avec un générateur aléatoire à graine fixe,
// puis est rejoué une seconde fois : les deux passages doivent donner exactement le même état.
// Lancement : ouvrir index.html?test dans un navigateur, ou python3 tools/run_tests.py.

const WT = { MAP_SEED: 7, results: [], done: false };

WT.fresh = function (seed) {
  Math.random = mulberry32(seed);
  initGame({ seed: WT.MAP_SEED, demo: true, reveal: true });
  G.paused = true; for (const T of G.teams) T.ai = false; G.ablCrew = false; G.ablMission = false; G.ablLogRoute = false; G.ablTriage = false; G.coord = [];
  for (const u of G.units) if (u.kind !== 'struct') u.dead = true;
  G.squads = []; G.projs.length = 0;
  WT.run(0.2);
};
WT.run = function (sec) { for (let i = 0, n = Math.round(sec * 30); i < n; i++) simStep(1 / 30); };
WT.spawn = function (type, team, x, y, exact) {
  if (exact) return spawnUnit(type, team, x, y, {});
  const f = nearestFree(Math.floor(x / CELL), Math.floor(y / CELL), UNITS[type].kind === 'veh');
  return spawnUnit(type, team, cellX(f), cellY(f), {});
};
// Une ligne est-ouest sans rien qui masque ni protège, pour les scénarios qui ont besoin d'un champ de tir net
WT.openLine = function (len) {
  const hq = teamHQ(0), ok = (x, y) => { const i = cellIdx(x, y); return i >= 0 && !World.block[i] && !World.trench[i] && !World.zone[i] && !World.conceal[i]; };
  for (let dy = 0; dy < 600; dy += 24) for (const sy of [1, -1]) for (let dx = 200; dx < 900; dx += 48) {
    const x = hq.x + dx, y = hq.y + sy * dy; if (!ok(x, y) || !ok(x + len, y)) continue; const r = ray(x, y, x + len, y), r2 = ray(x + len, y, x, y);
    if (!r.blocked && r.cover === 0 && r2.cover === 0) return { x, y }; }
  return null;
};
WT.out = u => u.dead || u.down;
WT.minGap = function (us) { let m = 1e9; for (const a of us) for (const b of us) if (a !== b && !WT.out(a) && !WT.out(b)) m = Math.min(m, dist(a.x, a.y, b.x, b.y)); return Math.round(m); };
WT.hash = function () { let h = 0; for (const u of G.units) if (!u.dead) h += u.x * 3 + u.y * 7 + u.hp * 11 + u.team; return Math.round(h * 100) + ':' + G.units.filter(u => !u.dead).length + ':' + G.time.toFixed(2); };
WT.spy = function (fn) { const real = fireWeapon; fireWeapon = function (u, i, w, t) { fn(u, w, t); return real.apply(this, arguments); }; return () => { fireWeapon = real; }; };
WT.pathLen = function (p) { let L = 0; if (p) for (let i = 1; i < p.length; i++) L += dist(p[i - 1].x, p[i - 1].y, p[i].x, p[i].y); return Math.round(L); };

// Embuscade commune aux scénarios 1 et 3 : six fusiliers envoyés à découvert sur huit tireurs en place
WT.ambush = function (nFoes) {
  const hq = teamHQ(0), bx = hq.x + 520, by = hq.y + 40, us = [];
  for (let k = 0; k < 6; k++) us.push(WT.spawn('rifleman', 0, bx - 120, by - 330 + k * 16));
  const foes = []; for (let k = 0; k < (nFoes || 8); k++) { const m = WT.spawn(k < (nFoes || 8) / 2 ? 'machinegunner' : 'rifleman', 1, bx + 300, by - 360 + k * 18); m.hp = m.maxHp = 9e5; foes.push(m); }
  makeSquad(0, us); const dest = { x: bx + 330, y: by - 300 };
  for (const u of us) orderMove(u, dest.x, dest.y, 'move');
  return { us, foes, dest };
};

WT.scenarios = [
  { id: 'refus_et_ordre_imperatif', titre: 'Refus d’ordre, puis ordre impératif', seed: 101, run() {
    // l'escouade avance sous le feu ; deux hommes tombent à côté des autres (pertes imposées, pour ne pas dépendre de la chance des tireurs)
    const a = WT.ambush(6), T = G.teams[0]; for (const u of a.us) u.smoke = 0;   // sans fumigène : sinon l'écran lancé pour secourir le blessé couvre aussi l'avance, et personne n'a de raison de refuser
    WT.run(5); killUnit(a.us[0]); goDown(a.us[1]); WT.run(5);
    const refus = (T.refused || 0) + (T.withdraws || 0), vivants = a.us.filter(u => !WT.out(u));
    // ordre impératif : mêmes règles que l'interface (ordre redonné dans les 12 s)
    for (const u of vivants) { u.forceT = G.time + 25; u.refT = -99; u.shock = 0; u.st = null; if (u.sq) u.sq.holdT = 0; orderMove(u, a.dest.x, a.dest.y, 'move'); }
    const d0 = vivants.length ? Math.min(...vivants.map(u => dist(u.x, u.y, a.dest.x, a.dest.y))) : 0; let tirs = 0;
    const stop = WT.spy((u, w, t) => { if (u.team === 1 && vivants.includes(t)) tirs++; }); let d1 = d0;
    for (let i = 0; i < 180; i++) { simStep(1 / 30); for (const u of vivants) if (!WT.out(u)) d1 = Math.min(d1, dist(u.x, u.y, a.dest.x, a.dest.y)); }   // le plus près atteint, même par un soldat tombé ensuite
    stop(); const refusApres = (T.refused || 0) + (T.withdraws || 0) - refus;
    return { ok: refus >= 1 && vivants.length >= 1 && refusApres === 0 && d1 < d0 && tirs > 0,
      detail: `${refus} refus ou décrochage ; sous ordre impératif : ${refusApres} nouveau, ${vivants.length} soldats repartent (${Math.round(d0)} → ${Math.round(d1)} px du but au plus près), ${tirs} tirs ennemis reçus, ${vivants.filter(WT.out).length} tombés` };
  } },
  { id: 'autonomie_symetrique', titre: 'Autonomie identique pour les deux camps', seed: 102, run() {
    const r = [];
    for (const team of [0, 1]) {
      const hq = teamHQ(team), dir = G.teams[team].dir, bx = hq.x + dir * 520, by = hq.y + 40, us = [];
      for (let k = 0; k < 8; k++) us.push(WT.spawn(k === 6 ? 'machinegunner' : 'rifleman', team, bx + (k % 3) * 9, by + Math.floor(k / 3) * 9));
      WT.run(12); const gap = WT.minGap(us), front = dir > 0 ? Math.max(...us.map(u => u.x)) : Math.min(...us.map(u => u.x));
      const foe = WT.spawn('supply_truck', 1 - team, front + dir * 300, by, true); foe.hp = foe.maxHp = 9e5; foe.wdT = 1e9;   // cible inerte, hors de portée de fusil (250 px)
      let tirs = 0; const stop = WT.spy(u => { if (us.includes(u)) tirs++; }); WT.run(14); stop();
      r.push({ gap, tirs, ordres: us.filter(u => u.order).length }); for (const u of us.concat([foe])) u.dead = true; WT.run(0.2);
    }
    return { ok: r.every(x => x.gap >= 20 && x.tirs > 0), detail: r.map((x, i) => `camp ${i} : écart mini ${x.gap} px, ${x.tirs} tirs sans ordre`).join(' ; ') };
  } },
  { id: 'embuscade_meurtriere', titre: 'Une embuscade garde ses conséquences', seed: 103, run() {
    const a = WT.ambush(); WT.run(18); const pertes = a.us.filter(WT.out).length, arrives = a.us.filter(u => !WT.out(u) && dist(u.x, u.y, a.dest.x, a.dest.y) < 60).length;
    return { ok: pertes >= 1 && arrives === 0, detail: `${pertes} hors de combat sur 6, ${arrives} arrivé au but` };
  } },
  { id: 'riposte_blinde_en_mouvement', titre: 'Un char qui roule riposte au canon', seed: 104, run() {
    const hq = teamHQ(0), bx = hq.x + 520, by = hq.y + 240, tk = WT.spawn('tank', 0, bx - 200, by), at = WT.spawn('antiarmor', 1, bx + 260, by + 15);
    const rf = [0, 1].map(k => WT.spawn('rifleman', 1, bx + 200, by - 50 + k * 110)); orderMove(tk, bx + 700, by, 'move');
    let canon = 0; const stop = WT.spy((u, w) => { if (u === tk && w.proj && u.moving) canon++; }); WT.run(14); stop();
    return { ok: canon >= 1 && !tk.dead, detail: `${canon} coups de canon tirés en roulant ; antichar ${WT.out(at) ? 'hors de combat' : 'intact'} ; char ${tk.dead ? 'détruit' : Math.round(tk.hp) + '/' + tk.maxHp}` };
  } },
  { id: 'revelation_tireur_antichar', titre: 'Un départ de roquette dévoile le tireur', seed: 105, run() {
    // un camion (vue 280 px) ne voit pas l'antichar posté à 310 px ; après le tir, si
    const hq = teamHQ(0), bx = hq.x + 520, by = hq.y + 240, cam = WT.spawn('supply_truck', 0, bx - 45, by); cam.hp = cam.maxHp = 9e5;
    const at = WT.spawn('antiarmor', 1, bx + 260, by + 15); at.manualT = 1e9; let tShot = -1, vuAvant = false;
    const stop = WT.spy((u, w) => { if (u === at && w.proj && tShot < 0) { tShot = G.time; vuAvant = visibleTo(at, 0); } });
    for (let i = 0; i < 360 && tShot < 0; i++) simStep(1 / 30); WT.run(0.5); stop();
    const vuApres = visibleTo(at, 0);
    return { ok: tShot >= 0 && !vuAvant && vuApres, detail: tShot < 0 ? 'aucun tir en 12 s' : `tir à ${tShot.toFixed(1)} s, à ${Math.round(dist(at.x, at.y, cam.x, cam.y))} px ; vu avant le tir : ${vuAvant ? 'oui' : 'non'} ; vu une demi-seconde après : ${vuApres ? 'oui' : 'non'}` };
  } },
  { id: 'franchissement_pont', titre: 'Pose du pont et franchissement', seed: 106, run() {
    const y = 58 * CELL + 12, bl = WT.spawn('bridgelayer', 0, 70 * CELL, y), tk = WT.spawn('tank', 0, 66 * CELL, y + 10), dest = { x: 92 * CELL, y };
    const ordre = orderBridge(bl); WT.run(16); const second = orderBridge(bl);
    orderMove(bl, bl.x - 60, bl.y + 110, 'move'); orderMove(tk, dest.x, dest.y, 'move'); let yPass = -1;
    for (let i = 0; i < 900; i++) { simStep(1 / 30); if (yPass < 0 && tk.x >= 80 * CELL) yPass = tk.y; }
    const surPont = yPass >= 0 && Math.abs(yPass - y) < 2.2 * CELL;
    return { ok: bl.bridgeUsed === true && second === 'used' && surPont && tk.x > 84 * CELL,
      detail: `ordre « ${ordre} », pont ${bl.bridgeUsed ? 'posé' : 'non posé'}, second essai « ${second} » ; le char passe la rivière à la rangée ${yPass < 0 ? '—' : Math.floor(yPass / CELL)} (pont en 58, ponts fixes en 49–51 et gués en 64–67), arrive en case ${Math.round(tk.x / CELL)}` };
  } },
  { id: 'couvert_directionnel', titre: 'Un couvert ne protège que du bon côté', seed: 107, run() {
    // premier muret ou rang de sacs de sable avec une case libre à l'ouest et à l'est
    let found = null;
    for (const ob of World.obstacles) { if (!ob || !ob.low || (ob.type !== 'sandbag' && ob.type !== 'wall')) continue;
      for (const i of ob.cells) { const cx = i % GW, cy = Math.floor(i / GW); if (cx < 3 || cx > GW - 4) continue;
        const w = i - 1, e = i + 1; if (World.block[w] || World.block[e] || World.zone[w] > 0 || World.trench[w]) continue; found = { ob, w, y: cellY(i), cy }; break; }
      if (found) break; }
    if (!found) return { ok: false, detail: 'aucun muret utilisable sur la carte' };
    const px = cellX(found.w), py = found.y, face = cellCover(found.w, px + 300, py), dos = cellCover(found.w, px - 300, py);
    const r1 = ray(px + 110, py, px, py), rf = r1.cover, b1 = r1.blocked, r2 = ray(px - 110, py, px, py), rd = r2.cover;
    return { ok: face >= 0.3 && dos < 0.1 && rf > 0 && rd === 0, detail: `${found.ob.type} : couvert ${face.toFixed(2)} face à la menace, ${dos.toFixed(2)} menace dans le dos ; ligne de tir ${rf.toFixed(2)}${b1 ? ' (bloquée)' : ''} / ${rd.toFixed(2)}` };
  } },
  // ---- WT.COMBAT.01 : cohérence des engagements
  { id: 'pas_de_vue_a_travers_un_batiment', titre: 'On ne voit ni ne tire à travers un bâtiment', seed: 201, run() {
    // un bâtiment avec 150 px de terrain libre à l'ouest et à l'est, sur la même ligne
    let b = null; const libre = (x, y) => { const i = cellIdx(x, y); return i >= 0 && !World.block[i] && World.trench[i] !== 2; };
    for (const ob of World.obstacles) { if (!ob || ob.low || ob.type !== 'building') continue; let x0 = 1e9, x1 = -1e9; for (const i of ob.cells) { x0 = Math.min(x0, cellX(i)); x1 = Math.max(x1, cellX(i)); }
      const wx = x0 - 110, ex = x1 + 110; if (!libre(wx, ob.y) || !libre(ex, ob.y) || !lineFree(wx, ob.y, x0 - 30, ob.y, false) || !lineFree(x1 + 30, ob.y, ex, ob.y, false)) continue;
      if (ray(wx, ob.y, ex, ob.y).blocked) { b = { ob, wx, ex, y: ob.y }; break; } }
    if (!b) return { ok: false, detail: 'aucun bâtiment utilisable' };
    const a = WT.spawn('rifleman', 0, b.wx, b.y, true), e = WT.spawn('rifleman', 1, b.ex, b.y, true); for (const u of [a, e]) { u.manualT = 1e9; u.hp = u.maxHp = 9e5; }
    let tirs = 0, vu = false; const stop = WT.spy(() => tirs++);
    for (let i = 0; i < 150; i++) { simStep(1 / 30); if (visibleTo(e, 0) || visibleTo(a, 1)) vu = true; a.path = e.path = null; a.want = e.want = null; }
    stop(); const d = Math.round(dist(a.x, a.y, e.x, e.y));
    // contre-épreuve : même distance, en terrain dégagé, ils se voient
    a.dead = e.dead = true; const hq = teamHQ(0), a2 = WT.spawn('rifleman', 0, hq.x + 300, hq.y + 70), dT = Math.min(d, 300), e2 = WT.spawn('rifleman', 1, a2.x + dT, a2.y, true); e2.cd = [9999]; a2.cd = [9999]; e2.manualT = a2.manualT = 1e9; let temoin = false; for (let i = 0; i < 40; i++) { simStep(1 / 30); if (visibleTo(e2, 0)) temoin = true; }
    return { ok: !vu && tirs === 0 && temoin, detail: `deux fusiliers à ${d} px de part et d’autre d’un bâtiment : ${vu ? 'se voient' : 'ne se voient pas'}, ${tirs} tir ; à découvert, à ${dT} px : ${temoin ? 'se voient' : 'ne se voient pas'}` };
  } },
  { id: 'degats_a_l_impact', titre: 'Les dégâts arrivent avec la balle', seed: 202, run() {
    const hq = teamHQ(0), a = WT.spawn('machinegunner', 0, hq.x + 300, hq.y + 70), e = WT.spawn('rifleman', 1, a.x + 280, a.y, true); e.cd = [9999]; e.hp = e.maxHp = 5000; e.manualT = 1e9; a.manualT = 1e9;
    let avance = 0, tirs = 0, hp0 = e.hp; const stop = WT.spy((u, w, t) => { if (u === a) { tirs++; hp0 = t.hp; } });
    let tTir = -1, tDeg = -1, dTir = 0;
    for (let i = 0; i < 300 && tDeg < 0; i++) { const before = e.hp, n0 = tirs; simStep(1 / 30); if (tirs > n0 && tTir < 0) { tTir = G.time; dTir = dist(a.x, a.y, e.x, e.y); if (e.hp < before) avance++; } if (e.hp < before && tDeg < 0) tDeg = G.time; if (tDeg < 0 && tirs > n0) tTir = tTir; }
    stop(); const vol = dTir / 1250;
    return { ok: tDeg > 0 && avance === 0 && tDeg - tTir >= 0, detail: `premier tir à ${tTir.toFixed(2)} s à ${Math.round(dTir)} px (vol ≈ ${vol.toFixed(2)} s), premiers dégâts à ${tDeg.toFixed(2)} s ; dégâts appliqués au départ du coup : ${avance}` };
  } },
  { id: 'lance_roquettes_a_l_arret', titre: 'Un lance-roquettes ne tire pas en courant', seed: 203, run() {
    const hq = teamHQ(0), bx = hq.x + 520, by = hq.y + 240, tk = WT.spawn('tank', 1, bx + 120, by - 20); tk.cd = tk.cd.map(() => 9999); tk.hp = tk.maxHp = 9e5;
    const at = WT.spawn('antiarmor', 0, bx - 220, by + 60); orderMove(at, bx + 40, by + 200, 'move');
    let enCourant = 0, arret = 0; const stop = WT.spy((u, w) => { if (u === at && w.proj) { if (u.moving) enCourant++; else arret++; } }); WT.run(16); stop();
    return { ok: enCourant === 0 && arret >= 1, detail: `${enCourant} roquette tirée en mouvement, ${arret} tirée(s) une fois arrêté` };
  } },
  { id: 'riposte_sur_tireur_invisible', titre: 'Celui qui vous touche se dévoile', seed: 204, run() {
    const L = WT.openLine(420); if (!L) return { ok: false, detail: 'aucune ligne dégagée de 420 px' };
    const v = WT.spawn('rifleman', 0, L.x, L.y, true), sn = WT.spawn('sniper', 1, L.x + 420, L.y, true); v.hp = v.maxHp = 9e5; v.manualT = 1e9; sn.manualT = 1e9;
    let vuAvant = false, tHit = -1, vuApres = false; const hp0 = v.hp;
    for (let i = 0; i < 600 && tHit < 0; i++) { const pre = visibleTo(sn, 0); simStep(1 / 30); if (v.hp < hp0) { tHit = G.time; vuAvant = pre; } v.path = null; v.want = null; }
    simStep(1 / 30); vuApres = visibleTo(sn, 0);
    return { ok: tHit > 0 && !vuAvant && vuApres, detail: tHit < 0 ? 'aucun coup au but en 20 s' : `tireur d’élite à ${Math.round(dist(v.x, v.y, sn.x, sn.y))} px (vue du fusilier 330) : invisible avant le coup, ${vuApres ? 'repéré' : 'toujours invisible'} juste après` };
  } },
  { id: 'personne_debout_sous_le_feu', titre: 'Personne ne reste debout à découvert sous le feu', seed: 205, run() {
    // une escouade mixte avance le long de la route vers trois mitrailleuses ; au bout de 8 s et de 14 s on compte ceux qui sont debout, immobiles, sans abri
    const hq = teamHQ(0), bx = hq.x + 420, by = hq.y, us = [];
    ['rifleman', 'rifleman', 'rifleman', 'machinegunner', 'antiarmor', 'medic'].forEach((t, k) => us.push(WT.spawn(t, 0, bx - 40 - (k % 2) * 18, by - 20 + k * 9)));
    const foes = [0, 1, 2].map(k => { const m = WT.spawn('machinegunner', 1, bx + 330, by - 40 + k * 40); m.hp = m.maxHp = 9e5; return m; });
    const q = makeSquad(0, us); squadAdvance(q, bx + 330, by, 'amove');
    const debout = () => us.filter(u => !WT.out(u) && !u.inB && !u.prone && !u.moving && !u.coverGo && !u.aid && !u.carry && !(u.def.medic && u.healT) && u.inCover < 0.3 && World.zone[cellIdx(u.x, u.y)] < 0.3 && G.time - u.fireT < 2);
    WT.run(8); const a = debout().map(u => u.type); WT.run(6); const b = debout().map(u => u.type);
    return { ok: a.length === 0 && b.length === 0, detail: `debout à découvert sous le feu : ${a.length} à 8 s${a.length ? ' (' + a.join(', ') + ')' : ''}, ${b.length} à 14 s${b.length ? ' (' + b.join(', ') + ')' : ''} ; hors de combat ${us.filter(WT.out).length}/6` };
  } },
  { id: 'accrochage_au_pont', titre: 'Accrochage au pont : on s’abrite ou on se plaque au sol', seed: 206, run() {
    // deux escouades envoyées sécuriser le pont central, comme le fait l'IA ; on relève chaque seconde ceux qui restent debout, immobiles, sans abri, sous le feu
    const cx = 80 * CELL, cy = 50 * CELL, mk = (team, dir) => { const us = []; ['rifleman', 'rifleman', 'rifleman', 'rifleman', 'machinegunner', 'antiarmor', 'medic'].forEach((t, k) => us.push(WT.spawn(t, team, cx - dir * (330 + (k % 2) * 20), cy - 30 + k * 10)));
      const q = makeSquad(team, us); squadAdvance(q, cx - dir * 40, cy, 'amove', { r: 108 }); return us; };
    const A = mk(0, 1), B = mk(1, -1), all = A.concat(B);
    const debout = () => all.filter(u => !WT.out(u) && !u.inB && !u.prone && !u.moving && !u.coverGo && !u.aid && !u.carry && !(u.def.medic && u.healT) && u.inCover < 0.3 && World.zone[cellIdx(u.x, u.y)] < 0.3 && G.time - u.fireT < 1.5);
    let max = 0, somme = 0, n = 0; const qui = {};
    for (let sec = 0; sec < 40; sec++) { WT.run(1); if (sec < 5) continue; const d = debout(); max = Math.max(max, d.length); somme += d.length; n++; for (const u of d) qui[u.type] = (qui[u.type] || 0) + 1; }
    return { ok: max <= 1 && somme / n < 0.06, detail: `debout à découvert sous le feu : ${(somme / n).toFixed(2)} en moyenne, ${max} au pire, sur 14 soldats et 35 relevés${Object.keys(qui).length ? ' (' + Object.keys(qui).map(k => k + ' ' + qui[k]).join(', ') + ')' : ''} ; hors de combat ${all.filter(WT.out).length}/14 (${all.filter(u => u.dead).length} tués, ${all.filter(u => !u.dead && u.down).length} blessés à terre), décrochages ${(G.teams[0].withdraws || 0) + (G.teams[1].withdraws || 0)}, fumigènes ${(G.teams[0].smokes || 0) + (G.teams[1].smokes || 0)}, distance moyenne entre les deux escouades ${Math.round(Math.abs(A.filter(u => !u.dead).reduce((s, u) => s + u.x, 0) / Math.max(1, A.filter(u => !u.dead).length) - B.filter(u => !u.dead).reduce((s, u) => s + u.x, 0) / Math.max(1, B.filter(u => !u.dead).length)))} px` };
  } },
  { id: 'fumigene_coupe_le_tir', titre: 'Un fumigène coupe la vue et le tir', seed: 207, run() {
    const L = WT.openLine(300); if (!L) return { ok: false, detail: 'aucune ligne dégagée' };
    const us = [0, 1, 2].map(k => WT.spawn('rifleman', 0, L.x, L.y - 16 + k * 16, true)), mg = WT.spawn('machinegunner', 1, L.x + 280, L.y, true); mg.hp = mg.maxHp = 9e5; mg.manualT = 1e9;
    for (const u of us) { u.manualT = 1e9; u.hp = u.maxHp = 9e5; u.cd = [9999]; }
    let avant = 0, pendant = 0, apres = 0, phase = 0; const stop = WT.spy(u => { if (u !== mg) return; if (phase === 0) avant++; else if (phase === 1) pendant++; else apres++; });
    const fige = () => { for (const u of us.concat([mg])) { u.path = null; u.want = null; u.coverGo = false; } };
    for (let i = 0; i < 180; i++) { simStep(1 / 30); fige(); }
    const seuls = (G.teams[0].smokes || 0) > 0, lance = seuls || popSmoke(us[1], mg); if (!G.smokes.length) popSmoke(us[0], mg); for (let i = 0; i < 30; i++) { simStep(1 / 30); fige(); }   // une seconde pour que l'écran se forme
    phase = 1; const vuPendant0 = G.time; let vu = false; for (let i = 0; i < 300; i++) { simStep(1 / 30); fige(); if (i > 30 && us.some(u => visibleTo(u, 1))) vu = true; }
    phase = 2; while (G.smokes.length && G.time < vuPendant0 + 40) { simStep(1 / 30); fige(); } for (let i = 0; i < 180; i++) { simStep(1 / 30); fige(); }
    stop();
    return { ok: lance && avant > 0 && pendant === 0 && !vu && apres > 0, detail: `fumigène ${seuls ? 'lancé par les soldats eux-mêmes' : lance ? 'lancé sur demande' : 'refusé'} ; tirs de la mitrailleuse : ${avant} avant, ${pendant} pendant l’écran, ${apres} après sa dissipation ; soldats vus à travers : ${vu ? 'oui' : 'non'}` };
  } },
  // ---- WT.AI.01 : machine à états et décrochage
  { id: 'priorites_des_etats', titre: 'Un état prioritaire n’est pas interrompu', seed: 301, sansRejeu: true, run() {
    const hq = teamHQ(0), u = WT.spawn('rifleman', 0, hq.x + 300, hq.y + 60), v = WT.spawn('rifleman', 0, hq.x + 340, hq.y + 60), w = WT.spawn('rifleman', 0, hq.x + 380, hq.y + 60), r = {};
    r.esquive = stEnter(u, 'dodge', 2.5); r.abriPendantEsquive = stEnter(u, 'cover', 3); r.refusPendantEsquive = stEnter(u, 'refuse', 8); r.etat = stNow(u);
    v.forceT = G.time + 25; r.force = ['refuse', 'pinned', 'cover', 'withdraw'].map(s => stEnter(v, s, 3)).join(','); r.forceEsquive = stEnter(v, 'dodge', 2.5);
    w.aid = { phase: 'drag' }; r.secoursBase = stNow(w); r.esquiveEnPortant = stEnter(w, 'dodge', 2.5); w.aid = null;
    WT.run(3); r.apres = stNow(u);
    const ok = r.esquive && !r.abriPendantEsquive && !r.refusPendantEsquive && r.etat === 'dodge' && r.force === 'false,false,false,false' && r.forceEsquive && r.secoursBase === 'aid' && !r.esquiveEnPortant && r.apres === 'idle';
    return { ok, detail: `pendant une esquive : abri ${r.abriPendantEsquive ? 'accepté' : 'refusé'}, refus d’ordre ${r.refusPendantEsquive ? 'accepté' : 'refusé'} ; sous ordre impératif : refus/cloué/abri/décrochage ${r.force === 'false,false,false,false' ? 'tous bloqués' : r.force}, esquive ${r.forceEsquive ? 'permise' : 'bloquée'} ; en tirant un blessé : esquive ${r.esquiveEnPortant ? 'permise' : 'bloquée'} ; 3 s plus tard : ${r.apres}` };
  } },
  { id: 'decrochage_d_escouade', titre: 'Surclassée, une escouade décroche derrière un fumigène', seed: 302, run() {
    const L = WT.openLine(260); if (!L) return { ok: false, detail: 'aucune ligne dégagée' };
    const us = [0, 1, 2, 3, 4].map(k => WT.spawn('rifleman', 0, L.x - (k % 2) * 16, L.y - 30 + k * 15, true)), foes = [];
    for (let k = 0; k < 10; k++) { const e = WT.spawn(k < 3 ? 'machinegunner' : 'rifleman', 1, L.x + 250 + (k % 2) * 18, L.y - 70 + k * 15, true); e.manualT = 1e9; foes.push(e); }
    const q = makeSquad(0, us), fx = foes.reduce((s, e) => s + e.x, 0) / 10, d0 = Math.round(us.reduce((s, u) => s + Math.abs(fx - u.x), 0) / 5);
    let tWd = -1, vus = 0; for (let i = 0; i < 30 * 25; i++) { simStep(1 / 30); if (tWd < 0 && G.teams[0].withdraws) tWd = G.time; }
    const viv = us.filter(u => !WT.out(u)), d1 = viv.length ? Math.round(viv.reduce((s, u) => s + dist(u.x, u.y, fx, L.y), 0) / viv.length) : 0; for (const u of viv) if (visibleTo(u, 1)) vus++;
    return { ok: tWd > 0 && viv.length >= 2 && d1 > d0 + 100, detail: tWd < 0 ? `pas de décrochage en 25 s ; ${us.filter(WT.out).length}/5 hors de combat` : `5 contre 10 : décrochage à ${tWd.toFixed(1)} s, fumigènes ${G.teams[0].smokes || 0} ; distance à l’ennemi ${d0} → ${d1} px ; ${us.filter(WT.out).length}/5 hors de combat, ${vus} survivant(s) encore en vue de l’ennemi` };
  } },
  { id: 'ordre_imperatif_et_obus', titre: 'Ordre impératif : pas de refus, mais on esquive toujours un obus', seed: 303, run() {
    const L = WT.openLine(300); if (!L) return { ok: false, detail: 'aucune ligne dégagée' };
    const us = [0, 1, 2, 3].map(k => WT.spawn('rifleman', 0, L.x + (k % 2) * 20, L.y - 20 + k * 14, true)); for (const u of us) { u.forceT = G.time + 30; orderMove(u, L.x + 300, L.y, 'move'); }
    WT.run(1.5); const c = { x: us.reduce((s, u) => s + u.x, 0) / 4 + 40, y: L.y }, b0 = G.fsm.to.dodge || 0;
    G.projs.push({ kind: 'arty', spr: 'shell', x: c.x - 600, y: c.y, sx: c.x - 600, sy: c.y, tx: c.x, ty: c.y, team: 1, owner: null, dmg: 240, ap: 2, splash: 76, t: 0, T: 2.2, trail: 0 });
    WT.run(4); const esq = (G.fsm.to.dodge || 0) - b0, T = G.teams[0]; WT.run(6);
    const av = Math.round(Math.max(...us.filter(u => !u.dead).map(u => u.x - L.x), 0));
    return { ok: esq >= 1 && !(T.refused > 0) && av > 120, detail: `${esq} esquive(s) sous ordre impératif, ${T.refused || 0} refus, ${us.filter(WT.out).length}/4 hors de combat, le plus avancé a progressé de ${av} px vers le but` };
  } },
  { id: 'vehicule_se_replie', titre: 'Un blindé très touché se replie, sauf ordre impératif', seed: 304, run() {
    const L = WT.openLine(300); if (!L) return { ok: false, detail: 'aucune ligne dégagée' }; const r = []; G.ablCrew = true;   // on mesure la décision de repli, pas les pertes d'équipage (scénario « equipage_sieges »)
    const tr = WT.spawn('repair_truck', 0, L.x, L.y, true), f2 = WT.spawn('machinegunner', 1, L.x + 200, L.y, true); f2.manualT = 1e9; f2.hp = f2.maxHp = 9e5; tr.hp = tr.maxHp = 9e4; let camion = 0, replis = 0; const w0 = G.teams[0].vehWd || 0;
    for (let i = 0; i < 240; i++) { simStep(1 / 30); f2.path = null; f2.want = null; f2.coverGo = false; camion = Math.max(camion, Math.round(dist(tr.x, tr.y, f2.x, f2.y) - 200)); } replis = (G.teams[0].vehWd || 0) - w0;
    tr.dead = true; f2.dead = true; WT.run(0.3);
    for (const force of [false, true]) {
      const tk = WT.spawn('tank', 0, L.x, L.y, true), foe = WT.spawn('tank', 1, L.x + 290, L.y, true); foe.hp = foe.maxHp = 9e5; foe.wdT = 1e9; foe.flankT = 1e9; tk.hp = tk.maxHp * 0.4; tk.bailRoll = true; if (force) tk.forceT = G.time + 40;
      const x0 = tk.x; let etat = ''; for (let i = 0; i < 30 * 9; i++) { simStep(1 / 30); if (stNow(tk) === 'withdraw') etat = 'withdraw'; if (tk.hp < tk.maxHp * 0.2) tk.hp = tk.maxHp * 0.2; }
      r.push({ recul: Math.round(dist(tk.x, tk.y, foe.x, foe.y) - 290), etat, mort: tk.dead }); tk.dead = true; foe.dead = true; WT.run(0.3);
    }
    return { ok: r[0].etat === 'withdraw' && r[0].recul > 120 && r[1].etat === '' && r[1].recul < 60 && replis >= 1 && camion > 60,
      detail: `char à 40 % pris à partie : recule de ${r[0].recul} px ; le même sous ordre impératif : ${r[1].etat ? 'se replie' : 'tient'} (${r[1].recul} px) ; camion atelier sous le feu : ${replis} repli, s’éloigne jusqu’à ${camion} px` };
  } },
  { id: 'vehicule_initiative', titre: 'Sans ordre, un blindé s’avance à portée de ce qu’il voit', seed: 305, run() {
    const L = WT.openLine(420); if (!L) return { ok: false, detail: 'aucune ligne dégagée' };
    const apc = WT.spawn('apc', 0, L.x, L.y, true), foe = WT.spawn('supply_truck', 1, L.x + 345, L.y, true); foe.hp = foe.maxHp = 9e5; foe.wdT = 1e9; apc.manualT = 0;
    let tirs = 0; const stop = WT.spy(u => { if (u === apc) tirs++; }); WT.run(14); stop(); const d = Math.round(dist(apc.x, apc.y, foe.x, foe.y)), ecart = Math.round(dist(apc.x, apc.y, L.x, L.y));
    return { ok: tirs > 0 && d < 310 && ecart < 250, detail: `cible à 345 px (portée de la mitrailleuse 300) : le blindé avance de ${ecart} px, finit à ${d} px et tire ${tirs} fois, sans ordre` };
  } },
  { id: 'a_l_abri_mais_muet', titre: 'À l’abri sans pouvoir tirer : on gagne un poste de tir', seed: 306, run() {
    // un bâtiment entre trois fusiliers et un ennemi repéré par un éclaireur allié : ils doivent le contourner pour tirer, sans ordre
    let b = null; const libre = (x, y) => { const i = cellIdx(x, y); return i >= 0 && !World.block[i] && World.trench[i] !== 2; };
    for (const ob of World.obstacles) { if (!ob || ob.low || ob.type !== 'building') continue; let x0 = 1e9, x1 = -1e9; for (const i of ob.cells) { x0 = Math.min(x0, cellX(i)); x1 = Math.max(x1, cellX(i)); }
      const wx = x0 - 60, ex = x1 + 150; if (!libre(wx, ob.y) || !libre(ex, ob.y) || !libre(wx, ob.y + 20) || !libre(wx, ob.y - 20)) continue; if (ray(wx, ob.y, ex, ob.y).blocked) { b = { wx, ex, y: ob.y }; break; } }
    if (!b) return { ok: false, detail: 'aucun bâtiment utilisable' };
    const us = [-20, 0, 20].map(dy => WT.spawn('rifleman', 0, b.wx, b.y + dy, true)), foe = WT.spawn('supply_truck', 1, b.ex, b.y, true); foe.hp = foe.maxHp = 9e5; foe.wdT = 1e9;
    const d0 = Math.round(dist(us[1].x, us[1].y, foe.x, foe.y)), masque0 = us.filter(u => ray(u.x, u.y, foe.x, foe.y).blocked).length;
    let tirs = 0, t1 = -1; const stop = WT.spy(u => { if (us.includes(u)) { tirs++; if (t1 < 0) t1 = G.time; } });
    for (let i = 0; i < 30 * 25; i++) { simStep(1 / 30); foe.seenAt[0] = G.time + 1; }   // tenu en vue par un observateur
    stop(); const voient = us.filter(u => !ray(u.x, u.y, foe.x, foe.y).blocked && dist(u.x, u.y, foe.x, foe.y) <= 250).length, ecart = Math.round(Math.max(...us.map(u => dist(u.x, u.y, b.wx, b.y))));
    return { ok: masque0 === 3 && voient >= 2 && tirs > 0 && ecart < 280, detail: `ennemi à ${d0} px derrière un bâtiment, ${masque0}/3 masqués au départ ; après 25 s : ${voient}/3 à portée avec vue, premier tir à ${t1 < 0 ? '—' : t1.toFixed(1) + ' s'}, ${tirs} tirs, déplacement maximal ${ecart} px` };
  } },
  // ---- WT.VEH.01 : dégâts localisés
  { id: 'degats_localises', titre: 'Le côté touché compte, et un organe cassé se répare', seed: 501, run() {
    const hq = teamHQ(0), bx = hq.x + 400, by = hq.y + 260, r = {}, real = Math.random;
    for (const [nom, dx, dy] of [['avant', 200, 0], ['flanc', 0, 200], ['arriere', -200, 0]]) {   // le char regarde vers l'est ; même coup, trois directions
      const tk = WT.spawn('tank', 0, bx, by, true); tk.ang = 0; const src = WT.spawn('tank', 1, bx + dx, by + dy, true); Math.random = () => 0.99;   // pas d'avarie pour comparer les seuls dégâts
      const h0 = tk.hp; damage(tk, 200, src, false); r[nom] = Math.round(h0 - tk.hp); r['z' + nom] = tk.lastZone; Math.random = real; tk.dead = true; src.dead = true; WT.run(0.1);
    }
    // avarie imposée : chenille coupée par un coup de flanc
    const tk = WT.spawn('tank', 0, bx, by, true); tk.ang = 0; const src = WT.spawn('tank', 1, bx, by + 200, true); src.cd = src.cd.map(() => 9999); Math.random = (() => { let n = 0; return () => (n++ === 0 ? 0.9 : 0.1); })(); damage(tk, 200, src, false); Math.random = mulberry32(501);   // caisse touchée (pas la tourelle), puis avarie
    r.immob = tk.immob === true; src.dead = true; orderMove(tk, bx - 300, by, 'move'); WT.run(6); r.bouge = Math.round(dist(tk.x, tk.y, bx, by));
    const at = WT.spawn('repair_truck', 0, bx - 60, by + 50); let tRep = -1; for (let i = 0; i < 30 * 20 && tRep < 0; i++) { simStep(1 / 30); if (!tk.immob) tRep = i / 30; }
    orderMove(tk, bx - 300, by, 'move'); WT.run(8); r.repart = Math.round(dist(tk.x, tk.y, bx, by));
    return { ok: r.zavant === 'front' && r.zflanc === 'side' && r.zarriere === 'rear' && r.avant < r.flanc && r.flanc < r.arriere && r.immob && r.bouge < 12 && tRep > 0 && r.repart > 120,
      detail: `même coup de 200 : ${r.avant} de face, ${r.flanc} de flanc, ${r.arriere} par l’arrière ; chenille coupée : le char bouge de ${r.bouge} px en 6 s ; camion atelier : réparé en ${tRep.toFixed(1)} s, puis le char parcourt ${r.repart} px` };
  } },
  { id: 'zones_trajectoire_tourelle', titre: 'Trajectoire réelle, tourelle à part, véhicules non blindés', seed: 502, run() {
    const hq = teamHQ(0), bx = hq.x + 400, by = hq.y + 260, real = Math.random, r = {};
    const tk = WT.spawn('tank', 0, bx, by, true); tk.ang = 0; tk.tur = Math.PI; const src = WT.spawn('tank', 1, bx + 200, by, true); src.cd = src.cd.map(() => 9999);
    Math.random = () => 0.99; let h = tk.hp; damage(tk, 200, src, false, { x: bx - 200, y: by }); r.traj = tk.lastZone + ' ' + Math.round(h - tk.hp);   // tireur devant, mais le coup arrive par derrière
    Math.random = (() => { let n = 0; return () => (n++ === 0 ? 0.2 : 0.99); })(); h = tk.hp; damage(tk, 200, src, false, { x: bx - 200, y: by }); r.tour = tk.lastZone + ' ' + Math.round(h - tk.hp);   // tourelle retournée vers l'arrière : elle présente sa face
    h = tk.hp; Math.random = () => 0.99; damage(tk, 200, src, true, 'top'); r.top = tk.lastZone + ' ' + Math.round(h - tk.hp); damage(tk, 100, src, true, 'mine'); r.mine = tk.lastZone;
    const tr = WT.spawn('supply_truck', 0, bx, by + 120, true); tr.ang = 0; tr.wdT = 1e9; h = tr.hp; Math.random = () => 0.1; damage(tr, 60, src, false, { x: bx, y: by + 320 }); r.camion = tr.lastZone + ' ' + Math.round(h - tr.hp) + (tr.immob ? ' immobilisé' : ' roule');
    Math.random = real;
    return { ok: r.traj === 'rear 290' && r.tour === 'tfront 130' && r.top === 'top 240' && r.mine === 'belly' && r.camion === 'side 60 immobilisé',
      detail: `tireur devant, obus arrivé par derrière : ${r.traj} ; tourelle tournée vers le coup : ${r.tour} ; obus d’artillerie : ${r.top} ; mine : ${r.mine} ; camion touché de flanc : ${r.camion}` };
  } },
  { id: 'antichar_cherche_le_flanc', titre: 'Face à un char, l’antichar gagne le flanc avant de tirer', seed: 503, run() {
    const L = WT.openLine(300); if (!L) return { ok: false, detail: 'aucune ligne dégagée' };
    const tk = WT.spawn('tank', 1, L.x + 250, L.y, true); tk.ang = Math.PI; tk.cd = tk.cd.map(() => 9999); tk.hp = tk.maxHp = 9e5; tk.wdT = 1e9; tk.manualT = 1e9; tk.autoT = 1e9;
    const at = WT.spawn('antiarmor', 0, L.x, L.y, true), zones = {}; const z0 = hitZone(tk, at, null, true); at.ammo = 999; let hp = tk.hp, tirs = 0; const stop = WT.spy((u, w) => { if (u === at && w.proj) tirs++; });
    for (let i = 0; i < 30 * 60; i++) { simStep(1 / 30); tk.ang = Math.PI; tk.path = null; tk.want = null; tk.order = null; if (tk.hp < hp) { hp = tk.hp; zones[tk.lastZone] = (zones[tk.lastZone] || 0) + 1; } }
    stop(); const z1 = hitZone(tk, at, null, true), fl = G.teams[0].flanks || 0;
    const caisse = (zones.side || 0) + (zones.rear || 0), plaque = zones.front || 0, tour = (zones.tfront || 0) + (zones.tside || 0) + (zones.trear || 0);
    return { ok: z0 === 'front' && z1 !== 'front' && fl >= 1 && tirs >= 1 && caisse >= 1 && plaque === 0, detail: `parti de face, l’antichar finit côté ${HIT_ZONE[z1].nom} (${fl} manœuvre) ; ${tirs} roquettes en 60 s ; coups au but : ${caisse} dans le flanc ou l’arrière de la caisse, ${plaque} dans la plaque avant, ${tour} dans la tourelle (qui, elle, suit le tireur)` };
  } },
  { id: 'char_cherche_le_flanc', titre: 'Char contre char : on cherche le flanc', seed: 504, run() {
    const L = WT.openLine(340); if (!L) return { ok: false, detail: 'aucune ligne dégagée' };
    const foe = WT.spawn('tank', 1, L.x + 320, L.y, true); foe.ang = Math.PI; foe.cd = foe.cd.map(() => 9999); foe.hp = foe.maxHp = 9e5; foe.wdT = 1e9; foe.manualT = 1e9; foe.autoT = 1e9; foe.flankT = 1e9;
    const tk = WT.spawn('tank', 0, L.x, L.y, true), z0 = hitZone(foe, tk, null, true), zones = {}; let hp = foe.hp;
    for (let i = 0; i < 30 * 40; i++) { simStep(1 / 30); foe.ang = Math.PI; foe.path = null; foe.want = null; foe.order = null; if (foe.hp < hp) { hp = foe.hp; zones[foe.lastZone] = (zones[foe.lastZone] || 0) + 1; } }
    const z1 = hitZone(foe, tk, null, true), fl = G.teams[0].flanks || 0, caisse = (zones.side || 0) + (zones.rear || 0);
    return { ok: z0 === 'front' && z1 !== 'front' && fl >= 1 && caisse >= 1, detail: `parti de face à 320 px, le char finit côté ${HIT_ZONE[z1].nom} (${fl} manœuvre) ; coups au but : ${caisse} dans le flanc ou l’arrière de la caisse, ${zones.front || 0} dans la plaque avant, ${(zones.tfront || 0) + (zones.tside || 0) + (zones.trear || 0)} dans la tourelle` };
  } },
  { id: 'convoi_detruit', titre: 'Un camion de convoi détruit : chargement perdu, la partie continue', seed: 505, run() {
    const T = G.teams[0]; T.ai = false; T.pending = 80; T.convT = 0.1; const s0 = T.supply; WT.run(0.5);
    const l = G.units.find(u => u.def.convoy && u.team === 0); if (!l) return { ok: false, detail: 'aucun camion parti' };
    const charge = Math.round(l.haul); killUnit(l); WT.run(3);
    return { ok: charge >= 80 && l.dead && Math.round(T.supply - s0) === 0, detail: `camion parti avec ${charge} de ravitaillement, détruit en route : ${Math.round(T.supply - s0)} livré, simulation poursuivie sans erreur` };
  } },
  // ---- WT.UI.01 : lisibilité tactique
  { id: 'apercu_et_orientation', titre: 'L’aperçu ne donne aucun ordre ; l’orientation choisie est respectée', seed: 401, run() {
    const L = WT.openLine(300); if (!L) return { ok: false, detail: 'aucune ligne dégagée' };
    const us = [0, 1, 2, 3, 4, 5].map(k => WT.spawn('rifleman', 0, L.x - 10 + (k % 2) * 14, L.y - 30 + k * 12, true)), q = makeSquad(0, us); q.formation = 'line'; WT.run(0.5);
    G.sel = us.slice(); const avant = us.map(u => (u.order ? 1 : 0) + ':' + Math.round(u.x) + ':' + Math.round(u.y)).join('|');
    const P = previewSlots(us, L.x + 220, L.y, 0), apres = us.map(u => (u.order ? 1 : 0) + ':' + Math.round(u.x) + ':' + Math.round(u.y)).join('|');
    // ligne orientée vers l'est (angle 0) : les places s'étalent du nord au sud, pas d'ouest en est
    const sx = Math.max(...P.slots.map(s => s.x)) - Math.min(...P.slots.map(s => s.x)), sy = Math.max(...P.slots.map(s => s.y)) - Math.min(...P.slots.map(s => s.y));
    groupMove(us, L.x + 220, L.y, 'move', 0); const gardee = q.adv && q.adv.ang === 0; WT.run(14);
    const ex = Math.max(...us.map(u => u.x)) - Math.min(...us.map(u => u.x)), ey = Math.max(...us.map(u => u.y)) - Math.min(...us.map(u => u.y)); G.sel = [];
    const ecart = Math.round(Math.max(...us.map(u => Math.min(...P.slots.map(s => dist(u.x, u.y, s.x, s.y))))));
    return { ok: P.slots.length === 6 && avant === apres && sy > sx * 2 && gardee && ey > ex * 1.5 && ecart < 70,
      detail: `${P.slots.length} places pour 6 soldats, aucun ordre donné par l’aperçu : ${avant === apres ? 'oui' : 'non'} ; aperçu étalé de ${Math.round(sy)} px en largeur pour ${Math.round(sx)} en profondeur ; à l’arrivée ${Math.round(ey)} × ${Math.round(ex)} px, chacun à moins de ${ecart} px d’une place annoncée` };
  } },
  // ---- Ajouts : drones pilotés, consignes, renforts, quatre camps
  { id: 'drone_et_operateur', titre: 'Un drone a un pilote ; sans lui, la liaison est perdue', seed: 701, run() {
    const hq = teamHQ(0), op = WT.spawn('droneop', 0, hq.x + 200, hq.y), op2 = WT.spawn('droneop', 0, hq.x + 240, hq.y + 30);
    const ds = [0, 1, 2, 3].map(i => { const d = spawnUnit('fixed_drone', 0, hq.x + 260, hq.y - 40 - i * 12, { home: { x: hq.x + 300, y: hq.y } }); d.needOp = true; linkDrone(d); return d; });
    const parOp = [op, op2].map(o => ds.filter(d => d.op === o).length).join('+'); WT.run(2); const vivants0 = ds.filter(d => !d.dead).length;
    killUnit(op); WT.run(2); const repris = ds.filter(d => !d.dead && d.op === op2).length;   // le second opérateur reprend ce qu'il peut (trois au plus)
    killUnit(op2); WT.run(7); const apres = ds.filter(d => !d.dead).length;
    return { ok: vivants0 === 4 && repris === 3 && apres === 0, detail: `4 drones répartis ${parOp} entre deux opérateurs ; premier opérateur tué : ${repris} repris par le second (3 au plus) ; second tué : ${apres} drone encore en vol après 7 s` };
  } },
  { id: 'feu_retenu', titre: 'Feu retenu : on ne tire que si l’on est touché', seed: 702, run() {
    const L = WT.openLine(200); if (!L) return { ok: false, detail: 'pas de ligne dégagée' };
    const us = [-16, 0, 16].map(dy => WT.spawn('rifleman', 0, L.x, L.y + dy, true)), foe = WT.spawn('supply_truck', 1, L.x + 180, L.y, true); foe.hp = foe.maxHp = 9e5; foe.wdT = 1e9;
    let tirs = 0; const stop = WT.spy(u => { if (us.includes(u)) tirs++; });
    for (const u of us) u.holdFire = true; WT.run(6); const retenu = tirs;
    for (const u of us) u.holdFire = false; WT.run(6); stop();
    return { ok: retenu === 0 && tirs > 3, detail: `cible à 180 px, en vue : ${retenu} tir en 6 s de feu retenu, puis ${tirs} tirs en 6 s de feu libre` };
  } },
  { id: 'completer_escouade', titre: 'Compléter une escouade : les manquants partent du QG', seed: 703, run() {
    const hq = teamHQ(0), T = G.teams[0], ms = UNITS.team_fire.members.map((t, i) => WT.spawn(t, 0, hq.x + 260 + i * 14, hq.y + 60)), q = makeSquad(0, ms); q.type = 'team_fire';
    killUnit(ms[0]); killUnit(ms[2]); pruneSquads(); const manque = squadMissing(q).map(t => UNITS[t].name).join(', '), prix = squadMissing(q).reduce((n, t) => n + UNITS[t].cost, 0);
    T.supply = 1000; const n = reinforceSquad(q), paye = 1000 - T.supply; WT.run(10);
    const types = q.members.map(m => m.type).sort().join(','), voulu = UNITS.team_fire.members.slice().sort().join(','), loin = Math.round(Math.max(...q.members.map(m => dist(m.x, m.y, ms[1].x, ms[1].y))));
    return { ok: n === 2 && paye === prix && types === voulu && squadMissing(q).length === 0, detail: `manquaient : ${manque} ; ${n} renforts pour ${paye} (prix ${prix}) ; l’escouade retrouve sa dotation ; le plus éloigné est à ${loin} px après 10 s` };
  } },
  { id: 'quatre_camps', titre: 'Escarmouche : quatre camps, drapeaux et élimination', seed: 704, run() {
    Math.random = mulberry32(704); initGame({ seed: WT.MAP_SEED, demo: true, reveal: true, mode: 'skirmish' }); G.paused = true; for (const T of G.teams) T.ai = false;
    const qg = G.teams.map(T => !!teamHQ(T.id)).filter(Boolean).length, ecart = Math.round(Math.min(...G.teams.flatMap(A => G.teams.filter(B => B.id > A.id).map(B => dist(teamHQ(A.id).x, teamHQ(A.id).y, teamHQ(B.id).x, teamHQ(B.id).y)))));
    const p = G.points[2]; for (const u of G.units) if (u.kind !== 'struct') u.dead = true; G.squads = []; WT.run(0.2);
    for (let i = 0; i < 3; i++) WT.spawn('rifleman', 2, p.x + i * 14, p.y + 20); WT.spawn('rifleman', 3, p.x - 30, p.y - 20);
    for (const u of G.units) if (u.kind === 'inf') u.holdFire = true;
    WT.run(40); const o1 = p.owner; for (const u of G.units) if (u.team === 2 && u.kind === 'inf' && dist(u.x, u.y, p.x, p.y) < 200) killUnit(u);
    for (let i = 0; i < 3; i++) WT.spawn('rifleman', 3, p.x + i * 14, p.y - 30).holdFire = true; WT.run(60); const o2 = p.owner;
    killUnit(teamHQ(1)); WT.run(2.5); const elim = !G.teams[1].alive && !G.over;
    killUnit(teamHQ(2)); killUnit(teamHQ(3)); WT.run(2.5);
    return { ok: qg === 4 && o1 === 2 && o2 === 3 && elim && G.over && G.over.winner === 0, detail: `4 QG, les plus proches à ${ecart} px ; point C pris par le camp ${TEAM_NAMES[o1] || o1} (3 contre 1), puis repris par ${TEAM_NAMES[o2] || o2} ; rouge éliminé sans finir la partie ; dernier debout : ${TEAM_NAMES[G.over ? G.over.winner : 0]}` };
  } },
  { id: 'capitulation', titre: 'Un camp IA sans point et surclassé capitule ; à forces égales, non', seed: 706, run() {
    const hq = teamHQ(0); for (let i = 0; i < 10; i++) WT.spawn('rifleman', 0, hq.x + 200 + i * 14, hq.y); for (let i = 0; i < 9; i++) WT.spawn('rifleman', 1, teamHQ(1).x - 200 - i * 14, teamHQ(1).y);
    for (const p of G.points) { p.owner = 0; p.cap = 0; p.prog = 1; } G.teams[1].ai = true; G.teams[1].firstWave = 1e9; G.cheat.freeze = true;
    G.time = 560; WT.run(200); const tient = !!teamHQ(1) && !G.over;   // 9 contre 10 : il se bat encore
    for (const u of G.units.filter(u => u.team === 1 && u.kind === 'inf').slice(0, 7)) killUnit(u); WT.run(4);
    const T1 = G.teams[1], pertes = T1.lost, rendus = T1.surrendered;
    return { ok: tient && G.teams[1].gaveUp && G.over && G.over.winner === 0 && pertes === 7 && rendus >= 2, detail: `pertes au combat ${pertes}, rendus ${rendus} (ceux qui déposent les armes, blessés et camions compris, ne sont pas comptés comme pertes) ; sans aucun point depuis plus de trois minutes : à 9 contre 10 le camp rouge continue ; réduit à 2 contre 10, il capitule et la partie se termine (vainqueur : ${G.over ? TEAM_NAMES[G.over.winner] : 'aucun'})` };
  } },
  { id: 'capitulation_delais_et_joueur', titre: 'Capitulation : pas avant la neuvième minute, et jamais le joueur', seed: 708, run() {
    const mk = () => { const hq = teamHQ(0); for (let i = 0; i < 10; i++) WT.spawn('rifleman', 0, hq.x + 200 + i * 14, hq.y); for (let i = 0; i < 2; i++) WT.spawn('rifleman', 1, teamHQ(1).x - 200 - i * 14, teamHQ(1).y); for (const u of G.units) u.holdFire = true; G.cheat.freeze = true; G.teams[1].firstWave = 1e9; };
    mk(); for (const p of G.points) { p.owner = 0; p.cap = 0; p.prog = 1; } G.teams[1].ai = true; G.time = 200;
    let tCap = -1; for (let i = 0; i < 700 && tCap < 0; i++) { WT.run(1); if (G.teams[1].gaveUp) tCap = Math.round(G.time); }
    // même situation retournée : c'est le joueur (camp bleu, non mené par l'IA) qui est sans point et surclassé
    WT.fresh(708); const hq1 = teamHQ(1); for (let i = 0; i < 10; i++) WT.spawn('rifleman', 1, hq1.x - 200 - i * 14, hq1.y); for (let i = 0; i < 2; i++) WT.spawn('rifleman', 0, teamHQ(0).x + 200 + i * 14, teamHQ(0).y);
    for (const u of G.units) u.holdFire = true; G.cheat.freeze = true; for (const p of G.points) { p.owner = 1; p.cap = 1; p.prog = 1; } G.teams[0].ai = false; G.teams[1].ai = true; G.teams[1].firstWave = 1e9; G.time = 560; WT.run(400);
    const joueur = !G.teams[0].gaveUp && !!teamHQ(0) && !G.over;
    return { ok: tCap >= 720 && tCap <= 730 && joueur, detail: `camp IA à 2 contre 10 sans aucun point dès la 4e minute : il capitule à ${tCap} s, soit 9 min (début du décompte) + 3 min sans point ; joueur dans la même situation pendant 400 s après la 9e minute : ${joueur ? 'ne capitule pas, la partie continue' : 'CAPITULE'}` };
  } },
  { id: 'secours_sous_le_feu', titre: 'Un blessé à découvert : on couvre, on enfume, on le tire à l’abri', seed: 707, run() {
    const L = WT.openLine(300); if (!L) return { ok: false, detail: 'aucune ligne dégagée' };
    const us = ['rifleman', 'rifleman', 'rifleman', 'rifleman', 'machinegunner', 'antiarmor'].map((ty, k) => WT.spawn(ty, 0, L.x - 10 - (k % 2) * 14, L.y - 40 + k * 16, true)), q = makeSquad(0, us);
    const foes = [-30, 30].map(dy => { const f = WT.spawn('machinegunner', 1, L.x + 275, L.y + dy, true); f.hp = f.maxHp = 9e5; f.manualT = 1e9; f.holdPos = true; return f; });
    WT.run(4); const v = us[1]; v.x = L.x + 42; v.y = L.y; goDown(v); v.hitFrom = foes[0]; v.lastHitT = G.time; const x0 = v.x, t0 = G.time;
    let tAid = -1, tDrag = -1, tStab = -1, tMort = -1, tRel = -1, recul = 0, tirs = 0, tirsAvant = 0, fum0 = G.smokes.length, fum = 0, aides = new Set(); const stop = WT.spy(u => { if (us.includes(u) && u !== v) tirs++; });
    for (let i = 0; i < 100; i++) { WT.run(0.5); const t = +(G.time - t0).toFixed(1);
      for (const u of us) if (u.aid && u.aid.t === v) { aides.add(u.id); if (tAid < 0) tAid = t; }
      if (v.carrier && tDrag < 0) tDrag = t; if (v.stab && tStab < 0) { tStab = t; recul = Math.round(x0 - v.x); } if (v.dead && tMort < 0) tMort = t; if (!v.dead && !v.down && tRel < 0) tRel = t; fum = Math.max(fum, G.smokes.length - fum0);
      if (i === 19) tirsAvant = tirs; if (v.dead || tRel >= 0 || (v.stab && !v.carrier && i > 60)) break; }
    stop(); const pertes = us.filter(u => u !== v && WT.out(u)).length;
    return { ok: !v.dead && tAid >= 0 && tAid <= 6 && tStab > 0 && recul >= 15 && tirsAvant >= 8 && pertes <= 2,
      detail: `blessé à 42 px devant l’escouade, deux mitrailleuses à 230 px : secours parti à ${tAid} s, pris en charge à ${tDrag} s, ${v.dead ? 'mort à ' + tMort + ' s' : tStab > 0 ? 'stabilisé à ' + tStab + ' s' : 'non stabilisé'}${tRel >= 0 ? ', remis debout par son camarade à ' + tRel + ' s (aucun infirmier à portée)' : ''}, tiré de ${recul} px vers l’arrière ; ${tirsAvant} tirs de couverture dans les 10 premières secondes, ${fum} fumigène(s), ${aides.size} sauveteur(s), ${pertes} autre(s) hors de combat sur 5` };
  } },
  { id: 'secours_retenu_sous_le_feu', titre: 'On attend l’accalmie : personne ne sort à découvert sous le feu sans écran ni abri', seed: 709, run() {
    const L = WT.openLine(300); if (!L) return { ok: false, detail: 'aucune ligne dégagée' };
    const us = ['rifleman', 'rifleman', 'rifleman', 'rifleman', 'machinegunner'].map((ty, k) => WT.spawn(ty, 0, L.x - 10 - (k % 2) * 14, L.y - 32 + k * 16, true)); makeSquad(0, us);
    const foes = [-30, 30].map(dy => { const f = WT.spawn('machinegunner', 1, L.x + 275, L.y + dy, true); f.hp = f.maxHp = 9e5; f.manualT = 1e9; f.holdPos = true; return f; });
    const sansFumee = () => { for (const u of G.units) u.smoke = 0; G.smokes.length = 0; };   // ni fumigène en poche, ni écran déjà en place, dans aucun camp
    sansFumee(); WT.run(4); sansFumee(); const v = us[1]; v.y = L.y; let nu = false;
    for (const dx of [60, 75, 90, 105, 50, 120]) { v.x = L.x + dx; v.hitFrom = foes[0]; if (!aidScreened(v)) { nu = true; break; } }   // un emplacement vraiment à découvert
    goDown(v); v.hitFrom = foes[0]; v.lastHitT = G.time; v.crawled = 999;   // il ne rampe pas : on teste la règle, pas la reptation
    const x0 = v.x, d0 = Math.round(Math.min(...us.filter(u => u !== v).map(u => dist(u.x, u.y, v.x, v.y))));
    let sorties = 0, corde = false, pris = false, relevesSousFeu = 0; const h0 = G.teams[0].aidHeld || 0;
    for (let i = 0; i < 24; i++) { WT.run(0.5); sansFumee(); relevesSousFeu++;   // douze secondes sous le feu
      for (const r of us) if (r.aid && r.aid.t === v) { pris = true; if (r.aid.phase === 'rope') corde = true; else if (r.aid.phase === 'go' && dist(r.x, r.y, v.x, v.y) > 45 && !aidScreened(v) && aidHot(r, v)) sorties++; } }
    const retenus = (G.teams[0].aidHeld || 0) - h0, touches = us.filter(u => u !== v && WT.out(u)).length, vivant = !v.dead;
    for (const f of foes) { f.holdFire = true; f.target = null; f.noGun = true; } let tAid = -1; const t1 = G.time;   // l'ennemi cesse vraiment le feu, même s'il est encore pris à partie
    for (let i = 0; i < 40 && tAid < 0; i++) { WT.run(0.5); if (us.some(u => u.aid && u.aid.t === v) || v.stab || !v.down) tAid = +(G.time - t1).toFixed(1); }
    return { ok: nu && sorties === 0 && retenus > 0 && (!pris || corde) && touches <= 1 && (v.dead || (tAid >= 0 && tAid <= 10)),
      detail: `blessé à découvert à ${d0} px du camarade le plus proche, deux mitrailleuses à 200 px, aucun fumigène nulle part : en 12 s de feu, ${sorties} sortie à découvert, ${retenus} départs retenus${corde ? ', halé à la corde depuis un abri' : ''}, ${touches} autre(s) touché(s) ; ${vivant ? 'le feu cesse : secours parti ' + tAid + ' s plus tard' : 'le blessé est mort avant l’accalmie'}` };
  } },
  { id: 'sauvegarde_reprise', titre: 'Sauvegarder, continuer, recharger : la partie reprend à l’identique', seed: 710, run() {
    Math.random = mulberry32(710); initGame({ seed: WT.MAP_SEED, demo: true, reveal: true }); G.paused = false; for (const T of G.teams) T.firstWave = 4;
    WT.run(170); const json = JSON.stringify(Save.make()), t0 = G.time, n0 = G.units.filter(u => !u.dead).length, sq0 = G.squads.length, dec0 = World.decals.length;
    Math.random = mulberry32(4242); WT.run(70); const hA = WT.hash(), nA = G.units.filter(u => !u.dead).length, killsA = G.teams.map(T => T.kills).join('/');
    Save.apply(JSON.parse(json)); const tL = G.time, nL = G.units.filter(u => !u.dead).length, refs = G.units.every(u => u.def === UNITS[u.type]) && G.squads.every(q => q.members.every(m => G.units.includes(m) && (m.dead || m.sq === q))) && G.byId.size > 0;
    Math.random = mulberry32(4242); WT.run(70); const hB = WT.hash(), killsB = G.teams.map(T => T.kills).join('/');
    return { ok: hA === hB && tL === t0 && nL === n0 && refs && killsA === killsB && nA > 10 && dec0 > 0,
      detail: `partie IA contre IA sauvegardée à ${Math.round(t0)} s (${n0} unités, ${sq0} escouades, ${dec0} traces au sol, ${(json.length / 1024).toFixed(0)} Ko) ; 70 s de plus, puis rechargement et les mêmes 70 s : état final ${hA === hB ? 'identique' : 'DIFFÉRENT (' + hA + ' / ' + hB + ')'}, neutralisations ${killsA} et ${killsB}, liens entre objets ${refs ? 'intacts' : 'CASSÉS'}` };
  } },
  { id: 'carburant', titre: 'Carburant : on consomme en roulant, la panne sèche immobilise, un camion refait le plein', seed: 711, run() {
    const hq = teamHQ(0), L = WT.openLine(700) || { x: hq.x + 900, y: hq.y }, tk = WT.spawn('tank', 0, L.x, L.y, true), cap = UNITS.tank.fuel; tk.manualT = 1e9;
    const plein = tk.fuel === cap || tk.fuel === undefined; orderMove(tk, L.x + 600, L.y); WT.run(25); const parcouru = Math.round(dist(tk.x, tk.y, L.x, L.y)), conso = Math.round(cap - tk.fuel);
    tk.fuel = 40; orderMove(tk, L.x, L.y); WT.run(6); const sec = !!tk.dry, x1 = tk.x; orderMove(tk, L.x, L.y); WT.run(6); const bloque = Math.round(Math.abs(tk.x - x1));
    const tirePanne = (() => { const e = WT.spawn('supply_truck', 1, tk.x + 150, tk.y, true); e.hp = e.maxHp = 9e5; e.wdT = 1e9; let n = 0; const stop = WT.spy(u => { if (u === tk) n++; }); WT.run(5); stop(); e.dead = true; return n; })();
    const tr = WT.spawn('supply_truck', 0, tk.x - 90, tk.y + 30, true), c0 = tr.cargo; WT.run(12); const repart = !tk.dry, f1 = Math.round(tk.fuel), cargo = +(c0 - tr.cargo).toFixed(1);
    orderMove(tk, tk.x + 200, tk.y); WT.run(8); const roule = Math.round(Math.abs(tk.x - x1));
    const json = JSON.stringify(Save.make()); const fS = tk.fuel; Save.apply(JSON.parse(json)); const tk2 = G.units.find(u => u.type === 'tank' && u.team === 0 && !u.dead), garde = tk2 && Math.abs(tk2.fuel - fS) < 1e-6;
    return { ok: plein && conso > parcouru * 0.9 && conso < parcouru * 1.2 && sec && bloque <= 1 && tirePanne > 0 && repart && f1 > 1000 && cargo > 0 && roule > 60 && garde,
      detail: `char, réservoir ${cap} : ${parcouru} px parcourus pour ${conso} de carburant ; à sec : immobilisé (${bloque} px malgré l’ordre), mais il tire encore (${tirePanne} tirs) ; camion de ravitaillement à côté : ${f1} rendus en 12 s contre ${cargo} de cargaison, il repart et roule ${roule} px ; niveau conservé par la sauvegarde : ${garde ? 'oui' : 'NON'}` };
  } },
  { id: 'logistique_missions', titre: 'Logistique : file et priorités, demande manuelle, danger, reprise, retour au QG, annulation', seed: 712, run() {
    const hq = teamHQ(0), T = G.teams[0], y0 = hq.y - 260, tr = WT.spawn('supply_truck', 0, hq.x + 260, y0, true); tr.cargo = tr.def.cargo;
    const sec = WT.spawn('tank', 0, hq.x + 900, y0 - 60, true), bas = WT.spawn('ifv', 0, hq.x + 560, y0 + 80, true), req = WT.spawn('apc', 0, hq.x + 700, y0 + 200, true);
    for (const v of [sec, bas, req]) { v.manualT = 1e9; v.holdPos = true; } sec.fuel = 0; sec.dry = true; bas.ammo = bas.def.ammo * 0.2; req.fuel = req.def.fuel * 0.6; req.ammo = req.def.ammo * 0.6;
    // 1. file automatique : la panne sèche passe avant les munitions basses, même plus loin
    WT.run(1.2); const premier = tr.job ? tr.job.u.type : '-', attente = tr.logWait;
    // 2. demande manuelle : elle passe devant
    const nReq = logRequest(0, [req]); logDrop(tr, 0); WT.run(1.2); const manuel = tr.job && tr.job.u === req && tr.job.manual;
    // 3. annulation manuelle de la demande
    logCancelRequest(0, [req]); const annule = !tr.job && !(T.logReq || []).length; req.fuel = req.def.fuel; req.ammo = req.def.ammo; WT.run(1.2); const reprend = tr.job ? tr.job.u.type : '-';
    // 4. danger sur la route : mission suspendue, puis reprise une fois la zone dégagée
    let foe = null, tDanger = -1, tReprise = -1, recul = 0, fin = -1; const t0 = G.time;
    for (let i = 0; i < 400 && fin < 0; i++) { WT.run(0.5); const t = +(G.time - t0).toFixed(1);
      if (!foe && dist(tr.x, tr.y, sec.x, sec.y) < 420) { foe = WT.spawn('rifleman', 1, tr.x + 150, tr.y - 90, true); foe.holdFire = true; foe.holdPos = true; foe.manualT = 1e9; foe.hp = foe.maxHp = 9e5; }
      if (foe && tDanger < 0 && tr.jobSt === 'danger') { tDanger = t; foe.xD = dist(tr.x, tr.y, foe.x, foe.y); }
      if (foe && tDanger >= 0 && !foe.dead && t - tDanger > 6) { recul = Math.round(dist(tr.x, tr.y, foe.x, foe.y) - foe.xD); foe.dead = true; }
      if (tDanger >= 0 && tReprise < 0 && foe && foe.dead && tr.jobSt !== 'danger') tReprise = t;
      if (!sec.dry && logServed(sec)) fin = t; }
    const fuelSec = Math.round(100 * sec.fuel / sec.def.fuel);
    // 5. cargaison épuisée : retour au QG puis reprise de la mission
    tr.cargo = 1; bas.ammo = 0; WT.run(1.5); const retour = tr.returning; let recharge = -1; const t1 = G.time; for (let i = 0; i < 240 && recharge < 0; i++) { WT.run(0.5); if (!tr.returning && tr.cargo > 100) recharge = +(G.time - t1).toFixed(0); }
    let servi = -1; for (let i = 0; i < 240 && servi < 0; i++) { WT.run(0.5); if (logServed(bas)) servi = 1; }
    // 6. missions automatiques coupées, et tout l'état repris par la sauvegarde
    tr.logAuto = false; sec.fuel = 0; sec.dry = true; WT.run(3); const coupe = !tr.job; tr.logAuto = true; WT.run(1.5);
    const avant = [tr.job && tr.job.u.id, tr.jobSt, tr.logAuto, Math.round(tr.cargo)].join('/'); Save.apply(JSON.parse(JSON.stringify(Save.make()))); const tr2 = G.units.find(u => u.type === 'supply_truck' && u.team === 0 && !u.dead), apres = [tr2.job && tr2.job.u.id, tr2.jobSt, tr2.logAuto, Math.round(tr2.cargo)].join('/'), lien = tr2.job && G.units.includes(tr2.job.u);
    return { ok: premier === 'tank' && attente >= 1 && nReq === 1 && manuel && annule && reprend === 'tank' && tDanger >= 0 && recul > 60 && tReprise > tDanger && fin > 0 && fuelSec >= 85 && retour && recharge >= 0 && servi > 0 && coupe && avant === apres && lien,
      detail: `file : ${premier === 'tank' ? 'la panne sèche d’abord' : premier}, ${attente} en attente ; demande manuelle : ${manuel ? 'prise avant le reste' : 'NON'} ; annulée : ${annule ? 'camion libéré' : 'NON'}, il repart vers ${reprend === 'tank' ? 'le char en panne' : reprend} ; ennemi à 175 px : mission suspendue à ${tDanger} s, le camion s’écarte de ${recul} px, reprise à ${tReprise} s une fois la zone dégagée, char servi à ${fin} s (${fuelSec} % de carburant) ; cargaison vide : retour au QG, rechargé en ${recharge} s, puis le blindé à court de munitions est servi ; missions automatiques coupées : ${coupe ? 'le camion ne bouge plus' : 'NON'} ; sauvegarde : mission ${avant === apres && lien ? 'reprise à l’identique' : 'PERDUE (' + avant + ' → ' + apres + ')'}` };
  } },
  { id: 'frappe_ne_vise_pas_les_blesses', titre: 'L’IA ne choisit pas un groupe de blessés comme cible de frappe', seed: 712, run() {
    const hq = teamHQ(0), bl = [], va = [];
    for (let i = 0; i < 8; i++) { const u = WT.spawn('rifleman', 0, hq.x + 260 + (i % 4) * 16, hq.y - 200 + Math.floor(i / 4) * 16, true); bl.push(u); }
    for (let i = 0; i < 5; i++) { const u = WT.spawn('rifleman', 0, hq.x + 260 + i * 16, hq.y + 320, true); u.holdFire = true; va.push(u); }
    for (const u of G.units) if (u.team === 0 && u.kind === 'struct') u.seenAt[1] = -1;
    for (const u of bl) { goDown(u); u.stab = true; } for (const u of va) u.holdPos = true;
    WT.run(0.3);   // la grille de voisinage se met à jour
    for (const u of bl.concat(va)) { u.seenAt[1] = G.time + 999; u.everSeen[1] = true; }
    const c1 = aiStrikeTarget(1), surValides = !!c1 && va.indexOf(c1) >= 0;
    for (const u of va) killUnit(u); const c2 = aiStrikeTarget(1), rien = !c2 || (bl.indexOf(c2) < 0 && dist(c2.x, c2.y, bl[0].x, bl[0].y) > 150);
    // la vulnérabilité reste entière : une bombe qui tombe sur eux les achève
    const avant = bl.filter(u => !u.dead).length; explode(bl[1].x, bl[1].y, 340, 4, 82, 1, null, null, false, 'top'); const apres = bl.filter(u => !u.dead).length;
    return { ok: surValides && rien && apres < avant, detail: `8 blessés stabilisés groupés et 5 soldats valides ailleurs, tous en vue : la frappe vise ${surValides ? 'les valides' : 'LES BLESSÉS'} ; valides disparus : ${rien ? 'aucune frappe sur les blessés seuls' : 'FRAPPE SUR LES BLESSÉS'} ; une bombe tombée sur eux en achève quand même ${avant - apres} sur ${avant}` };
  } },
  { id: 'blesse_remis_a_zero', titre: 'Un soldat qui tombe abandonne ordre, cible et déplacement', seed: 713, run() {
    const L = WT.openLine(300); if (!L) return { ok: false, detail: 'aucune ligne dégagée' };
    const u = WT.spawn('rifleman', 0, L.x, L.y, true), f = WT.spawn('rifleman', 1, L.x + 280, L.y, true); f.holdFire = true; f.hp = f.maxHp = 9e5;
    orderMove(u, L.x + 200, L.y); WT.run(1.5); u.target = f; u.prone = true; u.treat = 2; const enRoute = !!u.order;
    goDown(u); const net = !u.order && !u.target && !u.path && !u.want && !u.moving && !u.prone && u.treat === 0; const x0 = u.x, y0 = u.y; u.stab = true; WT.run(3); const immobile = dist(u.x, u.y, x0, y0) < 1;
    return { ok: enRoute && net && immobile, detail: `soldat en marche avec un ordre, une cible, couché, soins entamés ; il tombe : ${net ? 'ordre, cible, chemin, posture et soins remis à zéro' : 'ÉTAT CONSERVÉ'} ; stabilisé, il ${immobile ? 'ne bouge plus' : 'CONTINUE D’AVANCER'}` };
  } },
  { id: 'missions_deux_familles', titre: 'Quatre missions : deux « autonomie », deux « opération », jamais mélangées', seed: 714, run() {
    const out = [], runway = 80 + 48 * GW; let ok = true;
    for (const id of ['m_def1', 'm_def2', 'm_op1', 'm_op2']) {
      Math.random = mulberry32(714); initGame({ seed: WT.MAP_SEED, mode: id }); G.paused = false; const M = MISSIONS[id]; WT.run(20);
      const prod = TRAIN_LIST.filter(k => !denied(0, k)).length, op = M.style === 'opération', aero = World.map === 'airfield', libre = !World.block[runway];
      const bon = !!G.mission && !G.over && M.obj.length >= 2 && (op ? prod === 0 && aero && libre && G.teams[0].income === 0 : prod > 20 && !aero) && denied(1, 'rifleman') === false;
      ok = ok && bon; out.push(`${M.name} (${M.style}) : ${op ? 'force fixe, ' + prod + ' unité à produire, aérodrome' : prod + ' unités à produire, carte classique'}${bon ? '' : ' — INCOHÉRENT'}`);
    }
    const n = s => Object.values(MISSIONS).filter(M => M.style === s && !M.event).length;
    return { ok: ok && n('autonomie') === 2 && n('opération') === 2, detail: out.join(' ; ') };
  } },
  { id: 'mission_victoire_echec', titre: 'Mission : objectifs remplis = victoire, condition d’échec = défaite', seed: 715, run() {
    Math.random = mulberry32(715); initGame({ seed: WT.MAP_SEED, mode: 'm_op1' }); G.paused = false; G.cheat.freeze = true; for (const u of G.units) u.holdFire = true;
    const tenir = () => { for (const i of [0, 1, 3]) mOwn(i, 0); }; let tW = -1; for (let s = 0; s < 80 && tW < 0; s++) { tenir(); WT.run(1); if (G.over) tW = Math.round(G.time); }
    const gagne = !!G.over && G.over.winner === 0 && Object.keys(G.mission.done).length === 3;
    Math.random = mulberry32(715); initGame({ seed: WT.MAP_SEED, mode: 'm_op2' }); G.paused = false; G.cheat.freeze = true; for (const u of G.units) u.holdFire = true;
    let tL = -1; for (let s = 0; s < 110 && tL < 0; s++) { for (const i of [0, 1, 2]) mOwn(i, 1); WT.run(1); if (G.over) tL = Math.round(G.time); }
    const perdu = !!G.over && G.over.winner === 1 && /90 s/.test(G.over.why || '');
    return { ok: gagne && tW >= 60 && tW <= 64 && perdu && tL >= 90 && tL <= 93, detail: `Prise de l’aérodrome, les trois points tenus : ${gagne ? 'victoire' : 'PAS DE VICTOIRE'} à ${tW} s (une minute de tenue) ; Tenir la piste, les trois points perdus : ${perdu ? 'échec' : 'PAS D’ÉCHEC'} à ${tL} s (90 s de délai)` };
  } },
  { id: 'mission_sauvegarde', titre: 'Mission sauvegardée : carte, objectifs et renforts à l’horaire reviennent', seed: 716, run() {
    Math.random = mulberry32(716); initGame({ seed: WT.MAP_SEED, mode: 'm_op2' }); G.paused = false; WT.run(100);
    const json = JSON.stringify(Save.make()), n1 = () => G.units.filter(u => !u.dead && u.team === 1).length, av = n1();
    Math.random = mulberry32(99); WT.run(20); const hA = WT.hash(), evA = G.mission.ev, apA = n1();
    initGame({ seed: 5, mode: 'classic' }); Save.apply(JSON.parse(json)); const carte = World.map === 'airfield' && !World.block[80 + 48 * GW], etat = !!G.mission && G.mission.id === 'm_op2' && G.mission.ev === 0 && G.teams[0].noProd === true;
    Math.random = mulberry32(99); WT.run(20); const hB = WT.hash(), evB = G.mission.ev;
    return { ok: carte && etat && hA === hB && evA === 1 && evB === 1 && apA > av, detail: `sauvegarde à 100 s dans « Tenir la piste », rechargée depuis une autre partie : carte aérodrome ${carte ? 'retrouvée' : 'PERDUE'}, mission et force fixe ${etat ? 'retrouvées' : 'PERDUES'} ; le renfort ennemi de 110 s arrive une seule fois (${av} puis ${apA} unités) ; état identique 20 s plus tard : ${hA === hB ? 'oui' : 'NON'}` };
  } },
  { id: 'logistique_tableau', titre: 'Tableau logistique : état, priorités, affectation, envoi direct, coupure, historique, sauvegarde', seed: 717, run() {
    const hq = teamHQ(0), T = G.teams[0]; G.cheat.freeze = true; for (const u of G.units) if (u.team === 0 && u.kind !== 'struct') killUnit(u); WT.run(0.2);
    const tk = WT.spawn('tank', 0, hq.x + 620, hq.y - 160), inf = [0, 1, 2, 3].map(k => WT.spawn('rifleman', 0, hq.x + 620 + k * 14, hq.y + 180, true)), sq = makeSquad(0, inf), sq2 = makeSquad(0, [0, 1].map(k => WT.spawn('rifleman', 0, hq.x + 300 + k * 14, hq.y + 260, true)));
    tk.fuel = tk.def.fuel * 0.2; for (const u of inf) u.ammo = u.def.ammo * 0.2; for (const u of G.units) u.holdFire = true;
    const c1 = WT.spawn('supply_truck', 0, hq.x + 250, hq.y), c2 = WT.spawn('supply_truck', 0, hq.x + 250, hq.y + 60);
    const S0 = logSummary(0), etat = S0.trucks.length === 2 && S0.short === 2 && S0.needs[0].p >= 100 && S0.needCargo > 0 && S0.depots >= 1;
    // priorité : à besoin comparable, le carburant ou les munitions passent devant selon le réglage
    T.logPrio = 'fuel'; const qf = logQueue(c1)[0].job; T.logPrio = 'ammo'; const qa = logQueue(c1)[0].job; const prio = qf.u === tk && qa.sq === sq; T.logPrio = 'equil';
    // coupure générale : plus aucune mission automatique
    T.logAutoOff = true; WT.run(3); const coupe = !c1.job && !c2.job; T.logAutoOff = false;
    // affectation : le camion 2 ne sert que l'escouade désignée ; envoi direct : le camion 1 change de destination
    logAssign(c2, sq2); WT.run(2); const affecte = c2.logFor === sq2 && (!c2.job || c2.job.sq === sq2) && logQueue(c2).every(q => q.job.sq === sq2);
    logSend(c1, tk); const d1 = c1.job && c1.job.u === tk; logSend(c1, inf[0]); const d2 = c1.job && c1.job.sq === sq && c1.job.manual && T.logReq.filter(r => r.sq === sq).length === 1;
    const json = JSON.stringify(Save.make()); WT.run(60); const livre = (T.logHist || []).some(r => /escouade/.test(r.to) && r.manual) && inf.every(u => u.ammo >= u.def.ammo * 0.8);
    Save.apply(JSON.parse(json)); const T2 = G.teams[0], k1 = G.units.find(u => u.def.supply && u.job), k2 = G.units.find(u => u.def.supply && u.logFor);
    const sauve = !!k1 && k1.job.manual && !!k2 && G.squads.includes(k2.logFor) && T2.logPrio === 'equil';
    return { ok: etat && prio && coupe && affecte && d1 && d2 && livre && sauve, detail: `état : ${S0.trucks.length} camions, ${S0.short} en pénurie, besoins ${S0.needCargo} ${etat ? '' : '— FAUX'} ; priorité carburant → ${qf.u === tk ? 'le char' : 'AUTRE'}, priorité munitions → ${qa.sq === sq ? 'l’escouade' : 'AUTRE'} ; automatique coupé pour tous : ${coupe ? 'aucune mission' : 'MISSION LANCÉE'} ; camion affecté : ${affecte ? 'ne sert que son escouade' : 'SERT AILLEURS'} ; envoi direct puis changement de destination : ${d1 && d2 ? 'oui' : 'NON'} ; livraison inscrite à l’historique : ${livre ? 'oui' : 'NON'} ; mission, affectation et priorité après rechargement : ${sauve ? 'retrouvées' : 'PERDUES'}` };
  } },
  { id: 'logistique_comptes', titre: 'Stocks des dépôts, quantités livrées, rien ne se crée ni ne se perd', seed: 718, run() {
    Math.random = mulberry32(718); initGame({ seed: WT.MAP_SEED, demo: true, reveal: true }); G.paused = false; for (const T of G.teams) T.firstWave = 4; WT.run(260); if (G.over || !teamHQ(0)) return { ok: false, detail: 'partie finie avant la mesure' };
    const c = [0, 1].map(t => logCheck(t)), err = Math.max(...c.map(x => Math.max(Math.abs(x.depots), Math.abs(x.camions)))), T = G.teams[0], h = (T.logHist || []).concat(G.teams[1].logHist || []), qte = h.filter(r => r.ammo + r.fuel > 0).length;
    const hq = teamHQ(0); G.cheat.freeze = true; G.teams[0].convT = 9999; for (const u of G.units) if (u.team === 0 && u.def.convoy) u.haul = 0, killUnit(u); logLed(0).lostStock += hq.stock; hq.stock = 0; const tr = WT.spawn('supply_truck', 0, hq.x + 120, hq.y + 110); logLed(0).lost += tr.cargo; tr.cargo = 0; tr.returning = true; WT.run(4); const vide = tr.cargo === 0; depotAdd(hq, 300); WT.run(4); const repris = tr.cargo > 0 && Math.abs(logCheck(0).depots) < 0.01 && Math.abs(logCheck(0).camions) < 0.01;
    const json = JSON.stringify(Save.make()), st = teamHQ(0).stock; Save.apply(JSON.parse(json)); const st2 = teamHQ(0).stock, ck2 = logCheck(0).depots, sauve = Math.abs(st2 - st) < 1e-6 && Math.abs(ck2) < 0.01;
    return { ok: err < 0.01 && c[0].led.loaded + c[1].led.loaded > 0 && qte >= 1 && vide && repris && sauve, detail: `4 min 20 de partie IA contre IA : entré ${Math.round(c[0].led.in)} / ${Math.round(c[1].led.in)}, chargé par les camions ${Math.round(c[0].led.loaded)} / ${Math.round(c[1].led.loaded)}, livré ${Math.round(c[0].led.given)} / ${Math.round(c[1].led.given)}, perdu ${Math.round(c[0].led.lost)} / ${Math.round(c[1].led.lost)} ; écart comptable maximal ${err.toFixed(4)} ; ${h.length} livraisons à l’historique dont ${qte} avec quantités ; dépôt vide : ${vide ? 'le camion ne charge rien' : 'CHARGE QUAND MÊME'}, puis ${repris ? 'il charge dès qu’un convoi arrive' : 'NE REPART PAS'} ; stock après rechargement : ${sauve ? 'identique' : 'PERDU ' + st + ' → ' + st2 + ', écart ' + ck2}` };
  } },
  { id: 'endurance_fatigue', titre: 'Souffle et fatigue : marche, course, sprint, charge, repos — et personne n’en meurt', seed: 719, run() {
    const L = WT.openLine(700) || WT.openLine(500); if (!L) return { ok: false, detail: 'aucune ligne dégagée' }; const len = 420;
    const go = (ty, mode, hurt) => { const u = WT.spawn(ty, 0, L.x, L.y + (mode === 'walk' ? 30 : mode === 'sprint' ? -30 : 0) + (hurt ? 60 : 0) + (ty !== 'rifleman' ? 90 : 0), true); u.holdFire = true; condInit(u); if (hurt) u.hp = u.maxHp * 0.4; orderMove(u, u.x + len, u.y); if (mode === 'walk') u.order.spd = u.def.speed * 0.6; let t = 0; while (t < 40 && dist(u.x, u.y, L.x + len, u.y) > 12) { if (mode === 'sprint') u.sprintT = G.time + 1; WT.run(0.5); t += 0.5; } return { u, t, s: u.stam }; };
    const w = go('rifleman', 'walk'), r = go('rifleman', 'run'), s = go('rifleman', 'sprint'), h = go('machinegunner', 'run'), b = go('rifleman', 'run', true);
    const allures = w.s > r.s && r.s > s.s && s.t < r.t && r.t < w.t, charge = h.s < r.s && b.s < r.s;
    // à bout de souffle : plus de sprint, allure réduite ; 40 s d'arrêt : le souffle revient
    const u = r.u; u.stam = 0.05; const v0 = condSpeed(u), sp = condCanSprint(u); orderStop(u); WT.run(45); const revenu = u.stam > 0.9;
    // fatigue : baisse la précision, se récupère lentement, plus vite près du QG ; jamais mortelle
    const hq = teamHQ(0), f1 = WT.spawn('rifleman', 0, hq.x + 900, hq.y + 300, true), f2 = WT.spawn('rifleman', 0, hq.x + 120, hq.y + 90, true); for (const f of [f1, f2]) { condInit(f); f.fat = 0.9; f.stam = 0; f.holdFire = true; } const acc = condAcc(f1), hp0 = f1.hp; WT.run(120);
    const repos = f2.fat < f1.fat - 0.1 && f1.fat < 0.9, vivant = !f1.dead && f1.hp === hp0 && !f1.down;
    return { ok: allures && charge && v0 < 0.7 && !sp && revenu && acc < 0.9 && repos && vivant, detail: `420 px à plat, souffle restant : marche ${Math.round(w.s * 100)} % en ${w.t} s, course ${Math.round(r.s * 100)} % en ${r.t} s, sprint ${Math.round(s.s * 100)} % en ${s.t} s ; mitrailleur ${Math.round(h.s * 100)} %, soldat blessé ${Math.round(b.s * 100)} % ; à bout de souffle : allure × ${v0.toFixed(2)}, sprint ${sp ? 'ENCORE POSSIBLE' : 'impossible'}, souffle revenu après 45 s d’arrêt : ${revenu ? 'oui' : 'NON'} ; fatigue 90 % : précision × ${acc.toFixed(2)}, après 2 min de repos ${Math.round(f1.fat * 100)} % en campagne et ${Math.round(f2.fat * 100)} % près du QG ; jauges à zéro pendant 2 min : ${vivant ? 'aucun dégât' : 'DÉGÂTS'}` };
  } },
  { id: 'moral_stress_panique', titre: 'Moral : causes nommées, évolution lente, panique rare et réversible, ordre conservé', seed: 720, run() {
    const L = WT.openLine(300); if (!L) return { ok: false, detail: 'aucune ligne dégagée' };
    const us = [0, 1, 2, 3, 4, 5].map(k => WT.spawn('rifleman', 0, L.x + (k % 3) * 16, L.y + Math.floor(k / 3) * 16, true)), q = makeSquad(0, us), seul = WT.spawn('rifleman', 0, L.x - 500, L.y + 300, true); for (const u of us.concat(seul)) u.holdFire = true;
    WT.run(20); const m0 = us[0].mor, s0 = seul.mor, pourquoiSeul = seul.morWhy;
    q.peak = 6; for (const k of [3, 4, 5]) { us[k].dead = true; } WT.run(2); const m2 = us[0].mor; WT.run(40); const m40 = us[0].mor, why = us[0].morWhy;
    const lent = m0 - m2 < 0.06 && m40 < m0 - 0.1;
    // stress : monte sous la suppression, redescend au calme
    const a = us[0]; a.sup = 0.9; a.fireT = G.time; for (let i = 0; i < 20; i++) { a.sup = 0.9; a.fireT = G.time; WT.run(0.5); } const sHaut = a.strs; a.sup = 0; WT.run(40); const sBas = a.strs;
    // panique : moral au plus bas sous le feu ; l'ordre reste, et il est repris quand ça va mieux
    const f = WT.spawn('machinegunner', 1, L.x + 260, L.y, true); f.holdFire = true; f.hp = f.maxHp = 9e5; const b = us[1]; orderMove(b, L.x + 200, L.y); const ord = b.order;
    b.forceT = G.time + 5; b.mor = 0.05; b.sup = 0.9; b.fireT = G.time; b.hitFrom = f; WT.run(1); const tenu = b.cond !== 'panique' && !(G.teams[0].panics > 0);
    b.forceT = 0; let pan = false, x0 = b.x; for (let i = 0; i < 8 && !pan; i++) { b.mor = 0.05; b.sup = 0.9; b.fireT = G.time; b.hitFrom = f; WT.run(0.5); pan = b.cond === 'panique'; } const xp = b.x; WT.run(3); const recule = b.x < xp - 20;
    b.mor = 0.8; b.sup = 0; b.strs = 0; f.dead = true; let dmin = 1e9; for (let i = 0; i < 44; i++) { WT.run(0.5); dmin = Math.min(dmin, dist(b.x, b.y, ord.x, ord.y)); } const garde = dmin < 45, remis = b.cond !== 'panique' && b.cond !== 'desorg';
    return { ok: s0 < m0 && pourquoiSeul === 'isolé' && lent && /pertes/.test(why) && sHaut > 0.3 && sBas < sHaut - 0.2 && tenu && pan && recule && garde && remis && G.teams[0].panics === 1, detail: `moral à 20 s : ${m0.toFixed(2)} en escouade, ${s0.toFixed(2)} pour un soldat seul (cause : ${pourquoiSeul}) ; trois pertes sur six : ${m2.toFixed(2)} deux secondes après, ${m40.toFixed(2)} à 40 s (cause : ${why}) ; stress ${sHaut.toFixed(2)} après 10 s de suppression, ${sBas.toFixed(2)} après 40 s de calme ; moral effondré sous le feu : sous ordre impératif ${tenu ? 'il tient' : 'IL PANIQUE'}, sinon ${pan ? 'il panique' : 'RIEN'} et ${recule ? 'recule' : 'NE RECULE PAS'}, situation rétablie : ${remis ? 'il repart vers son objectif' : 'RESTE BLOQUÉ'}, ordre du joueur ${garde ? 'repris et mené au bout' : 'PERDU'}` };
  } },
  { id: 'cohesion_chef_sauvegarde', titre: 'Cohésion : chef, remplacement, regroupement ; états conservés par la sauvegarde', seed: 721, run() {
    const L = WT.openLine(300); if (!L) return { ok: false, detail: 'aucune ligne dégagée' };
    const us = [0, 1, 2, 3, 4].map(k => WT.spawn('rifleman', 0, L.x + (k % 3) * 16, L.y + Math.floor(k / 3) * 16, true)), q = makeSquad(0, us); for (const u of us) u.holdFire = true; us[2].rank = 2; us[2].xp = 9; us[3].rank = 1; us[3].xp = 4;
    WT.run(2); const chef1 = q.chief === us[2], c1 = q.coh; killUnit(us[2]); WT.run(3); const vide = !q.chief, why = q.cohWhy; WT.run(8); const chef2 = q.chief === us[3], c2 = q.coh;
    const e = us[0]; e.x = L.x - 330; e.y = L.y + 40; rebuildHash(); WT.run(2); const loin = dist(e.x, e.y, q.cx, q.cy); WT.run(25); const pres = dist(e.x, e.y, q.cx, q.cy);
    e.stam = 0.33; e.fat = 0.44; e.mor = 0.55; e.strs = 0.22; e.rest = true; const json = JSON.stringify(Save.make()); Save.apply(JSON.parse(json)); const e2 = G.units.find(u => Math.abs(u.fat - 0.44) < 1e-9), q2 = e2 && e2.sq;
    const sauve = !!e2 && e2.stam === 0.33 && e2.mor === 0.55 && e2.strs === 0.22 && e2.rest === true && !!q2 && q2.chief && G.units.includes(q2.chief) && typeof q2.coh === 'number';
    for (const u of G.units) if (u.kind === 'inf') { delete u.stam; delete u.fat; delete u.mor; delete u.strs; delete u.cond; } let err = ''; try { WT.run(3); } catch (x) { err = String(x); } const ancien = !err && G.units.filter(u => u.kind === 'inf' && !u.dead).every(u => u.stam === 1 || u.stam > 0.9);
    return { ok: chef1 && vide && why === 'sans chef' && chef2 && c2 < c1 && loin > 160 && pres < 150 && sauve && ancien, detail: `chef : ${chef1 ? 'le plus gradé' : 'AUTRE'} ; il tombe : escouade ${vide ? 'sans chef' : 'CHEF IMMÉDIAT'} pendant 8 s, puis ${chef2 ? 'le suivant en grade prend la suite' : 'PERSONNE'} ; cohésion ${Math.round(c1 * 100)} % → ${Math.round(c2 * 100)} % ; isolé à ${Math.round(loin)} px sans ordre : revenu à ${Math.round(pres)} px en 25 s ; souffle, fatigue, moral, stress, repos, chef et cohésion après rechargement : ${sauve ? 'identiques' : 'PERDUS'} ; sauvegarde sans ces champs (0.12.0) : ${ancien ? 'valeurs par défaut, aucune erreur' : 'ERREUR ' + err}` };
  } },
  { id: 'file_ordres_patrouille', titre: 'File d’ordres : étapes dans l’ordre, patrouille en boucle, annulation, sauvegarde', seed: 722, run() {
    const L = WT.openLine(520) || WT.openLine(400); if (!L) return { ok: false, detail: 'aucune ligne dégagée' };
    const us = [0, 1, 2, 3].map(k => WT.spawn('rifleman', 0, L.x + (k % 2) * 16, L.y + Math.floor(k / 2) * 16, true)), q = makeSquad(0, us); for (const u of us) u.holdFire = true;
    const P = [{ x: L.x + 170, y: L.y }, { x: L.x + 170, y: L.y + 150 }, { x: L.x + 340, y: L.y + 150 }], cen = () => { let x = 0, y = 0; for (const u of us) { x += u.x; y += u.y; } return { x: x / 4, y: y / 4 }; };
    for (const p of P) oqAdd(us, { x: p.x, y: p.y, type: 'move' }); const c = oqOf(us[0]), n0 = c ? c.pts.length : 0, seen = [];
    for (let i = 0; i < 160 && oqOf(us[0]); i++) { WT.run(0.5); const m = cen(); P.forEach((p, k) => { if (!seen.includes(k) && dist(m.x, m.y, p.x, p.y) < 45) seen.push(k); }); if (i === 12) { const json = JSON.stringify(Save.make()); Save.apply(JSON.parse(json)); us.length = 0; for (const u of G.units) if (u.team === 0 && u.type === 'rifleman' && u.oqId) us.push(u); } }
    const fin = cen(), ordre = seen.join('') === '012', arrive = dist(fin.x, fin.y, P[2].x, P[2].y) < 50 && !us[0].oqId && us.length === 4;
    // patrouille : deux allers-retours, puis un ordre direct y met fin
    const A = cen(), B = { x: A.x - 200, y: A.y }; oqPatrol(us, B.x, B.y); let legs = 0, side = 0; for (let i = 0; i < 200 && legs < 4; i++) { WT.run(0.5); const m = cen(), s = dist(m.x, m.y, B.x, B.y) < 45 ? 1 : dist(m.x, m.y, A.x, A.y) < 45 ? 2 : 0; if (s && s !== side) { side = s; legs++; } }
    const boucle = legs >= 4 && !!oqOf(us[0]) && oqOf(us[0]).loop; oqClear(us); for (const u of us) orderStop(u); q.adv = null; WT.run(3); const m1 = cen(); WT.run(6); const m2 = cen(), stop = dist(m1.x, m1.y, m2.x, m2.y) < 6 && !G.oq.length;
    return { ok: n0 === 3 && ordre && arrive && boucle && stop, detail: `trois étapes en file : passées dans l’ordre ${seen.map(k => k + 1).join(', ') || 'aucune'}, arrivée au bout : ${arrive ? 'oui' : 'NON'} (sauvegarde et rechargement en cours de route) ; patrouille : ${legs} demi-trajets, ${boucle ? 'toujours en boucle' : 'BOUCLE PERDUE'} ; file annulée et stop : ${stop ? 'le groupe s’arrête, plus aucune file' : 'IL REPART'}` };
  } },
  { id: 'depose_transport', titre: 'Transport : embarquement collectif, dépose à destination, équipage respecté', seed: 723, run() {
    const L = WT.openLine(520) || WT.openLine(400); if (!L) return { ok: false, detail: 'aucune ligne dégagée' };
    const v = WT.spawn('apc', 0, L.x, L.y), us = [0, 1, 2, 3, 4, 5].map(k => WT.spawn('rifleman', 0, L.x - 50 - (k % 3) * 14, L.y + 30 + Math.floor(k / 3) * 14, true)); for (const u of us) { u.holdFire = true; orderBoard(u, v); } v.holdFire = true;
    WT.run(14); const bord = livePax(v).length, cap = v.def.carry; oqDrop([v], L.x + 330, L.y); let t = 0; while (t < 40 && (oqOf(v) || livePax(v).length)) { WT.run(0.5); t += 0.5; }
    const arr = dist(v.x, v.y, L.x + 330, L.y), dehors = us.filter(u => !u.inV && dist(u.x, u.y, L.x + 330, L.y) < 110).length;
    v.fuel = 0; v.dry = true; const x0 = v.x; oqDrop([v], L.x, L.y); WT.run(6); const sec = Math.abs(v.x - x0) < 2;
    return { ok: bord === Math.min(6, cap) && arr < 60 && dehors === bord && sec, detail: `${bord} soldats embarqués sur ${cap} places ; ordre « déposer » à 330 px : véhicule arrivé à ${Math.round(arr)} px du point en ${t} s, ${dehors} soldats descendus sur place ; en panne sèche, le même ordre : ${sec ? 'il ne bouge pas (carburant respecté)' : 'IL ROULE QUAND MÊME'}` };
  } },
  { id: 'escouades_organisation', titre: 'Escouades : fusion, division, chef désigné, regroupement, formations et espacement', seed: 724, run() {
    const L = WT.openLine(300); if (!L) return { ok: false, detail: 'aucune ligne dégagée' };
    const mk = (n, dy) => [...Array(n)].map((_, k) => WT.spawn('rifleman', 0, L.x + (k % 4) * 16, L.y + dy + Math.floor(k / 4) * 16, true)), a = mk(6, 0), b = mk(4, 80); for (const u of a.concat(b)) u.holdFire = true;
    const qa = makeSquad(0, a), qb = makeSquad(0, b), nA = qa.name; const m = squadMerge([qa, qb]); pruneSquads(); const fus = !!m && m.name === nA && m.members.length === 10 && G.squads.filter(s => s.team === 0 && s.members.some(x => a.includes(x) || b.includes(x))).length === 1;
    const s2 = squadSplit(m), div = !!s2 && s2.members.length >= 2 && m.members.length >= 2 && s2.members.length + m.members.length === 10 && s2.members.every(x => x.sq === s2);
    const ch = m.members[m.members.length - 1]; squadSetChief(ch); WT.run(3); const garde = m.chief === ch && m.chiefSet === true; killUnit(ch); WT.run(10); const rempl = !!m.chief && m.chief !== ch && !m.chiefSet;
    const live = m.members.filter(x => !x.dead); live.forEach((x, k) => { x.x = L.x + (k % 2 ? 1 : -1) * (60 + k * 30); x.y = L.y + 40 + k * 22; }); rebuildHash(); WT.run(1); const sp0 = Math.max(...live.map(x => dist(x.x, x.y, m.chief.x, m.chief.y))); squadRegroup(m); WT.run(14); const sp1 = Math.max(...live.map(x => dist(x.x, x.y, m.chief.x, m.chief.y)));
    const w = f => { let lo = 1e9, hi = -1e9, d = 0; for (const s of formationSlots(6, f, 27)) { lo = Math.min(lo, s.ox); hi = Math.max(hi, s.ox); d = Math.max(d, s.oy); } return [Math.round(hi - lo), Math.round(d)]; };
    const F = Object.keys(FORMATIONS), formes = F.length === 6 && new Set(F.map(f => w(f).join('x'))).size === 6, dry = g => { const o = formationMove(live, L.x + 200, L.y, 'line', 'move', { dry: true, gap: g }); return Math.max(...o.map(p => p.y)) - Math.min(...o.map(p => p.y)) + Math.max(...o.map(p => p.x)) - Math.min(...o.map(p => p.x)); }, g1 = dry(1), g2 = dry(1.5);
    return { ok: fus && div && garde && rempl && sp0 > 150 && sp1 < 90 && formes && g2 > g1 * 1.3, detail: `fusion de 6 et 4 : ${fus ? 'une escouade de 10, nom conservé' : 'ÉCHEC'} ; division : ${div ? m.members.length + ' et ' + s2.members.length : 'ÉCHEC'} ; chef désigné : ${garde ? 'conservé' : 'REMPLACÉ'}, puis tombé : ${rempl ? 'le suivant prend la suite' : 'PERSONNE'} ; regroupement : le plus éloigné passe de ${Math.round(sp0)} à ${Math.round(sp1)} px du chef ; six formations distinctes (largeur × profondeur pour six : ${F.map(f => FORMATIONS[f] + ' ' + w(f).join('×')).join(', ')}) ; espacement large : emprise × ${(g2 / g1).toFixed(2)}` };
  } },
  { id: 'formation_franchissement', titre: 'Une escouade en ligne passe le pont et se reforme de l’autre côté', seed: 725, run() {
    const by = 50 * CELL + 12, x0 = WORLD_W / 2 - 300, us = [0, 1, 2, 3, 4, 5].map(k => WT.spawn('rifleman', 0, x0, by - 70 + k * 28)), q = makeSquad(0, us); q.formation = 'line'; for (const u of us) u.holdFire = true; for (const u of G.units) if (u.team === 1 && u.kind !== 'struct') killUnit(u);
    WT.run(1); const tx = WORLD_W / 2 + 300; squadAdvance(q, tx, by, 'move'); let t = 0, etroit = 1e9; while (t < 90 && (q.adv || us.some(u => u.path || u.want))) { WT.run(0.5); t += 0.5; const mid = us.filter(u => Math.abs(u.x - WORLD_W / 2) < 60); if (mid.length >= 3) etroit = Math.min(etroit, Math.max(...mid.map(u => u.y)) - Math.min(...mid.map(u => u.y))); }
    const passe = us.filter(u => u.x > WORLD_W / 2 + 120).length, larg = Math.max(...us.map(u => u.y)) - Math.min(...us.map(u => u.y)), prof = Math.max(...us.map(u => u.x)) - Math.min(...us.map(u => u.x)), mouille = us.filter(u => u.wade).length;
    return { ok: passe === 6 && etroit < 90 && larg > 90 && prof < 80 && !mouille, detail: `6 soldats en ligne (140 px de front) envoyés de l’autre côté de la rivière : ${passe} passés en ${t} s, front resserré à ${Math.round(etroit)} px sur le pont, reformé à ${Math.round(larg)} px de front pour ${Math.round(prof)} px de profondeur à l’arrivée` };
  } },
  { id: 'bataille_personnalisee', titre: 'Bataille personnalisée : armées asymétriques, factions, règles, victoire par destruction, sauvegarde', seed: 726, run() {
    const cfg = cfgClean({ map: 'airfield', mist: true, night: true, side: 0, armies: [{ fac: 0, units: { rifleman: 10, machinegunner: 2, medic: 2, tank: 2, supply_truck: 1, tos: 3, inconnu: 4 } }, { fac: 1, units: { rifleman: 3, antiarmor: 1, mrap: 2 } }], rules: { build: false, prod: false, income: false, supply: 260, win: 'force', limit: 1200, fog: true } });
    const purge = !cfg.armies[0].units.inconnu && cfg.armies[0].units.tos === 3, s0 = cfgStats(cfg.armies[0]);   // le configurateur retire ce que la faction n'a pas ; ici on vérifie le nettoyage brut puis le moteur
    delete cfg.armies[0].units.tos; delete cfg.armies[1].units.mrap; Math.random = mulberry32(726); initGame({ custom: cfg, seed: WT.MAP_SEED }); G.paused = false;
    const cnt = t => G.units.filter(u => u.team === t && !u.dead && u.kind !== 'struct' && !u.def.convoy).length, n0 = cnt(0), n1 = cnt(1), loinQG = Math.max(...G.units.filter(u => u.kind !== 'struct' && !u.def.convoy).map(u => dist(u.x, u.y, teamHQ(u.team).x, teamHQ(u.team).y))), sq0 = G.squads.filter(q => q.team === 0).length;
    const regles = G.teams[0].noProd && G.teams[1].noProd && G.teams[0].noIncome && G.teams[0].supply === 260 && denied(0, 'rifleman') && World.map === 'airfield' && Math.abs(G.visMul - 0.52) < 1e-9 && G.limit === 1200 && G.teams[0].fac === 0 && G.teams[1].fac === 1;
    WT.run(30); const sup = G.teams[0].supply, sites = G.units.filter(u => u.type === 'site').length; const json = JSON.stringify(Save.make()); initGame({ seed: 3, mode: 'classic' }); Save.apply(JSON.parse(json)); const sauve = !!G.custom && G.custom.rules.win === 'force' && World.map === 'airfield' && G.teams[0].noProd === true;
    for (const u of G.units) if (u.team === 1 && u.kind !== 'struct') killUnit(u); WT.run(2); const fin = !!G.over && G.over.winner === 0 && G.over.byForce === true && !!teamHQ(1);
    return { ok: purge && loinQG < 700 && s0.men === 14 && s0.veh === 6 && n0 === 17 && n1 === 4 && sq0 === 2 && regles && sup === 260 && !sites && sauve && fin, detail: `configuration nettoyée (type inconnu retiré) : ${s0.men} soldats, ${s0.veh} véhicules, coût ${s0.cost} ; en jeu : ${n0} unités contre ${n1}, la plus éloignée à ${Math.round(loinQG)} px de son QG, ${sq0} escouades formées ; aérodrome, brume de nuit (vue × ${G.visMul.toFixed(2)}), sans production ni convoi ni construction : ${regles ? 'règles appliquées' : 'RÈGLES NON APPLIQUÉES'}, ravitaillement resté à ${sup}, ${sites} chantier ; après rechargement : ${sauve ? 'carte et règles retrouvées' : 'PERDUES'} ; dernier combattant adverse détruit : ${fin ? 'victoire, QG adverse encore debout' : 'PAS DE VICTOIRE'}` };
  } },
  { id: 'deploiement', titre: 'Déploiement : simulation en attente, zones, obstacles, groupes, embarquement, enregistrement, lancement', seed: 727, run() {
    const mk = dep => { Math.random = mulberry32(727); initGame({ custom: cfgClean({ map: 'classic', deploy: dep, armies: [{ fac: 0, units: { rifleman: 8, machinegunner: 2, apc: 1, tank: 1 } }, { fac: 1, units: { rifleman: 6, antiarmor: 2 } }], rules: { prod: false, income: false, build: true, win: 'force' } }), seed: WT.MAP_SEED }); G.paused = false; };
    mk('manual'); const D = G.deploy, hq = teamHQ(0), eh = teamHQ(1), n0 = c => G.units.filter(u => u.team === c && u.kind !== 'struct' && !u.dead).length;
    const depart = !!D && n0(0) === 0 && n0(1) === 8 && deployLeft(0) === 12; WT.run(5); const fige = G.time === 0;
    const loin = deployPlace(0, 'rifleman', eh.x - 200, eh.y), msgZone = D.msg, mur = World.obstacles.find(o => o && o.type === 'building' && dist(o.x, o.y, hq.x, hq.y) < 900), dansMur = mur ? deployPlace(0, 'tank', mur.x, mur.y) : null, surMur = dansMur ? !World.vblock[cellIdx(dansMur.x, dansMur.y)] : true; if (dansMur) deployRemove([dansMur]);
    const L = WT.openLine(300), g = deployPlaceGroup(0, 'rifleman', 8, L.x, L.y, 0, 'line'), larg = Math.max(...g.map(u => u.y)) - Math.min(...g.map(u => u.y)), trop = deployPlace(0, 'rifleman', L.x + 60, L.y), msgPool = D.msg;
    const q = makeSquad(0, g); squadSetChief(g[3]); q.formation = 'wedge'; const v = deployPlace(0, 'apc', L.x - 80, L.y + 90), emb = deployBoard(g.slice(0, 4), v), bouge = deployMove(g.slice(4), L.x + 120, L.y + 40, 0), ang0 = g[5].ang; deployRotate([g[5]], Math.PI / 2);
    const mg = deployPlace(0, 'machinegunner', L.x - 40, L.y - 60), dup = deployDup([mg]), sac = deployStruct(0, 'sandbag', L.x + 150, L.y - 40), ret = deployRemove([dup[0]]), reste = deployLeft(0);
    const data = JSON.parse(JSON.stringify(deployExport())), vide = deployLaunch.length === 0 && true; const err0 = (() => { deployRemove(G.units.filter(u => u.team === 0 && u.kind !== 'struct')); return deployLaunch(); })();
    const imp = deployImport(data), q2 = G.squads.find(s => s.team === 0), revenu = imp === data.units.filter(r => r.t === 0).length && !!q2 && q2.formation === 'wedge' && q2.chiefSet && G.units.filter(u => u.inV).length === 4;
    const err1 = deployLaunch(), parti = !G.deploy && err1 === ''; WT.run(3); const tourne = G.time > 2.9;
    mk('sandbox'); const sb = !!G.deploy && n0(1) === 0 && G.reveal === true && G.sandbox === true, e1 = deployPlace(1, 'rifleman', teamHQ(0).x + 200, teamHQ(0).y - 120), extra = (() => { for (let i = 0; i < 9; i++) deployPlace(0, 'tank', teamHQ(0).x + 200 + i * 70, teamHQ(0).y + 200); return G.units.filter(u => u.type === 'tank').length; })();
    deployPlace(1, 'antiarmor', teamHQ(1).x - 200, teamHQ(1).y); deployLaunch(); WT.run(2); const edit = deployResume(), t1 = G.time; WT.run(3); const refige = edit && G.time === t1;
    return { ok: depart && fige && !loin && /zone/.test(msgZone) && surMur && g.length === 8 && larg > 150 && !trop && /plus de/.test(msgPool) && emb === 4 && bouge === 4 && Math.abs(g[5].ang - ang0 - Math.PI / 2) < 1e-9 && dup.length === 1 && sac === true && ret === 1 && reste === 2 && /aucun combattant/.test(err0) && revenu && parti && tourne && sb && !!e1 && extra > 1 && refige,
      detail: `manuel : armée adverse placée seule (8), la vôtre en attente (12), temps arrêté : ${fige ? 'oui' : 'NON'} ; placement près du QG adverse : ${loin ? 'ACCEPTÉ' : 'refusé (' + msgZone + ')'} ; char sur un bâtiment : ${surMur ? 'décalé sur une case libre ou refusé' : 'POSÉ DANS LE MUR'} ; 8 fusiliers en ligne (${Math.round(larg)} px de front), le 9ᵉ : ${trop ? 'ACCEPTÉ' : 'refusé (' + msgPool + ')'} ; ${emb} embarqués d’office, ${bouge} déplacés en formation, rotation, duplication, sacs de sable, retrait : reste ${reste} à déployer ; lancement sans combattant : ${err0 ? 'refusé' : 'ACCEPTÉ'} ; déploiement enregistré puis rechargé : ${revenu ? 'positions, escouade, chef, formation et passagers retrouvés' : 'INCOMPLET (' + imp + ')'} ; lancement : ${parti && tourne ? 'la simulation démarre' : 'ÉCHEC'} ; sandbox : placement libre des deux camps, ${extra} chars pour 1 prévu, reprise de l’édition en cours de partie : ${refige ? 'temps de nouveau arrêté' : 'NON'}` + ([dup.length === 1, sac === true, ret === 1, sb, !!e1].every(Boolean) ? '' : ' — DÉTAIL ' + [dup.length, sac, ret, sb, !!e1, G.deploy && G.deploy.msg].join('/')) };
  } },
  { id: 'couvert_dynamique', titre: 'Couvert dynamique : caisse de véhicule, épave, géométrie, invalidation, ordre « à couvert »', seed: 728, run() {
    const L = WT.openLine(420) || WT.openLine(300); if (!L) return { ok: false, detail: 'aucune ligne dégagée' }; const T = G.teams[0];
    // même soldat, même mitrailleuse à 250 px : à découvert, puis derrière un blindé ami à l'arrêt, puis sur le côté du blindé
    { let ok = -1; for (let s = 0; s <= 240 && ok < 0; s += 12) { const nu0 = y => { const i = cellIdx(L.x + s, y); return i >= 0 && !World.block[i] && World.zone[i] === 0 && cellCover(i, L.x + s + 250, L.y) === 0; }; if (nu0(L.y) && nu0(L.y + 70) && nu0(L.y - 40) && nu0(L.y + 38)) ok = s; } if (ok < 0) return { ok: false, detail: 'aucun emplacement nu sur la ligne' }; L.x += ok; }   // un endroit sans aucun abri naturel
    const essai = (tank, dy, libre) => { WT.fresh(728); const sx = L.x, sy = L.y + (dy || 0), s = WT.spawn('rifleman', 0, sx, sy, true), f = WT.spawn('machinegunner', 1, L.x + 250, L.y, true); s.holdFire = true; s.hp = s.maxHp = 1e6; f.hp = f.maxHp = 1e6; f.holdPos = true; let v = null; if (tank) { v = WT.spawn('tank', 0, L.x + 34, L.y); v.holdFire = true; v.hp = v.maxHp = 1e7; }
      WT.run(0.6); const cov = s.inCover; if (libre) { s.holdPos = true; return { s, v, cov }; } for (let k = 0; k < 80; k++) { s.x = sx; s.y = sy; s.path = null; s.want = null; s.prone = false; s.proneT = 0; s.coverGo = false; WT.run(0.5); } return { perte: Math.round(1e6 - s.hp), cov, s, v, f }; };   // position imposée, debout : seule la géométrie change
    const nu = essai(false), der = essai(true), cote = essai(true, 70);
    // laissé libre à côté du char, il vient de lui-même s'abriter derrière la caisse
    const li = essai(true, 70, true); WT.run(10); const venu = dist(li.s.x, li.s.y, li.v.x, li.v.y) < 85 && li.s.inCover >= 0.6, venuD = Math.round(dist(li.s.x, li.s.y, li.v.x, li.v.y)) + ' px du char, couvert ' + li.s.inCover.toFixed(2);
    // le char s'en va : l'abri disparaît, le soldat le constate et réagit
    const x0 = li.s.x, y0 = li.s.y; orderMove(li.v, L.x - 260, L.y + 200); WT.run(12); const parti = li.s.inCover < 0.3 || dist(li.s.x, li.s.y, x0, y0) > 12, perdu = (G.teams[0].coverLost || 0) >= 1;
    // épave : un blindé détruit reste un abri
    WT.fresh(728); const tk = WT.spawn('tank', 0, L.x + 34, L.y); WT.run(0.2); killUnit(tk); WT.run(0.5); const ci = cellIdx(L.x, L.y), epave = (G.wrecks || []).length === 1, covEp = cellCover(ci, L.x + 250, L.y, 0), covFlanc = (hullCover(L.x, L.y + 250, L.x, L.y, null) || { c: 0 }).c;
    // ordre « à couvert » : quatre soldats à découvert, un muret de sacs de sable à 60 px, ennemi en face
    WT.fresh(728); for (let k = -2; k <= 2; k++) addObs('sandbag', [cellIdx(L.x + 60, L.y + k * CELL)], {}); World.navDirty = true; const us = [0, 1, 2, 3].map(k => WT.spawn('rifleman', 0, L.x - 10, L.y - 40 + k * 26, true)), en = WT.spawn('machinegunner', 1, L.x + 300, L.y, true); en.holdFire = true; for (const u of us) { u.holdFire = true; u.hitFrom = en; u.lastHitT = G.time; }
    WT.run(0.4); const avant = us.filter(u => u.inCover >= 0.3).length, r = takeCover(us); WT.run(9); for (const u of us) { u.hitFrom = en; u.lastHitT = G.time; } WT.run(1); const apres = us.filter(u => u.inCover >= 0.5).length, abr = us.filter(u => u.inCover >= 0.3).length, cells = new Set(us.map(u => cellIdx(u.x, u.y))).size;
    // terrain nu : pas d'abri, donc pas de protection inventée ; on se couche, on s'écarte, puis on reprend l'ordre
    WT.fresh(728); const nus = [0, 1, 2, 3].map(k => WT.spawn('rifleman', 0, L.x + k * 9, L.y, true)); for (const o of World.obstacles.slice()) if (o && dist(o.x, o.y, L.x, L.y) < 640) removeObs(o, false); for (let yy = -24; yy <= 24; yy++) for (let xx = -24; xx <= 24; xx++) { const i = cellIdx(L.x + xx * CELL, L.y + yy * CELL); if (i >= 0) World.zone[i] = 0; } World.navDirty = true;
    for (const u of nus) { u.holdFire = true; orderMove(u, L.x + 300, L.y, 'move'); } WT.run(0.5); const rn = takeCover(nus); WT.run(6); const couches = nus.filter(u => u.prone).length, sansAbri = nus.every(u => u.inCover < 0.3), ecart = Math.min(...nus.map((u, a) => Math.min(...nus.filter((_, b) => b !== a).map(v => dist(u.x, u.y, v.x, v.y))))), arret = nus.every(u => !u.order);
    const ql = leaveCover(nus); WT.run(1.5); const repris = ql === 4 && nus.every(u => u.order && Math.abs(u.order.x - (L.x + 300)) < 40);
    return { ok: rn.none === 4 && couches === 4 && sansAbri && ecart > 18 && arret && repris && der.perte < nu.perte * 0.6 && der.perte > 0 && der.cov >= 0.6 && nu.cov < 0.3 && cote.cov < 0.3 && cote.perte > der.perte * 1.4 && venu && parti && perdu && epave && covEp >= 0.55 && covFlanc === 0 && r.ok === 4 && apres >= 3 && abr === 4 && cells === 4,
      detail: `40 s debout, position imposée, sous une mitrailleuse à 250 px : ${nu.perte} de dégâts à découvert (couvert ${nu.cov.toFixed(2)}), ${der.perte} derrière un char ami à l’arrêt (${der.cov.toFixed(2)}), ${cote.perte} à côté du char (${cote.cov.toFixed(2)}) ; laissé libre à côté du char : ${venu ? 'il vient s’abriter derrière la caisse' : 'IL RESTE À DÉCOUVERT (' + venuD + ')'} ; le char repart : ${parti && perdu ? 'abri perdu, le soldat réagit' : 'RIEN'} ; char détruit : ${epave ? 'épave enregistrée, couvert ' + covEp.toFixed(2) + ' de face, ' + covFlanc.toFixed(2) + ' de flanc' : 'PAS D’ÉPAVE'} ; ordre « à couvert » : ${avant} abrité avant, ${apres} sur 4 bien abrités et ${abr} sur 4 abrités 10 s après, sur ${cells} emplacements distincts ; terrain nu : ${couches} sur 4 à plat ventre, couvert ${sansAbri ? 'nul (aucune protection inventée)' : 'ATTRIBUÉ À TORT'}, écart minimal ${Math.round(ecart)} px, marche interrompue ; « quitter le couvert » : ${repris ? 'ordre précédent repris' : 'ORDRE PERDU ' + ql + ' ' + nus.map(u => u.order ? Math.round(u.order.x - L.x) : 'x').join(',') + ' sans abri ' + rn.none}` };
  } },
  { id: 'soutien_et_neige', titre: 'Ordre « Soutenir » : on suit, on riposte pour l’unité appuyée, sans bouclier humain ; météo de neige', seed: 729, run() {
    const L = WT.openLine(420) || WT.openLine(300); if (!L) return { ok: false, detail: 'aucune ligne dégagée' };
    const a = WT.spawn('rifleman', 0, L.x, L.y, true), s = [0, 1, 2].map(k => WT.spawn('rifleman', 0, L.x - 330, L.y - 30 + k * 30, true)); a.holdFire = true; a.hp = a.maxHp = 1e6;
    const n = orderSupport(s, a); WT.run(10); const pres = s.every(u => dist(u.x, u.y, a.x, a.y) < 140), suit0 = s.map(u => Math.round(dist(u.x, u.y, a.x, a.y)));
    orderMove(a, L.x + 150, L.y); WT.run(9); const suit = s.every(u => dist(u.x, u.y, a.x, a.y) < 150);
    const f = WT.spawn('rifleman', 1, L.x + 400, L.y, true); f.holdFire = true; f.hp0 = f.hp; a.hitFrom = f; a.lastHitT = G.time; for (let i = 0; i < 16; i++) { a.hitFrom = f; a.lastHitT = G.time; WT.run(0.5); }
    const riposte = f.dead || f.down || f.hp < f.hp0, moral = G.time - (a.supByT || -9) < 2;
    // un soldat allié placé entre le tireur et la cible ne protège pas : le couvert vu par le tir reste nul
    const cv0 = cellCover(cellIdx(a.x, a.y), a.x + 250, a.y, 0), mur = WT.spawn('rifleman', 0, a.x + 20, a.y, true); WT.run(0.2); const hc = hullCover(a.x + 250, a.y, a.x, a.y, null), bouclier = !!hc || cellCover(cellIdx(a.x, a.y), a.x + 250, a.y, 0) > cv0;
    killUnit(a); WT.run(1); const fin = s.every(u => !u.support);
    Math.random = mulberry32(729); initGame({ seed: WT.MAP_SEED, weather: 'snow' }); const neige = World.snow === true && Math.abs(G.visMul - 0.85) < 1e-9, px = World.gctx.getImageData(700, 300, 1, 1).data, blanc = px[0] > 150 && px[2] > 150; const json = JSON.stringify(Save.make());
    initGame({ seed: WT.MAP_SEED }); const vert = World.snow === false; Save.apply(JSON.parse(json)); const revenu = World.snow === true && G.weather === 'snow';
    return { ok: n === 3 && pres && suit && riposte && moral && !bouclier && fin && neige && blanc && vert && revenu, detail: `3 soldats en soutien d’un camarade à 330 px : rejoint à ${suit0.join(', ')} px ; il avance de 150 px : ${suit ? 'ils suivent' : 'ILS RESTENT'} ; il est pris à partie : ${riposte ? 'ses soutiens touchent l’agresseur' : 'AUCUNE RIPOSTE'}, moral soutenu : ${moral ? 'oui' : 'NON'} ; allié placé devant lui : ${bouclier ? 'COMPTÉ COMME ABRI' : 'aucun couvert accordé'} ; unité soutenue tombée : ${fin ? 'soutien levé' : 'SOUTIEN FANTÔME'} ; neige : vue × ${G.visMul.toFixed(2)}, sol ${blanc ? 'blanc' : 'NON BLANC'}, ${revenu ? 'retrouvée après rechargement' : 'PERDUE AU RECHARGEMENT'}` };
  } },
  { id: 'environnement', titre: 'Météo et nuit : effets chiffrés sur la vue, le souffle et l’allure ; cycle ; sauvegarde', seed: 730, run() {
    const mes = (wx, k, night) => { Math.random = mulberry32(730); initGame({ seed: WT.MAP_SEED, weather: wx, wxK: k, night }); return { v: G.visMul, c: G.envCost, s: G.envSpd, snow: World.snow }; };
    const cl = mes('clear'), mi = mes('mist'), ra = mes('rain'), sn = mes('snow'), st = mes('storm'), stF = mes('storm', 1.4), stL = mes('storm', 0.6), nu = mes('clear', 1, 'night');
    const table = cl.v === 1 && Math.abs(mi.v - 0.8) < 1e-9 && Math.abs(ra.v - 0.9) < 1e-9 && Math.abs(sn.v - 0.85) < 1e-9 && Math.abs(st.v - 0.6) < 1e-9 && stF.v < st.v && stL.v > st.v && Math.abs(nu.v - 0.65) < 1e-9 && ra.c > 1 && st.c > sn.c && st.s < 1 && sn.snow && st.snow && !ra.snow;
    // même course de 400 px : plus de souffle dépensé et plus de temps dans la tempête ; même ennemi à 80 % de la portée de vue : vu par temps clair, pas dans la tempête
    const course = wx => { Math.random = mulberry32(730); initGame({ seed: WT.MAP_SEED, weather: wx }); G.paused = false; G.cheat.freeze = true; for (const u of G.units) if (u.kind !== 'struct') killUnit(u); const L = WT.openLine(520) || WT.openLine(400), u = WT.spawn('rifleman', 0, L.x, L.y, true); u.holdFire = true; condInit(u); orderMove(u, L.x + 400, L.y); let tt = 0; while (tt < 40 && dist(u.x, u.y, L.x + 400, L.y) > 12) { WT.run(0.5); tt += 0.5; }
      const e = WT.spawn('rifleman', 1, u.x + u.def.vision * 0.8, u.y, true); e.holdFire = true; WT.run(1.5); return { stam: u.stam, t: tt, vu: G.time - e.seenAt[0] < 0.7 }; };
    const c1 = course('clear'), c2 = course('storm');
    // cycle : plein jour au départ, nuit noire quatre minutes plus tard, jour de nouveau à huit minutes
    Math.random = mulberry32(730); initGame({ seed: WT.MAP_SEED, weather: 'rain', night: 'cycle', wxK: 1.4 }); const k0 = G.nightK, v0 = G.visMul; G.time = 240; envTick(); const k1 = G.nightK, v1 = G.visMul; G.time = 480; envTick(); const k2 = G.nightK; G.time = 240; envTick();
    const json = JSON.stringify(Save.make()); initGame({ seed: 4 }); Save.apply(JSON.parse(json)); const sauve = G.env.wx === 'rain' && G.env.night === 'cycle' && G.env.k === 1.4; envTick(); const v3 = G.visMul;
    const e0 = G.env; delete G.env; const old = JSON.stringify(Save.make()); G.env = e0; let anc = false; try { initGame({ seed: 4 }); Save.apply(JSON.parse(old)); anc = !!G.env && G.env.wx === 'rain'; } catch (e) { anc = false; }
    return { ok: table && c2.stam < c1.stam - 0.03 && c2.t > c1.t && c1.vu && !c2.vu && k0 < 0.01 && k1 > 0.99 && k2 < 0.01 && v1 < v0 && sauve && Math.abs(v3 - v1) < 1e-9 && anc,
      detail: `vue : brouillard × ${mi.v.toFixed(2)}, pluie × ${ra.v.toFixed(2)}, neige × ${sn.v.toFixed(2)}, tempête × ${st.v.toFixed(2)} (légère ${stL.v.toFixed(2)}, forte ${stF.v.toFixed(2)}), nuit × ${nu.v.toFixed(2)} ; 400 px de course : souffle restant ${Math.round(c1.stam * 100)} % par temps clair en ${c1.t} s, ${Math.round(c2.stam * 100)} % dans la tempête en ${c2.t} s ; ennemi à 80 % de la portée de vue : ${c1.vu ? 'vu' : 'NON VU'} par temps clair, ${c2.vu ? 'VU' : 'invisible'} dans la tempête ; cycle : nuit ${k0.toFixed(2)} au départ, ${k1.toFixed(2)} à 4 min, ${k2.toFixed(2)} à 8 min ; sauvegarde : ${sauve ? 'météo, intensité et cycle retrouvés' : 'PERDUS'} ; sauvegarde d’avant la 0.17 : ${anc ? 'météo reconstituée' : 'ERREUR'}` };
  } },
  { id: 'soutien_collectif', titre: 'Soutien : entre escouades, derrière un blindé, médical et logistique, reprise de l’ordre, emploi par l’IA', seed: 731, run() {
    const L = WT.openLine(420) || WT.openLine(300); if (!L) return { ok: false, detail: 'aucune ligne dégagée' };
    const mk = (n, x, y, team) => [...Array(n)].map((_, k) => WT.spawn('rifleman', team || 0, x + (k % 2) * 16, y + Math.floor(k / 2) * 16, true)), A = mk(4, L.x, L.y), B = mk(5, L.x - 300, L.y + 40), qa = makeSquad(0, A), qb = makeSquad(0, B); for (const u of A.concat(B)) u.holdFire = true;
    const en = WT.spawn('rifleman', 1, L.x + 380, L.y, true); en.holdFire = true; en.hp = en.maxHp = 1e6; for (const u of A) { u.hitFrom = en; u.lastHitT = G.time; u.holdPos = true; }
    squadAdvance(qb, L.x - 300, L.y + 400, 'move'); WT.run(1); const n = orderSupport(B, A[0]); for (let i = 0; i < 30; i++) { for (const u of A) { u.hitFrom = en; u.lastHitT = G.time; } WT.run(0.5); }
    const g = supGroup(A[0]), dmax = Math.max(...B.map(u => dist(u.x, u.y, g.x, g.y))), pres = dmax < 240, ecart = Math.min(...B.map((u, a) => Math.min(...B.filter((_, b) => b !== a).map(v => dist(u.x, u.y, v.x, v.y))))), dA = Math.min(...A.map(u => dist(u.x, u.y, en.x, en.y))), devant = B.filter(u => dist(u.x, u.y, en.x, en.y) < dA - 25).length;
    killUnit(A[0]); WT.run(1.5); const report = B.every(u => u.support && A.includes(u.support) && !u.support.dead);
    supportClear(B); WT.run(1); const repris = !!qb.adv && Math.abs(qb.adv.y - (L.y + 400)) < 60;
    // derrière un blindé : les soutiens se placent du côté opposé à la menace, et la caisse les couvre vraiment
    WT.fresh(731); const tk = WT.spawn('tank', 0, L.x, L.y), C = [0, 1, 2].map(k => WT.spawn('rifleman', 0, L.x - 200, L.y + 30 + k * 24)), e2 = WT.spawn('rifleman', 1, L.x + 380, L.y, true); e2.holdFire = true; tk.holdFire = true; tk.hitFrom = e2; tk.lastHitT = G.time; for (const u of C) u.holdFire = true; orderSupport(C, tk);
    for (let i = 0; i < 24; i++) { tk.hitFrom = e2; tk.lastHitT = G.time; WT.run(0.5); } const abr = C.filter(u => hullCover(e2.x, e2.y, u.x, u.y, null)).length;
    const med = WT.spawn('medic', 0, L.x - 150, L.y + 100), cam = WT.spawn('supply_truck', 0, L.x - 200, L.y + 160), D = mk(3, L.x - 60, L.y + 220), qd = makeSquad(0, D), ns = orderSupport([med, cam], D[0]); WT.run(8); const medOk = med.support && dist(med.x, med.y, supGroup(D[0]).x, supGroup(D[0]).y) < 110, camOk = cam.logFor === qd;
    // IA : une escouade inoccupée vient soutenir une escouade amie prise à partie, puis s'en détache au calme
    WT.fresh(731); G.cheat.freeze = true; for (const u of G.units) if (u.kind !== 'struct') killUnit(u); const E = mk(4, L.x, L.y, 1), F = mk(4, L.x + 260, L.y + 60, 1), qe = makeSquad(1, E), qf = makeSquad(1, F); for (const u of E.concat(F)) u.holdFire = true; WT.run(1.5);
    G.teams[1].ai = true; for (const u of E) u.fireT = G.time; const k = aiSquadSupport(G.teams[1]); let lib = false; for (let i = 0; i < 180 && !lib; i++) { for (const u of E) u.fireT = -99; WT.run(0.5); lib = F.every(u => !u.support); }
    return { ok: n === 5 && pres && ecart > 9 && devant === 0 && report && repris && abr >= 1 && ns === 2 && medOk && camOk && k === 1 && lib,
      detail: `5 soldats d’une escouade en soutien d’une autre : le plus éloigné à ${Math.round(dmax)} px, écart minimal ${Math.round(ecart)} px, ${devant} passé devant le groupe appuyé ; le soldat désigné tombe : ${report ? 'soutien reporté sur son escouade' : 'SOUTIEN PERDU'} ; fin du soutien : ${repris ? 'marche précédente reprise' : 'ORDRE PERDU'} ; soutien d’un char pris à partie : ${abr} sur 3 couverts par la caisse ; infirmier et camion en soutien : ${medOk ? 'l’infirmier suit' : 'INFIRMIER ABSENT'}, ${camOk ? 'camion affecté à l’escouade' : 'CAMION NON AFFECTÉ'} ; IA : ${k} escouade envoyée en soutien, ${lib ? 'libérée une fois le calme revenu' : 'JAMAIS LIBÉRÉE'}` };
  } },
  { id: 'terrains_et_evenements', titre: 'Terrains : été, boue, désert — sol, effets chiffrés, sauvegarde ; calendrier d’événements', seed: 732, run() {
    const px = () => { const d = World.gctx.getImageData(900, 400, 60, 60).data; let r = 0, g = 0, b = 0; for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; } const n = d.length / 4; return [Math.round(r / n), Math.round(g / n), Math.round(b / n)]; };
    const mes = th => { Math.random = mulberry32(732); initGame({ seed: WT.MAP_SEED, theme: th }); return { c: px(), cost: G.envCost, veh: G.envVeh, vis: G.visMul, th: World.theme }; };
    const au = mes('autumn'), su = mes('summer'), mu = mes('mud'), de = mes('desert'), inc = mes('inconnu');
    const couleurs = su.c[1] > su.c[0] + 15 && de.c[0] > au.c[0] + 25 && de.c[2] > au.c[2] + 15 && mu.c[0] + mu.c[1] < au.c[0] + au.c[1] - 20, effets = au.cost === 1 && au.veh === 1 && mu.veh === 0.85 && mu.cost > 1.1 && de.cost > mu.cost && de.vis > 1 && inc.th === 'autumn';
    // même char, même trajet : plus lent dans la boue
    const trajet = th => { Math.random = mulberry32(732); initGame({ seed: WT.MAP_SEED, theme: th }); G.paused = false; G.cheat.freeze = true; for (const u of G.units) if (u.kind !== 'struct') killUnit(u); const L = WT.openLine(520) || WT.openLine(400), v = WT.spawn('tank', 0, L.x, L.y); v.holdFire = true; orderMove(v, L.x + 380, L.y); let t = 0; while (t < 60 && dist(v.x, v.y, L.x + 380, L.y) > 30) { WT.run(0.5); t += 0.5; } return t; }, tA = trajet('autumn'), tM = trajet('mud');
    Math.random = mulberry32(732); initGame({ seed: WT.MAP_SEED, theme: 'desert', weather: 'snow' }); const neigeDessus = World.snow && World.theme === 'desert'; initGame({ seed: WT.MAP_SEED, theme: 'desert' }); const json = JSON.stringify(Save.make()); initGame({ seed: 4 }); Save.apply(JSON.parse(json)); const c2 = px(), sauve = World.theme === 'desert' && G.env.theme === 'desert' && Math.abs(c2[0] - de.c[0]) < 3;
    const ev = (m, d) => { const e = envEvent(new Date(2027, m - 1, d)); return e ? e.id : '-'; }, cal = [ev(12, 24), ev(1, 3), ev(12, 31), ev(4, 1), ev(7, 14), ev(10, 31), ev(2, 10)].join(',');
    return { ok: couleurs && effets && tM > tA && neigeDessus && sauve && cal === 'noel,nouvel_an,nouvel_an,printemps,ete,halloween,-', detail: `couleur moyenne du sol : automne ${au.c.join('/')}, été ${su.c.join('/')}, boue ${mu.c.join('/')}, désert ${de.c.join('/')} ; boue : souffle × ${mu.cost.toFixed(2)}, véhicules × ${mu.veh} ; désert : souffle × ${de.cost.toFixed(2)}, vue × ${de.vis.toFixed(2)} ; char sur 380 px : ${tA} s en automne, ${tM} s dans la boue ; terrain inconnu : ${inc.th} ; désert sauvegardé : ${sauve ? 'retrouvé' : 'PERDU'} ; calendrier (24 déc., 3 janv., 31 déc., 1er avr., 14 juil., 31 oct., 10 févr.) : ${cal}` };
  } },
  { id: 'postures_secteurs_abris', titre: 'Postures debout, accroupie, couchée ; tenir l’abri ; secteur de surveillance ; l’IA se met à couvert', seed: 733, run() {
    const L = WT.openLine(420) || WT.openLine(300); if (!L) return { ok: false, detail: 'aucune ligne dégagée' };
    { let ok = -1; for (let s = 0; s <= 240 && ok < 0; s += 12) { const nu0 = y => { const i = cellIdx(L.x + s, y); return i >= 0 && !World.block[i] && World.zone[i] === 0 && cellCover(i, L.x + s + 250, L.y) === 0; }; if (nu0(L.y) && nu0(L.y + 40) && nu0(L.y - 40)) ok = s; } if (ok < 0) return { ok: false, detail: 'aucun emplacement nu' }; L.x += ok; }
    // même soldat, même mitrailleuse, position imposée : seule la posture change
    const essai = st => { WT.fresh(733); const s = WT.spawn('rifleman', 0, L.x, L.y, true), f = WT.spawn('machinegunner', 1, L.x + 250, L.y, true); s.holdFire = true; s.stance = st; s.hp = s.maxHp = 1e6; f.hp = f.maxHp = 1e6; f.holdPos = true; let pr = 0, cr = 0; for (let k = 0; k < 80; k++) { s.x = L.x; s.y = L.y; s.path = null; s.want = null; s.coverGo = false; s.sup = Math.min(s.sup, 0.4); WT.run(0.5); if (s.prone) pr++; if (s.crouch) cr++; } return { perte: Math.round(1e6 - s.hp), pr, cr }; };
    const de = essai('stand'), ac = essai('crouch'), co = essai('prone');
    // allure : 300 px debout, accroupi, couché
    const course = st => { WT.fresh(733); const u = WT.spawn('rifleman', 0, L.x, L.y); u.holdFire = true; u.stance = st; const x0 = u.x, y0 = u.y; orderMove(u, L.x + 240, L.y); WT.run(4); return Math.round(dist(u.x, u.y, x0, y0)); }, tD = course('stand'), tA = course('crouch'), tC = course('prone');
    // tenir l'abri et secteur de surveillance
    WT.fresh(733); for (let k = -2; k <= 2; k++) addObs('sandbag', [cellIdx(L.x + 60, L.y + k * CELL)], {}); World.navDirty = true; const us = [0, 1, 2].map(k => WT.spawn('rifleman', 0, L.x - 10, L.y - 26 + k * 26, true)); for (const u of us) u.holdFire = true;
    const nW = setWatch(us, L.x + 400, L.y), tp = threatPoint(us[0]), face = Math.abs(Math.atan2(Math.sin(us[0].ang), Math.cos(us[0].ang))) < 0.2; const r = holdCover(us); WT.run(10); const tenu = us.every(u => u.holdPos && u.inCover >= 0.3), auto = us.filter(u => u.crouch || u.prone).length;
    us[0].stance = 'prone'; const json = JSON.stringify(Save.make()); Save.apply(JSON.parse(json)); const sv = G.units.find(u => u.stance === 'prone'), sauve = !!sv && !!sv.watch && Math.abs(sv.watch.x - (L.x + 400)) < 1 && sv.holdPos === true;
    // IA : une escouade arrêtée à découvert près d'un muret se met à couvert d'elle-même
    WT.fresh(733); G.cheat.freeze = true; for (const u of G.units) if (u.kind !== 'struct') killUnit(u); for (let k = -2; k <= 2; k++) addObs('sandbag', [cellIdx(L.x + 60, L.y + k * CELL)], {}); World.navDirty = true; const ai = [0, 1, 2, 3].map(k => WT.spawn('rifleman', 1, L.x + 230, L.y - 40 + k * 26, true)), q = makeSquad(1, ai); for (const u of ai) { u.holdFire = true; u.watch = { x: L.x - 400, y: L.y }; } WT.run(1); const k = aiTakeCover(G.teams[1]); WT.run(9); const aiAbr = ai.filter(u => u.inCover >= 0.3).length;
    return { ok: ac.perte < de.perte && co.perte < ac.perte && de.pr <= 25 && ac.cr > 50 && co.pr > 70 && tD > tA && tA > tC && tC > 5 && nW === 3 && tp.x === L.x + 400 && face && r.ok === 3 && tenu && auto === 3 && sauve && k === 1 && aiAbr >= 3,
      detail: `40 s sous une mitrailleuse, position imposée : ${de.perte} de dégâts debout, ${ac.perte} accroupi, ${co.perte} couché ; distance parcourue en 4 s : ${tD} px debout, ${tA} px accroupi, ${tC} px couché ; secteur : 3 soldats tournés vers le point (${face ? 'oui' : 'NON'}) ; tenir l’abri : ${tenu ? '3 à couvert, consigne posée' : 'ÉCHEC'}, posture automatique à l’abri : ${auto} accroupis ou couchés ; posture, secteur et consigne après rechargement : ${sauve ? 'retrouvés' : 'PERDUS'} ; IA : ${k} escouade mise à couvert, ${aiAbr} sur 4 abrités ; relevés de posture sur 80 : debout couché ${de.pr} fois, accroupi ${ac.cr}, couché ${co.pr}` };
  } },
  { id: 'vehicules_convoi_equipage', titre: 'Convoi à l’allure du plus lent, véhicule immobilisé laissé sur place, équipage de remplacement', seed: 734, run() {
    const L = WT.openLine(620) || WT.openLine(520) || WT.openLine(400); if (!L) return { ok: false, detail: 'aucune ligne dégagée' }; G.cheat.freeze = true;
    const mk = () => ['apc', 'tank', 'supply_truck'].map((k, i) => { const v = WT.spawn(k, 0, L.x - i * 70, L.y); v.holdFire = true; return v; }), vs = mk(), lent = Math.min(...vs.map(v => v.def.speed)), panne = WT.spawn('ifv', 0, L.x - 60, L.y + 80), esc = [0, 1].map(k => WT.spawn('rifleman', 0, L.x - 30, L.y - 60 - k * 20, true)); panne.fuel = 0; panne.dry = true; const pX = panne.x;
    WT.run(0.5); panne.fuel = 0; panne.dry = true; const pX2 = panne.x, r = convoyMove(vs.concat([panne]).concat(esc), L.x + 420, L.y); let vmax = 0, t = 0; const px = vs.map(v => v.x); while (t < 60 && vs.some(v => v.path || v.want)) { WT.run(0.5); t += 0.5; vs.forEach((v, i) => { vmax = Math.max(vmax, Math.abs(v.x - px[i]) / 0.5); px[i] = v.x; }); }
    const arrives = vs.filter(v => dist(v.x, v.y, L.x + 420, L.y) < 200).length, etal = Math.max(...vs.map(v => v.x)) - Math.min(...vs.map(v => v.x)), reste = Math.abs(panne.x - pX2) < 3, escorte = esc.every(u => u.support === vs[0] || vs.includes(u.support));
    // véhicule abandonné : on demande un équipage, les fantassins libres les plus proches le reprennent
    const ab = WT.spawn('apc', 0, L.x + 200, L.y + 140); ab.abandoned = true; ab.holdFire = true; const libres = [0, 1, 2].map(k => WT.spawn('rifleman', 0, L.x + 120 - k * 20, L.y + 200, true)), need = crewNeed(ab), n = crewSend(ab); WT.run(20); const repris = !ab.abandoned;
    return { ok: r.n === 3 && r.stuck === 1 && r.esc === 2 && vmax <= lent * 1.15 && arrives === 3 && etal < 260 && reste && escorte && n === need && repris, detail: `convoi de 3 véhicules (le plus lent : ${Math.round(lent)} px/s) : vitesse maximale observée ${Math.round(vmax)} px/s, ${arrives} arrivés en ${t} s, colonne étalée sur ${Math.round(etal)} px ; véhicule en panne sèche : ${reste ? 'laissé sur place et signalé' : 'A BOUGÉ'} ; ${r.esc} fantassins en escorte : ${escorte ? 'oui' : 'NON'} ; véhicule abandonné : ${n} envoyés pour ${need} places d’équipage, ${repris ? 'repris' : 'TOUJOURS ABANDONNÉ'}` };
  } },
  { id: 'equipage_sieges', titre: 'Sièges d’équipage : pertes, réaffectation automatique, relève d’un blessé, transfert, véhicule sans valide', seed: 741, run() {
    const L = WT.openLine(620) || WT.openLine(520) || WT.openLine(400); if (!L) return { ok: false, detail: 'aucune ligne dégagée' }; G.cheat.freeze = true;
    const tk = WT.spawn('tank', 0, L.x, L.y), S = crewSeats(tk), roles = S.map(x => x.r).join('+'); tk.crewEvacAuto = false;
    // conducteur tué : le chef prend le volant, quatre secondes d'échange, puis le char roule
    S[0].s = 0; crewAuto(tk); crewEval(tk); const busy = tk.noDrv, drvOk = S[0].s === 1 && S[2].s === 0; WT.run(5); const x0 = tk.x; orderMove(tk, L.x + 200, L.y, 'move'); WT.run(6); const roule = tk.x - x0 > 40; orderStop(tk);
    // tireur blessé, plus de chef pour le relever : le char ne tire plus
    S[1].s = 2; crewAuto(tk); crewEval(tk); const cible = WT.spawn('apc', 1, tk.x + 260, L.y); cible.holdFire = true; cible.crewAuto = false; const hp0 = cible.hp; WT.run(8); const muet = tk.noGun && cible.hp === hp0;
    // on sort le blessé, un fantassin vient tenir le poste : le char tire de nouveau
    const n0 = G.units.length, ev = crewEvac(tk), blesse = G.units.find(u => u.type === 'crewman' && u.down && u.fromV === tk.id); const f = WT.spawn('rifleman', 0, tk.x - 50, L.y + 40, true); f.holdFire = true; const nf = crewFill(tk); WT.run(12); const releve = S[1].s === 1 && f.dead && !tk.noGun, tire = cible.dead || cible.hp < hp0;
    // transfert d'un véhicule à l'autre
    const a = WT.spawn('apc', 0, L.x - 80, L.y + 120), b = WT.spawn('apc', 0, L.x + 20, L.y + 120); a.holdFire = b.holdFire = true; crewSeats(b)[1].s = 0; crewEval(b); const okT = crewTransfer(a, 1, b); WT.run(10); const transfert = okT && crewVacant(b) === 0 && crewVacant(a) === 1;
    // plus aucun valide : le véhicule reste sur place et peut être repris
    const c = WT.spawn('apc', 0, L.x - 80, L.y - 120); c.crewAuto = false; for (const x of crewSeats(c)) x.s = 0; crewEmpty(c); const vide = c.abandoned; const r2 = [0, 1].map(k => WT.spawn('rifleman', 0, c.x - 40, c.y - 30 - k * 16, true)); crewSend(c); WT.run(10); const repris = !c.abandoned && crewValid(c) === 2;
    // statistique des coups pénétrants : une part seulement touche l'équipage
    let hits = 0; for (let k = 0; k < 400; k++) { const v = { def: UNITS.tank, maxHp: 100, team: 1, seats: [{ r: 'drv', s: 1 }, { r: 'gun', s: 1 }, { r: 'cmd', s: 1 }], crewAuto: false }; crewHit(v, 20); if (crewVacant(v)) hits++; }
    const ok = roles === 'drv+gun+cmd' && busy && drvOk && roule && muet && ev === 1 && !!blesse && nf === 1 && releve && tire && transfert && vide && repris && hits > 40 && hits < 130;
    return { ok, detail: `char : sièges ${roles} ; conducteur tué → chef au volant ${drvOk ? 'oui' : 'NON'}, immobile pendant l’échange ${busy ? 'oui' : 'NON'}, roule ensuite ${roule ? 'oui' : 'NON'} ; tireur blessé sans relève : ${muet ? 'ne tire plus' : 'TIRE ENCORE'} ; blessé sorti ${ev} (à terre : ${blesse ? 'oui' : 'NON'}), ${nf} fantassin envoyé, poste repris ${releve ? 'oui' : 'NON'}, tir repris ${tire ? 'oui' : 'NON'} ; transfert entre véhicules ${transfert ? 'oui' : 'NON'} ; sans valide : ${vide ? 'abandonné' : 'ACTIF'}, repris par deux fantassins ${repris ? 'oui' : 'NON'} ; coups à 20 % de la coque : ${hits}/400 touchent l’équipage` };
  } },
  { id: 'coordination_groupes', titre: 'Assaut synchronisé, bonds alternés, retrait coordonné, annulation individuelle et collective, groupe immobilisé', seed: 742, run() {
    const L = WT.openLine(620) || WT.openLine(520); if (!L) return { ok: false, detail: 'aucune ligne dégagée' }; G.cheat.freeze = true;
    const sq = (x, y) => { const us = [0, 1, 2, 3].map(k => { const u = WT.spawn('rifleman', 0, x + (k % 2) * 18, y + Math.floor(k / 2) * 18, true); u.holdFire = true; return u; }); makeSquad(0, us); return us; };
    const tx = L.x + 600, ty = L.y, near = us => us.some(u => dist(u.x, u.y, tx, ty) < 150);
    // sans coordination : le groupe proche arrive bien avant l'autre
    let A = sq(L.x + 300, L.y - 60), B = sq(L.x - 20, L.y + 60); squadAdvance(A[0].sq, tx, ty - 50, 'amove'); squadAdvance(B[0].sq, tx, ty + 50, 'amove'); let ta = -1, tb = -1, t = 0; while (t < 60 && (ta < 0 || tb < 0)) { WT.run(0.5); t += 0.5; if (ta < 0 && near(A)) ta = t; if (tb < 0 && near(B)) tb = t; } const ecart0 = Math.abs(ta - tb);
    for (const u of A.concat(B)) u.dead = true; WT.run(0.2);
    // synchronisé : rassemblement à distance d'assaut, attente, départ commun
    A = sq(L.x + 300, L.y - 60); B = sq(L.x - 20, L.y + 60); const p = coordStart(A.concat(B), tx, ty, 'sync'); let rally = p.phase === 'rally', goT = -1; ta = tb = -1; t = 0; while (t < 90 && (ta < 0 || tb < 0)) { WT.run(0.5); t += 0.5; if (goT < 0 && p.phase === 'end') goT = t; if (ta < 0 && near(A)) ta = t; if (tb < 0 && near(B)) tb = t; } const ecart1 = Math.abs(ta - tb), pasAvant = Math.min(ta, tb) >= goT && goT > 0;
    for (const u of A.concat(B)) u.dead = true; WT.run(0.2); G.coord = [];
    // bonds : un seul groupe en mouvement à la fois pour l'essentiel, les deux arrivent
    A = sq(L.x, L.y - 60); B = sq(L.x, L.y + 60); const pb = coordStart(A.concat(B), tx, ty, 'bounds'); let both = 0, one = 0; t = 0; const mv = us => us.filter(u => u.moving).length >= 2; while (t < 150 && G.coord.includes(pb)) { WT.run(0.5); t += 0.5; const a = mv(A), b = mv(B); if (a && b) both++; else if (a || b) one++; } const bonds = pb.legs >= 3 && one > both * 2 && near(A) && near(B), tBonds = t;
    // retrait coordonné vers l'arrière, puis annulations
    const pr = coordStart(A.concat(B), L.x, L.y, 'back'); t = 0; while (t < 150 && G.coord.includes(pr)) { WT.run(0.5); t += 0.5; } const retrait = A.concat(B).every(u => dist(u.x, u.y, L.x, L.y) < 220);
    const C = [0, 1].map(k => { const v = WT.spawn('apc', 0, L.x + 40, L.y + 150 + k * 60); v.holdFire = true; return v; }), ps = coordStart(A.concat(B).concat(C), tx, ty, 'sync'), ng = ps.groups.length; WT.run(1); for (const v of C) { v.immob = true; v.path = null; v.want = null; }   // le groupe de véhicules est immobilisé en route : on ne l'attend pas
    t = 0; while (t < 90 && ps.phase === 'rally') { WT.run(0.5); t += 0.5; } const sansEux = ps.phase === 'end' && t < 80;
    coordLeave(A); const seul = !coordOf(A[0]) && coordOf(B[0]) === ps; coordCancel(ps); WT.run(0.5); const stop = !G.coord.length && B.every(u => !u.coordId && !u.path);
    const ok = ecart0 > 4 && rally && ecart1 < ecart0 * 0.5 && ecart1 <= 3.5 && pasAvant && bonds && retrait && ng === 3 && sansEux && seul && stop;
    return { ok, detail: `arrivée des deux escouades, sans coordination : ${ecart0} s d’écart ; synchronisée : ${ecart1} s (départ commun à ${goT} s, personne avant : ${pasAvant ? 'oui' : 'NON'}) ; bonds : ${pb.legs} bonds en ${tBonds} s, un seul groupe en mouvement ${one} demi-secondes contre ${both} à deux, arrivés ${bonds ? 'oui' : 'NON'} ; retrait coordonné ${retrait ? 'oui' : 'NON'} ; ${ng} groupes dont des véhicules immobilisés en route : départ sans eux ${sansEux ? 'oui' : 'NON'} ; annulation d’un groupe ${seul ? 'oui' : 'NON'}, du plan ${stop ? 'oui' : 'NON'}` };
  } },
  { id: 'relief_terrain', titre: 'Relief : crête qui coupe la vue, défilement, observation d’en haut, pente, talus et à-pic, carte plate inchangée', seed: 743, run() {
    const L = WT.openLine(620) || WT.openLine(520); if (!L) return { ok: false, detail: 'aucune ligne dégagée' }; G.cheat.freeze = true;
    const cx0 = Math.floor(L.x / CELL), cy0 = Math.floor(L.y / CELL), X = k => (cx0 + k) * CELL + 12, plat = ray(X(2), L.y, X(20), L.y, 0, 0), platLibre = !plat.blocked && !World.relief && !plat.hill;
    const flatT = (() => { const u = WT.spawn('rifleman', 0, X(2), L.y, true); u.holdFire = true; orderMove(u, X(12), L.y, 'move'); let t = 0; while (t < 60 && dist(u.x, u.y, X(12), L.y) > 12) { WT.run(0.25); t += 0.25; } const f = u.fat; u.dead = true; return { t, f }; })();
    // une crête nord-sud de 12 m au milieu de la ligne
    const ridge = (h, w) => { reliefReset(); World.relief = true; for (let y = 0; y < GH; y++) for (let k = -Math.ceil(w * 3); k <= Math.ceil(w * 3); k++) { const x = cx0 + 11 + k; if (x >= 0 && x < GW) World.elev[x + y * GW] = h * Math.exp(-(k * k) / (2 * w * w)); } reliefSteep(); };
    World.keep.fill(0); ridge(12, 2.2); const R = (a, b) => { const r = ray(a, L.y, b, L.y, 0, 0); return { blocked: r.blocked, hill: r.hill, cover: r.cover }; }, r1 = R(X(2), X(20)), coupe = r1.blocked && r1.hill, r2 = R(X(11), X(20)), haut = !r2.blocked, r3 = R(X(2), X(11) + 18), defile = !r3.blocked && r3.cover >= 0.5, sym = ray(X(20), L.y, X(2), L.y, 0, 0).blocked;
    // observation : la même cible immobile, vue d'en haut mais pas à la même distance à plat
    const obs = WT.spawn('rifleman', 0, X(11), L.y, true), V = obs.def.vision * (G.visMul || 1), e = WT.spawn('rifleman', 1, X(11) + V + 60, L.y, true); obs.holdFire = e.holdFire = true; G.reveal = false; e.seenAt[0] = -99; e.everSeen[0] = false; WT.run(1); const vuHaut = G.time - e.seenAt[0] < 1.2;
    reliefReset(); e.seenAt[0] = -99; WT.run(1); const vuPlat = G.time - e.seenAt[0] < 1.2; obs.dead = e.dead = true; G.reveal = true;
    // montée : plus lent et plus fatigant qu'à plat
    ridge(12, 2.2); const up = WT.spawn('rifleman', 0, X(2), L.y, true); up.holdFire = true; orderMove(up, X(12), L.y, 'move'); let tu = 0; while (tu < 90 && dist(up.x, up.y, X(12), L.y) > 12) { WT.run(0.25); tu += 0.25; } const fu = up.fat; up.dead = true;
    // talus (véhicules) et à-pic (tous) : une marche nord-sud avec une seule brèche
    const step = h => { reliefReset(); World.relief = true; for (let y = 0; y < GH; y++) for (let x = cx0 + 11; x < Math.min(GW, cx0 + 17); x++) World.elev[x + y * GW] = h * (1 - (x - cx0 - 11) / 6); for (let x = cx0 + 8; x < cx0 + 18; x++) for (const dy of [-8, -7, -6, -5, -4]) World.elev[x + (cy0 + dy) * GW] = 0; reliefSteep(); };
    World.keep.fill(0); const plen = p => { p = [{ x: X(4), y: L.y }].concat(p); let l = 0; for (let i = 1; i < p.length; i++) l += dist(p[i - 1].x, p[i - 1].y, p[i].x, p[i].y); return l; }, cross = veh => { const p = findPath(X(4), L.y, X(20), L.y, veh); return p ? Math.round(plen(p)) : -1; }, direct = X(20) - X(4);
    step(7); const talusN = [0, 1, 2].map(k => World.steep[cx0 + 10 + k + cy0 * GW]).join(''), vT = cross(true), iT = cross(false); step(12); const picN = [0, 1, 2].map(k => World.steep[cx0 + 10 + k + cy0 * GW]).join(''), iP = cross(false);
    const tank = WT.spawn('tank', 0, X(4), L.y); tank.holdFire = true; orderMove(tank, X(20), L.y, 'move'); let passe = false, t = 0; while (t < 40) { WT.run(0.5); t += 0.5; const ci = cellIdx(tank.x, tank.y); if (World.steep[ci] && Math.abs(Math.floor(tank.y / CELL) - cy0) < 3) passe = true; } tank.dead = true;
    // carte générée : relief réel, symétrique, tout reste accessible
    reliefReset(); genRelief(WT.MAP_SEED); const gen = World.elevMax > 8, symG = Math.abs(World.elev[30 + 40 * GW] - World.elev[GW - 1 - 30 + 40 * GW]) < 0.01, reach = reliefReach(true) && reliefReach(false); reliefReset(); World.navDirty = true;
    const ok = platLibre && coupe && sym && haut && defile && vuHaut && !vuPlat && tu > flatT.t && fu > flatT.f * 1.2 && vT > direct * 1.2 && iT < direct * 1.15 && iP > direct * 1.2 && !passe && gen && symG && reach;
    return { ok, detail: `carte plate : vue libre ${platLibre ? 'oui' : 'NON'} ; crête de 12 m : vue coupée ${coupe ? 'oui' : 'NON'} dans les deux sens ${sym ? 'oui' : 'NON'}, depuis le sommet la vue porte ${haut ? 'oui' : 'NON'}, cible juste derrière la crête : abri ${r3.cover.toFixed(2)} ; cible à ${Math.round(V + 60)} px (portée de vue ${Math.round(V)}) : vue d’en haut ${vuHaut ? 'oui' : 'NON'}, à plat ${vuPlat ? 'OUI' : 'non'} ; 240 px à plat ${flatT.t} s, en montée ${tu} s, fatigue ${flatT.f.toFixed(3)} → ${fu.toFixed(3)} ; talus de 7 m (cases ${talusN}) : véhicule ${vT} px pour ${direct} px en ligne droite, fantassin ${iT} px ; à-pic de 12 m (cases ${picN}) : fantassin ${iP} px ; char envoyé tout droit : ${passe ? 'A FRANCHI' : 'contourne'} ; carte générée : sommet ${gen ? 'oui' : 'NON'}, symétrique ${symG ? 'oui' : 'NON'}, tout accessible ${reach ? 'oui' : 'NON'}` };
  } },
  { id: 'ia_mission', titre: 'IA de mission : détruire puis se replier, escorter un convoi sans le distancer, comparaison sans directive', seed: 744, run() {
    const play = (m, seed, abl, sec) => { Math.random = mulberry32(seed); initGame({ seed, mode: m }); G.ablMission = !!abl; G.paused = false; G.teams[0].ai = true; G.teams[0].firstWave = 4; const tr = G.units.filter(u => u.evt === 1); let lead = 0; for (let i = 0; i < 30 * sec && !G.over; i++) { simStep(1 / 30); if (tr.length && i % 30 === 0 && i < 30 * 25) { const v = tr.filter(u => !u.dead), arm = G.units.filter(u => !u.dead && !u.down && u.team === 0 && u.kind === 'inf' && u.evt !== 1); for (const x of v) lead = Math.max(lead, Math.min(...arm.map(a => dist(a.x, a.y, x.x, x.y)))); } }
      return { won: !!G.over && G.over.winner === 0, done: Object.keys(G.mission.done).join('+'), t: Math.round(G.time), lead: Math.round(lead), alive: tr.filter(u => !u.dead).length, T: G.teams[0] }; };
    const an = play('m_ev_an', 52, false, 400), an0 = play('m_ev_an', 52, true, 400), no = play('m_ev_noel', 52, false, 300), no0 = play('m_ev_noel', 52, true, 300), att = (no.T.halts || 0) + (no.T.waits || 0); G.ablMission = false;
    const TASKS = ['escort', 'destroy', 'withdraw', 'rescue', 'capture', 'defend', 'hunt']; let dirs = 0, bad = 0; const avecIA = Object.keys(MISSIONS).filter(k => MISSIONS[k].ai);
    for (const k of avecIA) { Math.random = mulberry32(3); initGame({ seed: 7, mode: k }); for (const tm of [0, 1]) { const d = MISSIONS[k].ai(tm, G.mission); if (d) { dirs++; if (!TASKS.includes(d.task)) bad++; } } }
    const ok = an.won && an.done === 'radar+retour' && !an0.won && no.won && no.alive >= 2 && att >= 1 && avecIA.length === 9 && dirs >= 14 && !bad;
    return { ok, detail: `${avecIA.length} missions sur ${Object.keys(MISSIONS).length} ont une directive, ${dirs} directives valides au départ ; « Minuit moins une » jouée par l’IA : ${an.won ? 'gagnée' : 'PERDUE'} en ${an.t} s (${an.done}) ; sans directive de mission : ${an0.won ? 'GAGNÉE' : 'non gagnée'} en ${an0.t} s (${an0.done || 'aucun objectif'}) ; « Convoi de Noël » : ${no.won ? 'gagnée' : 'PERDUE'} en ${no.t} s, ${no.alive}/3 camions, ${att} arrêt(s) pour attendre l’escorte ou laisser passer une menace, ${no.T.reroutes || 0} changement(s) d’itinéraire ; sans directive : ${no0.won ? 'gagnée aussi' : 'non gagnée'} en ${no0.t} s, ${no0.alive}/3 camions` };
  } },
  { id: 'triage_poste_avance', titre: 'Triage (urgent, grave, stabilisé), infirmier qui reprend son ordre, poste de secours avancé', seed: 745, run() {
    const L = WT.openLine(520) || WT.openLine(400); if (!L) return { ok: false, detail: 'aucune ligne dégagée' }; G.cheat.freeze = true;
    const w = (x, y, bleed, stab) => { const u = WT.spawn('rifleman', 0, x, y, true); goDown(u); u.bleed = bleed; u.stab = !!stab; return u; };
    const A = w(L.x + 300, L.y - 40, 500, true), B = w(L.x + 300, L.y, 100, false), C = w(L.x + 300, L.y + 40, 25, false), cls = [A, B, C].map(medTriage).join('');
    const poids = [A, B, C].map(e => medPrio(e, true)).join('/');
    const amb = WT.spawn('ambulance', 0, L.x + 180, L.y); amb.roleT = 0; WT.run(0.7); const premier = amb.fetch === C ? 'urgent' : amb.fetch === B ? 'grave' : amb.fetch === A ? 'stabilisé' : 'aucun';
    amb.dead = true; for (const u of [A, B, C]) u.dead = true; WT.run(0.2);
    // l'infirmier en route s'arrête pour un blessé, puis reprend sa route
    const dest = { x: L.x + 480, y: L.y }, med = WT.spawn('medic', 0, L.x + 40, L.y, true), bl = w(L.x + 200, L.y + 30, 300, false); orderMove(med, dest.x, dest.y, 'move'); med.manualT = 0; let soigne = false, t = 0; while (t < 60 && !(soigne && dist(med.x, med.y, dest.x, dest.y) < 40)) { WT.run(0.5); t += 0.5; if (!bl.down || bl.stab) soigne = true; }
    const repris = soigne && dist(med.x, med.y, dest.x, dest.y) < 60; med.dead = true; bl.dead = true; WT.run(0.2);
    // l'infirmier à son poste va soigner, puis revient à son poste
    const med2 = WT.spawn('medic', 0, L.x + 60, L.y - 80, true), P = { x: med2.x, y: med2.y }, bl2 = w(L.x + 220, L.y - 80, 300, false); med2.manualT = 0; let loin = 0; t = 0; while (t < 60 && !(!bl2.down && !med2.healT && dist(med2.x, med2.y, P.x, P.y) < 40)) { WT.run(0.5); t += 0.5; loin = Math.max(loin, dist(med2.x, med2.y, P.x, P.y)); if (!bl2.down && bl2.hp < bl2.maxHp) bl2.hp = bl2.maxHp; }
    const retour = !bl2.down && loin > 100 && dist(med2.x, med2.y, P.x, P.y) < 40 && (med2.medResumed || 0) >= 1; med2.dead = true; bl2.dead = true; WT.run(0.2);
    // poste de secours avancé : l'ambulance arrêtée reçoit le blessé qu'une autre ambulance lui amène, et le remet sur pied
    const post = WT.spawn('ambulance', 0, L.x + 420, L.y), on = aidPostSet(post, true), amb2 = WT.spawn('ambulance', 0, L.x + 330, L.y + 60), b2 = w(L.x + 300, L.y - 30, 200, false), plusProche = nearestAid(amb2) === post; amb2.roleT = 0;
    t = 0; let admis = false; while (t < 80 && b2.down && !b2.dead) { WT.run(0.5); t += 0.5; if (b2.inTent === post) admis = true; } const debout = !b2.dead && !b2.down, tSoin = t;
    const b3 = w(post.x + 30, post.y + 30, 300, false); b3.inTent = post; post.patients.push({ u: b3, t: 0 }); orderMove(post, L.x + 200, L.y, 'move'); WT.run(1.5); const leve = !post.aidPost && b3.inTent === null && b3.stab && !post.patients.length;
    // affectation manuelle : l'infirmier passe avant le fantassin plus proche ; sans infirmier, le fantassin y va ; un blessé debout ou soigné ne se désigne pas
    for (const x of G.units) if (x.team === 0 && x.kind !== 'struct') x.dead = true; WT.run(0.2);
    const bz = w(L.x + 260, L.y + 150, 300, false), f1 = WT.spawn('rifleman', 0, L.x + 230, L.y + 150, true), md = WT.spawn('medic', 0, L.x + 60, L.y + 150, true); f1.holdFire = true; f1.manualT = md.manualT = 1e9;
    const qui = orderRescue([f1, md], bz), parMed = qui === md && md.healT === bz, qui2 = orderRescue([f1], bz), parFus = qui2 === f1 && f1.aid && f1.aid.t === bz && bz.aidId === f1.id, vide = orderRescue([f1], f1) === null && orderRescue([], bz) === null;
    t = 0; while (t < 40 && bz.down && !bz.dead) { WT.run(0.5); t += 0.5; } const sauve = !bz.dead && (!bz.down || bz.stab);
    const ok = parMed && parFus && vide && sauve && cls === '210' && premier === 'urgent' && repris && retour && on && plusProche && admis && debout && leve;
    return { ok, detail: `classes de triage ${cls} (0 urgent, 1 grave, 2 stabilisé), poids pour un véhicule sanitaire ${poids} ; trois blessés à la même distance : l’ambulance part vers le ${premier} ; infirmier en route : soigne ${soigne ? 'oui' : 'NON'}, reprend sa route jusqu’au bout ${repris ? 'oui' : 'NON'} ; infirmier à son poste : s’éloigne de ${Math.round(loin)} px pour soigner, revient ${retour ? 'oui' : 'NON (à ' + Math.round(dist(med2.x, med2.y, P.x, P.y)) + ' px, ' + (med2.medResumed || 0) + ' reprise, blessé ' + (bl2.down ? 'à terre' : 'debout') + ', ' + t + ' s)'} ; ordre « Secourir » : infirmier choisi avant le fantassin plus proche ${parMed ? 'oui' : 'NON'}, fantassin seul ${parFus ? 'oui' : 'NON'}, blessé pris en charge ${sauve ? 'oui' : 'NON'} ; poste avancé : choisi par l’autre ambulance ${plusProche ? 'oui' : 'NON'}, blessé admis ${admis ? 'oui' : 'NON'}, sur pied en ${tSoin} s ${debout ? 'oui' : 'NON'} ; ordre de mouvement : poste levé, blessé laissé stabilisé ${leve ? 'oui' : 'NON'}` };
  } },
  { id: 'logistique_itineraire', titre: 'Convoi logistique : détour si la route est menacée, unité isolée prioritaire, escorte et colonne de l’IA', seed: 746, run() {
    const L = WT.openLine(620) || WT.openLine(520); if (!L) return { ok: false, detail: 'aucune ligne dégagée' }; G.cheat.freeze = true;
    const go = abl => { G.ablLogRoute = abl; const tr = WT.spawn('supply_truck', 0, L.x, L.y), dst = WT.spawn('rifleman', 0, L.x + 760, L.y, true); dst.holdFire = true; dst.ammo = 0; tr.holdFire = true;
      const foes = [0, 1, 2].map(k => { const e = WT.spawn('rifleman', 1, L.x + 380, L.y - 20 + k * 20, true); e.holdFire = true; e.manualT = 1e9; e.seenAt[0] = G.time + 999; e.everSeen[0] = true; return e; });
      logSend(tr, dst); let dmin = 1e9, t = 0; const T = G.teams[0], r0 = T.logReroutes || 0; while (t < 40 && dist(tr.x, tr.y, dst.x, dst.y) > 150) { WT.run(0.5); t += 0.5; for (const e of foes) dmin = Math.min(dmin, dist(tr.x, tr.y, e.x, e.y)); }
      const out = { dmin: Math.round(dmin), rer: (T.logReroutes || 0) - r0, t, arr: dist(tr.x, tr.y, dst.x, dst.y) <= 150 }; for (const u of [tr, dst].concat(foes)) u.dead = true; WT.run(0.2); G.ablLogRoute = false; return out; };
    const avec = go(false), sans = go(true);
    const seul = WT.spawn('rifleman', 0, L.x + 300, L.y + 300, true), iso1 = logIsolated(seul), ami = WT.spawn('rifleman', 0, L.x + 340, L.y + 300, true); WT.run(0.1); const iso2 = logIsolated(seul); seul.dead = ami.dead = true; WT.run(0.2);
    // IA : deux camions partent du même côté, des fantassins libres les escortent, le second suit le premier
    const T1 = G.teams[1], t1 = WT.spawn('supply_truck', 1, L.x, L.y - 40), t2 = WT.spawn('supply_truck', 1, L.x - 60, L.y + 40), d1 = WT.spawn('rifleman', 1, L.x + 900, L.y - 40), d2 = WT.spawn('rifleman', 1, L.x + 900, L.y + 60), libres = [0, 1, 2, 3].map(k => WT.spawn('rifleman', 1, L.x - 40 + k * 16, L.y + 100, true));
    logSend(t1, d1); logSend(t2, d2); const e0 = T1.logEscorts || 0, c0 = T1.logConvoys || 0; aiLogConvoy(T1); const esc = libres.filter(u => u.support === t1 || u.support === t2).length, nEsc = (T1.logEscorts || 0) - e0, col = (T1.logConvoys || 0) - c0, suit = t2.convLead === t1.id;
    logDrop(t1, 0); logDrop(t2, 0); aiLogConvoy(T1); const releve = libres.every(u => !u.support && !u.logEsc);
    const ok = avec.rer >= 1 && sans.rer === 0 && avec.arr && !sans.arr && avec.dmin > 240 && iso1 && !iso2 && nEsc === 2 && esc === 4 && col === 1 && suit && releve;
    return { ok, detail: `trois ennemis repérés sur la route directe : ${avec.rer} détour, le camion passe à ${avec.dmin} px d’eux au plus près et ${avec.arr ? 'arrive en ' + avec.t + ' s' : 'N’ARRIVE PAS'} (sans le calcul d’itinéraire : ${sans.rer} détour, il s’approche à ${sans.dmin} px, se met à l’abri et ${sans.arr ? 'ARRIVE' : 'n’arrive pas en 40 s'}) ; unité seule : isolée ${iso1 ? 'oui' : 'NON'}, avec un camarade à 40 px ${iso2 ? 'OUI' : 'non'} ; IA : ${nEsc} escortes formées (${esc} fantassins libres), ${col} mise en colonne, le second camion suit le premier ${suit ? 'oui' : 'NON'} ; mission finie : escortes relevées ${releve ? 'oui' : 'NON'}` };
  } },
  { id: 'altitude_evacuation_detachement', titre: 'Relief sur l’aérodrome et en mission, portée et souffle selon l’altitude, évacuation par véhicule de troupe, escorte prélevée, fin de mission de défense', seed: 747, run() {
    const L = WT.openLine(520) || WT.openLine(400); if (!L) return { ok: false, detail: 'aucune ligne dégagée' }; G.cheat.freeze = true; World.keep.fill(0);
    const cx0 = Math.floor(L.x / CELL), X = k => (cx0 + k) * CELL + 12;
    // portée : dix mètres de surplomb donnent dix pour cent de portée en plus, et autant en moins dans l'autre sens (plafonné)
    const a = WT.spawn('rifleman', 0, X(2), L.y, true), b = WT.spawn('rifleman', 1, X(12), L.y, true); a.holdFire = b.holdFire = true; const r0 = rangeVs(a, b);
    reliefReset(); World.relief = true; for (let y = 0; y < GH; y++) for (let x = 0; x <= cx0 + 4; x++) World.elev[x + y * GW] = 10; const rUp = rangeVs(a, b) / r0, rDown = rangeVs(b, a) / r0; a.dead = b.dead = true; WT.run(0.2);
    // souffle : deux hommes à la même distance d'un obus, l'un derrière une crête
    reliefReset(); World.relief = true; for (let y = 0; y < GH; y++) for (let k = -5; k <= 5; k++) World.elev[cx0 + 13 + k + y * GW] = 12 * Math.exp(-(k * k) / 6); reliefSteep();
    const s1 = WT.spawn('rifleman', 0, X(10) - 96, L.y, true), s2 = WT.spawn('rifleman', 0, X(10) + 96, L.y, true); s1.holdFire = s2.holdFire = true; s1.manualT = s2.manualT = 1e9; WT.run(0.1); const h1 = s1.hp, h2 = s2.hp; explode(X(10), L.y, 60, 0, 150, 1, null, null, false); const dExp = h1 - s1.hp, dMask = h2 - s2.hp; s1.dead = s2.dead = true; reliefReset(); World.navDirty = true; WT.run(0.2);
    // tir courbe : derrière un à-pic de 26 m, le canon (flèche basse) touche la crête, le mortier (flèche haute) passe
    reliefReset(); World.relief = true; for (let y = 0; y < GH; y++) for (let k = 0; k <= 3; k++) World.elev[cx0 + 14 + k + y * GW] = 26; const tgtX = X(18) + 14, canon = reliefArc(X(0), L.y, tgtX, L.y, RELIEF.arcLow), mortier = reliefArc(X(0), L.y, tgtX, L.y, RELIEF.arcHigh), loin = reliefArc(X(0), L.y, X(21) + 20, L.y, RELIEF.arcLow); reliefReset(); const platArc = reliefArc(X(0), L.y, tgtX, L.y, RELIEF.arcLow); World.navDirty = true;
    // évacuation par un véhicule de troupe
    const apc = WT.spawn('apc', 0, L.x + 120, L.y), w = [0, 1].map(k => { const u = WT.spawn('rifleman', 0, L.x + 260, L.y - 20 + k * 40, true); goDown(u); u.bleed = 300; return u; }); apc.holdFire = true; const on = medevacSet(apc, true); let charge = 0, t = 0; while (t < 60 && !w.every(u => u.inTent && u.inTent !== apc)) { WT.run(0.5); t += 0.5; charge = Math.max(charge, apc.load.length); }
    const livres = w.filter(u => !u.dead && u.inTent && u.inTent !== apc || (!u.down && !u.dead)).length, tEvac = t; medevacSet(apc, false); for (const u of w.concat([apc])) u.dead = true; WT.run(0.2);
    // IA : aucune unité libre, route menacée : trois hommes sont prélevés sur l'escouade de six
    const T1 = G.teams[1], tr = WT.spawn('supply_truck', 1, L.x, L.y - 40), dst = WT.spawn('rifleman', 1, L.x + 900, L.y - 40), sq = [0, 1, 2, 3, 4, 5].map(k => WT.spawn('rifleman', 1, L.x - 60 + k * 14, L.y + 90, true)), S = { units: sq.slice(), dead: false, cx: L.x, cy: L.y + 90, obj: null, objT: 0 }; for (const u of sq) u.squad = S; T1.squads = [S];
    logSend(tr, dst); tr.job.danger = 2; const d0 = T1.logDetach || 0; aiLogConvoy(T1); const det = (T1.logDetach || 0) - d0, esc = sq.filter(u => u.support === tr).length, reste = S.units.length; for (const u of sq.concat([tr, dst])) u.dead = true; T1.squads = []; WT.run(0.2);
    // cartes et missions
    const g = (mode, relief) => { Math.random = mulberry32(5); initGame({ seed: 7, mode, relief }); return { map: World.map, rel: World.relief }; };
    const air = g('m_op1', true); let piste = 0; for (let x = 36; x < 124; x++) piste = Math.max(piste, Math.abs(World.elev[x + 48 * GW])); const airOk = air.map === 'airhills' && air.rel && World.elevMax > 8 && piste < 0.01 && reliefReach(true) && reliefReach(false);
    const plat = g('m_op1', false), platOk = plat.map === 'airfield' && !plat.rel;
    g('m_ev_halloween', false); const est = G.units.filter(u => u.evt === 3).every(u => u.x > G.points[2].x + 150);
    const fin = mode => { g(mode, false); G.paused = false; for (const u of G.units) if (u.team === 1 && u.def.hq) u.dead = true; for (let i = 0; i < 90 && !G.over; i++) simStep(1 / 30); return !!G.over; }, defFin = fin('m_def2'), offFin = fin('m_def1');
    genMap(WT.MAP_SEED, 2, 'airduel'); const duel = World.pts.length === 5 && World.pts.every(p => World.pts.some(q => Math.abs(p.cx + q.cx - (GW - 1)) <= 1 && Math.abs(p.cy + q.cy - (GH - 1)) <= 1)), dHq = World.pts.map(p => Math.round(Math.hypot(p.cx - World.hq[0].cx, p.cy - World.hq[0].cy))).sort((a, b) => a - b).join(','), dHq2 = World.pts.map(p => Math.round(Math.hypot(p.cx - World.hq[1].cx, p.cy - World.hq[1].cy))).sort((a, b) => a - b).join(','); genMap(WT.MAP_SEED, 2);
    const ok = duel && canon < 0.95 && mortier === 1 && loin === 1 && platArc === 1 && Math.abs(rUp - 1.1) < 0.005 && Math.abs(rDown - 0.94) < 0.005 && dExp > 0 && dMask < dExp * 0.6 && dMask > 0 && on && charge >= 1 && livres === 2 && det === 1 && esc === 3 && reste === 3 && airOk && platOk && est && !defFin && offFin;
    return { ok, detail: `portée depuis 10 m de surplomb × ${rUp.toFixed(2)}, vers le haut × ${rDown.toFixed(2)} ; obus à 96 px : ${dExp.toFixed(0)} de dégâts à découvert, ${dMask.toFixed(0)} derrière la crête ; cible à 38 px derrière un à-pic de 26 m : obus de canon arrêté à ${Math.round(canon * 100)} % du trajet, mortier ${mortier === 1 ? 'passe' : 'ARRÊTÉ'}, cible 80 px plus loin ${loin === 1 ? 'atteinte' : 'MASQUÉE'} ; véhicule de troupe à l’évacuation : ${charge} blessé(s) à bord au plus, ${livres}/2 remis au poste de secours en ${tEvac} s ; escorte : ${det} prélèvement, ${esc} hommes pour le camion, ${reste} restent à l’escouade ; aérodrome vallonné en mission : ${airOk ? 'relief, piste plate, tout accessible' : 'NON'} ; sans le choix Collines : ${platOk ? 'plat' : 'RELIEF'} ; aérodrome « duel » : objectifs symétriques ${duel ? 'oui' : 'NON'} (distances en cases, base sud-ouest ${dHq}, base nord-est ${dHq2}) ; blessés de « Nuit sans lune » à l’est du pont ${est ? 'oui' : 'NON'} ; QG ennemi détruit : « Ligne de défense » ${defFin ? 'S’ARRÊTE' : 'continue'}, « Tête de pont » ${offFin ? 'gagnée' : 'CONTINUE'}` };
  } },
  { id: 'profil_etoiles_medailles', titre: 'Profil militaire : étoiles, médailles, grade, parties qui ne comptent pas, export et import', seed: 748, run() {
    const P = profNew(), R = (o) => Object.assign({ mode: 'm_def1', mission: 'm_def1', won: true, time: 300, lost: 10, start: 20, kills: 30, saved: 0, hasBonus: false, bonusAll: false, relief: false }, o);
    const st = [profStars(R({ lost: 12 })), profStars(R({ lost: 10 })), profStars(R({ lost: 5 })), profStars(R({ won: false })), profStars(R({ hasBonus: true, lost: 2 })), profStars(R({ hasBonus: true, bonusAll: true, lost: 9 })), profStars(R({ hasBonus: true, bonusAll: true, lost: 6 })), profStars(R({ mission: null, lost: 0 }))].join('');
    const a = profApply(P, R({ lost: 12 })), b = profApply(P, R({ lost: 5, time: 200 })), c = profApply(P, R({ lost: 12, time: 400 })), m = P.missions.m_def1;
    const garde = m.stars === 3 && m.best === 200 && m.played === 3 && !c.best && a.xp === 160 && b.xp === 210 && c.xp === 110;
    for (const k of ['m_def2', 'm_op1', 'm_op2']) profApply(P, R({ mission: k, lost: 1 })); const camp = !!P.medals.campagne && !!P.medals.parfait && !!P.medals.trois && !!P.medals.econome && !!P.medals.premiere && !P.medals.dix;
    const ev = profApply(P, R({ mission: 'm_ev_noel', mode: 'm_ev_noel', relief: true, saved: 5 })), evOk = ev.medals.includes('ev_noel') && ev.medals.includes('collines') && ev.medals.includes('sauveteur');
    const perdu = profApply(P, R({ won: false, mission: null, mode: 'classic' })), perduOk = perdu.xp === 10 && !perdu.medals.length;
    const rk = [0, 199, 200, 999, 1000, 6500, 99999].map(x => profRank(x).name).join(',');
    // une vraie fin de partie : inscrite pour le joueur, ignorée en spectateur, avec triche, ou si le camp est confié à l'IA
    const fin = (prep) => { Math.random = mulberry32(4); initGame({ seed: 7, mode: 'm_def1' }); G.paused = false; for (let i = 0; i < 20; i++) simStep(1 / 30); prep(); G.over = { winner: 0, time: 120, mission: 'm_def1' }; return profResult(); };
    const tst = Main.testing; Main.testing = false;   // la suite tourne en mode essai, qui n'inscrit rien : on le lève le temps de la mesure
    const r1 = fin(() => { }), r2 = fin(() => { G.cheat.used = true; }), r3 = fin(() => { G.teams[0].ai = true; }), r4 = fin(() => { G.observer = true; }); G.observer = false; Main.testing = true; const r5 = fin(() => { }); Main.testing = tst;
    const vrai = !!r1 && r1.won && r1.mission === 'm_def1' && r1.start > 5 && r1.hasBonus === MISSIONS.m_def1.obj.some(o => o.bonus) && !r2 && !r3 && !r4 && !r5;
    const txt = JSON.stringify(P), back = JSON.parse(txt), valide = profValid(back) && !profValid({ v: 2 }) && !profValid(null) && profTotalStars(back) === 14;
    const ok = st === '12301230' && garde && camp && evOk && perduOk && rk === 'Recrue,Recrue,Caporal,Sergent,Adjudant,Colonel,Colonel' && vrai && valide;
    return { ok, detail: `étoiles selon pertes et bonus : ${st} (attendu 12301230) ; même mission rejouée : record gardé ${garde ? 'oui' : 'NON'} (${a.xp}, ${b.xp} puis ${c.xp} points) ; quatre missions de campagne à trois étoiles : médailles Campagne, Campagne exemplaire, Sans faute, Économe du sang ${camp ? 'oui' : 'NON'} ; mission de Noël sur relief avec cinq blessés sauvés : trois médailles ${evOk ? 'oui' : 'NON'} ; défaite : 10 points, aucune médaille ${perduOk ? 'oui' : 'NON'} ; grades ${rk} ; fin de partie réelle inscrite ${r1 ? 'oui' : 'NON'} (force de départ ${r1 ? r1.start : '?'}), avec triche ${r2 ? 'INSCRITE' : 'ignorée'}, camp confié à l’IA ${r3 ? 'INSCRITE' : 'ignorée'}, spectateur ${r4 ? 'INSCRITE' : 'ignorée'}, essai automatique ${r5 ? 'INSCRIT' : 'ignoré'} ; profil exporté puis relu : ${valide ? '14 étoiles retrouvées' : 'NON'}` };
  } },
  { id: 'veterans_points_commandement', titre: 'Vétérans persistants et points de commandement : entrée au registre, rappel payant, remplacement sans renfort, mort définitive', seed: 749, run() {
    const P = profNew(), R = (o) => Object.assign({ mode: 'classic', mission: null, won: true, time: 300, lost: 5, start: 20, kills: 30, saved: 0, hasBonus: false, bonusAll: false, relief: false }, o);
    // première partie : quatre gradés survivent, trois entrent au registre (les plus expérimentés)
    const a = profApply(P, R({ vets: { deployed: [], lost: [], alive: [], fresh: [{ type: 'rifleman', xp: 3, rank: 1 }, { type: 'tank', xp: 15, rank: 3 }, { type: 'sniper', xp: 8, rank: 2 }, { type: 'rifleman', xp: 4, rank: 1 }] } }));
    const entre = a.vet.joined.length === 3 && P.roster.map(v => v.type).join() === 'tank,sniper,rifleman' && P.roster[2].xp === 4, cp1 = P.cp, gain = a.cp;
    // rappel : le char (50) et le tireur d'élite (30) demandés, 35 points en caisse, donc un seul part ; il remplace une unité, il ne s'ajoute pas
    P.recall = [P.roster[0].id, P.roster[1].id]; const cpAvant = P.cp;
    const L = WT.openLine(300) || WT.openLine(200); const us = [WT.spawn('tank', 0, L.x, L.y), WT.spawn('sniper', 0, L.x + 60, L.y, true), WT.spawn('rifleman', 0, L.x + 90, L.y, true)], n0 = G.units.length;
    const d = vetDeploy(P, us), remplace = G.units.length === n0 && d.ids.length === 1 && d.poor.length === 1 && d.cost === 30 && P.cp === cpAvant - 30 && us[1].vetId === P.roster[1].id && us[1].rank === 2 && us[1].xp === 8 && !!us[1].vname && !us[0].vetId;
    // type absent de la force : rien n'est débité
    P.cp = 200; P.recall = [P.roster[0].id]; const d2 = vetDeploy(P, [us[2]]), absent = d2.ids.length === 0 && d2.missing.length === 1 && P.cp === 200;
    // le vétéran progresse puis survit : son expérience est gardée ; un autre tombe : il quitte le registre et la liste de rappel
    const d3 = vetDeploy(P, us), tankId = P.roster[0].id, snId = P.roster[1].id; G.vets = d3.ids.slice().concat([snId]); G.vetLost = [];
    us[1].xp = 14; us[1].rank = 3; killUnit(us[0]); const tombe = G.vetLost.includes(tankId); P.recall = [tankId, snId];
    const b = profApply(P, R({ won: false, vets: { deployed: G.vets, lost: G.vetLost.slice(), alive: [{ id: snId, xp: 14, rank: 3 }], fresh: [] } })), sn = P.roster.find(v => v.id === snId);
    const suite = tombe && b.vet.fallen.length === 1 && b.vet.promoted.length === 1 && !P.roster.some(v => v.id === tankId) && sn.rank === 3 && sn.xp === 14 && sn.games === 2 && P.fallen === 1 && P.recall.join() === String(snId) && b.cp === 5;
    // registre plein : un nouveau plus expérimenté remplace le moins expérimenté des non-rappelés, jamais un rappelé
    while (P.roster.length < VET.max) P.roster.push({ id: ++P.vetN, type: 'rifleman', name: 'X', rank: 1, xp: 3 + P.roster.length, games: 1 }); const faible = P.roster.slice().sort((x, y) => x.xp - y.xp)[0]; P.recall = [faible.id];
    const c = vetAfter(P, { deployed: [], lost: [], alive: [], fresh: [{ type: 'apc', xp: 20, rank: 3 }, { type: 'apc', xp: 1, rank: 1 }] }), plein = P.roster.length === VET.max && c.joined.length === 1 && P.roster.some(v => v.id === faible.id) && P.roster.some(v => v.type === 'apc');
    // un profil de la 0.22.0, sans ces champs, est complété à la lecture
    const vieux = profFill({ v: 1, name: 'A', xp: 300, played: 3, won: 2, time: 0, kills: 0, lost: 0, saved: 0, missions: {}, medals: {} }), migr = profValid(vieux) && vieux.cp === 0 && Array.isArray(vieux.roster) && vieux.xp === 300;
    const ok = entre && gain === 35 && remplace && absent && suite && plein && migr && VET.cost.join() === '0,15,30,50';
    return { ok, detail: `victoire avec quatre gradés : ${a.vet.joined.length} entrent au registre (${entre ? 'les plus expérimentés' : 'NON'}), ${gain} points de commandement gagnés ; rappel de deux vétérans avec ${cpAvant} points : ${d.ids.length} déployé pour ${d.cost} points, ${d.poor.length} refusé faute de points, force inchangée ${remplace ? 'oui' : 'NON'} ; type absent de la force : rien débité ${absent ? 'oui' : 'NON'} ; char vétéran détruit : retiré du registre ${suite ? 'oui' : 'NON'}, tireur d’élite promu et gardé (${sn.games} parties) ; registre plein : le moins expérimenté non rappelé cède sa place ${plein ? 'oui' : 'NON'} ; ancien profil complété ${migr ? 'oui' : 'NON'}` };
  } },
  { id: 'defi_du_jour_modificateurs', titre: 'Défi du jour tiré de la date, modificateurs de partie, série et récompense au profil', seed: 750, run() {
    const a = dailySpec('2026-12-25'), b = dailySpec('2026-12-25'), c = dailySpec('2026-12-26'), same = JSON.stringify(a) === JSON.stringify(b), diff = a.seed !== c.seed;
    let bad = 0, kinds = new Set(), modes = new Set(); for (let d = 1; d <= 120; d++) { const sp = dailySpec(dailyDate(new Date(2027, 0, d))); if (sp.mods.length !== 2 || modsClean(sp.mods).length !== 2 || (sp.mode === 'quick' && sp.mods.includes('chrono')) || sp.seed < 1) bad++; sp.mods.forEach(m => kinds.add(m)); modes.add(sp.mode); }
    const conflit = modsClean(['brume', 'boue', 'nuit', 'brume', 'inconnu']).join(), veille = dailyPrev('2027-03-01') === '2027-02-28' && dailyPrev('2027-01-01') === '2026-12-31';
    // les modificateurs changent bien la partie, et pas les missions
    const O = modsOpts({ mode: 'classic', seed: 9 }, ['brume', 'nuit', 'renfort', 'penurie', 'aguerris', 'chrono']); Math.random = mulberry32(3); initGame(O); const s0 = G.teams[0].supply, m0 = G.teams[1].mult; modsAfter(O.mods);
    const applique = G.env.wx === 'mist' && G.env.k === 1.6 && G.env.night === 'night' && G.teams[0].supply === Math.round(s0 / 2) && Math.abs(G.teams[1].mult - m0 * 1.3) < 1e-9 && G.limit === 720 && G.units.filter(u => u.team === 1 && u.kind === 'inf').every(u => u.rank >= 1) && G.units.filter(u => u.team === 0 && u.kind === 'inf').every(u => !u.rank) && G.mods.length === 6;
    const OM = modsOpts({ mode: 'm_def1' }, ['nuit', 'penurie']), missionIntacte = OM.mods.length === 0 && !OM.night;
    const OR = modsOpts({ mode: 'classic', seed: 9 }, ['collines']); Math.random = mulberry32(3); initGame(OR); const relief = World.relief && G.mapKind === 'hills'; Math.random = mulberry32(3); initGame({ seed: 9, mode: 'classic' });
    // profil : une victoire par date, série si la veille est gagnée, pas de double récompense
    const P = profNew(), R = (o) => Object.assign({ mode: 'classic', mission: null, won: true, time: 300, lost: 5, start: 20, kills: 30, saved: 0, hasBonus: false, bonusAll: false, relief: false }, o);
    const j1 = profApply(P, R({ daily: '2027-02-01' })), j1b = profApply(P, R({ daily: '2027-02-01' })), j2 = profApply(P, R({ daily: '2027-02-02' })), j3 = profApply(P, R({ daily: '2027-02-03' })), perdu = profApply(P, R({ daily: '2027-02-04', won: false })), j6 = profApply(P, R({ daily: '2027-02-06' }));
    const serie = j1.daily.streak === 1 && j1.daily.cp === 30 && !j1b.daily && j2.daily.streak === 2 && j2.daily.cp === 35 && j3.daily.streak === 3 && j3.medals.includes('serie3') && !perdu.daily && j6.daily.streak === 1 && P.daily.best === 3 && P.daily.wins === 4 && j1.medals.includes('defi');
    const ok = same && diff && !bad && kinds.size === Object.keys(MODS).length && modes.size === 2 && conflit === 'brume,nuit' && veille && applique && missionIntacte && relief && serie;
    return { ok, detail: `même date, même défi ${same ? 'oui' : 'NON'} ; lendemain différent ${diff ? 'oui' : 'NON'} ; 120 jours : ${bad} défi mal formé, ${kinds.size}/${Object.keys(MODS).length} modificateurs utilisés, ${modes.size} modes ; conflits écartés (${conflit}) ; six modificateurs appliqués à une bataille ${applique ? 'oui' : 'NON'} (ravitaillement ${s0} → ${G.teams[0] ? Math.round(s0 / 2) : '?'}) ; missions non modifiées ${missionIntacte ? 'oui' : 'NON'} ; « Collines » donne une carte à relief ${relief ? 'oui' : 'NON'} ; série 1, 2, 3 puis rupture et reprise à 1 ${serie ? 'oui' : 'NON'} (récompenses ${j1.daily.cp}, ${j2.daily.cp}, ${j3.daily.cp} points ; rien la seconde fois le même jour)` };
  } },
  { id: 'depot_avance_transferts', titre: 'Dépôt avancé : transfert ordonné puis automatique, munitions et carburant sur son stock, rechargement des camions, grand livre équilibré', seed: 751, run() {
    const L = WT.openLine(620) || WT.openLine(520); if (!L) return { ok: false, detail: 'aucune ligne dégagée' }; G.cheat.freeze = true; const T = G.teams[0], hq = teamHQ(0);
    const st = WT.spawn('fdepot', 0, L.x + 520, L.y), vide = depotInit(st).stock === 0 && depotMax(st) === STORE.max && isDepot(st) && isDepot(hq) && depotMax(hq) === DEPOT.max;
    // transfert ordonné : le camion décharge au dépôt
    const tr = WT.spawn('supply_truck', 0, L.x + 200, L.y); tr.holdFire = true; tr.logAuto = false; const c0 = tr.cargo, okSet = xferSet(tr, st), refus = !xferSet(tr, hq); let t = 0; while (t < 60 && tr.xfer) { WT.run(0.5); t += 0.5; }
    const verse = Math.round(st.stock), tXfer = t, transfert = okSet && verse > 100 && Math.abs(c0 - tr.cargo - st.stock) < 1;
    // le dépôt recomplète un fantassin à sec, sur son stock ; un véhicule y prend du carburant
    const f = WT.spawn('rifleman', 0, st.x + 60, st.y + 50, true); f.holdFire = true; f.manualT = 1e9; f.ammo = 0; const v = WT.spawn('apc', 0, st.x - 70, st.y + 60); v.holdFire = true; v.fuel = v.def.fuel * 0.3; const s1 = st.stock; tr.dead = true; WT.run(8);
    const munitions = f.ammo >= f.def.ammo * 0.9, carburant = v.fuel > v.def.fuel * 0.31, puise = st.stock < s1 - 1;
    // hors de portée : rien
    const loin = WT.spawn('rifleman', 0, st.x + 260, st.y, true); loin.holdFire = true; loin.manualT = 1e9; loin.ammo = 0; WT.run(3); const portee = loin.ammo === 0; f.dead = v.dead = loin.dead = true; WT.run(0.2);
    // automatique : dépôt sous 35 %, un camion libre et chargé part le garnir ; puis il recharge au dépôt garni le plus proche
    st.stock = 100; logLed(0).lostStock += 0; const tr2 = WT.spawn('supply_truck', 0, st.x - 260, st.y); tr2.holdFire = true; tr2.manualT = 0; const led0 = logCheck(0); t = 0; let parti = false; while (t < 50 && !(parti && !tr2.xfer)) { WT.run(0.5); t += 0.5; if (tr2.xfer === st) parti = true; }
    const auto = parti && st.stock > 300 && (T.xferAuto || 0) >= 1;
    st.stock = 800; tr2.cargo = 1; tr2.xfer = null; tr2.returning = false; tr2.x = st.x - 150; tr2.y = st.y; const lieu = logDepot(tr2) === st; G.ablStore = true; const sansDepot = logDepot(tr2) === hq; G.ablStore = false;
    // un dépôt en chantier ne sert à rien
    const site = WT.spawn('fdepot', 0, L.x + 300, L.y + 200); site.site = true; site.stock = 500; tr2.x = site.x - 100; tr2.y = site.y; const chantier = logDepot(tr2) !== site; site.dead = true;
    const ch = logCheck(0), livre = Math.abs(ch.depots) < 2 + Math.abs(led0.depots) + 800 && Math.abs(ch.camions) < 2 + Math.abs(led0.camions) + 250;
    const ok = vide && refus && transfert && munitions && carburant && puise && portee && auto && lieu && sansDepot && chantier && BUILD_LIST.includes('fdepot');
    return { ok, detail: `dépôt neuf : vide, capacité ${STORE.max} ${vide ? 'oui' : 'NON'} ; transfert ordonné : ${verse} déchargés en ${tXfer} s, cargaison et stock concordent ${transfert ? 'oui' : 'NON'}, transfert vers le QG refusé ${refus ? 'oui' : 'NON'} ; fantassin à sec recomplété ${munitions ? 'oui' : 'NON'}, véhicule ravitaillé en carburant ${carburant ? 'oui' : 'NON'}, stock entamé ${puise ? 'oui' : 'NON'} ; à 260 px : ${portee ? 'rien' : 'SERVI'} ; dépôt à 100 : un camion libre part le garnir ${auto ? 'oui' : 'NON'} (stock ${Math.round(st.stock)}) ; camion vide près d’un dépôt garni : il y recharge ${lieu ? 'oui' : 'NON'}, sans dépôts avancés il retourne au QG ${sansDepot ? 'oui' : 'NON'} ; chantier ignoré ${chantier ? 'oui' : 'NON'}` };
  } },
  { id: 'campagne_persistante', titre: 'Campagne persistante : enchaînement des quatre missions, corps de gradés, réserve, fusiliers manquants, échec, fin', seed: 752, run() {
    const P = profNew(), R = (o) => Object.assign({ mode: 'm_def1', mission: 'm_def1', won: true, time: 300, lost: 4, start: 20, kills: 30, saved: 0, hasBonus: false, bonusAll: false, relief: false }, o), V = ranked => ({ deployed: [], lost: [], alive: [], fresh: [], ranked });
    const depart = campMission(P.camp) === 'm_def1' && P.camp.reserve === CAMP.reserve;
    // étape 1 gagnée avec 4 pertes sur 20 (trois étoiles) : + 3 à la réserve, 4 remplacés, deux gradés au corps
    const a = profApply(P, R({ camp: { step: 0 }, vets: V([{ type: 'rifleman', xp: 8, rank: 2 }, { type: 'sniper', xp: 3, rank: 1 }]) })), e1 = a.camp.won && a.stars === 3 && P.camp.reserve === CAMP.reserve + 3 - 4 && P.camp.step === 1 && P.camp.corps.length === 2 && a.camp.short === 0 && a.camp.next === 'm_def2';
    // échec à l'étape 2 : un homme de moins en réserve, même mission
    const b = profApply(P, R({ mission: 'm_def2', won: false, camp: { step: 1 } })), r2 = P.camp.reserve, e2 = !b.camp.won && P.camp.step === 1 && r2 === CAMP.reserve - 2 && P.camp.tries === 1;
    // étape 2 gagnée de justesse, 18 pertes sur 20 (une étoile) : la réserve ne suffit pas, il manquera des fusiliers (plafonné à six)
    const c = profApply(P, R({ mission: 'm_def2', lost: 18, camp: { step: 1 }, vets: V([{ type: 'rifleman', xp: 14, rank: 3 }]) })), e3 = c.stars === 1 && P.camp.reserve === 0 && c.camp.drawn === r2 + 1 && P.camp.short === Math.min(CAMP.shortMax, 18 - c.camp.drawn) && P.camp.step === 2;
    // un résultat qui ne correspond pas à l'étape en cours est ignoré
    const hors = profApply(P, R({ camp: { step: 0 } })).camp === null && P.camp.step === 2;
    // départ réel de l'étape 3 : le gradé retrouve son grade, des fusiliers manquent, jamais plus de la moitié
    Math.random = mulberry32(5); initGame({ seed: 7, mode: campMission(P.camp) }); const mine = G.units.filter(u => u.team === 0), rif0 = mine.filter(u => u.type === 'rifleman').length, n0 = mine.length;
    const d = campDeploy(P.camp, mine), rif1 = mine.filter(u => !u.dead && u.type === 'rifleman').length, elite = mine.some(u => !u.dead && u.type === 'rifleman' && u.rank === 3 && u.xp === 14);
    const depl = d.ranked === 1 && elite && d.removed === Math.min(P.camp.short, rif0 - Math.ceil(rif0 * 0.5)) && rif1 === rif0 - d.removed && rif1 >= Math.ceil(rif0 * 0.5);
    // fin : étapes 3 et 4 gagnées, campagne terminée, médaille, points, score ; « Démarrer » en ouvrira une nouvelle
    profApply(P, R({ mission: 'm_op1', lost: 2, camp: { step: 2 } })); const cpAvant = P.cp, f = profApply(P, R({ mission: 'm_op2', lost: 2, camp: { step: 3 } }));
    const fin = f.camp.done && P.camp.done && campMission(P.camp) === null && !!P.medals.campagne_suivie && P.campDone === 1 && P.campBest === campScore(P.camp) && P.cp - cpAvant >= CAMP.cpDone && P.camp.stars.join() === '3,1,3,3';
    const vieux = profFill({ v: 1, name: 'A', xp: 0, played: 0, won: 0, time: 0, kills: 0, lost: 0, saved: 0, missions: {}, medals: {} }), migr = campValid(vieux.camp) && vieux.camp.step === 0;
    const ok = depart && e1 && e2 && e3 && hors && depl && fin && migr;
    return { ok, detail: `départ : mission 1, réserve ${CAMP.reserve} ${depart ? 'oui' : 'NON'} ; étape 1 à trois étoiles, 4 pertes : réserve ${CAMP.reserve} → ${CAMP.reserve - 1}, deux gradés au corps ${e1 ? 'oui' : 'NON'} ; échec : mission rejouée, un homme en moins ${e2 ? 'oui' : 'NON'} ; 18 pertes : réserve vidée, ${P.camp.stars.length ? c.camp.short : '?'} fusiliers manquants (plafond ${CAMP.shortMax}) ${e3 ? 'oui' : 'NON'} ; résultat d’une autre étape ignoré ${hors ? 'oui' : 'NON'} ; départ réel de la mission 3 : ${rif0} fusiliers prévus, ${rif1} présents, le fusilier d’élite retrouve son grade ${depl ? 'oui' : 'NON'} ; fin : étoiles ${P.camp.stars.join('/')}, score ${campScore(P.camp)}, médaille et ${CAMP.cpDone} points ${fin ? 'oui' : 'NON'} ; ancien profil complété ${migr ? 'oui' : 'NON'}` };
  } },
  { id: 'meteo_terrain_difficulte_missions', titre: 'La météo, le terrain et la difficulté changent vraiment la partie ; « Dégel » et « Première ligne » ont leurs propres forces', seed: 753, run() {
    const M = {}; for (const [k, wx, th] of [['clair', 'clear', 'autumn'], ['pluie', 'rain', 'autumn'], ['neige', 'snow', 'autumn'], ['ete', 'clear', 'summer'], ['desert', 'clear', 'desert'], ['boue', 'clear', 'mud']]) {
      WT.fresh(900); G.cheat.freeze = true; envSet(wx, 'day', 1, th); const L = WT.openLine(520) || WT.openLine(400);
      const go = (type, turn) => { const u = WT.spawn(type, 0, L.x, L.y, type === 'rifleman'); u.holdFire = true; if (turn) u.ang = Math.PI / 2; orderMove(u, L.x + 400, L.y, 'move'); let t = 0, sk = 0; while (t < 60 && dist(u.x, u.y, L.x + 400, L.y) > 14) { WT.run(0.1); t += 0.1; sk = Math.max(sk, u.skid || 0); } const f = u.fat || 0; u.dead = true; WT.run(0.1); return { t: Math.round(t * 10) / 10, sk, f }; };
      const inf = go('rifleman'), cam = go('supply_truck', true);
      const r = WT.spawn('rifleman', 0, L.x, L.y + 40, true); r.holdFire = true; r.manualT = 1e9; WT.run(1); r.stam = 0.3; r.fat = 0; WT.run(8); const rec = r.stam - 0.3; r.dead = true;
      const obs = WT.spawn('rifleman', 0, L.x, L.y, true); obs.holdFire = true; obs.manualT = 1e9; G.reveal = false; let vu = 0; for (let d = 380; d <= 540; d += 40) { const e = WT.spawn('supply_truck', 1, L.x + d, L.y - 120); e.holdFire = true; e.seenAt[0] = -99; orderMove(e, L.x + d, L.y + 120, 'move'); let ok = false; for (let k = 0; k < 30; k++) { WT.run(0.1); if (Math.abs(e.y - L.y) < 40 && G.time - e.seenAt[0] < 0.3) ok = true; } if (ok) vu = d; e.dead = true; WT.run(0.1); } G.reveal = true;
      M[k] = { inf: inf.t, fat: inf.f, cam: cam.t, sk: cam.sk, rec, vu }; }
    const c = M.clair, meteo = M.pluie.cam > c.cam && M.neige.cam > M.pluie.cam && M.neige.inf > c.inf && M.pluie.inf === c.inf && c.sk === 0 && M.pluie.sk > 0.2 && M.neige.sk >= M.pluie.sk;
    const terrain = M.ete.fat > c.fat * 1.15 && M.ete.rec < c.rec * 0.85 && M.desert.rec < c.rec * 0.85 && M.desert.vu > c.vu && M.boue.cam > c.cam && M.boue.sk > 0.1 && M.ete.cam === c.cam;
    // difficulté : dans chaque mission, Recrue, Vétéran et Élite donnent trois réglages distincts
    let diffOk = 0; const ids = Object.keys(MISSIONS), lig = []; for (const m of ids) { const v = ['easy', 'normal', 'hard'].map(d => { Math.random = mulberry32(5); initGame({ seed: 7, mode: m, diff: d }); const en = G.units.filter(u => u.team === 1 && u.kind === 'inf'); return { mult: G.teams[1].mult, n: en.length, g: en.filter(u => u.rank >= 1).length }; });
      if (v[0].mult < v[1].mult && v[1].mult < v[2].mult && v[0].n < v[1].n && v[1].n === v[2].n && v[1].g === 0 && v[2].g === v[2].n) diffOk++; if (m === 'm_def2') lig.push(v.map(x => '×' + x.mult.toFixed(2) + ' ' + x.n + ' fant.').join(', ')); }
    // les deux missions refaites
    const F = m => { Math.random = mulberry32(5); initGame({ seed: 7, mode: m }); const n = (t, k) => G.units.filter(u => u.team === t && u.kind === k).length; return { i0: n(0, 'inf'), v0: n(0, 'veh'), i1: n(1, 'inf'), v1: n(1, 'veh'), tur: G.units.filter(u => u.team === 1 && u.type === 'turret').length, sup: G.teams[0].supply, vet: G.units.filter(u => u.team === 0 && u.kind === 'inf').every(u => u.rank === 2), dir: MISSIONS[m] && MISSIONS[m].ai ? MISSIONS[m].ai(1, G.mission) : null, pont: G.points.slice(1, 4).every(p => G.units.some(u => u.team === 1 && u.kind === 'inf' && dist(u.x, u.y, p.x, p.y) < 260)) }; };
    const dg = F('m_ev_printemps'), an = F('m_ev_anniv'), cl = F('classic');
    const missions = dg.v0 === 4 && dg.i0 > cl.i0 + 8 && dg.i1 > cl.i1 + 10 && dg.pont && dg.dir && dg.dir.task === 'defend' && dg.sup === 300 && an.vet && an.v0 === 4 && an.tur === 2 && an.i1 > cl.i1 + 5 && an.v1 >= 1;
    const ok = meteo && terrain && diffOk === ids.length && missions;
    return { ok, detail: `camion sur 400 px : clair ${c.cam} s, pluie ${M.pluie.cam} s, neige ${M.neige.cam} s, boue ${M.boue.cam} s ; dérapage en virage : clair ${c.sk.toFixed(2)}, pluie ${M.pluie.sk.toFixed(2)}, neige ${M.neige.sk.toFixed(2)} rad ; fantassin : clair ${c.inf} s, neige ${M.neige.inf} s ; fatigue de marche : automne ${c.fat.toFixed(3)}, été ${M.ete.fat.toFixed(3)}, désert ${M.desert.fat.toFixed(3)} ; souffle regagné en 8 s : automne ${c.rec.toFixed(2)}, été ${M.ete.rec.toFixed(2)}, désert ${M.desert.rec.toFixed(2)} ; camion roulant repéré à ${c.vu} px, au désert ${M.desert.vu} px ; difficulté distincte dans ${diffOk}/${ids.length} missions (Ligne de défense : ${lig[0]}) ; Dégel : ${dg.i0} fantassins et ${dg.v0} véhicules contre ${dg.i1} et ${dg.v1}, un poste à chaque pont ${dg.pont ? 'oui' : 'NON'} ; Première ligne : compagnie de vétérans ${an.vet ? 'oui' : 'NON'}, ${an.tur} tourelles et ${an.v1} blindé en face` };
  } },
  { id: 'missions_evenements', titre: 'Six missions d’événement : terrain et météo propres, objectifs jouables, victoire et échec', seed: 735, run() {
    const go = id => { Math.random = mulberry32(735); initGame({ seed: WT.MAP_SEED, mode: id }); G.paused = false; G.cheat.freeze = true; for (const u of G.units) if (u.kind !== 'struct') u.holdFire = true; WT.run(2); }, out = []; let ok = true; const note = (n, v, d) => { ok = ok && v; out.push(n + ' : ' + (v ? d : 'ÉCHEC (' + d + ')')); };
    const ids = Object.keys(MISSIONS).filter(k => MISSIONS[k].event), envs = ids.map(id => { go(id); return G.env.wx + (G.env.night === 'night' ? '+nuit' : '') + (G.env.theme !== 'autumn' ? '+' + G.env.theme : ''); });
    note('six missions', ids.length === 6 && new Set(envs).size >= 5 && ids.every(id => MISSIONS[id].obj.length >= 1 && MISSIONS[id].brief.length > 60), envs.join(', '));
    go('m_ev_noel'); const tr = G.units.filter(u => u.evt === 1), c = G.points[2]; tr.slice(0, 2).forEach((u, k) => { u.x = c.x - 40 - k * 50; u.y = c.y + 60; }); rebuildHash(); WT.run(2); const w1 = !!G.over && G.over.winner === 0; go('m_ev_noel'); for (const u of G.units.filter(u => u.evt === 1).slice(0, 2)) killUnit(u); WT.run(2); note('Noël', w1 && tr.length === 3 && !!G.over && G.over.winner === 1 && World.snow, 'deux camions au pont = victoire, deux camions perdus = échec');
    go('m_ev_an'); const rad = G.units.find(u => u.evt === 2), nuit = G.nightK === 1; killUnit(rad); WT.run(2); const al = G.mission.done.radar && !G.over, h = teamHQ(0); G.units.filter(u => u.team === 0 && u.kind === 'inf').slice(0, 3).forEach((u, k) => { u.x = h.x + 80 + k * 20; u.y = h.y + 90; }); rebuildHash(); WT.run(2); note('Nouvel An', !!rad && nuit && al && !!G.over && G.over.winner === 0 && denied(0, 'rifleman'), 'radar détruit puis trois hommes revenus = victoire, de nuit, sans production');
    go('m_ev_printemps'); const boue = World.theme === 'mud' && G.env.wx === 'rain' && !denied(0, 'rifleman'); let t3 = -1; for (let s = 0; s < 130 && t3 < 0; s++) { for (const i of [1, 2, 3]) mOwn(i, 0); WT.run(1); if (G.over) t3 = Math.round(G.time); } note('Printemps', boue && t3 >= 120 && t3 <= 126 && G.over.winner === 0, 'trois ponts tenus deux minutes = victoire à ' + t3 + ' s, boue et pluie');
    go('m_ev_ete'); const des = World.theme === 'desert' && World.map === 'airfield'; G.time = 479; mOwn(3, 0); WT.run(3); const w4 = !!G.over && G.over.winner === 0; go('m_ev_ete'); let t4 = -1; for (let s = 0; s < 70 && t4 < 0; s++) { mOwn(3, 1); WT.run(1); if (G.over) t4 = Math.round(G.time); } note('Été', des && w4 && t4 >= 60 && t4 <= 64 && G.over.winner === 1, 'dépôt tenu huit minutes = victoire, perdu une minute = échec');
    go('m_ev_halloween'); const bl = G.units.filter(u => u.evt === 3), tous = bl.length === 4 && bl.every(u => u.down), brume = G.env.wx === 'mist' && G.nightK === 1; bl.slice(0, 3).forEach(u => revive(u)); WT.run(2); const pasEncore = !G.over && G.mission.done.blesses, hq = teamHQ(0); bl.slice(0, 3).forEach((u, k) => { u.x = hq.x + 90 + k * 20; u.y = hq.y + 100; }); rebuildHash(); WT.run(2); note('Halloween', tous && brume && pasEncore && !!G.over && G.over.winner === 0, 'trois blessés relevés puis ramenés = victoire, nuit et brouillard');
    go('m_ev_anniv'); const vet = G.units.filter(u => u.team === 0 && u.kind === 'inf').every(u => u.rank === 2); killUnit(teamHQ(1)); WT.run(2); note('Anniversaire', vet && !!G.over && G.over.winner === 0 && G.mission.done.qg && G.mission.done.pertes, 'vétérans au départ, QG adverse détruit = victoire avec bonus');
    return { ok, detail: out.join(' ; ') };
  } },
  { id: 'division_batiments_escouades_mixtes', titre: 'Division d’escouade en cinq manières, bâtiments de production spécialisés, casemate, quatre fantassins et escouades mixtes pour les deux camps', seed: 761, run() {
    const L = WT.openLine(620) || WT.openLine(520); if (!L) return { ok: false, detail: 'aucune ligne dégagée' }; G.cheat.freeze = true; const T = G.teams[0]; T.supply = 9000; T.popCap = 400;
    const mk = (types, team, dx) => makeSquad(team, types.map((t, k) => { const u = WT.spawn(t, team, L.x + dx + (k % 4) * 22, L.y + Math.floor(k / 4) * 22, true); u.holdFire = true; return u; }));
    const n = q => q.members.filter(m => !m.dead).length;
    // trinômes : neuf hommes, trois cellules de trois, une arme d'appui dans chacune, le chef reste
    const q3 = mk(UNITS.squad_orient.members, 0, 100); q3.chief = q3.members[0]; const m3 = squadSplitDo(q3, 'three'), cells = m3 ? [q3].concat(m3) : [];
    const trinomes = cells.length === 3 && cells.every(c => n(c) === 3 && c.members.some(splitSpec)) && q3.chief === q3.members[0] && q3.members.includes(q3.chief);
    // appui à part : les armes lourdes d'un côté, les fusiliers et l'infirmier de l'autre
    const qs = mk(UNITS.squad_mixte.members, 0, 220), ms = squadSplitDo(qs, 'spec'), appui = !!ms && ms.length === 1 && ms[0].members.every(splitSpec) && n(ms[0]) === 2 && n(qs) === 9 && !qs.members.some(splitSpec);
    // par équipes, puis en deux ; détacher une sélection ; refus quand un groupe tomberait sous deux
    const qt = mk(UNITS.squad_west.members, 0, 340), pt = squadSplitPlan(qt, 'teams'), mt = squadSplitDo(qt, 'teams'), equipes = !!mt && n(mt[0]) >= 2 && n(qt) >= 2 && n(mt[0]) + n(qt) === 9 && mt[0].members.every(m => m.sq === mt[0]);
    const qh = mk(['rifleman', 'rifleman', 'rifleman', 'rifleman', 'rifleman'], 0, 460), mh = squadSplitDo(qh, 'half'), moitie = !!mh && n(qh) === 3 && n(mh[0]) === 2;
    const qp = mk(['rifleman', 'rifleman', 'rifleman'], 0, 100), seul = qp.members[2], mp = squadSplitDo(qp, 'pick', [seul]), detache = !!mp && n(mp[0]) === 1 && seul.sq === mp[0] && n(qp) === 2;
    const refus = !squadSplitDo(qp, 'half') && !squadSplitDo(qp, 'pick', qp.members.slice()) && !squadSplitPlan(mk(['rifleman', 'rifleman', 'rifleman', 'rifleman'], 0, 180), 'spec');
    const chefParti = (() => { const q = mk(['rifleman', 'rifleman', 'rifleman'], 0, 260); q.chief = q.members[0]; const c = q.chief; squadSplitDo(q, 'pick', [c]); return q.chief === null && c.sq !== q; })();
    // bâtiments : chacun sa catégorie, sa file, un quart plus vite que le QG
    const hq = teamHQ(0), bk = WT.spawn('barracks', 0, L.x + 300, L.y + 160), vf = WT.spawn('vfactory', 0, L.x + 480, L.y + 190), hp = WT.spawn('heliport', 0, L.x + 300, L.y - 190), as = WT.spawn('airstrip', 0, L.x + 520, L.y - 170);
    const files = [bk, vf, hp, as].every(b => Array.isArray(b.queue)) && WT.spawn('pillbox', 0, L.x + 150, L.y + 150).queue === null;
    const cat = prodCan(bk, 'inf_west') && prodCan(bk, 'squad_mixte') && !prodCan(bk, 'squad_east') && !prodCan(bk, 'tank') && prodCan(vf, 'tank') && !prodCan(vf, 'rifleman') && prodCan(hp, 'helicopter') && prodCan(hp, 'drone') && !prodCan(hp, 'ucav') && prodCan(as, 'ucav') && !prodCan(as, 'helicopter') && prodCan(hq, 'tank') && prodCan(hq, 'squad_east');
    const refusFile = !queueUnit(bk, 'tank') && !queueUnit(vf, 'rifleman') && !queueUnit(as, 'helicopter');
    G.cheat.freeze = false; const s0 = T.supply, okQ = queueUnit(bk, 'inf_equator') && queueUnit(hq, 'inf_equator') && queueUnit(vf, 'buggy') && queueUnit(hp, 'drone'), paye = Math.abs(s0 - T.supply - (2 * UNITS.inf_equator.cost + UNITS.buggy.cost + UNITS.drone.cost)) < 0.01;
    bk.rally = { x: bk.x + 90, y: bk.y + 90 }; const before = G.units.length; let t = 0, tB = -1, tH = -1; while (t < 30 && (tB < 0 || tH < 0)) { WT.run(0.25); t += 0.25; if (tB < 0 && !bk.queue.length) tB = t; if (tH < 0 && !hq.queue.length) tH = t; }
    WT.run(14); const vite = tB > 0 && tH > 0 && tB < tH - 0.5, nes = G.units.filter(u => !u.dead && u.team === 0 && u.id >= G.nextId - 40);
    const sortis = nes.some(u => u.type === 'buggy' && dist(u.x, u.y, vf.x, vf.y) < 420) && nes.some(u => u.type === 'drone') && nes.filter(u => u.type === 'inf_equator').length >= 2 && !vf.queue.length && !hp.queue.length;
    const rallie = nes.some(u => u.type === 'inf_equator' && dist(u.x, u.y, bk.rally.x, bk.rally.y) < 140);
    // casemate : tire, et tient bien mieux qu'un nid de mitrailleuse
    const pb = UNITS.pillbox, solide = pb.hp >= UNITS.cover.hp * 2.5 && pb.armor > UNITS.cover.armor && pb.weapons.length === 1 && BUILD_LIST.includes('pillbox') && ['barracks', 'vfactory', 'heliport', 'airstrip'].every(k => BUILD_LIST.includes(k) && UNITS[k].fw * CELL === Assets.get(k, 0).width * UNITS[k].scale);
    // quatre fantassins et cinq escouades, ouverts aux deux camps, avec leurs modèles bleus et rouges
    const inf = ['inf_west', 'inf_east', 'inf_orient', 'inf_equator'], sqs = ['squad_mixte', 'squad_west', 'squad_east', 'squad_orient', 'squad_equator'];
    const camps = inf.concat(sqs).every(k => TRAIN_LIST.includes(k) && !denied(0, k) && !denied(1, k)), modeles = inf.every(k => { const a = Assets.get(k, 0), b = Assets.get(k, 1); return a && b && a.width > 50 && b.width > 50 && a !== b; });
    const mixte = inf.every(k => UNITS.squad_mixte.members.includes(k)) && sqs.every(k => UNITS[k].cost > 0 && UNITS[k].pop === UNITS[k].members.concat(UNITS[k].with || []).reduce((s, m) => s + UNITS[m].pop, 0));
    const differents = new Set(inf.map(k => UNITS[k].hp + '/' + UNITS[k].speed + '/' + UNITS[k].cost)).size === 4 && inf.every(k => UNITS[k].weapons[0] === 'rifle');
    const hq1 = teamHQ(1); G.teams[1].supply = 5000; G.teams[1].popCap = 400; const rouge = !!hq1 && queueUnit(hq1, 'squad_mixte');
    const ok = trinomes && appui && equipes && moitie && detache && refus && chefParti && files && cat && refusFile && okQ && paye && vite && sortis && rallie && solide && camps && modeles && mixte && differents && rouge;
    return { ok, detail: 'trinômes ' + cells.map(n).join('+') + ' (' + trinomes + ') · appui à part ' + appui + ' · équipes ' + (pt ? pt[0].length : 0) + ' détachés (' + equipes + ') · moitié ' + moitie + ' · détacher ' + detache + ' · refus ' + refus + ' · chef parti ' + chefParti + ' · files ' + files + ' · catégories ' + cat + ' · refus de file ' + refusFile + ' · payé ' + (okQ && paye) + ' · caserne ' + tB + ' s contre QG ' + tH + ' s (' + vite + ') · sorties ' + sortis + ' · ralliement ' + rallie + ' · casemate ' + solide + ' · deux camps ' + (camps && rouge) + ' · modèles ' + modeles + ' · mixte ' + mixte + ' · profils distincts ' + differents };
  } },
  { id: 'ia_construit_sa_base', titre: 'L’IA bâtit caserne et atelier derrière son QG avec ses sapeurs, au prix normal, puis y commande ses unités', seed: 762, run() {
    const T = G.teams[1], hq = teamHQ(1); T.ai = true; T.supply = 6000; T.popCap = 200; const s0 = T.supply, h0 = teamHQ(0); h0.hp = h0.maxHp = 1e9;   // le QG bleu ne doit pas tomber pendant l'observation : la partie s'arrêterait
    for (let k = 0; k < 3; k++) { const f = nearestFree(Math.floor((hq.x + T.dir * 90) / CELL), Math.floor((hq.y - 60 + k * 60) / CELL), false); WT.spawn('engineer', 1, cellX(f), cellY(f), true); }
    G.paused = false; WT.run(140); const tot = !G.units.some(u => !u.dead && u.team === 1 && (u.type === 'barracks' || u.build === 'barracks'));
    let t = 140, tB = -1, tV = -1, viaB = 0, viaV = 0; const has = k => G.units.find(u => !u.dead && u.team === 1 && u.type === k);
    while (t < 520) { WT.run(2); t += 2; const b = has('barracks'), v = has('vfactory'); if (b && tB < 0) tB = t; if (v && tV < 0) tV = t; if (b && b.queue.length) viaB++; if (v && v.queue.length) viaV++; }
    const b = has('barracks'), v = has('vfactory'), derriere = !!b && (b.x - hq.x) * T.dir < 60 && dist(b.x, b.y, hq.x, hq.y) < 480, paye = T.supply < s0;
    G.ablAiBase = true; const sans = aiProd(T, hq, 'rifleman') === hq || aiProd(T, hq, 'rifleman') === null; G.ablAiBase = false;
    const ok = tot && tB > 0 && tV > 0 && tB < tV && viaB > 0 && viaV > 0 && derriere && paye && sans;
    return { ok, detail: 'rien avant 150 s ' + tot + ' · caserne à ' + tB + ' s, atelier à ' + tV + ' s · commandes passées à la caserne ' + viaB + ' relevés, à l’atelier ' + viaV + ' · derrière le QG ' + derriere + ' · payé ' + paye + ' · drapeau de diagnostic ' + sans };
  } },
  { id: 'ecran_dessine', titre: 'La carte a une taille et se dessine', seed: 705, sansRejeu: true, run() {
    resize(); const u = WT.spawn('tank', 0, teamHQ(0).x + 300, teamHQ(0).y); G.cam.x = u.x; G.cam.y = u.y; let err = '';
    try { draw(); } catch (e) { err = String(e); }
    const d = R.ctx.getImageData(Math.floor(R.cv.width / 2), Math.floor(R.cv.height / 2), 1, 1).data;
    return { ok: R.w > 200 && R.h > 200 && R.cv.width >= R.w && !err && d[3] > 0, detail: `écran ${R.w} × ${R.h}, toile ${R.cv.width} × ${R.cv.height}, pixel central peint : ${d[3] > 0 ? 'oui' : 'non'}${err ? ' — ' + err : ''}` };
  } },
  { id: 'indicateurs_visuels', titre: 'Les indicateurs de l’interface sont là', seed: 108, sansRejeu: true, run() {
    const hq = teamHQ(0), us = []; for (let k = 0; k < 5; k++) us.push(WT.spawn('rifleman', 0, hq.x + 300 + k * 30, hq.y + 60));
    const q = makeSquad(0, us); WT.run(1); const $q = s => document.querySelectorAll(s).length;
    G.sel = us.slice(); UI.sig = ''; updateHud(0.1); updateHud(0.1);
    const pill = (document.getElementById('sq-pill') || {}).textContent || '', minis = $q('#minis .mu'), groupes = $q('#cmds .cgrp');
    G.sel = [hq]; UI.sig = ''; updateHud(0.1);
    const onglets = $q('#cmds .tab'), cartes = $q('#cmds .card'), frappe = document.getElementById('b-strike').textContent;
    G.sel = []; UI.sig = ''; updateHud(0.1);
    return { ok: pill.length > 0 && minis === 5 && groupes >= 2 && onglets === 4 && cartes >= 8 && /radar requis|✕/.test(frappe),
      detail: `pastille « ${pill} », ${minis} vignettes pour 5 soldats, ${groupes} groupes d’ordres, ${onglets} onglets, ${cartes} cartes, bouton « ${frappe} »` };
  } },
];

WT.runAll = async function (onStep) {
  const realRandom = Math.random; WT.results = []; WT.done = false; Main.testing = true;
  for (const s of WT.scenarios) {
    const r = { id: s.id, titre: s.titre, seed: s.seed, ok: false, detail: '', repro: null };
    try {
      WT.fresh(s.seed); const a = s.run(), h1 = WT.hash();
      r.ok = !!a.ok; r.detail = a.detail;
      if (!s.sansRejeu) { WT.fresh(s.seed); const b = s.run(), h2 = WT.hash(); r.repro = h1 === h2 && b.detail === a.detail; if (!r.repro) { r.ok = false; r.detail += ` — NON REPRODUCTIBLE (${h1} / ${h2})`; } }
    } catch (e) { r.ok = false; r.detail = 'ERREUR : ' + String(e && e.stack || e).slice(0, 300); }
    WT.results.push(r); if (onStep) onStep(r); await new Promise(f => setTimeout(f, 0));
  }
  Math.random = realRandom; WT.done = true; return WT.results;
};

// Affichage dans la page quand on ouvre index.html?test
WT.show = function () {
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;inset:0;z-index:99;background:#12160f;color:#dfe5d2;font:14px/1.5 system-ui,sans-serif;padding:28px 34px;overflow:auto';
  box.innerHTML = '<h1 style="font-size:22px;margin:0 0 4px">WarLike Tactical — non-régression (WT.CERT.01)</h1><p style="margin:0 0 18px;color:#8f9a80">Carte ' + WT.MAP_SEED + ', graines fixes, chaque scénario joué deux fois.</p><div id="wt-list"></div><p id="wt-sum" style="font-weight:600;margin-top:16px">En cours…</p>';
  document.body.appendChild(box);
  WT.runAll(r => {
    const d = document.createElement('div'); d.style.cssText = 'margin:0 0 10px;padding-left:12px;border-left:3px solid ' + (r.ok ? '#5fe05a' : '#f04a3a');
    d.innerHTML = '<b>' + (r.ok ? 'OK' : 'ÉCHEC') + '</b> · ' + r.titre + (r.repro ? ' <span style="color:#8f9a80">· reproductible</span>' : '') + '<br><span style="color:#b7c0a8"></span>';
    d.querySelector('span:last-child').textContent = r.detail; document.getElementById('wt-list').appendChild(d);
  }).then(rs => { const n = rs.filter(r => r.ok).length; document.getElementById('wt-sum').textContent = n + ' scénarios réussis sur ' + rs.length; });
};
