// Isolated, synthetic fixtures only: no production account, feed, case or application requests.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile,mkdir} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
const {chromium}=createRequire(import.meta.url)('playwright');
const root=resolve(new URL('..',import.meta.url).pathname),out=resolve(root,'artifacts/community-participation-browser');
await mkdir(out,{recursive:true});
const prod='https://speakoutmentalhealth.org',stage='https://speakout-portal-staging.web.app',prodApi='https://speakout-platform-api.speakout-platform-api.workers.dev/v1/community/news',stageApi='https://speakout-platform-api-staging.speakout-platform-api.workers.dev/v1/community/news';
const pages=['events','contribution','welfare'];
const paths=new Set([...pages.map(x=>'/community-'+x+'.html'),'/css/pages/community-app.css','/css/pages/community-participation.css','/css/account-controls.css','/js/account-controls.js','/js/community-participation-model.js','/js/community-events-web.js','/images/logo.png','/images/community.webp','/images/school-club.webp','/images/community-mindcheck.webp']);
const types={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.png':'image/png','.webp':'image/webp'};
const item=(id,other={})=>({id,title:'Synthetic outreach '+id,status:'published',category:'event',description:'Synthetic community announcement',date:'2026-12-23',location:'Sample venue',hasArticle:true,...other});
const fixture={schemaVersion:1,truncated:false,items:[item('a'),item('b',{title:'Synthetic school workshop',category:'school',date:'2027-01-03'}),item('escaped',{title:'<img src=x onerror=alert(1)>',url:'https://unsafe.test/',hasArticle:false}),item('hidden',{status:'hidden'}),item('draft',{status:'draft'}),item('bad?uid=x')]};
const sdk='https://www.gstatic.com/firebasejs/12.14.0/firebase-auth.js';
let requests=[],metrics=0,mode='success';
const browser=await chromium.launch({headless:true,args:['--no-sandbox'],executablePath:process.env.PWA_CHROMIUM_PATH||undefined});
try{
 const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,serviceWorkers:'block'});
 async function intercept(route){
  const request=route.request(),url=new URL(request.url());
  if([prodApi,stageApi].includes(url.href)){
   requests.push(url.href);assert.equal(request.method(),'GET');assert.equal(request.headers().authorization,undefined);assert.equal(request.headers().cookie,undefined);assert.equal(request.postData(),null);
   const headers={'Access-Control-Allow-Origin':url.href===stageApi?stage:prod,'Content-Type':'application/json','Cache-Control':'no-store'};
   if(mode==='delayed')await new Promise(r=>setTimeout(r,700));
   await route.fulfill({status:mode==='error'?503:200,headers,body:JSON.stringify(mode==='error'?{error:'unavailable'}:mode==='empty'?{schemaVersion:1,items:[],truncated:false}:fixture)}).catch(e=>{if(mode!=='delayed')throw e;});return;
  }
  if(url.href===sdk){await route.fulfill({contentType:'application/javascript',headers:{'Access-Control-Allow-Origin':'*'},body:'export function onAuthStateChanged(auth,callback){queueMicrotask(()=>callback(auth.currentUser));return ()=>{};}'});return;}
  if([stage,prod].includes(url.origin)&&url.pathname==='/js/firebase-config.js'){await route.fulfill({contentType:'application/javascript',body:'export const auth={currentUser:{uid:"synthetic",getIdTokenResult:async()=>({authTime:new Date().toISOString(),token:"synthetic"})}};'});return;}
  if([stage,prod].includes(url.origin)&&url.pathname==='/js/account-session.js'){await route.fulfill({contentType:'application/javascript',body:'export const loginUrl="/auth.html"; export async function logoutSession(){}'});return;}
  if([stage,prod].includes(url.origin)&&url.pathname==='/js/learner-appearance.js'){await route.fulfill({contentType:'application/javascript',body:'export function enhanceAppearance(){}'});return;}
  if([stage,prod].includes(url.origin)&&url.pathname==='/js/sign-in-metrics.js'){metrics++;await route.fulfill({contentType:'application/javascript',body:'export function recordSignIn(){}'});return;}
  if([stage,prod].includes(url.origin)&&paths.has(url.pathname)){try{await route.fulfill({contentType:types[extname(url.pathname)],body:await readFile(resolve(root,url.pathname.slice(1)))});}catch{await route.abort();}return;}
  await route.abort();
 }
 await context.route('**/*',intercept);
 const page=await context.newPage();
 for(const department of pages){
  await page.goto(prod+'/community-'+department+'.html',{waitUntil:'networkidle'});
  await page.getByRole('button',{name:'Logout',exact:true}).waitFor();assert.equal(requests.length,0);assert.equal(metrics,0);
  for(const width of [320,390,768,1440]){
   await page.setViewportSize({width,height:900});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),department+' width '+width);
   if(width===390||width===1440)await page.screenshot({path:resolve(out,department+'-'+width+'.png'),fullPage:true});
  }
  if(department==='contribution')assert.equal(await page.locator('.path-card').count(),6);
  if(department==='welfare'){assert.equal(await page.locator('.path-card').count(),5);assert.equal(await page.locator('input,form').count(),0);assert.equal(await page.locator('[data-participation-link="mindcheck"]').getAttribute('href'),'mindcheck-community.html');}
 }
 await page.goto(prod+'/community-events.html',{waitUntil:'domcontentloaded'});await page.locator('#load-news').waitFor();
 mode='error';await page.locator('#load-news').click();await page.getByRole('button',{name:'Retry feed'}).waitFor();assert.match(await page.locator('#news-status').textContent(),/could not be loaded/);
 mode='success';await page.locator('#load-news').click();await page.locator('#news-filters').waitFor({state:'visible'});assert.equal(await page.locator('.news-card').count(),3);
 assert.equal(await page.locator('.news-card img').count(),0);assert.equal(await page.locator('.news-card').filter({hasText:'<img src=x onerror=alert(1)>'}).count(),1);assert.equal(await page.locator('.news-card[href*="unsafe.test"],.news-card[href*="draft"],.news-card[href*="hidden"]').count(),0);
 await page.locator('#news-category').selectOption('school');assert.equal(await page.locator('.news-card').count(),1);assert.equal(await page.locator('.news-card').first().getAttribute('href'),prod+'/pages/article.html?id=b');
 await page.locator('#news-month').selectOption('2026-12');assert.match(await page.locator('#news-status').textContent(),/No results/);await page.locator('#reset-news').click();assert.equal(await page.locator('.news-card').count(),3);
 await page.locator('#news-search').fill('sample venue');assert.equal(await page.locator('.news-card').count(),3);await page.locator('#news-search').fill('no-match');assert.match(await page.locator('#news-status').textContent(),/No results/);await page.locator('#reset-news').click();
 for(const width of [320,390,768,1440]){await page.setViewportSize({width,height:900});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Results width '+width);if(width===390||width===1440)await page.screenshot({path:resolve(out,'synthetic-events-'+width+'.png'),fullPage:true});}
 await page.locator('#close-news').click();assert.equal(await page.locator('.news-card').count(),0);mode='delayed';await page.locator('#load-news').click();await page.locator('#close-news').click();await page.waitForTimeout(850);assert(!await page.locator('#news-filters').isVisible());
 mode='empty';await page.locator('#load-news').click();await page.locator('#news-filters').waitFor({state:'visible'});assert.match(await page.locator('#news-status').textContent(),/No published items/);await page.locator('#close-news').click();
 mode='success';await page.goto(stage+'/community-events.html',{waitUntil:'domcontentloaded'});await page.locator('#load-news').click();await page.locator('#news-filters').waitFor({state:'visible'});assert.equal(requests.at(-1),stageApi);assert.equal(await page.locator('.news-card').first().getAttribute('href'),stage+'/pages/article.html?id=b');
 await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pagehide')));assert(!await page.locator('#news-filters').isVisible());
 assert.equal(metrics,0);assert.deepEqual(await page.evaluate(()=>({local:localStorage.length,session:sessionStorage.length})),{local:0,session:0});
 const noJS=await browser.newContext({javaScriptEnabled:false,serviceWorkers:'block'});await noJS.route('**/*',intercept);const p=await noJS.newPage();await p.goto(prod+'/community-events.html');assert(!await p.locator('#news-controls').isVisible());assert.equal(await p.locator('[data-participation-link="news"]').getAttribute('href'),'pages/news.html');await p.goto(prod+'/community-welfare.html');assert.equal(await p.locator('.path-card').count(),5);await noJS.close();
 await context.close();console.log('Participation: all three responsive pages, canonical links, trusted public projection, local filters, failure/cancel/empty, stage isolation and no-JS fallback passed.');
}finally{await browser.close();}
