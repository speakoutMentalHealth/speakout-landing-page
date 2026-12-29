import {isAcademyWorkspaceRoute} from "../js/academy-workspace-policy.js";
import {readFile} from "node:fs/promises";
import {studentWorkspaceSource} from "./student-workspace-source.mjs";
import {isStudentWorkspaceRoute} from "../js/student-workspace-policy.js";
// UI regression test with mocked Firebase. Does not create users or prove live auth.
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright";
const base=process.env.PORTAL_BASE_URL||"http://127.0.0.1:4173";
const evidence="artifacts/access-gateway/accounts";
await mkdir(evidence,{recursive:true});
const browser=await chromium.launch();
const results=[];
async function fixture(user,fail=false){
  const context=await browser.newContext();
  await context.route('**/*',async route=>{
    const request=route.request(),url=new URL(request.url());
    if(url.origin===new URL(base).origin&&isAcademyWorkspaceRoute(url.pathname))return route.fulfill({contentType:"text/html",body:await readFile(new URL("../workers/platform-api/private/academy-pages/"+url.pathname.split("/").pop(),import.meta.url),"utf8")});
    if(url.origin===new URL(base).origin&&isStudentWorkspaceRoute(url.pathname))return route.fulfill({contentType:"text/html",body:await readFile(new URL("../"+studentWorkspaceSource(url.pathname.slice(1)),import.meta.url),"utf8")});
    if(url.pathname==='/js/firebase-config.js')return route.fulfill({contentType:'text/javascript',body:`export const auth={};export const db={};`});
    if(url.hostname==='www.gstatic.com'&&url.pathname.endsWith('/firebase-auth.js'))return route.fulfill({contentType:'text/javascript',body:`
      let callback;export function onAuthStateChanged(auth, cb){callback=cb;queueMicrotask(()=>cb(${JSON.stringify(user)}));return ()=>{};}
      export async function signOut(){sessionStorage.setItem('qa-signouts',String(Number(sessionStorage.getItem('qa-signouts')||0)+1));if(${fail})throw Error('QA service unavailable');callback?.(null);}
    `});
    if(request.resourceType()==='script'&&!['/js/account-controls.js','/js/account-session.js','/js/learner-appearance.js'].includes(url.pathname))return route.abort();
    if(url.origin!==new URL(base).origin)return route.abort();
    return route.continue();
  });
  return context;
}
try{
  for(const width of [320,390,1280]){
    for(const path of ['index.html','auth.html','contributor.html','my-learning.html','course-player.html','profile.html','student-dashboard.html','parent-results.html','school-results.html','admin-dashboard.html','admin-traffic.html','learning/index.html','pages/academy-native-lessons.html']){
      const context=await fixture({uid:'qa-contributor'}),page=await context.newPage();
      await page.setViewportSize({width,height:844});await page.goto(`${base}/${path}`);
      const account=page.getByRole('navigation',{name:'Account',exact:true});
      const logout=account.getByRole('button',{name:'Logout',exact:true});await logout.waitFor({state:'visible'});
      assert.equal(await account.getByRole('link',{name:'Login',exact:true}).isVisible(),false);
      if(["parent-results.html","school-results.html"].includes(path)){
        assert.ok(await account.evaluate(el=>Boolean(el.closest("header"))),path+" account control should stay in the role header");
        if(await page.locator("#roleNav").count()){
          await page.locator("#roleNav").evaluate(el=>{const button=document.createElement("button");button.id="logoutBtn";button.textContent="Logout";el.append(button);});
          await page.locator("#roleNav #logoutBtn").last().waitFor({state:"hidden"});
        }
        assert.equal(await page.getByRole("button",{name:"Logout",exact:true}).count(),1,path+" visible duplicate logout");
      }
      const box=await logout.boundingBox();assert.ok(box&&box.width>=44&&box.height>=44&&box.x>=0&&box.x+box.width<=width+1,path);
      await logout.focus();assert.equal(await logout.evaluate(el=>el===document.activeElement),true);
      if(path==='contributor.html')await page.screenshot({path:`${evidence}/contributor-${width}.png`,fullPage:false});
      await logout.click();await page.waitForURL(`${base}/auth.html?loggedOut=1`);
      assert.equal(await page.evaluate(()=>sessionStorage.getItem('qa-signouts')),'1');
      results.push({path,width,visibleLogout:true,signedOut:true});await context.close();
    }
  }
  const context=await fixture(null),page=await context.newPage();await page.goto(`${base}/contributor.html`);
  const account=page.getByRole('navigation',{name:'Account',exact:true});await account.getByRole('link',{name:'Login',exact:true}).waitFor({state:'visible'});
  assert.equal(await account.getByRole('button',{name:'Logout',exact:true}).isVisible(),false);await context.close();
  const failing=await fixture({uid:'qa-user'},true),failedPage=await failing.newPage();await failedPage.goto(`${base}/contributor.html`);
  const failedAccount=failedPage.getByRole('navigation',{name:'Account',exact:true});await failedAccount.getByRole('button',{name:'Logout',exact:true}).click();
  await failedAccount.getByText('Could not log out. Please try again.',{exact:true}).waitFor();assert.ok(failedPage.url().endsWith('/contributor.html'));
  assert.equal(await failedAccount.getByRole('button',{name:'Logout',exact:true}).isEnabled(),true);await failing.close();
  // Same-origin appearance must survive navigation and keep real text readable.
  const appearanceContext=await fixture({uid:'qa-learner'});
  const appearancePage=await appearanceContext.newPage();
  await appearancePage.setViewportSize({width:390,height:844});
  await appearancePage.goto(`${base}/my-learning.html`);
  const chooser=appearancePage.getByRole('combobox',{name:'Appearance',exact:true});
  await chooser.waitFor();
  await chooser.selectOption('dark');
  await appearancePage.waitForFunction(()=>document.documentElement.dataset.learnerAppearance==='dark');
  // The catalogue's data module is intentionally mocked by this fixture. Exercise
  // the actual card CSS with a synthetic card rather than a real student record.
  await appearancePage.evaluate(()=>{
    const card=document.createElement('article');card.className='learning-card';
    const title=document.createElement('h3');title.textContent='Synthetic course title';
    card.append(title);document.body.append(card);
  });
  const contrast=async selector=>appearancePage.locator(selector).first().evaluate(el=>{
    const rgb=value=>value.match(/[\d.]+/g).slice(0,3).map(Number);
    const lum=value=>rgb(value).map(c=>{c/=255;return c<=.04045?c/12.92:((c+.055)/1.055)**2.4;}).reduce((sum,c,i)=>sum+c*[.2126,.7152,.0722][i],0);
    let surface=el;
    while(surface&&['rgba(0, 0, 0, 0)','transparent'].includes(getComputedStyle(surface).backgroundColor))surface=surface.parentElement;
    if(!surface)return 0;
    const a=lum(getComputedStyle(el).color),b=lum(getComputedStyle(surface).backgroundColor);
    return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
  });
  assert.ok(await contrast('.learning-card:last-child h3')>=4.5,'dark course title contrast');
  for(const route of ['pages/student-talent.html','talent-school-start.html','talent.html','exams.html']){
    await appearancePage.goto(`${base}/${route}`);
    await chooser.waitFor();
    assert.equal(await chooser.inputValue(),'dark',route);
    await appearancePage.waitForFunction(()=>document.documentElement.dataset.learnerAppearance==='dark');
  }
  await appearancePage.goto(`${base}/talent-school-start.html`);
  await chooser.waitFor();
  assert.ok(await contrast('.talent-hero .talent-journey-link')>=4.5,'dark talent CTA contrast');
  await chooser.selectOption('light');
  await appearancePage.waitForFunction(()=>document.documentElement.dataset.learnerAppearance==='light');
  assert.ok(await contrast('.talent-hero .talent-journey-link')>=4.5,'light talent CTA contrast');
  await appearancePage.goto(`${base}/my-learning.html`);
  await chooser.waitFor();
  assert.equal(await chooser.inputValue(),'light');
  await appearanceContext.close();
  await writeFile(`${evidence}/results.json`,JSON.stringify({mockedFirebase:true,results,signedOutLogin:true,failedLogoutRetry:true},null,2));
  console.log(`Account UI: ${results.length} responsive signed-in/logout cases, signed-out login and failed logout passed.`);
}finally{await browser.close();}
