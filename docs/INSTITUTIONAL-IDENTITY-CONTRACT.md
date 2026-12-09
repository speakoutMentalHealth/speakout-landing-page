# Institutional identity and membership contract — first increment
Related #549, #546. Source inspection pinned to 9ed9fe1fb6a44f631dcc5fb915ad2b5158b78342. This is not a database migration or full production authorization review.

## Existing source owners
- users/{uid}: Firebase Auth UID plus role/status/schoolId/schoolVerificationStatus. Canonical approval is exact status approved (js/profile-approval.js). Legacy approved boolean or school code alone is not authorization.
- schools/{schoolId}: existing institutions; approved/active state used by platform API. Retain school ID, code for discovery only. Existing client school dashboard falls back to schoolCode; this is not a security boundary.
- schoolStudentRoster and schoolStudentRegistrations: existing server-managed student matching and registration locks. talent-access.js checks approved verified profile, linked active roster and exact school ID. schoolStaffRegistrations provides staff verification.
- parentStudentLinks: existing API creates pending link with hash of parent UID + student UID; status endpoint authorizes school/student decisions. Existing direct parent create rule did not require pending status. This increment closes that direct self-approval route and rejects forged review fields. Review existing records for provenance before relying on them for new access; no live records inspected or repaired.
- programmes: facilitatorIds and schoolId; existing facilitator-school.js links approved teacher profiles and optional active programme assignments. Preserve teacher role rather than inventing competing role names.
- forumRooms/forumAccessGrants/forumReleaseControls: existing gated community system. Keep all release controls; account approval alone is not a room grant.

## Required next contract
Separate learner identity from authentication. Managed learners without devices/email need stable non-login learner IDs, explicit guardian consent and assigned facilitator permissions, with an audited later link to a real authenticated account. Never create shared credentials or fabricated email accounts. Extend existing institution identifiers with an explicit centre type only after compatibility and migration review.

Parent onboarding must distinguish permission to submit a link request from full approval and Playground eligibility. Existing API requires both profiles approved before link approval; a new server-side pending-parent verification route/transaction is needed to avoid circular approval. Do not grant a pending parent general portal access or relax existing rules as a workaround. Require appropriate independent guardian verification (not student assent alone), approved school/centre, active linked learner and revocable verified link before Playground access. Define multi-child and school transfer handling; no automatic cross-school privilege.

Playground eligibility is separate from general forum entry. For new student rooms require approved account, active verified institution membership and appropriate age band; for teacher rooms verified current staff membership; for parents verified current child relationship; for facilitators active assignment and approved account. Moderation grants and age boundaries remain independent. Do not reuse a parent/student link as an adult age-verification grant. No unrestricted adult-minor contact. Fail closed on missing or stale evidence. Server/rules must enforce at every access, including revocation; client display is not security.

## Negative test matrix
Pending/suspended actors; forged parent approval; wrong school or empty school ID; non-student or unapproved child; revoked link/child or membership; parent with no verified child; unverified teacher; stale facilitator assignment; forged identity/role/age; cross-tenant record and room access; role changes and revoked grants while signed in. Only the direct parent link regression is implemented in this increment. Existing authorization tests and isolated staging are required before release.

## Deferred
Full user schema audit, backend link provenance and current membership verification for academic results, managed learner schema, centre/facilitator assignments, Playground room integration, migrations, live record inspection, privacy review and staged acceptance. No new collection, data migration, actual minor data, or payment activity in this PR.
