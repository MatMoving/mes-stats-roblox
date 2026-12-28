// La grande fenêtre : un chiffre en détail, avec sa courbe et ses filtres. Elle s'ouvre en touchant n'importe quel carré.
import { h, num } from '../core/dom.js';
import { icon } from '../ui/icons.js';
import { seg, source, tag, mark, age, delta, help, btn, hbars, gauge, empty, skeleton } from '../ui/parts.js';
import { chart, C } from '../ui/chart.js';
import { slot } from '../ui/names.js';
import { HELP } from '../ui/help.js';
import { S, redraw, onWin, closeWin, openPage } from '../core/nav.js';
import { me } from '../core/store.js';
import { MIN, HOUR, DAY, today, dayOf, dayName, clock, int, short, secs, mins, pct, usd, robux } from '../core/format.js';
import { G, pts, has, need } from '../data/roblox.js';
import { through, thin, ahead } from '../data/day.js';
import { rank, marks, loadSignals, phrase } from '../data/bench.js';
import { playersNow, flow, isLive, sinceGap } from '../data/live.js';
import { endOf } from '../data/paths.js';
import { infoOf, figure, guidesOf, dayShown, when, toNext, KEYS, mine, planned } from './resume.js';
import { compare } from './chemins.js';
import {
  SPAN,
  LIVE_SPANS,
  DAY_SPANS,
  LIVE,
  DAILY,
  cutName,
  keyOf,
  tall,
  statsOf,
  single,
  liveBody,
  dailyBody,
  moment,
  minAxis,
  one,
} from './courbes.js';
import { liveMedian, serverTable } from './direct.js';
import { SIGNALS, signalOf } from './details.js';
import { noteDetail, feedNote } from './potentiel.js';
import { rewardsBody, totalBody } from './primes.js';
import { earned, rough, RATE } from '../data/argent.js';
import { asks } from '../data/primes.js';

// ---------- De quoi parle la fenêtre ----------
// { name, icon, color, help, fmt, axis, spans, first, cuts, page, type }
export function plan(w) {
  const k = w.k;
  if (LIVE[k] || k === 'peak') {
    const x = LIVE[k] || { ...LIVE.ccu, name: 'Pic de joueurs', help: 'peak' };
    return { ...x, type: 'live', base: k === 'peak' ? 'ccu' : k, spans: LIVE_SPANS, first: k === 'peak' ? 'd28' : 'h24' };
  }
  if (k === 'rob' || k === 'rev')
    return {
      ...infoOf('rev'),
      help: 'rev',
      type: 'daily',
      base: 'rev',
      spans: ['s24', ...DAY_SPANS],
      first: k === 'rob' || w.now ? 's24' : 'j30',
      cuts: DAILY.rev.cuts,
      page: 'ventes',
      sum: true,
    };
  if (DAILY[k]) {
    const x = infoOf(k),
      byHour = through(G(w.id), k, today());
    return {
      ...x,
      help: k,
      type: 'daily',
      base: k,
      axis: x.fmt === mins ? minAxis : x.fmt,
      spans: [...(byHour ? ['jour'] : []), ...DAY_SPANS],
      first: byHour && w.now ? 'jour' : 'j30',
      cuts: DAILY[k].cuts,
      sum: DAILY[k].sum,
      page: x.page || (['pay', 'arpu'].includes(k) ? 'ventes' : k === 'd30' ? 'retention' : 'joueurs'),
    };
  }
  if (k === 'flux')
    return {
      name: 'Arrivées et départs',
      icon: 'swap',
      color: C.green,
      help: 'flux',
      fmt: (v) => `${one(v)} /min`,
      axis: one,
      type: 'flux',
      spans: ['h3', 'h24'],
      first: 'h3',
      cuts: [],
    };
  if (k === 'serv')
    return { name: 'Serveurs', icon: 'server', color: C.aqua, help: 'serveurs', fmt: int, whole: true, type: 'serv', spans: [], cuts: [] };
  if (k === 'devex')
    return {
      name: 'Estimation DevEx',
      icon: 'receipt',
      color: C.green,
      help: 'devex',
      fmt: usd,
      axis: (v) => usd(v),
      type: 'devex',
      spans: DAY_SPANS,
      first: 'j30',
      cuts: [],
      page: 'ventes',
      sum: true,
    };
  if (k === 'rew' || k === 'tot')
    return {
      ...(k === 'rew' ? infoOf('rew') : { name: 'Total gagné', icon: 'wallet', color: C.orange, fmt: robux }),
      help: k,
      type: k,
      spans: DAY_SPANS,
      first: 'j30',
      cuts: [],
      page: 'ventes',
      sum: true,
    };
  if (k === 'vote')
    return { name: 'Avis positifs', icon: 'avis', color: C.green, help: 'vote', fmt: pct, type: 'vote', spans: [], cuts: [], page: 'avis' };
  if (k.startsWith('ev:'))
    return {
      name: k.slice(3),
      icon: 'mesure',
      color: C.aqua,
      help: 'event',
      fmt: short,
      whole: true,
      type: 'event',
      spans: [],
      cuts: [],
      page: 'funnels',
      sum: true,
    };
  if (k.startsWith('s:')) {
    const x = SIGNALS.find((q) => q.k === k.slice(2));
    return { ...x, help: x.k, type: 'signal', spans: [], cuts: [], page: 'algo' };
  }
  if (k === 'all:ccu') return { ...LIVE.ccu, name: 'En jeu, tous mes jeux', type: 'all', spans: ['s24', 'd28'], first: 's24', cuts: [], page: '' };
  return {
    ...infoOf('rev'),
    name: 'Robux, tous mes jeux',
    help: 'rev',
    type: 'all',
    spans: ['s24', ...DAY_SPANS],
    first: w.first || 's24',
    cuts: [],
    page: '',
    sum: true,
  };
}
const spanOf = (w, p) => (p.spans.includes(w.span) ? w.span : p.first || p.spans[0]);
const cutOf = (w, p, span) =>
  p.cuts.includes(w.cut) && !(span === 'jour') && !(span === 's24' && !['ProductKey', 'ProductType'].includes(w.cut)) ? w.cut : '';
