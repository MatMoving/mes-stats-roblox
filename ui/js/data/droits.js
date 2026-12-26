// Les droits de la clé API : lesquels il faut, comment Roblox les nomme, et lesquels la clé a déjà.
// L'appli ne demande que des droits de lecture : la clé ne peut rien modifier et rien dépenser.
import { G, has } from './roblox.js';

// scope : le nom exact affiché par Roblox · system : la ligne à choisir dans « Sélectionner le système API »
export const RIGHTS = [
  {
    id: 'stats',
    scope: 'universe.analytics:read',
    system: 'universe-analytics',
    icon: 'curve',
    name: 'Les statistiques',
    gives: 'Joueurs, temps de jeu, rétention, ventes, funnels, chiffres des pubs et comparaison avec les autres jeux.',
    without: 'Sans lui, l’appli ne peut presque rien afficher.',
  },
  {
    id: 'live',
    scope: 'memory-store.sorted-map:read',
    system: 'memory-stores',
    icon: 'direct',
    name: 'Le direct',
    gives: 'Joueurs en ce moment, durée des sessions et calcul de la journée, envoyés par le script de ton jeu.',
    without: 'Sans lui, il faut attendre les chiffres de Roblox, le lendemain vers 18 h.',
    not: 'Dans « memory-stores », Roblox propose plusieurs droits. Un seul sert : celui avec « sorted-map ». Laisse « hash-map », « flush » et « get » décochés.',
  },
  {
    id: 'ads',
    scope: 'ad.campaign:read',
    system: 'ad',
    icon: 'megaphone',
    name: 'Les campagnes de pub',
    gives: 'Nom, budget, état et miniatures de chaque campagne, dans l’écran Pubs.',
    without: 'Sans lui, les dépenses s’affichent, mais sans nom ni image.',
    not: 'Prends seulement « read ». « write » permettrait de créer des pubs avec ton argent : l’appli n’en a pas besoin.',
  },
];
// Facultatif : lancer le test « le script est-il dans le jeu ? » quand personne ne joue.
export const PROBE_RIGHT = 'universe.place.luau-execution-session:write';

// La page « Nouvelle clé API » de Roblox, avec les droits déjà choisis. Le lien ne crée rien et n'envoie rien :
// c'est la personne connectée qui crée sa clé, pour sa propre copie de l'appli.
export const NEW_KEY_URL = (() => {
  const u = new URL('https://create.roblox.com/dashboard/credentials');
  u.searchParams.set('prefill', '1');
  for (const r of RIGHTS) {
    const [type, ops] = r.scope.split(':');
    u.searchParams.append('scope', `${type}:*:${ops}`);
  }
  return u.toString();
})();

// Roblox écrit parfois « universe-analytics », parfois « universe.analytics » : c'est le même droit.
const plain = (t) =>
  String(t || '')
    .toLowerCase()
    .replace(/[-_.]/g, '');
// Ce que Roblox répond sur une clé, réduit à l'essentiel : [{ n: nom, o: opérations, u: jeux autorisés ('*' = tous) }]
export const slim = (scopes) => (scopes || []).map((s) => ({ n: s.name || '', o: s.operations || [], u: (s.universeIds || ['*']).map(String) }));
const granted = (list, scope) => {
  const [type, op] = scope.split(':');
  return (list || []).filter((s) => plain(s.n) === plain(type) && s.o.some((x) => plain(x) === plain(op)));
};
// Un chiffre reçu avec cette clé prouve le droit, quoi que dise la liste.
const proofs = {
  stats: (g, since) => !g.auth && has(g, 'dau') && g.q.dau.at > since,
  live: (g, since) => !!(g.live && g.live.t > since && ['ok', 'vide', 'absent'].includes(g.live.state)),
  ads: (g, since) => !!(g.ads && g.ads.at > since && g.ads.status === 200),
};
// Chaque droit avec son état. ok : true, false, ou null tant que Roblox n'a pas répondu · part : jeux autorisés si la clé est limitée.
export function rightsOf(p) {
  const list = p && p.keyInfo && p.keyInfo.scopes;
  return RIGHTS.map((r) => {
    const hit = granted(list, r.scope),
      seen = !!p && p.games.some((x) => proofs[r.id](G(x.universeId), p.keyAt || 0)),
      all = hit.some((s) => s.u.includes('*'));
    return { ...r, ok: seen || hit.length > 0 ? true : list ? false : null, part: hit.length && !all ? hit.flatMap((s) => s.u) : null };
  });
}
export const missing = (p) => (p && p.key ? rightsOf(p).filter((r) => r.ok === false) : []);
// Des droits qui permettent de modifier ou d'effacer : inutiles ici, et risqués si la clé est vue par quelqu'un.
const RISKY = /write|create|update|delete|flush|manage/i;
export const spare = (p) => {
  const list = p && p.keyInfo && p.keyInfo.scopes;
  return (list || []).flatMap((s) => s.o.filter((o) => RISKY.test(o)).map((o) => `${s.n}:${o}`)).filter((x) => plain(x) !== plain(PROBE_RIGHT));
};
