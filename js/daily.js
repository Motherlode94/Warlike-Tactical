'use strict';
// WT.14 — rejouabilité : modificateurs de partie et défi du jour.
// Le défi du jour est tiré de la date : même carte, même mode et mêmes modificateurs pour tous les joueurs ce jour-là, sans aucun serveur.
// Les modificateurs changent les conditions de la partie (météo, moyens, délai) ; aucun ne touche aux règles du combat.
const MODS = {
  brume:    { n: 'Brume épaisse', d: 'brouillard dense, on se voit de moins loin', grp: 'wx', opt: o => { o.weather = 'mist'; o.wxK = 1.6; } },
  boue:     { n: 'Dégel', d: 'pluie et boue, tout avance moins vite', grp: 'wx', opt: o => { o.weather = 'rain'; o.theme = 'mud'; } },
  nuit:     { n: 'Nuit', d: 'combat de nuit', grp: 'night', opt: o => { o.night = 'night'; } },
  collines: { n: 'Collines', d: 'carte à relief', grp: 'map', opt: o => { o.relief = true; } },
  renfort:  { n: 'Ennemi bien ravitaillé', d: 'revenus adverses + 30 %', after: () => { for (const T of G.teams) if (T.id !== G.view) T.mult *= 1.3; } },
  penurie:  { n: 'Caisses vides', d: 'vous partez avec la moitié du ravitaillement', after: () => { const T = G.teams[G.view]; T.supply = Math.round(T.supply * 0.5); } },
  aguerris: { n: 'Ennemi aguerri', d: 'l’infanterie adverse de départ a déjà un grade', after: () => { for (const u of G.units) if (u.team !== G.view && u.kind === 'inf') { u.rank = Math.max(u.rank || 0, 1); u.xp = Math.max(u.xp || 0, 3); } } },
  chrono:   { n: 'Contre la montre', d: 'douze minutes, puis le plus de points tenus l’emporte', after: () => { if (!G.limit || G.limit > 720) G.limit = 720; } },
};
const MODS_MODES = ['classic', 'quick', 'skirmish'];
function modsClean(ids) { const out = [], grp = {}; for (const id of ids || []) { const m = MODS[id]; if (!m || out.includes(id) || (m.grp && grp[m.grp])) continue; if (m.grp) grp[m.grp] = 1; out.push(id); } return out; }
// Avant la création de la partie : les modificateurs qui changent la carte ou la météo
function modsOpts(opts, ids) { ids = modsClean(ids); if (!MODS_MODES.includes(opts.mode || 'classic')) ids = []; for (const id of ids) if (MODS[id].opt) MODS[id].opt(opts); opts.mods = ids; return opts; }
// Après la création : ceux qui changent les moyens ou le délai
function modsAfter(ids) { G.mods = modsClean(ids); for (const id of G.mods) if (MODS[id].after) MODS[id].after(); }
function modsText(ids) { return modsClean(ids).map(id => MODS[id].n + ' (' + MODS[id].d + ')').join(' ; '); }
function dailyDate(d) { d = d || new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function dailyHash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
// Le défi d'une date : graine, mode et deux modificateurs compatibles
function dailySpec(date) {
  const R = mulberry32(dailyHash('warlike:' + date)), seed = 1 + Math.floor(R() * 999983), mode = R() < 0.3 ? 'quick' : 'classic', keys = Object.keys(MODS), pick = [];
  for (let k = 0; k < 40 && modsClean(pick).length < 2; k++) { pick.push(keys[Math.floor(R() * keys.length)]); const c = modsClean(pick); pick.length = 0; pick.push(...c); }
  if (mode === 'quick') { const i = pick.indexOf('chrono'); if (i >= 0) pick.splice(i, 1, pick.includes('renfort') ? 'aguerris' : 'renfort'); }   // le combat rapide est déjà minuté
  return { date, seed, mode, mods: modsClean(pick) };
}
function dailyText(sp) { return 'Défi du ' + sp.date.split('-').reverse().join('/') + ' — ' + (sp.mode === 'quick' ? 'combat rapide' : 'bataille classique') + ', difficulté Vétéran. ' + modsText(sp.mods) + '. Le même pour tous les joueurs aujourd’hui.'; }
function dailyPrev(date) { const [y, m, d] = date.split('-').map(Number), t = new Date(y, m - 1, d - 1); return dailyDate(t); }
