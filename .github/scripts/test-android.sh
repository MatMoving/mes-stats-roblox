#!/usr/bin/env bash
# Test de lancement Android : installe l'APK dans l'émulateur, l'ouvre, puis lit ce qui est
# affiché à l'écran. L'écran de bienvenue prouve que l'interface s'est chargée ; sa dernière
# ligne (« version … · android · Roblox joignable ») prouve que le cœur Rust répond et que
# l'application atteint Roblox.
set -uo pipefail
APK="$1"
PKG="com.matmoving.messtats"

adb install -r "$APK"
adb logcat -c
adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1

# Le réseau de l'émulateur met parfois du temps à arriver : l'application réessaie toute seule, on lui laisse deux minutes.
vu=0
for essai in $(seq 1 14); do
  sleep 9
  adb shell uiautomator dump /sdcard/ecran.xml >/dev/null 2>&1 || true
  adb exec-out cat /sdcard/ecran.xml > ecran.xml 2>/dev/null || true
  if grep -q "Bienvenue dans Mes Stats" ecran.xml 2>/dev/null; then
    vu=1
    if grep -q "Roblox joignable" ecran.xml; then break; fi
    grep -o 'text="version [^"]*"' ecran.xml || true
  fi
done

echo "--- Textes visibles à l'écran ---"
grep -o 'text="[^"]\+"' ecran.xml 2>/dev/null | sort -u | head -40
echo "--- Application au premier plan ---"
adb shell dumpsys activity activities | grep -m1 -i "ResumedActivity" || true

if [ "$vu" != 1 ]; then
  echo "--- Journal Android (erreurs) ---"
  adb logcat -d -t 600 '*:E' | tail -100
  echo "ÉCHEC : l'écran de bienvenue n'est pas apparu."
  exit 1
fi
echo "Interface : affichée."
if grep -q "version [0-9]" ecran.xml; then echo "Cœur Rust : répond (version lue par l'interface)."; else echo "ÉCHEC : la version n'est pas affichée, le cœur Rust ne répond pas."; exit 1; fi
if grep -q "Roblox joignable" ecran.xml; then
  echo "Roblox : joignable depuis l'application."
else
  echo "--- Réseau de l'émulateur ---"
  echo "Heure de l'ordinateur : $(date -u) · heure de l'émulateur : $(adb shell date -u)"
  adb shell ping -c 2 -W 3 games.roblox.com 2>&1 | head -5 || true
  adb shell dumpsys connectivity | grep -m4 "NetworkAgentInfo" | cut -c1-220 || true
  echo "ÉCHEC : Roblox n'a pas répondu depuis l'application."
  exit 1
fi

