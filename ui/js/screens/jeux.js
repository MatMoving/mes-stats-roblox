// Tous mes jeux : le total, puis une carte par jeu.
import { h, num } from '../core/dom.js';
import { icon } from '../ui/icons.js';
import { card, tile, seg, tag, btn, toast } from '../ui/parts.js';
import { spark, C } from '../ui/chart.js';
import { slot } from '../ui/names.js';
import { gamesOrder } from '../ui/ordre.js';
import { cfg, setCfg, me, removeGame } from '../core/store.js';
import { S, redraw, openGame, openWin, go } from '../core/nav.js';
import { DAY, HOUR, today, dayOf, int, short, robux, usd } from '../core/format.js';
import { G, pts, has } from '../data/roblox.js';
import { playersNow, isLive } from '../data/live.js';
import { kpi } from '../data/day.js';
import { lastRank } from '../data/bench.js';
import { devex, earned, bonus, rough } from '../data/argent.js';
import { KEYS, dots6 } from './resume.js';
import { compare } from './chemins.js';
import { notePill } from './potentiel.js';

export const gameIcon = (x, size) =>
  x && x.icon
    ? h('img', { class: 'gi', src: x.icon, alt: '', width: size, height: size, loading: 'lazy' })
    : h(
        'span',
        { class: 'gi', style: `width:${size}px;height:${size}px`, 'aria-hidden': 'true' },
        ((x && x.name) || '?').trim().charAt(0).toUpperCase(),
      );
const total = (list) => {
  const v = list.filter((x) => x != null);
  return v.length ? v.reduce((a, b) => a + b, 0) : null;
};
const robToday = (g) =>
  has(g, 'robH')
    ? pts(g, 'robH')
        .filter((p) => p[0] >= today() * DAY)
        .reduce((a, p) => a + p[1], 0)
    : null;
// Additionne les courbes de plusieurs jeux, point par point.
const merge = (lists) => {
  const m = new Map();
  for (const l of lists) for (const p of l) m.set(p[0], (m.get(p[0]) || 0) + p[1]);
  return [...m].sort((a, b) => a[0] - b[0]);
};

