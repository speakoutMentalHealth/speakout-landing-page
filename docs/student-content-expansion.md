# Student content expansion programme — 4 December 2026

## Ground truth and reconciliation
Repository source inventory (not an authenticated production catalogue):
- 29 starter books, 8 with inline content, 21 reference/metadata records; 20 priority full-length free workbooks (reported contentWordCount 5,390–9,817); three audience guides, one specifically student-oriented. Do not add counts indiscriminately or overwrite richer records. Review intended age, rights, clinical accuracy, and actual reader access.
- 30 priority courses: six internal (three explicitly student-oriented, other three teacher/parent/coordinator) and 24 external provider courses. Internal sources have six modules and 18 lessons each. Do not overwrite secure assessments with public catalogue packs. Confirm actual approved enrollment, progress and certificates.
- 15 school lesson previews, 12 explicitly pending educator review; curriculum coverage incomplete.
- 30 unique static approved Kiddies TV source records; age assignments 3–5:9; 6–9:25; 10–12:8; 13–17:5 (overlap). Five subject categories; Firestore overlay and actual playback unverified.
- SpeakOut TV live inventory unknown. Eleven starter scholarship records prepared but publication and current source validity require verification.

## Batch 1 implemented
- 60 new original ungraded practice questions, 20 per Foundation/Junior/Senior, six domains. Four answer choices and an explanation per question. Answer positions balanced. Dedicated mobile practice library with score, explanations, retry and page-local progress. NOT a formal IQ test, official question bank or certificate. Formal use requires independent educator review.
- External reading directory accessible from student library: seven named OpenStax books and four publisher collections (African Storybook, OpenStax K–12 math/science and higher-education catalogue). Publisher pages checked 4 Dec 2026. No book files/images copied, no claim of curriculum alignment or independent title-by-title child suitability approval. Underage learners need teacher/caregiver guidance. No new Firestore records. Free reading may be accessed at provider; optional print costs vary.
- Original source locations: data/student-practice-bank-v1.json, talent-practice-library.html, pages/student-reading-collections.html. Tests included under phase*.test.mjs.

## Proposed initial launch targets (not live counts)
| Workstream | Target | Next evidence or action |
|---|---:|---|
| Readable free books | 100 | Reconcile published IDs and access, rights, audience and level; curate individual publisher titles across levels |
| Original student courses | 30 | Reconcile existing courses; author complete distinct lessons and secure assessments, independent review |
| External courses | 50 | Verify provider access, costs, age, completion and certificate terms |
| SpeakOut TV | 100 | Count approved live media; curate missing student topics, verify playback |
| Kiddies TV | 100 | Full watch, age/subject review, captions, accessibility and publication authorization |
| School lessons | 100 | Map actual Nigerian syllabus outcomes, prepare originals, educator review |
| Talent practice | 300 | 60 new source questions in batch 1; expand with more varied difficulty and independent answer checks |
| Open opportunities | 20+ | Verify publication and expiry; use existing daily research workflow |

## Release evidence still required
Read-only authorized production catalogue by collection and ID; reconcile sources without modifying records; validate real student journeys; independent educational/safeguarding and content rights review. No production data or payment changes in this batch. Source shape tests and parse checks do not constitute formal pedagogical or psychometric validation. CI and live browser tests pending.

## Batch 2 — 4 December 2026
- Added 6 individual African Storybook titles through Storybooks African Languages and 10 additional OpenStax textbooks. Directory now has 23 named books plus 4 broader collections (27 distinct links). Primary titles: 6; additional secondary titles: 2; additional tertiary titles: 8. Title-level publisher pages identified on 4 December 2026; local device access and full educator suitability not verified. No copying or licence transfer. Source catalogue: https://storybooksafricanlanguages.net.globalstorybooks.net/ and https://openstax.org/higher-education.
- Added 13 named free OpenLearn courses with individual provider links from https://www.open.edu/openlearn/education-development/university-ready/free-online-courses-study-skills and https://www.open.edu/openlearn/work-skills. These are separate supplementary courses, not authenticated course enrollments or guaranteed SpeakOut credentials. Account, age, provider completion and regional terms apply. Original source inventory of 24 provider records plus 13 supplementary links yields 37 distinct identified external courses across these two sources, not 37 verified production enrollments.
- Student learning home links to both collections. Static uniqueness checks passed when constructing the reading directory; CI tests updated. No new database writes, fees, formal courses, school lessons, practice questions or child video approvals in this batch. Next: original student lessons and practice, then more vetted books and video review.

