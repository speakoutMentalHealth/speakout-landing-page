# SpeakOut Exams pilot and release gates

## Architecture reviewed

SpeakOut Academy stores course questions in its secure assessment store, grades on the Worker and applies Academy-specific enrollment, progress and certificate rules. School exams reuse the same objective question import shape and answer-index resolver, Firebase approval model, school IDs, guardian links, dashboards, Worker authentication and Firestore transaction helpers. Academy course records and certificates are not read or written by school exams. Authorized staff can import school-owned Academy-format source questions into reusable, immutable school question banks.

Exam data is stored only under `examSchools/{schoolId}`. Bank contents, paper snapshots, hashed exam keys, saved responses, scores and audits are accessible through the Worker. Firebase browser clients have no direct access to this subtree. MindCheck is outside the exam data model. Report cards are generated from released academic records. The pilot uses existing Firestore and Worker infrastructure. Notifications are in-app and use per-account preferences.

## Review phases

1. **School and staff workflow.** Verify school scope, bank validation, draft creation, separate administrator approval, schedule, key delivery and rotation.
2. **Candidate and marking workflow.** Verify class eligibility, timed randomized papers, reconnection, response revision protection, duplicate submissions, manual theory grading and administrator approval/release.
3. **Reporting and operational pilot.** Verify school monitoring and aggregate central views, linked-parent access and revocation, printable reports, notice preferences, mobile usability, accessibility and quota behavior.

The implementation is guarded by `SPEAKOUT_EXAMS_ENABLED=true` in the Worker. Deploy the Firestore isolation rules before enabling the Worker in isolated staging. The candidate paper does not include answer keys. Store and distribute the exam access key through an approved school channel. It is generated on approval or rotation, and the UI displays it only in that response. The exam host should rotate it if delivery was interrupted.

Use a synthetic school, a second isolated school, separate teacher and school admin, an approved student with a roster class, a linked guardian and central admin. Schedule a short exam. Exercise close/reopen, refresh and a dropped save acknowledgement. Confirm that the official deadline continues while disconnected and that a timed-out attempt contains only confirmed saves. Refreshing or closing the tab can discard unsynced answers, which are held in page memory for shared-device privacy. Verify that both submission retries and connection recovery create exactly one final submission record.

Test rules against the exact deployed revision. Verify the protected endpoint rejects unauthenticated calls, browse all roles on staging, and log the staging deployment revision and resulting CI runs. A school pilot needs a date, designated invigilators, authorized recipients and a support path for interrupted exams. Keep production disabled until the review and pilot are signed off.

## Pilot boundaries

- Candidates need a verified profile linked to an active school roster record. Classes use the roster class label, and each eligible account receives one attempt. Drafts can be cancelled before opening. Accommodations, roster exceptions, resits and corrections after release require a reviewed workflow.
- The pilot imports bounded JSON batches of up to 40 questions per bank. It supports single choice, multiple selection, true/false and theory. The objective multi-select policy is exact match. Scheduled papers can draw a random subset from a bank. Bank versioning is achieved by making a new bank.
- Monitoring refreshes in the foreground every 20 seconds and paginates. Counts and mean scores describe the current page. Expired inactive attempts can be collected by staff. Quota and synchronized start/submit load tests must precede wider use.
- Reports cover released scores in this system; school-term PDF results and existing Academy certificates follow their current workflows. Notification preferences cover in-app notices. Email, push and SMS delivery are outside the pilot.
- Child-data retention and access policies need institutional sign-off before real exams. Review retention, deletion, audit access, exam accommodations, and mobile assistive technology in staging. No production data is used by the acceptance workflow.
