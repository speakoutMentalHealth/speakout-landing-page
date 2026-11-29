import assert from "node:assert/strict";
import test from "node:test";
import {examsRoute} from "../workers/platform-api/src/exams.js";
import {talentRoute} from "../workers/platform-api/src/talent.js";
import {base,digest,memoryStore} from "./exams-fixture.mjs";
import {COLLABORATION,DEFAULT_WEIGHTS,TEAM,candidateScores,institutionalScore,moderation,ranks} from "../workers/platform-api/src/talent-scoring.js";

const editionId = "synthetic";
const stageId = "championship";
const root = "talentEditions/" + editionId + "/stages/" + stageId;
const opensAt = base+60000, closesAt = opensAt+240000, appealUntil = closesAt+60000;
const normalizeRegistration = value => String(value || "").trim().toUpperCase();
const marks = (keys,n) => Object.fromEntries(keys.map(key => [key,n]));
const scope = {editionId,stageId};
const config = {
  title:"Synthetic championship",kind:"championship",opensAt,closesAt,appealUntil,minimumComposite:0,
  teamBrief:"Build a model together",mixedBrief:"Design an inclusive classroom tool",
  consentVersion:"notice-v1",rulesRef:"reviewed-rules-01",challengeVersion:"challenge-v1",
  categories:{
    junior:{classes:["Primary 5"],ageBands:["child"]},
    intermediate:{classes:["JSS 2"],ageBands:["early-teen"]},
    senior:{classes:["SS 2"],ageBands:["older-teen"]}
  }
};

async function fixture() {
  const store = memoryStore();
  let clock = base;
  const {set,get} = store;
  const add = async (uid,role,schoolId) => set("users/" + uid,{role,schoolId,status:"approved",schoolVerificationStatus:"verified"});
  for (const [uid,role,schoolId] of [
    ["central","super_admin",""],["admin","school_admin","a"],["admin-b","school_admin","b"],
    ["teacher","teacher","a"],["foreign","school_admin","z"],["observer","teacher","c"],
    ["observer2","teacher","d"],["moderator","teacher","e"],["guardian","parent","a"]
  ]) await add(uid,role,schoolId);
  for (const s of ["a","b","z"]) await set("schools/" + s,{status:"approved"});
  async function candidate(uid,schoolId,classLevel) {
    await add(uid,"student",schoolId);
    await set("users/" + uid,{...await get("users/" + uid),registrationNumber:uid});
    await set("schoolStudentRoster/" + await digest(schoolId + ":" + normalizeRegistration(uid)),{
      schoolId,classLevel,linkedUserId:uid,status:"active",linkedUserStatus:"approved"
    });
  }
  const params = async uid => ({...store,user:{uid,profile:await get("users/" + uid)},digest,normalizeRegistration,now:() => clock});
  const run = async (uid,action,data = {}) => talentRoute({...await params(uid),action,data:{...scope,...data}});
  const exam = async (uid,action,data = {}) => examsRoute({
    ...await params(uid),action,data,academyAnswerIndex:row => row.answer,talentEnabled:true
  });
  await run("central","edition",{title:"Synthetic edition",active:true,approvalRef:"pilot-approval"});
  for (const [level,locationId,parent] of [["zone","zone",""],["state","state","zone"],["lga","lga","state"]]) {
    await run("central","location",{level,locationId,parent,label:level,active:true,sourceRef:"verified-fixture"});
  }
  await run("central","configure-stage",config);
  for (const schoolId of ["a","b"]) await run("central","activate-school",{schoolId,active:true,locations:["zone","state","lga"]});
  return {...store,run,exam,candidate,advance:ms => {clock=ms;}};
}

const nomination = (uid,category = "junior",ageBand = "child") => ({
  uid,category,ageBand,extraMinutes:1,guardianOrAdultPermission:true,participantAssent:true,consentVersion:"notice-v1",recognition:true
});

async function junior(f, school, admin) {
  for (const id of [school+"1",school+"2"]) await f.candidate(id,school,"Primary 5");
  await f.run(admin,"delegation",{members:[nomination(school+"1"),nomination(school+"2")]});
}

test("2, 4 and 6 candidate delegations require pairs, roster scope and current consent", async () => {
  for (const size of [2,4,6]) {
    const f = await fixture();
    const students = [["junior","child","Primary 5"],["intermediate","early-teen","JSS 2"],["senior","older-teen","SS 2"]];
    const members = [];
    for (let i=0;i<size;i++) {
      const [category,band,level] = students[Math.floor(i/2)];
      const uid = "candidate"+i;
      await f.candidate(uid,"a",level);
      members.push(nomination(uid,category,band));
    }
    await assert.rejects(f.run("admin","delegation",{members:[{...members[0],participantAssent:false},...members.slice(1)]}),{status:400});
    assert.equal((await f.run("admin","delegation",{members})).members.length,size);
    await assert.rejects(f.run("foreign","school-view",{schoolId:"a"}),{status:403});
    await assert.rejects(f.run("admin-b","delegation",{members:members.slice(0,2)}),{status:403});
  }
});

