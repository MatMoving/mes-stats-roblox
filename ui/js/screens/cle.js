// La clé API : la créer en un geste, la coller, et voir droit par droit ce qu'elle permet.
import { h } from '../core/dom.js';
import { icon } from '../ui/icons.js';
import { card, btn, tag, toast, sureBtn } from '../ui/parts.js';
import { S, redraw, go, back } from '../core/nav.js';
import { KEYS_URL, openLink } from '../core/bridge.js';
import { db, me, removeProfile, saveDb } from '../core/store.js';
import { G, whoIs, changed } from '../data/roblox.js';
import { RIGHTS, NEW_KEY_URL, rightsOf, missing, spare } from '../data/droits.js';
import { say, message, trail, backRow, seek } from './compte.js';
import { enter } from '../main.js';

const chip = (t, hl) => h('span', { class: 'chipr' + (hl ? ' hl' : '') }, t);
// Le dessin de la page de Roblox (ce n'est pas une capture d'écran) : les mêmes trois parties, dans le même ordre.
const drawing = () => {
  const title = (n, t) => h('div', { class: 'stitle' }, h('b', null, n), t),
    line = (a, b) => h('div', { class: 'srow' }, h('span', null, a), b);
  return h(
    'div',
    { class: 'shot', 'aria-hidden': 'true' },
    h('div', { class: 'shotbar' }, h('i'), h('i'), h('i'), h('span', null, 'create.roblox.com')),
    h(
      'div',
      { class: 'shotbody' },
      h('div', { class: 'srow' }, h('b', null, 'Nouvelle clé API'), h('span', { class: 'sbtn hl' }, 'Créer')),
      title('1', 'Informations générales'),
      line('Nom', h('span', { class: 'sfield hl' }, 'Mes Stats')),
      title('2', 'Autorisations d’accès'),
      RIGHTS.map((r) => line(r.system, chip(r.scope))),
      title('3', 'Sécurité'),
      line('Adresses IP, expiration', h('span', { class: 'dim' }, 'rien à changer')),
    ),
  );
};
const steps = (...list) =>
  h(
    'ol',
    { class: 'path3 one' },
    list.map(([t, ...d], i) => h('li', null, h('i', null, String(i + 1)), h('div', null, h('b', null, t), h('p', null, ...d)))),
  );
// Chaque droit, avec son nom exact, et s'il est là ou non.
export function rightsList(p) {
  return h(
    'div',
    { class: 'rights' },
    rightsOf(p).map((r) =>
      h(
        'div',
        { class: r.ok === true ? 'y' : r.ok === false ? 'n' : 'p', key: r.id },
        icon(r.ok === true ? 'check' : r.ok === false ? 'x' : 'wait', 18),
        h(
          'div',
          null,
          h('b', null, r.name, r.ok === false ? [' ', tag('manque', 'b')] : null),
          chip(r.scope),
          h('small', null, r.ok === false ? r.without : r.gives),
          r.part
            ? h(
                'small',
                { class: 'b' },
                `Ta clé est limitée à ${r.part.length} jeu${r.part.length > 1 ? 'x' : ''} : les autres ne s’afficheront pas.`,
              )
            : null,
        ),
      ),
    ),
  );
}
// Comment ajouter un droit à une clé qui existe déjà.
const addTo = (list) =>
  h(
    'div',
    { class: 'todo' },
    list.map((r) =>
      h(
        'div',
        { key: r.id },
        h('span', null, 'Système'),
        h('b', null, r.system),
        h('span', null, 'Droit'),
        chip(r.scope),
        r.not ? h('p', null, r.not) : null,
      ),
    ),
  );
