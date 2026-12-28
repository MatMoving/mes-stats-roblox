// L'ordre choisi dans les réglages : celui des écrans dans le menu, et celui des cartes dans chaque écran.
import { h } from '../core/dom.js';
import { cfg, me, PAGES, saveDb } from '../core/store.js';

export const menuOrder = () => (cfg.menu.length ? cfg.menu : PAGES);
// Le premier écran du menu est celui qui s'ouvre quand on choisit un jeu.
export const firstPage = () => menuOrder().find((p) => !cfg.hidden[p]) || 'resume';

// Range une liste d'après les clés voulues. Une carte arrivée avec une mise à jour se place après celle qui la précède d'origine.
export function sorted(list, want, keyOf = (x) => x.key) {
  if (!want || !want.length) return list;
  const seq = want.filter((k) => list.some((x) => keyOf(x) === k));
  list.forEach((x, i) => {
    if (seq.includes(keyOf(x))) return;
    const before = i ? seq.indexOf(keyOf(list[i - 1])) : -1;
    seq.splice(before + 1, 0, keyOf(x));
  });
  return seq.map((k) => list.find((x) => keyOf(x) === k));
}

// Les jeux dans l'ordre choisi. La liste du compte ne bouge pas : c'est elle qui donne à chaque jeu sa couleur dans les courbes.
export const gamesOrder = () => sorted(me().games, cfg.games, (g) => g.universeId);

// Remet les cartes d'un écran dans l'ordre choisi. Sans ordre choisi, l'écran garde sa mise en page d'origine, au pixel près.
// Les petites cartes voisines se remettent côte à côte ; un titre de partie suit la carte qu'il annonçait.
export function arrange(page, nodes) {
  const want = cfg.cards[page];
  if (!want || !want.length) return nodes;
  const head = [],
    items = [];
  let loose = [];
  const walk = (n, half) => {
    if (n.matches('.card, .tile')) {
      const size = n.matches('.kpi') ? 'grid k3' : n.matches('.tile:not(.hero)') ? 'grid six' : half ? 'cols' : '';
      items.push({ n, key: n._key, size, before: loose });
      loose = [];
    } else if (n.querySelector('.card, .tile')) for (const c of [...n.children]) walk(c, half || n.matches('.cols'));
    else (items.length ? loose : head).push(n);
  };
  for (const n of [nodes].flat(Infinity)) if (n && n.nodeType === 1) walk(n, false);
  const out = [...head];
  let box = null,
    kind = '';
  for (const x of sorted(items, want)) {
    if (x.before.length) {
      out.push(...x.before);
      box = null;
    }
    if (!x.size) {
      out.push(x.n);
      box = null;
      continue;
    }
    if (!box || kind !== x.size) {
      kind = x.size;
      box = h('div', { class: kind, key: `rang${out.length}` });
      out.push(box);
    }
    box.append(x.n);
  }
  return [...out, ...loose];
}

// Fait passer un élément de la place `from` à la place `to`, et retient le nouvel ordre.
export function moveKey(keys, from, to) {
  const l = [...keys],
    [x] = l.splice(from, 1);
  l.splice(Math.max(0, Math.min(l.length, to)), 0, x);
  return l;
}
export function setMenu(keys) {
  cfg.menu = keys.join() === PAGES.join() ? [] : keys;
  saveDb();
}
export function setGames(ids) {
  cfg.games = ids;
  cfg.sort = 'moi'; // l'accueil suit tout de suite cet ordre
  saveDb();
}
export function setCards(page, keys, natural) {
  if (natural && keys.join() === natural.join()) delete cfg.cards[page];
  else cfg.cards[page] = keys;
  saveDb();
}

// ---------- La poignée : on la glisse, au doigt ou à la souris ----------
// Toucher sa moitié haute monte d'une place, sa moitié basse descend d'une place. Au clavier : flèches haut et bas.
let busy = false;
export const dragging = () => busy;
export function grip(name, onMove) {
  const label = `Déplacer ${name} : flèches haut et bas`;
  return h(
    'button',
    {
      class: 'grip',
      type: 'button',
      'aria-label': label,
      title: 'Glisse pour déplacer',
      onpointerdown: (e) => (e.button ? null : start(e, onMove)),
      onkeydown: (e) => {
        const step = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
        if (!step) return;
        e.preventDefault();
        e.stopPropagation();
        const row = e.currentTarget.closest('[data-sort]'),
          i = rowsOf(row).indexOf(row);
        onMove(i, i + step);
        // la ligne a bougé : on garde la main dessus, pour appuyer plusieurs fois
        setTimeout(() => {
          const n = [...document.querySelectorAll('.grip')].find((x) => x.getAttribute('aria-label') === label);
          if (n) n.focus({ preventScroll: true });
        }, 130);
      },
    },
    h('i'),
    h('i'),
    h('i'),
  );
}
const rowsOf = (row) => [...row.parentElement.children].filter((n) => n.dataset && n.dataset.sort === row.dataset.sort);
function start(e, onMove) {
  const hold = e.currentTarget,
    row = hold.closest('[data-sort]'),
    rows = rowsOf(row),
    from = rows.indexOf(row),
    box = rows.map((n) => n.getBoundingClientRect()),
    y0 = e.clientY,
    s0 = scrollY,
    high = box[from].height;
  let to = from,
    y = y0,
    moved = false,
    frame = 0;
  e.preventDefault();
  try {
    hold.setPointerCapture(e.pointerId);
  } catch {
    /* le doigt est déjà reparti */
  }
  const place = () => {
    const dy = y - y0 + (scrollY - s0),
      mid = box[from].top + high / 2 + dy;
    row.style.transform = `translateY(${dy}px)`;
    to = rows.reduce((n, _, i) => (i !== from && mid > box[i].top + box[i].height / 2 ? n + 1 : n), 0);
    rows.forEach((n, i) => {
      if (n !== row) n.style.transform = i > from && i <= to ? `translateY(${-high}px)` : i < from && i >= to ? `translateY(${high}px)` : '';
    });
  };
  // Près du haut ou du bas de l'écran, la page défile toute seule, dans le sens du geste.
  const glide = () => {
    frame = requestAnimationFrame(glide);
    const low = innerHeight - (innerWidth < 900 ? 140 : 90), // au téléphone, la barre du bas prend de la place
      v = y < 100 && y < y0 ? (y - 100) / 9 : y > low && y > y0 ? (y - low) / 9 : 0;
    if (!v) return;
    scrollBy(0, Math.max(-9, Math.min(9, v)));
    place();
  };
  const move = (q) => {
    y = q.clientY;
    if (!moved && Math.abs(y - y0) < 5) return;
    if (!moved) {
      moved = busy = true;
      row.classList.add('lift');
      row.parentElement.classList.add('sorting');
      frame = requestAnimationFrame(glide);
    }
    place();
  };
  const end = (q) => {
    hold.removeEventListener('pointermove', move);
    hold.removeEventListener('pointerup', end);
    hold.removeEventListener('pointercancel', end);
    cancelAnimationFrame(frame);
    row.classList.remove('lift');
    row.parentElement.classList.remove('sorting');
    for (const n of rows) n.style.transform = '';
    busy = false;
    if (q.type === 'pointercancel') return onMove(from, from);
    if (moved) return onMove(from, to);
    const r = hold.getBoundingClientRect();
    return onMove(from, from + (q.clientY < r.top + r.height / 2 ? -1 : 1));
  };
  hold.addEventListener('pointermove', move);
  hold.addEventListener('pointerup', end);
  hold.addEventListener('pointercancel', end);
}
