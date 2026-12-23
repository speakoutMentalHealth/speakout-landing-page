# SpeakOut Community — MindCheck integration

## Implemented design
The native React Native Android/iOS clients and the responsive Community web app use one set of ten fixed MindCheck journeys. The Community hub is a navigation and privacy surface, not a substitute assessment engine. All six adult journeys are routed through the existing MindCheck age-entry page, then to the selected existing service only if the submitted age falls in the adult band. The separate MindCheck repository PR #239 implements the safe route preference. Until that change is released, the existing age-entry may open the general home page instead of the selected adult section.

Public resources, contact, youth age entry, and privacy routes remain available without Community sign-in. The browser continues to own its age-entry navigation, screening forms, diary, mood history, safety reporting, and AI authorization. Community does not capture, transmit, synchronize, score, or store those data. No assessment, health outcome or access status appears in Passport, school dashboards, impact rankings, or notification previews. Browser-local data remains browser-local; shared-device users should use MindCheck's existing privacy/device controls.

## Read-only account integration
The new `POST /v1/mindcheck/community-status` route is **staging only**, requires an approved current Firebase member and an empty request, and reuses the existing adult grant validity policy. It checks only the current user's grant and consent, and rechecks the approved profile. It returns minimal booleans, no DOB, subject identifiers, reviewer detail, tokens, assessment data or grant records. Consent is recognized only for the current reviewed adult account and current consent version. The route cannot create, approve, revoke or mint anything, and does not apply support-school context. Native and web both use explicit user-initiated requests, no persistent caches, and clear displayed status on identity change/background/navigation or after one minute. External handoffs use fixed URLs and clear native session data first; never transfer the native Firebase token or adult token to a URL or WebView. The existing MindCheck issuer and authenticated AI pilot remain unchanged.

## Release sequence
1. Verify the MindCheck age-entry unit and browser tests in the standalone project PR #239; no deployment from this draft branch.
2. Verify Community native checks, both bundle configurations, isolated web browser tests, existing Worker tests and staging/production dry runs.
3. Stage the Worker read-only endpoint and Community web app under the existing staging project, using synthetic approved adult, unreviewed, revoked and youth-path fixtures. Production MindCheck status route stays disabled; do not copy stage identity/grants to live accounts.
4. Test iOS and Android devices: deep link to the public department, explicit staging check, account switch, background, expired grant, no access, low data, screen readers, browser launch, and error paths. Test actual production browser age-entry paths only after the standalone change has been approved and safely released. No live health information is required for testing.
5. Before future native clinical features or cross-device storage, conduct clinical and safeguarding review, establish instrument licensing, consent and retention/deletion policies, and complete platform store privacy review. Browser handoff intentionally avoids creating a second assessment engine or health database.

## Verification
Use `node --test tests/phase-speakout-community-mindcheck.test.mjs`, native `npm run check`, both bundle exports, and dedicated browser workflow. Existing MindCheck token/consent/authorization rules and screening instruments are not altered by this integration.
