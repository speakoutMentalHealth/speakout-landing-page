import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("private-device consent is visible before either Google sign-in and defaults to shared",()=>{
 for(const path of ["auth.html","auth/auth.html"]){
  const html=read(path), checkbox=html.indexOf('id="privateDevice"');
  assert.ok(checkbox>=0&&checkbox<html.indexOf('id="loginPanel"'));
  assert.equal((html.match(/id="privateDevice"/g)||[]).length,1);
  assert.doesNotMatch(html,/id="privateDevice"[^>]*checked/);
 }
});
test("legacy login restores existing accounts and honors explicit persistence",()=>{
 const html=read("login.html");assert.match(html,/onAuthStateChanged\(auth,async user/);
 assert.match(html,/setPersistence\(auth,privateDevice\?browserLocalPersistence:browserSessionPersistence\)/);
 assert.match(read("login-router.js"),/target.origin===window.location.origin/);
});
test("restored Firebase identity outranks stale onboarding markers but never approval",()=>{
 const src=read("js/auth.js");
 assert.match(src,/if\(user\)\{\s*if\(onboarding && googleUser\?\.uid===user.uid\) return;/);
 assert.match(src,/await redirectByUserRole\(user\)/);
 assert.match(src,/const approved=isApprovedProfile\(profile\)/);
 assert.match(src,/Your sign-in is still active, but we could not verify your account/);
 assert.match(src,/await signOut\(auth\)/);
});
test("shared-device timeout retains sign-out and does not expire an opted-in private device",()=>{
 const src=read("launch-role-guard.js");
 assert.match(src,/SHARED_DEVICE_IDLE_MS = 30 \* 60 \* 1000/);
 assert.match(src,/setPersistence\(auth,browserSessionPersistence\)/);
 assert.match(src,/setTimeout\(async \(\) => \{\s*if\(privateDeviceEnabled\(\)\) return;/);
 assert.match(src,/await signOut\(auth\)/);
});
