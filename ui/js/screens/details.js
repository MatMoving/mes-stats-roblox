// Les écrans de détail : joueurs, rétention, ventes, arrivées, avis, événements du jeu.
import { h } from '../core/dom.js';
import { icon } from '../ui/icons.js';
import { card, tile, seg, tag, mark, btn, copyBtn, hbars, gauge, funnelBars, empty, help, delta, skeleton } from '../ui/parts.js';
import { chart, spark, C } from '../ui/chart.js';
import { dress, country } from '../ui/names.js';
import { cfg, setCfg } from '../core/store.js';
import { redraw, openWin } from '../core/nav.js';
import { openLink } from '../core/bridge.js';
import { DAY, HOUR, today, dayName, dayOf, int, short, mins, secs, pct, robux, usd, nf, ago } from '../core/format.js';
import { pts, rows, has, last } from '../data/roblox.js';
import { curve, span, lagOf, kpiDay, lastKnown, through } from '../data/day.js';
import { judge, markOf, factor, phrase } from '../data/bench.js';
import { funnel } from '../data/events.js';
import { filled, endOf } from '../data/paths.js';
import { infoOf, kpiCard, moreTile, dayVsDay, cohorts, sourceBars, products, waitOr, guidesOf, toNext } from './resume.js';
import { compare, pathsCard } from './chemins.js';
import { panel, askOf } from './courbes.js';

const head = (title, text, right) =>
  h(
    'div',
    { class: 'ph' },
    h('div', null, h('h1', null, title), h('p', null, text)),
    right ||
      seg(
        cfg.range,
        [
          [1, '24 h'],
          [7, '7 jours'],
          [30, '30 jours'],
          [60, '60 jours'],
        ],
        (v) => {
          setCfg('range', v);
          redraw();
        },
        'Période',
      ),
  );
const rate = (v) => pct(v),
  minAxis = (v) => `${nf(1).format(v)} min`;
// ---------- Les 24 dernières heures ----------
const H24 = () => cfg.range === 1;
// Ce qu'il faut demander à Roblox en plus quand « 24 h » est choisi.
export const extras = (page) =>
  !H24()
    ? []
    : page === 'joueurs'
      ? ['ccuH', askOf('ccu', 'h24'), askOf('med', 'h24'), askOf('ccu', 'h24', 'Platform'), askOf('ccu', 'h24', 'PlaceVersion')]
      : page === 'ventes'
        ? ['robH', askOf('rob', 's24', 'ProductKey'), askOf('rob', 's24', 'ProductType')]
        : [];
// Jour le plus récent dont on connaît ce chiffre : aujourd'hui si le script compte, sinon le dernier publié.
const fresh = (g, k) => {
  if (kpiDay(g, k, today()).v != null) return today();
  const d = lastKnown(g, k);
  return d == null ? today() - 1 : Math.min(today() - 1, d + lagOf(k));
};
// Tuile et grande carte d'un chiffre, sur la période choisie en haut de l'écran.
const T = (g, k) => (H24() ? moreTile(g, k, 1, { day: fresh(g, k) }) : moreTile(g, k, cfg.range === 60 ? 30 : cfg.range));
const K = (g, k) => (H24() ? kpiCard(g, k, 1, { day: fresh(g, k) }) : kpiCard(g, k, cfg.range === 60 ? 30 : cfg.range));
// Un chiffre au fil de la journée ; sans le détail du script, on explique pourquoi il n'y a pas de courbe.
const dayCard = (g, k, title, ic) =>
  card(
    { key: k, icon: ic, title, help: k, sub: 'Aujourd’hui, au fil des heures ; en pointillés : hier' },
    through(g, k, today()) && through(g, k, today()).length > 1
      ? panel(g, k, 'jour', '', { h: 210 })
      : empty(
          'wait',
          'Pas encore de courbe heure par heure',
          'Elle vient de la dernière version du script, dans « Relier mon jeu ». Roblox, lui, ne donne ce chiffre qu’une fois par jour.',
        ),
  );

// Courbe jour par jour d'un chiffre, avec les repères de Roblox quand ils existent.
function line(g, k, o = {}) {
  const m = infoOf(k),
    p = curve(g, k, Math.max(7, cfg.range) + lagOf(k), false);
  return p.length
    ? chart({
        h: 210,
        fmt: m.fmt,
        axis: m.fmt === mins ? minAxis : m.fmt,
        series: [
          { id: k, name: m.name, color: m.color, p, area: true },
          ...guidesOf(
            g.bm[k],
            p.map((x) => [x[0], dayOf(x[0])]),
            factor(k),
          ),
        ],
        ...o,
      })
    : null;
}
// Une seule courbe, jour par jour.
const solo = (p, name, color, fmt, o = {}) =>
  chart({
    h: 210,
    dom: [(today() - cfg.range) * DAY, (today() - 1) * DAY],
    fmt,
    axis: short,
    series: [{ id: name, name, color, p, area: true }],
    ...o,
  });
// Plusieurs courbes sur les derniers jours publiés.
const versus = (key, list, days, o = {}) => {
  const end = endOf(list);
  return end ? compare(key, list, end - (days - 1) * DAY, end, o) : null;
};

