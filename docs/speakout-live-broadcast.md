# SpeakOut Live — free broadcast operations

Owner: SpeakOut Mental Health Outreach. Host: Jerry Offorka. Use the existing approved admin account and official provider accounts. The public portal is https://speakoutmentalhealth.org/speakout-live.html and the approved-admin Host Studio is https://speakoutmentalhealth.org/admin-live.html. Do not expose the private Meet link, provider stream key, credentials or a registration CSV.

## What is integrated
The public event document now accepts an optional, canonical public X Spaces URL alongside the existing public YouTube URL and approved replay. The Host Studio provides provider shortcuts and a rehearsal checklist. X is hidden for drafts, cancelled or completed events and after the scheduled end. Existing events without an X URL continue to work. No new collection, listener, function, API subscription or Firebase billing change. Rules must be released before the updated site. Do not activate registration or publish a URL until the host has actually created and verified it. Source validation: node --test tests/phase-live.test.mjs. Security regression: use the existing test:rules CI job including tests/live-rules.emulator.test.mjs.

## A. Zero-extra-equipment audio-first workflow (recommended when starting)
X Spaces is the public audio stage. Speakers join the X mobile app. Google Meet is the registered viewing room, with the X browser tab presented with audio. YouTube receives clean OBS video and captured X audio. The phone is the speech microphone; Meet microphones stay muted. The moderator reads selected text questions from Meet or YouTube to the X stage. No two-way bridge is promised. If direct two-way Meet conversation is essential, use B or run Meet separately.

1. Schedule the next confirmed topic in Google Calendar (the Host Studio pre-fills title and WAT date). Add Google Meet and save. Copy the Meet URL into the private field; never post it publicly.
2. On the official X mobile app, compose a Space, name it, schedule for the confirmed date, copy the public link and paste it into the X Spaces field. X permits one scheduled Space at a time and up to 14 days ahead. X is public even during rehearsal; do not test with personal data.
3. Enable live streaming on the official YouTube channel at https://studio.youtube.com/. First activation can take up to 24 hours. Create a scheduled encoder event, copy its public viewing URL and paste it into the YouTube field. Rehearse on a separate unlisted event; do not paste the rehearsal URL into the public event.
4. Install https://obsproject.com/download. Run Tools > Auto-Configuration Wizard for streaming. Set up the starting, host, slides, break, and closing scenes. A clean camera scene can be output to Meet through Start Virtual Camera, avoiding webcam contention. Do not capture the Meet chat, roster, notifications or private participants.
5. Audio: on the phone host X with earbuds. On the laptop open the Space in a separate browser application from Meet (e.g. Edge for the X listening source, Chrome for Meet, if supported), use headphones or mute listening output safely; never play X or YouTube out of an open speaker near the host mic. Meet needs an X listening tab in its own supported browser for Present now > A tab > Also share tab audio. If the separate application is used for OBS audio, make sure only that application's X feed enters OBS. Keep Meet mic and any duplicate X feed in OBS off; the Meet virtual camera provides video, not audio. If one-browser routing is used, verify app capture is only X audio: Meet incoming sound and notification sounds must be excluded.
6. OBS: capture the chosen X listener application (Windows supported OBS application audio capture; macOS 13+ supported macOS Audio Capture). On Linux, choose the correct monitor or application source; other versions need device-specific configuration. Disable global desktop and mic audio when capturing X alone. Confirm meters move for the host and guests only once. Headphones mandatory to prevent echo; separate monitoring of delayed public playback, not fed into the mix.
7. YouTube: in OBS Settings > Stream choose YouTube and connect the official channel. If using a stream key, enter it locally; never share it. Start at 1280×720, 30 fps and choose bitrate using the Auto-Configuration Wizard and YouTube's recommendations; verify sustained upload with adequate headroom for Meet and X. Start the unlisted encoder rehearsal, check audio/video on another device with headphones. If video lags the X audio or any echo persists, stop the affected output and run X-only or Meet-only. Do not launch a broken simulcast.
8. Admit approved Meet participants. Start X on the phone; start OBS streaming and verify YouTube's control room. Start local recording only with prior permission. Have a helper monitor public playback and reading questions. After rehearsal, save real links, tick readiness, open registration, then share the public portal invitation.
9. End the programme by minute 50–55. Stop public outputs and recording, end the Space, then close Meet. Review the recording and remove accidental personal data before approving a public replay. Confirm actual attendance and issue eligible certificates only when completed.

