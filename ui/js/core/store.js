// Comptes et réglages, gardés sur l'appareil dans le dossier privé de l'application.
import { loadFile, saveFile, deleteFile } from './bridge.js';
import { motion } from './dom.js';

// ver : dernière version de l'application ouverte sur cet appareil, pour annoncer une mise à jour réussie
// alert : notifications d'achat sur cet appareil, { on, mute: { numéro du jeu : 1 } }. Le cœur natif relit ce réglage (veille.rs).
export const db = { v: 2, ver: '', active: null, profiles: [], alert: { on: false, mute: {} } };
export const CFG = {
  theme: 'marron',
  page: 'resume',
  start: 'jeux',
  period: 1,
  range: 30,
  curve: 'play',
  funnel: 7,
  paths: 'joueurs',
  cohort: 'part',
  pot: false, // la carte Potentiel du Résumé : développée ou réduite
  off: {},
  motion: true,
  sort: 'live',
  hidden: {},
};
export let cfg = { ...CFG };

const PAGES = ['resume', 'direct', 'joueurs', 'retention', 'funnels', 'ventes', 'arrivees', 'pubs', 'algo', 'avis'];
const OLD_TABS = { direct: 'direct', activite: 'joueurs', ventes: 'ventes', joueurs: 'retention', acquisition: 'arrivees' }; // onglets de la 1.0.0
function cleanCfg(c) {
  const o = { ...CFG, ...(c || {}) };
  if (c && c.tab && !c.page) {
    o.page = OLD_TABS[c.tab] || 'resume';
    o.hidden = {};
  }
  delete o.tab;
  delete o.refresh;
  if (o.start === 'home') o.start = 'jeux';
  if (o.page === 'mesure') o.page = 'funnels'; // nom de l'écran jusqu'à la 1.1.0
  if (!PAGES.includes(o.page)) o.page = 'resume';
  if (![1, 7, 30].includes(o.period)) o.period = 1;
  if (![1, 7, 30, 60].includes(o.range)) o.range = 30;
  if (![1, 7, 30].includes(o.funnel)) o.funnel = 7;
  if (!o.hidden || typeof o.hidden !== 'object') o.hidden = {};
  if (!o.off || typeof o.off !== 'object') o.off = {};
  return o;
}
export const newId = () => 'c' + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36);
export const me = () => db.profiles.find((p) => p.id === db.active) || null;
export const gameOf = (id) => {
  const p = me();
  return (p && p.games.find((g) => g.universeId === id)) || null;
};

let timer = 0;
export const saveDbNow = () => {
  clearTimeout(timer);
  return saveFile('comptes', db);
};
export const saveDb = () => {
  clearTimeout(timer);
  timer = setTimeout(saveDbNow, 250);
};
export function applyLook() {
  document.documentElement.dataset.theme = cfg.theme === 'noir' ? 'noir' : 'marron';
  document.documentElement.dataset.motion = cfg.motion ? 'on' : 'off';
  motion.on = cfg.motion !== false;
}
export function useProfile(p) {
  db.active = p ? p.id : null;
  cfg = p ? (p.cfg = cleanCfg(p.cfg)) : { ...CFG };
  applyLook();
}
export function setCfg(k, v) {
  cfg[k] = v;
  applyLook();
  saveDb();
}
export async function loadDb() {
  const o = await loadFile('comptes');
  db.profiles = [];
  db.active = null;
  db.ver = '';
  db.alert = { on: !!(o && o.alert && o.alert.on), mute: (o && o.alert && o.alert.mute) || {} };
  if (o && Array.isArray(o.profiles)) {
    db.ver = o.ver || '1.1.2'; // jusqu'à la 1.1.2, la version n'était pas notée
    db.active = o.active || null;
    db.profiles = o.profiles.map((p) => ({ ...p, key: p.key || '', games: Array.isArray(p.games) ? p.games : [] }));
  }
  useProfile(me() || db.profiles[0] || null);
}
export function addProfile(name) {
  const p = { id: newId(), name, key: '', games: [], cfg: { ...CFG, theme: cfg.theme, hidden: {} } };
  db.profiles.push(p);
  useProfile(p);
  saveDb();
  return p;
}
export function removeProfile(id) {
  const p = db.profiles.find((x) => x.id === id);
  if (!p) return;
  db.profiles = db.profiles.filter((x) => x.id !== id);
  for (const g of p.games) dropGameFile(g.universeId);
  useProfile(me() || db.profiles[0] || null);
  saveDb();
}
// Retire un jeu du compte. Ses chiffres gardés ne sont effacés qu'un peu plus tard : on peut encore annuler.
export function removeGame(p, id, then) {
  const i = p.games.findIndex((x) => x.universeId === id);
  if (i < 0) return () => {};
  const [game] = p.games.splice(i, 1),
    late = setTimeout(() => {
      if (!p.games.some((x) => x.universeId === id)) dropGameFile(id);
    }, 12e3);
  if (p.lastGame === id) p.lastGame = '';
  saveDb();
  return () => {
    clearTimeout(late);
    if (!p.games.some((x) => x.universeId === id)) p.games.splice(Math.min(i, p.games.length), 0, game);
    saveDb();
    if (then) then();
  };
}
// Efface les chiffres gardés d'un jeu, sauf si un autre compte de l'appareil le suit aussi.
export function dropGameFile(id) {
  if (!db.profiles.some((p) => p.games.some((g) => g.universeId === id))) deleteFile('jeu-' + id);
}

// ---------- Code de transfert : le compte, chiffré avec un code secret choisi par l'utilisateur ----------
const b64e = (buf) => {
  let t = '';
  for (const c of new Uint8Array(buf)) t += String.fromCharCode(c);
  return btoa(t);
};
const b64d = (t) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0));
export const hasCrypto = () => !!(window.crypto && crypto.subtle);
async function pinKey(pin, salt, usage) {
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 150000, hash: 'SHA-256' }, material, { name: 'AES-GCM', length: 256 }, false, [
    usage,
  ]);
}
export async function exportCode(p, pin) {
  const salt = crypto.getRandomValues(new Uint8Array(16)),
    iv = crypto.getRandomValues(new Uint8Array(12));
  const text = JSON.stringify({ name: p.name, key: p.key, games: p.games, cfg: p.cfg });
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await pinKey(pin, salt, 'encrypt'), new TextEncoder().encode(text));
  return `MS1.${b64e(salt)}.${b64e(iv)}.${b64e(data)}`;
}
export async function importCode(code, pin) {
  const m = String(code)
    .replace(/\s+/g, '')
    .match(/^MS1\.([A-Za-z0-9+/=]+)\.([A-Za-z0-9+/=]+)\.([A-Za-z0-9+/=]+)$/);
  if (!m) throw new Error('Ce texte n’est pas un code de transfert complet.');
  let plain;
  try {
    plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64d(m[2]) }, await pinKey(pin, b64d(m[1]), 'decrypt'), b64d(m[3]));
  } catch {
    throw new Error('Code secret incorrect.');
  }
  const o = JSON.parse(new TextDecoder().decode(plain));
  const p = {
    id: newId(),
    name: String(o.name || 'Compte'),
    key: String(o.key || ''),
    games: Array.isArray(o.games) ? o.games : [],
    cfg: o.cfg || {},
  };
  db.profiles.push(p);
  useProfile(p);
  saveDb();
  return p;
}
