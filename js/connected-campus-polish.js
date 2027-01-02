// Restore existing bookmarked sections when they are inside a collapsed group.
function revealSection(){
  let id;
  try{id=decodeURIComponent(location.hash.slice(1));}catch{return;}
  if(!id)return;
  const target=document.getElementById(id);
  if(!target)return;
  let details=target.closest('details');
  if(!details)return;
  while(details){details.open=true;details=details.parentElement?.closest('details');}
  target.scrollIntoView({block:'start'});
}
revealSection();
window.addEventListener('hashchange',revealSection);
