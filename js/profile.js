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
  ev_noel: ['Convoi de Noël', 'Gagner la mission de Noël'],
  ev_an: ['Minuit moins une', 'Gagner la mission du Nouvel An'],
  ev_printemps: ['Dégel', 'Gagner la mission de printemps'],
  ev_ete: ['Rose des sables', 'Gagner la mission d’été'],
  ev_halloween: ['Nuit sans lune', 'Gagner la mission d’Halloween'],
  ev_anniv: ['Première ligne', 'Gagner la mission d’anniversaire'],
};
const PROF_CAMPAIGN = ['m_def1', 'm_def2', 'm_op1', 'm_op2'];
function profNew() { return { v: 1, name: 'Commandant', created: Date.now(), xp: 0, played: 0, won: 0, time: 0, kills: 0, lost: 0, saved: 0, missions: {}, medals: {} }; }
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
  return { mode: G.mode, mission: S ? S.id : null, won: G.over.winner === G.view, time: Math.round(G.over.time), lost: T.lost || 0, start: G.start0 || 1, kills: T.kills || 0, saved: T.saved || 0, hasBonus: bonus.length > 0, bonusAll: bonus.length > 0 && bonus.every(o => S.done[o.id]), relief: !!World.relief };
}
// Inscrit un résultat au profil. Renvoie ce qui a changé, pour l'écran de fin.
function profApply(P, r) {
  const out = { stars: 0, best: false, medals: [], xp: 10, rank0: profRank(P.xp).name, rank: '' }, give = id => { if (!P.medals[id]) { P.medals[id] = Date.now(); out.medals.push(id); } };
  P.played++; P.time += r.time; P.kills += r.kills; P.lost += r.lost; P.saved += r.saved;
  if (r.mission) { const m = P.missions[r.mission] || (P.missions[r.mission] = { played: 0, won: 0, stars: 0, best: 0 }); m.played++;
    if (r.won) { m.won++; out.stars = profStars(r); if (!m.best || r.time < m.best) m.best = r.time; if (out.stars > m.stars) { out.xp += (out.stars - m.stars) * 50; m.stars = out.stars; out.best = true; } } }
  if (r.won) { P.won++; out.xp += 100; give('premiere'); if (P.won >= 10) give('dix');
    if (r.lost <= r.start * 0.1) give('econome'); if (r.relief) give('collines');
    if (r.mission && r.mission.startsWith('m_ev_')) give(r.mission.slice(2));
    if (out.stars === 3) give('trois');
    if (PROF_CAMPAIGN.every(k => P.missions[k] && P.missions[k].won)) give('campagne'); if (PROF_CAMPAIGN.every(k => P.missions[k] && P.missions[k].stars === 3)) give('parfait'); }
  if (r.saved >= 5) give('sauveteur');
  P.xp += out.xp; out.rank = profRank(P.xp).name; return out;
}
function profStarText(n) { return '★'.repeat(n) + '☆'.repeat(3 - n); }
function profTotalStars(P) { let n = 0; for (const k in P.missions) n += P.missions[k].stars || 0; return n; }
const Prof = { data: null,
  load() { try { const p = JSON.parse(localStorage.getItem(PROF_KEY) || 'null'); this.data = profValid(p) ? p : profNew(); } catch (e) { this.data = profNew(); } return this.data; },
  save() { try { localStorage.setItem(PROF_KEY, JSON.stringify(this.data)); return true; } catch (e) { return false; } },
  record() { if (!G.over || G.over.prof) return G.over ? G.over.prof || null : null; const r = profResult(); if (!r) { G.over.prof = { skip: true }; return G.over.prof; } const o = profApply(this.data || this.load(), r); o.saved = this.save(); G.over.prof = o; return o; },
  export() { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(this.data, null, 1)], { type: 'application/json' })); a.download = 'warlike-profil.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); },
  import(text) { try { const p = JSON.parse(text); if (!profValid(p)) return false; p.name = String(p.name || 'Commandant').slice(0, 24); this.data = p; this.save(); return true; } catch (e) { return false; } },
  reset() { this.data = profNew(); this.save(); } };
