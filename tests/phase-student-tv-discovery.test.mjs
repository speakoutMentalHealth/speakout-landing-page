import {studentWorkspaceSource} from "./student-workspace-source.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=path=>readFileSync(new URL("../"+studentWorkspaceSource(path),import.meta.url),"utf8");
function simulate(source,search=""){
 const node=()=>({hidden:false,value:"",textContent:"",children:[],classList:{toggle(){},remove(){}},events:{},addEventListener(name,fn){this.events[name]=fn},setAttribute(name,value){this[name]=value},focus(){this.focused=true},blur(){},querySelector(){return null},appendChild(){},insertAdjacentHTML(position,html){this.children.push(...[...html.matchAll(/<a class="discovery-(?:media|series)-card/g)].map(()=>node()))},set innerHTML(html){this.children=[];this.insertAdjacentHTML("beforeend",html)}});
 const nodes=Object.fromEntries(["tvSearch","emptyResults","resultCount","resultTitle","resultEyebrow","clearSearch","showEverything","seriesGroup","videoGroup","audioGroup","liveGroup","seriesResults","videoResults","audioResults","liveResults"].map(id=>[id,node()]));
 for(const name of ["series","video","audio","live"]){const group=nodes[name+"Group"];group.more=node();group.querySelector=()=>group.more}
 const filterButtons=["all","video","series","audio","live"].map(filter=>Object.assign(node(),{dataset:{filter}}));
 const topic=Object.assign(node(),{dataset:{topic:"student campus school"}});
 const document={querySelector:sel=>nodes[sel.slice(1)],querySelectorAll:sel=>sel==="[data-filter]"?filterButtons:sel==="[data-topic]"||sel==="#topicRail button"?[topic]:[]};
 const location={href:"https://example.test/tv-search.html"+search,search};
 class MockUrl{constructor(value){if(!value)throw Error("empty URL");this.pathname="/tv-search.html";this.search="";this.searchParams={set(){},delete(){}};}}
 const fixtures=Array.from({length:43},(_,i)=>({id:"fixture-"+i,title:"Campus story "+i,description:"Example",mediaType:"video",status:"published"}));
 fixtures.push({id:"ai-1",title:"Machine learning basics",mediaType:"video",status:"published"},{id:"other",title:"A cooking demonstration",mediaType:"video",status:"published"});
 const cleaned=source.replace(/^import .*;\n/gm,"").replace(/\nload\(\);\s*$/,"");
 const api=new Function("document","location","history","requestAnimationFrame","addEventListener","artClass","artFallback","artOverlay","fixtures","URL","window","matchMedia",cleaned+"\nitems=fixtures;syncKindFilters();render();return {matchesQuery,render};")(document,location,{replaceState(){}},()=>{},()=>{},()=>"",()=>"",()=>"",fixtures,MockUrl,{scrollTo(){}},()=>({matches:false}));
 return {nodes,filterButtons,topic,api};
}
function checks(source,assert){
 const {nodes,api,topic,filterButtons}=simulate(source);
 assert(nodes.videoResults.children.length===18,"initial cap");
 assert(nodes.resultCount.textContent==="Showing 18 of 45 results","truthful count");
 topic.events.click();assert(nodes.resultCount.textContent==="Showing 18 of 43 results","student topic alternatives");
 nodes.videoGroup.more.onclick();assert(nodes.videoResults.children.length===36,"second page");
 nodes.videoGroup.more.onclick();assert(nodes.videoResults.children.length===43&&nodes.videoGroup.more.hidden&&nodes.videoResults.children[36].focused,"last page");
 assert(nodes.resultCount.textContent==="43 results","full result count");
 nodes.tvSearch.value="machine learning";nodes.tvSearch.events.input();assert(nodes.videoResults.children.length===1&&nodes.resultCount.textContent==="1 result","typed query reset");
 assert(api.matchesQuery({title:"Machine learning basics"},"artificial intelligence machine learning"),"AI topic alternatives");
 assert(!api.matchesQuery({title:"A chair"},"artificial intelligence machine learning"),"AI no substring match");
 filterButtons[2].events.click();assert(nodes.emptyResults.hidden===false,"empty filtered state");
 nodes.showEverything.events.click();assert(nodes.videoResults.children.length===18&&filterButtons[0]["aria-selected"]==="true"&&filterButtons[2]["aria-selected"]==="false","reset accessibility");
}
test("student TV shortcuts and progressive discovery expose every loaded match",()=>checks(read("js/tv-search.js"),assert.ok));
test("TV discovery controls are wired to all four groups and preserve older cached markup",()=>{
 const page=read("tv-search.html"),css=read("css/tv/discover.css"),source=read("js/tv-search.js");
 for(const id of ["seriesResults","videoResults","audioResults","liveResults"])assert.ok(page.includes('data-discovery-more aria-controls="'+id+'" hidden'));
 assert.ok(css.includes(".discovery-more[hidden]{display:none!important}"));
 assert.ok(source.includes('if(!more){more=document.createElement("button")'));
 assert.ok(read("pages/student-media.html").includes("tv-search.html?q=student%20campus%20school"));
});

test("deep-linked TV filters initialize the actual selected view and reject unknown filter values",()=>{
 const source=read("js/tv-search.js");
 const video=simulate(source,"?filter=video");assert.equal(video.filterButtons[1]["aria-selected"],"true");assert.equal(video.nodes.videoResults.children.length,18);
 const audio=simulate(source,"?filter=audio");assert.equal(audio.filterButtons[3]["aria-selected"],"true");assert.equal(audio.nodes.videoResults.children.length,0);assert.equal(audio.nodes.emptyResults.hidden,false);
 const invalid=simulate(source,"?filter=invalid");assert.equal(invalid.filterButtons[0]["aria-selected"],"true");
 video.topic.events.click();assert.equal(video.topic["aria-pressed"],"true");video.nodes.tvSearch.events.input();assert.equal(video.topic["aria-pressed"],"false");
});
