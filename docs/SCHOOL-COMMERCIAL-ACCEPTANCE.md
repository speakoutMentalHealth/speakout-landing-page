# School commercial acceptance

Pricing is institution-specific for both models; no fixed public tariff or automatic price is applied. Establish scope, institution size and services, hosting or handover, implementation, training, support, any applicable tax treatment, validity and renewal terms before sending a written quotation. A named pilot is not a contractual commitment, an endorsement or an authorization to import real student data.

Two approved product models: annual hosted cloud and outright enterprise software licence (optional support quoted separately). No software ownership or intellectual-property transfer is implied until the exact written terms and handover are approved. The system stores quoted NGN kobo amounts supplied by an authorized super administrator; it does not assume a tariff, collect payment, initiate transfers, generate a tax invoice or confirm settlement by itself.

## Controlled workflow
1. Approve an institutional registration and authorized school administrator through the existing onboarding service.
2. Quote exact commercial model, scope, agreement reference, value and offer deadline.
3. School administrator accepts the exact recorded agreement.
4. Administrator submits transaction reference from an independently agreed payment channel.
5. A central reviewer other than the quote issuer or claimant validates reference, amount and independent reconciliation record.
6. A separate super administrator confirms the approved delivery or activation reference.
7. Cloud coverage records annual term; renewal opens 60 days before expiry and does not revoke existing coverage. Enterprise optional support is not purchased by the initial licence quote.

All transitions use the expected revision and transaction, re-read canonical account and school state, store immutable server-side audit events, reserve normalized transaction references across institutions, and reject support delegation. Commercial activation records a contractual state only; no school roles, access permissions, CBT or clinical flags are changed.

## Environments and release gates
Staging supports the controlled workflow with synthetic accounts and nonfinancial references. Production responds unavailable unless SCHOOL_COMMERCIAL_ENABLED=true is explicitly configured after independent contractual, payment reconciliation, privacy and operational acceptance, including real seller/reviewer separation and agreed licensing and support terms. Neither the feature flag nor live payment provider is being activated within this implementation. No real payment should be sent during staging.

## Tests
Run npm test (phase-school-commercial). Existing Firestore emulator tests assert direct client reads and writes are denied, including super admins. The hosted test must exercise only synthetic records and independently verify roles, stale revisions, duplicate evidence, renewal and both models before production enablement.