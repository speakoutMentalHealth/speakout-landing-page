import assert from 'node:assert/strict';
import test from 'node:test';
import {nativeAuthEnvironment,dashboardOrigin,PRODUCTION_API,STAGING_API_ORIGIN,PRODUCTION_FIREBASE_CONFIG} from '../src/native-environment.ts';
import {productionWorkspaceURL,ROLE_WORKSPACES,type Role} from '../src/role-workspaces.ts';
import {parseDepartmentLink} from '../src/community.ts';
import {readDashboard,LEARNING_DASHBOARD_PATH} from '../src/platform.ts';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
test('native environment selection fails closed and uses exact distinct origins',()=>{
  assert.equal(nativeAuthEnvironment(undefined,undefined),'visitor');
  assert.equal(nativeAuthEnvironment('1',undefined),'staging');
  assert.equal(nativeAuthEnvironment(undefined,'1'),'production-candidate');
  assert.throws(()=>nativeAuthEnvironment('1','1'),/mutually exclusive/);
  assert.equal(dashboardOrigin('staging'),STAGING_API_ORIGIN);
  assert.equal(dashboardOrigin('production-candidate'),PRODUCTION_API);
  assert.equal(PRODUCTION_FIREBASE_CONFIG.projectId,'speaakout-portal');
  assert.throws(()=>dashboardOrigin('https://evil.example' as 'staging'),/Unsupported/);
});
test('read-only production candidate uses only the existing authenticated dashboard path',async()=>{
  const request:typeof fetch=async(input,init)=>{
    assert.equal(input,PRODUCTION_API+LEARNING_DASHBOARD_PATH);
    assert.equal(init?.body,'{}');
    assert.equal(init?.redirect,'error');
    assert.deepEqual(init?.headers,{Authorization:'Bearer synthetic-token','Content-Type':'application/json'});
    return Response.json({progress:[],certificates:[],externalCredentials:[],externalLearning:[],truncated:false});
  };
  const dashboard=await readDashboard(async()=> 'synthetic-token','synthetic-user',request,'production-candidate');
  assert.equal(dashboard.courses.length,0);
  for(const role of Object.keys(ROLE_WORKSPACES) as Role[]){
    const url=new URL(productionWorkspaceURL(role));
    assert.equal(url.origin,'https://speakoutmentalhealth.org');
    assert.equal(url.search,'');assert.equal(url.hash,'');
  }
});
test('candidate config cannot target development identifiers with production auth',()=>{
  const app=require('../app.json').expo;
  const configure=require('../app.config.js');
  const keys=['EXPO_PUBLIC_SPEAKOUT_STAGE_AUTH','EXPO_PUBLIC_SPEAKOUT_PRODUCTION_AUTH','EXPO_PUBLIC_SPEAKOUT_STORE_RELEASE','SPEAKOUT_BUILD_PROFILE'];
  const saved=keys.map(k=>process.env[k]);
  try{
    for(const key of keys)delete process.env[key];
    assert.equal(configure({config:app}).android.package,app.android.package);
    process.env.EXPO_PUBLIC_SPEAKOUT_PRODUCTION_AUTH='1';
    assert.throws(()=>configure({config:app}),/explicit unpublished/);
    process.env.SPEAKOUT_BUILD_PROFILE='production-candidate';
    const candidate=configure({config:app});
    assert.equal(candidate.android.package,'org.speakoutmentalhealth.community.candidate');
    assert.equal(candidate.ios.bundleIdentifier,'org.speakoutmentalhealth.community.candidate');
    process.env.EXPO_PUBLIC_SPEAKOUT_STAGE_AUTH='1';
    assert.throws(()=>configure({config:app}),/may not coexist/);
  }finally{keys.forEach((key,i)=>{const value=saved[i];if(value===undefined)delete process.env[key];else process.env[key]=value;});}
});