// Courbe de la toute première partie : combien de nouveaux sont encore là au bout de t secondes.
function firstPlay(g) {
  const r = rows(g, 'first')
    .map((x) => [Number(x.id), x.p.reduce((a, p) => a + p[1], 0)])
    .filter((x) => isFinite(x[0]))
    .sort((a, b) => a[0] - b[0]);
  if (r.length < 4) return null;
  if (r.some((x, i) => i && x[1] > r[i - 1][1])) for (let i = r.length - 2; i >= 0; i--) r[i][1] += r[i + 1][1]; // au cas où Roblox donnerait les départs de chaque tranche au lieu de ceux qui restent
  if (!r[0][1]) return null;
  const p = r.map(([t, n]) => [t * 1000, (n / r[0][1]) * 100]),
    i = p.findIndex((x) => x[1] <= 50),
    half = i > 0 ? p[i - 1][0] + ((p[i - 1][1] - 50) / (p[i - 1][1] - p[i][1] || 1)) * (p[i][0] - p[i - 1][0]) : null,
    one = p.find((x) => x[0] === 60e3);
  return [
    h(
      'div',
      { class: 'figs top' },
      h(
        'div',
        { class: 'fig' },
        h('small', null, 'La moitié est partie après'),
        h('b', null, half ? secs(half / 1000) : `plus de ${secs(p[p.length - 1][0] / 1000)}`),
      ),
      h('div', { class: 'fig' }, h('small', null, 'Encore là après 1 minute'), h('b', null, one ? rate(one[1]) : '—')),
    ),
    chart({
      h: 200,
      x: 'span',
      max: 100,
      dom: [0, p[p.length - 1][0]],
      fmt: rate,
      axis: (v) => `${Math.round(v)} %`,
      tipX: (x) => `Après ${secs(x / 1000)} de jeu`,
      series: [{ id: 'f', name: 'Nouveaux encore en jeu', color: C.aqua, p }],
    }),
  ];
}
const firstCard = (g) =>
  card(
    { key: 'first', icon: 'bounce', title: 'La toute première partie', help: 'first', sub: 'Nouveaux joueurs encore en jeu, 7 derniers jours' },
    waitOr(g, 'first', firstPlay(g), 'Pas assez de nouveaux joueurs'),
  );

export function joueurs(g) {
  const n = cfg.range,
    nouv = [
      ['nw', 'Nouveaux', C.aqua],
      ['ret', 'Déjà venus', C.violet],
    ].map(([k, name, color]) => ({ id: k, name, color, p: curve(g, k, n, false) })),
    len = curve(g, 'len', n, false),
    med = curve(g, 'med', Math.min(n, 27), false).map((p) => [p[0], p[1] / 60, p[2]]);
  const plat = dress('plat', rows(g, 'plat')),
    pays = rows(g, 'pays')
      .map((r) => ({ id: r.id, name: country(r.id), v: r.p.reduce((a, p) => a + p[1], 0), color: C.blue }))
      .sort((a, b) => b.v - a.v);
  return [
    head('Joueurs', 'Combien ils sont, et combien de temps ils restent.'),
    h(
      'div',
      { class: 'grid', key: 't' },
      ['dau', 'nw', 'ses', 'play', 'len', 'med', 'mau', 'stick'].map((k) => T(g, k)),
    ),
    ...(H24()
      ? joueurs24(g, pays)
      : [
          card(
            { key: 'dau', icon: 'joueurs', title: 'Joueurs par jour', help: 'dau', sub: 'Nouveaux et déjà venus' },
            waitOr(g, 'nouv', nouv.some((x) => x.p.length) ? versus('nouv', nouv, n) : null),
          ),
          h(
            'div',
            { class: 'cols', key: 'c1' },
            card(
              { key: 'play', icon: 'timer', title: 'Temps de jeu moyen', help: 'play', sub: 'Par joueur et par jour' },
              waitOr(g, 'play', line(g, 'play')),
            ),
            card(
              {
                key: 'len',
                icon: 'clock',
                title: 'Durée d’une session',
                help: 'med',
                sub: 'La médiane dit mieux que la moyenne ce que vit un joueur normal',
              },
              waitOr(
                g,
                'len',
                len.length
                  ? chart({
                      h: 210,
                      fmt: mins,
                      axis: minAxis,
                      series: [
                        { id: 'len', name: 'Moyenne', color: C.blue, p: len },
                        { id: 'med', name: 'Médiane', color: C.violet, p: med },
                      ],
                    })
                  : null,
              ),
            ),
          ),
          h(
            'div',
            { class: 'cols', key: 'c2' },
            firstCard(g),
            card(
              { key: 'peak', icon: 'activity', title: 'Pic de joueurs', help: 'peak', sub: 'Le plus grand nombre en même temps, chaque jour' },
              waitOr(
                g,
                'peakD',
                pts(g, 'peakD').length
                  ? solo(curve(g, 'peak', Math.min(27, n), true), 'Pic', C.blue, int, {
                      whole: true,
                      dom: [(today() - Math.min(27, n)) * DAY, today() * DAY],
                    })
                  : null,
              ),
            ),
          ),
          h(
            'div',
            { class: 'cols', key: 'c3' },
            card(
              { key: 'plat', icon: 'phone', title: 'Sur quel appareil', sub: '30 derniers jours' },
              waitOr(g, 'plat', plat.length ? versus('plat', plat, 30) : null),
            ),
            card(
              { key: 'pays', icon: 'globe', title: 'Dans quels pays', sub: '7 derniers jours publiés' },
              waitOr(g, 'pays', pays.length ? hbars(pays.slice(0, 8), short) : null),
            ),
          ),
        ]),
  ];
}
// Le même écran sur 24 heures : tout ce que Roblox ou le script donnent heure par heure.
function joueurs24(g, pays) {
  return [
    card(
      { key: 'h', icon: 'joueurs', title: 'Joueurs en jeu, 24 dernières heures', help: 'ccu', sub: 'En pointillés : les 24 heures d’avant' },
      panel(g, 'ccu', 'h24', '', { h: 250 }),
    ),
    h(
      'div',
      { class: 'cols', key: 'c1' },
      dayCard(g, 'play', 'Temps de jeu moyen', 'timer'),
      card(
        { key: 'med', icon: 'clock', title: 'Session médiane', help: 'medroblox', sub: 'Une session sur deux dure plus longtemps que ça' },
        panel(g, 'med', 'h24', '', { h: 210 }),
      ),
    ),
    h(
      'div',
      { class: 'cols', key: 'c2' },
      card(
        { key: 'plat', icon: 'phone', title: 'Sur quel appareil', sub: 'Joueurs en jeu, 24 dernières heures' },
        panel(g, 'ccu', 'h24', 'Platform', { h: 220 }),
      ),
      card(
        { key: 'ver', icon: 'layers', title: 'Sur quelle version du jeu', sub: 'Après une mise à jour, les anciens serveurs gardent l’ancien code' },
        panel(g, 'ccu', 'h24', 'PlaceVersion', { h: 220 }),
      ),
    ),
    h(
      'div',
      { class: 'cols', key: 'c3' },
      firstCard(g),
      card(
        { key: 'pays', icon: 'globe', title: 'Dans quels pays', sub: '7 derniers jours publiés' },
        waitOr(g, 'pays', pays.length ? hbars(pays.slice(0, 8), short) : null),
      ),
    ),
  ];
}

