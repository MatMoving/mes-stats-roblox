// L'application apprend-elle vraiment ? Quarante jeux inventés, sur un mois : leurs habitudes, leur hasard, et la façon de compter de
// Roblox, un peu différente de la nôtre. On compare ses calculs et ses prévisions au vrai chiffre, au début puis au fil des jours.
globalThis.window = globalThis;
globalThis.document = { documentElement: { dataset: {} } };
globalThis.matchMedia = () => ({ matches: false });
const DAY = 864e5,
  HOUR = 36e5;
let now = 21000 * DAY;
globalThis.Date.now = () => now;
const { G, forget } = await import('../ui/js/data/roblox.js');
const day = await import('../ui/js/data/day.js');
const { lesson } = await import('../ui/js/data/apprend.js');
let seed = 1;
const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
const sum = (a) => a.reduce((x, y) => x + y, 0),
  lerp = (a, h) => {
    let s = 0;
    for (let i = 0; i < 24; i++) s += a[i] * Math.max(0, Math.min(1, h - i));
    return s;
  };
const poisson = (m) =>
  m > 40
    ? Math.max(0, Math.round(m + Math.sqrt(m) * gauss()))
    : (() => {
        let k = 0,
          p = Math.exp(-m),
          s = p,
          u = rnd();
        while (u > s && k < 200) {
          k++;
          p *= m / k;
          s += p;
        }
        return k;
      })();
