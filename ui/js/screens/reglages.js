// Réglages : compte, apparence, écrans affichés, mise à jour, diagnostic.
import { h } from '../core/dom.js';
import { icon } from '../ui/icons.js';
import { card, row, seg, toggle, btn, copyBtn, sureBtn, toast, wide } from '../ui/parts.js';
import { grip, moveKey, setMenu, setCards, setGames, gamesOrder } from '../ui/ordre.js';
import { S, redraw, go, back } from '../core/nav.js';
import { APP, REPO, openLink, isDemo } from '../core/bridge.js';
import { db, cfg, setCfg, me, saveDb, removeProfile, useProfile, ACCENTS, hueOf } from '../core/store.js';
import { ago } from '../core/format.js';
import { G, CAT, queue, has, last, wipe } from '../data/roblox.js';
import { pagesInOrder } from './shell.js';
import { whoCard, keyLife } from './compte.js';
import { gameIcon } from './jeux.js';
import { alertCard } from './achats.js';
import { checkUpdate, updateBtn, updateText, updateNote, updating } from './maj.js';
import { RIGHTS, missing } from '../data/droits.js';
import { request, pageShown, blockShown } from '../ui/request.js';
import { enter, stopDemo, blocks, again as readAgain } from '../main.js';

// Un résumé technique à envoyer en cas de problème. La clé n'y figure jamais.
function diagnostic() {
  const p = me(),
    out = [
      `Mes Stats ${APP.version} · ${APP.platform} · ${new Date().toISOString()}`,
      `file : ${queue.waiting} question(s), pause ${Math.round(queue.held / 1000)} s`,
      ...(S.update ? [`mise à jour : ${S.update.version}${S.update.err ? ', échec : ' + S.update.err : ''}`] : []),
    ];
  for (const x of p.games) {
    const g = G(x.universeId),
      l = g.live;
    out.push(
      '',
      `Jeu ${x.universeId}`,
      `clé : ${g.auth || 'acceptée'} · direct : ${l ? `${l.state}${l.status ? ' ' + l.status : ''}, ${(l.list || []).length} serveur(s)` : 'pas lu'} · journées : ${Object.keys(g.days).length} (${g.daysStatus || '—'}) depuis ${g.since ? new Date(g.since).toISOString() : '—'}`,
      `public : ${g.info ? `${g.info.playing} joueur(s), ${ago(g.infoAt)}` : '—'} · repères : ${Object.values(g.cards).filter((c) => !c.none).length}`,
    );
    const a = g.ads;
    out.push(
      `pubs : ${a ? `${a.status ?? '—'}, ${(a.list || []).length} campagne(s), ${(a.list || []).reduce((n, c) => n + c.ads.length, 0)} miniature(s), ${Object.values(a.pics || {}).filter((q) => q.url).length} image(s)` : 'pas lues'} · droits : ${((p.keyInfo && p.keyInfo.scopes) || []).map((q) => `${q.n}:${q.o.join('+')}`).join(' ') || '—'}`,
    );
    for (const k of Object.keys(CAT)) {
      const q = g.q[k];
      if (q && (q.err || has(g, k)))
        out.push(
          `${k} : ${q.err ? 'ERREUR ' + q.err : `${(q.r || []).length} série(s), ${(q.r || []).reduce((a, r) => a + r.p.length, 0)} point(s), dernier ${last(g, k) ? new Date(last(g, k)).toISOString().slice(0, 16) : '—'}`}`,
        );
    }
  }
  return out.join('\n');
}
// ---------- Ranger l'application ----------
// Ouvre les réglages sur un écran précis (bouton « Organiser cet écran »).
export function openOrganizer(page) {
  S.form.open = page;
  redraw();
  setTimeout(() => {
    const n = document.querySelector('.organ');
    if (n) n.scrollIntoView({ behavior: cfg.motion === false ? 'auto' : 'smooth', block: 'start' });
  }, 260);
}
// Les écrans du menu puis, dans chacun, ses cartes : une poignée pour les déplacer, un interrupteur pour les cacher.
function organizer() {
  const f = S.form;
  if (!f.blocks) f.blocks = blocks();
  const all = f.blocks,
    pages = pagesInOrder(),
    off = Object.keys(cfg.hidden).length,
    moved = cfg.menu.length > 0 || Object.keys(cfg.cards).length > 0,
    seen = pages.filter((p) => pageShown(p.id)).length,
    games = gamesOrder();
  const again = () => {
      delete f.blocks; // l'ordre a changé : on relit les écrans
      redraw();
    },
    flip = (id, on) => {
      if (on) delete cfg.hidden[id];
      else cfg.hidden[id] = 1;
      saveDb();
      redraw();
    },
    run = () => {
      const r = request(f.ask || '', all);
      f.said = r;
      if (r.ok) f.ask = '';
      again();
    };
  const cards = (p) => {
    const list = all.filter((b) => b.page === p.id),
      keys = list.map((b) => b.key);
    if (!list.length) return h('p', { class: 'note' }, 'Les cartes de cet écran apparaîtront ici dès que ses chiffres seront arrivés.');
    return [
      h(
        'div',
        { class: 'sorts in' },
        list.map((b) =>
          h(
            'div',
            { class: 'orow', key: b.key, 'data-sort': p.id },
            grip(b.name, (from, to) => {
              setCards(p.id, moveKey(keys, from, to), b.natural);
              again();
            }),
            h('span', { class: blockShown(p.id, b.key) ? '' : 'mu' }, b.name),
            toggle(blockShown(p.id, b.key), (v) => flip(`${p.id}/${b.key}`, v), b.name),
          ),
        ),
      ),
      cfg.cards[p.id]
        ? h(
            'div',
            { class: 'btns' },
            btn(
              'Ordre d’origine',
              () => {
                delete cfg.cards[p.id];
                saveDb();
                again();
              },
              { kind: 'ghost small', icon: 'reset', size: 14 },
            ),
          )
        : null,
    ];
  };
  return card(
    {
      key: 'pages',
      cls: 'organ',
      icon: 'layout',
      title: 'Organise ton appli',
      sub: 'Glisse la poignée pour déplacer un écran ou une carte, coupe ce que tu ne veux pas voir',
    },
    h(
      'div',
      { class: 'sorts' },
      pages.map((p, i) => {
        const open = f.open === p.id,
          list = all.filter((b) => b.page === p.id),
          n = list.filter((b) => !blockShown(p.id, b.key)).length,
          on = pageShown(p.id);
        return h(
          'div',
          { key: p.id, 'data-sort': 'menu', class: open ? 'open' : '' },
          h(
            'div',
            { class: 'orow' },
            grip(p.name, (from, to) => {
              setMenu(
                moveKey(
                  pages.map((x) => x.id),
                  from,
                  to,
                ),
              );
              again();
            }),
            h(
              'button',
              {
                type: 'button',
                class: 'sname',
                'aria-expanded': String(open),
                onclick: () => {
                  f.open = open ? '' : p.id;
                  redraw();
                },
              },
              icon(p.icon, 17),
              h(
                'span',
                { class: on ? '' : 'mu' },
                p.name,
                h(
                  'small',
                  null,
                  [
                    i === 0 && on ? 's’ouvre en premier' : '',
                    `${list.length} carte${list.length > 1 ? 's' : ''}`,
                    n ? `${n} cachée${n > 1 ? 's' : ''}` : '',
                    cfg.cards[p.id] ? 'ordre changé' : '',
                  ]
                    .filter(Boolean)
                    .join(' · '),
                ),
              ),
              icon('down', 16),
            ),
            toggle(on, (v) => (v || seen > 1 ? flip(p.id, v) : toast('Garde au moins un écran.', 'bad')), p.name),
          ),
          open ? cards(p) : null,
        );
      }),
    ),
    h(
      'p',
      { class: 'note', style: 'margin-top:12px' },
      wide()
        ? 'Le premier écran de la liste s’ouvre quand tu choisis un jeu.'
        : 'Le premier écran de la liste s’ouvre quand tu choisis un jeu. Les quatre premiers sont dans la barre du bas, les autres sous « Plus ».',
    ),
    games.length > 1
      ? [
          h('h4', { style: 'margin:20px 0 4px' }, 'L’ordre de tes jeux'),
          h(
            'div',
            { class: 'sorts' },
            games.map((g) =>
              h(
                'div',
                { class: 'orow', key: g.universeId, 'data-sort': 'jeux' },
                grip(g.name, (from, to) => {
                  setGames(
                    moveKey(
                      games.map((x) => x.universeId),
                      from,
                      to,
                    ),
                  );
                  redraw();
                }),
                gameIcon(g, 30),
                h('span', null, g.name),
              ),
            ),
          ),
        ]
      : null,
    moved || off
      ? h(
          'div',
          { class: 'btns', style: 'margin-top:12px' },
          btn(
            'Tout remettre comme au départ',
            () => {
              const was = JSON.stringify([cfg.menu, cfg.cards, cfg.hidden]);
              cfg.menu = [];
              cfg.cards = {};
              cfg.hidden = {};
              saveDb();
              again();
              toast('Tout est comme au départ.', '', {
                label: 'Annuler',
                run: () => {
                  [cfg.menu, cfg.cards, cfg.hidden] = JSON.parse(was);
                  saveDb();
                  again();
                },
              });
            },
            { kind: 'ghost small', icon: 'reset', size: 15 },
          ),
        )
      : null,
    h('h4', { style: 'margin:20px 0 8px' }, 'Ou demande-le avec une phrase'),
    h(
      'div',
      { class: 'field' },
      h('input', {
        type: 'text',
        placeholder: 'Ex. : mets la rétention en premier',
        'aria-label': 'Demande rapide',
        enterkeyhint: 'send',
        value: f.ask || '',
        oninput: (e) => {
          f.ask = e.target.value;
        },
        onkeydown: (e) => {
          if (e.key === 'Enter') run();
        },
      }),
      btn('Appliquer', run),
    ),
    f.said
      ? h(
          'div',
          { class: 'msg ' + (f.said.ok ? 'ok' : 'err') },
          f.said.text,
          f.said.undo
            ? [
                ' ',
                h(
                  'button',
                  {
                    type: 'button',
                    class: 'tag',
                    onclick: () => {
                      f.said.undo();
                      f.said = null;
                      again();
                    },
                  },
                  'Annuler',
                ),
              ]
            : null,
        )
      : h('p', { class: 'note' }, '« cache les pays », « couleur bleue », « fond noir »… Ce n’est pas une IA : elle reconnaît des mots.'),
  );
}

