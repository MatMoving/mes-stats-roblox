// Les récompenses créateur : le chiffre de Roblox jour par jour, ce qui attend encore, la date où ça se débloque, le total avec les ventes,
// et l'estimation quand Roblox refuse de donner ce chiffre. Tous les nombres sont inventés.
globalThis.window = globalThis;
globalThis.document = { documentElement: { dataset: {} } };
globalThis.matchMedia = () => ({ matches: false });
const DAY = 864e5,
  T = 21000;
let now = T * DAY + 19 * 36e5;
globalThis.Date.now = () => now;
const { setDemo } = await import('../ui/js/core/bridge.js');
const { db, useProfile } = await import('../ui/js/core/store.js');
const { G, need, isDue, CAT, bodyOf, NEEDS } = await import('../ui/js/data/roblox.js');
const day = await import('../ui/js/data/day.js');
const p = await import('../ui/js/data/primes.js');
const { earned, devex, bonus, rough } = await import('../ui/js/data/argent.js');
let bad = 0;
const ok = (what, cond, got) => {
  if (!cond) bad++;
  console.log(`${cond ? 'ok ' : 'NON'} ${what}${got === undefined ? '' : ` : ${JSON.stringify(got)}`}`);
};
const near = (a, b) => Math.abs(a - b) < 1e-6,
  sum = (l) => l.reduce((a, b) => a + b, 0);

// ---------- Un faux Roblox ----------
// Les ventes et les joueurs sont publiés jusqu'à hier, les récompenses jusqu'à avant-hier.
let refuse = 0,
  whole = true, // Roblox accepte-t-il le total seul ?
  valid = 60, // au bout de combien de jours il valide
  zeros = true;
const asked = [];
const gift = (d) => (d % 7 === 0 ? 0 : 5 * (4 + (d % 5))),
  extra = (d) => (d % 11 === 0 ? 40 : 0),
  sale = (d) => 100 + (d % 9) * 10;
setDemo((method, url, body) => {
  if (!url.endsWith('/metrics')) return { status: 404, ok: false, json: {} };
  asked.push(body.metric);
  if (body.metric === 'PayoutRobuxV2' && refuse > 1000)
    return { status: 200, ok: true, json: { done: true, error: { code: refuse, message: 'non' } } };
  if (body.metric === 'PayoutRobuxV2' && refuse && (body.breakdown || !whole))
    return { status: refuse, ok: false, json: { code: 2001, message: 'Unknown metric' } };
  const from = Date.parse(body.startTime) / DAY,
    to = Date.parse(body.endTime) / DAY,
    by = (body.breakdown || [])[0],
    line = (f, end, status) => {
      const out = [];
      for (let d = Math.ceil(from); d < to && d <= end; d++) {
        const v = f(d);
        if (v || zeros) out.push({ time: new Date(d * DAY).toISOString(), value: v, status: status ? status(d) : 'Valid' });
      }
      return out;
    },
    rows = {
      PayoutRobuxV2: () =>
        (by
          ? [
              ['DailyEngagements', gift],
              ['Signups', extra],
            ]
          : [[null, (d) => gift(d) + extra(d)]]
        ).map(([value, f]) => ({
          breakdowns: value ? [{ dimension: by, value }] : [],
          dataPoints: line(f, T - 2, (d) => (d > T - valid ? 'Projected' : 'Valid')),
        })),
      DailyRevenue: () => [{ breakdowns: [], dataPoints: line(sale, T - 1) }],
      DailyActiveUsers: () =>
        by
          ? [
              { breakdowns: [{ dimension: by, value: 'ActiveSpender' }], dataPoints: line(() => 50, T - 1) },
              { breakdowns: [{ dimension: by, value: 'OtherSpender' }], dataPoints: line(() => 950, T - 1) },
            ]
          : [{ breakdowns: [], dataPoints: line(() => 1000, T - 1) }],
      AveragePlayTimeMinutesPerDAU: () => [
        { breakdowns: [{ dimension: by, value: 'ActiveSpender' }], dataPoints: line(() => 10, T - 1) },
        { breakdowns: [{ dimension: by, value: 'OtherSpender' }], dataPoints: line(() => 8, T - 1) },
      ],
    }[body.metric];
  return { status: 200, ok: true, json: { done: true, response: { values: rows ? rows() : [] } } };
});
db.profiles = [{ id: 'a', key: 'cle', games: [], cfg: {} }];
useProfile(db.profiles[0]);
const settle = async () => {
  for (let i = 0; i < 40; i++) await new Promise((r) => setTimeout(r, 60));
};

