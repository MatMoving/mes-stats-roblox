// Ce qui est affiché : chaque carte peut être cachée, à la main ou avec une phrase simple (« cache les pays »).
// La « demande rapide » reconnaît des mots ; ce n'est pas une IA.
import { cfg, setCfg, saveDb, applyLook } from '../core/store.js';
import { PAGES } from '../screens/shell.js';
import { menuOrder, moveKey, setMenu } from './ordre.js';

const plain = (t) =>
  String(t)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const titleOf = (n) => {
  const t = n.querySelector('h3, .tn');
  return t ? (t.firstChild && t.firstChild.nodeType === 3 ? t.firstChild.data : t.textContent) : '';
};
export const pageShown = (id) => !cfg.hidden[id];
export const blockShown = (page, key) => !cfg.hidden[`${page}/${key}`];

// Retire d'un écran les cartes cachées ; renvoie la liste de toutes celles qui existent.
export function prune(page, nodes) {
  const found = [];
  for (const root of [nodes].flat(Infinity)) {
    if (!root || root.nodeType !== 1) continue;
    const list = root.matches('.card, .tile') ? [root] : [...root.querySelectorAll('.card, .tile')];
    for (const n of list) {
      const name = titleOf(n);
      if (n._key == null || !name) continue;
      found.push({ page, key: n._key, name });
      if (blockShown(page, n._key)) continue;
      if (n === root) root._gone = true;
      else {
        const p = n.parentElement;
        n.remove();
        if (p && !p.childElementCount) {
          if (p === root) root._gone = true;
          else p.remove();
        }
      }
    }
  }
  return found;
}
export const alive = (nodes) => [nodes].flat(Infinity).filter((n) => n && !n._gone);

const SAME = {
  fps: ['fps', 'images', 'fluidite'],
  crash: ['crash', 'crashs', 'plantage', 'plantages', 'plantes'],
  robux: ['robux', 'argent', 'revenu', 'revenus', 'vente', 'ventes'],
  retour: ['retention', 'retour', 'retours', 'reviennent'],
  session: ['session', 'sessions', 'duree'],
  pays: ['pays'],
  appareil: ['appareil', 'appareils', 'plateforme', 'mobile'],
  serveur: ['serveur', 'serveurs'],
  pub: ['pub', 'pubs', 'publicite', 'publicites', 'campagne', 'campagnes'],
  minia: ['minia', 'minias', 'miniature', 'miniatures'],
  note: ['note', 'potentiel', 'score'],
  avis: ['avis', 'pouces', 'votes'],
  achat: ['acheteur', 'acheteurs', 'achats'],
  prime: ['recompense', 'recompenses', 'reward', 'rewards', 'prime', 'primes', 'creator', 'createur'],
  nouveau: ['nouveau', 'nouveaux'],
  arrivee: ['arrivee', 'arrivees', 'source', 'sources', 'chemin'],
  ia: ['ia', 'question', 'questions'],
  funnel: ['funnel', 'funnels', 'entonnoir', 'entonnoirs', 'etape', 'etapes'],
  algo: ['algo', 'algorithme', 'accueil', 'recommandation', 'recommandations'],
  semaine: ['semaine', 'courbe'],
  direct: ['direct', 'maintenant'],
  resume: ['resume', 'accueil'],
};
const TINTS = {
  orange: 'orange',
  jaune: 'jaune',
  vert: 'vert',
  verte: 'vert',
  turquoise: 'turquoise',
  bleu: 'bleu',
  bleue: 'bleu',
  violet: 'violet',
  violette: 'violet',
  rose: 'rose',
  rouge: 'rouge',
};
const RANKS = [
  [/ (premier|premiere|debut|haut) /, 0],
  [/ (deuxieme|second|seconde) /, 1],
  [/ (troisieme) /, 2],
  [/ (quatrieme) /, 3],
  [/ (dernier|derniere|fin|bas) /, 99],
];
const near = (w) => Object.values(SAME).find((l) => l.includes(w)) || [w];
const SMALL = new Set([
  'les',
  'des',
  'une',
  'par',
  'jour',
  'jours',
  'mes',
  'aujourd',
  'hui',
  'hier',
  'sur',
  'quel',
  'dans',
  'plus',
  'qui',
  'mieux',
  'tout',
  'tous',
  'pour',
  'mon',
  'que',
  'ton',
  'ligne',
]);

