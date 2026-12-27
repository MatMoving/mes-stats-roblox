// La note de potentiel, de 0 à 100. Elle répond à une question : après trois jours de pub, faut-il continuer, corriger ou arrêter ?
//
// Six sujets. Chacun reçoit sa place parmi les jeux du même genre (50 = le jeu du milieu, 90 = le début des 10 % meilleurs),
// et la note est la moyenne de ces places, pesée par les points ci-dessous. Un sujet sans assez de joueurs ne compte pas :
// ses points vont aux autres. Les mêmes chiffres donnent toujours la même note.
import { DAY, today, dayOf, pct, mins, secs, int } from '../core/format.js';
import { pts, rows, has, last, NOTE } from './roblox.js';
import { val, kpiDay, lookup } from './day.js';
import { judge, level, overDays, marks, markOf, rank } from './bench.js';
import { duel } from './paths.js';
import { adRun } from './pubs.js';

// Roblox ne publie aucun poids. Il conseille de regarder d'abord la rétention J1 et la durée de jeu : elles valent la moitié.
export const BLOCKS = [
  { k: 'temps', w: 25, name: 'Temps de jeu', big: true, what: 'Minutes par joueur et par jour' },
  { k: 'retours', w: 25, name: 'Retours', big: true, what: 'Nouveaux qui reviennent le lendemain, puis 7 jours après' },
  { k: 'debut', w: 20, name: 'Début de partie', big: true, what: 'Nouveaux partis avant 1 minute (le moins possible)' },
  { k: 'clics', w: 10, name: 'Clics', what: 'Lancent le jeu après l’avoir vu sur l’accueil' },
  { k: 'argent', w: 10, name: 'Argent', what: 'Part d’acheteurs, et Robux par acheteur' },
  { k: 'amis', w: 10, name: 'Amis', what: 'Jours joués avec des amis, joueurs de l’accueil' },
];
export const WORDS = { 1: 'Nul', 2: 'Faible', 3: 'Moyen', 4: 'Des chances', 5: 'Bon potentiel', 6: 'Énorme potentiel' };
export const FIRST = 200, // nouveaux joueurs qu'il faut au minimum pour un verdict
  SURE = 1000; // au-delà, la note ne bouge presque plus par hasard
const LEAST = 45; // points qu'il faut réunir pour donner une note : deux gros sujets

// ---------- Réunir assez de joueurs ----------
// On remonte les jours jusqu'à avoir `stop` personnes, trois jours au plus ; jusqu'à sept si l'on n'en a pas encore `low`.
function reach(to, n, weigh, { stop, low }) {
  const out = [];
  let all = 0;
  for (let i = 0; i < (n || 7); i++) {
    if (!n && i > 0 && all >= (i < 3 ? stop : low)) break;
    const x = weigh(to - i);
    if (!x || !(x.w > 0)) continue;
    out.push(x);
    all += x.w;
  }
  return { list: out, n: all };
}
// Moyenne pesée des jours réunis, face aux repères des mêmes jours.
function sum(got, low) {
  const w = got.list.reduce((a, x) => a + x.w, 0),
    known = got.list.filter((x) => x.m),
    k = known.reduce((a, x) => a + x.w, 0),
    avg = (list, all, get) => list.reduce((a, x) => a + get(x) * x.w, 0) / all;
  if (!w || !k) return null;
  const v = avg(got.list, w, (x) => x.v),
    m = { mid: avg(known, k, (x) => x.m.mid), top: avg(known, k, (x) => x.m.top), low, genre: known[known.length - 1].m.genre },
    r = judge(v, m);
  return r && { ...r, v, n: got.n, m };
}
// Le même calcul, mais avec la place exacte de Roblox quand il la donne. Sur 7 ou 30 jours, c'est le chiffre et la place de la carte du Résumé :
// la note et la carte ne doivent jamais se contredire.
function settle(g, k, got, n) {
  const r = sum(got);
  if (!r) return null;
  const x = n ? overDays(g, k, n) : null,
    d = got.list.length === 1 ? got.list[0].d : null,
    q = x ? (x.v == null ? null : rank(g, k, x, x.n >= 7)) : d != null ? rank(g, k, { v: r.v, from: d, to: d }, true) : null;
  return q ? { ...r, ...q, v: x ? x.v : r.v, m: { ...r.m, mid: q.mid, top: q.top } } : r;
}
// Un chiffre d'une journée finie, ou l'estimation de fin de journée si elle est en cours. Un simple ordre de grandeur ne compte pas.
function dayOne(g, k, d) {
  const x = kpiDay(g, k, d);
  if (x.v == null || x.wait || x.rough) return null;
  const v = !x.live ? x.v : (x.est ?? (k === 'bounce' || (Date.now() % DAY) / DAY > 0.8 ? x.v : null));
  return v == null ? null : { v, d: x.to };
}
const count = (g, k, d) => val(g, k, d).v || 0;
const basic = (g, k, by) => (d) => {
  const x = dayOne(g, k, d);
  return x && { v: x.v, w: count(g, by, x.d), m: marks(g, k, x.d, x.d), d: x.d };
};
// Un signal de l'accueil : ne concerne que les joueurs envoyés par les recommandations de Roblox.
const home = (g, k, by, f) => (d) => {
  const x = lookup(pts(g, k)).get(d),
    w = lookup(pts(g, by)).get(d),
    m = markOf(g.bm[k], d, d);
  return x && w ? { v: x[1] * f, w: w[1], m: m && { ...m, mid: m.mid * f, top: m.top * f } } : null;
};
const BIG = { stop: SURE, low: FIRST };

