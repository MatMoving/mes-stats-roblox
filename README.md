# Mes Stats

Les statistiques de tes jeux Roblox, sur Windows et Android : le direct, la journée calculée au fur et à mesure, les anciens jours, les funnels, et ta place face aux autres jeux, du rouge au vert foncé.

- **Télécharger** : [dernière version](https://github.com/MatMoving/mes-stats-roblox/releases/latest) · [page de téléchargement](https://matmoving.github.io/mes-stats-roblox/)
- Aucun serveur, aucun compte en ligne : l'application lit tes chiffres directement chez Roblox, avec **ta** clé API.
- Pour regarder avant de s'inscrire : « Voir une démonstration » sur l'écran de bienvenue (jeux et chiffres inventés).

![Écran Résumé, avec les chiffres inventés de la démonstration](site/apercu-pc.jpg)

## Démarrer

1. Installe l'application et écris ton nom. C'est ton compte ; il reste sur ton appareil.
2. Crée une clé API Roblox en lecture seule. L'application montre les cinq étapes ; en résumé :
   - Creator Hub → « Tous les outils » → « Extensions API » → **Créer une clé API utilisateur** ;
   - système `universe-analytics`, opération `read` (les statistiques) ;
   - système `memory-stores`, lecture des « sorted maps » (le direct et le calcul de la journée) ;
   - pas de restriction d'adresse IP ; copie la clé, Roblox ne la montre qu'une fois.
3. Choisis tes jeux : l'application trouve toute seule ceux que ta clé peut lire (les tiens, et ceux des groupes où tu as un rôle). Tu peux aussi coller un lien.
4. Relie ton jeu : l'écran « Relier mon jeu » donne un texte à coller à ton IA. Il installe le script [`roblox/MesStats.server.luau`](roblox/MesStats.server.luau), puis l'écran vérifie chaque maillon.

### À plusieurs sur un même jeu

Le script est le même pour tous les jeux et s'installe **une seule fois par jeu**. Un collègue n'a besoin que de l'application, de sa propre clé API et d'un rôle dans le groupe qui donne accès aux statistiques : il voit le même direct. « Relier mon jeu » → « Inviter un collègue » donne le message à lui envoyer. Si le script est installé deux fois, une seule copie compte.

### Vérifier le script sans aucun joueur

Un serveur déjà ouvert garde l'ancien code : après une publication, rien n'arrive tant qu'un nouveau serveur n'a pas démarré. « Relier mon jeu » → « Tester sans joueur » demande à Roblox de charger la dernière version du jeu à vide, et regarde si le script y est. Ce test est facultatif et demande un droit de plus sur la clé : système `luau-execution-sessions`, opération `write`. Ce droit permet de lancer du code dans le jeu ; ne l'ajoute que si tu veux ce test, et ne partage jamais la clé.

### Le même compte sur ton téléphone et ton PC

Réglages → **Transférer ce compte** : choisis un code secret, copie le code, colle-le sur l'autre appareil (« J'ai déjà un compte ailleurs »). Le code est chiffré avec ton code secret. Les réglages modifiés plus tard ne se recopient pas tout seuls.

## Comment les chiffres sont calculés

Chez Roblox, une journée va de minuit à minuit UTC : elle se termine à 1 h du matin en France l'hiver, 2 h l'été.

| Moment | Ce que montre l'application | Étiquette |
|---|---|---|
| Pendant la journée | Ce que le script a déjà compté, mis à jour en continu, et où la journée finira à ce rythme | En direct |
| Après minuit UTC | Le calcul de la journée entière, figé | Appli |
| Le lendemain, souvent vers 18 h en France | Les chiffres publiés par Roblox, qui remplacent le calcul ; l'écart s'affiche | Roblox |

