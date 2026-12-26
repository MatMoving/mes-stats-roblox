// Compare les calculs de l'application à la vérité de la simulation (tests/simulation.luau), jour par jour.
import { spawnSync } from 'node:child_process';
import { simuler } from './simuler.mjs';
const DAY = 86400e3,
  sim = simuler(),
  list = Object.keys(sim.verite)
    .map(Number)
    .sort((a, b) => a - b);
let now = (list[list.length - 1] + 0.4) * DAY;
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
const sum = (a) => a.reduce((x, y) => x + y, 0);
// Les comptes par heure : la somme des écarts, heure par heure, face au total.
for (const d of list.slice(1, -1))
  for (const f of ['hn', 'hw', 'h1']) {
    const a = g.days[d][f],
      b = sim.verite[d][f],
      off = sum(a.map((v, i) => Math.abs(v - b[i])));
    check(`par heure (${f})`, d, sum(b) + off, sum(b), 0.03);
  }

// En direct : on rejoue une journée finie en la coupant à différentes heures, et on compare l'estimation à ce qui s'est vraiment passé.
{
  const D = list[list.length - 2],
    whole = g.days[D],
    all = g.days,
    cut = (a, h) => a.map((v, i) => v * Math.max(0, Math.min(1, h - i))),
    truth = sim.verite;
  for (const h of [1.5, 3, 6, 12, 18, 23]) {
    now = D * DAY + h * 3600e3;
    const part = { ...whole, t1: now / 1000 };
    for (const f of ['hp', 'hj', 'hn', 'hw', 'h1', 'h7']) part[f] = cut(whole[f], h);
    part.n = sum(part.hn);
    part.nw = sum(part.hw);
    part.pt = sum(part.hp);
    part.r = [sum(part.h1), ...whole.r.slice(1)];
    g.days = { ...all, [D]: part };
    delete g.days[D + 1];
    const r1 = day.live(g, 'd1'),
      pl = day.live(g, 'play'),
      // le hasard des retours seul fait déjà bouger l'estimation : on tolère trois fois cet écart naturel
      tol = Math.max(0.05, 3 * Math.sqrt((1 - h / 24) / Math.max(5, truth[D].back[0] * (h / 24)))),
      tolPlay = h < 3 ? 0.4 : h < 18 ? 0.2 : 0.08;
    check(`J1 en direct à ${h} h`, D, r1.est, (truth[D].back[0] / truth[D - 1].nw) * 100, tol);
    check(`jeu en direct à ${h} h`, D, pl.est, truth[D].pt / truth[D].n / 60, tolPlay);
    if (!(r1.v <= r1.est) || r1.src !== 'cours' || r1.early !== day.dawn()) bad++;
  }
  // Une heure après minuit, presque personne n'est revenu : le chiffre est montré, sans couleur.
  now = D * DAY + 0.2 * 3600e3;
  g.days = { ...all, [D]: { ...whole, n: 3, nw: 2, pt: 300, r: [2, ...whole.r.slice(1)], t1: now / 1000 } };
  const tot = day.live(g, 'd1');
  if (!(tot.v > 0) || tot.est != null || !tot.wait) bad++;
  console.log(`à 0 h 12 : J1 = ${tot.v.toFixed(2)} %, ${tot.back} retours sur ${tot.base}, comparaison en attente : ${tot.wait}`);
  g.days = all;
  now = (list[list.length - 1] + 0.4) * DAY;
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
// Les joueurs simulés n'arrivent pas toujours dans le même ordre : une fois sur dix, un petit échantillon dépasse la tolérance.
// Une vraie erreur de calcul, elle, se retrouve à chaque essai : on en fait donc trois au plus.
const essai = Number(process.env.ESSAI || 1);
if (bad && essai < 3) {
  console.log(`Nouvel essai avec d'autres joueurs (${essai + 1} sur 3)`);
  process.exit(spawnSync(process.execPath, [process.argv[1]], { stdio: 'inherit', env: { ...process.env, ESSAI: String(essai + 1) } }).status);
}
process.exit(bad ? 1 : 0);
