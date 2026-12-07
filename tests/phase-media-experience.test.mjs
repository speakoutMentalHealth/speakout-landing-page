import test from "node:test";import assert from "node:assert/strict";import {readFileSync} from "node:fs";const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("media and MindCheck gateway reuse shared dashboard tokens",()=>{for(const p of ["tv.html","tv-search.html","kiddies-tv.html","kiddies-tv-watch.html","mindcheck-access.html"]){const s=read(p);assert.match(s,/css\/pages\/media-experience.css/,p);assert.match(s,/so-learning-workspace/,p);}assert.match(read("css/pages/media-experience.css"),/@import url\("\.\/student-design-foundation\.css"\)/);});
test("TV filter state is URL-bound and catalogue failures are disclosed",()=>{const s=read("js/tv-search.js");assert.match(s,/supportedFilters.has\(requestedFilter\)/);assert.match(s,/url.searchParams.set\("filter",filter\)/);assert.match(s,/syncTopicFilters/);assert.match(s,/Results may be incomplete/);assert.match(read("js/speakout-tv.js"),/catalogueIncomplete/);});
test("Kiddies retry remains explicit and fail-closed",()=>{const s=read("js/kiddies-tv-managed-20261101.js");assert.equal(s,read("js/kiddies-tv-library.js"));assert.match(s,/catch\{videos=\[\];catalogueState='error';\}/);assert.match(s,/data.filter\(approved\)/);assert.match(s,/if\(catalogueState==='error'\)void loadCatalogue\(\)/);assert.doesNotMatch(s,/autoplay=1|setInterval\(/);});
test("MindCheck gateway retains consent and token boundary",()=>{const html=read("mindcheck-access.html"),js=read("js/mindcheck-access.js");assert.match(html,/id="consent" type="checkbox"/);assert.doesNotMatch(html,/id="consent"[^>]*checked/);assert.match(html,/id="access" hidden/);assert.match(js,/if\(!\$\('consent'\)\.checked\)throw/);assert.match(js,/platformRequest\('\/v1\/mindcheck\/token',\{consent:true\}\)/);assert.match(js,/window.opener.postMessage/);});

test("TV collection handlers never iterate a single element",()=>{
 const search=read("js/tv-search.js"),home=read("js/speakout-tv.js");
 assert.match(search,/const tabs=\$\$\("\[data-filter\]"\),index=tabs\.indexOf/);
 assert.match(home,/if\(mood\)\{\$\$\("\.mood-chip"\)\.forEach/);
 for(const source of [search,home])assert.doesNotMatch(source,/(?<!\$)\$\([^;\n]*?\)\.forEach/);
});

test("watch listen and series share scoped playback styles and accessible initial states",()=>{
 for(const p of ["watch.html","radio.html","show.html"]){const html=read(p);assert.ok(html.includes("so-playback-workspace"));assert.ok(html.includes("css/pages/media-experience.css"));}
 assert.match(read("watch.html"),/id="shareEpisode" type="button" disabled/);
 assert.match(read("show.html"),/id="startWatching" disabled/);
 assert.match(read("radio.html"),/data-audio-filter="all" aria-pressed="true"/);
});
test("playback pages disclose catalogue errors and avoid stale audio",()=>{
 const radio=read("js/speakout-radio.js"),watch=read("js/tv-watch.js"),show=read("js/tv-show.js");
 assert.match(radio,/catalogueFailed=true/);assert.match(radio,/Audio catalogue unavailable/);
 assert.match(radio,/player.pause\(\);\s*player.removeAttribute\("src"\);\s*player.load\(\);/);
 assert.match(radio,/Playback did not start/);assert.match(radio,/setAttribute\("aria-pressed",String\(x===button\)\)/);
 assert.match(watch,/Could not load the episode catalogue/);
 assert.match(show,/Catalogue incomplete/);assert.match(show,/Episode catalogue unavailable/);
 for(const code of [watch,radio])assert.ok(code.includes('u.protocol!=="https:"'));
 assert.doesNotMatch(watch,/h.endsWith\("(youtube.com|twitch.tv)"\)/);
});
