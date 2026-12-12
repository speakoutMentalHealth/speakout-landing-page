import {canEnterStudentWorkspace,isStudentWorkspaceRoute} from "../../../js/student-workspace-policy.js";
export function studentWorkspacePage(user,data,pages){
 const headers={"cache-control":"private, no-store","content-type":"application/json; charset=utf-8"};
 const reply=(body,status)=>new Response(JSON.stringify(body),{status,headers});
 if(!canEnterStudentWorkspace(user?.profile))return reply({error:"Approved student account required."},403);
 const path=data?.path;
 if(!isStudentWorkspaceRoute(path)||!Object.hasOwn(pages,path)||typeof pages[path]!=="string")return reply({error:"Workspace not found."},404);
 return reply({path,html:pages[path]},200);
}
