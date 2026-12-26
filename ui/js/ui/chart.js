// Graphiques : courbes, barres, barres empilées, arrivées / départs, mini-courbes.
// Ils se dessinent quand ils arrivent à l'écran, puis glissent d'une valeur à l'autre sans jamais clignoter.
import { h, s, part, animate, still } from '../core/dom.js';
import { icon } from './icons.js';
import { DAY, HOUR, MIN, msDay, dayLong, dayOf, clock, nf } from '../core/format.js';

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

// ---------- Info-bulle ----------
let tipEl = null;
export function hideTip() {
  if (tipEl) tipEl.classList.remove('on');
}
export function showTip(title, lines, x, y, foot) {
  if (!tipEl) {
    tipEl = h('div', { class: 'tip', role: 'status' });
    document.body.append(tipEl);
  }
  tipEl.replaceChildren(
    h('div', { class: 'tt' }, title),
    ...lines.map((l) =>
      h('div', { class: 'tl' }, h('i', { style: `background:${l.color}`, class: l.ghost ? 'gh' : '' }), h('span', null, l.name), h('b', null, l.v)),
    ),
    ...(foot ? [h('div', { class: 'tf ' + (foot.cls || '') }, foot.text)] : []),
  );
  tipEl.classList.add('on');
  const w = tipEl.offsetWidth,
    hh = tipEl.offsetHeight,
    right = x + 16 + w < innerWidth - 8;
  tipEl.style.transform = `translate(${Math.round(Math.max(8, right ? x + 16 : x - w - 16))}px,${Math.round(Math.max(8, Math.min(innerHeight - hh - 8, y - hh / 2)))}px)`;
}
addEventListener('scroll', hideTip, { passive: true, capture: true });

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
   series : [{ id, name, color, p: [[x, y, provenance?]], area?, ghost? }]
   type : line (par défaut) · bars · stack · mirror (arrivées vers le haut, départs vers le bas)
   x : day · hour · minute        dom : bornes de l'axe horizontal
   fmt : écriture d'une valeur    axis : écriture sur l'axe
   refs : [{ v, name }] lignes de repère      vs : [id, id de référence, texte] pour l'écart dans l'info-bulle */
