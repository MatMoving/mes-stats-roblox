// Assemble la simulation et le script du jeu, puis les lance avec l'interpréteur Luau.
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const here = new URL('.', import.meta.url).pathname;
export function simuler(luau = process.env.LUAU || 'luau') {
  const script = readFileSync(join(here, '../roblox/MesStats.server.luau'), 'utf8')
    .replace(/^--!strict\n/, '')
    .replace(/local function firstVisit\([\s\S]*?\nend\n/, 'local firstVisit = FIRST\n');
  if (!script.includes('FIRST')) throw new Error('firstVisit introuvable dans le script');
  const sim = readFileSync(join(here, 'simulation.luau'), 'utf8');
  const file = join(mkdtempSync(join(tmpdir(), 'mes-stats-')), 'sim.luau');
  writeFileSync(file, `local function SCRIPT(game, task, os, FIRST, _G)\n${script}\nend\n${sim}`);
  return JSON.parse(execFileSync(luau, [file], { encoding: 'utf8', maxBuffer: 64e6 }).trim().split('\n').pop());
}
if (process.argv[1] === new URL(import.meta.url).pathname) {
  const r = simuler();
  console.log('étapes', r.etapes, '· pannes simulées', r.echecs, '· écritures', r.ecritures);
  for (const [d, t] of Object.entries(r.verite)) {
    const j = r.jours[d] || {};
    console.log(
      d,
      'vérité',
      t.n,
      t.nw,
      t.s,
      t.sd,
      t.pt,
      t.b,
      t.pay,
      JSON.stringify(t.back),
      '| script',
      j.n,
      j.nw,
      j.s,
      j.sd,
      j.pt,
      j.b,
      j.pay,
      JSON.stringify((j.r || []).slice(0, 4)),
    );
  }
}
