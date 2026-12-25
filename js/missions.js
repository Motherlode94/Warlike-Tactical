'use strict';
// Missions scénarisées. Deux familles, jamais mélangées dans une même mission :
//  - « autonomie » : soldats autonomes, base, production, ravitaillement (carte classique) ;
//  - « opération » : force fixe sans production, objectifs par phases, renforts à l'horaire (carte aérodrome).
// Lieux et camps fictifs. L'état d'une mission (G.mission) n'est fait que de données : il passe dans la sauvegarde.
function mSpawn(type, team, cx, cy, o) { const d = UNITS[type]; if (d.kind === 'air') return spawnUnit(type, team, cx * CELL, cy * CELL, o || {}); const f = nearestFree(Math.round(cx), Math.round(cy), d.kind === 'veh'); return spawnUnit(type, team, cellX(f), cellY(f), o || {}); }
// Difficulté en mission, appliquée après la mise en place : revenus et délai de la première vague comme en bataille,
// et pour que les missions à force fixe en dépendent aussi : en Recrue un fantassin ennemi de départ sur cinq manque, en Élite ils ont tous un grade.
const MDIFF = { easy: { mult: 0.75, wave: 1.5 }, normal: { mult: 1, wave: 1 }, hard: { mult: 1.3, wave: 0.6 } };
function missionDiff(diff) {
  const D = MDIFF[diff] || MDIFF.normal; if (D === MDIFF.normal) return { removed: 0, ranked: 0 }; const out = { removed: 0, ranked: 0 };
  for (const T of G.teams) { if (T.id === G.view) continue; T.mult *= D.mult; if (T.firstWave < 9000) T.firstWave = Math.round(T.firstWave * D.wave); }
  const inf = G.units.filter(u => !u.dead && u.team !== G.view && u.kind === 'inf' && !u.evt && !u.def.officer);
  if (diff === 'easy') inf.forEach((u, i) => { if (i % 5 === 4) { if (u.sq) leaveSquad(u); u.dead = true; out.removed++; } });
  else if (diff === 'hard') for (const u of inf) { if ((u.rank || 0) < 1) { u.rank = 1; u.xp = Math.max(u.xp || 0, 3); out.ranked++; } }
  G.units = G.units.filter(u => !u.dead); rebuildHash(); return out;
}
function mGroup(team, types, cx, cy, squad) { const us = types.map((ty, k) => mSpawn(ty, team, cx + (k % 4) - 1, cy + Math.floor(k / 4))); const inf = us.filter(u => u.kind === 'inf'); if (squad !== false && inf.length >= 2) makeSquad(team, inf); return us; }
function mOwn(i, team) { const p = G.points[i]; p.owner = team; p.cap = team; p.prog = 1; p.v = team === 0 ? 1 : -1; }
function mHeld(team, idx) { return idx.filter(i => G.points[i].owner === team).length; }
const M_SQUAD = ['rifleman', 'rifleman', 'rifleman', 'rifleman', 'machinegunner', 'antiarmor', 'grenadier', 'medic'];
const MISSIONS = {
  m_def1: { name: 'Tête de pont', style: 'autonomie', map: 'classic', limit: 1200,
    brief: 'Mission 1 · autonomie. Vos soldats agissent seuls : donnez l’intention, bâtissez, ravitaillez. Prenez le pont central puis tenez trois points trois minutes. Vingt minutes.',
    ai: (team, S) => { if (team !== 0) return null; if (!S.done.pont) return { task: 'capture', pts: [2] }; const mine = [0, 2, 1, 3, 4].filter(i => G.points[i].owner === 0); return mine.length >= 3 ? { task: 'defend', pts: mine.slice(0, 3), reserve: true } : { task: 'capture', pts: [0, 2, 1] }; },
    obj: [{ id: 'pont', text: 'Prendre le pont central (C)', check: () => G.points[2].owner === 0 },
      { id: 'tenir', text: 'Tenir trois points pendant 3 min', check: S => { S.hold = mHeld(0, [0, 1, 2, 3, 4]) >= 3 ? S.hold + 1 : 0; return S.hold >= 180; }, clock: S => S.hold > 0 ? 180 - S.hold : -1 }] },
  m_def2: { name: 'Ligne de défense', style: 'autonomie', map: 'classic', limit: 0, noHqWin: true,
    brief: 'Mission 2 · autonomie. L’ennemi attaque en force. Retranchez-vous, évacuez vos blessés, tenez le point A dix minutes. Le perdre plus d’une minute, c’est l’échec.',
    setup() { mOwn(0, 0); mOwn(2, 0); const h = World.hq[0]; mGroup(0, ['engineer', 'engineer', 'machinegunner', 'machinegunner', 'medic', 'rifleman', 'rifleman', 'antiarmor'], h.cx + 26, h.cy + 4); mSpawn('supply_truck', 0, h.cx + 6, h.cy - 6); G.teams[0].supply += 400;
      const E = G.teams[1]; E.supply = 900; E.firstWave = 30; E.mult = Math.max(E.mult, 1.2); },
    ai: team => team === 0 ? { task: 'defend', pts: [0], reserve: true } : { task: 'capture', pts: [0] },
    obj: [{ id: 'dix', text: 'Tenir le point A pendant 10 min', check: () => G.time >= 600 && G.points[0].owner === 0, clock: () => Math.max(0, 600 - Math.floor(G.time)) },
      { id: 'pontc', text: 'Bonus : garder aussi le pont central (C)', bonus: true, check: () => G.time >= 600 && G.points[2].owner === 0 }],
    fail: S => { S.lose = G.points[0].owner === 1 ? S.lose + 1 : 0; return S.lose >= 60 ? 'Le point A est resté une minute aux mains de l’ennemi' : ''; } },
  m_op1: { name: 'Prise de l’aérodrome', style: 'opération', map: 'airfield', limit: 1080, noProd: true,
    brief: 'Mission 3 · opération. Force aéroportée fixe : aucune production, chaque homme compte. Prenez la tour (A) et les hangars (B), puis tenez tour, hangars et dépôt (D) ensemble une minute. Dix-huit minutes.',
    army: [['supply_truck', 30, 60], ['officer', 110, 0], ['sniper', 150, -60], ['scout', 200, 0]],
    setup() { const h = World.hq[0]; mGroup(0, M_SQUAD, h.cx + 10, h.cy - 8); mGroup(0, M_SQUAD, h.cx + 12, h.cy + 2); mGroup(0, ['commando', 'commando', 'commando', 'commando'], h.cx + 14, h.cy - 14); mGroup(0, ['mortar'], h.cx + 4, h.cy - 4, false);
      mSpawn('assault_helicopter', 0, h.cx + 4, h.cy - 12); mSpawn('helicopter', 0, h.cx - 2, h.cy - 16); G.teams[0].supply = 260;
      mGroup(1, ['rifleman', 'rifleman', 'rifleman', 'machinegunner', 'antiarmor'], 108, 45); mGroup(1, ['rifleman', 'rifleman', 'rifleman', 'machinegunner', 'medic'], 80, 42); mGroup(1, ['rifleman', 'rifleman', 'machinegunner', 'antiarmor'], 114, 68); mGroup(1, ['ifv'], 92, 40, false); mGroup(1, ['manpads', 'manpads'], 100, 36, false);
      if (G.expGarrison) for (const u of G.units) if (u.team === 1 && u.kind !== 'struct' && dist(u.x, u.y, 96 * CELL, 52 * CELL) < 700) { u.post0 = { x: u.x, y: u.y }; u.holdPos = true; }   // essai : la garnison de l'aérodrome tient ses positions
      for (const i of [0, 1, 3]) mOwn(i, 1); const E = G.teams[1]; E.firstWave = 120; E.mult = Math.min(E.mult, 0.8); },
    events: [{ t: 360, run() { say('Renforts ennemis signalés au nord-est', 'bad'); mGroup(1, ['ifv', 'rifleman', 'rifleman', 'rifleman', 'rifleman', 'machinegunner', 'antiarmor'], GW - 22, 26); } },
      { t: 480, run() { const h = World.hq[0]; say('Deuxième vague posée sur la zone d’atterrissage', 'good'); mGroup(0, M_SQUAD, h.cx + 8, h.cy - 4); } }],
    ai: (team, S) => team === 0 ? { task: 'capture', pts: S.done.tour && S.done.hangars ? [0, 1, 3] : [0, 1] } : { task: 'defend', pts: [0, 1, 3], reserve: true },
    obj: [{ id: 'tour', text: 'Prendre la tour de contrôle (A)', check: () => G.points[0].owner === 0 }, { id: 'hangars', text: 'Prendre les hangars (B)', check: () => G.points[1].owner === 0 },
      { id: 'tenir', text: 'Tenir tour, hangars et dépôt (A, B, D) pendant 1 min', check: S => { S.hold = mHeld(0, [0, 1, 3]) === 3 ? S.hold + 1 : 0; return S.hold >= 60; }, clock: S => S.hold > 0 ? 60 - S.hold : -1 }] },
  m_op2: { name: 'Tenir la piste', style: 'opération', map: 'airfield', limit: 780, noProd: true, noHqWin: true,
    brief: 'Mission 4 · opération. L’aérodrome est pris, l’ennemi contre-attaque avec des blindés. Force fixe, munitions comptées. Gardez au moins deux des points A, B, C jusqu’à l’arrivée de la colonne (7 min), puis tenez les trois.',
    army: [['supply_truck', 30, 60], ['medic', 60, 20]],
    setup() { for (const i of [0, 1, 2]) mOwn(i, 0); mGroup(0, M_SQUAD, 106, 44); mGroup(0, M_SQUAD, 78, 41); mGroup(0, M_SQUAD, 78, 54); mGroup(0, ['atgm_team', 'antiarmor', 'antiarmor', 'manpads'], 94, 44); mGroup(0, ['officer', 'sniper', 'engineer', 'engineer'], 90, 52); mGroup(0, ['mortar'], 84, 56, false); mSpawn('supply_truck', 0, 88, 56); G.teams[0].supply = 320;
      G.cam.x = 92 * CELL; G.cam.y = 48 * CELL; const E = G.teams[1]; E.firstWave = 45; E.supply = 700; },
    events: [{ t: 110, run() { say('Infanterie ennemie en approche par le nord-est', 'bad'); mGroup(1, ['ifv', 'rifleman', 'rifleman', 'rifleman', 'rifleman', 'machinegunner', 'antiarmor', 'grenadier'], GW - 24, 28); } },
      { t: 260, run() { say('Blindés ennemis depuis le village, à l’est', 'bad'); mGroup(1, ['tank', 'apc', 'rifleman', 'rifleman', 'rifleman', 'rifleman', 'machinegunner', 'antiarmor'], 150, 76); } },
      { t: 420, run() { const h = World.hq[0]; say('La colonne de relève arrive par le sud-ouest', 'good'); mGroup(0, ['tank', 'tank', 'ifv', 'ifv', 'supply_truck'], h.cx + 6, h.cy, false); mGroup(0, M_SQUAD, h.cx + 12, h.cy + 4); } }],
    ai: team => team === 0 ? { task: 'defend', pts: [0, 1, 2], reserve: true } : { task: 'capture', pts: [0, 1, 2] },
    obj: [{ id: 'releve', text: 'Garder deux points de l’aérodrome jusqu’à la relève', check: () => G.time >= 420, clock: () => Math.max(0, 420 - Math.floor(G.time)) },
      { id: 'trois', text: 'Tenir tour, hangars et piste (A, B, C) ensemble après la 10ᵉ minute', check: () => G.time >= 600 && mHeld(0, [0, 1, 2]) === 3, clock: () => G.time < 600 ? 600 - Math.floor(G.time) : -1 }],
    fail: S => { S.lose = mHeld(0, [0, 1, 2]) < 2 ? S.lose + 1 : 0; return S.lose >= 90 ? 'L’aérodrome est resté 90 s presque entièrement à l’ennemi' : ''; } },
};
// ---- Missions d'événement : un vrai contenu jouable par fête, accessible toute l'année depuis l'accueil ----
function mStruct(type, team, cx, cy) { const T = G.teams[team], c = UNITS[type].cost || 0; T.supply += c; const s = placeSite(type, team, cx * CELL, cy * CELL, false); if (!s) { T.supply -= c; return null; } completeSite(s); G.units = G.units.filter(u => !u.dead); return G.units.find(u => u.type === type && u.team === team && dist(u.x, u.y, cx * CELL, cy * CELL) < 90) || null; }
function mNear(team, type, p, r) { return G.units.filter(u => !u.dead && !u.down && u.team === team && (!type || u.type === type) && dist(u.x, u.y, p.x, p.y) < r).length; }
Object.assign(MISSIONS, {
  m_ev_noel: { name: 'Convoi de Noël', style: 'opération', event: 'Noël', map: 'classic', limit: 900, noProd: true, env: { weather: 'snow' },
    brief: 'Noël · opération hivernale. Trois camions de ravitaillement doivent atteindre le pont central sous la neige. Escortez-les : il en faut deux à l’arrivée. Force fixe, quinze minutes.',
    army: [['officer', 110, 0]],
    setup() { const h = World.hq[0]; mGroup(0, M_SQUAD, h.cx + 9, h.cy - 7); mGroup(0, M_SQUAD, h.cx + 9, h.cy + 5); mGroup(0, ['apc', 'ifv'], h.cx + 14, h.cy - 2, false); for (let k = 0; k < 3; k++) mSpawn('supply_truck', 0, h.cx + 5, h.cy - 4 + k * 4).evt = 1; G.teams[0].supply = 200;
      mGroup(1, ['rifleman', 'rifleman', 'machinegunner', 'antiarmor'], 58, 46); mGroup(1, ['rifleman', 'rifleman', 'rifleman', 'antiarmor'], 66, 56); const E = G.teams[1]; E.firstWave = 150; E.mult = Math.min(E.mult, 0.8); },
    events: [{ t: 200, run() { say('Embuscade signalée sur la route', 'bad'); mGroup(1, ['rifleman', 'rifleman', 'machinegunner', 'antiarmor', 'grenadier'], 72, 44); } }],
    obj: [{ id: 'convoi', text: 'Amener deux camions au pont central (C)', check: () => G.units.filter(u => !u.dead && u.evt === 1 && dist(u.x, u.y, G.points[2].x, G.points[2].y) < 170).length >= 2 }],
    ai: (team, S) => { const tr = G.units.filter(u => !u.dead && u.evt === 1); if (team === 0) return { task: 'escort', units: tr, to: G.points[2] }; const t = tr.filter(u => u.everSeen[1]).sort((a, b) => b.seenAt[1] - a.seenAt[1])[0]; return t ? { task: 'destroy', target: t } : null; },
    fail: () => G.units.filter(u => !u.dead && u.evt === 1).length < 2 ? 'il reste moins de deux camions' : '' },
  m_ev_an: { name: 'Minuit moins une', style: 'opération', event: 'Nouvel An', map: 'airfield', limit: 840, noProd: true, env: { weather: 'clear', night: 'night' },
    brief: 'Nouvel An · opération spéciale. De nuit, un groupe de commandos doit détruire le radar de l’aérodrome puis revenir au point de départ. Dix hommes, pas un de plus. Quatorze minutes.',
    army: [['sniper', 150, -60], ['scout', 190, 10]],
    setup() { const h = World.hq[0]; mGroup(0, ['commando', 'commando', 'commando', 'commando', 'antiarmor', 'antiarmor', 'engineer', 'medic'], h.cx + 10, h.cy - 8); G.teams[0].supply = 0;
      const r = mStruct('radar', 1, 102, 41); if (r) r.evt = 2; mGroup(1, ['rifleman', 'rifleman', 'machinegunner'], 98, 44); mGroup(1, ['rifleman', 'rifleman', 'rifleman', 'antiarmor'], 78, 42); mGroup(1, ['rifleman', 'machinegunner'], 112, 64); for (const i of [0, 1, 3]) mOwn(i, 1);
      const E = G.teams[1]; E.firstWave = 99999; E.noProd = true; E.noIncome = true; G.mission.radar = !!r; },
    ai: (team, S) => { const r = G.units.find(u => !u.dead && u.evt === 2); if (team === 0) return r ? { task: 'destroy', target: r } : { task: 'withdraw', to: teamHQ(0) || { x: 300, y: 300 } }; return r ? { task: 'defend', at: { x: r.x, y: r.y }, reserve: true } : { task: 'hunt' }; },
    events: [],
    obj: [{ id: 'radar', text: 'Détruire le radar de l’aérodrome', check: S => { const ok = !G.units.some(u => !u.dead && u.evt === 2); if (ok && !S.alarm) { S.alarm = 1; say('Radar détruit : l’alerte est donnée, repliez-vous', 'good'); mGroup(1, ['ifv', 'rifleman', 'rifleman', 'rifleman', 'machinegunner'], GW - 24, 28); G.teams[1].firstWave = 0; } return ok; } },
      { id: 'retour', text: 'Ramener au moins trois hommes au point de départ', check: S => !!S.done.radar && mNear(0, null, teamHQ(0) || { x: 0, y: 0 }, 260) - G.units.filter(u => !u.dead && u.team === 0 && u.kind !== 'inf' && teamHQ(0) && dist(u.x, u.y, teamHQ(0).x, teamHQ(0).y) < 260).length >= 3 }] },
  m_ev_printemps: { name: 'Dégel', style: 'opération', event: 'Printemps', map: 'classic', limit: 1200, env: { weather: 'rain', theme: 'mud' },
    brief: 'Printemps · opération sous la pluie. Le terrain est détrempé : les véhicules peinent et glissent, les hommes s’épuisent. Votre groupement mécanisé doit prendre les trois ponts (B, C, D), tenus chacun par un poste ennemi, et les garder ensemble deux minutes. Peu de ravitaillement, vingt minutes.',
    army: [['supply_truck', 30, 60], ['medic', 60, 20], ['engineer', 70, -30], ['engineer', 80, -50], ['officer', 110, 0]],
    setup() { const h = World.hq[0], B = G.points[1], C = G.points[2], D = G.points[3], c = p => Math.floor(p.x / CELL), r = p => Math.floor(p.y / CELL);
      mGroup(0, M_SQUAD, h.cx + 9, h.cy - 7); mGroup(0, M_SQUAD, h.cx + 9, h.cy + 6); mGroup(0, ['machinegunner', 'antiarmor', 'mortar', 'scout'], h.cx + 12, h.cy); mGroup(0, ['apc', 'apc', 'ifv'], h.cx + 15, h.cy + 2, false); G.teams[0].supply = 300;
      mGroup(1, ['rifleman', 'rifleman', 'rifleman', 'machinegunner'], c(B) + 6, r(B)); mGroup(1, ['rifleman', 'rifleman', 'rifleman', 'machinegunner', 'antiarmor'], c(C) + 7, r(C)); mGroup(1, ['rifleman', 'rifleman', 'rifleman', 'grenadier'], c(D) + 6, r(D));
      mStruct('sandbag', 1, c(C) + 5, r(C) - 2); mStruct('sandbag', 1, c(C) + 5, r(C) + 2); mGroup(1, ['apc'], c(C) + 22, r(C), false); mGroup(1, ['rifleman', 'rifleman', 'rifleman', 'antiarmor'], c(C) + 23, r(C) + 3);
      const E = G.teams[1]; E.mult = Math.min(E.mult, 0.7); E.firstWave = 150; },
    ai: team => team === 0 ? { task: 'capture', pts: [1, 2, 3] } : { task: 'defend', pts: [1, 2, 3], reserve: true },
    obj: [{ id: 'ponts', text: 'Tenir les trois ponts (B, C, D) pendant 2 min', check: S => { S.hold = mHeld(0, [1, 2, 3]) === 3 ? S.hold + 1 : 0; return S.hold >= 120; }, clock: S => S.hold > 0 ? 120 - S.hold : -1 }] },
  m_ev_ete: { name: 'Rose des sables', style: 'opération', event: 'Été', map: 'airfield', limit: 0, noProd: true, noHqWin: true, env: { weather: 'clear', theme: 'desert' },
    brief: 'Été · campagne désertique. Le dépôt de carburant (D) ne doit pas tomber. Force fixe, un seul camion, colonnes blindées en approche. Tenez huit minutes ; le perdre plus d’une minute, c’est l’échec.',
    army: [['supply_truck', 30, 60]],
    setup() { for (const i of [0, 3]) mOwn(i, 0); mGroup(0, M_SQUAD, 112, 64); mGroup(0, M_SQUAD, 106, 46); mGroup(0, ['atgm_team', 'antiarmor', 'antiarmor', 'engineer', 'engineer'], 118, 62); mGroup(0, ['ifv', 'tank'], 104, 60, false); mSpawn('supply_truck', 0, 110, 58); G.teams[0].supply = 300; G.cam.x = 112 * CELL; G.cam.y = 60 * CELL; const E = G.teams[1]; E.firstWave = 60; E.supply = 600; },
    events: [{ t: 90, run() { say('Colonne ennemie au nord-est', 'bad'); mGroup(1, ['apc', 'rifleman', 'rifleman', 'rifleman', 'machinegunner', 'antiarmor'], GW - 24, 30); } }, { t: 240, run() { say('Blindés ennemis depuis le village', 'bad'); mGroup(1, ['tank', 'ifv', 'rifleman', 'rifleman', 'rifleman', 'antiarmor'], 150, 78); } }, { t: 380, run() { say('Dernier assaut sur le dépôt', 'bad'); mGroup(1, ['tank', 'rifleman', 'rifleman', 'rifleman', 'rifleman', 'machinegunner', 'grenadier'], 146, 56); } }],
    ai: team => team === 0 ? { task: 'defend', pts: [3], reserve: true } : { task: 'capture', pts: [3] },
    obj: [{ id: 'depot', text: 'Tenir le dépôt de carburant (D) pendant 8 min', check: () => G.time >= 480 && G.points[3].owner === 0, clock: () => Math.max(0, 480 - Math.floor(G.time)) }],
    fail: S => { S.lose = G.points[3].owner === 1 ? S.lose + 1 : 0; return S.lose >= 60 ? 'le dépôt est resté une minute aux mains de l’ennemi' : ''; } },
  m_ev_halloween: { name: 'Nuit sans lune', style: 'opération', event: 'Halloween', map: 'classic', limit: 780, noProd: true, env: { weather: 'mist', night: 'night', k: 1.4 },
    brief: 'Halloween · opération nocturne. Une patrouille est tombée de l’autre côté du pont central, dans le brouillard. Quatre blessés attendent : relevez-en au moins trois et ramenez-les au poste de commandement avant que l’ennemi ne les trouve. Treize minutes.',
    army: [['officer', 110, 0], ['ambulance', 60, 70]],
    setup() { const h = World.hq[0], p = G.points[2]; mGroup(0, M_SQUAD, h.cx + 9, h.cy - 6); mGroup(0, ['medic', 'medic', 'rifleman', 'rifleman', 'machinegunner', 'scout'], h.cx + 9, h.cy + 5); mGroup(0, ['apc'], h.cx + 14, h.cy, false); G.teams[0].supply = 150;
      for (let k = 0; k < 4; k++) { const u = mSpawn('rifleman', 0, Math.floor(p.x / CELL) + 9 + (k % 2) * 3, Math.floor(p.y / CELL) - 3 + Math.floor(k / 2) * 5); u.evt = 3; goDown(u); u.stab = true; u.bleed = 520; }
      mGroup(1, ['rifleman', 'rifleman', 'machinegunner'], 100, 42); mGroup(1, ['rifleman', 'rifleman', 'rifleman', 'scout'], 102, 58); const E = G.teams[1]; E.firstWave = 25; E.mult = Math.min(E.mult, 0.8); },   // la patrouille ennemie fouille le secteur dès le début
    events: [{ t: 300, run() { say('Une patrouille ennemie fouille le secteur', 'bad'); mGroup(1, ['rifleman', 'rifleman', 'rifleman', 'machinegunner', 'grenadier'], 106, 50); } }],
    ai: (team, S) => { if (team !== 0) return { task: 'hunt', near: { x: G.points[2].x + 240, y: G.points[2].y } }; const w = G.units.filter(u => !u.dead && u.evt === 3); return !S.done.blesses && w.some(u => u.down) ? { task: 'rescue', units: w } : { task: 'withdraw', to: teamHQ(0) || { x: 300, y: 300 } }; },
    obj: [{ id: 'blesses', text: 'Relever au moins trois des quatre blessés', check: () => G.units.filter(u => !u.dead && u.evt === 3 && !u.down).length >= 3 },
      { id: 'retour', text: 'Ramener trois rescapés au poste de commandement', check: S => !!S.done.blesses && !!teamHQ(0) && G.units.filter(u => !u.dead && u.evt === 3 && !u.down && dist(u.inV ? u.inV.x : u.x, u.inV ? u.inV.y : u.y, teamHQ(0).x, teamHQ(0).y) < 320).length >= 3 }],
    fail: () => G.units.filter(u => !u.dead && u.evt === 3).length < 3 ? 'trop de blessés sont morts' : '' },
  m_ev_anniv: { name: 'Première ligne', style: 'opération', event: 'Anniversaire WarLike', map: 'classic', limit: 1500, env: { weather: 'clear', theme: 'autumn' },
    brief: 'Anniversaire WarLike · mission commémorative. La toute première bataille du jeu, rejouée par une compagnie de vétérans contre un adversaire retranché : rivière, trois ponts, un QG fortifié. Détruisez le QG adverse en vingt-cinq minutes ; en bonus, perdez moins de quinze hommes.',
    army: [['officer', 110, 0], ['sniper', 150, -60], ['medic', 60, 20], ['supply_truck', 30, 60], ['engineer', 70, -30]],
    setup() { const h = World.hq[0], e = World.hq[1], P = G.points[4], pc = Math.floor(P.x / CELL), pr = Math.floor(P.y / CELL);
      mGroup(0, M_SQUAD, h.cx + 9, h.cy - 7); mGroup(0, M_SQUAD, h.cx + 9, h.cy + 6); mGroup(0, ['machinegunner', 'antiarmor', 'scout', 'grenadier'], h.cx + 12, h.cy); mGroup(0, ['tank', 'ifv', 'apc'], h.cx + 15, h.cy + 2, false);
      for (const u of G.units) if (u.team === 0 && u.kind === 'inf') { u.rank = 2; u.xp = 12; } else if (u.team === 0 && u.kind === 'veh' && u.def.weapons.length) { u.rank = 1; u.xp = 4; }
      mStruct('turret', 1, e.cx - 9, e.cy - 6); mStruct('turret', 1, e.cx - 9, e.cy + 6); mStruct('sandbag', 1, e.cx - 12, e.cy - 2); mStruct('sandbag', 1, e.cx - 12, e.cy + 2);
      mGroup(1, ['rifleman', 'rifleman', 'rifleman', 'rifleman', 'machinegunner'], pc, pr - 2); mGroup(1, ['antiarmor', 'antiarmor', 'rifleman', 'rifleman'], e.cx - 14, e.cy + 3); mGroup(1, ['tank'], e.cx - 12, e.cy - 9, false);
      const E = G.teams[1]; E.mult = 1.1; E.firstWave = 40; },
    obj: [{ id: 'qg', text: 'Détruire le QG adverse', check: () => !teamHQ(1) }, { id: 'pertes', text: 'Bonus : perdre moins de quinze hommes', bonus: true, check: () => !teamHQ(1) && (G.teams[0].lost || 0) < 15 }] },
});
// Appelée une fois par seconde depuis le contrôle de fin de partie.
function missionCheck() {
  const S = G.mission, M = MISSIONS[S.id]; if (!M || G.over) return;
  const ev = M.events || []; while (S.ev < ev.length && G.time >= ev[S.ev].t) { ev[S.ev].run(); S.ev++; }
  for (const o of M.obj) if (!S.done[o.id] && o.check(S)) { S.done[o.id] = true; say('Objectif atteint : ' + o.text, 'good'); }
  const lose = why => { S.why = why; say('Mission échouée : ' + why, 'bad'); G.over = { winner: 1, time: G.time, mission: S.id, why }; };
  if (M.obj.every(o => o.bonus || S.done[o.id])) { G.over = { winner: 0, time: G.time, mission: S.id }; return; }
  if (!teamHQ(1) && !M.noHqWin) { G.over = { winner: 0, time: G.time, mission: S.id }; return; }   // l'adversaire n'a plus de QG : mission accomplie de fait, sauf dans les missions où il faut tenir jusqu'au bout
  if (!teamHQ(0)) return lose('votre poste de commandement est détruit');
  if (M.noProd && !G.units.some(u => !u.dead && !u.down && u.team === 0 && u.kind !== 'struct' && u.def.weapons && u.def.weapons.length)) return lose('toute la force est hors de combat');
  const f = M.fail ? M.fail(S) : ''; if (f) return lose(f);
  if (M.limit && G.time >= M.limit) return lose('le temps imparti est écoulé');
  if (M.limit && G.time >= M.limit - 60 && !G.lastMin) { G.lastMin = true; say('Dernière minute pour remplir la mission', 'bad'); }
}
// Panneau des objectifs (tous écrans ; replié d'un toucher)
function missionHud() {
  if (typeof document === 'undefined') return; const el = document.getElementById('obj'); if (!el) return;
  const S = G.mission, M = S && MISSIONS[S.id]; if (!M || G.observer) { if (!el.classList.contains('hidden')) el.classList.add('hidden'); return; }
  const mmss = s => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  let h = '<b>' + M.name + '</b>' + (M.limit ? ' <i>' + mmss(Math.max(0, M.limit - Math.floor(G.time))) + '</i>' : '');
  for (const o of M.obj) { const c = !S.done[o.id] && o.clock ? o.clock(S) : -1; h += '<div class="' + (S.done[o.id] ? 'ok' : '') + '">' + (S.done[o.id] ? '☑ ' : '☐ ') + o.text + (c >= 0 ? ' <i>' + mmss(c) + '</i>' : '') + '</div>'; }
  if (el.dataset.h !== h) { el.dataset.h = h; el.innerHTML = h; } el.classList.remove('hidden');
  if (!el.onclick) { el.onclick = () => el.classList.toggle('fold'); if (window.innerWidth < 720 || window.innerHeight < 520) el.classList.add('fold'); }   // petit écran : replié d'office, un toucher le déplie
}

