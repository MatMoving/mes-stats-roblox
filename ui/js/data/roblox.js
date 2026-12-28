// Les chiffres de Roblox : quoi demander, à quel rythme, et où les garder.
//
// Roblox accepte 30 questions par minute et par clé. Toutes les questions passent donc par une seule file :
// celles de l'écran affiché d'abord, jamais plus de 26 par minute, et une pause si Roblox dit d'attendre.
import { net, wait, loadFile, saveFile, isDemo } from '../core/bridge.js';
import { me } from '../core/store.js';
import { MIN, HOUR, DAY, today } from '../core/format.js';
import { slim } from './droits.js';

const API = 'https://apis.roblox.com/analytics-query-api';
const iso = (ms) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z');

// ---------- Catalogue des questions ----------
// m : mesure · g : pas de temps · n : durée (minutes, heures ou jours selon le pas) · by : découpage · f : filtre · lag : jours d'attente normaux
const day = (m, o) => ({ m, g: 'OneDay', n: 62, lag: 0, ...o });
const minute = (m, o) => ({ m, g: 'OneMinute', n: 180, every: 55e3, ...o });
const total = (m, by, n, o) => ({ m, g: 'None', n, by, lag: 0, ...o });
const only = (dimension, ...values) => [{ dimension, values, operation: 'In' }];
const NEW = only('IsNewUser', 'New'),
  HOME = only('AcquisitionSource', 'HomeRecommendation');
const signal = (m) => day(m, { n: 31, lag: 1 });
const HOURLY = { g: 'OneHour', n: 50 },
  ads = (m, o) => day(m, { every: (g) => (hasAds(g) ? 10 * MIN : 3 * HOUR), ...o });
