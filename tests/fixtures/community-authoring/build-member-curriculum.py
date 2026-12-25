"""Generate a separate account-only study shell from the public curriculum UI."""
from pathlib import Path
root=Path(__file__).resolve().parents[3]
source=(root/'community-curriculum.html').read_text()
page=source.replace('Curriculum Studio | SpeakOut Academy','My Study Space | SpeakOut Academy',1)
page=page.replace('src="js/community-curriculum.js?', 'src="js/community-member-curriculum.js?',1)
page=page.replace('<body data-department="academy">','<body data-department="academy" data-practice-mode="member">',1)
page=page.replace('<main id="main">','''<section id="member-gate" class="member-gate" aria-labelledby="member-gate-title">
 <p class="studio-eyebrow">SPEAKOUT ACADEMY</p><h1 id="member-gate-title">Your private study space</h1>
 <p>Continue linked weekly lessons from an approved SpeakOut account. Practice markers sync across devices when you are online. They are not grades, certifications or reviewed coursework; responses and scores are never saved here.</p>
 <p id="member-access-status" role="status" aria-live="polite">Checking account access…</p>
 <div class="assessment-actions"><a id="member-login" href="auth.html?academyReturn=%2Fcommunity-member-curriculum.html#login" class="secondary-button">Sign in</a><button id="member-start" type="button" class="primary-button" hidden>Enable account practice</button><a href="community-curriculum.html" class="secondary-button">Study without an account</a></div>
 <p class="member-note">On shared devices, sign out after study. Public browser practice is not imported into your account.</p>
 </section><main id="main" hidden><div class="member-toolbar"><div><strong>My Study Space</strong><span>Approved account · online study markers only</span></div><a href="community-curriculum.html" class="secondary-button">Public studio</a><button type="button" id="member-signout" class="secondary-button">Sign out</button></div>''',1)
start=page.index('<details class="practice-settings">')
end=page.index('</details>',start)+len('</details>')
page=page[:start]+'''<details class="practice-settings"><summary>Account practice controls</summary><p>Saved weekly markers are private to your approved account. Refresh to see changes from another device. No public browser markers are transferred.</p><div class="assessment-actions"><button id="member-refresh-markers" type="button" class="secondary-button">Refresh account practice</button><button id="member-clear-term" type="button" class="secondary-button">Clear selected term</button></div><div id="member-clear-confirm" hidden><p id="member-clear-confirm-text"></p><div class="assessment-actions"><button id="member-confirm-clear" type="button" class="secondary-button">Clear term on all devices</button><button id="member-cancel-clear" type="button" class="secondary-button">Cancel</button></div></div><p id="practice-storage-status" role="status" aria-live="polite"></p></details>'''+page[end:]
page=page.replace('This public page does not sign you out of other SpeakOut pages; use a guest or private browser for shared screens.','This study space requires an approved account. Sign out after using a shared device.',1)
page=page.replace('SpeakOut Mental Health Outreach · Public learning preview','SpeakOut Mental Health Outreach · Private informal practice',1)
(root/'community-member-curriculum.html').write_text(page)
