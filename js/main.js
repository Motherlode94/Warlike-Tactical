'use strict';
// ============================================================
//  Boucle principale
// ============================================================
const Main = { last: 0, acc: 0, diff: 'normal', running: false, ended: false, speed: 1 };
const STEP = 1 / 30;
const params = new URLSearchParams(location.search);

// Téléphone : plein écran et paysage quand le navigateur l'autorise (sinon on reste comme on est)
function goFull() {
  if (!UI.isTouch || Math.min(window.innerWidth, window.innerHeight) > 600) return;
  try { const el = document.documentElement, p = el.requestFullscreen && el.requestFullscreen({ navigationUI: 'hide' }); if (p && p.then) p.then(() => { try { const l = screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape'); if (l && l.catch) l.catch(() => { }); } catch (e) { } }).catch(() => { }); } catch (e) { }
}
const MODE_NOTES = { classic: 'Deux camps. Tenez les points, montez votre armée, détruisez le QG adverse.', skirmish: 'Quatre camps, chacun pour soi : deux QG de plus, au nord et au sud. Tenez trois points sur cinq pendant trois minutes pour gagner, ou soyez le dernier debout. Quinze minutes au plus.', quick: 'Huit minutes, armée et ravitaillement fournis d’entrée. Au gong, le plus de points tenus l’emporte.' };
// Reprendre une partie enregistrée : tout l'état revient, puis l'interface se remet en place comme au lancement
function resumeGame(data) {
  try { Save.apply(data); } catch (e) { say(String(e.message || e), 'bad'); return false; }
  const demo = !!G.observer;
  EnvFx.cls = ''; R.miniT = 0; toggleCheat(false); for (const b of document.querySelectorAll('#cheat .on')) b.classList.remove('on');
  $('obs-note').classList.toggle('hidden', !demo); Main.speed = data.speed || 1; Main.demo = demo;
  $('b-speed').classList.remove('hidden'); $('obs').classList.toggle('hidden', !demo); $('b-speed').textContent = 'Vitesse ×' + Main.speed;
  $('start').classList.add('hidden'); $('end').classList.add('hidden'); $('help').classList.add('hidden'); $('hud').classList.remove('hidden');
  Main.ended = false; UI.sig = ''; UI.railH = ''; R.miniT = 0; R.miniBgT = 0; setMode(null); G.paused = false; Save.autoT = 0; $('b-pause').textContent = 'Pause';
  if (typeof OBS !== 'undefined') OBS.rev = -1;
  const t = Math.floor(G.time); say('Partie reprise à ' + String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0'), 'good');
  if (!Main.running) { Main.running = true; Main.last = performance.now(); requestAnimationFrame(frame); }
  return true;
}
function saveLabel(i) { const t = Math.floor(i.time), d = new Date(i.when), md = { classic: 'classique', skirmish: 'escarmouche', quick: 'combat rapide' }[i.mode] || (i.mode === 'custom' ? 'bataille personnalisée' : MISSIONS[i.mode] ? 'mission « ' + MISSIONS[i.mode].name + ' »' : i.mode); return 'Reprendre la partie · ' + md + ' · ' + String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0') + ' de jeu · ' + (i.slot === 'auto' ? 'automatique' : 'manuelle') + ' du ' + d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) + ' à ' + d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }); }
function refreshResume() { const i = Save.latest(), b = $('b-resume'); b.classList.toggle('hidden', !i); if (i) b.textContent = saveLabel(i); }
function saveNow() { if (!G.teams.length || G.over) return; const ok = Save.store('manuel'); say(ok ? 'Partie sauvegardée' : 'Sauvegarde impossible : mémoire du navigateur pleine ou refusée', ok ? 'good' : 'bad'); }
function exportSave() { if (!G.teams.length) return; const blob = new Blob([JSON.stringify(Save.make())], { type: 'application/json' }), a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'warlike-partie.json'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
function importSave(file) { const r = new FileReader(); r.onload = () => { let d = null; try { d = JSON.parse(r.result); } catch (e) { } if (!d || !d.state) { alert('Ce fichier n’est pas une sauvegarde de Warlike Tactical.'); return; } Sfx.init(); if (!resumeGame(d)) alert('Sauvegarde illisible : elle vient d’une autre version du jeu.'); }; r.readAsText(file); }
function startGame() {
  const CU = Main.custom || null; Main.custom = null; const demo = CU ? !!CU.rules.observer : params.has('demo') || !!Main.demo;
  if (CU) initGame({ custom: CU, demo, reveal: demo || CU.rules.fog === false, diff: CU.rules.diff || 'normal', seed: +CU.seed || +params.get('seed') || 0, swap: CU.side === 1 }); else {
  const O = { fac: params.has('fac') ? +params.get('fac') : Main.fac, diff: Main.diff, demo, reveal: demo, seed: +params.get('seed') || 0, swap: params.has('swap'), mode: (m => demo && (MISSIONS[m] || m === 'daily' || m === 'campaign') ? 'classic' : m)(params.get('mode') || Main.mode || 'classic'), weather: params.get('weather') || Main.weather || 'clear', theme: params.get('theme') || Main.theme || 'autumn', relief: params.has('relief') ? params.get('relief') !== '0' : Main.relief === 'hills' };
  let daily = null;
  let camp = null;
  if (O.mode === 'campaign') { const P = Prof.data || Prof.load(); if (P.camp.done) { P.camp = campNew(); Prof.save(); } camp = { step: P.camp.step }; O.mode = campMission(P.camp); O.relief = false; }
  if (O.mode === 'daily') { daily = dailySpec(dailyDate()); O.mode = daily.mode; O.seed = daily.seed; O.diff = 'normal'; O.weather = 'clear'; O.theme = 'autumn'; O.relief = false; O.swap = false; modsOpts(O, daily.mods); }
  else if (!demo) modsOpts(O, [...(Main.mods || [])]);
  initGame(O); modsAfter(O.mods || []); G.daily = daily ? { date: daily.date } : null; G.camp = camp; }
  if (CU) { G.mods = []; G.daily = null; G.camp = null; }
  if (params.has('fps')) { UI.showFps = true; $('fps').classList.remove('hidden'); }
  EnvFx.cls = ''; R.miniT = 0; toggleCheat(false); for (const b of document.querySelectorAll('#cheat .on')) b.classList.remove('on');
  G.observer = demo;   // IA contre IA : le joueur regarde, il ne commande pas
  $('obs-note').classList.toggle('hidden', !demo);
  Main.speed = +params.get('speed') || 1;
  $('b-speed').classList.remove('hidden'); $('obs').classList.toggle('hidden', !demo); $('b-speed').textContent = 'Vitesse ×' + Main.speed;
  $('start').classList.add('hidden'); $('end').classList.add('hidden'); $('hud').classList.remove('hidden');
  Main.ended = false; UI.sig = ''; R.miniT = 0; setMode(null);
  if (!demo && G.mods && G.mods.length) say((G.daily ? 'Défi du jour — ' : 'Modificateurs — ') + modsText(G.mods), '');
  if (!demo) { const F = FACTIONS[G.teams[G.view].fac], E = FACTIONS[G.teams[1].fac]; say(G.custom ? 'Bataille personnalisée : ' + FACTIONS[G.teams[0].fac].name + ' contre ' + FACTIONS[G.teams[1].fac].name : G.teams.length > 2 ? 'Escarmouche : quatre camps, chacun pour soi. Vous êtes les bleus.' : G.mode === 'quick' ? 'Combat rapide : huit minutes, le plus de points tenus l’emporte' : 'Vous commandez la ' + F.name + ', face à la ' + E.name, 'good'); }
  if (!Main.running) { Main.running = true; Main.last = performance.now(); requestAnimationFrame(frame); }
}
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.1, (now - Main.last) / 1000); Main.last = now;
  // caméra
  const k = UI.keys, c = G.cam, sp = 900 / c.z * dt, m = UI.mouse; let mx = 0, my = 0;
  if (k.ArrowLeft || k.KeyA) mx--; if (k.ArrowRight || k.KeyD) mx++; if (k.ArrowUp || k.KeyW) my--; if (k.ArrowDown || k.KeyS) my++;
  const fingers = UI.touchT && performance.now() - UI.touchT < 10000;   // on joue au doigt : pas de défilement par les bords, un pointeur oublié en coin ferait dériver la carte
  if (m.in && !fingers && document.hasFocus() && !UI.drag && !UI.pan && !params.has('noedge')) { if (m.x < 5) mx--; else if (m.x > R.w - 5) mx++; if (m.y < 5) my--; else if (m.y > R.h - 5) my++; }
  c.x += mx * sp; c.y += my * sp;
  let n = 0, simMs = 0;
  if (!G.paused && !G.deploy && !Main.testing) { Main.acc += dt * Main.speed; const cap = Math.max(8, Main.speed * 3), t0 = performance.now(); while (Main.acc >= STEP && n < cap) { simStep(STEP); Main.acc -= STEP; n++; } if (n === cap) Main.acc = 0; simMs = performance.now() - t0; }
  perfFrame(dt * 1000, simMs, n);
  draw(); drawMini(dt); updateHud(dt);
  if (G.over && !Main.ended) { Main.ended = true; setTimeout(showEnd, 1800); Save.clear('auto'); }
  // sauvegarde automatique : toutes les 40 s de jeu réel, pour reprendre après une fermeture
  if (!Main.testing && G.teams.length && !G.over && !G.paused && !G.deploy && !params.has('nosave')) { Save.autoT += dt; if (Save.autoT >= 40) { Save.autoT = 0; Save.store('auto'); } }
}
window.addEventListener('load', () => {
  initRender(); initInput();
  for (const b of document.querySelectorAll('.diff button[data-diff]')) b.onclick = () => { Main.diff = b.dataset.diff; for (const o of document.querySelectorAll('.diff button[data-diff]')) o.classList.toggle('on', o === b); };
  const facNote = () => { $('fac-note').textContent = FACTIONS[Main.fac || 0].desc; }; facNote();
  for (const [attr, key] of [['mode', 'mode'], ['wx', 'weather'], ['th', 'theme'], ['rl', 'relief']]) for (const b of document.querySelectorAll('.diff button[data-' + attr + ']')) b.onclick = () => { Main[key] = b.dataset[attr]; for (const o of document.querySelectorAll('.diff button[data-' + attr + ']')) o.classList.toggle('on', o === b); if (attr === 'mode') { $('mode-note').textContent = MODE_NOTES[Main.mode]; startSync(); } };
  for (const k in MISSIONS) MODE_NOTES[k] = MISSIONS[k].brief; MODE_NOTES.daily = dailyText(dailySpec(dailyDate()));
  startSync();
  Main.mods = new Set(); for (const b of document.querySelectorAll('.diff button[data-mod]')) { b.title = MODS[b.dataset.mod].d; b.onclick = () => { const id = b.dataset.mod; if (Main.mods.has(id)) Main.mods.delete(id); else { Main.mods.add(id); const g = MODS[id].grp; if (g) for (const o of [...Main.mods]) if (o !== id && MODS[o].grp === g) Main.mods.delete(o); } for (const o of document.querySelectorAll('.diff button[data-mod]')) o.classList.toggle('on', Main.mods.has(o.dataset.mod)); }; }
  { const ev = envEvent(new Date()), el = $('evt'); if (ev && el) { el.innerHTML = '<b>' + ev.name + '</b> · ' + ev.text + ' <button id="b-evt">Appliquer</button>'; el.classList.remove('hidden'); $('b-evt').onclick = () => { for (const [attr, v] of [['th', ev.set.theme], ['wx', ev.set.weather], ['mode', ev.set.mode]]) { if (!v) continue; const b = document.querySelector('.diff button[data-' + attr + '="' + v + '"]'); if (b) b.click(); } $('b-evt').textContent = 'Appliqué'; }; } }
  $('mode-note').textContent = MODE_NOTES.classic;
  for (const b of document.querySelectorAll('.diff button[data-fac]')) b.onclick = () => { Main.fac = +b.dataset.fac; for (const o of document.querySelectorAll('.diff button[data-fac]')) o.classList.toggle('on', o === b); facNote(); };
  $('b-resume').onclick = () => { const i = Save.latest(); if (!i) return; Sfx.init(); goFull(); if (!resumeGame(Save.read(i.slot))) { alert('Sauvegarde illisible : elle vient d’une autre version du jeu.'); Save.clear(i.slot); refreshResume(); } };
  $('b-save').onclick = saveNow; $('b-export').onclick = exportSave; $('b-import').onclick = () => $('f-import').click(); $('f-import').onchange = e => { const f = e.target.files[0]; if (f) importSave(f); e.target.value = ''; };
  document.addEventListener('visibilitychange', () => { if (document.hidden && !Main.testing && G.teams.length && !G.over && !params.has('nosave')) Save.store('auto'); });   // on quitte l'onglet ou l'application : la partie est mise à l'abri
  refreshResume(); $('ver').textContent = 'version ' + WT_VERSION; profRefresh();
  $('b-start').onclick = () => { Sfx.init(); Main.demo = false; goFull(); startGame(); }; $('b-watch').onclick = () => { Sfx.init(); Main.demo = true; startGame(); };
  $('b-speed').onclick = () => { Main.speed = Main.speed >= (G.observer || (G.cheat && G.cheat.used) ? 8 : 2) ? 1 : Main.speed * 2; $('b-speed').textContent = 'Vitesse ×' + Main.speed; }; $('b-again').onclick = () => startGame();
  Assets.load(p => { $('loadbar').style.width = (p * 100) + '%'; }, () => {
    $('loading').classList.add('hidden'); const b = $('b-start'); b.disabled = false; b.textContent = 'Déployer'; $('b-watch').disabled = false;
    if (params.has('test')) { const sc = document.createElement('script'); sc.src = 'tests/scenarios.js?v=' + Date.now(); sc.onload = () => { if (!params.has('headless')) WT.show(); window.__wtReady = true; }; document.head.appendChild(sc); }   // suite de non-régression
    if (params.has('demo') || params.has('auto')) startGame();
  });
});

// Accueil : selon le mode choisi, certains réglages sont fixés (mission d'événement, défi du jour) ou sans effet (modificateurs en mission).
// Ces lignes sont alors verrouillées et montrent la valeur réellement jouée ; les choix du joueur sont gardés et reviennent dès qu'on change de mode.
function startLocks(mode) {
  const L = {}, MI = MISSIONS[mode], wxBtn = e => { const w = e.weather && e.weather !== 'clear' ? [e.weather] : []; if (e.night === 'night') w.push('night'); return w.length ? w : ['clear']; };
  if (mode === 'daily') { const sp = dailySpec(dailyDate()), o = modsOpts({ mode: sp.mode }, sp.mods), why = 'fixé par le défi du jour';
    L.diff = { v: ['normal'], why }; L.mod = { v: sp.mods, why }; L.rl = { v: [o.relief ? 'hills' : 'flat'], why }; L.th = { v: [o.theme || 'autumn'], why }; L.wx = { v: wxBtn({ weather: o.weather, night: o.night }), why }; return L; }
  if (mode === 'campaign') { L.mod = { v: [], why: 'sans effet en campagne' }; L.rl = { v: ['flat'], why: 'la campagne se joue sur cartes plates' }; return L; }
  if (MI) { L.mod = { v: [], why: 'sans effet en mission' }; if (MI.env) { const why = 'fixé par la mission'; L.th = { v: [MI.env.theme || 'autumn'], why }; L.wx = { v: wxBtn(MI.env), why }; } }
  return L;
}
function startSync() {
  const L = startLocks(Main.mode || 'classic');
  for (const attr of ['diff', 'mod', 'rl', 'th', 'wx']) { const bs = [...document.querySelectorAll('.diff button[data-' + attr + ']')]; if (!bs.length) continue; const row = bs[0].parentElement, k = L[attr];
    row.classList.toggle('locked', !!k); if (k) row.dataset.lock = k.why; else delete row.dataset.lock;
    for (const b of bs) { b.classList.toggle('forced', !!k && k.v.includes(b.dataset[attr])); b.disabled = !!k; } }
}
