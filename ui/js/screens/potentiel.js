// La note de potentiel : la carte en haut du Résumé, son détail dans la grande fenêtre, et la copie pour son IA.
import { h, s, num, part, still } from '../core/dom.js';
import { icon } from '../ui/icons.js';
import { btn, copyBtn, tag, gauge, rich, help, empty, skeleton } from '../ui/parts.js';
import { chart, C } from '../ui/chart.js';
import { slot } from '../ui/names.js';
import { S, redraw, openWin, openPage, closeWin } from '../core/nav.js';
import { cfg, setCfg, me, gameOf } from '../core/store.js';
import { DAY, today, dayOf, dayName, int, short, mins, secs, pct, robux, usd, nf } from '../core/format.js';
import { G, need, has } from '../data/roblox.js';
import { lastKnown } from '../data/day.js';
import { level, phrase } from '../data/bench.js';
import {
  BLOCKS,
  FIRST,
  SURE,
  VERDICT,
  noteOf,
  noteLine,
  testOf,
  lacks,
  ready,
  freshDay,
  stay,
  stayAt,
  devices,
  worstStep,
  bare,
} from '../data/note.js';
import { loadNiche, readNiche, wordsOf, setWords } from '../data/niche.js';

const jours = (v) => `${nf(v < 0.1 ? 3 : 2).format(v)} jour${v >= 2 ? 's' : ''}`,
  FMT = { temps: mins, retours: pct, debut: pct, clics: pct, argent: pct, amis: jours },
  WAIT = {
    temps: 'pas assez de joueurs',
    retours: 'arrive demain vers 18 h',
    debut: 'pas assez de nouveaux',
    clics: 'l’accueil le montre trop peu',
    argent: 'pas assez de joueurs',
    amis: 'pas assez venus de l’accueil',
  };

// ---------- L'anneau ----------
const R = 60,
  CX = 69,
  CY = 74,
  LONG = Math.PI * R,
  STOPS = [
    [0, 234, 74, 82],
    [12, 234, 74, 82],
    [28, 245, 147, 64],
    [46, 247, 208, 74],
    [54, 143, 231, 180],
    [76, 60, 189, 109],
    [90, 22, 138, 71],
    [100, 22, 138, 71],
  ];
const shade = (p) => {
  let i = 0;
  while (i < STOPS.length - 2 && p > STOPS[i + 1][0]) i++;
  const [a, b] = [STOPS[i], STOPS[i + 1]],
    t = Math.max(0, Math.min(1, (p - a[0]) / (b[0] - a[0] || 1)));
  return `rgb(${[1, 2, 3].map((k) => Math.round(a[k] + (b[k] - a[k]) * t)).join(',')})`;
};
const at = (p, r = R) => {
  const a = Math.PI * (1 - p / 100);
  return [CX + r * Math.cos(a), CY - r * Math.sin(a)].map((v) => v.toFixed(2)).join(',');
};
const arc = (a, b) => `M${at(a)}A${R},${R} 0 0 1 ${at(b)}`;
let serial = 0;
// Du rouge au vert foncé : l'anneau se remplit jusqu'à la note. Le petit trait du haut est le jeu du milieu.
function ring(p) {
  return part('ring', 'div', 'arc', { p }, (n, first) => {
    const id = 'anneau' + ++serial,
      hole = s('path', {
        d: arc(0, 100),
        fill: 'none',
        stroke: '#fff',
        'stroke-width': 11,
        'stroke-linecap': 'round',
        'stroke-dasharray': `${LONG} ${LONG * 2}`,
        class: 'rv',
      }),
      dot = s('g', { class: 'rd' }, s('circle', { cx: CX - R, cy: CY, r: 8.6 })),
      tint = s('g', { mask: `url(#${id})` });
    for (let i = 0; i < 100; i += 2)
      tint.append(s('path', { d: arc(i, Math.min(100, i + 2.6)), fill: 'none', stroke: shade(i + 1), 'stroke-width': 12 }));
    // les deux bouts ronds de l'anneau dépassent de l'arc : on les colore aussi
    tint.prepend(s('circle', { cx: CX - R, cy: CY, r: 6, fill: shade(0) }), s('circle', { cx: CX + R, cy: CY, r: 6, fill: shade(100) }));
    n.append(
      s(
        'svg',
        { viewBox: '0 0 138 84', 'aria-hidden': 'true' },
        s('defs', null, s('mask', { id, maskUnits: 'userSpaceOnUse', x: 0, y: 0, width: 138, height: 84 }, hole)),
        s('path', { d: arc(0, 100), fill: 'none', class: 'rt', 'stroke-width': 11, 'stroke-linecap': 'round' }),
        tint,
        s('path', { d: `M${at(50, R + 9)}L${at(50, R + 13)}`, class: 'rk', 'stroke-width': 2, 'stroke-linecap': 'round' }),
        dot,
      ),
    );
    const set = (v) => {
      hole.style.strokeDashoffset = LONG * (1 - Math.max(0.5, v) / 100);
      dot.style.transform = `rotate(${v * 1.8}deg)`;
    };
    set(still() ? first.p : 0);
    if (!still()) setTimeout(() => set(n._props.p), 120);
    return { update: (o) => set(o.p) };
  });
}
export const dial = (n) =>
  h(
    'div',
    { class: 'ring' },
    ring(n.p),
    h(
      'div',
      { class: 'rn' },
      num(n.p, (v) => String(Math.round(v || 0))),
      h('small', null, '/100'),
    ),
  );

