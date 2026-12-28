// Résumé : les six chiffres qui comptent face aux autres jeux, le bilan de la journée, puis l'essentiel de chaque sujet.
import { h, num } from '../core/dom.js';
import { icon } from '../ui/icons.js';
import { card, tile, seg, source, tag, mark, age, delta, help, btn, copyBtn, hbars, gauge, skeleton, empty } from '../ui/parts.js';
import { chart, spark, C } from '../ui/chart.js';
import { dress } from '../ui/names.js';
import { cfg, setCfg } from '../core/store.js';
import { S, redraw, openPage, openWin, go } from '../core/nav.js';
import {
  DAY,
  HOUR,
  today,
  dayName,
  dayLong,
  dayOf,
  weekDay,
  dayNum,
  closeHour,
  clock,
  int,
  short,
  mins,
  secs,
  pct,
  robux,
  nf,
  left,
} from '../core/format.js';
import { pts, rows, has, last, oldDay, needDay } from '../data/roblox.js';
import { kpiDay, val, span, curve, stretch, report, partial, lagOf, lastKnown, thin, ahead, live as liveOf } from '../data/day.js';
import { rank, judge, marks, markOf, factor, overDays, level, phrase } from '../data/bench.js';
import { playersNow } from '../data/live.js';
import { noteOf, freshDay, ready } from '../data/note.js';
import { pathsCard } from './chemins.js';
import { cohorts, cohortSub } from './cohortes.js';
import { noteCard } from './potentiel.js';
import { precisionCard } from './precision.js';

export const KEYS = {
  play: { name: 'Temps de jeu moyen', icon: 'timer', fmt: mins, page: 'joueurs', color: C.blue },
  d1: { name: 'Rétention J1', icon: 'retention', fmt: pct, page: 'retention', color: C.aqua },
  d7: { name: 'Rétention J7', icon: 'trophy', fmt: pct, page: 'retention', color: C.green },
  cvr: { name: 'Taux d’acheteurs', icon: 'percent', fmt: pct, page: 'ventes', color: C.magenta },
  arppu: {
    name: 'Robux par acheteur',
    icon: 'receipt',
    fmt: (v) => robux(v == null ? v : v < 100 ? Math.round(v * 10) / 10 : v),
    page: 'ventes',
    color: C.yellow,
  },
  ptr: { name: 'Clics depuis l’accueil', icon: 'megaphone', fmt: pct, page: 'arrivees', color: C.orange },
};
// Des dollars au centime, et plus fin quand c'est tout petit (0,015 $ par joueur).
export const dollars = (v) => {
  if (typeof v !== 'number' || !isFinite(v)) return '—';
  const whole = v >= 1000 || Number.isInteger(v);
  return `${nf(whole ? 0 : v > 0 && v < 0.1 ? 3 : 2, whole ? 0 : 2).format(v)} $`;
};
export const MORE = {
  dau: { name: 'Joueurs du jour', icon: 'joueurs', fmt: short, color: C.blue },
  nw: { name: 'Nouveaux joueurs', icon: 'spark', fmt: short, color: C.aqua },
  ses: { name: 'Sessions', icon: 'play', fmt: short, color: C.violet },
  med: { name: 'Session médiane', icon: 'clock', fmt: secs, color: C.violet },
  len: { name: 'Session moyenne', icon: 'timer', fmt: mins, color: C.violet },
  rev: { name: 'Robux des ventes', key: 'Robux gagnés', icon: 'ventes', fmt: robux, color: C.yellow }, // key : son nom d'avant, pour garder les réglages
  rew: { name: 'Récompenses créateur', icon: 'gift', fmt: robux, color: C.aqua, page: 'ventes' },
  pay: { name: 'Acheteurs', icon: 'cart', fmt: int, color: C.magenta },
  peak: { name: 'Pic de joueurs', icon: 'activity', fmt: int, color: C.blue },
  d30: { name: 'Rétention J30', icon: 'trophy', fmt: pct, color: C.green },
  arpu: { name: 'Robux par joueur', icon: 'ventes', fmt: (v) => (v == null ? '—' : nf(2).format(v) + ' R$'), color: C.yellow },
  bounce: { name: 'Partis en moins d’une minute', icon: 'bounce', fmt: pct, color: C.red },
  ret: { name: 'Joueurs qui reviennent', icon: 'retention', fmt: short, color: C.violet },
  mau: { name: 'Joueurs du mois', icon: 'day', fmt: short, color: C.blue },
  stick: { name: 'Fidélité', icon: 'heart', fmt: pct, color: C.aqua },
  adUsd: { name: 'Dépensé en pub', icon: 'wallet', fmt: dollars, color: C.orange, page: 'pubs' },
  adVue: { name: 'Impressions des pubs', icon: 'eye', fmt: short, color: C.blue, page: 'pubs' },
  adClic: { name: 'Clics sur les pubs', icon: 'click', fmt: short, color: C.aqua, page: 'pubs' },
  adCtr: { name: 'CTR des pubs', icon: 'percent', fmt: pct, color: C.violet, page: 'pubs' },
  adNew: { name: 'Joueurs venus des pubs', icon: 'spark', fmt: short, color: C.green, page: 'pubs' },
  adCpn: { name: 'Prix d’un nouveau joueur', icon: 'receipt', fmt: dollars, color: C.magenta, page: 'pubs' },
};
export const infoOf = (k) => KEYS[k] || MORE[k];
export const BEFORE = { 7: 'vs les 7 jours d’avant', 30: 'vs les 30 jours d’avant', 60: 'vs les 60 jours d’avant' };
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);

