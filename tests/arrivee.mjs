// Le jour où le script arrive dans le jeu, il n'en compte que la suite. Ses chiffres restent affichés le lendemain, jusqu'à ceux de Roblox.
globalThis.window = globalThis;
globalThis.document = { documentElement: { dataset: {} } };
globalThis.matchMedia = () => ({ matches: false });
const DAY = 86400e3,
  HOUR = 3600e3,
  T = 21000, // le lendemain de l'arrivée du script
  A = T - 1; // le jour de l'arrivée
let clock = T * DAY + 12.7 * HOUR;
globalThis.Date.now = () => clock;
const { G } = await import('../ui/js/data/roblox.js');
const { span, curve, kpiDay, live, report, returned, lastKnown, through } = await import('../ui/js/data/day.js');

let bad = 0;
const ok = (name, cond, info) => {
  if (!cond) bad++;
  console.log(`${cond ? 'ok ' : 'NON'} ${name}`, info === undefined ? '' : JSON.stringify(info));
};
const near = (a, b, e = 1e-6) => a != null && b != null && Math.abs(a - b) < e;
const line = (id, p) => ({ id, name: id, p });
const at = (d, v) => [d * DAY, v];
const flat = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const set = (g, k, r) => {
  g.q[k] = { at: clock, r };
};
// Un jeu lancé deux jours avant l'arrivée du script. `from` : l'heure UTC de cette arrivée. `old` : anciens joueurs revenus la veille.
let made = 0;
function game(from, old = 10) {
  const g = G('arrivee' + ++made),
    seen = 24 - from,
    n = 25 * seen;
  g.q = {};
  set(g, 'dau', [line('', [at(A - 2, 200), at(A - 1, 500)])]);
  set(g, 'nouv', [line('New', [at(A - 2, 200), at(A - 1, 500 - old)]), line('Returning', [at(A - 2, 0), at(A - 1, old)])]);
  set(g, 'ses', [line('', [at(A - 2, 240), at(A - 1, 600)])]);
  set(g, 'play', [line('', [at(A - 2, 5), at(A - 1, 6)])]);
  set(g, 'ccuH', [
    line(
      '',
      flat(72, (h) => [(A - 1) * DAY + h * HOUR, 10]),
    ),
  ]); // autant de monde à chaque heure
  set(g, 'robH', [
    line(
      '',
      flat(72, (h) => [(A - 1) * DAY + h * HOUR, 10]),
    ),
  ]); // 10 Robux par heure
  g.since = A * DAY + from * HOUR;
  const hours = (v) => flat(24, (h) => v * Math.max(0, Math.min(1, h + 1 - from)));
  const day = (o) => ({ v: 3, t0: g.since / 1000, t1: clock / 1000, r30: 0, h: [0, 0, 0, 0, 0, n], b: 40, pay: 5, ...o });
  g.days = {
    [A]: day({
      n,
      nw: n * 0.95,
      s: n,
      sd: n * 240,
      pt: n * 420,
      r: flat(14, () => 0),
      hn: hours(25),
      hj: hours(30),
      hp: hours(25 * 420),
      hw: hours(20),
    }),
    [T]: day({ n: 300, nw: 270, s: 280, sd: 280 * 200, pt: 300 * 400, r: [24, ...flat(13, () => 0)], hn: flat(24, (h) => (h < 12 ? 25 : 0)) }),
  };
  return g;
}

// 1 h 26 UTC, 2 h 26 en France : presque toute la journée a été vue.
const from = 1 + 26 / 60,
  w = (24 - from) / 24,
  n = 25 * (24 - from);
let g = game(from),
  x = kpiDay(g, 'play', A);
ok('le temps de jeu calculé reste affiché le lendemain', x.src === 'appli' && near(x.v, 7) && x.part, [x.v, x.src, x.part]);
for (const k of ['dau', 'nw', 'ses', 'len', 'med', 'cvr', 'bounce', 'pay', 'arppu', 'arpu'])
  ok(`et aussi « ${k} »`, kpiDay(g, k, A).v != null && kpiDay(g, k, A).src === 'appli', kpiDay(g, k, A).v);
