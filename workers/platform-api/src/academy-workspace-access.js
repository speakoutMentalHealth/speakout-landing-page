import {canEnterAcademyWorkspace,isAcademyWorkspaceRoute} from "../../../js/academy-workspace-policy.js";
export function academyWorkspacePage(user,data,pages,nativeData){
 const reply=(body,status)=>new Response(JSON.stringify(body),{status,headers:{"cache-control":"private, no-store","content-type":"application/json; charset=utf-8"}});
 if(!canEnterAcademyWorkspace(user?.profile))return reply({error:"Approved learning account required."},403);
 const path=data?.path;
 if(!isAcademyWorkspaceRoute(path)||!Object.hasOwn(pages,path)||typeof pages[path]!=="string")return reply({error:"Workspace not found."},404);
 let html=pages[path];
 if(path!=="/pages/academy-subject-discovery.html"){
  if(!nativeData||!Array.isArray(nativeData.lessons))return reply({error:"Learning materials unavailable."},503);
  // JSON text is data, not executable script. Escape HTML delimiters to prevent closing the data element.
  const safe=JSON.stringify(nativeData).replace(/</g,"\\u003c").replace(/>/g,"\\u003e").replace(/&/g,"\\u0026");
  if(!/<\/head>/i.test(html))return reply({error:"Workspace unavailable."},503);
  html=html.replace(/<\/head>/i,()=>'<script type="application/json" id="academy-native-data">'+safe+'</script></head>');
 }
 return reply({path,html},200);
}
