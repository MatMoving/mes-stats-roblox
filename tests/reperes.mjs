// L'étiquette, la couleur, la barre et la phrase d'un repère doivent toujours dire la même chose.
globalThis.window = globalThis;
globalThis.document = { documentElement: { dataset: {} } };
globalThis.matchMedia = () => ({ matches: false });
const { judge, level, spot, place, LEVELS } = await import('../ui/js/data/bench.js');
let bad = 0,
  n = 0;
const MID = spot(50),
  TOP = spot(90);
function check(v, m, given, why) {
  n++;
  const r = judge(v, m, given);
  if (!r) return null;
  const good = m.low ? v <= m.mid : v >= m.mid,
    top = m.low ? v <= m.top : v >= m.top,
    bar = spot(r.p),
    says = r.lv.id === 6 ? 2 : r.lv.id >= 4 ? 1 : 0,
    shows = bar >= TOP ? 2 : bar >= MID ? 1 : 0,
    tells = r.p >= 90 ? 2 : r.p >= 50 ? 1 : 0,
    want = top ? 2 : good ? 1 : 0;
  if (says !== want || shows !== want || tells !== want || r.good !== good || r.best !== top || level(r.p) !== r.lv || !(r.p >= 0 && r.p <= 99)) {
    bad++;
    if (bad < 12) console.log('NON', why || '', JSON.stringify({ v, m, given, p: r.p, etiquette: r.lv.text, barre: bar.toFixed(1), attendu: want }));
  }
  return r;
}
// Le cas vu dans l'application : 0,41 % pour un milieu à 0,37 %, alors que Roblox annonçait « mieux que 11 % ».
const cas = check(0.408, { mid: 0.373, top: 2.383, genre: 'party_and_casual' }, 11, 'cas réel');
if (cas.lv.id !== 4 || cas.p < 50) bad++;
console.log(
  `cas réel : « ${cas.lv.text} », mieux que ${cas.p} % (${cas.about ? 'estimé' : 'Roblox'}), repère à ${spot(cas.p).toFixed(1)} % de la barre`,
);
// Neuf places affichées par Roblox sur de vrais jeux (moyennes sur 7 jours, décembre 2026), ramenées au jeu du milieu = 1 :
// [valeur, repère top 10 %, place de Roblox]. La place calculée doit rester proche.
const REAL = [
  [0.41, 2.612, 8],
  [0.462, 1.694, 10],
  [0.25, 5.083, 15],
  [0.281, 3.5, 7],
  [0.595, 2.497, 29],
  [0.326, 2.116, 1],
  [0.463, 1.808, 0],
  [0.347, 3.673, 5],
  [0.797, 2.096, 37],
];
const gaps = REAL.map(([v, top, p]) => Math.abs(place(v, 1, top) - p)),
  mean = gaps.reduce((a, x) => a + x, 0) / gaps.length;
console.log(`places officielles : écart moyen ${mean.toFixed(1)} points, le plus grand ${Math.max(...gaps).toFixed(1)}`);
if (mean > 5 || Math.max(...gaps) > 11) bad++;
if (Math.abs(place(12, 12, 28) - 50) > 0.01 || Math.abs(place(28, 12, 28) - 90) > 0.01 || Math.abs(place(6, 14, 6, true) - 90) > 0.01) bad++;
// Au hasard : grandes et petites valeurs, repères serrés ou écartés, place juste, fausse ou absente, plus petit = mieux.
let seed = 7;
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const near = [0.5, 0.97, 0.999, 1, 1.001, 1.03, 2];
for (let i = 0; i < 200000; i++) {
  const low = rand() < 0.25,
    mid = 10 ** (rand() * 5 - 2),
    top = low ? mid * (0.05 + rand() * 0.9) : mid * (1.02 + rand() * 8),
    base = rand() < 0.5 ? mid : top,
    v = rand() < 0.5 ? base * near[Math.floor(rand() * near.length)] : mid * rand() * 12,
    given = rand() < 0.5 ? undefined : Math.floor(rand() * 101);
  check(v, { mid, top, low, genre: 'x' }, given);
}
// La couleur ne redescend jamais quand le chiffre s'améliore.
for (const low of [false, true]) {
  const m = low ? { mid: 20, top: 8, low } : { mid: 5, top: 12 };
  let prev = null;
  for (let i = 0; i <= 3000; i++) {
    const v = low ? 30 - i / 100 : i / 100,
      r = judge(v, m);
    if (prev != null && r.p < prev) bad++;
    prev = r.p;
  }
}
console.log(`${n} valeurs essayées, ${LEVELS.length} couleurs`);
console.log(bad ? `${bad} contradiction(s)` : 'Étiquette, couleur, barre et phrase toujours d’accord.');
process.exit(bad ? 1 : 0);
