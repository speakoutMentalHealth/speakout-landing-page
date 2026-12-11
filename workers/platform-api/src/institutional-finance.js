import {isApprovedProfile} from "../../../js/profile-approval.js";

// Internal reconciliation cashbook. Never initiates or authorizes a payment,
// creates a bank account, issues a tax receipt, or modifies storefront ledgers.
const root="institutionalFinance/v1/";
const path=(group,key)=>root+group+"/"+key;
const id=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const minor=v=>Number.isSafeInteger(v)&&v>0&&v<=100000000000000;
const nonnegative=v=>Number.isSafeInteger(v)&&v>=0;
const fail=(status,message)=>{throw Object.assign(new Error(message),{status});};
const check=(ok,status,message)=>{if(!ok)fail(status,message);};
const checked=(...values)=>check(values.every(id),400,"Invalid finance identifier.");
const purposeSet=new Set(["operations","reserve","reinvestment","social-impact","education","community-learning","textbooks","equipment"]);
const central=p=>isApprovedProfile(p)&&p.role==="super_admin"&&!p.supportMode;
const officer=p=>isApprovedProfile(p)&&["admin","super_admin"].includes(p.role)&&!p.supportMode;
const clock=now=>{check(Number.isSafeInteger(now)&&now>=0&&now<=8640000000000000,400,"Invalid server time.");return new Date(now).toISOString();};

async function authorize(tx,uid,permission,now){
 const [profile,grant]=await Promise.all([tx.get("users/"+uid),tx.get(path("access",uid))]);
 check(officer(profile)&&grant?.uid===uid&&grant.active===true&&
  Array.isArray(grant.permissions)&&grant.permissions.includes(permission)&&
  Number.isSafeInteger(grant.expiresAt)&&grant.expiresAt>now,403,"Current finance assignment required.");
 return profile;
}
function fundValid(fund,fundId){
 return fund?.fundId===fundId&&fund.currency==="NGN"&&fund.status==="active"&&
  ["unrestricted","restricted"].includes(fund.restriction)&&Array.isArray(fund.purposes)&&fund.purposes.length>0&&
  fund.purposes.every(p=>purposeSet.has(p))&&new Set(fund.purposes).size===fund.purposes.length&&
  (fund.restriction==="unrestricted"||id(fund.restrictionRef))&&
  nonnegative(fund.receivedMinor)&&nonnegative(fund.spentMinor)&&nonnegative(fund.balanceMinor)&&
  fund.receivedMinor-fund.spentMinor===fund.balanceMinor;
}

// Fund classifications are NOT separate physical bank balances. No opening
// balances are fabricated; verified historic movements must be reconciled.
export async function createInstitutionalFund({actorId,fundId,restriction,purposes,restrictionRef=null,transaction,now=Date.now()}){
 checked(actorId,fundId);
 check(["restricted","unrestricted"].includes(restriction)&&Array.isArray(purposes)&&purposes.length>0&&
  purposes.length<=purposeSet.size&&purposes.every(p=>purposeSet.has(p))&&new Set(purposes).size===purposes.length&&
  (restriction==="restricted"?id(restrictionRef):restrictionRef===null),400,"Valid fund purpose and restriction required.");
 const at=clock(now);
 return transaction(async tx=>{
  const actor=await authorize(tx,actorId,"manage-funds",now);
  check(central(actor),403,"Central approval required.");
  const [existing,terms]=await Promise.all([tx.get(path("funds",fundId)),
   restriction==="restricted"?tx.get(path("restrictionReviews",restrictionRef)):null]);
  check(!existing,409,"Fund already exists.");
  if(restriction==="restricted")check(terms?.status==="approved"&&terms.fundId===fundId&&terms.currency==="NGN"&&
    Array.isArray(terms.purposes)&&terms.purposes.length===purposes.length&&purposes.every(p=>terms.purposes.includes(p)),
    409,"Reviewed donor restrictions required.");
  const fund={fundId,currency:"NGN",restriction,purposes:[...purposes],restrictionRef,status:"active",
   receivedMinor:0,spentMinor:0,balanceMinor:0,createdBy:actorId,createdAt:at};
  tx.set(path("funds",fundId),fund);
  return {fundId,status:"active"};
 });
}

