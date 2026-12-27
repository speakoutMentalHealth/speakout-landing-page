// The existing lesson-rendering suites deliberately block external network.
// Only their public navigation is supplied a synthetic approved-session signal.
export async function approvedEntryFixture(page){
  await page.route("**/js/community-entry-session.js",route=>route.fulfill({
    contentType:"text/javascript",
    body:"export function observeApprovedSession(render){render(true);return ()=>{};}"
  }));
}