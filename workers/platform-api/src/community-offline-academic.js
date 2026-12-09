// Internal offline delivery contract, not an HTTP route or persistence layer.
// All trusted arguments must be resolved from current protected server records.
// Never trust caller-supplied actor, approval, pack, roster or previous state.
import {isApprovedProfile} from "../../../js/profile-approval.js";
import {SCHOOL_FRAMEWORK_REGISTRY} from "../../../js/school-framework-registry.js";
const fail=(status,message)=>{throw Object.assign(new Error(message),{status});};
const requireThat=(ok,status,message)=>{if(!ok)fail(status,message);};
const id=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,180}$/.test(v);
const sha=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const integer=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
const version=v=>integer(v,1,1000000);
const plain=v=>v&&typeof v==="object"&&!Array.isArray(v);
const levelSet=new Set(SCHOOL_FRAMEWORK_REGISTRY.frameworks.find(f=>f.id==="ng").stages.flatMap(s=>s.levels));
const text=(v,max)=>typeof v==="string"&&v.trim().length>0&&v.trim().length<=max;
const date=v=>typeof v==="string"&&/^20\d{2}-\d{2}-\d{2}$/.test(v)&&
  !Number.isNaN(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const only=(o,keys)=>plain(o)&&Object.keys(o).every(k=>keys.includes(k));

function material(v){
  requireThat(only(v,["materialId","sha256"])&&id(v.materialId)&&sha(v.sha256),409,"Invalid reviewed material reference.");
  return {materialId:v.materialId,sha256:v.sha256};
}

// Versioned manifest for existing programmeMaterials, reviewed curriculum and print resources.
// 'approval' is an editorial projection that the future server must independently verify.
export function validateOfflinePack(pack){
  requireThat(plain(pack)&&pack.schemaVersion===1&&id(pack.packId)&&version(pack.version)&&
    sha(pack.manifestSha256)&&pack.framework==="ng"&&levelSet.has(pack.classLevel)&&id(pack.subjectId)&&
    id(pack.programmeId)&&id(pack.schoolId)&&id(pack.curriculumVersion)&&date(pack.sessionDate)&&
    pack.approval?.status==="approved"&&id(pack.approval.reviewId),409,"Current reviewed pack required.");
  requireThat(Array.isArray(pack.outcomeIds)&&pack.outcomeIds.length>=1&&pack.outcomeIds.length<=50&&
    pack.outcomeIds.every(id)&&new Set(pack.outcomeIds).size===pack.outcomeIds.length,409,"Valid curriculum outcomes required.");
  requireThat(Array.isArray(pack.lessonMaterials)&&pack.lessonMaterials.length>=1&&pack.lessonMaterials.length<=20,409,"Reviewed lessons required.");
  const lessons=pack.lessonMaterials.map(material);
  requireThat(Array.isArray(pack.textbooks)&&pack.textbooks.length<=20,409,"Invalid textbook references.");
  const textbooks=pack.textbooks.map(b=>{
    requireThat(only(b,["bookId","edition","pages","outcomeIds"])&&id(b.bookId)&&text(b.edition,80)&&text(b.pages,80)&&
      Array.isArray(b.outcomeIds)&&b.outcomeIds.length>0&&b.outcomeIds.every(x=>pack.outcomeIds.includes(x)),409,"Invalid textbook edition/outcome mapping.");
    return {bookId:b.bookId,edition:b.edition,pages:b.pages,outcomeIds:[...new Set(b.outcomeIds)]};
  });
  let assessment=null;
  if(pack.assessment!==null&&pack.assessment!==undefined){
    const a=pack.assessment;
    requireThat(plain(a)&&id(a.assessmentId)&&integer(a.maximumPoints,1,10000),409,"Invalid assessment.");
    const script=material(a.script),markingGuide=material(a.markingGuide);
    requireThat(script.materialId!==markingGuide.materialId&&script.sha256!==markingGuide.sha256,409,"Separate learner and marking materials required.");
    assessment={assessmentId:a.assessmentId,maximumPoints:a.maximumPoints,script,markingGuide};
  }
  return {schemaVersion:1,packId:pack.packId,version:pack.version,manifestSha256:pack.manifestSha256,
    framework:pack.framework,classLevel:pack.classLevel,subjectId:pack.subjectId,programmeId:pack.programmeId,
    schoolId:pack.schoolId,curriculumVersion:pack.curriculumVersion,sessionDate:pack.sessionDate,
    outcomeIds:[...pack.outcomeIds],lessonMaterials:lessons,textbooks,assessment};
}

// Learner paper pack contains no marking guide, names, results, URLs or credentials.
export function learnerPrintManifest(trustedPack){
  const p=validateOfflinePack(trustedPack);
  return {packId:p.packId,version:p.version,manifestSha256:p.manifestSha256,classLevel:p.classLevel,
    subjectId:p.subjectId,curriculumVersion:p.curriculumVersion,sessionDate:p.sessionDate,
    lessonMaterials:p.lessonMaterials,textbooks:p.textbooks,
    assessment:p.assessment?{assessmentId:p.assessment.assessmentId,script:p.assessment.script}:null};
}

function scope({actor,school,programme,learner,pack,actorId,rosterId}){
  requireThat(id(actorId)&&id(rosterId)&&isApprovedProfile(actor)&&actor.schoolId===pack.schoolId&&
    actor.schoolVerificationStatus==="verified"&&!actor.supportMode,403,"Current verified membership required.");
  requireThat(["approved","active"].includes(school?.status)&&school.institutionType==="community_learning_centre"&&
    school.communityLearning?.approved===true&&school.communityLearning?.safeguardingReady===true&&
    programme?.schoolId===pack.schoolId&&programme.status==="active",403,"Approved centre and active programme required.");
  requireThat(learner?.schoolId===pack.schoolId&&learner.classLevel===pack.classLevel&&
    learner.source==="community_managed"&&["pre_enrolled","active"].includes(learner.status)&&
    learner.managedLearner?.programmeId===pack.programmeId&&learner.managedLearner.status==="enrolled"&&
    id(learner.managedLearner.consentRef),403,"Current managed learner required.");
}
const businessKey=p=>[p.schoolId,p.programmeId,p.packId,p.sessionDate].join(":");
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function validatedEntry(entry,p){
  requireThat(only(entry,["mutationId","packId","version","manifestSha256","sessionDate","rosterId","attendance","points"])&&
    id(entry.mutationId)&&id(entry.rosterId)&&entry.packId===p.packId&&entry.version===p.version&&
    entry.manifestSha256===p.manifestSha256&&entry.sessionDate===p.sessionDate,409,"Offline pack version or identity changed.");
  requireThat(["present","absent","excused"].includes(entry.attendance),400,"Invalid attendance.");
  requireThat(entry.points===null||(p.assessment&&entry.attendance==="present"&&integer(entry.points,0,p.assessment.maximumPoints)),
    400,"Invalid assessment points.");
  return {mutationId:entry.mutationId,packId:p.packId,version:p.version,manifestSha256:p.manifestSha256,
    sessionDate:p.sessionDate,rosterId:entry.rosterId,attendance:entry.attendance,points:entry.points};
}

// Pure server-side state transition. Persist receipt and record atomically in future integration.
// Resolve prior by business key + roster; resolve mutation IDs separately across records.
export function prepareOfflineSubmission({actorId,actor,school,programme,learner,trustedPack,entry,previous=null}){
  const pack=validateOfflinePack(trustedPack),payload=validatedEntry(entry,pack);
  scope({actor,school,programme,learner,pack,actorId,rosterId:payload.rosterId});
  requireThat(actor.role==="teacher"&&Array.isArray(programme.facilitatorIds)&&programme.facilitatorIds.includes(actorId),
    403,"Assigned facilitator required.");
  const key=businessKey(pack)+":"+payload.rosterId;
  if(previous){
    requireThat(previous.key===key,409,"Record scope mismatch.");
    requireThat(previous.actorId===actorId&&same(previous.payload,payload),409,"Conflicting upload; independent review required.");
    return {duplicate:true,record:previous};
  }
  return {duplicate:false,record:{schemaVersion:1,key,actorId,payload,maximumPoints:pack.assessment?.maximumPoints??null,
    status:"submitted",revision:1}};
}

// Review is separate from data capture; never publish directly to existing result collections.
export function reviewOfflineSubmission({reviewerId,actor,school,programme,learner,trustedPack,record,decision}){
  const pack=validateOfflinePack(trustedPack);
  requireThat(plain(record)&&record.schemaVersion===1&&record.status==="submitted"&&record.revision===1&&
    ["approved","rejected"].includes(decision)&&id(record.actorId),409,"Pending submission required.");
  const payload=validatedEntry(record.payload,pack);
  scope({actor,school,programme,learner,pack,actorId:reviewerId,rosterId:payload.rosterId});
  requireThat(actor.role==="school_admin"&&reviewerId!==record.actorId,403,"Independent centre administrator required.");
  requireThat(record.key===businessKey(pack)+":"+payload.rosterId&&record.maximumPoints===(pack.assessment?.maximumPoints??null),
    409,"Record no longer matches reviewed pack.");
  return {...record,status:decision,revision:2,reviewerId};
}
