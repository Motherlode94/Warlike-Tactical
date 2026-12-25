'use strict';
// WT.10 — profil militaire local. Tout reste dans ce navigateur (localStorage « warlike.profil ») : aucun compte, aucun serveur, aucun achat.
// Le profil n'a aucun effet sur la simulation : étoiles, médailles et grade sont un relevé de carrière.
const PROF_KEY = 'warlike.profil';
const PROF_RANKS = [[0, 'Recrue'], [200, 'Caporal'], [500, 'Sergent'], [1000, 'Adjudant'], [1800, 'Lieutenant'], [3000, 'Capitaine'], [4500, 'Commandant'], [6500, 'Colonel']];
const PROF_MEDALS = {
  premiere: ['Première victoire', 'Gagner une partie ou une mission'],
  dix: ['Dix victoires', 'Gagner dix parties ou missions'],
  campagne: ['Campagne', 'Gagner les quatre missions de campagne'],
  trois: ['Sans faute', 'Obtenir trois étoiles dans une mission'],
  parfait: ['Campagne exemplaire', 'Trois étoiles dans les quatre missions de campagne'],
  econome: ['Économe du sang', 'Gagner en perdant au plus un dixième de la force de départ'],
  sauveteur: ['Sauveteur', 'Sauver cinq blessés ou plus dans une même partie'],
  collines: ['Maître du terrain', 'Gagner sur une carte à relief'],
  campagne_suivie: ['Campagne menée à terme', 'Finir la campagne persistante, les quatre missions à la suite'],
  defi: ['Défi relevé', 'Gagner un défi du jour'],
  serie3: ['Trois jours de suite', 'Gagner le défi du jour trois jours d’affilée'],
  defi7: ['Habitué', 'Gagner sept défis du jour'],
  ev_noel: ['Convoi de Noël', 'Gagner la mission de Noël'],
  ev_an: ['Minuit moins une', 'Gagner la mission du Nouvel An'],
  ev_printemps: ['Dégel', 'Gagner la mission de printemps'],
  ev_ete: ['Rose des sables', 'Gagner la mission d’été'],
  ev_halloween: ['Nuit sans lune', 'Gagner la mission d’Halloween'],
  ev_anniv: ['Première ligne', 'Gagner la mission d’anniversaire'],
};
const PROF_CAMPAIGN = ['m_def1', 'm_def2', 'm_op1', 'm_op2'];
function profNew() { return profFill({ v: 1, name: 'Commandant', created: Date.now(), xp: 0, played: 0, won: 0, time: 0, kills: 0, lost: 0, saved: 0, missions: {}, medals: {} }); }
// Champs ajoutés après la 0.22.0 : un profil plus ancien les reçoit à la lecture, rien n'est perdu.
function profFill(p) { if (typeof p.cp !== 'number') p.cp = 0; if (!Array.isArray(p.roster)) p.roster = []; if (!Array.isArray(p.recall)) p.recall = []; if (typeof p.fallen !== 'number') p.fallen = 0; if (typeof p.vetN !== 'number') p.vetN = 0; if (typeof p.cpSpent !== 'number') p.cpSpent = 0; if (!p.daily || typeof p.daily !== 'object') p.daily = { last: '', streak: 0, best: 0, wins: 0 }; if (!campValid(p.camp)) p.camp = campNew(); if (typeof p.campDone !== 'number') p.campDone = 0; if (typeof p.campBest !== 'number') p.campBest = 0; return p; }
function profValid(p) { return !!p && p.v === 1 && typeof p.xp === 'number' && typeof p.missions === 'object' && typeof p.medals === 'object'; }
function profRank(xp) { let i = 0; while (i + 1 < PROF_RANKS.length && xp >= PROF_RANKS[i + 1][0]) i++; const next = PROF_RANKS[i + 1] || null; return { i, name: PROF_RANKS[i][1], next: next ? next[1] : null, need: next ? next[0] : 0, from: PROF_RANKS[i][0] }; }
// Étoiles d'une mission gagnée : 1 victoire ; 2 avec tous les objectifs bonus, ou à défaut des pertes d'au plus la moitié de la force de départ ;
// 3 avec en plus des pertes d'au plus un quart (30 % si la mission a un objectif bonus).
function profStars(r) {
  if (!r.won || !r.mission) return 0; const k = r.lost / Math.max(1, r.start);
  if (r.hasBonus) return !r.bonusAll ? 1 : k <= 0.3 ? 3 : 2;
  return k <= 0.25 ? 3 : k <= 0.5 ? 2 : 1;
}
// Résultat d'une partie vu du joueur. null si elle ne compte pas : spectateur, triche, camp du joueur confié à l'IA, essais automatiques.
function profResult() {
  if (!G.over || G.observer || (G.cheat && G.cheat.used) || !G.teams.length || G.teams[G.view].ai || (typeof Main !== 'undefined' && Main.testing)) return null;
  const T = G.teams[G.view], S = G.mission, M = S && MISSIONS[S.id], bonus = M ? M.obj.filter(o => o.bonus) : [];
  return { mode: G.mode, mission: S ? S.id : null, won: G.over.winner === G.view, time: Math.round(G.over.time), lost: T.lost || 0, start: G.start0 || 1, kills: T.kills || 0, saved: T.saved || 0, hasBonus: bonus.length > 0, bonusAll: bonus.length > 0 && bonus.every(o => S.done[o.id]), relief: !!World.relief, vets: vetReport(), daily: G.daily ? G.daily.date : null, mods: (G.mods || []).slice(), camp: G.camp ? { step: G.camp.step } : null };
}
// Inscrit un résultat au profil. Renvoie ce qui a changé, pour l'écran de fin.
function profApply(P, r) {
  const out = { stars: 0, best: false, medals: [], xp: 10, rank0: profRank(P.xp).name, rank: '' }, give = id => { if (!P.medals[id]) { P.medals[id] = Date.now(); out.medals.push(id); } };
  P.played++; P.time += r.time; P.kills += r.kills; P.lost += r.lost; P.saved += r.saved;
  if (r.mission) { const m = P.missions[r.mission] || (P.missions[r.mission] = { played: 0, won: 0, stars: 0, best: 0 }); m.played++;
    if (r.won) { m.won++; out.stars = profStars(r); if (!m.best || r.time < m.best) m.best = r.time; if (out.stars > m.stars) { out.newStars = out.stars - m.stars; out.xp += out.newStars * 50; m.stars = out.stars; out.best = true; } } }
  if (r.won) { P.won++; out.xp += 100; give('premiere'); if (P.won >= 10) give('dix');
    if (r.lost <= r.start * 0.1) give('econome'); if (r.relief) give('collines');
    if (r.mission && r.mission.startsWith('m_ev_')) give(r.mission.slice(2));
    if (out.stars === 3) give('trois');
    if (PROF_CAMPAIGN.every(k => P.missions[k] && P.missions[k].won)) give('campagne'); if (PROF_CAMPAIGN.every(k => P.missions[k] && P.missions[k].stars === 3)) give('parfait'); }
  if (r.saved >= 5) give('sauveteur');
  // campagne : report des pertes et du corps, étape suivante
  if (r.camp) { out.camp = campAfter(P.camp, { step: r.camp.step, won: r.won, stars: out.stars, lost: r.lost, ranked: r.vets ? r.vets.ranked || [] : [] }); if (out.camp && out.camp.done) { P.campDone++; P.campBest = Math.max(P.campBest, campScore(P.camp)); give('campagne_suivie'); } }
  // défi du jour : une victoire par date compte, la série tient si l'on a gagné celui de la veille
  if (r.daily && r.won && P.daily.last !== r.daily) { const D = P.daily; D.streak = D.last === dailyPrev(r.daily) ? D.streak + 1 : 1; D.last = r.daily; D.wins++; D.best = Math.max(D.best, D.streak); out.daily = { streak: D.streak, cp: 30 + Math.min(25, 5 * (D.streak - 1)) }; give('defi'); if (D.streak >= 3) give('serie3'); if (D.wins >= 7) give('defi7'); }
  // WT.12 — points de commandement : gagnés en jouant, jamais achetés
  out.cp = VET.cpGame + (r.won ? VET.cpWin : 0) + VET.cpStar * (out.newStars || 0) + out.medals.length * VET.cpMedal + (out.daily ? out.daily.cp : 0) + (out.camp && out.camp.done ? CAMP.cpDone : 0); P.cp += out.cp;
  out.vet = r.vets ? vetAfter(P, r.vets) : null;
  P.xp += out.xp; out.rank = profRank(P.xp).name; return out;
}
// ---------------------------------------------------------------------------------------------------------------
// WT.11 — vétérans persistants. Un soldat ou un véhicule qui finit une partie avec un grade entre au registre (douze places).
// Avant une partie, on peut en rappeler : chacun remplace une unité de départ du même type, il ne s'ajoute pas à la force.
// Un vétéran tué en mission quitte le registre pour de bon.
// WT.12 — le rappel coûte des points de commandement, gagnés uniquement en jouant.
const VET = { max: 12, newPerGame: 3, cost: [0, 15, 30, 50], cpGame: 5, cpWin: 20, cpStar: 15, cpMedal: 10,
  names: ['Marchand', 'Leroy', 'Garnier', 'Faure', 'Rousseau', 'Blanchard', 'Guerin', 'Muller', 'Henry', 'Roussel', 'Nicolas', 'Perrin', 'Morin', 'Mathieu', 'Clement', 'Gauthier', 'Dumont', 'Lopez', 'Fontaine', 'Chevalier', 'Robin', 'Masson', 'Sanchez', 'Gerard', 'Nguyen', 'Boyer', 'Denis', 'Lemaire', 'Duval', 'Joly', 'Gautier', 'Roger', 'Roche', 'Roy', 'Noel', 'Meyer', 'Lucas', 'Meunier', 'Jean', 'Perez'] };