// ---------- Morceaux communs ----------
const month = (d) => dayName(d).replace(/^\S+\s/, '');
const days = (n) => {
  const t = today();
  if (n.from === n.to) return n.to >= t ? 'aujourd’hui' : n.to === t - 1 ? 'hier' : `le ${dayName(n.to)}`;
  if (n.to >= t) return n.from === t - 1 ? 'hier et aujourd’hui' : `depuis le ${dayName(n.from)}`;
  return `du ${month(n.from) === month(n.to) ? dayName(n.from).split(/\s/)[0] : dayName(n.from)} au ${dayName(n.to)}`;
};
export const crowd = (n) => `${int(n.nw)} nouveau${n.nw > 1 ? 'x' : ''} joueur${n.nw > 1 ? 's' : ''}, ${days(n)}`;
const sureTag = (n) =>
  !n.sure ? tag('trop tôt', 'dash') : tag(`sûr à ${n.sure.pct} %`, n.sure.pct >= 90 ? 'g' : 'w', n.sure.pct >= 90 ? 'shield' : '');
// Le suivi du test de pub, en trois cases.
export function testStrip(g, more) {
  const t = testOf(g);
  if (!t) return null;
  const title = t.over
    ? t.on
      ? `Pubs depuis ${t.days} jours`
      : `Dernier test de pub : ${t.days} jour${t.days > 1 ? 's' : ''}, fini le ${dayName(t.to)}`
    : `Test de pub : jour ${t.day} sur 3`;
  return h(
    more ? 'button' : 'div',
    {
      class: 'test',
      key: 'test',
      type: more ? 'button' : null,
      onclick: more ? () => (closeWin(), openPage('pubs')) : null,
      'aria-label': more ? `${title}. Ouvrir l’écran Pubs` : null,
    },
    h(
      'div',
      { class: 't3' },
      [1, 2, 3].map((i) => h('i', { class: t.over || i < t.day ? 'done' : i === t.day ? 'now' : '' })),
    ),
    h('div', null, h('b', null, title), h('small', null, `${int(t.nw)} nouveaux joueurs · ${usd(t.usd)} dépensés`)),
    more ? icon('right', 18) : null,
  );
}
const bars = (g, n) =>
  h(
    'div',
    { class: 'bars' },
    BLOCKS.map((x) => {
      const b = n.b[x.k];
      return h(
        'div',
        { key: x.k, class: b ? `lv${level(b.p).id}` : 'no' },
        h('span', null, x.k === 'debut' ? 'Début' : x.name),
        b ? h('i', { class: 'tr' }, h('i', { style: `width:${Math.max(2.5, b.p)}%` })) : h('small', null, WAIT[x.k]),
        h('b', null, b ? String(b.p) : '–'),
      );
    }),
  );
