// Où on est dans l'application, et comment on s'y déplace. Le bouton Retour du téléphone suit le même chemin.
import { me, saveDb } from './store.js';
import { closePop } from '../ui/parts.js';
import { firstPage, dragging } from '../ui/ordre.js';
import { hideTip } from '../ui/chart.js';
import { still } from './dom.js';

// day : jour choisi dans le Résumé (null = le plus récent) · weekEnd : dernier jour de la semaine affichée
// keep : au prochain dessin, garder à sa place la carte qu'on regarde (changement de jour)
// win : la grande fenêtre ouverte, { k: chiffre, id: jeu, span: période, cut: filtre, day: jour choisi }
export const S = {
  win: null,
  view: 'splash',
  id: '',
  page: 'resume',
  day: null,
  weekEnd: null,
  keep: false,
  wizard: false,
  demo: false,
  form: {},
  update: null,
  splash: [0, ''],
};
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
      if (dragging())
        redraw(); // on ne redessine pas une liste qu'on est en train de ranger
      else paint(true);
    }, 90);
};
const depth = () => (history.state && history.state.n) || 0;
const route = () => ({ view: S.view, id: S.id, page: S.page });
function show(r) {
  hideTip();
  closePop();
  S.win = null;
  Object.assign(S, { view: r.view, id: r.id || S.id, page: r.page || S.page });
  scrollTo(0, 0);
  paint(false);
}

// La grande fenêtre d'un chiffre. Échap, le bouton Retour et un clic à côté la ferment.
let opener = null,
  opened = () => {}; // va chercher ce qui manque à la fenêtre
export const onWin = (fn) => {
  opened = fn;
};
export function openWin(k, o = {}) {
  hideTip();
  closePop();
  opener = document.activeElement;
  S.win = { id: S.id, span: '', cut: '', day: null, ...o, k };
  paint(true);
  const n = document.querySelector('.win');
  if (n) n.focus({ preventScroll: true });
  opened();
}
export function closeWin() {
  if (!S.win) return false;
  hideTip();
  closePop();
  S.win = null;
  const n = document.querySelector('.winveil');
  if (n && !still()) {
    // le temps que la fenêtre s'en aille
    const ghost = n.cloneNode(true);
    ghost.classList.add('out');
    document.body.append(ghost);
    setTimeout(() => ghost.remove(), 200);
  }
  paint(true);
  if (opener && opener.isConnected) opener.focus({ preventScroll: true });
  return true;
}
addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !e.defaultPrevented) closeWin();
});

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
  if (closePop() || closeWin()) {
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
  S.day = S.weekEnd = null;
  saveDb();
  go('jeu', { id, page: page || firstPage(), replace: S.view === 'jeu' });
}
export const openPage = (page) => (S.view === 'jeu' ? go('jeu', { page, replace: true }) : go('jeu', { page }));
