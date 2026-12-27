// Retour des nouveaux : une ligne par journée d'arrivée (la plus ancienne en haut), une colonne par jour passé depuis, jusqu'à J7.
// En part des nouveaux, ou en nombre de joueurs.
import { h } from '../core/dom.js';
import { seg, rich } from '../ui/parts.js';
import { cfg, setCfg } from '../core/store.js';
import { S, redraw } from '../core/nav.js';
import { today, dayName, closeHour, int, pct, nf, plural } from '../core/format.js';
import { returns } from '../data/day.js';
import { marks } from '../data/bench.js';

// Huit journées : la plus ancienne vient de finir son J7. Le lendemain, elle laisse sa place à la suivante.
const ROWS = 8,
  DAYS = 7;
const after = (k) => (k === 1 ? 'le lendemain' : `${k}\u00a0jours après`),
  whose = (d) => (d === today() - 1 ? 'd’hier' : `du ${dayName(d)}`),
  came = (n, more = '') => `**${int(n)}** ${n > 1 ? 'sont' : 'est'} ${more}${n > 1 ? 'revenus' : 'revenu'}`;

export const cohortSub = () =>
  cfg.cohort === 'n'
    ? 'Combien de nouveaux arrivés ce jour-là reviennent 1, 2, 3… jours plus tard'
    : 'Sur 100 nouveaux arrivés ce jour-là, combien reviennent 1, 2, 3… jours plus tard';
// La case choisie, dite en une phrase : c'est aussi le mode d'emploi du tableau.
function phrase(R, d, k) {
  if (d == null) {
    const m = R.mean[k - 1];
    return m ? `Journées finies : sur ${int(m.of)} nouveaux, ${came(m.n)} ${after(k)} (${pct(m.v)}).` : '';
  }
  const x = R.list.find((q) => q.d === d),
    c = x && x.c[k - 1];
  if (!c) return '';
  const base = x.n == null ? `Parmi les nouveaux ${whose(d)}` : `Sur ${x.about ? 'environ' : 'les'} ${int(x.n)} nouveaux ${whose(d)}`;
  switch (c.state) {
    case 'fini':
      return c.n == null ? `${base}, ${pct(c.v)} sont revenus ${after(k)}.` : `${base}, ${came(c.n)} ${after(k)} (${pct(c.v)}).`;
    case 'cours':
      return `${base}, ${came(c.n, 'déjà ')} aujourd’hui${k > 1 ? `, ${after(k)}` : ''} (${pct(c.v)}). Ça monte jusqu’à ${closeHour()}.`;
    case 'attend':
      return `Pas encore de chiffre pour aujourd’hui : le script ne reconnaît que les joueurs venus depuis son installation. Roblox le publie demain vers 18 h.`;
    case 'futur':
      return `Pas encore passé : réponse le ${dayName(d + k).replace(/\.$/, '')}.`;
    default:
      return d + k === today() - 1 ? 'Roblox publie ce chiffre aujourd’hui vers 18 h.' : 'Cette journée n’a pas été mesurée.';
  }
}
// Sans choix, on lit la case la plus fraîche : le retour en cours, sinon le dernier lendemain connu.
function fresh(R) {
  const late = [...R.list].reverse(),
    x = late.find((q) => q.c[0].state === 'cours') || late.find((q) => q.c[0].state === 'fini');
  return x ? [x.d, 1] : [null, R.mean.findIndex(Boolean) + 1];
}