const openNote = (g, n) => () => openWin('note', { day: n.days ? null : n.to, span: n.days || 0 });

// ---------- La carte du Résumé ----------
// Réduite : la note, le verdict et sa raison. Développée : les six sujets, quoi corriger en premier et le test de pub. Le choix est retenu.
const unfold = () =>
  h(
    'button',
    {
      class: 'unfold',
      type: 'button',
      'aria-expanded': String(!!cfg.pot),
      onclick: () => {
        setCfg('pot', !cfg.pot);
        redraw();
      },
    },
    cfg.pot ? 'Réduire' : 'Développer',
    icon('down', 16),
  );
export function noteCard(g, game, to, days7) {
  const r = ready(g);
  if (!r.ok && !g.auth)
    return h(
      'section',
      { class: 'card pot rise', key: 'note' },
      h(
        'header',
        null,
        h('span', { class: 'ci' }, icon('gauge', 17)),
        h('div', { class: 'ct' }, h('h3', null, 'Potentiel', help('note')), h('p', null, `Calcul de la note : ${r.done} chiffres sur ${r.total}`)),
      ),
      h('div', { class: 'meter' }, h('i', { style: `width:${Math.round((r.done / r.total) * 100)}%` })),
    );
  const n = noteOf(g, to, days7);
  if (n.p == null) {
    // Pas encore de note : on dit ce qui manque, et où on en est.
    const w = Math.min(100, (n.nw / FIRST) * 100);
    return h(
      'section',
      { class: 'card pot rise', key: 'note' },
      h(
        'header',
        null,
        h('span', { class: 'ci' }, icon('gauge', 17)),
        h('div', { class: 'ct' }, h('h3', null, 'Potentiel', help('note')), h('p', null, 'La note arrive dès qu’il y a assez de joueurs')),
      ),
      h('p', { class: 'why' }, lacks(n)),
      n.nw < FIRST ? h('div', { class: 'meter' }, h('i', { style: `width:${Math.max(2, w)}%` })) : null,
      testStrip(g, true),
    );
  }
  const early = n.verdict === 'tot',
    open = cfg.pot,
    head = h(
      'header',
      null,
      h('span', { class: 'ci' }, icon('gauge', 17)),
      h('div', { class: 'ct' }, h('h3', null, 'Potentiel', help('note')), h('p', null, crowd(n))),
      h('div', { class: 'cr' }, unfold()),
    ),
    top = h(
      'button',
      { class: 'pt', type: 'button', 'aria-label': `Note de potentiel : ${n.p} sur 100. Voir le détail`, onclick: openNote(g, n) },
      dial(n),
      h(
        'div',
        null,
        h('div', { class: 'words' }, h('span', { class: `tag lvt lv${n.lv.id}` }, n.word), open ? sureTag(n) : null),
        h('h4', null, n.title),
      ),
    ),
    why = h('p', { class: 'why' }, early ? `${lacks(n)} ` : null, rich(n.why));
  if (!open) return h('section', { class: `card pot mini rise lv${n.lv.id}`, key: 'note' }, head, top, why);
  return h(
    'section',
    { class: `card pot rise lv${n.lv.id}`, key: 'note' },
    head,
    h(
      'div',
      { class: 'pg' },
      h(
        'div',
        { class: 'pa' },
        top,
        why,
        n.more.length ? h('p', { class: 'also' }, icon(n.more[0].icon, 15), h('span', null, rich(n.more[0].text))) : null,
      ),
      h('div', { class: 'pb' }, bars(g, n), h('p', { class: 'mid' }, 'Le trait : le jeu du milieu, parmi ceux de ton genre.')),
      h(
        'div',
        { class: 'fix' },
        icon('tool', 18),
        h('div', null, h('small', null, 'À faire en premier'), h('b', null, n.fix[0]), h('p', null, n.fix[1])),
      ),
      testStrip(g, true),
    ),
    h(
      'div',
      { class: 'btns' },
      btn('Le détail', openNote(g, n), { icon: 'gauge' }),
      copyBtn('Copier pour mon IA', () => forAI(g, game, n), { kind: 'ghost' }),
    ),
  );
}
// La pastille des cartes de l'accueil.
export function notePill(g) {
  if (!ready(g).ok) return null;
  const n = noteOf(g, freshDay(g));
  return n.p == null
    ? null
    : h('span', { class: `npill lv${n.lv.id}`, title: `Potentiel : ${n.word}. ${n.title}.` }, h('b', null, String(n.p)), h('small', null, n.word));
}

