import {isPublicBook} from "../../../js/content-visibility.js";
import {libraryAccess,canReadLibraryBook,memberManuscript} from "../../../js/library-access-policy.js";
import {libraryChapterSlides,libraryCoverUrl} from "../../../js/library-content.js";

export const LIBRARY_PAGE_SIZE=24;
const MAX_SECTIONS=200,MAX_BODY=80000,MAX_BOOK=2000000;
const idOk=id=>typeof id==="string"&&/^[A-Za-z0-9_-]{1,120}$/.test(id);
const uidOk=uid=>typeof uid==="string"&&/^[A-Za-z0-9_-]{1,128}$/.test(uid);
const obj=v=>v!==null&&typeof v==="object"&&!Array.isArray(v);
const only=(v,keys)=>obj(v)&&Object.keys(v).every(k=>keys.includes(k));
const text=(v,max=400)=>typeof v==="string"?v.trim().slice(0,max):"";
const reply=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{"cache-control":"private, no-store","content-type":"application/json; charset=utf-8"}});
const fail=(message,status)=>{throw Object.assign(new Error(message),{status,librarySafe:true});};
const approved=user=>uidOk(user?.uid)&&user.profile?.status==="approved"&&(user.profile.uid===undefined||user.profile.uid===user.uid);
const base={schemaVersion:1};

