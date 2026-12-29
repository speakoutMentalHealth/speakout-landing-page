#!/usr/bin/env bash
# Isolated fixture only: this test never authorizes an actual signing or release.
set -euo pipefail
src="$(cd "$(dirname "$0")/.." && pwd)"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/scripts"
cp "$src/app.config.js" "$src/app.json" "$tmp/"
cp "$src/scripts/store-release-preflight.sh" "$tmp/scripts/"
git -C "$tmp" init -q
git -C "$tmp" add .
git -C "$tmp" -c user.name='Store preflight test fixture' -c user.email='fixture@example.invalid' commit -qm fixture
export SPEAKOUT_ACCEPTED_COMMIT="$(git -C "$tmp" rev-parse HEAD)"
export SPEAKOUT_RELEASE_APPROVAL_REF='synthetic-fixture-not-approval'
export SPEAKOUT_PUBLISHER_COMPLIANCE_REF='synthetic-fixture-not-approval'
export SPEAKOUT_PRIVACY_ACCEPTANCE_REF='synthetic-fixture-not-approval'
export SPEAKOUT_RELEASE_VERSION=1.0.0 SPEAKOUT_ALLOW_SIGNING=YES
unset EXPO_PUBLIC_SPEAKOUT_STAGE_AUTH SPEAKOUT_ANDROID_VERSION_CODE SPEAKOUT_IOS_BUILD_NUMBER
expect_fail() {
  if "$@" > "$tmp/preflight-test.log" 2>&1; then
    echo 'A malformed fixture unexpectedly passed' >&2
    exit 1
  fi
}
expect_fail env -u SPEAKOUT_RELEASE_PLATFORM bash "$tmp/scripts/store-release-preflight.sh"
expect_fail env SPEAKOUT_RELEASE_PLATFORM=android bash "$tmp/scripts/store-release-preflight.sh"
env SPEAKOUT_RELEASE_PLATFORM=android SPEAKOUT_ANDROID_VERSION_CODE=1 bash "$tmp/scripts/store-release-preflight.sh"
expect_fail env SPEAKOUT_RELEASE_PLATFORM=android SPEAKOUT_ANDROID_VERSION_CODE=0 bash "$tmp/scripts/store-release-preflight.sh"
expect_fail env SPEAKOUT_RELEASE_PLATFORM=ios bash "$tmp/scripts/store-release-preflight.sh"
env SPEAKOUT_RELEASE_PLATFORM=ios SPEAKOUT_IOS_BUILD_NUMBER=1 bash "$tmp/scripts/store-release-preflight.sh"
expect_fail env SPEAKOUT_RELEASE_PLATFORM=ios SPEAKOUT_IOS_BUILD_NUMBER=01 bash "$tmp/scripts/store-release-preflight.sh"
expect_fail env SPEAKOUT_RELEASE_PLATFORM=android SPEAKOUT_ANDROID_VERSION_CODE=1 EXPO_PUBLIC_SPEAKOUT_STAGE_AUTH=1 bash "$tmp/scripts/store-release-preflight.sh"
expect_fail env SPEAKOUT_RELEASE_PLATFORM=android SPEAKOUT_ANDROID_VERSION_CODE=1 SPEAKOUT_ALLOW_SIGNING=NO bash "$tmp/scripts/store-release-preflight.sh"
expect_fail env -u SPEAKOUT_PRIVACY_ACCEPTANCE_REF SPEAKOUT_RELEASE_PLATFORM=android SPEAKOUT_ANDROID_VERSION_CODE=1 bash "$tmp/scripts/store-release-preflight.sh"
echo ' ' >> "$tmp/app.json"
expect_fail env SPEAKOUT_RELEASE_PLATFORM=android SPEAKOUT_ANDROID_VERSION_CODE=1 bash "$tmp/scripts/store-release-preflight.sh"
echo '11 isolated signing-preflight fixtures passed; no signing performed.'
