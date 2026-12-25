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
  const applyLowData=enabled=>{
    document.body.classList.toggle('low-data',enabled);
    lowData?.setAttribute('aria-pressed',String(enabled));
  };
  lowData?.addEventListener('click',()=>{
    const enabled=!document.body.classList.contains('low-data');
    applyLowData(enabled);
  });
})();
