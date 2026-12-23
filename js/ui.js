'use strict';
// ============================================================
//  Entrées souris / clavier et interface (HUD)
// ============================================================
const UI = { mode: null, placeType: null, rot: false, drag: null, pan: null, keys: {}, mouse: { x: 0, y: 0, in: false }, lastClick: 0, lastType: null, sig: '', hudT: 0,
  keyLabel: { KeyQ: 'A', KeyW: 'Z', KeyA: 'Q', KeyS: 'S', KeyD: 'D' } };
const $ = id => document.getElementById(id);
const icon = n => Assets.base + n + '.png';

function myUnits() { return G.sel.filter(u => u.team === G.view && !u.dead); }
function setMode(m, type) { UI.mode = m; UI.placeType = type || null; UI.rot = false; R.ghost = null; R.strikeAim = null; UI.sig = ''; }
function marker(kind, x, y) { R.markers.push({ kind, x, y, t: 0 }); }

function pickUnit(x, y, ownFirst) {
  let best = null, bd = 1e9;
  for (const u of G.units) {
    if (u.dead || u.def.strike || !shown(u)) continue;
    let d;
    if (u.kind === 'struct' && u.def.fw) { const hw = (u.rot ? u.def.fh : u.def.fw) * CELL / 2 + 2, hh = (u.rot ? u.def.fw : u.def.fh) * CELL / 2 + 2; if (Math.abs(x - u.x) > hw || Math.abs(y - u.y) > hh) continue; d = dist(x, y, u.x, u.y) * 0.5 + 20; }
    else { d = dist(x, y, u.x, u.y); if (d > Math.max(u.r, 11) + 5) continue; }
    if (u.kind === 'air') d -= 12; if (ownFirst && u.team === G.view) d -= 8;
    if (d < bd) { bd = d; best = u; }
  }
  return best;
}
function groupMove(units, x, y, type) {
  units = units.filter(u => u.kind !== 'struct' && !u.down); if (!units.length) return;
  let cx = 0, cy = 0; for (const u of units) { cx += u.x; cy += u.y; } cx /= units.length; cy /= units.length;
  const a = Math.atan2(y - cy, x - cx), fx = Math.cos(a), fy = Math.sin(a), px = -fy, py = fx; let back = 0;
  const place = (arr, sp) => {
    const n = arr.length; if (!n) return; const cols = Math.ceil(Math.sqrt(n * 1.8));
    arr.sort((u, v) => (u.x * px + u.y * py) - (v.x * px + v.y * py));
    arr.forEach((u, i) => {
      const r = Math.floor(i / cols), c = i % cols, rowN = Math.min(cols, n - r * cols), ox = (c - (rowN - 1) / 2) * sp, oy = back + r * sp;
      orderMove(u, x + px * ox - fx * oy, y + py * ox - fy * oy, type); u.manualT = G.time + 6; u.returning = false; u.post = null; u.fixT = null;
    });
    back += Math.ceil(n / cols) * sp + sp * 0.3;
  };
  place(units.filter(u => u.kind === 'veh'), 62); place(units.filter(u => u.kind === 'inf'), 28); back = 0; place(units.filter(u => u.kind === 'air'), 60);
  marker(type === 'amove' ? 'amove' : 'move', x, y); Sfx.play('click', 0.5);
}
function contextOrder(w) {
  const sel = myUnits(); if (!sel.length) return;
  if (sel.every(u => u.kind === 'struct')) { for (const u of sel) if (u.def.hq) u.rally = { x: w.x, y: w.y }; marker('move', w.x, w.y); return; }
  const mob = sel.filter(u => u.kind !== 'struct' && !u.down), t = pickUnit(w.x, w.y, false);
  if (t && t.team !== G.view) {
    for (const u of mob) { if (u.def.weapons.length || u.def.kamikaze) orderAttack(u, t); else orderMove(u, t.x, t.y); u.manualT = G.time + 6; }
    marker('attack', t.x, t.y); Sfx.play('click', 0.5); return;
  }
  if (t && t.type === 'site') {
    const eng = mob.filter(u => u.def.engineer); if (eng.length) { for (const u of eng) orderBuild(u, t); marker('move', t.x, t.y); return; }
  }
  if (t && t.down) { const med = mob.filter(u => u.def.medic); if (med.length) { for (const u of med) { u.order = null; u.healT = t; t.medicId = u.id; u.healRep = 0; u.manualT = -9; } marker('move', t.x, t.y); return; } }
  groupMove(mob, w.x, w.y, 'move');
}
function tryPlace(w, keep) {
  const type = UI.placeType, d = UNITS[type], eng = myUnits().filter(u => u.def.engineer && !u.down);
  if (!eng.length) { setMode(null); return; }
  if (G.teams[G.view].supply < d.cost) { say('Ravitaillement insuffisant', 'bad'); return; }
  const s = placeSite(type, G.view, w.x, w.y, UI.rot); if (!s) { say('Emplacement impossible', 'bad'); return; }
  for (const u of eng) { if (!keep || !u.order || u.order.type !== 'build') { orderBuild(u, s); u.manualT = G.time + 4; } }
  Sfx.play('click', 0.6); if (!keep) setMode(null);
}
function selectUnits(list, add) { if (add) { const s = new Set(G.sel); for (const u of list) s.add(u); G.sel = [...s]; } else G.sel = list; UI.sig = ''; }

