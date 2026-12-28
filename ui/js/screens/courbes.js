// Un chiffre devient une courbe : périodes, filtres, demandes à Roblox et tracé. Sert aux grandes fenêtres et aux écrans « 24 h ».
import { h } from '../core/dom.js';
import { hbars, empty, skeleton } from '../ui/parts.js';
import { chart, C } from '../ui/chart.js';
import { dress, country, slot } from '../ui/names.js';
import { MIN, HOUR, DAY, today, dayOf, dayName, weekDay, clock, full, int, short, secs, mins, pct, nf } from '../core/format.js';
import { rows, pts, has, last, extra } from '../data/roblox.js';
import { stretch, through, tonight, lagOf } from '../data/day.js';
import { factor } from '../data/bench.js';
import { playersNow, playersLine, medianLine } from '../data/live.js';
import { filled } from '../data/paths.js';
import { infoOf, guidesOf } from './resume.js';
import { hideOf, compare } from './chemins.js';

export const minAxis = (v) => `${nf(1).format(v)} min`,
  one = (v) => (v == null ? '—' : nf(1).format(v));

// ---------- Les périodes ----------
export const SPAN = {
  h3: { name: '3 h', g: 'OneMinute', n: 180, step: MIN, every: 55e3, x: 'minute' },
  h24: { name: '24 h', g: 'HalfHour', n: 48, step: 30 * MIN, every: 5 * MIN, x: 'hour' },
  d7: { name: '7 jours', g: 'OneHour', n: 168, step: HOUR, every: 15 * MIN, x: 'day' },
  d28: { name: '4 semaines', g: 'OneDay', n: 27, step: DAY, x: 'day' }, // Roblox garde ces mesures 28 jours
  s24: { name: '24 h', g: 'OneHour', n: 24, step: HOUR, every: 5 * MIN, x: 'hour' },
  jour: { name: 'Aujourd’hui' },
  j7: { name: '7 jours', g: 'OneDay', n: 7, step: DAY, x: 'day' },
  j30: { name: '30 jours', g: 'OneDay', n: 30, step: DAY, x: 'day' },
  j60: { name: '60 jours', g: 'OneDay', n: 60, step: DAY, x: 'day' },
};
export const LIVE_SPANS = ['h3', 'h24', 'd7', 'd28'],
  DAY_SPANS = ['j7', 'j30', 'j60'];

// ---------- Les filtres : ce que Roblox accepte pour chaque chiffre ----------
// Pas de « limit » ici : Roblox ne l'accepte que pour un total, pas pour une courbe. On garde les huit plus gros morceaux nous-mêmes.
const CUT = {
  Platform: 'Appareil',
  PlaceVersion: 'Version',
  Country: 'Pays',
  IsNewUser: 'Nouveaux ou anciens',
  AcquisitionSource: 'Chemin',
  FirstPlayAcquisitionSource: 'Chemin',
  AgeGroupV2: 'Âge',
  Gender: 'Genre',
  ProductKey: 'Article',
  ProductType: 'Type',
  RevenueSource: 'Type',
  CrashType: 'Cause',
  CampaignId: 'Campagne',
  AgeGroup: 'Âge',
};
const NEW = [{ dimension: 'IsNewUser', values: ['New'], operation: 'In' }],
  WHO = ['Platform', 'Country', 'AgeGroupV2'],
  PUB = ['CampaignId', 'Platform', 'AgeGroup', 'Gender'];