// ---------- Un chiffre ----------
// P = 1 : un jour précis (d) ; 7 ou 30 : les dernières journées finies.
export const figure = (g, k, P, d) => (P === 1 ? kpiDay(g, k, d ?? dayShown(g)) : overDays(g, k, P));
export const placeOf = (g, k, x) => (x.v == null || x.wait ? null : rank(g, k, x, x.n >= 7));
// Le jour affiché : celui qu'on a choisi, sinon aujourd'hui si le script compte, sinon la dernière journée connue.
export function dayShown(g) {
  return S.day != null ? Math.min(today(), S.day) : freshDay(g);
}
// Quels jours ce chiffre couvre-t-il ?
export function when(g, k, x, P) {
  if (x.from == null) return '';
  const lag = lagOf(k),
    since = () => `compté depuis ${clock(g.since)}`, // le jour où le script est arrivé dans le jeu
    from = () => (partial(g, today()) && k !== 'rev' && k !== 'peak' ? since() : 'depuis minuit UTC');
  if (P === 1 && lag && x.live && x.back != null && x.base)
    return `${int(x.back)} revenu${x.back > 1 ? 's' : ''} sur ${x.about ? '≈ ' : ''}${int(Math.round(x.base))} nouveaux du ${dayName(x.to)}`;
  if (P === 1) return lag ? `nouveaux du ${dayName(x.to)}` : x.live ? from() : dayName(x.to) + (x.part ? `, ${since()}` : '');
  return `${lag ? 'nouveaux du ' : ''}${dayName(x.from)} au ${dayName(x.to)}${x.app && x.src === 'roblox' ? `, dont ${x.app} jour${x.app > 1 ? 's' : ''} calculé${x.app > 1 ? 's' : ''}` : ''}`;
}
// Pourquoi ce chiffre manque-t-il ?
function missing(g, k, x, P) {
  if (P !== 1) return has(g, k) ? 'pas encore de donnée' : 'en attente de Roblox…';
  const lag = lagOf(k),
    d = x.to == null ? today() : x.to + lag;
  if (x.none) return lag ? `personne n’était nouveau le ${dayName(x.to)}` : 'aucun joueur ce jour-là';
  if (x.blind && d >= today() - 1) {
    const day = `Le script est arrivé le ${dayName(dayOf(g.since))} : `;
    return `${day}${x.blind === 'mele' ? 'ce jour-là, il a pris des anciens joueurs pour des nouveaux' : 'il ne reconnaît que les joueurs vus depuis'}. Roblox donnera ce chiffre ${d >= today() ? 'demain' : 'dans la journée'}, souvent vers 18 h.`;
  }
  if (d >= today()) {
    if (k === 'ptr') return 'Roblox ne le donne que le lendemain';
    if (!g.days[today()]) return 'le script n’a encore rien compté aujourd’hui';
    if (lag && x.back != null)
      return `${int(x.back)} nouveau${x.back > 1 ? 'x' : ''} du ${dayName(x.to)} déjà revenu${x.back > 1 ? 's' : ''}. Pour le pourcentage, il manque le total des nouveaux de ce jour : Roblox le publie vers 18 h.`;
    return k === 'arppu' ? 'pas encore d’acheteur aujourd’hui' : 'pas encore de donnée';
  }
  return d === today() - 1 ? 'Roblox publie ce chiffre dans la journée, souvent vers 18 h' : 'aucun chiffre pour ce jour';
}
const POINTS = new Set(['d1', 'd7', 'd30', 'cvr', 'ptr', 'stick']);
// Ce qu'il manque pour passer le repère suivant.
export function toNext(r, fmt, points) {
  if (r.best) return 'Tu es dans les 10 % meilleurs';
  const v = r.gap,
    t = points ? `${nf(v < 1 ? 2 : 1).format(Math.max(0.01, v))} point${v >= 2 ? 's' : ''}` : fmt(v);
  return `${r.low ? '−' : '+'}${t} pour ${r.good ? 'le top 10 %' : 'passer les 50 %'}`;
}
const low = (t) => t.charAt(0).toLowerCase() + t.slice(1);
// De combien deux chiffres s'écartent, en %.
const apart = (a, b) => (b ? Math.abs(a / b - 1) * 100 : a ? 100 : 0);
const apartText = (e) => (e < 0.05 ? 'aucun écart' : `écart ${nf(e < 10 ? 1 : 0).format(e)} %`);
// Un ancien jour : le chiffre de Roblox en grand, et en petit ce que l'application avait calculé de son côté.
export function mine(x, fmt) {
  if (x.src !== 'roblox' || x.app == null) return null;
  const e = apart(x.app, x.off);
  return h(
    'div',
    { class: 'mine' },
    icon('gauge', 13),
    h('span', null, 'L’appli avait calculé ', h('b', null, fmt(x.app))),
    h('em', { class: e < 5 ? 'g' : e < 12 ? 'w' : 'b' }, apartText(e)),
  );
}
// La prévision de ce soir, avec sa fourchette. Le rond en pointillé est le même que sur la jauge et les courbes.
export function planned(x, fmt, brief) {
  const s = x.soon || {},
    lo = fmt(s.lo),
    hi = fmt(s.hi);
  return h(
    'div',
    { class: 'plan', key: 'plan' },
    h('i', { class: 'soon' }),
    h('span', null, 'Prévu ce soir'),
    h('b', null, `≈ ${fmt(x.est)}`),
    !brief && s.lo != null && lo !== hi ? h('small', null, `sans doute entre ${lo} et ${hi}`) : null,
  );
}
const WAIT = {
  d1: 'La couleur arrive dès 5 retours.',
  d7: 'La couleur arrive dès 5 retours.',
  cvr: 'Aucun acheteur pour l’instant.',
};
export function kpiCard(g, k, P, o = {}) {
  const m = infoOf(k),
    x = figure(g, k, P, o.day),
    r = placeOf(g, k, x),
    goals = x.wait ? marks(g, k, x.from, x.to) : null,
    soon = ahead(x),
    at = soon ? placeOf(g, k, { ...x, est: null }) : null; // la place du chiffre du moment, à côté de celle de la prévision
  return h(
    'button',
    {
      class: 'tile kpi rise link' + (r ? ` lv${r.lv.id}` : ''),
      key: 'k' + k,
      type: 'button',
      onclick: () => openWin(k, { day: P === 1 ? o.day : null, now: !!x.live }),
    },
    h(
      'div',
      { class: 'tl' },
      h('span', { class: 'ti', style: `--c:${m.color}` }, icon(m.icon, 15)),
      h('span', { class: 'tn' }, m.name),
      h('span', { class: 'grow' }),
      help(k),
    ),
    h(
      'div',
      { class: 'tv' },
      h(
        'b',
        { class: x.v == null ? 'none' : '' },
        num(x.v, (v) => (x.about && v != null ? '≈ ' : '') + m.fmt(v), x.live),
      ),
      delta(x.v, x.prev, x.live && x.prev != null ? 'vs hier même heure' : null),
      thin(g, k, x) ? tag('peu de données', 'dash') : null,
    ),
    h(
      'div',
      { class: 'td' },
      x.v == null ? missing(g, k, x, P) : [source(x.src), x.live && x.at ? age(x.at) : null, h('span', null, when(g, k, x, P))],
    ),
    P === 1 ? mine(x, m.fmt) : null,
    r
      ? h(
          'div',
          { class: 'vd' },
          mark(r, soon ? `Prévu : ${low(r.lv.text)}` : x.live && x.early ? `Pour l’instant : ${low(r.lv.text)}` : null, soon),
          gauge(r, m.fmt, at),
          soon ? planned(x, m.fmt) : null,
          h('p', { class: 'vt' }, phrase(r), h('span', null, toNext(r, m.fmt, POINTS.has(k)))),
        )
      : x.wait
        ? h(
            'div',
            { class: 'vd' },
            goals ? gauge({ p: 0, lv: { id: 0 }, ...goals }, m.fmt) : null,
            h('p', { class: 'vt' }, h('b', null, WAIT[k] || 'Encore trop peu de données pour comparer.')),
          )
        : null,
  );
}
export function moreTile(g, k, P, o = {}) {
  const m = infoOf(k),
    x = figure(g, k, P, o.day),
    c = curve(g, k, 14, false).map((p) => [p[0], p[1]]);
  return tile({
    key: m.key || m.name,
    name: m.name,
    icon: m.icon,
    color: m.color,
    help: k,
    v: x.v,
    fmt: m.fmt,
    tag: [
      delta(x.v, x.prev, x.live && x.prev != null ? 'vs hier même heure' : null, { bad: k === 'bounce' }),
      thin(g, k, x) ? tag('peu de données', 'dash') : null,
    ],
    note:
      x.v == null
        ? missing(g, k, x, P)
        : o.brief
          ? when(g, k, x, P)
          : [source(x.src), x.live && x.at ? age(x.at) : null, h('span', null, when(g, k, x, P))],
    more: P === 1 ? (ahead(x) ? planned(x, m.fmt, true) : mine(x, m.fmt)) : null,
    spark: c.length > 2 ? spark(c, m.color) : null,
    go: () => openWin(k, { day: P === 1 ? o.day : null, now: !!x.live }),
    ...o,
  });
}

