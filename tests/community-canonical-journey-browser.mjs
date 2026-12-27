import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdir} from 'node:fs/promises';
const base=process.env.COMMUNITY_UI_BASE_URL||'http://127.0.0.1:8176';
const paths=['school-without-walls.html','library-welcome.html','community-skills.html','mindcheck-community.html','community-school-partners.html','community-welfare.html','community-digital-inclusion.html','community-contribution.html','community-media.html','community-events.html','community-curriculum.html','campus-tertiary.html','community-school-primary.html','talent-school-start.html','entrances/welfare-resources.html'];
const browser=await chromium.launch();
const out='artifacts/community-ui-browser/canonical-journeys';
await mkdir(out,{recursive:true});
try {
 for(const [width,scheme] of [[320,'light'],[390,'dark'],[1440,'light']]){
  const context=await browser.newContext({viewport:{width,height:900},colorScheme:scheme,serviceWorkers:'block',reducedMotion:'reduce'});
  await context.route('**/*',route=>route.request().url().startsWith(base+'/')?route.continue():route.abort());
  const page=await context.newPage();
  for(const path of paths){
   const response=await page.goto(base+'/'+path,{waitUntil:'domcontentloaded'});
   assert.equal(response.status(),200,path);
   const trail=page.locator('[data-journey-path]');
   assert.equal(await trail.count(),1,path);assert.ok(await trail.isVisible(),path);
   if(path==='community-school-primary.html')assert.equal(await trail.getByRole('link',{name:'← All classes',exact:true}).count(),1,'the visual separator must not alter the accessible return link');
   const metrics=await trail.evaluate(el=>{
    const style=getComputedStyle(el);const color=getComputedStyle(el.querySelector('a')).color;
    function lum(c){const values=c.match(/[\d.]+/g).slice(0,3).map(x=>Number(x)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);return .2126*values[0]+.7152*values[1]+.0722*values[2];}
    const l=[lum(style.backgroundColor),lum(color)].sort((a,b)=>b-a);
    return {ratio:(l[0]+.05)/(l[1]+.05),trail:el.scrollWidth,width:el.clientWidth,linkHeight:el.querySelector('a').getBoundingClientRect().height};
   });
   assert.ok(metrics.ratio>=4.5,path+' contrast '+metrics.ratio);
   assert.ok(metrics.trail<=metrics.width+1,path+' breadcrumb overflow');
   assert.ok(metrics.linkHeight>=44,path+' tap target');
   if(width===390)await page.screenshot({path:out+'/'+path.replaceAll('/','-')+'.png'});
  }
  await context.close();console.log('PASS '+paths.length+' canonical navigations at '+width+' '+scheme);
 }
}finally{await browser.close();}
