import { db } from "../../firebase-config.js";
import { collection,getDocs,query,where } from "https://www.gstatic.com/firebasejs/12.14.0/firebase-firestore.js";
import { requireRoles } from "../../launch-role-guard.js";
import { roleApi } from "../platform-api.js";
const $=id=>document.getElementById(id),grid=$("requestGrid"),refresh=$("reloadRequests");
let uid="",busy=false;
function show(message,error=false){const status=$("statusBox");status.textContent=message;status.className="notice "+(error?"bad":"");}
const element=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=String(text);if(cls)e.className=cls;return e;};
function card(link){
 const c=element("article",undefined,"card so-link-card");c.append(element("h3",link.parentName||"Parent / guardian"));
 const details=element("dl");
 for(const [name,value] of [["Submitted email",link.parentEmail],["Relationship",link.relationship],["Status",link.status]])details.append(element("dt",name),element("dd",value||"Not provided"));
 c.append(details);
 if(link.status==="pending"){
  const actions=element("div",undefined,"so-workspace-actions");
  for(const [label,status] of [["Approve request","approved"],["Reject request","rejected"]]){
   const b=element("button",label,"btn "+(status==="approved"?"success":"danger"));b.type="button";
   b.onclick=async()=>{
    if(busy)return;
    if(!confirm(status==="approved"?"Confirm that you know and trust this parent or guardian. Approving permits the existing parent-linked learning access.":"Reject this parent or guardian request?"))return;
    busy=true;refresh.disabled=true;grid.querySelectorAll("button").forEach(button=>button.disabled=true);
    try{await roleApi.updateParentStudentLink(link.id,status);try{await load();show("Request decision saved. Review the updated list.");}catch{show("Decision saved, but the list could not refresh. Use Refresh requests.",true);}}
    catch(error){show(error.message||"Could not update the request. Try again.",true);}
    finally{busy=false;refresh.disabled=false;grid.querySelectorAll("button").forEach(button=>button.disabled=false);}
   };
   actions.append(b);
  }
  c.append(actions);
 }
 return c;
}
async function load(){
 grid.setAttribute("aria-busy","true");grid.replaceChildren();show("Loading your parent-link requests…");
 try{
  const current=uid,snapshot=await getDocs(query(collection(db,"parentStudentLinks"),where("studentId","==",current)));
  if(uid!==current)return;
  for(const record of snapshot.docs)grid.append(card({...record.data(),id:record.id}));
  if(!snapshot.size)grid.append(element("p","No parent-link requests at the moment.","notice"));
  show(snapshot.size+" request"+(snapshot.size===1?"":"s")+" loaded.");
 }catch{show("Could not load requests. Refresh to try again.",true);throw Error("Unable to refresh parent-link requests.");}
 finally{grid.setAttribute("aria-busy","false");}
}
async function refreshList(){if(busy)return;busy=true;refresh.disabled=true;try{await load();}catch{}finally{busy=false;refresh.disabled=false;}}
requireRoles(["student"],async(user,profile)=>{if(profile.role!=="student"){show("This page is for student accounts.",true);grid.setAttribute("aria-busy","false");return;}uid=user.uid;refresh.hidden=false;refresh.onclick=refreshList;await refreshList();});
