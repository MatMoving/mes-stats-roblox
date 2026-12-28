// Morceaux d'interface partagés par tous les écrans.
import { h, part, num, still, ticking } from '../core/dom.js';
import { icon } from './icons.js';
import { HELP } from './help.js';
import { nf, since, int } from '../core/format.js';
import { copy } from '../core/bridge.js';
import { spot } from '../data/bench.js';

const cx = (...a) => a.filter(Boolean).join(' ');
export const wide = () => innerWidth >= 900;

// ---------- Fenêtres : bulle ancrée sur ordinateur, volet qui monte sur téléphone ----------
let pop = null;
export const closePop = () => {
  const p = pop;
  if (!p) return false;
  pop = null;
  p.root.classList.add('out');
  setTimeout(() => p.root.remove(), still() ? 0 : 190);
  if (p.back) p.back.focus({ preventScroll: true });
  return true;
};
export function openPop(anchor, content, cls) {
  const again = pop && pop.anchor === anchor;
  closePop();
  if (again) return;
  const sheet = !wide() || !anchor,
    box = h('div', { class: cx(sheet ? 'sheet' : 'pop', cls), role: 'dialog' }, sheet ? h('div', { class: 'grab' }) : null, content),
    root = h(
      'div',
      {
        class: 'veil' + (sheet ? ' dim' : ''),
        onclick: (e) => {
          if (e.target === root) closePop();
        },
      },
      box,
    );
  document.body.append(root);
  if (!sheet) {
    const r = anchor.getBoundingClientRect(),
      w = box.offsetWidth,
      hh = box.offsetHeight,
      below = r.bottom + 8 + hh < innerHeight - 8;
    box.style.left = Math.max(10, Math.min(innerWidth - w - 10, r.left + (cls && cls.includes('left') ? 0 : r.width / 2 - w / 2))) + 'px';
    box.style.top = (below ? r.bottom + 8 : Math.max(10, r.top - hh - 8)) + 'px';
  }
  pop = { root, anchor, back: anchor };
}
addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && closePop()) e.preventDefault(); // une seule chose se ferme à la fois
});
addEventListener('resize', () => closePop());

export function toast(text, kind = '', action) {
  let zone = document.getElementById('toasts');
  if (!zone) {
    zone = h('div', { id: 'toasts', role: 'status' });
    document.body.append(zone);
  }
  const t = h(
    'div',
    { class: 'toast ' + kind },
    icon(kind === 'bad' ? 'alert' : 'check', 17),
    h('span', null, text),
    action
      ? h(
          'button',
          {
            type: 'button',
            onclick: () => {
              action.run();
              t.remove();
            },
          },
          action.label,
        )
      : null,
  );
  zone.append(t);
  setTimeout(
    () => {
      t.classList.add('out');
      setTimeout(() => t.remove(), 260);
    },
    action ? 9000 : 4200,
  );
}

// ---------- Petits éléments ----------
export const help = (key) =>
  HELP[key]
    ? h(
        'button',
        {
          class: 'help',
          type: 'button',
          'aria-label': `C’est quoi : ${HELP[key][0]} ?`,
          onclick: (e) => {
            e.stopPropagation();
            const [t, what, how] = HELP[key];
            openPop(
              e.currentTarget,
              h('div', { class: 'helpbox' }, h('h4', null, t), h('p', null, what), h('p', { class: 'how' }, h('b', null, 'Le calcul'), how)),
            );
          },
        },
        icon('info', 15),
      )
    : null;
const SRC = { roblox: ['official', 'Roblox'], appli: ['gauge', 'Appli'] };
export const source = (src) =>
  src === 'cours'
    ? h('span', { class: 'src direct' }, h('i', { class: 'dot' }), 'En direct')
    : SRC[src]
      ? h('span', { class: 'src ' + src }, icon(SRC[src][0], 13), SRC[src][1])
      : null;