// Comprend une phrase et l'applique. Renvoie ce qui a été fait, et de quoi revenir en arrière.
export function request(text, blocks) {
  const q = ` ${plain(text)} `,
    before = JSON.stringify(cfg),
    done = [],
    has = (re) => re.test(q);
  if (!q.trim()) return { ok: false, text: 'Écris une demande.' };
  if (has(/ (reinitialise|remets tout|tout afficher|affiche tout|montre tout|par defaut) /)) {
    cfg.hidden = {};
    cfg.menu = [];
    cfg.cards = {};
    done.push('tout est comme au départ');
  }
  if (has(/ (marron|brun) /)) {
    setCfg('theme', 'marron');
    done.push('fond marron');
  } else if (has(/ (noir|sombre) /)) {
    setCfg('theme', 'noir');
    done.push('fond noir');
  } else if (has(/ assorti /)) {
    setCfg('theme', 'assorti');
    done.push('fond assorti');
  }
  const color = q
    .trim()
    .split(' ')
    .find((w) => TINTS[w]);
  if (color) {
    setCfg('accent', TINTS[color]);
    done.push(`couleur : ${TINTS[color]}`);
  }
  // « mets la rétention en premier » : on déplace l'écran dans le menu
  const rank = RANKS.find(([re]) => has(re));
  if (rank && !done.length) {
    const words = q.trim().split(' ').flatMap(near),
      page = PAGES.find((p) => near(plain(p.name).split(' ')[0]).some((w) => words.includes(w)));
    if (page) {
      const keys = menuOrder();
      setMenu(moveKey(keys, keys.indexOf(page.id), rank[1]));
      delete cfg.hidden[page.id];
      done.push(
        `${page.name} : ${rank[1] === 99 ? 'en dernier' : ['en premier', 'en deuxième', 'en troisième', 'en quatrième'][rank[1]]} dans le menu`,
      );
    }
  }
  if (has(/ animations? /)) {
    const on = !has(/ (coupe|couper|enleve|enlever|arrete|arreter|sans|cache|retire|desactive) /);
    setCfg('motion', on);
    done.push(on ? 'animations activées' : 'animations coupées');
  }
  const days = q.match(/ (7|30|60) ?(j|jours) /);
  if (days) {
    setCfg('range', +days[1]);
    if (+days[1] < 60) setCfg('period', +days[1]);
    done.push(`période de ${days[1]} jours`);
  }
  const hide = has(/ (cache|caches|cacher|masque|masquer|enleve|enlever|retire|retirer|supprime|supprimer|vire|plus de|pas de|veux pas|veux plus) /),
    show = has(/ (affiche|afficher|montre|montrer|remets|remettre|ajoute|ajouter|veux voir|revoir) /);
  if ((hide || show) && !done.length) {
    const words = q.trim().split(' ').flatMap(near),
      score = (name) => {
        const w = plain(name)
          .split(' ')
          .filter((x) => x.length > 1 && !SMALL.has(x));
        return w.length ? w.filter((x) => words.includes(x) || near(x).some((y) => words.includes(y))).length / w.length : 0;
      };
    const page = has(/ (ecran|page|onglet) /) && PAGES.find((p) => score(p.name) > 0),
      all = blocks.map((b) => ({ ...b, s: score(b.name) })).filter((b) => b.s > 0),
      top = Math.max(0, ...all.map((b) => b.s));
    const list = page
      ? [{ id: page.id, name: `l’écran ${page.name}` }]
      : all.filter((b) => b.s === top).map((b) => ({ id: `${b.page}/${b.key}`, name: b.name }));
    for (const x of list)
      if (hide && !(show && !hide)) cfg.hidden[x.id] = 1;
      else delete cfg.hidden[x.id];
    if (list.length) done.push(`${hide ? 'caché' : 'affiché'} : ${[...new Set(list.map((x) => x.name))].join(', ')}`);
  }
  if (!done.length)
    return {
      ok: false,
      text: 'Je n’ai pas compris. Essaie par exemple « cache les pays », « mets la rétention en premier », « couleur bleue » ou « fond noir ».',
    };
  saveDb();
  applyLook();
  const t = done.join(' · ');
  return {
    ok: true,
    text: t.charAt(0).toUpperCase() + t.slice(1),
    undo: () => {
      Object.assign(cfg, JSON.parse(before));
      saveDb();
      applyLook();
    },
  };
}