export function cohorts(g) {
  const R = returns(g, ROWS, DAYS);
  if (!R.list.some((x) => x.c.some((c) => c.v != null))) return null;
  const f = S.form,
    count = cfg.cohort === 'n',
    pick = f.cell || null,
    show = (c) => (count ? (c.n == null ? '—' : int(c.n)) : nf(c.v < 10 ? 1 : 0).format(c.v)),
    of = (c) => (count ? c.n || 0 : c.v),
    all = R.list.flatMap((x) => x.c.filter((c) => c.v != null).map(of)),
    top = Math.max(count ? 1 : 4, ...all, ...(count ? [] : R.mean.filter(Boolean).map(of))),
    ramp = (v) => {
      const s = Math.round(Math.min(1, v / top) ** 0.75 * 100);
      return { style: `--v:${s}`, dark: s >= 58 };
    };
  const choose = (d, k) => () => {
    f.cell = pick && pick[0] === d && pick[1] === k ? null : [d, k];
    redraw();
  };
  const key = (k) => (k === 1 || k === 7 ? ' key' : ''),
    cell = (d, k, c, cls, body, style) =>
      h(
        'td',
        { class: key(k).trim(), key: k },
        h(
          'button',
          {
            type: 'button',
            class: `cell ${cls}${pick && pick[0] === d && pick[1] === k ? ' on' : ''}`,
            style: style || null,
            'aria-label': phrase(R, d, k).replace(/\*\*/g, ''),
            onclick: choose(d, k),
          },
          body,
        ),
      );
  const unit = () => (count ? null : h('i', null, '\u00a0%'));
  const one = (d, k, c) => {
    if (!c || c.v == null) return cell(d, k, c, 'dot0', '·');
    if (c.state === 'cours') return cell(d, k, c, 'now', [h('b', null, show(c), unit()), h('small', null, h('i', null, 'en '), 'calcul')]);
    const r = ramp(of(c));
    return cell(d, k, c, 'full' + (r.dark ? ' dark' : ''), h('b', null, show(c), unit()), r.style);
  };
  const cols = Array.from({ length: DAYS }, (_, i) => i + 1),
    line = (k, name, sub, cells, cls = '') =>
      h('tr', { key: k, class: cls }, h('td', { class: 'ar' }, h('b', null, name), h('small', null, sub)), cells);
  // Le jeu du milieu, pour savoir si la moyenne est bonne.
  const mid = (k) => {
    const m = R.mean[k - 1],
      b = m && marks(g, k === 1 ? 'd1' : 'd7', m.from, m.to);
    return b ? b.mid : null;
  };
  const m1 = mid(1),
    m7 = mid(7);
  const live = R.list.some((x) => x.c.some((c) => c.state === 'cours')),
    [d0, k0] = pick || fresh(R);
  return [
    h(
      'div',
      { class: 'cohead', key: 'head' },
      h('span', null, `${plural(R.list.length, 'journée')} · ${plural(R.total, 'nouveau', 'nouveaux')}`),
      seg(
        count ? 'n' : 'part',
        [
          ['part', 'Taux'],
          ['n', 'Joueurs'],
        ],
        (v) => {
          setCfg('cohort', v);
          redraw();
        },
        'Taux ou nombre de joueurs',
      ),
    ),
    h(
      'div',
      { class: 'coh', key: 'table' },
      h(
        'table',
        null,
        h(
          'thead',
          null,
          h(
            'tr',
            null,
            h('th', { class: 'ar' }, 'Première visite'),
            cols.map((k) => h('th', { class: key(k).trim(), key: k }, `J${k}`)),
          ),
        ),
        h(
          'tbody',
          null,
          line(
            'mean',
            count ? 'Total' : 'Moyenne',
            'journées finies',
            cols.map((k) => {
              const m = R.mean[k - 1];
              return m && count ? cell(null, k, m, 'plain', h('b', null, show(m))) : one(null, k, m && { ...m, state: 'fini' });
            }),
            'first',
          ),
          !count && (m1 != null || m7 != null)
            ? line(
                'mid',
                'Jeu du milieu',
                'même genre',
                cols.map((k) => {
                  const v = k === 1 ? m1 : k === 7 ? m7 : null;
                  return h(
                    'td',
                    { class: key(k).trim(), key: k },
                    v == null ? null : h('span', { class: 'cell mid' }, h('b', null, nf(v < 10 ? 1 : 0).format(v), unit())),
                  );
                }),
                'second',
              )
            : null,
          R.list.map((x) =>
            line(
              x.d,
              dayName(x.d),
              x.n == null ? 'nouveaux : ?' : `${x.about ? '≈ ' : ''}${int(x.n)} nouv.`,
              x.c.map((c, i) => one(x.d, i + 1, c)),
            ),
          ),
        ),
      ),
    ),
    h('p', { class: 'cohread', key: 'read' }, rich(phrase(R, d0, k0))),
    h(
      'div',
      { class: 'cohleg', key: 'leg' },
      h('span', null, '0', h('i', { class: 'ramp' }), count ? plural(top, 'joueur') : pct(top)),
      live ? h('span', null, h('i', { class: 'mini' }), `en calcul jusqu’à ${closeHour()}`) : null,
      h('span', null, h('b', null, '·'), 'pas encore passé, ou pas mesuré'),
    ),
  ];
}
