// Pilote l'application ouverte, pendant les essais sur Windows : se branche sur le port de mise au point de WebView2,
// lit la page et appuie sur ses boutons comme le ferait un utilisateur. Seule une copie d'essai, jamais publiée, ouvre ce port.
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export const quit = (code, text) => {
  console.log(text);
  process.exit(code);
};

const port = process.argv[2] || 9333;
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
let id = 0,
  over = false;
const waiting = new Map();
socket.onmessage = (m) => {
  const r = JSON.parse(m.data);
  if (waiting.has(r.id)) waiting.get(r.id)(r.result);
};
socket.onclose = () => {
  over = true;
  for (const ok of waiting.values()) ok(null);
};
/** Vrai quand l'application s'est fermée. */
export const closed = () => over;

/** Exécute une ligne dans la page et rend sa valeur. Rien si l'application vient de se fermer. */
export async function run(expression) {
  if (over) return null;
  const n = ++id,
    answer = new Promise((ok) => waiting.set(n, ok));
  socket.send(JSON.stringify({ id: n, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }));
  const r = await Promise.race([answer, wait(8000)]);
  waiting.delete(n);
  if (r && r.exceptionDetails) quit(1, `Erreur dans la page : ${JSON.stringify(r.exceptionDetails).slice(0, 400)}`);
  return r && r.result ? r.result.value : null;
}

/** Appuie sur le bouton qui porte ce texte, s'il est là et actif. */
export const click = (label) =>
  run(
    `(() => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === ${JSON.stringify(label)} && !x.disabled); if (b) b.click(); return !!b; })()`,
  );

/** Attend que `check` soit vrai, `seconds` secondes au plus. */
export async function until(seconds, check) {
  for (let i = 0; i < seconds * 5; i++) {
    if (over || (await check())) return true;
    await wait(200);
  }
  return false;
}

/** Ouvre un écran, une fois l'application chargée. */
export async function show(view) {
  if (!(await until(30, () => run(`import('/js/core/nav.js').then((m) => m.S.view !== 'splash')`))))
    quit(1, 'L’application reste sur le chargement.');
  await run(`import('/js/core/nav.js').then((m) => (m.go(${JSON.stringify(view)}), true))`);
}