// ---- Bataille personnalisée : armées et règles choisies dans le configurateur ----
const CUSTOM_MAX = 150;
function customCount(a) { let n = 0; for (const k in a.units) if (UNITS[k]) n += a.units[k] | 0; return n; }
function customSpawn(t, units, slot) {   // déploiement automatique d'une armée devant son QG, par rangs, avec ses escouades
  const T = G.teams[t], h = World.hq[slot(t)], dir = T.dir, inf = [], veh = [], air = []; let n = 0;
  for (const k in units) { const d = UNITS[k]; if (!d || d.kind === 'struct' || d.strike || d.convoy) continue; for (let i = 0; i < (units[k] | 0) && n < CUSTOM_MAX; i++, n++) (d.kind === 'inf' ? inf : d.kind === 'veh' ? veh : air).push(k); }
  const made = []; inf.forEach((k, i) => made.push(mSpawn(k, t, h.cx + dir * (7 + Math.floor(i / 8) * 1.4), h.cy - 6 + (i % 8) * 1.6)));
  veh.forEach((k, i) => mSpawn(k, t, h.cx + dir * (13 + Math.floor(i / 5) * 3.2), h.cy - 8 + (i % 5) * 4)); air.forEach((k, i) => mSpawn(k, t, h.cx + dir * 4, h.cy - 10 + i * 3));
  const fighters = made.filter(u => u.def.weapons.length && !u.def.medic && !u.def.engineer), medics = made.filter(u => u.def.medic);
  for (let i = 0; i < fighters.length; i += 7) { const g = fighters.slice(i, i + 7); if (medics.length) g.push(medics.shift()); if (g.length >= 2) makeSquad(t, g); }
  return n;
}
function customSetup(CU, slot) {
  const R = CU.rules, dep = CU.deploy === 'manual' || CU.deploy === 'sandbox' ? CU.deploy : 'auto'; G.slotSwap = slot(0) === 1;
  for (let t = 0; t < 2; t++) { const T = G.teams[t];
    if (dep === 'auto' || (dep === 'manual' && (t === 1 || T.ai))) customSpawn(t, CU.armies[t].units, slot);   // en déploiement manuel, seule l'armée du joueur attend d'être placée
    T.supply = R.supply === undefined ? ECO.start : +R.supply; if (R.prod === false) T.noProd = true; if (R.income === false) T.noIncome = true; }
  G.limit = R.limit ? +R.limit : 0; if (R.fog === false) G.reveal = true;
  if (dep !== 'auto' && !G.teams[0].ai) deployStart(dep, CU);
}
