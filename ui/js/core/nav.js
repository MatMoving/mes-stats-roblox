// Où on est dans l'application, et comment on s'y déplace. Le bouton Retour du téléphone suit le même chemin.
import { cfg, me, saveDb } from './store.js';
import { closePop } from '../ui/parts.js';
import { hideTip } from '../ui/chart.js';

export const S = { view: 'splash', id: '', page: 'resume', wizard: false, demo: false, form: {}, update: null, splash: [0, ''] };
let paint = () => {},
  timer = 0,
  root = null;
export const onPaint = (fn) => {
  paint = fn;
};
export const redraw = () => {
  if (!timer)
    timer = setTimeout(() => {
      timer = 0;
      paint(true);
    }, 90);
};
const depth = () => (history.state && history.state.n) || 0;
const route = () => ({ view: S.view, id: S.id, page: S.page });
function show(r) {
  hideTip();
  closePop();
  Object.assign(S, { view: r.view, id: r.id || S.id, page: r.page || S.page });
  scrollTo(0, 0);
  paint(false);
}

// Ouvre un écran par-dessus l'écran actuel.
export function go(view, o = {}) {
  const r = { view, id: o.id || S.id, page: o.page || S.page };
  if (!o.keep) S.form = {};
  if (o.replace) history.replaceState({ ...r, n: depth() }, '');
  else history.pushState({ ...r, n: depth() + 1 }, '');
  show(r);
}
// Repart d'un écran de base (accueil, bienvenue…) : il n'y a plus rien derrière.
export function start(view, then) {
  S.form = {};
  root = { r: { view, id: S.id, page: S.page }, then };
  if (depth() > 0) history.go(-depth());
  else land();
}
function land() {
  const { r, then } = root;
  root = null;
  history.replaceState({ ...r, n: 0 }, '');
  show(r);
  if (then) then();
}
export function back() {
  if (depth() > 0) history.back();
  else start(me() && me().key && me().games.length ? 'jeux' : 'welcome');
}
addEventListener('popstate', (e) => {
  if (root) return land();
  if (closePop()) {
    history.pushState({ ...route(), n: depth() + 1 }, '');
    return undefined;
  } // une fenêtre était ouverte : Retour la ferme
  S.form = {};
  show(e.state && e.state.view ? e.state : { view: 'jeux' });
  return undefined;
});
export const home = () => (S.view === 'jeux' ? scrollTo({ top: 0, behavior: 'smooth' }) : start('jeux'));
export function openGame(id, page) {
  const p = me();
  if (!p || !p.games.some((g) => g.universeId === id)) return;
  p.lastGame = id;
  saveDb();
  go('jeu', { id, page: page || cfg.page, replace: S.view === 'jeu' });
}
export const openPage = (page) => (S.view === 'jeu' ? go('jeu', { page, replace: true }) : go('jeu', { page }));
