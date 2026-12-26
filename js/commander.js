'use strict';
// ============================================================
//  Partie : initialisation, économie, IA du commandant adverse
// ============================================================
// Table de triche : effets entretenus (munitions, frappe prête)
function cheatTick() {
  const C = G.cheat; if (!C || !C.used) return; const T = G.teams[G.view];
  if (C.ammo) for (const u of G.units) if (!u.dead && u.team === G.view && u.def.ammo) u.ammo = u.def.ammo;
  if (C.strike) { T.strikeT = 0; T.hasCommand = true; }
}
// QG ennemi le plus proche encore debout
function enemyHQ(team) { const me = teamHQ(team) || { x: World.hq[Math.min(team, World.hq.length - 1)].cx * CELL, y: World.hq[Math.min(team, World.hq.length - 1)].cy * CELL }; let b = null, bd = 1e9; for (const u of G.units) if (!u.dead && u.def.hq && u.team !== team) { const d = dist(me.x, me.y, u.x, u.y); if (d < bd) { bd = d; b = u; } } return b; }
function mkTeam(t, ai, mult) {
  return { id: t, supply: ECO.start, income: 0, pop: 0, popCap: ECO.popBase, points: 0, strikeT: 20, ai, mult: mult || 1, kills: 0, lost: 0, saved: 0, made: 0,
    aiT: 2 - t, firstWave: 20, sqN: 0, squads: [], squadSize: 5, next: null, hqHitT: -99, hitT: -99, buildT: 20, hasCommand: false, front: { x: 0, y: 0 } };
}
function initGame(opts) {
  opts = opts || {};
  G.parts = []; G.fires = []; G.squads = []; G.nextSq = 1; G.units = []; G.byId.clear(); G.projs = []; G.fx = []; G.tracers = []; G.sel = []; G.msgs = []; G.time = 0; G.nextId = 1; G.over = null; G.shake = 0;
  G.lastMin = false; G.tick = 0; G.start0 = null; G.vets = null; G.vetLost = []; G.camp = null; G.daily = null; G.mods = []; G.cheat = { used: false }; G.alert = null; G.time = 0; envSet(opts.weather || 'clear', opts.night, opts.wxK, opts.theme);
  G.fsm = { trans: 0, blocked: 0, to: {}, block: {} }; G.moraleT = 0; G.condT = 0; G.cohT = 0; G.oq = []; G.oqN = 0; G.oqT = 0; G.orderLog = []; G.deploy = null; G.sandbox = false; G.wrecks = []; G.smokes = []; G.boundT = 0; G.auraT = 0; G.aiSupT = 0; G.dodgeT = 0; G.pathBudget = 0;   // cadences remises à zéro : deux parties de même graine se déroulent à l'identique
  G.visT = 0; G.popT = 0; G.winT = 1; G.reveal = !!opts.reveal; G.paused = false; G.groups = {};
  G.seed = opts.seed || (Math.floor(Math.random() * 1e6) + 1);
  const CU = opts.custom ? JSON.parse(JSON.stringify(opts.custom)) : null; G.custom = CU;   // bataille personnalisée : carte, armées et règles choisies par le joueur
  const mode = G.mode = CU ? 'custom' : opts.mode || 'classic', NT = mode === 'skirmish' ? 4 : 2;
  if (CU) envSet(CU.wx || 'clear', CU.night, CU.wxK, CU.theme);
  const MI = (typeof MISSIONS !== 'undefined' && MISSIONS[mode]) || null; G.mission = MI ? { id: mode, done: {}, ev: 0, hold: 0, lose: 0 } : null;
  if (MI && MI.env) envSet(MI.env.weather || 'clear', MI.env.night, MI.env.k, MI.env.theme);   // une mission d'événement fixe son terrain et sa météo
  // Le choix « Collines » de l'accueil vaut aussi pour les missions ; par défaut elles restent plates.
  { const base = MI ? MI.map : CU ? CU.map : undefined, rl = !!opts.relief; G.mapKind = rl && (!base || base === 'classic') ? 'hills' : rl && base === 'airfield' ? 'airhills' : base; } genMap(G.seed, NT, G.mapKind); World.decals = [];
  // En mission, l'ennemi est d'abord réglé comme en Vétéran par la mission elle-même ; la difficulté s'applique ensuite (missionDiff), pour avoir un effet partout.
  const diff = MI ? 1 : { easy: 0.75, normal: 1, hard: 1.3 }[opts.diff || 'normal'] || 1; G.diff = opts.diff || 'normal';
  G.teams = [mkTeam(0, !!opts.demo, 1), mkTeam(1, true, diff)]; if (NT > 2) G.teams.push(mkTeam(2, true, diff), mkTeam(3, true, diff));
  G.teams.forEach((T, t) => { T.fac = CU ? (CU.armies[t].fac ? 1 : 0) : (opts.fac ? 1 : 0) ^ (t % 2); T.alive = true; });
  if (opts.demo) G.teams[0].firstWave = 4;   // IA contre IA : les deux camps partent tout de suite
  for (let t = 1; t < NT; t++) G.teams[t].firstWave = opts.demo ? 4 : (mode === 'quick' ? 8 : ({ easy: 75, normal: 45, hard: 25 }[MI ? 'normal' : opts.diff || 'normal'] || 45) + (t - 1) * 12);
  if (mode === 'quick') { for (const T of G.teams) T.supply = 1400; G.limit = 480; } else G.limit = mode === 'skirmish' ? 900 : opts.demo ? 1500 : 0;   // combat rapide : gros moyens d'entrée, huit minutes
  G.points = World.pts.map(p => ({ x: p.cx * CELL, y: p.cy * CELL, name: p.name, v: 0, owner: -1, n0: 0, n1: 0 }));
  const sw = !!opts.swap && NT === 2, slot = t => t < 2 ? (sw ? 1 - t : t) : t;
  for (let t = 0; t < NT; t++) G.teams[t].dir = World.hq[slot(t)].cx > GW / 2 ? -1 : 1;
  for (let t = 0; t < NT; t++) {
    const h = World.hq[slot(t)], hx = h.cx * CELL, hy = h.cy * CELL, dir = G.teams[t].dir;
    let e = null, ed = 1e9; for (let k = 0; k < NT; k++) if (k !== t) { const o = World.hq[slot(k)], d = Math.hypot(o.cx - h.cx, o.cy - h.cy); if (d < ed) { ed = d; e = o; } }
    G.teams[t].front = { x: e.cx * CELL, y: e.cy * CELL };
    spawnUnit('bunker', t, hx - dir * 12, hy + 12, {}).everSeen = [true, true, true, true];
    const start = CU && (customCount(CU.armies[t]) || (CU.deploy && CU.deploy !== 'auto')) ? [] : MI && MI.army && t === 0 ? MI.army.slice() : [['rifleman', 150, -70], ['rifleman', 150, -30], ['rifleman', 150, 30], ['rifleman', 150, 70], ['rifleman', 185, 0], ['machinegunner', 185, -50], ['antiarmor', 185, 50],
      ['medic', 110, -90], ['engineer', 110, 90], ['supply_truck', 30, 130], ['scout', 215, 0]];
    if (mode === 'quick') start.push(['apc', 120, -140], ['tank', 150, 140], ['buggy', 250, -40], ['mortar', 90, 0], ['sniper', 230, 60], ['manpads', 140, 110], ['droneop', 100, 60]);
    const first = [];
    for (const [type, ox, oy] of start) {
      const f = nearestFree(Math.floor((hx + dir * ox) / CELL), Math.floor((hy + oy) / CELL), UNITS[type].kind === 'veh');
      const u = spawnUnit(type, t, cellX(f), cellY(f), {});
      if (['rifleman', 'machinegunner', 'antiarmor', 'medic'].includes(type)) first.push(u);
    }
    if (first.length >= 2) makeSquad(t, first);
  }
  G.cam = { x: World.hq[slot(0)].cx * CELL + G.teams[0].dir * 260, y: World.hq[slot(0)].cy * CELL, z: (typeof window !== 'undefined' && (window.innerHeight < 520 || window.innerWidth < 720)) ? 0.72 : 1 };
  if (CU) customSetup(CU, slot);
  if (MI) { if (MI.noProd) { G.teams[0].noProd = true; G.teams[0].mult = 0; } rebuildHash(); if (MI.setup) MI.setup(); missionDiff(G.diff); }
  rebuildHash(); updateVision();
}

