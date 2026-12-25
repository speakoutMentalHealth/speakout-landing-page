# Selectable pathway drafts

These source files support the existing outline subjects **One Nigerian language** and **Christian Religious Studies or Islamic Studies (as applicable)**. Each language or Religious Studies pathway needs its own grade-specific lessons and examinations. The track-aware draft model addresses variant lessons and papers by grade, subject, term, cluster and explicit pathway ID. The original 219-key outline is unchanged. Each source remains independently editable and available for qualified educator review.

| Existing subject | Draft source directories |
| --- | --- |
| One Nigerian language | `hausa`, `igbo`, `yoruba` |
| Christian Religious Studies or Islamic Studies (as applicable) | `christian-religious-studies`, `islamic-studies` |

Store the same 13-field pipe-delimited source used by the existing subject builder. Each populated grade must provide all 15 clusters, including a distinct question and its marking guide for each cluster. Use the grade and term order from the existing outline. Put references and review notes beside the source file with a matching `-references.md` suffix.

Run `node docs/curriculum-expansion/audit-pathway-drafts.mjs` to verify source key coverage, distinct content and paper counts per track. It reports editable source counts and actual runtime linkage separately. Run `node docs/curriculum-expansion/build-pathway-modules.mjs --check` for exact source-to-generated-module agreement, and `node docs/curriculum-expansion/audit-coverage.mjs` for baseline and physical counts. All 54 variants are linked, with 1,620 physical weekly units and 162 independent papers. The 21 original combined keys count once each only if every required pathway is complete.

Educator review includes accurate spelling, tone and pronunciation, cultural and faith context, assessment criteria and accessible classroom delivery. This directory contains original candidate drafts with review pending. The public and member draft interfaces require explicit pathway selection. Pathway choices and markers are session-only; no account or persistent browser storage is used for them. No official alignment or deployment is claimed.
