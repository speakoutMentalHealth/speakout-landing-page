import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import { readFileSync } from "node:fs";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment
} from "@firebase/rules-unit-testing";
import { doc, getDoc, getDocs, collection, query, where, limit, setDoc, updateDoc, deleteDoc, serverTimestamp, runTransaction } from "firebase/firestore";

const PROJECT_ID = "demo-speakout-rules";
const rules = readFileSync(new URL("../firebase/firestore.rules", import.meta.url), "utf8");
let testEnv;

const profile = (uid, role, schoolId = "school-a") => ({
  uid,
  email: `${uid}@example.test`,
  fullName: uid,
  role,
  schoolId,
  status: "approved",
  approved: true
});

async function seed(path, value) {
  await testEnv.withSecurityRulesDisabled(async context => {
    await setDoc(doc(context.firestore(), path), value);
  });
}

const otmApplication = (id = "SOM-20260916-ABCDEF12") => ({
  applicationId: id,
  organizationName: "Example Community School",
  organizationType: "School",
  country: "Nigeria",
  state: "Nasarawa",
  city: "Keffi",
  contactName: "Programme Contact",
  contactRole: "Coordinator",
  email: "coordinator@example.test",
  phone: "+2348000000000",
  program: "School Wellness",
  audience: "Students",
  ageRange: "13-17",
  expectedReach: 120,
  reason: "We want structured mental health education and practical wellbeing support for our students.",
  needs: "Students would benefit from stigma reduction, wellbeing skills, early support awareness and referral information.",
  venue: "School hall",
  logistics: "available",
  funding: "require_sponsorship",
  clubInterest: "maybe",
  partnershipInterest: "yes",
  declaration: true,
  status: "new",
  source: "on-the-move-web",
  createdAt: new Date(),
  updatedAt: new Date()
});

const sponsorEnquiry = (id = "SOMS-20260916-1234ABCD") => ({
  enquiryId: id,
  contactName: "Sponsor Contact",
  organizationName: "Example Foundation",
  contactRole: "Partnership Lead",
  email: "partner@example.test",
  phone: "+2348000000001",
  country: "Nigeria",
  scope: "Sponsor a school",
  message: "We would like to discuss supporting responsible delivery of a SpeakOut On The Move school programme.",
  declaration: true,
  status: "new",
  source: "on-the-move-sponsor-web",
  createdAt: new Date(),
  updatedAt: new Date()
});

before(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: { rules }
  });
});

beforeEach(async () => {
  await testEnv.clearFirestore();
});

after(async () => {
  await testEnv.cleanup();
});

test("registration permits only a pending non-admin profile", async () => {
  const db = testEnv.authenticatedContext("new-user").firestore();
  await assertSucceeds(setDoc(doc(db, "users/new-user"), {
    uid: "new-user",
    email: "new@example.test",
    role: "student",
    status: "pending",
    approved: false
  }));
  const attackerDb = testEnv.authenticatedContext("attacker").firestore();
  await assertFails(setDoc(doc(attackerDb, "users/attacker"), {
    uid: "attacker",
    email: "attacker@example.test",
    role: "admin",
    status: "pending",
    approved: false
  }));
});

test("an approved learner may edit profile fields but cannot self-promote", async () => {
  await seed("users/student-a", profile("student-a", "student"));
  const db = testEnv.authenticatedContext("student-a").firestore();
  await assertSucceeds(updateDoc(doc(db, "users/student-a"), { bio: "Updated safely" }));
  await assertFails(updateDoc(doc(db, "users/student-a"), { role: "admin" }));
  await assertFails(updateDoc(doc(db, "users/student-a"), { status: "approved", schoolId: "school-b" }));
});

test("answer keys and authoritative credential writes are denied to learners", async () => {
  await seed("users/student-a", profile("student-a", "student"));
  await seed("courseAssessments/course-a__final", { questions: [{ answer: 0 }] });
  await seed("userProgress/student-a_course-a", { userId: "student-a", courseId: "course-a" });
  await seed("publicCertificateVerifications/ABC123", { recipientName: "Learner", status: "active" });
  const db = testEnv.authenticatedContext("student-a").firestore();
  await assertFails(getDoc(doc(db, "courseAssessments/course-a__final")));
  await assertSucceeds(getDoc(doc(db, "userProgress/student-a_course-a")));
  await assertFails(updateDoc(doc(db, "userProgress/student-a_course-a"), { status: "completed" }));
  await assertFails(setDoc(doc(db, "certificates/fake"), { userId: "student-a", status: "active" }));
  await assertSucceeds(getDoc(doc(db, "publicCertificateVerifications/ABC123")));
});

test("manual external credentials cannot be read or written directly by learners", async () => {
  await seed("users/student-a", profile("student-a", "student"));
  await seed("externalCredentials/student-a-provider-cert", {
    userId: "student-a",
    title: "Provider Course",
    issuer: "Example Provider",
    credentialType: "completion-certificate",
    status: "pending_review",
    attested: true
  });
  const db = testEnv.authenticatedContext("student-a").firestore();
  await assertFails(getDoc(doc(db, "externalCredentials/student-a-provider-cert")));
  await assertFails(setDoc(doc(db, "externalCredentials/forged"), {
    userId: "student-a",
    title: "Forged Credential",
    issuer: "Example Provider",
    credentialType: "professional-certification",
    status: "verified",
    attested: true
  }));
  await assertFails(updateDoc(doc(db, "externalCredentials/student-a-provider-cert"), {
    status: "verified"
  }));
});

test("reading position is self-writable but cannot masquerade as course progress", async () => {
  await seed("users/student-a", profile("student-a", "student"));
  await seed("users/student-b", profile("student-b", "student"));
  const db = testEnv.authenticatedContext("student-a").firestore();
  await assertSucceeds(setDoc(doc(db, "readingProgress/student-a_book-a"), {
    userId: "student-a",
    type: "book",
    itemId: "book-a",
    page: 2
  }));
  await assertFails(setDoc(doc(db, "readingProgress/student-b_book-a"), {
    userId: "student-b",
    type: "book",
    itemId: "book-a",
    page: 99
  }));
  await assertFails(setDoc(doc(db, "readingProgress/student-a_course-a"), {
    userId: "student-a",
    type: "course",
    percent: 100
  }));
});

test("external evidence writes are restricted to the trusted API", async () => {
  await seed("users/student-a", profile("student-a", "student"));
  const db = testEnv.authenticatedContext("student-a").firestore();
  const valid = {
    userId: "student-a",
    courseId: "course-a",
    status: "pending_review",
    verificationStatus: "pending",
    evidenceAssetId: "immutable-asset-id",
    evidencePublicId: "speakout/private-evidence/student-a/11111111-1111-4111-8111-111111111111",
    evidenceVersion: 1700000000,
    evidenceFormat: "png",
    evidenceResourceType: "image"
  };
  await assertFails(setDoc(doc(db, "externalLearningRecords/submission-a"), valid));
  await assertFails(setDoc(doc(db, "externalLearningRecords/submission-b"), { ...valid, status: "approved" }));
  await assertFails(setDoc(doc(db, "externalLearningRecords/submission-c"), { ...valid, proofData: "data:image/png;base64,secret" }));
});

test("parent/student links cannot cross school tenancy", async () => {
  await seed("users/parent-a", profile("parent-a", "parent", "school-a"));
  await seed("users/student-a", profile("student-a", "student", "school-a"));
  await seed("users/student-b", profile("student-b", "student", "school-b"));
  const db = testEnv.authenticatedContext("parent-a").firestore();
  await assertSucceeds(setDoc(doc(db, "parentStudentLinks/link-a"), {
    parentId: "parent-a", studentId: "student-a", schoolId: "school-a", status: "pending"
  }));
  await assertFails(setDoc(doc(db, "parentStudentLinks/link-b"), {
    parentId: "parent-a", studentId: "student-b", schoolId: "school-b", status: "pending"
  }));
});


