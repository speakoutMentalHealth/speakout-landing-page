import {loadTvEpisodes,loadTvAudio,loadTvShows} from "./tv-data.js";
import {artClass,artFallback,artOverlay} from "./tv-art.js";

const $=s=>document.querySelector(s);
const $$=s=>[...document.querySelectorAll(s)];
const preferredScrollBehavior=()=>matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth";
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[c]));
const norm=s=>String(s||"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
const slugFor=s=>norm(s).replace(/\s+/g,"-");
const ytId=raw=>{try{const u=new URL(raw);if(u.hostname==="youtu.be")return u.pathname.split("/").filter(Boolean)[0]||"";if(u.hostname.endsWith("youtube.com"))return u.searchParams.get("v")||u.pathname.match(/\/(?:embed|live|shorts)\/([^/?]+)/)?.[1]||""}catch{}return ""};
const dateValue=x=>x?.publishedAt?.toMillis?.()||Date.parse(x?.publishedAt||x?.publishDate||x?.date||0)||0;
const orderValue=x=>Number.isFinite(Number(x?.order))?Number(x.order):999;
const imageFor=x=>{const y=ytId(x?.url||x?.videoUrl);return x?.imageUrl||x?.thumbnailUrl||(y?"https://i.ytimg.com/vi/"+encodeURIComponent(y)+"/hqdefault.jpg":"")};

const discoveryRailSelector=".discovery-series-grid,.discovery-media-grid";
function updateDiscoveryRailControls(){
  $$(discoveryRailSelector).forEach(rail=>{
    const group=rail.closest(".discovery-group");
    const nav=group?.querySelector(".discovery-rail-nav");
    if(!group||!nav)return;
    const max=Math.max(0,rail.scrollWidth-rail.clientWidth);
    const overflow=max>8;
    nav.hidden=!overflow;
    const prev=nav.querySelector('[data-discovery-arrow="prev"]');
    const next=nav.querySelector('[data-discovery-arrow="next"]');
    if(prev)prev.disabled=!overflow||rail.scrollLeft<=8;
    if(next)next.disabled=!overflow||rail.scrollLeft>=max-8;
  });
}
function installDiscoveryRailControls(){
  $$(".discovery-group").forEach(group=>{
    if(group.querySelector(".discovery-rail-nav"))return;
    const rail=group.querySelector(discoveryRailSelector);
    const title=group.querySelector(".discovery-group-title");
    if(!rail||!title)return;
    const nav=document.createElement("div");
    nav.className="discovery-rail-nav";
    nav.hidden=true;
    nav.setAttribute("aria-label",(title.querySelector("h3")?.textContent?.trim()||"Discovery")+" navigation");
    for(const [direction,symbol] of [["prev","‹"],["next","›"]]){
      const button=document.createElement("button");
      button.type="button";
      button.className="discovery-rail-arrow "+direction;
      button.dataset.discoveryArrow=direction;
      button.setAttribute("aria-label",(direction==="prev"?"Previous ":"Next ")+(title.querySelector("h3")?.textContent?.trim()||"items"));
      button.innerHTML='<span aria-hidden="true">'+symbol+"</span>";
      button.addEventListener("click",()=>{
        const amount=Math.max(300,Math.round(rail.clientWidth*.82));
        rail.scrollBy({left:(direction==="prev"?-1:1)*amount,behavior:preferredScrollBehavior()});
      });
      nav.appendChild(button);
    }
    title.appendChild(nav);
    rail.addEventListener("scroll",()=>requestAnimationFrame(updateDiscoveryRailControls),{passive:true});
    if("ResizeObserver" in window)new ResizeObserver(()=>updateDiscoveryRailControls()).observe(rail);
    if("MutationObserver" in window)new MutationObserver(()=>requestAnimationFrame(updateDiscoveryRailControls)).observe(rail,{childList:true});
  });
  requestAnimationFrame(updateDiscoveryRailControls);
}

const starterEpisodes=[
{id:"archive-speakout-anthem",title:"SpeakOut Anthem | Together We Rise for Mental Health",show:"SpeakOut Special",description:"SpeakOut anthem and movement video.",url:"https://www.youtube.com/watch?v=tAoGJvkvNRg",format:"episode",status:"published",archive:true,tags:["motivation","youth"]},
{id:"archive-adhd-men",title:"Dear Men With ADHD: This Is For You | Spoken Word",show:"SpeakOut Stories",description:"A spoken-word conversation from SpeakOut.",url:"https://www.youtube.com/watch?v=ixDjSGFBA5Q",format:"episode",status:"published",archive:true,tags:["adhd","men","motivation"]},
{id:"archive-religion",title:"This Might Change How You See Religion Forever",show:"SpeakOut Stories",description:"A SpeakOut conversation from our video archive.",url:"https://www.youtube.com/watch?v=PSq-nwyzrNk",format:"episode",status:"published",archive:true,tags:["stories"]},
{id:"archive-tired-nation",title:"Heavy Heart of a Tired Nation (Nigeria as a Case Study)",show:"SpeakOut Stories",description:"A SpeakOut reflection from our video archive.",url:"https://www.youtube.com/watch?v=EFOEWzO1a3E",format:"episode",status:"published",archive:true,tags:["stories","stress"]},
{id:"archive-marital-decay",title:"The Silent Architect of Marital Decay",show:"SpeakOut Stories",description:"A SpeakOut conversation from our video archive.",url:"https://www.youtube.com/watch?v=akWDTQmn9K0",format:"episode",status:"published",archive:true,tags:["relationships","stories"]}
];

const defaultSeries=[
{title:"On the Walk",slug:"on-the-walk",category:"Street",description:"Street conversations and reflections from SpeakOut."},
{title:"SpeakOut On The Move",slug:"on-the-move",category:"Street",description:"Real conversations with people where they are."},
{title:"SpeakOut Podcast",slug:"podcast",category:"Studio",description:"Long-form conversations with guests and professionals."},
{title:"How Are You, Really?",slug:"how-are-you-really",category:"Wellbeing",description:"Short, human conversations about mental wellbeing."},
{title:"Youth Voices",slug:"youth-voices",category:"Youth",description:"A platform for young people to discuss what affects them."},
{title:"Campus Connect",slug:"campus-connect",category:"Campus",description:"Stories and conversations from schools and campuses."},
{title:"Expert Corner",slug:"expert-corner",category:"Expert",description:"Informed educational conversations with qualified guests."},
{title:"SpeakOut Stories",slug:"speakout-stories",category:"Stories",description:"Human and community stories that deserve to be heard."},
{title:"SpeakOut Special",slug:"speakout-special",category:"Special",description:"Events, campaigns and special coverage."}
];

const supportedFilters=new Set(["all","series","video","audio","live"]);
const requestedFilter=new URLSearchParams(location.search).get("filter");
let items=[],filter=supportedFilters.has(requestedFilter)?requestedFilter:"all";
function syncKindFilters(){ $$("[data-filter]").forEach(button=>{const active=button.dataset.filter===filter;button.classList.toggle("active",active);button.setAttribute("aria-selected",String(active));button.tabIndex=active?0:-1;}); }
function syncTopicFilters(selected=null){$$("[data-topic]").forEach(button=>{const active=button===selected;button.classList.toggle("active",active);button.setAttribute("aria-pressed",String(active));});}

function searchable(x){
 return norm([x.title,x.show,x.description,x.presenter,x.guest,x.guestRole,x.tags,x.audioType,x.category,x.host,x.contentPillar,x.audience,x.learningType,x.learningCategory,x.regionFocus,x.bookRights].flat().join(" "));
}
// Curated shortcuts are alternative related terms, not a literal AND query.
const topicAliases=Object.freeze({
 "stress pressure":["stress","pressure"],
 "student campus school":["student","campus","school"],
 "relationships family":["relationships","family"],
 "motivation confidence":["motivation","confidence"],
 "stories youth":["stories","youth"],
 "medicine health":["medicine","health"],
 "nursing public health":["nursing","public health"],
 "artificial intelligence machine learning":["artificial intelligence","machine learning","ai","ai ml"],
 "ict programming coding":["ict","programming","coding"],
 "business entrepreneurship":["business","entrepreneurship"],
 "research academic":["research","academic"],
 "career leadership communication":["career","leadership","communication"],
 "audiobook personal development":["audiobook","personal development"],
 "nigeria africa":["nigeria","africa"]
});
function matchesQuery(x,q){
 const query=norm(q),hay=searchable(x);
 if(!query)return true;
 const aliases=Object.hasOwn(topicAliases,query)?topicAliases[query]:null;
 if(aliases)return aliases.some(term=>(" "+hay+" ").includes(" "+term+" ")||((term.length>3)&&hay.includes(term)));
 return query.split(" ").every(word=>hay.includes(word));
}
const discoveryBatchSize=18;
const discoveryLimits=new Map();
const discoveryTotals=new Map();
function resetDiscoveryLimits(){discoveryLimits.clear()}
function visibleDiscoveryCount(key,total){return Math.min(total,discoveryLimits.get(key)||discoveryBatchSize)}
function updateDiscoveryCount(){
 let total=0,shown=0;
 for(const [key,length] of discoveryTotals){total+=length;shown+=visibleDiscoveryCount(key,length)}
 $("#resultCount").textContent=shown<total?"Showing "+shown+" of "+total+" results":total+(total===1?" result":" results");
}
function kindOf(x){
 if(x.mediaType==="series")return "series";
 if(x.mediaType==="audio")return "audio";
 if(String(x.format||x.type||"").toLowerCase()==="live")return "live";
 return "video";
}
function hrefFor(x){
 const kind=kindOf(x);
 if(kind==="series")return "show.html?show="+encodeURIComponent(x.slug||slugFor(x.title));
 if(kind==="audio")return "radio.html?audio="+encodeURIComponent(x.id);
 if(kind==="live")return "tv.html?live="+encodeURIComponent(x.id)+"#live";
 return "watch.html?id="+encodeURIComponent(x.id);
}
function mediaCard(x){
 const kind=kindOf(x),img=imageFor(x);
 const learning=String(x.learningType||"standard").toLowerCase();
 const badge=kind==="audio"?(x.audioType||"AUDIO"):kind==="live"?"LIVE":learning==="course"?"CRASH COURSE":learning==="audiobook"?"BOOK / AUDIOBOOK":(x.show||"SPEAKOUT TV");
 return '<a class="discovery-media-card" href="'+hrefFor(x)+'">'+
  '<div class="discovery-media-art '+artClass(x,kind)+'">'+(img?'<img src="'+esc(img)+'" alt="" loading="lazy" decoding="async">':artFallback(x,kind))+
  artOverlay(x,kind)+(x.sourceType==="youtube-curated"&&x.sourceChannelTitle?'<span class="tv-source-attribution">YouTube · '+esc(x.sourceChannelTitle)+'</span>':"")+'<span class="discovery-media-play">'+(kind==="audio"?"◉":"▶")+'</span></div>'+
  '<div class="discovery-media-copy"><strong>'+esc(x.title||"SpeakOut TV")+'</strong><p>'+esc(x.description||"")+'</p></div></a>';
}
function seriesCard(x){
 const img=x.imageUrl||"";
 const item={...x,show:x.title};
 return '<a class="discovery-series-card'+(img?'':' no-image')+'" href="'+hrefFor(x)+'">'+
  '<div class="discovery-series-art '+artClass(item,"series")+'"'+(img?' style="background-image:url(\''+esc(img)+'\')"':"")+'>'+(img?'':artFallback(item,"series"))+artOverlay(item,"series")+'</div>'+
  '<div class="discovery-series-copy"><small>'+esc(x.category||"ORIGINAL")+'</small><strong>'+esc(x.title||"SpeakOut Original")+'</strong><p>'+esc(x.description||"")+'</p><span>Enter series →</span></div></a>';
}

function render(){
 const input=$("#tvSearch"),q=input.value.trim();
 const selected=items.filter(x=>(filter==="all"||kindOf(x)===filter)&&matchesQuery(x,q));
 const groups={
  series:selected.filter(x=>kindOf(x)==="series"),
  video:selected.filter(x=>kindOf(x)==="video"),
  audio:selected.filter(x=>kindOf(x)==="audio"),
  live:selected.filter(x=>kindOf(x)==="live")
 };
 const mapping=[
  ["series","#seriesGroup","#seriesResults",seriesCard],
  ["video","#videoGroup","#videoResults",mediaCard],
  ["audio","#audioGroup","#audioResults",mediaCard],
  ["live","#liveGroup","#liveResults",mediaCard]
 ];
 let count=0;
 discoveryTotals.clear();
 mapping.forEach(([key,groupSel,outSel,card])=>{
  const group=$(groupSel),out=$(outSel),arr=groups[key];
  let more=group.querySelector("[data-discovery-more]");
  // Support a stale cached HTML shell during a rolling static deployment.
  if(!more){more=document.createElement("button");more.type="button";more.className="discovery-more";more.dataset.discoveryMore="";more.setAttribute("aria-controls",out.id);group.appendChild(more);}
  group.hidden=!arr.length;
  discoveryTotals.set(key,arr.length);
  const shown=visibleDiscoveryCount(key,arr.length);
  out.innerHTML=arr.slice(0,shown).map(card).join("");
  count+=arr.length;
  function syncMore(){
   const remaining=arr.length-visibleDiscoveryCount(key,arr.length);
   more.hidden=remaining===0;
   more.textContent="Show "+Math.min(discoveryBatchSize,remaining)+" more "+({series:"series",video:"videos",audio:"audio items",live:"programmes"}[key]);
  }
  more.onclick=()=>{
   const before=visibleDiscoveryCount(key,arr.length);
   discoveryLimits.set(key,before+discoveryBatchSize);
   const after=visibleDiscoveryCount(key,arr.length);
   if(after<=before)return;
   out.insertAdjacentHTML("beforeend",arr.slice(before,after).map(card).join(""));
   syncMore();updateDiscoveryCount();updateDiscoveryRailControls();
   // Focus the first new card when the last batch hides the active button.
   if(more.hidden)out.children[before]?.focus();
  };
  syncMore();
 });
 $("#emptyResults").hidden=count!==0;
 updateDiscoveryCount();
 $("#resultTitle").textContent=q?'Results for “'+q+'”':filter==="all"?"Start discovering":"Explore "+({series:"series",video:"watch",audio:"listen",live:"live"}[filter]||filter);
 $("#resultEyebrow").textContent=q?"SEARCH RESULTS":"EXPLORE";
 $("#clearSearch").hidden=!q;
 const url=new URL(location.href);
 if(q)url.searchParams.set("q",q);else url.searchParams.delete("q");
 if(filter==="all")url.searchParams.delete("filter");else url.searchParams.set("filter",filter);
 history.replaceState(null,"",url.pathname+url.search);
 requestAnimationFrame(updateDiscoveryRailControls);
}

async function load(){
 const initial=new URLSearchParams(location.search).get("q")||"";
 if(initial)$("#tvSearch").value=initial;
 syncKindFilters();
 installDiscoveryRailControls();

 let episodes=starterEpisodes.map(x=>({...x,mediaType:"video"}));
 let audio=[];
 let shows=defaultSeries.map(x=>({...x,mediaType:"series"}));
 items=[...shows,...episodes];
 render();
 $("#tvSearch").focus({preventScroll:true});

 const loaded=await Promise.allSettled([loadTvEpisodes(),loadTvAudio(),loadTvShows()]);
 if(loaded[0].status==="fulfilled")episodes=loaded[0].value.map(x=>({mediaType:"video",...x}));
 if(loaded[1].status==="fulfilled")audio=loaded[1].value.map(x=>({mediaType:"audio",...x}));
 if(loaded[2].status==="fulfilled")shows=loaded[2].value.map(x=>({mediaType:"series",...x}));

 const knownVideos=new Set(episodes.map(x=>ytId(x.url||x.videoUrl)).filter(Boolean));
 starterEpisodes.forEach(x=>{const y=ytId(x.url);if(!knownVideos.has(y))episodes.push({...x,mediaType:"video"})});

 const knownSeries=new Set(shows.map(x=>slugFor(x.slug||x.title)));
 defaultSeries.forEach(x=>{if(!knownSeries.has(slugFor(x.slug||x.title)))shows.push({...x,mediaType:"series"})});

 episodes.sort((a,b)=>dateValue(b)-dateValue(a));
 audio.sort((a,b)=>dateValue(b)-dateValue(a));
 shows.sort((a,b)=>orderValue(a)-orderValue(b)||String(a.title||"").localeCompare(String(b.title||"")));
 items=[...shows,...episodes,...audio];
 render();

 const catalogueNotice=$("#discoveryCatalogueNotice");
 if(catalogueNotice){
  catalogueNotice.hidden=loaded.every(result=>result.status==="fulfilled");
  catalogueNotice.textContent=catalogueNotice.hidden?"":"Some catalogue sections could not be loaded. Results may be incomplete; refresh the page to try again.";
 }
 if(loaded.every(result=>result.status==="rejected")){
  $("#resultEyebrow").textContent="AVAILABLE NOW";
 }
}

$("#tvSearch").addEventListener("input",()=>{resetDiscoveryLimits();syncTopicFilters();render()});
$("#clearSearch").addEventListener("click",()=>{resetDiscoveryLimits();$("#tvSearch").value="";syncTopicFilters();$("#tvSearch").focus();render()});
$("#showEverything").addEventListener("click",()=>{resetDiscoveryLimits();$("#tvSearch").value="";filter="all";syncKindFilters();syncTopicFilters();render();window.scrollTo({top:0,behavior:preferredScrollBehavior()})});

$$("[data-filter]").forEach(button=>button.addEventListener("click",()=>{
 resetDiscoveryLimits();
 filter=button.dataset.filter||"all";
 syncKindFilters();
 render();
}));

$$("[data-topic]").forEach(button=>button.addEventListener("click",()=>{
 resetDiscoveryLimits();
 const topic=button.dataset.topic||"";
 $("#tvSearch").value=topic;
 syncTopicFilters(button);
 render();
 $("#tvSearch").focus({preventScroll:true});
}));

$(".search-kind-tabs")?.addEventListener("keydown",event=>{
 const tabs=$$("[data-filter]"),index=tabs.indexOf(document.activeElement);
 if(index<0)return;
 const next=event.key==="ArrowRight"?(index+1)%tabs.length:event.key==="ArrowLeft"?(index+tabs.length-1)%tabs.length:event.key==="Home"?0:event.key==="End"?tabs.length-1:-1;
 if(next<0)return;
 event.preventDefault();tabs[next].focus();tabs[next].click();
});
addEventListener("keydown",e=>{
 if(e.key==="/"&&document.activeElement!==$("#tvSearch")){e.preventDefault();$("#tvSearch").focus()}
 if(e.key==="Escape"&&document.activeElement===$("#tvSearch")){resetDiscoveryLimits();$("#tvSearch").value="";syncTopicFilters();render();$("#tvSearch").blur()}
});

load();