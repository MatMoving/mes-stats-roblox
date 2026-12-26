// Les repères de Roblox : où se place ton jeu parmi ceux du même genre (0 = dernier, 50 = la médiane, 90 = top 10 %).
import { net } from '../core/bridge.js';
import { me } from '../core/store.js';
import { HOUR, MIN, today, dayOf } from '../core/format.js';
import { G, keep, changed } from './roblox.js';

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
let busy = false;
export async function loadCards(id, force) {
  const p = me(),
    g = G(id);
  if (!p || !p.key || busy || (g.auth && !force)) return;
  const seen = (g.q.dau && g.q.dau.seen) || 0,
    age = Date.now() - (g.cardsAt || 0);
  if (!force && g.cardsAt && g.cardsAt > seen && age < 3 * HOUR) return;
  if (!force && age < 5 * MIN) return;
  busy = true;
  g.cardsAt = Date.now();
  try {
    const list = Object.values(NAMES).flat().filter(Boolean);
    for (let i = 0; i < list.length; i += 4) {
      await Promise.all(
        list.slice(i, i + 4).map(async (m) => {
          try {
            const c = await card(p.key, id, m);
            if (c) g.cards[m] = c;
          } catch {
            /* repère indisponible : on garde l'ancien */
          }
        }),
      );
      changed(id);
    }
    keep(id);
  } finally {
    busy = false;
  }
}
// Moyenne officielle sur 7 jours, telle qu'affichée par Roblox (null si elle est trop ancienne).
export function week(g, k) {
  const c = NAMES[k] && g.cards[NAMES[k][1]];
  return c && !c.none && today() - c.d <= 3 + ({ d1: 1, d7: 7 }[k] || 0) ? { v: PCT.has(k) ? c.v * 100 : c.v, d: c.d } : null;
}
// Place d'une valeur : la vraie si c'est celle que Roblox a classée, sinon estimée entre les deux repères connus.
export function rank(g, k, period, value) {
  const n = NAMES[k];
  if (!n || value == null) return null;
  const c = [period > 1 ? g.cards[n[1]] : null, g.cards[n[0]], g.cards[n[1]]].find((x) => x && !x.none);
  if (!c) return null;
  const f = PCT.has(k) ? 100 : 1,
    p50 = c.p50 * f,
    p90 = (c.p90 || c.p50 * 3) * f,
    v = c.v * f;
  const same = Math.abs(v - value) <= Math.max(1e-6, Math.abs(v) * 0.006);
  let p = c.p;
  if (!same)
    p =
      value < p50
        ? p50
          ? (value / p50) * 50
          : 0
        : value < p90
          ? 50 + ((value - p50) / (p90 - p50 || 1)) * 40
          : Math.min(99, 90 + ((value - p90) / (p90 || 1)) * 9);
  if (!same && value < p50) p = Math.min(p, 49); // l'arrondi ne doit pas faire passer la ligne
  return {
    p: Math.max(0, Math.min(99, Math.round(p))),
    about: !same,
    p50,
    p90,
    genre: genreName(c.genre),
    good: value >= p50,
    top: value >= p90,
    d: c.d,
  };
}
export const verdict = (r) => (!r ? null : r.top ? 'Top 10 %' : r.good ? 'Au-dessus de 50 %' : 'Sous 50 %');
