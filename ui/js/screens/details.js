// Les écrans de détail : joueurs, rétention, ventes, arrivées, avis, événements du jeu.
import { h } from '../core/dom.js';
import { icon } from '../ui/icons.js';
import { card, tile, seg, tag, btn, copyBtn, hbars, empty, help, delta, skeleton } from '../ui/parts.js';
import { chart, spark, C } from '../ui/chart.js';
import { dress, country } from '../ui/names.js';
import { cfg, setCfg } from '../core/store.js';
import { redraw } from '../core/nav.js';
import { openLink } from '../core/bridge.js';
import { DAY, today, dayName, int, short, mins, secs, pct, robux, usd, nf } from '../core/format.js';
import { pts, rows, has, last } from '../data/roblox.js';
import { curve, span, lagOf } from '../data/day.js';
import { rank } from '../data/bench.js';
import { infoOf, kpiCard, moreTile, dayVsDay, cohorts, sourceBars, products, waitOr, figure } from './resume.js';

const head = (title, text, right) =>
  h(
    'div',
    { class: 'ph' },
    h('div', null, h('h1', null, title), h('p', null, text)),
    right ||
      seg(
        cfg.range,
        [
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
// Courbe jour par jour d'un chiffre, avec le repère des 50 % quand il existe.
function line(g, k, o = {}) {
  const m = infoOf(k),
    p = curve(g, k, cfg.range + lagOf(k), false),
    v = p.length ? p[p.length - 1][1] : null,
    r = v == null ? null : rank(g, k, 1, v);
  return p.length
    ? chart({
        h: 210,
        fmt: m.fmt,
        axis: m.fmt === mins ? minAxis : m.fmt,
        refs: r ? [{ v: r.p50, name: '50 %' }] : [],
        series: [{ id: k, name: m.name, color: m.color, p, area: true }],
        ...o,
      })
    : null;
}
const bars = (p, name, color, fmt, o = {}) =>
  chart({
    type: 'bars',
    h: 210,
    slots: cfg.range,
    dom: [(today() - cfg.range) * DAY, (today() - 1) * DAY],
    fmt,
    axis: short,
    series: [{ id: name, name, color, p }],
    ...o,
  });
const stack = (list, days, o = {}) =>
  chart({
    type: 'stack',
    h: 230,
    slots: days,
    dom: [(today() - days) * DAY, (today() - 1) * DAY],
    fmt: short,
    axis: short,
    series: list.map((x) => ({ id: x.id, name: x.name, color: x.color, p: x.p.filter((p) => p[0] >= (today() - days) * DAY) })),
    ...o,
  });
const four = (g, keys, n) =>
  h(
    'div',
    { class: 'figs c4' },
    keys.map((k) => {
      const m = infoOf(k),
        x = figure(g, k, n);
      return h('div', { class: 'fig', key: k }, h('small', null, m.name, help(k)), h('b', null, m.fmt(x.v)), delta(x.v, x.prev));
    }),
  );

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
      ['dau', 'nw', 'ses', 'play', 'len', 'med', 'mau', 'stick'].map((k) => moreTile(g, k, n === 60 ? 30 : n)),
    ),
    card(
      { key: 'dau', icon: 'joueurs', title: 'Joueurs par jour', help: 'dau', sub: 'Nouveaux et déjà venus' },
      waitOr(g, 'nouv', nouv.some((x) => x.p.length) ? stack(nouv, n) : null),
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
            ? bars(curve(g, 'peak', Math.min(27, n), true), 'Pic', C.blue, int, {
                slots: Math.min(28, n + 1),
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
        waitOr(g, 'plat', plat.length ? stack(plat, 30) : null),
      ),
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
      kpiCard(g, 'd1', cfg.range === 60 ? 30 : cfg.range, { still: true }),
      kpiCard(g, 'd7', cfg.range === 60 ? 30 : cfg.range, { still: true }),
      kpiCard(g, 'd30', cfg.range === 60 ? 30 : cfg.range, { still: true }),
    ),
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
    h(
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
export function ventes(g) {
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
      tile({ name: 'Estimation DevEx', icon: 'receipt', color: C.green, help: 'devex', v: money, fmt: usd, note: `${n} derniers jours` }),
      moreTile(g, 'pay', n),
      moreTile(g, 'arpu', n),
    ),
    h('div', { class: 'grid k3', key: 'k' }, kpiCard(g, 'cvr', n, { still: true }), kpiCard(g, 'arppu', n, { still: true })),
    card(
      { key: 'rev', icon: 'ventes', title: 'Robux par jour', help: 'rev', sub: kind.length ? 'Par type de vente' : '' },
      waitOr(
        g,
        'rev',
        kind.length > 1 && has(g, 'revSrc')
          ? stack(kind, Math.min(30, cfg.range), { fmt: robux })
          : pts(g, 'rev').length
            ? bars(curve(g, 'rev', cfg.range, false), 'Robux', C.yellow, robux)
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
        waitOr(g, 'pay', bars(curve(g, 'pay', cfg.range, false), 'Acheteurs', C.magenta, int, { whole: true })),
      ),
    ),
  ];
}

export function arrivees(g) {
  const days = Math.min(30, cfg.range),
    src = dress('source', rows(g, 'src')),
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
    h(
      'div',
      { class: 'grid k3', key: 'k' },
      kpiCard(g, 'ptr', cfg.range === 60 ? 30 : cfg.range, { still: true }),
      moreTile(g, 'nw', cfg.range === 60 ? 30 : cfg.range),
    ),
    card(
      { key: 'src', icon: 'arrivees', title: 'Joueurs par jour, selon leur chemin', help: 'src', sub: `${days} derniers jours` },
      waitOr(g, 'src', src.length ? stack(src, days) : null),
    ),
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
        { key: 'ads', icon: 'megaphone', title: 'Publicités', help: 'pub', sub: `${days} derniers jours` },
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
                  type: 'bars',
                  h: 150,
                  slots: days,
                  dom: [(today() - days) * DAY, (today() - 1) * DAY],
                  fmt: usd,
                  axis: (v) => `${nf(2).format(v)} $`,
                  series: [{ id: 'usd', name: 'Dépense', color: C.orange, p: pts(g, 'adUsd').filter((p) => p[0] >= (today() - days) * DAY) }],
                }),
              ]
            : null,
          'Aucune publicité sur cette période',
        ),
      ),
    ),
    card(
      { key: 'part', icon: 'layers', title: 'Part de chaque chemin', sub: `Joueurs du jour, ${days} derniers jours` },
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

const EVENT_PROMPT = `Ajoute au jeu un suivi des étapes importantes avec AnalyticsService, le service officiel de Roblox, côté serveur seulement.

1. L'entonnoir de la première partie : AnalyticsService:LogOnboardingFunnelStepEvent(player, numéro, nom) pour chaque étape, dans l'ordre (arrivée, tutoriel commencé, tutoriel fini, première partie finie, première récompense). Chaque étape n'est envoyée qu'une fois par joueur.
2. Les moments clés : AnalyticsService:LogCustomEvent(player, nom, valeur) pour 5 à 8 événements utiles à notre jeu (partie gagnée, partie perdue, boutique ouverte, achat refusé, niveau atteint…). Des noms courts et fixes : jamais de pseudo ni de nombre dans le nom.
3. Rien à chaque image ni en boucle : seulement quand l'action se produit.

Propose-moi d'abord la liste des étapes et des événements, puis fais-le. Quand c'est publié, les chiffres apparaissent chez Roblox le lendemain.`;
export function mesure(g) {
  const e = g.ev,
    wait = !g.evAt,
    names = e ? e.names : [],
    funnels = e ? Object.entries(e.funnels || {}) : [];
  return [
    h(
      'div',
      { class: 'ph' },
      h('div', null, h('h1', null, 'Sur mesure'), h('p', null, 'Les étapes et les événements que ton jeu envoie lui-même à Roblox.')),
    ),
    wait ? h('div', { class: 'grid' }, skeleton(4)) : null,
    ...funnels.map(([name, steps]) => {
      const top = Math.max(1, ...steps.map((s) => s.v));
      return card(
        { key: 'f' + name, icon: 'layers', title: name, sub: 'Combien de joueurs arrivent à chaque étape, 7 derniers jours publiés' },
        hbars(
          steps.map((s, i) => ({
            id: s.id,
            name: s.name,
            v: s.v,
            color: C.blue,
            right: rate((s.v / top) * 100),
            sub: i && steps[i - 1].v ? `${rate(100 - (s.v / steps[i - 1].v) * 100)} partis depuis l’étape d’avant` : '',
          })),
          short,
        ),
      );
    }),
    names.length
      ? h(
          'div',
          { class: 'grid', key: 'ev' },
          names.map((n) => {
            const p = (e.counts || {})[n] || [],
              sum = p.slice(-7).reduce((a, q) => a + q[1], 0),
              old = p.slice(-14, -7).reduce((a, q) => a + q[1], 0);
            return tile({
              key: n,
              name: n,
              icon: 'mesure',
              color: C.aqua,
              v: p.length ? sum : null,
              fmt: short,
              tag: delta(sum, old || null, null, { neutral: true }),
              note: '7 derniers jours',
              spark: p.length > 2 ? spark(p, C.aqua) : null,
            });
          }),
        )
      : null,
    !wait && !names.length && !funnels.length
      ? card(
          { key: 'none', icon: 'mesure', title: 'Ton jeu n’envoie pas encore d’événements' },
          h(
            'p',
            { class: 'note' },
            'C’est ce qui montre à quelle étape les joueurs abandonnent : tutoriel, première partie, boutique… Donne ce texte à ton IA pour l’ajouter.',
          ),
          h('div', { class: 'btns' }, copyBtn('Copier le texte pour mon IA', EVENT_PROMPT)),
        )
      : null,
    names.length || funnels.length
      ? card(
          { key: 'p', icon: 'bot', title: 'En ajouter d’autres' },
          h('p', { class: 'note' }, 'Un texte prêt à donner à ton IA pour suivre d’autres étapes.'),
          h('div', { class: 'btns' }, copyBtn('Copier le texte', EVENT_PROMPT, { kind: 'ghost' })),
        )
      : null,
  ];
}
