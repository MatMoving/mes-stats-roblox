// Mes Stats — point de départ : chargement, affichage, et rythme des mises à jour.
import { h, paint } from './core/dom.js';
import { APP, REPO, hasCore, appInfo, wait, net, smoke, setDemo, isDemo, loadFile, saveFile, deleteFile } from './core/bridge.js';
import { db, cfg, me, gameOf, loadDb, useProfile, hasCrypto, applyLook, saveDb } from './core/store.js';
import { S, onPaint, redraw, start, openGame, openPage, go, back } from './core/nav.js';
import { DAY, MIN, HOUR, today, dayName } from './core/format.js';
import {
  G,
  open,
  need,
  NEEDS,
  calm,
  NOTE,
  ADVICE,
  onData,
  publicInfo,
  publicServers,
  votes,
  icons,
  refreshNow,
  needDay,
  keep,
  forget,
  clearQueue,
  has,
  last,
  progress,
  queue,
} from './data/roblox.js';
import { pollLive, isLive } from './data/live.js';
import { pollDays, SETTLE } from './data/day.js';
import { pollSales } from './data/achats.js';
import { loadCards, loadSignals } from './data/bench.js';
import { loadEvents, loadFunnels } from './data/events.js';
import { loadAds, loadPics, adNeeds, split } from './data/pubs.js';
import { asks } from './data/primes.js';
import { icon } from './ui/icons.js';
import { logo } from './ui/logo.js';
import { btn, toast } from './ui/parts.js';
import { prune, alive } from './ui/request.js';
import { arrange, sorted } from './ui/ordre.js';
import { side, top, dock, shown } from './screens/shell.js';
import { jeux } from './screens/jeux.js';
import { resume, dayShown, pickDay, weekStrip } from './screens/resume.js';
import { direct } from './screens/direct.js';
import { joueurs, retention, funnels, ventes, arrivees, algo, avis, extras } from './screens/details.js';
import { CARDS, pubs, pubsExtras } from './screens/pubs.js';
import { relier, testLink } from './screens/relier.js';
import { key } from './screens/cle.js';
import { welcome, add, transfer, importer, greet } from './screens/compte.js';
import { reglages, openOrganizer } from './screens/reglages.js';
import { lookForUpdate, updateBtn, updateText, welcomeBack } from './screens/maj.js';
import { fenetre, feed } from './screens/fenetre.js';
import { feedAlert, openAsked } from './screens/achats.js';

const $ = (id) => document.getElementById(id);
const GAME = { resume, direct, joueurs, retention, funnels, ventes, arrivees, pubs, algo, avis };
const VIEWS = { jeux, relier, welcome, key, add, transfer, import: importer, reglages };
const BARE = new Set(['splash', 'nobridge', 'welcome', 'import']);

// ---------- Affichage ----------
const splash = () =>
  h(
    'div',
    { class: 'splash' },
    logo(),
    h('h1', null, 'Mes Stats'),
    h('div', { class: 'meter' }, h('i', { style: `width:${S.splash[0]}%` })),
    h('p', { class: 'now' }, S.splash[1]),
    h('p', { class: 'ver' }, APP.version ? `version ${APP.version}` : ''),
  );
const nobridge = () =>
  h(
    'div',
    { class: 'splash' },
    h('h1', null, 'Mes Stats'),
    h('p', { class: 'now' }, 'Cette page est l’interface de l’application. Installe Mes Stats pour l’utiliser.'),
    h('a', { class: 'btn', href: `https://github.com/${REPO}/releases/latest` }, 'Télécharger'),
  );
