import {isApprovedProfile} from "../../../js/profile-approval.js";
const id=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const check=(ok,status,message)=>{if(!ok)throw Object.assign(new Error(message),{status});};
const only=(data,keys)=>data&&typeof data==="object"&&!Array.isArray(data)&&Object.keys(data).every(k=>keys.includes(k))&&keys.every(k=>Object.hasOwn(data,k));
const current=(grant,uid,now)=>grant?.uid===uid&&grant.active===true&&grant.syntheticOnly===true&&Number.isSafeInteger(grant.expiresAt)&&grant.expiresAt>now;
import {PLAYGROUND_COMMUNITIES,playgroundRoomAccess} from "./playground-eligibility.js";
const roles=["student","teacher","parent","school_admin"];
export async function playgroundPilotRoute({path,data,user,env,transaction,digest,now=Date.now()}){
 check(env?.FIREBASE_PROJECT_ID==="speakout-portal-staging"&&env.PLAYGROUND_SYNTHETIC_PILOT==="true",503,"Pilot unavailable.");
 const catalog=path==="/v1/playground-pilot/catalog",detail=path==="/v1/playground-pilot/room";
 check((catalog&&only(data,[]))||(detail&&only(data,["instanceId"])&&id(data.instanceId)),400,"Invalid request.");
 check(id(user?.uid)&&isApprovedProfile(user.profile)&&roles.includes(user.profile.role)&&!user.profile.supportMode,403,"Approved role required.");
 return transaction(async tx=>{
  const [profile,grant]=await Promise.all([tx.get("users/"+user.uid),tx.get("playgroundEligibility/"+user.uid+"/pilot/catalog")]);
  check(isApprovedProfile(profile)&&profile.role===user.profile.role&&id(profile.schoolId)&&profile.schoolVerificationStatus==="verified"&&current(grant,user.uid,now)&&grant.schoolId===profile.schoolId&&Array.isArray(grant.instanceIds)&&grant.instanceIds.length<=6&&grant.instanceIds.every(id),403,"Assigned synthetic catalogue required.");
  if(detail)check(grant.instanceIds.includes(data.instanceId),404,"Room unavailable.");
  const rooms=[];
  for(const instanceId of detail?[data.instanceId]:[...new Set(grant.instanceIds)]){
    const instance=await tx.get("playgroundEligibility/_rooms/instances/"+instanceId);
    if(instance?.syntheticOnly!==true||instance.schoolId!==profile.schoolId)continue;
    const family=PLAYGROUND_COMMUNITIES.find(r=>r.id===instance.familyId);
    if(!family)continue;
    const access=await playgroundRoomAccess({uid:user.uid,instanceId,get:tx.get,digest,now});
    if(access.visible&&access.canRead)rooms.push({instanceId,label:family.label,access:access.access,...(detail?{topics:[...family.topics]}:{})});
  }
  if(detail)check(rooms.length===1,404,"Room unavailable.");
  return {syntheticOnly:true,rooms};
 });
}