export function retention(g) {
  const src = dress('source', rows(g, 'd1Src')),
    w = rows(g, 'srcNew'),
    end = last(g, 'd1Src');
  const quality = src
    .map((s) => {
      // moyenne sur 14 jours, pesée par le nombre de nouveaux de chaque jour
      const n = w.find((x) => x.id === s.id);
      let a = 0,
        b = 0;
      for (const p of s.p)
        if (p[0] > end - 14 * DAY) {
          const q = n && n.p.find((y) => y[0] === p[0]);
          if (q && q[1]) {
            a += p[1] * q[1];
            b += q[1];
          }
        }
      return { ...s, v: b ? (a / b) * 100 : null, n: b };
    })
    .filter((s) => s.v != null && s.n >= 20)
    .sort((a, b) => b.v - a.v);
  return [
    head('Rétention', 'Est-ce que les nouveaux joueurs reviennent ?'),
    h(
      'div',
      { class: 'grid k3', key: 'k' },
      ['d1', 'd7', 'd30'].map((k) => K(g, k)),
    ),
    H24()
      ? h(
          'div',
          { class: 'cols', key: 'c0' },
          dayCard(g, 'd1', 'Rétention J1, en direct', 'retention'),
          dayCard(g, 'd7', 'Rétention J7, en direct', 'trophy'),
        )
      : null,
    card(
      {
        key: 'heat',
        icon: 'retention',
        title: 'Retour des nouveaux, jour après jour',
        help: 'coh',
        sub: 'Sur 100 nouveaux arrivés ce jour-là, combien reviennent 1, 2, 3… jours plus tard',
      },
      waitOr(g, 'coh', cohorts(g, 14, 10), 'Il faut au moins deux jours de joueurs'),
    ),
    H24()
      ? null
      : h(
          'div',
          { class: 'cols', key: 'c1' },
          card({ key: 'd1', icon: 'retention', title: 'Rétention J1', help: 'd1', sub: 'Par jour d’arrivée' }, waitOr(g, 'd1', line(g, 'd1'))),
          card(
            { key: 'd7', icon: 'trophy', title: 'Rétention J7', help: 'd7', sub: 'Par jour d’arrivée' },
            waitOr(g, 'd7', line(g, 'd7'), 'Il faut une semaine de joueurs'),
          ),
        ),
    h(
      'div',
      { class: 'cols', key: 'c2' },
      firstCard(g),
      card(
        {
          key: 'q',
          icon: 'arrivees',
          title: 'Qui revient le mieux ?',
          sub: 'Rétention J1 selon l’endroit d’où viennent les joueurs, 14 derniers jours',
        },
        waitOr(
          g,
          'd1Src',
          quality.length
            ? hbars(
                quality.map((x) => ({ ...x, sub: `${short(x.n)} nouveaux` })),
                rate,
              )
            : null,
          'Pas assez de nouveaux joueurs par source',
        ),
      ),
    ),
  ];
}

