Installe dans le jeu le script de mesure ci-dessous, puis publie. C'est le même script pour tous nos jeux, à mettre une seule fois par jeu.

1. Regarde d'abord s'il est déjà là. S'il y a un script « MesStats » (un collègue l'a peut-être installé), remplace son contenu au lieu d'en ajouter un deuxième. S'il y a un ancien « MesStatsLive » ou un petit « MesStatsAchats », supprime-le : ce script fait déjà leur travail.
2. Mets-le en script serveur dans ServerScriptService, sous le nom « MesStats », en dehors du dossier des services (projet roblox-ts : src/server/MesStats.server.luau, copié tel quel).
3. Adapte une seule fonction, firstVisit : elle renvoie le moment de la toute première visite du joueur d'après la sauvegarde de ce jeu. Avec ProfileStore : attendre que le profil du joueur soit chargé (20 secondes au plus), puis renvoyer profile.FirstSessionTime ; nil si le joueur est parti avant. Si firstVisit était déjà adaptée, garde-la telle quelle.
4. Ne change rien d'autre : l'application lit exactement ces noms et ces champs. Ne touche à aucun autre système.
5. Publie, puis contrôle que le script est dans la version PUBLIÉE et pas seulement dans ta copie de travail : ServerScriptService doit contenir « MesStats » dans la place ouverte dans Studio. Donne-moi le numéro de version publié.
6. Redémarre les serveurs : ceux qui tournent encore gardent l'ancien code. Dis-moi ensuite si le script tourne sans erreur dans une vraie partie (il ne fait rien en test Studio).
