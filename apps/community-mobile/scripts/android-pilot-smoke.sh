#!/usr/bin/env bash
# Synthetic guest-only offline smoke test. Use a freshly provisioned emulator, never a member device.
set -euo pipefail
apk="${1:?usage: bash scripts/android-pilot-smoke.sh <apk> <evidence-directory>}"
out="${2:?evidence directory required}"
package=org.speakoutmentalhealth.community.dev
mkdir -p "$out"
timeout 30 adb wait-for-device
# The CI emulator may retain an Ethernet/NAT route after wifi and cellular are disabled.
# Never change firewall settings on a physical or member device.
case "$(adb get-serialno)" in emulator-*) ;; *) echo 'Refusing to run offline firewall test on a non-emulator' >&2; exit 1;; esac
adb shell getprop ro.kernel.qemu | tr -d '\r' | grep -Fxq 1
# A freshly booted adbd can briefly disconnect while restarting as root.
# Retry only this connection transition, with an explicit deadline, then
# require root before applying the per-UID dual-stack isolation below.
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
# Reject outbound IPv4 AND IPv6 sockets belonging to the exact development app UID.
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
printf 'Development app UID %s isolated by both IPv4 and IPv6 OUTPUT rules.\n' "$app_uid" > "$out/network-isolation.txt"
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
wait_for_view 'Only authorized synthetic staging credentials.' account
echo 'Offline launch, public Academy deep link and unauthed staging warning passed.'

