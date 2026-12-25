# SpeakOut Community — six-section supplementary resource pack v1

**Draft review collection, 24 December 2026.** This is a new original, AI-assisted batch for the SpeakOut Community upgrade (PR #620). It has six sections, four complete short-format supplementary resources per section, 72 formative checks and answer explanations, and 24 activities. It is not a complete curriculum, full library book collection, clinical offering, finished media library, or accredited course catalogue.

## Files

- `resources.json`: canonical versioned, stable-ID editorial inventory, including source references, target audiences, intended destinations and required human reviews.
- `validate.mjs`: dependency-free, offline structure, draft safety, and optional per-section Markdown export.
- `validate.test.mjs`: positive and negative contract tests, export checks and selected numerical answer checks.

This folder is inside `docs/**`, which is excluded by the existing Firebase Hosting configuration. The repository itself is public; therefore it deliberately contains no personal records, credentials, proprietary third-party materials or confidential reviewer details. Do not store real participant responses or reviewer names in this public folder.

## Local review

From the repository root, using Node 24 (no credentials, network requests, Firebase SDK, or dependencies):

```
node docs/community-resource-pack/validate.mjs
node --test docs/community-resource-pack/validate.test.mjs
node docs/community-resource-pack/validate.mjs --export /tmp/speakout-review-v1
```

Choose a new empty export directory; existing output files are refused. Each section export contains teaching text, exercises, answer keys and accessibility notes. The output is review material, not a student-facing published exam. Print using your local Markdown viewer if desired.

## Inventory and publication gates

| Section | Resources | Required next decision |
| --- | ---: | --- |
| Academy | 4 | Educator checks accuracy, class mapping, lesson progression and appropriate use as supplementary materials. NERDC portal is a reference, not evidence of alignment. |
| Digital library | 4 | Editorial and rights review; publish as original short references or worksheets only. Do not misrepresent them as full books. |
| MindCheck | 4 | Qualified mental-health and safeguarding review of educational wording, age suitability and locally appropriate support pathways. Never treat them as screening or treatment. |
| Kiddies TV | 4 | Early-years/safeguarding feedback, then create and review original visuals, narration, synchronized captions, transcript and playback before any video entry is released. Scripts are not actual videos. |
| Skills development | 4 | Practitioner checks instructions and learning assessment; supplementary workshops only. |
| Community | 4 | Community coordinator checks boundaries and safeguarding, local applicability and accuracy. No live opportunity or mentorship availability is implied. |

## Controlled publication plan

1. **Keep draft state.** The structural validator intentionally rejects approved or publicly publishable state. It is not a production importer and cannot authorize a release.
2. **Review by exact ID/version.** For each item, record the reviewer's authorized role, date, corrections, decision, source/rights assessment, accessibility and safeguarding result, and intended audience. Keep actual identities in the existing protected editorial process, not in the public repository. Reviewers must see the full content and answer keys, not just metadata.
3. **Route to a supported destination.** Confirm the target collection, supported resource type, role-based visibility, field schema and content-specific publishing workflow. Existing book and internal-course readiness rules require at least 2,500/5,000 words respectively, and some audience guides require 5,000. These short resources are deliberately not imported into those catalogue types as if complete. The existing Kiddies starter importer accepts its own specific pack, not this schema. Where a supported resource adapter does not exist, prepare and test that adapter separately without weakening existing publication controls. No fabricated external URLs or media.
4. **After quota availability is verified**, test the approved adapter in isolated staging with a bounded pilot. Use stable resource IDs, draft-only creation, no overwrite of pre-existing content, and verify metadata and access by role. Stop if capacity, access, validation or rollback fails. Do not issue repeated requests while quota is unavailable.
5. **Publish only individually approved records** through the existing authorized editorial controls once their target is verified. Assets for scripts must exist, with rights and accessibility review, before declaring playable media. Preserve content revisions and record release evidence. Do not enable billing or write to production merely because allocation recovers.

## Review status

Technical validation checks structure and selected numerical examples only. It does not certify medical, pedagogical, legal, copyright, or accessibility review. No upload to Firestore, media storage, catalogue or production has been performed. The resource batch is ready for human editorial review and adapter preparation; it is not automatically eligible for public publication.
