import {sessions,getSession,dateLabel,allowedVideoURL,calendarText} from './speakout-live-catalogue.js';
let auth,db,onAuthStateChanged,signInWithPopup,GoogleAuthProvider,doc,getDoc,setDoc,deleteDoc,serverTimestamp;
const $=id=>document.getElementById(id), node=(tag,text,cls)=>{const x=document.createElement(tag);x.textContent=text||'';if(cls)x.className=cls;return x;};
let selected=getSession(new URLSearchParams(location.search).get('event'))||sessions[0],event=null,registration=null,user=null,generation=0,visible=8,submitting=false;
function status(message,bad=false){$('event-status').textContent=message;$('event-status').className='notice'+(bad?' error':'');}
function link(id,url){const el=$(id);el.hidden=!url;if(url)el.href=url;else el.removeAttribute('href');}
function dateFromEvent(d,s){return d?.startAt?.toDate?.()?.toISOString()||s.start;}
function eventRef(id=selected.id){return doc(db,'liveEvents',id);}
function regRef(id=selected.id,uid=user?.uid){return doc(db,'liveEvents',id,'registrations',uid);}
function refreshCards(){
 const q=$('query').value.trim().toLowerCase(),month=$('month').value,track=$('track').value;
 const matches=sessions.filter(s=>(!month||s.id.slice(5,7)===month)&&(!track||s.track===track)&&(!q||s.title.toLowerCase().includes(q)));
 const rows=matches.slice(0,visible).map(s=>{const a=node('article','','card');a.append(node('span',s.track,'track'+(s.track==='Wellbeing'?' well':'')),node('h3',s.title),node('p',dateLabel(s.start),'muted'));
 const b=node('button','View session','button secondary');b.type='button';b.addEventListener('click',()=>{selected=s;history.replaceState(null,'','?event='+s.id+'#event');void refresh();$('event').scrollIntoView({behavior:'smooth'});});a.append(b);return a;});
 $('cards').replaceChildren(...rows);$('count').textContent=matches.length?Math.min(visible,matches.length)+' of '+matches.length+' proposed sessions':'No matching sessions';$('more').hidden=visible>=matches.length;
}
for(let month=1;month<=12;month++)$('month').append(new Option(new Intl.DateTimeFormat('en',{month:'long',timeZone:'UTC'}).format(new Date(Date.UTC(2027,month-1,1))),String(month).padStart(2,'0')));
for(const id of ['query','month','track'])$(id).addEventListener(id==='query'?'input':'change',()=>{visible=8;refreshCards();});
$('more').onclick=()=>{visible+=8;refreshCards();};refreshCards();
function resetPrivate(){registration=null;event=null;for(const id of ['register','registered','certificate','cancel'])$(id).hidden=true;$('name').value='';$('adult').checked=false;$('cert-consent').checked=false;for(const id of ['account-email','registered-message','cert-name','cert-title','cert-code','cert-date'])$(id).textContent='';for(const id of ['meet','watch','replay'])link(id,'');}
async function refresh(){
 const token=++generation,s=selected,u=user;resetPrivate();
 $('event-title').textContent=s.title;$('event-date').textContent=dateLabel(s.start);$('event-track').textContent=s.track;$('event-track').className='track'+(s.track==='Wellbeing'?' well':'');$('event-host').textContent='Proposed host: Jerry Offorka';
 status('Checking publication and registration status…');
 if(!db){status('The live registration service is not connected. You can still browse the proposed programme.',true);return;}
 try{const snap=await getDoc(eventRef(s.id));if(token!==generation)return;event=snap.exists()?snap.data():null;
 if(!event||event.state==='draft'){status('Proposed session — registration is not open yet. Check back after the host confirms the details.');return;}
 const d=event,now=Date.now(),start=d.startAt.toMillis(),end=d.endAt.toMillis();$('event-title').textContent=d.title;$('event-date').textContent=dateLabel(dateFromEvent(d,s));$('event-host').textContent='Host: '+d.host;
 const available=d.state==='open'&&now<start;
 const message=d.state==='cancelled'?'This webinar has been cancelled.':d.state==='completed'?'The webinar has ended. Approved replay and certificates will appear when available.':available?'Registration is open. Request a free place.':'Registration is closed. Check the viewing options below.';
 status(message);link('watch',['open','closed'].includes(d.state)&&now<end?allowedVideoURL(d.watchUrl,'youtube'):'');link('replay',d.state==='completed'?allowedVideoURL(d.replayUrl,'youtube'):'');
 if(u){const rs=await getDoc(regRef(s.id,u.uid));if(token!==generation)return;registration=rs.exists()?rs.data():null;}
 if(registration){
  const r=registration;$('registered').hidden=false;$('registered-message').textContent=({requested:'Request received. A Google Meet seat is not yet confirmed. Return here for the host’s decision.',confirmed:'Your Meet seat is confirmed. The join link appears here when the host provides it.',attended:'Attendance verified by the host.',declined:'Your request was not confirmed. Public viewing may still be available.'})[r.status]||'Registration recorded.';
  $('cancel').hidden=!(now<start&&['requested','confirmed','declined'].includes(r.status));
  if(['confirmed','attended'].includes(r.status)&&['open','closed'].includes(d.state)&&now<end){
   try{const meet=await getDoc(doc(db,'liveEvents',s.id,'private','meeting'));if(token!==generation)return;link('meet',meet.exists()?allowedVideoURL(meet.data().meetUrl,'meet'):'');}catch{/* no link is exposed if permissions or connection fail */}
  }
  if(r.certificateCode){const c=await getDoc(doc(db,'liveCertificateChecks',r.certificateCode));if(token!==generation)return;if(c.exists()&&c.data().active){const v=c.data();$('cert-name').textContent=v.name;$('cert-title').textContent=v.title;$('cert-code').textContent=r.certificateCode;$('cert-date').textContent='Issued '+dateLabel(v.issuedAt.toDate());$('certificate').hidden=false;}}
 }else if(available){
  $('register').hidden=false;$('auth-needed').hidden=!!u;$('signed-fields').hidden=!u||!u.emailVerified;
  if(u&&!u.emailVerified)status('Verify your Google/email account first, then return or sign in again.',true);
  if(u?.emailVerified){$('name').value=u.displayName||'';$('account-email').textContent='Account: '+u.email;}
 }
 }catch(e){if(token===generation){status('Could not check live availability. The proposed calendar stays visible; no registration has been confirmed. Try refreshing.',true);console.warn('SpeakOut Live',e.code||'unavailable');}}
}
$('google').onclick=async()=>{const b=$('google');b.disabled=true;try{await signInWithPopup(auth,new GoogleAuthProvider());}catch(e){status('Google sign-in could not complete. Try again or use your existing SpeakOut account.',true);}finally{b.disabled=false;}};
$('register').onsubmit=async e=>{e.preventDefault();if(submitting||!user?.emailVerified||!event||event.state!=='open'||!$('adult').checked)return;
 const s=selected,u=user,name=$('name').value.trim();if(name.length<2||name.length>100)return status('Please enter a valid name.',true);
 submitting=true;$('submit').disabled=true;
 try{await setDoc(regRef(s.id,u.uid),{name,email:u.email,adult:true,certificateConsent:$('cert-consent').checked,status:'requested',createdAt:serverTimestamp()});if(s===selected&&u===user)await refresh();}
 catch{if(s===selected)status('Request was not confirmed. Registration may be closed, restricted or temporarily unavailable. Refresh to check before retrying.',true);}
 finally{submitting=false;$('submit').disabled=false;}
};
$('cancel').onclick=async()=>{if(!registration||!user||!confirm('Withdraw your webinar registration?'))return;const s=selected,u=user;$('cancel').disabled=true;try{await deleteDoc(regRef(s.id,u.uid));if(s===selected)await refresh();}catch{status('Withdrawal could not be confirmed. Refresh to check.',true);}finally{$('cancel').disabled=false;}};
$('calendar').onclick=()=>{const s={...selected,start:dateFromEvent(event,selected),title:event?.title||selected.title};const blob=new Blob([calendarText(s)],{type:'text/calendar;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='speakout-live-'+s.id+'.ics';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
$('print-cert').onclick=()=>window.print();
$('verify-form').onsubmit=async e=>{e.preventDefault();const code=$('verify-code').value.trim().toLowerCase(),out=$('verify-result');if(!/^[a-f0-9]{32}$/.test(code))return;out.hidden=false;out.textContent='Checking…';try{const snap=await getDoc(doc(db,'liveCertificateChecks',code));const d=snap.data();out.textContent=snap.exists()&&d.active?'Valid attendance certificate for '+d.name+' — '+d.title+'. Issued '+dateLabel(d.issuedAt.toDate())+'.':'Certificate not found or inactive.';}catch{out.textContent='Verification service unavailable. No result confirmed.';}};
void (async()=>{
 try{
  const [config,a,f]=await Promise.all([import('./firebase-config.js'),import('https://www.gstatic.com/firebasejs/12.14.0/firebase-auth.js'),import('https://www.gstatic.com/firebasejs/12.14.0/firebase-firestore.js')]);
  ({auth,db}=config);({onAuthStateChanged,signInWithPopup,GoogleAuthProvider}=a);({doc,getDoc,setDoc,deleteDoc,serverTimestamp}=f);
  onAuthStateChanged(auth,u=>{user=u;void refresh();},()=>{user=null;void refresh();});
 }catch{void refresh();}
})();

