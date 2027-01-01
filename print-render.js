/* One A4 landscape sheet, six slots, any combination of original studio models. */
(function(){
'use strict';
const dpi=300,scale=dpi/25.4,ratio=626/358;
const layouts={large:{cols:2,rows:3},compact:{cols:3,rows:2}};
function geometry(layout='large'){
 const spec=layouts[layout]||layouts.large,margin=5,gap=2;
 const cw=(297-2*margin-(spec.cols-1)*gap)/spec.cols,ch=(210-2*margin-(spec.rows-1)*gap)/spec.rows;
 const width=Math.min(cw,ch*ratio),height=width/ratio;
 const slots=Array.from({length:6},(_,i)=>({x:margin+(i%spec.cols)*(cw+gap)+(cw-width)/2,y:margin+Math.floor(i/spec.cols)*(ch+gap)+(ch-height)/2,w:width,h:height}));
 return {width:297,height:210,cols:spec.cols,rows:spec.rows,labelWidth:width,labelHeight:height,slots};
}
function fitRect(x,y,w,h,aspect){const dw=Math.min(w,h*aspect),dh=dw/aspect;return {x:x+(w-dw)/2,y:y+(h-dh)/2,w:dw,h:dh};}
async function renderTile(canvas,creation,{yellowImage,imageFor,format}){
 const ctx=canvas.getContext('2d',{alpha:false});
 if(creation.kind==='yellow'){
  ctx.fillStyle='#FFFFFF';ctx.fillRect(0,0,canvas.width,canvas.height);
  const pos=fitRect(0,0,canvas.width,canvas.height,ratio);
  const photo=creation.label.type==='price'&&creation.label.mediaId?await imageFor(creation.label.mediaId):null;
  globalThis.sableNoirDrawTicket(ctx,await yellowImage(),creation.label,pos.x,pos.y,pos.w,pos.h,format,photo);
 }else{
  const image=creation.ad.mediaId?await imageFor(creation.ad.mediaId):null;
  const productLayers=creation.ad.visualLayers?.length?await Promise.all(creation.ad.visualLayers.map(async l=>({...l,image:await imageFor(l.mediaId)}))):null;
  globalThis.SableAd.render(ctx,creation.ad,image,{productLayers});
 }
}
async function renderPage(plan,creations,options){
 const spec=geometry(plan.layout),create=options.createCanvas;
 const page=create(Math.round(spec.width*scale),Math.round(spec.height*scale)),ctx=page.getContext('2d',{alpha:false});
 ctx.fillStyle='#FFFFFF';ctx.fillRect(0,0,page.width,page.height);ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
 const indexed=new Map(creations.map(c=>[c.id,c]));
 for(let i=0;i<plan.slots.length;i++){
  const creation=indexed.get(plan.slots[i]);if(!creation)throw Error('Une des créations de la planche est introuvable.');
  const pos=spec.slots[i],x=pos.x*scale,y=pos.y*scale,w=pos.w*scale,h=pos.h*scale;
  if(creation.kind==='yellow'){
   const photo=creation.label.type==='price'&&creation.label.mediaId?await options.imageFor(creation.label.mediaId):null;
   globalThis.sableNoirDrawTicket(ctx,await options.yellowImage(),creation.label,x,y,w,h,options.format,photo);
  }else if(creation.kind==='ad'){
   const tile=create(1920,1080);await renderTile(tile,creation,options);
   const fit=fitRect(x,y,w,h,16/9);ctx.drawImage(tile,fit.x,fit.y,fit.w,fit.h);tile.width=1;tile.height=1;
  }else throw Error('Modèle de création inconnu.');
 }
 return page;
}
globalThis.SablePrint={geometry,renderTile,renderPage};
})();

