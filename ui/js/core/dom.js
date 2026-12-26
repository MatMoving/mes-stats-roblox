// Petite couche d'affichage, sans dépendance.
//   h()      fabrique un élément
//   part()   fabrique un morceau vivant (graphique, nombre animé…) qui sait se mettre à jour
//   paint()  remplace le contenu d'une zone, ou le met à jour sur place sans rien faire clignoter
const EVENTS = [
  'click',
  'input',
  'change',
  'keydown',
  'submit',
  'toggle',
  'pointermove',
  'pointerdown',
  'pointerup',
  'pointerleave',
  'pointerenter',
  'focus',
  'blur',
  'load',
  'error',
];

export function h(tag, props, ...kids) {
  const n = document.createElement(tag);
  for (const k in props || {}) {
    const v = props[k];
    if (v == null || v === false) continue;
    if (k === 'class') n.className = v;
    else if (k === 'style') n.style.cssText = v;
    else if (k === 'key') n._key = v;
    else if (k.startsWith('on')) n[k.toLowerCase()] = v;
    else if (k === 'value' || k === 'checked') n[k] = v;
    else n.setAttribute(k, v === true ? '' : v);
  }
  add(n, kids);
  return n;
}
// En français, un signe double, une unité ou la fin d'un nombre ne commence jamais une ligne : on les colle au mot d'avant.
const glue = (t) =>
  t.includes(' ')
    ? t
        .replace(/ (?=[:;!?%»$])/g, '\u00a0')
        .replace(/« /g, '«\u00a0')
        .replace(/(\d) (?=(?:\d{3}|min|h|s|j|k|M|jours?|points?|joueurs?)(?![\p{L}\d])|R\$)/gu, '$1\u00a0')
    : t;
function add(n, kids) {
  for (const kid of kids) {
    if (kid == null || kid === false || kid === true) continue;
    if (Array.isArray(kid)) add(n, kid);
    else n.append(kid.nodeType ? kid : document.createTextNode(glue(String(kid))));
  }
}
const NS = 'http://www.w3.org/2000/svg';
export function s(tag, props, ...kids) {
  const n = document.createElementNS(NS, tag);
  for (const k in props || {}) if (props[k] != null && props[k] !== false) n.setAttribute(k, props[k]);
  for (const kid of kids.flat()) if (kid) n.append(kid);
  return n;
}

// Un morceau vivant : `start(node, props)` est appelé quand il arrive à l'écran et renvoie { update, stop }.
export function part(type, tag, cls, props, start) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  n._part = type;
  n._props = props;
  n._start = start;
  return n;
}
function wake(n) {
  if (n._start && !n._live) n._live = n._start(n, n._props) || {};
  for (let c = n.firstElementChild; c; c = c.nextElementSibling) wake(c);
}
function sleep(n) {
  if (n._live) {
    if (n._live.stop) n._live.stop();
    n._live = null;
  }
  for (let c = n.firstElementChild; c; c = c.nextElementSibling) sleep(c);
}

const same = (a, b) => a.nodeType === b.nodeType && (a.nodeType !== 1 || (a.nodeName === b.nodeName && a._key === b._key && a._part === b._part));
function patch(old, next) {
  if (old.nodeType === 3) {
    if (old.data !== next.data) old.data = next.data;
    return;
  }
  if (old._part) {
    old._props = next._props;
    if (next.className && old.className !== next.className) old.className = next.className;
    if (old._live && old._live.update) old._live.update(next._props);
    return;
  }
  const going = old.classList.contains('go'); // carte en train d'arriver : on ne coupe pas son animation
  for (const { name, value } of next.attributes) {
    const v = going && name === 'class' ? value + ' go' : going && name === 'style' ? `${value};--i:${old.style.getPropertyValue('--i')}` : value;
    if (old.getAttribute(name) !== v) old.setAttribute(name, v);
  }
  for (const { name } of [...old.attributes]) if (!next.hasAttribute(name) && !(going && name === 'style')) old.removeAttribute(name);
  for (const e of EVENTS) {
    const k = 'on' + e;
    if (old[k] !== next[k]) old[k] = next[k];
  }
  if ('value' in next && old !== document.activeElement && old.value !== next.value && /^(INPUT|TEXTAREA|SELECT)$/.test(old.nodeName))
    old.value = next.value;
  if (old.nodeName === 'INPUT' && old.checked !== next.checked) old.checked = next.checked;
  morph(old, [...next.childNodes]);
}
function morph(parent, list) {
  const olds = [...parent.childNodes],
    used = new Set(),
    byKey = new Map();
  for (const o of olds) if (o._key != null) byKey.set(o._key, o);
  let at = 0,
    ref = parent.firstChild;
  for (const next of list) {
    let hit = null;
    if (next._key != null) {
      const o = byKey.get(next._key);
      if (o && !used.has(o) && same(o, next)) hit = o;
    } else {
      let i = at;
      while (i < olds.length && (used.has(olds[i]) || olds[i]._key != null)) i++;
      if (i < olds.length && same(olds[i], next)) {
        hit = olds[i];
        at = i + 1;
      }
    }
    if (hit) {
      used.add(hit);
      patch(hit, next);
      if (hit === ref) ref = ref.nextSibling;
      else parent.insertBefore(hit, ref);
    } else {
      parent.insertBefore(next, ref);
      if (next.nodeType === 1) wake(next);
    }
  }
  for (const o of olds)
    if (!used.has(o)) {
      if (o.nodeType === 1) sleep(o);
      o.remove();
    }
}
const flat = (x, out = []) => {
  for (const k of Array.isArray(x) ? x : [x]) {
    if (k == null || k === false || k === true) continue;
    if (Array.isArray(k)) flat(k, out);
    else out.push(k.nodeType ? k : document.createTextNode(String(k)));
  }
  return out;
};

