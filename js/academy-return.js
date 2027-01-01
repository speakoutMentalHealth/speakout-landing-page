import {isApprovedProfile} from "./profile-approval.js";
import {academyWorkspaceTarget} from "./academy-workspace-policy.js";
const plain=new Set(["/speakhub.html","/my-learning.html","/pages/primary-learning-home.html","/pages/primary-learning-preview.html","/community-member-curriculum.html","/community-member-classroom.html"]);
const course=new Set(["/course-details.html","/course-player.html","/course-viewer.html"]);
export function academyDestination(raw){
 if(typeof raw!=="string"||raw.length>500||!raw.startsWith("/")||raw.startsWith("//")||raw.includes("\\")||raw.includes("#"))return "";
 const native=academyWorkspaceTarget(raw);if(native)return native.slice(1);
 const [path,query=""]=raw.split("?");
 if(raw.split("?").length>2)return "";
 if(path==="/structured-school.html")return query==="account=1"?"structured-school.html?account=1":query?"":"structured-school.html";
 if(plain.has(path))return query?"":path.slice(1);
 if(!course.has(path))return "";
 const params=new URLSearchParams(query),id=params.get("id");
 if(!/^[A-Za-z0-9_-]{1,180}$/.test(id||"")||params.getAll("id").length!==1)return "";
 if([...params.keys()].some(k=>k!=="id"&&(path!=="/course-player.html"||k!=="preview")))return "";
 if(params.has("preview")&&(params.get("preview")!=="1"||params.getAll("preview").length!==1))return "";
 return path.slice(1)+"?id="+encodeURIComponent(id)+(params.has("preview")?"&preview=1":"");
}
export function academyReturn(search,profile){
 return isApprovedProfile(profile)?academyDestination(new URLSearchParams(search).get("academyReturn")):"";
}
export function academySignIn(raw){
 const target=academyDestination(raw);
 return "auth.html"+(target?"?academyReturn="+encodeURIComponent("/"+target):"")+"#login";
}
