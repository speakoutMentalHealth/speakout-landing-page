// Unwired private e-library bridge. All records come from a server-owned snapshot.
// This produces private #564 records only. The future adapter must persist them
// atomically using compare-and-set on candidateVersion, and never overwrite an
// existing immutable revision/review. Consume finalize() inside trusted storage
// code only; its private output must never become a route response or a log.
// No release command or public write is made.
const ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}(?![\s\S])/;
const UID = /^[A-Za-z0-9][A-Za-z0-9_:-]{0,127}(?![\s\S])/;
const encoder = new TextEncoder();
const id = value => typeof value === "string" && ID.test(value);
const uid = value => typeof value === "string" && UID.test(value);
const version = value => Number.isSafeInteger(value) && value >= 1;
const obj = value => !!value && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype;
const fail = () => Object.assign(new Error("Private review evidence is incomplete or out of date."), {status:409});
const must = check => { if (!check) throw fail(); };
const copy = value => structuredClone(value);
const word = (value, max) => typeof value === "string" && value === value.trim() &&
  value.length > 0 && encoder.encode(value).byteLength <= max && !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(value);
const exact = (value, keys) => obj(value) && Reflect.ownKeys(value).every(k => keys.includes(k) &&
  "value" in Object.getOwnPropertyDescriptor(value,k));
const reviewedTimestamp = value => typeof value === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString()===value;
const metadataKeys = ["title","author","shortDescription","category","readingLevel","sourceUrl"];

function allowedUrl(value, trustedUrls) {
  if (!word(value,512) || !trustedUrls.has(value)) return false;
  try {
    const u = new URL(value);
    return u.protocol === "https:" && u.href === value && !u.username && !u.password && !u.search && !u.hash;
  } catch { return false; }
}

async function digest(value) {
  const bytes = encoder.encode(JSON.stringify(value));
  must(bytes.byteLength <= 800000);
  const code = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(code), x => x.toString(16).padStart(2,"0")).join("");
}

