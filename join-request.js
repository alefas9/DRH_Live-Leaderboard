(() => {
  const form=document.getElementById('drh-join-form'), input=document.getElementById('drh-join-username'), button=document.getElementById('drh-join-submit'), status=document.getElementById('drh-join-status');
  let token='', widget, busy=false, ready=false, sent=false;
  const update=()=>{button.disabled=busy||sent||!token;};
  const reset=()=>{token='';update();if(widget!==undefined) window.turnstile.reset(widget);};
  const init=async()=>{
    if(ready||busy||sent)return;busy=true;status.textContent='Φόρτωση επαλήθευσης…';
    try {
      const r=await fetch('/api/join-request',{cache:'no-store'});if(!r.ok)throw Error();const {sitekey}=await r.json();if(!sitekey)throw Error();
      if(!window.turnstile || typeof window.turnstile.render !== 'function') await new Promise((resolve,reject)=>{
        const script=document.createElement('script');
        const callback='drhJoinTurnstileLoaded';
        const cleanup=()=>{clearTimeout(timer);delete window[callback];};
        const fail=()=>{cleanup();script.remove();reject(new Error('Turnstile load failed'));};
        const timer=setTimeout(fail,15000);
        window[callback]=()=>{cleanup();resolve();};
        script.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload='+callback;
        script.async=true;
        script.onerror=fail;
        document.head.append(script);
      });
      widget=window.turnstile.render('#drh-join-captcha',{sitekey,action:'drh_join',size:'flexible',callback:t=>{token=t;status.textContent='';update();},'expired-callback':()=>{token='';update();status.textContent='Η επαλήθευση έληξε. Δοκίμασε ξανά.';},'error-callback':()=>{token='';update();status.textContent='Η επαλήθευση δεν ολοκληρώθηκε. Δοκίμασε ξανά.';}});ready=true;status.textContent='';
    } catch {status.textContent='Τα αιτήματα πρόσκλησης δεν είναι διαθέσιμα αυτή τη στιγμή.';} finally {busy=false;update();}
  };
  for(const id of ['onboard-open','onboard-band-open'])document.getElementById(id)?.addEventListener('click',init);
  form.addEventListener('submit',async e=>{
    e.preventDefault();if(busy||sent||!token)return;
    const username=input.value.trim();if(!/^[a-z0-9_.]{2,32}$/.test(username)||username.includes('..')){status.textContent='Χρησιμοποίησε το μοναδικό Discord username σου, όχι το display name.';return;}
    busy=true;update();status.textContent='Αποστολή αιτήματος…';
    try {const r=await fetch('/api/join-request',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username,token})});const result=await r.json();if(!r.ok||result.ok!==true)throw Error();sent=true;input.value='';input.disabled=true;status.textContent='Το αίτημά σου υποβλήθηκε. Αναμένει έγκριση από τους Admins.';}
    catch {status.textContent='Η αποστολή δεν επιβεβαιώθηκε. Δοκίμασε ξανά.';}
    finally {busy=false;if(!sent)reset();else {token='';update();}}
  });
})();
