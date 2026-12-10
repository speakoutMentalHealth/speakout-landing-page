# Native bookstore — release gates

This phase adds an isolated Firestore authorization foundation. It does not activate native sales, move existing books or create payment records.

## Collection boundaries

| Path | Client read | Client write |
| --- | --- | --- |
| bookstoreListings/{bookId} | Published catalogue only; list with status == published | Denied |
| bookstoreContent/{bookId}/chapters/{chapterId} | Single released chapter, active entitlement for authenticated UID | Denied |
| bookstoreEntitlements/{uid}/books/{bookId} | Own records only | Denied |
| bookstoreOrders, bookstorePaymentEvents, bookstoreLedger, bookstorePayouts | Denied | Denied |

All writes to these collections require the trusted backend. Generic admin rules explicitly exclude them. Purchases need not require institutional approval. A catalogue delisting does not revoke paid access; a rights-related takedown can withdraw chapter release, and verified refunds can revoke the entitlement.

The public listing is a metadata projection, not a source of private content. The server must construct it from an explicit allowlist (title, author display name, description, cover, category, price in minor units, currency, published status, chapter titles/identifiers and authorized free preview). Do not copy author banking data, manuscript text, private file URLs or financial records into public documents or hosted repository assets. Never write protected manuscripts to legacy /books. Do not assume existing /books records are private; inventory all existing paid records and migrate any protected content before native checkout. Existing external seller fulfilment remains unchanged.

## Native purchase flow (not implemented by this phase)

1. Authenticated reader selects a published title; server validates its configured NGN price as integer kobo, currency, current sale eligibility, and user identity. A purchase intent snapshots title, buyer UID, author ID and approved commercial terms. Use a unique server-generated reference.
2. Trusted server initializes Paystack checkout using its own configured secret; never trust client price or callback status. Do not put a secret in browser code.
3. Verify payment with Paystack on the server; webhook signature verification must use the raw request bytes. Bind successful status, provider reference, exact amount, currency and order to the original intent. Reject mismatches and unknown references.
4. In one idempotent transaction, record the verified payment, issue the individual book entitlement, and record balanced royalty/fee entries. Duplicate callbacks, replays and simultaneous verification must not issue additional entitlements or earnings. If a provider reports multiple charges, reconcile and refund according to policy rather than silently discard a charge.
5. Reader receives access via their own entitlement. No account-wide premium flag grants native book access. The buyer should see their receipt and purchased books via a minimal authorized server projection.
6. Refunds, disputes, royalties, payout holds and settlement reconciliation require audited server-side state transitions. Author payout must be subject to identity, bank verification, available settled balance and authorized approval. No commission rate is active until commercial terms and tax treatment are agreed.

## Acceptance before enabling live checkout

- Emulator tests pass: anonymous listing, no manuscript access, legitimate purchaser, revoked entitlement, unpublished chapter, different buyer, forged entitlement, admin wildcard bypass, no client financial writes.
- Test-mode checkout: cancelled/failed payment, wrong amount/currency/reference, duplicate callbacks, replay, concurrency, successful payment and recovery after browser closes.
- Paid content is absent from public hosting, legacy public book records and unprotected storage URLs; verify directly while signed out.
- Author publication rights, editorial review, payout terms, refund policy, privacy notice, provider configuration and production monitoring approved.
- End-to-end staging and production smoke checks completed. Keep native checkout unavailable until all gates pass.

The inaugural SpeakOut Original is a separate free-publication workflow; complete the outstanding editorial/clinical sign-off before releasing the final manuscript.

## Staging payment pilot

The next implementation adds POST /v1/bookstore/test/initialize (bookId) and /v1/bookstore/test/verify (reference), using Firebase ID-token authentication, server-side Paystack verification and atomic test entitlement issuance. No institutional approval is necessary for this pilot. Both endpoints are inaccessible unless the Firebase project is speakout-portal-staging, BOOKSTORE_TEST_ENABLED is true and BOOKSTORE_PAYSTACK_SECRET is a test-mode secret. Do not commit or share credentials; configure them through the Worker secret mechanism only. No configuration is enabled by this change.

Use a staging-only published listing with testCheckoutEnabled: true, currency NGN and integer priceMinor in kobo. Only seed test manuscripts and test accounts. Initialize once, follow the returned checkoutUrl using Paystack test payment details, then submit the reference to verify. The callback returns to bookstore-pilot.html with a reference prefilled; the signed-in reader explicitly verifies it. Signed webhooks are not implemented. Repeating initialization returns the existing order rather than generating another charge. Uncertain initialization or terminal failures need administrator-assisted recovery; no automatic new reference is issued. Never delete a lock before verifying the original reference and reconciling any charge. Test records and entitlements must never be migrated to production.

This pilot does not compute royalties, activate payouts or process refunds. The checkout interface is restricted to staging. Live checkout is prohibited by the backend gate. Complete the remaining release gates above before introducing a live implementation.

### Staging reader interface

Open /bookstore-pilot.html on the staging host. Published test listings require a bounded chapter index (chapters: [{id,title}]) and released private chapter documents with string body fields. The purchase snapshots chapter titles/IDs into the buyer's entitlement so delisting does not break access. The recover action accepts a bookId and reads an existing order without initializing another charge. The purchased shelf queries the authenticated user's active test entitlements, and each chapter is fetched from the server with the per-book rules. No offline private content cache or HTML execution. Sign-out clears visible chapter text. Manual verification, recovery, cancellation, account switching, accessibility and mobile browser checks remain required in staging. No real sales.

## Author and financial test workspace

