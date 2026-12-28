// Fait ce que ferait un utilisateur : Réglages, « Rechercher une mise à jour », « Mettre à jour ».
// Réussi quand l'application se ferme d'elle-même. Usage : node essai-maj.mjs 9333
// Codes de sortie : 0 réussi · 1 échec · 3 GitHub limite les demandes de cette machine, l'essai n'a pas pu se faire.
import { click, closed, quit, run, show, until } from './pilote.mjs';

const text = () => run(`(document.querySelector('.card .msg') || {}).innerText || ''`);

await show('reglages');
if (!(await until(10, () => click('Rechercher une mise à jour')))) quit(1, 'Le bouton de recherche est introuvable.');
await until(30, async () => /est prête|à jour|Impossible/.test((await text()) || ''));
const said = await text();
console.log(`Réponse de l’application : ${said}`);
if (/Impossible/.test(said)) quit(3, 'GitHub n’a pas répondu à cette machine (trop de demandes) : essai impossible cette fois.');
if (!/est prête/.test(said)) quit(1, 'La nouvelle version n’est pas annoncée.');
if (!(await click('Mettre à jour'))) quit(1, 'Le bouton « Mettre à jour » est introuvable.');

let last = '';
const done = await until(90, async () => {
  const t = await text();
  if (t && t !== last) console.log((last = t));
  if (/n’a pas marché/.test(t || '')) {
    const why = await run(`import('/js/core/nav.js').then((m) => m.S.update.err)`);
    quit(/403|429|rate limit/i.test(why || '') ? 3 : 1, `Échec : ${why}`);
  }
  return false;
});
quit(done && closed() ? 0 : 1, closed() ? 'L’application s’est fermée pour se mettre à jour.' : 'L’application ne s’est pas fermée.');
