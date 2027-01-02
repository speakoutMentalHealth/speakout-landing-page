import {WELLBEING_SUBJECT,wellbeingMetaById} from "./wellbeing-strand.js";
import {buildPolicyDraft,buildLessonProposal,curriculumCoverage} from "./structured-curriculum-manifest.js";
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
const field=(host,label,type="text")=>{const l=el("label",label),x=el(type==="textarea"?"textarea":"input");if(type!=="textarea")x.type=type;l.append(x);host.append(l);return x;};
const select=(host,label,values)=>{const l=el("label",label),x=el("select");for(const [v,t] of values){const opt=el("option",t);opt.value=v;x.append(opt);}l.append(x);host.append(l);return x;};
const button=(label,run)=>{const b=el("button",label,"ss-primary");b.type="button";b.addEventListener("click",run);return b;};
const status=(host,text)=>host.textContent=text;
export function mountCurriculumReview(host,model,{requestDraft}={}){
 host.replaceChildren(el("h3","Curriculum release workspace"),el("p","Select the real class, core subjects, pathways and reviewed assignments. This prepares an educator review draft; only independent approval can release it.","ss-note"));
 if(model.offerings(model.GRADES[0])?.[0]?.subjects.includes(WELLBEING_SUBJECT))host.append(el("p","SpeakOut wellbeing and personal development is a compulsory school-specific draft strand, not a national subject or screening tool. Assess only demonstrated knowledge and skills; never personal emotions or disclosures.","ss-wellbeing-notice"));
 const coverage=curriculumCoverage(model),metrics=el("div",undefined,"ss-review-metrics");
 const complete=coverage.reduce((n,c)=>n+c.completeLinkedVariants,0),total=coverage.reduce((n,c)=>n+c.offeringVariants,0);
 for(const [number,label] of [[coverage.length,"Classes mapped"],[complete+" / "+total,"Fully linked subject variants"]]){const card=el("div",undefined,"ss-review-metric");card.append(el("strong",String(number)),el("span",label));metrics.append(card);}host.append(metrics);
 const controls=el("div",undefined,"ss-form ss-review-form"),grade=select(controls,"Starting class",model.GRADES.map(g=>[g,g])),summary=el("p",undefined,"ss-note"),subjects=el("div",undefined,"ss-subject-picker");controls.append(summary,subjects);
 const version=field(controls,"Curriculum version"),commit=field(controls,"Reviewed source commit (40 hexadecimal characters)"),review=field(controls,"Independent educator review reference");
 const assignments=[1,2,3].map(t=>{const x=field(controls,"Term "+t+" reviewed assignment identifiers (one per line)","textarea");x.rows=3;return x;});
 const thresholds=el("details"),thresholdFields={};thresholds.append(el("summary","Academic thresholds"));for(const [k,label,v] of [["minimumCA","Continuous assessment (%)",60],["minimumSubject","Subject assessment (%)",60],["minimumOverall","Overall average (%)",70],["minimumExam","Term and promotion examination (%)",60]]){const x=field(thresholds,label,"number");x.min="0";x.max="100";x.step="1";x.value=String(v);thresholdFields[k]=x;}controls.append(thresholds);
 const output=el("div",undefined,"ss-review-output"),message=el("p",undefined,"ss-note");message.setAttribute("role","status");let choices=[];
 function renderSubjects(){
  output.replaceChildren();message.textContent="";subjects.replaceChildren();choices=[];
  const c=coverage.find(x=>x.grade===grade.value);summary.textContent=c.completeLinkedVariants+" of "+c.offeringVariants+" subject variants have ten linked weeks in all three terms. Linked coverage is not educator approval.";
  const seen=new Set();for(const [i,group] of model.offerings(grade.value).entries()){
   const groupBox=el("fieldset",undefined,"ss-subject-group");groupBox.append(el("legend",group.name));
   for(const subject of group.subjects){if(subject==="One trade subject"||seen.has(subject))continue;seen.add(subject);
    const row=el("div",undefined,"ss-subject-choice"),label=el("label",undefined,"ss-check"),check=el("input");check.type="checkbox";check.checked=i===0;check.disabled=i===0;label.append(check,el("span",subject+(i===0?" · compulsory":"")));row.append(label);
    const paths=model.getSubjectPathways(grade.value,subject),picker=paths.length?select(row,"Pathway for "+subject,[["","Select a pathway"],...paths.map(p=>[p.id,p.label])]):null;
    if(picker)picker.disabled=!check.checked;check.addEventListener("change",()=>{if(picker)picker.disabled=!check.checked;output.replaceChildren();});picker?.addEventListener("change",()=>output.replaceChildren());
    choices.push({subject,check,picker});groupBox.append(row);
   }subjects.append(groupBox);
  }
 }
 grade.addEventListener("change",()=>{assignments.forEach(x=>x.value="");renderSubjects();});renderSubjects();
 const draftButton=button("Validate curriculum review draft",()=>{
  output.replaceChildren();try{
   const draft=buildPolicyDraft(model,{grade:grade.value,version:version.value.trim(),sourceCommit:commit.value.trim(),reviewRef:review.value.trim(),subjects:choices.filter(x=>x.check.checked).map(x=>({subject:x.subject,pathway:x.picker?x.picker.value:null})),assignments:Object.fromEntries(assignments.map((x,i)=>[i+1,x.value.split(/\n|,/).map(y=>y.trim()).filter(Boolean)])),thresholds:Object.fromEntries(Object.entries(thresholdFields).map(([k,x])=>[k,x.value===""?NaN:Number(x.value)]))});
   const {status:_,...proposal}=draft;
   const policyText=el("textarea");policyText.readOnly=true;policyText.rows=10;policyText.setAttribute("aria-label","Generated curriculum policy draft");policyText.value=JSON.stringify(proposal,null,2);
   output.append(el("h4","Policy draft — independent approval required"),el("p",draft.policy.terms.map(t=>"Term "+t.term+": "+t.lessons.length+" lessons, "+t.assignments.length+" assignments").join(" · ")),policyText);
   const lessonBox=el("div",undefined,"ss-form"),term=select(lessonBox,"Lesson proposal term",[[1,"Term 1"],[2,"Term 2"],[3,"Term 3"]]),lesson=select(lessonBox,"Linked lesson",[]),lessonRef=field(lessonBox,"Lesson educator review reference"),preview=el("div");
   function choose(){lesson.replaceChildren();for(const id of draft.policy.terms[Number(term.value)-1].lessons){const opt=el("option",(wellbeingMetaById(id)?WELLBEING_SUBJECT+" · Week "+wellbeingMetaById(id).week+": ":"")+(model.getLesson?.(id)?.title||id));opt.value=id;lesson.append(opt);}preview.replaceChildren();}
   term.addEventListener("change",choose);lesson.addEventListener("change",()=>preview.replaceChildren());choose();
   lessonBox.append(button("Prepare selected private lesson proposal",async event=>{const control=event.currentTarget;if(control.disabled)return;control.disabled=true;preview.replaceChildren();const selected=lesson.value,selectedTerm=Number(term.value),ref=lessonRef.value.trim();try{let selectedModel=model;if(wellbeingMetaById(selected)){if(typeof requestDraft!=="function")throw Error("Secure curriculum reviewer access is required.");status(message,"Retrieving protected educator draft…");const reply=await requestDraft(selected);if(!preview.isConnected||lesson.value!==selected||Number(term.value)!==selectedTerm||lessonRef.value.trim()!==ref)return;if(reply.status!=="educator-review-pending"||reply.lesson?.id!==selected)throw Error("Verified draft could not be retrieved.");selectedModel={...model,getLesson:id=>id===selected?reply.lesson:model.getLesson?.(id)};}const l=buildLessonProposal(selectedModel,draft,selectedTerm,selected,ref);const txt=el("textarea");txt.readOnly=true;txt.rows=12;txt.setAttribute("aria-label","Generated private lesson proposal");txt.value=JSON.stringify(l,null,2);preview.append(el("h4",l.body.title),el("p","Source-linked lesson proposal only. Review its content before submitting in the protected staging operator.","ss-note"),txt);status(message,"Linked lesson proposal prepared. No learning content was published.");}catch(e){if(preview.isConnected)status(message,e.message);}finally{if(control.isConnected)control.disabled=false;}}),preview);
   output.append(lessonBox);status(message,"Draft validated against linked curriculum. Nothing has been published or approved.");
  }catch(e){status(message,e.message);}
 });
 controls.append(draftButton,message,output);host.append(controls);
}
