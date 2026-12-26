'use strict';
// ============================================================
//  WARLIKE TACTICAL — définitions (unités, armes, bâtiments)
// ============================================================
const CELL = 24, GW = 160, GH = 100;
const WORLD_W = CELL * GW, WORLD_H = CELL * GH;
const WT_VERSION = '0.27.1';   // 0.20 : relief, sièges d'équipage, plans coordonnés, IA de mission, triage, convois logistiques, interface réglable ; 0.19 : postures, secteurs, missions d'événement
const TEAM_COLORS = ['#4aa3ff', '#ff5546', '#f2c230', '#b56be8'], TEAM_DARK = ['#1b5aa3', '#a32a28', '#9a7a12', '#6d3aa0'], TEAM_NAMES = ['Bleu', 'Rouge', 'Jaune', 'Violet'];

// Armes. ap = pénétration, aa = efficacité anti-aérienne (0 = impossible)
const WEAPONS = {
  rifle:      { range: 250, dmg: 10, cd: 0.5,  acc: 0.52, sup: 0.09, use: 1, snd: 'shot', aa: 0.12 },
  smg:        { range: 150, dmg: 7,  cd: 0.2,  acc: 0.45, sup: 0.05, use: 1, snd: 'shot' },
  pistol:     { range: 120, dmg: 6,  cd: 0.7,  acc: 0.4,  sup: 0.03, use: 0, snd: 'shot' },
  lmg:        { range: 295, dmg: 8,  cd: 0.1,  burst: 9, burstCd: 1.1, acc: 0.36, sup: 0.15, use: 1, snd: 'mg', aa: 0.2, still: true },
  sniper:     { range: 430, dmg: 62, cd: 2.6,  acc: 0.85, sup: 0.3, use: 2, snd: 'sniper' },
  carbine:    { range: 200, dmg: 8,  cd: 0.7,  acc: 0.45, sup: 0.06, use: 1, snd: 'shot', softOnly: true },
  rocket:     { range: 330, proj: 'rocket', dmg: 240, ap: 5, splash: 26, cd: 5.5, use: 8, vsHard: true, still: true, snd: 'rocket' },
  hmg:        { range: 300, dmg: 11, cd: 0.12, burst: 7, burstCd: 0.9, acc: 0.42, sup: 0.15, ap: 1, use: 1, snd: 'mg', aa: 0.28 },
  autocannon: { range: 345, dmg: 30, cd: 0.28, burst: 4, burstCd: 1.3, acc: 0.6, sup: 0.22, ap: 2, use: 2, snd: 'auto', aa: 0.35, heavy: true },
  cannon:     { range: 410, proj: 'shell', dmg: 260, ap: 5, splash: 42, cd: 3.8, use: 10, face: true, snd: 'cannon' },
  howitzer:   { range: 950, minRange: 260, proj: 'arty', dmg: 240, ap: 2, splash: 76, cd: 7.5, use: 12, face: true, indirect: true, scatter: 60, snd: 'cannon' },
  flak:       { range: 440, dmg: 17, cd: 0.11, burst: 8, burstCd: 0.8, acc: 0.55, sup: 0.16, ap: 1, use: 1, snd: 'auto', aa: 1, heavy: true },
  sam:        { range: 580, proj: 'missile', dmg: 210, ap: 2, splash: 20, cd: 4, use: 0, airOnly: true, snd: 'rocket' },
  atgm:       { range: 470, proj: 'missile', dmg: 320, ap: 6, splash: 24, cd: 6.5, use: 0, vsHard: true, snd: 'rocket' },
  helirocket: { range: 380, proj: 'rocket', dmg: 130, ap: 3, splash: 34, cd: 1.7, use: 6, snd: 'rocket', groundOnly: true },
  mortar:     { range: 520, minRange: 110, proj: 'arty', dmg: 125, ap: 1, splash: 50, cd: 4.6, use: 5, indirect: true, scatter: 36, still: true, snd: 'cannon' },
  stinger:    { range: 480, proj: 'missile', dmg: 190, ap: 2, splash: 18, cd: 5, use: 10, airOnly: true, still: true, snd: 'rocket' },
  rocketpod:  { range: 1080, minRange: 320, proj: 'arty', projSpr: 'rocket', dmg: 150, ap: 2, splash: 62, cd: 0.32, burst: 8, burstCd: 26, use: 6, face: true, indirect: true, scatter: 125, snd: 'rocket' },
  atgm_v:     { range: 500, proj: 'missile', dmg: 330, ap: 6, splash: 24, cd: 7, use: 10, vsHard: true, snd: 'rocket' },
  sam_v:      { range: 640, proj: 'missile', dmg: 230, ap: 2, splash: 22, cd: 3.2, use: 10, airOnly: true, snd: 'rocket' },
  hellfire:   { range: 430, proj: 'missile', dmg: 290, ap: 6, splash: 26, cd: 8, use: 1, vsHard: true, snd: 'rocket' },
  atgm_m:     { range: 560, proj: 'missile', dmg: 360, ap: 7, splash: 24, cd: 8, use: 12, vsHard: true, still: true, snd: 'rocket' },
  sniper_h:   { range: 540, dmg: 95, cd: 3.4, acc: 0.9, sup: 0.4, use: 2, still: true, snd: 'sniper' },
  smg_s:      { range: 200, dmg: 13, cd: 0.13, burst: 5, burstCd: 0.45, acc: 0.56, sup: 0.07, use: 1, snd: 'shot' },
  thermo:     { range: 640, minRange: 220, proj: 'arty', projSpr: 'rocket', dmg: 230, ap: 2, splash: 96, cd: 0.4, burst: 6, burstCd: 32, use: 10, face: true, indirect: true, scatter: 70, snd: 'rocket' },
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
  atgm_team:     { short: 'Missile antichar', name: 'Équipe missile antichar', kind: 'inf', sprite: 'atgm_team', scale: 0.3, face: 0.7, r: 9, hp: 100, speed: 44, vision: 520, cost: 170, pop: 2, time: 12, weapons: ['atgm_m', 'carbine'], ammo: 60,
                   desc: 'Poste de tir sur trépied : missile guidé à très longue portée, cinq coups. Doit être à l’arrêt pour tirer ; lent à déplacer.' },
  sniper:        { name: 'Tireur d’élite', kind: 'inf', sprite: 'sniper', scale: 0.3, face: 0.78, r: 8, hp: 80, speed: 58, vision: 560, cost: 120, pop: 1, time: 10, weapons: ['sniper_h'], ammo: 40, stealth: true,
                   desc: 'Fusil lourd, très longue portée, presque invisible immobile. Tire à l’arrêt seulement. Cloue l’infanterie au sol.' },
  commando:      { name: 'Commando', kind: 'inf', sprite: 'commando', scale: 0.3, face: 0.66, r: 8, hp: 170, speed: 82, vision: 380, cost: 110, pop: 1, time: 10, weapons: ['smg_s', 'rocket'], ammo: 130, stealth: true, grenades: 4,
                   desc: 'Forces spéciales : rapide, discret à l’arrêt, redoutable de près et en ville. Grenades et une charge antichar.' },
  deminer:       { name: 'Démineur', kind: 'inf', sprite: 'deminer', scale: 0.3, face: 0.66, r: 8, hp: 100, speed: 56, vision: 300, cost: 70, pop: 1, time: 7, weapons: ['pistol'], ammo: 0, detector: true, clear: 80,
                   desc: 'Repère les mines dans son champ de vision et neutralise en deux secondes celles qui sont à sa portée. À envoyer devant les blindés.' },
  jammer:        { short: 'Brouilleur portable', name: 'Brouilleur portable', kind: 'inf', sprite: 'jammer', scale: 0.3, face: 0.66, r: 8, hp: 100, speed: 58, vision: 380, cost: 110, pop: 1, time: 9, weapons: ['pistol'], ammo: 0, jam: 210,
                   desc: 'Fusil anti-drone : bulle de brouillage courte autour de lui. Protège une escouade ou un blindé, pas un secteur entier.' },
  crewman:       { name: 'Équipage', kind: 'inf', sprite: 'crewman', scale: 0.3, face: 0.66, r: 8, hp: 70, speed: 64, vision: 260, cost: 0, pop: 0, time: 0, weapons: ['carbine'], ammo: 30,
                   desc: 'Équipage sorti de son véhicule. Peut remonter dans un véhicule abandonné pour le remettre en service.' },
  medic:         { name: 'Infirmier', kind: 'inf', sprite: 'medic', scale: 0.3, face: 1.2, r: 8, hp: 100, speed: 68, vision: 300, cost: 60, pop: 1, time: 6, weapons: ['pistol'], ammo: 0, medic: true,
                   desc: 'Soigne les blessés sur place et les remet debout. Prioritaire sur ceux qui saignent encore.' },
  engineer:      { name: 'Sapeur', kind: 'inf', sprite: 'engineer', scale: 0.3, face: 1.0, r: 8, hp: 100, speed: 60, vision: 300, cost: 60, pop: 1, time: 6, weapons: ['smg'], ammo: 80, engineer: true,
                   desc: 'Construit défenses, tranchées et mines. Répare les véhicules.' },
  mortar:        { name: 'Mortier', kind: 'inf', sprite: 'mortar', scale: 0.3, face: 0.66, r: 8, hp: 100, speed: 50, vision: 320, cost: 110, pop: 1, time: 9, weapons: ['mortar'], ammo: 60,
                   desc: 'Tir courbe par-dessus les obstacles sur toute cible repérée. Doit être immobile.' },
  manpads:       { name: 'Sol-air portable', kind: 'inf', sprite: 'manpads', scale: 0.3, face: 0.7, r: 8, hp: 100, speed: 55, vision: 420, cost: 100, pop: 1, time: 8, weapons: ['stinger', 'carbine'], ammo: 70,
                   desc: 'Missile épaulé contre hélicoptères et drones.' },
  droneop:       { name: 'Opérateur drone', kind: 'inf', sprite: 'droneop', scale: 0.3, face: 0.78, r: 8, hp: 90, speed: 60, vision: 420, cost: 140, pop: 1, time: 10, weapons: ['carbine'], ammo: 60, launcher: { cd: 38, range: 780 }, armedSprite: 'droneop_armed',
                   desc: 'À la console, il lance un drone FPV sur tout véhicule ou poste repéré à portée, toutes les 38 s. Menacé de près, il range la console et prend sa carabine : il ne peut plus piloter.' },
  // ---------- Véhicules ----------
  buggy:         { name: 'Buggy', kind: 'veh', sprite: 'buggy', scale: 0.3, r: 19, hp: 220, armor: 1, speed: 150, turn: 3.2, vision: 420, cost: 110, pop: 2, time: 8, weapons: ['hmg'], ammo: 400, carry: 2, ports: 2,
                   desc: 'Reconnaissance rapide, mitrailleuse lourde.' },
  apc:           { name: 'Blindé léger', kind: 'veh', shield: true, sprite: 'apc', scale: 0.3, r: 21, hp: 440, armor: 2, speed: 96, turn: 2.2, vision: 360, cost: 180, pop: 3, time: 11, weapons: ['hmg'], ammo: 600, carry: 6, ports: 4,
                   desc: 'Transporte six fantassins à l’abri des balles ; quatre peuvent tirer par les meurtrières.' },
  ifv:           { name: 'VCI', kind: 'veh', shield: true, sprite: 'ifv', scale: 0.3, r: 22, hp: 540, armor: 3, speed: 90, turn: 2.0, vision: 370, cost: 260, pop: 3, time: 14, weapons: ['autocannon'], ammo: 400, carry: 4, ports: 2,
                   desc: 'Canon automatique : infanterie, blindés légers, hélicoptères.' },
  tank:          { name: 'Char', kind: 'veh', shield: true, sprite: 'tank', scale: 0.3, r: 26, hp: 920, armor: 5, speed: 70, turn: 1.5, vision: 380, cost: 420, pop: 4, time: 20, weapons: ['cannon', 'hmg'], ammo: 500,
                   desc: 'Blindage lourd, canon de 120. Vulnérable aux roquettes et aux drones.' },
  artillery:     { name: 'Artillerie', kind: 'veh', sprite: 'artillery', scale: 0.3, r: 24, hp: 380, armor: 1, speed: 55, turn: 1.4, vision: 300, cost: 380, pop: 4, time: 20, weapons: ['howitzer'], ammo: 240,
                   desc: 'Tir indirect très longue portée sur toute cible repérée par un allié.' },
  anti_air:      { name: 'DCA', kind: 'veh', sprite: 'anti_air', scale: 0.3, r: 21, hp: 400, armor: 2, speed: 85, turn: 2.0, vision: 480, cost: 230, pop: 3, time: 13, weapons: ['flak'], ammo: 800,
                   desc: 'Bitube anti-aérien : drones et hélicoptères. Efficace aussi au sol.' },
  troop_truck:   { short: 'Transport de troupes', name: 'Camion de transport', kind: 'veh', sprite: 'troop_truck', scale: 0.33, rear: true, r: 23, hp: 300, armor: 0, speed: 98, turn: 2.1, vision: 280, cost: 150, pop: 2, time: 10, weapons: [], ammo: 0, carry: 18,
                   desc: 'Emporte dix-huit fantassins, soit deux escouades. Non blindé et sans arme : à garder loin du feu.' },
  mrap:          { short: 'Transport à roues', name: 'Transport blindé à roues', kind: 'veh', shield: true, sprite: 'mrap', scale: 0.29, r: 20, hp: 360, armor: 1, speed: 118, turn: 2.4, vision: 360, cost: 150, pop: 2, time: 9, weapons: ['hmg'], ammo: 400, carry: 8, ports: 2,
                   desc: 'Rapide sur route, huit places, blindage léger : entre le buggy et le blindé léger.' },
  repair_truck:  { name: 'Camion atelier', kind: 'veh', sprite: 'repair_truck', scale: 0.3, rear: true, r: 21, hp: 280, armor: 0, speed: 92, turn: 2.1, vision: 280, cost: 160, pop: 2, time: 11, weapons: [], ammo: 0, repair: 16, aura: 100,
                   desc: 'Répare les véhicules et les ouvrages à l’arrêt autour de lui. Ne ravitaille pas en munitions.' },
  tos:           { short: 'Thermobarique', name: 'Lance-roquettes thermobarique', kind: 'veh', sprite: 'tos', scale: 0.3, r: 26, hp: 620, armor: 3, speed: 62, turn: 1.5, vision: 320, cost: 520, pop: 4, time: 24, weapons: ['thermo'], ammo: 120,
                   desc: 'Salve de six roquettes thermobariques à moyenne portée : rase un pâté de maisons ou une ligne de tranchées. Très long à recharger.' },
  ew_truck:      { name: 'Brouilleur', kind: 'veh', sprite: 'ew_truck', scale: 0.3, rear: true, r: 21, hp: 260, armor: 0, speed: 90, turn: 2.1, vision: 300, cost: 200, pop: 2, time: 12, weapons: [], ammo: 0, jam: 340,
                   desc: 'Guerre électronique : les drones ennemis qui entrent dans sa bulle perdent leur liaison et tombent ; les drones armés ne peuvent plus tirer.' },
  bridgelayer:   { short: 'Poseur de pont', name: 'Char poseur de pont', kind: 'veh', sprite: 'bridgelayer', scale: 0.3, r: 26, hp: 700, armor: 3, speed: 60, turn: 1.5, vision: 300, cost: 280, pop: 3, time: 16, weapons: [], ammo: 0, bridger: true, emptySprite: 'bridgelayer_empty',
                   desc: 'Amenez-le au bord de la rivière et posez le pont [B] : il jette une travée large de trois cases que tout peut emprunter. Un seul pont par char : une fois la travée posée, il reste un châssis blindé sans emploi.' },
  supply_truck:  { short: 'Ravitaillement', name: 'Camion de ravitaillement', kind: 'veh', sprite: 'supply_truck', scale: 0.3, rear: true, r: 21, hp: 260, armor: 0, speed: 100, turn: 2.2, vision: 280, cost: 120, pop: 2, time: 9, weapons: [], ammo: 0, cargo: 900, supply: true,
                   desc: 'Réapprovisionne en munitions autour de lui, puis fait la navette avec le QG.' },
  atgm_buggy:    { name: 'Buggy antichar', kind: 'veh', sprite: 'atgm_buggy', scale: 0.3, r: 19, hp: 220, armor: 1, speed: 140, turn: 3.0, vision: 460, cost: 190, pop: 2, time: 11, weapons: ['atgm_v'], ammo: 80,
                   desc: 'Chasseur de chars rapide : missiles guidés à longue portée, blindage nul.' },
  sam_apc:       { name: 'Blindé sol-air', kind: 'veh', sprite: 'sam_apc', scale: 0.3, r: 21, hp: 420, armor: 2, speed: 90, turn: 2.1, vision: 600, cost: 260, pop: 3, time: 14, weapons: ['sam_v'], ammo: 120,
                   desc: 'Batterie de missiles mobile : couvre les colonnes contre l’aviation et les drones.' },
  mlrs:          { short: 'Lance-roquettes', name: 'Lance-roquettes multiple', kind: 'veh', sprite: 'mlrs', scale: 0.3, rear: true, r: 22, hp: 300, armor: 1, speed: 78, turn: 1.8, vision: 300, cost: 460, pop: 4, time: 22, weapons: ['rocketpod'], ammo: 240,
                   desc: 'Salve de huit roquettes à très longue portée sur une zone repérée. Imprécis, dévastateur, long à recharger.' },
  excavator:     { name: 'Pelleteuse', kind: 'veh', sprite: 'excavator', scale: 0.3, r: 22, hp: 420, armor: 1, speed: 62, turn: 1.6, vision: 260, cost: 160, pop: 2, time: 12, weapons: [], ammo: 0, engineer: true, digger: true, digRate: 5,
                   desc: 'Creuse les tranchées cinq fois plus vite qu’un sapeur et pose les passerelles. Ne construit rien d’autre.' },
  ambulance:     { name: 'Ambulance', kind: 'veh', sprite: 'ambulance', scale: 0.3, rear: true, r: 21, hp: 240, armor: 0, speed: 125, turn: 2.4, vision: 280, cost: 150, pop: 2, time: 10, weapons: [], ammo: 0, ambulance: true, seats: 3,
                   desc: 'Va chercher seule les blessés (trois à la fois) et les ramène à la tente médicale, ou à défaut au QG. Non armée.' },
  command_truck: { name: 'Camion radar', kind: 'veh', sprite: 'command_truck', scale: 0.3, rear: true, r: 22, hp: 320, armor: 1, speed: 80, turn: 2.0, vision: 700, cost: 220, pop: 3, time: 14, weapons: [], ammo: 0, detector: true, command: true,
                   desc: 'Radar mobile. Détecte les mines et permet de demander une frappe aérienne.' },
  // ---------- Aérien ----------
  drone:         { name: 'Drone FPV', kind: 'air', sprite: 'drone', scale: 0.2, r: 9, hp: 18, speed: 215, vision: 320, cost: 70, pop: 1, time: 6, weapons: [], ammo: 0, kamikaze: { dmg: 300, ap: 6, splash: 38 }, battery: 80,
                   desc: 'Drone kamikaze : clic droit sur une cible pour plonger dessus.' },
  fixed_drone:   { short: 'Drone de reco', name: 'Drone de reconnaissance', kind: 'air', sprite: 'fixed_drone', scale: 0.24, r: 12, hp: 40, speed: 125, vision: 600, cost: 90, pop: 1, time: 8, weapons: [], ammo: 0, orbit: 110,
                   desc: 'Tourne au-dessus d’une zone et révèle l’ennemi.' },
  loiter:        { name: 'Munition rôdeuse', kind: 'air', sprite: 'loiter', scale: 0.19, r: 10, hp: 30, speed: 165, vision: 460, cost: 130, pop: 1, time: 9, weapons: [], ammo: 0, kamikaze: { dmg: 430, ap: 7, splash: 46 }, battery: 150, orbit: 95, loiter: true,
                   desc: 'Tourne au-dessus d’une zone et plonge d’elle-même sur le premier véhicule ou poste repéré. Charge plus lourde que le FPV.' },
  ucav:          { name: 'Drone armé', kind: 'air', sprite: 'ucav', scale: 0.25, r: 16, hp: 110, speed: 140, vision: 540, cost: 360, pop: 3, time: 18, weapons: ['hellfire'], ammo: 4, orbit: 150,
                   desc: 'Orbite et tire quatre missiles antichars guidés, puis rentre se réarmer au QG.' },
  helicopter:    { short: 'Hélico d’attaque', name: 'Hélicoptère d’attaque', kind: 'air', sprite: 'helicopter', scale: 0.34, r: 22, hp: 420, armor: 1, speed: 150, vision: 480, cost: 520, pop: 5, time: 24, weapons: ['helirocket', 'heligun'], ammo: 500,
                   desc: 'Roquettes et canon. Craint la DCA et les missiles sol-air.' },
  transport_helicopter: { short: 'Hélico sanitaire', name: 'Hélicoptère sanitaire', kind: 'air', sprite: 'transport_helicopter', scale: 0.36, r: 26, hp: 480, armor: 1, speed: 130, vision: 420, cost: 320, pop: 4, time: 18, weapons: [], ammo: 0, cargo: 700, supply: true, medevac: true, carry: 8, ports: 2,
                   desc: 'Transporte huit fantassins par-dessus la rivière et les lignes, relève les blessés et ravitaille les troupes qu’il survole.' },
  assault_helicopter: { short: 'Hélico d’assaut', name: 'Hélicoptère d’assaut', kind: 'air', sprite: 'assault_helicopter', scale: 0.36, r: 26, hp: 540, armor: 1, speed: 140, vision: 440, cost: 420, pop: 4, time: 20, weapons: ['heligun'], ammo: 400, carry: 12, ports: 4,
                   desc: 'Dépose douze fantassins derrière les lignes et les appuie au canon de sabord.' },
  shahed:        { short: 'Drone longue portée', name: 'Drone d’attaque longue portée', kind: 'air', sprite: 'shahed', scale: 0.26, r: 13, hp: 45, speed: 115, vision: 420, cost: 170, pop: 1, time: 10, weapons: [], ammo: 0, kamikaze: { dmg: 520, ap: 4, splash: 90 }, battery: 420, orbit: 120, loiter: true,
                   desc: 'Lent, bruyant, très grande autonomie et grosse charge explosive : pour les ouvrages, l’artillerie et les concentrations.' },
  attack_plane:  { name: 'Avion d’appui', kind: 'air', sprite: 'attack_plane', scale: 0.42, r: 30, hp: 9999, speed: 400, vision: 0, cost: 0, pop: 0, time: 0, weapons: [], ammo: 0, strike: true },
  fighter:       { name: 'Chasseur-bombardier', kind: 'air', sprite: 'fighter', scale: 0.42, r: 30, hp: 9999, speed: 520, vision: 0, cost: 0, pop: 0, time: 0, weapons: [], ammo: 0, strike: true },
  // ---------- Bâtiments ----------
  bunker:        { name: 'QG', kind: 'struct', sprite: 'bunker', scale: 0.5, r: 60, fw: 7, fh: 3, hp: 6000, armor: 3, vision: 440, cost: 450, time: 40, weapons: ['autocannon', 'hmg'], ammo: 0, hq: true, depot: true,
                   desc: 'Base avancée : recrutement, munitions. Perdre tous ses QG = défaite.' },
  cover:         { name: 'Nid de mitrailleuse', kind: 'struct', sprite: 'cover', scale: 0.36, r: 26, fw: 3, fh: 2, hp: 520, armor: 2, vision: 360, cost: 90, time: 10, weapons: ['hmg'], ammo: 0, low: true,
                   desc: 'Mitrailleuse retranchée derrière des sacs de sable.' },
  turret:        { name: 'Poste antichar', kind: 'struct', sprite: 'turret', scale: 0.3, r: 14, fw: 1, fh: 1, hp: 260, armor: 1, vision: 480, cost: 140, time: 12, weapons: ['atgm'], ammo: 0, low: true,
                   desc: 'Missiles guidés longue portée contre les blindés.' },
  missile_turret:{ name: 'Batterie sol-air', kind: 'struct', sprite: 'missile_turret', scale: 0.38, r: 22, fw: 2, fh: 2, hp: 420, armor: 2, vision: 600, cost: 170, time: 14, weapons: ['sam'], ammo: 0,
                   desc: 'Missiles contre drones, hélicoptères.' },
  radar:         { name: 'Radar', kind: 'struct', sprite: 'radar', scale: 0.4, r: 26, fw: 2, fh: 2, hp: 380, armor: 1, vision: 760, cost: 150, time: 14, weapons: [], ammo: 0, detector: true, command: true,
                   desc: 'Très grande portée de détection, y compris les mines.' },
  medtent:       { name: 'Tente médicale', kind: 'struct', tent: true, r: 34, fw: 3, fh: 2, hp: 320, vision: 220, cost: 170, time: 14, weapons: [], ammo: 0, low: true,
                   desc: 'Poste de secours avec deux brancardiers : ils vont chercher les blessés et les ramènent. Un blessé en ressort rétabli ; l’infanterie proche est soignée.' },
  fdepot:        { name: 'Dépôt avancé', kind: 'struct', store: true, r: 34, fw: 3, fh: 2, hp: 420, armor: 1, vision: 200, cost: 200, time: 16, weapons: [], ammo: 0, low: true,
                   desc: 'Part vide. Les camions y transfèrent du ravitaillement ; il recomplète les munitions à 150 px et sert de point de rechargement aux camions.' },
  mine:          { name: 'Mine antichar', kind: 'struct', sprite: 'mine', scale: 0.22, r: 8, fw: 0, fh: 0, hp: 30, vision: 0, cost: 25, time: 3, weapons: [], ammo: 0, mine: { dmg: 420, ap: 6, splash: 40 }, hidden: true,
                   desc: 'Invisible pour l’ennemi. Explose sous les véhicules.' },
  sandbag:       { name: 'Sacs de sable', kind: 'struct', terrain: 'sandbag', fw: 3, fh: 1, hp: 1, cost: 15, time: 3, weapons: [], r: 30,
                   desc: 'Mur bas : couvert pour l’infanterie (R pour pivoter).' },
  trench:        { name: 'Tranchée', kind: 'struct', terrain: 'trench', fw: 1, fh: 1, hp: 1, cost: 6, perCell: true, time: 1.1, weapons: [], r: 16,
                   desc: 'Tracez-la à la souris, bouton enfoncé : 6 par case. Couvert excellent pour l’infanterie, infranchissable pour les véhicules. Un obus lourd peut la combler.' },
  // ---------- Escouades préformées (recrutées d'un bloc au QG) ----------
  squad_rifle:   { name: 'Groupe de combat', kind: 'squad', sprite: 'rifleman', members: ['rifleman', 'rifleman', 'rifleman', 'rifleman', 'rifleman', 'rifleman', 'machinegunner', 'antiarmor', 'medic'], cost: 400,
                   desc: 'L’escouade de base : six fusiliers, un mitrailleur, un antichar, un infirmier.' },
  team_mg:       { short: 'Mitrailleuses', name: 'Équipe mitrailleuse', kind: 'squad', sprite: 'machinegunner', members: ['machinegunner', 'machinegunner', 'rifleman'], cost: 165, desc: 'Deux mitrailleuses et un pourvoyeur : fixe l’infanterie adverse.' },
  team_at:       { short: 'Antichar', name: 'Équipe antichar', kind: 'squad', sprite: 'antiarmor', members: ['antiarmor', 'antiarmor', 'rifleman'], cost: 200, desc: 'Deux lance-roquettes et un fusilier : embuscade contre les blindés.' },
  team_recon:    { short: 'Reconnaissance', name: 'Équipe de reconnaissance', kind: 'squad', sprite: 'scout', members: ['scout', 'scout', 'scout', 'scout'], cost: 220, desc: 'Quatre éclaireurs : voient loin, discrets à l’arrêt, repèrent pour l’artillerie.' },
  team_eng:      { short: 'Génie', name: 'Section du génie', kind: 'squad', sprite: 'engineer', members: ['engineer', 'engineer', 'engineer', 'deminer'], cost: 230, desc: 'Trois sapeurs et un démineur : bâtir, réparer, ouvrir un champ de mines.' },
  team_manpads:  { short: 'Sol-air', name: 'Équipe sol-air', kind: 'squad', sprite: 'manpads', members: ['manpads', 'manpads'], cost: 185, desc: 'Deux missiles épaulés contre hélicoptères et drones.' },
  team_mortar:   { short: 'Mortiers', name: 'Section de mortiers', kind: 'squad', sprite: 'mortar', members: ['mortar', 'mortar', 'rifleman', 'rifleman'], cost: 275, desc: 'Deux tubes et deux fusiliers pour les garder.' },
  team_sniper:   { short: 'Tireurs d’élite', name: 'Binôme de tireurs d’élite', kind: 'squad', sprite: 'sniper', members: ['sniper', 'scout'], cost: 165, desc: 'Un tireur et son observateur.' },
  team_atgm:     { short: 'Missile antichar', name: 'Équipe missile antichar', kind: 'squad', sprite: 'atgm_team', members: ['atgm_team', 'rifleman', 'rifleman'], cost: 230, desc: 'Un poste de tir sur trépied et deux fusiliers de protection.' },
  squad_support: { short: 'Appui sanitaire', name: 'Équipe d’appui', kind: 'squad', sprite: 'medic', members: ['medic', 'medic', 'rifleman'], cost: 145, desc: 'Deux infirmiers et un fusilier : relève et soigne les blessés d’un secteur.' },
  team_sf:       { name: 'Forces spéciales', kind: 'squad', sprite: 'commando', members: ['commando', 'commando', 'commando', 'commando', 'commando'], cost: 500, desc: 'Cinq commandos : infiltration, combat rapproché, coup de main.' },
  lorry:         { name: 'Camion du convoi', kind: 'veh', sprite: 'supply_truck', scale: 0.3, rear: true, r: 21, hp: 240, armor: 0, speed: 112, turn: 2.3, vision: 200, cost: 0, pop: 0, time: 0, weapons: [], ammo: 0, convoy: true,
                   desc: 'Apporte le ravitaillement au QG. S’il est détruit en route, son chargement est perdu.' },
  plank:         { name: 'Passerelle', kind: 'struct', terrain: 'plank', fw: 1, fh: 1, hp: 1, cost: 20, time: 3, weapons: [], r: 14,
                   desc: 'Planches jetées en travers d’une tranchée : les véhicules peuvent franchir à cet endroit.' },
  site:          { name: 'Chantier', kind: 'struct', hp: 150, armor: 0, vision: 60, weapons: [], r: 20, fw: 0, fh: 0 },
};
// ---- Troupes ajoutées (modèles existants réemployés) ----
WEAPONS.gl = { range: 230, minRange: 40, proj: 'arty', dmg: 70, ap: 1, splash: 34, cd: 3.4, use: 3, scatter: 16, still: true, snd: 'rocket' };
UNITS.grenadier = Object.assign({}, UNITS.rifleman, { name: 'Grenadier', short: 'Grenadier', weapons: ['gl', 'rifle'], cost: 65, time: 6, ammo: 70, desc: 'Lance-grenades : déloge l’infanterie à couvert, à tirer à l’arrêt.' });
UNITS.officer = Object.assign({}, UNITS.rifleman, { name: 'Chef de section', short: 'Chef', sprite: 'crewman', weapons: ['carbine'], cost: 90, time: 8, vision: 380, leader: 150, desc: 'Tient ses hommes : dans un rayon de 150, ils se remettent plus vite du feu ennemi.' });
UNITS.fo = Object.assign({}, UNITS.scout, { name: 'Observateur avancé', short: 'Observateur', cost: 120, time: 9, vision: 480, command: true, weapons: ['carbine'], desc: 'Radio et jumelles : tant qu’il vit, vous pouvez appeler les frappes aériennes sans radar.' });
for (const k of ['drone', 'fixed_drone', 'loiter', 'ucav', 'shahed']) if (UNITS[k]) UNITS[k].uav = true;   // appareils pilotés à distance : il leur faut un opérateur
// ---- Escouades ajoutées. « with » : matériel livré avec l'escouade (véhicule, drones) ----
Object.assign(UNITS, {
  squad_mech:    { short: 'Section mécanisée', name: 'Section mécanisée', kind: 'squad', sprite: 'apc', members: ['rifleman', 'rifleman', 'rifleman', 'rifleman', 'machinegunner', 'antiarmor', 'grenadier', 'officer'], with: ['apc'], cost: 640, desc: 'Huit hommes et leur blindé de transport : ils embarquent d’eux-mêmes.' },
  squad_platoon: { short: 'Peloton (13)', name: 'Peloton d’infanterie', kind: 'squad', sprite: 'rifleman', members: ['officer', 'rifleman', 'rifleman', 'rifleman', 'rifleman', 'rifleman', 'rifleman', 'grenadier', 'grenadier', 'machinegunner', 'machinegunner', 'antiarmor', 'medic'], cost: 640, desc: 'Treize hommes sous un chef de section : la masse.' },
  team_drone:    { short: 'Équipe drone', name: 'Équipe drone', kind: 'squad', sprite: 'droneop', members: ['droneop', 'droneop', 'rifleman'], with: ['drone', 'drone', 'fixed_drone'], cost: 470, desc: 'Deux opérateurs, un garde, deux drones FPV et un drone de reconnaissance.' },
  team_fire:     { short: 'Appui feu', name: 'Groupe d’appui feu', kind: 'squad', sprite: 'machinegunner', members: ['machinegunner', 'machinegunner', 'grenadier', 'grenadier', 'rifleman'], cost: 290, desc: 'Mitrailleuses et lance-grenades : cloue une position pendant que d’autres manœuvrent.' },
  squad_breach:  { short: 'Sapeurs d’assaut', name: 'Sapeurs d’assaut', kind: 'squad', sprite: 'engineer', members: ['engineer', 'engineer', 'deminer', 'grenadier', 'rifleman', 'machinegunner'], cost: 330, desc: 'Ouvre la voie : déminage, brèches, et de quoi se défendre.' },
  team_hunter:   { short: 'Chasseurs de chars', name: 'Chasseurs de chars', kind: 'squad', sprite: 'antiarmor', members: ['atgm_team', 'antiarmor', 'antiarmor', 'scout'], cost: 330, desc: 'Un poste missile, deux lance-roquettes et un éclaireur pour repérer les blindés.' },
  team_observer: { short: 'Observation', name: 'Équipe d’observation', kind: 'squad', sprite: 'scout', members: ['fo', 'sniper', 'scout'], cost: 300, desc: 'Voit loin, tire peu : guide les frappes aériennes sans radar.' },
  squad_motor:   { short: 'Reco motorisée', name: 'Reconnaissance motorisée', kind: 'squad', sprite: 'buggy', members: ['scout', 'scout', 'antiarmor'], with: ['buggy'], cost: 310, desc: 'Trois éclaireurs et leur véhicule léger.' },
  team_medevac:  { short: 'Évacuation', name: 'Équipe d’évacuation', kind: 'squad', sprite: 'medic', members: ['medic', 'medic', 'medic'], with: ['ambulance'], cost: 330, desc: 'Trois infirmiers et une ambulance.' },
  team_command:  { short: 'Groupe de commandement', name: 'Groupe de commandement', kind: 'squad', sprite: 'crewman', members: ['officer', 'fo', 'medic', 'rifleman', 'rifleman'], cost: 330, desc: 'Le chef, sa radio, son infirmier et deux gardes.' },
});
// ---------- 0.27 : fantassins de quatre écoles, escouades mixtes, bâtiments de production ----------
// Cadre fictif : ce sont quatre manières d'équiper et d'organiser un groupe d'infanterie, ouvertes aux deux camps, sans drapeau ni insigne réel.
{ const R0 = UNITS.rifleman;
  Object.assign(UNITS, {
    inf_west:    { ...R0, name: 'Voltigeur', sprite: 'inf_west', hp: 125, speed: 60, vision: 350, cost: 45, ammo: 90, grenades: 2, desc: 'Gilet lourd, radio et optique : encaisse mieux et voit plus loin, mais coûte plus cher et marche moins vite.' },
    inf_east:    { ...R0, name: 'Fusilier d’assaut', sprite: 'inf_east', hp: 100, speed: 62, vision: 320, cost: 41, ammo: 120, grenades: 3, desc: 'Beaucoup de munitions et trois grenades : fait pour l’assaut à courte distance.' },
    inf_orient:  { ...R0, name: 'Fusilier de ligne', sprite: 'inf_orient', hp: 95, speed: 66, vision: 330, cost: 41, time: 4, ammo: 90, grenades: 2, desc: 'Vite formé, bon marcheur : fait nombre et manœuvre en cellules de trois.' },
    inf_equator: { ...R0, name: 'Fusilier léger', sprite: 'inf_equator', hp: 90, speed: 70, vision: 340, cost: 38, time: 4, ammo: 75, grenades: 1, desc: 'Sans gilet, très mobile et peu coûteux : patrouille, brousse, coups de main. Fragile sous le feu.' },
    squad_mixte:   { short: 'Groupe mixte', name: 'Groupe de combat mixte', kind: 'squad', sprite: 'inf_west', members: ['inf_west', 'inf_west', 'inf_east', 'inf_east', 'inf_orient', 'inf_orient', 'inf_equator', 'inf_equator', 'machinegunner', 'antiarmor', 'medic'],
                     desc: 'Onze hommes des quatre écoles : deux voltigeurs, deux fusiliers d’assaut, deux de ligne, deux légers, une mitrailleuse, un antichar, un infirmier.' },
    squad_west:    { short: 'Deux équipes', name: 'Groupe à deux équipes de feu', kind: 'squad', sprite: 'inf_west', members: ['inf_west', 'inf_west', 'grenadier', 'machinegunner', 'inf_west', 'inf_west', 'grenadier', 'machinegunner', 'medic'],
                     desc: 'Deux équipes identiques (deux voltigeurs, un grenadier, une arme automatique) et un infirmier : l’une appuie, l’autre avance.' },
    squad_east:    { short: 'Groupe porté', name: 'Groupe porté sur blindé', kind: 'squad', sprite: 'inf_east', members: ['inf_east', 'inf_east', 'inf_east', 'machinegunner', 'antiarmor', 'sniper'], with: ['apc'],
                     desc: 'Six hommes dans leur blindé léger : trois fusiliers d’assaut, une mitrailleuse, un antichar, un tireur de précision.' },
    squad_orient:  { short: 'Trois cellules', name: 'Groupe en trois cellules', kind: 'squad', sprite: 'inf_orient', members: ['inf_orient', 'inf_orient', 'machinegunner', 'inf_orient', 'inf_orient', 'machinegunner', 'inf_orient', 'antiarmor', 'grenadier'],
                     desc: 'Neuf hommes en trois cellules de trois, chacune avec son arme d’appui. Se divise proprement en trinômes.' },
    squad_equator: { short: 'Groupe léger', name: 'Groupe d’infanterie légère', kind: 'squad', sprite: 'inf_equator', members: ['inf_equator', 'inf_equator', 'inf_equator', 'inf_equator', 'inf_equator', 'machinegunner', 'antiarmor', 'mortar'],
                     desc: 'Huit hommes sans véhicule : cinq fusiliers légers, une mitrailleuse, un lance-roquettes et un mortier léger.' },
    barracks:  { name: 'Caserne', kind: 'struct', sprite: 'barracks', scale: 0.5, r: 44, fw: 5, fh: 3, hp: 1400, armor: 2, vision: 260, cost: 260, time: 26, weapons: [], ammo: 0, prod: 'inf', prodK: 0.75,
                 desc: 'Forme soldats et équipes à pied, un quart plus vite que le QG, avec sa propre file et son point de ralliement.' },
    vfactory:  { name: 'Atelier de véhicules', kind: 'struct', sprite: 'vfactory', scale: 0.5, r: 56, fw: 6, fh: 4, hp: 1800, armor: 2, vision: 260, cost: 380, time: 34, weapons: [], ammo: 0, prod: 'veh', prodK: 0.75,
                 desc: 'Assemble les véhicules terrestres, un quart plus vite que le QG, avec sa propre file.' },
    heliport:  { name: 'Héliport', kind: 'struct', sprite: 'heliport', scale: 0.5, r: 56, fw: 5, fh: 5, hp: 900, armor: 1, vision: 300, cost: 320, time: 28, weapons: [], ammo: 0, low: true, prod: 'heli', prodK: 0.75,
                 desc: 'Met en œuvre hélicoptères et petits drones, un quart plus vite que le QG.' },
    airstrip:  { name: 'Piste d’aviation', kind: 'struct', sprite: 'airstrip', scale: 0.5, r: 64, fw: 10, fh: 3, hp: 1100, armor: 1, vision: 300, cost: 420, time: 36, weapons: [], ammo: 0, low: true, prod: 'plane', prodK: 0.75,
                 desc: 'Lance les drones à voilure fixe et les appareils armés, un quart plus vite que le QG. Demande une longue bande de terrain libre.' },
    pillbox:   { name: 'Casemate', kind: 'struct', sprite: 'pillbox', scale: 0.44, r: 24, fw: 2, fh: 2, hp: 1500, armor: 4, vision: 420, cost: 240, time: 22, weapons: ['hmg'], ammo: 0,
                 desc: 'Abri de béton armé d’une mitrailleuse lourde : très résistant, tient un carrefour ou un pont. Seuls les canons et les missiles en viennent à bout.' } });
  for (const k of ['squad_mixte', 'squad_west', 'squad_east', 'squad_orient', 'squad_equator']) { const d = UNITS[k]; let c = 0; for (const m of d.members.concat(d.with || [])) c += UNITS[m].cost; d.cost = Math.round(c * 0.94 / 5) * 5; } }
