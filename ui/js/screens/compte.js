// Compte : bienvenue, ajout de jeux, transfert vers un autre appareil. La clé API a son propre écran (cle.js).
import { h } from '../core/dom.js';
import { icon } from '../ui/icons.js';
import { card, btn, copyBtn, sureBtn, tag, toast, toggle, empty } from '../ui/parts.js';
import { S, redraw, go, back, start } from '../core/nav.js';
import { APP } from '../core/bridge.js';
import { db, me, addProfile, saveDb, exportCode, importCode, hasCrypto, removeGame } from '../core/store.js';
import { forget, findGames, discover, whoIs, testKey, need, NEEDS, publicInfo } from '../data/roblox.js';
import { int, short, dayName, dayOf, DAY } from '../core/format.js';
import { gameIcon } from './jeux.js';
import { enter, startDemo } from '../main.js';

export const say = (text, kind) => {
  S.form.msg = { text, kind };
  redraw();
};
export const message = () =>
  h('div', { class: 'msg ' + ((S.form.msg && S.form.msg.kind) || ''), role: 'status' }, (S.form.msg && S.form.msg.text) || '');
export const trail = (n) =>
  h(
    'div',
    { class: 'trail' },
    ['Ton nom', 'Ta clé', 'Tes jeux'].map((t, i) => h('span', { class: i === n ? 'now' : '' }, h('b', null, i < n ? icon('check', 12) : i + 1), t)),
  );
export const backRow = (label = 'Retour') =>
  h('div', { class: 'btns', style: 'margin-top:16px', key: 'back' }, btn(label, back, { kind: 'ghost', icon: 'back' }));

// ---------- Bienvenue ----------
export function welcome() {
  const first = !db.profiles.length,
    next = () => {
      const v = (S.form.name || '').trim();
      if (!v) return say('Écris un nom pour continuer.', 'err');
      addProfile(v.slice(0, 30));
      S.wizard = true;
      return start('key');
    };
  return [
    h(
      'div',
      { class: 'welcome' },
      h('div', { class: 'logo rise' }, h('i'), h('i'), h('i')),
      h('h1', { class: 'rise' }, first ? 'Bienvenue dans Mes Stats' : 'Nouveau compte'),
      h('p', { class: 'lead rise' }, 'Les statistiques de tes jeux Roblox, en direct et jour par jour, sur ton PC et ton téléphone.'),
      h('div', { class: 'rise' }, trail(0)),
      h(
        'div',
        { class: 'field rise' },
        h('input', {
          type: 'text',
          maxlength: 30,
          placeholder: 'Ton nom ou ton pseudo',
          'aria-label': 'Ton nom',
          autocomplete: 'off',
          value: S.form.name || '',
          oninput: (e) => {
            S.form.name = e.target.value;
          },
          onkeydown: (e) => {
            if (e.key === 'Enter') next();
          },
        }),
        btn('Continuer', next),
      ),
      message(),
      h(
        'div',
        { class: 'btns rise', style: 'justify-content:center' },
        btn('Voir une démonstration', startDemo, { kind: 'ghost', icon: 'eye' }),
        btn('J’ai déjà un compte ailleurs', () => go('import'), { kind: 'ghost', icon: 'phone' }),
      ),
      first ? null : btn('Retour', back, { kind: 'ghost small' }),
      h(
        'p',
        { class: 'ver' },
        `version ${APP.version || '?'} · ${APP.platform || '?'} · ${APP.online ? 'Roblox joignable' : `Roblox injoignable${APP.why ? ` (${APP.why})` : ''}, nouvel essai…`}`,
      ),
    ),
  ];
}

