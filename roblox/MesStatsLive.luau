-- MesStatsLive : publie l'état de ce serveur dans MemoryStore toutes les 20 secondes.
local MemoryStoreService = game:GetService("MemoryStoreService")
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")

if RunService:IsStudio() then return end -- rien en test Studio

local map = MemoryStoreService:GetSortedMap("MesStatsLive")
local INTERVAL, TTL = 20, 90
local key = game.JobId
local started = os.time()
local joins, leaves = {}, {}   -- heures des arrivées et départs (dernière minute)
local frames, elapsed = 0, 0

Players.PlayerAdded:Connect(function() table.insert(joins, os.clock()) end)
Players.PlayerRemoving:Connect(function() table.insert(leaves, os.clock()) end)
RunService.Heartbeat:Connect(function(dt) frames += 1; elapsed += dt end)

local function lastMinute(list)
	local now, kept = os.clock(), {}
	for _, t in list do if now - t <= 60 then table.insert(kept, t) end end
	return kept
end

local function publish()
	joins, leaves = lastMinute(joins), lastMinute(leaves)
	local fps = if elapsed > 0 then frames / elapsed else 60
	frames, elapsed = 0, 0
	local value = {
		t = os.time(), players = #Players:GetPlayers(), max = Players.MaxPlayers,
		fps = math.floor(fps * 10) / 10, joins = #joins, leaves = #leaves,
		up = os.time() - started, place = game.PlaceId, ver = game.PlaceVersion,
	}
	pcall(function() map:SetAsync(key, value, TTL) end)
end

task.spawn(function()
	while true do publish(); task.wait(INTERVAL) end
end)
game:BindToClose(function() pcall(function() map:RemoveAsync(key) end) end)
