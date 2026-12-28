// Graphiques : courbes, barres, barres empilées, arrivées / départs, mini-courbes.
// Ils se dessinent quand ils arrivent à l'écran, puis glissent d'une valeur à l'autre sans jamais clignoter.
import { h, s, part, animate, still } from '../core/dom.js';
import { icon } from './icons.js';
import { DAY, HOUR, MIN, msDay, dayLong, dayOf, clock, nf, weekDay, dayNum } from '../core/format.js';
import { cfg, setCfg } from '../core/store.js';

// Palette vérifiée sur la couleur des cartes (contraste et daltonisme). Une couleur désigne toujours la même chose.
export const C = {
  blue: '#338ced',
  orange: '#e76624',
  aqua: '#00a888',
  yellow: '#d28e05',
  magenta: '#e24d8b',
  green: '#0aac23',
  violet: '#9887ef',
  red: '#eb6263',
  ghost: 'var(--ghost)',
};
// Une forme de point par couleur : on reconnaît une courbe même sans distinguer les couleurs.
const FORMS = {
  [C.blue]: 'diamond',
  [C.orange]: 'down',
  [C.violet]: 'dot',
  [C.yellow]: 'square',
  [C.aqua]: 'up',
  [C.magenta]: 'square',
  [C.green]: 'dot',
  [C.red]: 'diamond',
};
const form = (color, x, y, r) => {
  const k = FORMS[color];
  if (k === 'diamond') return `M${x},${y - r * 1.3}L${x + r * 1.3},${y}L${x},${y + r * 1.3}L${x - r * 1.3},${y}Z`;
  if (k === 'square') return `M${x - r},${y - r}H${x + r}V${y + r}H${x - r}Z`;
  if (k === 'up') return `M${x},${y - r * 1.25}L${x + r * 1.25},${y + r * 0.95}H${x - r * 1.25}Z`;
  if (k === 'down') return `M${x},${y + r * 1.25}L${x + r * 1.25},${y - r * 0.95}H${x - r * 1.25}Z`;
  return `M${x - r},${y}a${r},${r} 0 1,0 ${2 * r},0a${r},${r} 0 1,0 ${-2 * r},0Z`;
};

// ---------- Les chiffres d'un point ----------
// Toucher ou cliquer une courbe affiche tous ses chiffres à cet endroit, et ils restent. Un seul graphique à la fois :
// toucher ailleurs les referme ; faire défiler la page, non.
let held = null; // { node, drop } : le graphique qui montre ses chiffres
addEventListener('click', (e) => held && e.target.isConnected && !held.node.contains(e.target) && held.drop(), true);
export const dropTip = () => held && held.drop();
let hinted = null; // la ligne d'aide, écrite sous un seul graphique tant qu'on n'a encore touché aucune courbe

// Une durée depuis le début d'une partie : « 30 s », « 4 min 30 ».
const lasting = (ms) => {
  const t = Math.round(ms / 1000);
  return t < 60 ? `${t} s` : `${Math.floor(t / 60)} min${t % 60 ? ` ${String(t % 60).padStart(2, '0')}` : ''}`;
};

// ---------- Échelles ----------
// Le haut de l'axe et ses graduations sont toujours des nombres ronds (en minutes entières pour les durées).
const STEPS = [
  [1, 4],
  [1.5, 3],
  [2, 4],
  [3, 3],
  [4, 4],
  [5, 5],
  [6, 3],
  [8, 4],
  [10, 5],
];
function niceMax(v) {
  if (!(v > 0)) return 1;
  const e = 10 ** Math.floor(Math.log10(v)),
    m = v / e;
  return STEPS.find((x) => m <= x[0] + 1e-9)[0] * e;
}
function ticksOf(max, whole) {
  if (whole && max <= 5) return Array.from({ length: Math.ceil(max) + 1 }, (_, i) => i);
  const m = max / 10 ** Math.floor(Math.log10(max) + 1e-9),
    k = (STEPS.find((x) => Math.abs(x[0] - m) < 1e-6) || [0, 4])[1];
  return Array.from({ length: k + 1 }, (_, i) => (max * i) / k);
}
function xTicks([a, b], kind, w) {
  const out = [],
    room = Math.max(2, Math.floor(w / (kind === 'day' ? 74 : 62)));
  if (kind === 'week') {
    const tight = w / (Math.round((b - a) / DAY) + 1) < 58; // sur téléphone : « S 26 »
    for (let d = dayOf(b); d * DAY >= a - 1; d--) out.push([d * DAY, `${tight ? weekDay(d).charAt(0).toUpperCase() : weekDay(d)} ${dayNum(d)}`]);
    return out;
  }
  if (kind === 'day') {
    const n = Math.round((b - a) / DAY) + 1,
      step = Math.max(1, Math.ceil(n / room));
    for (let d = dayOf(b); d * DAY >= a - 1; d -= step) out.push([d * DAY, msDay(d * DAY)]);
    return out.reverse();
  }
  if (kind === 'span') {
    for (let m = 0; m * MIN <= b; m += Math.max(1, Math.ceil(b / MIN / room))) out.push([m * MIN, `${m} min`]);
    return out;
  }
  const steps = [5, 10, 15, 30, 60, 120, 180, 240, 360].map((m) => m * MIN),
    step = steps.find((x) => (b - a) / x <= room) || 6 * HOUR,
    off = new Date(a).getTimezoneOffset() * MIN;
  for (let t = Math.ceil((a - off) / step) * step + off; t <= b; t += step) out.push([t, kind === 'hour' ? `${new Date(t).getHours()} h` : clock(t)]);
  return out;
}
// Courbe lisse qui ne dépasse jamais les points (interpolation monotone).
function path(p) {
  const n = p.length;
  if (!n) return '';
  if (n < 3) return 'M' + p.map((q) => q[0].toFixed(1) + ',' + q[1].toFixed(1)).join('L');
  const dx = [],
    m = [],
    t = [];
  for (let i = 0; i < n - 1; i++) {
    dx.push(p[i + 1][0] - p[i][0] || 1e-6);
    m.push((p[i + 1][1] - p[i][1]) / dx[i]);
  }
  t.push(m[0]);
  for (let i = 1; i < n - 1; i++)
    t.push(m[i - 1] * m[i] <= 0 ? 0 : (3 * (dx[i - 1] + dx[i])) / ((2 * dx[i] + dx[i - 1]) / m[i - 1] + (dx[i] + 2 * dx[i - 1]) / m[i]));
  t.push(m[n - 2]);
  let d = `M${p[0][0].toFixed(1)},${p[0][1].toFixed(1)}`;
  for (let i = 0; i < n - 1; i++)
    d += `C${(p[i][0] + dx[i] / 3).toFixed(1)},${(p[i][1] + (t[i] * dx[i]) / 3).toFixed(1)} ${(p[i + 1][0] - dx[i] / 3).toFixed(1)},${(p[i + 1][1] - (t[i + 1] * dx[i]) / 3).toFixed(1)} ${p[i + 1][0].toFixed(1)},${p[i + 1][1].toFixed(1)}`;
  return d;
}
// Coupe un tracé là où il manque des données.
function pieces(p, raw, gap) {
  if (!gap || p.length < 2) return [p];
  const out = [[p[0]]];
  for (let i = 1; i < p.length; i++)
    if (raw[i][0] - raw[i - 1][0] > gap) out.push([p[i]]);
    else out[out.length - 1].push(p[i]);
  return out;
}
function bar(x, y0, y1, w) {
  // barre arrondie du côté de la donnée
  const up = y1 <= y0,
    hh = Math.abs(y0 - y1),
    r = Math.min(4, w / 2, hh),
    k = up ? 1 : -1;
  if (hh < 0.4) return '';
  return `M${x},${y0}V${y1 + k * r}Q${x},${y1} ${x + r},${y1}H${x + w - r}Q${x + w},${y1} ${x + w},${y1 + k * r}V${y0}Z`;
}
const at = (p, x) => {
  // valeur d'une courbe à l'abscisse x, pour passer en douceur d'un tracé à l'autre
  if (!p.length) return null;
  if (x <= p[0][0]) return p[0][1];
  if (x >= p[p.length - 1][0]) return p[p.length - 1][1];
  let i = 1;
  while (p[i][0] < x) i++;
  const [a, b] = [p[i - 1], p[i]];
  return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0] || 1);
};
let uid = 0;

