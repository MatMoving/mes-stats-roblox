// Résumé : les six chiffres qui comptent face aux autres jeux, le bilan de la journée, puis l'essentiel de chaque sujet.
import { h, num } from '../core/dom.js';
import { icon } from '../ui/icons.js';
import { card, tile, seg, source, tag, delta, help, btn, copyBtn, hbars, gauge, skeleton, empty } from '../ui/parts.js';
import { chart, spark, C } from '../ui/chart.js';
import { dress } from '../ui/names.js';
import { cfg, setCfg } from '../core/store.js';
import { S, redraw, openPage, go } from '../core/nav.js';
import { DAY, HOUR, today, dayName, dayLong, closeHour, int, short, mins, secs, pct, robux, nf, left } from '../core/format.js';
import { pts, rows, has, last } from '../data/roblox.js';
import { kpi, val, curve, report, covered, comeback, lagOf, thin } from '../data/day.js';
import { rank, verdict, week } from '../data/bench.js';
import { playersNow, isLive } from '../data/live.js';

export const KEYS = {
  play: { name: 'Temps de jeu moyen', icon: 'timer', fmt: mins, page: 'joueurs', color: C.blue },
  d1: { name: 'Rétention J1', icon: 'retention', fmt: pct, page: 'retention', color: C.aqua },
  d7: { name: 'Rétention J7', icon: 'trophy', fmt: pct, page: 'retention', color: C.green },
  cvr: { name: 'Taux d’acheteurs', icon: 'percent', fmt: pct, page: 'ventes', color: C.magenta },
  arppu: {
    name: 'Robux par acheteur',
    icon: 'receipt',
    fmt: (v) => robux(v == null ? v : v < 100 ? Math.round(v * 10) / 10 : v),
    page: 'ventes',
    color: C.yellow,
  },
  ptr: { name: 'Clics depuis l’accueil', icon: 'megaphone', fmt: pct, page: 'arrivees', color: C.orange },
};
export const MORE = {
  dau: { name: 'Joueurs du jour', icon: 'joueurs', fmt: short, color: C.blue },
  nw: { name: 'Nouveaux joueurs', icon: 'spark', fmt: short, color: C.aqua },
  ses: { name: 'Sessions', icon: 'play', fmt: short, color: C.violet },
  med: { name: 'Session médiane', icon: 'clock', fmt: secs, color: C.violet },
  len: { name: 'Session moyenne', icon: 'timer', fmt: mins, color: C.violet },
  rev: { name: 'Robux gagnés', icon: 'ventes', fmt: robux, color: C.yellow },
  pay: { name: 'Acheteurs', icon: 'cart', fmt: int, color: C.magenta },
  peak: { name: 'Pic de joueurs', icon: 'activity', fmt: int, color: C.blue },
  d30: { name: 'Rétention J30', icon: 'trophy', fmt: pct, color: C.green },
  arpu: { name: 'Robux par joueur', icon: 'ventes', fmt: (v) => (v == null ? '—' : nf(2).format(v) + ' R$'), color: C.yellow },
  bounce: { name: 'Partis en moins d’une minute', icon: 'bounce', fmt: pct, color: C.red },
  ret: { name: 'Joueurs qui reviennent', icon: 'retention', fmt: short, color: C.violet },
  mau: { name: 'Joueurs du mois', icon: 'day', fmt: short, color: C.blue },
  stick: { name: 'Fidélité', icon: 'heart', fmt: pct, color: C.aqua },
};
export const infoOf = (k) => KEYS[k] || MORE[k];
export const BEFORE = { 1: 'vs la veille', 7: 'vs les 7 jours d’avant', 30: 'vs les 30 jours d’avant', 60: 'vs les 60 jours d’avant' };

