// Browser acceptance for the public Community hub; no backend, member accounts or data.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const base=process.env.COMMUNITY_UI_BASE_URL||'http://127.0.0.1:8176';
const out='artifacts/community-ui-browser';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true});
try{
 for(const [width,height] of [[1440,1000],[1024,768],[820,1100],[390,844],[320,780]]){
  const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1});
  await page.emulateMedia({reducedMotion:'reduce'});
  // Public UI tests never connect to production Firebase.
  await page.route("https://**/*",route=>route.abort());
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(base+'/community.html',{waitUntil:'networkidle'});
  await page.locator('h1').waitFor();
  assert.equal(await page.locator('[data-department]').count(),10);
  const metrics=await page.evaluate(()=>({page:document.documentElement.scrollWidth,viewport:innerWidth,broken:[...document.images].filter(x=>x.complete&&!x.naturalWidth).map(x=>x.getAttribute('src'))}));
  assert.ok(metrics.page<=metrics.viewport,`Horizontal overflow at ${width}: ${metrics.page}`);
  assert.deepEqual(metrics.broken,[]);
  assert.deepEqual(errors,[]);
  await page.screenshot({path:`${out}/community-${width}.png`});
  await page.locator('#department-search').fill('academy');
  assert.equal(await page.locator('[data-department]:visible').count(),1);
  assert.ok(await page.locator('#department-academy').isVisible());
  await page.locator('[data-filter="care"]').click();
  assert.ok(await page.locator('#empty-results').isVisible());
  await page.locator('#reset-filters').click();
  assert.equal(await page.locator('[data-department]:visible').count(),10);
  await page.locator('[data-filter="learning"]').click();
  assert.equal(await page.locator('[data-department]:visible').count(),3);
  await page.locator('#low-data').click();
  assert.equal(await page.locator('#low-data').getAttribute('aria-pressed'),'true');
  assert.equal(await page.locator('.hero-visual').isVisible(),false);
  await page.locator('#low-data').click();
  assert.ok(await page.locator('.hero-visual').isVisible());
  await page.locator('.feature[href="entrances/wellbeing.html"]').click();
  await page.waitForURL('**/entrances/wellbeing.html');
  assert.match(await page.locator('h1').innerText(),/Space to breathe/);
  await page.goBack({waitUntil:'networkidle'});
  await page.locator('.campus-grid a[href="#department-wellbeing"]').click();
  await page.waitForFunction(()=>location.hash==='#department-wellbeing');
  await page.locator('#department-wellbeing').waitFor({state:'visible'});
  await page.waitForFunction(()=>document.querySelector('#department-wellbeing details').open);
  assert.equal(await page.locator('#department-wellbeing .service-link').getAttribute('href'),'https://mindcheck.speakoutmentalhealth.org/');
  assert.match(await page.locator('#department-wellbeing .service-link').innerText(),/Visit MindCheck/);
  const department=page.locator('#department-wellbeing');
  // Capture the actual expanded card, not an intermediate smooth-scroll frame.
  await department.scrollIntoViewIfNeeded();
  await page.waitForFunction(()=>{
    const rect=document.querySelector('#department-wellbeing').getBoundingClientRect();
    return rect.top<innerHeight-130&&rect.bottom>100;
  });
  await page.screenshot({path:`${out}/department-${width}.png`});
  await department.screenshot({path:`${out}/department-card-${width}.png`});
  await page.locator('#department-wellbeing a[href="#department-welfare"]').click();
  await page.waitForFunction(()=>location.hash==='#department-welfare'&&document.querySelector('#department-welfare details').open);
  assert.ok(await page.locator('#department-welfare').isVisible());
  assert.equal(await page.locator('#department-welfare .service-link').getAttribute('href'),'pages/contact.html');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.close();
  console.log(`PASS: ${width} × ${height} responsive navigation, directory search, filters and low-data mode`);
 }
 // Exercise the actual existing account-control script with isolated, synthetic auth.
 const authPage=await browser.newPage({viewport:{width:390,height:844}});
 await authPage.route('**/js/firebase-config.js',route=>route.fulfill({contentType:'text/javascript',body:'export const auth={};'}));
 await authPage.route('**/js/account-session.js',route=>route.fulfill({contentType:'text/javascript',body:'export const loginUrl="/auth.html";export async function logoutSession(){window.testLogout=true;}'}));
 await authPage.route('https://www.gstatic.com/firebasejs/**/firebase-auth.js',route=>route.fulfill({contentType:'text/javascript',headers:{'Access-Control-Allow-Origin':'*'},body:'export function onAuthStateChanged(a,callback){window.testAuthState=callback;callback(null);}'}));
 await authPage.goto(base+'/community.html',{waitUntil:'networkidle'});
 await authPage.locator('.speakout-account a').waitFor();
 assert.ok(await authPage.locator('.speakout-account a').isVisible());
 assert.equal(await authPage.locator('.account-fallback').isVisible(),false);
 await authPage.evaluate(()=>window.testAuthState({uid:'synthetic-test-only'}));
 assert.ok(await authPage.locator('.speakout-account button').isVisible());
 assert.equal(await authPage.locator('.speakout-account a').isVisible(),false);
 assert.equal(await authPage.locator('#account [data-account-login]:visible').count(),0);
 await authPage.locator('.speakout-account button').click();
 assert.equal(await authPage.evaluate(()=>window.testLogout),true);
 await authPage.close();
 console.log('PASS: existing account controls switch between login and logout using synthetic auth, with no production connection');
 const noJS=await browser.newContext({javaScriptEnabled:false});
 const fallback=await noJS.newPage();
 await fallback.goto(base+'/community.html');
 assert.equal(await fallback.locator('[data-department]:visible').count(),10);
 assert.ok(await fallback.locator('#department-academy .service-link').isVisible());
 assert.equal(await fallback.locator('#department-academy .service-link').getAttribute('href'),'school-without-walls.html');
 assert.ok(await fallback.locator('#department-academy a[href="pages/academy-native-catalogue.html"]').isVisible());
 await noJS.close();
 console.log('PASS: directory and existing service links remain usable without JavaScript');
}finally{await browser.close();}