// ---------- La semaine, jour par jour ----------
// La couleur d'un jour : sa note de potentiel ; à défaut, la moyenne des places de ses chiffres clés.
export function dayScore(g, d) {
  const x = ready(g).ok ? noteOf(g, d) : { p: null };
  if (x.p != null) return { p: x.p, lv: x.lv, text: `Potentiel : ${x.p} sur 100` };
  const list = Object.keys(KEYS)
    .map((k) => placeOf(g, k, kpiDay(g, k, d)))
    .filter(Boolean);
  if (!list.length) return null;
  const p = list.reduce((a, r) => a + r.p, 0) / list.length,
    good = list.filter((r) => r.good).length;
  return { p, lv: level(p), text: `${good} chiffre${good > 1 ? 's' : ''} sur ${list.length} au-dessus de 50 %` };
}
const weekEnd = (g) => {
  const t = today(),
    d = dayShown(g);
  let e = S.weekEnd == null ? t : Math.min(t, S.weekEnd);
  while (d < e - 6) e -= 7;
  while (d > e) e += 7;
  return Math.min(t, e);
};
export const pickDay = (d) => {
  S.day = Math.max(today() - 60, Math.min(today(), d));
  if (S.id) needDay(S.id, S.day);
  S.keep = true; // la page reste où elle est
  redraw();
};
// Les sept jours de la semaine affichée. bar : la version réduite, posée en haut de l'écran quand on descend dans la page.
export function weekStrip(g, bar) {
  const t = today(),
    end = weekEnd(g),
    on = dayShown(g),
    move = (n) => () => {
      S.weekEnd = Math.max(t - 60, Math.min(t, end + n));
      S.day = Math.max(S.weekEnd - 6, Math.min(S.weekEnd, on + n));
      S.keep = true;
      redraw();
    };
  const cell = (d) => {
    const s = dayScore(g, d),
      now = d === t,
      any = s || now || val(g, 'dau', d).v != null;
    return h(
      'button',
      {
        type: 'button',
        key: d,
        class: `wd${d === on ? ' on' : ''}${now ? ' now' : ''}${s ? ` lv${s.lv.id}` : ''}${any ? '' : ' none'}`,
        'aria-pressed': String(d === on),
        'aria-label': `${dayLong(d)}${s ? `, ${s.text}` : ''}`,
        title: s ? s.text : null,
        style: `--h:${s ? Math.max(12, Math.round(s.p)) : 0}%`,
        onclick: () => pickDay(d),
      },
      h('small', null, now ? 'auj.' : weekDay(d)),
      h('b', null, dayNum(d)),
      h('i'),
    );
  };
  return h(
    'div',
    { class: bar ? 'week' : 'week rise', key: 'week' },
    h('button', { class: 'ib', type: 'button', 'aria-label': 'Semaine d’avant', onclick: move(-7) }, icon('back', 18)),
    h(
      'div',
      { class: 'wds' },
      Array.from({ length: 7 }, (_, i) => cell(end - 6 + i)),
    ),
    h('button', { class: 'ib', type: 'button', 'aria-label': 'Semaine d’après', disabled: end >= t, onclick: move(7) }, icon('go', 18)),
  );
}
const lvColor = (r) => (r ? `var(--l${r.lv.id})` : '');
// Les deux repères de Roblox, jour par jour, à tracer derrière une courbe. list : [[abscisse, jour du chiffre]…]
export function guidesOf(series, list, f = 1) {
  if (!series || !series.mid.length || list.length < 2) return [];
  const line = (id, name, color) => ({
    id,
    name,
    tag: name,
    color,
    guide: true,
    p: list
      .map(([x, d]) => {
        const m = markOf(series, d, d);
        return m && [x, m[id] * f];
      })
      .filter(Boolean),
  });
  return [line('mid', '50 %', 'var(--l4)'), line('top', 'top 10 %', 'var(--l6)')].filter((q) => q.p.length > 1);
}
// La courbe de la semaine (ou du mois) pour un chiffre au choix, avec la période d'avant et les deux repères.
export function weekCard(g, P) {
  const n = P === 30 ? 30 : 7,
    end = P === 1 ? weekEnd(g) : today(),
    k = infoOf(cfg.curve) ? cfg.curve : 'play',
    m = infoOf(k),
    lag = lagOf(k),
    now = stretch(g, k, end, n),
    old = stretch(g, k, end - n, n),
    guides = guidesOf(
      g.bm[k],
      now.map((x) => [x.d * DAY, x.d - lag]),
      factor(k),
    ),
    tone = (p) => {
      const d = dayOf(p[0]) - lag;
      return lvColor(judge(p[1], marks(g, k, d, d)));
    };
  const avg = span(g, k, end - n + 1 - lag, end - lag),
    before = span(g, k, end - 2 * n + 1 - lag, end - n - lag),
    done = now.filter((x) => x.src !== 'cours'),
    best = done.length ? done.reduce((a, x) => (x.v > a.v ? x : a)) : null,
    sum = ['nw', 'ses', 'rev', 'pay'].includes(k);
  return card(
    {
      key: 'curve',
      icon: 'curve',
      title: n === 7 ? 'Ta semaine' : 'Tes 30 derniers jours',
      sub: `${m.name}, du ${dayName(end - n + 1)} au ${end === today() ? 'jour en cours' : dayName(end)}`,
      help: k,
    },
    h(
      'div',
      { class: 'ask slide', key: 'pick' },
      ['play', 'd1', 'd7', 'cvr', 'arppu', 'ptr', 'dau', 'nw', 'rev'].map((q) =>
        h(
          'button',
          {
            type: 'button',
            key: q,
            class: q === k ? 'on' : '',
            onclick: () => {
              setCfg('curve', q);
              redraw();
            },
          },
          infoOf(q).name,
        ),
      ),
    ),
    now.length > 1
      ? [
          h(
            'div',
            { class: 'figs top', key: 'f' },
            h('div', { class: 'fig' }, h('small', null, sum ? 'Total' : 'Moyenne'), h('b', null, m.fmt(avg.v)), delta(avg.v, before.v)),
            h('div', { class: 'fig' }, h('small', null, n === 7 ? 'Semaine d’avant' : '30 jours d’avant'), h('b', null, m.fmt(before.v))),
            h(
              'div',
              { class: 'fig' },
              h('small', null, 'Meilleur jour'),
              h('b', null, best ? m.fmt(best.v) : '—'),
              best ? h('small', null, `${weekDay(best.d)} ${dayName(best.d)}`) : null,
            ),
          ),
          chart({
            h: 230,
            x: n === 7 ? 'week' : 'day',
            dom: [(end - n + 1) * DAY, end * DAY],
            fmt: m.fmt,
            axis: m.fmt === mins ? (v) => `${nf(1).format(v)} min` : m.fmt,
            whole: ['dau', 'nw'].includes(k),
            vs: ['now', 'old', n === 7 ? 'par rapport à la semaine d’avant' : 'par rapport à la période d’avant'],
            pick: P === 1 ? (x) => pickDay(dayOf(x)) : null,
            foot: lag ? (x) => ({ text: `Nouveaux du ${dayName(dayOf(x) - lag)}, revenus ce jour-là` }) : null,
            series: [
              {
                id: 'now',
                name: n === 7 ? 'Cette semaine' : 'Ces 30 jours',
                color: m.color,
                area: true,
                dots: n === 7 ? tone : null,
                p: now.map((x) => [x.d * DAY, x.v, x.src, x.plus]),
              },
              {
                id: 'old',
                name: n === 7 ? 'Semaine d’avant' : 'Période d’avant',
                color: C.ghost,
                ghost: true,
                p: old.map((x) => [(x.d + n) * DAY, x.v]),
              },
              ...guides,
            ],
          }),
        ]
      : has(g, k === 'nw' ? 'nouv' : k)
        ? empty('curve', 'Il faut au moins deux jours', 'La courbe apparaît dès que deux journées ont un chiffre.')
        : skeleton(1, 'tall'),
  );
}