test("parent cannot self-approve a link or forge review evidence", async () => {
  await seed("users/parent-a", profile("parent-a", "parent"));
  await seed("users/student-a", profile("student-a", "student"));
  await seed("users/teacher-a", profile("teacher-a", "teacher"));
  await seed("users/student-pending", {...profile("student-pending", "student"), status:"pending", approved:false});
  await seed("users/parent-b", profile("parent-b", "parent"));
  await seed("users/parent-unlinked", profile("parent-unlinked", "parent", ""));
  await seed("users/student-unlinked", profile("student-unlinked", "student", ""));
  const db = testEnv.authenticatedContext("parent-a").firestore();
  const record = {parentId:"parent-a", studentId:"student-a", schoolId:"school-a", status:"pending"};
  await assertSucceeds(setDoc(doc(db,"parentStudentLinks/legitimate"),record));
  await assertFails(updateDoc(doc(db,"parentStudentLinks/legitimate"),{status:"approved"}));
  await assertFails(setDoc(doc(db,"parentStudentLinks/forged-approved"),{...record,status:"approved"}));
  await assertFails(setDoc(doc(db,"parentStudentLinks/forged-review"),{...record,reviewedBy:"admin",reviewSource:"school"}));
  await assertFails(setDoc(doc(db,"parentStudentLinks/forged-time"),{...record,approvedAt:new Date()}));
  await assertFails(setDoc(doc(db,"parentStudentLinks/other-parent"),{...record,parentId:"parent-b"}));
  await assertFails(setDoc(doc(db,"parentStudentLinks/not-student"),{...record,studentId:"teacher-a"}));
  await assertFails(setDoc(doc(db,"parentStudentLinks/pending-student"),{...record,studentId:"student-pending"}));
  const unlinked = testEnv.authenticatedContext("parent-unlinked").firestore();
  await assertFails(setDoc(doc(unlinked,"parentStudentLinks/no-school"),{
    parentId:"parent-unlinked",studentId:"student-unlinked",schoolId:"",status:"pending"
  }));
});

test("admin access does not weaken public verification privacy", async () => {
  await seed("users/admin-a", profile("admin-a", "admin"));
  const adminDb = testEnv.authenticatedContext("admin-a").firestore();
  await assertSucceeds(setDoc(doc(adminDb, "certificates/cert-a"), {
    userId: "student-a", verificationCode: "SAFE123", finalScore: 90
  }));
  await assertSucceeds(setDoc(doc(adminDb, "publicCertificateVerifications/SAFE123"), {
    recipientName: "Learner", awardTitle: "Course", status: "active"
  }));
  const publicDb = testEnv.unauthenticatedContext().firestore();
  const projection = await assertSucceeds(getDoc(doc(publicDb, "publicCertificateVerifications/SAFE123")));
  assert.equal(projection.data().finalScore, undefined);
  await assertFails(getDoc(doc(publicDb, "certificates/cert-a")));
});

test("anonymous visitor may submit a valid On The Move application but cannot read or change it", async () => {
  const db = testEnv.unauthenticatedContext().firestore();
  const id = "SOM-20260916-ABCDEF12";
  await assertSucceeds(setDoc(doc(db, `onTheMoveApplications/${id}`), otmApplication(id)));
  await assertFails(getDoc(doc(db, `onTheMoveApplications/${id}`)));
  await assertFails(updateDoc(doc(db, `onTheMoveApplications/${id}`), { status: "approved" }));
});

test("On The Move public create validation rejects forged status, identifier and unexpected fields", async () => {
  const db = testEnv.unauthenticatedContext().firestore();
  await assertFails(setDoc(doc(db, "onTheMoveApplications/SOM-20260916-BAD00001"), {
    ...otmApplication("SOM-20260916-BAD00001"), status: "approved"
  }));
  await assertFails(setDoc(doc(db, "onTheMoveApplications/guessable-id"), {
    ...otmApplication("guessable-id")
  }));
  await assertFails(setDoc(doc(db, "onTheMoveApplications/SOM-20260916-BAD00002"), {
    ...otmApplication("SOM-20260916-BAD00002"), privateHealthDisclosure: "sensitive"
  }));
});

test("ordinary approved portal users cannot read or manage On The Move applications", async () => {
  await seed("users/student-a", profile("student-a", "student"));
  const id = "SOM-20260916-ABCDEF12";
  await seed(`onTheMoveApplications/${id}`, otmApplication(id));
  const db = testEnv.authenticatedContext("student-a").firestore();
  await assertFails(getDoc(doc(db, `onTheMoveApplications/${id}`)));
  await assertFails(updateDoc(doc(db, `onTheMoveApplications/${id}`), { status: "screening" }));
});

test("approved admin can read and manage On The Move applications", async () => {
  await seed("users/admin-a", profile("admin-a", "admin"));
  const id = "SOM-20260916-ABCDEF12";
  await seed(`onTheMoveApplications/${id}`, otmApplication(id));
  const db = testEnv.authenticatedContext("admin-a").firestore();
  await assertSucceeds(getDoc(doc(db, `onTheMoveApplications/${id}`)));
  await assertSucceeds(updateDoc(doc(db, `onTheMoveApplications/${id}`), {
    status: "screening",
    assignedTo: "Programme Team",
    internalNotes: "Initial institutional review started."
  }));
  await assertFails(updateDoc(doc(db, `onTheMoveApplications/${id}`), {
    communicationHistory: [{ subject: "Forged send", deliveryStatus: "accepted" }]
  }));
  await assertFails(updateDoc(doc(db, `onTheMoveApplications/${id}`), { lastCommunicationAt: new Date() }));
});

test("anonymous sponsor enquiry is write-only and cannot choose an internal status", async () => {
  const db = testEnv.unauthenticatedContext().firestore();
  const id = "SOMS-20260916-1234ABCD";
  await assertSucceeds(setDoc(doc(db, `onTheMoveSponsorEnquiries/${id}`), sponsorEnquiry(id)));
  await assertFails(getDoc(doc(db, `onTheMoveSponsorEnquiries/${id}`)));
  await assertFails(setDoc(doc(db, "onTheMoveSponsorEnquiries/SOMS-20260916-BAD00001"), {
    ...sponsorEnquiry("SOMS-20260916-BAD00001"), status: "approved"
  }));
});

test("approved admin can review sponsor enquiries while ordinary users cannot", async () => {
  await seed("users/admin-a", profile("admin-a", "admin"));
  await seed("users/student-a", profile("student-a", "student"));
  const id = "SOMS-20260916-1234ABCD";
  await seed(`onTheMoveSponsorEnquiries/${id}`, sponsorEnquiry(id));
  const adminDb = testEnv.authenticatedContext("admin-a").firestore();
  const studentDb = testEnv.authenticatedContext("student-a").firestore();
  await assertSucceeds(getDoc(doc(adminDb, `onTheMoveSponsorEnquiries/${id}`)));
  await assertSucceeds(updateDoc(doc(adminDb, `onTheMoveSponsorEnquiries/${id}`), { status: "contacted" }));
  await assertFails(updateDoc(doc(adminDb, `onTheMoveSponsorEnquiries/${id}`), {
    communicationHistory: [{ subject: "Forged send", deliveryStatus: "accepted" }]
  }));
  await assertFails(getDoc(doc(studentDb, `onTheMoveSponsorEnquiries/${id}`)));
});


test("TV curator data is restricted to approved administrators", async () => {
  await seed("users/admin-a", profile("admin-a", "admin"));
  await seed("users/student-a", profile("student-a", "student"));
  await seed("tvCuratorSources/source-a", { channelId: "UCexample", status: "active" });
  await seed("tvCuratorCandidates/candidate-a", { videoId: "video-a", status: "pending" });

  const adminDb = testEnv.authenticatedContext("admin-a").firestore();
  await assertSucceeds(getDoc(doc(adminDb, "tvCuratorSources/source-a")));
  await assertSucceeds(getDoc(doc(adminDb, "tvCuratorCandidates/candidate-a")));

  const studentDb = testEnv.authenticatedContext("student-a").firestore();
  await assertFails(getDoc(doc(studentDb, "tvCuratorSources/source-a")));
  await assertFails(getDoc(doc(studentDb, "tvCuratorCandidates/candidate-a")));
  await assertFails(setDoc(doc(studentDb, "tvCuratorSources/source-b"), { channelId: "UCother", status: "active" }));
  await assertFails(updateDoc(doc(studentDb, "tvCuratorCandidates/candidate-a"), { status: "drafted" }));
});


