// Par où arrivent les joueurs, jour par jour, et qui de l'accueil ou des pubs en amène le plus.
import { DAY, dayOf } from '../core/format.js';

const HOME = /^homerec|recommend/i;
export const ADS = /sponsor|^ads?$|search_?ads?$/i;

// Roblox n'écrit pas les jours à zéro : on les remet, jusqu'au dernier jour publié. from et to en millisecondes.
export function filled(p, from, to, step = DAY) {
  const m = new Map(p.map((q) => [q[0], q])),
    out = [];
  for (let t = from; t <= to; t += step) out.push(m.get(t) || [t, 0]);
  return out;
}
// Dernier instant connu d'un groupe de courbes.
export const endOf = (list) => list.reduce((a, x) => x.p.reduce((b, p) => Math.max(b, p[0]), a), 0);

// L'accueil contre les pubs : leurs chiffres au dernier jour, qui est devant, et depuis combien de jours de suite.
export function duel(list, from, to) {
  const at = (re, t) => list.filter((x) => re.test(x.id)).reduce((a, x) => a + ((x.p.find((p) => p[0] === t) || [0, 0])[1] || 0), 0);
  const home = at(HOME, to),
    ads = at(ADS, to);
  if (!home && !ads) return null;
  const ahead = home > ads;
  let first = to;
  for (let t = to - DAY; t >= from; t -= DAY) {
    const h = at(HOME, t),
      a = at(ADS, t);
    if (h + a === 0 || h > a !== ahead) break;
    first = t;
  }
  // Le croisement ne compte que si les pubs étaient vraiment devant la veille.
  const eve = first - DAY,
    crossed = ahead && ads > 0 && eve >= from && at(ADS, eve) > at(HOME, eve);
  return { home, ads, ahead, first: dayOf(first), days: Math.round((to - first) / DAY) + 1, crossed, day: dayOf(to) };
}
