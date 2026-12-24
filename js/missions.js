'use strict';
// Missions scénarisées. Deux familles, jamais mélangées dans une même mission :
//  - « autonomie » : soldats autonomes, base, production, ravitaillement (carte classique) ;
//  - « opération » : force fixe sans production, objectifs par phases, renforts à l'horaire (carte aérodrome).
// Lieux et camps fictifs. L'état d'une mission (G.mission) n'est fait que de données : il passe dans la sauvegarde.
function mSpawn(type, team, cx, cy, o) { const d = UNITS[type]; if (d.kind === 'air') return spawnUnit(type, team, cx * CELL, cy * CELL, o || {}); const f = nearestFree(Math.round(cx), Math.round(cy), d.kind === 'veh'); return spawnUnit(type, team, cellX(f), cellY(f), o || {}); }
function mGroup(team, types, cx, cy, squad) { const us = types.map((ty, k) => mSpawn(ty, team, cx + (k % 4) - 1, cy + Math.floor(k / 4))); const inf = us.filter(u => u.kind === 'inf'); if (squad !== false && inf.length >= 2) makeSquad(team, inf); return us; }
function mOwn(i, team) { const p = G.points[i]; p.owner = team; p.cap = team; p.prog = 1; p.v = team === 0 ? 1 : -1; }
function mHeld(team, idx) { return idx.filter(i => G.points[i].owner === team).length; }
const M_SQUAD = ['rifleman', 'rifleman', 'rifleman', 'rifleman', 'machinegunner', 'antiarmor', 'grenadier', 'medic'];
const MISSIONS = {
  m_def1: { name: 'Tête de pont', style: 'autonomie', map: 'classic', limit: 1200,
    brief: 'Mission 1 · autonomie. Vos soldats agissent seuls : donnez l’intention, bâtissez, ravitaillez. Prenez le pont central puis tenez trois points trois minutes. Vingt minutes.',
    obj: [{ id: 'pont', text: 'Prendre le pont central (C)', check: () => G.points[2].owner === 0 },
      { id: 'tenir', text: 'Tenir trois points pendant 3 min', check: S => { S.hold = mHeld(0, [0, 1, 2, 3, 4]) >= 3 ? S.hold + 1 : 0; return S.hold >= 180; }, clock: S => S.hold > 0 ? 180 - S.hold : -1 }] },
  m_def2: { name: 'Ligne de défense', style: 'autonomie', map: 'classic', limit: 0,
    brief: 'Mission 2 · autonomie. L’ennemi attaque en force. Retranchez-vous, évacuez vos blessés, tenez le point A dix minutes. Le perdre plus d’une minute, c’est l’échec.',
    setup() { mOwn(0, 0); mOwn(2, 0); const h = World.hq[0]; mGroup(0, ['engineer', 'engineer', 'machinegunner', 'machinegunner', 'medic', 'rifleman', 'rifleman', 'antiarmor'], h.cx + 26, h.cy + 4); mSpawn('supply_truck', 0, h.cx + 6, h.cy - 6); G.teams[0].supply += 400;
      const E = G.teams[1]; E.supply = 900; E.firstWave = 30; E.mult = Math.max(E.mult, 1.2); },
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
    obj: [{ id: 'tour', text: 'Prendre la tour de contrôle (A)', check: () => G.points[0].owner === 0 }, { id: 'hangars', text: 'Prendre les hangars (B)', check: () => G.points[1].owner === 0 },
      { id: 'tenir', text: 'Tenir tour, hangars et dépôt (A, B, D) pendant 1 min', check: S => { S.hold = mHeld(0, [0, 1, 3]) === 3 ? S.hold + 1 : 0; return S.hold >= 60; }, clock: S => S.hold > 0 ? 60 - S.hold : -1 }] },
  m_op2: { name: 'Tenir la piste', style: 'opération', map: 'airfield', limit: 780, noProd: true,
    brief: 'Mission 4 · opération. L’aérodrome est pris, l’ennemi contre-attaque avec des blindés. Force fixe, munitions comptées. Gardez au moins deux des points A, B, C jusqu’à l’arrivée de la colonne (7 min), puis tenez les trois.',
    army: [['supply_truck', 30, 60], ['medic', 60, 20]],
    setup() { for (const i of [0, 1, 2]) mOwn(i, 0); mGroup(0, M_SQUAD, 106, 44); mGroup(0, M_SQUAD, 78, 41); mGroup(0, M_SQUAD, 78, 54); mGroup(0, ['atgm_team', 'antiarmor', 'antiarmor', 'manpads'], 94, 44); mGroup(0, ['officer', 'sniper', 'engineer', 'engineer'], 90, 52); mGroup(0, ['mortar'], 84, 56, false); mSpawn('supply_truck', 0, 88, 56); G.teams[0].supply = 320;
      G.cam.x = 92 * CELL; G.cam.y = 48 * CELL; const E = G.teams[1]; E.firstWave = 45; E.supply = 700; },
    events: [{ t: 110, run() { say('Infanterie ennemie en approche par le nord-est', 'bad'); mGroup(1, ['ifv', 'rifleman', 'rifleman', 'rifleman', 'rifleman', 'machinegunner', 'antiarmor', 'grenadier'], GW - 24, 28); } },
      { t: 260, run() { say('Blindés ennemis depuis le village, à l’est', 'bad'); mGroup(1, ['tank', 'apc', 'rifleman', 'rifleman', 'rifleman', 'rifleman', 'machinegunner', 'antiarmor'], 150, 76); } },
      { t: 420, run() { const h = World.hq[0]; say('La colonne de relève arrive par le sud-ouest', 'good'); mGroup(0, ['tank', 'tank', 'ifv', 'ifv', 'supply_truck'], h.cx + 6, h.cy, false); mGroup(0, M_SQUAD, h.cx + 12, h.cy + 4); } }],
    obj: [{ id: 'releve', text: 'Garder deux points de l’aérodrome jusqu’à la relève', check: () => G.time >= 420, clock: () => Math.max(0, 420 - Math.floor(G.time)) },
      { id: 'trois', text: 'Tenir tour, hangars et piste (A, B, C) ensemble après la 10ᵉ minute', check: () => G.time >= 600 && mHeld(0, [0, 1, 2]) === 3, clock: () => G.time < 600 ? 600 - Math.floor(G.time) : -1 }],
    fail: S => { S.lose = mHeld(0, [0, 1, 2]) < 2 ? S.lose + 1 : 0; return S.lose >= 90 ? 'L’aérodrome est resté 90 s presque entièrement à l’ennemi' : ''; } },
};
// Appelée une fois par seconde depuis le contrôle de fin de partie.
function missionCheck() {
  const S = G.mission, M = MISSIONS[S.id]; if (!M || G.over) return;
  const ev = M.events || []; while (S.ev < ev.length && G.time >= ev[S.ev].t) { ev[S.ev].run(); S.ev++; }
  for (const o of M.obj) if (!S.done[o.id] && o.check(S)) { S.done[o.id] = true; say('Objectif atteint : ' + o.text, 'good'); }
  const lose = why => { S.why = why; say('Mission échouée : ' + why, 'bad'); G.over = { winner: 1, time: G.time, mission: S.id, why }; };
  if (M.obj.every(o => o.bonus || S.done[o.id])) { G.over = { winner: 0, time: G.time, mission: S.id }; return; }
  if (!teamHQ(1)) { G.over = { winner: 0, time: G.time, mission: S.id }; return; }   // l'adversaire n'a plus de QG : mission accomplie de fait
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
