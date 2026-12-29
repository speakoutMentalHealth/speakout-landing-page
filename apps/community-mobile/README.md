# SpeakOut Community — native development client

A React Native / Expo / TypeScript development slice for Android and iOS, not a web wrapper. It leaves the existing website and Worker untouched. The client is not a production release and has no production sign-in path.

## Run locally
From the repository root:
```sh
cd apps/community-mobile
npm ci
npm run check
npm run bundle:check
npx expo start
```

Use a compatible Expo development client/device or generate native projects with `npx expo prebuild --no-install`. Expo Go support must be confirmed for SDK 58 and the required native modules. Actual Android builds require a matching Android SDK/JDK and device or emulator; iOS builds require a compatible Mac/Xcode environment. For local native execution use `npx expo run:android` and `npx expo run:ios`. Generated native folders and builds are intentionally ignored. No signing credential, permanent store IDs or store account is provisioned.

### Guest mode and synthetic staging sign-in
Default: guest, all ten departmental descriptions, facility directory and image bundled offline. Low-data mode hides the hero image; no local member records, analytics or background downloads. Links open the existing service in the browser; they do not forward an ID token or imply single sign-on between the OS browser and the app.

For an authorized tester only, copy `.env.example` to `.env`, set `EXPO_PUBLIC_SPEAKOUT_STAGE_AUTH=1`, restart Metro, and use a pre-approved **synthetic staging** account. Do not use real member credentials. The Firebase public configuration is reused from `js/firebase-config.js` and the staging API from `js/platform-config.js`. Auth uses explicit in-memory persistence. The client reads the signed-in account's own authoritative profile from Firestore using the existing rules; only exact `status: approved` and an established role are admitted. Each approved role opens its native workspace with relevant public department shortcuts. Only the student role receives the existing Worker learning-dashboard response at `POST /v1/learning/dashboard` with the user's Firebase ID token; the Worker must enforce authorization. No arbitrary API method, client-assigned UID, support-school context or update route is exposed. Refreshing reloads the current profile and, for students, their own dashboard. Protected role dashboard handoffs recheck approval, clear the native session and open the existing staging web route without passing credentials or tokens. A separate browser sign-in may be required. See [Community identity contract](../../docs/SPEAKOUT-COMMUNITY-IDENTITY.md). Leaving the app clears the private UI and signs out; stale asynchronous responses are discarded. Screen capture and OS multitasking snapshots need real-device hardening and acceptance before production.

Never commit a password, private key, service-account JSON, signing file or native build. This repository is public. The staging public Firebase web config is not a privileged secret. No real accounts, production writes, assessment operations, payment, child data, or private uploads are supported.

## Native device pilot artifacts

The separate **SpeakOut Community device pilot** GitHub Actions workflow compiles an installable Android APK with the template debug certificate (ARM64 and x86_64, standalone JS) and an unsigned iOS Simulator archive. It validates the Android package and permission manifest, then attempts an isolated offline emulator launch, public deep link, and staging guest-state smoke. No production credentials or distribution keys are used. Download only successful, verified artifacts for the development identifier; see [device acceptance checklist](../../docs/SPEAKOUT-NATIVE-DEVICE-ACCEPTANCE.md). Both artifacts enable the existing synthetic staging test gate and default to guest mode. Do not use real member passwords. iOS device installation still requires organizational Apple provisioning.

## Native screens
- Home and public offline directory, reusing existing SpeakOut outreach artwork and development launcher logo.
- Searchable department list plus conceptual facility view (not a physical map or venue).
- Public deep links, for example `speakout-community-dev://department/academy`; unknown, private and token-bearing links are ignored.
- SpeakOut Passport **read-only**, projecting learning progress, certificates and external provider credentials from the existing staging API. Empty results and errors are explicit; no invented credentials or courses.
- Account and low-data/shared-device controls.

## Acceptance required for next increment
- Run synthetic approved accounts for all ten established roles, plus pending/rejected/suspended account scenarios on Android and iOS. Compare Passport data against the existing staging browser for the same UID. Confirm logout, account switch, backgrounding, stale response rejection, offline connection errors, deep links, Accessibility/TalkBack/VoiceOver and large text at phone/tablet sizes.
- Validate backend token expiry, revocation policy, API origin handling, Firebase app restrictions, and credential status parity. Check integration of Google sign-in and recovery without exposing tokens. Review whether native Firebase SDK and encrypted private-device sessions are needed; this pilot deliberately has no persistent login.
- Implement native learning course actions only after server/rule/device parity is proven. No native tests grant authority to weaker rules or replace existing supervised exam/child/health safeguards.
- Use a separate release project/configuration only after owner approves permanent package identities, organization accounts, app icon, signed distribution, privacy and account-deletion process, and app store readiness. Do not use the development bundle IDs for production.

