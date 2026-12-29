# SpeakOut Community — native device pilot acceptance

This increment generates native test artifacts from the existing app-first branch. The Android standalone APK uses the template's **debug test certificate** and development package `org.speakoutmentalhealth.community.dev`. It is not a Play Store AAB or a production-signing decision. The iOS simulator app has the same development bundle identifier and is **not** a signed device IPA or TestFlight build. No production deployment, real member credentials, payment, account creation, production data, or store submissions are involved.

## Reproducible builds

See GitHub Actions **SpeakOut Community device pilot**. The workflow:
1. Installs locked dependencies and compiles the generated Android project using the React Native SDK's declared platform/build tools/NDK.
2. Assembles a standalone release-variant APK with a disposable debug certificate and the bundled JS (no Metro connection). The APK supports ARM64 Android devices and x86_64 emulators; 32-bit devices are outside this pilot.
3. Verifies the APK certificate, application ID, native architectures, embedded JS, permissions, backup setting, resolved target SDK (at least API 36), unexpected advertising identifier permissions, 16 KiB ELF load-segment and APK ZIP alignment, and SHA-256. The app explicitly blocks unnecessary storage, overlay, vibration, camera, microphone, location and contacts permissions.
4. Boots an isolated Android emulator, disables Wi-Fi and cellular data, validates the guest home, the public Academy deep link, and the staging-only Account warning. Only guest public screenshots and logs are produced.
5. Builds an unsigned iOS Simulator application with Xcode on macOS and launches it on an available iPhone simulator, capturing guest home and public Academy deep-link screenshots for visual review. These screenshots are not automated screen-content assertions. It does not create a physical-device artifact.

Both builds opt in to the **synthetic staging student account** path because subsequent acceptance requires it. Guest navigation is still the default. Do not provide real member or production credentials. Test artifacts are temporary GitHub Actions artifacts with a 14-day retention period. Verify the Android SHA-256 and signer before installing. Remove the development APK from shared devices afterwards.

## Required device acceptance (do not mark pending cases passed)

| Scope | Evidence | State before the first CI run |
|---|---|---|
| Android native assembly, signature and manifest | APK, SHA-256, signature, permission manifest | Pending workflow |
| Android offline guest, Academy deep link, account warning | Automated emulator screenshot and UI XML | Pending workflow |
| iOS native simulator compilation and guest launch | Simulator .app archive, identity, checksum, home and Academy screenshots | Pending workflow |
| Android physical phone/tablet | Install development APK and review touch/navigation/accessibility | Not performed |
| iOS physical device / TestFlight | Owner-approved Apple developer provisioning, signed test build | Not performed |
| Native approved synthetic staging student | Same UID's approved profile, Worker learning records, matching staging web display | Not performed; authorized synthetic test account needed |
| Negative approved/pending/rejected/unsupported roles, revocation | Authorized synthetic profiles only; no real member data | Not performed on live staging |
| Session transitions | Sign out, background, concurrent refresh, use different synthetic account, offline/timeout | Not performed on physical device |
| Accessibility and security | TalkBack, VoiceOver, large type, orientation, OS app-switcher, screenshots and permission rejection | Not performed |
| Production release | Permanent identifiers, organizational signing, privacy, deletion, store requirements, security and safeguarding acceptance | Not approved |

Automated contract tests use only synthetic fixtures and never call a production service. Existing Firebase Rules and Worker remain authoritative. The Android and iOS device builds are still experimental; a successful native compile or emulator launch cannot prove live cross-client data parity. Native authenticated Academy activities, offline licensed reading, media, 3D, push, contributions, payment, and registered-event journeys are subsequent reviewed increments.

## Owner/tester handoff
- Download the Android development APK from the verified GitHub Actions run, extract the artifact ZIP, check the checksum and install on an authorized Android phone. This test cert is not suitable for publishing.
- The iOS simulator archive runs only in a compatible Mac/Xcode Simulator environment. A physical iPhone requires approved Apple signing/provisioning or TestFlight.
- Use guest mode first. Later, supply access to a preapproved **synthetic staging student account** through the organization's established secure testing process; enter credentials directly into the staging test device, never in GitHub issues, chat, scripts or logs.

## Android production compatibility gate

The development APK verifier inspects every packaged 64-bit shared library.
A dependency ships its own native ELF alignment, so a successful Gradle build
or newer SDK does not establish compatibility. It checks every load segment
and runs Android SDK `zipalign -c -P 16 -v 4`, preserving both reports as
artifacts. It also records the effective target SDK and rejects unexpected
advertising identifier permissions. The deterministic fixture tests run in
both native contract and Android device-pilot CI.

Reference: [Android 16 KiB guidance](https://developer.android.com/guide/practices/page-sizes)
and [Google Play target API policy](https://support.google.com/googleplay/android-developer/answer/11926878).
These pilot checks do not constitute production release approval. A future
signed AAB needs its own bundle configuration, generated APK and signature
checks, and a real or emulated 16 KiB device runtime acceptance. No release key,
production sign-in, store submission or production data is enabled by this gate.
