(function(){
 const controls=document.getElementById("academy-discovery"), grid=document.getElementById("academy-course-grid");
 if(!controls||!grid)return;
 const search=document.getElementById("academy-search"),category=document.getElementById("academy-category"),status=document.getElementById("academy-results");
 const cards=Array.from(grid.querySelectorAll(".course-card"));
 if(!search||!category||!status||!cards.length)return;
 function render(){
  const term=search.value.trim().toLowerCase();
  let count=0;
  cards.forEach(card=>{
   const match=(!category.value||card.querySelector("span")?.textContent.trim()===category.value)&&card.textContent.toLowerCase().includes(term);
   card.hidden=!match;
   if(match)count++;
  });
  status.textContent=count?count+" learning pathway"+(count===1?"":"s")+" shown.":"No matching pathways. Try another search or category.";
 }
 search.addEventListener("input",render);category.addEventListener("change",render);
 controls.hidden=false;render();
})();