// Qui produit quoi : le QG garde tout (missions, sauvegardes et IA inchangées), les bâtiments spécialisés ont leur catégorie.
const PROD_AIR = { heli: ['helicopter', 'assault_helicopter', 'transport_helicopter', 'drone', 'loiter'], plane: ['fixed_drone', 'shahed', 'ucav'] };
const PROD_NAME = { inf: 'infanterie', veh: 'véhicules terrestres', heli: 'hélicoptères et petits drones', plane: 'drones à voilure fixe' };
function prodCan(b, type) {
  const d = UNITS[type], p = b && b.def.prod; if (!b || !b.queue || !d) return false; if (b.def.hq) return true;
  if (p === 'inf') return d.kind === 'inf' || (d.kind === 'squad' && !(d.with || []).length);
  if (p === 'veh') return d.kind === 'veh';
  return !!(PROD_AIR[p] && PROD_AIR[p].includes(type));
}
for (const k in UNITS) { const d = UNITS[k]; if (d.kind === 'squad') { d.pop = d.members.reduce((n, m) => n + UNITS[m].pop, 0); d.time = Math.round(d.members.reduce((n, m) => n + UNITS[m].time, 0) * 0.45); d.weapons = []; for (const w of d.with || []) { d.pop += UNITS[w].pop || 0; d.time += Math.round((UNITS[w].time || 0) * 0.45); } } }
for (const k in UNITS) { UNITS[k].id = k; if (UNITS[k].armor === undefined) UNITS[k].armor = 0; }
// Équipage des véhicules : il évacue un engin trop touché et peut le reprendre ; sans équipage, un véhicule ne fait rien
for (const k in UNITS) { const d = UNITS[k]; if (d.kind !== 'inf') continue;
  d.at = d.weapons.some(n => WEAPONS[n].vsHard);   // porteur d'une arme antichar : la première menace pour un blindé
  d.spread = d.spread || (['mortar', 'droneop', 'atgm_team', 'sniper'].includes(k) ? 52 : ['machinegunner', 'antiarmor', 'manpads'].includes(k) ? 40 : 31); }