// ---------- La première partie ----------
// Combien de nouveaux jouent encore après t secondes : { p: [[secondes, %]…], n, half }. Chiffres de Roblox, 7 derniers jours publiés.
export function stay(g) {
  const r = rows(g, 'first')
    .map((x) => [Number(x.id), x.p.reduce((a, p) => a + p[1], 0)])
    .filter((x) => isFinite(x[0]))
    .sort((a, b) => a[0] - b[0]);
  if (r.length < 4) return null;
  if (r.some((x, i) => i && x[1] > r[i - 1][1])) for (let i = r.length - 2; i >= 0; i--) r[i][1] += r[i + 1][1]; // au cas où Roblox donnerait les départs de chaque tranche au lieu de ceux qui restent
  if (!r[0][1]) return null;
  const p = r.map(([t, n]) => [t, (n / r[0][1]) * 100]),
    i = p.findIndex((x) => x[1] <= 50),
    half = i > 0 ? p[i - 1][0] + ((p[i - 1][1] - 50) / (p[i - 1][1] - p[i][1] || 1)) * (p[i][0] - p[i - 1][0]) : null;
  return { p, n: r[0][1], half };
}
export const stayAt = (s, t) => {
  const x = s && s.p.find((q) => q[0] === t);
  return x ? x[1] : null;
};