// ---------- Mes jeux ----------
// La clé suffit : Roblox dit à qui elle est, l'appli en déduit les jeux qu'elle peut lire.
const mine = { key: '', at: 0, busy: false, err: '', games: [], closed: 0 };
export async function seek(p) {
  if (mine.busy || !p || !p.key) return;
  Object.assign(mine, { key: p.key, busy: true, err: '', games: mine.key === p.key ? mine.games : [] });
  redraw();
  try {
    const r = await discover(p.key);
    if (r.user) p.rbx = r.user;
    p.keyInfo = r.info;
    // Première installation : tout est coché d'avance.
    if (S.wizard && !p.games.length) for (const g of r.games.slice(0, 12)) follow(p, g);
    Object.assign(mine, { games: r.games, closed: r.closed });
    saveDb();
  } catch (e) {
    mine.err =
      e.status === 401 || e.status === 403
        ? 'Roblox refuse cette clé : elle est mal copiée, supprimée ou expirée.'
        : e.status
          ? 'Roblox n’a pas donné la liste. Réessaie, ou colle un lien plus bas.'
          : String(e.message || e);
  }
  mine.busy = false;
  mine.at = Date.now();
  redraw();
}
// Au démarrage, une fois par jour : à qui est la clé, et jusqu'à quand elle marche.
export async function greet(p) {
  if (!p || !p.key || (p.rbx && p.keyInfo && p.keyInfo.scopes && Date.now() - (p.keyInfo.at || 0) < DAY)) return;
  try {
    const r = await whoIs(p.key);
    if (r.user) p.rbx = r.user;
    p.keyInfo = r.info;
    saveDb();
    redraw();
  } catch {
    /* sans gravité : nouvel essai au prochain démarrage */
  }
}
const follows = (p, id) => p.games.some((x) => x.universeId === id);
function follow(p, g) {
  if (follows(p, g.universeId)) return;
  p.games.push({ universeId: g.universeId, name: g.name, placeId: g.placeId, icon: g.icon, cover: g.cover });
  saveDb();
  publicInfo([g.universeId]).catch(() => {});
  if (p.key) need(g.universeId, NEEDS.jeux, 3);
}
function drop(p, id) {
  removeGame(p, id);
  forget(id);
}
// Le compte Roblox reconnu grâce à la clé.
export const whoCard = (p) =>
  p.rbx
    ? h(
        'div',
        { class: 'who' },
        p.rbx.avatar
          ? h('img', { src: p.rbx.avatar, alt: '', width: 40, height: 40 })
          : h('span', { class: 'gi', style: 'width:40px;height:40px' }, p.rbx.name.charAt(0).toUpperCase()),
        h('div', null, h('b', null, p.rbx.name), h('small', null, 'Compte Roblox reconnu grâce à ta clé')),
        icon('check', 18),
      )
    : null;
const verdict = (t) =>
  !t
    ? null
    : t.busy
      ? h('small', null, 'Vérification…')
      : t.ok
        ? h('small', { class: 'g' }, 'La clé lit bien les chiffres de ce jeu')
        : h(
            'small',
            { class: 'b' },
            t.status === 401
              ? 'Roblox refuse la clé : elle est mal copiée, supprimée ou expirée'
              : t.status === 403
                ? 'La clé n’a pas accès à ce jeu : il faut le droit « universe.analytics:read » et un rôle dans le groupe'
                : t.status === -1
                  ? 'Ajoute d’abord ta clé API'
                  : t.status
                    ? `Réponse inattendue : ${t.message}`
                    : t.message,
          );
