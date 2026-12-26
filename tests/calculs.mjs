// Compare les calculs de l'application à la vérité de la simulation (tests/simulation.luau), jour par jour.
import { simuler } from './simuler.mjs';
const DAY = 86400e3,
  sim = simuler(),
  list = Object.keys(sim.verite)
    .map(Number)
    .sort((a, b) => a - b);
const now = (list[list.length - 1] + 0.4) * DAY;
globalThis.Date.now = () => now;
globalThis.window = globalThis;
globalThis.document = { documentElement: { dataset: {} } };
globalThis.matchMedia = () => ({ matches: false });
const { G } = await import('../ui/js/data/roblox.js');
const day = await import('../ui/js/data/day.js');
const g = G('test');
g.ready = true;
g.days = sim.jours;
g.since = Math.min(...Object.values(sim.jours).map((j) => j.t0)) * 1000;
const median = (a) => {
  const s = [...a].sort((x, y) => x - y),
    n = s.length;
  return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
};
let bad = 0;
const check = (what, d, got, want, tol) => {
  const e = want ? Math.abs(got - want) / want : Math.abs(got);
  const ok = got != null && e <= tol;
  if (!ok) bad++;
  console.log(
    `${ok ? 'ok ' : 'NON'} ${d} ${what.padEnd(18)} appli ${got == null ? '—' : (+got).toFixed(3)} · vérité ${(+want).toFixed(3)} · écart ${(e * 100).toFixed(2)} %`,
  );
};
for (const d of list.slice(1, -1)) {
  // le premier jour est entamé à l'installation, le dernier est en cours
  const t = sim.verite[d];
  check('joueurs', d, day.val(g, 'dau', d).v, t.n, 0.003);
  check('nouveaux', d, day.val(g, 'nw', d).v, t.nw, 0.003);
  check('temps de jeu (min)', d, day.val(g, 'play', d).v, t.pt / t.n / 60, 0.005);
  check('session moy. (min)', d, day.val(g, 'len', d).v, t.sd / t.s / 60, 0.003);
  check('session médiane (s)', d, day.val(g, 'med', d).v, median(t.dur), 0.05);
  check('acheteurs', d, day.val(g, 'pay', d).v, t.pay, 0.03);
  check('rebond (%)', d, day.val(g, 'bounce', d).v, (t.b / t.nw) * 100, 0.03);
  for (let k = 1; k <= 3; k++) {
    const c = sim.verite[d + k];
    if (c && d + k < list[list.length - 1]) check(`retour J${k} (%)`, d, day.comeback(g, d, k), (c.back[k - 1] / t.nw) * 100, 0.02);
  }
}
const first = list[0];
console.log(
  'premier jour (installé en route) :',
  JSON.stringify(day.val(g, 'dau', first)),
  '· bilan étape',
  day.report(g, list[2]).step,
  '· veille connue par la sauvegarde :',
  day.comeback(g, first - 1, 1),
);
console.log(bad ? `${bad} écart(s) trop grand(s)` : 'Tous les calculs sont justes.');
process.exit(bad ? 1 : 0);
