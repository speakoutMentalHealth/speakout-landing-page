# School-stage release
Separate from national progression and Hall of Fame development.
## Onboarding gate
- [x] Reuse existing registration and affiliation.
- [x] Public school-stage guide and preparation link.
- [ ] Verify deployed registration, existing-account affiliation, school approval and cross-school denial using authorized test accounts.
- [ ] Confirm approved pilot school, roster and category mapping.
- [ ] Verify minor permission process and privacy notice.
- [ ] Confirm mobile and accessibility journeys.
- [ ] Approve exact deployed commit before mass recruitment.
## Examination gate
- [ ] Configure approved school stages and verified geography; Foundation isolated per school.
- [ ] Review age-appropriate preparation and secure equivalent exam forms.
- [ ] Verify invigilator, ICT devices, two attempts, accommodations, reconnect and submission.
- [ ] Verify grading, results, appeals and release.
- [ ] Obtain school approval of actual sitting schedule.
The revised 2027 Keffi school-stage calendar is provisional: January preparation; 8–26 February school awareness, registration and practice; 1–12 March flexible preparation/mocks around Ramadan and Eid; 15–19 March supervised examination window; 22–24 March target for verified results and qualification review. Confirm local school calendars, school/centre approval and supervised sittings before publishing firm dates. Results and advancement may occur only once appeals close and reviews are complete; if the target conflicts with the approved appeal deadline, release later. This is a planning window, not automatic admission. Public preparation can be accessed without an account. Do not publish real question banks or student records in GitHub.

## Rolling delivery strategy
Approved direction: complete and verify the school level first. Release onboarding as soon as its independent gate passes, then complete the school examination gate. Prioritize school-level delivery over higher-level implementation. Once the school level is complete, develop and verify LGA while school participants prepare and compete; repeat for state, regional and national levels. Each successor must be ready before its participants advance. Foundation remains school-only. Higher-level work must not block school release.
## Additional school completion requirements
- [ ] Verify teacher and guardian journeys and child safeguarding.
- [ ] Verify responsive student dashboard and clear programme discovery.
- [ ] Provide age-appropriate reasoning, self-awareness, relationships, environment, creativity, future planning and ethics preparation.
- [ ] Expand practice with explanations and feedback; do not label unvalidated scores as IQ.
- [ ] Verify individual reports, school awards and certificate issuance.
- [ ] Verify released Junior/Senior qualification evidence; hold actual LGA admission until the next level is verified.
- [ ] Record exact test evidence, deployed commits and unresolved blockers.

## Student ecosystem first-impression gate (supersedes exam-only recruitment priority)
Talent Discovery is one programme within Student Advantage. Before broad recruitment, verify the full student journey from discovery and registration to immediate value, repeat use and support. Keep general resources accessible during school affiliation review. Do not represent planned services as available.
- [ ] Verify signup, login, recovery, profile, goal selection, school affiliation and pending/approved states.
- [ ] Verify dashboard navigation, mobile layouts, loading/error/empty states, accessibility and low-data usability.
- [ ] Verify Opportunity Hub: current verified opportunities, eligibility, deadlines and application links.
- [ ] Verify Academy: accessible learning, enrollment, progress and legitimate credentials.
- [ ] Verify Student Survival Centre: actionable resources, safe referrals and realistic support availability.
- [ ] Verify MindCheck: privacy, age-appropriate access, consent, safe guidance and separation from school records.
- [ ] Verify SpeakOut TV and age-appropriate Kiddies TV content, playback and moderation.
- [ ] Verify Talent Discovery school preparation and exam readiness under separate exam gate.
- [ ] Assess personal growth goals, student community, mentorship, fellowship, passport, ambassadors and help centre; implement approved missing capabilities, with safeguarding and clear availability.
- [ ] Verify account security, child protection, support, privacy, cross-school isolation and recovery across all student services.
- [ ] Run controlled new/existing student journeys on exact release commit; document defects, fixes, test evidence and production verification before broad recruitment.

## E-library (mandatory student release workstream)
- [ ] Inspect existing e-library implementation, catalogue, access rules and administration; preserve existing books and reading records.
- [ ] Verify free reading access for eligible registered students independent of competition participation.
- [ ] Verify discovery from student dashboard and Student Advantage; level, subject and category navigation, search, mobile reading and broken-link handling.
- [ ] Assess and complete bookmarks, reading history, resume reading and relevant recommendations using privacy-preserving access controls.
- [ ] Verify administrator catalogue management, age suitability, lawful distribution rights and safe file handling.
- [ ] Test actual reading journeys on the exact deployed release. Do not claim catalogue coverage or functionality without evidence.

### E-library implementation batch — 2026-12-04
- Shared library URL validation and structured chapter fallback added; book details and reader reuse the existing rich-content sanitizer. Canonical catalogue links lead to book details, which gate external reading/download actions. Reader progress controls preserve the existing document key and section-level records; restricted previews show metadata rather than full chapter content.
- Regression coverage added for URL validation, structured chapters and preview restrictions. Inline reader and details modules parsed after edits; browser and CI tests pending. Live catalogue rights, premium server-side data access, account-switch isolation and progress persistence still require verification. No catalogue content or live Firestore records changed. Keep E-library release gates open until actual deployed reading journeys pass.