function economy(dt) {
  for (const T of G.teams) {
    let pts = 0; for (const p of G.points) if (p.owner === T.id) pts++;
    T.points = pts; T.income = T.noIncome ? 0 : (ECO.baseIncome + pts * ECO.pointIncome) * T.mult;
    // le ravitaillement n'apparaît plus tout seul : il s'accumule à l'arrière et arrive par camion
    T.pending = (T.pending || 0) + T.income * dt; T.convT = (T.convT === undefined ? ECO.convoy : T.convT) - dt;
    if (T.convT <= 0) { T.convT += ECO.convoy; const hq = teamHQ(T.id);
      if (hq) { const ex = T.dir > 0 ? 36 : WORLD_W - 36, f = nearestFree(Math.floor(ex / CELL), Math.floor((hq.y + rand(-70, 70)) / CELL), true);
        const l = spawnUnit('lorry', T.id, f >= 0 ? cellX(f) : ex, f >= 0 ? cellY(f) : hq.y, { haul: T.pending }); T.pending = 0; l.bornT = G.time; orderMove(l, hq.x - T.dir * 10, hq.y + 78, 'move'); } }
    T.popCap = ECO.popBase + pts * ECO.popPerPoint; if (T.strikeT > 0) T.strikeT -= dt;
  }
  G.popT -= dt;
  if (G.popT <= 0) {
    G.popT = 0.5; for (const T of G.teams) { T.pop = 0; T.hasCommand = false; }
    for (const u of G.units) { if (u.dead || u.abandoned || !u.def.convoy) continue; const T = G.teams[u.team], hq = teamHQ(u.team); if (!hq) continue;   // arrivée des camions
      if (dist(u.x, u.y, hq.x, hq.y) < hq.r + 95) { T.supply += u.haul; T.delivered = (T.delivered || 0) + u.haul; depotAdd(hq, DEPOT.convoy); if (u.team === G.view) say('Camion arrivé : +' + Math.round(u.haul) + ' de ravitaillement', 'good'); u.haul = 0; u.dead = true; G.sel = G.sel.filter(x => x !== u); }
      else if (!u.order && !u.path && !u.want && G.time - u.bornT > 2) orderMove(u, hq.x - T.dir * 10, hq.y + 78, 'move'); }
    for (const u of G.units) { if (u.dead || u.abandoned) continue; const T = G.teams[u.team]; T.pop += u.def.pop || 0; if (u.def.command && !u.down) T.hasCommand = true; }
    if (G.cheat && G.cheat.strike) G.teams[G.view].hasCommand = true;
  }
}

