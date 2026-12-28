--!strict
-- MesStats 4 — compte ce qui se passe dans le jeu, pour l'application Mes Stats.
--
-- À placer dans ServerScriptService. Quatre choses, et rien d'autre :
--   1. toutes les 20 secondes : l'état de ce serveur        (MemoryStore « MesStatsLive »)
--   2. chaque minute : les totaux de la journée UTC et sa courbe, par 5 minutes (MemoryStore « MesStatsJours »)
--   3. par joueur : son premier et son dernier jour de jeu  (DataStore « MesStatsJoueurs », clé u{UserId})
--   4. à chaque achat : son nom, son prix et l'heure        (MemoryStore « MesStatsAchats », les 40 derniers)
-- Aucune requête HTTP, aucun pseudo, rien en test Studio.

local DataStoreService = game:GetService("DataStoreService")
local MarketplaceService = game:GetService("MarketplaceService")
local MemoryStoreService = game:GetService("MemoryStoreService")
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local Stats = game:GetService("Stats")

if RunService:IsStudio() or _G.MesStats then
	return -- déjà lancé : une seule copie compte, même si le script est installé deux fois
end
_G.MesStats = true

-- À ADAPTER au système de sauvegarde du jeu : renvoie le moment (os.time) de la toute première
-- visite de ce joueur, ou nil si le jeu ne le connaît pas. Sans ça, les joueurs venus avant
-- l'installation de ce script seraient comptés comme « nouveaux ». La fonction peut attendre.
-- Avec ProfileStore ou ProfileService : attendre le profil du joueur, puis renvoyer profile.FirstSessionTime.
local function firstVisit(_player: Player): number?
	return nil
end

local DAY = 86400
local TICK = 20 -- secondes entre deux états du serveur
local FLUSH = 60 -- secondes entre deux envois des totaux
local LIVE_TTL = 90 -- durée de vie de l'état d'un serveur
local DAY_TTL = 16 * DAY -- durée de vie des totaux d'une journée
local SLOT = 300 -- la courbe de la journée avance par pas de 5 minutes…
local CURVE_TTL = 3 * DAY -- … et reste trois jours
local RECENT = 30 * 60 -- fenêtre de la « session médiane » en direct

-- Bornes (en secondes) des tranches de durée de session. L'application a la même liste.
local EDGES = {
	15, 30, 45, 60, 90, 120, 150, 180, 240, 300, 360, 420,
	480, 600, 720, 900, 1200, 1500, 1800, 2400, 3600, 5400, 7200, 10800,
}

local live = MemoryStoreService:GetSortedMap("MesStatsLive")
local days = MemoryStoreService:GetSortedMap("MesStatsJours")
local known = DataStoreService:GetDataStore("MesStatsJoueurs")

type Totals = { [string]: any }
type Session = { start: number, mark: number, day: number, first: boolean, paid: number, stop: number? }

local sessions: { [Player]: Session } = {}
local pending: { [number]: Totals } = {} -- totaux pas encore envoyés, par jour
local curves: { [number]: Totals } = {} -- morceaux de courbe pas encore envoyés, par jour
local ended: { { t: number, d: number } } = {} -- sessions finies récemment sur ce serveur
local joins: { number } = {}
local leaves: { number } = {}
local started = os.time()
local currentDay = started // DAY

local function zeros(n: number): { number }
	return table.create(n, 0)
end

