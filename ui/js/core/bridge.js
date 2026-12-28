// Pont vers le cœur natif (Rust) : stockage sur l'appareil, requêtes vers Roblox et GitHub, ouverture des liens.
const core = (window.__TAURI__ && window.__TAURI__.core) || window.__MES_STATS_TEST__ || null;
export const hasCore = () => !!core;
export const APP = { version: '', platform: '', demo: null, online: true, why: '' };
export const REPO = 'MatMoving/mes-stats-roblox';
export const KEYS_URL = 'https://create.roblox.com/dashboard/credentials?activeTab=ApiKeysTab';

const invoke = (cmd, args) => (core ? core.invoke(cmd, args || {}) : Promise.reject(new Error('application absente')));
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// Mode démonstration : les réponses viennent d'un jeu inventé, rien n'est enregistré, Roblox n'est pas contacté.
let demo = null;
const memory = {};
export const setDemo = (fake) => {
  demo = fake;
  for (const k in memory) delete memory[k];
};
export const isDemo = () => !!demo;

export async function appInfo() {
  try {
    Object.assign(APP, await invoke('app_info'));
  } catch {
    /* version inconnue */
  }
}
export async function loadFile(name) {
  if (demo) return memory[name] ? JSON.parse(memory[name]) : null;
  const text = await invoke('file_load', { name });
  return text ? JSON.parse(text) : null;
}
export function saveFile(name, data) {
  const json = JSON.stringify(data);
  if (demo) {
    memory[name] = json;
    return Promise.resolve();
  }
  return invoke('file_save', { name, json }).catch(() => {});
}
export const deleteFile = (name) => (demo ? Promise.resolve(delete memory[name]) : invoke('file_delete', { name }).catch(() => {}));
export const openLink = (url) => invoke('open_url', { url }).catch(() => {});
// Windows : télécharge l'installateur publié sur GitHub, le vérifie, le lance et ferme l'application, qui se rouvre à jour.
// `part` reçoit le pourcentage téléchargé. Ne revient que si ça n'a pas marché.
export function installUpdate(version, part) {
  const progress = new core.Channel();
  progress.onmessage = part;
  return invoke('update_install', { version, progress });
}

// ---------- Notifications d'achat sur cet appareil ----------
// Windows : le cœur natif surveille et reste près de l'horloge (bureau.rs). Android : un service, réglé par l'objet que MainActivity.kt
// pose dans la page. Le réglage lui-même est dans le fichier des comptes (db.alert) : il faut l'écrire avant d'appeler apply().
const droid = () => (demo ? null : window.MesStatsAndroid || null);
export const alerts = {
  can: () => !!demo || APP.platform === 'windows' || !!droid(),
  // allowed : l'appareil laisse afficher des notifications · battery : il laisse travailler téléphone en veille · startup : lancé avec Windows
  async state() {
    const all = { allowed: true, battery: true, startup: false };
    if (demo) return { ...all, ...memory.alert };
    if (droid()) return { ...all, ...JSON.parse(droid().state()) };
    return { ...all, startup: await invoke('alert_startup').catch(() => false) };
  },
  apply: async (on) => (demo ? null : droid() ? droid().turn(on) : invoke('alert_apply')),
  test: async () => (demo ? null : droid() ? droid().test() : invoke('alert_test')),
  async startup(on) {
    if (demo) memory.alert = { startup: on };
    else await invoke('alert_startup', { on });
  },
  // Android : ouvre le réglage des notifications, ou la question « laisser l'application travailler en arrière-plan ? »
  settings: () => droid() && droid().settings(),
  battery: () => droid() && droid().battery(),
  // Le jeu de la notification qu'on vient de toucher, une seule fois.
  asked: async () => (demo ? '' : droid() ? droid().asked() : (await invoke('alert_asked').catch(() => '')) || ''),
};
// Android : les bandes autour de la page (heure, barre du bas) prennent la couleur du fond.
let painted = '';
export function tint() {
  const phone = window.MesStatsAndroid;
  if (!phone || !phone.color) return;
  const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  c.fillStyle = getComputedStyle(document.documentElement).backgroundColor;
  c.fillRect(0, 0, 1, 1);
  const hex = '#' + [...c.getImageData(0, 0, 1, 1).data.slice(0, 3)].map((v) => v.toString(16).padStart(2, '0')).join('');
  if (hex !== painted) phone.color((painted = hex));
}
export const smoke = (report) => invoke('smoke', { report: report == null ? null : JSON.stringify(report) });

// Une panne de réseau, dite simplement. La cause technique reste dans `cause`.
function plain(error, url) {
  const raw = String((error && error.message) || error),
    t = raw.toLowerCase();
  if (/^(serveur|adresse|méthode)/.test(t)) return new Error(raw); // refus du cœur Rust, pas une panne
  APP.why = /dns|lookup/.test(t)
    ? 'pas d’internet'
    : /certificate/.test(t)
      ? 'vérifie la date de l’appareil'
      : /timed out|timeout/.test(t)
        ? 'réponse trop lente'
        : 'connexion coupée';
  return new Error(`${url.includes('github.com') ? 'GitHub' : 'Roblox'} ne répond pas (${APP.why})`, { cause: raw });
}

// Envoie une requête. Renvoie { status, ok, json } ; lève une erreur si le réseau ne répond pas.
export async function net(method, url, { key, body, tries = 2 } = {}) {
  if (demo) {
    await wait(40 + Math.random() * 120);
    return demo(method, url, body);
  }
  const headers = {};
  if (key) headers['x-api-key'] = key;
  if (body != null) headers['Content-Type'] = 'application/json';
  let last;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await invoke('net_request', { method, url, headers, body: body == null ? null : JSON.stringify(body) });
      let json = {};
      try {
        json = r.body ? JSON.parse(r.body) : {};
      } catch {
        /* réponse qui n'est pas du JSON */
      }
      if (r.status >= 500 && i < tries - 1) {
        await wait(1200 * (i + 1));
        continue;
      }
      APP.online = true;
      APP.why = '';
      return { status: r.status, ok: r.status >= 200 && r.status < 300, json };
    } catch (e) {
      last = plain(e, url);
      await wait(800 * (i + 1));
    }
  }
  throw last;
}

export async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    /* certains appareils refusent : zone de texte cachée */
  }
  const t = document.createElement('textarea');
  t.value = text;
  t.style.cssText = 'position:fixed;left:-9999px;top:0';
  document.body.append(t);
  t.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  t.remove();
  return ok;
}
