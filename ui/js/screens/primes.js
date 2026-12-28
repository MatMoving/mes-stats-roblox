// Les récompenses créateur à l'écran : la tuile et la carte de l'écran Ventes, et la grande fenêtre.
import { h } from '../core/dom.js';
import { icon } from '../ui/icons.js';
import { card, tile, tag, btn, hbars, empty, skeleton } from '../ui/parts.js';
import { chart, spark, C } from '../ui/chart.js';
import { dress } from '../ui/names.js';
import { openWin } from '../core/nav.js';
import { openLink } from '../core/bridge.js';
import { DAY, today, dayName, robux, short, int, pct, usd, nf } from '../core/format.js';
import { has } from '../data/roblox.js';
import { val, curve, lastKnown } from '../data/day.js';
import { rewards, given, unlock, hub, paid, until, HOLD } from '../data/primes.js';
import { earned, bonus, rough, devex, RATE } from '../data/argent.js';
import { compare } from './chemins.js';

const COLOR = C.aqua;
// Une somme de Robux, avec « ≈ » quand c'est une estimation de l'application.
const about = (x) => (v) => (x.est && v != null ? '≈ ' : '') + robux(v == null ? v : Math.round(v));
const known = (g) => given(g) === 'oui' || (given(g) === 'non' && has(g, 'actN') && has(g, 'actT'));
// Ce que rapporte chaque type de récompense, en une phrase.
const WHY = {
  daily: '5 Robux par jour pour chaque dépensier actif qui joue au moins 10 minutes',
  signups: '35 % des premiers achats d’un joueur venu sur Roblox grâce à ton jeu',
  reactivations: '35 % des premiers achats d’un joueur revenu après 60 jours d’absence',
};
const why = (id) => WHY[Object.keys(WHY).find((k) => String(id).toLowerCase().startsWith(k))] || null;
// Les journées connues d'une période : [jour, Robux].
function days(g, from, to) {
  const out = [];
  for (let d = from; d <= to; d++) {
    const v = val(g, 'rew', d).v;
    if (v != null) out.push([d, v]);
  }
  return out;
}

// ---------- Les tuiles ----------
export function rewardTile(g, n) {
  const t = today(),
    one = n === 1 ? lastKnown(g, 'rew') : null,
    x = rewards(g, one ?? t - n, one ?? t - 1),
    v = known(g) ? x.total : null,
    c = curve(g, 'rew', Math.max(14, n), false).map((p) => [p[0], p[1]]);
  return tile({
    key: 'prime',
    name: 'Récompenses créateur',
    icon: 'gift',
    color: COLOR,
    help: 'rew',
    v,
    fmt: about(x),
    tag: x.est && v != null ? tag('estimation', 'dash') : null,
    note: v == null ? 'en attente de Roblox…' : one != null ? `${dayName(one)}, dernier jour publié` : `${n} derniers jours`,
    spark: c.length > 2 && c.some((p) => p[1] > 0) ? spark(c, COLOR) : null,
    go: () => openWin('rew'),
  });
}
export function totalTile(g, n) {
  const l = earned(g, n),
    f = about({ est: rough(g) }),
    v = l.length && known(g) ? l.reduce((a, p) => a + p[1], 0) : null,
    b = bonus(g, n);
  return tile({
    key: 'gain',
    name: 'Total gagné',
    icon: 'wallet',
    color: C.orange,
    help: 'tot',
    v,
    fmt: f,
    note: v == null ? 'en attente de Roblox…' : b ? `dont ${f(b)} de récompenses${rough(g) ? ' estimées' : ''}` : `${n} derniers jours`,
    spark: l.length > 2 ? spark(l, C.orange) : null,
    go: () => openWin('tot'),
  });
}

