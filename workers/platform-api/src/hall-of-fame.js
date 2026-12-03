import {isApprovedProfile} from "../../../js/profile-approval.js";

const fail=(status,message)=>{throw Object.assign(new Error(message),{status});};
const requireThat=(ok,message,status=400)=>{if(!ok)fail(status,message);};
const text=(v,max)=>{requireThat(typeof v==="string"&&v.trim().length>0&&v.length<=max,"Invalid text.");return v.trim();};
const identifier=v=>{requireThat(typeof v==="string"&&/^[A-Za-z0-9_-]{1,100}$/.test(v),"Invalid identifier.");return v;};
const categories=new Set(["distinguished-fellow","resilience-icon"]);
const transitions={nominated:"verified",verified:"approved",approved:"invited",invited:"accepted",accepted:"inducted",inducted:"published"};
const authorized=p=>isApprovedProfile(p)&&p.role==="super_admin";

// API feature flag remains off until governance and acceptance gates pass.
export async function hallOfFameRoute({action,data,user,transaction,list,get,now=Date.now}){
  requireThat(authorized(user?.profile),"Forbidden.",403);
  requireThat(data&&typeof data==="object"&&!Array.isArray(data),"Invalid request.");
  const uid=identifier(user.uid);
  if(action==="list" || action==="get"){
    requireThat(authorized(await get("users/"+uid)),"Forbidden.",403);
    if(action==="get"){
      const id=identifier(data.id);
      const record=await get("hallOfFameNominations/"+id);
      requireThat(record,"Nomination not found.",404);
      return {record:{...record,id}};
    }
    const cursor=data.cursor??"";
    requireThat(typeof cursor==="string"&&cursor.length<=4096,"Invalid cursor.");
    const page=await list("hallOfFameNominations",25,cursor);
    return {records:page.documents.map(({id,name,category,status,revision})=>({id,name,category,status,revision})),nextCursor:page.nextCursor||""};
  }
  const id=action==="nominate"?crypto.randomUUID():identifier(data.id);
  const root="hallOfFameNominations/"+id;
  return transaction(async tx=>{
    requireThat(authorized(await tx.get("users/"+uid)),"Forbidden.",403);
    const existing=await tx.get(root);
    const audit=(event)=>tx.set(root+"/audit/"+crypto.randomUUID(),{event,actor:uid,at:now()});
    if(action==="nominate"){
      requireThat(!existing,"Already exists.",409);
      requireThat(categories.has(data.category),"Unsupported nomination category.");
      // National champions and patrons require separate verified workflows.
      tx.set(root,{category:data.category,name:text(data.name,160),achievement:text(data.achievement,2000),evidenceRef:text(data.evidenceRef,500),status:"nominated",nominatedBy:uid,createdAt:now(),revision:1});
      audit("nominated");
      return {id,status:"nominated",revision:1};
    }
    requireThat(existing,"Nomination not found.",404);
    requireThat(Number.isSafeInteger(data.revision)&&data.revision===existing.revision,"Record changed. Reload.",409);
    const revision=existing.revision+1;
    if(action==="withdraw"){
      requireThat(existing.status!=="withdrawn","Already withdrawn.",409);
      tx.set(root,{...existing,status:"withdrawn",revision,withdrawalRef:text(data.reference,500),updatedAt:now()});
      tx.set("hallOfFamePublic/"+id,{status:"withdrawn"});
      audit("withdrawn");
      return {id,status:"withdrawn",revision};
    }
    requireThat(action==="advance"&&Object.hasOwn(transitions,existing.status)&&transitions[existing.status]===data.status,"Invalid transition.",409);
    const next={...existing,status:data.status,revision,updatedAt:now()};
    const reference=text(data.reference,500);
    if(data.status==="verified"){
      requireThat(uid!==existing.nominatedBy,"Independent verification required.",403);
      next.verifiedBy=uid;next.verificationRef=reference;
    }
    if(data.status==="approved"){
      requireThat(uid!==existing.nominatedBy&&uid!==existing.verifiedBy,"Independent approval required.",403);
      next.approvedBy=uid;next.approvalRef=reference;
    }
    if(data.status==="accepted"){
      requireThat(data.publicationConsent===true&&data.adultConfirmed===true,"Document adult status and publication consent.");
      next.consentRef=reference;next.publicationConsent=true;next.adultConfirmed=true;
    }
    if(data.status==="published"){
      requireThat(next.publicationConsent===true&&next.adultConfirmed===true&&next.consentRef,"Consent required.",409);
      tx.set("hallOfFamePublic/"+id,{status:"published",category:next.category,name:next.name,summary:text(data.publicSummary,1000),publishedAt:now()});
    }
    next[data.status+"Ref"]=reference;
    tx.set(root,next);audit(data.status);
    return {id,status:data.status,revision};
  });
}
