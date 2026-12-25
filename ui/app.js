'use strict';
// Mes Stats — interface (aucune dépendance).
// Le cœur natif en Rust (dossier src-tauri) fournit trois choses : le stockage local,
// les requêtes vers Roblox, et l'ouverture des liens. Tout le reste est ici.
const REPO = 'MatMoving/mes-stats-roblox';
const KEYS_URL = 'https://create.roblox.com/dashboard/credentials?activeTab=ApiKeysTab';

const $ = (s, r = document) => r.querySelector(s);
const view = $('#view'), tipEl = $('#tip'), gameSel = $('#game'), freshBtn = $('#fresh'), tabsEl = $('#tabs'), homeBtn = $('#home'), gearBtn = $('#gear');

// ---------- Pont vers le cœur natif ----------
const bridge = (window.__TAURI__ && window.__TAURI__.core) || window.__MSR_TEST__ || null;
const invoke = (cmd, args) => bridge.invoke(cmd, args || {});
const APP = { version: '', platform: '' };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- Comptes et réglages (gardés sur l'appareil, dans le dossier privé de l'application) ----------
const CFG_DEFAULT = { theme: 'marron', hidden: {}, start: 'home', tab: 'direct', range: 30, refresh: 60 };
let db = { v: 1, active: null, profiles: [], blocks: {} };
let cfg = { ...CFG_DEFAULT, hidden: {} };
let saveTimer = null;
const saveDb = () => { clearTimeout(saveTimer); saveTimer = setTimeout(() => invoke('file_save', { name: 'comptes', json: JSON.stringify(db) }).catch(() => {}), 250); };
const saveCfg = saveDb;
const profile = () => db.profiles.find((p) => p.id === db.active) || null;
const newId = () => 'c' + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36);
const applyTheme = () => { document.documentElement.dataset.theme = cfg.theme === 'noir' ? 'noir' : 'marron'; };
applyTheme();
const tv = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
// Chaque tuile et chaque carte s'enregistre ici : c'est ce qui permet de les cacher depuis les réglages.
let curTab = 'direct', BLOCKS = {}, blocksSaved = '';
const shown = (title) => { const key = curTab + '/' + title; (BLOCKS[curTab] = BLOCKS[curTab] || {})[title] = 1; return !cfg.hidden[key]; };
const saveBlocks = () => { const s = JSON.stringify(BLOCKS); if (s !== blocksSaved) { blocksSaved = s; db.blocks = BLOCKS; saveDb(); } };
const state = { id: '', view: 'splash', tab: 'direct', range: 30, data: null, update: null, live: null, liveHist: {}, loading: null, home: {}, wizard: false, form: {}, online: true };
let observers = [];
function useProfile(p) {
  db.active = p ? p.id : null;
  cfg = p ? (p.cfg = { ...CFG_DEFAULT, ...(p.cfg || {}) }) : { ...CFG_DEFAULT };
  if (!cfg.hidden || typeof cfg.hidden !== 'object') cfg.hidden = {};
  if (![60, 120, 300].includes(cfg.refresh)) cfg.refresh = 60;
  state.range = cfg.range; state.tab = cfg.tab; state.home = {}; state.data = null; state.id = ''; state.live = null;
  applyTheme();
}

// ---------- Outils ----------
const el = (tag, attrs = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') n.className = v; else if (k === 'html') n.innerHTML = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else if (v !== false && v != null) n.setAttribute(k, v);
  }
  for (const kid of kids.flat(Infinity)) if (kid != null && kid !== false) n.append(kid.nodeType ? kid : document.createTextNode(kid));
  return n;
};
const svg = (tag, attrs = {}) => { const n = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); return n; };
const nf = (d = 0) => new Intl.NumberFormat('fr-FR', { maximumFractionDigits: d, minimumFractionDigits: 0 });
const fInt = (v) => (v == null || !isFinite(v) ? '—' : nf(0).format(Math.round(v)));
const f1 = (v) => (v == null || !isFinite(v) ? '—' : nf(1).format(v));
const f2 = (v) => (v == null || !isFinite(v) ? '—' : nf(2).format(v));
const fPct = (v) => (v == null || !isFinite(v) ? '—' : nf(v < 10 ? 2 : 1).format(v) + ' %');
const fCompact = (v) => (v == null || !isFinite(v) ? '—' : new Intl.NumberFormat('fr-FR', { notation: 'compact', maximumFractionDigits: 1 }).format(v));
const fDur = (sec) => { if (sec == null || !isFinite(sec)) return '—'; const t = Math.round(sec); return `${Math.floor(t / 60)} min ${String(t % 60).padStart(2, '0')}`; };
const fTime = (t) => new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
const fDay = (t) => new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const fDayHour = (t) => new Date(t).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const ago = (t) => { const m = Math.max(0, Math.round((Date.now() - t) / 60e3)); return m < 1 ? "à l'instant" : m < 60 ? `il y a ${m} min` : `il y a ${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`; };
const DAY = 86400e3, HOUR = 3600e3;
const utcDayStart = () => Math.floor(Date.now() / DAY) * DAY;
const sum = (pts) => pts.reduce((a, p) => a + (isFinite(p[1]) ? p[1] : 0), 0);
const lastVal = (pts) => { for (let i = pts.length - 1; i >= 0; i--) if (isFinite(pts[i][1]) && pts[i][1] !== null) return pts[i][1]; return null; };
const within = (pts, days) => { const from = Date.now() - days * DAY; return pts.filter((p) => p[0] >= from); };
const complete = (pts) => { const t0 = utcDayStart(); return pts.filter((p) => p[0] < t0); }; // sans le jour en cours, incomplet
// Roblox peut renvoyer un taux en fraction (0,04) ou en pourcentage (4). On ramène tout en pourcentage.
const asPct = (pts) => { const max = Math.max(0, ...pts.map((p) => p[1] || 0)); return max <= 1.5 ? pts.map((p) => [p[0], p[1] * 100]) : pts; };
const P = (group, metric) => ((state.data && state.data[group]) || {})[metric] || [];
const errFor = (metric) => { const e = ((state.data && state.data.errors) || []).find((x) => x.metric.startsWith(metric)); return e ? e.message : ''; };

// ---------- Requêtes vers Roblox (elles passent toutes par le cœur Rust) ----------
const API = 'https://apis.roblox.com/analytics-query-api';
async function net(method, url, { key, body, tries = 3 } = {}) {
  const headers = {}; if (key) headers['x-api-key'] = key; if (body != null) headers['Content-Type'] = 'application/json';
  let last;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await invoke('net_request', { method, url, headers, body: body == null ? null : JSON.stringify(body) });
      if (r.status === 429 || r.status >= 500) { last = new Error('Roblox est occupé (HTTP ' + r.status + ')'); await wait(1500 * (i + 1)); continue; }
      let json = {}; try { json = r.body ? JSON.parse(r.body) : {}; } catch { /* réponse non JSON */ }
      return { status: r.status, ok: r.status >= 200 && r.status < 300, json };
    } catch (e) { last = e instanceof Error ? e : new Error(String(e)); await wait(1000 * (i + 1)); }
  }
  throw last;
}
function apiError(status, json) {
  const msg = (json && (json.message || (json.error && json.error.message) || (json.errors && json.errors[0] && json.errors[0].message))) || '';
  const text = status === 401 ? 'clé API refusée' : status === 403 ? 'la clé n’a pas accès à ce jeu' : `HTTP ${status}${msg ? ' : ' + msg : ''}`;
  const e = new Error(text); e.status = status; return e;
}
// Une requête à l'API Analytics. Renvoie [{ label, points: [[ms, valeur], ...] }].
async function query(key, universeId, body) {
  let res = await net('POST', `${API}/v1/universes/${universeId}/metrics`, { key, body });
  if (!res.ok && res.status !== 202) throw apiError(res.status, res.json);
  let json = res.json;
  for (let i = 0; json && json.done === false && i < 12; i++) { // requête longue : on attend le résultat
    await wait(1500);
    res = await net('GET', `${API}/${json.path}`, { key });
    if (!res.ok && res.status !== 202) throw apiError(res.status, res.json);
    json = res.json;
  }
  if (json.error) throw new Error(json.error.message || 'erreur ' + json.error.code);
  if (json.done === false) throw new Error('résultat pas prêt');
  const values = (json.response && json.response.values) || [];
  return values.map((s) => ({
    label: (s.breakdowns || []).map((b) => (b && typeof b === 'object' ? (b.value ?? b.name ?? '') : b)).join(' / '),
    points: (s.dataPoints || []).map((p) => [Date.parse(p.time), typeof p.value === 'number' ? p.value : Number(p.value) || 0]),
  }));
}
// Lance des tâches avec au plus `n` requêtes en même temps.
async function pool(tasks, n = 3) {
  let i = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (i < tasks.length) { const k = i++; await tasks[k](); } }));
}

// Ce qu'on demande à Roblox pour un jeu.
const LIVE = ['ServerFrameRateAvg', 'ServerCrashCount', 'SessionDurationSecondsP50', 'ClientFpsAvg', 'ClientCrashCount'];
const HOURLY = ['PeakConcurrentPlayers', 'ItemMonetizationRevenue'];
const DAILY = ['DailyActiveUsers', 'Visits', 'AverageSessionLengthMinutes', 'AveragePlayTimeMinutesPerDAU', 'DailyRevenue', 'PayingUsers',
  'PayingUsersCVR', 'AverageRevenuePerPayingUser', 'ForwardD1Retention', 'ForwardD7Retention', 'ForwardD30Retention',
  'UniqueUsersWithImpressions', 'UniqueUsersWithPlaySessions', 'EndToEndCVR', 'QualifiedEndToEndCVR', 'RFYPlayThroughRate',
  'SponsoredAdsSpendUsd', 'SponsoredAdsClicks', 'SponsoredAdsImpressions'];
const BREAKDOWNS = [
  { key: 'platform', metric: 'DailyActiveUsers', dim: 'Platform' },
  { key: 'country', metric: 'DailyActiveUsers', dim: 'Country' },
  { key: 'source', metric: 'UniqueUsersWithPlaySessions', dim: 'AcquisitionSource' },
];
const SPLITS = [
  { key: 'dauPlatform', metric: 'DailyActiveUsers', dim: 'Platform' },
  { key: 'dauNew', metric: 'DailyActiveUsers', dim: 'IsNewUser' },
  { key: 'revenuePlatform', metric: 'DailyRevenue', dim: 'Platform' },
  { key: 'playsSource', metric: 'UniqueUsersWithPlaySessions', dim: 'AcquisitionSource' },
];
const iso = (ms) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z');
const HOURLY_EVERY = 10 * 60e3, DAILY_EVERY = 55 * 60e3;

// Chiffres déjà reçus : gardés en mémoire et sur l'appareil, pour s'afficher tout de suite au lancement suivant.
const CACHE = {}, BUSY = {};
async function loadCache(id) {
  if (CACHE[id]) return CACHE[id];
  try { const t = await invoke('file_load', { name: 'jeu-' + id }); if (t) CACHE[id] = JSON.parse(t); } catch { /* fichier illisible : on repart de zéro */ }
  return CACHE[id] || null;
}
const saveCache = (id) => invoke('file_save', { name: 'jeu-' + id, json: JSON.stringify(CACHE[id]) }).catch(() => {});