// ---------- La courbe ----------
// Trait plein : validé. Tirets : Roblox peut encore le changer. Les deux se touchent.
function lines(g, from, to, o = {}) {
  const ok = [],
    wait = [],
    est = given(g) === 'non';
  let sure = null; // dernier jour validé
  for (let d = from; d <= to; d++) {
    const x = paid(g, d);
    if (x && !x.soft) sure = d;
  }
  for (const [d, v] of days(g, from, to)) (sure != null && d <= sure ? ok : wait).push([d * DAY, v]);
  if (ok.length && wait.length) wait.unshift(ok[ok.length - 1]);
  return chart({
    h: 210,
    dom: [from * DAY, to * DAY],
    fmt: about({ est }),
    axis: short,
    whole: true,
    under: true,
    series: [
      ok.length ? { id: 'ok', name: 'Validées par Roblox', color: COLOR, p: ok, fill: true } : null,
      wait.length
        ? { id: 'wait', name: est ? 'Estimation de l’appli' : 'Pas encore validées par Roblox', color: COLOR, p: wait, fill: true, wait: true }
        : null,
    ].filter(Boolean),
    ...o,
  });
}

// ---------- Les morceaux de la carte ----------
const fig = ([a, b, c]) => h('div', { class: 'fig', key: a }, h('small', null, a), h('b', null, b), c ? h('small', null, c) : null);
// Quand ces Robux arrivent-ils ?
function locked(g) {
  const u = unlock(g),
    all = rewards(g, 0, today()),
    next = all.total > all.held ? 'Les prochains' : 'Les premiers';
  return u
    ? h(
        'div',
        { class: 'plan lock', key: 'lock' },
        icon('lock', 15),
        h('span', null, `Roblox garde ces Robux ${HOLD} jours avant de te les donner. ${next} arrivent vers le `, h('strong', null, dayName(u.day))),
      )
    : null;
}
function kinds(x) {
  const l = dress('prime', x.kinds).sort((a, b) => b.v - a.v);
  return l.length
    ? h(
        'div',
        { class: 'sub', key: 'kinds' },
        h('h4', null, 'D’où elles viennent'),
        hbars(
          l.map((k) => ({ ...k, sub: why(k.id) })),
          robux,
        ),
      )
    : null;
}
// Combien de dépensiers actifs ont compté : c'est là qu'il y a des Robux à gagner.
function reach(x) {
  if (!(x.came >= 10)) return null;
  return h(
    'div',
    { class: 'sub', key: 'reach' },
    h('h4', null, 'Dépensiers actifs venus dans ton jeu'),
    hbars(
      [
        { id: 'came', name: 'Venus', color: C.blue, v: x.came },
        { id: 'made', name: 'Restés 10 minutes et comptés', color: COLOR, v: x.made, right: pct((x.made / x.came) * 100) },
      ],
      int,
    ),
    h(
      'p',
      { class: 'note' },
      'Les autres sont partis avant 10 minutes, ou ton jeu n’était pas dans les trois premiers qu’ils ont lancés ce jour-là. Chacun aurait rapporté 5 Robux.',
    ),
  );
}
const seeHub = (g, kind = 'small ghost') => btn('Voir sur Roblox', () => openLink(hub(g.id)), { icon: 'out', kind });
// Roblox refuse ce chiffre aux applications : on le dit, et on montre où est le vrai.
const closed = (g) =>
  h(
    'div',
    { class: 'banner slim fold', key: 'closed' },
    icon('info', 19),
    h(
      'div',
      null,
      h('b', null, 'Roblox ne donne pas encore ce chiffre aux applications.'),
      h(
        'span',
        null,
        'Voici une estimation, d’après tes dépensiers actifs et leur temps de jeu. Elle peut se tromper de moitié. L’appli redemande le vrai chiffre plusieurs fois par jour.',
      ),
    ),
    seeHub(g, 'small'),
  );
const NONE = 'Roblox donne 5 Robux par jour pour chaque dépensier actif (9,99 $ dépensés sur Roblox en 60 jours) qui joue au moins 10 minutes.';
const perDay = (v) => (v == null ? '—' : `${nf(v < 10 ? 1 : 0).format(v)} R$`);

