// Local-only browser contract: real public UI and a synthetic account adapter.
// This is not authentication, staging, or production acceptance.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const base=process.env.COMMUNITY_UI_BASE_URL||'http://127.0.0.1:8176';
const language='One Nigerian language',faith='Christian Religious Studies or Islamic Studies (as applicable)';
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox']}:{})});
try{
 for(const [width,member] of [[390,false],[1440,false],[390,true]]){
  const page=await browser.newPage({viewport:{width,height:900},serviceWorkers:'block'});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('https://**/*',route=>route.abort());
  if(member)await page.route('**/js/community-member-curriculum.js?*',route=>route.fulfill({contentType:'text/javascript',body:`
    import {startCurriculum} from './community-curriculum.js?v=20261225-pathways1';
    window.mockCalls={set:0,clear:0};
    document.querySelector('#member-gate').hidden=true;document.querySelector('#main').hidden=false;
    startCurriculum({account:{initialIds:[],canMark:()=>false,planIds:()=>[],load:async()=>[],setMarked:()=>{window.mockCalls.set++;throw Error('Unexpected account write')},clear:()=>{window.mockCalls.clear++;throw Error('Unexpected account clear')},onError:()=>{}}});
  `}));
  await page.goto(base+(member?'/community-member-curriculum.html':'/community-curriculum.html')+'#primary-1');
  await page.locator('#lesson-count').waitFor();await page.waitForFunction(()=>document.querySelector('#lesson-count').textContent==='9422');
  assert.equal(await page.locator('#plan-pathway-label').isVisible(),false);
  await page.locator('#plan-subject').selectOption(language);
  assert.equal(await page.locator('#plan-pathway').inputValue(),'');
  assert.equal(await page.locator('#open-exam').isVisible(),false);
  assert.equal(await page.locator('#week-list .week-item').count(),0);
  if(!member){await page.locator('.practice-settings summary').click();await page.locator('#remember-practice').check();}
  for(const pathway of ['hausa','igbo','yoruba']){
   await page.locator('#plan-pathway').selectOption(pathway);
   assert.equal(await page.locator('#week-list .week-item').count(),10);
   assert.match(await page.locator('#session-count').innerText(),/0 of 10/);
   await page.locator('[data-week="1"] summary').click();
   const first=page.locator('[data-week="1"] [data-anchor]');
   assert.match(await first.getAttribute('data-anchor'),new RegExp('-path-'+pathway+'-t1-w1$'));
   await first.click();assert.match(await page.locator('#reader-meta').innerText(),new RegExp(pathway,'i'));
   await page.locator('#mark-practised').click();assert.match(await page.locator('#reader-session-status').innerText(),/this visit only/);
   await page.locator('#reader-next').click();assert.match(await page.locator('#reader-meta').innerText(),new RegExp(pathway,'i'));
   await page.locator('#return-to-list').click();assert.match(await page.locator('#session-count').innerText(),/1 of 10/);
   await page.locator('#open-review').click();assert.match(await page.locator('#reader-title').innerText(),new RegExp(pathway,'i'));await page.locator('#return-to-list').click();
   await page.locator('#open-exam').click();assert.equal(await page.locator('.assessment-list li').count(),5);
   assert.match(await page.locator('#reader-meta').innerText(),/40 suggested marks/);
   await page.locator('.paper-mode').click();assert.equal(await page.locator('.paper-answer').count(),5);
   assert.match(await page.locator('.paper-answer').first().innerText(),/8 marks/);
   await page.locator('#return-to-list').click();
  }
  if(member){
    await page.locator('.practice-settings summary').click();await page.locator('#member-clear-term').click();await page.locator('#member-confirm-clear').click();
    assert.match(await page.locator('#session-count').innerText(),/0 of 10/);
    assert.deepEqual(await page.evaluate(()=>window.mockCalls),{set:0,clear:0});
  }else assert.equal(await page.evaluate(()=>Object.values(localStorage).some(v=>/-path-(hausa|igbo|yoruba)-/.test(v))),false);
  await page.locator('#subject-filter').selectOption(language);
  assert.equal(await page.locator('.lesson-card').count(),0);
  await page.locator('#subject-pathway').selectOption('igbo');
  const ids=await page.locator('.lesson-card').evaluateAll(nodes=>nodes.map(n=>n.dataset.lesson));
  assert.ok(ids.length&&ids.every(id=>id.includes('-path-igbo-')));
  await page.locator('#plan-subject').selectOption(faith);assert.equal(await page.locator('#plan-pathway').inputValue(),'');
  for(const [id,label] of [['christian-religious-studies','Christian Religious Studies'],['islamic-studies','Islamic Studies']]){
   await page.locator('#plan-pathway').selectOption(id);
   await page.locator('#open-exam').click();assert.ok((await page.locator('#reader-title').innerText()).includes(label));await page.locator('#return-to-list').click();
  }
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'horizontal overflow');
  await page.reload();await page.waitForFunction(()=>document.querySelector('#lesson-count').textContent==='9422');
  await page.locator('#plan-subject').selectOption(language);assert.equal(await page.locator('#plan-pathway').inputValue(),'');
  await page.locator('#plan-pathway').selectOption('hausa');assert.match(await page.locator('#session-count').innerText(),/0 of 10/);
  assert.deepEqual(errors,[]);await page.close();
  console.log('Passed '+width+'px '+(member?'mocked member':'public')+' pathway interaction');
 }
}finally{await browser.close();}
