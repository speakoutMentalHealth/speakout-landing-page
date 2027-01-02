import {sessions,getSession,dateLabel,allowedVideoURL,calendarText} from './speakout-live-catalogue.js';
import {membershipData,sourceValue} from './speakout-live-growth.js';
let auth,db,onAuthStateChanged,signInWithPopup,GoogleAuthProvider,doc,getDoc,getDocFromServer,setDoc,deleteDoc,serverTimestamp;
let member=null,memberLoaded=false,memberGeneration=0,memberBusy=false;
const $=id=>document.getElementById(id), node=(tag,text,cls)=>{const x=document.createElement(tag);x.textContent=text||'';if(cls)x.className=cls;return x;};
let selected=getSession(new URLSearchParams(location.search).get('event'))||sessions[0],event=null,registration=null,user=null,generation=0,visible=8,submitting=false;
function status(message,bad=false){$('event-status').textContent=message;$('event-status').className='notice'+(bad?' error':'');}
function eventState(label,cta='Registration & joining',state='draft'){
 $('event-state').textContent=label;$('event-state').dataset.state=state;$('event-cta').textContent=cta+' ↘';
}
function trackLabel(track){return track==='Wellbeing'?'Relationships & wellbeing':'Everyday life & growth';}
function publicURL(s=selected){return 'https://speakoutmentalhealth.org/speakout-live.html?event='+encodeURIComponent(s.id)+'#event';}
function dateParts(value){
 const d=new Date(value),fmt=options=>new Intl.DateTimeFormat('en-NG',{timeZone:'Africa/Lagos',...options}).format(d);
 return {day:fmt({day:'2-digit'}),month:fmt({month:'short'}),time:fmt({weekday:'short'})+' · '+fmt({hour:'numeric',minute:'2-digit',hour12:true})+' WAT'};
}
function updateShare(){
 const url=publicURL(selected);
 $('share-url').value=url;$('share-url').hidden=true;$('share-status').textContent='';
 $('share-whatsapp').href='https://wa.me/?text='+encodeURIComponent((event?.title||selected.title)+' — '+dateLabel(dateFromEvent(event,selected))+' | SpeakOut Live. '+url);
 $('member-sign-in').href=$('membership-sign-in').href='auth.html?communityEntry=live&liveEvent='+encodeURIComponent(selected.id)+'#login';
}
function renderSelection(){
 if($('live-email-options')){$('live-email-options').hidden=true;$('live-future-consent').checked=false;$('live-event-consent').checked=false;}
 $('event-title').textContent=selected.title;$('event-date').textContent=dateLabel(selected.start);
 $('event-track').textContent=trackLabel(selected.track);$('event-track').className='track'+(selected.track==='Wellbeing'?' well':'');
 $('event-host').textContent='Proposed host: Jerry Offorka';
 $('event-summary').textContent=selected.id==='2027-01-01'?'A conversation about purpose, priorities and living intentionally.':'A practical, welcoming conversation about everyday life, growth and wellbeing.';
 updateShare();
}
function link(id,url){const el=$(id);el.hidden=!url;if(url)el.href=url;else el.removeAttribute('href');}
function dateFromEvent(d,s){return d?.startAt?.toDate?.()?.toISOString()||s.start;}
function eventRef(id=selected.id){return doc(db,'liveEvents',id);}
function regRef(id=selected.id,uid=user?.uid){return doc(db,'liveEvents',id,'registrations',uid);}
function refreshCards(){
 const q=$('query').value.trim().toLowerCase(),month=$('month').value,track=$('track').value;
 const matches=sessions.filter(s=>(!month||s.id.slice(5,7)===month)&&(!track||s.track===track)&&(!q||s.title.toLowerCase().includes(q)||trackLabel(s.track).toLowerCase().includes(q)));
 const rows=matches.slice(0,visible).map(s=>{
  const a=node('article','','session-card'),top=node('div','','session-top'),date=node('div','','session-date'),meta=node('div','','session-meta'),parts=dateParts(s.start),current=s.id===selected.id;
  a.dataset.selected=String(current);date.append(node('strong',parts.day),node('span',parts.month));meta.append(node('span',trackLabel(s.track),'track'+(s.track==='Wellbeing'?' well':'')),node('span',parts.time,'session-time'));top.append(date,meta);
  const heading=node('h3',s.title);const b=node('button',current?'Selected conversation':'View conversation →','button secondary');b.type='button';b.setAttribute('aria-label',(current?'Selected: ':'View conversation: ')+s.title);if(current)b.setAttribute('aria-current','true');
  b.addEventListener('click',()=>{const changed=selected.id!==s.id;selected=s;if(changed)history.pushState(null,'','?event='+s.id+'#event');refreshCards();void refresh();$('event-title').setAttribute('tabindex','-1');$('event-title').focus({preventScroll:true});$('event').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});});
  a.append(top,heading,b);return a;
 });
 $('cards').replaceChildren(...rows);$('count').textContent=matches.length?Math.min(visible,matches.length)+' of '+matches.length+' proposed sessions':'No matching sessions. Try another search or clear the filters.';$('more').hidden=visible>=matches.length;$('clear').hidden=!(q||month||track);
}
for(let month=1;month<=12;month++)$('month').append(new Option(new Intl.DateTimeFormat('en',{month:'long',timeZone:'UTC'}).format(new Date(Date.UTC(2027,month-1,1))),String(month).padStart(2,'0')));
for(const id of ['query','month','track'])$(id).addEventListener(id==='query'?'input':'change',()=>{visible=8;refreshCards();});
$('clear').onclick=()=>{for(const id of ['query','month','track'])$(id).value='';visible=8;refreshCards();$('query').focus();};
$('more').onclick=()=>{visible+=8;refreshCards();};
window.addEventListener('popstate',()=>{selected=getSession(new URLSearchParams(location.search).get('event'))||sessions[0];refreshCards();void refresh();});
renderSelection();refreshCards();
function resetPrivate(){registration=null;event=null;for(const id of ['register','registered','certificate','cancel','verification-help'])$(id).hidden=true;$('name').value='';$('registration-source').value='';$('quick-seat-box').hidden=true;$('quick-seat-name').textContent='';$('adult').checked=false;$('cert-consent').checked=false;for(const id of ['account-email','registered-message','cert-name','cert-title','cert-code','cert-date'])$(id).textContent='';for(const id of ['meet','watch','replay'])link(id,'');}
async function refresh(){
 const token=++generation,s=selected,u=user;resetPrivate();
 renderSelection();eventState('Checking availability');
 status('Checking publication and registration status…');
 if(!db){eventState('Availability unknown','Check registration status','error');status('The live registration service is not connected. You can still browse the proposed programme.',true);return;}
 try{const snap=await getDoc(eventRef(s.id));if(token!==generation)return;event=snap.exists()?snap.data():null;
 if(!event||event.state==='draft'){eventState('Registration opens soon','Check registration status');status('Proposed session — registration is not open yet. Check back after the host confirms the details.');return;}
 const d=event,now=Date.now(),start=d.startAt.toMillis(),end=d.endAt.toMillis();$('event-title').textContent=d.title;$('event-date').textContent=dateLabel(dateFromEvent(d,s));$('event-host').textContent=d.host; $('event-track').textContent=trackLabel(d.track);$('event-track').className='track'+(d.track==='Wellbeing'?' well':'');if(d.title!==s.title)$('event-summary').textContent='A practical, welcoming conversation about everyday life, growth and wellbeing.';updateShare();
 const available=d.state==='open'&&now<start;
 const message=d.state==='cancelled'?'This webinar has been cancelled.':d.state==='completed'?'The webinar has ended. Approved replay and certificates will appear when available.':available?'Registration is open. Request a free place.':'Registration is closed. Check the viewing options below.';
 eventState(d.state==='cancelled'?'Cancelled':d.state==='completed'?'Session ended':available?'Registration open':'Registration closed',available?'Request a free place':d.state==='completed'?'Replay & certificate':'Registration & joining',available?'open':'closed');
 status(message);link('watch',['open','closed'].includes(d.state)&&now<end?allowedVideoURL(d.watchUrl,'youtube'):'');link('replay',d.state==='completed'?allowedVideoURL(d.replayUrl,'youtube'):'');
 if(u){const rs=await getDoc(regRef(s.id,u.uid));if(token!==generation)return;registration=rs.exists()?rs.data():null;}
 if(registration){
  const r=registration;$('registered').hidden=false;if(['open','closed'].includes(d.state)&&now<end){const label=r.status==='confirmed'?'Seat confirmed':r.status==='requested'?'Request submitted':r.status==='declined'?'Request not confirmed':'Attendance recorded';eventState(label,'Open your registration',r.status==='confirmed'?'confirmed':'draft');}$('registered-message').textContent=({requested:'Request received. A Google Meet seat is not yet confirmed. Return here for the host’s decision.',confirmed:'Your Meet seat is confirmed. The join link appears here when the host provides it.',attended:'Attendance verified by the host.',declined:'Your request was not confirmed. Public viewing may still be available.'})[r.status]||'Registration recorded.';
  $('cancel').hidden=!(now<start&&['requested','confirmed','declined'].includes(r.status));
  if(['confirmed','attended'].includes(r.status)&&['open','closed'].includes(d.state)&&now<end){
   try{const meet=await getDoc(doc(db,'liveEvents',s.id,'private','meeting'));if(token!==generation)return;link('meet',meet.exists()?allowedVideoURL(meet.data().meetUrl,'meet'):'');}catch{/* no link is exposed if permissions or connection fail */}
  }
  if(r.certificateCode){const c=await getDoc(doc(db,'liveCertificateChecks',r.certificateCode));if(token!==generation)return;if(c.exists()&&c.data().active){const v=c.data();$('cert-name').textContent=v.name;$('cert-title').textContent=v.title;$('cert-code').textContent=r.certificateCode;$('cert-date').textContent='Issued '+dateLabel(v.issuedAt.toDate());$('certificate').hidden=false;}}
 }else if(available){
  $('register').hidden=false;$('auth-needed').hidden=!!u;$('signed-fields').hidden=!u||!u.emailVerified;
  if(u&&!u.emailVerified){$('verification-help').hidden=false;status('Verify your Google/email account first, then return or sign in again.',true);}
  if(u?.emailVerified){$('name').value=memberLoaded&&member?member.name:(u.displayName||'');$('account-email').textContent='Account: '+u.email;renderQuickSeat();}
 }
 }catch(e){if(token===generation){eventState('Availability unknown','Check registration status','error');status('Could not check live availability. The proposed calendar stays visible; no registration has been confirmed. Try refreshing.',true);console.warn('SpeakOut Live',e.code||'unavailable');}}
}
$('resume').onclick=()=>location.reload();
$('share').onclick=async()=>{const url=publicURL();try{await navigator.clipboard.writeText(url);$('share-status').textContent='Public event link copied.';}catch{$('share-url').hidden=false;$('share-url').select();$('share-status').textContent='Select and copy this public event link.';}};
async function googleSignIn(button,report){
 if(!auth)return;button.disabled=true;
 try{await signInWithPopup(auth,new GoogleAuthProvider());}catch(e){report('Google sign-in could not complete. Try again or use your existing SpeakOut account.',true);}finally{button.disabled=false;}
}
$('google').onclick=()=>void googleSignIn($('google'),status);
$('membership-google').onclick=()=>void googleSignIn($('membership-google'),membershipStatus);
async function submitSeat(name,adult,certificateConsent){
 if(submitting||!user?.emailVerified||!event||event.state!=='open'||adult!==true||Date.now()>=event.startAt.toMillis())return;
 const s=selected,u=user,cleanName=String(name||'').trim();if(cleanName.length<2||cleanName.length>100)return status('Please enter a valid name.',true);
 const source=sourceValue($('registration-source').value);
 submitting=true;$('submit').disabled=true;$('quick-seat').disabled=true;
 try{await setDoc(regRef(s.id,u.uid),{name:cleanName,email:u.email,adult:true,certificateConsent,status:'requested',createdAt:serverTimestamp(),...(source?{source}:{})});if(s===selected&&u===user)await refresh();}
 catch{if(s===selected&&u===user)status('Request was not confirmed. Registration may be closed, restricted or temporarily unavailable. Refresh to check before retrying.',true);}
 finally{submitting=false;$('submit').disabled=false;$('quick-seat').disabled=false;}
}
$('register').onsubmit=e=>{e.preventDefault();void submitSeat($('name').value,$('adult').checked,$('cert-consent').checked);};
// The quick action explicitly agrees to this event's terms in its own label and
// accompanying text. Membership consent itself never registers an attendee.
$('quick-seat').onclick=()=>{if(memberLoaded&&member&&user?.emailVerified)void submitSeat(member.name,true,false);};