// Robux → dollars : deux taux DevEx existent, Roblox dit lequel s'applique à chaque Robux gagné.
export function devex(g, from, to) {
  const r = rows(g, 'revBal');
  let v = 0,
    known = 0;
  for (const s of r)
    for (const p of s.p)
      if (p[0] >= from * DAY && p[0] <= to * DAY) {
        v += p[1] * (/us.?o?18/i.test(s.id) ? 0.0054 : 0.0038);
        known += p[1];
      }
  const all = span(g, 'rev', from, to).v;
  return all == null ? null : v + Math.max(0, all - known) * 0.0038;
}
// Les Robux des 24 dernières heures, et ceux des 24 heures d'avant.
function last24(g) {
  const end = Math.floor(Date.now() / HOUR) * HOUR,
    sum = (a, b) =>
      pts(g, 'robH')
        .filter((p) => p[0] > a && p[0] <= b)
        .reduce((x, p) => x + p[1], 0);
  return has(g, 'robH') ? { v: sum(end - DAY, end), prev: sum(end - 2 * DAY, end - DAY) } : { v: null };
}
function ventes24(g) {
  const x = last24(g);
  return [
    head('Ventes', 'Ce que ton jeu rapporte, part de Roblox déjà enlevée.'),
    h(
      'div',
      { class: 'grid', key: 't' },
      tile({
        key: 'rev24',
        name: 'Robux gagnés',
        icon: 'ventes',
        color: C.yellow,
        help: 'rev',
        v: x.v,
        fmt: robux,
        tag: delta(x.v, x.prev, 'vs la veille'),
        note: '24 dernières heures',
        go: () => openWin('rob'),
      }),
      tile({
        name: 'Estimation DevEx',
        icon: 'receipt',
        color: C.green,
        help: 'devex',
        v: x.v == null ? null : x.v * 0.0038,
        fmt: usd,
        note: '24 dernières heures',
        go: () => openWin('devex'),
      }),
      T(g, 'pay'),
      T(g, 'arpu'),
    ),
    h('div', { class: 'grid k3', key: 'k' }, K(g, 'cvr'), K(g, 'arppu')),
    card(
      {
        key: 'rev',
        icon: 'ventes',
        title: 'Robux, 24 dernières heures',
        help: 'robjour',
        sub: 'Heure par heure ; en pointillés : les 24 heures d’avant',
      },
      panel(g, 'rob', 's24', '', { h: 250 }),
    ),
    h(
      'div',
      { class: 'cols', key: 'c1' },
      card(
        { key: 'prod', icon: 'cart', title: 'Ce qui se vend le mieux', sub: '24 dernières heures, article par article' },
        panel(g, 'rob', 's24', 'ProductKey', { h: 220, parts: true, text: 'Aucune vente depuis 24 heures.' }),
      ),
      card(
        { key: 'type', icon: 'layers', title: 'Par type de vente', sub: 'Passes, produits, serveurs privés' },
        panel(g, 'rob', 's24', 'ProductType', { h: 220, parts: true, text: 'Aucune vente depuis 24 heures.' }),
      ),
    ),
  ];
}
export function ventes(g) {
  if (H24()) return ventes24(g);
  const n = cfg.range === 60 ? 30 : cfg.range,
    to = today() - 1,
    from = to - n + 1,
    money = devex(g, from, to),
    kind = dress('vente', rows(g, 'revSrc')).filter((x) => x.p.some((p) => p[1] > 0)),
    prod = n > 7 ? 'prod30' : 'prod7';
  return [
    head('Ventes', 'Ce que ton jeu rapporte, part de Roblox déjà enlevée.'),
    h(
      'div',
      { class: 'grid', key: 't' },
      moreTile(g, 'rev', n),
      tile({
        name: 'Estimation DevEx',
        icon: 'receipt',
        color: C.green,
        help: 'devex',
        v: money,
        fmt: usd,
        note: `${n} derniers jours`,
        go: () => openWin('devex'),
      }),
      moreTile(g, 'pay', n),
      moreTile(g, 'arpu', n),
    ),
    h('div', { class: 'grid k3', key: 'k' }, kpiCard(g, 'cvr', n), kpiCard(g, 'arppu', n)),
    card(
      { key: 'rev', icon: 'ventes', title: 'Robux par jour', help: 'rev', sub: kind.length ? 'Par type de vente' : '' },
      waitOr(
        g,
        'rev',
        kind.length > 1 && has(g, 'revSrc')
          ? versus('vente', kind, Math.min(30, cfg.range), { fmt: robux })
          : pts(g, 'rev').length
            ? solo(curve(g, 'rev', cfg.range, false), 'Robux', C.yellow, robux)
            : null,
      ),
    ),
    h(
      'div',
      { class: 'cols', key: 'c1' },
      card(
        { key: 'rbh', icon: 'clock', title: 'Robux, aujourd’hui et hier', help: 'robjour', sub: 'Par heure' },
        waitOr(g, 'robH', dayVsDay(g, 'robH', { color: C.yellow, fmt: robux })),
      ),
      card(
        { key: 'prod', icon: 'cart', title: 'Ce qui se vend le mieux', sub: `${n} derniers jours, aujourd’hui compris` },
        waitOr(g, prod, products(g, prod), 'Aucune vente sur cette période'),
      ),
    ),
    h(
      'div',
      { class: 'cols', key: 'c2' },
      card({ key: 'cvr', icon: 'percent', title: 'Taux d’acheteurs', help: 'cvr', sub: 'Sur 100 joueurs du jour' }, waitOr(g, 'cvr', line(g, 'cvr'))),
      card(
        { key: 'pay', icon: 'cart', title: 'Acheteurs par jour', help: 'pay' },
        waitOr(g, 'pay', solo(curve(g, 'pay', cfg.range, false), 'Acheteurs', C.magenta, int, { whole: true })),
      ),
    ),
  ];
}

const lately = (days) => (days === 1 ? 'dernier jour publié' : `${days} derniers jours`);
export function arrivees(g) {
  const days = Math.min(30, cfg.range),
    end = last(g, 'srcNew'),
    tot = (k, id) => {
      const r = rows(g, k).find((x) => x.id === id);
      return r ? r.p.filter((p) => p[0] > end - days * DAY).reduce((a, p) => a + p[1], 0) : 0;
    };
  const d1 = (id) => {
    const r = rows(g, 'd1Src').find((x) => x.id === id),
      w = rows(g, 'srcNew').find((x) => x.id === id);
    let a = 0,
      b = 0;
    if (r && w)
      for (const p of r.p)
        if (p[0] > end - days * DAY) {
          const q = w.p.find((y) => y[0] === p[0]);
          if (q) {
            a += p[1] * q[1];
            b += q[1];
          }
        }
    return b >= 20 ? (a / b) * 100 : null;
  };
  const lines = dress('source', rows(g, 'srcNew'))
    .map((x) => ({
      ...x,
      nw: tot('srcNew', x.id),
      seen: tot('imp', x.id),
      d1: d1(x.id),
      play: (rows(g, 'playSrc').find((y) => y.id === x.id) || { p: [] }).p.reduce((a, p) => p[1], null),
    }))
    .filter((x) => x.nw > 0)
    .sort((a, b) => b.nw - a.nw);
  const sum = (k) =>
      pts(g, k)
        .filter((p) => p[0] > last(g, k) - days * DAY)
        .reduce((a, p) => a + p[1], 0),
    usdAds = sum('adUsd'),
    clicks = sum('adClic'),
    views = sum('adVue'),
    adNew = lines.filter((x) => /sponsor/i.test(x.id)).reduce((a, x) => a + x.nw, 0);
  return [
    head('Arrivées', 'Comment les joueurs trouvent ton jeu, et lesquels restent.'),
    h('div', { class: 'grid k3', key: 'k' }, K(g, 'ptr'), T(g, 'nw')),
    H24()
      ? h(
          'div',
          { class: 'banner slim', key: 'j', style: 'margin-top:12px' },
          icon('info', 19),
          h('div', null, h('b', null, 'Roblox compte les chemins par journée entière : voici le dernier jour publié.')),
        )
      : null,
    pathsCard(g, { key: 'src', title: 'Par où ils arrivent, jour après jour', days: Math.max(7, days), figs: !H24() }),
    card(
      {
        key: 'qual',
        icon: 'trophy',
        title: 'Quel chemin ramène les meilleurs joueurs ?',
        help: 'imp',
        sub: 'Un chemin vaut par ceux qui restent, pas seulement par ceux qui arrivent',
      },
      waitOr(
        g,
        'srcNew',
        lines.length
          ? h(
              'div',
              { class: 'tablewrap', style: 'max-height:none' },
              h(
                'table',
                null,
                h(
                  'thead',
                  null,
                  h(
                    'tr',
                    null,
                    ['Chemin', 'Nouveaux', 'L’ont vu', 'L’ont lancé', 'Reviennent (J1)', 'Temps de jeu'].map((t) => h('th', null, t)),
                  ),
                ),
                h(
                  'tbody',
                  null,
                  lines.map((x) =>
                    h(
                      'tr',
                      { key: x.id },
                      h(
                        'td',
                        null,
                        h('span', {
                          style: `display:inline-block;width:10px;height:10px;border-radius:3.5px;margin-right:8px;background:${x.color}`,
                        }),
                        x.name,
                      ),
                      h('td', null, h('b', null, short(x.nw))),
                      h('td', null, x.seen ? short(x.seen) : '—'),
                      h('td', null, x.seen ? rate((x.nw / x.seen) * 100) : '—'),
                      h('td', null, x.d1 == null ? '—' : rate(x.d1)),
                      h('td', null, x.play == null ? '—' : mins(x.play)),
                    ),
                  ),
                ),
              ),
            )
          : null,
      ),
    ),
    h(
      'div',
      { class: 'cols', key: 'c1' },
      card(
        { key: 'ptr', icon: 'megaphone', title: 'Clics depuis l’accueil', help: 'ptr', sub: 'Sur 100 personnes qui voient ton jeu' },
        waitOr(g, 'ptr', line(g, 'ptr')),
      ),
      card(
        { key: 'ads', icon: 'megaphone', title: 'Publicités', help: 'pub', sub: lately(days) },
        waitOr(
          g,
          'adUsd',
          usdAds > 0 || views > 0
            ? [
                h(
                  'div',
                  { class: 'figs top' },
                  [
                    ['Dépensé', usd(usdAds)],
                    ['Coût d’un nouveau joueur', adNew ? usd(usdAds / adNew) : '—'],
                    ['Affichages', short(views)],
                    ['Clics', views ? `${short(clicks)} · ${rate((clicks / views) * 100)}` : short(clicks)],
                  ].map(([a, b]) => h('div', { class: 'fig' }, h('small', null, a), h('b', null, b))),
                ),
                chart({
                  h: 150,
                  fmt: usd,
                  axis: (v) => `${nf(2).format(v)} $`,
                  series: [
                    {
                      id: 'usd',
                      name: 'Dépense',
                      color: C.orange,
                      area: true,
                      p: filled(pts(g, 'adUsd'), last(g, 'adUsd') - (Math.max(7, days) - 1) * DAY, last(g, 'adUsd')),
                    },
                  ],
                }),
              ]
            : null,
          'Aucune publicité sur cette période',
        ),
      ),
    ),
    card(
      { key: 'part', icon: 'layers', title: 'Part de chaque chemin', sub: `Joueurs du jour, ${lately(days)}` },
      waitOr(g, 'src', sourceBars(g, 'src', days)),
    ),
  ];
}

