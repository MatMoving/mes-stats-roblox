// Les achats un par un : la liste de l'écran Ventes, le réglage des notifications, et le petit script à ajouter au jeu.
import { h } from '../core/dom.js';
import { icon } from '../ui/icons.js';
import { card, row, toggle, btn, copyBtn, tag, empty, skeleton, age, toast } from '../ui/parts.js';
import { S, redraw, go, openGame } from '../core/nav.js';
import { db, me, gameOf, saveDbNow } from '../core/store.js';
import { APP, alerts, loadFile, deleteFile, isDemo } from '../core/bridge.js';
import { ago, clock, dayOf, dayName, int, today } from '../core/format.js';
import { G } from '../data/roblox.js';
import { isLive } from '../data/live.js';
import { paid, yours, salesState } from '../data/achats.js';
import { ADDON, ADDON_PROMPT } from '../data/script.js';

const phone = () => APP.platform === 'android',
  here = () => (phone() ? 'ce téléphone' : 'ce PC');

// ---------- Le réglage de cet appareil ----------
// S.alert : ce que l'appareil autorise · S.seen : la dernière vérification faite par le cœur natif
export async function feedAlert() {
  if (!alerts.can()) return;
  try {
    [S.alert, S.seen] = await Promise.all([alerts.state(), isDemo() ? { at: Date.now() / 1000 - 6, state: 'ok' } : loadFile('achats-vus')]);
  } catch {
    /* fichier en cours d'écriture : on relira dans quelques secondes */
  }
  redraw();
}
export async function turnAlert(on) {
  if (on && !db.alert.on) await deleteFile('achats-vus'); // seuls les achats à venir seront annoncés
  db.alert.on = on;
  S.seen = null;
  redraw();
  await saveDbNow(); // le cœur natif relit ce fichier
  await alerts.apply(on).catch(() => {});
  feedAlert();
}
const mute = (id, on) => {
  if (on) delete db.alert.mute[id];
  else db.alert.mute[id] = 1;
  saveDbNow();
  redraw();
};
async function tryOut() {
  try {
    await alerts.test();
    toast(isDemo() ? 'En démonstration, rien n’est envoyé.' : 'Envoyé : regarde tes notifications.');
  } catch (e) {
    toast(`Pas envoyé : ${(e && e.message) || e}`, 'bad');
  }
}
// Ce que fait la surveillance en ce moment, en une phrase.
function watching() {
  const a = S.alert || {},
    s = S.seen;
  if (!db.alert.on) return `Coupé sur ${here()}`;
  if (a.allowed === false) return 'Android bloque les notifications de Mes Stats';
  if (!s || !s.at) return 'Ça démarre…';
  if (s.state === 'droit') return 'La clé n’a pas le droit de lire les achats d’un de tes jeux';
  return [s.state === 'reseau' ? 'Pas de réseau, dernier essai ' : 'Dernière vérification ', age(s.at * 1000)];
}
const LINE = {
  oui: 'Ses achats sont signalés',
  calme: 'Script en place, personne ne joue',
  muet: 'Le script ne donne plus de nouvelles',
  non: 'Il lui manque le script des achats',
  droit: 'Ta clé ne peut pas lire ses achats',
  attente: 'Vérification…',
};
export function alertCard(only) {
  if (!alerts.can()) return null;
  const on = db.alert.on,
    a = S.alert || {},
    games = only ? [] : me().games;
  return card(
    {
      key: 'alert',
      icon: 'bell',
      title: 'Notifications d’achat',
      sub: phone() ? 'Sur ce téléphone, même appli fermée' : 'Sur ce PC, même fenêtre fermée',
    },
    row('Me prévenir à chaque achat', toggle(on, turnAlert, 'Me prévenir à chaque achat'), watching()),
    on && a.allowed === false
      ? row('Autoriser les notifications', btn('Ouvrir le réglage', alerts.settings, { kind: 'small' }), 'dans les réglages d’Android')
      : null,
    on && a.battery === false
      ? row(
          'Téléphone en veille',
          btn('Autoriser', alerts.battery, { kind: 'ghost small' }),
          'laisse Mes Stats travailler en arrière-plan, sinon Android peut retarder les notifications',
        )
      : null,
    on && !phone()
      ? row(
          'Démarrer avec Windows',
          toggle(
            a.startup,
            (v) =>
              alerts
                .startup(v)
                .catch((e) => toast(String((e && e.message) || e), 'bad'))
                .then(feedAlert),
            'Démarrer avec Windows',
          ),
          'sans fenêtre, juste l’icône près de l’horloge',
        )
      : null,
    on
      ? games.map((x) => {
          const st = salesState(G(x.universeId)),
            ready = !['non', 'muet'].includes(st);
          return row(
            x.name,
            ready
              ? toggle(!db.alert.mute[x.universeId], (v) => mute(x.universeId, v), `Achats de ${x.name}`)
              : btn('Voir', () => go('relier', { id: x.universeId }), { kind: 'ghost small' }),
            LINE[st],
          );
        })
      : null,
    h(
      'p',
      { class: 'note', style: 'margin-top:12px' },
      phone()
        ? 'Android affiche en permanence une petite notification discrète : c’est elle qui autorise Mes Stats à surveiller. Un achat arrive en moins de deux minutes.'
        : 'Fermer la fenêtre ne quitte plus Mes Stats : l’appli reste près de l’horloge, sans moteur d’affichage. Pour quitter : clic droit sur l’icône. Un achat arrive en moins de vingt secondes.',
    ),
    on
      ? h('div', { class: 'btns', style: 'margin-top:12px' }, btn('Envoyer un essai', tryOut, { kind: 'ghost small', icon: 'bell', size: 15 }))
      : null,
  );
}

