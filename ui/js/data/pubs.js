// Les pubs : les chiffres de chaque annonce (statistiques de Roblox), reliés aux campagnes du gestionnaire de pubs.
//
// Deux sources, avec la même clé :
//   · les statistiques donnent dépense, impressions et clics par campagne et par annonce (droit « universe.analytics:read ») ;
//   · le gestionnaire de pubs donne noms, budgets, états et images (droit « ad.campaign:read »).
// Roblox ne donne pas à une clé les lectures par campagne ou par miniature : l'appli ne les invente pas.
import { net } from '../core/bridge.js';
import { me } from '../core/store.js';
import { DAY, HOUR, MIN, today, dayOf } from '../core/format.js';
import { G, rows, pts, has, last, keep, changed } from './roblox.js';
import { ADS } from './paths.js';

const API = 'https://apis.roblox.com/ads-management/v1';
const num = (micros) => Number(micros || 0) / 1e6;

// ---------- Le gestionnaire de pubs ----------
const slimCampaign = (c) => ({
  id: String(c.id),
  name: c.name || '',
  status: c.status || '',
  live: c.deliveryStatus || '',
  why: c.deliveryStatusReasons || [],
  goal: c.objective || '',
  budget: c.budget ? { type: c.budget.type, usd: num(c.budget.amountMicros) } : null,
  from: Date.parse((c.schedule && c.schedule.startTime) || c.createTime || '') || 0,
  to: Date.parse((c.schedule && c.schedule.endTime) || '') || 0,
  who: (c.targeting && c.targeting.audienceType) || '',
  images: (c.creativeAssetIds || []).map(String),
  edited: c.updateTime || '',
});
const slimAd = (a) => ({
  id: String(a.id),
  image: String(a.creativeAssetId || ''),
  status: a.status || '',
  live: a.deliveryStatus || '',
  issue: ((a.reviewIssues || [])[0] || {}).message || '',
});
async function pages(key, url, field, max = 3) {
  const out = [];
  let token = '';
  for (let i = 0; i < max; i++) {
    const r = await net('GET', url + (token ? `&pageToken=${encodeURIComponent(token)}` : ''), { key, tries: 1 });
    if (!r.ok) return { status: r.status, out };
    out.push(...(r.json[field] || []));
    token = r.json.nextPageToken || '';
    if (!token) break;
  }
  return { status: 200, out };
}
// Les images des miniatures, telles que Roblox les affiche. Renvoie vrai s'il y en a de nouvelles.
async function pictures(g) {
  const a = g.ads,
    have = a.pics || (a.pics = {}),
    known = new Set([...a.list.flatMap((c) => [...c.images, ...(c.ads || []).map((x) => x.image)]), ...homeShots(g).map((x) => x.asset)]),
    due = [...known].filter((id) => /^\d+$/.test(id) && (!have[id] || Date.now() - have[id].at > (have[id].url ? 2 * DAY : 5 * MIN)));
  for (let i = 0; i < due.length; i += 50) {
    const r = await net(
      'GET',
      `https://thumbnails.roblox.com/v1/assets?assetIds=${due.slice(i, i + 50).join(',')}&returnPolicy=PlaceHolder&size=480x270&format=Webp&isCircular=false`,
      { tries: 1 },
    ).catch(() => null);
    if (r && r.ok) for (const x of r.json.data || []) have[String(x.targetId)] = { url: x.imageUrl || '', at: Date.now(), state: x.state || '' };
  }
  for (const id in have) if (!known.has(id) && Date.now() - have[id].at > 7 * DAY) delete have[id];
  return due.length > 0;
}
const busy = new Set();
// Les miniatures de l'accueil arrivent après les campagnes : leurs images sont demandées dès qu'on les connaît, même sans le droit sur les pubs.
export async function loadPics(id) {
  const g = G(id);
  if (!g.ads || busy.has(id)) return;
  busy.add(id);
  const fresh = await pictures(g).catch(() => false);
  busy.delete(id);
  if (!fresh) return;
  keep(id);
  changed(id);
}
export async function loadAds(id, force) {
  const p = me(),
    g = G(id),
    old = g.ads || {};
  if (!p || !p.key || busy.has(id)) return;
  const pause = old.status === 200 ? 5 * MIN : old.status === 401 || old.status === 403 ? 10 * MIN : 2 * MIN;
  if (!force && Date.now() - (old.try || 0) < pause) return;
  busy.add(id);
  const a = (g.ads = { list: [], pics: {}, ...old, try: Date.now() });
  try {
    const r = await pages(p.key, `${API}/campaigns?targetUniverseIds=${id}&maxPageSize=100`, 'campaigns');
    a.status = r.status;
    if (r.status === 200) {
      const before = new Map((old.list || []).map((c) => [c.id, c]));
      a.list = r.out
        .map((c) => ({ ...slimCampaign(c), ads: (before.get(String(c.id)) || {}).ads || [], adsAt: (before.get(String(c.id)) || {}).adsAt || 0 }))
        .sort((x, y) => y.from - x.from);
      a.at = Date.now();
      changed(id);
      // Les miniatures de chaque campagne : souvent pour celles qui tournent, une fois par jour pour les anciennes.
      const due = a.list
        .filter((c) => force || Date.now() - c.adsAt > (running(c) ? 10 * MIN : DAY) || (before.get(c.id) || {}).edited !== c.edited)
        .slice(0, 24);
      for (let i = 0; i < due.length; i += 4)
        await Promise.all(
          due.slice(i, i + 4).map(async (c) => {
            const q = await pages(p.key, `${API}/campaigns/${encodeURIComponent(c.id)}/ads?maxPageSize=100`, 'ads', 2);
            if (q.status !== 200) return;
            c.ads = q.out.map(slimAd);
            c.adsAt = Date.now();
          }),
        );
    }
    await pictures(g);
  } catch {
    a.status = a.status === 200 ? 200 : 0; // réseau coupé : on garde ce qu'on a
  }
  busy.delete(id);
  keep(id);
  changed(id);
}
// Une campagne qui dépense en ce moment, ou qui va le faire.
export const running = (c) => c.status === 'ACTIVE' && !['REJECTED', 'NOT_SERVING'].includes(c.live);

