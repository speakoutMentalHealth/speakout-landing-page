import { auth } from "./firebase-config.js";
import { PLATFORM_API_BASE as configuredApiBase } from "./platform-config.js";

/* Public, non-secret deployment setting. Set this to the production
   Cloudflare Worker origin only after that Worker has been deployed. */
export const PLATFORM_API_BASE = String(configuredApiBase || "").replace(/\/$/, "");

function endpoint(path) {
  if (!PLATFORM_API_BASE) {
    throw new Error(
      "Secure learning is temporarily unavailable while the production API is being configured."
    );
  }
  return `${PLATFORM_API_BASE}${path.startsWith("/") ? path : `/${path}`}`;
}

async function authorizationHeader() {
  const user = auth.currentUser;
  if (!user) throw new Error("You must be signed in.");
  return `Bearer ${await user.getIdToken()}`;
}

async function parseResponse(response) {
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(body.error || body.message || "The secure service could not complete this request.");
    error.status = response.status;
    error.responseType = response.headers.get("content-type") || "";
    throw error;
  }
  return body;
}

function withSupportContext(payload = {}) {
  if (typeof window === "undefined" || typeof localStorage === "undefined") {
    return payload;
  }

  const supportSchoolId = String(localStorage.getItem("speakoutSupportSchoolId") || "").trim();
  const supportSchoolCode = String(localStorage.getItem("speakoutSupportSchoolCode") || "").trim();

  if (!supportSchoolId && !supportSchoolCode) {
    return payload;
  }

  return {
    ...payload,
    __supportSchoolId: supportSchoolId,
    __supportSchoolCode: supportSchoolCode
  };
}

export async function platformRequest(path, payload = {}) {
  const response = await fetch(endpoint(path), {
    method: "POST",
    headers: {
      Authorization: await authorizationHeader(),
      "Content-Type": "application/json"
    },
    body: JSON.stringify(withSupportContext(payload)),
    credentials: "omit",
    cache: "no-store"
  });
  return parseResponse(response);
}

export async function publicPlatformRequest(path, payload = {}) {
  const response = await fetch(endpoint(path), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    credentials: "omit"
  });
  return parseResponse(response);
}

export async function submitExternalLearning(file, fields) {
  if (!(file instanceof File)) throw new Error("Select a file to upload.");
  const form = new FormData();
  form.append("file", file);
  for (const [key, value] of Object.entries(fields || {})) form.append(key, String(value ?? ""));
  const response = await fetch(endpoint("/v1/external-learning/submit"), {
    method: "POST",
    headers: { Authorization: await authorizationHeader() },
    body: form,
    credentials: "omit"
  });
  return parseResponse(response);
}

export const externalLearningApi = {
  status: courseId => platformRequest("/v1/external-learning/status", { courseId }),
  start: courseId => platformRequest("/v1/external-learning/start", { courseId }),
  submit: submitExternalLearning
};

export const credentialApi = {
  list: () => platformRequest("/v1/credentials/list"),
  submit: payload => platformRequest("/v1/credentials/submit", payload)
};

export const certificateApi = {
  verify: certificateId => publicPlatformRequest("/v1/public/certificates/verify", { certificateId })
};

export async function retrieveEvidence(recordId) {
  const response = await fetch(endpoint("/v1/admin/media/evidence"), {
    method: "POST",
    headers: {
      Authorization: await authorizationHeader(),
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ recordId }),
    credentials: "omit",
    cache: "no-store"
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error || body.message || "The evidence could not be retrieved securely.");
  }
  return response.blob();
}

export const learningApi = {
  dashboard: () => platformRequest("/v1/learning/dashboard"),
  enroll: courseId => platformRequest("/v1/learning/enroll", { courseId }),
  state: courseId => platformRequest("/v1/learning/state", { courseId }),
  completeLesson: (courseId, lessonId) =>
    platformRequest("/v1/learning/lessons/complete", { courseId, lessonId }),
  assessment: (courseId, type, moduleIndex = null) =>
    platformRequest("/v1/learning/assessments/get", { courseId, type, moduleIndex }),
  submitAssessment: (courseId, type, moduleIndex, answers) =>
    platformRequest("/v1/learning/assessments/submit", { courseId, type, moduleIndex, answers })
};


