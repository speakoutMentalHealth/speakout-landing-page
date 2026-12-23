// Optional private-device practice recall. Only public lesson IDs; no account/profile,
 // scores, timestamps, text responses, authentication tokens or network transmission.
export const PRACTICE_KEY='speakout.community.practice.v1';
const MAX_BYTES=350000;
export function createPracticeStore(getStorage,validIds){
 const sanitize=values=>[...new Set(Array.isArray(values)?values.filter(id=>typeof id==='string'&&validIds.has(id)):[])];
 function read(){
  try{
   const raw=getStorage().getItem(PRACTICE_KEY);
   if(raw===null)return {enabled:false,ids:[],available:true};
   if(raw.length>MAX_BYTES)return {enabled:false,ids:[],available:true};
   const data=JSON.parse(raw);
   if(!data||data.version!==1||data.enabled!==true||!Array.isArray(data.ids)||Object.keys(data).length!==3)return {enabled:false,ids:[],available:true};
   return {enabled:true,ids:sanitize(data.ids),available:true};
  }catch{return {enabled:false,ids:[],available:false};}
 }
 function write(ids){
  try{
   const storage=getStorage(),record=JSON.stringify({version:1,enabled:true,ids:sanitize([...ids])});
   if(record.length>MAX_BYTES)return false;
   storage.setItem(PRACTICE_KEY,record);
   return storage.getItem(PRACTICE_KEY)===record;
  }catch{return false;}
 }
 function clear(){
  try{const storage=getStorage();storage.removeItem(PRACTICE_KEY);return storage.getItem(PRACTICE_KEY)===null;}catch{return false;}
 }
 return {read,write,clear};
}
export function browserPracticeStore(validIds){return createPracticeStore(()=>window.localStorage,validIds);}
