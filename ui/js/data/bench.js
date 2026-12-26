// Les repères de Roblox : où se place ton jeu parmi ceux du même genre (0 = dernier, 50 = le milieu, 90 = top 10 %).
//
// L'étiquette, la couleur, la barre et le texte viennent tous de `rank` : ils ne peuvent pas se contredire.
import { net } from '../core/bridge.js';
import { me } from '../core/store.js';
import { DAY, HOUR, MIN, today, dayOf } from '../core/format.js';
import { G, CAT, keep, changed } from './roblox.js';
import { kpi } from './day.js';

const PCT = new Set(['d1', 'd7', 'cvr', 'ptr']);
// Pour chaque chiffre : le nom du repère du jour, puis celui de la moyenne sur 7 jours.
const NAMES = {
  play: ['AveragePlayTimeMinutesPerDAU', 'L7AveragePlayTimeMinutesPerDAU'],
  d1: ['ForwardD1Retention', 'L7AverageForwardD1Retention'],
  d7: ['ForwardD7Retention', 'L7AverageForwardD7Retention'],
  cvr: ['PayingUsersCVR', 'L7AveragePayingUsersCVR'],
  arppu: ['AverageRevenuePerPayingUser', 'L7AverageRevenuePerPayingUser'],
  ptr: ['RFYPlayThroughRate', 'L7AverageRFYPlayThroughRate'],
  len: ['AverageSessionLengthMinutes', null],
};
export const benched = (k) => k in NAMES;
const GENRES = {
  action: 'jeux d’action',
  adventure: 'jeux d’aventure',
  education: 'jeux éducatifs',
  entertainment: 'jeux de divertissement',
  obby_and_platformer: 'obbys',
  obby: 'obbys',
  party_and_casual: 'jeux de fête',
  puzzle: 'jeux de réflexion',
  rpg: 'RPG',
  roleplay_and_avatar_sim: 'jeux de rôle',
  roleplay: 'jeux de rôle',
  shooter: 'jeux de tir',
  shopping: 'boutiques',
  simulation: 'simulateurs',
  social: 'jeux sociaux',
  sports_and_racing: 'jeux de sport et de course',
  strategy: 'jeux de stratégie',
  survival: 'jeux de survie',
  utility_and_other: 'autres jeux',
};
export const genreName = (x) => GENRES[String(x || '').toLowerCase()] || (x ? `jeux « ${String(x).replace(/_/g, ' ')} »` : 'jeux du même genre');

async function card(key, id, metric) {
  const r = await net('GET', `https://apis.roblox.com/universe-analytics-insights/v2/universes/${id}/insights/benchmark-scorecard?metric=${metric}`, {
    key,
    tries: 1,
  });
  if (!r.ok) return null;
  const j = r.json,
    b = (j.availableBenchmarks || []).find((x) => x.benchmarkType === j.recommendedType) || (j.availableBenchmarks || [])[0],
    m = (b && b.percentileMap) || j.percentileMap || {};
  if (!(m['50'] >= 0)) return { t: Date.now(), none: true };
  return {
    t: Date.now(),
    d: j.metricTime ? dayOf(Date.parse(j.metricTime)) : 0,
    v: j.currentValue,
    p: (b && b.currentPercentile) ?? j.currentPercentile,
    p50: m['50'],
    p90: m['90'],
    genre: (b && b.genre) || '',
  };
}
// Un jeu après l'autre : les demandes s'attendent au lieu de se marcher dessus.
let chain = Promise.resolve();
const waiting = new Set();
export function loadCards(id, force) {
  if (waiting.has(id)) return chain;
  waiting.add(id);
  chain = chain
    .then(() => load(id, force))
    .catch(() => {})
    .then(() => waiting.delete(id));
  return chain;
}
async function load(id, force) {
  const p = me(),
    g = G(id);
  if (!p || !p.key || (g.auth && !force)) return;
  const seen = (g.q.dau && g.q.dau.seen) || 0,
    age = Date.now() - (g.cardsAt || 0);
  if (!force && g.cardsAt && g.cardsAt > seen && age < 3 * HOUR) return;
  if (!force && age < 5 * MIN) return;
  g.cardsAt = Date.now();
  const four = async (all, run) => {
    for (let i = 0; i < all.length; i += 4) {
      await Promise.all(all.slice(i, i + 4).map((x) => run(x).catch(() => {}))); // repère indisponible : on garde l'ancien
      changed(id);
    }
  };
  await four(Object.values(NAMES).flat().filter(Boolean), async (m) => {
    const c = await card(p.key, id, m);
    if (c) g.cards[m] = c;
  });
  await four(Object.keys(NAMES), async (k) => {
    const c = await askSeries(p.key, id, NAMES[k][0], 40);
    if (c) g.bm[k] = c;
  });
  // Deux signaux de l'accueil servent aussi à la note de potentiel : les départs rapides et les amis.
  await four(
    ['s60', 'sCo1'].filter((k) => force || Date.now() - ((g.bm[k] || {}).t || 0) > 12 * HOUR),
    async (k) => {
      const c = await askSeries(p.key, id, CAT[k].m, 40);
      if (c) g.bm[k] = c;
    },
  );
  keep(id);
}

