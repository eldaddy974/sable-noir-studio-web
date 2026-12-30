/* Local IS-Net inference. Only model/runtime assets are downloaded. */
'use strict';
const CDN='https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/';
const ASSETS={
 js:{url:CDN+'ort.wasm.min.js',size:48327,sha:'65e09376df69107e881b5c34d2d37aed333a366b6d941073ec518168e269b87d'},
 module:{url:CDN+'ort-wasm-simd-threaded.mjs',size:20856,sha:'30dd851d9c00622940500f71ddd2ff8820c5cb65270816080175b958705385a8'},
 wasm:{url:CDN+'ort-wasm-simd-threaded.wasm',size:11210254,sha:'71aef04959c5c1b6de461b6538e2058e306610034a85aad2742d0c7fd4533fe4'},
 light:{url:'https://huggingface.co/edgetools/u2netp/resolve/25dee37ab19c5b6ad64ba6578eba63f1ae07720c/u2netp.onnx?download=true',size:4574861,sha:'309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8'},
 model:{url:'https://huggingface.co/x-Liola-x/isnet-general-use-onnx/resolve/362ef325895d0d088b979de093494da7e6f17047/isnet-general-use.onnx?download=true',size:176213804,sha:'4c56bbc21588459dda11efba5a4a8ee163969da109ae170fb1988c1c2ea4a90a'}
};
const CACHE='sable-noir-isnet-ort122-v1';
let sessionPromise=null,chain=Promise.resolve();
const hex=bytes=>Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
function progress(label,loaded,total){self.postMessage({type:'progress',label,loaded,total});}
async function asset(a,label,cacheable=false){
 let cache=null,response=null;
 if(cacheable)try{cache=await caches.open(CACHE);response=await cache.match(a.url);}catch{}
 const cached=!!response;
 if(!response)response=await fetch(a.url,{credentials:'omit',cache:'default'});
 if(!response.ok)throw Error('Téléchargement de '+label+' impossible ('+response.status+').');
 const bytes=new Uint8Array(a.size);let offset=0;
 if(response.body?.getReader){
  const reader=response.body.getReader();
  try{while(true){const {done,value}=await reader.read();if(done)break;if(offset+value.length>bytes.length)throw Error('Fichier '+label+' trop volumineux.');bytes.set(value,offset);offset+=value.length;if(!cached&&cacheable)progress(label,offset,a.size);}}
  finally{reader.releaseLock();}
 }else{const b=new Uint8Array(await response.arrayBuffer());if(b.length>bytes.length)throw Error('Fichier invalide.');bytes.set(b);offset=b.length;}
 if(offset!==a.size||hex(await crypto.subtle.digest('SHA-256',bytes))!==a.sha){
  if(cached&&cache){await cache.delete(a.url);return asset(a,label,cacheable);}
  throw Error('Vérification de '+label+' échouée.');
 }
 if(cache&&!cached)try{await cache.put(a.url,new Response(bytes));}catch{}
 return bytes;
}
async function initialize(mode){
 if(sessionPromise)return sessionPromise;
 sessionPromise=(async()=>{
  progress('Chargement du modèle IA',0,(mode==='light'?ASSETS.light:ASSETS.model).size);
  const [js,mod,wasm,model]=await Promise.all([
   asset(ASSETS.js,'le moteur'),asset(ASSETS.module,'le module'),asset(ASSETS.wasm,'le moteur WebAssembly',true),asset(mode==='light'?ASSETS.light:ASSETS.model,'le modèle IA',true)
  ]);
  const jsURL=URL.createObjectURL(new Blob([js],{type:'text/javascript'})),moduleURL=URL.createObjectURL(new Blob([mod],{type:'text/javascript'})),wasmURL=URL.createObjectURL(new Blob([wasm],{type:'application/wasm'}));
  try{
   importScripts(jsURL);
   ort.env.wasm.numThreads=1;ort.env.wasm.proxy=false;
   ort.env.wasm.wasmPaths={mjs:moduleURL,wasm:wasmURL};
   progress('Initialisation du modèle IA',0,0);
   return await ort.InferenceSession.create(model,{executionProviders:['wasm'],graphOptimizationLevel:'basic'});
  }finally{URL.revokeObjectURL(jsURL);URL.revokeObjectURL(moduleURL);URL.revokeObjectURL(wasmURL);}
 })().catch(e=>{sessionPromise=null;throw e;});
 return sessionPromise;
}
async function infer(message){
 const mode=message.mode==='light'?'light':'detail',size=mode==='light'?320:1024;
 if(message.input.byteLength!==3*size*size*4)throw Error('Dimensions de l’image invalides.');
 const session=await initialize(mode);progress('Analyse du produit',0,0);
 const tensor=new ort.Tensor('float32',new Float32Array(message.input),[1,3,size,size]);
 let output;
 try{
  output=(await session.run({[session.inputNames[0]]:tensor},[session.outputNames[0]]))[session.outputNames[0]];
  const values=output.data;if(values.length!==size*size)throw Error('Dimensions du masque IA inattendues.');
  let lo=Infinity,hi=-Infinity;for(let i=0;i<values.length;i++){const v=values[i];if(!Number.isFinite(v))throw Error('Masque IA invalide.');lo=Math.min(lo,v);hi=Math.max(hi,v);}
  const mask=new Uint8Array(values.length),range=hi-lo;
  if(hi<.05||range<.00001)throw Error('Le modèle ne distingue pas de produit sur cette image.');
  for(let i=0;i<values.length;i++)mask[i]=Math.round(255*Math.max(0,Math.min(1,(values[i]-lo)/range)));
  self.postMessage({type:'mask',id:message.id,width:size,height:size,mask:mask.buffer},[mask.buffer]);
 }finally{tensor.dispose?.();output?.dispose?.();}
}
self.onmessage=e=>{
 const m=e.data;if(m?.type!=='infer')return;
 chain=chain.then(()=>infer(m)).catch(err=>{self.postMessage({type:'error',id:m.id,message:err?.message||'Détourage IA impossible.'});});
};
