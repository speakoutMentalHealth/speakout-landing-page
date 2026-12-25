/* SpeakOut public PWA only. No credentialed or arbitrary runtime caching. */
'use strict';
const SCOPE = new URL(self.registration.scope);
const PREFIX = 'speakout-community-'+encodeURIComponent(SCOPE.pathname)+'-';
const VERSION = 'v20'; // Bump whenever the shell or offline collection changes.
const SHELL = PREFIX+VERSION+'-shell';
const LEARNING = PREFIX+VERSION+'-learning';
const SHELL_PATHS = Object.freeze([
  'community.html','community-departments.html','community-campus.html','community-offline.html','manifest.webmanifest',
  'css/pages/community-app.css','css/pages/community-pwa.css','js/community-app.js','js/community-pwa.js','js/legacy-page-links.js',
  'images/logo.png','images/community.webp','images/teen-learning.webp','images/student-resources.webp','images/school-club.webp','images/radio-interview.webp',
  'images/pwa/icon-192.png','images/pwa/icon-512.png','images/pwa/icon-maskable-512.png','images/pwa/apple-touch-icon.png'
]);
const LEARNING_PATHS = Object.freeze([
  'community-curriculum.html','guided-study-studio.html','virtual-labs.html','virtual-lab-activity.html','community-learning-centre.html','community-access.html',
  'early-years-counting-pack.html','primary-home-learning-packs.html','upper-primary-home-learning-packs.html','junior-secondary-home-learning-packs.html','senior-secondary-home-learning-packs.html',
  'primary-science-home-learning-packs.html','secondary-science-home-learning-packs.html','social-civic-home-learning-packs.html',
  'css/pages/community-access.css','js/community-access.js','js/community-access-packs.js',
  'css/pages/community-entrance.css','css/pages/community-curriculum.css','js/community-curriculum.js','js/community-curriculum-model.js','js/community-curriculum-data.js','js/community-weekly-data.js','js/community-teaching-visuals.js','js/community-core-practice-data.js','js/community-subject-bank.js','js/community-course-data.js','js/community-course-expansion-data.js','js/community-practice-store.js',
  'css/learning-shared-theme.css','css/pages/community-surface-system.css','css/pages/education-campus-v3.css','css/pages/education-experience-v2.css','css/pages/education-studio.css','css/pages/education-page-navigation.css','css/pages/virtual-labs.css',
  'js/guided-study-studio.js','js/guided-study-model.js','js/virtual-labs.js','js/virtual-labs-model.js','js/community-planner.js','js/community-planner-model.js'
]);
const shellUrls = new Set(SHELL_PATHS.map(path=>new URL(path,SCOPE).href));
const learningUrls = new Set(LEARNING_PATHS.map(path=>new URL(path,SCOPE).href));
const communityUrl = new URL('community.html',SCOPE).href;
const offlineUrl = new URL('community-offline.html',SCOPE).href;
const labActivityUrl = new URL('virtual-lab-activity.html',SCOPE).href;
const LAB_QUERIES = new Set(['?lab=fractions','?lab=balance','?lab=circuit','?lab=logic']);
const RELEASE_QUERY = '?v=20261223-course6';
const releaseUrls = new Set([
  'css/pages/community-entrance.css','css/pages/community-curriculum.css','js/community-curriculum.js','js/community-curriculum-model.js','js/community-weekly-data.js','js/community-teaching-visuals.js','js/community-core-practice-data.js','js/community-subject-bank.js','js/community-course-data.js','js/community-course-expansion-data.js','js/community-practice-store.js'
].map(path=>new URL(path,SCOPE).href));
function cacheFor(request){
  if(request.method!=='GET'||request.headers.has('Authorization')||request.headers.has('Range'))return null;
  const url=new URL(request.url);
  // Allow only the four public lab selectors and the exact release query on eleven static assets.
  // Normalize these to their explicitly downloaded public files. All other queries,
  // authentication routes, APIs and external requests pass through untouched.
  if(url.origin!==SCOPE.origin)return null;
  if(url.search){
    const clean=url.origin+url.pathname;
    if(!(LAB_QUERIES.has(url.search)&&clean===labActivityUrl)&&!(url.search===RELEASE_QUERY&&releaseUrls.has(clean)))return null;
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
