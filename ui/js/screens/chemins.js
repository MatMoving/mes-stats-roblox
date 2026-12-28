// Les courbes par chemin d'arrivée (accueil, pubs, Moments, recherche, amis…), présentées comme sur le Creator Hub.
import { h } from '../core/dom.js';
import { icon } from '../ui/icons.js';
import { card, seg, delta, empty, skeleton } from '../ui/parts.js';
import { chart } from '../ui/chart.js';
import { dress } from '../ui/names.js';
import { cfg, setCfg } from '../core/store.js';
import { S, redraw } from '../core/nav.js';
import { DAY, int, short, nf, dayName } from '../core/format.js';
import { rows, has, need } from '../data/roblox.js';
import { filled, endOf, duel } from '../data/paths.js';

// Ce qu'on compte : tout le monde, ou seulement les nouveaux (ceux qui ont vu le jeu, puis ceux qui l'ont lancé).
const COUNT = {
  joueurs: { q: 'src', name: 'Joueurs', sub: 'Tous les joueurs du jour', unit: 'joueurs' },
  vu: { q: 'imp', name: 'L’ont vu', sub: 'Nouvelles personnes à qui Roblox a montré ton jeu', unit: 'vues' },
  lance: { q: 'srcNew', name: 'L’ont lancé', sub: 'Nouveaux joueurs qui ont lancé ton jeu', unit: 'nouveaux joueurs' },
};
const INK = 'var(--ink2)';
// Courbes masquées par l'utilisateur, retenues d'une fois sur l'autre. Au départ, seul le total est masqué.
export const hideOf = (key) => ({
  list: (cfg.off && cfg.off[key]) || ['total'],
  set: (list) => setCfg('off', { ...cfg.off, [key]: list }),
});
// Plusieurs courbes à comparer, avec leur total en option.
export function compare(key, list, from, to, o = {}) {
  // `to` : une courbe publiée plus tard que les autres s'arrête à son dernier jour, elle ne tombe pas à zéro
  const series = list.map((x) => ({ id: x.id, name: x.name, color: x.color, p: filled(x.p, from, Math.min(to, x.to ?? to), o.step) })),
    all = Math.min(...series.map((q) => q.p.length)); // le total s'arrête au dernier jour connu de tous
  if (series.length > 1)
    series.push({
      id: 'total',
      name: 'Total',
      color: INK,
      p: series[0].p.slice(0, all).map(([t], i) => [t, series.reduce((a, q) => a + q.p[i][1], 0)]),
    });
  return chart({ hub: true, h: 250, dom: [from, to], fmt: short, axis: short, hide: hideOf(key), series, ...o });
}
function says(d) {
  if (!d) return null;
  const on = `le ${dayName(d.day)}`,
    times = d.home ? d.ads / d.home : 0;
  if (!d.ads) return ['check', 'ok', `Aucune pub ${on} : l’accueil amène du monde tout seul (${int(d.home)}).`, ''];
  if (!d.home) return ['megaphone', '', `L’accueil ne montre pas encore ton jeu.`, `${cap(on)}, les pubs en ont amené ${int(d.ads)}.`];
  if (d.ahead)
    return [
      'trophy',
      'ok',
      `L’accueil est devant les pubs : ${int(d.home)} contre ${int(d.ads)}.`,
      d.days >= 3
        ? `Ça tient depuis ${d.days} jours : c’est ton signal pour couper les pubs.`
        : `Depuis le ${dayName(d.first)}. Attends 3 jours de suite avant de couper les pubs : un seul jour peut être un hasard.`,
    ];
  return [
    'megaphone',
    '',
    `Les pubs sont encore devant : ${int(d.ads)} contre ${int(d.home)} pour l’accueil.`,
    times >= 1.2 ? `Soit ${nf(times < 10 ? 1 : 0).format(times)} fois plus ${on}.` : `Presque à égalité ${on} : surveille le croisement des courbes.`,
  ];
}
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);

// o : { days, end (jour choisi, ou le dernier publié), figs, title, right, key }
export function pathsCard(g, o) {
  const kind = COUNT[cfg.paths] ? cfg.paths : 'joueurs',
    c = COUNT[kind],
    list = dress('source', rows(g, c.q)).filter((x) => x.p.length),
    last = endOf(list),
    to = o.end != null ? Math.min(last, Math.max(o.end * DAY, last - (31 - o.days) * DAY)) : last,
    from = to - (o.days - 1) * DAY,
    sum = (x, a, b) => x.p.reduce((n, p) => n + (p[0] >= a && p[0] <= b ? p[1] : 0), 0),
    shown = list
      .map((x) => ({ ...x, all: sum(x, from, to) }))
      .filter((x) => x.all > 0)
      .sort((a, b) => b.all - a.all)
      .slice(0, 7),
    all = list.reduce((a, x) => a + sum(x, from, to), 0),
    before = list.reduce((a, x) => a + sum(x, from - o.days * DAY, from - DAY), 0),
    old = endOf(list) - 30 * DAY <= from - o.days * DAY && before > 0,
    d = last ? duel(list, from, to) : null,
    line = says(d);
  return card(
    {
      key: o.key || 'src',
      icon: 'arrivees',
      title: o.title,
      help: 'src',
      sub: last ? `${c.sub}, du ${dayName(from / DAY)} au ${dayName(to / DAY)}` : c.sub,
      right: o.right,
    },
    h(
      'div',
      { class: 'segline' },
      seg(
        kind,
        Object.entries(COUNT).map(([k, x]) => [k, x.name]),
        (v) => {
          setCfg('paths', v);
          need(S.id, [COUNT[v].q], 0);
          redraw();
        },
        'Ce qu’on compte',
      ),
    ),
    !has(g, c.q)
      ? skeleton(1, 'tall')
      : !shown.length
        ? empty('arrivees', 'Rien sur cette période', 'Roblox publie ces chiffres le lendemain, souvent vers 18 h.')
        : [
            o.figs
              ? h(
                  'div',
                  { class: 'figs top', key: 'f' },
                  h(
                    'div',
                    { class: 'fig' },
                    h('small', null, 'Moyenne par jour'),
                    h('b', null, short(all / o.days)),
                    old ? delta(all, before) : null,
                  ),
                  h('div', { class: 'fig' }, h('small', null, `Total sur ${o.days} jours`), h('b', null, short(all))),
                )
              : null,
            line
              ? h(
                  'div',
                  { class: 'say ' + line[1], key: 's' },
                  icon(line[0], 18),
                  h('p', null, h('b', null, line[2]), line[3] ? ' ' + line[3] : null),
                )
              : null,
            compare('src', shown, from, to, {
              sel: o.sel != null ? o.sel * DAY : null,
              flags: d && d.crossed ? [{ x: d.first * DAY, text: 'l’accueil passe devant' }] : [],
            }),
          ],
  );
}