// Filtres possibles pour cette période.
const cutsFor = (p, span) => (span === 'jour' ? [] : span === 's24' ? ['ProductKey', 'ProductType'] : p.cuts);

// ---------- Ce qui manque à la fenêtre ----------
export function feed() {
  const w = S.win;
  if (!w) return;
  if (w.k.startsWith('all:')) {
    for (const x of me().games) need(x.universeId, w.k === 'all:ccu' ? ['ccuH', 'peakD'] : ['robH', 'rev', ...asks(G(x.universeId))], 1);
    return;
  }
  if (w.k === 'note') return feedNote(w.id);
  const p = plan(w),
    span = spanOf(w, p),
    key = keyOf(p, span, cutOf(w, p, span));
  if (key) need(w.id, [key], 0);
  if (p.type === 'signal') {
    need(w.id, [p.k], 0);
    loadSignals(w.id);
  }
}

onWin(feed);

function otherBody(g, w, p, span) {
  if (p.type === 'rew') return rewardsBody(g, SPAN[span].n, tall());
  if (p.type === 'tot') return totalBody(g, SPAN[span].n, tall());
  if (p.type === 'flux') {
    const f = flow(g, span === 'h24' ? 1440 : 180);
    if (f.j.length < 3)
      return {
        empty: true,
        text: isLive(g)
          ? 'Les premières minutes comptées apparaîtront ici.'
          : 'Il faut le script MesStats dans ton jeu : Roblox ne donne pas les arrivées et les départs.',
      };
    const sum = (l) => l.reduce((a, x) => a + x[1] * 5, 0);
    return {
      node: chart({
        hub: true,
        h: tall(),
        x: 'minute',
        whole: 2,
        fmt: p.fmt,
        axis: one,
        tipX: (x) => `${clock(x)} – ${clock(x + 5 * MIN)}`,
        series: [
          { id: 'j', name: 'Arrivées', color: C.aqua, p: f.j },
          { id: 'd', name: 'Départs', color: C.orange, p: f.d },
        ],
      }),
      stats: [
        ['Arrivées', int(sum(f.j)), 'sur la période'],
        ['Départs', int(sum(f.d)), 'sur la période'],
        ['Différence', `${sum(f.j) >= sum(f.d) ? '+' : '−'}${int(Math.abs(sum(f.j) - sum(f.d)))}`, 'joueurs'],
      ],
      note:
        span === 'h24' && !f.all
          ? 'Avec la dernière version du script, cette courbe couvre 24 heures, même appli fermée. Tu la trouves dans « Relier mon jeu ».'
          : 'Par minute, en moyenne sur 5 minutes.',
    };
  }
  if (p.type === 'serv') {
    const l = sinceGap(g)
      .filter((x) => x[0] * MIN > Date.now() - 3 * HOUR)
      .map((x) => [x[0] * MIN, x[2]]);
    return {
      node: l.length > 5 ? single({ ...p, x: 'minute', p: l, live: true }) : null,
      parts: h('div', { class: l.length > 5 ? 'sub' : '' }, serverTable(g)),
      stats: l.length > 5 ? statsOf(l, { ...p, when: clock }).slice(1) : [],
    };
  }
  if (p.type === 'devex') {
    const n = SPAN[span].n,
      l = earned(g, n).map((x) => [x[0], x[1] * RATE]);
    return l.length
      ? {
          node: single({ ...p, p: l, name: 'Estimation' }),
          stats: statsOf(l, { ...p, when: (x) => dayName(dayOf(x)) }),
          note: 'Ventes et récompenses créateur, au taux DevEx le plus bas (0,0038 $ par Robux). Les Robux de certains joueurs américains majeurs valent plus.',
        }
      : { empty: true };
  }
  if (p.type === 'vote') {
    const l = g.votes.filter((q) => q[1] + q[2] > 0).map((q) => [q[0] * DAY, (q[1] / (q[1] + q[2])) * 100]);
    return l.length > 1
      ? { node: single({ ...p, p: l, name: p.name, max: 100 }), stats: statsOf(l, { ...p, when: (x) => dayName(dayOf(x)) }) }
      : { empty: true, text: 'L’appli relève les avis une fois par jour : la courbe arrive demain.' };
  }
  if (p.type === 'event') {
    const l = ((g.ev && g.ev.counts) || {})[p.name] || [];
    return l.length > 1
      ? { node: single({ ...p, p: l, name: p.name }), stats: statsOf(l, { ...p, when: (x) => dayName(dayOf(x)) }) }
      : { empty: true };
  }
  if (p.type === 'signal') {
    const l = pts(g, p.k).map((x) => [x[0], x[1] * (p.f || 1)]);
    return l.length > 1
      ? {
          node: single({
            ...p,
            p: l,
            name: p.name,
            guides: guidesOf(
              g.bm[p.k],
              l.map((x) => [x[0], dayOf(x[0])]),
              p.f || 1,
            ),
          }),
          stats: statsOf(l, { ...p, when: (x) => dayName(dayOf(x)) }),
        }
      : has(g, p.k)
        ? { empty: true, text: 'Il faut des joueurs venus de l’accueil de Roblox.' }
        : { wait: true };
  }
  // tous les jeux à la fois
  const games = me().games,
    list = games.map((x, i) => {
      const y = G(x.universeId);
      return {
        id: x.universeId,
        name: x.name,
        color: slot(i),
        p: w.k === 'all:ccu' ? (span === 's24' ? pts(y, 'ccuH') : pts(y, 'peakD')) : span === 's24' ? pts(y, 'robH') : earned(y, SPAN[span].n),
      };
    }),
    step = span === 's24' ? HOUR : DAY,
    end = span === 's24' ? Math.floor(Date.now() / HOUR) * HOUR : endOf(list);
  if (!list.some((x) => x.p.length)) return { wait: true };
  const from = end - ((span === 's24' ? 24 : SPAN[span].n) - 1) * step,
    shown = list
      .map((x) => ({ ...x, p: x.p.filter((q) => q[0] >= from && q[0] <= end).map((q) => [q[0], q[1]]) }))
      .filter((x) => x.p.some((q) => q[1] > 0)),
    sums = shown.map((x) => ({ ...x, v: p.sum ? x.p.reduce((a, q) => a + q[1], 0) : Math.max(...x.p.map((q) => q[1])) })).sort((a, b) => b.v - a.v),
    all = sums.reduce((a, x) => a + x.v, 0);
  if (!shown.length) return { empty: true };
  return {
    node: compare(w.k === 'all:ccu' ? 'jeuxH' : 'jeuxR', shown, from, end, {
      h: tall(),
      x: span === 's24' ? 'hour' : 'day',
      step,
      fmt: p.fmt,
      axis: short,
      whole: true,
      tipX: span === 's24' ? moment : null,
    }),
    note:
      w.k === 'all:ccu'
        ? ''
        : span === 's24'
          ? 'Ventes seulement : les récompenses créateur arrivent un à deux jours après.'
          : `Ventes et récompenses créateur${games.some((x) => rough(G(x.universeId))) ? ' (estimées, Roblox ne les donne pas encore)' : ''}.`,
    parts: h(
      'div',
      { class: 'sub' },
      h('h4', null, p.sum ? 'Total par jeu' : 'Plus haut par jeu'),
      hbars(
        sums.map((x) => ({ ...x, right: p.sum ? pct((x.v / all) * 100) : null })),
        p.fmt,
      ),
    ),
  };
}