function initInput() {
  const cv = R.cv;
  if (navigator.keyboard && navigator.keyboard.getLayoutMap) navigator.keyboard.getLayoutMap().then(m => { for (const k in UI.keyLabel) { const v = m.get(k); if (v) UI.keyLabel[k] = v.toUpperCase(); } labelKeys(); }).catch(() => { });
  else if (!/^fr/i.test(navigator.language || 'fr')) { UI.keyLabel = { KeyQ: 'Q', KeyW: 'W', KeyA: 'A', KeyS: 'S', KeyD: 'D' }; }
  labelKeys();
  cv.addEventListener('contextmenu', e => e.preventDefault());
  cv.addEventListener('mousedown', e => {
    Sfx.init(); const w = toWorld(e.clientX, e.clientY); if (G.over || !G.teams.length) return;
    if (e.button === 0) {
      if (UI.mode === 'place') tryPlace(w, e.shiftKey);
      else if (UI.mode === 'amove') { groupMove(myUnits(), w.x, w.y, 'amove'); setMode(null); }
      else if (UI.mode === 'strike') { if (!callStrike(G.view, w.x, w.y)) say('Frappe indisponible', 'bad'); setMode(null); }
      else UI.drag = { x0: e.clientX, y0: e.clientY, moved: false };
    } else if (e.button === 2) { if (UI.mode) setMode(null); else contextOrder(w); }
    else if (e.button === 1) { UI.pan = { x: e.clientX, y: e.clientY }; e.preventDefault(); }
  });
  window.addEventListener('mousemove', e => {
    const m = UI.mouse; m.x = e.clientX; m.y = e.clientY; m.in = true;
    if (UI.pan) { G.cam.x -= (e.clientX - UI.pan.x) / G.cam.z; G.cam.y -= (e.clientY - UI.pan.y) / G.cam.z; UI.pan = { x: e.clientX, y: e.clientY }; }
    const d = UI.drag; if (d) { if (Math.hypot(e.clientX - d.x0, e.clientY - d.y0) > 5) d.moved = true; if (d.moved) R.box = { x0: Math.min(d.x0, e.clientX), y0: Math.min(d.y0, e.clientY), x1: Math.max(d.x0, e.clientX), y1: Math.max(d.y0, e.clientY) }; }
    if (UI.miniDrag) miniGo(e);
  });
  document.addEventListener('mouseleave', () => { UI.mouse.in = false; });
  window.addEventListener('blur', () => { UI.keys = {}; UI.mouse.in = false; });
  window.addEventListener('mouseup', e => {
    if (e.button === 1) UI.pan = null; UI.miniDrag = false;
    const d = UI.drag; if (e.button !== 0 || !d) return; UI.drag = null; const b = R.box; R.box = null;
    if (d.moved && b) {
      const a = toWorld(b.x0, b.y0), c = toWorld(b.x1, b.y1); let list = [];
      for (const u of G.units) if (!u.dead && u.team === G.view && !u.def.strike && !u.def.mine && u.type !== 'site' && u.x >= a.x && u.x <= c.x && u.y >= a.y && u.y <= c.y) list.push(u);
      if (list.some(u => u.kind !== 'struct')) list = list.filter(u => u.kind !== 'struct' && !u.down);
      if (list.length || !e.shiftKey) selectUnits(list, e.shiftKey);
    } else {
      const w = toWorld(e.clientX, e.clientY), u = pickUnit(w.x, w.y, true), now = performance.now();
      if (u && u.team === G.view && now - UI.lastClick < 320 && UI.lastType === u.type) {
        const a = toWorld(0, 0), c = toWorld(R.w, R.h); selectUnits(G.units.filter(v => !v.dead && !v.down && v.team === G.view && v.type === u.type && v.x >= a.x && v.x <= c.x && v.y >= a.y && v.y <= c.y), e.shiftKey);
      } else if (u) selectUnits([u], e.shiftKey && u.team === G.view); else if (!e.shiftKey) selectUnits([]);
      UI.lastClick = now; UI.lastType = u ? u.type : null;
    }
  });
  cv.addEventListener('wheel', e => {
    e.preventDefault(); const c = G.cam, before = toWorld(e.clientX, e.clientY);
    c.z = clamp(c.z * (e.deltaY < 0 ? 1.12 : 1 / 1.12), 0.45, 2.2);
    const after = toWorld(e.clientX, e.clientY); c.x += before.x - after.x; c.y += before.y - after.y;
  }, { passive: false });
  window.addEventListener('keydown', e => {
    if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
    UI.keys[e.code] = true; Sfx.init();
    if (!G.teams.length) return;
    if (e.code === 'Escape') { if (!$('help').classList.contains('hidden')) toggleHelp(false); else if (UI.mode) setMode(null); else selectUnits([]); }
    else if (e.code === 'KeyP') togglePause();
    else if (e.code === 'KeyQ') { if (myUnits().some(u => u.kind !== 'struct')) setMode('amove'); }
    else if (e.code === 'KeyX') { for (const u of myUnits()) { orderStop(u); u.manualT = G.time + 4; } }
    else if (e.code === 'KeyF') startStrike();
    else if (e.code === 'KeyR') { if (UI.mode === 'place') UI.rot = !UI.rot; }
    else if (e.code === 'Space') { const h = teamHQ(G.view); if (h) { G.cam.x = h.x + G.teams[G.view].dir * 200; G.cam.y = h.y; } e.preventDefault(); }
    else if (/^Digit[1-9]$/.test(e.code)) {
      const n = e.code.slice(5);
      if (e.ctrlKey || e.metaKey) { G.groups[n] = myUnits().slice(); e.preventDefault(); say('Groupe ' + n + ' créé'); }
      else if (G.groups[n]) { const g = G.groups[n] = G.groups[n].filter(u => !u.dead); if (g.length) { if (G.sel.length === g.length && g.every(u => G.sel.includes(u))) { let x = 0, y = 0; for (const u of g) { x += u.x; y += u.y; } G.cam.x = x / g.length; G.cam.y = y / g.length; } selectUnits(g.slice()); } }
    }
    if (e.code.startsWith('Arrow')) e.preventDefault();
  });
  window.addEventListener('keyup', e => { UI.keys[e.code] = false; });
  // mini-carte
  const mini = R.mini;
  const miniPos = e => { const r = mini.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * WORLD_W, y: (e.clientY - r.top) / r.height * WORLD_H }; };
  window.miniGo = e => { const p = miniPos(e); G.cam.x = p.x; G.cam.y = p.y; };
  mini.addEventListener('mousedown', e => { if (e.button === 0) { UI.miniDrag = true; miniGo(e); } else if (e.button === 2) { const p = miniPos(e); groupMove(myUnits(), p.x, p.y, 'move'); } });
  mini.addEventListener('contextmenu', e => e.preventDefault());
  // boutons
  $('b-pause').onclick = togglePause; $('b-help').onclick = () => toggleHelp(true); $('b-help-close').onclick = () => toggleHelp(false);
  $('b-snd').onclick = () => { Sfx.init(); Sfx.muted = !Sfx.muted; $('b-snd').textContent = 'Son : ' + (Sfx.muted ? 'non' : 'oui'); };
  $('b-strike').onclick = startStrike;
  $('cmds').addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b) doAct(b.dataset.act, e.shiftKey); });
  $('sel-info').addEventListener('click', e => { const b = e.target.closest('[data-type]'); if (b) selectUnits(G.sel.filter(u => u.type === b.dataset.type)); });
  document.addEventListener('mouseover', e => {
    const b = e.target.closest && e.target.closest('[data-tip]'), tip = $('tip');
    if (!b) { tip.classList.add('hidden'); return; }
    const [t, s, c] = b.dataset.tip.split('|'); tip.innerHTML = '<b>' + t + (c ? ' — ' + c : '') + '</b><span>' + (s || '') + '</span>'; tip.classList.remove('hidden');
    const r = b.getBoundingClientRect(), tw = tip.offsetWidth, th = tip.offsetHeight;
    tip.style.left = clamp(r.left + r.width / 2 - tw / 2, 6, window.innerWidth - tw - 6) + 'px';
    tip.style.top = (r.top > th + 14 ? r.top - th - 8 : r.bottom + 8) + 'px';
  });
}
function labelKeys() { const L = UI.keyLabel; $('k-amove').textContent = L.KeyQ; $('k-pan').textContent = L.KeyW + L.KeyA + L.KeyS + L.KeyD; UI.sig = ''; }
function togglePause() { if (G.over) return; G.paused = !G.paused; $('b-pause').textContent = G.paused ? 'Reprendre' : 'Pause'; }
function toggleHelp(on) { $('help').classList.toggle('hidden', !on); G.paused = on; $('b-pause').textContent = on ? 'Reprendre' : 'Pause'; }
function startStrike() { const T = G.teams[G.view]; if (!T.hasCommand) { say('Frappe aérienne : il faut un camion radar', 'bad'); return; } if (T.strikeT > 0) { say('Frappe disponible dans ' + Math.ceil(T.strikeT) + ' s', 'bad'); return; } if (T.supply < ECO.strikeCost) { say('Ravitaillement insuffisant (' + ECO.strikeCost + ')', 'bad'); return; } setMode('strike'); }
function doAct(act, shift) {
  const [a, type] = act.split(':'); Sfx.init();
  if (a === 'train') {
    const b = myUnits().find(u => u.def.hq); if (!b) return; const n = shift ? 5 : 1; let ok = false;
    for (let i = 0; i < n; i++) if (queueUnit(b, type)) ok = true;
    if (!ok) { const T = G.teams[G.view], d = UNITS[type]; say(T.supply < d.cost ? 'Ravitaillement insuffisant' : T.pop + d.pop > T.popCap ? 'Effectif maximum atteint — capturez des points' : 'File de production pleine', 'bad'); } else Sfx.play('click', 0.6);
    UI.sig = '';
  } else if (a === 'build') setMode('place', type);
  else if (a === 'amove') setMode('amove');
  else if (a === 'stop') { for (const u of myUnits()) orderStop(u); }
  else if (a === 'strike') startStrike();
}