for (const k of ['tank', 'ifv', 'apc', 'mrap', 'buggy']) UNITS[k].turret = true;
UNITS.rifleman.smoke = 1; UNITS.engineer.smoke = 1; UNITS.commando.smoke = 2; UNITS.scout.smoke = 1; UNITS.medic.smoke = 2; UNITS.machinegunner.smoke = 1; UNITS.grenadier.smoke = 1; UNITS.officer.smoke = 2;   // l'infirmier et le chef en portent pour couvrir un secours
// ---- Carburant (WT.04a) : réservoir en « pas » parcourus ; les véhicules lourds consomment plus
for (const k in UNITS) { const d = UNITS[k]; if (d.kind === 'veh' && d.speed > 0 && !d.convoy && d.fuel === undefined) d.fuel = d.supply || d.cargo ? 14000 : d.armor >= 2 ? 5200 : d.armor >= 1 ? 8000 : 7400; }   // le camion de ravitaillement fait la navette toute la partie : grand réservoir
const FUEL = { low: 0.25, pump: 260, cost: 0.004, reach: 150, hqReach: 210 };   // pump : pas rendus par seconde ; cost : ravitaillement payé par pas   // fumigènes : pour décrocher quand il n'y a aucun abri   // la tourelle suit sa cible pendant que la caisse roule
for (const k in UNITS) { const d = UNITS[k]; if (d.kind === 'veh') d.crew = d.crew || (d.armor >= 3 ? 3 : 2); }