export const DAILY = {
  dau: { m: 'DailyActiveUsers', cuts: ['IsNewUser', 'AcquisitionSource', ...WHO], sum: true },
  nw: { m: 'DailyActiveUsers', f: NEW, cuts: ['AcquisitionSource', ...WHO], sum: true },
  ses: { m: 'Visits', cuts: ['IsNewUser', ...WHO], sum: true },
  play: { m: 'AveragePlayTimeMinutesPerDAU', cuts: ['IsNewUser', 'FirstPlayAcquisitionSource', ...WHO] },
  len: { m: 'AverageSessionLengthMinutes', cuts: ['IsNewUser', 'FirstPlayAcquisitionSource', ...WHO] },
  d1: { m: 'ForwardD1Retention', cuts: ['AcquisitionSource', ...WHO], lag: 1 },
  d7: { m: 'ForwardD7Retention', cuts: ['AcquisitionSource', ...WHO], lag: 7 },
  d30: { m: 'ForwardD30Retention', cuts: ['AcquisitionSource', ...WHO], lag: 30 },
  pay: { m: 'PayingUsers', cuts: WHO, sum: true },
  cvr: { m: 'PayingUsersCVR', cuts: WHO },
  arppu: { m: 'AverageRevenuePerPayingUser', cuts: WHO },
  arpu: { m: 'AverageRevenuePerUser', cuts: WHO },
  rev: { m: 'DailyRevenue', cuts: ['ProductKey', 'RevenueSource', ...WHO], sum: true },
  ptr: { m: 'RFYPlayThroughRate', cuts: ['AgeGroupV2', 'Gender'] },
  mau: { m: 'MonthlyActiveUsers', cuts: ['IsNewUser', ...WHO] },
  stick: { m: 'DauMauStickiness', cuts: WHO },
  bounce: { cuts: [] },
  ret: { cuts: [], sum: true },
  adUsd: { m: 'SponsoredAdsSpendUsd', cuts: PUB, sum: true, live: true },
  adVue: { m: 'SponsoredAdsImpressions', cuts: PUB, sum: true, live: true },
  adClic: { m: 'SponsoredAdsClicks', cuts: PUB, sum: true, live: true },
  adCtr: { cuts: [] },
  adNew: { cuts: [], sum: true },
  adCpn: { cuts: [] },
};
// La question à Roblox dont dépend chaque chiffre, quand elle porte un autre nom.
const BASE = { nw: 'nouv', ret: 'nouv', adCtr: 'adVue', adNew: 'srcNew', adCpn: 'srcNew' };
export const LIVE = {
  ccu: {
    name: 'Joueurs en jeu',
    icon: 'joueurs',
    color: C.blue,
    help: 'ccu',
    fmt: int,
    whole: true,
    m: 'PeakConcurrentPlayers',
    zero: true,
    cuts: ['Platform', 'PlaceVersion'],
    page: 'joueurs',
  },
  med: {
    name: 'Session médiane',
    icon: 'clock',
    color: C.violet,
    help: 'medlive',
    fmt: secs,
    axis: (v) => minAxis(v / 60),
    unit: 60,
    m: 'SessionDurationSecondsP50',
    cuts: ['Platform', 'PlaceVersion'],
    page: 'joueurs',
  },
  fps: {
    name: 'Images par seconde',
    icon: 'gauge',
    color: C.green,
    help: 'fps',
    fmt: one,
    m: 'ServerFrameRateAvg',
    cuts: ['joueurs', 'joueurs/Platform'],
    max: 65,
  },
  crash: {
    name: 'Serveurs plantés',
    icon: 'bug',
    color: C.red,
    help: 'crash',
    fmt: int,
    whole: true,
    m: 'ServerCrashCount',
    zero: true,
    sum: true,
    cuts: ['CrashType'],
  },
};
export const OWN = { joueurs: ['Chez les joueurs', 'ClientFpsAvg', ''], 'joueurs/Platform': ['Joueurs, par appareil', 'ClientFpsAvg', 'Platform'] };
export const cutName = (c) => (OWN[c] ? OWN[c][0] : CUT[c]);

// ---------- Les noms des morceaux ----------
const KIND = { Platform: 'plat', AcquisitionSource: 'source', FirstPlayAcquisitionSource: 'source', RevenueSource: 'vente', ProductType: 'vente' };
export function ageName(id, name) {
  const t = String(name && name !== id ? name : id),
    n = t.match(/\d+/g) || [];
  if (n.length > 1) return `${n[0]} à ${n[1]} ans`;
  if (n.length)
    return /under|below|less|<|-$/i.test(t) ? `moins de ${n[0]} ans` : /over|plus|above|up|\+|>/i.test(t) ? `${n[0]} ans et plus` : `${n[0]} ans`;
  return /unknown|none/i.test(t) ? 'Âge inconnu' : t;
}
export function named(dim, list, g) {
  if (KIND[dim]) return dress(KIND[dim], list);
  return list.map((x, i) => {
    const fresh = /^(new|true)$/i.test(x.id);
    return {
      ...x,
      color: dim === 'IsNewUser' ? (fresh ? C.aqua : C.violet) : slot(i),
      name:
        dim === 'IsNewUser'
          ? fresh
            ? 'Nouveaux'
            : 'Déjà venus'
          : dim === 'Country'
            ? country(x.id)
            : dim === 'PlaceVersion'
              ? `Version ${x.n || x.id}`
              : dim === 'CampaignId'
                ? ((g && g.ads && g.ads.list.find((c) => c.id === x.id)) || {}).name || `Campagne ${i + 1}`
                : dim === 'AgeGroupV2' || dim === 'AgeGroup'
                  ? ageName(x.id, x.n)
                  : dim === 'Gender'
                    ? /^m/i.test(x.id)
                      ? 'Garçons'
                      : /^f/i.test(x.id)
                        ? 'Filles'
                        : 'Non précisé'
                    : x.n || x.id,
    };
  });
}

