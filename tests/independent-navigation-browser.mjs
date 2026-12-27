// Exercise the standalone public routes with a real browser without connecting to live accounts.
import assert from 'node:assert/strict';
import {mkdir, readdir} from 'node:fs/promises';
import {chromium} from 'playwright';

const base=process.env.COMMUNITY_UI_BASE_URL||'http://127.0.0.1:8176';
const out='artifacts/community-ui-browser/independent-pages';
const departments=['reception','academy','library','children','wellbeing','welfare','media','events','contribution','recreation'];
const publicPages=(await readdir('pages')).filter(file=>/^(program-|about-story|schools-journey|research-evidence|partners-opportunities|volunteer-roles|impact-(dashboard|reports)|donate-(payment|sponsorship)|academy-(courses|instructor)|news-(stories|instagram)|resources-(browse|downloads|safeguarding))/.test(file));
await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true});
try{
  for(const width of [390,1440]){
    const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
    // Third-party analytics, embeds and authentication must not run in this test.
    await context.route('**/*',route=>route.request().url().startsWith(base+'/')?route.continue():route.abort());
    const page=await context.newPage();
    const checked=new Set();
    async function visit(path){
      const response=await page.goto(base+'/'+path,{waitUntil:'domcontentloaded'});
      assert.equal(response?.status(),200,path);
      assert.equal(await page.locator('main h1').count(),1,path);
      assert.ok(await page.locator('main h1').isVisible(),path+' missing visible heading');
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),path+' horizontal overflow at '+width);
      checked.add(path);
    }
    await visit('index.html');
    assert.equal(await page.locator('.journey-path-card').count(),6);
    await page.waitForFunction(()=>{const img=document.querySelector('.journey-hero-art img');return img?.complete&&img.naturalWidth>0;},null,{timeout:15000});
    assert.ok(await page.locator('.journey-hero-art img').evaluate(img=>img.naturalWidth>0));
    assert.equal(await page.locator('.so-mobile-actions').isVisible(),false);
    assert.match(await page.locator('.journey-home .hero-copy').innerText(),/SpeakOut Mental Health Outreach/);
    await page.locator('.journey-home .pilot-primary').click();
    await page.waitForURL('**/community.html');
    await page.locator('.foot a[href="ecosystem.html"]').click();
    await page.waitForURL('**/ecosystem.html');
    assert.equal(await page.locator('.journey-directory-group').count(),5);
    await page.locator('.journey-directory-next a[href="community-departments.html"]').click();
    await page.waitForURL('**/community-departments.html');
    await page.locator('#department-search').fill('academy');
    assert.equal(await page.locator('[data-department]:visible').count(),1);
    await page.locator('#department-academy .department-entrance').click();
    await page.waitForURL('**/school-without-walls.html');
    await page.locator('[data-journey-path] a[href="community.html"]').click();
    await page.waitForURL('**/community.html');
    await page.locator('.feature[href="library-welcome.html"]').click();
    await page.waitForURL('**/library-welcome.html');
    await page.locator('[data-journey-path] a[href="community.html"]').click();
    await page.waitForURL('**/community.html');
    await page.locator('.feature[href="mindcheck-community.html"]').click();
    await page.waitForURL('**/mindcheck-community.html');
    await visit('community.html');
    await page.locator('[data-nav="departments"]:visible').click();
    await page.waitForURL('**/community-departments.html');
    assert.equal(await page.locator('[data-department]').count(),10);
    for(const department of departments){
      await visit('entrances/'+department+'.html');
      for(const [suffix,selector,count] of [['resources','.resource-card',6],['activity','.station-card',3],['related','.related-card',3]]){
        await page.locator('.entrance-jumps a[href="'+department+'-'+suffix+'.html"]').click();
        await page.waitForURL('**/'+department+'-'+suffix+'.html');
        assert.equal(await page.locator(selector).count(),count,department+' '+suffix);
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),department+' '+suffix+' overflows');
        checked.add('entrances/'+department+'-'+suffix+'.html');
        if(suffix==='activity'){
          await page.locator('.station-card').first().locator('[data-correct="true"]').click();
          assert.match(await page.locator('.station-status').innerText(),/1 of 3/);
          await page.locator('.reset-station').click();
          assert.match(await page.locator('.station-status').innerText(),/0 of 3/);
        }
      }
    }
    for(const path of ['community-departments.html','community-campus.html','community-account.html','ecosystem.html','pages/programs.html',...publicPages.map(f=>'pages/'+f)])await visit(path);
    await page.goto(base+'/community.html#department-academy');
    await page.waitForURL('**/entrances/academy.html');
    await page.goto(base+'/entrances/academy.html#department-toolkit');
    await page.waitForURL('**/entrances/academy-resources.html');
    await page.goto(base+'/pages/programs.html#school-clubs');
    await page.waitForURL('**/pages/program-school-clubs.html');
    for(const path of ['index.html','community-departments.html','entrances/academy-resources.html','pages/programs.html','ecosystem.html']){
      await visit(path);
      await page.locator('img:visible').evaluateAll(images=>Promise.race([Promise.all(images.filter(img=>img.getBoundingClientRect().top<innerHeight).map(img=>{img.loading='eager';return img.decode().catch(()=>{});})),new Promise(resolve=>setTimeout(resolve,2000))]));
      await page.screenshot({path:out+'/'+path.replaceAll('/','-').replace('.html','')+'-'+width+'.png'});
    }
    await context.close();
    console.log('PASS: '+checked.size+' real public routes at '+width+'px, legacy links and interactive activities');
  }
}finally{await browser.close();}
