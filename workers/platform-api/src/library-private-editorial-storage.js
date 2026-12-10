import { createEditorialRevisionBridge } from "./library-editorial-revision-bridge.js";

// Unwired private storage adapter. The injected readers own source provenance,
// authoritative candidate selection, and canonical reviewer assignment/approval.
// They must read immutable server-owned data via the same retryable transaction;
// never accept a queue/form object, legacy approval, or authorization from a caller.
const ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}(?![\s\S])/;
const validId = value => typeof value === "string" && ID.test(value);
const validVersion = value => Number.isSafeInteger(value) && value > 0;
const missing = value => value === null || value === undefined;
const conflict = () => Object.assign(new Error("Private editorial state changed; refresh and review again."), {status:409});
function requireState(condition) { if (!condition) throw conflict(); }

function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.keys(value).sort().map(key=>[key,canonical(value[key])]));
  }
  return value;
}
function matchesStored(actual, expected, docId) {
  if (missing(actual) || typeof actual !== "object" || Array.isArray(actual)) return false;
  // The existing Firestore helper decorates reads with the document-key id.
  const fields = {...actual};
  if (Object.hasOwn(fields,"id")) {
    if (fields.id!==docId) return false;
    delete fields.id;
  }
  return JSON.stringify(canonical(fields))===JSON.stringify(canonical(expected));
}

const root = bookId => "libraryEditorial/" + bookId;
const paths = (bookId,revisionId) => ({
  pointer:root(bookId),
  manifest:root(bookId)+"/frozenManifests/"+revisionId,
  revision:root(bookId)+"/revisions/"+revisionId,
  review:root(bookId)+"/reviews/"+revisionId
});

export function createPrivateEditorialStorage({
  transact, readTrustedCandidate, readTrustedDecision, readTrustedAssignment, approvedFreeSourceUrls=[]
}={}) {
  if ([transact,readTrustedCandidate,readTrustedDecision,readTrustedAssignment].some(fn=>typeof fn!=="function") ||
      !Array.isArray(approvedFreeSourceUrls)) throw new TypeError("Trusted transactional editorial readers are required.");
  const allowedUrls = [...approvedFreeSourceUrls];

  // Both commands MUST be behind authorized staff routes if a future adapter
  // is wired. Their replies are identifiers and state only, not private rows.
  async function apply(bookId,expectedCandidateVersion,finalizing) {
    requireState(validId(bookId)&&validVersion(expectedCandidateVersion));
    return transact(async tx=>{
      // Bind one bridge instance to this exact transaction/attempt. The
      // provider must retry on any concurrent update to its read set.
      const decisionProof=[];
      const bridge=createEditorialRevisionBridge({
        approvedFreeSourceUrls:allowedUrls,
        withSnapshot:fn=>fn({
          getCandidate:id=>readTrustedCandidate(tx,id),
          getDecision:async(id,r,kind)=>{
            const d=await readTrustedDecision(tx,id,r,kind);
            if (d) decisionProof.push([kind,d.revisionDigest,d.reviewerUid,d.evidenceId,d.reviewedAt]);
            return d;
          },
          getAssignment:(id,r,kind,uid)=>readTrustedAssignment(tx,id,r,kind,uid),
          getFrozenManifest:(id,r)=>tx.get(paths(id,r).manifest)
        })
      });

      if (!finalizing) {
        const frozen=await bridge.freeze(bookId,expectedCandidateVersion);
        const {revisionId}=frozen.identity;
        const p=paths(bookId,revisionId);
        const existing=await tx.get(p.manifest);
        if (!missing(existing)) requireState(matchesStored(existing,frozen,revisionId));
        else {
          // Even legacy/partial states may never reuse an immutable ID.
          requireState(missing(await tx.get(p.revision)) && missing(await tx.get(p.review)));
          tx.set(p.manifest,frozen);
        }
        return {bookId,revisionId,candidateVersion:expectedCandidateVersion,state:"frozen",replayed:!missing(existing)};
      }

      const {candidate,revision,review}=await bridge.finalize(bookId,expectedCandidateVersion);
      // Bind the exact accepted decision evidence to the immutable review,
      // without persisting its internal references outside the decision store.
      const bytes=new TextEncoder().encode(JSON.stringify(["speakout-editorial-decisions-v1",decisionProof]));
      const hash=new Uint8Array(await crypto.subtle.digest("SHA-256",bytes));
      const storedReview={...review,evidenceDigest:Array.from(hash,x=>x.toString(16).padStart(2,"0")).join("")};
      const {revisionId}=revision;
      const p=paths(bookId,revisionId);
      const current=await tx.get(p.pointer);
      const priorRevision=await tx.get(p.revision);
      const priorReview=await tx.get(p.review);
      const replayed=!missing(priorRevision)||!missing(priorReview);
      if (replayed) {
        requireState(matchesStored(priorRevision,revision,revisionId)&&
          matchesStored(priorReview,storedReview,revisionId)&&matchesStored(current,candidate,bookId));
      } else {
        requireState(missing(current) || (
          current.bookId===bookId && validId(current.currentRevisionId) &&
          current.currentRevisionId!==revisionId && validVersion(current.candidateVersion) &&
          current.candidateVersion<expectedCandidateVersion
        ));
        // Read-absence + commit on a serializable transaction provides
        // create-only semantics even though the existing helper spells it set.
        tx.set(p.revision,revision);
        tx.set(p.review,storedReview);
        tx.set(p.pointer,candidate);
      }
      return {bookId,revisionId,candidateVersion:expectedCandidateVersion,state:"approved_privately",replayed};
    });
  }
  return Object.freeze({prepare:(id,v)=>apply(id,v,false),finalize:(id,v)=>apply(id,v,true)});
}
