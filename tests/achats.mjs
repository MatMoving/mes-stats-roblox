// Les achats : ce que le script note dans le jeu (simulation), ce que l'application en lit, et ce qu'elle dit de la liaison.
import { simuler } from './simuler.mjs';
globalThis.window = globalThis;
globalThis.document = { documentElement: { dataset: {} } };
globalThis.matchMedia = () => ({ matches: false });
const sim = simuler();
let clock = sim.fin * 1000;
globalThis.Date.now = () => clock;
const { setDemo } = await import('../ui/js/core/bridge.js');
const { db, useProfile } = await import('../ui/js/core/store.js');
const { G } = await import('../ui/js/data/roblox.js');
const { pollSales, salesState, paid, yours } = await import('../ui/js/data/achats.js');

let bad = 0;
const ok = (name, cond, info) => {
  if (!cond) bad++;
  console.log(`${cond ? 'ok ' : 'NON'} ${name}`, info === undefined ? '' : JSON.stringify(info));
};

// ---------- Dans le jeu : chaque achat est noté une fois, et une seule ----------
// Un serveur sur trois a le script seul, les deux autres ont aussi le petit script, lancé avant ou après.
const noted = sim.achats.liste.l,
  key = (x) => [x.t, x.k, x.id, x.p ?? 0].join('/'),
  want = sim.vendus.slice(-40).map(key).sort();
ok('les 40 derniers achats, sans oubli ni doublon', JSON.stringify(noted.map(key).sort()) === JSON.stringify(want), [
  sim.vendus.length,
  noted.length,
]);
// La part payée se demande à Roblox à part : si la simulation le fait échouer deux fois de suite, l'achat est noté sans elle.
const part = new Map(sim.vendus.map((x) => [key(x), (x.r ?? 1).toFixed(2)])),
  off = noted.filter((x) => (x.r ?? 1).toFixed(2) !== part.get(key(x)));
ok('la part payée est juste, ou absente après une panne', off.length <= 2 && off.every((x) => x.r === undefined), off.length);
ok('chacun a son numéro', new Set(noted.map((x) => x.u)).size === 40);
const long = noted.find((x) => x.id === 13);
ok('un nom trop long est coupé entre deux lettres', !long || ([...long.n].length === 60 && !long.n.includes('\ufffd')), long && long.n.length);
ok('le script fait signe', sim.fin - sim.achats.signe.t < 320, sim.fin - sim.achats.signe.t);
ok('la liste tient dans la mémoire du jeu', JSON.stringify(noted).length < 8000, JSON.stringify(noted).length);

// ---------- Dans l'application ----------
let web = {};
setDemo((method, url) => {
  const map = url.match(/sorted-maps\/(\w+)\//)[1],
    r = web[map];
  if (r === undefined) return { status: 404, ok: false, json: {} };
  if (typeof r === 'number') return { status: r, ok: false, json: {} };
  return { status: 200, ok: true, json: { items: Object.entries(r).map(([id, value]) => ({ id, value })) } };
});
db.profiles = [{ id: 'a', key: 'cle', games: [], cfg: {} }];
useProfile(db.profiles[0]);
const g = G('1');
ok('avant toute lecture', salesState(g) === 'attente');
web = { MesStatsAchats: sim.achats };
await pollSales('1');
ok(
  'tout est lu, du plus récent au plus ancien',
  g.buys.length === 40 && g.buys[0].t >= g.buys[39].t && g.buys[0].t === Math.max(...noted.map((x) => x.t)) * 1000,
);
ok('le script répond', salesState(g) === 'oui');

// Trois achats de plus : les anciens restent, même sortis de la liste du jeu.
const t = clock / 1000;
web = {
  MesStatsAchats: {
    signe: { v: 1, t },
    liste: {
      v: 1,
      l: [
        ...noted.slice(3),
        { u: 'n-1', t, k: 'pass', id: 1, n: 'VIP', p: 99 },
        { u: 'n-2', t: t + 1, k: 'produit', id: 2, n: 'Pièces', p: 99, r: 0.35 },
        { u: 'n-3', t: t + 2, k: 'produit', id: 3, n: 'Sans prix' },
      ],
    },
  },
};
await pollSales('1');
ok('43 achats gardés', g.buys.length === 43 && g.buys[0].u === 'n-3', g.buys.length);
const at = (u) => g.buys.find((x) => x.u === u);
ok('prix payé et part du créateur', paid(at('n-1')) === 99 && yours(at('n-1')) === 69);
ok('prix baissé dans certains pays', paid(at('n-2')) === 35 && yours(at('n-2')) === 24);
ok('prix inconnu', paid(at('n-3')) === null && yours(at('n-3')) === null);

// Ce que dit « Relier mon jeu ».
const live = (sv) => ({ t: clock, state: 'ok', list: [{ sv }], players: 1, sv, top: sv });
clock += 30 * 60e3;
await pollSales('1');
ok('plus de nouvelles et personne ne joue : normal', salesState(g) === 'calme');
g.live = live(3);
ok('plus de nouvelles alors que des serveurs tournent', salesState(g) === 'muet');
const n = G('2');
web = {};
await pollSales('2');
n.live = live(3);
ok('le script principal est là, pas les achats', salesState(n) === 'non' && n.buys.length === 0);
n.live = live(4);
ok('le script complet vient de démarrer', salesState(n) === 'oui');
web = { MesStatsAchats: 403 };
const k = G('3');
await pollSales('3');
ok('la clé ne peut pas lire', salesState(k) === 'droit');
web = { MesStatsAchats: 500 };
await pollSales('1');
ok('une panne n’efface rien', g.buys.length === 43 && g.sale.t > 0);
const q = G('4');
await pollSales('4');
ok('panne dès la première lecture', salesState(q) === 'attente');

console.log(bad ? `${bad} erreur(s)` : 'Les achats sont justes.');
process.exit(bad ? 1 : 0);