// ---------- Le chiffre du haut ----------
function headline(g, w, p) {
  if (p.type === 'live') {
    if (p.base === 'ccu' && w.k !== 'peak') {
      const n = playersNow(g);
      return { v: n.v, live: isLive(g), note: [isLive(g) ? source('cours') : null, n.t ? age(n.t) : null] };
    }
    if (p.base === 'med' && w.live) {
      const m = liveMedian(g);
      return {
        v: m.v,
        live: m.src === 'jeu',
        note: m.lo != null ? `la plus courte ${secs(m.lo)}, la plus longue ${secs(m.hi)}` : 'sur les 30 dernières minutes',
      };
    }
    if (p.base === 'fps') {
      const l = pts(g, 'fpsM');
      return { v: isLive(g) ? g.live.fps : l.length ? l[l.length - 1][1] : null, note: 'par serveur, valeur du milieu' };
    }
    if (p.base === 'crash')
      return {
        v: has(g, 'crashM')
          ? pts(g, 'crashM')
              .filter((x) => x[0] > Date.now() - HOUR)
              .reduce((a, x) => a + x[1], 0)
          : null,
        note: 'dans la dernière heure',
      };
  }
  if (p.type === 'serv') return { v: isLive(g) ? g.live.list.length : g.servers ? g.servers.length : null, note: 'ouverts en ce moment' };
  if (p.type === 'flux')
    return {
      v: isLive(g) ? g.live.joins - g.live.leaves : null,
      fmt: (v) => (v == null ? '—' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${int(Math.abs(v))}`),
      note: 'dans la dernière minute',
    };
  if (p.type === 'signal') {
    const s = signalOf(g, p);
    return {
      v: s && s.v,
      r: s && s.r,
      tag: s && delta(s.v, s.old, null, { bad: p.k === 's60' || p.k === 's180' }),
      note: 'moyenne des 7 derniers jours publiés',
    };
  }
  if (p.type === 'all') {
    if (w.k !== 'all:ccu') return {};
    const l = me()
      .games.map((x) => playersNow(G(x.universeId)).v)
      .filter((v) => v != null);
    return { v: l.length ? l.reduce((a, b) => a + b, 0) : null, live: true, note: 'en ce moment, tous jeux confondus' };
  }
  if (['devex', 'vote', 'event', 'rew', 'tot'].includes(p.type)) return {};
  const k = w.k === 'peak' ? 'peak' : p.base,
    d = w.day != null ? w.day : dayShown(g),
    x = figure(g, k, 1, d),
    r = KEYS[k] && x.v != null && !x.wait ? rank(g, k, x, false) : null,
    goals = x.wait ? marks(g, k, x.from, x.to) : null;
  return {
    v: x.v,
    live: x.live,
    r,
    goals,
    soon: ahead(x),
    at: r && ahead(x) ? rank(g, k, { ...x, est: null }, false) : null,
    more: ahead(x) ? planned(x, p.fmt) : mine(x, p.fmt),
    tag: [
      delta(x.v, x.prev, x.live && x.prev != null ? 'vs hier même heure' : null, { bad: k === 'bounce' }),
      thin(g, k, x) ? tag('peu de données', 'dash') : null,
    ],
    note: x.v == null ? null : [source(x.src), x.live && x.at ? age(x.at) : null, h('span', null, when(g, k, x, 1))],
  };
}

// Le cadre commun à toutes les fenêtres : en-tête, bouton Fermer, contenu.
const frame = (p, cls, sub, body) =>
  h(
    'div',
    {
      class: 'winveil',
      key: 'win',
      onclick: (e) => {
        if (e.target.classList.contains('winveil')) closeWin();
      },
    },
    h(
      'section',
      { class: 'win' + cls, role: 'dialog', 'aria-modal': 'true', 'aria-label': p.name, tabindex: '-1' },
      h('div', { class: 'grab' }),
      h(
        'header',
        null,
        h('span', { class: 'ci', style: `color:${p.color}` }, icon(p.icon, 20)),
        h('div', { class: 'ct' }, h('h2', null, p.name, help(p.help)), sub ? h('p', null, sub) : null),
        h('button', { class: 'ib', type: 'button', 'aria-label': 'Fermer', onclick: closeWin }, icon('close', 20)),
      ),
      h('div', { class: 'wbody' }, body),
    ),
  );
export function fenetre() {
  if (S.win.k === 'note') {
    const g = G(S.win.id),
      x = noteDetail(g, S.win);
    return frame({ name: 'Potentiel', icon: 'gauge', color: 'var(--acc2)', help: 'note' }, x.cls, x.sub || '', x.body);
  }
  const w = S.win,
    g = G(w.id),
    p = plan(w),
    span = spanOf(w, p),
    cuts = cutsFor(p, span),
    cut = cutOf(w, p, span),
    b = p.type === 'live' ? liveBody(g, p, span, cut) : p.type === 'daily' ? dailyBody(g, p, span, cut) : otherBody(g, w, p, span),
    top = headline(g, w, p),
    set = (o) => {
      Object.assign(w, o);
      feed();
      redraw();
    },
    what = HELP[p.help];
  return frame(p, top.r ? ` lv${top.r.lv.id}` : '', what ? what[1] : '', [
    top.v !== undefined
      ? h(
          'div',
          { class: 'wtop' },
          h(
            'div',
            null,
            h('div', { class: 'tv' }, h('b', { class: top.v == null ? 'none' : '' }, num(top.v, top.fmt || p.fmt, top.live)), top.tag || null),
            top.note ? h('div', { class: 'td' }, top.note) : null,
            top.more || null,
          ),
          top.r
            ? h(
                'div',
                { class: 'wrank' },
                mark(top.r, top.soon ? `Prévu : ${top.r.lv.text.charAt(0).toLowerCase()}${top.r.lv.text.slice(1)}` : null, top.soon),
                gauge(top.r, p.fmt, top.at),
                h('p', { class: 'note' }, `${phrase(top.r)} ${toNext(top.r, p.fmt, p.points || ['d1', 'd7', 'cvr', 'ptr'].includes(p.base))}.`),
              )
            : null,
        )
      : null,
    p.spans.length > 1 || cuts.length
      ? h(
          'div',
          { class: 'wctl' },
          p.spans.length > 1
            ? seg(
                span,
                p.spans.map((x) => [x, SPAN[x].name]),
                (v) => set({ span: v }),
                'Période',
              )
            : null,
          cuts.length
            ? h(
                'div',
                { class: 'chips', role: 'group', 'aria-label': 'Filtre' },
                [['', p.type === 'live' && p.base === 'fps' ? 'Serveurs' : 'Tout'], ...cuts.map((c) => [c, cutName(c)])].map(([c, t]) =>
                  h(
                    'button',
                    {
                      type: 'button',
                      key: c || 'tout',
                      class: c === cut ? 'on' : '',
                      'aria-pressed': String(c === cut),
                      onclick: () => set({ cut: c }),
                    },
                    t,
                  ),
                ),
              )
            : null,
        )
      : null,
    b.wait
      ? skeleton(1, 'tall')
      : b.err
        ? empty('alert', 'Pas disponible', b.err)
        : b.empty
          ? empty('info', 'Pas de donnée sur cette période', b.text || 'Essaie une période plus longue.')
          : b.node && h('div', { class: 'wchart', key: `${w.k}/${span}/${cut}` }, b.node), // une période ou un filtre = un nouveau tracé
    b.note ? h('p', { class: 'note' }, b.note) : null,
    b.stats && b.stats.length
      ? h(
          'div',
          { class: 'wstats' },
          b.stats.map(([a, v, s]) => h('div', { class: 'fig', key: a }, h('small', null, a), h('b', null, v), s ? h('small', null, s) : null)),
        )
      : null,
    b.parts || null,
    p.page && S.page !== p.page && S.view === 'jeu'
      ? h(
          'div',
          { class: 'btns' },
          btn(`Ouvrir l’écran ${PAGE[p.page]}`, () => (closeWin(), openPage(p.page)), { kind: 'ghost', icon: 'go' }),
        )
      : null,
  ]);
}
const PAGE = {
  joueurs: 'Joueurs',
  retention: 'Rétention',
  ventes: 'Ventes',
  arrivees: 'Arrivées',
  funnels: 'Funnels',
  algo: 'Algorithme',
  avis: 'Avis',
  pubs: 'Pubs',
};