// ---------- Le texte à donner à son IA ----------
export function forAI(g, game, n) {
  const line = (k, name, v, r) => `- ${name} : ${v}${r ? ` ; jeu du milieu ${k(r.mid)}, 10 % meilleurs ${k(r.top)} (place ${r.p} sur 100)` : ''}`,
    b = n.b,
    st = stay(g),
    step = worstStep(g),
    dev = devices(g).filter((x) => x.part >= 5),
    f = (g.fn && g.fn.names) || [],
    out = [
      `Voici le potentiel de mon jeu Roblox « ${game.name} », calculé avec ses vrais chiffres (${crowd(n)}).`,
      '',
      `Note : ${n.p} sur 100 (${n.word}). Verdict : ${n.title}.`,
    ];
  if (b.temps) out.push(line(mins, 'Temps de jeu par joueur et par jour', mins(b.temps.v), b.temps));
  if (b.retours) out.push(line(pct, 'Nouveaux qui reviennent le lendemain (J1)', pct(b.retours.j1.v), b.retours.j1));
  if (b.retours && b.retours.j7) out.push(line(pct, 'Nouveaux qui reviennent après 7 jours (J7)', pct(b.retours.j7.v), b.retours.j7));
  if (b.debut) out.push(line(pct, 'Nouveaux partis avant 1 minute (le moins possible)', pct(b.debut.v), b.debut));
  if (b.clics) out.push(line(pct, 'Clics depuis l’accueil de Roblox', pct(b.clics.v), b.clics));
  if (b.argent) out.push(line(pct, 'Joueurs qui achètent', pct(b.argent.v), b.argent));
  if (b.argent && b.argent.arppu) out.push(line(robux, 'Robux par acheteur', robux(b.argent.arppu.v), b.argent.arppu));
  if (b.amis) out.push(line(jours, 'Jours joués avec des amis', jours(b.amis.v), b.amis));
  if (st) {
    const list = [30, 60, 120, 180, 300, 600].map((t) => [t, stayAt(st, t)]).filter((x) => x[1] != null);
    out.push(
      '',
      `Nouveaux encore en jeu après : ${list.map(([t, v]) => `${secs(t)} ${pct(v)}`).join(' · ')}${st.half ? `. La moitié est partie après ${secs(st.half)}` : ''}.`,
    );
  }
  if (f.length) {
    const x = f.find((q) => /ONBOARDING/i.test(q.value)) || f[0],
      d = ((g.fn.data || {})[`${x.value}|7`] || {}).steps || [];
    if (d.length > 1 && d[0].v)
      out.push('', `Funnel « ${x.name} », 7 derniers jours : ${d.map((q) => `${q.name} ${pct((q.v / d[0].v) * 100)}`).join(' → ')}.`);
    if (step) out.push(`Plus grosse perte : ${pct(step.loss)} s’arrêtent avant « ${step.name} ».`);
  }
  if (dev.length > 1)
    out.push('', `Temps de jeu par appareil : ${dev.map((x) => `${x.name} ${mins(x.v)} (${Math.round(x.part)} % des joueurs)`).join(' · ')}.`);
  out.push(
    '',
    `Ce que l’appli conseille en premier : ${bare(n.fix[0])}. ${bare(n.fix[1])}`,
    '',
    'Lis le code du jeu et propose trois corrections, de la plus rapide à la plus longue, en disant quel chiffre chacune doit faire bouger. Ne change rien avant mon accord.',
  );
  return out.join('\n');
}