// Ce jeu a-t-il eu des pubs ces derniers jours ?
export const hasAds = (g) => pts(g, 'adUsd').some((p) => p[1] > 0) || !!(g.ads && g.ads.list && g.ads.list.length);
export const CAT = {
  ccuM: minute('PeakConcurrentPlayers'),
  medM: minute('SessionDurationSecondsP50'),
  fpsM: minute('ServerFrameRateAvg', { n: 60 }),
  crashM: minute('ServerCrashCount', { n: 60 }),
  cfpsM: minute('ClientFpsAvg', { n: 60 }),
  verM: minute('PeakConcurrentPlayers', { n: 20, by: 'PlaceVersion', every: 110e3 }),
  ccuH: { m: 'PeakConcurrentPlayers', g: 'OneHour', n: 50, every: 5 * MIN },
  robH: { m: 'ItemMonetizationRevenue', g: 'OneHour', n: 50, every: 5 * MIN },
  dau: day('DailyActiveUsers'),
  nouv: day('DailyActiveUsers', { by: 'IsNewUser' }),
  ses: day('Visits'),
  play: day('AveragePlayTimeMinutesPerDAU'),
  len: day('AverageSessionLengthMinutes'),
  mau: day('MonthlyActiveUsers'),
  d1: day('ForwardD1Retention', { lag: 1 }),
  d7: day('ForwardD7Retention', { lag: 7 }),
  d30: day('ForwardD30Retention', { lag: 30 }),
  coh: day('DailyCohortRetention', { by: 'CohortDay', n: 32, lag: 1 }),
  stick: day('DauMauStickiness'),
  rev: day('DailyRevenue'),
  pay: day('PayingUsers'),
  cvr: day('PayingUsersCVR'),
  arppu: day('AverageRevenuePerPayingUser'),
  arpu: day('AverageRevenuePerUser'),
  revSrc: day('DailyRevenue', { by: 'RevenueSource', n: 34 }),
  revBal: day('DailyRevenue', { by: 'BalanceType', n: 34 }),
  prod7: total('ItemMonetizationRevenue', 'ProductKey', 7, { limit: 10, now: true }),
  prod30: total('ItemMonetizationRevenue', 'ProductKey', 30, { limit: 10, now: true }),
  // Récompenses créateur. `soft` : ce chiffre n'est pas dans la liste publique, un refus ne veut pas dire que la clé est mauvaise.
  // `est` : on garde aussi les valeurs « Projected », Roblox ne les valide que des semaines plus tard.
  // Trois essais : par type, puis le total seul, puis de quoi l'estimer.
  rew: day('PayoutRobuxV2', { by: 'CreatorRewardsDailySource', n: 125, est: true, soft: true, or: ['rewT'] }),
  rewT: day('PayoutRobuxV2', { n: 125, est: true, soft: true, or: ['actN', 'actT'] }),
  actN: day('DailyActiveUsers', { by: 'UserSegmentationPlatformSpenderStatus' }),
  actT: day('AveragePlayTimeMinutesPerDAU', { by: 'UserSegmentationPlatformSpenderStatus' }),
  ptr: day('RFYPlayThroughRate'),
  src: day('DailyActiveUsers', { by: 'AcquisitionSource', n: 34 }),
  srcNew: day('UniqueUsersWithPlaySessions', { by: 'AcquisitionSource', f: NEW, n: 34 }),
  imp: day('UniqueUsersWithImpressions', { by: 'AcquisitionSource', f: NEW, n: 34 }),
  d1Src: day('ForwardD1Retention', { by: 'AcquisitionSource', n: 34, lag: 1 }),
  playSrc: total('AveragePlayTimeMinutesPerDAU', 'FirstPlayAcquisitionSource', 7),
  plat: day('DailyActiveUsers', { by: 'Platform', n: 34 }),
  pays: total('DailyActiveUsers', 'Country', 7, { limit: 8 }),
  first: total('TotalSessionsEndedInBucket', 'SessionTimeBucket', 7, { limit: 40 }),
  // Les pubs arrivent aussi pour la journée en cours : on les relit souvent quand le jeu en a.
  adUsd: ads('SponsoredAdsSpendUsd'),
  adClic: ads('SponsoredAdsClicks'),
  adVue: ads('SponsoredAdsImpressions'),
  adUsdH: ads('SponsoredAdsSpendUsd', HOURLY),
  adClicH: ads('SponsoredAdsClicks', HOURLY),
  adVueH: ads('SponsoredAdsImpressions', HOURLY),
  // Une annonce = une miniature d'une campagne. Si Roblox refuse les deux découpages à la fois, on les demande l'un après l'autre.
  adsU: ads('SponsoredAdsSpendUsd', { by: ['CampaignId', 'AdId'], or: ['adcU', 'adaU'] }),
  adsC: ads('SponsoredAdsClicks', { by: ['CampaignId', 'AdId'], or: ['adcC', 'adaC'] }),
  adsV: ads('SponsoredAdsImpressions', { by: ['CampaignId', 'AdId'], or: ['adcV', 'adaV'] }),
  adcU: ads('SponsoredAdsSpendUsd', { by: 'CampaignId' }),
  adcC: ads('SponsoredAdsClicks', { by: 'CampaignId' }),
  adcV: ads('SponsoredAdsImpressions', { by: 'CampaignId' }),
  adaU: ads('SponsoredAdsSpendUsd', { by: 'AdId' }),
  adaC: ads('SponsoredAdsClicks', { by: 'AdId' }),
  adaV: ads('SponsoredAdsImpressions', { by: 'AdId' }),
  adLife: { ...total('SponsoredAdsSpendUsd', 'CampaignId', 400), now: true }, // dépensé depuis le début de chaque campagne
  // Les miniatures que Roblox fait tourner sur l'accueil (gardées 30 jours).
  thVue: total('ThumbnailImpressions', 'ThumbnailAsset', 28),
  thJeu: total('ThumbnailQualifiedPlays', 'ThumbnailAsset', 28),
  thTaux: total('ThumbnailQualifiedPTR', 'ThumbnailAsset', 28),
  playPlat: total('AveragePlayTimeMinutesPerDAU', 'Platform', 7),
  peakD: day('PeakConcurrentPlayers', { n: 27 }),
  medD: day('SessionDurationSecondsP50', { n: 27 }),
  // Ce que Roblox regarde pour recommander un jeu sur l'accueil (joueurs venus de l'accueil seulement).
  hImp: day('UniqueUsersWithImpressions', { f: HOME, n: 34 }),
  hPlay: day('UniqueUsersWithPlaySessions', { f: HOME, n: 34 }),
  s60: signal('RFYDuration0To60'),
  s180: signal('RFYDuration61To180'),
  sPt1: signal('RFYD1Playtime'),
  sPt7: signal('RFYD2To7Playtime'),
  sPt28: signal('RFYD8To28Playtime'),
  sPd7: signal('RFYD2To7PlayDays'),
  sPd28: signal('RFYD8To28PlayDays'),
  sCo1: signal('RFYD1CoplayDays'),
  sCo7: signal('RFYD2To7CoplayDays'),
  sCo28: signal('RFYD8To28CoplayDays'),
  sQp1: signal('RFYD1QualifiedPlaySessions'),
  sQp7: signal('RFYD2To7QualifiedPlaySessions'),
  sQp28: signal('RFYD8To28QualifiedPlaySessions'),
  sRb1: signal('RFYD1RobuxSpend'),
  sRb7: signal('RFYD2To7RobuxSpend'),
  sRb28: signal('RFYD8To28RobuxSpend'),
};
// Ce dont chaque écran a besoin, dans l'ordre d'importance.
export const NEEDS = {
  jeux: ['ccuH', 'robH', 'dau', 'rev'],
  resume: ['dau', 'play', 'd1', 'd7', 'cvr', 'arppu', 'ptr', 'nouv', 'ccuH', 'robH', 'ses', 'rev', 'pay', 'coh', 'src', 'prod7', 'imp', 'srcNew'],
  direct: ['ccuM', 'medM', 'fpsM', 'crashM', 'ccuH', 'robH', 'verM', 'cfpsM'],
  joueurs: ['dau', 'nouv', 'ses', 'play', 'len', 'peakD', 'medD', 'first', 'plat', 'mau', 'stick', 'pays'],
  retention: ['d1', 'd7', 'd30', 'coh', 'nouv', 'dau', 'd1Src', 'srcNew', 'first'],
  ventes: ['rev', 'rew', 'pay', 'cvr', 'arppu', 'arpu', 'robH', 'prod7', 'prod30', 'revSrc', 'revBal', 'actN', 'dau'],
  arrivees: ['src', 'srcNew', 'imp', 'ptr', 'd1Src', 'playSrc', 'nouv', 'adUsd', 'adClic', 'adVue', 'pays'],
  pubs: ['adUsd', 'adVue', 'adClic', 'adsU', 'adsV', 'adsC', 'srcNew', 'adLife', 'src', 'thVue', 'thJeu', 'thTaux'],
  avis: [],
  funnels: ['srcNew', 'imp', 'first', 'd1', 'd7', 'nouv', 'dau'],
  algo: [
    'ptr',
    'hImp',
    'hPlay',
    's60',
    'sPt1',
    'sPt7',
    'sPd7',
    'dau',
    's180',
    'sPt28',
    'sPd28',
    'sQp1',
    'sQp7',
    'sCo1',
    'sCo7',
    'sRb1',
    'sRb7',
    'sQp28',
    'sCo28',
    'sRb28',
  ],
};
// Tout ce qui entre dans la note de potentiel. Elle ne s'affiche qu'une fois ces réponses arrivées : sinon elle changerait sous les yeux.
export const NOTE = ['nouv', 'dau', 'play', 'd1', 'd7', 'cvr', 'arppu', 'pay', 'ptr', 'hImp', 's60', 'hPlay', 'sCo1', 'adUsd', 'srcNew'];
// Ce qui sert à ses conseils : la première partie, et le temps de jeu par appareil.
export const ADVICE = ['first', 'plat', 'playPlat'];

