# SpeakOut Community identity and workspace integration

The Community clients reuse existing Firebase identity and approved `users/{uid}` profiles. The role directory is presentation logic, not a new permission model. Every workspace includes three role-relevant, already-public department shortcuts; the native home also links directly to the authenticated workspace. These recommendations never grant additional data access. Ten established role codes map to their existing protected web dashboard routes. The web and native registries must match the existing auth redirect contract; automated parity checks enforce this.

## Execution boundaries

- Web: signed-in Community account area reads only a fresh own profile from Firebase, displays the assigned workspace, and rechecks immediately before navigation. No private role or member record is included in the public PWA cache. Hidden/offline state clears the role projection; visible sessions revalidate periodically. Existing protected routes and their server/rules checks remain authoritative.
- Android and iOS: shared React Native client uses staging-only, in-memory Firebase Auth. Approved student accounts retain the existing own-learning Passport adapter. Other recognized account types receive a verified workspace entry; no cross-member role-overview endpoint is called.
- Browser handoff: native verifies the current profile again, clears the mobile session, then opens the fixed staging dashboard URL. No token, UID or selected role is passed. A separate browser login may be necessary; the same account is used in the same environment.
- The role field must exactly match the established server-owned code and status must be exactly `approved`. Legacy flags, unsupported role names, owner mismatch, pending local writes, cached profile data and unknown status do not permit access.
- No real member credentials, role changes, database writes, clinical data, child records, school rosters, welfare records or payments are part of this development work.

## Next acceptance gates

Test synthetic approved accounts for every role on the staging Firebase project, including revoked/suspended users and cross-school/guardian isolation. Independently audit the existing role-overview endpoint's tenant and guardian provenance before implementing native privileged data. Keep MindCheck clinical/safeguarding consent and permissions separate. Produce Android/iOS device acceptance, signed store builds, production identity lifecycle (registration, recovery, deletion), privacy disclosures and go-live review before production mobile access. A browser handoff is not single sign-on or a complete native protected dashboard.