// Un chiffre sur une période. Sur 7 jours, la moyenne publiée par Roblox passe devant la nôtre.
export function figure(g, k, period) {
  const x = kpi(g, k, period),
    w = period === 7 ? week(g, k) : null;
  return w && x.src !== 'appli' && !x.app ? { ...x, v: w.v, src: 'roblox' } : x;
}
// Quels jours ce chiffre couvre-t-il ?
export function when(k, x, period) {
  if (x.from == null) return '';
  const lag = lagOf(k);
  if (period === 0) return lag ? `nouveaux du ${dayName(x.to)}` : 'depuis minuit UTC';
  if (period === 1) return lag ? `nouveaux du ${dayName(x.to)}` : x.late ? `dernier jour connu : ${dayName(x.to)}` : dayName(x.to);
  return `${lag ? 'nouveaux du ' : ''}${dayName(x.from)} au ${dayName(x.to)}${x.app && x.src === 'roblox' ? `, dont ${x.app} jour${x.app > 1 ? 's' : ''} calculé${x.app > 1 ? 's' : ''}` : ''}`;
}
export function kpiCard(g, k, period, o = {}) {
  const m = infoOf(k),
    x = figure(g, k, period),
    r = x.v == null || period === 0 ? null : rank(g, k, period, x.v),
    text = verdict(r);
  return h(
    o.still ? 'section' : 'button',
    {
      class: 'tile kpi rise' + (o.still ? '' : ' link'),
      key: 'k' + k,
      type: o.still ? null : 'button',
      onclick: o.still ? null : () => openPage(m.page),
    },
    h(
      'div',
      { class: 'tl' },
      h('span', { class: 'ti', style: `--c:${m.color}` }, icon(m.icon, 15)),
      h('span', { class: 'tn' }, m.name),
      h('span', { class: 'grow' }),
      help(k),
    ),
    h(
      'div',
      { class: 'tv' },
      h('b', { class: x.v == null ? 'none' : '' }, num(x.v, m.fmt)),
      delta(x.v, x.prev),
      thin(g, k, x) ? tag('peu de données', 'dash') : null,
    ),
    h(
      'div',
      { class: 'td' },
      x.v == null ? (has(g, k) ? 'pas encore de donnée' : 'en attente de Roblox…') : [source(x.src, true), h('span', null, when(k, x, period))],
    ),
    r
      ? h(
          'div',
          { class: 'vd' },
          tag(text, r.good ? 'g' : 'b', r.good ? 'check' : 'fall'),
          gauge(r, m.fmt),
          h('p', { class: 'vt' }, `Mieux ${r.about ? 'qu’environ' : 'que'} ${r.p} % des ${r.genre}`),
        )
      : null,
  );
}
export function moreTile(g, k, period, o = {}) {
  const m = infoOf(k),
    x = figure(g, k, period),
    c = curve(g, k, 14, false).map((p) => [p[0], p[1]]);
  return tile({
    name: m.name,
    icon: m.icon,
    color: m.color,
    help: k,
    v: x.v,
    fmt: m.fmt,
    tag: [period ? delta(x.v, x.prev, null, { bad: k === 'bounce' }) : null, thin(g, k, x) ? tag('peu de données', 'dash') : null],
    note: x.v == null ? 'pas encore de donnée' : [source(x.src, true), h('span', null, when(k, x, period))],
    spark: c.length > 2 ? spark(c, m.color) : null,
    ...o,
  });
}

