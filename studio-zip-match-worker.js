/* Image matching runs off the page's main thread. */
'use strict';
importScripts('pptx-layout.js?v=1.0.84');
let matcher=null;
self.onmessage=async({data})=>{
 try{
  if(data.type==='init'){matcher=await SablePptxLayout.createMatcher(data.blob);self.postMessage({id:data.id});}
  else if(data.type==='match'){
   if(!matcher)throw Error('Comparaison non initialisée.');
   self.postMessage({id:data.id,result:await matcher(data.blob)});
  }
 }catch(e){self.postMessage({id:data.id,error:e.message||'Photo illisible.'});}
};
