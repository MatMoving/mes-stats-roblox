// La niche : combien de jeux ressemblent à celui-ci, et combien de joueurs ils réunissent en ce moment.
// La recherche publique de Roblox répond sans clé, mais elle n'est pas documentée : si elle change, ce bloc disparaît et le reste continue.
import { net } from '../core/bridge.js';
import { gameOf, saveDb } from '../core/store.js';
import { HOUR, MIN, int, short, nf } from '../core/format.js';
import { G, keep, changed } from './roblox.js';

const clean = (t) =>
  String(t || '')
    .normalize('NFC')
    .replace(/[’']/g, ' ')
    .replace(/[^\p{L}\p{N} ]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
// Entre crochets, les jeux mettent soit leur genre (« [Prop Hunt] »), soit une annonce (« [UPDATE 2] ») : on ne garde que le genre.
const NEWS =
  /^(upd?|update|new|beta|alpha|release|event|codes?|fix|soon|early|access|christmas|xmas|noel|halloween|easter|free|limited|x\d|\dx|v?\d+|maj|nouveau)\b/i;
export function guess(name) {
  const marks = [...String(name || '').matchAll(/[[({【]([^\])}】]+)[\])}】]/g)]
      .map((m) => clean(m[1]))
      .filter((t) => t && !NEWS.test(t) && /\p{L}{3}/u.test(t)),
    base = clean(String(name || '').replace(/[[({【][^\])}】]*[\])}】]/g, ' ')),
    text = marks.find((t) => t.includes(' ')) || base || marks[0] || '';
  return text.split(' ').slice(0, 3).join(' ').toLowerCase();
}
export const wordsOf = (id) => {
  const x = gameOf(id);
  return x ? x.niche || guess((G(id).info || {}).name || x.name) : '';
};
export function setWords(id, text) {
  const x = gameOf(id),
    t = clean(text).toLowerCase().slice(0, 40);
  if (!x) return;
  if (t) x.niche = t;
  else delete x.niche;
  saveDb();
}
export async function loadNiche(id, force) {
  const g = G(id),
    words = wordsOf(id),
    old = g.niche || {};
  if (!words) return;
  if (!force && old.words === words && Date.now() - (old.at || 0) < HOUR) return;
  if (!force && old.words === words && Date.now() - (old.try || 0) < 3 * MIN) return;
  g.niche = { ...(old.words === words ? old : {}), words, try: Date.now() };
  try {
    const r = await net('GET', `https://apis.roblox.com/search-api/omni-search?searchQuery=${encodeURIComponent(words)}&pageType=all&sessionId=1`, {
        tries: 1,
      }),
      seen = new Map();
    if (r.ok)
      for (const x of (r.json.searchResults || []).flatMap((q) => q.contents || []))
        if (x && x.universeId && typeof x.playerCount === 'number' && String(x.universeId) !== String(id) && !seen.has(x.universeId))
          seen.set(x.universeId, { id: String(x.universeId), name: x.name || '', n: x.playerCount });
    const list = [...seen.values()].sort((a, b) => b.n - a.n),
      players = list.reduce((a, x) => a + x.n, 0);
    if (list.length)
      g.niche = {
        words,
        try: Date.now(),
        at: Date.now(),
        games: list.length,
        players,
        over: list.filter((x) => x.n >= 1000).length,
        top: list.slice(0, 5),
      };
  } catch {
    /* pas de réponse : le bloc reste vide, sans gêner le reste */
  }
  keep(id);
  changed(id);
}
// Ce que ça veut dire, en une phrase. La niche ne change jamais la note.
export function readNiche(n) {
  if (!n || !n.at) return null;
  const big = n.top[0],
    part = n.players ? (big.n / n.players) * 100 : 0,
    size = n.players >= 20000 ? ['Beaucoup de monde', 'g'] : n.players >= 3000 ? ['Du monde', 'w'] : ['Peu de monde', 'b'];
  const share =
    part >= 60 && n.players >= 500
      ? `Mais un seul jeu en prend ${nf(0).format(part)} % : difficile de passer devant.`
      : n.over >= 5
        ? `La place est partagée : ${n.over} jeux dépassent 1 000 joueurs.`
        : n.over
          ? `Seulement ${n.over} jeu${n.over > 1 ? 'x' : ''} au-dessus de 1 000 joueurs.`
          : 'Aucun jeu n’y dépasse 1 000 joueurs.';
  return { tag: size[0], kind: size[1], line: `${int(n.games)} jeux voisins, ${short(n.players)} joueurs en ce moment`, share, part };
}
