import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const root=process.env.COMMUNITY_UI_BASE_URL||'http://127.0.0.1:8176';
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox']}:{})});
try{
 for(const width of [390,1440]){
  const page=await browser.newPage({viewport:{width,height:850}});
  await page.route('https://**/*',route=>route.abort());
  async function open(path){await page.goto(root+'/'+path,{waitUntil:'domcontentloaded'});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),path+' overflow at '+width);}
  await open('learning-hub.html');
  const nav=()=>page.getByRole('navigation',{name:'Learning department navigation'});
  await nav().getByRole('link',{name:'Curriculum',exact:true}).click();
  await page.waitForURL('**/community-curriculum.html');
  await page.locator('#guided-entry').waitFor({state:'visible'});
  assert.equal(await page.locator('.learner-grade-group a').count(),15);
  assert.equal(await page.locator('#catalogue').isVisible(),false);
  assert.equal(await nav().getByRole('link',{name:'Curriculum',exact:true}).getAttribute('aria-current'),'page');
  await nav().getByRole('link',{name:'Virtual labs',exact:true}).click();
  await page.waitForURL('**/virtual-labs.html');
  const campus=page.getByRole('navigation',{name:'Education campus navigation'});
  assert.equal(await campus.getByRole('link',{name:'Virtual labs',exact:true}).getAttribute('aria-current'),'page');
  for(const name of ['Learning hub','Curriculum','Learning centres','Community home'])assert.equal(await campus.getByRole('link',{name,exact:true}).count(),1,name);
  await campus.getByRole('link',{name:'Skills & courses',exact:true}).click();
  await page.waitForURL('**/pages/academy.html');
  assert.equal(await nav().getByRole('link',{name:'Skills & courses',exact:true}).getAttribute('aria-current'),'page');
  assert.equal(await page.locator('.so-mobile-actions').count(),0);
  await nav().getByRole('link',{name:'Resource shelf',exact:true}).click();
  await page.waitForURL('**/learning-resources.html');
  assert.equal(await page.locator('.so-hub-cards a').count(),16);
  await page.getByRole('link',{name:/Fraction market/}).click();
  await page.waitForURL('**/learning-resources/so-res-academy-fraction-market-v1.html');
  assert.match(await page.locator('h1').innerText(),/Fraction market/);
  assert.ok(await page.locator('article details').count()>0); 
  await page.close();
  console.log('PASS learning hub, curriculum, campus, Academy, resource shelf at '+width);
 }
}finally{await browser.close();}
