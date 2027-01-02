import {auth,db} from './firebase-config.js';
import {requireRoles} from '../launch-role-guard.js';
import {onAuthStateChanged} from 'https://www.gstatic.com/firebasejs/12.14.0/firebase-auth.js';
import {doc,getDoc,setDoc,getDocs,collection,query,orderBy,documentId,limit,startAfter,updateDoc,runTransaction,writeBatch,serverTimestamp,Timestamp} from 'https://www.gstatic.com/firebasejs/12.14.0/firebase-firestore.js';
import {sessions,getSession,dateLabel,allowedVideoURL,csvCell} from './speakout-live-catalogue.js';
const $=id=>document.getElementById(id),node=(tag,value,cls)=>{const e=document.createElement(tag);e.textContent=value||'';if(cls)e.className=cls;return e;};
let actor=null,selection=sessions[0],generation=0,records=[],last=null,busy=false,loaded=false,savedState=null;
function status(t,bad=false){$('status').textContent=t;$('status').className='notice'+(bad?' error':'');}
function stateLabel(state){return ({draft:'Draft — registration closed',open:'Registration open',closed:'Registration closed',completed:'Completed',cancelled:'Cancelled'})[state]||'Not published';}
function publicURL(s=selection){return 'https://speakoutmentalhealth.org/speakout-live.html?event='+encodeURIComponent(s.id)+'#event';}
function showSavedState(state){savedState=state;$('session-state').textContent=stateLabel(state);$('session-state').dataset.state=state||'draft';}
function updateSetup(){
 const s=selection,url=publicURL(s);
 $('public-url').value=url;$('preview-public').href=url;
 const title=$('title').value.trim()||s.title,start=new Date($('start').value+'+01:00');
 const fmt=d=>d.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');
 if(Number.isFinite(start.getTime())){
  const q=new URLSearchParams({action:'TEMPLATE',text:title,dates:fmt(start)+'/'+fmt(new Date(start.getTime()+3600000)),ctz:'Africa/Lagos',details:'SpeakOut Live. Add Google Meet video conferencing using the authorised host account. Public event: '+url});
  $('create-meet').href='https://calendar.google.com/calendar/render?'+q.toString();
 }else $('create-meet').href='https://calendar.google.com/calendar/';
 for(const [target,input,kind] of [['launch-meet','meet','meet'],['launch-watch','watch','youtube'],['launch-spaces','spaces','spaces']]){
  const url=actor&&loaded?allowedVideoURL($(input).value.trim(),kind):'';
  $(target).hidden=!url;if(url)$(target).href=url;else $(target).removeAttribute('href');
 }
 const hasLink=!!(allowedVideoURL($('meet').value.trim(),'meet')||allowedVideoURL($('watch').value.trim(),'youtube'));
 const future=Number.isFinite(start.getTime())&&start.getTime()>Date.now()&&$('start').value.startsWith('2027-');
 const ready=!!(actor&&loaded&&!busy&&hasLink&&future&&$('ready').checked&&$('title').value.trim()&&$('host').value.trim());
 $('open-registration').disabled=!ready||savedState==='open';$('copy-public').disabled=!loaded;$('reminder').disabled=!loaded;
 $('publish-hint').textContent=!loaded?'Load the selected session first.':savedState==='open'?'Registration is already open. Share the public link; use Save to change the state.':!hasLink?'Add a valid Meet or YouTube viewing link.':!future?'Choose a future date and time in 2027.':!$('ready').checked?'Confirm the meeting arrangements using the checkbox.':!$('title').value.trim()||!$('host').value.trim()?'Enter a title and host.':'Ready to open registration. Click Open registration.';
}
function refs(id=selection.id){return [doc(db,'liveEvents',id),doc(db,'liveEvents',id,'private','meeting')];}
function clearRoster(){records=[];last=null;$('rows').replaceChildren();$('roster-status').textContent='';$('next').hidden=true;$('csv').disabled=true;}
function lock(){actor=null;generation++;loaded=false;$('workspace').hidden=true;clearRoster();for(const id of ['title','host','start','watch','meet','replay','spaces'])$(id).value='';showSavedState(null);updateSetup();}
function localWAT(value){return new Date(new Date(value).getTime()+3600000).toISOString().slice(0,16);}
for(const s of sessions)$('session').append(new Option(dateLabel(s.start)+' — '+s.title,s.id));
$('session').value=selection.id;
async function loadSession(){
 const gen=++generation,s=selection;loaded=false;$('save').disabled=true;clearRoster();showSavedState(null);
 $('title').value=s.title;$('host').value='Jerry Offorka';$('event-track').value=s.track;$('start').value=localWAT(s.start);$('state').value='draft';$('ready').checked=false;for(const id of ['watch','meet','replay','spaces'])$(id).value='';$('copy-status').textContent='';updateSetup();
 try{const [event,meeting]=await Promise.all(refs(s.id).map(p=>getDoc(p)));if(gen!==generation)return;
 if(event.exists()){const d=event.data();$('title').value=d.title;$('host').value=d.host;$('event-track').value=d.track;$('start').value=localWAT(d.startAt.toDate());$('state').value=d.state;$('watch').value=d.watchUrl;$('replay').value=d.replayUrl;$('spaces').value=d.spacesUrl||'';}
 if(meeting.exists())$('meet').value=meeting.data().meetUrl;loaded=true;$('save').disabled=false;showSavedState(event.exists()?event.data().state:null);updateSetup();
 status('Session loaded. '+(event.exists()?'Review and update its current settings.':'No public session has been published.'));
 }catch{if(gen===generation)status('Could not read session configuration. Do not overwrite unknown data. Retry by selecting the session again.',true);}
}
onAuthStateChanged(auth,u=>{lock();if(!u)status('Sign in using your authorised SpeakOut administrator account.');});
requireRoles(['admin','super_admin'],async (u,profile)=>{
 if(auth.currentUser?.uid!==u.uid)return;
 if(profile.status!=='approved'||!['admin','super_admin'].includes(profile.role)){status('Approved administrator access required.',true);return;}
 if(profile.supportMode||localStorage.getItem('speakoutSupportSchoolId')){status('Exit school support mode before opening webinar administration.',true);return;}
 actor=u;$('workspace').hidden=false;await loadSession();
});
$('session').onchange=()=>{selection=getSession($('session').value);if(actor)void loadSession();};
for(const id of ['title','host','start','meet','watch','spaces','ready','state'])$(id).addEventListener(['ready','state'].includes(id)?'change':'input',updateSetup);
$('publish').onsubmit=async e=>{e.preventDefault();if(!actor||busy||!loaded)return;
 const s=selection,input=$('start').value,state=e.submitter?.id==='open-registration'?'open':$('state').value,title=$('title').value.trim(),host=$('host').value.trim(),start=new Date(input+'+01:00');
 const watch=allowedVideoURL($('watch').value.trim(),'youtube'),meet=allowedVideoURL($('meet').value.trim(),'meet'),replay=allowedVideoURL($('replay').value.trim(),'youtube'),spaces=allowedVideoURL($('spaces').value.trim(),'spaces');
 if(!title||!host||!Number.isFinite(start.getTime())||!input.startsWith('2027-'))return status('Enter the title, host and a valid 2027 time.',true);
 if([['watch',watch],['meet',meet],['replay',replay],['spaces',spaces]].some(([id,value])=>$(id).value.trim()&&!value))return status('Enter valid Google Meet, YouTube or X Spaces links in their respective fields.',true);
 if(state==='open'&&(!$('ready').checked||start.getTime()<=Date.now()||(!meet&&!watch)))return status('Before opening registration, confirm arrangements, a future start time, and at least one genuine meeting or viewing link.',true);
 if(state==='completed'&&Date.now()<start.getTime()+3600000)return status('Cannot mark the session completed before its scheduled end.',true);
 busy=true;$('save').disabled=true;updateSetup();
 try{const batch=writeBatch(db),[eventRef,meetRef]=refs(s.id);batch.set(eventRef,{title,host,track:$('event-track').value,state,startAt:Timestamp.fromDate(start),endAt:Timestamp.fromMillis(start.getTime()+3600000),watchUrl:watch,replayUrl:replay,...(spaces?{spacesUrl:spaces}:{}),updatedAt:serverTimestamp()});batch.set(meetRef,{meetUrl:meet});await batch.commit();if(s===selection){$('state').value=state;showSavedState(state);status(state==='open'?'Registration is open. Preview the public event, then share the public invitation link.':'Session settings saved. Public availability reflects the selected state.');$('ready').checked=false;}}
 catch{if(s===selection)status('Settings were not confirmed. Check permissions and connectivity; reload before retrying.',true);}finally{busy=false;$('save').disabled=!loaded;updateSetup();}
};
function button(label,click){const b=node('button',label,'button secondary');b.type='button';b.onclick=click;return b;}
function renderRoster(){
 const s=selection;$('rows').replaceChildren(...records.map(r=>{const tr=node('tr'),who=node('td'),state=node('td',r.status),actions=node('td');who.append(node('strong',r.name),node('div',r.email,'muted'));const btns=node('div','','row-actions');
 if(!r.certificateCode){for(const [label,st] of [['Confirm','confirmed'],['Decline','declined'],['Mark attended','attended']])if(r.status!==st)btns.append(button(label,()=>void transition(s,r,st)));if(r.status==='attended'&&r.certificateConsent)btns.append(button('Issue certificate',()=>void issue(s,r)));btns.append(button('Delete record',()=>void remove(s,r)));}
 else{btns.append(node('span','Issued: '+r.certificateCode,'mono'),button('Revoke certificate',()=>void revoke(s,r)));}
 actions.append(btns);tr.append(who,state,actions);return tr;}));$('csv').disabled=!records.length;
 $('roster-status').textContent=records.length+' record(s) in this page; '+records.filter(r=>r.status==='confirmed').length+' confirmed on this page. Counts are page-only.';}
