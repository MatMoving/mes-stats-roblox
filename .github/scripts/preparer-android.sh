#!/usr/bin/env bash
# À lancer après « tauri android init » : remet nos réglages Android dans le projet que Tauri vient de générer.
set -euo pipefail
APP=src-tauri/gen/android/app/src/main

# Marges de la barre d'état, de l'encoche et du clavier.
CIBLE=$(find "$APP/java" -name MainActivity.kt)
grep -q "class MainActivity : TauriActivity" "$CIBLE"
cp src-tauri/android/MainActivity.kt "$CIBLE"

# Fond marron dès l'ouverture, pour éviter un éclair blanc avant l'affichage.
for dossier in values values-night; do
  THEME="$APP/res/$dossier/themes.xml"
  [ -f "$THEME" ] || continue
  sed -i 's|</style>|  <item name="android:windowBackground">#14100E</item>\n    </style>|' "$THEME"
  # Écran de démarrage d'Android 12 et plus.
  mkdir -p "$APP/res/$dossier-v31"
  sed 's|</style>|  <item name="android:windowSplashScreenBackground">#14100E</item>\n    </style>|' "$THEME" > "$APP/res/$dossier-v31/themes.xml"
done
grep -rl "14100E" "$APP/res" "$CIBLE"