function notices() {
  const g = S.view === 'jeu' ? G(S.id) : null,
    out = [];
  if (isDemo() && S.view !== 'reglages')
    out.push(
      h(
        'div',
        { class: 'banner slim', key: 'demo' },
        icon('eye', 19),
        h('div', null, h('b', null, 'Démonstration : jeux et chiffres inventés')),
        btn('Quitter', stopDemo, { kind: 'small' }),
      ),
    );
  if (S.update && S.view !== 'reglages')
    out.push(
      h('div', { class: 'banner slim', key: 'up' }, icon('download', 19), h('div', null, h('b', null, updateText())), updateBtn({ kind: 'small' })),
    );
  if (!APP.online && !isDemo())
    out.push(
      h(
        'div',
        { class: 'banner w', key: 'off' },
        icon('offline', 20),
        h('div', null, h('b', null, 'Pas de connexion'), h('p', null, 'Voici les derniers chiffres gardés sur cet appareil.')),
      ),
    );
  const p = me(),
    end = p && p.keyInfo && p.keyInfo.until,
    rest = end ? Math.ceil((end - Date.now()) / DAY) : 99;
  if (rest <= 7 && !isDemo() && (S.view === 'jeux' || S.view === 'jeu'))
    out.push(
      h(
        'div',
        { class: 'banner w slim', key: 'exp' },
        icon('key', 19),
        h(
          'div',
          null,
          h('b', null, rest <= 0 ? 'Ta clé API a expiré : l’appli ne reçoit plus rien' : `Ta clé API expire dans ${rest} jour${rest > 1 ? 's' : ''}`),
        ),
        btn('Changer', () => go('key'), { kind: 'small' }),
      ),
    );
  if (g && g.auth)
    out.push(
      h(
        'div',
        { class: 'banner b', key: 'auth' },
        icon('key', 20),
        h(
          'div',
          null,
          h('b', null, 'Roblox refuse la clé pour ce jeu'),
          h(
            'p',
            null,
            g.auth === 401
              ? 'Elle est mal copiée, supprimée ou expirée (Roblox désactive une clé restée 60 jours sans servir).'
              : 'Il lui manque le droit « universe.analytics:read » pour ce jeu, ou ton rôle dans le groupe ne donne pas accès à ses statistiques.',
          ),
          h(
            'div',
            { class: 'btns' },
            btn('Voir les droits de ma clé', () => go('key'), { kind: 'small', icon: 'key', size: 15 }),
            btn('Vérifier la liaison', () => go('relier'), { kind: 'ghost small' }),
          ),
        ),
      ),
    );
  if (g && !g.auth) {
    // premier chargement d'un écran : Roblox ne répond qu'à 30 questions par minute
    const p = progress(g, NEEDS[S.page] || []);
    if (p.done < p.total)
      out.push(
        h(
          'div',
          { class: 'load', key: 'load' },
          h('div', { class: 'meter' }, h('i', { style: `width:${Math.round((p.done / p.total) * 100)}%` })),
          queue.held > 0 ? 'Roblox fait patienter quelques secondes…' : `Premier chargement : ${p.done} chiffres sur ${p.total}`,
        ),
      );
  }
  return out;
}
function render(soft) {
  const v = S.view,
    bare = BARE.has(v) || (S.wizard && (v === 'key' || v === 'add'));
  document.body.classList.toggle('bare', bare);
  document.body.classList.toggle('roomy', bare && v === 'key'); // le guide de la clé a besoin de deux colonnes sur ordinateur
  if (!bare) {
    paint($('side'), side(), true);
    paint($('top'), top(refresh), true);
    paint($('dock'), dock(), true);
  }
  let body;
  try {
    body =
      v === 'splash'
        ? splash()
        : v === 'nobridge'
          ? nobridge()
          : v === 'jeu'
            ? (GAME[S.page] || resume)(G(S.id), gameOf(S.id) || { name: '' })
            : (VIEWS[v] || jeux)();
    if (v === 'jeu') {
      prune(S.page, body);
      body = [
        ...arrange(S.page, alive(body)),
        h(
          'div',
          { class: 'btns org', key: 'org' },
          btn('Organiser cet écran', () => (go('reglages'), openOrganizer(S.page)), { kind: 'ghost small', icon: 'layout', size: 15 }),
        ),
      ];
    }
  } catch (e) {
    console.error(e);
    body = h(
      'div',
      { class: 'banner b' },
      icon('alert', 20),
      h('div', null, h('b', null, 'Cet écran a un problème'), h('p', null, String((e && e.message) || e))),
    );
    window.__lastError = String((e && e.stack) || e);
  }
  const settle = soft ? keepPlace() : null;
  paint($('view'), [bare ? null : notices(), body], soft);
  if (settle) settle();
  paint($('days'), v === 'jeu' && S.page === 'resume' && cfg.period === 1 ? h('div', { class: 'daybar' }, weekStrip(G(S.id), true)) : null, true);
  followDays();
  let win = null;
  try {
    win = S.win ? fenetre() : null;
  } catch (e) {
    console.error(e);
    window.__lastError = String((e && e.stack) || e);
    S.win = null;
  }
  document.body.classList.toggle('locked', !!win);
  paint($('win'), win, true);
  if (!soft && (v === 'relier' || v === 'reglages')) setTimeout(tick); // ces deux écrans vérifient tout de suite
}
// Résumé : dès que la semaine sort par le haut de l'écran, sa version réduite prend sa place sous le bandeau.
// On change donc de jour sans remonter, et les chiffres changent sous les yeux.
function followDays() {
  const week = document.querySelector('#view .week'),
    head = $('top').offsetHeight; // 0 sur ordinateur, où il n'y a pas de bandeau
  $('days').style.top = head + 'px';
  document.body.classList.toggle('deep', !!week && week.getBoundingClientRect().bottom < head + 6);
}
// Changer de jour en étant descendu dans la page : la première carte entière à l'écran ne bouge pas, même quand celles du dessus
// changent de taille (le cadre « Prévu ce soir » n'existe que pour la journée en cours).
function keepPlace() {
  const asked = S.keep;
  S.keep = false;
  if (!asked || !document.body.classList.contains('deep')) return null;
  const at = (n) => n.getBoundingClientRect().top,
    line = $('days').getBoundingClientRect().bottom,
    n = [...document.querySelectorAll('#view .card, #view .tile')].find((x) => at(x) >= line - 4 && at(x) < innerHeight * 0.8);
  if (!n) return null;
  const y = at(n);
  return () => {
    if (n.isConnected) scrollBy({ top: at(n) - y, behavior: 'instant' });
  };
}
let follow = 0;
const onMove = () => {
  if (!follow)
    follow = requestAnimationFrame(() => {
      follow = 0;
      followDays();
    });
};
addEventListener('scroll', onMove, { passive: true });
addEventListener('resize', onMove);
// Toutes les cartes des écrans d'un jeu, dans l'ordre affiché, pour pouvoir les ranger et les cacher depuis les réglages.
// `natural` : leur ordre d'origine.
export function blocks() {
  const p = me(),
    id = S.id || (p && p.games[0] && p.games[0].universeId);
  if (!id) return [];
  return Object.keys(GAME).flatMap((page) => {
    try {
      const list = prune(page, GAME[page](G(id), gameOf(id) || { name: '' }));
      const all = page === 'pubs' ? CARDS.map(([key, name]) => list.find((x) => x.key === key) || { page, key, name }) : list,
        natural = all.map((x) => x.key);
      return sorted(all, cfg.cards[page]).map((x) => ({ ...x, natural }));
    } catch {
      return [];
    }
  });
}
onPaint(render);
onData(() => {
  if (S.view === 'jeu' || S.view === 'jeux' || S.view === 'relier') redraw();
});

