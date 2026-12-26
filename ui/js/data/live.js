// Le direct : ce que le script MesStats publie toutes les 20 secondes depuis chaque serveur du jeu.
import { net } from '../core/bridge.js';
import { me } from '../core/store.js';
import { MIN } from '../core/format.js';
import { G, keep, changed } from './roblox.js';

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
      fin: v.fin,
      cur: v.cur,
    }))
    .filter((s) => now - s.t < 150e3)
    .sort((a, b) => b.players - a.players);
  const sum = (k) => list.reduce((a, s) => a + s[k], 0),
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
    med: median(fin),
    nFin: fin.length,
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
export function playersNow(g) {
  const l = g.live;
  if (l && l.state === 'ok' && Date.now() - l.t < 90e3) return { v: l.players, src: 'jeu', t: l.t };
  return g.info ? { v: g.info.playing, src: 'roblox', t: g.infoAt } : { v: null, src: null, t: 0 };
}
export const isLive = (g) => !!(g.live && g.live.state === 'ok' && Date.now() - g.live.t < 90e3);