## Source ownership
This folder stays with the existing SpeakOut repository. Firebase Hosting and GitHub Pages exclusions in this PR prevent mobile project source and build outputs being included in public website hosting. The Git repository itself remains public. It is unrelated to deployment of the existing Worker.

## Native departmental workspaces — 23 December 2026

All ten directory departments now present distinct native workspaces. Existing browser services retain their original URLs, sessions and access policies. Academy exposes three worked guided-study examples, four bounded virtual laboratory models, the public Learn Anywhere collection and an illustrative community-session capacity planner. Library and Children’s Centre share the native offline collection of 46 unreviewed supplementary practice packs; the child view limits discovery to 13 Nursery and Primary 1–3 packs and explicitly requires guardian involvement. No licensed book downloads, approved course completion, child profiles or private records are simulated. The Contribution and Recreation workspaces also expose the same native session planner (no real event, reservation, enrolment or venue).

Public activity deep links use `speakout-community-dev://department/academy/activity/guided-study` (or other explicitly allowlisted department/activity pairs). Unknown paths, private IDs, credentials, query strings and fragments remain rejected. Activity progress is ephemeral, reset by navigation/backgrounding, and never submitted to the learning dashboard. Models and metadata are ported from the existing public web source; the repository parity suite checks the original examples, formulas, review status, IDs and destinations. All other authenticated, clinical, administration, media playback, payment and data workflows remain in their established services until dedicated authorized integration and native acceptance.

## Protected Academy lesson previews

In the staging-auth-enabled app, Explore → SpeakOut Academy → Browse Academy lessons loads the original protected server lesson collection through the new structured staging Worker endpoint. An approved account is rechecked before and after every read. Search, class and subject filters, lesson reader and ungraded self-checks use actual source content. The existing web catalogue retains its own gate. Private lesson text is not embedded or saved offline; no formal course progress or certificate writes are made. The endpoint needs authorized staging Worker deployment before live device testing. See [Academy integration contract](../../docs/SPEAKOUT-COMMUNITY-ACADEMY-INTEGRATION.md).


## Learn Anywhere — public offline practice

Home, Academy, Library and Children's Centre now open a native offline collection of all 46 existing original supplementary learning packs (8 public web sources). Search by class, subject or topic, filter by learning stage, read the complete practice and teaching guide without a network connection, and reveal the answer guide after attempting the activity. Children's Centre lists only the 13 nursery and lower-primary packs, with adult supervision. The same draft texts and review/safety notices are retained from the web; no curriculum or exam-preparation approval is implied. The existing web PWA Learn Anywhere hub remains the browser equivalent.

The generator `node scripts/generate-offline-packs.mjs` (run from this directory in a trusted checkout) extracts only the existing allowlisted public pages into static plain-text JSON and a public presentation data module; it records source SHA-256 and the native tests reject drift. No runtime web scripting, learner responses, account history, protected lessons, licensed books, or member data is included. Native offline content is updated by app releases, not a background download. Deep links accept only exact existing public draft IDs and the same department/guardian scope, for example `speakout-community-dev://department/library/activity/learning-catalog/pack/primary-home-learning-packs-1-math`.


## Community Access Mode

Home and Account can enter a separate guest-only native public learning view. Entering waits for the existing in-memory Firebase sign-out and clears private projections; if closure fails, the app does not enter the mode. The mode exposes only the bundled public practice collection, guided study and virtual labs. Large reading text is optional, no account/Passport/online services are rendered, and incoming department deep links cannot change the guest view. Exiting returns to ordinary Home as a guest. Backgrounding unmounts the presentation view and clears the native session under the existing shared-device policy.

The web version is a separate public-only presentation page with the same generated source pack texts, optional large text/full-screen controls and no account, storage or network/API integration. It is part of the optional PWA learning collection. It deliberately does **not** claim to clear browser-wide account state: users should sign out or open a guest/private browser window before projecting a shared computer.

## Unpublished production-auth candidate

The candidate build uses isolated identifiers `org.speakoutmentalhealth.community.candidate` on Android and iOS, and `speakout-community-candidate` as its own strict public deep-link scheme. It must not be submitted to Google Play or App Store Connect. It reads only the approved student's Passport dashboard in the fixed production environment; separate protected Academy, Library and clinical previews are staging-only. Classroom practice and other full workflows use the existing protected browser handoff without sharing tokens.

The gated candidate workflow builds an **unsigned Android App Bundle** and an **unsigned iOS Simulator archive**, verifying identifiers, manifest/bundle output, public guest launch and candidate links. No keystore, Apple private key, provisioning profile, paid service, signing secret or real member login is included. An unsigned candidate AAB is not a store-ready signed Android release and a simulator archive is not an IPA for TestFlight. Confirm the legal publisher, permanent store application IDs, owner-controlled Android upload key, Apple team and provisioning, privacy declarations and actual authorized device acceptance before final distribution.
