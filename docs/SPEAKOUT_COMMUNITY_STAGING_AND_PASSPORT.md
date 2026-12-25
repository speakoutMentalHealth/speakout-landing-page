# Integrated Community staging rollout and Passport

23 December 2026 — PR #620, app-first development branch. Production and store release are separate gates.

## Scope and shared identity
- The dedicated `community-passport.html` is the browser counterpart of the Android/iOS Passport, using the existing `/v1/learning/dashboard` account-owned read. Native and web share the same minimal projection. The existing course, certificate and provider credential submission services remain unchanged.
- Only currently approved students can use the unified student record view. Other approved roles are routed to their existing workspace. Record approval statuses are preserved; a pending credential is not a verified achievement. There is no public sharing, new achievement issuance, welfare/clinical information, identity token transfer, or offline private-record storage.
- The browser uses fresh server profile checks before and after the dashboard fetch, aborts stale reads, rejects wrong-owner or unexpected data, and removes the previous user's displayed records when hidden/offline/signed out. The Worker marks the protected dashboard response private/no-store. The service worker caches neither the Passport nor private APIs.
- Native remains an isolated development app; no permanent ID, signing, or production mobile sign-in is enabled.

## Staging admission
The existing Combined Release Acceptance workflow serializes shared staging use, rechecks the current PR, validates staging credentials and Firestore capacity, deploys branch rules and Worker, then runs its six existing acceptance suites. For **only** the same-repository PR #620 from `feature/community-app-first-native-foundation`, it subsequently verifies the staging credential project and local contracts and deploys **Hosting only** to the explicit project `speakout-portal-staging`. The default production project is never selected. The precise staged bytes and PWA revalidation are then checked for 20 files.

Live Community acceptance creates two random, synthetic student accounts and exact marked fixtures in staging, including a temporary published/draft news pair. It tests published-only feeds, protected native Passport/Academy/Library/MindCheck adapters, hosted browser account and Passport parity, account switching, approval revocation, private response caching and cleanup. All temporary records are verified by exact fixture marker before deletion; no real user data, assessment, case, funds, notification, registration or external media is involved. The public fixtures are removed before the protected tests. Cleanup fails the job if unsuccessful. Artifacts contain synthetic screenshots and a pass/fail report. Browser access is restricted to staging and Firebase public SDK/auth endpoints.

## Device regression
The prior Android APK build succeeded and reached offline learning and Media Centre navigation, but its public media request returned an empty online response even after Wi-Fi/cellular disable. The corrected smoke test refuses non-emulators, verifies a real emulator and root on the fresh CI image, and blocks the development app's exact UID's outbound IPv4 and IPv6 network traffic. The original offline network error assertions are maintained; inability to isolate the network fails rather than weakening the test. No firewall operations run on a member device.

## Release boundaries
- Staging Hosting success depends on the pre-existing staging service account's Hosting permissions and the concurrent release gate. The live status must be verified from CI and exact hosting bytes; merely starting a workflow is not deployment evidence.
- Actual Android APK/emulator and iOS simulator checks are separate, and native live adapters exercised in Node are not physical-phone sign-in evidence.
- No notification delivery, biometric credentials, protected offline downloads, construction plans, real member records, or store submissions are enabled by this phase. Production requires its distinct security, device, signing and organizational approval gates.


## Hosting credential admission (23 December 2026)
The previous release gate completed its six established suites, but Firebase CLI rejected Hosting project lookup. The independent `SpeakOut Community staging Hosting permissions` workflow now diagnoses that same protected credential using a five-minute, fixed-project, read-only OAuth assertion and Cloud Resource Manager `testIamPermissions`. It reports only predetermined permission names, HTTP status, safe error classifications, and whether the account already has IAM policy-edit permission. It does not print the account identity or any credential contents, change access, or access production. The Combined Release Acceptance workflow uses the same check before installing dependencies or deploying anything on the trusted Community PR. This avoids consuming staging capacity when Hosting admission is absent.

The check is a conservative admission signal, not proof of deployment readiness. A project administrator should verify the service account recorded in the existing protected staging credential and assign only required staging product-level access (Firebase Hosting Admin and API Keys Viewer as specified by Firebase CLI documentation). Never grant Owner/Editor, disclose a private key, or change the production project. Rerun the permission check after IAM propagation; then rerun the full release gate and verify actual Hosting bytes and synthetic fixture cleanup.