// ---------- Bilan de la journée ----------
export function bilanCard(g, d) {
  const t = today(),
    r = report(g, d);
  const late = Date.now() - (d + 1) * DAY,
    install = r.part,
    before = g.since && (d + 1) * DAY <= g.since;
  const state =
    r.step === 3
      ? 'Confirmé par Roblox. L’écart montre si le calcul de l’appli était juste.'
      : r.step === 2
        ? `Calculé par l’appli${install ? ` à partir de ${clock(g.since)}, quand le script est arrivé dans ton jeu` : ''}. Les chiffres officiels de Roblox arrivent dans la journée, souvent vers 18 h.`
        : d >= t
          ? `Calcul en direct jusqu’à ${closeHour(d)}, dans ${left((d + 1) * DAY - Date.now())}. Ensuite le chiffre est figé, puis Roblox publie le sien.`
          : r.late
            ? 'Les serveurs envoient leurs derniers comptes : calcul dans quelques minutes.'
            : before
              ? 'Le script n’était pas encore dans le jeu ce jour-là : seuls les chiffres de Roblox seront affichés.'
              : g.since
                ? 'Le script n’a rien envoyé pour cette journée.'
                : 'Il manque le script dans ton jeu : sans lui, il faut attendre les chiffres de Roblox.';
  const steps = [
    [
      'Journée comptée',
      d >= t ? `${Math.round(((Date.now() % DAY) / DAY) * 100)} %` : g.days[d] ? (install ? 'en partie' : 'terminée') : '—',
      d >= t ? ((Date.now() % DAY) / DAY) * 100 : g.days[d] ? (install ? 45 : 100) : 0,
    ],
    [
      d >= t ? 'Calcul en direct' : `Calcul à ${closeHour(d)}`,
      d >= t ? (g.days[t] ? 'en cours' : '—') : r.app ? 'fait' : r.late ? 'dans un instant' : '—',
      d >= t ? (g.days[t] ? 60 : 0) : r.app ? 100 : 0,
    ],
    ['Chiffres Roblox', r.off ? 'arrivés' : d >= t ? 'demain vers 18 h' : late < 2 * DAY ? 'en attente' : '—', r.off ? 100 : 0],
  ];
  const lines = r.lines.filter((x) => x.app != null || x.off != null);
  return card(
    { key: 'bilan', cls: 'bil', icon: 'day', title: d >= t ? 'La journée en cours' : `Bilan du ${dayName(d)}`, help: 'bilan', sub: state },
    h(
      'div',
      { class: 'steps3' },
      steps.map(([a, b, w]) => h('div', { class: w >= 100 ? 'done' : '', style: `--w:${w}%` }, h('b', null, a), b)),
    ),
    lines.length
      ? h(
          'div',
          { class: 'tablewrap' },
          h(
            'table',
            null,
            h(
              'thead',
              null,
              h(
                'tr',
                null,
                h('th', null, 'Chiffre'),
                (d >= t ? ['Compté', 'Prévu ce soir'] : ['Appli', 'Roblox', 'Écart']).map((z) => h('th', null, z)),
              ),
            ),
            h(
              'tbody',
              null,
              lines.map((x) => {
                const m = infoOf(x.k),
                  guess = x.k === 'rew' ? '≈ ' : '', // l'application ne compte pas les récompenses : elle les estime
                  e = x.app != null && x.off != null ? apart(x.app, x.off) : null,
                  y = d >= t ? liveOf(g, x.k) : null;
                return h(
                  'tr',
                  { key: x.k },
                  h('td', null, m.name, lagOf(x.k) ? [' ', h('small', null, `nouveaux du ${dayName(x.d)}`)] : null),
                  h(
                    'td',
                    { class: x.app == null ? 'mu' : '' },
                    x.app == null ? '—' : x.off != null ? m.fmt(x.app) : h('b', null, guess + m.fmt(x.app)),
                  ),
                  y
                    ? h('td', { class: ahead(y) ? 'soon' : 'mu' }, ahead(y) ? `≈ ${m.fmt(y.est)}` : '—')
                    : [
                        h('td', { class: x.off == null ? 'mu' : '' }, x.off == null ? (guess ? '—' : '…') : h('b', null, m.fmt(x.off))),
                        h('td', { class: 'mu' }, e == null ? '' : e < 0.05 ? 'aucun' : `${nf(1).format(e)} %`),
                      ],
                );
              }),
            ),
          ),
        )
      : empty(
          'wait',
          'Rien à calculer pour ce jour',
          'Installe le script dans ton jeu : l’appli fera les comptes toute seule, en direct.',
          h(
            'div',
            { class: 'btns' },
            btn('Relier mon jeu', () => go('relier'), { icon: 'link', kind: 'small' }),
          ),
        ),
  );
}

