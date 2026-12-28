# Mes Stats

Les statistiques de tes jeux Roblox, sur Windows et Android : une note de potentiel sur 100, le direct, la journée calculée au fur et à mesure et la prévision du soir, tes pubs miniature par miniature, les funnels, tes ventes et tes récompenses créateur, ta place face aux autres jeux, du rouge au vert foncé, et une notification à chaque achat.

- **Télécharger** : [dernière version](https://github.com/MatMoving/mes-stats-roblox/releases/latest) · [page de téléchargement](https://matmoving.github.io/mes-stats-roblox/)
- Aucun serveur, aucun compte en ligne : l'application lit tes chiffres directement chez Roblox, avec **ta** clé API.
- Pour regarder avant de s'inscrire : « Voir une démonstration » sur l'écran de bienvenue (jeux et chiffres inventés).

![Écran Résumé, avec les chiffres inventés de la démonstration](site/apercu-pc.jpg)

## Démarrer

1. Installe l'application et écris ton nom. C'est ton compte ; il reste sur ton appareil.
2. Crée **ta** clé API Roblox, en lecture seule. Le bouton « Créer ma clé sur Roblox » ouvre la page des clés avec les trois droits déjà choisis ([le même lien ici](https://create.roblox.com/dashboard/credentials?prefill=1&scope=universe.analytics%3A*%3Aread&scope=memory-store.sorted-map%3A*%3Aread&scope=ad.campaign%3A*%3Aread)). Donne-lui un nom, touche « Créer », copie-la tout de suite : Roblox ne la montre qu'une fois. Pas de restriction d'adresse IP.

   | Système | Droit à cocher | Ce qu'il donne |
   |---|---|---|
   | `universe-analytics` | `universe.analytics:read` | Les statistiques, et la place face aux autres jeux |
   | `memory-stores` | `memory-store.sorted-map:read` | Le direct, le calcul de la journée et les achats. Pas `hash-map`, ni `flush`, ni `get` |
   | `ad` | `ad.campaign:read` | Le nom, le budget et les miniatures des campagnes. Jamais `write` : il permet de créer des pubs avec ton argent |

   Une clé qui a déjà d'autres droits marche aussi : l'application vérifie et nomme ce qui manque.
3. Choisis tes jeux : l'application trouve toute seule ceux que ta clé peut lire (les tiens, et ceux des groupes où tu as un rôle). Tu peux aussi coller un lien.
4. Relie ton jeu : l'écran « Relier mon jeu » donne un texte à coller à ton IA. Il installe le script [`roblox/MesStats.server.luau`](roblox/MesStats.server.luau), puis l'écran vérifie chaque maillon.

### Être prévenu à chaque achat

Réglages → **Notifications d'achat**, sur chaque appareil où tu les veux. La notification donne ta part (70 % du prix), l'article, le jeu et le prix payé ; la toucher ouvre les ventes du jeu.

- **Dans le jeu** : le script complet (version 4) note chaque passe et chaque produit acheté. Un jeu qui a déjà un script plus ancien peut le garder et recevoir seulement [`roblox/MesStatsAchats.server.luau`](roblox/MesStatsAchats.server.luau) : « Relier mon jeu » regarde ce qui manque et donne le bon texte pour ton IA. Avec les deux, chaque achat n'est noté qu'une fois.
- **Windows** : une vérification toutes les 15 secondes. Tant que les notifications sont activées, fermer la fenêtre laisse l'application près de l'horloge, sans moteur d'affichage. « Démarrer avec Windows » la lance sans fenêtre.
- **Android** : une vérification toutes les 30 secondes écran allumé, toutes les 2 minutes écran éteint, toutes les 5 minutes en économie d'énergie. Android exige pour cela une petite notification permanente ; tu peux la masquer en restant appuyé dessus.
- **Ce qu'un script ne voit pas** : les passes achetées sur la page du jeu, les serveurs privés et les abonnements. Quand Roblox baisse le prix dans le pays du joueur, le montant est une estimation, marquée « ≈ ».
- Aucun serveur entre les deux : l'application relit la liste chez Roblox avec ta clé. Les achats faits avant d'activer les notifications ne sont pas annoncés.

### Ranger l'application à sa façon

Réglages → **Organise ton appli** : glisse les trois traits pour changer l'ordre des écrans, des cartes d'un écran (touche le nom de l'écran pour les voir) ou des jeux ; l'interrupteur cache un écran ou une carte. Toucher la moitié haute ou basse des trois traits déplace d'une place, et les flèches du clavier aussi. Le premier écran est celui qui s'ouvre quand on choisit un jeu ; sur téléphone, les quatre premiers sont dans la barre du bas. « Tout remettre comme au départ » annule tout.

Réglages → **Apparence** : huit couleurs ou n'importe quelle teinte, trois fonds (marron, noir, assorti à la couleur), animations, écran d'ouverture et vitesse de lecture du direct.

Au clavier : F5 (actualiser), Ctrl + 1 à 9 (ouvrir un écran), ← → (changer de jour dans le Résumé), Ctrl + , (réglages), Échap (revenir).

### À plusieurs sur un même jeu

Le script est le même pour tous les jeux et s'installe **une seule fois par jeu**. Un collègue n'a besoin que de l'application, d'une clé API **qu'il crée lui-même** et d'un rôle dans le groupe qui donne accès aux statistiques : il voit le même direct. Une clé ne se donne à personne, pas même à celui qui t'a passé l'application : elle reste sur l'appareil, et [Roblox interdit d'en demander une à quelqu'un d'autre](https://en.help.roblox.com/hc/en-us/articles/37924211313044-Creator-Third-Party-App-Policy). « Relier mon jeu » → « Inviter un collègue » donne le message à lui envoyer. Si le script est installé deux fois, une seule copie compte.

### Vérifier le script sans aucun joueur

Un serveur déjà ouvert garde l'ancien code : après une publication, rien n'arrive tant qu'un nouveau serveur n'a pas démarré. « Relier mon jeu » → « Tester sans joueur » demande à Roblox de charger la dernière version du jeu à vide, et regarde si le script y est. Ce test est facultatif et demande un droit de plus sur la clé : `universe.place.luau-execution-session:write`, dans le système `luau-execution-sessions`. Ce droit permet de lancer du code dans le jeu ; ne l'ajoute que si tu veux ce test, et ne partage jamais la clé.

### Le même compte sur ton téléphone et ton PC

Réglages → **Transférer ce compte** : choisis un code secret, copie le code, colle-le sur l'autre appareil (« J'ai déjà un compte ailleurs »). Le code est chiffré avec ton code secret. Les réglages modifiés plus tard ne se recopient pas tout seuls.

### Mettre à jour

Rien à désinstaller : le compte, la clé, les réglages et les chiffres gardés sont dans un dossier à part, que la mise à jour ne touche pas.

- **Windows** : quand une version est prête, le bouton « Mettre à jour » (en haut de l'écran, ou dans Réglages) télécharge l'installateur sur ce dépôt, vérifie sa taille et son empreinte SHA-256, puis ferme et rouvre l'application. Ouvrir soi-même un nouvel installateur marche aussi : il remplace l'ancienne version sans poser de question.
- **Android** : « Télécharger », puis ouvre le fichier : il s'installe par-dessus.

## Comment les chiffres sont calculés

Chez Roblox, une journée va de minuit à minuit UTC : elle se termine à 1 h du matin en France l'hiver, 2 h l'été.

| Moment | Ce que montre l'application | Étiquette |
|---|---|---|
| Pendant la journée | Ce que le script a déjà compté, mis à jour en continu ; en pointillé, où la journée finira sans doute | En direct, Prévu |
| Après minuit UTC | Le calcul de la journée entière, figé | Appli |
| Le lendemain, souvent vers 18 h en France | Les chiffres publiés par Roblox, en grand ; dessous, en petit, ce que l'application avait calculé et l'écart | Roblox |

- Le script compte dans la mémoire du jeu (MemoryStore) : joueurs différents, nouveaux, durée de chaque session, retours, acheteurs. Les totaux y restent 16 jours et la courbe de la journée 3 jours. Le comptage continue quand l'application est fermée et le PC éteint.
- Le jour où le script arrive dans le jeu, il n'en compte que la suite. Ces chiffres restent affichés, avec la mention « compté depuis… », jusqu'à ceux de Roblox. Dans un total ou une courbe de plusieurs jours, la journée est complétée si le script en a vu au moins 60 %, sinon laissée de côté.
- **Rétention J1** = nouveaux du jour revenus le lendemain ÷ nouveaux du jour. **Temps de jeu** = temps total ÷ joueurs du jour. **Session médiane** = la durée du milieu.
- Une moyenne sur plusieurs jours est pesée : un jour à 1 000 joueurs compte dix fois plus qu'un jour à 100.
- La place parmi les autres jeux vient des repères de Roblox pour ton genre (le milieu et le meilleur dixième, jour par jour). Elle est estimée avec une courbe en cloche qui passe par ces deux repères et marquée « environ », sauf quand Roblox donne une place qui va avec ses propres repères. Comparée à neuf places officielles, elle se trompe de 4 points en moyenne. L'étiquette, la couleur, la barre et la phrase viennent du même calcul.
- **Retour des nouveaux** : une ligne par journée d'arrivée, de la plus ancienne à la plus récente, une colonne par jour passé depuis, jusqu'à J7, en part ou en nombre de joueurs. Huit journées sont affichées : la plus ancienne s'en va le lendemain de son J7. La case de la journée en cours est marquée « en calcul » ; la moyenne ne compte que les journées finies, pesées par leur nombre de nouveaux. Le script ne reconnaît que les joueurs venus depuis son installation : avant, la case attend le chiffre de Roblox. Les nouveaux du jour de l'installation donnent un ordre de grandeur (« ≈ »), si les anciens joueurs y sont rares ; il ne compte pas dans la note.
- **Prévu ce soir** : la rétention, le temps de jeu, les joueurs et les sessions montent au fil de la journée. L'application regarde quelle part du total ce jeu atteint d'habitude à la même heure (21 derniers jours ; les plus récents, et ceux du même type, semaine ou week-end, comptent plus) et complète. Pour la rétention et le temps de jeu, tôt dans la journée, elle s'appuie aussi sur le niveau habituel du jeu. La fourchette contient le vrai chiffre environ huit fois sur dix.
- **Apprendre de ses écarts** : quand Roblox publie une journée que le script a comptée, l'application la compare à son calcul. Un écart qui se répète est corrigé les jours suivants, sur les journées pas encore publiées et sur la prévision ; un écart qui change de sens d'un jour à l'autre est du hasard et ne corrige rien. Les prévisions passées sont aussi rejouées à la même heure, pour corriger celle du jour. Sur 40 jeux inventés dont le comptage s'écartait de 6 à 12 % de celui de Roblox, l'écart est descendu vers 2 %. La carte « L'appli apprend de ses écarts » (bas du Résumé) montre le vrai résultat de ton jeu.
- **Récompenses créateur** : seul Roblox peut les compter, car un script ne sait pas qui est « dépensier actif ». L'application lit le chiffre de Roblox, par jour et par type ; il arrive un à deux jours après, en tirets tant qu'il n'est pas validé. Les Robux restent bloqués 60 jours : l'écran Ventes donne la date des premiers. Ce chiffre n'est pas dans la documentation publique de l'API. Si Roblox le refuse à la clé, l'application l'estime d'après le nombre de dépensiers actifs et leur temps de jeu, l'écrit avec « ≈ » et redemande le vrai toutes les six heures. Cette estimation peut se tromper de moitié.
- L'écran **Algorithme** suit ce que Roblox dit regarder pour l'accueil ([documentation](https://create.roblox.com/docs/discovery)) ; seuls les joueurs venus de l'accueil y comptent.
- Dans l'application, chaque chiffre a un bouton « i » qui explique ce qu'il veut dire et comment il est obtenu.
- Toucher une courbe, ou cliquer dessus, affiche tous ses chiffres à cet endroit : une étiquette à côté de chaque point, le jour ou l'heure en dessous. Ils restent jusqu'à ce qu'on touche ailleurs. Au doigt, glisser parcourt la courbe et deux flèches avancent d'un point. Le bouton « tableau » de chaque graphique donne tous les chiffres d'un coup.

Le script et les calculs sont comparés à une simulation de plusieurs jours sur plusieurs serveurs, avec des pannes : voir [`tests/`](tests).

## La note de potentiel

Elle répond à une question : après quelques jours de pub, faut-il continuer, corriger ou arrêter ? C'est un calcul, pas une IA : les mêmes chiffres donnent toujours la même note.

| Sujet | Points | Chiffres de Roblox ou du script |
|---|---|---|
| Temps de jeu | 25 | Minutes par joueur et par jour |
| Retours | 25 | Rétention J1 (70 %) et J7 (30 %) |
| Début de partie | 20 | Nouveaux partis avant 1 minute (le repère de Roblox), joueurs de l'accueil d'abord |
| Clics | 10 | Ceux qui lancent le jeu après l'avoir vu sur l'accueil |
| Argent | 10 | Part d'acheteurs et Robux par acheteur |
| Amis | 10 | Jours joués avec des amis |

- Chaque sujet reçoit sa place parmi les jeux du même genre, de 0 à 100 ; la note est leur moyenne pesée. Un sujet sans assez de joueurs ne compte pas : ses points vont aux autres.
- **Moins de 20** : Nul · **20** : Faible · **38** : Moyen · **50** : Des chances · **72** : Bon potentiel · **90** : Énorme potentiel.
- Elle demande au moins 200 nouveaux joueurs, et ne bouge presque plus au-delà de 1 000. « Sûr à 90 % » : dans 90 cas sur 100, la décision serait la même avec un peu plus ou un peu moins de chance.
- Les points sont un choix de l'application. Roblox publie la liste des signaux qu'il regarde ([documentation](https://create.roblox.com/docs/discovery)), pas leur poids. Une bonne note ne garantit donc pas le succès.
- La niche (jeux voisins et leurs joueurs du moment) est affichée à part et ne change pas la note.

## L'écran Pubs

Dépenses, impressions, clics et CTR viennent des statistiques de Roblox, presque en direct ; les noms, budgets, états et images viennent du gestionnaire de pubs. Une miniature est dite « la meilleure » seulement si l'écart avec les autres ne peut pas être dû au hasard, à partir de 1 000 impressions. Les joueurs ramenés et leur prix arrivent le lendemain, avec les chiffres du jour.

Roblox ne donne pas à une clé API les lectures, leur coût ni le temps de jeu de chaque campagne ou miniature : ces trois chiffres ne sont que dans son gestionnaire de pubs.

## Ce que l'application fait de tes données

- La clé API, les comptes et les réglages sont dans le dossier privé de l'application, sur l'appareil. Ils ne sont pas chiffrés sur le disque : ne partage pas ce dossier.
- L'application ne contacte que Roblox (`apis`, `games`, `groups`, `users` et `thumbnails.roblox.com`) et GitHub pour les mises à jour (`api.github.com`, et `github.com` quand tu touches « Mettre à jour »). Cette liste est fixée dans le code Rust ; la clé n'est envoyée qu'à `apis.roblox.com`. Les images des jeux viennent du serveur d'images de Roblox (`rbxcdn.com`).
- Les 40 derniers achats du jeu sont notés dans sa mémoire chez Roblox (MemoryStore `MesStatsAchats`, 30 jours) : l'article, son prix et l'heure, sans aucun nom ni numéro de joueur.
- Android : l'application demande à afficher des notifications, à surveiller en arrière-plan et à redémarrer avec le téléphone. Rien de tout cela ne sert tant que les notifications d'achat sont coupées.
- Le script du jeu garde, pour chaque joueur, son premier jour, son dernier jour et son dernier jour d'achat, dans le DataStore `MesStatsJoueurs` (clé `u` suivie du numéro du joueur). Aucun pseudo, rien n'est envoyé ailleurs. Pour que Roblox efface ces lignes tout seul quand un joueur demande la suppression de ses données, ajoute un modèle de suppression dans Creator Hub → Data stores manager → RTBF Deletion : data store `MesStatsJoueurs`, clé `u{UserId}`.

## Limites connues

- L'API de statistiques de Roblox est en version bêta et accepte 30 questions par minute. Au tout premier chargement, la note arrive en quelques secondes et le reste en une à trois minutes ; ensuite les chiffres sont gardés sur l'appareil.
- La recherche de la niche utilise la recherche publique de Roblox, qui n'est pas documentée : si elle change, ce bloc disparaît et le reste continue.
- Les messages écrits par les joueurs ne sont pas accessibles à une application : l'écran Avis ouvre la page de Roblox.
- Roblox désactive une clé API restée 60 jours sans servir.
- Android : sans clé de signature fixe (voir plus bas), une nouvelle version ne s'installe pas par-dessus l'ancienne. Il faut transférer son compte, désinstaller, réinstaller, puis l'importer.
- Mes Stats n'est pas affilié à Roblox Corporation.

## Pour développer

| Dossier | Rôle |
|---|---|
| `src-tauri/` | Cœur natif en Rust ([Tauri 2](https://tauri.app)) : stockage local, requêtes vers la liste de serveurs autorisés, ouverture des liens, mise à jour sur Windows (`src/maj.rs`), surveillance des achats (`src/veille.rs`), fenêtre, icône près de l'horloge et notifications de Windows (`src/bureau.rs`). `android/` : le service et les notifications d'Android, en Kotlin. `installateur/` : ce qui permet à l'installateur de remplacer l'ancienne version sans question. |
| `ui/` | Interface en HTML, CSS et JavaScript, sans dépendance. `js/core` : base ; `js/data` : lecture et calculs ; `js/ui` : graphiques et morceaux d'écran ; `js/screens` : les écrans. |
| `roblox/` | Script du jeu, petit script des achats, et textes à donner à son IA. Après une modification : `npm run script`, qui les recopie dans l'interface et vérifie que la partie « Achats » est la même dans les deux scripts. |
| `tests/` | Simulation du script et vérification des calculs, des prévisions et de l'apprentissage (`npm test`, avec l'interpréteur [Luau](https://github.com/luau-lang/luau/releases)). Le cœur Rust a ses propres tests : `cargo test --lib` dans `src-tauri/`. |
| `src-tauri/icons/` | Le logo. `dessins/` contient les originaux (SVG) : une version normale, une simplifiée pour les petites tailles, et les trois couches de l'icône Android (`telephone/`, assemblées par `tauri icon`). |
| `site/` | Page de téléchargement (GitHub Pages). |

```
npm install
npm run dev      # lance l'application en mode développement
npm run build    # fabrique l'installateur Windows
npm run format   # met le code en forme
```

### Publier une version

1. Change le numéro de version dans `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml` et `package.json`, et le texte de `NOTES.md`. Le nom du fichier Windows (`MesStats-Setup-<version>.exe`) ne doit pas changer : l'application n'installe que celui-là.
2. Onglet **Actions** → **Fabriquer les applications (Windows et Android)** → **Run workflow**.
3. GitHub vérifie les calculs, fabrique le `.exe` et le `.apk`, lance les deux applications pour vérifier qu'elles démarrent, essaie la mise à jour sur un vrai Windows (par-dessus la version publiée, puis avec le bouton de l'application) et les notifications d'achat (fenêtre fermée sur Windows, téléphone endormi sur Android), et publie les fichiers dans **Releases**. L'application annonce alors la nouvelle version toute seule.

### Signature Android fixe (conseillé)

Ajoute deux secrets au dépôt (Settings → Secrets and variables → Actions) : `ANDROID_KEYSTORE_B64` (un fichier PKCS12 encodé en base64, alias `messtats`) et `ANDROID_KEYSTORE_PASSWORD`. Pour créer le fichier :

```
keytool -genkeypair -keystore cle.p12 -storetype PKCS12 -alias messtats -keyalg RSA -keysize 3072 -validity 11000
```

Garde une copie du fichier : sans lui, plus aucune mise à jour ne s'installera par-dessus.
