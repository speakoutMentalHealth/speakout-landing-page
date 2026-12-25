// Standalone public presentation view. Deliberately no Firebase, account/session
// module, storage, analytics, remote API, user-supplied HTML, or protected URLs.
import {PUBLIC_LEARNING_COLLECTIONS} from './community-access-packs.js';
export const STAGES=['Nursery','Primary 1–3','Primary 4–6','JSS 1–3','SS 1–3'];
export const PACKS=PUBLIC_LEARNING_COLLECTIONS.flatMap(c=>c.packs.map(p=>({...p,notice:c.notice,source:c.source,reviewStatus:c.reviewStatus}))).sort((a,b)=>STAGES.indexOf(a.stage)-STAGES.indexOf(b.stage)||a.className.localeCompare(b.className)||a.subject.localeCompare(b.subject));
const normalize=value=>String(value).normalize('NFKC').toLowerCase().replace(/[–—]/g,'-').trim();
export function searchPacks(query='',stage='All'){
 const words=normalize(query).split(/\s+/).filter(Boolean);
 return PACKS.filter(p=>(stage==='All'||stage===p.stage)&&words.every(word=>normalize([p.title,p.className,p.stage,p.subject,...p.sections.flatMap(s=>[s.title,...s.blocks.flatMap(b=>b.items)])].join(' ')).includes(word)));
}
export const isAnswerGuide=section=>/\banswer\b/i.test(section.title);
if(typeof document!=='undefined'){
 const q=id=>document.getElementById(id),collection=q('collection'),reader=q('reader'),search=q('search'),stage=q('stage'),grid=q('pack-grid'),more=q('show-more'),large=q('large-text'),fullscreen=q('presentation');
 let limit=12;
 const el=(tag,text='',className='')=>{const n=document.createElement(tag);n.textContent=text;if(className)n.className=className;return n;};
 function render(){
  const results=searchPacks(search.value,stage.value);
  q('result-count').textContent=results.length+' '+(results.length===1?'learning pack':'learning packs');
  grid.replaceChildren();
  for(const pack of results.slice(0,limit)){
   const card=el('button','','pack');card.type='button';card.setAttribute('aria-label','Read '+pack.title+' · '+pack.className+' · '+pack.subject);
   card.append(el('span',pack.className+' · '+pack.subject,'label'),el('strong',pack.title),el('span','Read pack ›','read'));
   card.addEventListener('click',()=>open(pack.id));grid.append(card);
  }
  if(!results.length)grid.append(el('p','No matching packs. Try another subject or learning stage.','muted'));
  more.hidden=results.length<=limit;more.textContent='Show '+Math.min(12,Math.max(0,results.length-limit))+' more packs';
 }
 function buildBlocks(section,container){
  for(const block of section.blocks){
   if(block.kind==='list'){const list=el('ol');for(const item of block.items)list.append(el('li',item));container.append(list);}
   else container.append(el('p',block.items[0]));
  }
 }
 function open(id){
  const pack=PACKS.find(p=>p.id===id);if(!pack)return;
  q('reader-class').textContent=pack.className+' · '+pack.subject;q('reader-title').textContent=pack.title;q('reader-notice').textContent=pack.notice;
  const sections=q('reader-sections');sections.replaceChildren();
  for(const section of pack.sections){
   const panel=el('section','','reading-section');
   if(isAnswerGuide(section)){
    const details=el('details'),content=el('div','','guide-content');
    details.append(el('summary',section.title+' — reveal after practice'),content);buildBlocks(section,content);panel.append(details);
   }else{panel.append(el('h2',section.title));buildBlocks(section,panel);}
   sections.append(panel);
  }
  collection.hidden=true;reader.hidden=false;q('reader-title').focus();window.scrollTo(0,0);
 }
 function back({focus=true}={}){
  reader.hidden=true;collection.hidden=false;q('reader-sections').replaceChildren();q('reader-title').textContent='';q('reader-notice').textContent='';q('reader-class').textContent='';
  if(focus){q('collection-title').focus();window.scrollTo(0,0);}
 }
 function reset(){
  search.value='';stage.value='All';limit=12;back({focus:false});render();
 }
 q('pack-total').textContent=PACKS.length;
 search.addEventListener('input',()=>{limit=12;render()});stage.addEventListener('change',()=>{limit=12;render()});
 more.addEventListener('click',()=>{limit+=12;render()});q('back').addEventListener('click',()=>back());q('back-bottom').addEventListener('click',()=>back());
 large.addEventListener('click',()=>{const active=large.getAttribute('aria-pressed')!=='true';large.setAttribute('aria-pressed',String(active));document.documentElement.dataset.large=String(active);});
 if(document.fullscreenEnabled&&typeof document.documentElement.requestFullscreen==='function'){
  fullscreen.hidden=false;fullscreen.addEventListener('click',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{fullscreen.textContent='Full screen unavailable';}});
  document.addEventListener('fullscreenchange',()=>{fullscreen.textContent=document.fullscreenElement?'Exit full screen':'Full screen';});
 }
 // Search text and the opened practice page are ephemeral on shared screens.
 document.addEventListener('visibilitychange',()=>{if(document.hidden)reset()});
 window.addEventListener('pagehide',reset);render();
}
