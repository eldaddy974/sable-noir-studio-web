/* Optional local AI cutout. The image is never sent to the model host. */
(function(root){
'use strict';
const KEY='sable-noir-ai-cutout-v1',MODE_KEY='sable-noir-ai-cutout-mode-v1';
let mode=/Android|iPhone|iPad|Mobile/i.test(globalThis.navigator?.userAgent||'')?'light':'detail';
try{const saved=localStorage.getItem(MODE_KEY);if(saved==='light'||saved==='detail')mode=saved;}catch{}
let active=false,worker=null,serial=0,cache=new WeakMap(),pending=new Map();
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
function stop(message){
 if(worker)worker.terminate();worker=null;cache=new WeakMap();
 for(const p of pending.values()){clearTimeout(p.timer);p.reject(Error(message));}pending.clear();
}
function setEnabled(value){
 active=!!value;try{localStorage.setItem(KEY,active?'on':'off');}catch{}
 if(!active)stop('Détourage IA désactivé.');
}
function announce(detail){
 if(typeof root.dispatchEvent==='function'&&typeof CustomEvent==='function')root.dispatchEvent(new CustomEvent('sable-ai-cutout-progress',{detail}));
}
function getWorker(){
 if(worker)return worker;
 if(typeof Worker==='undefined'||!root.crypto?.subtle)throw Error('Détourage IA indisponible dans ce navigateur.');
 worker=new Worker(new URL('ai-cutout-worker.js?v=1.0.61',document.baseURI));
 worker.onmessage=e=>{
  const m=e.data;if(m.type==='progress'){announce(m);return;}
  const p=pending.get(m.id);if(!p)return;pending.delete(m.id);clearTimeout(p.timer);
  if(m.type==='mask')p.resolve({data:new Uint8Array(m.mask),width:m.width,height:m.height});
  else p.reject(Error(m.message||'Détourage IA impossible.'));
 };
 worker.onerror=()=>stop('Le moteur IA n’a pas pu démarrer. Vérifiez la connexion et la mémoire disponible.');
 return worker;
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
function mask(blob){
 if(!active)return Promise.reject(Error('Détourage IA désactivé.'));
 if(cache.has(blob))return cache.get(blob);
 const selectedMode=mode;
 const promise=(async()=>{
  const values=await tensorFor(blob,selectedMode);if(!active||mode!==selectedMode)throw Error('Détourage IA désactivé.');
  const w=getWorker(),id=++serial;
  return new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>stop('Le détourage IA a dépassé le délai disponible.'),600000);
   pending.set(id,{resolve,reject,timer});
   try{w.postMessage({type:'infer',id,mode:selectedMode,input:values.buffer},[values.buffer]);}catch(e){clearTimeout(timer);pending.delete(id);reject(e);}
  });
 })();
 cache.set(blob,promise);promise.catch(()=>cache.delete(blob));return promise;
}
root.SableAiCutout={enabled,setEnabled,getMode,setMode,modeControl,methodControl,mask};
})(globalThis);