export function add() {
  const p = me(),
    f = S.form;
  f.tests = f.tests || {};
  if (p.key && mine.key !== p.key && !mine.busy) setTimeout(() => seek(me()), 0);
  const search = async () => {
    const text = (f.link || '').trim();
    if (!text) return;
    f.busy = true;
    say('Recherche…');
    try {
      f.found = await findGames(text);
      f.link = '';
      f.busy = false;
      say(f.found.length > 1 ? `${f.found.length} jeux trouvés` : 'Jeu trouvé', 'ok');
    } catch (e) {
      f.busy = false;
      say(String(e.message || e), 'err');
    }
  };
  const take = async (g) => {
    follow(p, g);
    f.tests[g.universeId] = { busy: true };
    redraw();
    f.tests[g.universeId] = p.key ? await testKey(p.key, g.universeId) : { ok: false, status: -1 };
    redraw();
  };
  const seen = new Set(mine.games.map((g) => g.universeId)),
    others = p.games.filter((g) => !seen.has(g.universeId)),
    left = mine.games.filter((g) => !follows(p, g.universeId)),
    line = (g, sub, control) => h('div', { class: 'gline', key: g.universeId }, gameIcon(g, 42), h('div', null, g.name, sub), control);
  return [
    S.wizard ? h('div', { class: 'rise', style: 'display:grid;justify-items:center;margin-bottom:20px' }, trail(2)) : null,
    h(
      'div',
      { class: 'ph' },
      h(
        'div',
        null,
        h('h1', null, S.wizard ? 'Tes jeux' : 'Gérer mes jeux'),
        h('p', null, 'L’appli trouve toute seule les jeux que ta clé peut lire : les tiens, et ceux des groupes où tu as un rôle.'),
      ),
      whoCard(p),
    ),
    card(
      {
        key: 'mine',
        icon: 'jeux',
        title: 'Choisis les jeux à suivre',
        sub: mine.busy
          ? 'Recherche chez Roblox…'
          : mine.games.length
            ? `${mine.games.length} jeu${mine.games.length > 1 ? 'x' : ''} trouvé${mine.games.length > 1 ? 's' : ''} avec ta clé`
            : '',
        right: p.key
          ? h(
              'button',
              {
                class: 'ib' + (mine.busy ? ' spin' : ''),
                type: 'button',
                'aria-label': 'Chercher de nouveau',
                disabled: mine.busy,
                onclick: () => seek(p),
              },
              icon('refresh', 18),
            )
          : null,
      },
      !p.key
        ? empty(
            'key',
            'Il manque ta clé API',
            'C’est elle qui dit à l’appli quels jeux sont les tiens.',
            btn('Ajouter ma clé', () => go('key'), { icon: 'key' }),
          )
        : null,
      mine.busy && !mine.games.length
        ? [1, 2, 3].map((i) =>
            h(
              'div',
              { class: 'gline', key: 'w' + i },
              h('div', { class: 'skel', style: 'width:42px;height:42px;border-radius:12px;flex:none' }),
              h('div', { class: 'skel', style: 'height:18px' }),
            ),
          )
        : null,
      mine.err ? h('p', { class: 'msg err' }, mine.err) : null,
      mine.games.map((g) =>
        line(
          g,
          h('small', null, [g.from, `${int(g.playing || 0)} en jeu`, `${short(g.visits || 0)} visites`].filter(Boolean).join(' · ')),
          toggle(
            follows(p, g.universeId),
            (on) => {
              if (on) follow(p, g);
              else drop(p, g.universeId);
              redraw();
            },
            `Suivre ${g.name}`,
          ),
        ),
      ),
      others.map((g) =>
        line(
          g,
          verdict(f.tests[g.universeId]) || h('small', null, 'Ajouté avec un lien'),
          sureBtn('Retirer', () => (drop(p, g.universeId), redraw()), { kind: 'ghost small' }),
        ),
      ),
      p.key && !mine.busy && mine.at && !mine.games.length && !mine.err
        ? h('p', { class: 'note' }, 'Aucun jeu public trouvé pour cette clé. Colle un lien ci-dessous.')
        : null,
      left.length > 1
        ? h(
            'div',
            { class: 'btns', style: 'margin-top:14px' },
            btn(
              `Tout suivre (${left.length})`,
              () => {
                for (const g of left) follow(p, g);
                redraw();
              },
              { kind: 'ghost small', icon: 'plus' },
            ),
          )
        : null,
    ),
    card(
      { key: 'a', icon: 'link', title: 'Un jeu n’est pas dans la liste ?', sub: 'Colle le lien du jeu, de son tableau de bord ou de son groupe' },
      h(
        'div',
        { class: 'field stack' },
        h('input', {
          type: 'text',
          placeholder: 'roblox.com/games/… ou un numéro',
          'aria-label': 'Lien du jeu',
          autocomplete: 'off',
          autocapitalize: 'off',
          spellcheck: 'false',
          value: f.link || '',
          oninput: (e) => {
            f.link = e.target.value;
          },
          onkeydown: (e) => {
            if (e.key === 'Enter') search();
          },
        }),
        btn('Chercher', search, { icon: 'search', disabled: f.busy }),
      ),
      message(),
      (f.found || []).map((g) =>
        line(
          g,
          null,
          follows(p, g.universeId) ? tag('ajouté', 'g', 'check') : btn('Ajouter', () => take(g), { kind: 'small', icon: 'plus', size: 15 }),
        ),
      ),
    ),
    h(
      'div',
      { class: 'btns', style: 'margin-top:16px', key: 'end' },
      S.wizard
        ? [
            p.games.length
              ? btn(
                  `Terminer avec ${p.games.length} jeu${p.games.length > 1 ? 'x' : ''}`,
                  () => {
                    S.wizard = false;
                    enter();
                  },
                  { icon: 'check' },
                )
              : null,
            btn('Revoir la clé', () => go('key'), { kind: 'ghost' }),
          ]
        : btn('Retour', back, { kind: 'ghost', icon: 'back' }),
    ),
  ];
}
// « expire dans 12 jours », pour les réglages.
export const keyLife = (p) => {
  const k = p.keyInfo;
  if (!k || !k.until) return '';
  const d = Math.floor((k.until - Date.now()) / DAY);
  return d < 0 ? 'expirée' : d < 45 ? `expire dans ${d} jour${d > 1 ? 's' : ''}` : `expire le ${dayName(dayOf(k.until))}`;
};

