/* Full-screen preview with a viewport fallback for browsers without the
 * Fullscreen API. The caller supplies the slide renderer. */
(function(){
'use strict';
function open(render,onClose=()=>{},options={}){
 const doc=document,previous=doc.activeElement,overlay=doc.createElement('div');
 overlay.className='preview-screen'+(options.playlist?' preview-screen-playlist':'');
 overlay.setAttribute('role','dialog');
 overlay.setAttribute('aria-modal','true');
 overlay.setAttribute('aria-label','Aperçu animé en plein écran');
 const stage=doc.createElement('div'),exit=doc.createElement('button');
 stage.className='preview-screen-stage';
 exit.type='button';exit.className='preview-screen-exit';exit.textContent='Échap · Fermer';
 overlay.append(stage,exit);
 const siblings=Array.from(doc.body.children).map(el=>[el,el.inert]);
 const overflow=doc.body.style.overflow;
 let closed=false,nativeEntered=false,frameDoc=null;
 const fullscreenElement=()=>doc.fullscreenElement||doc.webkitFullscreenElement;
 const update=(...args)=>{if(!closed)render(stage,...args);};
 function close(){
  if(closed)return;
  closed=true;
  doc.removeEventListener('keydown',onKey,true);
  frameDoc?.removeEventListener?.('keydown',onKey,true);
  doc.removeEventListener('fullscreenchange',onFullscreen);
  doc.removeEventListener('webkitfullscreenchange',onFullscreen);
  if(fullscreenElement()===overlay){
   try{(doc.exitFullscreen||doc.webkitExitFullscreen)?.call(doc)?.catch?.(()=>{});}catch{}
  }
  overlay.remove();
  for(const [el,inert] of siblings)el.inert=inert;
  doc.body.style.overflow=overflow;
  previous?.focus?.({preventScroll:true});
  onClose();
 }
 function onKey(e){
  if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close();return;}
  if(options.playlist&&frameDoc&&['ArrowLeft','ArrowRight'].includes(e.key)){
   const button=frameDoc.getElementById('preview-'+(e.key==='ArrowLeft'?'previous':'next'));
   if(button&&!button.disabled){e.preventDefault();e.stopPropagation();button.click();}return;
  }
  if(e.key==='Tab'){
   e.preventDefault();
   const controls=options.playlist&&frameDoc?[exit,...['preview-previous','preview-next','preview-pause'].map(id=>frameDoc.getElementById(id)).filter(b=>b&&!b.disabled)]:[exit];
   const active=frameDoc?.activeElement,at=controls.indexOf(active)>=0?controls.indexOf(active):controls.indexOf(doc.activeElement);
   controls[(at+(e.shiftKey?-1:1)+controls.length)%controls.length].focus();
  }
 }
 function onFullscreen(){
  if(fullscreenElement()===overlay)nativeEntered=true;
  else if(nativeEntered)close();
 }
 // The playlist preview is a same-origin player. Keyboard events inside its
 // document do not bubble to the Studio document.
 function onFrameLoad(e){
  if(e.target.tagName!=='IFRAME')return;
  try{frameDoc?.removeEventListener?.('keydown',onKey,true);frameDoc=e.target.contentDocument;frameDoc?.addEventListener('keydown',onKey,true);}catch{frameDoc=null;}
 }
 for(const [el] of siblings)el.inert=true;
 doc.body.style.overflow='hidden';doc.body.append(overlay);
 exit.onclick=close;
 doc.addEventListener('keydown',onKey,true);
 doc.addEventListener('fullscreenchange',onFullscreen);
 doc.addEventListener('webkitfullscreenchange',onFullscreen);
 overlay.addEventListener('load',onFrameLoad,true);
 exit.focus({preventScroll:true});
 try{
  const request=overlay.requestFullscreen||overlay.webkitRequestFullscreen;
  // Denial leaves the viewport-sized preview in place.
  request?.call(overlay)?.catch?.(()=>{});
 }catch{}
 try{update();}catch(e){close();throw e;}
 return {update,close};
}
globalThis.SablePreviewScreen={open};
})();
