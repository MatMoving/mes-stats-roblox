// Les chiffres de Roblox : quoi demander, à quel rythme, et où les garder.
//
// Roblox accepte 30 questions par minute et par clé. Toutes les questions passent donc par une seule file :
// celles de l'écran affiché d'abord, jamais plus de 26 par minute, et une pause si Roblox dit d'attendre.
import { net, wait, loadFile, saveFile, isDemo } from '../core/bridge.js';
import { me } from '../core/store.js';
import { MIN, HOUR, DAY, today } from '../core/format.js';

const API = 'https://apis.roblox.com/analytics-query-api';
const iso = (ms) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z');

// ---------- Catalogue des questions ----------
// m : mesure · g : pas de temps · n : durée (minutes, heures ou jours selon le pas) · by : découpage · f : filtre · lag : jours d'attente normaux
const day = (m, o) => ({ m, g: 'OneDay', n: 62, lag: 0, ...o });
const minute = (m, o) => ({ m, g: 'OneMinute', n: 180, every: 55e3, ...o });
const total = (m, by, n, o) => ({ m, g: 'None', n, by, lag: 0, ...o });
const NEW = [{ dimension: 'IsNewUser', values: ['New'], operation: 'In' }];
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
  revSrc: day('DailyRevenue', { by: 'RevenueSource', n: 31 }),
  revBal: day('DailyRevenue', { by: 'BalanceType', n: 31 }),
  prod7: total('ItemMonetizationRevenue', 'ProductKey', 7, { limit: 10, now: true }),
  prod30: total('ItemMonetizationRevenue', 'ProductKey', 30, { limit: 10, now: true }),
  ptr: day('RFYPlayThroughRate'),
  src: day('DailyActiveUsers', { by: 'AcquisitionSource', n: 31 }),
  srcNew: day('UniqueUsersWithPlaySessions', { by: 'AcquisitionSource', f: NEW, n: 31 }),
  imp: day('UniqueUsersWithImpressions', { by: 'AcquisitionSource', f: NEW, n: 31 }),
  d1Src: day('ForwardD1Retention', { by: 'AcquisitionSource', n: 31, lag: 1 }),
  playSrc: total('AveragePlayTimeMinutesPerDAU', 'FirstPlayAcquisitionSource', 7),
  plat: day('DailyActiveUsers', { by: 'Platform', n: 31 }),
  pays: total('DailyActiveUsers', 'Country', 7, { limit: 8 }),
  first: total('TotalSessionsEndedInBucket', 'SessionTimeBucket', 7, { limit: 40 }),
  adUsd: day('SponsoredAdsSpendUsd', { n: 31 }),
  adClic: day('SponsoredAdsClicks', { n: 31 }),
  adVue: day('SponsoredAdsImpressions', { n: 31 }),
  peakD: day('PeakConcurrentPlayers', { n: 27 }),
  medD: day('SessionDurationSecondsP50', { n: 27 }),
};
// Ce dont chaque écran a besoin, dans l'ordre d'importance.
export const NEEDS = {
  jeux: ['ccuH', 'robH', 'dau', 'rev'],
  resume: ['dau', 'play', 'd1', 'd7', 'cvr', 'arppu', 'ptr', 'nouv', 'ccuH', 'robH', 'ses', 'rev', 'pay', 'coh', 'src', 'prod7'],
  direct: ['ccuM', 'medM', 'fpsM', 'crashM', 'ccuH', 'robH', 'verM', 'cfpsM'],
  joueurs: ['dau', 'nouv', 'ses', 'play', 'len', 'peakD', 'medD', 'first', 'plat', 'mau', 'stick', 'pays'],
  retention: ['d1', 'd7', 'd30', 'coh', 'nouv', 'dau', 'd1Src', 'srcNew', 'first'],
  ventes: ['rev', 'pay', 'cvr', 'arppu', 'arpu', 'robH', 'prod7', 'prod30', 'revSrc', 'revBal', 'dau'],
  arrivees: ['src', 'srcNew', 'imp', 'ptr', 'd1Src', 'playSrc', 'nouv', 'adUsd', 'adClic', 'adVue', 'pays'],
  avis: [],
  mesure: [],
};

// ---------- Données d'un jeu ----------
// q : réponses de Roblox · cards : repères · days : journées comptées par le script du jeu · lh : relevés du direct, minute par minute
const games = {};
export const G = (id) =>
  games[id] || (games[id] = { id, ready: false, q: {}, cards: {}, days: {}, lh: [], votes: [], info: null, servers: null, live: null, auth: 0 });
export function forget(id) {
  if (id) delete games[id];
  else for (const k in games) delete games[k];
}
const listeners = new Set();
export const onData = (fn) => listeners.add(fn);
export const changed = (id) => {
  for (const fn of listeners) fn(id);
};
const KEEP = ['q', 'cards', 'cardsAt', 'days', 'daysAt', 'since', 'lh', 'votes', 'info', 'infoAt', 'ev', 'evAt', 'liveSeen', 'told'];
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
export function keep(id) {
  if (timers[id]) return;
  timers[id] = setTimeout(() => {
    delete timers[id];
    const g = games[id];
    if (!g) return;
    const o = { v: 2 };
    for (const k of KEEP) if (g[k] != null) o[k] = g[k];
    saveFile('jeu-' + id, o);
  }, 1500);
}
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
  if (r.json.error) throw new Error(r.json.error.message || 'erreur ' + (r.json.error.code || ''));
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
  return ((v && v.values) || []).map((x) => x.displayValue || x.value).filter(Boolean);
}
export function bodyOf(c, now = Date.now(), cut = 1) {
  const step = c.g === 'OneMinute' ? MIN : c.g === 'OneHour' ? HOUR : DAY;
  // Les totaux portent sur des jours complets ; les autres vont jusqu'au moment présent.
  const end = c.g === 'None' && !c.now ? Math.floor(now / DAY) * DAY : (Math.floor(now / step) + 1) * step;
  const body = { metric: c.m, granularity: c.g, startTime: iso(end - Math.max(Math.min(7, c.n), Math.ceil(c.n / cut)) * step), endTime: iso(end) };
  if (c.by) body.breakdown = [c.by];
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
  if (c.every) return age > c.every;
  if (c.now) return age > 20 * MIN;
  const official = has(g, 'dau') && last(g, 'dau') / DAY >= today() - 1,
    seen = (g.q.dau && g.q.dau.seen) || 0;
  if (k === 'dau') return age > (official ? 6 * HOUR : 20 * MIN);
  if (q.at < seen) return true;
  if (c.g === 'None') return age > 12 * HOUR;
  return age > (last(g, k) / DAY >= today() - 1 - c.lag ? 12 * HOUR : official ? 45 * MIN : 3 * HOUR);
}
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
      if (CAT[key].g === 'OneDay') for (const x of r) x.p = x.p.filter((y) => y[2] !== 'Projected');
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
      q.bad = e.status === 400;
      if (e.status === 401 || e.status === 403) {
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
  const r = await net('GET', `https://games.roblox.com/v1/games?universeIds=${ids.join(',')}`);
  if (!r.ok) throw new Error('Roblox ne répond pas (HTTP ' + r.status + ').');
  const list = (r.json.data || []).map((g) => ({
    universeId: String(g.id),
    name: g.name,
    placeId: String(g.rootPlaceId || ''),
    icon: '',
    cover: '',
  }));
  await icons(list);
  return list;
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
