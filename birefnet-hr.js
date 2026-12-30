/* BiRefNet_HR through the author's public Hugging Face Space. */
(function(root){
'use strict';
const BASE='https://zhengpeng7-birefnet-demo.hf.space';
let active=false,asked=false,token='',cache=new WeakMap(),tail=Promise.resolve(),prompt=null,indexPromise=null,generation=0;
const controllers=new Set();
function enabled(){return active;}
function emit(name,detail){root.dispatchEvent?.(new CustomEvent(name,{detail}));}
function refresh(){
 for(const el of document.querySelectorAll('[data-birefnet-control]')){
  el.querySelector('summary').textContent='BiRefNet_HR · '+(active?'activé':'désactivé');
  el.querySelector('button').textContent=active?'Désactiver BiRefNet_HR':'Activer BiRefNet_HR';
 }
}
function disable(){
 active=false;token='';cache=new WeakMap();indexPromise=null;generation++;
 for(const c of controllers)c.abort();
 refresh();emit('sable-birefnet-mode',false);
}
// Consent and optional token live only in this page's memory.
function ensureEnabled(){
 if(active)return Promise.resolve(true);
 if(prompt)return prompt;
 asked=true;
 prompt=new Promise(resolve=>{
  const d=document.createElement('dialog');d.className='birefnet-dialog';
  const h=document.createElement('h2');h.textContent='Activer BiRefNet_HR';
  const p=document.createElement('p');p.textContent='Les photos à détourer seront envoyées à la démo publique de Hugging Face. Le service tiers peut conserver les fichiers et limiter les traitements. Ce choix s’applique à toutes les opérations de détourage du Studio jusqu’au rechargement de la page.';
  const label=document.createElement('label');label.textContent='Jeton Hugging Face (facultatif)';
  const input=document.createElement('input');input.type='password';input.autocomplete='off';input.placeholder='hf_…';label.append(input);
  const help=document.createElement('p');help.className='helper';help.textContent='Le quota anonyme peut être épuisé. Un jeton utilise votre quota Hugging Face et reste uniquement en mémoire dans cet onglet. Certains abonnements peuvent facturer les dépassements selon vos réglages.';
  const link=document.createElement('a');link.href='https://huggingface.co/settings/tokens';link.target='_blank';link.rel='noopener noreferrer';link.textContent='Gérer mes jetons Hugging Face';
  const row=document.createElement('div');row.className='cutout-preview-controls';
  const cancel=document.createElement('button'),accept=document.createElement('button');
  cancel.type=accept.type='button';cancel.className='btn secondary';accept.className='btn primary';
  cancel.textContent='Annuler';accept.textContent='Autoriser l’envoi et activer';
  row.append(cancel,accept);d.append(h,p,label,help,link,row);
  let done=false;
  function finish(ok){
   if(done)return;done=true;
   if(ok){token=input.value.trim();active=true;refresh();emit('sable-birefnet-mode',true);}
   input.value='';d.close();d.remove();resolve(ok);
  }
  cancel.onclick=()=>finish(false);accept.onclick=()=>finish(true);
  d.addEventListener('cancel',e=>{e.preventDefault();finish(false);});
  document.body.append(d);d.showModal();
 }).finally(()=>{prompt=null;});
 return prompt;
}
function mountControl(host,onChange){
 const d=document.createElement('details');d.dataset.birefnetControl='';d.className='birefnet-control';
 const summary=document.createElement('summary'),p=document.createElement('p'),b=document.createElement('button');
 p.className='helper';p.textContent='Détourage haute définition avec la démo publique de Hugging Face. Les photos lui sont envoyées après votre autorisation.';
 b.type='button';b.className='btn secondary';
 b.onclick=async()=>{if(active)disable();else await ensureEnabled();refresh();onChange?.(active);};
 d.append(summary,p,b);host.append(d);refresh();return d;
}
function progress(label){emit('sable-birefnet-progress',{label});}
function errorFor(message){
 if(/quota|runs limit|zerogpu|exceeded/i.test(message||''))return Error('Quota Hugging Face épuisé. Réactivez BiRefNet_HR avec votre jeton ou réessayez plus tard.');
 return Error('La démo BiRefNet_HR est indisponible. Réessayez plus tard ou désactivez ce mode.');
}
async function execute(originalFile,makeInput,signal){
 if(!active)throw Error('BiRefNet_HR a été désactivé.');
 const controller=new AbortController();controllers.add(controller);
 const abort=()=>controller.abort();
 if(signal?.aborted)abort();else signal?.addEventListener('abort',abort,{once:true});
 const timer=setTimeout(()=>controller.abort(),480000);
 const headers=token?{'X-HF-Authorization':'Bearer '+token}:{};
 const opts={signal:controller.signal,credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'};
 async function request(path,init={}){
  const res=await fetch(BASE+path,{...opts,...init,headers:{...headers,...init.headers}});
  if(!res.ok){
   if(res.status===401||res.status===403)throw Error('Accès Hugging Face refusé. Vérifiez votre jeton et ses permissions.');
   if(res.status===429)throw errorFor('quota');
   throw errorFor('');
  }
  return res;
 }
 try{
  if(!indexPromise){
   indexPromise=request('/config').then(r=>r.json()).then(config=>{
    const dep=config.dependencies?.find(d=>d.api_name==='image'&&d.backend_fn&&d.queue);
    if(!Number.isInteger(dep?.id))throw errorFor('');
    return dep.id;
   }).catch(e=>{indexPromise=null;throw e;});
  }
  const fnIndex=await indexPromise;
  progress('Préparation de la photo…');
  // Send the original file when the Space can decode it. Avoid shrinking a
  // high-resolution source to the preview size before inference.
  const blob=originalFile && /^image\/(png|jpeg|webp)$/i.test(originalFile.type) && originalFile.size<=30*1024*1024
   ? originalFile : await makeInput();
  if(!active||controller.signal.aborted)throw Error('Détourage interrompu.');
  if(!blob||blob.size>30*1024*1024)throw Error('La photo préparée dépasse 30 Mo.');
  const ext=blob.type==='image/jpeg'?'jpg':blob.type==='image/webp'?'webp':'png';
  const form=new FormData();form.append('files',blob,'produit.'+ext);
  progress('Envoi à Hugging Face…');
  const uploaded=await (await request('/gradio_api/upload',{method:'POST',body:form})).json();
  if(!Array.isArray(uploaded)||typeof uploaded[0]!=='string')throw errorFor('');
  const session=Array.from(crypto.getRandomValues(new Uint8Array(12)),v=>v.toString(16).padStart(2,'0')).join('');
  const job=await (await request('/gradio_api/queue/join',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
   data:[{path:uploaded[0],meta:{_type:'gradio.FileData'}},'2048x2048','BiRefNet_HR'],fn_index:fnIndex,session_hash:session
  })})).json();
  if(typeof job.event_id!=='string')throw errorFor('');
  progress('BiRefNet_HR traite la photo…');
  const stream=await request('/gradio_api/queue/data?session_hash='+session);
  const reader=stream.body?.getReader();if(!reader)throw errorFor('');
  const decoder=new TextDecoder();let buffer='',file=null;
  try{
   while(true){
    const {value,done}=await reader.read();
    buffer+=decoder.decode(value||new Uint8Array(),{stream:!done}).replace(/\r/g,'');
    let end;
    while((end=buffer.indexOf('\n\n'))>=0){
     const event=buffer.slice(0,end);buffer=buffer.slice(end+2);
     const data=event.match(/^data:\s*(.+)$/m)?.[1];if(!data)continue;
     const msg=JSON.parse(data);
     if(msg.event_id!==job.event_id)continue;
     if(msg.msg==='process_completed'){
      if(!msg.success)throw errorFor(JSON.stringify(msg.output||{}));
      file=msg.output?.data?.[0]?.[1];break;
     }
    }
    if(file||done)break;
   }
  }finally{try{await reader.cancel();}catch{}}
  const url=new URL(file?.url||'',BASE);
  if(!file||url.origin!==BASE||!url.pathname.startsWith('/gradio_api/file='))throw errorFor('');
  const result=await request(url.pathname+url.search);
  const png=await result.blob();
  if(png.size>40*1024*1024||!/^image\//i.test(png.type))throw errorFor('');
  progress('Détourage BiRefNet_HR reçu.');return png;
 }catch(e){
  if(e.name==='AbortError')throw Error('Détourage interrompu ou délai dépassé.');
  if(e instanceof TypeError)throw Error('Connexion à Hugging Face impossible. Vérifiez le réseau puis réessayez.');
  throw e;
 }finally{clearTimeout(timer);controllers.delete(controller);signal?.removeEventListener('abort',abort);}
}
function cutout(original,makeInput,signal){
 if(!active)return Promise.reject(Error('BiRefNet_HR est désactivé.'));
 if(signal?.aborted)return Promise.reject(Error('Détourage interrompu.'));
 let task=cache.get(original);
 if(!task){
  const version=generation,controller=new AbortController();
  task={controller,users:0,settled:false,promise:null};
  const current=task;
  task.promise=tail.catch(()=>{}).then(()=>{
   if(version!==generation||controller.signal.aborted)throw Error('Détourage interrompu.');
   return execute(original,makeInput,controller.signal);
  });
  tail=task.promise.catch(()=>{});cache.set(original,task);
  task.promise.then(()=>{current.settled=true;},()=>{
   current.settled=true;if(cache.get(original)===current)cache.delete(original);
  });
 }
 task.users++;
 return new Promise((resolve,reject)=>{
  let done=false;
  function finish(fn,value){
   if(done)return;done=true;signal?.removeEventListener('abort',cancel);task.users--;
   if(!task.settled&&task.users===0){
    if(cache.get(original)===task)cache.delete(original);
    task.controller.abort();
   }
   fn(value);
  }
  function cancel(){finish(reject,Error('Détourage interrompu.'));}
  signal?.addEventListener('abort',cancel,{once:true});
  task.promise.then(v=>finish(resolve,v),e=>finish(reject,e));
 });
}
// Show the two versions before replacing a visual in any Studio workflow.
function compare(original,cut){
 return new Promise(resolve=>{
  const d=document.createElement('dialog');d.className='cutout-preview';
  const h=document.createElement('h2');h.textContent='Comparer avec BiRefNet_HR';d.append(h);
  const grid=document.createElement('div');grid.className='cutout-preview-grid';
  const urls=[];
  for(const [label,blob] of [['Original',original],['BiRefNet_HR · fond transparent',cut]]){
   const f=document.createElement('figure'),caption=document.createElement('figcaption'),view=document.createElement('div'),stage=document.createElement('div'),img=document.createElement('img');
   caption.textContent=label;view.className='birefnet-compare-image';stage.className='birefnet-compare-stage';img.alt=label;
   const url=URL.createObjectURL(blob);urls.push(url);img.src=url;stage.append(img);view.append(stage);f.append(caption,view);grid.append(f);
  }
  const row=document.createElement('div');row.className='cutout-preview-controls';
  const keep=document.createElement('button'),use=document.createElement('button'),zoom=document.createElement('button');
  keep.type=use.type=zoom.type='button';keep.className=zoom.className='btn secondary';use.className='btn primary';
  keep.textContent='Garder l’original';use.textContent='Utiliser BiRefNet_HR';zoom.textContent='Zoomer côte à côte';
  zoom.hidden=!root.SableVisualCompare;zoom.onclick=()=>root.SableVisualCompare?.zoomPair(original,{blob:cut,title:'BiRefNet_HR'});
  row.append(zoom,keep,use);d.append(grid,row);
  const previous=document.activeElement;let done=false;
  function finish(choice){if(done)return;done=true;d.close();d.remove();urls.forEach(URL.revokeObjectURL);previous?.focus?.();resolve(choice);}
  keep.onclick=()=>finish(false);use.onclick=()=>finish(true);
  d.addEventListener('cancel',e=>{e.preventDefault();finish(false);});
  document.body.append(d);d.showModal();
 });
}
root.SableBirefnet={enabled,shouldOffer:()=>!active&&(!asked||!!prompt),ensureEnabled,disable,mountControl,cutout,compare};
document.addEventListener('DOMContentLoaded',()=>{
 const header=document.querySelector('main .topbar');
 if(header){const host=document.createElement('div');host.className='birefnet-settings';header.after(host);mountControl(host);}
});
})(globalThis);

