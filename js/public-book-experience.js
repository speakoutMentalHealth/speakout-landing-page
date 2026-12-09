const PUBLIC_SITE = "https://speakoutmentalhealth.org";
/** Share the public listing, never a private reader URL, preview state or account identifier. */
export function publicBookUrl(id) {
  if (typeof id !== "string" || !id || id.length > 500 || /[\u0000-\u001f]/u.test(id)) return "";
  const url = new URL("/book-details.html", PUBLIC_SITE);
  url.searchParams.set("id", id);
  url.searchParams.set("from", "public");
  return url.href;
}
export function publicBookShareControls(doc, browser) {
  const panel = doc.getElementById("publicBookShare");
  const button = doc.getElementById("copyBookLink");
  const fallback = doc.getElementById("bookLinkFallback");
  const field = doc.getElementById("publicBookUrl");
  const status = doc.getElementById("bookShareStatus");
  let url = "";
  button.addEventListener("click", async () => {
    const current = url;
    if (!current) return;
    try {
      if (!browser?.clipboard?.writeText) throw Error("Clipboard unavailable");
      await browser.clipboard.writeText(current);
      if (current !== url) return;
      status.textContent = "Book link copied.";
    } catch {
      if (current !== url) return;
      fallback.hidden = false;
      field.focus();
      field.select();
      status.textContent = "Select and copy this book link.";
    }
  });
  return {setBook(id) {
    url = publicBookUrl(id);
    panel.hidden = !url;
    fallback.hidden = true;
    field.value = url;
    status.textContent = "";
  }};
}
export function showBookLoadIssue(node, message, retry) {
  const doc = node.ownerDocument;
  const text = doc.createElement("p");
  text.textContent = message;
  const actions = doc.createElement("div");
  actions.className = "public-book-error-actions";
  if (retry) {
    const button = doc.createElement("button");
    button.type = "button";
    button.className = "btn dark";
    button.textContent = "Try again";
    button.addEventListener("click", () => {
      button.disabled = true;
      node.tabIndex = -1;
      node.focus();
      node.textContent = "Loading book…";
      void retry();
    });
    actions.append(button);
  }
  const back = doc.createElement("a");
  back.className = "btn softBtn";
  back.href = "e-library.html";
  back.textContent = "Browse the public library";
  actions.append(back);
  node.replaceChildren(text, actions);
}
