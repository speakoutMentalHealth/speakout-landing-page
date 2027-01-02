import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
const base=process.env.COMMUNITY_UI_BASE_URL||'http://127.0.0.1:8176';
const pages=['virtual-labs.html','education-departments.html','guided-study-studio.html','community-learning-centre.html','used-books-sharing.html','education-pathways.html','education-vision.html','campus-tertiary.html','learning-hub.html','talent-school-start.html'];
await mkdir('artifacts/community-ui-browser/connected-campus',{recursive:true});
const browser=await chromium.launch();
try{
 for(const width of [320,390,768,1440]){
  const ctx=await browser.newContext({viewport:{width,height:844},serviceWorkers:'block',reducedMotion:'reduce'});
  await ctx.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():r.abort());
  const page=await ctx.newPage();
  // The actual account implementation is exercised by the existing account-control fixtures.
  for(const path of pages){
   const res=await page.goto(base+'/'+path,{waitUntil:'domcontentloaded'});
   assert.equal(res.status(),200,path);
   assert.equal(await page.locator('h1').count(),1,path);
   assert.equal(await page.locator('[data-journey-path]').count(),1,path);
   const size=await page.evaluate(()=>({page:document.documentElement.scrollWidth,window:innerWidth}));
   assert.ok(size.page<=size.window+1,path+' width '+width+' overflow '+size.page);
   if(path==='virtual-labs.html'){
    await page.locator('.lab-card').first().waitFor();
    assert.equal(await page.locator('.lab-card').count(),4);
    assert.equal(await page.locator('.so-safety-note details').getAttribute('open'),null);
    assert.ok(await page.getByText('The circuit is virtual only.',{exact:false}).first().isVisible());
    const labY=await page.locator('.lab-card').first().evaluate(el=>el.getBoundingClientRect().top);
    assert.ok(labY<740,'lab catalogue below first screen '+labY);
   }
   if(path==='education-departments.html'){
    assert.equal(await page.locator('.department-title-link').count(),15);
    assert.equal(await page.locator('.department-title-link').first().getAttribute('href'),'structured-school.html');
    assert.equal(await page.locator('.edu-department-detail[open]').count(),0);
    await page.locator('#departmentSearch').fill('virtual');
    assert.ok(await page.locator('#labs').isVisible());
    await page.locator('#departmentReset').click();
    assert.equal(await page.locator('.department:visible').count(),15);
   }
   if(path==='learning-hub.html'){
    assert.equal(await page.locator('.so-primary-destinations a').count(),4);
    assert.equal(await page.locator('.so-primary-destinations a').first().getAttribute('href'),'structured-school.html');
    assert.equal(await page.locator('details.so-secondary-details[open]').count(),0);
    await page.locator('#course-pathways summary').click();
    assert.ok(await page.getByRole('link',{name:'Mental Health Awareness',exact:true}).isVisible());
    await page.locator('#course-pathways summary').click();
   }
   if(path==='talent-school-start.html'){
    assert.equal(await page.getByRole('link',{name:'Start free practice →'}).getAttribute('href'),'talent-study.html');
    assert.ok(await page.locator('#national-pathway').isVisible());
   }
   if(width===390){await page.evaluate(()=>window.scrollTo(0,0));await page.screenshot({path:'artifacts/community-ui-browser/connected-campus/'+path+'.png'});}
  }
  await page.goto(base+'/learning-hub.html#courses',{waitUntil:'domcontentloaded'});
  assert.ok(await page.locator('#courses').isVisible(),'old course bookmark must open the disclosure');
  await page.goto(base+'/virtual-labs.html',{waitUntil:'domcontentloaded'});
  await page.locator('.lab-entry-link').first().click();
  await page.waitForURL('**/virtual-lab-activity.html?lab=fractions');
  assert.ok(await page.locator('#workspace').isVisible(),'virtual lab still opens');
  await ctx.close();console.log('Passed '+pages.length+' public routes at '+width+'px');
 }
}finally{await browser.close();}