async function loadRoster(next=false){if(!actor||!loaded||busy)return;const s=selection,gen=generation;
 try{const col=collection(db,'liveEvents',s.id,'registrations'),constraints=[orderBy(documentId())];if(next&&last)constraints.push(startAfter(last));constraints.push(limit(100));const snap=await getDocs(query(col,...constraints));if(gen!==generation)return;records=snap.docs.map(x=>({uid:x.id,...x.data()}));last=snap.docs.at(-1)||null;$('next').hidden=snap.size<100;renderRoster();}catch{if(gen===generation){clearRoster();$('roster-status').textContent='Could not load roster. No attendance count confirmed.';}}
}
function target(s,r){return doc(db,'liveEvents',s.id,'registrations',r.uid);}
async function transition(s,r,state){if(!actor||busy||s!==selection)return;if(state==='confirmed'&&!confirm('Confirm this request only if the private Meet room still has capacity. Continue?'))return;if(state==='attended'&&!confirm('Confirm that you independently verified this person attended. Continue?'))return;busy=true;try{await updateDoc(target(s,r),{status:state});status('Registration updated.');}catch{status('Update not confirmed. Attendance is only permitted after the scheduled start.',true);}finally{busy=false;if(selection===s)await loadRoster();}}
async function remove(s,r){if(!actor||busy||!confirm('Permanently delete this registration?'))return;busy=true;try{const {deleteDoc}=await import('https://www.gstatic.com/firebasejs/12.14.0/firebase-firestore.js');await deleteDoc(target(s,r));status('Registration removed.');}catch{status('Removal not confirmed.',true);}finally{busy=false;if(selection===s)await loadRoster();}}
async function issue(s,r){if(!actor||busy||s!==selection||!confirm('Issue a certificate of verified attendance?'))return;busy=true;
 try{const code=crypto.randomUUID().replaceAll('-',''),check=doc(db,'liveCertificateChecks',code),reg=target(s,r);await runTransaction(db,async t=>{const [rs,ev]=await Promise.all([t.get(reg),t.get(refs(s.id)[0])]);const d=rs.data(),event=ev.data();if(!d||d.status!=='attended'||!d.certificateConsent||d.certificateCode||event?.state!=='completed')throw new Error('not eligible');t.update(reg,{certificateCode:code});t.set(doc(db,'liveCertificateClaims',code),{eventId:s.id,uid:r.uid});t.set(check,{name:d.name,title:event.title,eventId:s.id,issuedAt:serverTimestamp(),active:true});});status('Certificate issued. The recipient can view it in their signed-in webinar session.');}
 catch{status('Certificate was not issued. The session must be completed, attendance verified and consent provided.',true);}finally{busy=false;if(selection===s)await loadRoster();}
}
async function revoke(s,r){if(!actor||busy||!confirm('Revoke this certificate? Verification will report it inactive.'))return;busy=true;try{await updateDoc(doc(db,'liveCertificateChecks',r.certificateCode),{active:false});status('Certificate revoked.');}catch{status('Revocation was not confirmed.',true);}finally{busy=false;if(selection===s)await loadRoster();}}
$('reload').onclick=()=>void loadRoster();$('next').onclick=()=>void loadRoster(true);
$('csv').onclick=()=>{if(!actor||!records.length)return;const data=[['Name','Email','Status','Certificate code'],...records.map(r=>[r.name,r.email,r.status,r.certificateCode||''])].map(row=>row.map(csvCell).join(',')).join('\r\n');const url=URL.createObjectURL(new Blob([data],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download='private-speakout-live-'+selection.id+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
$('copy-public').onclick=async()=>{if(!actor||!loaded)return;const url=publicURL();try{await navigator.clipboard.writeText(url);$('copy-status').textContent='Public event link copied.';}catch{$('public-url').select();$('copy-status').textContent='Select and copy the public event link above.';}};
$('reminder').onclick=async()=>{if(!actor||!loaded)return;const message='Reminder: '+$('title').value+' — '+dateLabel($('start').value+'+01:00')+'. Visit '+publicURL(selection)+' to confirm status and access the session. Please do not share private meeting links.';try{await navigator.clipboard.writeText(message);$('copy-status').textContent='Reminder copied. Send through your authorised mailbox or announcement channel.';}catch{$('copy-status').textContent=message;}};

updateSetup();
