'use strict';
// WT.07.A — IA orientée mission. Une mission peut donner à chaque camp une directive : ai(team, S) renvoie
//  { task: 'escort',   units, to }        escorter un convoi jusqu'à un point, par l'itinéraire le moins menacé
//  { task: 'destroy',  target }           détruire un objectif précis
//  { task: 'withdraw', to }               se replier sans s'arrêter pour combattre
//  { task: 'rescue',   units }            aller chercher des blessés ; les infirmiers suivent
//  { task: 'capture',  pts }              prendre plusieurs positions en même temps (rassemblement, puis départ commun)
//  { task: 'defend',   pts | at }         défense prolongée, avec une réserve qui ne s'engage que si la position est menacée
//  { task: 'hunt' }                       chercher l'adversaire là où il a été vu
// Sans directive, l'IA garde son comportement habituel. Rien ici ne modifie les règles du combat ni les forces en présence.
function aiMissionDir(T) { const S = G.mission, M = S && MISSIONS[S.id]; if (!M || !M.ai || G.ablMission || (G.ablMissionP && T.id === 0) || (G.ablMissionE && T.id !== 0)) return null; return M.ai(T.id, S) || null; }
function aiSeen(team, r, x, y) { let n = 0; for (const e of G.units) { if (e.dead || e.down || e.team === team || e.kind === 'struct' && !e.def.weapons.length || e.abandoned || !e.def.weapons || !e.def.weapons.length) continue; if (!(visibleTo(e, team) || (e.everSeen[team] && G.time - e.seenAt[team] < 40))) continue; if (dist(e.x, e.y, x, y) < r) n++; } return n; }
// Itinéraire : direct ou par un point de passage (les points de contrôle), le moins long et le moins menacé d'après ce que le camp a vu.
function aiRoute(team, from, to, veh) {
  const vias = [null].concat(G.points.map(p => ({ x: p.x, y: p.y, name: p.name }))); let best = null, direct = 0;
  { const L = dist(from.x, from.y, to.x, to.y) || 1, px = -(to.y - from.y) / L, py = (to.x - from.x) / L, mx = (from.x + to.x) / 2, my = (from.y + to.y) / 2, off = clamp(L * 0.55, 300, 520);   // deux détours par les flancs, en plus des points de contrôle
    for (const k of [-1, 1]) { const f = nearestFree(Math.floor(clamp(mx + px * off * k, 60, WORLD_W - 60) / CELL), Math.floor(clamp(my + py * off * k, 60, WORLD_H - 60) / CELL), veh); if (f >= 0) vias.push({ x: cellX(f), y: cellY(f), name: k < 0 ? 'le flanc gauche' : 'le flanc droit' }); } }
  for (const v of vias) {
    if (v && (dist(v.x, v.y, to.x, to.y) < 220 || dist(v.x, v.y, from.x, from.y) < 220)) continue;
    const a = findPath(from.x, from.y, v ? v.x : to.x, v ? v.y : to.y, veh), b = v ? findPath(v.x, v.y, to.x, to.y, veh) : []; if (!a || !b) continue;
    const pts = [{ x: from.x, y: from.y }].concat(a, b); let len = 0, danger = 0;   // le chemin est fait de longs segments : on l'échantillonne tous les 140 px
    for (let i = 1; i < pts.length; i++) { const A = pts[i - 1], B = pts[i], l = dist(A.x, A.y, B.x, B.y), n = Math.max(1, Math.ceil(l / 140)); len += l; for (let k = 1; k <= n; k++) danger = Math.max(danger, aiSeen(team, 300, A.x + (B.x - A.x) * k / n, A.y + (B.y - A.y) * k / n)); }
    const score = len + danger * 700; if (!v) direct = danger; if (!best || score < best.score) best = { via: v, len, danger, score }; if (!v && !danger) break;   // route directe sans menace connue : inutile de chercher un détour
  }
  if (best) best.direct = direct; return best;
}
function aiMissionObj(T, D, s, si, cx, cy) {
  const team = T.id, S = G.mission, A = S.ai || (S.ai = {}), hq = teamHQ(team);
  if (D.task === 'withdraw') return { x: D.to.x + (si % 3 - 1) * 46, y: D.to.y + (si % 2 ? 40 : -40), key: 'm:back', mode: 'move' };
  if (D.task === 'destroy' && D.target && !D.target.dead) { const t = D.target, k = t.kind === 'struct' ? '' : ':' + Math.round(t.x / 200) + ':' + Math.round(t.y / 200); return { x: t.x, y: t.y, key: 'm:tgt' + k, free: t.kind !== 'struct' }; }
  if (D.task === 'hunt') { let b = null, bd = 1e9; for (const e of G.units) { if (e.dead || e.team === team || e.kind === 'struct' || e.kind === 'air' || !e.everSeen[team]) continue; const d = dist(e.x, e.y, cx, cy) + (visibleTo(e, team) ? 0 : 300); if (d < bd) { bd = d; b = e; } } if (!b && D.near) { const k = Math.floor(G.time / 25) + si, a = k * 2.4; return { x: D.near.x + Math.cos(a) * 170, y: D.near.y + Math.sin(a) * 130, key: 'm:search:' + k, free: true }; }   // personne en vue : on fouille le secteur, un nouveau point toutes les 25 s
    return b ? { x: b.x, y: b.y, key: 'm:hunt:' + Math.round(b.x / 240) + ':' + Math.round(b.y / 240), free: true } : null; }
  if (D.task === 'rescue') { const w = D.units.filter(u => !u.dead && u.down); if (!w.length) return null; const m = coordMid(w); return { x: m.x, y: m.y, key: 'm:res' }; }
  if (D.task === 'escort') { const v = D.units.filter(u => !u.dead); if (!v.length) return null; const m = coordMid(v), g = A.goal || D.to, a = Math.atan2(g.y - m.y, g.x - m.x), sd = (si % 2 ? 1 : -1) * (si > 1 ? 110 : 0);
    const x = m.x + Math.cos(a) * 190 - Math.sin(a) * sd, y = m.y + Math.sin(a) * 190 + Math.cos(a) * sd; return { x, y, key: 'm:esc:' + Math.round(x / 150) + ':' + Math.round(y / 150), free: true }; }
  if (D.task === 'defend') {
    const at = D.at || G.points[D.pts[si % D.pts.length]], n = T.squads.length, res = D.reserve && n >= 2 && si === n - 1;
    if (!res) return { x: at.x, y: at.y, key: 'm:def' + (D.at ? '' : D.pts[si % D.pts.length]) };
    // la réserve attend en retrait, côté poste de commandement, et ne monte que si la position est contestée ou débordée
    const en = aiSeen(team, 230, at.x, at.y), fr = G.units.filter(u => !u.dead && !u.down && u.team === team && u.kind !== 'struct' && dist(u.x, u.y, at.x, at.y) < 200).length;
    if (en >= 3 && en > fr * 0.6) A.resT = G.time + 25; if (G.time < (A.resT || 0)) { if (!A.resSaid) { A.resSaid = 1; T.reserveUsed = (T.reserveUsed || 0) + 1; } return { x: at.x, y: at.y, key: 'm:def-r' }; }
    A.resSaid = 0; const a = hq ? Math.atan2(hq.y - at.y, hq.x - at.x) : 0; return { x: at.x + Math.cos(a) * 230, y: at.y + Math.sin(a) * 230, key: 'm:res-wait', free: true };
  }
  if (D.task === 'capture') {
    const todo = D.pts.filter(i => G.points[i].owner !== team), list = todo.length ? todo : D.pts, sq = T.squads;
    // chaque escouade a sa position ; s'il y a moins d'escouades que de positions, on prend d'abord les plus proches du poste de commandement
    const order = list.slice().sort((a, b) => hq ? dist(G.points[a].x, G.points[a].y, hq.x, hq.y) - dist(G.points[b].x, G.points[b].y, hq.x, hq.y) : 0), pi = order[si % order.length], p = G.points[pi];
    if (sq.length < 2 || order.length < 2 || A.go === list.join()) return { x: p.x, y: p.y, key: p.name };
    const a = Math.atan2(cy - p.y, cx - p.x), rx = p.x + Math.cos(a) * 250, ry = p.y + Math.sin(a) * 250; s.mReady = dist(cx, cy, p.x, p.y) < 330;
    const use = sq.slice(0, Math.max(order.length, 1)), ready = use.filter(q => q.mReady).length; if (ready && !A.readyT) A.readyT = G.time;
    if (ready >= Math.min(use.length, order.length) || (A.readyT && G.time - A.readyT > 70)) { A.go = list.join(); A.readyT = 0; T.syncs = (T.syncs || 0) + 1; return { x: p.x, y: p.y, key: p.name }; }
    return s.mReady ? { x: cx, y: cy, key: 'm:wait' + pi, free: true, stay: true } : { x: rx, y: ry, key: 'm:rally' + pi, free: true };
  }
  return null;
}
// Repli : l'escouade marche sans chercher le combat ; les isolés font de même.
function aiMissionMove(s, q, obj) {
  if (q && q.aiKey !== obj.key) { const lv = q.members.filter(u => !u.dead && !u.down); for (const u of lv) { u.rest = false; u.holdPos = false; } if (lv.length) { squadAdvance(q, obj.x, obj.y, 'move'); q.aiKey = obj.key; q.resting = false; } }
  s.units.forEach((u, i) => { if (u.down || u.def.kamikaze || u.def.orbit || (q && u.sq === q)) return; const o = u.order; if (o && o.key === obj.key) return; if (dist(u.x, u.y, obj.x, obj.y) < 110) return; orderMove(u, obj.x + ((i % 5) - 2) * 22, obj.y + ((i % 3) - 1) * 22, 'move'); if (u.order) u.order.key = obj.key; });
}
// Tâches qui ne passent pas par les escouades : véhicules du convoi, isolés à replier, conservation des forces.
function aiMissionTick(T, D, mine) {
  const team = T.id, S = G.mission, A = S.ai || (S.ai = {});
  if (D.conserve !== false && T.squads.length >= 2) for (const s of T.squads) {   // conservation des forces : une escouade réduite à presque rien rejoint la plus proche plutôt que de mourir seule
    const live = s.units.filter(u => !u.down); s.n0 = Math.max(s.n0 || 0, live.length); if (live.length > 2 || live.length >= s.n0 * 0.4 || s.cx === undefined) continue;
    const o = T.squads.filter(x => x !== s && x.cx !== undefined && x.units.length > 2).sort((a, b) => dist(a.cx, a.cy, s.cx, s.cy) - dist(b.cx, b.cy, s.cx, s.cy))[0]; if (!o) continue;
    for (const u of s.units) { u.squad = o; o.units.push(u); if (u.sq && o.q && u.sq !== o.q && u.kind !== 'air') joinSquad(o.q, u); } s.units = []; T.merges = (T.merges || 0) + 1; }
  if (D.task === 'withdraw') { for (const u of mine) { if (u.kind === 'struct' || u.kind === 'air' || u.squad && !u.squad.dead || u.inV || u.abandoned || u.busy || u.aid || u.carry) continue; if (u.order && u.order.key === 'm:back') continue; if (dist(u.x, u.y, D.to.x, D.to.y) < 130) continue; orderMove(u, D.to.x + rand(-50, 50), D.to.y + rand(-50, 50), 'move'); if (u.order) u.order.key = 'm:back'; } return; }
  if (D.task !== 'escort') return;
  const veh = D.units.filter(u => !u.dead && !u.abandoned && !u.immob && !u.dry && !u.noDrv); if (!veh.length) return; const m = coordMid(veh);
  if (!A.routeT || G.time >= A.routeT) { A.routeT = G.time + 20; if (!A.passed) { const r = aiRoute(team, m, D.to, true); const nv = r && r.via ? r.via : null; if ((nv && nv.name) !== (A.via && A.via.name)) { A.via = nv; A.issued = ''; T.reroutes = (T.reroutes || 0) + (A.routed ? 1 : 0); } A.routed = 1; A.danger = r ? r.danger : 0; } }
  if (A.via && dist(m.x, m.y, A.via.x, A.via.y) < 200) { A.passed = 1; A.via = null; A.issued = ''; }
  const goal = A.via || D.to; A.goal = { x: goal.x, y: goal.y };
  const lead = veh.slice().sort((a, b) => dist(a.x, a.y, goal.x, goal.y) - dist(b.x, b.y, goal.x, goal.y))[0], threat = aiSeen(team, 470, lead.x, lead.y), dl = dist(lead.x, lead.y, goal.x, goal.y);
  const armed = mine.filter(u => u.kind !== 'struct' && u.kind !== 'air' && !D.units.includes(u) && u.def.weapons.length && !u.abandoned), esc = armed.filter(u => dist(u.x, u.y, lead.x, lead.y) < 420 && dist(u.x, u.y, goal.x, goal.y) < dl + 30).length, need = Math.min(4, Math.floor(armed.length * 0.4));   // l'escorte compte si elle est devant ou à hauteur de la tête
  // le convoi ne roule qu'avec son escorte : si elle est distancée, il l'attend
  if (esc < need) { if (!A.waitEsc) { A.waitEsc = 1; T.waits = (T.waits || 0) + 1; for (const v of veh) orderStop(v); A.issued = ''; } return; } A.waitEsc = 0;
  if (threat && G.time > (A.haltUntil || 0) && !A.halt) { A.halt = 1; A.haltUntil = G.time + 30; T.halts = (T.halts || 0) + 1; for (const v of veh) orderStop(v); A.issued = ''; }   // menace sur la route : le convoi s'arrête, l'escorte passe devant
  if (A.halt) { if ((!threat && esc >= 2) || G.time > A.haltUntil) { A.halt = 0; A.haltUntil = G.time + 20; } else return; }
  const key = Math.round(goal.x) + ':' + Math.round(goal.y) + ':' + veh.length; if (A.issued !== key || veh.every(v => !v.path && !v.want && dist(v.x, v.y, goal.x, goal.y) > 150)) { A.issued = key; convoyMove(veh, goal.x, goal.y); let sp = 1e9; for (const u of armed) if (u.kind === 'inf') sp = Math.min(sp, u.def.speed * 0.8); for (const v of veh) if (v.order && sp < 1e9) { v.order.convoy = true; v.order.spd = Math.min(v.order.spd || 1e9, sp); } }   // à l'allure des fantassins   // réorganisé après chaque perte : la colonne se reforme avec ce qui roule
}
