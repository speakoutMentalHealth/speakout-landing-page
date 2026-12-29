#!/usr/bin/env bash
# Synthetic guest-only offline smoke test. Use a freshly provisioned emulator, never a member device.
set -euo pipefail
apk="${1:?usage: bash scripts/android-candidate-16k-smoke.sh <apk> <evidence-directory>}"
out="${2:?evidence directory required}"
package=org.speakoutmentalhealth.community.candidate
mkdir -p "$out"
timeout 30 adb wait-for-device
# The CI emulator may retain an Ethernet/NAT route after wifi and cellular are disabled.
# Never change firewall settings on a physical or member device.
case "$(adb get-serialno)" in emulator-*) ;; *) echo 'Refusing to run offline firewall test on a non-emulator' >&2; exit 1;; esac
adb shell getprop ro.kernel.qemu | tr -d '\r' | grep -Fxq 1
# A freshly booted adbd can briefly disconnect while restarting as root.
# Retry only this connection transition, with an explicit deadline, then
# require root before applying the per-UID dual-stack isolation below.
adb shell getconf PAGE_SIZE | tr -d '\r' | tee "$out/page-size.txt" | grep -Fxq 16384
root_ready=0
for attempt in 1 2 3 4 5 6; do
  if timeout 15 adb wait-for-device && timeout 10 adb shell getprop ro.kernel.qemu | tr -d '\r' | grep -Fxq 1; then
    timeout 15 adb root || true
    if timeout 20 adb wait-for-device &&
       [ "$(timeout 5 adb shell id -u 2>/dev/null | tr -d '\r' || true)" = 0 ]; then
      root_ready=1
      break
    fi
  fi
  echo "ADB root transition not ready (attempt $attempt); waiting for emulator reconnect."
  sleep 3
done
test "$root_ready" = 1
# SDK emulator launcher ignores the obsolete -dpi-device flag; set the
# effective compact-phone logical viewport explicitly after the boot.
adb shell wm size 1080x1920
adb shell wm density 420
adb shell wm size | tee "$out/display-size.txt"
adb shell wm density | tee "$out/display-density.txt"
adb shell input keyevent 82
adb shell settings put global window_animation_scale 0
adb shell settings put global transition_animation_scale 0
adb shell settings put global animator_duration_scale 0
adb install -r "$apk"
adb shell am force-stop "$package"
adb shell svc wifi disable
adb shell svc data disable
# Reject outbound IPv4 AND IPv6 sockets belonging to the exact candidate app UID.
# This is an ephemeral, freshly provisioned Google APIs emulator. Fail closed if
# either firewall rule cannot be applied; disabling radios alone is not evidence.
app_uid="$(adb shell cmd package list packages -U "$package" | tr -d '\r' | awk -v p="package:$package" '$1==p && $2 ~ /^uid:[0-9]+$/ {sub(/^uid:/,"",$2); print $2}')"
[[ "$app_uid" =~ ^[0-9]+$ ]] && [ "$app_uid" -ge 10000 ]
for table in iptables ip6tables; do
  adb shell "$table" -I OUTPUT 1 -m owner --uid-owner "$app_uid" -j REJECT
  adb shell "$table" -C OUTPUT -m owner --uid-owner "$app_uid" -j REJECT
  adb shell "$table" -S OUTPUT > "$out/$table-offline.txt"
  grep -Fq -- "--uid-owner $app_uid" "$out/$table-offline.txt"
done
printf 'Candidate app UID %s isolated by both IPv4 and IPv6 OUTPUT rules.\n' "$app_uid" > "$out/network-isolation.txt"
adb logcat -c
adb shell am start -W -n "$package/.MainActivity" | tee "$out/launch.txt"
grep -Fq "Status: ok" "$out/launch.txt"
wait_for_view() {
  local expected="$1" file="$2" scroll="${3:-}"
  local attempt
  for attempt in $(seq 1 12); do
    if adb shell uiautomator dump /sdcard/speakout-ui.xml >/dev/null 2>&1 &&
       adb exec-out cat /sdcard/speakout-ui.xml > "$out/$file.xml" &&
       grep -Fq "$expected" "$out/$file.xml"; then
      adb exec-out screencap -p > "$out/$file.png"
      echo "Verified view: $expected"
      return 0
    fi
    if [ "$scroll" = scroll ] && [ "$attempt" -ge 2 ] && [ "$attempt" -le 7 ]; then
      local size width height
      size="$(adb shell wm size | tail -1 | tr -d '\r' | awk '{print $NF}')"
      width="${size%x*}"; height="${size#*x}"
      adb shell input swipe "$((width/2))" "$((height*72/100))" "$((width/2))" "$((height*40/100))" 300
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
adb shell am start -W -a android.intent.action.VIEW -d 'speakout-community-candidate://department/academy' -p "$package" | tee "$out/deep-link.txt"
wait_for_view 'SpeakOut Academy' academy
# Visit Account through guest UI; never enter credentials or permit network access.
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
wait_for_view 'SpeakOut account sign-in' account
echo '16 KiB offline cold launch, Academy deep link and candidate sign-in entry passed; no credentials entered.'
