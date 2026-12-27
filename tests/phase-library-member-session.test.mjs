import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const html=readFileSync(new URL("../e-library.html",import.meta.url),"utf8");
const code=html.slice(html.indexOf("function clearPersonalShelf("),html.indexOf('byId("accountShelfBooks").addEventListener'));
const sessionFunction=code.replace(/const \[\{auth\},\{onAuthStateChanged\},m\]=await Promise\.all\(\[.*?\]\);/s,"const {auth,onAuthStateChanged,m}=fixture;");
assert.notEqual(code,sessionFunction);
function harness(fixture){
 const status={textContent:""}, calls=[];
 const context=new Function("fixture","status","calls",`
 let accountAuth=null,accountWatch=null,accountUid=null,personalEpoch=0;
 let accountRows=new Map(),historyRows=new Map(),accountView="",savedOnly=false,shown=0,pageSize=20;
 const dialog={open:false};let shelfOrigin=null,closing=false,shelfFlight=null;
 const byId=()=>Object.assign(status,{setAttribute(){}});
 const refreshAccountButtons=()=>{};const render=()=>{};
 const showSavedShelf=()=>{accountView="";personalEpoch++;};
 const finishShelfClose=()=>calls.push("closed");
 const location={assign:url=>calls.push(url)};
 const libraryShelfSignIn=view=>"auth:"+view;
 ${sessionFunction}
 return {openAccountShelf,clearPersonalShelf,state:()=>({accountUid,accountView,accountRows:[...accountRows],historyRows:[...historyRows]})};
 `)(fixture,status,calls);
 return {...context,calls,status};
}
function fixture(){
 let ready,observer;
 const auth={currentUser:null,authStateReady:()=>new Promise(resolve=>{ready=resolve;})};
 const m={loadPersonalShelf:async()=>({rows:[{id:"private-book",favorite:true}]}),loadReadingHistory:async()=>[{id:"private-history"}]};
 return {auth,m,onAuthStateChanged:(_auth,callback)=>{observer=callback;return ()=>{};},restore(user){auth.currentUser=user;ready();observer(user);},change(user){auth.currentUser=user;observer(user);}};
}
test("restored Firebase user opens shelf without sign-in and logout clears data",async()=>{
 const f=fixture(),h=harness(f);
 const opening=h.openAccountShelf("account");assert.deepEqual(h.calls,[]);
 f.restore({uid:"learner-1"});await opening;
 assert.equal(h.state().accountView,"account");assert.equal(h.state().accountRows.length,1);assert.deepEqual(h.calls,[]);
 f.change(null);
 assert.equal(h.state().accountUid,null);assert.equal(h.state().accountRows.length,0);assert.equal(h.state().accountView,"");
});
test("confirmed guest is sent to the precise requested shelf login",async()=>{
 const f=fixture(),h=harness(f);
 const opening=h.openAccountShelf("history");f.restore(null);await opening;
 assert.deepEqual(h.calls,["auth:history"]);
});
test("in-flight private response cannot repopulate cleared shelf",async()=>{
 const f=fixture(),h=harness(f);let resolve;
 f.m.loadPersonalShelf=()=>new Promise(r=>{resolve=r;});
 const opening=h.openAccountShelf("account");f.restore({uid:"learner-1"});
 await new Promise(r=>setImmediate(r));h.clearPersonalShelf("cleared");
 resolve({rows:[{id:"private-book",favorite:true}]});await opening;
 assert.equal(h.state().accountRows.length,0);assert.equal(h.state().accountUid,null);
});
test("embedded sign-in stays in this tab and pagehide cancels private work",()=>{
 assert.match(html,/url\.pathname\.split\("\/"\)\.pop\(\)==="auth\.html"\)\{event\.preventDefault\(\);location\.assign\(url\.href\)/);
 assert.match(html,/addEventListener\("pagehide",\(\)=>\{[\s\S]*?clearPersonalShelf[\s\S]*?else personalEpoch\+\+/);
});