// ---------- Données d'un jeu ----------
// q : réponses de Roblox · cards et bm : repères · hd : détail d'anciens jours · days : journées comptées par le script du jeu
// curve : la courbe de chaque journée tenue par le script · lh : relevés faits par l'application, minute par minute
const games = {};
export const G = (id) =>
  games[id] ||
  (games[id] = {
    id,
    ready: false,
    q: {},
    cards: {},
    bm: {},
    days: {},
    curve: {},
    hd: {},
    lh: [],
    votes: [],
    info: null,
    servers: null,
    live: null,
    auth: 0,
  });
export function forget(id) {
  if (id) delete games[id];
  else for (const k in games) delete games[k];
}
const listeners = new Set();
export const onData = (fn) => listeners.add(fn);
export const changed = (id) => {
  if (games[id]) games[id].rev = (games[id].rev || 0) + 1; // les calculs gardés en mémoire (note, campagnes) sont à refaire
  for (const fn of listeners) fn(id);
};
const KEEP = [
  'q',
  'cards',
  'cardsAt',
  'bm',
  'fn',
  'hd',
  'days',
  'curve',
  'daysAt',
  'since',
  'lh',
  'votes',
  'info',
  'infoAt',
  'ev',
  'evAt',
  'liveSeen',
  'probe',
  'sale',
  'buys',
  'told',
  'ads',
  'niche',
];
export async function open(id) {
  const g = G(id);
  if (g.ready) return g;
  g.ready = true;
  try {
    const o = await loadFile('jeu-' + id);
    if (o && o.v === 2) for (const k of KEEP) if (o[k] != null) g[k] = o[k];
  } catch {
    /* fichier illisible : on repart de zéro */
  }
  return g;
}
const timers = {};
function write(id) {
  clearTimeout(timers[id]);
  delete timers[id];
  const g = games[id];
  if (!g) return;
  const o = { v: 2 };
  for (const k of KEEP) if (g[k] != null) o[k] = g[k];
  if (o.q) o.q = Object.fromEntries(Object.entries(o.q).filter(([k]) => !k.startsWith('x:'))); // les détails ouverts à la demande ne sont pas gardés
  return saveFile('jeu-' + id, o);
}
export function keep(id) {
  if (!timers[id]) timers[id] = setTimeout(() => write(id), 1500);
}
// Oublie les réponses de Roblox pour les redemander. Les journées comptées par le script, elles, ne se redemandent pas : on les garde.
export function wipe(id) {
  const g = G(id);
  g.q = {};
  g.cards = {};
  g.bm = {};
  g.hd = {};
  for (const k of ['cardsAt', 'fn', 'ev', 'evAt', 'ads', 'niche', 'auth', 'sigTry']) delete g[k];
  g.auth = 0;
  keep(id);
  changed(id);
}
// Avant de fermer l'application : écrit tout de suite ce qui attendait.
export const keepNow = () => Promise.all(Object.keys(timers).map(write));
export const rows = (g, k) => (g.q[k] && g.q[k].r) || [];
export const pts = (g, k) => {
  const r = rows(g, k);
  return r.length ? r[0].p : [];
};
export const has = (g, k) => !!(g.q[k] && g.q[k].at);
export const last = (g, k) => {
  let d = 0;
  for (const r of rows(g, k)) for (const p of r.p) if (p[0] > d) d = p[0];
  return d;
};

