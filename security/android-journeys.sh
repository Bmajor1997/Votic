#!/usr/bin/env bash
# Installs the preview release on the running emulator and completes the journeys in android_journeys.py.
set -euo pipefail
apk=$1
shift
here="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
trap 'adb logcat -d > device-logcat.txt || true; adb shell dumpsys media_session | head -60; grep -v AccessibilityNodeInfoDumper device-logcat.txt | grep -iE "tts|texttospeech|votic|speech|audiofocus|foreground" | tail -60' EXIT
adb wait-for-device
adb shell input keyevent KEYCODE_WAKEUP
adb shell wm dismiss-keyguard
for scale in window_animation_scale transition_animation_scale animator_duration_scale; do
  adb shell settings put global "$scale" 0
done
adb shell settings put secure show_ime_with_hard_keyboard 0
echo "Reading voice: $(adb shell settings get secure tts_default_synth) $(adb shell pm list packages tts | tr '\n' ' ')"
adb install -r "$apk"
adb push "$here/fixtures/Votic-journey.txt" /sdcard/Download/Votic-journey.txt
adb shell am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d file:///sdcard/Download/Votic-journey.txt
adb logcat -c
python3 "$here/android_journeys.py" "$@"
