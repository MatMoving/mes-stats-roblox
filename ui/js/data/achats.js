// Les achats : ce que le script du jeu note à chaque vente (MemoryStore « MesStatsAchats »), pour la liste de l'écran Ventes.
// Les notifications sont envoyées par le cœur natif (src-tauri/src/veille.rs), qui lit la même liste même fenêtre fermée.
import { me } from '../core/store.js';
import { MIN } from '../core/format.js';
import { G, keep, changed } from './roblox.js';
import { readMap, isLive } from './live.js';

export const WITH_SALES = 4; // depuis cette version, le script principal note aussi les achats
const SILENCE = 12 * MIN, // le script fait signe toutes les 5 minutes : au-delà, il ne tourne plus
  KEPT = 150; // achats gardés sur l'appareil

// Ce que le joueur a sans doute payé, et ce qui te revient. p : prix affiché · r : part de ce prix, quand Roblox le baisse dans son pays.
export const paid = (x) => (typeof x.p === 'number' && x.p > 0 ? Math.round(x.p * (x.r || 1)) : null);
export const yours = (x) => {
  const v = paid(x);
  return v == null ? null : Math.floor((v * 7) / 10); // Roblox garde 30 %
};

export async function pollSales(id) {
  const p = me(),
    g = G(id);
  if (!p || !p.key) return;
  let r;
  try {
    r = await readMap(p.key, id, 'MesStatsAchats');
  } catch {
    r = { status: 0, items: [] };
  }
  const at = Date.now(),
    get = (k) => (r.items.find((x) => x.id === k) || { v: {} }).v;
  if (r.status !== 200 && r.status !== 404) {
    g.sale = { ...g.sale, at, state: r.status === 401 || r.status === 403 ? 'droit' : 'erreur' };
    changed(id);
    return;
  }
  const list = (Array.isArray(get('liste').l) ? get('liste').l : [])
      .filter((x) => x && x.u && x.t)
      .map((x) => ({ u: String(x.u), t: x.t * 1000, k: x.k, n: String(x.n || 'Un article'), p: x.p, r: x.r })),
    had = new Set((g.buys || []).map((x) => x.u)),
    now = new Set(list.map((x) => x.u)),
    first = !g.sale || !g.sale.t;
  g.sale = { at, state: 'ok', t: Math.max((get('signe').t || 0) * 1000, ...list.map((x) => x.t)) };
  g.buys = [...list, ...(g.buys || []).filter((x) => !now.has(x.u))].sort((a, b) => b.t - a.t).slice(0, KEPT);
  if (first || list.some((x) => !had.has(x.u))) keep(id);
  changed(id);
}

// Les achats de ce jeu sont-ils signalés ?
// oui · calme (installé, personne ne joue) · muet (installé, mais plus de nouvelles) · non · droit (la clé ne peut pas lire) · attente
export function salesState(g) {
  const s = g.sale;
  if (!s) return 'attente';
  if (s.t && Date.now() - s.t < SILENCE) return 'oui';
  if (s.state === 'droit') return 'droit';
  if (s.state === 'erreur' && !s.t) return 'attente';
  if (s.t) return isLive(g) ? 'muet' : 'calme';
  return isLive(g) && g.live.top >= WITH_SALES ? 'oui' : 'non'; // le script vient de démarrer : son premier signe arrive
}
