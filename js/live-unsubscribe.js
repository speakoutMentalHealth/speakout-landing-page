const token=location.hash.slice(1),button=document.getElementById('stop'),out=document.getElementById('result');
if(!/^[a-f0-9]{32}\.[a-f0-9]{64}$/.test(token)){button.disabled=true;out.textContent='This link is incomplete. Sign in to SpeakOut Live to manage your choices.';}
button.onclick=async()=>{
 button.disabled=true;
 try{
  const res=await fetch('https://speakout-platform-api.speakout-platform-api.workers.dev/v1/live-automation/unsubscribe',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({token}),referrerPolicy:'no-referrer',credentials:'omit',cache:'no-store'});
  if(!res.ok||!(await res.json()).ok)throw Error('not confirmed');
  history.replaceState(null,'',location.pathname);out.textContent='This email choice has been withdrawn.';
 }catch{out.textContent='Withdrawal was not confirmed. Try again or manage choices in your account.';button.disabled=false;}
};
