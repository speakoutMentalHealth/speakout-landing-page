import { auth } from "../firebase-config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.14.0/firebase-auth.js";
import { platformRequest } from "./platform-api.js";
const $=id=>document.getElementById(id),call=data=>platformRequest("/v1/account-deletion-request",data);
let generation=0,view=null,cursor="",busy=false;
const msg=text=>{$("status").textContent=text;};
const node=(tag,text)=>{const n=document.createElement(tag);n.textContent=text;return n;};
function reset(){view=null;cursor="";busy=false;$("agreement").hidden=true;$("review").hidden=true;$("requests").replaceChildren();$("next").hidden=true;$("confirmation").checked=false;$("submitForm").hidden=true;$("withdraw").hidden=true;}
function render(result){
 view=result.request;$("agreement").hidden=false;
 $("requestStatus").textContent=view?("Request "+view.requestId+" · "+view.state.replaceAll("_"," ")+" · "+new Date(view.updatedAt).toLocaleDateString()):"No open account deletion request.";
 $("submitForm").hidden=!!view&&["requested","under_review"].includes(view.state);
 $("withdraw").hidden=!view||!["requested","under_review"].includes(view.state);
 $("review").hidden=!result.canReview;
 if(!result.canReview){$("requests").replaceChildren();$("next").hidden=true;}
 msg("Secure request status loaded.");
}
async function run(fn){
 if(busy||!auth.currentUser)return;
 const epoch=generation;busy=true;for(const el of document.querySelectorAll("main button,main input"))el.disabled=true;
 const current=()=>epoch===generation&&!!auth.currentUser;
 try{await fn(current);}catch(e){if(current()){
 $("requests").replaceChildren();$("next").hidden=true;cursor="";
 msg(e.message||"Request could not be completed. Reload before retrying.");
 }}
 finally{if(current()){busy=false;for(const el of document.querySelectorAll("main button,main input"))el.disabled=false;}}
}
async function status(current){const result=await call({action:"status"});if(current())render(result);}
async function queue(current,after=""){
 $("requests").replaceChildren();$("next").hidden=true;
 const result=await call({action:"list",cursor:after});if(!current())return;
 $("requests").replaceChildren();cursor=result.nextCursor||"";$("next").hidden=!cursor;
 for(const item of result.requests){const box=node("article","");box.append(node("p",item.accountId+" · "+item.requestId+" · "+item.state.replaceAll("_"," ")));
  if(item.state==="requested"){const b=node("button","Acknowledge review");b.type="button";b.addEventListener("click",()=>void run(async alive=>{await call({action:"acknowledge",accountId:item.accountId,requestId:item.requestId,revision:item.revision});if(alive())await queue(alive,after);}));box.append(b);}
  $("requests").append(box);
 }
 if(!result.requests.length)$("requests").append(node("p","No requests on this page."));
}
onAuthStateChanged(auth, user=>{
 generation++;reset();$("signin").hidden=!!user;
 if(!user){msg("Sign in with an authorized account to continue.");return;}
 msg("Checking secure access…");void run(status);
});
$("submitForm").addEventListener("submit",e=>{e.preventDefault();if(!$("confirmation").checked)return;void run(async current=>{await call({action:"submit",confirmed:true});if(current()){ $("confirmation").checked=false;await status(current);}});});
$("withdraw").addEventListener("click",()=>void run(async current=>{if(!view)return;await call({action:"withdraw",requestId:view.requestId,revision:view.revision});if(current())await status(current);}));
$("load").addEventListener("click",()=>void run(current=>queue(current)));
$("next").addEventListener("click",()=>void run(current=>queue(current,cursor)));
