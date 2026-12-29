#!/usr/bin/env bash
# Inspect the exact unsigned candidate without ever using a production signing key.
set -euo pipefail
bundle="${1:?usage: verify-android-bundle-candidate.sh <aab> <evidence-dir> <bundletool-jar>}"
out="${2:?evidence directory required}"
tool="${3:?bundletool JAR required}"
# The installable test artifact must stay outside the uploaded evidence directory.
test_apk="${4:?private temporary test APK path required}"
build_tools="${ANDROID_HOME:?Android SDK required}/build-tools/37.0.0"
mkdir -p "$out"
test -s "$bundle"
test -s "$tool"
java -jar "$tool" validate --bundle="$bundle" | tee "$out/bundle-validate.txt"
java -jar "$tool" dump config --bundle="$bundle" > "$out/bundle-config.txt"
grep -F 'PAGE_ALIGNMENT_16K' "$out/bundle-config.txt"
java -jar "$tool" dump manifest --bundle="$bundle" --module=base > "$out/bundle-manifest.xml"
python3 - "$out/bundle-manifest.xml" <<'PY'
import sys, xml.etree.ElementTree as ET
root = ET.parse(sys.argv[1]).getroot()
a = '{http://schemas.android.com/apk/res/android}'
assert root.get('package') == 'org.speakoutmentalhealth.community.candidate', 'Candidate identity mismatch'
sdk = root.find('uses-sdk')
assert sdk is not None and int(sdk.get(a+'targetSdkVersion', '0')) >= 36, 'Target SDK below 36'
app = root.find('application')
assert app is not None and app.get(a+'allowBackup') == 'false', 'Unexpected backup setting'
assert app.get(a+'debuggable', 'false') == 'false', 'Unexpected debuggable release'
blocked = {'com.google.android.gms.permission.AD_ID','android.permission.ACCESS_ADSERVICES_AD_ID',
           'android.permission.ACCESS_ADSERVICES_ATTRIBUTION'}
blocked |= {'android.permission.'+ name for name in ('READ_EXTERNAL_STORAGE','WRITE_EXTERNAL_STORAGE',
    'SYSTEM_ALERT_WINDOW','VIBRATE','CAMERA','RECORD_AUDIO','ACCESS_FINE_LOCATION',
    'ACCESS_COARSE_LOCATION','READ_CONTACTS','WRITE_CONTACTS')}
actual={e.get(a+'name') for e in root if e.tag.startswith('uses-permission')}
assert not blocked.intersection(actual), f'Unexpected permissions: {sorted(blocked.intersection(actual))}'
print('Verified unsigned candidate ID, target SDK, no unexpected sensitive/advertising permissions, backup and debug settings.')
PY
python3 "$(dirname "$0")/verify-native-page-size.py" --bundle "$bundle" | tee "$out/bundle-elf-16k.txt"
# Test signing only. This disposable key never leaves this runner and is not
# used for the unsigned AAB, the permanent application ID or store signing.
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
keytool -genkeypair -keystore "$tmp/test.jks" -storetype JKS -storepass android -keypass android \
  -alias candidate-test -keyalg RSA -keysize 2048 -validity 1 -dname 'CN=SpeakOut Candidate Test' >/dev/null 2>&1
java -jar "$tool" build-apks --bundle="$bundle" --output="$tmp/test.apks" --mode=universal \
  --ks="$tmp/test.jks" --ks-key-alias=candidate-test --ks-pass=pass:android --key-pass=pass:android
unzip -p "$tmp/test.apks" universal.apk > "$test_apk"
"$build_tools/apksigner" verify --print-certs "$test_apk" | tee "$out/test-apk-signer.txt"
"$build_tools/zipalign" -c -P 16 -v 4 "$test_apk" | tee "$out/test-apk-zipalign-16k.txt"
python3 "$(dirname "$0")/verify-native-page-size.py" "$test_apk" | tee "$out/test-apk-elf-16k.txt"
sha256sum "$test_apk" | awk '{print $1}' > "$out/test-apk-sha256.txt"
printf 'Universal APK signed only with a disposable test certificate. Not for store upload or public installation.\n'
