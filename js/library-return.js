// Only known library routes may be returned to after a verified sign-in.
const idPattern=/^[A-Za-z0-9_-]{1,180}$/;
export function libraryReturn(search){
  const raw=new URLSearchParams(search).get("libraryReturn");
  if(!raw||raw.length>500)return "";
  let url;
  try{url=new URL(raw,"https://library.invalid/");}catch{return "";}
  if(url.origin!=="https://library.invalid"||url.username||url.password||url.hash||!raw.startsWith("/")||raw.startsWith("//")||raw.includes("\\"))return "";
  if(url.pathname==="/e-library.html"){
    const view=url.searchParams.get("view");
    return ["account","history"].includes(view)&&url.searchParams.getAll("view").length===1&&[...url.searchParams.keys()].every(k=>k==="view")?"e-library.html?view="+view:"";
  }
  const id=url.searchParams.get("id");
  if(!idPattern.test(id||""))return "";
  if(url.pathname==="/bookstore-pilot.html")return "bookstore-pilot.html?id="+encodeURIComponent(id);
  if(url.pathname==="/book-reader.html"||url.pathname==="/book-details.html")return url.pathname.slice(1)+"?id="+encodeURIComponent(id)+"&from=public";
  return "";
}
export function librarySignIn(route,id){
  if(!["book-reader.html","book-details.html","bookstore-pilot.html"].includes(route)||!idPattern.test(String(id||"")))return "auth.html";
  return "auth.html?libraryReturn="+encodeURIComponent("/"+route+"?id="+encodeURIComponent(id));
}

export function libraryShelfSignIn(view,join=false){return "auth.html"+(["account","history"].includes(view)?"?libraryReturn="+encodeURIComponent("/e-library.html?view="+view):"")+(join?"#join":"#login");}
