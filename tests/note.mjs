// La note de potentiel : les mêmes chiffres donnent la même note, un jeu qui va mal reste dans le rouge,
// et un chiffre qui s'améliore ne fait jamais baisser la note.
globalThis.window = globalThis;
globalThis.document = { documentElement: { dataset: {} } };
globalThis.matchMedia = () => ({ matches: false });
const DAY = 86400e3,
  T = 20820; // un jour quelconque
let now = (T + 1) * DAY + 9 * 3600e3;
globalThis.Date.now = () => now;
const { G, forget, changed } = await import('../ui/js/data/roblox.js');
const { noteOf, testOf, BLOCKS, bare, lacks } = await import('../ui/js/data/note.js');
const { adTable, rankShots, range } = await import('../ui/js/data/pubs.js');
const { overDays } = await import('../ui/js/data/bench.js');
let bad = 0;
const ok = (what, good, got) => {
  if (!good) bad++;
  console.log(`${good ? 'ok ' : 'NON'} ${what}${got === undefined ? '' : ` : ${typeof got === 'string' ? got : JSON.stringify(got)}`}`);
};

// Un jeu inventé à partir de journées { nw, dau, play, d1, gone, … } dont la dernière est le jour T.
let serial = 0;
function make(days, bm, more = {}) {
  const g = G('t' + ++serial),
    at = now - 60e3,
    from = T - days.length + 1,
    line = (get, f = 1) => ({
      at,
      r: [{ id: '', n: '', p: days.map((x, i) => [(from + i) * DAY, get(x) == null ? null : get(x) * f]).filter((q) => q[1] != null) }],
    }),
    mark = ([mid, top], f = 1) => ({
      t: at,
      genre: 'shooter',
      mid: days.map((_, i) => [from + i, mid * f]),
      top: days.map((_, i) => [from + i, top * f]),
    });
  g.ready = true;
  g.q = {
    dau: line((x) => x.dau ?? x.nw),
    nouv: {
      at,
      r: [
        { id: 'New', n: 'New', p: line((x) => x.nw).r[0].p },
        { id: 'Returning', n: 'Returning', p: line((x) => Math.max(0, (x.dau ?? x.nw) - x.nw)).r[0].p },
      ],
    },
    play: line((x) => x.play),
    d1: line((x) => x.d1, 0.01),
    d7: line((x) => x.d7, 0.01),
    cvr: line((x) => x.cvr, 0.01),
    arppu: line((x) => x.arppu),
    pay: line((x) => x.pay ?? 0),
    ptr: line((x) => x.ptr, 0.01),
    hImp: line((x) => x.seen),
    hPlay: line((x) => x.home),
    s60: line((x) => x.s60, 0.01),
    sCo1: line((x) => x.co),
    adUsd: line((x) => x.usd),
    ...more,
  };
  // Le compte des départs rapides par le script : une journée entière, sauf si l'accueil envoie déjà des joueurs.
  g.since = (from - 1) * DAY;
  days.forEach((x, i) => {
    if (x.gone != null)
      g.days[from + i] = {
        t0: g.since / 1000,
        t1: ((from + i + 1) * DAY) / 1000,
        n: x.dau ?? x.nw,
        nw: x.nw,
        b: (x.nw * x.gone) / 100,
        s: 1,
        sd: 1,
        pt: (x.dau ?? x.nw) * x.play * 60,
        h: [],
        hj: [1],
        pay: x.pay ?? 0,
      };
  });
  g.bm = { play: mark(bm.play), d1: mark(bm.d1, 0.01), s60: { ...mark(bm.s60, 0.01), low: true } };
  for (const k of ['d7', 'cvr', 'ptr']) if (bm[k]) g.bm[k] = mark(bm[k], 0.01);
  for (const k of ['arppu', 'sCo1']) if (bm[k]) g.bm[k] = mark(bm[k]);
  changed(g.id);
  return g;
}
const show = (n) =>
  `${n.p}/100, ${n.word}, « ${n.title} »${n.sure ? `, sûr à ${n.sure.pct} %` : ''} · ${BLOCKS.map((x) => (n.b[x.k] ? `${x.k} ${n.b[x.k].p}` : `${x.k} –`)).join(' ')}`;
