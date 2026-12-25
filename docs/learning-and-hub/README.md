# SpeakOut E-library and Speak Hub: extended editorial drafts

Scope revision, 24 December 2026: SpeakOut TV and Kiddies TV are deferred. Preserve their existing assets unchanged. This batch focuses on the e-library and skills/community learning. It neither changes live content nor adds to the completed class–subject combination count.

| Draft | Destination | Contents |
|---|---|---|
| The Independent Learner's Workbook | E-library | Six distinct chapters, worked problems, retrieval exercises, source checking, study planning and portfolio capstone |
| From Community Idea to Working Project | Speak Hub / existing internal skills course catalogue | Five two-lesson modules, fictional problem and prototype exercises, ten checks, capstone and 100-mark rubric |

Both manuscripts are original AI-assisted drafts, not third-party publications. Confirm the exact Speak Hub destination and existing category taxonomy before any write. The reused generic cover references are existing catalogue artwork, not new bespoke covers or a guarantee that the asset has been approved.

## Offline validation and export

From repository root using Node:

```
node docs/learning-and-hub/build-drafts.mjs /tmp/speakout-learning-hub-review
node --test docs/learning-and-hub/validate.test.mjs
```

Choose a new empty output folder. The reproducible export creates `book.json`, `course.json` and `readiness.json`, using the actual existing platform readiness functions. Count substantive chapter/lesson text separately from metadata and assessment duplication. These are review exports only: there is no Firestore client, auto-publication or production import.

## Independent review

- Nigerian educator: verify age-appropriateness, terminology, accuracy of worked examples, exercises and assessment. The workbook is supplementary, not a national curriculum.
- Project-management or community-practice reviewer: evaluate course steps, realistic constraints, quality checks, role/approval boundaries and capstone rubric.
- Accessibility and editorial reviewers: check prose, headings, numeracy, figure alternatives, readability and cover rights. Require confirmation of any illustrations before publication.
- Safeguarding reviewer: confirm that all workshop data is fictional or properly authorized, no real participant data is required, and learner instructions preserve consent and reporting boundaries.
- Record decisions by exact ID/version in the protected editorial process. Do not publish reviewer identities in the repository or treat automated checks as independent sign-off.

## Scope and release

The curriculum baseline remains 45 detailed class–subject combinations of 219 (174 outstanding). MindCheck and Community resource expansion also remains outstanding. Do not count this workbook and internal course as class-specific national curriculum coverage. Keep the existing six-section supplementary resource pack and its draft safeguards intact; defer television work.

After actual quota recovery, approved staging pilot and independently reviewed content may proceed through the existing authorized draft creation workflow. Do not overwrite existing records, bypass visibility, enable paid billing, or change production. Test with bounded draft records, stable IDs, and documented status/role access. Publication requires explicit editorial acceptance of the exact version. The quota refresh alone does not approve materials.