// ---------- Question à poser à son IA, avec les vrais chiffres ----------
const ASK = {
  play: ['Temps de jeu', (v) => `Les joueurs restent ${v} en moyenne. Qu’est-ce qui les fait partir, et que changer en premier ?`],
  d1: ['Retour le lendemain', (v) => `Seulement ${v} des nouveaux reviennent le lendemain. Qu’est-ce qui leur donnerait envie de revenir demain ?`],
  d7: ['Retour après 7 jours', (v) => `${v} des nouveaux reviennent après une semaine. Quel objectif long ajouter pour les garder ?`],
  cvr: ['Plus d’acheteurs', (v) => `${v} des joueurs achètent. Que vendre, et à quel moment de la partie, pour en convaincre plus ?`],
  arppu: ['Panier moyen', (v) => `Un acheteur rapporte ${v}. Quelles offres ajouter sans gêner ceux qui ne paient pas ?`],
  ptr: ['Icône et titre', (v) => `${v} des gens qui voient mon jeu sur l’accueil le lancent. Comment changer l’icône et le titre pour faire mieux ?`],
};
export function askCard(g, game, P, day) {
  const list = Object.keys(KEYS)
    .map((k) => {
      const x = figure(g, k, P, day);
      return { k, x, r: placeOf(g, k, x) };
    })
    .filter((q) => q.x.v != null);
  if (!list.length) return null;
  const worst = [...list].sort((a, b) => (a.r ? a.r.p : 60) - (b.r ? b.r.p : 60)),
    cur = list.find((q) => q.k === S.form.ask) || worst[0],
    question = ASK[cur.k][1](KEYS[cur.k].fmt(cur.x.v));
  const text = () =>
    [
      `Voici les chiffres de mon jeu Roblox « ${game.name} » (${P === 1 ? `journée du ${dayName(day)}${day >= today() ? ', encore en cours' : ''}` : `moyenne sur ${P} jours`}) :`,
      ...list.map(
        (q) =>
          `- ${KEYS[q.k].name} : ${KEYS[q.k].fmt(q.x.v)}${q.r ? ` (${q.r.good ? 'au-dessus' : 'en dessous'} de la médiane des ${q.r.genre} : ${KEYS[q.k].fmt(q.r.mid)})` : ''}`,
      ),
      '',
      `Question : ${question}`,
      'Réponds avec trois changements concrets, du plus rapide au plus long, en disant quel chiffre chacun doit faire bouger. Regarde d’abord le code du jeu.',
    ].join('\n');
  return card(
    { key: 'ask', icon: 'bot', title: 'Demande à ton IA', sub: 'La question et tes vrais chiffres, prêts à coller' },
    h('p', { class: 'quote' }, `« ${question} »`),
    h(
      'div',
      { class: 'ask' },
      worst.map((q) =>
        h(
          'button',
          {
            type: 'button',
            key: q.k,
            class: q.k === cur.k ? 'on' : '',
            onclick: () => {
              S.form.ask = q.k;
              redraw();
            },
          },
          ASK[q.k][0],
        ),
      ),
    ),
    h('div', { class: 'btns', style: 'margin-top:16px' }, copyBtn('Copier avec mes chiffres', text)),
  );
}

