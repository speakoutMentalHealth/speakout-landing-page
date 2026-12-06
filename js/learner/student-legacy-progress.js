import {db} from "../../firebase-config.js";
import {collection,getDocs,query,where} from "https://www.gstatic.com/firebasejs/12.14.0/firebase-firestore.js";
import {requireRoles} from "../../launch-role-guard.js";
import {summarizeLegacyProgress} from "./student-legacy-progress-summary.js";
const $=id=>document.getElementById(id),refresh=$("refreshProgress");
const ids=["booksOpened","booksDownloaded","coursesStarted","coursesCompleted"];
let uid="",busy=false;
const element=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=String(text);if(cls)e.className=cls;return e;};
function show(message,error=false){$("statusBox").textContent=message;$("statusBox").className="notice "+(error?"bad":"");}
function renderList(id,rows){const box=$(id);box.replaceChildren();if(!rows.length){box.append(element("div","No historical activity recorded.","empty"));return;}for(const row of rows){const item=element("div",undefined,"item"),copy=element("div");copy.append(element("strong",row.title||"Untitled resource"),element("span",[row.category,row.audience].filter(Boolean).join(" · ")||"Learning resource"));item.append(copy,element("span",row.status||"Unknown","badge"));box.append(item);}}
async function load(){
 if(busy)return;busy=true;refresh.disabled=true;for(const id of ids)$(id).textContent="—";for(const id of ["bookList","courseList"])$(id).replaceChildren(element("p","Loading historical records…","empty"));show("Loading your activity records…");
 try{
  const snap=await getDocs(query(collection(db,"userProgress"),where("userId","==",uid)));
  const result=summarizeLegacyProgress(snap.docs.map(d=>d.data()));
  for(const id of ids)$(id).textContent=result[id].toLocaleString("en-NG");
  renderList("bookList",result.books);renderList("courseList",result.courses);
  show("Historical records loaded. Open current learning activity for your latest learning progress.");
 }catch{for(const id of ["bookList","courseList"])$(id).replaceChildren(element("p","Records unavailable. Refresh to try again.","empty"));show("Unable to load activity. Totals are unavailable, not zero.",true);}
 finally{busy=false;refresh.disabled=false;}
}
requireRoles(["student"],async(user,profile)=>{if(profile.role!=="student"){show("This page is for student accounts.",true);return;}uid=user.uid;refresh.hidden=false;refresh.onclick=load;await load();});
