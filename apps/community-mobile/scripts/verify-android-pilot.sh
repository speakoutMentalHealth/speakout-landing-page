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
# Current Play Store new-app/update target: Android 16 (API 36) or higher.
# Check the artifact itself, rather than trusting the project's declared SDK.
target_sdk=$(sed -n "s/^targetSdkVersion:'\([0-9][0-9]*\)'$/\1/p" "$out/apk-badging.txt")
[[ "$target_sdk" =~ ^[0-9]+$ ]] && (( target_sdk >= 36 )) || { echo 'APK target SDK is missing or below 36' >&2; exit 1; }
# Assess native SDK permissions from the final packaged manifest, not source alone.
# The pilot does not use native advertising ID or ad-services APIs.

"$build_tools/aapt2" dump permissions "$apk" > "$out/apk-permissions.txt"
for permission in READ_EXTERNAL_STORAGE WRITE_EXTERNAL_STORAGE SYSTEM_ALERT_WINDOW VIBRATE CAMERA RECORD_AUDIO ACCESS_FINE_LOCATION ACCESS_COARSE_LOCATION READ_CONTACTS WRITE_CONTACTS; do
  if grep -Fq "android.permission.$permission" "$out/apk-permissions.txt"; then
    echo "Unexpected permission: android.permission.$permission" >&2
    exit 1
  fi
done
for permission in com.google.android.gms.permission.AD_ID android.permission.ACCESS_ADSERVICES_AD_ID android.permission.ACCESS_ADSERVICES_ATTRIBUTION; do
  if grep -Fq "name='$permission'" "$out/apk-permissions.txt"; then
    echo "Unexpected advertising-related permission: $permission" >&2
    exit 1
  fi
done
# Verify packaged native dependency ELF segments AND uncompressed ZIP offsets.
# Google Play will also require a separate check of the eventual signed AAB
# and device runtime. This APK is explicitly a development-only artifact.
python3 "$(dirname "$0")/verify-native-page-size.py" "$apk" | tee "$out/apk-elf-16k.txt"
"$build_tools/zipalign" -c -P 16 -v 4 "$apk" | tee "$out/apk-zipalign-16k.txt"
"${ANDROID_HOME}/cmdline-tools/latest/bin/apkanalyzer" manifest print "$apk" > "$out/apk-manifest.xml"
grep -Fq 'android:allowBackup="false"' "$out/apk-manifest.xml"
python3 - "$apk" <<'PY'
import sys, zipfile
with zipfile.ZipFile(sys.argv[1]) as apk:
    assert 'assets/index.android.bundle' in apk.namelist(), 'Standalone JS bundle missing'
    assert apk.getinfo('assets/index.android.bundle').file_size > 100_000, 'Embedded JS bundle unexpectedly small'
PY
sha256sum "$apk" | awk '{print $1}' > "$out/apk-sha256.txt"
echo 'Verified development package, debug certificate, ARM64/x86_64, standalone JS, target SDK, permissions, 16 KiB native/ZIP alignment and backup settings.'
