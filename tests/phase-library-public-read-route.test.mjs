import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { libraryPublicReadRoute } from "../workers/platform-api/src/library-public-read-route.js";

const worker = readFileSync(new URL("../workers/platform-api/src/index.js", import.meta.url), "utf8");
const block = (start, end) => worker.slice(worker.indexOf(start), worker.indexOf(end, worker.indexOf(start)));
const declarations = [
  block("function toFirestore(", "function encodeFields("),
  block("const databaseName =", "async function listDocuments("),
  block("async function rollbackTransaction(", "async function runTransaction(")
].join("\n");
const actualHelpers = new Function("fetch", "firebaseAccessToken", "firestoreFailure",
  declarations + "\nreturn { databaseName, databaseUrl, firestoreRequest, decodeFields, getDocument, rollbackTransaction };");

const env = { FIREBASE_PROJECT_ID: "speakout-portal-staging", LIBRARY_PUBLIC_READ_STAGING_ENABLED: "true" };
const path = "/v1/public/library/books";
const prefix = "projects/" + env.FIREBASE_PROJECT_ID + "/databases/(default)/documents/";
const listing = (id, type = "free") => ({id, title: "Fixture " + id, author: "Demo author", accessType: type});
const pointer = (id, type = "free") => ({bookId:id, revisionId:"rev", version:1, status:"published", accessType:type});
const free = {id:"aa", chapters:[{id:"intro",title:"Introduction",text:"Synthetic chapter."}]};
const wire = value => typeof value === "string" ? {stringValue:value} : typeof value === "number" ?
  {integerValue:String(value)} : Array.isArray(value) ? {arrayValue:{values:value.map(wire)}} :
  {mapValue:{fields:Object.fromEntries(Object.entries(value).map(([key,val])=>[key,wire(val)]))}};
const doc = (key, data) => ({name:prefix+key, fields:wire(data).mapValue.fields});

function harness() {
  const logs = [], transactions = new Map();
  const data = new Map(Object.entries({
    "libraryPublicBooks/aa": listing("aa"), "libraryPublicBooks/bb": listing("bb","paid"),
    "libraryPublicationPointers/aa": pointer("aa"), "libraryPublicationPointers/bb": pointer("bb","paid"),
    "libraryPublicContent/aa":free, "libraryPublicContent/bb":{...free,id:"bb"}
  }));
  let transactionNumber = 0, providerFailure = false;
  const fetch = async (target, init) => {
    const url = new URL(target), body = init.body ? JSON.parse(init.body) : null;
    const action = url.pathname.split("/documents").at(-1), token = url.searchParams.get("transaction");
    logs.push({action, body, token});
    if (providerFailure) return Response.json({error:{message:"provider-only metadata"}},{status:500});
    if (action === ":runQuery") {
      const {from,orderBy,limit,startAt} = body.structuredQuery;
      assert.deepEqual(from,[{collectionId:"libraryPublicBooks"}]);
      assert.deepEqual(orderBy,[{field:{fieldPath:"__name__"},direction:"ASCENDING"}]);
      assert.ok(Number.isInteger(limit) && limit <= 51);
      if (startAt) assert.equal(startAt.before,false);
      const after = startAt?.values[0].referenceValue.slice(prefix.length) || "";
      return Response.json([...data].filter(([name])=>name.startsWith("libraryPublicBooks/") && name>after)
        .slice(0,limit).map(([name,item])=>({document:doc(name,item)})));
    }
    if (action === ":beginTransaction") {
      assert.deepEqual(body,{options:{readOnly:{}}});
      const transaction = String(++transactionNumber);
      transactions.set(transaction,new Map(data));
      return Response.json({transaction});
    }
    if (action === ":rollback") {
      assert.ok(transactions.delete(body.transaction));
      return Response.json({});
    }
    assert.ok(transactions.has(token));
    const key = action.slice(1), item = transactions.get(token).get(key);
    return item ? Response.json(doc(key,item)) : new Response(null,{status:404});
  };
  return { data, logs, fail: ()=>{ providerFailure = true; },
    call: async (suffix = "", config = {}, settings = env) => {
      const response = await libraryPublicReadRoute({request:new Request("https://example.invalid"+path+suffix,config),
        headers:{}, env:settings, firestore:actualHelpers(fetch,async()=>"synthetic",()=>null)});
      for (const name of ["cache-control","cdn-cache-control","cloudflare-cdn-cache-control"])
        assert.match(response.headers.get(name),/\bno-store\b/);
      return response;
    } };
}

test("off by default and on production even with the switch",async()=>{
  assert.match(worker, /if \(isLibraryPublicReadPath\(path\)\) \{\s*return libraryPublicReadRoute/);
  const h=harness();
  for (const settings of [{}, {...env,LIBRARY_PUBLIC_READ_STAGING_ENABLED:"false"}, {...env,FIREBASE_PROJECT_ID:"production-fixture"}]) {
    assert.equal((await h.call("",{},settings)).status,404);
    assert.equal((await h.call("",{method:"OPTIONS"},settings)).status,404);
  }
  assert.deepEqual(h.logs,[]);
});

test("stable bounded query and no reads for malformed options or methods",async()=>{
  const h=harness();
  for(const suffix of ["?limit=51","?limit=0","?limit=01","?cursor=zz","?limit=1&limit=2","?q=search","/aa?cursor=p161","/aa/chapters/extra"])
    assert.ok([400,404].includes((await h.call(suffix)).status));
  assert.equal((await h.call("",{method:"POST"})).status,405);
  assert.equal((await h.call("",{headers:{origin:"https://example.invalid"}})).status,403);
  assert.equal((await h.call("",{method:"OPTIONS"})).status,204);
  assert.deepEqual(h.logs,[]);
  const page=await (await h.call("?limit=1")).json();
  assert.equal(page.items[0].id,"aa");
  assert.equal(h.logs[0].body.structuredQuery.limit,2);
  const next=await (await h.call("?limit=50&cursor="+page.nextCursor)).json();
  assert.deepEqual(next.items.map(x=>x.id),["bb"]);
  assert.equal(h.logs[1].body.structuredQuery.limit,51);
});

test("point reads use one new read-only snapshot; paid and revoked chapters stay hidden",async()=>{
  const h=harness();
  assert.deepEqual(await (await h.call("/aa/chapters")).json(),free);
  assert.equal((await (await h.call("/bb")).json()).accessType,"paid");
  assert.equal((await h.call("/bb/chapters")).status,404);
  assert.ok(!h.logs.some(x=>x.action==="/libraryPublicContent/bb"));
  assert.deepEqual(h.logs.filter(x=>x.token==="1").map(x=>x.action),
    ["/libraryPublicationPointers/aa","/libraryPublicBooks/aa","/libraryPublicContent/aa"]);
  h.data.delete("libraryPublicationPointers/aa");
  h.data.delete("libraryPublicBooks/aa");
  assert.equal((await h.call("/aa/chapters")).status,404);
  assert.equal((await h.call("/aa")).status,404);
  assert.deepEqual((await (await h.call()).json()).items.map(x=>x.id),["bb"]);
});

test("dependency failures are sanitized and never cached",async()=>{
  const h=harness();
  h.fail();
  for (const suffix of ["","/aa/chapters"]) {
    const response=await h.call(suffix);
    assert.equal(response.status,503);
    assert.deepEqual(await response.json(),{error:"Library temporarily unavailable."});
  }
});
