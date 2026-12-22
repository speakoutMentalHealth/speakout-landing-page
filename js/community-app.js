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
  function changeNav(){
    const hash=location.hash.slice(1);
    const target=hash.startsWith('department-')||hash==='campus'?'departments':hash||'home';
    for(const anchor of document.querySelectorAll('[data-nav]')){
      if(anchor.dataset.nav===target)anchor.setAttribute('aria-current','location');
      else anchor.removeAttribute('aria-current');
    }
    if(hash.startsWith('department-')){
      const item=document.getElementById(hash);
      if(item){
        if(item.hidden)reset();
        const details=item.querySelector('details');
        if(details)details.open=true;
        requestAnimationFrame(()=>item.scrollIntoView({block:'start'}));
      }
    }
  }
  controls.hidden=false;
  search.addEventListener('input',render);
  filters.forEach(button=>button.addEventListener('click',()=>{active=button.dataset.filter;render();}));
  document.getElementById('reset-filters').addEventListener('click',()=>{reset();search.focus();});
  lowData.addEventListener('click',()=>{
    const enabled=!document.body.classList.contains('low-data');
    document.body.classList.toggle('low-data',enabled);
    lowData.setAttribute('aria-pressed',String(enabled));
  });
  window.addEventListener('hashchange',changeNav);
  render();changeNav();
})();
