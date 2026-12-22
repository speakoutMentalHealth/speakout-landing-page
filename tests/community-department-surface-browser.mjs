// Visual-only checks of actual documents in a local static server. NO production network,
// authentication, data, submissions, or modified access controls. Protected screenshots
// are explicitly static layout references; live member workflows require staging tests.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
import { SURFACE_PAGES, REPRESENTATIVE } from './community-surface-inventory.mjs';
const base=process.env.COMMUNITY_UI_BASE_URL||'http://127.0.0.1:8176';
const out='artifacts/community-ui-browser/connected-surfaces';
const entries=Object.entries(SURFACE_PAGES).flatMap(([family,pages])=>pages.map(path=>({family,path})));
const reps=new Set(REPRESENTATIVE);
await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true});
try{
  const context=await browser.newContext({javaScriptEnabled:false,deviceScaleFactor:1,reducedMotion:'reduce'});
  await context.route('**/*',route=>new URL(route.request().url()).origin===new URL(base).origin?route.continue():route.abort());
  const page=await context.newPage();
  for(const {family,path} of entries){
    const widths=reps.has(path)?[390,1440,768,320]:family==='academy'?[390,1440]:[390];
    for(const width of widths){
      await page.setViewportSize({width,height:width>1000?1000:width>600?1024:844});
      const response=await page.goto(base+'/'+path,{waitUntil:'load',timeout:25000});
      assert.equal(response?.status(),200,path);
      const metrics=await page.evaluate(()=>{
        const body=document.body, link=document.querySelector('link[data-community-design]');
        const sheet=link?.sheet;
        if(!sheet)return {missing:true};
        const computed=getComputedStyle(body);
        const rail=body.dataset.communitySurface==='academy'&&innerWidth>=1120?document.querySelector('.edu-navigation')?.getBoundingClientRect():null;
        const active={
          rail:rail?{left:rail.left,right:rail.right,mainLeft:document.querySelector('main')?.getBoundingClientRect().left||0}:null,
          family:body.dataset.communitySurface,
          radius:computed.getPropertyValue('--cs-radius').trim(),
          tap:computed.getPropertyValue('--cs-tap').trim(),
          width:document.documentElement.scrollWidth,
          viewport:innerWidth,
          header:document.querySelector('header')?.getBoundingClientRect().width||0,
          linkHeight:document.querySelector('.cs-community-link')?document.querySelector('.cs-community-link').getBoundingClientRect().height:null
        };
        sheet.disabled=true;
        const baseline=document.documentElement.scrollWidth;
        sheet.disabled=false;
        return {...active,baseline};
      });
      assert.ok(!metrics.missing,path+' shared stylesheet missing');
      assert.equal(metrics.family,family,path);
      assert.ok(['20px','24px'].includes(metrics.radius),path+' radius '+metrics.radius);
      assert.equal(metrics.tap,'44px',path);
      // Existing legacy overflow is not masked; this pass must not introduce new document overflow.
      assert.ok(metrics.width<=Math.max(metrics.viewport,metrics.baseline)+2,path+' new horizontal overflow '+JSON.stringify(metrics));
      if(metrics.linkHeight!==null)assert.ok(metrics.linkHeight>=44,path+' return link invisible or smaller than 44px: '+metrics.linkHeight);
      if(metrics.rail){
        assert.ok(Math.abs(metrics.rail.left)<=1,path+' desktop rail must remain fixed to the viewport: '+JSON.stringify(metrics.rail));
        assert.ok(metrics.rail.mainLeft>=metrics.rail.right-1,path+' desktop rail must not overlap main content: '+JSON.stringify(metrics.rail));
      }
      if(reps.has(path)){
        const file=path.replaceAll('/','-').replace('.html','');
        await page.screenshot({path:`${out}/${file}-${width}-static.png`,animations:'disabled'});
      }
    }
    console.log('PASS: '+path+' '+family+' '+widths.join('/')+'px');
  }
  await context.close();
}finally{await browser.close()}
