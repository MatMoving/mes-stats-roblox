// Démonstration : trois jeux inventés et un faux Roblox qui répond comme le vrai.
// Sert à montrer l'application sans clé, et à la tester. Aucun de ces chiffres n'est réel.
import { DAY, HOUR, MIN, today } from '../core/format.js';
import { EDGES } from './day.js';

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
    genre: 'sports_and_racing',
    max: 16,
    art: 2,
  },
];
export const PROFILE = () => ({
  id: 'demo',
  name: 'Démo',
  key: 'demonstration',
  games: GAMES.map((g) => ({ universeId: g.id, placeId: g.place, name: g.name, icon: cloudy(...ART[g.art]), cover: cloudy(...ART[g.art]) })),
  cfg: { page: 'resume' },
});
const SOURCES = [
  ['HomeRecommendation', 0.46, 1.12],
  ['SponsoredAds', 0.24, 0.55],
  ['Moments', 0.13, 0.7],
  ['Search', 0.08, 1.5],
  ['Friends', 0.06, 1.9],
  ['Others', 0.03, 1],
];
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

// La vérité d'une journée d'un jeu inventé.
function truth(g, d) {
  const s = g.id + d,
    week = [1.18, 0.9, 0.88, 0.9, 0.95, 1.08, 1.24][(d + 4) % 7],
    dau = Math.round(g.base * Math.exp(g.grow * (d - today())) * week * wob(s + 'a', 0.07)),
    nw = Math.round(dau * (0.62 + rnd(s + 'n') * 0.1));
  const play = g.play * wob(s + 'p', 0.08),
    ses = Math.round(dau * (1.18 + rnd(s + 's') * 0.1)),
    cvr = g.cvr * wob(s + 'c', 0.25),
    pay = Math.round((dau * cvr) / 100),
    arppu = g.arppu * wob(s + 'r', 0.2);
  return {
    dau,
    nw,
    play,
    ses,
    len: (play * dau) / ses,
    d1: g.d1 * wob(s + '1', 0.14),
    d7: g.d7 * wob(s + '7', 0.25),
    d30: g.d7 * 0.3 * wob(s + '30', 0.4),
    pay,
    cvr: (pay / dau) * 100,
    rev: Math.round(pay * arppu),
    ptr: g.ptr * wob(s + 't', 0.12),
    bounce: 24 * wob(s + 'b', 0.1),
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
  SponsoredAdsSpendUsd: (t) => t.nw * 0.24 * 0.034,
  SponsoredAdsClicks: (t) => t.nw * 0.31,
  SponsoredAdsImpressions: (t) => t.nw * 17,
  SessionDurationSecondsP50: (t, g, d) => median(g, g.id + d),
  PeakConcurrentPlayers: (t, g, d) => Math.max(...SHAPE.map((_, h) => ccuAt(g, d * DAY + h * HOUR + 30 * MIN))),
};
const LAG = { ForwardD1Retention: 1, ForwardD7Retention: 7, ForwardD30Retention: 30, DailyCohortRetention: 1 };
const share = (list, k, seed) => list.map(([v, part]) => [v, part * wob(seed + v, 0.12) * k]);
function metrics(g, b) {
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
        dataPoints: points.map(([t, v]) => ({ time: new Date(t).toISOString(), value: v })),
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
  if (m === 'FunnelUserTotalCount') {
    let all = 0;
    for (let d = Math.floor(from / DAY); d * DAY < to; d++) all += truth(g, d).nw;
    FUNNEL.steps.forEach(([name, part], i) => push(String(i + 1), [[from, Math.round(all * part)]], name));
    return values;
  }
  if (b.granularity === 'OneMinute' || b.granularity === 'OneHour') {
    const step = b.granularity === 'OneMinute' ? MIN : HOUR,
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
    if (by === 'PlaceVersion') {
      push(
        '214',
        line(0.82).map(([t, v]) => [t, Math.round(v)]),
      );
      push(
        '213',
        line(0.18).map(([t, v]) => [t, Math.round(v)]),
      );
    } else push(null, line(1));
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
    const f = DAILY[m];
    if (!f) return [];
    if (!by) {
      push(
        null,
        eachDay((t, d) => f(t, g, d)),
      );
      return values;
    }
    if (by === 'IsNewUser') {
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
      for (const [v, part, q] of SOURCES)
        push(
          v,
          eachDay((t, d) => (m === 'ForwardD1Retention' ? (t.d1 * q) / 100 : f(t, g, d) * part * wob(g.id + v + d, 0.15))),
        );
      return values;
    }
    if (by === 'Platform') {
      for (const [v, part] of share(PLATFORMS, 1, g.id))
        push(
          v,
          eachDay((t, d) => f(t, g, d) * part),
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
    return [];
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
const FUNNEL = {
  name: 'Première partie',
  steps: [
    ['Arrivée', 1],
    ['Tutoriel commencé', 0.88],
    ['Tutoriel fini', 0.63],
    ['Première partie finie', 0.49],
    ['Première récompense', 0.41],
  ],
};
const BENCH = {
  play: [7.4, 21],
  d1: [0.0602, 0.1175],
  d7: [0.0101, 0.029],
  cvr: [0.0031, 0.0128],
  arppu: [104, 372],
  ptr: [0.0149, 0.0381],
  len: [5.6, 13.8],
};
function card(g, metric) {
  const k = {
    AveragePlayTimeMinutesPerDAU: 'play',
    ForwardD1Retention: 'd1',
    ForwardD7Retention: 'd7',
    PayingUsersCVR: 'cvr',
    AverageRevenuePerPayingUser: 'arppu',
    RFYPlayThroughRate: 'ptr',
    AverageSessionLengthMinutes: 'len',
  }[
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
        v: 2,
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
        cur: Array.from({ length: players }, (_, j) => dur(j, 'c')),
      },
    };
  });
}
function counters(g, d) {
  const t = truth(g, d),
    gone = (i) => (d === today() ? Math.max(0, Math.min(1, (Date.now() % DAY) / HOUR - i)) : 1), // part déjà passée de l'heure i
    part = SHAPE.reduce((a, s, i) => a + s * gone(i), 0) / SHAPE_SUM,
    near = (v, s) => Math.round(v * part * wob(g.id + d + s, 0.012)),
    mu = Math.log(median(g, g.id + d)),
    h = new Array(EDGES.length + 1).fill(0),
    n = near(t.ses, 's');
  for (let i = 0; i < n; i++) {
    const u = rnd(`${g.id}${d}x${i}`),
      v = rnd(`${g.id}${d}y${i}`),
      z = Math.sqrt(-2 * Math.log(u + 1e-9)) * Math.cos(6.283 * v),
      x = Math.exp(mu + z * 1.15);
    let k = EDGES.findIndex((e) => x < e);
    if (k < 0) k = EDGES.length;
    h[k]++;
  }
  const spread = (total) => SHAPE.map((s, i) => Math.round((total * s * gone(i)) / SHAPE_SUM)),
    nw = near(t.nw, 'n'),
    pt = Math.round(t.dau * t.play * 60);
  const back = Array.from({ length: 14 }, (_, k) => {
    const c = truth(g, d - k - 1);
    return Math.round((c.nw * c.d1 * Math.pow(k + 1, -0.86) * wob(`${g.id}${d - k - 1}/${k + 1}`, 0.16) * part) / 100);
  });
  back[6] = Math.round((truth(g, d - 7).nw * truth(g, d - 7).d7 * part) / 100);
  return {
    v: 2,
    t0: ((today() - 9) * DAY) / 1000 + 50000,
    t1: Math.min(Date.now(), (d + 1) * DAY) / 1000,
    n: near(t.dau, 'd'),
    nw,
    s: n,
    sd: Math.round(n * t.len * 60),
    pt: spread(pt).reduce((a, b) => a + b, 0),
    b: Math.round((nw * t.bounce) / 100),
    pay: near(t.pay, 'p'),
    r30: Math.round((truth(g, d - 30).nw * truth(g, d - 30).d30 * part) / 100),
    r: back,
    h,
    hp: spread(pt),
    hj: spread(t.ses),
  };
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
    const names = body.dimensions[0] === 'FunnelName' ? [FUNNEL.name] : Object.keys(EVENTS);
    return ok({ path: 'x', done: true, response: { values: [{ dimension: body.dimensions[0], values: names.map((value) => ({ value })) }] } });
  }
  if (path.includes('benchmark-scorecard')) return ok(card(g, u.searchParams.get('metric')));
  if (path.includes('/MesStatsLive/')) return ok({ items: servers(g) });
  if (path.includes('/MesStatsJours/'))
    return ok({ items: Array.from({ length: 10 }, (_, i) => ({ id: String(today() - i), value: counters(g, today() - i) })) });
  if (path.startsWith('/universes/v1/places/')) {
    const x = GAMES.find((y) => path.includes(y.place));
    return x ? ok({ universeId: +x.id }) : { status: 404, ok: false, json: {} };
  }
  if (path.includes('/gamesV2')) return ok({ data: GAMES.map((x) => ({ id: +x.id, name: x.name })) });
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
