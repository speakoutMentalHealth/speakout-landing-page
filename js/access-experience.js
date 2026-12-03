(function(){
  ["loginPassword","password","confirmPassword","schoolAdminPassword","schoolAdminConfirmPassword"].forEach(function(id){
    var input=document.getElementById(id);
    if(!input || input.type!=="password") return;
    var label=input.closest("label");
    if(!label) return;
    var button=document.createElement("button");
    button.type="button";
    button.className="password-toggle";
    button.textContent="Show password";
    button.setAttribute("aria-controls",id);
    button.setAttribute("aria-pressed","false");
    button.addEventListener("click",function(){
      var show=input.type==="password";
      input.type=show?"text":"password";
      button.textContent=show?"Hide password":"Show password";
      button.setAttribute("aria-pressed",String(show));
    });
    var wrapper=document.createElement("div");
    wrapper.className="password-field";
    if(label.classList.contains("full")) wrapper.classList.add("full");
    label.before(wrapper);
    wrapper.append(label,button);
    new MutationObserver(function(){wrapper.hidden=label.hidden||input.disabled;if(wrapper.hidden){input.type="password";button.textContent="Show password";button.setAttribute("aria-pressed","false");}}).observe(label,{attributes:true,attributeFilter:["hidden"]});
  });
})();

(function(){
  var role=document.getElementById("role"), type=document.getElementById("contentType");
  if(!role||!type) return;
  var label=type.closest("label");
  function sync(){var visible=role.value==="contributor";label.hidden=!visible;type.disabled=!visible;if(!visible) type.value="";}
  role.addEventListener("change",sync);
  role.form.addEventListener("reset",function(){queueMicrotask(sync);});
  sync();
})();

(function(){
  const form=document.getElementById("registerForm");
  if(!form) return;
  const headings=[...form.querySelectorAll(":scope > .registration-stage")];
  if(headings.length!==3) return;
  const groups=headings.map((heading,index)=>{
    const group=document.createElement("div");
    group.className="registration-step full form-grid";
    group.setAttribute("aria-labelledby","registration-step-"+index);
    heading.id="registration-step-"+index;
    heading.tabIndex=-1;
    heading.before(group);
    let current=heading;
    while(current && (current===heading || !headings.includes(current))){
      const next=current.nextElementSibling;
      group.append(current);
      current=next;
    }
    return group;
  });
  const nav=document.createElement("div");
  nav.className="registration-navigation full";
  const progress=document.createElement("p");
  progress.setAttribute("role","status");
  const back=document.createElement("button"), next=document.createElement("button");
  for(const button of [back,next]){button.type="button";button.className="btn softb";}
  back.textContent="Back";next.textContent="Continue";
  nav.append(progress,back,next);
  form.append(nav);
  let step=0;
  function show(index,focus){
    step=index;
    groups.forEach((group,i)=>group.hidden=i!==step);
    progress.textContent="Step "+(step+1)+" of "+groups.length;
    back.hidden=step===0;
    next.hidden=step===groups.length-1;
    if(focus) headings[step].focus();
  }
  back.onclick=()=>show(step-1,true);
  next.onclick=()=>{
    for(const field of groups[step].querySelectorAll("input,select,textarea")){
      if(field.willValidate&&!field.reportValidity()) return;
    }
    show(step+1,true);
  };
  form.addEventListener("invalid",event=>{
    const index=groups.findIndex(group=>group.contains(event.target));
    if(index>=0 && index!==step) show(index,false);
  },true);
  form.addEventListener("submit",event=>{
    if(step!==groups.length-1){event.preventDefault();event.stopImmediatePropagation();next.click();}
  },true);
  form.addEventListener("reset",()=>queueMicrotask(()=>show(0,false)));
  form.addEventListener("keydown",event=>{
    if(event.key==="Enter" && step<groups.length-1 && event.target.matches("input:not([type=checkbox])")){
      event.preventDefault();next.click();
    }
  });
  show(0,false);
})();
