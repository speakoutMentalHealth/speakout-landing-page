# Overnight continuation checkpoint — 24 December 2026

Owner-reviewed publication snapshot remains `2b94395b68927545573301ba6254cd58d190851b`; it is deliberately separate from the later teaching drafts. Do not treat newer batches as reviewed or licensed for public release.

Latest content checkpoint: `05f2364e94c6409eecbb6007565f80eebbf584b2`. Audit reported 66 of 219 class–subject combinations with all 15 clusters and 30 linked weekly units, 1,980 weekly units total, 144 independent term papers, and 153 missing combinations. The five batches since the 51-combination Commerce checkpoint are Marketing, Economics, Geography, Literature in English and Visual Arts (each SS1–SS3; 450 weekly units and 45 term papers in total). The latest full local suite passed 44 tests; the batch validator adds five tests. All five subject source/runtime/test files and registered expansion module revisions were verified against their locally tested blob hashes.

## Fast authoring and validation

Run the current audit before each batch; do not assume the checkpoint count is current.

1. Select an uncovered exact subject/class combination from `audit-coverage.mjs`. Read all 15 existing class-specific topic titles.
2. Write substantive domain-specific explanations, worked models, practice and responses, separate applications and responses, distinct examination questions with mark allocations, precise objectives and safe facilitator notes. The authoritative human-editable source uses the existing thirteen-field pipe-separated format (class, term, cluster, explanation, example, practice, answer, application, response, exam, marking, objective, facilitator). Use full class labels such as `Primary 4` or `JSS 2`; numeric labels are accepted for SS only. Include only complete class batches, and use a distinct source/JS filename and export prefix.
3. The new validator builds a separate module deterministically. Example command (replace all placeholder values with real names and appropriate marks; use a new output filename):
   ```
   node docs/curriculum-expansion/build-subject-batch.mjs --source docs/curriculum-expansion/NEW-AUTHORED-SUBJECT.tsv --subject "EXACT EXISTING OUTLINE SUBJECT" --prefix UNIQUE_SUBJECT --out js/community-course-unique-subject-data.js --marks 8
   ```
   It rejects missing clusters, unknown outline keys, duplicated explanations, repeated exercises, identical exam/weekly questions and thin teaching text. It does not author or certify prose, does not register the module, and cannot publish. Read and check every row, including correct mark allocations and subject-specific facts; set age-appropriate marks and note.
4. Register the module with the expansion exports only after the batch is checked. Preserve file SHA concurrency safety and check remote branch head before the write. Run the coverage audit and batch-specific tests plus prior regression tests. Test the builder:
   ```
   node --test docs/curriculum-expansion/build-subject-batch.test.mjs
   ```
5. Commit source, generated module, independent tests, any reference notes, and registration via additive draft-only GitHub changes with `[skip ci]`. Verify exact remote blob hashes; report cumulative audited counts. Pending professional review flags, staging/production boundaries and TV deferral remain unchanged.

The overnight scheduled continuation may start while other work is present. Inspect branch head before writing and avoid concurrent integration. No quota consumption or production deployment is necessary for the offline curriculum batches. At 09:00 Africa/Lagos the separate staging readiness check will inspect actual quota and release gates; later unreviewed content must not be treated as accepted.
