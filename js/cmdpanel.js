'use strict';
// WT.06g/h — Panneau de commandement : escouades, équipages, journal des ordres, sélection par catégorie, touches configurables.
const CmdP = { open: false, tab: 'squads', t: 0, html: '' };
// ---- Touches configurables : action → touche physique, gardé dans le navigateur ----
const KEY_ACTIONS = { KeyQ: 'Attaque-déplacement', KeyX: 'Stop', KeyG: 'Former une escouade', KeyU: 'Débarquer', KeyV: 'Sécuriser', KeyC: 'Formation suivante', KeyT: 'Patrouille', KeyE: 'Se mettre à couvert', KeyY: 'Soutenir une unité', KeyJ: 'Regrouper', KeyH: 'Centrer sur la sélection', KeyF: 'Frappe aérienne', KeyP: 'Pause', KeyL: 'Logistique', KeyK: 'Commandement', Space: 'Aller au QG', Backspace: 'Aller à l’alerte' };
const KeyMap = { map: {}, inv: {}, waiting: null };
function keyMapBuild() { KeyMap.inv = {}; for (const a in KeyMap.map) KeyMap.inv[KeyMap.map[a]] = a; }
function keyMapLoad() { try { const m = JSON.parse(localStorage.getItem('warlike.keys') || '{}'); for (const a in m) if (KEY_ACTIONS[a] && typeof m[a] === 'string') KeyMap.map[a] = m[a]; } catch (e) { } keyMapBuild(); }
// touche physique → action : une touche réaffectée déclenche sa nouvelle action ; l'ancienne touche d'une action déplacée ne fait plus rien
function keyMapCode(code) { if (KeyMap.inv[code]) return KeyMap.inv[code]; if (KEY_ACTIONS[code] && KeyMap.map[code]) return ''; return code; }
function keyMapSet(code) { const a = KeyMap.waiting; KeyMap.waiting = null; if (!a || code === 'Escape') { cmdPanelDraw(true); return; }
  for (const b in KeyMap.map) if (KeyMap.map[b] === code) delete KeyMap.map[b];   // une touche ne sert qu'à une action
  if (code === a) delete KeyMap.map[a]; else { KeyMap.map[a] = code; if (KEY_ACTIONS[code] && !KeyMap.map[code]) { } }
  keyMapBuild(); try { localStorage.setItem('warlike.keys', JSON.stringify(KeyMap.map)); } catch (e) { } cmdPanelDraw(true); }