The staging-only /bookstore-author-pilot.html workspace is enabled server-side only with BOOKSTORE_AUTHOR_TEST_ENABLED=true in the staging project. It accepts bounded plain-text test books and a distribution-rights declaration. A distinct approved administrator must inspect the manuscript, independently review rights, confirm editorial review and enter a test-only commission before approval. Approval creates a sanitized public listing, private chapters, and private immutable-at-purchase terms in one transaction. No production author contracts are approved by this test flow.

Verified test purchases of these titles snapshot the commission terms at initialization. On successful verification an immutable-per-reference ledger record is created atomically with the entitlement and payment evidence. Amounts use integer kobo; when Paystack reports a valid integer fee, platform allocation is rounded down and the author allocation receives the remainder of net proceeds. Missing or invalid fees hold the entire gross for review; no estimated fees are treated as actual. These are unsettled test allocations, not tax-adjusted production income, and are not withdrawable. The author sees only their own submissions and ledger projections; admins access bounded reconciliation records through the server. Author listings created before this test flow have no financial allocation unless proper terms are separately approved. No live sales, bank details, settlement import, refund/reversal workflow or payouts are activated.

Acceptance still requires actual staging deployment, test credentials and flags, two distinct test accounts for review, browser tests, real sandbox payment response verification and reconciliation. Production activation requires signed commercial terms, tax/refund policies, settlement and disputes handling, payout approvals, and separately authorized live configuration.


## Test webhook and refund reconciliation

Staging only: enable BOOKSTORE_WEBHOOK_TEST_ENABLED=true alongside the existing test checkout gate. Configure the Paystack test webhook URL at /v1/bookstore/test/paystack-webhook on the staging Worker. Configure a separate test BOOKSTORE_PAYSTACK_WEBHOOK_SECRET with the whsec_ value from Paystack. The modern Paystack-Signature header uses HMAC SHA-512 over timestamp, dot, and exact body bytes with a 300-second tolerance. Legacy X-Paystack-Signature is accepted only when no modern secret is configured and no modern header is supplied. Requests are limited to 256 KiB. The handler accepts charge.success only, checks the test domain and known order, then uses independent transaction verification and existing atomic fulfillment. It acknowledges after successful processing; failures return a non-200 response so Paystack can retry. Actual delivery latency and timeout behavior must be tested; a durable event queue is required if the synchronous pilot cannot meet webhook timing. No refund or dispute webhook processing yet.

The administrator can reconcile a refund already created in the Paystack test dashboard using its numeric refund ID and original purchase reference. Both records are fetched from Paystack and matched on transaction ID, test domain, currency and amount. Only processed refunds alter records. Unique refund IDs prevent repeated allocation changes; cumulative full refunds revoke the matching entitlement. Partial refunds hold the royalty allocation for review. Original amounts are retained for audit and never withdrawable; fees are not assumed to be recovered. No endpoint creates a refund or transfer. Refund or dispute handling before local fulfillment, chargebacks, settlement import, audited payable balances, bank verification and payout authorization remain release blockers. Production stays disabled.

References: https://paystack.com/docs/v2/developer-tools/integration/webhooks and https://paystack.com/docs/api/refund/ and https://paystack.com/docs/payments/refunds/.

## Approved test download editions and reader transitions

Only the staging reader offers a test text-edition download. A trusted editorial administrator must verify distribution rights and provision a synthetic test document at `bookstoreContent/{bookId}/downloads/text` with `status: "released"`, `mode: "test"`, `downloadAllowed: true`, and a nonempty plain-text `body` of at most 240,000 characters. Never copy a protected edition into the public collection, repository, or a public storage URL. No client can create, change or list these documents. Direct reads require an active test entitlement for that title. Set downloadAllowed false or withdraw release to stop future downloads; already saved copies cannot be recalled. No automatic author-file migration, PDF/EPUB hosting, or production download sales are enabled. The button checks authorization from the server on demand; missing or denied editions show an unavailable message. Validate successful purchase, anonymous denial, other-account denial, revocation, withdrawn permissions, offline failure, account switching, and actual file download on mobile and desktop before release. Public and staging readers have lightweight section-turn transitions with reduced-motion support; this is not a full physical page-curl simulation.

### Author-controlled downloadable test editions

New test submissions default to online reading only. The author may opt in to downloadable text copies. A different approved administrator must confirm editorial review, distribution rights, test commercial terms and independent download rights review before a downloadable text edition is released. The existing authenticated test-only author API creates the private edition atomically with publication; no manuscript is added to the public listing. An approved administrator other than the author may withdraw download permission by book ID and recorded reason. Withdrawal removes the private downloadable body, updates metadata and prevents subsequent authorized reads, but does not recall already saved copies or revoke online reading access. Previously approved titles without this workflow are not automatically migrated. Test-only controls remain disabled in production. PDF/EPUB hosting and production checkout require further work.

### Private PDF and EPUB test files

Once an author opts in and an independent administrator approves download rights, a different authorized reviewer may upload a separately reviewed synthetic PDF or EPUB test file up to 10 MB via the staging author workspace. The worker uses the existing private EVIDENCE_BUCKET binding with a distinct bookstore prefix; do not enable a public bucket endpoint. The worker checks file signatures and requires a manual safety and rights confirmation; signature checking is not a malware scan or full format validation. Reader downloads require a current matching active test entitlement and the current download permission. Metadata and immutable file keys are server-only; no public file URL is returned. Withdrawal blocks all subsequent text/PDF/EPUB downloads without altering online reading access. Already saved copies cannot be recalled. Upload replacement creates a new immutable object; orphan/obsolete object reconciliation and lifecycle cleanup remain required before production. Deploy the staging worker and verify the private binding, real PDF/EPUB compatibility, reviewer role, revoked access, account switching, and failed upload behavior before release. Use only synthetic test files; live checkout and real author payouts remain disabled.
