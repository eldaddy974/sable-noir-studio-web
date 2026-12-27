/* Public configuration only. No account password or privileged key in this file. */
(function(){'use strict';
 const api='https://rbuxbkzluqckhvpavcre.supabase.co/functions/v1/studio-api';
 const key='sable-noir-studio-cloud-session-v1',page=location.pathname.split('/').pop(),isLogin=page===''||page==='index.html',isPlayer=page==='player.html';
 function current(){try{return JSON.parse(localStorage.getItem(key)||'null');}catch{return null;}}
 function remember(session){localStorage.setItem(key,JSON.stringify(session));}
 function forget(){localStorage.removeItem(key);}
 function goLogin(){const wantsPreview=isPlayer&&new URLSearchParams(location.search).get('preview')==='1';location.replace('index.html'+(wantsPreview?'?preview=1':isPlayer?'?lecteur=1':''));}
 function valid(){const s=current();return s&&/^[a-f0-9]{64}$/.test(s.token)&&Date.parse(s.expires)>Date.now()?s:null;}
 async function request(path,init={}){if(/^https:\/\//.test(path))return fetch(path,init);const headers=new Headers(init.headers||{}),s=valid();if(s)headers.set('x-studio-session',s.token);const r=await fetch(api+path,{...init,headers,cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'});if(r.status===401&&path!=='/login'){forget();if(!isLogin)goLogin();}return r;}
 async function logout(){try{await request('/logout',{method:'POST'});}catch{}forget();try{localStorage.removeItem('sable-noir-cloud-player-publication-v1');await caches.delete('sable-noir-cloud-media-v1');}catch{}location.replace('index.html');}
 globalThis.StudioCloud={request,valid,remember,forget,logout};
 if(!isLogin){const s=valid();if(!s){goLogin();return;}if(!isPlayer&&s.role==='player'){location.replace('player.html');return;}}
 document.addEventListener('DOMContentLoaded',()=>{
  if(isLogin){const form=document.getElementById('cloud-login');const message=document.getElementById('login-message');const params=new URLSearchParams(location.search),player=params.has('lecteur'),preview=params.get('preview')==='1';if(player)document.getElementById('login-heading').textContent='Connexion au lecteur';else if(preview)document.getElementById('login-heading').textContent='Connexion au Studio — aperçu';
   const destination=s=>s.role==='player'?'player.html':preview?'player.html?preview=1':player?'player.html':'studio.html';
   if(valid()){const s=valid();location.replace(destination(s));return;}
   form.addEventListener('submit',async e=>{e.preventDefault();const button=form.querySelector('button');button.disabled=true;message.textContent='Connexion…';try{const response=await request('/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:form.username.value,password:form.password.value})});const data=await response.json();if(!response.ok)throw Error(data.error||'Connexion impossible.');remember(data);form.reset();location.replace(destination(data));}catch(err){message.textContent=err.message;button.disabled=false;}});
  }else{for(const form of document.querySelectorAll('.logout-form'))form.addEventListener('submit',e=>{e.preventDefault();logout();});}
 });
})();
