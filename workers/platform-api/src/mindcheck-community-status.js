import {eligibleGrant} from './mindcheck-pilot.js';

const uidOk=uid=>typeof uid==='string'&&/^[A-Za-z0-9_-]{5,128}$/.test(uid);
const approved=(profile,uid)=>profile?.status==='approved'&&(profile.uid===undefined||profile.uid===uid);
const response=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'private, no-store'}});

/** Read-only pilot status. Never creates an age grant, AI consent, token, assessment or record. */
export async function communityMindCheckStatus({enabled,user,data,get,now=Math.floor(Date.now()/1000)}){
  if(enabled!==true)return response({error:'MindCheck status preview is not available.'},404);
  if(!data||typeof data!=='object'||Array.isArray(data)||Object.keys(data).length)return response({error:'Invalid status request.'},400);
  if(!uidOk(user?.uid))return response({error:'Sign in first.'},401);
  const uid=user.uid;
  if(!approved(user.profile,uid))return response({error:'Approved account required.'},403);
  try{
    const [grant,consent]=await Promise.all([get('mindcheckAdultAccess/'+uid),get('mindcheckAIConsents/'+uid)]);
    const current=await get('users/'+uid);
    if(!approved(current,uid))return response({error:'Approved account required.'},403);
    const eligible=eligibleGrant(grant,uid,now)===true;
    // Stale approvals or consent are not an authorization token.
    const consentApproved=eligible&&consent?.subject===uid&&consent.version==='platform-help-v1';
    return response({schemaVersion:1,eligible,consentApproved:consentApproved===true});
  }catch(error){
    const limited=error?.status===429||error?.firestoreStatus==='RESOURCE_EXHAUSTED';
    return response({error:limited?'MindCheck status is temporarily busy.':'MindCheck status could not be verified.'},limited?429:503);
  }
}
