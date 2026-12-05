# Student media release follow-up — 5 December 2026

## Verified source defects corrected
- TV discovery previously rendered only the first 18 results per media group, while counting every result. Each group now exposes all loaded matches in batches of 18 without extra database requests. Counts distinguish shown and total results; keyboard focus is retained when the final control disappears. Older cached HTML is supported.
- Curated topic shortcuts (including student/campus/school and AI/machine learning) now use related alternative terms, not a requirement that every word appear together. Ordinary multiword searches retain AND matching. Filter reset restores selected tab accessibility state.
- Direct JavaScript parsing and 11 simulated DOM checks on a synthetic 45-item catalogue passed, including access to all 43 matching student videos. New regression tests included. Actual CI, deployed mobile checks and external player verification remain pending. No changes to Worker, Firestore, rights or age policy.

## Release and pilot gates
- #523 remains the separate opportunity replenishment PR: 11 previously measured live listings; 13 additional candidates require individually verified publication. Combined staging acceptance failed with HTTP 429. Existing scheduled retest should be used, not duplicated.
- Kiddies TV: 30 approved source videos (ages 3–5: 9, 6–9: 25, 10–12: 8, 13–17: 5; overlaps); 27 additional candidates remain draft-only. Full-watch review, factual accuracy, age suitability, rights/attribution, captions and device playback are required. The 100 approved-video target has not been reached. Do not automatically approve candidates or claim production counts.
- SpeakOut TV: direct public API retrieval was unavailable in this session, so actual live catalogue count and playback are not verified. General TV is not a child-approved collection.
- Before WhatsApp recruitment: record exact deployed acceptance, authorized account/affiliation and recovery tests, minimum active opportunities, content/child safety sign-off and 10–20 controlled pilot users with permission and support. Verify final registration URL and school-code instructions before generating recruitment QR and artwork. Do not publish a campaign before gates pass.

No production data writes or expenditure.
