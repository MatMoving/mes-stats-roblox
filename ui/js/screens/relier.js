// Relier son jeu : le script, le texte pour son IA, et la vérification de chaque maillon.
import { h } from '../core/dom.js';
import { icon } from '../ui/icons.js';
import { card, btn, copyBtn } from '../ui/parts.js';
import { S, redraw, go, back } from '../core/nav.js';
import { gameOf } from '../core/store.js';
import { DAY, HOUR, dayName, full, ago, int, closeHour, dayOf } from '../core/format.js';
import { G, has, rows, need, publicInfo, refreshNow } from '../data/roblox.js';
import { pollLive, isLive } from '../data/live.js';
import { pollDays, covered } from '../data/day.js';
import { SCRIPT, PROMPT, UPDATE } from '../data/script.js';
import { REPO, KEYS_URL, openLink } from '../core/bridge.js';
import { probe } from '../data/probe.js';
import { pollSales, salesState } from '../data/achats.js';
import { addonCard, alertCard, salesLine } from './achats.js';

const PRECISE = 3; // à partir de cette version, le script compte chaque minute et compare avec hier à la même heure
// Le script principal est-il déjà dans ce jeu ? Il parle en ce moment, ou il a déjà compté des journées.
const linkedOf = (g) => isLive(g) || !!g.liveSeen || Object.keys(g.days).length > 0;
// Le texte à envoyer à un collègue : un seul script suffit pour tout le monde.
const invite = (name) =>
  `Pour voir les statistiques de « ${name} » en direct :

1. Installe Mes Stats (Windows ou Android) : https://github.com/${REPO}/releases/latest
2. Crée ta propre clé API Roblox : l'appli ouvre la bonne page, avec les droits de lecture déjà choisis. Garde ta clé pour toi : ne me l'envoie pas, et je ne t'envoie pas la mienne.
3. Le jeu apparaît tout seul dans la liste, si ton rôle dans le groupe donne accès aux statistiques du jeu. S'il n'y est pas, demande-moi de vérifier ton rôle.

Rien à installer dans le jeu : le script y est déjà, et il sert pour tout le monde.`;

