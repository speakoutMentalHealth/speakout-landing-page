# SpeakOut Academic Progression System — restricted synthetic pilot

This implementation is an additive, fail-closed progression service for the existing School Campus member classroom, reachable through the existing Passport classroom link. It does not change the curriculum uploads, billing plan, other departments, student account records or existing supervised exam policies. The public resource library remains public; it does not grant academic credit. The new endpoint is not a general content-access control for files already served publicly.

## Release conditions

This branch is intentionally disabled by default and hard-restricted to the staging Firebase project. Only separately provisioned synthetic student grants can activate it. Do not set the staging flag until the synthetic policy, placement, and evidence fixtures have been provisioned and verified against the actual deployed Worker and Firestore emulator/staging rules. Do not transfer real children or real examination data into this pilot. There is no automatic production release.

## Protected records

Reuse the existing deny-all client root `communityAcademic/v1` (the Firestore fallback also excludes this collection). Only the trusted Worker/admin service account may write the following records:

- `progressionGrants/{uid}`: approved server-assigned initial grade, pinned curriculum version, current expiry, active and syntheticOnly flags. Never take placement from a profile's self-entered class.
- `progressionPolicies/{grade}--{version}`: approved immutable curriculum version with three terms, each containing required lesson IDs, assignments, and required subject IDs. Minimum continuous assessment/core subject 60%, overall 70%, exam 60% are proposed independent-learning defaults, not claims about school regulations. A real reviewed manifest must distinguish mandatory content from elective pathways and age-appropriate assessments.
- `progressionEvidence/{uid}/records/{grade}--{version}--{term}`: trusted verified evidence projection with exact grade/term/version/owner; reviewer and review ID; completed lesson/assignment IDs; per-subject scores; released exam result reference and score; distinct released promotion exam for Term 3. The service recomputes eligibility. Public quiz scores and student-set practice markers must never populate this projection.
- `progressionEnrollments/{uid}`: authoritative current grade, term, pinned version, completion state.
- `progressionAudits/{uid}/events/{eventId}`: immutable-in-workflow enrolment/advance receipts. Atomic transaction prevents concurrent double advancement.

Actual authoritative evidence producers and placement/manifest provisioning are NOT implemented by this branch. The pilot test suite uses only synthetic, in-memory fixtures; existing released exam records do not yet flow automatically into progression. Real rollout requires server-side linkage to the current exam, approved assignment and curriculum records; explicit source IDs and review provenance; school-specific policy and placement integration; placement assessment; recovery/reassessment workflow; migration and existing-user safeguards; private delivery of content if hard content access restriction is required; authenticated native/mobile parity. Keep these gates distinct from informal practice.

## Endpoints

All actions are authenticated POSTs with private/no-store responses. On a disabled/nonparticipating account, status returns enabled:false; mutation/access calls fail. On a participating account, only current approved students with a nonexpired grant can use progression.
- `status` — read class states and outstanding requirements.
- `enrol` — confirm the server-approved placement once.
- `access` — request grade and term; previous grades are revision, current unlocked terms are open, future classes/terms denied.
- `advance` — requires current grade and term to prevent replay/skips. Transaction rechecks all completed terms, promotion exam, next class approved policy, and writes audit. SS3 ends in completion.

## Acceptance

Run `node --test tests/phase-community-progression.test.mjs` (included in existing package test glob). Check staging browser with two synthetic student accounts including mixed grants, revoked grant, back navigation, direct deep links and term locks. Confirm Firestore client denial for each protected path, API no-store handling, and no real records changed. Existing public/other departmental journeys must remain unchanged. Keep production disabled until end-to-end acceptance and evidence ingestion complete.