// ---------- Les six sujets ----------
function debut(g, to, n) {
  // Les joueurs de l'accueil d'abord : Roblox ne compte pas ceux des pubs pour recommander un jeu.
  const h = reach(to, n, home(g, 's60', 'hPlay', 100), BIG);
  if (h.n >= 100) return { ...sum(h, true), src: 'accueil' };
  const mark = (d) => {
      const m = markOf(g.bm.s60, d, d);
      return m && { ...m, mid: m.mid * 100, top: m.top * 100 };
    },
    s = reach(
      to,
      n,
      (d) => {
        const x = dayOne(g, 'bounce', d);
        return x && { v: x.v, w: count(g, 'nw', d), m: mark(d) };
      },
      BIG,
    );
  if (s.n >= 100) return { ...sum(s, true), src: 'script' };
  const f = stay(g),
    one = stayAt(f, 60);
  if (one == null || f.n < 100) return null;
  return { ...sum({ list: [{ v: 100 - one, w: f.n, m: mark(to) }], n: f.n }, true), src: 'roblox' };
}
function retours(g, to, n) {
  const a = reach(to, n, basic(g, 'd1', 'nw'), BIG),
    j1 = a.n >= 100 ? settle(g, 'd1', a, n) : null;
  if (!j1) return null;
  // Une semaine après, si peu de monde revient que 200 nouveaux ne prouvent rien : il en faut assez pour que le jeu du milieu en revoie cinq.
  const m = marks(g, 'd7', to - 7, to - 7),
    need = m && m.mid ? Math.max(FIRST, 5 / (m.mid / 100)) : SURE,
    b = reach(to, n, basic(g, 'd7', 'nw'), { stop: Math.max(SURE, need * 2), low: need }),
    j7 = b.n >= need ? settle(g, 'd7', b, n) : null;
  return { ...j1, p: Math.round(j7 ? j1.p * 0.7 + j7.p * 0.3 : j1.p), j1, j7 };
}
function argent(g, to, n) {
  const m = marks(g, 'cvr', to, to);
  if (!m || !m.mid) return null;
  // Il faut assez de monde pour que le jeu du milieu ait cinq acheteurs : sinon zéro achat ne veut rien dire.
  const need = 5 / (m.mid / 100),
    a = reach(to, n, basic(g, 'cvr', 'dau'), { stop: need * 2, low: need }),
    cvr = a.n >= need ? settle(g, 'cvr', a, n) : null;
  if (!cvr) return null;
  const b = reach(to, n, basic(g, 'arppu', 'pay'), { stop: 20, low: 5 }),
    arppu = b.n >= 5 ? settle(g, 'arppu', b, n) : null;
  return { ...cvr, p: Math.round(arppu ? (cvr.p + arppu.p) / 2 : cvr.p), cvr, arppu };
}
function blocks(g, to, n) {
  const one = (got, least) => (got.n >= least ? sum(got) : null),
    play = reach(to, n, basic(g, 'play', 'dau'), BIG);
  return {
    temps: play.n >= 50 ? settle(g, 'play', play, n) : null,
    retours: retours(g, to, n),
    debut: debut(g, to, n),
    clics: one(reach(to, n, home(g, 'ptr', 'hImp', 100), { stop: 5000, low: 500 }), 500),
    argent: argent(g, to, n),
    amis: one(reach(to, n, home(g, 'sCo1', 'hPlay', 1), { stop: 500, low: 100 }), 100),
  };
}

// ---------- À quel point c'est sûr ----------
// Avec peu de joueurs, le hasard déplace chaque chiffre. On le fait bouger d'autant, et on regarde dans combien de cas le verdict reste le même.
const share = (v, n) => Math.sqrt((Math.max(v, 0.5) * (100 - Math.min(v, 99.5))) / n); // un taux en %
const NOISE = {
  temps: (b) => (b.v * 1.6) / Math.sqrt(b.n), // quelques très longues parties pèsent lourd
  retours: (b) => share(b.v, b.n),
  debut: (b) => share(b.v, b.n),
  clics: (b) => share(b.v, b.n),
  argent: (b) => share(b.v, b.n),
  amis: (b) => Math.sqrt(Math.max(b.v, 0.01) / b.n),
};
const LUCK = [-1.4, -0.53, 0, 0.53, 1.4]; // cinq coups de chance également probables, du pire au meilleur
// De combien la place d'un chiffre bouge pour chacun de ces cinq coups.
const shift = (b, noise) => {
  const at = (v) => (judge(Math.max(0, v), b.m) || { p: b.p }).p,
    mid = at(b.v),
    e = noise(b);
  return LUCK.map((z) => at(b.v + z * e) - mid);
};
function certainty(p, list, all, again) {
  const of = (k) => list.find((x) => x.k === k),
    r = of('retours'),
    none = [0],
    big = {
      temps: of('temps') ? shift(of('temps').b, NOISE.temps) : none,
      debut: of('debut') ? shift(of('debut').b, NOISE.debut) : none,
      j1: r ? shift(r.b.j1, NOISE.retours).map((x) => x * (r.b.j7 ? 0.7 : 1)) : none,
      j7: r && r.b.j7 ? shift(r.b.j7, NOISE.retours).map((x) => x * 0.3) : none,
    },
    part = (k) => ((of(k) || {}).w || 0) / all;
  let small = 1.5 ** 2, // les repères bougent eux aussi un peu d'un jour à l'autre
    same = 0,
    n = 0,
    spread = 0;
  for (const k of ['clics', 'argent', 'amis']) if (of(k)) small += ((part(k) * shift(of(k).b, NOISE[k])[4]) / LUCK[4]) ** 2;
  small = Math.sqrt(small);
  for (const t of big.temps)
    for (const d of big.debut)
      for (const a of big.j1)
        for (const b of big.j7)
          for (const z of LUCK) {
            const move = part('temps') * t + part('debut') * d + part('retours') * (a + b) + small * z;
            spread += move ** 2;
            same += again(Math.round(p + move), { temps: t, debut: d, retours: a + b }) ? 1 : 0;
            n++;
          }
  return { pct: Math.max(20, Math.min(99, Math.round((same / n) * 100))), more: Math.round(Math.sqrt(spread / n) * 1.64) };
}