/* Un graphique complet.
   series : [{ id, name, color, p: [[x, y, provenance?, plus?]], area?, fill?, ghost?, guide?, soon?, wait?, dots? }]
     guide : ligne de repère qui bouge avec les jours · dots : couleur de chaque point · « cours » : dernier point relié en pointillés
     soon : une prévision, tracée en points ronds avec un bout creux
     wait : un vrai chiffre que Roblox peut encore changer, tracé en tirets · fill : remplir sous la courbe même s'il y en a plusieurs
     plus : { now } le point est une prévision, et voilà ce qui est compté pour l'instant · { app } ce que l'application avait calculé
   type : line (par défaut) · bars · stack · mirror (arrivées vers le haut, départs vers le bas)
   x : day · hour · minute        dom : bornes de l'axe horizontal
   fmt : écriture d'une valeur    axis : écriture sur l'axe
   refs : [{ v, name }] lignes de repère      vs : [id, id de référence, texte] pour l'écart dans l'info-bulle
   pick : appelé avec l'abscisse d'un point cliqué à la souris       under : légende sous le graphique
   gap : la ligne s'interrompt quand deux points sont plus éloignés que ça (un CTR n'existe pas les jours sans pub)
   hub : plusieurs courbes à comparer, comme sur le Creator Hub : valeurs affichées à côté des courbes, légende en dessous
     sel : abscisse mise en avant · flags : [{ x, text }] moments marqués · hide : { list, set } courbes masquées, à retenir */
