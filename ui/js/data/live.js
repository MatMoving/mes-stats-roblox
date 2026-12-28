// Le direct : ce que le script MesStats publie toutes les 20 secondes depuis chaque serveur du jeu.
import { net } from '../core/bridge.js';
import { me } from '../core/store.js';
import { MIN, DAY } from '../core/format.js';
import { G, pts, keep, changed } from './roblox.js';

export const FEW = 10; // en dessous de ce nombre de sessions, une médiane saute trop pour être sûre
export function median(list) {
  const a = list.filter((x) => isFinite(x)).sort((x, y) => x - y),
    n = a.length;
  return n ? (n % 2 ? a[(n - 1) / 2] : (a[n / 2 - 1] + a[n / 2]) / 2) : null;
}
// Lit toutes les entrées d'une « sorted map » MemoryStore. Une page peut être vide alors qu'il en reste d'autres.
export async function readMap(key, id, map) {
  const base = `https://apis.roblox.com/cloud/v2/universes/${id}/memory-store/sorted-maps/${map}/items?maxPageSize=200`;
  const out = [];
  let token = '';
  for (let page = 0; page < 12; page++) {
    const r = await net('GET', base + (token ? '&pageToken=' + encodeURIComponent(token) : ''), { key, tries: 1 });
    if (!r.ok) return { status: r.status, items: out };
    for (const it of r.json.items || r.json.memoryStoreSortedMapItems || []) {
      let v = it.value;
      if (typeof v === 'string') {
        try {
          v = JSON.parse(v);
        } catch {
          v = null;
        }
      }
      if (v && typeof v === 'object')
        out.push({
          id:
            it.id ||
            String(it.path || '')
              .split('/')
              .pop(),
          v,
        });
    }
    token = r.json.nextPageToken || '';
    if (!token) break;
  }
  return { status: 200, items: out };
}

// États possibles : ok · vide (rien reçu) · absent (jamais rien reçu) · droit (la clé ne peut pas lire) · erreur
export async function pollLive(id) {
  const p = me(),
    g = G(id),
    old = g.live;
  if (!p || !p.key) return;
  const pause = old && (old.state === 'droit' || old.state === 'absent') ? 60e3 : 0;
  if (pause && Date.now() - old.t < pause) return;
  let r;
  try {
    r = await readMap(p.key, id, 'MesStatsLive');
  } catch {
    r = { status: 0, items: [] };
  }
  const now = Date.now();
  if (r.status !== 200) {
    g.live = {
      t: now,
      state: r.status === 401 || r.status === 403 ? 'droit' : r.status === 404 ? 'absent' : 'erreur',
      status: r.status,
      list: old && now - old.t < 60e3 ? old.list || [] : [],
    };
    changed(id);
    return;
  }
  const list = r.items
    .map(({ id: sid, v }) => ({
      id: sid,
      t: (v.t || 0) * 1000,
      players: v.players || 0,
      max: v.max || 0,
      fps: v.fps,
      mem: v.mem,
      joins: v.joins || 0,
      leaves: v.leaves || 0,
      up: v.up || 0,
      ver: v.ver,
      sv: v.v || 1, // version du script
      fin: v.fin,
      cur: v.cur,
      lo: v.lo,
      hi: v.hi,
    }))
    .filter((s) => now - s.t < 150e3)
    .sort((a, b) => b.players - a.players);
  const ends = (k) => list.flatMap((s) => (typeof s[k] === 'number' ? [s[k]] : Array.isArray(s.fin) ? s.fin : [])),
    sum = (k) => list.reduce((a, s) => a + s[k], 0),
    fin = list.flatMap((s) => (Array.isArray(s.fin) ? s.fin : [])),
    cur = list.flatMap((s) => (Array.isArray(s.cur) ? s.cur : []));
  g.live = {
    t: now,
    state: list.length ? 'ok' : 'vide',
    list,
    players: sum('players'),
    joins: sum('joins'),
    leaves: sum('leaves'),
    fps: median(list.map((s) => s.fps)),
    mem: median(list.map((s) => s.mem)),
    counts: list.some((s) => Array.isArray(s.fin)),
    sv: list.length ? Math.min(...list.map((s) => s.sv)) : 0,
    top: list.length ? Math.max(...list.map((s) => s.sv)) : 0, // la version la plus récente qui tourne
    med: median(fin),
    nFin: fin.length,
    lo: fin.length ? Math.min(...ends('lo')) : null,
    hi: fin.length ? Math.max(...ends('hi')) : null,
    cur: median(cur),
    nCur: cur.length,
  };
  if (list.length) {
    g.liveSeen = now;
    const m = Math.floor(now / MIN),
      l = g.live,
      line = [m, l.players, list.length, l.joins, l.leaves, l.fps || 0, l.med == null ? -1 : Math.round(l.med), l.nFin];
    if (!g.lh.length || g.lh[g.lh.length - 1][0] !== m) {
      g.lh.push(line);
      if (g.lh.length > 180) g.lh.splice(0, g.lh.length - 180);
      keep(id);
    }
  }
  changed(id);
}

