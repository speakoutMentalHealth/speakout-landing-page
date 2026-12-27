# Long-form editorial acceptance — exact six candidates

Use the original canonical drafts; do not create parallel catalogue IDs or interpret
this technical packet as independent educator approval. No TV scripts or clinical
resources are included. All six candidate manuscripts remain draft-only.
Run from the repository root:

    node docs/learning-and-hub/release-review.mjs --check
    node --test docs/learning-and-hub/validate.test.mjs docs/learning-and-hub/release-review.test.mjs
    node docs/learning-and-hub/release-review.mjs --export /tmp/new-speakout-review

The generated packet includes 6 exact JSON drafts, 6 readable Markdown review copies
(including answer keys/rubrics), the SHA-256 manifest and a reviewer checklist. The
minimum instructional body totals are checked against current content readiness
functions; metadata and assessment duplication do not count toward these totals.
The manifest also fixes title, candidate ID, source hash, version, intended audience,
cover, lesson/chapter count, reviewer disciplines and exact artifact digest. All
pending decisions are null and publicationAllowed is false.

Reviewers must check the full material, not just the manifest. Confirm the exact
artifact reviewed, make an authorized independent decision, resolve corrections,
and preserve confidential approval evidence in the protected editorial process.
The referenced artwork files exist at the current main checkpoint; their presence
does not establish rights approval. Review cover and illustration rights separately.
Re-run structural checks and regenerate hashes only if material changes; never
carry an approval forward to changed bytes. The offline tool cannot import, approve,
publish or alter live data. Use existing authorized editorial staging and separate
release acceptance, checking all public and non-public records for duplicate IDs,
actual category taxonomy, role permissions, rollback, and live read-back.