// ---------- La carte de l'écran Ventes ----------
export function rewardsCard(g, n) {
  const t = today(),
    x = rewards(g, t - n, t - 1),
    all = rewards(g, 0, t),
    list = days(g, t - n, t - 1),
    mean = list.length ? x.total / list.length : null,
    f = about(x),
    body = !known(g)
      ? skeleton(1, 'tall')
      : x.est
        ? [
            closed(g),
            h('div', { class: 'figs top', key: 'figs' }, [
              fig([
                `${n} derniers jours`,
                f(x.total),
                `sans doute entre ${robux(Math.round(x.total * 0.55))} et ${robux(Math.round(x.total * 1.7))}`,
              ]),
              fig(['Par jour, en moyenne', mean == null ? '—' : `≈ ${perDay(mean)}`]),
            ]),
            lines(g, t - Math.max(7, n), t - 1),
          ]
        : all.total
          ? [
              h(
                'div',
                { class: 'figs c4 top', key: 'figs' },
                [
                  [`${n} derniers jours`, robux(x.total)],
                  ['Par jour, en moyenne', perDay(mean)],
                  ['Encore bloquées', robux(all.held), `pendant ${HOLD} jours`],
                  ['Débloquées', robux(all.total - all.held), 'sur les 4 derniers mois'],
                ].map(fig),
              ),
              locked(g),
              lines(g, t - Math.max(7, n), t - 1),
              h('div', { class: 'cols2', key: 'parts' }, kinds(x), reach(x)),
            ]
          : [empty('gift', 'Pas encore de récompense', NONE, seeHub(g)), reach(x)];
  return card(
    {
      key: 'rew',
      icon: 'gift',
      title: 'Récompenses créateur par jour',
      help: 'rew',
      sub: 'Des Robux que Roblox te donne en plus des ventes',
      right:
        known(g) && !x.est && all.total
          ? h('button', { class: 'tag', type: 'button', onclick: () => openLink(hub(g.id)) }, 'Sur Roblox', icon('out', 13))
          : null,
    },
    body,
  );
}

// ---------- Les grandes fenêtres ----------
export function rewardsBody(g, n, tall) {
  if (!known(g)) return { wait: true };
  const t = today(),
    x = rewards(g, t - n, t - 1),
    f = about(x),
    list = days(g, t - n, t - 1);
  if (!list.length) return { empty: true };
  const best = list.reduce((a, b) => (b[1] > a[1] ? b : a));
  return {
    node: lines(g, t - n, t - 1, { h: tall }),
    stats: [
      ['Total', f(x.total), `${x.est ? '≈ ' : ''}${usd(x.total * RATE)} avec DevEx`],
      ['Meilleur jour', f(best[1]), best[1] ? dayName(best[0]) : ''],
      ['Par jour', (x.est ? '≈ ' : '') + perDay(x.total / list.length), 'en moyenne'],
    ],
    parts: x.est ? closed(g) : [locked(g), h('div', { class: 'cols2', key: 'parts' }, kinds(x), reach(x))],
    note: x.est ? '' : 'Roblox publie ce chiffre un à deux jours après la journée.',
  };
}
export function totalBody(g, n, tall) {
  if (!has(g, 'rev') || !known(g)) return { wait: true };
  const t = today(),
    est = rough(g),
    f = about({ est }),
    of = (k) => curve(g, k, n, false).map((p) => [p[0], p[1]]),
    sales = of('rev'),
    gifts = of('rew'),
    sum = (l) => l.reduce((a, p) => a + p[1], 0),
    all = sum(sales) + sum(gifts),
    part = (l) => (all ? pct((sum(l) / all) * 100) : ''),
    money = devex(g, t - n, t - 1),
    list = [
      { id: 'rev', name: 'Ventes', color: C.yellow, p: sales },
      { id: 'rew', name: est ? 'Récompenses (estimées)' : 'Récompenses créateur', color: COLOR, p: gifts, to: until(g) * DAY },
    ].filter((x) => x.p.length);
  if (!list.length) return { empty: true };
  return {
    node: compare('total', list, (t - n) * DAY, (t - 1) * DAY, { h: tall, fmt: robux, axis: short, whole: true }),
    note: est
      ? 'Roblox ne donne pas encore les récompenses aux applications : elles sont estimées, et peuvent se tromper de moitié.'
      : 'Les récompenses sont publiées un jour après les ventes.',
    stats: [
      ['Total', f(all), money == null ? '' : `environ ${usd(money)} avec DevEx`],
      ['Ventes', robux(sum(sales)), part(sales)],
      ['Récompenses', f(sum(gifts)), part(gifts)],
    ],
  };
}