// ---------- Une question à Roblox ----------
export function httpError(status, json) {
  const msg = (json && (json.message || (json.error && json.error.message) || (json.errors && json.errors[0] && json.errors[0].message))) || '';
  const e = new Error(
    status === 401 ? 'clé API refusée' : status === 403 ? 'la clé n’a pas accès à ce jeu' : `HTTP ${status}${msg ? ' : ' + msg : ''}`,
  );
  e.status = status;
  e.code = Number((json && (json.code || (json.error && json.error.code))) || 0);
  return e;
}
async function finish(first, key) {
  // une réponse longue se récupère en revenant la chercher
  let r = first;
  for (let i = 0; r.json && r.json.done === false && r.json.path && i < 20; i++) {
    await wait(i < 4 ? 900 : 2000);
    r = await net('GET', `${API}/${String(r.json.path).replace(/^\/+/, '')}`, { key });
    if (!r.ok && r.status !== 202) throw httpError(r.status, r.json);
  }
  if (r.json.error) {
    const e = new Error(r.json.error.message || 'erreur ' + (r.json.error.code || ''));
    e.code = Number(r.json.error.code) || 0;
    throw e;
  }
  if (r.json.done === false) throw new Error('réponse pas encore prête');
  return r.json.response || {};
}
export async function askMetric(key, id, body) {
  const r = await net('POST', `${API}/v1/universes/${id}/metrics`, { key, body });
  if (!r.ok && r.status !== 202) throw httpError(r.status, r.json);
  return ((await finish(r, key)).values || [])
    .map((v) => {
      const b = (v.breakdowns || []).map((x) => (x && typeof x === 'object' ? x : { value: x }));
      return {
        ...(b.length > 1 ? { by: Object.fromEntries(b.map((x) => [x.dimension, x.value])) } : {}),
        id: b.map((x) => x.value ?? '').join('/'),
        n: b.map((x) => x.displayValue || x.value || '').join(' / '),
        p: (v.dataPoints || []).map((d) => {
          const x = [Date.parse(d.time), Number(d.value) || 0];
          if (d.status && d.status !== 'Valid') x.push(d.status);
          return x;
        }),
      };
    })
    .filter((v) => !v.id.startsWith('RAQI_RESERVED')); // valeur technique de Roblox, sans signification
}
export async function askValues(key, id, metric, dimension, days) {
  const end = today() * DAY + DAY;
  const r = await net('POST', `${API}/v1/universes/${id}/dimension-values`, {
    key,
    body: { metric, dimensions: [dimension], startTime: iso(end - days * DAY), endTime: iso(end) },
  });
  if (!r.ok && r.status !== 202) throw httpError(r.status, r.json);
  const v = ((await finish(r, key)).values || []).find((x) => x.dimension === dimension);
  return ((v && v.values) || []).filter((x) => x.value).map((x) => ({ value: x.value, name: x.displayValue || x.value }));
}
export function bodyOf(c, now = Date.now(), cut = 1) {
  const step = c.g === 'OneMinute' ? MIN : c.g === 'HalfHour' ? 30 * MIN : c.g === 'OneHour' ? HOUR : DAY;
  // Les totaux portent sur des jours complets ; les autres vont jusqu'au moment présent.
  const end = c.g === 'None' && !c.now ? Math.floor(now / DAY) * DAY : (Math.floor(now / step) + 1) * step;
  const body = { metric: c.m, granularity: c.g, startTime: iso(end - Math.max(Math.min(7, c.n), Math.ceil(c.n / cut)) * step), endTime: iso(end) };
  if (c.by) body.breakdown = [c.by].flat();
  if (c.f) body.filter = c.f;
  if (c.limit) body.limit = c.limit;
  return body;
}

