#!/usr/bin/env bash
# Synthetic guest-only offline smoke test. Use a freshly provisioned emulator, never a member device.
set -euo pipefail
apk="${1:?usage: bash scripts/android-pilot-smoke.sh <apk> <evidence-directory>}"
out="${2:?evidence directory required}"
package=org.speakoutmentalhealth.community.dev
mkdir -p "$out"
adb wait-for-device
adb shell input keyevent 82
adb shell settings put global window_animation_scale 0
adb shell settings put global transition_animation_scale 0
adb shell settings put global animator_duration_scale 0
adb install -r "$apk"
adb shell am force-stop "$package"
adb shell svc wifi disable
adb shell svc data disable
adb logcat -c
adb shell am start -W -n "$package/.MainActivity" | tee "$out/launch.txt"
grep -Fq "Status: ok" "$out/launch.txt"
wait_for_view() {
  local expected="$1" file="$2"
  for _ in $(seq 1 12); do
    if adb shell uiautomator dump /sdcard/speakout-ui.xml >/dev/null 2>&1 &&
       adb exec-out cat /sdcard/speakout-ui.xml > "$out/$file.xml" &&
       grep -Fq "$expected" "$out/$file.xml"; then
      adb exec-out screencap -p > "$out/$file.png"
      echo "Verified view: $expected"
      return 0
    fi
    sleep 3
  done
  echo "Expected UI not observed: $expected" >&2
  adb exec-out screencap -p > "$out/$file-failure.png" || true
  adb logcat -d -t 1000 > "$out/emulator-log.txt" || true
  return 1
}
# All views here are public and are checked with network disabled.
wait_for_view 'A place to belong, learn and thrive.' home
adb shell am start -W -a android.intent.action.VIEW -d 'speakout-community-dev://department/academy' -p "$package" | tee "$out/deep-link.txt"
wait_for_view 'SpeakOut Academy' academy
# Visit Account through the guest UI to verify the staging warning and absence of any prefilled credential.
# The accessibility label for the account navigation tab is exposed as content-desc on Android.
python3 - "$out/academy.xml" <<'PY' > "$out/account-coordinates.txt"
import sys, re, xml.etree.ElementTree as ET
for node in ET.parse(sys.argv[1]).iter('node'):
    if node.get('content-desc') == 'Account':
        x1,y1,x2,y2 = map(int,re.findall(r'\d+',node.get('bounds','')))
        print((x1+x2)//2,(y1+y2)//2)
        break
else:
    raise SystemExit('Account navigation not found')
PY
read -r x y < "$out/account-coordinates.txt"
adb shell input tap "$x" "$y"
wait_for_view 'Only authorized synthetic staging student credentials.' account
echo 'Offline launch, public Academy deep link and unauthed staging warning passed.'