// ---------- Le verdict ----------
export const VERDICT = {
  tot: { on: 'Trop tôt pour décider', off: 'Pas encore assez de joueurs', icon: 'wait' },
  stop: { on: 'Arrête les pubs', off: 'Ne remets pas de pub', icon: 'x' },
  fix: { on: 'Corrige, puis relance 3 jours', off: 'Corrige, puis teste 3 jours de pub', icon: 'tool' },
  wait: { on: 'Corrige avant de dépenser plus', off: 'Corrige avant de faire de la pub', icon: 'tool' },
  mix: { on: 'Continue, et corrige en même temps', off: 'Teste 3 jours, et corrige en même temps', icon: 'check' },
  go: { on: 'Continue les pubs', off: 'Tu peux lancer des pubs', icon: 'check' },
  home: { on: 'Coupe les pubs\u00a0: l’accueil a pris le relais', off: 'L’accueil a pris le relais', icon: 'trophy' },
};
// Deux verdicts qui mènent à la même décision : garder les pubs, les mettre en pause, ou s'arrêter là.
const SAME = { go: 'garder', mix: 'garder', fix: 'pause', wait: 'pause', stop: 'stop', home: 'accueil' };
function decide(p, b, nw, ads, ahead) {
  const big = [b.temps, b.retours, b.debut].filter(Boolean).map((x) => x.p),
    best = Math.max(...big),
    least = Math.min(...big);
  if (nw < FIRST || !b.retours) return 'tot';
  if (p < 38 && best < 50) return 'stop';
  if (ads && ahead) return 'home';
  if (best >= 50 && least < 33) return 'fix';
  if (p >= 50 && least >= 33) return least < 43 ? 'mix' : 'go';
  return 'wait';
}
// L'accueil amène-t-il plus de nouveaux que les pubs, trois jours de suite ?
function relay(g, to) {
  const list = rows(g, 'srcNew'),
    end = last(g, 'srcNew');
  if (!end || dayOf(end) < to - 3) return false;
  const d = duel(list, end - 6 * DAY, end);
  return !!(d && d.ahead && d.ads > 0 && d.days >= 3);
}

// ---------- L'étape et l'appareil qui bloquent ----------
export function worstStep(g) {
  const f = g.fn,
    name = f && f.names && (f.names.find((x) => /ONBOARDING/i.test(x.value)) || f.names[0]),
    s = name && f.data && ((f.data[`${name.value}|7`] || {}).steps || []);
  if (!s || s.length < 3 || !(s[0].v >= 50)) return null;
  let i = 1;
  const loss = (j) => (s[j - 1].v ? 1 - s[j].v / s[j - 1].v : 0);
  for (let j = 2; j < s.length; j++) if (s[j - 1].v >= 30 && loss(j) > loss(i)) i = j;
  return loss(i) >= 0.3 ? { name: s[i].name, loss: loss(i) * 100, funnel: name.name, end: (s[s.length - 1].v / s[0].v) * 100 } : null;
}
const DEVICE = { Phone: 'téléphone', Computer: 'PC', Tablet: 'tablette', Console: 'console', VR: 'casque VR' };
export function devices(g) {
  const end = last(g, 'plat'),
    who = rows(g, 'plat').map((r) => ({ id: r.id, n: r.p.filter((p) => p[0] > end - 7 * DAY).reduce((a, p) => a + p[1], 0) })),
    all = who.reduce((a, x) => a + x.n, 0);
  return rows(g, 'playPlat')
    .map((r) => ({
      id: r.id,
      name: DEVICE[r.id] || r.n || r.id,
      v: r.p.reduce((a, p) => p[1], null),
      part: all ? (((who.find((x) => x.id === r.id) || {}).n || 0) / all) * 100 : 0,
    }))
    .filter((x) => x.v > 0 && x.part > 0)
    .sort((a, b) => b.part - a.part);
}
export function deviceGap(g) {
  const list = devices(g).filter((x) => x.part >= 10),
    low = list.filter((x) => x.part >= 20).sort((a, b) => a.v - b.v)[0],
    best = [...list].sort((a, b) => b.v - a.v)[0];
  return low && best && low.id !== best.id && low.v <= best.v * 0.6 ? { low, best } : null;
}

