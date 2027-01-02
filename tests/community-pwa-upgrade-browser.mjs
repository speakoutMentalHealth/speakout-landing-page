// Exercise actual previous worker and current candidate with no external network or account.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const root=resolve(new URL('..',import.meta.url).pathname);
const previous=process.env.PWA_PREVIOUS_ROOT;
assert.ok(previous,'Set PWA_PREVIOUS_ROOT to a checkout of the exact prior release');
const priorWorker=await readFile(resolve(previous,'community-sw.js'),'utf8');
const currentWorker=await readFile(resolve(root,'community-sw.js'),'utf8');
const version=s=>s.match(/const VERSION = '([^']+)'/)[1];
assert.notEqual(version(priorWorker),version(currentWorker));
const inventory=(s,name)=>JSON.parse(s.match(new RegExp('const '+name+' = Object\\.freeze\\((\\[[\\s\\S]*?\\])\\);'))[1].replaceAll("'",'"'));
const previousLearning=inventory(priorWorker,'LEARNING_PATHS'), currentLearning=inventory(currentWorker,'LEARNING_PATHS');
const mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.webp':'image/webp','.png':'image/png','.webmanifest':'application/manifest+json'};
let upgraded=false, denied=false, delay=false;const requests=[];
const server=createServer(async(req,res)=>{
  if(denied){req.socket.destroy();return;}
  try{
    const path=new URL(req.url,'http://localhost').pathname.slice(1);
    if(!/^[\w./-]+$/.test(path)||path.includes('..')){res.writeHead(404);return res.end();}
    requests.push({path,upgraded,cookie:req.headers.cookie||''});
    if(delay&&path==='virtual-labs.html'&&!req.headers.cookie)await new Promise(r=>setTimeout(r,1200));
    if(['js/account-controls.js','js/community-identity.js'].includes(path)){res.writeHead(200,{'Content-Type':'application/javascript','Cache-Control':'no-store'});return res.end('/* isolated fixture */');}
    const contents=await readFile(resolve(upgraded?root:previous,path));
    res.writeHead(200,{'Content-Type':mime[extname(path)]||'application/octet-stream','Cache-Control':'public, max-age=0'});res.end(contents);
  }catch{res.writeHead(404);res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try{
  browser=await chromium.launch({headless:true,args:['--no-sandbox']});
  const base='http://127.0.0.1:'+server.address().port+'/';
  const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'allow'});
  await context.addCookies([{name:'synthetic',value:'fixture',url:base}]);
  await context.route(url=>url.origin!==new URL(base).origin,route=>route.abort());
  const waitText=(page,selector,text)=>page.waitForFunction(([sel,expected])=>(document.querySelector(sel)?.textContent||'').includes(expected),[selector,text],{timeout:30000});
  const keys=page=>page.evaluate(()=>caches.keys());
  let page=await context.newPage();
  await page.goto(base+'community.html');await waitText(page,'#pwa-offline-status','Not saved.');
  await page.locator('#pwa-offline-options summary').click();await page.locator('#pwa-save').click();
  await waitText(page,'#pwa-offline-status','saved on this browser');
  const oldKey=(await keys(page)).find(k=>k.endsWith(version(priorWorker)+'-learning'));
  assert.ok(oldKey);assert.equal(await page.evaluate(async k=>(await (await caches.open(k)).keys()).length,oldKey),previousLearning.length);
  upgraded=true;
  await page.evaluate(async()=>{const r=await navigator.serviceWorker.getRegistration();await r.update();});
  await page.waitForFunction(async()=>!!(await navigator.serviceWorker.getRegistration()).waiting,{},{timeout:30000});
  await page.close();
  // No client has requested a replacement learning pack; only a public shell update is allowed.
  await new Promise(r=>setTimeout(r,750));
  page=await context.newPage();
  await page.goto(base+'community.html');
  await page.waitForFunction(async v=>{const k=await caches.keys();return k.some(x=>x.endsWith(v+'-shell'))&&!k.some(x=>x.endsWith('-learning'));},version(currentWorker),{timeout:30000});
  await waitText(page,'#pwa-offline-status','save the current collection again');
  assert.equal(requests.filter(r=>r.upgraded&&!r.cookie&&currentLearning.includes(r.path)).length,0,'must not implicitly download learning content');
  // Make the UI time out (only test timeout is shortened) while its worker continues saving.
  await context.addInitScript(()=>{const original=window.setTimeout;window.setTimeout=(fn,ms,...args)=>original(fn,ms===90000?250:ms,...args);});
  await page.reload();await waitText(page,'#pwa-offline-status','Not saved.');
  delay=true;await page.locator('#pwa-offline-options summary').click();await page.locator('#pwa-save').click();
  await waitText(page,'#pwa-save','Check offline availability');
  await page.evaluate(async()=>{const registration=await navigator.serviceWorker.getRegistration();const channel=new MessageChannel();await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error('Worker never completed')),30000);channel.port1.onmessage=e=>{clearTimeout(timer);channel.port1.close();if(e.data?.ok&&e.data?.saved)resolve();else reject(new Error('Worker did not finish saving'));};registration.active.postMessage({action:'status'},[channel.port2]);});});
  await page.locator('#pwa-save').click();
  await waitText(page,'#pwa-offline-status','saved on this browser');
  assert.equal(requests.filter(r=>r.upgraded&&!r.cookie&&r.path==='virtual-labs.html').length,1,'check must not trigger a second download');
  const currentKey=(await keys(page)).find(k=>k.endsWith(version(currentWorker)+'-learning'));
  assert.ok(currentKey);assert.equal(await page.evaluate(async k=>(await (await caches.open(k)).keys()).length,currentKey),currentLearning.length);
  denied=true;await page.goto(base+'virtual-labs.html',{waitUntil:'domcontentloaded'});await page.getByRole('heading',{name:'Virtual laboratories',exact:true}).waitFor();
  for(const route of ['structured-school.html','community-classroom.html','community-school-primary.html']){
    const exists=await page.evaluate(async path=>!!(await caches.match(new URL(path,location.href).href)),route);assert.equal(exists,false,route+' must remain online only');
  }
  console.log('PASS: real '+version(priorWorker)+' to '+version(currentWorker)+' upgrade; explicit re-save, one delayed download, status-only recovery, offline labs, no retired school or protected cache.');
}finally{await browser?.close();await new Promise(r=>server.close(r));}
