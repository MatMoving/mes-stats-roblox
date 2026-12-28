// « L'appli apprend » : chaque jour, ses calculs sont comparés aux chiffres de Roblox. On montre l'écart, et ce qu'elle en a tiré.
import { h } from '../core/dom.js';
import { card, empty } from '../ui/parts.js';
import { chart, C } from '../ui/chart.js';
import { DAY, dayName, nf } from '../core/format.js';
import { accuracy, live, ahead } from '../data/day.js';
import { infoOf } from './resume.js';

const share = (v) => `${nf(v < 10 ? 1 : 0).format(v)} %`;
// La prévision de ce soir peut se tromper de combien ? D'après sa fourchette.
function swing(g, k) {
  const x = live(g, k),
    s = x.soon;
  return ahead(x) && s && s.lo > 0 ? `± ${share((Math.sqrt(s.hi / s.lo) - 1) * 100)}` : '—';
}
export function precisionCard(g) {
  const a = accuracy(g),
    head = {
      key: 'precision',
      icon: 'learn',
      title: 'L’appli apprend de ses écarts',
      sub: 'Chaque jour, ses calculs sont comparés à ceux de Roblox, puis corrigés',
      help: 'precision',
    };
  if (!a)
    return card(
      head,
      empty(
        'learn',
        'Première leçon bientôt',
        'Dès que Roblox publie une journée que le script a comptée en entier, l’appli mesure son écart et commence à se corriger.',
      ),
    );
  const n = a.days.length;
  return card(
    head,
    h(
      'div',
      { class: 'figs top' },
      h(
        'div',
        { class: 'fig' },
        h('small', null, 'Écart moyen avec Roblox'),
        h('b', null, share(a.now)),
        h('small', null, '7 dernières journées publiées'),
      ),
      h(
        'div',
        { class: 'fig' },
        h('small', null, 'Sans rien apprendre'),
        h('b', null, share(a.raw)),
        h('small', null, 'les comptes bruts du script'),
      ),
      h(
        'div',
        { class: 'fig' },
        h('small', null, 'Journées apprises'),
        h('b', null, String(n)),
        h('small', null, n < 5 ? 'la précision monte avec les jours' : `depuis le ${dayName(a.days[0].d)}`),
      ),
    ),
    n > 1
      ? chart({
          h: 170,
          x: 'day',
          fmt: share,
          axis: share,
          title: 'Écart moyen avec Roblox, jour par jour',
          series: [
            { id: 'now', name: 'Écart de l’appli', color: C.aqua, area: true, p: a.days.map((x) => [x.d * DAY, x.now]) },
            { id: 'raw', name: 'Sans rien apprendre', color: C.ghost, ghost: true, p: a.days.map((x) => [x.d * DAY, x.raw]) },
          ],
        })
      : null,
    h(
      'div',
      { class: 'tablewrap', style: 'margin-top:12px' },
      h(
        'table',
        null,
        h(
          'thead',
          null,
          h(
            'tr',
            null,
            ['Chiffre', 'Écart', 'Correction', 'Ce soir'].map((x) => h('th', null, x)),
          ),
        ),
        h(
          'tbody',
          null,
          a.list.map((x) =>
            h(
              'tr',
              { key: x.k },
              h('td', null, infoOf(x.k).name),
              h('td', null, h('b', null, share(x.now))),
              h('td', { class: 'mu' }, Math.abs(x.fix) < 0.3 ? 'aucune' : `${x.fix > 0 ? '+' : '−'}${share(Math.abs(x.fix))}`),
              h('td', { class: 'mu' }, swing(g, x.k)),
            ),
          ),
        ),
      ),
    ),
    h(
      'p',
      { class: 'note', style: 'margin-top:12px' },
      'Un écart qui se répète est corrigé les jours suivants. Un écart dû au hasard ne l’est pas : sur dix acheteurs, un seul de plus fait déjà 10 %.',
    ),
  );
}