// L'état d'une campagne, en français : [texte, couleur, explication].
const WHY = {
  SCHEDULED: ['programmée', '', 'Elle commencera à la date prévue.'],
  INSUFFICIENT_AD_CREDIT: ['plus de crédit', 'b', 'Il ne reste plus assez de crédit de pub pour continuer.'],
  PAUSED: ['en pause', 'w', 'Tu l’as mise en pause.'],
  COMPLETED: ['terminée', '', 'Elle est arrivée au bout de son budget ou de sa durée.'],
  EXPIRED: ['terminée', '', 'Sa date de fin est passée.'],
  CANCELLED: ['annulée', '', 'Elle a été arrêtée pour de bon.'],
  MODERATED: ['bloquée', 'b', 'La modération de Roblox l’a bloquée.'],
  CLICK_BAIT: ['bloquée', 'b', 'Roblox trouve que la miniature promet autre chose que le jeu.'],
  QPP_AUTO_PAUSED: ['coupée par Roblox', 'b', 'Trop peu de joueurs restent après avoir cliqué : Roblox l’a arrêtée.'],
  LEARNING: ['en apprentissage', 'g', 'Les premières 24 heures, Roblox cherche à qui la montrer : les chiffres bougent encore beaucoup.'],
};
export function stateOf(c) {
  const why = (c.why || []).map((x) => String(x).toUpperCase()).find((x) => WHY[x]);
  if (c.status === 'CANCELLED') return WHY.CANCELLED;
  if (c.live === 'IN_REVIEW') return ['en vérification', 'w', 'Roblox la vérifie, en général en moins de 24 heures.'];
  if (c.live === 'REJECTED') return why ? WHY[why] : ['refusée', 'b', 'Roblox a refusé cette campagne. La raison est dans le gestionnaire de pubs.'];
  if (c.status === 'PAUSED') return WHY.PAUSED;
  if (why) return WHY[why];
  if (c.live === 'SERVING') return ['en cours', 'g', 'Elle tourne normalement.'];
  if (c.to && c.to < Date.now()) return WHY.COMPLETED;
  return c.live === 'NOT_SERVING' ? ['arrêtée', '', 'Elle ne tourne pas en ce moment.'] : ['', '', ''];
}
export const GOALS = {
  PLAYS: 'le plus de joueurs possible',
  LONG_PLAYS: 'des joueurs qui restent longtemps',
  ROBUX_SPEND: 'des joueurs qui achètent',
  ENGAGEMENT: 'entrer dans Roblox Kids et Select',
};

