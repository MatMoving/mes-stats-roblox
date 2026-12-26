// Se branche sur l'application ouverte (port de mise au point de WebView2) et fait ce que ferait un utilisateur :
// Réglages, « Rechercher une mise à jour », « Mettre à jour ». Réussi quand l'application se ferme d'elle-même.
// Codes de sortie : 0 réussi · 1 échec · 3 GitHub limite les demandes de cette machine, l'essai n'a pas pu se faire.
const port = process.argv[2] || 9333;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const quit = (code, text) => {
  console.log(text);
  process.exit(code);
};

let target;
for (let i = 0; i < 60 && !target; i++) {
  await wait(1000);
  try {
    target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page');
  } catch {
    /* la fenêtre n'est pas encore ouverte */
  }
}
if (!target) quit(1, 'L’application ne répond pas.');

const socket = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((ok, ko) => Object.assign(socket, { onopen: ok, onerror: ko }));
let id = 0;
const waiting = new Map();
socket.onmessage = (m) => {
  const r = JSON.parse(m.data);
  if (waiting.has(r.id)) waiting.get(r.id)(r.result);
};
let closed = false;
socket.onclose = () => {
  closed = true;
  for (const ok of waiting.values()) ok(null);
};
// Exécute une ligne dans la page et rend sa valeur. Rien si l'application vient de se fermer.
const run = async (expression) => {
  if (closed) return null;
  const n = ++id,
    answer = new Promise((ok) => waiting.set(n, ok));
  socket.send(JSON.stringify({ id: n, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }));
  const r = await Promise.race([answer, wait(8000)]);
  waiting.delete(n);
  if (r && r.exceptionDetails) quit(1, `Erreur dans la page : ${JSON.stringify(r.exceptionDetails).slice(0, 400)}`);
  return r && r.result ? r.result.value : null;
};
const text = () => run(`(document.querySelector('.card .msg') || {}).innerText || ''`);
const click = (label) =>
  run(
    `(() => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === ${JSON.stringify(label)} && !x.disabled); if (b) b.click(); return !!b; })()`,
  );
const until = async (seconds, check) => {
  for (let i = 0; i < seconds * 5; i++) {
    if (closed || (await check())) return true;
    await wait(200);
  }
  return false;
};

if (!(await until(30, () => run(`import('/js/core/nav.js').then((m) => m.S.view !== 'splash')`)))) quit(1, 'L’application reste sur le chargement.');
await run(`import('/js/core/nav.js').then((m) => (m.go('reglages'), true))`);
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
quit(done && closed ? 0 : 1, closed ? 'L’application s’est fermée pour se mettre à jour.' : 'L’application ne s’est pas fermée.');
