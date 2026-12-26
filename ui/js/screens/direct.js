// Maintenant : ce qui se passe dans le jeu à cet instant.
import { h } from '../core/dom.js';
import { icon } from '../ui/icons.js';
import { card, tile, tag, btn, hbars, empty } from '../ui/parts.js';
import { chart, spark, C } from '../ui/chart.js';
import { S, redraw, go } from '../core/nav.js';
import { DAY, HOUR, MIN, today, int, signed, secs, robux, nf, clockS } from '../core/format.js';
import { pts, rows, has } from '../data/roblox.js';
import { median, playersNow, isLive, FEW } from '../data/live.js';
import { dayVsDay, waitOr } from './resume.js';

const recent = (list, min) => list.filter((p) => p[0] > Date.now() - min * MIN);
// Session médiane : celle du script (30 dernières minutes), sinon celle de Roblox lissée sur la même durée.
export function liveMedian(g) {
  const l = g.live;
  if (isLive(g) && l.counts) return { v: l.med, n: l.nFin, few: l.nFin < FEW, src: 'jeu' };
  const p = recent(pts(g, 'medM'), 40)
    .map((x) => x[1])
    .filter((v) => v > 0);
  return { v: median(p), n: 0, few: p.length < 5, src: 'roblox' };
}
const WHY = {
  vide: (n) => [
    'Le script de ton jeu n’envoie rien',
    n
      ? `Roblox compte pourtant ${int(n)} joueur${n > 1 ? 's' : ''} en jeu. Le script n’est sans doute pas dans la version publiée, ou les serveurs ouverts datent d’avant.`
      : 'C’est normal s’il n’y a aucun joueur : le direct reprendra avec le premier.',
  ],
  absent: () => [
    'Le direct n’est pas encore branché',
    'Il manque le script MesStats dans ton jeu. En attendant, les chiffres viennent de Roblox, avec quelques minutes de retard.',
  ],
  droit: () => ['Ta clé ne peut pas lire le direct', 'Ajoute à ta clé API le système « memory-stores » avec l’opération de lecture.'],
  erreur: () => ['Roblox ne répond pas', 'Nouvel essai automatique dans quelques secondes.'],
};
export function liveState(g) {
  const s = g.live && g.live.state;
  if (!s || s === 'ok') return null;
  const n = g.info && g.info.playing,
    [t, p] = WHY[s](n),
    calm = s === 'vide' && !n;
  return h(
    'div',
    { class: 'banner ' + (calm ? '' : 'w'), key: 'why' },
    icon(calm ? 'moon' : 'link', 20),
    h(
      'div',
      null,
      h('b', null, t),
      h('p', null, p),
      calm || s === 'erreur'
        ? null
        : h(
            'div',
            { class: 'btns' },
            btn('Vérifier la liaison', () => go('relier'), { kind: 'small', icon: 'link' }),
          ),
    ),
  );
}
function serverTable(g) {
  const script = isLive(g),
    list = script ? g.live.list : g.servers || [],
    sort = S.form.sort || 'players',
    dir = sort === 'fps' ? 1 : -1;
  if (!list.length) return empty('server', 'Aucun serveur ouvert', 'La liste se remplira avec le premier joueur.');
  const name = new Map(
      [...list]
        .map((s) => s.id)
        .sort()
        .map((id, i) => [id, i + 1]),
    ),
    sorted = [...list].sort((a, b) => ((a[sort] || 0) - (b[sort] || 0)) * dir),
    all = S.form.all ? sorted : sorted.slice(0, 8);
  const head = (k, t) =>
    h(
      'th',
      null,
      h(
        'button',
        {
          type: 'button',
          class: sort === k ? 'on' : '',
          onclick: () => {
            S.form.sort = k;
            redraw();
          },
        },
        t,
        sort === k ? (dir > 0 ? ' ↑' : ' ↓') : '',
      ),
    );
  const since = (s) =>
    s.up < HOUR / 1000
      ? `${Math.max(1, Math.round(s.up / 60))} min`
      : `${Math.floor(s.up / 3600)} h ${String(Math.floor((s.up % 3600) / 60)).padStart(2, '0')}`;
  return [
    h(
      'div',
      { class: 'tablewrap', style: 'max-height:none' },
      h(
        'table',
        null,
        h(
          'thead',
          null,
          h(
            'tr',
            null,
            h('th', null, 'Serveur'),
            head('players', 'Joueurs'),
            script ? head('ver', 'Version') : null,
            script ? head('up', 'Ouvert depuis') : null,
            head('fps', 'FPS'),
            script ? head('mem', 'Mémoire') : head('ping', 'Ping'),
          ),
        ),
        h(
          'tbody',
          null,
          all.map((s) =>
            h(
              'tr',
              { key: s.id },
              h('td', null, `n° ${name.get(s.id)}`),
              h('td', null, `${s.players} / ${s.max}`),
              script ? h('td', null, s.ver ? `v${s.ver}` : '—') : null,
              script ? h('td', null, since(s)) : null,
              h('td', null, s.fps ? nf(1).format(s.fps) : '—'),
              h('td', null, script ? (s.mem ? `${int(s.mem)} Mo` : '—') : s.ping ? `${int(s.ping)} ms` : '—'),
            ),
          ),
        ),
      ),
    ),
    sorted.length > 8
      ? h(
          'div',
          { class: 'btns', style: 'margin-top:12px' },
          btn(
            S.form.all ? 'Réduire' : `Voir les ${sorted.length} serveurs`,
            () => {
              S.form.all = !S.form.all;
              redraw();
            },
            { kind: 'ghost small' },
          ),
        )
      : null,
  ];
}
function versions(g) {
  let list;
  if (isLive(g) && g.live.list.some((s) => s.ver)) {
    const m = new Map();
    for (const s of g.live.list) {
      const x = m.get(s.ver) || { v: 0, n: 0 };
      x.v += s.players;
      x.n++;
      m.set(s.ver, x);
    }
    list = [...m].map(([ver, x]) => ({ ver, v: x.v, n: x.n }));
  } else
    list = rows(g, 'verM')
      .map((r) => {
        const p = recent(r.p, 12);
        return { ver: r.n || r.id, v: p.length ? p[p.length - 1][1] : 0 };
      })
      .filter((x) => x.v > 0);
  if (!list.length) return null;
  list.sort((a, b) => Number(b.ver) - Number(a.ver));
  return hbars(
    list.slice(0, 6).map((x, i) => ({
      id: String(x.ver),
      name: `Version ${x.ver}${i === 0 ? ' · la plus récente' : ''}`,
      v: x.v,
      color: i === 0 ? C.aqua : C.ghost,
      right: x.n ? `${x.n} serv.` : '',
    })),
    (v) => `${int(v)} joueur${v > 1 ? 's' : ''}`,
  );
}

