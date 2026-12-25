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

vu=0
for essai in $(seq 1 12); do
  sleep 10
  adb shell uiautomator dump /sdcard/ecran.xml >/dev/null 2>&1 || true
  adb exec-out cat /sdcard/ecran.xml > ecran.xml 2>/dev/null || true
  if grep -q "Bienvenue dans Mes Stats" ecran.xml 2>/dev/null && grep -q "Roblox" ecran.xml 2>/dev/null; then vu=1; break; fi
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
if grep -q "Roblox joignable" ecran.xml; then echo "Roblox : joignable depuis l'application."; else echo "ÉCHEC : Roblox n'a pas répondu depuis l'application."; exit 1; fi