export async function testLink(id) {
  const g = G(id);
  S.form.testing = true;
  redraw();
  g.live = null;
  g.auth = 0;
  await Promise.all([publicInfo([id]).catch(() => {}), pollLive(id), pollDays(id), pollSales(id)]);
  refreshNow(id, ['dau']);
  need(id, ['verM'], 0);
  S.form.testing = false;
  S.form.tested = Date.now();
  redraw();
}
async function lookInside(id) {
  S.form.probing = true;
  redraw();
  await probe(id);
  S.form.probing = false;
  redraw();
}
// Le script est-il dans la dernière version du jeu ? Se vérifie sans aucun joueur, si la clé a le droit de lancer le test.
function insideLine(g, line) {
  const t = g.probe,
    busy = S.form.probing,
    again = btn(busy ? 'Test en cours…' : t ? 'Refaire le test' : 'Tester sans joueur', () => lookInside(g.id), {
      kind: 'ghost small',
      disabled: busy,
      icon: 'refresh',
      size: 15,
    }),
    title = 'Le script est dans la dernière version du jeu';
  if (busy) return line('p', title, 'Roblox charge ton jeu à vide, sans joueur. Compte une vingtaine de secondes.', null);
  if (isLive(g)) return line('y', title, 'Il tourne en ce moment.');
  if (!t || t.state === 'erreur')
    return line(
      'p',
      title,
      t
        ? `Le test n’a pas abouti : ${t.why}`
        : 'Facultatif : Roblox charge ton jeu à vide et l’appli regarde si le script y est. Personne n’a besoin de jouer.',
      again,
    );
  if (t.state === 'droit')
    return line(
      'p',
      title,
      'Ce test demande un droit de plus sur ta clé : « universe.place.luau-execution-session:write », dans le système « luau-execution-sessions ». Il permet de lancer du code dans ton jeu : donne-le seulement si tu veux ce test, et ne partage jamais cette clé.',
      h(
        'div',
        { class: 'btns' },
        btn('Ouvrir mes clés', () => openLink(KEYS_URL), { kind: 'ghost small', icon: 'out', size: 15 }),
        again,
      ),
    );
  const v = t.version ? `version ${t.version}` : 'dernière version',
    old = Date.now() - t.at > 12 * HOUR;
  if (t.state === 'oui')
    return line(
      'y',
      title,
      `Trouvé dans la ${v} (${t.path}), vérifié ${ago(t.at)}.${t.copies > 1 ? ' Il y est deux fois : une seule copie compte, tu peux retirer l’autre.' : ''}`,
      old ? again : null,
    );
  return line(
    'n',
    title,
    t.state === 'eteint'
      ? `Il est dans la ${v}, mais désactivé : coche « Enabled » dans ses propriétés, puis publie.`
      : t.state === 'mal'
        ? `Il est dans la ${v}, mais au mauvais endroit (${t.path}) : il doit être un script serveur dans ServerScriptService.`
        : `La ${v} ne contient pas « MesStats ». Demande à ton IA de publier, pas seulement d’enregistrer.`,
    again,
  );
}
// Rien reçu : est-ce un problème, ou faut-il seulement attendre un nouveau serveur ?
function silence(g) {
  const n = g.info && g.info.playing,
    made = Date.parse((g.info && g.info.updated) || '') || 0,
    age = made ? Date.now() - made : Infinity,
    sure = g.probe && g.probe.state === 'oui',
    vers = rows(g, 'verM')
      .filter((r) => r.p.length && r.p[r.p.length - 1][1] > 0)
      .map((r) => r.n || r.id)
      .sort((a, b) => Number(b) - Number(a))[0],
    tip = ' Pour le voir tout de suite, ouvre un serveur privé de ton jeu : il démarre toujours avec la dernière version publiée.';
  if (!n) return ['p', `Personne ne joue en ce moment : le script démarrera avec le premier joueur.${tip}`];
  const who = `${int(n)} joueur${n > 1 ? 's' : ''} en ligne`;
  if (sure || age < 12 * HOUR)
    return [
      'p',
      `En attente d’un nouveau serveur. ${who}, mais sur un serveur ouvert avant ta mise à jour${vers ? ` (version ${vers})` : ''}${made ? `, publiée ${ago(made)}` : ''} : il garde l’ancien code jusqu’à sa fermeture.${tip}`,
    ];
  return [
    'n',
    `${who}, et rien reçu, alors que la dernière mise à jour du jeu date d’${age > 2 * DAY ? `il y a ${Math.floor(age / DAY)} jours` : 'hier'}. Le script n’est sans doute pas dans la version publiée.`,
  ];
}
export function links(g) {
  const l = g.live,
    st = l && l.state,
    seen = g.liveSeen,
    quiet = silence(g),
    days = Object.keys(g.days)
      .map(Number)
      .sort((a, b) => a - b),
    full1 = days.filter((d) => covered(g, d) && d < dayOf(Date.now()));
  const line = (state, title, text, more) =>
    h(
      'div',
      { class: state },
      icon(state === 'y' ? 'check' : state === 'n' ? 'x' : 'wait', 18),
      h('span', null, h('b', null, title), h('small', null, text), more || null),
    );
  const mem = st === 'droit' ? 'n' : st && st !== 'erreur' ? 'y' : 'p';
  return h(
    'div',
    { class: 'checks' },
    line(
      g.auth ? 'n' : has(g, 'dau') ? 'y' : 'p',
      'La clé lit les statistiques',
      g.auth
        ? 'Roblox la refuse : il lui manque le droit « universe.analytics:read » pour ce jeu.'
        : has(g, 'dau')
          ? 'Le droit « universe.analytics:read » est là.'
          : 'Vérification…',
      g.auth ? btn('Revoir la clé', () => go('key'), { kind: 'ghost small' }) : null,
    ),
    line(
      mem,
      'La clé lit le direct',
      mem === 'n'
        ? 'Il manque le droit « memory-store.sorted-map:read ». Sur Roblox, il est dans le système « memory-stores » : coche seulement celui avec « sorted-map ».'
        : mem === 'y'
          ? 'Le droit « memory-store.sorted-map:read » est là.'
          : 'Vérification…',
      mem === 'n' ? btn('Voir comment faire', () => go('key'), { kind: 'ghost small' }) : null,
    ),
    insideLine(g, line),
    isLive(g)
      ? line(
          'y',
          'Le script envoie le direct',
          `${int(l.list.length)} serveur${l.list.length > 1 ? 's' : ''}, ${int(l.players)} joueur${l.players > 1 ? 's' : ''}.${l.sv < PRECISE ? ' Le script marche ; une version plus précise existe, plus bas.' : ''}`,
        )
      : mem === 'n'
        ? line('p', 'Le script envoie le direct', 'En attente du droit ci-dessus.')
        : st === 'vide' || st === 'absent'
          ? line(quiet[0], 'Le script envoie le direct', quiet[1] + (seen ? ` Dernier signe de vie ${ago(seen)}.` : ''))
          : line(
              'p',
              'Le script envoie le direct',
              st === 'erreur' ? 'Roblox ne répond pas : nouvel essai dans quelques secondes.' : 'Vérification…',
            ),
    line(
      full1.length ? 'y' : 'p',
      'Les journées sont comptées',
      full1.length
        ? `${full1.length} journée${full1.length > 1 ? 's' : ''} complète${full1.length > 1 ? 's' : ''}, la dernière le ${dayName(full1[full1.length - 1])}`
        : g.since
          ? `Comptage commencé le ${full(g.since)} : cette journée est comptée à partir de là. Première journée complète le ${dayName(dayOf(g.since) + 1)}, calculée à ${closeHour(dayOf(g.since) + 1)}.`
          : 'Commence dès que le script tourne dans ton jeu.',
    ),
    salesLine(g, line, linkedOf(g)),
  );
}
export function relier() {
  const id = S.id,
    g = G(id),
    game = gameOf(id) || { name: 'ton jeu' },
    linked = linkedOf(g),
    lacks = ['non', 'muet'].includes(salesState(g));
  const step = (n, title, sub, ...b) =>
    card(
      {
        key: 's' + n,
        title: h('span', { style: 'display:flex;gap:10px;align-items:center' }, h('i', { class: 'stepn', style: 'font-style:normal' }, n), title),
        sub,
      },
      ...b,
    );
  const checks = [
      links(g),
      h(
        'div',
        { class: 'btns', style: 'margin-top:16px' },
        btn(S.form.testing ? 'Vérification…' : 'Vérifier maintenant', () => testLink(id), { icon: 'refresh', disabled: S.form.testing }),
        btn('Retour', back, { kind: 'ghost' }),
      ),
    ],
    when = S.form.tested ? `Vérifié ${ago(S.form.tested)}` : 'Chaque maillon, un par un',
    copies = h(
      'div',
      { class: 'btns' },
      copyBtn('Copier le texte pour mon IA', PROMPT, linked ? { kind: 'ghost' } : {}),
      copyBtn('Copier le script seul', SCRIPT, { kind: 'ghost', icon: 'code' }),
    );
  return [
    h(
      'div',
      { class: 'ph' },
      h(
        'div',
        null,
        h('h1', null, 'Relier mon jeu'),
        h(
          'p',
          null,
          linked
            ? `Ce qui est en place dans « ${game.name} », et ce qui manque.`
            : `Un petit script dans « ${game.name} » donne le vrai direct, le calcul de la journée à ${closeHour()} sans attendre Roblox, et une notification à chaque achat.`,
        ),
      ),
    ),
    isLive(g)
      ? h(
          'div',
          { class: 'banner ok', key: 'ok' },
          icon('check', 20),
          h(
            'div',
            null,
            h('b', null, lacks ? 'Ce jeu est relié : il ne manque que les achats' : 'Ce jeu est relié, tout est en place'),
            h('p', null, 'Même si c’est un collègue qui a mis le script : tous ceux qui ont accès aux statistiques de ce jeu voient le même direct.'),
          ),
        )
      : null,
    linked
      ? [
          card({ key: 'etat', icon: 'link', title: 'Ce qui est relié', sub: when }, ...checks),
          lacks ? addonCard() : alertCard(true),
          isLive(g) && g.live.sv < PRECISE
            ? card(
                {
                  key: 'maj',
                  icon: 'spark',
                  title: 'Une version plus précise du script',
                  sub: 'Facultatif : tout marche déjà. À donner à ton IA la prochaine fois que tu publies.',
                },
                h(
                  'p',
                  { class: 'note' },
                  'Elle envoie les comptes chaque minute au lieu de deux, compare avec hier à la même heure, prévoit mieux la rétention de fin de journée, et contient les notifications d’achat : avec elle, pas besoin du petit script.',
                ),
                h('div', { class: 'btns' }, copyBtn('Copier la mise à jour pour mon IA', UPDATE, { kind: 'ghost' })),
              )
            : null,
          card(
            {
              key: 's1',
              icon: 'code',
              title: 'Le script complet',
              sub: 'Le même pour tous tes jeux, notifications d’achat comprises. Pour un autre jeu, ou pour le remettre.',
            },
            copies,
          ),
        ]
      : [
          step(
            1,
            'Donne ce texte à ton IA',
            'Le même script pour tous tes jeux, à mettre une seule fois par jeu',
            copies,
            h(
              'p',
              { class: 'note', style: 'margin-top:12px' },
              'Il compte, dans la mémoire de ton jeu chez Roblox : les joueurs par serveur, les arrivées, la durée des sessions, les achats, et pour chaque joueur son premier et son dernier jour. Aucun pseudo, rien n’est envoyé ailleurs.',
            ),
          ),
          step(
            2,
            'Publie, puis redémarre les serveurs',
            'Les serveurs déjà ouverts gardent l’ancien code',
            h(
              'p',
              { class: 'note' },
              'Demande bien à ton IA que le script soit dans la version publiée, pas seulement dans sa copie de travail. C’est l’oubli le plus fréquent.',
            ),
          ),
          step(3, 'Vérifie que tout est relié', when, ...checks),
        ],
    card(
      { key: 'inv', icon: 'user', title: 'Inviter un collègue', sub: 'Pour qu’il voie les mêmes chiffres dans sa propre appli' },
      h(
        'p',
        { class: 'note' },
        'Il lui faut une clé API qu’il crée lui-même, et un rôle dans le groupe qui donne accès aux statistiques. Le script, lui, n’est à mettre qu’une fois.',
      ),
      h(
        'div',
        { class: 'btns' },
        copyBtn('Copier le message à lui envoyer', () => invite(game.name), { kind: 'ghost' }),
      ),
    ),
  ];
}
