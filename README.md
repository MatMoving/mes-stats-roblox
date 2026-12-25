# Mes Stats

Les statistiques de tes jeux Roblox, sur Windows et Android : joueurs en ligne, activité, ventes en Robux, retour des joueurs, sources d'arrivée.

- **Télécharger** : [dernière version](https://github.com/MatMoving/mes-stats-roblox/releases/latest) · [page de téléchargement](https://matmoving.github.io/mes-stats-roblox/)
- Aucun serveur, aucun compte en ligne : l'application lit tes chiffres directement chez Roblox, avec **ta** clé API.

## Démarrer

1. Installe l'application et écris ton nom. C'est ton compte ; il reste sur ton appareil.
2. Crée une clé API Roblox en lecture seule. L'application montre les cinq étapes en schémas ; en résumé :
   - Creator Hub → « Tous les outils » → « Extensions API » → **Créer une clé API utilisateur** ;
   - système `universe-analytics`, opération `read` ;
   - pas de restriction d'adresse IP, pas d'expiration ;
   - copie la clé (Roblox ne la montre qu'une fois) et colle-la dans l'application.
3. Ajoute tes jeux en collant leur lien (page du jeu, tableau de bord du Creator Hub, ou lien du groupe).

Chaque personne qui installe l'application crée son propre compte, avec sa clé et ses jeux.

### Le même compte sur ton téléphone et ton PC

Réglages → **Transférer ce compte** : choisis un code secret, copie le code de transfert, puis colle-le sur l'autre appareil (« J'ai déjà un compte »). Le code est chiffré avec ton code secret. Les deux appareils lisent ensuite les mêmes chiffres chez Roblox ; les réglages modifiés plus tard ne se recopient pas tout seuls.

### Direct à 20 secondes (facultatif)

Sans rien installer, Roblox fournit les chiffres à la minute près, avec quelques minutes de retard. Pour un vrai direct, ajoute le script [`roblox/MesStatsLive.luau`](roblox/MesStatsLive.luau) à ton jeu (Réglages → « Direct à 20 secondes » donne un texte prêt à coller pour une IA), autorise aussi le système `memory-stores` en lecture sur ta clé, puis coche « activer le direct ».

## Ce que l'application fait de tes données

- La clé API, les comptes et les réglages sont enregistrés dans le dossier privé de l'application, sur l'appareil. Ils ne sont pas chiffrés sur le disque : ne partage pas ce dossier.
- L'application ne contacte que Roblox (`apis.roblox.com`, `games.roblox.com`, `thumbnails.roblox.com`) et GitHub (`api.github.com`, pour les mises à jour). Cette liste est fixée dans le code Rust ; la clé n'est jamais envoyée ailleurs qu'à `apis.roblox.com`. Les icônes des jeux sont des images chargées depuis le serveur d'images de Roblox (`rbxcdn.com`).

## Limites connues

- L'API de statistiques de Roblox est en version bêta : certains chiffres peuvent manquer (Réglages → « Dernier relevé » dit lesquels et pourquoi).
- Roblox désactive une clé API restée 60 jours sans servir.
- Les chiffres par jour sont calculés par Roblox avec environ un jour de retard.
- Android : sans clé de signature fixe (voir plus bas), une nouvelle version ne s'installe pas par-dessus l'ancienne ; il faut désinstaller, réinstaller, puis réimporter son compte avec un code de transfert.
- Mes Stats n'est pas affilié à Roblox Corporation.

## Pour développer

| Dossier | Rôle |
|---|---|
| `src-tauri/` | Cœur natif en Rust ([Tauri 2](https://tauri.app)) : stockage local, requêtes HTTPS vers la liste de serveurs autorisés, ouverture des liens. |
| `ui/` | Interface (HTML, CSS, JavaScript, sans dépendance) : comptes, guide, écrans et graphiques. |
| `roblox/` | Script facultatif pour le direct à 20 secondes. |
| `site/` | Page de téléchargement (GitHub Pages). |

```
npm install
npm run dev      # lance l'application en mode développement
npm run build    # fabrique l'installateur Windows
```

### Publier une version

1. Change le numéro de version dans `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml` et `package.json`, et le texte de `NOTES.md`.
2. Onglet **Actions** → **Fabriquer les applications (Windows et Android)** → **Run workflow**.
3. GitHub fabrique le `.exe` et le `.apk`, lance l'application Windows pour vérifier qu'elle démarre, puis publie les deux fichiers dans **Releases**. Dans l'application, « Rechercher une mise à jour » les propose alors au téléchargement.

### Signature Android fixe (conseillé)

Crée une clé une fois pour toutes :

```
keytool -genkeypair -keystore cle.p12 -storetype PKCS12 -alias messtats -keyalg RSA -keysize 2048 -validity 10000
```

puis ajoute deux secrets au dépôt (Settings → Secrets and variables → Actions) : `ANDROID_KEYSTORE_B64` (le fichier `cle.p12` encodé en base64) et `ANDROID_KEYSTORE_PASSWORD`. Garde une copie du fichier : sans lui, plus aucune mise à jour ne s'installera par-dessus.