export function chart(o) {
  return part('chart', 'div', o.hub ? 'chartbox hub' : 'chartbox', o, (node, first) => {
    let o = first,
      w = 0,
      off = new Set(first.hide ? first.hide.list : []),
      hot = null,
      table = false,
      seen = still(),
      shown = null,
      stop = () => {},
      k = seen ? 1 : 0,
      hoverX = null, // l'endroit montré
      pin = null, // l'endroit gardé après un toucher ou un clic
      press = null, // le toucher en cours : ce qui était gardé avant, et s'il a glissé
      lifted = -1e9, // quand le doigt s'est levé : le clic qui suit est déjà traité
      steps = false; // gardé au doigt : deux flèches pour avancer point par point
    const id = 'c' + ++uid,
      legend = h('div', { class: 'legend' }),
      svg = s('svg', { class: 'chart', role: 'img' }),
      grid = s('g'),
      marks = s('g', { 'clip-path': `url(#${id})` }),
      over = s('g'),
      clip = s('rect', { x: 0, y: -20, height: 2000, width: 0 }),
      sheet = h('div', { class: 'tablewrap' }),
      tags = h('div', { class: 'tags' }),
      view = h('div', { class: 'cvs' }, svg, tags),
      hint = h('small', { class: 'taphint', hidden: true });
    svg.append(s('defs', null, s('clipPath', { id }, clip)), grid, marks, over);
    if (first.hub || first.under) node.append(view, sheet, legend, hint);
    else node.append(legend, view, sheet, hint);
    const live = () => o.series.filter((x) => !off.has(x.id));
    const L = () => (o.bare ? 0 : Math.max(26, ...ticksFor(target.y[1]).map((t) => label(t).length * 6.7 + 10)));
    const label = (v) => (o.axis || o.fmt)(Math.abs(v));
    const unit = () => o.unit || 1;
    const ticksFor = (max) => ticksOf(max / unit(), o.whole).map((v) => v * unit());
    function goal() {
      // ce que le graphique doit montrer une fois l'animation finie
      const list = live(),
        xs = list.flatMap((q) => q.p.map((p) => p[0]));
      const x = o.dom || (xs.length ? [Math.min(...xs), Math.max(...xs)] : [0, 1]);
      let top = 0;
      if (o.type === 'stack') {
        const t = new Map();
        for (const q of list) for (const p of q.p) t.set(p[0], (t.get(p[0]) || 0) + p[1]);
        top = Math.max(0, ...t.values());
      } else for (const q of list) if (!q.guide) for (const p of q.p) if (p[1] > top) top = p[1];
      for (const q of list) if (q.guide) for (const p of q.p) if (p[1] <= top * 2.2 || !top) top = Math.max(top, p[1] * 1.08);
      for (const r of o.refs || []) if (r.v <= top * 2.4 || !top) top = Math.max(top, r.v * 1.06);
      let max = niceMax((top * 1.04) / unit()) * unit();
      if (o.whole) max = Math.max(o.whole === true ? 4 : o.whole, max);
      if (o.max) max = o.max;
      return { x, y: [o.type === 'mirror' ? -max : 0, max], p: new Map(list.map((q) => [q.id, q.p.map((p) => [p[0], p[1]])])) };
    }
    function mix(a, b, t) {
      const f = (u, v) => u + (v - u) * t,
        p = new Map();
      for (const [key, list] of b.p) {
        const was = a.p.get(key);
        p.set(
          key,
          list.map(([x, y]) => [x, f(was && was.length ? at(was, x) : 0, y)]),
        );
      }
      return { x: [f(a.x[0], b.x[0]), f(a.x[1], b.x[1])], y: [f(a.y[0], b.y[0]), f(a.y[1], b.y[1])], p };
    }
    let box = null,
      target = goal();
    function draw(g) {
      if (!w) return;
      shown = g;
      const H = o.h || 210,
        l = L(),
        r = o.bare ? 0 : o.hub ? 16 : 8,
        t = o.bare ? 3 : 10,
        b = o.bare ? 3 : 24,
        ph = H - t - b,
        slots = o.type && o.type !== 'line',
        pad = slots ? Math.min(14, (w - l - r) / (o.slots || 10) / 2) : o.bare ? 0 : 5;
      const X = (v) => l + pad + ((v - g.x[0]) / (g.x[1] - g.x[0] || 1)) * (w - l - r - 2 * pad),
        Y = (v) => t + ph - ((v - g.y[0]) / (g.y[1] - g.y[0] || 1)) * ph;
      box = { X, Y, l, r, t, ph, H };
      svg.setAttribute('viewBox', `0 0 ${w} ${H}`);
      svg.setAttribute('height', H);
      if (!o.bare) {
        const lines = o.type === 'mirror' ? [-g.y[1], 0, g.y[1]] : ticksFor(target.y[1]);
        grid.replaceChildren(
          ...lines
            .filter((v) => Y(v) > -2 && Y(v) < H)
            .map((v) =>
              s(
                'g',
                null,
                s('line', { x1: l, x2: w - r, y1: Y(v), y2: Y(v), class: v === 0 ? 'base' : 'gl' }),
                text(l - 8, Y(v) + 3.6, label(v), 'end'),
              ),
            ),
          ...xTicks(g.x, o.x || 'day', w - l - r)
            .map(([v, tx]) => {
              const x = X(v);
              return x < l - 1 || x > w - r + 1 ? null : text(Math.max(l + 12, Math.min(w - r - 14, x)), H - 6, tx, 'middle');
            })
            .filter(Boolean),
          ...(o.refs || [])
            .filter((q) => q.v <= g.y[1])
            .flatMap((q) => [
              s('line', { x1: l, x2: w - r, y1: Y(q.v), y2: Y(q.v), class: 'ref' }),
              text(w - r - 2, Y(q.v) - 5, `${q.name} · ${o.fmt(q.v)}`, 'end', 'reft'),
            ]),
          ...(o.flags || [])
            .filter((q) => q.x >= g.x[0] && q.x <= g.x[1])
            .flatMap((q) => {
              const x = X(q.x),
                left = x > (l + w - r) / 2;
              return [
                s('line', { x1: x, x2: x, y1: t - 6, y2: t + ph, class: 'flag' }),
                text(left ? x - 7 : x + 7, t + 5, q.text, left ? 'end' : 'start', 'reft'),
              ];
            }),
        );
        if (o.sel != null && o.sel >= g.x[0] && o.sel <= g.x[1])
          grid.prepend(s('line', { x1: X(o.sel), x2: X(o.sel), y1: t - 6, y2: t + ph, class: 'selx' }));
      }
      const list = live(),
        kids = [];
      if (slots) {
        const n = o.slots || Math.max(1, ...list.map((q) => q.p.length)),
          slot = (w - l - r - 2 * pad) / Math.max(1, n - 1),
          bw = Math.max(1.5, Math.min(24, slot * (n > 60 ? 0.86 : 0.68))),
          base = new Map();
        for (const q of list) {
          const sign = o.type === 'mirror' && q.down ? -1 : 1,
            parts = [],
            soft = [];
          (g.p.get(q.id) || []).forEach(([x, v], i) => {
            const grow = Math.max(0, Math.min(1, k * 1.7 - (i / (g.p.get(q.id).length || 1)) * 0.7)),
              from = o.type === 'stack' ? base.get(x) || 0 : 0,
              y0 = Y(from * sign),
              y1 = Y((from + v) * sign),
              gap = o.type === 'stack' && from ? 2 : 0;
            const d = bar(X(x) - bw / 2, y0 - gap, y0 - gap + (y1 - y0 + gap) * grow, bw),
              src = (q.p[i] || [])[2];
            if (d) (src === 'cours' || src === 'appli' ? soft : parts).push(d);
            base.set(x, from + v);
          });
          kids.push(s('path', { d: parts.join(''), fill: q.color }), s('path', { d: soft.join(''), fill: q.color, opacity: 0.62 }));
        }
        clip.setAttribute('width', w);
      } else {
        const rankOf = (q) => (q.guide ? 0 : q.ghost ? 1 : q.id === hot ? 3 : 2),
          // Une prévision ne ressemble jamais à un chiffre mesuré : des points ronds, un bout creux, et le mot « prévu ».
          dotted = (d, color) => kids.push(s('path', { d, class: 'ln fc', stroke: color, 'vector-effect': 'non-scaling-stroke' })),
          hollow = (x, y, color, word) => {
            if (k < 0.97) return;
            kids.push(s('circle', { cx: x, cy: y, r: 5, class: 'soon', stroke: color }));
            const left = x > w * 0.6;
            kids.push(text(left ? x - 10 : x + 10, y < t + 16 ? y + 15 : y - 9, word, left ? 'end' : 'start', 'reft'));
          },
          byDay = !o.bare && ((o.x || 'day') === 'day' || o.x === 'week');
        for (const q of [...list].sort((a, b) => rankOf(a) - rankOf(b))) {
          const p = (g.p.get(q.id) || []).map(([x, v]) => [X(x), Y(v)]);
          if (!p.length) continue;
          const e = p[p.length - 1];
          if (q.guide) {
            kids.push(s('path', { d: path(p), class: 'ln gd', stroke: q.color, 'vector-effect': 'non-scaling-stroke' }));
            if (e[1] > t) kids.push(text(w - r - 2, e[1] - 6, q.tag || q.name, 'end', 'reft'));
            continue;
          }
          if (q.soon) {
            dotted(p.length > 1 ? path(p) : '', q.color);
            hollow(e[0], e[1], q.color, `prévu ${o.fmt(q.p[q.p.length - 1][1])}`);
            continue;
          }
          const tail = q.p[q.p.length - 1] || [],
            ahead = !q.ghost && tail[2] === 'cours' && tail[3] && tail[3].now != null, // ce point est une prévision
            open = !q.ghost && p.length > 1 && tail[2] === 'cours', // journée pas finie
            solid = open ? p.slice(0, -1) : p,
            runs = pieces(solid, g.p.get(q.id), o.gap),
            d = runs.map((r) => (r.length > 1 ? path(r) : `M${r[0][0].toFixed(1)},${r[0][1].toFixed(1)}h.01`)).join(''),
            z = solid[solid.length - 1];
          if (q.area !== false && !q.ghost && (q.fill || list.filter((x) => !x.ghost && !x.guide && !x.soon).length === 1))
            kids.push(
              s('path', {
                d: runs.map((r) => (r.length > 1 ? `${path(r)}L${r[r.length - 1][0]},${Y(0)}L${r[0][0]},${Y(0)}Z` : '')).join(''),
                fill: q.color,
                opacity: 0.13 * Math.min(1, k * 1.4),
              }),
            );
          kids.push(
            s('path', {
              d,
              class: q.ghost ? 'ln gh' : 'ln' + (q.wait ? ' wt' : '') + (o.hub ? ' hb' : '') + (hot && q.id === hot ? ' hot' : ''),
              stroke: q.color,
              'vector-effect': 'non-scaling-stroke',
            }),
          );
          if (open && !(o.gap && g.p.get(q.id)[p.length - 1][0] - g.p.get(q.id)[p.length - 2][0] > o.gap)) {
            const d = `M${z[0]},${z[1]}L${e[0]},${e[1]}`;
            if (ahead) dotted(d, q.color);
            else kids.push(s('path', { d, class: 'ln op', stroke: q.color, 'vector-effect': 'non-scaling-stroke' }));
          }
          if (ahead) {
            // du chiffre compté pour l'instant (point plein) à la prévision de ce soir (point creux), une barre en pointillé
            const y = Y(tail[3].now);
            if (Math.abs(y - e[1]) > 9) {
              kids.push(s('line', { x1: e[0], x2: e[0], y1: y, y2: e[1] + (y > e[1] ? 6 : -6), class: 'ln fc', stroke: q.color }));
              if (k > 0.97) kids.push(s('circle', { cx: e[0], cy: y, r: 4, fill: q.color, class: 'end beat' }));
            }
            hollow(e[0], e[1], (q.dots && q.dots(tail)) || q.color, 'prévu');
          }
          const room = (w - l - r) / Math.max(1, (g.x[1] - g.x[0]) / ((p.length > 1 ? q.p[1][0] - q.p[0][0] : DAY) || DAY)); // place entre deux points
          if (o.hub) {
            const size = q.id === hot ? 4.6 : 3.7,
              list2 = room > 13 || p.length === 1 ? p : [e];
            list2.forEach((c) => kids.push(s('path', { d: form(q.color, c[0], c[1], size), fill: q.color, class: 'pt' })));
            continue;
          }
          if (byDay && !q.ghost && !q.dots && room > 15)
            p.slice(0, -1).forEach((c) => kids.push(s('circle', { cx: c[0], cy: c[1], r: 3.1, fill: q.color, class: 'end' })));
          if (q.dots)
            (ahead ? p.slice(0, -1) : p).forEach((c, i) =>
              kids.push(s('circle', { cx: c[0], cy: c[1], r: 5, fill: q.dots(q.p[i]) || q.color, class: 'end' })),
            );
          if (!q.ghost && !ahead && !o.bare && k > 0.97)
            kids.push(
              s('circle', {
                cx: e[0],
                cy: e[1],
                r: q.dots ? 5 : 4,
                fill: (q.dots && q.dots(q.p[q.p.length - 1])) || q.color,
                class: 'end' + (o.live || open ? ' beat' : ''),
              }),
            );
          if (p.length === 1 && !ahead) kids.push(s('circle', { cx: e[0], cy: e[1], r: 4, fill: q.color, class: 'end' }));
        }
        clip.setAttribute('width', l + (w - l) * k + 10 * k);
      }
      marks.replaceChildren(...kids);
      if (hoverX != null) hover();
    }
    const text = (x, y, value, anchor, cls) => {
      const n = s('text', { x, y, 'text-anchor': anchor, class: cls || 'ax' });
      n.textContent = value;
      return n;
    };
    function go(ms) {
      // passe de l'état affiché à l'état voulu
      stop();
      const a = shown,
        b = (target = goal()),
        k0 = k;
      if (!a || !seen || (ms === 0 && k0 >= 1)) {
        draw(b);
        return;
      }
      // k0 < 1 : le tracé d'arrivée était en route, il se termine en même temps
      stop = animate(k0 < 1 ? Math.max(ms, 700) : ms, (t) => {
        k = k0 + (1 - k0) * t;
        draw(ms === 0 ? b : mix(a, b, t));
      });
    }
    function appear() {
      if (seen) return;
      seen = true;
      stop();
      stop = animate(950, (t) => {
        k = t;
        draw(target);
      });
    }
    const points = () => [...new Set(live().flatMap((q) => q.p.map((p) => p[0])))].sort((a, b) => a - b);
    const closest = (xs, x) => (xs.length ? xs.reduce((a, b) => (Math.abs(b - x) < Math.abs(a - x) ? b : a)) : null);
    // Les courbes qui ont un chiffre à cet endroit. Une suite (prévision, pas encore validé) commence au dernier point de la vraie courbe : on ne le dit pas deux fois.
    function at(x) {
      const l = live()
        .map((q) => ({ q, p: q.p.find((y) => y[0] === x) }))
        .filter((z) => z.p);
      return l.filter((z) => !((z.q.soon || z.q.wait) && l.some((y) => y !== z && y.q.color === z.q.color && !y.q.ghost && !y.q.guide)));
    }
    function hover() {
      const x = closest(points(), hoverX);
      if (x == null || !box) return;
      const px = box.X(x),
        list = at(x),
        kids = [s('line', { x1: px, x2: px, y1: box.t, y2: box.t + box.ph, class: 'cross' })];
      for (const { q, p } of list) {
        const y = box.Y(p[1]);
        if (o.hub)
          kids.push(
            s('circle', { cx: px, cy: y, r: 10, fill: q.color, class: 'halo' }),
            s('path', { d: form(q.color, px, y, 5.2), fill: q.color, class: 'pt' }),
          );
        else if ((!o.type || o.type === 'line') && !q.guide)
          kids.push(
            s('circle', {
              cx: px,
              cy: y,
              r: q.dots ? 6.5 : 4.5,
              fill: q.ghost ? 'var(--mut)' : (q.dots && q.dots(p)) || q.color,
              class: 'end',
            }),
          );
      }
      over.replaceChildren(...kids);
      pills(x, list, px);
      readout(x);
    }
    const dayText = (x) =>
      o.tipX
        ? o.tipX(x)
        : (o.x || 'day') === 'day' || o.x === 'week'
          ? dayLong(dayOf(x))
          : o.x === 'hour'
            ? `${new Date(x).getHours()} h – ${(new Date(x).getHours() + 1) % 24} h`
            : clock(x);
    // Les chiffres d'une courbe à cet endroit : [{ y, name, v, color }]. Une prévision donne aussi ce qui est déjà compté, un ancien jour ce que l'application avait calculé.
    function figures({ q, p }) {
      const color = (q.dots && q.dots(p)) || q.color,
        more = p[3] || {},
        one = { y: box.Y(p[1]), name: q.guide ? `Repère ${q.name}` : q.name, v: o.fmt(p[1]), color, thin: q.ghost || q.guide, hot: q.id === hot };
      if (more.now != null)
        return [
          { ...one, name: 'Prévu ce soir', v: `≈ ${one.v}`, thin: true },
          { ...one, name: 'Compté pour l’instant', v: o.fmt(more.now), y: box.Y(more.now), color: q.color },
        ];
      if (q.soon) return [{ ...one, name: 'Prévu', v: `≈ ${one.v}`, thin: true }];
      return more.app != null ? [one, { y: box.Y(more.app), name: 'Calcul de l’appli', v: o.fmt(more.app), color: '#8d8178', thin: true }] : [one];
    }
    // La petite phrase au-dessus des chiffres : l'écart avec hier, le total, ou d'où vient le chiffre.
    function remark(x, list) {
      const own = o.foot && o.foot(x);
      if (own) return own;
      if (o.type === 'stack' && list.length > 1) return { text: `Total ${o.fmt(list.reduce((a, z) => a + z.p[1], 0))}` };
      if (o.vs) {
        const [a, b] = o.vs.map((id) => list.find((z) => z.q.id === id));
        if (a && b && b.p[1]) {
          const v = (a.p[1] / b.p[1] - 1) * 100;
          return { text: `${v >= 0 ? '▲' : '▼'} ${nf(Math.abs(v) < 10 ? 1 : 0).format(Math.abs(v))} % ${o.vs[2]}`, cls: v >= 0 ? 'g' : 'b' };
        }
      }
      if (o.hub) return null;
      const src = list.map((z) => z.p[2]).find((z) => z === 'appli' || z === 'cours');
      return src ? { text: src === 'cours' ? 'Journée en cours, calculée en direct' : 'Calculé par l’appli' } : null;
    }
    // Une étiquette par chiffre, à côté de son point ; elles s'écartent pour ne jamais se recouvrir. Le jour est écrit dessous.
    function pills(x, list, px) {
      const made = list.flatMap(figures).map((f) => ({
          y: f.y - 13,
          el: h(
            'div',
            { class: 'pl' + (f.hot ? ' hot' : '') },
            h('i', { style: `background:${f.color}`, class: f.thin ? 'gh' : '' }),
            h('span', null, f.name),
            h('b', null, f.v),
          ),
        })),
        note = remark(x, list),
        both = steps && pin === x,
        xs = both ? points() : [],
        arrow = (n, label) =>
          h('button', { type: 'button', 'data-go': n, 'aria-label': label, disabled: x === (n < 0 ? xs[0] : xs[xs.length - 1]) }, n < 0 ? '‹' : '›'),
        when = h(
          'div',
          { class: 'pl day' + (both ? ' both' : '') },
          both ? arrow(-1, 'Point d’avant') : null,
          h('span', null, dayText(x)),
          both ? arrow(1, 'Point d’après') : null,
        );
      made.sort((a, b) => a.y - b.y);
      if (note) made.unshift({ y: (made.length ? made[0].y : 26) - 26, el: h('div', { class: 'pl foot ' + (note.cls || '') }, note.text) });
      tags.replaceChildren(...made.map((m) => m.el), when);
      const left = px > w * 0.52,
        room = left ? px - 17 : w - px - 17;
      // une seule étiquette, trop large pour tenir à côté : elle passe au-dessus de son point au lieu de le cacher
      if (made.length === 1 && made[0].el.offsetWidth > room) made[0].y += made[0].y > 30 ? -29 : 29;
      const floor = box.H - (both ? 58 : 51), // juste au-dessus de l'étiquette du jour
        step = Math.min(28, Math.max(23, floor / Math.max(1, made.length - 1)));
      // un repère plus haut que l'axe s'écrit tout en haut
      made.forEach((m, i) => {
        m.y = Math.max(m.y, i ? made[i - 1].y + step : 0);
      });
      for (let i = made.length - 1, top = floor; i >= 0; i--) {
        made[i].y = Math.min(made[i].y, top);
        top = made[i].y - step;
      }
      const up = Math.max(0, -made.reduce((a, m) => Math.min(a, m.y), 0)), // trop d'étiquettes pour la hauteur : tout descend
        put = (n, a, b) => {
          n.style.transform = `translate(${Math.round(a)}px,${Math.round(b)}px)`;
        };
      for (const m of made) {
        const z = m.el.offsetWidth;
        put(m.el, left ? Math.max(2, px - z - 15) : Math.max(2, Math.min(w - z - 2, px + 15)), m.y + up);
      }
      // avec les flèches, l'étiquette reste au milieu : on peut toucher plusieurs fois sans la poursuivre
      const z = when.offsetWidth;
      put(when, both ? (w - z) / 2 : Math.max(2, Math.min(w - z - 2, px - z / 2)), box.H - (both ? 29 : 23) + up);
    }
    // Les chiffres de la légende : ceux du jour touché, sinon du jour mis en avant, sinon du dernier jour.
    function readout(x) {
      if (!o.hub) return;
      const xs = o.series.filter((q) => !q.guide).flatMap((q) => q.p.map((p) => p[0])),
        d = x != null ? x : o.sel != null && xs.includes(o.sel) ? o.sel : xs.length ? Math.max(...xs) : null;
      for (const n of legend.querySelectorAll('b[data-q]')) {
        const q = o.series.find((y) => y.id === n.dataset.q),
          p = q && q.p.find((y) => y[0] === d),
          t = p ? o.fmt(p[1]) : '—';
        if (n.textContent !== t) n.textContent = t;
      }
      const lw = legend.querySelector('.lw');
      if (lw && d != null)
        lw.textContent =
          (o.x || 'day') === 'day' || o.x === 'week'
            ? msDay(d)
            : o.x === 'hour'
              ? `${new Date(d).getHours()} h`
              : o.x === 'span'
                ? `après ${lasting(d)}`
                : clock(d);
    }
    function light(q) {
      if (hot === q) return hoverX != null && hover();
      hot = q;
      return shown && k >= 1 ? draw(shown) : null;
    }
    // Le point sous le doigt ou la souris. Au doigt, toucher les bords donne le premier ou le dernier.
    function under(e) {
      if (!box || !shown) return null;
      const r = svg.getBoundingClientRect(),
        px = ((e.clientX - r.left) * w) / (r.width || 1);
      if (e.pointerType !== 'touch' && (px < box.l - 14 || px > w - box.r + 14)) return null;
      const xs = points();
      return xs.length ? xs.reduce((a, b) => (Math.abs(box.X(b) - px) < Math.abs(box.X(a) - px) ? b : a)) : null;
    }
    // Montre les chiffres d'un point. e : le doigt ou la souris, pour épaissir la courbe la plus proche.
    function look(x, e) {
      if (held && held.node !== node) held.drop();
      held = { node, drop };
      hoverX = x;
      if (!o.hub || !e) return hover();
      const y = e.clientY - svg.getBoundingClientRect().top,
        near = at(x).sort((a, b) => Math.abs(box.Y(a.p[1]) - y) - Math.abs(box.Y(b.p[1]) - y))[0];
      return light(near ? near.q.id : null);
    }
    function drop() {
      if (held && held.node === node) held = null;
      pin = hoverX = null;
      steps = false;
      over.replaceChildren();
      tags.replaceChildren();
      readout(null);
      if (o.hub) light(null);
    }
    // La souris s'en va, ou le doigt faisait défiler la page : on revient au point gardé.
    const back = () => (pin != null ? look(pin) : hoverX != null ? drop() : null);
    // Le toucher ou le clic est fini : ce point reste affiché. Le retoucher le referme.
    function settle(e) {
      const x = under(e),
        was = press;
      press = null;
      if (x == null) return back();
      if (was && was.pin === x && !was.slid) return drop();
      pin = x;
      steps = e.pointerType !== 'mouse';
      look(x, e);
      if (!cfg.tap) setCfg('tap', true);
      if (hinted) hinted.hidden = true;
      return o.pick && e.pointerType === 'mouse' ? o.pick(x) : null;
    }
    function step(n) {
      const xs = points(),
        x = xs[xs.indexOf(closest(xs, pin)) + n];
      if (x == null) return;
      pin = x;
      look(x);
    }
    const flip = (q) => {
      if (off.has(q.id)) off.delete(q.id);
      else if (off.size < o.series.filter((x) => !x.guide).length - 1) off.add(q.id);
      if (o.hide) o.hide.set([...off]);
      head();
      go(420);
    };
    function head() {
      const many = o.series.filter((q) => !q.guide).length > 1 || o.series.some((q) => q.wait); // des tirets seuls s'expliquent aussi
      svg.setAttribute('aria-label', o.title || o.series.map((q) => q.name).join(', '));
      legend.className = o.hub || o.under ? 'legend under' : 'legend';
      legend.replaceChildren(
        ...(o.hub ? [h('small', { class: 'lw' })] : []),
        ...(many
          ? o.series
              .filter((q) => !q.guide)
              .map((q) =>
                h(
                  'button',
                  {
                    class: 'lg' + (off.has(q.id) ? ' off' : ''),
                    type: 'button',
                    'aria-pressed': String(!off.has(q.id)),
                    title: o.hub ? (off.has(q.id) ? 'Montrer cette courbe' : 'Masquer cette courbe') : null,
                    onclick: () => flip(q),
                    onpointerenter: (e) => {
                      if (o.hub && e.pointerType === 'mouse' && !off.has(q.id)) light(q.id);
                    },
                    onpointerleave: (e) => {
                      if (o.hub && e.pointerType === 'mouse') light(null);
                    },
                  },
                  o.hub || q.soon || q.wait
                    ? s(
                        'svg',
                        { width: 26, height: 12, viewBox: '0 0 26 12', 'aria-hidden': 'true' },
                        s('line', {
                          x1: q.soon ? 3 : 1,
                          x2: 25,
                          y1: 6,
                          y2: 6,
                          stroke: q.color,
                          'stroke-width': q.soon ? 3 : 2.4,
                          'stroke-linecap': 'round',
                          'stroke-dasharray': q.soon ? '0 6' : q.wait ? '5 5' : null,
                        }),
                        q.soon || q.wait ? null : s('path', { d: form(q.color, 13, 6, 3.6), fill: q.color }),
                      )
                    : h('i', { class: q.ghost ? 'gh' : '', style: `background:${q.color}` }),
                  h('span', null, q.name),
                  o.hub ? h('b', { 'data-q': q.id }) : null,
                ),
              )
          : []),
        ...(o.bare
          ? []
          : [
              h(
                'button',
                {
                  class: 'lg tb' + (table ? ' on' : ''),
                  type: 'button',
                  title: table ? 'Voir la courbe' : 'Voir les chiffres',
                  'aria-label': table ? 'Voir la courbe' : 'Voir les chiffres',
                  onclick: () => {
                    table = !table;
                    head();
                  },
                },
                icon(table ? 'curve' : 'table', 15),
              ),
            ]),
      );
      legend.hidden = !!o.bare;
      readout(null);
      view.hidden = table;
      sheet.hidden = !table;
      if (table) {
        const xs = [...new Set(o.series.flatMap((q) => q.p.map((p) => p[0])))].sort((a, b) => b - a).slice(0, 400),
          byDay = (o.x || 'day') === 'day' || o.x === 'week',
          name = (x) => (byDay ? msDay(x) : o.x === 'span' ? lasting(x) : clock(x));
        sheet.replaceChildren(
          h(
            'table',
            null,
            h(
              'thead',
              null,
              h(
                'tr',
                null,
                h('th', null, byDay ? 'Jour (UTC)' : o.x === 'span' ? 'Après' : 'Heure'),
                o.series.map((q) => h('th', null, q.name)),
              ),
            ),
            h(
              'tbody',
              null,
              xs.map((x) =>
                h(
                  'tr',
                  null,
                  h('td', null, name(x)),
                  o.series.map((q) => {
                    const p = q.p.find((y) => y[0] === x);
                    if (!p) return h('td', null, '—');
                    const more = p[3] || {};
                    return h('td', null, more.now != null ? `${o.fmt(more.now)} (prévu ≈ ${o.fmt(p[1])})` : `${q.soon ? '≈ ' : ''}${o.fmt(p[1])}`);
                  }),
                ),
              ),
            ),
          ),
        );
      }
    }
    head();
    const on = (t, f) => svg.addEventListener(t, f);
    on('pointerdown', (e) => {
      const x = under(e),
        touch = e.pointerType === 'touch';
      press = { pin, x: e.clientX, y: e.clientY, slid: false, on: !touch, wait: 0 };
      if (x == null) return;
      // Au doigt, on attend de savoir s'il fait défiler la page : les étiquettes ne clignotent pas au passage.
      if (touch)
        press.wait = setTimeout(() => {
          press.on = true;
          look(x, e);
        }, 120);
      else look(x, e);
    });
    on('pointermove', (e) => {
      if (press) {
        const dx = Math.abs(e.clientX - press.x),
          dy = Math.abs(e.clientY - press.y);
        if (dx + dy > 9) press.slid = true;
        if (!press.on) {
          if (dx < 8 || dx < dy) return;
          clearTimeout(press.wait);
          press.on = true;
        }
      }
      const x = under(e);
      if (x != null) look(x, e);
      else back();
    });
    on('pointerup', (e) => {
      if (press) clearTimeout(press.wait);
      if (e.pointerType !== 'touch') return;
      lifted = e.timeStamp;
      settle(e);
    });
    on('pointercancel', () => {
      if (press) clearTimeout(press.wait);
      press = null;
      back();
    });
    on('pointerleave', (e) => e.pointerType !== 'touch' && back());
    on('click', (e) => e.timeStamp - lifted > 700 && settle(e));
    // Les flèches de l'étiquette du jour. Elles répondent dès qu'on appuie : l'étiquette peut être redessinée entre-temps.
    for (const type of ['pointerdown', 'click'])
      tags.addEventListener(type, (e) => {
        const b = e.target.closest('[data-go]');
        if (!b || (type === 'click' && e.timeStamp - lifted < 700)) return;
        lifted = e.timeStamp;
        step(Number(b.dataset.go));
      });
    // L'aide, sous un seul graphique, jusqu'au premier toucher. Attendre un instant : l'écran d'avant s'en va.
    const help = setTimeout(() => {
      if (cfg.tap || first.bare || (hinted && hinted.isConnected)) return;
      hinted = hint;
      hint.textContent = matchMedia('(pointer: coarse)').matches
        ? 'Touche la courbe pour voir ses chiffres, point par point.'
        : 'Clique sur la courbe pour garder ses chiffres affichés.';
      hint.hidden = false;
    }, 500);
    const ro = new ResizeObserver(() => {
      const n = Math.round(node.clientWidth);
      if (n && n !== w) {
        w = n;
        go(0);
      }
    });
    ro.observe(node);
    w = Math.round(node.clientWidth);
    draw(target);
    const io = new IntersectionObserver(
      (e) => {
        if (e.some((x) => x.isIntersecting)) {
          io.disconnect();
          setTimeout(appear, 120);
        }
      },
      { threshold: 0.15 },
    );
    if (!seen) io.observe(node);
    return {
      update: (n) => {
        o = n;
        if (n.hide) off = new Set(n.hide.list);
        hint.hidden = hint.hidden || cfg.tap;
        if (hoverX != null) {
          // le point gardé suit ses données ; s'il n'existe plus dans la nouvelle période, on referme
          const xs = points(),
            keep = pin ?? hoverX,
            x = closest(xs, keep);
          if (x == null || Math.abs(x - keep) > (1.5 * (xs[xs.length - 1] - xs[0])) / Math.max(1, xs.length - 1)) drop();
          else if (pin != null) {
            if (hoverX === pin) hoverX = x;
            pin = x;
          }
        }
        head();
        go(520);
      },
      stop: () => {
        stop();
        clearTimeout(help);
        if (press) clearTimeout(press.wait);
        if (held && held.node === node) held = null;
        if (hinted === hint) hinted = null;
        ro.disconnect();
        io.disconnect();
      },
    };
  });
}

