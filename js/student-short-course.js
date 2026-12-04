const checks=[...document.querySelectorAll("[data-lesson-complete]")];
const meter=document.getElementById("short-course-progress");
const status=document.getElementById("short-course-status");
function update(){const done=checks.filter(c=>c.checked).length;meter.max=checks.length;meter.value=done;status.textContent=done+" of "+checks.length+" lessons marked complete.";}
for(const check of checks)check.addEventListener("change",update);
// Avoid restoring checklist entries from previous visits, including bfcache.
function reset(){for(const check of checks)check.checked=false;update();}
reset();window.addEventListener("pageshow",event=>{if(event.persisted)reset();});