// ---------- La file ----------
const PER_MINUTE = 26;
const lane = { jobs: [], sent: [], hold: 0, running: 0, timer: 0 };
export const queue = {
  get waiting() {
    return lane.jobs.length + lane.running;
  },
  get held() {
    return Math.max(0, lane.hold - Date.now());
  },
};
export const clearQueue = () => {
  lane.jobs = [];
};
// pr : 0 = écran affiché, 9 = plus tard. Une même question n'est jamais deux fois dans la file.
export function enqueue(tag, pr, run) {
  const j = lane.jobs.find((x) => x.tag === tag);
  if (j) {
    j.pr = Math.min(j.pr, pr);
    return;
  }
  lane.jobs.push({ tag, pr, run, tries: 0, n: (lane.count = (lane.count || 0) + 1) });
  pump();
}
function pump() {
  clearTimeout(lane.timer);
  const now = Date.now();
  lane.sent = lane.sent.filter((t) => now - t < 60e3);
  if (!lane.jobs.length || lane.running >= 4) return;
  const until = isDemo() ? 0 : Math.max(lane.hold, lane.sent.length >= PER_MINUTE ? lane.sent[lane.sent.length - PER_MINUTE] + 60.2e3 : 0);
  if (until > now) {
    lane.timer = setTimeout(pump, until - now + 20);
    return;
  }
  lane.jobs.sort((a, b) => a.pr - b.pr || a.n - b.n);
  const job = lane.jobs.shift();
  lane.running++;
  lane.sent.push(now);
  job
    .run()
    .catch((e) => {
      if (e && e.status === 429 && job.tries++ < 5) {
        lane.hold = Date.now() + 20e3;
        job.pr = Math.max(0, job.pr - 1);
        lane.jobs.push(job);
      }
    })
    .finally(() => {
      lane.running--;
      pump();
    });
  pump();
}

// La dernière minute a-t-elle été calme ? Une question qui peut attendre ne prend pas la place des chiffres qu'on regarde.
export const calm = () => isDemo() || (!lane.jobs.length && lane.sent.filter((t) => Date.now() - t < 60e3).length < 5);