- Le script compte dans la mémoire du jeu (MemoryStore) : joueurs différents, nouveaux, durée de chaque session, retours, acheteurs. Les totaux y restent 16 jours et la courbe de la journée 3 jours. Le comptage continue quand l'application est fermée et le PC éteint.
- **Rétention J1** = nouveaux du jour revenus le lendemain ÷ nouveaux du jour. **Temps de jeu** = temps total ÷ joueurs du jour. **Session médiane** = la durée du milieu.
- Une moyenne sur plusieurs jours est pesée : un jour à 1 000 joueurs compte dix fois plus qu'un jour à 100.
- La place parmi les autres jeux vient des repères de Roblox pour ton genre (le milieu et le meilleur dixième, jour par jour). Elle est estimée entre les deux et marquée « environ », sauf quand Roblox donne une place qui va avec ses propres repères. L'étiquette, la couleur, la barre et la phrase viennent du même calcul.
- **À ce rythme** : la rétention et le temps de jeu montent au fil de la journée. L'application estime où ils finiront d'après l'heure habituelle des retours les jours d'avant.
- L'écran **Algorithme** suit ce que Roblox dit regarder pour l'accueil ([documentation](https://create.roblox.com/docs/discovery)) ; seuls les joueurs venus de l'accueil y comptent.
- Dans l'application, chaque chiffre a un bouton « i » qui explique ce qu'il veut dire et comment il est obtenu.

Le script et les calculs sont comparés à une simulation de plusieurs jours sur plusieurs serveurs, avec des pannes : voir [`tests/`](tests).

## Ce que l'application fait de tes données

- La clé API, les comptes et les réglages sont dans le dossier privé de l'application, sur l'appareil. Ils ne sont pas chiffrés sur le disque : ne partage pas ce dossier.
- L'application ne contacte que Roblox (`apis`, `games`, `groups`, `users` et `thumbnails.roblox.com`) et GitHub (`api.github.com`, pour les mises à jour). Cette liste est fixée dans le code Rust ; la clé n'est envoyée qu'à `apis.roblox.com`. Les images des jeux viennent du serveur d'images de Roblox (`rbxcdn.com`).
- Le script du jeu garde, pour chaque joueur, son premier jour, son dernier jour et son dernier jour d'achat, dans le DataStore `MesStatsJoueurs` (clé `u` suivie du numéro du joueur). Aucun pseudo, rien n'est envoyé ailleurs. Pour que Roblox efface ces lignes tout seul quand un joueur demande la suppression de ses données, ajoute un modèle de suppression dans Creator Hub → Data stores manager → RTBF Deletion : data store `MesStatsJoueurs`, clé `u{UserId}`.

## Limites connues

- L'API de statistiques de Roblox est en version bêta et accepte 30 questions par minute. Au tout premier chargement, il faut une à trois minutes pour tout recevoir ; ensuite les chiffres sont gardés sur l'appareil.
- Les messages écrits par les joueurs ne sont pas accessibles à une application : l'écran Avis ouvre la page de Roblox.
- Roblox désactive une clé API restée 60 jours sans servir.
- Android : sans clé de signature fixe (voir plus bas), une nouvelle version ne s'installe pas par-dessus l'ancienne. Il faut transférer son compte, désinstaller, réinstaller, puis l'importer.
- Mes Stats n'est pas affilié à Roblox Corporation.

## Pour développer

| Dossier | Rôle |
|---|---|
| `src-tauri/` | Cœur natif en Rust ([Tauri 2](https://tauri.app)) : stockage local, requêtes vers la liste de serveurs autorisés, ouverture des liens. |
| `ui/` | Interface en HTML, CSS et JavaScript, sans dépendance. `js/core` : base ; `js/data` : lecture et calculs ; `js/ui` : graphiques et morceaux d'écran ; `js/screens` : les écrans. |
| `roblox/` | Script du jeu et texte à donner à son IA. Après une modification : `npm run script`, qui les recopie dans l'interface. |
| `tests/` | Simulation du script et vérification des calculs (`npm test`, avec l'interpréteur [Luau](https://github.com/luau-lang/luau/releases)). |
| `site/` | Page de téléchargement (GitHub Pages). |

```
npm install
npm run dev      # lance l'application en mode développement
npm run build    # fabrique l'installateur Windows
npm run format   # met le code en forme
```

### Publier une version

1. Change le numéro de version dans `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml` et `package.json`, et le texte de `NOTES.md`.
2. Onglet **Actions** → **Fabriquer les applications (Windows et Android)** → **Run workflow**.
3. GitHub vérifie les calculs, fabrique le `.exe` et le `.apk`, lance les deux applications pour vérifier qu'elles démarrent, puis publie les fichiers dans **Releases**. Dans l'application, « Rechercher une mise à jour » les propose alors.

### Signature Android fixe (conseillé)

Ajoute deux secrets au dépôt (Settings → Secrets and variables → Actions) : `ANDROID_KEYSTORE_B64` (un fichier PKCS12 encodé en base64, alias `messtats`) et `ANDROID_KEYSTORE_PASSWORD`. Pour créer le fichier :

```
keytool -genkeypair -keystore cle.p12 -storetype PKCS12 -alias messtats -keyalg RSA -keysize 3072 -validity 11000
```

Garde une copie du fichier : sans lui, plus aucune mise à jour ne s'installera par-dessus.