# Photos : la démonstration, sur l'accueil puis dans un jeu. Une photo manquée ne fait pas échouer la fabrication.
mkdir -p photos
toucher() { # touche au milieu du premier élément qui contient ce texte ; $2 : pas plus bas que ça (la barre du bas recouvre la page) ; $3 : pas plus haut
  adb shell uiautomator dump /sdcard/ecran.xml >/dev/null 2>&1 || true
  adb exec-out cat /sdcard/ecran.xml > ecran.xml 2>/dev/null || true
  local point
  point=$(python3 - "$1" "${2:-9999}" "${3:-0}" <<'PY'
import re, sys
for noeud in re.findall(r'<node [^>]*>', open('ecran.xml', encoding='utf8', errors='ignore').read()):
    if sys.argv[1] in noeud:
        b = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', noeud)
        x1, y1, x2, y2 = map(int, b.groups())
        if x2 > x1 and y2 > y1 and int(sys.argv[3]) <= (y1 + y2) // 2 <= int(sys.argv[2]):
            print((x1 + x2) // 2, (y1 + y2) // 2)
            break
PY
)
  [ -n "$point" ] && adb shell input tap $point && echo "Touché : $1"
}
adb exec-out screencap -p > photos/android-bienvenue.png || true
toucher "Voir une d" && sleep 9 && adb exec-out screencap -p > photos/android-jeux.png || true
# Sur ce petit écran, les jeux sont sous les quatre carrés : on fait défiler avant de toucher, assez pour passer au-dessus de la barre du bas.
adb shell input swipe 160 520 160 120 500 && sleep 2 && adb shell input swipe 160 400 160 250 500 && sleep 2 || true
toucher "Bataille de Coussins" && sleep 9 && adb exec-out screencap -p > photos/android-resume.png || true
toucher "Direct" && sleep 7 && adb exec-out screencap -p > photos/android-direct.png || true

# ---------- Toucher une courbe ----------
# Ses chiffres s'affichent à côté des points et restent, avec deux flèches pour changer de jour. Essayé ici avec le vrai moteur d'affichage d'Android.
rate=0
verifier() { if [ "$2" = "$3" ]; then echo "ok  $1"; else echo "ÉCHEC : $1 (« $2 » au lieu de « $3 »)"; rate=1; fi; }
fleches() { # les flèches « Point d'avant » et « Point d'après » ne sont là que si un point est gardé
  adb shell uiautomator dump /sdcard/ecran.xml >/dev/null 2>&1 || true
  adb exec-out cat /sdcard/ecran.xml > ecran.xml 2>/dev/null || true
  if grep -q "Point d" ecran.xml; then echo oui; else echo non; fi
}
echo "--- Toucher une courbe ---"
toucher '"Joueurs"' 640 560 && sleep 7 || true
courbe=0
for _ in $(seq 1 8); do
  if toucher "Déjà venus, " 480 170; then courbe=1; break; fi # l'image de la courbe porte le nom de toutes ses lignes
  adb shell input swipe 160 440 160 280 400; sleep 2
done
if [ "$courbe" = 1 ]; then
  sleep 2
  verifier "toucher une courbe montre ses chiffres" "$(fleches)" oui
  adb exec-out screencap -p > photos/android-courbe.png || true
  sleep 9
  verifier "ils restent affichés" "$(fleches)" oui
else
  adb exec-out screencap -p > photos/android-courbe.png || true
  echo "ÉCHEC : la courbe des joueurs n'a pas été trouvée, regarder les photos."
  rate=1
fi
toucher '"Plus"' && sleep 3 && toucher '"Pubs"' && sleep 8 && adb exec-out screencap -p > photos/android-pubs.png || true
# ---------- Notifications d'achat ----------
# Un compte d'essai avec les notifications activées. Sa clé n'existe pas : Roblox la refuse (« droit »), ce qui prouve que la
# surveillance l'a bien interrogé. On ferme ensuite l'application, on endort le téléphone, puis on réinstalle l'APK.
echo "--- Notifications d'achat ---"
DONNEES=/data/data/$PKG
processus() { adb shell ps -A -o NAME | tr -d '\r' | grep -cx "$1"; }
passage() { # moment et état de la dernière vérification : « 1798465481 droit »
  adb shell cat "$DONNEES/achats-vus.json" 2>/dev/null | python3 -c 'import json, sys; d = json.load(sys.stdin); print(d["at"], d["state"])' 2>/dev/null || echo "0 rien"
}
apres() { # attend une vérification plus récente que $1, pendant $2 secondes au plus, et donne son état
  local moment etat
  for _ in $(seq 1 $(($2 / 3))); do
    read -r moment etat <<< "$(passage)"
    if [ "$moment" -gt "$1" ]; then echo "$etat"; return; fi
    sleep 3
  done
  echo "rien"
}

adb shell am force-stop "$PKG"
adb root > /dev/null; sleep 3; adb wait-for-device # permis par l'image « google_apis » de l'émulateur
echo '{"v":2,"active":"essai","profiles":[{"id":"essai","name":"Essai","key":"cle-d-essai","games":[{"universeId":"1","name":"Jeu essai"}],"cfg":{}}],"alert":{"on":true,"mute":{}}}' > comptes.json
adb push comptes.json /data/local/tmp/comptes.json > /dev/null
# Même propriétaire et même étiquette de sécurité que le dossier : l'application doit pouvoir le lire.
adb shell "cp /data/local/tmp/comptes.json $DONNEES/comptes.json && chown \$(stat -c %u:%g $DONNEES) $DONNEES/comptes.json && chcon \$(ls -Zd $DONNEES | cut -d ' ' -f 1) $DONNEES/comptes.json && ls -lZ $DONNEES/comptes.json"
adb shell pm grant "$PKG" android.permission.POST_NOTIFICATIONS
adb logcat -c
adb shell am start -W -n "$PKG/.MainActivity" > /dev/null
verifier "la surveillance démarre et interroge Roblox" "$(apres 0 90)" droit
adb shell dumpsys activity services "$PKG" | grep -E "ServiceRecord|isForeground|processName" | tr -d '\r' | head -4
verifier "service au premier plan" "$(adb shell dumpsys activity services "$PKG" | grep -c "isForeground=true")" 1
verifier "dans son propre processus" "$(processus "$PKG:veille")" 1

# Comme en faisant glisser l'application hors des applications récentes.
adb shell input keyevent KEYCODE_HOME; sleep 2
TACHE=$(adb shell am stack list | tr -d '\r' | grep -m1 "taskId=.*$PKG" | sed 's/.*taskId=\([0-9]*\).*/\1/')
adb shell am stack remove "$TACHE"; sleep 5
echo "Application fermée : $(processus "$PKG") processus pour l'interface."
verifier "la surveillance continue sans l'application" "$(processus "$PKG:veille")" 1

# Téléphone endormi, sur batterie, écran éteint : une alarme doit quand même le réveiller, et le réseau répondre.
read -r avant _ <<< "$(passage)"
adb shell dumpsys battery unplug
adb shell input keyevent KEYCODE_SLEEP; sleep 2
adb shell dumpsys deviceidle force-idle | tr -d '\r'
verifier "téléphone endormi : la vérification suivante se fait" "$(apres "$avant" 260)" droit
echo "État du téléphone : $(adb shell dumpsys deviceidle get deep | tr -d '\r')"
adb shell dumpsys deviceidle unforce > /dev/null; adb shell dumpsys battery reset
adb shell input keyevent KEYCODE_WAKEUP; adb shell wm dismiss-keyguard; sleep 2

# Une mise à jour arrête tout : la surveillance doit repartir sans qu'on rouvre l'application.
read -r avant _ <<< "$(passage)"
adb install -r "$APK" > /dev/null
verifier "après une mise à jour, elle repart toute seule" "$(apres "$avant" 60)" droit

# La notification d'essai, envoyée depuis les Réglages. Un bouton introuvable ou une photo manquée ne fait pas échouer la fabrication ;
# une notification demandée et jamais affichée, si.
adb shell am start -W -n "$PKG/.MainActivity" > /dev/null
# Juste après l'ouverture, Android ne donne pas encore le contenu de la page : on recommence jusqu'à ce qu'il arrive.
for _ in $(seq 1 8); do sleep 5; toucher '"Réglages"' && break; done
sleep 4
demande=0
for _ in $(seq 1 14); do
  if toucher "Envoyer un essai" 530; then demande=1; break; fi
  adb shell input swipe 160 460 160 200 400; sleep 2
done
sleep 1; adb exec-out screencap -p > photos/android-notification.png || true
adb shell cmd statusbar expand-notifications; sleep 3
adb exec-out screencap -p > photos/android-volet.png || true
adb shell cmd statusbar collapse
echo "Notifications affichées :"
adb shell dumpsys notification --noredact | tr -d '\r' | grep -E "android.title=" | sort -u | head
if [ "$demande" = 1 ]; then
  verifier "la notification d'essai s'affiche" "$([ "$(adb shell dumpsys notification --noredact | grep -c "+69 Robux")" -gt 0 ] && echo oui || echo non)" oui
else
  echo "::warning::Le bouton « Envoyer un essai » n'a pas été trouvé : regarder les photos."
fi

ls -l photos
if [ "$rate" != 0 ]; then
  echo "--- Journal Android ---"
  adb logcat -d | grep -E "MesStats|matmoving|AndroidRuntime|ForegroundService" | tail -80
  exit 1
fi
exit 0
