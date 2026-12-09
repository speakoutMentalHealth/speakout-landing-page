import {isApprovedProfile} from "../../../js/profile-approval.js";
import {verifiedParentRelationship} from "./parent-membership.js";

// Prospective eligibility only. Existing forum release controls remain unchanged.
// No endpoints, room grants, publishing or user-visible access enabled here.
const validId=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const activeSchool=s=>["approved","active"].includes(s?.status);
export const PLAYGROUND_COMMUNITIES=Object.freeze([
  {id:"playground-primary",label:"Primary Playground",role:"student",cohort:"primary",ageGroup:"minor",topics:["ask-and-answer","study-together","creative-corner"]},
  {id:"playground-junior",label:"Junior Playground",role:"student",cohort:"junior",ageGroup:"minor",topics:["ask-and-answer","study-together","challenges"]},
  {id:"playground-senior",label:"Senior Playground",role:"student",cohort:"senior",ageGroup:"minor",topics:["study-together","debate","ideas-and-innovation"]},
  {id:"playground-tertiary-minor",label:"Tertiary Playground (under 18)",role:"student",cohort:"tertiary",ageGroup:"minor",topics:["study-together","career-exploration"]},
  {id:"playground-tertiary-adult",label:"Tertiary Playground (18+)",role:"student",cohort:"tertiary",ageGroup:"adult",topics:["study-together","careers","ideas-and-innovation"]},
  {id:"playground-adult-learner",label:"Adult learners",role:"student",cohort:"adult-learning",ageGroup:"adult",topics:["study-together","skills"]},
  {id:"playground-teachers",label:"Teachers' Lounge",role:"teacher",ageGroup:"adult",topics:["teaching-resources","professional-development"]},
  {id:"playground-parents",label:"Parents' Corner",role:"parent",ageGroup:"adult",topics:["parenting","school-feedback","learning-support"]},
  {id:"playground-facilitators",label:"Facilitators' Hub",role:"teacher",ageGroup:"adult",assignment:true,topics:["lesson-planning","community-learning"]},
  {id:"playground-leaders",label:"School Leaders' Network",role:"school_admin",ageGroup:"adult",topics:["school-management","collaboration"]},
  {id:"playground-education-connect",label:"Education Connect",role:"adult-professional",ageGroup:"adult",topics:["moderated-professional-collaboration"]}
].map(x=>Object.freeze({...x,topics:Object.freeze(x.topics),visibility:"private",published:false,moderation:"prepublication",directMessages:false})));

const byId=new Map(PLAYGROUND_COMMUNITIES.map(r=>[r.id,r]));
const allowedCohort=(value,group)=>group==="minor"?["primary","junior","senior","tertiary"].includes(value):
  ["tertiary","adult-learning"].includes(value);

export async function playgroundEligibility({uid,roomId,get,digest,now=Date.now()}){
  const room=byId.get(roomId);
  if(!validId(uid)||!room||!Number.isFinite(now))return false;
  const [profile,grant]=await Promise.all([get("users/"+uid),get("playgroundEligibility/"+uid)]);
  if(!isApprovedProfile(profile)||!validId(profile.schoolId)||profile.schoolVerificationStatus!=="verified"||
    profile.supportMode||grant?.uid!==uid||grant.active!==true||grant.schoolId!==profile.schoolId||
    grant.role!==profile.role||grant.ageVerified!==true||grant.ageGroup!==room.ageGroup||
    !Number.isSafeInteger(grant.expiresAt)||grant.expiresAt<=now||
    !Array.isArray(grant.roomIds)||!grant.roomIds.includes(roomId)||
    !validId(grant.reviewedBy)||grant.reviewedBy===uid)return false;
  const school=await get("schools/"+profile.schoolId);
  if(!activeSchool(school))return false;
  if(school.institutionType==="community_learning_centre"&&
    !(school.communityLearning?.approved===true&&school.communityLearning?.safeguardingReady===true))return false;
  if(room.role==="adult-professional"){
    if(!["teacher","parent","school_admin"].includes(profile.role))return false;
  }else if(profile.role!==room.role)return false;

  if(profile.role==="student"){
    if(!allowedCohort(grant.cohort,grant.ageGroup)||room.cohort!==grant.cohort||
      (grant.ageGroup==="minor"&&grant.guardianPermission!==true)||
      !validId(profile.rosterId)||!validId(grant.rosterId)||grant.rosterId!==profile.rosterId)return false;
    const roster=await get("schoolStudentRoster/"+grant.rosterId);
    if(roster?.schoolId!==profile.schoolId||roster.linkedUserId!==uid||
      roster.status!=="active"||roster.linkedUserStatus!=="approved"||
      !grant.classLevel||roster.classLevel!==grant.classLevel)return false;
  }
  if(profile.role==="parent"){
    if(!validId(grant.childId)||!await verifiedParentRelationship({get,parentId:uid,studentId:grant.childId,digest}))return false;
  }
  if(room.assignment||grant.facilitatorOnly===true){
    if(profile.role!=="teacher"||!validId(grant.programmeId))return false;
    const programme=await get("programmes/"+grant.programmeId);
    if(programme?.schoolId!==profile.schoolId||programme.status!=="active"||
      !Array.isArray(programme.facilitatorIds)||!programme.facilitatorIds.includes(uid))return false;
  }
  return true;
}
