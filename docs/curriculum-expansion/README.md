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