test("teacher can propose a school programme but school admin controls activation", async () => {
  await seed("users/teacher-a", profile("teacher-a", "teacher", "school-a"));
  await seed("users/teacher-b", profile("teacher-b", "teacher", "school-b"));
  await seed("users/school-admin-a", profile("school-admin-a", "school_admin", "school-a"));
  await seed("users/student-a", profile("student-a", "student", "school-a"));

  const teacherDb = testEnv.authenticatedContext("teacher-a").firestore();
  const otherTeacherDb = testEnv.authenticatedContext("teacher-b").firestore();
  const schoolDb = testEnv.authenticatedContext("school-admin-a").firestore();
  const studentDb = testEnv.authenticatedContext("student-a").firestore();

  await assertSucceeds(setDoc(doc(teacherDb, "programmes/program-a"), {
    name: "Flexible Programme",
    type: "club",
    category: "STEM",
    schoolId: "school-a",
    schoolCode: "SCHA",
    createdBy: "teacher-a",
    status: "pending_approval",
    facilitatorIds: ["teacher-a"],
    membershipMode: "voluntary"
  }));

  await assertFails(setDoc(doc(teacherDb, "programmes/program-active-forged"), {
    name: "Forged Active Programme",
    type: "club",
    category: "STEM",
    schoolId: "school-a",
    createdBy: "teacher-a",
    status: "active",
    facilitatorIds: ["teacher-a"],
    membershipMode: "voluntary"
  }));

  await assertFails(getDoc(doc(studentDb, "programmes/program-a")));
  await assertFails(updateDoc(doc(otherTeacherDb, "programmes/program-a"), { description: "Cross-school edit" }));
  await assertSucceeds(updateDoc(doc(schoolDb, "programmes/program-a"), {
    status: "active",
    approvedBy: "school-admin-a"
  }));
  await assertSucceeds(getDoc(doc(studentDb, "programmes/program-a")));
});

test("programme membership and submissions preserve school tenancy and ownership", async () => {
  await seed("users/teacher-a", profile("teacher-a", "teacher", "school-a"));
  await seed("users/teacher-c", profile("teacher-c", "teacher", "school-a"));
  await seed("users/student-a", profile("student-a", "student", "school-a"));
  await seed("users/student-b", profile("student-b", "student", "school-a"));
  await seed("users/student-x", profile("student-x", "student", "school-b"));
  await seed("programmes/program-a", {
    name: "Flexible Programme",
    type: "club",
    schoolId: "school-a",
    status: "active",
    createdBy: "teacher-a",
    facilitatorIds: ["teacher-a"],
    membershipMode: "voluntary"
  });

  const teacherDb = testEnv.authenticatedContext("teacher-a").firestore();
  const unassignedTeacherDb = testEnv.authenticatedContext("teacher-c").firestore();
  const studentDb = testEnv.authenticatedContext("student-a").firestore();
  const crossSchoolDb = testEnv.authenticatedContext("student-x").firestore();

  await assertSucceeds(setDoc(doc(studentDb, "programmeMemberships/program-a__student-a"), {
    programmeId: "program-a",
    schoolId: "school-a",
    userId: "student-a",
    status: "active"
  }));

  await assertFails(setDoc(doc(studentDb, "programmeMemberships/random-id"), {
    programmeId: "program-a",
    schoolId: "school-a",
    userId: "student-a",
    status: "active"
  }));

  await assertFails(setDoc(doc(crossSchoolDb, "programmeMemberships/program-a__student-x"), {
    programmeId: "program-a",
    schoolId: "school-a",
    userId: "student-x",
    status: "active"
  }));

  await assertSucceeds(setDoc(doc(teacherDb, "programmeMemberships/program-a__student-b"), {
    programmeId: "program-a",
    schoolId: "school-a",
    userId: "student-b",
    status: "active"
  }));

  await assertSucceeds(setDoc(doc(teacherDb, "programmeAssignments/assignment-a"), {
    programmeId: "program-a",
    schoolId: "school-a",
    title: "Project",
    status: "active"
  }));

  await assertFails(setDoc(doc(unassignedTeacherDb, "programmeAssignments/assignment-forged"), {
    programmeId: "program-a",
    schoolId: "school-a",
    title: "Unauthorized Project",
    status: "active"
  }));

  await assertSucceeds(setDoc(doc(studentDb, "programmeSubmissions/assignment-a__student-a"), {
    assignmentId: "assignment-a",
    programmeId: "program-a",
    schoolId: "school-a",
    studentId: "student-a",
    submittedBy: "student-a",
    submittedOnBehalf: false,
    submissionMethod: "digital_text",
    responseText: "Completed work",
    evidenceUrl: "",
    status: "submitted",
    feedback: "",
    reviewedBy: ""
  }));

  await assertFails(setDoc(doc(studentDb, "programmeSubmissions/assignment-a__student-b"), {
    assignmentId: "assignment-a",
    programmeId: "program-a",
    schoolId: "school-a",
    studentId: "student-b",
    submittedBy: "student-a",
    submittedOnBehalf: false,
    submissionMethod: "digital_text",
    responseText: "Impersonated work",
    evidenceUrl: "",
    status: "submitted",
    feedback: "",
    reviewedBy: ""
  }));

  await assertSucceeds(setDoc(doc(teacherDb, "programmeSubmissions/assignment-a__student-b"), {
    assignmentId: "assignment-a",
    programmeId: "program-a",
    schoolId: "school-a",
    studentId: "student-b",
    submittedBy: "teacher-a",
    submittedOnBehalf: true,
    submissionMethod: "paper",
    responseText: "Paper work received in class",
    evidenceUrl: "",
    status: "submitted",
    feedback: "",
    reviewedBy: ""
  }));
});


test("legacy approval flags cannot override denied status for learners or admins", async () => {
  await seed("schools/school-a", { name: "School A" });
  for (const role of ["student", "school_admin", "super_admin"]) {
    for (const status of ["pending", "rejected", "suspended"]) {
      const uid = `${role}-${status}`;
      await seed(`users/${uid}`, { ...profile(uid, role), status, approved: true });
      const db = testEnv.authenticatedContext(uid).firestore();
      await assertSucceeds(getDoc(doc(db, `users/${uid}`)));
      await assertFails(getDoc(doc(db, "schools/school-a")));
      await assertFails(updateDoc(doc(db, `users/${uid}`), { status: "approved" }));
    }
  }
  await seed("users/canonical-admin", { ...profile("canonical-admin", "super_admin"), approved: false });
  await assertSucceeds(getDoc(doc(testEnv.authenticatedContext("canonical-admin").firestore(), "schools/school-a")));
});

 test("even approved super admins cannot forge or alter server support sessions", async () => {
  await seed("users/support-admin", profile("support-admin", "super_admin"));
  await seed("adminSupportSessions/support-admin", { actorUid: "support-admin", schoolId: "school-a", active: true });
  const db = testEnv.authenticatedContext("support-admin").firestore();
  const ref = doc(db, "adminSupportSessions/support-admin");
  await assertFails(getDoc(ref));
  await assertFails(updateDoc(ref, { active: true }));
  await assertFails(deleteDoc(ref));
  await assertFails(setDoc(doc(db, "adminSupportSessions/forged"), { active: true }));
});

test("independent learners can save only their own valid education preference", async () => {
  await seed("users/independent", { ...profile("independent", "student", ""), schoolCode: "" });
  const db = testEnv.authenticatedContext("independent").firestore();
  const ref = doc(db, "learningPreferences/independent");
  await assertSucceeds(setDoc(ref, { educationStage: "primary", classLevel: "Primary 2", updatedAt: serverTimestamp() }));
  await assertSucceeds(getDoc(ref));
  await assertFails(setDoc(ref, { educationStage: "primary", classLevel: "SS 1", updatedAt: serverTimestamp() }));
  await assertFails(setDoc(ref, { educationStage: "primary", classLevel: "Primary 2", approved: true, updatedAt: serverTimestamp() }));
  await assertFails(setDoc(doc(db, "learningPreferences/another"), { educationStage: "primary", classLevel: "Primary 2", updatedAt: serverTimestamp() }));
  await assertFails(getDoc(doc(db, "learningPreferences/another")));
});

test("school-linked and unapproved learners cannot replace school placement with preferences", async () => {
  for (const [uid, data] of [
    ["school-learner", profile("school-learner", "student")],
    ["code-only", { ...profile("code-only", "student", ""), schoolCode: "SCHOOL-A" }],
    ["pending-learner", { ...profile("pending-learner", "student", ""), status: "pending", approved: true }],
    ["teacher-preference", profile("teacher-preference", "teacher", "")]
  ]) {
    await seed(`users/${uid}`, data);
    const db = testEnv.authenticatedContext(uid).firestore();
    await assertFails(setDoc(doc(db, `learningPreferences/${uid}`), { educationStage: "tertiary", classLevel: "100 Level", updatedAt: serverTimestamp() }));
  }
});

