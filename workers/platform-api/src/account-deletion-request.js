// Stage-only account-deletion request intake. This never deletes an account or
// changes access, credentials, school affiliation or academic records.
const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status});};
const validUid=value=>{if(typeof value!=="string"||!/^[A-Za-z0-9_-]{1,180}$/.test(value))fail("Invalid account identifier.");return value;};
const root=uid=>"accountDeletionRequests/"+validUid(uid);
const own=r=>r?{requestId:r.requestId,state:r.state,revision:r.revision,requestedAt:r.requestedAt,updatedAt:r.updatedAt}:null;
const recent=(identity,now)=>Number.isFinite(identity.authTime)&&identity.authTime*1000<=now+60000&&now-identity.authTime*1000<=300000;
const admin=profile=>!!profile&&profile.approved===true&&profile.status==="approved"&&profile.role==="super_admin"&&!profile.supportMode;
export async function accountDeletionRequestRoute({enabled,identity,data,transaction,get,list,now=Date.now(),id=()=>crypto.randomUUID()}){
 if(!enabled)fail("Account deletion request pilot is not available.",503);
 if(!identity?.uid)fail("Authentication required.",401);
 const uid=validUid(identity.uid),action=data?.action;
 if(data?.__supportSchoolId||data?.__supportSchoolCode)fail("Exit delegated school support first.",403);
 const path=root(uid),stamp=new Date(now).toISOString();
 const fresh=()=>{if(!recent(identity,now))fail("Sign out and sign in again to verify this account.",403);};
 if(action==="status"){
  const profile=await get("users/"+uid);
  return {request:own(await get(path)),canReview:admin(profile)};
 }
 if(action==="list"){
  fresh();
  if(!admin(await get("users/"+uid)))fail("Independent centrally approved reviewer required.",403);
  const cursor=String(data.cursor||"");
  if(cursor.length>2048)fail("Invalid queue cursor.");
  const page=await list(cursor);
  return {requests:page.documents.map(r=>({accountId:r.id,...own(r)})),nextCursor:page.nextCursor||""};
 }
 if(!["submit","withdraw","acknowledge"].includes(action))fail("Unknown request action.",404);
 fresh();
 return transaction(async tx=>{
  let target=uid;
  if(action==="acknowledge"){
   if(!admin(await tx.get("users/"+uid)))fail("Independent centrally approved reviewer required.",403);
   target=validUid(data.accountId);
   if(target===uid)fail("Review of your own request is not permitted.",403);
  }
  const targetPath=root(target);
  const existing=await tx.get(targetPath);
  if(action==="submit"){
   if(data.confirmed!==true)fail("Confirm you want to request account deletion.");
   if(existing&&["requested","under_review"].includes(existing.state))return {request:own(existing)};
   const next={requestId:id(),state:"requested",revision:(existing?.revision||0)+1,requestedAt:stamp,updatedAt:stamp};
   tx.set(targetPath,next);
   tx.set(targetPath+"/audits/"+next.revision,{requestId:next.requestId,action,actorUid:uid,at:stamp});
   return {request:own(next)};
  }
  if(!existing||data.requestId!==existing.requestId||data.revision!==existing.revision)fail("This request has changed. Reload first.",409);
  if(action==="withdraw"&& !["requested","under_review"].includes(existing.state))fail("No open request to withdraw.",409);
  if(action==="acknowledge"&&existing.state!=="requested")fail("Request is not awaiting review.",409);
  const next={...existing,state:action==="withdraw"?"withdrawn":"under_review",revision:existing.revision+1,updatedAt:stamp};
  tx.set(targetPath,next);
  tx.set(targetPath+"/audits/"+next.revision,{requestId:next.requestId,action,actorUid:uid,at:stamp});
  return {request:own(next)};
 });
}