// ---------- Bilan de la journée ----------
const same = (a, b) => (b ? Math.abs(a / b - 1) * 100 : a ? 100 : 0);
export function bilanCard(g) {
  const t = today(),
    d = Math.min(t, S.form.day || t - 1),
    r = report(g, d),
    move = (n) => () => {
      S.form.day = Math.max(t - 14, Math.min(t, d + n));
      redraw();
    };
  const late = Date.now() - (d + 1) * DAY,
    install = g.since && !covered(g, d) && d * DAY < g.since;
  const state =
    r.step === 3
      ? 'Confirmé par Roblox. L’écart montre si le calcul de l’appli était juste.'
      : r.step === 2
        ? 'Calculé par l’appli. Les chiffres officiels de Roblox arrivent dans la journée, souvent vers 18 h.'
        : d >= t
          ? `Journée en cours. Le calcul se fait à ${closeHour(d)}, dans ${left((d + 1) * DAY - Date.now())}.`
          : r.late
            ? 'Les serveurs envoient leurs derniers comptes : calcul dans quelques minutes.'
            : install
              ? g.days[d]
                ? 'Le script a été installé en cours de journée : le premier calcul complet est celui du lendemain.'
                : 'Le script n’était pas encore dans le jeu ce jour-là : seuls les chiffres de Roblox seront affichés.'
              : g.since
                ? 'Le script n’a rien envoyé pour cette journée.'
                : 'Il manque le script dans ton jeu : sans lui, il faut attendre les chiffres de Roblox.';
  const steps = [
    [
      'Journée comptée',
      d >= t ? `${Math.round(((Date.now() % DAY) / DAY) * 100)} %` : g.days[d] ? (install ? 'en partie' : 'terminée') : '—',
      d >= t ? ((Date.now() % DAY) / DAY) * 100 : g.days[d] ? (install ? 45 : 100) : 0,
    ],
    [`Calcul à ${closeHour(d)}`, r.app && d < t ? 'fait' : d >= t ? 'à venir' : r.late ? 'dans un instant' : '—', r.app && d < t ? 100 : 0],
    ['Chiffres Roblox', r.off ? 'arrivés' : d >= t ? 'demain vers 18 h' : late < 2 * DAY ? 'en attente' : '—', r.off ? 100 : 0],
  ];
  const lines = r.lines.filter((x) => x.app != null || x.off != null);
  return card(
    {
      key: 'bilan',
      cls: 'bil',
      icon: 'day',
      title: d >= t ? 'La journée en cours' : `Bilan du ${dayName(d)}`,
      help: 'bilan',
      sub: state,
      right: h(
        'div',
        { class: 'btns' },
        h('button', { class: 'ib', type: 'button', 'aria-label': 'Jour d’avant', onclick: move(-1) }, icon('back', 18)),
        h(
          'button',
          {
            class: 'ib',
            type: 'button',
            'aria-label': 'Jour d’après',
            disabled: d >= t,
            style: d >= t ? 'opacity:.3' : '',
            onclick: move(1),
          },
          icon('go', 18),
        ),
      ),
    },
    h(
      'div',
      { class: 'steps3' },
      steps.map(([a, b, w]) => h('div', { class: w >= 100 ? 'done' : '', style: `--w:${w}%` }, h('b', null, a), b)),
    ),
    lines.length
      ? h(
          'div',
          { class: 'tablewrap' },
          h(
            'table',
            null,
            h('thead', null, h('tr', null, h('th', null, 'Chiffre'), h('th', null, 'Appli'), h('th', null, 'Roblox'), h('th', null, 'Écart'))),
            h(
              'tbody',
              null,
              lines.map((x) => {
                const m = infoOf(x.k),
                  e = x.app != null && x.off != null ? same(x.app, x.off) : null;
                return h(
                  'tr',
                  { key: x.k },
                  h('td', null, m.name, lagOf(x.k) ? [' ', h('small', null, `nouveaux du ${dayName(x.d)}`)] : null),
                  h('td', { class: x.app == null ? 'mu' : '' }, x.app == null ? '—' : x.off != null ? m.fmt(x.app) : h('b', null, m.fmt(x.app))),
                  h('td', { class: x.off == null ? 'mu' : '' }, x.off == null ? '…' : h('b', null, m.fmt(x.off))),
                  h('td', { class: 'mu' }, e == null ? '' : e < 0.05 ? 'aucun' : `${nf(1).format(e)} %`),
                );
              }),
            ),
          ),
        )
      : empty(
          'wait',
          'Rien à calculer pour ce jour',
          'Installe le script dans ton jeu : l’appli fera les comptes toute seule à la fin de chaque journée.',
          h(
            'div',
            { class: 'btns' },
            btn('Relier mon jeu', () => go('relier'), { icon: 'link', kind: 'small' }),
          ),
        ),
  );
}

