# SpeakOut Community — app-first masterplan and first implementation
**Decision record: 22 December 2026.** Status: development architecture adopted as a staging-first increment; production framework, store identities and activation remain subject to device acceptance and organizational approval.

## 1. Source audit
Inspected the GitHub account `speakoutMentalHealth` and identified two existing products:
- `speakout-landing-page`, main at `a81b7d4aea384f89998b3c6ed4b90648024e5cd7` (PR #618: Academy access/draft lesson data). This is the principal existing institutional platform, despite its repository name. Public Launch Smoke and Lighthouse Readiness runs for that SHA were successful when checked. PR #619 (offline teacher planning) and several library release PRs remain open; native work must not supersede them.
- `MindCheck`, main at `daeefc58f993fbf8febb3e4e4942d18fc7849943` (PR #238: native-style wellbeing surfaces). Separate wellbeing website, PWA and assessment system. No changes to it in this increment.

The principal platform is a substantial HTML/JS/CSS application, with Firebase Auth and Firestore, Firebase Hosting/GitHub Pages configuration, a secure Cloudflare Worker, and production/staging routing. Source shows Spark-only constraint, not legacy Firebase Functions; private evidence uses R2 in production and authorized Cloudinary in staging. Existing web APIs, role/approval rules, school and guardian links, programme and learning records, library publication and credential review are implemented to different degrees. This is source/configuration evidence, not a production database, permission or end-to-end audit. No production credentials or live member data were accessed.

Existing contracts: `docs/speakout-mobile-integration.md`, `docs/PHASE-1-SECURITY-ROLLOUT.md`, `docs/INSTITUTIONAL-IDENTITY-CONTRACT.md`, `docs/COMMUNITY-OFFLINE-ACADEMIC-CONTRACT.md`, `docs/COMMUNITY-PHYSICAL-RESOURCES-FOUNDATION.md`, `js/platform-api.js`, `firebase/firestore.rules`, `workers/platform-api/src/index.js`. Issue #486 originally deferred native implementation. The newer app-first mandate changes the sequence; this PR begins the isolated device prototype, without changing any production release gate.

## 2. Shared architecture and framework decision
Android and iOS are the intended primary products; the browser remains a first-class institutional and desktop client. The shared source of identity is Firebase Auth UID, with canonical approved role/profile and the existing Worker enforcing operation-specific permissions. No replacement database, Auth service, account migration or duplicate learning records. Explicit staging versus production environments. MindCheck remains a separate protected support/assessment boundary until a privacy-reviewed interoperability contract is approved.

| Framework | Fit to audited code | Decision |
|---|---|---|
| Flutter | Native cross-platform and custom rendering; requires Dart adaptation of JS contracts and a separate integration path | Viable alternative if real-device requirements warrant |
| React Native / Expo / TypeScript | Shares language and API contracts, provides separate native presentation and native integrations; existing mobile blueprint already suggests it | Use for the first Android/iOS device prototype; Expo SDK 58, React Native 0.88, TypeScript |
| Capacitor | Can reuse website directly, but extensive existing browser-only navigation/storage/role surfaces and app-like value require careful integration | Do not use as the primary native strategy by default |
| Three.js | Existing browser JS ecosystem suitable for a future optional scene | Prototype separately using reviewed assets; native navigation always works. Not installed or implemented in this increment |

Current app source lives under `apps/community-mobile`. Read-only authenticated route matches existing learning dashboard. The public department registry embeds stable department identifiers and concept facility mappings; it is the starting metadata for future 3D scenes and campus masterplan, not construction drawings. Public browser links open a distinct browser rather than embedding the web product. Existing branded artwork is reused and no new real campus visuals are presented as built.

Development IDs: `org.speakoutmentalhealth.community.dev` on both platforms; custom scheme `speakout-community-dev`. Proposed production identifiers: `org.speakoutmentalhealth.community` on each platform, **not reserved or approved**. Check ownership, existing projects, store availability/organization and domain before committing permanent IDs.

## 3. Product delivery milestones and gates

| Increment | Scope | Exit evidence |
|---|---|---|
| 0 — audit and native slice (this PR) | Native navigation, offline public catalog, development deep links, staging-only student auth/profile and read-only learning dashboard/Passport; hosted-source exclusion; independent CI | Typecheck, contract tests, compatible dependencies, both Metro bundles, native prebuild; review draft PR; no release deployment |
| 1 — device/identity acceptance | Native Android/iOS test builds; synthetic student approval matrix, token handling, account recovery and existing sign-in methods; compare identical records across staging web and mobile | Real-device logs/screenshots using synthetic data, verified server and rules tests, login/logout/revoke/multi-account isolation and accessibility |
| 2 — native product journeys | Academy course discovery and authorized progression; approved library and rights-aware reader; saved learning; certificate/passport and applications; safe media; events and contribution workflows with permission checks | Full screen/device and end-to-end staging acceptance; preserve course grading, parent/school, forum and content review gates |
| 3 — native device value | Opt-in biometrics only after OS-backed credential storage review, verified Universal/App Links, contextual push, authorized camera/file upload, read-only/offline public downloads with version/integrity, meaningful low-data policy and shared-device experience | Secure storage, privacy, permissions and revocation tests; notifications without sensitive contents; offline/manifests/reconnect and performance tests |
| 4 — optional immersive experience | Three.js/3D campus and home prototype with stable department IDs; reduced motion, text fallback, memory/data budgets; no gating essential access on graphics | Accessible navigation parity; low-end Android/iOS/tablet responsiveness and failure fallback |
| 5 — controlled production release | Organizational ownership, permanent IDs, privacy and deletion, moderation/safeguarding, payments compliance, native signing, Google Play internal Android AAB testing and Apple TestFlight; assets, disclosures and review | Approved signed release artifacts, real devices, privacy/age rating/store-policy review, rollback and support plan; owner separately authorizes release |

This PR does not deploy rules, change backend code, create collections, enable payments, send notifications, publish a website, create new member accounts, enable production app sign-in or submit to stores. No actual AAB, APK or iOS archive is claimed. Test exports are JavaScript bundles for each platform, not installable binaries. Current device pilot supports existing approved synthetic students only.

## First increment verification
Local Node 24: TypeScript passed; all nine synthetic unit/contract tests passed; Expo dependency compatibility passed; Metro generated Android and iOS bundles with guest and staging-auth configurations; Expo prebuild generated both native project directories with the development identifiers. No Android SDK/emulator or macOS/Xcode was available for native compile, install or end-to-end device acceptance.

## 4. Data and safeguarding
Keep public department catalog separate from private learning, school, credential, child, welfare and clinical records. Canonical exact account approval, guardian/age and tenant checks must be server-enforced per action. Never weaken roles for mobile. All sensitive records stay in the appropriate service and no private child/assessment/counselling result is included in the Passport. Default shared-device/in-memory auth; no persistent private cache. Verify no cross-user leakage after sign-out, account change, backgrounding, or deep-link processing. Future Impact Passport is a consent-governed aggregate programme measure; no mental-health ranking or public disclosure. Native downloads limited to explicitly licensed and approved resources with revocation/version controls. Define emergency and professional referral pathways with programme owners before exposing native support actions.

## 5. Parallel institutional workstreams
The Digital Ecosystem is the delivery product above. The Physical Community plan is a separate implementation project in `docs/SPEAKOUT-PHYSICAL-COMMUNITY-MASTERPLAN.md`. The Institutional Sustainability and phased funding model is in `docs/SPEAKOUT-INSTITUTIONAL-SUSTAINABILITY.md`. Coordinate using stable department identifiers but do not conflate app feature readiness with facility readiness.

## 6. References for build validation
- Expo SDK compatibility: https://docs.expo.dev/versions/
- Expo and Firebase integration: https://docs.expo.dev/guides/using-firebase/
- Existing platform source and GitHub CI remain the evidence for source-level architecture; live staging and physical device validation are pending.

## Progressive web app — 23 December 2026

The third delivery client is an installable **SpeakOut Community PWA**, not a landing-page replacement or a WebView wrapper for the native products. The same browser application remains available on Android, iOS, tablets and desktops without installation. Existing native Expo clients, Firebase account identity and approved service/record routes remain distinct clients of the same platform; no separate PWA account system or backend is created.

- Entry: community.html; manifest has a stable origin-relative app ID /speakout-community, a relative start URL/scope for supported hosts, standalone display, branded standard/maskable PNG icons and an Apple touch icon.
- The Community home offers browser-specific install guidance, offline status, and explicit save/remove controls. The Learn anywhere directory (community-offline.html) links three public learning tools (including the four virtual labs) and eight existing supplementary draft packs. No progress synchronization is claimed for these private local practice examples.
- community-sw.js stores only its own versioned, exact public static allowlist. Downloads omit credentials, reject redirects, unexpected MIME types, private/no-store and identity-varying responses. No runtime response is added to offline storage. Four fixed lab selectors map to one static activity document; all other query-bearing requests, auth, API, admin, private records, payments, streaming and external origins pass through. The worker does not replace unrelated registered workers and deletes only its own obsolete, scope-specific caches.
- The shell is available offline after successful first setup. The learning collection requires an explicit download; removed or unsaved lessons redirect to the local directory during network failure. Browser storage can be cleared/evicted. A new shell version requires re-saving the learning collection to avoid stale educational code. Bump the worker version whenever the offline asset inventory/content changes. No private member content or clinical information is cached by this worker; existing browser authentication/session behavior is unchanged.
- Production host must serve HTTPS and the manifest, worker and public assets with correct MIME types and public cache semantics. Firebase Hosting headers explicitly mark the worker/manifest for revalidation. Actual iOS Safari Home Screen installation, Android handset installation, authenticated account/record parity, accessibility acceptance and signed native releases are separate gates. The private design viewer does not register a service worker or store an installable preview.
- CI checks Chromium manifest, installability, narrow/desktop layout, failed/successful anonymous downloads, network-off public learning interactions, exclusion of synthetic protected records and arbitrary tokens, and removal. The test fixture deliberately does not connect to Firebase or real users.

