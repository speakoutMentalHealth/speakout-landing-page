# Academy and School Without Walls — native protected lesson integration

## Existing content, shared authorization

The existing protected Academy workspace serves the embedded original lesson preview collection from `workers/platform-api/private/academy-native-lessons.json` through `/v1/academy-workspace/page`. The Community client now consumes a structured staged JSON view of the same source through `POST /v1/academy-workspace/native`; the existing HTML workspace is unchanged. The browser Community Academy card links to the existing protected catalogue entry (its account and approval gate is retained). No second curriculum, school membership, progress database, account system or simulated course is introduced.

The repository version audited for this increment contains 15 original draft lesson previews, schema version 2. The contract tests traverse the actual source and compare every projected lesson's level, subject, title, objective, sections and ungraded explained self-check with the native parser. The source collection is treated as teacher/curriculum review pending; it is not official curriculum certification or a graded course. Extra private editorial metadata and unverified external media candidates are excluded from the native projection.

## API and privacy

- Worker requires the existing verified Firebase identity and canonical approved profile; the route is explicitly enabled only for the existing staging Firebase project. Non-staging environments return 404.
- `{action:"catalogue",page:0,search:"",level:"",subject:""}` returns schema version, review status, 24 metadata results or fewer, total/page/pageSize and class/subject facets.
- `{action:"lesson",lessonId:"<source-id>"}` returns just the requested lesson with original sections and draft ungraded self-checks. IDs are fixed source identifiers. Unknown fields, malformed filters/IDs, unavailable or inconsistent source, and missing approval fail closed.
- Full responses use private no-store and contain no UID, support-school context, protected course assessment records, reviewer contact or source evidence URL. This feature does not expose new cross-school, child, clinical or welfare records.
- Native uses the fixed staging HTTPS endpoint and existing in-memory auth; revalidates the current approved account before and after each request, rejects changed identity, cancels stale UI results, clears private state on navigation and backgrounding, and never stores preview material on disk.
- Offline PWA allowlist remains public-only. Protected Academy data is not copied into the mobile JS bundle or the public site, and lesson responses are not cached offline. Self-check interaction is local and ephemeral.

## Release gates

This is real integration code, not a mock backend. It requires the new Worker code to be deployed to the authorized staging environment before native requests can succeed live. Test each approved role, pending/suspended and role reassignment with authorized synthetic staging accounts, on actual Android and iOS devices. Review curriculum and educator sign-off before representing previews as approved teaching. Existing formal SpeakHub course enrolment, progress, assessment and certificate services remain separate; existing native student Passport reads official records. Do not use draft self-checks to update formal progress, issue certificates or claim successful course completion.

Production enablement requires a separate release decision, protected on-device acceptance, account/lifecycle checks and policy review. No production deployment, live data changes or new credentials are part of this increment.