// ---------- Les repères jour par jour ----------
// { genre, low (vrai si plus petit = mieux), mid et top : [[jour, valeur]…] }
const iso = (d) => new Date(d * DAY).toISOString().replace(/\.\d{3}Z$/, 'Z');
export async function askSeries(key, id, metric, days, type) {
  const r = await net('POST', `https://apis.roblox.com/analytics-benchmark/v1/universes/${id}/benchmarks`, {
    key,
    tries: 1,
    body: { metric, startTime: iso(today() - days), endTime: iso(today()), ...(type ? { benchmarkType: type } : {}) },
  });
  if (!r.ok) return null;
  const j = r.json,
    low = /MINIMIZE/.test(j.objective || ''),
    out = { t: Date.now(), low, genre: '', mid: [], top: [] };
  for (const v of (j.result && j.result.values) || []) {
    const pc = ((v.breakdownValue || []).find((x) => x.dimension === 'Percentile') || {}).value,
      list = (v.dataPoints || []).map((x) => [dayOf(Date.parse(x.time)), Number(x.value) || 0]).sort((a, b) => a[0] - b[0]);
    if (String(pc) === '50') out.mid = list;
    else if (String(pc) === (low ? '10' : '90')) out.top = list;
    const m = (v.dataPoints || [])[0] && v.dataPoints[0].metadata;
    if (m && m.genre) out.genre = m.genre;
  }
  // Pas de repère par genre : on prend celui des jeux semblables quand Roblox en a un.
  if (!out.mid.length && !type && (j.availableTypes || []).includes('BENCHMARK_TYPE_SIMILARITY'))
    return askSeries(key, id, metric, days, 'BENCHMARK_TYPE_SIMILARITY');
  return out;
}
// Les repères des signaux de l'accueil, demandés seulement si on ouvre l'écran Algorithme.
const SIGNALS = ['s60', 'sPt1', 'sPt7', 'sPt28', 'sPd7', 'sPd28', 'sQp1', 'sQp7', 'sQp28', 'sCo1', 'sCo7', 'sCo28', 'sRb1', 'sRb7', 'sRb28'];
export async function loadSignals(id) {
  const p = me(),
    g = G(id),
    due = SIGNALS.filter((k) => Date.now() - ((g.bm[k] || {}).t || 0) > 12 * HOUR);
  if (!p || !p.key || g.auth || !due.length || Date.now() - (g.sigTry || 0) < 2 * MIN) return;
  g.sigTry = Date.now();
  for (let i = 0; i < due.length; i += 4) {
    await Promise.all(
      due.slice(i, i + 4).map(async (k) => {
        const s = await askSeries(p.key, id, CAT[k].m, 40).catch(() => null);
        if (s) g.bm[k] = s;
      }),
    );
    changed(id);
  }
  keep(id);
}
// Repère moyen entre deux jours ; s'il manque, le dernier connu juste avant.
export function markOf(s, from, to) {
  if (!s || !s.mid.length || from == null) return null;
  const avg = (list) => {
    const inside = list.filter((x) => x[0] >= from && x[0] <= to);
    if (inside.length) return inside.reduce((a, x) => a + x[1], 0) / inside.length;
    const before = list.filter((x) => x[0] < from && x[0] >= from - 10).pop() || list.find((x) => x[0] > to && x[0] <= to + 10);
    return before ? before[1] : null;
  };
  const mid = avg(s.mid),
    top = avg(s.top);
  return mid == null ? null : { mid, top: top == null ? (s.low ? mid / 3 : mid * 3) : top, genre: s.genre, low: s.low };
}
export const factor = (k) => (PCT.has(k) ? 100 : 1);
export function marks(g, k, from, to) {
  const f = factor(k),
    m = markOf(g.bm && g.bm[k], from, to);
  if (m) return { mid: m.mid * f, top: m.top * f, genre: m.genre };
  const n = NAMES[k],
    c = n && [to - from >= 6 ? g.cards[n[1]] : null, g.cards[n[0]], g.cards[n[1]]].find((x) => x && !x.none);
  return c ? { mid: c.p50 * f, top: (c.p90 || c.p50 * 3) * f, genre: c.genre } : null;
}

