// Public directory enhancement only. Does not initialize auth, store private data or call APIs.
(() => {
  'use strict';
  const controls=document.querySelector('[data-enhance]');
  const search=document.getElementById('department-search');
  const cards=[...document.querySelectorAll('[data-department]')];
  const filters=[...document.querySelectorAll('[data-filter]')];
  const count=document.getElementById('result-count');
  const empty=document.getElementById('empty-results');
  const lowData=document.getElementById('low-data');
  let active='all';
  function render(){
    const query=search.value.trim().toLocaleLowerCase();
    const words=query.split(/\s+/).filter(Boolean);
    let visible=0;
    for(const item of cards){
      const title=item.querySelector('.department-top h3')?.textContent||'';
      const subtitle=item.querySelector('.department-top p')?.textContent||'';
      const searchable=(title+' '+subtitle+' '+item.dataset.facility).toLocaleLowerCase();
      item.hidden=!(active==='all'||item.dataset.zone===active)||!words.every(word=>searchable.includes(word));
      if(!item.hidden)visible++;
    }
    for(const button of filters)button.setAttribute('aria-pressed',String(button.dataset.filter===active));
    count.textContent=visible+' of '+cards.length+' departments';
    empty.hidden=visible!==0;
  }
  function reset(){active='all';search.value='';render();}
  if(controls&&search&&count&&empty){
    controls.hidden=false;
    search.addEventListener('input',render);
    filters.forEach(button=>button.addEventListener('click',()=>{active=button.dataset.filter;render();}));
    document.getElementById('reset-filters')?.addEventListener('click',()=>{reset();search.focus();});
    render();
  }
  // Only a non-identifying display preference is kept on this device.
  // Do not fetch optional images before reading that preference.
  const preferenceKey='speakout-community-low-data';
  const photos=[...document.querySelectorAll('img[data-community-photo]')];
  // An explicit photo request overrides device data saving for this page only.
  let showOnThisPage=false;
  function readPreference(){
    const deviceSaving=!showOnThisPage && Boolean(navigator.connection?.saveData);
    try{return localStorage.getItem(preferenceKey)==='1'||deviceSaving;}catch{return deviceSaving;}
  }
  function savePreference(enabled){
    showOnThisPage=!enabled;
    try{if(enabled)localStorage.setItem(preferenceKey,'1');else localStorage.removeItem(preferenceKey);}catch{/* storage may be disabled */}
  }
  const mediaRoot='https://speakout-public-media.speakout-platform-api.workers.dev/';
  function applyLowData(enabled){
    document.body.classList.toggle('low-data',enabled);
    lowData?.setAttribute('aria-pressed',String(enabled));
    for(const photo of photos){
      if(enabled){photo.removeAttribute('src');continue;}
      if(!photo.hasAttribute('src')){
        const original=photo.dataset.communityPhoto;
        photo.referrerPolicy='no-referrer';
        const localPath=window.matchMedia('(max-width: 768px)').matches
          ? original.replace('images/','images/mobile/') : original;
        photo.src=navigator.onLine===false ? localPath : mediaRoot+localPath;
      }
    }
  }
  for(const photo of photos){
    photo.addEventListener('error',()=>{
      if(document.body.classList.contains('low-data'))return;
      if(photo.src.startsWith(mediaRoot))photo.src=photo.src.slice(mediaRoot.length);
      else if(photo.getAttribute('src')?.startsWith('images/mobile/'))photo.src=photo.dataset.communityPhoto;
      else photo.hidden=true;
    });
    photo.addEventListener('load',()=>{photo.hidden=false;});
  }
  applyLowData(readPreference());
  lowData?.addEventListener('click',()=>{
    const enabled=!document.body.classList.contains('low-data');
    savePreference(enabled);
    applyLowData(enabled);
  });
  window.addEventListener('storage',event=>{if(event.key===preferenceKey)applyLowData(readPreference());});
  window.addEventListener('pageshow',()=>applyLowData(readPreference()));
})();
