import { test } from 'node:test';
import assert from 'node:assert/strict';
import { departmentById } from '../src/community.ts';
import { classifyWorkspace, ROLE_WORKSPACES, stagingWorkspaceURL, STAGING_WEB_ORIGIN, resolveStageWorkspace, type Role } from '../src/role-workspaces.ts';
test('all canonical account roles receive only their registered workspace',()=>{
  assert.equal(Object.keys(ROLE_WORKSPACES).length,10);
  for(const [role,workspace] of Object.entries(ROLE_WORKSPACES)){
    assert.deepEqual(classifyWorkspace({uid:'member-a',status:'approved',role},'member-a'),{state:'approved',workspace});
    const url=new URL(stagingWorkspaceURL(role as Role));
    assert.equal(url.origin,STAGING_WEB_ORIGIN);
    assert.equal(url.pathname,'/'+workspace.path);
    assert.equal(url.search+url.hash+url.username+url.password,'');
    assert.equal(new Set(workspace.departments).size,3);
    for(const id of workspace.departments) assert.ok(departmentById(id));
  }
  assert.throws(()=>stagingWorkspaceURL('https://example.com' as Role),/Unknown/);
});
test('unknown roles, wrong owner, forged legacy approval, and noncanonical status fail closed',()=>{
  for(const role of ['Student',' student','__proto__','constructor','clinician','unknown']) assert.equal(classifyWorkspace({status:'approved',role},'a').state,'unsupported');
  for(const status of ['pending','rejected','suspended','Approved',undefined]) assert.equal(classifyWorkspace({status,approved:true,role:'student'},'a').state,'not-approved');
  for(const profile of [null,[],{uid:'other',status:'approved',role:'student'}]) assert.equal(classifyWorkspace(profile,'a').state,'unavailable');
  assert.equal(classifyWorkspace({status:'approved',role:'student'},'').state,'unavailable');
});
test('only the student role calls the native learning adapter, and re-verifies role after reading',async()=>{
  for(const workspace of Object.values(ROLE_WORKSPACES)){
    let checks=0,requests=0;
    const result=await resolveStageWorkspace(async()=>{checks++;return workspace;},async()=>{requests++;return 'own-learning';});
    assert.equal(result.workspace,workspace);
    assert.equal(result.dashboard,workspace.role==='student'?'own-learning':null);
    assert.equal(requests,workspace.role==='student'?1:0);
    assert.equal(checks,workspace.role==='student'?2:1);
  }
  let count=0;
  await assert.rejects(resolveStageWorkspace(async()=>++count===1?ROLE_WORKSPACES.student:ROLE_WORKSPACES.parent,async()=> 'private-record'),/Account access changed/);
  await assert.rejects(resolveStageWorkspace(async()=>{throw new Error('unapproved');},async()=>{throw new Error('must not read');}),/unapproved/);
});
