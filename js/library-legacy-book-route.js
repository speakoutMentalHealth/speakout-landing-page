const target=document.body.dataset.bookTarget;
const id=new URLSearchParams(location.search).get("id");
const url=["book-reader.html","book-details.html"].includes(target)&&/^[A-Za-z0-9_-]{1,180}$/.test(id||"")?"../"+target+"?id="+encodeURIComponent(id)+"&from=public":"../e-library.html";
document.getElementById("bookDestination").href=url;location.replace(url);
