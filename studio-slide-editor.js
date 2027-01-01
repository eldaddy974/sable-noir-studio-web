/* Accessible hit areas over the same reference coordinates as the ad renderer. */
(function(root){
'use strict';
const labels={hook:'Accroche',brand:'Marque',product:'Nom du produit',capacity:'Contenance',price:'Prix de vente',oldPrice:'Ancien prix',notes:'Mentions',signature:'Signature',image:'Visuel',style:'Thème et couleurs'};
function zones(ad,hasImage){
 const f=ad.fields||{},x=hasImage?875:172,w=hasImage?965:1576,boxW=Math.min(w,hasImage?965:1050),bx=x+(w-boxW)/2;
 const a=[['style',0,0,1920,1080]];
 if(hasImage)a.push(['image',62,83,746,808]);
 // The heading is always shown for price advertisements.
 const raw=String(f.hook||'').trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ');
 const automatic=!raw||/^(?:mois de )?(?:janv(?:ier)?|fevr(?:ier)?|mars|avr(?:il)?|mai|juin|juil(?:let)?|aout|sept(?:embre)?|oct(?:obre)?|nov(?:embre)?|dec(?:embre)?)\.?(?:\s*\d{4})?$/i.test(raw)||/^(?:(?:les|nos) )?(?:offres?|promos?|promotions?|stars?) du (?:mois|moment)$/.test(raw);
 const hy=automatic?30:119,hh=automatic?112:70;
 a.push(['hook',x,hy,Math.min(w,automatic?560:760),hh]);
 let top=119+91;
 if(f.brand){a.push(['brand',x,top,w,76]);top+=82;}
 a.push(['product',x,top,w,Math.max(30,466-top)]);
 if(f.oldPrice){const ow=Math.min(boxW*.7,410);a.push(['oldPrice',bx+(boxW-ow)/2,518,ow,85],['price',bx+20,603,boxW-40,267]);}
 else a.push(['price',bx+20,508,boxW-40,367]);
 const left=ad.theme==='ote2'?220:76,right=1844;
 if(f.signature&&f.notes){const mid=left+(right-left)*.48;a.push(['signature',left,955,mid-left,86],['notes',mid+12,955,right-mid-12,86]);}
 else if(f.signature)a.push(['signature',left,955,right-left,86]);
 else a.push(['notes',left,955,right-left,86]);
 return a;
}
function mount(host,{onSelect}){
 const layer=document.createElement('div');layer.className='iw-zone-layer';layer.setAttribute('aria-label','Zones modifiables de la diapositive');host.append(layer);
 let signature='',active=null;
 function update(ad,hasImage){
  const list=zones(ad,hasImage),next=JSON.stringify(list);if(next===signature)return;signature=next;
  layer.replaceChildren();
  for(const [key,x,y,w,h] of list){
   const b=document.createElement('button');b.type='button';b.className='iw-zone';b.dataset.zone=key;b.title=labels[key];b.setAttribute('aria-label','Modifier : '+labels[key]);
   Object.assign(b.style,{left:x/19.2+'%',top:y/10.8+'%',width:w/19.2+'%',height:h/10.8+'%'});
   b.setAttribute('aria-pressed',String(key===active));b.onclick=()=>{setActive(key);onSelect(key);};layer.append(b);
  }
 }
 function setActive(key){active=key;for(const b of layer.children)b.setAttribute('aria-pressed',String(b.dataset.zone===key));}
 return {update,setActive,labels};
}
root.SableSlideEditor={mount,labels,zones};
})(globalThis);