export function avis(g, game) {
  const v = g.votes,
    x = v[v.length - 1],
    up = x ? x[1] : 0,
    down = x ? x[2] : 0,
    all = up + down,
    share = all ? (up / all) * 100 : null,
    ago = (n) => {
      const y = [...v].reverse().find((q) => q[0] <= today() - n);
      return y || (v.length > 1 ? v[0] : null);
    },
    w = ago(7),
    hist = v.filter((q) => q[1] + q[2] > 0).map((q) => [q[0] * DAY, (q[1] / (q[1] + q[2])) * 100]);
  return [
    h('div', { class: 'ph' }, h('div', null, h('h1', null, 'Avis'), h('p', null, 'Les pouces et les favoris, relevés chaque jour.'))),
    x
      ? h(
          'div',
          { class: 'grid', key: 't' },
          tile({
            name: 'Avis positifs',
            icon: 'avis',
            color: C.green,
            help: 'vote',
            v: share,
            fmt: rate,
            note: `${int(all)} votes`,
            go: () => openWin('vote'),
            tag:
              share == null
                ? null
                : share >= 80
                  ? tag('très bon', 'g', 'check')
                  : share >= 60
                    ? tag('correct', 'w')
                    : tag('à améliorer', 'b', 'fall'),
          }),
          tile({
            name: 'Pouces verts',
            icon: 'avis',
            color: C.green,
            v: up,
            fmt: int,
            note: w ? `+${int(up - w[1])} depuis le ${dayName(w[0])}` : 'premier relevé aujourd’hui',
          }),
          tile({
            name: 'Pouces rouges',
            icon: 'thumbsdown',
            color: C.red,
            v: down,
            fmt: int,
            note: w ? `+${int(down - w[2])} depuis le ${dayName(w[0])}` : 'premier relevé aujourd’hui',
          }),
          tile({
            name: 'Favoris',
            icon: 'heart',
            color: C.magenta,
            v: x[3],
            fmt: int,
            note: w ? `+${int(x[3] - w[3])} depuis le ${dayName(w[0])}` : 'premier relevé aujourd’hui',
          }),
        )
      : h('div', { class: 'grid' }, skeleton(4)),
    card(
      {
        key: 'h',
        icon: 'curve',
        title: 'Avis positifs, jour après jour',
        help: 'vote',
        sub: 'Relevé par l’appli : Roblox ne garde pas l’historique',
      },
      hist.length > 1
        ? chart({
            h: 210,
            max: 100,
            fmt: rate,
            axis: (n) => `${Math.round(n)} %`,
            series: [{ id: 'v', name: 'Avis positifs', color: C.green, p: hist, area: true }],
          })
        : empty('day', 'La courbe commence aujourd’hui', 'Un point sera ajouté chaque jour où tu ouvres l’appli.'),
    ),
    card(
      { key: 'm', icon: 'user', title: 'Les messages des joueurs' },
      h(
        'p',
        { class: 'note' },
        'Roblox garde les messages écrits par les joueurs sur sa propre page et ne permet pas à une application de les lire.',
      ),
      h(
        'div',
        { class: 'btns' },
        btn('Ouvrir la page des messages', () => openLink(`https://create.roblox.com/dashboard/creations/experiences/${game.universeId}/feedback`), {
          kind: 'ghost',
          icon: 'out',
        }),
      ),
    ),
  ];
}

