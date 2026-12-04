# Student experience release
See [school-stage release gates](school-stage-release.md).

### Dedicated student UI/UX batch — 2026-12-04
- Student Advantage home, Opportunity Hub, Learning, Talent Discovery and Student Survival Centre now have distinct HTML routes and a common responsive five-destination navigation. The home contains only discovery cards, not embedded full sections. Existing Academy, E-Library, forum, TV and MindCheck remain linked via their existing routes. Old fragment links resolve to the correct page, with normal fallback links when scripts are unavailable.
- Student-specific shell uses compact brand/account header, mobile-first cards and reduced-motion/transparency handling. Existing account-controls behavior is preserved for other pages. Opportunity and support modules load only on their respective pages; public opportunity fetch is not initiated by the home page.
- Browser acceptance updated to traverse real page links, preserve admin publication and scholarship filters, verify section isolation and mobile width at 320px/390px and desktop, then exercise support reminders and mini mock. Exact deployed visual, browser, accessibility and performance verification remains pending; no claim of passing CWV or full dashboard restyling. PR #501 reading fixes remain separate. No production data changed.

### Authenticated dashboard follow-up
- Home is focused on next action and discovery. Profile and school affiliation live on student-profile.html; course history, partner learning and certificates live on student-activity.html. All reuse the existing authenticated module, role guard and database. Only the relevant page requests its data. Existing dashboard fragment links are routed to their new destinations.
- Previous E-Library tracker update preserved from main; student UI evidence now lives in this separate document to avoid conflicts. Dedicated public pages previously passed four reported workflows; new authenticated changes require fresh checks. Staging smoke test now follows Activity navigation; structural regression tests added. Live mobile inspection and service-wide styling still outstanding.
