import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync,existsSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const home=read("school-without-walls.html"),page=read("education-departments.html"),vision=read("education-vision.html"),registry=JSON.parse(read("docs/school-foundation-register.json"));
test("campus covers every architecture domain exactly once across 15 departments",()=>{
 const articles=[...page.matchAll(/<article class="department" id="([^"]+)" data-domains="([^"]+)">/g)];
 assert.equal(articles.length,15);
 const domains=articles.flatMap(m=>m[2].split(" "));
 assert.equal(new Set(domains).size,23);
 assert.equal(domains.length,23);
 assert.deepEqual([...domains].sort(),registry.modules.map(m=>m.id).sort());
 for(const article of articles){const card=page.match(new RegExp('<article class="department" id="'+article[1]+'"[\\s\\S]*?</article>'))?.[0];assert.match(card,/<h3><a class="department-title-link" href="[^#][^"]+"/);}
 assert.equal((page.match(/Contribution to society/g)||[]).length,15);
 assert.equal((page.match(/Next development step/g)||[]).length,15);
});
test("public overview has valid local links, no data access and transparent development status",()=>{
 for(const html of [home,page,vision])for(const m of html.matchAll(/href="([^"]+)"/g)){
  const href=m[1];
  if(href.startsWith("https:"))continue;
  if(href.startsWith("#")){assert.ok(html.includes('id="'+href.slice(1)+'"'),href);continue;}
  assert.ok(existsSync(new URL("../"+href.split("#")[0],import.meta.url)),href);
 }
 assert.match(page,/<script type="module" src="js\/account-controls\.js"><\/script>/);
 assert.doesNotMatch(page.replace('<script type="module" src="js/account-controls.js"></script>',"").replace('<script type="module" src="js/education-campus-directory.js"></script>',""),/<script|firebase|fetch\(|<form/i);
 assert.doesNotMatch(read("js/education-campus-directory.js"),/fetch\(|firebase|localStorage|sessionStorage|XMLHttpRequest|innerHTML/);
 assert.match(page,/Not yet available as a learner service/);
 assert.match(vision,/Full curriculum coverage, formal accreditation and complete production readiness are not claimed/);
 assert.match(vision,/physical pilot has not yet been launched/);
 assert.match(read("index.html"),/href="school-without-walls.html"/);
 assert.match(read("sitemap.xml"),/https:\/\/speakoutmentalhealth.org\/school-without-walls.html/);
 const css=read("css/pages/school-without-walls.css");
 assert.match(css,/@media\(max-width:580px\)/);
 assert.match(css,/:focus-visible/);
});