const near = (what, n, want, verdict) => {
  ok(what, n.p != null && Math.abs(n.p - want) <= 2 && n.verdict === verdict, show(n));
  console.log(`      ${n.nw} nouveaux · ${bare(n.why)} → ${n.fix.map(bare).join(' : ')}`);
};

// ---------- Quatre situations courantes ----------
const flop = make(
  [
    { nw: 200, dau: 203, play: 4.7, d1: 1.75, gone: 21, usd: 10 },
    { nw: 550, dau: 555, play: 4.1, d1: 1.4, gone: 21, usd: 15 },
    { nw: 600, dau: 611, play: 3.9, gone: 21, usd: 15 },
  ],
  { play: [13.3, 30.7], d1: [6, 11.3], s60: [13, 5.5] },
);
near('rien ne prend, 3e jour de pub', noteOf(flop, T), 8, 'stop');
const t = testOf(flop);
ok('suivi du test', t && t.nw === 1350 && t.day === 3 && Math.abs(t.usd - 40) < 0.01, t && [t.day, t.nw, t.usd.toFixed(2)]);
const early = make(
  [
    { nw: 120, dau: 123, play: 6.9, d1: 5.8, gone: 14.6, usd: 5 },
    { nw: 250, dau: 259, play: 5.4, d1: 1.5, gone: 14.6, usd: 6 },
    { nw: 500, dau: 510, play: 5.9, gone: 14.6, usd: 9 },
  ],
  { play: [14.4, 36.7], d1: [7.7, 13.4], s60: [12.5, 5.5] },
);
near('le début passe, la suite non', noteOf(early, T), 16, 'stop');
const mixed = make(
  [
    { nw: 3000, dau: 3200, play: 5.9, d1: 3.5, s60: 9.2, home: 700, seen: 45000, ptr: 1.6, cvr: 0.1, arppu: 23, pay: 3 },
    { nw: 6500, dau: 6770, play: 6, s60: 9.1, home: 4800, seen: 300000, ptr: 1.62, cvr: 0.1, arppu: 26, pay: 7 },
  ],
  { play: [14.7, 36.7], d1: [7.6, 13.5], s60: [12.5, 5.5], ptr: [1.5, 4.2], cvr: [0.24, 1.1], arppu: [106, 395] },
);
near('l’accueil l’essaie, mais les joueurs partent', noteOf(mixed, T), 27, 'fix');
const first = make([{ nw: 250, play: 7.3, gone: 12.7, usd: 6 }], { play: [9.8, 19.6], d1: [6, 12], s60: [13.2, 5.7] });
near('premier jour de pub', noteOf(first, T), 39, 'tot');
ok('il dit ce qui manque', /rétention J1/.test(lacks(noteOf(first, T))), lacks(noteOf(first, T)));
ok('un flop est annoncé avec certitude', noteOf(flop, T).sure.pct >= 97, noteOf(flop, T).sure);

// Deux bons sujets et des retours un peu faibles : on continue en corrigeant. Le verdict ne doit pas changer pour deux retours de plus ou de moins.
const nearly = (d1) =>
  noteOf(
    make(
      [
        { nw: 600, dau: 640, play: 19, d1, d7: 0.8, gone: 6, usd: 10 },
        { nw: 600, dau: 640, play: 19, d1, d7: 0.8, gone: 6, usd: 10 },
        { nw: 600, dau: 640, play: 19, gone: 6, usd: 10 },
      ],
      { play: [12, 28], d1: [6, 12], d7: [1, 2.9], s60: [14, 6] },
    ),
    T,
  );
ok('retours un peu faibles : continuer en corrigeant', nearly(5.3).verdict === 'mix' && nearly(5.3).b.retours.p < 43, show(nearly(5.3)));
const three = [5, 5.3, 5.5].map((x) => nearly(x).verdict);
ok(
  'un peu plus ou un peu moins de chance : on garde les pubs dans tous les cas',
  three.every((x) => x === 'go' || x === 'mix'),
  three,
);

