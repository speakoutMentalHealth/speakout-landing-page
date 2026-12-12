import {auth} from "./firebase-config.js";
import {requireRoles} from "../launch-role-guard.js";
import {platformRequest} from "./platform-api.js";
const status=document.getElementById("statusBox"),workspace=document.getElementById("pilotWorkspace"),result=document.getElementById("pilotResult"),button=document.getElementById("pilotLoad");
let authorized=false,epoch=0;
function text(tag,value){const n=document.createElement(tag);n.textContent=String(value);return n;}
if(auth.app.options.projectId!=="speakout-portal-staging"){status.textContent="This preview is unavailable outside the synthetic staging environment.";button.disabled=true;}
else{
 requireRoles(["admin","super_admin"],async(user,profile)=>{epoch++;authorized=false;workspace.hidden=true;result.replaceChildren();if(profile?.status!=="approved"||profile.supportMode||!["admin","super_admin"].includes(profile.role)){status.textContent="Pilot access unavailable.";return;}authorized=true;button.disabled=false;workspace.hidden=false;status.textContent="Request the assigned synthetic preview. Server authorization is checked for every request.";});
 button.addEventListener("click",async()=>{if(!authorized||button.disabled)return;const requestEpoch=epoch;button.disabled=true;result.replaceChildren();status.textContent="Checking protected preview…";try{
 const data=await platformRequest("/v1/institutional-fund-pilot/read");if(requestEpoch!==epoch||!authorized)return;if(data.syntheticOnly!==true)throw Error("Invalid preview response.");const f=data.fund;
 if(!f){result.append(text("p","No assigned fund record exists. No balance can be confirmed."));}else{result.append(text("h3",f.restriction+" fund · "+f.purposes.join(", ")));const format=v=>new Intl.NumberFormat("en-NG",{style:"currency",currency:"NGN"}).format(v/100);for(const [label,value] of [["Reconciled receipts",f.receivedMinor],["Reconciled expenses",f.spentMinor],["Tracked cash balance",f.balanceMinor]]){const cell=text("div","");cell.className="metric";cell.append(text("strong",format(value)),text("span",label));result.append(cell);}result.append(text("p","Synthetic tracked cashbook balance, not a bank balance. Unfulfilled pledges are excluded."));}
 status.textContent="Synthetic read-only preview loaded.";}catch(error){if(requestEpoch!==epoch)return;result.replaceChildren();status.textContent=error.status===429?"Database capacity unavailable. Try again later.":"Preview unavailable or not assigned. No data was changed.";}finally{if(requestEpoch===epoch)button.disabled=false;}});
}
