/* Progressive enhancement. Existing account controls are unchanged. */
(()=>{
  'use strict';
  const panel=document.getElementById('web-app');
  if(!panel)return;
  const $=id=>document.getElementById(id);
  const install=$('pwa-install'),help=$('pwa-install-help'),save=$('pwa-save'),remove=$('pwa-remove'),offlineStatus=$('pwa-offline-status'),status=$('pwa-status');
  panel.hidden=false;
  let prompt=null,registration=null,busy=false,saved=false;
  const standalone=()=>window.matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
  const secure=window.isSecureContext;
  function message(text,state=''){status.textContent=text;status.dataset.state=state;status.hidden=!text;}
  function updateInstall(){
    const installed=standalone();
    install.hidden=installed;
    if(installed){help.hidden=true;install.setAttribute('aria-expanded','false');$('pwa-description').textContent='Use SpeakOut from your app window and manage selected public offline resources.';}
  }
  function updateNetwork(){
    $('pwa-network').hidden=navigator.onLine!==false;
    save.disabled=busy||!registration||navigator.onLine===false;
    remove.disabled=busy||!registration;
  }
  function setSaved(value){
    saved=Boolean(value);
    remove.hidden=!saved;
    save.textContent=saved?'Refresh offline collection':'Save offline collection';
    offlineStatus.textContent=saved?'Public learning collection saved on this browser.':'Not saved. Save while connected before using the learning tools offline.';
    updateNetwork();
  }
  window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();prompt=event;updateInstall();});
  window.addEventListener('appinstalled',()=>{prompt=null;help.hidden=true;install.setAttribute('aria-expanded','false');install.hidden=true;message('SpeakOut has been installed.','ready');});
  window.matchMedia('(display-mode: standalone)').addEventListener?.('change',updateInstall);
  window.addEventListener('online',updateNetwork);window.addEventListener('offline',updateNetwork);
  install.addEventListener('click',async()=>{
    if(prompt){
      const current=prompt;prompt=null;
      try{
        await current.prompt();
        const choice=await current.userChoice;
        if(choice?.outcome==='accepted'){message('Installation accepted. Open SpeakOut from your home screen or app launcher.','ready');return;}
      }catch{/* Use browser guidance when a prompt is unavailable or rejected. */}
    }
    help.hidden=!help.hidden;install.setAttribute('aria-expanded',String(!help.hidden));
  });
  function send(action){
    return new Promise((resolve,reject)=>{
      const worker=registration?.active;
      if(!worker){reject(new Error('Offline worker unavailable'));return;}
      const channel=new MessageChannel();
      const timeout=setTimeout(()=>{channel.port1.close();reject(new Error('Offline operation timed out'));},90000);
      channel.port1.onmessage=event=>{
        clearTimeout(timeout);channel.port1.close();
        if(event.data?.ok===true)resolve(event.data.saved===true);else reject(new Error('Offline operation failed'));
      };
      try{worker.postMessage({action},[channel.port2]);}
      catch(error){clearTimeout(timeout);channel.port1.close();reject(error);}
    });
  }
  async function operation(action){
    if(busy)return;
    busy=true;updateNetwork();message('');
    offlineStatus.textContent=action==='save'?'Saving public resources…':action==='remove'?'Removing offline resources…':'Checking offline availability…';
    try{
      setSaved(await send(action));
      if(action==='save')message('Offline learning collection is ready.','ready');
      if(action==='remove')message('Offline learning download removed.','ready');
    }catch{
      // Do not claim success if one resource failed or storage was unavailable.
      try{setSaved(await send('status'));}catch{remove.hidden=true;offlineStatus.textContent='Offline availability could not be checked.';}
      if(action==='save')message('Could not save the complete collection. Check your connection or available storage and try again.','error');
      if(action==='remove')message('Could not confirm removal. Try again.','error');
    }finally{busy=false;updateNetwork();}
  }
  save.addEventListener('click',()=>operation('save'));remove.addEventListener('click',()=>operation('remove'));
  updateInstall();updateNetwork();
  // Keep public preview frames and staging design captures separate from the installable application.
  if(window.top!==window.self){
    install.hidden=true;$('pwa-offline-options').hidden=true;
    $('pwa-description').textContent='Web app experience. Installation and offline storage are available on the deployed application, not inside a preview frame.';
    return;
  }
  if(!secure||!('serviceWorker' in navigator)){
    offlineStatus.textContent='This browser or connection does not support offline storage here. You can still use the web app online.';
    return;
  }
  const base=new URL('./',document.baseURI);
  const expected=new URL('community-sw.js',base).href;
  const scope=base.href;
  const start=async()=>{
    try{
      const existing=await navigator.serviceWorker.getRegistration(scope);
      // Never replace an unrelated service worker deployed by the organisation.
      if(existing&&[existing.active,existing.installing,existing.waiting].filter(Boolean).some(w=>w.scriptURL!==expected)){
        offlineStatus.textContent='Offline storage is unavailable because another site worker is active.';return;
      }
      const registered=await navigator.serviceWorker.register(expected,{scope,updateViaCache:'none'});
      // Wait only for this registration, with a bounded failure state.
      const active=await new Promise((resolve,reject)=>{
        if(registered.active){resolve(registered);return;}
        const timer=setTimeout(()=>reject(new Error('Offline setup timed out')),20000);
        const watch=()=>{
          const worker=registered.installing||registered.waiting;
          if(!worker)return;
          const inspect=()=>{if(worker.state==='activated'){clearTimeout(timer);resolve(registered);}else if(worker.state==='redundant'){clearTimeout(timer);reject(new Error('Offline setup failed'));}};
          worker.addEventListener('statechange',inspect);inspect();
        };
        registered.addEventListener('updatefound',watch);watch();
      });
      registration=active;
      updateNetwork();await operation('status');
      if(registered.waiting)message('An app update is ready. Close SpeakOut windows and reopen to use it.');
      registered.addEventListener('updatefound',()=>{
        const worker=registered.installing;
        worker?.addEventListener('statechange',()=>{
          if(worker.state==='installed'&&navigator.serviceWorker.controller)message('An app update is ready. Close SpeakOut windows and reopen to use it.');
        });
      });
    }catch{
      offlineStatus.textContent='Offline setup could not finish. The online web app still works; reconnect and reload to try again.';
      save.disabled=true;
    }
  };
  start();
})();
