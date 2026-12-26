// Mise en forme des nombres, durées et dates (français).
export const MIN = 60e3,
  HOUR = 3600e3,
  DAY = 86400e3;
const ok = (v) => typeof v === 'number' && isFinite(v);
const cache = {};
export const nf = (d = 0, min = 0) =>
  (cache[d + '/' + min] = cache[d + '/' + min] || new Intl.NumberFormat('fr-FR', { maximumFractionDigits: d, minimumFractionDigits: min }));
const compact = new Intl.NumberFormat('fr-FR', { notation: 'compact', maximumFractionDigits: 1 });

export const int = (v) => (ok(v) ? nf(0).format(Math.round(v)) : '—');
export const dec = (v) => (ok(v) ? nf(1).format(v) : '—');
export const short = (v) => (ok(v) ? (Math.abs(v) < 10000 ? nf(0).format(Math.round(v)) : compact.format(v)) : '—');
export const signed = (v) => (ok(v) ? (v > 0 ? '+' : v < 0 ? '−' : '') + nf(0).format(Math.abs(Math.round(v))) : '—');
// Pourcentage déjà en % (3,9 pour 3,9 %).
export const pct = (v) => (ok(v) ? nf(Math.abs(v) < 1 && v !== 0 ? 2 : Math.abs(v) < 20 ? 1 : 0).format(v) + ' %' : '—');
// Minutes décimales → « 5 min 43 » (ou « 1 h 12 »).
export const mins = (v) => (ok(v) ? secs(v * 60) : '—');
export function secs(v) {
  if (!ok(v)) return '—';
  const t = Math.max(0, Math.round(v));
  if (t < 60) return `${t} s`;
  if (t < 3600) return `${Math.floor(t / 60)} min ${String(t % 60).padStart(2, '0')}`;
  return `${Math.floor(t / 3600)} h ${String(Math.floor((t % 3600) / 60)).padStart(2, '0')}`;
}
export const robux = (v) => (ok(v) ? short(v) + ' R$' : '—');
export const usd = (v) => (ok(v) ? nf(v < 10 ? 2 : 0, v < 10 ? 2 : 0).format(v) + ' $' : '—');

// Dates. Chez Roblox une journée va de minuit à minuit UTC : les jours sont donc toujours affichés en UTC.
export const dayOf = (ms) => Math.floor(ms / DAY);
export const today = () => dayOf(Date.now());
const D = (o) => {
  const f = new Intl.DateTimeFormat('fr-FR', o);
  return (ms) => f.format(new Date(ms));
};
const fDay = D({ day: 'numeric', month: 'short', timeZone: 'UTC' }),
  fDayLong = D({ weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }),
  fDayShort = D({ day: '2-digit', month: '2-digit', timeZone: 'UTC' }),
  fWeek = D({ weekday: 'short', timeZone: 'UTC' }),
  fNum = D({ day: 'numeric', timeZone: 'UTC' });
const fClock = D({ hour: '2-digit', minute: '2-digit' }),
  fClockS = D({ hour: '2-digit', minute: '2-digit', second: '2-digit' }),
  fFull = D({ day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
export const dayName = (d) => fDay(d * DAY),
  dayLong = (d) => fDayLong(d * DAY);
export const weekDay = (d) => fWeek(d * DAY).replace('.', ''),
  dayNum = (d) => fNum(d * DAY);
export const msDay = (ms) => fDay(ms),
  msDayShort = (ms) => fDayShort(ms),
  clock = (ms) => fClock(ms),
  clockS = (ms) => fClockS(ms),
  full = (ms) => fFull(ms);
// Heure locale à laquelle la journée UTC se termine : 1 h du matin en France l'hiver, 2 h l'été.
export const closeHour = (d = today()) => {
  const t = new Date((d + 1) * DAY);
  return t.getMinutes() ? fClock(t.getTime()) : `${t.getHours()} h`;
};
export function ago(ms) {
  const sec = Math.max(0, Math.round((Date.now() - ms) / 1000));
  if (sec < 45) return 'à l’instant';
  const m = Math.round(sec / 60);
  if (m < 60) return `il y a ${m}\u00a0min`;
  if (m < 48 * 60) return `il y a ${Math.floor(m / 60)}\u00a0h`;
  return `il y a ${Math.floor(m / 1440)}\u00a0j`;
}
// Âge d'un chiffre du direct, à la seconde près.
export function since(ms) {
  if (!ms) return '';
  const sec = Math.max(0, Math.round((Date.now() - ms) / 1000));
  if (sec < 3) return 'à l’instant';
  if (sec < 60) return `il y a ${sec}\u00a0s`;
  if (sec < 600) return `il y a ${Math.floor(sec / 60)}\u00a0min\u00a0${String(sec % 60).padStart(2, '0')}`;
  return ago(ms);
}
export function left(ms) {
  const m = Math.max(0, Math.ceil(ms / MIN));
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
}
export const plural = (n, one, many) => `${int(n)} ${n >= 2 ? many || one + 's' : one}`;
