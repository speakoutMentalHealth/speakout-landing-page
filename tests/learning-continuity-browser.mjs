import {approvedEntryFixture} from './fixtures/community-entry-approved.mjs';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const root=process.env.COMMUNITY_UI_BASE_URL||'http://127.0.0.1:8176';
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox']}:{})});
try{
 for(const width of [320,390,1440]){
  const page=await browser.newPage({viewport:{width,height:850}});
  await page.route('https://**/*',route=>route.abort());
  await approvedEntryFixture(page);
  async function open(path){await page.goto(root+'/'+path,{waitUntil:'domcontentloaded'});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),path+' overflow at '+width);}
  await open('learning-hub.html');
  const nav=()=>page.getByRole('navigation',{name:'Learning department navigation'});
  const campus=()=>page.getByRole('navigation',{name:'Education campus navigation'});
  await nav().getByRole('link',{name:'School campus',exact:true}).click();
  await page.waitForURL('**/school-without-walls.html');
  assert.equal(await page.locator('.campus-destinations a').count(),6);
  assert.equal(await nav().getByRole('link',{name:'School campus',exact:true}).getAttribute('aria-current'),'page');
  assert.equal(await nav().getByRole('link',{name:'Curriculum',exact:true}).count(),0);
  await campus().getByRole('link',{name:'Classrooms',exact:true}).click();
  await page.waitForURL('**/structured-school.html');
  await page.getByRole('heading',{name:'Begin your school journey',exact:true}).waitFor();
  assert.equal(await page.getByRole('button',{name:'Open my school account',exact:true}).count(),1);
  assert.equal(await page.getByRole('heading',{name:'Open Learning',exact:true}).count(),0);
  assert.equal(await page.getByRole('link',{name:'Community Library',exact:true}).getAttribute('href'),'library-welcome.html');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'school admission overflow at '+width);
  // Validate the retained legacy renderer independently until the cutover retires it.
  await open('community-curriculum.html');
  await page.locator('#guided-entry').waitFor({state:'visible'});
  assert.equal(await page.locator('.school-wing-grid a').count(),4);
  assert.equal(await page.locator('#catalogue').isVisible(),false);
  assert.equal(await campus().getByRole('link',{name:'Classrooms',exact:true}).getAttribute('aria-current'),'page');
  await page.locator('[data-community-entry="primary"][data-entry-session="approved"]').click();
  await page.waitForURL('**/community-school-primary.html');
  assert.equal(await campus().getByRole('link',{name:'Classrooms',exact:true}).count(),1);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'primary overflow at '+width);
  await campus().getByRole('link',{name:'Virtual labs',exact:true}).click();
  await page.waitForURL('**/virtual-labs.html');
  assert.equal(await campus().getByRole('link',{name:'Virtual labs',exact:true}).getAttribute('aria-current'),'page');
  assert.equal(await campus().getByRole('link',{name:'Classrooms',exact:true}).count(),1);
  await nav().locator('summary').click();
  await nav().getByRole('link',{name:'Skills & courses',exact:true}).click();
  await page.waitForURL('**/pages/academy.html');
  assert.equal(await page.locator('.so-mobile-actions').count(),0);
  await nav().locator('summary').click();
  assert.equal(await nav().getByRole('link',{name:'Skills & courses',exact:true}).getAttribute('aria-current'),'page');
  await nav().getByRole('link',{name:'Resource shelf',exact:true}).click();
  await page.waitForURL('**/learning-resources.html');
  assert.equal(await page.locator('.so-hub-cards a').count(),16);
  await page.getByRole('link',{name:/Fraction market/}).click();
  await page.waitForURL('**/learning-resources/so-res-academy-fraction-market-v1.html');
  assert.match(await page.locator('h1').innerText(),/Fraction market/);
  assert.ok(await page.locator('article details').count()>0); 
  await page.goto(root+'/digital-school.html',{waitUntil:'domcontentloaded'});
  await page.waitForURL('**/community-curriculum.html');
  await page.goto(root+'/digital-school.html#ng-primary',{waitUntil:'domcontentloaded'});
  await page.waitForURL('**/digital-classroom.html?framework=ng&stage=ng-primary');
  await open('education-pathways.html');
  assert.equal(await page.locator('.app-route-grid article').count(),12);
  assert.equal(await page.locator('.app-route-grid a').count(),0);
  await page.getByRole('link',{name:'Read the Nigerian curriculum guide →'}).click();
  await page.waitForURL('**/national-curriculum.html#nationalGroups');
  await page.locator('#nationalGroups article').first().waitFor();
  assert.equal(await page.locator('#nationalGroups article').count(),4);
  await page.close();
  console.log('PASS learning hub, curriculum, campus, Academy, resource shelf at '+width);
 }
}finally{await browser.close();}
