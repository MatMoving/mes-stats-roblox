// Les récompenses créateur (« Creator Rewards ») : des Robux que Roblox verse en plus des ventes.
//   · engagement quotidien : 5 Robux par jour pour chaque « dépensier actif » qui reste 10 minutes, si le jeu est dans les trois premiers qu'il lance ;
//   · joueurs amenés sur Roblox, nouveaux ou de retour : 35 % de leurs premiers achats.
// Seul Roblox peut les compter : le script du jeu ne sait pas qui est dépensier. Il les annonce « Projected », puis les valide.
// Les Robux d'une journée restent bloqués 60 jours, qu'elle soit déjà validée ou non.
//
// Ce chiffre n'est pas dans la liste publique de Roblox. S'il le refuse à la clé, l'application donne une estimation et le redemande plus tard.
import { DAY, today, dayOf } from '../core/format.js';
import { rows, has, last, G } from './roblox.js';

export const HOLD = 60;
const PAID = 5;
const page = (id) => `https://create.roblox.com/dashboard/creations/experiences/${id}/monetization/creator-rewards`;
export const hub = (id) => page(G(id).id);

// Le chiffre par type s'il existe, sinon le total seul.
const src = (g) => (has(g, 'rew') || !has(g, 'rewT') ? 'rew' : 'rewT');
const refused = (g, k) => !!(g.q[k] && g.q[k].bad && !g.q[k].at);
// Roblox donne-t-il ce chiffre ? 'oui' · 'non' (refusé à cette clé) · '' (pas encore de réponse)
export const given = (g) => (has(g, src(g)) ? 'oui' : refused(g, 'rew') && refused(g, 'rewT') ? 'non' : '');
// Les questions à poser pour ce jeu, d'après ce que Roblox a déjà refusé.
export const asks = (g) => ['rew', ...(refused(g, 'rew') ? ['rewT'] : []), ...(given(g) === 'non' ? ['actN', 'actT'] : [])];

// ---------- Le chiffre de Roblox ----------
const kept = new WeakMap();
// Par jour : { v : total, wait : la part pas encore validée, soft : Roblox peut encore changer cette journée }.
function table(g) {
  const list = rows(g, src(g));
  let m = kept.get(list);
  if (!m) {
    m = new Map();
    for (const r of list)
      for (const [t, v, status] of r.p) {
        const d = dayOf(t),
          x = m.get(d) || { v: 0, wait: 0 };
        x.v += v;
        if (status === 'Projected') {
          x.wait += v;
          x.soft = true;
        }
        m.set(d, x);
      }
    kept.set(list, m);
  }
  return m;
}
export const paid = (g, d) => (given(g) === 'oui' ? table(g).get(d) || null : null);
// Jusqu'où Roblox a compté. Il n'écrit pas forcément les jours à zéro, et il publie les récompenses un jour après le nombre de joueurs :
// deux jours avant le dernier chiffre de joueurs, un jour absent vaut donc zéro.
export const until = (g) => (given(g) === 'oui' ? Math.max(dayOf(last(g, src(g))), dayOf(last(g, 'dau')) - 2) : dayOf(last(g, 'actN')));

// ---------- L'estimation, si Roblox refuse ----------
// Part des dépensiers actifs qui rapportent les 5 Robux, d'après leur temps de jeu moyen (en minutes). Réglée sur les journées de trois jeux :
// l'ordre de grandeur est bon sur une semaine, pas sur un seul jour.
export const share = (minutes) => (minutes > 0 ? 0.35 * Math.exp(-10 / minutes) : 0);
const ofActive = (g, k, d) => {
  const r = rows(g, k).find((x) => /^active/i.test(x.id)),
    p = r && r.p.find((x) => dayOf(x[0]) === d);
  return p ? p[1] : 0;
};
export function reckon(g, d) {
  if (given(g) !== 'non' || !has(g, 'actN') || !has(g, 'actT') || d * DAY > last(g, 'actN')) return null;
  return PAID * ofActive(g, 'actN', d) * share(ofActive(g, 'actT', d));
}

// Ce qui est encore bloqué sur une journée : tout pendant 60 jours, puis seulement ce que Roblox n'a toujours pas validé.
const held = (d, x) => (d > today() - HOLD ? x.v : x.wait);

// ---------- Une période ----------
// kinds : par type · wait : pas encore validé · held : encore bloqué · came : dépensiers actifs venus (comptés une fois par jour) · made : ceux qui ont compté
export function rewards(g, from, to) {
  const out = { total: 0, wait: 0, held: 0, kinds: [], came: null, made: null, est: given(g) === 'non' };
  if (out.est) {
    for (let d = from; d <= to; d++) out.total += reckon(g, d) || 0;
    return out;
  }
  for (const [d, x] of table(g))
    if (d >= from && d <= to) {
      out.total += x.v;
      out.wait += x.wait;
      out.held += held(d, x);
    }
  if (!has(g, 'rew')) return out; // le total seul : pas de détail par type
  out.kinds = rows(g, 'rew').map((r) => ({ id: r.id, v: r.p.reduce((a, [t, v]) => (dayOf(t) >= from && dayOf(t) <= to ? a + v : a), 0) }));
  if (has(g, 'actN')) {
    // les deux chiffres portent sur les mêmes journées : celles où Roblox a publié les deux
    const end = Math.min(to, until(g), dayOf(last(g, 'actN')));
    out.came = 0;
    out.made = 0;
    for (let d = from; d <= end; d++) out.came += ofActive(g, 'actN', d);
    for (const r of rows(g, 'rew')) if (/^daily/i.test(r.id)) for (const [t, v] of r.p) if (dayOf(t) >= from && dayOf(t) <= end) out.made += v / PAID;
  }
  return out;
}
// La plus ancienne récompense encore bloquée, et le jour où elle devrait se débloquer.
export function unlock(g) {
  let first = null;
  if (given(g) === 'oui') for (const [d, x] of table(g)) if (held(d, x) > 0 && (first == null || d < first)) first = d;
  return first == null ? null : { from: first, day: Math.max(today() + 1, first + HOLD) };
}