test("school administrators cannot read or modify another school's records", async () => {
  await seed("users/admin-a", profile("admin-a", "school_admin", "school-a"));
  await seed("users/admin-b", profile("admin-b", "school_admin", "school-b"));
  await seed("users/learner-a", profile("learner-a", "student", "school-a"));
  await seed("users/learner-b", profile("learner-b", "student", "school-b"));
  await seed("schools/school-a", { name: "School A", schoolCode: "A001" });
  await seed("schools/school-b", { name: "School B", schoolCode: "B001" });
  await seed("parentStudentLinks/link-a", { schoolId: "school-a", parentId: "admin-a", studentId: "learner-a", status: "pending" });
  await seed("parentStudentLinks/link-b", { schoolId: "school-b", parentId: "admin-b", studentId: "learner-b", status: "pending" });

  const a = testEnv.authenticatedContext("admin-a").firestore();
  const b = testEnv.authenticatedContext("admin-b").firestore();
  await assertSucceeds(getDoc(doc(a, "schools/school-a")));
  await assertSucceeds(getDoc(doc(b, "schools/school-b")));
  await assertSucceeds(getDoc(doc(a, "users/learner-a")));
  await assertSucceeds(getDoc(doc(a, "parentStudentLinks/link-a")));

  await assertFails(getDoc(doc(a, "schools/school-b")));
  await assertFails(getDoc(doc(a, "users/learner-b")));
  await assertFails(getDoc(doc(a, "parentStudentLinks/link-b")));
  await assertFails(updateDoc(doc(a, "schools/school-b"), { name: "Unauthorized change" }));
  await assertFails(updateDoc(doc(a, "users/learner-b"), { status: "approved" }));
  await assertFails(updateDoc(doc(a, "parentStudentLinks/link-b"), { status: "approved" }));
  await assertFails(deleteDoc(doc(a, "parentStudentLinks/link-b")));
});

test("traffic receipts are server-only, even for organisation admins", async () => {
  await seed("trafficSignIns/receipt", { accountKey: "hashed", authenticatedAt: "2026-10-18T12:00:00.000Z", day: "2026-10-18" });
  for (const role of ["student", "school_admin", "admin", "super_admin"]) {
    const uid = `traffic-${role}`;
    await seed(`users/${uid}`, profile(uid, role));
    const db = testEnv.authenticatedContext(uid).firestore();
    const ref = doc(db, "trafficSignIns/receipt");
    await assertFails(getDoc(ref));
    await assertFails(updateDoc(ref, { accountKey: "forged" }));
    await assertFails(deleteDoc(ref));
    await assertFails(setDoc(doc(db, `trafficSignIns/${uid}`), { accountKey: "forged" }));
  }
  const db = testEnv.unauthenticatedContext().firestore();
  await assertFails(getDoc(doc(db, "trafficSignIns/receipt")));
  await assertFails(setDoc(doc(db, "trafficSignIns/anonymous"), { accountKey: "forged" }));
});


test("Home Learning: school resources stay isolated between schools", async () => {
  await seed("users/teacher-a", profile("teacher-a", "teacher", "school-a"));
  await seed("users/teacher-b", profile("teacher-b", "teacher", "school-b"));
  await seed("users/school-admin-a", profile("school-admin-a", "school_admin", "school-a"));
  await seed("schoolResources/resource-a", { schoolId: "school-a", title: "Synthetic lesson A" });
  await seed("schoolResources/resource-b", { schoolId: "school-b", title: "Synthetic lesson B" });

  const teacherA = testEnv.authenticatedContext("teacher-a").firestore();
  const teacherB = testEnv.authenticatedContext("teacher-b").firestore();
  const adminA = testEnv.authenticatedContext("school-admin-a").firestore();

  await assertSucceeds(getDoc(doc(teacherA, "schoolResources/resource-a")));
  await assertSucceeds(getDoc(doc(teacherB, "schoolResources/resource-b")));
  await assertFails(getDoc(doc(teacherA, "schoolResources/resource-b")));
  await assertFails(getDoc(doc(teacherB, "schoolResources/resource-a")));
  await assertFails(getDoc(doc(adminA, "schoolResources/resource-b")));
  await assertFails(setDoc(doc(teacherA, "schoolResources/teacher-forgery"), {
    schoolId: "school-a", title: "Unauthorized write"
  }));
  await assertSucceeds(setDoc(doc(adminA, "schoolResources/new-a"), {
    schoolId: "school-a", title: "School A resource"
  }));
  await assertFails(setDoc(doc(adminA, "schoolResources/new-b"), {
    schoolId: "school-b", title: "Cross-school resource"
  }));
  await assertFails(updateDoc(doc(adminA, "schoolResources/resource-a"), {
    schoolId: "school-b"
  }));
});

test("Home Learning: public visitors and pending accounts cannot access school resources", async () => {
  await seed("schoolResources/private-a", { schoolId: "school-a", title: "Internal resource" });
  await seed("users/pending-a", {
    ...profile("pending-a", "teacher", "school-a"), status: "pending", approved: false
  });
  const anonymous = testEnv.unauthenticatedContext().firestore();
  const pending = testEnv.authenticatedContext("pending-a").firestore();
  await assertFails(getDoc(doc(anonymous, "schoolResources/private-a")));
  await assertFails(getDoc(doc(pending, "schoolResources/private-a")));
  await assertFails(setDoc(doc(pending, "schoolResources/forged"), {
    schoolId: "school-a", title: "Unauthorized"
  }));
});


test("Home Learning: only administrators may assign a qualified teacher reviewer", async () => {
  await seed("users/admin-hl", profile("admin-hl", "admin"));
  await seed("users/teacher-hl", profile("teacher-hl", "teacher"));
  await seed("users/other-hl", profile("other-hl", "teacher"));
  const admin = testEnv.authenticatedContext("admin-hl").firestore();
  const teacher = testEnv.authenticatedContext("teacher-hl").firestore();
  const payload = { reviewerUid: "teacher-hl", resourceId: "primary-1-3-maths", resourceVersion: "draft-v1", assignedAt: serverTimestamp() };
  await assertSucceeds(setDoc(doc(admin, "homeLearningReviewerAssignments/primary-maths-teacher"), payload));
  await assertSucceeds(getDoc(doc(teacher, "homeLearningReviewerAssignments/primary-maths-teacher")));
  await assertFails(getDoc(doc(testEnv.authenticatedContext("other-hl").firestore(), "homeLearningReviewerAssignments/primary-maths-teacher")));
  await assertFails(setDoc(doc(teacher, "homeLearningReviewerAssignments/forged-assignment"), payload));
});

test("Home Learning: assigned teacher can submit immutable findings, not approval", async () => {
  await seed("users/teacher-hl", profile("teacher-hl", "teacher"));
  await seed("users/other-hl", profile("other-hl", "teacher"));
  await seed("users/admin-hl", profile("admin-hl", "admin"));
  await seed("homeLearningReviewerAssignments/review-a", { reviewerUid: "teacher-hl", resourceId: "jss-1-3-english", resourceVersion: "draft-v1", assignedAt: new Date() });
  const teacher = testEnv.authenticatedContext("teacher-hl").firestore();
  const other = testEnv.authenticatedContext("other-hl").firestore();
  const admin = testEnv.authenticatedContext("admin-hl").firestore();
  const submission = { reviewerUid: "teacher-hl", resourceId: "jss-1-3-english", resourceVersion: "draft-v1", reviewStatus: "submitted_for_verification", findings: "Answer-key and curriculum evidence require specialist checks.", submittedAt: serverTimestamp() };
  await assertFails(setDoc(doc(teacher, "homeLearningReviewSubmissions/review-a"), {...submission, resourceVersion: "draft-v2" }));
  await assertSucceeds(setDoc(doc(teacher, "homeLearningReviewSubmissions/review-a"), submission));
  await assertSucceeds(getDoc(doc(teacher, "homeLearningReviewSubmissions/review-a")));
  await assertSucceeds(getDoc(doc(admin, "homeLearningReviewSubmissions/review-a")));
  await assertFails(getDoc(doc(other, "homeLearningReviewSubmissions/review-a")));
  await assertFails(updateDoc(doc(teacher, "homeLearningReviewSubmissions/review-a"), { reviewStatus: "approved" }));
  await assertFails(deleteDoc(doc(admin, "homeLearningReviewSubmissions/review-a")));
  await assertFails(setDoc(doc(other, "homeLearningReviewSubmissions/forged"), submission));
  await assertFails(setDoc(doc(teacher, "homeLearningReviewSubmissions/not-assigned"), submission));
  await assertFails(setDoc(doc(teacher, "homeLearningReviewSubmissions/forged-approval"), {...submission, reviewStatus: "approved" }));
});

test("Home Learning: parents, pending teachers and visitors cannot submit reviews", async () => {
  await seed("users/parent-hl", profile("parent-hl", "parent"));
  await seed("users/pending-hl", {...profile("pending-hl", "teacher"), status: "pending", approved: false});
  await seed("homeLearningReviewerAssignments/review-pending", { reviewerUid: "pending-hl", resourceId: "ss-1-3-english", resourceVersion: "draft-v1", assignedAt: new Date() });
  const payload = { reviewerUid: "pending-hl", resourceId: "ss-1-3-english", resourceVersion: "draft-v1", reviewStatus: "submitted_for_verification", findings: "Draft evidence review prepared.", submittedAt: serverTimestamp() };
  for (const context of [testEnv.unauthenticatedContext(), testEnv.authenticatedContext("parent-hl"), testEnv.authenticatedContext("pending-hl")]) {
    const db = context.firestore();
    await assertFails(setDoc(doc(db, "homeLearningReviewSubmissions/review-pending"), payload));
    await assertFails(getDoc(doc(db, "homeLearningReviewerAssignments/review-pending")));
  }
});