// ---------- Place et couleur ----------
// Part d'une courbe en cloche située à gauche de z (formule d'Abramowitz et Stegun).
export function bell(z) {
  const t = 1 / (1 + 0.2316419 * Math.abs(z)),
    tail = 0.39894228 * Math.exp((-z * z) / 2) * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return z > 0 ? 1 - tail : tail;
}
const TOP = 1.281552; // là où se trouvent les 10 % meilleurs sur la cloche
// Place estimée (0 à 99) d'une valeur, à partir des deux repères de Roblox : le milieu (50) et le meilleur dixième (90).
// Les jeux se répartissent en cloche, à condition de compter en « fois plus » et non en « de plus ».
// Comparée à neuf places officielles relevées sur trois jeux, cette courbe se trompe de 4 points en moyenne (tests/reperes.mjs).
export function place(v, mid, top, low) {
  const a = low ? mid : top,
    b = low ? top : mid;
  if (!(v > 0)) return low ? 99 : 0;
  if (b > 0 && a > b) return Math.max(0, Math.min(99, 100 * bell((TOP * Math.log(low ? mid / v : v / mid)) / Math.log(a / b))));
  // Un repère à zéro : la cloche ne s'applique pas, on va tout droit d'un repère à l'autre.
  let p;
  if (low) p = v < mid ? 50 + ((mid - v) / mid) * 40 : mid ? 50 * (mid / v) ** 2 : 0;
  else p = v >= top ? 90 : v >= mid ? 50 + ((v - mid) / (top - mid || 1)) * 40 : 50 * (v / mid) ** 2;
  return Math.max(0, Math.min(99, p));
}
// Rouge loin du milieu, orange, jaune juste avant 50 %, vert clair après, vert foncé dans le top 10 %.
export const LEVELS = [
  { min: 90, id: 6, text: 'Top 10 %', icon: 'trophy' },
  { min: 72, id: 5, text: 'Bien au-dessus de 50 %', icon: 'check' },
  { min: 50, id: 4, text: 'Au-dessus de 50 %', icon: 'check' },
  { min: 38, id: 3, text: 'Presque à 50 %', icon: 'up' },
  { min: 20, id: 2, text: 'Sous 50 %', icon: 'fall' },
  { min: 0, id: 1, text: 'Loin des 50 %', icon: 'fall' },
];
export const level = (p) => LEVELS.find((l) => p >= l.min) || LEVELS[5];
// Où poser le repère sur la barre, en % de sa largeur : trois segments séparés, coupés à 50 et à 90.
export const spot = (p) => (p < 50 ? (p / 50) * 56 : p < 90 ? 57.5 + ((p - 50) / 40) * 29 : 88 + ((p - 90) / 10) * 12);
// Tout ce qu'il faut pour montrer une valeur face à deux repères. `given` : la place annoncée par Roblox, si elle existe.
export function judge(v, m, given) {
  if (v == null || !m || (!m.mid && !v)) return null;
  const good = m.low ? v <= m.mid : v >= m.mid,
    top = m.low ? v <= m.top : v >= m.top,
    side = (p) => (p >= 90 ? 2 : p >= 50 ? 1 : 0);
  let p = Math.round(place(v, m.mid, m.top, m.low));
  const want = top ? 2 : good ? 1 : 0;
  p = want === 2 ? Math.max(90, p) : want === 1 ? Math.max(50, Math.min(89, p)) : Math.min(49, p); // l'arrondi ne fait pas passer une ligne
  // Roblox se trompe de place quand un jeu a moins d'une semaine : on ne la garde que si elle dit la même chose que les repères.
  const about = given == null || side(given) !== want;
  if (!about) p = Math.max(0, Math.min(99, Math.round(given))); // jamais « mieux que 100 % »
  return {
    p,
    about,
    mid: m.mid,
    top: m.top,
    low: !!m.low,
    genre: genreName(m.genre),
    good,
    best: top,
    lv: level(p),
    gap: Math.abs((good ? m.top : m.mid) - v),
  };
}
// La phrase qui va avec la jauge.
export const phrase = (r) =>
  r.p < 1 ? `Presque tous les ${r.genre} font mieux.` : `Mieux ${r.about ? 'qu’environ' : 'que'} ${r.p} % des ${r.genre}.`;