// Separate reconciliation evidence must be recorded by a different authorized
// officer after independently matching a real bank/provider transaction.
// A commitment, user screenshot, or unverified reference is never cash.
export async function reconcileInstitutionalMovement({actorId,evidenceId,transaction,digest,now=Date.now()}){
 checked(actorId,evidenceId);const at=clock(now);
 return transaction(async tx=>{
  await authorize(tx,actorId,"post-reconciled",now);
  const evidence=await tx.get(path("evidence",evidenceId));
  check(evidence?.evidenceId===evidenceId&&evidence.status==="verified"&&evidence.currency==="NGN"&&
   evidence.environment==="live"&&evidence.settlementStatus==="settled"&&
   ["receipt","expense"].includes(evidence.direction)&&minor(evidence.amountMinor)&&
   id(evidence.fundId)&&id(evidence.sourceAccountRef)&&id(evidence.externalReference)&&
   id(evidence.verifiedBy)&&evidence.verifiedBy!==actorId&&purposeSet.has(evidence.purpose)&&
   (evidence.commitmentId===null||id(evidence.commitmentId)),409,"Independent verified settlement required.");
  check(evidence.direction==="receipt"||evidence.commitmentId===null,409,"Expense cannot fulfil a sponsorship commitment.");
  const verifier=await tx.get("users/"+evidence.verifiedBy);
  check(officer(verifier),409,"Independent finance reviewer required.");
  // Namespace by account/provider so references are not duplicated across funds.
  const key=await digest(evidence.sourceAccountRef+":"+evidence.externalReference);
  const [existing,fund,commitment]=await Promise.all([tx.get(path("movements",key)),tx.get(path("funds",evidence.fundId)),
    evidence.commitmentId?tx.get(path("commitments",evidence.commitmentId)):null]);
  if(existing){
   check(existing.evidenceId===evidenceId&&existing.fundId===evidence.fundId&&existing.currency===evidence.currency&&
    existing.direction===evidence.direction&&existing.amountMinor===evidence.amountMinor&&
    existing.purpose===evidence.purpose&&existing.commitmentId===evidence.commitmentId,409,"Settlement reference already used.");
   return {movementId:key,duplicate:true};
  }
  check(fundValid(fund,evidence.fundId)&&fund.purposes.includes(evidence.purpose),409,"Fund or purpose not permitted.");
  if(evidence.commitmentId)check(commitment?.commitmentId===evidence.commitmentId&&commitment.status==="confirmed"&&
    commitment.kind==="cash"&&commitment.fundId===fund.fundId&&commitment.currency==="NGN"&&
    commitment.purpose===evidence.purpose&&minor(commitment.pledgedMinor)&&nonnegative(commitment.receivedMinor)&&
    commitment.receivedMinor+evidence.amountMinor<=commitment.pledgedMinor,409,"Confirmed commitment does not match receipt.");
  const receipt=evidence.direction==="receipt",amount=evidence.amountMinor;
  const receivedMinor=fund.receivedMinor+(receipt?amount:0),spentMinor=fund.spentMinor+(receipt?0:amount);
  const balanceMinor=receivedMinor-spentMinor;
  check([receivedMinor,spentMinor,balanceMinor].every(nonnegative),409,"Insufficient tracked funds or invalid balance.");
  const movement={movementId:key,evidenceId,fundId:fund.fundId,currency:"NGN",direction:evidence.direction,
   purpose:evidence.purpose,amountMinor:amount,commitmentId:evidence.commitmentId,postedBy:actorId,
   verifiedBy:evidence.verifiedBy,postedAt:at};
  tx.set(path("movements",key),movement);
  tx.patch(path("funds",fund.fundId),{receivedMinor,spentMinor,balanceMinor,updatedAt:at});
  if(commitment){
   const received=commitment.receivedMinor+amount;
   tx.patch(path("commitments",commitment.commitmentId),{receivedMinor:received,status:received===commitment.pledgedMinor?"fulfilled":"confirmed",updatedAt:at});
  }
  return {movementId:key,duplicate:false};
 });
}

// Internal record of an independently confirmed commitment, not an offer,
// signature, public partner endorsement, or external agreement.
export async function registerSponsorshipCommitment({actorId,commitmentId,partnerRef,fundId,purpose,pledgedMinor,agreementReviewId,transaction,now=Date.now()}){
 checked(actorId,commitmentId,partnerRef,fundId,agreementReviewId);
 check(purposeSet.has(purpose)&&minor(pledgedMinor),400,"Valid cash commitment required.");
 const at=clock(now);
 return transaction(async tx=>{
  await authorize(tx,actorId,"manage-commitments",now);
  const [existing,fund,review]=await Promise.all([tx.get(path("commitments",commitmentId)),
    tx.get(path("funds",fundId)),tx.get(path("agreementReviews",agreementReviewId))]);
  check(!existing&&fundValid(fund,fundId)&&fund.purposes.includes(purpose),409,"Commitment or fund unavailable.");
  check(review?.status==="approved"&&review.commitmentId===commitmentId&&review.partnerRef===partnerRef&&
    review.fundId===fundId&&review.purpose===purpose&&review.currency==="NGN"&&review.pledgedMinor===pledgedMinor&&
    id(review.reviewedBy)&&review.reviewedBy!==actorId,409,"Independent confirmed agreement required.");
  const reviewer=await tx.get("users/"+review.reviewedBy);
  check(officer(reviewer),409,"Agreement reviewer unavailable.");
  tx.set(path("commitments",commitmentId),{commitmentId,partnerRef,fundId,purpose,kind:"cash",currency:"NGN",
   pledgedMinor,receivedMinor:0,status:"confirmed",agreementReviewId,createdBy:actorId,createdAt:at});
  return {commitmentId,status:"confirmed"};
 });
}

// Read one fund only. No collection-wide scans, donor details or transaction
// references. Never treat an unavailable record as a zero balance.
export async function readInstitutionalFund({actorId,fundId,transaction,now=Date.now()}){
 checked(actorId,fundId);clock(now);
 return transaction(async tx=>{
  await authorize(tx,actorId,"read-funds",now);
  const fund=await tx.get(path("funds",fundId));
  if(!fund)return {fund:null};
  check(fundValid(fund,fundId),409,"Fund reconciliation required.");
  return {fund:{fundId,currency:fund.currency,restriction:fund.restriction,purposes:[...fund.purposes],
   receivedMinor:fund.receivedMinor,spentMinor:fund.spentMinor,balanceMinor:fund.balanceMinor}};
 });
}