function keyName(code) { return code.replace(/^Key/, '').replace(/^Digit/, '').replace('Space', 'Espace').replace('Backspace', 'Retour arrière'); }
// ---- Sélection par catégorie ----
const CMD_CATS = { inf: ['Infanterie', u => u.kind === 'inf' && !u.def.medic && !u.def.engineer], sup: ['Soutien', u => u.kind === 'inf' && (u.def.medic || u.def.engineer)], veh: ['Véhicules', u => u.kind === 'veh' && !u.def.supply && !u.def.convoy], log: ['Logistique', u => !!u.def.supply], air: ['Aérien', u => u.kind === 'air' && !u.def.strike], idle: ['Sans ordre', u => u.kind !== 'struct' && !u.def.convoy && !u.def.strike && !u.order && !u.path && !u.oqId && !(u.sq && u.sq.adv) && !u.inV], scr: ['À l’écran', u => { if (u.kind === 'struct' || u.def.strike || u.def.convoy) return false; const a = toWorld(0, 0), c = toWorld(R.w, R.h); return u.x >= a.x && u.x <= c.x && u.y >= a.y && u.y <= c.y; }] };
function selectCategory(k) { const f = CMD_CATS[k][1], us = G.units.filter(u => !u.dead && !u.down && u.team === G.view && !u.inTent && u.type !== 'site' && !u.def.mine && f(u)); selectUnits(us, false, true); say(CMD_CATS[k][0] + ' : ' + us.length + ' sélectionné' + (us.length > 1 ? 's' : '')); return us.length; }
function cmdPanelToggle(v) { const el = document.getElementById('cmdp'); if (!el) return; CmdP.open = v === undefined ? !CmdP.open : !!v; if (CmdP.open && typeof logPanelToggle === 'function' && LogP.open) logPanelToggle(false); el.classList.toggle('hidden', !CmdP.open || !!G.observer); KeyMap.waiting = null; if (CmdP.open) cmdPanelDraw(true); }
function cmdOrderText(q) { const live = q.members.filter(m => !m.dead && !m.down), c = live.length ? oqOf(live[0]) : null; if (c) return c.loop ? 'patrouille' : 'file d’ordres, étape ' + Math.max(1, c.i + 1) + ' sur ' + c.pts.length; if (live.some(u => u.rest)) return 'au repos'; if (q.secure) return 'sécurise une zone'; if (q.adv) return q.adv.type === 'amove' ? 'attaque-déplacement' : 'en marche'; if (live.some(u => u.holdPos)) return 'tient la position'; if (live.some(u => u.order)) return 'ordre en cours'; return 'sans ordre'; }
function cmdPanelDraw(force) {
  const el = document.getElementById('cmdp'); if (!el || !CmdP.open) return; const mm = t => Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0');
  const sqs = G.squads.filter(q => q.team === G.view && q.members.some(m => !m.dead)), vehs = G.units.filter(u => !u.dead && u.team === G.view && u.kind === 'veh' && !u.def.convoy), log = G.orderLog || [];
  let h = '<h4>Commandement <span><button data-ca="close">✕</button></span></h4><div class="lrow"><span>Sélection</span>' + Object.keys(CMD_CATS).map(k => '<button data-ca="cat" data-k="' + k + '">' + CMD_CATS[k][0] + '</button>').join('') + '</div>';
  h += '<div class="lrow"><span>Groupes</span>' + [1, 2, 3, 4, 5].map(n => { const g = (G.groups[n] || []).filter(u => !u.dead); return '<button data-ca="grp" data-k="' + n + '" class="' + (g.length ? 'on' : '') + '">' + n + (g.length ? ' (' + g.length + ')' : '') + '</button><button data-ca="grp-set" data-k="' + n + '" title="Affecter la sélection au groupe ' + n + '">＝</button>'; }).join('') + '</div>';
  h += '<div class="ltabs">' + [['squads', 'Escouades (' + sqs.length + ')'], ['crews', 'Équipages (' + vehs.length + ')'], ['log', 'Ordres (' + log.length + ')'], ['keys', 'Touches']].map(([k, l]) => '<button data-ca="tab" data-k="' + k + '" class="' + (CmdP.tab === k ? 'on' : '') + '">' + l + '</button>').join('') + '</div><div class="llist">';
  if (CmdP.tab === 'squads') {
    if (!sqs.length) h += '<p>Aucune escouade. Sélectionnez des unités puis « Former escouade ».</p>';
    for (const q of sqs) { const all = q.members.filter(m => !m.dead), live = all.filter(m => !m.down), g = condGroup(q.members), cnt = {}; for (const m of all) cnt[m.def.short || m.def.name] = (cnt[m.def.short || m.def.name] || 0) + 1;
      const sel = live.length && live.every(m => G.sel.includes(m)), bad = g && (g.top === 'epuise' || g.top === 'desorg' || g.top === 'panique');
      h += '<div class="lu' + (bad ? ' bad' : sel ? ' mid' : '') + '"><div class="ln"><b>' + q.name + '</b> ' + live.length + '/' + all.length + ' · ' + FORMATIONS[q.formation] + ' · ' + cmdOrderText(q) + '</div><div class="lc">' + Object.keys(cnt).map(k => cnt[k] + ' ' + k).join(', ') + '</div><div class="lc">' + (g ? COND_NAMES[g.top] + ' · moral ' + Math.round(g.mor * 100) + ' % · fatigue ' + Math.round(g.fat * 100) + ' %' : 'aucun soldat valide') + ' · cohésion ' + Math.round((q.coh === undefined ? 1 : q.coh) * 100) + ' %' + (q.chief ? ' · chef : ' + q.chief.def.name.toLowerCase() + (q.chiefSet ? ' (désigné)' : '') : ' · sans chef') + '</div><div class="lact"><button data-ca="see" data-q="' + q.id + '">Voir</button><button data-ca="regroup" data-q="' + q.id + '">Regrouper</button>' + (all.length >= 4 ? '<button data-ca="split" data-q="' + q.id + '">Scinder</button>' : '') + (selSquads().length === 1 && selSquads()[0] !== q ? '<button data-ca="merge" data-q="' + q.id + '">Fusionner avec ' + selSquads()[0].name + '</button>' : '') + '</div></div>'; }
    const solo = G.units.filter(u => !u.dead && !u.down && u.team === G.view && u.kind === 'inf' && !u.sq && !u.inV).length; if (solo) h += '<p class="lhint">' + solo + ' soldat' + (solo > 1 ? 's' : '') + ' hors escouade (groupe « Isolés »).</p>';
  } else if (CmdP.tab === 'crews') {
    if (!vehs.length) h += '<p>Aucun véhicule.</p>';
    for (const v of vehs) { const need = v.def.crew ? crewNeed(v) : 0, pax = v.pax ? livePax(v).length : -1, st = v.abandoned ? 'abandonné — envoyez ' + need + ' soldat' + (need > 1 ? 's' : '') + ' le reprendre' : v.dry ? 'panne sèche' : v.noDrv ? 'sans conducteur valide' : v.noGun ? 'sans tireur valide' : v.immob ? 'immobilisé (chenille ou roue)' : v.engine ? 'moteur touché' : 'en état';
      h += '<div class="lu' + (v.abandoned || v.dry || v.immob ? ' bad' : v.engine ? ' mid' : '') + '"><div class="ln"><b>' + (v.def.short || v.def.name) + '</b> · ' + st + (pax >= 0 ? ' · à bord ' + pax + '/' + v.def.carry : '') + '</div><div class="lbars">' + logBar(v.hp / v.maxHp, 'Coque') + logBar(v.def.fuel ? (v.fuel === undefined ? 1 : v.fuel / v.def.fuel) : -1, 'Carburant') + logBar(v.def.ammo ? v.ammo / v.def.ammo : -1, 'Munitions') + '</div><div class="lact"><button data-ca="seeu" data-id="' + v.id + '">Voir</button>' + (pax > 0 ? '<button data-ca="unload" data-id="' + v.id + '">Débarquer</button>' : '') + (pax >= 0 && pax < v.def.carry && !v.abandoned && G.sel.some(m => m.kind === 'inf' && !m.inV && m.team === G.view) ? '<button data-ca="board" data-id="' + v.id + '">Embarquer la sélection</button>' : '') + (v.abandoned ? '<button data-ca="crew" data-id="' + v.id + '">Envoyer un équipage</button>' : '') + '</div>' + (v.def.crew && !v.abandoned ? '<div class="lact">' + crewSeats(v).map((x, i) => '<button data-ca="seat" data-id="' + v.id + '" data-k="' + i + '" class="' + (x.s === 1 ? 'on' : x.s === 2 ? 'bad' : '') + '" title="' + SEAT_NAMES[x.r] + (x.s === 1 ? ' : valide — toucher pour le faire descendre (ou le transférer vers le véhicule sélectionné)' : x.s === 2 ? ' : blessé — toucher pour le sortir' : ' : siège vide') + '">' + SEAT_SHORT[x.r] + (x.s === 1 ? ' ✓' : x.s === 2 ? ' ✚' : ' —') + '</button>').join('') + (crewVacant(v) ? '<button data-ca="crewfill" data-id="' + v.id + '">Compléter</button>' : '') + '<button data-ca="crewauto" data-id="' + v.id + '">Affectation ' + (v.crewAuto === false ? 'manuelle' : 'auto') + '</button></div>' : '') + '</div>'; }
  } else if (CmdP.tab === 'log') {
    if (!log.length) h += '<p>Aucun ordre donné pour l’instant.</p>'; for (const r of log) h += '<div class="lh"><i>' + mm(r.t) + '</i> ' + r.txt + '</div>';
  } else {
    h += '<p class="lhint">Touchez une action puis appuyez sur la touche voulue (Échap pour renoncer). Réglage gardé dans ce navigateur.</p>';
    for (const a in KEY_ACTIONS) h += '<div class="lh"><button data-ca="key" data-k="' + a + '" class="' + (KeyMap.waiting === a ? 'on' : '') + '">' + (KeyMap.waiting === a ? 'appuyez…' : keyName(KeyMap.map[a] || a)) + '</button> ' + KEY_ACTIONS[a] + '</div>';
    h += '<div class="lact"><button data-ca="keys-reset">Touches d’origine</button></div>';
  }
  h += '</div>';
  if (force || h !== CmdP.html) { const sc = el.querySelector('.llist'), y = sc ? sc.scrollTop : 0; CmdP.html = h; el.innerHTML = h; const s2 = el.querySelector('.llist'); if (s2) s2.scrollTop = y; }
}
function cmdPanelAct(b) {
  const a = b.dataset.ca, q = b.dataset.q ? G.squads.find(s => s.id === +b.dataset.q) : null, u = b.dataset.id ? G.byId.get(+b.dataset.id) : null;
  if (a === 'close') return cmdPanelToggle(false);
  if (a === 'tab') { CmdP.tab = b.dataset.k; KeyMap.waiting = null; }
  else if (a === 'cat') { selectCategory(b.dataset.k); if (window.innerWidth < 720) cmdPanelToggle(false); }
  else if (a === 'key') KeyMap.waiting = KeyMap.waiting === b.dataset.k ? null : b.dataset.k;
  else if (a === 'keys-reset') { KeyMap.map = {}; keyMapBuild(); try { localStorage.removeItem('warlike.keys'); } catch (e) { } }
  else if (a === 'see' && q) { const live = q.members.filter(m => !m.dead && !m.down); if (live.length) { let x = 0, y = 0; for (const m of live) { x += m.x; y += m.y; } G.cam.x = x / live.length; G.cam.y = y / live.length; selectUnits(live, false, true); if (window.innerWidth < 720) cmdPanelToggle(false); } }
  else if (a === 'regroup' && q) { if (squadRegroup(q)) { say('Escouade ' + q.name + ' : regroupement', 'good'); ordLog(q.name + ' : regroupement'); } }
  else if (a === 'split' && q) { const n = squadSplit(q); if (n) { say('Escouade ' + q.name + ' scindée : ' + n.name, 'good'); ordLog(q.name + ' : division, création de ' + n.name); } UI.sig = ''; }
  else if (a === 'merge' && q) { const s = selSquads()[0]; if (s) { const n = squadMerge([s, q]); if (n) { say('Escouades fusionnées : ' + n.name, 'good'); ordLog(n.name + ' : fusion'); selectUnits(n.members.filter(m => !m.dead && !m.down), false, true); } } UI.sig = ''; }
  else if (a === 'seeu' && u && !u.dead) { G.cam.x = u.x; G.cam.y = u.y; selectUnits([u], false, true); if (window.innerWidth < 720) cmdPanelToggle(false); }
  else if (a === 'grp') { const g = (G.groups[b.dataset.k] || []).filter(m => !m.dead); if (g.length) { let x = 0, y = 0; for (const m of g) { x += m.x; y += m.y; } G.cam.x = x / g.length; G.cam.y = y / g.length; selectUnits(g.slice(), false, true); if (window.innerWidth < 720) cmdPanelToggle(false); } else say('Groupe ' + b.dataset.k + ' vide : sélectionnez des unités puis touchez ＝'); }
  else if (a === 'grp-set') { const s = myUnits().filter(m => m.kind !== 'struct'); if (s.length) { G.groups[b.dataset.k] = s.slice(); say('Groupe ' + b.dataset.k + ' : ' + s.length + ' unité' + (s.length > 1 ? 's' : ''), 'good'); } else say('Sélectionnez d’abord des unités', 'bad'); }
  else if (a === 'board' && u && !u.dead) { const s = G.sel.filter(m => m.kind === 'inf' && !m.inV && m.team === G.view).slice(0, u.def.carry - livePax(u).length); for (const m of s) { orderBoard(m, u); m.manualT = G.time + 6; } say(s.length + ' envoyé' + (s.length > 1 ? 's' : '') + ' à bord', 'good'); ordLog((u.def.short || u.def.name) + ' : embarquement de ' + s.length); }
  else if (a === 'seat' && u && !u.dead) { const i = +b.dataset.k, x = crewSeats(u)[i], w = G.sel.find(m => m !== u && m.kind === 'veh' && m.team === u.team && !m.abandoned && crewVacant(m));
    if (!x || !x.s) say('Siège vide : « Compléter » y envoie un fantassin', ''); else if (x.s === 1 && w && crewTransfer(u, i, w)) { say(SEAT_NAMES[x.r] + ' transféré vers ' + (w.def.short || w.def.name), 'good'); ordLog((u.def.short || u.def.name) + ' : transfert d’équipage'); } else { const hurt = x.s === 2; seatOut(u, i); say(hurt ? 'Blessé sorti du véhicule : il attend les soins' : SEAT_NAMES[x.r] + ' descendu du véhicule', hurt ? 'good' : ''); } }
  else if (a === 'crewfill' && u && !u.dead) { const n = crewFill(u); say(n ? n + ' fantassin' + (n > 1 ? 's rejoignent' : ' rejoint') + ' l’équipage' : 'Aucun fantassin libre à moins de 700 px', n ? 'good' : 'bad'); }
  else if (a === 'crewauto' && u) { u.crewAuto = u.crewAuto === false; say('Affectation des postes : ' + (u.crewAuto === false ? 'manuelle' : 'automatique')); }
  else if (a === 'crew' && u && !u.dead) { const n = crewSend(u); say(n ? n + ' soldat' + (n > 1 ? 's vont' : ' va') + ' reprendre le véhicule' : 'Aucun fantassin libre à moins de 700 px', n ? 'good' : 'bad'); if (n) ordLog((u.def.short || u.def.name) + ' : équipage de remplacement'); }
  else if (a === 'unload' && u && !u.dead) { unloadVehicle(u); ordLog((u.def.short || u.def.name) + ' : débarquement'); }
  CmdP.t = 0; cmdPanelDraw(true);
}
function cmdPanelTick(dt) { if (!CmdP.open || KeyMap.waiting) return; CmdP.t -= dt; if (CmdP.t <= 0) { CmdP.t = 0.7; cmdPanelDraw(); } }
function initCmdPanel() {
  keyMapLoad(); const el = document.getElementById('cmdp'); if (!el) return;
  el.addEventListener('click', e => { const b = e.target.closest('[data-ca]'); if (b) { e.stopPropagation(); cmdPanelAct(b); } });
  for (const ev of ['pointerdown', 'mousedown', 'touchstart', 'wheel']) el.addEventListener(ev, e => e.stopPropagation(), { passive: true });
  const bt = document.getElementById('b-cmd'); if (bt) bt.onclick = () => cmdPanelToggle();
}
if (typeof document !== 'undefined') { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initCmdPanel); else initCmdPanel(); }
