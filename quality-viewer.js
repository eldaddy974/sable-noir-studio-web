/* Standalone comparison viewer. Links also open the full image natively if
   the dialog API is unavailable. Works with touch and keyboard. */
(function(){
'use strict';
const viewer=document.getElementById('quality-viewer');
if(!viewer)return;
const byId=id=>document.getElementById(id);
const image=byId('quality-view-image'),viewport=byId('quality-viewport');
let zoom=1,fitMode=true,trigger=null,returnToSearch=false;
function displayZoom(value,keepCenter=false){
 if(!image.naturalWidth)return;
 const old=zoom,cx=(viewport.scrollLeft+viewport.clientWidth/2)/old,cy=(viewport.scrollTop+viewport.clientHeight/2)/old;
 zoom=Math.max(.02,Math.min(4,value));
 image.style.width=Math.round(image.naturalWidth*zoom)+'px';
 image.style.height=Math.round(image.naturalHeight*zoom)+'px';
 byId('quality-zoom-value').textContent=Math.round(zoom*100)+' %';
 if(keepCenter){viewport.scrollLeft=Math.max(0,cx*zoom-viewport.clientWidth/2);viewport.scrollTop=Math.max(0,cy*zoom-viewport.clientHeight/2);}
 else{viewport.scrollLeft=0;viewport.scrollTop=0;}
}
function fitImage(){
 fitMode=true;if(!image.naturalWidth)return;
 displayZoom(Math.min(viewport.clientWidth/image.naturalWidth,viewport.clientHeight/image.naturalHeight,1));
}
document.addEventListener('click',event=>{
 const link=event.target.closest?.('[data-quality-view]');if(!link)return;
 const after=link.dataset.qualityView==='after',source=byId(after?'ad-quality-after':'ad-quality-before');
 if(!source?.getAttribute('src')||typeof viewer.showModal!=='function')return;
 const findSource=byId('quality-find-source');if(findSource)findSource.hidden=!byId('ad-quality-search')?.querySelector('button');
 try{viewer.showModal();}catch{return;} // Native link remains available.
 event.preventDefault();trigger=link;fitMode=true;
 byId('quality-viewer-title').textContent=after?'Visuel amélioré':'Visuel précédent';
 image.alt=after?'Visuel amélioré en grand':'Visuel précédent en grand';
 image.onload=()=>{if(fitMode)fitImage();};
 image.src=source.src;if(image.complete&&image.naturalWidth)fitImage();
});
byId('quality-zoom-in').onclick=()=>{fitMode=false;displayZoom(zoom*1.5,true);};
byId('quality-zoom-out').onclick=()=>{fitMode=false;displayZoom(zoom/1.5,true);};
byId('quality-fit').onclick=fitImage;
byId('quality-native').onclick=()=>{fitMode=false;displayZoom(1);};
byId('quality-find-source').onclick=()=>{
 const searchButton=byId('ad-quality-search')?.querySelector('button');
 if(!searchButton)return;
 returnToSearch=true;viewer.close();
};
byId('quality-view-close').onclick=()=>viewer.close();
viewer.addEventListener('close',()=>{image.removeAttribute('src');
 if(returnToSearch){const search=byId('ad-quality-search')?.querySelector('button');search?.focus();search?.scrollIntoView({block:'nearest'});returnToSearch=false;}
 else trigger?.focus();trigger=null;});
window.addEventListener('resize',()=>{if(viewer.open&&fitMode)fitImage();});
})();

