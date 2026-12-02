# SpeakOut mobile integration blueprint

Issue #486 is a future milestone. The current product is the website and shared backend. A future Android and iOS client should use the existing Firebase project, permanent UID, approved profile roles and Cloudflare Worker, with separate staging and production configuration. React Native with Expo and TypeScript is a candidate for a shared native client after a device prototype verifies Firebase sessions, media, notifications and accessibility. Reuse web design tokens, approved logos, copy and navigation structure. Browser HTML and CSS stay web presentation.

## Shared contracts

| Operation | Existing interface | Native integration boundary |
| --- | --- | --- |
| Sign-in and recovery | Firebase Authentication and approved profile | Use the existing account. Treat role and school access as server decisions. Handle expired sessions, email verification and approval states. |
| Find an institution | POST /v1/public/schools/resolve-code with schoolCode | Display the institution result. This lookup confers no permissions. |
| New school-linked signup | POST /v1/onboarding/school-user with the signed-in Firebase identity, schoolCode, role and required profile fields | Keep the existing account creation and school review. Standalone signup currently creates its profile through the Firestore client transaction in js/auth.js. Validate that path against equivalent native rules before shipping it. |
| Link an existing student | POST /v1/onboarding/student-affiliation with schoolCode and registrationNumber | Send a Firebase ID token. Success returns status pending_school_approval and schoolName. Invalid input uses 400, insufficient approval or wrong role 403, missing school 404, conflicting or existing affiliation 409. A repeated matching pending request returns the existing result. The request status does not change the approved account status. General learning stays accessible during review. |
| Learning and credentials | Existing learning, credential and certificate endpoints in js/platform-api.js | Load progress and certificates from the shared service under the same UID. Use public certificate verification only for intended public fields. |
| Competition | Existing /v1/talent and /v1/exams actions | Preserve school, roster, feature and examination checks. Public preparation may be linked separately. Supervised official examination delivery requires programme approval for each supported environment. |

Use HTTPS and JSON with Authorization: Bearer followed by the Firebase ID token for private endpoints. Refresh through the Auth SDK. Normalize API errors from HTTP status plus the server error message, distinguish offline from server errors, and retry reads or explicitly idempotent operations. Browser localStorage support-school context is privileged and must stay out of the student client. Validate post-sign-in routing and permission changes on a real device.

## Native integration requirements

- Use OS-backed secure storage where supported by the selected authentication integration. Keep tokens out of logs, URLs and analytics. Clear private state on sign-out, account reassignment and deletion.
- Define verified Android App Links and iOS Universal Links for public student resources, Academy and approved private routes. Require authentication and authorization after opening protected links. Use canonical HTTPS URLs without tokens or private identifiers.
- Ask for notification permission in context. Keep notification previews generic and verify signed-in account ownership after opening. Exclude wellbeing, school verification details, private results and child data from notification payloads.
- Cache only explicitly public, versioned text resources for offline use. Keep private results, exam questions and responses, wellbeing data and children’s profiles out of persistent caches. Add low-data controls, accessibility labels and reconnect states.
- Validate Firebase link and recovery flows, browser-dependent payments or uploads, WebView exclusions, TV provider restrictions, child safety, privacy and account deletion before releasing. Complete native test builds, signing, privacy disclosures and store submissions only in the future approved milestone.
