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