// Moyenne officielle sur 7 jours, telle qu'affichée par Roblox (null si elle est trop ancienne).
export function week7(g, k) {
  const c = NAMES[k] && g.cards[NAMES[k][1]];
  return c && !c.none && today() - c.d <= 3 + ({ d1: 1, d7: 7 }[k] || 0) ? { v: c.v * factor(k), d: c.d } : null;
}
// Le chiffre des 7 ou 30 dernières journées finies. Sur 7 jours, la moyenne publiée par Roblox passe devant la nôtre.
export function overDays(g, k, days) {
  const x = kpi(g, k, days),
    w = days === 7 ? week7(g, k) : null;
  return w && x.v != null && x.src !== 'appli' && !x.app ? { ...x, v: w.v, src: 'roblox' } : x;
}
// Place la plus récente connue d'un chiffre, d'après la seule carte de Roblox (pour l'accueil : rien d'autre à demander).
export function lastRank(g, k) {
  const c = NAMES[k] && [g.cards[NAMES[k][1]], g.cards[NAMES[k][0]]].find((x) => x && !x.none);
  return c ? judge(c.v, { mid: c.p50, top: c.p90 || c.p50 * 3, genre: c.genre }, c.p) : null;
}
// Place d'un chiffre. `x` : la valeur et les jours qu'elle couvre ; `full` : le jeu a des données sur toute la période.
export function rank(g, k, x, full) {
  const n = NAMES[k];
  if (!n || !x || x.v == null) return null;
  const v = x.est ?? x.v,
    long = x.to - x.from >= 6,
    c = g.cards[n[long ? 1 : 0]],
    same = c && !c.none && !x.live && c.d === x.to && Math.abs(c.v * factor(k) - v) <= Math.max(1e-6, Math.abs(v) * 0.006);
  const m = same ? { mid: c.p50 * factor(k), top: (c.p90 || c.p50 * 3) * factor(k), genre: c.genre } : marks(g, k, x.from, x.to);
  return judge(v, m, same && full !== false ? c.p : null);
}