// soft = mise à jour sur place ; sinon nouvel écran (avec son animation d'entrée).
export function paint(zone, content, soft) {
  const list = flat(content);
  if (soft) {
    morph(zone, list);
    return;
  }
  for (const c of [...zone.children]) sleep(c);
  zone.replaceChildren(...list);
  stagger(zone);
  for (const c of [...zone.children]) wake(c);
}

// ---------- Mouvement ----------
export const motion = { on: true };
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
export const still = () => !motion.on || reduced.matches;
// Les cartes montent l'une après l'autre, dans l'ordre de lecture.
function stagger(zone) {
  if (still()) return;
  let i = 0;
  for (const n of zone.querySelectorAll('.rise')) {
    n.style.setProperty('--i', Math.min(i++, 14));
    n.classList.add('go');
  }
  clearTimeout(zone._st);
  zone._st = setTimeout(() => {
    for (const n of zone.querySelectorAll('.rise.go')) n.classList.remove('go');
  }, 1500);
}
export const ease = (t) => 1 - Math.pow(1 - t, 4);
export function animate(ms, step, done) {
  if (still() || ms <= 0) {
    step(1);
    if (done) done();
    return () => {};
  }
  let raf,
    t0 = 0,
    dead = false;
  const tick = (t) => {
    if (dead) return;
    if (!t0) t0 = t;
    const k = Math.min(1, (t - t0) / ms);
    step(ease(k));
    if (k < 1) raf = requestAnimationFrame(tick);
    else if (done) done();
  };
  raf = requestAnimationFrame(tick);
  return () => {
    dead = true;
    cancelAnimationFrame(raf);
  };
}

// Texte qui se relit tout seul chaque seconde (« il y a 12 s »), sans redessiner l'écran.
const beats = new Set();
let beat = 0;
export function ticking(read, cls) {
  return part('tick', 'span', cls || 'tick', { read }, (n, p) => {
    const set = () => {
      const t = p.read();
      if (n.textContent !== t) n.textContent = t;
    };
    set();
    beats.add(set);
    if (!beat)
      beat = setInterval(() => {
        if (document.visibilityState === 'visible') for (const f of beats) f();
      }, 1000);
    return {
      update: (q) => {
        p = q;
        set();
      },
      stop: () => beats.delete(set),
    };
  });
}

// Nombre animé : compte à l'arrivée, glisse vers la nouvelle valeur ensuite. `live` : clignote en vert ou en rouge quand il bouge.
export function num(value, fmt, live) {
  return part('num', 'span', 'num', { value, fmt, live }, (n, p) => {
    let shown = null,
      stop = () => {};
    const ok = (v) => typeof v === 'number' && isFinite(v);
    const to = (q, first) => {
      stop();
      if (!ok(q.value)) {
        shown = null;
        n.textContent = q.fmt(q.value);
        return;
      }
      const from = ok(shown) ? shown : first ? 0 : q.value,
        end = q.value;
      if (!first && q.live && ok(shown) && end !== shown && !still()) {
        n.classList.remove('up', 'down');
        void n.offsetWidth;
        n.classList.add(end > shown ? 'up' : 'down');
      }
      if (from === end) {
        shown = end;
        n.textContent = q.fmt(end);
        return;
      }
      stop = animate(first ? 750 : 480, (k) => {
        shown = k >= 1 ? end : from + (end - from) * k;
        n.textContent = q.fmt(shown);
      });
    };
    to(p, true);
    return {
      update: (q) => {
        p = q;
        to(q, false);
      },
      stop: () => stop(),
    };
  });
}
