// L'écran Pubs : ce que les pubs coûtent, ce qu'elles ramènent, et quelle miniature marche. Présenté comme le gestionnaire de pubs de Roblox.
import { h } from '../core/dom.js';
import { icon } from '../ui/icons.js';
import { card, tile, seg, tag, btn, hbars, delta, empty, skeleton } from '../ui/parts.js';
import { chart, spark, C } from '../ui/chart.js';
import { slot } from '../ui/names.js';
import { cfg, setCfg } from '../core/store.js';
import { S, redraw, go, openWin } from '../core/nav.js';
import { openLink } from '../core/bridge.js';
import { DAY, HOUR, today, dayOf, dayName, short, pct, nf, ago, clock } from '../core/format.js';
import { pts, rows, has, extra, hasAds, need } from '../data/roblox.js';
import { filled } from '../data/paths.js';
import { adTable, adPlayers, adsReady, partsReady, rankShots, stateOf, running, homeShots, GOALS, split } from '../data/pubs.js';
import { RIGHTS, rightsOf } from '../data/droits.js';
import { me } from '../core/store.js';
import { noteOf, lacks, freshDay, ready } from '../data/note.js';
import { compare } from './chemins.js';
import { named } from './courbes.js';
import { testStrip } from './potentiel.js';
import { dollars as usd } from './resume.js';

export const MANAGER = (id) => `https://create.roblox.com/advertise/manage?universeId=${id}`;
const RANGE = [
  [1, 'Aujourd’hui'],
  [7, '7 jours'],
  [30, '30 jours'],
  [60, '60 jours'],
];
const range = () => {
  const t = today(),
    n = cfg.range;
  return { n, from: t - n + 1, to: t };
};

