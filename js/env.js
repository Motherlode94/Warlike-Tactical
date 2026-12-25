'use strict';
// WT.ENV — Environnement : météo, intensité, jour et nuit. Un seul état (G.env), des effets chiffrés, un rendu réglable.
// Effets de simulation : portée de vue, coût des déplacements en souffle, allure de l'infanterie. Rien d'autre.
// veh : allure des véhicules ; grip : adhérence (braquage et dérapage) ; spd : allure des fantassins
const ENV_WX = { clear: { n: 'Clair', vis: 1, cost: 1, spd: 1, veh: 1, grip: 1 }, mist: { n: 'Brouillard', vis: 0.8, cost: 1, spd: 1, veh: 1, grip: 1 }, rain: { n: 'Pluie', vis: 0.9, cost: 1.1, spd: 1, veh: 0.92, grip: 0.8 }, snow: { n: 'Neige', vis: 0.85, cost: 1.2, spd: 0.92, veh: 0.84, grip: 0.65 }, storm: { n: 'Tempête de neige', vis: 0.6, cost: 1.35, spd: 0.84, veh: 0.74, grip: 0.55 } };
// Terrains : habillage du sol et de la végétation, avec un effet de jeu modeste et chiffré. L'hiver, lui, vient de la météo (neige, tempête).
// recov : récupération du souffle (chaleur) ; dust : un véhicule en mouvement se repère de plus loin (poussière)
const ENV_THEME = { autumn: { n: 'Automne', cost: 1, veh: 1, vis: 1, recov: 1, dust: 0, grip: 1 }, summer: { n: 'Été', cost: 1.22, veh: 1, vis: 1, recov: 0.75, dust: 0.12, grip: 1 }, mud: { n: 'Printemps boueux', cost: 1.12, veh: 0.85, vis: 1, recov: 1, dust: 0, grip: 0.85 }, desert: { n: 'Désert', cost: 1.3, veh: 0.95, vis: 1.08, recov: 0.7, dust: 0.3, grip: 1 } };
const ENV_NIGHT = 0.35, ENV_PERIOD = 480;   // la nuit retire 35 % de portée de vue ; un cycle complet dure huit minutes
function envSet(wx, night, k, theme) { if (wx === 'night') { wx = 'clear'; night = 'night'; } if (!ENV_WX[wx]) wx = 'clear'; G.env = { wx, k: k > 0 ? +k : 1, night: night === 'night' || night === 'cycle' ? night : 'day', theme: ENV_THEME[theme] ? theme : 'autumn' }; G.weather = wx; G.night = G.env.night === 'night'; envTick(); }
function envSnowy() { return !!(G.env && (G.env.wx === 'snow' || G.env.wx === 'storm')) || G.weather === 'snow'; }
function envTick() {
  const E = G.env; if (!E) return; const W = ENV_WX[E.wx], k = E.k, TH = ENV_THEME[E.theme] || ENV_THEME.autumn;
  G.nightK = E.night === 'night' ? 1 : E.night === 'cycle' ? 0.5 - 0.5 * Math.cos(2 * Math.PI * (G.time || 0) / ENV_PERIOD) : 0;   // le cycle part du plein jour
  G.visMul = Math.max(0.3, 1 - (1 - W.vis) * k) * (1 - ENV_NIGHT * G.nightK) * TH.vis; G.envCost = (1 + (W.cost - 1) * k) * TH.cost; G.envSpd = Math.max(0.6, 1 - (1 - W.spd) * k); G.envVeh = TH.veh * Math.max(0.5, 1 - (1 - W.veh) * k); G.envGrip = Math.max(0.4, 1 - (1 - W.grip) * k) * TH.grip; G.envRecov = TH.recov; G.envDust = TH.dust;
}
function envTheme() { return G.env && ENV_THEME[G.env.theme] ? G.env.theme : 'autumn'; }
function envText() { const E = G.env; if (!E) return ''; const W = ENV_WX[E.wx]; return (E.theme && E.theme !== 'autumn' ? ENV_THEME[E.theme].n + ' · ' : '') + W.n + (E.k > 1.2 ? ' forte' : E.k < 0.8 ? ' légère' : '') + (E.night === 'cycle' ? (G.nightK > 0.6 ? ' · nuit' : G.nightK > 0.3 ? ' · crépuscule' : ' · jour') + ' (cycle)' : E.night === 'night' ? ' · nuit' : '') + ' · vue × ' + G.visMul.toFixed(2); }
// ---- Calendrier d'événements (côté Tactical) : simple proposition à l'accueil, d'après la date de l'appareil. Rien n'est imposé, rien n'est exclusif, aucun serveur. ----
const ENV_EVENTS = [
  { id: 'noel', name: 'Noël', text: 'opération hivernale « Convoi de Noël »', from: [12, 15], to: [12, 30], set: { mode: 'm_ev_noel' } },
  { id: 'nouvel_an', name: 'Nouvel An', text: 'opération spéciale « Minuit moins une »', from: [12, 31], to: [1, 7], set: { mode: 'm_ev_an' } },
  { id: 'printemps', name: 'Printemps', text: 'opération sous la pluie « Dégel »', from: [3, 20], to: [4, 20], set: { mode: 'm_ev_printemps' } },
  { id: 'ete', name: 'Été', text: 'campagne désertique « Rose des sables »', from: [6, 21], to: [8, 31], set: { mode: 'm_ev_ete' } },
  { id: 'halloween', name: 'Halloween', text: 'opération nocturne « Nuit sans lune »', from: [10, 24], to: [11, 2], set: { mode: 'm_ev_halloween' } },
];
function envEvent(d) { const k = (d.getMonth() + 1) * 100 + d.getDate(); for (const ev of ENV_EVENTS) { const a = ev.from[0] * 100 + ev.from[1], b = ev.to[0] * 100 + ev.to[1]; if (a <= b ? k >= a && k <= b : k >= a || k <= b) return ev; } return null; }
// ---- Rendu ----
const EnvFx = { low: false, cls: '', nite: null, t: 0 };
function envFxLoad() { try { EnvFx.low = localStorage.getItem('warlike.fx') === 'low'; } catch (e) { } if (typeof document !== 'undefined') document.body.classList.toggle('fx-low', EnvFx.low); }
function envFxSet(low) { EnvFx.low = !!low; try { localStorage.setItem('warlike.fx', low ? 'low' : 'full'); } catch (e) { } document.body.classList.toggle('fx-low', EnvFx.low); EnvFx.cls = ''; }
function envOverlay() {   // classes de l'habillage météo et voile de nuit ; appelé à chaque image, ne touche le document que si quelque chose change
  const el = document.getElementById('wx'), nt = document.getElementById('wxn'); if (!el || !G.env) return; const E = G.env, canvasNight = !EnvFx.low;
  const cls = 'wx-' + E.wx + (E.k > 1.2 ? ' heavy' : E.k < 0.8 ? ' light' : ''); if (cls !== EnvFx.cls) { EnvFx.cls = cls; el.className = cls; }
  if (nt) { const a = canvasNight ? 0 : Math.round((G.nightK || 0) * 42) / 100; if (nt._a !== a) { nt._a = a; nt.style.opacity = a; } }
}
// Nuit : voile sombre dessiné au quart de la résolution, percé d'un halo autour de ce qui éclaire (unités visibles, bâtiments du camp, incendies)
function envNight() {
  const nk = G.nightK || 0; if (nk < 0.03 || EnvFx.low || !R.ctx) return; const w = Math.ceil(R.w / 4), h = Math.ceil(R.h / 4); let c = EnvFx.nite; if (!c || c.width !== w || c.height !== h) { c = EnvFx.nite = document.createElement('canvas'); c.width = w; c.height = h; }
  const g = c.getContext('2d'), z = G.cam.z, ox = R.w / 2 - G.cam.x * z, oy = R.h / 2 - G.cam.y * z; g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, w, h); g.fillStyle = 'rgba(6,12,38,' + (0.56 * nk).toFixed(3) + ')'; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'destination-out';
  const hole = (x, y, r, a) => { const sx = (x * z + ox) / 4, sy = (y * z + oy) / 4, sr = r * z / 4; if (sx < -sr || sy < -sr || sx > w + sr || sy > h + sr) return; const gr = g.createRadialGradient(sx, sy, sr * 0.15, sx, sy, sr); gr.addColorStop(0, 'rgba(0,0,0,' + a + ')'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.beginPath(); g.arc(sx, sy, sr, 0, 6.283); g.fill(); };
  for (const u of G.units) { if (u.dead || u.inV || u.inTent) continue; const mine = u.team === G.view || G.observer || G.reveal; if (!mine && !(u.seenAt && G.time - u.seenAt[G.view] < 0.7)) continue;
    if (u.kind === 'struct') { if (mine && !u.def.mine) hole(u.x, u.y, u.def.hq ? 230 : 130, 0.85); } else if (u.kind === 'veh') hole(u.x + Math.cos(u.ang || 0) * 45, u.y + Math.sin(u.ang || 0) * 45, 135, 0.8); else if (u.kind === 'inf') hole(u.x, u.y, 62, 0.6); }
  for (const f of G.fires || []) hole(f.x, f.y, 110, 0.9);
  const ctx = R.ctx; ctx.save(); ctx.setTransform(R.dpr, 0, 0, R.dpr, 0, 0); ctx.imageSmoothingEnabled = true; ctx.drawImage(c, 0, 0, R.w, R.h); ctx.restore();
}
// Neige posée sur les toits, les arbres et le reste du décor
function envSnowObs(ctx, o) {
  ctx.save();
  if (o.type === 'building') { const x = o.bx * CELL, y = o.by * CELL, w = o.bw * CELL, h = o.bh * CELL, sd = k => Math.abs(Math.sin((o.seed || 1) * 37 + k * 9.1)); ctx.fillStyle = 'rgba(240,244,248,0.8)'; ctx.fillRect(x + 4, y + 4, w - 8, h - 8); ctx.fillStyle = 'rgba(150,162,176,0.35)'; for (let k = 0; k < 3; k++) ctx.fillRect(x + 6 + sd(k) * (w - 30), y + 6 + sd(k + 4) * (h - 16), 10 + sd(k + 7) * 14, 3); }
  else if (o.type !== 'tree' && o.type !== 'struct' && o.x !== undefined) { ctx.fillStyle = 'rgba(244,247,250,0.6)'; ctx.beginPath(); ctx.ellipse(o.x, o.y - 2, 8, 5, 0, 0, 6.283); ctx.fill(); }
  ctx.restore();
}
function envSnowTree(ctx, o, fade) { const r = (o.rad || 24); ctx.save(); ctx.globalAlpha = fade ? 0.25 : 0.72; ctx.fillStyle = '#f2f5f8'; for (let k = 0; k < 4; k++) { const a = k * 1.7 + (o.x % 7), d = r * 0.36; ctx.beginPath(); ctx.ellipse(o.x + Math.cos(a) * d - r * 0.08, o.y + Math.sin(a) * d - r * 0.12, r * 0.36, r * 0.26, a, 0, 6.283); ctx.fill(); } ctx.restore(); }
if (typeof document !== 'undefined') { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', envFxLoad); else envFxLoad(); }
