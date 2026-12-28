// Démonstration : trois jeux inventés et un faux Roblox qui répond comme le vrai.
// Sert à montrer l'application sans clé, et à la tester. Aucun de ces chiffres n'est réel.
import { DAY, HOUR, MIN, today } from '../core/format.js';
import { EDGES } from './day.js';
import { share as kept, HOLD } from './primes.js';

const hash = (t) => {
  let h = 2166136261;
  for (const c of String(t)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
};
const rnd = (seed) => {
  let a = hash(seed);
  a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const wob = (seed, size) => 1 + (rnd(seed) - 0.5) * 2 * size;
const cloudy = (a, b, body) =>
  'data:image/svg+xml,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 90" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="160" height="90" fill="url(#g)"/>${body}</svg>`,
  );
const ART = [
  [
    '#3b5bdb',
    '#9775fa',
    '<g fill="#fff" opacity=".92"><rect x="44" y="30" width="40" height="30" rx="12" transform="rotate(-14 64 45)"/><rect x="82" y="34" width="40" height="30" rx="12" fill="#ffd8a8" transform="rotate(12 102 49)"/></g><g fill="#fff" opacity=".6"><circle cx="30" cy="22" r="3"/><circle cx="130" cy="20" r="4"/><circle cx="80" cy="16" r="2.5"/><circle cx="136" cy="70" r="3"/></g>',
  ],
  [
    '#2b8a3e',
    '#0b7285',
    '<path d="M20 90 L66 34 Q80 22 94 34 L140 90Z" fill="#5c3d2e"/><path d="M62 39 Q80 22 98 39 Q90 50 84 42 Q78 56 72 44 Q66 50 62 39Z" fill="#ff922b"/><g fill="#ffc078"><circle cx="70" cy="18" r="4"/><circle cx="88" cy="12" r="3"/><circle cx="99" cy="22" r="2.5"/></g>',
  ],
  [
    '#e8590c',
    '#c2255c',
    '<g fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"><path d="M48 26h10l10 32h34l8-24H62"/></g><g fill="#fff"><circle cx="72" cy="70" r="6"/><circle cx="98" cy="70" r="6"/></g><g stroke="#ffe8cc" stroke-width="3" opacity=".7"><path d="M16 40h20M10 54h26M20 68h18"/></g>',
  ],
];
export const GAMES = [
  {
    id: '9000000001',
    place: '9100000001',
    name: 'Bataille de Coussins',
    base: 2600,
    grow: 0.006,
    play: 11.4,
    d1: 9.6,
    d7: 1.9,
    cvr: 0.62,
    arppu: 96,
    ptr: 2.1,
    gone: 17,
    genre: 'party_and_casual',
    max: 12,
    art: 0,
  },
  {
    id: '9000000002',
    place: '9100000002',
    name: 'Mon Petit Volcan',
    base: 940,
    grow: 0.012,
    play: 19.2,
    d1: 6.1,
    d7: 0.8,
    cvr: 1.35,
    arppu: 148,
    ptr: 1.2,
    gone: 15,
    genre: 'simulation',
    max: 8,
    art: 1,
  },
  {
    id: '9000000003',
    place: '9100000003',
    name: 'Course de Caddies',
    base: 310,
    grow: -0.004,
    play: 5.2,
    d1: 3.4,
    d7: 0.3,
    cvr: 0.21,
    arppu: 41,
    ptr: 0.9,
    gone: 33,
    genre: 'sports_and_racing',
    max: 16,
    art: 2,
  },
];
export const PROFILE = () => ({
  id: 'demo',
  name: 'Démo',
  key: 'demonstration',
  rbx: { id: '1', name: 'StudioDemo', avatar: '' },
  games: GAMES.map((g) => ({ universeId: g.id, placeId: g.place, name: g.name, icon: cloudy(...ART[g.art]), cover: cloudy(...ART[g.art]) })),
  cfg: { page: 'resume', period: 1 },
});
const SOURCES = [
  ['HomeRecommendation', 0.46, 1.12],
  ['SponsoredAds', 0.24, 0.55],
  ['Moments', 0.13, 0.7],
  ['Search', 0.08, 1.5],
  ['Friends', 0.06, 1.9],
  ['Others', 0.03, 1],
];
// Trois histoires : l'accueil passe devant les pubs · un test de pub à son 2e jour · un jeu qui ne marche pas, au 3e jour de pub.
function mixOf(g, d) {
  const ago = today() - 2 - d,
    up = 1 / (1 + Math.exp((ago - 4.5) * 0.75)),
    home = g.art === 0 ? 0.07 + 0.4 * up : g.art === 1 ? 0.1 + 0.08 * up : 0,
    ads = !campaignOn(g, d) ? 0 : g.art === 0 ? 0.55 - 0.33 * up : g.art === 1 ? 0.46 : 0.78,
    left = 1 - home - ads;
  return SOURCES.map(([v, , q], i) => [v, i === 0 ? home : i === 1 ? ads : left * [0, 0, 0.42, 0.27, 0.2, 0.11][i], q]);
}
const PLATFORMS = [
  ['Phone', 0.57],
  ['Computer', 0.27],
  ['Tablet', 0.12],
  ['Console', 0.04],
];
const COUNTRIES = [
  ['US', 0.27],
  ['BR', 0.12],
  ['FR', 0.09],
  ['PH', 0.08],
  ['MX', 0.07],
  ['ID', 0.06],
  ['GB', 0.05],
  ['DE', 0.04],
];
const PRODUCTS = [
  ['Pass VIP', 'GamePass', 349, 0.3],
  ['Coussin doré', 'GamePass', 175, 0.22],
  ['1 000 pièces', 'DevProduct', 70, 0.28],
  ['Relance', 'DevProduct', 18, 0.12],
  ['Pluie de plumes', 'DevProduct', 35, 0.08],
];
const SHAPE = [
  0.62, 0.58, 0.55, 0.5, 0.44, 0.4, 0.4, 0.45, 0.55, 0.68, 0.8, 0.92, 1.02, 1.12, 1.22, 1.36, 1.5, 1.62, 1.7, 1.68, 1.5, 1.24, 0.98, 0.78,
];
const SHAPE_SUM = SHAPE.reduce((a, b) => a + b, 0);

// La vérité d'une journée d'un jeu inventé. Le premier jeu s'est nettement amélioré depuis quelques jours.
function truth(g, d) {
  const s = g.id + d,
    up = 1 / (1 + Math.exp((today() - 3.4 - d) * 0.8)),
    lift = (from, to) => (g.art === 0 ? from + (to - from) * up : 1),
    week = [1.18, 0.9, 0.88, 0.9, 0.95, 1.08, 1.24][(d + 4) % 7],
    dau = Math.round(g.base * Math.exp(g.grow * (d - today())) * week * wob(s + 'a', 0.07)),
    nw = Math.round(dau * (0.62 + rnd(s + 'n') * 0.1));
  const play = g.play * lift(0.5, 1.05) * wob(s + 'p', 0.08),
    ses = Math.round(dau * (1.18 + rnd(s + 's') * 0.1)),
    cvr = g.cvr * lift(0.34, 1.1) * wob(s + 'c', 0.25),
    pay = Math.round((dau * cvr) / 100),
    arppu = g.arppu * wob(s + 'r', 0.2);
  return {
    dau,
    nw,
    play,
    ses,
    len: (play * dau) / ses,
    d1: g.d1 * lift(0.4, 1.32) * wob(s + '1', 0.1),
    d7: g.d7 * lift(0.45, 1.1) * wob(s + '7', 0.2),
    d30: g.d7 * 0.3 * wob(s + '30', 0.4),
    pay,
    cvr: (pay / dau) * 100,
    rev: Math.round(pay * arppu),
    ptr: g.ptr * lift(0.55, 1.1) * wob(s + 't', 0.12),
    bounce: g.gone * wob(s + 'b', 0.1),
  };
}
const ccuAt = (g, ms) => {
  const d = Math.floor(ms / DAY),
    t = truth(g, d),
    h = (ms % DAY) / HOUR,
    i = Math.floor(h),
    k = h - i,
    shape = SHAPE[i] * (1 - k) + SHAPE[(i + 1) % 24] * k;
  return ((t.dau * t.play) / 1440) * ((shape * 24) / SHAPE_SUM) * wob(g.id + Math.floor(ms / MIN / 4), 0.1);
};
const robuxAt = (g, hour) => {
  const d = Math.floor((hour * HOUR) / DAY),
    t = truth(g, d);
  return Math.round(((t.rev * SHAPE[hour % 24]) / SHAPE_SUM) * wob(g.id + 'h' + hour, 0.7));
};
const median = (g, seed) => g.play * 60 * 0.42 * wob(seed, 0.12);
const officialUntil = () => today() - (Date.now() % DAY > 17 * HOUR ? 1 : 2); // comme le vrai : la journée d'hier est publiée vers 17 h UTC

const DAILY = {
  DailyActiveUsers: (t) => t.dau,
  Visits: (t) => t.ses,
  AveragePlayTimeMinutesPerDAU: (t) => t.play,
  AverageSessionLengthMinutes: (t) => t.len,
  DailyRevenue: (t) => t.rev,
  PayoutRobuxV2: () => 0, // donné par source, plus bas
  PayingUsers: (t) => t.pay,
  PayingUsersCVR: (t) => t.cvr / 100,
  AverageRevenuePerPayingUser: (t) => (t.pay ? t.rev / t.pay : null),
  AverageRevenuePerUser: (t) => t.rev / t.dau,
  ForwardD1Retention: (t) => t.d1 / 100,
  ForwardD7Retention: (t) => t.d7 / 100,
  ForwardD30Retention: (t) => t.d30 / 100,
  RFYPlayThroughRate: (t) => t.ptr / 100,
  DauMauStickiness: () => 0.11,
  MonthlyActiveUsers: (t) => t.dau * 14.2,
  UniqueUsersWithPlaySessions: (t) => t.nw,
  UniqueUsersWithImpressions: (t) => t.nw * 46,
  SessionDurationSecondsP50: (t, g, d) => median(g, g.id + d),
  RFYDuration0To60: (t) => t.bounce / 130,
  RFYDuration61To180: (t) => t.bounce / 95,
  RFYD1Playtime: (t) => t.play * 0.92,
  RFYD2To7Playtime: (t) => t.play * t.d1 * 0.034,
  RFYD8To28Playtime: (t) => t.play * t.d7 * 0.07,
  RFYD2To7PlayDays: (t) => t.d1 * 0.031,
  RFYD8To28PlayDays: (t) => t.d7 * 0.066,
  RFYD1QualifiedPlaySessions: () => 1.08,
  RFYD2To7QualifiedPlaySessions: (t) => t.d1 * 0.034,
  RFYD8To28QualifiedPlaySessions: (t) => t.d7 * 0.07,
  RFYD1CoplayDays: (t) => t.d1 * 0.012,
  RFYD2To7CoplayDays: (t) => t.d1 * 0.004,
  RFYD8To28CoplayDays: (t) => t.d7 * 0.009,
  RFYD1RobuxSpend: (t) => (t.rev / t.dau) * 0.6,
  RFYD2To7RobuxSpend: (t) => (t.rev / t.dau) * 0.31,
  RFYD8To28RobuxSpend: (t) => (t.rev / t.dau) * 0.12,
  ServerFrameRateAvg: (t, g, d) => 59.2 + rnd(g.id + 'f' + d) * 0.7,
  ClientFpsAvg: (t, g, d) => 54 + rnd(g.id + 'c' + d) * 5,
  ServerCrashCount: (t, g, d) => (rnd(g.id + 'x' + d) > 0.82 ? 1 : 0),
  PeakConcurrentPlayers: (t, g, d) => Math.max(...SHAPE.map((_, h) => ccuAt(g, d * DAY + h * HOUR + 30 * MIN))),
};
// ---------- Les pubs inventées ----------
// Une campagne : jours (par rapport à aujourd'hui), budget, et ses miniatures [image, part du budget, CTR en %].
const CAMPAIGNS = {
  9000000001: [
    {
      id: 'c0a80101-0001-4000-8000-000000000001',
      name: 'Lancement',
      from: -31,
      to: -18,
      budget: ['LIFETIME', 330],
      shots: [
        [71000011, 0.62, 2.6],
        [71000012, 0.27, 2.1],
        [71000013, 0.11, 1.5],
      ],
    },
    {
      id: 'c0a80101-0002-4000-8000-000000000002',
      name: 'Soirée pyjama',
      from: -12,
      to: 4,
      budget: ['LIFETIME', 320],
      shots: [
        [71000014, 0.55, 3.9],
        [71000011, 0.21, 2.8],
        [71000015, 0.13, 3.3],
        [71000016, 0.085, 1.4],
        [71000017, 0.025, 2.2],
      ],
    },
  ],
  9000000002: [
    {
      id: 'c0a80102-0001-4000-8000-000000000001',
      name: 'Test 3 jours',
      from: -1,
      to: 1,
      budget: ['DAILY', 12],
      learning: true,
      shots: [
        [71000021, 0.48, 3.4],
        [71000022, 0.33, 3.1],
        [71000023, 0.19, 2.2],
      ],
    },
  ],
  9000000003: [
    {
      id: 'c0a80103-0001-4000-8000-000000000001',
      name: 'Premier essai',
      from: -2,
      to: 5,
      budget: ['LIFETIME', 60],
      shots: [
        [71000031, 0.7, 1.9],
        [71000032, 0.3, 1.2],
      ],
    },
  ],
};
// La campagne qui tournait ce jour-là.
const campaignOn = (g, d) => (CAMPAIGNS[g.id] || []).find((x) => d - today() >= x.from && d - today() <= x.to);
const dayShare = (d) =>
  d < today() ? 1 : d > today() ? 0 : SHAPE.reduce((a, s, i) => a + s * Math.max(0, Math.min(1, (Date.now() % DAY) / HOUR - i)), 0) / SHAPE_SUM;
// Ce que chaque annonce a fait ce jour-là. Les totaux du jeu, des campagnes et des miniatures sortent tous d'ici : ils tombent juste.
function adsOn(g, d) {
  const c = campaignOn(g, d),
    k = dayShare(d);
  if (!c || !k) return [];
  const players = truth(g, d).nw * mixOf(g, d)[1][1],
    all = players * 1.32 * k,
    w = c.shots.map(([img, part, ctr]) => part * ctr * wob(`${img}${d}`, 0.12)),
    sumW = w.reduce((a, x) => a + x, 0);
  return c.shots.map(([img, part, ctr], i) => {
    const clk = Math.round((all * w[i]) / sumW),
      rate = ctr * wob(`${img}c${d}`, 0.07);
    return {
      c: c.id,
      a: `${c.id.slice(0, 13)}-ad${i}`,
      img,
      clk,
      imp: Math.round((clk / rate) * 100),
      usd: Math.round(players * 0.027 * k * part * 100) / 100,
    };
  });
}
const AD_FIELD = { SponsoredAdsSpendUsd: 'usd', SponsoredAdsClicks: 'clk', SponsoredAdsImpressions: 'imp' };
// Part de chaque groupe dans les pubs, et son taux de clic par rapport à la moyenne.
const AD_CUT = {
  Platform: [
    ['Phone', 0.55, 0.9],
    ['Computer', 0.28, 1.35],
    ['Tablet', 0.13, 0.85],
    ['Console', 0.04, 0.6],
  ],
  AgeGroup: [
    ['Under13', 0.36, 1.18],
    ['13To17', 0.4, 0.98],
    ['18To24', 0.17, 0.8],
    ['Over25', 0.07, 0.62],
  ],
  Gender: [
    ['Male', 0.5, 0.95],
    ['Female', 0.42, 1.1],
    ['Unknown', 0.08, 0.8],
  ],
};
function adMetrics(g, b) {
  const f = AD_FIELD[b.metric],
    from = Date.parse(b.startTime),
    to = Math.min(Date.parse(b.endTime), Date.now()),
    by = b.breakdown || [],
    days = [];
  for (let d = Math.floor(from / DAY); d * DAY < to; d++) days.push(d);
  const point = (t, v) => ({ time: new Date(t).toISOString(), value: v }),
    total = (d) => adsOn(g, d).reduce((a, x) => a + x[f], 0);
  if (b.granularity === 'OneHour') {
    const out = [];
    for (let t = Math.ceil(from / HOUR) * HOUR; t < to; t += HOUR) {
      const d = Math.floor(t / DAY),
        share = (SHAPE[(t % DAY) / HOUR] / SHAPE_SUM) * Math.min(1, (Date.now() - t) / HOUR),
        whole = total(d) / (dayShare(d) || 1);
      if (whole) out.push(point(t, f === 'usd' ? whole * share : Math.round(whole * share)));
    }
    return out.length ? [{ breakdowns: [], dataPoints: out }] : [];
  }
  const line = new Map(), // clé → { breakdowns, points }
    put = (key, breakdowns, d, v) => {
      const x = line.get(key) || line.set(key, { breakdowns, dataPoints: [] }).get(key);
      if (b.granularity !== 'None') x.dataPoints.push(point(d * DAY, v));
      else if (x.dataPoints.length) x.dataPoints[0].value += v;
      else x.dataPoints.push(point(from, v));
    };
  for (const d of days)
    for (const x of adsOn(g, d)) {
      const cut = AD_CUT[by[0]];
      if (cut) {
        for (const [v, part, q] of cut) put(v, [{ dimension: by[0], value: v }], d, x[f] * part * (f === 'clk' ? q : 1));
        continue;
      }
      const dims = by.map((k) => ({ dimension: k, value: k === 'AdId' ? x.a : x.c })),
        key = dims.map((k) => k.value).join('/'),
        same = b.granularity !== 'None' && line.get(key),
        last = same && same.dataPoints[same.dataPoints.length - 1];
      if (last && Date.parse(last.time) === d * DAY) last.value += x[f];
      else put(key, dims, d, x[f]);
    }
  return [...line.values()];
}
const campaignJson = (g, c) => {
  const t = today(),
    now = -c.to > 0;
  return {
    id: c.id,
    name: c.name,
    status: 'ACTIVE',
    deliveryStatus: now ? 'NOT_SERVING' : 'SERVING',
    deliveryStatusReasons: now ? ['COMPLETED'] : c.learning ? ['LEARNING'] : [],
    objective: 'PLAYS',
    budget: { type: c.budget[0], amountMicros: String(c.budget[1] * 1e6) },
    schedule: {
      startTime: new Date((t + c.from) * DAY + 9 * HOUR).toISOString(),
      endTime: new Date((t + c.to) * DAY + 23 * HOUR).toISOString(),
      durationInDays: c.to - c.from + 1,
    },
    creativeAssetIds: c.shots.map((s) => String(s[0])),
    targeting: { audienceType: 'ALL_PLAYERS' },
    targetUniverseId: g.id,
    updateTime: new Date((t + c.from) * DAY).toISOString(),
  };
};
// Des miniatures dessinées pour la démonstration.
const LOOKS = [
  ['#3b5bdb', '#9775fa'],
  ['#0b7285', '#22b8cf'],
  ['#c2255c', '#f783ac'],
  ['#e67700', '#ffd43b'],
  ['#2b8a3e', '#8ce99a'],
  ['#5f3dc4', '#ff8787'],
  ['#364fc7', '#66d9e8'],
];
const SIGNS = [
  '<path d="M80 18l7 16 17 2-13 11 4 17-15-9-15 9 4-17-13-11 17-2z" fill="#fff" opacity=".95"/>',
  '<g fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"><path d="M112 66L134 44M120 40h16v16"/></g>',
  '<circle cx="124" cy="26" r="13" fill="#fff"/><path d="M124 18v9M124 32v1" stroke="#c92a2a" stroke-width="4" stroke-linecap="round"/>',
  '<g fill="#fff" opacity=".9"><circle cx="22" cy="24" r="6"/><circle cx="38" cy="16" r="4"/><circle cx="138" cy="70" r="7"/></g>',
];
const shotArt = (id) => {
  const n = Number(id) % 100,
    game = Math.max(0, Math.floor(n / 10) - 1),
    look = LOOKS[n % LOOKS.length];
  return cloudy(look[0], look[1], ART[game % 3][2] + SIGNS[n % SIGNS.length]);
};
const LAG = {
  ForwardD1Retention: 1,
  ForwardD7Retention: 7,
  ForwardD30Retention: 30,
  DailyCohortRetention: 1,
  RFYD8To28PlayDays: 9,
  RFYD8To28Playtime: 9,
};
const share = (list, k, seed) => list.map(([v, part]) => [v, part * wob(seed + v, 0.12) * k]);
// Les découpages des grandes fenêtres : valeur, part du total, et qualité (pour les moyennes et les taux).
const SPLIT = {
  Platform: PLATFORMS.map(([v, p], i) => [v, p, [0.9, 1.25, 0.95, 1.1][i]]),
  PlaceVersion: [
    ['214', 0.82, 1.04],
    ['213', 0.18, 0.92],
  ],
  Country: COUNTRIES.map(([v, p], i) => [v, p, 1.25 - i * 0.07]),
  IsNewUser: [
    ['New', 0.66, 0.78],
    ['Returning', 0.34, 1.5],
  ],
  AgeGroupV2: [
    ['Under13', 0.34, 0.86],
    ['13To17', 0.38, 1.02],
    ['18To24', 0.2, 1.2],
    ['Over25', 0.08, 1.3],
  ],
  Gender: [
    ['Male', 0.52, 1.05],
    ['Female', 0.4, 0.96],
    ['Unknown', 0.08, 0.8],
  ],
  ProductType: [
    ['GamePass', 0.58, 1],
    ['DevProduct', 0.36, 1],
    ['PrivateServer', 0.06, 1],
  ],
  ProductKey: PRODUCTS.map(([n, , , p], i) => [String(3300000 + i), p, 1, n]),
  FirstPlayAcquisitionSource: SOURCES.map(([v, p, q]) => [v, p, q]),
};
// Les dépensiers actifs inventés : combien viennent, et combien de minutes ils jouent.
const actives = (g, d, t) => Math.round(t.dau * 0.068 * wob(g.id + 'ac' + d, 0.2)),
  activeTime = (g, d, t) => t.play * 1.15 * wob(g.id + 'at' + d, 0.12);
const RATES = /^Average|^Forward|CVR$|P50$|FrameRate|FpsAvg|PlayThrough|Stickiness/;
function metrics(g, b) {
  if (AD_FIELD[b.metric]) return adMetrics(g, b);
  const from = Date.parse(b.startTime),
    to = Date.parse(b.endTime),
    by = (b.breakdown || [])[0],
    m = b.metric,
    now = Date.now(),
    values = [];
  const push = (value, points, displayValue) => {
    if (points.length)
      values.push({
        breakdowns: value == null ? [] : [{ dimension: by, value, displayValue: displayValue || '' }],
        dataPoints: points.map(([t, v, status]) => ({ time: new Date(t).toISOString(), value: v, ...(status ? { status } : {}) })),
      });
  };
  const eachDay = (fn, lag = LAG[m] || 0) => {
    const out = [];
    for (let d = Math.ceil(from / DAY); d * DAY < to && d <= officialUntil() - lag; d++) {
      const v = fn(truth(g, d), d);
      if (v != null) out.push([d * DAY, v]);
    }
    return out;
  };
  if (m === 'CustomEventCount') {
    const name = b.filter[0].values[0];
    push(
      null,
      eachDay((t, d) => Math.round(t.dau * (EVENTS[name] || 0) * wob(g.id + name + d, 0.12))),
    );
    return values;
  }
  const wanted = (dim) => ((b.filter || []).find((x) => x.dimension === dim) || { values: [] }).values[0];
  if (m === 'FunnelUserTotalCount') {
    const f = FUNNELS.find((x) => x.value === wanted('FunnelName')) || FUNNELS[0];
    let all = 0;
    for (let d = Math.floor(from / DAY); d * DAY < to; d++) all += truth(g, d).nw * f.of;
    f.steps.forEach(([name, part], i) => push(String(i + 1), [[from, Math.round(all * part)]], name));
    return values;
  }
  if (m === 'FunnelCohortCompletionRate') {
    const f = FUNNELS.find((x) => x.value === wanted('FunnelName')) || FUNNELS[0],
      n = f.steps.length;
    push(
      String(n),
      eachDay((t, d) => f.steps[n - 1][1] * wob(g.id + f.value + d, 0.16)),
      f.steps[n - 1][0],
    );
    return values;
  }
  if (!by && wanted('AcquisitionSource') === 'HomeRecommendation') {
    push(
      null,
      eachDay((t, d) => {
        const plays = t.nw * mixOf(g, d)[0][1] * wob(g.id + 'h' + d, 0.12);
        return Math.round(m === 'UniqueUsersWithImpressions' ? plays / (t.ptr / 100) : plays);
      }),
    );
    return values;
  }
  const cut = SPLIT[by],
    part = ([v, p, q], t) => (RATES.test(m) ? q : p) * wob(`${g.id}${v}${Math.floor(t / DAY)}`, 0.12) * (0.94 + rnd(g.id + v + t) * 0.12);
  if (['OneMinute', 'HalfHour', 'OneHour'].includes(b.granularity)) {
    const step = b.granularity === 'OneMinute' ? MIN : b.granularity === 'HalfHour' ? 30 * MIN : HOUR,
      end = Math.min(to, now - (step === MIN ? 2 * MIN : 0)),
      f = {
        PeakConcurrentPlayers: (t) => Math.round(ccuAt(g, t + step / 2)),
        ItemMonetizationRevenue: (t) => Math.round(robuxAt(g, t / HOUR) * (t + HOUR > now ? (now - t) / HOUR : 1)),
        SessionDurationSecondsP50: (t) => median(g, g.id + Math.floor(t / MIN / 7)),
        ServerFrameRateAvg: (t) => 59.4 + rnd(g.id + t) * 0.6,
        ServerCrashCount: () => 0,
        ClientFpsAvg: (t) => 54 + rnd(g.id + 'c' + t) * 5,
        ClientCrashCount: () => 0,
      }[m];
    if (!f) return [];
    const line = (k) => {
      const out = [];
      for (let t = Math.ceil(from / step) * step; t < end; t += step) out.push([t, f(t) * k]);
      return out;
    };
    if (cut)
      for (const c of cut)
        push(
          c[0],
          line(1).map(([t, v]) => [t, RATES.test(m) ? v * part(c, t) : Math.round(v * part(c, t))]),
          c[3],
        );
    else push(null, line(1));
    return values;
  }
  if (b.granularity === 'OneDay') {
    if (m === 'DailyCohortRetention') {
      for (let k = 1; k <= 10; k++)
        push(
          String(k),
          eachDay((t, d) => (t.d1 * Math.pow(k, -0.86) * wob(g.id + d + '/' + k, 0.16)) / 100, k),
        );
      return values;
    }
    const f = m === 'DailyActiveUsers' && wanted('IsNewUser') === 'New' ? (t) => t.nw : m === 'ItemMonetizationRevenue' ? (t) => t.rev : DAILY[m];
    if (!f) return [];
    if (!by) {
      push(
        null,
        eachDay((t, d) => f(t, g, d)),
      );
      return values;
    }
    if (by === 'IsNewUser' && m === 'DailyActiveUsers') {
      push(
        'New',
        eachDay((t) => t.nw),
      );
      push(
        'Returning',
        eachDay((t) => t.dau - t.nw),
      );
      return values;
    }
    if (by === 'AcquisitionSource') {
      SOURCES.forEach(([v, , q], i) =>
        push(
          v,
          eachDay((t, d) => (RATES.test(m) ? f(t, g, d) * q : Math.round(f(t, g, d) * mixOf(g, d)[i][1] * wob(g.id + v + d, 0.13)))),
        ),
      );
      return values;
    }
    if (by === 'CreatorRewardsDailySource') {
      // publiées un jour après le reste, et validées au bout de 60 jours
      const gifts = (id, f) =>
        push(
          id,
          eachDay((t, d) => f(t, d), 1).map(([t, v]) => [t, v, t / DAY > today() - HOLD ? 'Projected' : 'Valid']),
        );
      gifts('DailyEngagements', (t, d) => 5 * Math.round(actives(g, d, t) * kept(activeTime(g, d, t)) * wob(g.id + 'pr' + d, 0.3)));
      gifts('Signups', (t, d) => (rnd(g.id + 'su' + d) > 0.86 ? Math.round(rnd(g.id + 'sv' + d) * 0.05 * t.rev) + 28 : 0));
      gifts('Reactivations', (t, d) => (rnd(g.id + 're' + d) > 0.95 ? 28 : 0));
      return values;
    }
    if (by === 'UserSegmentationPlatformSpenderStatus') {
      const time = m === 'AveragePlayTimeMinutesPerDAU';
      push(
        'ActiveSpender',
        eachDay((t, d) => (time ? activeTime(g, d, t) : actives(g, d, t))),
      );
      push(
        'OtherSpender',
        eachDay((t, d) => (time ? t.play : t.dau - actives(g, d, t))),
      );
      return values;
    }
    if (by === 'RevenueSource') {
      push(
        'GamePass',
        eachDay((t) => t.rev * 0.58),
      );
      push(
        'DevProduct',
        eachDay((t) => t.rev * 0.36),
      );
      push(
        'PrivateServer',
        eachDay((t) => t.rev * 0.06),
      );
      push(
        'RAQI_RESERVED_DIMENSION_VALUES_UNKNOWN',
        eachDay(() => 0),
      );
      return values;
    }
    if (by === 'BalanceType') {
      push(
        'StandardRate',
        eachDay((t) => t.rev * 0.74),
      );
      push(
        'USO18Rate',
        eachDay((t) => t.rev * 0.26),
      );
      return values;
    }
    for (const c of cut || [])
      push(
        c[0],
        eachDay((t, d) => f(t, g, d) * part(c, d * DAY)),
        c[3],
      );
    return values;
  }
  const days = Math.round((to - from) / DAY),
    sum = (fn) => {
      let a = 0;
      for (let d = Math.floor(from / DAY); d * DAY < to && d <= today(); d++) a += fn(truth(g, d));
      return a;
    };
  if (by === 'ProductKey') {
    const all = sum((t) => t.rev);
    PRODUCTS.forEach(([n, , , part], i) => push(String(3300000 + i), [[from, Math.round(all * part * wob(g.id + n, 0.2))]], n));
  }
  if (by === 'Country') for (const [v, part] of share(COUNTRIES, 1, g.id)) push(v, [[from, Math.round(sum((t) => t.dau) * part)]]);
  if (by === 'Platform') PLATFORMS.forEach(([v], i) => push(v, [[from, g.play * (g.art === 2 ? [0.72, 1.7, 0.8, 1] : [0.92, 1.24, 0.9, 1.05])[i]]]));
  if (by === 'ThumbnailAsset') {
    const seen = sum((t) => (t.nw * mixOf(g, today() - 3)[0][1]) / (t.ptr / 100));
    if (seen)
      [
        [0.58, 0.021],
        [0.27, 0.016],
        [0.15, 0.009],
      ].forEach(([part, rate], i) => {
        const imp = Math.round(seen * part);
        push(String(71000011 + g.art * 10 + i), [
          [from, m === 'ThumbnailImpressions' ? imp : m === 'ThumbnailQualifiedPlays' ? Math.round(imp * rate) : rate],
        ]);
      });
  }
  if (by === 'FirstPlayAcquisitionSource') for (const [v, , q] of SOURCES) push(v, [[from, g.play * (0.45 + q * 0.55)]]);
  if (by === 'SessionTimeBucket') {
    const n = sum((t) => t.nw),
      half = g.play * 26;
    for (let i = 0; i < 30; i++) push(String(i * 30), [[from, Math.round(n * Math.pow(0.5, Math.pow((i * 30) / half, 0.78)))]]);
  }
  return days ? values : [];
}
// Événements et étapes que le jeu enverrait lui-même.
const EVENTS = { 'Partie gagnée': 1.9, 'Boutique ouverte': 0.74, 'Niveau atteint': 0.52, 'Achat refusé': 0.03 };
// Comme dans un vrai jeu : le funnel de la première partie porte un nom technique, les autres un nom choisi.
const FUNNELS = [
  {
    value: 'FUNNEL_TYPE_ONBOARDING',
    of: 1,
    steps: [
      ['Arrivée', 1],
      ['Lobby chargé', 0.98],
      ['Partie cherchée', 0.86],
      ['Première partie commencée', 0.79],
      ['Première partie finie', 0.47],
      ['Deuxième partie commencée', 0.31],
    ],
  },
  {
    value: 'Boutique',
    of: 0.4,
    steps: [
      ['Boutique ouverte', 1],
      ['Article regardé', 0.52],
      ['Achat proposé', 0.17],
      ['Achat fait', 0.041],
    ],
  },
];
const BENCH = {
  play: [7.4, 21],
  d1: [0.0602, 0.1175],
  d7: [0.0101, 0.029],
  cvr: [0.0031, 0.0128],
  arppu: [104, 372],
  ptr: [0.0149, 0.0381],
  len: [5.6, 13.8],
};
// Repères jour par jour : [milieu, meilleur dixième]. Pour les départs rapides, le plus bas est le meilleur.
const SIGNAL_MARKS = {
  RFYDuration0To60: [0.21, 0.09],
  RFYD1Playtime: [12.4, 26],
  RFYD2To7Playtime: [2.1, 3.6],
  RFYD8To28Playtime: [2.9, 9.2],
  RFYD2To7PlayDays: [0.24, 0.36],
  RFYD8To28PlayDays: [0.31, 0.8],
  RFYD1QualifiedPlaySessions: [0.98, 1.3],
  RFYD2To7QualifiedPlaySessions: [0.26, 0.7],
  RFYD8To28QualifiedPlaySessions: [0.12, 0.5],
  RFYD1CoplayDays: [0.09, 0.24],
  RFYD2To7CoplayDays: [0.09, 0.21],
  RFYD8To28CoplayDays: [0, 0.05],
  RFYD1RobuxSpend: [0.42, 2.1],
  RFYD2To7RobuxSpend: [0.05, 0.9],
  RFYD8To28RobuxSpend: [0, 0.4],
};
const CARD = {
  AveragePlayTimeMinutesPerDAU: 'play',
  ForwardD1Retention: 'd1',
  ForwardD7Retention: 'd7',
  PayingUsersCVR: 'cvr',
  AverageRevenuePerPayingUser: 'arppu',
  RFYPlayThroughRate: 'ptr',
  AverageSessionLengthMinutes: 'len',
};
function benchmarks(g, b) {
  const pair = BENCH[CARD[b.metric]] || SIGNAL_MARKS[b.metric],
    low = b.metric === 'RFYDuration0To60',
    from = Math.floor(Date.parse(b.startTime) / DAY),
    to = Math.min(officialUntil() - (LAG[b.metric] || 0), Math.floor(Date.parse(b.endTime) / DAY));
  const line = (pc, base, seed) => ({
    breakdownValue: [{ dimension: 'Percentile', value: pc }],
    dataPoints: Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => ({
      time: new Date((to - i) * DAY).toISOString(),
      value: base * wob(g.genre + seed + (to - i), 0.04),
      metadata: { benchmarkType: 'BENCHMARK_TYPE_GENRE', genre: g.genre },
    })),
  });
  return {
    result: { values: pair ? [line('50', pair[0], 'm'), line(low ? '10' : '90', pair[1], 't')] : [] },
    availableTypes: pair ? ['BENCHMARK_TYPE_GENRE'] : [],
    objective: low ? 'BENCHMARK_OBJECTIVE_MINIMIZE' : 'BENCHMARK_OBJECTIVE_MAXIMIZE',
  };
}
function card(g, metric) {
  const k =
    CARD[
      metric
        .replace(/^L7Average/, '')
        .replace(/^PlayTime/, 'AveragePlayTime')
        .replace(/^RevenuePer/, 'AverageRevenuePer')
    ];
  if (!k) return { percentileMap: {}, availableBenchmarks: [], recommendedType: 'BENCHMARK_TYPE_INVALID', currentValue: 0 };
  const daily = metric.startsWith('L7') ? 'moyenne' : 'jour',
    name = {
      play: 'AveragePlayTimeMinutesPerDAU',
      d1: 'ForwardD1Retention',
      d7: 'ForwardD7Retention',
      cvr: 'PayingUsersCVR',
      arppu: 'AverageRevenuePerPayingUser',
      ptr: 'RFYPlayThroughRate',
      len: 'AverageSessionLengthMinutes',
    }[k],
    end = officialUntil() - (LAG[name] || 0);
  let v = 0;
  const n = daily === 'jour' ? 1 : 7;
  for (let i = 0; i < n; i++) v += DAILY[name](truth(g, end - i), g, end - i) / n;
  const [p50, p90] = BENCH[k],
    p = v < p50 ? (v / p50) * 50 : v < p90 ? 50 + ((v - p50) / (p90 - p50)) * 40 : Math.min(98, 90 + ((v - p90) / p90) * 9);
  const map = { 50: p50, 90: p90 },
    t = new Date(end * DAY).toISOString();
  return {
    metricTime: t,
    currentValue: v,
    currentPercentile: Math.round(p),
    percentileMap: map,
    availableBenchmarks: [
      { benchmarkType: 'BENCHMARK_TYPE_GENRE', currentPercentile: Math.round(p), percentileMap: map, genre: g.genre, benchmarkTime: t },
    ],
    recommendedType: 'BENCHMARK_TYPE_GENRE',
  };
}
// Ce que le script du jeu aurait publié.
function servers(g) {
  const now = Date.now(),
    n = Math.max(1, Math.round(ccuAt(g, now) + Math.sin(now / 9000) * 2)),
    size = g.max * 0.72,
    count = Math.max(1, Math.ceil(n / size)),
    t = Math.floor(now / 1000);
  return Array.from({ length: count }, (_, i) => {
    const players = Math.max(0, Math.min(g.max, Math.round(n / count + (rnd(g.id + i) - 0.5) * 4))),
      dur = (j, k) => Math.round(Math.exp(Math.log(median(g, g.id + k)) + (rnd(`${g.id}${i}${j}${k}${Math.floor(now / 60e3)}`) - 0.5) * 3));
    return {
      id: `demo-${g.id}-${i}`,
      value: {
        v: g.art === 1 ? 3 : 4, // le deuxième jeu a encore l'ancien script : il lui manque les achats
        t,
        players,
        max: g.max,
        fps: Math.round((58.8 + rnd(g.id + i + Math.floor(t / 20)) * 1.2) * 10) / 10,
        mem: Math.round(620 + rnd(i) * 240),
        joins: Math.round(rnd('j' + i + Math.floor(t / 20)) * 3),
        leaves: Math.round(rnd('l' + i + Math.floor(t / 20)) * 3),
        up: 600 + i * 1740,
        place: +g.place,
        ver: i % 5 === 4 ? 213 : 214,
        fin: Array.from({ length: 14 }, (_, j) => dur(j, 'f')),
        lo: 4 + i * 3,
        hi: 2400 + i * 1310,
        cur: Array.from({ length: players }, (_, j) => dur(j, 'c')),
      },
    };
  });
}
// Comme dans un vrai jeu, le script ne compte pas exactement comme Roblox : l'application apprend cet écart au fil des jours.
const SEES = { dau: 0.97, nw: 0.955, ses: 0.98, play: 1.07, back: 0.92 };
function counters(g, d) {
  const t = truth(g, d),
    gone = (i) => (d === today() ? Math.max(0, Math.min(1, (Date.now() % DAY) / HOUR - i)) : 1), // part déjà passée de l'heure i
    part = SHAPE.reduce((a, s, i) => a + s * gone(i), 0) / SHAPE_SUM,
    near = (v, s) => Math.round(v * part * wob(g.id + d + s, 0.012)),
    mu = Math.log(median(g, g.id + d)),
    h = new Array(EDGES.length + 1).fill(0),
    n = near(t.ses * SEES.ses, 's');
  for (let i = 0; i < n; i++) {
    const u = rnd(`${g.id}${d}x${i}`),
      v = rnd(`${g.id}${d}y${i}`),
      z = Math.sqrt(-2 * Math.log(u + 1e-9)) * Math.cos(6.283 * v),
      x = Math.exp(mu + z * 1.15);
    let k = EDGES.findIndex((e) => x < e);
    if (k < 0) k = EDGES.length;
    h[k]++;
  }
  const by = (w, total) => {
      const all = w.reduce((a, x) => a + x, 0);
      // on arrondit le total cumulé, pas chaque heure : quatre retours dans la journée ne doivent pas donner zéro
      let sum = 0,
        given = 0;
      return w.map((x, i) => {
        sum += (total * x * gone(i)) / all;
        const n = Math.round(sum) - given;
        given += n;
        return n;
      });
    },
    early = SHAPE.map((x, i) => x * (1.3 - i * 0.025)), // la première venue du jour arrive plus tôt que les suivantes
    all = (list) => list.reduce((a, x) => a + x, 0),
    full = (v, k) => v * wob(g.id + d + k, 0.012),
    hp = by(SHAPE, full(t.dau * SEES.dau * t.play * SEES.play * 60, 'q')),
    hn = by(early, full(t.dau * SEES.dau, 'd')),
    hw = by(early, full(t.nw * SEES.nw, 'n')),
    after = (k, rate) => (truth(g, d - k).nw * SEES.back * rate) / 100;
  const h1 = by(early, after(1, truth(g, d - 1).d1)),
    h7 = by(early, after(7, truth(g, d - 7).d7)),
    back = Array.from({ length: 14 }, (_, k) =>
      Math.round(after(k + 1, truth(g, d - k - 1).d1 * Math.pow(k + 1, -0.86)) * wob(`${g.id}${d - k - 1}/${k + 1}`, 0.16) * part),
    );
  back[0] = all(h1);
  back[6] = all(h7);
  return {
    v: 3,
    t0: ((today() - 9) * DAY) / 1000 + 50000,
    t1: d === today() ? Math.floor(Date.now() / MIN) * 60 : ((d + 1) * DAY) / 1000, // un envoi par minute
    n: all(hn),
    nw: all(hw),
    s: n,
    sd: Math.round(n * t.len * 60),
    pt: all(hp),
    b: Math.round((all(hw) * t.bounce) / 100),
    pay: near(t.pay, 'p'),
    r30: Math.round(after(30, truth(g, d - 30).d30) * part),
    r: back,
    h,
    hp,
    hj: by(SHAPE, t.ses * SEES.ses),
    hn,
    hw,
    h1,
    h7,
  };
}

