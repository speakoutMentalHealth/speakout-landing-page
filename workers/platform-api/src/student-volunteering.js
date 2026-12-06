// Dedicated, non-clinical event volunteering. All decisions are server-authorized.
const fail=(message,status=400)=>{throw Object.assign(Error(message),{status})};
const text=(v,max,label,required=true)=>{if(typeof v!=="string"||v.trim().length>max||(required&&!v.trim()))fail("Enter a valid "+label+".");return v.trim()};
const id=v=>{if(typeof v!=="string"||!/^[A-Za-z0-9_-]{1,180}$/.test(v))fail("Invalid identifier.");return v};
const date=v=>{if(typeof v!=="string"||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v).toISOString()!==v)fail("Invalid event date.");return v};
const int=(v,min,max,label)=>{if(!Number.isInteger(v)||v<min||v>max)fail("Invalid "+label+".");return v};
const DUTIES=["Registration desk","Event logistics","Educational materials","Supervised awareness activities","Media and technical support"];
const eventPath=key=>"studentVolunteerEvents/"+id(key);
const appPath=(key,uid)=>"studentVolunteerApplications/"+id(key)+"__"+id(uid);
const scopeKey=schoolId=>schoolId?"school:"+schoolId:"all";
const eligible=(p,event)=>!event.schoolId||(p.schoolId===event.schoolId&&p.schoolVerificationStatus==="verified");
const open=(event,now)=>event.status==="open"&&Date.parse(event.deadline)>now&&Date.parse(event.startsAt)>now&&event.approvedCount<event.capacity;
const viewEvent=e=>({id:e.id,title:e.title,description:e.description,location:e.location,startsAt:e.startsAt,endsAt:e.endsAt,deadline:e.deadline,duty:e.duty,schoolName:e.schoolName||"",capacity:e.capacity,approvedCount:e.approvedCount,status:e.status});
const viewApp=a=>({id:a.id,eventId:a.eventId,title:a.title,startsAt:a.startsAt,endsAt:a.endsAt,duty:a.duty,status:a.status,submittedAt:a.submittedAt,serviceMinutes:a.serviceMinutes||0,verifiedAt:a.verifiedAt||"",instructions:["approved","completed"].includes(a.status)?a.instructions||"":"",emailStatus:a.notice?.status||"not_sent"});
const adminApp=a=>({...viewApp(a),uid:a.uid,name:a.name,safeguardingConfirmed:a.safeguardingConfirmed===true});
export async function studentVolunteerRoute({action,user,data={},transaction,get,list,query,resolveSchool,send,mailEnabled=false,now=Date.now,uuid=()=>crypto.randomUUID()}){
 const role=user.profile.role;
 const admin=["admin","super_admin"].includes(role);
 const student=role==="student";
 if(!admin&&!student)fail("Student or administrator access required.",403);
 const adminOnly=()=>{if(!admin)fail("Administrator access required.",403)};
 const studentOnly=()=>{if(!student)fail("Student access required.",403)};
 const stamp=()=>new Date(now()).toISOString();
 const eventId=()=>id(data.eventId);
 if(action==="discover"){
  studentOnly();
  const keys=["open:all"];
  if(user.profile.schoolId&&user.profile.schoolVerificationStatus==="verified")keys.push("open:"+scopeKey(user.profile.schoolId));
  const pages=await Promise.all(keys.map(k=>query("studentVolunteerEvents","discoveryKey",k,50)));
  return {events:pages.flatMap(p=>p.documents).filter(e=>eligible(user.profile,e)&&open(e,now())).map(viewEvent).sort((a,b)=>a.startsAt.localeCompare(b.startsAt)),truncated:pages.some(p=>p.truncated)};
 }
 if(action==="mine"){
  studentOnly();
  const page=await query("studentVolunteerApplications","uid",user.uid,100);
  return {applications:page.documents.map(viewApp).sort((a,b)=>b.submittedAt.localeCompare(a.submittedAt)),truncated:page.truncated};
 }
 if(action==="events"){
  adminOnly();const page=await list("studentVolunteerEvents",50,typeof data.cursor==="string"?data.cursor:"");
  return {events:page.documents.map(e=>({...viewEvent(e),schoolId:e.schoolId||"",instructions:e.instructions,createdAt:e.createdAt})),nextCursor:page.nextCursor||""};
 }
 if(action==="applications"){
  adminOnly();const key=eventId();const page=await query("studentVolunteerApplications","eventId",key,250);
  return {applications:page.documents.map(adminApp),truncated:page.truncated};
 }
 if(action==="create"){
  adminOnly();
  const title=text(data.title,120,"title"),description=text(data.description,1200,"description"),location=text(data.location,160,"general location"),instructions=text(data.instructions,1500,"participation instructions");
  const startsAt=date(data.startsAt),endsAt=date(data.endsAt),deadline=date(data.deadline);
  if(Date.parse(deadline)<=now()||Date.parse(startsAt)<=Date.parse(deadline)||Date.parse(endsAt)<=Date.parse(startsAt)||Date.parse(endsAt)-Date.parse(startsAt)>7*86400000)fail("Choose a future application deadline, then start and end dates (event maximum seven days).");
  if(!DUTIES.includes(data.duty))fail("Select a permitted non-clinical duty.");
  if(data.supervised!==true)fail("Confirm safeguarding, supervision and no clinical or confidential duties.");
  const capacity=int(data.capacity,1,200,"capacity");
  let schoolId="",schoolName="";
  const code=text(data.schoolCode||"",40,"school code",false);
  if(code){const school=await resolveSchool(code);schoolId=id(school.id);schoolName=String(school.schoolName||school.name||"").slice(0,160);}
  const key=id(uuid());
  await transaction(async tx=>{
   if(await tx.get(eventPath(key)))fail("Event already exists.",409);
   tx.set(eventPath(key),{id:key,title,description,location,instructions,startsAt,endsAt,deadline,duty:data.duty,capacity,approvedCount:0,schoolId,schoolName,status:"draft",discoveryKey:"draft",supervised:true,createdBy:user.uid,createdAt:stamp()});
  });
  return {eventId:key,status:"draft"};
 }
 if(action==="publish"||action==="close"){
  adminOnly();const key=eventId();
  return transaction(async tx=>{
   const e=await tx.get(eventPath(key));if(!e)fail("Event not found.",404);
   if(action==="publish"){
    if(e.status==="open")return {status:"open"};
    if(e.status!=="draft"||Date.parse(e.deadline)<=now())fail("Only a future draft can be published.",409);
    tx.patch(eventPath(key),{status:"open",discoveryKey:"open:"+scopeKey(e.schoolId),publishedAt:stamp(),publishedBy:user.uid});return {status:"open"};
   }
   if(e.status==="closed")return {status:"closed"};
   if(e.status!=="open")fail("Only an open event can be closed.",409);
   tx.patch(eventPath(key),{status:"closed",discoveryKey:"closed",closedAt:stamp(),closedBy:user.uid});return {status:"closed"};
  });
 }
 if(action==="apply"||action==="withdraw"){
  studentOnly();const key=eventId();
  return transaction(async tx=>{
   const e=await tx.get(eventPath(key)),p=await tx.get("users/"+id(user.uid)),a=await tx.get(appPath(key,user.uid));
   if(!p||p.status!=="approved"||p.role!=="student")fail("Approved student account required.",403);
   if(!e)fail("Event not found.",404);
   if(action==="withdraw"){
    if(a?.status==="withdrawn")return {status:"withdrawn"};
    if(a?.status!=="pending")fail("Only pending applications may be withdrawn. Contact the organizer for confirmed places.",409);
    tx.patch(appPath(key,user.uid),{status:"withdrawn",withdrawnAt:stamp()});return {status:"withdrawn"};
   }
   if(a)return {status:a.status,alreadyApplied:true};
   if(!eligible(p,e)||!open(e,now()))fail("This event is not available to your account.",409);
   if(data.acknowledged!==true)fail("Confirm the supervised non-clinical volunteer requirements.");
   // Identity email is server-verified, never an address supplied in the form.
   const recipient=String(user.email||"").trim().toLowerCase();
   if(!recipient||recipient!==String(p.email||"").trim().toLowerCase())fail("Account email needs review before applying.",409);
   tx.set(appPath(key,user.uid),{id:key+"__"+user.uid,eventId:key,uid:user.uid,title:e.title,startsAt:e.startsAt,endsAt:e.endsAt,duty:e.duty,name:String(p.fullName||[p.firstName,p.lastName].filter(Boolean).join(" ")||"Student").slice(0,160),recipient,status:"pending",submittedAt:stamp(),acknowledged:true});
   return {status:"pending"};
  });
 }
 if(["approve","reject","complete","retry-email"].includes(action)){
  adminOnly();const key=eventId(),uid=id(data.uid),path=appPath(key,uid);
  if(action!=="retry-email"){
   const result=await transaction(async tx=>{
    const e=await tx.get(eventPath(key)),a=await tx.get(path),p=await tx.get("users/"+uid);
    if(!e||!a)fail("Event or application not found.",404);
    if(action==="approve"){
     if(a.status==="approved"||a.status==="completed")return {status:a.status};
     if(a.status!=="pending"||!["open","closed"].includes(e.status)||Date.parse(e.startsAt)<=now()||e.approvedCount>=e.capacity)fail("Application cannot be approved: check status, event time and capacity.",409);
     if(!p||p.status!=="approved"||p.role!=="student"||!eligible(p,e))fail("Student is no longer eligible.",409);
     if(data.safeguardingConfirmed!==true)fail("Confirm independent age/guardian-consent and supervision checks.");
     tx.patch(eventPath(key),{approvedCount:e.approvedCount+1});
     tx.patch(path,{status:"approved",safeguardingConfirmed:true,approvedBy:user.uid,approvedAt:stamp(),instructions:e.instructions});return {status:"approved"};
    }
    if(action==="reject"){
     if(a.status==="rejected")return {status:"rejected"};
     if(a.status!=="pending")fail("Only pending applications may be rejected.",409);
     tx.patch(path,{status:"rejected",reviewedBy:user.uid,reviewedAt:stamp()});return {status:"rejected"};
    }
    if(a.status==="completed")return {status:"completed",serviceMinutes:a.serviceMinutes};
    if(a.status!=="approved"||now()<Date.parse(e.endsAt))fail("Verify participation after the event ends.",409);
    const minutes=int(data.serviceMinutes,1,Math.floor((Date.parse(e.endsAt)-Date.parse(e.startsAt))/60000),"verified service minutes");
    if(data.participationConfirmed!==true)fail("Confirm actual attendance and hours.");
    tx.patch(path,{status:"completed",serviceMinutes:minutes,verifiedAt:stamp(),verifiedBy:user.uid});return {status:"completed",serviceMinutes:minutes};
   });
   if(action!=="approve"||result.status!=="approved")return result;
  }
  // Mail is a separate post-commit operation. Keep the same provider key for ambiguous retries.
  if(!mailEnabled)return {status:"approved",emailStatus:"disabled"};
  try{
   const claim=await transaction(async tx=>{
    const a=await tx.get(path),p=await tx.get("users/"+uid);
    if(!a||a.status!=="approved"||p?.status!=="approved"||p.role!=="student"||a.recipient!==String(p.email||"").trim().toLowerCase())return {status:"not_applicable"};
    const old=a.notice||{},t=now();
    if(old.status==="accepted")return {status:"accepted"};
    if(old.status==="sending"&&old.leaseUntil>t)return {status:"in_progress"};
    if(old.retryAfter>t)return {status:"retry_later"};
    if(old.key&&t-old.startedAt>=23*3600000)return {status:"review_required"};
    const key=old.key||uuid(),attempt=Number(old.attempt||0)+1;
    const notice={status:"sending",key,startedAt:old.startedAt||t,leaseUntil:t+30000,attempt};
    tx.patch(path,{notice});return {status:"claimed",notice,recipient:a.recipient,title:a.title};
   });
   if(claim.status!=="claimed")return {status:"approved",emailStatus:claim.status};
   let outcome;try{outcome=await send({recipient:claim.recipient,subject:"SpeakOut — Your volunteer application is approved",text:"Your application for "+claim.title+" has been approved. Sign in to your student volunteering page to review participation instructions and contact the organizer if needed.\n\nhttps://speakoutmentalhealth.org/student-volunteering.html\n\nThe SpeakOut Team",key:"student-volunteer/"+claim.notice.key});}catch{outcome={status:"unknown"}}
   const accepted=outcome.status==="accepted"&&!!outcome.id;
   const state=accepted?"accepted":outcome.status==="rejected"?"failed":"unknown";
   await transaction(async tx=>{
    const a=await tx.get(path);if(a?.notice?.key!==claim.notice.key||a.notice.attempt!==claim.notice.attempt)return;
    tx.patch(path,{notice:accepted?{status:"accepted",providerMessageId:String(outcome.id),acceptedAt:stamp()}:{...claim.notice,status:state,leaseUntil:0,retryAfter:now()+300000}});
   });
   return {status:"approved",emailStatus:state};
  }catch{return {status:"approved",emailStatus:"unavailable"};}
 }
 fail("Unknown volunteering action.",404);
}
