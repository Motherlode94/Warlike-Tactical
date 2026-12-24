// ---------- Sauvegarde et reprise intégrale d'une partie ----------
// Tout l'état de la simulation (G) et de la carte (World) est copié tel quel, références comprises.
// Le sol n'est pas enregistré comme image : la carte est régénérée depuis sa graine, puis les traces (cratères, tranchées, épaves…) sont rejouées.
const Save = { VERSION: 3, KEY: 'warlike.save.', replaying: false, autoT: 0 };
const DECAL_FNS = ['paintCrater', 'paintScorch', 'paintRubble', 'paintDebris', 'paintTrench', 'paintPlank', 'paintTrack', 'paintWreck'];
for (const n of DECAL_FNS) { const f = window[n]; if (typeof f !== 'function') continue; const w = function (...a) { if (!Save.replaying && World.decals && World.decals.length < 8000) World.decals.push([n, a]); return f.apply(this, a); }; w.orig = f; window[n] = w; }

Save.b64 = v => { const b = new Uint8Array(v.buffer, v.byteOffset, v.byteLength); let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s); };
Save.unb64 = (name, s) => { const bin = atob(s), b = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i); const C = window[name] || Uint8Array; return new C(b.buffer, 0, b.byteLength / C.BYTES_PER_ELEMENT); };
Save.skip = v => (typeof Node !== 'undefined' && v instanceof Node) || (typeof CanvasRenderingContext2D !== 'undefined' && v instanceof CanvasRenderingContext2D) || (typeof ImageBitmap !== 'undefined' && v instanceof ImageBitmap);

// Copie d'un graphe d'objets : chaque objet reçoit un numéro, les références deviennent {$r: numéro}
Save.snap = function (root) {
  const ids = new Map(), objs = [];
  const enc = v => {
    if (v === undefined || typeof v === 'function') return undefined;
    if (v === null || typeof v !== 'object') { if (typeof v === 'number' && !isFinite(v)) return { $n: String(v) }; return v; }
    if (ids.has(v)) return { $r: ids.get(v) };
    if (Save.skip(v)) return null;
    const id = objs.length; ids.set(v, id); objs.push(null); let rec;
    if (Array.isArray(v)) { const a = new Array(v.length); for (let i = 0; i < v.length; i++) { const e = enc(v[i]); a[i] = e === undefined ? null : e; } rec = { a }; }
    else if (ArrayBuffer.isView(v)) rec = { t: v.constructor.name, d: Save.b64(v) };
    else if (v instanceof Map) rec = { m: [...v].map(([k, x]) => [enc(k), enc(x)]) };
    else if (v instanceof Set) rec = { s: [...v].map(enc) };
    else { const o = {}; let unit = false; for (const k in v) { if (k === 'def' && typeof v.type === 'string' && UNITS[v.type] === v.def) { unit = true; continue; } const e = enc(v[k]); if (e !== undefined) o[k] = e; } rec = unit ? { o, u: 1 } : { o }; }
    objs[id] = rec; return { $r: id };
  };
  return { root: enc(root), objs };
};
Save.unsnap = function (data) {
  const objs = data.objs, live = new Array(objs.length);
  for (let i = 0; i < objs.length; i++) { const r = objs[i]; live[i] = r.a ? new Array(r.a.length) : r.t ? Save.unb64(r.t, r.d) : r.m ? new Map() : r.s ? new Set() : {}; }
  const dec = e => (e && typeof e === 'object') ? ('$r' in e ? live[e.$r] : '$n' in e ? Number(e.$n) : e) : e;
  for (let i = 0; i < objs.length; i++) { const r = objs[i], L = live[i];
    if (r.a) for (let k = 0; k < r.a.length; k++) L[k] = dec(r.a[k]);
    else if (r.m) for (const [k, x] of r.m) L.set(dec(k), dec(x));
    else if (r.s) for (const x of r.s) L.add(dec(x));
    else if (r.o) { for (const k in r.o) L[k] = dec(r.o[k]); if (r.u) L.def = UNITS[L.type]; } }
  return dec(data.root);
};

Save.make = function () {
  const W = {}; for (const k in World) if (k !== 'ground' && k !== 'gctx') W[k] = World[k];
  const st = Save.snap({ G, W });
  return { v: Save.VERSION, game: WT_VERSION, when: Date.now(), time: G.time, mode: G.mode, teams: G.teams.length, units: G.units.filter(u => !u.dead).length, observer: !!G.observer, speed: (typeof Main !== 'undefined' && Main.speed) || 1, state: st };
};
Save.apply = function (data) {
  if (!data || data.v !== Save.VERSION) throw new Error('Sauvegarde d’une autre version du jeu');
  const st = Save.unsnap(data.state), g = st.G, w = st.W;
  Save.replaying = true;
  try {
    G.weather = g.weather; G.env = g.env;   // le sol enneigé se repeint d'après la météo de la partie rechargée
    genMap(g.seed, g.teams.length, g.mapKind ? g.mapKind : typeof MISSIONS !== 'undefined' && MISSIONS[g.mode] ? MISSIONS[g.mode].map : g.custom ? g.custom.map : undefined);   // sol de base, identique puisque la carte vient de sa graine
    for (const k in w) { const cur = World[k], nv = w[k]; if (ArrayBuffer.isView(cur) && ArrayBuffer.isView(nv) && cur.length === nv.length) cur.set(nv); else World[k] = nv; }
    for (const d of World.decals || []) { const f = window[d[0]]; if (f && f.orig) { try { f.orig.apply(null, d[1]); } catch (e) { } } }   // traces rejouées dans l'ordre
  } finally { Save.replaying = false; }
  for (const k of Object.keys(G)) delete G[k]; Object.assign(G, g);
  if (G.env && !G.env.theme) G.env.theme = 'autumn';
  if (!G.env) envSet(G.weather || 'clear', G.night ? 'night' : 'day', 1);   // sauvegarde d'avant la 0.17 : météo reconstituée
  for (const u of G.units) if (u.def && u.def.fuel && u.fuel === undefined) u.fuel = u.def.fuel;   // sauvegarde d'avant le carburant : réservoirs pleins
  World.navDirty = true; rebuildNav();
  return data;
};
Save.store = function (slot) { try { localStorage.setItem(Save.KEY + slot, JSON.stringify(Save.make())); return true; } catch (e) { return false; } };
Save.info = function (slot) { try { const s = localStorage.getItem(Save.KEY + slot); if (!s) return null; const m = /^\{"v":(\d+),(?:"game":"[^"]*",)?"when":(\d+),"time":([\d.]+),"mode":"([a-z]*)","teams":(\d+),"units":(\d+)/.exec(s.slice(0, 200)); return m && +m[1] === Save.VERSION ? { when: +m[2], time: +m[3], mode: m[4], teams: +m[5], units: +m[6], size: s.length } : null; } catch (e) { return null; } };
Save.read = function (slot) { const s = localStorage.getItem(Save.KEY + slot); return s ? JSON.parse(s) : null; };
Save.clear = function (slot) { try { localStorage.removeItem(Save.KEY + slot); } catch (e) { } };
// La plus récente des deux : celle faite à la main, ou l'automatique
Save.latest = function () { const a = Save.info('auto'), m = Save.info('manuel'); if (!a && !m) return null; const slot = !m || (a && a.when > m.when) ? 'auto' : 'manuel'; return Object.assign({ slot }, slot === 'auto' ? a : m); };
