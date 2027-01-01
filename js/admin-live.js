import {auth,db} from './firebase-config.js';
import {requireRoles} from '../launch-role-guard.js';
import {onAuthStateChanged} from 'https://www.gstatic.com/firebasejs/12.14.0/firebase-auth.js';
import {doc,getDoc,getDocFromServer,setDoc,getDocs,getDocsFromServer,collection,query,orderBy,documentId,limit,startAfter,updateDoc,runTransaction,writeBatch,serverTimestamp,Timestamp} from 'https://www.gstatic.com/firebasejs/12.14.0/firebase-firestore.js';
import {sessions,getSession,dateLabel,allowedVideoURL,csvCell} from './speakout-live-catalogue.js';
import {summarizeGrowth,invitationDraft} from './speakout-live-growth.js';
const $=id=>document.getElementById(id),node=(tag,value,cls)=>{const e=document.createElement(tag);e.textContent=value||'';if(cls)e.className=cls;return e;};
let actor=null,selection=sessions[0],generation=0,records=[],last=null,busy=false,loaded=false,savedState=null,savedEvent=null,growthSequence=0,memberListSequence=0,draftSequence=0,memberLast=null;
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
 const hasLink=!!(allowedVideoURL($('meet').value.trim(),'meet')||allowedVideoURL($('watch').value.trim(),'youtube'));
 const future=Number.isFinite(start.getTime())&&start.getTime()>Date.now()&&$('start').value.startsWith('2027-');
 const ready=!!(actor&&loaded&&!busy&&hasLink&&future&&$('ready').checked&&$('title').value.trim()&&$('host').value.trim());
 $('open-registration').disabled=!ready||savedState==='open';$('copy-public').disabled=!loaded;
 const inviteReady=!!(actor&&loaded&&savedEvent&&savedState==='open'&&savedEvent.startAt.toMillis()>Date.now());
 $('reminder').disabled=!inviteReady;$('copy-invite').disabled=!inviteReady;$('copy-hour').disabled=!inviteReady;
 $('copy-thank').disabled=!(actor&&loaded&&savedEvent&&savedEvent.endAt.toMillis()<=Date.now()&&['open','closed','completed'].includes(savedState));
 $('publish-hint').textContent=!loaded?'Load the selected session first.':savedState==='open'?'Registration is already open. Share the public link; use Save to change the state.':!hasLink?'Add a valid Meet or YouTube viewing link.':!future?'Choose a future date and time in 2027.':!$('ready').checked?'Confirm the meeting arrangements using the checkbox.':!$('title').value.trim()||!$('host').value.trim()?'Enter a title and host.':'Ready to open registration. Click Open registration.';
}
function refs(id=selection.id){return [doc(db,'liveEvents',id),doc(db,'liveEvents',id,'private','meeting')];}
function clearRoster(){records=[];last=null;$('rows').replaceChildren();$('roster-status').textContent='';$('next').hidden=true;$('csv').disabled=true;}
function lock(){actor=null;generation++;loaded=false;$('workspace').hidden=true;clearRoster();clearGrowth();savedEvent=null;for(const id of ['title','host','start','watch','meet','replay'])$(id).value='';showSavedState(null);updateSetup();}
function localWAT(value){return new Date(new Date(value).getTime()+3600000).toISOString().slice(0,16);}
for(const s of sessions)$('session').append(new Option(dateLabel(s.start)+' — '+s.title,s.id));
$('session').value=selection.id;
async function loadSession(){
 const gen=++generation,s=selection;loaded=false;$('save').disabled=true;clearRoster();clearGrowth();savedEvent=null;showSavedState(null);
 $('title').value=s.title;$('host').value='Jerry Offorka';$('event-track').value=s.track;$('start').value=localWAT(s.start);$('state').value='draft';$('ready').checked=false;for(const id of ['watch','meet','replay'])$(id).value='';$('copy-status').textContent='';updateSetup();
 try{const [event,meeting]=await Promise.all(refs(s.id).map(p=>getDoc(p)));if(gen!==generation)return;
 if(event.exists()){const d=event.data();savedEvent=d;$('title').value=d.title;$('host').value=d.host;$('event-track').value=d.track;$('start').value=localWAT(d.startAt.toDate());$('state').value=d.state;$('watch').value=d.watchUrl;$('replay').value=d.replayUrl;}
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
for(const id of ['title','host','start','meet','watch','ready','state'])$(id).addEventListener(['ready','state'].includes(id)?'change':'input',updateSetup);
$('publish').onsubmit=async e=>{e.preventDefault();if(!actor||busy||!loaded)return;
 const s=selection,input=$('start').value,state=e.submitter?.id==='open-registration'?'open':$('state').value,title=$('title').value.trim(),host=$('host').value.trim(),start=new Date(input+'+01:00');
 const watch=allowedVideoURL($('watch').value.trim(),'youtube'),meet=allowedVideoURL($('meet').value.trim(),'meet'),replay=allowedVideoURL($('replay').value.trim(),'youtube');
 if(!title||!host||!Number.isFinite(start.getTime())||!input.startsWith('2027-'))return status('Enter the title, host and a valid 2027 time.',true);
 if([['watch',watch],['meet',meet],['replay',replay]].some(([id,value])=>$(id).value.trim()&&!value))return status('Enter valid Google Meet or YouTube video links. No other URL is accepted.',true);
 if(state==='open'&&(!$('ready').checked||start.getTime()<=Date.now()||(!meet&&!watch)))return status('Before opening registration, confirm arrangements, a future start time, and at least one genuine meeting or viewing link.',true);
 if(state==='completed'&&Date.now()<start.getTime()+3600000)return status('Cannot mark the session completed before its scheduled end.',true);
 busy=true;$('save').disabled=true;updateSetup();
 try{const batch=writeBatch(db),[eventRef,meetRef]=refs(s.id);batch.set(eventRef,{title,host,track:$('event-track').value,state,startAt:Timestamp.fromDate(start),endAt:Timestamp.fromMillis(start.getTime()+3600000),watchUrl:watch,replayUrl:replay,updatedAt:serverTimestamp()});batch.set(meetRef,{meetUrl:meet});await batch.commit();if(s===selection){savedEvent={title,host,track:$('event-track').value,state,startAt:Timestamp.fromDate(start),endAt:Timestamp.fromMillis(start.getTime()+3600000)};$('state').value=state;showSavedState(state);status(state==='open'?'Registration is open. Preview the public event, then share the public invitation link.':'Session settings saved. Public availability reflects the selected state.');$('ready').checked=false;}}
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
function inviteReady(){return !!(actor&&loaded&&savedEvent&&savedState==='open'&&savedEvent.startAt.toMillis()>Date.now());}
function currentDraft(kind,name=''){
 const url=kind==='thank'?publicURL(selection).replace('#event','#membership'):publicURL(selection);
 return invitationDraft({title:savedEvent.title,date:dateLabel(savedEvent.startAt.toDate()),url,kind,name});
}
async function copyDraft(kind){
 if(kind==='thank'){if($('copy-thank').disabled||!actor||!savedEvent)return;}else if(!inviteReady())return;
 const message=currentDraft(kind),out=kind==='thank'?$('growth-status'):$('copy-status');
 try{await navigator.clipboard.writeText(message);out.textContent='Draft copied. Nothing was sent. Check consent and recipient before sending through your authorised channel.';}catch{out.textContent=message;}
}
$('reminder').onclick=()=>void copyDraft('24h');
$('copy-invite').onclick=()=>void copyDraft('invite');
$('copy-hour').onclick=()=>void copyDraft('1h');
$('copy-thank').onclick=()=>void copyDraft('thank');

function clearGrowth(){
 growthSequence++;memberListSequence++;draftSequence++;memberLast=null;
 $('growth-metrics').replaceChildren();$('growth-metrics').hidden=true;$('growth-note').hidden=true;
 $('growth-status').textContent='Select a session and load the report. No totals have been loaded.';
 $('growth-load').disabled=false;$('membership-load').disabled=false;$('membership-next').hidden=true;
 $('membership-rows').replaceChildren();$('membership-roster').hidden=true;$('membership-admin-status').textContent='';
 $('membership-draft-field').hidden=true;$('membership-draft').value='';
}
function snapshotRows(snap){return snap.docs.map(x=>({uid:x.id,...x.data()}));}
const PAGE_SIZE=100,MAX_REPORT_ROWS=500;
async function boundedRows(path){
 const col=collection(db,...path),rows=[];let cursor=null;
 for(;;){
  const remaining=MAX_REPORT_ROWS-rows.length;
  const count=Math.min(PAGE_SIZE,remaining||1);
  const constraints=[orderBy(documentId())];if(cursor)constraints.push(startAfter(cursor));constraints.push(limit(count));
  const snap=await getDocsFromServer(query(col,...constraints));
  if(!remaining){if(snap.size)throw Error('report-limit');return rows;}
  rows.push(...snapshotRows(snap));if(snap.size<count)return rows;cursor=snap.docs.at(-1);
 }
}
function showMetric(label,value){
 const box=node('div','','growth-metric');box.append(node('strong',value===null?'—':String(value)),node('span',label));return box;
}
$('growth-load').onclick=async()=>{
 if(!actor||!loaded||busy)return;
 const s=selection,gen=generation,uid=actor.uid,run=++growthSequence;
 const current=()=>generation===gen&&growthSequence===run&&actor?.uid===uid&&selection===s;
 $('growth-load').disabled=true;$('growth-metrics').replaceChildren();$('growth-metrics').hidden=true;$('growth-note').hidden=true;
 $('growth-status').textContent='Reading current recorded event and opt-in totals…';
 try{
  const previous=sessions[sessions.indexOf(s)-1];
  const [rows,members,priorEvent]=await Promise.all([boundedRows(['liveEvents',s.id,'registrations']),boundedRows(['liveMembers']),previous?getDocFromServer(refs(previous.id)[0]):Promise.resolve(null)]);
  if(!current())return;
  // Match only the immediately preceding scheduled session. Missing/cancelled
  // sessions are not zero; label the comparison by date and recorded attendance.
  const hasPrior=!!(priorEvent?.exists()&&['open','closed','completed'].includes(priorEvent.data().state)&&priorEvent.data().endAt.toMillis()<=Date.now());
  const prior=hasPrior?await boundedRows(['liveEvents',previous.id,'registrations']):null;
  if(!current())return;
  const m=summarizeGrowth(rows,prior,members);
  const percent=(num,den)=>den>0?Math.round(100*num/den)+'%':null;
  const cells=[['Current seat records',m.requests],['Awaiting decision',m.pending],['Confirmed or attended',m.confirmed],['Verified attendance',m.attended],['Confirmation share of stored requests',percent(m.confirmed,m.requests)],['Attendance share of confirmed records',percent(m.attended,m.confirmed)],['Declined',m.declined],['Returning from previous session',m.returning],['Referred by friend',m.referrals],['Social media',m.social],['Partner / organisation',m.partners],['SpeakOut website',m.website],['Other source',m.other],['No source reported',m.unknownSource],['Active opt-in members',m.members],['Email opt-ins',m.email],['WhatsApp opt-ins',m.whatsapp]];
  $('growth-metrics').replaceChildren(...cells.map(([label,value])=>showMetric(label,value)));$('growth-metrics').hidden=false;
  $('growth-note').textContent='Snapshot of current stored records, including retained cancellations/declines only where present. Withdrawn/deleted records and impressions are not counted. '+(hasPrior?'Returning = verified attendees in both this session and '+previous.id+'. Mark actual attendance in the host roster before interpreting this measure.':'No previous comparable session record; return count unavailable.')+' Invitation sources are voluntary self-reports. One member can choose both channels; refresh for the latest consent.';
  $('growth-note').hidden=false;
  $('growth-status').textContent='Fresh report loaded from recorded data. It is not a live count of people currently in Meet.';
 }catch(error){if(current())$('growth-status').textContent=error.message==='report-limit'?'Report unavailable: one population exceeds 500 records. Use a reviewed larger-cohort report rather than claiming partial totals.':'Could not confirm the complete report from the server. No totals are shown.';}
 finally{if(current())$('growth-load').disabled=false;}
};
function renderMembers(rows){
 $('membership-rows').replaceChildren(...rows.map(r=>{
  const tr=node('tr'),name=node('td',r.name),channel=node('td'),actions=node('td');
  if(r.emailOptIn===true)channel.append(node('div','Email: '+r.email));
  if(r.whatsappOptIn===true)channel.append(node('div','WhatsApp (member-declared): '+r.whatsapp));
  if(inviteReady())actions.append(button('Prepare invite draft',()=>void memberDraft(r.uid)));
  else actions.append(node('span','Open a future session to prepare invitations.','muted'));
  tr.append(name,channel,actions);return tr;
 }));$('membership-roster').hidden=false;
}
async function loadMemberPage(next=false){
 if(!actor||!loaded||busy)return;
 draftSequence++;
 const gen=generation,uid=actor.uid,run=++memberListSequence,current=()=>generation===gen&&actor?.uid===uid&&memberListSequence===run;
 $('membership-load').disabled=true;$('membership-next').disabled=true;$('membership-roster').hidden=true;$('membership-rows').replaceChildren();$('membership-draft-field').hidden=true;$('membership-draft').value='';
 if(!next)memberLast=null;
 try{
  const constraints=[orderBy(documentId())];if(next&&memberLast)constraints.push(startAfter(memberLast));constraints.push(limit(PAGE_SIZE));
  const snap=await getDocsFromServer(query(collection(db,'liveMembers'),...constraints));if(!current())return;
  const rows=snapshotRows(snap);memberLast=snap.docs.at(-1)||null;$('membership-next').hidden=snap.size<PAGE_SIZE;renderMembers(rows);
  $('membership-admin-status').textContent=rows.length+' opted-in contact(s) on this page only. Refresh before contacting anyone.';
 }catch{if(current()){$('membership-next').hidden=true;$('membership-admin-status').textContent='Could not confirm current consent from the server. No contacts are shown.';}}
 finally{if(current()){$('membership-load').disabled=false;$('membership-next').disabled=false;}}
}
$('membership-load').onclick=()=>void loadMemberPage();
$('membership-next').onclick=()=>void loadMemberPage(true);
async function memberDraft(memberUid){
 if(!inviteReady())return;
 const gen=generation,uid=actor.uid,run=memberListSequence,draftRun=++draftSequence;
 const current=()=>generation===gen&&actor?.uid===uid&&memberListSequence===run&&draftSequence===draftRun&&inviteReady();
 $('membership-draft-field').hidden=true;$('membership-draft').value='';
 try{
  const snap=await getDocFromServer(doc(db,'liveMembers',memberUid));if(!current())return;
  const member=snap.exists()?snap.data():null;
  if(!member||(!member.emailOptIn&&!member.whatsappOptIn)){
   // Do not leave a known revoked contact visible in the earlier list snapshot.
   $('membership-rows').replaceChildren();$('membership-roster').hidden=true;$('membership-next').hidden=true;
   $('membership-admin-status').textContent='Membership is no longer active; do not send an invitation. Refresh the list.';return;
  }
  const channels=[member.emailOptIn?'Email: '+member.email:'',member.whatsappOptIn?'WhatsApp (verify channel ownership): '+member.whatsapp:''].filter(Boolean);
  $('membership-draft').value=channels.join('\n')+'\n\n'+currentDraft('invite',member.name);
  $('membership-draft-field').hidden=false;$('membership-admin-status').textContent='Recorded consent checked. Draft prepared privately; nothing was sent. Verify channel ownership and current consent before sending.';
 }catch{if(current()){$('membership-rows').replaceChildren();$('membership-roster').hidden=true;$('membership-next').hidden=true;$('membership-admin-status').textContent='Unable to verify current consent; invitation draft not prepared. Refresh the list.';}}
}

updateSetup();

let autoSequence=0;
async function automationAction(action){
 const current=selection,who=actor,seq=++autoSequence,out=$('live-auto-result');if(!who)return;
 const autoApproval=$('live-auto-seat').checked,capacity=Number($('live-auto-capacity').value);
 if(action!=='admin-status'&&!confirm(action==='admin-arm'?'Enable the selected event policy only?':'Stop automatic emails and seat approvals for this event?'))return;
 try{
  const {platformRequest}=await import('./platform-api.js');
  const result=await platformRequest('/v1/live-automation',{action,eventId:current.id,confirm:true,autoApproval,capacity});
  if(seq!==autoSequence||who!==actor||current!==selection)return;
  if(action==='admin-status'){
   const m=result.metrics||{},c=result.campaign;
   out.textContent=(result.enabled?'Email enabled':'Email disabled')+' · '+(c?.phase||'No active event policy')+' · '+(c?.autoApproval?'Automatic seats '+c.confirmedSeats+'/'+c.capacity:'Manual seats')+' · Accepted '+(m.accepted||0)+' · Rejected '+(m.rejected||0)+' · Uncertain '+(m.unknown||0)+' · Suppressed '+(m.suppressed||0)+' · Expired '+(m.expired||0)+' · Blocked '+(m.blocked||0)+' · Daily attempts '+(result.todayAttempts||0)+'/'+result.dailyCap;
  }else out.textContent=result.ok?'Policy change recorded. Check status to verify.':'No change confirmed.';
 }catch{if(seq===autoSequence&&who===actor&&current===selection)out.textContent='Automation unavailable or policy not permitted. No change confirmed.';}
}
$('live-auto-status').onclick=()=>void automationAction('admin-status');
$('live-auto-arm').onclick=()=>void automationAction('admin-arm');
$('live-auto-stop').onclick=()=>void automationAction('admin-disable');
