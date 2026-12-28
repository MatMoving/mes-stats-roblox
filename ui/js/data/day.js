// Les journées. Pour chaque chiffre et chaque jour (UTC), dans cet ordre :
//   1. le chiffre officiel de Roblox, dès qu'il est publié ;
//   2. sinon le calcul de l'application, à partir de ce que le script du jeu a compté dans la journée, corrigé de ce que les
//      journées déjà publiées par Roblox lui ont appris (apprend.js) ;
//   3. pour aujourd'hui, le compte en cours, et une prévision de ce qu'il sera ce soir.
import { me } from '../core/store.js';
import { DAY, HOUR, MIN, today, dayOf } from '../core/format.js';
import { G, rows, pts, keep, changed, last, has } from './roblox.js';
import { ADS } from './paths.js';
import { readMap } from './live.js';
import { lesson, range } from './apprend.js';
import { paid, until, given, reckon } from './primes.js';

export const EDGES = [15, 30, 45, 60, 90, 120, 150, 180, 240, 300, 360, 420, 480, 600, 720, 900, 1200, 1500, 1800, 2400, 3600, 5400, 7200, 10800];
const PCT = new Set(['d1', 'd7', 'd30', 'cvr', 'ptr', 'stick', 'coh', 'd1Src']); // Roblox donne ces taux en fraction : 0,039 = 3,9 %
const sum = (a) => (a || []).reduce((x, y) => x + (y || 0), 0);
// Un calcul gardé en mémoire tant que les données du jeu ne changent pas.
const memory = new WeakMap();
function once(g, key, make) {
  const stamp = `${g.rev}/${today()}/${Object.keys(g.days).length}/${Object.keys(g.q).length}`;
  let m = memory.get(g);
  if (!m || m.stamp !== stamp || m.days !== g.days) memory.set(g, (m = { stamp, days: g.days, kept: new Map() }));
  if (!m.kept.has(key)) m.kept.set(key, make());
  return m.kept.get(key);
}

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
    if (/^\d+c$/.test(key) && Array.isArray(v.p)) {
      g.curve[parseInt(key, 10)] = v; // la courbe de la journée, par tranches de 5 minutes
      continue;
    }
    const d = Number(key);
    if (!(d > 20000) || !v.t1 || typeof v.n !== 'number') continue;
    const old = g.days[d];
    if (!old || v.t1 >= old.t1) {
      if (!old || v.t1 !== old.t1) moved = true;
      g.days[d] = v;
    }
    if (v.t0 && (!g.since || v.t0 * 1000 < g.since)) g.since = v.t0 * 1000;
  }
  for (const d in g.curve) if (d < today() - 3) delete g.curve[d];
  if (moved) keep(id);
  changed(id);
}
// Une journée est complète si le script tournait déjà quand elle a commencé (à 10 minutes près).
export const covered = (g, d) => !!(g.since && d * DAY >= g.since - 10 * MIN);
// Le jour où le script est arrivé dans le jeu : il n'en a compté que la suite. Ses chiffres restent affichés jusqu'à ceux de Roblox.
export const partial = (g, d) => !!(g.days[d] && !covered(g, d));
const counted = (g, d) => (d <= today() && g.days[d]) || null;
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
export function lookup(list) {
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
  adUsd: 'adUsd',
  adVue: 'adVue',
  adClic: 'adClic',
};
function series(g, k) {
  if (k === 'nw' || k === 'ret') {
    const r = rows(g, 'nouv').find((x) => (k === 'nw' ? /^(new|true)$/i : /^(returning|false)$/i).test(x.id));
    return r ? r.p : [];
  }
  return pts(g, QUERY[k]);
}
// Les nouveaux joueurs amenés par les pubs ce jour-là (null tant que Roblox n'a pas publié la journée).
const fromAds = (g, d) =>
  d * DAY > last(g, 'srcNew') || !has(g, 'srcNew')
    ? null
    : rows(g, 'srcNew')
        .filter((r) => ADS.test(r.id))
        .reduce((a, r) => a + ((lookup(r.p).get(d) || [0, 0])[1] || 0), 0);
export function official(g, k, d) {
  if (k === 'adCtr') {
    const seen = official(g, 'adVue', d);
    return seen ? ((official(g, 'adClic', d) || 0) / seen) * 100 : null;
  }
  if (k === 'adNew') return fromAds(g, d);
  if (k === 'adCpn') {
    const n = fromAds(g, d),
      paid = official(g, 'adUsd', d);
    return n && paid ? paid / n : null;
  }
  if (k === 'rew') {
    const x = paid(g, d);
    return x ? x.v : given(g) === 'oui' && d <= until(g) && lookup(pts(g, 'dau')).has(d) ? 0 : null;
  }
  const p = lookup(series(g, k)).get(d);
  if (p) return PCT.has(k) ? p[1] * 100 : p[1];
  // Roblox n'écrit pas les jours vides : si la journée est publiée, un compteur absent vaut zéro.
  if (['adUsd', 'adVue', 'adClic'].includes(k)) return has(g, k) && d <= today() ? 0 : null;
  if (['nw', 'ret', 'rev', 'pay'].includes(k) && has(g, QUERY[k]) && last(g, QUERY[k]) / DAY >= d && lookup(pts(g, 'dau')).has(d)) return 0;
  return null;
}