// « il y a 12 s », qui avance tout seul.
export const age = (ms, before = '') => (ms ? ticking(() => before + since(ms)) : null);
// L'étiquette d'un repère : son texte et sa couleur viennent du même calcul que la barre.
export const mark = (r, text, soon) =>
  h('span', { class: `tag lvt lv${r.lv.id}${soon ? ' fore' : ''}` }, icon(soon ? 'soon' : r.lv.icon, 13), text || r.lv.text);
export const tag = (text, kind = '', ic) => h('span', { class: 'tag ' + kind }, ic ? icon(ic, 13) : null, text);
// Un texte avec des mots importants : « **23 %** partent avant 1 minute ».
export const rich = (t) =>
  String(t)
    .split('**')
    .map((x, i) => (i % 2 ? h('b', null, x) : x));
// Écart avec la période d'avant. `bad` : une hausse est une mauvaise nouvelle ; `neutral` : ni l'un ni l'autre.
export function delta(now, prev, label, o = {}) {
  if (now == null || prev == null || !isFinite(now) || !isFinite(prev) || (!prev && !now)) return null;
  const v = prev ? (now / prev - 1) * 100 : 100,
    flat = Math.abs(v) < 0.5,
    good = flat ? null : v > 0 !== !!o.bad;
  return h(
    'span',
    { class: cx('dl', flat ? 'eq' : o.neutral ? 'nt' : good ? 'g' : 'b') },
    icon(flat ? 'right' : v > 0 ? 'up' : 'fall', 13),
    flat ? 'stable' : `${nf(Math.abs(v) < 10 ? 1 : 0).format(Math.min(999, Math.abs(v)))} %`,
    label ? h('small', null, label) : null,
  );
}
export const btn = (label, onclick, o = {}) =>
  h(
    'button',
    { class: cx('btn', o.kind), type: 'button', onclick, disabled: o.disabled, title: o.title, 'aria-label': o.aria },
    o.icon ? icon(o.icon, o.size || 17) : null,
    label,
  );
// Bouton « Copier » qui confirme sur place.
export const copyBtn = (label, text, o = {}) =>
  btn(
    label,
    async (e) => {
      const b = e.currentTarget,
        ok = await copy(typeof text === 'function' ? text() : text);
      b.classList.add(ok ? 'ok' : 'ko');
      toast(ok ? 'Copié : tu peux le coller.' : 'Copie impossible : sélectionne le texte à la main.', ok ? '' : 'bad');
      setTimeout(() => b.classList.remove('ok', 'ko'), 1600);
    },
    { icon: 'copy', ...o },
  );
// Bouton en deux temps pour ce qui ne s'annule pas.
export const sureBtn = (label, action, o = {}) =>
  h(
    'button',
    {
      class: cx('btn', o.kind || 'ghost'),
      type: 'button',
      onclick: (e) => {
        const b = e.currentTarget;
        if (b.dataset.sure) return action();
        b.dataset.sure = '1';
        b.textContent = o.sure || 'Confirmer';
        b.classList.add('danger');
        setTimeout(() => {
          delete b.dataset.sure;
          b.textContent = label;
          b.classList.remove('danger');
        }, 4500);
        return undefined;
      },
    },
    label,
  );
