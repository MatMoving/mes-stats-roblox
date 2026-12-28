import { s } from '../core/dom.js';

const X = 353,
  Y = 163,
  STOPS = [
    [0, '#f0504f'],
    [0.3, '#f58f3f'],
    [0.58, '#f3d043'],
    [1, '#37d482'],
  ];
const dot = (cls, r) => s('circle', { class: cls, cx: X, cy: Y, r });

/** Le logo du démarrage : la courbe du M se trace, puis le point du direct s'allume et envoie ses ondes. */
export const logo = (cls = '') =>
  s(
    'svg',
    { class: `logo ${cls}`.trim(), viewBox: '40 66 430 380', width: 118, height: 104, 'aria-hidden': 'true' },
    s(
      'defs',
      null,
      s(
        'linearGradient',
        { id: 'logo-m', gradientUnits: 'userSpaceOnUse', x1: 95, x2: 415, y1: 0, y2: 0 },
        STOPS.map(([offset, color]) => s('stop', { offset, 'stop-color': color })),
      ),
      s(
        'mask',
        { id: 'logo-c', maskUnits: 'userSpaceOnUse', x: 0, y: 0, width: 512, height: 512 },
        s('path', { d: 'M0 0h512v512H0z', fill: '#fff' }),
        s('circle', { cx: X, cy: Y, r: 52 }),
      ),
    ),
    dot('wv', 41),
    dot('wv two', 41),
    s('path', { class: 'cv', d: 'M95 394L143 215 240 340 353 163 415 394', pathLength: 1, mask: 'url(#logo-c)' }),
    dot('pt', 41),
  );
