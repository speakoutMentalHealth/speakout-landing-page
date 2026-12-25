# SpeakOut Community Library — app-first integration

## Scope
Android and iOS share the native React Native Library view. The existing web app retains the catalogue and rich reader, and now links directly to the catalogue from Community. Staging native and web readers share the same canonical Firestore reading-progress documents and the existing personal shelf. There is no new account database.

The staging API `POST /v1/library/native` supports catalogue, shelf, book, section, favorite and save-progress actions. Public catalogue metadata uses the existing publication/readiness policy. Free structured books can be read without signing in. Private member manuscripts require an approved session and a released matching content version on every content request. Paid and incompatible unified-HTML titles remain in the existing web library: no purchase integration or entitlement changes. Native content is plain text; rich media, images and narration use the existing web reader. The web reader's staged compatible-title saves and native saves use a Firestore transaction, merge completion indexes, preserve other stored fields, and compare an edition hash. Progress associated with another known edition is not overwritten. Old records without an edition hash are accepted only when the known section count matches; historical content revisions cannot be reconstructed.

## Safety and release
- The Worker route is disabled outside the named staging Firebase project. Native staging authentication remains opt-in. Web shared writes are limited to the two staging hosting names.
- No private book content, tokens or progress are stored in local caches. The native app clears account data on backgrounding or web handoff; low-data mode avoids cover downloads. Public PWA learning packs retain their existing offline functionality.
- Offline book downloads require documented distribution rights, approved downloadable resources and a separate encrypted offline design. Do not enable them based only on catalogue metadata.
- Catalogue scanning is bounded to 500 book records, personal shelf/history queries to 200, and pages to 24. Truncation is surfaced. Evaluate server-side indexed catalogue pagination against production volumes before enabling production access.
- A native reader pilot requires the staged Worker to be deployed, approved synthetic users, representative free/member/paid fixtures, and actual Android and iOS device checks. Verify progress from web to native and vice versa, revoked membership, background privacy, low-data behavior, accessibility and network interruption. Do not activate production until verified.
- The physical library/reading rooms remain conceptual facilities within the separate future campus masterplan, not an existing physical facility.

## Verification
Run the root phase tests and the native project `npm run check`. Check Android and iOS bundles in both stages and run Worker dry-run validation, browser CI and device pilots. No live book records or credentials are needed for unit tests.
