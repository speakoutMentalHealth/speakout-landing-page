import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEPARTMENTS, DEPARTMENT_EXPERIENCE, departmentById, departmentWebUrl, parseDepartmentLink } from '../src/community.ts';
import { createSessionGeneration } from '../src/session-generation.ts';

test('department catalog: ten stable, unique physical facility mappings; no invented location', () => {
  assert.equal(DEPARTMENTS.length,10);
  assert.equal(new Set(DEPARTMENTS.map(item=>item.id)).size,10);
  for(const item of DEPARTMENTS) {
    assert.ok(item.facility);
    assert.equal(departmentById(item.id)?.title,item.title);
    const url=departmentWebUrl(item.id);
    if(url) {
      const parsed=new URL(url);
      assert.equal(parsed.protocol,'https:');
      assert.ok(['speakoutmentalhealth.org','mindcheck.speakoutmentalhealth.org'].includes(parsed.hostname));
      assert.equal(parsed.search,'');
      assert.equal(parsed.hash,'');
    }
  }
  assert.equal(departmentWebUrl('recreation'),undefined);
});

test('native integration preserves the current canonical community department journeys',()=>{
  const paths={
    reception:'/entrances/reception.html',
    academy:'/school-without-walls.html',
    library:'/library-welcome.html',
    children:'/entrances/children.html',
    wellbeing:'/mindcheck-community.html',
    welfare:'/community-welfare.html',
    media:'/community-media.html',
    events:'/community-events.html',
    contribution:'/community-contribution.html',
  };
  for(const [id,path] of Object.entries(paths))
    assert.equal(departmentWebUrl(id),'https://speakoutmentalhealth.org'+path);
  assert.equal(departmentWebUrl('recreation'),undefined);
});

test('custom links resolve public departments and only public departments', ()=>{
  for (const department of DEPARTMENTS) assert.deepEqual(parseDepartmentLink('speakout-community-dev://department/'+department.id),{tab:'explore',department:department.id});
  for(const url of ['https://evil.example/department/academy','speakout-community-dev://passport','speakout-community-dev://department/admin','speakout-community-dev://department/academy?token=abc','speakout-community-dev://department/academy#private','speakout-community-dev://department/%61cademy','speakout-community-dev://department/academy/']) assert.equal(parseDepartmentLink(url),null);
});

test('late read cannot be applied after account change or background invalidation',()=>{
  const guard=createSessionGeneration();
  const first=guard.next();
  assert.equal(guard.isCurrent(first),true);
  guard.invalidate();
  assert.equal(guard.isCurrent(first),false);
  const next=guard.next();
  assert.equal(guard.isCurrent(next),true);
  assert.equal(guard.isCurrent(first),false);
});

test('all public department experiences use valid related departments and distinct service actions', () => {
  assert.equal(Object.keys(DEPARTMENT_EXPERIENCE).length, DEPARTMENTS.length);
  const labels = new Set<string>();
  for (const department of DEPARTMENTS) {
    const experience = DEPARTMENT_EXPERIENCE[department.id];
    assert.ok(experience.action.length > 3);
    labels.add(experience.action);
    assert.equal(new Set(experience.related).size, 2);
    for (const id of experience.related) {
      assert.notEqual(id, department.id);
      assert.ok(departmentById(id), id);
    }
  }
  assert.equal(labels.size, DEPARTMENTS.length);
  assert.equal(DEPARTMENT_EXPERIENCE.recreation.action, 'View campus vision');
});
