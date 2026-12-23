import {libraryAccess} from "./library-access-policy.js";
const ORIGIN="https://speakout-platform-api-staging.speakout-platform-api.workers.dev";
const HOSTS=["speakout-portal-staging.web.app","speakout-portal-staging.firebaseapp.com"];
const idOk=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,120}$/.test(v);
const hashOk=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
export const nativeLibraryWebStage=host=>HOSTS.includes(host);
export function compatibleReading(book,slides){
 if(!idOk(book?.id)||libraryAccess(book)==="paid"||!Array.isArray(slides)||slides.length<1||slides.length>200)return false;
 const structured=libraryAccess(book)==="members"||[book.bookSlides,book.slides].some(a=>Array.isArray(a)&&a.length)||(!book.readerHtml&&!book.contentHtml&&!book.content&&Array.isArray(book.chapters)&&book.chapters.length);
 return !!structured&&slides.every(s=>idOk(s.id)&&typeof s.title==="string"&&s.title.trim()&&s.title.length<=240&&typeof s.body==="string"&&s.body.trim()&&s.body.length<=80000)&&new Set(slides.map(s=>s.id)).size===slides.length&&slides.reduce((n,s)=>n+s.body.length,0)<=2000000;
}
export async function webReadingEdition(book,slides){
 const bytes=new TextEncoder().encode(JSON.stringify([book.id,book.contentVersion||"",slides.map(s=>[s.id,s.title,s.body])]));
 return [...new Uint8Array(await crypto.subtle.digest("SHA-256",bytes))].map(b=>b.toString(16).padStart(2,"0")).join("");
}
export function checkedReadingProgress(value,count){
 if(!value||typeof value.conflict!=="boolean"||!Number.isInteger(value.currentSlideIndex)||value.currentSlideIndex<0||value.currentSlideIndex>=count||!Array.isArray(value.completedSlides)||value.completedSlides.some(i=>!Number.isInteger(i)||i<0||i>=count)||new Set(value.completedSlides).size!==value.completedSlides.length||value.percent!==Math.round(value.completedSlides.length/count*100))throw Error("Unexpected reading progress.");
 return {currentSlideIndex:value.currentSlideIndex,completedSlides:value.completedSlides,percent:value.percent,conflict:value.conflict};
}
export async function readNativeLibraryWeb(user,input,fetcher=fetch){
 if(!user||!idOk(input?.bookId))throw Error("Approved account required.");
 let body;
 if(input.action==="book")body={action:"book",bookId:input.bookId};
 else if(input.action==="save-progress"&&hashOk(input.edition)&&Number.isInteger(input.currentSlideIndex)&&input.currentSlideIndex>=0&&input.currentSlideIndex<200&&Array.isArray(input.completedSlides)&&input.completedSlides.length<=200&&input.completedSlides.every(i=>Number.isInteger(i)&&i>=0&&i<200))body={action:"save-progress",bookId:input.bookId,edition:input.edition,currentSlideIndex:input.currentSlideIndex,completedSlides:input.completedSlides};
 else throw Error("Invalid reading update.");
 const token=await user.getIdToken();if(!token||/[\r\n]/.test(token))throw Error("Sign in again.");
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),20000);
 try{
  const response=await fetcher(ORIGIN+"/v1/library/native",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify(body),credentials:"omit",redirect:"error",cache:"no-store",signal:controller.signal});
  if(!response.ok)throw Error(response.status===409?"Reading edition changed. Reopen the book.":"Shared reading progress unavailable. Try again later.");
  const value=await response.json();
  if(value?.schemaVersion!==1||!hashOk(value.edition)||!value.progress||(body.action==="book"?value.book?.id!==body.bookId||!Array.isArray(value.sections):value.bookId!==body.bookId||value.edition!==body.edition))throw Error("Unexpected reading response.");
  return value;
 }finally{clearTimeout(timer);}
}
