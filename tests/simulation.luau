-- Simulation du script MesStats : faux services Roblox, temps accéléré, plusieurs serveurs, plusieurs jours.
-- Écrit sur la sortie : les totaux enregistrés par le script, et la vérité calculée à part, joueur par joueur.
local DAY = 86400
local T0 = 20800 * DAY + 20 * 3600 -- un soir, à 20 h UTC (le script est installé en cours de journée)
local clock = T0
local queue = {} -- { at, co, args }
local realTable = table

local rng = 12345
local function rand(): number
	rng = (rng * 1103515245 + 12345) % 2147483648
	return rng / 2147483648
end

local function resume(co, ...)
	local ok, err = coroutine.resume(co, ...)
	if not ok then error("erreur dans le script : " .. tostring(err) .. "\n" .. debug.traceback(co)) end
end
local function schedule(at, co, ...) realTable.insert(queue, { at = at, co = co, args = { ... } }) end
local task = {}
function task.spawn(fn, ...)
	local co = if type(fn) == "thread" then fn else coroutine.create(fn)
	resume(co, ...)
	return co
end
function task.wait(sec) schedule(clock + math.max(sec or 0, 0.05), coroutine.running()); coroutine.yield(); return sec end
local fakeOs = { time = function() return math.floor(clock) end, clock = function() return clock end }

local function signal()
	local list = {}
	return { Connect = function(_, fn) realTable.insert(list, fn) end, fire = function(...) for _, fn in list do task.spawn(fn, ...) end end }
end

