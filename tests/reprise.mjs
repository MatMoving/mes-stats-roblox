// Quand on rouvre l'application, les courbes doivent montrer ce qui s'est vraiment passé, sans fausse chute ni ligne tracée par-dessus l'absence.
import { simuler } from './simuler.mjs';
const MIN = 60e3,
  DAY = 86400e3;
let now = 20812 * DAY + 15 * 3600e3;
globalThis.Date.now = () => now;
globalThis.window = globalThis;
globalThis.document = { documentElement: { dataset: {} } };
globalThis.matchMedia = () => ({ matches: false });
const { G } = await import('../ui/js/data/roblox.js');
const live = await import('../ui/js/data/live.js');
let bad = 0;
const ok = (what, good, got) => {
  if (!good) bad++;
  console.log(`${good ? 'ok ' : 'NON'} ${what}${got === undefined ? '' : ` : ${JSON.stringify(got)}`}`);
};
const m0 = Math.floor(now / MIN),
  crowd = (m) => Math.round(10 - (8 * Math.max(0, m - (m0 - 170))) / 170); // de 10 joueurs à 2, doucement, en presque 3 heures

// 1. L'application a tourné 20 minutes, puis a été fermée 2 h 30 ; elle vient d'être rouverte.
const g = G('a');
g.lh = [];
for (let m = m0 - 175; m < m0 - 155; m++) g.lh.push([m, crowd(m), 1, 0, 0, 60, 300, 12]);
g.info = { playing: 10 };
g.infoAt = now - 150 * MIN;
ok('le vieux chiffre n’est pas montré comme actuel', live.playersNow(g).v === null);
g.q.ccuM = { at: now, r: [{ id: '', p: Array.from({ length: 172 }, (_, i) => [(m0 - 180 + i) * MIN, crowd(m0 - 180 + i)]) }] };
g.info = { playing: 2 };
g.infoAt = now;
let line = live.playersLine(g);
const holes = (l) => Math.max(...l.slice(1).map((p, i) => (p[0] - l[i][0]) / MIN)),
  jump = (l) => Math.max(...l.slice(1).map((p, i) => Math.abs(p[1] - l[i][1])));
ok('la courbe continue sans nous (plus grand trou en minutes)', holes(line) <= 10, holes(line));
ok('pas de fausse chute (plus grand saut)', jump(line) <= 1, jump(line));
ok('elle finit sur le chiffre actuel', line[line.length - 1][1] === 2 && line[line.length - 1][0] === m0 * MIN);

// 2. Pareil, avec la courbe tenue par le script : elle comble aussi les dernières minutes, et donne arrivées et départs.
const d = Math.floor(now / DAY),
  first = (d * DAY) / MIN;
g.curve = {
  [d]: {
    t0: (d * DAY) / 1000,
    t1: now / 1000 - 20,
    j: Array(288).fill(5),
    l: Array(288).fill(10),
    p: Array.from({ length: 288 }, (_, i) => crowd(first + i * 5 + 2) * 300),
  },
};
line = live.playersLine(g);
ok('avec le script, le trou restant (minutes)', holes(line) <= 10, holes(line));
const f = live.flow(g);
ok('arrivées et départs comptés sans l’application', f.all && f.j.length >= 34 && f.j.every((p) => p[1] === 1) && f.d.every((p) => p[1] === 2), [
  f.j.length,
  f.all,
]);

// 3. Sans script récent : les relevés d'avant l'absence ne sont pas reliés à maintenant.
g.curve = {};
for (let m = m0 - 4; m <= m0; m++) g.lh.push([m, 2, 1, 3, 1, 60, 200, 10]);
ok('seuls les relevés depuis le retour servent aux arrivées', live.sinceGap(g).length === 5, live.sinceGap(g).length);

// 4. Personne pendant 40 minutes : Roblox n'écrit rien, la courbe descend bien à zéro.
g.lh = [];
g.q.ccuM = {
  at: now,
  r: [{ id: '', p: [...Array(20).keys()].map((i) => [(m0 - 100 + i) * MIN, 5]).concat([...Array(20).keys()].map((i) => [(m0 - 40 + i) * MIN, 3])) }],
};
line = live.playersLine(g);
ok('zéro joueur pendant le creux', line.some((p) => p[1] === 0) && line.filter((p) => p[1] === 0).length === 2);

// 5. La courbe du script, comparée à la vérité de la simulation.
const sim = simuler();
let worst = 0;
for (const [day, t] of Object.entries(sim.verite)) {
  const c = sim.jours[day + 'c'];
  if (!c) continue;
  for (const [k, v] of [
    ['j', t.j5],
    ['l', t.l5],
  ]) {
    const all = v.reduce((a, x) => a + x, 0),
      off = v.reduce((a, x, i) => a + Math.abs(x - c[k][i]), 0);
    worst = Math.max(worst, off / all);
  }
  const all = t.p5.reduce((a, x) => a + x, 0),
    off = t.p5.reduce((a, x, i) => a + Math.abs(x - c.p[i]), 0);
  worst = Math.max(worst, off / all);
}
ok('courbe du script contre la vérité (écart le plus grand)', worst > 0 && worst < 0.06, `${(worst * 100).toFixed(1)} %`);
console.log(bad ? `${bad} problème(s)` : 'Les courbes continuent sans nous.');
process.exit(bad ? 1 : 0);