// ---------- Le calcul de l'application ----------
const hoursOf = (g, q, d) => pts(g, q).filter((p) => p[0] >= d * DAY && p[0] < (d + 1) * DAY);
// Le monde présent à chaque heure de cette journée, d'après Roblox.
function crowd(g, d) {
  const h = new Array(24).fill(0);
  for (const p of hoursOf(g, 'ccuH', d)) h[Math.floor((p[0] % DAY) / HOUR)] = p[1];
  return h;
}
// Quelle part de cette journée le script a-t-il vue ? (moins que tout le jour de son installation)
function seenShare(g, d) {
  if (covered(g, d)) return 1;
  const from = (g.since - d * DAY) / HOUR;
  if (!(from >= 0 && from < 24)) return 0;
  const s = shareAt(crowd(g, d), from);
  return 1 - (s == null ? from / 24 : s);
}
const SEEN = 0.6; // part d'une journée qu'il faut avoir vue pour la compléter
const ENOUGH = 5; // retours qu'il faut pour estimer une rétention tôt dans la journée
// Nouveaux joueurs d'une journée : le chiffre de Roblox, sinon celui du script. S'il a été installé en route, on complète (« environ »).
export function newcomers(g, d) {
  const o = official(g, 'nw', d);
  if (o != null) return { n: o };
  const c = g.days[d];
  if (!c || d >= today()) return null;
  const w = seenShare(g, d);
  return w === 1 ? { n: c.nw } : w >= SEEN ? { n: c.nw / w, about: true } : null;
}
// Sans la date de première visite donnée par le jeu, le script prend pour des nouveaux les anciens joueurs qu'il voit pour la première fois.
// Quelle part d'anciens y a-t-il parmi ses « nouveaux » du jour `c`, celui de son arrivée ?
function mixed(g, c) {
  const mine = g.days[c].nw,
    o = official(g, 'nw', c);
  if (!mine || !has(g, 'dau') || !has(g, 'nouv')) return 1;
  if (o != null) return Math.max(0, 1 - (o * seenShare(g, c)) / mine);
  let all = 0,
    old = 0;
  for (let d = c - 1; d >= c - 7; d--) {
    all += official(g, 'dau', d) || 0;
    old += official(g, 'ret', d) || 0;
  }
  return all ? old / all : 0;
}
const MIXED = 0.1;
// Pourquoi le script ne sait-il pas lesquels sont revenus ? avant : arrivés avant lui · mele : trop d'anciens joueurs pris pour des nouveaux ce jour-là.
function blind(g, c) {
  const first = g.since ? dayOf(g.since) : -1;
  if (c > first || knowsOld(g) || tracked(g, c)) return null;
  return c === first && g.days[c] ? 'mele' : 'avant';
}
// Les nouveaux du jour `c` dont le script saura reconnaître le retour. null s'il ne les connaît pas.
export function tracked(g, c) {
  const first = g.since ? dayOf(g.since) : Infinity;
  if (c > first || (c === first && covered(g, c)) || knowsOld(g)) return newcomers(g, c);
  // Le jour de son arrivée, il connaît ceux qu'il a vus depuis : un ordre de grandeur, si les anciens joueurs y sont rares.
  return c === first && g.days[c] && c < today() && mixed(g, c) <= MIXED ? { n: g.days[c].nw, about: true, rough: true } : null;
}
// Roblox a publié cette journée, et personne n'est venu.
const empty = (g, d) => has(g, 'dau') && last(g, 'dau') >= d * DAY && !lookup(pts(g, 'dau')).has(d);
// Combien de nouveaux du jour `c` sont revenus `k` jours plus tard. Une journée finie mais vue en partie est complétée.
export function backs(g, c, k) {
  const day = counted(g, c + k),
    n = day && (k === 30 ? day.r30 : (day.r || [])[k - 1]);
  if (n == null) return null;
  const w = c + k < today() ? seenShare(g, c + k) : 1;
  return w === 1 ? n : w >= SEEN ? n / w : null;
}
// La même chose en part des nouveaux de ce jour-là.
export function comeback(g, c, k) {
  const back = backs(g, c, k),
    of = back == null ? null : tracked(g, c);
  return of && of.n ? (back / of.n) * 100 : null;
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
    case 'rew':
      return reckon(g, d);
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
    // Acheteurs comptés en cours de route : seulement les Robux gagnés depuis.
    if (partial(g, d)) {
      const h = hoursOf(g, 'robH', d);
      return h.length ? sum(h.map((p) => p[1] * Math.max(0, Math.min(1, (p[0] + HOUR - g.since) / HOUR)))) : null;
    }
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

// ---------- Ce que l'application apprend ----------
// Quand Roblox publie une journée, on regarde de combien notre compte s'en écartait. L'écart qui se répète est corrigé les jours suivants.
const LEARNS = new Set(['dau', 'nw', 'ses', 'play', 'len', 'med', 'pay', 'cvr', 'arppu', 'arpu', 'd1', 'd7', 'd30']);
const SOLD = new Set(['pay', 'cvr', 'arppu', 'arpu']);
const WHOLE = new Set(['dau', 'nw', 'ses', 'pay']);
const PAST = 45; // jours regardés en arrière
const FADE = 0.93; // une vieille leçon compte un peu moins qu'une récente
// Cette journée a-t-elle été vue en entier, avec les bons nouveaux joueurs ? Sinon elle n'apprend rien et ne se corrige pas.
function clean(g, k, d) {
  const lag = lagOf(k),
    of = lag ? tracked(g, d) : null;
  return covered(g, d + lag) && (!lag || !!(of && !of.about && !of.rough));
}
const gap = (g, k, d) =>
  once(g, `gap/${k}/${d}`, () => {
    const a = clean(g, k, d) ? computed(g, k, d) : null,
      b = a > 0 ? official(g, k, d) : null,
      c = g.days[d + lagOf(k)];
    if (!(b > 0) || !c) return null;
    const n = lagOf(k) ? backs(g, d, lagOf(k)) : SOLD.has(k) ? c.pay : c.n;
    return { e: Math.log(b / a), w: n / (n + 15) };
  });
// Tout ce qu'on savait sur ce chiffre avant la journée `d`.
export const taught = (g, k, d) =>
  once(g, `fix/${k}/${d}`, () => {
    const list = [];
    for (let i = 1; i <= PAST; i++) {
      const x = gap(g, k, d - i);
      if (x) list.push({ e: x.e, w: x.w * FADE ** (i - 1) });
    }
    return lesson(list);
  });
// Le calcul de l'application pour une journée finie : ses comptes, corrigés de ce qu'elle avait appris les jours d'avant.
export function guess(g, k, d) {
  if (k === 'ret') {
    const all = guess(g, 'dau', d),
      nw = guess(g, 'nw', d);
    return all == null || nw == null ? null : Math.max(0, all - nw);
  }
  const a = computed(g, k, d);
  if (a == null || !LEARNS.has(k) || !clean(g, k, d)) return a;
  const v = a * taught(g, k, d).k;
  return WHOLE.has(k) ? Math.round(v) : PCT.has(k) ? Math.min(100, v) : v;
}

const OTHER = new Set(['rev', 'peak', 'rew']); // calculés avec les relevés de Roblox, heure par heure : toujours la journée entière
// Valeur d'un jour, avec sa provenance : roblox · appli · cours (journée pas finie). `part` : compté depuis l'arrivée du script seulement.
// off : le chiffre de Roblox · app : ce que l'application avait calculé de son côté
export function val(g, k, d) {
  const off = official(g, k, d);
  if (d + lagOf(k) >= today()) {
    const now = computed(g, k, d),
      v = now != null ? now : off;
    return { d, v, off: null, app: v, src: v == null ? null : 'cours' };
  }
  const app = guess(g, k, d);
  if (off != null) return { d, v: off, off, app, src: 'roblox' };
  return { d, v: app, off, app, src: app == null ? null : 'appli', part: app != null && !LAG[k] && !OTHER.has(k) && partial(g, d) };
}
// Le même chiffre pour une courbe, un total ou une moyenne de plusieurs jours : une journée vue en partie y est complétée, ou laissée de côté.
const COUNTS = new Set(['dau', 'nw', 'ret', 'ses', 'pay']);
function whole(g, k, x) {
  if (!x.part || x.v == null) return x.v;
  const w = seenShare(g, x.d);
  return w < SEEN ? null : COUNTS.has(k) ? x.v / w : x.v;
}

// ---------- Le retour des nouveaux, jour après jour ----------
const CARD = { 1: 'd1', 7: 'd7', 30: 'd30' }; // ces colonnes sont aussi des cartes : le même chiffre des deux côtés
function published(g, d, k) {
  const o = CARD[k] ? official(g, CARD[k], d) : null;
  if (o != null) return o;
  const x = rows(g, 'coh').find((q) => q.id === String(k)),
    p = x && lookup(x.p).get(d);
  return p ? p[1] * 100 : null;
}
// Une case : les nouveaux du jour `d`, `k` jours plus tard. Part (v) et nombre (n) de ceux qui sont revenus.
// fini · cours (aujourd'hui : ça monte encore) · attend (aujourd'hui, mais pas encore mesuré) · vide (jamais mesuré) · futur
export function returned(g, d, k, of = newcomers(g, d)) {
  const at = d + k,
    open = at === today(),
    size = of && of.n;
  if (at > today()) return { state: 'futur' };
  const off = open ? null : published(g, d, k);
  if (off != null) return { state: 'fini', v: off, n: size == null ? null : Math.round((off * size) / 100) };
  const fixed = !open && CARD[k], // la même correction que sur la carte
    v = fixed ? guess(g, CARD[k], d) : comeback(g, d, k);
  if (v == null) return { state: open ? 'attend' : 'vide' };
  // vu en partie seulement : le nombre de joueurs va avec le total « environ » de la ligne
  const share = size != null && (fixed || tracked(g, d).rough);
  return { state: open ? 'cours' : 'fini', v, n: Math.round(share ? (v * size) / 100 : backs(g, d, k)) };
}
// Le tableau : une ligne par journée d'arrivée, de la plus ancienne à la plus récente, et la moyenne des journées finies, pesée par le nombre de nouveaux.
export function returns(g, n, days) {
  const list = [],
    cols = Array.from({ length: days }, (_, i) => i + 1);
  for (let d = today() - n; d < today(); d++) {
    const of = newcomers(g, d),
      c = cols.map((k) => returned(g, d, k, of));
    if ((of && of.n) || c.some((x) => x.v != null)) list.push({ d, n: of ? of.n : null, about: !!(of && of.about), c });
  }
  const mean = cols.map((k) => {
    const done = list.filter((x) => x.n && x.c[k - 1].state === 'fini'),
      size = sum(done.map((x) => x.n));
    return size
      ? {
          v: sum(done.map((x) => x.c[k - 1].v * x.n)) / size,
          n: sum(done.map((x) => x.c[k - 1].n)),
          of: size,
          from: done[0].d,
          to: done[done.length - 1].d,
        }
      : null;
  });
  return { list, mean, total: sum(list.map((x) => x.n)) };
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
  rew: 'sum',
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
  adUsd: 'sum',
  adVue: 'sum',
  adClic: 'sum',
  adCtr: 'adVue',
  adNew: 'sum',
  adCpn: 'adNew',
};
export function span(g, k, from, to) {
  const how = AGG[k],
    list = [];
  for (let d = from; d <= to; d++) {
    const x = val(g, k, d),
      v = whole(g, k, x);
    if (v != null && x.src !== 'cours') list.push({ ...x, v });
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
      const w = whole(g, how, val(g, how, x.d));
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
    if (whole(g, k, x) != null && x.src !== 'cours') return d;
  }
  return null;
}
// Le chiffre des 7 ou 30 dernières journées finies, et celui de la période d'avant pour comparer.
export function kpi(g, k, days) {
  const lag = lagOf(k),
    t = today(),
    to = lastKnown(g, k, t - 1 - lag);
  if (to == null) return { v: null, prev: null, src: null, from: null, to: null };
  const from = to - days + 1,
    old = span(g, k, from - days, from - 1);
  return { ...span(g, k, from, to), from, to, prev: old.n >= Math.ceil(days / 2) ? old.v : null };
}

// ---------- Une journée précise ----------
const shareAt = (hours, h) => {
  // part d'une journée déjà passée à l'heure h, d'après un compte heure par heure
  const all = sum(hours);
  let a = 0;
  for (let i = 0; i < 24; i++) a += (hours[i] || 0) * Math.max(0, Math.min(1, h - i));
  return all ? a / all : null;
};
const upTo = (hours, h) => (hours && sum(hours) ? sum(hours) * shareAt(hours, h) : 0);
const nowH = () => (Date.now() % DAY) / HOUR;
// Les comptes par heure d'une journée, si tous les serveurs les envoyaient (script version 3).
const detail = (g, d) => {
  const c = covered(g, d) && g.days[d];
  return c && c.hn && sum(c.hn) >= c.n * 0.95 ? c : null;
};
// Les arrivées de cette journée, heure par heure. Celles d'avant le script sont ajoutées d'après le monde présent.
function arrivals(g, d, f) {
  const c = g.days[d];
  if (covered(g, d)) return c && (f === 'hj' || detail(g, d)) ? c[f] : null;
  const w = partial(g, d) && (f === 'hn' || f === 'hj') && c[f] ? seenShare(g, d) : 0;
  if (w < SEEN) return null;
  const from = (g.since % DAY) / HOUR,
    before = crowd(g, d).map((v, h) => (v + 0.01) * Math.max(0, Math.min(1, from - h))),
    lost = sum(c[f]) * (1 / w - 1);
  return c[f].map((v, h) => v + (lost * before[h]) / sum(before));
}
// ---------- La prévision de ce soir ----------
// L'habitude du jeu avant la journée `D` : à quelles heures arrivent les retours, les joueurs… Les jours récents et du même genre
// (semaine ou week-end) comptent plus ; un jour très chargé ne compte pas plus de 300 arrivées, sinon il ferait l'habitude à lui seul.
const weekend = (d) => ((d + 4) % 7 === 6 || (d + 4) % 7 === 0 ? 1 : 0); // samedi ou dimanche
const likeness = (D, d) => 0.94 ** (D - 1 - d) * (weekend(d) === weekend(D) ? 1 : 0.45);
const habit = (g, field, D) =>
  once(g, `habit/${field}/${D}`, () => {
    for (const f of [field, 'hn', 'hj']) {
      const acc = new Array(24).fill(0);
      let seen = 0;
      for (let d = D - 1; d >= D - 21; d--) {
        const list = arrivals(g, d, f),
          n = sum(list);
        if (!n) continue;
        const w = likeness(D, d) * Math.min(1, 300 / n);
        list.forEach((v, h) => (acc[h] += v * w));
        seen += n;
      }
      if (seen >= 40) return acc;
    }
    const acc = crowd(g, D - 1);
    return sum(acc) ? acc : null;
  });
// D'habitude, quelle part d'une journée est déjà arrivée à cette heure-ci ?
export function doneShare(g, field, D = today(), h = nowH()) {
  const list = habit(g, field, D),
    late = g.since && dayOf(g.since) === D ? (g.since % DAY) / HOUR : 0; // script installé ce jour-là : il n'a vu que la suite
  return list ? shareAt(list, h) - (late ? shareAt(list, late) : 0) : (h - late) / 24;
}
// Le temps de jeu par joueur monte au fil de la journée : de combien, d'habitude, entre cette heure-ci et le soir ?
function growth(g, D, h) {
  let all = 0,
    w = 0;
  for (let d = D - 1; d >= D - 21; d--) {
    const y = detail(g, d),
      n = y ? upTo(y.hn, h) : 0,
      p = n >= 20 ? upTo(y.hp, h) / n : 0;
    if (!(p > 0)) continue;
    const k = likeness(D, d) * (n / (n + 40));
    all += k * Math.log(y.pt / y.n / p);
    w += k;
  }
  return w ? Math.exp(all / w) : null;
}
const RISE = { d1: 'h1', d7: 'h7', dau: 'hn', nw: 'hw', ses: 'hj' }; // ce qui monte jusqu'à minuit, et le compte par heure qui va avec
// Où ce chiffre finirait-il, au rythme habituel ? `n` : déjà compté · v : la part de hasard, forte quand il y a peu de monde
function aim(g, k, D, h, n) {
  if (k === 'play') {
    const up = growth(g, D, h);
    return up ? { p: n * up, v: 0 } : null;
  }
  const share = doneShare(g, RISE[k] || 'hn', D, h);
  return share > 0 ? { p: n / Math.min(1, share), v: (1 - Math.min(1, share)) / Math.max(1, n) } : null;
}
// Rejoue les journées finies : à cette heure-là, qu'aurait annoncé l'application, et qu'est-ce que la journée a donné ?
const replay = (g, k, half) =>
  once(g, `replay/${k}/${half}`, () => {
    const t = today(),
      h = half / 2,
      lag = lagOf(k),
      list = [];
    for (let D = t - 1; D >= t - 21; D--) {
      const c = detail(g, D),
        d = D - lag,
        real = c && clean(g, k, d) ? (official(g, k, d) ?? guess(g, k, d)) : null;
      if (!(real > 0)) continue;
      const seen = upTo(c.hn, h),
        n = k === 'play' ? (seen >= 20 ? upTo(c.hp, h) / seen / 60 : 0) : upTo(c[RISE[k]], h),
        x = n >= (k === 'play' ? 0.01 : ENOUGH) ? aim(g, k, D, h, n) : null;
      if (!x || !(x.p > 0)) continue;
      const said = lag ? (x.p / tracked(g, d).n) * 100 : x.p;
      list.push({ e: Math.log(real / said), v: x.v, w: (FADE ** (t - 1 - D) * 0.005) / (0.005 + x.v) });
    }
    return lesson(list);
  });
// Le niveau habituel d'un taux avant la journée `D`, et de combien il bouge d'un jour à l'autre (en logarithme).
const usual = (g, k, D) =>
  once(g, `usual/${k}/${D}`, () => {
    const list = [];
    for (let d = D - 1; d >= D - 14; d--) {
      const x = val(g, k, d - lagOf(k));
      if (x.v > 0 && !x.part) list.push({ y: Math.log(x.v), w: 0.85 ** (D - 1 - d) * (weekend(d) === weekend(D) ? 1 : 0.6) });
    }
    if (list.length < 3) return null;
    const all = sum(list.map((x) => x.w)),
      m = sum(list.map((x) => x.y * x.w)) / all,
      v = (sum(list.map((x) => x.w * (x.y - m) ** 2)) / all) * (list.length / (list.length - 1));
    return { m, v: (v * list.length + 0.03) / (list.length + 1) };
  });
// La prévision pour ce soir, corrigée de ce que les journées déjà finies ont appris. n : déjà compté · per : pour en faire un pourcentage
// Un taux mesuré sur dix retours dit encore peu de chose : tant qu'il y a peu de monde, le niveau habituel du jeu compte aussi.
function forecast(g, k, n, per = 1) {
  const x = aim(g, k, today(), nowH(), n);
  if (!x) return null;
  const past = RISE[k] || k === 'play' ? replay(g, k, Math.round(nowH() * 2)) : null,
    l = past && past.n ? past : taught(g, k, today() - lagOf(k)),
    top = PCT.has(k) ? 100 : Infinity,
    level = lagOf(k) || k === 'play' ? usual(g, k, today()) : null;
  let est = (x.p / per) * l.k,
    v = x.v + l.sys * l.sys;
  if (level && est > 0) {
    // Très loin de l'habitude (une mise à jour qui change tout) : c'est la journée d'aujourd'hui qu'on croit.
    const far = Math.abs(Math.log(est) - level.m) / Math.sqrt(v + level.v),
      own = 1 / v,
      habitual = 1 / (level.v * Math.max(1, far / 1.3) ** 4);
    est = Math.exp((own * Math.log(est) + habitual * level.m) / (own + habitual));
    v = 1 / (own + habitual);
  }
  const r = range(est, v),
    // un compte ne redescend pas : la prévision ne peut pas être sous ce qui est déjà là
    floor = WHOLE.has(k) || lagOf(k) ? n / per : 0;
  return { est: Math.min(top, Math.max(floor, est)), lo: Math.max(floor, r.lo), hi: Math.min(top, r.hi), days: l.n };
}
// Où en était ce chiffre hier à la même heure ?
export function sameHour(g, k) {
  const y = today() - 1,
    h = nowH(),
    c = detail(g, y),
    day = covered(g, y) && g.days[y];
  if (g.since && dayOf(g.since) === today()) return null;
  const back = (f, lag) => {
    const n = c && newcomers(g, y - lag);
    return n && n.n ? (upTo(c[f], h) / n.n) * 100 : null;
  };
  switch (k) {
    case 'dau':
      return c ? upTo(c.hn, h) : null;
    case 'nw':
      return c ? upTo(c.hw, h) : null;
    case 'ret':
      return c ? upTo(c.hn, h) - upTo(c.hw, h) : null;
    case 'ses':
      return day ? upTo(day.hj, h) : null;
    case 'play':
      return c && upTo(c.hn, h) ? upTo(c.hp, h) / upTo(c.hn, h) / 60 : null;
    case 'd1':
      return back('h1', 1);
    case 'd7':
      return back('h7', 7);
    case 'rev': {
      const r = new Array(24).fill(0);
      for (const p of hoursOf(g, 'robH', y)) r[Math.floor((p[0] % DAY) / HOUR)] = p[1];
      return has(g, 'robH') ? upTo(r, h) : null;
    }
    default:
      return null;
  }
}
const EARLY = 0.12; // avant cette part de la journée, le chiffre est montré tout de suite, mais annoncé comme très provisoire
export const dawn = () => nowH() / 24 < EARLY;
// La journée en cours : ce qui est compté à cet instant, l'âge de ce compte, et où la journée finirait à ce rythme.
export function live(g, k) {
  const t = today(),
    lag = lagOf(k),
    c = g.days[t],
    pub = k.startsWith('ad'),
    fromRoblox = k === 'rev' || k === 'peak' || pub,
    x = val(g, k, t - lag),
    out = {
      ...x,
      live: true,
      from: t - lag,
      to: t - lag,
      prev: sameHour(g, k),
      at: fromRoblox ? (g.q[k === 'rev' ? 'robH' : pub ? 'adUsd' : 'ccuH'] || {}).at : c && c.t1 * 1000,
    };
  // soon : { est, lo, hi, days }, la prévision de ce soir, sa fourchette, et le nombre de journées qui ont servi à la corriger
  const plan = (n, per) => {
    const f = forecast(g, k, n, per);
    if (f) Object.assign(out, { est: f.est, soon: f });
  };
  if (lag && c) {
    const n = tracked(g, t - lag);
    out.back = lag === 30 ? c.r30 : (c.r || [])[lag - 1];
    out.base = n && n.n;
    out.about = !!(n && n.about);
    out.rough = !!(n && n.rough);
    out.blind = blind(g, t - lag);
    out.none = !n && empty(g, t - lag);
    out.early = dawn();
    // zéro retour en pleine journée ne veut pas encore dire zéro ce soir
    if (out.v != null && (out.early ? out.back >= ENOUGH : out.back > 0 || nowH() > 16)) plan(out.back, n.n / 100);
    out.wait = out.v != null && out.est == null; // presque personne n'a encore eu le temps de revenir : rien à comparer
  } else if (k === 'play' && out.v != null) {
    out.early = dawn();
    plan(out.v);
  } else if (c && RISE[k] && covered(g, t)) {
    out.early = dawn();
    if (!out.early || out.v >= 50) plan(out.v);
  } else if (c && !pub) {
    out.early = dawn();
    out.wait = out.early && out.v === 0; // aucun acheteur pour l'instant
  }
  return out;
}
// Le chiffre d'un jour choisi. Pour la rétention, c'est celle mesurée ce jour-là : les nouveaux de la veille (J1) ou d'il y a 7 jours (J7).
export function kpiDay(g, k, d) {
  if (d >= today()) return live(g, k);
  const lag = lagOf(k),
    c = d - lag,
    x = val(g, k, c),
    old = val(g, k, c - 1),
    n = lag && x.src === 'appli' ? tracked(g, c) : null;
  return {
    ...x,
    n: 1,
    from: c,
    to: c,
    about: !!(n && (n.about || partial(g, d))) || (k === 'rew' && x.src === 'appli'),
    rough: !!(n && n.rough),
    none: x.v == null && empty(g, c),
    blind: x.v == null && lag ? blind(g, c) : null,
    // le début de la journée manque : un total ne se compare pas à celui de la veille
    prev: old.src === 'cours' || (x.part && COUNTS.has(k)) ? null : whole(g, k, old),
  };
}
// La prévision s'écarte-t-elle assez du chiffre du moment pour valoir la peine d'être montrée ?
export const ahead = (x) => !!(x.live && x.v != null && x.est != null && Math.abs(x.est / (x.v || 1e-9) - 1) > 0.02);
// Une semaine de points, un par jour, pour la courbe : { d, v, src, plus }.
// plus : { now } le point est la prévision de ce soir, voilà le compte du moment · { app } ce que l'application avait calculé
export function week(g, k, end) {
  const out = [];
  for (let d = end - 6; d <= end; d++) {
    const x = kpiDay(g, k, d),
      soon = ahead(x),
      v = soon ? x.est : whole(g, k, x);
    if (v != null && !x.wait) out.push({ d, v, src: x.src, plus: soon ? { now: x.v } : x.src === 'roblox' && x.app != null ? { app: x.app } : null });
  }
  return out;
}
// La même chose sur n'importe quelle durée.
export function stretch(g, k, end, n) {
  const out = [];
  for (let e = end; e > end - n; e -= 7) out.unshift(...week(g, k, e).filter((x) => x.d > end - n));
  return out;
}
// Comment un chiffre s'est construit au fil d'une journée, depuis minuit UTC : [[ms, valeur]…]. null si le script n'a pas le détail par heure.
export function through(g, k, d) {
  const live = d >= today(),
    till = live ? nowH() : 24,
    c = g.days[d],
    f = { dau: 'hn', nw: 'hw', ses: 'hj', play: 'hp', d1: 'h1', d7: 'h7' }[k];
  let list = null,
    base = 1;
  if (k === 'rev') {
    if (!has(g, 'robH')) return null;
    list = new Array(24).fill(0);
    for (const p of hoursOf(g, 'robH', d)) list[Math.floor((p[0] % DAY) / HOUR)] = p[1];
  } else {
    if (!f || !c || !c[f]) return null;
    if (f !== 'hj' && !(sum(c.hn) >= c.n * 0.95)) return null;
    list = c[f];
  }
  if (lagOf(k)) {
    const n = tracked(g, d - lagOf(k));
    if (!n || !n.n) return null;
    base = n.n / 100;
  }
  const out = [],
    // l'heure en cours est déjà comptée en entier dans sa case : on ne la coupe pas
    at = (h) => (live && h >= till ? sum(list) : upTo(list, h)),
    add = (h) => {
      const v = at(h),
        n = k === 'play' ? (live && h >= till ? sum(c.hn) : upTo(c.hn, h)) : 0;
      if (k !== 'play') out.push([d * DAY + h * HOUR, v / base]);
      else if (n >= 1) out.push([d * DAY + h * HOUR, v / n / 60]);
    };
  // le jour de son arrivée, le script n'a rien vu avant : la courbe commence là
  for (let h = k !== 'rev' && partial(g, d) ? Math.floor((g.since % DAY) / HOUR) : 0; h <= Math.floor(till); h++) add(h);
  if (live && till > Math.floor(till)) add(till);
  return out;
}
// La suite de la journée, de maintenant à minuit UTC, telle qu'elle est prévue : [[ms, valeur]…]. null s'il n'y a pas de prévision.
export function tonight(g, k) {
  const x = live(g, k),
    t = today(),
    h0 = nowH();
  if (!ahead(x)) return null;
  // même allure que d'habitude entre cette heure-ci et le soir
  const f = RISE[k] || 'hn',
    done = (h) => doneShare(g, f, t, h),
    from = done(h0),
    out = [[t * DAY + h0 * HOUR, x.v]];
  for (let h = Math.floor(h0) + 1; h <= 24; h++) {
    const part = from < 1 ? Math.max(0, Math.min(1, (done(h) - from) / (1 - from))) : 1;
    out.push([t * DAY + h * HOUR, x.v + (x.est - x.v) * (h === 24 ? 1 : part)]);
  }
  return out;
}
// Courbe jour par jour : [ms, valeur, provenance].
export function curve(g, k, days, withToday) {
  const t = today(),
    out = [];
  for (let d = t - days; d <= t - (withToday ? 0 : 1); d++) {
    const x = val(g, k, d),
      v = whole(g, k, x);
    if (v != null && (withToday || x.src !== 'cours')) out.push([d * DAY, v, x.src]);
  }
  return out;
}

// ---------- À quel point les calculs tombent juste ----------
// Pour chaque journée publiée par Roblox : l'écart moyen de l'application, avec ce qu'elle avait appris (now) et sans (raw), en %.
const SCORED = ['dau', 'nw', 'ses', 'play', 'med', 'd1', 'd7', 'cvr'];
export const accuracy = (g, n = 14) =>
  once(g, `accuracy/${n}`, () => {
    const t = today(),
      byDay = new Map(),
      mean = (l, f) => sum(l.map((x) => x[f] * x.w)) / sum(l.map((x) => x.w)),
      off = (e) => (Math.exp(Math.abs(e)) - 1) * 100;
    const list = SCORED.map((k) => {
      const lag = lagOf(k),
        seen = [];
      for (let D = t - n; D < t; D++) {
        const x = gap(g, k, D - lag);
        if (!x) continue;
        const y = { D, w: x.w, raw: off(x.e), now: off(Math.log(official(g, k, D - lag) / guess(g, k, D - lag))) };
        seen.push(y);
        byDay.set(D, [...(byDay.get(D) || []), y]);
      }
      const late = seen.slice(-7);
      return seen.length ? { k, n: seen.length, now: mean(late, 'now'), raw: mean(late, 'raw'), fix: (taught(g, k, t - lag).k - 1) * 100 } : null;
    }).filter(Boolean);
    const days = [...byDay].sort((a, b) => a[0] - b[0]).map(([d, l]) => ({ d, now: mean(l, 'now'), raw: mean(l, 'raw') })),
      late = days.slice(-7);
    return days.length ? { list, days, now: sum(late.map((x) => x.now)) / late.length, raw: sum(late.map((x) => x.raw)) / late.length } : null;
  });

// ---------- Le bilan de la journée ----------
export const SETTLE = 6 * MIN; // après minuit, le temps que les serveurs envoient leurs derniers comptes
export const BILAN = ['dau', 'nw', 'ses', 'play', 'med', 'd1', 'd7', 'pay', 'cvr', 'rev', 'rew'];
// Où en est la journée `d` : 1 comptée, 2 calculée par l'application, 3 confirmée par Roblox.
export function report(g, d) {
  const lines = BILAN.map((k) => ({ k, ...val(g, k, d - lagOf(k)) }));
  const off = official(g, 'dau', d) != null,
    late = d === today() - 1 && Date.now() % DAY < SETTLE,
    app = !!g.days[d] && !late;
  return { d, lines, app, off, late, part: partial(g, d), step: d >= today() ? 1 : off ? 3 : app ? 2 : 1 };
}
// Heures (UTC) d'une journée : joueurs présents en moyenne selon le script.
export const presence = (g, d) => {
  const c = counted(g, d);
  return c && c.hp ? c.hp.map((s, h) => [(d * 24 + h) * HOUR, s / 3600]) : [];
};