// Mini-courbe d'une tuile : la forme seulement, sans axe ni info-bulle.
export function spark(p, color, height = 38) {
  return part('spark', 'div', 'spark', { p, color, height }, (node, first) => {
    let o = first,
      w = 0,
      k = still() ? 1 : 0,
      shown = null,
      stop = () => {};
    const line = s('path', { class: 'ln' }),
      area = s('path', { opacity: 0.14 }),
      svg = s('svg', { class: 'chart', 'aria-hidden': 'true' }, area, line);
    node.append(svg);
    const draw = (list) => {
      shown = list;
      if (!w || list.length < 2) {
        line.setAttribute('d', '');
        area.setAttribute('d', '');
        return;
      }
      const H = o.height,
        xs = list.map((q) => q[0]),
        ys = list.map((q) => q[1]),
        x0 = Math.min(...xs),
        x1 = Math.max(...xs),
        top = Math.max(...ys) || 1,
        low = Math.min(...ys),
        from = low > top * 0.6 ? low - (top - low || top) * 0.6 : 0;
      const q = list.map(([x, y]) => [((x - x0) / (x1 - x0 || 1)) * w, H - 3 - ((y - from) / (top - from || 1)) * (H - 7) * (0.25 + 0.75 * k)]),
        d = path(q);
      svg.setAttribute('viewBox', `0 0 ${w} ${H}`);
      svg.setAttribute('height', H);
      line.setAttribute('d', d);
      line.setAttribute('stroke', o.color);
      area.setAttribute('d', `${d}L${w},${H}L0,${H}Z`);
      area.setAttribute('fill', o.color);
      svg.style.opacity = 0.2 + 0.8 * k;
    };
    const ro = new ResizeObserver(() => {
      const n = Math.round(node.clientWidth);
      if (n && n !== w) {
        w = n;
        draw(o.p);
      }
    });
    ro.observe(node);
    w = Math.round(node.clientWidth);
    draw(o.p);
    if (k < 1)
      stop = animate(800, (t) => {
        k = t;
        draw(o.p);
      });
    return {
      update: (n) => {
        o = n;
        stop();
        k = 1;
        const a = shown || [],
          b = n.p;
        if (a.length < 2 || b.length < 2) return draw(b);
        stop = animate(450, (t) =>
          draw(
            b.map(([x, y]) => {
              const v = at(a, x);
              return [x, v + (y - v) * t];
            }),
          ),
        );
        return undefined;
      },
      stop: () => {
        stop();
        ro.disconnect();
      },
    };
  });
}