// ---------- Les mots ----------
// Chaque texte dit ce qui tient, ce qui bloque avec le chiffre, puis une seule chose à faire. **gras**
const minute = (s) => (s < 90 ? 'à la première minute' : `à la ${Math.max(2, Math.round(s / 60))}e minute`);
const names = (list) => (list.length > 1 ? `${list.slice(0, -1).join(', ')} et ${list[list.length - 1]}` : list[0] || '');
function speak(n, g) {
  const { temps: t, retours: r, debut: d, clics: c, argent: a, amis: f } = n.b,
    green = (x) => !!x && x.p >= 50,
    big = [d, t, r].filter(Boolean),
    order = [
      ['debut', d],
      ['temps', t],
      ['retours', r],
      ['clics', c],
      ['argent', a],
      ['amis', f],
    ].filter((x) => x[1]),
    // Les trois gros sujets d'abord, dans l'ordre où le joueur vit le jeu ; les petits seulement si le reste tient.
    main = order.filter((x) => ['debut', 'temps', 'retours'].includes(x[0])),
    stuck =
      [main, order]
        .flatMap((l) => [l.find((x) => x[1].p < 38), l.find((x) => x[1].p < 50)])
        .filter(Boolean)
        .map((x) => x[0])[0] || '',
    s = stay(g),
    half = s && s.n >= 100 && s.half ? s.half : null,
    step = worstStep(g),
    gap = deviceGap(g),
    genre = (t || r || d || {}).genre || 'jeux du même genre',
    lost = d && `**${pct(d.v)}** partent avant 1 minute`,
    back = r && `**${pct(r.j1.v)}** reviennent le lendemain`;
  let why, fix;
  if (n.p < 38 && big.length > 1 && big.every((x) => x.p < 38)) {
    why =
      d && r
        ? `${lost} et ${back}, contre ${pct(d.mid)} et ${pct(r.j1.mid)} pour le jeu du milieu.`
        : `Aucun chiffre n’est proche du jeu du milieu : ${t ? `**${mins(t.v)}** par joueur, contre ${mins(t.mid)}` : lost || back}.`;
    fix = ['Passe au jeu suivant, ou refais le début', 'Aucun gros chiffre n’approche du jeu du milieu : plus de pub n’y changera rien.'];
  } else if (stuck === 'debut') {
    why = green(c)
      ? `L’image attire, mais ${lost}, contre ${pct(d.mid)} pour le jeu du milieu.`
      : `${lost}, contre ${pct(d.mid)} pour le jeu du milieu.`;
    fix = green(c)
      ? ['Montre le vrai jeu sur la miniature', 'Et dans la vidéo : ceux qui cliquent doivent trouver ce qu’ils ont vu.']
      : ['Fais jouer tout de suite', 'Pas de menu, et une première récompense avant 30 secondes.'];
  } else if (stuck === 'temps') {
    const versus = `**${mins(t.v)}** par joueur, contre ${mins(t.mid)}`;
    if (green(r)) {
      why = `Ils reviennent, mais pour peu de temps : ${versus}.`;
      fix = ['Allonge la boucle', 'Un objectif à 10 minutes, et moins d’attente entre deux parties.'];
    } else if (half && half < 1500) {
      why = `${green(d) ? 'Ils accrochent, puis la' : 'La'} moitié est partie **après ${secs(half)}** : ${versus}.`;
      fix = [`Ajoute un objectif ${minute(half)}`, 'Une arme, un boss ou une zone à débloquer, juste avant le moment où ils partent.'];
    } else {
      why = `Ils ne restent pas assez : ${versus} pour le jeu du milieu.`;
      fix = ['Allonge la boucle', 'Un objectif à 10 minutes, et moins d’attente entre deux parties.'];
    }
  } else if (stuck === 'retours' && r.j1.p >= 50 && r.j7) {
    // Le lendemain va bien : c'est la semaine d'après qui manque.
    why = `Ils reviennent le lendemain (${pct(r.j1.v)}), mais plus une semaine après : **${pct(r.j7.v)}**, contre ${pct(r.j7.mid)} pour le jeu du milieu.`;
    fix = ['Donne un but sur plusieurs jours', 'Une collection à finir, un classement de la semaine, un objet qui se gagne en 7 jours.'];
  } else if (stuck === 'retours') {
    why = `${green(t) ? 'Ils s’amusent, mais seulement' : 'Seulement'} ${back}, contre ${pct(r.j1.mid)} pour le jeu du milieu.`;
    fix = ['Donne un rendez-vous pour demain', 'Cadeau du jour, œuf qui éclot pendant la nuit, série de jours à ne pas casser.'];
  } else if (stuck === 'clics') {
    why = `Le jeu tient ses joueurs, mais peu de gens cliquent : **${pct(c.v)}**, contre ${pct(c.mid)}.`;
    fix = ['Teste trois miniatures', 'C’est le chiffre le plus rapide à faire monter, sans toucher au jeu.'];
  } else if (stuck === 'argent') {
    why = `Ils jouent, mais achètent peu : **${pct(a.v)}** d’acheteurs, contre ${pct(a.mid)}.`;
    fix = ['Montre la première offre plus tôt', 'Juste après la première victoire, quand ils ont envie de continuer.'];
  } else if (stuck === 'amis') {
    why = `Tout tient, sauf les amis : ils jouent surtout **seuls**.`;
    fix = ['Donne une raison d’inviter un ami', 'Un bonus à deux, un mode en équipe ou un serveur privé gratuit.'];
  } else {
    const best = [t && 'restent', r && '**reviennent**', d && 'passent la première minute'].filter(Boolean);
    why = `Tes joueurs ${names(best)} mieux que dans la moitié des ${genre}.`;
    fix = n.ads
      ? ['Garde le même budget', 'Regarde la note chaque jour, et coupe les pubs quand l’accueil amène plus de joueurs qu’elles.']
      : ['Lance un test de 3 jours', 'Le jeu tient ses joueurs : il lui en faut plus. Vise 1 000 nouveaux pour que la note soit sûre.'];
  }
  const more = [];
  if (step)
    more.push({
      k: 'etape',
      icon: 'funnels',
      text: `**${pct(step.loss)}** s’arrêtent avant « ${step.name} ».`,
      fix: ['Simplifie cette étape avant le reste', `C’est là que tu perds le plus de monde : ${pct(step.end)} vont au bout.`],
    });
  if (gap)
    more.push({
      k: 'appareil',
      icon: 'phone',
      text: `Sur ${gap.low.name} ils restent **${mins(gap.low.v)}**, sur ${gap.best.name} ${mins(gap.best.v)}.`,
      fix: [`Vérifie les boutons et la fluidité sur ${gap.low.name}`, `${Math.round(gap.low.part)} % de tes joueurs y sont.`],
    });
  // Une étape précise vaut mieux qu'un conseil général : elle passe devant quand le début ou le temps de jeu bloque.
  if (n.verdict === 'home')
    fix = [
      'Coupe les pubs, puis surveille trois jours',
      'L’accueil de Roblox amène plus de nouveaux que tes pubs, et c’est gratuit. S’il baisse, relance un petit budget.',
    ];
  else if (step && ['debut', 'temps'].includes(stuck) && step.loss >= 35 && n.verdict !== 'stop')
    fix = [`Simplifie « ${step.name} »`, `${pct(step.loss)} des nouveaux s’arrêtent juste avant : c’est ta plus grosse perte.`];
  return { why, fix, more, stuck };
}

