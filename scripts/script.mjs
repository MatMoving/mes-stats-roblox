// Recopie roblox/MesStats.server.luau, PROMPT.md et MISE-A-JOUR.md dans l'interface, pour les boutons « Copier ».
import { readFileSync, writeFileSync } from 'node:fs';
const at = (p) => new URL('../' + p, import.meta.url),
  script = readFileSync(at('roblox/MesStats.server.luau'), 'utf8').trimEnd(),
  prompt = readFileSync(at('roblox/PROMPT.md'), 'utf8').trimEnd(),
  update = readFileSync(at('roblox/MISE-A-JOUR.md'), 'utf8').trimEnd();
const js = (t) => JSON.stringify(t).replace(/\\n/g, '\\n');
const out = `// Le script à mettre dans le jeu, et le texte à donner à son IA. Fichier généré par scripts/script.mjs.\nexport const SCRIPT = ${js(script)};\nexport const PROMPT = ${js(prompt + '\n\nScript :\n\n')} + SCRIPT;\nexport const UPDATE = ${js(update + '\n\nScript :\n\n')} + SCRIPT;\n`;
const file = at('ui/js/data/script.js');
if (process.argv.includes('--verifier')) {
  if (readFileSync(file, 'utf8') !== out) {
    console.error('ui/js/data/script.js n’est pas à jour : lance « node scripts/script.mjs ».');
    process.exit(1);
  }
  console.log('Script embarqué à jour.');
} else {
  writeFileSync(file, out);
  console.log('Script embarqué :', out.length, 'octets');
}