// ---------- Les questions à poser à Roblox ----------
export function keyOf(p, span, cut) {
  const sp = SPAN[span];
  if (p.type === 'live') {
    const [, m, by] = OWN[cut] || ['', LIVE[p.base].m, cut];
    if (span === 'h3' && !cut && p.base === 'ccu') return 'ccuM';
    if (span === 'h3' && !cut && p.base === 'med') return 'medM';
    const twice = !cut && (span === 'h24' || span === 'd7') ? 2 : 1;
    return extra(`x:${p.base}:${span}:${cut}`, {
      m,
      g: sp.g,
      n: sp.n * twice,
      every: sp.every,
      ...(by ? { by } : {}),
    });
  }
  if (p.type === 'daily') {
    if (span === 's24')
      return cut
        ? extra(`x:rob:s24:${cut}`, {
            m: 'ItemMonetizationRevenue',
            g: 'OneHour',
            n: 24,
            every: sp.every,
            by: cut,
          })
        : 'robH';
    if (!cut) return null; // courbe déjà connue, calculs de l'application compris
    const d = DAILY[p.base],
      m = cut === 'ProductKey' ? 'ItemMonetizationRevenue' : d.m;
    return extra(`x:${p.base}:${span}:${cut}`, {
      m,
      g: 'OneDay',
      n: sp.n + 3 + (d.lag || 0), // la rétention J7 du dernier jour connu a déjà une semaine
      lag: d.lag || 0,
      by: cut,
      ...(d.live ? { every: 10 * MIN } : {}),
      ...(d.f ? { f: d.f } : {}),
    });
  }
  return null;
}
// ---------- Les courbes ----------
export const tall = () => (innerWidth >= 900 ? Math.max(260, Math.min(360, Math.round(innerHeight * 0.36))) : 240);
export const moment = (ms) => `${weekDay(dayOf(ms - new Date(ms).getTimezoneOffset() * MIN))} ${full(ms)}`;
export const statsOf = (p, o) => {
  if (!p.length) return [];
  const hi = p.reduce((a, q) => (q[1] > a[1] ? q : a)),
    lo = p.reduce((a, q) => (q[1] < a[1] ? q : a)),
    all = p.reduce((a, q) => a + q[1], 0);
  return [
    o.sum ? ['Total', o.fmt(all), ''] : ['Moyenne', o.fmt(all / p.length), ''],
    ['Plus haut', o.fmt(hi[1]), o.when(hi[0])],
    ['Plus bas', o.fmt(lo[1]), o.when(lo[0])],
  ];
};
// Une courbe, et la période d'avant en pointillés.
export function single(o) {
  const old = o.old && o.old.length > 1 ? o.old : null;
  return chart({
    h: o.h || tall(),
    under: true,
    x: o.x || 'day',
    dom: o.dom,
    fmt: o.fmt,
    axis: o.axis || o.fmt,
    whole: o.whole,
    unit: o.unit,
    max: o.max,
    live: o.live,
    tipX: o.tipX,
    foot: o.foot,
    gap: o.gap,
    flags: o.flags,
    vs: old ? ['now', 'old', o.vs] : null,
    series: [
      { id: 'now', name: o.name, color: o.color, p: o.p, area: true },
      ...(o.soon ? [{ id: 'soon', name: 'Prévision', color: o.color, soon: true, p: o.soon }] : []),
      ...(old ? [{ id: 'old', name: o.before, color: C.ghost, ghost: true, p: old }] : []),
      ...(o.guides || []),
    ],
  });
}
// Plusieurs courbes : une par morceau du filtre, et leur classement.
function split(g, p, key, dim, from, to, o) {
  const q = g.q[key],
    f = o.f || 1;
  if (!q || (!q.at && !q.err)) return { wait: true };
  if (q.err && !q.at) return { err: q.bad ? 'Roblox ne donne pas ce découpage pour ce chiffre.' : q.err };
  const inside = (x) => x.p.filter((y) => y[0] >= from && y[0] <= to),
    list = named(
      dim,
      rows(g, key).map((x) => ({ ...x, p: inside(x).map((y) => [y[0], y[1] * f]) })),
      g,
    )
      .filter((x) => x.p.length)
      .map((x) => {
        const all = x.p.reduce((a, y) => a + y[1], 0);
        return { ...x, all: o.sum ? all : all / x.p.length };
      })
      .filter((x) => x.all > 0)
      .sort((a, b) => b.all - a.all)
      .slice(0, 8);
  if (!list.length) return { empty: true };
  const total = list.reduce((a, x) => a + x.all, 0),
    node = o.sum
      ? compare(`w-${dim}`, list, from, to, {
          h: o.h || tall(),
          x: o.x,
          step: o.step,
          fmt: o.fmt,
          axis: o.axis || o.fmt,
          tipX: o.tipX,
          whole: o.whole,
        })
      : chart({
          hub: true,
          h: o.h || tall(),
          x: o.x,
          dom: [from, to],
          fmt: o.fmt,
          axis: o.axis || o.fmt,
          tipX: o.tipX,
          unit: o.unit,
          max: o.max,
          hide: hideOf(`w-${dim}`),
          series: list.map((x) => ({ id: x.id, name: x.name, color: x.color, p: x.p })),
        });
  return {
    node,
    parts: h(
      'div',
      { class: 'sub' },
      h('h4', null, o.sum ? 'Sur toute la période' : 'En moyenne sur la période'),
      hbars(
        list.map((x) => ({ ...x, v: x.all, right: o.sum ? pct((x.all / total) * 100) : null })),
        o.fmt,
      ),
    ),
  };
}

