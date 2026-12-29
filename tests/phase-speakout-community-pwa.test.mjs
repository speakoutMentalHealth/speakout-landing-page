import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8');
const worker=read('community-sw.js'),client=read('js/community-pwa.js'),page=read('community.html'),offline=read('community-offline.html'),manifest=JSON.parse(read('manifest.webmanifest'));
const list=name=>JSON.parse(worker.match(new RegExp('const '+name+' = Object\\.freeze\\((\\[[\\s\\S]*?\\])\\);'))[1].replaceAll("'",'"'));
const shell=list('SHELL_PATHS'),learning=list('LEARNING_PATHS');
test('installable app has stable relative identity, scope, entry, and genuine PNG app icons',()=>{
  assert.equal(manifest.id,'/speakout-community');assert.equal(manifest.start_url,'./community.html');assert.equal(manifest.scope,'./');assert.equal(manifest.display,'standalone');
  assert.match(page,/<link rel="manifest" href="manifest\.webmanifest">/);assert.match(page,/apple-touch-icon/);assert.match(page,/id="pwa-install"/);
  for(const icon of manifest.icons){
    const [w,h]=icon.sizes.split('x').map(Number),buf=readFileSync(new URL('../'+icon.src,import.meta.url));
    assert.equal(buf.readUInt32BE(16),w);assert.equal(buf.readUInt32BE(20),h);assert.equal(buf.subarray(1,4).toString(),'PNG');
  }
  assert.ok(manifest.icons.some(x=>x.purpose==='maskable'&&x.sizes==='512x512'));
});
test('cache policy is an explicit complete public-only inventory with anonymous verified downloads',()=>{
  const all=[...shell,...learning];assert.equal(new Set(all).size,all.length);
  assert.ok(shell.includes('community.html'));assert.ok(shell.includes('images/logo-256.webp'),'the compact logo is available offline');assert.ok(shell.includes('community-offline.html'));assert.ok(learning.includes('virtual-labs.html'));
  for(const p of all){
    assert.ok(existsSync(resolve(p)),p);assert.doesNotMatch(p,/(?:auth|account|admin|dashboard|credential-passport|book-reader|payments|records|firestore|api|firebase)[./-]/i,p);
    assert.doesNotMatch(p,/^\/|https?:|\?|\.\./);
  }
  for(const photo of ['images/community.webp','images/teen-learning.webp','images/student-resources.webp','images/school-club.webp','images/radio-interview.webp']){
    assert.ok(!shell.includes(photo),photo+' must not download on shell install');
    assert.ok(learning.includes(photo),photo+' available for explicit offline learning');
  }
  assert.match(worker,/credentials:'omit'/);assert.match(worker,/redirect:'error'/);assert.match(worker,/response\.redirected/);assert.match(worker,/no-store/);assert.match(worker,/url\.search/);assert.match(worker,/request\.method!=='GET'/);assert.match(worker,/request\.headers\.has\('Authorization'\)/);
  assert.match(worker,/Never write them to Cache Storage/);
  assert.match(worker,/fetch\(event\.request,\{cache:'no-store'\}\)/);
  assert.match(worker,/credentials:'omit',cache:'no-store'/);
  assert.match(worker,/name\.startsWith\(PREFIX\)/);
  assert.doesNotMatch(client,/localStorage|sessionStorage|indexedDB|document\.cookie|firebase/);
});
test('offline collection lists every offline learning page and excludes private account routes',()=>{
  const htmlFiles=learning.filter(x=>x.endsWith('.html'));assert.equal(htmlFiles.length,19);
  for(const route of htmlFiles.filter(x=>x!=='virtual-lab-activity.html'))assert.ok(offline.includes('href="'+route+(route==='community-classroom.html'?'#primary-1':'')+'"'),route);
  assert.match(worker,/LAB_QUERIES = new Set\(\['\?lab=fractions','\?lab=balance','\?lab=circuit','\?lab=logic'\]\)/);
  assert.match(offline,/not yet educator-approved or curriculum-certified/);
  assert.match(offline,/Member accounts, private records/);
  assert.ok(!learning.some(path=>/community-member-|community-study-progress/.test(path)));
  assert.match(page,/The offline collection does not save sign-in credentials/);
  assert.match(page,/<script type="module" src="js\/account-controls\.js"><\/script>/);
  assert.match(client,/window\.top!==window\.self/);assert.match(client,/another site worker is active/);
});