function membershipStatus(text,bad=false){$('membership-status').textContent=text;$('membership-status').className='notice'+(bad?' error':'');}
function membershipRef(uid=user?.uid){return doc(db,'liveMembers',uid);}
function renderQuickSeat(){
 const show=!!(memberLoaded&&member&&user?.emailVerified&&!$('register').hidden&&!$('signed-fields').hidden);
 $('quick-seat-box').hidden=!show;$('quick-seat-name').textContent=show?member.name:'';
 if(show&&(!$('name').value||$('name').value===(user.displayName||'')))$('name').value=member.name;
}
function phoneField(){
 const selected=$('membership-whatsapp-optin').checked;
 $('membership-phone-field').hidden=!selected;$('membership-whatsapp').required=selected;
 if(!selected)$('membership-whatsapp').value='';
}
function resetMembership(){
 member=null;memberLoaded=false;$('membership-auth').hidden=true;$('membership-form').hidden=true;$('membership-refresh').hidden=true;$('membership-leave').hidden=true;
 for(const id of ['membership-name','membership-whatsapp'])$(id).value='';
 $('membership-account').textContent='';for(const id of ['membership-adult','membership-email','membership-whatsapp-optin'])$(id).checked=false;
 phoneField();renderQuickSeat();
}
async function refreshMembership(){
 const token=++memberGeneration,u=user;resetMembership();
 if(!db){membershipStatus('Membership is temporarily unavailable. No invitation preference has been changed.',true);return;}
 if(!u){$('membership-auth').hidden=false;membershipStatus('Sign in once to join or manage optional future invitations.');return;}
 // A member may see or revoke existing consent even after email/profile status changes.
 membershipStatus('Checking your invitation preferences…');$('membership-refresh').hidden=false;
 try{
  const snap=await getDocFromServer(membershipRef(u.uid));if(token!==memberGeneration||user?.uid!==u.uid)return;
  member=snap.exists()?snap.data():null;memberLoaded=true;
  $('membership-name').value=member?.name||u.displayName||'';$('membership-account').textContent=u.email?'Account: '+u.email:'';
  $('membership-adult').checked=!!member;$('membership-email').checked=member?.emailOptIn===true;$('membership-whatsapp-optin').checked=member?.whatsappOptIn===true;$('membership-whatsapp').value=member?.whatsapp||'';phoneField();
  $('membership-form').hidden=false;$('membership-leave').hidden=!member;
  $('membership-save').disabled=!u.emailVerified;$('membership-leave').disabled=false;
  for(const id of ['membership-name','membership-adult','membership-email','membership-whatsapp-optin','membership-whatsapp'])$(id).disabled=!u.emailVerified;
  membershipStatus(!u.emailVerified?'Verify your account before joining or changing invitation choices. You may still leave an existing membership.':member?'Your invitation membership is active. Edit your choices or leave below.':'You are not a member yet. Choose your invitation preferences if you want to stay connected.');
  renderQuickSeat();
 }catch{if(token===memberGeneration&&user?.uid===u.uid)membershipStatus('Could not check membership from the server. Refresh before changing anything.',true);}
}
$('membership-whatsapp-optin').onchange=phoneField;
$('membership-refresh').onclick=()=>{if(!memberBusy)void refreshMembership();};
$('membership-form').onsubmit=async e=>{
 e.preventDefault();if(memberBusy||!memberLoaded||!user?.emailVerified)return;
 const token=memberGeneration,u=user;
 let data;try{data=membershipData({name:$('membership-name').value,email:u.email,emailOptIn:$('membership-email').checked,whatsappOptIn:$('membership-whatsapp-optin').checked,whatsapp:$('membership-whatsapp').value,adult:$('membership-adult').checked,createdAt:member?.createdAt||serverTimestamp(),updatedAt:serverTimestamp()});}
 catch(error){membershipStatus(error.message,true);return;}
 memberBusy=true;$('membership-save').disabled=true;$('membership-leave').disabled=true;
 try{await setDoc(membershipRef(u.uid),data);if(token===memberGeneration&&user?.uid===u.uid)await refreshMembership();}
 catch{if(token===memberGeneration&&user?.uid===u.uid)membershipStatus('Your membership change was not confirmed. Refresh before retrying.',true);}
 finally{memberBusy=false;if(user?.uid===u.uid){$('membership-save').disabled=!u.emailVerified;$('membership-leave').disabled=false;}}
};
$('membership-leave').onclick=async()=>{
 if(memberBusy||!memberLoaded||!member||!user||!confirm('Leave membership and stop future invitation reminders? Your individual webinar registrations stay separate.'))return;
 const token=memberGeneration,u=user;memberBusy=true;$('membership-save').disabled=true;$('membership-leave').disabled=true;
 try{await deleteDoc(membershipRef(u.uid));if(token===memberGeneration&&user?.uid===u.uid){await refreshMembership();if(user?.uid===u.uid&&memberLoaded&&!member)membershipStatus('You have left the invitation membership. You can still request places for individual webinars.');}}
 catch{if(token===memberGeneration&&user?.uid===u.uid)membershipStatus('Leaving was not confirmed. Refresh to verify your membership before retrying.',true);}
 finally{memberBusy=false;if(user?.uid===u.uid){$('membership-save').disabled=!u.emailVerified;$('membership-leave').disabled=false;}}
};
$('cancel').onclick=async()=>{if(!registration||!user||!confirm('Withdraw your webinar registration?'))return;const s=selected,u=user;$('cancel').disabled=true;try{await deleteDoc(regRef(s.id,u.uid));if(s===selected)await refresh();}catch{status('Withdrawal could not be confirmed. Refresh to check.',true);}finally{$('cancel').disabled=false;}};
$('calendar').onclick=()=>{const s={...selected,start:dateFromEvent(event,selected),title:event?.title||selected.title};const blob=new Blob([calendarText(s)],{type:'text/calendar;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='speakout-live-'+s.id+'.ics';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
$('print-cert').onclick=()=>window.print();
$('verify-form').onsubmit=async e=>{e.preventDefault();const code=$('verify-code').value.trim().toLowerCase(),out=$('verify-result');if(!/^[a-f0-9]{32}$/.test(code))return;out.hidden=false;out.textContent='Checking…';try{const snap=await getDoc(doc(db,'liveCertificateChecks',code));const d=snap.data();out.textContent=snap.exists()&&d.active?'Valid attendance certificate for '+d.name+' — '+d.title+'. Issued '+dateLabel(d.issuedAt.toDate())+'.':'Certificate not found or inactive.';}catch{out.textContent='Verification service unavailable. No result confirmed.';}};
void (async()=>{
 try{
  const [config,a,f]=await Promise.all([import('./firebase-config.js'),import('https://www.gstatic.com/firebasejs/12.14.0/firebase-auth.js'),import('https://www.gstatic.com/firebasejs/12.14.0/firebase-firestore.js')]);
  ({auth,db}=config);({onAuthStateChanged,signInWithPopup,GoogleAuthProvider}=a);({doc,getDoc,getDocFromServer,setDoc,deleteDoc,serverTimestamp}=f);
  onAuthStateChanged(auth,u=>{$('live-email-options').hidden=true;$('live-future-consent').checked=false;$('live-event-consent').checked=false;user=u;void refreshMembership();void refresh();},()=>{user=null;void refreshMembership();void refresh();});
 }catch{void refreshMembership();void refresh();}
})();


// Explicit on-demand controls; no hidden enrollment or background status reads.
let emailActionSequence=0;
async function emailChoice(action,consent=false){
 const seq=++emailActionSequence,u=user,eventId=selected.id,out=$('live-email-status');if(!u){out.textContent='Sign in first to manage your emails.';return;}
 $('live-email-options').hidden=true;
 try{
  const {platformRequest}=await import('./platform-api.js');
  const result=await platformRequest('/v1/live-automation',{action,eventId,consent,version:'live-automatic-notices-v1'});
  if(seq!==emailActionSequence||u!==user||eventId!==selected.id)return;
  if(action==='status'){
   $('live-email-options').hidden=!result.enabled;$('live-future-consent').checked=result.future===true;$('live-event-consent').checked=result.event===true;
   $('live-future-consent').disabled=!result.marketing;$('live-future-save').disabled=!result.marketing;
   $('live-event-consent').disabled=!result.eventAvailable;$('live-event-save').disabled=!result.eventAvailable;
   out.textContent=result.enabled?'Choose and save each preference separately. Provider acceptance is not proof of delivery.':'Automatic email is not active. You can still withdraw a previous choice.';
  }else out.textContent=result.ok?'Your email choice was recorded. Load choices to review.':'No change was confirmed.';
 }catch{if(seq===emailActionSequence&&u===user&&eventId===selected.id)out.textContent='Email settings are unavailable. No change was confirmed.';}
}
$('live-email-load').onclick=()=>void emailChoice('status');
$('live-future-save').onclick=()=>void emailChoice($('live-future-consent').checked?'opt-future':'revoke-future',$('live-future-consent').checked);
$('live-event-save').onclick=()=>void emailChoice($('live-event-consent').checked?'opt-event':'revoke-event',$('live-event-consent').checked);
$('live-future-stop').onclick=()=>void emailChoice('revoke-future');
$('live-event-stop').onclick=()=>void emailChoice('revoke-event');