export function liveBody(g, p, span, cut) {
  const sp = SPAN[span],
    key = keyOf(p, span, cut),
    q = g.q[key],
    daily = span === 'd28',
    end = daily ? Math.max(last(g, key), 0) : Math.floor(Date.now() / sp.step) * sp.step,
    from = end - (sp.n - 1) * sp.step,
    tipX = daily ? null : span === 'h3' ? (x) => clock(x) : moment,
    when = daily ? (x) => dayName(dayOf(x)) : span === 'h3' ? clock : moment,
    o = { ...p, x: sp.x, step: sp.step, tipX };
  if (cut && !(OWN[cut] && !OWN[cut][2])) return split(g, p, key, (OWN[cut] || [0, 0, cut])[2], from, end, o);
  // les 3 dernières heures, minute par minute : nos relevés complètent ceux de Roblox
  if (span === 'h3' && !cut && (p.base === 'ccu' || p.base === 'med')) {
    const line = p.base === 'ccu' ? playersLine(g) : medianLine(g);
    return line.length > 2
      ? { node: single({ ...o, name: p.name, p: line, live: true }), stats: statsOf(line, { ...p, when }) }
      : has(g, key)
        ? { empty: true }
        : { wait: true };
  }
  if (!q || (!q.at && !q.err)) return { wait: true };
  if (q.err && !q.at) return { err: q.err };
  const raw = pts(g, key).map((x) => [x[0], x[1]]),
    now = raw.filter((x) => x[0] >= from && x[0] <= end),
    back = sp.n * sp.step,
    old = raw.filter((x) => x[0] >= from - back && x[0] < from).map((x) => [x[0] + back, x[1]]);
  if (!now.length) return { empty: true };
  const fill = (list, a, b) => (p.zero && list.length ? filled(list, Math.max(a, 0), b, sp.step) : list),
    line = fill(now, from, now[now.length - 1][0]),
    ghost = fill(old, from, end);
  if (span === 'h24' && p.base === 'ccu') {
    const n = playersNow(g); // la courbe finit sur le chiffre du moment
    if (n.v != null && line.length) line[line.length - 1] = [line[line.length - 1][0], Math.max(line[line.length - 1][1], n.v)];
  }
  return {
    node: single({
      ...o,
      dom: [from, end],
      name: span === 'h24' ? '24 dernières heures' : span === 'd7' ? '7 derniers jours' : p.name,
      before: span === 'h24' ? 'Les 24 h d’avant' : 'La semaine d’avant',
      vs: span === 'h24' ? 'par rapport à la veille' : 'par rapport à la semaine d’avant',
      p: line,
      old: ghost,
      live: span === 'h24',
    }),
    stats: statsOf(line, { ...p, when }),
  };
}

