# Senior-secondary Digital Technologies expansion (educator review draft)

Adds 45 original teaching clusters to the current Community curriculum, aligned to the existing class-specific draft outline: SS1, SS2, SS3, three terms per grade, five concept/application pairs per term. The actual curriculum model resolves these to 90 linked weekly lessons with teacher notes, worked examples, guided practice and distinct applications. Nine independent term assessment papers contain five 8-mark questions each and separate marking guidance.

## Local validation

From the repository root with Node 24 and no live credentials:

```
node --test tests/phase-community-digital-technologies-expansion.test.mjs
node docs/digital-technologies/build-catalogue-drafts.mjs /tmp/new-speakout-digital-review
```

The existing source rows remain intact. The 45 new rows are appended using the original model's data contract. The builder converts the same original material into one candidate full-length course and one candidate companion handbook (not independently authored material). Committed course.json and book.json are the generated draft records, and readiness.json is the local structural check report. Both deliberately have draft status and publicationAllowed=false. Review exact content, schema compatibility, cover asset rights/existence and assessment representation against the deployed catalogue before any controlled draft import. No admin, production or live staging action is performed by the builder.

## Scope and coverage (including subsequent Primary 4–6 pre-vocational expansion)

| Band | Total non-core combinations | Detailed teaching drafts | Outline-only |
|---|---:|---:|---:|
| Nursery | 9 | 9 | 0 |
| Primary | 57 | 12 | 45 |
| JSS | 51 | 9 | 42 |
| SS | 102 | 15 | 87 |
| Overall | 219 | 45 | 174 |

The machine-readable curriculum-inventory.json lists the exact class-subject rows and counts. It does not claim detailed weekly coverage for core Mathematics/English, official curriculum alignment, or completed national exams. Even detailed drafts need external educator review and refinement. Some previously completed concept pairs do not yet have independent assessment questions; see inventory.

## Expansion plan

Use the existing exact outline for every remaining class-subject combination. For each, write 15 concept clusters across the three terms, two weeks per cluster (Learn / Apply), original worked examples and distinct exercises with answers, teacher-specific guidance and a five-question independent term paper with rubric. Use age-appropriate and subject-specific activities, not title substitution or repeated boilerplate. Early years should use observation and play, not graded certification. Add actual illustrations, labs or media only when needed, safely reviewed and rights-cleared. Language, religion, health and vocational content require appropriate subject specialists. Source curriculum reference: https://www.nerdc.gov.ng/content_manager/new_curriculum_home.html and https://www.nerdc.gov.ng/content_manager/new_senior_curriculum_home.html ; official class/term mapping must be checked by Nigerian educators.

Parallel content tracks: substantively author courses to the existing minimum (5,000 curriculum words; no padding); curate only rights-cleared books or publish original reviewed manuscripts (2,500+ words, or 5,000+ for applicable audience guides); develop professionally reviewed MindCheck education, safeguarded children's video assets and practical community/skills resources. Review placeholders are not finished content. Build and test offline. Use stable IDs, explicit draft state, import only through supported schemas under authorized editorial roles after restored staging quota and successful acceptance. Do not merge, publish, activate billing or alter production merely because a local test passes.
