import {episodeURL,filterMedia,isMediaStage,readMediaCatalogue} from './community-media-model.js';
const by=id=>document.getElementById(id);
const controls=by('community-tv-controls'),load=by('load-tv'),close=by('close-tv'),status=by('tv-result-status'),filters=by('community-tv-filters'),search=by('community-tv-search'),results=by('community-tv-results'),more=by('more-tv'),reset=by('reset-tv');
if(controls&&load&&close&&status&&filters&&search&&results&&more&&reset){
 controls.hidden=false;
 const stage=isMediaStage(location.hostname),buttons=[...document.querySelectorAll('[data-tv-filter]')];
 let catalogue=null,format='All',limit=12,controller=null,generation=0;
 const writeStatus=value=>{status.textContent=value;status.hidden=!value;};
 function setFormat(value){format=value;for(const b of buttons)b.setAttribute('aria-pressed',String(b.dataset.tvFilter===value));}
 function clear(){
  generation++;controller?.abort();controller=null;catalogue=null;setFormat('All');limit=12;search.value='';results.replaceChildren();filters.hidden=true;close.hidden=true;more.hidden=true;reset.hidden=true;load.disabled=false;load.textContent='Load video catalogue';writeStatus('');
 }
 function node(tag,text,className){const el=document.createElement(tag);if(text)el.textContent=text;if(className)el.className=className;return el;}
 function render(){
  if(!catalogue)return;
  const matches=filterMedia(catalogue.items,search.value,format),fragment=document.createDocumentFragment();
  for(const item of matches.slice(0,limit)){
   const href=episodeURL(item.id,stage);if(!href)continue;
   const a=node('a','','media-episode');a.href=href;a.rel='noreferrer';a.setAttribute('aria-label',item.title+', opens SpeakOut TV');
   const mark=node('span','▷','channel-mark');mark.setAttribute('aria-hidden','true');
   const copy=node('div');copy.append(node('span',item.show+' · '+item.format,'episode-category'),node('h3',item.title));
   if(item.description)copy.append(node('p',item.description));
   copy.append(node('span','Watch on SpeakOut TV ↗','media-link'));a.append(mark,copy);fragment.append(a);
  }
  results.replaceChildren(fragment);
  const count=matches.length+' '+(matches.length===1?'video':'videos')+(catalogue.truncated?' · Limited selection; see the full TV catalogue.':'');
  writeStatus(matches.length?count:catalogue.items.length?'No videos match these filters. Try another search.':'No published videos are available in this selection.');
  more.hidden=matches.length<=limit;reset.hidden=!(search.value||format!=='All');
 }
 async function refresh(){
  if(controller)return;
  const attempt=++generation,c=new AbortController();controller=c;
  catalogue=null;results.replaceChildren();filters.hidden=true;close.hidden=false;load.disabled=true;load.textContent='Loading…';writeStatus('Loading the current catalogue…');limit=12;
  try{
   const value=await readMediaCatalogue(stage,c.signal);
   if(attempt!==generation||c.signal.aborted)return;
   catalogue=value;filters.hidden=false;load.textContent='Refresh catalogue';render();
  }catch{if(attempt===generation&&!c.signal.aborted){load.textContent='Retry catalogue';writeStatus('The catalogue could not be loaded. Check your connection and try again, or use SpeakOut TV.');}}
  finally{if(controller===c){controller=null;load.disabled=false;}}
 }
 load.addEventListener('click',()=>void refresh());close.addEventListener('click',clear);
 search.addEventListener('input',()=>{limit=12;render();});
 buttons.forEach(b=>b.addEventListener('click',()=>{setFormat(b.dataset.tvFilter);limit=12;render();}));
 more.addEventListener('click',()=>{limit+=12;render();});reset.addEventListener('click',()=>{setFormat('All');search.value='';limit=12;render();});
 window.addEventListener('pagehide',clear);window.addEventListener('offline',clear);
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')clear();});
}