// Retirer un jeu : on demande d'abord, puis on peut encore annuler.
function sure(p, game) {
  const stop = (fn) => (e) => {
    e.stopPropagation();
    S.form.drop = '';
    if (fn) fn();
    redraw();
  };
  return h(
    'div',
    { class: 'sure', key: 'sure', onclick: stop() },
    h('b', null, `Retirer « ${game.name} » ?`),
    h('p', null, 'Seulement de l’appli : le jeu reste sur Roblox.'),
    h(
      'div',
      { class: 'btns' },
      btn(
        'Retirer',
        stop(() => {
          const undo = removeGame(p, game.universeId, redraw);
          toast(`${game.name} est retiré`, '', { label: 'Annuler', run: undo });
          if (!p.games.length) go('add');
        }),
        { kind: 'danger small', icon: 'trash', size: 15 },
      ),
      btn('Garder', stop(), { kind: 'ghost small' }),
    ),
  );
}
export function jeux() {
  const p = me(),
    t = today(),
    list = p.games.map((x, i) => {
      const g = G(x.universeId),
        now = playersNow(g);
      return {
        x,
        g,
        color: slot(i),
        now: now.v,
        today: robToday(g),
        dau: kpi(g, 'dau', 1),
        hours: pts(g, 'ccuH').filter((q) => q[0] > Date.now() - 25 * HOUR),
        marks: Object.keys(KEYS).map((k) => ({ k, r: lastRank(g, k) })),
      };
    });
  const by = {
      live: (a, b) => (b.now || 0) - (a.now || 0),
      robux: (a, b) => (b.today || 0) - (a.today || 0),
      joueurs: (a, b) => (b.dau.v || 0) - (a.dau.v || 0),
      nom: (a, b) => a.x.name.localeCompare(b.x.name),
    },
    order = gamesOrder(),
    ranked = cfg.sort === 'moi' ? order.map((x) => list.find((y) => y.x === x)) : [...list].sort(by[cfg.sort] || by.live);
  // ventes et récompenses créateur des `n` derniers jours
  const week = (n) =>
      total(
        list.map(({ g }) => {
          const l = earned(g, n);
          return l.length ? l.reduce((a, p) => a + p[1], 0) : null;
        }),
      ),
    money = (n) => total(list.map(({ g }) => devex(g, t - n, t - 1))),
    // « ≈ » dès que les récompenses d'un des jeux sont estimées
    guess = list.some(({ g }) => rough(g) && bonus(g, 30) > 0),
    about = (v) => (guess && v != null ? '≈ ' : '') + robux(v == null ? v : Math.round(v)),
    note = (n) => {
      const v = money(n),
        b = total(list.map(({ g }) => bonus(g, n)));
      return v == null ? 'en attente de Roblox…' : `${b ? `dont ${about(b)} de récompenses, ` : ''}environ ${usd(v)} avec DevEx`;
    };
  const w7 = week(7),
    w30 = week(30),
    hours = merge(list.map((x) => x.hours)),
    days = merge(list.map(({ g }) => earned(g, 30)));
  return [
    h(
      'div',
      { class: 'ph' },
      h(
        'div',
        null,
        h('span', { class: 'eyebrow' }, `Bonjour ${p.name}`),
        h('h1', null, 'Mes jeux'),
        h('p', null, list.length > 1 ? `${list.length} jeux suivis` : 'Un jeu suivi'),
      ),
    ),
    h(
      'div',
      { class: 'grid', key: 't' },
      tile({
        name: 'En jeu maintenant',
        go: () => openWin('all:ccu'),
        icon: 'joueurs',
        color: C.blue,
        help: 'ccu',
        live: list.some((x) => isLive(x.g)),
        v: total(list.map((x) => x.now)),
        fmt: int,
        note: 'tous tes jeux',
        spark: hours.length > 2 ? spark(hours, C.blue) : null,
      }),
      tile({
        name: 'Robux du jour',
        go: () => openWin('all:rev'),
        icon: 'ventes',
        color: C.yellow,
        help: 'robjour',
        v: total(list.map((x) => x.today)),
        fmt: robux,
        note: 'depuis minuit UTC',
      }),
      tile({
        name: 'Robux sur 7 jours',
        go: () => openWin('all:rev', { first: 'j7' }),
        icon: 'ventes',
        color: C.yellow,
        help: 'devex',
        v: w7,
        fmt: about,
        note: note(7),
        spark: days.length > 6 ? spark(days.slice(-7), C.yellow) : null,
      }),
      tile({
        name: 'Robux sur 30 jours',
        go: () => openWin('all:rev', { first: 'j30' }),
        icon: 'ventes',
        color: C.yellow,
        help: 'devex',
        v: w30,
        fmt: about,
        note: note(30),
        spark: days.length > 6 ? spark(days, C.yellow) : null,
      }),
    ),
    h(
      'div',
      { class: 'st', key: 'st' },
      'Choisis un jeu',
      h(
        'div',
        { class: 'btns' },
        list.length > 1
          ? seg(
              cfg.sort,
              [['live', 'En jeu'], ['robux', 'Robux'], ['nom', 'Nom'], cfg.games.length ? ['moi', 'Mon ordre'] : null].filter(Boolean),
              (v) => {
                setCfg('sort', v);
                redraw();
              },
              'Trier',
            )
          : null,
        btn('Ajouter', () => go('add'), { kind: 'ghost only-wide', icon: 'plus' }),
      ),
    ),
    h(
      'div',
      { class: 'games', key: 'g' },
      ranked.map((x) =>
        h(
          'button',
          { class: 'game rise', type: 'button', key: x.x.universeId, onclick: () => openGame(x.x.universeId) },
          h(
            'div',
            { class: 'cv' },
            x.x.cover ? h('img', { src: x.x.cover, alt: '', loading: 'lazy' }) : null,
            h(
              'span',
              { class: 'on' },
              h('i', { class: 'dot' + (x.now > 0 ? ' online' : ' off') }),
              num(x.now, (v) => (v == null ? '…' : `${int(v)} en jeu`), true),
            ),
            h(
              'span',
              {
                class: 'rm',
                role: 'button',
                tabindex: '0',
                title: 'Retirer de l’appli',
                'aria-label': `Retirer ${x.x.name} de l’appli`,
                onclick: (e) => {
                  e.stopPropagation();
                  S.form.drop = x.x.universeId;
                  redraw();
                },
                onkeydown: (e) => {
                  if (e.key === 'Enter' || e.key === ' ') e.currentTarget.click();
                },
              },
              icon('close', 17),
            ),
          ),
          S.form.drop === x.x.universeId ? sure(p, x.x) : null,
          h(
            'div',
            { class: 'bd' },
            h('div', { class: 'nm' }, gameIcon(x.x, 38), h('span', null, x.x.name)),
            x.g.auth ? tag('Roblox refuse la clé pour ce jeu', 'b', 'alert') : null,
            h(
              'div',
              { class: 'f3' },
              h('div', null, h('small', null, 'Joueurs hier'), h('b', null, num(x.dau.v, short))),
              h('div', null, h('small', null, 'Robux du jour'), h('b', null, num(x.today, robux))),
              h(
                'div',
                null,
                h('small', null, 'Potentiel'),
                notePill(x.g) ||
                  (x.marks.some((q) => q.r) ? dots6(x.marks) : h('b', { class: 'none' }, x.g.auth || Object.keys(x.g.cards).length ? '—' : '…')),
              ),
            ),
            x.hours.length > 2 ? spark(x.hours, x.color, 36) : null,
          ),
        ),
      ),
    ),
    list.length > 1
      ? h(
          'div',
          { class: 'cols', key: 'c' },
          card(
            { key: 'ch', icon: 'activity', title: 'Joueurs en jeu, tous mes jeux', sub: '24 dernières heures' },
            hours.length > 2
              ? compare(
                  'jeuxH',
                  list.map((x) => ({ id: x.x.universeId, name: x.x.name, color: x.color, p: x.hours })),
                  hours[0][0],
                  hours[hours.length - 1][0],
                  { x: 'hour', step: HOUR, h: 220, fmt: int },
                )
              : h('div', { class: 'skel tall' }),
          ),
          card(
            {
              key: 'cr',
              icon: 'ventes',
              title: 'Robux par jour, tous mes jeux',
              sub: `Ventes et récompenses créateur${guess ? ' (estimées)' : ''}, 30 derniers jours`,
            },
            days.length
              ? compare(
                  'jeuxR',
                  list.map((x) => ({
                    id: x.x.universeId,
                    name: x.x.name,
                    color: x.color,
                    p: earned(x.g, 30),
                  })),
                  (dayOf(days[days.length - 1][0]) - 29) * DAY,
                  days[days.length - 1][0],
                  { h: 220, fmt: robux },
                )
              : h('div', { class: 'skel tall' }),
          ),
        )
      : null,
  ];
}
