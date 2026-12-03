// Pure policy helpers. Integration must use trusted released results and verified geography.
export const LEVELS=Object.freeze(["school","lga","state","regional","national"]);
const fail=message=>{throw Object.assign(new Error(message),{status:400});};
export function validateProgression({level,previousLevel,category,quota,approvalRef}){
 if(!LEVELS.includes(level)||!["foundation","junior","senior"].includes(category))fail("Invalid competition scope.");
 if(category==="foundation"&&level!=="school")fail("Foundation remains school-only.");
 const index=LEVELS.indexOf(level);
 if(index===0){if(previousLevel!=null)fail("School stage cannot have a predecessor.");return;}
 if(previousLevel!==LEVELS[index-1])fail("Use the immediately preceding competition level.");
 if(!Number.isSafeInteger(quota)||quota<1||quota>100)fail("An approved qualification quota is required.");
 if(typeof approvalRef!=="string"||approvalRef.trim().length<5||approvalRef.length>160)fail("An approved progression policy reference is required.");
}
export function selectQualifiers(rows,{quota,minimumComposite}){
 if(!Number.isSafeInteger(quota)||quota<1||quota>100||!Number.isFinite(minimumComposite)||minimumComposite<0||minimumComposite>100)fail("Invalid qualification policy.");
 if(!Array.isArray(rows))fail("Invalid results.");
 const seen=new Set();
 for(const row of rows){
  if(typeof row?.candidateId!=="string"||!row.candidateId||seen.has(row.candidateId))fail("Invalid or duplicate candidate.");
  seen.add(row.candidateId);
  if(row.score!==null&&(!Number.isFinite(row.score)||row.score<0||row.score>100))fail("Invalid score.");
 }
 const eligible=rows.filter(r=>r.score!==null&&r.score>=minimumComposite).sort((a,b)=>b.score-a.score);
 if(eligible.length<quota)return {status:"insufficient",candidates:[]};
 if(eligible[quota-1].score===eligible[quota]?.score)return {status:"tied",candidates:[]};
 return {status:"qualified",candidates:eligible.slice(0,quota).map(r=>r.candidateId)};
}
