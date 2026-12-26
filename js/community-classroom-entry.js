// Static class links work without JavaScript. Load the full catalogue model
// only if a user explicitly opens an established catalogue deep link.
let advancedLoaded=false;
function showCurriculumView(){
  const hash=location.hash.slice(1);
  const advanced=/^(nursery-[1-3]|primary-[1-6]|jss-[1-3]|ss-[1-3]|weekly-plan|all-resources|subject-coverage)$/.test(hash);
  document.body.dataset.curriculumMode=advanced?'catalogue':'entry';
  if(advanced&&!advancedLoaded){
    advancedLoaded=true;
    const script=document.createElement('script');script.type='module';script.src=document.body.dataset.advancedModule;
    script.addEventListener('error',()=>{advancedLoaded=false;const status=document.getElementById('lesson-count');if(status)status.textContent='Unavailable — reconnect and reload';});
    document.head.append(script);
  }
}
const guidedLink=document.getElementById('guided-class-link');
const picker=document.getElementById('grade-select');
if(guidedLink&&picker){
 const setLink=()=>{const current=picker.value.toLowerCase().replaceAll(' ','-');if(current)guidedLink.href='community-classroom.html#'+current;};
 picker.addEventListener('change',setLink);
 document.getElementById('grade-groups')?.addEventListener('click',()=>queueMicrotask(setLink));
 new MutationObserver(setLink).observe(document.getElementById('class-title'),{childList:true,subtree:true});
}
showCurriculumView();
window.addEventListener('hashchange',showCurriculumView);
