# Mes Stats

Les statistiques de tes jeux Roblox, sur Windows et Android : le direct, le bilan de chaque journée calculé dès 1 h du matin, et ta place face aux autres jeux (vert au-dessus de 50 %, rouge en dessous).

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
3. Ajoute tes jeux en collant leur lien (page du jeu, tableau de bord du Creator Hub, ou lien du groupe).
4. Relie ton jeu : l'écran « Relier mon jeu » donne un texte à coller à ton IA. Il installe le script [`roblox/MesStats.server.luau`](roblox/MesStats.server.luau), puis l'écran vérifie chaque maillon.

### Le même compte sur ton téléphone et ton PC

Réglages → **Transférer ce compte** : choisis un code secret, copie le code, colle-le sur l'autre appareil (« J'ai déjà un compte ailleurs »). Le code est chiffré avec ton code secret. Les réglages modifiés plus tard ne se recopient pas tout seuls.

## Comment les chiffres sont calculés

Chez Roblox, une journée va de minuit à minuit UTC : elle se termine à 1 h du matin en France l'hiver, 2 h l'été.

| Moment | Ce que montre l'application | Étiquette |
|---|---|---|
| Pendant la journée | Ce que le script a déjà compté | En cours |
| Quelques minutes après minuit UTC | Le calcul de la journée entière, fait par l'application | Appli |
| Le lendemain, souvent vers 18 h en France | Les chiffres publiés par Roblox, qui remplacent le calcul ; l'écart s'affiche | Roblox |

- Le script compte dans la mémoire du jeu (MemoryStore) : joueurs différents, nouveaux, durée de chaque session, retours, acheteurs. Les totaux y restent 16 jours : si l'application est fermée à 1 h, le calcul se fait à la prochaine ouverture.
- **Rétention J1** = nouveaux du jour revenus le lendemain ÷ nouveaux du jour. **Temps de jeu** = temps total ÷ joueurs du jour. **Session médiane** = la durée du milieu.
- Une moyenne sur plusieurs jours est pesée : un jour à 1 000 joueurs compte dix fois plus qu'un jour à 100.
- La place parmi les autres jeux vient des repères de Roblox pour ton genre. Quand le chiffre est calculé par l'application, la place est estimée et marquée « environ ».
- Dans l'application, chaque chiffre a un bouton « i » qui explique ce qu'il veut dire et comment il est obtenu.

Le script et les calculs sont comparés à une simulation de plusieurs jours sur plusieurs serveurs, avec des pannes : voir [`tests/`](tests).

## Ce que l'application fait de tes données

- La clé API, les comptes et les réglages sont dans le dossier privé de l'application, sur l'appareil. Ils ne sont pas chiffrés sur le disque : ne partage pas ce dossier.
- L'application ne contacte que Roblox (`apis.roblox.com`, `games.roblox.com`, `thumbnails.roblox.com`) et GitHub (`api.github.com`, pour les mises à jour). Cette liste est fixée dans le code Rust ; la clé n'est envoyée qu'à `apis.roblox.com`. Les images des jeux viennent du serveur d'images de Roblox (`rbxcdn.com`).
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