// ---------- Transférer un compte ----------
const noCrypto = (title) => [
  h('h1', null, title),
  h('p', { class: 'note', style: 'margin:12px 0' }, 'Le chiffrement n’est pas disponible sur cet appareil : ce n’est pas possible ici.'),
  backRow(),
];
export function transfer() {
  const p = me(),
    f = S.form;
  if (!hasCrypto()) return noCrypto('Transférer ce compte');
  const make = async () => {
    if ((f.pin || '').length < 4) return say('Choisis un code secret d’au moins 4 caractères.', 'err');
    try {
      f.code = await exportCode(p, f.pin);
      return say('Code créé', 'ok');
    } catch {
      return say('Le code n’a pas pu être créé.', 'err');
    }
  };
  return [
    h(
      'div',
      { class: 'ph' },
      h(
        'div',
        null,
        h('h1', null, 'Transférer ce compte'),
        h(
          'p',
          null,
          'Ton nom, ta clé, tes jeux et tes réglages, sur un autre appareil. Le code est chiffré : sans le code secret, il ne sert à rien.',
        ),
      ),
    ),
    card(
      { key: '1', icon: 'key', title: 'Choisis un code secret', sub: 'Tu le retaperas sur l’autre appareil. Ne l’envoie pas avec le code.' },
      h(
        'div',
        { class: 'field stack' },
        h('input', {
          type: 'password',
          placeholder: '4 caractères ou plus',
          'aria-label': 'Code secret',
          autocomplete: 'off',
          oninput: (e) => {
            f.pin = e.target.value;
          },
          onkeydown: (e) => {
            if (e.key === 'Enter') make();
          },
        }),
        btn('Créer le code', make),
      ),
      message(),
    ),
    f.code
      ? card(
          {
            key: '2',
            icon: 'phone',
            title: 'Copie ce code sur l’autre appareil',
            sub: 'Dans Mes Stats : « J’ai déjà un compte ailleurs », ou Réglages → « Importer avec un code »',
          },
          h('textarea', { readonly: true, rows: 5, 'aria-label': 'Code de transfert', value: f.code }),
          h(
            'div',
            { class: 'btns', style: 'margin-top:12px' },
            copyBtn('Copier le code', () => f.code),
          ),
        )
      : null,
    backRow(),
  ];
}
export function importer() {
  const f = S.form;
  if (!hasCrypto()) return noCrypto('Importer un compte');
  const run = async () => {
    say('Vérification…');
    try {
      await importCode(f.code || '', f.pin || '');
      S.wizard = false;
      toast('Compte importé');
      enter();
    } catch (e) {
      say(String(e.message || e), 'err');
    }
  };
  return [
    h(
      'div',
      { class: 'ph' },
      h(
        'div',
        null,
        h('h1', null, 'Importer un compte'),
        h('p', null, 'Sur l’appareil où ton compte existe déjà : Réglages → « Transférer ce compte ». Colle ici le code obtenu.'),
      ),
    ),
    card(
      { key: '1' },
      h('textarea', {
        rows: 5,
        placeholder: 'Le code commence par MS1.',
        'aria-label': 'Code de transfert',
        value: f.code || '',
        oninput: (e) => {
          f.code = e.target.value;
        },
      }),
      h(
        'div',
        { class: 'field stack' },
        h('input', {
          type: 'password',
          placeholder: 'Code secret',
          'aria-label': 'Code secret',
          autocomplete: 'off',
          oninput: (e) => {
            f.pin = e.target.value;
          },
          onkeydown: (e) => {
            if (e.key === 'Enter') run();
          },
        }),
        btn('Importer', run),
      ),
      message(),
    ),
    backRow(),
  ];
}
