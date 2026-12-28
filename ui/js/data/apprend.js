// Ce que l'application apprend de ses écarts. Seulement des calculs : aucune date, aucun jeu.
//
// Chaque journée finie donne une leçon : e = ln(vrai chiffre ÷ chiffre annoncé). Un écart qui se répète est corrigé les jours
// suivants ; un écart qui change de sens d'un jour à l'autre est du hasard, et ne corrige rien.

const USUAL = 0.07; // écart ordinaire d'un jour à l'autre, tant qu'on n'a pas assez de journées pour le mesurer
const HUGE = 0.5; // au-delà, c'est un accident (serveurs coupés, jeu fermé) : il ne compte pas plus que ça
const MOST = Math.log(1.5); // correction la plus forte acceptée

// list : [{ e, w, v }] · w : confiance de 0 à 1 · v : la part de hasard de cette leçon (peu de joueurs = beaucoup de hasard)
// Renvoie k : par combien multiplier le prochain chiffre · n : journées apprises · sys : ce qui reste d'erreur, hasard du jour mis à part.
export function lesson(list) {
  const use = list.filter((x) => isFinite(x.e) && x.w > 0),
    all = use.reduce((a, x) => a + x.w, 0);
  if (!all) return { k: 1, n: 0, sys: USUAL };
  const e = (x) => Math.max(-HUGE, Math.min(HUGE, x.e)),
    mean = use.reduce((a, x) => a + x.w * e(x), 0) / all,
    days = (all * all) / use.reduce((a, x) => a + x.w * x.w, 0), // combien de journées ça représente vraiment
    luck = use.reduce((a, x) => a + x.w * (x.v || 0), 0) / all,
    seen = days > 1.01 ? (use.reduce((a, x) => a + x.w * (e(x) - mean) ** 2, 0) / all) * (days / (days - 1)) : 0,
    // au début on suppose un écart ordinaire, puis les journées vues prennent le dessus
    spread = (2 * (USUAL * USUAL + luck) + Math.max(0, days - 1) * seen) / (2 + Math.max(0, days - 1)),
    // la part de l'écart moyen qui n'est pas due au hasard
    sure = mean ? Math.max(0, 1 - spread / days / (mean * mean)) : 0,
    fix = Math.max(-MOST, Math.min(MOST, mean * sure * (days / (days + 1))));
  return { k: Math.exp(fix), n: use.length, sys: Math.sqrt(Math.max(0.0004, spread - luck)) };
}

// La fourchette d'une prévision : environ huit fois sur dix, le vrai chiffre tombe dedans. v : l'incertitude (au carré, en logarithme).
export function range(est, v) {
  const s = 1.35 * Math.sqrt(v);
  return { lo: est * Math.exp(-s), hi: est * Math.exp(s) };
}