// ---------- 1. Roblox donne le chiffre ----------
let g = G('1');
g.ready = true;
ok('avant la réponse, on ne dit rien', p.given(g) === '' && !rough(g));
need('1', ['rew', 'rev', 'dau', 'actN'], 0);
await settle();
ok(
  'la question demande le détail par type',
  JSON.stringify(bodyOf(CAT.rew).breakdown) === '["CreatorRewardsDailySource"]' && bodyOf(CAT.rew).granularity === 'OneDay',
);
ok('Roblox a répondu', p.given(g) === 'oui');
const span = (a, b, f) => sum(Array.from({ length: b - a + 1 }, (_, i) => f(a + i))),
  both = (d) => gift(d) + extra(d);
let x = p.rewards(g, T - 30, T - 1);
ok('le total de 30 jours', x.total === span(T - 30, T - 2, both), x.total);
ok('tout attend encore d’être validé', x.wait === x.total);
ok(
  'le détail par type',
  x.kinds.find((k) => k.id === 'DailyEngagements').v === span(T - 30, T - 2, gift) &&
    x.kinds.find((k) => k.id === 'Signups').v === span(T - 30, T - 2, extra),
);
ok('dépensiers actifs venus, sur les mêmes journées', x.came === 29 * 50, x.came);
ok('ceux qui ont compté : 5 Robux chacun', near(x.made, span(T - 30, T - 2, gift) / 5), x.made);
const all = p.rewards(g, 0, T);
ok('les plus anciennes sont validées', near(all.total - all.wait, span(T - 124, T - 60, both)), all.total - all.wait);
ok('et débloquées', all.held === all.wait, all.held);
ok('la journée d’hier n’est pas encore publiée', day.official(g, 'rew', T - 1) === null);
ok('le chiffre d’une journée', day.val(g, 'rew', T - 3).v === both(T - 3) && day.val(g, 'rew', T - 3).src === 'roblox', day.val(g, 'rew', T - 3).v);
const u = p.unlock(g);
ok(
  'la première encore bloquée, et le jour où elle se débloque',
  u && u.from === (both(T - 59) ? T - 59 : T - 58) && u.day === Math.max(T + 1, u.from + 60),
  u,
);

// Roblox valide plus tôt : les Robux restent bloqués 60 jours quand même.
valid = 20;
g = G('1b');
g.ready = true;
need('1b', ['rew', 'dau'], 0);
await settle();
x = p.rewards(g, 0, T);
ok('validées plus tôt, mais encore bloquées', x.held === all.held && x.wait < x.held && p.unlock(g).day === u.day, [x.wait, x.held]);
valid = 60;
g = G('1');

// ---------- 2. Avec les ventes ----------
const e = earned(g, 30);
x = p.rewards(g, T - 30, T - 1);
ok('ventes et récompenses ensemble', near(sum(e.map((q) => q[1])), span(T - 30, T - 1, sale) + x.total), sum(e.map((q) => q[1])));
ok('en dollars, au taux DevEx', near(devex(g, T - 30, T - 1), (span(T - 30, T - 1, sale) + x.total) * 0.0038), devex(g, T - 30, T - 1));
ok('la part des récompenses', bonus(g, 30) === x.total);

