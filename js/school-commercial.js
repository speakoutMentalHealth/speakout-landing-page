import { auth } from "../firebase-config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.14.0/firebase-auth.js";
import { schoolCommercialApi } from "./platform-api.js";
const $=id=>document.getElementById(id);
const request=payload=>schoolCommercialApi.request(payload);
let identity,view,schoolId,sessionEpoch=0,viewEpoch=0;
const isCentral=()=>["admin","super_admin"].includes(identity?.role);
const message=(text)=>{$("status").textContent=text;};
const node=(tag,text)=>{const n=document.createElement(tag);n.textContent=text;return n;};
const money=k=>new Intl.NumberFormat("en-NG",{style:"currency",currency:"NGN"}).format(k/100);
const date=s=>s?new Date(s).toLocaleDateString("en-NG",{dateStyle:"medium",timeZone:"Africa/Lagos"}):"Not applicable";
const model=m=>m==="cloud"?"Annual cloud subscription":"Outright enterprise licence";
const fields=(container,heading,pairs)=>{container.replaceChildren(node("h2",heading));const list=document.createElement("dl");for(const [label,value] of pairs){list.append(node("dt",label),node("dd",String(value??"—")));}container.append(list);};
function input(form,name,label,type="text",options={}){
 const l=node("label",label);l.htmlFor="commercial-"+name;let e;
 if(type==="select"){e=document.createElement("select");for(const [v,t] of options.values){const o=node("option",t);o.value=v;e.append(o);}}
 else if(type==="textarea")e=document.createElement("textarea");else{e=document.createElement("input");e.type=type;}
 e.id=l.htmlFor;e.name=name;e.required=options.required!==false;
 if(options.value!==undefined)e.value=options.value;if(options.min!==undefined)e.min=options.min;if(options.max!==undefined)e.max=options.max;if(options.step!==undefined)e.step=options.step;if(options.maxLength)e.maxLength=options.maxLength;
 if(type==="checkbox"){l.prepend(e);form.append(l);}else form.append(l,e);
 return e;
}
function button(form,label,action){const b=node("button",label);b.type="submit";b.name="action";b.value=action;form.append(b);}
function render(){
 $("agreement").hidden=false;$("schoolName").textContent=view.schoolName;const a=view.agreement,q=view.pending,f=$("actionForm");
 fields($("coverage"),"Current agreement",a?[["Model",model(a.model)],["Status",a.coverageStatus],["Coverage through",date(a.coverageEndsAt)],["Delivery reference",a.deliveryRef],["Optional enterprise support",a.supportStatus]]:[["Status","No activated agreement"]]);
 fields($("quote"),"Latest quotation",q?[["Model",model(q.model)],["Quoted amount",money(q.amountKobo)],["Optional annual support (not included)",q.supportAmountKobo?money(q.supportAmountKobo):"Not quoted"],["Status",q.state.replaceAll("_"," ")],["Quote valid until",date(q.validUntil)],["Scope",q.scope],["Agreement reference",q.termsRef],["Payment reference",q.paymentReference],["Reconciliation note",q.rejectionReason]]:[["Status","No quotation yet"]]);
 f.replaceChildren();const r=identity.role,state=q?.state;
 if(r==="super_admin"&&(!q||["offered","declined","withdrawn","active"].includes(state))&&a?.model!=="enterprise"){
  f.append(node("h2","Issue a quotation"));input(f,"model","Commercial model","select",{values:[["cloud","Annual cloud subscription"],["enterprise","Outright enterprise licence"]]});
  input(f,"amount","Approved amount (₦)","number",{min:1,step:"0.01"});input(f,"support","Optional enterprise annual support quote (₦, not charged)","number",{min:0,value:0,step:"0.01"});
  input(f,"scope","Agreed service scope","textarea",{maxLength:2000});input(f,"termsRef","Approved contract reference","text",{maxLength:160});input(f,"validDays","Quotation valid for (days)","number",{min:1,max:60,value:30});button(f,"Issue quotation","quote");
 }else if(r==="school_admin"&&state==="offered"){
  f.append(node("p","Review the signed agreement identified above, including payment, data protection and service terms. No charge occurs here."));
  input(f,"confirmed","I am authorized to accept this exact agreement and its terms.","checkbox",{required:false});button(f,"Accept agreement","accept");button(f,"Decline quotation","decline");
 }else if(r==="school_admin"&&["accepted","evidence_rejected"].includes(state)){
  f.append(node("p","Submit only a payment reference after following the separately approved payment instructions. Do not enter card, bank account or personal data. Submission is not proof of settlement."));
  input(f,"paymentReference","Transaction reference","text",{maxLength:120});button(f,"Submit reference","evidence");
 }else if(isCentral()&&state==="evidence_submitted"){
  f.append(node("p","Compare the exact amount and reference with independently obtained settlement records. The quote creator cannot reconcile this transaction."));
  input(f,"decision","Reconciliation decision","select",{values:[["verify","Verify independently"],["reject","Reject evidence"]]});
  input(f,"amount","Verified amount (₦)","number",{min:1,step:"0.01",required:false});input(f,"paymentReference","Verified transaction reference","text",{required:false});input(f,"reconciliationRef","Independent reconciliation reference","text",{required:false});input(f,"reason","Rejection reason (if rejecting)","text",{required:false});
  input(f,"confirmed","I have verified the exact amount and reference independently.","checkbox",{required:false});button(f,"Submit reconciliation decision","reconcile");
 }else if(r==="super_admin"&&state==="reconciled"){
  f.append(node("p","Confirm the authorized service or software delivery. This records commercial activation only; it does not change school permissions, CBT controls or transfer money."));
  input(f,"deliveryRef","Service activation / licence handover reference","text",{maxLength:160});input(f,"confirmed","I confirm the agreed service or licence has been delivered.","checkbox",{required:true});button(f,"Activate agreement","activate");
 }else f.append(node("p","No further action is available for your role at this stage."));
}
async function refresh(){const epoch=sessionEpoch,selection=++viewEpoch,target=schoolId;const result=await request({action:"status",schoolId:target});if(epoch!==sessionEpoch||selection!==viewEpoch||target!==schoolId||!auth.currentUser)return;view=result;render();message("Secure agreement information loaded.");}
$("lookup").addEventListener("submit",async e=>{e.preventDefault();schoolId=$("schoolId").value.trim();view=null;$("agreement").hidden=true;const epoch=sessionEpoch;try{await refresh();}catch(err){if(epoch===sessionEpoch)message(err.message);}});
const kobo=value=>{const s=String(value||"0");if(!/^\d+(\.\d{1,2})?$/.test(s))throw Error("Enter a valid NGN amount.");const [whole,decimal=""]=s.split(".");return Number(whole)*100+Number(decimal.padEnd(2,"0"));};
$("actionForm").addEventListener("submit",async e=>{
 e.preventDefault();const f=e.currentTarget,action=e.submitter?.value;if(!action||!view||view.schoolId!==schoolId||!auth.currentUser)return;
 const epoch=sessionEpoch,selection=viewEpoch,target=view.schoolId;
 const b=e.submitter;b.disabled=true;try{
 const payload={...Object.fromEntries(new FormData(f)),action,schoolId:target,revision:view.revision,confirmed:!!f.elements.confirmed?.checked};
 if(action==="quote"||action==="reconcile"){payload.amountKobo=kobo(payload.amount);delete payload.amount;}
 if(action==="quote"){payload.supportAmountKobo=kobo(payload.support);payload.validDays=Number(payload.validDays);delete payload.support;}
 if(action==="accept")payload.termsRef=view.pending.termsRef;
 const result=await request(payload);if(epoch!==sessionEpoch||selection!==viewEpoch||schoolId!==target||!auth.currentUser)return;view=result;render();message("Agreement updated securely.");
 }catch(err){if(epoch===sessionEpoch&&selection===viewEpoch)message(err.message);}finally{b.disabled=false;}
});
onAuthStateChanged(auth,async user=>{
 const epoch=++sessionEpoch;++viewEpoch;identity=null;view=null;schoolId=null;for(const id of ["coverage","quote","schoolName","actionForm"])$(id).replaceChildren();$("workspace").hidden=true;$("agreement").hidden=true;$("signin").hidden=!!user;
 if(!user){message("Sign in with an approved school or central administrator account.");return;}
 try{const result=await request({action:"identity"});if(epoch!==sessionEpoch||auth.currentUser?.uid!==user.uid)return;identity=result;$("workspace").hidden=false;$("lookup").hidden=!isCentral();if(isCentral())message("Enter the approved school identifier to manage its agreement.");else{schoolId=identity.schoolId;await refresh();}}
 catch(err){if(epoch===sessionEpoch)message(err.message);}
});