# SpeakOut library — audiobook, personal library and editorial release checklist

## Narration
- Candidate: Kokoro-82M, Apache-2.0 model, https://huggingface.co/hexgrad/Kokoro-82M and https://huggingface.co/hexgrad/Kokoro-82M/blob/main/VOICES.md. British and American English voice IDs are documented upstream. African English is NOT confirmed in the model voice list; do not advertise it.
- Generate only rights-cleared free manuscripts, locally, with `docs/tools/generate-library-audio.py`. Install compatible Python, kokoro>=0.9.2, soundfile, numpy, espeak-ng and FFmpeg in a separate environment; verify the exact package/model and voice hashes before production generation. Cache the licensed model and necessary language files first. Use local offline model execution, not a hosted API. The script defaults to offline Hugging Face access; test in a network-isolated environment.
- Input: local JSON containing bookId, title, accessType="free", rightsConfirmed=true, sections [{id,title,paragraphs:[...]}]. IDs/titles must match the actual reader sections. Generate into an empty directory outside the hosting repository. Example: python docs/tools/generate-library-audio.py reviewed-free-book.json --voice bf_emma --out /tmp/speakout-audio-draft
- Outputs are draft MP3s and timed paragraph cues. Do not upload drafts. Listen to every recording, check missing/repeated text, pronunciation, cultural accuracy, author/voice rights, child suitability, duration, and cue alignment. Check source and audio hashes. Only after approval copy the reviewed assets to the exact assets/audiobooks path and explicitly publish entries in data/library-audiobooks.json with reviewer/date; check deploy and range playback. No paid book audio can use this public pipeline. Do not copy a protected manuscript, preview beyond permitted scope, or private audio into static hosting.
- Asset caching means repeated listening plays existing files, not repeated synthesis. Verify hosting/storage/transfer limits before uploading. No additional subscription or generation expense has been authorized. No audio assets have been generated or approved by this change.
- Native HTML audio controls support playback and seeking; continuous playback is subject to browser restrictions. Cues highlight exactly matching paragraphs; no claim of word-level alignment or background playback across all phones.

## Personal library
- Approved account only. Explicit save/remove and listening bookmark operations; no background reading-history polling. Bounded 200-row queries. No account data is merged silently into the guest session. Existing signed-in readingProgress supports history; personal preferences do not grant entitlement.
- Public catalogue favorites, account favorites, saved listening positions and related-topic suggestions from explicitly saved books. Existing purchased shelf remains under its own verified entitlement.
- Test owner/guest/other-account/admin isolation, switching accounts, failures, offline connection, no unapproved reads, no unauthorized manuscript, delete entry, return from login, book removed from catalogue, and 200-entry cap. Test reader on 320/390/768/1280 widths and actual Safari/Android, audio seeking and interrupting browser speech. Test continuous chapter playback and resume after tab close; verify server rules in staging before release.

## Academic content
Source inventory: firestore-seed/drafts/library-coverage-review-2026-12-10.json (16 developmental academic resources, 29 starter records, eight inline text records, not live inventory). Two initial Primary 1 workbook adaptations are kept in firestore-seed/drafts, with six lessons each and publicationAllowed=false. These are supplementary drafts, not full textbooks.
- Nursery: early literacy, numeracy and age-appropriate stories.
- Primary 1–6: distinct class-level subject inventory. Start by reconciling existing English and mathematics lessons; expand missing material, then science and remaining required subjects.
- Junior Secondary 1–3 and Senior Secondary 1–3: separate subjects, year-specific assessment and revision, locally verified curricula and teacher approval.
- Tertiary: institutional programme-specific reading lists, professional development and legitimate licensed/open access materials; no uniform national tertiary curriculum assumption.
- Curriculum references for future mapping: Nigeria NERDC https://nerdc.gov.ng/content_manager/new_curriculum_home.html and England national curriculum https://www.gov.uk/government/collections/national-curriculum. These are reference sources, not a claim of equivalence or verified alignment. Review class-specific outcomes against official programmes before approval. Check all rights, clinical advice and safeguarding independently.
- No bulk publishing or artificial inflation of title counts. Existing source assets and live records are not overwritten.

## Production acceptance
1. Full CI, Firestore emulator and staging rules deploy must pass. New private personal collection must not be exposed via admin wildcard.
2. Physical-device testing and real media review must pass before premium narration is advertised.
3. Native payments remain staging only. Execute the existing checklist in BOOKSTORE-RELEASE-GATES.md, including actual sandbox checkout, revocation, reconciliation, file permissions, download bytes and commercial approval. No live charge, settlement or payouts.
4. Validate live catalogue, published rights and content state separately. No formal accreditation or complete nursery-to-tertiary library claimed.