// ---------- 3. Roblox n'écrit pas les jours à zéro ----------
zeros = false;
g = G('2');
g.ready = true;
need('2', ['rew', 'rev', 'dau', 'actN'], 0);
await settle();
const empty = [T - 3, T - 4, T - 5, T - 6, T - 7, T - 8, T - 9].find((d) => !both(d));
ok('un jour sans récompense vaut zéro', empty && day.official(g, 'rew', empty) === 0, empty);
ok('un jour pas encore publié reste vide', day.official(g, 'rew', T - 1) === null);

// ---------- 4. Roblox refuse le détail par type, mais donne le total ----------
zeros = true;
refuse = 400;
g = G('3');
g.ready = true;
need('3', ['rew', 'rev', 'dau', 'actN'], 0);
await settle();
x = p.rewards(g, T - 30, T - 1);
ok('le total seul suffit', p.given(g) === 'oui' && !rough(g) && x.total === span(T - 30, T - 2, both), x.total);
ok('sans détail par type', !x.kinds.length && x.made === null);
ok('et la date de déblocage reste connue', p.unlock(g) && p.unlock(g).day === u.day);
ok('les questions suivantes', JSON.stringify(p.asks(g)) === '["rew","rewT"]', p.asks(g));

// ---------- 5. Roblox refuse ce chiffre ----------
whole = false;
for (const status of [2001, 400, 403, 401]) {
  refuse = status;
  const id = `r${status}`;
  g = G(id);
  g.ready = true;
  asked.length = 0;
  need(id, ['rew', 'rev', 'dau'], 0);
  await settle();
  ok(`refus ${status} : la clé n’est pas accusée`, !g.auth && p.given(g) === 'non' && rough(g));
  ok(`refus ${status} : l’appli demande de quoi estimer`, asked.includes('AveragePlayTimeMinutesPerDAU') && g.q.actN && g.q.actT && g.q.actN.at > 0);
  ok(`refus ${status} : les deux façons ont été essayées`, asked.filter((m) => m === 'PayoutRobuxV2').length === 2, asked.length);
}
// Une panne passagère n'est pas un refus : on redemande deux minutes plus tard, sans rien estimer.
refuse = 2002;
g = G('panne');
g.ready = true;
need('panne', ['rew', 'dau'], 0);
await settle();
ok('panne de Roblox : pas un refus', p.given(g) === '' && !g.q.rew.bad && !isDue(g, 'rew'));
now += 3 * 6e4;
ok('et on redemande vite', isDue(g, 'rew'));
refuse = 401;
g = G('r401');
const share = 0.35 * Math.exp(-10 / 10);
ok('l’estimation d’une journée', near(p.reckon(g, T - 2), 50 * share * 5) && day.val(g, 'rew', T - 2).src === 'appli', p.reckon(g, T - 2));
ok(
  'elle entre dans le total',
  near(bonus(g, 7), 7 * 50 * share * 5) && near(sum(earned(g, 7).map((q) => q[1])), span(T - 7, T - 1, sale) + bonus(g, 7)),
  bonus(g, 7),
);
ok('rien à débloquer sur une estimation', p.unlock(g) === null);
ok('pas redemandé tout de suite…', !isDue(g, 'rew'));
now += 6.1 * 36e5;
ok('… mais six heures plus tard, oui', isDue(g, 'rew'));
refuse = 0;
need(g.id, ['rew'], 0);
await settle();
ok('dès que Roblox l’ouvre, le vrai chiffre prend la place', p.given(g) === 'oui' && !rough(g) && day.val(g, 'rew', T - 3).v === both(T - 3));

// ---------- 6. La part des dépensiers qui comptent ----------
ok('plus ils restent, plus ils sont nombreux à compter', p.share(5) < p.share(10) && p.share(10) < p.share(30) && p.share(30) < 0.35);
ok('personne ne joue : rien', p.share(0) === 0);
ok(
  'l’écran Ventes demande tout',
  ['rew', 'actN', 'rev'].every((k) => NEEDS.ventes.includes(k)),
);

console.log(bad ? `\n${bad} erreur(s)` : '\nrécompenses : tout est bon');
process.exit(bad ? 1 : 0);