// ---------- La courbe ----------
const METRIC = {
  usd: { name: 'Dépensé', k: 'adUsd', part: 'U', color: C.orange, fmt: usd, axis: (v) => `${nf(v < 5 ? 2 : 0).format(v)} $` },
  imp: { name: 'Impressions', k: 'adVue', part: 'V', color: C.blue, fmt: short, axis: short },
  clk: { name: 'Clics', k: 'adClic', part: 'C', color: C.aqua, fmt: short, axis: short },
  ctr: { name: 'CTR', color: C.violet, fmt: pct, axis: (v) => `${nf(1).format(v)} %` },
};
const ratio = (clk, imp) => {
  const m = new Map(imp.map((q) => [q[0], q[1]]));
  return clk.filter((q) => m.get(q[0]) > 0).map((q) => [q[0], (q[1] / m.get(q[0])) * 100]);
};
const bare = (p) => p.map((q) => [q[0], q[1]]);
const window2 = (p, a, b) => p.filter((q) => q[0] >= a && q[0] <= b);
// Une série par campagne ou par miniature, jour par jour.
function parts(g, T, metric, by) {
  const pre = split(g) ? (by === 'camp' ? 'adc' : 'ada') : 'ads',
    home = new Map(); // annonce → image, pour réunir la même miniature de plusieurs campagnes
  for (const c of T.list) for (const x of c.shots) home.set(x.id, x.image || x.id);
  const read = (letter) => {
    const m = new Map();
    for (const r of rows(g, pre + letter)) {
      const ad = (r.by && r.by.AdId) || r.id,
        id = by === 'camp' ? (r.by && r.by.CampaignId) || r.id : home.get(ad) || ad,
        x = m.get(id) || m.set(id, new Map()).get(id);
      for (const [t, v] of r.p) if (t >= T.from * DAY) x.set(t, (x.get(t) || 0) + v);
    }
    return m;
  };
  const list =
      by === 'camp'
        ? T.list.filter((c) => c.imp > 0).map((c) => ({ id: c.id, name: c.label }))
        : T.shots.map((x) => ({ id: x.key, name: `Miniature ${x.n}` })),
    line = (m, id) => [...(m.get(id) || [])].sort((a, b) => a[0] - b[0]),
    top = list.slice(0, 6);
  if (metric === 'ctr') {
    const c = read('C'),
      v = read('V');
    return top.map((x, i) => ({ ...x, color: slot(i), p: ratio(line(c, x.id), line(v, x.id)) }));
  }
  const m = read(METRIC[metric].part);
  return top.map((x, i) => ({ ...x, color: slot(i), p: line(m, x.id) }));
}
function curveCard(g, T) {
  const f = S.form,
    k = METRIC[f.adk] ? f.adk : 'usd',
    m = METRIC[k],
    by = T.days === 1 ? 'tout' : f.adby || 'tout',
    end = T.to * DAY,
    from = T.from * DAY;
  let body;
  if (T.days === 1) {
    // La journée en cours, heure par heure, face à hier.
    const get = (x) => bare(pts(g, x + 'H')),
      all = k === 'ctr' ? ratio(get('adClic'), get('adVue')) : get(m.k),
      now = window2(all, end, end + DAY),
      old = window2(all, end - DAY, end - 1).map((q) => [q[0] + DAY, q[1]]);
    body = !has(g, 'adUsdH')
      ? skeleton(1, 'tall')
      : now.length + old.length
        ? chart({
            h: 240,
            x: 'hour',
            dom: [end, end + 23 * HOUR],
            fmt: m.fmt,
            axis: m.axis,
            gap: k === 'ctr' ? 1.5 * HOUR : 0,
            live: true,
            vs: ['now', 'old', 'par rapport à hier'],
            series: [
              {
                id: 'now',
                name: 'Aujourd’hui',
                color: m.color,
                p: k === 'ctr' ? now : filled(now, end, Math.floor(Date.now() / HOUR) * HOUR, HOUR),
                area: true,
              },
              { id: 'old', name: 'Hier', color: C.ghost, ghost: true, p: old },
            ],
          })
        : empty('megaphone', 'Aucune pub hier ni aujourd’hui', 'Choisis une période plus longue.');
  } else if (by !== 'tout') {
    const list = parts(g, T, k, by === 'camp' ? 'camp' : 'shot').filter((x) => x.p.some((q) => q[1] > 0));
    body = list.length
      ? k === 'ctr'
        ? chart({ hub: true, h: 250, dom: [from, end], gap: 1.5 * DAY, fmt: m.fmt, axis: m.axis, series: list })
        : compare(`pub-${by}`, list, from, end, { fmt: m.fmt, axis: m.axis })
      : has(g, 'adsU') || split(g)
        ? empty('info', 'Rien sur cette période')
        : skeleton(1, 'tall');
  } else {
    const line = (a, b) =>
        k === 'ctr' ? ratio(window2(pts(g, 'adClic'), a, b), window2(pts(g, 'adVue'), a, b)) : bare(filled(bare(pts(g, m.k)), a, b)),
      old = T.days <= 30 ? line(from - T.days * DAY, from - DAY).map((q) => [q[0] + T.days * DAY, q[1]]) : [];
    body = chart({
      h: 240,
      dom: [from, end],
      fmt: m.fmt,
      axis: m.axis,
      gap: k === 'ctr' ? 1.5 * DAY : 0,
      vs: old.some((q) => q[1] > 0) ? ['now', 'old', 'par rapport à la période d’avant'] : null,
      series: [
        // la journée en cours n'est pas finie : son dernier trait est en pointillés
        {
          id: 'now',
          name: `${T.days} derniers jours`,
          color: m.color,
          p: line(from, end).map((q) => (q[0] >= end ? [q[0], q[1], 'cours'] : q)),
          area: true,
        },
        ...(old.some((q) => q[1] > 0) ? [{ id: 'old', name: `Les ${T.days} jours d’avant`, color: C.ghost, ghost: true, p: old }] : []),
      ],
    });
  }
  const set = (o) => {
    Object.assign(f, o);
    redraw();
  };
  return card(
    {
      key: 'curve',
      icon: 'curve',
      title: T.days === 1 ? 'Heure par heure' : 'Jour après jour',
      sub: T.days === 1 ? 'Aujourd’hui ; en pointillés : hier' : `Du ${dayName(T.from)} à aujourd’hui`,
    },
    h(
      'div',
      { class: 'ask slide', key: 'pick' },
      Object.entries(METRIC).map(([id, x]) =>
        h('button', { type: 'button', key: id, class: id === k ? 'on' : '', onclick: () => set({ adk: id }) }, x.name),
      ),
    ),
    T.days > 1
      ? h(
          'div',
          { class: 'segline', style: 'margin-top:12px' },
          seg(
            by,
            [
              ['tout', 'Tout'],
              ['camp', 'Par campagne'],
              ['shot', 'Par miniature'],
            ],
            (v) => set({ adby: v }),
            'Découpage',
          ),
        )
      : null,
    h('div', { key: `${k}/${by}/${T.days}`, style: 'margin-top:16px' }, body),
  );
}

