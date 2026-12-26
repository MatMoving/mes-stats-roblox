--!strict
-- MesStats 2 — compte ce qui se passe dans le jeu, pour l'application Mes Stats.
--
-- À placer dans ServerScriptService. Trois choses, et rien d'autre :
--   1. toutes les 20 secondes : l'état de ce serveur        (MemoryStore « MesStatsLive »)
--   2. toutes les 2 minutes : les totaux de la journée UTC  (MemoryStore « MesStatsJours »)
--   3. par joueur : son premier et son dernier jour de jeu  (DataStore « MesStatsJoueurs », clé u{UserId})
-- Aucune requête HTTP, aucun pseudo, rien en test Studio.

local DataStoreService = game:GetService("DataStoreService")
local MarketplaceService = game:GetService("MarketplaceService")
local MemoryStoreService = game:GetService("MemoryStoreService")
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local Stats = game:GetService("Stats")

if RunService:IsStudio() then
	return
end

-- À ADAPTER au système de sauvegarde du jeu : renvoie le moment (os.time) de la toute première
-- visite de ce joueur, ou nil si le jeu ne le connaît pas. Sans ça, les joueurs venus avant
-- l'installation de ce script seraient comptés comme « nouveaux ». La fonction peut attendre.
-- Avec ProfileStore ou ProfileService : attendre le profil du joueur, puis renvoyer profile.FirstSessionTime.
local function firstVisit(_player: Player): number?
	return nil
end

local DAY = 86400
local TICK = 20 -- secondes entre deux états du serveur
local FLUSH = 120 -- secondes entre deux envois des totaux
local LIVE_TTL = 90 -- durée de vie de l'état d'un serveur
local DAY_TTL = 16 * DAY -- durée de vie des totaux d'une journée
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
local ended: { { t: number, d: number } } = {} -- sessions finies récemment sur ce serveur
local joins: { number } = {}
local leaves: { number } = {}
local started = os.time()
local currentDay = started // DAY

local function zeros(n: number): { number }
	return table.create(n, 0)
end

-- n joueurs · nw nouveaux · s sessions finies · sd leur durée totale · pt temps de jeu · b nouveaux partis avant 1 min
-- pay acheteurs · r retours après 1 à 14 jours · r30 après 30 jours · h durées par tranche · hp temps de jeu par heure · hj arrivées par heure
local function newTotals(): Totals
	return {
		n = 0, nw = 0, s = 0, sd = 0, pt = 0, b = 0, pay = 0, r30 = 0,
		r = zeros(14), h = zeros(#EDGES + 1), hp = zeros(24), hj = zeros(24),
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
	t.n += 1
	if firstDay == day then
		t.nw += 1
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
				merged.v = 2
				merged.t0 = math.min(merged.t0 or started, started)
				merged.t1 = math.max(merged.t1 or 0, now)
				return merged
			end, DAY_TTL)
		end)
		if not ok then
			pending[day] = add(totals(day), t)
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
	for _, e in ended do
		if e.t >= now - RECENT then
			table.insert(recent, e)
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
			v = 2,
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
