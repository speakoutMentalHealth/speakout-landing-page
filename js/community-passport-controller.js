import {passportAPI,passportProfile,projectDashboard} from './community-passport-model.js';
/** The same approved student record contract as the native app. No private persistence. */
export function createPassportController({host,currentUser,readProfile,available,render,readStudy=null,request=fetch}){
 const endpoint=passportAPI(host);
 let generation=0,active=null;
 function clear(state='hidden'){
  ++generation;active?.abort();active=null;render({state});
 }
 async function refresh({includeStudy=false}={}){
  clear('checking');
  const attempt=generation,user=currentUser(),uid=user?.uid;
  if(!endpoint){render({state:'unsupported-host'});return;}
  if(!available()){render({state:'offline'});return;}
  if(!uid){render({state:'guest'});return;}
  const c=new AbortController();active=c;
  const current=()=>generation===attempt&&currentUser()?.uid===uid&&available()&&!c.signal.aborted;
  const timer=setTimeout(()=>c.abort(),20000);
  // Timeout and explicit cancellation must stop both a deferred profile read and fetch.
  const abort=()=>{if(generation===attempt){active=null;++generation;render({state:available()?'unavailable':'offline'});}};
  c.signal.addEventListener('abort',abort,{once:true});
  try{
   const first=passportProfile(await readProfile(uid),uid);
   if(!current())return;
   if(first!=='student'){render({state:first});return;}
   const token=await user.getIdToken();
   if(!current())return;
   if(typeof token!=='string'||!token||/[\r\n]/.test(token))throw Error('Session unavailable.');
   const response=await request(endpoint,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:'{}',
    credentials:'omit',cache:'no-store',redirect:'error',signal:c.signal});
   if(!current())return;
   if(response.status===401){render({state:'guest'});return;}
   if(response.status===403){render({state:'not-approved'});return;}
   if(!response.ok){render({state:response.status===429?'busy':'unavailable'});return;}
   const content=projectDashboard(await response.json(),uid);
   if(!current())return;
   let study=null;
   if(includeStudy&&readStudy){try{study=await readStudy(uid);}catch{study='unavailable';}if(!current())return;}
   const second=passportProfile(await readProfile(uid),uid);
   if(!current())return;
   if(second!=='student'){render({state:second});return;}
   render({state:'ready',dashboard:content,study});
  }catch{if(current())render({state:'unavailable'});}
  finally{clearTimeout(timer);c.signal.removeEventListener('abort',abort);if(active===c)active=null;}
 }
 return {refresh,clear};
}
