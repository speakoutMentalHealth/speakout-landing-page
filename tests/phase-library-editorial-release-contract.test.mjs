import assert from "node:assert/strict";
import test from "node:test";
import { createPrivateEditorialStorage } from "../workers/platform-api/src/library-private-editorial-storage.js";
import { createLibraryPublicationLifecycle } from "../workers/platform-api/src/library-publication-lifecycle.js";
import { createPublicLibraryReadService } from "../workers/platform-api/src/library-public-read-service.js";

test("private review alone stays private; a separate release opens public read until withdrawal",async()=>{
  const bookId="synthetic-book", revisionId="synthetic-revision", actorUid="synthetic-release-staff";
  const authorUid="synthetic-author", version=1, intakeId="synthetic-intake", sourceId="synthetic-source";
  const root="libraryEditorial/"+bookId;
  const title="Synthetic e-library book", text="A synthetic chapter for the test fixture.";
  const common={bookId,sourceId,sourceVersion:1,metadataVersion:1};
  const sourcePath="fixtureTrustedCandidates/"+bookId;
  let docs=new Map([
    [sourcePath,{
      binding:{...common,candidateVersion:version,intakeId,revisionId,authorUid,
        clinicalPolicyId:"synthetic-classification",clinicalPolicyVersion:1},
      source:{...common,intakeId,authorUid,status:"preverified",kind:"private_chapters",
        metadata:{title,author:"Synthetic byline"},chapters:[{id:"intro",title:"Introduction",text}]},
      clinicalScope:{...common,status:"resolved",revisionId,policyId:"synthetic-classification",
        policyVersion:1,disposition:"not_required"}
    }],
    ["users/"+actorUid,{status:"approved",role:"admin"}],
    ["users/"+authorUid,{status:"approved",role:"student"}],
    ["bookSubmissions/"+intakeId,{status:"approved",freeDistributionAttestation:true,publicationStatus:"not_published"}]
  ]);
  const commits=[];
  let exclusive=Promise.resolve();
  const transact=operation=>{
    const pending=exclusive.then(async()=>{
      const before=structuredClone(docs), writes=[];
      const get=path=>structuredClone(before.get(path)??null);
      const result=await operation({get,set:(path,value)=>writes.push([path,structuredClone(value)]),
        delete:path=>writes.push([path,null])});
      const next=new Map(before);
      for(const [path,val] of writes) val===null?next.delete(path):next.set(path,val);
      docs=next;
      commits.push(writes.map(([path])=>path));
      return result;
    });
    exclusive=pending.catch(()=>{});
    return pending;
  };
  const editorial=createPrivateEditorialStorage({transact,
    readTrustedCandidate:(tx,id)=>tx.get("fixtureTrustedCandidates/"+id),
    readTrustedDecision:(tx,_id,_rev,kind)=>tx.get("fixtureTrustedDecisions/"+kind),
    readTrustedAssignment:(tx,_id,_rev,kind)=>tx.get("fixtureTrustedAssignments/"+kind)
  });
  const publication=createLibraryPublicationLifecycle({transact});
  const reader=createPublicLibraryReadService({
    queryPublicListings:async({collection,orderBy,startAfter,limit})=>{
      assert.equal(collection,"libraryPublicBooks");assert.equal(orderBy,"__name__");
      return [...docs].filter(([key])=>key.startsWith(collection+"/"))
        .map(([key,data])=>({id:key.slice(collection.length+1),data:structuredClone(data)}))
        .filter(row=>startAfter===null||row.id>startAfter)
        .sort((x,y)=>x.id<y.id?-1:x.id===y.id?0:1).slice(0,limit);
    },
    withReadSnapshot:operation=>{
      const view=structuredClone(docs);
      return operation({get:path=>structuredClone(view.get(path)??null)});
    }
  });
  const publish={action:"publish",bookId,revisionId,operationId:"synthetic-publish",expectedVersion:0,reason:"initial_release"};
  const noPublic=async()=>{
    assert.deepEqual(await reader.list(),{items:[],nextCursor:null});
    assert.equal(await reader.details(bookId),null);
    assert.equal(await reader.freeChapters(bookId),null);
  };
  await noPublic();
  await assert.rejects(publication({actorUid:authorUid,command:publish}),{code:"ADMIN_REQUIRED"});
  await assert.rejects(publication({actorUid,command:publish}),{code:"CANDIDATE_CHANGED"});
  assert.equal((await editorial.prepare(bookId,version)).state,"frozen");
  await assert.rejects(editorial.finalize(bookId,version),{status:409});
  const revisionDigest=docs.get(root+"/frozenManifests/"+revisionId).revisionDigest;
  for(const kind of ["editorial","rights"]){
    const bound={bookId,revisionId,revisionDigest,kind,reviewerUid:"synthetic-"+kind};
    docs.set("fixtureTrustedDecisions/"+kind,{...bound,status:"approved",evidenceId:"synthetic-evidence",
      reviewedAt:"2026-12-10T00:00:00.000Z"});
    docs.set("fixtureTrustedAssignments/"+kind,{...bound,active:true,profileStatus:"approved"});
  }
  assert.equal((await editorial.finalize(bookId,version)).state,"approved_privately");
  assert.ok(commits.flat().every(path=>path===root||path.startsWith(root+"/")));
  await noPublic();

  const released=await publication({actorUid,command:publish});
  assert.equal(released.appliedVersion,1);
  assert.equal((await reader.list()).items[0].title,title);
  assert.equal((await reader.details(bookId)).title,title);
  assert.equal((await reader.freeChapters(bookId)).chapters[0].text,text);
  const withdrawn=await publication({actorUid,command:{action:"unpublish",bookId,revisionId,
    operationId:"synthetic-unpublish",expectedVersion:1,reason:"editorial"}});
  assert.equal(withdrawn.appliedVersion,2);
  await noPublic();
  assert.ok(docs.has(root+"/revisions/"+revisionId));
  assert.ok(docs.has(root+"/reviews/"+revisionId));
});
