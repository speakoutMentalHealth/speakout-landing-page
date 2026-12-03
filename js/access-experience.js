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
    label.insertAdjacentElement("afterend",button);
    if(label.classList.contains("full")) button.classList.add("full");
    new MutationObserver(function(){button.hidden=label.hidden||input.disabled;if(button.hidden){input.type="password";button.textContent="Show password";button.setAttribute("aria-pressed","false");}}).observe(label,{attributes:true,attributeFilter:["hidden"]});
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