test("Home Learning: assignments reject non-teachers, pending teachers and nonexistent accounts", async () => {
  await seed("users/admin-hl", profile("admin-hl", "admin"));
  await seed("users/parent-hl", profile("parent-hl", "parent"));
  await seed("users/pending-teacher-hl", {
    ...profile("pending-teacher-hl", "teacher"), status: "pending", approved: false
  });
  const admin = testEnv.authenticatedContext("admin-hl").firestore();
  for (const uid of ["parent-hl", "pending-teacher-hl", "ghost-hl"]) {
    await assertFails(setDoc(doc(admin, "homeLearningReviewerAssignments/invalid-" + uid), {
      reviewerUid: uid,
      resourceId: "primary-1-3-basic-science",
      resourceVersion: "draft-v1", assignedAt: serverTimestamp()
    }));
  }
});

test("Home Learning: administrators cannot revise reviewer assignments after creation", async () => {
  await seed("users/admin-hl", profile("admin-hl", "admin"));
  await seed("users/teacher-hl", profile("teacher-hl", "teacher"));
  await seed("homeLearningReviewerAssignments/locked-hl", {
    reviewerUid: "teacher-hl", resourceId: "primary-1-3-maths", resourceVersion: "draft-v1", assignedAt: new Date()
  });
  const admin = testEnv.authenticatedContext("admin-hl").firestore();
  await assertFails(updateDoc(doc(admin, "homeLearningReviewerAssignments/locked-hl"), {
    resourceId: "ss-1-3-english"
  }));
});


test("Home Learning: editorial approval records are server-only even for administrators", async () => {
  await seed("users/admin-hl", profile("admin-hl", "admin"));
  await seed("users/teacher-hl", profile("teacher-hl", "teacher"));
  const admin = testEnv.authenticatedContext("admin-hl").firestore();
  const teacher = testEnv.authenticatedContext("teacher-hl").firestore();
  const visitor = testEnv.unauthenticatedContext().firestore();
  const path = "homeLearningEditorialApprovals/example-version-1";
  const approval = {
    resourceId: "primary-1-3-maths",
    revisionHash: "example-hash-for-emulator-only",
    reviewStatus: "approved"
  };
  await assertFails(setDoc(doc(admin, path), approval));
  await assertFails(setDoc(doc(teacher, path), approval));
  await assertFails(setDoc(doc(visitor, path), approval));
  await seed(path, approval);
  await assertSucceeds(getDoc(doc(admin, path)));
  await assertFails(getDoc(doc(teacher, path)));
  await assertFails(getDoc(doc(visitor, path)));
  await assertFails(updateDoc(doc(admin, path), { reviewStatus: "revoked" }));
  await assertFails(deleteDoc(doc(admin, path)));
});

test("Home Learning: reviewer applications require approved teacher and remain immutable", async () => {
  await seed("users/teacher-app", profile("teacher-app", "teacher"));
  await seed("users/parent-app", profile("parent-app", "parent"));
  await seed("users/admin-app", profile("admin-app", "admin"));
  const teacher = testEnv.authenticatedContext("teacher-app").firestore();
  const parent = testEnv.authenticatedContext("parent-app").firestore();
  const admin = testEnv.authenticatedContext("admin-app").firestore();
  const visitor = testEnv.unauthenticatedContext().firestore();
  const path = "homeLearningReviewerApplications/teacher-app";
  const payload = {
    applicantUid: "teacher-app", displayName: "Test Educator",
    subjectExpertise: "Primary mathematics",
    experience: "More than five years teaching mathematics at primary level.",
    consentToContact: true, publicCreditOptIn: false,
    status: "pending_review", submittedAt: serverTimestamp()
  };
  await assertFails(setDoc(doc(parent, path), payload));
  await assertFails(setDoc(doc(visitor, path), payload));
  await assertFails(setDoc(doc(teacher, path), {...payload, status: "approved"}));
  await assertFails(setDoc(doc(teacher, path), {...payload, applicantUid: "someone-else"}));
  await assertSucceeds(setDoc(doc(teacher, path), payload));
  await assertSucceeds(getDoc(doc(teacher, path)));
  await assertSucceeds(getDoc(doc(admin, path)));
  await assertFails(getDoc(doc(parent, path)));
  await assertFails(updateDoc(doc(teacher, path), {status:"approved"}));
  await assertFails(deleteDoc(doc(teacher, path)));
  await assertFails(updateDoc(doc(admin, path), {status:"approved"}));
});

test("manifest candidates deny all browser access even for super administrators",async()=>{
 await seed("users/manifest-admin",profile("manifest-admin","super_admin"));
 await seed("homeLearningManifestCandidates/assignment-1",{status:"candidate-unverified",resourceId:"resource-1"});
 for(const context of [testEnv.unauthenticatedContext(),testEnv.authenticatedContext("manifest-admin"),testEnv.authenticatedContext("manifest-learner")]){
  const db=context.firestore();
  const ref=doc(db,"homeLearningManifestCandidates/assignment-1");
  await assertFails(getDoc(ref));
  await assertFails(setDoc(doc(db,"homeLearningManifestCandidates/new-assignment"),{status:"trusted"}));
  await assertFails(updateDoc(ref,{status:"trusted"}));
  await assertFails(deleteDoc(ref));
 }
});

test("private facilitator resources are blocked from direct Firestore SDK access", async () => {
  await seed("users/super-a", profile("super-a", "super_admin"));
  await seed("users/admin-a", profile("admin-a", "school_admin"));
  await seed("users/teacher-a", profile("teacher-a", "teacher"));
  await seed("programmeMaterials/private-resource", {
    programmeId:"club-a",schoolId:"school-a",status:"active",
    title:"Internal facilitation guide",filePublicId:"private-storage-key"
  });
  for (const uid of ["super-a", "admin-a", "teacher-a"]) {
    const firestore = testEnv.authenticatedContext(uid).firestore();
    await assertFails(getDoc(doc(firestore, "programmeMaterials/private-resource")));
    await assertFails(setDoc(doc(firestore, "programmeMaterials/new-" + uid), {
      programmeId:"club-a",schoolId:"school-a",title:"forged"
    }));
    await assertFails(deleteDoc(doc(firestore, "programmeMaterials/private-resource")));
  }
});


test("weekly programme reports and audit records are Worker-only for every role",async()=>{
  await seed("users/super-week",profile("super-week","super_admin"));
  await seed("users/admin-week",profile("admin-week","school_admin"));
  await seed("users/teacher-week",profile("teacher-week","teacher"));
  await seed("programmeWeeklyReports/report-1",{
    programmeId:"club-a",schoolId:"school-a",status:"submitted",attendanceCount:20
  });
  await seed("programmeWeeklyReportAudits/audit-1",{
    programmeId:"club-a",schoolId:"school-a",action:"submitted"
  });
  for(const uid of ["super-week","admin-week","teacher-week"]){
    const firestore=testEnv.authenticatedContext(uid).firestore();
    for(const [collection,id] of [["programmeWeeklyReports","report-1"],["programmeWeeklyReportAudits","audit-1"]]){
      const ref=doc(firestore,collection+"/"+id);
      await assertFails(getDoc(ref));
      await assertFails(setDoc(doc(firestore,collection+"/forged-"+uid),{schoolId:"school-a",status:"approved"}));
      await assertFails(updateDoc(ref,{status:"approved"}));
      await assertFails(deleteDoc(ref));
    }
  }
});

