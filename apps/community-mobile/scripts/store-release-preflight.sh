#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
git_root=$(git rev-parse --show-toplevel)
[[ -z "$(git -C "$git_root" status --porcelain --untracked-files=no)" ]] || { echo "Use a clean reviewed checkout." >&2; exit 1; }
: "${SPEAKOUT_ACCEPTED_COMMIT:?Exact accepted release commit required}"
[[ "$(git -C "$git_root" rev-parse HEAD)" == "$SPEAKOUT_ACCEPTED_COMMIT" ]] || { echo "Release commit mismatch." >&2; exit 1; }
: "${SPEAKOUT_RELEASE_APPROVAL_REF:?Approval record required}"
: "${SPEAKOUT_PUBLISHER_COMPLIANCE_REF:?Reviewed publisher policy and export declaration record required}"
: "${SPEAKOUT_PRIVACY_ACCEPTANCE_REF:?Reviewed privacy, child safety and store data disclosure record required}"
: "${SPEAKOUT_RELEASE_VERSION:?Approved version required}"
: "${SPEAKOUT_ANDROID_VERSION_CODE:?Approved Android build number required}"
: "${SPEAKOUT_IOS_BUILD_NUMBER:?Approved iOS build number required}"
[[ "${SPEAKOUT_ALLOW_SIGNING:-}" == YES ]] || { echo "Publisher has not authorized production signing." >&2; exit 1; }
[[ "${EXPO_PUBLIC_SPEAKOUT_STAGE_AUTH:-}" != 1 ]] || { echo "Staging mode is forbidden in a store release." >&2; exit 1; }
export EXPO_PUBLIC_SPEAKOUT_PRODUCTION_AUTH=1 EXPO_PUBLIC_SPEAKOUT_STORE_RELEASE=1 SPEAKOUT_BUILD_PROFILE=store-release
node - <<'NODE'
const config=require('./app.config.js')({config:require('./app.json').expo});
if(config.android.package!=='org.speakoutmentalhealth.community'||config.ios.bundleIdentifier!=='org.speakoutmentalhealth.community'||config.scheme!=='speakout-community'||config.android.allowBackup!==false)throw new Error('Invalid production identity');
console.log('Permanent store identifiers and version validated. Approval references were supplied, not independently certified.');
NODE
