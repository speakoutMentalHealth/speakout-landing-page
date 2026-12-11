// Local public directory only. No user identity, network access or persistence.
const cards=[...document.querySelectorAll(".department")];
const groups={learning:["digital-school","academy","library","tv","kiddies-tv","labs","ai"],community:["playground","wellbeing","community","volunteers"],operations:["exams","institutions","opportunities","finance"]};
const search=document.getElementById("departmentSearch"),reset=document.getElementById("departmentReset"),count=document.getElementById("departmentCount"),empty=document.getElementById("departmentEmpty"),filter=document.getElementById("campus-filter");
let category="all";
function render(){
 const query=search.value.trim().toLowerCase();
 const words=query.split(/\s+/).filter(Boolean);
 let visible=0;
 for(const card of cards){const content=(card.textContent+" "+card.dataset.domains).toLowerCase();const show=(category==="all"||groups[category]?.includes(card.id))&&words.every(word=>content.includes(word));card.hidden=!show;if(show)visible++;}
 for(const button of filter.querySelectorAll("[data-category]"))button.setAttribute("aria-pressed",String(button.dataset.category===category));
 count.textContent=visible+" of "+cards.length+" departments";empty.hidden=visible!==0;reset.disabled=category==="all"&&!query;
}
function clear(){category="all";search.value="";render();}
search.addEventListener("input",render);
reset.addEventListener("click",()=>{clear();search.focus();});
for(const button of filter.querySelectorAll("[data-category]"))button.addEventListener("click",()=>{category=button.dataset.category;render();});
filter.hidden=false;render();
