// Fait ce que ferait un utilisateur pour être prévenu des achats. Usage : node essai-achats.mjs 9333 [verifier]
//   sans rien : Réglages, « Me prévenir à chaque achat », « Démarrer avec Windows », « Envoyer un essai »
//   verifier  : la fenêtre vient d'être rouverte, l'interface est chargée et le réglage n'a pas bougé
import { click, quit, run, show, until, wait } from './pilote.mjs';

const find = (label) => `document.querySelector('.tog[aria-label=${JSON.stringify(label)}]')`;
const isOn = (label) => run(`(${find(label)} || { ariaChecked: '' }).ariaChecked === 'true'`);
async function turnOn(label) {
  if (!(await until(10, () => run(`!!${find(label)}`)))) quit(1, `Réglage introuvable : ${label}`);
  if (!(await isOn(label))) await run(`(${find(label)}.click(), true)`);
  if (!(await until(10, () => isOn(label)))) quit(1, `Le réglage ne s’active pas : ${label}`);
  console.log(`Activé : ${label}`);
}
const ON = 'Me prévenir à chaque achat';

await show('reglages');
if (process.argv[3] === 'verifier') {
  if (!(await until(10, () => isOn(ON)))) quit(1, 'Le réglage n’est plus activé.');
  quit(0, 'Interface chargée, notifications toujours activées.');
}
await turnOn(ON);
await turnOn('Démarrer avec Windows');
// La surveillance a déjà fait un tour, et l'écran dit de quand il date.
const said = () =>
  run(`document.body.innerText.match(/Ça démarre…|Dernière vérification[^\\n]*|Pas de réseau[^\\n]*|La clé n’a pas le droit[^\\n]*/)?.[0] || ''`);
await until(25, async () => !/^(Ça démarre…)?$/.test((await said()) || ''));
console.log(`La surveillance répond : ${await said()}`);
if (!(await click('Envoyer un essai'))) quit(1, 'Le bouton « Envoyer un essai » est introuvable.');
let answer = '';
await until(8, async () => (answer = await run(`(document.querySelector('.toast') || {}).innerText || ''`)));
console.log(`Réponse de l’application : ${answer}`);
await wait(300);
quit(/^Envoyé/.test(answer) ? 0 : 1, 'Notification d’essai demandée.');
