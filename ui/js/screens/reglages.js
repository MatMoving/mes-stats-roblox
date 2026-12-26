// Réglages : compte, apparence, écrans affichés, mise à jour, diagnostic.
import { h } from '../core/dom.js';
import { card, row, seg, toggle, btn, copyBtn, sureBtn } from '../ui/parts.js';
import { S, redraw, go, back } from '../core/nav.js';
import { APP, REPO, net, openLink, isDemo } from '../core/bridge.js';
import { db, cfg, setCfg, me, saveDb, removeProfile, useProfile } from '../core/store.js';
import { ago } from '../core/format.js';
import { G, CAT, queue, has, last } from '../data/roblox.js';
import { PAGES } from './shell.js';
import { whoCard, keyLife } from './compte.js';
import { RIGHTS, missing } from '../data/droits.js';
import { request, pageShown, blockShown } from '../ui/request.js';
import { enter, stopDemo, blocks } from '../main.js';

const newer = (a, b) => {
  const x = String(a).replace(/^v/, '').split('.').map(Number),
    y = String(b).split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
};
// Regarde la dernière version publiée sur GitHub. Renvoie null si l'application est à jour.
export async function checkUpdate() {
  const r = await net('GET', `https://api.github.com/repos/${REPO}/releases/latest`, { tries: 1 });
  if (!r.ok) throw new Error('GitHub ne répond pas');
  const v = String(r.json.tag_name || '').replace(/^v/, '');
  if (!v || !newer(v, APP.version)) return null;
  const ext = { android: '.apk', windows: '.exe' }[APP.platform],
    file = ext && (r.json.assets || []).find((a) => String(a.name).toLowerCase().endsWith(ext));
  return { version: v, url: (file && file.browser_download_url) || r.json.html_url || `https://github.com/${REPO}/releases/latest` };
}
// Un résumé technique à envoyer en cas de problème. La clé n'y figure jamais.
function diagnostic() {
  const p = me(),
    out = [
      `Mes Stats ${APP.version} · ${APP.platform} · ${new Date().toISOString()}`,
      `file : ${queue.waiting} question(s), pause ${Math.round(queue.held / 1000)} s`,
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
// Écrans et cartes affichés, avec la demande rapide.
function shownCard() {
  const f = S.form,
    all = f.blocks || (f.blocks = blocks()),
    off = Object.keys(cfg.hidden).length,
    flip = (id, on) => {
      if (on) delete cfg.hidden[id];
      else cfg.hidden[id] = 1;
      saveDb();
      redraw();
    };
  const run = () => {
    const r = request(f.ask || '', all);
    f.said = r;
    if (r.ok) f.ask = '';
    redraw();
  };
  return card(
    {
      key: 'pages',
      icon: 'eye',
      title: 'Ce qui est affiché',
      sub: off ? `${off} élément${off > 1 ? 's' : ''} caché${off > 1 ? 's' : ''}` : 'Tout est affiché',
    },
    h(
      'div',
      { class: 'field' },
      h('input', {
        type: 'text',
        placeholder: 'Ex. : cache les pays',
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
                      redraw();
                    },
                  },
                  'Annuler',
                ),
              ]
            : null,
        )
      : h('p', { class: 'note' }, 'Une phrase simple suffit. Ce n’est pas une IA : elle reconnaît des mots.'),
    h(
      'div',
      { style: 'margin-top:12px' },
      PAGES.map((p) => {
        const list = all.filter((b) => b.page === p.id),
          open = f.open === p.id,
          n = list.filter((b) => !blockShown(p.id, b.key)).length;
        return h(
          'div',
          { key: p.id },
          h(
            'div',
            { class: 'row' },
            h(
              'button',
              {
                type: 'button',
                style: 'flex:1',
                'aria-expanded': String(open),
                onclick: () => {
                  f.open = open ? '' : p.id;
                  redraw();
                },
              },
              h('span', null, p.name),
              h(
                'small',
                null,
                `${list.length} élément${list.length > 1 ? 's' : ''}${n ? `, ${n} caché${n > 1 ? 's' : ''}` : ''} · ${open ? 'replier' : 'choisir'}`,
              ),
            ),
            p.id === 'resume' ? null : toggle(pageShown(p.id), (v) => flip(p.id, v), p.name),
          ),
          open
            ? h(
                'div',
                { style: 'padding:0 0 10px 14px' },
                list.map((b) =>
                  h(
                    'div',
                    { class: 'row', key: b.key, style: 'padding:8px 0' },
                    h('div', null, b.name),
                    toggle(blockShown(p.id, b.key), (v) => flip(`${p.id}/${b.key}`, v), b.name),
                  ),
                ),
              )
            : null,
        );
      }),
    ),
    off
      ? h(
          'div',
          { class: 'btns', style: 'margin-top:12px' },
          btn(
            'Tout réafficher',
            () => {
              cfg.hidden = {};
              saveDb();
              redraw();
            },
            { kind: 'ghost small' },
          ),
        )
      : null,
  );
}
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
      f.up = S.update ? `Version ${S.update.version} disponible` : `Vous êtes à jour (version ${APP.version})`;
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
        row(
          'Couleur du fond',
          seg(
            cfg.theme,
            [
              ['marron', 'Marron'],
              ['noir', 'Noir'],
            ],
            set('theme'),
          ),
        ),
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
          'Premier écran d’un jeu',
          seg(
            cfg.page,
            [
              ['resume', 'Résumé'],
              ['direct', 'Maintenant'],
            ],
            set('page'),
          ),
        ),
      ),
    ),
    h(
      'div',
      { class: 'cols', key: 'c2' },
      shownCard(),
      card(
        { key: 'up', icon: 'download', title: 'Mise à jour', sub: `Version installée : ${APP.version || '?'}` },
        h(
          'div',
          { class: 'btns' },
          btn('Rechercher une mise à jour', check, { icon: 'refresh', kind: S.update ? 'ghost' : '' }),
          S.update ? btn(`Télécharger la ${S.update.version}`, () => openLink(S.update.url), { icon: 'download' }) : null,
        ),
        f.up ? h('p', { class: 'msg ' + (f.upOk ? 'ok' : 'err'), style: 'margin-top:10px' }, f.up) : null,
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
