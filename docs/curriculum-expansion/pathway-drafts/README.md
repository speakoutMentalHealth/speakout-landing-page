# Selectable pathway drafts

These source files support the existing outline subjects **One Nigerian language** and **Christian Religious Studies or Islamic Studies (as applicable)**. Each language or Religious Studies pathway needs its own grade-specific lessons and examinations. The current model addresses lessons and papers by grade, subject, term and cluster, with one slot per cluster. Registering multiple variants under an identical key would collide. Each source remains independently editable and available for qualified educator review.

| Existing subject | Draft source directories |
| --- | --- |
| One Nigerian language | `hausa`, `igbo`, `yoruba` |
| Christian Religious Studies or Islamic Studies (as applicable) | `christian-religious-studies`, `islamic-studies` |

Store the same 13-field pipe-delimited source used by the existing subject builder. Each populated grade must provide all 15 clusters, including a distinct question and its marking guide for each cluster. Use the grade and term order from the existing outline. Put references and review notes beside the source file with a matching `-references.md` suffix.

Run `node docs/curriculum-expansion/audit-pathway-drafts.mjs` to verify source key coverage, distinct content and paper counts per track. Its counts describe editable draft material. The platform coverage audit continues to count only linked lessons and papers within the 219 existing class–subject keys. Baseline keys with every intended pathway authored are reported separately for future integration.

Educator review includes accurate spelling, tone and pronunciation, cultural and faith context, assessment criteria and accessible classroom delivery. This directory contains original candidate drafts with review pending. A track-aware product model and integration are a separate dependency.