// ---------- Les miniatures ----------
const VERDICT = {
  best: ['la meilleure', 'g', 'trophy'],
  lead: ['en tête, pas encore sûr', 'w', ''],
  worst: ['la moins bonne', 'b', 'fall'],
  few: ['pas assez montrée', 'dash', ''],
};
const picture = (x, name, bare) =>
  x.url
    ? h('img', { src: x.url, alt: name, loading: 'lazy' })
    : h('span', { class: 'nopic', 'aria-label': name }, icon('image', 22), bare ? null : h('small', null, x.image ? 'image en attente' : name));
const shotCard = (x, note, total) => {
  const name = `Miniature ${x.n}`,
    v = VERDICT[note];
  return h(
    'div',
    { class: 'shotc rise' + (note === 'best' ? ' best' : ''), key: x.key },
    h(
      'div',
      { class: 'pic' },
      picture(x, name, v || !x.image),
      h('span', { class: 'no' }, String(x.n)),
      v ? h('span', { class: 'tag ' + v[1] }, v[2] ? icon(v[2], 13) : null, v[0]) : null,
    ),
    h(
      'div',
      { class: 'bd' },
      h('div', { class: 'tv' }, h('b', null, pct(x.ctr)), h('small', null, 'CTR')),
      h('p', null, h('b', null, usd(x.usd)), ' dépensés'),
      h('p', null, `${short(x.imp)} impressions`),
      h('p', null, `${short(x.clk)} clics${x.where && x.where.length > 1 ? `, ${x.where.length} campagnes` : ''}`),
      total
        ? h('i', { class: 'share', style: `--w:${Math.max(1.5, (x.usd / total) * 100)}%`, title: `${pct((x.usd / total) * 100)} du budget` })
        : null,
    ),
  );
};
function shotsCard(g, T) {
  const note = rankShots(T.shots),
    all = S.form.allShots,
    list = all ? T.shots : T.shots.slice(0, 8),
    total = T.shots.reduce((a, x) => a + x.usd, 0),
    best = T.shots.find((x) => note.get(x.key) === 'best'),
    lead = T.shots.find((x) => note.get(x.key) === 'lead'),
    worst = T.shots.find((x) => note.get(x.key) === 'worst'),
    say = best
      ? [
          `La miniature ${best.n} est la meilleure : ${pct(best.ctr)} de CTR.`,
          worst ? `La ${worst.n} est loin derrière (${pct(worst.ctr)}) : tu peux la couper.` : 'Fais les prochaines dans le même style.',
        ]
      : lead
        ? [
            `La miniature ${lead.n} est en tête avec ${pct(lead.ctr)} de CTR.`,
            'L’écart est encore trop petit pour en être sûr : laisse tourner avant de choisir.',
          ]
        : ['Pas encore de gagnante.', 'Il faut au moins deux miniatures montrées 1 000 fois chacune.'];
  return card(
    {
      key: 'shots',
      icon: 'image',
      title: 'Tes miniatures',
      help: 'minia',
      sub: 'De la plus dépensée à la moins dépensée, toutes campagnes confondues',
    },
    T.shots.length
      ? [
          h(
            'div',
            { class: 'say ' + (best ? 'ok' : ''), key: 's' },
            icon(best ? 'trophy' : 'wait', 18),
            h('p', null, h('b', null, say[0]), ' ' + say[1]),
          ),
          h(
            'div',
            { class: 'shotgrid', key: 'g' },
            list.map((x) => shotCard(x, note.get(x.key), total)),
          ),
          T.shots.length > 8
            ? h(
                'div',
                { class: 'btns', key: 'm' },
                btn(
                  all ? 'Montrer moins' : `Voir les ${T.shots.length - 8} autres`,
                  () => {
                    S.form.allShots = !all;
                    redraw();
                  },
                  { kind: 'ghost small' },
                ),
              )
            : null,
        ]
      : has(g, 'adsU') || (split(g) && has(g, 'adaU'))
        ? empty('image', 'Aucune miniature montrée sur cette période', 'Choisis une période plus longue.')
        : skeleton(1, 'tall'),
  );
}

