# Signature Classroom — hosted staging acceptance

Follow-up to the institutional release candidate. The new player and its Passport summary already have isolated browser fixtures; this opt-in extension verifies the existing Firebase staging project with two independent browser sessions and synthetic students.

The existing Shared Staging / Combined Release Acceptance workflow must first pass credential and quota preflight and explicitly admit the exact tested branch to isolated Hosting. Do not broaden the existing admission allowlist, use production credentials, or manually enable exam/clinical/billing flags. Once the exact candidate is staged through the approved workflow and the staging credential is supplied by the protected job, the following command runs the established Community live suite plus the hosted signature check:

```sh
SPEAKOUT_SIGNATURE_STAGING=1 node tests/community-staging-live.mjs
```

The opt-in runs exact-byte and private-cache checks before any synthetic fixture is created. It then uses two browser contexts to save a Primary 1 Mathematics marker, confirm the exact owner-scoped Firestore document, deny another approved student's direct read, reopen the record on the second context, confirm its Passport count, undo the marker and verify the server record is deleted and Passport count returns to zero. Revocation must clear the Passport. The test never permits a production request or uses real learners. Cleanup checks the exact run-owned profile and the two known term document shapes; failures remain blocking.

No workflow/deployment admission, production flags, rules, authentication design, or application runtime code changes are made by this follow-up. Do not claim hosted acceptance until the opt-in suite passes on the approved staged revision. This extension requires actual connected staging; syntax checks and fixture tests alone do not prove live parity.
