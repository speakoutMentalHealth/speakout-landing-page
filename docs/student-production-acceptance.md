# Student Advantage production acceptance — 2026-12-04

## Baseline
PR #521 merged at 7b6f0fbb5d12e8dde6b9894c883a3fbe61a69be4. Pre-merge CI, accessibility and Lighthouse passed; post-merge CI and Firebase Hosting deployment succeeded. These results do not certify every deployed student journey. Direct web retrieval of the official and Firebase hosting URLs was unavailable during the audit; no outage conclusion follows.

## Verified source defects and changes
- Opportunity Hub section referenced a nonexistent heading ID. Added a visible Verified listings heading and restored the accessible section name.
- Expiry was previously re-evaluated only on render triggered by interaction. Added deadline-based local scheduling and refresh on tab visibility/BFCache restoration. Malformed/non-numeric deadline values are excluded. Server expiry remains authoritative; no Worker or Firestore changes.
- Existing synthetic browser fixture now includes the API's numeric absolute deadline field.
- Direct checks of helper boundary, invalid records, timeout cap, syntax and workflow scope passed. Full CI and browser execution still required.

## Public acceptance
Student Public Release Acceptance checks PRs on a local static server and, after successful main-branch push deployments, checks the deployed Firebase host using the exact deployment commit. Compares source bytes for the 21 core files and all 30 course pages, and for 14 core HTML pages on the official domain. Tests anonymous navigation at 320/390/1280 widths, reading filters, course/subject discovery and reset, course checklist reset, practice scoring and uniqueness across stages, and Opportunity Hub heading. External browser requests and non-read-only methods are blocked during isolated UI tests. No production credentials, test accounts, write requests or simulated claim of live authentication. On deployment checks only, the explicitly read-only public opportunity list POST route is paginated up to 10 pages, counts active verified records, checks expiry and HTTPS source/application destinations, and fails the separate acceptance gate below 20. No external provider page re-verification or publication is performed. Evidence: report.json and mobile screenshot in the Actions artifact; review all failed checks rather than assuming successful deployment means acceptance. A later deployment can supersede the exact bytes; treat mismatch as an unresolved gate, not as evidence of corruption without investigation.

## Existing authenticated acceptance (reuse, do not duplicate)
Run Combined Release Acceptance on intended main commit using existing staging credentials and quota preflight. It covers approval, independent learner, school management, publishing and academic results on staging rules/Worker and locally served frontend. It does not prove production auth, password reset completion, production parity, real device accessibility or teacher/guardian safeguards. Existing workflow manual dispatch: .github/workflows/release-acceptance.yml. Do not bypass quota checks or change staging credentials.

## Remaining gate ledger
- Public deploy evidence: PR/local browser results and post-deploy live report still pending.
- Actual book/course access: reconcile authorized catalogue and entitlement records; test external destinations, reading and enrollment, progress and legitimate credential issuance. Source counts are not live approvals.
- Opportunities: inspect the read-only public count and official provider deadlines, publish only verified active records via authorized admin. Existing daily research workflow remains separate; no duplicate scheduling.
- Media: 30 static approved Kiddies TV records and 27 additional unpublished candidates. Individual full-watch, age/accuracy, captions, player and rights review before promotion; verify managed overlay and age boundaries. General SpeakOut TV inventory/playback remains unverified.
- MindCheck: actual separate-service eligibility, consent, privacy and referral review; never bypass adult-only features.
- Account and school: verify independent/school-code signup, existing UID affiliation, pending/approved/rejected, cross-school denial, recovery, role restrictions; use authorized synthetic staging accounts and controlled production acceptance only with legitimate permissions and cleanup.
- Pilot: confirm institution, named responsible educators, guardian/consent process for minors, support route and real-device tests. Begin with approved 10–20 students only after critical safety/access gates pass; collect minimal feedback, fix defects and document evidence. No mass recruitment until signed off.
- Formal CBT exam gate remains separate: actual schedule, supervised attempts, reconnect, grading, results and appeals. No secure exam changes.

No additional expenditure or production data changes authorized by this batch. No formal readiness percentage asserted.