// Force de départ du joueur, relevée au premier pas de simulation (après le déploiement s'il y en a un)
function profTick() { if (G.start0 == null && G.teams.length && !G.deploy) G.start0 = G.units.filter(u => !u.dead && u.team === G.view && u.kind !== 'struct').length; }
// --- affichage ---
function profLine() { const P = Prof.data || Prof.load(), r = profRank(P.xp); return '<b>' + r.name + ' ' + profEsc(P.name) + '</b> · ' + P.won + ' victoire' + (P.won > 1 ? 's' : '') + ' · ' + profTotalStars(P) + ' ★ · ' + Object.keys(P.medals).length + ' médaille' + (Object.keys(P.medals).length > 1 ? 's' : ''); }
function profEsc(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
function profEndHtml(o) {
  if (!o) return ''; if (o.skip) return 'Partie non inscrite au profil (spectateur, triche ou essai).';
  let h = ''; if (o.stars) h += '<span class="pstars">' + profStarText(o.stars) + '</span> ' + (o.best ? 'nouveau record · ' : '');
  h += '+' + o.xp + ' points de carrière' + (o.rank !== o.rank0 ? ' · <b>promu ' + o.rank + '</b>' : '');
  if (o.medals.length) h += '<br>Médaille' + (o.medals.length > 1 ? 's' : '') + ' : ' + o.medals.map(id => '<b>' + PROF_MEDALS[id][0] + '</b>').join(', ');
  if (o.saved === false) h += '<br>Profil non enregistré : mémoire du navigateur pleine ou refusée.'; return h;
}
function profPanelHtml() {
  const P = Prof.data || Prof.load(), r = profRank(P.xp), pct = r.next ? Math.round(100 * (P.xp - r.from) / (r.need - r.from)) : 100, min = Math.round(P.time / 60);
  let h = '<h2>Profil militaire</h2><div class="prow"><label>Nom <input id="prof-name" maxlength="24" value="' + profEsc(P.name) + '"></label></div>';
  h += '<div class="prow"><b>' + r.name + '</b> · ' + P.xp + ' points de carrière' + (r.next ? ' · ' + r.next + ' à ' + r.need : '') + '<div class="pbar"><i style="width:' + pct + '%"></i></div></div>';
  h += '<div class="prow">' + P.played + ' partie' + (P.played > 1 ? 's' : '') + ' · ' + P.won + ' gagnée' + (P.won > 1 ? 's' : '') + ' · ' + (min >= 60 ? Math.floor(min / 60) + ' h ' + (min % 60) + ' min' : min + ' min') + ' de jeu · ' + P.kills + ' ennemi' + (P.kills > 1 ? 's' : '') + ' neutralisé' + (P.kills > 1 ? 's' : '') + ' · ' + P.lost + ' perte' + (P.lost > 1 ? 's' : '') + ' · ' + P.saved + ' blessé' + (P.saved > 1 ? 's' : '') + ' sauvé' + (P.saved > 1 ? 's' : '') + '</div>';
  h += '<h3>Missions</h3><table class="ptab">' + Object.keys(MISSIONS).map(k => { const m = P.missions[k], M = MISSIONS[k]; return '<tr><td>' + (M.event ? M.event + ' · ' : '') + M.name + '</td><td class="pstars">' + profStarText(m ? m.stars : 0) + '</td><td>' + (m && m.best ? Math.floor(m.best / 60) + ' min ' + (m.best % 60) + ' s' : '—') + '</td><td>' + (m ? m.won + '/' + m.played : '0/0') + '</td></tr>'; }).join('') + '</table>';
  h += '<p class="phint">★ mission gagnée · ★★ avec tous les objectifs bonus, ou à défaut des pertes d’au plus la moitié de la force de départ · ★★★ avec en plus des pertes d’au plus un quart (30 % si la mission a un objectif bonus).</p>';
  h += '<h3>Médailles</h3><div class="pmed">' + Object.keys(PROF_MEDALS).map(id => '<div class="' + (P.medals[id] ? 'on' : '') + '"><b>' + PROF_MEDALS[id][0] + '</b><span>' + PROF_MEDALS[id][1] + '</span></div>').join('') + '</div>';
  h += '<p class="phint">Le profil est gardé dans ce navigateur. Exportez-le pour le reprendre sur un autre appareil. Les parties en spectateur, avec triche ou jouées par l’IA ne comptent pas. Le profil ne change rien au jeu lui-même.</p>';
  h += '<div class="pact"><button data-pa="export">Exporter</button><button data-pa="import">Importer</button><button data-pa="reset">Réinitialiser</button><button data-pa="close" class="big">Fermer</button></div><input id="prof-file" type="file" accept="application/json,.json" style="display:none">';
  return h;
}
// Ligne de profil et étoiles des missions sur l'écran d'accueil
function profRefresh() {
  const P = Prof.data || Prof.load(), el = document.getElementById('prof-line'); if (!el) return;
  el.innerHTML = profLine() + '<button id="b-prof">Profil</button>'; document.getElementById('b-prof').onclick = profOpen;
  for (const b of document.querySelectorAll('[data-mode^="m_"]')) { const m = P.missions[b.dataset.mode]; let sp = b.querySelector('.mstars'); if (!sp) { sp = document.createElement('span'); sp.className = 'mstars'; b.appendChild(sp); } sp.textContent = m && m.stars ? '★'.repeat(m.stars) : ''; }
}
function profOpen() {
  const box = document.getElementById('prof'), card = document.getElementById('prof-card'); card.innerHTML = profPanelHtml(); box.classList.remove('hidden');
  const nm = document.getElementById('prof-name'); nm.onchange = () => { Prof.data.name = nm.value.trim().slice(0, 24) || 'Commandant'; Prof.save(); profRefresh(); };
  const file = document.getElementById('prof-file'); file.onchange = e => { const f = e.target.files[0]; if (!f) return; const rd = new FileReader(); rd.onload = () => { const ok = Prof.import(String(rd.result)); alert(ok ? 'Profil importé.' : 'Fichier refusé : ce n’est pas un profil WarLike Tactical.'); if (ok) { profRefresh(); profOpen(); } }; rd.readAsText(f); };
  card.onclick = e => { const b = e.target.closest('[data-pa]'); if (!b) return; const a = b.dataset.pa;
    if (a === 'close') { nm.onchange(); box.classList.add('hidden'); }
    else if (a === 'export') Prof.export();
    else if (a === 'import') file.click();
    else if (a === 'reset' && confirm('Effacer tout le profil : étoiles, médailles et grade ? Les sauvegardes de partie ne sont pas touchées.')) { Prof.reset(); profRefresh(); profOpen(); } };
}
