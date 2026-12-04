const byId=id=>document.getElementById(id);
const toolbar=byId("learning-discovery"),query=byId("learning-query"),stage=byId("learning-stage"),status=byId("learning-results"),clear=byId("learning-clear");
const cards=[...document.querySelectorAll(".short-course-card,.original-lesson")];
if(toolbar&&query&&stage&&status&&clear&&cards.length){
 const normalize=value=>value.normalize("NFKD").toLowerCase().trim();
 const entries=cards.map(card=>{
  const eyebrow=card.querySelector(".sa-eyebrow")?.textContent||"";
  const title=card.querySelector("h2,h3")?.textContent||"";
  const level=eyebrow.split("·").map(s=>s.trim()).find(s=>["Primary","Secondary","Tertiary"].includes(s))||"";
  return {card,level,text:normalize(eyebrow+" "+title)};
 });
 const groups=[...document.querySelectorAll("main section[id][aria-labelledby]")].filter(section=>section.querySelector(".original-lesson"));
 function render(){
  const terms=normalize(query.value).split(/\s+/).filter(Boolean);let total=0;
  for(const entry of entries){
   const show=(!stage.value||entry.level===stage.value)&&terms.every(term=>entry.text.includes(term));
   entry.card.hidden=!show;if(show)total++;
  }
  for(const group of groups)group.hidden=![...group.querySelectorAll(".original-lesson")].some(card=>!card.hidden);
  status.textContent=total?total+" learning resource"+(total===1?"":"s")+" found.":"No matching resources. Try another search or clear filters.";
 }
 toolbar.hidden=false;
 const jumps=byId("learning-stage-jumps");if(jumps)jumps.hidden=true;
 query.addEventListener("input",render);stage.addEventListener("change",render);
 clear.addEventListener("click",()=>{query.value="";stage.value="";render();query.focus();});
 render();
}
