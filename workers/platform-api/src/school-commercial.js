import { isApprovedProfile } from "../../../js/profile-approval.js";

const DAY=86400000;
const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status});};
const id=(x)=>{if(typeof x!=="string"||! /^[A-Za-z0-9_-]{1,180}$/.test(x))fail("Invalid school identifier.");return x;};
const bounded=(x,min,max,label)=>{if(typeof x!=="string"||x.trim().length<min||x.trim().length>max)fail("Invalid "+label+".");return x.trim();};
const money=(x,allowZero=false)=>{if(!Number.isSafeInteger(x)||x<(allowZero?0:100)||x>100000000000)fail("Enter an approved NGN amount in kobo.");return x;};
const role=p=>String(p?.role||"").trim().toLowerCase();
const central=p=>["admin","super_admin"].includes(role(p));
const requireRole=(condition)=>{if(!condition)fail("This action is not authorized.",403);};
const same=(a,b)=>a===b;
const expires=(now,days)=>new Date(now+days*DAY).toISOString();
const schoolActive=s=>["approved","active"].includes(String(s?.status||"").toLowerCase());
const publicQuote=(q,p)=>{if(!q)return null;const result={...q,paymentReference:q.paymentReference||null};if(!central(p)){for(const field of ["quotedBy","acceptedBy","evidenceBy","reviewedBy","activatedBy","reconciliationRef"])delete result[field];}return result;};
const project=(record,profile,schoolId,school,now)=>({
  schoolId,schoolName:String(school.schoolName||school.name||schoolId),
  role:role(profile),revision:record.revision||0,
  pending:publicQuote(record.pending,profile),
  agreement:record.agreement?{...publicQuote(record.agreement,profile),coverageStatus:record.agreement.model==="enterprise"?"licensed":Date.parse(record.agreement.coverageEndsAt)>now?"active":"expired"}:null,
  mode:"controlled-manual"
});

/** Server-side state machine. Contracts, independently reconciled evidence and
 * activation are separate decisions; no auto-charge, external bank request,
 * school-role mutation or CBT flag mutation is performed by this service. */