function appendSupportContextToForm(form) {
  if (typeof window === "undefined" || typeof localStorage === "undefined") return form;
  const supportSchoolId = String(localStorage.getItem("speakoutSupportSchoolId") || "").trim();
  const supportSchoolCode = String(localStorage.getItem("speakoutSupportSchoolCode") || "").trim();
  if (supportSchoolId) form.append("__supportSchoolId", supportSchoolId);
  if (supportSchoolCode) form.append("__supportSchoolCode", supportSchoolCode);
  return form;
}

async function uploadAcademicResult(file, fields = {}) {
  if (!(file instanceof File)) throw new Error("Select a result file to upload.");
  const form = new FormData();
  form.append("file", file);
  for (const [key, value] of Object.entries(fields || {})) {
    form.append(key, String(value ?? ""));
  }
  appendSupportContextToForm(form);
  const response = await fetch(endpoint("/v1/academic-results/upload"), {
    method: "POST",
    headers: { Authorization: await authorizationHeader() },
    body: form,
    credentials: "omit"
  });
  return parseResponse(response);
}

async function downloadAcademicResult(resultId) {
  const response = await fetch(endpoint("/v1/academic-results/download"), {
    method: "POST",
    headers: {
      Authorization: await authorizationHeader(),
      "Content-Type": "application/json"
    },
    body: JSON.stringify(withSupportContext({ resultId })),
    credentials: "omit",
    cache: "no-store"
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error || body.message || "The result could not be downloaded.");
  }
  return response.blob();
}

export const academicResultsApi = {
  schoolList: () => platformRequest("/v1/academic-results/school/list"),
  parentList: () => platformRequest("/v1/academic-results/parent/list"),
  savePolicy: policy => platformRequest("/v1/academic-results/policy", policy),
  upload: uploadAcademicResult,
  setFeeClearance: (resultId, status) =>
    platformRequest("/v1/academic-results/fee-clearance", { resultId, status }),
  setPublication: (resultId, status) =>
    platformRequest("/v1/academic-results/publication", { resultId, status }),
  generatePin: resultId =>
    platformRequest("/v1/academic-results/pin/generate", { resultId }),
  revokePin: resultId =>
    platformRequest("/v1/academic-results/pin/revoke", { resultId }),
  unlock: (resultId, pin) =>
    platformRequest("/v1/academic-results/parent/unlock", { resultId, pin }),
  download: downloadAcademicResult
};

export const parentMembershipPilotApi = {
  status: () => platformRequest("/v1/parent-membership-pilot/status"),
  request: () => platformRequest("/v1/parent-membership-pilot/request"),
  review: payload => platformRequest("/v1/parent-membership-pilot/review",payload)
};

export const communityEnrolmentApi = {
  status: () => platformRequest("/v1/community-enrolment/status"),
  register: payload => platformRequest("/v1/community-enrolment/register", payload),
  read: payload => platformRequest("/v1/community-enrolment/read", payload)
};

export const roleApi = {
  overview: subjectId => platformRequest("/v1/roles/overview", subjectId ? { subjectId } : {}),
  updateSchoolUserStatus: (userId, status) =>
    platformRequest("/v1/roles/school/users/status", { userId, status }),
  schoolRoster: () =>
    platformRequest("/v1/roles/school/roster/list"),
  importSchoolRoster: students =>
    platformRequest("/v1/roles/school/roster/import", { students }),
  findStudentForParentLink: search =>
    platformRequest("/v1/roles/parent-links/find-student", { search }),
  requestParentStudentLink: (studentId, relationship, note) =>
    platformRequest("/v1/roles/parent-links/request", { studentId, relationship, note }),
  updateParentStudentLink: (linkId, status) =>
    platformRequest("/v1/roles/parent-links/status", { linkId, status })
};

