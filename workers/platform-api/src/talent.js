import {isApprovedProfile} from "../../../js/profile-approval.js";
import {activeSchool, admissionPath, availableDesk, participantPath, stagePath, talentExam, talentId as id, verifiedCandidate, schoolProgrammeDirectory, invigilatorPath, rosterCategory, talentStageOpen} from "./talent-access.js";
import {ANCHORS,CATEGORIES,COLLABORATION,DOMAINS,TEAM,candidateScores,institutionalScore,moderation,ranks,scoringWeights,talentError as fail,validateRubric} from "./talent-scoring.js";

import {validateCompetitionScope, validateFoundationSchool, validateNationalCategories, validateFoundationCategories} from "./talent-scope.js";
import {normalizeNationalRound,checkNationalSources,schoolInNationalRound,nationalCutoff,sealedReview,nationalPodium} from "./talent-progression.js";

const text = (value, limit, minimum = 1) => {
  if (typeof value !== "string" || value.length > limit || value.trim().length < minimum) fail(400,"Enter valid text.");
  return value.trim();
};
const requireThat = (valid, message, status = 409) => { if (!valid) fail(status,message); };
const can = valid => requireThat(valid,"This programme action is unavailable to your account.",403);
const integer = (value,min,max) => {
  requireThat(Number.isSafeInteger(value) && value >= min && value <= max,"Invalid numeric value.",400);
  return value;
};
const categoryId = value => {
  requireThat(CATEGORIES.includes(value),"Unknown category.",400);
  return value;
};
const memberKeys = members => members.map(member => member.uid);
const schoolAdmin = role => ["school","school_admin"].includes(role);
const schoolExam = (school,exam) => "examSchools/" + school + "/exams/" + exam;
const scorePath = (root,kind,target) => root + "/assessments/" + kind + "~" + target;
const where = (root,school) => root + "/schools/" + school;
const eligibleStaff = profile => isApprovedProfile(profile) && ["teacher","school_admin","school"].includes(profile.role);

function validCategories(value) {
  requireThat(value && typeof value === "object" && !Array.isArray(value),"Provide category settings.",400);
  const entries = Object.entries(value);
  requireThat(entries.length > 0 && entries.length <= CATEGORIES.length,"Provide one to five categories.",400);
  return Object.fromEntries(entries.map(([category, def]) => {
    requireThat(def && Array.isArray(def.classes) && def.classes.length > 0 && def.classes.length <= 8,"Enter approved roster classes.",400);
    const allowedBands = ["child","early-teen","older-teen","adult"];
    requireThat(Array.isArray(def.ageBands) && def.ageBands.length > 0 && def.ageBands.every(band => allowedBands.includes(band)),
      "Enter published compatible age bands.",400);
    return [categoryId(category),{classes:def.classes.map(item => text(item,60).toLowerCase()),ageBands:[...new Set(def.ageBands)]}];
  }));
}

const setupActions = new Set([
  "context","edition","location","registered-schools","configure-stage","activate-school",
  "invigilator-roster","assign-invigilator","device","venue","study-material"
]);
export const isTalentSetupAction = action => setupActions.has(action);