function simStep(dt) {
  if (G.deploy) return;   // phase de déploiement : la simulation attend « Lancer la bataille »
  if (G.over) { updateFx(dt); return; }
  G.time += dt; G.pathBudget = 12; rebuildHash();
  G.visT -= dt; if (G.visT <= 0) { G.visT = 0.25; updateVision(); }
  const units = G.units, nU = units.length, rev = !G.ablOrder && ((G.tick = (G.tick || 0) + 1) & 1) === 1;   // l'ordre de mise à jour alterne d'un pas à l'autre : aucun camp n'agit systématiquement avant l'autre
  for (let k = 0; k < nU; k++) {
    const i = rev ? nU - 1 - k : k, u = units[i]; if (u.dead) continue;
    if (u.inV) {   // passager : il suit son véhicule ; les premiers montés tirent par les meurtrières
      const v = u.inV; u.x = v.x; u.y = v.y;
      if (v.def.ports && u.def.weapons.length && v.pax.indexOf(u) < v.def.ports) { u.moving = v.moving && v.kind !== 'air'; u.scanT -= dt; if (u.scanT <= 0) { u.scanT = 0.35 + Math.random() * 0.2; acquire(u); } combat(u, dt); }
      continue;
    }
    if (u.flash > 0) u.flash -= dt; if (u.sup > 0) u.sup = Math.max(0, u.sup - dt * 0.22);
    // stabilisé : le saignement est presque stoppé (il tient plusieurs minutes), mais il faut encore un infirmier ou des brancardiers
    if (u.down) { if (!u.inTent && !(u.carrier && u.carrier.tent)) { crawlDown(u, dt); const br = u.stab ? 0.15 : 1;   // (une hémorragie ralentie pendant les soins a été essayée : aucun effet mesuré sur 18 parties, retirée)
      u.bleed -= dt * br; if (u.bleed <= 0) killUnit(u); } continue; }
    if (u.kind === 'struct') updateStruct(u, dt); else if (u.kind === 'air') updateAir(u, dt); else updateGround(u, dt);
  }
  G.boundT = (G.boundT || 0) - dt; if (G.boundT <= 0) { G.boundT = 0.3; updateBounds(); }
  if (G.smokes.length) { for (const m of G.smokes) m.t += dt; if (G.smokes[0].t > G.smokes[0].T) G.smokes = G.smokes.filter(m => m.t <= m.T); }
  G.moraleT = (G.moraleT || 0) - dt; if (G.moraleT <= 0) { G.moraleT = 1; squadMorale(); }
  G.condT = (G.condT || 0) - dt; if (G.condT <= 0) { G.condT = 0.5; conditionTick(0.5); }
  G.oqT = (G.oqT || 0) - dt; if (G.oqT <= 0) { G.oqT = 0.5; oqTick(); crewTick(); coordTick(); profTick(); }
  G.dodgeT = (G.dodgeT || 0) - dt; if (G.dodgeT <= 0) { G.dodgeT = 0.25; dodgeIncoming(); }
  G.aiSupT = (G.aiSupT || 0) - dt; if (G.aiSupT <= 0) { G.aiSupT = 2; aiSupport(); }
  G.auraT = (G.auraT || 0) - dt; if (G.auraT <= 0) { G.auraT = 0.5; supportAuras(0.5); droneLinks(0.5); cheatTick(); }
  separate(); updateProjs(dt); updateFx(dt); updatePoints(dt); economy(dt);
  if (!(G.cheat && G.cheat.freeze)) { const nT = G.teams.length; for (let k = 0; k < nT; k++) { const T = G.teams[rev ? nT - 1 - k : k]; if (T.ai) aiThink(T, dt); } }
  if (G.shake > 0) G.shake = Math.max(0, G.shake - dt * 18);
  let anyDead = false; for (let i = 0; i < units.length; i++) if (units[i].dead) { anyDead = true; G.byId.delete(units[i].id); }
  if (anyDead) { G.units = units.filter(u => !u.dead); G.sel = G.sel.filter(u => !u.dead); pruneSquads(); }
  G.winT -= dt;
  if (G.winT <= 0) {
    G.winT = 1; const alive = [];
    for (const T of G.teams) { const h = teamHQ(T.id); if (h) alive.push(T.id); else if (T.alive) { T.alive = false; if (G.teams.length > 2 && !G.over) say('Le camp ' + TEAM_NAMES[T.id].toLowerCase() + ' est éliminé', T.id === G.view ? 'bad' : 'good'); } }
    for (const T of G.teams) if (T.alive) { const f = enemyHQ(T.id); if (f) { T.front.x = f.x; T.front.y = f.y; } }   // l'objectif suit les camps encore debout
    if (G.mission) { missionCheck(); return; }   // mission : ses propres conditions de victoire et d'échec
    // Capitulation : un camp mené par l'IA qui ne tient plus aucun point depuis trois minutes, avec moins de 40 % des forces du plus fort, dépose les armes
    if (G.custom && G.custom.rules.win === 'force' && !G.over) { const out = alive.filter(t => !G.units.some(u => !u.dead && !u.down && u.team === t && u.kind !== 'struct' && u.def.weapons && u.def.weapons.length && !u.abandoned)); if (out.length && out.length < alive.length) { const w = alive.find(t => !out.includes(t)); G.over = { winner: w, time: G.time, byForce: true }; return; } }   // règle « force détruite » : un camp sans plus aucun combattant a perdu
    const sk = G.teams.length > 2 || !!(G.custom && G.custom.rules.win === 'dom');   // à quatre, on tranche plus tôt : capitulation dès la sixième minute, après deux minutes sans point, sous la moitié des forces du plus fort
    if (G.time > (sk ? 360 : 540) && alive.length > 1) {
      const str = {}; let top = 0; for (const t of alive) { let n = 0; for (const u of G.units) if (!u.dead && !u.down && u.team === t && u.kind !== 'struct' && u.def.weapons.length) n += u.kind === 'inf' ? 1 : 3; str[t] = n; top = Math.max(top, n); }
      for (const t of alive) { const T = G.teams[t]; if (G.points.some(p => p.owner === t)) { T.noPtT = 0; continue; } T.noPtT = (T.noPtT || 0) + 1;
        if (T.ai && T.noPtT >= (sk ? 120 : 180) && str[t] < top * (sk ? 0.5 : 0.4)) { const h = teamHQ(t), lost0 = T.lost, cost0 = T.lostCost, made0 = G.units.filter(u => !u.dead && u.team === t && u.kind !== 'struct').length; T.gaveUp = true; T.surrendered = made0; say('Le camp ' + TEAM_NAMES[t].toLowerCase() + ' capitule', t === G.view ? 'bad' : 'good'); for (const u of G.units) if (!u.dead && u.team === t && u.kind !== 'struct') { if (u.kind === 'veh' && typeof abandonVehicle === 'function' && u.def.crew) abandonVehicle(u); else killUnit(u); } if (h) killUnit(h); T.lost = lost0; T.lostCost = cost0;   // ceux qui se rendent ne sont pas des pertes au combat : comptés à part
          G.winT = 0; return; } }
    }
    // Escarmouche : passé la quatrième minute, tenir trois points sur cinq pendant trois minutes donne la victoire
    if (sk && !G.over) for (const t of alive) { const T = G.teams[t], n = G.points.filter(p => p.owner === t).length;
      if (n < 3 || G.time < 240) { if (T.domT >= 20 && (t === G.view || G.observer)) say('Le camp ' + TEAM_NAMES[t].toLowerCase() + ' ne domine plus'); T.domT = 0; continue; }
      T.domT = (T.domT || 0) + 1; const mine = t === G.view;
      if (T.domT === 1) say('Le camp ' + TEAM_NAMES[t].toLowerCase() + ' tient ' + n + ' points : victoire dans 3 min s’il les garde', mine ? 'good' : 'bad');
      else if (T.domT === 120) say('Le camp ' + TEAM_NAMES[t].toLowerCase() + ' l’emporte dans une minute', mine ? 'good' : 'bad');
      else if (T.domT >= 180) { G.over = { winner: t, time: G.time, byDom: true }; return; } }
    if (alive.length <= 1) G.over = { winner: alive.length ? alive[0] : 1, time: G.time };
    else if (!G.observer && !alive.includes(G.view)) G.over = { winner: alive[0], time: G.time };
    else if (G.limit && G.time >= G.limit - 60 && !G.lastMin) { G.lastMin = true; say('Dernière minute : le plus de points tenus l’emportera', 'bad'); }
    else if (G.limit && G.time >= G.limit) {   // combat rapide : au gong, le plus de points tenus l'emporte, puis le moins de pertes
      let w = alive[0], ws = -1e9; for (const t of alive) { const sc = G.points.filter(p => p.owner === t).length * 1000 + G.teams[t].kills * 3 - G.teams[t].lost * 3; if (sc > ws) { ws = sc; w = t; } }
      G.over = { winner: w, time: G.time, byTime: true };
    }
  }
}

