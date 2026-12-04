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
