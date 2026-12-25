# SpeakOut Community: core study and department expansion

## Scope and status

This staging increment builds upon the [weekly-learning baseline](SPEAKOUT-COMMUNITY-WEEKLY-LEARNING.md). It is an original supplementary learning catalogue, not an educator-approved or complete national curriculum.

- 15 proposed learning levels from Nursery 1 through SS3, 45 term plans and 900 core language/literacy and numeracy/mathematics weekly objectives now have explicitly linked draft teaching units (90 detailed prior anchors plus 810 newly authored focused lessons). Focused lessons have a concept explanation, worked model, objective-specific practice and answer, and a reasoning check with rubric. Existing supplementary lessons remain available.
- 171 distinct non-core starter modules are placed at 657 class/subject/term combinations. The same module is intentionally shared where a grade band uses a starter; this is not 657 distinct original lessons. Shared material is identified as such in the UI. Every actual listed class-subject offering has at least one resource each term (249 pairings, 747 term combinations). Six additional generic trade selector entries are navigation, not subjects.
- There are 1,862 catalogue entries: 395 baseline entries, 810 new core drafts, 657 shared starter placements. Counts include supplementary packs and shared material. No count is a percentage of the full national curriculum.
- Across the extended lessons, new core drafts and shared starter placements, 3,341 practice prompts with answers or rubrics are surfaced. This includes repeated prompts across starter placements and excludes earlier standalone packs. The core term review provides 20 linked checks per term (900 checks reused from the weekly material). These are informal self-checks, not formal exams, certification or grading.
- 79 original accessible teaching diagrams, labelled graphics and tables; 45 added to 34 existing aids. All link to an actual lesson. There is not yet a visual aid for every lesson.
- Subject-specific term browsing, next-lesson navigation, reversible in-session practice markers, progress indicator, teaching-feedback guide, responsive interaction and no persistent public learner records.
- The ten department entrances each contain six practical resource guides, three scenario exercises with immediate feedback, three cross-department journeys, distinct department identity, responsive and keyboard-operable controls (60 guides, 30 exercises, 30 cross-links). Existing services and account protections remain intact. Scenario exercises are educational, not screenings, suitability determinations, clinical or welfare decisions.
- Existing Android/iOS foundations and authenticated member experiences are preserved; distribution or native reimplementation is not this increment's priority.

## Catalogue inventory

| Level | Entries | Actual offerings with term resources |
|---|---:|---:|
| Nursery 1 | 79 | 5 |
| Nursery 2 | 78 | 5 |
| Nursery 3 | 78 | 5 |
| Primary 1 | 99 | 10 |
| Primary 2 | 99 | 10 |
| Primary 3 | 99 | 10 |
| Primary 4 | 109 | 13 |
| Primary 5 | 109 | 13 |
| Primary 6 | 109 | 13 |
| JSS 1 | 134 | 19 |
| JSS 2 | 134 | 19 |
| JSS 3 | 133 | 19 |
| SS 1 | 200 | 36 |
| SS 2 | 201 | 36 |
| SS 3 | 201 | 36 |
| **Total** | **1,862** | **249** |

## Review and release gates

The official [NERDC subject offerings announcement](https://www.nerdc.gov.ng/content_manager/Press%20Release%20On%20New%20FG%20Curriculum.pdf), [revised basic class index](https://www.nerdc.gov.ng/content_manager/new_curriculum_home.html), and [revised senior index](https://www.nerdc.gov.ng/content_manager/new_senior_curriculum_home.html) underpin the subject framework. Detailed revised class-specific curriculum pages were not retrievable during research. Proposed weeks are original, not verified against the official detailed outcomes or implementation cohorts; no approval is implied. Nursery labels are flexible readiness stages. School-selected languages, faith routes and trades must be configured for actual participating schools.

Production educational scope still open:
1. Obtain current complete official class/subject outcomes, confirm phased applicability, map each objective, and ask Nigerian subject teachers to review the material and source accuracy.
2. Author the complete class-specific weekly sequences for the other 219 class-subject combinations (657 terms); shared introductory modules do not represent full weekly courses. Develop full-duration lesson notes, age-appropriate illustrations, language and faith-specific learning resources, authentic revision sets and assessment specifications with qualified specialists.
3. Expand the concise core notes into complete teacher/learner lessons where needed; independently review all examples, differentiation, factual accuracy, answer keys and accessibility. Assessments require educator validation and piloting.
4. Test with real learners and educators; evaluate usability, safeguarding, publishing rights, and learning outcomes before production. Authenticated persistent progress is a separate existing service integration, not newly enabled by public practice markers.

## Reproducibility and automated verification

Run from repository root:
- `python tests/fixtures/community-authoring/build-weekly.py`
- `python tests/fixtures/community-authoring/build-core.py`
- `python tests/fixtures/community-authoring/build-subject-bank.py`
- `python tests/fixtures/community-authoring/build-entrances.py`
- `node --test tests/phase-community-web-first.test.mjs tests/phase-speakout-community-pwa.test.mjs tests/phase-community-core-content-audit.test.mjs` (including 82 representative independent mathematics/answer checks, exact term-review question mapping, and structural coverage assertions)
- `node tests/community-entrance-curriculum-browser.mjs` and `node tests/community-pwa-browser.mjs` with a working browser and staging test configuration. CI and isolated staging byte-verification results remain the release evidence, not assumptions.

Release identifier `20261223-core3`; public worker version 16 supports only explicitly listed versioned static URLs and never captures protected or query-bearing private responses. Revalidation headers cover curriculum and entrances. The public scenario module runs online; the optional public curriculum download includes the core and starter data. No protected writes, student profiles, authentication changes or production rollout are part of this increment.

See [class-specific course depth and acceptance register](SPEAKOUT-COMMUNITY-COURSE-DEPTH.md) for the subsequent outline and science draft expansion.
