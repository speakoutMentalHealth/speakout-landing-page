import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {chromium} from 'playwright';
const root=process.cwd(),server=createServer(async(req,res)=>{
 try{const path=resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));if(!path.startsWith(root+sep))throw Error('invalid');const blob=await readFile(path);res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.css':'text/css','.webp':'image/webp','.png':'image/png'})[extname(path)]||'application/octet-stream');res.end(blob);}catch{res.statusCode=404;res.end('not found');}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
let browser;
try{
 browser=await chromium.launch({headless:true});await mkdir('artifacts/community-participation-browser',{recursive:true});
 for(const width of [390,1440]){
  const page=await browser.newPage({viewport:{width,height:900},acceptDownloads:true});
  await page.route('**/*',route=>route.request().url().startsWith(base+'/')?route.continue():route.abort());
  await page.goto(base+'/speakout-live.html');await page.waitForSelector('#cards article');
  assert.equal(await page.locator('#cards article').count(),8);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await page.screenshot({path:'artifacts/community-participation-browser/live-'+width+'.png'});
  await page.locator('#track').selectOption('Wellbeing');await page.locator('#month').selectOption('01');assert.equal(await page.locator('#cards article').count(),5);
  await page.locator('#cards button').first().click();await page.waitForFunction(()=>document.querySelector('#event-title').textContent==='If You Had Just 24 Hours to Live, What Would You Do Differently?');
  const download=page.waitForEvent('download');await page.locator('#calendar').click();assert.equal((await download).suggestedFilename(),'speakout-live-2027-01-01.ics');
  assert.equal(await page.locator('#register').isHidden(),true);
  await page.goto(base+'/admin-live.html');assert.equal(await page.locator('#workspace').isHidden(),true);
  await page.close();console.log('PASS '+width+'px public catalogue, filters, selected session, ICS and fail-closed admin.');
 }
}finally{await browser?.close();server.close();}
