// Noms français et couleurs fixes des valeurs renvoyées par Roblox (sources, appareils, produits, pays).
import { C } from './chart.js';

const SLOTS = [C.blue, C.orange, C.aqua, C.yellow, C.magenta, C.green, C.violet, C.red];
const RULES = {
  source: [
    [/^homerec|recommend/i, 'Accueil (recommandé)', C.blue],
    [/sponsor|^ads?$/i, 'Publicités', C.orange],
    [/search_?ads?$/i, 'Pubs dans la recherche', C.red],
    [/moment/i, 'Moments', C.violet],
    [/search/i, 'Recherche', C.yellow],
    [/friend|connection/i, 'Amis', C.aqua],
    [/chart|sort/i, 'Classements', C.green],
    [/teleport/i, 'Téléportation', C.red],
    [/portal|immersive/i, 'Pubs dans d’autres jeux', C.red],
    [/feature|curat/i, 'Mis en avant par Roblox', C.green],
    [/notif/i, 'Notifications', C.green],
    [/continue|recent/i, 'Reprise de partie', C.green],
    [/favou?rite/i, 'Favoris', C.red],
    [/group|communit/i, 'Communauté', C.green],
    [/profile/i, 'Profil', C.red],
    [/extern|link|share|web/i, 'Lien partagé', C.green],
    [/^others?$|unknown/i, 'Autre', C.magenta],
  ],
  plat: [
    [/phone|mobile/i, 'Téléphone', C.blue],
    [/computer|desktop|^pc/i, 'PC', C.orange],
    [/tablet/i, 'Tablette', C.aqua],
    [/console|xbox|play/i, 'Console', C.yellow],
    [/vr/i, 'Casque VR', C.magenta],
    [/unknown|other/i, 'Autre', C.violet],
  ],
  prime: [
    [/^daily/i, 'Engagement quotidien', C.aqua],
    [/^signup|^new/i, 'Nouveaux sur Roblox', C.violet],
    [/^react/i, 'De retour sur Roblox', C.blue],
  ],
  vente: [
    [/pass/i, 'Passes', C.blue],
    [/devprod|product/i, 'Produits', C.orange],
    [/privateserver/i, 'Serveurs privés', C.aqua],
    [/subscr/i, 'Abonnements', C.violet],
    [/ad/i, 'Publicités', C.magenta],
    [/reward|engag|premium|plus/i, 'Récompenses', C.green],
    [/paid|access/i, 'Accès payant', C.yellow],
    [/avatar|item|commission/i, 'Articles d’avatar', C.red],
  ],
};
const spaced = (t) =>
  String(t)
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/_/g, ' ');
// Donne à chaque série un nom et une couleur qui ne changent jamais, quel que soit son rang.
export function dress(kind, list) {
  const used = new Set(),
    out = list.map((x) => {
      const r = (RULES[kind] || []).find((q) => q[0].test(x.id));
      if (r) used.add(r[2]);
      return { ...x, name: r ? r[1] : spaced(x.n || x.id || '—'), color: r ? r[2] : '' };
    });
  const free = SLOTS.filter((c) => !used.has(c));
  [...out]
    .filter((x) => !x.color)
    .sort((a, b) => a.name.localeCompare(b.name))
    .forEach((x) => {
      x.color = free.shift() || C.red;
    });
  return out;
}
let regions = null;
export function country(code) {
  try {
    regions = regions || new Intl.DisplayNames(['fr'], { type: 'region' });
    return /^[A-Z]{2}$/.test(code) ? regions.of(code) : spaced(code);
  } catch {
    return code;
  }
}
export const slot = (i) => SLOTS[i % SLOTS.length];
