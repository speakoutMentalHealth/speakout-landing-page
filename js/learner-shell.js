/* SpeakHub learner shell
   Shared, dependency-free progressive enhancement for learner-facing pages. */
(function(){
  function normalizePath(value){
    try{
      var url=new URL(value,window.location.href);
      return url.pathname.split("/").pop() || "index.html";
    }catch(_){return String(value||"");}
  }

  function markCurrentNavigation(){
    var current=normalizePath(window.location.href);
    document.querySelectorAll(".links,.nav-links").forEach(function(nav){
      if(nav.tagName==="NAV"&&!nav.getAttribute("aria-label")) nav.setAttribute("aria-label","Learner navigation");
    });
    document.querySelectorAll(".links a[href], .nav-links a[href]").forEach(function(link){
      var target=normalizePath(link.getAttribute("href"));
      var logicalActive=link.dataset.roleActive==="true";
      if(logicalActive||target===current) link.setAttribute("aria-current","page");
      else link.removeAttribute("aria-current");
    });
  }

  function normalizeLegacyNavigation(){
    document.body.classList.remove("menu-open");
    document.querySelectorAll(".menu").forEach(function(button){
      button.hidden=true;
      button.setAttribute("aria-hidden","true");
      button.tabIndex=-1;
    });
  }

  function keepActiveNavVisible(){
    var active=document.querySelector('.links [aria-current="page"], .nav-links [aria-current="page"]');
    if(!active) return;
    var nav=active.closest(".links,.nav-links");
    if(!nav) return;
    requestAnimationFrame(function(){
      try{active.scrollIntoView({block:"nearest",inline:"center",behavior:"auto"});}
      catch(_){active.scrollIntoView(false);}
    });
  }

  function labelTableRows(table,headers){
    table.querySelectorAll("tbody tr").forEach(function(row){
      var cells=Array.from(row.children).filter(function(cell){return cell.tagName==="TD";});
      if(cells.length===headers.length){
        cells.forEach(function(cell,index){
          if(!cell.hasAttribute("data-label")) cell.setAttribute("data-label",headers[index]||"");
        });
      }
    });
  }

  function enhanceTables(){
    document.querySelectorAll("table").forEach(function(table){
      if(!table.getAttribute("role")) table.setAttribute("role","table");
      var wrapper=table.closest(".table-wrap");
      if(!wrapper){
        wrapper=document.createElement("div");
        wrapper.className="table-wrap";
        table.parentNode.insertBefore(wrapper,table);
        wrapper.appendChild(table);
      }

      var headers=Array.from(table.querySelectorAll("thead th")).map(function(cell){
        return cell.textContent.trim();
      });
      if(headers.length){
        table.classList.add("learner-card-table");
        wrapper.classList.add("learner-card-table-wrap");
        labelTableRows(table,headers);

        if(table.dataset.learnerTableObserved!=="true"){
          var body=table.querySelector("tbody");
          if(body){
            new MutationObserver(function(){
              labelTableRows(table,headers);
            }).observe(body,{childList:true,subtree:true});
            table.dataset.learnerTableObserved="true";
          }
        }
      }
    });
  }

  function enhanceImages(){
    document.querySelectorAll("img:not([loading])").forEach(function(img){
      if(!img.closest(".brand")) img.setAttribute("loading","lazy");
    });
  }

  function setShellReady(){
    document.documentElement.dataset.learnerShell="ready";
  }

  function enhanceMobileNavigation(){
    document.querySelectorAll(".nav .nav-inner").forEach(function(header){
      var nav=header.querySelector(".links,.nav-links");
      if(!nav || header.querySelector(".learner-menu-toggle")) return;
      var button=document.createElement("button");
      button.type="button";
      button.className="learner-menu-toggle";
      button.textContent="Menu";
      if(!nav.id) nav.id="learner-navigation-"+Array.from(document.querySelectorAll(".nav .nav-inner")).indexOf(header);
      button.setAttribute("aria-controls",nav.id);
      button.setAttribute("aria-expanded","false");
      nav.parentNode.insertBefore(button,nav);
      header.classList.add("learner-compact-nav");
      var mobile=window.matchMedia("(max-width:760px)");
      var backdrop=document.createElement("button");
      backdrop.type="button";
      backdrop.className="learner-menu-backdrop";
      backdrop.tabIndex=-1;
      backdrop.setAttribute("aria-label","Close navigation");
      backdrop.hidden=true;
      header.appendChild(backdrop);
      var opener=button;
      function close(restore){
        header.classList.remove("learner-nav-open");
        button.setAttribute("aria-expanded","false");
        backdrop.hidden=true;
        if(restore && opener.isConnected) opener.focus();
      }
      backdrop.addEventListener("click",function(){close(true);});
      function resize(){if(!mobile.matches) close(false);}
      if(mobile.addEventListener) mobile.addEventListener("change",resize);
      else if(mobile.addListener) mobile.addListener(resize);
      button.addEventListener("click",function(){
        var open=header.classList.toggle("learner-nav-open");
        button.setAttribute("aria-expanded",String(open));
        backdrop.hidden=!open;
        if(open){opener=document.activeElement||button;var first=nav.querySelector("a[href],button:not([disabled])");if(first) first.focus();}
      });
      document.addEventListener("keydown",function(event){
        if(event.key==="Escape" && header.classList.contains("learner-nav-open")){close(true);}
      });
      nav.addEventListener("click",function(event){if(event.target.closest("a[href]")) close();});
    });
  }

  function enhanceAppearance(){
    var header=document.querySelector(".nav .nav-inner");
    if(!header || header.querySelector(".learner-appearance")) return;
    var select=document.createElement("select");
    select.className="learner-appearance";
    select.setAttribute("aria-label","Appearance");
    ["system","light","dark"].forEach(function(mode){
      var option=document.createElement("option");
      option.value=mode;
      option.textContent=mode==="system"?"Auto":mode==="light"?"Light":"Dark";
      select.appendChild(option);
    });
    var media=window.matchMedia("(prefers-color-scheme: dark)");
    var mode="system";
    try{var saved=localStorage.getItem("speakout-learner-appearance");if(["system","light","dark"].includes(saved)) mode=saved;}catch(_){}
    select.value=mode;
    function apply(){document.documentElement.dataset.learnerAppearance=mode==="system"?(media.matches?"dark":"light"):mode;}
    select.addEventListener("change",function(){mode=select.value;try{localStorage.setItem("speakout-learner-appearance",mode);}catch(_){}apply();});
    if(media.addEventListener) media.addEventListener("change",apply);
    else if(media.addListener) media.addListener(apply);
    var nav=header.querySelector(".links,.nav-links");
    if(nav && nav.parentNode===header) header.insertBefore(select,nav);
    else header.appendChild(select);
    apply();
  }

  function enhanceStatus(){
    var status=document.getElementById("statusBox");
    if(!status || status.dataset.learnerStatusEnhanced) return;
    status.dataset.learnerStatusEnhanced="true";
    if(!status.hasAttribute("role")) status.setAttribute("role","status");
    var metrics=document.querySelectorAll(".student-native-dashboard .stat");
    function sync(){
      var loading=/^loading\b/i.test(status.textContent.trim());
      status.classList.toggle("learner-loading",loading);
      status.setAttribute("aria-busy",String(loading));
      metrics.forEach(function(metric){metric.classList.toggle("learner-metric-loading",loading);metric.setAttribute("aria-busy",String(loading));});
    }
    new MutationObserver(sync).observe(status,{childList:true,characterData:true,subtree:true});
    sync();
  }

  function enhanceQuickDock(){
    if(document.querySelector(".student-dock,.learner-quick-dock")) return;
    var header=document.querySelector(".nav .nav-inner.learner-compact-nav");
    if(!header) return;
    var menu=header.querySelector(".learner-menu-toggle");
    var nav=header.querySelector(".links,.nav-links");
    if(!menu || !nav) return;
    var dock=document.createElement("nav");
    dock.className="learner-quick-dock";
    dock.setAttribute("aria-label","Quick navigation");
    var home=header.querySelector("a.brand[href]");
    if(home){
      var link=document.createElement("a");
      link.href=home.href;
      link.textContent="Home";
      dock.appendChild(link);
    }
    var top=document.createElement("button");
    top.type="button";
    top.textContent="Top";
    top.addEventListener("click",function(){window.scrollTo({top:0,behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"});});
    dock.appendChild(top);
    var more=document.createElement("button");
    more.type="button";
    more.textContent="Menu";
    more.setAttribute("aria-controls",nav.id);
    more.setAttribute("aria-expanded",menu.getAttribute("aria-expanded"));
    more.addEventListener("click",function(){menu.click();});
    new MutationObserver(function(){more.setAttribute("aria-expanded",menu.getAttribute("aria-expanded"));}).observe(menu,{attributes:true,attributeFilter:["aria-expanded"]});
    dock.appendChild(more);
    document.body.appendChild(dock);
    document.body.classList.add("learner-has-dock");
  }

  function refreshNavigation(){
    enhanceAppearance();
    enhanceMobileNavigation();
    enhanceQuickDock();
    markCurrentNavigation();
    if(!window.matchMedia('(max-width:760px)').matches) keepActiveNavVisible();
  }

  document.addEventListener("DOMContentLoaded",function(){
    normalizeLegacyNavigation();
    refreshNavigation();
    enhanceStatus();
    enhanceTables();
    enhanceImages();
    setShellReady();
  });

  document.addEventListener("speakout:nav-updated",refreshNavigation);

  window.addEventListener("popstate",refreshNavigation);
})();