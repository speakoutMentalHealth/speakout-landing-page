import assert from "node:assert/strict";
import test from "node:test";
import {createEditorialRevisionBridge} from "../workers/platform-api/src/library-editorial-revision-bridge.js";

const url="https://reading.example.test/book/fixture";
const base={bookId:"fixture",candidateVersion:2,intakeId:"intake-fixture",revisionId:"rev-fixture",
  authorUid:"fixture-author",sourceId:"source-fixture",sourceVersion:1,metadataVersion:3,
  clinicalPolicyId:"policy-fixture",clinicalPolicyVersion:1};
function harness({kind="private_chapters",disposition="not_required",policy=[]}={}) {
  const state={tuple:{binding:{...base},source:{
    bookId:base.bookId,intakeId:base.intakeId,sourceId:base.sourceId,authorUid:base.authorUid,
    sourceVersion:base.sourceVersion,metadataVersion:base.metadataVersion,status:"preverified",kind,
    metadata:{title:"Synthetic fixture",author:"Synthetic author",...(kind==="approved_source_only"?{sourceUrl:url}:{})},
    ...(kind==="private_chapters"?{chapters:[{id:"one",title:"Synthetic chapter",text:"Synthetic text."}]}:{})
  },clinicalScope:{status:"resolved",bookId:base.bookId,revisionId:base.revisionId,sourceId:base.sourceId,sourceVersion:base.sourceVersion,
    metadataVersion:base.metadataVersion,policyId:base.clinicalPolicyId,policyVersion:base.clinicalPolicyVersion,disposition}},
  manifest:null,decisions:{},assignments:{}};
  let reads=0;
  const bridge=createEditorialRevisionBridge({approvedFreeSourceUrls:policy,withSnapshot:async run=>{
    reads++;
    const view=structuredClone(state);
    return run({
      getCandidate:bookId=>bookId===base.bookId?view.tuple:null,
      getFrozenManifest:(bookId,revisionId)=>bookId===base.bookId&&revisionId===base.revisionId?view.manifest:null,
      getDecision:(_book,_revision,kind)=>view.decisions[kind],
      getAssignment:(_book,_revision,kind,actor)=>view.assignments[kind]?.reviewerUid===actor?view.assignments[kind]:null
    });
  }});
  async function makeReady(){
    state.manifest=await bridge.freeze(base.bookId,base.candidateVersion);
    for(const kind of ["editorial","rights",...(disposition==="required"?["clinical"]:[])]){
      const common={kind,bookId:base.bookId,revisionId:base.revisionId,
        revisionDigest:state.manifest.revisionDigest,reviewerUid:"fixture-"+kind};
      state.decisions[kind]={...common,status:"approved",evidenceId:"evidence-fixture",reviewedAt:"2026-12-10T00:00:00.000Z"};
      state.assignments[kind]={...common,active:true,profileStatus:"approved",clinicallyQualified:kind==="clinical"};
    }
  }
  return {state,bridge,makeReady,reads:()=>reads,finish:()=>bridge.finalize(base.bookId,base.candidateVersion)};
}
const conflict={name:"Error",status:409};

test("freeze is deterministic and exposes no source text; finalization returns private #564 shape only",async()=>{
  const h=harness();
  await h.makeReady();
  const frozen=await h.bridge.freeze(base.bookId,base.candidateVersion);
  assert.deepEqual(frozen,h.state.manifest);
  assert.match(frozen.revisionDigest,/^[a-f0-9]{64}$/);
  assert.doesNotMatch(JSON.stringify(frozen),/Synthetic text\.|Synthetic fixture/);
  const out=await h.finish();
  assert.deepEqual(Object.keys(out),["candidate","revision","review"]);
  assert.equal(out.candidate.currentRevisionId,base.revisionId);
  assert.deepEqual(out.revision.freeContent,{bookId:base.bookId,revisionId:base.revisionId,
    format:"plain-text-chapters-v1",chapters:[{id:"one",title:"Synthetic chapter",text:"Synthetic text."}]});
  assert.equal(out.revision.status,"approved");
  assert.equal(out.review.clinicalReview,"not_required");
  assert.equal(out.review.clinicalReviewRequired,false);
  assert.equal(out.review.revisionDigest,out.revision.revisionDigest);
  assert.equal(h.reads(),3);
});