const bump = (h, c, w) => {
  let d = Math.abs(h - c);
  d = Math.min(d, 24 - d);
  return Math.exp(-(d * d) / (2 * w * w));
};
const prof = (we, drift) => {
  const a = Array.from({ length: 24 }, (_, h) =>
    we ? 0.25 + bump(h, 15 + drift, 4) + 0.6 * bump(h, 22, 3) : 0.15 + 0.45 * bump(h, 14, 2.5) + bump(h, 20 + drift, 3) + 0.5 * bump(h, 1, 2),
  );
  const s = sum(a);
  return a.map((v) => v / s);
};
function game(id, o) {
  seed = id * 7919 + 13;
  forget(id);
  const g = G(id);
  g.ready = true;
  g.rev = 0;
  const D0 = 21000,
    N = 34,
    truth = {};
  g.since = D0 * DAY;
  g.days = {};
  const size = o.size,
    nws = [];
  let rate = o.d1,
    rate7 = o.d1 * 0.22;
  for (let i = 0; i < N; i++) {
    const d = D0 + i,
      we = [6, 0].includes((d + 4) % 7),
      drift = o.drift * gauss(),
      pf = prof(we, drift),
      big = (we ? 1.35 : 1) * Math.exp(0.18 * gauss()) * (1 + o.grow * i);

    const nw = poisson(size * big),
      hw = pf.map((v) => poisson(nw * v));
    const n0 = sum(hw);
    nws[i] = n0;
    const r1 = i ? nws[i - 1] * rate * Math.exp(0.08 * gauss()) : 0,
      r7 = i > 6 ? nws[i - 7] * rate7 * Math.exp(0.1 * gauss()) : 0;
    const h1 = pf.map((v) => poisson(r1 * v)),
      h7 = pf.map((v) => poisson(r7 * v)),
      old = pf.map((v) => poisson(n0 * 0.25 * v));
    const hn = hw.map((v, h) => v + h1[h] + h7[h] + old[h]),
      n = sum(hn),
      per = o.play * Math.exp(0.05 * gauss()) * (we ? 1.12 : 1);
    // le temps de jeu s'accumule après l'arrivée : une partie tombe dans les heures suivantes
    const hp = new Array(24).fill(0);
    let lost = 0;
    hn.forEach((v, h) => {
      const s = v * per * 60;
      [0.45, 0.25, 0.15, 0.1, 0.05].forEach((q, j) => (h + j < 24 ? (hp[h + j] += s * q) : (lost += s * q)));
    });
    const c = {
      v: 3,
      t0: (d * DAY) / 1000,
      t1: ((d + 1) * DAY) / 1000 - 30,
      n,
      nw: n0,
      s: Math.round(n * 1.4),
      sd: sum(hp),
      pt: sum(hp),
      b: 0,
      h: [],
      hj: hn.map((v) => Math.round(v * 1.4)),
      hn,
      hw,
      hp,
      h1,
      h7,
      r: [sum(h1), 0, 0, 0, 0, 0, sum(h7)],
      pay: poisson(n * 0.01),
    };
    g.days[d] = c;
    const bias = (b, s) => Math.exp(b + s * gauss());
    const t = {
      dau: Math.round(n * bias(o.bn, 0.012)),
      nw: Math.round(n0 * bias(o.bn, 0.015)),
      play: (c.pt / n / 60) * bias(o.bp, 0.02),
      ses: Math.round(sum(c.hj) * bias(o.bn, 0.015)),
    };
    truth[d] = t;
    if (i) truth[d - 1].d1 = (sum(h1) / truth[d - 1].nw) * bias(o.b1, 0.03);
    if (i > 6) truth[d - 7].d7 = (sum(h7) / truth[d - 7].nw) * bias(o.b1, 0.05);
  }
  return { g, truth, D0, N };
}
const show = (g, truth, T) => {
  // ce que Roblox a publié au jour T (la veille arrive vers 18 h : ici on ne l'a pas encore)
  const s = (k, lag) =>
    Object.entries(truth)
      .filter(([d, x]) => x[k] != null && +d + lag < T - 1)
      .map(([d, x]) => [d * DAY, x[k]]);
  const q = (p) => ({ at: 1, r: [{ id: '', p }] });
  g.q = {
    dau: q(s('dau', 0)),
    play: q(s('play', 0)),
    ses: q(s('ses', 0)),
    d1: q(s('d1', 1)),
    d7: q(s('d7', 7)),
    nouv: {
      at: 1,
      r: [
        { id: 'New', p: s('nw', 0) },
        { id: 'Returning', p: [] },
      ],
    },
  };
};
const cutDay = (c, h, d) => {
  const f = (a) => a.map((v, i) => v * Math.max(0, Math.min(1, h - i))),
    x = { ...c, t1: (d * DAY + h * HOUR) / 1000 };
  for (const k of ['hn', 'hw', 'hj', 'hp', 'h1', 'h7']) x[k] = f(c[k]);
  x.n = Math.round(sum(x.hn));
  x.nw = Math.round(sum(x.hw));
  x.pt = sum(x.hp);
  x.r = [Math.round(sum(x.h1)), 0, 0, 0, 0, 0, Math.round(sum(x.h7))];
  return x;
};
// L'ancienne prévision (1.1.4) : moyenne simple des 7 derniers jours.
function before(days, k, T, h, x, base) {
  const f = { d1: 'h1', d7: 'h7' }[k];
  if (k === 'play') {
    const gr = [];
    for (let d = T - 1; d >= T - 7; d--) {
      const y = days[d];
      if (!y) continue;
      const n = lerp(y.hn, h);
      if (n >= 20) gr.push(y.pt / y.n / (lerp(y.hp, h) / n));
    }
    return gr.length ? (x.pt / x.n / 60) * (sum(gr) / gr.length) : null;
  }
  if (!f) return null;
  for (const q of [f, 'hn', 'hj']) {
    const acc = new Array(24).fill(0);
    for (let d = T - 1; d >= T - 7; d--) if (days[d]) days[d][q].forEach((v, i) => (acc[i] += v));
    if (sum(acc) >= 40) return (((k === 'd1' ? x.r[0] : x.r[6]) / base) * 100) / (lerp(acc, h) / sum(acc));
  }
  return null;
}

let bad = 0;
const ok = (name, cond, info = '') => {
  if (!cond) bad++;
  console.log(`${cond ? 'ok ' : 'NON'} ${name}`, info);
};
const mean = (l) => (100 * sum(l)) / l.length,
  one = (v) => `${v.toFixed(1)} %`;

