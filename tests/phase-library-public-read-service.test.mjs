import assert from "node:assert/strict";
import test from "node:test";
import { createPublicLibraryReadService } from "../workers/platform-api/src/library-public-read-service.js";

const approvedSource = "https://library.example.com/public/free-book";
const listing = (id, patch = {}) => ({ id, title: "Free Book " + id, author: "Example Author", accessType: "free", ...patch });
const pointer = (id, patch = {}) => ({ bookId: id, revisionId: "rev_1", version: 1,
  status: "published", accessType: "free", ...patch });
const content = (id, patch = {}) => ({ id, chapters: [{id: "chapter-1", title: "First chapter",
  text: "An approved free chapter with plain-text instructions."}], ...patch });
const listingsPath = id => "libraryPublicBooks/" + id;
const pointerPath = id => "libraryPublicationPointers/" + id;
const contentPath = id => "libraryPublicContent/" + id;

function harness(ids = ["aa", "bb", "cc"]) {
  const requests = [], reads = [], snapshots = [];
  let data = new Map(ids.flatMap(id => [
    [listingsPath(id), listing(id)], [pointerPath(id), pointer(id)], [contentPath(id), content(id)]
  ]));
  let queryOverride = null, beforeGet = null;
  const service = createPublicLibraryReadService({
    approvedFreeSourceUrls: [approvedSource],
    queryPublicListings: async params => {
      requests.push(params);
      if (queryOverride) return await queryOverride(params);
      return [...data].filter(([path]) => path.startsWith("libraryPublicBooks/"))
        .map(([path, value]) => ({ id: path.split("/").at(-1), data: structuredClone(value) }))
        .sort((left, right) => left.id < right.id ? -1 : Number(left.id > right.id))
        .filter(row => params.startAfter === null || row.id > params.startAfter).slice(0, params.limit);
    },
    withReadSnapshot: async read => {
      const copy = new Map([...data].map(([key, value]) => [key, structuredClone(value)]));
      const number = snapshots.push(copy);
      return await read({ get: async path => {
        reads.push([number, path]);
        if (beforeGet) await beforeGet(path, number);
        return copy.get(path) ?? null;
      } });
    }
  });
  return { service, requests, reads, snapshots,
    setQueryOverride: fn => { queryOverride = fn; }, setBeforeGet: fn => { beforeGet = fn; },
    commit: changes => { data = new Map([...data]); for (const [path, value] of changes)
      value === null ? data.delete(path) : data.set(path, value); } };
}

test("requires explicit bounded-query and fresh-snapshot dependencies", () => {
  assert.throws(() => createPublicLibraryReadService({}), TypeError);
  assert.throws(() => createPublicLibraryReadService({queryPublicListings(){}}), TypeError);
  assert.throws(() => createPublicLibraryReadService({queryPublicListings(){}, withReadSnapshot(){},
    approvedFreeSourceUrls:["https://bad.example.org/file?v=1"]}), TypeError);
});

test("uses canonical cursor, exact seek and a bounded one-row lookahead with no point/list fallbacks", async () => {
  const h = harness(["_excluded".slice(1), "a-Z", "A-1", "a_1", "z9"]);
  const one = await h.service.list({limit: 2});
  assert.deepEqual(one.items.map(x=>x.id), ["A-1", "a-Z"]);
  assert.match(one.nextCursor, /^p1[0-9a-f]+$/);
  assert.notEqual(one.nextCursor, "a-Z");
  assert.deepEqual(h.requests, [{collection:"libraryPublicBooks",orderBy:"__name__",startAfter:null,limit:3}]);
  h.commit([[listingsPath("a-Z"), null]]);
  const two = await h.service.list({limit:2,cursor:one.nextCursor});
  assert.deepEqual(two.items.map(x=>x.id), ["a_1", "excluded"]);
  assert.equal(h.requests[1].startAfter, "a-Z");
  const three = await h.service.list({limit:2,cursor:two.nextCursor});
  assert.deepEqual(three.items.map(x=>x.id), ["z9"]);
  assert.equal(three.nextCursor, null);
  assert.deepEqual(h.reads, []);
  assert.equal(h.requests.length, 3);
});

test("defaults to 24, enforces 1–50, rejects noncanonical cursors and unsupported search without querying", async () => {
  const {service,requests} = harness();
  await service.list();
  assert.equal(requests[0].limit, 25);
  await service.list({limit:50});
  assert.equal(requests[1].limit, 51);
  for (const options of [null, [], {limit:0}, {limit:51}, {limit:1.5}, {limit:"24"}, {cursor:"bb"},
    {cursor:"p16A"},{cursor:"p161\n"},{cursor:"p1ff"},{cursor:"p12f"},{cursor:"p1616"}, {q:"Global search"}]) {
    await assert.rejects(service.list(options), {status:400, code:"INVALID_LIBRARY_PAGE"});
  }
  assert.equal(requests.length, 2);
});

test("rejects a broken query adapter rather than returning unordered, mismatched or oversized pages", async () => {
  const h = harness();
  const a = {id:"aa",data:listing("aa")}, b = {id:"bb",data:listing("bb")};
  for (const rows of [[b,a], [a,a], [a,b,{id:"cc",data:listing("cc")}], [{id:"aa",data:listing("different")}],
    [{id:"aa",data:listing("aa",{draft:"no leak"})}]]) {
    h.setQueryOverride(() => rows);
    await assert.rejects(h.service.list({limit:1}), {status:503, code:"PUBLIC_LIBRARY_UNAVAILABLE"});
  }
  h.setQueryOverride(()=>{throw new Error("private dependency failure detail");});
  await assert.rejects(h.service.list(), {message:"Public library is temporarily unavailable.",status:503});
  assert.deepEqual(h.reads, []);
});

