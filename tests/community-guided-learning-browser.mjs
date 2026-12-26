import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
import {GRADES,gradeSlug,LESSONS,getWeeklyLesson} from '../js/community-curriculum-model.js';
import {PRACTICE_KEY} from '../js/community-practice-store.js';
const root=process.env.COMMUNITY_UI_BASE_URL||'http://127.0.0.1:8176';
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox']}:{})});
const pictures='artifacts/community-ui-browser';
await mkdir(pictures,{recursive:true});
async function layout(page,width){assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'horizontal overflow at '+width);}
try{
 assert.equal(GRADES.length,15);assert.equal(LESSONS.length,9422);
 for(const width of [320,390,820,1440]){
  const page=await browser.newPage({viewport:{width,height:850},serviceWorkers:'block'});const errors=[];let prematureLoad=false;
  page.on('pageerror',e=>errors.push(e.message));page.on('request',req=>{if(req.url().includes('community-curriculum-model.js'))prematureLoad=true;});
  await page.route('https://**/*',route=>route.abort());
  const button=name=>page.getByRole('button',{name,exact:true});
  await page.goto(root+'/community-curriculum.html');
  assert.equal(await page.locator('.school-wing-grid a').count(),4);
  assert.ok(await page.locator('.school-hall-photo').evaluate(img=>img.complete&&img.naturalWidth>0),'school corridor loaded');
  assert.equal(await page.locator('#catalogue').isVisible(),false);
  assert.equal(prematureLoad,false,'class picker must not request the full catalogue');
  await layout(page,width);if([390,1440].includes(width))await page.screenshot({path:pictures+'/guided-entry-'+width+'.png'});
  await page.getByRole('link',{name:'Primary',exact:true}).click();
  await page.waitForURL('**/community-school-primary.html');
  assert.equal(await page.locator('.school-class-grid a').count(),6);
  assert.equal(prematureLoad,false,'school wings do not request the full catalogue');
  await layout(page,width);if([390,1440].includes(width))await page.screenshot({path:pictures+'/school-wing-'+width+'.png',fullPage:true});
  await page.getByRole('link',{name:'Primary 1',exact:true}).click();
  await page.waitForURL('**/community-classroom.html#primary-1');
  await page.getByRole('heading',{name:'Welcome to Primary 1!'}).waitFor();
  assert.equal(await page.getByRole('navigation',{name:'Learning department navigation'}).count(),1);
  assert.equal(await page.getByRole('navigation',{name:'Classroom navigation'}).getByRole('link',{name:/All classes/}).count(),1);
  assert.equal(await page.locator('#classroom-wing-return').getAttribute('href'),'community-school-primary.html');
  assert.equal(await page.locator('.school-classroom-hero .school-room-photo').getAttribute('data-wing'),'primary');
  await layout(page,width);if([390,1440].includes(width))await page.screenshot({path:pictures+'/guided-class-'+width+'.png'});
  await button('Start my first lesson →').click();
  assert.equal(await page.locator('#classroom-heading').innerText(),'Count sets to twenty');
  assert.equal(await page.locator('.learner-steps [aria-current]').innerText(),'Learn');
  await button('Next: see an example →').click();assert.equal(await page.locator('.learner-steps [aria-current]').innerText(),'Example');
  await page.goBack();assert.equal(await page.locator('.learner-steps [aria-current]').innerText(),'Learn');
  await button('Next: see an example →').click();await button('Next: try it yourself →').click();
  assert.equal(await page.locator('.learner-dots span').count(),20);
  await button('10').click();assert.match(await page.locator('.learner-feedback').innerText(),/Try again/);
  await button('20').click();assert.match(await page.locator('.learner-feedback').innerText(),/Well done/);
  const detail=page.locator('.learner-check details').first();assert.equal(await detail.locator('p').isVisible(),false);
  await detail.locator('summary').click();assert.equal(await detail.locator('p').isVisible(),true);
  await layout(page,width);if([390,1440].includes(width))await page.screenshot({path:pictures+'/guided-lesson-'+width+'.png',fullPage:true});
  await button('Next: finish lesson →').click();await button('I have practised this lesson').click();
  assert.match(await page.locator('.learner-progress-label').innerText(),/1 of 10 practised/);
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),PRACTICE_KEY),null);
  await button('Next lesson →').click();assert.equal(await page.locator('#classroom-heading').innerText(),getWeeklyLesson('Primary 1',1,2,'M').title);
  await button('← Lessons').click();await button('← Subjects').click();
  await page.getByRole('button',{name:/English Studies/}).click();await button('Term 2').click();
  assert.equal(await page.locator('.learner-week').count(),10);
  await button('← Subjects').click();await page.getByRole('button',{name:/One Nigerian language/}).click();
  await page.getByRole('heading',{name:'Choose your learning pathway'}).waitFor();
  assert.equal(await page.locator('.learner-subject').count(),3);
  await button('Yoruba →').click();await button('Start learning →').click();
  for(const name of ['Next: see an example →','Next: try it yourself →','Next: finish lesson →','I have practised this lesson'])await button(name).click();
  await page.locator('#classroom-settings summary').click();await page.locator('#classroom-remember').check();
  const stored=JSON.parse(await page.evaluate(key=>localStorage.getItem(key),PRACTICE_KEY));
  assert.deepEqual(stored.ids,[getWeeklyLesson('Primary 1',1,1,'M').id]);
  assert.doesNotMatch(page.url()+JSON.stringify(await page.evaluate(()=>history.state)),/yoruba/i);
  await page.reload();await page.getByRole('heading',{name:'Welcome to Primary 1!'}).waitFor();await button('Continue learning →').click();
  assert.equal(await page.locator('#classroom-heading').innerText(),getWeeklyLesson('Primary 1',1,2,'M').title);
  await page.locator('#classroom-settings summary').click();await button('Clear remembered progress').click();
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),PRACTICE_KEY),null);
  await page.goto(root+'/community-curriculum.html#primary-1');await page.locator('#studio').waitFor({state:'visible'});
  assert.match(await page.locator('#lesson-count').innerText(),/9,?422/);
  assert.match(await page.locator('#guided-class-link').getAttribute('href'),/#primary-1$/);
  assert.deepEqual(errors,[]);await page.close();console.log('PASS guided learner path, interactive example, private progress, legacy catalogue at '+width+'px');
 }
 const page=await browser.newPage({viewport:{width:390,height:850},serviceWorkers:'block'});await page.route('https://**/*',route=>route.abort());
 const wings=[['Nursery','nursery',3],['Primary','primary',6],['Junior Secondary','junior',3],['Senior Secondary','senior',3]];
 const seen=[];
 for(const [label,wing,count] of wings){await page.goto(root+'/community-curriculum.html');await page.getByRole('link',{name:label,exact:true}).click();await page.waitForURL('**/community-school-'+wing+'.html');
  assert.equal(await page.locator('.school-class-grid a').count(),count);await layout(page,390);
  assert.equal(await page.locator('.school-wing-hero .school-room-photo').getAttribute('data-wing'),wing);
  for(const door of await page.locator('.school-class-grid a').all())seen.push(await door.getAttribute('href'));
  await page.getByRole('link',{name:'← All classes',exact:true}).click();await page.waitForURL('**/community-curriculum.html');
 }
 assert.deepEqual(seen,GRADES.map(grade=>'community-classroom.html#'+gradeSlug(grade)));
 // Every door opens a real classroom with its matching way back and working first lesson.
 for(const grade of GRADES){const wing=grade.startsWith('Nursery')?'nursery':grade.startsWith('Primary')?'primary':grade.startsWith('JSS')?'junior':'senior';await page.goto(root+'/community-school-'+wing+'.html');await page.getByRole('link',{name:grade,exact:true}).click();await page.waitForURL('**/community-classroom.html#'+gradeSlug(grade));await page.getByRole('heading',{name:'Welcome to '+grade+'!'}).waitFor();assert.equal(await page.locator('#classroom-wing-return').getAttribute('href'),'community-school-'+wing+'.html');assert.equal(await page.locator('.school-classroom-hero .school-room-photo').getAttribute('data-wing'),wing);await page.getByRole('button',{name:'Start my first lesson →'}).click();assert.equal(await page.locator('#classroom-heading').innerText(),getWeeklyLesson(grade,1,1,'M').title);await layout(page,390);}
 await page.goto(root+'/community-classroom.html#unknown');await page.getByRole('link',{name:'Choose a class →'}).waitFor();
 console.log('PASS all 15 grade entrances and unknown grade fallback');
}finally{await browser.close();}