// ---------- La note ----------
// Toutes les réponses de Roblox sont-elles arrivées ? (une réponse refusée compte aussi : on n'attend pas pour rien)
export function ready(g) {
  const done = NOTE.filter((k) => has(g, k) || (g.q[k] && g.q[k].err)).length,
    marks = !!g.cardsAt && ((g.bm.play && g.bm.s60) || Date.now() - g.cardsAt > 25e3);
  return { ok: done === NOTE.length && marks, done: done + (marks ? 1 : 0), total: NOTE.length + 1 };
}
// Le jour le plus récent à noter : aujourd'hui si le script compte, sinon la dernière journée publiée.
export function freshDay(g) {
  const t = today();
  if (g.days[t]) return t;
  for (let d = t - 1; d > t - 14; d--) if (val(g, 'dau', d).v != null) return d;
  return t - 1;
}
const memo = new WeakMap();
// to : dernier jour compris · n : nombre de jours (0 : autant qu'il en faut, voir `reach`)
export function noteOf(g, to = today(), n = 0) {
  let m = memo.get(g);
  if (!m || m.rev !== g.rev || Date.now() - m.at > 30e3) memo.set(g, (m = { rev: g.rev, at: Date.now(), map: new Map() }));
  const tag = `${to}/${n}`;
  if (!m.map.has(tag)) m.map.set(tag, work(g, to, n));
  return m.map.get(tag);
}
function work(g, to, n) {
  const crowd = reach(to, n, (d) => ({ w: count(g, 'nw', d), d }), BIG),
    nw = Math.round(crowd.n),
    span = crowd.list.map((x) => x.d),
    b = blocks(g, to, n),
    list = BLOCKS.filter((x) => b[x.k] && b[x.k].p != null).map((x) => ({ k: x.k, w: x.w, b: b[x.k] })),
    all = list.reduce((a, x) => a + x.w, 0),
    run = adRun(g),
    ads = !!run && (to >= today() ? run.on : run.from <= to && run.to >= to - 1),
    base = { to, from: span.length ? Math.min(...span) : to, days: n, nw, b, ads };
  if (all < LEAST) return { ...base, p: null, verdict: 'tot' };
  const p = Math.round(list.reduce((a, x) => a + x.b.p * x.w, 0) / all),
    ahead = relay(g, to),
    out = { ...base, p, lv: level(p), word: WORDS[level(p).id], points: all, verdict: decide(p, b, nw, ads, ahead) };
  out.title = VERDICT[out.verdict][ads ? 'on' : 'off'];
  if (out.verdict === 'tot' && nw >= FIRST) out.title = 'Trop tôt pour décider';
  // Le verdict serait-il le même si le hasard avait déplacé ces chiffres ?
  const moved = (x, by) => x && { p: Math.max(0, Math.min(99, x.p + by)) },
    again = (q, by) =>
      SAME[decide(q, { temps: moved(b.temps, by.temps), debut: moved(b.debut, by.debut), retours: moved(b.retours, by.retours) }, nw, ads, ahead)] ===
      SAME[out.verdict];
  out.sure = nw < FIRST || out.verdict === 'tot' ? null : certainty(p, list, all, again);
  return Object.assign(out, speak(out, g));
}
// Ce qui manque pour avoir une note, ou un verdict.
export function lacks(n) {
  if (n.nw < FIRST)
    return `${int(n.nw)} nouveau${n.nw > 1 ? 'x' : ''} joueur${n.nw > 1 ? 's' : ''} sur les ${FIRST} qu’il faut au minimum pour décider.`;
  if (!n.b.retours) return 'Il manque la rétention J1 : elle demande un jour de plus, puis Roblox la publie, souvent vers 18 h.';
  return 'Il manque le temps de jeu ou les repères de Roblox pour ce genre de jeu.';
}
// La note de chaque jour, pour voir si une mise à jour du jeu l'a fait monter.
export function noteLine(g, n = 14, to = today()) {
  const out = [];
  for (let d = to - n + 1; d <= to; d++) {
    const x = noteOf(g, d);
    if (x.p != null && x.nw >= 50) out.push({ d, p: x.p, lv: x.lv, nw: x.nw });
  }
  return out;
}
// Le suivi du test : jour 2 sur 3, nouveaux joueurs, dollars. null si aucune pub récente.
export function testOf(g) {
  const run = adRun(g),
    t = today();
  if (!run || (!run.on && run.to < t - 3)) return null;
  let nw = 0;
  for (let d = run.from; d <= Math.min(run.to, t); d++) nw += count(g, 'nw', d);
  return { ...run, nw: Math.round(nw), day: Math.min(3, run.days), over: run.days > 3 || !run.on };
}
export const bare = (t) => String(t).replace(/\*\*/g, '');
