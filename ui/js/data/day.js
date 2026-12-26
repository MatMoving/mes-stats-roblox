// Les journées. Pour chaque chiffre et chaque jour (UTC), dans cet ordre :
//   1. le chiffre officiel de Roblox, dès qu'il est publié ;
//   2. sinon le calcul de l'application, à partir de ce que le script du jeu a compté dans la journée ;
//   3. pour aujourd'hui, le même calcul sur la journée en cours.
import { me } from '../core/store.js';
import { DAY, HOUR, MIN, today, dayOf } from '../core/format.js';
import { G, rows, pts, keep, changed, last, has } from './roblox.js';
import { readMap } from './live.js';

export const EDGES = [15, 30, 45, 60, 90, 120, 150, 180, 240, 300, 360, 420, 480, 600, 720, 900, 1200, 1500, 1800, 2400, 3600, 5400, 7200, 10800];
const PCT = new Set(['d1', 'd7', 'd30', 'cvr', 'ptr', 'stick', 'coh', 'd1Src']); // Roblox donne ces taux en fraction : 0,039 = 3,9 %
const sum = (a) => (a || []).reduce((x, y) => x + (y || 0), 0);

// ---------- Ce que le script a compté ----------
export async function pollDays(id) {
  const p = me(),
    g = G(id);
  if (!p || !p.key) return;
  let r;
  try {
    r = await readMap(p.key, id, 'MesStatsJours');
  } catch {
    return;
  }
  g.daysAt = Date.now();
  g.daysStatus = r.status;
  let moved = false;
  for (const { id: key, v } of r.items) {
    const d = Number(key);
    if (!(d > 20000) || !v.t1 || typeof v.n !== 'number') continue;
    const old = g.days[d];
    if (!old || v.t1 >= old.t1) {
      if (!old || v.t1 !== old.t1) moved = true;
      g.days[d] = v;
    }
    if (v.t0 && (!g.since || v.t0 * 1000 < g.since)) g.since = v.t0 * 1000;
  }
  if (moved) keep(id);
  changed(id);
}
// Une journée est complète si le script tournait déjà quand elle a commencé (à 10 minutes près) et si elle est finie.
export const covered = (g, d) => !!(g.since && d * DAY >= g.since - 10 * MIN);
const counted = (g, d) => (g.days[d] && (d === today() || covered(g, d)) ? g.days[d] : null);
// Le script connaît-il les joueurs venus avant son installation ? (fonction firstVisit reliée à la sauvegarde du jeu)
function knowsOld(g) {
  if (!g.since) return false;
  const first = dayOf(g.since);
  for (const d in g.days) {
    const r = g.days[d].r || [];
    for (let k = 0; k < r.length; k++) if (r[k] > 0 && d - (k + 1) < first) return true;
  }
  return false;
}
// Médiane à partir des tranches de durée : on cherche la tranche du milieu, puis la place à l'intérieur.
export function histMedian(h) {
  const n = sum(h);
  if (!n) return null;
  let c = 0;
  for (let i = 0; i < h.length; i++) {
    if (c + h[i] >= n / 2) {
      const a = i ? EDGES[i - 1] : 0,
        b = i < EDGES.length ? EDGES[i] : a * 1.5;
      return a + ((n / 2 - c) / (h[i] || 1)) * (b - a);
    }
    c += h[i];
  }
  return null;
}

// ---------- Ce que Roblox a publié ----------
const maps = new WeakMap();
function lookup(list) {
  let m = maps.get(list);
  if (!m) {
    m = new Map(list.map((p) => [dayOf(p[0]), p]));
    maps.set(list, m);
  }
  return m;
}
const QUERY = {
  dau: 'dau',
  ses: 'ses',
  play: 'play',
  len: 'len',
  d1: 'd1',
  d7: 'd7',
  d30: 'd30',
  rev: 'rev',
  pay: 'pay',
  cvr: 'cvr',
  arppu: 'arppu',
  arpu: 'arpu',
  ptr: 'ptr',
  peak: 'peakD',
  med: 'medD',
  mau: 'mau',
  stick: 'stick',
  nw: 'nouv',
  ret: 'nouv',
};
function series(g, k) {
  if (k === 'nw' || k === 'ret') {
    const r = rows(g, 'nouv').find((x) => (k === 'nw' ? /^(new|true)$/i : /^(returning|false)$/i).test(x.id));
    return r ? r.p : [];
  }
  return pts(g, QUERY[k]);
}
export function official(g, k, d) {
  const p = lookup(series(g, k)).get(d);
  if (p) return PCT.has(k) ? p[1] * 100 : p[1];
  // Roblox n'écrit pas les jours vides : si la journée est publiée, un compteur absent vaut zéro.
  if (['nw', 'ret', 'rev', 'pay'].includes(k) && has(g, QUERY[k]) && last(g, QUERY[k]) / DAY >= d && lookup(pts(g, 'dau')).has(d)) return 0;
  return null;
}