// Des leçons simples
const same = (n, e, noise = 0) => Array.from({ length: n }, (_, i) => ({ e: e + (i % 2 ? noise : -noise), w: 1 }));
ok('sans journée, rien à corriger', lesson([]).k === 1);
ok('une seule journée corrige à peine', lesson(same(1, 0.08)).k < 1.03, lesson(same(1, 0.08)).k.toFixed(3));
ok(
  'un écart qui se répète est corrigé',
  Math.abs(Math.log(lesson(same(10, 0.08, 0.02)).k) - 0.08) < 0.015,
  lesson(same(10, 0.08, 0.02)).k.toFixed(3),
);
ok('un écart dû au hasard ne corrige rien', lesson(same(10, 0, 0.1)).k === 1);
ok('un accident ne fausse pas tout', lesson([...same(9, 0.02, 0.02), { e: 3, w: 1 }]).k < 1.1);

for (const [name, bias] of Object.entries({
  'même façon de compter': { bn: 0, bp: 0, b1: 0 },
  'Roblox compte 8 % de plus': { bn: 0.05, bp: -0.08, b1: 0.08 },
})) {
  const old = {},
    fresh = {},
    late = {},
    hits = [];
  const put = (o, k, e) => (o[k] ||= []).push(Math.abs(e));
  for (let id = 1; id <= 40; id++) {
    const { g, truth, D0 } = game(id, {
        size: [250, 700, 1500, 4000][id % 4],
        d1: 0.045 + 0.02 * (id % 3),
        play: 5 + (id % 5) * 2,
        drift: 0.8,
        grow: 0.01,
        ...bias,
      }),
      all = g.days;
    for (const T of [D0 + 3, D0 + 18, D0 + 25, D0 + 32])
      for (const h of [9, 13, 17]) {
        now = T * DAY + h * HOUR;
        g.days = Object.fromEntries(Object.entries(all).filter(([d]) => +d < T));
        g.days[T] = cutDay(all[T], h, T);
        show(g, truth, T);
        g.rev++;
        const into = T - D0 < 10 ? fresh : late;
        for (const k of ['d1', 'play', 'dau']) {
          const lag = day.lagOf(k),
            real = truth[T - lag][k] * (lag ? 100 : 1),
            x = day.live(g, k);
          if (x.est > 0) {
            put(into, k, Math.log(x.est / real));
            if (into === late) hits.push(real >= x.soon.lo && real <= x.soon.hi ? 1 : 0);
          }
          if (into === late && k !== 'dau') {
            const o = before(all, k, T, h, g.days[T], lag ? day.tracked(g, T - lag).n : 0);
            if (o > 0) put(old, k, Math.log(o / real));
          }
          // la veille : comptée par l'application, pas encore publiée par Roblox
          const d = T - 1 - lag,
            was = truth[d][k] * (lag ? 100 : 1);
          put(into, `veille ${k}`, Math.log(day.guess(g, k, d) / was));
          if (into === late) put(old, `veille ${k}`, Math.log(day.computed(g, k, d) / was));
        }
      }
  }
  console.log(`--- ${name}`);
  for (const k of ['d1', 'play', 'dau']) {
    const a = mean(old[`veille ${k}`]),
      b = mean(late[`veille ${k}`]);
    ok(
      `${k} de la veille : ${bias.b1 ? 'écart au moins divisé par deux' : 'pas moins bon qu’avant'}`,
      bias.b1 ? b < a / 2 : b < a * 1.1 + 0.1,
      `${one(a)} → ${one(b)}`,
    );
    if (old[k])
      ok(
        `${k} prévu : ${bias.b1 ? 'mieux' : 'au moins aussi bien'} que l’ancienne prévision`,
        mean(late[k]) < mean(old[k]) * (bias.b1 ? 0.9 : 1.12),
        `${one(mean(old[k]))} → ${one(mean(late[k]))}`,
      );
    ok(
      `${k} prévu : plus juste après trois semaines qu’au troisième jour`,
      mean(late[k]) < mean(fresh[k]),
      `${one(mean(fresh[k]))} → ${one(mean(late[k]))}`,
    );
  }
  ok('la fourchette dit vrai entre sept et neuf fois sur dix', mean(hits) > 68 && mean(hits) < 95, one(mean(hits)));
}
console.log(bad ? `${bad} erreur(s)` : 'L’application apprend de ses écarts.');
process.exit(bad ? 1 : 0);