ok('un total est celui qui a été compté', near(kpiDay(g, 'dau', A).v, n), kpiDay(g, 'dau', A).v);
ok('sans comparaison avec la veille, qui était entière', kpiDay(g, 'dau', A).prev === null && kpiDay(g, 'play', A).prev === 6);
ok('Robux par acheteur : seulement les Robux gagnés depuis', near(kpiDay(g, 'arppu', A).v, ((24 - from) * 10) / 5), kpiDay(g, 'arppu', A).v);
let r = report(g, A);
ok('le bilan est calculé, et dit qu’il est partiel', r.step === 2 && r.app && r.part && !r.off, [r.step, r.part]);
ok('le lendemain est une journée entière', !report(g, T).part);
ok('dans un total sur plusieurs jours, il est complété', near(span(g, 'dau', A, A).v, n / w), span(g, 'dau', A, A).v);
ok('sur la courbe aussi', near(curve(g, 'ses', 3, false).at(-1)[1], n / w ? (sumOf(g.days[A].hj) || 0) / w : 0), curve(g, 'ses', 3, false).at(-1)[1]);
function sumOf(a) {
  return a.reduce((p, q) => p + q, 0);
}
ok(
  'la courbe de la journée commence à l’arrivée du script',
  through(g, 'dau', A)[0][0] === A * DAY + HOUR,
  (through(g, 'dau', A)[0][0] - A * DAY) / HOUR,
);

// La rétention J1 en direct : les joueurs vus la veille et revenus aujourd'hui.
x = live(g, 'd1');
ok('J1 en direct : un ordre de grandeur, 24 revenus', near(x.v, (24 / (n * 0.95)) * 100) && x.about && x.rough && x.back === 24, [
  x.v,
  x.about,
  x.rough,
]);
let c = returned(g, A, 1);
ok('même taux dans le tableau, avec le nombre qui va avec', c.state === 'cours' && near(c.v, x.v) && c.n === Math.round(24 / w), c);
x = kpiDay(g, 'd1', A);
ok('les nouveaux de la veille du script : lui ne les connaît pas', x.v == null && x.blind === 'avant', [x.v, x.blind]);
g = game(from, 200);
x = live(g, 'd1');
ok('trop d’anciens joueurs pris pour des nouveaux : pas de chiffre', x.v == null && x.blind === 'mele', [x.v, x.blind]);

// Roblox publie : ses chiffres remplacent ceux du script.
g = game(from);
clock = T * DAY + 17.2 * HOUR;
for (const [k, v] of [
  ['dau', 590],
  ['ses', 700],
  ['play', 7.2],
])
  g.q[k].r = [line('', [...g.q[k].r[0].p, at(A, v)])];
g.q.nouv.r = [line('New', [...g.q.nouv.r[0].p, at(A, 540)]), line('Returning', [...g.q.nouv.r[1].p, at(A, 50)])];
x = kpiDay(g, 'play', A);
ok('dès que Roblox publie, son chiffre remplace le calcul', x.src === 'roblox' && x.v === 7.2 && !x.part && near(x.app, 7), [x.v, x.src, x.app]);
ok('le bilan est confirmé', report(g, A).step === 3);
ok('ce que Roblox ne donne pas reste celui du script', kpiDay(g, 'med', A).src === 'appli' && kpiDay(g, 'med', A).v != null);
clock = T * DAY + 12.7 * HOUR;

// Script arrivé tard le soir : la journée reste affichée telle quelle, mais ne pèse pas dans les moyennes.
g = game(21);
x = kpiDay(g, 'dau', A);
ok('arrivé à 21 h UTC : ce qui a été compté reste affiché', near(x.v, 75) && x.part, x.v);
ok('mais pas dans un total de plusieurs jours', span(g, 'dau', A - 2, A).n === 2 && lastKnown(g, 'dau') === A - 1, [
  span(g, 'dau', A - 2, A).n,
  lastKnown(g, 'dau') - A,
]);
ok(
  'ni sur la courbe',
  curve(g, 'dau', 3, false).every((p) => p[0] < A * DAY),
);

console.log(bad ? `${bad} ÉCARTS` : 'TOUT EST BON');
process.exit(bad ? 1 : 0);
