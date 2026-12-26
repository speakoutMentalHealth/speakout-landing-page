# SpeakOut institutional readiness — 2027 unveiling

## Product boundaries

SpeakOut Community is the umbrella. The School Campus provides supplementary learning from nursery through senior secondary and further-learning pathways. The school management service is a separate institution-specific account workspace, not a second school-campus catalogue. Community library, practical skills, welfare and contribution remain available independently of institutional enrolment.

## Release candidate changes

- Public classroom still works without an account. Approved students can explicitly open the private classroom and save eligible weekly lesson markers to the existing approved-owner Firestore study plan records. No new collection, role or permission is added. Existing public device markers are not imported. Sensitive pathways, answers and notes are not persisted through the new player.
- The Passport shows an on-demand count of eligible confirmed practice markers alongside existing course, certificate and provider credential records. Informal study is not an assessment result, verified achievement, professional qualification or licence.
- School partnership entry describes registration, setup, role workspace, existing result services and controlled examination pilot. Commercial terms are negotiated separately, not auto-quoted.
- Community practical skills group existing resources into business and digital portfolio projects. They do not create accreditation claims or a new certificate.
- Android/iOS source links to canonical campus web destinations with native session cleared first. No native account credential is passed to the browser. This is a bridge, not a complete native signature player.

## Acceptance requirements before commercial demonstration

| Workstream | Required evidence |
| --- | --- |
| School onboarding | Synthetic school registers; approval, admin onboarding, role changes and isolation pass. |
| Academic results | Synthetic pupil, teacher, administrator and linked parent exercise result publication, clearance and denied access. No production pupil records are used. |
| Exams and CBT | Synthetic staging examination completes schedule, start, submission, marking, results and denied cross-school access; operational approval, invigilation, load/quota, safeguarding and exam secrets are checked. Production exam flag stays disabled until separate acceptance. |
| Passport | Browser synthetic account and reload tests, actual staging approved account read/write/undo across separate devices, isolation, offline/approval transitions; label marks as informal practice. |
| Learning catalogue | Existing class/subject/term/week mapping tests plus reviewed source and live asset verification. |
| Professional/community | Demonstrate actual published resources, course eligibility, referral and contribution routes. Additional programme materials need educator/provider review. |
| Mobile | Android emulator and iOS simulator build/acceptance, then physical devices and production signing/identity validation. Verify safe browser handoff separately. |

Staging checks must use approved synthetic accounts and the shared staging capacity preflight. If quota or permissions fail, resolve the blocker rather than weaken controls. No production CBT enablement, new clinical access, billing or student-data migration is included here.