// La courbe de la journée tenue par le script : arrivées, départs et temps joué, par tranches de 5 minutes.
function dayCurve(g, d) {
  const at = (i) => d * DAY + i * 5 * MIN,
    now = Math.min(Date.now(), (d + 1) * DAY),
    line = (fn) => Array.from({ length: 288 }, (_, i) => (at(i) < now ? Math.round(fn(i)) : 0)),
    here = (i) => ccuAt(g, at(i)),
    moves = (i, s) => Math.max(0.4, (here(i) / (g.play * 0.8)) * 5 * (0.8 + rnd(`${g.id}${d}${s}${i}`) * 0.4));
  return {
    t0: ((today() - 1) * DAY) / 1000,
    t1: Math.floor(now / MIN) * 60,
    j: line((i) => moves(i, 'j') + Math.max(0, here(i + 1) - here(i))),
    l: line((i) => moves(i, 'l') + Math.max(0, here(i) - here(i + 1))),
    p: line((i) => here(i) * 300),
  };
}

// Les derniers achats notés par le script : de quoi remplir la liste, et un nouveau de temps en temps.
function purchases(g) {
  const now = Date.now(),
    step = (g.art === 0 ? 7 : 190) * MIN,
    list = [];
  for (let i = Math.floor(now / step); list.length < 24; i--) {
    const seed = `${g.id}achat${i}`,
      t = i * step + rnd(seed) * step;
    if (t > now) continue;
    let pick = rnd(seed + 'q'),
      k = 0;
    while (k < PRODUCTS.length - 1 && pick > PRODUCTS[k][3]) pick -= PRODUCTS[k++][3];
    const [n, type, p] = PRODUCTS[k];
    list.unshift({
      u: `demo${g.art}-${i}`,
      t: Math.floor(t / 1000),
      k: type === 'GamePass' ? 'pass' : 'produit',
      id: 3300000 + k,
      n,
      p,
      ...(rnd(seed + 'r') < 0.25 ? { r: 0.4 } : {}),
    });
  }
  return [
    { id: 'signe', value: { v: 1, t: Math.floor(now / 1000) - 60 } },
    { id: 'liste', value: { v: 1, l: list } },
  ];
}

