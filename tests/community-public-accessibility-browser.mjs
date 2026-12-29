// Test the public entrance surfaces with axe-core. Public-only; no production
// requests, sign-ins, data, payments or submissions are performed.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {chromium} from 'playwright';
const require=createRequire(import.meta.url);
const base=process.env.COMMUNITY_UI_BASE_URL||'http://127.0.0.1:8176';
const pages='index.html community.html community-departments.html community-account.html school-without-walls.html community-curriculum.html community-school-junior.html library-welcome.html e-library.html speakhub.html mindcheck-community.html community-welfare.html community-skills.html community-events.html community-contribution.html community-media.html community-school-partners.html pages/student-opportunities.html auth/auth.html pages/contact.html'.split(' ');
const browser=await chromium.launch(process.env.COMMUNITY_CHROMIUM_BIN?{executablePath:process.env.COMMUNITY_CHROMIUM_BIN,args:['--no-sandbox']}:{});
const issues=[];
try{
 for(const scheme of ['light','dark']){
  const context=await browser.newContext({viewport:{width:390,height:844},colorScheme:scheme,reducedMotion:'reduce',serviceWorkers:'block'});
  await context.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():r.abort());
  const page=await context.newPage();
  for(const path of pages){
   const response=await page.goto(base+'/'+path,{waitUntil:'domcontentloaded'});
   assert.equal(response.status(),200,path);
   await page.addScriptTag({path:require.resolve('axe-core/axe.min.js')});
   const result=await page.evaluate(async ()=>{
    const r=await axe.run({runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}});
    return r.violations.map(v=>({id:v.id,impact:v.impact,targets:v.nodes.map(n=>n.target)}));
   });
   if(result.length)issues.push({path,scheme,result});
  }
  await context.close();
  console.log('Checked '+pages.length+' public entrances with axe-core in '+scheme+' mode.');
 }
 assert.deepEqual(issues,[],'Public WCAG A/AA browser regression: '+JSON.stringify(issues,null,2));
}finally{await browser.close();}