test("News & Events: only published updates are readable publicly; admin can manage drafts", async () => {
  await seed("users/news-admin", profile("news-admin", "admin"));
  await seed("newsEvents/draft-a", {
    title: "Confidential draft", description: "Not yet approved for publication.",
    status: "draft", date: "2026-11-04", category: "news"
  });
  await seed("newsEvents/hidden-a", {
    title: "Hidden notice", description: "Removed from public publication.",
    status: "hidden", date: "2026-11-04", category: "news"
  });
  await seed("newsEvents/published-a", {
    title: "Public event announcement", description: "Approved text for the public News and Events page.",
    status: "published", date: "2026-11-04", category: "event"
  });
  const guest = testEnv.unauthenticatedContext().firestore();
  const admin = testEnv.authenticatedContext("news-admin").firestore();
  await assertFails(getDoc(doc(guest, "newsEvents/draft-a")));
  await assertFails(getDoc(doc(guest, "newsEvents/hidden-a")));
  await assertSucceeds(getDoc(doc(guest, "newsEvents/published-a")));
  await assertFails(getDocs(collection(guest, "newsEvents")));
  const publicQuery = query(collection(guest, "newsEvents"),
    where("status", "in", ["active", "published"]));
  const visible = await assertSucceeds(getDocs(publicQuery));
  assert.equal(visible.size, 1);
  await assertSucceeds(getDoc(doc(admin, "newsEvents/draft-a")));
  await assertSucceeds(updateDoc(doc(admin, "newsEvents/draft-a"), { status: "published" }));
  await assertFails(setDoc(doc(guest, "newsEvents/forged"), {
    title: "Forged", status: "published"
  }));
});

test("News & Events lifecycle: public access follows publish, edit, hide and removal", async () => {
  await seed("users/news-editor", profile("news-editor", "admin"));
  await seed("users/ordinary-reader", profile("ordinary-reader", "student"));
  const articlePath = "newsEvents/lifecycle-article";
  await seed(articlePath, {
    title: "Synthetic school outreach test",
    description: "Fictional staging-style content for testing the public news lifecycle safely.",
    body: "An entirely fictional draft; no beneficiary information.",
    status: "draft", date: "2026-11-05", category: "news", order: 44
  });

  const visitor = testEnv.unauthenticatedContext().firestore();
  const editor = testEnv.authenticatedContext("news-editor").firestore();
  const ordinary = testEnv.authenticatedContext("ordinary-reader").firestore();
  const article = db => doc(db, articlePath);
  const publishedQuery = db => query(
    collection(db, "newsEvents"), where("status", "in", ["active", "published"])
  );

  await assertFails(getDoc(article(visitor)));
  await assertFails(getDoc(article(ordinary)));
  await assertFails(updateDoc(article(ordinary), { status: "published" }));
  const before = await assertSucceeds(getDocs(publishedQuery(visitor)));
  assert.equal(before.size, 0, "drafts must not leak through a public listing");

  await assertSucceeds(updateDoc(article(editor), { status: "published" }));
  const released = await assertSucceeds(getDoc(article(visitor)));
  assert.equal(released.data().status, "published");
  const liveList = await assertSucceeds(getDocs(publishedQuery(visitor)));
  assert.equal(liveList.size, 1);

  const revisedBody = "Updated fictional news content with no identifying details.";
  await assertSucceeds(updateDoc(article(editor), { body: revisedBody }));
  const updated = await assertSucceeds(getDoc(article(visitor)));
  assert.equal(updated.data().body, revisedBody);

  await assertSucceeds(updateDoc(article(editor), { status: "hidden" }));
  await assertFails(getDoc(article(visitor)));
  const hiddenList = await assertSucceeds(getDocs(publishedQuery(visitor)));
  assert.equal(hiddenList.size, 0);
  const editorCopy = await assertSucceeds(getDoc(article(editor)));
  assert.equal(editorCopy.data().status, "hidden");

  await assertSucceeds(deleteDoc(article(editor)));
  const removed = await assertSucceeds(getDoc(article(editor)));
  assert.equal(removed.exists(), false);
});

test("exam banks, papers, attempts and audits are Worker-only for every Firebase client role", async () => {
  const root = "examSchools/school-a";
  const records = [
    root, root + "/banks/bank-a", root + "/exams/exam-a",
    root + "/exams/exam-a/private/paper", root + "/exams/exam-a/private/key",
    root + "/exams/exam-a/attempts/exam-student", root + "/audit/event-a"
  ];
  for (const path of records) await seed(path, { marker:"synthetic" });
  const clients = [testEnv.unauthenticatedContext().firestore()];
  for (const role of ["student","parent","teacher","school_admin","super_admin"]) {
    const uid = "exam-" + role;
    await seed("users/" + uid,profile(uid,role));
    clients.push(testEnv.authenticatedContext(uid).firestore());
  }
  for (const db of clients) {
    await Promise.all(records.flatMap(path => {
      const ref = doc(db,path);
      return [assertFails(getDoc(ref)),assertFails(setDoc(ref,{marker:"changed"})),assertFails(deleteDoc(ref))];
    }));
    await assertFails(setDoc(doc(db,root + "/banks/new-bank"),{marker:"insert"}));
    await assertFails(getDocs(collection(db,root + "/exams/exam-a/private")));
  }
});

test("talent programme activations and private child records are server-only",async () => {
  const root = "talentEditions/sample/stages/round";
  const paths = ["talentEditions/sample",root,root+"/candidates/student",root+"/results/student",
    root+"/admissions/student~1",root+"/assessments/collaboration~student/observations/reviewer",
    root+"/publication/official",root+"/audit/event"];
  for (const path of paths) await seed(path,{synthetic:true});
  for (const role of ["student","parent","teacher","school_admin","super_admin"]) {
    const uid = "talent-" + role;
    await seed("users/"+uid,profile(uid,role));
    const db = testEnv.authenticatedContext(uid).firestore();
    for (const path of paths) {
      const ref = doc(db,path);
      await assertFails(getDoc(ref));
      await assertFails(setDoc(ref,{synthetic:false}));
    }
    await assertFails(getDocs(collection(db,root+"/results")));
    await assertFails(setDoc(doc(db,root+"/candidates/other"),{synthetic:false}));
  }
});

test("passkey challenge, credential and rate-limit records deny every Firebase client role",async()=>{
 const collections=["passkeyChallenges","passkeyCredentials","passkeyRateLimits"];
 for(const name of collections)await seed(name+"/sample",{uid:"passkey-student",marker:"synthetic"});
 const clients=[testEnv.unauthenticatedContext().firestore()];
 for(const role of ["student","parent","teacher","school_admin","admin","super_admin"]){
   const uid="passkey-"+role;
   await seed("users/"+uid,profile(uid,role));
   clients.push(testEnv.authenticatedContext(uid).firestore());
 }
 for(const db of clients)for(const name of collections){
   const record=doc(db,name+"/sample");
   await assertFails(getDoc(record));
   await assertFails(getDocs(collection(db,name)));
   await assertFails(updateDoc(record,{uid:"other"}));
   await assertFails(deleteDoc(record));
   await assertFails(setDoc(doc(db,name+"/new"),{uid:"forged"}));
 }
});


test("native bookstore public metadata and paid chapter entitlements are isolated", async () => {
  await seed("users/admin-a", profile("admin-a", "admin"));
  await seed("bookstoreListings/book-a", {title:"Example",status:"published",priceMinor:200000,currency:"NGN"});
  await seed("bookstoreListings/draft-a", {title:"Unpublished",status:"draft"});
  await seed("bookstoreContent/book-a/chapters/chapter-1", {status:"released",body:"Private manuscript"});
  await seed("bookstoreContent/book-a/chapters/chapter-2", {status:"draft",body:"Not released"});
  await seed("bookstoreEntitlements/buyer-a/books/book-a", {status:"active"});
  await seed("bookstoreEntitlements/buyer-b/books/book-a", {status:"revoked"});
  await seed("bookstoreOrders/order-a", {userId:"buyer-a",status:"paid"});
  const anon = testEnv.unauthenticatedContext().firestore();
  const buyer = testEnv.authenticatedContext("buyer-a").firestore();
  const revoked = testEnv.authenticatedContext("buyer-b").firestore();
  const stranger = testEnv.authenticatedContext("stranger").firestore();
  const admin = testEnv.authenticatedContext("admin-a").firestore();
  await assertSucceeds(getDoc(doc(anon,"bookstoreListings/book-a")));
  await assertSucceeds(getDocs(query(collection(anon,"bookstoreListings"),where("status","==","published"))));
  await assertFails(getDocs(collection(anon,"bookstoreListings")));
  await assertFails(getDoc(doc(anon,"bookstoreListings/draft-a")));
  await assertSucceeds(getDoc(doc(buyer,"bookstoreContent/book-a/chapters/chapter-1")));
  await assertFails(getDoc(doc(buyer,"bookstoreContent/book-a/chapters/chapter-2")));
  await assertFails(getDocs(collection(buyer,"bookstoreContent/book-a/chapters")));
  for (const db of [anon,revoked,stranger,admin]) {
    await assertFails(getDoc(doc(db,"bookstoreContent/book-a/chapters/chapter-1")));
  }
  await assertSucceeds(getDocs(collection(buyer,"bookstoreEntitlements/buyer-a/books")));
  await assertFails(getDoc(doc(stranger,"bookstoreEntitlements/buyer-a/books/book-a")));
  await assertFails(setDoc(doc(stranger,"bookstoreEntitlements/stranger/books/book-a"),{status:"active"}));
  await assertFails(updateDoc(doc(revoked,"bookstoreEntitlements/buyer-b/books/book-a"),{status:"active"}));
  await assertFails(updateDoc(doc(admin,"bookstoreEntitlements/buyer-b/books/book-a"),{status:"active"}));
  await assertFails(setDoc(doc(admin,"bookstoreListings/forged"),{status:"published"}));
  await assertFails(updateDoc(doc(admin,"bookstoreContent/book-a/chapters/chapter-1"),{body:"Changed"}));
  for (const db of [buyer,admin]) {
    await assertFails(getDoc(doc(db,"bookstoreOrders/order-a")));
    for (const path of ["bookstoreOrders/forged","bookstorePaymentEvents/forged","bookstoreLedger/forged","bookstorePayouts/forged"]) {
      await assertFails(setDoc(doc(db,path),{status:"paid"}));
    }
  }
  await seed("bookstoreListings/book-a", {title:"Example",status:"delisted"});
  await assertFails(getDoc(doc(anon,"bookstoreListings/book-a")));
  await assertSucceeds(getDoc(doc(buyer,"bookstoreContent/book-a/chapters/chapter-1")));
});

