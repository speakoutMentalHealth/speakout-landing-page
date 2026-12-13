import {isApprovedProfile} from "./profile-approval.js";
export const academyWorkspaceRoutes=Object.freeze([
  "/pages/academy-native-catalogue.html",
  "/pages/academy-native-lessons.html",
  "/pages/academy-subject-discovery.html",
  "/pages/academy-subject-materials.html"
]);
const allowed=new Set(academyWorkspaceRoutes);
export const isAcademyWorkspaceRoute=path=>typeof path==="string"&&allowed.has(path);
export function canEnterAcademyWorkspace(profile){return isApprovedProfile(profile);}
export function academyWorkspaceTarget(raw){
 if(typeof raw!=="string"||raw.length>500||raw.includes("#")||raw.includes("\\"))return "";
 const [path,query=""]=raw.split("?");if(raw.split("?").length>2||!allowed.has(path))return "";
 const params=new URLSearchParams(query);
 const keys=path.endsWith("academy-native-lessons.html")?["lesson"]:path.endsWith("academy-subject-materials.html")?["subject","level"]:[];
 for(const key of params.keys()){
  const value=params.get(key);
  if(!keys.includes(key)||params.getAll(key).length!==1||!value||value.length>120||!(/^[\p{L}\p{N} _.,&()'/-]+$/u.test(value)))return "";
 }
 return path+(params.size?"?"+params.toString():"");
}
export function academyWorkspaceSignIn(raw,join=false){
 const target=academyWorkspaceTarget(raw)||"/pages/academy-native-catalogue.html";
 return "/auth.html?academyReturn="+encodeURIComponent(target)+(join?"#join":"#login");
}
