// L'argent gagné : ventes et récompenses créateur ensemble, et leur valeur en dollars avec DevEx.
// Si Roblox ne donne pas les récompenses, l'estimation de l'application les remplace : l'écran doit alors écrire « ≈ » (voir `rough`).
import { DAY, today } from '../core/format.js';
import { rows } from './roblox.js';
import { curve, span } from './day.js';
import { given, rewards } from './primes.js';

export const RATE = 0.0038; // dollars par Robux, au taux DevEx normal
const TOP = 0.0054; // achats de joueurs américains de 18 ans et plus

// Les récompenses des `n` derniers jours. rough : elles sont estimées.
export const bonus = (g, n) => rewards(g, today() - n, today() - 1).total;
export const rough = (g) => given(g) === 'non';
// Ventes et récompenses, jour par jour.
export function earned(g, n) {
  const m = new Map(curve(g, 'rev', n, false).map((p) => [p[0], p[1]]));
  for (const p of curve(g, 'rew', n, false)) m.set(p[0], (m.get(p[0]) || 0) + p[1]);
  return [...m].sort((a, b) => a[0] - b[0]);
}
// Robux → dollars : deux taux DevEx existent, Roblox dit lequel s'applique à chaque Robux vendu. Les récompenses sont au taux normal.
export function devex(g, from, to) {
  let v = 0,
    known = 0;
  for (const s of rows(g, 'revBal'))
    for (const p of s.p)
      if (p[0] >= from * DAY && p[0] <= to * DAY) {
        v += p[1] * (/us.?o?18/i.test(s.id) ? TOP : RATE);
        known += p[1];
      }
  const all = span(g, 'rev', from, to).v;
  return all == null ? null : v + (Math.max(0, all - known) + rewards(g, from, to).total) * RATE;
}