const TEAM_LIST = ['squad_rifle', 'squad_mixte', 'squad_west', 'squad_east', 'squad_orient', 'squad_equator', 'squad_platoon', 'squad_mech', 'team_fire', 'squad_breach', 'team_hunter', 'team_drone', 'team_observer', 'squad_motor', 'team_command', 'team_medevac', 'team_mg', 'team_at', 'team_recon', 'team_eng', 'team_manpads', 'team_mortar', 'team_sniper', 'team_atgm', 'squad_support', 'team_sf'];
const TRAIN_LIST = [...TEAM_LIST, 'rifleman', 'inf_west', 'inf_east', 'inf_orient', 'inf_equator', 'grenadier', 'officer', 'fo', 'machinegunner', 'antiarmor', 'scout', 'atgm_team', 'sniper', 'commando', 'mortar', 'manpads', 'droneop', 'jammer', 'medic', 'engineer', 'deminer',
                    'buggy', 'atgm_buggy', 'mrap', 'apc', 'ifv', 'tank', 'artillery', 'mlrs', 'tos', 'anti_air', 'sam_apc', 'ew_truck', 'troop_truck', 'supply_truck', 'repair_truck', 'excavator', 'bridgelayer', 'ambulance', 'command_truck',
                    'drone', 'loiter', 'fixed_drone', 'shahed', 'ucav', 'helicopter', 'assault_helicopter', 'transport_helicopter'];