export function createEditorialRevisionBridge({withSnapshot, approvedFreeSourceUrls=[]}={}) {
  if (typeof withSnapshot !== "function" || !Array.isArray(approvedFreeSourceUrls)) {
    throw new TypeError("Trusted editorial storage is required.");
  }
  const urls = new Set(approvedFreeSourceUrls);
  for (const u of urls) if (!allowedUrl(u,urls)) throw new TypeError("Invalid approved source URL.");

  async function load(snapshot, bookId, expectedCandidateVersion) {
    // Contract: snapshot is consistent and freshly opened; never build it from
    // #560 legacy submissions, client claims, or a publicly readable collection.
    const tuple = await snapshot.getCandidate(bookId);
    must(obj(tuple));
    const { binding:b, source:s, clinicalScope:c } = tuple;
    must(obj(b) && b.bookId === bookId && b.candidateVersion === expectedCandidateVersion &&
      id(b.intakeId) && id(b.revisionId) && id(b.sourceId) && uid(b.authorUid) &&
      version(b.sourceVersion) && version(b.metadataVersion) && id(b.clinicalPolicyId) &&
      version(b.clinicalPolicyVersion));
    must(obj(s) && s.status === "preverified" && s.sourceId === b.sourceId &&
      s.sourceVersion === b.sourceVersion && s.metadataVersion === b.metadataVersion &&
      s.intakeId === b.intakeId && s.authorUid === b.authorUid && s.bookId === b.bookId);
    must(obj(c) && c.status === "resolved" && c.policyId === b.clinicalPolicyId && c.policyVersion === b.clinicalPolicyVersion &&
      c.bookId === bookId && c.revisionId === b.revisionId && c.sourceId === b.sourceId &&
      c.sourceVersion === b.sourceVersion && c.metadataVersion === b.metadataVersion &&
      ["required","not_required"].includes(c.disposition));
    must(exact(s.metadata,metadataKeys) && word(s.metadata.title,200) && word(s.metadata.author,160));
    const metadata = { accessType:"free", title:s.metadata.title, author:s.metadata.author };
    for (const [key,max] of [["shortDescription",600],["category",64],["readingLevel",64]]) {
      if (Object.hasOwn(s.metadata,key)) {
        must(word(s.metadata[key],max));
        metadata[key]=s.metadata[key];
      }
    }
    let freeContent;
    if (s.kind === "approved_source_only") {
      must(allowedUrl(s.metadata.sourceUrl,urls) && s.chapters === undefined);
      metadata.sourceUrl=s.metadata.sourceUrl;
    } else {
      must(s.kind === "private_chapters" && s.metadata.sourceUrl === undefined &&
        Array.isArray(s.chapters) && s.chapters.length >= 1 && s.chapters.length <= 100);
      const seen = new Set();
      let textLength=0;
      freeContent = { bookId,revisionId:b.revisionId,format:"plain-text-chapters-v1",chapters:s.chapters.map(chapter=>{
        must(exact(chapter,["id","title","text"]) && id(chapter.id) && !seen.has(chapter.id) &&
          word(chapter.title,200) && word(chapter.text,64000));
        textLength+=chapter.text.length;
        must(textLength<=600000);
        seen.add(chapter.id);
        return {id:chapter.id,title:chapter.title,text:chapter.text};
      }) };
    }
    const identity = {
      bookId, revisionId:b.revisionId, candidateVersion:b.candidateVersion,
      intakeId:b.intakeId, authorUid:b.authorUid, sourceId:b.sourceId, sourceVersion:b.sourceVersion,
      metadataVersion:b.metadataVersion, sourceKind:s.kind, clinicalPolicyId:c.policyId,
      clinicalPolicyVersion:c.policyVersion, clinicalDisposition:c.disposition
    };
    const revisionDigest = await digest(["speakout-editorial-v1",identity,metadata,freeContent??null]);
    return {identity,revisionDigest,metadata,freeContent};
  }

  function request(bookId,expectedCandidateVersion,operation) {
    must(id(bookId) && version(expectedCandidateVersion));
    return withSnapshot(async snapshot=>operation(await load(snapshot,bookId,expectedCandidateVersion),snapshot));
  }

  async function freeze(bookId,expectedCandidateVersion) {
    return request(bookId,expectedCandidateVersion,({identity,revisionDigest})=>copy({identity,revisionDigest}));
  }

  async function finalize(bookId,expectedCandidateVersion) {
    return request(bookId,expectedCandidateVersion,async (fresh,snapshot)=>{
      const {identity:i,revisionDigest,metadata,freeContent}=fresh;
      const frozen=await snapshot.getFrozenManifest(bookId,i.revisionId);
      must(obj(frozen) && frozen.revisionDigest===revisionDigest &&
        exact(frozen.identity,Object.keys(i)) && Object.keys(i).every(key=>frozen.identity[key]===i[key]));
      const required=i.clinicalDisposition==="required";
      const roles=required?["editorial","rights","clinical"]:["editorial","rights"];
      const reviewers={};
      const seen=new Set([i.authorUid]);
      for (const role of roles) {
        const decision=await snapshot.getDecision(bookId,i.revisionId,role);
        must(obj(decision) && decision.bookId===bookId && decision.revisionId===i.revisionId &&
          decision.revisionDigest===revisionDigest && decision.kind===role && decision.status==="approved" &&
          uid(decision.reviewerUid) && !seen.has(decision.reviewerUid) && id(decision.evidenceId) && reviewedTimestamp(decision.reviewedAt));
        const assignment=await snapshot.getAssignment(bookId,i.revisionId,role,decision.reviewerUid);
        must(obj(assignment) && assignment.active===true && assignment.profileStatus==="approved" &&
          assignment.bookId===bookId && assignment.revisionId===i.revisionId &&
          assignment.revisionDigest===revisionDigest && assignment.reviewerUid===decision.reviewerUid &&
          assignment.kind===role && (role!=="clinical"||assignment.clinicallyQualified===true));
        seen.add(decision.reviewerUid);reviewers[role]=decision.reviewerUid;
      }
      const common={bookId,revisionId:i.revisionId,revisionDigest,clinicalReviewRequired:required};
      return copy({
        candidate:{bookId,currentRevisionId:i.revisionId,candidateVersion:i.candidateVersion,revisionDigest},
        revision:{...common,metadata,authorUid:i.authorUid,status:"approved",...(freeContent?{freeContent}:{})},
        review:{...common,accessType:"free",editorialReviewed:true,rightsReviewed:true,
          editorialReviewerUid:reviewers.editorial,rightsReviewerUid:reviewers.rights,
          clinicalReview:required?"approved":"not_required",...(required?{clinicalReviewerUid:reviewers.clinical}:{})}
      });
    });
  }
  return Object.freeze({freeze,finalize});
}