// ---------- HUD ----------
function cmdBtn(act, sprite, d, extra) {
  const src = d.terrain ? drawnIcon(d.terrain) : icon(sprite);
  return `<button class="cmd" data-act="${act}" data-cost="${d.cost}" data-tip="${d.name}|${d.desc || ''}${extra || ''}|${d.cost}"><img src="${src}" alt=""><span class="cost">${d.cost}</span></button>`;
}
const ICONS = {};
function drawnIcon(type) {   // icônes dessinées pour ce qui n'a pas de sprite
  if (ICONS[type]) return ICONS[type];
  const c = document.createElement('canvas'); c.width = c.height = 96; const g = c.getContext('2d');
  if (type === 'sandbag') { g.translate(48, 48); g.scale(1.25, 1.25); for (const x of [-24, 0, 24]) drawObs(g, { type: 'sandbag', x, y: 0, seed: 0.3 }); }
  else { g.lineCap = 'round'; for (const p of [[30, '#3a2e20'], [22, '#5b4832'], [13, '#2c2218']]) { g.strokeStyle = p[1]; g.lineWidth = p[0]; g.beginPath(); g.moveTo(20, 60); g.lineTo(46, 40); g.lineTo(76, 44); g.stroke(); } }
  return ICONS[type] = c.toDataURL();
}
const BUILD_ICON = { sandbag: 'cover', trench: 'crater', mine: 'mine', cover: 'cover', turret: 'turret', missile_turret: 'missile_turret', radar: 'radar', bunker: 'bunker' };
function rebuildPanel() {
  const sel = G.sel.filter(u => !u.dead), info = $('sel-info'), cmds = $('cmds');
  if (!sel.length) { info.innerHTML = ''; cmds.innerHTML = ''; return; }
  const own = sel[0].team === G.view, L = UI.keyLabel; let h = '', c = '';
  if (sel.length === 1) {
    const u = sel[0], d = u.type === 'site' ? Object.assign({}, UNITS[u.build], { name: 'Chantier : ' + UNITS[u.build].name }) : u.def;
    h = `<h3>${d.name}${own ? '' : ' <span style="color:var(--bad)">(ennemi)</span>'}</h3><div id="si-state" class="st"></div><div class="bar"><i id="si-hp"></i></div>` +
      (own && u.def.ammo ? '<div class="bar am"><i id="si-am"></i></div>' : '') + `<div id="si-extra"></div>` + (u.queue ? '<div class="queue" id="si-queue"></div>' : '');
  } else {
    const by = {}; for (const u of sel) by[u.type] = (by[u.type] || 0) + 1;
    h = `<h3>${sel.length} unités</h3><div class="grp">` + Object.keys(by).map(t => `<button data-type="${t}" data-tip="${UNITS[t].name}|Cliquer pour ne garder que ce type"><img src="${icon(UNITS[t].sprite || 'repair')}" alt="">${by[t]}</button>`).join('') + '</div>';
  }
  if (own) {
    const hq = sel.find(u => u.def.hq), eng = sel.some(u => u.def.engineer), mob = sel.some(u => u.kind !== 'struct');
    if (hq && !mob) c += TRAIN_LIST.map(t => cmdBtn('train:' + t, UNITS[t].sprite, UNITS[t], ' Maj+clic : ×5.')).join('');
    if (mob) c += `<button class="cmd txt${UI.mode === 'amove' ? ' on' : ''}" data-act="amove" data-tip="Attaque-déplacement|Avance vers le point et engage tout ennemi croisé. L’infanterie se met à couvert pour combattre.">Attaquer vers [${L.KeyQ}]</button><button class="cmd txt" data-act="stop" data-tip="Halte|Annule l’ordre en cours.">Halte [X]</button>`;
    if (eng) c += '<span class="cmdsep"></span>' + BUILD_LIST.map(t => cmdBtn('build:' + t, BUILD_ICON[t], UNITS[t]).replace('class="cmd"', 'class="cmd' + (UI.mode === 'place' && UI.placeType === t ? ' on' : '') + '"')).join('');
  }
  info.innerHTML = h; cmds.innerHTML = c;
}
function unitState(u) {
  if (u.down) return 'Blessé — saignement ' + Math.ceil(u.bleed) + ' s';
  if (u.type === 'site') return 'Construction ' + Math.floor(100 * u.progress / u.need) + ' %';
  if (u.kind === 'inf') { if (u.prone) return 'Cloué au sol'; if (u.working) return 'Au travail'; if (u.busy) return 'Porte secours'; if (u.moving) return 'En mouvement'; if (u.inCover >= 0.4) return 'À couvert (' + Math.round(u.inCover * 100) + ' %)'; return u.target ? 'Engage — à découvert !' : 'À découvert'; }
  if (u.def.supply) return u.returning ? 'Retour au dépôt' : 'Ravitaille (' + Math.round(u.cargo) + '/' + u.def.cargo + ')';
  if (u.def.battery) return 'Batterie ' + Math.ceil(u.battery) + ' s';
  if (u.def.hq) return u.queue.length ? 'Production : ' + UNITS[u.queue[0].type].name : 'Clic droit : point de ralliement';
  return u.target ? 'Engage l’ennemi' : u.moving ? 'En mouvement' : 'En attente';
}
function updateHud(dt) {
  UI.hudT -= dt; for (const m of R.markers) m.t += dt; R.markers = R.markers.filter(m => m.t < 0.5);
  // fantôme / visée
  const w = toWorld(UI.mouse.x, UI.mouse.y);
  if (UI.mode === 'place') { const f = canPlace(UI.placeType, w.x, w.y, UI.rot, G.view); R.ghost = { type: UI.placeType, rot: UI.rot, x: f ? f.x : w.x, y: f ? f.y : w.y, ok: !!f && G.teams[G.view].supply >= UNITS[UI.placeType].cost }; } else R.ghost = null;
  if (UI.mode === 'place' && !myUnits().some(u => u.def.engineer)) setMode(null);
  if (UI.mode === 'amove' && !myUnits().some(u => u.kind !== 'struct')) setMode(null);
  R.strikeAim = UI.mode === 'strike' ? w : null;
  R.cv.style.cursor = UI.mode ? 'cell' : 'crosshair';
  if (UI.hudT > 0) return; UI.hudT = 0.2;
  const T = G.teams[G.view];
  $('r-sup').textContent = Math.floor(T.supply); $('r-inc').textContent = '+' + T.income.toFixed(1) + '/s'; $('r-pop').textContent = T.pop + ' / ' + T.popCap;
  $('r-pts').innerHTML = G.points.map(p => `<span class="${p.owner >= 0 ? 't' + p.owner : ''}">${p.name}</span>`).join('');
  const t = Math.floor(G.time); $('r-time').textContent = String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0');
  const bs = $('b-strike'); bs.textContent = !T.hasCommand ? 'Frappe aérienne' : T.strikeT > 0 ? 'Frappe ' + Math.ceil(T.strikeT) + ' s' : 'Frappe aérienne [F]'; bs.classList.toggle('ready', T.hasCommand && T.strikeT <= 0 && T.supply >= ECO.strikeCost);
  $('msgs').innerHTML = G.msgs.filter(m => G.time - m.t < 5).map(m => `<div class="${m.cls}">${m.text}</div>`).join('');
  $('mode').textContent = UI.mode === 'place' ? 'Construire : ' + UNITS[UI.placeType].name + ' — clic pour placer, R pour pivoter, Échap pour annuler' : UI.mode === 'amove' ? 'Attaque-déplacement — cliquez la destination' : UI.mode === 'strike' ? 'Frappe aérienne — cliquez la cible' : G.paused ? 'PAUSE' : '';
  // panneau
  const sig = G.sel.map(u => u.id).join(',') + '|' + UI.mode + UI.placeType;
  if (sig !== UI.sig) { UI.sig = sig; rebuildPanel(); }
  const sel = G.sel;
  if (sel.length === 1) {
    const u = sel[0], e = $('si-hp'); if (e) { e.style.width = clamp(u.hp / u.maxHp * 100, 0, 100) + '%'; $('si-state').textContent = unitState(u); }
    const am = $('si-am'); if (am) am.style.width = (u.ammo / u.def.ammo * 100) + '%';
    const ex = $('si-extra'); if (ex) ex.textContent = u.team === G.view ? (u.def.ammo ? 'Munitions ' + Math.round(u.ammo) + '/' + u.def.ammo : '') + (u.grenades ? ' · Grenades ' + u.grenades : '') : '';
    const q = $('si-queue'); if (q && u.queue) q.innerHTML = u.queue.map((it, i) => `<span><img src="${icon(UNITS[it.type].sprite)}" alt="">${i === 0 ? `<em style="width:${Math.min(100, it.t / UNITS[it.type].time * 100)}%"></em>` : ''}</span>`).join('');
  }
  for (const b of document.querySelectorAll('.cmd[data-cost]')) b.classList.toggle('off', T.supply < +b.dataset.cost);
}
function showEnd() {
  const win = G.over.winner === G.view, T = G.teams[G.view], t = Math.floor(G.over.time);
  $('end-title').innerHTML = win ? 'VICTOIRE' : '<span>DÉFAITE</span>';
  $('end-stats').textContent = `Durée ${Math.floor(t / 60)} min ${t % 60} s · Ennemis neutralisés ${T.kills} · Pertes ${T.lost} · Blessés sauvés ${T.saved}`;
  $('end').classList.remove('hidden');
}