// Deux doctrines : chacune a ses trous volontaires
const FACTIONS = [
  { name: 'Coalition', desc: 'Précision et mobilité : missiles guidés, drones armés, assaut héliporté. Pas de thermobarique ni de lance-roquettes multiple, pas de drone longue portée ; un brouilleur portable seulement.', deny: ['tos', 'shahed', 'ew_truck', 'mlrs'] },
  { name: 'Fédération', desc: 'Masse et feu : artillerie-roquettes, thermobarique, drones longue portée, guerre électronique. Pas de drone armé, pas d’hélicoptère d’assaut, pas de transport à roues ni d’équipe missile.', deny: ['ucav', 'assault_helicopter', 'mrap', 'atgm_team', 'atgm_buggy', 'jammer'] },
];
const STRIKES = {
  bomb: { name: 'Bombardement', plane: 'fighter', cost: 260, n: 6, gap: 46, int: 0.085, dmg: 340, ap: 4, splash: 82, jit: 16 },
  cas:  { name: 'Appui rapproché', plane: 'attack_plane', cost: 180, n: 14, gap: 34, int: 0.06, dmg: 300, ap: 6, splash: 32, jit: 12 },
};
const BUILD_LIST = ['sandbag', 'trench', 'plank', 'mine', 'medtent', 'fdepot', 'cover', 'turret', 'missile_turret', 'radar', 'pillbox', 'barracks', 'vfactory', 'heliport', 'airstrip', 'bunker'];

