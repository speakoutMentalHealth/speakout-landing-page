import {STAGING_API,PlatformError,statusMessage} from './platform.ts';
export const LIBRARY_PATH='/v1/library/native';
export type Access='free'|'members'|'paid';
export type ViewMode='all'|'saved'|'history';
export type BookSummary={id:string;title:string;author:string;category:string;description:string;coverUrl:string;access:Access;nativeReader:boolean};
export type CatalogueQuery={page:number;search:string;category:string;access:Access|'all';view:ViewMode};
export type Progress={currentSlideIndex:number;completedSlides:number[];percent:number;conflict:boolean};
export type Book={book:BookSummary;edition:string;sections:{id:string;title:string}[];progress:Progress|null};
export type Section={bookId:string;edition:string;index:number;section:{id:string;title:string;text:string}};
export type Catalogue={items:BookSummary[];total:number;page:number;pageSize:number;categories:string[];truncated:boolean};
export type Shelf={favorites:string[];history:{id:string;currentSlideIndex:number;percent:number|null}[];truncated:boolean};
export type LibraryRequest=({action:'catalogue'}&CatalogueQuery)|{action:'shelf'}|{action:'book';bookId:string}|{action:'section';bookId:string;edition:string;index:number}|{action:'favorite';bookId:string;favorite:boolean}|{action:'save-progress';bookId:string;edition:string;currentSlideIndex:number;completedSlides:number[]};
export type LibraryResult=Catalogue|Shelf|Book|Section|{bookId:string;favorite:boolean}|{bookId:string;edition:string;progress:Progress};
type R=Record<string,unknown>;
const invalid=():never=>{throw Error('Invalid Library response or request.');};
const obj=(v:unknown):R=>v&&typeof v==='object'&&!Array.isArray(v)?v as R:invalid();
const str=(v:unknown,max:number,empty=false):string=>typeof v==='string'&&v.length<=max&&(empty||v.trim())?v:invalid();
const id=(v:unknown)=>{const x=str(v,120);return /^[A-Za-z0-9_-]{1,120}$/.test(x)?x:invalid();};
const hash=(v:unknown)=>{const x=str(v,64);return /^[a-f0-9]{64}$/.test(x)?x:invalid();};
const int=(v:unknown,max:number):number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0&&v<=max?v:invalid();
const bool=(v:unknown):boolean=>typeof v==='boolean'?v:invalid();
const arr=(v:unknown,max:number):unknown[]=>Array.isArray(v)&&v.length<=max?v:invalid();
function access(v:unknown):Access{return v==='free'||v==='members'||v==='paid'?v:invalid();}
function metadata(raw:unknown):BookSummary {
 const v=obj(raw),coverUrl=str(v.coverUrl,1000,true);
 if(coverUrl&&!/^https:\/\/speakoutmentalhealth\.org\/(images|assets)\/[a-z0-9/_\-.]+$/i.test(coverUrl))invalid();
 return {id:id(v.id),title:str(v.title,240),author:str(v.author,240),category:str(v.category,120),description:str(v.description,1800,true),coverUrl,access:access(v.access),nativeReader:bool(v.nativeReader)};
}
function heading(raw:unknown){const v=obj(raw);return {id:id(v.id),title:str(v.title,240)};}
function progress(raw:unknown,count=200):Progress {
 const v=obj(raw),completedSlides=arr(v.completedSlides,count).map(x=>int(x,count-1)),percent=int(v.percent,100),conflict=bool(v.conflict);
 if(new Set(completedSlides).size!==completedSlides.length||(count!==200&&!conflict&&Math.round(completedSlides.length/count*100)!==percent))invalid();
 return {completedSlides,currentSlideIndex:int(v.currentSlideIndex,count-1),percent,conflict};
}
function bodyFor(input:LibraryRequest):LibraryRequest{
 switch(input.action){
  case 'catalogue': {const {page,search,category,access:a,view}=input;int(page,10000);str(search,120,true);str(category,120,true);if(a!=='all')access(a);if(!['all','saved','history'].includes(view))invalid();return {action:'catalogue',page,search,category,access:a,view};}
  case 'shelf':return {action:'shelf'};
  case 'book':return {action:'book',bookId:id(input.bookId)};
  case 'section':return {action:'section',bookId:id(input.bookId),edition:hash(input.edition),index:int(input.index,199)};
  case 'favorite':return {action:'favorite',bookId:id(input.bookId),favorite:bool(input.favorite)};
  case 'save-progress':return {action:'save-progress',bookId:id(input.bookId),edition:hash(input.edition),currentSlideIndex:int(input.currentSlideIndex,199),completedSlides:arr(input.completedSlides,200).map(x=>int(x,199))};
  default:return invalid();
 }
}
export function parseLibrary(raw:unknown,input:LibraryRequest):LibraryResult{
 const v=obj(raw);if(v.schemaVersion!==1)invalid();
 switch(input.action){
  case 'catalogue':{
   const items=arr(v.items,24).map(metadata),page=int(v.page,10000),total=int(v.total,500),categories=arr(v.categories,500).map(x=>str(x,120));
   if(page!==input.page||v.pageSize!==24||items.length!==Math.min(24,Math.max(0,total-24*page))||new Set(items.map(b=>b.id)).size!==items.length||items.some(b=>!categories.includes(b.category)||(input.category&&b.category!==input.category)||(input.access!=='all'&&b.access!==input.access)))invalid();
   return {items,page,total,pageSize:24,categories,truncated:bool(v.truncated)};
  }
  case 'shelf':return {favorites:arr(v.favorites,200).map(id),history:arr(v.history,200).map(raw=>{const h=obj(raw);return {id:id(h.id),currentSlideIndex:int(h.currentSlideIndex,Number.MAX_SAFE_INTEGER),percent:h.percent===null?null:int(h.percent,100)};}),truncated:bool(v.truncated)};
  case 'book':{const book=metadata(v.book),sections=arr(v.sections,200).map(heading);if(book.id!==input.bookId||book.access==='paid'||!book.nativeReader||!sections.length||new Set(sections.map(s=>s.id)).size!==sections.length)invalid();return {book,sections,edition:hash(v.edition),progress:v.progress===null?null:progress(v.progress,sections.length)};}
  case 'section':{const section=obj(v.section);if(v.bookId!==input.bookId||v.edition!==input.edition||v.index!==input.index)invalid();return {bookId:input.bookId,edition:input.edition,index:input.index,section:{...heading(section),text:str(section.text,80000)}};}
  case 'favorite':if(v.bookId!==input.bookId||v.favorite!==input.favorite)invalid();return {bookId:input.bookId,favorite:input.favorite};
  case 'save-progress':if(v.bookId!==input.bookId||v.edition!==input.edition)invalid();return {bookId:input.bookId,edition:input.edition,progress:progress(v.progress)};
 }
}
export async function readLibrary(tokenProvider:(()=>Promise<string>)|null,input:LibraryRequest,request:typeof fetch=fetch):Promise<LibraryResult>{
 let body:LibraryRequest;try{body=bodyFor(input);}catch{throw new PlatformError('Invalid Library request.',400);}
 if(!tokenProvider&&(body.action==='shelf'||body.action==='save-progress'||body.action==='favorite'||body.action==='catalogue'&&body.view!=='all'))throw new PlatformError('Sign in with an approved account.',401);
 const token=tokenProvider?await tokenProvider():null;if(tokenProvider&&(!token||/[\r\n]/.test(token)))throw new PlatformError('Sign in again.',401);
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),20000);
 try{
  let response:Response;try{response=await request(STAGING_API+LIBRARY_PATH,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body),credentials:'omit',redirect:'error',cache:'no-store',signal:controller.signal});}catch{throw new PlatformError('Unable to connect to Library. Check your connection and try again.');}
  if(!response.ok)throw new PlatformError(response.status===403?'Approved access is required, or use the existing web library.':response.status===409?'This reading edition or format changed. Reopen the title or use the web reader.':response.status===404?'This title or staging Library service is not available.':statusMessage(response.status),response.status);
  try{return parseLibrary(await response.json(),body);}catch{throw new PlatformError('Library returned an unexpected response. Try again later.');}
 }finally{clearTimeout(timer);}
}
