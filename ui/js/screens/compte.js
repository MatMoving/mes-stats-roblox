// Compte : bienvenue, clé API (avec le guide illustré), ajout de jeux, transfert vers un autre appareil.
import { h } from '../core/dom.js';
import { icon } from '../ui/icons.js';
import { card, btn, copyBtn, sureBtn, tag, toast } from '../ui/parts.js';
import { S, redraw, go, back, start } from '../core/nav.js';
import { APP, KEYS_URL, openLink } from '../core/bridge.js';
import { db, me, addProfile, removeProfile, saveDb, exportCode, importCode, hasCrypto, dropGameFile } from '../core/store.js';
import { G, forget, findGames, testKey, need, NEEDS, publicInfo } from '../data/roblox.js';
import { gameIcon } from './jeux.js';
import { enter, startDemo } from '../main.js';

const say = (text, kind) => {
  S.form.msg = { text, kind };
  redraw();
};
const message = () => h('div', { class: 'msg ' + ((S.form.msg && S.form.msg.kind) || ''), role: 'status' }, (S.form.msg && S.form.msg.text) || '');
const trail = (n) =>
  h(
    'div',
    { class: 'trail' },
    ['Ton nom', 'Ta clé', 'Tes jeux'].map((t, i) => h('span', { class: i === n ? 'now' : '' }, h('b', null, i < n ? icon('check', 12) : i + 1), t)),
  );
const backRow = (label = 'Retour') =>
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

// ---------- Clé API ----------
// Schémas simplifiés de la page de Roblox (ce ne sont pas des captures d'écran).
const shot = (...rows) =>
  h(
    'div',
    { class: 'shot', 'aria-hidden': 'true' },
    h('div', { class: 'shotbar' }, h('i'), h('i'), h('i'), h('span', null, 'create.roblox.com')),
    h('div', { class: 'shotbody' }, rows),
  );
const sTitle = (n, t) => h('div', { class: 'stitle' }, n ? h('b', null, n) : null, t),
  sRow = (a, b) => h('div', { class: 'srow' + (a ? '' : ' center') }, a ? h('span', null, a) : null, b),
  sBtn = (t, hl, dim) => h('span', { class: 'sbtn' + (hl ? ' hl' : '') + (dim ? ' dim' : '') }, t),
  sField = (t, hl) => h('span', { class: 'sfield' + (hl ? ' hl' : '') }, t);
const guide = () => {
  const step = (n, title, text, drawing) =>
    card(
      {
        key: 'g' + n,
        title: h('span', { style: 'display:flex;gap:10px;align-items:center' }, h('i', { class: 'stepn', style: 'font-style:normal' }, n), title),
      },
      h('p', { class: 'note' }, text),
      drawing,
    );
  return [
    step(
      1,
      'Ouvre la page des clés API',
      ['Choisis ', h('b', null, 'Créer une clé API utilisateur'), ' : elle lit aussi les jeux de ton groupe.'],
      shot(sTitle('', 'Clés API'), sRow('', [sBtn('Créer une clé API utilisateur', true), sBtn('Créer une clé API de groupe', false, true)])),
    ),
    step(
      2,
      'Donne-lui un nom',
      'N’importe lequel, par exemple « Mes Stats ».',
      shot(sTitle('1', 'Informations générales'), sRow('Nom', sField('Mes Stats', true))),
    ),
    step(
      3,
      'Autorise les statistiques',
      ['Dans « Sélectionner le système API », choisis ', h('code', null, 'universe-analytics'), ' puis l’opération ', h('code', null, 'read'), '.'],
      shot(sTitle('2', 'Autorisations d’accès'), sRow('Système API', sField('universe-analytics', true)), sRow('Opération', sField('read  ✓', true))),
    ),
    step(
      4,
      'Autorise le direct',
      [
        'Ajoute un deuxième système : ',
        h('code', null, 'memory-stores'),
        ', avec l’opération de lecture ',
        h('code', null, 'read'),
        ' des « sorted maps ». C’est ce qui donne les joueurs en direct et le calcul de la journée.',
      ],
      shot(
        sTitle('2', 'Autorisations d’accès'),
        sRow('Système API', sField('memory-stores', true)),
        sRow('Opération', sField('sorted map : read  ✓', true)),
      ),
    ),
    step(
      5,
      'Crée la clé et copie-la',
      'N’active pas « Restreindre les adresses IP » : ton téléphone en change souvent. Clique sur « Créer » : Roblox affiche la clé une seule fois, copie-la tout de suite.',
      shot(sRow('', sBtn('Créer', true)), sRow('Ta clé', sField('••••••••••••••••••', true))),
    ),
  ];
};
export function key() {
  const p = me(),
    f = S.form,
    save = () => {
      const k = (f.key || '').trim();
      if (k.length < 20) return say('Cette clé est trop courte : colle la clé entière.', 'err');
      p.key = k;
      saveDb();
      for (const g of p.games) {
        G(g.universeId).auth = 0;
        G(g.universeId).live = null;
      }
      toast('Clé enregistrée');
      return S.wizard || !p.games.length ? go('add') : back();
    };
  return [
    S.wizard ? h('div', { class: 'rise', style: 'display:grid;justify-items:center;margin-bottom:20px' }, trail(1)) : null,
    h(
      'div',
      { class: 'ph' },
      h(
        'div',
        null,
        h('h1', null, p.key ? 'Changer la clé API' : 'Ta clé API Roblox'),
        h('p', null, 'Une clé que tu crées toi-même, en lecture seule. Elle reste sur cet appareil et n’est envoyée qu’à Roblox.'),
      ),
    ),
    card(
      { key: 'k', icon: 'key', title: 'Colle ta clé ici' },
      h(
        'div',
        { class: 'field stack' },
        h('input', {
          type: f.see ? 'text' : 'password',
          placeholder: 'Ta clé API',
          'aria-label': 'Clé API Roblox',
          autocomplete: 'off',
          autocapitalize: 'off',
          spellcheck: 'false',
          value: f.key || '',
          oninput: (e) => {
            f.key = e.target.value;
          },
          onkeydown: (e) => {
            if (e.key === 'Enter') save();
          },
        }),
        btn(
          f.see ? 'Masquer' : 'Afficher',
          () => {
            f.see = !f.see;
            redraw();
          },
          { kind: 'ghost', icon: f.see ? 'hide' : 'eye' },
        ),
      ),
      h(
        'div',
        { class: 'btns' },
        btn('Enregistrer la clé', save),
        btn('Ouvrir la page des clés', () => openLink(KEYS_URL), { kind: 'ghost', icon: 'out' }),
      ),
      message(),
    ),
    h('div', { class: 'st', key: 'st' }, 'Pas encore de clé ? Cinq étapes, deux minutes'),
    h('div', { class: 'cols', key: 'g' }, guide()),
    h(
      'p',
      { class: 'note', style: 'margin-top:14px' },
      'Schémas simplifiés : la vraie page de Roblox a les mêmes boutons, avec plus de détails autour.',
    ),
    S.wizard
      ? db.profiles.length > 1
        ? h(
            'div',
            { class: 'btns', style: 'margin-top:14px' },
            sureBtn('Annuler ce nouveau compte', () => {
              removeProfile(p.id);
              S.wizard = false;
              enter();
            }),
          )
        : null
      : backRow(),
  ];
}

