// Événements et entonnoirs que le jeu envoie lui-même à Roblox (AnalyticsService).
import { me } from '../core/store.js';
import { DAY, HOUR, today } from '../core/format.js';
import { G, askMetric, askValues, enqueue, keep, changed } from './roblox.js';

const iso = (ms) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z');
export function loadEvents(id) {
  const p = me(),
    g = G(id);
  if (!p || !p.key || g.auth || Date.now() - (g.evAt || g.evTry || 0) < 6 * HOUR) return;
  g.evTry = Date.now();
  const end = today() * DAY,
    range = (n) => ({ startTime: iso(end - n * DAY), endTime: iso(end) }),
    ev = { names: [], counts: {}, funnels: {} };
  const only = (dimension, value) => [{ dimension, values: [value], operation: 'In' }];
  const step = (tag, run) =>
    new Promise((done) => {
      enqueue(`${id}/ev-${tag}`, 1, async () => {
        try {
          await run();
        } catch (e) {
          if (e && e.status === 429) throw e;
        }
        done();
      });
    });
  (async () => {
    let events = [],
      funnels = [];
    await Promise.all([
      step('noms', async () => {
        events = await askValues(p.key, id, 'CustomEventCount', 'CustomEventName', 14);
      }),
      step('entonnoirs', async () => {
        funnels = await askValues(p.key, id, 'FunnelUserTotalCount', 'FunnelName', 14);
      }),
    ]);
    await Promise.all([
      ...events.slice(0, 12).map((n) =>
        step('e' + n, async () => {
          const r = await askMetric(p.key, id, {
            metric: 'CustomEventCount',
            granularity: 'OneDay',
            filter: only('CustomEventName', n),
            ...range(14),
          });
          if (r[0] && r[0].p.length) {
            ev.names.push(n);
            ev.counts[n] = r[0].p.map((x) => [x[0], x[1]]);
          }
        }),
      ),
      ...funnels.slice(0, 4).map((n) =>
        step('f' + n, async () => {
          const r = await askMetric(p.key, id, {
            metric: 'FunnelUserTotalCount',
            granularity: 'None',
            breakdown: ['FunnelStep'],
            filter: only('FunnelName', n),
            ...range(7),
          });
          const s = r
            .map((x) => ({ id: x.id, name: x.n && x.n !== x.id ? x.n : `Étape ${x.id}`, v: x.p.reduce((a, q) => a + q[1], 0) }))
            .sort((a, b) => (parseFloat(a.id) || 0) - (parseFloat(b.id) || 0));
          if (s.length) ev.funnels[n] = s;
        }),
      ),
    ]);
    const size = (n) => (ev.counts[n] || []).slice(-7).reduce((a, q) => a + q[1], 0);
    ev.names.sort((a, b) => size(b) - size(a));
    g.ev = ev;
    g.evAt = Date.now();
    keep(id);
    changed(id);
  })();
}
