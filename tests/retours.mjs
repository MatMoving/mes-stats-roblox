// Le tableau des retours : une case par journée d'arrivée et par jour passé, en part des nouveaux et en nombre de joueurs.
// Les chiffres de Roblox d'abord, puis ceux du script ; aujourd'hui « en calcul » ; la moyenne sans les journées en cours.
globalThis.window = globalThis;
globalThis.document = { documentElement: { dataset: {} } };
globalThis.matchMedia = () => ({ matches: false });
const DAY = 86400e3,
  T = 21000, // aujourd'hui
  now = T * DAY + 14 * 3600e3;
globalThis.Date.now = () => now;
const { G } = await import('../ui/js/data/roblox.js');
const { returned, returns } = await import('../ui/js/data/day.js');

let bad = 0;
const ok = (name, cond, info) => {
  if (!cond) bad++;
  console.log(`${cond ? 'ok ' : 'NON'} ${name}`, info === undefined ? '' : JSON.stringify(info));
};
const near = (a, b) => a != null && b != null && Math.abs(a - b) < 1e-9;
const line = (id, p) => ({ id, name: id, p });
const at = (d, v) => [d * DAY, v];
const set = (g, k, r) => {
  g.q[k] = { at: now, r };
};
const day = (d, r, more) => ({
  v: 3,
  t0: ((T - 3) * DAY) / 1000,
  t1: now / 1000,
  n: 300,
  nw: 100,
  r: [...r, ...new Array(14 - r.length).fill(0)],
  r30: 0,
  h: [],
  ...more,
});

// Un jeu suivi par Roblox jusqu'à avant-hier, par le script depuis trois jours.
const g = G('retours');
g.q = {};
set(g, 'nouv', [line('New', [at(T - 5, 1000), at(T - 4, 500), at(T - 3, 400), at(T - 2, 200)]), line('Returning', [at(T - 5, 10)])]);
set(g, 'dau', [line('', [at(T - 5, 1010), at(T - 4, 510), at(T - 3, 410), at(T - 2, 210)])]);
set(g, 'd1', [line('', [at(T - 5, 0.05), at(T - 4, 0.04), at(T - 3, 0.03)])]);
set(g, 'coh', [
  line('1', [at(T - 5, 0.05), at(T - 4, 0.04), at(T - 3, 0.03)]),
  line('2', [at(T - 5, 0.02), at(T - 4, 0.01)]),
  line('3', [at(T - 5, 0.012)]),
]);
g.since = (T - 3) * DAY;
g.days = {
  [T - 3]: day(T - 3, []),
  [T - 2]: day(T - 2, [12]),
  [T - 1]: day(T - 1, [9, 5], { nw: 150 }), // 9 revenus parmi les 200 d'avant-hier, 5 parmi les 400 d'il y a trois jours
  [T]: day(T, [4, 3, 2], { nw: 60 }),
};

let c = returned(g, T - 4, 1);
ok('chiffre de Roblox : 4 % de 500 nouveaux = 20 joueurs', c.state === 'fini' && near(c.v, 4) && c.n === 20, c);
c = returned(g, T - 2, 1);
ok('pas encore publié : le script a compté 9 retours sur 200', c.state === 'fini' && near(c.v, 4.5) && c.n === 9, c);
c = returned(g, T - 1, 1);
ok('hier, revus aujourd’hui : en calcul, 4 sur 150', c.state === 'cours' && near(c.v, (4 / 150) * 100) && c.n === 4, c);
c = returned(g, T - 3, 3);
ok('trois jours plus tard, c’est aujourd’hui : en calcul', c.state === 'cours' && c.n === 2 && near(c.v, 0.5), c);
ok('demain : pas encore passé', returned(g, T - 1, 2).state === 'futur');
ok('avant le script et sans Roblox : pas mesuré', returned(g, T - 5, 4).state === 'vide', returned(g, T - 5, 4));

const R = returns(g, 8, 7);
ok(
  'une ligne par journée connue, de la plus ancienne (en haut) à la plus récente (en bas)',
  R.list.map((x) => T - x.d).join() === '5,4,3,2,1',
  R.list.map((x) => x.n),
);
ok('total des nouveaux', R.total === 150 + 200 + 400 + 500 + 1000, R.total);
const back = 50 + 20 + 12 + 9,
  size = 1000 + 500 + 400 + 200;
ok(
  'moyenne J1 : pesée par les nouveaux, sans la journée en cours',
  near(R.mean[0].v, (back / size) * 100) && R.mean[0].n === back && R.mean[0].of === size,
  R.mean[0],
);
ok('moyenne J1 : de la première journée finie à la dernière', R.mean[0].from === T - 5 && R.mean[0].to === T - 2, [
  T - R.mean[0].from,
  T - R.mean[0].to,
]);
ok('J3 : une seule journée finie de plus que l’en cours', R.mean[2].of === 1000 && near(R.mean[2].v, 1.2), R.mean[2]);
ok('J7 : aucune journée finie, pas de moyenne', R.mean[6] === null);

// Script installé aujourd'hui : il ne peut pas savoir qui était nouveau hier.
const late = G('installé-tard');
late.q = {};
set(late, 'nouv', [line('New', [at(T - 1, 640)])]);
set(late, 'dau', [line('', [at(T - 1, 900)])]);
late.since = T * DAY + 2 * 3600e3;
late.days = { [T]: day(T, []) };
ok('script installé aujourd’hui : le retour d’hier attend Roblox', returned(late, T - 1, 1).state === 'attend', returned(late, T - 1, 1));
late.days[T].r[0] = 16; // le jeu sait reconnaître ses anciens joueurs (firstVisit)
c = returned(late, T - 1, 1);
ok('sauf si le jeu reconnaît ses anciens joueurs : 16 sur 640', c.state === 'cours' && c.n === 16 && near(c.v, 2.5), c);

// Le tableau garde un nombre fixe de journées : le lendemain, la plus ancienne s'en va et la nouvelle arrive en bas.
const shown = returns(g, 5, 7).list.map((x) => x.d);
globalThis.Date.now = () => now + DAY;
const next = returns(g, 5, 7).list.map((x) => x.d);
ok('le lendemain, la plus ancienne laisse sa place', next.join() === [...shown.slice(1), T].join(), [
  shown.map((d) => d - T),
  next.map((d) => d - T),
]);

console.log(bad ? `${bad} ÉCARTS` : 'TOUT EST BON');
process.exit(bad ? 1 : 0);