function vetCost(v) { return VET.cost[clamp(v.rank, 0, 3)]; }
function vetRank(xp) { return xp >= 14 ? 3 : xp >= 7 ? 2 : xp >= 3 ? 1 : 0; }
// Rappel : pour chaque vétéran demandé, une unité de départ du même type prend son nom, son grade et son expérience. Renvoie ceux qui sont déployés et le coût.
function vetDeploy(P, units) {
  const out = { ids: [], cost: 0, missing: [], poor: [] }, used = new Set();
  for (const id of P.recall.slice()) { const v = P.roster.find(x => x.id === id); if (!v) continue; const c = vetCost(v);
    if (P.cp - out.cost < c) { out.poor.push(v); continue; }
    const u = units.find(x => !x.dead && x.type === v.type && !x.vetId && !used.has(x)); if (!u) { out.missing.push(v); continue; }
    used.add(u); u.vetId = v.id; u.vname = v.name; u.xp = Math.max(u.xp || 0, v.xp); u.rank = Math.max(u.rank || 0, v.rank); out.ids.push(v.id); out.cost += c; }
  P.cp -= out.cost; P.cpSpent += out.cost; return out;
}
// État des vétérans à la fin de la partie, vu du jeu
function vetReport() {
  const mine = G.units.filter(u => !u.dead && u.team === G.view && (u.kind === 'inf' || u.kind === 'veh') && !u.abandoned && u.type !== 'crewman' && !u.def.kamikaze);
  return { deployed: (G.vets || []).slice(), lost: (G.vetLost || []).slice(), alive: mine.filter(u => u.vetId).map(u => ({ id: u.vetId, xp: u.xp || 0, rank: u.rank || 0 })), ranked: mine.filter(u => (u.rank || 0) >= 1).map(u => ({ type: u.type, xp: u.xp || 0, rank: u.rank || 0 })), fresh: mine.filter(u => !u.vetId && (u.rank || 0) >= 1).map(u => ({ type: u.type, xp: u.xp || 0, rank: u.rank || 0 })) };
}
// Après la partie : les tombés quittent le registre, les survivants gardent leur expérience, jusqu'à trois nouveaux gradés entrent.
function vetAfter(P, r) {
  const out = { fallen: [], promoted: [], joined: [] };
  for (const id of r.lost) { const i = P.roster.findIndex(v => v.id === id); if (i >= 0) { out.fallen.push(P.roster[i]); P.roster.splice(i, 1); P.fallen++; } P.recall = P.recall.filter(x => x !== id); }
  for (const a of r.alive) { const v = P.roster.find(x => x.id === a.id); if (!v) continue; v.games++; if (a.rank > v.rank) out.promoted.push(v); v.xp = Math.max(v.xp, a.xp); v.rank = Math.max(v.rank, a.rank); }
  for (const f of r.fresh.slice().sort((a, b) => b.xp - a.xp).slice(0, VET.newPerGame)) {
    if (P.roster.length >= VET.max) { const w = P.roster.filter(v => !P.recall.includes(v.id)).sort((a, b) => a.xp - b.xp)[0]; if (!w || w.xp >= f.xp) continue; P.roster.splice(P.roster.indexOf(w), 1); }   // registre plein : le moins expérimenté des non-rappelés cède sa place
    const v = { id: ++P.vetN, type: f.type, name: VET.names[Math.floor(Math.random() * VET.names.length)], rank: f.rank, xp: f.xp, games: 1 }; P.roster.push(v); out.joined.push(v); }
  return out;
}
function vetLabel(v) { const d = UNITS[v.type]; return (RANKS[v.rank] ? RANKS[v.rank] + ' ' : '') + profEsc(v.name) + ' · ' + (d ? d.name : v.type); }
function profStarText(n) { return '★'.repeat(n) + '☆'.repeat(3 - n); }
function profTotalStars(P) { let n = 0; for (const k in P.missions) n += P.missions[k].stars || 0; return n; }
const Prof = { data: null,
  load() { try { const p = JSON.parse(localStorage.getItem(PROF_KEY) || 'null'); this.data = profValid(p) ? profFill(p) : profNew(); } catch (e) { this.data = profNew(); } return this.data; },
  save() { try { localStorage.setItem(PROF_KEY, JSON.stringify(this.data)); return true; } catch (e) { return false; } },
  record() { if (!G.over || G.over.prof) return G.over ? G.over.prof || null : null; const r = profResult(); if (!r) { G.over.prof = { skip: true }; return G.over.prof; } const o = profApply(this.data || this.load(), r); o.saved = this.save(); G.over.prof = o; return o; },
  export() { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(this.data, null, 1)], { type: 'application/json' })); a.download = 'warlike-profil.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); },
  import(text) { try { const p = JSON.parse(text); if (!profValid(p)) return false; p.name = String(p.name || 'Commandant').slice(0, 24); this.data = profFill(p); this.save(); return true; } catch (e) { return false; } },
  reset() { this.data = profNew(); this.save(); } };