// Met à jour les chiffres d'un jeu. Les chiffres rapides sont relus à chaque fois,
// ceux par heure toutes les 10 minutes, ceux par jour une fois par heure.
function refreshGame(id, force) {
  if (BUSY[id]) return BUSY[id];
  const p = profile(), game = p && p.games.find((g) => g.universeId === id);
  if (!game || !p.key) return Promise.resolve(null);
  BUSY[id] = runRefresh(p, game, !!force).catch(() => null).finally(() => {
    delete BUSY[id];
    if (state.id === id) { state.loading = null; if (state.view === 'game') softRender(); }
  });
  return BUSY[id];
}
async function runRefresh(p, game, force) {
  const id = game.universeId, key = p.key, now = Date.now();
  const d = (await loadCache(id)) || { universeId: id };
  CACHE[id] = d; d.name = game.name;
  for (const k of ['live', 'hourly', 'daily', 'breakdowns', 'splits']) d[k] = d[k] || {};
  d.errors = d.errors || [];
  const minute = Math.floor(now / 60e3) * 60e3, hour = Math.floor(now / HOUR) * HOUR, day = Math.floor(now / DAY) * DAY;
  let done = 0, total = 1;
  const mine = () => db.active === p.id;
  const emit = () => {
    if (!mine()) return;
    if (state.id === id && state.view === 'game') { state.data = d; state.loading = done < total ? { done, total } : null; softRender(); }
    else if (state.view === 'home') softRender();
  };
  const first = (series) => (series[0] ? series[0].points : []);
  const fail = (tier, metric, e) => { d.errors.push({ tier, metric, message: String((e && e.message) || e) }); if (e && (e.status === 401 || e.status === 403)) d.auth = e.status; };
  const step = (tier, metric, fn) => async () => { try { await fn(); } catch (e) { fail(tier, metric, e); } done++; if (done % 5 === 0) emit(); };

  // 1) Infos publiques : joueurs en ligne, visites, liste des serveurs (sans clé).
  d.errors = d.errors.filter((e) => e.tier !== 'public' && e.tier !== 'live');
  try {
    const r = await net('GET', `https://games.roblox.com/v1/games?universeIds=${id}`);
    const g = r.ok ? (r.json.data || [])[0] : null;
    if (!g) throw new Error(r.ok ? 'jeu introuvable' : 'HTTP ' + r.status);
    d.info = { name: g.name, playing: g.playing, visits: g.visits, favorites: g.favoritedCount, maxPlayers: g.maxPlayers, rootPlaceId: g.rootPlaceId };
    state.home[id] = { playing: g.playing };
    const s = await net('GET', `https://games.roblox.com/v1/games/${g.rootPlaceId}/servers/Public?sortOrder=Desc&limit=100`);
    d.servers = s.ok ? (s.json.data || []).map((x) => ({ playing: x.playing, maxPlayers: x.maxPlayers, fps: x.fps, ping: x.ping })) : d.servers || null;
  } catch (e) { fail('public', 'infos publiques', e); }

  // 2) Première question à l'API : si Roblox refuse la clé, inutile de poser les quarante autres.
  d.auth = null;
  try { d.live.PeakConcurrentPlayers = first(await query(key, id, { metric: 'PeakConcurrentPlayers', granularity: 'OneMinute', startTime: iso(minute - 3 * HOUR), endTime: iso(minute) })); }
  catch (e) { fail('live', 'PeakConcurrentPlayers (minute)', e); }
  done = 1;
  if (d.auth) { d.generatedAt = Date.now(); total = 1; emit(); saveCache(id); return d; }

  const tasks = [];
  for (const m of LIVE) tasks.push(step('live', m + ' (minute)', async () => { d.live[m] = first(await query(key, id, { metric: m, granularity: 'OneMinute', startTime: iso(minute - 3 * HOUR), endTime: iso(minute) })); }));
  if (force || !d.hourlyAt || now - d.hourlyAt > HOURLY_EVERY) {
    d.errors = d.errors.filter((e) => e.tier !== 'hourly'); d.hourlyAt = now;
    for (const m of HOURLY) tasks.push(step('hourly', m + ' (heure)', async () => { d.hourly[m] = first(await query(key, id, { metric: m, granularity: 'OneHour', startTime: iso(hour - 48 * HOUR), endTime: iso(hour + HOUR) })); }));
  }
  if (force || !d.slowAt || now - d.slowAt > DAILY_EVERY) {
    d.errors = d.errors.filter((e) => e.tier !== 'daily'); d.slowAt = now;
    for (const m of DAILY) tasks.push(step('daily', m + ' (jour)', async () => { d.daily[m] = first(await query(key, id, { metric: m, granularity: 'OneDay', startTime: iso(day - 90 * DAY), endTime: iso(day + DAY) })); }));
    tasks.push(step('daily', 'PeakConcurrentPlayers (jour)', async () => { d.daily.PeakConcurrentPlayers = first(await query(key, id, { metric: 'PeakConcurrentPlayers', granularity: 'OneDay', startTime: iso(day - 27 * DAY), endTime: iso(day + DAY) })); }));
    for (const b of BREAKDOWNS) tasks.push(step('daily', `${b.metric} par ${b.dim}`, async () => {
      const series = await query(key, id, { metric: b.metric, granularity: 'None', breakdown: [b.dim], limit: 8, startTime: iso(day - 7 * DAY), endTime: iso(day + DAY) });
      d.breakdowns[b.key] = series.map((s) => ({ label: s.label || '—', value: s.points.reduce((a, q) => a + q[1], 0) })).sort((a, b2) => b2.value - a.value).slice(0, 8);
    }));
    for (const sp of SPLITS) tasks.push(step('daily', `${sp.metric} par ${sp.dim} (jour)`, async () => {
      const series = await query(key, id, { metric: sp.metric, granularity: 'OneDay', breakdown: [sp.dim], startTime: iso(day - 30 * DAY), endTime: iso(day + DAY) });
      d.splits[sp.key] = series.map((x) => ({ label: x.label || '—', points: x.points, total: x.points.reduce((a, q) => a + q[1], 0) })).sort((a, b2) => b2.total - a.total).slice(0, 6);
    }));
  }
  total = tasks.length + 1; emit();
  await pool(tasks, 3);
  d.generatedAt = Date.now(); done = total;
  saveCache(id); emit();
  return d;
}
// Vérifie en une seule question que la clé peut lire les chiffres d'un jeu.
async function testGame(key, universeId) {
  const day = Math.floor(Date.now() / DAY) * DAY;
  try { await query(key, universeId, { metric: 'DailyActiveUsers', granularity: 'OneDay', startTime: iso(day - 3 * DAY), endTime: iso(day + DAY) }); return { ok: true }; }
  catch (e) { return { ok: false, status: e.status || 0, message: String(e.message || e) }; }
}
// Retrouve un ou plusieurs jeux à partir de ce que l'utilisateur a collé : lien du jeu, lien du Creator Hub, lien de groupe ou numéro.
async function findGames(text) {
  const t = String(text).trim(); let m, universeIds = [];
  const byPlace = async (placeId) => { const r = await net('GET', `https://apis.roblox.com/universes/v1/places/${placeId}/universe`); return r.ok && r.json.universeId ? String(r.json.universeId) : null; };
  if ((m = t.match(/experiences\/(\d+)/))) universeIds = [m[1]];
  else if ((m = t.match(/(?:communities|groups)\/(\d+)/i))) {
    const r = await net('GET', `https://games.roblox.com/v2/groups/${m[1]}/gamesV2?accessFilter=2&limit=50&sortOrder=Desc`);
    if (!r.ok) throw new Error('Groupe introuvable.');
    universeIds = (r.json.data || []).map((g) => String(g.id));
    if (!universeIds.length) throw new Error('Ce groupe n’a aucun jeu public.');
  } else if ((m = t.match(/games\/(\d+)/i))) { const u = await byPlace(m[1]); if (u) universeIds = [u]; }
  else if (/^\d{5,20}$/.test(t)) {
    const r = await net('GET', `https://games.roblox.com/v1/games?universeIds=${t}`);
    if (r.ok && (r.json.data || []).length) universeIds = [t]; else { const u = await byPlace(t); if (u) universeIds = [u]; }
  } else throw new Error('Colle le lien de ton jeu (roblox.com/games/…), le lien de son tableau de bord, le lien de ton groupe, ou son numéro.');
  if (!universeIds.length) throw new Error('Jeu introuvable. Vérifie le lien.');
  const info = await net('GET', `https://games.roblox.com/v1/games?universeIds=${universeIds.join(',')}`);
  if (!info.ok) throw new Error('Roblox ne répond pas (HTTP ' + info.status + ').');
  const games = (info.json.data || []).map((g) => ({ universeId: String(g.id), name: g.name, placeId: String(g.rootPlaceId || ''), icon: '' }));
  await fillIcons(games);
  return games;
}
async function fillIcons(games) {
  if (!games.length) return;
  try {
    const r = await net('GET', `https://thumbnails.roblox.com/v1/games/icons?universeIds=${games.map((g) => g.universeId).join(',')}&size=150x150&format=Png&isCircular=false`, { tries: 1 });
    if (r.ok) for (const x of r.json.data || []) { const g = games.find((y) => y.universeId === String(x.targetId)); if (g && x.imageUrl) g.icon = x.imageUrl; }
  } catch { /* pas d'icône : on affichera un carré de couleur */ }
}
async function refreshHome() {
  const p = profile(); if (!p || !p.games.length) return;
  try {
    const r = await net('GET', `https://games.roblox.com/v1/games?universeIds=${p.games.map((g) => g.universeId).join(',')}`, { tries: 1 });
    if (r.ok) for (const g of r.json.data || []) state.home[String(g.id)] = { playing: g.playing };
  } catch { /* hors ligne : on garde l'affichage actuel */ }
  if (state.view === 'home') softRender();
}
// En arrière-plan : met à jour les jeux un par un pour remplir les cartes de l'accueil.
let warming = false;
async function warmGames() {
  const p = profile(); if (warming || !p || !p.key) return;
  warming = true;
  try { for (const g of p.games.slice()) { if (db.active !== p.id) break; await loadCache(g.universeId); await refreshGame(g.universeId); } } finally { warming = false; }
}

// ---------- Code de transfert (compte chiffré avec un code secret choisi par l'utilisateur) ----------
const KDF_ITER = 150000;
const b64e = (buf) => { let s = ''; for (const c of new Uint8Array(buf)) s += String.fromCharCode(c); return btoa(s); };
const b64d = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const hasCrypto = () => !!(window.crypto && crypto.subtle);
async function pinKey(pin, salt, usage) {
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: KDF_ITER, hash: 'SHA-256' }, material, { name: 'AES-GCM', length: 256 }, false, [usage]);
}
async function exportCode(p, pin) {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const payload = JSON.stringify({ name: p.name, key: p.key, games: p.games, cfg: p.cfg, live: !!p.live });
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await pinKey(pin, salt, 'encrypt'), new TextEncoder().encode(payload));
  return `MS1.${b64e(salt)}.${b64e(iv)}.${b64e(data)}`;
}
async function importCode(code, pin) {
  const m = String(code).replace(/\s+/g, '').match(/^MS1\.([A-Za-z0-9+/=]+)\.([A-Za-z0-9+/=]+)\.([A-Za-z0-9+/=]+)$/);
  if (!m) throw new Error('Ce texte n’est pas un code de transfert complet.');
  let plain;
  try { plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64d(m[2]) }, await pinKey(pin, b64d(m[1]), 'decrypt'), b64d(m[3])); }
  catch { throw new Error('Code secret incorrect.'); }
  const o = JSON.parse(new TextDecoder().decode(plain));
  return { id: newId(), name: String(o.name || 'Compte'), key: String(o.key || ''), games: Array.isArray(o.games) ? o.games : [], cfg: o.cfg || {}, live: !!o.live };
}

// ---------- Info-bulle ----------
function showTip(html, x, y) {
  tipEl.innerHTML = html; tipEl.hidden = false;
  const w = tipEl.offsetWidth, h = tipEl.offsetHeight;
  tipEl.style.left = Math.max(6, Math.min(window.innerWidth - w - 6, x + 12)) + 'px';
  tipEl.style.top = Math.max(6, y - h - 12) + 'px';
}
const hideTip = () => { tipEl.hidden = true; };

// ---------- Couleurs ----------
// Palette fixe (validée sur fond sombre). Une couleur suit toujours la même chose : le téléphone reste bleu, le PC orange, etc.
const C = { blue: '#338ced', orange: '#e76624', aqua: '#00a888', yellow: '#d28e05', magenta: '#e24d8b', green: '#0aac23', violet: '#9887ef', red: '#eb6263' };
const SLOTS = [C.blue, C.orange, C.aqua, C.yellow, C.magenta, C.green, C.violet, C.red];
const norm = (t) => String(t).toLowerCase().replace(/[^a-z0-9]/g, '');
const KNOWN = [ // [mot-clé, nom affiché, case de couleur]
  ['phone', 'Téléphone', 0], ['mobile', 'Téléphone', 0], ['computer', 'PC', 1], ['desktop', 'PC', 1], ['tablet', 'Tablette', 2], ['console', 'Console', 3], ['vr', 'VR', 4],
  ['true', 'Nouveaux joueurs', 2], ['new', 'Nouveaux joueurs', 2], ['false', 'Joueurs qui reviennent', 6], ['return', 'Joueurs qui reviennent', 6],
  ['sponsor', 'Publicités', 1], ['moment', 'Moments', 6], ['home', 'Accueil', 0], ['recommend', 'Accueil', 0], ['connection', 'Amis', 2], ['friend', 'Amis', 2], ['search', 'Recherche', 3], ['other', 'Autre', 4],
];
function dress(list) { // donne un nom français et une couleur stable à chaque série
  const used = new Set(), out = list.map((s) => { const n = norm(s.label), k = KNOWN.find((x) => n.includes(x[0])); if (k) used.add(k[2]); return { ...s, name: k ? k[1] : s.label, slot: k ? k[2] : -1 }; });
  const free = SLOTS.map((_, i) => i).filter((i) => !used.has(i));
  out.filter((s) => s.slot < 0).sort((x, y) => x.name.localeCompare(y.name)).forEach((s) => { s.slot = free.length ? free.shift() : 7; });
  return out.map((s) => ({ ...s, color: SLOTS[s.slot] }));
}

