import {test} from "node:test";
import assert from "node:assert/strict";
import {requirePublicHosting} from "./student-public-hosting-preflight.mjs";
const origin="https://speaakout-portal.web.app";
for(const status of [200,403,429,509,503]){
 test("preflight handles HTTP "+status+" with exactly one bounded request",async()=>{
  let requests=0,cancellations=0;
  const fetchImpl=async(url,options)=>{
   requests++;assert.equal(url.href,origin+"/e-library.html");
   assert.equal(options.redirect,"error");assert.equal(options.cache,"no-store");
   assert.ok(options.signal instanceof AbortSignal);
   return {status,body:{cancel:async()=>{cancellations++;}}};
  };
  if(status===200)assert.match(await requirePublicHosting(origin,fetchImpl),/200/);
  else await assert.rejects(requirePublicHosting(origin,fetchImpl),new RegExp("HTTP "+status));
  assert.equal(requests,1);assert.equal(cancellations,1);
 });
}
test("a transport failure is never accepted",async()=>{
 let calls=0;
 await assert.rejects(requirePublicHosting(origin,async()=>{calls++;throw new Error("network unavailable");}),/network unavailable/);
 assert.equal(calls,1);
});