## Batch 3 — 4 December 2026
- Original Talent practice bank expanded from 60 to 120 distinct questions, 40 per Foundation/Junior/Senior stage. Six existing domains retained; each stage has ten correct answers in each option position. All 60 previous questions preserved. Learners can choose 10, 20 or 40 questions; a local shuffled selection prevents repeats within a session. Explanations and scores remain on the page and are not official assessments or IQ measures.
- Nine new supplementary original lesson previews (three per stage): primary money/change, main ideas and plant observation; secondary percentages, claims/evidence and suspicious messages; tertiary research interpretation, spreadsheet summaries and skills portfolios. Each has a goal, worked example, practical activity and knowledge check with explanation. These are not full courses, formally approved class-level curriculum lessons or certificates.
- Direct source checks verified 120 unique IDs and prompts, four distinct options per question, valid answer indexes and balanced answer positions. Practice JS parses. Regression tests extended. Educational accuracy and suitability review, real browser tests and production availability still pending. No production records, formal assessment keys or paid services changed.
- Remaining priorities: verified production catalogue reconciliation, more original full courses, class-mapped lesson development, 180 more practice questions towards the 300 target, individual book expansion and teacher-reviewed video curation.

## Batch 4 — Original supplementary short courses
- Four independent original self-study courses: Reading with confidence (Primary, 30–40 minutes), Everyday mathematics (Primary, 35–45 minutes), Study smarter and prepare for exams (Secondary, 40–50 minutes), Research and academic writing essentials (Tertiary, 45–60 minutes). Estimated durations include activities. Each has four distinct lessons, worked examples, a practical exercise and a knowledge check with answer explanation; 16 lessons in total.
- Separate catalogue and individual pages are linked from Student Learning. Checklist is self-reported and temporary; reset on revisit, no grading, certificate, account requirement, data writes or formal Academy enrollment. Independent educator review remains required. Do not count these four supplementary short courses as complete approved Academy certification courses or the 16 units as class-mapped curriculum coverage.
- Direct source checks passed for four course routes, 16 lesson/activity/checklist sets and JavaScript syntax; regression tests added. CI and actual browser/accessibility testing and live deployment pending.

## Batch 5 — Educational video intake
- Consolidated 27 unique unpublished candidates (25 existing discovery leads and 2 new IDs after deduplication) into docs/kiddies-tv-december-review-intake.json and .csv. Validated against the 30 static approved IDs using the existing Studio bulk-import function; all 27 parse as drafts. Proposed age coverage 3–5:4, 6–9:12, 10–12:15, 13–17:12 (overlapping). Four subjects: geography/culture, coding, mathematics and science. Metadata evidence retained; no full-watch, current playback, accuracy or age-suitability attestation. No duplicate static IDs; live managed catalogue must be checked at import.
- Import instructions: authorized editor downloads CSV from GitHub, signs into admin-kiddies-tv.html, selects CSV in Bulk Intake, clicks Validate and preview, resolves any live duplicate IDs, then imports valid drafts. Review each individually with named reviewer/date, captions, factual and age suitability, external links/ads, iOS/Android and fullscreen playback. Check current geographical facts. Never approve a whole batch from metadata alone. Use existing admin workflow; docs excluded from Firebase Hosting. Public catalogue unchanged, no production drafts or publication claims.
- Additional Nigeria-focused publisher discovery: https://gopius.com/free-video-lessons/ (provider advertises 100+ free revision videos; individual media IDs, terms, commercial messaging and review still needed). School of Mathematics Nigeria and Black Girls Code source listings checked 4 December 2026. The latter's Scratch chatbot is rule-based, not a generative AI service. No video files copied. SpeakOut TV authenticated inventory and publication remain unverified.

## Batch 6 — 300-question Talent Discovery practice target
- Added 180 original practice questions (60 per stage, 10 per existing domain within each stage). Total 300 questions, 100 each Foundation/Junior/Senior; 120 previous questions preserved verbatim. Four distinct options and explanations; 25 correct answers in each option position per stage.
- Updated student practice lengths to 10, 20, 40, 60 or 100 and synchronized the study link. Existing random sampling without replacement, answer explanations and page-local progress preserved. No timed exam, formal keys, records or certificates modified.
- Direct checks passed for 300 unique IDs/prompts, valid answer indices, distinct options, prompt/explanation length, stage/domain coverage, answer position balance, unchanged old records, session choices and JS syntax. One newly drafted algebra prompt was clarified during validation. This is structural verification, not independent answer/educator review or psychometric validation; CI, live browser testing and educator review remain pending. No fees or database writes.