// ---------- Les campagnes ----------
const when = (c) => {
  if (!c.from) return '';
  const now = Date.now(),
    a = dayName(dayOf(c.from));
  if (c.from > now) return `commence le ${a}`;
  if (!c.to) return `depuis le ${a}, sans fin`;
  return c.to > now ? `du ${a} au ${dayName(dayOf(c.to))}` : `du ${a} au ${dayName(dayOf(c.to))}`;
};
function campaign(c, open, toggle, wait) {
  const st = stateOf(c),
    b = c.budget,
    life = b && b.type === 'LIFETIME',
    spent = life ? c.all : c.day,
    note = rankShots(c.shots.map((x) => ({ ...x, key: x.id }))),
    seen = c.shots.filter((x) => x.imp > 0).length;
  return h(
    'section',
    { class: 'camp rise' + (open ? ' open' : ''), key: c.id },
    h(
      'button',
      { class: 'ch', type: 'button', 'aria-expanded': String(open), onclick: toggle },
      h(
        'div',
        null,
        h('h3', null, c.label),
        h('p', null, [c.goal && GOALS[c.goal] ? `But : ${GOALS[c.goal]}` : '', when(c)].filter(Boolean).join(' · ')),
      ),
      st[0] ? h('span', { class: 'tag ' + st[1] }, st[1] === 'g' ? h('i', { class: 'dot online' }) : null, st[0]) : null,
      icon('down', 18),
    ),
    h(
      'div',
      { class: 'figs c4' },
      [
        ['Dépensé', wait ? '…' : usd(c.usd)],
        ['Impressions', wait ? '…' : short(c.imp)],
        ['Clics', wait ? '…' : short(c.clk)],
        ['CTR', wait ? '…' : c.ctr == null ? '—' : pct(c.ctr)],
      ].map(([a, v]) => h('div', { class: 'fig', key: a }, h('small', null, a), h('b', null, v))),
    ),
    b && spent != null && !wait
      ? h(
          'div',
          { class: 'budget' },
          h('div', { class: 'meter' }, h('i', { style: `width:${Math.min(100, Math.max(1, (spent / (b.usd || 1)) * 100))}%` })),
          h('small', null, life ? `${usd(spent)} dépensés sur ${usd(b.usd)} de budget` : `Budget ${usd(b.usd)} par jour · ${usd(spent)} aujourd’hui`),
        )
      : null,
    st[2] && st[1] !== 'g' && c.named ? h('p', { class: 'note' }, st[2]) : st[0] === 'en apprentissage' ? h('p', { class: 'note' }, st[2]) : null,
    open
      ? h(
          'div',
          { class: 'ads' },
          c.shots.length
            ? c.shots.map((x, i) => {
                const v = VERDICT[note.get(x.id)];
                return h(
                  'div',
                  { class: 'adl' + (x.imp ? '' : ' off'), key: x.id },
                  h('div', { class: 'pic' }, picture(x, `Miniature ${i + 1}`)),
                  h(
                    'div',
                    null,
                    h(
                      'b',
                      null,
                      x.imp ? `${pct(x.ctr)} de CTR` : wait ? `Miniature ${i + 1}` : 'Jamais montrée',
                      ' ',
                      x.live === 'REJECTED'
                        ? tag('refusée', 'b')
                        : x.live === 'IN_REVIEW'
                          ? tag('en vérification', 'w')
                          : x.status === 'PAUSED'
                            ? tag('en pause', 'w')
                            : v && x.imp
                              ? tag(v[0], v[1], v[2])
                              : null,
                    ),
                    h(
                      'small',
                      null,
                      x.imp
                        ? `${usd(x.usd)} · ${short(x.imp)} impressions · ${short(x.clk)} clics`
                        : wait
                          ? 'chiffres en route'
                          : 'Aucune impression sur cette période',
                    ),
                    x.issue ? h('small', { class: 'b' }, x.issue) : null,
                  ),
                );
              })
            : h(
                'p',
                { class: 'note' },
                c.named ? 'Aucune miniature sur cette période.' : 'Il manque le droit « ad.campaign:read » pour voir ses miniatures.',
              ),
        )
      : c.shots.length
        ? h(
            'div',
            { class: 'strip' },
            c.shots.slice(0, 6).map((x, i) => h('div', { class: 'pic', key: x.id }, picture(x, `Miniature ${i + 1}`))),
            h('small', null, seen ? `${seen} miniature${seen > 1 ? 's' : ''} montrée${seen > 1 ? 's' : ''}` : ''),
          )
        : null,
  );
}
function campaigns(g, T) {
  const f = S.form,
    wait = !partsReady(g),
    live = T.list.filter((c) => c.imp > 0 || c.usd > 0 || running(c) || c.live === 'IN_REVIEW' || c.from > Date.now()),
    quiet = T.list.length - live.length,
    show = f.quiet ? T.list : live,
    first = live[0] && live[0].id;
  for (const c of show) c.day = sumToday(g, c.id);
  return [
    h(
      'div',
      { class: 'st', key: 'st' },
      T.list.length > 1 ? `Tes campagnes (${show.length})` : 'Ta campagne',
      g.ads && g.ads.at ? h('small', { class: 'mu' }, `lues ${ago(g.ads.at)}`) : null,
    ),
    h(
      'div',
      { class: 'camps', key: 'camps' },
      show.map((c) => {
        const open = f.camp === undefined ? c.id === first : f.camp === c.id;
        return campaign(
          c,
          open,
          () => {
            f.camp = open ? '' : c.id;
            redraw();
          },
          wait,
        );
      }),
    ),
    quiet
      ? h(
          'div',
          { class: 'btns', key: 'quiet' },
          btn(
            f.quiet ? 'Cacher les campagnes sans dépense' : `Voir ${quiet} campagne${quiet > 1 ? 's' : ''} sans dépense sur cette période`,
            () => {
              f.quiet = !f.quiet;
              redraw();
            },
            { kind: 'ghost small' },
          ),
        )
      : null,
  ];
}
const sumToday = (g, id) => {
  const t0 = today() * DAY;
  return rows(g, split(g) ? 'adcU' : 'adsU').reduce(
    (a, r) => a + (((r.by && r.by.CampaignId) || r.id) === id ? r.p.reduce((x, q) => x + (q[0] >= t0 ? q[1] : 0), 0) : 0),
    0,
  );
};

