// Le test sans joueur : Roblox charge la dernière version du jeu à vide, et on regarde si le script y est.
// Il demande un droit de plus sur la clé (« luau-execution-sessions » en « write ») : il est donc facultatif.
import { net, wait } from '../core/bridge.js';
import { me } from '../core/store.js';
import { G, keep, changed } from './roblox.js';

// Ce code ne fait que chercher un script par son nom. Il ne modifie rien.
const LOOK = `local found = {}
for _, place in { "ServerScriptService", "Workspace", "ServerStorage", "ReplicatedStorage", "StarterPlayer" } do
	for _, item in game:GetService(place):GetDescendants() do
		if item:IsA("LuaSourceContainer") and item.Name == "MesStats" then
			table.insert(found, {
				place = place,
				class = item.ClassName,
				path = item:GetFullName(),
				on = item:IsA("BaseScript") and item.Enabled,
			})
		end
	end
end
return { version = game.PlaceVersion, found = found }`;

// États : oui · eteint (désactivé) · mal (présent, mais là où il ne tourne pas) · non · droit (il manque la permission) · erreur
export function read(task) {
  if (!task || task.state !== 'COMPLETE')
    return { state: 'erreur', why: (task && task.error && task.error.message) || 'Roblox n’a pas fini le test à temps.' };
  const out = ((task.output && task.output.results) || [])[0] || {},
    list = Array.isArray(out.found) ? out.found : [],
    runs = list.filter((x) => x.class === 'Script' && (x.place === 'ServerScriptService' || x.place === 'Workspace')),
    best = runs.find((x) => x.on) || runs[0] || list[0];
  return {
    state: runs.some((x) => x.on) ? 'oui' : runs.length ? 'eteint' : list.length ? 'mal' : 'non',
    version: Number(out.version) || Number((String(task.path).match(/versions\/(\d+)/) || [])[1]) || 0,
    path: best ? best.path : '',
    copies: runs.length,
  };
}
export async function probe(id) {
  const p = me(),
    g = G(id),
    place = g.info && g.info.place;
  if (!p || !p.key || !place) return;
  let r;
  try {
    const first = await net('POST', `https://apis.roblox.com/cloud/v2/universes/${id}/places/${place}/luau-execution-session-tasks`, {
      key: p.key,
      body: { script: LOOK },
      tries: 1,
    });
    if (first.status === 401 || first.status === 403) r = { state: 'droit' };
    else if (!first.ok)
      r = {
        state: 'erreur',
        why: first.status === 429 ? 'Roblox limite ce test à 5 par minute : réessaie dans une minute.' : `HTTP ${first.status}`,
      };
    else {
      let t = first.json;
      for (let i = 0; i < 40 && (t.state === 'QUEUED' || t.state === 'PROCESSING'); i++) {
        await wait(i < 5 ? 1200 : 2500);
        const next = await net('GET', `https://apis.roblox.com/cloud/v2/${t.path}`, { key: p.key, tries: 1 });
        if (next.ok) t = next.json;
      }
      r = read(t);
    }
  } catch (e) {
    r = { state: 'erreur', why: String((e && e.message) || e) };
  }
  g.probe = { ...r, at: Date.now() };
  keep(id);
  changed(id);
}
