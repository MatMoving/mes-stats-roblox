Une note sur 100 dit si un jeu a du potentiel, et tes pubs s'affichent directement dans l'application.

**Nouveau**

- **La note de potentiel**, tout en haut du Résumé : une note sur 100 avec sa couleur, un mot (de « Nul » à « Énorme potentiel »), pourquoi, et la première chose à améliorer. Elle regarde le temps de jeu, les retours du lendemain et de la semaine, les départs avant 1 minute, les clics, l'argent et les amis, face aux jeux du même genre.
- **Le test de pub de 3 jours** : l'application suit le test et répond « Continue les pubs », « Corrige, puis relance 3 jours » ou « Arrête les pubs », en disant à quel point c'est sûr.
- **Le détail de la note** : chaque sujet, la courbe des joueurs qui restent minute par minute, l'étape de funnel qui bloque, l'appareil qui décroche, la note jour par jour et ta niche sur Roblox. Un bouton copie le tout pour ton IA.
- **Un écran Pubs** : dépenses, impressions, clics, CTR, joueurs ramenés et prix d'un joueur ; chaque campagne avec son budget et son état ; **chaque miniature avec son image, son CTR et ce qu'elle a coûté**. L'application dit quelle miniature gagne, et quand il est trop tôt pour le savoir.
- **La première ouverture** mène tout droit à la page des clés de Roblox, avec les trois droits déjà choisis. L'application vérifie ensuite la clé et nomme exactement le droit qui manque.

**Mieux**

- La place face aux autres jeux est plus juste : comparée à neuf places données par Roblox, elle se trompe de 4 points en moyenne au lieu de 7. Les chiffres sous le milieu baissent un peu, l'ancien calcul les flattait.
- Le chiffre du jour des pubs se compare à hier **à la même heure**.
- Les très petits écrans n'ont plus de texte coupé.

**Corrigé**

- Le guide demandait « memory-store » sans dire lequel. Le bon droit est `memory-store.sorted-map:read` ; les autres droits « memory-store » ne servent à rien ici.

**À faire une fois** : pour voir le nom et les images de tes campagnes, ajoute le droit `ad.campaign:read` à ta clé. Réglages → Clé API → « Voir ses droits » montre comment. N'ajoute jamais `ad.campaign:write`, qui permet de créer des pubs avec ton argent.

**Tes données restent** : le compte, la clé, les jeux et les journées déjà comptées sont gardés. Le script de ton jeu ne change pas.

**Installer**

- **Windows** : télécharge `MesStats-Setup-1.1.2.exe` et lance-le, il remplace l'ancienne version. Si Windows affiche « Windows a protégé votre ordinateur » : « Informations complémentaires », puis « Exécuter quand même ».
- **Android** : télécharge `MesStats-1.1.2.apk` et ouvre-le, il s'installe par-dessus la 1.1.1.