// Joueurs en jeu : le script s'il parle, sinon le compteur public de Roblox.
// Un relevé de plus de 3 minutes n'est pas montré comme actuel : en rouvrant l'application, on verrait une fausse chute.
export function playersNow(g) {
  const l = g.live;
  if (l && l.state === 'ok' && Date.now() - l.t < 90e3) return { v: l.players, src: 'jeu', t: l.t };
  return g.info && Date.now() - g.infoAt < 3 * MIN ? { v: g.info.playing, src: 'roblox', t: g.infoAt } : { v: null, src: null, t: 0 };
}

// ---------- Ce qui s'est passé quand l'application était fermée ----------
const STEP = 5 * MIN;
// La courbe tenue par le script, par tranches de 5 minutes finies. field : j arrivées par minute · l départs par minute · p joueurs présents.
export function slots(g, field, from, to = Date.now()) {
  const out = [];
  for (let t = Math.floor(from / STEP) * STEP; t < to; t += STEP) {
    const c = g.curve && g.curve[Math.floor(t / DAY)];
    if (!c || !c[field] || t < c.t0 * 1000 || t + STEP > c.t1 * 1000) continue;
    out.push([t, (c[field][Math.floor((t % DAY) / STEP)] || 0) / (field === 'p' ? STEP / 1000 : 5)]);
  }
  return out;
}
// Joueurs minute par minute : nos relevés, ceux de Roblox quand l'application était fermée, et la courbe du script pour les dernières minutes.
export function playersLine(g, span = 180) {
  const now = Math.floor(Date.now() / MIN),
    from = now - span,
    m = new Map(),
    pub = pts(g, 'ccuM').map((p) => [Math.floor(p[0] / MIN), p[1]]);
  pub.forEach(([t, v], i) => {
    const before = i ? pub[i - 1][0] : t;
    if (t - before > 1) {
      m.set(before + 1, 0); // Roblox n'écrit pas les minutes sans joueur
      m.set(t - 1, 0);
    }
    m.set(t, v);
  });
  for (const x of g.lh) m.set(x[0], x[1]);
  for (const [t, v] of slots(g, 'p', from * MIN)) {
    const mid = Math.floor(t / MIN) + 2;
    if (![-2, -1, 0, 1, 2].some((d) => m.has(mid + d))) m.set(mid, v);
  }
  const l = playersNow(g);
  if (l.v != null) m.set(now, l.v);
  return [...m]
    .filter(([t]) => t >= from && t <= now)
    .sort((a, b) => a[0] - b[0])
    .map(([t, v]) => [t * MIN, v]);
}
// Session médiane minute par minute : nos relevés, sinon celle de Roblox lissée sur 30 minutes.
export function medianLine(g, span = 180) {
  const now = Math.floor(Date.now() / MIN),
    m = new Map(),
    pub = pts(g, 'medM').filter((p) => p[1] > 0);
  for (const p of pub) {
    const near = pub.filter((q) => q[0] <= p[0] && q[0] > p[0] - 30 * MIN).map((q) => q[1]);
    if (near.length > 2) m.set(Math.floor(p[0] / MIN), median(near));
  }
  for (const x of g.lh) if (x[6] >= 0) m.set(x[0], x[6]);
  return [...m]
    .filter(([t]) => t >= now - span)
    .sort((a, b) => a[0] - b[0])
    .map(([t, v]) => [t * MIN, v]);
}
// Nos relevés depuis le dernier trou : une ligne tracée par-dessus une absence serait fausse.
export function sinceGap(g, hole = 6) {
  const l = g.lh;
  let i = l.length - 1;
  while (i > 0 && l[i][0] - l[i - 1][0] <= hole) i--;
  return i < 0 ? [] : l.slice(i);
}
// Arrivées et départs par minute, en moyenne sur 5 minutes : { j, d, all } ; `all` : le script compte même appli fermée.
export function flow(g, span = 180) {
  const from = Date.now() - span * MIN,
    j = slots(g, 'j', from),
    d = slots(g, 'l', from);
  if (j.length > 5) return { j, d, all: true };
  const box = new Map();
  for (const x of sinceGap(g).filter((q) => q[0] * MIN > from)) {
    const t = Math.floor((x[0] * MIN) / STEP) * STEP,
      b = box.get(t) || { n: 0, j: 0, d: 0 };
    b.n++;
    b.j += x[3];
    b.d += x[4];
    box.set(t, b);
  }
  const list = [...box].filter(([, b]) => b.n > 1).sort((a, b) => a[0] - b[0]);
  return { j: list.map(([t, b]) => [t, b.j / b.n]), d: list.map(([t, b]) => [t, b.d / b.n]), all: false };
}
export const isLive = (g) => !!(g.live && g.live.state === 'ok' && Date.now() - g.live.t < 90e3);