// ---------- Rythme des mises à jour ----------
const clock = {}; // dernière fois que chaque tâche a tourné
const every = (name, ms, run) => {
  const now = Date.now();
  if (now - (clock[name] || 0) < ms) return;
  clock[name] = now;
  Promise.resolve().then(run).catch(suspect);
};
// Une demande n'a eu aucune réponse : simple raté, ou plus de réseau ? On vérifie avant de l'annoncer.
let doubt = false;
async function suspect(e) {
  if (!e || !e.cause || doubt || !APP.online || isDemo()) return;
  doubt = true;
  const ok = await ping();
  doubt = false;
  if (ok) return;
  APP.online = false;
  redraw();
  reconnect();
}
// Tout redemander, comme au premier lancement.
export function again() {
  for (const k in clock) if (k !== 'up') delete clock[k];
  clearQueue();
  tick();
  redraw();
}
export function refresh() {
  if (S.view !== 'jeu') return;
  for (const k in clock) if (k !== 'up') delete clock[k];
  const keys = NEEDS[S.page].length ? NEEDS[S.page] : NEEDS.resume;
  refreshNow(S.id, keys);
  if (S.page === 'pubs') loadAds(S.id, true);
  loadCards(S.id, true);
  tick();
  redraw();
}
function tick() {
  const p = me();
  if (!p || !p.key || BARE.has(S.view)) return;
  const ids = p.games.map((g) => g.universeId),
    visible = document.visibilityState === 'visible';
  every('bilan', 60e3, () => bilan(ids));
  if (!visible) {
    every('veille', 20 * MIN, () => ids.forEach((id) => need(id, ['dau', 'robH', 'ccuH'], 7)));
    return;
  }
  every('public', 20e3, () => publicInfo(ids));
  if (S.win) feed();
  if (S.view === 'jeu' && S.id) {
    const id = S.id,
      g = G(id),
      page = S.page;
    if (!g.ready) return;
    // L'écran affiché d'abord ; avec la note de potentiel, tout doit tenir dans les 26 questions de la première minute.
    if (page === 'pubs') need(id, NEEDS.pubs.slice(0, 7), 0);
    if (page === 'resume' || page === 'pubs') need(id, NOTE, 0);
    need(id, NEEDS[page] || [], page === 'pubs' ? 1 : 0);
    need(id, extras(page), 1);
    need(id, NEEDS.resume, 3);
    if (page === 'resume' || page === 'pubs') {
      need(id, ADVICE, 2);
      every('note' + id, 60e3, () => loadFunnels(id, 7, true));
    }
    if (page === 'pubs') {
      need(id, pubsExtras(), 1);
      if (split(g)) need(id, adNeeds(g), 0);
      every('ads' + id, 60e3, () => loadAds(id));
      every('pics' + id, 15e3, () => loadPics(id));
    }
    for (const k of ['ventes', 'retention', 'joueurs', 'arrivees', 'pubs']) need(id, NEEDS[k], 6);
    need(id, asks(g), page === 'ventes' ? 0 : 6); // récompenses créateur, ou de quoi les estimer
    if (page === 'resume' && cfg.period === 1) needDay(id, dayShown(g));
    every('live' + id, page === 'direct' ? cfg.pace * 1e3 : Math.max(20, cfg.pace) * 1e3, () => pollLive(id));
    every('days' + id, page === 'resume' || page === 'direct' ? 15e3 : MIN, () => pollDays(id));
    every('sales' + id, page === 'ventes' ? 15e3 : MIN, () => pollSales(id));
    every('cards' + id, 60e3, () => loadCards(id));
    if (page === 'direct' && !isLive(g)) every('servers' + id, 30e3, () => publicServers(id));
    if (!g.votesAt || page === 'avis') every('votes' + id, HOUR, () => votes(id));
    if (page === 'funnels') {
      loadFunnels(id, cfg.funnel);
      loadEvents(id);
    }
    if (page === 'algo') loadSignals(id);
  } else if (S.view === 'jeux') {
    for (const id of ids) {
      if (!G(id).ready) continue;
      need(id, NEEDS.jeux, 4);
      if (calm()) need(id, asks(G(id)), 8);
      need(id, NOTE, 7);
      every('live' + id, 60e3, () => pollLive(id));
      every('days' + id, 5 * MIN, () => pollDays(id));
      every('sales' + id, 5 * MIN, () => pollSales(id));
      every('cards' + id, 10 * MIN, () => loadCards(id));
    }
  } else if (S.view === 'relier' && S.id) {
    const id = S.id;
    if (!G(id).ready) return;
    every('live' + id, 20e3, () => pollLive(id));
    every('days' + id, MIN, () => pollDays(id));
    every('sales' + id, 15e3, () => pollSales(id));
    every('alert', 10e3, feedAlert);
  } else if (S.view === 'reglages') {
    for (const id of ids) if (G(id).ready) every('sales' + id, MIN, () => pollSales(id));
    every('alert', 10e3, feedAlert);
  }
}
// Le bilan : quelques minutes après minuit UTC, le temps que les serveurs envoient leurs derniers comptes.
async function bilan(ids) {
  const d = today() - 1,
    done = [],
    out = [];
  for (const id of ids) {
    const g = G(id),
      game = gameOf(id);
    if (!g.ready || !game) continue;
    const official = has(g, 'dau') && last(g, 'dau') >= d * DAY;
    if ((g.told || 0) < d && Date.now() % DAY > SETTLE) {
      await pollDays(id);
      need(id, ['robH', 'ccuH', 'dau'], 2);
      if (g.days[d]) {
        if (g.told && !official) done.push(game);
        g.told = d;
        keep(id);
      }
    }
    if (official && (g.toldOff || 0) < d) {
      if (g.toldOff) out.push(game);
      g.toldOff = d;
      keep(id);
    }
  }
  const tell = (list, text) => {
    if (list.length)
      toast(`${text} · ${list.length > 1 ? `${list.length} jeux` : list[0].name}`, '', {
        label: 'Voir',
        run: () => {
          openGame(list[0].universeId, 'resume');
          pickDay(d); // le bilan annoncé, pas la journée qui commence
        },
      });
  };
  tell(done, `Bilan du ${dayName(d)} calculé`);
  tell(out, `Roblox a publié ses chiffres du ${dayName(d)}`);
}