// ---------- IA ----------
function aiPick(T, cnt) {
  const m = G.time / 60, c = k => cnt[k] || 0, team = T.id;
  const enemyAir = G.units.some(u => u.team !== team && u.kind === 'air' && !u.dead && u.everSeen[team] && !u.def.strike);
  const inf = c('rifleman') + c('inf_west') + c('inf_east') + c('inf_orient') + c('inf_equator') + c('machinegunner') + c('antiarmor') + c('scout');
  if (c('supply_truck') < 1 && m > 0.6) return 'supply_truck';
  if (m > 2.5 && c('supply_truck') < Math.min(3, Math.ceil(T.pop / 16)) && G.units.some(u => !u.dead && u.team === team && (u.dry || (logNeed(u) || {}).p >= 120) && !logClaimed(team, u, u.kind === 'inf' ? u.sq : null, null))) return 'supply_truck';   // des unités attendent sans camion libre : l'IA en achète un de plus (trois au plus)
  if (m > 2.5 && inf >= 5 && !T.hasCommand && c('fo') < 1 && c('command_truck') < 1) return 'fo';   // un observateur avancé suffit pour appeler l'aviation
  if (m > 6 && inf >= 6 && c('command_truck') < 1 && c('fo') < 1) return 'command_truck';   // sans radar, pas de frappe : l'IA s'en dote dès qu'elle le peut
  if (inf < 6) return ['rifleman', 'rifleman', 'machinegunner', 'antiarmor'][Math.floor(Math.random() * 4)];   // armée décimée : on reconstitue l'infanterie d'abord
  // armée interarmes : tant qu'il manque des blindés ou des drones par rapport à l'infanterie, on comble ce manque d'abord
  { const vehN = ['buggy', 'atgm_buggy', 'mrap', 'apc', 'ifv', 'tank', 'artillery', 'mlrs', 'tos', 'anti_air', 'sam_apc'].reduce((n, k) => n + c(k), 0), airN = ['drone', 'fixed_drone', 'loiter', 'shahed', 'ucav', 'helicopter', 'assault_helicopter'].reduce((n, k) => n + c(k), 0) + c('droneop');
    const ok = k => !denied(team, k), pickOf = list => { const l = list.filter(ok); return l.length ? l[Math.floor(Math.random() * l.length)] : null; };
    const vehGoal = Math.min(7, 1 + Math.floor(inf / 6) + Math.floor(m / 3)), airGoal = Math.min(5, 1 + Math.floor(m / 2)), vehLack = m > 1.2 ? (vehGoal - vehN) / vehGoal : 0, airLack = m > 1.5 ? (airGoal - airN) / airGoal : 0;
    const vehPick = () => pickOf(m < 2.5 ? ['buggy', 'apc', 'mrap', 'apc'] : m < 4 ? ['apc', 'mrap', 'ifv', 'ifv', 'atgm_buggy'] : ['ifv', 'tank', 'tank', 'apc', 'atgm_buggy', 'artillery', m > 6 ? 'mlrs' : 'ifv', m > 6 ? 'tos' : 'tank']);
    const airPick = () => { const p = pickOf(m < 3 ? ['drone', 'drone', 'fixed_drone', 'droneop'] : m < 5 ? ['drone', 'loiter', 'droneop', 'fixed_drone'] : ['loiter', 'shahed', 'ucav', 'drone', 'droneop', m > 7 ? 'helicopter' : 'loiter', m > 7 ? 'assault_helicopter' : 'drone']); return p === 'fixed_drone' && c('fixed_drone') >= 1 ? 'drone' : p; };
    if ((vehLack > 0 || airLack > 0) && Math.random() < 0.8) { const p = airLack > vehLack ? airPick() : vehPick(); if (p && !denied(team, p)) return p; } }
  const W = [], add = (k, w, max) => { if (w > 0 && !denied(team, k) && (max === undefined || c(k) < max)) W.push([k, w]); };
  const enemyDrones = G.units.some(u => u.team !== team && u.kind === 'air' && !u.dead && u.everSeen[team] && (u.def.kamikaze || u.def.battery || u.type === 'ucav'));
  if (c('medic') < 1 + Math.floor(inf / 8)) add('medic', 3);
  if (c('engineer') < 1) add('engineer', 3); else add('engineer', 0.4, 2);
  add('rifleman', 4); add('squad_rifle', m > 2 ? 1.6 : 0); add('squad_mixte', m > 2 ? 0.8 : 0); if (m > 2) { add('team_mg', 1); add('team_at', 0.9); add('team_mortar', 0.5); add('team_sf', m > 5 ? 0.5 : 0); add('team_atgm', m > 5 ? 0.6 : 0); } add('machinegunner', 2.2); add('antiarmor', 1.2 + (m > 3 ? 1.2 : 0)); add('scout', 0.8, 2);
  if (m > 1.5) { add('buggy', 1, 2); add('apc', 1.6, 3); add('drone', 1.2, 3); add('fixed_drone', 0.8, 1); }
  if (m > 2) { add('deminer', 0.5, 1); add('sniper', 0.7, 2); add('commando', 0.9, 3); add('mrap', 1.2, 2); add('mortar', 1, 2); add('manpads', enemyAir ? 2 : 0, 2); }
  if (m > 3) { add('ambulance', 0.9, 1); add('droneop', 0.8, 2); add('loiter', 0.8, 2); }
  if (m > 5) { add('bridgelayer', G.units.some(u => !u.dead && u.team === team && u.def.bridger) ? 0 : 0.5, 1); add('atgm_team', 1, 2); add('repair_truck', 0.7, 1); add('ew_truck', enemyDrones ? 2 : 0.3, 1); add('jammer', enemyDrones ? 2 : 0.2, 2); add('shahed', 0.9, 2); add('atgm_buggy', 1, 2); add('sam_apc', enemyAir ? 1.5 : 0, 2); }
  if (m > 8) { add('mlrs', 0.8, 1); add('tos', 0.8, 1); add('ucav', 0.6, 1); add('assault_helicopter', 0.5, 1); }
  if (m > 4) { add('ifv', 2.2); add('tank', 1.6); add('artillery', 1, 2); add('command_truck', 1.2, 1); add('anti_air', enemyAir ? 3 : 0.4, enemyAir ? 3 : 1); add('supply_truck', 0.5, 2); }
  if (m > 8) { add('tank', 2); add('helicopter', 1.3, 2); add('transport_helicopter', 0.4, 1); }
  let tot = 0; for (const w of W) tot += w[1]; let r = Math.random() * tot;
  for (const w of W) { r -= w[1]; if (r <= 0) return w[0]; }
  return 'rifleman';
}
// Base de l'IA : caserne, puis atelier, puis héliport et piste, derrière son QG, quand le ravitaillement le permet. Mêmes coûts, mêmes sapeurs, mêmes chantiers que le joueur.
const AI_BASE = [['barracks', 150], ['vfactory', 330], ['heliport', 560], ['airstrip', 800]];
function aiBase(T, u, hq) {
  if (G.ablAiBase || G.time < (T.baseT || 0)) return false; T.baseT = G.time + 12; const team = T.id;
  for (const [type, t0] of AI_BASE) {
    if (G.time < t0) break; const d = UNITS[type];
    if (G.units.some(s => !s.dead && s.team === team && (s.type === type || s.build === type))) continue;
    if (!TRAIN_LIST.some(k => !denied(team, k) && prodCan({ def: d, queue: [] }, k))) continue;   // sa doctrine n'a rien à y produire
    if (T.supply < d.cost + 60) { T.baseWant = d.cost + 60; T.baseWantT = G.time + 20; return false; }   // pas de quoi : l'IA met de côté une partie du temps (voir la production)
    for (let k = 0; k < 14; k++) { const x = hq.x - T.dir * rand(40, 260), y = hq.y + rand(110, 330) * (Math.random() < 0.5 ? -1 : 1), s = placeSite(type, team, x, y, Math.random() < 0.3); if (s) { orderBuild(u, s); return true; } }
    return false;
  }
  return false;
}
// Où l'IA commande une unité : le bâtiment spécialisé libre s'il existe, sinon le QG.
function aiProd(T, hq, type) {
  let b = null; if (!G.ablAiBase) for (const u of G.units) if (!u.dead && u.team === T.id && u.queue && u.def.prod && !u.def.hq && u.type !== 'site' && u.queue.length < 2 && prodCan(u, type) && (!b || u.queue.length < b.queue.length)) b = u;
  return b || (hq.queue.length < 2 ? hq : null);
}
function aiBuild(T, u, hq) {
  if (aiBase(T, u, hq)) return;
  if (G.time < T.buildT || T.supply < 200) return;
  T.buildT = G.time + 22;
  const team = T.id, front = T.front; let best = null, bn = 99;
  const spots = G.points.filter(p => p.owner === team).map(p => ({ x: p.x, y: p.y })); spots.push({ x: hq.x + T.dir * 200, y: hq.y });
  for (const p of spots) { let n = 0; for (const s of G.units) if (!s.dead && s.team === team && s.kind === 'struct' && !s.def.hq && !s.def.mine && dist(s.x, s.y, p.x, p.y) < 240) n++; if (n < bn && n < 4) { bn = n; best = p; } }
  if (!best) return;
  T.buildN = (T.buildN || 0) + 1;
  let type = G.ablAiBase ? ['cover', 'turret', 'sandbag', 'medtent', 'cover', 'missile_turret', 'trench', 'mine'][T.buildN % 8] : ['cover', 'turret', 'sandbag', 'medtent', 'cover', 'missile_turret', 'trench', 'mine', 'pillbox'][T.buildN % 9];
  if (type === 'medtent' && G.units.some(s => !s.dead && s.team === team && (s.def.tent || s.build === 'medtent') && dist(s.x, s.y, best.x, best.y) < 500)) type = 'cover';
  const base = Math.atan2(front.y - best.y, front.x - best.x);
  for (let k = 0; k < 8; k++) {
    const a = base + rand(-1.3, 1.3), r = rand(70, 135), x = best.x + Math.cos(a) * r, y = best.y + Math.sin(a) * r;
    if (type === 'trench') {   // une ligne de sept cases, perpendiculaire à l'axe ennemi
      const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL), ox = Math.round(-Math.sin(base) * 3), oy = Math.round(Math.cos(base) * 3);
      const st = placeTrench(team, lineCells(cx - ox, cy - oy, cx + ox, cy + oy)); if (st) { orderBuild(u, st[0], st); return; }
      continue;
    }
    const s = placeSite(type, team, x, y, Math.random() < 0.5); if (s) { orderBuild(u, s); return; }
  }
}
// Cible d'une frappe aérienne de l'IA : le plus gros groupe ennemi en vue. Les blessés à terre ne comptent pas.
function aiStrikeTarget(team) {
    let best = null, bv = 3.4;
    for (const e of G.units) {
      if (e.dead || e.team === team || !visibleTo(e, team) || e.kind === 'air' || e.def.mine) continue;
      if (e.down && !G.ablStrike) continue;   // on ne vise pas un blessé à terre
      let v = 0; forNear(e.x, e.y, 110, n => { if (n.team !== team && !n.dead && n.kind !== 'air' && (!n.down || G.ablStrike) && dist(e.x, e.y, n.x, n.y) < 110) v += n.kind === 'struct' ? 2.5 : n.kind === 'veh' ? 2 : 1; });   // les blessés ne pèsent rien dans le choix de la cible : une frappe vise la force qui combat encore
      if (v > bv) { bv = v; best = e; }
    }
  return best;
}
// L'IA règle sa priorité logistique sur ce qui manque le plus (mêmes règles et mêmes camions que le joueur)
function aiLogPrio(T) { let dry = 0, fuel = 0, ammo = 0; for (const u of G.units) { if (u.dead || u.team !== T.id) continue; if (u.dry) dry++; const nd = logNeed(u); if (!nd) continue; if (/carburant|panne/.test(nd.why)) fuel++; if (/munitions/.test(nd.why)) ammo++; } T.logPrio = dry || fuel > ammo ? 'fuel' : ammo > fuel + 2 ? 'ammo' : 'equil'; }
function aiThink(T, dt) {
  T.logPrioT = (T.logPrioT || 0) - dt; if (T.logPrioT <= 0) { T.logPrioT = 5; aiLogPrio(T); aiLogConvoy(T); if (!G.ablSupport) aiSquadSupport(T); if (!G.ablAiCover) aiTakeCover(T); }
  T.aiT -= dt; if (T.aiT > 0) return; T.aiT = 1.2;
  const team = T.id, hq = teamHQ(team); if (!hq) return; const ehq = enemyHQ(team), dir = T.dir;
  const cnt = {}, mine = [];
  for (const u of G.units) { if (u.dead || u.team !== team) continue; cnt[u.type] = (cnt[u.type] || 0) + 1; if (!u.down) mine.push(u); }
  let prodFree = hq.queue.length < 2; for (const b of mine) if (b.queue && b.type !== 'site') { for (const q of b.queue) cnt[q.type] = (cnt[q.type] || 0) + 1; if (!G.ablAiBase && b.queue.length < 2) prodFree = true; }
  // --- production ---
  if (prodFree) {
    if (!T.next) T.next = aiPick(T, cnt);
    const d = UNITS[T.next];
    const saving = T.hasCommand && T.strikeT <= 0 && G.time > 200 && T.pop >= 14 && (G.time % 90) < 35;   // de quoi payer une frappe : l'IA garde 35 s sur 90 une réserve pour l'aviation
    if (T.pop + d.pop > T.popCap) T.next = null; else { const pb = aiProd(T, hq, T.next); if (!pb) T.next = null; else if (T.supply >= d.cost + (saving ? ECO.strikeCost + 40 : 0) + (T.baseWant && G.time < T.baseWantT && (G.time % 100) < 45 ? T.baseWant : 0) && queueUnit(pb, T.next)) T.next = null; }
  }
  // --- escouades ---
  const free = mine.filter(u => u.kind !== 'struct' && u.def.weapons.length && !u.def.medic && !u.def.engineer && !u.post0 && (!u.squad || u.squad.dead));   // une garnison (post0) tient son poste : l'IA ne l'emmène pas à l'assaut
  if (G.time > T.firstWave && (free.length >= T.squadSize || (!T.squads.length && free.length >= 4))) {
    const s = { units: free.slice(), dead: false, objT: 0, obj: null }; for (const u of free) u.squad = s; T.squads.push(s);
    const grd = free.filter(u => u.kind === 'inf' || u.kind === 'veh'); if (grd.length >= 2) { s.q = makeSquad(team, grd); s.q.autoMount = true; }   // vraie escouade : formation, équipes de tir, bonds au contact
    if (!G.ablSq) T.squadSize = Math.min(9, T.squadSize + 1);
  }
  T.squads = T.squads.filter(s => { s.units = s.units.filter(u => !u.dead); if (!s.units.length) { s.dead = true; return false; } return true; });
  const defend = G.time - T.hqHitT < 12, lose = G.points.filter(p => p.owner !== team), owned = G.points.length - lose.length;
  const MD = aiMissionDir(T);
  T.squads.forEach((s, si) => {
    let cx = 0, cy = 0, n = 0; for (const u of s.units) { if (u.down) continue; cx += u.x; cy += u.y; n++; } if (!n) return; cx /= n; cy /= n; s.cx = cx; s.cy = cy;
    let obj = MD ? aiMissionObj(T, MD, s, si, cx, cy) : null;
    if (obj) { /* directive de mission */ } else if (defend && si === 0) obj = { x: hq.x + dir * 160, y: hq.y, key: 'def' };
    else {
      if (ehq && G.time > 300 && (!lose.length || (owned >= 3 && s.units.length >= 8 && si % 2 === 0) || G.time > 900)) obj = { x: ehq.x - dir * 60, y: ehq.y, key: 'hq' };
      if (!obj && lose.length) {
        const c = lose.slice().sort((a, b) => (dist(a.x, a.y, cx, cy) + dist(a.x, a.y, hq.x, hq.y) * 0.7) - (dist(b.x, b.y, cx, cy) + dist(b.x, b.y, hq.x, hq.y) * 0.7));
        const p = c[si % Math.min(2, c.length)]; obj = { x: p.x, y: p.y, key: p.name };
      }
    }
    if (!obj) return;
    if (!s.obj || s.obj.key !== obj.key) { s.obj = obj; s.objT = 0; }
    s.objT -= 1.2;
    if (s.objT <= 0) {
      s.objT = 6;
      const go = [], q = s.q && s.q.members.length ? s.q : null, point = obj.key !== 'hq' && obj.key !== 'def' && !obj.free;
      if (obj.mode === 'move') { aiMissionMove(s, q, obj); s.objT = 4; return; }
      if (obj.stay) { s.objT = 2; return; }
      if (q && !q.adv) for (const v of q.members) if (!v.dead && v.pax && v.pax.length) unloadVehicle(v);   // personne ne reste enfermé à l'arrêt
      if (q && (G.time - (q.refT || -99) < 15 || G.time < (q.holdT || 0))) { s.objT = 4; return; }
      if (q && G.time <= 720 && !G.ablRest && condTired(q)) { if (!q.resting) { q.resting = true; T.rests = (T.rests || 0) + 1; for (const u of q.members) if (!u.dead && !u.down && u.kind === 'inf' && G.time - u.fireT > 4) { orderStop(u); u.rest = true; } } s.objT = 6; return; } else if (q) q.resting = false;   // rotation : l'escouade épuisée souffle, les autres continuent   // elle vient de refuser d'avancer : on ne la relance pas dans la foulée
      if (q) {   // l'escouade reçoit un seul ordre ; marche, bonds et déploiement final sont gérés par elle
        const lv = q.members.filter(u => !u.dead && !u.down); let qx = 0, qy = 0; for (const u of lv) { qx += u.x; qy += u.y; }
        const far = lv.length && dist(qx / lv.length, qy / lv.length, obj.x, obj.y) > 170;
        if (lv.length && ((q.adv && q.adv.key !== obj.key) || (!q.adv && (q.aiKey !== obj.key || far)))) { squadAdvance(q, obj.x - (point || obj.free ? 0 : dir * 50), obj.y, 'amove', point ? { r: 108, key: obj.key } : null); q.adv.key = obj.key; q.aiKey = obj.key; }
      }
      s.units.forEach((u, i) => {
        if (u.down || u.retreat || u.def.kamikaze || u.def.orbit || (q && u.sq === q)) return;
        const o = u.order; if (o && o.key === obj.key) return;
        if (dist(u.x, u.y, obj.x, obj.y) < 125 && !o) return;
        if (obj.key !== 'hq' && obj.key !== 'def') { go.push(u); return; }
        const a = i * 2.4, rr = (24 + (i % 6) * 13) * (u.kind === 'veh' ? 2.2 : 1);
        orderMove(u, obj.x - dir * (Math.abs(Math.cos(a)) * rr - 10), obj.y + Math.sin(a) * rr, 'amove'); u.order.key = obj.key;
      });
      if (go.length) secureArea(go, obj.x, obj.y, 108, team, obj.key);   // un point de contrôle se tient en défense périmétrique
    }
  });
  if (MD) aiMissionTick(T, MD, mine);
  // --- soutien ---
  const lead = T.squads.find(s => s.cx !== undefined), anchor = lead ? { x: lead.cx, y: lead.cy } : { x: hq.x + dir * 210, y: hq.y };
  const bk = Math.atan2(hq.y - anchor.y, hq.x - anchor.x);
  for (const u of mine) {
    const d = u.def; if (u.kind === 'struct') continue;
    if (d.medic) { if (!u.tent && !u.busy && !u.order && dist(u.x, u.y, anchor.x, anchor.y) > 170) orderMove(u, anchor.x + rand(-40, 40), anchor.y + rand(-40, 40)); }
    else if (d.supply) { if (!u.returning && !u.order && !u.job) { const x = anchor.x + Math.cos(bk) * 110, y = anchor.y + Math.sin(bk) * 110; if (dist(u.x, u.y, x, y) > 230) orderMove(u, x, y); } }
    else if (d.command) { if (!u.order) { const x = anchor.x + Math.cos(bk) * 230, y = anchor.y + Math.sin(bk) * 230; if (dist(u.x, u.y, x, y) > 260) orderMove(u, x, y); } }
    else if (d.engineer && !d.digger) { if (!u.order && !u.working && !u.fixT && !(G.custom && G.custom.rules.build === false)) aiBuild(T, u, hq); }
    else if (d.kamikaze) {
      if (!u.order || u.order.type !== 'attack') {
        let best = null, bv = 60;
        for (const e of G.units) { if (e.dead || e.team === team || !visibleTo(e, team) || e.def.hq || e.def.mine || e.kind === 'inf' || e.def.strike || e.type === 'site') continue; const v = (e.def.cost || 0) - dist(u.x, u.y, e.x, e.y) * 0.05; if (v > bv) { bv = v; best = e; } }
        if (best) orderAttack(u, best); else if (dist(u.x, u.y, anchor.x, anchor.y) > 200) orderMove(u, anchor.x, anchor.y);
      }
    } else if (d.orbit) { const ob = lead && lead.obj ? lead.obj : anchor; if (!u.rearm && (!u.order || u.order.x === undefined || dist(u.order.x, u.order.y, ob.x, ob.y) > 150)) u.order = { type: 'move', x: ob.x, y: ob.y }; }
  }
  // --- frappe aérienne ---
  if (T.hasCommand && T.strikeT <= 0 && T.supply >= ECO.strikeCost + 40) {
    const best = aiStrikeTarget(team);
    if (best) callStrike(team, best.x, best.y, Math.random() < 0.4 ? 'cas' : 'bomb');
  }
}
