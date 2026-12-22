#!/usr/bin/env bash
# Run on a native Android build runner with Android SDK 37 installed.
set -euo pipefail
apk="${1:?usage: bash scripts/verify-android-pilot.sh <apk> <evidence-directory>}"
out="${2:?evidence directory required}"
build_tools="${ANDROID_HOME:?Android SDK required}/build-tools/37.0.0"
mkdir -p "$out"
test -s "$apk"
"$build_tools/apksigner" verify --verbose --print-certs "$apk" > "$out/apk-signature.txt"
grep -Fq 'CN=Android Debug' "$out/apk-signature.txt"
"$build_tools/aapt2" dump badging "$apk" > "$out/apk-badging.txt"
grep -Fq "package: name='org.speakoutmentalhealth.community.dev'" "$out/apk-badging.txt"
grep -Fq 'arm64-v8a' "$out/apk-badging.txt"
grep -Fq 'x86_64' "$out/apk-badging.txt"
"$build_tools/aapt2" dump permissions "$apk" > "$out/apk-permissions.txt"
for permission in READ_EXTERNAL_STORAGE WRITE_EXTERNAL_STORAGE SYSTEM_ALERT_WINDOW VIBRATE CAMERA RECORD_AUDIO ACCESS_FINE_LOCATION ACCESS_COARSE_LOCATION READ_CONTACTS WRITE_CONTACTS; do
  if grep -Fq "android.permission.$permission" "$out/apk-permissions.txt"; then
    echo "Unexpected permission: android.permission.$permission" >&2
    exit 1
  fi
done
"${ANDROID_HOME}/cmdline-tools/latest/bin/apkanalyzer" manifest print "$apk" > "$out/apk-manifest.xml"
grep -Fq 'android:allowBackup="false"' "$out/apk-manifest.xml"
python3 - "$apk" <<'PY'
import sys, zipfile
with zipfile.ZipFile(sys.argv[1]) as apk:
    assert 'assets/index.android.bundle' in apk.namelist(), 'Standalone JS bundle missing'
    assert apk.getinfo('assets/index.android.bundle').file_size > 100_000, 'Embedded JS bundle unexpectedly small'
PY
sha256sum "$apk" | awk '{print $1}' > "$out/apk-sha256.txt"
echo 'Verified development package, debug certificate, ARM64/x86_64, standalone JS, permissions and backup settings.'