// ---------- Fraîcheur ----------
// Un chiffre « par jour » n'est redemandé que s'il manque la dernière journée ou s'il est ancien.
// C'est l'arrivée des joueurs de la veille (dau) qui annonce que Roblox a publié ses chiffres officiels.
export function isDue(g, k, now = Date.now()) {
  const c = CAT[k],
    q = g.q[k];
  if (!c) return false;
  if (!q) return true;
  const age = now - (q.try || q.at || 0);
  if (q.err && !q.at) return age > (q.bad ? 6 * HOUR : 2 * MIN);
  if (c.every) return age > (typeof c.every === 'function' ? c.every(g) : c.every);
  if (c.now) return age > 20 * MIN;
  const official = has(g, 'dau') && last(g, 'dau') / DAY >= today() - 1,
    seen = (g.q.dau && g.q.dau.seen) || 0;
  if (k === 'dau') return age > (official ? 6 * HOUR : 20 * MIN);
  if (q.at < seen) return true;
  if (c.g === 'None') return age > 12 * HOUR;
  return age > (last(g, k) / DAY >= today() - 1 - c.lag ? 12 * HOUR : official ? 45 * MIN : 3 * HOUR);
}
// Une question posée seulement quand on ouvre une grande fenêtre. La clé commence par « x: ».
export const extra = (key, c) => {
  CAT[key] = CAT[key] || { lag: 0, ...c };
  return key;
};
export function want(id, key, pr) {
  const g = G(id),
    p = me();
  if (!p || !p.key || (g.auth && Date.now() - g.authAt < 10 * MIN)) return;
  enqueue(`${id}/${key}`, pr, async () => {
    const q = g.q[key] || (g.q[key] = {});
    q.try = Date.now();
    try {
      const r = await askMetric(p.key, id, bodyOf(CAT[key], Date.now(), q.cut));
      // Un chiffre du jour encore « projeté » n'est pas un chiffre officiel : on attend le vrai.
      if (CAT[key].g === 'OneDay' && !CAT[key].every && !CAT[key].est) for (const x of r) x.p = x.p.filter((y) => y[2] !== 'Projected');
      const before = key === 'dau' ? last(g, 'dau') : 0;
      q.r = CAT[key].by ? r : r.slice(0, 1);
      q.at = Date.now();
      delete q.err;
      delete q.bad;
      if (key === 'dau' && last(g, 'dau') > before && last(g, 'dau') / DAY >= today() - 1) q.seen = Date.now();
      if (g.auth) g.auth = 0;
    } catch (e) {
      if (e.status === 429 && e.code === 3000 && (q.cut || 1) < 8) {
        q.cut = (q.cut || 1) * 2;
        q.try = 0;
        setTimeout(() => want(id, key, pr), 50);
        return;
      } // réponse trop lourde pour Roblox : on demande moins de jours
      if (e.status === 429 && e.code !== 3000) throw e;
      q.err = String(e.message || e);
      // Refusé pour de bon, ou simple panne ? (2001 : « champ inconnu », même quand il arrive dans une réponse 200)
      q.bad = e.status === 400 || (!!CAT[key].soft && (e.status ? [401, 403, 404].includes(e.status) : e.code === 2001));
      if (q.bad && CAT[key].or) need(id, CAT[key].or, pr - 1); // découpage refusé : la question de secours passe devant
      if (!CAT[key].soft && (e.status === 401 || e.status === 403)) {
        g.auth = e.status;
        g.authAt = Date.now();
        lane.jobs = lane.jobs.filter((j) => !j.tag.startsWith(id + '/'));
      }
    }
    keep(id);
    changed(id);
  });
}
// Demande ce qui manque pour un écran. Renvoie le nombre de questions encore attendues.
export function need(id, keys, pr = 0) {
  const g = G(id);
  let n = 0;
  for (const k of keys)
    if (isDue(g, k)) {
      want(id, k, pr);
      n++;
    }
  return n;
}
// ---------- Détail d'un ancien jour ----------
// Les heures et les ventes d'une journée passée ne sont demandées que si on ouvre cette journée.
const OLD = {
  ccuH: (d) => ({ metric: 'PeakConcurrentPlayers', granularity: 'OneHour', startTime: iso((d - 1) * DAY), endTime: iso((d + 1) * DAY) }),
  robH: (d) => ({ metric: 'ItemMonetizationRevenue', granularity: 'OneHour', startTime: iso((d - 1) * DAY), endTime: iso((d + 1) * DAY) }),
  prod: (d) => ({
    metric: 'ItemMonetizationRevenue',
    granularity: 'None',
    startTime: iso(d * DAY),
    endTime: iso((d + 1) * DAY),
    breakdown: ['ProductKey'],
    limit: 10,
  }),
};
export const oldDay = (g, k, d) => (g.hd[`${k}/${d}`] || {}).r;
export function needDay(id, d) {
  const g = G(id),
    p = me();
  if (!p || !p.key || g.auth) return;
  for (const k in OLD) {
    if (k !== 'prod' && d >= today()) continue; // déjà dans les deux derniers jours
    const tag = `${k}/${d}`,
      q = g.hd[tag] || (g.hd[tag] = { try: 0 });
    if ((q.at && (d < today() || Date.now() - q.at < 10 * MIN)) || Date.now() - q.try < 2 * MIN) continue;
    enqueue(`${id}/${tag}`, 1, async () => {
      q.try = Date.now();
      try {
        const r = await askMetric(p.key, id, OLD[k](d));
        q.r = k === 'prod' ? r : (r[0] || { p: [] }).p;
        q.at = Date.now();
      } catch (e) {
        if (e.status === 429) throw e;
      }
      const old = Object.keys(g.hd).filter((x) => x !== tag);
      if (old.length > 60) for (const x of old.slice(0, old.length - 60)) delete g.hd[x];
      keep(id);
      changed(id);
    });
  }
}
export const progress = (g, keys) => {
  const list = keys.filter((k) => CAT[k]);
  return { done: list.filter((k) => g.q[k] && (g.q[k].at || g.q[k].err)).length, total: list.length };
};
export function refreshNow(id, keys) {
  const g = G(id);
  g.auth = 0;
  for (const k of keys) if (g.q[k]) g.q[k].try = g.q[k].seen = 0;
  for (const k of keys) want(id, k, 0);
}

