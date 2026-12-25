// Public local-only interactive orientation. No identity, tracking, network, or durable state.
const station=document.querySelector('.department-activity');
if(station){
 const cards=[...station.querySelectorAll('.station-card')],done=new Set(),status=station.querySelector('.station-status'),reset=station.querySelector('.reset-station');
 const update=()=>status.textContent=done.size+' of '+cards.length+' explored';
 for(const card of cards){
  const choices=[...card.querySelectorAll('.station-choice')],feedback=card.querySelector('.station-feedback'),rationale=card.querySelector('.station-rationale').textContent;
  card.querySelector('.station-fallback').hidden=true;
  for(const button of choices)button.addEventListener('click',()=>{
   for(const choice of choices){choice.setAttribute('aria-pressed',String(choice===button));delete choice.dataset.result;}
   const correct=button.dataset.correct==='true';button.dataset.result=correct?'correct':'review';feedback.hidden=false;feedback.dataset.result=button.dataset.result;
   feedback.textContent=(correct?'Good choice. ':'Try another choice. ')+rationale;
   if(correct)done.add(card.dataset.station);update();
  });
 }
 reset.hidden=false;
 reset.addEventListener('click',()=>{
  done.clear();
  for(const card of cards){const feedback=card.querySelector('.station-feedback');feedback.hidden=true;feedback.textContent='';for(const choice of card.querySelectorAll('.station-choice')){choice.setAttribute('aria-pressed','false');delete choice.dataset.result;}}
  update();cards[0]?.querySelector('.station-choice')?.focus();
 });
 update();
}
