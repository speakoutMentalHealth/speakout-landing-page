import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ACADEMY_NATIVE_PATH,ACADEMY_PREVIEW_STATUS,parseCatalogue,parseLesson,readAcademy,type AcademyRequest} from '../src/academy-api.ts';
import {STAGING_API} from '../src/platform.ts';
import {parseDepartmentLink} from '../src/community.ts';
const base={schemaVersion:1,reviewStatus:ACADEMY_PREVIEW_STATUS};
const query={page:0,search:'',level:'',subject:''};
const item={id:'fixture-a',level:'Primary 4',subject:'Science',title:'Example lesson',objective:'Learn a concept.'};
const raw={...base,items:[item],total:1,page:0,pageSize:24,levels:[item.level],subjects:[item.subject]};
const detail={...base,lesson:{...item,sections:[{heading:'Introduction',text:'Example text.'}],questions:[{prompt:'Example question?',choices:['A','B'],answer:0,explanation:'A is correct.'}]}};
test('catalogue and reader return only validated minimal fields and preserve review status',()=>{
  assert.deepEqual(parseCatalogue({...raw,secret:'no'},query).items,[item]);
  assert.deepEqual(parseLesson({...detail,lesson:{...detail.lesson,video:'ignored',reviewer:'ignored'}},item.id),detail.lesson);
  for(const data of [{...raw,reviewStatus:'approved'},{...raw,page:1},{...raw,total:2},{...raw,items:[{...item,id:'../x'}]}])assert.throws(()=>parseCatalogue(data,query));
  assert.throws(()=>parseLesson(detail,'other'));assert.throws(()=>parseLesson({...detail,lesson:{...detail.lesson,questions:[{...detail.lesson.questions[0],answer:2}]}},item.id));
});
test('fixed staging route sends no UID or school context and accepts catalogue and lesson contracts',async()=>{
  const request:typeof fetch=async(input,init)=>{
    assert.equal(input,STAGING_API+ACADEMY_NATIVE_PATH);assert.equal(init?.method,'POST');assert.equal(init?.credentials,'omit');assert.equal(init?.cache,'no-store');assert.equal(init?.redirect,'error');
    const h=new Headers(init?.headers);assert.equal(h.get('Authorization'),'Bearer synthetic-token');
    const payload=JSON.parse(String(init?.body));assert.equal(Object.hasOwn(payload,'uid'),false);assert.equal(Object.hasOwn(payload,'__supportSchoolId'),false);
    return new Response(JSON.stringify(payload.action==='catalogue'?raw:detail),{status:200});
  };
  const list=await readAcademy(async()=> 'synthetic-token',{action:'catalogue',...query,uid:'other'} as AcademyRequest,request);
  assert.equal('items' in list&&list.items[0].id,item.id);
  const lesson=await readAcademy(async()=> 'synthetic-token',{action:'lesson',lessonId:item.id},request);
  assert.equal('sections' in lesson&&lesson.title,item.title);
});
test('offline, revoked access, malformed requests, missing service and response mismatch are honest failures',async()=>{
  const input={action:'catalogue',...query} as const;
  for(const status of [401,403,404,429,503])await assert.rejects(readAcademy(async()=> 'token',input,async()=>new Response('Sensitive metadata',{status})),e=>e instanceof Error&&!e.message.includes('Sensitive metadata'));
  await assert.rejects(readAcademy(async()=> 'token',input,async()=>{throw Error('offline');}),/Could not connect/);
  await assert.rejects(readAcademy(async()=> 'token',input,async()=>new Response(JSON.stringify({...raw,reviewStatus:'approved'}))),/unexpected materials/);
  await assert.rejects(readAcademy(async()=> '',input,async()=>{throw Error('must not send');}),/Sign in first/);
  await assert.rejects(readAcademy(async()=> 'token',{action:'lesson',lessonId:'../private'},async()=>{throw Error('must not send');}),/Invalid lesson identifier/);
});

test('protected Academy lesson route is not an anonymous activity deep link',()=>{
 assert.equal(parseDepartmentLink('speakout-community-dev://department/academy/activity/protected'),null);
 assert.equal(parseDepartmentLink('speakout-community-dev://department/academy?lesson=fixture-a'),null);
});