-- n joueurs · nw nouveaux · s sessions finies · sd leur durée totale · pt temps de jeu · b nouveaux partis avant 1 min
-- pay acheteurs · r retours après 1 à 14 jours · r30 après 30 jours · h durées par tranche
-- par heure (UTC) : hp temps de jeu · hj arrivées · hn joueurs vus pour la première fois du jour · hw dont nouveaux · h1 et h7 dont retours après 1 et 7 jours
local function newTotals(): Totals
	return {
		n = 0, nw = 0, s = 0, sd = 0, pt = 0, b = 0, pay = 0, r30 = 0,
		r = zeros(14), h = zeros(#EDGES + 1), hp = zeros(24), hj = zeros(24),
		hn = zeros(24), hw = zeros(24), h1 = zeros(24), h7 = zeros(24),
	}
end

local function totals(day: number): Totals
	local t = pending[day]
	if not t then
		t = newTotals()
		pending[day] = t
	end
	return t
end

-- par tranche de 5 minutes (UTC) : j arrivées · l départs · p secondes jouées (divisées par 300 : joueurs présents en moyenne)
local function newCurve(): Totals
	return { j = zeros(DAY // SLOT), l = zeros(DAY // SLOT), p = zeros(DAY // SLOT) }
end

local function plot(field: string, now: number, amount: number)
	local day = now // DAY
	local c = curves[day]
	if not c then
		c = newCurve()
		curves[day] = c
	end
	c[field][(now % DAY) // SLOT + 1] += amount
end

local function add(into: Totals, from: Totals): Totals
	for key, value in from do
		if type(value) == "table" then
			local list = into[key] or {}
			for i, v in value do
				list[i] = (list[i] or 0) + v
			end
			into[key] = list
		elseif key ~= "v" and key ~= "t0" and key ~= "t1" then
			into[key] = (into[key] or 0) + value
		end
	end
	return into
end

-- Essaie plusieurs fois, en attendant un peu plus à chaque échec.
local function retry(times: number, fn: () -> ()): boolean
	for attempt = 1, times do
		if pcall(fn) then
			return true
		end
		if attempt < times then
			task.wait(2 ^ (attempt - 1) + math.random())
		end
	end
	return false
end

-- Compte ce joueur pour la journée, une seule fois par jour, tous serveurs confondus.
local function countPlayer(player: Player, session: Session, day: number)
	session.day = day
	local ok, first = pcall(firstVisit, player)
	local knownDay = if ok and first then math.min(first // DAY, day) else day
	local already, firstDay = false, day
	local saved = retry(5, function()
		known:UpdateAsync("u" .. player.UserId, function(old: any)
			already, firstDay = false, knownDay
			if old then
				firstDay = math.min(old.f or knownDay, knownDay)
				if (old.l or 0) >= day then
					already = true
					return nil :: any -- déjà compté aujourd'hui : rien à écrire
				end
			end
			return { f = firstDay, l = day, p = old and old.p }, { player.UserId }
		end)
	end)
	if not saved or already then
		return
	end
	local t = totals(day)
	local hour = (math.max(session.start, day * DAY) % DAY) // 3600 + 1
	t.n += 1
	t.hn[hour] += 1
	if firstDay == day then
		t.nw += 1
		t.hw[hour] += 1
		session.first = true
		if session.stop and session.stop - session.start < 60 then
			t.b += 1 -- parti avant même la réponse du DataStore
		end
	else
		local age = day - firstDay
		if age <= 14 then
			t.r[age] += 1
		elseif age == 30 then
			t.r30 += 1
		end
		if age == 1 then
			t.h1[hour] += 1
		elseif age == 7 then
			t.h7[hour] += 1
		end
	end
end

-- Compte cet acheteur pour la journée, une seule fois par jour.
local function countPayer(player: Player)
	local session = sessions[player]
	local day = os.time() // DAY
	if not session or session.paid == day then
		return
	end
	session.paid = day
	local already = false
	local saved = retry(5, function()
		known:UpdateAsync("u" .. player.UserId, function(old: any)
			already = old ~= nil and old.p == day
			if already then
				return nil :: any
			end
			local record = old or { f = day }
			return { f = record.f, l = record.l, p = day }, { player.UserId }
		end)
	end)
	if saved and not already then
		totals(day).pay += 1
	end
end

-- Ajoute au jour et à l'heure en cours le temps passé depuis le dernier passage.
local function addPlaytime(session: Session, now: number)
	local spent = now - session.mark
	session.mark = now
	if spent <= 0 then
		return
	end
	local t = totals(now // DAY)
	t.pt += spent
	t.hp[(now % DAY) // 3600 + 1] += spent
	plot("p", now, spent)
end

local function onJoin(player: Player)
	if sessions[player] then
		return
	end
	local now = os.time()
	local session: Session = { start = now, mark = now, day = 0, first = false, paid = 0 }
	sessions[player] = session
	table.insert(joins, now)
	totals(now // DAY).hj[(now % DAY) // 3600 + 1] += 1
	plot("j", now, 1)
	countPlayer(player, session, now // DAY)
end

local function onLeave(player: Player)
	local session = sessions[player]
	if not session then
		return
	end
	sessions[player] = nil
	local now = os.time()
	session.stop = now
	addPlaytime(session, now)
	local duration = now - session.start
	local t = totals(now // DAY)
	t.s += 1
	t.sd += duration
	local slot = #EDGES + 1
	for i, edge in EDGES do
		if duration < edge then
			slot = i
			break
		end
	end
	t.h[slot] += 1
	if session.first and duration < 60 then
		t.b += 1
	end
	plot("l", now, 1)
	table.insert(leaves, now)
	table.insert(ended, { t = now, d = duration })
end

-- Envoie les totaux en attente. Ce qui n'a pas pu partir est gardé pour la fois suivante.
local function flush(times: number?)
	local batch = pending
	pending = {}
	for day, t in batch do
		local now = os.time()
		local ok = retry(times or 2, function()
			days:UpdateAsync(tostring(day), function(old: any)
				local merged = add(old or newTotals(), t)
				merged.v = 3
				merged.t0 = math.min(merged.t0 or started, started)
				merged.t1 = math.max(merged.t1 or 0, now)
				return merged
			end, DAY_TTL)
		end)
		if not ok then
			pending[day] = add(totals(day), t)
		end
	end
	local parts = curves
	curves = {}
	for day, c in parts do
		local ok = retry(times or 2, function()
			days:UpdateAsync(day .. "c", function(old: any)
				local merged = add(old or newCurve(), c)
				merged.t0 = math.min(merged.t0 or started, started)
				merged.t1 = math.max(merged.t1 or 0, os.time())
				return merged
			end, CURVE_TTL)
		end)
		if not ok then
			curves[day] = add(curves[day] or newCurve(), c)
		end
	end
end

local function keepSince(list: { number }, since: number): { number }
	local kept = {}
	for _, t in list do
		if t >= since then
			table.insert(kept, t)
		end
	end
	return kept
end

local frames, elapsed = 0, 0
RunService.Heartbeat:Connect(function(dt)
	frames += 1
	elapsed += dt
end)

-- Publie l'état de ce serveur.
local function publish()
	local now = os.time()
	joins, leaves = keepSince(joins, now - 60), keepSince(leaves, now - 60)
	local recent, finished = {}, {}
	local shortest: number?, longest: number? = nil, nil
	for _, e in ended do
		if e.t >= now - RECENT then
			table.insert(recent, e)
			shortest = math.min(shortest or e.d, e.d)
			longest = math.max(longest or e.d, e.d)
		end
	end
	ended = recent
	for i = math.max(1, #recent - 39), #recent do -- les 40 dernières suffisent
		table.insert(finished, recent[i].d)
	end
	local current = {}
	for _, session in sessions do
		if #current < 60 then
			table.insert(current, now - session.start)
		end
	end
	local fps = if elapsed > 0 then frames / elapsed else 60
	frames, elapsed = 0, 0
	pcall(function()
		live:SetAsync(game.JobId, {
			v = 4,
			t = now,
			players = #Players:GetPlayers(),
			max = Players.MaxPlayers,
			fps = math.round(fps * 10) / 10,
			mem = math.round(Stats:GetTotalMemoryUsageMb()),
			joins = #joins,
			leaves = #leaves,
			up = now - started,
			place = game.PlaceId,
			ver = game.PlaceVersion,
			fin = finished, -- durées des sessions finies depuis 30 min
			lo = shortest, -- la plus courte et la plus longue
			hi = longest,
			cur = current, -- temps déjà passé par les joueurs présents
		}, LIVE_TTL)
	end)
end

-- Minuit UTC : les joueurs déjà là comptent aussi pour la nouvelle journée.
local function newDay(day: number)
	currentDay = day
	for player, session in sessions do
		if session.day < day then
			task.spawn(countPlayer, player, session, day)
		end
	end
	task.spawn(flush)
end

Players.PlayerAdded:Connect(onJoin)
Players.PlayerRemoving:Connect(onLeave)
for _, player in Players:GetPlayers() do
	task.spawn(onJoin, player)
end

MarketplaceService.PromptGamePassPurchaseFinished:Connect(function(player, _, bought)
	if bought and player:IsA("Player") then
		countPayer(player)
	end
end)
MarketplaceService.PromptProductPurchaseFinished:Connect(function(userId, _, bought)
	local player = if bought then Players:GetPlayerByUserId(userId) else nil
	if player then
		countPayer(player)
	end
end)

task.spawn(function()
	local lastFlush = os.clock()
	while true do
		local now = os.time()
		for _, session in sessions do
			addPlaytime(session, now)
		end
		if now // DAY ~= currentDay then
			newDay(now // DAY)
		end
		publish()
		if os.clock() - lastFlush >= FLUSH then
			lastFlush = os.clock()
			task.spawn(flush)
		end
		task.wait(TICK)
	end
end)

game:BindToClose(function()
	for player in table.clone(sessions) do
		onLeave(player)
	end
	pcall(function()
		live:RemoveAsync(game.JobId)
	end)
	flush(4)
end)

-- ---------- Achats ----------
-- Note chaque achat fait dans le jeu, pour la liste et les notifications de l'application. Aucun pseudo.
-- Ce code regarde seulement les ventes passer : il ne donne rien au joueur et ne touche pas à ProcessReceipt.
local function watchSales()
	local KEEP = 40 -- achats gardés : les plus récents
	local SALES_TTL = 30 * 86400 -- durée de vie de la liste
	local ALIVE = 300 -- secondes entre deux signes de vie : l'application sait que les achats sont suivis, même sans vente
	local BURST = 30 -- achats notés au plus par serveur et par minute : un tricheur peut en inventer

	local sales = MemoryStoreService:GetSortedMap("MesStatsAchats")
	local infos: { [string]: { name: string, price: number?, at: number } } = {} -- noms et prix déjà demandés
	local made, busy, minute, noted = 0, 0, 0, 0

	-- Nom et prix affiché d'un pass ou d'un produit, redemandés au bout de dix minutes.
	local function about(kind: string, id: number): (string?, number?)
		local key = kind .. id
		local info = infos[key]
		if not info or os.clock() - info.at > 600 then
			retry(3, function()
				local found = MarketplaceService:GetProductInfoAsync(id, if kind == "pass" then Enum.InfoType.GamePass else Enum.InfoType.Product)
				local name = tostring(found.Name)
				local cut = utf8.offset(name, 61) -- 60 lettres au plus, sans en couper une en deux
				info = { name = if cut then string.sub(name, 1, cut - 1) else name, price = found.PriceInRobux, at = os.clock() }
				infos[key] = info
			end)
		end
		if info then
			return info.name, info.price
		end
		return nil, nil
	end

	-- Dans certains pays, Roblox baisse les prix tout seul, jusqu'à 30 % du prix affiché. Part que ce joueur paie sans doute, ou nil si c'est tout.
	local function share(userId: number): number?
		local part: number? = nil
		retry(2, function()
			local level = MarketplaceService:GetUsersPriceLevelsAsync({ userId })[1].PriceLevel
			part = if level < 1000 then math.clamp(level / 1000, 0.3, 1) else nil
		end)
		return part
	end

	-- u numéro unique · t moment · k pass ou produit · id son numéro · n son nom · p son prix affiché, en Robux · r la part sans doute payée
	local function sold(userId: number, kind: string, id: number)
		local now = os.time()
		if now // 60 ~= minute then
			minute, noted = now // 60, 0
		end
		if noted >= BURST then
			return
		end
		noted += 1
		made += 1
		busy += 1
		local sale: { [string]: any } = { u = string.sub(game.JobId, 1, 8) .. "-" .. made, t = now, k = kind, id = id }
		sale.n, sale.p = about(kind, id)
		sale.r = share(userId)
		retry(6, function()
			sales:UpdateAsync("liste", function(old: any)
				local list = if old then old.l else {}
				for _, other in list do
					if other.u == sale.u then
						return nil :: any -- déjà noté : seule la réponse s'était perdue
					end
				end
				table.insert(list, sale)
				if #list > KEEP then
					table.remove(list, 1)
				end
				return { v = 1, l = list }
			end, SALES_TTL)
		end)
		busy -= 1
	end

	MarketplaceService.PromptGamePassPurchaseFinished:Connect(function(player, passId, bought)
		if bought and player:IsA("Player") then
			sold(player.UserId, "pass", passId)
		end
	end)
	MarketplaceService.PromptProductPurchaseFinished:Connect(function(userId, productId, bought)
		if bought then
			sold(userId, "produit", productId)
		end
	end)
	task.spawn(function()
		while true do
			retry(3, function()
				sales:SetAsync("signe", { v = 1, t = os.time() }, SALES_TTL)
			end)
			task.wait(ALIVE)
		end
	end)
	game:BindToClose(function() -- le serveur ferme : on laisse partir les derniers achats
		local limit = os.clock() + 20
		while busy > 0 and os.clock() < limit do
			task.wait(0.5)
		end
	end)
end
-- Le script « MesStats » et le petit script « MesStatsAchats » contiennent tous les deux ce code : un seul s'en charge.
if not _G.MesStatsAchats then
	_G.MesStatsAchats = true
	watchSales()
end
