# Trusted-device sessions and future passkey acceptance

Private device consent is opt-in and applies to email and Google sign-in; shared device sessions remain session-only with a 30-minute inactivity guard. An already-approved user with a valid Firebase session routes to their existing dashboard, not a new application. Pending, rejected and suspended accounts still cannot enter protected dashboards. Explicit logout remains a real Firebase sign-out. Browser storage clearing, private browsing, a different browser/origin and revoked credentials can still require authentication. Do not claim permanent sessions.

## Acceptance
- iOS Safari and Android Chrome: existing approved email and Google accounts, opt in, close all tabs/browser, reopen same HTTPS origin, confirm same UID/dashboard without password; repeat from saved bookmark and both auth gateways.
- Shared device: no opt in; close browser; verify new session requires sign-in; test inactivity and explicit logout; check denied/pending/revoked accounts.
- Network failure during profile check: deny dashboard access while retaining Firebase identity and show retry guidance.
- Browser mocks are not real-device persistence acceptance. Check production and staging independently.

## Separate WebAuthn implementation (not active)
Use the existing identity, not a new account or camera face recognition. Establish the canonical HTTPS relying-party origin and exact staging origin. Enroll only after a recent verified Firebase sign-in and approved profile. Server-generated single-use expiring challenges, exact RP ID/origin validation, user verification required, vetted WebAuthn verification library, credential public key/ID and UID binding, counter/backup handling, abuse rate limits and revocation. Use server-side Firebase custom-token minting only after verified assertion and fresh account approval; sign in with that token for the original UID and apply the user's device persistence choice. Keep password/Google recovery and credential management/revocation. Do not expose passkey buttons before backend staging acceptance. Never collect face photos, fingerprint data, screen-lock PINs or passwords for this feature. Device may use biometrics or PIN according to OS and authenticator. Validate replay, wrong origin, wrong UID, revoked credential, cancelled prompt, disabled account, cross-account enrollment, unsupported browsers and device loss before production activation.

References: https://developer.mozilla.org/en-US/docs/Web/Security/Authentication/Passkeys ; https://firebase.google.com/docs/auth/web/custom-auth