## B. Meet-first interactive approach
This is preferable for interactive video guest discussions. Open the official Meet on the laptop and use OBS with the host mic and approved Meet guest audio captured exactly once; capture a clean approved video layout, not a screen with sensitive information. Stream to YouTube using OBS. For X, a phone must accept a tested audio interface/input carrying the Meet programme (including host mic). A computer-only virtual cable does NOT become an iPhone microphone. If an interface is already available, configure the audio mixer: programme mix to phone input, X return excluded from the outgoing mix; headphone monitoring; X speakers muted unless a separate mix-minus is rehearsed. Test with a guest and a remote listener. Without a compatible device, keep X as a separate opening/closing audio discussion or run X-first. Do not buy hardware without owner approval.

## C. Day-of run sheet (50 minutes; free Meet group cap 60 minutes)
- 30 min before: power/network/backup data; charge phone; disable notifications; check account access; choose a moderator; verify consent and links.
- 15 min before: unlisted/private rehearsal with a helper, record 30 seconds, play back and check one audio path, camera, slides and text questions.
- 5 min before: display Starting Soon scene; admit approved Meet attendees; begin enabled public streams only after verification.
- 0–3 min: host welcome, consent reminder and agenda.
- 3–25 min: main conversation.
- 25–42 min: moderated questions from text or approved stage.
- 42–50 min: takeaways, next session, close; verify all broadcasts stopped.
- Afterwards: check replay, remove sensitive material, update session status after scheduled end; send replay once approved; review reach, attendance, dropouts.

## D. Email and promotion with existing Brevo
The site does not automatically send messages. Use verified sender in your existing SpeakOut Brevo account, with a separate opt-in list (e.g. SpeakOut Live Updates) and double opt-in form. Import only recipients opted into programme updates; existing webinar registrants may need separate marketing consent. Send registration confirmation or requested event logistics as service messages, not unwanted marketing. Use the public event URL, not the private Meet URL. Create three reusable templates: invitation, day-before reminder, approved replay. Schedule the event-specific messages in Brevo within the free quota (300 sends/day account-wide; up to 2,000 unique automation entrants). No API key in browser, and no WhatsApp automation or Firebase upgrade. LinkedIn and WhatsApp can share the public event manually. LinkedIn Live itself has account/encoder eligibility and is not necessary for launch.

## E. Verify before public launch
- Correct official account / actual event date and WAT time; Meet URL private.
- YouTube channel live-enabled, rehearsal unlisted, public event not started accidentally.
- X link genuine; X mobile host and separate listener work.
- Live audio: host AND guest heard once on Meet and YouTube, no echo, private chat off screen. For Meet-first X, also verify actual phone input.
- Test approved and unapproved account access to private Meet link; public X and YouTube buttons correct.
- Confirm status on a second device, test mobile view and document the result.
- If provider fails: public announcement on the working channel and portal; continue only on verified channels. No substitute secret key or emergency paid plan.

## Official documentation
- X: https://help.x.com/en/using-x/spaces and https://help.x.com/en/using-x/spaces-hosting
- Meet free limits: https://support.google.com/meet/answer/7317473
- Meet sharing tab audio: https://support.google.com/meet/answer/9308856
- Meet direct YouTube is restricted to eligible paid/other editions: https://support.google.com/meet/answer/12383549
- YouTube encoder: https://support.google.com/youtube/answer/2907883
- OBS: https://obsproject.com/kb/quick-start-guide and https://obsproject.com/kb/application-audio-capture-guide/ and https://obsproject.com/kb/macos-desktop-audio-capture-guide and https://obsproject.com/kb/virtual-camera-guide
- Brevo Free: https://help.brevo.com/hc/en-us/articles/208580669-FAQs-What-are-the-limits-of-the-Free-plan

No external account or device activation is established by this repository change. All live links, recording permissions and physical routing require an actual rehearsal.