function checkCard(p) {
  const lack = missing(p),
    known = !!(p.keyInfo && p.keyInfo.scopes),
    more = spare(p);
  return card(
    {
      key: 'droits',
      icon: 'shield',
      title: 'Les droits de ta clé',
      sub: !known ? 'Vérification chez Roblox…' : lack.length ? `Il en manque ${lack.length} sur ${RIGHTS.length}` : 'Tout est là',
      right: h(
        'button',
        {
          class: 'ib' + (S.form.look ? ' spin' : ''),
          type: 'button',
          'aria-label': 'Vérifier de nouveau',
          disabled: S.form.look,
          onclick: () => look(p),
        },
        icon('refresh', 18),
      ),
    },
    rightsList(p),
    lack.length
      ? [
          h('h4', { style: 'margin:18px 0 4px' }, lack.length > 1 ? 'Ajouter ces droits à ta clé' : 'Ajouter ce droit à ta clé'),
          h(
            'p',
            { class: 'note' },
            'Ouvre ta clé pour la modifier. Dans « Sélectionner le système API », ajoute la ligne ci-dessous, puis enregistre. La clé reste la même : rien à recoller ici.',
          ),
          addTo(lack),
          h(
            'div',
            { class: 'btns' },
            btn('Ouvrir mes clés', () => openLink(KEYS_URL), { icon: 'out' }),
            btn('C’est fait, vérifier', () => look(p), { kind: 'ghost', icon: 'refresh', disabled: S.form.look }),
          ),
        ]
      : null,
    more.length
      ? h(
          'p',
          { class: 'note', style: 'margin-top:14px' },
          h('b', null, `Ta clé peut aussi modifier ou effacer (${more.length} droit${more.length > 1 ? 's' : ''} de trop). `),
          'L’appli ne s’en sert pas. Le plus sûr : une clé réservée à l’appli, avec seulement les trois droits de lecture.',
        )
      : null,
  );
}
async function look(p) {
  S.form.look = true;
  redraw();
  try {
    const r = await whoIs(p.key);
    p.keyInfo = r.info;
    if (r.user) p.rbx = r.user;
    // Un droit vient peut-être d'être ajouté : on relit tout de suite ce qui était refusé.
    for (const x of p.games) {
      const g = G(x.universeId);
      if (g.auth) g.auth = 0;
      if (g.live && g.live.state === 'droit') g.live = null;
      if (g.ads && g.ads.status !== 200) g.ads.try = 0;
      changed(x.universeId);
    }
    saveDb();
    toast(missing(p).length ? 'Il manque encore un droit' : 'Les trois droits sont là', missing(p).length ? 'bad' : '');
  } catch (e) {
    toast(e.status ? 'Roblox ne reconnaît plus cette clé' : 'Roblox ne répond pas, réessaie', 'bad');
  }
  S.form.look = false;
  redraw();
}
export function key() {
  const p = me(),
    f = S.form;
  const keep = (k, r) => {
    p.key = k;
    p.keyAt = Date.now();
    p.rbx = (r && r.user) || null;
    p.keyInfo = r ? r.info : null;
    saveDb();
    for (const x of p.games) {
      const g = G(x.universeId);
      g.auth = 0;
      g.live = null;
      if (g.ads) g.ads.try = g.ads.status = 0;
    }
    f.key = '';
    f.force = false;
    seek(p);
  };
  const next = () => (S.wizard || !p.games.length ? go('add') : back());
  const save = async (force) => {
    const k = (f.key || '').trim();
    if (f.busy) return;
    if (k.length < 20) return say('Cette clé est trop courte : colle la clé entière.', 'err');
    if (force === true) {
      keep(k, null);
      return next();
    }
    f.busy = true;
    say('Vérification chez Roblox…');
    let r = null,
      why = null;
    try {
      r = await whoIs(k);
    } catch (e) {
      why = e;
    }
    f.busy = false;
    if (!r) {
      f.force = !!why.status && why.status !== 401;
      return say(
        !why.status
          ? `${why.message}. Vérifie ta connexion, puis réessaie.`
          : 'Roblox ne reconnaît pas cette clé. Copie-la en entier, ou crée-en une autre : Roblox ne la montre qu’une fois.',
        'err',
      );
    }
    if (!r.info.enabled) return say('Cette clé est désactivée ou expirée. Crée-en une nouvelle.', 'err');
    keep(k, r);
    f.msg = null;
    const lack = missing(p);
    if (!lack.length) {
      toast('Clé vérifiée : les trois droits sont là');
      return next();
    }
    f.fresh = true; // on reste ici : il manque quelque chose, et on dit quoi
    scrollTo({ top: 0, behavior: 'smooth' });
    return redraw();
  };
  const has = !!p.key,
    lack = missing(p);
  const create = (kind) => [
    h(
      'div',
      { class: 'btns' },
      btn('Créer ma clé sur Roblox', () => openLink(NEW_KEY_URL), { icon: 'out', kind }),
    ),
    h(
      'p',
      { class: 'note', style: 'margin:12px 0 16px' },
      'Déjà connecté à Roblox dans ton navigateur ? Tu arrives directement dessus. Sinon, connecte-toi, puis reviens toucher ce bouton une deuxième fois.',
    ),
  ];
  const make = card(
    { key: 'make', icon: 'key', title: '1. Crée ta clé sur Roblox', sub: 'La page s’ouvre avec les trois droits déjà choisis' },
    create(''),
    steps(
      ['Donne-lui un nom', 'N’importe lequel, par exemple « Mes Stats ».'],
      ['Vérifie les trois droits', 'Ils finissent tous par « read » : la clé peut lire, jamais modifier ni dépenser.'],
      ['Touche « Créer », puis copie la clé', 'Roblox ne la montre qu’une seule fois.'],
    ),
    drawing(),
  );
  const paste = card(
    {
      key: 'k',
      icon: 'copy',
      title: has ? 'Changer de clé' : '2. Colle-la ici',
      sub: has ? `La clé actuelle se termine par ${p.key.slice(-4)}` : 'L’appli vérifie tout de suite chaque droit',
    },
    has
      ? [
          h('p', { class: 'note', style: 'margin-bottom:12px' }, 'Crée-en une nouvelle, avec les trois droits déjà choisis, puis colle-la ici.'),
          create('ghost'),
        ]
      : null,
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
      btn(f.busy ? 'Vérification…' : 'Enregistrer la clé', () => save(), { disabled: f.busy, icon: 'check' }),
      f.force ? btn('Enregistrer quand même', () => save(true), { kind: 'ghost' }) : null,
    ),
    message(),
    h(
      'p',
      { class: 'note' },
      icon('shield', 15),
      ' Elle reste sur cet appareil et n’est envoyée qu’à Roblox. Ne la donne à personne, même pas à celui qui t’a passé l’appli.',
    ),
  );
  const own = card(
    {
      key: 'own',
      icon: 'info',
      title: has ? 'Ce que l’appli lit' : 'Tu as déjà une clé ?',
      sub: has ? 'Les trois droits, et où ils se trouvent chez Roblox' : 'Voici exactement ce qu’elle doit avoir',
    },
    h(
      'p',
      { class: 'note' },
      'Ouvre ta clé pour la modifier. Pour chaque ligne, choisis le système dans « Sélectionner le système API », coche le droit, puis enregistre.',
    ),
    addTo(RIGHTS),
    h(
      'div',
      { class: 'btns' },
      btn('Ouvrir mes clés', () => openLink(KEYS_URL), { kind: 'ghost', icon: 'out' }),
    ),
  );
  return [
    S.wizard ? h('div', { class: 'rise', style: 'display:grid;justify-items:center;margin-bottom:20px' }, trail(1)) : null,
    h(
      'div',
      { class: 'ph' },
      h(
        'div',
        null,
        h('h1', null, has ? 'Ta clé API' : 'Relie ton compte Roblox'),
        h(
          'p',
          null,
          has
            ? 'Ce qu’elle permet de lire, et ce qui manque.'
            : 'Avec une clé API que tu crées toi-même. Elle permet à l’appli de lire tes chiffres, rien d’autre.',
        ),
      ),
    ),
    has && f.fresh && lack.length
      ? h(
          'div',
          { class: 'banner w', key: 'fresh' },
          icon('alert', 20),
          h(
            'div',
            null,
            h('b', null, `Clé enregistrée, mais il manque ${lack.length === 1 ? 'un droit' : `${lack.length} droits`}`),
            h(
              'p',
              null,
              `${lack.map((r) => r.name).join(', ')} : ajoute-${lack.length > 1 ? 'les' : 'le'} maintenant, ou continue et fais-le plus tard.`,
            ),
            h('div', { class: 'btns' }, btn('Continuer', next, { kind: 'small', icon: 'go', size: 15 })),
          ),
        )
      : null,
    has && S.wizard && !lack.length
      ? h(
          'div',
          { class: 'banner ok', key: 'ready' },
          icon('check', 20),
          h(
            'div',
            null,
            h('b', null, 'Ta clé est prête'),
            h('p', null, 'Les trois droits sont là. Il reste à choisir tes jeux.'),
            h('div', { class: 'btns' }, btn('Choisir mes jeux', next, { kind: 'small', icon: 'go', size: 15 })),
          ),
        )
      : null,
    has ? checkCard(p) : null,
    has
      ? h('div', { class: 'cols', key: 'c' }, paste, lack.length ? null : own)
      : h('div', { class: 'cols', key: 'c' }, make, h('div', { class: 'stack' }, paste, own)),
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
