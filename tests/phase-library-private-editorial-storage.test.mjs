import assert from "node:assert/strict";
import test from "node:test";
import {createPrivateEditorialStorage} from "../workers/platform-api/src/library-private-editorial-storage.js";

const id="synthetic-book", rev="synthetic-rev", author="synthetic-author", v=2;
const p="libraryEditorial/"+id;
const manifest=p+"/frozenManifests/"+rev, revision=p+"/revisions/"+rev, review=p+"/reviews/"+rev;
const input="fixtureCandidates/"+id;
const evidence=(kind)=>"fixtureDecisions/"+kind;
const assigned=(kind)=>"fixtureAssignments/"+kind;
const proposed={
  binding:{bookId:id,candidateVersion:v,intakeId:"synthetic-intake",revisionId:rev,authorUid:author,
    sourceId:"synthetic-source",sourceVersion:1,metadataVersion:1,clinicalPolicyId:"synthetic-policy",clinicalPolicyVersion:1},
  source:{bookId:id,intakeId:"synthetic-intake",authorUid:author,sourceId:"synthetic-source",
    sourceVersion:1,metadataVersion:1,status:"preverified",kind:"private_chapters",
    metadata:{title:"Synthetic fixture",author:"Synthetic byline"},chapters:[{id:"intro",title:"Start",text:"Synthetic text."}]},
  clinicalScope:{status:"resolved",bookId:id,revisionId:rev,sourceId:"synthetic-source",sourceVersion:1,metadataVersion:1,
    policyId:"synthetic-policy",policyVersion:1,disposition:"not_required"}
};

function setup(){
  const data=new Map([[input,structuredClone(proposed)]]), committed=[];
  let epoch=0, beforeCommit=null, rejectCommit=false;
  const put=(path,value)=>{data.set(path,structuredClone(value));epoch++;};
  const transact=async run=>{
    for(let count=0;count<5;count++){
      const observed=epoch, snapshot=structuredClone(data), queued=[];
      const result=await run({
        get:path=>snapshot.has(path)?{id:path.split("/").at(-1),...structuredClone(snapshot.get(path))}:null,
        set:(path,value)=>queued.push([path,structuredClone(value)])
      });
      if(queued.length&&beforeCommit)await beforeCommit();
      if(observed!==epoch)continue;
      if(queued.length&&rejectCommit)throw Error("Synthetic commit failure");
      for(const [path,value] of queued){put(path,value);committed.push(path);}
      return result;
    }
    throw Error("Synthetic retry exhaustion");
  };
  const adapter=createPrivateEditorialStorage({transact,
    readTrustedCandidate:(tx,bookId)=>tx.get("fixtureCandidates/"+bookId),
    readTrustedDecision:(tx,_id,_rev,kind)=>tx.get(evidence(kind)),
    readTrustedAssignment:(tx,_id,_rev,kind)=>tx.get(assigned(kind))
  });
  async function ready(){
    await adapter.prepare(id,v);
    for(const kind of ["editorial","rights"]){
      const row={bookId:id,revisionId:rev,kind,revisionDigest:data.get(manifest).revisionDigest,reviewerUid:"fixture-"+kind};
      put(evidence(kind),{...row,status:"approved",evidenceId:"fixture-evidence",reviewedAt:"2026-12-10T00:00:00.000Z"});
      put(assigned(kind),{...row,active:true,profileStatus:"approved"});
    }
  }
  return {adapter,data,put,ready,committed,before:fn=>{beforeCommit=fn;},failCommit:()=>{rejectCommit=true;}};
}

test("create once and exact replay make no writes; snapshot id decoration is compatible",async()=>{
  const x=setup();
  await x.ready();
  assert.equal((await x.adapter.prepare(id,v)).replayed,true);
  assert.deepEqual(x.committed,[manifest]);
  const first=await x.adapter.finalize(id,v);
  assert.deepEqual(first,{bookId:id,revisionId:rev,candidateVersion:v,state:"approved_privately",replayed:false});
  assert.equal((await x.adapter.finalize(id,v)).replayed,true);
  assert.deepEqual(x.committed,[manifest,revision,review,p]);
  assert.match(x.data.get(review).evidenceDigest,/^[a-f0-9]{64}$/);
  assert.equal(x.data.get(p).currentRevisionId,rev);
  assert.ok(x.committed.every(path=>path===p||path.startsWith(p+"/")));
  assert.doesNotMatch(JSON.stringify(first),/Synthetic text|fixture-evidence/);
});

test("review evidence or source cannot be swapped on retry, even with equivalent approval flags",async()=>{
  const x=setup();await x.ready();await x.adapter.finalize(id,v);
  const rights=x.data.get(evidence("rights"));
  x.put(evidence("rights"),{...rights,evidenceId:"replacement-evidence"});
  await assert.rejects(x.adapter.finalize(id,v),{status:409});
  x.put(evidence("rights"),rights);
  const tuple=structuredClone(proposed);tuple.source.chapters[0].text="Changed synthetic text";
  x.put(input,tuple);
  await assert.rejects(x.adapter.prepare(id,v),{status:409});
  await assert.rejects(x.adapter.finalize(id,v),{status:409});
  assert.deepEqual(x.committed,[manifest,revision,review,p]);
});

test("cannot complete partial records, overwrite occupied immutable IDs or move candidate backwards",async()=>{
  for(const [path,value] of [[review,{bookId:id}],[revision,{bookId:id}],
    [p,{bookId:id,currentRevisionId:"later-revision",candidateVersion:v+1}]]){
    const x=setup();await x.ready();x.put(path,value);
    await assert.rejects(x.adapter.finalize(id,v),{status:409});
    assert.deepEqual(x.committed,[manifest]);
  }
  const x=setup();x.put(revision,{bookId:id});
  await assert.rejects(x.adapter.prepare(id,v),{status:409});
  assert.deepEqual(x.committed,[]);
});

test("concurrent finalizers converge to one commit and one exact replay",async()=>{
  const x=setup();await x.ready();
  let arrival=0,release;const barrier=new Promise(resolve=>{release=resolve;});
  x.before(async()=>{if(++arrival===2)release();await barrier;});
  const results=await Promise.all([x.adapter.finalize(id,v),x.adapter.finalize(id,v)]);
  assert.deepEqual(results.map(r=>r.replayed).sort(),[false,true]);
  assert.deepEqual(x.committed,[manifest,revision,review,p]);
});

test("concurrent assignment revocation or candidate advancement forces recheck and no partial commit",async()=>{
  for(const change of [
    x=>x.put(assigned("rights"),{...x.data.get(assigned("rights")),active:false}),
    x=>x.put(input,{...proposed,binding:{...proposed.binding,candidateVersion:v+1}})
  ]){
    const x=setup();await x.ready();
    x.before(()=>{x.before(null);change(x);});
    await assert.rejects(x.adapter.finalize(id,v),{status:409});
    assert.deepEqual(x.committed,[manifest]);
    assert.equal(x.data.has(p),false);
  }
});

test("a provider commit failure never leaves either immutable record or advances the candidate",async()=>{
  const x=setup();await x.ready();x.failCommit();
  await assert.rejects(x.adapter.finalize(id,v),/Synthetic commit failure/);
  assert.deepEqual(x.committed,[manifest]);
  assert.ok([p,revision,review].every(k=>!x.data.has(k)));
});