// ---------- Question à poser à son IA, avec les vrais chiffres ----------
const ASK = {
  play: ['Temps de jeu', (v) => `Les joueurs restent ${v} en moyenne. Qu’est-ce qui les fait partir, et que changer en premier ?`],
  d1: ['Retour le lendemain', (v) => `Seulement ${v} des nouveaux reviennent le lendemain. Qu’est-ce qui leur donnerait envie de revenir demain ?`],
  d7: ['Retour après 7 jours', (v) => `${v} des nouveaux reviennent après une semaine. Quel objectif long ajouter pour les garder ?`],
  cvr: ['Plus d’acheteurs', (v) => `${v} des joueurs achètent. Que vendre, et à quel moment de la partie, pour en convaincre plus ?`],
  arppu: ['Panier moyen', (v) => `Un acheteur rapporte ${v}. Quelles offres ajouter sans gêner ceux qui ne paient pas ?`],
  ptr: ['Icône et titre', (v) => `${v} des gens qui voient mon jeu sur l’accueil le lancent. Comment changer l’icône et le titre pour faire mieux ?`],
};
export function askCard(g, game, period) {
  const p = period || 1,
    list = Object.keys(KEYS)
      .map((k) => {
        const x = figure(g, k, p);
        return { k, x, r: x.v == null ? null : rank(g, k, p, x.v) };
      })
      .filter((q) => q.x.v != null);
  if (!list.length) return null;
  const worst = [...list].sort((a, b) => (a.r ? a.r.p : 60) - (b.r ? b.r.p : 60)),
    cur = list.find((q) => q.k === S.form.ask) || worst[0],
    question = ASK[cur.k][1](KEYS[cur.k].fmt(cur.x.v));
  const text = () =>
    [
      `Voici les chiffres de mon jeu Roblox « ${game.name} » (${p === 1 ? 'dernière journée' : `moyenne sur ${p} jours`}) :`,
      ...list.map(
        (q) =>
          `- ${KEYS[q.k].name} : ${KEYS[q.k].fmt(q.x.v)}${q.r ? ` (${q.r.good ? 'au-dessus' : 'en dessous'} de la médiane des ${q.r.genre} : ${KEYS[q.k].fmt(q.r.p50)})` : ''}`,
      ),
      '',
      `Question : ${question}`,
      'Réponds avec trois changements concrets, du plus rapide au plus long, en disant quel chiffre chacun doit faire bouger. Regarde d’abord le code du jeu.',
    ].join('\n');
  return card(
    { key: 'ask', icon: 'bot', title: 'Demande à ton IA', sub: 'La question et tes vrais chiffres, prêts à coller' },
    h('p', { class: 'quote' }, `« ${question} »`),
    h(
      'div',
      { class: 'ask' },
      worst.map((q) =>
        h(
          'button',
          {
            type: 'button',
            key: q.k,
            class: q.k === cur.k ? 'on' : '',
            onclick: () => {
              S.form.ask = q.k;
              redraw();
            },
          },
          ASK[q.k][0],
        ),
      ),
    ),
    h('div', { class: 'btns', style: 'margin-top:16px' }, copyBtn('Copier avec mes chiffres', text)),
  );
}