test("frozen source, authoritative association, metadata and current candidate version cannot be substituted",async()=>{
  for(const alter of [
    h=>h.state.tuple.source.chapters[0].text="Substituted text",
    h=>h.state.tuple.source.metadata.title="Different title",
    h=>h.state.tuple.source.metadata.purchaseUrl="https://bad.example.test/",
    h=>h.state.tuple.source.authorUid="fixture-other",
    h=>h.state.tuple.source.intakeId="fixture-other",
    h=>h.state.tuple.source.sourceVersion++,
    h=>h.state.tuple.binding.candidateVersion++,
    h=>h.state.tuple.clinicalScope.revisionId="fixture-other",
    h=>h.state.tuple.clinicalScope.disposition="required"
  ]){
    const h=harness();await h.makeReady();alter(h);
    await assert.rejects(h.finish(),conflict);
  }
});

test("verified private source and explicit clinical policy are prerequisites even to freeze",async()=>{
  for(const alter of [
    h=>{h.state.tuple.source.status="approved";},
    h=>{h.state.tuple.source.chapters=[];},
    h=>{h.state.tuple.source.chapters[0].text="é".repeat(32001);},
    h=>{h.state.tuple.clinicalScope=null;},
    h=>{h.state.tuple.clinicalScope.status="pending";},
    h=>{h.state.tuple.clinicalScope.disposition="unknown";}
  ]){
    const h=harness();alter(h);
    await assert.rejects(h.bridge.freeze(base.bookId,base.candidateVersion),conflict);
  }
});

test("clinical-required must carry a qualified independent approval for the same frozen digest",async()=>{
  const h=harness({disposition:"required"});await h.makeReady();
  const out=await h.finish();
  assert.equal(out.review.clinicalReview,"approved");
  assert.equal(out.review.clinicalReviewerUid,"fixture-clinical");
  assert.equal(out.revision.clinicalReviewRequired,true);
  h.state.assignments.clinical.clinicallyQualified=false;
  await assert.rejects(h.finish(),conflict);
  h.state.assignments.clinical.clinicallyQualified=true;
  h.state.decisions.clinical.revisionDigest="0".repeat(64);
  await assert.rejects(h.finish(),conflict);
});

test("legacy attestations, no frozen revision, missing or inactive assignment, stale evidence and conflicted reviewers fail closed",async()=>{
  for(const alter of [
    h=>{h.state.manifest=null;},
    h=>{h.state.decisions.rights={rightsConfirmed:true,status:"approved"};},
    h=>{h.state.assignments.editorial.active=false;},
    h=>{h.state.assignments.rights.profileStatus="pending";},
    h=>{h.state.decisions.editorial.reviewedAt="not-a-date";},
    h=>{h.state.decisions.rights.reviewerUid=h.state.assignments.rights.reviewerUid="fixture-editorial";},
    h=>{h.state.decisions.rights.reviewerUid=h.state.assignments.rights.reviewerUid=base.authorUid;}
  ]){
    const h=harness();await h.makeReady();alter(h);
    await assert.rejects(h.finish(),conflict);
  }
});

test("source-only is explicit, exact server-approved and cannot conceal chapter data",async()=>{
  const u=harness({kind:"approved_source_only"});
  await assert.rejects(u.bridge.freeze(base.bookId,base.candidateVersion),conflict);
  const h=harness({kind:"approved_source_only",policy:[url]});await h.makeReady();
  const out=await h.finish();
  assert.equal(out.revision.metadata.sourceUrl,url);
  assert.equal(Object.hasOwn(out.revision,"freeContent"),false);
  h.state.tuple.source.chapters=[];
  await assert.rejects(h.finish(),conflict);
  assert.throws(()=>harness({policy:[url+"?token=synthetic"]}),TypeError);
});