// ---------- Le détail, dans la grande fenêtre ----------
// Ce que la fenêtre demande en plus : la niche, et la première partie des autres jeux pour les comparer.
export function feedNote(id) {
  loadNiche(id);
  for (const x of me()
    .games.filter((q) => q.universeId !== id)
    .slice(0, 4))
    if (G(x.universeId).ready) need(x.universeId, ['first'], 5);
}
const row = (x, b, sub, fmt = FMT[x.k]) =>
  h(
    'div',
    { class: `nb lv${level(b.p).id}`, key: x.k + (sub || '') },
    h(
      'div',
      { class: 'nh' },
      h('div', null, h('b', null, sub || x.name, sub ? null : h('em', null, `${x.w} points`)), sub ? null : h('small', null, x.what)),
      h('strong', null, fmt(b.v)),
      h('span', { class: `tag lvt lv${level(b.p).id}` }, `${b.p}`),
    ),
    gauge(b, fmt),
    h('p', { class: 'note' }, phrase(b)),
  );
const SRC = { accueil: 'joueurs venus de l’accueil', script: 'compté par ton script', roblox: 'donné par Roblox, 7 derniers jours' };
function sixBlocks(n) {
  return h(
    'div',
    { class: 'nbs' },
    BLOCKS.map((x) => {
      const b = n.b[x.k];
      if (!b)
        return h(
          'div',
          { class: 'nb no', key: x.k },
          h(
            'div',
            { class: 'nh' },
            h('div', null, h('b', null, x.name, h('em', null, `${x.w} points`)), h('small', null, x.what)),
            h('span', { class: 'tag dash' }, 'pas compté'),
          ),
          h('p', { class: 'note' }, `${WAIT[x.k].charAt(0).toUpperCase()}${WAIT[x.k].slice(1)}. Ses points vont aux autres sujets.`),
        );
      if (x.k === 'retours')
        return h(
          'div',
          { class: 'nb2', key: x.k },
          row(x, { ...b.j1, p: b.j7 ? b.j1.p : b.p }),
          b.j7 ? row(x, b.j7, 'Retours après 7 jours') : null,
          b.j7 ? h('p', { class: 'note' }, `Ensemble : ${b.p}. La J1 compte pour 70 %, la J7 pour 30 %.`) : null,
        );
      if (x.k === 'argent')
        return h(
          'div',
          { class: 'nb2', key: x.k },
          row(x, b.cvr),
          b.arppu ? row(x, b.arppu, 'Robux par acheteur', robux) : null,
          b.arppu ? h('p', { class: 'note' }, `Ensemble : ${b.p}, la moyenne des deux.`) : null,
        );
      return h('div', { class: 'nb2', key: x.k }, row(x, b), b.src ? h('p', { class: 'note' }, `Mesure : ${SRC[b.src]}.`) : null);
    }),
  );
}
// La note de chaque jour. Le trait vertical : la dernière mise à jour du jeu.
function daily(g) {
  const l = noteLine(g, 21);
  if (l.length < 2) return empty('curve', 'La courbe arrive au deuxième jour', 'Elle montrera si une mise à jour de ton jeu fait monter la note.');
  const made = Date.parse((g.info && g.info.updated) || '') || 0,
    d = made ? dayOf(made) : 0;
  return chart({
    h: 210,
    max: 100,
    fmt: (v) => `${Math.round(v)} sur 100`,
    axis: (v) => String(Math.round(v)),
    series: [
      { id: 'note', name: 'Potentiel', color: C.blue, area: true, p: l.map((x) => [x.d * DAY, x.p]), dots: (p) => `var(--l${level(p[1]).id})` },
      { id: 'mid', name: 'jeu du milieu', tag: '50', color: 'var(--l4)', guide: true, p: l.map((x) => [x.d * DAY, 50]) },
    ],
    flags: d > l[0].d && d <= l[l.length - 1].d ? [{ x: d * DAY, text: 'dernière mise à jour du jeu' }] : [],
    foot: (x) => {
      const q = l.find((y) => y.d * DAY === x);
      return q ? { text: `${int(q.nw)} nouveaux joueurs comptés` } : null;
    },
  });
}
// « Encore en jeu » : ce jeu face à tes autres jeux.
function survivors(g, game) {
  const mine = stay(g),
    others = me()
      .games.filter((x) => x.universeId !== g.id)
      .map((x) => ({ x, s: stay(G(x.universeId)) }))
      .filter((q) => q.s && q.s.n >= 50)
      .slice(0, 4);
  if (!mine)
    return has(g, 'first') ? empty('info', 'Pas encore de nouveaux joueurs', 'Roblox publie cette courbe le lendemain.') : skeleton(1, 'tall');
  const till = 900,
    five = stayAt(mine, 300),
    line = (q, name, color, main) => ({ id: name, name, color, area: main, p: q.p.filter((p) => p[0] <= till).map(([t, v]) => [t * 1000, v]) });
  return [
    h(
      'div',
      { class: 'figs top' },
      h('div', { class: 'fig' }, h('small', null, 'Partis avant 5 minutes'), h('b', null, five == null ? '—' : pct(100 - five))),
      h('div', { class: 'fig' }, h('small', null, 'Encore là après 5 minutes'), h('b', null, pct(five))),
      h('div', { class: 'fig' }, h('small', null, 'La moitié est partie après'), h('b', null, mine.half ? secs(mine.half) : 'plus tard')),
    ),
    chart({
      h: 230,
      hub: others.length > 0,
      x: 'span',
      max: 100,
      dom: [0, till * 1000],
      fmt: pct,
      axis: (v) => `${Math.round(v)} %`,
      tipX: (x) => `Après ${secs(x / 1000)} de jeu`,
      series: [
        line(mine, game.name, C.aqua, true),
        ...others.map((q, i) => line(q.s, q.x.name, [C.orange, C.violet, C.yellow, C.magenta][i] || slot(i))),
      ],
    }),
    h('p', { class: 'note' }, 'Nouveaux joueurs encore présents, 7 derniers jours publiés par Roblox.'),
  ];
}
function niche(g) {
  const f = S.form,
    words = wordsOf(g.id),
    n = g.niche && g.niche.words === words ? g.niche : null,
    r = readNiche(n),
    save = () => {
      setWords(g.id, f.niche ?? words);
      f.edit = false;
      delete f.niche;
      loadNiche(g.id, true);
      redraw();
    };
  return [
    h(
      'div',
      { class: 'field' },
      h('input', {
        type: 'text',
        maxlength: 40,
        'aria-label': 'Mots de la niche',
        placeholder: 'Deux ou trois mots, comme « prop hunt »',
        autocomplete: 'off',
        spellcheck: 'false',
        enterkeyhint: 'search',
        value: f.niche ?? words,
        oninput: (e) => {
          f.niche = e.target.value;
        },
        onkeydown: (e) => {
          if (e.key === 'Enter') save();
        },
      }),
      btn('Chercher', save, { kind: 'ghost', icon: 'search' }),
    ),
    r
      ? [
          h('p', { class: 'why' }, tag(r.tag, r.kind), ' ', h('b', null, r.line), `. ${r.share}`),
          h(
            'div',
            { class: 'near' },
            n.top.map((x) =>
              h(
                'div',
                { key: x.id },
                h('span', null, x.name),
                h('b', null, short(x.n)),
                h('i', { style: `--w:${Math.max(1.5, (x.n / n.top[0].n) * 100)}%` }),
              ),
            ),
          ),
          h(
            'p',
            { class: 'note' },
            'Les premiers résultats de la recherche de Roblox. La niche ne change pas la note : un mauvais jeu dans une bonne niche reste un mauvais jeu.',
          ),
        ]
      : n && n.try && Date.now() - n.try > 15e3
        ? h('p', { class: 'note' }, 'Roblox n’a rien trouvé avec ces mots. Essaie en anglais, ou avec un seul mot.')
        : h('div', { class: 'skel', style: 'height:64px;margin-top:12px' }),
  ];
}
const part2 = (title, sub, ...body) =>
  h('div', { class: 'sub', key: title }, h('h4', null, title), sub ? h('p', { class: 'note' }, sub) : null, ...body);
