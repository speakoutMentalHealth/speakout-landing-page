import {auth} from "./firebase-config.js";
import {requireRoles} from "../launch-role-guard.js";
import {platformRequest} from "./platform-api.js";
const status=document.getElementById("statusBox"),workspace=document.getElementById("pilotWorkspace"),result=document.getElementById("pilotResult"),button=document.getElementById("pilotLoad");
const allowed=["school_admin"];let authorized=false,epoch=0;
function clear(){result.replaceChildren();}
function text(tag,value){const n=document.createElement(tag);n.textContent=String(value);return n;}
if(auth.app.options.projectId!=="speakout-portal-staging"){status.textContent="This preview is unavailable outside the synthetic staging environment.";if(button)button.disabled=true;}
else{
 requireRoles(allowed,async(user,profile)=>{epoch++;authorized=false;workspace.hidden=true;clear();if(profile?.status!=="approved"||profile.supportMode||!allowed.includes(profile.role)){status.textContent="Pilot access unavailable.";return;}authorized=true;workspace.hidden=false;status.textContent="Request the assigned synthetic preview. Server authorization is checked for every request.";});
 button.addEventListener("click",async()=>{if(!authorized||button.disabled)return;const requestEpoch=epoch;button.disabled=true;clear();status.textContent="Checking protected preview…";try{const data=await (platformRequest("/v1/academic-summary-pilot/read"));if(requestEpoch!==epoch||!authorized)return;if(data.syntheticOnly!==true)throw Error("Invalid preview response.");const s=data.summary;if(!s){result.append(text("p","No reviewed summary exists. This is not a zero attendance record."));}else{result.append(text("h3",s.classLevel+" · "+s.subjectId));for(const [label,value] of [["Present",s.present],["Absent",s.absent],["Excused",s.excused],["Reviewed sessions",s.reviewedSessions],["Scored assessments",s.scoredAssessments]]){const cell=text("div","");cell.className="metric";cell.append(text("strong",value),text("span",label));result.append(cell);}}
 status.textContent="Synthetic read-only preview loaded.";}catch(error){if(requestEpoch!==epoch)return;clear();status.textContent=error.status===429?"Database capacity unavailable. Try again later.":"Preview unavailable or not assigned. No data was changed.";}finally{if(requestEpoch===epoch)button.disabled=false;}});
}