// ---------- Démarrage ----------
export function enter() {
  const p = me();
  clearQueue();
  if (!p) {
    S.wizard = false;
    return start('welcome');
  }
  if (!p.key) {
    S.wizard = true;
    return start('key');
  }
  if (!p.games.length) {
    S.wizard = true;
    return start('add');
  }
  S.wizard = false;
  Promise.all(p.games.map((g) => open(g.universeId))).then(() => {
    tick();
    redraw();
    greet(p);
  });
  icons(p.games)
    .then(() => {
      saveDb();
      redraw();
    })
    .catch(() => {});
  return start('jeux', cfg.start === 'last' && gameOf(p.lastGame) ? () => openGame(p.lastGame) : null);
}
let kept = null;
export async function startDemo() {
  const { demoNet, pastLive, PROFILE } = await import('./data/demo.js');
  kept = { active: db.active, profiles: db.profiles, alert: db.alert };
  forget();
  clearQueue();
  setDemo(demoNet);
  db.profiles = [PROFILE()];
  db.alert = { on: false, mute: {} };
  useProfile(db.profiles[0]);
  for (const x of me().games) G(x.universeId).lh = pastLive(x.universeId);
  for (const k in clock) delete clock[k];
  enter();
}
export function stopDemo() {
  forget();
  clearQueue();
  setDemo(null);
  db.profiles = kept ? kept.profiles : [];
  db.active = kept ? kept.active : null;
  if (kept) db.alert = kept.alert;
  kept = null;
  for (const k in clock) delete clock[k];
  useProfile(me());
  enter();
}
const say = (n, t) => {
  S.splash = [n, t];
  render(true);
};
async function ping() {
  try {
    const r = await Promise.race([net('GET', 'https://games.roblox.com/v1/games?universeIds=1', { tries: 1 }), wait(6000).then(() => null)]);
    if (!r) APP.why = 'réponse trop lente';
    return !!r;
  } catch {
    return false;
  }
}
// Roblox n'a pas répondu (réseau lent, téléphone qui se réveille) : on redemande jusqu'à ce qu'il réponde.
let probing = false;
async function reconnect() {
  if (probing) return;
  probing = true;
  for (let i = 1; !APP.online; i++) {
    await wait(Math.min(20e3, 2000 * i));
    if (!isDemo() && document.visibilityState === 'visible') APP.online = (await ping()) || APP.online;
  }
  probing = false;
  tick();
  redraw();
}
// Test de lancement (fabrication sur GitHub uniquement) : vérifie l'affichage, le stockage et l'accès à Roblox, puis ferme.
async function selfTest() {
  let on = false;
  try {
    on = await smoke(null);
  } catch {
    return;
  }
  if (!on) return;
  const r = {
    view: S.view,
    version: APP.version,
    platform: APP.platform,
    crypto: hasCrypto(),
    fonts: document.fonts.check('600 20px Outfit'),
    ua: navigator.userAgent,
  };
  try {
    await saveFile('test-lancement', { ok: 1 });
    r.storage = ((await loadFile('test-lancement')) || {}).ok === 1;
    await deleteFile('test-lancement');
  } catch (e) {
    r.storage = String(e);
  }
  try {
    r.roblox = (await net('GET', 'https://games.roblox.com/v1/games?universeIds=1', { tries: 1 })).status;
  } catch (e) {
    r.roblox = String(e);
  }
  try {
    await net('GET', 'https://example.com/', { tries: 1 });
    r.blocked = false;
  } catch {
    r.blocked = true;
  }
  await startDemo();
  await wait(2500);
  r.demo = S.view;
  r.pages = {};
  for (const p of Object.keys(GAME)) {
    window.__lastError = '';
    openGame(db.profiles[0].games[0].universeId, p);
    const cards = () => document.querySelectorAll('#view .card, #view .tile').length;
    await wait(1200);
    for (let i = 0; i < 14 && !window.__lastError && !cards(); i++) await wait(500); // machine lente : on laisse le temps
    r.pages[p] = window.__lastError || cards();
  }
  for (const v of ['relier', 'reglages']) {
    window.__lastError = '';
    go(v);
    await wait(1500);
    r.pages[v] = window.__lastError || document.querySelectorAll('#view .card').length;
  }
  smoke(r).catch(() => {});
}
async function boot() {
  applyLook();
  if (!hasCore()) {
    S.view = 'nobridge';
    render(false);
    return;
  }
  const t0 = Date.now();
  S.view = 'splash';
  S.splash = [18, 'Démarrage…'];
  render(false);
  await appInfo();
  say(38, 'Lecture de ton compte…');
  try {
    await loadDb();
  } catch {
    say(38, 'Compte illisible : on repart de zéro');
    await wait(900);
  }
  say(64, 'Connexion à Roblox…');
  APP.online = await ping();
  const p = me();
  if (p && p.games.length) {
    say(82, 'Tes jeux…');
    await Promise.all(p.games.map((g) => open(g.universeId)));
    if (APP.online) await Promise.race([publicInfo(p.games.map((g) => g.universeId)).catch(() => {}), wait(2500)]);
  }
  say(100, APP.online ? 'Prêt' : 'Hors connexion : derniers chiffres gardés');
  await wait(Math.max(260, 1000 - (Date.now() - t0)));
  if (APP.demo) {
    await startDemo();
    if (APP.demo !== 'jeux') openGame(me().games[0].universeId, APP.demo);
  } else {
    enter();
    welcomeBack();
    openAsked();
    selfTest();
  }
  if (!APP.online) reconnect();
  setInterval(tick, 2500);
  lookForUpdate();
  setInterval(lookForUpdate, 6 * HOUR);
}
// Les raccourcis de l'ordinateur (liste dans les Réglages).
addEventListener('keydown', (e) => {
  if (BARE.has(S.view) || e.altKey || e.shiftKey) return;
  const ctrl = e.ctrlKey || e.metaKey;
  if (e.key === 'F5' || (ctrl && e.key.toLowerCase() === 'r')) {
    e.preventDefault(); // sinon la page entière se recharge
    if (S.view === 'jeu') refresh();
    else again();
  } else if (ctrl && e.key === ',') {
    e.preventDefault();
    if (S.view !== 'reglages') go('reglages');
  } else if (ctrl && /^[1-9]$/.test(e.key) && (S.view === 'jeu' || S.view === 'relier')) {
    const p = shown()[e.key - 1];
    if (p) {
      e.preventDefault();
      openPage(p.id);
    }
  } else if (e.key === 'Escape' && !e.defaultPrevented && !S.win && !S.wizard && ['reglages', 'relier', 'key', 'add', 'transfer'].includes(S.view)) {
    if (!/^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).nodeName || '')) back();
  }
});
// Sur ordinateur, les flèches ← et → changent de jour dans le Résumé.
addEventListener('keydown', (e) => {
  if (S.view !== 'jeu' || S.page !== 'resume' || cfg.period !== 1 || e.ctrlKey || e.metaKey || e.altKey) return;
  if (/^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).nodeName || '')) return;
  const n = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
  if (!n) return;
  pickDay(dayShown(G(S.id)) + n);
  tick();
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  delete clock.alert; // l'autorisation vient peut-être d'être donnée dans les réglages du téléphone
  tick();
  openAsked();
});
addEventListener('focus', () => {
  if (S.view !== 'splash') openAsked();
});
addEventListener('online', () => {
  APP.online = true;
  if (!S.update) lookForUpdate();
  tick();
  redraw();
});
addEventListener('offline', () => {
  APP.online = false;
  redraw();
  reconnect();
});
setInterval(() => {
  if (document.visibilityState === 'visible' && !BARE.has(S.view)) redraw();
}, 20e3); // « il y a 2 min » reste juste
export { testLink };
boot();
