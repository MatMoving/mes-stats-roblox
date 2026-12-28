// Recopie les scripts et les textes du dossier roblox/ dans l'interface, pour les boutons « Copier ».
import { readFileSync, writeFileSync } from 'node:fs';
const at = (p) => new URL('../' + p, import.meta.url),
  read = (name) => readFileSync(at('roblox/' + name), 'utf8').trimEnd(),
  script = read('MesStats.server.luau'),
  addon = read('MesStatsAchats.server.luau');
// Les deux scripts notent les achats avec le même code, mot pour mot : corriger l'un sans l'autre serait une erreur.
const sales = (t) => t.slice(t.indexOf('-- ---------- Achats ----------'));
if (sales(script) !== sales(addon)) {
  console.error('La partie « Achats » n’est pas la même dans MesStats.server.luau et MesStatsAchats.server.luau.');
  process.exit(1);
}
const js = (t) => JSON.stringify(t),
  ask = (name) => js(read(name) + '\n\nScript :\n\n');
const out = `// Les scripts à mettre dans le jeu, et les textes à donner à son IA. Fichier généré par scripts/script.mjs.
export const SCRIPT = ${js(script)};
export const ADDON = ${js(addon)};
export const PROMPT = ${ask('PROMPT.md')} + SCRIPT;
export const UPDATE = ${ask('MISE-A-JOUR.md')} + SCRIPT;
export const ADDON_PROMPT = ${ask('AJOUT-ACHATS.md')} + ADDON;
`;
const file = at('ui/js/data/script.js');
if (process.argv.includes('--verifier')) {
  if (readFileSync(file, 'utf8') !== out) {
    console.error('ui/js/data/script.js n’est pas à jour : lance « npm run script ».');
    process.exit(1);
  }
  console.log('Scripts embarqués à jour.');
} else {
  writeFileSync(file, out);
  console.log('Scripts embarqués :', out.length, 'caractères');
}
