--!strict
-- MesStatsAchats 1 — prévient l'application Mes Stats à chaque achat fait dans le jeu.
--
-- Petit script à AJOUTER à côté de « MesStats » quand celui-ci est en version 3 ou moins. La version 4 le contient déjà.
-- À placer dans ServerScriptService. Il écrit seulement dans la MemoryStore « MesStatsAchats » : les 40 derniers achats,
-- avec leur nom, leur prix et l'heure. Aucune requête HTTP, aucun pseudo, rien en test Studio.

local MarketplaceService = game:GetService("MarketplaceService")
local MemoryStoreService = game:GetService("MemoryStoreService")
local RunService = game:GetService("RunService")

if RunService:IsStudio() then
	return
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
