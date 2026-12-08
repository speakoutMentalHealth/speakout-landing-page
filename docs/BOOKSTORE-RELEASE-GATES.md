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

Use a staging-only published listing with testCheckoutEnabled: true, currency NGN and integer priceMinor in kobo. Only seed test manuscripts and test accounts. Initialize once, follow the returned checkoutUrl using Paystack test payment details, then submit the reference to verify. The callback returns to the existing staging library; a dedicated callback UI and webhook recovery are not implemented. Repeating initialization returns the existing order rather than generating another charge. Uncertain initialization or terminal failures need administrator-assisted recovery; no automatic new reference is issued. Never delete a lock before verifying the original reference and reconciling any charge. Test records and entitlements must never be migrated to production.

This pilot does not compute royalties, activate payouts, process refunds or introduce a public checkout button. Live checkout is prohibited by the backend gate. Complete the remaining release gates above before introducing a live implementation.
