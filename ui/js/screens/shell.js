// Ce qui entoure les écrans : menu de gauche sur ordinateur, bandeau du haut et barre du bas sur téléphone.
import { h, num, part } from '../core/dom.js';
import { icon } from '../ui/icons.js';
import { openPop, closePop } from '../ui/parts.js';
import { S, go, home, openGame, openPage } from '../core/nav.js';
import { cfg, gameOf } from '../core/store.js';
import { APP } from '../core/bridge.js';
import { menuOrder, gamesOrder } from '../ui/ordre.js';
import { DAY, today, closeHour, left, int, ago } from '../core/format.js';
import { G, queue } from '../data/roblox.js';
import { SETTLE } from '../data/day.js';
import { playersNow, isLive } from '../data/live.js';
import { gameIcon } from './jeux.js';

export const PAGES = [
  { id: 'resume', name: 'Résumé', icon: 'resume' },
  { id: 'direct', name: 'Maintenant', icon: 'direct' },
  { id: 'joueurs', name: 'Joueurs', icon: 'joueurs' },
  { id: 'retention', name: 'Rétention', icon: 'retention' },
  { id: 'funnels', name: 'Funnels', icon: 'funnels' },
  { id: 'ventes', name: 'Ventes', icon: 'ventes' },
  { id: 'arrivees', name: 'Arrivées', icon: 'arrivees' },
  { id: 'pubs', name: 'Pubs', icon: 'megaphone' },
  { id: 'algo', name: 'Algorithme', icon: 'algo' },
  { id: 'avis', name: 'Avis', icon: 'avis' },
];
// Les écrans, dans l'ordre choisi dans les réglages.
export const pagesInOrder = () => menuOrder().map((id) => PAGES.find((p) => p.id === id));
export const shown = () => pagesInOrder().filter((p) => !cfg.hidden[p.id]);
const inGame = () => S.view === 'jeu' || S.view === 'relier';

function pill(g) {
  const n = playersNow(g),
    live = isLive(g);
  return h(
    'small',
    null,
    h('i', { class: 'dot' + (n.v > 0 ? ' online' : ' off') }),
    n.v == null ? 'chargement…' : [num(n.v, (v) => `${int(v)} en jeu`, true), h('span', null, `· ${live ? 'en direct' : ago(n.t)}`)],
  );
}
function chooser() {
  return h(
    'div',
    { class: 'menu' },
    h('h4', null, 'Changer de jeu'),
    gamesOrder().map((x) =>
      h(
        'button',
        {
          type: 'button',
          class: inGame() && x.universeId === S.id ? 'on' : '',
          onclick: () => {
            closePop();
            openGame(x.universeId, S.view === 'jeu' ? S.page : null);
          },
        },
        gameIcon(x, 34),
        h('span', null, x.name),
        h(
          'small',
          null,
          (() => {
            const v = playersNow(G(x.universeId)).v;
            return v == null ? '' : `${int(v)} en jeu`;
          })(),
        ),
      ),
    ),
    h('hr'),
    h(
      'button',
      {
        type: 'button',
        onclick: () => {
          closePop();
          home();
        },
      },
      icon('jeux', 18),
      h('span', null, 'Tous mes jeux'),
    ),
    h(
      'button',
      {
        type: 'button',
        onclick: () => {
          closePop();
          go('add');
        },
      },
      icon('plus', 18),
      h('span', null, 'Ajouter un jeu'),
    ),
  );
}
const switcher = (cls) => {
  const x = gameOf(S.id);
  return inGame() && x
    ? h(
        'button',
        { class: 'sw', type: 'button', key: 'sw', 'aria-label': 'Changer de jeu', onclick: (e) => openPop(e.currentTarget, chooser(), cls) },
        gameIcon(x, 38),
        h('div', null, h('strong', null, x.name), pill(G(x.universeId))),
        icon('down', 17),
      )
    : null;
};

// Avancement de la journée UTC et heure du prochain calcul.
export function dayBox() {
  const now = Date.now(),
    done = (now % DAY) / DAY,
    end = (today() + 1) * DAY;
  return h(
    'button',
    {
      class: 'dayb',
      type: 'button',
      key: 'day',
      onclick: () => {
        if (S.id) openPage('resume');
      },
    },
    h('div', null, h('b', null, 'Journée en cours'), h('span', null, `${Math.round(done * 100)} %`)),
    h('div', { class: 'meter' }, h('i', { style: `width:${Math.max(2, done * 100)}%` })),
    h('small', null, now % DAY < SETTLE ? 'Bilan d’hier en cours…' : `Bilan à ${closeHour()}, dans ${left(end - now)}`),
  );
}
// Menu : la pastille glisse jusqu'à l'écran ouvert.
const nav = (items) =>
  part('nav', 'nav', 'nav', items, (n, first) => {
    const glide = h('i', { class: 'glide', style: 'opacity:0' });
    let was = '';
    const set = (list, jump) => {
      const same = list.map((x) => `${x.icon}/${x.name}`).join('|');
      if (same !== was)
        n.replaceChildren(
          glide,
          ...list.map((x) =>
            h('button', { type: 'button' }, icon(x.icon, 18), h('span', null, x.name), 'live' in x ? h('i', { class: 'dot off' }) : null),
          ),
        );
      was = same;
      // Mêmes boutons : on ne change que ce qui bouge, sinon les ondes du direct repartiraient de zéro à chaque mise à jour.
      list.forEach((x, i) => {
        const b = n.children[i + 1],
          dot = b.querySelector('.dot'),
          cls = 'dot ' + (x.live ? 'online' : 'off');
        b.className = x.on ? 'on' : '';
        if (x.on) b.setAttribute('aria-current', 'page');
        else b.removeAttribute('aria-current');
        b.onclick = x.run;
        if (dot && dot.className !== cls) dot.className = cls;
      });
      requestAnimationFrame(() => {
        const b = n.querySelector('button.on');
        if (!b) {
          glide.style.opacity = 0;
          return;
        }
        if (jump) glide.style.transition = 'none';
        glide.style.opacity = 1;
        glide.style.height = b.offsetHeight + 'px';
        glide.style.transform = `translateY(${b.offsetTop}px)`;
        if (jump) {
          void glide.offsetHeight;
          glide.style.transition = '';
        }
      });
    };
    set(first, true);
    return { update: (l) => set(l) };
  });