export const onboardingApi = {
  notifyRegistration: () => platformRequest("/v1/onboarding/account-email"),
  resolveSchool: schoolCode =>
    publicPlatformRequest("/v1/public/schools/resolve-code", { schoolCode }),
  registerSchool: payload =>
    publicPlatformRequest("/v1/public/schools/register", payload),
  joinSchool: payload =>
    platformRequest("/v1/onboarding/school-user", payload),
  requestStudentAffiliation: (schoolCode, registrationNumber) =>
    platformRequest("/v1/onboarding/student-affiliation", { schoolCode, registrationNumber }),
  listStudentAffiliations: () => platformRequest("/v1/onboarding/student-affiliation/list"),
  reviewStudentAffiliation: (userId, decision) =>
    platformRequest("/v1/onboarding/student-affiliation/review", { userId, decision }),
  activateSchoolAdmin: payload =>
    platformRequest("/v1/onboarding/school-admin", payload)
};

export const adminApi = {
  notifyAccount: (userId,kind,confirmLegacyRecipient=false) =>
    platformRequest("/v1/admin/users/account-email",{userId,kind,confirmLegacyRecipient}),
  linkFacilitatorSchool: payload => platformRequest("/v1/admin/users/link-facilitator-school", payload),
  trafficSummary: period => platformRequest("/v1/admin/traffic/summary", { period }),
  retrieveEvidence,
  startSchoolSupport: schoolId =>
    platformRequest("/v1/admin/support/school/start", { schoolId }),
  endSchoolSupport: schoolId =>
    platformRequest("/v1/admin/support/school/end", { schoolId }),
  updateSchoolStatus: (schoolId, status) =>
    platformRequest("/v1/admin/schools/status", { schoolId, status }),
  deleteSchool: schoolId =>
    platformRequest("/v1/admin/schools/delete", { schoolId }),
  listExternalLearning: () => platformRequest("/v1/admin/external-learning/list"),
  listCredentials: () => platformRequest("/v1/admin/credentials/list"),
  reviewCredential: (recordId, decision, note) =>
    platformRequest("/v1/admin/credentials/review", { recordId, decision, note }),
  repairCertificateNames: () => platformRequest("/v1/admin/certificates/repair-names"),
  publishRichCourse: course => platformRequest("/v1/admin/courses/publish-rich", { course }),
  reviewBook: (submissionId, decision, note) =>
    platformRequest("/v1/admin/book-submissions/review", { submissionId, decision, note }),
  reviewExternalCertificate: (recordId, decision, note) =>
    platformRequest("/v1/admin/external-learning/review", { recordId, decision, note }),
  upsertContent: (collection, id, record) =>
    platformRequest("/v1/admin/content/upsert", { collection, id, record }),
  setContentStatus: (collection, id, status) =>
    platformRequest("/v1/admin/content/status", { collection, id, status }),
  deleteContent: (collection, id) =>
    platformRequest("/v1/admin/content/delete", { collection, id }),
  tvCuratorState: () =>
    platformRequest("/v1/admin/tv-curator/list"),
  saveTvCuratorSource: (source, id = "") =>
    platformRequest("/v1/admin/tv-curator/source/save", { source, id }),
  deleteTvCuratorSource: id =>
    platformRequest("/v1/admin/tv-curator/source/delete", { id }),
  syncTvCurator: (id = "", cursor = 0) =>
    platformRequest("/v1/admin/tv-curator/sync", id ? { id } : { cursor }),
  saveTvCuratorDiscovery: (discovery, id = "") =>
    platformRequest("/v1/admin/tv-curator/discovery/save", { discovery, id }),
  deleteTvCuratorDiscovery: id =>
    platformRequest("/v1/admin/tv-curator/discovery/delete", { id }),
  syncTvCuratorDiscovery: (id = "", cursor = 0) =>
    platformRequest("/v1/admin/tv-curator/discovery/sync", id ? { id } : { cursor }),
  reviewTvCuratorCandidate: (id, decision) =>
    platformRequest("/v1/admin/tv-curator/review", { id, decision })
};

