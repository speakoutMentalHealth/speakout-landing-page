"""Local Playwright smoke test; no external traffic or Firestore.

Run from the checkout: python tests/preview-projected-library-browser.py
Requires Python Playwright and Chromium; CHROMIUM_PATH can override the executable.
"""
import json
import mimetypes
import os
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
ORIGIN = "http://127.0.0.1:8725"
PROJECTED = "/__projected-library-fixture__/books"
BOOK = {"id": "Historic_Qa-03", "title": "Midnight Lantern", "author": "QA Writer",
        "accessType": "free", "category": "mental-health"}
SOURCE = {**BOOK, "id": "Source_1", "title": "Outside reference", "sourceUrl": "https://reading.example.test/books/ref"}
PAID = {**BOOK, "id": "Paid_1", "title": "Paid reference", "accessType": "paid", "price": 1200,
        "currency": "NGN", "purchaseUrl": "https://seller.example.test/books/ref"}
CHAPTERS = {"id": BOOK["id"], "chapters": [
    {"id": "ch-01", "title": "A start", "text": "Public chapter. <b>Literal</b>."},
    {"id": "ch-02", "title": "A finish", "text": "Last paragraph."}]}
FIRESTORE = """export const doc=(_,kind,id)=>({kind,id}), collection=(_,kind)=>({kind}),
query=()=>null, where=()=>null, serverTimestamp=()=>0;
function unexpected(ref){window.forbiddenReads.push(ref?.kind||"query");throw Error("Fixture blocked Firestore");}
export const getDoc=unexpected,getDocs=unexpected,setDoc=unexpected;"""
AUTH = """export const onAuthStateChanged=(_,fn)=>queueMicrotask(()=>void fn(null));
export const signOut=()=>{window.forbiddenReads.push("signOut");throw Error("Unexpected fixture sign-out");};"""