-- Première visite de chaque joueur (certains sont venus avant l'installation du script) : ce que la sauvegarde du jeu sait.
local firstDay = {}
for id = 1001, 1060 do firstDay[id] = T0 // DAY - 1 - id % 3 end

-- Stockages partagés par tous les serveurs.
local data, maps = {}, { MesStatsLive = {}, MesStatsJours = {}, MesStatsAchats = {} }
local writes, failures = 0, 0
local function copy(v) if type(v) ~= "table" then return v end local c = {} for k, x in v do c[k] = copy(x) end return c end
local function flaky() -- de temps en temps, Roblox répond mal : le script doit s'en sortir
	task.wait(0.05 + rand() * 0.4)
	if rand() < 0.03 then failures += 1; error("service indisponible") end
end
local dataStore = { UpdateAsync = function(_, key, fn) flaky(); local new = fn(copy(data[key])); if new ~= nil then data[key] = copy(new); writes += 1 end end }
local function sortedMap(name)
	local m = maps[name]
	return {
		SetAsync = function(_, key, value) flaky(); m[key] = copy(value) end,
		UpdateAsync = function(_, key, fn)
			flaky()
			local new = fn(copy(m[key]))
			if new ~= nil then m[key] = copy(new) end
			if name == "MesStatsAchats" and rand() < 0.05 then failures += 1; error("réponse perdue") end -- écrit, mais le script ne le sait pas
		end,
		RemoveAsync = function(_, key) m[key] = nil end,
	}
end

-- Ce que le jeu vend : trois pass et trois produits, dont un nom long avec des accents et des emojis.
local ITEMS = {
	{ kind = "pass", id = 11, name = "VIP", price = 349 },
	{ kind = "pass", id = 12, name = "Coussin doré", price = 175 },
	{ kind = "pass", id = 13, name = "Été sans fin 🎉 " .. string.rep("é🎈", 40), price = 99 },
	{ kind = "produit", id = 21, name = "1 000 pièces", price = 70 },
	{ kind = "produit", id = 22, name = "Relance", price = 18 },
	{ kind = "produit", id = 23, name = "Gratuit ?" }, -- hors vente entre-temps : plus de prix
}
local fakeEnum = { InfoType = { GamePass = "pass", Product = "produit" } }
local asked = 0
local function productInfo(_, id, kind)
	asked += 1
	flaky()
	for _, item in ITEMS do
		if item.id == id and item.kind == kind then return { Name = item.name, PriceInRobux = item.price } end
	end
	error("produit inconnu")
end
-- Le niveau de prix d'un joueur : le plein tarif pour la plupart, moins dans certains pays.
local function levelOf(id) return if id % 3 == 0 then 350 + id % 5 * 100 elseif id % 7 == 0 then 120 else 1000 end
local function priceLevels(_, ids) flaky(); return { { UserId = ids[1], PriceLevel = levelOf(ids[1]) } } end
local bought = {} -- la vérité des achats, dans l'ordre

local jobs = 0
local function startServer()
	jobs += 1
	local list, closing = {}, {}
	local srv = { id = "job" .. jobs, joined = signal(), left = signal(), pass = signal(), product = signal(), list = list }
	local heartbeat = signal()
	local services = {
		DataStoreService = { GetDataStore = function() return dataStore end },
		MemoryStoreService = { GetSortedMap = function(_, name) return sortedMap(name) end },
		MarketplaceService = { PromptGamePassPurchaseFinished = srv.pass, PromptProductPurchaseFinished = srv.product, GetProductInfoAsync = productInfo, GetUsersPriceLevelsAsync = priceLevels },
		RunService = { IsStudio = function() return false end, Heartbeat = heartbeat },
		Stats = { GetTotalMemoryUsageMb = function() return 612.4 end },
		Players = {
			MaxPlayers = 12, PlayerAdded = srv.joined, PlayerRemoving = srv.left,
			GetPlayers = function() local out = {} for p in list do realTable.insert(out, p) end return out end,
			GetPlayerByUserId = function(_, id) for p in list do if p.UserId == id then return p end end return nil end,
		},
	}
	srv.firstVisit = function(p) task.wait(0.5 + rand() * 3); return (firstDay[p.UserId] or clock // DAY) * DAY + 5 end
	local game = { JobId = string.format("%08x", 0xa0000000 + jobs) .. "-suite", PlaceId = 1, PlaceVersion = 354, GetService = function(_, name) return services[name] end, BindToClose = function(_, fn) realTable.insert(closing, fn) end }
	srv.close = function() for _, fn in closing do task.spawn(fn) end end
	-- Un serveur sur trois a le script seul, un autre le petit script lancé avant, le dernier le petit script lancé après.
	-- Un achat ne doit jamais être noté deux fois.
	local shared = {}
	local function small() PETIT(game, task, fakeOs, shared, fakeEnum) end
	if jobs % 3 == 1 then task.spawn(small) end
	srv.main = coroutine.create(function() SCRIPT(game, task, fakeOs, srv.firstVisit, shared, fakeEnum) end)
	resume(srv.main)
	if jobs % 3 == 2 then task.spawn(small) end
	return srv
end

-- La vérité, tenue à part.
local truth = {}
local function day(d) truth[d] = truth[d] or { j5 = realTable.create(288, 0), l5 = realTable.create(288, 0), p5 = realTable.create(288, 0), active = {}, new = {}, seen = {}, s = 0, sd = 0, pt = 0, b = 0, pay = {}, dur = {} }; return truth[d] end
local online = {}

local servers = { startServer(), startServer(), startServer() }
local function join(id)
	if online[id] then return end -- un joueur n'est que dans un serveur à la fois
	online[id] = true
	local srv = servers[math.floor(rand() * #servers) + 1]
	local p = { UserId = id, IsA = function() return true end }
	local at = math.floor(clock)
	srv.list[p] = true
	srv.joined.fire(p)
	local d = at // DAY
	if not firstDay[id] then firstDay[id] = d; day(d).new[id] = true end
	day(d).active[id] = true
	day(d).j5[(at % DAY) // 300 + 1] += 1
	day(d).seen[id] = day(d).seen[id] or at -- première présence du jour, pour les comptes par heure
	-- durée : beaucoup de courtes, quelques longues
	local r = rand()
	local length = if r < 0.2 then 5 + rand() * 50 elseif r < 0.75 then 60 + rand() * 600 else 600 + rand() * 5400
	if rand() < 0.04 then
		task.spawn(function()
			task.wait(length * 0.5)
			local item = ITEMS[math.floor(rand() * #ITEMS) + 1]
			if rand() < 0.3 then -- fenêtre fermée sans acheter : rien ne doit être noté
				if item.kind == "pass" then srv.pass.fire(p, item.id, false) else srv.product.fire(id, item.id, false) end
			end
			realTable.insert(bought, { t = math.floor(clock), k = item.kind, id = item.id, p = item.price, r = math.max(300, levelOf(id)) / 1000 })
			if item.kind == "pass" then srv.pass.fire(p, item.id, true) else srv.product.fire(id, item.id, true) end
			day(math.floor(clock) // DAY).pay[id] = true
		end)
	end
	task.spawn(function()
		task.wait(length)
		if not srv.list[p] then return end
		srv.list[p] = nil
		online[id] = nil
		srv.left.fire(p)
		local stop = math.floor(clock)
		local e = day(stop // DAY)
		e.s += 1; e.sd += stop - at; realTable.insert(e.dur, stop - at)
		e.l5[(stop % DAY) // 300 + 1] += 1
		for x = at // 300, stop // 300 do -- temps passé dans chaque tranche de 5 minutes
			local z = day(x * 300 // DAY).p5
			z[x % 288 + 1] += math.max(0, math.min(stop, (x + 1) * 300) - math.max(at, x * 300))
		end
		if firstDay[id] == d and day(d).new[id] == true and stop - at < 60 then day(stop // DAY).b += 1 end
		if day(d).new[id] then day(d).new[id] = "vu" end -- seule la première session compte pour le rebond
		for x = d, stop // DAY do
			local from, to = math.max(at, x * DAY), math.min(stop, (x + 1) * DAY)
			day(x).pt += math.max(0, to - from)
			day(x).active[id] = true
			if x > d then day(x).seen[id] = x * DAY end
		end
	end)
end

-- Arrivées : 4 jours, une toutes les ~45 s, un tiers de joueurs déjà venus.
task.spawn(function()
	local nextId = 1000
	while clock < T0 + 4.4 * DAY do
		if rand() < 0.35 and nextId > 1010 then join(1000 + math.floor(rand() * (nextId - 1000))) else join(nextId); nextId += 1 end
		task.wait(15 + rand() * 60)
	end
end)
-- Un serveur ferme puis un autre ouvre, toutes les 5 heures (sans joueurs dedans).
task.spawn(function()
	while clock < T0 + 4.3 * DAY do
		task.wait(5 * 3600)
		local old = realTable.remove(servers, 1)
		realTable.insert(servers, startServer())
		task.spawn(function() while next(old.list) do task.wait(30) end; old.close(); old.dead = true end)
	end
end)

local guard = 0
while #queue > 0 and clock < T0 + 4.6 * DAY do
	local best = 1
	for i = 2, #queue do if queue[i].at < queue[best].at then best = i end end
	local item = queue[best]
	queue[best] = queue[#queue]; queue[#queue] = nil
	clock = math.max(clock, item.at)
	resume(item.co, table.unpack(item.args))
	guard += 1
end

local function json(v)
	if type(v) ~= "table" then return if type(v) == "string" then '"' .. v .. '"' else tostring(v) end
	if #v > 0 then local o = {} for _, x in v do realTable.insert(o, json(x)) end return "[" .. realTable.concat(o, ",") .. "]" end
	local o = {} for k, x in v do realTable.insert(o, '"' .. tostring(k) .. '":' .. json(x)) end return "{" .. realTable.concat(o, ",") .. "}"
end
local function count(t) local n = 0 for _ in t do n += 1 end return n end
local flat = {}
for d, e in truth do
	local back = {}
	for n = 1, 4 do local c = 0; for id in e.active do if firstDay[id] == d - n then c += 1 end end; back[n] = c end
	local hn, hw, h1 = realTable.create(24, 0), realTable.create(24, 0), realTable.create(24, 0)
	for id, at in e.seen do
		local h = (at % DAY) // 3600 + 1
		hn[h] += 1
		if firstDay[id] == d then hw[h] += 1 elseif firstDay[id] == d - 1 then h1[h] += 1 end
	end
	flat[d] = { j5 = e.j5, l5 = e.l5, p5 = e.p5, hn = hn, hw = hw, h1 = h1, n = count(e.active), nw = count(e.new), s = e.s, sd = e.sd, pt = e.pt, b = e.b, pay = count(e.pay), back = back, dur = e.dur }
end
print(json({ jours = maps.MesStatsJours, direct = maps.MesStatsLive, achats = maps.MesStatsAchats, vendus = bought, infos = asked, fin = math.floor(clock), verite = flat, etapes = guard, echecs = failures, ecritures = writes }))
