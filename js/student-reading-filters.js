const toolbar=document.getElementById("reading-filters");
const search=document.getElementById("reading-search");
const stage=document.getElementById("reading-stage");
const subject=document.getElementById("reading-subject");
const status=document.getElementById("reading-results");
const sections=[...document.querySelectorAll('main section[aria-label$=" reading"]')];
if(toolbar&&search&&stage&&subject&&status&&sections.length){
 const normalize=value=>value.normalize("NFKD").toLowerCase().trim();
 const entries=sections.map(section=>({section,stage:section.getAttribute("aria-label").replace(/ reading$/,""),cards:[...section.querySelectorAll(".reading-source")].map(card=>({card,text:normalize(card.textContent+" "+card.dataset.readingSubject),subject:card.dataset.readingSubject}))}));
 function render(){
  const q=normalize(search.value).split(/\s+/).filter(Boolean);let total=0;
  for(const group of entries){let shown=0;for(const entry of group.cards){const match=(!stage.value||stage.value===group.stage)&&(!subject.value||subject.value===entry.subject)&&q.every(term=>entry.text.includes(term));entry.card.hidden=!match;if(match)shown++;}group.section.hidden=shown===0;total+=shown;}
  status.textContent=total===0?"No matching reading resources. Try another search or clear filters.":total+" reading resource"+(total===1?"":"s")+" found (including collection links).";
 }
 toolbar.hidden=false;
 search.addEventListener("input",render);stage.addEventListener("change",render);subject.addEventListener("change",render);
 document.getElementById("reading-clear").addEventListener("click",()=>{search.value="";stage.value="";subject.value="";render();search.focus();});
 render();
}
