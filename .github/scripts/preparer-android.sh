#!/usr/bin/env bash
# À lancer après « tauri android init » : remet nos réglages Android dans le projet que Tauri vient de générer.
set -euo pipefail
PROJET=src-tauri/gen/android/app
APP=$PROJET/src/main

# Notre code Kotlin : les marges de l'écran, et les notifications d'achat.
CIBLE=$(find "$APP/java" -name MainActivity.kt)
grep -q "class MainActivity : TauriActivity" "$CIBLE"
cp src-tauri/android/*.kt "$(dirname "$CIBLE")/"
cp -r src-tauri/android/res/. "$APP/res/"
cp src-tauri/android/mes-stats.pro "$PROJET/"

# Autorisations, service et relance au démarrage du téléphone : ajoutés au manifeste de Tauri.
python3 - "$APP/AndroidManifest.xml" src-tauri/android/manifest.xml <<'PY'
import re, sys
import xml.etree.ElementTree as ET
cible, ajout = sys.argv[1:]
texte, nous = open(cible, encoding='utf8').read(), open(ajout, encoding='utf8').read()
droits = re.findall(r'<uses-permission\b[^>]*/>', nous)
dedans = re.search(r'<application>(.*)</application>', nous, re.S).group(1)
if '.SalesService' in texte:
    sys.exit("Le manifeste contient déjà nos ajouts : relance « tauri android init » avant ce script.")
assert droits and texte.count('</application>') == 1 and len(re.findall(r'<application\b', texte)) == 1
texte = re.sub(r'( *)<application\b', lambda m: ''.join(f'    {d}\n' for d in droits) + m.group(0), texte, count=1)
texte = texte.replace('</application>', dedans.strip('\n').rstrip() + '\n    </application>')
ET.fromstring(texte)  # toujours un XML valable
open(cible, 'w', encoding='utf8').write(texte)
print(f'Manifeste : {len(droits)} autorisations, un service et un relanceur ajoutés.')
PY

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