// ---------- Funnels ----------
const EVENT_PROMPT = `Ajoute au jeu un suivi des étapes importantes avec AnalyticsService, le service officiel de Roblox, côté serveur seulement.

1. Le funnel de la première partie : AnalyticsService:LogOnboardingFunnelStepEvent(player, numéro, nom) pour chaque étape, dans l'ordre (arrivée, tutoriel commencé, tutoriel fini, première partie finie, première récompense). Chaque étape n'est envoyée qu'une fois par joueur, et seulement pour un joueur qui vient pour la première fois.
2. Un funnel de la boutique : AnalyticsService:LogFunnelStepEvent(player, "Boutique", idDeSession, numéro, nom) avec boutique ouverte, article regardé, achat proposé, achat fait. Un nouvel idDeSession (HttpService:GenerateGUID) à chaque ouverture de la boutique.
3. Les moments clés : AnalyticsService:LogCustomEvent(player, nom, valeur) pour 5 à 8 événements utiles à notre jeu (partie gagnée, partie perdue, achat refusé, niveau atteint…). Des noms courts et fixes : jamais de pseudo ni de nombre dans le nom.
4. Rien à chaque image ni en boucle : seulement quand l'action se produit.

Propose-moi d'abord la liste des étapes et des événements, puis fais-le. Une fois publié, les chiffres apparaissent chez Roblox après une heure ou deux.`;
const FUNNEL_DAYS = [
  [1, '24 heures'],
  [7, '7 jours'],
  [30, '30 jours'],
];
// Le chemin d'un nouveau joueur, tiré des seuls chiffres de Roblox : rien à installer dans le jeu.
function pathCard(g) {
  const days = cfg.funnel === 30 ? 30 : 7,
    end = last(g, 'srcNew'),
    sum = (k) => rows(g, k).reduce((a, x) => a + x.p.filter((p) => p[0] > end - days * DAY).reduce((b, p) => b + p[1], 0), 0),
    seen = sum('imp'),
    start = sum('srcNew'),
    stay = rows(g, 'first')
      .map((x) => [Number(x.id), x.p.reduce((a, p) => a + p[1], 0)])
      .filter((x) => isFinite(x[0]))
      .sort((a, b) => a[0] - b[0]),
    at = (t) => {
      const x = stay.find((q) => q[0] === t);
      return x && stay[0][1] ? x[1] / stay[0][1] : null;
    },
    d1 = span(g, 'd1', dayOf(end) - days, dayOf(end)).v,
    d7 = span(g, 'd7', dayOf(end) - days - 7, dayOf(end)).v;
  const steps = [
    { id: 'a', name: 'Lance ton jeu', v: start },
    ...[
      [30, 'Reste 30 secondes'],
      [60, 'Reste 1 minute'],
      [180, 'Reste 3 minutes'],
      [300, 'Reste 5 minutes'],
      [600, 'Reste 10 minutes'],
    ].map(([t, name]) => ({ id: 't' + t, name, v: at(t) == null ? null : start * at(t) })),
  ].filter((x) => x.v != null);
  return card(
    {
      key: 'path',
      icon: 'arrivees',
      title: 'Le parcours d’un nouveau joueur',
      help: 'path',
      sub: end ? `Du ${dayName(dayOf(end) - days + 1)} au ${dayName(dayOf(end))}, d’après Roblox` : 'D’après Roblox',
    },
    waitOr(
      g,
      'srcNew',
      start
        ? [
            seen
              ? h(
                  'div',
                  { class: 'figs top' },
                  h('div', { class: 'fig' }, h('small', null, 'Ont vu ton jeu'), h('b', null, short(seen))),
                  h('div', { class: 'fig' }, h('small', null, 'L’ont lancé'), h('b', null, `${rate((start / seen) * 100)}`)),
                  h('div', { class: 'fig' }, h('small', null, 'Nouveaux joueurs'), h('b', null, short(start))),
                )
              : null,
            funnelBars(steps, { fmt: short }),
            h(
              'div',
              { class: 'sub' },
              h('h4', null, 'Et ensuite ?'),
              h(
                'div',
                { class: 'figs' },
                h('div', { class: 'fig' }, h('small', null, 'Reviennent le lendemain', help('d1')), h('b', null, rate(d1))),
                h('div', { class: 'fig' }, h('small', null, 'Reviennent 7 jours après', help('d7')), h('b', null, rate(d7))),
              ),
            ),
          ]
        : null,
      'Aucun nouveau joueur sur cette période',
    ),
  );
}
function gameFunnel(g, f) {
  const x = funnel(g, f.value, cfg.funnel) || { steps: [], rate: [] },
    s = x.steps,
    lossOf = (i) => (s[i - 1].v ? 1 - s[i].v / s[i - 1].v : 0),
    worst = s.length > 1 ? s.slice(1).reduce((a, _, i) => (lossOf(i + 1) > lossOf(a) ? i + 1 : a), 1) : 0,
    ends = s.length > 1 && s[0].v ? (s[s.length - 1].v / s[0].v) * 100 : null;
  return card(
    {
      key: 'f' + f.value,
      icon: 'funnels',
      title: f.name,
      help: 'funnel',
      sub: x.at ? `${s.length} étapes, envoyées par ton jeu · mis à jour ${ago(x.at)}` : 'Chargement…',
    },
    s.length
      ? [
          h(
            'div',
            { class: 'figs top' },
            h('div', { class: 'fig' }, h('small', null, 'Joueurs suivis'), h('b', null, short(s[0].v))),
            h('div', { class: 'fig' }, h('small', null, 'Vont au bout'), h('b', null, ends == null ? '—' : rate(ends))),
            worst
              ? h(
                  'div',
                  { class: 'fig wide' },
                  h('small', null, 'Plus grosse perte'),
                  h('b', null, s[worst].name),
                  h('small', null, `−${rate(lossOf(worst) * 100)}`),
                )
              : null,
          ),
          funnelBars(s, { fmt: short }),
          x.rate && x.rate.length > 2
            ? h(
                'div',
                { class: 'sub' },
                h('h4', null, 'Vont au bout, jour après jour'),
                chart({
                  h: 170,
                  fmt: rate,
                  axis: (v) => `${nf(1).format(v)} %`,
                  series: [{ id: 'r', name: 'Vont au bout', color: C.blue, p: x.rate, area: true }],
                }),
              )
            : null,
        ]
      : x.at
        ? empty('funnels', 'Personne sur cette période', 'Choisis une période plus longue.')
        : skeleton(1, 'tall'),
  );
}
export function funnels(g) {
  const names = (g.fn && g.fn.names) || [],
    known = g.fn && g.fn.at,
    e = g.ev,
    list = e ? e.names : [];
  return [
    head(
      'Funnels',
      'À quelle étape tu perds tes joueurs.',
      seg(
        cfg.funnel,
        FUNNEL_DAYS,
        (v) => {
          setCfg('funnel', v);
          redraw();
        },
        'Période',
      ),
    ),
    ...names.map((f) => gameFunnel(g, f)),
    !known
      ? card({ key: 'wait', icon: 'funnels', title: 'Funnels de ton jeu', sub: 'Lecture chez Roblox…' }, h('div', { class: 'skel tall' }))
      : null,
    known && !names.length
      ? card(
          { key: 'none', icon: 'funnels', title: 'Ton jeu n’envoie pas encore ses étapes', sub: 'Roblox ne connaît aucun funnel pour ce jeu' },
          h(
            'p',
            { class: 'note' },
            'Un funnel montre à quelle étape les joueurs abandonnent : tutoriel, première partie, boutique… Ton IA peut l’ajouter avec ce texte. Le parcours ci-dessous, lui, marche déjà sans rien installer.',
          ),
          h('div', { class: 'btns' }, copyBtn('Copier le texte pour mon IA', EVENT_PROMPT)),
        )
      : null,
    pathCard(g),
    list.length
      ? h(
          'div',
          { class: 'grid', key: 'ev' },
          list.map((n) => {
            const p = (e.counts || {})[n] || [],
              sum = p.slice(-7).reduce((a, q) => a + q[1], 0),
              old = p.slice(-14, -7).reduce((a, q) => a + q[1], 0);
            return tile({
              key: n,
              name: n,
              icon: 'mesure',
              color: C.aqua,
              help: 'event',
              v: p.length ? sum : null,
              fmt: short,
              tag: delta(sum, old || null, null, { neutral: true }),
              note: 'événement du jeu, 7 derniers jours',
              go: () => openWin('ev:' + n),
              spark: p.length > 2 ? spark(p, C.aqua) : null,
            });
          }),
        )
      : null,
    names.length || list.length
      ? card(
          { key: 'p', icon: 'bot', title: 'Suivre d’autres étapes', sub: 'Un texte prêt à donner à ton IA : première partie, boutique, événements' },
          h('div', { class: 'btns' }, copyBtn('Copier le texte', EVENT_PROMPT, { kind: 'ghost' })),
        )
      : null,
  ];
}