// ---------- Chiffres publics (sans clé) ----------
export async function publicInfo(ids) {
  if (!ids.length) return;
  const r = await net('GET', `https://games.roblox.com/v1/games?universeIds=${ids.join(',')}`, { tries: 1 });
  if (!r.ok) return;
  for (const x of r.json.data || []) {
    const g = G(String(x.id));
    g.info = {
      name: x.name,
      playing: x.playing,
      visits: x.visits,
      fav: x.favoritedCount,
      max: x.maxPlayers,
      place: String(x.rootPlaceId || ''),
      updated: x.updated,
      created: x.created,
      genre: x.genre_l1 || '',
    };
    g.infoAt = Date.now();
    keep(g.id);
    changed(g.id);
  }
}
export async function publicServers(id) {
  const g = G(id);
  if (!g.info || !g.info.place) return;
  const r = await net('GET', `https://games.roblox.com/v1/games/${g.info.place}/servers/Public?sortOrder=Desc&limit=100`, { tries: 1 });
  if (r.ok) {
    g.servers = (r.json.data || []).map((x) => ({ id: x.id, players: x.playing || 0, max: x.maxPlayers || 0, fps: x.fps, ping: x.ping }));
    g.serversAt = Date.now();
    changed(id);
  }
}
// Pouces et favoris : Roblox ne donne que le total du moment, on en garde un relevé par jour.
export async function votes(id) {
  const g = G(id);
  const r = await net('GET', `https://games.roblox.com/v1/games/votes?universeIds=${id}`, { tries: 1 });
  const x = r.ok && (r.json.data || [])[0];
  if (!x) return;
  const d = today(),
    line = [d, x.upVotes || 0, x.downVotes || 0, (g.info && g.info.fav) || 0];
  if (g.votes.length && g.votes[g.votes.length - 1][0] === d) g.votes[g.votes.length - 1] = line;
  else g.votes.push(line);
  if (g.votes.length > 400) g.votes.shift();
  g.votesAt = Date.now();
  keep(id);
  changed(id);
}
export async function icons(list) {
  if (!list.length) return false;
  const ids = list.map((x) => x.universeId).join(',');
  const set = (r, get) => {
    if (r && r.ok)
      for (const x of r.json.data || []) {
        const [id, field, url] = get(x),
          hit = list.find((y) => y.universeId === id);
        if (hit && url) hit[field] = url;
      }
  };
  const [a, b] = await Promise.all([
    net('GET', `https://thumbnails.roblox.com/v1/games/icons?universeIds=${ids}&size=150x150&format=Png&isCircular=false`, { tries: 1 }).catch(
      () => null,
    ),
    net(
      'GET',
      `https://thumbnails.roblox.com/v1/games/multiget/thumbnails?universeIds=${ids}&countPerUniverse=1&defaults=true&size=768x432&format=Png&isCircular=false`,
      { tries: 1 },
    ).catch(() => null),
  ]);
  set(a, (x) => [String(x.targetId), 'icon', x.imageUrl]);
  set(b, (x) => [String(x.universeId), 'cover', x.thumbnails && x.thumbnails[0] && x.thumbnails[0].imageUrl]);
  return true;
}