test("native author drafts and commercial terms cannot bypass the server",async()=>{
  await seed("users/admin-a",profile("admin-a","admin"));
  await seed("bookstoreAuthorDrafts/draft-a",{authorId:"author-a",status:"pending"});
  await seed("bookstoreCommercialTerms/book-a",{authorId:"author-a",commissionBps:1000});
  for(const db of [testEnv.unauthenticatedContext().firestore(),testEnv.authenticatedContext("author-a").firestore(),testEnv.authenticatedContext("admin-a").firestore()]){
    for(const path of ["bookstoreAuthorDrafts/draft-a","bookstoreCommercialTerms/book-a"]){
      await assertFails(getDoc(doc(db,path)));
      await assertFails(updateDoc(doc(db,path),{status:"approved"}));
      await assertFails(deleteDoc(doc(db,path)));
    }
    await assertFails(setDoc(doc(db,"bookstoreCommercialTerms/forged"),{commissionBps:0}));
  }
});


test("Playground eligibility evidence is server-only including nested records", async () => {
  await seed("users/admin-play", profile("admin-play", "super_admin"));
  await seed("users/student-play", profile("student-play", "student"));
  await seed("playgroundEligibility/student-play", {uid:"student-play", active:true});
  await seed("playgroundEligibility/student-play/audits/event-a", {action:"review"});
  for (const uid of ["admin-play","student-play"]) {
    const db = testEnv.authenticatedContext(uid).firestore();
    const existing = doc(db,"playgroundEligibility/student-play");
    await assertFails(getDoc(existing));
    await assertFails(updateDoc(existing,{active:false}));
    await assertFails(deleteDoc(existing));
    await assertFails(setDoc(doc(db,"playgroundEligibility/forged"),{active:true}));
    await assertFails(getDoc(doc(db,"playgroundEligibility/student-play/audits/event-a")));
  }
});

test("bookstore download editions require a verified test entitlement and explicit release permission",async()=>{
  await seed("users/download-admin",profile("download-admin","super_admin"));
  await seed("bookstoreEntitlements/download-buyer/books/download-book",{status:"active",mode:"test"});
  await seed("bookstoreEntitlements/download-revoked/books/download-book",{status:"revoked",mode:"test"});
  await seed("bookstoreEntitlements/download-live/books/download-book",{status:"active",mode:"live"});
  const path="bookstoreContent/download-book/downloads/text";
  await seed(path,{status:"released",mode:"test",downloadAllowed:true,body:"Synthetic edition"});
  const buyer=testEnv.authenticatedContext("download-buyer").firestore();
  const admin=testEnv.authenticatedContext("download-admin").firestore();
  await assertSucceeds(getDoc(doc(buyer,path)));
  for(const db of [testEnv.unauthenticatedContext().firestore(),admin,...["download-revoked","download-live","download-other"].map(uid=>testEnv.authenticatedContext(uid).firestore())]){
    await assertFails(getDoc(doc(db,path)));
  }
  for(const db of [buyer,admin]){
    await assertFails(getDocs(collection(db,"bookstoreContent/download-book/downloads")));
    await assertFails(updateDoc(doc(db,path),{downloadAllowed:true}));
    await assertFails(setDoc(doc(db,"bookstoreContent/download-book/downloads/forged"),{status:"released"}));
  }
  await seed(path,{status:"released",mode:"test",downloadAllowed:false,body:"Synthetic edition"});
  await assertFails(getDoc(doc(buyer,path)));
  await seed(path,{status:"draft",mode:"test",downloadAllowed:true,body:"Synthetic edition"});
  await assertFails(getDoc(doc(buyer,path)));
  await seed(path,{status:"released",mode:"live",downloadAllowed:true,body:"Synthetic edition"});
  await assertFails(getDoc(doc(buyer,path)));
});


test("community academic records and nested consent evidence deny all direct client access",async()=>{
 await seed("users/academic-admin",profile("academic-admin","super_admin"));
 await seed("users/academic-school",profile("academic-school","school_admin"));
 await seed("communityAcademic/v1/records/record-a",{status:"approved"});
 await seed("communityAcademic/v1/consents/consent-a",{status:"verified"});
 for(const uid of ["academic-admin","academic-school"]){
  const db=testEnv.authenticatedContext(uid).firestore();
  const record=doc(db,"communityAcademic/v1/records/record-a");
  await assertFails(getDoc(record));
  await assertFails(updateDoc(record,{status:"rejected"}));
  await assertFails(deleteDoc(record));
  await assertFails(setDoc(doc(db,"communityAcademic/v1/receipts/forged"),{active:true}));
  await assertFails(getDoc(doc(db,"communityAcademic/v1/consents/consent-a")));
 }
});


test("institutional finance records and nested grants deny direct clients",async()=>{
 await seed("users/finance-admin",profile("finance-admin","super_admin"));
 await seed("users/finance-staff",profile("finance-staff","admin"));
 await seed("institutionalFinance/v1/funds/fund-a",{balanceMinor:100});
 await seed("institutionalFinance/v1/access/finance-admin",{active:true});
 for(const uid of ["finance-admin","finance-staff"]){
  const db=testEnv.authenticatedContext(uid).firestore();
  const fund=doc(db,"institutionalFinance/v1/funds/fund-a");
  await assertFails(getDoc(fund));
  await assertFails(updateDoc(fund,{balanceMinor:0}));
  await assertFails(deleteDoc(fund));
  await assertFails(setDoc(doc(db,"institutionalFinance/v1/evidence/forged"),{status:"verified"}));
  await assertFails(getDoc(doc(db,"institutionalFinance/v1/access/finance-admin")));
 }
});

test("private personal library requires owner approval and cannot issue entitlements", async ()=>{
 await seed("users/reader-a",profile("reader-a","student"));
 await seed("users/reader-b",profile("reader-b","student"));
 await seed("users/admin",profile("admin","super_admin"));
 const own=testEnv.authenticatedContext("reader-a").firestore(),other=testEnv.authenticatedContext("reader-b").firestore(),admin=testEnv.authenticatedContext("admin").firestore(),guest=testEnv.unauthenticatedContext().firestore();
 const path="libraryPersonal/reader-a/books/book-one";
 await assertSucceeds(setDoc(doc(own,path),{favorite:true,updatedAt:serverTimestamp()}));
 await assertSucceeds(setDoc(doc(own,path),{sectionId:"chapter-1",voiceId:"bf_emma",seconds:42,updatedAt:serverTimestamp()},{merge:true}));
 await assertSucceeds(getDoc(doc(own,path)));
 await assertSucceeds(getDocs(query(collection(own,"libraryPersonal/reader-a/books"),limit(200))));
 await assertFails(getDocs(collection(own,"libraryPersonal/reader-a/books")));
 for(const db of [other,admin,guest]){
  await assertFails(getDoc(doc(db,path)));
  await assertFails(setDoc(doc(db,path),{favorite:true,updatedAt:serverTimestamp()}));
  await assertFails(deleteDoc(doc(db,path)));
 }
 await assertFails(setDoc(doc(own,path),{favorite:true,entitlement:"active",updatedAt:serverTimestamp()}));
 await assertFails(setDoc(doc(own,path),{sectionId:"chapter-1",seconds:42,updatedAt:serverTimestamp()}));
 await assertFails(setDoc(doc(own,path),{sectionId:"chapter-1",voiceId:"bf_emma",seconds:-1,updatedAt:serverTimestamp()}));
 await assertSucceeds(deleteDoc(doc(own,path)));
});


