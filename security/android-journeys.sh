#!/usr/bin/env bash
# Completes the journeys on the running emulator: android_journeys.py in the preview release, then
# android_account_journeys.py in the development app, which may use the stand-in services of device_server.mjs.
#   android-journeys.sh PREVIEW_APK DEVELOPMENT_APK
set -euo pipefail
development=development-app.apk
here="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
running=()
finish() {
  adb logcat -d > device-logcat.txt || true
  [ ${#running[@]} -eq 0 ] || kill "${running[@]}" || true
}
trap finish EXIT
rm -f device-results.json
adb wait-for-device
adb shell input keyevent KEYCODE_WAKEUP
adb shell wm dismiss-keyguard
for scale in window_animation_scale transition_animation_scale animator_duration_scale; do
  adb shell settings put global "$scale" 0
done
adb shell settings put secure show_ime_with_hard_keyboard 0
# The emulator reports that it has started a little before its shared storage can be written.
timeout 120 sh -c 'until adb shell "touch /sdcard/Download/ready && rm /sdcard/Download/ready"; do sleep 2; done'
for file in "$here/fixtures/Votic-journey.txt" "$here/../code_checks/fixtures/pdf/two-column-mixed-fonts.pdf"; do
  name=$(basename "$file")
  adb push "$file" "/sdcard/Download/$name"
  adb shell am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d "file:///sdcard/Download/$name"
done
adb logcat -c
failed=0

# The bundler puts these addresses into the app. 10.0.2.2 is this computer, as the emulator sees it.
export EXPO_PUBLIC_TEST_AUTH_URL=http://10.0.2.2:4173 EXPO_PUBLIC_VOTIC_API_URL=http://10.0.2.2:4173
export EXPO_PUBLIC_FIREBASE_API_KEY=stand-in EXPO_PUBLIC_FIREBASE_PROJECT_ID=votic-journeys EXPO_PUBLIC_FIREBASE_APP_ID=1:1:web:1
printf '{"answers":true,"deletes":true,"plans":{}}\n' > device-state.json
node "$here/device_server.mjs" device-state.json > device-server.log 2>&1 &
running+=($!)
(cd "$here/../apps/mobile" && CI=1 exec npx expo start --port 8081) > device-metro.log 2>&1 &
running+=($!)
# The first bundle takes minutes, so it is made before the app asks for it.
for _ in $(seq 1 60); do
  curl -fsS http://127.0.0.1:8081/status > /dev/null 2>&1 && break
  sleep 2
done
bundle=$(curl -fsS -H 'expo-platform: android' -H 'accept: application/expo+json,application/json' http://127.0.0.1:8081/ |
  python3 -c 'import json, sys; print(json.load(sys.stdin)["launchAsset"]["url"])')
curl -fsS --max-time 600 "$bundle" -o /dev/null
grep -q ready device-server.log
adb install "$development"
python3 "$here/android_account_journeys.py" "comes back after" || failed=1
for k in 2 3 4 5; do python3 "$here/android_account_journeys.py" "comes back after" || failed=1; done
exit "$failed"
