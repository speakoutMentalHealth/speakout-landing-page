/** Public media discovery only. Mirrors native media-model.js; parity is checked in CI. */
const SITE='https://speakoutmentalhealth.org';
const STAGE_SITE='https://speakout-portal-staging.web.app';
const API='https://speakout-platform-api.speakout-platform-api.workers.dev';
const STAGE_API='https://speakout-platform-api-staging.speakout-platform-api.workers.dev';
export const TV_MAX=120;
export const TV_FILTERS=Object.freeze(['All','Episodes','Shorts']);
export const FAMILY_AGES=Object.freeze([
 Object.freeze({id:'3-5',title:'Ages 3–5',description:'Early discovery, sounds, stories and numbers',mark:'✿'}),
 Object.freeze({id:'6-9',title:'Ages 6–9',description:'Primary learning, creativity and curiosity',mark:'✦'}),
 Object.freeze({id:'10-12',title:'Ages 10–12',description:'Build understanding, skills and confidence',mark:'◇'}),
 Object.freeze({id:'13-17',title:'Ages 13–17',description:'Secondary learning and reviewed educational resources',mark:'▷'}),
 Object.freeze({id:'0-2',title:'Under 3 · Caregiver tips',description:'Guidance for adults; not a video playlist for babies',mark:'♡'})
]);
export const MEDIA_LINKS=Object.freeze({
 tv:'/tv.html',watch:'/tv.html#watch',live:'/tv.html#live',radio:'/radio.html',
 stories:'/pages/tell-my-story.html',search:'/tv-search.html',news:'/pages/news.html',
 kids:'/kiddies-tv.html',guide:'/kiddies-tv.html#parent-guide',learning:'/kiddies.html'
});
const fixed=(record,key)=>typeof key==='string'&&Object.prototype.hasOwnProperty.call(record,key);
const goodId=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,120}$/.test(id);
export const isMediaStage=host=>host==='speakout-portal-staging.web.app'||host==='speakout-portal-staging.firebaseapp.com';
export function mediaURL(key,stage=false){
 return fixed(MEDIA_LINKS,key)?(stage===true?STAGE_SITE:SITE)+MEDIA_LINKS[key]:null;
}
export function familyURL(age,stage=false){
 if(!FAMILY_AGES.some(x=>x.id===age))return null;
 return (stage===true?STAGE_SITE:SITE)+'/kiddies-tv.html?age='+encodeURIComponent(age)+(age==='0-2'?'#parent-guide':'#explore');
}
export function episodeURL(id,stage=false){
 return goodId(id)?(stage===true?STAGE_SITE:SITE)+'/tv.html?episode='+encodeURIComponent(id)+'#watch':null;
}
const clean=(value,max)=>typeof value==='string'?value.replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,max):'';
export function projectMediaCatalogue(raw){
 if(!raw||typeof raw!=='object'||!Array.isArray(raw.episodes))throw Error('The video catalogue returned an unexpected response.');
 const entries=new Map();
 for(const row of raw.episodes){
  if(!row||typeof row!=='object'||!goodId(row.id)||entries.has(row.id))continue;
  if(!['published','active'].includes(clean(row.status,40).toLowerCase()))continue;
  const format=clean(row.format||row.type,30).toLowerCase();
  // This is the older/general audience discovery list, not a children's feed.
  // Live status and schedules are left to the canonical channel.
  if(!['episode','short','shorts'].includes(format))continue;
  const title=clean(row.title,180);
  if(!title)continue;
  entries.set(row.id,{id:row.id,title,show:clean(row.show,100)||'SpeakOut TV',description:clean(row.description,220),format:format==='episode'?'Episodes':'Shorts',
   date:clean(row.publishDate,40)});
 }
 const all=[...entries.values()].sort((a,b)=>{
  const x=Date.parse(a.date),y=Date.parse(b.date);
  return (Number.isFinite(y)?y:0)-(Number.isFinite(x)?x:0)||a.title.localeCompare(b.title)||a.id.localeCompare(b.id);
 });
 return {items:all.slice(0,TV_MAX),truncated:raw.truncated===true||all.length>TV_MAX};
}
export function filterMedia(items,query,format){
 const q=typeof query==='string'?query.trim().toLowerCase().slice(0,120):'';
 if(!TV_FILTERS.includes(format))return [];
 return items.filter(item=>(format==='All'||item.format===format)&&(!q||[item.title,item.show,item.description].join(' ').toLowerCase().includes(q)));
}
export async function readMediaCatalogue(stage=false,signal,fetcher=fetch){
 const controller=new AbortController();
 const abort=()=>controller.abort();
 if(signal?.aborted)throw Error('Catalogue request stopped.');
 signal?.addEventListener('abort',abort,{once:true});
 const timer=setTimeout(abort,8000);
 try{
  const response=await fetcher((stage===true?STAGE_API:API)+'/v1/media/tv',{method:'GET',credentials:'omit',cache:'no-store',redirect:'error',signal:controller.signal});
  if(!response.ok||!/^application\/json\b/i.test(response.headers.get('content-type')||''))throw Error('The public video catalogue is unavailable.');
  const data=await response.json();
  if(controller.signal.aborted)throw Error('Catalogue request stopped.');
  return projectMediaCatalogue(data);
 }finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);}
}