// ---------- Aujourd'hui contre hier, heure par heure ----------
export function dayVsDay(g, key, o) {
  const t0 = today() * DAY,
    all = pts(g, key),
    now = all.filter((p) => p[0] >= t0),
    old = all.filter((p) => p[0] >= t0 - DAY && p[0] < t0).map((p) => [p[0] + DAY, p[1]]);
  return chart({
    h: 220,
    x: 'hour',
    dom: [t0, t0 + 23 * HOUR],
    fmt: o.fmt,
    axis: short,
    whole: true,
    live: true,
    vs: ['now', 'old', 'par rapport à hier'],
    series: [
      { id: 'now', name: 'Aujourd’hui', color: o.color, p: now, area: true },
      { id: 'old', name: 'Hier', color: C.ghost, ghost: true, p: old },
    ],
    ...(o.more || {}),
  });
}
// Retours des nouveaux, une ligne par journée d'arrivée.
export function cohorts(g, n = 8, days = 7) {
  const r = rows(g, 'coh'),
    t = today(),
    at = (d, k) => {
      const x = r.find((q) => q.id === String(k)),
        p = x && x.p.find((q) => q[0] === d * DAY);
      return p ? p[1] * 100 : null;
    };
  const list = [];
  for (let d = t - 2; d > t - 2 - n; d--) {
    const c = [];
    for (let k = 1; k <= days; k++) {
      let v = at(d, k);
      if (v == null && d + k < t) v = comeback(g, d, k);
      c.push(d + k >= t ? undefined : v);
    }
    if (c.some((v) => v != null)) list.push({ d, c, n: val(g, 'nw', d).v });
  }
  if (!list.length) return null;
  const top = Math.max(4, ...list.flatMap((x) => x.c.filter((v) => v != null)));
  const shade = (v) => Math.round(8 + Math.min(1, v / top) ** 0.7 * 92);
  const cell = (v, i) => {
    if (v === undefined) return h('td', { class: 'w', title: 'Pas encore passé' });
    if (v == null) return h('td', { class: 'n' }, '·');
    return h('td', { class: 'c' + (i === 0 || i === 6 ? ' lit' : ''), style: `--v:${shade(v)}` }, nf(v < 10 ? 1 : 0).format(v));
  };
  const head = h(
    'tr',
    null,
    h('th', null, 'Arrivés'),
    h('th', null, 'Nouv.'),
    Array.from({ length: days }, (_, i) => h('th', null, `J${i + 1}`)),
  );
  const body = list.map((x) => h('tr', { key: x.d }, h('td', null, dayName(x.d)), h('td', { class: 'n' }, short(x.n)), x.c.map(cell)));
  return h('div', { class: 'heat' + (days > 7 ? ' wide' : '') }, h('table', null, h('thead', null, head), h('tbody', null, body)));
}
export function sourceBars(g, key, days, o = {}) {
  const end = last(g, key),
    list = dress('source', rows(g, key))
      .map((x) => ({ ...x, v: x.p.filter((p) => p[0] > end - days * DAY).reduce((a, p) => a + p[1], 0) }))
      .filter((x) => x.v > 0)
      .sort((a, b) => b.v - a.v),
    all = list.reduce((a, x) => a + x.v, 0);
  return list.length
    ? hbars(
        list.slice(0, 7).map((x) => ({ ...x, right: pct((x.v / all) * 100) })),
        short,
        o,
      )
    : null;
}
export const products = (g, key) => {
  const list = rows(g, key)
    .map((r) => ({ id: r.id, name: r.n || r.id, v: r.p.reduce((a, p) => a + p[1], 0), color: C.yellow }))
    .filter((x) => x.v > 0)
    .sort((a, b) => b.v - a.v);
  return list.length ? hbars(list.slice(0, 7), robux) : null;
};
const more = (page) => h('button', { class: 'tag', type: 'button', onclick: () => openPage(page) }, 'Détail', icon('right', 13));
export const waitOr = (g, key, node, text) => node || (has(g, key) ? empty('info', text || 'Pas encore de donnée') : skeleton(1, 'tall'));