export function noteDetail(g, w) {
  const game = gameOf(g.id) || { name: '' },
    n = noteOf(g, w.span ? (lastKnown(g, 'dau') ?? today() - 1) : (w.day ?? freshDay(g)), w.span || 0);
  if (n.p == null) return { cls: '', body: [h('p', { class: 'why' }, lacks(n)), part2('Ta niche', '', ...[niche(g)].flat())] };
  const v = VERDICT[n.verdict];
  return {
    cls: ` lv${n.lv.id}`,
    sub: crowd(n),
    body: [
      h(
        'div',
        { class: 'ntop' },
        dial(n),
        h('div', null, h('span', { class: `tag lvt lv${n.lv.id}` }, n.word), h('h3', null, icon(v.icon, 20), n.title)),
        h('p', { class: 'why' }, n.verdict === 'tot' ? `${lacks(n)} ` : null, rich(n.why)),
      ),
      h(
        'div',
        { class: 'fixes' },
        [{ k: 'un', text: '', fix: n.fix, icon: 'tool' }, ...n.more.filter((m) => m.fix[0] !== n.fix[0])].map((m, i) =>
          h(
            'div',
            { class: 'fix', key: m.k },
            icon(m.icon, 18),
            h('div', null, h('small', null, i ? rich(m.text) : 'À faire en premier'), h('b', null, m.fix[0]), h('p', null, m.fix[1])),
          ),
        ),
      ),
      testStrip(g, S.page !== 'pubs' && S.view === 'jeu' ? true : false),
      h(
        'p',
        { class: 'note' },
        n.sure
          ? `Sûr à ${n.sure.pct} % : dans ${n.sure.pct} cas sur 100, la décision serait la même avec un peu plus ou un peu moins de chance. ${
              n.sure.pct < 75
                ? 'Ton jeu est à la limite entre deux verdicts : regarde encore demain avant de choisir.'
                : n.nw >= SURE
                  ? 'Au-delà de 1 000 nouveaux joueurs, le hasard ne compte presque plus.'
                  : `Entre 200 et 1 000 nouveaux joueurs, c’est une première idée : la note peut bouger de ${n.sure.more} points.`
            }`
          : n.nw < FIRST
            ? 'Moins de 200 nouveaux joueurs : le hasard compte encore trop pour décider.'
            : 'Pas encore de verdict : sans la rétention J1, on ne sait pas si les joueurs reviennent.',
      ),
      part2('Les six sujets', 'Chaque place va de 0 à 99 : 50 est le jeu du milieu de ton genre, 90 le début des 10 % meilleurs.', sixBlocks(n)),
      part2('La note, jour après jour', 'Pour voir si une mise à jour de ton jeu l’a fait monter.', daily(g)),
      part2('Encore en jeu', 'Combien de nouveaux restent, minute après minute.', survivors(g, game)),
      part2('Ta niche', 'Les jeux qui ressemblent au tien, et leurs joueurs en ce moment.', niche(g)),
      h(
        'div',
        { class: 'btns' },
        copyBtn('Copier pour mon IA', () => forAI(g, game, n)),
        S.page === 'funnels' || S.view !== 'jeu'
          ? null
          : btn('Voir les funnels', () => (closeWin(), openPage('funnels')), { kind: 'ghost', icon: 'funnels' }),
      ),
    ],
  };
}
