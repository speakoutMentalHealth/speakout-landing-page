import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {FAMILY_AGES,mediaURL,familyURL} from '../js/community-media-model.js';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const media=read('community-media.html'),kids=read('community-kiddies.html'),app=read('apps/community-mobile/App.tsx'),sw=read('community-sw.js'),native=read('apps/community-mobile/src/MediaCentre.tsx');
test('cross-platform public model is byte-identical; every fixed visible web destination and age group agrees with native',()=>{
 assert.equal(read('js/community-media-model.js'),read('apps/community-mobile/src/media-model.js'));
 for(const page of [media,kids])for(const [,key,href] of page.matchAll(/data-media-link="([^"]+)" href="([^"]+)"/g))assert.equal(new URL(href,'https://speakoutmentalhealth.org/').href,mediaURL(key));
 const ages=[...kids.matchAll(/data-family-age="([^"]+)" href="([^"]+)"/g)];
 assert.equal(ages.length,FAMILY_AGES.length);
 for(const [_,id,href] of ages){assert.equal(new URL(href,'https://speakoutmentalhealth.org/').href,familyURL(id));assert.ok(FAMILY_AGES.some(x=>x.id===id));}
 assert.deepEqual(readFileSync(new URL('../images/community-kiddies.webp',import.meta.url)),readFileSync(new URL('../apps/community-mobile/assets/kiddies-hero.webp',import.meta.url)));
});
test('family entrance is separate and preserves existing approved age-filtered browser service: no general feed, profiles, or direct playback',()=>{
 assert.match(media,/href="community-kiddies.html"/);
 assert.doesNotMatch(kids,/community-media-web\.js|community-media-model\.js|tv-search\.html|href="tv\.html|<iframe|<video|<form|<input\b|\/v1\/media\/tv/);
 assert.match(kids,/not a video playlist for babies/);assert.match(kids,/YouTube may show advertisements/);
 assert.match(kids,/responsible adult must review and send/);
 assert.match(native,/if\(kids\|\|launching\.current\|\|controller\.current\)return/);
 assert.match(native,/onPress=\{\(\)=>void open\(\{kind:'age',age:item\.id\}\)\}/);
 for(const page of [media,kids]){assert.match(page,/<script type="module" src="js\/account-controls\.js"><\/script>/);assert.match(page,/<header[^>]*data-no-sign-in-metrics/);assert.doesNotMatch(page,/<iframe|<video|autoplay=/);}
});
test('public browse uses explicit read, safe rendering, no browser cache or private session handoff; existing service URLs remain intact',()=>{
 const web=read('js/community-media-web.js'),community=read('community-departments.html'),model=read('js/community-media-model.js');
 assert.match(web,/load\.addEventListener\('click'/);assert.match(web,/textContent/);assert.doesNotMatch(web,/\.innerHTML|localStorage|sessionStorage|indexedDB/);
 assert.match(model,/credentials:'omit'/);assert.match(model,/cache:'no-store'/);assert.match(model,/redirect:'error'/);
 assert.match(app,/const openMediaWeb=useCallback/);const handoff=app.slice(app.indexOf('const openMediaWeb='),app.indexOf('const load = useCallback'));
 assert(handoff.indexOf('await logout(')<handoff.indexOf('await Linking.openURL(url)'));assert.doesNotMatch(handoff,/getIdToken|WebView|postMessage/);
 assert.match(community,/href="community-media.html"/);assert.match(community,/href="entrances\/children.html"/);assert.match(read("entrances/children.html"),/href="\.\.\/community-kiddies.html"/);assert.match(read("community-media.html"),/href="tv.html"/);assert.match(community,/href="school-without-walls.html"/);
 for(const path of ['community-media.html','community-kiddies.html','/v1/media/tv','tv.html','kiddies-tv.html'])assert(!sw.includes("'"+path+"'"),path);
 assert.match(native,/!lowData&&<Image/);assert.match(native,/AppState.addEventListener/);
});
