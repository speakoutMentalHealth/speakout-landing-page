// Isolated TV first-load UX. No production records, live requests or playback.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const base=process.env.COMMUNITY_UI_BASE_URL||'http://127.0.0.1:8176';
const browser=await chromium.launch(process.env.COMMUNITY_CHROMIUM_BIN?{executablePath:process.env.COMMUNITY_CHROMIUM_BIN,args:['--no-sandbox']}:{});
try{
 for(const width of [320,390,1440]){
  const ctx=await browser.newContext({viewport:{width,height:844},serviceWorkers:'block',reducedMotion:'reduce'});
  let release,releaseMain,requestStarted;
  let catalogueRequests=0;
  const gate=new Promise(r=>release=r);
  const mainGate=new Promise(r=>releaseMain=r);
  const firstRequest=new Promise(r=>requestStarted=r);
  await ctx.route('**/*',async route=>{
   const url=new URL(route.request().url());
   if(url.href===base+'/js/platform-config.js')return route.fulfill({contentType:'text/javascript',body:'export const PLATFORM_API_BASE='+JSON.stringify(base+'/fixture')+';'});
   if(url.href===base+'/js/speakout-tv.js?v=21'){await mainGate;return route.continue();}
   if(url.href===base+'/fixture/v1/media/tv'){
    catalogueRequests++;
    requestStarted();
    await gate;
    const episodes=Array.from({length:12},(_,i)=>({id:'synthetic-'+i,title:'Synthetic recommended video '+i,show:'Learning studio',description:'A short educational conversation for this test.',thumbnailUrl:base+'/images/hero-africa.webp',format:'episode',status:'published',url:'https://example.test/video/'+i}));
    return route.fulfill({contentType:'application/json',body:JSON.stringify({episodes,shows:[]})});
   }
   if(url.href===base+'/fixture/v1/media/audio')return route.fulfill({contentType:'application/json',body:'{"items":[]}'});
   if(url.origin===new URL(base).origin)return route.continue();
   return route.abort();
  });
  const page=await ctx.newPage();
  await page.goto(base+'/tv.html',{waitUntil:'commit'});
  // The early import must start the public catalogue even while the full module is held.
  let timer;
  try{await Promise.race([firstRequest,new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('Catalogue did not start before main module')),10000);})]);}
  finally{clearTimeout(timer);releaseMain();}
  await page.waitForLoadState('domcontentloaded');
  await page.locator('#forYouRail[aria-busy="true"]').waitFor();
  assert.equal(await page.locator('#forYouRail .tv-rec-skeleton').count(),6);
  assert.match(await page.locator("#tvRecommendationStatus").textContent(),/Loading/);
  assert.ok(await page.locator('#forYouRail').evaluate(el=>el.getBoundingClientRect().height>100));
  const before=await page.locator('#tell-my-story').evaluate(el=>el.getBoundingClientRect().top);
  release();
  await page.locator('#forYouRail .youth-content-card').first().waitFor();
  assert.equal(await page.locator('#forYouRail .youth-content-card').count(),6);
  assert.equal(await page.locator('#forYouRail .tv-rec-skeleton').count(),0);
  assert.ok(await page.locator('#forYouRail').getAttribute('aria-busy')===null);
  assert.equal(await page.locator("#tvRecommendationStatus").textContent(),"Showing 6 recommended videos.");
  const images=await page.locator('#forYouRail img').evaluateAll(els=>els.map(x=>({loading:x.loading,priority:x.fetchPriority})));
  assert.ok(images.length>=4&&images.slice(0,4).every(x=>x.loading==='eager'&&x.priority==='high'));
  assert.equal(catalogueRequests,1,'early request must be reused rather than repeated');
  assert.equal(await page.locator('#for-you a[href="tv-search.html"]').count(),1);
  const after=await page.locator('#tell-my-story').evaluate(el=>el.getBoundingClientRect().top);
  assert.ok(Math.abs(after-before)<230, 'Recommendation loading shifts the next section by '+Math.abs(after-before)+'px at '+width);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  // Home must not build the hidden full catalogue or insert the live third-party frame.
  await page.locator('#seriesRail > *').first().waitFor({state:'attached'});
  assert.equal(await page.locator('#latestRail .ios-episode-card').count(),0);
  assert.equal(await page.locator('#livePlayer iframe').count(),0);
  await page.locator('.youth-nav [data-view="watch"]').click();
  await page.locator('#latestRail .ios-episode-card').first().waitFor({state:'attached'});
  assert.ok(await page.locator('#latestRail .ios-episode-card').count()>=12);
  await page.locator('.youth-nav [data-view="live"]').click();
  await page.locator('#livePlayer iframe').waitFor({state:'attached'});
  assert.equal(await page.locator('#livePlayer iframe').count(),1);
  assert.equal(catalogueRequests,1);
  if(width===390){
    await page.goto(base+'/tv.html?episode=synthetic-3#watch',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>document.querySelector('#episodeTitle')?.textContent==='Synthetic recommended video 3');
    assert.ok(await page.locator('#latestRail .ios-episode-card').count()>=12);
    await page.goto(base+'/tv.html#live',{waitUntil:'domcontentloaded'});
    await page.locator('#livePlayer iframe').waitFor({state:'attached'});
    assert.equal(await page.locator('#latestRail .ios-episode-card').count(),0);
  }
  console.log('TV placeholders and prioritized visible cards at '+width+'px; next-section displacement '+Math.round(Math.abs(after-before))+'px.');
  await ctx.close();
 }
}finally{await browser.close();}