// Choix à une seule réponse : la pastille glisse jusqu'au bouton choisi.
export function seg(value, options, onPick, label) {
  return part('seg', 'div', 'seg', { value, options, onPick }, (n, p) => {
    const pill = h('i', { class: 'pill' });
    n.setAttribute('role', 'group');
    if (label) n.setAttribute('aria-label', label);
    const place = (jump) => {
      const b = n.querySelector('button.on');
      if (!b) {
        pill.style.opacity = 0;
        return;
      }
      if (jump) pill.style.transition = 'none';
      pill.style.opacity = 1;
      pill.style.width = b.offsetWidth + 'px';
      pill.style.transform = `translateX(${b.offsetLeft}px)`;
      if (jump) {
        void pill.offsetWidth;
        pill.style.transition = '';
      }
    };
    const fill = (q) => {
      p = q;
      n.replaceChildren(
        pill,
        ...q.options.map(([v, t]) =>
          h('button', { type: 'button', class: v === q.value ? 'on' : '', 'aria-pressed': String(v === q.value), onclick: () => p.onPick(v) }, t),
        ),
      );
    };
    fill(p);
    place(true);
    const ro = new ResizeObserver(() => place(true));
    ro.observe(n);
    return {
      update: (q) => {
        const from = pill.style.cssText;
        fill(q);
        pill.style.cssText = from;
        requestAnimationFrame(() => place());
      },
      stop: () => ro.disconnect(),
    };
  });
}
export const toggle = (on, onChange, label) =>
  h(
    'button',
    {
      class: 'tog' + (on ? ' on' : ''),
      type: 'button',
      role: 'switch',
      'aria-checked': String(!!on),
      'aria-label': label,
      onclick: () => onChange(!on),
    },
    h('i'),
  );

// ---------- Cartes ----------
export function card(o, ...body) {
  return h(
    'section',
    { class: cx('card rise', o.cls), key: o.key || o.title },
    o.title
      ? h(
          'header',
          null,
          o.icon ? h('span', { class: 'ci' }, icon(o.icon, 17)) : null,
          h('div', { class: 'ct' }, h('h3', null, o.title, o.help ? help(o.help) : null), o.sub ? h('p', null, o.sub) : null),
          o.right ? h('div', { class: 'cr' }, o.right) : null,
        )
      : null,
    ...body,
  );
}
// Tuile : un seul chiffre, avec sa couleur, son explication et sa petite courbe.
export function tile(o) {
  const inner = [
    h(
      'div',
      { class: 'tl' },
      o.icon ? h('span', { class: 'ti', style: `--c:${o.color || 'var(--mut)'}` }, icon(o.icon, 15)) : null,
      h('span', { class: 'tn' }, o.name),
      o.live ? h('i', { class: 'dot' }) : null,
      h('span', { class: 'grow' }),
      o.help ? help(o.help) : null,
    ),
    h('div', { class: 'tv' }, h('b', { class: o.v == null ? 'none' : '' }, num(o.v, o.fmt, o.live)), o.tag || null),
    h('div', { class: 'td' }, o.note || ' '),
    o.more || null,
    o.spark || null,
  ];
  return h(
    o.go ? 'button' : 'div',
    { class: cx('tile rise', o.cls, o.go && 'link'), key: o.key || o.name, type: o.go ? 'button' : null, onclick: o.go || null },
    ...inner,
  );
}
export const skeleton = (n = 1, cls = '') => Array.from({ length: n }, (_, i) => h('div', { class: 'skel ' + cls, key: 'skel' + i }));
export const empty = (ic, title, text, ...more) =>
  h('div', { class: 'empty' }, h('span', { class: 'ei' }, icon(ic, 22)), h('h4', null, title), text ? h('p', null, text) : null, ...more);
export const row = (label, control, sub) =>
  h('div', { class: 'row' }, h('div', null, h('span', null, label), sub ? h('small', null, sub) : null), control);

// Barres horizontales : [{ name, color, v, right, sub }]
export function hbars(list, fmt, o = {}) {
  const max = o.max || Math.max(1e-9, ...list.map((x) => x.v || 0));
  return h(
    'div',
    { class: 'hbars' },
    list.map((x) =>
      h(
        'div',
        { class: 'hb', key: x.id || x.name },
        h(
          'div',
          { class: 'hn' },
          x.color ? h('i', { style: `background:${x.color}` }) : null,
          h('span', null, x.name),
          h('b', null, fmt(x.v)),
          x.right != null ? h('em', null, x.right) : null,
        ),
        h(
          'div',
          { class: 'ht' },
          h('span', { style: `width:${Math.max(x.v > 0 ? 1.2 : 0, (x.v / max) * 100)}%;background:${x.color || 'var(--acc)'}` }),
        ),
        x.sub ? h('small', null, x.sub) : null,
      ),
    ),
  );
}