export function dailyBody(g, p, span, cut) {
  const k = p.base,
    sp = SPAN[span],
    t = today(),
    f = ['d1', 'd7', 'd30', 'cvr', 'ptr', 'stick'].includes(k) ? 100 : 1,
    lag = lagOf(k);
  if (span === 's24') {
    const end = Math.floor(Date.now() / HOUR) * HOUR,
      from = end - 23 * HOUR,
      tipX = (x) => `${moment(x).replace(/\d\d:\d\d$/, '')}${new Date(x).getHours()} h`,
      o = { ...p, x: 'hour', step: HOUR, tipX, axis: short };
    if (cut) return split(g, p, keyOf(p, span, cut), cut, from, end, o);
    if (!has(g, 'robH')) return { wait: true };
    const all = pts(g, 'robH'),
      line = filled(all, from, end, HOUR).map((x) => [x[0], x[1]]),
      old = filled(all, from - DAY, end - DAY, HOUR).map((x) => [x[0] + DAY, x[1]]);
    return {
      node: single({
        ...o,
        dom: [from, end],
        name: '24 dernières heures',
        before: 'Les 24 h d’avant',
        vs: 'par rapport à la veille',
        p: line,
        old,
        live: true,
        whole: true,
      }),
      stats: statsOf(line, { ...p, when: tipX }),
    };
  }
  if (span === 'jour') {
    const now = through(g, k, t) || [],
      soon = tonight(g, k),
      old = (through(g, k, t - 1) || []).map((x) => [x[0] + DAY, x[1]]);
    if (now.length < 2) return { empty: true };
    return {
      node: single({
        ...p,
        x: 'hour',
        dom: [t * DAY, (t + 1) * DAY],
        tipX: (x) => `à ${clock(x)}`,
        name: 'Aujourd’hui',
        before: 'Hier',
        vs: 'par rapport à hier, même heure',
        p: now,
        old,
        soon,
        flags: soon ? [{ x: soon[0][0], text: 'maintenant' }] : null,
        live: true,
      }),
      note: `Le chiffre se construit au fil de la journée, à partir de minuit UTC.${soon ? ' Après « maintenant », les points ronds sont une prévision, pas un chiffre mesuré.' : ''}`,
    };
  }
  if (cut) {
    const key = keyOf(p, span, cut),
      end = last(g, key) || (t - 1) * DAY;
    return split(g, p, key, cut, end - (sp.n - 1) * DAY, end, { ...p, x: 'day', step: DAY, f, sum: p.sum });
  }
  const now = stretch(g, k, t, sp.n),
    old = sp.n <= 30 ? stretch(g, k, t - sp.n, sp.n) : [],
    done = now.filter((x) => x.src !== 'cours');
  if (!now.length) return has(g, BASE[k] || k) || k === 'bounce' ? { empty: true } : { wait: true };
  return {
    node: single({
      ...p,
      dom: [(t - sp.n + 1) * DAY, t * DAY],
      name: `${sp.n} derniers jours`,
      before: `Les ${sp.n} jours d’avant`,
      vs: 'par rapport à la période d’avant',
      gap: k === 'adCtr' || k === 'adCpn' ? 1.5 * DAY : 0, // pas de pub ce jour-là : pas de ligne
      p: now.map((x) => [x.d * DAY, x.v, x.src, x.plus]),
      old: old.map((x) => [(x.d + sp.n) * DAY, x.v]),
      guides: guidesOf(
        g.bm[k],
        now.map((x) => [x.d * DAY, x.d - lag]),
        factor(k),
      ),
      foot: lag ? (x) => ({ text: `Nouveaux du ${dayName(dayOf(x) - lag)}, revenus ce jour-là` }) : null,
    }),
    stats: statsOf(
      done.map((x) => [x.d * DAY, x.v]),
      { ...p, when: (x) => dayName(dayOf(x)) },
    ),
  };
}

// Le même tracé, posé dans une carte d'écran. `k` : le chiffre · `span` : la période · `cut` : le filtre.
export const planOf = (k) =>
  LIVE[k]
    ? { ...LIVE[k], type: 'live', base: k }
    : k === 'rob'
      ? { ...infoOf('rev'), type: 'daily', base: 'rev', sum: true }
      : { ...infoOf(k), type: 'daily', base: k, sum: (DAILY[k] || {}).sum, axis: infoOf(k).fmt === mins ? minAxis : infoOf(k).fmt };
export const askOf = (k, span, cut = '') => keyOf(planOf(k), span, cut);
export function panel(g, k, span, cut = '', o = {}) {
  const p = { ...planOf(k), h: o.h || 230 },
    b = p.type === 'live' ? liveBody(g, p, span, cut) : dailyBody(g, p, span, cut);
  if (b.wait) return skeleton(1, 'tall');
  if (b.err) return empty('alert', 'Pas disponible', b.err);
  if (b.empty) return empty('info', 'Pas de donnée sur les dernières 24 heures', o.text || '');
  return [b.node, o.parts ? b.parts : null];
}