// ---------- Les couleurs ----------
function colors() {
  const custom = typeof cfg.accent === 'number',
    pick = (v) => {
      setCfg('accent', v);
      redraw();
    };
  return [
    h('div', { class: 'row' }, h('div', null, h('span', null, 'Couleur'), h('small', null, 'boutons, menu et repères de l’appli'))),
    h(
      'div',
      { class: 'swatches', role: 'group', 'aria-label': 'Couleur de l’application' },
      ACCENTS.map(([id, name, hue]) =>
        h('button', {
          type: 'button',
          key: id,
          class: cfg.accent === id ? 'on' : '',
          style: id === 'orange' ? '--sw:#f0a15a' : `--sw:oklch(0.765 0.14 ${hue})`,
          title: name,
          'aria-label': name,
          'aria-pressed': String(cfg.accent === id),
          onclick: () => pick(id),
        }),
      ),
    ),
    h(
      'label',
      { class: 'hue' + (custom ? ' on' : '') },
      h('span', null, 'Ou ta propre teinte'),
      h('input', {
        type: 'range',
        min: 0,
        max: 359,
        step: 1,
        'aria-label': 'Ta propre teinte',
        value: String(hueOf(cfg.accent)),
        oninput: (e) => setCfg('accent', Number(e.target.value)),
        onchange: () => redraw(),
      }),
    ),
    row(
      'Fond',
      seg(
        cfg.theme,
        [
          ['marron', 'Marron'],
          ['noir', 'Noir'],
          ['assorti', 'Assorti'],
        ],
        (v) => {
          setCfg('theme', v);
          redraw();
        },
        'Fond',
      ),
      cfg.theme === 'assorti' ? 'teinté avec ta couleur' : null,
    ),
  ];
}
const KEYS = [
  ['F5', 'Actualiser maintenant'],
  ['Ctrl + 1…9', 'Ouvrir un écran, dans l’ordre du menu'],
  ['← →', 'Changer de jour dans le Résumé'],
  ['Ctrl + ,', 'Ouvrir les réglages'],
  ['Échap', 'Fermer une fenêtre ou revenir'],
];
export function reglages() {
  const p = me(),
    f = S.form,
    others = db.profiles.filter((x) => x.id !== p.id),
    set = (k) => (v) => {
      setCfg(k, v);
      redraw();
    };
  const check = async () => {
    f.up = 'Recherche…';
    redraw();
    try {
      S.update = await checkUpdate();
      f.up = S.update ? '' : `Tu es à jour (version ${APP.version})`;
      f.upOk = true;
    } catch {
      f.up = 'Impossible de vérifier : es-tu connecté à Internet ?';
      f.upOk = false;
    }
    redraw();
  };
  return [
    h('div', { class: 'ph' }, h('div', null, h('h1', null, 'Réglages')), btn('Retour', back, { kind: 'ghost small', icon: 'back' })),
    isDemo()
      ? h(
          'div',
          { class: 'banner w', key: 'demo' },
          h(
            'div',
            null,
            h('b', null, 'Tu regardes la démonstration'),
            h('p', null, 'Les jeux et les chiffres sont inventés.'),
            h('div', { class: 'btns' }, btn('Quitter la démonstration', stopDemo, { kind: 'small' })),
          ),
        )
      : null,
    h(
      'div',
      { class: 'cols', key: 'c1' },
      card(
        { key: 'acc', icon: 'user', title: 'Mon compte', sub: 'Gardé sur cet appareil' },
        row(
          'Nom',
          h('input', {
            type: 'text',
            maxlength: 30,
            'aria-label': 'Ton nom',
            style: 'max-width:190px;text-align:right;padding:8px 12px',
            value: p.name,
            onchange: (e) => {
              const v = e.target.value.trim();
              if (v) {
                p.name = v;
                saveDb();
              }
            },
          }),
        ),
        whoCard(p),
        row(
          'Clé API',
          btn(p.key ? 'Voir ses droits' : 'Ajouter', () => go('key'), { kind: 'ghost small' }),
          p.key
            ? [
                `se termine par ${p.key.slice(-4)}`,
                keyLife(p),
                missing(p).length
                  ? `il manque ${missing(p).length > 1 ? `${missing(p).length} droits` : 'un droit'} : ${missing(p)
                      .map((r) => r.name.toLowerCase())
                      .join(', ')}`
                  : `${RIGHTS.length} droits sur ${RIGHTS.length}`,
              ]
                .filter(Boolean)
                .join(' · ')
            : 'aucune',
        ),
        row(
          'Jeux suivis',
          btn('Gérer', () => go('add'), { kind: 'ghost small' }),
          `${p.games.length} jeu${p.games.length > 1 ? 'x' : ''}`,
        ),
        row(
          'Autre appareil',
          btn('Transférer ce compte', () => go('transfer'), { kind: 'ghost small' }),
        ),
        others.map((x) =>
          row(
            x.name,
            btn(
              'Utiliser',
              () => {
                useProfile(x);
                saveDb();
                enter();
              },
              { kind: 'ghost small' },
            ),
            'autre compte sur cet appareil',
          ),
        ),
        h(
          'div',
          { class: 'btns', style: 'margin-top:14px' },
          btn('Nouveau compte', () => go('welcome'), { kind: 'ghost small', icon: 'plus', size: 15 }),
          btn('Importer avec un code', () => go('import'), { kind: 'ghost small' }),
        ),
      ),
      card(
        { key: 'look', icon: 'palette', title: 'Apparence' },
        ...colors(),
        row('Animations', toggle(cfg.motion !== false, set('motion'), 'Animations'), 'à couper si ton téléphone rame'),
        row(
          'À l’ouverture',
          seg(
            cfg.start,
            [
              ['jeux', 'Mes jeux'],
              ['last', 'Dernier jeu'],
            ],
            set('start'),
          ),
        ),
        row(
          'Lecture du direct',
          seg(
            cfg.pace,
            [
              [10, '10 s'],
              [20, '20 s'],
              [60, '1 min'],
            ],
            set('pace'),
            'Lecture du direct',
          ),
          'sur l’écran Maintenant ; plus lent, l’appli use moins de batterie',
        ),
      ),
    ),
    alertCard(),
    organizer(),
    h(
      'div',
      { class: 'cols', key: 'c2' },
      APP.platform !== 'android' && wide()
        ? card(
            { key: 'keys', icon: 'keyboard', title: 'Raccourcis clavier' },
            h(
              'dl',
              { class: 'keys' },
              KEYS.map(([k, what]) => [h('dt', null, h('kbd', null, k)), h('dd', null, what)]),
            ),
          )
        : null,
      card(
        { key: 'up', icon: 'download', title: 'Mise à jour', sub: `Version installée : ${APP.version || '?'}` },
        h(
          'div',
          { class: 'btns' },
          btn('Rechercher une mise à jour', check, { icon: 'refresh', kind: S.update ? 'ghost' : '', disabled: updating() }),
          S.update ? updateBtn() : null,
        ),
        S.update
          ? [h('p', { class: 'msg ' + (S.update.err ? 'err' : 'ok'), style: 'margin-top:10px', key: 'majtext' }, updateText()), updateNote()]
          : f.up
            ? h('p', { class: 'msg ' + (f.upOk ? 'ok' : 'err'), style: 'margin-top:10px', key: 'majtext' }, f.up)
            : null,
        h(
          'div',
          { class: 'row', style: 'margin-top:14px' },
          h(
            'div',
            null,
            h('span', null, 'Un chiffre ne s’affiche pas ?'),
            h('small', null, 'Copie ce résumé technique et donne-le à ton IA. Ta clé n’y est pas.'),
          ),
          copyBtn('Copier', diagnostic, { kind: 'ghost small' }),
        ),
        row(
          'Tout relire chez Roblox',
          btn(
            'Relire',
            () => {
              for (const x of p.games) wipe(x.universeId);
              readAgain();
              toast('L’appli redemande tous les chiffres : compte une à trois minutes.');
            },
            { kind: 'ghost small', icon: 'refresh', size: 14 },
          ),
          'efface les réponses gardées, pas les journées comptées par l’appli',
        ),
        row(
          'Code du logiciel',
          btn('Ouvrir', () => openLink(`https://github.com/${REPO}`), { kind: 'ghost small', icon: 'out', size: 15 }),
          'public sur GitHub',
        ),
      ),
    ),
    card(
      { key: 'ou', icon: 'server', title: 'Où sont tes données ?', sub: 'Rien n’est hébergé chez toi : ton PC peut rester éteint' },
      h(
        'ol',
        { class: 'path3' },
        [
          ['Dans ton jeu', 'Le script compte les joueurs et les parties, même quand cette appli est fermée.'],
          ['Chez Roblox', 'Les comptes sont rangés dans la mémoire que Roblox donne à chaque jeu. Ils y restent 16 jours.'],
          ['Dans l’appli', 'Sur PC ou téléphone, elle va les lire avec ta clé, et y ajoute les chiffres officiels de Roblox.'],
        ].map(([t, d], i) => h('li', null, h('i', null, String(i + 1)), h('div', null, h('b', null, t), h('p', null, d)))),
      ),
      h('p', { class: 'note' }, 'Une mise à jour de l’appli ne touche à rien : ton compte, ta clé et les chiffres gardés restent en place.'),
    ),
    isDemo()
      ? null
      : card(
          { key: 'del', icon: 'trash', title: 'Supprimer ce compte de cet appareil' },
          h('p', { class: 'note' }, 'Retire le compte, sa clé et les chiffres gardés ici. Rien n’est supprimé chez Roblox.'),
          h(
            'div',
            { class: 'btns' },
            sureBtn(
              'Supprimer ce compte',
              () => {
                removeProfile(p.id);
                enter();
              },
              { sure: 'Confirmer : c’est définitif' },
            ),
          ),
        ),
  ];
}
