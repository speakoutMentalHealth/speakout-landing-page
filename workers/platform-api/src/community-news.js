/** Minimal, published-only projection of the existing editorial newsroom. */
const MAX=30;
const CATEGORIES=new Set(['news','event','school','outreach','media','partnership']);
const text=(fields,key,max)=>typeof fields?.[key]?.stringValue==='string'?fields[key].stringValue.replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,max):'';
export function communityNewsQuery(){
 return {select:{fields:['title','description','category','date','location','status','body'].map(fieldPath=>({fieldPath}))},from:[{collectionId:'newsEvents'}],
  where:{fieldFilter:{field:{fieldPath:'status'},op:'IN',value:{arrayValue:{values:[{stringValue:'active'},{stringValue:'published'}]}}}},limit:MAX};
}
export function communityNewsProjection(rows,project){
 if(!Array.isArray(rows)||typeof project!=='string'||!project||rows.some(row=>!row||row.error||(!row.document&&typeof row.readTime!=='string')))throw Error('Public newsroom unavailable.');
 const prefix='projects/'+project+'/databases/(default)/documents/newsEvents/';
 const items=new Map();let seen=0;
 for(const row of rows){
  if(!row.document)continue;
  seen++;
  const {name,fields}=row.document;
  if(typeof name!=='string'||!name.startsWith(prefix))continue;
  const id=name.slice(prefix.length),status=fields?.status?.stringValue,category=fields?.category?.stringValue;
  if(['__proto__','constructor','prototype'].includes(id)||!/^[A-Za-z0-9_-]{1,120}$/.test(id)||items.has(id)||!['active','published'].includes(status)||!CATEGORIES.has(category))continue;
  const title=text(fields,'title',150),date=text(fields,'date',40);
  if(!title)continue;
  items.set(id,{id,status,title,description:text(fields,'description',600),category,date,location:text(fields,'location',100),hasArticle:!!text(fields,'body',1)});
 }
 return {schemaVersion:1,items:[...items.values()].sort((a,b)=>b.date.localeCompare(a.date)||a.title.localeCompare(b.title)||a.id.localeCompare(b.id)).slice(0,MAX),truncated:seen>=MAX};
}
export function isCommunityNewsRequest(request){return request.method==='GET'&&!new URL(request.url).search&&!request.headers.has('authorization');}
