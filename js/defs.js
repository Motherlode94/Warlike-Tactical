'use strict';
// ============================================================
//  WARLIKE TACTICAL — définitions (unités, armes, bâtiments)
// ============================================================
const CELL = 24, GW = 160, GH = 100;
const WORLD_W = CELL * GW, WORLD_H = CELL * GH;
const TEAM_NAMES = ['Bleu', 'Rouge'];
const TEAM_COLORS = ['#4aa3ff', '#ff5546'];

// Armes. ap = pénétration, aa = efficacité anti-aérienne (0 = impossible)
const WEAPONS = {
  rifle:      { range: 250, dmg: 10, cd: 0.5,  acc: 0.52, sup: 0.09, use: 1, snd: 'shot', aa: 0.12 },
  smg:        { range: 150, dmg: 7,  cd: 0.2,  acc: 0.45, sup: 0.05, use: 1, snd: 'shot' },
  pistol:     { range: 120, dmg: 6,  cd: 0.7,  acc: 0.4,  sup: 0.03, use: 0, snd: 'shot' },
  lmg:        { range: 295, dmg: 8,  cd: 0.1,  burst: 9, burstCd: 1.1, acc: 0.36, sup: 0.15, use: 1, snd: 'mg', aa: 0.2, still: true },
  sniper:     { range: 430, dmg: 62, cd: 2.6,  acc: 0.85, sup: 0.3, use: 2, snd: 'sniper' },
  carbine:    { range: 200, dmg: 8,  cd: 0.7,  acc: 0.45, sup: 0.06, use: 1, snd: 'shot', softOnly: true },
  rocket:     { range: 330, proj: 'rocket', dmg: 240, ap: 5, splash: 26, cd: 5.5, use: 8, vsHard: true, snd: 'rocket' },
  hmg:        { range: 300, dmg: 11, cd: 0.12, burst: 7, burstCd: 0.9, acc: 0.42, sup: 0.15, ap: 1, use: 1, snd: 'mg', aa: 0.28 },
  autocannon: { range: 345, dmg: 30, cd: 0.28, burst: 4, burstCd: 1.3, acc: 0.6, sup: 0.22, ap: 2, use: 2, snd: 'auto', aa: 0.35, heavy: true },
  cannon:     { range: 410, proj: 'shell', dmg: 260, ap: 5, splash: 42, cd: 3.8, use: 10, face: true, snd: 'cannon' },
  howitzer:   { range: 950, minRange: 260, proj: 'arty', dmg: 240, ap: 2, splash: 76, cd: 7.5, use: 12, face: true, indirect: true, scatter: 60, snd: 'cannon' },
  flak:       { range: 440, dmg: 17, cd: 0.11, burst: 8, burstCd: 0.8, acc: 0.55, sup: 0.16, ap: 1, use: 1, snd: 'auto', aa: 1, heavy: true },
  sam:        { range: 580, proj: 'missile', dmg: 210, ap: 2, splash: 20, cd: 4, use: 0, airOnly: true, snd: 'rocket' },
  atgm:       { range: 470, proj: 'missile', dmg: 320, ap: 6, splash: 24, cd: 6.5, use: 0, vsHard: true, snd: 'rocket' },
  helirocket: { range: 380, proj: 'rocket', dmg: 130, ap: 3, splash: 34, cd: 1.7, use: 6, snd: 'rocket', groundOnly: true },
  heligun:    { range: 340, dmg: 14, cd: 0.1,  burst: 10, burstCd: 1.2, acc: 0.5, sup: 0.18, ap: 1, use: 1, snd: 'auto', aa: 0.4, heavy: true },
};