// La jauge des repères. La barre se remplit du rouge au vert foncé et s'arrête à la place du jeu.
// now : la place du chiffre du moment, quand `r` est une prévision. La barre est alors pleine jusque-là, puis en pointillé jusqu'à la prévision.
export function gauge(r, fmt, now) {
  return part('gauge', 'div', 'gauge', { r, fmt, now }, (n, first) => {
    const mk = h('span', { class: 'mk' }),
      soon = h('span', { class: 'fc' }),
      track = h(
        'div',
        { class: 'gt' },
        h('i', { class: 's1' }),
        h('i', { class: 's2' }),
        h('i', { class: 's3' }),
        h('i', { class: 'dots' }),
        mk,
        soon,
      ),
      foot = h('div', { class: 'gf' });
    n.append(track, foot);
    const set = (o) => {
      const to = spot(o.r.p),
        at = o.now ? spot(o.now.p) : to;
      n.className = o.r.lv.id ? `gauge lv${o.r.lv.id}` : 'gauge off'; // sans place : on ne montre que les deux repères
      n.dataset.p = o.r.p;
      n.classList.toggle('ahead', !!o.now);
      mk.style.left = at + '%';
      mk.style.setProperty('--at', o.now ? `var(--l${o.now.lv.id})` : 'var(--lv)');
      soon.style.left = to + '%';
      track.style.setProperty('--p', Math.min(at, to) + '%');
      track.style.setProperty('--q', Math.max(at, to) + '%');
      foot.replaceChildren(
        h('span', { style: 'left:56.7%' }, h('b', null, '50 %'), o.fmt(o.r.mid)),
        h('span', { style: 'left:87.2%' }, h('b', null, 'top 10 %'), o.fmt(o.r.top)),
      );
    };
    if (still()) set(first);
    else {
      set({ ...first, r: { ...first.r, p: 0 }, now: first.now ? { ...first.now, p: 0 } : null });
      setTimeout(() => set(n._props), 260);
    }
    return { update: set };
  });
}

// Un funnel : une barre par étape, et ce qu'on perd entre deux étapes. La plus grosse perte est signalée.
export function funnelBars(steps, o = {}) {
  const first = steps[0].v || 1,
    loss = steps.map((s, i) => (i && steps[i - 1].v ? 1 - s.v / steps[i - 1].v : 0)),
    worst = Math.max(...loss) > 0.02 ? loss.indexOf(Math.max(...loss)) : -1;
  return h(
    'ol',
    { class: 'funnel' },
    steps.map((s, i) =>
      h(
        'li',
        { key: s.id || i, class: i === worst ? 'worst' : '' },
        i
          ? h(
              'div',
              { class: 'fl ' + (loss[i] >= 0.35 ? 'l3' : loss[i] >= 0.15 ? 'l2' : 'l1') },
              icon('fall', 13),
              h('b', null, `${loss[i] < 0 ? '+' : '−'}${nf(Math.abs(loss[i]) < 0.1 ? 1 : 0).format(Math.abs(loss[i]) * 100)} %`),
              i === worst ? h('span', null, 'la plus grosse perte') : s.lost ? h('span', null, s.lost) : null,
            )
          : null,
        h(
          'div',
          { class: 'fh' },
          h('i', null, String(i + 1)),
          h('span', null, s.name),
          h('b', null, num(s.v, o.fmt || int)),
          h('em', null, `${nf(s.v / first < 0.1 ? 1 : 0).format((s.v / first) * 100)} %`),
        ),
        h('div', { class: 'fb' }, h('span', { style: `width:${Math.max(s.v > 0 ? 0.8 : 0, (s.v / first) * 100)}%` })),
        s.note ? h('small', null, s.note) : null,
      ),
    ),
  );
}