// ---------- Ajouter ou retirer un jeu ----------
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
                ? 'La clé n’a pas accès à ce jeu : vérifie « universe-analytics » en « read » et tes droits sur le jeu'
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
    if (!p.games.some((x) => x.universeId === g.universeId)) {
      p.games.push(g);
      saveDb();
    }
    f.tests[g.universeId] = { busy: true };
    redraw();
    f.tests[g.universeId] = p.key ? await testKey(p.key, g.universeId) : { ok: false, status: -1 };
    publicInfo([g.universeId]).catch(() => {});
    if (f.tests[g.universeId].ok) need(g.universeId, NEEDS.jeux, 3);
    redraw();
  };
  const drop = (g) => {
    p.games = p.games.filter((x) => x.universeId !== g.universeId);
    forget(g.universeId);
    saveDb();
    dropGameFile(g.universeId);
    redraw();
  };
  return [
    S.wizard ? h('div', { class: 'rise', style: 'display:grid;justify-items:center;margin-bottom:20px' }, trail(2)) : null,
    h(
      'div',
      { class: 'ph' },
      h(
        'div',
        null,
        h('h1', null, S.wizard ? 'Ajoute ton premier jeu' : 'Gérer mes jeux'),
        h('p', null, 'Colle le lien du jeu, de son tableau de bord sur le Creator Hub, ou de ton groupe pour choisir parmi ses jeux.'),
      ),
    ),
    card(
      { key: 'a', icon: 'search', title: 'Ajouter un jeu' },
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
        h(
          'div',
          { class: 'gline', key: g.universeId },
          gameIcon(g, 42),
          h('div', null, g.name),
          p.games.some((x) => x.universeId === g.universeId)
            ? tag('ajouté', 'g', 'check')
            : btn('Ajouter', () => take(g), { kind: 'small', icon: 'plus', size: 15 }),
        ),
      ),
    ),
    p.games.length
      ? card(
          { key: 'm', icon: 'jeux', title: 'Jeux suivis', sub: `${p.games.length} jeu${p.games.length > 1 ? 'x' : ''}` },
          p.games.map((g) =>
            h(
              'div',
              { class: 'gline', key: g.universeId },
              gameIcon(g, 42),
              h('div', null, g.name, verdict(f.tests[g.universeId])),
              sureBtn('Retirer', () => drop(g), { kind: 'ghost small' }),
            ),
          ),
        )
      : null,
    h(
      'div',
      { class: 'btns', style: 'margin-top:16px', key: 'end' },
      S.wizard
        ? [
            p.games.length
              ? btn(
                  'Terminer',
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