test('service-worker execution rejects protected and arbitrary query requests and updates/removes only its public cache',async()=>{
  const {runInNewContext}=await import('node:vm');
  const scope='https://example.test/app/';
  const listeners={},memory=new Map(),requests=[];
  let deny=false,offlineMode=false;
  const key=r=>typeof r==='string'?r:r.url;
  const cacheStorage={
    has:async name=>memory.has(name),
    keys:async()=>[...memory.keys()],
    delete:async name=>memory.delete(name),
    open:async name=>{
      if(!memory.has(name))memory.set(name,new Map());
      const entries=memory.get(name);
      return {put:async(r,value)=>entries.set(key(r),value),match:async r=>entries.get(key(r))};
    }
  };
  const mime=url=>url.endsWith('.html')?'text/html':url.endsWith('.js')?'text/javascript':url.endsWith('.css')?'text/css':url.endsWith('.webmanifest')?'application/manifest+json':url.endsWith('.webp')?'image/webp':'image/png';
  const context={URL,Request,Response,Headers,caches:cacheStorage,self:{registration:{scope},clients:{claim:async()=>{}},addEventListener:(name,handler)=>listeners[name]=handler},fetch:async request=>{
    if(offlineMode)throw new Error('offline');
    requests.push(request);
    return {ok:true,redirected:false,type:'basic',url:request.url,headers:new Headers({'Content-Type':mime(request.url),'Cache-Control':deny&&request.url.endsWith('virtual-labs.html')?'private, no-store':'public'})};
  }};
  runInNewContext(worker,context);
  const event=async name=>{let promise;listeners[name]({waitUntil:p=>promise=p});await promise;};
  await event('install');await event('activate');
  assert.ok(requests.every(r=>r.credentials==='omit'&&r.redirect==='error'));
  // Access lexical policy using the original context, not new globals.
  const run=(expr,input)=>{context.input=input;return runInNewContext(expr,context);};
  for(const url of ['credential-passport.html','auth/auth.html','admin-dashboard.html','community.html?token=x','virtual-lab-activity.html?lab=fractions&token=x','virtual-lab-activity.html?lab=unknown']){
    assert.equal(run('cacheFor(input)',new Request(scope+url)),null,url);
  }
  assert.equal(run('cacheFor(input)',new Request(scope+'community.html',{headers:{Authorization:'Bearer synthetic'}})),null);
  assert.equal(run('cacheFor(input)',new Request(scope+'community.html',{method:'POST'})),null);
  assert.equal(run('cacheFor(input)',new Request('https://other.test/community.html')),null);
  assert.equal(run('cacheFor(input)',new Request(scope+'virtual-lab-activity.html?lab=fractions')).url,scope+'virtual-lab-activity.html');
  const contrastAsset=scope+'css/pages/community-app.css';
  assert.equal(run('cacheFor(input)',new Request(contrastAsset+'?v=20261229-contrast1')).url,contrastAsset);
  for(const asset of ['css/pages/community-app.css','js/community-app.js']){
    assert.equal(run('cacheFor(input)',new Request(scope+asset+'?v=20261229-lowdata1')).url,scope+asset);
    assert.equal(run('cacheFor(input)',new Request(scope+asset+'?v=20261229-lowdata1&token=x')),null);
  }
  assert.equal(run('cacheFor(input)',new Request(contrastAsset+'?v=20261229-contrast1&token=x')),null);
  assert.equal(run('cacheFor(input)',new Request(scope+'community.html?v=20261229-contrast1')),null);
  const version='?v=20261223-course6';
  const releaseAssets=["css/pages/community-entrance.css", "css/pages/community-curriculum.css", "js/community-curriculum.js", "js/community-curriculum-model.js", "js/community-weekly-data.js", "js/community-teaching-visuals.js", "js/community-core-practice-data.js", "js/community-subject-bank.js", "js/community-course-data.js", "js/community-practice-store.js", "js/community-course-expansion-data.js"];
  for(const path of releaseAssets){
    assert.equal(run('cacheFor(input)',new Request(scope+path+version)).url,scope+path);
    for(const query of ['?v=old',version+'&token=x'])assert.equal(run('cacheFor(input)',new Request(scope+path+query)),null,path+query);
  }
  const pathwayVersion='?v=20261225-pathways1';
  const pathwayAssets=['css/pages/community-curriculum.css','js/community-curriculum.js','js/community-curriculum-model.js','js/community-course-pathway-data.js'];
  for(const path of pathwayAssets){
    assert.equal(run('cacheFor(input)',new Request(scope+path+pathwayVersion)).url,scope+path);
    assert.equal(run('cacheFor(input)',new Request(scope+path+pathwayVersion+'&token=x')),null);
  }
  const learnerVersion='?v=20261226-learner1';
  for(const path of ['css/pages/community-classroom.css','js/community-classroom-entry.js','js/community-classroom.js']){
    assert.equal(run('cacheFor(input)',new Request(scope+path+learnerVersion)).url,scope+path);
    assert.equal(run('cacheFor(input)',new Request(scope+path+learnerVersion+'&token=x')),null);
  }
  const schoolVersion='?v=20261226-school1';
  for(const path of ['css/pages/community-classroom.css','js/community-classroom.js']){
    assert.equal(run('cacheFor(input)',new Request(scope+path+schoolVersion)).url,scope+path);
    assert.equal(run('cacheFor(input)',new Request(scope+path+schoolVersion+'&token=x')),null);
  }
  const focusVersion='?v=20261227-focus1';
  for(const path of ['css/pages/community-classroom.css','js/community-classroom.js']){
    assert.equal(run('cacheFor(input)',new Request(scope+path+focusVersion)).url,scope+path);
    assert.equal(run('cacheFor(input)',new Request(scope+path+focusVersion+'&token=x')),null);
  }
  assert.equal(run('cacheFor(input)',new Request(scope+'community-member-classroom.html'+focusVersion)),null);
  const playerVersion='?v=20261226-player1';
  for(const path of ['css/pages/community-classroom.css','js/community-classroom.js']){
    assert.equal(run('cacheFor(input)',new Request(scope+path+playerVersion)).url,scope+path);
    assert.equal(run('cacheFor(input)',new Request(scope+path+playerVersion+'&token=x')),null);
  }
  for(const path of ['community-skills.html','community-school-partners.html','community-digital-inclusion.html']){
    assert.equal(run('cacheFor(input)',new Request(scope+path)).url,scope+path);
    assert.equal(run('cacheFor(input)',new Request(scope+path+'?student=123')),null);
  }
  assert.equal(run('cacheFor(input)',new Request(scope+'js/account-controls.js'+playerVersion)),null);
  for(const wing of ['nursery','primary','junior','senior']){
    const path='community-school-'+wing+'.html';
    assert.equal(run('cacheFor(input)',new Request(scope+path)).url,scope+path);
    assert.equal(run('cacheFor(input)',new Request(scope+path+'?student=123')),null);
  }
  assert.equal(run('cacheFor(input)',new Request(scope+'community-classroom.html')).url,scope+'community-classroom.html');
  assert.equal(run('cacheFor(input)',new Request(scope+'community-classroom.html#primary-1')).url,scope+'community-classroom.html');
  assert.equal(run('cacheFor(input)',new Request(scope+'community-classroom.html?student=123')),null);
  const {PATHWAY_DATA}=await import('../js/community-course-pathway-data.js');
  assert.equal(PATHWAY_DATA.length,5);
  const generated=[...read('js/community-course-pathway-data.js').matchAll(/from "\.\/([^"]+)"/g)].map(m=>'js/'+m[1]);
  assert.equal(generated.length,18);
  for(const path of generated)assert.equal(run('cacheFor(input)',new Request(scope+path)).url,scope+path);
  assert.equal(run('cacheFor(input)',new Request(scope+'community-member-curriculum.html'+pathwayVersion)),null);
  for(const path of ['community-curriculum.html','community.html','auth/auth.html','js/account-controls.js'])assert.equal(run('cacheFor(input)',new Request(scope+path+version)),null,path);
  const command=async action=>{
    let result,promise;
    listeners.message({source:{url:scope+'community.html'},data:{action},ports:[{postMessage:value=>result=value}],waitUntil:p=>promise=p});
    await promise;return result;
  };
  deny=true;assert.equal((await command('save')).ok,false);
  assert.equal((await command('status')).saved,false);
  deny=false;assert.equal((await command('save')).saved,true);
  assert.equal(memory.size,2);
  offlineMode=true;
  let response;
  listeners.fetch({request:new Request(scope+'virtual-lab-activity.html?lab=fractions'),respondWith:p=>response=p});
  assert.equal((await response).url,scope+'virtual-lab-activity.html');
  listeners.fetch({request:new Request(scope+releaseAssets[2]+version),respondWith:p=>response=p});
  assert.equal((await response).url,scope+releaseAssets[2]);
  assert.equal((await command('remove')).saved,false);
  assert.equal(memory.size,1);
});