// Une semaine après, un ou deux retours ne prouvent rien : la J7 attend que le jeu du milieu en ait revu cinq.
const week = (nw) =>
  noteOf(
    make(
      Array.from({ length: 10 }, (_, i) => ({ nw: i < 9 ? nw : 400, dau: 420, play: 13, d1: 7, d7: i < 3 ? 0 : undefined, gone: 10 })),
      { play: [12, 28], d1: [6, 12], d7: [1, 2.9], s60: [14, 6] },
    ),
    T,
  );
ok('300 nouveaux il y a une semaine : la J7 ne compte pas', week(100).b.retours && !week(100).b.retours.j7, week(100).b.retours.p);
const ten = make(
  Array.from({ length: 12 }, (_, i) => ({
    nw: 200 + 90 * i,
    dau: 260 + 90 * i,
    play: 6 + (i % 4) * 3,
    d1: 3 + (i % 5) * 2,
    d7: i < 5 ? 0.5 + i / 4 : undefined,
    gone: 10,
    cvr: 0.4,
    arppu: 60,
    pay: 3,
  })),
  { play: [12, 28], d1: [6, 12], d7: [1, 2.9], s60: [14, 6], cvr: [0.31, 1.28], arppu: [104, 372] },
);
const same = (a, b) => a && b && Math.abs(a.v - b.v) < 1e-9;
ok(
  'sur 7 jours, la note reprend les chiffres affichés sur les cartes',
  same(noteOf(ten, T, 7).b.temps, overDays(ten, 'play', 7)) && same(noteOf(ten, T, 7).b.retours.j1, overDays(ten, 'd1', 7)),
);
ok('600 nouveaux : elle compte', !!week(200).b.retours.j7, week(200).b.retours.p);

// ---------- Trop peu de monde ----------
const few = noteOf(
  make(
    [
      { nw: 60, play: 14, gone: 5, d1: 9 },
      { nw: 70, play: 15, gone: 5 },
    ],
    { play: [12, 28], d1: [6, 12], s60: [14, 6] },
  ),
  T,
);
ok('130 joueurs : aucun verdict, même si tout est vert', few.verdict === 'tot' && !few.sure, `${few.p} · ${few.title} · ${lacks(few)}`);
const none = noteOf(make([{ nw: 3 }], { play: [12, 28], d1: [6, 12], s60: [14, 6] }), T);
ok('3 joueurs : pas de note du tout', none.p === null, lacks(none));

// ---------- Au hasard : bornes, couleur, textes, et jamais de baisse quand un chiffre s'améliore ----------
let seed = 11;
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
  pick = (a, b) => a + (b - a) * rand();
let n = 0,
  weird = 0,
  drops = 0,
  changes = 0;
const marks = { play: [12, 28], d1: [6, 12], d7: [1, 2.9], s60: [14, 6], ptr: [1.5, 3.8], cvr: [0.31, 1.28], arppu: [104, 372], sCo1: [0.09, 0.24] },
  draw = () => {
    const x = {
      nw: Math.round(pick(60, 3000)),
      play: pick(1, 40),
      d1: pick(0.2, 18),
      d7: pick(0, 5),
      gone: pick(2, 45),
      usd: rand() < 0.5 ? pick(1, 30) : 0,
    };
    if (rand() < 0.6)
      Object.assign(x, {
        home: Math.round(pick(20, 2000)),
        s60: pick(2, 40),
        seen: Math.round(pick(100, 60000)),
        ptr: pick(0.2, 6),
        co: pick(0, 0.5),
      });
    if (rand() < 0.7) Object.assign(x, { cvr: pick(0, 2), arppu: pick(5, 500), pay: Math.round(pick(0, 40)) });
    return x;
  },
  better = { play: 1.3, d1: 1.3, gone: 0.75, s60: 0.75, ptr: 1.3 };