test("details validates document IDs and current pointer/listing access without reading any manuscript", async () => {
  const h = harness();
  const details = await h.service.details("aa");
  assert.deepEqual(details, listing("aa"));
  assert.deepEqual(h.reads, [[1,pointerPath("aa")],[1,listingsPath("aa")]]);
  for (const id of [null, 1, "aa\n", "../users", "aa/../bb", "é", "A".repeat(129)]) {
    await assert.rejects(h.service.details(id), {status:400, code:"INVALID_LIBRARY_ID"});
    await assert.rejects(h.service.freeChapters(id), {status:400, code:"INVALID_LIBRARY_ID"});
  }
  h.commit([[pointerPath("aa"), pointer("aa",{accessType:"paid"})]]);
  assert.equal(await h.service.details("aa"), null);
  h.commit([[pointerPath("aa"),pointer("aa",{status:"unpublished"})]]);
  assert.equal(await h.service.details("aa"), null);
  assert.equal(h.reads.some(([,path])=>path.startsWith("libraryPublicContent/")),false);
});

test("paid metadata lacks source/private fields and paid chapters are refused before reading their artifacts", async () => {
  const h = harness();
  const paid = listing("aa",{accessType:"paid",price:1500,currency:"NGN",purchaseUrl:"https://seller.example.com/paid/book"});
  h.commit([[pointerPath("aa"),pointer("aa",{accessType:"paid"})],[listingsPath("aa"),paid]]);
  assert.deepEqual(await h.service.details("aa"),paid);
  assert.deepEqual((await h.service.list()).items[0],paid);
  assert.equal(await h.service.freeChapters("aa"),null);
  assert.equal(h.reads.some(([,path])=>path===contentPath("aa")),false);
  h.commit([[listingsPath("aa"),{...paid,sourceUrl:approvedSource}]]);
  assert.equal(await h.service.details("aa"),null);
});

test("free sources require exact server approval and never fall back to private or legacy attributes", async () => {
  const h = harness();
  h.commit([[listingsPath("aa"),listing("aa",{sourceUrl:approvedSource})]]);
  assert.equal((await h.service.list()).items[0].sourceUrl,approvedSource);
  assert.equal((await h.service.details("aa")).sourceUrl,approvedSource);
  h.commit([[listingsPath("aa"),listing("aa",{sourceUrl:"https://elsewhere.example.com/definitely-not-approved"})]]);
  assert.equal(Object.hasOwn(await h.service.details("aa"),"sourceUrl"),false);
  h.commit([
    [pointerPath("zz"), pointer("zz")],
    ["books/zz", {...listing("zz"), content:"Legacy body"}],
    ["libraryEditorial/zz", listing("zz")]
  ]);
  assert.equal(await h.service.details("zz"), null);
  assert.equal(await h.service.freeChapters("zz"), null);
  assert.equal(h.reads.every(([,path])=>/^library(PublicBooks|PublicContent|PublicationPointers)\//.test(path)),true);
});

test("free chapters require same-snapshot pointer and listing, and reject unbounded or malformed artifacts", async () => {
  const h = harness();
  assert.deepEqual(await h.service.freeChapters("aa"),content("aa"));
  assert.deepEqual(h.reads, [[1,pointerPath("aa")],[1,listingsPath("aa")],[1,contentPath("aa")]]);
  for (const artifact of [content("different"), {...content("aa"),internalNotes:"private"},
    content("aa",{chapters:[{id:"ch",title:"T",text:"Content",draft:true}]}),
    content("aa",{chapters:Array.from({length:4},(_,i)=>({id:"ch"+i,title:"Chapter",text:"漢".repeat(90000)}))}),
    content("aa",{chapters:Array.from({length:3},()=>({id:"duplicate",title:"Chapter",text:"text"}))})]) {
    h.commit([[contentPath("aa"),artifact]]);
    assert.equal(await h.service.freeChapters("aa"),null);
  }
  h.commit([[listingsPath("aa"), listing("aa",{accessType:"paid"})]]);
  const readsBefore = h.reads.length;
  assert.equal(await h.service.freeChapters("aa"),null);
  assert.deepEqual(h.reads.slice(readsBefore).map(([,path])=>path),[pointerPath("aa"),listingsPath("aa")]);
});

test("concurrent withdrawal is consistent within reads; the next request cannot return withdrawn or replaced chapters", async () => {
  const h = harness();
  let reached, release;
  const reading = new Promise(resolve=>{reached=resolve;});
  const wait = new Promise(resolve=>{release=resolve;});
  h.setBeforeGet(async (path,snapshot)=>{if(snapshot===1&&path===listingsPath("aa")){reached();await wait;}});
  const first = h.service.freeChapters("aa");
  await reading;
  h.commit([[pointerPath("aa"),pointer("aa",{status:"unpublished",version:2})],
    [listingsPath("aa"),null],[contentPath("aa"),null]]);
  assert.equal(await h.service.freeChapters("aa"),null);
  assert.equal(await h.service.details("aa"),null);
  assert.deepEqual((await h.service.list()).items.map(item=>item.id),["bb","cc"]);
  release();
  assert.deepEqual(await first,content("aa"));
  h.commit([[pointerPath("aa"),pointer("aa",{accessType:"paid",revisionId:"rev_2",version:3})],
    [listingsPath("aa"),listing("aa",{accessType:"paid",price:400,currency:"NGN"})]]);
  assert.equal(await h.service.freeChapters("aa"),null);
  assert.equal((await h.service.details("aa")).accessType,"paid");
  assert.equal(h.snapshots.length,5);
});