// kind : inf | veh | air | struct
const UNITS = {
  // ---------- Infanterie ----------
  rifleman:      { name: 'Fusilier', kind: 'inf', sprite: 'rifleman', scale: 0.3, face: 0.66, r: 8, hp: 100, speed: 62, vision: 330, cost: 40, pop: 1, time: 5, weapons: ['rifle'], ammo: 90, grenades: 2,
                   desc: 'Infanterie de base. Se met à couvert seule, lance des grenades.' },
  machinegunner: { name: 'Mitrailleur', kind: 'inf', sprite: 'machinegunner', scale: 0.3, face: 0.45, r: 8, hp: 100, speed: 52, vision: 330, cost: 70, pop: 1, time: 7, weapons: ['lmg'], ammo: 260,
                   desc: 'Tir de suppression. Doit être immobile pour tirer.' },
  antiarmor:     { name: 'Antichar', kind: 'inf', sprite: 'antiarmor', scale: 0.3, face: 0.7, r: 8, hp: 100, speed: 55, vision: 340, cost: 90, pop: 1, time: 8, weapons: ['rocket', 'carbine'], ammo: 70,
                   desc: 'Lance-roquettes contre véhicules et bâtiments.' },
  scout:         { name: 'Éclaireur', kind: 'inf', sprite: 'scout', scale: 0.3, face: 0.78, r: 8, hp: 85, speed: 76, vision: 520, cost: 60, pop: 1, time: 6, weapons: ['sniper'], ammo: 50, stealth: true,
                   desc: 'Tireur de précision, grande portée de vue. Repère pour l’artillerie.' },
  medic:         { name: 'Infirmier', kind: 'inf', sprite: 'medic', scale: 0.3, face: 1.2, r: 8, hp: 100, speed: 68, vision: 300, cost: 60, pop: 1, time: 6, weapons: ['pistol'], ammo: 0, medic: true,
                   desc: 'Soigne les blessés sur place et les remet debout. Prioritaire sur ceux qui saignent encore.' },
  engineer:      { name: 'Sapeur', kind: 'inf', sprite: 'engineer', scale: 0.3, face: 1.0, r: 8, hp: 100, speed: 60, vision: 300, cost: 60, pop: 1, time: 6, weapons: ['smg'], ammo: 80, engineer: true,
                   desc: 'Construit défenses, tranchées et mines. Répare les véhicules.' },
  // ---------- Véhicules ----------
  buggy:         { name: 'Buggy', kind: 'veh', sprite: 'buggy', scale: 0.3, r: 19, hp: 220, armor: 1, speed: 150, turn: 3.2, vision: 420, cost: 110, pop: 2, time: 8, weapons: ['hmg'], ammo: 400,
                   desc: 'Reconnaissance rapide, mitrailleuse lourde.' },
  apc:           { name: 'Blindé léger', kind: 'veh', sprite: 'apc', scale: 0.3, r: 21, hp: 440, armor: 2, speed: 96, turn: 2.2, vision: 360, cost: 180, pop: 3, time: 11, weapons: ['hmg'], ammo: 600,
                   desc: 'Résiste aux armes légères, appuie l’infanterie.' },
  ifv:           { name: 'VCI', kind: 'veh', sprite: 'ifv', scale: 0.3, r: 22, hp: 540, armor: 3, speed: 90, turn: 2.0, vision: 370, cost: 260, pop: 3, time: 14, weapons: ['autocannon'], ammo: 400,
                   desc: 'Canon automatique : infanterie, blindés légers, hélicoptères.' },
  tank:          { name: 'Char', kind: 'veh', sprite: 'tank', scale: 0.3, r: 26, hp: 920, armor: 5, speed: 70, turn: 1.5, vision: 380, cost: 420, pop: 4, time: 20, weapons: ['cannon', 'hmg'], ammo: 500,
                   desc: 'Blindage lourd, canon de 120. Vulnérable aux roquettes et aux drones.' },
  artillery:     { name: 'Artillerie', kind: 'veh', sprite: 'artillery', scale: 0.3, r: 24, hp: 380, armor: 1, speed: 55, turn: 1.4, vision: 300, cost: 380, pop: 4, time: 20, weapons: ['howitzer'], ammo: 240,
                   desc: 'Tir indirect très longue portée sur toute cible repérée par un allié.' },
  anti_air:      { name: 'DCA', kind: 'veh', sprite: 'anti_air', scale: 0.3, r: 21, hp: 400, armor: 2, speed: 85, turn: 2.0, vision: 480, cost: 230, pop: 3, time: 13, weapons: ['flak'], ammo: 800,
                   desc: 'Bitube anti-aérien : drones et hélicoptères. Efficace aussi au sol.' },
  supply_truck:  { name: 'Camion de ravitaillement', kind: 'veh', sprite: 'supply_truck', scale: 0.3, rear: true, r: 21, hp: 260, armor: 0, speed: 100, turn: 2.2, vision: 280, cost: 120, pop: 2, time: 9, weapons: [], ammo: 0, cargo: 900, supply: true,
                   desc: 'Réapprovisionne en munitions autour de lui, puis fait la navette avec le QG.' },
  command_truck: { name: 'Camion radar', kind: 'veh', sprite: 'command_truck', scale: 0.3, rear: true, r: 22, hp: 320, armor: 1, speed: 80, turn: 2.0, vision: 700, cost: 220, pop: 3, time: 14, weapons: [], ammo: 0, detector: true, command: true,
                   desc: 'Radar mobile. Détecte les mines et permet de demander une frappe aérienne.' },
  // ---------- Aérien ----------
  drone:         { name: 'Drone FPV', kind: 'air', sprite: 'drone', scale: 0.2, r: 9, hp: 18, speed: 215, vision: 320, cost: 70, pop: 1, time: 6, weapons: [], ammo: 0, kamikaze: { dmg: 300, ap: 6, splash: 38 }, battery: 80,
                   desc: 'Drone kamikaze : clic droit sur une cible pour plonger dessus.' },
  fixed_drone:   { name: 'Drone de reconnaissance', kind: 'air', sprite: 'fixed_drone', scale: 0.24, r: 12, hp: 40, speed: 125, vision: 600, cost: 90, pop: 1, time: 8, weapons: [], ammo: 0, orbit: 110,
                   desc: 'Tourne au-dessus d’une zone et révèle l’ennemi.' },
  helicopter:    { name: 'Hélicoptère d’attaque', kind: 'air', sprite: 'helicopter', scale: 0.34, r: 22, hp: 420, armor: 1, speed: 150, vision: 480, cost: 520, pop: 5, time: 24, weapons: ['helirocket', 'heligun'], ammo: 500,
                   desc: 'Roquettes et canon. Craint la DCA et les missiles sol-air.' },
  transport_helicopter: { name: 'Hélicoptère sanitaire', kind: 'air', sprite: 'transport_helicopter', scale: 0.36, r: 26, hp: 480, armor: 1, speed: 130, vision: 420, cost: 320, pop: 4, time: 18, weapons: [], ammo: 0, cargo: 700, supply: true, medevac: true,
                   desc: 'Relève les blessés et ravitaille les troupes qu’il survole.' },
  fighter:       { name: 'Chasseur', kind: 'air', sprite: 'fighter', scale: 0.42, r: 30, hp: 9999, speed: 520, vision: 0, cost: 0, pop: 0, time: 0, weapons: [], ammo: 0, strike: true },
  // ---------- Bâtiments ----------
  bunker:        { name: 'QG', kind: 'struct', sprite: 'bunker', scale: 0.5, r: 60, fw: 7, fh: 3, hp: 6000, armor: 3, vision: 440, cost: 450, time: 40, weapons: ['autocannon', 'hmg'], ammo: 0, hq: true, depot: true,
                   desc: 'Base avancée : recrutement, munitions. Perdre tous ses QG = défaite.' },
  cover:         { name: 'Nid de mitrailleuse', kind: 'struct', sprite: 'cover', scale: 0.36, r: 26, fw: 3, fh: 2, hp: 520, armor: 2, vision: 360, cost: 90, time: 10, weapons: ['hmg'], ammo: 0, low: true,
                   desc: 'Mitrailleuse retranchée derrière des sacs de sable.' },
  turret:        { name: 'Poste antichar', kind: 'struct', sprite: 'turret', scale: 0.3, r: 14, fw: 1, fh: 1, hp: 260, armor: 1, vision: 480, cost: 140, time: 12, weapons: ['atgm'], ammo: 0, low: true,
                   desc: 'Missiles guidés longue portée contre les blindés.' },
  missile_turret:{ name: 'Batterie sol-air', kind: 'struct', sprite: 'missile_turret', scale: 0.38, r: 22, fw: 2, fh: 2, hp: 420, armor: 2, vision: 600, cost: 170, time: 14, weapons: ['sam'], ammo: 0,
                   desc: 'Missiles contre drones, hélicoptères.' },
  radar:         { name: 'Radar', kind: 'struct', sprite: 'radar', scale: 0.4, r: 26, fw: 2, fh: 2, hp: 380, armor: 1, vision: 760, cost: 150, time: 14, weapons: [], ammo: 0, detector: true,
                   desc: 'Très grande portée de détection, y compris les mines.' },
  medtent:       { name: 'Tente médicale', kind: 'struct', tent: true, r: 34, fw: 3, fh: 2, hp: 320, vision: 220, cost: 170, time: 14, weapons: [], ammo: 0, low: true,
                   desc: 'Poste de secours avec deux brancardiers : ils vont chercher les blessés et les ramènent. Un blessé en ressort rétabli ; l’infanterie proche est soignée.' },
  mine:          { name: 'Mine antichar', kind: 'struct', sprite: 'mine', scale: 0.22, r: 8, fw: 0, fh: 0, hp: 30, vision: 0, cost: 25, time: 3, weapons: [], ammo: 0, mine: { dmg: 420, ap: 6, splash: 40 }, hidden: true,
                   desc: 'Invisible pour l’ennemi. Explose sous les véhicules.' },
  sandbag:       { name: 'Sacs de sable', kind: 'struct', terrain: 'sandbag', fw: 3, fh: 1, hp: 1, cost: 15, time: 3, weapons: [], r: 30,
                   desc: 'Mur bas : couvert pour l’infanterie (R pour pivoter).' },
  trench:        { name: 'Tranchée', kind: 'struct', terrain: 'trench', fw: 1, fh: 1, hp: 1, cost: 6, perCell: true, time: 1.1, weapons: [], r: 16,
                   desc: 'Tracez-la à la souris, bouton enfoncé : 6 par case. Couvert excellent pour l’infanterie, infranchissable pour les véhicules. Un obus lourd peut la combler.' },
  // ---------- Escouades préformées (recrutées d'un bloc au QG) ----------
  squad_rifle:   { name: 'Groupe de combat', kind: 'squad', sprite: 'rifleman', members: ['rifleman', 'rifleman', 'rifleman', 'rifleman', 'machinegunner', 'antiarmor', 'medic'],
                   cost: 350, pop: 7, time: 20, weapons: [], desc: 'Escouade complète : 4 fusiliers, mitrailleur, antichar, infirmier. Moins chère qu’à l’unité.' },
  squad_support: { name: 'Équipe d’appui', kind: 'squad', sprite: 'machinegunner', members: ['machinegunner', 'machinegunner', 'rifleman', 'rifleman', 'scout'],
                   cost: 255, pop: 5, time: 16, weapons: [], desc: 'Escouade d’appui-feu : 2 mitrailleurs, 2 fusiliers, 1 éclaireur.' },
  site:          { name: 'Chantier', kind: 'struct', hp: 150, armor: 0, vision: 60, weapons: [], r: 20, fw: 0, fh: 0 },
};
for (const k in UNITS) { UNITS[k].id = k; if (UNITS[k].armor === undefined) UNITS[k].armor = 0; }

