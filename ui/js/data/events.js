// Ce que le jeu envoie lui-même à Roblox (AnalyticsService) : ses funnels et ses événements.
import { me } from '../core/store.js';
import { DAY, HOUR, MIN, today } from '../core/format.js';
import { G, askMetric, askValues, enqueue, keep, changed } from './roblox.js';

const iso = (ms) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z');
const only = (dimension, value) => ({ dimension, values: [value], operation: 'In' });
const funnelName = (x) => (/^FUNNEL_TYPE_ONBOARDING$/i.test(x.value) ? 'La première partie' : x.name);
// Met une question dans la file ; une réponse refusée n'arrête pas les autres.
const step = (id, tag, run) =>
  new Promise((done) => {
    enqueue(`${id}/${tag}`, 1, async () => {
      try {
        await run();
      } catch (e) {
        if (e && e.status === 429) throw e;
      }
      done();
    });
  });

// ---------- Funnels ----------
// g.fn : { at, names: [{ value, name }], data: { "nom|jours": { at, steps, rate } } }
const NAMES_EVERY = 6 * HOUR,
  DATA_EVERY = 15 * MIN;
export const funnel = (g, value, days) => ((g.fn && g.fn.data) || {})[`${value}|${days}`];
async function askFunnel(key, id, value, days) {
  const now = Math.floor(Date.now() / HOUR) * HOUR, // Roblox publie les funnels d'heure en heure
    count = (from, to) =>
      askMetric(key, id, {
        metric: 'FunnelUserTotalCount',
        granularity: 'None',
        breakdown: ['FunnelStep'],
        filter: [only('FunnelName', value)],
        startTime: iso(from),
        endTime: iso(to),
      });
  let r;
  try {
    r = await count(now - days * DAY, now);
  } catch (e) {
    if (e.status !== 400) throw e;
    r = await count((today() - days) * DAY, today() * DAY); // au cas où seules les journées entières seraient acceptées
  }
  return r
    .map((x) => ({ id: x.id, name: x.n && x.n !== x.id ? x.n : `Étape ${x.id}`, v: x.p.reduce((a, q) => a + q[1], 0) }))
    .sort((a, b) => (parseFloat(a.id) || 0) - (parseFloat(b.id) || 0));
}
// first : seulement le funnel de la première partie (pour la note de potentiel).
export function loadFunnels(id, days, first) {
  const p = me(),
    g = G(id);
  if (!p || !p.key || g.auth) return;
  const f = g.fn || (g.fn = { names: [], data: {} });
  if (Date.now() - Math.max(f.at || 0, f.try || 0) > (f.at ? NAMES_EVERY : 2 * MIN)) {
    f.try = Date.now();
    step(id, 'fn-noms', async () => {
      f.names = (await askValues(p.key, id, 'FunnelUserTotalCount', 'FunnelName', 60))
        .slice(0, 6)
        .map((x) => ({ value: x.value, name: funnelName(x) }));
      f.at = Date.now();
    }).then(() => {
      keep(id);
      changed(id);
      if (f.names.length) loadFunnels(id, days, first);
    });
  }
  const main = f.names.find((x) => /ONBOARDING/i.test(x.value)) || f.names[0];
  for (const { value } of first ? [main].filter(Boolean) : f.names) {
    const tag = `${value}|${days}`,
      d = f.data[tag] || (f.data[tag] = { steps: [], rate: [] });
    if (Date.now() - Math.max(d.at || 0, d.try || 0) < (d.at ? DATA_EVERY : 2 * MIN)) continue;
    d.try = Date.now();
    step(id, 'fn-' + tag, async () => {
      d.steps = await askFunnel(p.key, id, value, days);
      d.at = Date.now();
      changed(id);
      const end = d.steps[d.steps.length - 1];
      if (!end || (d.rateAt && Date.now() - d.rateAt < 6 * HOUR)) return;
      const r = await askMetric(p.key, id, {
        metric: 'FunnelCohortCompletionRate',
        granularity: 'OneDay',
        breakdown: ['FunnelStep'],
        filter: [only('FunnelStep', end.id), only('FunnelName', value)],
        startTime: iso((today() - 30) * DAY),
        endTime: iso(today() * DAY),
      });
      d.rate = ((r[0] && r[0].p) || []).map((x) => [x[0], x[1] * 100]);
      d.rateAt = Date.now();
    }).then(() => {
      keep(id);
      changed(id);
    });
  }
}

// ---------- Événements ----------
export function loadEvents(id) {
  const p = me(),
    g = G(id);
  if (!p || !p.key || g.auth || Date.now() - (g.evAt || 0) < 3 * HOUR || Date.now() - (g.evTry || 0) < 5 * MIN) return;
  g.evTry = Date.now();
  const ev = { names: [], counts: {} };
  (async () => {
    let events = [];
    await step(id, 'ev-noms', async () => {
      events = await askValues(p.key, id, 'CustomEventCount', 'CustomEventName', 28);
    });
    await Promise.all(
      events.slice(0, 12).map((x) =>
        step(id, 'ev-' + x.value, async () => {
          const r = await askMetric(p.key, id, {
            metric: 'CustomEventCount',
            granularity: 'OneDay',
            filter: [only('CustomEventName', x.value)],
            startTime: iso((today() - 14) * DAY),
            endTime: iso(today() * DAY),
          });
          if (r[0] && r[0].p.length) {
            ev.names.push(x.name);
            ev.counts[x.name] = r[0].p.map((q) => [q[0], q[1]]);
          }
        }),
      ),
    );
    const size = (n) => (ev.counts[n] || []).slice(-7).reduce((a, q) => a + q[1], 0);
    ev.names.sort((a, b) => size(b) - size(a));
    g.ev = ev;
    g.evAt = Date.now();
    keep(id);
    changed(id);
  })();
}