export async function talentRoute({action,data,user,get,list,transaction,digest,normalizeRegistration,schoolStaff,
  deliveryEnabled = true,now = Date.now}) {
  requireThat(data && typeof data === "object" && !Array.isArray(data),"Provide a request object.",400);
  const uid = id(user.uid);
  const role = user.profile.role;
  const central = role === "super_admin";
  if (!deliveryEnabled) can(central && isTalentSetupAction(action));
  const admin = schoolAdmin(role);
  const school = user.profile.schoolId;

  const change = work => transaction(async tx => {
    const actor = await tx.get("users/" + uid);
    can(isApprovedProfile(actor) && actor.role === role && (central || actor.schoolId === school));
    return work(tx,actor);
  });
  const audit = (tx,root,event,metadata = {}) => tx.set(root + "/audit/" + crypto.randomUUID(),
    {event,actor:uid,at:now(),...metadata});

  const pageCursor = typeof data.cursor === "string" && data.cursor.length <= 2000 ? data.cursor : "";
  if (action === "registered-schools") {
    can(central);
    const page = await list("schools",50,pageCursor);
    return {schools:page.documents.filter(row => ["approved","active"].includes(row.status))
      .map(row => ({id:row.id,name:row.schoolName || row.name || row.id,state:row.state || ""})),nextCursor:page.nextCursor || ""};
  }
  if (action === "my-programmes") {
    can(school && (role === "student" || eligibleStaff(user.profile)));
    if (role === "student") await verifiedCandidate(get,uid,school,digest,normalizeRegistration);
    const page = await list(schoolProgrammeDirectory(school),5,pageCursor);
    const programmes = await Promise.all(page.documents.map(async record => {
      const {editionId,stageId} = record;
      const root = stagePath(editionId,stageId);
      try {
        const stage = await get(root);
        if ((!stage?.schoolAccess && !stage?.nationalRound) || now() >= stage.closesAt || !["scheduled","open"].includes(stage.status)) return null;
        if(stage.nationalRound && role==="student") {
          const member=await get(participantPath(root,uid));
          if(member?.schoolId!==school || member.withdrawn || member.consentVersion!==stage.consentVersion) return null;
        }
        await activeSchool(get,editionId,root,school);
        return {editionId,stageId,title:stage.title,opensAt:stage.opensAt,closesAt:stage.closesAt};
      } catch (error) {
        if (error.status === 403) return null;
        throw error;
      }
    }));
    return {programmes:programmes.filter(Boolean),nextCursor:page.nextCursor || ""};
  }
  const editionId = id(data.editionId);
  requireThat(editionId !== "_programmeDirectory","Reserved edition identifier.",400);
  const editionPath = "talentEditions/" + editionId;

  if (action === "edition" || action === "location") {
    can(central);
    return change(async tx => {
      if (action === "edition") {
        requireThat(typeof data.active === "boolean","Choose an activation state.",400);
        const existing = await tx.get(editionPath);
        const title = existing?.title ?? text(data.title,120);
        const approvalRef = text(data.approvalRef,120,5);
        const nationalPathwayRequired=existing?.nationalPathwayRequired===true||data.nationalPathwayRequired===true;
        tx.set(editionPath,{title,active:data.active,approvalRef,...(nationalPathwayRequired?{nationalPathwayRequired:true}:{})});
      } else {
        const locationId = id(data.locationId);
        requireThat(await tx.get(editionPath),"Create the edition first.");
        const level = data.level;
        const parent = level === "zone" ? "" : id(data.parent);
        const parentRecord = parent ? await tx.get(editionPath + "/locations/" + parent) : null;
        requireThat(level === "zone" || (level === "state" && parentRecord?.level === "zone") ||
          (level === "lga" && parentRecord?.level === "state"),"Use a verified zone, state and LGA hierarchy.",400);
        requireThat(typeof data.active === "boolean","Choose an activation state.",400);
        const path = editionPath + "/locations/" + locationId;
        const previous = await tx.get(path);
        requireThat(!previous || (previous.level === level && previous.parent === parent),"Published geographic hierarchy cannot be moved.");
        tx.set(path,
          {level,parent,active:data.active,label:text(data.label,100),sourceRef:text(data.sourceRef,160,5)});
      }
      audit(tx,editionPath,action);
      return {ok:true};
    });
  }

  const root = stagePath(editionId,data.stageId);
  const stageId = id(data.stageId);
  if (action === "context") {
    const stage = await get(root);
    const record = central ? await get(editionPath) : null;
    const edition = record ? {title:record.title,active:record.active,approvalRef:record.approvalRef,nationalPathwayRequired:record.nationalPathwayRequired===true} : null;
    if (!stage && central) return {role,status:"unconfigured",edition,deliveryEnabled};
    requireThat(stage,"Stage not found.",404);
    if (!central) {
      const assigned = await list(root + "/reviewers/" + uid + "/assignments",1,"");
      if (!assigned.documents.length) {
        can(school);
        if (stage.foundationSchool != null) validateFoundationSchool(school,stage.foundationSchool);
        await activeSchool(get,editionId,root,id(school));
      }
    }
    return {role,schoolId:school || "",title:stage.title,status:stage.status,kind:stage.kind,schoolAccess:stage.schoolAccess === true,categories:stage.categories,
      controlledNational:stage.controlledNational===true,nationalPolicy:stage.nationalPolicy === true,qualifierStageId:stage.qualifierStageId ?? null,
      ...(stage.nationalRound ? {nationalRound:central?stage.nationalRound:{level:stage.nationalRound.level,quotaByCategory:stage.nationalRound.quotaByCategory}} : {}),
      opensAt:stage.opensAt,closesAt:stage.closesAt,appealUntil:stage.appealUntil,weights:stage.weights,minimumComposite:stage.minimumComposite,consentVersion:stage.consentVersion,
      ...(central ? {edition,schools:stage.schools,materials:stage.materials || [],deliveryEnabled,
        foundationSchool:stage.foundationSchool ?? null,
        rulesRef:stage.rulesRef,challengeVersion:stage.challengeVersion,teamBrief:stage.teamBrief,mixedBrief:stage.mixedBrief} : {})};
  }
  if (action === "assignments") {
    const page = await list(root + "/reviewers/" + uid + "/assignments",50,"");
    return {assignments:page.documents.map(({kind,target,role}) => ({kind,target,role})),nextCursor:page.nextCursor || ""};
  }
  if (action === "configure-stage") {
    can(central);
    return change(async tx => {
      const [edition,old] = await Promise.all([tx.get(editionPath),tx.get(root)]);
      requireThat(edition,"Create the edition first.");
      requireThat(!old || (old.status === "draft" && !old.schools.length),"Scoring and eligibility are frozen once schools are linked.");
      requireThat(["qualifier","championship"].includes(data.kind),"Choose a qualifying or championship stage.",400);
      const opensAt = integer(data.opensAt,now()+1,8.64e15);
      const schoolAccess = data.schoolAccess === true;
      requireThat(!schoolAccess || data.kind === "qualifier","Automatic school access is available for qualifying stages.",400);
      const categories = validCategories(data.categories);
      const foundationSchool = data.foundationSchool == null ? (old?.foundationSchool ?? null) : id(data.foundationSchool);
      if (old?.foundationSchool != null) validateFoundationSchool(foundationSchool,old.foundationSchool);
      const nationalPolicy = old?.nationalPolicy === true || data.nationalPolicy === true || (!old && foundationSchool === null);
      if (nationalPolicy) {
        requireThat(foundationSchool === null,"National stages cannot be Foundation stages.",400);
        validateNationalCategories(categories);
      }
      if (foundationSchool !== null) {
        validateCompetitionScope("foundation","school");
        // Preserve legacy category keys on existing Foundation records until reviewed.
        if (!old?.foundationSchool || Object.hasOwn(old.categories ?? {}, "foundation")) validateFoundationCategories(categories);
        requireThat(schoolAccess && data.kind === "qualifier","Foundation requires a school-only qualifying stage.",400);
        requireThat(["approved","active"].includes((await tx.get("schools/" + foundationSchool))?.status),"Choose an approved foundation school.",400);
      }
      const roundInput=data.nationalRound ?? old?.nationalRound;
      const nationalRound=roundInput?normalizeNationalRound(roundInput,categories,stageId):null;
      if(edition.nationalPathwayRequired&&nationalPolicy&&data.kind==="championship")requireThat(nationalRound,"This edition requires approved step-by-step national rounds.",400);
      if(nationalRound){
        requireThat(nationalPolicy && data.kind==="championship" && !schoolAccess && foundationSchool==null,"Only national championship stages may define higher rounds.",400);
        requireThat(!data.qualifierStageId || (nationalRound.level==="lga" && data.qualifierStageId===nationalRound.sourceStageIds[0]),"Use the approved round source list.",400);
        await checkNationalSources(nationalRound,{readStage:key=>tx.get(stagePath(editionId,key)),readLocation:key=>tx.get(editionPath+"/locations/"+key),categories,opensAt});
      }
      const qualifierStageId = nationalRound ? (nationalRound.level==="lga"?nationalRound.sourceStageIds[0]:null) : data.qualifierStageId ? id(data.qualifierStageId) : old?.qualifierStageId;
      if (qualifierStageId) {
        requireThat(nationalPolicy && data.kind === "championship" && qualifierStageId !== stageId,
          "Only national championships can link a separate qualifying stage.",400);
        const qualifier = await tx.get(stagePath(editionId,qualifierStageId));
        requireThat(qualifier?.kind === "qualifier" && qualifier.nationalPolicy === true && qualifier.schoolAccess === true &&
          qualifier.foundationSchool == null && qualifier.appealUntil < opensAt &&
          Object.keys(categories).every(category => Object.hasOwn(qualifier.categories,category)),
          "Link a compatible Junior or Senior qualifier whose appeal window ends before the championship.",400);
      }
      if (schoolAccess) {
        const classes = Object.values(categories).flatMap(category => category.classes);
        requireThat(new Set(classes).size === classes.length,"Map each roster class to just one category.",400);
      }
      const closesAt = integer(data.closesAt,opensAt+60000,Math.min(opensAt+(schoolAccess ? 92 : 30)*86400000,8.64e15));
      const appealUntil = integer(data.appealUntil,closesAt+60000,Math.min(closesAt+30*86400000,8.64e15));
      const controlledNational = nationalPolicy && (edition.nationalPathwayRequired===true || !!nationalRound);
      requireThat(!controlledNational || data.kind !== "qualifier" || schoolAccess,"All eligible school candidates must access the supervised qualifier.",400);
      const stage = {title:text(data.title,120),kind:data.kind,status:"draft",opensAt,closesAt,appealUntil,
        weights:controlledNational?{cbt:100,team:0,collaboration:0}:scoringWeights(data.weights),minimumComposite:integer(data.minimumComposite,0,100),
        categories,schoolAccess,schools:old?.schools ?? [],
        ...(nationalPolicy ? {nationalPolicy:true} : {}),
        ...(controlledNational ? {controlledNational:true} : {}),
        ...(qualifierStageId ? {qualifierStageId} : {}),
        ...(nationalRound ? {nationalRound} : {}),
        ...(foundationSchool !== null ? {foundationSchool} : {}),
        ...(schoolAccess ? {materials:old?.materials || [{id:"starter-guide",title:"Talent Discovery preparation guide",href:"/talent-study.html"}]} : {}),
        consentVersion:text(data.consentVersion,64),rulesRef:text(data.rulesRef,160,5),
        challengeVersion:text(data.challengeVersion,64),rubricVersion:"observation-1",
        teamBrief:text(data.teamBrief,3000),mixedBrief:text(data.mixedBrief,3000)};
      tx.set(root,stage);
      audit(tx,root,"configured");
      return {status:stage.status};
    });
  }

  return change(async (tx,actor) => {
    const stage = await tx.get(root);
    requireThat(stage,"Stage not found.",404);
    const at = now();
    const preparing = ["draft","scheduled"].includes(stage.status) && at < stage.opensAt;
    const working = talentStageOpen(stage,at);
    const assessing = stage.status === "closed" || stage.status === "reviewed";
    const schoolId = central ? (data.schoolId ? id(data.schoolId) : "") : (school ? id(school) : "");
    const recordSchool = target => tx.get(where(root,target));
    const ownSchool = () => {
      if (stage.foundationSchool != null) validateFoundationSchool(schoolId,stage.foundationSchool);
      return activeSchool(tx.get,editionId,root,schoolId);
    };
    const reportPath = target => root + "/results/" + target;
    const tallyPath = target => root + "/schoolReviews/" + target;
    const getMember = target => tx.get(participantPath(root,target));

    if (action === "activate-school") {
      can(central);
      requireThat(schoolId && typeof data.active === "boolean","Choose a school and activation state.",400);
      if (stage.foundationSchool != null) validateFoundationSchool(schoolId,stage.foundationSchool);
      const existing = await recordSchool(schoolId);
      requireThat(preparing || (stage.schoolAccess && working) || (existing && !data.active),"School scope is frozen after opening.");
      const locations = data.active ? (Array.isArray(data.locations) ? data.locations.map(id) : []) : existing?.locations;
      requireThat(locations?.length === 3,"Select the zone, state and LGA.",400);
      const [institution,...geo] = await Promise.all([tx.get("schools/" + schoolId),...locations.map(key => tx.get(editionPath + "/locations/" + key))]);
      if (data.active) requireThat(["approved","active"].includes(institution?.status) && geo.every(row => row?.active === true) &&
        geo[0].level === "zone" && geo[1].level === "state" && geo[2].level === "lga" &&
        geo[1].parent === locations[0] && geo[2].parent === locations[1],"The verified geographic pathway must be active.");
      if(data.active && stage.nationalRound){
        requireThat(schoolInNationalRound(stage.nationalRound,locations),"School is outside the approved competition round.",403);
        const sources=await Promise.all(stage.nationalRound.sourceStageIds.map(key=>tx.get(stagePath(editionId,key))));
        requireThat(sources.filter(source=>source?.schools.includes(schoolId)).length===1,"The school must belong to exactly one approved source stage.",403);
      }
      const schools = [...new Set([...stage.schools,schoolId])];
      // Participation is governed by geographic and school approval, not a fixed school quota.
      tx.set(where(root,schoolId),{active:data.active,locations});
      if (stage.schoolAccess || stage.nationalRound) {
        const directory = schoolProgrammeDirectory(schoolId) + "/" + editionId + "~" + stageId;
        if (data.active) tx.set(directory,{editionId,stageId});
        else tx.delete(directory);
      }
      if (!existing) tx.patch(root,{schools});
      audit(tx,root,"school_activation",{schoolId,active:data.active});
      return {ok:true};
    }
    if (action === "programme-home") {
      can((stage.schoolAccess || stage.nationalRound) && schoolId && (eligibleStaff(actor) || role === "student"));
      await ownSchool();
      requireThat(["scheduled","open"].includes(stage.status) && at < stage.closesAt,"Programme materials are currently unavailable.");
      let forms = [];
      let category = null;
      if (role === "student") {
        const learner = await verifiedCandidate(tx.get,uid,schoolId,digest,normalizeRegistration);
        category = rosterCategory(stage,learner.classLevel);
        requireThat(category,"No category is configured for your verified school class.",403);
        const member = await getMember(uid);
        can(stage.nationalRound ? member?.schoolId===schoolId && member.category===category && !member.withdrawn && member.consentVersion===stage.consentVersion : !member?.withdrawn);
        const assignments = await tx.get(talentExam(root,schoolId,category));
        if (working && assignments) {
          const ids = [assignments.slot1,assignments.slot2].filter(Boolean);
          const papers = await Promise.all(ids.map(examId => tx.get(schoolExam(schoolId,examId))));
          forms = ids.filter((_,i) => papers[i]?.status === "scheduled" && at >= papers[i].opensAt && at < papers[i].closesAt);
        }
      }
      return {category,forms,materials:stage.materials || [],canSit:working};
    }
    if (action === "study-material") {
      can(central && stage.schoolAccess);
      const materialId = id(data.materialId);
      const existing = (stage.materials || []).filter(row => row.id !== materialId);
      if (data.remove !== true) {
        const href = text(data.href,200);
        requireThat(/^\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.(?:html|pdf)$/.test(href) &&
          !/^\/(?:admin-|auth|portal|firebase|workers\/)/.test(href),"Use a first-party reading page or PDF path.",400);
        requireThat(existing.length < 20,"The programme can list up to 20 study materials.",400);
        existing.push({id:materialId,title:text(data.title,120),href});
      }
      tx.patch(root,{materials:existing});
      audit(tx,root,"study_material_updated",{materialId});
      return {materials:existing};
    }
    if (action === "invigilator-roster") {
      can(central && (stage.schoolAccess || stage.controlledNational));
      await ownSchool();
      const page = await schoolStaff(schoolId);
      const staff = page.documents.filter(profile => eligibleStaff(profile) && profile.schoolId === schoolId).slice(0,25);
      const invigilators = await Promise.all(staff.map(async profile => ({
        id:profile.id,name:profile.fullName || [profile.firstName,profile.lastName].filter(Boolean).join(" ") || profile.id,
        active:(await tx.get(invigilatorPath(root,profile.id)))?.active === true
      })));
      return {invigilators,truncated:page.truncated || page.documents.filter(eligibleStaff).length > 25};
    }
    if (action === "assign-invigilator") {
      can(central && (stage.schoolAccess || stage.controlledNational));
      await ownSchool();
      const invigilator = id(data.invigilator);
      const profile = await tx.get("users/" + invigilator);
      can(eligibleStaff(profile) && profile.schoolId === schoolId);
      requireThat(typeof data.active === "boolean","Choose whether to grant invigilator access.",400);
      tx.set(invigilatorPath(root,invigilator),{active:data.active,schoolId,updatedAt:at});
      audit(tx,root,"invigilator_assignment",{schoolId,invigilator,active:data.active});
      return {active:data.active};
    }
    const qualification = async (targetSchoolId=schoolId) => {
      if(stage.nationalRound && stage.nationalRound.level!=="lga"){
        const sources=await checkNationalSources(stage.nationalRound,{readStage:key=>tx.get(stagePath(editionId,key)),readLocation:key=>tx.get(editionPath+"/locations/"+key),categories:stage.categories,opensAt:stage.opensAt,requireReleased:true});
        const matching=sources.filter(({source})=>source.schools.includes(targetSchoolId));
        requireThat(matching.length===1,"School does not belong to exactly one released source round.",403);
        const {stageId:sourceId,source:prior}=matching[0],source=stagePath(editionId,sourceId);
        const [sourceSchool,targetSchool,publication]=await Promise.all([activeSchool(tx.get,editionId,source,targetSchoolId),activeSchool(tx.get,editionId,root,targetSchoolId),tx.get(source+"/publication/official")]);
        requireThat(schoolInNationalRound(stage.nationalRound,targetSchool.locations)&&sourceSchool.locations.every((key,index)=>key===targetSchool.locations[index]),"The school must retain its verified geographic pathway.",403);
        requireThat(publication?.releasedAt>=prior.appealUntil && publication.categoryRanks,"Prior official results are unavailable.");
        const choices=await Promise.all(Object.keys(stage.categories).map(async category=>{
          const result=nationalCutoff(publication.categoryRanks[category],stage.nationalRound.quotaByCategory[category],prior.minimumComposite);
          if(result.status!=="qualified")return [category,{status:result.status,candidates:[]}];
          const checks=await Promise.all(result.candidates.map(async row=>{
            const [review,member,activation]=await Promise.all([tx.get(source+"/schoolReviews/"+row.schoolId),tx.get(participantPath(source,row.candidateId)),activeSchool(tx.get,editionId,source,row.schoolId).catch(error=>{if(error.status===403)return null;throw error;})]);
            const evidence=review?.candidates?.find(item=>item.uid===row.candidateId&&item.category===category);
            return sealedReview(review)&&review.schoolId===row.schoolId&&activation?.active===true&&prior.schools.includes(row.schoolId)&&
              schoolInNationalRound(prior.nationalRound,activation.locations)&&member?.schoolId===row.schoolId&&member.category===category&&!member.withdrawn&&member.consentVersion===prior.consentVersion&&
              evidence?.validAttempts===1&&Math.round(evidence.composite*100)===row.score;
          }));
          if(!checks.every(Boolean))return [category,{status:"review",candidates:[]}];
          const candidates=result.candidates.filter(row=>row.schoolId===targetSchoolId).map(row=>row.candidateId);
          return [category,{status:candidates.length?"qualified":"unqualified",candidates}];
        }));
        return {source,categories:Object.fromEntries(choices)};
      }
      requireThat(stage.nationalPolicy && stage.kind === "championship" && stage.qualifierStageId,
        "Link a national qualifier before confirming championship delegates.");
      const source = stagePath(editionId,stage.qualifierStageId);
      const [qualifier,review] = await Promise.all([
        tx.get(source),tx.get(source + "/schoolReviews/" + targetSchoolId)
      ]);
      requireThat(qualifier?.nationalPolicy === true && qualifier.foundationSchool == null && qualifier.kind === "qualifier" &&
        qualifier.status === "released" && review?.schoolId === targetSchoolId && review.sealed && !review.hold &&
        !review.pendingAppeals && !review.pendingCorrections,"Wait for the school's reviewed qualifying results to be released.");
      const sourceSchool = await activeSchool(tx.get,editionId,source,targetSchoolId);
      const targetSchool = await activeSchool(tx.get,editionId,root,targetSchoolId);
      requireThat((!stage.nationalRound || schoolInNationalRound(stage.nationalRound,targetSchool.locations)) && sourceSchool.locations.length === targetSchool.locations.length &&
        sourceSchool.locations.every((location,index) => targetSchool.locations[index] === location),
        "The qualifying school must keep its verified geographic pathway. Refer changes to programme review.",403);
      if(stage.nationalRound){
        requireThat(sealedReview(review),"The qualifying school's review is not sealed for progression.");
        const choices=await Promise.all(Object.keys(stage.categories).map(async category=>{
          const categoryEvidence=review.candidates.filter(row=>row.category===category);
          if(categoryEvidence.some(row=>!Number.isInteger(row.validAttempts)||row.validAttempts<0||row.validAttempts>1))
            return [category,{status:"review",candidates:[]}];
          const rows=categoryEvidence.filter(row=>row.validAttempts===1&&Number.isFinite(row.composite))
            .map(row=>({candidateId:row.uid,schoolId:targetSchoolId,score:row.composite}));
          const result=nationalCutoff(rows,2,qualifier.minimumComposite);
          if(result.status!=="qualified")return [category,{status:result.status,candidates:[]}];
          const members=await Promise.all(result.candidates.map(row=>tx.get(participantPath(source,row.candidateId))));
          if(!members.every(member=>member?.schoolId===targetSchoolId&&member.category===category&&!member.withdrawn&&member.consentVersion===qualifier.consentVersion))
            return [category,{status:"review",candidates:[]}];
          return [category,{status:"qualified",candidates:result.candidates.map(row=>row.candidateId)}];
        }));
        return {source,categories:Object.fromEntries(choices)};
      }
      const verifiedRows = await Promise.all(review.candidates.map(async row => {
        if (!Object.hasOwn(stage.categories,row.category) || !Number.isInteger(row.validAttempts) ||
          row.validAttempts < 1 || row.validAttempts > 2 || !Number.isFinite(row.composite) ||
          row.composite < qualifier.minimumComposite || row.composite > 100) return null;
        const member = await tx.get(participantPath(source,id(row.uid)));
        return member?.schoolId === targetSchoolId && member.category === row.category && !member.withdrawn ? row : null;
      }));
      const choices = Object.entries(stage.categories).map(([category]) => {
        const rows = verifiedRows.filter(row => row?.category === category)
          .sort((a,b) => b.composite - a.composite);
        if (rows.length < 2) return [category,{status:"insufficient",candidates:[]}];
        if (rows[1].composite === rows[2]?.composite) return [category,{status:"tied",candidates:[]}];
        return [category,{status:"qualified",candidates:rows.slice(0,2).map(row => row.uid)}];
      });
      return {source,categories:Object.fromEntries(choices)};
    };

    if (action === "qualification") {
      can(admin || central);
      await ownSchool();
      const result = await qualification();
      return {categories:result.categories};
    }
    if (action === "advance") {
      can(central);
      const next = stage.schoolAccess && stage.status === "scheduled" && at >= stage.closesAt ? "closed" :
        {draft:"scheduled",scheduled:"open",open:"closed",closed:"reviewed",reviewed:"released"}[stage.status];
      requireThat(next && data.to === next,"Request the next stage explicitly.");
      if (next === "scheduled" || next === "open") {
        if(stage.nationalRound){
          const sources=await checkNationalSources(stage.nationalRound,{readStage:key=>tx.get(stagePath(editionId,key)),readLocation:key=>tx.get(editionPath+"/locations/"+key),categories:stage.categories,opensAt:stage.opensAt,requireReleased:true});
          const requiredSchools=new Set();
          for(const {stageId:sourceId,source} of sources){
            const sourceRoot=stagePath(editionId,sourceId);
            if(stage.nationalRound.level==="lga"){
              for(const candidateSchool of source.schools){
                const activation=await tx.get(where(sourceRoot,candidateSchool));
                if(activation?.active && schoolInNationalRound(stage.nationalRound,activation.locations))requiredSchools.add(candidateSchool);
              }
            }else{
              const publication=await tx.get(sourceRoot+"/publication/official");
              requireThat(publication?.releasedAt>=source.appealUntil,"Wait for official results.");
              for(const category of Object.keys(stage.categories)){
                const selected=nationalCutoff(publication.categoryRanks?.[category],2,source.minimumComposite);
                requireThat(selected.status==="qualified","Resolve cutoff ties or insufficient results before opening the next round.");
                for(const row of selected.candidates)requiredSchools.add(row.schoolId);
              }
            }
          }
          requireThat(requiredSchools.size>0,"No qualified source schools.");
          for(const candidateSchool of requiredSchools){
            const activation=await recordSchool(candidateSchool);
            const delegation=await tx.get(root+"/delegations/"+candidateSchool);
            const current=await qualification(candidateSchool);
            const currentResults=Object.values(current.categories);
            requireThat(!currentResults.some(row=>["tied","review","insufficient"].includes(row.status)),
              "Resolve the current qualification evidence before opening.");
            requireThat(JSON.stringify(currentResults.flatMap(row=>row.candidates))===JSON.stringify(delegation?.members),
              "The latest official rankings do not match the system-selected roster.");
            requireThat(activation?.active===true && delegation?.systemSelected===true && delegation.members.length>0,
              "Activate each qualifying school and synchronize all system-selected candidates before opening.");
            for(const candidateId of delegation.members){
              const member=await getMember(candidateId);
              const prior=await tx.get(participantPath(delegation.source,candidateId));
              requireThat(member?.schoolId===candidateSchool && !member.withdrawn && prior?.schoolId===candidateSchool && !prior.withdrawn &&
                member.consentVersion===stage.consentVersion && prior.consentVersion===stage.consentVersion,
                "A selected candidate's permission or evidence changed; formal review is required.");
            }
          }
        } else if (stage.nationalPolicy && stage.kind === "championship") {
          const qualifier = stage.qualifierStageId && await tx.get(stagePath(editionId,stage.qualifierStageId));
          requireThat(qualifier?.nationalPolicy === true && qualifier.status === "released",
            "Release the linked national qualifier before scheduling the championship.");
        }
        requireThat((await tx.get(editionPath))?.active && stage.schools.length,"Activate the edition and a school.");
        requireThat(next === "scheduled" ? at < stage.opensAt : at >= stage.opensAt && at < stage.closesAt,"Outside the required scheduling window.");
      }
      if (next === "closed") requireThat(at >= stage.closesAt,"Wait until the stage closes.");
      if (next === "reviewed" || next === "released") {
        const schools = await Promise.all(stage.schools.map(id => recordSchool(id)));
        const participating = stage.schools.filter((_,i) => schools[i]?.active);
        if (stage.foundationSchool != null) {
          requireThat(participating.length === 1,"Foundation results require exactly one participating school.");
          validateFoundationSchool(participating[0],stage.foundationSchool);
        }
        const summaries = await Promise.all(participating.map(id => tx.get(tallyPath(id))));
        requireThat(summaries.length && summaries.every(row => row?.sealed && !row.hold),"Every active school needs a sealed review.");
        if (next === "released") {
          requireThat(at >= stage.appealUntil && summaries.every(row => row.pendingAppeals === 0 && (row.pendingCorrections ?? 0) === 0),"Complete the appeal window and resolve all appeals.");
          const institution = summaries.flatMap(row => row.institution.overall == null ? [] :
            [{schoolId:row.schoolId, cohort:row.institution.cohort, overall:row.institution.overall}]);
          const cohorts = stage.foundationSchool != null ? {} : Object.fromEntries([...new Set(institution.map(item => item.cohort))].map(cohort =>
            [cohort,ranks(institution.filter(item => item.cohort === cohort),"overall")]));
          const institutionalCategories = stage.foundationSchool != null ? {} : Object.fromEntries(Object.keys(stage.categories).map(category => [category,
            ranks(summaries.flatMap(row => Number.isFinite(row.institution.categories[category]) ?
              [{schoolId:row.schoolId,score:row.institution.categories[category]}] : []),"score")]));
          const categoryRanks = Object.fromEntries(Object.keys(stage.categories).map(category => [category,
            ranks(summaries.flatMap(row => row.candidates.filter(item => item.category === category)
              .filter(item => Number.isFinite(item.composite) && item.composite >= stage.minimumComposite)
              .map(item => ({candidateId:item.uid,schoolId:row.schoolId,score:item.composite}))),"score")]));
          const candidates = summaries.flatMap(row => row.candidates);
          const individualAwards = {};
          function award(target,type) {
            const awards = individualAwards[target] ??= [];
            awards.push(type);
          }
          for (const [category, categoryRows] of Object.entries(categoryRanks)) {
            if(stage.controlledNational && stage.nationalRound?.level==="national"){
              const podium=nationalPodium(categoryRows);
              requireThat(podium.status==="determined","Resolve tied national medal positions through independent formal review before releasing awards.");
              for(const row of podium.awards)award(row.candidateId,row.award);
            } else for (const row of categoryRows) {
              if (row.rank <= 2) {
                const prefix = stage.foundationSchool != null ? "School Foundation" : "Category";
                award(row.candidateId,prefix + (row.rank === 1 ? " champion" : " runner-up"));
              }
            }
            const peers = candidates.filter(row => row.category === category);
            const assessed = [
              ["Cognitive performance",peers,"cognitive"],
              ["Collaborative excellence",peers,"collaboration"],
              ["Innovation",peers.map(row => ({...row,creative:row.domains.creative?.maximum > 0 ?
                100 * row.domains.creative.points / row.domains.creative.maximum : null})),"creative"]
            ];
            for (const [label,rows,key] of assessed) {
              ranks(rows,key).filter(row => row.rank === 1).forEach(row => award(row.uid,label));
            }
          }
          const schoolAwards = Object.fromEntries(summaries.map(row => [row.schoolId,["Participation"]]));
          for (const [category,rows] of Object.entries(institutionalCategories)) {
            rows.filter(row => row.rank === 1).forEach(row => schoolAwards[row.schoolId].push(category + " institutional champion"));
          }
          for (const rows of Object.values(cohorts)) {
            rows.filter(row => row.rank === 1).forEach(row => schoolAwards[row.schoolId].push("Comparable school champion"));
          }
          const teamRanking = ranks(summaries.filter(row => Number.isFinite(row.team))
            .map(row => ({schoolId:row.schoolId,score:row.team})),"score");
          teamRanking.filter(row => row.rank === 1).forEach(row => schoolAwards[row.schoolId].push("School teamwork"));
          tx.set(root + "/publication/official",{cohorts,institutionalCategories,categoryRanks,individualAwards,schoolAwards,releasedAt:at});
        }
      }
      tx.patch(root,{status:next});
      audit(tx,root,"stage_" + next);
      return {status:next};
    }
    if (action === "sync-qualifiers") {
      can(central || admin);
      requireThat(stage.nationalRound && preparing,"System advancement is available before the next round opens.");
      requireThat(!Object.hasOwn(data,"members"),"Candidate selection is determined exclusively by released examination results.",400);
      await ownSchool();
      const selected = await qualification();
      const statuses = Object.values(selected.categories);
      requireThat(!statuses.some(row=>["tied","review","insufficient"].includes(row.status)),
        "An unresolved cutoff tie, insufficient eligible candidates or evidence hold requires formal review.");
      const members = [];
      for (const [category,result] of Object.entries(selected.categories)) {
        for (const candidateId of result.candidates) {
          const prior = await tx.get(participantPath(selected.source,candidateId));
          const eligible = await verifiedCandidate(tx.get,candidateId,schoolId,digest,normalizeRegistration);
          const definition = stage.categories[category];
          requireThat(prior?.schoolId===schoolId && prior.category===category && !prior.withdrawn &&
            prior.consentVersion===stage.consentVersion &&
            definition.classes.includes(String(eligible.classLevel).trim().toLowerCase()) &&
            definition.ageBands.includes(prior.ageBand),"The system-selected candidate requires current consent, roster and age-band verification.");
          const existing = await getMember(candidateId);
          can(!existing || existing.schoolId===schoolId);
          members.push({uid:candidateId,schoolId,category,ageBand:prior.ageBand,consentVersion:stage.consentVersion,
            extraMinutes:integer(prior.extraMinutes??0,0,60),recognition:prior.recognition===true,withdrawn:false});
        }
      }
      const ids=memberKeys(members);
      const previous=await tx.get(root+"/delegations/"+schoolId);
      if(previous){
        requireThat(previous.systemSelected===true && JSON.stringify(previous.members)===JSON.stringify(ids),
          "Released selection changed. Refer to central formal review; no school substitution is permitted.");
        return {members:ids,categories:selected.categories};
      }
      tx.set(root+"/delegations/"+schoolId,{members:ids,categories:[...new Set(members.map(row=>row.category))],systemSelected:true,source:selected.source,selectedAt:at});
      for(const member of members)tx.set(participantPath(root,member.uid),member);
      audit(tx,root,"system_qualifiers_advanced",{schoolId,count:ids.length});
      return {members:ids,categories:selected.categories};
    }
    if (action === "delegation") {
      can(admin);
      requireThat(!stage.nationalRound,"National advancement is system-selected; manual nomination is prohibited.",403);
      requireThat(preparing && !stage.schoolAccess,"Championship delegations close before the stage opens.");
      await ownSchool();
      const later=stage.nationalRound && stage.nationalRound.level!=="lga";
      const limit=later?Object.values(stage.nationalRound.quotaByCategory).reduce((a,b)=>a+b,0):6;
      requireThat(Array.isArray(data.members) && (later?data.members.length>=1&&data.members.length<=limit:[2,4,6].includes(data.members.length)),"Nominate only the eligible released candidates.",400);
      const qualified = stage.nationalPolicy ? await qualification() : null;
      const previous = await tx.get(root + "/delegations/" + schoolId);
      const members = await Promise.all(data.members.map(async row => {
        const candidateId = id(row.uid);
        const category = categoryId(row.category);
        if (qualified) {
          requireThat(qualified.categories[category]?.candidates.includes(candidateId),
            "Select only the released qualifiers in each entered category.",403);
          const prior = await tx.get(participantPath(qualified.source,candidateId));
          can(prior?.schoolId === schoolId && prior.category === category && !prior.withdrawn);
        }
        const definition = stage.categories[category];
        const eligible = await verifiedCandidate(tx.get,candidateId,schoolId,digest,normalizeRegistration);
        const existing = await getMember(candidateId);
        can(!existing || existing.schoolId === schoolId);
        requireThat(definition?.classes.includes(String(eligible.classLevel).trim().toLowerCase()) &&
          definition.ageBands.includes(row.ageBand),"The roster class and verified age band must match the category.",400);
        requireThat(row.guardianOrAdultPermission === true && row.participantAssent === true &&
          row.consentVersion === stage.consentVersion,"Record current permission and assent.",400);
        return {uid:candidateId,schoolId,category,ageBand:row.ageBand,consentVersion:stage.consentVersion,
          extraMinutes:integer(row.extraMinutes ?? 0,0,60),recognition:row.recognition === true,withdrawn:false};
      }));
      const ids = memberKeys(members);
      requireThat(new Set(ids).size === ids.length && [...new Set(members.map(row => row.category))]
        .every(category => members.filter(row => row.category === category).length === (later?qualified.categories[category]?.candidates.length:2)),"Confirm the entire released selection in every entered category.",400);
      if (previous && JSON.stringify(previous.members) === JSON.stringify(ids)) return {members:ids};
      requireThat(!previous,"Delegations are immutable once recorded. Escalate roster corrections before scheduling.");
      tx.set(root + "/delegations/" + schoolId,{members:ids,categories:[...new Set(members.map(row => row.category))]});
      for (const member of members) tx.set(participantPath(root,member.uid),member);
      audit(tx,root,"delegation_confirmed",{schoolId,count:members.length});
      return {members:ids};
    }
    if (action === "school-view") {
      can(admin || central);
      await ownSchool();
      const delegation = await tx.get(root + "/delegations/" + schoolId);
      const summary = await tx.get(tallyPath(schoolId));
      const members = delegation ? await Promise.all(delegation.members.map(getMember)) : [];
      const publication = stage.status === "released" ? await tx.get(root + "/publication/official") : null;
      const schoolRanks = groups => Object.fromEntries(Object.entries(groups || {}).flatMap(([key,rows]) => {
        const row = rows.find(item => item.schoolId === schoolId);
        return row ? [[key,row]] : [];
      }));
      const recognized = new Set(members.filter(member => member.recognition && !member.withdrawn).map(member => member.uid));
      const ownIndividualRanks = Object.fromEntries(Object.entries(publication?.categoryRanks || {}).map(([key,rows]) =>
        [key,rows.filter(row => recognized.has(row.candidateId))]));
      const awards = publication?.schoolAwards?.[schoolId] || [];
      return {awards,members:members.map(({uid,category,ageBand,extraMinutes,withdrawn}) => ({uid,category,ageBand,extraMinutes,withdrawn})),
        institution:summary?.institution || null, cohortRanks:schoolRanks(publication?.cohorts),
        categoryRanks:schoolRanks(publication?.institutionalCategories), individualRanks:ownIndividualRanks};
    }
    if (action === "bind-forms") {
      can(central);
      requireThat((preparing || (stage.schoolAccess && working)) && data.equivalenceReviewed === true,"Bind two reviewed equivalent forms before opening.");
      await ownSchool();
      const category = categoryId(data.category);
      requireThat(stage.categories[category],"Category unavailable.");
      const one = id(data.slot1);
      const two = id(data.slot2);
      requireThat(one !== two,"Choose different forms.");
      const paths = [schoolExam(schoolId,one),schoolExam(schoolId,two)];
      const [first,second,paperOne,paperTwo,existing] = await Promise.all([
        ...paths.map(tx.get), ...paths.map(path => tx.get(path + "/private/paper")),
        tx.get(talentExam(root,schoolId,category))
      ]);
      requireThat(!existing && first?.status === "draft" && second?.status === "draft" && !first.talent && !second.talent &&
        first.bankId !== second.bankId && first.minutes === second.minutes && first.questionCount === second.questionCount &&
        [first,second].every(exam => exam.opensAt >= stage.opensAt && (!stage.schoolAccess || exam.opensAt > at) && exam.closesAt <= stage.closesAt &&
          stage.categories[category].classes.includes(exam.classLevel.toLowerCase())),"Use two unbound drafts inside the stage window with matching duration and question count.");
      requireThat([paperOne,paperTwo].every(paper => paper?.questions?.length &&
        paper.questions.every(q => q.type !== "theory" && DOMAINS.includes(q.domain))) &&
        JSON.stringify(paperOne.questions.map(q => q.question).sort()) !== JSON.stringify(paperTwo.questions.map(q => q.question).sort()),
        "Use distinct objective papers with valid cognitive domains.");
      const blueprint = paper => Object.fromEntries(DOMAINS.map(domain => [domain,
        paper.questions.filter(q => q.domain === domain).reduce((sum,q) => sum+q.points,0)]));
      requireThat(first.questionCount === paperOne.questions.length && second.questionCount === paperTwo.questions.length &&
        JSON.stringify(blueprint(paperOne)) === JSON.stringify(blueprint(paperTwo)),
        "Use full forms with matching maximum scores per cognitive domain.");
      tx.set(talentExam(root,schoolId,category),{slot1:one,slot2:two,equivalenceRef:text(data.equivalenceRef,160,5)});
      paths.forEach((path,index) => tx.patch(path,{talent:{editionId,stageId,category,slot:index+1,schoolAccess:stage.schoolAccess === true,...(stage.controlledNational?{controlledNational:true}:{})}}));
      audit(tx,root,"forms_bound",{schoolId,category});
      return {ok:true};
    }
    if (action === "venue") {
      can(central && stage.controlledNational);
      await ownSchool();
      const venueId=id(data.venueId);
      requireThat(["school-ict","mobile-lab","partner-ict"].includes(data.kind) && typeof data.active==="boolean",
        "Choose an approved on-site school ICT lab, mobile lab or partner ICT centre.",400);
      const path=root+"/venues/"+venueId;
      const previous=await tx.get(path);
      requireThat(!previous || previous.schoolId===schoolId,"A venue belongs to its approved school.",403);
      tx.set(path,{schoolId,kind:data.kind,label:text(data.label,120),approvalRef:text(data.approvalRef,160,5),active:data.active});
      audit(tx,root,"venue_authorization",{schoolId,venueId,active:data.active});
      return {ok:true};
    }
    if (action === "device") {
      can(central || (admin && !stage.controlledNational));
      await ownSchool();
      requireThat(typeof data.active === "boolean","Choose a device status.",400);
      const deviceId = id(data.deviceId);
      const invigilator = id(data.invigilator);
      const profile = await tx.get("users/" + invigilator);
      can(eligibleStaff(profile) && profile.schoolId === schoolId);
      if ((stage.schoolAccess || stage.controlledNational) && data.active) {
        const appointment = await tx.get(invigilatorPath(root,invigilator));
        can(appointment?.active === true && appointment.schoolId === schoolId);
      }
      const path = root + "/devices/" + deviceId;
      const existing = await tx.get(path);
      can(!existing || existing.schoolId === schoolId);
      let venueId=null;
      if(stage.controlledNational && data.active){
        venueId=id(data.venueId);
        const venue=await tx.get(root+"/venues/"+venueId);
        can(venue?.schoolId===schoolId && venue.active===true);
      }
      tx.set(path,{schoolId,active:data.active,invigilator,...(venueId?{venueId}:{})});
      audit(tx,root,"supervision_device",{schoolId,deviceId});
      return {ok:true};
    }
    if (action === "admit") {
      can(eligibleStaff(actor));
      requireThat(working,"The stage is not open.");
      await ownSchool();
      const target = id(data.candidateId);
      const slot = integer(data.slot,1,2);
      const deviceId = id(data.deviceId);
      const [existing,device] = await Promise.all([getMember(target),tx.get(root + "/devices/" + deviceId)]);
      let member = existing;
      if (stage.schoolAccess) {
        const appointment = await tx.get(invigilatorPath(root,uid));
        can(appointment?.active === true && appointment.schoolId === schoolId);
        const learner = await verifiedCandidate(tx.get,target,schoolId,digest,normalizeRegistration);
        const category = rosterCategory(stage,learner.classLevel);
        can(category && (!existing || (existing.schoolId === schoolId && !existing.withdrawn)));
        if (!existing) {
          can(data.guardianOrAdultPermission === true && data.participantAssent === true && data.consentVersion === stage.consentVersion);
          requireThat(stage.categories[category].ageBands.includes(data.ageBand),"Verify the candidate’s approved age band.",400);
          member = {uid:target,schoolId,category,ageBand:data.ageBand,consentVersion:stage.consentVersion,
            extraMinutes:integer(data.extraMinutes ?? 0,0,60),recognition:false,withdrawn:false};
        } else can(existing.category === category && existing.consentVersion === stage.consentVersion);
      }
      if(stage.controlledNational){
        const [appointment,venue]=await Promise.all([tx.get(invigilatorPath(root,uid)),device?.venueId?tx.get(root+"/venues/"+device.venueId):null]);
        can(appointment?.active===true && appointment.schoolId===schoolId && venue?.active===true && venue.schoolId===schoolId &&
          data.identityChecked===true && data.physicallySupervised===true);
      }
      can(member?.schoolId === schoolId && !member.withdrawn && device?.schoolId === schoolId &&
        device?.invigilator === uid && device.active === true && data.physicallySupervised === true);
      const forms = await tx.get(talentExam(root,schoolId,member.category));
      requireThat(forms?.["slot" + slot],"No equivalent form is assigned.");
      const examId = forms["slot" + slot];
      const [exam,prior,alternative] = await Promise.all([tx.get(schoolExam(schoolId,examId)),tx.get(schoolExam(schoolId,examId) + "/attempts/" + target),
        stage.controlledNational && forms["slot"+(slot===1?2:1)]?tx.get(schoolExam(schoolId,forms["slot"+(slot===1?2:1)])+"/attempts/"+target):null]);
      requireThat(!alternative,"Only one official examination sitting per controlled national round is permitted.");
      requireThat(exam?.status === "scheduled" && at >= exam.opensAt && at < exam.closesAt && !prior,
        "This attempt is unavailable. Resume an existing session in Exams.");
      const key = crypto.randomUUID();
      const path = admissionPath(root,target,slot);
      const expiresAt=Math.min(at+5*60000,exam.closesAt), admissionDigest=await digest(path + ":" + key);
      const seatPath=stage.controlledNational?await availableDesk(tx,root,deviceId,schoolId,target,slot,at):null;
      // The reservation and candidate-specific admission are committed together.
      // A pending code for the same learner may be renewed, but a second learner
      // cannot use a registered desk until the earlier sitting finishes or an unused lease expires.
      if (!existing && stage.schoolAccess) {
        const path=root+"/delegations/"+schoolId;
        const roster=await tx.get(path);
        tx.set(path,{members:[...new Set([...(roster?.members??[]),target])],categories:[...new Set([...(roster?.categories??[]),member.category])],schoolAccess:true});
        tx.set(participantPath(root,target),member);
        audit(tx,root,"school_candidate_consent",{schoolId,candidateId:target,consentVersion:stage.consentVersion});
      }
      if(seatPath)tx.set(seatPath,{schoolId,candidateId:target,slot,examId,digest:admissionDigest,expiresAt});
      tx.set(path,{issuedBy:uid,deviceId,examId,...(stage.controlledNational?{venueId:device.venueId}:{}),digest:admissionDigest,expiresAt,usedAt:null});
      audit(tx,root,"admission_issued",{schoolId,candidateId:target,slot,...(device.venueId?{venueId:device.venueId,deviceId}: {})});
      return {key,examId};
    }

    if (action === "group") {
      can(central);
      requireThat(!stage.controlledNational,"CBT-only competition advancement does not use observer allocations.",400);
      requireThat(preparing && stage.kind === "championship","Groups must be assigned before the championship opens.");
      const groupId = id(data.groupId);
      requireThat(Array.isArray(data.members) && data.members.length >= 2 && data.members.length <= 6,"Choose two to six candidates.");
      const members = await Promise.all(data.members.map(value => getMember(id(value))));
      requireThat(members.every(member => member && !member.withdrawn && !member.groupId) &&
        new Set(data.members).size === data.members.length &&
        new Set(members.map(row => row.schoolId)).size === members.length &&
        new Set(members.map(row => row.ageBand)).size === 1 &&
        new Set(members.map(row => row.category)).size === 1,"Use distinct schools in the same category and verified age band.");
      requireThat(!(await tx.get(root + "/groups/" + groupId)),"This group already exists.");
      const supervisor = id(data.supervisor);
      can(eligibleStaff(await tx.get("users/" + supervisor)));
      tx.set(root + "/groups/" + groupId,{members:data.members,category:members[0].category,ageBand:members[0].ageBand,
        supervisor,challengeVersion:stage.challengeVersion});
      members.forEach(member => tx.patch(participantPath(root,member.uid),{groupId}));
      audit(tx,root,"group_allocated",{groupId});
      return {ok:true};
    }
    if (["assign","observe","rubric-view","moderate"].includes(action)) {
      requireThat(!stage.controlledNational,"National advancement uses examination results only.",400);
      requireThat(stage.kind === "championship","Observation rubrics apply to championship stages.");
      requireThat(["team","collaboration"].includes(data.kind),"Choose the published rubric.",400);
      const kind = data.kind;
      const target = id(data.target);
      const record = scorePath(root,kind,target);
      const existing = await tx.get(record);
      if (action === "assign") {
        can(central);
        requireThat(preparing && !existing,"Reviewer assignments are locked before opening.");
        const subject = kind === "team" ? {schoolId:target} : await getMember(target);
        requireThat(subject?.schoolId,"Unknown assessment target.",404);
        const group = subject.groupId ? await tx.get(root + "/groups/" + subject.groupId) : null;
        const groupMembers = group ? await Promise.all(group.members.map(getMember)) : [];
        if (kind === "collaboration") requireThat(group,"Assign the supervised group first.");
        const conflictSchools = [...new Set([subject.schoolId,...groupMembers.map(member => member.schoolId)])];
        const reviewers = Array.isArray(data.observers) ? [...data.observers.map(id),id(data.moderator)] : [];
        requireThat(reviewers.length === 3 && new Set(reviewers).size === 3,"Assign two observers and an independent moderator.");
        const profiles = await Promise.all(reviewers.map(reviewer => tx.get("users/" + reviewer)));
        can(profiles.every(profile => eligibleStaff(profile) && profile.schoolId && !conflictSchools.includes(profile.schoolId)));
        tx.set(record,{kind,target,schoolId:subject.schoolId,conflictSchools,observers:reviewers.slice(0,2),
          moderator:reviewers[2],rubricVersion:stage.rubricVersion});
        reviewers.forEach((reviewer,index) => tx.set(root + "/reviewers/" + reviewer + "/assignments/" + kind + "~" + target,
          {kind,target,role:index === 2 ? "moderator" : "observer"}));
        audit(tx,root,"reviewers_assigned",{kind,target});
        return {ok:true};
      }
      can(existing && (existing.observers.includes(uid) || existing.moderator === uid) &&
        eligibleStaff(actor) && !existing.conflictSchools.includes(actor.schoolId));
      const prior = await tx.get(record + "/observations/" + uid);
      const criteria = kind === "team" ? TEAM : COLLABORATION;
      if (action === "rubric-view") {
        const reviews = existing.moderator === uid && assessing ? await Promise.all(existing.observers.map(observer =>
          tx.get(record + "/observations/" + observer))) : [];
        return {kind,target,criteria,anchors:ANCHORS,challenge:kind === "team" ? stage.teamBrief : stage.mixedBrief,
          prior:prior ? {scores:prior.scores,evidence:prior.evidence,revision:prior.revision,final:prior.final} : null,
          reviews:reviews.filter(row => row?.final).map(row => ({scores:row.scores,evidence:row.evidence}))};
      }
      can(data.noConflict === true);
      if (action === "observe") {
        can(existing.observers.includes(uid));
        requireThat(working,"Observations can be recorded only while the stage is open.");
        if (prior && prior.operationId === data.operationId) return {final:prior.final,revision:prior.revision};
        requireThat(!prior?.final && (prior?.revision ?? 0) === data.revision,"This observation has been finalized or changed.");
        const revision = (prior?.revision ?? 0)+1;
        const final = data.final === true;
        tx.set(record + "/observations/" + uid,{scores:validateRubric(kind,data.scores),revision,final,
          evidence:text(data.evidence,800),operationId:id(data.operationId),at});
        if (final) audit(tx,root,"observation_finalized",{kind,target});
        return {revision,final};
      }
      can(existing.moderator === uid);
      requireThat(stage.status === "closed","Moderation must precede score review.");
      const submitted = await Promise.all(existing.observers.map(observer => tx.get(record + "/observations/" + observer)));
      requireThat(submitted.every(row => row?.final),"Two independent completed observations are required.");
      const schoolReview = await tx.get(tallyPath(existing.schoolId));
      requireThat(!schoolReview?.sealed,"This school’s scores are already sealed.");
      const rationale = text(data.rationale,800,4);
      const result = moderation(kind,submitted[0].scores,submitted[1].scores,data.scores,rationale);
      const decisionPath = record + "/decisions/official";
      requireThat(!(await tx.get(decisionPath)),"Moderation is already recorded.");
      tx.set(decisionPath,{...result,rationale,moderator:uid,at});
      audit(tx,root,"score_moderated",{kind,target});
      return {percent:result.percent};
    }
    if (action === "seal-school") {
      can(central);
      requireThat(stage.status === "closed","Seal results after the stage closes.");
      await ownSchool();
      const previous = await tx.get(tallyPath(schoolId));
      requireThat(!previous,"This school has already been reviewed.");
      const delegation = await tx.get(root + "/delegations/" + schoolId);
      requireThat(delegation,"The school has no delegation.");
      const team = stage.kind === "championship" && !stage.controlledNational ?
        await tx.get(scorePath(root,"team",schoolId) + "/decisions/official") : null;
      const candidates = await Promise.all(delegation.members.map(async target => {
        const member = await getMember(target);
        if (member.withdrawn) return null;
        const forms = await tx.get(talentExam(root,schoolId,member.category));
        requireThat(forms?.slot1 && forms.slot2,"Bind both reviewed CBT forms before sealing results.");
        const [first,second,collaboration] = await Promise.all([
          tx.get(schoolExam(schoolId,forms.slot1) + "/attempts/" + target),
          tx.get(schoolExam(schoolId,forms.slot2) + "/attempts/" + target),
          stage.kind === "championship" && !stage.controlledNational ? tx.get(scorePath(root,"collaboration",target) + "/decisions/official") : null
        ]);
        requireThat(![first,second].some(row => row?.status === "in_progress"),"Collect expired CBT attempts before sealing results.");
        requireThat(!stage.controlledNational || !(first && second),
          "Multiple examination sittings require independent formal review before sealing a controlled national round.");
        return {uid:target,category:member.category,...candidateScores([first,second],team?.percent ?? null,
          collaboration?.percent ?? null,stage.weights,(stage.kind === "qualifier" || stage.controlledNational)), recognition:member.recognition};
      }));
      const included = candidates.filter(Boolean);
      if (included.some(row => row.composite === null)) {
        requireThat(data.incompleteReviewed === true,"Review incomplete candidates before sealing their private evidence.");
      }
      const institution = institutionalScore(included,delegation.categories);
      tx.set(tallyPath(schoolId),{sealed:true,schoolId, candidates:included,institution,team:team?.percent ?? null,pendingAppeals:0,pendingCorrections:0,hold:false});
      included.forEach(row => tx.set(reportPath(row.uid),{
        category:row.category,schoolId,cognitive:row.cognitive,domains:row.domains,validAttempts:row.validAttempts,
        composite:row.composite,team:row.team,collaboration:row.collaboration,recognition:row.recognition,
        rubricVersion:stage.rubricVersion,weights:stage.weights,reviewedAt:at
      }));
      audit(tx,root,"school_scores_sealed",{schoolId,count:included.length});
      return {institution,candidates:included.length};
    }

    const targeted = ["passport","appeal","resolve-appeal","correct-collaboration","withdraw","set-goal","referral","review-referral"];
    if (!targeted.includes(action)) fail(404,"Programme endpoint not found.");
    const target = role === "student" ? uid : id(data.candidateId);
    const member = await getMember(target);
    requireThat(member,"Candidate not found.",404);
    const candidateSchool = member.schoolId;
    if (role === "parent") {
      const [link,student] = await Promise.all([
        tx.get("parentStudentLinks/" + await digest(uid + ":" + target)),
        tx.get("users/" + target)
      ]);
      can(actor.schoolId === candidateSchool && actor.schoolVerificationStatus === "verified" &&
        isApprovedProfile(student) && student.role === "student" && student.schoolId === candidateSchool &&
        link?.status === "approved" && link.parentId === uid && link.studentId === target);
    } else if (role === "student") {
      can(actor.schoolId === candidateSchool);
    } else if (!central) can(admin && candidateSchool === schoolId);
    const selfOrGuardian = ["student","parent"].includes(role);
    if (action !== "withdraw") {
      can(!member.withdrawn && member.consentVersion === stage.consentVersion);
      await activeSchool(tx.get,editionId,root,candidateSchool);
    }
    const reviews = await tx.get(tallyPath(candidateSchool));
    if (action === "withdraw") {
      can(selfOrGuardian || (!stage.controlledNational && admin && candidateSchool === schoolId));
      if (member.withdrawn) return {withdrawn:true};
      tx.patch(participantPath(root,target),{withdrawn:true,recognition:false});
      if (reviews && stage.status !== "released") tx.patch(tallyPath(candidateSchool),{hold:true});
      audit(tx,root,"candidate_withdrawn",{candidateId:target});
      return {withdrawn:true};
    }
    if (action === "set-goal") {
      can(role === "student");
      tx.set(root + "/goals/" + target,{goal:text(data.goal,400),updatedAt:at});
      return {saved:true};
    }
    if (action === "passport") {
      can(selfOrGuardian);
      const group = member.groupId ? await tx.get(root + "/groups/" + member.groupId) : null;
      const report = ["reviewed","released"].includes(stage.status) ? await tx.get(reportPath(target)) : null;
      const forms = await tx.get(talentExam(root,candidateSchool,member.category));
      const goal = await tx.get(root + "/goals/" + target);
      const appeal = await tx.get(root + "/appeals/" + target);
      const referral = await tx.get(root + "/referrals/" + target);
      const publication = stage.status === "released" ? await tx.get(root + "/publication/official") : null;
      const rank = publication?.categoryRanks[member.category]?.find(row => row.candidateId === target)?.rank ?? null;
      const awards = publication?.individualAwards?.[target] || [];
      const groupStage = group && stage.status === "open";
      return {category:member.category,extraMinutes:member.extraMinutes,
        forms:[forms?.slot1,forms?.slot2].filter(Boolean),
        ...(stage.status === "open" && stage.kind === "championship" ? {teamBrief:stage.teamBrief} : {}),
        group:groupStage ? {id:member.groupId,brief:stage.mixedBrief} : null,
        result:report ? {...report,rank,awards:member.recognition ? awards : []} : null,
        goal:role === "student" ? goal?.goal || "" : "",appeal:appeal ? {status:appeal.status,decision:appeal.decision || ""} : null,
        referralPermitted:role === "parent" || (role === "student" && member.ageBand === "adult"),
        referral:referral ? {status:referral.status} : null};
    }
    if (action === "referral") {
      can(role === "parent" || (role === "student" && member.ageBand === "adult"));
      requireThat(data.permission === true,"Record permission to send the private nomination.");
      requireThat(["reviewed","released"].includes(stage.status),"Referral follows the reviewed results.");
      const path = root + "/referrals/" + target;
      requireThat(!(await tx.get(path)),"A nomination already exists.");
      tx.set(path,{candidateId:target,schoolId:candidateSchool,status:"pending",
        evidence:text(data.evidence,800),permissionBy:uid,submittedAt:at});
      audit(tx,root,"talent_referral_requested",{candidateId:target});
      return {status:"pending"};
    }
    if (action === "review-referral") {
      can(central);
      const path = root + "/referrals/" + target;
      const referral = await tx.get(path);
      requireThat(referral?.status === "pending","Review a pending nomination.");
      requireThat(["follow-up","closed"].includes(data.decision),"Choose a manual referral outcome.",400);
      tx.patch(path,{status:data.decision,reviewer:uid,reason:text(data.reason,600),reviewedAt:at});
      audit(tx,root,"talent_referral_reviewed",{candidateId:target});
      return {status:data.decision};
    }
    const path = root + "/appeals/" + target;
    const appeal = await tx.get(path);
    if (action === "appeal") {
      can(selfOrGuardian);
      requireThat(stage.status === "reviewed" && at < stage.appealUntil && reviews?.sealed && !appeal,
        "There is no open appeal window for this result, or an appeal already exists.");
      tx.set(path,{schoolId:candidateSchool,candidateId:target,status:"pending",by:uid,
        reason:text(data.reason,900,8),submittedAt:at});
      tx.patch(tallyPath(candidateSchool),{pendingAppeals:reviews.pendingAppeals+1});
      audit(tx,root,"appeal_opened",{candidateId:target});
      return {status:"pending"};
    }
    can(central && data.noConflict === true);
    if (action === "correct-collaboration") {
      requireThat(!stage.controlledNational,"A CBT-only score cannot be changed through a collaboration rubric.",403);
      requireThat(stage.status === "reviewed" && stage.kind === "championship" && appeal?.status === "upheld" &&
        reviews?.pendingCorrections > 0,"A sustained collaboration appeal is required.");
      const official = await tx.get(scorePath(root,"collaboration",target));
      can(uid !== appeal.reviewer && uid !== appeal.by && uid !== official?.moderator &&
        !official?.observers?.includes(uid) && actor.schoolId !== candidateSchool);
      const original = await tx.get(reportPath(target));
      requireThat(original,"The candidate has no signed score snapshot.");
      const scores = validateRubric("collaboration",data.scores,true);
      const collaboration = 100 * Object.values(scores).reduce((sum,n) => sum+n,0)/(COLLABORATION.length*4);
      const composite = Number.isFinite(original.cognitive) && Number.isFinite(original.team) ?
        (original.cognitive*stage.weights.cbt + original.team*stage.weights.team + collaboration*stage.weights.collaboration)/100 : null;
      const corrected = {...original,collaboration,composite,correctedAt:at};
      const candidates = reviews.candidates.map(row => row.uid === target ? {...row,collaboration,composite} : row);
      const categories = Object.keys(reviews.institution.categories);
      tx.set(reportPath(target) + "/revisions/" + crypto.randomUUID(),{original,scores,reason:text(data.reason,900,12),reviewer:uid,at});
      tx.set(reportPath(target),corrected);
      tx.patch(tallyPath(candidateSchool),{candidates,institution:institutionalScore(candidates,categories),
        pendingCorrections:reviews.pendingCorrections-1});
      tx.patch(path,{status:"corrected",correctedBy:uid,correctedAt:at});
      audit(tx,root,"appeal_correction",{candidateId:target});
      return {status:"corrected"};
    }
    requireThat(stage.status === "reviewed" && appeal?.status === "pending" && reviews?.pendingAppeals > 0,
      "Review a pending appeal.");
    can(uid !== appeal.by && actor.schoolId !== candidateSchool);
    requireThat(["dismissed","upheld"].includes(data.outcome),"Choose an appeal outcome.",400);
    tx.patch(path,{status:data.outcome,decision:text(data.decision,900,8),reviewer:uid,resolvedAt:at});
    tx.patch(tallyPath(candidateSchool),{pendingAppeals:reviews.pendingAppeals-1,
      pendingCorrections:(reviews.pendingCorrections ?? 0) + (data.outcome === "upheld" ? 1 : 0)});
    audit(tx,root,"appeal_resolved",{candidateId:target,decision:data.outcome});
    return {status:data.outcome};
  });
}