for (let i = 0; i < 4000; i++) {
  const days = Array.from({ length: 1 + Math.floor(rand() * 9) }, draw),
    a = noteOf(make(days, marks), T),
    again = noteOf(make(days, marks), T);
  n++;
  if (a.p !== again.p || a.verdict !== again.verdict || bare(a.why || '') !== bare(again.why || '')) changes++;
  if (a.p != null) {
    const text = [a.why, a.title, a.word, ...a.fix, ...a.more.flatMap((m) => [m.text, ...m.fix])].join(' ');
    if (!(a.p >= 0 && a.p <= 99) || /undefined|NaN|null|Infinity/.test(text) || (text.match(/\*\*/g) || []).length % 2) {
      weird++;
      if (weird < 5) console.log('   étrange', a.p, text);
    }
    if (a.verdict === 'go' && a.p < 50) weird++;
    if (a.verdict === 'stop' && a.p >= 38) weird++;
    const k = Object.keys(better)[Math.floor(rand() * 5)],
      up = noteOf(
        make(
          days.map((x) => (x[k] == null ? x : { ...x, [k]: x[k] * better[k] })),
          marks,
        ),
        T,
      );
    if (up.p != null && up.p < a.p) {
      drops++;
      if (drops < 5) console.log('   baisse', k, a.p, '→', up.p);
    }
  }
  if (i % 500 === 499) forget();
}
ok(`${n} jeux au hasard : même note à chaque fois`, !changes, changes);
ok('aucun texte ni aucune note étrange', !weird, weird);
ok('un chiffre qui s’améliore ne fait jamais baisser la note', !drops, drops);

// ---------- Les pubs : les totaux tombent juste, et une miniature n'est « la meilleure » que si c'est sûr ----------
const g = make([{ nw: 500, play: 8, usd: 10 }], marks),
  p = (v) => [[T * DAY, v]],
  by = (c, a) => ({ CampaignId: c, AdId: a });