// Arrivées et départs minute par minute ; tant qu'on n'a pas assez de relevés, les arrivées heure par heure comptées par le script.
function flowCard(g, lh, live) {
  const t0 = today() * DAY,
    hours = (d) => ((g.days[d] || {}).hj || []).map((v, i) => [t0 + i * HOUR, v]).filter((p) => d < today() || p[0] <= Date.now());
  if (lh.length > 8) {
    const slots = Math.max(30, Math.min(180, Math.round((lh[lh.length - 1].t - lh[0].t) / MIN) + 1));
    return card(
      {
        key: 'flux',
        icon: 'swap',
        title: 'Arrivées et départs, par minute',
        help: 'flux',
        sub: 'Vers le haut ceux qui entrent, vers le bas ceux qui partent',
      },
      chart({
        type: 'mirror',
        x: 'minute',
        h: 200,
        slots,
        whole: 2,
        fmt: int,
        series: [
          { id: 'j', name: 'Arrivées', color: C.aqua, p: lh.map((x) => [x.t, x.j]) },
          { id: 'd', name: 'Départs', color: C.orange, down: true, p: lh.map((x) => [x.t, x.d]) },
        ],
      }),
    );
  }
  const now = hours(today()),
    old = hours(today() - 1);
  return card(
    {
      key: 'flux',
      icon: 'swap',
      title: 'Arrivées, heure par heure',
      help: 'ses',
      sub: 'Parties lancées aujourd’hui et hier, comptées par le script',
    },
    now.length || old.length
      ? chart({
          h: 200,
          x: 'hour',
          dom: [t0, t0 + 23 * HOUR],
          whole: true,
          fmt: int,
          vs: ['now', 'old', 'par rapport à hier'],
          series: [
            { id: 'now', name: 'Aujourd’hui', color: C.aqua, p: now },
            { id: 'old', name: 'Hier', color: C.ghost, ghost: true, p: old },
          ],
        })
      : empty(
          'swap',
          live ? 'Ça se remplit' : 'Il faut le script',
          live ? 'Les premières arrivées comptées apparaîtront ici.' : 'Roblox ne donne pas les arrivées et les départs en direct.',
        ),
  );
}

