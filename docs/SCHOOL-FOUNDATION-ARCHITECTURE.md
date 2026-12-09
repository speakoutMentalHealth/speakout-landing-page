# School Without Walls — architecture baseline

Related #546, #549, merged #547. Inventory pinned to 6a1ebfdead531aaf8b453b9689dfb4d7ee1a00dc. The recursive tree returned 1,698 entries, not truncated (includes directories). Paths in school-foundation-register.json are source evidence, not proof of live operation. Existing Firestore rules source (~85.9k characters) includes users, schools, parentStudentLinks, courses, academicResults, programmes, forum rooms/grants/topics/reports, volunteer assignments and bookstore collections. Existing Cloudflare platform API includes exam, bookstore and volunteer modules. Do not duplicate these data owners. Live database contents, deployed rules, full API contracts and browser journeys are not verified.

## Architectural decisions
- Modular evolution of the existing static web/Firebase/platform API architecture, not a rewrite or speculative microservices. Source inventory precedes schema changes.
- Identity and membership are separate concepts: existing auth UID remains stable; managed learners without personal devices need independent learner IDs and authorized guardian/facilitator relationships. Never share credentials. Memberships must be scoped, verified and revocable on the server. Design migration only after existing fields/rules are audited.
- Nigeria default; separate optional England pathway. Version curriculum, outcomes, resource rights and educator approvals. Programme-specific tertiary standards and ABEP remain separate mapping work.
- Academic records and wellbeing data are separate domains. Sensitive data is not made public or exported in the architecture registry.
- Offline first: publish reviewed versioned teaching packs, textbook references, printable assessments; local paper delivery; authorized uploads with unique mutation IDs, validation, conflict review, duplicate prevention and centrally approved grades. Minimize local personal data and clear caches on shared devices.
- Playground extends existing forum rather than duplicating it. Verified school/centre students, linked parents, verified teachers and assigned facilitators; age separation, human moderation and no unrestricted adult-minor messaging. Review revocation and server-side denial tests before release.
- Community learning centres reuse institutions and facilitator assignments; book inventory and equipment custody are distinct from the existing digital bookstore. No assumption of three-hour sessions meeting formal instructional requirements.
- Finance supports independently tracked unrestricted and restricted resources, reserves and reinvestment. No investor dependence, live payment change or new paid service in this increment.
- Accessibility, mobile and low bandwidth, bounded queries, deployment isolation, backups, restoration, least privilege, monitoring and rollback are shared acceptance requirements.

## Acceptance sequence
Register source evidence -> define domain contract (existing fields, owners, callers, roles, migration) -> integrate behind disabled-by-default gates where needed -> verify regression/emulator/security tests on exact SHA -> verify isolated staging and devices -> operational/educator approval where applicable. Existing Home Learning staging and editorial gates remain in force; firebase.json does not declare functions deployment source. No actual student records or production migrations in this increment. The test verifies registry consistency and existing path presence only, not runtime readiness.

## Next increment
Inventory existing identity/membership field semantics and ownership across web, Firestore and API; produce a compatibility contract and negative authorization test matrix before implementing managed learner or Playground access changes. Continue other unrelated work independently. Maintain this register alongside #549 as implementation evidence is collected.
