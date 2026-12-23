// Verify the exact redesigned public and private-shell assets on the authorized staging origin.
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const origin='https://speakout-portal-staging.web.app';
const paths=['community.html','community-passport.html','community-events.html','community-contribution.html','community-welfare.html','community-media.html','community-kiddies.html','community-offline.html','community-access.html','css/pages/community-access.css','js/community-access.js','js/community-access-packs.js','mindcheck-community.html','community-learning-centre.html','manifest.webmanifest','community-sw.js','css/pages/community-app.css','css/pages/community-passport.css','js/community-passport-model.js','js/community-passport-controller.js','js/community-passport-web.js','js/community-events-web.js','js/firebase-config.js','js/platform-config.js','entrances/reception.html','entrances/academy.html','entrances/library.html','entrances/children.html','entrances/wellbeing.html','entrances/welfare.html','entrances/media.html','entrances/events.html','entrances/contribution.html','entrances/recreation.html','community-curriculum.html','css/pages/community-entrance.css','css/pages/community-curriculum.css','js/community-curriculum.js','js/community-curriculum-model.js','js/community-curriculum-data.js','js/community-weekly-data.js','js/community-teaching-visuals.js','library-welcome.html'];
const digest=b=>createHash('sha256').update(b).digest('hex');
for(const path of paths){
 const expected=digest(await readFile(path));let matched=false;
 for(let attempt=0;attempt<6;attempt++){
  try{
   const response=await fetch(origin+'/'+path,{cache:'no-store',redirect:'error',headers:{'cache-control':'no-cache'},signal:AbortSignal.timeout(20000)});
   if(response.ok&&digest(Buffer.from(await response.arrayBuffer()))===expected){
    if(path==='community-sw.js'||path==='manifest.webmanifest')assert.match(response.headers.get('cache-control')||'',/no-cache|no-store|max-age=0/i);
    matched=true;break;
   }
  }catch{}
  await new Promise(r=>setTimeout(r,3000));
 }
 assert.ok(matched,'Staging Hosting bytes or cache policy differ: '+path);
}
console.log('PASS: exact staging Hosting bytes and PWA revalidation for '+paths.length+' Community assets.');
