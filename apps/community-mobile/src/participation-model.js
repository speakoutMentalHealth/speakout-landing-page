/** Public participation directory; shared byte-for-byte with the native app. */
const SITE='https://speakoutmentalhealth.org',STAGE_SITE='https://speakout-portal-staging.web.app';
const API='https://speakout-platform-api.speakout-platform-api.workers.dev',STAGE_API='https://speakout-platform-api-staging.speakout-platform-api.workers.dev';
export const NEWS_MAX=30;
export const CATEGORY_LABELS=Object.freeze({news:'News',event:'Events',school:'Schools',outreach:'Outreach',media:'Media',partnership:'Partnerships'});
export const NEWS_CATEGORIES=Object.freeze(['all',...Object.keys(CATEGORY_LABELS)]);
export const PARTICIPATION_LINKS=Object.freeze({
 news:'/pages/news.html',programmes:'/pages/programs.html',outreach:'/pages/programs.html#community',
 volunteer:'/pages/volunteer.html',student:'/student-volunteering.html',roles:'/pages/join-us.html',
 books:'/submit-book.html',partners:'/pages/partners.html',donate:'/pages/donate.html',
 resources:'/pages/resources.html',mindcheck:'/mindcheck-community.html',schools:'/pages/programs.html#school-clubs',
 contact:'/pages/contact.html',account:'/community.html#account'
});
const card=(key,title,description,mark)=>Object.freeze({key,title,description,mark});
export const CONTRIBUTION_PATHS=Object.freeze([
 card('volunteer','Volunteer with us','Discover volunteer roles, orientation and approval requirements.','♡'),
 card('student','Student volunteering','Explore the existing student opportunity and application pathway.','✦'),
 card('roles','Mentor, teach or represent','Find existing ambassador, counsellor and other approved role pathways.','◇'),
 card('books','Contribute learning resources','Use the existing book submission process for your original work.','▤'),
 card('partners','Institutional partnerships','Connect schools, organisations and community partners with SpeakOut.','↔'),
 card('donate','Support our work','See the organisation’s published donation and sponsorship information.','＋')
]);
export const WELFARE_PATHS=Object.freeze([
 card('resources','Find wellbeing resources','Explore the organisation’s published resource directory.','▤'),
 card('mindcheck','MindCheck wellbeing hub','Use the separate age-appropriate pathway and its privacy safeguards.','♡'),
 card('schools','School & family programmes','Learn about existing school outreach and mental health education.','✦'),
 card('outreach','Community outreach','Explore published community programmes and activities.','◇'),
 card('contact','General welfare enquiry','Ask the organisation about available programmes or referral information. Do not send confidential details.','↗')
]);
const owns=(record,key)=>typeof key==='string'&&Object.prototype.hasOwnProperty.call(record,key);
const goodId=id=>typeof id==='string'&&!['__proto__','constructor','prototype'].includes(id)&&/^[A-Za-z0-9_-]{1,120}$/.test(id);
const clean=(value,max)=>typeof value==='string'?value.replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,max):'';
export const isParticipationStage=host=>host==='speakout-portal-staging.web.app'||host==='speakout-portal-staging.firebaseapp.com';
export function participationURL(key,stage=false){return owns(PARTICIPATION_LINKS,key)?(stage===true?STAGE_SITE:SITE)+PARTICIPATION_LINKS[key]:null;}
export function articleURL(id,stage=false){return goodId(id)?(stage===true?STAGE_SITE:SITE)+'/pages/article.html?id='+encodeURIComponent(id):null;}
export function validNewsDate(value){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)||value.startsWith('0000'))return '';
 const t=Date.parse(value+'T00:00:00Z');
 return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===value?value:'';
}
export function projectCommunityNews(raw){
 if(!raw||raw.schemaVersion!==1||!Array.isArray(raw.items)||raw.items.length>NEWS_MAX||typeof raw.truncated!=='boolean')throw Error('Unexpected community news response.');
 const entries=new Map();
 for(const row of raw.items){
  if(!row||!goodId(row.id)||entries.has(row.id)||!['active','published'].includes(row.status)||!owns(CATEGORY_LABELS,row.category)||typeof row.hasArticle!=='boolean')continue;
  const title=clean(row.title,150);if(!title)continue;
  entries.set(row.id,{id:row.id,title,description:clean(row.description,600),category:row.category,date:validNewsDate(row.date),location:clean(row.location,100),hasArticle:row.hasArticle});
 }
 return {items:[...entries.values()].sort((a,b)=>b.date.localeCompare(a.date)||a.title.localeCompare(b.title)||a.id.localeCompare(b.id)),truncated:raw.truncated};
}
export function newsMonths(items){return [...new Set(items.map(x=>x.date.slice(0,7)).filter(Boolean))].sort().reverse();}
export function newsDateLabel(date){return validNewsDate(date)?new Intl.DateTimeFormat('en-GB',{dateStyle:'medium',timeZone:'UTC'}).format(new Date(date+'T00:00:00Z')):'No date listed';}
export function filterCommunityNews(items,query,category='all',month='all'){
 const q=clean(query,120).toLowerCase();
 if(!NEWS_CATEGORIES.includes(category)||!(month==='all'||/^\d{4}-\d{2}$/.test(month)))return [];
 return items.filter(x=>(category==='all'||x.category===category)&&(month==='all'||x.date.slice(0,7)===month)&&(!q||[x.title,x.description,x.location].join(' ').toLowerCase().includes(q)));
}
export async function readCommunityNews(stage=false,signal,fetcher=fetch){
 const controller=new AbortController(),abort=()=>controller.abort();
 if(signal?.aborted)throw Error('News request stopped.');
 signal?.addEventListener('abort',abort,{once:true});const timer=setTimeout(abort,8000);
 try{
  const response=await fetcher((stage===true?STAGE_API:API)+'/v1/community/news',{method:'GET',credentials:'omit',cache:'no-store',redirect:'error',signal:controller.signal});
  if(!response.ok||!/^application\/json\b/i.test(response.headers.get('content-type')||''))throw Error('Community news unavailable.');
  const raw=await response.json();
  if(controller.signal.aborted)throw Error('News request stopped.');
  return projectCommunityNews(raw);
 }finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);}
}