// ---------- Une journée contre celle d'avant, heure par heure ----------
const hoursOn = (g, key, d) => {
  const inDay = (list) => (list || []).filter((p) => p[0] >= d * DAY && p[0] < (d + 1) * DAY),
    a = inDay(pts(g, key)),
    b = inDay(oldDay(g, key, d) || oldDay(g, key, d + 1));
  return b.length > a.length ? b : a;
};
export function dayVsDay(g, key, o, d = today()) {
  const t0 = d * DAY,
    now = hoursOn(g, key, d),
    old = hoursOn(g, key, d - 1).map((p) => [p[0] + DAY, p[1]]),
    live = d >= today();
  if (!now.length && !old.length) return null;
  return chart({
    h: 220,
    x: 'hour',
    dom: [t0, t0 + 23 * HOUR],
    fmt: o.fmt,
    axis: short,
    whole: true,
    live,
    vs: ['now', 'old', live ? 'par rapport à hier' : 'par rapport à la veille'],
    series: [
      { id: 'now', name: live ? 'Aujourd’hui' : dayName(d), color: o.color, p: now, area: true },
      { id: 'old', name: live ? 'Hier' : dayName(d - 1), color: C.ghost, ghost: true, p: old },
    ],
    ...(o.more || {}),
  });
}
export function sourceBars(g, key, days, o = {}) {
  const end = o.end != null ? o.end * DAY : last(g, key),
    list = dress('source', rows(g, key))
      .map((x) => ({ ...x, v: x.p.filter((p) => p[0] > end - days * DAY && p[0] <= end).reduce((a, p) => a + p[1], 0) }))
      .filter((x) => x.v > 0)
      .sort((a, b) => b.v - a.v),
    all = list.reduce((a, x) => a + x.v, 0);
  return list.length
    ? hbars(
        list.slice(0, 7).map((x) => ({ ...x, right: pct((x.v / all) * 100) })),
        short,
        o,
      )
    : null;
}
export const products = (g, key, raw) => {
  const list = (raw || rows(g, key))
    .map((r) => ({ id: r.id, name: r.n || r.id, v: r.p.reduce((a, p) => a + p[1], 0), color: C.yellow }))
    .filter((x) => x.v > 0)
    .sort((a, b) => b.v - a.v);
  return list.length ? hbars(list.slice(0, 7), robux) : null;
};
const more = (page) => h('button', { class: 'tag', type: 'button', onclick: () => openPage(page) }, 'Détail', icon('right', 13));
export const waitOr = (g, key, node, text) => node || (has(g, key) ? empty('info', text || 'Pas encore de donnée') : skeleton(1, 'tall'));