// ---------- Le calcul de l'application ----------
const hoursOf = (g, q, d) => pts(g, q).filter((p) => p[0] >= d * DAY && p[0] < (d + 1) * DAY);
const newcomers = (g, d) => {
  const o = official(g, 'nw', d);
  if (o != null) return o;
  const c = counted(g, d);
  return c && covered(g, d) ? c.nw : null;
};
// Part des nouveaux du jour `c` revenus `k` jours plus tard.
export function comeback(g, c, k) {
  const day = counted(g, c + k),
    n = newcomers(g, c);
  if (!day || !n || (c < dayOf(g.since) + (covered(g, dayOf(g.since)) ? 0 : 1) && !knowsOld(g))) return null;
  const back = k === 30 ? day.r30 : (day.r || [])[k - 1];
  return back == null ? null : (back / n) * 100;
}
export function computed(g, k, d) {
  const c = counted(g, d);
  switch (k) {
    case 'rev': {
      const h = hoursOf(g, 'robH', d);
      return has(g, 'robH') && d >= today() - 1 ? sum(h.map((p) => p[1])) : null;
    }
    case 'peak': {
      const all = pts(g, 'ccuH'),
        h = hoursOf(g, 'ccuH', d);
      return h.length && all[0][0] < d * DAY + HOUR ? Math.max(...h.map((p) => p[1])) : null;
    } // seulement si toute la journée est couverte
    case 'd1':
      return comeback(g, d, 1);
    case 'd7':
      return comeback(g, d, 7);
    case 'd30':
      return comeback(g, d, 30);
    default:
  }
  if (!c) return null;
  const rev = () => {
    const o = official(g, 'rev', d);
    return o != null ? o : computed(g, 'rev', d);
  };
  switch (k) {
    case 'dau':
      return c.n;
    case 'nw':
      return c.nw;
    case 'ret':
      return Math.max(0, c.n - c.nw);
    case 'ses':
      return sum(c.hj);
    case 'play':
      return c.n ? c.pt / c.n / 60 : null;
    case 'len':
      return c.s ? c.sd / c.s / 60 : null;
    case 'med':
      return histMedian(c.h || []);
    case 'pay':
      return c.pay;
    case 'cvr':
      return c.n ? (c.pay / c.n) * 100 : null;
    case 'arppu': {
      const r = rev();
      return c.pay && r != null ? r / c.pay : null;
    }
    case 'arpu': {
      const r = rev();
      return c.n && r != null ? r / c.n : null;
    }
    case 'bounce':
      return c.nw ? (c.b / c.nw) * 100 : null;
    default:
      return null;
  }
}
const LAG = { d1: 1, d7: 7, d30: 30 };
export const lagOf = (k) => LAG[k] || 0;
// Valeur d'un jour, avec sa provenance : roblox · appli · cours (journée pas finie).
export function val(g, k, d) {
  const off = official(g, k, d),
    app = computed(g, k, d),
    open = d + lagOf(k) >= today();
  if (open) {
    const v = app != null ? app : off;
    return { d, v, off: null, app: v, src: v == null ? null : 'cours' };
  }
  return off != null ? { d, v: off, off, app, src: 'roblox' } : { d, v: app, off, app, src: app == null ? null : 'appli' };
}

// Trop peu de monde pour s'y fier ? Sur 12 nouveaux joueurs, un seul retour change la rétention de 8 points.
const BASE = {
  d1: ['nw', 100],
  d7: ['nw', 100],
  d30: ['nw', 100],
  cvr: ['dau', 100],
  arppu: ['pay', 5],
  arpu: ['dau', 50],
  play: ['dau', 30],
  len: ['ses', 30],
  med: ['ses', 30],
  bounce: ['nw', 50],
};
export function thin(g, k, x) {
  const b = BASE[k];
  if (!b || x.v == null || x.from == null) return false;
  let n = 0,
    known = false;
  for (let d = x.from; d <= x.to; d++) {
    const v = val(g, b[0], d).v;
    if (v != null) {
      n += v;
      known = true;
    }
  }
  return known && n < b[1];
}

