import test from "node:test";
import assert from "node:assert/strict";
import {SCHOOL_GRADES,schoolAccountTarget,schoolGradeFromSearch,SCHOOL_RETURN} from "../js/digital-school-intent.js";
import {academyDestination,academyReturn} from "../js/academy-return.js";
test("class choice is a strict navigation preference, not access or permission",()=>{
 assert.equal(SCHOOL_GRADES.length,15);
 for(const g of SCHOOL_GRADES){
  const raw=SCHOOL_RETURN+"&grade="+g,qs="?academyReturn="+encodeURIComponent(raw);
  assert.equal(academyDestination(raw),raw.slice(1));
  assert.equal(academyReturn(qs,{status:"approved"}),raw.slice(1));
  assert.equal(academyReturn(qs,{status:"pending"}),"");
  assert.equal(schoolGradeFromSearch("?account=1&grade="+g),g);
 }
 for(const raw of [SCHOOL_RETURN+"&grade=ss-6",SCHOOL_RETURN+"&grade=primary-1&grade=primary-2",SCHOOL_RETURN+"&grade=primary-1&term=3",SCHOOL_RETURN+"&studentId=other",SCHOOL_RETURN+"&grade=%3Cscript%3E","//example.com","/structured-school.html?account=0"]){
  assert.equal(schoolAccountTarget(raw),"");assert.equal(academyDestination(raw),"");
 }
 assert.equal(schoolGradeFromSearch("?grade=primary-1&grade=ss-3"),"");
});
