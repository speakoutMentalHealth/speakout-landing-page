# Community participation: Android, iOS and web

**Scope:** Native development and responsive browser implementation. Production release remains subject to integrated staging acceptance and the existing release gates.

## Journeys
| Department | Web | Native development deep link | Source of truth |
|---|---|---|---|
| Community Events | `community-events.html` | `speakout-community-dev://department/events/participate` | Existing `newsEvents` editorial records |
| Contribution Centre | `community-contribution.html` | `speakout-community-dev://department/contribution/participate` | Existing volunteer, role, student, author, partnership and donation journeys |
| Welfare & social support | `community-welfare.html` | `speakout-community-dev://department/welfare/participate` | Published resources, programmes, MindCheck and general contact |

The same account and approval checks remain authoritative. Community does not create a second application record, duplicate private beneficiary records, route payments, reserve events or claim aid eligibility. Native browser handoffs clear the in-memory session; the canonical service verifies its own browser login. No identity tokens are included in URLs. MindCheck opens its established native hub. Illustrative imagery describes the community concept, not an available physical venue.

## Public calendar endpoint

`GET /v1/community/news` (environment-specific existing Platform API). No body, query parameters or credentials. Existing editorial public statuses are `active` and `published`. Firestore query projects seven known fields, caps reads at 30, and accepts only valid document names from the expected collection and project. Output schema version 1 includes display metadata, public status and a boolean `hasArticle` flag. No raw body, provider URL, personal document identifier, private fields or image URLs leave the projection. Records are sorted in the bounded selection; the feed does not claim comprehensive schedule coverage. A listed date may be event or publication date; an invalid or missing date is shown as undated. Only exact official article links are generated, and otherwise the existing newsroom remains the handoff.

The browser and native public models have byte parity. Data loads only on deliberate action, no private authentication, no-store, with an eight-second abort timeout, no persistence, and cancellation on leaving/backgrounding. Local category, listed month and search filters do not transmit user search terms. The web pages and endpoint are excluded from the PWA cache. Offline native users can still discover contribution and resource pathways, but online destinations require connectivity.

## Acceptance and release

- Native: `npm run check` in `apps/community-mobile`; `npm run bundle:check` for both native platform bundles.
- Contracts: `node --test tests/phase-speakout-community-participation.test.mjs`.
- Browser: GitHub Actions uses synthetic news and account fixtures; no live traffic or real users. Checks 320, 390, 768 and 1440 px layouts, loading/retry/cancel/empty states, stage/production separation, text escaping, filters, static routes and no-JS fallback; captures screenshots.
- Device CI: extends existing offline Android smoke and iOS simulator screenshot capture. These are development builds, not signed store releases.
- Before staged rollout: confirm Worker deployment with a synthetic published document and draft exclusion in the staging newsroom; verify canonical role routes, permissions and site access on physical devices; confirm safeguarding and editorial policies. Review accessibility and performance on representative low-end devices. Do not enable registration, welfare case intake, paid flows or private data replication without separately approved design and testing.
- Physical campus remains a separate conceptual planning project. These screens inform a future community hall, welfare centre and volunteer/administration centre, not construction documentation.
