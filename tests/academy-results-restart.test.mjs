import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtempSync,rmSync,readFileSync,writeFileSync,existsSync,renameSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {base,examScenario,correctResponses,root,digest} from './exams-fixture.mjs';

// Single-writer synthetic document adapter. Exercise the real route across OS processes.
function disk(file) {
  let rows=existsSync(file)?JSON.parse(readFileSync(file,'utf8')):{};
  const get=async key=>structuredClone(rows[key]??null);
  function commit(next){
    writeFileSync(file+'.next',JSON.stringify(next),{mode:0o600});
    renameSync(file+'.next',file);
    rows=next;
  }
  const set=async (key,value)=>commit({...rows,[key]:value});
  const list=async prefix=>({documents:Object.entries(rows).flatMap(([key,row])=>{
    const id=key.slice(prefix.length+1);
    return key.startsWith(prefix+'/')&&!id.includes('/')?[{...row,id}]:[];
  })});
  const transaction=async work=>{
    const next=structuredClone(rows);
    const result=await work({get,set:(k,v)=>{next[k]=v},patch:(k,v)=>{next[k]={...next[k],...v}},delete:k=>{delete next[k]}});
    commit(next);
    return result;
  };
  return {get,set,list,transaction};
}
async function stage(file,phase){
  const store=disk(file);
  const f=await examScenario(store);
  const target={studentId:'student'};
  const path=root+'/candidateResults/student/records/exam-a';
  if(phase==='start'){
    const {key}=await f.run('schoolAdmin','approve');
    f.advance(base+1000);
    const attempt=await f.run('student','start',{key});
    assert.ok(attempt.questions.every(q=>!('answer' in q)&&!('correct' in q)));
    const answers=correctResponses(attempt.questions);
    await f.run('student','save',{revision:0,operationId:'persist-1',answers});
  }else if(phase==='submit'){
    f.advance(base+2000);
    const state=await f.run('student','resume');
    assert.equal(state.revision,1);
    const result=await f.run('student','submit',{revision:1,answers:state.answers});
    assert.equal(result.status,'submitted');
    assert.equal(result.result,null);
    assert.equal(await store.get(path),null);
  }else if(phase==='release'){
    f.advance(base+182000);
    const {theory}=await f.run('teacher','theory',target);
    assert.equal(theory[0].answer,'A synthetic explanation.');
    await f.run('teacher','grade',{...target,marks:{[theory[0].position]:3}});
    assert.deepEqual((await f.run('student','report-card')).results,[]);
    await f.run('schoolAdmin','approve-result',target);
    await f.run('schoolAdmin','release-result',target);
    const record=await store.get(path);
    assert.deepEqual([record.objective,record.written,record.score,record.maximum],[6,3,9,10]);
  }else{
    f.advance(base+300000);
    const snapshot=await store.get(path);
    await f.run('schoolAdmin','release-result',target);
    assert.deepEqual(await store.get(path),snapshot);
    assert.equal((await f.run('student','result')).result.score,9);
    const card=await f.run('student','report-card');
    assert.equal(card.results.length,1);
    assert.equal(card.results[0].score,9);
    assert.deepEqual((await f.run('alternate','report-card',target)).results,[]);
    await assert.rejects(f.run('parent','report-card',target),{status:403});
    const link='parentStudentLinks/'+await digest('parent:student');
    await store.set(link,{parentId:'parent',studentId:'student',status:'approved'});
    assert.deepEqual((await f.run('parent','report-card',target)).results,card.results);
    await store.set(link,{parentId:'parent',studentId:'student',status:'rejected'});
    await assert.rejects(f.run('parent','report-card',target),{status:403});
  }
}
if(process.argv[2]==='--synthetic-stage'){
  await stage(process.argv[3],process.argv[4]);
}else test('synthetic exam saves, resumes, releases and reads one result across fresh processes',()=>{
  const dir=mkdtempSync(join(tmpdir(),'academy-cbt-'));
  try{
    for(const phase of ['start','submit','release','read']){
      execFileSync(process.execPath,[fileURLToPath(import.meta.url),'--synthetic-stage',join(dir,'db.json'),phase]);
    }
  }finally{rmSync(dir,{recursive:true,force:true})}
});
