import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
const base=process.env.COMMUNITY_UI_BASE_URL||'http://127.0.0.1:8176';
const out='artifacts/community-ui-browser';await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox']}:{})});
const slugs=['reception','academy','library','children','wellbeing','welfare','media','events','contribution','recreation'];
try{
 for(const [width,height] of [[320,780],[390,844],[820,1100],[1440,1000]]){
  const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1});await page.emulateMedia({reducedMotion:'reduce'});await page.route('https://**/*',route=>route.abort());
  const releaseQuery='?v=20261223-course6',versioned=["css/pages/community-classroom.css", "css/pages/community-entrance.css", "css/pages/community-curriculum.css", "js/community-curriculum.js", "js/community-curriculum-model.js", "js/community-weekly-data.js", "js/community-teaching-visuals.js", "js/community-core-practice-data.js", "js/community-subject-bank.js", "js/community-course-data.js", "js/community-practice-store.js", "js/community-course-expansion-data.js", "js/community-course-pathway-data.js", "js/community-entrance-activity.js"],requested=new Set();
  // Block the old same-path URLs as a regression for stale returning-browser module caches.
  await page.route(url=>versioned.some(path=>url.pathname==='/'+path)&&!url.search,route=>route.abort());
  page.on('request',request=>{const url=new URL(request.url());if([releaseQuery,'?v=20261225-pathways1','?v=20261230-reviewed013'].includes(url.search))requested.add(url.pathname.slice(1));});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  for(const slug of slugs){
   await page.goto(base+'/entrances/'+slug+'.html',{waitUntil:'networkidle'});
   assert.equal(await page.locator('h1').count(),1);assert.ok(await page.locator('.action').isVisible());assert.equal(await page.locator('.door').count(),3);assert.equal(await page.locator('.resource-card').count(),0);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),slug+' '+width+' overflow');
   assert.ok(await page.locator('.hero-art img').evaluate(img=>img.complete&&img.naturalWidth>0),slug+' broken photo');
   await page.locator('.entrance-jumps a[href="'+slug+'-resources.html"]').click();await page.waitForURL('**/'+slug+'-resources.html');assert.equal(await page.locator('.resource-card').count(),6);
   await page.locator('.entrance-jumps a[href="'+slug+'-activity.html"]').click();await page.waitForURL('**/'+slug+'-activity.html');assert.equal(await page.locator('.station-card').count(),3);
   const first=page.locator('.station-card').first();await first.locator('[data-correct=false]').click();assert.match(await first.locator('.station-feedback').innerText(),/Try another/);
   await first.locator('[data-correct=true]').click();assert.match(await first.locator('.station-feedback').innerText(),/Good choice/);assert.match(await page.locator('.station-status').innerText(),/1 of 3/);
   await page.locator('.reset-station').click();assert.match(await page.locator('.station-status').innerText(),/0 of 3/);
   await page.locator('.entrance-jumps a[href="'+slug+'-related.html"]').click();await page.waitForURL('**/'+slug+'-related.html');assert.equal(await page.locator('.related-card').count(),3);
   await page.evaluate(()=>window.scrollTo(0,0));
   if(width===390||width===1440)await page.screenshot({path:out+'/entrance-'+slug+'-'+width+'.png',fullPage:true});
  }
  await page.goto(base+'/community-curriculum.html#nursery-1',{waitUntil:'networkidle'});await page.locator('#studio').waitFor({state:'visible'});
  assert.equal(await page.locator('#lesson-count').innerText(),'9422');assert.deepEqual([...requested].sort(),[...versioned].sort());assert.equal(await page.locator('#class-title').innerText(),'Nursery 1');
  const mobile=width<=620;
  // The remaining Nursery subjects are actual linked lessons, with non-scored observation guides.
  await page.locator('#plan-subject').selectOption('Health and social habits');
  assert.match(await page.locator('#plan-summary').innerText(),/10 linked lessons · 0 planned only/);
  assert.match(await page.locator('#continue-title').innerText(),/Week 1 · Recognise a familiar caregiver/);
  await page.locator('#continue-plan').click();assert.match(await page.locator('#reader-title').innerText(),/Recognise a familiar caregiver/);
  assert.equal(await page.locator('.pictogram-card').count(),2);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Nursery reader overflow');
  await page.locator('#mark-practised').click();await page.locator('#return-to-list').click();
  assert.match(await page.locator('#continue-title').innerText(),/Week 2 · Apply:/);
  await page.locator('#open-exam').click();assert.match(await page.locator('#reader-title').innerText(),/observation guide/);
  assert.equal(await page.locator('.assessment-list li').count(),5);assert.equal(await page.locator('.paper-marks').count(),0);assert.equal(await page.locator('.paper-answer').count(),0);
  await page.locator('.paper-mode').click();assert.equal(await page.locator('.paper-answer').count(),5);assert.match(await page.locator('#print-lesson').innerText(),/observation evidence/);
  await page.locator('#return-to-list').click();
  if(mobile)await page.locator('#grade-select').selectOption('Primary 4');else await page.locator('button[data-grade="Primary 4"]').click();
  assert.equal(await page.locator('#class-title').innerText(),'Primary 4');
  await page.locator('#subject-filter').selectOption('Mathematics');await page.locator('#term-filter').selectOption('2');assert.equal(await page.locator('.lesson-card').count(),11);
  await page.locator('[data-lesson="p4-t2-mathematics"]').click();await page.locator('#reader').waitFor({state:'visible'});assert.match(await page.locator('#reader-title').innerText(),/Fractions and mixed numbers/);
  assert.equal(await page.locator('.reader-section details').getAttribute('open'),null);
  await page.locator('.reader-section summary').click();assert.match(await page.locator('.reader-section details p').innerText(),/2\/3/);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'reader overflow '+width);
  if(width===390||width===1440){await page.evaluate(()=>window.scrollTo(0,0));await page.screenshot({path:out+'/curriculum-reader-'+width+'.png',fullPage:true});}
  await page.locator('#return-to-list').click();assert.equal(await page.locator('#term-filter').inputValue(),'2');
  await page.locator('#plan-term').selectOption('2');assert.equal(await page.locator('.week-item').count(),10);assert.match(await page.locator('#plan-summary').innerText(),/0 objectives still need linked lessons/);
  await page.locator('[data-week="6"] summary').click();await page.locator('[data-anchor="weekly-p4-t2-m-w6"]').click();assert.match(await page.locator('#reader-title').innerText(),/different denominators/);assert.ok(await page.locator('.teaching-visual').isVisible());assert.equal(await page.locator('.practice-list li').count(),3);await page.locator('.practice-list summary').first().click();assert.match(await page.locator('.practice-list details p').first().innerText(),/5\/6/);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  if(width===390||width===1440){await page.evaluate(()=>window.scrollTo(0,0));await page.screenshot({path:out+'/curriculum-extended-'+width+'.png',fullPage:true});}
  await page.locator('#mark-practised').click();assert.match(await page.locator('#reader-session-status').innerText(),/Marked practised/);
  await page.locator('#reader-next').click();assert.ok(await page.locator('#reader-title').isVisible());await page.locator('#return-to-list').click();assert.match(await page.locator('#session-count').innerText(),/1 of 20/);
  await page.locator('#open-review').click();assert.equal(await page.locator('.practice-list li').count(),20);assert.match(await page.locator('#reader-review').innerText(),/not a comprehensive term examination/);await page.locator('#return-to-list').click();

  // New independent digital assessment is distinct from the ten-question practice paper.
  await page.locator('#plan-subject').selectOption('Basic Digital Literacy');assert.match(await page.locator('#plan-summary').innerText(),/10 linked lessons/);
  await page.locator('#open-exam').click();assert.match(await page.locator('#reader-title').innerText(),/independent assessment draft/);assert.match(await page.locator('#reader-meta').innerText(),/20 suggested marks/);
  assert.equal(await page.locator('.assessment-list li').count(),5);assert.equal(await page.locator('.paper-answer').count(),0);
  await page.locator('.paper-mode').click();assert.equal(await page.locator('.paper-answer').count(),5);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'digital marking guide overflow');
  await page.emulateMedia({media:'print',reducedMotion:'reduce'});assert.equal(await page.locator('.paper-mode').isVisible(),false);assert.equal(await page.locator('.paper-answer').first().isVisible(),true);await page.emulateMedia({media:'screen',reducedMotion:'reduce'});
  if(width===390||width===1440)await page.screenshot({path:out+'/curriculum-independent-guide-'+width+'.png',fullPage:true});
  await page.locator('#return-to-list').click();await page.locator('#open-assessment').click();assert.equal(await page.locator('.assessment-list li').count(),10);await page.locator('#return-to-list').click();
  if(mobile)await page.locator('#grade-select').selectOption('JSS 2');else await page.locator('button[data-grade="JSS 2"]').click();
  await page.locator('#plan-subject').selectOption('Digital Technologies');
  assert.match(await page.locator('#plan-summary').innerText(),/10 linked lessons · 0 planned only/);
  await page.locator('#continue-plan').click();assert.match(await page.locator('#reader-title').innerText(),/Binary representation introduction/);
  assert.match(await page.locator('.teaching-visual figcaption').innerText(),/8 \+ 2 \+ 1 = 11/);
  await page.locator('#return-to-list').click();await page.locator('#open-exam').click();assert.equal(await page.locator('.assessment-list li').count(),5);
  await page.locator('.paper-mode').click();assert.equal(await page.locator('.paper-answer').count(),5);await page.locator('#return-to-list').click();

  await page.locator('#plan-subject').selectOption('Business Studies');await page.locator('#plan-term').selectOption('2');
  await page.locator('#continue-plan').click();assert.match(await page.locator('#reader-title').innerText(),/Trade documents/);
  assert.ok(await page.getByRole('heading',{name:'Classroom teaching plan'}).isVisible());await page.locator('#return-to-list').click();
  await page.locator('#open-exam').click();assert.match(await page.locator('#reader-meta').innerText(),/40 suggested marks/);await page.locator('#return-to-list').click();
  if(mobile)await page.locator('#grade-select').selectOption('SS 1');else await page.locator('button[data-grade="SS 1"]').click();

  await page.locator('#plan-subject').selectOption('Further Mathematics');
  assert.match(await page.locator('#plan-summary').innerText(),/10 linked lessons · 0 planned only/);
  await page.locator('#continue-plan').click();assert.match(await page.locator('#reader-title').innerText(),/Sets and logical statements/);
  assert.ok(await page.getByRole('heading',{name:'Classroom teaching plan'}).isVisible());
  assert.match(await page.locator('.teaching-visual figcaption').innerText(),/contains only 2/);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Further Mathematics overflow');
  await page.locator('#return-to-list').click();await page.locator('#open-exam').click();
  assert.match(await page.locator('#reader-meta').innerText(),/40 suggested marks/);assert.equal(await page.locator('.assessment-list li').count(),5);
  await page.locator('.paper-mode').click();assert.equal(await page.locator('.paper-answer').count(),5);
  assert.match(await page.locator('.paper-answer').first().innerText(),/8 marks/);await page.locator('#return-to-list').click();
  await page.locator('#subject-filter').selectOption('French');assert.equal(await page.locator('.lesson-card').count(),18);
  await page.locator('#plan-subject').selectOption('French');assert.match(await page.locator('#plan-summary').innerText(),/10 linked lessons · 0 planned only/);assert.equal(await page.locator('.week-item').count(),10);assert.equal(await page.locator('#open-assessment').isVisible(),true);assert.equal(await page.locator('#open-exam').isVisible(),true);assert.equal(await page.locator('#continue-plan-panel').isVisible(),true);await page.locator('.subject-extras summary').click();await page.locator('[data-subject-lesson]').first().click();assert.match(await page.locator('#reader-review').innerText(),/Shared grade-band starter/);await page.locator('#return-to-list').click();
  await page.locator('#plan-subject').selectOption('Physics');assert.match(await page.locator('#plan-summary').innerText(),/10 linked lessons · 0 planned only/);
  assert.equal(await page.locator('.week-item').count(),10);
  await page.locator('[data-week="1"] summary').click();await page.locator('[data-week="1"] [data-anchor]').click();assert.match(await page.locator('#reader-title').innerText(),/measurement/i);
  await page.locator('#reader-next').click();assert.match(await page.locator('#reader-title').innerText(),/^Apply:/);
  await page.locator('.practice-list summary').first().click();assert.ok((await page.locator('.practice-list details p').first().innerText()).length>10);
  await page.locator('#return-to-list').click();await page.locator('.practice-settings summary').click();await page.locator('#remember-practice').check();assert.match(await page.locator('#session-note').innerText(),/Remembered in this browser/);
  await page.locator('[data-week="2"] summary').click();await page.locator('[data-week="2"] [data-anchor]').click();await page.locator('#mark-practised').click();await page.locator('#return-to-list').click();assert.match(await page.locator('#session-count').innerText(),/1 of 10/);
  await page.reload({waitUntil:'networkidle'});assert.equal(await page.locator('#class-title').innerText(),'SS 1');await page.locator('#plan-subject').selectOption('Physics');assert.match(await page.locator('#session-count').innerText(),/1 of 10/);
  await page.locator('#open-assessment').click();assert.equal(await page.locator('.assessment-list li').count(),10);assert.equal(await page.locator('.paper-answer').count(),0);
  await page.locator('.paper-mode').click();assert.equal(await page.locator('.paper-answer').count(),10);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'answer guide overflow');
  await page.locator('#return-to-list').click();await page.locator('.practice-settings summary').click();await page.locator('#forget-practice').click();assert.match(await page.locator('#session-count').innerText(),/0 of 10/);
  await page.reload({waitUntil:'networkidle'});assert.match(await page.locator('#session-note').innerText(),/This visit only/);await page.locator('#plan-subject').selectOption('Physics');assert.match(await page.locator('#session-count').innerText(),/0 of 10/);
  await page.locator('#plan-subject').selectOption('core');
  await page.locator('#subject-filter').selectOption('all');await page.locator('#topic-search').fill('Binary');assert.ok(await page.locator('.lesson-card').count()>=1);
  await page.locator('#topic-search').fill('');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'catalogue overflow '+width);
  if(width===390||width===1440)await page.screenshot({path:out+'/curriculum-catalogue-'+width+'.png',fullPage:true});
  assert.deepEqual(errors,[]);await page.close();console.log('PASS: ten complete entrances and real curriculum filters/readers at '+width+' × '+height);
 }
}finally{await browser.close();}
