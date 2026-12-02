# SpeakOut web release checklist

Track the combined implementation on PR #483 and issues #482, #484, #485 and #486.

- [x] Reuse the existing student role and signup, including school-code and independent registration. Connect approved student dashboards to Student Advantage.
- [x] Add an authenticated, transactional school affiliation request for existing standalone students. Use school-scoped review and existing roster claims. Preserve the Firebase UID and existing profile and learning records.
- [ ] Verify signup and subsequent affiliation through real staging accounts, including school approval, rejected requests, identity continuity and cross-school denial. 
- [x] Enforce new Foundation school isolation and national Junior and Senior class eligibility. Gate new national delegations on released qualifying results. Verify CBT and mock-exam browser flows.
- [ ] Review legacy stage mappings before migration. Configure and verify Keffi, wider geographic progression, durable results and national-scale ranking. Complete independent adult authorization, CBT and ranking.
- [x] Add admin draft, verification, publication and withdrawal for Student Advantage opportunities. Show verified listings with official source, application link, eligibility and deadline. Exclude expired opportunities.
- [ ] Verify Opportunity Hub with approved staff and a real provider listing on staging. Add saved opportunities and reporting. Complete Academy microcourse coverage, announcements, mentorship, fellowship, certificates, ambassador referrals and funded benefits.
- [ ] Verify all relevant MindCheck, TV, Kiddies TV, Academy, forum, volunteer, navigation, accessibility and performance journeys. Preserve clinical scoring.
- [x] Document shared mobile integration baseline. Keep native development deferred.
- [ ] Run combined release acceptance after approval for shared staging. Approve the exact verified web and Worker commit before production.

A school affiliation request preserves approved account access and only becomes a school affiliation after a reviewer confirms the roster. A school code and a roster match do not establish a verified institutional identity. Schools should review the pending student in School Dashboard → School affiliation requests. Public student preparation and support resources remain available.
