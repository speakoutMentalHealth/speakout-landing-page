// Run with Node 24 from a disposable checkout combining #571 and #572:
// node tests/library-worker-browser-contract.mjs --server-only
// node tests/library-worker-browser-contract.mjs (requires Playwright Chromium)
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createPreviewLibrary } from "../js/public-library-preview.mjs";
import { libraryPublicReadRoute } from "../workers/platform-api/src/library-public-read-route.js";
import { createLibraryPublicationLifecycle } from "../workers/platform-api/src/library-publication-lifecycle.js";

const id = "Historic_Qa-03", revisionId = "reviewed-1", actorUid = "publisherQA";
const origin = "http://127.0.0.1:8725";
const api = "/v1/public/library/books";
const fixturePrefix = "/__projected-library-fixture__/books";
const text = "A synthetic chapter returned by the actual Worker route.";
const chapter = { id: "intro", title: "Introduction", text };
const db = new Map([
  ["users/" + actorUid, {role:"admin",status:"approved"}],
  ["libraryEditorial/" + id, {bookId:id,currentRevisionId:revisionId}],
  ["libraryEditorial/" + id + "/revisions/" + revisionId, {
    bookId:id,revisionId,status:"approved",authorUid:"authorQA",clinicalReviewRequired:false,
    metadata:{title:"Midnight Lantern",author:"QA Writer",accessType:"free",
      shortDescription:"A synthetic release.",internalNote:"PRIVATE_SENTINEL"},
    freeContent:{bookId:id,revisionId,format:"plain-text-chapters-v1",chapters:[chapter]}
  }],
  ["libraryEditorial/" + id + "/reviews/" + revisionId, {
    bookId:id,revisionId,accessType:"free",rightsReviewed:true,editorialReviewed:true,clinicalReviewRequired:false,
    clinicalReview:"not_required",rightsReviewerUid:"rightsQA",editorialReviewerUid:"editorQA",clinicalReviewerUid:""
  }]
]);
const beginDb = () => new Map([...db].map(([path, item]) => [path, structuredClone(item)]));
const lifecycle = createLibraryPublicationLifecycle({ transact: async operation => {
  const copy = beginDb(), changes = [];
  const result = await operation({
    get: async path => copy.get(path) ?? null,
    set: (path, data) => changes.push([path, structuredClone(data)]),
    delete: path => changes.push([path, null])
  });
  for (const [path, value] of changes) value === null ? db.delete(path) : db.set(path, value);
  return result;
}});
const command = (action, expectedVersion, reason) => lifecycle({actorUid,
  command:{action,bookId:id,revisionId,expectedVersion,reason,operationId:action+"-synthetic"}
});
const project = "speakout-portal-staging"; // An inert string needed by the real route gate; never used for network or credentials.
const dbName = "projects/fixture-only/databases/(default)";
const snapshots = new Map();
const traces = [];
let nextSnapshot = 0;
const deps = {
  databaseName: () => dbName,
  databaseUrl: () => "http://127.0.0.1:1/unused",
  decodeFields: fields => fields,
  firestoreRequest: async (_, address, init) => {
    const payload = JSON.parse(init.body);
    if (address.endsWith(":beginTransaction")) {
      assert.deepEqual(payload, {options:{readOnly:{}}});
      const transaction = String(++nextSnapshot);
      snapshots.set(transaction, beginDb());
      return {transaction};
    }
    assert.ok(address.endsWith(":runQuery"));
    const {from, orderBy, limit, startAt} = payload.structuredQuery;
    assert.deepEqual(from,[{collectionId:"libraryPublicBooks"}]);
    assert.deepEqual(orderBy,[{field:{fieldPath:"__name__"},direction:"ASCENDING"}]);
    assert.ok(limit >= 2 && limit <= 51);
    const cut = startAt?.values[0].referenceValue ?? "";
    const key = name => dbName+"/documents/"+name;
    return [...db.keys()].filter(name=>name.startsWith("libraryPublicBooks/")).sort()
      .filter(name=>key(name)>cut).slice(0,limit)
      .map(name=>({document:{name:key(name),fields:structuredClone(db.get(name))}}));
  },
  getDocument: async (_, path, transaction) => {
    assert.match(path, /^library(?:PublicBooks|PublicationPointers|PublicContent)\//);
    assert.ok(snapshots.has(transaction));
    traces.push([transaction,path]);
    return snapshots.get(transaction).get(path) ?? null;
  },
  rollbackTransaction: async (_, transaction) => assert.ok(snapshots.delete(transaction))
};
async function endpoint(suffix) {
  const out = await libraryPublicReadRoute({request:new Request(origin+api+suffix),
    env:{FIREBASE_PROJECT_ID:project,LIBRARY_PUBLIC_READ_STAGING_ENABLED:"true"},headers:{},firestore:deps});
  for(const header of ["cache-control","cdn-cache-control","cloudflare-cdn-cache-control"]) {
    assert.match(out.headers.get(header), /no-store/);
  }
  return out;
}
const previewAdapter = createPreviewLibrary({
  build:{kind:"synthetic-library-preview",origin}, pageOrigin:origin,
  fetcher: async (target, options) => {
    const url = new URL(target);
    assert.equal(url.origin,origin);
    assert.equal(options.credentials,"omit");
    assert.ok(url.pathname.startsWith(fixturePrefix));
    return endpoint(url.pathname.slice(fixturePrefix.length)+url.search);
  }
});
const verifyWithdrawn = async () => {
  for(const suffix of ["/"+id,"/"+id+"/chapters"]) {
    const response = await endpoint(suffix);
    assert.equal(response.status,404);
    assert.deepEqual(await response.json(),{error:"Not found."});
  }
  assert.deepEqual(await (await endpoint("?limit=24")).json(),{items:[],nextCursor:null});
  assert.deepEqual(await previewAdapter.details(id), {ok:false,reason:"not_found"});
  assert.deepEqual(await previewAdapter.freeChapters(id), {ok:false,reason:"not_found"});
  assert.equal(snapshots.size,0);
};
await command("publish",0,"initial_release");
const listing = await (await endpoint("?limit=24")).json();
assert.deepEqual(listing,{items:[{id,title:"Midnight Lantern",author:"QA Writer",accessType:"free",
  shortDescription:"A synthetic release."}],nextCursor:null});
assert.deepEqual(await (await endpoint("/"+id)).json(),listing.items[0]);
assert.deepEqual(await (await endpoint("/"+id+"/chapters")).json(),{id,chapters:[chapter]});

assert.deepEqual(await previewAdapter.catalogue(),{ok:true,data:listing.items});
assert.deepEqual(await previewAdapter.freeChapters(id),{ok:true,data:{id,chapters:[chapter]}});
if (process.argv.includes("--server-only")) {
  await command("unpublish",1,"rights");
  await verifyWithdrawn();
  console.log("PASS actual Worker route and lifecycle, actual preview transport+adapter, in-memory storage; browser not run");
} else {
  const {chromium} = await import("playwright");
  const browser = await chromium.launch({args:["--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"]});
  try {
    const context = await browser.newContext({serviceWorkers:"block"});
    const actualRequests = [], unexpected = [], faults = [], legacy = [];
    await context.exposeBinding("reportBlockedLibraryCall", (_, label) => legacy.push(label));
    const auth = "export const onAuthStateChanged=(_,fn)=>queueMicrotask(()=>void fn(null)); export const signOut=()=>{};";
    const fs = "export const doc=(_,kind,id)=>({kind,id}), collection=(_,kind)=>({kind}), query=()=>null, where=()=>null, serverTimestamp=()=>0;" +
      "const block=async ref=>{await window.reportBlockedLibraryCall(ref?.kind||'query');throw Error('Firestore disabled');}; export const getDoc=block,getDocs=block,setDoc=block;";
    await context.route("**/*", async route => {
      const url = new URL(route.request().url());
      const path = url.pathname;
      if(url.origin !== origin) {
        if(url.origin==="https://www.gstatic.com" && /^\/firebasejs\/12\.14\.0\/firebase-(auth|firestore)\.js$/.test(path))
          return route.fulfill({contentType:"text/javascript",headers:{"access-control-allow-origin":"*"},body:path.endsWith("-auth.js")?auth:fs});
        if(url.origin==="https://fonts.googleapis.com"&&path==="/css2")
          return route.fulfill({contentType:"text/css",body:""});
        unexpected.push(url.origin+path); return route.abort();
      }
      if(path===fixturePrefix||path.startsWith(fixturePrefix+"/")) {
        assert.equal(route.request().method(),"GET");
        const suffix=path.slice(fixturePrefix.length)+url.search;
        const response=await endpoint(suffix);
        actualRequests.push([suffix,response.status]);
        return route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:await response.text()});
      }
      if(path==="/firebase-config.js"||path==="/js/firebase-config.js")
        return route.fulfill({contentType:"text/javascript",body:"export const db={},auth={},app={options:{projectId:'synthetic'}};"});
      if(path==="/progress-tracker.js")
        return route.fulfill({contentType:"text/javascript",body:"export const trackBookOpen=()=>window.reportBlockedLibraryCall('legacy analytics'),trackBookDownload=trackBookOpen;"});
      try {
        assert.match(path,/^\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-][A-Za-z0-9_.-]*$/);
        let body=await readFile(new URL(".."+path,import.meta.url));
        if(path==="/js/public-library-preview.mjs") {
          const marker="const PREVIEW_BUILD = null;";
          assert.equal(body.toString().split(marker).length,2);
          body=body.toString().replace(marker,"const PREVIEW_BUILD = "+JSON.stringify({kind:"synthetic-library-preview",origin})+";");
        }
        const contentType=path.endsWith(".html")?"text/html":path.endsWith(".css")?"text/css":
          /\.(?:mjs|js)$/.test(path)?"text/javascript":path.endsWith(".png")?"image/png":"application/octet-stream";
        return route.fulfill({contentType,body});
      } catch(error) {
        if(error.code!=="ENOENT") throw error;
        return route.fulfill({status:404});
      }
    });
    const page = await context.newPage();
    page.on("pageerror", error=>faults.push(error.message));
    await page.goto(origin+"/e-library.html");
    await page.locator("#searchInput").fill("Midnight Lantern");
    await page.getByRole("link",{name:"View details for Midnight Lantern"}).click();
    await page.locator("#readOnlineButton").click();
    await page.locator("#stage").getByText(text,{exact:true}).waitFor();
    const freshLink = page.url();
    assert.equal(new URL(freshLink).searchParams.get("id"),id);
    assert.equal(new URL(freshLink).searchParams.get("from"),"public");
    await command("unpublish",1,"rights");
    const freshPage = await context.newPage();
    freshPage.on("pageerror", error=>faults.push(error.message));
    await freshPage.goto(freshLink);
    await freshPage.getByText("This book is not available in the projected catalogue.",{exact:true}).waitFor();
    assert.equal(await freshPage.getByText(text,{exact:true}).count(),0);
    assert.deepEqual(actualRequests.at(-1),["/"+id,404]);
    await verifyWithdrawn();
    assert.deepEqual(unexpected,[]);
    assert.deepEqual(legacy,[]);
    assert.deepEqual(faults,[]);
    console.log("PASS actual #571 Worker route/lifecycle → actual #572 pages, then fresh-link withdrawal");
  } finally { await browser.close(); }
}
