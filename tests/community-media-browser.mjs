// Isolated public browser journey: synthetic catalogue and account fixtures; no production traffic, real accounts or playback.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile,mkdir} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
const {chromium}=createRequire(import.meta.url)('playwright');
const root=resolve(new URL('..',import.meta.url).pathname),out=resolve(root,'artifacts/community-media-browser');
await mkdir(out,{recursive:true});
const prod='https://speakoutmentalhealth.org',stage='https://speakout-portal-staging.web.app',prodApi='https://speakout-platform-api.speakout-platform-api.workers.dev/v1/media/tv',stageApi='https://speakout-platform-api-staging.speakout-platform-api.workers.dev/v1/media/tv';
const pagePaths=new Set(['/community-media.html','/community-kiddies.html','/css/pages/community-app.css','/css/pages/community-media.css','/css/account-controls.css','/js/account-controls.js','/js/community-media-model.js','/js/community-media-web.js','/images/logo.png','/images/radio-interview.webp','/images/community-kiddies.webp']);
const types={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.png':'image/png','.webp':'image/webp'};
const episode=(id,other={})=>({id,title:'Synthetic programme '+id,show:'Synthetic studio',description:'Sample educational discussion',status:'published',format:'episode',publishDate:'2026-12-01',...other});
const fixture={episodes:[...Array.from({length:15},(_,i)=>episode('ep'+String(i).padStart(2,'0'))),episode('short1',{title:'Synthetic short',format:'short',publishDate:'2026-12-02'}),episode('xss',{title:'<img src=x onerror=alert(1)>',url:'https://unsafe.example/evil',show:'Synthetic escaped title'}),episode('live',{format:'live'}),episode('draft',{status:'draft'}),episode('bad?uid=x')],truncated:false};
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
   await route.fulfill({status:mode==='error'?503:200,headers,body:JSON.stringify(mode==='error'?{error:'unavailable'}:fixture)}).catch(e=>{if(mode!=='delayed')throw e;});return;
  }
  if(url.href===sdk){await route.fulfill({contentType:'application/javascript',headers:{'Access-Control-Allow-Origin':'*'},body:'export function onAuthStateChanged(auth,callback){queueMicrotask(()=>callback(auth.currentUser)); return ()=>{};}'});return;}
  if([stage,prod].includes(url.origin)&&url.pathname==='/js/firebase-config.js'){await route.fulfill({contentType:'application/javascript',body:'export const auth={currentUser:{uid:"synthetic",getIdTokenResult:async()=>({authTime:new Date().toISOString(),token:"synthetic"})}};'});return;}
  if([stage,prod].includes(url.origin)&&url.pathname==='/js/account-session.js'){await route.fulfill({contentType:'application/javascript',body:'export const loginUrl="/auth.html"; export async function logoutSession(){}'});return;}
  if([stage,prod].includes(url.origin)&&url.pathname==='/js/learner-appearance.js'){await route.fulfill({contentType:'application/javascript',body:'export function enhanceAppearance(){}'});return;}
  if([stage,prod].includes(url.origin)&&url.pathname==='/js/sign-in-metrics.js'){metrics++;await route.fulfill({contentType:'application/javascript',body:'export function recordSignIn(){}'});return;}
  if([stage,prod].includes(url.origin)&&pagePaths.has(url.pathname)){await route.fulfill({contentType:types[extname(url.pathname)],body:await readFile(resolve(root,url.pathname.slice(1)))});return;}
  await route.abort();
 }
 await context.route('**/*',intercept);
 const page=await context.newPage();
 await page.goto(prod+'/community-media.html',{waitUntil:'domcontentloaded'});
 await page.getByRole('button',{name:'Logout',exact:true}).waitFor();assert.equal(requests.length,0);assert.equal(metrics,0);
 for(const width of [320,390,768,1440]){
  await page.setViewportSize({width,height:900});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,'Media width '+width);
  if(width===390||width===1440)await page.screenshot({path:resolve(out,'media-centre-'+width+'.png'),fullPage:true});
 }
 assert.equal(await page.locator('[data-media-link="live"]').getAttribute('href'),'tv.html#live');
 mode='error';await page.locator('#load-tv').click();await page.getByRole('button',{name:'Retry catalogue'}).waitFor();assert.match(await page.locator('#tv-result-status').textContent(),/could not be loaded/);assert(!await page.locator('#community-tv-filters').isVisible());
 mode='success';await page.locator('#load-tv').click();await page.locator('#community-tv-filters').waitFor({state:'visible'});assert.equal(requests.length,2);assert.match(await page.locator('#tv-result-status').textContent(),/17 videos/);
 assert.equal(await page.locator('.media-episode').count(),12);await page.locator('#more-tv').click();assert.equal(await page.locator('.media-episode').count(),17);
 assert.equal(await page.locator('.media-episode img').count(),0);assert.equal(await page.locator('.media-episode').filter({hasText:'<img src=x onerror=alert(1)>'}).count(),1);
 assert.equal(await page.locator('.media-episode[href*="unsafe.example"], .media-episode[href*="draft"], .media-episode[href*="episode=live"]').count(),0);
 await page.locator('[data-tv-filter=Shorts]').click();assert.equal(await page.locator('.media-episode').count(),1);assert.equal(await page.locator('.media-episode').getAttribute('href'),prod+'/tv.html?episode=short1#watch');
 await page.locator('#community-tv-search').fill('no-match');assert.match(await page.locator('#tv-result-status').textContent(),/No videos/);await page.locator('#reset-tv').click();assert.equal(await page.locator('.media-episode').count(),12);
 await page.screenshot({path:resolve(out,'synthetic-catalogue-desktop.png'),fullPage:true});
 await page.locator('#close-tv').click();assert(!await page.locator('#community-tv-filters').isVisible());
 mode='delayed';await page.locator('#load-tv').click();await page.locator('#close-tv').click();await page.waitForTimeout(850);assert(!await page.locator('#community-tv-filters').isVisible());assert.equal(await page.locator('.media-episode').count(),0);
 mode='success';const before=requests.length;await page.getByRole('link',{name:/Kiddies TV · Family learning/}).click();
 await page.getByRole('heading',{name:'Small moments. Big discoveries.'}).waitFor();assert.equal(requests.length,before);
 assert.equal(await page.locator('[data-family-age]').count(),5);assert.equal(await page.locator('a[href^="tv.html"],a[href^="tv-search.html"], iframe, video, #load-tv').count(),0);
 for(const id of ['3-5','6-9','10-12','13-17','0-2'])assert.equal(await page.locator('[data-family-age="'+id+'"]').getAttribute('href'),'kiddies-tv.html?age='+id+(id==='0-2'?'#parent-guide':'#explore'));
 for(const width of [320,390,768,1440]){
  await page.setViewportSize({width,height:900});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,'Family width '+width);
  if(width===390||width===1440)await page.screenshot({path:resolve(out,'family-learning-'+width+'.png'),fullPage:true});
 }
 assert.equal(metrics,0);assert.deepEqual(await page.evaluate(()=>({local:localStorage.length,session:sessionStorage.length})),{local:0,session:0});
 await page.goto(stage+'/community-media.html',{waitUntil:'domcontentloaded'});
 await page.locator('#load-tv').click();await page.locator('#community-tv-filters').waitFor({state:'visible'});assert.equal(requests.at(-1),stageApi);
 assert.equal(await page.locator('.media-episode').first().getAttribute('href'),stage+'/tv.html?episode=short1#watch');
 await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pagehide')));assert(!await page.locator('#community-tv-filters').isVisible());
 // Static links are available without scripts, including the separated child entry.
 const noJS=await browser.newContext({javaScriptEnabled:false,serviceWorkers:'block'});await noJS.route('**/*',intercept);const p=await noJS.newPage();
 await p.goto(prod+'/community-media.html');assert.equal(await p.locator('[data-media-link="tv"]').getAttribute('href'),'tv.html');assert(!await p.locator('#community-tv-controls').isVisible());
 await p.goto(prod+'/community-kiddies.html');assert.equal(await p.locator('[data-family-age]').count(),5);await noJS.close();
 await context.close();
 console.log('Media centre: responsive pages, family isolation, published metadata, filters, safe text, retry/cancel, environment and no-JS links passed.');
}finally{await browser.close();}