test("CBT requires active ancestry and candidate-specific admission, reuses attempts and applies approved time",async () => {
  const f = await fixture();
  await junior(f,"a","admin");
  for (const suffix of ["one","two"]) {
    await f.exam("teacher","import-bank",{bankId:"bank-"+suffix,title:"Synthetic form",questions:[
      {domain:"abstract",question:"Question "+suffix,options:["one","two"],answer:1}
    ]});
    await f.exam("teacher","create",{examId:suffix,bankId:"bank-"+suffix,title:"Form "+suffix,classLevel:"Primary 5",
      opensAt,closesAt,minutes:1,count:1});
  }
  await f.run("central","bind-forms",{schoolId:"a",category:"junior",slot1:"one",slot2:"two",
    equivalenceReviewed:true,equivalenceRef:"test specialist review"});
  assert.equal((await f.exam("admin","approve",{examId:"one"})).key,undefined);
  await f.exam("admin","approve",{examId:"two"});
  await f.run("admin","device",{deviceId:"desk1",invigilator:"teacher",active:true});
  await f.run("central","advance",{to:"scheduled"});
  f.advance(opensAt);
  await f.run("central","advance",{to:"open"});
  const code = await f.run("teacher","admit",{candidateId:"a1",deviceId:"desk1",slot:1,physicallySupervised:true});
  await assert.rejects(f.exam("a2","start",{examId:"one",key:code.key}),{status:403});
  await f.run("central","location",{level:"lga",locationId:"lga",parent:"state",label:"lga",sourceRef:"fixture records",active:false});
  await assert.rejects(f.exam("a1","start",{examId:"one",key:code.key}),{status:403});
  await f.run("central","location",{level:"lga",locationId:"lga",parent:"state",label:"lga",sourceRef:"fixture records",active:true});
  const [start,retry] = await Promise.all([
    f.exam("a1","start",{examId:"one",key:code.key}),f.exam("a1","start",{examId:"one",key:code.key})
  ]);
  assert.equal(start.deadline,opensAt+120000);
  assert.deepEqual(start,retry);
  assert.equal(start.questions[0].correct,undefined);
  const second = await f.run("teacher","admit",{candidateId:"a1",deviceId:"desk1",slot:2,physicallySupervised:true});
  await assert.rejects(f.exam("a1","start",{examId:"two",key:second.key}),{status:409});
  await f.exam("a1","submit",{examId:"one",revision:0,answers:{0:1}});
  await f.exam("a1","start",{examId:"two",key:second.key});
  assert.equal((await f.get("examSchools/a/exams/one/attempts/a1")).domainScores.abstract.points,1);
  await assert.rejects(f.exam("admin","release-result",{examId:"one",studentId:"a1"}),{status:403});
});

test("mixed groups enforce compatible age and independent conflict-scoped moderation",async () => {
  const f = await fixture();
  await junior(f,"a","admin");
  await junior(f,"b","admin-b");
  const group = {groupId:"group1",supervisor:"teacher",members:["a1","a2"]};
  await assert.rejects(f.run("central","group",group),{status:409});
  await f.run("central","group",{...group,members:["a1","b1"]});
  await assert.rejects(f.run("central","group",{...group,groupId:"second",members:["a1","b2"]}),{status:409});
  const assignment = {kind:"collaboration",target:"a1",observers:["observer","observer2"],moderator:"moderator"};
  await assert.rejects(f.run("central","assign",{...assignment,observers:["teacher","observer2"]}),{status:403});
  await f.run("central","assign",assignment);
  await f.run("central","advance",{to:"scheduled"});
  f.advance(opensAt);
  await f.run("central","advance",{to:"open"});
  const observation = {kind:"collaboration",target:"a1",revision:0,final:true,noConflict:true,operationId:"synthetic",
    scores:marks(COLLABORATION,4),evidence:"Shared speaking time with peers."};
  await assert.rejects(f.run("teacher","observe",observation),{status:403});
  await f.run("observer","observe",observation);
  assert.equal((await f.run("observer2","rubric-view",assignment)).reviews.length,0);
  await f.run("observer2","observe",{...observation,scores:marks(COLLABORATION,2)});
  f.advance(closesAt);
  await f.run("central","advance",{to:"closed"});
  await assert.rejects(f.run("observer","moderate",{...observation,rationale:"Evidence review."}),{status:403});
  await assert.rejects(f.run("moderator","moderate",{...observation,rationale:"Short"}),{status:400});
  assert.equal((await f.run("moderator","moderate",{...observation,scores:marks(COLLABORATION,3),
    rationale:"Reviewed opportunities and reconciled observation differences."})).percent,75);
});

