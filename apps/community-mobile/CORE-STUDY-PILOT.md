# Native Passport core practice — synthetic staging only

This pilot adds 45 core class/term plans, 900 existing public supplementary lessons and
the original web bit-mask order (week 1 maths/language, week 2 maths/language, etc.).
It is not a formal grade, exam, certificate or full curriculum-native port.

The visitor and production candidate/store builds cannot use the new private native
practice. The staging adapter verifies a current approved student before and after
each operation, checks the active session and exact staging project, reads from the
server, and uses a transaction on communityStudyProgress/{current uid}/plans/{plan}.
The only record fields are kind and mask. Last-marker undo deletes that document.
A failed or ambiguous operation must be followed by a fresh authorized load, not a
blind retry. Session loss/background/role change must hide private UI; no answer,
free text, faith/language pathway, grade, or score is persisted. Existing web
authorization and Firestore rules are unchanged.

Regenerate with node scripts/generate-core-study.mjs in apps/community-mobile,
then check with node scripts/generate-core-study.mjs --check and npm run check.
The generator reuses the two canonical core web source files, with no new lesson authorship.

Acceptance before any production enablement: use only two approved synthetic test
students and two devices (web and native) against the staging project. Load Primary
1 Term 1; native mark week 1 mathematics, web confirm bit 0; web mark week 1 English,
native refresh to confirm both; undo each from the opposite device; confirm the last
undo deletes the marker document. Verify an unapproved and a different account cannot
read/write the first learner's record, loss of approval clears private view, active
background/logout hides it, flight-mode rejects changes, and concurrent separate
markers are not lost. Verify at all class/term choices and with screen readers and large
text. Confirm no production traffic, no private persistent UI cache and exact cleanup.
Physical device/browser UAT and real institutional authorization are still required.
The remainder of non-core native paper/lesson access and a full account-wide native
Passport practice summary are outside this initial core pilot; retain the web handoff.
