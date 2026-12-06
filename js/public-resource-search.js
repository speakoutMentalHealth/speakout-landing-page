(() => {
 const form=document.getElementById("resourceSearch"),input=document.getElementById("resourceQuery"),status=document.getElementById("resourceSearchStatus");
 if(!form||!input||!status)return;
 input.addEventListener("input",()=>{status.textContent="";});
 form.addEventListener("submit",event=>{
  event.preventDefault();
  const query=input.value.trim().toLowerCase();if(!query){status.textContent="Enter a topic to search.";return;}
  const terms=query.split(/\s+/).filter(Boolean);
  const matches=[...document.querySelectorAll("main article")].filter(card=>{const content=card.textContent.toLowerCase();return terms.every(term=>content.includes(term));});
  if(!matches.length){status.textContent="No matching resource is listed on this page. Try another topic or contact SpeakOut.";return;}
  status.textContent=matches.length+" matching resource"+(matches.length===1?"":"s")+". Moving to the first match.";
  const first=matches[0];first.setAttribute("tabindex","-1");first.scrollIntoView({behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth",block:"center"});first.focus({preventScroll:true});
 });
})();
