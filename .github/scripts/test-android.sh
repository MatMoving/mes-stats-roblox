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
toucher() { # touche au milieu du premier élément qui contient ce texte
  adb shell uiautomator dump /sdcard/ecran.xml >/dev/null 2>&1 || true
  adb exec-out cat /sdcard/ecran.xml > ecran.xml 2>/dev/null || true
  local point
  point=$(python3 - "$1" <<'PY'
import re, sys
for noeud in re.findall(r'<node [^>]*>', open('ecran.xml', encoding='utf8', errors='ignore').read()):
    if sys.argv[1] in noeud:
        b = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', noeud)
        x1, y1, x2, y2 = map(int, b.groups())
        if x2 > x1 and y2 > y1:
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
toucher '"Plus"' && sleep 3 && toucher '"Pubs"' && sleep 8 && adb exec-out screencap -p > photos/android-pubs.png || true
ls -l photos
exit 0
