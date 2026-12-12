import {isApprovedProfile} from "../../../js/profile-approval.js";
import {readInstitutionalFund} from "./institutional-finance.js";
const id=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const check=(ok,status,message)=>{if(!ok)throw Object.assign(new Error(message),{status});};
export async function institutionalFundPilotRoute({path,data,user,env,transaction,now=Date.now()}){
 check(env?.FIREBASE_PROJECT_ID==="speakout-portal-staging"&&env.INSTITUTIONAL_FINANCE_SYNTHETIC_PILOT==="true",503,"Pilot unavailable.");
 check(path==="/v1/institutional-fund-pilot/read"&&data&&typeof data==="object"&&!Array.isArray(data)&&Object.keys(data).length===0,400,"Invalid request.");
 check(id(user?.uid)&&isApprovedProfile(user.profile)&&["admin","super_admin"].includes(user.profile.role)&&!user.profile.supportMode,403,"Finance assignment required.");
 return transaction(async tx=>{
  const grant=await tx.get("institutionalFinance/v1/fundPilotGrants/"+user.uid);
  check(grant?.uid===user.uid&&grant.active===true&&grant.syntheticOnly===true&&Number.isSafeInteger(grant.expiresAt)&&grant.expiresAt>now&&id(grant.fundId),403,"Assigned synthetic fund required.");
  const fund=await tx.get("institutionalFinance/v1/funds/"+grant.fundId);
  if(fund)check(fund.syntheticOnly===true,403,"Synthetic fund required.");
  const result=await readInstitutionalFund({actorId:user.uid,fundId:grant.fundId,transaction:fn=>fn(tx),now});
  return {syntheticOnly:true,fund:result.fund};
 });
}