test("separate cognitive evidence, missing observations, equivalent category coverage and joint ties",() => {
  const best = {status:"graded",total:80,maximum:100,domainScores:{abstract:{points:8,maximum:10}}};
  const score = candidateScores([best,{status:"graded",total:70,maximum:100}],40,50,DEFAULT_WEIGHTS);
  assert.equal(score.composite,62);
  assert.equal(candidateScores([best],null,50,DEFAULT_WEIGHTS).cognitive,80);
  assert.equal(candidateScores([best],null,50,DEFAULT_WEIGHTS).composite,null);
  assert.equal(candidateScores([best],null,null,DEFAULT_WEIGHTS,true).composite,80);
  assert.throws(() => moderation("team",marks(TEAM,null),marks(TEAM,null),marks(TEAM,0),"No observation evidence"),{status:409});
  for (const categories of [["junior"],["junior","intermediate"],["junior","intermediate","senior"]]) {
    const rows = categories.flatMap(category => [{category,composite:90},{category,composite:70}]);
    assert.equal(institutionalScore(rows,categories).overall,80);
  }
  assert.equal(institutionalScore([{category:"junior",composite:80},{category:"junior",composite:null}],["junior"]).overall,null);
  assert.deepEqual(ranks([{score:89},{score:89},{score:85}],"score").map(row => row.rank),[1,1,3]);
});

test("passport access follows guardian link, appeals pause release, and withdrawn candidates lose access",async () => {
  const f = await fixture();
  await junior(f,"a","admin");
  await assert.rejects(f.run("guardian","passport",{candidateId:"a1"}),{status:403});
  const link = "parentStudentLinks/" + await digest("guardian:a1");
  await f.set(link,{status:"approved",parentId:"guardian",studentId:"a1"});
  assert.equal((await f.run("guardian","passport",{candidateId:"a1"})).category,"junior");
  await f.set(root,{...await f.get(root),status:"reviewed"});
  await f.set(root+"/schoolReviews/a",{sealed:true,pendingAppeals:0,hold:false});
  f.advance(closesAt);
  await f.run("guardian","appeal",{candidateId:"a1",reason:"Please verify this score."});
  assert.equal((await f.get(root+"/schoolReviews/a")).pendingAppeals,1);
  await f.run("central","resolve-appeal",{candidateId:"a1",noConflict:true,outcome:"upheld",decision:"Correction requires review."});
  assert.equal((await f.get(root+"/schoolReviews/a")).pendingCorrections,1);
  await f.set(link,{status:"revoked",parentId:"guardian",studentId:"a1"});
  await assert.rejects(f.run("guardian","passport",{candidateId:"a1"}),{status:403});
  await f.run("a1","withdraw");
  await assert.rejects(f.run("a1","passport"),{status:403});
});

test("reviewed scores publish scoped awards only after the appeal window and preserve independent scores",async () => {
  const f = await fixture();
  await junior(f,"a","admin");
  await junior(f,"b","admin-b");
  await f.run("central","advance",{to:"scheduled"});
  f.advance(opensAt);
  await f.run("central","advance",{to:"open"});
  for (const schoolId of ["a","b"]) {
    await f.set(root + "/forms/" + schoolId + "~junior",{slot1:"one",slot2:"two"});
    await f.set(root + "/assessments/team~" + schoolId + "/decisions/official",{percent:60});
    for (const index of [1,2]) {
      const target = schoolId+index;
      const score = schoolId === "a" ? 90 : 70;
      await f.set("examSchools/" + schoolId + "/exams/one/attempts/" + target,{
        status:"graded",total:score,maximum:100,domainScores:{creative:{points:score,maximum:100}}
      });
      await f.set(root + "/assessments/collaboration~" + target + "/decisions/official",{percent:80});
    }
  }
  f.advance(closesAt);
  await f.run("central","advance",{to:"closed"});
  for (const schoolId of ["a","b"]) await f.run("central","seal-school",{schoolId});
  assert.equal((await f.run("a1","passport")).result,null);
  await f.run("central","advance",{to:"reviewed"});
  const provisional = await f.run("a1","passport");
  assert.equal(provisional.result.cognitive,90);
  assert.equal(provisional.result.composite,79);
  assert.deepEqual(provisional.result.awards,[]);
  await assert.rejects(f.run("central","advance",{to:"released"}),{status:409});
  f.advance(appealUntil);
  await f.run("central","advance",{to:"released"});
  assert.deepEqual((await f.run("admin","school-view")).cohortRanks.junior,{schoolId:"a",cohort:"junior",overall:79,rank:1});
  assert.equal((await f.run("admin-b","school-view",{schoolId:"a"})).cohortRanks.junior.schoolId,"b");
  assert.ok((await f.run("a1","passport")).result.awards.includes("Category champion"));
  assert.equal((await f.run("a2","passport")).result.rank,1);
});