const TRAIN_LIST = ['squad_rifle', 'squad_support', 'rifleman', 'machinegunner', 'antiarmor', 'scout', 'medic', 'engineer',
                    'buggy', 'apc', 'ifv', 'tank', 'artillery', 'anti_air', 'supply_truck', 'command_truck',
                    'drone', 'fixed_drone', 'helicopter', 'transport_helicopter'];
const BUILD_LIST = ['sandbag', 'trench', 'mine', 'medtent', 'cover', 'turret', 'missile_turret', 'radar', 'bunker'];

const FORMATIONS = { line: 'Ligne', column: 'Colonne', wedge: 'Coin', spread: 'Dispersé' };
const SQUAD_NAMES = 'Alpha Bravo Charlie Delta Echo Foxtrot Golf Hotel India Juliet Kilo Lima Mike November Oscar Papa Quebec Romeo Sierra Tango Uniform Victor Whisky X-Ray Yankee Zulu'.split(' ');
const ECO = { start: 520, baseIncome: 2.6, pointIncome: 1.3, popBase: 36, popPerPoint: 5, strikeCost: 260, strikeCd: 75 };
const COVER_VAL = { sandbag: 0.72, wall: 0.66, rock: 0.6, crate: 0.55, tree: 0.42, hedge: 0.4, struct: 0.6, building: 0.3 };
const SPRITES = ('scout antiarmor rifleman machinegunner engineer medic tank artillery command_truck anti_air apc supply_truck buggy ifv ' +
  'transport_helicopter fighter helicopter drone fixed_drone shell missile w_lmg rocket grenade mine medkit ammo repair w_rifle w_smg w_launcher ' +
  'bunker missile_turret radar turret cover explosion smoke blast spark crater target selection muzzle smoke_small').split(' ');
const TEAM_SPRITES = ('scout antiarmor rifleman machinegunner engineer medic tank artillery command_truck anti_air apc supply_truck buggy ifv ' +
  'transport_helicopter fighter helicopter drone fixed_drone bunker missile_turret radar turret cover').split(' ');
