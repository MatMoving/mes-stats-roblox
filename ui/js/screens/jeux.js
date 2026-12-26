// Tous mes jeux : le total, puis une carte par jeu.
import { h, num } from '../core/dom.js';
import { card, tile, seg, source, tag, btn } from '../ui/parts.js';
import { chart, spark, C } from '../ui/chart.js';
import { slot } from '../ui/names.js';
import { cfg, setCfg, me } from '../core/store.js';
import { redraw, openGame, go } from '../core/nav.js';
import { DAY, HOUR, today, int, short, robux, usd } from '../core/format.js';
import { G, pts, has } from '../data/roblox.js';
import { playersNow, isLive } from '../data/live.js';
import { kpi, val, curve } from '../data/day.js';
import { devex } from './details.js';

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
      };
    });
  const by = {
      live: (a, b) => (b.now || 0) - (a.now || 0),
      robux: (a, b) => (b.today || 0) - (a.today || 0),
      joueurs: (a, b) => (b.dau.v || 0) - (a.dau.v || 0),
      nom: (a, b) => a.x.name.localeCompare(b.x.name),
    },
    sorted = [...list].sort(by[cfg.sort] || by.live);
  const week = (n) =>
      total(
        list.map(({ g }) => {
          let s = 0,
            any = false;
          for (let d = t - n; d < t; d++) {
            const v = val(g, 'rev', d).v;
            if (v != null) {
              s += v;
              any = true;
            }
          }
          return any ? s : null;
        }),
      ),
    money = (n) => total(list.map(({ g }) => devex(g, t - n, t - 1))),
    est = (v) => (v == null ? '' : `environ ${usd(v)} avec DevEx`);
  const w7 = week(7),
    w30 = week(30),
    hours = merge(list.map((x) => x.hours)),
    days = merge(list.map(({ g }) => curve(g, 'rev', 30, false)));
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
        icon: 'ventes',
        color: C.yellow,
        help: 'robjour',
        v: total(list.map((x) => x.today)),
        fmt: robux,
        note: 'depuis minuit UTC',
      }),
      tile({
        name: 'Robux sur 7 jours',
        icon: 'ventes',
        color: C.yellow,
        help: 'devex',
        v: w7,
        fmt: robux,
        note: est(money(7)) || 'en attente de Roblox…',
        spark: days.length > 6 ? spark(days.slice(-7), C.yellow) : null,
      }),
      tile({
        name: 'Robux sur 30 jours',
        icon: 'ventes',
        color: C.yellow,
        help: 'devex',
        v: w30,
        fmt: robux,
        note: est(money(30)) || 'en attente de Roblox…',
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
              [
                ['live', 'En jeu'],
                ['robux', 'Robux'],
                ['nom', 'Nom'],
              ],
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
      sorted.map((x) =>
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
              h('i', { class: 'dot' + (isLive(x.g) ? '' : ' off') }),
              num(x.now, (v) => (v == null ? '…' : `${int(v)} en jeu`), true),
            ),
          ),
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
              h('div', null, h('small', null, 'Chiffres'), source(x.dau.src, true) || h('b', null, '—')),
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
              ? chart({
                  type: 'stack',
                  x: 'hour',
                  h: 210,
                  slots: 25,
                  dom: [hours[0][0], hours[hours.length - 1][0]],
                  fmt: int,
                  axis: short,
                  series: list.map((x) => ({ id: x.x.universeId, name: x.x.name, color: x.color, p: x.hours })),
                })
              : h('div', { class: 'skel tall' }),
          ),
          card(
            { key: 'cr', icon: 'ventes', title: 'Robux par jour, tous mes jeux', sub: '30 derniers jours' },
            days.length
              ? chart({
                  type: 'stack',
                  h: 210,
                  slots: 30,
                  dom: [(t - 30) * DAY, (t - 1) * DAY],
                  fmt: robux,
                  axis: short,
                  series: list.map((x) => ({
                    id: x.x.universeId,
                    name: x.x.name,
                    color: x.color,
                    p: curve(x.g, 'rev', 30, false).map((q) => [q[0], q[1]]),
                  })),
                })
              : h('div', { class: 'skel tall' }),
          ),
        )
      : null,
  ];
}
