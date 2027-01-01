/* SpeakOut public PWA only. No credentialed or arbitrary runtime caching. */
'use strict';
const SCOPE = new URL(self.registration.scope);
const PREFIX = 'speakout-community-'+encodeURIComponent(SCOPE.pathname)+'-';
const VERSION = 'v34'; // Bump whenever the shell or offline collection changes.
const SHELL = PREFIX+VERSION+'-shell';
const LEARNING = PREFIX+VERSION+'-learning';
const SHELL_PATHS = Object.freeze([
  'community.html','community-departments.html','community-campus.html','community-offline.html','community-skills.html','community-school-partners.html','community-digital-inclusion.html','manifest.webmanifest',
  'css/pages/community-app.css','css/pages/community-pwa.css','js/community-app.js','js/community-pwa.js','js/legacy-page-links.js',
  'images/logo.png','images/logo-256.webp',
  'images/pwa/icon-192.png','images/pwa/icon-512.png','images/pwa/icon-maskable-512.png','images/pwa/apple-touch-icon.png'
]);
// Optional photography is available after an explicit offline download, not automatic shell installation.
const LEARNING_PATHS = Object.freeze([
  'js/community-reviewed-lessons-013.js',
  'js/community-reviewed-013/017.js',
  'js/community-reviewed-013/018.js',
  'js/community-reviewed-013/019.js',
  'js/community-reviewed-013/020.js',
  'js/community-reviewed-013/021.js',
  'js/community-reviewed-013/022.js',
  'js/community-reviewed-013/023.js',
  'js/community-reviewed-013/024.js',
  'js/community-reviewed-013/025.js',
  'js/community-reviewed-013/026.js',
  'js/community-reviewed-013/027.js',
  'js/community-reviewed-013/028.js',
  'js/community-reviewed-013/029.js',
  'js/community-reviewed-013/030.js',
  'js/community-reviewed-013/031.js',
  'js/community-reviewed-013/032.js',
  'js/community-reviewed-013/033.js',
  'js/community-reviewed-013/034.js',
  'js/community-reviewed-013/035.js',
  'js/community-reviewed-013/036.js',
  'js/community-reviewed-013/037.js',
  'js/community-reviewed-013/038.js',
  'js/community-reviewed-013/039.js',
  'js/community-reviewed-013/040.js',
  'js/community-reviewed-013/041.js',
  'js/community-reviewed-013/042.js',
  'js/community-reviewed-013/043.js',
  'js/community-reviewed-013/044.js',
  'js/community-reviewed-013/045.js',
  'js/community-reviewed-013/046.js',
  'js/community-reviewed-013/047.js',
  'js/community-reviewed-013/048.js',
  'js/community-reviewed-013/049.js',
  'js/community-reviewed-013/050.js',
  'js/community-reviewed-013/051.js',
  'js/community-reviewed-013/052.js',
  'js/community-reviewed-013/053.js',
  'js/community-reviewed-013/054.js',
  'js/community-reviewed-013/055.js',
  'js/community-reviewed-013/056.js',
  'js/community-reviewed-013/057.js',
  'js/community-reviewed-013/058.js',
  'js/community-reviewed-013/059.js',
  'js/community-reviewed-013/060.js',
  'js/community-reviewed-013/061.js',
  'js/community-reviewed-013/062.js',
  'js/community-reviewed-013/063.js',
  'js/community-reviewed-013/064.js',
  'js/community-reviewed-013/065.js',
  'js/community-reviewed-013/066.js',
  'js/community-reviewed-013/067.js',
  'js/community-reviewed-013/068.js',
  'js/community-reviewed-013/069.js',
  'js/community-reviewed-013/070.js',
  'js/community-reviewed-013/071.js',
  'js/community-reviewed-013/072.js',
  'js/community-reviewed-013/073.js',
  'js/community-reviewed-013/074.js',
  'js/community-reviewed-013/075.js',
  'js/community-reviewed-013/163.js',
  'js/community-reviewed-013/164.js',
  'js/community-reviewed-013/165.js',
  'js/community-reviewed-013/166.js',
  'js/community-reviewed-013/167.js',
  'js/community-reviewed-013/307.js',
  'js/community-reviewed-013/308.js',
  'js/community-reviewed-013/309.js',
  'js/community-reviewed-013/310.js',
  'js/community-reviewed-013/311.js',
  'js/community-reviewed-013/505.js',
  'js/community-reviewed-013/506.js',
  'js/community-reviewed-013/507.js',
  'js/community-reviewed-013/508.js',
  'js/community-reviewed-013/619.js',
  'js/community-reviewed-013/620.js',
  'js/community-reviewed-013/621.js',
  'js/community-reviewed-013/622.js',
  'js/community-reviewed-013/733.js',
  'js/community-reviewed-013/734.js',
  'js/community-reviewed-013/735.js',
  'js/community-reviewed-013/736.js',
  'js/community-reviewed-013/738.js',
  'images/community.webp','images/teen-learning.webp','images/student-resources.webp','images/school-club.webp','images/radio-interview.webp',
  // The school door policy statically imports the public editorial webinar catalogue.
  // Include this static file only, never live registration, meeting or member records.
  'js/community-entry-links.js','js/community-entry-policy.js','js/profile-approval.js','js/speakout-live-catalogue.js','community-curriculum.html','community-classroom.html','community-school-nursery.html','community-school-primary.html','community-school-junior.html','community-school-senior.html','images/speakout-school-corridor.webp','images/speakout-classroom-interiors.webp','css/pages/campus-journey.css','css/pages/community-journey-system.css','css/pages/community-classroom.css','js/community-classroom-entry.js','js/community-classroom.js','guided-study-studio.html','virtual-labs.html','virtual-lab-activity.html','community-learning-centre.html','community-access.html',
  'early-years-counting-pack.html','primary-home-learning-packs.html','upper-primary-home-learning-packs.html','junior-secondary-home-learning-packs.html','senior-secondary-home-learning-packs.html',
  'primary-science-home-learning-packs.html','secondary-science-home-learning-packs.html','social-civic-home-learning-packs.html',
  'css/pages/community-access.css','js/community-access.js','js/community-access-packs.js',
  'css/pages/community-entrance.css','css/pages/community-curriculum.css','js/community-curriculum.js','js/community-curriculum-model.js','js/community-curriculum-data.js','js/community-weekly-data.js','js/community-teaching-visuals.js','js/community-core-practice-data.js','js/community-subject-bank.js','js/community-course-data.js','js/community-course-expansion-data.js','js/community-practice-store.js',
  'js/community-course-accounting-data.js','js/community-course-agriculture-ss-1-3-data.js','js/community-course-arabic-language-jss-1-3-data.js',
  'js/community-course-arabic-language-primary-1-3-data.js','js/community-course-arabic-language-primary-4-6-data.js','js/community-course-arabic-ss-1-3-data.js',
  'js/community-course-basic-science-primary-1-3-assessments-data.js','js/community-course-basic-science-technology-primary-4-6-assessments-data.js','js/community-course-beauty-cosmetology-jss-1-3-data.js',
  'js/community-course-beauty-cosmetology-ss-1-3-data.js','js/community-course-biology-ss-1-3-assessments-data.js','js/community-course-catering-craft-ss-1-3-data.js',
  'js/community-course-chemistry-ss-1-3-assessments-data.js','js/community-course-christian-religious-studies-ss-1-3-data.js','js/community-course-citizenship-heritage-data.js',
  'js/community-course-commerce-data.js','js/community-course-computer-hardware-jss-1-3-data.js','js/community-course-computer-hardware-ss-1-3-data.js',
  'js/community-course-creative-arts-jss-1-3-data.js','js/community-course-creative-arts-primary-1-3-data.js','js/community-course-creative-arts-primary-4-6-data.js',
  'js/community-course-economics-data.js','js/community-course-fashion-design-jss-1-3-data.js','js/community-course-fashion-design-ss-1-3-data.js',
  'js/community-course-foods-nutrition-ss-1-3-data.js','js/community-course-french-jss-1-3-data.js','js/community-course-french-primary-4-6-data.js',
  'js/community-course-french-ss-1-3-data.js','js/community-course-geography-data.js','js/community-course-government-data.js',
  'js/community-course-health-education-ss-1-3-data.js','js/community-course-home-management-ss-1-3-data.js','js/community-course-horticulture-jss-1-3-data.js',
  'js/community-course-horticulture-ss-1-3-data.js','js/community-course-intermediate-science-jss-1-3-assessments-data.js','js/community-course-islamic-studies-ss-1-3-data.js',
  'js/community-course-literature-in-english-data.js','js/community-course-livestock-jss-1-3-data.js','js/community-course-livestock-ss-1-3-data.js',
  'js/community-course-marketing-data.js','js/community-course-music-ss-1-3-data.js','js/community-course-nigerian-history-jss-1-3-data.js',
  'js/community-course-nigerian-history-primary-1-3-data.js','js/community-course-nigerian-history-primary-4-6-data.js','js/community-course-nigerian-history-ss-1-3-data.js',
  'js/community-course-pathway-christian-religious-studies-jss-1-3-data.js','js/community-course-pathway-christian-religious-studies-primary-1-3-data.js','js/community-course-pathway-christian-religious-studies-primary-4-6-data.js',
  'js/community-course-pathway-data.js','js/community-course-pathway-hausa-jss-1-3-data.js','js/community-course-pathway-hausa-primary-1-3-data.js',
  'js/community-course-pathway-hausa-primary-4-6-data.js','js/community-course-pathway-hausa-ss-1-3-data.js','js/community-course-pathway-igbo-jss-1-3-data.js',
  'js/community-course-pathway-igbo-primary-1-3-data.js','js/community-course-pathway-igbo-primary-4-6-data.js','js/community-course-pathway-igbo-ss-1-3-data.js',
  'js/community-course-pathway-islamic-studies-jss-1-3-data.js','js/community-course-pathway-islamic-studies-primary-1-3-data.js','js/community-course-pathway-islamic-studies-primary-4-6-data.js',
  'js/community-course-pathway-yoruba-jss-1-3-data.js','js/community-course-pathway-yoruba-primary-1-3-data.js','js/community-course-pathway-yoruba-primary-4-6-data.js',
  'js/community-course-pathway-yoruba-ss-1-3-data.js','js/community-course-physical-education-ss-1-3-data.js','js/community-course-physical-health-education-jss-1-3-data.js',
  'js/community-course-physical-health-education-primary-1-3-data.js','js/community-course-physical-health-education-primary-4-6-data.js','js/community-course-physics-ss-1-3-assessments-data.js',
  'js/community-course-social-citizenship-jss-1-3-data.js','js/community-course-social-citizenship-primary-1-3-data.js','js/community-course-social-citizenship-primary-4-6-data.js',
  'js/community-course-solar-photovoltaic-jss-1-3-data.js','js/community-course-solar-photovoltaic-ss-1-3-data.js','js/community-course-technical-drawing-data.js',
  'js/community-course-visual-arts-data.js',
  'css/pages/learning-continuity.css','css/learning-shared-theme.css','css/pages/community-surface-system.css','css/pages/education-campus-v3.css','css/pages/education-experience-v2.css','css/pages/education-studio.css','css/pages/education-page-navigation.css','css/pages/virtual-labs.css',
  'js/guided-study-studio.js','js/guided-study-model.js','js/virtual-labs.js','js/virtual-labs-model.js','js/community-planner.js','js/community-planner-model.js'
]);
const shellUrls = new Set(SHELL_PATHS.map(path=>new URL(path,SCOPE).href));
const learningUrls = new Set(LEARNING_PATHS.map(path=>new URL(path,SCOPE).href));
const communityUrl = new URL('community.html',SCOPE).href;
const offlineUrl = new URL('community-offline.html',SCOPE).href;
const labActivityUrl = new URL('virtual-lab-activity.html',SCOPE).href;
const LAB_QUERIES = new Set(['?lab=fractions','?lab=balance','?lab=circuit','?lab=logic']);
const CONTINUITY_CSS = new URL('css/pages/learning-continuity.css',SCOPE).href;
const RELEASE_QUERY = '?v=20261223-course6';
const releaseUrls = new Set([
  'css/pages/community-entrance.css','css/pages/community-curriculum.css','js/community-curriculum.js','js/community-curriculum-model.js','js/community-weekly-data.js','js/community-teaching-visuals.js','js/community-core-practice-data.js','js/community-subject-bank.js','js/community-course-data.js','js/community-course-expansion-data.js','js/community-practice-store.js'
].map(path=>new URL(path,SCOPE).href));
const PATHWAY_RELEASE_QUERY = '?v=20261225-pathways1';
const pathwayReleaseUrls = new Set(['css/pages/community-curriculum.css','js/community-curriculum.js','js/community-curriculum-model.js','js/community-course-pathway-data.js'].map(path=>new URL(path,SCOPE).href));
const LEARNER_QUERY='?v=20261226-learner1';
const SCHOOL_QUERY='?v=20261226-school1';
const PLAYER_QUERY='?v=20261226-player1';
const FOCUS_QUERY='?v=20261227-focus1';
const REVIEWED_QUERY='?v=20261230-reviewed013';
const reviewedUrls=new Set(['css/pages/community-classroom.css','css/pages/community-curriculum.css','js/community-classroom.js','js/community-curriculum.js'].map(path=>new URL(path,SCOPE).href));
const playerUrls=new Set(['css/pages/community-classroom.css','js/community-classroom.js'].map(path=>new URL(path,SCOPE).href));
const learnerUrls=new Set(['css/pages/community-classroom.css','js/community-classroom-entry.js','js/community-classroom.js'].map(path=>new URL(path,SCOPE).href));
function cacheFor(request){
  if(request.method!=='GET'||request.headers.has('Authorization')||request.headers.has('Range'))return null;
  const url=new URL(request.url);
  // Fragments are browser-only navigation state, not network or cache identity.
  url.hash='';
  if(url.search==='?v=20261229-lowdata1'){
    const path=url.href.split('?')[0];
    if(['js/community-app.js','css/pages/community-app.css'].some(asset=>path===new URL(asset,SCOPE).href))return {name:SHELL,url:path};
  }
  if(url.search==='?v=20261229-contrast1' && url.href.split('?')[0]===new URL('css/pages/community-app.css',SCOPE).href)return {name:SHELL,url:new URL('css/pages/community-app.css',SCOPE).href};
  if(url.search==='?v=20261227-journey1' && url.href.split('?')[0]===new URL('css/pages/community-journey-system.css',SCOPE).href)return {name:LEARNING,url:new URL('css/pages/community-journey-system.css',SCOPE).href};
  if(url.search==='?v=20261225' && url.href.split('?')[0]===CONTINUITY_CSS)return {name:LEARNING,url:CONTINUITY_CSS};
  // Allow only the four public lab selectors and the exact approved release queries on listed static assets.
  // Normalize these to their explicitly downloaded public files. All other queries,
  // authentication routes, APIs and external requests pass through untouched.
  if(url.origin!==SCOPE.origin)return null;
  if(url.search){
    const clean=url.origin+url.pathname;
    if(!(LAB_QUERIES.has(url.search)&&clean===labActivityUrl)&&!(url.search===RELEASE_QUERY&&releaseUrls.has(clean))&&!(url.search===PATHWAY_RELEASE_QUERY&&pathwayReleaseUrls.has(clean))&&!(url.search===REVIEWED_QUERY&&reviewedUrls.has(clean))&&!((url.search===LEARNER_QUERY||url.search===SCHOOL_QUERY)&&learnerUrls.has(clean))&&!((url.search===PLAYER_QUERY||url.search===FOCUS_QUERY)&&playerUrls.has(clean)))return null;
    url.search='';
  }
  if(shellUrls.has(url.href))return {name:SHELL,url:url.href};
  if(learningUrls.has(url.href))return {name:LEARNING,url:url.href};
  return null;
}
function contentTypeMatches(url,type){
  const p=new URL(url).pathname;
  if(p.endsWith('.html'))return /^text\/html\b/i.test(type);
  if(p.endsWith('.css'))return /^text\/css\b/i.test(type);
  if(p.endsWith('.js'))return /^(?:text|application)\/(?:javascript|ecmascript|x-javascript)\b/i.test(type);
  if(p.endsWith('.webmanifest'))return /^(?:application\/(?:manifest\+json|json)|text\/plain)\b/i.test(type);
  if(p.endsWith('.png'))return /^image\/png\b/i.test(type);
  if(p.endsWith('.webp'))return /^image\/webp\b/i.test(type);
  return false;
}
async function publicResponse(url){
  // Explicitly omit authentication cookies/headers and reject redirects. Never store a private/no-store or varied-by-identity response.
  const request=new Request(url,{credentials:'omit',cache:'no-store',redirect:'error'});
  const response=await fetch(request);
  const type=response.headers.get('Content-Type')||'';
  const cacheControl=response.headers.get('Cache-Control')||'';
  const vary=response.headers.get('Vary')||'';
  if(!response.ok||response.redirected||response.type!=='basic'||response.url!==url||!contentTypeMatches(url,type)||
     /(?:^|,)\s*(?:private|no-store)\b/i.test(cacheControl)||/(?:^|,)\s*(?:cookie|authorization|\*)\s*(?:,|$)/i.test(vary)){
    throw new Error('Public resource unavailable: '+new URL(url).pathname);
  }
  return [request,response];
}
async function saveSet(name,urls){
  // Fetch and validate every entry before writing. A failed or partial download is never reported as saved.
  const entries=await Promise.all([...urls].map(publicResponse));
  const cache=await caches.open(name);
  try{await Promise.all(entries.map(([request,response])=>cache.put(request,response)));}
  catch(error){await caches.delete(name);throw error;}
}
async function complete(name,urls){
  if(!await caches.has(name))return false;
  const cache=await caches.open(name);
  const entries=await Promise.all([...urls].map(url=>cache.match(url)));
  return entries.every(Boolean);
}
self.addEventListener('install',event=>{
  // A new version waits for existing windows to close. Do not force incompatible updates.
  event.waitUntil(saveSet(SHELL,shellUrls));
});
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    const names=await caches.keys();
    // Old versions are deleted only after the new shell has installed.
    // Do not silently re-download or serve old learning code after an update.
    // The UI reports that the new collection needs to be saved again.
    await Promise.all(names.filter(name=>name.startsWith(PREFIX)&&name!==SHELL&&name!==LEARNING).map(name=>caches.delete(name)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch',event=>{
  const entry=cacheFor(event.request);
  if(!entry)return;
  const {name,url}=entry;
  event.respondWith((async()=>{
    // Online requests retain their credentials and normal responses, but bypass the
    // browser HTTP cache so removing a public download really removes its offline copy.
    // Never write them to Cache Storage. Only prevalidated anonymous responses are fallbacks.
    try{return await fetch(event.request,{cache:'no-store'});}
    catch(error){
      const cached=await caches.has(name)?await (await caches.open(name)).match(url):undefined;
      if(cached)return cached;
      if(event.request.mode==='navigate'){
        const shell=await caches.open(SHELL);
        const offline=await shell.match(offlineUrl);
        if(offline&&event.request.url!==offlineUrl)return Response.redirect(offlineUrl,302);
      }
      throw error;
    }
  })());
});
let pending=Promise.resolve();
self.addEventListener('message',event=>{
  const port=event.ports?.[0];
  if(!port||!event.source?.url)return;
  const source=new URL(event.source.url);
  source.hash='';
  if(source.href!==communityUrl)return;
  const action=event.data?.action;
  if(!['status','save','remove'].includes(action))return;
  // Serialize commands across windows, so a remove cannot race a download.
  const operation=pending.catch(()=>{}).then(async()=>{
    if(action==='save')await saveSet(LEARNING,learningUrls);
    if(action==='remove')await caches.delete(LEARNING);
    return {ok:true,saved:await complete(LEARNING,learningUrls)};
  });
  pending=operation.catch(()=>{});
  event.waitUntil(operation.then(value=>port.postMessage(value),()=>port.postMessage({ok:false})));
});
