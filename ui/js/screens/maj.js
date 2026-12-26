// Mise à jour de l'application : la chercher sur GitHub, l'installer, et ce qu'on en dit à l'écran.
import { h } from '../core/dom.js';
import { S, redraw } from '../core/nav.js';
import { APP, REPO, net, openLink, installUpdate } from '../core/bridge.js';
import { db, saveDb, saveDbNow } from '../core/store.js';
import { keepNow } from '../data/roblox.js';
import { btn, toast } from '../ui/parts.js';

export const newer = (a, b) => {
  const x = String(a).replace(/^v/, '').split('.').map(Number),
    y = String(b).split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
};
// Regarde la dernière version publiée sur GitHub. Renvoie null si l'application est à jour.
export async function checkUpdate() {
  const r = await net('GET', `https://api.github.com/repos/${REPO}/releases/latest`, { tries: 1 });
  if (!r.ok) throw new Error('GitHub ne répond pas');
  const v = String(r.json.tag_name || '').replace(/^v/, '');
  if (!v || !newer(v, APP.version)) return null;
  const ext = { android: '.apk', windows: '.exe' }[APP.platform],
    file = ext && (r.json.assets || []).find((a) => String(a.name).toLowerCase().endsWith(ext));
  return { version: v, url: (file && file.browser_download_url) || r.json.html_url || `https://github.com/${REPO}/releases/latest` };
}
export const updating = () => !!(S.update && S.update.busy);
// Au lancement, puis de temps en temps si l'application reste ouverte. Sans réponse, on réessaiera plus tard.
export function lookForUpdate() {
  checkUpdate()
    .then((u) => {
      if (!u || updating()) return;
      S.update = u;
      redraw();
    })
    .catch(() => {});
}

// Sur Windows, l'application se met à jour elle-même : elle télécharge, se ferme et se rouvre. Ailleurs, ou si ça n'a pas marché,
// le navigateur télécharge le fichier, qui s'installe par-dessus l'ancienne version.
const direct = () => APP.platform === 'windows' && !S.update.err;
async function install() {
  const u = S.update;
  if (u.busy) return;
  if (!direct()) return openLink(u.url);
  Object.assign(u, { busy: true, part: 0 });
  redraw();
  try {
    await Promise.all([saveDbNow(), keepNow()]); // tout est écrit avant la fermeture
    await installUpdate(u.version, (p) => {
      u.part = p;
      redraw();
    });
  } catch (e) {
    Object.assign(u, { busy: false, err: String((e && e.message) || e) });
    redraw();
  }
}
export const updateBtn = (o = {}) =>
  btn(direct() ? 'Mettre à jour' : 'Télécharger', install, { icon: o.kind ? null : 'download', disabled: updating(), ...o });

// Où en est la mise à jour, en une phrase.
export function updateText() {
  const u = S.update;
  if (u.busy) return u.part < 100 ? `Téléchargement de la version ${u.version} : ${u.part}\u00a0%` : 'Installation : Mes Stats va se rouvrir';
  return u.err ? 'La mise à jour n’a pas marché : télécharge-la, puis ouvre le fichier' : `La version ${u.version} est prête`;
}
export const updateNote = () =>
  h(
    'p',
    { class: 'note', key: 'majnote' },
    direct()
      ? 'Mes Stats se ferme, se met à jour et se rouvre. Rien à désinstaller : ton compte, ta clé et les chiffres gardés restent en place.'
      : 'Ouvre le fichier téléchargé : il remplace l’ancienne version. Rien à désinstaller, ton compte, ta clé et les chiffres gardés restent en place.',
  );

// Premier lancement après une mise à jour : on le dit, avec un lien vers les nouveautés.
export function welcomeBack() {
  const was = db.ver;
  if (!APP.version || was === APP.version) return;
  db.ver = APP.version;
  if (db.profiles.length) saveDb();
  if (was && newer(APP.version, was))
    toast(`Mise à jour faite : version ${APP.version}`, '', {
      label: 'Nouveautés',
      run: () => openLink(`https://github.com/${REPO}/releases/tag/v${APP.version}`),
    });
}