export function side() {
  const own = [
    { name: 'Mes jeux', icon: 'jeux', on: S.view === 'jeux', run: home },
    { name: 'Réglages', icon: 'reglages', on: ['reglages', 'key', 'add', 'transfer'].includes(S.view), run: () => go('reglages') },
  ];
  return [
    h('div', { class: 'brand', key: 'b' }, h('img', { src: 'icon.svg', alt: '', width: 30, height: 30 }), 'Mes Stats'),
    switcher('left'),
    inGame() ? dayBox() : null,
    inGame()
      ? nav([
          ...shown().map((p) => ({
            name: p.name,
            icon: p.icon,
            on: S.view === 'jeu' && S.page === p.id,
            run: () => openPage(p.id),
            ...(p.id === 'direct' ? { live: playersNow(G(S.id)).v > 0 } : {}),
          })),
          { name: 'Relier mon jeu', icon: 'link', on: S.view === 'relier', run: () => go('relier') },
        ])
      : null,
    inGame() ? h('hr', { key: 'hr' }) : null,
    h('div', { key: 'own' }, nav(own)),
    h(
      'div',
      { class: 'foot', key: 'f' },
      h('span', null, `version ${APP.version || '?'}`),
      h(
        'span',
        null,
        queue.held > 0 ? 'Roblox fait patienter' : queue.waiting ? `mise à jour · ${queue.waiting}` : S.update ? 'mise à jour prête' : 'à jour',
      ),
    ),
  ];
}
export function top(refresh) {
  return [
    switcher() ||
      h(
        'div',
        { class: 'sw', key: 'br' },
        h('img', { src: 'icon.svg', alt: '', width: 34, height: 34, style: 'border-radius:10px' }),
        h('div', null, h('strong', null, 'Mes Stats'), h('small', null, S.update ? 'mise à jour prête' : `version ${APP.version || '?'}`)),
      ),
    S.view === 'jeu'
      ? h(
          'button',
          { class: 'ib' + (queue.waiting ? ' spin' : ''), type: 'button', key: 'r', 'aria-label': 'Actualiser', onclick: refresh },
          icon('refresh', 19),
        )
      : null,
    h(
      'button',
      {
        class: 'ib' + (S.view === 'reglages' ? ' on' : ''),
        type: 'button',
        key: 's',
        'aria-label': 'Réglages',
        onclick: () => (S.view === 'reglages' ? null : go('reglages')),
      },
      icon('reglages', 20),
    ),
  ];
}
// La barre du bas a quatre places : Résumé, Direct, Joueurs et Ventes d'origine, ou les quatre premiers écrans de l'ordre choisi.
const DOCK = ['resume', 'direct', 'joueurs', 'ventes'];
export function dock() {
  if (S.view !== 'jeu')
    return [
      ['Mes jeux', 'jeux', S.view === 'jeux', home],
      ['Ajouter', 'plus', S.view === 'add', () => go('add')],
      ['Réglages', 'reglages', S.view === 'reglages', () => go('reglages')],
    ].map(([n, i, on, run]) => h('button', { type: 'button', key: 'x' + i, class: on ? 'on' : '', onclick: run }, icon(i, 21), n));
  const all = shown(),
    list = cfg.menu.length ? all.slice(0, 4) : all.filter((p) => DOCK.includes(p.id)),
    rest = all.filter((p) => !list.includes(p)),
    inRest = rest.some((p) => p.id === S.page);
  const more = () =>
    openPop(
      null,
      h(
        'div',
        { class: 'menu' },
        rest.map((p) =>
          h(
            'button',
            {
              type: 'button',
              class: p.id === S.page ? 'on' : '',
              onclick: () => {
                closePop();
                openPage(p.id);
              },
            },
            icon(p.icon, 19),
            h('span', null, p.name),
          ),
        ),
        h('hr'),
        h(
          'button',
          {
            type: 'button',
            onclick: () => {
              closePop();
              go('relier');
            },
          },
          icon('link', 19),
          h('span', null, 'Relier mon jeu'),
        ),
        h(
          'button',
          {
            type: 'button',
            onclick: () => {
              closePop();
              home();
            },
          },
          icon('jeux', 19),
          h('span', null, 'Tous mes jeux'),
        ),
        h('div', { style: 'padding:8px 4px 0' }, dayBox()),
      ),
    );
  return [
    ...list.map((p) =>
      h(
        'button',
        { type: 'button', key: p.id, class: S.page === p.id ? 'on' : '', onclick: () => openPage(p.id) },
        icon(p.icon, 21),
        p.id === 'direct' ? ['Direct', h('i', { class: 'dot ' + (playersNow(G(S.id)).v > 0 ? 'online' : 'off') })] : p.name,
      ),
    ),
    h(
      'button',
      { type: 'button', key: 'more', class: inRest ? 'on' : '', onclick: more },
      icon('more', 21),
      inRest ? rest.find((p) => p.id === S.page).name : 'Plus',
    ),
  ];
}
