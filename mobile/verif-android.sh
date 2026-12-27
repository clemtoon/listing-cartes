# Dans l'émulateur : l'app s'ouvre et affiche l'écran de connexion
set -e
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
adb shell am start -W -n app.whatupload.mobile/.MainActivity
for i in $(seq 20); do
  adb shell uiautomator dump /sdcard/e.xml > /dev/null 2>&1 || true
  if adb shell cat /sdcard/e.xml | grep -q 'Se connecter'; then echo "écran de connexion affiché"; exit 0; fi
  sleep 3
done
echo "::error::écran de connexion absent : $(adb shell cat /sdcard/e.xml | grep -o 'text="[^"]\+"' | head -20 | tr '\n' ' ')"
echo "::error::$(adb logcat -d -t 300 | grep -E 'AndroidRuntime|Capacitor|chromium' | tail -15 | tr '\n' '|')"
exit 1
