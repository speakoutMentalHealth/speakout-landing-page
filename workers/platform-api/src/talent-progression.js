/** National round advancement. No fallback guesses, substitutions, public candidate IDs, or implicit quotas. */
import {talentError as fail} from "./talent-scoring.js";
import {talentId as id} from "./talent-access.js";

const levels=["lga","state","zone","national"];
const check=(ok,message,status=409)=>{if(!ok)fail(status,message);};
const ref=value=>{check(typeof value==="string"&&value.trim().length>=5&&value.length<=160,"Record the approved competition and institutional acceptance references.",400);return value.trim();};
const object=value=>value&&typeof value==="object"&&!Array.isArray(value);
export function normalizeNationalRound(value,categories,stageId){
  check(object(value)&&levels.includes(value.level),"Choose an LGA, state, regional or national round.",400);
  const level=value.level,scopeId=level==="national"?null:id(value.scopeId);
  check(level!=="national"||value.scopeId==null,"The national final has no smaller geographic scope.",400);
  check(Array.isArray(value.sourceStageIds)&&value.sourceStageIds.length>=1&&value.sourceStageIds.length<=64,"Choose one to 64 approved source stages.",400);
  const sourceStageIds=value.sourceStageIds.map(id);
  check(new Set(sourceStageIds).size===sourceStageIds.length&&!sourceStageIds.includes(stageId),"Source stages must be unique and cannot include this stage.",400);
  check(level!=="lga"||sourceStageIds.length===1,"An LGA round requires the linked school qualifier.",400);
  check(object(value.quotaByCategory)&&Object.keys(value.quotaByCategory).length===Object.keys(categories).length,"Enter the approved quota for every category.",400);
  const quotaByCategory=Object.fromEntries(Object.keys(categories).map(category=>{
    const quota=value.quotaByCategory[category];
    check(quota===2,"Every national round advances exactly two eligible candidates per category from each preceding geographic scope.",400);
    return [category,quota];
  }));
  check(value.reviewed===true,"Confirm that the competition advancement rules and institutional acceptance have been reviewed.",400);
  return {level,scopeId,sourceStageIds,quotaByCategory,approvalRef:ref(value.approvalRef),institutionalAcceptanceRef:ref(value.institutionalAcceptanceRef),reviewed:true};
}
export function schoolInNationalRound(round,locations) {
  if(!Array.isArray(locations)||locations.length!==3)return false;
  return round.level==="national"||locations[{"zone":0,"state":1,"lga":2}[round.level]]===round.scopeId;
}
/** Validate source rounds from the same edition. Enforce strict adjacent rounds, active geography and no duplicate source scope. */
export async function checkNationalSources(round,{readStage,readLocation,categories,opensAt,requireReleased=false}){
  if(round.level!=="national"){
    const scope=await readLocation(round.scopeId);
    check(scope?.active===true&&scope.level===round.level,"The round geographic scope must be active.",400);
  }
  const sources=await Promise.all(round.sourceStageIds.map(async stageId=>{
    const source=await readStage(stageId);
    check(source?.nationalPolicy===true&&source.controlledNational===true&&source.foundationSchool==null&&source.appealUntil<opensAt&&
      Object.keys(source.categories??{}).length===Object.keys(categories).length &&
      Object.entries(categories).every(([category,definition])=>{
        const earlier=source.categories?.[category];
        return earlier && JSON.stringify([...earlier.classes].sort())===JSON.stringify([...definition.classes].sort()) &&
          JSON.stringify([...earlier.ageBands].sort())===JSON.stringify([...definition.ageBands].sort());
      }),"Link controlled national source stages with identical categories and whose appeals end before this round.",400);
    if(requireReleased)check(source.status==="released","Release every approved source round before scheduling or advancing.");
    if(round.level==="lga"){
      check(source.kind==="qualifier"&&source.schoolAccess===true&&!source.nationalRound,"The LGA source must be the school qualifier.",400);
    }else{
      const previous=levels[levels.indexOf(round.level)-1];
      check(source.kind==="championship"&&source.nationalRound?.level===previous,"Advance from the immediately preceding geographic round only.",400);
      const scope=await readLocation(source.nationalRound.scopeId);
      check(scope?.active===true&&scope.level===previous&&(round.level==="national"||scope.parent===round.scopeId),"Every source must have an active child scope of this round.",400);
    }
    return {stageId,source};
  }));
  if(round.level!=="lga")check(new Set(sources.map(({source})=>source.nationalRound.scopeId)).size===sources.length,"Do not represent a geographic source twice.",400);
  return sources;
}
/** Rank already released official candidates. The cutoff uses the same two-decimal score as publication.
 * A tie, insufficient entrants or malformed evidence never commits an advancement.
 */
export function nationalCutoff(rows,quota,minimum){
  check(Array.isArray(rows)&&Number.isInteger(quota)&&quota>=1&&quota<=20&&Number.isFinite(minimum)&&minimum>=0&&minimum<=100,"Invalid released ranking evidence.");
  const ids=new Set();
  const eligible=[];
  for(const row of rows){
    check(object(row)&&typeof row.candidateId==="string"&&typeof row.schoolId==="string"&&Number.isFinite(row.score)&&row.score>=0&&row.score<=100,"Invalid released candidate ranking.");
    const candidateId=id(row.candidateId),schoolId=id(row.schoolId);
    check(!ids.has(candidateId),"Duplicate candidate in the released ranking.");ids.add(candidateId);
    if(row.score>=minimum)eligible.push({candidateId,schoolId,score:Math.round(row.score*100)});
  }
  eligible.sort((a,b)=>b.score-a.score);
  if(eligible.length<quota)return {status:"insufficient",candidates:[]};
  if(eligible[quota-1].score===eligible[quota]?.score)return {status:"tied",candidates:[]};
  return {status:"qualified",candidates:eligible.slice(0,quota)};
}
export const sealedReview=review=>review?.sealed===true&&review.hold===false&&review.pendingAppeals===0&&(review.pendingCorrections??0)===0;


/** A national medal must be uniquely determined by official examination ranks.
 * Equal scores at any medal place hold recognition for independent review. */
export function nationalPodium(rows){
  check(Array.isArray(rows),"Invalid national podium evidence.");
  const medals=["National category champion","National category runner-up","National category third place"];
  const placed=rows.filter(row=>Number.isInteger(row.rank)&&row.rank>=1&&row.rank<=3);
  const counts=new Map();
  for(const row of placed)counts.set(row.rank,(counts.get(row.rank)??0)+1);
  if([...counts.values()].some(count=>count>1))return {status:"tied",awards:[]};
  return {status:"determined",awards:placed.map(row=>({candidateId:id(row.candidateId),award:medals[row.rank-1]}))};
}
