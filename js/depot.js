'use strict';
// WT.04d — dépôts avancés et transferts. Un dépôt avancé est une structure construite par le génie : il part vide, se remplit par transfert
// depuis le poste de commandement, puis recomplète les munitions des unités proches et sert de point de rechargement aux camions.
// Le grand livre logistique reste équilibré : un transfert est une livraison (côté camion) et une entrée (côté dépôt).
const STORE = { max: 1200, reach: 150, low: 0.35, rate: 0.12 };
function isDepot(e) { return !!(e.def.depot || e.def.store); }
function depotMax(d) { return d.def.store ? STORE.max : DEPOT.max; }
// Le dépôt avancé recomplète les munitions autour de lui, sur son stock
function storeTick(u, dt) {
  u.roleT -= dt; if (u.roleT > 0) return; u.roleT = 0.5; depotInit(u); if (u.stock <= 0) return; const L = logLed(u.team), T = G.teams[u.team];
  forNear(u.x, u.y, STORE.reach, e => {
    if (e.team !== u.team || e.dead || e.down || e === u || !e.def.ammo || e.ammo >= e.def.ammo || e.def.supply || u.stock <= 0 || dist(u.x, u.y, e.x, e.y) > STORE.reach) return;
    const give = Math.min(e.def.ammo - e.ammo, Math.max(10, e.def.ammo * STORE.rate), u.stock); e.ammo += give; u.stock -= give; e.resupT = G.time; restock(e); L.loaded += give; L.given += give; T.logAmmo = (T.logAmmo || 0) + give; T.storeGiven = (T.storeGiven || 0) + give; });
}
// Où un camion recharge : le dépôt garni le plus proche ; pour un transfert, toujours le poste de commandement
function logDepot(u) {
  const hq = teamHQ(u.team, u); if (u.xfer || G.ablStore) return hq; let best = hq, bd = hq ? dist(u.x, u.y, hq.x, hq.y) : 1e9;
  for (const e of G.units) { if (e.dead || e.team !== u.team || !e.def.store || e.site || !(e.stock > 60)) continue; const d = dist(u.x, u.y, e.x, e.y); if (d < bd - 80) { bd = d; best = e; } }
  return best;
}
function storesLow(team) { return G.units.filter(e => !e.dead && e.team === team && e.def.store && !e.site && depotInit(e).stock < STORE.max * STORE.low && !G.units.some(t => !t.dead && t.team === team && t.xfer === e)); }
// Transfert : le camion porte une cargaison jusqu'au dépôt désigné et l'y décharge (un voyage par ordre)
function xferSet(u, store) { if (!u.def.supply || !store || store.dead || !store.def.store || store.team !== u.team || store.site) return false; if (u.job) logDrop(u, 0); u.xfer = store; u.returning = false; u.post = null; u.xferT = 0; return true; }
function xferThink(u) {
  const s = u.xfer; if (!s || s.dead || s.team !== u.team) { u.xfer = null; return false; }
  const d = dist(u.x, u.y, s.x, s.y);
  if (u.cargo <= 2 && d >= 140) return false;   // parti à vide : il charge d'abord au poste de commandement, puis vient
  if (d < 140) { depotInit(s); const q = Math.min(u.cargo, STORE.max - s.stock, u.def.cargo * 0.25); if (q > 0.5) { u.cargo -= q; s.stock += q; const L = logLed(u.team); L.given += q; L.in += q; G.teams[u.team].xferQty = (G.teams[u.team].xferQty || 0) + q; return true; }
    u.xfer = null; G.teams[u.team].xfers = (G.teams[u.team].xfers || 0) + 1; logSay(u, 'transfert terminé au dépôt avancé (' + Math.round(s.stock) + '/' + STORE.max + ')', 'good'); return false; }
  if (G.time > (u.xferT || 0)) { u.xferT = G.time + 2.5; orderMove(u, s.x + (u.x - s.x) / d * 90, s.y + (u.y - s.y) / d * 90); }
  return true;
}
// Automatique : un camion libre et chargé part garnir un dépôt avancé tombé sous 35 %
function xferAuto(u) { const T = G.teams[u.team]; if (u.job || u.xfer || u.returning || u.logAuto === false || T.logAutoOff || u.cargo < u.def.cargo * 0.6 || G.time < u.manualT) return false; const low = storesLow(u.team).sort((a, b) => dist(a.x, a.y, u.x, u.y) - dist(b.x, b.y, u.x, u.y))[0]; if (!low) return false; u.xfer = low; u.xferT = 0; T.xferAuto = (T.xferAuto || 0) + 1; logSay(u, 'part garnir le dépôt avancé'); return true; }
function drawDepot(ctx, u) {
  const x = u.x, y = u.y, w = 66, h = 42; ctx.save(); ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.fillRect(x - w / 2 + 3, y - h / 2 + 4, w, h);
  ctx.fillStyle = '#6b5a3a'; ctx.fillRect(x - w / 2, y - h / 2, w, h); ctx.strokeStyle = '#2a2114'; ctx.lineWidth = 1.5; ctx.strokeRect(x - w / 2, y - h / 2, w, h);
  const k = u.site ? 0 : clamp((u.stock || 0) / STORE.max, 0, 1), n = Math.ceil(k * 8);
  for (let i = 0; i < 8; i++) { const cx = x - w / 2 + 6 + (i % 4) * 14, cy = y - h / 2 + 6 + Math.floor(i / 4) * 16; ctx.fillStyle = i < n ? (i % 3 === 2 ? '#7a2f24' : '#5d6b3c') : 'rgba(0,0,0,0.25)'; ctx.fillRect(cx, cy, 11, 12); ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 1; ctx.strokeRect(cx, cy, 11, 12); }
  ctx.fillStyle = TEAM_COLORS[u.team]; ctx.fillRect(x + w / 2 - 12, y - h / 2 - 9, 10, 7); ctx.strokeStyle = '#111'; ctx.strokeRect(x + w / 2 - 12, y - h / 2 - 9, 10, 7); ctx.beginPath(); ctx.moveTo(x + w / 2 - 13, y - h / 2 - 9); ctx.lineTo(x + w / 2 - 13, y - h / 2 + 4); ctx.stroke();
  if (u.team === G.view && !u.site) { ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.75)'; const t = Math.round(u.stock || 0) + '/' + STORE.max; ctx.strokeText(t, x, y + h / 2 + 9); ctx.fillStyle = k < STORE.low ? '#ffb347' : '#e8e4d8'; ctx.fillText(t, x, y + h / 2 + 9); }
  ctx.restore();
}
