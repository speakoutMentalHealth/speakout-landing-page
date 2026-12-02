import assert from "node:assert/strict";
import test from "node:test";
import { digest, memoryStore } from "./exams-fixture.mjs";
import { requestStudentAffiliation, reviewStudentAffiliation } from "../workers/platform-api/src/student-affiliation.js";

async function fixture() {
  const store = memoryStore();
  const school = {id:"keffi",schoolCode:"KEFFI-01",schoolName:"Pilot institution",status:"active"};
  const profile = {uid:"student",role:"student",status:"approved",studentId:"existing-ID",
    firstName:"Learner",createdAt:"original-date",bio:"Existing student profile"};
  await store.set("schools/keffi",school);
  await store.set("users/student",profile);
  const claimId = await digest("keffi:MAT2026");
  const claimPath = "schoolStudentRegistrations/" + claimId;
  const rosterPath = "schoolStudentRoster/" + claimId;
  const request = (options = {}) => requestStudentAffiliation({uid:"student",school,
    registrationNumber:"MAT2026",transaction:store.transaction,digest,...options});
  await store.set("users/reviewer",{role:"school_admin",status:"approved",schoolId:"keffi"});
  await store.set("users/other",{role:"school_admin",status:"approved",schoolId:"other"});
  const review = (decision, reviewerId = "reviewer") => store.transaction(tx =>
    reviewStudentAffiliation({tx, reviewerId, targetId:"student", decision, digest}));
  return {...store,request,review,profile,school,claimPath,rosterPath};
}

test("a standalone student retains the original identity and requests school review once", async () => {
  const f = await fixture();
  await f.set(f.rosterPath,{schoolId:"keffi",status:"pre_enrolled",classLevel:"JSS 3"});
  const result = await f.request();
  assert.deepEqual(result,{status:"pending_school_approval",schoolName:"Pilot institution"});
  const profile = await f.get("users/student");
  for (const key of ["uid","studentId","firstName","createdAt","bio"]) assert.equal(profile[key],f.profile[key]);
  assert.equal(profile.status,"approved");
  assert.equal(profile.schoolId,undefined);
  assert.equal(profile.schoolVerificationStatus,undefined);
  assert.equal((await f.get(f.rosterPath)).classLevel,"JSS 3");
  assert.equal((await f.get(f.rosterPath)).linkedUserStatus,undefined);
  assert.equal((await f.get(f.claimPath)).userId,"student");
  assert.deepEqual(await f.request(),result);
  assert.deepEqual(await f.get("users/student"),profile);
  await assert.rejects(f.request({registrationNumber:"OTHER"}),{status:409});
  await assert.rejects(f.review("approved","other"),{status:403});
  assert.deepEqual(await f.review("approved"),{status:"approved"});
  const affiliated = await f.get("users/student");
  assert.equal(affiliated.schoolVerificationStatus,"verified");
  assert.equal(affiliated.schoolId,"keffi");
  assert.equal(affiliated.studentId,f.profile.studentId);
  assert.equal((await f.get(f.rosterPath)).linkedUserStatus,"approved");
});

test("an unmatched matric number requests review without creating a verified roster record", async () => {
  const f = await fixture();
  const result = await f.request();
  assert.equal(result.status,"pending_school_approval");
  await assert.rejects(f.review("approved"),{status:409});
  assert.ok(!(await f.get(f.rosterPath)));
  await f.review("rejected");
  const profile = await f.get("users/student");
  assert.equal(profile.status,"approved");
  assert.equal(profile.schoolId,undefined);
  assert.equal(profile.pendingAffiliationSchoolId,null);
  assert.ok(!(await f.get(f.claimPath)));
  assert.equal((await f.request()).status,"pending_school_approval");
});

test("invalid roles, transfers, stale school codes and cross-account claims are rejected", async () => {
  const f = await fixture();
  await f.set("users/student",{...f.profile,role:"teacher"});
  await assert.rejects(f.request(),{status:403});
  await f.set("users/student",{...f.profile,schoolId:"other-school"});
  await assert.rejects(f.request(),{status:409});
  await f.set("users/student",f.profile);
  await f.set(f.claimPath,{userId:"other-student"});
  await assert.rejects(f.request(),{status:409});
  await f.set("schools/keffi",{...f.school,schoolCode:"CHANGED"});
  await assert.rejects(f.request(),{status:409});
  assert.deepEqual(await f.get("users/student"),f.profile);
});
