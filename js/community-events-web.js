import {articleURL,participationURL,filterCommunityNews,isParticipationStage,newsMonths,newsDateLabel,readCommunityNews,CATEGORY_LABELS} from './community-participation-model.js';
const by=id=>document.getElementById(id),controls=by('news-controls'),load=by('load-news'),close=by('close-news'),status=by('news-status'),filters=by('news-filters'),search=by('news-search'),category=by('news-category'),month=by('news-month'),results=by('news-results'),reset=by('reset-news');
if(controls&&load&&close&&status&&filters&&search&&category&&month&&results&&reset){
 controls.hidden=false;
 const stage=isParticipationStage(location.hostname);
 let catalogue=null,controller=null,generation=0;
 const node=(tag,text,className)=>{const el=document.createElement(tag);if(text)el.textContent=text;if(className)el.className=className;return el;};
 const writeStatus=value=>{status.textContent=value;status.hidden=!value;};
 function resetFilters(){search.value='';category.value='all';month.value='all';}
 function clear(){
  generation++;controller?.abort();controller=null;catalogue=null;resetFilters();month.replaceChildren(new Option('All months','all'));results.replaceChildren();filters.hidden=true;close.hidden=true;reset.hidden=true;load.disabled=false;load.textContent='Load published events & news';writeStatus('');
 }
 function render(){
  if(!catalogue)return;
  const matches=filterCommunityNews(catalogue.items,search.value,category.value,month.value),fragment=document.createDocumentFragment();
  for(const item of matches){
   const href=item.hasArticle?articleURL(item.id,stage):participationURL('news',stage);if(!href)continue;
   const a=node('a','','news-card');a.href=href;a.rel='noreferrer';a.setAttribute('aria-label',item.title+', opens '+(item.hasArticle?'announcement':'News & Events'));
   const date=node('span','','news-date');date.setAttribute('aria-hidden','true');date.append(node('strong',item.date?item.date.slice(8):'—'),node('small',item.date?item.date.slice(0,7):'Undated'));
   const copy=node('div');copy.append(node('span',CATEGORY_LABELS[item.category]+' · '+newsDateLabel(item.date),'news-meta'),node('h3',item.title));
   if(item.location)copy.append(node('p','Place: '+item.location));
   if(item.description)copy.append(node('p',item.description));
   copy.append(node('span',item.hasArticle?'Read announcement ↗':'Open News & Events ↗','path-link'));a.append(date,copy);fragment.append(a);
  }
  results.replaceChildren(fragment);
  const suffix=catalogue.truncated?' · Limited selection; see the full newsroom.':'';
  writeStatus((matches.length?matches.length+' '+(matches.length===1?'result':'results'):catalogue.items.length?'No results match these filters.':'No published items are available in this selection.')+suffix);
  reset.hidden=!(search.value||category.value!=='all'||month.value!=='all');
 }
 async function refresh(){
  if(controller)return;
  const c=new AbortController(),attempt=++generation;controller=c;catalogue=null;results.replaceChildren();filters.hidden=true;close.hidden=false;load.disabled=true;load.textContent='Loading…';writeStatus('Loading the published selection…');
  try{
   const data=await readCommunityNews(stage,c.signal);
   if(attempt!==generation||c.signal.aborted)return;
   catalogue=data;month.replaceChildren(new Option('All months','all'),...newsMonths(data.items).map(value=>new Option(value,value)));filters.hidden=false;load.textContent='Refresh feed';render();
  }catch{if(attempt===generation&&!c.signal.aborted){load.textContent='Retry feed';writeStatus('The public feed could not be loaded. Check your connection and retry, or open News & Events.');}}
  finally{if(controller===c){controller=null;load.disabled=false;}}
 }
 load.addEventListener('click',()=>void refresh());close.addEventListener('click',clear);
 search.addEventListener('input',render);category.addEventListener('change',render);month.addEventListener('change',render);reset.addEventListener('click',()=>{resetFilters();render();});
 window.addEventListener('pagehide',clear);window.addEventListener('offline',clear);
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')clear();});
}
