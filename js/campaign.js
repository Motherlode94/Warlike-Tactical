'use strict';
// WT.08 — campagne persistante. Les quatre missions s'enchaînent ; ce qui s'est passé dans l'une pèse sur la suivante :
//  - le corps : les unités qui finissent une mission avec un grade le gardent dans la mission suivante (même type d'unité) ;
//  - la réserve : chaque perte est remplacée sur la réserve ; quand elle est vide, il manque des fusiliers au départ de la mission suivante ;
//  - les étoiles d'une mission gagnée ramènent des hommes à la réserve ; un échec en coûte un et la mission se rejoue.
// L'état de la campagne vit dans le profil (ce navigateur). Rien ici ne change les règles du combat.
const CAMP = { steps: ['m_def1', 'm_def2', 'm_op1', 'm_op2'], reserve: 12, shortMax: 6, corpsMax: 16, cpDone: 60 };
function campNew() { return { step: 0, reserve: CAMP.reserve, short: 0, corps: [], stars: [], lost: 0, tries: 0, done: false }; }
function campValid(c) { return !!c && typeof c.step === 'number' && Array.isArray(c.corps) && typeof c.reserve === 'number'; }
function campMission(c) { return c && !c.done ? CAMP.steps[c.step] || null : null; }
// Au départ d'une mission de campagne : les gradés du corps retrouvent leur grade, et il manque autant de fusiliers que la réserve n'a pas pu en remplacer.
function campDeploy(c, units) {
  const out = { ranked: 0, removed: 0 }, used = new Set();
  for (const v of c.corps) { const u = units.find(x => !x.dead && x.type === v.type && !used.has(x) && (x.rank || 0) < v.rank); if (!u) continue; used.add(u); u.xp = Math.max(u.xp || 0, v.xp); u.rank = Math.max(u.rank || 0, v.rank); out.ranked++; }
  const all = units.filter(x => !x.dead && x.type === 'rifleman' && !x.evt), rif = all.filter(x => !x.vetId && !used.has(x)); let left = all.length; const keep = Math.ceil(all.length * 0.5);   // jamais plus de la moitié des fusiliers ; les gradés et les vétérans restent
  for (let k = 0; k < c.short && rif.length && left > keep; k++) { const u = rif.pop(); if (u.sq) leaveSquad(u); u.dead = true; out.removed++; left--; }
  return out;
}
// Après une mission de campagne. Le résultat r porte l'étape, la victoire, les étoiles, les pertes et la liste des gradés survivants.
function campAfter(c, r) {
  const out = { won: r.won, step: r.step, stars: r.stars, drawn: 0, short: 0, reserve: 0, done: false, next: null };
  if (r.step !== c.step || c.done) return null;
  if (!r.won) { c.tries++; c.reserve = Math.max(0, c.reserve - 1); out.reserve = c.reserve; out.next = campMission(c); return out; }
  c.stars[c.step] = r.stars; c.lost += r.lost; c.reserve += r.stars;
  out.drawn = Math.min(r.lost, c.reserve); c.reserve -= out.drawn; c.short = Math.min(CAMP.shortMax, r.lost - out.drawn); out.short = c.short; out.reserve = c.reserve;
  c.corps = r.ranked.slice().sort((a, b) => b.xp - a.xp).slice(0, CAMP.corpsMax).map(v => ({ type: v.type, xp: v.xp, rank: v.rank }));
  c.step++; if (c.step >= CAMP.steps.length) { c.done = true; out.done = true; } out.next = campMission(c); return out;
}
function campScore(c) { return c.stars.reduce((n, s) => n + (s || 0), 0) * 10 + c.reserve; }
function campText(c) {
  if (c.done) return 'Campagne terminée : ' + c.stars.map(s => '★'.repeat(s || 0)).join(' · ') + ', réserve finale ' + c.reserve + ', score ' + campScore(c) + '. « Démarrer » en commence une nouvelle.';
  const M = MISSIONS[campMission(c)];
  return 'Campagne — étape ' + (c.step + 1) + ' sur ' + CAMP.steps.length + ' : ' + M.name + '. Réserve ' + c.reserve + ' homme' + (c.reserve > 1 ? 's' : '') + (c.short ? ' ; il manquera ' + c.short + ' fusilier' + (c.short > 1 ? 's' : '') + ' au départ' : '') + (c.corps.length ? ' ; ' + c.corps.length + ' gradé' + (c.corps.length > 1 ? 's' : '') + ' du corps' : '') + (c.tries ? ' ; ' + c.tries + ' échec' + (c.tries > 1 ? 's' : '') : '') + '. ' + M.brief;
}
function campEndHtml(o) {
  if (!o) return ''; if (!o.won) return '<br>Campagne — mission à rejouer ; un homme quitte la réserve (reste ' + o.reserve + ').';
  let h = '<br>Campagne — étape ' + (o.step + 1) + ' franchie : ' + o.drawn + ' perte' + (o.drawn > 1 ? 's remplacées' : ' remplacée') + ' sur la réserve (reste ' + o.reserve + ')' + (o.short ? ', <b>' + o.short + ' fusilier' + (o.short > 1 ? 's manqueront' : ' manquera') + ' à la prochaine mission</b>' : '');
  h += o.done ? '. <b>Campagne terminée.</b>' : '. Suite : ' + MISSIONS[o.next].name + '.'; return h;
}
