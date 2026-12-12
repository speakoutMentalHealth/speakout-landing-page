import {isStudentWorkspaceRoute} from "../js/student-workspace-policy.js";
export function studentWorkspaceSource(path){
 return isStudentWorkspaceRoute("/"+path)?"workers/platform-api/private/student-pages/"+path.split("/").pop():path;
}