// ---------- Algorithme : ce que l'accueil de Roblox regarde ----------
const jours = (v) => (v == null ? '—' : `${nf(v < 0.1 ? 3 : 2).format(v)} j`),
  fois = (v) => (v == null ? '—' : nf(v < 0.1 ? 3 : 2).format(v)),
  rob = (v) => (v == null ? '—' : `${nf(v < 1 ? 2 : 1).format(v)} R$`);
export const SIGNALS = [
  { k: 'ptr', name: 'Clics', sub: 'lancent le jeu après l’avoir vu', icon: 'megaphone', fmt: pct, f: 100, points: true, color: C.orange },
  { k: 's60', name: 'Partis avant 1 minute', sub: 'à la première partie', icon: 'bounce', fmt: pct, f: 100, points: true, color: C.red },
  {
    k: 's180',
    name: 'Partis entre 1 et 3 minutes',
    sub: 'à la première partie ; Roblox ne donne pas de repère',
    icon: 'bounce',
    fmt: pct,
    f: 100,
    points: true,
    color: C.red,
  },
  { k: 'sPt1', name: 'Temps de jeu, 1er jour', sub: 'par joueur', icon: 'timer', fmt: mins, axis: minAxis, color: C.blue },
  { k: 'sPt7', name: 'Temps de jeu, jours 2 à 7', sub: 'par joueur, en tout', icon: 'timer', fmt: mins, axis: minAxis, color: C.blue },
  { k: 'sPt28', name: 'Temps de jeu, jours 8 à 28', sub: 'par joueur, en tout', icon: 'timer', fmt: mins, axis: minAxis, color: C.blue },
  { k: 'sPd7', name: 'Jours joués, jours 2 à 7', sub: 'par joueur, 6 au plus', icon: 'day', fmt: jours, color: C.aqua },
  { k: 'sPd28', name: 'Jours joués, jours 8 à 28', sub: 'par joueur, 21 au plus', icon: 'day', fmt: jours, color: C.aqua },
  { k: 'sQp1', name: 'Vraies parties, 1er jour', more: true, fmt: fois },
  { k: 'sQp7', name: 'Vraies parties, jours 2 à 7', more: true, fmt: fois },
  { k: 'sQp28', name: 'Vraies parties, jours 8 à 28', more: true, fmt: fois },
  { k: 'sCo1', name: 'Jours entre amis, 1er jour', more: true, fmt: jours },
  { k: 'sCo7', name: 'Jours entre amis, jours 2 à 7', more: true, fmt: jours },
  { k: 'sCo28', name: 'Jours entre amis, jours 8 à 28', more: true, fmt: jours },
  { k: 'sRb1', name: 'Robux dépensés, 1er jour', more: true, fmt: rob },
  { k: 'sRb7', name: 'Robux dépensés, jours 2 à 7', more: true, fmt: rob },
  { k: 'sRb28', name: 'Robux dépensés, jours 8 à 28', more: true, fmt: rob },
];
// Moyenne des 7 dernières journées publiées, pesée par le nombre de joueurs venus de l'accueil.
export function signalOf(g, x) {
  const p = pts(g, x.k),
    w = new Map(pts(g, 'hPlay').map((q) => [q[0], q[1]])),
    end = last(g, x.k),
    mean = (from, to) => {
      let a = 0,
        b = 0;
      for (const [t, v] of p)
        if (t > from && t <= to) {
          const n = w.get(t) || 0;
          a += v * n;
          b += n;
        }
      return b ? { v: (a / b) * (x.f || 1), n: b } : null;
    };
  if (!end) return null;
  const now = mean(end - 7 * DAY, end),
    old = mean(end - 14 * DAY, end - 7 * DAY),
    m = markOf(g.bm[x.k], dayOf(end) - 6, dayOf(end));
  return now && { ...now, old: old && old.v, end, r: judge(now.v, m && { ...m, mid: m.mid * (x.f || 1), top: m.top * (x.f || 1) }) };
}
export function algo(g) {
  const all = SIGNALS.map((x) => ({ x, s: signalOf(g, x) })),
    top = all.filter((q) => !q.x.more),
    more7 = all.filter((q) => q.x.more),
    imp = pts(g, 'hImp'),
    end = last(g, 'hImp'),
    sum = (from, to, k) =>
      pts(g, k)
        .filter((p) => p[0] > from && p[0] <= to)
        .reduce((a, p) => a + p[1], 0),
    seen = sum(end - 7 * DAY, end, 'hImp'),
    before = sum(end - 14 * DAY, end - 7 * DAY, 'hImp'),
    plays = sum(end - 7 * DAY, end, 'hPlay'),
    ranked = top.filter((q) => q.s && q.s.r),
    good = ranked.filter((q) => q.s.r.good).length;
  const signalCard = ({ x, s }) =>
    h(
      'button',
      {
        class: 'tile kpi rise link' + (s && s.r ? ` lv${s.r.lv.id}` : ''),
        key: x.k,
        type: 'button',
        onclick: () => openWin(x.k === 'ptr' ? 'ptr' : 's:' + x.k),
      },
      h(
        'div',
        { class: 'tl' },
        h('span', { class: 'ti', style: `--c:${x.color}` }, icon(x.icon, 15)),
        h('span', { class: 'tn' }, x.name),
        h('span', { class: 'grow' }),
        help(x.k),
      ),
      h(
        'div',
        { class: 'tv' },
        h('b', { class: s ? '' : 'none' }, s ? x.fmt(s.v) : '—'),
        s ? delta(s.v, s.old, null, { bad: x.k === 's60' || x.k === 's180' }) : null,
        s && s.n < 100 ? tag('peu de données', 'dash') : null,
      ),
      h('div', { class: 'td' }, s ? x.sub : has(g, x.k) ? 'pas encore assez de joueurs venus de l’accueil' : 'en attente de Roblox…'),
      s && s.r
        ? h('div', { class: 'vd' }, mark(s.r), gauge(s.r, x.fmt), h('p', { class: 'vt' }, phrase(s.r), h('span', null, toNext(s.r, x.fmt, x.points))))
        : null,
    );
  return [
    head(
      'Algorithme',
      'Ce que Roblox regarde pour montrer ton jeu sur l’accueil. Seuls les joueurs venus de l’accueil comptent, pas ceux des pubs.',
      h('span'),
    ),
    card(
      {
        key: 'imp',
        icon: 'algo',
        title: 'L’accueil montre-t-il ton jeu ?',
        help: 'algo',
        sub: end ? `Dernier jour publié : ${dayName(dayOf(end))}` : 'Personnes à qui Roblox l’a proposé',
      },
      waitOr(
        g,
        'hImp',
        imp.some((p) => p[1] > 0)
          ? [
              h(
                'div',
                { class: 'figs top' },
                h('div', { class: 'fig' }, h('small', null, 'L’ont vu, 7 jours'), h('b', null, short(seen)), delta(seen, before)),
                h('div', { class: 'fig' }, h('small', null, 'L’ont lancé'), h('b', null, short(plays))),
                ranked.length
                  ? h('div', { class: 'fig' }, h('small', null, 'Signaux au-dessus de 50 %'), h('b', null, `${good} sur ${ranked.length}`))
                  : null,
              ),
              chart({
                h: 190,
                fmt: int,
                axis: short,
                series: [{ id: 'i', name: 'Personnes qui l’ont vu', color: C.blue, area: true, p: filled(imp, end - 29 * DAY, end) }],
              }),
            ]
          : null,
        'L’accueil ne montre pas encore ton jeu. Il lui faut une miniature à toi et quelques joueurs qui restent.',
      ),
    ),
    h('div', { class: 'st', key: 's1' }, 'Les signaux les plus importants'),
    h('div', { class: 'grid k3', key: 'top' }, top.map(signalCard)),
    h('div', { class: 'st', key: 's2' }, 'Les signaux qui comptent aussi'),
    card(
      {
        key: 'more',
        icon: 'layers',
        title: 'Parties, amis et achats',
        sub: 'Moyenne par joueur venu de l’accueil, 7 derniers jours publiés',
        help: 'algo2',
      },
      h(
        'div',
        { class: 'tablewrap sig', style: 'max-height:none' },
        h(
          'table',
          null,
          h(
            'thead',
            null,
            h('tr', null, h('th', null, 'Signal'), h('th', null, 'Ton jeu'), h('th', null, '50 %'), h('th', null, 'Top 10 %'), h('th', null, '')),
          ),
          h(
            'tbody',
            null,
            more7.map(({ x, s }) =>
              h(
                'tr',
                { key: x.k },
                h('td', null, x.name, s && s.r ? h('div', { class: 'under' }, mark(s.r)) : null),
                h('td', null, h('b', null, s ? x.fmt(s.v) : '—')),
                h('td', { class: 'mu' }, s && s.r ? x.fmt(s.r.mid) : '—'),
                h('td', { class: 'mu' }, s && s.r ? x.fmt(s.r.top) : '—'),
                h('td', null, s && s.r ? mark(s.r) : ''),
              ),
            ),
          ),
        ),
      ),
    ),
    h(
      'p',
      { class: 'note', key: 'n', style: 'margin-top:14px' },
      'Les repères servent à comparer : Roblox dit qu’ils ne changent rien à ses recommandations.',
    ),
  ];
}
