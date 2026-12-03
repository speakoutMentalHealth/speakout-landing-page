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
    label.appendChild(button);
  });
})();
