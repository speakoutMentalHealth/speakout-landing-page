import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,statSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('compact header logo is a real WebP at under 20KB; original artwork is retained',()=>{
 const bytes=readFileSync(new URL('../images/logo-256.webp',import.meta.url));
 assert.equal(bytes.subarray(0,4).toString(),'RIFF');
 assert.equal(bytes.subarray(8,12).toString(),'WEBP');
 assert.ok(bytes.length<20*1024);
 assert.ok(statSync(new URL('../images/logo.png',import.meta.url)).size>bytes.length);
 for(const page of ['index.html','tv.html','speakhub.html','pages/contact.html','pages/donate.html','community.html','library-welcome.html']){
   const s=read(page);
   assert.match(s,/<img[^>]+src="(?:\.\.\/)?images\/logo-256\.webp"/,page);
 }
});
test('media recommendations reserve honest loading space and keep the full catalogue link',()=>{
 const tv=read('tv.html'),js=read('js/speakout-tv.js');
 assert.match(tv,/id="forYouRail" aria-busy="true"/);
 assert.equal((tv.match(/class="tv-rec-skeleton"/g)||[]).length,6);
 assert.match(tv,/id="tvRecommendationStatus" role="status"/);
 assert.match(tv,/href="tv-search.html">Browse all/);
 assert.match(js,/picks=diverseItems\(picks,6\)/);
 assert.match(js,/eager:index<4,priority:index<4/);
 assert.match(js,/removeAttribute\("aria-busy"\)/);
 assert.match(tv,/<script>import\("\.\/js\/tv-data\.js"\)\.then\(module=>module\.loadTvEpisodes\(\)\)/);
});