// Render as native Text, not executable HTML; exclude embedded or active content.
export function nativeReadingText(value){
 if(typeof value!=="string"||value.length>MAX_BODY)return "";
 const entities={nbsp:" ",amp:"&",lt:"<",gt:">",quot:'"',apos:"'",ndash:"–",mdash:"—",lsquo:"‘",rsquo:"’",ldquo:"“",rdquo:"”",hellip:"…",bull:"•"};
 return value.replace(/<!--[\s\S]*?-->/g,"").replace(/<(script|style|iframe|object|svg|video|audio|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,"")
  .replace(/<br\s*\/?>/gi,"\n").replace(/<li\b[^>]*>/gi,"\n• ").replace(/<\/(?:p|div|li|ul|ol|h[1-6]|blockquote|section|article|tr)\s*>/gi,"\n\n")
  .replace(/<[^>]*>/g,"").replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi,(all,key)=>{
   if(key[0]==="#"){const n=key[1].toLowerCase()==="x"?parseInt(key.slice(2),16):parseInt(key.slice(1),10);return n>0&&n<=0x10ffff&&!(n>=0xd800&&n<=0xdfff)?String.fromCodePoint(n):"";}return entities[key.toLowerCase()]??all;
  }).replace(/\r\n?/g,"\n").replace(/[ \t]+\n/g,"\n").replace(/\n{3,}/g,"\n\n").trim();
}
function safeCover(book){
 const raw=libraryCoverUrl(book.coverUrl)||libraryCoverUrl(book.coverImage);
 if(!raw.includes("..")&&/^(?:\.\/)?(?:images|assets)\/[a-z0-9/_\-.]+$/i.test(raw))return "https://speakoutmentalhealth.org/"+raw.replace(/^\.\//,"");
 try{const url=new URL(raw);return url.origin==="https://speakoutmentalhealth.org"&&/^\/(?:images|assets)\/[a-z0-9/_\-.]+$/i.test(url.pathname)&&!url.search&&!url.hash?url.href:"";}catch{return "";}
}
/** Keep section order/IDs identical to book-reader.html for supported structured formats. */
export function nativeSections(book,privateRecord){
 if(libraryAccess(book)==="paid")return null;
 let source;
 if(libraryAccess(book)==="members"){
  const chapters=memberManuscript(book,privateRecord);
  if(!chapters)return null;
  source=libraryChapterSlides({...book,chapters});
 }else{
  const slides=Array.isArray(book.bookSlides)&&book.bookSlides.length?book.bookSlides:Array.isArray(book.slides)&&book.slides.length?book.slides:null;
  if(slides)source=slides.map((slide,index)=>obj(slide)?{id:slide.id||"slide-"+(index+1),title:slide.title||"Section "+(index+1),body:slide.body||slide.contentHtml||slide.content}:null);
  else if(!book.readerHtml&&!book.contentHtml&&!book.content)source=libraryChapterSlides(book);
  else return null; // Legacy unified HTML is split by DOM on the web; never invent incompatible indexes.
 }
 if(!Array.isArray(source)||source.length<1||source.length>MAX_SECTIONS)return null;
 let bytes=0;
 const rows=source.map(s=>{
  if(!obj(s)||!idOk(s.id)||typeof s.title!=="string"||!s.title.trim()||s.title.length>240||typeof s.body!=="string"||!s.body.trim()||s.body.length>MAX_BODY)return null;
  bytes+=s.body.length;
  const body=nativeReadingText(s.body);
  return body?{id:s.id,title:s.title,body,raw:s.body}:null;
 });
 return bytes<=MAX_BOOK&&rows.every(Boolean)&&new Set(rows.map(s=>s.id)).size===rows.length?rows:null;
}
function listing(book){
 if(!obj(book)||!idOk(book.id)||!isPublicBook(book))return null;
 const access=libraryAccess(book),title=text(book.title,240),author=text(book.author||book.authorName,240),category=text(book.category,120);
 if(!title||!author||!category)return null;
 return {id:book.id,title,author,category,description:nativeReadingText(text(book.shortDescription||book.description,1800)),coverUrl:safeCover(book),access,
  nativeReader:access==="members"||access==="free"&&!!nativeSections(book,null)};
}
const pathFor=(uid,id)=>"readingProgress/"+uid+"_book_"+id;
const preferencePath=(uid,id)=>"libraryPersonal/"+uid+"/books/"+id;
const safeIndex=(v,count)=>Number.isInteger(v)&&v>=0&&v<count;
async function editionKey(book,sections){
 const bytes=new TextEncoder().encode(JSON.stringify([book.id,book.contentVersion||"",sections.map(s=>[s.id,s.title,s.raw])]));
 return [...new Uint8Array(await crypto.subtle.digest("SHA-256",bytes))].map(b=>b.toString(16).padStart(2,"0")).join("");
}
export function projectProgress(record,uid,bookId,count,edition){
 if(record&&(record.userId!==uid||record.type!=="book"||(record.itemId||record.bookId)!==bookId||(record.itemId!==undefined&&record.itemId!==bookId)||(record.bookId!==undefined&&record.bookId!==bookId)))fail("Reading record could not be verified.",409);
 const conflict=!!record&&(record.nativeEditionKey&&record.nativeEditionKey!==edition||Number.isInteger(record.totalSlides)&&record.totalSlides!==count);
 if(conflict)return {currentSlideIndex:0,completedSlides:[],percent:0,conflict:true};
 const completedSlides=[...new Set((Array.isArray(record?.completedSlides)?record.completedSlides:[]).map(Number).filter(v=>safeIndex(v,count)))].sort((a,b)=>a-b);
 return {currentSlideIndex:safeIndex(record?.currentSlideIndex,count)?record.currentSlideIndex:0,completedSlides,percent:Math.round(completedSlides.length/count*100),conflict:false};
}
async function resolveBook(get,bookId,user){
 const book=await get("books/"+bookId);
 if(!book||book.id!==bookId||!listing(book))fail("Book not available.",404);
 const access=libraryAccess(book);
 if(access==="paid")fail("Use the existing web library for this title.",403);
 if(access==="members"&&(!approved(user)||!canReadLibraryBook(book,user,user.profile)))fail("Approved library account required.",403);
 const manuscript=access==="members"?await get("memberLibraryContent/"+bookId):null;
 const sections=nativeSections(book,manuscript);
 if(!sections)fail("This title uses the existing web reader or is not released for native reading.",409);
 return {book,sections,edition:await editionKey(book,sections)};
}
function account(user){if(!approved(user))fail("Approved library account required.",403);return user.uid;}
async function freshActor(tx,user){
 const profile=await tx.get("users/"+account(user));
 if(profile?.status!=="approved"||(profile.uid!==undefined&&profile.uid!==user.uid))fail("Approved library account required.",403);
 return {...user,profile};
}
function prefsRows(rows){
 return rows.filter(r=>idOk(r.id)&&r.favorite===true).map(r=>r.id);
}
function historyRows(rows,uid){
 return rows.filter(r=>r.userId===uid&&r.type==="book"&&idOk(r.itemId||r.bookId)&&(!r.itemId||!r.bookId||r.itemId===r.bookId)).map(r=>({
  id:r.itemId||r.bookId,currentSlideIndex:Number.isInteger(r.currentSlideIndex)&&r.currentSlideIndex>=0?r.currentSlideIndex:0,
  percent:typeof r.percent==="number"&&Number.isFinite(r.percent)?Math.min(100,Math.max(0,Math.round(r.percent))):null
 }));
}
/** One projected metadata cache per stage isolate; no manuscript, identity, favorite or progress caching. */
export function createNativeLibraryService(){
 let cached=null;
 async function metadata(listBooks,now){
  if(cached&&now<cached.until)return cached.value;
  const raw=await listBooks();
  const rows=raw.documents.map(listing).filter(Boolean).sort((a,b)=>a.title.localeCompare(b.title,"en")||a.id.localeCompare(b.id,"en"));
  const unique=[...new Map(rows.map(row=>[row.id,row])).values()];
  const value={rows:unique,truncated:!!raw.truncated};
  cached={until:now+60000,value};
  return value;
 }
 return async function route({enabled,user,data,get,listBooks,listPersonal,listHistory,transaction,now=Date.now()}){
  if(enabled!==true)return reply({error:"Native Library access is not available in this environment."},404);
  if(!obj(data)||typeof data.action!=="string")return reply({error:"Invalid Library request."},400);
  try{
   if(data.action==="catalogue"){
    if(!only(data,["action","page","search","category","access","view"])||!Number.isInteger(data.page)||data.page<0||data.page>10000||
      typeof data.search!=="string"||data.search.length>120||typeof data.category!=="string"||data.category.length>120||
      !["all","free","members","paid"].includes(data.access)||!["all","saved","history"].includes(data.view))fail("Invalid catalogue filters.",400);
    const catalogue=await metadata(listBooks,now);
    let matching=catalogue.rows,personalTruncated=false;
    if(data.view!=="all"){
     const uid=account(user),personal=data.view==="saved"?await listPersonal(uid):await listHistory(uid);
     const ids=new Set(data.view==="saved"?prefsRows(personal.documents):historyRows(personal.documents,uid).map(row=>row.id));
     matching=matching.filter(row=>ids.has(row.id));personalTruncated=!!personal.truncated;
    }
    const search=data.search.trim().toLowerCase();
    matching=matching.filter(row=>(data.access==="all"||row.access===data.access)&&(!data.category||row.category===data.category)&&(!search||(row.title+" "+row.author+" "+row.category+" "+row.description).toLowerCase().includes(search)));
    return reply({...base,items:matching.slice(data.page*LIBRARY_PAGE_SIZE,(data.page+1)*LIBRARY_PAGE_SIZE),total:matching.length,page:data.page,pageSize:LIBRARY_PAGE_SIZE,
      categories:[...new Set(catalogue.rows.map(row=>row.category))].sort((a,b)=>a.localeCompare(b,"en")),truncated:catalogue.truncated||personalTruncated});
   }
   if(data.action==="shelf"){
    if(!only(data,["action"]))fail("Invalid shelf request.",400);
    const uid=account(user),[preferences,history]=await Promise.all([listPersonal(uid),listHistory(uid)]);
    return reply({...base,favorites:prefsRows(preferences.documents),history:historyRows(history.documents,uid),truncated:!!preferences.truncated||!!history.truncated});
   }
   if(data.action==="favorite"){
    if(!only(data,["action","bookId","favorite"])||!idOk(data.bookId)||typeof data.favorite!=="boolean")fail("Invalid favorite request.",400);
    const uid=account(user);
    await transaction(async tx=>{
     await freshActor(tx,user);const book=await tx.get("books/"+data.bookId);
     if(!book||book.id!==data.bookId||!listing(book))fail("Book not available.",404);
     const path=preferencePath(uid,data.bookId),previous=await tx.get(path);
     const patch={favorite:data.favorite,updatedAt:new Date(now)};
     if(previous)tx.patch(path,patch);else tx.set(path,patch);
    });
    return reply({...base,bookId:data.bookId,favorite:data.favorite});
   }
   if(data.action==="book"){
    if(!only(data,["action","bookId"])||!idOk(data.bookId))fail("Invalid book identifier.",400);
    const {book,sections,edition}=await resolveBook(get,data.bookId,user);
    const progress=approved(user)?projectProgress(await get(pathFor(user.uid,data.bookId)),user.uid,data.bookId,sections.length,edition):null;
    return reply({...base,book:listing(book),edition,sections:sections.map(s=>({id:s.id,title:s.title})),progress});
   }
   if(data.action==="section"){
    if(!only(data,["action","bookId","edition","index"])||!idOk(data.bookId)||typeof data.edition!=="string"||!/^[a-f0-9]{64}$/.test(data.edition))fail("Invalid section request.",400);
    const {sections,edition}=await resolveBook(get,data.bookId,user);
    if(data.edition!==edition)fail("This reading edition changed. Reopen the book.",409);
    if(!safeIndex(data.index,sections.length))fail("Section unavailable.",404);
    const s=sections[data.index];
    return reply({...base,bookId:data.bookId,edition,index:data.index,section:{id:s.id,title:s.title,text:s.body}});
   }
   if(data.action==="save-progress"){
    if(!only(data,["action","bookId","edition","currentSlideIndex","completedSlides"])||!idOk(data.bookId)||typeof data.edition!=="string"||!/^[a-f0-9]{64}$/.test(data.edition)||!Array.isArray(data.completedSlides)||data.completedSlides.length>MAX_SECTIONS)fail("Invalid reading update.",400);
    const uid=account(user);
    const result=await transaction(async tx=>{
     const actor=await freshActor(tx,user);
     const {book,sections,edition}=await resolveBook(tx.get,data.bookId,actor);
     if(data.edition!==edition)fail("This reading edition changed. Reopen the book.",409);
     if(!safeIndex(data.currentSlideIndex,sections.length)||data.completedSlides.some(i=>!safeIndex(i,sections.length)))fail("Invalid reading position.",400);
     const path=pathFor(uid,data.bookId),existing=await tx.get(path),old=projectProgress(existing,uid,data.bookId,sections.length,edition);
     if(old.conflict)fail("Your saved progress belongs to another reading edition. Contact SpeakOut to avoid losing it.",409);
     const completedSlides=[...new Set([...old.completedSlides,...data.completedSlides])].sort((a,b)=>a-b),percent=Math.round(completedSlides.length/sections.length*100);
     const patch={userId:uid,userEmail:text(actor.email||actor.profile.email,300),type:"book",itemId:book.id,bookId:book.id,title:text(book.title,240),category:text(book.category,120),
      audience:Array.isArray(book.audience)?book.audience.filter(a=>typeof a==="string").slice(0,30):typeof book.audience==="string"?[book.audience]:[],
      completedSlides,currentSlideIndex:data.currentSlideIndex,completedCount:completedSlides.length,totalSlides:sections.length,percent,progress:percent,completed:percent===100,
      status:percent===100?"completed":percent>0?"in-progress":"opened",nativeEditionKey:edition,updatedAt:new Date(now),...(!existing?.openedAt?{openedAt:new Date(now)}:{}),
      ...(percent===100&&!existing?.completedAt?{completedAt:new Date(now)}:{})};
     if(existing)tx.patch(path,patch);else tx.set(path,patch);
     return {currentSlideIndex:data.currentSlideIndex,completedSlides,percent,conflict:false};
    });
    return reply({...base,bookId:data.bookId,edition:data.edition,progress:result});
   }
   fail("Unknown Library action.",400);
  }catch(error){
   const status=[400,401,403,404,409,429].includes(error?.status)?error.status:503;
   // Only helper-generated errors with fixed messages are returned; upstream errors stay generic.
   const message=status===503?"Library service temporarily unavailable.":error?.librarySafe===true?error.message:
     status===403?"Approved access required or use the existing web library.":status===404?"Book or section unavailable.":status===409?"Reading edition or native format unavailable. Reopen the book or use the web reader.":status===429?"Library service is busy.":"Invalid Library request.";
   return reply({error:message},status);
  }
 };
}
