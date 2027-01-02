import {approvedEntryFixture} from './fixtures/community-entry-approved.mjs';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
import {getWeeklyLesson} from '../js/community-curriculum-model.js';
import {PRACTICE_KEY} from '../js/community-practice-store.js';
const root=process.env.COMMUNITY_UI_BASE_URL||'http://127.0.0.1:8176';
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox']}:{})});
const pictures='artifacts/community-ui-browser';await mkdir(pictures,{recursive:true});
try{
 for(const width of [320,390,820,1440]){
  const page=await browser.newPage({viewport:{width,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>route.request().url().startsWith(root+'/')?route.continue():route.abort());
  await approvedEntryFixture(page);
  const check=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'horizontal overflow at '+width+' '+page.url());
  const button=name=>page.getByRole('button',{name,exact:true});
  const visit=async path=>{assert.equal((await page.goto(root+'/'+path))?.status(),200,path);await check();};
  await visit('index.html');await page.locator('.journey-home .pilot-primary').click();await page.waitForURL('**/community.html');
  assert.equal(await page.locator('.feature').count(),4);await check();
  if([390,1440].includes(width))await page.screenshot({path:pictures+'/signature-community-'+width+'.png'});
  await page.locator('.feature[href="school-without-walls.html"]').click();await page.waitForURL('**/school-without-walls.html');await check();
  assert.ok(await page.getByRole('link',{name:'Enroll as a student'}).isVisible());
  assert.ok(await page.getByRole('link',{name:'Sign in as a student'}).isVisible());
  await page.locator('.school-account-link').click();await page.waitForURL('**/structured-school.html');await check();
  assert.equal(await page.getByRole('heading',{name:'Begin your school journey',exact:true}).count(),1);
  assert.equal(await page.getByRole('heading',{name:'Open Learning',exact:true}).count(),0);
  // The historical source renderer still receives curriculum integrity regression coverage independently of the new entry route.
  await visit('community-curriculum.html');
  await page.locator('[data-community-entry="senior"][data-entry-session="approved"]').click();await page.waitForURL('**/community-school-senior.html');await check();
  await page.locator('[data-community-entry="ss-1"][data-entry-session="approved"]').click();await page.waitForURL('**/community-classroom.html#ss-1');
  await page.getByRole('heading',{name:'Welcome to SS 1!'}).waitFor();await check();
  if([390,1440].includes(width))await page.screenshot({path:pictures+'/signature-classroom-'+width+'.png'});
  await page.getByRole('button',{name:/General Mathematics/}).click();
  await button('Term 2').click();assert.equal(await page.locator('.learner-week').count(),10);await check();
  await page.locator('.learner-week').nth(1).click();
  assert.equal(await page.locator('#classroom-heading').innerText(),getWeeklyLesson('SS 1',2,2,'M').title);
  assert.equal(await page.locator('.signature-outline-button').count(),10);
  assert.equal(await page.locator('.signature-outline').evaluate(e=>e.open),width>=950);
  assert.equal(await page.locator('.signature-outline-button[aria-current]').count(),1);await check();
  assert.equal(await page.locator('.signature-step').count(),4);
  if([390,1440].includes(width))await page.screenshot({path:pictures+'/signature-player-'+width+'.png'});
  await button('Next: see an example →').click();assert.equal(await page.locator('.learner-steps [aria-current]').innerText(),'Example');
  await page.locator('.signature-notes summary').click();
  await page.getByRole('textbox',{name:'Study notes for this lesson'}).fill('Synthetic study note');
  await button('Try it').click();assert.equal(await page.locator('.learner-steps [aria-current]').innerText(),'Try it');
  await page.locator('.signature-notes summary').click();
  assert.equal(await page.getByRole('textbox',{name:'Study notes for this lesson'}).inputValue(),'Synthetic study note');
  await button('Clear these notes').click();assert.equal(await page.getByRole('textbox',{name:'Study notes for this lesson'}).inputValue(),'');
  await button('Finish').click();await button('I have practised this lesson').click();assert.match(await page.locator('.learner-progress-label').innerText(),/1 of 10 practised/);
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),PRACTICE_KEY),null);
  if(width<950)await page.locator('.signature-outline summary').click();
  await page.locator('.signature-outline-button').nth(2).click();
  assert.equal(await page.locator('#classroom-heading').innerText(),getWeeklyLesson('SS 1',2,3,'M').title);await check();
  await button('← Lessons').click();await button('← Subjects').click();await check();
  for(const path of ['community-skills.html','community-school-partners.html','community-digital-inclusion.html','campus-tertiary.html'])await visit(path);
  assert.deepEqual(errors,[]);await page.close();console.log('PASS signature community-to-course flow at '+width+'px');
 }
}finally{await browser.close();}
