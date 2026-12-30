/* Optional local AI cutout. The image is never sent to the model host. */
(function(root){
'use strict';
const KEY='sable-noir-ai-cutout-v1',MODE_KEY='sable-noir-ai-cutout-mode-v1';
// Prefer the smaller model to leave memory available for successive slides.
let mode='light';
try{const saved=localStorage.getItem(MODE_KEY);if(saved==='light'||saved==='detail')mode=saved;}catch{}
let active=false,worker=null,serial=0,cache=new WeakMap(),running=null,queue=[],jobs=new Set(),idleTimer=0;
try{active=localStorage.getItem(KEY)==='on';}catch{}
function enabled(){return active;}
function getMode(){return mode;}
function setMode(value){
 if(!['light','detail'].includes(value)||value===mode)return;
 mode=value;try{localStorage.setItem(MODE_KEY,mode);}catch{}
 stop('Le mode de détourage a changé.');
}
function modeControl(onChange){
 const label=document.createElement('label'),select=document.createElement('select');
 label.append(document.createTextNode('Mode IA '));
 for(const [value,text] of [['light','Léger · environ 16 Mo'],['detail','Détaillé · environ 188 Mo']]){
  const option=document.createElement('option');option.value=value;option.textContent=text;select.append(option);
 }
 select.value=mode;select.onchange=()=>{setMode(select.value);onChange?.();};label.append(select);return label;
}
function methodControl(onChange,initial='auto'){
 const label=document.createElement('label'),select=document.createElement('select');
 label.append(document.createTextNode('Méthode de détourage '));
 for(const [value,text] of [['auto','Automatique'],['birefnet','BiRefNet_HR'],['local','IA locale'],['classic','Classique']]){
  const option=document.createElement('option');option.value=value;option.textContent=text;select.append(option);
 }
 select.value=initial;select.onchange=()=>onChange(select.value);label.append(select);return label;
}
function disposeWorker(){
 clearTimeout(idleTimer);idleTimer=0;
 if(worker){worker.onmessage=null;worker.onerror=null;worker.terminate();worker=null;}
}
function finishJob(job,error,value){
 if(!jobs.has(job))return;
 jobs.delete(job);clearTimeout(job.timer);
 if(error){if(cache.get(job.blob)===job)cache.delete(job.blob);}
 else {job.done=true;job.value=value;}
 for(const listener of job.listeners){
  listener.signal?.removeEventListener('abort',listener.abort);
  if(error)listener.reject(error);else listener.resolve(value);
 }
 job.listeners.clear();
 if(running===job)running=null;
 queueMicrotask(pump);
}
function stop(message){
 disposeWorker();queue=[];cache=new WeakMap();
 for(const job of [...jobs])finishJob(job,Error(message));
 running=null;
}
function abortError(){return Error('Détourage IA interrompu.');}
function cancelIfUnused(job){
 if(job.listeners.size||!jobs.has(job))return;
 if(running===job)disposeWorker();
 finishJob(job,abortError());
}
function setEnabled(value){
 active=!!value;try{localStorage.setItem(KEY,active?'on':'off');}catch{}
 if(!active)stop('Détourage IA désactivé.');
}
function notifyJob(job,detail){
 job.progress=detail;
 for(const listener of job.listeners){try{listener.onProgress?.(detail);}catch{}}
}
function announce(detail){
 if(typeof root.dispatchEvent==='function'&&typeof CustomEvent==='function')root.dispatchEvent(new CustomEvent('sable-ai-cutout-progress',{detail}));
}
function getWorker(){
 if(worker)return worker;
 if(typeof Worker==='undefined'||!root.crypto?.subtle)throw Error('Détourage IA indisponible dans ce navigateur.');
 const current=new Worker(new URL('ai-cutout-worker.js?v=1.0.78',document.baseURI));worker=current;
 current.onmessage=e=>{
  if(worker!==current)return;
  const m=e.data,job=running;
  if(m.type==='progress'){
   if(job){armTimeout(job);notifyJob(job,m);announce(m);}return;
  }
  if(!job||m.id!==job.id)return;
  if(m.type==='mask')finishJob(job,null,{data:new Uint8Array(m.mask),width:m.width,height:m.height});
  else {disposeWorker();finishJob(job,Error(m.message||'Détourage IA impossible.'));}
 };
 current.onerror=e=>{
  e.preventDefault?.();if(worker!==current)return;
  const job=running;disposeWorker();
  if(job)finishJob(job,Error('Le moteur IA s’est arrêté. Relancez le détourage ou choisissez le mode léger.'));
 };
 return current;
}
function armTimeout(job){
 clearTimeout(job.timer);
 job.timer=setTimeout(()=>{
  if(running!==job)return;
  disposeWorker();finishJob(job,Error('Le moteur IA ne répond plus. Relancez le détourage ou choisissez le mode léger.'));
 },180000);
}
function pump(){
 if(running||!active)return;
 clearTimeout(idleTimer);idleTimer=0;
 let job;while(queue.length&&!job){const candidate=queue.shift();if(jobs.has(candidate))job=candidate;}
 if(!job){
  // Release the model after inactivity, keeping downloaded assets in browser storage.
  if(worker)idleTimer=setTimeout(disposeWorker,60000);
  return;
 }
 running=job;armTimeout(job);notifyJob(job,{stage:'prepare',label:'Préparation de l’image'});
 (async()=>{
  const values=await tensorFor(job.blob,job.mode);
  if(running!==job||!jobs.has(job))return;
  const w=getWorker();w.postMessage({type:'infer',id:job.id,mode:job.mode,input:values.buffer},[values.buffer]);
 })().catch(e=>{
  if(running!==job)return;
  disposeWorker();finishJob(job,e);
 });
}
async function tensorFor(blob,selectedMode){
 const size=selectedMode==='light'?320:1024;
 const url=URL.createObjectURL(blob),im=new Image();
 try{
  im.src=url;await im.decode();
  const c=document.createElement('canvas');c.width=c.height=size;
  const ctx=c.getContext('2d',{willReadFrequently:true});ctx.fillStyle='#fff';ctx.fillRect(0,0,size,size);ctx.drawImage(im,0,0,size,size);
  const rgba=ctx.getImageData(0,0,size,size).data,n=size*size,values=new Float32Array(3*n);let max=1;
  for(let i=0;i<rgba.length;i+=4)max=Math.max(max,rgba[i],rgba[i+1],rgba[i+2]);
  const mean=[.485,.456,.406],std=[.229,.224,.225];
  for(let i=0;i<n;i++)for(let k=0;k<3;k++){
   const v=rgba[i*4+k]/max;values[k*n+i]=selectedMode==='light'?(v-mean[k])/std[k]:v-.5;
  }
  c.width=c.height=1;return values;
 }finally{URL.revokeObjectURL(url);}
}
function mask(blob,options={}){
 const signal=options.signal;
 if(!active)return Promise.reject(Error('Détourage IA désactivé.'));
 if(signal?.aborted)return Promise.reject(abortError());
 let job=cache.get(blob);
 if(job?.done)return Promise.resolve(job.value);
 if(!job){
  job={id:++serial,blob,mode,listeners:new Set(),timer:0,done:false};
  cache.set(blob,job);jobs.add(job);queue.push(job);
 }
 return new Promise((resolve,reject)=>{
  const listener={resolve,reject,signal,onProgress:options.onProgress,abort:null};
  listener.abort=()=>{
   if(!job.listeners.delete(listener))return;
   signal?.removeEventListener('abort',listener.abort);reject(abortError());cancelIfUnused(job);
  };
  job.listeners.add(listener);
  try{listener.onProgress?.(job.progress||{stage:'queued',label:'En attente du moteur IA'});}catch{}
  signal?.addEventListener('abort',listener.abort,{once:true});
  if(signal?.aborted)listener.abort();
  queueMicrotask(pump);
 });
}
// A scoped progress display. The estimate advances by phase when the model
// cannot report a real percentage during inference.
function progressControl(){
 const box=document.createElement('div'),bar=document.createElement('progress'),label=document.createElement('span');
 box.className='cutout-progress';box.hidden=true;box.setAttribute('role','group');box.setAttribute('aria-label','Progression du détourage');
 bar.max=100;bar.value=0;bar.setAttribute('aria-label','Avancement du détourage');
 box.append(bar,label);let timer=0,started=0,detail=null;
 function render(){
  if(!detail)return;
  const elapsed=Math.floor((Date.now()-started)/1000);
  const phases={queued:0,prepare:4,initialize:62,analysis:75,finalize:92,complete:100,error:0};
  let percent,description=detail.label||'Détourage en cours';
  if(detail.stage==='download'&&detail.total>0){
   const downloaded=Math.min(100,Math.max(0,Math.floor(detail.loaded/detail.total*100)));
   percent=5+Math.round(downloaded*.55);description+=' · '+downloaded+' % des fichiers';
  }else percent=detail.stage==='error'?Number(bar.value):(phases[detail.stage]??4);
  bar.value=percent;
  const terminal=detail.stage==='complete'||detail.stage==='error';
  box.classList.toggle('is-working',!terminal);
  label.textContent=description+' · '+percent+' %'+(terminal?'':' estimés · '+elapsed+' s');
 }
 function update(value){
  if(!detail||box.hidden){started=Date.now();clearInterval(timer);timer=setInterval(render,1000);}
  detail=value;box.hidden=false;render();
  if(value.stage==='complete'||value.stage==='error'){clearInterval(timer);timer=0;}
 }
 function reset(){clearInterval(timer);timer=0;detail=null;box.hidden=true;bar.value=0;}
 return {element:box,update,reset,destroy:reset};
}
root.SableCutoutProgress={create:progressControl};
root.SableAiCutout={enabled,setEnabled,getMode,setMode,modeControl,methodControl,mask};
})(globalThis);