// ---------- Les derniers achats d'un jeu ----------
const when = (t) => {
  const d = dayOf(t);
  return Date.now() - t < 12 * 36e5 ? ago(t) : `${d === today() ? 'aujourd’hui' : d === today() - 1 ? 'hier' : dayName(d)} à ${clock(t)}`;
};
function buyRow(x) {
  const mine = yours(x);
  return h(
    'li',
    { key: x.u },
    h('i', null, icon(x.k === 'pass' ? 'key' : 'cart', 16)),
    h('div', null, h('b', null, x.n), h('small', null, `${x.k === 'pass' ? 'Pass' : 'Produit'} · ${when(x.t)}`)),
    mine == null
      ? null
      : h(
          'div',
          { class: 'got' },
          h('b', null, `${x.r ? '≈ ' : '+'}${int(mine)} R$`),
          h('small', null, x.r ? `payé ≈ ${int(paid(x))} sur ${int(x.p)}` : `payé ${int(paid(x))}`),
        ),
  );
}
export function salesCard(g) {
  const st = salesState(g),
    list = g.buys || [],
    open = S.form.buys,
    missing = st === 'non' || st === 'muet',
    right = !alerts.can()
      ? null
      : db.alert.on
        ? tag('notifications activées', 'g', 'bell')
        : btn('Me prévenir', () => turnAlert(true), { kind: 'ghost small', icon: 'bell', size: 15 });
  return card(
    {
      key: 'buys',
      icon: 'cart',
      title: 'Derniers achats',
      help: 'achats',
      sub: 'Un par un, dès qu’un joueur achète',
      right: missing && !list.length ? null : right,
    },
    list.length
      ? [
          h('ul', { class: 'buys' }, list.slice(0, open ? 60 : 6).map(buyRow)),
          list.length > 6
            ? h(
                'div',
                { class: 'btns', style: 'margin-top:12px' },
                btn(
                  open ? 'Réduire' : `Voir les ${Math.min(60, list.length)} derniers`,
                  () => {
                    S.form.buys = !open;
                    redraw();
                  },
                  { kind: 'ghost small' },
                ),
              )
            : null,
        ]
      : missing
        ? empty(
            'bell',
            'Vois chaque achat, et sois prévenu',
            isLive(g) ? 'Il manque seulement un petit script dans ton jeu.' : 'Le script du jeu note chaque achat : son nom, son prix et l’heure.',
            h(
              'div',
              { class: 'btns' },
              btn('Relier mon jeu', () => go('relier'), { icon: 'link', kind: 'small' }),
            ),
          )
        : st === 'attente'
          ? skeleton(2)
          : st === 'droit'
            ? empty('key', 'Ta clé ne peut pas lire les achats', 'Il lui manque le droit « memory-store.sorted-map:read ».')
            : empty('cart', 'Aucun achat pour l’instant', 'Le prochain apparaîtra ici.'),
    missing && list.length
      ? h(
          'p',
          { class: 'note', style: 'margin-top:12px' },
          'Le script des achats ne donne plus de nouvelles : cette liste n’avance plus. ',
          btn('Voir pourquoi', () => go('relier'), { kind: 'ghost small' }),
        )
      : null,
  );
}

// ---------- « Relier mon jeu » ----------
export function salesLine(g, line, linked) {
  const st = salesState(g),
    x = (g.buys || [])[0],
    title = 'Les achats sont signalés',
    last = x ? `Dernier achat ${ago(x.t)} : ${x.n}.` : 'Aucun achat pour l’instant.';
  if (st === 'oui') return line('y', title, last);
  if (st === 'calme') return line('y', title, `Le script est en place. Personne ne joue en ce moment. ${last}`);
  if (st === 'muet')
    return line(
      'n',
      title,
      `Dernier signe de vie ${ago(g.sale.t)}, alors que des serveurs tournent. Le script des achats n’est sans doute plus dans la version publiée.`,
    );
  if (st === 'droit') return line('p', title, 'En attente du droit ci-dessus.');
  if (st === 'attente') return line('p', title, 'Vérification…');
  return linked
    ? line('n', title, 'Pas encore : c’est la seule chose qui manque. Le petit script à ajouter est juste en dessous.')
    : line('p', title, 'Compris dans le script de l’étape 1.');
}
// Le jeu a déjà le script principal, d'avant les achats : on n'ajoute que ce qui manque.
export const addonCard = () =>
  card(
    {
      key: 'addon',
      icon: 'bell',
      cls: 'lack',
      title: 'Ajoute les notifications d’achat',
      sub: 'Tout le reste est déjà en place : garde ton script, ajoute seulement celui-ci',
    },
    h(
      'div',
      { class: 'btns' },
      copyBtn('Copier le texte pour mon IA', ADDON_PROMPT),
      copyBtn('Copier le script seul', ADDON, { kind: 'ghost', icon: 'code' }),
    ),
    h(
      'p',
      { class: 'note', style: 'margin-top:12px' },
      'Il note chaque achat dans la mémoire de ton jeu chez Roblox : son nom, son prix et l’heure. Aucun pseudo, et rien ne change pour les joueurs. Une fois publié, redémarre les serveurs : ceux qui sont ouverts gardent l’ancien code.',
    ),
  );

// Une notification vient d'être touchée : on ouvre les ventes de ce jeu.
export async function openAsked() {
  const id = await alerts.asked().catch(() => '');
  if (id && me() && gameOf(id)) openGame(id, 'ventes');
}