export function chart(o) {
  return part('chart', 'div', 'chartbox', o, (node, first) => {
    let o = first,
      w = 0,
      off = new Set(),
      table = false,
      seen = still(),
      shown = null,
      stop = () => {},
      k = seen ? 1 : 0,
      hoverX = null;
    const id = 'c' + ++uid,
      legend = h('div', { class: 'legend' }),
      svg = s('svg', { class: 'chart', role: 'img' }),
      grid = s('g'),
      marks = s('g', { 'clip-path': `url(#${id})` }),
      over = s('g'),
      clip = s('rect', { x: 0, y: -20, height: 2000, width: 0 }),
      sheet = h('div', { class: 'tablewrap' });
    svg.append(s('defs', null, s('clipPath', { id }, clip)), grid, marks, over);
    node.append(legend, svg, sheet);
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
      } else for (const q of list) for (const p of q.p) if (p[1] > top) top = p[1];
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
        r = o.bare ? 0 : 8,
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
        );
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
        for (const q of [...list].sort((a, b) => !!b.ghost - !!a.ghost)) {
          const p = (g.p.get(q.id) || []).map(([x, v]) => [X(x), Y(v)]);
          if (!p.length) continue;
          const d = path(p);
          if (q.area !== false && !q.ghost && list.filter((x) => !x.ghost).length === 1)
            kids.push(
              s('path', { d: `${d}L${p[p.length - 1][0]},${Y(0)}L${p[0][0]},${Y(0)}Z`, fill: q.color, opacity: 0.13 * Math.min(1, k * 1.4) }),
            );
          kids.push(s('path', { d, class: q.ghost ? 'ln gh' : 'ln', stroke: q.color, 'vector-effect': 'non-scaling-stroke' }));
          const e = p[p.length - 1];
          if (!q.ghost && !o.bare && k > 0.97)
            kids.push(s('circle', { cx: e[0], cy: e[1], r: 4, fill: q.color, class: 'end' + (o.live ? ' beat' : '') }));
          if (p.length === 1) kids.push(s('circle', { cx: e[0], cy: e[1], r: 4, fill: q.color, class: 'end' }));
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
    function hover() {
      const list = live(),
        xs = [...new Set(list.flatMap((q) => q.p.map((p) => p[0])))];
      if (!xs.length || !box) return;
      const x = xs.reduce((a, b) => (Math.abs(b - hoverX) < Math.abs(a - hoverX) ? b : a)),
        px = box.X(x),
        kids = [s('line', { x1: px, x2: px, y1: box.t, y2: box.t + box.ph, class: 'cross' })];
      if (!o.type || o.type === 'line')
        for (const q of list) {
          const p = q.p.find((y) => y[0] === x);
          if (p) kids.push(s('circle', { cx: px, cy: box.Y(p[1]), r: 4.5, fill: q.ghost ? 'var(--mut)' : q.color, class: 'end' }));
        }
      over.replaceChildren(...kids);
      return x;
    }
    function point(e) {
      const r = svg.getBoundingClientRect();
      if (!box || !shown) return;
      const u = (e.clientX - r.left - box.l) / (r.width - box.l - box.r);
      if (u < -0.06 || u > 1.06) return leave();
      hoverX = shown.x[0] + u * (shown.x[1] - shown.x[0]);
      const x = hover(),
        rowsAt = live()
          .map((q) => ({ q, p: q.p.find((y) => y[0] === x) }))
          .filter((z) => z.p);
      const title = o.tipX
        ? o.tipX(x)
        : (o.x || 'day') === 'day'
          ? dayLong(dayOf(x))
          : o.x === 'hour'
            ? `${new Date(x).getHours()} h – ${(new Date(x).getHours() + 1) % 24} h`
            : clock(x);
      let foot = null;
      if (o.vs) {
        const a = rowsAt.find((z) => z.q.id === o.vs[0]),
          b = rowsAt.find((z) => z.q.id === o.vs[1]);
        if (a && b && b.p[1]) {
          const v = (a.p[1] / b.p[1] - 1) * 100;
          foot = { text: `${v >= 0 ? '▲' : '▼'} ${nf(Math.abs(v) < 10 ? 1 : 0).format(Math.abs(v))} % ${o.vs[2]}`, cls: v >= 0 ? 'g' : 'b' };
        }
      }
      const src = rowsAt.map((z) => z.p[2]).find((z) => z === 'appli' || z === 'cours');
      if (!foot && src) foot = { text: src === 'cours' ? 'Journée en cours' : 'Calculé par l’appli' };
      if (o.type === 'stack' && rowsAt.length > 1) foot = { text: `Total ${o.fmt(rowsAt.reduce((a, z) => a + z.p[1], 0))}` };
      showTip(
        title,
        rowsAt.map((z) => ({ name: z.q.name, color: z.q.color, ghost: z.q.ghost, v: o.fmt(z.p[1]) })),
        e.clientX,
        e.clientY,
        foot,
      );
    }
    function leave() {
      hoverX = null;
      over.replaceChildren();
      hideTip();
    }
    function head() {
      const many = o.series.length > 1;
      svg.setAttribute('aria-label', o.title || o.series.map((q) => q.name).join(', '));
      legend.replaceChildren(
        ...(many
          ? o.series.map((q) =>
              h(
                'button',
                {
                  class: 'lg' + (off.has(q.id) ? ' off' : ''),
                  type: 'button',
                  'aria-pressed': String(!off.has(q.id)),
                  onclick: () => {
                    if (off.has(q.id)) off.delete(q.id);
                    else if (off.size < o.series.length - 1) off.add(q.id);
                    head();
                    go(420);
                  },
                },
                h('i', { class: q.ghost ? 'gh' : '', style: `background:${q.color}` }),
                q.name,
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
      svg.style.display = table ? 'none' : '';
      sheet.hidden = !table;
      if (table) {
        const xs = [...new Set(o.series.flatMap((q) => q.p.map((p) => p[0])))].sort((a, b) => b - a).slice(0, 400),
          name = (x) => ((o.x || 'day') === 'day' ? msDay(x) : clock(x));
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
                h('th', null, (o.x || 'day') === 'day' ? 'Jour (UTC)' : 'Heure'),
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
                    return h('td', null, p ? o.fmt(p[1]) : '—');
                  }),
                ),
              ),
            ),
          ),
        );
      }
    }
    head();
    svg.addEventListener('pointermove', point);
    svg.addEventListener('pointerdown', point);
    svg.addEventListener('pointerleave', leave);
    svg.addEventListener('pointercancel', leave);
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
        head();
        go(520);
      },
      stop: () => {
        stop();
        ro.disconnect();
        io.disconnect();
        if (hoverX != null) hideTip();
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