/**
 * Secure programme handouts are always downloaded through the authenticated
 * Worker. No Cloudinary/R2 asset identifier is sent to a facilitator.
 */
async function uploadProgrammeMaterial(file, fields = {}) {
  if (!(file instanceof File)) throw new Error("Select a material file.");
  const form = new FormData();
  form.append("file", file);
  for (const [key, value] of Object.entries(fields)) form.append(key, String(value ?? ""));
  appendSupportContextToForm(form);
  const response = await fetch(endpoint("/v1/programme-materials/upload"), {
    method:"POST", headers:{Authorization:await authorizationHeader()},
    body:form, credentials:"omit", cache:"no-store"
  });
  return parseResponse(response);
}

async function downloadProgrammeMaterial(materialId) {
  const response = await fetch(endpoint("/v1/programme-materials/download"), {
    method:"POST",
    headers:{Authorization:await authorizationHeader(), "Content-Type":"application/json"},
    body:JSON.stringify({materialId}),
    credentials:"omit", cache:"no-store"
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error || "Unable to download this programme material.");
  }
  return response.blob();
}

export const programmeMaterialsApi = {
  list: programmeId => platformRequest("/v1/programme-materials/list", {programmeId}),
  upload: uploadProgrammeMaterial,
  download: downloadProgrammeMaterial,
  archive: materialId => platformRequest("/v1/programme-materials/archive", {materialId})
};


// Private weekly delivery reports; all role and programme checks run server-side.
export const programmeReportsApi = {
  list: programmeId => platformRequest("/v1/programme-reports/list",{programmeId}),
  candidates: programmeId => platformRequest("/v1/programme-reports/candidates",{programmeId}),
  submit: payload => platformRequest("/v1/programme-reports/submit",payload),
  review: (programmeId,reportId,decision,note) =>
    platformRequest("/v1/programme-reports/review",{programmeId,reportId,decision,note}),
  supervisor: (programmeId,supervisorId,action) =>
    platformRequest("/v1/programme-reports/supervisor",{programmeId,supervisorId,action})
};

export const studentVolunteeringApi=(action,payload={})=>platformRequest("/v1/student-volunteering/"+action,payload);

// Private bookstore files are requested by ID and format; no public URLs are issued.
export async function uploadBookstoreTestEdition({bookId,format,file,fileReviewed}){
  if(!(file instanceof File))throw new Error("Select a test edition file.");
  const form=new FormData();
  form.append("bookId",bookId);form.append("format",format);form.append("fileReviewed",String(fileReviewed===true));form.append("file",file);
  const response=await fetch(endpoint("/v1/bookstore/author-test/admin-upload-edition"),{method:"POST",headers:{Authorization:await authorizationHeader()},body:form,credentials:"omit",cache:"no-store"});
  return parseResponse(response);
}
export async function downloadBookstoreTestEdition(bookId,format){
  const response=await fetch(endpoint("/v1/bookstore/test/download-edition"),{method:"POST",headers:{Authorization:await authorizationHeader(),"Content-Type":"application/json"},body:JSON.stringify({bookId,format}),credentials:"omit",cache:"no-store"});
  if(!response.ok){const body=await response.json().catch(()=>({}));throw new Error(body.error||"This edition is unavailable.");}
  const expected=format==="pdf"?"application/pdf":"application/epub+zip";
  if(response.headers.get("content-type")?.split(";")[0]!==expected)throw new Error("Unexpected edition format.");
  const blob=await response.blob();
  if(!blob.size||blob.size>10*1024*1024)throw new Error("Invalid edition size.");
  return blob;
}

export const schoolCommercialApi={request:payload=>platformRequest("/v1/school-commercial",payload)};