// Trois heures de direct déjà relevées, pour que les courbes ne partent pas de zéro.
export function pastLive(id) {
  const g = GAMES.find((x) => x.id === id),
    m0 = Math.floor(Date.now() / MIN);
  return Array.from({ length: 178 }, (_, i) => {
    const m = m0 - 178 + i,
      n = Math.round(ccuAt(g, m * MIN)),
      flow = Math.max(0.6, n / (g.play * 0.8)),
      k = (s) => Math.round(flow * (0.3 + rnd(g.id + s + m) * 1.5));
    return [m, n, Math.max(1, Math.ceil(n / (g.max * 0.72))), k('j'), k('d'), 59.4, Math.round(median(g, g.id + Math.floor(m / 7))), 14];
  });
}

export function demoNet(method, url, body) {
  const u = new URL(url),
    path = u.pathname,
    ok = (json) => ({ status: 200, ok: true, json }),
    id = (path.match(/universes\/(\d+)/) || [])[1],
    g = GAMES.find((x) => x.id === id),
    wanted = (u.searchParams.get('universeIds') || '').split(',');
  if (path.endsWith('/metrics')) return ok({ path: 'x', done: true, response: { values: g ? metrics(g, body) : [] } });
  if (path.endsWith('/dimension-values')) {
    const names = body.dimensions[0] === 'FunnelName' ? FUNNELS.map((x) => x.value) : Object.keys(EVENTS);
    return ok({ path: 'x', done: true, response: { values: [{ dimension: body.dimensions[0], values: names.map((value) => ({ value })) }] } });
  }
  if (path.endsWith('/ads-management/v1/campaigns')) {
    const x = GAMES.find((y) => y.id === u.searchParams.get('targetUniverseIds'));
    return ok({ campaigns: x ? CAMPAIGNS[x.id].map((c) => campaignJson(x, c)) : [] });
  }
  if (/\/campaigns\/[^/]+\/ads$/.test(path)) {
    const c = Object.values(CAMPAIGNS)
      .flat()
      .find((x) => path.includes(x.id));
    return c
      ? ok({
          ads: c.shots.map(([img], i) => ({
            id: `${c.id.slice(0, 13)}-ad${i}`,
            creativeAssetId: String(img),
            status: 'ACTIVE',
            deliveryStatus: c.to < 0 ? 'NOT_SERVING' : 'SERVING',
            reviewStatus: 'APPROVED',
          })),
        })
      : { status: 404, ok: false, json: {} };
  }
  if (u.hostname === 'thumbnails.roblox.com' && path === '/v1/assets')
    return ok({
      data: u.searchParams
        .get('assetIds')
        .split(',')
        .map((x) => ({ targetId: Number(x), state: 'Completed', imageUrl: shotArt(x) })),
    });
  if (path.endsWith('/omni-search')) {
    const words = u.searchParams.get('searchQuery'),
      size = [18400, 9100, 5200, 2600, 1750, 1210, 880, 640, 390, 210, 160, 95, 60, 31, 12, 4];
    return ok({
      searchResults: size.map((n, i) => ({
        contentGroupType: 'Game',
        contents: [
          {
            contentType: 'Game',
            universeId: 880000 + i,
            name: `${words.charAt(0).toUpperCase()}${words.slice(1)} ${['Party', 'Simulator', 'Battle', 'Rush', 'World', 'Tycoon', 'Arena', 'Story'][i % 8]}`,
            playerCount: Math.round(n * wob(words + i, 0.3)),
          },
        ],
      })),
    });
  }
  if (path.includes('benchmark-scorecard')) return g ? ok(card(g, u.searchParams.get('metric'))) : { status: 403, ok: false, json: {} };
  if (path.endsWith('/benchmarks')) return ok(benchmarks(g, body));
  const task = `universes/${id}/places/1/versions/214/luau-execution-sessions/a/tasks/b`;
  if (path.endsWith('/luau-execution-session-tasks')) return ok({ path: task, state: 'PROCESSING' });
  if (path.endsWith(task))
    return ok({
      path: task,
      state: 'COMPLETE',
      output: {
        results: [{ version: 214, found: [{ place: 'ServerScriptService', class: 'Script', path: 'ServerScriptService.MesStats', on: true }] }],
      },
    });
  if (path.endsWith('/introspect'))
    return ok({
      name: 'Mes Stats',
      authorizedUserId: 1,
      scopes: [
        { name: 'universe.analytics', operations: ['read'], universeIds: ['*'] },
        { name: 'memory-store.sorted-map', operations: ['read'], universeIds: ['*'] },
        { name: 'ad.campaign', operations: ['read'] },
      ],
      enabled: true,
      expired: false,
      expirationTimeUtc: new Date(Date.now() + 40 * DAY).toISOString(),
    });
  if (u.hostname === 'users.roblox.com') return ok({ id: 1, name: 'StudioDemo', displayName: 'Studio Démo' });
  if (u.hostname === 'groups.roblox.com')
    return ok({
      data: [
        { group: { id: 77, name: 'Studio Démo' }, role: { rank: 255, name: 'Owner' } },
        { group: { id: 78, name: 'Fans de volcans' }, role: { rank: 1, name: 'Member' } },
      ],
    });
  if (/^\/v2\/users\/\d+\/games/.test(path)) return ok({ data: [{ id: +GAMES[2].id, name: GAMES[2].name }] });
  if (path.includes('/MesStatsLive/')) return ok({ items: servers(g) });
  if (path.includes('/MesStatsAchats/')) return ok({ items: g.art === 1 ? [] : purchases(g) });
  if (path.includes('/MesStatsJours/'))
    return ok({
      items: [
        ...Array.from({ length: 10 }, (_, i) => ({ id: String(today() - i), value: counters(g, today() - i) })),
        ...[0, 1].map((i) => ({ id: `${today() - i}c`, value: dayCurve(g, today() - i) })),
      ],
    });
  if (path.startsWith('/universes/v1/places/')) {
    const x = GAMES.find((y) => path.includes(y.place));
    return x ? ok({ universeId: +x.id }) : { status: 404, ok: false, json: {} };
  }
  if (path.includes('/gamesV2')) return ok({ data: GAMES.slice(0, path.includes('/77/') ? 2 : 3).map((x) => ({ id: +x.id, name: x.name })) });
  if (path === '/v1/games/votes')
    return ok({
      data: GAMES.filter((x) => wanted.includes(x.id)).map((x) => ({
        id: +x.id,
        upVotes: Math.round(x.base * 1.9),
        downVotes: Math.round(x.base * 0.24),
      })),
    });
  if (path === '/v1/games')
    return ok({
      data: GAMES.filter((x) => wanted.includes(x.id)).map((x) => ({
        id: +x.id,
        rootPlaceId: +x.place,
        name: x.name,
        playing: Math.round(ccuAt(x, Date.now())),
        visits: Math.round(x.base * 152),
        favoritedCount: Math.round(x.base * 1.3),
        maxPlayers: x.max,
        created: '2026-08-14T00:00:00Z',
        updated: new Date(Date.now() - 7 * HOUR).toISOString(),
      })),
    });
  if (path.includes('/servers/Public')) {
    const x = GAMES.find((y) => path.includes(y.place));
    return ok({ data: servers(x).map((s) => ({ id: s.id, playing: s.value.players, maxPlayers: x.max, fps: s.value.fps, ping: 80 })) });
  }
  if (u.hostname === 'api.github.com') return { status: 404, ok: false, json: {} };
  return { status: 404, ok: false, json: {} };
}
