# Web-first curriculum depth and department resources increment

## What ships to staging in this increment

- 45 proposed term plans: 15 levels (Nursery 1–3 readiness, Primary 1–6, JSS 1–3, SS 1–3) × 3 terms. Each includes ten instructional weeks, two explicitly authored learning objectives per week (core language/literacy and numeracy/mathematics), followed by revision and self-check suggestions. **900 original weekly objectives, not 900 completed lessons.** Week assignment is original SpeakOut planning, not a verified NERDC scheme of work.
- 90 detailed weekly anchor lessons: one per core strand per level/term, with 270 independent practice questions and worked answers. 810 core weekly objectives remain without an explicitly linked extended lesson. Earlier 192 original supplementary lessons and 46 public practice packs remain accessible in the resource catalogue, but are not artificially equated to the new weekly outcomes.
- 67 subject expansion lessons, including Business Studies, six trade choices at junior and senior level, Further Mathematics, Technical Drawing, Visual Arts, Music, Foods & Nutrition, Health Education, Physical Education, Nigerian History, Home Management and Catering craft. Each is an original supplementary concept lesson with two practice checks (some have three); trade lessons use paper simulations and do not provide practical repair, treatment or installation instructions.
- 395 public resources total: 192 earlier original previews, 46 earlier public packs, 157 new expanded previews. 406 new practice questions, and 45 reusable eight-question term self-checks generated from actual authored items. The term self-checks are not comprehensive assessments, grades, records, formal exam papers or certifications.
- 34 original accessible teaching illustrations and data representations (ten-frames, equal-unit grids, number paths, fraction strips, diagrams, tables, conceptual flow and frequency graphics). The diagrams use rendered text labels and explanatory captions; all are linked to actual extended lessons.
- Each of ten entrances offers three original practical resources, 30 in total, with three actionable steps each. All use existing first-party routes, no invented bookings, programmes, eligibility, promises of support or new forms collecting records. Library, wellbeing, children, media, welfare, events and contribution service pages link back to their toolkits.
- Improved typography, responsive resource cards, varied editorial layouts, quick navigation, accessible disclosure controls with visible focus, pagination, week/term filters and optional offline download. No protected data is stored or access controls changed.

## Inventory by class

| Level | Public resources | Listed offerings with any material | Listed offerings without material |
|---|---:|---:|---:|
| Nursery 1 | 16 | 5 | 0 |
| Nursery 2 | 15 | 5 | 0 |
| Nursery 3 | 15 | 5 | 0 |
| Primary 1 | 21 | 7 | 3 |
| Primary 2 | 21 | 7 | 3 |
| Primary 3 | 21 | 7 | 3 |
| Primary 4 | 22 | 9 | 4 |
| Primary 5 | 22 | 9 | 4 |
| Primary 6 | 22 | 9 | 4 |
| JSS 1 | 29 | 15 | 5 |
| JSS 2 | 29 | 15 | 5 |
| JSS 3 | 28 | 15 | 5 |
| SS 1 | 44 | 31 | 6 |
| SS 2 | 45 | 31 | 6 |
| SS 3 | 45 | 31 | 6 |

201 of 255 catalogue class/subject offerings now contain at least one public resource. 54 listed entries remain without material, including six generic “One trade subject” selectors (the six actual trade choices now have conceptual materials at every JSS and SS level), school-selected Nigerian-language and faith-specific courses, French and Arabic. **This is availability, not curriculum completion or approval.** Other subject weekly plans, full teaching notes and illustrations, formal assessment specifications and more depth in all covered subjects remain open.

## Source and review boundary

- Official [NERDC approved offerings and phased reform](https://www.nerdc.gov.ng/content_manager/Press%20Release%20On%20New%20FG%20Curriculum.pdf), [revised basic class index](https://www.nerdc.gov.ng/content_manager/new_curriculum_home.html), [revised senior class index](https://www.nerdc.gov.ng/content_manager/new_senior_curriculum_home.html), and [early childhood framework](https://www.nerdc.gov.ng/content_manager/spc_achievements.html) consulted on 23 December 2026.
- Linked detailed class-specific revised curriculum pages were not retrievable through the research tool. The earlier 2012 English Studies materials are reference context, not proof of current edition outcomes. No third-party source text is reproduced. All lesson review status remains educator-review-pending; the detailed national outcome map, cohort implementation, language choice and optional pathways must be established with participating schools and subject experts.
- All weekly sequences, lesson explanations, examples, answer keys and teaching illustrations are original supplementary drafts. Before production: independently verify maths and other factual claims, age suitability, accessibility, cultural/faith/language accuracy, rights, safeguarding and source-specific outcome mapping; author 810 remaining linked core lessons and detailed other subject weekly material; run educator-approved school pilots and review revisions. Grade/subject resource counts must not be used as a completed curriculum percentage.
- Existing public and protected services, member records, authentication, Firebase rules, native foundations and application distribution settings are unchanged. Deploy this increment to isolated staging only.

## Authoring and QA

Source: `tests/fixtures/community-authoring/weekly-objectives.txt`, `weekly-lessons.txt`, `subject-expansion.txt`; run `python tests/fixtures/community-authoring/build-weekly.py` to rebuild `js/community-weekly-data.js`. Department toolkits: `department-kits.py` and `build-entrances.py`. Tests cover all plans, unique IDs, real subject choices, question/answer pairing, review counts, illustration links, exact PWA public cache inventory, and responsive browser journeys. Browser release checks must pass before claiming staging acceptance. See previous register for its historical baseline.

Release cache correction: the curriculum HTML, entrance styles, renderer, model, weekly data and visual module share an explicit release identifier. Firebase Hosting revalidates the affected public routes; offline worker v15 normalizes only six exact versioned public asset requests. Regression checks reject other query-bearing URLs and block stale unversioned curriculum imports in the browser.

For the subsequent linked-core and subject-starter increment, see [core coverage and remaining review gates](SPEAKOUT-COMMUNITY-CORE-COVERAGE.md). This document describes the earlier baseline.
