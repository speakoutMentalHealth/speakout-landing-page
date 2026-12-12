import {auth} from "./firebase-config.js";
import {requireRoles} from "../launch-role-guard.js";
import {platformRequest} from "./platform-api.js";
const status=document.getElementById("statusBox"),workspace=document.getElementById("pilotWorkspace"),result=document.getElementById("pilotResult"),button=document.getElementById("pilotLoad");
const allowed=["student","teacher","parent","school_admin"];let authorized=false,epoch=0;
function clear(){result.replaceChildren();}
function text(tag,value){const n=document.createElement(tag);n.textContent=String(value);return n;}
if(auth.app.options.projectId!=="speakout-portal-staging"){status.textContent="This preview is unavailable outside the synthetic staging environment.";if(button)button.disabled=true;}
else{
 requireRoles(allowed,async(user,profile)=>{epoch++;authorized=false;workspace.hidden=true;clear();if(profile?.status!=="approved"||profile.supportMode||!allowed.includes(profile.role)){status.textContent="Pilot access unavailable.";return;}authorized=true;workspace.hidden=false;status.textContent="Request the assigned synthetic preview. Server authorization is checked for every request.";});
 button.addEventListener("click",async()=>{if(!authorized||button.disabled)return;const requestEpoch=epoch;button.disabled=true;clear();status.textContent="Checking protected preview…";try{const data=await (platformRequest("/v1/playground-pilot/catalog"));if(requestEpoch!==epoch||!authorized)return;if(data.syntheticOnly!==true)throw Error("Invalid preview response.");if(!data.rooms.length)result.append(text("p","No eligible synthetic spaces are assigned."));for(const room of data.rooms){const a=text("a",room.label);a.className="app-route-card";a.href="playground-room-preview.html?room="+encodeURIComponent(room.instanceId);a.append(text("span",room.access==="attached"?"Explicitly attached · read-only preview":"Own role · read-only preview"));result.append(a);}
 status.textContent="Synthetic read-only preview loaded.";}catch(error){if(requestEpoch!==epoch)return;clear();status.textContent=error.status===429?"Database capacity unavailable. Try again later.":"Preview unavailable or not assigned. No data was changed.";}finally{if(requestEpoch===epoch)button.disabled=false;}});
}
