import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { auditHosting, credentialIsStaging, HOSTING_PERMISSIONS, PROJECT } from './staging-hosting-permissions.mjs';
const {privateKey}=generateKeyPairSync('rsa',{modulusLength:2048,privateKeyEncoding:{type:'pkcs8',format:'pem'},publicKeyEncoding:{type:'spki',format:'pem'}});
const fixture={type:'service_account',project_id:PROJECT,client_email:'synthetic@synthetic.iam.gserviceaccount.com',private_key:privateKey};
const TOKEN='synthetic-not-a-real-token';
const response=(status,data)=>Response.json(data,{status});
test('rejects non-staging, wrong identity and malformed credentials before any network access',async()=>{
  for(const credential of [{...fixture,project_id:'speaakout-portal'},{...fixture,client_email:'example@evil.test'},{...fixture,private_key:'bad'}]){
    assert(!credentialIsStaging(credential));
    await assert.rejects(auditHosting(credential,()=>{throw Error('Must not send request');}),/validated staging/);
  }
});
test('only fixed Google endpoints, read-only OAuth scope, no private report data',async()=>{
  const called=[];
  const result=await auditHosting(fixture,async(url,init)=>{
    called.push(url);
    assert.equal(init.redirect,'error');
    if(url==='https://oauth2.googleapis.com/token'){
      const [header,payload]=init.body.get('assertion').split('.');
      const claims=JSON.parse(Buffer.from(payload,'base64url'));
      assert.equal(claims.scope,'https://www.googleapis.com/auth/cloud-platform.read-only');
      assert.equal(claims.exp-claims.iat,300);assert.equal(claims.iss,fixture.client_email);
      assert.equal(JSON.parse(Buffer.from(header,'base64url')).alg,'RS256');return response(200,{access_token:TOKEN});
    }
    assert.equal(init.headers.authorization,'Bearer '+TOKEN);
    if(url==='https://firebase.googleapis.com/v1beta1/projects/'+PROJECT){
      assert.equal(init.method,'GET');return response(200,{projectId:PROJECT,unrelated:'PRIVATE-MARKER'});
    }
    assert.equal(url,'https://cloudresourcemanager.googleapis.com/v3/projects/'+PROJECT+':testIamPermissions');
    assert.equal(init.method,'POST');assert.deepEqual(JSON.parse(init.body).permissions,[...HOSTING_PERMISSIONS,'resourcemanager.projects.setIamPolicy']);
    return response(200,{permissions:[...HOSTING_PERMISSIONS,'unrelated.admin']});
  });
  assert.equal(called.length,3);assert.equal(result.ready,true);assert.equal(result.mayEditProjectIam,false);
  const json=JSON.stringify(result);for(const secret of [TOKEN,fixture.client_email,privateKey,'PRIVATE-MARKER','unrelated.admin'])assert(!json.includes(secret));
});
test('missing IAM permissions, unexpected project, and disabled service are fail-closed',async()=>{
  const result=await auditHosting(fixture,async(url)=>{
    if(url.includes('oauth2'))return response(200,{access_token:TOKEN});
    if(url.includes('firebase.googleapis'))return response(403,{error:{status:'PERMISSION_DENIED',message:'private text',details:[{reason:'SERVICE_DISABLED'}]}});
    return response(200,{permissions:['firebase.projects.get']});
  });
  assert.equal(result.ready,false);assert.equal(result.firebaseProjectStatus,403);
  assert.equal(result.firebaseProjectReason,'SERVICE_DISABLED');assert(result.missingHostingPermissions.includes('firebasehosting.sites.update'));
  assert(!JSON.stringify(result).includes('private text'));
  const other=await auditHosting(fixture,async(url)=>url.includes('oauth2')?response(200,{access_token:TOKEN}):url.includes('firebase.googleapis')?response(200,{projectId:'different'}):response(200,{permissions:HOSTING_PERMISSIONS}));
  assert.equal(other.ready,false);assert.equal(other.firebaseProjectVerified,false);
});
test('token or IAM failures never leak upstream response or imply readiness',async()=>{
  const token=await auditHosting(fixture,async()=>response(401,{error_description:TOKEN}));
  assert.deepEqual(token,{project:PROJECT,stageCredentialValidated:true,oauthStatus:401,ready:false});
  const iam=await auditHosting(fixture,async(url)=>url.includes('oauth2')?response(200,{access_token:TOKEN}):url.includes('firebase.googleapis')?response(200,{projectId:PROJECT}):response(403,{error:{status:'PERMISSION_DENIED',message:TOKEN}}));
  assert.equal(iam.ready,false);assert.equal(iam.missingHostingPermissions,null);assert.equal(iam.mayEditProjectIam,null);
  assert(!JSON.stringify(iam).includes(TOKEN));
});