export function resume(g, game) {
  const P = cfg.period,
    k6 = Object.keys(KEYS),
    ranks = P
      ? k6
          .map((k) => {
            const x = figure(g, k, P);
            return x.v == null ? null : rank(g, k, P, x.v);
          })
          .filter(Boolean)
      : [],
    good = ranks.filter((r) => r.good).length,
    now = playersNow(g),
    d = kpi(g, 'dau', P || 1);
  const title = P === 0 ? `Aujourd’hui, ${dayLong(today())}` : P === 1 ? (d.to != null ? dayLong(d.to) : 'Hier') : `Les ${P} derniers jours publiés`;
  return [
    h(
      'div',
      { class: 'ph' },
      h(
        'div',
        null,
        h('span', { class: 'eyebrow' }, h('i', { class: 'dot' + (isLive(g) ? '' : ' off') }), now.v == null ? 'Chargement…' : `${int(now.v)} en jeu`),
        h('h1', null, game.name),
        h(
          'p',
          null,
          title.charAt(0).toUpperCase() + title.slice(1),
          P === 1 && d.late ? ', dernière journée publiée par Roblox' : P ? ' (journées de minuit à minuit, heure UTC)' : '',
        ),
      ),
      seg(
        P,
        [
          [0, 'Aujourd’hui'],
          [1, 'Hier'],
          [7, '7 jours'],
          [30, '30 jours'],
        ],
        (v) => {
          setCfg('period', v);
          redraw();
        },
        'Période',
      ),
    ),
    ranks.length
      ? h(
          'div',
          { class: 'banner', key: 'score' },
          icon(good * 2 >= ranks.length ? 'trophy' : 'gauge', 20),
          h(
            'div',
            null,
            h('b', null, `${good} chiffre${good > 1 ? 's' : ''} sur ${ranks.length} au-dessus de 50 %`),
            h(
              'p',
              null,
              good === ranks.length
                ? 'Ton jeu fait mieux que la moitié des jeux du même genre partout.'
                : `À travailler en premier : ${k6
                    .map((k) => ({ k, r: rank(g, k, P, figure(g, k, P).v) }))
                    .filter((q) => q.r && !q.r.good)
                    .sort((a, b) => a.r.p - b.r.p)
                    .slice(0, 2)
                    .map((q) => KEYS[q.k].name.charAt(0).toLowerCase() + KEYS[q.k].name.slice(1))
                    .join(' et ')}.`,
            ),
          ),
          help('bench'),
        )
      : null,
    P === 0 && !g.days[today()]
      ? h(
          'div',
          { class: 'banner w', key: 'noscript' },
          icon('link', 20),
          h(
            'div',
            null,
            h('b', null, 'Le script n’a encore rien compté aujourd’hui'),
            h('p', null, 'Les chiffres du jour viennent du script MesStats dans ton jeu. Roblox, lui, ne les publie que le lendemain.'),
            h(
              'div',
              { class: 'btns' },
              btn('Relier mon jeu', () => go('relier'), { kind: 'small', icon: 'link' }),
            ),
          ),
        )
      : null,
    h(
      'div',
      { class: 'grid k3', key: 'six' },
      k6.filter((k) => P || k !== 'ptr').map((k) => kpiCard(g, k, P)),
    ),
    h(
      'div',
      { class: 'grid six', key: 'more' },
      ['dau', 'nw', 'ses', 'med', 'rev', 'peak'].map((k) => moreTile(g, k, P, { go: () => openPage(k === 'rev' ? 'ventes' : 'joueurs') })),
    ),
    card(
      {
        key: 'pvs',
        icon: 'activity',
        title: 'Joueurs en jeu, aujourd’hui et hier',
        sub: 'Le plus grand nombre de joueurs à chaque heure, à ton heure locale',
        right: more('direct'),
      },
      waitOr(
        g,
        'ccuH',
        pts(g, 'ccuH').length ? dayVsDay(g, 'ccuH', { color: C.blue, fmt: int }) : null,
        'Personne n’est venu ces deux derniers jours',
      ),
    ),
    h(
      'div',
      { class: 'cols', key: 'c1' },
      bilanCard(g),
      h(
        'div',
        { class: 'stack' },
        askCard(g, game, P),
        card(
          { key: 'src', icon: 'arrivees', title: 'D’où viennent les joueurs', help: 'src', sub: '7 derniers jours publiés', right: more('arrivees') },
          waitOr(g, 'src', sourceBars(g, 'src', 7)),
        ),
      ),
    ),
    card(
      {
        key: 'coh',
        icon: 'retention',
        title: 'Retour des nouveaux joueurs',
        help: 'coh',
        sub: 'Sur 100 nouveaux arrivés ce jour-là, combien reviennent 1, 2, 3… jours plus tard',
        right: more('retention'),
      },
      waitOr(g, 'coh', cohorts(g), 'Il faut au moins deux jours de joueurs'),
    ),
    h(
      'div',
      { class: 'cols', key: 'c3' },
      card(
        {
          key: 'rbh',
          icon: 'ventes',
          title: 'Robux, aujourd’hui et hier',
          help: 'robjour',
          sub: 'Par heure, part de Roblox déjà enlevée',
          right: more('ventes'),
        },
        waitOr(g, 'robH', dayVsDay(g, 'robH', { color: C.yellow, fmt: robux })),
      ),
      card(
        { key: 'prod', icon: 'cart', title: 'Ce qui se vend le mieux', sub: '7 derniers jours', right: more('ventes') },
        waitOr(g, 'prod7', products(g, 'prod7'), 'Aucune vente sur 7 jours'),
      ),
    ),
  ];
}