test("candidate public deep links never admit development or private routes",()=>{
  assert.deepEqual(parseDepartmentLink("speakout-community-candidate://department/academy/activity/guided-study","speakout-community-candidate"),{tab:"explore",department:"academy",activity:"guided-study"});
  assert.deepEqual(parseDepartmentLink("speakout-community-candidate://department/welfare/participate","speakout-community-candidate"),{tab:"explore",department:"welfare",participation:"welfare"});
  assert.equal(parseDepartmentLink("speakout-community-candidate://department/academy"),null);
  assert.equal(parseDepartmentLink("speakout-community-dev://department/academy","speakout-community-candidate"),null);
  for(const route of ["account","department/academy?token=sample","department/academy#private","department/mindcheck/records","department/academy/activity/private"]) assert.equal(parseDepartmentLink("speakout-community-candidate://"+route,"speakout-community-candidate"),null);
});
test('Android-only store profile validates approved version and does not require or configure iOS',()=>{
  const app=require('../app.json').expo,configure=require('../app.config.js');
  const keys=['EXPO_PUBLIC_SPEAKOUT_STAGE_AUTH','EXPO_PUBLIC_SPEAKOUT_PRODUCTION_AUTH','EXPO_PUBLIC_SPEAKOUT_STORE_RELEASE','SPEAKOUT_BUILD_PROFILE','SPEAKOUT_RELEASE_PLATFORM','SPEAKOUT_RELEASE_VERSION','SPEAKOUT_ANDROID_VERSION_CODE','SPEAKOUT_IOS_BUILD_NUMBER'];
  const saved=keys.map(k=>process.env[k]);
  try{
    keys.forEach(k=>delete process.env[k]);
    process.env.SPEAKOUT_BUILD_PROFILE='store-release';
    assert.throws(()=>configure({config:app}),/Store release requires/);
    Object.assign(process.env,{EXPO_PUBLIC_SPEAKOUT_PRODUCTION_AUTH:'1',EXPO_PUBLIC_SPEAKOUT_STORE_RELEASE:'1'});
    assert.throws(()=>configure({config:app}),/release platform/);
    process.env.SPEAKOUT_RELEASE_PLATFORM='android';
    assert.throws(()=>configure({config:app}),/store version/);
    process.env.SPEAKOUT_RELEASE_VERSION='1.0.0';
    for(const value of ['','0','001','2100000001','1.2','-1']){
      process.env.SPEAKOUT_ANDROID_VERSION_CODE=value;
      assert.throws(()=>configure({config:app}),/Android version code/);
    }
    process.env.SPEAKOUT_ANDROID_VERSION_CODE='1';
    assert.equal(process.env.SPEAKOUT_IOS_BUILD_NUMBER,undefined);
    const release=configure({config:app});
    assert.deepEqual(release.platforms,['android']);
    assert.equal(release.name,'SpeakOut Community');
    assert.equal(release.android.package,'org.speakoutmentalhealth.community');
    assert.equal(release.ios,undefined);
    assert.equal(release.scheme,'speakout-community');
    assert.equal(release.android.versionCode,1);
    assert.equal(release.android.allowBackup,false);
    assert.deepEqual(release.android.blockedPermissions,app.android.blockedPermissions);
    process.env.SPEAKOUT_BUILD_PROFILE='production-candidate';
    assert.throws(()=>configure({config:app}),/Store mode/);
    process.env.SPEAKOUT_BUILD_PROFILE='store-release';process.env.EXPO_PUBLIC_SPEAKOUT_STAGE_AUTH='1';
    assert.throws(()=>configure({config:app}),/may not coexist/);
  }finally{keys.forEach((key,i)=>{const value=saved[i];if(value===undefined)delete process.env[key];else process.env[key]=value;});}
});
test('iOS retains independent strict approval and build-number validation',()=>{
  const app=require('../app.json').expo,configure=require('../app.config.js');
  const keys=['EXPO_PUBLIC_SPEAKOUT_STAGE_AUTH','EXPO_PUBLIC_SPEAKOUT_PRODUCTION_AUTH','EXPO_PUBLIC_SPEAKOUT_STORE_RELEASE','SPEAKOUT_BUILD_PROFILE','SPEAKOUT_RELEASE_PLATFORM','SPEAKOUT_RELEASE_VERSION','SPEAKOUT_ANDROID_VERSION_CODE','SPEAKOUT_IOS_BUILD_NUMBER'];
  const saved=keys.map(k=>process.env[k]);
  try{
    keys.forEach(k=>delete process.env[k]);
    Object.assign(process.env,{SPEAKOUT_BUILD_PROFILE:'store-release',EXPO_PUBLIC_SPEAKOUT_PRODUCTION_AUTH:'1',EXPO_PUBLIC_SPEAKOUT_STORE_RELEASE:'1',SPEAKOUT_RELEASE_PLATFORM:'ios',SPEAKOUT_RELEASE_VERSION:'1.0.0'});
    assert.throws(()=>configure({config:app}),/iOS build number/);
    for(const value of ['0','001','1234567890','1.2','-1']){
      process.env.SPEAKOUT_IOS_BUILD_NUMBER=value;
      assert.throws(()=>configure({config:app}),/iOS build number/);
    }
    process.env.SPEAKOUT_IOS_BUILD_NUMBER='1';
    const release=configure({config:app});
    assert.deepEqual(release.platforms,['ios']);
    assert.equal(release.ios.bundleIdentifier,'org.speakoutmentalhealth.community');
    assert.equal(release.ios.buildNumber,'1');
    assert.equal(release.android,undefined);
    process.env.SPEAKOUT_RELEASE_PLATFORM='both';
    assert.throws(()=>configure({config:app}),/release platform/);
  }finally{keys.forEach((key,i)=>{const value=saved[i];if(value===undefined)delete process.env[key];else process.env[key]=value;});}
});
test('permanent scheme permits only public, non-tokenized department routes',()=>{
  assert.deepEqual(parseDepartmentLink('speakout-community://department/academy','speakout-community'),{tab:'explore',department:'academy'});
  for(const url of ['speakout-community-dev://department/academy','speakout-community-candidate://department/academy','speakout-community://department/academy?uid=private','speakout-community://department/admin','speakout-community://account'])assert.equal(parseDepartmentLink(url,'speakout-community'),null);
  assert.equal(parseDepartmentLink('speakout-community://department/academy'),null);
});