export function direct(g) {
  const live = isLive(g),
    l = g.live,
    now = playersNow(g),
    med = liveMedian(g),
    t0 = today() * DAY,
    hour = Math.floor(Date.now() / HOUR) * HOUR;
  const before = pts(g, 'ccuH').find((p) => p[0] === hour - DAY),
    lh = g.lh.map((x) => ({ t: x[0] * MIN, p: x[1], s: x[2], j: x[3], d: x[4], f: x[5], m: x[6] })).filter((x) => x.t > Date.now() - 3 * HOUR);
  const line = lh.length > 5 ? lh.map((x) => [x.t, x.p]) : recent(pts(g, 'ccuM'), 180).map((p) => [p[0], p[1]]);
  const fps = live
      ? l.fps
      : (() => {
          const p = recent(pts(g, 'fpsM'), 15);
          return p.length ? p[p.length - 1][1] : null;
        })(),
    crash = pts(g, 'crashM')
      .filter((p) => p[0] > Date.now() - 62 * MIN)
      .reduce((a, p) => a + p[1], 0);
  const rob = pts(g, 'robH')
      .filter((p) => p[0] >= t0)
      .reduce((a, p) => a + p[1], 0),
    robOld = pts(g, 'robH')
      .filter((p) => p[0] >= t0 - DAY && p[0] <= hour - DAY)
      .reduce((a, p) => a + p[1], 0),
    servers = live ? l.list.length : g.servers ? g.servers.length : null;
  const medLine =
    lh.filter((x) => x.m >= 0).length > 5
      ? lh.filter((x) => x.m >= 0).map((x) => [x.t, x.m])
      : recent(pts(g, 'medM'), 180)
          .filter((p) => p[1] > 0)
          .map((p) => [p[0], p[1]]);
  return [
    h(
      'div',
      { class: 'ph' },
      h(
        'div',
        null,
        h(
          'span',
          { class: 'eyebrow' },
          h('i', { class: 'dot' + (live ? '' : ' warn') }),
          live ? `En direct · relevé à ${clockS(l.t)}` : 'Chiffres de Roblox · quelques minutes de retard',
        ),
        h('h1', null, 'Maintenant'),
        h('p', null, 'Ce qui se passe dans ton jeu à cet instant.'),
      ),
    ),
    liveState(g),
    h(
      'div',
      { class: 'cols w', key: 'h' },
      tile({
        key: 'hero',
        cls: 'hero',
        name: 'Joueurs en jeu',
        icon: 'joueurs',
        color: C.blue,
        help: 'ccu',
        live,
        v: now.v,
        fmt: int,
        tag: now.v != null && now.v < 5 ? tag('peu de données', 'dash') : null,
        note: [
          before ? h('span', null, `hier à cette heure : ${int(before[1])}`) : null,
          live && g.info ? h('span', null, `compteur public de Roblox : ${int(g.info.playing)}`) : null,
        ],
        spark: line.length > 2 ? spark(line, C.blue, 92) : null,
      }),
      h(
        'div',
        { class: 'grid', style: 'grid-template-columns:repeat(2,minmax(0,1fr))' },
        tile({
          name: 'Serveurs',
          icon: 'server',
          color: C.aqua,
          help: 'serveurs',
          live,
          v: servers,
          fmt: int,
          note: servers && now.v != null ? `${nf(1).format(now.v / servers)} joueurs par serveur` : '',
          spark:
            lh.length > 5
              ? spark(
                  lh.map((x) => [x.t, x.s]),
                  C.aqua,
                )
              : null,
        }),
        tile({
          name: 'Session médiane',
          icon: 'clock',
          color: C.violet,
          help: med.src === 'jeu' ? 'medlive' : 'medroblox',
          live: live && med.src === 'jeu',
          v: med.v,
          fmt: secs,
          tag: med.v != null && med.few ? tag('peu de données', 'dash') : null,
          note: med.src === 'jeu' ? (med.n ? `${int(med.n)} sessions finies en 30 min` : 'aucune session finie depuis 30 min') : 'donnée par Roblox',
          spark: medLine.length > 5 ? spark(medLine, C.violet) : null,
        }),
      ),
    ),
    h(
      'div',
      { class: 'grid', key: 'g2' },
      tile({
        name: 'Arrivées − départs',
        icon: 'swap',
        color: C.green,
        help: 'flux',
        live,
        v: live ? l.joins - l.leaves : null,
        fmt: signed,
        note: live ? `+${int(l.joins)} arrivées, −${int(l.leaves)} départs par minute` : 'il faut le script',
      }),
      tile({
        name: 'Images par seconde',
        icon: 'gauge',
        color: C.green,
        help: 'fps',
        live: live && fps != null,
        v: fps,
        fmt: (v) => (v == null ? '—' : nf(1).format(v)),
        tag: fps == null ? null : fps >= 57 ? tag('fluide', 'g', 'check') : fps >= 45 ? tag('ça ralentit', 'w') : tag('ça rame', 'b', 'alert'),
        note: 'par serveur, valeur du milieu',
      }),
      tile({
        name: 'Serveurs plantés',
        icon: 'bug',
        color: C.red,
        help: 'crash',
        v: has(g, 'crashM') ? crash : null,
        fmt: int,
        tag: has(g, 'crashM') ? (crash ? tag('à regarder', 'b', 'alert') : tag('aucun', 'g', 'check')) : null,
        note: 'dans la dernière heure',
      }),
      tile({
        name: 'Robux du jour',
        icon: 'ventes',
        color: C.yellow,
        help: 'robjour',
        v: has(g, 'robH') ? rob : null,
        fmt: robux,
        note: has(g, 'robH') ? `hier à cette heure : ${robux(robOld)}` : '',
      }),
    ),
    card(
      { key: 'pvs', icon: 'activity', title: 'Joueurs, aujourd’hui et hier', sub: 'Le plus grand nombre de joueurs à chaque heure' },
      waitOr(
        g,
        'ccuH',
        pts(g, 'ccuH').length ? dayVsDay(g, 'ccuH', { color: C.blue, fmt: int }) : null,
        'Personne n’est venu ces deux derniers jours',
      ),
    ),
    h(
      'div',
      { class: 'cols', key: 'c1' },
      flowCard(g, lh, live),
      card(
        {
          key: 'med',
          icon: 'clock',
          title: 'Session médiane, minute par minute',
          help: med.src === 'jeu' ? 'medlive' : 'medroblox',
          sub: 'Une session sur deux dure plus longtemps que ça',
        },
        medLine.length > 3
          ? chart({
              x: 'minute',
              h: 200,
              live,
              unit: 60,
              fmt: secs,
              axis: (v) => `${nf(1).format(v / 60)} min`,
              series: [{ id: 'm', name: 'Session médiane', color: C.violet, p: medLine }],
            })
          : waitOr(g, 'medM', null, 'Pas assez de sessions'),
      ),
    ),
    h(
      'div',
      { class: 'cols', key: 'c2' },
      card(
        { key: 'ver', icon: 'layers', title: 'Versions en ligne', sub: 'Après une mise à jour, les anciens serveurs gardent l’ancien code' },
        versions(g) || empty('layers', 'Aucune version en ligne'),
      ),
      card({ key: 'srv', icon: 'server', title: 'Serveurs', sub: 'Touche une colonne pour trier' }, serverTable(g)),
    ),
  ];
}
