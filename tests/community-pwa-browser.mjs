// Isolated public PWA acceptance: no live backend, real account, or production host.
import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import {readFileSync} from 'node:fs';
import {resolve,extname} from 'node:path';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const root=resolve(new URL('..',import.meta.url).pathname);
const worker=readFileSync(resolve(root,'community-sw.js'),'utf8');
const list=name=>JSON.parse(worker.match(new RegExp('const '+name+' = Object\\.freeze\\((\\[[\\s\\S]*?\\])\\);'))[1].replaceAll("'",'"'));
const shell=list('SHELL_PATHS'),learning=list('LEARNING_PATHS');
const paths=new Set([...shell,...learning,'community-sw.js']);
const basePath='/speakout-test/';
const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'application/javascript; charset=utf-8','.webmanifest':'application/manifest+json','.png':'image/png','.webp':'image/webp'};
const observed=[];
let rejectLearning=true,networkDisabled=false,offlineAttempts=0;
const server=createServer(async(req,res)=>{
  try{
    // Network emulation alone may not reach a separate service-worker process.
    // Explicitly terminate every fixture request as well, so no online response can pass.
    if(networkDisabled){offlineAttempts++;req.socket.destroy();return;}
    const u=new URL(req.url,'http://localhost');
    if(!u.pathname.startsWith(basePath)){res.writeHead(404);res.end();return;}
    const relative=decodeURIComponent(u.pathname.slice(basePath.length));
    observed.push({path:relative,query:u.search,cookie:req.headers.cookie||'',method:req.method,authorization:req.headers.authorization||''});
    if(['credential-passport.html','pages/academy-native-catalogue.html','e-library.html','book-reader.html','structured-school.html'].includes(relative)){
      res.writeHead(200,{'Content-Type':'text/html','Cache-Control':'no-store, private'});res.end('<h1>SYNTHETIC PRIVATE RECORD — never cached</h1>');return;
    }
    if(['js/account-controls.js','js/community-identity.js'].includes(relative)){res.writeHead(200,{'Content-Type':'application/javascript','Cache-Control':'no-store'});res.end('/* Fixture: no real account or backend initialization. */');return;}
    if(!paths.has(relative)){res.writeHead(404);res.end();return;}
    const content=await readFile(resolve(root,relative));
    const headers={'Content-Type':types[extname(relative)]||'application/octet-stream','Cache-Control':rejectLearning&&relative==='virtual-labs.html'?'private, no-store':'public, max-age=0'};
    res.writeHead(200,headers);res.end(content);
  }catch(error){res.writeHead(500);res.end(String(error));}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port;
const base=origin+basePath;
const out=resolve(root,'artifacts/community-pwa-browser');await mkdir(out,{recursive:true});
let browser,context;
try{
  browser=await chromium.launch({headless:true,executablePath:process.env.PWA_CHROMIUM_PATH||undefined,args:['--no-sandbox']});
  context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,serviceWorkers:'allow'});
  // Synthetic cookie checks that offline downloads never carry member credentials.
  await context.addCookies([{name:'synthetic_session',value:'test-only',url:origin}]);
  await context.route(url=>url.origin!==origin,route=>route.abort());
  const page=await context.newPage();
  page.on('pageerror',e=>console.error('Browser error:',e.message));
  page.on('requestfailed',r=>{if(r.url().includes('community-classroom')||r.url().includes('community-curriculum-model'))console.error('Classroom request failed:',r.url(),r.failure());});
  const waitText=(selector,text,timeout=25000)=>page.waitForFunction(([sel,expected])=>(document.querySelector(sel)?.textContent||'').includes(expected),[selector,text],{timeout});
  await page.goto(base+'community.html',{waitUntil:'domcontentloaded'});
  await waitText('#pwa-offline-status','Not saved.');
  const identity=await page.evaluate(async()=>({manifest:(await (await fetch(document.querySelector('link[rel=manifest]').href)).json()).display,scope:(await navigator.serviceWorker.ready).scope,controller:!!navigator.serviceWorker.controller}));
  assert.equal(identity.manifest,'standalone');assert.equal(identity.scope,base);assert.equal(identity.controller,true);
  // Verify actual server requests, including service-worker precache traffic.
  const optionalPhotos=new Set(['images/community.webp','images/teen-learning.webp','images/student-resources.webp','images/school-club.webp','images/radio-interview.webp']);
  assert.equal(observed.filter(r=>optionalPhotos.has(r.path)&&!r.cookie).length,0,'decorative photos must not be precached automatically');
  await page.locator('#low-data').click();
  const beforeLowData=observed.length;
  await page.locator('[data-nav="departments"]:visible').click();
  await page.waitForURL('**/community-departments.html');
  assert.equal(await page.locator('#low-data').getAttribute('aria-pressed'),'true');
  assert.equal(await page.locator('img[data-community-photo][src]').count(),0);
  await page.locator('[data-nav="home"]:visible').click();
  await page.waitForURL('**/community.html');
  await waitText('#pwa-offline-status','Not saved.');
  assert.equal(await page.locator('#low-data').getAttribute('aria-pressed'),'true');
  assert.equal(observed.slice(beforeLowData).filter(r=>optionalPhotos.has(r.path)).length,0,'low-data navigation must issue no optional photo requests');
  await page.locator('#low-data').click();
  await page.waitForFunction(()=>document.querySelector('.hero-visual img[data-community-photo]').naturalWidth>0);
  // Chromium's actual manifest parser must accept the icon and standalone entry.
  const cdp=await context.newCDPSession(page);
  const appManifest=await cdp.send('Page.getAppManifest');
  assert.equal(appManifest.errors.filter(e=>e.critical).length,0,JSON.stringify(appManifest.errors));
  const installable=await cdp.send('Page.getInstallabilityErrors');
  assert.equal(installable.installabilityErrors.length,0,JSON.stringify(installable.installabilityErrors));
  await page.locator('#pwa-install').scrollIntoViewIfNeeded();
  await page.screenshot({path:resolve(out,'web-app-phone.png')});
  await page.locator('#pwa-offline-options summary').click();
  // Denied no-store public response must not create a false "saved" collection.
  await page.locator('#pwa-save').click();
  await waitText('#pwa-status','Could not save the complete collection.');
  assert.match(await page.locator('#pwa-offline-status').textContent(),/Not saved/);
  rejectLearning=false;
  await page.locator('#pwa-save').click();
  await waitText('#pwa-status','Offline learning collection is ready.');
  assert.match(await page.locator('#pwa-offline-status').textContent(),/saved on this browser/);
  await page.screenshot({path:resolve(out,'offline-saved-phone.png')});
  assert.ok(observed.some(r=>r.path==='community.html'&&r.cookie.includes('synthetic_session')));
  for(const p of [...shell,...learning])assert.ok(observed.some(r=>r.path===p&&!r.cookie&&!r.authorization),p+' not downloaded anonymously');
  // Real cache storage proves only explicitly allowlisted anonymous static documents/assets exist.
  const inventory=async()=>page.evaluate(async()=>{
    const result={};
    for(const name of await caches.keys())result[name]=(await (await caches.open(name)).keys()).map(r=>new URL(r.url).pathname);
    return result;
  });
  const cached=Object.values(await inventory()).flat().sort();
  assert.deepEqual(cached,[...shell,...learning].map(p=>basePath+p).sort());
  const protectedOnline=await page.evaluate(async()=>await (await fetch('credential-passport.html')).text());
  assert.match(protectedOnline,/SYNTHETIC PRIVATE RECORD/);
  const academyOnline=await page.evaluate(async()=>await (await fetch('pages/academy-native-catalogue.html')).text());
  assert.match(academyOnline,/SYNTHETIC PRIVATE RECORD/);
  const libraryOnline=await page.evaluate(async()=>Promise.all([fetch("e-library.html").then(r=>r.text()),fetch("book-reader.html?id=synthetic").then(r=>r.text())]));
  assert.ok(libraryOnline.every(html=>html.includes("SYNTHETIC PRIVATE RECORD")));
  assert.match(await page.evaluate(async()=>await (await fetch('structured-school.html?account=1')).text()),/SYNTHETIC PRIVATE RECORD/);
  await page.evaluate(async()=>{await fetch('community.html?token=synthetic');await fetch('community.html',{headers:{Authorization:'Bearer synthetic'}});});
  assert.deepEqual(Object.values(await inventory()).flat().sort(),cached);
  // Desktop and compact web app views share the same working PWA controls.
  await page.setViewportSize({width:1440,height:900});await page.locator('#pwa-install').scrollIntoViewIfNeeded();
  await page.screenshot({path:resolve(out,'web-app-desktop.png')});
  await page.setViewportSize({width:320,height:780});
  const dimensions=await page.evaluate(()=>({viewport:innerWidth,document:document.documentElement.scrollWidth,panel:document.querySelector('#web-app').getBoundingClientRect().width}));
  assert.ok(dimensions.document<=dimensions.viewport+1,JSON.stringify(dimensions));
  await page.setViewportSize({width:390,height:844});
  // Disable networking completely for the public tool journeys.
  networkDisabled=true;
  await context.setOffline(true);
  const online=await page.evaluate(async()=>Promise.all([
    fetch('credential-passport.html').then(()=>true,()=>false),
    fetch('pages/academy-native-catalogue.html').then(()=>true,()=>false),
    fetch('e-library.html').then(()=>true,()=>false),
    fetch('book-reader.html?id=synthetic').then(()=>true,()=>false),
    fetch('community.html?token=synthetic').then(()=>true,()=>false),
    fetch('community.html',{headers:{Authorization:'Bearer synthetic'}}).then(()=>true,()=>false),
    fetch('virtual-lab-activity.html?lab=fractions&token=synthetic').then(()=>true,()=>false),
    fetch('structured-school.html').then(()=>true,()=>false),
    fetch('structured-school.html?account=1').then(()=>true,()=>false)
  ]));assert.deepEqual(online,[false,false,false,false,false,false,false,false,false]);
  await page.goto(base+'community.html',{waitUntil:'domcontentloaded'});
  await waitText('#pwa-offline-status','saved on this browser.');
  await page.getByRole('link',{name:'Learning tools',exact:true}).click();
  await page.getByRole('heading',{name:'Learn anywhere.'}).waitFor();
  await page.screenshot({path:resolve(out,'learning-collection-phone.png')});
  // Public presentation view must work from the saved cache with the fixture
  // network disabled and even with a synthetic browser cookie present.
  await page.getByRole('link',{name:'Community Access Mode',exact:true}).click();
  await waitText('#result-count','46 learning packs');
  assert.equal(await page.locator('script[src*="account"],script[src*="firebase"],input[type="password"]').count(),0);
  assert.deepEqual(await page.locator('a[href]').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('href'))),['#main','community.html']);
  await page.locator('#search').fill('Mathematics');await waitText('#result-count','12 learning packs');
  await page.getByRole('button',{name:'Read Counting and comparing numbers to 20 · Primary 1 · Mathematics',exact:true}).click();
  await waitText('#reader-title','Counting and comparing numbers to 20');
  await waitText('#reader-notice','Development sample');
  assert.equal(await page.locator('#reader-sections details').count(),1);
  await page.locator('#reader-sections summary').click();
  assert.equal(await page.locator('#reader-sections details').getAttribute('open'),'');
  assert.deepEqual(await page.locator('#reader-sections details ol li').allTextContents(),['8','9','13']);
  await page.locator('#large-text').click();assert.equal(await page.locator('#large-text').getAttribute('aria-pressed'),'true');
  assert.equal(await page.evaluate(()=>getComputedStyle(document.documentElement).fontSize),'20px');
  await page.screenshot({path:resolve(out,'access-reader-phone.png')});
  await page.setViewportSize({width:320,height:700});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await page.setViewportSize({width:1280,height:800});await page.screenshot({path:resolve(out,'access-reader-projector.png')});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await page.setViewportSize({width:390,height:844});
  await page.locator('#back').click();await waitText('#result-count','12 learning packs');
  await page.locator('#search').fill('');await page.locator('#stage').selectOption('Nursery');await waitText('#result-count','1 learning pack');
  await page.getByRole('button',{name:'Read Early Years: Counting at Home · Nursery · Numeracy',exact:true}).click();
  await waitText('#reader-notice','Adult supervision required');
  await page.goto(base+'community-offline.html',{waitUntil:'domcontentloaded'});

  // The school account is online-only; no retired classroom is in the active offline collection.
  const retired=JSON.parse(readFileSync(resolve(root,'firebase.json'),'utf8')).hosting.redirects.filter(r=>r.destination==='/structured-school.html').map(r=>r.source.slice(1));
  assert.equal(retired.length,18);
  assert.equal(await page.locator('a[href="structured-school.html"]').count(),1);
  assert.equal(await page.locator('a[href="library-welcome.html"]').count(),1);
  const exposed=await page.evaluate(async routes=>{
    const cached=(await Promise.all((await caches.keys()).map(async name=>(await (await caches.open(name)).keys()).map(r=>new URL(r.url).pathname)))).flat();
    const matches=routes.filter(path=>cached.some(url=>url.endsWith('/'+path)));
    const linked=routes.filter(path=>[...document.querySelectorAll('a')].some(a=>new URL(a.href).pathname.endsWith('/'+path)));
    const fetched=[];
    for(const path of routes)for(const query of ['', '?grade=ss-3']){
      try{const r=await fetch(path+query);if(r.ok)fetched.push(path+query);}catch{}
    }
    return {matches,linked,fetched};
  },retired);
  assert.deepEqual(exposed,{matches:[],linked:[],fetched:[]});
  await page.locator('a[href="guided-study-studio.html"]').click();
  await waitText('#lesson-title','Equivalent fractions');
  await page.locator('input[name=answer][value="1"]').check();await page.locator('#check').click();
  assert.match(await page.locator('#feedback').textContent(),/^Correct\./);
  await page.screenshot({path:resolve(out,'guided-study-offline.png')});
  await page.goto(base+'virtual-labs.html',{waitUntil:'domcontentloaded'});
  await page.locator('a[href="virtual-lab-activity.html?lab=fractions"]').click();
  await waitText('#lab-title','Fraction');
  await page.locator('#control-selected').press('ArrowRight');
  assert.match(await page.locator('#result').textContent(),/3\/4/);
  await page.screenshot({path:resolve(out,'fraction-lab-offline.png')});
  for(const lab of ['balance','circuit','logic']){
    await page.goto(base+'virtual-lab-activity.html?lab='+lab,{waitUntil:'domcontentloaded'});
    await page.locator('#workspace').waitFor({state:'visible'});assert.ok((await page.locator('#result').textContent()).trim());
  }
  await page.goto(base+'community-learning-centre.html',{waitUntil:'domcontentloaded'});
  assert.equal(await page.locator('#dailyResult').textContent(),'3');
  await page.locator('#minutes').fill('240');
  assert.equal(await page.locator('#dailyResult').textContent(),'4');
  for(const pack of learning.filter(p=>p.includes('pack')&&p.endsWith('.html'))){
    await page.goto(base+pack,{waitUntil:'domcontentloaded'});assert.ok((await page.locator('h1').first().textContent()).trim());
  }
  await page.goto(base+'community.html',{waitUntil:'domcontentloaded'});
  await waitText('#pwa-offline-status','saved on this browser.');
  await page.locator('#pwa-offline-options summary').click();
  await page.locator('#pwa-remove').click();
  await waitText('#pwa-status','Offline learning download removed.');
  assert.deepEqual(Object.values(await inventory()).flat().sort(),shell.map(p=>basePath+p).sort());
  await page.goto(base+'guided-study-studio.html',{waitUntil:'domcontentloaded'});
  await page.screenshot({path:resolve(out,'after-removal-offline.png')});
  assert.equal(page.url(),base+'community-offline.html');await page.getByRole('heading',{name:'Learn anywhere.'}).waitFor();
  console.log('Offline fixture: blocked '+offlineAttempts+' attempted network requests; no response served.');
  console.log('PASS: installability, anonymous public downloads, protected/query bypass, 320px/390px/desktop, offline guided practice, four labs, planner, eight packs, retired-classroom offline denial and independent reference reading, download removal and missing-pack fallback.');
}finally{await context?.close();await browser?.close();await new Promise(r=>server.close(r));}
