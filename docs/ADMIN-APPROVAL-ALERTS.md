# Super-admin approval alerts

## User journey

An approved, real central `super_admin` sees **Approval alerts** just below the Admin Command Center header (`admin-dashboard.html#approval-alerts`). The inbox opens the existing review pages; it never approves, rejects, changes a role, sends a case file, or replaces the existing reviewer controls.

The authenticated Worker returns only queue labels, bounded totals and approved relative review-page links. A zero means that query succeeded without a matching pending record. A dash / unavailable label means a queue could not be read. A `10+` count is only a lower bound. Every queue request selects the Firestore document name, not document contents, and reads at most 11 matching records. The inbox refreshes on demand and every 30 minutes when the dashboard is visible, not in background tabs. A server-side transaction reserves a full scan across all sessions and Worker isolates once per 30-minute window, even if the scan crashes. The Worker retains the authenticated scan through browser navigation so an abandoned tab does not strand the reservation. The shared private document stores only queue counts and timestamps; it never stores source IDs or fingerprints. Refresh returns the latest saved summary with its last-check/next-full-check timestamps during that window, or unavailable counts if a scan is not complete. A manual refresh does not bypass the read budget.

For 20 saturated queues the projected record-read upper estimate is 220 per full scan, or 10,560 per day at continuous 30-minute refresh. If owner-approved email is later enabled, the separate fresh hourly digest scan can add up to 5,280 per day. Additional authentication, preference, index-entry and cache/transaction reads and other platform usage still count toward the project budget; these are not a guarantee of free-tier operation. The disabled email scheduler performs no registry reads, queue scans or provider calls.

The Worker rejects unauthenticated, non-approved, ordinary admin, school-admin, student and delegated school-support requests. A browser cannot write the consent or delivery ledger, including if its account is a super administrator. The Worker revalidates the current role on consent changes and before delivery. Profile roles and existing approval controls remain unchanged.

## Queue coverage

The bounded central queue inventory is kept in `workers/platform-api/src/approval-alerts.js`. It covers:

- account applications awaiting central approval, school applications, contributors;
- payments marked pending, submitted books, pending library and course content;
- external learning evidence, external credentials;
- volunteer intake / assessment / safeguarding review stages, volunteer credential claims and allocation proposals;
- pending student event participation applications and submitted programme weekly reports;
- pending forum topics and replies;
- new or under-review outreach requests and new sponsor enquiries;
- TV curator proposals and Kiddies TV drafts that require human review.

These are review items, not unique people. Some submitters have multiple independent reviews. Rejected, suspended, withdrawn, approved and already-published records do not count as new approvals.

Deliberate exclusions:

- School-specific membership, affiliation, parent links and school verification are assigned to verified school reviewers. A central alert does not reroute their decisions.
- MindCheck clinical eligibility, mental-health referrals, clinical data and supervised/pilot-only services have distinct clinical and operational controls; this feature never queries them.
- The immutable forum reporting and home-learning editorial finding/application records do not possess a centrally resolved status that a simple pending query can safely interpret. Use the existing moderator/editorial oversight and independent sign-off routes; they are not presented as approval-cleared.
- Legacy collections without an active review entry point, gated pilots and inactive commercial services do not become live or actionable through these alerts.

## Email (prepared, not activated by this release)

The existing SpeakOut Resend sender is reused only when **all** of the following are true:

1. The production project is `speaakout-portal`.
2. The dedicated Worker flag `APPROVAL_ALERT_EMAIL_ENABLED` is explicitly enabled in a later approved operational change; this source release keeps it **false** in both environments.
3. The existing account email service is enabled and its existing sender credentials are configured. No new provider, paid feature or key is required by this implementation.
4. The super admin chooses Enable email alerts, using a Firebase-verified sign-in email that exactly matches their current profile. The opt-in is bound to that identity for 90 days; no email address can be typed as an arbitrary recipient. The administrator may opt out at any time.
5. The account remains approved and central, its profile email still matches the verified binding, and consent has not expired. A revoked role, changed address, opt-out or expired preference blocks further sending.

The production-only hourly Worker cron (`0 * * * *`) checks opted-in recipients and the monitored queues **without waiting for a login**. It exits before queue queries when the independent email flag is off, there are no subscriptions, or no eligible recipients remain. Staging is prohibited from sending even if its configuration is accidentally set true. Up to two verified recipient slots are permitted. The first newly observed pending item is eligible on the next hourly check after opt-in, independently of the cached dashboard. A newly observed pending item or a daily outstanding reminder can trigger one regular generic digest per recipient no more often than every six hours. Large queues that exceed the bounded sample get an outstanding reminder daily; this is not a guarantee of an individual instant message per record. Failed/unavailable queries cannot be interpreted as approved. Retries are short-lived, use the same provider idempotency key and are serialized using a transactional claim; unresolved delivery is visible in the inbox. Provider acceptance is not inbox delivery confirmation.

No learner, volunteer, child, payment, mental-health, evidence or request detail is included in the email itself: the email says a review may be needed and provides only the official admin dashboard link. Recipients must sign in to review the current records. The scheduler does not monitor clinical emergencies or automatically approve any item.

## Operational acceptance before real email

- Deploy the tested Worker, private ledger rules and dashboard through the existing release process; verify the real owner's approved super-admin account and actual review links in production.
- Confirm the existing Resend sender/domain and current unused sending allowance. This feature is budget-conscious but cannot promise any provider will remain free; do not enable the independent flag until an authorized owner has approved the recipient/setup and confirmed the existing plan can accommodate the small bounded digest volume.
- Explicitly approve the production-only flag change; keep staging off. Sign in with the intended verified super-admin identity and opt in. The hourly scheduler then operates independently of the browser.
- After that approved activation, verify one actual digest reaches the owner's verified mailbox and that its link leads to the authenticated Admin Command Center; record the result and opt-out test without sharing account credentials or private records.

## Test evidence and safety

- `tests/phase-admin-approval-alerts.test.mjs`: projected queries, access denial, bounded/partial queues, provider gates, verified preference, same-count item replacement, concurrency, idempotency, uncertain delivery, capacity stop, expiry/opt-out and cooldown.
- `tests/admin-approval-alerts-browser.mjs`: actual dashboard entry with isolated mocks for identities and the Worker, 320px/768px/1440px, opt-in/off mocked, failed reads clear the display, delegated/ordinary admin denied.
- `tests/admin-approval-alerts-staging.mjs`: dedicated real staging acceptance with a single disposable synthetic identity, ordinary student and pending central denial, approved central inbox, all projected queues, no-store response and staging email activation blocked. Uses the existing browser staging config and the runner’s Admin SDK default credentials without inspecting or copying keys. The existing approval-state fixture is unchanged; this branch-only gated CI test creates and deletes its own staging fixture.
- `tests/firestore-rules.emulator.test.mjs`: direct Firebase client reads/writes/deletes of both consent and delivery collections must fail even for central administrators.
- Existing daily TV metadata/privacy maintenance remains on the same schedule. The hourly approval check takes a separate branch and cannot trigger TV discovery or unrelated writes.

The email flag and real delivery remain disabled until operational acceptance. A successful synthetic send test or Worker dry-run is not actual email delivery.