g.q.adVue = { at: now, r: [{ id: '', p: p(60000) }] };
g.q.adClic = { at: now, r: [{ id: '', p: p(1900) }] };
const lines = [
  ['c1', 'a1', 7, 40000, 1400],
  ['c1', 'a2', 2, 12000, 260],
  ['c2', 'a3', 1, 8000, 240],
];
['usd', 'imp', 'clk'].forEach((f, i) => {
  g.q[['adsU', 'adsV', 'adsC'][i]] = { at: now, r: lines.map((x) => ({ id: `${x[0]}/${x[1]}`, by: by(x[0], x[1]), p: p(x[2 + i]) })) };
});
g.ads = {
  at: now,
  status: 200,
  pics: { 77: { url: 'https://x', at: now } },
  list: [
    {
      id: 'c1',
      name: 'Lancement',
      status: 'ACTIVE',
      live: 'SERVING',
      why: [],
      from: 0,
      to: 0,
      images: ['77'],
      ads: [
        { id: 'a1', image: '77', status: 'ACTIVE' },
        { id: 'a2', image: '78', status: 'ACTIVE' },
      ],
    },
    {
      id: 'c2',
      name: 'Noël',
      status: 'PAUSED',
      live: 'NOT_SERVING',
      why: ['PAUSED'],
      from: 0,
      to: 0,
      images: ['77'],
      ads: [{ id: 'a3', image: '77', status: 'ACTIVE' }],
    },
  ],
};
const tab = adTable(g, T, T);
ok(
  'total des campagnes = total du jeu',
  tab.list.reduce((a, c) => a + c.usd, 0) === tab.total.usd && tab.list.reduce((a, c) => a + c.imp, 0) === tab.total.imp,
  [tab.total.usd, tab.total.imp],
);
ok(
  'la même image de deux campagnes est réunie',
  tab.shots.length === 2 && tab.shots[0].imp === 48000 && tab.shots[0].where.length === 2 && tab.shots[0].url === 'https://x',
  tab.shots.map((s) => [s.image, s.imp, s.ctr.toFixed(2)]),
);
ok('meilleure et moins bonne, à coup sûr', rankShots(tab.shots).get('77') === 'best' && rankShots(tab.shots).get('78') === 'worst', [
  ...rankShots(tab.shots),
]);
ok(
  'écart trop petit : seulement « en tête »',
  rankShots([
    { key: 'x', imp: 3000, clk: 96, ctr: 3.2 },
    { key: 'y', imp: 3000, clk: 90, ctr: 3 },
  ]).get('x') === 'lead',
);
ok(
  'peu montrée : on ne juge pas',
  rankShots([
    { key: 'x', imp: 300, clk: 30, ctr: 10 },
    { key: 'y', imp: 3000, clk: 90, ctr: 3 },
    { key: 'z', imp: 5000, clk: 140, ctr: 2.8 },
  ]).get('x') === 'few',
);
ok(
  'fourchette d’un taux de clic',
  Math.abs(range(32, 1000)[0] - 2.27) < 0.05 && Math.abs(range(32, 1000)[1] - 4.49) < 0.06,
  range(32, 1000).map((x) => x.toFixed(2)),
);
// Sans le droit de lire les campagnes : les chiffres restent, sans les noms.
g.ads = { at: 0, status: 403, list: [], pics: {} };
const blind = adTable(g, T, T);
ok(
  'sans le droit des campagnes, les chiffres restent',
  blind.list.length === 2 && blind.list[0].usd === 9 && blind.list[0].label === 'Campagne 1' && !blind.list[0].named,
  blind.list.map((c) => [c.label, c.usd]),
);
// Si Roblox refuse les deux découpages à la fois.
g.q.adsU = { err: 'HTTP 400', bad: true, try: now };
g.q.adcU = {
  at: now,
  r: [
    { id: 'c1', p: p(9) },
    { id: 'c2', p: p(1) },
  ],
};
g.q.adcV = {
  at: now,
  r: [
    { id: 'c1', p: p(52000) },
    { id: 'c2', p: p(8000) },
  ],
};
g.q.adcC = {
  at: now,
  r: [
    { id: 'c1', p: p(1660) },
    { id: 'c2', p: p(240) },
  ],
};
['adaU', 'adaV', 'adaC'].forEach((k, i) => {
  g.q[k] = { at: now, r: lines.map((x) => ({ id: x[1], p: p(x[2 + i]) })) };
});
g.ads = {
  at: now,
  status: 200,
  pics: {},
  list: [
    {
      id: 'c1',
      name: 'Lancement',
      status: 'ACTIVE',
      live: 'SERVING',
      why: [],
      images: [],
      ads: [
        { id: 'a1', image: '77', status: 'ACTIVE' },
        { id: 'a2', image: '78', status: 'ACTIVE' },
      ],
    },
  ],
};
const two = adTable(g, T, T);
ok(
  'découpages séparés : même résultat',
  two.list[0].usd === 9 && two.list[0].shots.length === 2 && two.list[0].shots[0].usd === 7,
  two.list.map((c) => [c.label, c.usd, c.shots.length]),
);

// Il est 9 h UTC : la journée en cours se compare à celle d'hier arrêtée à 9 h, et une semaine en cours à une semaine arrêtée à la même heure.
const clockGame = G('heure'),
  one = (list) => ({ at: now, r: [{ id: '', p: list }] });
clockGame.q = {
  adUsd: one([
    [(T - 6) * DAY, 24],
    [T * DAY, 276],
    [(T + 1) * DAY, 40],
  ]),
  adVue: one([
    [T * DAY, 27600],
    [(T + 1) * DAY, 4000],
  ]),
  adClic: one([
    [T * DAY, 276],
    [(T + 1) * DAY, 40],
  ]),
  adUsdH: one(Array.from({ length: 24 }, (_, i) => [T * DAY + i * 3600e3, i])),
};
ok('pubs : hier à la même heure', adTable(clockGame, T + 1, T + 1).before.usd === 36, adTable(clockGame, T + 1, T + 1).before.usd);
ok('pubs : la semaine d’avant à la même heure', adTable(clockGame, T - 5, T + 1).before.usd === 9, adTable(clockGame, T - 5, T + 1).before.usd);

console.log(bad ? `${bad} problème(s)` : 'La note et les pubs tombent juste.');
process.exit(bad ? 1 : 0);
