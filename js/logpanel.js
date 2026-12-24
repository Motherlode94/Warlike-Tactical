'use strict';
// Tableau de bord logistique (WT.04c) : stocks, camions, unités en difficulté, priorités, historique.
// Une seule fenêtre, la même sur téléphone, tablette et PC ; elle ne s'ouvre que sur demande (bouton « Logis. » ou touche L).
const LogP = { open: false, truck: 0, t: 0, html: '', tab: 'needs' };
function logPanelToggle(v) { const el = document.getElementById('logp'); if (!el) return; LogP.open = v === undefined ? !LogP.open : !!v; if (LogP.open && typeof CmdP !== 'undefined' && CmdP.open) cmdPanelToggle(false); el.classList.toggle('hidden', !LogP.open || !!G.observer); LogP.t = 0; if (LogP.open) logPanelDraw(); }
function logPct(k) { return k < 0 ? '—' : Math.round(k * 100) + ' %'; }
function logBar(k, lbl) { if (k < 0) return '<span class="lb off">' + lbl + ' —</span>'; const c = k < 0.25 ? 'bad' : k < 0.5 ? 'mid' : 'ok'; return '<span class="lb ' + c + '" title="' + lbl + '"><i style="width:' + Math.round(clamp(k, 0, 1) * 100) + '%"></i><b>' + lbl + ' ' + Math.round(k * 100) + '</b></span>'; }
function logPanelDraw() {
  const el = document.getElementById('logp'); if (!el || !LogP.open) return; const S = logSummary(G.view), mm = t => Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0');
  if (LogP.truck && !S.trucks.some(t => t.u.id === LogP.truck)) LogP.truck = 0; const sel = S.trucks.find(t => t.u.id === LogP.truck);
  const selSq = (G.sel.find(u => !u.dead && u.team === G.view && u.kind === 'inf' && u.sq) || {}).sq || null;
  let h = '<h4>Logistique <span><button data-la="view" class="' + (UI.logView ? 'on' : '') + '">Filtre carte</button><button data-la="close">✕</button></span></h4>';
  h += '<div class="lsum"><div><b>' + S.supply + '</b> stock du QG</div><div><b>+' + S.pending + '</b> convoi dans ' + S.convoy + ' s</div><div><b>' + Math.round(S.stock) + '</b> en dépôt (' + S.depots + ')</div><div><b>' + S.free + ' / ' + S.trucks.length + '</b> camions libres</div><div><b>' + S.busy + '</b> en mission</div><div><b>' + S.reqs + '</b> demande' + (S.reqs > 1 ? 's' : '') + '</div><div class="' + (S.dry ? 'bad' : '') + '"><b>' + S.dry + '</b> immobilisé' + (S.dry > 1 ? 's' : '') + '</div><div class="' + (S.short ? 'bad' : '') + '"><b>' + S.short + '</b> en pénurie</div></div>';
  h += '<div class="lest">Besoins estimés : ' + S.needCargo + ' de cargaison (munitions ' + Math.round(S.missAmmo) + ', carburant ' + Math.round(S.missFuelCargo) + ') · à bord des camions : ' + Math.round(S.cargo) + ' (' + Math.round(S.cover * 100) + ' % des besoins)</div>';
  h += '<div class="lrow"><span>Priorité</span>' + Object.keys(LOG_PRIOS).map(k => '<button data-la="prio" data-k="' + k + '" class="' + (S.prio === k ? 'on' : '') + '">' + LOG_PRIOS[k] + '</button>').join('') + '</div>';
  h += '<div class="lrow"><span>Automatique</span><button data-la="auto-all" class="' + (S.autoOff ? '' : 'on') + '">' + (S.autoOff ? 'Coupé pour tous' : 'Activé') + '</button></div>';
  h += '<div class="ltabs">' + [['needs', 'Unités (' + S.needs.length + ')'], ['trucks', 'Camions (' + S.trucks.length + ')'], ['depots', 'Dépôts (' + S.depots + ')'], ['hist', 'Livraisons (' + S.hist.length + ')']].map(([k, l]) => '<button data-la="tab" data-k="' + k + '" class="' + (LogP.tab === k ? 'on' : '') + '">' + l + '</button>').join('') + '</div><div class="llist">';
  if (LogP.tab === 'trucks') {
    if (!S.trucks.length) h += '<p>Aucun camion de ravitaillement. Produisez-en un au QG.</p>';
    for (const t of S.trucks) { const id = t.u.id;
      h += '<div class="lt' + (id === LogP.truck ? ' sel' : '') + '" data-la="truck" data-id="' + id + '"><div class="ln"><b>Camion ' + id + '</b> ' + t.st + (t.dest ? ' → ' + t.dest + ' (' + t.why + ')' : '') + (t.sq ? ' · affecté à ' + t.sq.name : '') + '</div><div class="lbars">' + logBar(t.cargo, 'Cargaison') + logBar(t.fuel, 'Carburant') + '</div><div class="lact"><button data-la="goto" data-id="' + id + '">Voir</button><button data-la="t-auto" data-id="' + id + '" class="' + (t.auto ? 'on' : '') + '">Auto</button>' + (t.dest ? '<button data-la="t-cancel" data-id="' + id + '">Annuler</button>' : '') + (t.sq ? '<button data-la="t-free" data-id="' + id + '">Libérer</button>' : selSq ? '<button data-la="t-assign" data-id="' + id + '">Affecter à ' + selSq.name + '</button>' : '') + '</div></div>'; }
    h += '<p class="lhint">' + (sel ? 'Camion ' + sel.u.id + ' choisi : onglet Unités, bouton « Envoyer » pour lui donner ou changer sa destination.' : 'Touchez un camion pour le choisir, puis « Envoyer » dans l’onglet Unités. Pour l’affecter à une escouade, sélectionnez-la d’abord sur la carte.') + '</p>';
  } else if (LogP.tab === 'depots') {
    for (const d of S.depotList) h += '<div class="lu"><div class="ln"><b>' + d.name + '</b> · stock ' + Math.round(d.stock) + ' / ' + d.max + '</div><div class="lbars">' + logBar(d.stock / d.max, 'Stock') + '</div><div class="lact"><button data-la="goto" data-id="' + d.u.id + '">Voir</button></div></div>';
    const L = S.check.led; h += '<p class="lhint">Chaque convoi apporte ' + DEPOT.convoy + ' au QG. Entré ' + Math.round(L.in) + ' · chargé par les camions ' + Math.round(L.loaded) + ' · livré aux unités ' + Math.round(L.given) + ' · perdu ' + Math.round(L.lost + L.lostStock) + ' · écart comptable ' + Math.abs(Math.round(S.check.depots + S.check.camions)) + '</p>';
  } else if (LogP.tab === 'hist') {
    if (!S.hist.length) h += '<p>Aucune livraison pour l’instant.</p>';
    for (const r of S.hist) h += '<div class="lh"><i>' + mm(r.t) + '</i> ' + r.to + ' <span>' + r.why + (r.manual ? ' · demandée' : ' · automatique') + (r.ammo !== undefined ? ' · munitions ' + r.ammo + ', carburant ' + r.fuel : '') + '</span></div>';
  } else {
    if (!S.needs.length) h += '<p>Aucune unité à suivre.</p>';
    for (const g of S.needs) { const id = g.u.id, cls = g.dry || g.p >= 100 ? ' bad' : g.p ? ' mid' : '';
      h += '<div class="lu' + cls + '"><div class="ln"><b>' + g.name + '</b>' + (g.n > 1 ? ' ×' + g.n : '') + (g.dry ? ' · PANNE SÈCHE' : g.why ? ' · ' + g.why : '') + (g.truck ? ' · camion ' + g.truck.id + ' en route' : g.asked ? ' · demandé' : '') + '</div><div class="lbars">' + logBar(g.ammoK, 'Munitions') + logBar(g.fuel, 'Carburant') + '</div><div class="lact"><button data-la="goto" data-id="' + id + '">Voir</button>' + (g.asked ? '<button data-la="u-cancel" data-id="' + id + '" class="on">Annuler</button>' : '<button data-la="u-ask" data-id="' + id + '">Ravitailler</button>') + (sel ? '<button data-la="u-send" data-id="' + id + '">Envoyer camion ' + sel.u.id + '</button>' : '') + '</div></div>'; }
  }
  h += '</div>';
  if (h !== LogP.html) { const sc = el.querySelector('.llist'), y = sc ? sc.scrollTop : 0; LogP.html = h; el.innerHTML = h; const s2 = el.querySelector('.llist'); if (s2) s2.scrollTop = y; }
}
function logPanelAct(b) {
  const a = b.dataset.la, T = G.teams[G.view], u = b.dataset.id ? G.byId.get(+b.dataset.id) : null, grp = u ? (u.kind === 'inf' && u.sq ? u.sq.members.filter(m => !m.dead) : [u]) : [];
  if (a === 'close') return logPanelToggle(false);
  if (a === 'view') UI.logView = !UI.logView;
  else if (a === 'tab') LogP.tab = b.dataset.k;
  else if (a === 'prio') T.logPrio = b.dataset.k;
  else if (a === 'auto-all') { T.logAutoOff = !T.logAutoOff; if (T.logAutoOff) for (const t of G.units) if (!t.dead && t.team === G.view && t.def.supply && t.job && !t.job.manual) { logDrop(t, 0); t.path = null; t.want = null; t.order = null; } say('Ravitaillement automatique ' + (T.logAutoOff ? 'coupé pour tous les camions' : 'activé')); }
  else if (a === 'truck') LogP.truck = LogP.truck === +b.dataset.id ? 0 : +b.dataset.id;
  else if (!u || u.dead) return;
  else if (a === 'goto') { G.cam.x = u.x; G.cam.y = u.y; selectUnits(grp.filter(m => !m.down), false, true); if (window.innerWidth < 720) logPanelToggle(false); }
  else if (a === 't-auto') { u.logAuto = u.logAuto === false; if (u.logAuto === false && u.job && !u.job.manual) { logDrop(u, 0); u.path = null; u.want = null; u.order = null; } }
  else if (a === 't-cancel') { logDrop(u, 25); u.path = null; u.want = null; u.order = null; say('Mission annulée'); }
  else if (a === 't-free') { logAssign(u, null); say('Camion ' + u.id + ' rendu au service général'); }
  else if (a === 't-assign') { const sq = (G.sel.find(m => !m.dead && m.team === G.view && m.kind === 'inf' && m.sq) || {}).sq; if (sq) { logAssign(u, sq); say('Camion ' + u.id + ' affecté à l’escouade ' + sq.name, 'good'); } }
  else if (a === 'u-ask') { if (!G.units.some(t => !t.dead && t.team === G.view && t.def.supply)) say('Aucun camion de ravitaillement', 'bad'); else { const n = logRequest(G.view, grp); say(n ? 'Ravitaillement demandé' : 'Rien à livrer : réserves pleines', n ? 'good' : ''); } }
  else if (a === 'u-cancel') { logCancelRequest(G.view, grp); say('Demande annulée'); }
  else if (a === 'u-send') { const t = G.byId.get(LogP.truck); if (t && logSend(t, u)) say('Camion ' + t.id + ' envoyé vers ' + logName(t.job), 'good'); }
  LogP.t = 0; logPanelDraw();
}
// Alertes : une unité qui passe en pénurie est signalée une fois, pas plus d'un message toutes les huit secondes
function logAlerts() {
  if (G.observer || G.time < (UI.logAlertT || 0)) return; const seen = new Set();
  for (const u of G.units) { if (u.dead || u.team !== G.view) continue; const nd = logNeed(u); if (!nd || nd.p < 120) { if (!nd) u.logWarnT = 0; continue; } if (u.logWarnT && G.time - u.logWarnT < 120) continue;
    const sq = u.kind === 'inf' && u.sq ? u.sq : null; if (sq) { if (seen.has(sq) || sq.members.some(m => m.logWarnT && G.time - m.logWarnT < 120)) { u.logWarnT = G.time; continue; } seen.add(sq); }
    u.logWarnT = G.time; UI.logAlertT = G.time + 8; G.alert = { x: u.x, y: u.y, t: G.time }; say((nd.why === 'panne sèche' ? 'Panne sèche : ' : nd.why.charAt(0).toUpperCase() + nd.why.slice(1) + ' : ') + (sq ? 'escouade ' + sq.name : u.def.name) + (G.units.some(t => !t.dead && t.team === G.view && t.def.supply) ? '' : ' — aucun camion'), 'bad'); return; }
}
function logPanelTick(dt) { logAlerts(); if (!LogP.open) return; LogP.t -= dt; if (LogP.t <= 0) { LogP.t = 0.6; logPanelDraw(); } }
function initLogPanel() {
  const el = document.getElementById('logp'); if (!el) return;
  el.addEventListener('click', e => { const b = e.target.closest('[data-la]'); if (b) { e.stopPropagation(); logPanelAct(b); } });
  for (const ev of ['pointerdown', 'mousedown', 'touchstart', 'wheel']) el.addEventListener(ev, e => e.stopPropagation(), { passive: true });
  const bt = document.getElementById('b-log'); if (bt) bt.onclick = () => logPanelToggle(); const rl = document.getElementById('r-logw'); if (rl) { rl.style.cursor = 'pointer'; rl.onclick = () => logPanelToggle(); }
  window.addEventListener('keydown', e => { if (keyMapCode(e.code) === 'KeyL' && !KeyMap.waiting && !e.ctrlKey && !e.metaKey && !/INPUT|TEXTAREA/.test((e.target || {}).tagName || '') && typeof G !== 'undefined' && G.units && G.units.length) logPanelToggle(); });
}
if (typeof document !== 'undefined') { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initLogPanel); else initLogPanel(); }
