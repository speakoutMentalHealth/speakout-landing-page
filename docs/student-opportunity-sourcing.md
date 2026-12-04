# Student Advantage — Opportunity sourcing
Research snapshot: 2026-12-04. Editorial candidates only; not live publication.

## Discovery registry
Use these sources to discover leads, not as sole verification:
- https://www.opportunitiesforafricans.com/category/scholarships/
- https://www.scholarshipair.com/
- https://www.afterschoolafrica.com/scholarship/
- https://scholarshipsforafricans.com/scholarships/nigeria
- https://opportunitydesk.org/
- https://www.youthop.com/browse
- https://www.opportunitiesafrica.com/
- https://scholar.africa/

Official providers:
- https://scholarship.education.gov.ng/
- https://scholarship.ptdf.gov.ng/guidelines
- https://csr-ngscholarship.totalenergies.com/scholarships/
- https://www.acu.ac.uk/funding-opportunities/
- https://waawfoundation.org/scholarship/

## Starter candidates
Recheck each official page immediately before publishing. Do not import expired opportunities or assert eligibility from a discovery site alone.

| Programme | Eligibility summary (not exhaustive) | Provider deadline | Official source/application landing page |
|---|---|---|---|
| NNPC/TotalEnergies National Merit Scholarship 2026/27 | Nigerian full-time undergraduates in NUC-accredited universities, year 1 or 2; UTME >=200; year 2 CGPA >=2.5/5; excludes similar oil/gas award recipients | 2026-12-07; time unspecified | https://csr-ngscholarship.totalenergies.com/scholarships/nmss |
| WAAW Foundation 2026/27 | African female university students in eligible STEM fields; review all need, academic, age and outreach criteria | 2026-12-18 12:00 WAT | https://waawfoundation.org/scholarship/ ; https://waawfoundation.org/applying-for-the-2026-2027-waaw-foundation-scholarship-who-were-looking-for-and-how-to-answer-the-questions/ |
| Queen Elizabeth Commonwealth Scholarships 2027/28 cycle 1 | Eligible Commonwealth graduates; minimum 2:1 or equivalent; eligible host course and university admission; review citizenship and programme rules | 2027-01-13 15:00 UTC (16:00 WAT) | https://www.acu.ac.uk/funding-opportunities/for-students/scholarships/queen-elizabeth-commonwealth-scholarships/ |
| NNPC/TotalEnergies International Scholarship 2027/28 | Nigerian graduates; at least second class upper earned within five years, NYSC completed; eligible management science, engineering and geoscience programmes in France | 2027-01-31; time unspecified | https://csr-ngscholarship.totalenergies.com/scholarships/tis |

TotalEnergies provider pages were available through indexed official text; re-open the actual pages before publication. Do not infer missing deadline times or award amounts.

## Reuse existing infrastructure
Existing admin-student-opportunities.html, js/admin-student-opportunities.js and workers/platform-api/src/student-opportunities.js support draft/save, approved admin verification, publish/withdraw, revisions, history and expiry. Do not introduce a second database or bypass these controls.

## Workflow and release checks
- Discover candidates daily using permitted feeds, APIs, newsletters or manual research. Confirm source terms/robots and feed access before enabling any automated fetching; no circumvention or copied articles/images.
- Prefer Nigerian opportunities and verified eligibility for primary/secondary, tertiary and graduates; filter for age, geography, education level, cost and field. Direct minors to guardian-assisted applications where required.
- Verify original provider, current cycle, eligibility, funding coverage, application destination, date, time zone, fees and authenticity. Record source URL, discovery URL, checked time and reviewer; unknown facts stay unknown.
- Deduplicate by provider/programme/cycle and canonical URL; never auto-publish unreviewed leads. Write original short summaries. Do not collect student documents or credentials for third parties.
- Existing deadlineTime assumes end of calendar day WAT. This can show an opportunity as open after a provider's earlier cutoff. Support exact provider deadline timestamps and timezone in API/admin/public display before publishing timed candidates, or use a clearly labeled earlier conservative internal cutoff. Do not alter the provider date.
- Review public listing pagination/expiry and withdrawal, source/application URLs, filtering, stale record handling, accessibility and rate limits. No extra paid service without approval.
- Use bounded scheduled discovery and review queues only after verifying access, quotas and source permissions. Automatic expiry must remain server-enforced. Daily alerts are opt-in, avoid duplicate messages and never promise awards.

Status: source research recorded; no Firestore writes, automation, or public publication performed. Existing release acceptance remains required.
