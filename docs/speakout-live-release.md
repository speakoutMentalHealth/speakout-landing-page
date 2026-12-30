# SpeakOut Live — release and acceptance

A free-tier-first extension of SpeakOut Community, using the existing static hosting, Firebase Auth and Firestore project. No billing enablement, premium API or new cloud function is required. Public catalogue is local and contains 104 proposed topics; no bulk event seeding or live listeners. Event configuration is read only when a session is selected; registration roster is bounded to 100 per page. Actual usage shares the current project's quotas; monitor quotas before public outreach and pause registration if limits are approached.

## Owner activation
1. Deploy matching Firestore rules and Hosting, then confirm public `/speakout-live.html` and approved-admin `/admin-live.html`.
2. Create a real Google Meet meeting in the official account (or schedule YouTube Live after channel verification); rehearse with a second account/device. For free Meet, plan ~55 minutes of programmed content, cap interactive seats operationally at 90, and reserve the closing minutes. Do not promise automatic recording or simultaneous broadcasts. Check actual provider limits before every event.
3. From the existing admin dashboard open SpeakOut Live, select January 6, confirm title/date/host, enter meeting and/or public stream URL, tick readiness and set registration open. Leave other sessions as proposed until confirmed.
4. Use a synthetic verified test participant; request registration, check that another account cannot view it, confirm the test seat, verify Meet link is not public, then withdraw/delete the test record. Check mobile UI and public link before promoting.
5. Promote only the public webinar URL, never the private Meet link. Use individual or BCC manual emails and an official announcement channel; no automated email/WhatsApp sending is implemented.
6. After event, independently verify participant attendance, mark attended, mark session completed, add an approved public replay if recorded with suitable consent, and issue certificates only to opted-in attendees. Revoke certificates if necessary; public verifier is code-based and reveals name, event and issue date only. No accreditation.
7. Handle withdrawal and deletion requests through the programme organiser. Registration is for adults; do not collect mental health responses in this system or public chat. Invite parents and educators, not unsupervised children. Protect private roster exports, remove exported copies after use, restrict admin access and adopt a documented retention policy before launch. Certificate holders must understand that anyone they share their code with can see name and event.

## Validation gates
- Local source tests: `node --test tests/phase-live.test.mjs`.
- CI: existing Node tests and Firestore emulator suite plus `tests/live-rules.emulator.test.mjs`. Do not merge until CI completes, rules compile and regression suites pass.
- Hosted acceptance with synthetic accounts: public browse/no sign-in, verified sign-in/request, cross-account access denied, admin roster, confirmation/withdrawal, private join link, replay, completion/attendance certificate, public verification no list, revocation.
- The platform does not host a video server, create provider links, send email automatically, automatically record attendance, enforce a seat capacity transactionally, or certify clinical/professional competence. These are intentionally manual, free-tier-first operations.
