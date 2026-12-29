// Public browser acceptance. No user data, account mutations or production requests.
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
const base=process.env.COMMUNITY_UI_BASE_URL||'http://127.0.0.1:8176';
const paths=['community.html','community-departments.html','community-campus.html','community-account.html','community-passport.html','school-without-walls.html','community-curriculum.html','community-school-junior.html','community-school-primary.html','community-school-nursery.html','community-school-senior.html','library-welcome.html','e-library.html','speakhub.html','community-skills.html','mindcheck-community.html','community-welfare.html','community-contribution.html','community-events.html','community-media.html','community-school-partners.html','community-digital-inclusion.html','entrances/children.html','index.html','auth.html','community-access.html','community-classroom.html','community-learning-centre.html','community-kiddies.html','community-offline.html','community-academic-preview.html','community-enrolment-pilot.html','campus-tertiary.html','education-departments.html','education-pathways.html','education-volunteer-centre.html','education-department-exams.html','learning-hub.html','learning-resources.html','guided-study-studio.html','virtual-labs.html','talent.html','talent-school-start.html','pages/student-opportunities.html','pages/academy.html','pages/academy-courses.html','pages/volunteer.html','pages/programs.html','pages/contact.html','pages/about.html','entrances/library.html','entrances/reception.html','entrances/academy.html','entrances/welfare.html','entrances/events.html','entrances/media.html','entrances/contribution.html','entrances/recreation.html','entrances/wellbeing.html','pages/article.html','pages/counsellor-pathway.html','pages/impact.html','tv.html','pages/news-stories.html','pages/on-the-move-apply.html','pages/on-the-move-privacy.html','pages/on-the-move-sponsor.html','pages/on-the-move.html','pages/partners-opportunities.html'];
const out='artifacts/community-ui-browser/readability';
await mkdir(out,{recursive:true});
const browser=await chromium.launch(process.env.COMMUNITY_CHROMIUM_BIN?{executablePath:process.env.COMMUNITY_CHROMIUM_BIN,args:['--no-sandbox']}:{});
const failures=[];
try{
 for(const [width,height] of [[320,780],[390,844],[1440,900]])for(const scheme of ['light','dark']){
  const context=await browser.newContext({viewport:{width,height},colorScheme:scheme,reducedMotion:'reduce',serviceWorkers:'block'});
  await context.route('**/*',r=>r.request().url().startsWith(base+'/')||r.request().url().startsWith('data:')?r.continue():r.abort());
  const page=await context.newPage();
  for(const path of paths){
   const response=await page.goto(base+'/'+path,{waitUntil:'domcontentloaded'});
   assert.equal(response.status(),200,path);
   await page.waitForTimeout(150);
   const report=await page.evaluate(()=>{
    const rgba=s=>{const m=s.match(/^rgba?\(([^)]+)\)/);if(!m)return null;const a=m[1].split(/[, ]+/).map(Number);return [a[0],a[1],a[2],a[3]??1]};
    const lum=rgb=>rgb.slice(0,3).map(n=>n/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((a,x,i)=>a+x*[.2126,.7152,.0722][i],0);
    const ratio=(a,b)=>(Math.max(lum(a),lum(b))+.05)/(Math.min(lum(a),lum(b))+.05);
    // Composite translucent colours over their actual ancestor surfaces.
    // A gradient/photo cannot be evaluated by this simple sampler; it is not
    // counted as passing contrast. Review those visually, separately.
    const background=el=>{const chain=[];for(let n=el;n;n=n.parentElement){const s=getComputedStyle(n),c=rgba(s.backgroundColor);if(s.backgroundImage!=='none')return null;if(c&&c[3])chain.push(c);if(c?.[3]===1)break;}
     let out=[255,255,255];for(const c of chain.reverse())out=out.map((n,i)=>n*(1-c[3])+c[i]*c[3]);return out;};
    const contrast=[],clipped=[],seen=new Set();
    for(const el of document.querySelectorAll('body *')){
     const t=[...el.childNodes].filter(n=>n.nodeType===3).map(n=>n.textContent.trim()).join(' ').trim();
     if(!t||!el.getClientRects().length||el.closest('[hidden],[aria-hidden="true"],.skip-link'))continue;
     const s=getComputedStyle(el),r=el.getBoundingClientRect();
     if(s.visibility!=='visible'||s.display==='none'||+s.opacity<.95||r.width<2||r.height<2)continue;
     const c=rgba(s.color),b=background(el);
     if(c&&b&&c[3]>=.95){
      const value=ratio(c,b),size=parseFloat(s.fontSize),limit=size>=24||(size>=18.66&&parseInt(s.fontWeight)>=700)?3:4.5;
      const key=el.tagName+' '+String(el.className)+' '+s.color+' '+b.join(',');
      if(value+.02<limit&&!seen.has(key)){seen.add(key);contrast.push(t.slice(0,70)+' ('+value.toFixed(2)+':1, needs '+limit+':1)')}
     }
     if(el.matches('.feature-copy h3,.feature-copy p,.as-place h3,.as-place p')){
      if(el.scrollWidth>el.clientWidth+1)clipped.push(t.slice(0,70));
     }
    }
    return {contrast,clipped,overflow:document.documentElement.scrollWidth-innerWidth};
   });
   if(report.contrast.length||report.clipped.length||report.overflow>1)failures.push({path,width,scheme,...report});
   if(path==='library-welcome.html'&&width<=390){
    const header=await page.locator('.welcome-header').evaluate(el=>({height:el.getBoundingClientRect().height,brand:el.querySelector('.welcome-brand').getBoundingClientRect().top,account:el.querySelector('.welcome-account').getBoundingClientRect().top,links:[...el.querySelectorAll(':scope>nav a')].map(a=>({height:a.getBoundingClientRect().height,width:a.getBoundingClientRect().width,overflow:a.scrollWidth>a.clientWidth+1}))}));
    assert.ok(header.height<=125,'mobile library header should stay compact');
    assert.ok(Math.abs(header.brand-header.account)<14,'sign in stays alongside brand');
    assert.equal(header.links.length,4);assert.ok(header.links.every(a=>a.height>=44&&!a.overflow),'all four library links remain readable and tappable');
    await page.screenshot({path:out+'/library-'+width+'-'+scheme+'.png'});
   }
   if(path==='community.html'){
    await page.locator('.feature-heading').scrollIntoViewIfNeeded();
    await page.screenshot({path:out+'/community-'+width+'-'+scheme+'.png'});
    // Explicit appearance overrides must never bleed into the fixed light shell.
    await page.evaluate(()=>document.documentElement.dataset.learnerAppearance='dark');
    const palette=await page.locator('.feature-copy h3').first().evaluate(el=>getComputedStyle(el).color);
    assert.equal(palette,'rgb(23, 60, 57)','dark appearance must not alter the light card foreground');
    if(width===320)assert.equal(await page.locator('.feature-grid').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),1,'320px must not force clipped two-column cards');
   }
  }
  await context.close();
  console.log('Checked '+paths.length+' public pages: '+width+'px '+scheme);
 }
 assert.deepEqual(failures,[],'Public readability/overflow regressions: '+JSON.stringify(failures,null,2));
}finally{await browser.close();}