// ---------- Les chiffres ----------
const inside = (p, from, to) => p.reduce((a, q) => a + (q[0] >= from * DAY && q[0] < (to + 1) * DAY ? q[1] : 0), 0);
// Si Roblox refuse les deux découpages en même temps, on les demande l'un après l'autre.
export const split = (g) => !!(g.q.adsU && g.q.adsU.bad);
export const adNeeds = (g) => (split(g) ? ['adcU', 'adcV', 'adcC', 'adaU', 'adaV', 'adaC'] : ['adsU', 'adsV', 'adsC']);
// Les chiffres de chaque campagne et de chaque miniature sont-ils arrivés ?
export const partsReady = (g) => adNeeds(g).every((k) => has(g, k) || (g.q[k] && g.q[k].err));
const rate = (x) => ({ ...x, ctr: x.imp ? (x.clk / x.imp) * 100 : null });
const zero = () => ({ usd: 0, imp: 0, clk: 0 });
const add = (a, b) => {
  a.usd += b.usd;
  a.imp += b.imp;
  a.clk += b.clk;
  return a;
};
// Chaque annonce ou campagne entre deux jours : Map(id → { usd, imp, clk, c })
function gather(g, from, to, keys, idOf) {
  const m = new Map();
  for (const [k, field] of keys)
    for (const r of rows(g, k)) {
      const v = inside(r.p, from, to),
        id = idOf(r);
      if (!id) continue;
      const x = m.get(id) || { ...zero(), c: (r.by && r.by.CampaignId) || '' };
      x[field] += v;
      m.set(id, x);
    }
  return m;
}
// Un chiffre entre deux jours, dont le dernier s'arrête à la même heure que maintenant :
// comparée à une journée entière, une journée en cours semblerait toujours en baisse.
function upTo(g, k, from, to) {
  const t = Date.now() - today() * DAY, // temps écoulé depuis minuit UTC
    end = to * DAY + t,
    hours = pts(g, k + 'H').filter((q) => q[0] >= to * DAY && q[0] < (to + 1) * DAY),
    part = hours.length ? hours.reduce((a, q) => a + q[1] * Math.max(0, Math.min(1, (end - q[0]) / HOUR)), 0) : inside(pts(g, k), to, to) * (t / DAY);
  return inside(pts(g, k), from, to - 1) + part;
}
const KEYS = (a) => [
  [`ad${a}U`, 'usd'],
  [`ad${a}V`, 'imp'],
  [`ad${a}C`, 'clk'],
];
// Tout ce que l'écran Pubs montre entre deux jours (compris) :
// { total, before, list : campagnes avec leurs miniatures, shots : miniatures toutes campagnes confondues, days }
export function adTable(g, from, to) {
  const days = to - from + 1,
    sums = (sum, a, b) => rate({ usd: sum('adUsd', a, b), imp: sum('adVue', a, b), clk: sum('adClic', a, b) }),
    whole = (k, a, b) => inside(pts(g, k), a, b),
    api = (g.ads && g.ads.list) || [],
    owner = new Map(api.flatMap((c) => c.ads.map((x) => [x.id, c.id]))), // annonce → campagne
    ads = split(g) ? gather(g, from, to, KEYS('a'), (r) => r.id) : gather(g, from, to, KEYS('s'), (r) => (r.by && r.by.AdId) || r.id.split('/')[1]),
    camps = new Map(),
    life = new Map(rows(g, 'adLife').map((r) => [r.id, r.p.reduce((a, q) => a + q[1], 0)]));
  if (split(g)) for (const [id, x] of gather(g, from, to, KEYS('c'), (r) => r.id)) camps.set(id, x);
  else for (const [, x] of ads) if (x.c) add(camps.get(x.c) || camps.set(x.c, zero()).get(x.c), x);
  const pic = (id) => ((g.ads && g.ads.pics && g.ads.pics[id]) || {}).url || '',
    list = [];
  const shotsOf = (cid, known) => {
    const own = [...ads].filter(([id, x]) => (x.c || owner.get(id)) === cid).map(([id, x]) => ({ id, ...rate(x) })),
      seen = new Set(own.map((x) => x.id));
    for (const x of own) Object.assign(x, known.find((q) => q.id === x.id) || {});
    for (const q of known) if (!seen.has(q.id) && q.status !== 'REMOVED') own.push({ ...q, ...rate(zero()) });
    return own.map((x) => ({ ...x, url: pic(x.image) })).sort((a, b) => b.usd - a.usd || b.imp - a.imp);
  };
  for (const c of api) {
    const x = camps.get(c.id) || zero();
    list.push({ ...c, ...rate(x), all: life.get(c.id) ?? null, shots: shotsOf(c.id, c.ads), named: true });
    camps.delete(c.id);
  }
  for (const [id, x] of camps)
    list.push({ id, name: '', ...rate(x), all: life.get(id) ?? null, shots: shotsOf(id, []), named: false, from: 0, to: 0, why: [] });
  list.sort((a, b) => (running(b) ? 1 : 0) - (running(a) ? 1 : 0) || b.usd - a.usd || (b.from || 0) - (a.from || 0));
  list.forEach((c, i) => {
    c.label = c.name || `Campagne ${i + 1}`;
  });
  // La même image peut servir dans plusieurs campagnes : on la juge sur l'ensemble.
  const merged = new Map();
  for (const c of list)
    for (const s of c.shots) {
      const key = s.image || s.id,
        x = merged.get(key) || { key, image: s.image || '', url: s.url, ...zero(), where: [], on: false };
      add(x, s);
      if (s.imp > 0 && !x.where.includes(c.label)) x.where.push(c.label);
      x.on = x.on || (s.status === 'ACTIVE' && running(c));
      merged.set(key, x);
    }
  const shots = [...merged.values()].map(rate).filter((x) => x.imp > 0);
  shots.sort((a, b) => b.usd - a.usd || b.imp - a.imp);
  shots.forEach((x, i) => {
    x.n = i + 1;
  });
  return {
    days,
    from,
    to,
    total: sums(whole, from, to),
    before: sums(to >= today() ? (...a) => upTo(g, ...a) : whole, from - days, from - 1),
    list,
    shots,
  };
}
// Entre quelles valeurs se trouve vraiment ce taux de clic ? (95 % de certitude, formule de Wilson)
export function range(clk, imp) {
  if (!imp) return [0, 100];
  const z = 1.96,
    p = clk / imp,
    d = 1 + (z * z) / imp,
    mid = (p + (z * z) / (2 * imp)) / d,
    w = (z * Math.sqrt((p * (1 - p)) / imp + (z * z) / (4 * imp * imp))) / d;
  return [Math.max(0, mid - w) * 100, Math.min(1, mid + w) * 100];
}
const SHOWN = 1000; // en dessous, un taux de clic est surtout du hasard
// Range les miniatures par taux de clic, et dit ce qu'on peut vraiment en conclure.
//   best : devant les autres à coup sûr · lead : en tête, mais pas encore sûr · worst : derrière à coup sûr · few : pas assez montrée
export function rankShots(list) {
  const ok = list.filter((x) => x.imp >= SHOWN).map((x) => ({ ...x, r: range(x.clk, x.imp) })),
    by = [...ok].sort((a, b) => b.ctr - a.ctr),
    out = new Map();
  for (const x of list) out.set(x.key || x.id, x.imp >= SHOWN ? '' : 'few');
  if (by.length > 1) {
    const [a, b] = by,
      z = by[by.length - 1],
      avg = ok.reduce((s, x) => s + x.clk, 0) / ok.reduce((s, x) => s + x.imp, 0);
    out.set(a.key || a.id, a.r[0] > b.r[1] ? 'best' : 'lead');
    if (z.r[1] < avg * 100 && z.ctr < a.ctr * 0.75) out.set(z.key || z.id, 'worst');
  }
  return out;
}
// Les nouveaux joueurs amenés par les pubs, et leur prix. Roblox ne publie ce compte que le lendemain : on ne compare que les jours connus.
export function adPlayers(g, from, to) {
  const end = last(g, 'srcNew') ? dayOf(last(g, 'srcNew')) : 0,
    till = Math.min(to, end),
    list = rows(g, 'srcNew').filter((r) => ADS.test(r.id));
  if (!end || till < from) return { n: null, cost: null, till: null, soon: from < today() };
  const n = list.reduce((a, r) => a + inside(r.p, from, till), 0),
    usd = inside(pts(g, 'adUsd'), from, till);
  // Les pubs viennent de commencer : Roblox n'a encore publié aucune de leurs journées.
  const late = pts(g, 'adUsd').find((q) => q[1] > 0 && q[0] > till * DAY && q[0] <= to * DAY);
  if (!usd && !n && late) return { n: null, cost: null, till: null, soon: dayOf(late[0]) < today() };
  return { n, cost: n > 0 && usd > 0 ? usd / n : null, till, usd };
}
// Le test de pub en cours, ou le dernier : des jours de suite avec une dépense (un jour vide au plus).
export function adRun(g) {
  const p = pts(g, 'adUsd').filter((x) => x[1] >= 0.01);
  if (!p.length) return null;
  let i = p.length - 1;
  while (i > 0 && p[i][0] - p[i - 1][0] <= 2 * DAY) i--;
  const from = dayOf(p[i][0]),
    to = dayOf(p[p.length - 1][0]),
    t = today(),
    on = g.ads && g.ads.status === 200 && Date.now() - g.ads.at < 3 * HOUR ? g.ads.list.some((c) => running(c) && c.from <= Date.now()) : to >= t - 1;
  return { from, to: on ? Math.max(to, t) : to, on, days: (on ? Math.max(to, t) : to) - from + 1, usd: p.slice(i).reduce((a, x) => a + x[1], 0) };
}

// ---------- Les miniatures de l'accueil ----------
// Quand un jeu a plusieurs miniatures, Roblox les essaie lui-même sur l'accueil et garde celles qui marchent.
export function homeShots(g) {
  const get = (k) => new Map(rows(g, k).map((r) => [r.id, r.p.reduce((a, q) => a + q[1], 0)])),
    seen = get('thVue'),
    plays = get('thJeu'),
    rates = get('thTaux'),
    pics = (g.ads && g.ads.pics) || {};
  return rows(g, 'thVue')
    .map((r, i) => {
      const asset = (String(r.id).match(/\d{5,}/) || [''])[0],
        imp = seen.get(r.id) || 0,
        clk = plays.get(r.id) || 0;
      return {
        key: r.id,
        id: r.id,
        asset,
        image: asset,
        n: i + 1,
        url: (pics[asset] || {}).url || '',
        imp,
        clk,
        ctr: rates.has(r.id) ? rates.get(r.id) * 100 : imp ? (clk / imp) * 100 : null,
      };
    })
    .filter((x) => x.imp > 0)
    .sort((a, b) => b.imp - a.imp);
}
export const adsReady = (g) => has(g, 'adUsd') && has(g, 'adVue') && has(g, 'adClic');