# Public activity deep links must resolve only to allowlisted native tools. Keep the
# network disabled for every action; no browser or real account is used.
open_activity() {
  local department="$1" activity="$2"
  adb shell am start -W -a android.intent.action.VIEW -d "speakout-community-dev://department/$department/activity/$activity" -p "$package" | tee "$out/$department-$activity-link.txt"
  grep -Fq 'Status: ok' "$out/$department-$activity-link.txt"
}
tap_label() {
  local label="$1"
  local attempt
  for attempt in $(seq 1 7); do
    adb shell uiautomator dump /sdcard/speakout-ui.xml >/dev/null 2>&1 || continue
    adb exec-out cat /sdcard/speakout-ui.xml > "$out/activity-current.xml"
    local coords
    coords="$(python3 - "$out/activity-current.xml" "$label" <<'PY'
import re,sys,xml.etree.ElementTree as ET
root=ET.parse(sys.argv[1])
matches=[]
for node in root.iter('node'):
    if sys.argv[2] in (node.get('text'),node.get('content-desc')) and node.get('enabled')=='true':
        b=[int(x) for x in re.findall(r'\d+',node.get('bounds',''))]
        if len(b)==4 and b[2]>b[0] and b[3]>b[1]:
            matches.append(((b[2]-b[0])*(b[3]-b[1]),(b[0]+b[2])//2,(b[1]+b[3])//2))
if matches:
    _,x,y=max(matches); print(x,y)
PY
)"
    if [ -n "$coords" ]; then
      local x y
      read -r x y <<< "$coords"
      adb shell input tap "$x" "$y"
      return 0
    fi
    # Derive swipe coordinates from the provisioned emulator display size.
    local size width height
    size="$(adb shell wm size | tail -1 | tr -d '\r' | awk '{print $NF}')"
    width="${size%x*}"; height="${size#*x}"
    adb shell input swipe "$((width/2))" "$((height*76/100))" "$((width/2))" "$((height*32/100))" 350
  done
  echo "Activity action not visible: $label" >&2
  adb exec-out screencap -p > "$out/activity-action-failure.png" || true
  return 1
}
# The protected Academy entry is reachable but must not expose private lesson content to a guest.
adb shell am start -W -a android.intent.action.VIEW -d 'speakout-community-dev://department/academy' -p "$package" | tee "$out/academy-protected-link.txt"
wait_for_view 'Browse Academy lessons' academy-protected-entry scroll
tap_label 'Browse Academy lessons'
wait_for_view 'Use your approved SpeakOut account to open the protected Academy collection.' academy-protected-guest
if grep -Fq 'Find a lesson' "$out/academy-protected-guest.xml"; then
  echo 'Protected catalogue unexpectedly visible to guest' >&2
  exit 1
fi
open_activity academy guided-study
wait_for_view 'Equivalent fractions' guided-study
tap_label '3/6'
tap_label 'Check answer'
# Result may sit just below the submit button; inspect before scrolling.
wait_for_view 'Correct!' guided-study-feedback scroll
open_activity academy virtual-labs
wait_for_view 'Fraction studio' fraction-lab
tap_label 'Increase Selected parts'
# Feedback is a live React Native calculation, not a captured static web page.
wait_for_view '3/4 = 3/4' fraction-lab-result scroll
open_activity library learning-catalog
wait_for_view 'Learn Anywhere' resource-index
tap_label 'Search learning packs'
adb shell input text Mathematics
wait_for_view '12 learning packs' resource-search scroll
# A fresh native reader is reached through a strictly allowlisted public deep link;
# the app UID still has both IPv4 and IPv6 OUTPUT denied.
adb shell am start -W -a android.intent.action.VIEW -d 'speakout-community-dev://department/library/activity/learning-catalog/pack/primary-home-learning-packs-1-math' -p "$package" | tee "$out/pack-reader-link.txt"
wait_for_view 'Counting and comparing numbers to 20' pack-reader
wait_for_view 'Count objects up to 20 and identify which of two small groups has more.' pack-reader-content scroll
tap_label 'Show answer guide'
wait_for_view 'Hide answer guide' pack-reader-answers
adb shell input keyevent 4
wait_for_view 'Learn Anywhere' pack-reader-back
open_activity children learning-catalog
wait_for_view '13 learning packs' guardian-index scroll
adb shell am start -W -a android.intent.action.VIEW -d 'speakout-community-dev://department/children/activity/learning-catalog/pack/senior-secondary-home-learning-packs-2-math' -p "$package"
# Android may background/reopen the Activity while delivering a rejected URI.
# The shared-device policy then resets to public Home. Either public Home or
# the existing restricted collection is valid; the older pack must never open.
sleep 3
adb shell uiautomator dump /sdcard/speakout-ui.xml >/dev/null
adb exec-out cat /sdcard/speakout-ui.xml > "$out/guardian-blocked-reader.xml"
grep -Eq '13 learning packs|A place to belong, learn and thrive\.' "$out/guardian-blocked-reader.xml"
if grep -Fq 'Quadratic expressions' "$out/guardian-blocked-reader.xml"; then
  echo 'Older learner pack unexpectedly opened in the Children’s Centre' >&2; exit 1
fi
adb exec-out screencap -p > "$out/guardian-blocked-reader.png"
open_activity children learning-catalog
wait_for_view '13 learning packs' guardian-after-blocked-reader scroll
open_activity recreation community-planner
wait_for_view 'Community session planner' community-planner
echo 'Native public activities, offline interactive reactions and guardian resource filtering passed.'

# Presentation mode must be a guest-only native screen, isolated from all ordinary
# navigation even if a public department deep link arrives while it is open.
tap_label 'Home'
tap_label 'Community Access Mode'
wait_for_view 'Learn together.' access-mode
if grep -Eq 'content-desc="(Passport|Account)"' "$out/access-mode.xml"; then
  echo 'Private navigation appeared in guest presentation mode' >&2; exit 1
fi
tap_label 'Toggle large reading text'
wait_for_view 'Large reading text' access-mode-large
python3 - "$out/access-mode-large.xml" <<'PY_CHECK'
import sys,xml.etree.ElementTree as ET
assert any(n.get('content-desc')=='Toggle large reading text' and n.get('checked')=='true' for n in ET.parse(sys.argv[1]).iter('node')), 'Large reading text switch did not activate'
PY_CHECK
adb shell am start -W -a android.intent.action.VIEW -d 'speakout-community-dev://department/academy' -p "$package"
wait_for_view 'Learn together.' access-mode-deep-link
tap_label 'Exit Community Access Mode'
wait_for_view 'A place to belong, learn and thrive.' access-mode-exit
echo 'Native Community Access Mode passed offline guest navigation isolation.'


# Separate public media journeys must be usable without accounts or internet.
adb shell am start -W -a android.intent.action.VIEW -d 'speakout-community-dev://department/media/channels' -p "$package" | tee "$out/media-centre-link.txt"
wait_for_view 'Stories that bring us together.' media-centre
# No network is enabled: explicitly loading a remote catalogue must fail honestly.
tap_label 'Load video catalogue'
wait_for_view 'The catalogue could not be loaded.' media-offline scroll
adb shell am start -W -a android.intent.action.VIEW -d 'speakout-community-dev://department/children/family-media' -p "$package" | tee "$out/kiddies-centre-link.txt"
wait_for_view 'Small moments. Big discoveries.' kiddies-centre
wait_for_view 'Ages 3–5' kiddies-learning-stages scroll
if grep -Fq 'Discover published videos' "$out/kiddies-learning-stages.xml"; then
  echo 'General TV catalogue unexpectedly displayed in family learning' >&2
  exit 1
fi
echo 'Native Media Centre, offline catalogue recovery and separate Kiddies learning stages passed.'

# Participation directories work without a session; the feed must fail honestly offline.
adb shell am start -W -a android.intent.action.VIEW -d 'speakout-community-dev://department/events/participate' -p "$package" | tee "$out/events-link.txt"
wait_for_view 'Find your next connection.' events
tap_label 'Load published events & news'
wait_for_view 'The public feed could not be loaded.' events-offline scroll
adb shell am start -W -a android.intent.action.VIEW -d 'speakout-community-dev://department/contribution/participate' -p "$package" | tee "$out/contribution-link.txt"
wait_for_view 'Make your time matter.' contribution
wait_for_view 'Volunteer with us' contribution-paths scroll
adb shell am start -W -a android.intent.action.VIEW -d 'speakout-community-dev://department/welfare/participate' -p "$package" | tee "$out/welfare-link.txt"
wait_for_view 'Find the right support.' welfare
wait_for_view 'Your privacy comes first' welfare-privacy scroll
echo 'Native community events, contribution and welfare directories passed offline navigation.'
