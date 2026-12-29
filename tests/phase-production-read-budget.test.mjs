import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createPublicMediaCache} from "../workers/platform-api/src/public-media-cache.js";
test("public media cache shares fresh sanitized data across warm requests and edge instances, with bounded expiry and project isolation",async()=>{
 let time=1000,reads=0;const map=new Map();
 const edge={match:async k=>map.get(k)?.clone(),put:async(k,v)=>map.set(k,v.clone())};
 const opts={project:"production",kind:"tv",origin:"https://example.test",edge,load:async()=>({episodes:[++reads]})};
 const a=createPublicMediaCache({now:()=>time}),b=createPublicMediaCache({now:()=>time});
 assert.deepEqual(await a(opts),{data:{episodes:[1]},maxAge:60});assert.deepEqual((await a(opts)).data,{episodes:[1]});assert.deepEqual((await b(opts)).data,{episodes:[1]});
 assert.deepEqual((await a({...opts,project:"staging"})).data,{episodes:[2]});
 time+=59000;assert.equal((await b(opts)).maxAge,1);
 time+=1001;assert.deepEqual((await b(opts)).data,{episodes:[3]});
});
test("media quota failure is not cached as data and never serves expired entries",async()=>{
 let time=0,reads=0;const a=createPublicMediaCache({now:()=>time});
 const opts={project:"production",kind:"audio",origin:"https://example.test",load:async()=>{reads++;if(reads===1)return {items:[1]};throw Object.assign(Error("quota"),{firestoreStatus:"RESOURCE_EXHAUSTED"});}};
 await a(opts);time=60001;
 await assert.rejects(a(opts),/quota/);await assert.rejects(a(opts),/capacity/);assert.equal(reads,2);
 time+=60001;await assert.rejects(a(opts),/quota/);assert.equal(reads,3);
});
test("automatic TV discovery removed, manual endpoints retained, daily media maintenance and gated approval digest",()=>{
 const w=readFileSync(new URL("../workers/platform-api/src/index.js",import.meta.url),"utf8");
 const scheduled=w.slice(w.indexOf("  async scheduled(controller"),w.indexOf("  async fetch(request"));
 assert.doesNotMatch(scheduled,/syncAllCurator(?:Discoveries|Sources)/);
 assert.match(scheduled,/cleanupTrafficLogins/);assert.match(scheduled,/refreshStoredYouTubeMetadata/);
 assert.match(w,/\/v1\/admin\/tv-curator\/sync/);
 for(const env of ["production","staging"]){const c=JSON.parse(readFileSync(new URL("../workers/platform-api/wrangler."+env+".jsonc",import.meta.url),"utf8"));assert.deepEqual(c.triggers.crons,env==="production"?["17 2 * * *","0 * * * *"]:["17 2 * * *"]);assert.equal(c.vars.APPROVAL_ALERT_EMAIL_ENABLED,"false");}
});

test("nonessential traffic reports have an explicit bounded read cap and five-minute cache",()=>{
 const w=readFileSync(new URL("../workers/platform-api/src/index.js",import.meta.url),"utf8");
 const ui=readFileSync(new URL("../js/admin-traffic-ui.js",import.meta.url),"utf8");
 assert.match(w,/TRAFFIC_REPORT_LIMIT = 2000/);
 assert.match(w,/TRAFFIC_REPORT_CACHE_MS = 300000/);
 assert.match(w,/queryTrafficLogins\(env, window, limit=TRAFFIC_REPORT_LIMIT\+1\)/);
 assert.match(w,/rows\.length>TRAFFIC_REPORT_LIMIT/);
 assert.match(ui,/Portal totals shown are partial/);
});

test("editorial revision immediately invalidates cached public media across cache instances",async()=>{
 let reads=0;const map=new Map();const edge={match:async k=>map.get(k)?.clone(),put:async(k,v)=>map.set(k,v.clone())};
 const opts={project:"production",kind:"tv",origin:"https://example.test",edge,load:async()=>({episodes:[++reads]})};
 const a=createPublicMediaCache(),b=createPublicMediaCache();
 assert.deepEqual((await a({...opts,revision:"first"})).data,{episodes:[1]});
 assert.deepEqual((await b({...opts,revision:"first"})).data,{episodes:[1]});
 assert.deepEqual((await b({...opts,revision:"second"})).data,{episodes:[2]});
 assert.deepEqual((await a({...opts,revision:"second"})).data,{episodes:[2]});
 const w=readFileSync(new URL("../workers/platform-api/src/index.js",import.meta.url),"utf8");
 assert.match(w,/if \(mediaChanged\) writes.push\(documentWrite\(env, "publicMediaSettings\/revision"/);
 assert.equal((w.match(/await getDocument\(env, "publicMediaSettings\/revision"\)/g)||[]).length,2);
});