const FORMATIONS = { line: 'Ligne', column: 'Colonne', echelon: 'Échelon', wedge: 'En V', spread: 'Dispersé', defense: 'Défensif' };
const SQUAD_NAMES = 'Alpha Bravo Charlie Delta Echo Foxtrot Golf Hotel India Juliet Kilo Lima Mike November Oscar Papa Quebec Romeo Sierra Tango Uniform Victor Whisky X-Ray Yankee Zulu'.split(' ');
const ECO = { start: 520, baseIncome: 2.6, pointIncome: 1.3, popBase: 36, popPerPoint: 5, strikeCost: 260, strikeCd: 75, convoy: 20 };
const COVER_VAL = { sandbag: 0.72, wall: 0.66, rock: 0.6, crate: 0.55, tree: 0.42, hedge: 0.4, struct: 0.6, building: 0.3, fence: 0.28, car: 0.58, hay: 0.5, barrel: 0.4 };
const SPRITES = ('scout antiarmor rifleman machinegunner engineer medic tank artillery command_truck anti_air apc supply_truck buggy ifv ' +
  'transport_helicopter fighter helicopter drone fixed_drone shell missile w_lmg rocket grenade mine medkit ammo repair w_rifle w_smg w_launcher ' +
  'bunker missile_turret radar turret cover explosion smoke blast spark crater target selection muzzle smoke_small ambulance mortar manpads droneop droneop_armed mlrs atgm_buggy sam_apc ucav loiter excavator troop_truck atgm_team sniper commando mrap repair_truck tos ew_truck assault_helicopter shahed attack_plane crewman deminer bridgelayer jammer bridgelayer_empty inf_west inf_east inf_orient inf_equator barracks vfactory heliport airstrip pillbox').split(' ');
const TEAM_SPRITES = ('scout antiarmor rifleman machinegunner engineer medic tank artillery command_truck anti_air apc supply_truck buggy ifv ' +
  'transport_helicopter fighter helicopter drone fixed_drone bunker missile_turret radar turret cover ambulance mortar manpads droneop droneop_armed mlrs atgm_buggy sam_apc ucav loiter excavator troop_truck atgm_team sniper commando mrap repair_truck tos ew_truck assault_helicopter shahed attack_plane crewman deminer bridgelayer jammer bridgelayer_empty inf_west inf_east inf_orient inf_equator barracks vfactory heliport airstrip pillbox').split(' ');