// Six pastilles, une par chiffre clé : on voit d'un coup d'œil ce qui va et ce qui ne va pas.
export const dots6 = (list) =>
  h(
    'span',
    { class: 'dots6' },
    list.map(({ k, r }) =>
      h('i', { class: r ? `lv${r.lv.id}` : '', title: `${KEYS[k].name}${r ? ` : ${r.lv.text.toLowerCase()}` : ' : pas de repère'}` }),
    ),
  );

export function resume(g, game) {
  const P = cfg.period,
    t = today(),
    d = dayShown(g),
    live = P === 1 && d >= t,
    k6 = Object.keys(KEYS).filter((k) => !live || k !== 'ptr'),
    now = playersNow(g),
    rep = report(g, d),
    at = g.days[t] && g.days[t].t1 * 1000;
  const title = P === 1 ? (live ? `aujourd’hui, ${dayLong(t)}` : dayLong(d)) : `les ${P} derniers jours finis`;
  const state = live
    ? at
      ? [`Calculé en direct sur ${int(g.days[t].s)} session${g.days[t].s > 1 ? 's' : ''} finie${g.days[t].s > 1 ? 's' : ''}, actualisé `, age(at)]
      : 'Rien de compté pour l’instant'
    : P !== 1
      ? 'Journées de minuit à minuit, heure UTC'
      : rep.off
        ? 'Chiffres officiels de Roblox'
        : rep.app
          ? `Calculé par l’appli${rep.part ? `, compté depuis ${clock(g.since)}` : ''} ; Roblox publie dans la journée, souvent vers 18 h`
          : d === t - 1
            ? 'Roblox publie cette journée dans la journée, souvent vers 18 h'
            : 'Aucun chiffre pour ce jour';
  return [
    h(
      'div',
      { class: 'ph' },
      h(
        'div',
        null,
        h(
          'span',
          { class: 'eyebrow' },
          h('i', { class: 'dot' + (now.v > 0 ? ' online' : ' off') }),
          now.v == null ? 'Chargement…' : `${int(now.v)} en jeu`,
        ),
        h('h1', null, game.name),
        h('p', { class: 'when' }, h('b', null, cap(title)), h('span', null, state)),
      ),
      seg(
        P,
        [
          [1, 'Jour'],
          [7, '7 jours'],
          [30, '30 jours'],
        ],
        (v) => {
          setCfg('period', v);
          redraw();
        },
        'Période',
      ),
    ),
    P === 1 ? weekStrip(g) : null,
    noteCard(g, game, P === 1 ? d : (lastKnown(g, 'dau') ?? t - 1), P === 1 ? 0 : P),
    live && !g.days[t]
      ? h(
          'div',
          { class: 'banner w', key: 'noscript' },
          icon('link', 20),
          h(
            'div',
            null,
            h('b', null, 'Le script n’a encore rien compté aujourd’hui'),
            h('p', null, 'Les calculs en direct viennent du script MesStats dans ton jeu. Roblox, lui, ne publie ses chiffres que le lendemain.'),
            h(
              'div',
              { class: 'btns' },
              btn('Relier mon jeu', () => go('relier'), { kind: 'small', icon: 'link' }),
              btn('Voir hier', () => pickDay(t - 1), { kind: 'ghost small' }),
            ),
          ),
        )
      : null,
    h(
      'div',
      { class: 'grid k3', key: 'six' },
      k6.map((k) => kpiCard(g, k, P, { day: d })),
    ),
    weekCard(g, P),
    h(
      'div',
      { class: 'grid six', key: 'more' },
      ['dau', 'nw', 'ses', 'med', 'rev', 'peak'].map((k) => moreTile(g, k, P, { day: d })),
    ),
    card(
      {
        key: 'pvs',
        icon: 'activity',
        title: P !== 1 || live ? 'Joueurs en jeu, aujourd’hui et hier' : `Joueurs en jeu, ${dayName(d)}`,
        sub: 'Le plus grand nombre de joueurs à chaque heure, à ton heure locale',
        right: more('direct'),
      },
      waitOr(g, 'ccuH', dayVsDay(g, 'ccuH', { color: C.blue, fmt: int }, P === 1 ? d : t), 'Personne n’est venu ces deux jours-là'),
    ),
    h(
      'div',
      { class: 'cols', key: 'c1' },
      bilanCard(g, P === 1 ? d : t - 1),
      h(
        'div',
        { class: 'stack' },
        askCard(g, game, P, d),
        pathsCard(g, {
          key: 'src',
          title: 'D’où viennent les joueurs',
          days: P === 30 ? 30 : 7,
          end: P === 1 && !live ? Math.min(t, Math.max(d, weekEnd(g))) : null,
          sel: P === 1 && !live ? d : null,
          right: more('arrivees'),
        }),
      ),
    ),
    card(
      {
        key: 'coh',
        icon: 'retention',
        title: 'Retour des nouveaux joueurs',
        help: 'coh',
        sub: cohortSub(),
        right: more('retention'),
      },
      waitOr(g, 'coh', cohorts(g), 'Il faut au moins deux jours de joueurs'),
    ),
    h(
      'div',
      { class: 'cols', key: 'c3' },
      card(
        {
          key: 'rbh',
          icon: 'ventes',
          title: P !== 1 || live ? 'Robux, aujourd’hui et hier' : `Robux, ${dayName(d)}`,
          help: 'robjour',
          sub: 'Par heure, part de Roblox déjà enlevée',
          right: more('ventes'),
        },
        waitOr(g, 'robH', dayVsDay(g, 'robH', { color: C.yellow, fmt: robux }, P === 1 ? d : t), 'Aucune vente ces deux jours-là'),
      ),
      card(
        {
          key: 'prod',
          icon: 'cart',
          title: 'Ce qui se vend le mieux',
          sub: P === 1 && !live ? dayName(d) : '7 derniers jours',
          right: more('ventes'),
        },
        P === 1 && !live
          ? oldDay(g, 'prod', d)
            ? products(g, '', oldDay(g, 'prod', d)) || empty('cart', 'Aucune vente ce jour-là')
            : skeleton(1, 'tall')
          : waitOr(g, 'prod7', products(g, 'prod7'), 'Aucune vente sur 7 jours'),
      ),
    ),
    precisionCard(g),
  ];
}
