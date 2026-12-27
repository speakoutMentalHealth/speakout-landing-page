import assert from "node:assert/strict";
import test from "node:test";
import {examsRoute} from "../workers/platform-api/src/exams.js";
import {talentRoute} from "../workers/platform-api/src/talent.js";
import {availableDesk} from "../workers/platform-api/src/talent-access.js";
import {nationalCutoff,nationalPodium} from "../workers/platform-api/src/talent-progression.js";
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

async function fixture(overrides = {}, routeOptions = {}) {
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
  const run = async (uid,action,data = {}) => talentRoute({...await params(uid),action,data:{...scope,...data},...routeOptions,
    schoolStaff:async schoolId => ({documents:(await store.list("users")).documents.filter(row => row.schoolId === schoolId)})});
  const exam = async (uid,action,data = {}) => examsRoute({
    ...await params(uid),action,data,academyAnswerIndex:row => row.answer,talentEnabled:true
  });
  await run("central","edition",{title:"Synthetic edition",active:true,approvalRef:"pilot-approval"});
  for (const [level,locationId,parent] of [["zone","zone",""],["state","state","zone"],["lga","lga","state"]]) {
    await run("central","location",{level,locationId,parent,label:level,active:true,sourceRef:"verified-fixture"});
  }
  // These fixtures exercise historical stages under their original class mappings.
  if (!overrides.foundationSchool && !overrides.nationalPolicy) await set(root,{status:"draft",schools:[]});
  await run("central","configure-stage",{...config,...overrides});
  for (const schoolId of (overrides.foundationSchool ? [overrides.foundationSchool] : ["a","b"])) await run("central","activate-school",{schoolId,active:true,locations:["zone","state","lga"]});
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

test("school qualification grants verified learners automatic access to a three-month programme",async () => {
  const closes = opensAt + 92*86400000;
  const f = await fixture({kind:"qualifier",schoolAccess:true,closesAt:closes,appealUntil:closes+86400000,
    categories:{junior:{classes:["Primary 4","Primary 5"],ageBands:["child"]}}});
  await f.candidate("learner","a","Primary 4");
  await f.candidate("other","z","Primary 4");
  await f.candidate("outside","a","JSS 1");
  await f.set("schools/pending",{status:"pending"});
  assert.equal((await f.run("central","registered-schools")).schools.some(school => school.id === "pending"),false);
  await assert.rejects(f.run("admin","registered-schools"),{status:403});
  await assert.rejects(f.run("central","activate-school",{schoolId:"pending",active:true,locations:["zone","state","lga"]}),{status:409});
  await assert.rejects(f.run("central","study-material",{materialId:"bad",title:"External",href:"//example.test/a.html"}),{status:400});
  await f.run("central","study-material",{materialId:"library",title:"Reading catalogue",href:"/learning-resource-catalog.html"});

  for (const examId of ["a1form","a2form"]) {
    await f.exam("teacher","import-bank",{bankId:examId,title:"Practice form",questions:[
      {domain:"abstract",question:"Synthetic item " + examId,options:["one","two"],answer:1}
    ]});
    await f.exam("teacher","create",{examId,bankId:examId,title:examId,classLevel:"Primary 5",minutes:20,count:1,
      opensAt,closesAt:closes,programmeDraft:true});
    await assert.rejects(f.exam("admin","approve",{examId}),{status:409});
  }
  await f.run("central","bind-forms",{schoolId:"a",category:"junior",slot1:"a1form",slot2:"a2form",
    equivalenceReviewed:true,equivalenceRef:"reviewed synthetic forms"});
  for (const examId of ["a1form","a2form"]) await f.exam("admin","approve",{examId});
  await assert.rejects(f.run("admin","device",{invigilator:"teacher",deviceId:"seat",active:true}),{status:403});
  await assert.rejects(f.run("admin","assign-invigilator",{invigilator:"teacher",active:true}),{status:403});
  await assert.rejects(f.run("central","assign-invigilator",{schoolId:"a",invigilator:"observer",active:true}),{status:403});
  await f.run("central","assign-invigilator",{schoolId:"a",invigilator:"teacher",active:true});
  assert.equal((await f.run("central","invigilator-roster",{schoolId:"a"})).invigilators.find(row => row.id==="teacher").active,true);
  await f.run("admin","device",{invigilator:"teacher",deviceId:"seat",active:true});

  await f.run("central","advance",{to:"scheduled"});
  assert.equal((await f.run("learner","my-programmes")).programmes.length,1);
  assert.equal((await f.run("other","my-programmes")).programmes.length,0);
  const before = await f.run("learner","programme-home");
  assert.equal(before.forms.length,0);
  assert.deepEqual(before.materials.map(row => row.id),["starter-guide","library"]);
  assert.equal(await f.get(root + "/candidates/learner"),null);
  f.advance(opensAt + 60*86400000);
  assert.equal((await f.run("learner","programme-home")).forms.length,2);
  assert.equal((await f.exam("learner","entry",{examId:"a1form"})).exam.id,"a1form");
  await assert.rejects(f.exam("outside","entry",{examId:"a1form"}),{status:403});
  await assert.rejects(f.exam("other","entry",{examId:"a1form"}),{status:404});

  const admission = {candidateId:"learner",deviceId:"seat",slot:1,physicallySupervised:true,
    guardianOrAdultPermission:true,participantAssent:true,ageBand:"child",consentVersion:"notice-v1"};
  await assert.rejects(f.run("teacher","admit",{...admission,participantAssent:false}),{status:403});
  const {key} = await f.run("teacher","admit",admission);
  await f.run("central","assign-invigilator",{schoolId:"a",invigilator:"teacher",active:false});
  await assert.rejects(f.exam("learner","start",{examId:"a1form",key}),{status:403});
  await f.run("central","assign-invigilator",{schoolId:"a",invigilator:"teacher",active:true});
  const attempt = await f.exam("learner","start",{examId:"a1form",key});
  assert.equal(attempt.status,"in_progress");
  await f.exam("learner","submit",{examId:"a1form",revision:0,answers:{0:1}});
  assert.equal((await f.get("examSchools/a/exams/a1form/attempts/learner")).total,1);
  await assert.rejects(f.exam("admin","approve-result",{examId:"a1form",studentId:"learner"}),{status:409});
  f.advance(closes);
  await f.exam("admin","approve-result",{examId:"a1form",studentId:"learner"});
  await f.exam("admin","release-result",{examId:"a1form",studentId:"learner"});
  assert.equal((await f.exam("learner","result",{examId:"a1form"})).result.score,1);
  await f.run("central","activate-school",{schoolId:"a",active:false});
  assert.equal((await f.run("learner","my-programmes")).programmes.length,0);
  await assert.rejects(f.run("learner","programme-home"),{status:403});
  f.advance(closes);
  await f.run("central","advance",{to:"closed"});
});

test("production setup can be prepared only by Super Admin while delivery is disabled",async () => {
  const f = await fixture({kind:"qualifier",schoolAccess:true},{deliveryEnabled:false});
  await f.candidate("learner","a","Primary 5");
  const status = await f.run("central","context");
  assert.equal(status.deliveryEnabled,false);
  assert.equal(status.status,"draft");
  assert.equal((await f.run("central","registered-schools")).schools.length,3);
  await f.run("central","study-material",{materialId:"resource",title:"Learning catalogue",href:"/learning-resource-catalog.html"});
  await f.run("central","assign-invigilator",{schoolId:"a",invigilator:"teacher",active:true});
  await assert.rejects(f.run("central","advance",{to:"scheduled"}),{status:403});
  await assert.rejects(f.run("admin","context"),{status:403});
  await assert.rejects(f.run("learner","programme-home"),{status:403});
  await assert.rejects(f.run("teacher","admit"),{status:403});
});

test("only Super Admin context reveals an unconfigured stage and its edition state",async () => {
  const f = await fixture({}, {deliveryEnabled:false});
  const first = await f.run("central","context",{editionId:"not-created",stageId:"school-qualifier"});
  assert.deepEqual(first,{role:"super_admin",status:"unconfigured",edition:null,deliveryEnabled:false});
  const next = await f.run("central","context",{stageId:"new-school-qualifier"});
  assert.equal(next.status,"unconfigured");
  assert.equal(next.edition.title,"Synthetic edition");
  await assert.rejects(f.run("admin","context",{stageId:"new-school-qualifier"}),{status:403});
});


test("qualifier admits more than twelve approved schools without bypassing geographic authorization", async () => {
  const f = await fixture({kind:"qualifier",schoolAccess:true});
  for (let i=0;i<30;i++) {
    const schoolId="scale-"+i;
    await f.set("schools/"+schoolId,{status:"approved"});
    await f.run("central","activate-school",{schoolId,active:true,locations:["zone","state","lga"]});
  }
  assert.equal((await f.get(root)).schools.length,32);
  await f.set("schools/unapproved",{status:"pending"});
  await assert.rejects(f.run("central","activate-school",{schoolId:"unapproved",active:true,locations:["zone","state","lga"]}),{status:409});
  await f.run("central","location",{level:"lga",locationId:"lga",parent:"state",label:"lga",sourceRef:"fixture records",active:false});
  await f.set("schools/outside",{status:"approved"});
  await assert.rejects(f.run("central","activate-school",{schoolId:"outside",active:true,locations:["zone","state","lga"]}),{status:409});
});


test("explicit foundation stages reject cross-school activation and championship configuration", async () => {
  await assert.rejects(fixture({foundationSchool:"a"}),{status:400});
  const f = await fixture({foundationSchool:"a",kind:"qualifier",schoolAccess:true,
    categories:{foundation:{classes:["Primary 5"],ageBands:["child"]}}});
  await assert.rejects(f.run("central","activate-school",{schoolId:"b",active:true,locations:["zone","state","lga"]}),{status:403});
  assert.deepEqual((await f.get(root)).schools,["a"]);
});

test("explicit foundation stage rejects activation of any other school", async () => {
  const f = await fixture();
  // Use a genuinely new stage rather than resetting a stage with existing school records.
  const stageId = "foundation-new";
  await assert.rejects(f.run("central","configure-stage",{...config,stageId,foundationSchool:"a"}),{status:400});
  await f.run("central","configure-stage",{...config,stageId,kind:"qualifier",schoolAccess:true,foundationSchool:"a",
    categories:{foundation:{classes:["Primary 5"],ageBands:["child"]}}});
  assert.equal((await f.get("talentEditions/" + editionId + "/stages/" + stageId)).foundationSchool,"a");
  await f.run("central","activate-school",{stageId,schoolId:"a",active:true,locations:["zone","state","lga"]});
  await assert.rejects(f.run("central","activate-school",{stageId,schoolId:"b",active:true,locations:["zone","state","lga"]}),{status:403});
  assert.deepEqual((await f.get("talentEditions/" + editionId + "/stages/" + stageId)).schools,["a"]);
});

test("national policy configuration rejects primary classes and cannot be downgraded", async () => {
  const f = await fixture();
  const stageId = "national-policy";
  const valid = {...config,stageId,nationalPolicy:true,categories:{
    junior:{classes:["JSS 2"],ageBands:["early-teen"]},
    senior:{classes:["100 Level"],ageBands:["adult"]}
  }};
  await assert.rejects(f.run("central","configure-stage",{...valid,nationalPolicy:false,
    categories:{junior:{classes:["Primary 5"],ageBands:["child"]}}}),{status:400});
  await f.run("central","configure-stage",{...valid,nationalPolicy:false});
  assert.equal((await f.run("central","context",{stageId})).nationalPolicy,true);
  await assert.rejects(f.run("central","configure-stage",{...valid,nationalPolicy:false,categories:{junior:{classes:["Primary 5"],ageBands:["child"]}}}),{status:400});
});

test("Foundation draft cannot lose or change its school scope", async () => {
  const f = await fixture();
  const stageId = "foundation-lock";
  const settings = {...config,stageId,kind:"qualifier",schoolAccess:true,
    categories:{foundation:{classes:["Primary 5"],ageBands:["child"]}}};
  await assert.rejects(f.run("central","configure-stage",{...settings,foundationSchool:"a",
    categories:{foundation:{classes:["JSS 1"],ageBands:["child"]}}}),{status:400});
  await f.run("central","configure-stage",{...settings,foundationSchool:"a"});
  await f.run("central","configure-stage",settings);
  assert.equal((await f.run("central","context",{stageId})).foundationSchool,"a");
  await assert.rejects(f.run("central","configure-stage",{...settings,foundationSchool:"b"}),{status:403});
  await assert.rejects(f.run("central","configure-stage",{...settings,nationalPolicy:true}),{status:400});
  await assert.rejects(f.run("central","configure-stage",{...settings,kind:"championship",schoolAccess:false}),{status:400});
  await assert.rejects(f.run("central","activate-school",{stageId,schoolId:"b",active:true,locations:["zone","state","lga"]}),{status:403});
});

test("national delegations use only their school's top two released qualifiers and block cutoff ties", async () => {
  const f = await fixture();
  const qualifierId = "national-qualifier";
  const championshipId = "national-final";
  const source = "talentEditions/" + editionId + "/stages/" + qualifierId;
  const categories = {junior:{classes:["JSS 2"],ageBands:["early-teen"]}};
  await f.run("central","configure-stage",{...config,stageId:qualifierId,
    kind:"qualifier",schoolAccess:true,categories});
  const activate = stageId => f.run("central","activate-school",{stageId,schoolId:"a",active:true,locations:["zone","state","lga"]});
  await activate(qualifierId);
  await f.run("central","configure-stage",{...config,stageId:championshipId,
    qualifierStageId:qualifierId,opensAt:appealUntil+60000,closesAt:appealUntil+180000,
    appealUntil:appealUntil+240000,categories});
  await activate(championshipId);
  const target = {stageId:championshipId};
  await assert.rejects(f.run("admin","qualification",target),{status:409});
  const reviewPath = source + "/schoolReviews/a";
  const roster = ["first","second","third"];
  const candidates = roster.map((uid,index) => ({uid,category:"junior",composite:90-index*5,validAttempts:1}));
  for (const uid of roster) {
    await f.candidate(uid,"a","JSS 2");
    await f.set(source + "/candidates/" + uid,{uid,schoolId:"a",category:"junior",withdrawn:false});
  }
  await f.set(source,{...await f.get(source),status:"released"});
  const review = {schoolId:"a",sealed:true,candidates,pendingAppeals:0,pendingCorrections:0};
  await f.set(reviewPath,{...review,candidates:candidates.map(row => ({...row,
    composite:row.uid === "third" ? 85 : row.composite}))});
  assert.deepEqual(await f.run("admin","qualification",target),
    {categories:{junior:{status:"tied",candidates:[]}}});
  const delegate = (...uids) => f.run("admin","delegation",
    {...target,members:uids.map(uid => nomination(uid,"junior","early-teen"))});
  await assert.rejects(delegate("first","second"),{status:403});
  await f.set(reviewPath,review);
  assert.deepEqual(await f.run("admin","qualification",target),
    {categories:{junior:{status:"qualified",candidates:["first","second"]}}});
  await assert.rejects(f.run("admin-b","qualification",target),{status:403});
  // A second approved LGA does not allow a school to carry qualifications across a different geographic pathway.
  await f.run("central","location",{level:"lga",locationId:"other-lga",parent:"state",label:"Other LGA",active:true,sourceRef:"verified-fixture"});
  await f.run("central","activate-school",{stageId:championshipId,schoolId:"a",active:true,locations:["zone","state","other-lga"]});
  await assert.rejects(f.run("admin","qualification",target),{status:403});
  await assert.rejects(delegate("first","second"),{status:403});
  await activate(championshipId);
  await assert.rejects(delegate("first","third"),{status:403});
  await f.set(source + "/candidates/second",{uid:"second",schoolId:"a",category:"junior",withdrawn:true});
  await assert.rejects(delegate("first","second"),{status:403});
  assert.deepEqual(await f.run("admin","qualification",target),
    {categories:{junior:{status:"qualified",candidates:["first","third"]}}});
  await f.set(reviewPath,{...review,candidates:candidates.map(row=>row.uid==="third"?{...row,validAttempts:0}:row)});
  assert.deepEqual(await f.run("admin","qualification",target),
    {categories:{junior:{status:"insufficient",candidates:[]}}});
  await f.set(reviewPath,review);
  await f.set(source + "/candidates/second",{uid:"second",schoolId:"a",category:"junior",withdrawn:false});
  assert.deepEqual(await delegate("first","second"),{members:["first","second"]});
});

test("approved national progression follows school, LGA, state, regional and national scopes without substituting candidates",async()=>{
  const f=await fixture();
  const categories={junior:{classes:["JSS 2"],ageBands:["early-teen"]}};
  const p=key=>"talentEditions/"+editionId+"/stages/"+key;
  const round=(level,scopeId,sourceStageIds,quota)=>({level,scopeId,sourceStageIds,quotaByCategory:{junior:quota},
    approvalRef:"synthetic-approved-rules",institutionalAcceptanceRef:"synthetic-accepted-schools",reviewed:true});
  const setup=(stageId,nationalRound,index)=>f.run("central","configure-stage",{...config,stageId,categories,nationalRound,
    opensAt:appealUntil+index*360000,closesAt:appealUntil+index*360000+60000,appealUntil:appealUntil+index*360000+120000});
  await f.run("central","edition",{title:"Synthetic edition",active:true,approvalRef:"synthetic-approval",nationalPathwayRequired:true});
  await f.run("central","edition",{title:"Synthetic edition",active:true,approvalRef:"synthetic-approval",nationalPathwayRequired:false});
  assert.equal((await f.get("talentEditions/"+editionId)).nationalPathwayRequired,true);
  await assert.rejects(f.run("central","configure-stage",{...config,stageId:"skip-round",categories}),{status:400});
  const geo={a:["zone","state","lga"],b:["zone","state","lga2"]};
  const activate=(stageId,schoolId,locations=geo[schoolId])=>f.run("central","activate-school",{stageId,schoolId,active:true,locations});
  const selection=(actor,stageId)=>f.run(actor,"qualification",{stageId});
  const delegate=(actor,stageId,...uids)=>f.run(actor,"delegation",{stageId,members:uids.map(uid=>nomination(uid,"junior","early-teen"))});
  const ranks=(...rows)=>rows.map(([candidateId,schoolId,score],i)=>({candidateId,schoolId,score,rank:i+1}));
  const seal=async(stageId,schoolId,rows)=>{
    for(const row of rows)await f.set(p(stageId)+"/candidates/"+row.candidateId,{uid:row.candidateId,schoolId,category:"junior",withdrawn:false,consentVersion:"notice-v1",ageBand:"early-teen",extraMinutes:0,recognition:false});
    await f.set(p(stageId)+"/schoolReviews/"+schoolId,{schoolId,sealed:true,hold:false,pendingAppeals:0,pendingCorrections:0,candidates:rows.map(row=>({uid:row.candidateId,category:"junior",composite:row.score,validAttempts:1}))});
  };
  const release=async(stageId,rows)=>{const previous=await f.get(p(stageId));await f.set(p(stageId),{...previous,status:"released"});await f.set(p(stageId)+"/publication/official",{releasedAt:previous.appealUntil,categoryRanks:{junior:rows}});};
  await f.run("central","location",{level:"lga",locationId:"lga2",parent:"state",label:"Synthetic LGA two",active:true,sourceRef:"fixture-verified"});
  await f.run("central","configure-stage",{...config,stageId:"q",kind:"qualifier",schoolAccess:true,categories});
  for(const schoolId of ["a","b"]){await activate("q",schoolId);for(const no of [1,2,3])await f.candidate(schoolId+no,schoolId,"JSS 2");}
  await assert.rejects(setup("lga-a",round("lga","lga",["q"],1),1),{status:400});
  await assert.rejects(setup("lga-a",{...round("lga","lga",["q"],2),reviewed:false},1),{status:400});
  await setup("lga-a",round("lga","lga",["q"],2),1);
  await setup("lga-b",round("lga","lga2",["q"],2),1);
  await assert.rejects(activate("lga-a","b"),{status:403});
  await activate("lga-a","a");await activate("lga-b","b");
  await assert.rejects(selection("admin","lga-a"),{status:409});
  const a=ranks(["a1","a",95],["a2","a",90],["a3","a",80]);
  const b=ranks(["b1","b",94],["b2","b",88],["b3","b",79]);
  await seal("q","a",a);await seal("q","b",b);await release("q",[...a,...b]);
  assert.deepEqual((await selection("admin","lga-a")).categories.junior,{status:"qualified",candidates:["a1","a2"]});
  const firstReviewPath=p("q")+"/schoolReviews/a", firstReview=await f.get(firstReviewPath);
  await f.set(firstReviewPath,{...firstReview,candidates:firstReview.candidates.map(row=>row.uid==="a2"?{...row,validAttempts:2}:row)});
  assert.deepEqual((await selection("admin","lga-a")).categories.junior,{status:"review",candidates:[]});
  await assert.rejects(f.run("admin","sync-qualifiers",{stageId:"lga-a"}),{status:409});
  await f.set(firstReviewPath,firstReview);
  const prior=await f.get(p("q")+"/candidates/a2");await f.set(p("q")+"/candidates/a2",{...prior,withdrawn:true});
  assert.deepEqual((await selection("admin","lga-a")).categories.junior,{status:"review",candidates:[]});
  await assert.rejects(delegate("admin","lga-a","a1","a3"),{status:403});
  await f.set(p("q")+"/candidates/a2",prior);
  await assert.rejects(delegate("admin","lga-a","a1","a2"),{status:403});
  const sync=(actor,stageId,extra={})=>f.run(actor,"sync-qualifiers",{stageId,...extra});
  await assert.rejects(sync("admin","lga-a",{members:[nomination("a3")]}),{status:400});
  assert.deepEqual((await sync("admin","lga-a")).members,["a1","a2"]);
  assert.deepEqual((await sync("central","lga-b",{schoolId:"b"})).members,["b1","b2"]);
  assert.deepEqual((await sync("admin","lga-a")).members,["a1","a2"]);
  await assert.rejects(setup("wrong",round("zone","zone",["lga-a"],2),2),{status:400});
  await assert.rejects(setup("duplicate",round("state","state",["lga-a","lga-a"],2),2),{status:400});
  await assert.rejects(setup("wrong-quota",round("state","state",["lga-a","lga-b"],1),2),{status:400});
  await assert.rejects(f.run("central","configure-stage",{...config,stageId:"category-change",categories:{junior:{classes:["JSS 3"],ageBands:["early-teen"]}},
    nationalRound:round("state","state",["lga-a","lga-b"],2),opensAt:appealUntil+720000,closesAt:appealUntil+780000,appealUntil:appealUntil+840000}),{status:400});
  await setup("state-round",round("state","state",["lga-a","lga-b"],2),2);
  await activate("state-round","a");await activate("state-round","b");
  await assert.rejects(selection("admin","state-round"),{status:409});
  await seal("lga-a","a",a.slice(0,2));await seal("lga-b","b",b.slice(0,2));
  await release("lga-a",a.slice(0,2));await release("lga-b",b.slice(0,2));
  assert.deepEqual((await selection("admin","state-round")).categories.junior,{status:"qualified",candidates:["a1","a2"]});
  const laterReviewPath=p("lga-a")+"/schoolReviews/a", laterReview=await f.get(laterReviewPath);
  await f.set(laterReviewPath,{...laterReview,candidates:laterReview.candidates.map(row=>row.uid==="a1"?{...row,validAttempts:2}:row)});
  assert.deepEqual((await selection("admin","state-round")).categories.junior,{status:"review",candidates:[]});
  await assert.rejects(sync("admin","state-round"),{status:409});
  await f.set(laterReviewPath,laterReview);
  assert.deepEqual((await selection("admin-b","state-round")).categories.junior,{status:"qualified",candidates:["b1","b2"]});
  await assert.rejects(f.run("central","advance",{stageId:"state-round",to:"scheduled"}),{status:409});
  await sync("admin","state-round");await sync("admin-b","state-round");
  await f.run("central","advance",{stageId:"state-round",to:"scheduled"});
  await setup("zone-round",round("zone","zone",["state-round"],2),3);
  await activate("zone-round","a");await activate("zone-round","b");
  const tied=ranks(["a1","a",95],["b1","b",94],["a2","a",94],["b2","b",88]);
  await seal("state-round","a",tied.filter(row=>row.schoolId==="a"));await seal("state-round","b",tied.filter(row=>row.schoolId==="b"));
  await release("state-round",tied);
  assert.deepEqual((await selection("admin","zone-round")).categories.junior,{status:"tied",candidates:[]});
  await assert.rejects(sync("admin","zone-round"),{status:409});
  await seal("state-round","a",a.slice(0,2));await seal("state-round","b",b.slice(0,2));await release("state-round",[a[0],b[0],a[1],b[1]]);
  assert.deepEqual((await sync("admin","zone-round")).members,["a1"]);
  assert.deepEqual((await sync("admin-b","zone-round")).members,["b1"]);
  await setup("national-round",round("national",null,["zone-round"],2),4);
  await activate("national-round","a");await activate("national-round","b");
  await seal("zone-round","a",a.slice(0,1));await seal("zone-round","b",b.slice(0,1));await release("zone-round",[a[0],b[0]]);
  assert.deepEqual((await sync("admin","national-round")).members,["a1"]);
  assert.deepEqual((await sync("admin-b","national-round")).members,["b1"]);
  await assert.rejects(sync("foreign","national-round"),{status:403});
});

test("controlled national qualifier admits all verified candidates at approved physical venues and seals actual examination results",async()=>{
  const f=await fixture();
  const q="controlled-school",r="controlled-lga",p="talentEditions/"+editionId+"/stages/"+q;
  const categories={junior:{classes:["JSS 2"],ageBands:["early-teen"]}};
  await f.run("central","edition",{title:"Synthetic controlled rules",active:true,approvalRef:"fixture-rules",nationalPathwayRequired:true});
  await f.run("central","configure-stage",{...config,stageId:q,kind:"qualifier",schoolAccess:true,categories});
  await f.run("central","activate-school",{stageId:q,schoolId:"a",active:true,locations:["zone","state","lga"]});
  for(const uid of ["learner1","learner2","learner3"])await f.candidate(uid,"a","JSS 2");
  for(const suffix of ["form1","form2"]){
    await f.exam("teacher","import-bank",{bankId:suffix,title:suffix,questions:[1,2,3].map(i=>({domain:"abstract",question:"Fixture "+suffix+" question "+i,options:["wrong","correct"],answer:1}))});
    await f.exam("teacher","create",{examId:suffix,bankId:suffix,title:suffix,classLevel:"JSS 2",minutes:1,count:3,opensAt,closesAt});
  }
  await f.run("central","bind-forms",{stageId:q,schoolId:"a",category:"junior",slot1:"form1",slot2:"form2",equivalenceReviewed:true,equivalenceRef:"fixture educator"});
  for(const examId of ["form1","form2"])await f.exam("admin","approve",{examId});
  const venue={stageId:q,schoolId:"a",venueId:"local-centre",kind:"partner-ict",label:"Synthetic approved ICT centre",approvalRef:"fixture venue",active:true};
  await assert.rejects(f.run("admin","venue",venue),{status:403});
  await f.run("central","venue",venue);
  await f.run("central","assign-invigilator",{stageId:q,schoolId:"a",invigilator:"teacher",active:true});
  await assert.rejects(f.run("admin","device",{stageId:q,deviceId:"desk",venueId:"local-centre",invigilator:"teacher",active:true}),{status:403});
  await assert.rejects(f.run("central","device",{stageId:q,schoolId:"a",deviceId:"desk",venueId:"unapproved",invigilator:"teacher",active:true}),{status:403});
  await f.run("central","device",{stageId:q,schoolId:"a",deviceId:"desk",venueId:"local-centre",invigilator:"teacher",active:true});
  await f.run("central","advance",{stageId:q,to:"scheduled"});
  f.advance(opensAt);
  for(const [i,uid] of ["learner1","learner2","learner3"].entries()){
    const details={stageId:q,candidateId:uid,slot:1,deviceId:"desk",physicallySupervised:true,identityChecked:true,guardianOrAdultPermission:true,participantAssent:true,ageBand:"early-teen",consentVersion:"notice-v1"};
    await assert.rejects(f.run("teacher","admit",{...details,physicallySupervised:false}),{status:403});
    await assert.rejects(f.run("teacher","admit",{...details,identityChecked:false}),{status:403});
    await assert.rejects(f.exam(uid,"start",{examId:"form1",key:"00000000-0000-0000-0000-000000000000"}),{status:403});
    let code;
    const seatPath=p+"/deskReservations/desk";
    if(i===0){
      // Both candidates compete for the same workstation; only one code can be issued.
      const admissions=await Promise.allSettled([f.run("teacher","admit",details),f.run("teacher","admit",{...details,candidateId:"learner2"})]);
      assert.equal(admissions.filter(x=>x.status==="fulfilled").length,1);
      assert.equal(admissions[0].status,"fulfilled");
      assert.equal(admissions[1].reason.status,409);
      const replaced=admissions[0].value;
      code=await f.run("teacher","admit",details);
      assert.notEqual(code.key,replaced.key);
      await assert.rejects(f.exam(uid,"start",{examId:"form1",key:replaced.key}),{status:403});
      const seat=await f.get(seatPath);
      assert.equal(seat.candidateId,uid);
      await f.set(seatPath,{...seat,digest:"tampered"});
      await assert.rejects(f.exam(uid,"start",{examId:"form1",key:code.key}),{status:403});
      await f.set(seatPath,seat);
    } else code=await f.run("teacher","admit",details);
    assert.equal((await f.get(seatPath)).candidateId,uid);
    await f.run("central","venue",{...venue,active:false});
    await assert.rejects(f.exam(uid,"start",{examId:"form1",key:code.key}),{status:403});
    await f.run("central","venue",venue);
    const attempt=await f.exam(uid,"start",{examId:"form1",key:code.key});
    assert.equal(attempt.status,"in_progress");
    if(i===0)await assert.rejects(f.run("teacher","admit",{...details,candidateId:"learner2"}),{status:409});
    if(i===1){
      // Reassigned desk must not disclose previous paper or prevent terminal receipt.
      const previous=await f.exam("learner1","resume",{examId:"form1"});
      assert.equal(previous.status,"graded");
      assert.equal(previous.questions,undefined);
    }
    await f.exam(uid,"submit",{examId:"form1",revision:0,answers:{0:1,1:i<2?1:0,2:i===0?1:0}});
    await assert.rejects(f.run("teacher","admit",{...details,slot:2}),{status:409});
  }
  assert.deepEqual((await f.get(p+"/delegations/a")).members,["learner1","learner2","learner3"]);
  await assert.rejects(f.run("admin","withdraw",{stageId:q,candidateId:"learner1"}),{status:403});
  f.advance(closesAt);
  await f.run("central","advance",{stageId:q,to:"closed"});
  const duplicatePath="examSchools/a/exams/form2/attempts/learner1";
  await f.set(duplicatePath,await f.get("examSchools/a/exams/form1/attempts/learner1"));
  await assert.rejects(f.run("central","seal-school",{stageId:q,schoolId:"a",incompleteReviewed:false}),{status:409});
  assert.equal(await f.get(p+"/schoolReviews/a"),null);
  await f.set(duplicatePath,null);
  await f.run("central","seal-school",{stageId:q,schoolId:"a",incompleteReviewed:false});
  await f.run("central","advance",{stageId:q,to:"reviewed"});
  f.advance(appealUntil);
  await f.run("central","advance",{stageId:q,to:"released"});
  const publication=await f.get(p+"/publication/official");
  assert.deepEqual(publication.categoryRanks.junior.map(row=>row.candidateId),["learner1","learner2","learner3"]);
  await f.run("central","configure-stage",{...config,stageId:r,categories,opensAt:appealUntil+60000,closesAt:appealUntil+180000,appealUntil:appealUntil+240000,
    nationalRound:{level:"lga",scopeId:"lga",sourceStageIds:[q],quotaByCategory:{junior:2},reviewed:true,approvalRef:"fixture rules",institutionalAcceptanceRef:"fixture acceptance"}});
  await f.run("central","activate-school",{stageId:r,schoolId:"a",active:true,locations:["zone","state","lga"]});
  await assert.rejects(f.run("admin","delegation",{stageId:r,members:[nomination("learner1"),nomination("learner3")]}),{status:403});
  assert.deepEqual((await f.run("central","sync-qualifiers",{stageId:r,schoolId:"a"})).members,["learner1","learner2"]);
  await f.run("central","advance",{stageId:r,to:"scheduled"});
});

test("national grand finale awards a unique champion, runner-up and third place; medal ties hold",()=>{
  const official=[{candidateId:"first",rank:1},{candidateId:"second",rank:2},{candidateId:"third",rank:3},{candidateId:"fourth",rank:4}];
  assert.deepEqual(nationalPodium(official),{status:"determined",awards:[
    {candidateId:"first",award:"National category champion"},
    {candidateId:"second",award:"National category runner-up"},
    {candidateId:"third",award:"National category third place"}
  ]});
  assert.deepEqual(nationalPodium([{candidateId:"first",rank:1},{candidateId:"second",rank:1},{candidateId:"third",rank:3}]),{status:"tied",awards:[]});
  assert.deepEqual(nationalPodium([...official.slice(0,3),{candidateId:"fourth",rank:3}]),{status:"tied",awards:[]});
});


test("large synthetic ranking preserves the top-two cutoff and holds ties independent of input order",()=>{
  const rows=Array.from({length:10000},(_,i)=>({candidateId:"candidate-"+i,schoolId:"school-"+(i%500),score:50+(i%4000)/100}));
  rows[50].score=99;rows[9999].score=98;
  const expected={status:"qualified",candidates:[{candidateId:"candidate-50",schoolId:"school-50",score:9900},{candidateId:"candidate-9999",schoolId:"school-499",score:9800}]};
  assert.deepEqual(nationalCutoff(rows,2,50),expected);
  assert.deepEqual(nationalCutoff([...rows].reverse(),2,50),expected);
  rows[500].score=98;
  assert.deepEqual(nationalCutoff(rows,2,50),{status:"tied",candidates:[]});
  assert.throws(()=>nationalCutoff([...rows,rows[0]],2,50),{status:409});
});

test("unused desk reservations expire but unfinished sittings and corrupt leases fail closed",async()=>{
 const f=memoryStore(),p="talentEditions/synthetic/stages/seat-policy",seat=p+"/deskReservations/desk";
 const admission=p+"/admissions/one~1",attempt="examSchools/a/exams/form/attempts/one";
 const lease={schoolId:"a",candidateId:"one",slot:1,examId:"form",digest:"digest",expiresAt:base+1000};
 await f.set(seat,lease);
 assert.equal(await availableDesk(f,p,"desk","a","one",1,base),seat);
 await assert.rejects(availableDesk(f,p,"desk","a","two",1,base),{status:409});
 assert.equal(await availableDesk(f,p,"desk","a","two",1,base+1000),seat);
 await f.set(admission,{digest:"digest",usedAt:base});
 await assert.rejects(availableDesk(f,p,"desk","a","two",1,base+2000),{status:409});
 await f.set(attempt,{status:"in_progress",deadline:base+500});
 await assert.rejects(availableDesk(f,p,"desk","a","two",1,base+2000),{status:409});
 await f.set(attempt,{status:"submitted"});
 assert.equal(await availableDesk(f,p,"desk","a","two",1,base+2000),seat);
 await assert.rejects(availableDesk(f,p,"desk","b","two",1,base+2000),{status:409});
});