def smoke(browser, viewport):
    page = browser.new_page(viewport=viewport, is_mobile=viewport["width"] < 500, has_touch=viewport["width"] < 500, service_workers="block")
    page.add_init_script("window.forbiddenReads=[];")
    faults, traffic, unexpected, unavailable = [], [], [], set()
    fixture_options = {"enabled": True, "oversize": False, "missing_chapters": False}
    page.on("pageerror", lambda e: faults.append(str(e)))

    def serve(route):
        u = urlsplit(route.request.url)
        url_origin = u.scheme + "://" + u.netloc
        path = u.path
        if url_origin != ORIGIN:
            if url_origin == "https://www.gstatic.com" and path == "/firebasejs/12.14.0/firebase-firestore.js":
                return route.fulfill(headers={"access-control-allow-origin": "*"}, content_type="text/javascript", body=FIRESTORE)
            if url_origin == "https://www.gstatic.com" and path == "/firebasejs/12.14.0/firebase-auth.js":
                return route.fulfill(headers={"access-control-allow-origin": "*"}, content_type="text/javascript", body=AUTH)
            if (u.scheme, u.netloc, u.path) == ("https", "fonts.googleapis.com", "/css2"):
                return route.fulfill(content_type="text/css", body="", headers={"access-control-allow-origin": "*"})
            unexpected.append(u.scheme + "://" + u.netloc + u.path)
            return route.abort()
        if path.startswith(PROJECTED):
            traffic.append(path)
            tail = path[len(PROJECTED):]
            if not tail:
                trailing = "FixtureNext" if fixture_options["oversize"] else None
                prefix = [{**BOOK, "id": "Other_" + str(i), "title": "Other title " + str(i)} for i in range(19)]
                return route.fulfill(json={"items": prefix + [BOOK, SOURCE, PAID], "nextCursor": trailing})
            ident = tail.split("/")[1]
            if ident in unavailable:
                return route.fulfill(status=404)
            if tail.endswith("/chapters"):
                return route.fulfill(json=CHAPTERS) if ident == BOOK["id"] and not fixture_options["missing_chapters"] else route.fulfill(status=404)
            for value in [BOOK, SOURCE, PAID]:
                if value["id"] == ident:
                    return route.fulfill(json=value)
            return route.fulfill(status=404)
        if path in ("/firebase-config.js", "/js/firebase-config.js"):
            return route.fulfill(content_type="text/javascript", body="export const db={},auth={},app={options:{projectId:'synthetic'}};")
        if path == "/progress-tracker.js":
            return route.fulfill(content_type="text/javascript", body="export const trackBookOpen=()=>window.forbiddenReads.push('trackOpen'),trackBookDownload=trackBookOpen;")
        file = ROOT / path.lstrip("/")
        if not file.is_file():
            return route.fulfill(status=404)
        if path == "/js/public-library-preview.mjs" and fixture_options["enabled"]:
            src = file.read_text()
            marker = "const PREVIEW_BUILD = null;"
            assert src.count(marker) == 1
            active = "const PREVIEW_BUILD = " + json.dumps({"kind": "synthetic-library-preview", "origin": ORIGIN}) + ";"
            return route.fulfill(content_type="text/javascript", body=src.replace(marker, active))
        content_type = "text/javascript" if path.endswith((".mjs", ".js")) else (mimetypes.guess_type(path)[0] or "text/plain")
        return route.fulfill(content_type=content_type, body=file.read_bytes())

    page.route("**/*", serve)

    def visit(path):
        if page.url != "about:blank":
            assert page.evaluate("window.forbiddenReads") == []
        page.goto(ORIGIN + "/" + path, wait_until="domcontentloaded")
    def wait_text(value):
        page.get_by_text(value, exact=False).first.wait_for(state="visible", timeout=8000)

    visit("e-library.html")
    search = page.locator("#searchInput")
    search.fill("Midnight Lantern")
    page.get_by_role("link", name="View details for Midnight Lantern").click()
    page.get_by_role("heading", name="Midnight Lantern").first.wait_for(timeout=8000)
    page.locator("#readOnlineButton").click()
    wait_text("Public chapter. <b>Literal</b>.")
    page.locator("#nextBtn").click()
    wait_text("Last paragraph.")
    assert "from=public" in page.url
    page.locator("#backLibraryLink").click()
    page.wait_for_url("**/e-library.html")
    visit("book-details.html?id=Source_1&from=public")
    assert page.get_by_role("link", name="Read on Source Site").first.get_attribute("href") == SOURCE["sourceUrl"]
    visit("book-reader.html?id=Source_1&from=public")
    wait_text("This title is available on its source site.")
    visit("book-reader.html?id=Paid_1&from=public")
    wait_text("This listing has no public reader.")
    assert not any("Source_1/chapters" in p or "Paid_1/chapters" in p for p in traffic)
    fixture_options["missing_chapters"] = True
    visit("book-reader.html?id=" + BOOK["id"] + "&from=public")
    wait_text("Public chapters are unavailable for this book.")
    unavailable.add(BOOK["id"])
    visit("book-reader.html?id=" + BOOK["id"] + "&from=public")
    wait_text("This book is not available in the projected catalogue.")
    visit("book-details.html?id=Missing_1&from=public")
    wait_text("This book is not available in the projected catalogue.")
    fixture_options["oversize"] = True
    visit("e-library.html")
    wait_text("Catalogue unavailable.")
    assert not page.locator("#bookGrid").inner_text()
    assert page.evaluate("window.forbiddenReads") == []
    assert not faults, faults
    fixture_options["enabled"] = False
    old_count = len(traffic)
    visit("e-library.html?preview=1&projection=1")
    wait_text("Catalogue unavailable.")
    assert len(traffic) == old_count
    assert page.evaluate("window.forbiddenReads") == ["books"]
    assert not unexpected, f"Unexpected network blocked: {unexpected}"
    page.close()

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH"),
        args=["--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"])
    for viewport in [{"width": 1280, "height": 900}, {"width": 390, "height": 844}]:
        smoke(browser, viewport)
        print("PASS", viewport)
    browser.close()