// Force de départ du joueur, relevée au premier pas de simulation (après le déploiement s'il y en a un)
function profTick() {
  if (G.camp && !G.camp.applied && G.teams.length && !G.deploy) { G.camp.applied = true; if (G.time < 3 && !(typeof Main !== 'undefined' && Main.testing)) { const P = Prof.data || Prof.load(), d = campDeploy(P.camp, G.units.filter(u => u.team === G.view)); G.camp.ranked = d.ranked; G.camp.removed = d.removed; if (d.ranked || d.removed) say('Campagne : ' + d.ranked + ' gradé' + (d.ranked > 1 ? 's' : '') + ' du corps' + (d.removed ? ', ' + d.removed + ' fusilier' + (d.removed > 1 ? 's manquent' : ' manque') + ' à l’appel' : ''), d.removed ? 'bad' : 'good'); } }
  if (G.start0 == null && G.teams.length && !G.deploy) G.start0 = G.units.filter(u => !u.dead && u.team === G.view && u.kind !== 'struct').length;
  if (G.vets == null && G.teams.length && !G.deploy) { G.vets = [];
    if (G.time < 3 && !G.observer && !G.teams[G.view].ai && !(typeof Main !== 'undefined' && Main.testing) && !(G.cheat && G.cheat.used)) { const P = Prof.data || Prof.load(); if (P.recall.length) { const d = vetDeploy(P, G.units.filter(u => u.team === G.view)); G.vets = d.ids; Prof.save();
      if (d.ids.length) say(d.ids.length + ' vétéran' + (d.ids.length > 1 ? 's rappelés' : ' rappelé') + ' (' + d.cost + ' points de commandement)', 'good'); if (d.missing.length) say(d.missing.length + ' vétéran' + (d.missing.length > 1 ? 's' : '') + ' sans unité de son type dans cette force : non rappelé, rien n’est débité', ''); if (d.poor.length) say('Points de commandement insuffisants pour ' + d.poor.length + ' vétéran' + (d.poor.length > 1 ? 's' : ''), 'bad'); } } }
}
// --- affichage ---
function profLine() { const P = Prof.data || Prof.load(), r = profRank(P.xp); return '<b>' + r.name + ' ' + profEsc(P.name) + '</b> · ' + P.won + ' victoire' + (P.won > 1 ? 's' : '') + ' · ' + profTotalStars(P) + ' ★ · ' + Object.keys(P.medals).length + ' médaille' + (Object.keys(P.medals).length > 1 ? 's' : '') + ' · ' + P.cp + ' pts de cmdt' + (P.recall.length ? ' · ' + P.recall.length + ' vétéran' + (P.recall.length > 1 ? 's rappelés' : ' rappelé') : ''); }
function profEsc(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
function profEndHtml(o) {
  if (!o) return ''; if (o.skip) return 'Partie non inscrite au profil (spectateur, triche ou essai).';
  let h = ''; if (o.stars) h += '<span class="pstars">' + profStarText(o.stars) + '</span> ' + (o.best ? 'nouveau record · ' : '');
  h += '+' + o.xp + ' points de carrière' + (o.rank !== o.rank0 ? ' · <b>promu ' + o.rank + '</b>' : '');
  if (o.cp) h += ' · +' + o.cp + ' points de commandement'; if (o.daily) h += '<br>Défi du jour gagné · série de ' + o.daily.streak + ' jour' + (o.daily.streak > 1 ? 's' : '') + ' (+' + o.daily.cp + ' points de commandement compris)';
  if (o.vet) { const v = o.vet, a = []; if (v.joined.length) a.push('entre' + (v.joined.length > 1 ? 'nt' : '') + ' au registre : ' + v.joined.map(vetLabel).join(', ')); if (v.promoted.length) a.push('promu' + (v.promoted.length > 1 ? 's' : '') + ' : ' + v.promoted.map(vetLabel).join(', ')); if (v.fallen.length) a.push('tombé' + (v.fallen.length > 1 ? 's' : '') + ' au combat : ' + v.fallen.map(vetLabel).join(', ')); if (a.length) h += '<br>Vétérans — ' + a.join(' ; '); }
  if (o.camp) h += campEndHtml(o.camp);
  if (o.medals.length) h += '<br>Médaille' + (o.medals.length > 1 ? 's' : '') + ' : ' + o.medals.map(id => '<b>' + PROF_MEDALS[id][0] + '</b>').join(', ');
  if (o.saved === false) h += '<br>Profil non enregistré : mémoire du navigateur pleine ou refusée.'; return h;
}
function profPanelHtml() {
  const P = Prof.data || Prof.load(), r = profRank(P.xp), pct = r.next ? Math.round(100 * (P.xp - r.from) / (r.need - r.from)) : 100, min = Math.round(P.time / 60);
  let h = '<h2>Profil militaire</h2><div class="prow"><label>Nom <input id="prof-name" maxlength="24" value="' + profEsc(P.name) + '"></label></div>';
  h += '<div class="prow"><b>' + r.name + '</b> · ' + P.xp + ' points de carrière' + (r.next ? ' · ' + r.next + ' à ' + r.need : '') + '<div class="pbar"><i style="width:' + pct + '%"></i></div></div>';
  h += '<div class="prow">' + P.played + ' partie' + (P.played > 1 ? 's' : '') + ' · ' + P.won + ' gagnée' + (P.won > 1 ? 's' : '') + ' · ' + (min >= 60 ? Math.floor(min / 60) + ' h ' + (min % 60) + ' min' : min + ' min') + ' de jeu · ' + P.kills + ' ennemi' + (P.kills > 1 ? 's' : '') + ' neutralisé' + (P.kills > 1 ? 's' : '') + ' · ' + P.lost + ' perte' + (P.lost > 1 ? 's' : '') + ' · ' + P.saved + ' blessé' + (P.saved > 1 ? 's' : '') + ' sauvé' + (P.saved > 1 ? 's' : '') + '</div>';
  h += '<div class="prow">Défi du jour : ' + P.daily.wins + ' gagné' + (P.daily.wins > 1 ? 's' : '') + ' · série en cours ' + (P.daily.last === dailyDate() || P.daily.last === dailyPrev(dailyDate()) ? P.daily.streak : 0) + ' · meilleure série ' + P.daily.best + (P.daily.last === dailyDate() ? ' · celui d’aujourd’hui est gagné' : '') + '</div>';
  h += '<div class="prow">Campagne : ' + (P.camp.done ? 'terminée' : 'étape ' + (P.camp.step + 1) + ' sur ' + CAMP.steps.length + ', réserve ' + P.camp.reserve) + ' · ' + P.campDone + ' menée' + (P.campDone > 1 ? 's' : '') + ' à terme' + (P.campBest ? ' · meilleur score ' + P.campBest : '') + ' <button data-pa="campreset">Recommencer la campagne</button></div>';
  h += '<h3>Missions</h3><table class="ptab">' + Object.keys(MISSIONS).map(k => { const m = P.missions[k], M = MISSIONS[k]; return '<tr><td>' + (M.event ? M.event + ' · ' : '') + M.name + '</td><td class="pstars">' + profStarText(m ? m.stars : 0) + '</td><td>' + (m && m.best ? Math.floor(m.best / 60) + ' min ' + (m.best % 60) + ' s' : '—') + '</td><td>' + (m ? m.won + '/' + m.played : '0/0') + '</td></tr>'; }).join('') + '</table>';
  h += '<p class="phint">★ mission gagnée · ★★ avec tous les objectifs bonus, ou à défaut des pertes d’au plus la moitié de la force de départ · ★★★ avec en plus des pertes d’au plus un quart (30 % si la mission a un objectif bonus).</p>';
  { const tot = P.recall.reduce((n, id) => { const v = P.roster.find(x => x.id === id); return n + (v ? vetCost(v) : 0); }, 0);
    h += '<h3>Vétérans (' + P.roster.length + '/' + VET.max + ')</h3><div class="prow"><b>' + P.cp + '</b> points de commandement · rappel prévu : ' + tot + (P.fallen ? ' · ' + P.fallen + ' tombé' + (P.fallen > 1 ? 's' : '') + ' au combat' : '') + '</div>';
    h += P.roster.length ? '<table class="ptab">' + P.roster.slice().sort((a, b) => b.xp - a.xp).map(v => { const on = P.recall.includes(v.id); return '<tr><td>' + vetLabel(v) + '</td><td>' + v.games + ' partie' + (v.games > 1 ? 's' : '') + '</td><td>' + vetCost(v) + ' pts</td><td><button data-pa="recall" data-id="' + v.id + '" class="' + (on ? 'on' : '') + '">' + (on ? 'Rappelé ✓' : 'Rappeler') + '</button> <button data-pa="dismiss" data-id="' + v.id + '" title="Retirer du registre">✕</button></td></tr>'; }).join('') + '</table>' : '<p class="phint">Aucun vétéran pour l’instant.</p>';
    h += '<p class="phint">Une unité qui finit une partie avec un grade (aguerri, vétéran, élite) entre au registre, trois au plus par partie. Un vétéran rappelé remplace une unité de départ du même type : il ne s’ajoute pas à votre force. S’il est tué, il quitte le registre. Le rappel est débité au début de la partie ; les points de commandement se gagnent en jouant (' + VET.cpGame + ' par partie, ' + VET.cpWin + ' par victoire, ' + VET.cpStar + ' par étoile nouvelle, ' + VET.cpMedal + ' par médaille) et ne s’achètent pas.</p>'; }
  h += '<h3>Médailles</h3><div class="pmed">' + Object.keys(PROF_MEDALS).map(id => '<div class="' + (P.medals[id] ? 'on' : '') + '"><b>' + PROF_MEDALS[id][0] + '</b><span>' + PROF_MEDALS[id][1] + '</span></div>').join('') + '</div>';
  h += '<p class="phint">Le profil est gardé dans ce navigateur. Exportez-le pour le reprendre sur un autre appareil. Les parties en spectateur, avec triche ou jouées par l’IA ne comptent pas. Le profil ne change rien au jeu lui-même.</p>';
  h += '<div class="pact"><button data-pa="export">Exporter</button><button data-pa="import">Importer</button><button data-pa="reset">Réinitialiser</button><button data-pa="close" class="big">Fermer</button></div><input id="prof-file" type="file" accept="application/json,.json" style="display:none">';
  return h;
}
// Ligne de profil et étoiles des missions sur l'écran d'accueil
function profRefresh() {
  const P = Prof.data || Prof.load(), el = document.getElementById('prof-line'); if (!el) return;
  el.innerHTML = profLine() + '<button id="b-prof">Profil</button>'; document.getElementById('b-prof').onclick = profOpen;
  if (typeof MODE_NOTES !== 'undefined') { MODE_NOTES.campaign = campText(P.camp); if (typeof Main !== 'undefined' && Main.mode === 'campaign') { const n = document.getElementById('mode-note'); if (n) n.textContent = MODE_NOTES.campaign; } }
  for (const b of document.querySelectorAll('[data-mode^="m_"]')) { const m = P.missions[b.dataset.mode]; let sp = b.querySelector('.mstars'); if (!sp) { sp = document.createElement('span'); sp.className = 'mstars'; b.appendChild(sp); } sp.textContent = m && m.stars ? '★'.repeat(m.stars) : ''; }
}
function profOpen() {
  const box = document.getElementById('prof'), card = document.getElementById('prof-card'); card.innerHTML = profPanelHtml(); box.classList.remove('hidden');
  const nm = document.getElementById('prof-name'); nm.onchange = () => { Prof.data.name = nm.value.trim().slice(0, 24) || 'Commandant'; Prof.save(); profRefresh(); };
  const file = document.getElementById('prof-file'); file.onchange = e => { const f = e.target.files[0]; if (!f) return; const rd = new FileReader(); rd.onload = () => { const ok = Prof.import(String(rd.result)); alert(ok ? 'Profil importé.' : 'Fichier refusé : ce n’est pas un profil WarLike Tactical.'); if (ok) { profRefresh(); profOpen(); } }; rd.readAsText(f); };
  card.onclick = e => { const b = e.target.closest('[data-pa]'); if (!b) return; const a = b.dataset.pa;
    if (a === 'close') { nm.onchange(); box.classList.add('hidden'); }
    else if (a === 'recall') { const id = +b.dataset.id, P = Prof.data, i = P.recall.indexOf(id); if (i >= 0) P.recall.splice(i, 1); else { const v = P.roster.find(x => x.id === id), tot = P.recall.reduce((n, k) => { const w = P.roster.find(x => x.id === k); return n + (w ? vetCost(w) : 0); }, 0); if (v && tot + vetCost(v) <= P.cp) P.recall.push(id); else alert('Points de commandement insuffisants.'); } Prof.save(); profRefresh(); profOpen(); }
    else if (a === 'dismiss') { const id = +b.dataset.id, P = Prof.data, v = P.roster.find(x => x.id === id); if (v && confirm('Retirer ' + v.name + ' du registre ?')) { P.roster.splice(P.roster.indexOf(v), 1); P.recall = P.recall.filter(x => x !== id); Prof.save(); profRefresh(); profOpen(); } }
    else if (a === 'campreset' && confirm('Recommencer la campagne à la première mission ? Le reste du profil n’est pas touché.')) { Prof.data.camp = campNew(); Prof.save(); profRefresh(); profOpen(); }
    else if (a === 'export') Prof.export();
    else if (a === 'import') file.click();
    else if (a === 'reset' && confirm('Effacer tout le profil : étoiles, médailles et grade ? Les sauvegardes de partie ne sont pas touchées.')) { Prof.reset(); profRefresh(); profOpen(); } };
}