// ---------- Plusieurs jours ----------
// Une moyenne de taux se pèse : un jour à 1 000 joueurs compte dix fois plus qu'un jour à 100.
const AGG = {
  dau: 'mean',
  ret: 'mean',
  nw: 'sum',
  ses: 'sum',
  rev: 'sum',
  pay: 'sum',
  peak: 'max',
  mau: 'last',
  stick: 'mean',
  ptr: 'mean',
  play: 'dau',
  len: 'ses',
  med: 'ses',
  d1: 'nw',
  d7: 'nw',
  d30: 'nw',
  cvr: 'dau',
  arpu: 'dau',
  arppu: 'pay',
  bounce: 'nw',
};
export function span(g, k, from, to) {
  const how = AGG[k],
    list = [];
  for (let d = from; d <= to; d++) {
    const x = val(g, k, d);
    if (x.v != null && x.src !== 'cours') list.push(x);
  }
  if (!list.length) return { v: null, n: 0, src: null };
  const v = list.map((x) => x.v),
    app = list.filter((x) => x.src === 'appli').length;
  let r;
  if (how === 'sum') r = sum(v);
  else if (how === 'max') r = Math.max(...v);
  else if (how === 'last') r = v[v.length - 1];
  else if (how === 'mean') r = sum(v) / v.length;
  else {
    let a = 0,
      b = 0;
    for (const x of list) {
      const w = val(g, how, x.d).v;
      if (w > 0) {
        a += x.v * w;
        b += w;
      }
    }
    r = b ? a / b : sum(v) / v.length;
  }
  return { v: r, n: list.length, app, src: app === list.length ? 'appli' : 'roblox' };
}
// Dernière journée finie dont on connaît ce chiffre.
export function lastKnown(g, k, before = today() - 1) {
  for (let d = before; d > before - 40; d--) {
    const x = val(g, k, d);
    if (x.v != null && x.src !== 'cours') return d;
  }
  return null;
}
// Le chiffre d'une période (0 = aujourd'hui, 1 = hier, 7, 30) et celui d'avant pour comparer.
export function kpi(g, k, period) {
  const lag = lagOf(k),
    t = today();
  if (period === 0) {
    const x = val(g, k, t - lag);
    return { ...x, from: t - lag, to: t - lag, prev: null, src: x.v == null ? null : 'cours' };
  }
  const to = lastKnown(g, k, t - 1 - lag);
  if (to == null) return { v: null, prev: null, src: null, from: null, to: null };
  const from = to - period + 1,
    now = period === 1 ? { ...val(g, k, to), n: 1 } : span(g, k, from, to),
    old = period === 1 ? val(g, k, to - 1) : span(g, k, from - period, from - 1);
  return { ...now, from, to, late: to < t - 1 - lag, prev: period === 1 || old.n >= Math.ceil(period / 2) ? old.v : null };
}
// Courbe jour par jour : [ms, valeur, provenance].
export function curve(g, k, days, withToday) {
  const t = today(),
    out = [];
  for (let d = t - days; d <= t - (withToday ? 0 : 1); d++) {
    const x = val(g, k, d);
    if (x.v != null && (withToday || x.src !== 'cours')) out.push([d * DAY, x.v, x.src]);
  }
  return out;
}

// ---------- Le bilan de la journée ----------
export const SETTLE = 6 * MIN; // après minuit, le temps que les serveurs envoient leurs derniers comptes
export const BILAN = ['dau', 'nw', 'ses', 'play', 'med', 'd1', 'd7', 'pay', 'cvr', 'rev'];
// Où en est la journée `d` : 1 comptée, 2 calculée par l'application, 3 confirmée par Roblox.
export function report(g, d) {
  const lines = BILAN.map((k) => ({ k, ...val(g, k, d - lagOf(k)) }));
  const off = official(g, 'dau', d) != null,
    late = d === today() - 1 && Date.now() % DAY < SETTLE,
    app = covered(g, d) && !!g.days[d] && !late;
  return { d, lines, app, off, late, step: d >= today() ? 1 : off ? 3 : app ? 2 : 1 };
}
// Heures (UTC) d'une journée : joueurs présents en moyenne selon le script.
export const presence = (g, d) => {
  const c = counted(g, d);
  return c && c.hp ? c.hp.map((s, h) => [(d * 24 + h) * HOUR, s / 3600]) : [];
};
