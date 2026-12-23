'use strict';
// ============================================================
//  Boucle principale
// ============================================================
const Main = { last: 0, acc: 0, diff: 'normal', running: false, ended: false, speed: 1 };
const STEP = 1 / 30;
const params = new URLSearchParams(location.search);

function startGame() {
  const demo = params.has('demo');
  initGame({ diff: Main.diff, demo, reveal: demo, seed: +params.get('seed') || 0, swap: params.has('swap') });
  Main.speed = +params.get('speed') || 1;
  $('start').classList.add('hidden'); $('end').classList.add('hidden'); $('hud').classList.remove('hidden');
  Main.ended = false; UI.sig = ''; R.miniT = 0; setMode(null);
  if (!demo) { const F = FACTIONS[G.view], E = FACTIONS[1 - G.view]; say('Vous commandez la ' + F.name + ', face à la ' + E.name, 'good'); }
  if (!Main.running) { Main.running = true; Main.last = performance.now(); requestAnimationFrame(frame); }
}
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.1, (now - Main.last) / 1000); Main.last = now;
  // caméra
  const k = UI.keys, c = G.cam, sp = 900 / c.z * dt, m = UI.mouse; let mx = 0, my = 0;
  if (k.ArrowLeft || k.KeyA) mx--; if (k.ArrowRight || k.KeyD) mx++; if (k.ArrowUp || k.KeyW) my--; if (k.ArrowDown || k.KeyS) my++;
  if (m.in && document.hasFocus() && !UI.drag && !UI.pan && !params.has('noedge')) { if (m.x < 5) mx--; else if (m.x > R.w - 5) mx++; if (m.y < 5) my--; else if (m.y > R.h - 5) my++; }
  c.x += mx * sp; c.y += my * sp;
  if (!G.paused) { Main.acc += dt * Main.speed; let n = 0; while (Main.acc >= STEP && n < 8) { simStep(STEP); Main.acc -= STEP; n++; } if (n === 8) Main.acc = 0; }
  draw(); drawMini(dt); updateHud(dt);
  if (G.over && !Main.ended) { Main.ended = true; setTimeout(showEnd, 1800); }
}
window.addEventListener('load', () => {
  initRender(); initInput();
  for (const b of document.querySelectorAll('.diff button')) b.onclick = () => { Main.diff = b.dataset.diff; for (const o of document.querySelectorAll('.diff button')) o.classList.toggle('on', o === b); };
  $('b-start').onclick = () => { Sfx.init(); startGame(); }; $('b-again').onclick = () => startGame();
  Assets.load(p => { $('loadbar').style.width = (p * 100) + '%'; }, () => {
    $('loading').classList.add('hidden'); const b = $('b-start'); b.disabled = false; b.textContent = 'Déployer';
    if (params.has('demo') || params.has('auto')) startGame();
  });
});