// ---------- Qui clique ----------
const WHO = { Platform: 'Appareil', AgeGroup: 'Âge', Gender: 'Genre' };
const whoDim = () => (WHO[S.form.who] ? S.form.who : 'Platform');
const whoKeys = (dim, n) =>
  [
    ['SponsoredAdsSpendUsd', 'U'],
    ['SponsoredAdsImpressions', 'V'],
    ['SponsoredAdsClicks', 'C'],
  ].map(([m, x]) => extra(`x:pub${x}:${dim}:${n}`, { m, g: 'None', n, by: dim, now: true }));
function whoCard(g, T) {
  const dim = whoDim(),
    [u, v, c] = whoKeys(dim, T.days),
    sum = (k, id) =>
      rows(g, k)
        .filter((r) => r.id === id)
        .reduce((a, r) => a + r.p.reduce((x, q) => x + q[1], 0), 0),
    all = rows(g, u).reduce((a, r) => a + r.p.reduce((x, q) => x + q[1], 0), 0),
    list = named(dim === 'AgeGroup' ? 'AgeGroupV2' : dim, rows(g, v))
      .map((r) => {
        const imp = sum(v, r.id),
          clk = sum(c, r.id),
          usdOf = sum(u, r.id);
        return {
          id: r.id,
          name: r.name,
          color: r.color,
          imp,
          v: imp ? (clk / imp) * 100 : 0,
          usd: usdOf,
          right: all ? `${Math.round((usdOf / all) * 100)} % du budget` : null,
        };
      })
      .filter((x) => x.imp >= 100)
      .sort((a, b) => b.usd - a.usd)
      .slice(0, 6),
    failed = [u, v, c].some((k) => g.q[k] && g.q[k].bad);
  if (failed && !list.length) return null;
  return card(
    { key: 'who', icon: 'user', title: 'Qui clique ?', sub: 'Le CTR de chaque groupe, et sa part de ton budget' },
    h(
      'div',
      { class: 'segline' },
      seg(
        dim,
        Object.entries(WHO),
        (x) => {
          S.form.who = x;
          need(S.id, whoKeys(x, cfg.range), 0);
          redraw();
        },
        'Groupe',
      ),
    ),
    has(g, v) && has(g, c) ? (list.length ? hbars(list, pct) : empty('info', 'Pas assez d’impressions sur cette période')) : skeleton(1, 'tall'),
  );
}

