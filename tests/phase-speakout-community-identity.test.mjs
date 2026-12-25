import { test } from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {ROLE_WORKSPACES,classifyWorkspace,createWorkspaceController} from '../js/community-role-workspaces.js';
import {ROLE_WORKSPACES as NATIVE} from '../apps/community-mobile/src/role-workspaces.ts';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('web and native exact role maps match existing auth destinations, not new role grants',()=>{
  assert.deepEqual(ROLE_WORKSPACES,NATIVE);
  const auth=read('js/auth.js');
  const mapping=auth.match(/const ROLE_DASHBOARDS\s*=\s*\{([\s\S]*?)\};/)[1];
  const routes=Object.fromEntries([...mapping.matchAll(/(\w+)\s*:\s*["']([^"']+)["']/g)].map(m=>[m[1],m[2]]));
  assert.deepEqual(Object.fromEntries(Object.entries(ROLE_WORKSPACES).map(([k,v])=>[k,v.path])),routes);
  const page=read('community-departments.html');
  for(const workspace of Object.values(ROLE_WORKSPACES)){
    assert.ok(existsSync(new URL('../'+workspace.path,import.meta.url)),workspace.path);
    assert.equal(new Set(workspace.departments).size,3);
    for(const id of workspace.departments) assert.ok(page.includes('id="department-'+id+'"'),id);
  }
});
test('only exact approved verified owner receives an allowlisted role projection',()=>{
  for(const [role,workspace] of Object.entries(ROLE_WORKSPACES)){
    assert.deepEqual(classifyWorkspace({status:'approved',role,uid:'a'},'a'),{state:'approved',workspace});
  }
  for(const role of ['Student','__proto__','constructor','mental_health_professional','department_admin','unknown']) assert.equal(classifyWorkspace({status:'approved',role},'a').state,'unsupported');
  for(const status of [undefined,'pending','suspended','rejected','Approved']) assert.equal(classifyWorkspace({status,approved:true,role:'student'},'a').state,'not-approved');
  assert.equal(classifyWorkspace({status:'approved',role:'admin',uid:'other'},'a').state,'unavailable');
});
function fixture(){
  let uid='a', online=true, profile={status:'approved',role:'student',uid:'a'}, pending=null;
  const states=[], routes=[];
  const controller=createWorkspaceController({currentUid:()=>uid,available:()=>online,readProfile:async()=>pending?pending:profile,render:r=>states.push(r),navigate:path=>routes.push(path)});
  return {controller,states,routes,uid:v=>uid=v,online:v=>online=v,profile:v=>profile=v,pending:v=>pending=v};
}
test('profile transition never navigates to an unexpected changed role',async()=>{
  const f=fixture();await f.controller.refresh();assert.equal(f.states.at(-1).workspace.role,'student');
  f.profile({status:'approved',role:'teacher',uid:'a'});await f.controller.refresh(true);
  assert.equal(f.states.at(-1).workspace.role,'teacher');assert.deepEqual(f.routes,[]);
  await f.controller.refresh(true);assert.deepEqual(f.routes,['teacher-dashboard.html']);
  f.profile({status:'suspended',role:'teacher',uid:'a'});await f.controller.refresh(true);
  assert.equal(f.states.at(-1).state,'not-approved');assert.equal(f.routes.length,1);
});
test('late records cannot restore a logged-out or switched identity',async()=>{
  const f=fixture();let release;f.pending(new Promise(resolve=>release=resolve));
  const old=f.controller.refresh();f.uid(null);f.controller.clear();release({status:'approved',role:'admin',uid:'a'});await old;
  assert.equal(f.states.at(-1).state,'hidden');assert.deepEqual(f.routes,[]);
  f.pending(null);f.uid('b');f.profile({status:'approved',role:'volunteer',uid:'b'});await f.controller.refresh();
  assert.equal(f.states.at(-1).workspace.role,'volunteer');
});
test('offline and unavailable profiles remove all prior role UI and never navigate',async()=>{
  const f=fixture();await f.controller.refresh();f.online(false);await f.controller.refresh(true);assert.equal(f.states.at(-1).state,'offline');
  f.online(true);f.pending(Promise.reject(new Error('private upstream details')));await f.controller.refresh(true);
  assert.deepEqual(f.states.at(-1),{state:'unavailable'});assert.deepEqual(f.routes,[]);
});
test('protected identity modules and destinations stay outside the public PWA cache',()=>{
  const worker=read('community-sw.js');const page=read('community-account.html');const client=read('js/community-identity.js');
  assert.match(page,/data-community-workspace hidden/);assert.match(page,/js\/community-identity\.js/);
  assert.doesNotMatch(worker,/community-account\.html|community-passport\.html|community-identity\.js|community-role-workspaces\.js|firebase-config\.js/);
  assert.match(client,/getDocFromServer/);assert.match(client,/!snapshot\.metadata\.hasPendingWrites/);
  assert.match(client,/onAuthStateChanged\(auth/);assert.match(client,/visibilitychange/);
  assert.doesNotMatch(client,/localStorage|sessionStorage|indexedDB|innerHTML|document\.cookie/);
});
