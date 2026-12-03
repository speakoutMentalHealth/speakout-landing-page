import {PLATFORM_API_BASE} from "./platform-config.js";
const status=document.getElementById("directory-status"), grid=document.getElementById("inductees"), more=document.getElementById("directory-more");
let cursor="",busy=false;
const labels={"distinguished-fellow":"Distinguished Fellow","resilience-icon":"Icon of Resilience"};
function node(tag,value){const n=document.createElement(tag);n.textContent=value;return n;}
async function load(){
 if(busy)return;busy=true;more.disabled=true;
 try{
  if(!PLATFORM_API_BASE)throw Error("Unavailable");
  const response=await fetch(String(PLATFORM_API_BASE).replace(/\/$/,"")+"/v1/public/hall-of-fame",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({cursor}),credentials:"omit",cache:"no-store"});
  if(!response.ok)throw Error("Unavailable");
  const data=await response.json();
  if(!data.available){status.textContent="The directory is not yet open.";more.hidden=true;return;}
  for(const record of data.records){if(!Object.hasOwn(labels,record.category))continue;const article=node("article","");article.append(node("p",labels[record.category]),node("h3",record.name),node("p",record.summary));grid.append(article);}
  cursor=data.nextCursor||"";more.hidden=!cursor;status.textContent=grid.children.length?grid.children.length+" published profiles loaded.":cursor?"More pages are available.":"No published profiles yet.";
 }catch{status.textContent="The directory is temporarily unavailable.";more.hidden=false;more.textContent="Retry directory";}
 finally{busy=false;more.disabled=false;}
}
more.addEventListener("click",load);load();