// ---------- Les miniatures de l'accueil ----------
function homeCard(g) {
  const list = homeShots(g).slice(0, 8);
  if (!list.length) return null;
  const note = rankShots(list),
    all = list.reduce((a, x) => a + x.imp, 0);
  return card(
    {
      key: 'home',
      icon: 'algo',
      title: 'Tes miniatures sur l’accueil',
      help: 'miniahome',
      sub: 'Gratuites, 28 derniers jours : Roblox les essaie tout seul et garde celles qui marchent',
    },
    h(
      'div',
      { class: 'shotgrid' },
      list.map((x) => {
        const v = VERDICT[note.get(x.key)];
        return h(
          'div',
          { class: 'shotc' + (note.get(x.key) === 'best' ? ' best' : ''), key: x.key },
          h('div', { class: 'pic' }, picture(x, `Miniature ${x.n}`, v), v ? h('span', { class: 'tag ' + v[1] }, v[0]) : null),
          h(
            'div',
            { class: 'bd' },
            h('div', { class: 'tv' }, h('b', null, pct(x.ctr)), h('small', null, 'lancent et restent')),
            h('p', null, `${short(x.imp)} affichages`),
            h('p', null, `${short(x.clk)} vraies parties`),
            h('i', { class: 'share', style: `--w:${Math.max(1.5, (x.imp / all) * 100)}%` }),
          ),
        );
      }),
    ),
  );
}

