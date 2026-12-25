# Primary 4–6 Pre-vocational Studies expansion — review edition

Adds 45 original class-specific teaching clusters, mapped to the existing outline for Primary 4, 5 and 6 (all three terms). The curriculum model now provides 90 new linked weekly Learn/Apply lessons for these classes and nine independent five-question term papers (25 marks each). The programme uses safe fictional examples and paper-based activities; it does not instruct children to do real trading, hazardous tool work, equipment repair, unsupervised food handling or farm operations. A teacher must review age placement, content, and safeguarding before use.

## Review and build

```
node --test tests/phase-community-prevocational-expansion.test.mjs
node docs/pre-vocational/build-catalogue-drafts.mjs /tmp/new-speakout-prevoc-review
```

The generated catalogue drafts are `course.json` and `book.json` (one course and one companion reference handbook derived from the same original teaching material). `readiness.json` records structural thresholds, not professional endorsement. The draft course and book do not become public because they pass word counts. Review full schema, existing content IDs, author attribution, asset rights and suitability with the responsible editorial operator before import. The source remains in the existing curriculum data contract.

Reference links for qualified reviewer, not copied resources: NERDC basic curriculum portal https://www.nerdc.gov.ng/content_manager/new_curriculum_home.html ; WHO food hygiene education https://www.who.int/activities/promoting-safe-food-handling/five-key-to-safer-food/ . These do not establish official curriculum alignment. Food-handling activities remain fictional and paper-based.

Combined with the senior-secondary Digital Technologies batch, this branch adds 90 concept clusters, 180 weekly lesson records and 90 independent assessment questions across six class-subject combinations. The current inventory is maintained in docs/digital-technologies/curriculum-inventory.json. No staging or production database writes were made by this work.