test("reserved library metadata is visible while manuscripts require current approved membership",async()=>{
 const listing={title:"Reserved workbook",status:"published",accessType:"members",contentVersion:"v1",price:0};
 await seed("books/reserved-book",listing);await seed("memberLibraryContent/reserved-book",{status:"released",contentVersion:"v1",chapters:[{title:"Private",body:"Private fixture"}]});
 await seed("users/member-a",profile("member-a","student"));await seed("users/pending-a",{...profile("pending-a","student"),status:"pending"});await seed("users/admin-a",profile("admin-a","super_admin"));
 const guest=testEnv.unauthenticatedContext().firestore(),member=testEnv.authenticatedContext("member-a").firestore(),pending=testEnv.authenticatedContext("pending-a").firestore(),admin=testEnv.authenticatedContext("admin-a").firestore(),unknown=testEnv.authenticatedContext("unknown-a").firestore();
 for(const db of [guest,member,pending,admin,unknown])await assertSucceeds(getDoc(doc(db,"books/reserved-book")));
 for(const db of [guest,pending,unknown])await assertFails(getDoc(doc(db,"memberLibraryContent/reserved-book")));
 await assertSucceeds(getDoc(doc(member,"memberLibraryContent/reserved-book")));
 for(const db of [member,admin]){await assertFails(getDocs(collection(db,"memberLibraryContent")));await assertFails(setDoc(doc(db,"memberLibraryContent/forged"),{status:"released"}));await assertFails(updateDoc(doc(db,"memberLibraryContent/reserved-book"),{contentVersion:"v2"}));await assertFails(updateDoc(doc(db,"books/reserved-book"),{accessType:"free"}));await assertFails(deleteDoc(doc(db,"books/reserved-book")));await assertFails(setDoc(doc(db,"books/member-forged"),listing));}
 await seed("books/reserved-book",{...listing,contentVersion:"v2"});await assertFails(getDoc(doc(member,"memberLibraryContent/reserved-book")));
 await seed("books/reserved-book",{...listing,status:"draft"});await assertFails(getDoc(doc(member,"memberLibraryContent/reserved-book")));
 await seed("books/reserved-book",listing);await seed("users/member-a",{...profile("member-a","student"),status:"suspended"});await assertFails(getDoc(doc(member,"memberLibraryContent/reserved-book")));
});

test("personal community study masks are owner-only, bounded, transactional and not grades", async () => {
  await seed("users/student-a", profile("student-a", "student"));
  await seed("users/student-b", profile("student-b", "student"));
  await seed("users/admin-a", profile("admin-a", "admin"));
  await seed("users/pending-a", {...profile("pending-a", "student"),status:"pending",approved:false});
  const db = testEnv.authenticatedContext("student-a").firestore();
  const second = testEnv.authenticatedContext("student-a").firestore();
  const id = "jss-2-digital-technologies-t1";
  const path = "communityStudyProgress/student-a/plans/"+id;
  const value = mask => ({kind:"unreviewed-study-markers-v1",mask});
  const ref=doc(db,path);
  await assertSucceeds(setDoc(ref,value(1)));
  await assertSucceeds(Promise.all([db,second].map((client,i)=>runTransaction(client,async tx=>{
    const d=doc(client,path),snap=await tx.get(d);
    tx.set(d,value(snap.data().mask | (1 << (i+1))));
  }))));
  assert.equal((await assertSucceeds(getDoc(doc(second,path)))).data().mask,7);
  await assertSucceeds(getDocs(query(collection(second,"communityStudyProgress/student-a/plans"),limit(702))));
  await assertFails(getDocs(collection(second,"communityStudyProgress/student-a/plans")));
  await assertFails(getDocs(query(collection(second,"communityStudyProgress/student-a/plans"),limit(703))));
  for(const context of [testEnv.unauthenticatedContext(),testEnv.authenticatedContext("student-b"),testEnv.authenticatedContext("admin-a"),testEnv.authenticatedContext("pending-a")]){
    const other=context.firestore();
    await assertFails(getDoc(doc(other,path)));
    await assertFails(setDoc(doc(other,path),value(4)));
    await assertFails(deleteDoc(doc(other,path)));
  }
  const pending=testEnv.authenticatedContext("pending-a").firestore();
  await assertFails(setDoc(doc(pending,"communityStudyProgress/pending-a/plans/"+id),value(1)));
  for(const mask of [0,1024,-1,1.5,"1"])await assertFails(setDoc(ref,value(mask)));
  await assertFails(setDoc(ref,{...value(1),score:100}));
  await assertFails(setDoc(ref,{...value(1),kind:"official-grade"}));
  await assertFails(setDoc(doc(db,"communityStudyProgress/student-a/plans/jss-2-fake-subject-t1"),value(1)));
  await assertFails(setDoc(doc(db,"communityStudyProgress/student-a/plans/nursery-1-physics-t1"),value(1)));
  await assertFails(setDoc(doc(db,"communityStudyProgress/student-a/plans/primary-1-core-t4"),value(1)));
  const core=doc(db,"communityStudyProgress/student-a/plans/primary-1-core-t1");
  await assertSucceeds(setDoc(core,value(1048575)));
  await assertFails(setDoc(core,value(1048576)));
  await assertSucceeds(deleteDoc(ref));
  assert.equal((await assertSucceeds(getDoc(doc(second,path)))).exists(),false);
  await seed("users/student-a",{...profile("student-a","student"),status:"suspended",approved:false});
  await assertFails(getDoc(core));await assertFails(setDoc(core,value(1)));await assertFails(deleteDoc(core));
});


test("school commercial records, audit history and evidence indexes are server-only for every client role", async ()=>{
  const paths=["schoolCommercial/v1/schools/a","schoolCommercial/v1/schools/a/audits/1","schoolCommercial/v1/evidence/fixture"];
  for(const path of paths)await seed(path,{schoolId:"a",revision:1});
  for(const [uid,role] of [["seller","super_admin"],["reviewer","admin"],["school-admin","school_admin"],["student","student"]]){
    await seed("users/"+uid,profile(uid,role,"a"));
    const db=testEnv.authenticatedContext(uid).firestore();
    for(const path of paths){await assertFails(getDoc(doc(db,path)));await assertFails(updateDoc(doc(db,path),{revision:99}));await assertFails(deleteDoc(doc(db,path)));}
    await assertFails(setDoc(doc(db,"schoolCommercial/v1/schools/b"),{revision:1}));
  }
});


test("approval digest recipient consent and delivery state cannot be read or forged by any Firebase client",async()=>{
  await seed("adminApprovalAlertRecipients/registry",{slots:[{uid:"alert-admin",expiresAt:9999999999999}]});
  await seed("adminApprovalAlertPreferences/alert-admin",{enabled:true,recipient:"synthetic@example.test",delivery:{state:"accepted"}});
  for(const [uid,role] of [["alert-member","student"],["alert-school","school_admin"],["alert-ordinary-admin","admin"],["alert-admin","super_admin"]]){
    await seed("users/"+uid,profile(uid,role));
    const db=testEnv.authenticatedContext(uid).firestore();
    for(const path of ["adminApprovalAlertRecipients/registry","adminApprovalAlertPreferences/alert-admin"]){
      await assertFails(getDoc(doc(db,path)));
      await assertFails(setDoc(doc(db,path),{enabled:true,recipient:"forged@example.test"}));
      await assertFails(updateDoc(doc(db,path),{enabled:false}));
      await assertFails(deleteDoc(doc(db,path)));
    }
  }
});

test("deletion requests and independent reviewer grants are server-only even for central admins",async()=>{
 await seed("users/reviewer",profile("reviewer","volunteer"));
 await seed("users/central",profile("central","super_admin"));
 await seed("users/learner",profile("learner","student"));
 const paths=["accountDeletionRequests/learner","accountDeletionRequests/learner/audits/1","accountDeletionReviewGrants/reviewer"];
 for(const path of paths)await seed(path,{synthetic:true});
 for(const uid of ["reviewer","central","learner"]){
  const db=testEnv.authenticatedContext(uid).firestore();
  for(const path of paths){
   await assertFails(getDoc(doc(db,path)));
   await assertFails(updateDoc(doc(db,path),{synthetic:false}));
   await assertFails(deleteDoc(doc(db,path)));
  }
  for(const name of ["accountDeletionRequests","accountDeletionReviewGrants"]){
   await assertFails(getDocs(collection(db,name)));
   await assertFails(setDoc(doc(db,name+"/new"),{synthetic:true}));
  }
 }
});