// ---------- L'écran ----------
// Ses cartes, pour les réglages : sans pub, ou avant la première lecture, l'écran ne les montre pas encore.
export const CARDS = [
  ...['Dépensé', 'Impressions', 'Clics', 'CTR', 'Joueurs venus des pubs', 'Prix d’un joueur'].map((x) => [x, x]),
  ['shots', 'Tes miniatures'],
  ['curve', 'Jour après jour'],
  ['who', 'Qui clique ?'],
  ['home', 'Tes miniatures sur l’accueil'],
];
export const pubsExtras = () => [...(cfg.range === 1 ? ['adUsdH', 'adVueH', 'adClicH'] : []), ...whoKeys(whoDim(), cfg.range)];
// Il manque le droit de lire les campagnes : on le dit avec son nom exact, et on y emmène.
function rightBanner(g) {
  const st = g.ads && g.ads.status,
    r = rightsOf(me()).find((x) => x.id === 'ads');
  if (!(st === 401 || st === 403) && r.ok !== false) return null;
  if (st === 200) return null;
  return h(
    'div',
    { class: 'banner w', key: 'right' },
    icon('key', 20),
    h(
      'div',
      null,
      h('b', null, 'Il manque un droit à ta clé pour voir les noms et les images'),
      h(
        'p',
        null,
        'Les dépenses et le CTR marchent déjà. Pour le nom, le budget et les miniatures de chaque campagne, ajoute ',
        h('code', null, RIGHTS[2].scope),
        ' (en lecture seule).',
      ),
      h(
        'div',
        { class: 'btns' },
        btn('Ajouter ce droit', () => go('key'), { kind: 'small', icon: 'key', size: 15 }),
      ),
    ),
  );
}
export function pubs(g) {
  const { n, from, to } = range(),
    T = adTable(g, from, to),
    x = T.total,
    y = T.before,
    // une période d'avant presque vide ne se compare pas, ni les deux premières heures d'une journée
    fair = y.usd > x.usd * 0.1 && (n > 1 || Date.now() - to * DAY > 2 * HOUR),
    cmp = (a, b, o) => (fair ? delta(a, b, null, o) : null),
    who = adPlayers(g, from, to),
    ex = who.till == null ? who : adPlayers(g, from - n, who.till - n), // le même nombre de jours publiés
    head = h(
      'div',
      { class: 'ph' },
      h('div', null, h('h1', null, 'Pubs'), h('p', null, 'Ce que tu dépenses, ce que ça ramène, et quelle miniature marche.')),
      seg(
        n,
        RANGE,
        (v) => {
          setCfg('range', v);
          redraw();
        },
        'Période',
      ),
    );
  if (!adsReady(g)) return [head, h('div', { class: 'grid six', key: 'k' }, skeleton(6)), h('div', { class: 'skel tall', key: 'w' })];
  if (!hasAds(g))
    return [
      head,
      rightBanner(g),
      card(
        { key: 'none' },
        empty(
          'megaphone',
          'Aucune pub pour ce jeu ces 60 derniers jours',
          'Dès qu’une campagne tourne, tu verras ici la dépense, le CTR et chaque miniature, sans ouvrir le gestionnaire de pubs.',
          h(
            'div',
            { class: 'btns' },
            btn('Ouvrir le gestionnaire de pubs', () => openLink(MANAGER(g.id)), { kind: 'ghost', icon: 'out' }),
          ),
        ),
      ),
      homeCard(g),
    ];
  const got = ready(g),
    note = got.ok ? noteOf(g, freshDay(g)) : { p: null, wait: true },
    line = (k, color) => {
      const p = bare(filled(bare(pts(g, k)), (to - Math.max(13, Math.min(29, n - 1))) * DAY, to * DAY));
      return p.some((q) => q[1] > 0) ? spark(p, color) : null;
    },
    win = (k) => () => openWin(k, { span: n === 7 ? 'j7' : n === 60 ? 'j60' : 'j30' });
  return [
    head,
    rightBanner(g),
    h(
      'div',
      { class: `card verdict rise${note.p == null ? '' : ` lv${note.lv.id}`}`, key: 'verdict' },
      note.p == null
        ? h(
            'div',
            { class: 'vl' },
            icon('wait', 20),
            h(
              'div',
              null,
              h('b', null, note.wait ? 'Calcul du verdict…' : 'Pas encore de verdict'),
              h('p', null, note.wait ? `${got.done} chiffres reçus sur ${got.total}. La première fois, ça peut prendre une minute.` : lacks(note)),
            ),
          )
        : h(
            'button',
            { class: 'vl', type: 'button', onclick: () => openWin('note', { day: note.to }) },
            h('span', { class: `npill lv${note.lv.id}` }, h('b', null, String(note.p)), h('small', null, 'sur 100')),
            h(
              'div',
              null,
              h('b', null, note.title),
              h(
                'p',
                null,
                note.verdict === 'tot'
                  ? lacks(note)
                  : note.verdict === 'home'
                    ? note.fix[1]
                    : `À faire en premier : ${note.fix[0].charAt(0).toLowerCase()}${note.fix[0].slice(1)}.`,
              ),
            ),
            icon('right', 18),
          ),
      testStrip(g),
    ),
    h(
      'div',
      { class: 'grid six', key: 'tiles' },
      tile({
        name: 'Dépensé',
        icon: 'wallet',
        color: C.orange,
        help: 'adUsd',
        v: x.usd,
        fmt: usd,
        tag: cmp(x.usd, y.usd, { neutral: true }),
        note: n === 1 ? 'depuis minuit UTC' : `${n} derniers jours`,
        spark: line('adUsd', C.orange),
        go: win('adUsd'),
      }),
      tile({
        name: 'Impressions',
        icon: 'eye',
        color: C.blue,
        help: 'adVue',
        v: x.imp,
        fmt: short,
        tag: cmp(x.imp, y.imp, { neutral: true }),
        note: 'fois où la pub s’est affichée',
        spark: line('adVue', C.blue),
        go: win('adVue'),
      }),
      tile({
        name: 'Clics',
        icon: 'click',
        color: C.aqua,
        help: 'adClic',
        v: x.clk,
        fmt: short,
        tag: cmp(x.clk, y.clk, { neutral: true }),
        note: x.clk ? `${usd(x.usd / x.clk)} par clic` : 'aucun clic',
        spark: line('adClic', C.aqua),
        go: win('adClic'),
      }),
      tile({
        name: 'CTR',
        icon: 'percent',
        color: C.violet,
        help: 'adCtr',
        v: x.ctr,
        fmt: pct,
        tag: cmp(x.ctr, y.ctr),
        note: 'clics sur 100 impressions',
        go: win('adCtr'),
      }),
      tile({
        name: 'Joueurs venus des pubs',
        icon: 'spark',
        color: C.green,
        help: 'adNew',
        v: who.n,
        fmt: short,
        tag: who.n != null ? cmp(who.n, ex.n) : null,
        note:
          who.n == null
            ? `Roblox le publie ${who.soon ? 'aujourd’hui' : 'demain'} vers 18 h`
            : who.till < to
              ? `nouveaux, jusqu’au ${dayName(who.till)}`
              : 'nouveaux joueurs',
        go: win('adNew'),
      }),
      tile({
        name: 'Prix d’un joueur',
        icon: 'receipt',
        color: C.magenta,
        help: 'adCpn',
        v: who.cost,
        fmt: usd,
        tag: who.cost != null ? cmp(who.cost, ex.cost, { bad: true }) : null,
        note: who.n == null ? `${who.soon ? 'aujourd’hui' : 'demain'} vers 18 h` : 'par nouveau joueur',
        go: win('adCpn'),
      }),
    ),
    fair
      ? h(
          'p',
          { class: 'note vsnote', key: 'vs' },
          n === 1 ? 'Les flèches comparent avec hier à la même heure.' : `Les flèches comparent avec les ${n} jours d’avant.`,
        )
      : null,
    shotsCard(g, T),
    curveCard(g, T),
    ...campaigns(g, T),
    h('div', { class: 'cols', key: 'c2' }, whoCard(g, T), homeCard(g)),
    h(
      'div',
      { class: 'foot2', key: 'foot' },
      h(
        'p',
        { class: 'note' },
        `Dépenses, impressions et clics arrivent presque en direct (lu à ${clock((g.q.adUsd || {}).at || Date.now())}). Roblox ne donne pas à une clé les lectures ni le temps de jeu par miniature : pour ces deux chiffres, il reste son gestionnaire de pubs.`,
      ),
      h(
        'div',
        { class: 'btns' },
        btn('Ouvrir le gestionnaire de pubs', () => openLink(MANAGER(g.id)), { kind: 'ghost small', icon: 'out', size: 15 }),
      ),
    ),
  ];
}
