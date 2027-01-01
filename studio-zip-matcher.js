/* Stream ZIP photos to a disposable worker, one at a time. */
(function(root){
'use strict';
async function match(reference,entries,load,{cancelled=()=>false,progress=()=>{}}={}){
 if(typeof Worker==='undefined'||typeof OffscreenCanvas==='undefined')throw Error('Comparaison automatique indisponible sur ce navigateur. Choisissez une photo dans le ZIP.');
 const worker=new Worker('studio-zip-match-worker.js?v=1.0.84');
 let pending=null,sequence=0,stopped=false;
 const abort=()=>{if(stopped)return;stopped=true;worker.terminate();if(pending){pending.reject(Error('Recherche interrompue.'));pending=null;}};
 worker.onmessage=({data})=>{if(!pending||data.id!==pending.id)return;const p=pending;pending=null;data.error?p.reject(Error(data.error)):p.resolve(data.result);};
 worker.onerror=()=>abort();
 const request=(type,blob)=>new Promise((resolve,reject)=>{
  if(stopped||cancelled()){abort();reject(Error('Recherche interrompue.'));return;}
  const id=++sequence;pending={id,resolve,reject};worker.postMessage({id,type,blob});
 });
 const watch=setInterval(()=>{if(cancelled())abort();},100);
 try{
  await request('init',reference);const found=[];
  for(let i=0;i<entries.length;i++){
   if(cancelled()||stopped)throw Error('Recherche interrompue.');
   progress(i,entries.length);
   try{const entry=entries[i],result=await request('match',await load(entry));
    if(result)found.push({...result,id:entry.id,name:entry.name,entry});
   }catch(e){if(cancelled()||stopped)throw e;}
  }
  progress(entries.length,entries.length);
  return root.SablePptxLayout.choosePlacements(found);
 }finally{clearInterval(watch);abort();}
}
root.SableZipMatcher={match};
})(globalThis);