export async function schoolCommercialRoute({enabled,user,data,transaction,digest,now=Date.now()}){
  if(!enabled)fail("Commercial agreements are not open in this environment.",503);
  if(!user?.uid)fail("Sign in required.",401);
  if(data?.__supportSchoolId||data?.__supportSchoolCode)fail("Exit delegated school support before using commercial agreements.",403);
  const action=String(data?.action||"status");
  return transaction(async tx=>{
    const profile=await tx.get("users/"+id(user.uid));
    requireRole(isApprovedProfile(profile)&&(central(profile)||role(profile)==="school_admin"));
    if(action==="identity")return {role:role(profile),schoolId:central(profile)?null:id(profile.schoolId),mode:"controlled-manual"};
    const schoolId=id(central(profile)?data.schoolId:profile.schoolId);
    if(!central(profile)&&data.schoolId&&data.schoolId!==schoolId)fail("School access denied.",403);
    const school=await tx.get("schools/"+schoolId);
    if(!schoolActive(school))fail("An approved, active school is required.",403);
    const path="schoolCommercial/v1/schools/"+schoolId;
    const record=await tx.get(path)||{revision:0,pending:null,agreement:null};
    if(action==="status")return project(record,profile,schoolId,school,now);
    if(!Number.isSafeInteger(data.revision)||data.revision!==record.revision)fail("The agreement has changed. Reload before continuing.",409);
    const current=record.pending;
    const next={revision:record.revision+1,pending:current,agreement:record.agreement};
    const timestamp=new Date(now).toISOString();
    const assertState=(...states)=>{if(!current||!states.includes(current.state))fail("This agreement is not at the required stage.",409);};
    switch(action){
      case "quote":{
        requireRole(role(profile)==="super_admin");
        if(current&&!["offered","declined","withdrawn","active"].includes(current.state))fail("Resolve the pending agreement first.",409);
        const model=data.model;
        if(!["cloud","enterprise"].includes(model))fail("Select annual cloud or outright enterprise.");
        if(record.agreement&&(record.agreement.model!=="cloud"||model!=="cloud"))fail("Existing licence changes require a separate contract review.",409);
        if(record.agreement&&Date.parse(record.agreement.coverageEndsAt)>now+60*DAY)fail("Renewal opens 60 days before coverage ends.",409);
        if(!Number.isSafeInteger(data.validDays)||data.validDays<1||data.validDays>60)fail("Quote validity must be 1–60 days.");
        const supportAmountKobo=model==="enterprise"?money(data.supportAmountKobo??0,true):0;
        next.pending={quoteId:"Q-"+next.revision,model,currency:"NGN",amountKobo:money(data.amountKobo),supportAmountKobo,scope:bounded(data.scope,15,2000,"service scope"),
          termsRef:bounded(data.termsRef,5,160,"signed terms reference"),state:"offered",quotedBy:user.uid,quotedAt:timestamp,validUntil:expires(now,data.validDays)};
        break;
      }
      case "accept":
        requireRole(role(profile)==="school_admin");
        assertState("offered");
        if(Date.parse(current.validUntil)<=now)fail("This quote has expired. Request another quote.",409);
        if(data.confirmed!==true||data.termsRef!==current.termsRef)fail("Confirm the precise agreement terms before accepting.");
        next.pending={...current,state:"accepted",acceptedBy:user.uid,acceptedAt:timestamp};
        break;
      case "decline":
        requireRole(role(profile)==="school_admin");assertState("offered");
        next.pending={...current,state:"declined",declinedAt:timestamp};break;
      case "withdraw":
        requireRole(role(profile)==="super_admin");assertState("offered","accepted","evidence_rejected");
        next.pending={...current,state:"withdrawn",withdrawnAt:timestamp,withdrawnReason:bounded(data.reason,5,240,"withdrawal reason")};break;
      case "evidence":{
        requireRole(role(profile)==="school_admin");assertState("accepted","evidence_rejected");
        const reference=bounded(data.paymentReference,6,120,"payment reference").toUpperCase();
        if(!/^[A-Z0-9][A-Z0-9 ._/-]+$/.test(reference))fail("Use a transaction reference, not bank or personal details.");
        const fingerprint=await digest(reference.replace(/[^A-Z0-9]/g,""));
        const evidencePath="schoolCommercial/v1/evidence/"+fingerprint;
        const prior=await tx.get(evidencePath);
        if(prior&&(prior.schoolId!==schoolId||prior.quoteId!==current.quoteId))fail("The payment reference has already been submitted.",409);
        tx.set(evidencePath,{schoolId,quoteId:current.quoteId,submittedAt:timestamp});
        next.pending={...current,state:"evidence_submitted",paymentReference:reference,evidenceBy:user.uid,evidenceAt:timestamp};
        delete next.pending.rejectionReason;break;
      }
      case "reconcile":{
        requireRole(central(profile));assertState("evidence_submitted");
        requireRole(!same(user.uid,current.quotedBy)&&!same(user.uid,current.evidenceBy)&&!same(user.uid,current.acceptedBy));
        if(data.decision==="reject"){next.pending={...current,state:"evidence_rejected",rejectionReason:bounded(data.reason,5,240,"reconciliation reason"),reviewedBy:user.uid,reviewedAt:timestamp};break;}
        if(data.decision!=="verify"||data.confirmed!==true||data.amountKobo!==current.amountKobo||data.paymentReference!==current.paymentReference)fail("Verify the exact amount and reference against an independent settlement record.");
        next.pending={...current,state:"reconciled",reviewedBy:user.uid,reviewedAt:timestamp,reconciliationRef:bounded(data.reconciliationRef,6,120,"independent reconciliation reference")};break;
      }
      case "activate":{
        requireRole(role(profile)==="super_admin");assertState("reconciled");
        requireRole(user.uid!==current.reviewedBy&&user.uid!==current.acceptedBy);
        if(data.confirmed!==true)fail("Confirm authorized service or licence delivery.");
        const deliveryRef=bounded(data.deliveryRef,6,160,"delivery or activation reference");
        const previous=record.agreement;
        const start=Math.max(now,previous?.model==="cloud"?Date.parse(previous.coverageEndsAt):0);
        const startDate=new Date(start);
        const annualEnd=new Date(startDate);annualEnd.setUTCFullYear(startDate.getUTCFullYear()+1);
        if(annualEnd.getUTCMonth()!==startDate.getUTCMonth())annualEnd.setUTCDate(0);
        const continuity=previous?.model==="cloud"&&Date.parse(previous.coverageEndsAt)>=now;
        next.agreement={quoteId:current.quoteId,model:current.model,amountKobo:current.amountKobo,currency:"NGN",scope:current.scope,termsRef:current.termsRef,
          activatedAt:timestamp,activatedBy:user.uid,deliveryRef,
          coverageStartsAt:current.model==="cloud"?(continuity?previous.coverageStartsAt:timestamp):null,
          periodStartsAt:current.model==="cloud"?startDate.toISOString():null,
          coverageEndsAt:current.model==="cloud"?annualEnd.toISOString():null,
          supportAmountKobo:current.supportAmountKobo,supportStatus:current.model==="enterprise"&&current.supportAmountKobo>0?"optional-not-purchased":"not-included"};
        next.pending={...current,state:"active",activatedBy:user.uid,activatedAt:timestamp,deliveryRef};break;
      }
      default:fail("Unknown agreement operation.",404);
    }
    tx.set(path,next);
    tx.set(path+"/audits/"+String(next.revision),{action,actorUid:user.uid,actorRole:role(profile),timestamp,revision:next.revision,pending:next.pending,agreement:next.agreement});
    return project(next,profile,schoolId,school,now);
  });
}
