# Frozen owner acceptance and release admission — 25 December 2026

## Content scope and authority

The project owner stated on 25 December 2026 that all resources have been verified and approved and instructed continuation of the other release requirements. The exact reviewed snapshot is [f154188d7efca26504afb2aab2f59245d07d18b5](https://github.com/speakoutMentalHealth/speakout-landing-page/commit/f154188d7efca26504afb2aab2f59245d07d18b5). This supersedes the earlier owner acceptance cutoff for subsequent release planning. Record this as **owner-reported verification and approval** of that revision; the previous owner statement reported independent professional educator review. No reviewer identity, accreditation, school signature, individual disposition, clinical authorization, rights clearance, or detailed NERDC mapping is inferred or fabricated. The protected review records have not been inspected. Preserve all draft/review/publication flags. This documentation-only commit is not itself a new content revision and does not authorize later content.

The frozen snapshot audit verifies 219/219 baseline combinations, 6,570/6,570 linked weekly units, 657/657 separate independent term papers, and 21/21 combined keys with every alternative. Physical alternatives yield 252 non-core grade/subject/pathway combinations, 7,560 linked units and 756 independent papers. The separate 45 core term plans have 900 linked objectives and weekly practice, not independent papers. Prior offline regression result: 265/265; 39/39 changed blobs verified. The prior curriculum automation is paused.

The accompanying `release-review-inventory-20261225.csv` is a non-identifying per-term evidence index: 45 core + 594 ordinary non-core + 162 selectable track term rows = 801. The explicit track rows replace rather than duplicate the 63 combined-key term outlines. It contains no reviewer names or claims of approval; actual teacher, rights, specialist and safeguarding evidence remains in school-controlled/protected records. To verify the inventory against the frozen model, run `node docs/curriculum-expansion/build-release-review-inventory.mjs --check`. If a future content revision changes the model, regenerate a separate versioned index rather than silently updating the accepted snapshot.

## Candidate supplementary resources (not public records)

Source: `docs/community-resource-pack/resources.json`, blob `a83c319c41cebbbeb234d6a5bc448874187ae2bd`. Frozen pack ID `community-resources-2026-12-24-v1`. Twenty short-format resources from five non-TV sections are in scope for destination/rights/editorial assessment. The four Kiddies TV script items and all SpeakOut TV work are deferred. The MindCheck educational items require separate qualified mental-health and safeguarding release checks; user-reported professional educator approval does not replace them. The short resources are not full books or full courses.

| Section | Stable item ID | Title | Still required for launch |
| --- | --- | --- | --- |
| academy | `so-res-academy-fraction-market-v1` | Fraction market: equal shares | Exact-ID editorial/rights, audience, applicable specialist review and supported destination required |
| academy | `so-res-academy-climate-and-water-v1` | The journey of water | Exact-ID editorial/rights, audience, applicable specialist review and supported destination required |
| academy | `so-res-academy-reading-for-evidence-v1` | Read, infer and prove | Exact-ID editorial/rights, audience, applicable specialist review and supported destination required |
| academy | `so-res-academy-ratio-and-rate-v1` | Rates and proportional reasoning | Exact-ID editorial/rights, audience, applicable specialist review and supported destination required |
| library | `so-res-library-source-checker-v1` | The source-checker's pocket reference | Exact-ID editorial/rights, audience, applicable specialist review and supported destination required |
| library | `so-res-library-note-taking-v1` | Make notes you can use | Exact-ID editorial/rights, audience, applicable specialist review and supported destination required |
| library | `so-res-library-copyright-reading-v1` | Responsible reading and sharing | Exact-ID editorial/rights, audience, applicable specialist review and supported destination required |
| library | `so-res-library-reading-circle-v1` | Community reading circle kit | Exact-ID editorial/rights, audience, applicable specialist review and supported destination required |
| mindcheck | `so-res-mindcheck-feelings-vocabulary-v1` | Understanding feelings without labels | Separate qualified mental-health and safeguarding review required |
| mindcheck | `so-res-mindcheck-stress-support-v1` | When demands feel overwhelming | Separate qualified mental-health and safeguarding review required |
| mindcheck | `so-res-mindcheck-supportive-listening-v1` | How to listen when someone opens up | Separate qualified mental-health and safeguarding review required |
| mindcheck | `so-res-mindcheck-help-seeking-map-v1` | Build a personal support map | Separate qualified mental-health and safeguarding review required |
| skills | `so-res-skills-portfolio-plan-v1` | Build your first personal portfolio | Exact-ID editorial/rights, audience, applicable specialist review and supported destination required |
| skills | `so-res-skills-spreadsheet-budget-v1` | A practical spreadsheet budget | Exact-ID editorial/rights, audience, applicable specialist review and supported destination required |
| skills | `so-res-skills-git-collaboration-v1` | GitHub for beginners: work in versions | Exact-ID editorial/rights, audience, applicable specialist review and supported destination required |
| skills | `so-res-skills-customer-discovery-v1` | Interview users before building | Exact-ID editorial/rights, audience, applicable specialist review and supported destination required |
| community | `so-res-community-family-conversation-v1` | A family listening routine | Exact-ID editorial/rights, audience, applicable specialist review and supported destination required |
| community | `so-res-community-mentor-meeting-v1` | A first mentorship meeting | Exact-ID editorial/rights, audience, applicable specialist review and supported destination required |
| community | `so-res-community-volunteer-action-v1` | Plan a small volunteer project | Exact-ID editorial/rights, audience, applicable specialist review and supported destination required |
| community | `so-res-community-community-goal-v1` | Personal growth: a seven-day experiment | Exact-ID editorial/rights, audience, applicable specialist review and supported destination required |

## Candidate full-length catalogue drafts (not public records)

The four committed drafts below are explicitly draft-only; their source JSONs set `publicationAllowed=false`. A third book and course are reproducibly derived from the original manuscripts, not automatically published. IDs and destination refer to the existing proposed schema only; confirm actual category, asset rights and visibility through the protected editorial process.

| Stable ID | Title | Source | Git blob SHA |
| --- | --- | --- | --- |
| `digital-technologies-companion-handbook-v1` | Digital Technologies Companion Handbook | `docs/digital-technologies/book.json` | `062ddf204cfbda818628b1009439cd8fe990a737` |
| `digital-technologies-foundations-to-capstone-v1` | Digital Technologies: Foundations to Capstone | `docs/digital-technologies/course.json` | `6e7381d42647272fe03cf625dda17a0e0551cdb2` |
| `pre-vocational-practical-skills-companion-v1` | Pre-vocational Practical Skills Companion | `docs/pre-vocational/book.json` | `ca6c156ba0c491cd5b395aeae2fa204b0a8f5536` |
| `pre-vocational-foundations-to-paper-enterprise-v1` | Pre-vocational Studies: Practical Skills and Enterprise | `docs/pre-vocational/course.json` | `b2798da88a58408f6df16b9c64d83086eeb65509` |
| `so-independent-learner-workbook-v1` | The Independent Learner's Workbook | `docs/learning-and-hub/build-drafts.mjs` and manuscript | See frozen snapshot |
| `so-community-project-idea-to-working-project-v1` | From Community Idea to Working Project | `docs/learning-and-hub/build-drafts.mjs` and manuscript | See frozen snapshot |

Frozen learning-and-hub source blobs: builder `7d85f9b774673ec146aaa92945ac87ea0c2e4907`, workbook manuscript `ccbbf4305b505fdc79bde46bd24719697e6a72b9`, project manuscript `d5db5ee0650488d98ce6704958e11a4fbf13e47f`.

The four original teaching illustrations in `docs/learning-and-hub/illustrations/` remain candidate assets; verify rights, accessibility and supported adapter before publication. Digital Technologies readiness reports 7,848 course lesson words and 5,971 book chapter words; Pre-vocational readiness reports 8,619 and 5,641, respectively. These are draft structural checks, not authorization. For the learning-and-hub drafts, the offline export was reproduced against the exact frozen manuscripts and content-visibility helpers: 3,042 workbook chapter words (six chapters) and 5,977 project course lesson words (ten lessons, five modules; 100-mark rubric). Both passed the actual minimum-content readiness checks. The two prior course/book pairs and readiness JSONs regenerated byte-for-byte. Resource-pack and learning-and-hub test suites passed 11/11; the original pack validator also passed (24 preserved draft items, 72 paired checks, 24 activities; four TV script items are excluded from the release scope). All six catalogue candidates retain their original non-public state. No new TV development occurred. Do not bypass the full-length, role, review, visibility or supported adapter requirements for any resource.

## Staging admission evidence (read-only)

- Project `speakout-portal-staging`, default Firestore database, Spark plan. Firebase project quota dashboard on 25 December displayed **0 / 50,000 reads, 0 / 20,000 writes and 0 / 20,000 deletes** for the current daily quota. Hosting downloads displayed 108.5 MB / 10 GB monthly and hosting storage 2 GB / 10 GB total. These are console-reported values, not an admission or deployment test.
- The Firebase 7-day historical operations chart, displayed in UTC+1, reported 8,246 reads on 23 December and 85,029 reads on 24 December; writes 451 and 3,965; deletes 247 and 2,201, respectively. A chart-day total above the daily quota is evidence of a substantial read surge, but the chart's UTC+1 daily buckets differ from the Pacific quota boundary; its billable metrics may not equal quota usage.
- [Combined Release Acceptance run 51447045659](https://github.com/speakoutMentalHealth/speakout-landing-page/actions/runs/51447045659) failed 23 December at approval-state browser (HTTP 429 `DATABASE_CAPACITY`). The logged `service`, `status`, `reason`, `quotaMetric` and `quotaLimit` were all unavailable. The Google Cloud quota detail console returned HTTP 403. Thus the daily counters are available, but the exact original limiting service/metric is still unidentified; do not assume that it has cleared. No release rerun, database mutation, billing change or production action occurred.
- PR #620 remains open and draft at `df5868f2ddd5f51c9e590cc0379cbc5a9a5f2234`, 26 of 27 pull-request workflows successful, one failed. The isolated quota-efficiency revision `c52837b4f23d95d6d7dca5ac8a89009695280b77` is exactly two commits ahead, no divergence, changing only `tests/approval-state-browser.mjs` and a new regression test. Its syntax check and two deterministic tests passed against exact fetched blobs. It allocates and verifies one synthetic identity at a time, preserves eight roles/states, fresh browser contexts and cleanup, fails closed on capacity, and does not create a bypass. It has **not** been integrated or run against staging.
- The frozen curriculum revision is 294 commits ahead of the PR head; the comparison returned 300 files (API cap). Do not blindly merge the curriculum branch, use its moving head, or include unrelated changes. Main lacks the Community curriculum model; release must include a separately reviewed, dependency-complete candidate based on the accepted target. Do not publish until the supported, tested production workflow and rollback are confirmed.

## Gates still required

1. Obtain authoritative quota/error metric or bounded read-only evidence identifying the prior 429 and confirming that the relevant limit has cleared. Do not automatically retry while unidentified. No billing or quota increase.
2. Confirm exact version-specific protected editorial and independent educator records with class/curriculum mapping verified or explicitly unmapped; separately verify any required clinical, vocational, community-practice, rights, asset, safeguarding and accessibility review. Do not store identities in GitHub. Confirm resource type, appropriate visibility, catalogue adapter, and review/rights/approval state. Do not import short resources as full books/courses or TV scripts as videos.
3. Once admitted, integrate the isolated test efficiency change only if the PR head is still compatible, then one bounded staging acceptance through the supported existing workflow; verify actual deployment, authenticated cross-role behavior, and cleanup. The local Chromium binary was unavailable for the completed curriculum's new browser test; its public and mocked-account contract is not live authenticated acceptance.
4. Prepare a separate, exact-version resource release PR with complete dependencies, no unrelated changes, a validated supported publication adapter and production rollback evidence. Independently review its exact diff, run all required gates, and verify production URLs and role visibility only after release. Keep media TV and later unreviewed content out. No direct database bypass or paid changes.

This document records a release admission hold, not a release or assertion of professional sign-off.
