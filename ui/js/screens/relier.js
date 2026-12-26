// Relier son jeu : le script, le texte pour son IA, et la vérification de chaque maillon.
import { h } from '../core/dom.js';
import { icon } from '../ui/icons.js';
import { card, btn, copyBtn } from '../ui/parts.js';
import { S, redraw, go, back } from '../core/nav.js';
import { gameOf } from '../core/store.js';
import { dayName, full, ago, int, closeHour, dayOf } from '../core/format.js';
import { G, has, publicInfo, refreshNow } from '../data/roblox.js';
import { pollLive, isLive } from '../data/live.js';
import { pollDays, covered } from '../data/day.js';
import { SCRIPT, PROMPT } from '../data/script.js';

export async function testLink(id) {
  const g = G(id);
  S.form.testing = true;
  redraw();
  g.live = null;
  g.auth = 0;
  await Promise.all([publicInfo([id]).catch(() => {}), pollLive(id), pollDays(id)]);
  refreshNow(id, ['dau']);
  S.form.testing = false;
  S.form.tested = Date.now();
  redraw();
}
export function links(g) {
  const l = g.live,
    st = l && l.state,
    seen = g.liveSeen,
    playing = g.info && g.info.playing,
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
      g.auth ? 'Roblox la refuse : vérifie le système « universe-analytics » avec « read ».' : has(g, 'dau') ? 'Roblox répond.' : 'Vérification…',
      g.auth ? btn('Revoir la clé', () => go('key'), { kind: 'ghost small' }) : null,
    ),
    line(
      mem,
      'La clé lit le direct',
      mem === 'n'
        ? 'Il manque le système « memory-stores » avec l’opération de lecture. Ouvre ta clé sur Roblox, ajoute-le, enregistre.'
        : mem === 'y'
          ? 'Le droit « memory-stores » est bien là.'
          : 'Vérification…',
      mem === 'n' ? btn('Voir comment faire', () => go('key'), { kind: 'ghost small' }) : null,
    ),
    line(
      isLive(g) ? 'y' : st === 'vide' && !playing ? 'p' : mem === 'n' ? 'p' : st ? 'n' : 'p',
      'Le script envoie le direct',
      isLive(g)
        ? `${int(l.list.length)} serveur${l.list.length > 1 ? 's' : ''}, ${int(l.players)} joueur${l.players > 1 ? 's' : ''}.${l.counts ? '' : ' C’est l’ancienne version du script : remplace-la pour la session médiane et le calcul du soir.'}`
        : st === 'vide' && !playing
          ? `Aucun joueur en ce moment : impossible de vérifier.${seen ? ` Dernier signe de vie ${ago(seen)}.` : ''}`
          : mem === 'n'
            ? 'En attente du droit ci-dessus.'
            : st
              ? `Rien reçu${playing ? `, alors que Roblox compte ${int(playing)} joueur${playing > 1 ? 's' : ''}` : ''}. Le script n’est pas dans la version publiée, ou les serveurs ouverts datent d’avant la publication.`
              : 'Vérification…',
    ),
    line(
      full1.length ? 'y' : 'p',
      'Les journées sont comptées',
      full1.length
        ? `${full1.length} journée${full1.length > 1 ? 's' : ''} complète${full1.length > 1 ? 's' : ''}, la dernière le ${dayName(full1[full1.length - 1])}`
        : g.since
          ? `Comptage commencé le ${full(g.since)}. Première journée complète le ${dayName(dayOf(g.since) + 1)}, calculée à ${closeHour(dayOf(g.since) + 1)}.`
          : 'Commence dès que le script tourne dans ton jeu.',
    ),
  );
}
export function relier() {
  const id = S.id,
    g = G(id),
    game = gameOf(id) || { name: 'ton jeu' };
  const step = (n, title, sub, ...b) =>
    card(
      {
        key: 's' + n,
        title: h('span', { style: 'display:flex;gap:10px;align-items:center' }, h('i', { class: 'stepn', style: 'font-style:normal' }, n), title),
        sub,
      },
      ...b,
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
          `Un petit script dans « ${game.name} » donne le vrai direct, la session médiane et le calcul de la journée à ${closeHour()}, sans attendre Roblox.`,
        ),
      ),
    ),
    step(
      1,
      'Donne ce texte à ton IA',
      'Il contient le script et les consignes pour l’installer',
      h(
        'div',
        { class: 'btns' },
        copyBtn('Copier le texte pour mon IA', PROMPT),
        copyBtn('Copier le script seul', SCRIPT, { kind: 'ghost', icon: 'code' }),
      ),
      h(
        'p',
        { class: 'note', style: 'margin-top:12px' },
        'Il compte, dans la mémoire de ton jeu chez Roblox : les joueurs par serveur, les arrivées, la durée des sessions, et pour chaque joueur son premier et son dernier jour. Aucun pseudo, rien n’est envoyé ailleurs.',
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
    step(
      3,
      'Vérifie que tout est relié',
      S.form.tested ? `Vérifié ${ago(S.form.tested)}` : 'Chaque maillon, un par un',
      links(g),
      h(
        'div',
        { class: 'btns', style: 'margin-top:16px' },
        btn(S.form.testing ? 'Vérification…' : 'Vérifier maintenant', () => testLink(id), { icon: 'refresh', disabled: S.form.testing }),
        btn('Retour', back, { kind: 'ghost' }),
      ),
    ),
  ];
}
