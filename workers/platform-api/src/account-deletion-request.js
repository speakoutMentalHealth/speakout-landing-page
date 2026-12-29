// Stage-only account-deletion request intake. This never deletes an account or
// changes access, credentials, school affiliation or academic records.
const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status});};
const validUid=value=>{if(typeof value!=="string"||!/^[A-Za-z0-9_-]{1,180}$/.test(value))fail("Invalid account identifier.");return value;};
const root=uid=>"accountDeletionRequests/"+validUid(uid);
const own=r=>r?{requestId:r.requestId,state:r.state,revision:r.revision,requestedAt:r.requestedAt,updatedAt:r.updatedAt}:null;
const recent=(identity,now)=>Number.isFinite(identity.authTime)&&identity.authTime*1000<=now+60000&&now-identity.authTime*1000<=300000;
const grantRoot=uid=>"accountDeletionReviewGrants/"+validUid(uid);
const approvedProfile=profile=>!!profile&&profile.approved===true&&profile.status==="approved"&&!profile.supportMode;
const time=value=>typeof value==="string"?Date.parse(value):NaN;
// A centrally provisioned grant is bound to both the verified individual and their
// UID. A general administrator role alone is not deletion-review authority.
async function canReview(get,identity,now){
 const uid=validUid(identity.uid);
 if(identity.emailVerified!==true||typeof identity.email!=="string"||!identity.email)return false;
 const profile=await get("users/"+uid);
 if(!approvedProfile(profile))return false;
 const grant=await get(grantRoot(uid));
 const issued=time(grant?.approvedAt),expiry=time(grant?.expiresAt);
 return grant?.reviewerUid===uid && grant.email===identity.email.toLowerCase() &&
  grant.scope==="deletion.request.review" && grant.active===true &&
  typeof grant.approvedByUid==="string" && /^[A-Za-z0-9_-]{1,180}$/.test(grant.approvedByUid) &&
  grant.approvedByUid!==uid && Number.isFinite(issued) && issued<=now &&
  Number.isFinite(expiry) && expiry>now && expiry>issued;
}
const denied=()=>fail("Independent account-deletion reviewer authorization required.",403);
export async function accountDeletionRequestRoute({enabled,identity,data,transaction,get,list,now=Date.now(),id=()=>crypto.randomUUID()}){
 if(!enabled)fail("Account deletion request pilot is not available.",503);
 if(!identity?.uid)fail("Authentication required.",401);
 const uid=validUid(identity.uid),action=data?.action;
 if(data?.__supportSchoolId||data?.__supportSchoolCode)fail("Exit delegated school support first.",403);
 const path=root(uid),stamp=new Date(now).toISOString();
 const fresh=()=>{if(!recent(identity,now))fail("Sign out and sign in again to verify this account.",403);};
 if(action==="status"){
  return {request:own(await get(path)),canReview:await canReview(get,identity,now)};
 }
 if(action==="list"){
  fresh();
  if(!await canReview(get,identity,now))denied();
  const cursor=String(data.cursor||"");
  if(cursor.length>2048)fail("Invalid queue cursor.");
  const page=await list(cursor);
  if(!await canReview(get,identity,now))denied();
  return {requests:page.documents.filter(r=>r.id!==uid&&["requested","under_review"].includes(r.state)).map(r=>({accountId:r.id,...own(r)})),nextCursor:page.nextCursor||""};
 }
 if(!["submit","withdraw","acknowledge"].includes(action))fail("Unknown request action.",404);
 fresh();
 return transaction(async tx=>{
  let target=uid;
  if(action==="acknowledge"){
   if(!await canReview(p=>tx.get(p),identity,now))denied();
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
