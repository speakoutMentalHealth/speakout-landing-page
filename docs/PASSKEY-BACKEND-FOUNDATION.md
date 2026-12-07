# Passkey backend foundation — not activated

Canonical relying-party origins selected from the existing Firebase and Worker configurations: production https://speakoutmentalhealth.org and staging https://speakout-portal-staging.web.app. Other aliases must navigate to the canonical origin before enrollment; no wildcard RP validation.

This PR introduces inactive Worker primitives for random five-minute single-use challenges, transaction-based consumption, strict origin/purpose/UID binding, recent approved-account enrollment, and server-only Firestore collections. No route invokes these primitives yet; no new production reads or writes occur. The existing Firebase login and password recovery are unchanged.

Before exposing a passkey action:
1. Pin and audit the maintained SimpleWebAuthn server verifier and lockfile; confirm Worker bundling and known-good/invalid authenticator fixtures.
2. Add rate limiting before challenge allocation and assertion attempts, size bounds, bounded record lifetime/cleanup, and non-enumerating responses. Do not log challenges, assertions or tokens. Configure a cleanup mechanism before rollout (numeric expiry alone does not enable Firestore TTL).
3. Verify registration and authentication cryptographically with user verification required and challenge atomically consumed; store public key, unique credential ID, UID, RP ID, counters, transports, backup status. Enforce uniqueness and revocation transactionally; validate user handles.
4. Confirm Firebase Auth account enabled and not revoked, fresh approved profile and immutable UID before token minting. Use existing service credentials only server-side and validate signing permissions in staging. Do not allow a client to choose a UID or pass privilege claims. Credential management and recovery must require recent authenticated access. Initially exclude privileged admin roles pending separate assurance review.
5. Implement opt-in UI after sign-in and passkey sign-in with explicit user gesture; integrate with PR #537 device persistence, avoid changing the shared-device default. Never collect biometric images, fingerprints or device PIN.
6. Run staging real-device acceptance (iOS Safari and Android Chrome), replay/concurrent consumption, wrong origin/RP, wrong UID, user-verification failure, cancellation, recovery and credential revocation. Only enable production after these gates.

References: https://simplewebauthn.dev/docs/packages/server ; https://firebase.google.com/docs/auth/admin/create-custom-tokens ; https://developers.google.com/identity/passkeys/developer-guides/server-authentication
