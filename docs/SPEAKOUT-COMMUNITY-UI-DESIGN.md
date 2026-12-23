# SpeakOut Community — adaptive UI implementation

## Design direction
The app-first Community is the common front door to existing SpeakOut services. Retain the organization's blue-and-gold identity and reuse its published outreach artwork. This is an original glass-inspired and adaptive interface, not an imitation of a proprietary operating system's interface.

| Client | Presentation |
|---|---|
| Android phone | Full-width native bottom navigation, selected icon pill, responsive cards, touch-sized actions |
| iOS phone | Rounded floating, translucent-looking navigation surface, soft shadows, native safe areas; no unverified native blur dependency |
| Tablet | Larger type/spacing, side-by-side hero and multi-column layouts; wide tablets gain a navigation rail |
| Browser/desktop | Responsive sidebar, phone bottom navigation, same department IDs and existing service links, keyboard focus and reduced-motion support |

Shared semantic palette and responsive breakpoints live in `apps/community-mobile/src/design.ts` and `css/pages/community-app.css`. Contract tests keep the core colors and the ten public department IDs/destinations in sync. The existing production homepage gains two links to the new `community.html` gateway rather than replacing protected institutional journeys.

## Implemented screens
- Community home (outreach hero, Academy/Library/Wellbeing/Media shortcuts, Passport and campus vision).
- Explore: accessible search, zone filter, department details, links to existing guarded services; directory/campus vision native mode and conceptual web facility groups.
- Passport: existing read-only synthetic-staging learning record integration on native. On web, link to the existing credential portal; no separate private record store.
- Account: existing in-memory synthetic-staging student sign-in on native; web uses the current protected portal and the existing shared account-control module (login/logout), not a separate account store. Low-data appearance control, no private device persistence. Web low-data control hides imagery; it is not a verified bandwidth or offline guarantee.

No new server routes, role changes, payment functionality, notification permissions, real member data, store IDs, 3D rendering, or construction-ready campus drawings. Artwork is existing institutional imagery, not photographs of a constructed campus. Native photos are prepackaged copies of existing web assets for offline public browsing.

## Acceptance and remaining work
Static tests verify contrast for key text pairs, responsive layout decisions, same department identities and service links. Browser CI tests five viewport sizes, public search, filters, low-data presentation, original links, JavaScript-disabled fallback and captures screenshots. Physical Android/iOS devices, screen-reader navigation, actual authenticated cross-client parity, native 3D, store distribution, and every existing protected department's independent UI remain separate acceptance tasks. No production deployment or package/signing changes.


## Department journey refinement
All ten department journeys now share service-specific action names and two related public departments across native and web. On iOS/Android the detail view has a zoned identity, adaptive landscape/large-screen hero and two-column service/facility layout when space permits; small phones and large text retain a stacked layout. Web uses image-backed cards where approved images exist, a zone-tinted conceptual facility panel, direct existing service links and expanded department details on deep links. Browser navigation and the related actions remain ordinary links without JavaScript; live search excludes related card labels so results remain intuitive. These are directory and navigation changes only: no additional service capabilities, private-data storage, credentials, or physical campus availability are implied.

## Connected departmental application design layer
The next increment opts 41 existing web documents into `css/pages/community-surface-system.css`: eight education campus pages, six library journeys plus reader chrome, TV/Kiddies TV, Kiddies learning, Student Dashboard, five institutional/role dashboards, six learning/passport/account pages, seven public services/resources pages, two admin consoles and two media studios. The new visual layer is deliberately scoped by an explicit `data-community-surface` attribute. It pairs restrained, translucent navigation with opaque readable content surfaces, adaptive rounded panels, solid/reduced-transparency fallbacks and preserved dark learner and cinema palettes. Existing library paper header, reading preferences and media controls remain page-owned. Academy retains solid header chrome so its fixed desktop rail is viewport-aligned; return navigation appears in the mobile grid and desktop rail. Public returning links go to the same Community hub without replacing existing navigation. The original page scripts, forms, data, protected routes and permission checks are unchanged; each opt-in modifies only the body attribute, the stylesheet link, and (where listed) a public return link.

See `tests/community-surface-inventory.mjs` for the exact page inventory. The connected surface browser test opens every document at 390px and a cross-section at 320, 768 and 1440px (all Academy pages also at 1440px, including rail alignment); no external network or application JavaScript executes. Its dashboard/reader screenshots are static layout evidence, **not an authenticated production session**. Authenticated workflows, actual member data, true on-device checks, independent MindCheck repository changes, full native service implementations, and deployment remain separately gated. Android pilot now invokes the SDK's official emulator launcher directly instead of bare `ldd` on its private qemu binary (which omits bundled-library search paths); required system packages and real version/acceleration checks remain mandatory.

## Native departmental workspaces and offline learning

The app now presents distinct native workspaces for each of the ten public departments, with dedicated activity screens and clearly labeled online service cards. Academy supports working guided study, virtual fraction/balance/circuit/logic models, searchable public draft practice packs and community session capacity planning. Library and Children’s Centre reuse the same locally bundled plain-text collection of 46 existing public home-learning pack variants with a guardian-limited 13-pack early-years/lower-primary view; no protected books, licensed downloads or child accounts. Contribution and Recreation expose the illustrative session planner without scheduling or reservation. Existing public service URLs and browser authorization boundaries remain intact. On phones the workspace uses stacked cards with accessible controls; on wider displays the service cards and resource list use adaptive columns. No new native dependencies, persistent learning state, permissions, network API, payment, clinical assessment or production deployment. The independent MindCheck app remains unchanged.

Unit, root cross-client parity, Metro bundle and synthetic device checks are separate gates. The Android offline emulator suite exercises public activity deep links, guided-study feedback, fraction updates, resource filtering, an offline reader and answer-guide disclosure. The iOS simulator workflow captures native activity screens after compilation; screenshots alone do not demonstrate full iOS interaction parity.


### Learn Anywhere cross-platform reading

The existing web app offers the public offline learning collection through its opt-in Service Worker cache. The Android and iOS development clients now bundle the same public, expressly unreviewed source texts across eight home-learning pages, including activities, passages, practice questions and guidance; no connection is required. Home, Academy, Library and the guardian-limited Children's Centre all lead to the collection. Search, stage filters and expandable answer guides are local-only. The reader retains the original safety notices; no book rights, school approval, assessments, member information, certificates or enrolment are inferred. The public-source generator and repository test detect drift from the web sources. New native packs ship with a reviewed app update; the browser cache continues to use its independent offline controls.


### Community Access Mode (public presentation)

Native Community Access Mode closes the current in-memory account session before replacing the full application with a public learning-only guest view; the ordinary Home/Explore/Passport/Account navigation is not rendered. Backgrounding resets the view and incoming links cannot leave it. Users explicitly exit to Home, where account use requires a fresh sign-in. The standalone browser presentation uses the same generated text and review notices, responsive projector-friendly cards, a large reading mode and full-screen when supported. It does not load Firebase or account modules, make API requests, store search history or expose protected routes; the user must still sign out or use a browser guest window, since the presentation page is not a browser-wide kiosk/security boundary.
