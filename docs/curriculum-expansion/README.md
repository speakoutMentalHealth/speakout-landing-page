# Complete class–subject coverage: continued draft batches

Scope: all 219 class-specific outline combinations already represented in the original platform framework. The baseline was 45 detailed draft combinations, leaving 174. No TV content, staging database writes, billing changes or production release. This is an original AI-assisted curriculum development programme; qualified Nigerian educators must review exact content and verify NERDC requirements. Outline placement alone does not certify official alignment.

## Accounting batch

All three senior secondary grades, 15 individual topic clusters per grade (five per term). Each cluster provides original explanatory teaching text, worked example, practice, answer, separate application and model response, objective, facilitator note, and independent question with an 8-mark marking guide. All figures and entities are fictional. Legal, financial reporting, tax and professional advice are outside scope. References for independent educational review, not copied lesson text or accreditation:

- OpenStax Financial Accounting: [trial balance](https://openstax.org/books/principles-financial-accounting/pages/3-6-prepare-a-trial-balance), [adjusting entries](https://openstax.org/books/principles-financial-accounting/pages/4-2-discuss-the-adjustment-process-and-illustrate-common-types-of-adjusting-entries).
- OpenStax Managerial Accounting: [variable and absorption concepts](https://openstax.org/books/principles-managerial-accounting/pages/6-summary).
- Existing [NERDC senior curriculum framework](https://www.nerdc.gov.ng/content_manager/new_senior_curriculum_home.html); exact syllabus alignment has not been certified.

## Authoring contract

A subject batch uses all existing grade/subject/term/cluster keys from COURSE_OUTLINE_ROWS. Write distinct domain-specific prose and questions, not generic prompts or slot-filling against topic labels. Use appropriate progressive difficulty, authentic-but-hypothetical examples, independent marking guides, and safety/accessibility notes. Do not compose original music or reproduce protected music; music lessons may use non-reproducing analysis, theory, isolated chords, and unpitched/basic drills; use clearly identified public-domain scores only when needed and verified. Avoid risky real-world exercises, private data, unsafe advice, invented official alignment, and unsupported claims. Language tracks requiring specific language selection need verified, fluent teacher-reviewed material; do not invent translations or conflate languages.

The Accounting TSV is human-editable source. Its generated JS module supplies concept and assessment arrays to the existing expansion exports. Keep each new subject in a separate module, with a deterministic source and an independent test, and register the module in the existing expansion data. Before each change inspect the latest branch state; do not overwrite other work. Test linking, exact key coverage, duplicate IDs, independent assessments, selected arithmetic or domain facts, and draft review status.

```
node docs/curriculum-expansion/audit-coverage.mjs
node --test tests/phase-community-accounting-expansion.test.mjs
```

The audit counts exact 15-cluster/30-week coverage, not just the presence of a subject name. It reports independent assessment coverage separately because original teaching combinations may lack a separate formal assessment bank. The final content gate requires all combinations with 30 linked units, three separate independent assessment papers per class/subject and no unreviewed claims of completeness. Review gates remain pending and production untouched.

## Historical science papers and selectable-pathway completion checkpoint (25 December 2026)

The assessment-only builder compiles original five-question, 40-mark term papers for the six historical science subject groups with complete teaching clusters: Basic Science (Primary 1–3), Basic Science and Technology (Primary 4–6), Intermediate Science (JSS 1–3), Biology, Chemistry and Physics (SS 1–3 each). Each has 15 individually authored assessment items per class, three term papers, editable source and a generated per-subject assessment-only module. No existing teaching rows are replaced. Verify explicit marking totals, uniqueness, source-to-module fidelity, independent questions, runtime linkage and selected calculations using:

```
node --test tests/phase-community-historic-science-papers.test.mjs
node docs/curriculum-expansion/audit-coverage.mjs
node docs/curriculum-expansion/audit-pathway-drafts.mjs
node --test docs/curriculum-expansion/build-subject-batch.test.mjs tests/phase-community-*.test.mjs
```

At this checkpoint, runtime coverage is **198 of 219** class–subject keys, **5,940 of 6,570** linked weekly units and **594 of 657** independent term papers, with no completed key missing an independent term paper. All six historical groups (18 class–subject keys, 54 papers) have their assessment gaps closed. The original 21 not-yet-linked keys require separately selectable tracks: 12 Nigerian-language keys (Hausa, Igbo, Yoruba) and 9 combined religious-studies keys (Christian Religious Studies, Islamic Studies). Their separate editable sources now cover every required track-grade variant: 54 drafts, 810 teaching clusters, 1,620 planned weekly units and 162 independent draft term papers. These do not count toward runtime coverage or increase the 219-key denominator. The existing grade/subject/term/cluster model has no track discriminator; a separate authorized product/model and UI integration is required to avoid collisions. See `pathway-drafts/README.md`.

All content remains educator-review-pending; actual relevant qualified professionals must review exact versions, language accuracy, faith-specific depth, marking, age appropriateness, safety and curriculum alignment. A passing offline test or audit is not educator sign-off, deployment, a declaration of complete runtime coverage or authorization to publish a later draft.

## Authorized selectable-pathway integration (25 December 2026)

The earlier 198-key checkpoint above is historical. The separately authorized integration links all 54 previously authored pathway variants without replacing their source material. The generated modules remain subject- and grade-band-specific, reproducible from editable TSVs. The model preserves all 657 baseline term outlines, exposes separate pathways under existing combined keys, and never defaults to a language or faith. The public and member curriculum interfaces identify the selected pathway on the lesson, review, examination and answer guide. Pathway practice is session-only by design, including in the member UI; no persistent language or religion choice/marker, account schema, security rule, or database change is introduced.

| Audit category | Baseline keys (combined keys count once) | Actual separately selectable material |
| --- | ---: | ---: |
| Detailed class–subject combinations | 219 / 219 | 252 class–subject/pathway variants |
| Linked weekly units | 6,570 / 6,570 | 7,560 |
| Independent term papers | 657 / 657 | 756 |
| Original combined keys with every required track | 21 / 21 | 54 track-grade variants |

All 162 pathway papers have five distinct questions with separate 8-mark guides. Historical assessment gaps are closed. These counts exclude the core learning plans and are not evidence of official alignment or independent educator approval.

Validation: source-to-module byte agreement, exact per-track audit, linkage/uniqueness, review and assessment separation, account slot exclusion, legacy curriculum and service-worker tests. The local browser test `tests/community-pathway-browser.mjs` exercises public UI and a synthetic member account adapter, not real authentication; browser execution requires a functioning Chromium installation. Full staging acceptance remains separate. No staging or production resource publication, CI deployment, billing, or database action is performed by this draft change.

```
node docs/curriculum-expansion/build-pathway-modules.mjs --check
node docs/curriculum-expansion/audit-coverage.mjs
node docs/curriculum-expansion/audit-pathway-drafts.mjs
node --test docs/curriculum-expansion/build-subject-batch.test.mjs tests/phase-community-*.test.mjs tests/phase-speakout-community-pwa.test.mjs
```

Independent qualified educators must verify exact-version content, language accuracy and pronunciation, faith-specific content, age appropriateness, safeguards and assessment rubrics before publication. Use the separate release snapshot and release gates; newer material must not enter the previously approved release automatically.
