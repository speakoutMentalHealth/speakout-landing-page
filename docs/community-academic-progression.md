# SpeakOut Academic Progression System — controlled rollout

This additive service integrates the School Campus member classroom and its existing Passport entry point. It deliberately separates academic credit from unreviewed public practice markers, does not change other departments, does not modify curriculum uploads and does not require Firebase Blaze. Public supplementary curriculum assets remain public; these gates control the private academic journey and progression, not files already published on a public site or repository.

## Safety and release gates

Only the staging Firebase project can enable the service; synthetic student, verified school staff and independent central operator accounts are required for new grants and review actions. The production Worker is fail-closed. The staging configuration enables the guarded pilot, but ordinary accounts without a grant do not participate. Never use real children, real exam marks, or production credentials in this pilot. The automated hosted staging test creates uniquely scoped synthetic records/authentication accounts and removes them in cleanup.

## Protected records and authority

All progression records are under the existing client-denied `communityAcademic/v1` root:
- `progressionPolicyProposals/{grade}--{version}`: pinned source commit and review reference, mandatory subject/lesson/assignment IDs and thresholds. Proposed by a synthetic central operator, approved by a different synthetic central operator. Approved policies under `progressionPolicies` are immutable per version.
- `progressionGrants/{uid}`: server-approved class placement from the verified school roster, curriculum version, school ID, expiry and synthetic marker. Established once; not inferred from self-entered profile class.
- `progressionAssessmentPlans/{school}/records/{grade}--{version}--{term}` and `progressionExamBindings/{school}/records/{examId}`: unique, immutable approved bindings to separate scheduled CBT exams from the same school and class; no talent exams, no reused IDs across terms/subjects.
- `progressionSubmissions/{uid}/records/{grade}--{version}--{term}`: scoped school administrator submits exact reviewed activity IDs and attestation reference. Independent central operator review is required. Submitting or correcting a mark does not automatically count as academic achievement.
- `progressionEvidence/{uid}/records/{grade}--{version}--{term}`: verified projection only. The review reads the existing protected `examSchools/{school}/exams/{examId}`, released attempt and candidate result records. Scores are computed from released marks, never supplied by clients. Batch reads run inside a Firestore transaction, reducing network requests without altering billed document reads. Nursery policies instead require age-appropriate, reviewed educator observations and do not require scored examinations.
- `progressionEnrollments/{uid}`: authoritative current class, term, pinned version and completion state.
- `progressionAudits/{uid}/events/{eventId}`, `progressionReviewAudit/{uid}/events/{eventId}`: atomic enrolment, advancement, submission, review and revocation audit records.

## Authenticated API

Use `POST /v1/community-progression/{action}`; private/no-store. All actor authorization is verified against current server records. Exact request field definitions are in `community-progression-operator.js`.

- Student: `status`, `enrol`, `access`, `advance`. Previous classes are revision, the current unlocked term is available, future classes/terms denied. Every advancement recomputes readiness from all relevant term evidence. Promotion requires all three terms, the separate released promotion exam for Primary–SS3, and an approved policy for the next grade. SS3 completion is final.
- Central operator: `operator-policy-propose`, `operator-policy-approve`, `operator-place`, `operator-assessment-plan`, `operator-review`, `operator-revoke`.
- Verified school administrator: `staff-submit`. School scope, roster, grant, class, policy and approved learner are checked; independent reviewer can reject, approve, or revoke evidence. Corrected evidence preserves audit history. Existing self-reported practice is never a source of verified marks.

## Remaining production admission requirements

This is a controlled institutional pilot, not a claim that all 15 classes already have independently approved curriculum policies. Obtain actual reviewed required subject/lesson/assignment manifests per grade and selected pathways, genuine approved assessment plans, supervised placement and guardian/school authorization as appropriate. School authorities retain their existing official roster promotion workflow; progression does not silently rewrite school enrolment. The non-school independent learner placement and private supervised examination flow, school-specific operator interface, student-friendly recovery/reassessment workflow, migration, profile/grant renewal and production/mobile release still require acceptance. For hard access control over the lesson content itself, migrate gated files to private hosting/source storage (public repository assets cannot be made confidential merely by a padlock).

Use the proposed defaults of 100% mandatory lesson/assignment evidence; 60% CA and subject minimum; 70% overall; 60% exam only where approved. Nursery uses guided readiness observations. These are proposed policy settings, not national requirements.

## Acceptance

- `node --test tests/phase-community-progression*.test.mjs`
- Existing Community member classroom browser suite now verifies the private gate with simulated status and class/term restrictions.
- The combined shared staging release workflow runs authenticated synthetic primary promotion on approved branch PR #699. It requires existing staging secrets, checks the exact PR head, deploys the staging Worker and rules, tests all three terms and direct Firestore denial, and cleans up all synthetic records. It must pass before any production release decision.
- Full repository CI, Worker dry run, Firestore rules, public and member UI regression checks must pass. Production activation remains deliberately disabled until real evidence and the remaining production admission requirements are completed.
