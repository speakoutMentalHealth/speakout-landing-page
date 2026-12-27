import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync,existsSync} from "node:fs";
import {communityEntries,communityReturn,communityEntry,communitySignIn,requestedCommunityEntry,offlineSchoolEntry} from "../js/community-entry-policy.js";
const root=new URL("../",import.meta.url),read=p=>readFileSync(new URL(p,root),"utf8");
test("Every named entry is a real local destination, has an existing public preview and returns only for approval",()=>{
 for(const [id,entry] of Object.entries(communityEntries)){
  assert.ok(existsSync(new URL(entry.path.split(/[?#]/)[0],root)),id);
  assert.ok(existsSync(new URL(entry.back,root)),id);
  const search="?communityEntry="+id;
  assert.equal(communityReturn(search,{status:"approved"}),entry.path);
  for(const status of ["pending","suspended","rejected","active","Approved",null])assert.equal(communityReturn(search,{status}),"");
  assert.equal(communitySignIn(id),"auth.html"+search+"#login");
 }
});
test("No caller-supplied destinations, prototype keys, duplicate keys or conflicting returns",()=>{
 for(const id of ["https://evil.example","//evil.example","../admin.html","%2f%2fevil.example","__proto__","constructor","primary?return=https://evil.example","primary#x",""]){
  assert.equal(communityEntry(id),null);assert.equal(communityReturn("?communityEntry="+encodeURIComponent(id),{status:"approved"}),"");
 }
 assert.equal(requestedCommunityEntry("?communityEntry=primary&communityEntry=senior"),null);
 for(const key of ["academyReturn","studentReturn","libraryReturn","forumReturn","schoolInvite","school","next"])assert.equal(requestedCommunityEntry("?communityEntry=primary&"+key+"=anything"),null);
});
test("All school doors gate entry, preserving the public reception, including offline-only public learning",()=>{
 const reception=read("community-curriculum.html");
 assert.match(reception,/Explore freely · Sign in once to enter a classroom/);
 for(const wing of ["nursery","primary","junior","senior"]){
  assert.match(reception,new RegExp('href="auth.html\\?communityEntry='+wing+'#login" data-community-entry="'+wing+'"'));
  const html=read("community-school-"+wing+".html");
  const keys=[...html.matchAll(/data-community-entry="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(keys.length,wing==="primary"?6:3);
  for(const key of keys){assert.ok(offlineSchoolEntry(key));assert.match(communityEntries[key].path,/^community-classroom.html#/);}
 }
 assert.equal(offlineSchoolEntry("passport"),false);assert.equal(offlineSchoolEntry("school-agreement"),false);assert.equal(offlineSchoolEntry("library"),false);
 assert.match(read("library-welcome.html"),/href="e-library.html\?access=free"/);
 assert.match(read("mindcheck-community.html"),/https:\/\/mindcheck\.speakoutmentalhealth\.org\/resources.html/);
 assert.match(read("community-school-partners.html"),/href="school-register.html"/);
 assert.doesNotMatch(read("community-sw.js"),/'auth\.html'|'js\/community-entry-session\.js'/);
});