// ---------- Graphique (lignes ou barres) ----------
// series : [{ name, color, points: [[x, y], ...] }]  ·  opt : { xFmt, yFmt, tipX, yAxis, bars }
function chart(series, opt) {
  const wrap = el('div', { class: 'chartwrap' });
  const all = series.flatMap((s) => s.points);
  const draw = () => {
    const W = Math.max(260, wrap.clientWidth || 320), H = W < 480 ? 176 : 214, m = { l: 40, r: 10, t: 10, b: 22 };
    wrap.textContent = '';
    const root = svg('svg', { class: 'chart', viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img', 'aria-label': opt.label || 'graphique' });
    const xs = all.map((p) => p[0]), x0 = Math.min(...xs), x1 = Math.max(...xs);
    const yMaxRaw = Math.max(1e-9, ...all.map((p) => (isFinite(p[1]) ? p[1] : 0)));
    const pow = Math.pow(10, Math.floor(Math.log10(yMaxRaw))), nice = [1, 2, 2.5, 5, 10].map((k) => k * pow).find((k) => k >= yMaxRaw) || yMaxRaw;
    const n = series[0].points.length, plotW = W - m.l - m.r, pad = opt.bars ? plotW / Math.max(n, 1) / 2 : 0;
    const X = (x) => m.l + pad + (x1 === x0 ? 0.5 : (x - x0) / (x1 - x0)) * (plotW - 2 * pad);
    const Y = (y) => H - m.b - (y / nice) * (H - m.t - m.b);
    const defs = svg('defs'); root.append(defs);
    for (let i = 0; i <= 2; i++) {
      const v = (nice * i) / 2, y = Y(v);
      root.append(svg('line', { x1: m.l, x2: W - m.r, y1: y, y2: y, stroke: i === 0 ? tv('--cross') : tv('--grid'), 'stroke-width': 1 }));
      const t = svg('text', { x: m.l - 6, y: y + 4, 'text-anchor': 'end' }); t.textContent = (opt.yAxis || fCompact)(v); root.append(t);
    }
    const ticks = W < 480 ? 3 : 5;
    for (let i = 0; i < ticks; i++) {
      const x = x0 + ((x1 - x0) * i) / (ticks - 1);
      const t = svg('text', { x: X(x), y: H - 5, 'text-anchor': i === 0 ? 'start' : i === ticks - 1 ? 'end' : 'middle' }); t.textContent = opt.xFmt(x); root.append(t);
    }
    series.forEach((s, si) => {
      if (!s.points.length) return;
      if (opt.bars) { // barres fines, bout arrondi, posées sur la ligne de base
        const bw = Math.max(2, Math.min(22, (plotW / n) - 2));
        for (const p of s.points) { const v = p[1] || 0; if (v <= 0) continue; const x = X(p[0]) - bw / 2, y = Y(v), h = Y(0) - y, r = Math.min(4, bw / 2, h);
          root.append(svg('path', { d: `M${x},${Y(0)}V${y + r}Q${x},${y} ${x + r},${y}H${x + bw - r}Q${x + bw},${y} ${x + bw},${y + r}V${Y(0)}Z`, fill: s.color })); }
        return;
      }
      const d = s.points.map((p, i) => `${i ? 'L' : 'M'}${X(p[0]).toFixed(1)},${Y(p[1] || 0).toFixed(1)}`).join('');
      if (series.length === 1) {
        const gid = 'g' + Math.random().toString(36).slice(2, 8), g = svg('linearGradient', { id: gid, x1: 0, y1: 0, x2: 0, y2: 1 });
        g.append(svg('stop', { offset: '0', 'stop-color': s.color, 'stop-opacity': 0.34 }), svg('stop', { offset: '1', 'stop-color': s.color, 'stop-opacity': 0.02 })); defs.append(g);
        root.append(svg('path', { d: `${d}L${X(s.points[s.points.length - 1][0]).toFixed(1)},${Y(0)}L${X(s.points[0][0]).toFixed(1)},${Y(0)}Z`, fill: `url(#${gid})` }));
      }
      root.append(svg('path', { d, fill: 'none', stroke: s.color, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
      if (s.points.length <= 14) for (const p of s.points) root.append(svg('circle', { cx: X(p[0]), cy: Y(p[1] || 0), r: 4, fill: s.color, stroke: tv('--surface-1'), 'stroke-width': 2 }));
    });
    const cross = svg('line', { y1: m.t, y2: H - m.b, stroke: '#77787d', 'stroke-width': 1, visibility: 'hidden' });
    const marks = series.map((s) => svg('circle', { r: 4.5, fill: s.color, stroke: tv('--surface-1'), 'stroke-width': 2, visibility: 'hidden' }));
    root.append(cross, ...marks);
    const hit = svg('rect', { x: m.l, y: 0, width: plotW, height: H, fill: 'transparent' });
    const move = (ev) => {
      const box = root.getBoundingClientRect(), px = ((ev.clientX - box.left) / box.width) * W;
      const xv = x0 + ((px - m.l - pad) / Math.max(1, plotW - 2 * pad)) * (x1 - x0);
      const base = series.find((s) => s.points.length); if (!base) return;
      const near = (pts) => pts.reduce((b, p) => (Math.abs(p[0] - xv) < Math.abs(b[0] - xv) ? p : b), pts[0]);
      const anchor = near(base.points);
      cross.setAttribute('x1', X(anchor[0])); cross.setAttribute('x2', X(anchor[0])); cross.setAttribute('visibility', 'visible');
      let html = `<b>${(opt.tipX || opt.xFmt)(anchor[0])}</b>`;
      series.forEach((s, i) => {
        const p = s.points.length ? near(s.points) : null;
        if (!p || Math.abs(p[0] - anchor[0]) > (x1 - x0) / 20 + 1e-9) { marks[i].setAttribute('visibility', 'hidden'); return; }
        marks[i].setAttribute('cx', X(p[0])); marks[i].setAttribute('cy', Y(p[1] || 0)); marks[i].setAttribute('visibility', opt.bars ? 'hidden' : 'visible');
        html += `<br><i style="background:${s.color}"></i>${series.length > 1 ? s.name + ' : ' : ''}${opt.yFmt(p[1])}`;
      });
      showTip(html, ev.clientX, ev.clientY);
    };
    const leave = () => { cross.setAttribute('visibility', 'hidden'); marks.forEach((c) => c.setAttribute('visibility', 'hidden')); hideTip(); };
    hit.addEventListener('pointermove', move); hit.addEventListener('pointerdown', move); hit.addEventListener('pointerleave', leave);
    root.append(hit); wrap.append(root);
  };
  const ro = new ResizeObserver(() => draw()); ro.observe(wrap); observers.push(ro);
  requestAnimationFrame(draw);
  return wrap;
}
function spark(points, color) { // mini-courbe décorative dans une tuile
  const pts = points.filter((p) => isFinite(p[1])); if (pts.length < 3) return null;
  const W = 120, H = 34, max = Math.max(...pts.map((p) => p[1]), 1e-9), min = Math.min(...pts.map((p) => p[1]), 0);
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${((i / (pts.length - 1)) * W).toFixed(1)},${(H - 3 - ((p[1] - min) / (max - min || 1)) * (H - 6)).toFixed(1)}`).join('');
  const s = svg('svg', { class: 'spark', viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', 'aria-hidden': 'true' });
  s.append(svg('path', { d, fill: 'none', stroke: color, 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'vector-effect': 'non-scaling-stroke' }));
  return s;
}
// Évolution : 7 derniers jours complets contre les 7 d'avant.
function delta(points, avg) {
  const c = complete(points), a = c.slice(-7), b = c.slice(-14, -7); if (a.length < 7 || b.length < 7) return null;
  const va = sum(a) / (avg ? 7 : 1), vb = sum(b) / (avg ? 7 : 1); if (!vb) return null;
  const p = ((va - vb) / vb) * 100;
  return el('span', { class: 'delta ' + (p >= 0 ? 'up' : 'down'), title: '7 derniers jours contre les 7 précédents' }, `${p >= 0 ? '▲' : '▼'} ${nf(0).format(Math.abs(p))} %`);
}
function tile(k, v, o = {}) {
  if (!shown(k)) return null;
  const t = el('div', { class: 'tile ' + (o.cls || ''), style: `--acc:${o.color || C.blue}` },
    el('div', { class: 'k' }, el('span', { class: 'chip' }), k),
    el('div', { class: 'v' }, v),
    o.sub || o.delta ? el('div', { class: 's' }, o.delta || null, o.delta && o.sub ? ' ' : null, o.sub || null) : null);
  const sp = o.spark ? spark(o.spark, o.color || C.blue) : null; if (sp) t.append(sp);
  return t;
}
// Carte = titre + graphique, avec un bouton pour voir les mêmes chiffres en tableau.
function card(title, sub, series, opt, extra = {}) {
  if (!shown(title)) return null;
  series = series.map((s, i) => ({ color: SLOTS[i], ...s }));
  const has = series.some((s) => s.points.length), body = el('div');
  const c = el('section', { class: 'card' + (extra.wide ? ' wide' : '') });
  const head = el('header', {}, el('h3', {}, title, sub ? el('span', { class: 'sub' }, sub) : null));
  c.append(head);
  if (!has) { c.append(el('div', { class: 'empty' }, extra.error ? `Pas de données : ${extra.error}` : 'Pas encore de données.')); return c; }
  let table = false;
  const paint = () => {
    body.textContent = '';
    if (table) {
      const rows = series[0].points.slice(-60).reverse();
      body.append(el('div', { class: 'scroll' }, el('table', {},
        el('tr', {}, el('th', {}, extra.xLabel || 'Date'), series.map((s) => el('th', {}, s.name))),
        rows.map((p) => el('tr', {}, el('td', {}, (opt.tipX || opt.xFmt)(p[0])), series.map((s) => { const q = s.points.find((z) => z[0] === p[0]); return el('td', {}, q ? opt.yFmt(q[1]) : '—'); }))))));
    } else {
      if (series.length > 1) body.append(el('div', { class: 'legend' }, series.map((s) => el('span', {}, el('i', { style: `background:${s.color}` }), s.name))));
      body.append(chart(series, opt));
    }
  };
  const tog = el('button', { class: 'tog', type: 'button', onclick: () => { table = !table; tog.textContent = table ? 'Courbe' : 'Tableau'; paint(); } }, 'Tableau');
  head.append(tog); c.append(body); paint();
  return c;
}
// Barres horizontales. `colored` : une couleur par ligne (identité) ; sinon une seule teinte (quantité).
function barsCard(title, sub, rows, error, colored) {
  if (!shown(title)) return null;
  const c = el('section', { class: 'card' }, el('header', {}, el('h3', {}, title, sub ? el('span', { class: 'sub' }, sub) : null)));
  if (!rows || !rows.length) { c.append(el('div', { class: 'empty' }, error ? `Pas de données : ${error}` : 'Pas encore de données.')); return c; }
  const list = colored ? dress(rows) : rows.map((r) => ({ ...r, name: r.label, color: C.blue }));
  const max = Math.max(...list.map((r) => r.value), 1), total = list.reduce((a, r) => a + r.value, 0) || 1;
  if (colored) c.append(el('div', { class: 'split' }, list.map((r) => el('span', { style: `flex:${Math.max(r.value, total * 0.01)};background:${r.color}`, title: r.name }))));
  c.append(el('div', { class: 'bars' }, list.map((r) => el('div', { class: 'row' },
    el('span', { class: 'lab', title: r.name }, colored ? el('i', { class: 'sw', style: `background:${r.color}` }) : null, r.name),
    el('span', { class: 'track' }, el('span', { class: 'fill', style: `display:block;width:${Math.max(2, (r.value / max) * 100)}%;background:${r.color}` })),
    el('span', { class: 'num' }, `${fCompact(r.value)} · ${nf(0).format((r.value / total) * 100)} %`)))));
  return c;
}
const dayOpt = (yFmt) => ({ xFmt: fDay, yFmt });
const rangeSeg = () => el('div', { class: 'seg' }, [7, 30, 90].map((d) => el('button', { class: state.range === d ? 'on' : '', type: 'button', onclick: () => { state.range = d; render(); } }, `${d} j`)));
const split = (key) => dress(((state.data.splits || {})[key] || []).map((s) => ({ ...s, points: within(s.points, Math.min(state.range, 30)) })));
const fpsState = (v) => (v == null ? null : v >= 55 ? ['✓ parfait', 'ok'] : v >= 40 ? ['● moyen', 'warn'] : ['▲ faible', 'bad']);

// ---------- Écrans ----------
function screenDirect() {
  const d = state.data, live = d.live || {}, pcp = live.PeakConcurrentPlayers || [];
  const lv = state.live && state.live.id === d.universeId && !state.live.error ? state.live : null; // direct à 20 s, si disponible
  const playing = lv ? lv.players : d.info && d.info.playing != null ? d.info.playing : lastVal(pcp);
  const servers = lv ? lv.list : d.servers || [], crashes = sum((live.ServerCrashCount || []).filter((p) => p[0] >= Date.now() - 3600e3));
  const sfps = lv && lv.fps != null ? lv.fps : lastVal(live.ServerFrameRateAvg || []), cfps = lastVal(live.ClientFpsAvg || []), st = fpsState(sfps), ct = fpsState(cfps);
  const badge = (x) => (x ? el('span', { class: 'badge ' + x[1] }, x[0]) : null);
  const hist = state.liveHist[d.universeId] || [];
  const out = [];
  if (lv) out.push(el('p', { class: 'livebar' }, el('span', { class: 'chip' }), `En direct · relevé il y a ${Math.max(0, Math.round((Date.now() - lv.t) / 1000))} s`));
  else if (state.live && state.live.id === d.universeId && state.live.error) out.push(el('p', { class: 'note', style: 'color:var(--warning)' }, `⚠ Direct indisponible : ${state.live.error}.`));
  else if (!(profile() || {}).live) out.push(el('p', { class: 'note' }, 'Chiffres de Roblox, à la minute près. ', el('button', { class: 'btn ghost small', type: 'button', onclick: () => go('settings') }, 'Activer le direct à 20 s')));
  out.push(el('div', { class: 'grid' },
    tile('Joueurs en ligne', fInt(playing), { cls: 'hero live', color: C.blue, spark: lv && hist.length > 2 ? hist : pcp.slice(-90), sub: lv ? 'en direct' : d.generatedAt ? 'relevé ' + ago(d.generatedAt) : 'chargement…' }),
    tile('Serveurs', lv || d.servers ? fInt(servers.length) : '—', { color: C.aqua, sub: servers.length ? `${fInt(servers.reduce((a, s) => a + (s.playing || 0), 0))} joueurs` : null }),
    lv ? tile('Arrivées', '+' + fInt(lv.joins), { color: C.green, sub: 'par minute' }) : null,
    lv ? tile('Départs', '−' + fInt(lv.leaves), { color: C.red, sub: 'par minute' }) : null,
    tile('Crashs · 1 h', fInt(crashes), { color: crashes ? C.red : C.green, sub: badge(crashes ? ['▲ à surveiller', 'bad'] : ['✓ aucun', 'ok']) }),
    tile('FPS serveurs', sfps == null ? '—' : f1(sfps), { color: C.green, sub: badge(st), spark: (live.ServerFrameRateAvg || []).slice(-60) }),
    tile('FPS joueurs', cfps == null ? '—' : f1(cfps), { color: C.yellow, sub: badge(ct), spark: (live.ClientFpsAvg || []).slice(-60) }),
    tile('Session médiane', fDur(lastVal(live.SessionDurationSecondsP50 || [])), { color: C.violet, spark: (live.SessionDurationSecondsP50 || []).slice(-60) }),
    tile('Visites', d.info ? fCompact(d.info.visits) : '—', { color: C.magenta, sub: d.info ? `★ ${fInt(d.info.favorites)} favoris` : null })));
  const byDay = {}; for (const p of (d.hourly || {}).PeakConcurrentPlayers || []) { const dt = new Date(p[0]); (byDay[dt.toDateString()] = byDay[dt.toDateString()] || []).push([dt.getHours(), p[1]]); }
  const today = byDay[new Date().toDateString()] || [], yest = byDay[new Date(Date.now() - DAY).toDateString()] || [];
  const fSec = (t) => new Date(t).toLocaleTimeString('fr-FR');
  out.push(el('div', { class: 'cards' },
    lv && hist.length > 2 ? card('En direct', 'joueurs, toutes les 20 secondes', [{ name: 'Joueurs', points: hist, color: C.green }], { xFmt: fTime, tipX: fSec, yFmt: (v) => fInt(v) + ' joueurs' }, { xLabel: 'Heure', wide: true }) : null,
    card('Joueurs en même temps', '3 dernières heures', [{ name: 'Joueurs', points: pcp, color: C.blue }], { xFmt: fTime, yFmt: (v) => fInt(v) + ' joueurs' }, { error: errFor('PeakConcurrentPlayers (minute)'), xLabel: 'Heure' }),
    card("Aujourd'hui et hier", 'pic par heure', [{ name: "Aujourd'hui", points: today, color: C.blue }, { name: 'Hier', points: yest, color: C.orange }], { xFmt: (h) => `${Math.round(h)} h`, yFmt: (v) => fInt(v) + ' joueurs' }, { error: errFor('PeakConcurrentPlayers (heure)'), xLabel: 'Heure' })));
  if (servers.length) out.push(el('h2', {}, 'Serveurs'), el('section', { class: 'card' }, servers.slice().sort((a, b) => b.playing - a.playing).slice(0, 8).map((s) =>
    el('div', { class: 'srv' }, el('span', { class: 'srvbar' }, el('span', { style: `width:${Math.min(100, (s.playing / (s.maxPlayers || 1)) * 100)}%` })),
      el('b', {}, `${fInt(s.playing)}/${fInt(s.maxPlayers)}`), el('span', {}, `${s.fps ? f1(s.fps) + ' FPS' : ''}${s.ping ? ' · ' + fInt(s.ping) + ' ms' : ''}`)))));
  return out;
}
function screenActivite() {
  const r = state.range, A = (m) => P('daily', m), D = (m) => within(A(m), r), last = (m) => lastVal(complete(A(m)));
  const plat = split('dauPlatform'), neu = split('dauNew');
  return [rangeSeg(), el('div', { class: 'grid' },
    tile('Joueurs actifs', fInt(last('DailyActiveUsers')), { color: C.blue, spark: complete(A('DailyActiveUsers')).slice(-30), delta: delta(A('DailyActiveUsers')), sub: 'hier' }),
    tile('Sessions', fInt(last('Visits')), { color: C.aqua, spark: complete(A('Visits')).slice(-30), delta: delta(A('Visits')), sub: 'hier' }),
    tile('Durée de session', last('AverageSessionLengthMinutes') == null ? '—' : f1(last('AverageSessionLengthMinutes')) + ' min', { color: C.violet, spark: complete(A('AverageSessionLengthMinutes')).slice(-30), delta: delta(A('AverageSessionLengthMinutes'), true) }),
    tile('Pic de joueurs', fInt(last('PeakConcurrentPlayers')), { color: C.orange, spark: complete(A('PeakConcurrentPlayers')).slice(-28), delta: delta(A('PeakConcurrentPlayers'), true) })),
  el('div', { class: 'cards' },
    plat.length ? card('Joueurs par appareil', 'par jour', plat, dayOpt((v) => fInt(v) + ' joueurs'), { wide: true }) : card('Joueurs actifs', 'par jour', [{ name: 'Joueurs', points: D('DailyActiveUsers'), color: C.blue }], dayOpt((v) => fInt(v) + ' joueurs'), { error: errFor('DailyActiveUsers'), wide: true }),
    neu.length ? card('Nouveaux et habitués', 'par jour', neu, dayOpt((v) => fInt(v) + ' joueurs')) : null,
    card('Sessions', 'parties lancées par jour', [{ name: 'Sessions', points: D('Visits'), color: C.aqua }], { ...dayOpt((v) => fInt(v) + ' sessions'), bars: r <= 30 }, { error: errFor('Visits') }),
    card('Durée de session', 'minutes, en moyenne', [{ name: 'Minutes', points: D('AverageSessionLengthMinutes'), color: C.violet }], { ...dayOpt((v) => f1(v) + ' min'), yAxis: f1 }, { error: errFor('AverageSessionLengthMinutes') }),
    card('Temps de jeu par joueur', 'minutes par jour', [{ name: 'Minutes', points: D('AveragePlayTimeMinutesPerDAU'), color: C.magenta }], { ...dayOpt((v) => f1(v) + ' min'), yAxis: f1 }, { error: errFor('AveragePlayTimeMinutesPerDAU') }),
    card('Pic de joueurs', 'en même temps, par jour', [{ name: 'Pic', points: D('PeakConcurrentPlayers'), color: C.orange }], dayOpt((v) => fInt(v) + ' joueurs'), { error: errFor('PeakConcurrentPlayers (jour)') }))];
}
function screenVentes() {
  const r = state.range, A = (m) => P('daily', m), D = (m) => within(A(m), r), hourly = P('hourly', 'ItemMonetizationRevenue');
  const today = sum(hourly.filter((p) => p[0] >= utcDayStart())), cvr = asPct(complete(A('PayingUsersCVR'))), arppu = lastVal(complete(A('AverageRevenuePerPayingUser'))), plat = split('revenuePlatform');
  return [rangeSeg(), el('div', { class: 'grid' },
    tile("Robux aujourd'hui", fInt(today) + ' R$', { cls: 'hero', color: C.yellow, spark: hourly.slice(-24) }),
    tile('Revenus · 7 j', fInt(sum(within(A('DailyRevenue'), 7))) + ' R$', { color: C.orange, spark: complete(A('DailyRevenue')).slice(-30), delta: delta(A('DailyRevenue')) }),
    tile('Acheteurs · 7 j', fInt(sum(within(A('PayingUsers'), 7))), { color: C.aqua, spark: complete(A('PayingUsers')).slice(-30), delta: delta(A('PayingUsers')) }),
    tile('Joueurs qui achètent', fPct(lastVal(cvr)), { color: C.magenta, spark: cvr.slice(-30) }),
    tile('Par acheteur', arppu == null ? '—' : fInt(arppu) + ' R$', { color: C.violet, spark: complete(A('AverageRevenuePerPayingUser')).slice(-30) })),
  el('div', { class: 'cards' },
    card('Robux par heure', '48 dernières heures', [{ name: 'Robux', points: hourly, color: C.yellow }], { xFmt: fDayHour, yFmt: (v) => fInt(v) + ' R$', bars: true }, { error: errFor('ItemMonetizationRevenue'), xLabel: 'Heure', wide: true }),
    plat.length ? card('Revenus par appareil', 'Robux par jour', plat, dayOpt((v) => fInt(v) + ' R$')) : null,
    card('Revenus', 'Robux par jour', [{ name: 'Robux', points: D('DailyRevenue'), color: C.orange }], { ...dayOpt((v) => fInt(v) + ' R$'), bars: r <= 30 }, { error: errFor('DailyRevenue') }),
    card('Acheteurs', 'par jour', [{ name: 'Acheteurs', points: D('PayingUsers'), color: C.aqua }], { ...dayOpt((v) => fInt(v) + ' acheteurs'), bars: r <= 30 }, { error: errFor('PayingUsers') }),
    card('Joueurs qui achètent', 'en %', [{ name: 'Conversion', points: asPct(D('PayingUsersCVR')), color: C.magenta }], { ...dayOpt(fPct), yAxis: (v) => f2(v) + ' %' }, { error: errFor('PayingUsersCVR') }))];
}
function screenJoueurs() {
  const r = state.range, R = (m) => asPct(within(P('daily', m), r)).filter((p) => p[1] > 0), all = (m) => asPct(P('daily', m)).filter((p) => p[1] > 0), b = state.data.breakdowns || {};
  return [rangeSeg(), el('div', { class: 'grid' },
    tile('Reviennent le lendemain', fPct(lastVal(all('ForwardD1Retention'))), { cls: 'hero', color: C.violet, spark: all('ForwardD1Retention').slice(-30), sub: 'J1' }),
    tile('À 7 jours', fPct(lastVal(all('ForwardD7Retention'))), { color: C.blue, spark: all('ForwardD7Retention').slice(-30), sub: 'J7' }),
    tile('À 30 jours', fPct(lastVal(all('ForwardD30Retention'))), { color: C.aqua, sub: 'J30' })),
  el('div', { class: 'cards' },
    card('Retour des joueurs', 'en %, par jour d’arrivée', [{ name: 'Lendemain (J1)', points: R('ForwardD1Retention'), color: C.violet }, { name: '7 jours (J7)', points: R('ForwardD7Retention'), color: C.blue }], { ...dayOpt(fPct), yAxis: (v) => f1(v) + ' %' }, { error: errFor('ForwardD1Retention'), wide: true }),
    barsCard('Appareils', '7 jours', b.platform, errFor('DailyActiveUsers par Platform'), true),
    barsCard('Pays', '7 jours', b.country, errFor('DailyActiveUsers par Country'), false))];
}
function screenAcquisition() {
  const r = state.range, A = (m) => P('daily', m), D = (m) => within(A(m), r), w = (m) => sum(within(A(m), 7));
  const spend = w('SponsoredAdsSpendUsd'), clicks = w('SponsoredAdsClicks'), b = state.data.breakdowns || {}, src = split('playsSource'), rate = asPct(complete(A('EndToEndCVR')));
  return [rangeSeg(), el('div', { class: 'grid' },
    tile('Ont vu le jeu · 7 j', fCompact(w('UniqueUsersWithImpressions')), { color: C.blue, spark: complete(A('UniqueUsersWithImpressions')).slice(-30), delta: delta(A('UniqueUsersWithImpressions')) }),
    tile('Ont joué · 7 j', fCompact(w('UniqueUsersWithPlaySessions')), { color: C.aqua, spark: complete(A('UniqueUsersWithPlaySessions')).slice(-30), delta: delta(A('UniqueUsersWithPlaySessions')) }),
    tile('Taux de jeu', fPct(lastVal(rate)), { color: C.magenta, spark: rate.slice(-30) }),
    tile('Pub · 7 j', spend ? nf(2).format(spend) + ' $' : '—', { color: C.orange, spark: complete(A('SponsoredAdsSpendUsd')).slice(-30), sub: clicks ? `${nf(3).format(spend / clicks)} $ le clic` : null })),
  el('div', { class: 'cards' },
    src.length ? card("D'où viennent les joueurs", 'par jour', src, dayOpt((v) => fInt(v) + ' joueurs'), { wide: true }) : null,
    barsCard('Sources', '7 jours', b.source, errFor('UniqueUsersWithPlaySessions par AcquisitionSource'), true),
    card('Ont vu le jeu', 'personnes par jour', [{ name: 'Personnes', points: D('UniqueUsersWithImpressions'), color: C.blue }], dayOpt((v) => fInt(v) + ' personnes'), { error: errFor('UniqueUsersWithImpressions') }),
    card('Taux de jeu', 'voient puis jouent, en %', [{ name: 'Tous', points: asPct(D('EndToEndCVR')), color: C.magenta }, { name: 'Depuis l’accueil', points: asPct(D('RFYPlayThroughRate')), color: C.blue }], { ...dayOpt(fPct), yAxis: (v) => f1(v) + ' %' }, { error: errFor('EndToEndCVR') }),
    card('Publicité', 'dollars par jour', [{ name: 'Dépense', points: D('SponsoredAdsSpendUsd'), color: C.orange }], { ...dayOpt((v) => nf(2).format(v) + ' $'), yAxis: f1, bars: r <= 30 }, { error: errFor('SponsoredAdsSpendUsd') }))];
}
const SCREENS = { direct: screenDirect, activite: screenActivite, ventes: screenVentes, joueurs: screenJoueurs, acquisition: screenAcquisition };
const TAB_COLOR = { direct: C.blue, activite: C.aqua, ventes: C.yellow, joueurs: C.violet, acquisition: C.magenta };

// ---------- Direct à 20 secondes (facultatif, avec le script MesStatsLive dans le jeu) ----------
async function pollLive() {
  const p = profile();
  if (!p || !p.live || !p.key || state.view !== 'game' || !state.data || document.visibilityState !== 'visible') return;
  const id = state.id; let r;
  try { r = await net('GET', `https://apis.roblox.com/cloud/v2/universes/${id}/memory-store/sorted-maps/MesStatsLive/items?maxPageSize=100`, { key: p.key, tries: 1 }); } catch { r = { status: 0, json: {} }; }
  if (id !== state.id || state.view !== 'game') return;
  const now = Date.now();
  if (r.status !== 200) {
    state.live = { id, t: now, error: r.status === 401 || r.status === 403 ? 'la clé n’a pas la permission « memory-stores » en lecture' : r.status === 404 ? 'le script n’a encore rien envoyé pour ce jeu' : 'pas de réponse de Roblox' };
  } else {
    const items = r.json.items || r.json.memoryStoreSortedMapItems || [];
    const list = items.map((it) => { try { return typeof it.value === 'string' ? JSON.parse(it.value) : it.value; } catch { return null; } })
      .filter((v) => v && now / 1000 - (v.t || 0) < 150).map((v) => ({ playing: v.players || 0, maxPlayers: v.max || 0, fps: v.fps, joins: v.joins || 0, leaves: v.leaves || 0 }));
    const fpsList = list.map((s) => s.fps).filter((x) => isFinite(x)).sort((x, y) => x - y);
    state.live = { id, t: now, list, players: list.reduce((a, s) => a + s.playing, 0), joins: list.reduce((a, s) => a + s.joins, 0), leaves: list.reduce((a, s) => a + s.leaves, 0), fps: fpsList.length ? fpsList[Math.floor(fpsList.length / 2)] : null };
    const h = (state.liveHist[id] = state.liveHist[id] || []); h.push([now, state.live.players]); if (h.length > 180) h.shift();
  }
  if (state.tab === 'direct') softRender();
}

// ---------- Petits morceaux d'écran ----------
const gameIcon = (g, size) => (g && g.icon
  ? el('img', { class: 'gicon', src: g.icon, alt: '', width: String(size), height: String(size), loading: 'lazy' })
  : el('span', { class: 'gicon blank', style: `width:${size}px;height:${size}px`, 'aria-hidden': 'true' }, ((g && g.name) || '?').trim().charAt(0).toUpperCase()));
const copyText = async (text, msg) => {
  let ok = false;
  try { await navigator.clipboard.writeText(text); ok = true; }
  catch { // certains appareils refusent le presse-papiers moderne : on passe par une zone de texte cachée
    const t = el('textarea', { style: 'position:fixed;left:-9999px;top:0' }, text); document.body.append(t); t.select();
    try { ok = document.execCommand('copy'); } catch { ok = false; } t.remove();
  }
  msg.className = ok ? 'msg ok' : 'msg err'; msg.textContent = ok ? 'Copié.' : 'Copie impossible : sélectionne le texte à la main.';
};
const openLink = (url) => invoke('open_url', { url }).catch(() => {});
const backBtn = (label) => el('button', { class: 'btn ghost', type: 'button', onclick: () => back() }, label);

// ---------- Page d'accueil : la liste des jeux ----------
function homeStats(g) {
  const d = CACHE[g.universeId], live = state.home[g.universeId], day0 = utcDayStart();
  const done = d ? ((d.daily || {}).DailyActiveUsers || []).filter((q) => q[0] < day0) : [];
  return {
    playing: live ? live.playing : d && d.info ? d.info.playing : null,
    dau: done.length ? done[done.length - 1][1] : null,
    robux: d && d.hourly && d.hourly.ItemMonetizationRevenue ? d.hourly.ItemMonetizationRevenue.filter((q) => q[0] >= day0).reduce((a, q) => a + q[1], 0) : null,
    spark: d && d.hourly && d.hourly.PeakConcurrentPlayers ? d.hourly.PeakConcurrentPlayers.slice(-24) : [],
    auth: d ? d.auth : null, busy: !!BUSY[g.universeId],
  };
}
function screenHome() {
  const p = profile();
  const cards = p.games.map((g, i) => {
    const color = SLOTS[i % SLOTS.length], s = homeStats(g), sp = s.spark.length > 2 ? spark(s.spark, color) : null;
    return el('button', { class: 'gcard', type: 'button', style: `--acc:${color}`, onclick: () => openGame(g.universeId) },
      el('div', { class: 'ghead' }, gameIcon(g, 44), el('div', { class: 'gname' }, g.name)),
      el('div', { class: 'gbig' }, el('span', { class: 'chip' }), s.playing == null ? '—' : fInt(s.playing), el('small', {}, ' en ligne')),
      el('div', { class: 'gmeta' }, el('span', {}, el('b', {}, s.dau == null ? '—' : fCompact(s.dau)), ' joueurs hier'), el('span', {}, el('b', {}, s.robux == null ? '—' : fCompact(s.robux)), ' R$ aujourd’hui')),
      sp, s.auth ? el('div', { class: 'gwarn' }, '⚠ Roblox refuse la clé pour ce jeu') : s.busy && s.dau == null ? el('div', { class: 'gload' }, 'Chargement des chiffres…') : null);
  });
  cards.push(el('button', { class: 'gcard add', type: 'button', onclick: () => go('add') }, el('div', { class: 'plus' }, '+'), el('div', { class: 'gname' }, 'Ajouter un jeu')));
  const offline = state.online ? null : el('p', { class: 'note warn' }, '⚠ Pas de connexion à Roblox : ce sont les derniers chiffres enregistrés. ',
    el('button', { class: 'btn ghost small', type: 'button', onclick: async () => { state.online = await pingRoblox(); refreshHome(); warmGames(); softRender(); } }, 'Réessayer'));
  return [el('p', { class: 'hello' }, `Bonjour ${p.name}`), el('h2', {}, 'Mes jeux'), offline, el('div', { class: 'games' }, cards)];
}

// ---------- Guide illustré : créer sa clé API ----------
// Schémas simplifiés de la page de Roblox (ce ne sont pas des captures d'écran).
const shot = (...rows) => el('div', { class: 'shot', 'aria-hidden': 'true' }, el('div', { class: 'shotbar' }, el('i'), el('i'), el('i'), el('span', {}, 'create.roblox.com')), el('div', { class: 'shotbody' }, ...rows));
const sTitle = (n, text) => el('div', { class: 'stitle' }, n ? el('b', {}, n) : null, text);
const sRow = (label, control) => el('div', { class: 'srow' }, el('span', {}, label), control);
const sBtn = (text, hl, dim) => el('span', { class: 'sbtn' + (hl ? ' hl' : '') + (dim ? ' dim' : '') }, text);
const sField = (text, hl) => el('span', { class: 'sfield' + (hl ? ' hl' : '') }, text);
const sTog = (hl) => el('span', { class: 'stog' + (hl ? ' hl' : '') });
function keyGuide(withLive) {
  const stepCard = (n, title, text, drawing) => el('section', { class: 'card step' }, el('header', {}, el('h3', {}, el('span', { class: 'n' }, String(n)), title)), el('p', { class: 'note' }, text), drawing);
  return [
    stepCard(1, 'Ouvre la page des clés API', ['Sur le Creator Hub : « Tous les outils » → « Extensions API ». Choisis ', el('b', {}, 'Créer une clé API utilisateur'), ' (Roblox ne recommande plus les clés de groupe ; une clé utilisateur lit aussi les jeux de ton groupe).'],
      shot(sTitle('', 'Clés API'), el('div', { class: 'srow center' }, sBtn('Créer une clé API utilisateur', true), sBtn('Créer une clé API de groupe', false, true)))),
    stepCard(2, 'Donne-lui un nom', 'N’importe lequel, par exemple « Mes Stats ».',
      shot(sTitle('1', 'Informations générales'), sRow('Nom (Requis)', sField('Mes Stats', true)))),
    stepCard(3, 'Autorise la lecture des statistiques', ['Dans « Sélectionner le système API », choisis ', el('code', {}, 'universe-analytics'), ', puis dans « Sélectionner les opérations à ajouter », coche ', el('code', {}, 'read'), '. L’interrupteur à droite du nom (« Restrict by Experience ») peut rester éteint : la clé vaut alors pour tous tes jeux.',
      withLive ? [' Pour le direct à 20 secondes, ajoute aussi le système ', el('code', {}, 'memory-stores'), ' avec l’opération de lecture (', el('code', {}, 'read'), ') des « sorted maps ».'] : null],
      shot(sTitle('2', 'Autorisations d’accès'), sRow('', sField('Sélectionner le système API  ▾', true)), sRow('universe-analytics', sTog()), sRow('', sField('read  ✓', true)))),
    stepCard(4, 'Laisse la sécurité telle quelle', 'N’active pas « Restreindre les adresses IP » (ton téléphone change souvent d’adresse) et garde « Pas d’expiration ». À savoir : Roblox désactive une clé restée 60 jours sans servir.',
      shot(sTitle('3', 'Sécurité'), sRow('Restreindre les adresses IP', sTog(true)), sRow('Expiration', sField('Pas d’expiration  ▾')))),
    stepCard(5, 'Crée la clé et copie-la', 'Clique sur « Créer ». Roblox affiche alors la clé une seule fois : copie-la tout de suite et colle-la ci-dessous.',
      shot(el('div', { class: 'srow center' }, sBtn('Créer', true)), sRow('Ta clé', sField('••••••••••••••••••', true)))),
  ];
}
function screenKey() {
  const p = profile(), f = state.form, msg = el('div', { class: 'msg' });
  const input = el('input', { type: 'password', placeholder: 'Colle ta clé API ici', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': 'Clé API Roblox' });
  if (f.key) input.value = f.key;
  input.addEventListener('input', () => { f.key = input.value; });
  const eye = el('button', { class: 'btn ghost', type: 'button', onclick: () => { input.type = input.type === 'password' ? 'text' : 'password'; eye.textContent = input.type === 'password' ? 'Afficher' : 'Masquer'; } }, 'Afficher');
  const save = () => {
    const k = input.value.trim();
    if (k.length < 20) { msg.className = 'msg err'; msg.textContent = 'Cette clé est trop courte : colle la clé entière.'; return; }
    p.key = k; state.form = {}; saveDb(); for (const g of p.games) { const d = CACHE[g.universeId]; if (d) d.auth = null; }
    if (state.wizard || !p.games.length) go('add'); else { back(); warmGames(); }
  };
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') save(); });
  return [
    el('h2', {}, p.key ? 'Changer la clé API' : 'Ta clé API Roblox'),
    el('p', { class: 'lead' }, 'L’application lit tes chiffres chez Roblox avec une clé que tu crées toi-même, en lecture seule. Elle reste sur cet appareil et n’est envoyée qu’à Roblox.'),
    el('div', { class: 'list' },
      el('section', { class: 'card' }, el('header', {}, el('h3', {}, 'Ta clé')),
        el('div', { class: 'field' }, input, eye), el('div', { class: 'field' }, el('button', { class: 'btn', type: 'button', onclick: save }, 'Enregistrer la clé'),
          el('button', { class: 'btn ghost', type: 'button', onclick: () => openLink(KEYS_URL) }, 'Ouvrir la page des clés API')), msg, el('p', { class: 'note' }, 'Pas encore de clé ? Suis les cinq étapes ci-dessous (2 minutes).')),
      ...keyGuide(!!p.live)),
    el('p', { class: 'note' }, 'Schémas simplifiés : la vraie page de Roblox contient les mêmes boutons, avec plus de détails autour.'),
    state.wizard ? (db.profiles.length > 1 ? el('p', { class: 'note' }, dangerBtn('Annuler ce nouveau compte', () => deleteProfile(p.id))) : null) : el('p', { class: 'note' }, backBtn('← Retour', 'settings')),
  ];
}

// ---------- Ajouter ou retirer un jeu ----------

const LIVE_SCRIPT = `-- MesStatsLive : publie l'état de ce serveur dans MemoryStore toutes les 20 secondes.
local MemoryStoreService = game:GetService("MemoryStoreService")
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")

if RunService:IsStudio() then return end -- rien en test Studio

local map = MemoryStoreService:GetSortedMap("MesStatsLive")
local INTERVAL, TTL = 20, 90
local key = game.JobId
local started = os.time()
local joins, leaves = {}, {}   -- heures des arrivées et départs (dernière minute)
local frames, elapsed = 0, 0

Players.PlayerAdded:Connect(function() table.insert(joins, os.clock()) end)
Players.PlayerRemoving:Connect(function() table.insert(leaves, os.clock()) end)
RunService.Heartbeat:Connect(function(dt) frames += 1; elapsed += dt end)

local function lastMinute(list)
	local now, kept = os.clock(), {}
	for _, t in list do if now - t <= 60 then table.insert(kept, t) end end
	return kept
end

local function publish()
	joins, leaves = lastMinute(joins), lastMinute(leaves)
	local fps = if elapsed > 0 then frames / elapsed else 60
	frames, elapsed = 0, 0
	local value = {
		t = os.time(), players = #Players:GetPlayers(), max = Players.MaxPlayers,
		fps = math.floor(fps * 10) / 10, joins = #joins, leaves = #leaves,
		up = os.time() - started, place = game.PlaceId, ver = game.PlaceVersion,
	}
	pcall(function() map:SetAsync(key, value, TTL) end)
end

task.spawn(function()
	while true do publish(); task.wait(INTERVAL) end
end)
game:BindToClose(function() pcall(function() map:RemoveAsync(key) end) end)`;
const LIVE_PROMPT = `Ajoute au jeu un script serveur nommé « MesStatsLive » dans ServerScriptService, sans toucher au reste du code.
Il publie l'état de chaque serveur dans MemoryStore toutes les 20 secondes, pour mon tableau de bord personnel.
Reprends exactement ce comportement (tu peux le réécrire en TypeScript si le projet est en roblox-ts) :
- sorted map MemoryStore « MesStatsLive », une entrée par serveur, clé = game.JobId, durée de vie 90 secondes ;
- valeur : t, players, max, fps, joins, leaves (arrivées et départs sur la dernière minute), up, place, ver ;
- aucune requête HTTP, aucun pseudo ni identifiant de joueur, rien en Studio ;
- l'entrée est supprimée à la fermeture du serveur.

Script de référence :

${LIVE_SCRIPT}

Quand c'est fait, publie le jeu et dis-moi si le script tourne sans erreur dans une vraie partie.`;

function screenAdd() {
  const p = profile(), f = state.form, msg = el('div', { class: 'msg' }), found = el('div', { class: 'found' });
  const input = el('input', { type: 'text', placeholder: 'Lien du jeu, du groupe, ou numéro', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': 'Lien du jeu' });
  if (f.link) input.value = f.link;
  input.addEventListener('input', () => { f.link = input.value; });
  const addGame = async (g, line, btn) => {
    if (!p.games.some((x) => x.universeId === g.universeId)) { p.games.push(g); saveDb(); }
    btn.disabled = true; btn.textContent = 'Vérification…';
    const t = p.key ? await testGame(p.key, g.universeId) : { ok: false, status: -1 };
    f.results = f.results || {}; f.results[g.universeId] = t;
    refreshHome(); if (t.ok) refreshGame(g.universeId);
    render();
  };
  const verdict = (t) => (!t ? null : t.ok ? el('div', { class: 'msg ok' }, '✓ Roblox répond : la clé lit bien les chiffres de ce jeu.')
    : el('div', { class: 'msg err' }, t.status === 401 ? '✕ Roblox refuse la clé (401). Elle est mal copiée, supprimée ou expirée.'
      : t.status === 403 ? '✕ La clé n’a pas accès à ce jeu (403). Vérifie le système « universe-analytics » en « read », et que ton compte Roblox a le droit de voir les statistiques de ce jeu.'
        : t.status === -1 ? 'Ajoute d’abord ta clé API.' : `✕ Roblox n’a pas répondu comme prévu : ${t.message}`,
    ' ', el('button', { class: 'btn ghost small', type: 'button', onclick: () => go('key') }, t.status === -1 ? 'Ajouter ma clé' : 'Revoir la clé')));
  const search = async () => {
    const text = input.value.trim(); if (!text) return;
    msg.className = 'msg'; msg.textContent = 'Recherche…'; found.textContent = '';
    try { f.found = await findGames(text); f.link = ''; render(); }
    catch (e) { msg.className = 'msg err'; msg.textContent = String(e.message || e); }
  };
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') search(); });
  for (const g of f.found || []) {
    const have = p.games.some((x) => x.universeId === g.universeId);
    const btn = el('button', { class: 'btn small', type: 'button' }, 'Ajouter');
    const line = el('div', { class: 'grow' }, gameIcon(g, 40), el('span', { class: 'gn' }, g.name), have ? el('span', { class: 'badge ok' }, '✓ ajouté') : btn);
    btn.addEventListener('click', () => addGame(g, line, btn));
    found.append(line);
  }
  const mine = p.games.map((g) => {
    const rm = el('button', { class: 'btn ghost small', type: 'button' }, 'Retirer');
    rm.addEventListener('click', () => {
      if (rm.dataset.sure) { p.games = p.games.filter((x) => x.universeId !== g.universeId); delete CACHE[g.universeId]; invoke('file_delete', { name: 'jeu-' + g.universeId }).catch(() => {}); saveDb(); render(); }
      else { rm.dataset.sure = '1'; rm.textContent = 'Confirmer'; rm.classList.add('danger'); setTimeout(() => { delete rm.dataset.sure; rm.textContent = 'Retirer'; rm.classList.remove('danger'); }, 4000); }
    });
    return el('div', { class: 'gitem' }, el('div', { class: 'grow' }, gameIcon(g, 40), el('span', { class: 'gn' }, g.name), rm), verdict((f.results || {})[g.universeId]));
  });
  return [
    el('h2', {}, state.wizard ? 'Ajoute ton premier jeu' : 'Mes jeux'),
    el('div', { class: 'list' },
      el('section', { class: 'card' }, el('header', {}, el('h3', {}, 'Ajouter un jeu')),
        el('p', { class: 'note' }, 'Colle le lien de ton jeu (roblox.com/games/…), le lien de son tableau de bord sur le Creator Hub, ou le lien de ton groupe pour choisir parmi ses jeux.'),
        el('div', { class: 'field' }, input, el('button', { class: 'btn', type: 'button', onclick: search }, 'Chercher')), msg, found,
        shot(sTitle('', 'Où trouver le lien ?'), sRow('Sur la page du jeu', sField('roblox.com/games/1234…/Mon-jeu', true)), sRow('Ou sur le Creator Hub', sField('…/experiences/5678…/overview')))),
      mine.length ? el('section', { class: 'card' }, el('header', {}, el('h3', {}, 'Jeux suivis', el('span', { class: 'sub' }, `${mine.length} jeu(x)`))), mine) : null),
    el('p', { class: 'note' }, p.games.length ? el('button', { class: 'btn', type: 'button', onclick: () => { state.form = {}; enter(); } }, state.wizard ? 'Terminer' : '← Mes jeux') : null,
      state.wizard ? [' ', el('button', { class: 'btn ghost', type: 'button', onclick: () => go('key') }, '← Revoir la clé')] : null),
  ];
}

// ---------- Personnalisation ----------
const TAB_NAMES = { direct: 'Direct', activite: 'Activité', ventes: 'Ventes', joueurs: 'Joueurs', acquisition: 'Arrivées' };
const plain = (t) => String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
function collectBlocks() { // parcourt les cinq écrans pour connaître tout ce qui peut être caché
  if (!state.data) return;
  const keep = curTab;
  for (const t of Object.keys(SCREENS)) { curTab = t; BLOCKS[t] = {}; try { SCREENS[t](); } catch { /* écran sans données */ } }
  curTab = keep; clearObservers();
  saveBlocks();
}
const allBlocks = () => Object.keys(TAB_NAMES).flatMap((t) => Object.keys(BLOCKS[t] || {}).map((title) => ({ tab: t, title, key: t + '/' + title })));
// « Demande rapide » : comprend des phrases simples, sans IA. Renvoie ce qui a été fait.
const WORDS = { fps: ['fps', 'images', 'fluidite'], crash: ['crash', 'crashs', 'plantage', 'plantages'], revenu: ['revenu', 'revenus', 'robux', 'argent', 'ventes', 'vente'], retention: ['retention', 'retour', 'reviennent', 'retours'],
  session: ['session', 'sessions', 'duree', 'temps de jeu'], pays: ['pays', 'country'], appareil: ['appareil', 'appareils', 'plateforme', 'plateformes', 'mobile', 'pc'], serveur: ['serveur', 'serveurs'], visite: ['visite', 'visites'], source: ['source', 'sources', 'pub', 'pubs', 'publicite'] };
function quickRequest(text) {
  const q = ' ' + plain(text) + ' '; if (!q.trim()) return { ok: false, msg: 'Écris une demande.' };
  const before = JSON.stringify(cfg), done = [];
  if (/ (reinitialise|remets tout|tout afficher|affiche tout|montre tout|par defaut) /.test(q)) { cfg.hidden = {}; done.push('tout est de nouveau affiché'); }
  if (/ (marron|brun) /.test(q)) { cfg.theme = 'marron'; done.push('thème marron'); }
  else if (/ (noir|sombre) /.test(q) && / (theme|fond|couleur) /.test(q)) { cfg.theme = 'noir'; done.push('thème noir'); }
  const days = q.match(/ (7|30|90) ?(j|jours) /); if (days) { cfg.range = +days[1]; state.range = cfg.range; done.push(`période de ${days[1]} jours`); }
  const hide = / (cache|caches|cacher|masque|masquer|enleve|enlever|retire|retirer|supprime|supprimer|vire|plus de|pas de|ne veux pas|ne veux plus|veux pas|veux plus) /.test(q);
  const show = / (affiche|afficher|montre|montrer|remets|remettre|ajoute|ajouter|veux voir|revoir) /.test(q);
  if ((hide || show) && !done.includes('tout est de nouveau affiché')) {
    const expand = (w) => { for (const list of Object.values(WORDS)) if (list.includes(w)) return list; return [w]; };
    const scored = allBlocks().map((b) => {
      const words = plain(b.title).split(' ').filter((w) => w.length >= 3);
      const hit = words.filter((w) => expand(w).some((x) => q.includes(' ' + x + ' ') || q.includes(' ' + x + 's '))).length;
      return { ...b, score: words.length ? hit / words.length : 0, hit };
    }).filter((b) => b.hit > 0);
    const tabHit = Object.keys(TAB_NAMES).find((t) => q.includes(' onglet ' + plain(TAB_NAMES[t]) + ' ') || q.includes(' ecran ' + plain(TAB_NAMES[t]) + ' '));
    let targets = tabHit ? allBlocks().filter((b) => b.tab === tabHit) : scored.filter((b) => b.score >= Math.max(...scored.map((x) => x.score)) - 1e-9);
    for (const b of targets) { if (hide && !show) cfg.hidden[b.key] = 1; else delete cfg.hidden[b.key]; }
    if (targets.length) done.push(`${hide && !show ? 'caché' : 'affiché'} : ${targets.map((b) => `${b.title} (${TAB_NAMES[b.tab]})`).join(', ')}`);
  }
  if (!done.length) return { ok: false, msg: 'Je n’ai pas compris. Exemples : « cache les FPS », « affiche les revenus », « fond noir », « période 7 jours ».' };
  saveCfg(); applyTheme();
  return { ok: true, msg: done.join(' · ') + '.', undo: before };
}
const segOf = (value, options, onPick) => el('div', { class: 'seg' }, options.map(([v, label]) => el('button', { class: value === v ? 'on' : '', type: 'button', onclick: () => onPick(v) }, label)));
function personalize() {
  collectBlocks();
  const set = (k, v) => { cfg[k] = v; if (k === 'range') state.range = v; saveCfg(); applyTheme(); render(); };
  const row = (label, control) => el('div', { class: 'optrow' }, el('span', {}, label), control);
  const ask = el('input', { type: 'text', placeholder: 'Ex. : cache les FPS', 'aria-label': 'Demande rapide', enterkeyhint: 'send' }), askMsg = el('div', { class: 'msg' });
  const run = () => {
    const r = quickRequest(ask.value); askMsg.className = 'msg ' + (r.ok ? 'ok' : 'err'); askMsg.textContent = r.msg;
    if (r.ok) { state.askNote = { msg: r.msg, undo: r.undo }; ask.value = ''; render(); }
  };
  ask.addEventListener('keydown', (e) => { if (e.key === 'Enter') run(); });
  const note = state.askNote; state.askNote = null;
  if (note) { askMsg.className = 'msg ok'; askMsg.append(note.msg + ' ', el('button', { class: 'btn ghost small', type: 'button', onclick: () => { Object.assign(cfg, JSON.parse(note.undo)); state.range = cfg.range; saveCfg(); applyTheme(); render(); } }, 'Annuler')); }
  const groups = Object.keys(TAB_NAMES).filter((t) => Object.keys(BLOCKS[t] || {}).length).map((t) => {
    const titles = Object.keys(BLOCKS[t]), off = titles.filter((x) => cfg.hidden[t + '/' + x]).length;
    return el('details', { class: 'grp' }, el('summary', {}, TAB_NAMES[t], el('span', { class: 'sub' }, off ? `${titles.length - off} sur ${titles.length} affichés` : 'tout affiché')),
      titles.map((title) => { const key = t + '/' + title;
        const box = el('input', { type: 'checkbox' }); box.checked = !cfg.hidden[key];
        box.addEventListener('change', () => { if (box.checked) delete cfg.hidden[key]; else cfg.hidden[key] = 1; saveCfg(); });
        return el('label', { class: 'chk' }, box, el('span', {}, title)); }));
  });
  const nHidden = Object.keys(cfg.hidden).length;
  return [
    el('section', { class: 'card' }, el('header', {}, el('h3', {}, 'Apparence et confort')),
      row('Couleur du fond', segOf(cfg.theme, [['marron', 'Marron'], ['noir', 'Noir']], (v) => set('theme', v))),
      row('À l’ouverture', segOf(cfg.start, [['home', 'Mes jeux'], ['last', 'Dernier jeu']], (v) => set('start', v))),
      row('Premier onglet', el('select', { class: 'sel', 'aria-label': 'Premier onglet', onchange: (e) => set('tab', e.target.value) }, Object.entries(TAB_NAMES).map(([v, l]) => { const o = el('option', { value: v }, l); if (v === cfg.tab) o.selected = true; return o; }))),
      row('Période des courbes', segOf(cfg.range, [[7, '7 j'], [30, '30 j'], [90, '90 j']], (v) => set('range', v))),
      row('Actualisation', segOf(cfg.refresh, [[60, '1 min'], [120, '2 min'], [300, '5 min']], (v) => set('refresh', v))),
      el('p', { class: 'note' }, '')),
    el('section', { class: 'card' }, el('header', {}, el('h3', {}, 'Demande rapide', el('span', { class: 'sub' }, 'Comprend des phrases simples. Ce n’est pas une IA.'))),
      el('div', { class: 'field' }, ask, el('button', { class: 'btn', type: 'button', onclick: run }, 'Appliquer')), askMsg, el('p', { class: 'note' }, '')),
    el('section', { class: 'card' }, el('header', {}, el('h3', {}, 'Ce qui est affiché', el('span', { class: 'sub' }, nHidden ? `${nHidden} élément(s) caché(s)` : 'Décoche ce que tu ne veux pas voir'))),
      groups.length ? groups : el('p', { class: 'note' }, 'Ouvre un jeu une première fois : la liste apparaîtra ici.'),
      nHidden ? el('button', { class: 'btn ghost', type: 'button', onclick: () => { cfg.hidden = {}; saveCfg(); render(); } }, 'Tout réafficher') : null, el('p', { class: 'note' }, '')),
  ];
}

// ---------- Réglages ----------
const cmpVersion = (a, b) => { const x = String(a).replace(/^v/, '').split('.').map(Number), y = String(b).replace(/^v/, '').split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); return 0; };
// Regarde la dernière version publiée sur GitHub. Renvoie null si on est à jour.
async function checkUpdate() {
  const r = await net('GET', `https://api.github.com/repos/${REPO}/releases/latest`, { tries: 1 });
  if (!r.ok) throw new Error('GitHub ne répond pas (HTTP ' + r.status + ').');
  const latest = String(r.json.tag_name || '').replace(/^v/, '');
  if (!latest || cmpVersion(latest, APP.version) <= 0) return null;
  const ext = APP.platform === 'android' ? '.apk' : APP.platform === 'windows' ? '.exe' : '';
  const asset = ext ? (r.json.assets || []).find((a) => String(a.name).toLowerCase().endsWith(ext)) : null;
  return { version: latest, url: (asset && asset.browser_download_url) || r.json.html_url || `https://github.com/${REPO}/releases/latest`, notes: String(r.json.body || '').split('\n')[0].slice(0, 160) };
}
const updateLine = (u) => [`Mise à jour disponible : version ${u.version}. `, el('button', { class: 'btn small', type: 'button', onclick: () => openLink(u.url) }, 'Télécharger la mise à jour')];
function screenSettings() {
  const p = profile(), d = state.data, upMsg = el('div', { class: 'msg' });
  const check = async () => {
    upMsg.className = 'msg'; upMsg.textContent = 'Recherche…';
    try { const u = await checkUpdate(); state.update = u; upMsg.textContent = ''; if (u) upMsg.append(...updateLine(u)); else { upMsg.className = 'msg ok'; upMsg.textContent = `Vous êtes à jour (version ${APP.version}).`; } }
    catch (e) { upMsg.className = 'msg err'; upMsg.textContent = 'Impossible de vérifier. Es-tu connecté à Internet ?'; }
  };
  const name = el('input', { type: 'text', maxlength: '30', 'aria-label': 'Ton nom' }); name.value = p.name;
  name.addEventListener('change', () => { const v = name.value.trim(); if (v) { p.name = v; saveDb(); } else name.value = p.name; });
  const liveBox = el('input', { type: 'checkbox' }); liveBox.checked = !!p.live;
  liveBox.addEventListener('change', () => { p.live = liveBox.checked; state.live = null; saveDb(); if (p.live) pollLive(); });
  const copyMsg = el('span', { class: 'msg' });
  const others = db.profiles.filter((x) => x.id !== p.id);
  const errs = (d && d.errors) || [];
  return [el('h2', {}, 'Réglages'), el('div', { class: 'list' },
    el('section', { class: 'card' }, el('header', {}, el('h3', {}, 'Mon compte', el('span', { class: 'sub' }, 'Gardé sur cet appareil'))),
      el('div', { class: 'optrow' }, el('span', {}, 'Nom'), name),
      el('div', { class: 'optrow' }, el('span', {}, 'Clé API'), el('span', { class: 'keydots' }, p.key ? '••••••••' + p.key.slice(-4) : 'aucune'), el('button', { class: 'btn ghost small', type: 'button', onclick: () => { state.form = {}; go('key'); } }, p.key ? 'Changer' : 'Ajouter')),
      el('div', { class: 'optrow' }, el('span', {}, 'Jeux suivis'), el('span', {}, String(p.games.length)), el('button', { class: 'btn ghost small', type: 'button', onclick: () => { state.form = {}; go('add'); } }, 'Gérer')),
      el('div', { class: 'optrow' }, el('span', {}, 'Autre appareil'), el('button', { class: 'btn ghost small', type: 'button', onclick: () => { state.form = {}; go('transfer'); } }, 'Transférer ce compte')),
      el('p', { class: 'note' }, '')),
    el('section', { class: 'card' }, el('header', {}, el('h3', {}, 'Comptes sur cet appareil', el('span', { class: 'sub' }, `${db.profiles.length} compte(s)`))),
      others.map((x) => el('div', { class: 'optrow' }, el('span', {}, x.name), el('button', { class: 'btn ghost small', type: 'button', onclick: () => switchProfile(x.id) }, 'Utiliser ce compte'))),
      el('div', { class: 'field' }, el('button', { class: 'btn ghost', type: 'button', onclick: () => { state.form = {}; go('welcome'); } }, '+ Nouveau compte'), el('button', { class: 'btn ghost', type: 'button', onclick: () => { state.form = {}; go('import'); } }, 'Importer avec un code')),
      el('p', { class: 'note' }, '')),
    ...personalize(),
    el('section', { class: 'card' }, el('header', {}, el('h3', {}, 'Direct à 20 secondes', el('span', { class: 'sub' }, 'Facultatif'))),
      el('p', { class: 'note' }, 'Sans rien installer, Roblox donne les chiffres à la minute près, avec quelques minutes de retard. Pour un vrai direct, ajoute le petit script ci-dessous à ton jeu : donne ce texte à ton IA.'),
      el('textarea', { class: 'code', readonly: '', rows: '7', 'aria-label': 'Texte à donner à ton IA' }, LIVE_PROMPT),
      el('p', { class: 'note' }, el('button', { class: 'btn small', type: 'button', onclick: () => copyText(LIVE_PROMPT, copyMsg) }, 'Copier le texte'), ' ', el('button', { class: 'btn ghost small', type: 'button', onclick: () => copyText(LIVE_SCRIPT, copyMsg) }, 'Copier le script seul'), ' ', copyMsg),
      el('p', { class: 'note' }, 'Ta clé API doit aussi autoriser le système ', el('code', {}, 'memory-stores'), ' en lecture (« sorted maps »).'),
      el('label', { class: 'chk' }, liveBox, el('span', {}, 'Le script est installé : activer le direct')), el('p', { class: 'note' }, '')),
    el('section', { class: 'card' }, el('header', {}, el('h3', {}, 'Mise à jour', el('span', { class: 'sub' }, `Version installée : ${APP.version}`))), el('button', { class: 'btn ghost', type: 'button', onclick: check }, 'Rechercher une mise à jour'), upMsg, el('p', { class: 'note' }, '')),
    d ? el('section', { class: 'card' }, el('header', {}, el('h3', {}, `Dernier relevé · ${d.name}`, el('span', { class: 'sub' }, d.generatedAt ? `${fDayHour(d.generatedAt)} · ${ago(d.generatedAt)}` : 'en cours'))),
      errs.length ? el('div', {}, el('p', { class: 'note' }, `${errs.length} chiffre(s) que Roblox n'a pas donné :`), el('div', { class: 'scroll' }, el('table', {}, errs.map((e) => el('tr', {}, el('td', {}, e.metric), el('td', { style: 'text-align:left' }, e.message))))))
        : el('p', { class: 'note' }, 'Tous les chiffres demandés ont été reçus.')) : null,
    el('section', { class: 'card' }, el('header', {}, el('h3', {}, 'Supprimer ce compte')),
      el('p', { class: 'note' }, 'Retire ce compte, sa clé et ses jeux de cet appareil. Rien n’est supprimé chez Roblox.'), dangerBtn('Supprimer ce compte de cet appareil', () => deleteProfile(p.id)), el('p', { class: 'note' }, '')))];
}
// Bouton en deux temps pour les actions qu'on ne peut pas annuler.
function dangerBtn(label, action) {
  const b = el('button', { class: 'btn ghost', type: 'button' }, label);
  b.addEventListener('click', () => {
    if (b.dataset.sure) action();
    else { b.dataset.sure = '1'; b.textContent = 'Confirmer : c’est définitif'; b.classList.add('danger'); setTimeout(() => { delete b.dataset.sure; b.textContent = label; b.classList.remove('danger'); }, 5000); }
  });
  return b;
}
function switchProfile(id) { const p = db.profiles.find((x) => x.id === id); if (!p) return; useProfile(p); saveDb(); state.form = {}; enter(); }
function deleteProfile(id) {
  const p = db.profiles.find((x) => x.id === id); if (!p) return;
  db.profiles = db.profiles.filter((x) => x.id !== id);
  const stillUsed = new Set(db.profiles.flatMap((x) => x.games.map((g) => g.universeId)));
  for (const g of p.games) if (!stillUsed.has(g.universeId)) { delete CACHE[g.universeId]; invoke('file_delete', { name: 'jeu-' + g.universeId }).catch(() => {}); }
  useProfile(db.profiles[0] || null); saveDb(); state.form = {}; enter();
}

// ---------- Transférer un compte vers un autre appareil ----------
function screenTransfer() {
  const p = profile(), f = state.form, msg = el('div', { class: 'msg' });
  if (!hasCrypto()) return [el('h2', {}, 'Transférer ce compte'), el('p', { class: 'lead' }, 'Le chiffrement n’est pas disponible sur cet appareil : le transfert ne peut pas se faire ici.'), el('p', { class: 'note' }, backBtn('← Retour', 'settings'))];
  const pin = el('input', { type: 'password', placeholder: 'Code secret (4 caractères ou plus)', autocomplete: 'off', 'aria-label': 'Code secret' });
  const out = el('textarea', { class: 'code', readonly: '', rows: '6', 'aria-label': 'Code de transfert' }, f.code || '');
  const make = async () => {
    if (pin.value.length < 4) { msg.className = 'msg err'; msg.textContent = 'Choisis un code secret d’au moins 4 caractères.'; return; }
    msg.className = 'msg'; msg.textContent = 'Préparation…';
    try { f.code = await exportCode(p, pin.value); render(); } catch { msg.className = 'msg err'; msg.textContent = 'Le code n’a pas pu être créé.'; }
  };
  return [el('h2', {}, 'Transférer ce compte'),
    el('p', { class: 'lead' }, 'Pour retrouver ce compte (nom, clé, jeux, réglages) sur ton téléphone ou ton PC : crée un code ici, envoie-le-toi, puis colle-le dans l’application sur l’autre appareil.'),
    el('div', { class: 'list' },
      el('section', { class: 'card step' }, el('header', {}, el('h3', {}, el('span', { class: 'n' }, '1'), 'Choisis un code secret')),
        el('p', { class: 'note' }, 'Il protège le transfert. Tu le retaperas sur l’autre appareil ; ne l’envoie pas avec le code.'),
        el('div', { class: 'field' }, pin, el('button', { class: 'btn', type: 'button', onclick: make }, 'Créer le code')), msg),
      f.code ? el('section', { class: 'card step' }, el('header', {}, el('h3', {}, el('span', { class: 'n' }, '2'), 'Copie le code de transfert')),
        out, el('p', { class: 'note' }, el('button', { class: 'btn', type: 'button', onclick: () => copyText(f.code, msg) }, 'Copier le code'))) : null,
      f.code ? el('section', { class: 'card step' }, el('header', {}, el('h3', {}, el('span', { class: 'n' }, '3'), 'Sur l’autre appareil')),
        el('p', { class: 'note' }, 'Ouvre Mes Stats → « J’ai déjà un compte » (ou Réglages → « Importer avec un code »), colle le code et tape ton code secret.')) : null),
    el('p', { class: 'note' }, 'Les deux appareils lisent ensuite les mêmes chiffres chez Roblox. Les réglages changés plus tard sur l’un ne se recopient pas tout seuls sur l’autre : refais un transfert si besoin.'),
    el('p', { class: 'note' }, backBtn('← Retour', 'settings'))];
}
function screenImport() {
  const f = state.form, msg = el('div', { class: 'msg' });
  if (!hasCrypto()) return [el('h2', {}, 'Importer un compte'), el('p', { class: 'lead' }, 'Le chiffrement n’est pas disponible sur cet appareil : l’import ne peut pas se faire ici.'), el('p', { class: 'note' }, backBtn('← Retour', db.profiles.length ? 'settings' : 'welcome'))];
  const code = el('textarea', { class: 'code', rows: '6', placeholder: 'Colle ici le code de transfert (il commence par MS1.)', 'aria-label': 'Code de transfert' }, f.code || '');
  code.addEventListener('input', () => { f.code = code.value; });
  const pin = el('input', { type: 'password', placeholder: 'Code secret', autocomplete: 'off', 'aria-label': 'Code secret' });
  const run = async () => {
    msg.className = 'msg'; msg.textContent = 'Vérification…';
    try { const p = await importCode(code.value, pin.value); db.profiles.push(p); useProfile(p); saveDb(); state.form = {}; state.wizard = false; enter(); }
    catch (e) { msg.className = 'msg err'; msg.textContent = String(e.message || e); }
  };
  return [el('h2', {}, 'Importer un compte'),
    el('p', { class: 'lead' }, 'Sur l’appareil où ton compte existe déjà : Réglages → « Transférer ce compte ». Colle ensuite ici le code obtenu.'),
    el('div', { class: 'list' }, el('section', { class: 'card' }, code, el('div', { class: 'field' }, pin, el('button', { class: 'btn', type: 'button', onclick: run }, 'Importer')), msg)),
    el('p', { class: 'note' }, backBtn('← Retour', db.profiles.length ? 'settings' : 'welcome'))];
}

// ---------- Premier lancement : créer son compte ----------
function screenWelcome() {
  const f = state.form, msg = el('div', { class: 'msg' }), first = !db.profiles.length;
  const name = el('input', { type: 'text', maxlength: '30', placeholder: 'Ton nom ou ton pseudo', autocomplete: 'off', 'aria-label': 'Ton nom' });
  if (f.name) name.value = f.name;
  name.addEventListener('input', () => { f.name = name.value; });
  const next = () => {
    const v = name.value.trim();
    if (!v) { msg.className = 'msg err'; msg.textContent = 'Écris un nom pour continuer.'; return; }
    const p = { id: newId(), name: v, key: '', games: [], cfg: { ...CFG_DEFAULT, hidden: {}, theme: cfg.theme }, live: false };
    db.profiles.push(p); useProfile(p); saveDb(); state.form = {}; state.wizard = true; go('key');
  };
  name.addEventListener('keydown', (e) => { if (e.key === 'Enter') next(); });
  return [el('div', { class: 'welcome' },
    el('img', { src: 'icon.svg', alt: '', width: '76', height: '76' }),
    el('h1', {}, first ? 'Bienvenue dans Mes Stats' : 'Nouveau compte'),
    el('p', { class: 'lead' }, 'Les statistiques de tes jeux Roblox, sur ton PC et ton téléphone. Chaque compte a sa propre clé et ses propres jeux.'),
    el('div', { class: 'wsteps' }, el('span', {}, el('b', {}, '1'), 'Ton nom'), el('span', {}, el('b', {}, '2'), 'Ta clé API'), el('span', {}, el('b', {}, '3'), 'Tes jeux')),
    el('div', { class: 'field' }, name, el('button', { class: 'btn', type: 'button', onclick: next }, 'Continuer')), msg,
    el('p', { class: 'note' }, el('button', { class: 'btn ghost', type: 'button', onclick: () => { state.form = {}; go('import'); } }, 'J’ai déjà un compte sur un autre appareil')),
    first ? null : el('p', { class: 'note' }, backBtn('← Retour', 'settings')),
    el('p', { class: 'ver' }, `version ${APP.version || '?'} · ${APP.platform || '?'} · ${state.online ? 'Roblox joignable' : 'Roblox injoignable'}`))];
}

// ---------- Navigation et rendu ----------
const WIZARD_VIEWS = ['splash', 'welcome', 'import', 'nobridge'];
const VIEWS = { home: screenHome, settings: screenSettings, add: screenAdd, key: screenKey, transfer: screenTransfer, import: screenImport, welcome: screenWelcome };
// Chaque écran ouvert ajoute une étape à l'historique : le bouton Retour du téléphone remonte d'un écran.
let depth = 0, skipPop = 0;
const ROOT_VIEWS = ['home', 'welcome', 'splash', 'nobridge'];
function show(v) { state.view = v; if (ROOT_VIEWS.includes(v)) { state.data = null; state.id = ''; } window.scrollTo(0, 0); render(); }
function go(v) {
  if (ROOT_VIEWS.includes(v) || (state.wizard && !db.profiles.some((p) => p.key && p.games.length))) { if (depth > 0) { skipPop++; const n = depth; depth = 0; history.go(-n); } }
  else { depth++; history.pushState({ depth }, ''); }
  show(v);
}
function parentView() {
  const v = state.view;
  if (v === 'game') return 'home';
  if (v === 'settings') return state.data && state.id && profile() && profile().games.some((g) => g.universeId === state.id) ? 'game' : 'home';
  if (v === 'key' || v === 'add') return state.wizard ? v : 'settings';
  if (v === 'transfer') return 'settings';
  if (v === 'import' || v === 'welcome') return db.profiles.length && profile() && profile().key ? 'settings' : 'welcome';
  return 'home';
}
function up() {
  const to = parentView();
  if (to === state.view) { if (depth > 0) { skipPop++; const n = depth; depth = 0; history.go(-n); } return; } // déjà tout en haut : on vide l'historique
  if (to === 'game') { state.view = 'game'; render(); } else show(to);
}
// Bouton « ← Retour » de l'interface : même chemin que le bouton Retour du téléphone.
function back() { if (depth > 0) history.back(); else up(); }
window.addEventListener('popstate', () => {
  if (skipPop > 0) { skipPop--; return; }
  if (depth > 0) depth--;
  up();
});
function clearObservers() { observers.forEach((o) => o.disconnect()); observers = []; hideTip(); }
function softRender() { const y = window.scrollY; render(); window.scrollTo(0, y); }
function gameParts() {
  const d = state.data, parts = [];
  if (d.auth) {
    parts.push(el('section', { class: 'card alert' }, el('header', {}, el('h3', {}, 'Roblox refuse la clé pour ce jeu')),
      el('p', { class: 'note' }, d.auth === 401 ? 'La clé est mal copiée, supprimée ou expirée (Roblox désactive une clé restée 60 jours sans servir).' : 'La clé existe, mais elle n’a pas le droit de lire les statistiques de ce jeu : il lui faut le système « universe-analytics » en « read », et ton compte Roblox doit avoir accès aux statistiques du jeu.'),
      el('div', { class: 'field' }, el('button', { class: 'btn', type: 'button', onclick: () => { state.form = {}; go('key'); } }, 'Revoir la clé et le guide'), el('button', { class: 'btn ghost', type: 'button', onclick: () => refreshGame(state.id, true) }, 'Réessayer'))));
  } else if (state.loading && !d.generatedAt) {
    parts.push(el('div', { class: 'loadbar' }, el('div', { class: 'bar' }, el('span', { style: `width:${Math.round((state.loading.done / state.loading.total) * 100)}%` })), el('span', {}, `Chargement des chiffres… ${state.loading.done} sur ${state.loading.total}`)));
  }
  curTab = state.tab; BLOCKS[curTab] = {};
  parts.push(...SCREENS[state.tab]().flat().filter(Boolean)); saveBlocks();
  return parts;
}
function paintFresh() {
  const d = state.data; if (!d) return;
  if (state.loading) { freshBtn.textContent = `↻ ${state.loading.done}/${state.loading.total}`; freshBtn.classList.remove('late'); return; }
  const t = d.generatedAt; freshBtn.textContent = t ? '↻ ' + ago(t) : '↻ …'; freshBtn.classList.toggle('late', !!t && Date.now() - t > 15 * 60e3);
}
function render() {
  clearObservers(); view.textContent = '';
  const v = state.view, inGame = v === 'game' && !!state.data, bare = WIZARD_VIEWS.includes(v) || (state.wizard && (v === 'key' || v === 'add'));
  tabsEl.hidden = !inGame; gameSel.hidden = !inGame; freshBtn.hidden = !inGame; homeBtn.hidden = bare || v === 'home'; gearBtn.hidden = bare;
  document.body.classList.toggle('bare', bare);
  document.documentElement.style.setProperty('--tab', inGame ? TAB_COLOR[state.tab] : C.blue);
  if (v === 'splash' || v === 'nobridge') return;
  if (state.update && v !== 'settings' && !bare) view.append(el('p', { class: 'note' }, ...updateLine(state.update)));
  let parts;
  if (v === 'game') {
    if (!inGame) parts = [el('div', { class: 'splash small' }, el('div', { class: 'bar' }, el('span', { class: 'run' })))];
    else { [...tabsEl.children].forEach((b) => b.classList.toggle('on', b.dataset.tab === state.tab)); paintFresh(); parts = gameParts(); }
  } else parts = (VIEWS[v] || screenHome)();
  view.append(...parts.flat(Infinity).filter(Boolean));
  if (v === 'settings') view.append(el('p', { class: 'note' }, backBtn('← Retour')));
}
// Écran de démarrage : montre chaque étape du chargement.
const STEPS = ['Démarrage', 'Lecture de ton compte', 'Connexion à Roblox', 'Prêt'];
function splash(step, error) {
  clearObservers(); state.view = 'splash'; render();
  view.append(el('div', { class: 'splash' }, el('img', { src: 'icon.svg', alt: '', width: '84', height: '84' }), el('h1', {}, 'Mes Stats'),
    el('div', { class: 'bar' }, el('span', { style: `width:${Math.round(((step + 1) / STEPS.length) * 100)}%` })),
    el('ul', { class: 'steps' }, STEPS.map((s, i) => el('li', { class: i < step ? 'done' : i === step ? (error ? 'fail' : 'now') : '' }, (i < step ? '✓ ' : i === step ? (error ? '✕ ' : '… ') : '· ') + s))),
    el('p', { class: 'ver' }, APP.version ? `version ${APP.version}` : '')));
}
async function openGame(id) {
  const p = profile(); if (!p || !p.games.some((g) => g.universeId === id)) return go('home');
  state.id = id; state.data = null; state.live = null; state.loading = null; state.tab = SCREENS[cfg.tab] ? cfg.tab : 'direct'; state.range = cfg.range;
  gameSel.value = id; p.lastGame = id; saveDb();
  if (state.view !== 'game') { depth++; history.pushState({ depth }, ''); }
  state.view = 'game'; render(); window.scrollTo(0, 0);
  const cached = await loadCache(id);
  if (state.id !== id || state.view !== 'game') return;
  state.data = cached || { universeId: id, name: (p.games.find((g) => g.universeId === id) || {}).name, live: {}, hourly: {}, daily: {}, breakdowns: {}, splits: {}, errors: [] };
  render();
  refreshGame(id); pollLive();
}
// Affiche l'écran qui convient au compte actif : création, clé, jeux, ou accueil.
function enter() {
  const p = profile();
  gameSel.textContent = '';
  if (!p) { state.wizard = false; return go('welcome'); }
  for (const g of p.games) gameSel.append(el('option', { value: g.universeId }, g.name));
  if (!p.key) { state.wizard = true; return go('key'); }
  if (!p.games.length) { state.wizard = true; return go('add'); }
  state.wizard = false; go('home');
  refreshHome(); fillIcons(p.games).then(() => { saveDb(); if (state.view === 'home') softRender(); }); warmGames();
  if (cfg.start === 'last' && p.lastGame && p.games.some((g) => g.universeId === p.lastGame)) openGame(p.lastGame);
}
// Test de lancement automatique (fabrication sur GitHub uniquement) : vérifie que l'interface, le stockage
// et l'accès à Roblox fonctionnent dans la vraie application, puis la ferme. Ne fait rien en usage normal.
// Roblox répond-il ? (n'importe quelle réponse compte ; 6 secondes maximum)
async function pingRoblox() {
  try { const r = await Promise.race([net('GET', 'https://games.roblox.com/v1/games?universeIds=1', { tries: 1 }), wait(6000).then(() => null)]); return !!(r && r.status > 0); }
  catch { return false; }
}
async function selfTest() {
  let on = false; try { on = await invoke('smoke', { report: null }); } catch { return; }
  if (!on) return;
  const report = { view: state.view, version: APP.version, platform: APP.platform, crypto: hasCrypto(), ua: navigator.userAgent };
  try { await invoke('file_save', { name: 'test-lancement', json: '{"ok":1}' }); report.storage = (await invoke('file_load', { name: 'test-lancement' })) === '{"ok":1}'; await invoke('file_delete', { name: 'test-lancement' }); } catch (e) { report.storage = String(e); }
  report.online = state.online;
  try { const r = await net('GET', 'https://games.roblox.com/v1/games?universeIds=1', { tries: 1 }); report.roblox = r.status; } catch (e) { report.roblox = String(e); }
  try { await invoke('net_request', { method: 'GET', url: 'https://example.com/', headers: {}, body: null }); report.blocked = false; } catch { report.blocked = true; }
  invoke('smoke', { report: JSON.stringify(report) }).catch(() => {});
}
async function boot() {
  if (!bridge) {
    state.view = 'nobridge'; render();
    view.append(el('div', { class: 'panel' }, el('h1', {}, 'Mes Stats'), el('p', {}, 'Cette page est l’interface de l’application. Installe Mes Stats pour Windows ou Android pour l’utiliser.'),
      el('a', { class: 'btn', href: `https://github.com/${REPO}/releases/latest` }, 'Télécharger')));
    return;
  }
  const t0 = Date.now(); splash(0);
  try { const info = await invoke('app_info'); APP.version = info.version; APP.platform = info.platform; } catch { /* version inconnue */ }
  splash(1);
  try { const text = await invoke('file_load', { name: 'comptes' }); if (text) { const o = JSON.parse(text); if (o && Array.isArray(o.profiles)) db = { v: 1, active: o.active || null, profiles: o.profiles, blocks: o.blocks || {} }; } }
  catch { splash(1, true); await wait(900); }
  BLOCKS = db.blocks || {}; blocksSaved = JSON.stringify(BLOCKS);
  for (const p of db.profiles) { p.games = Array.isArray(p.games) ? p.games : []; p.key = p.key || ''; }
  useProfile(profile() || db.profiles[0] || null);
  splash(2);
  state.online = await pingRoblox();
  if (!state.online) { splash(2, true); await wait(700); }
  const p = profile();
  if (state.online && p && p.games.length) await Promise.race([refreshHome(), wait(2500)]);
  splash(3);
  await wait(Math.max(250, 900 - (Date.now() - t0))); // laisse le temps de voir que tout est chargé
  enter();
  selfTest();
  checkUpdate().then((u) => { if (u) { state.update = u; if (!WIZARD_VIEWS.includes(state.view)) softRender(); } }).catch(() => {});
}

tabsEl.addEventListener('click', (e) => { const b = e.target.closest('button[data-tab]'); if (!b) return; state.tab = b.dataset.tab; window.scrollTo(0, 0); render(); });
gameSel.addEventListener('change', () => openGame(gameSel.value));
freshBtn.addEventListener('click', () => { if (state.id) { state.loading = { done: 0, total: 1 }; paintFresh(); refreshGame(state.id, true); pollLive(); } });
homeBtn.addEventListener('click', () => { state.wizard = false; state.form = {}; state.live = null; go('home'); refreshHome(); });
gearBtn.addEventListener('click', () => { if (state.view === 'settings') back(); else go('settings'); });
window.addEventListener('scroll', hideTip, { passive: true });
let lastRefresh = Date.now(), lastWarm = Date.now();
setInterval(() => {
  if (document.visibilityState !== 'visible' || !profile() || Date.now() - lastRefresh < cfg.refresh * 1000 - 500) return;
  lastRefresh = Date.now();
  if (state.view === 'game' && state.id) refreshGame(state.id);
  else if (state.view === 'home') { refreshHome(); if (Date.now() - lastWarm > 10 * 60e3) { lastWarm = Date.now(); warmGames(); } }
}, 5e3);
setInterval(pollLive, 20e3);
boot();