// ---------- Trouver ses jeux ----------
async function describe(ids) {
  const list = [];
  for (let i = 0; i < ids.length; i += 50) {
    const r = await net('GET', `https://games.roblox.com/v1/games?universeIds=${ids.slice(i, i + 50).join(',')}`);
    if (!r.ok) throw new Error('Roblox ne répond pas (HTTP ' + r.status + ').');
    for (const g of r.json.data || [])
      list.push({
        universeId: String(g.id),
        name: g.name,
        placeId: String(g.rootPlaceId || ''),
        icon: '',
        cover: '',
        playing: g.playing,
        visits: g.visits,
      });
  }
  await icons(list);
  return list;
}
// La clé peut-elle lire les statistiques de ce jeu ? (question légère, hors de la limite des 30 par minute)
async function canRead(key, id) {
  const r = await net(
    'GET',
    `https://apis.roblox.com/universe-analytics-insights/v2/universes/${id}/insights/benchmark-scorecard?metric=AveragePlayTimeMinutesPerDAU`,
    {
      key,
      tries: 1,
    },
  );
  return r.ok ? true : r.status === 401 || r.status === 403 ? false : null;
}
// À qui est cette clé, et jusqu'à quand elle marche.
export async function whoIs(key) {
  const who = await net('POST', 'https://apis.roblox.com/api-keys/v1/introspect', { body: { apiKey: key } });
  if (!who.ok) throw httpError(who.status, who.json);
  const k = who.json,
    user = k.authorizedUserId,
    info = {
      at: Date.now(),
      name: k.name || '',
      until: Date.parse(k.expirationTimeUtc) || 0,
      enabled: k.enabled !== false && !k.expired,
      scopes: slim(k.scopes),
    };
  const [name, face] = user
    ? await Promise.all([
        net('GET', `https://users.roblox.com/v1/users/${user}`, { tries: 1 }).catch(() => null),
        net('GET', `https://thumbnails.roblox.com/v1/users/avatar-headshot?userIds=${user}&size=150x150&format=Png&isCircular=false`, {
          tries: 1,
        }).catch(() => null),
      ])
    : [null, null];
  return {
    info,
    id: user,
    scopes: k.scopes || [],
    user:
      name && name.ok && name.json.name
        ? { id: String(user), name: name.json.name, avatar: (face && face.ok && ((face.json.data || [])[0] || {}).imageUrl) || '' }
        : null,
  };
}
// Tous les jeux publics que cette clé peut lire : ceux du compte, puis ceux des groupes où il a un rôle.
export async function discover(key) {
  const { info, id: user, scopes, user: owner } = await whoIs(key);
  const from = new Map(); // jeu → d'où il vient
  for (const s of scopes) for (const id of s.universeIds || []) if (/^\d+$/.test(id)) from.set(String(id), '');
  const list = async (url, name) => {
    const r = await net('GET', url, { tries: 1 }).catch(() => null);
    for (const g of (r && r.ok && r.json.data) || []) if (!from.get(String(g.id))) from.set(String(g.id), name);
  };
  if (user) {
    await list(`https://games.roblox.com/v2/users/${user}/games?accessFilter=2&limit=50&sortOrder=Desc`, 'Ton compte');
    const r = await net('GET', `https://groups.roblox.com/v1/users/${user}/groups/roles`, { tries: 1 }).catch(() => null),
      groups = ((r && r.ok && r.json.data) || [])
        .filter((x) => x.group && x.role && x.role.rank > 1) // rang 1 : simple membre
        .sort((a, b) => b.role.rank - a.role.rank)
        .slice(0, 24);
    for (let i = 0; i < groups.length; i += 4)
      await Promise.all(
        groups
          .slice(i, i + 4)
          .map((x) => list(`https://games.roblox.com/v2/groups/${x.group.id}/gamesV2?accessFilter=2&limit=50&sortOrder=Desc`, x.group.name)),
      );
  }
  const ids = [...from.keys()].slice(0, 120),
    read = {};
  for (let i = 0; i < ids.length; i += 6)
    await Promise.all(
      ids.slice(i, i + 6).map(async (id) => {
        read[id] = await canRead(key, id).catch(() => null);
      }),
    );
  const open = ids.filter((id) => read[id] !== false),
    games = open.length ? await describe(open) : [];
  for (const g of games) g.from = from.get(g.universeId);
  games.sort((a, b) => (b.playing || 0) - (a.playing || 0) || (b.visits || 0) - (a.visits || 0));
  return { info, user: owner, games, closed: ids.length - open.length };
}

// Retrouve un ou plusieurs jeux à partir d'un lien (jeu, tableau de bord, groupe) ou d'un numéro.
export async function findGames(text) {
  const t = String(text).trim();
  const byPlace = async (place) => {
    const r = await net('GET', `https://apis.roblox.com/universes/v1/places/${place}/universe`);
    return r.ok && r.json.universeId ? [String(r.json.universeId)] : [];
  };
  let m,
    ids = [];
  if ((m = t.match(/experiences\/(\d+)/))) ids = [m[1]];
  else if ((m = t.match(/(?:communities|groups)\/(\d+)/i))) {
    const r = await net('GET', `https://games.roblox.com/v2/groups/${m[1]}/gamesV2?accessFilter=2&limit=50&sortOrder=Desc`);
    if (!r.ok) throw new Error('Groupe introuvable.');
    ids = (r.json.data || []).map((g) => String(g.id));
    if (!ids.length) throw new Error('Ce groupe n’a aucun jeu public.');
  } else if ((m = t.match(/games\/(\d+)/i))) ids = await byPlace(m[1]);
  else if (/^\d{5,20}$/.test(t)) {
    const r = await net('GET', `https://games.roblox.com/v1/games?universeIds=${t}`);
    ids = r.ok && (r.json.data || []).length ? [t] : await byPlace(t);
  } else throw new Error('Colle le lien de ton jeu (roblox.com/games/…), de son tableau de bord ou de ton groupe.');
  if (!ids.length) throw new Error('Jeu introuvable. Vérifie le lien.');
  return describe(ids);
}
// Une seule question pour savoir si la clé lit les statistiques de ce jeu.
export async function testKey(key, id) {
  lane.sent.push(Date.now()); // compte aussi dans la limite
  try {
    await askMetric(key, id, bodyOf({ m: 'DailyActiveUsers', g: 'OneDay', n: 3 }));
    return { ok: true };
  } catch (e) {
    return { ok: false, status: e.status || 0, message: String(e.message || e) };
  }
}
