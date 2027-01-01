/* Independent product images in a slide. Coordinates are relative to the product area. */
(function(root){
'use strict';
const A=root.SableAd,S=A.imageStage,clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const point=(x,y)=>({x,y});
async function decode(blob){
 const url=URL.createObjectURL(blob);
 try{const img=new Image();img.src=url;await img.decode();return img;}finally{URL.revokeObjectURL(url);}
}
function arrange(images){
 if(!images.length)return [];
 const count=images.length,cols=count<=3?count:count<=6?3:4,rows=Math.ceil(count/cols),gap=16;
 const cw=(S.w*.92-gap*(cols-1))/cols,ch=(S.h*.86-gap*(rows-1))/rows;
 return images.map((img,i)=>{
  const row=Math.floor(i/cols),col=i%cols,n=Math.min(cols,count-row*cols);
  const iw=img.naturalWidth||img.width,ih=img.naturalHeight||img.height,k=Math.min(cw/iw,ch/ih);
  const w=iw*k,h=ih*k,cx=(S.w-(n*cw+(n-1)*gap))/2+col*(cw+gap)+cw/2,cy=(S.h-(rows*ch+(rows-1)*gap))/2+row*(ch+gap)+ch/2;
  return {x:cx/S.w,y:cy/S.h,w:w/S.w,h:h/S.h,rotation:0,shadow:false};
 });
}
function legacy(ad,img,ctx){
 const g=A.imageGeometry(ctx,ad,img);if(!g)return null;
 return {x:(g.cx-S.x)/S.w,y:(g.cy-S.y)/S.h,w:g.w/S.w,h:g.h/S.h,rotation:ad.imageTransform?.rotation||0,shadow:false};
}
async function load(ad,loader){
 if(!ad.visualLayers?.length)return null;
 return Promise.all(ad.visualLayers.map(async l=>({mediaId:l.mediaId,frame:l.frame,image:await loader(l.mediaId)})));
}
async function fromBlobs(blobs,names=[]){
 const cache=new Map(),images=await Promise.all(blobs.map(b=>{if(!cache.has(b))cache.set(b,decode(b));return cache.get(b);})),frames=arrange(images);
 return images.map((image,i)=>({image,blob:blobs[i],name:names[i]||'Produit '+(i+1),frame:frames[i]}));
}
async function fromComposition(items,shadow=false){
 if(!items?.length)return [];
 const images=await Promise.all(items.map(l=>decode(l.blob)));
 // Convert the composer’s 1600 × 1200 canvas to the slide’s product area.
 const scale=Math.min(S.w/1600,S.h/1200)*.94,ox=(S.w-1600*scale)/2,oy=(S.h-1200*scale)/2;
 return items.map((l,i)=>{const p=l.pose,k=clamp(Number(l.scale)||1,.25,Math.min(2,.98/p.w,.98/p.h)),w=p.w*k,h=p.h*k;
  const x=clamp(p.x,w/2,1-w/2),y=clamp(p.y,h/2,1-h/2);
  return {image:images[i],blob:l.blob,name:l.name,frame:{x:(ox+x*1600*scale)/S.w,y:(oy+y*1200*scale)/S.h,w:w*1600*scale/S.w,h:h*1200*scale/S.h,rotation:0,shadow:shadow&&l.shadow!==false}};
 });
}
async function retry(task){
 try{return await task();}catch(first){await new Promise(r=>setTimeout(r,350));return await task();}
}
function cachedLoader(loader){
 const cache=new Map();
 function peek(ad){if(!ad.visualLayers?.length)return null;
  const entries=ad.visualLayers.map(l=>({mediaId:l.mediaId,frame:l.frame,image:cache.get(l.mediaId)?.image}));
  return entries.every(l=>l.image)?entries:null;
 }
 async function ready(ad){if(!ad.visualLayers?.length)return null;
  await Promise.all(ad.visualLayers.map(l=>{if(!cache.has(l.mediaId)){
   const record={};record.promise=retry(()=>loader(l.mediaId)).then(image=>{if(!image)throw Error('Visuel produit indisponible.');record.image=image;return image;}).catch(e=>{cache.delete(l.mediaId);throw e;});cache.set(l.mediaId,record);
  }return cache.get(l.mediaId).promise;}));return peek(ad);
 }
 return {peek,ready};
}
async function initial(ad,image,loader){
 if(ad.visualLayers?.length)return await load(ad,loader);
 const c=document.createElement('canvas'),frame=legacy(ad,image,c.getContext('2d'));
 return frame?[{image,frame,mediaId:ad.mediaId,name:'Visuel actuel'}]:[];
}
async function materialize(list,upload){
 const result=[],uploaded=new Map();
 for(const l of list){if(l.blob&&!uploaded.has(l.blob))uploaded.set(l.blob,await upload(l.blob,l.name));const id=l.blob?uploaded.get(l.blob):l.mediaId;
  if(!id)throw Error('Le produit doit être enregistré dans la médiathèque.');
  result.push({mediaId:id,frame:{...l.frame}});
 }return A.normalizeVisualLayers(result);
}
function corners(g){
 const c=Math.cos(g.angle),s=Math.sin(g.angle);
 return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,y])=>point(g.cx+x*g.w/2*c-y*g.h/2*s,g.cy+x*g.w/2*s+y*g.h/2*c));
}
function single(ad,image,ctx){
 const frame=legacy(ad,image,ctx);return frame?[{image,frame,baseWidth:frame.w/(ad.imageTransform?.scale||1),name:'Visuel actuel'}]:[];
}
function applySingle(ad,image,frame,ctx){
 const base=A.imageGeometry(ctx,{...ad,imageTransform:A.normalizeImageTransform()},image);
 if(!base)return;
 ad.imageTransform=A.normalizeImageTransform({scale:frame.w*S.w/base.w,x:(frame.x-.5)*100,y:(frame.y-.5)*100,rotation:frame.rotation});
}
function cornerTransform(frame,g,start,end){
 const ax=start.x-g.cx,ay=start.y-g.cy,bx=end.x-g.cx,by=end.y-g.cy;
 const before=Math.hypot(ax,ay),after=Math.hypot(bx,by);
 if(before<1)return {...frame};
 const k=clamp(after/before,Math.max(.025/frame.w,.025/frame.h),Math.min(1.5/frame.w,1.5/frame.h));
 const delta=(Math.atan2(by,bx)-Math.atan2(ay,ax))*180/Math.PI;
 const rotation=((frame.rotation+delta+180)%360+360)%360-180;
 return {...frame,w:frame.w*k,h:frame.h*k,rotation};
}
function attach(canvas,{entries,redraw,select=()=>{},change=()=>{},commit=()=>{},active=()=>true}){
 let selected=0,drag=null,skipClick=false;
 const ctx=()=>canvas.getContext('2d');
 function geometry(l){return l?.image&&l.frame?A.productLayerGeometry(ctx(),l.image,l.frame):null;}
 function pos(e){const r=canvas.getBoundingClientRect();return point((e.clientX-r.left)*1920/r.width,(e.clientY-r.top)*1080/r.height);}
 function radius(){return 9*1920/Math.max(1,canvas.getBoundingClientRect().width);}
 function handles(){
  const list=entries();if(selected>=list.length)selected=0;const g=geometry(list[selected]);if(!g||!active())return;
  const c=ctx(),r=radius();c.save();c.scale(canvas.width/1920,canvas.height/1080);
  const pts=corners(g);c.strokeStyle='#176849';c.lineWidth=r*.32;c.beginPath();pts.forEach((p,i)=>i?c.lineTo(p.x,p.y):c.moveTo(p.x,p.y));c.closePath();c.stroke();
  for(const p of pts){c.fillStyle='#fff';c.fillRect(p.x-r/2,p.y-r/2,r,r);c.strokeRect(p.x-r/2,p.y-r/2,r,r);}c.restore();
 }
 function hit(p){
  const list=entries(),r=radius()*1.25,g=geometry(list[selected]);
  const corner=g?corners(g).findIndex(q=>Math.hypot(q.x-p.x,q.y-p.y)<r):-1;
  if(corner>=0)return {index:selected,corner,g};
  for(let i=list.length-1;i>=0;i--){const a=geometry(list[i]);if(!a)continue;
   const dx=p.x-a.cx,dy=p.y-a.cy,c=Math.cos(a.angle),s=Math.sin(a.angle);
   if(Math.abs(dx*c+dy*s)<=a.w/2&&Math.abs(-dx*s+dy*c)<=a.h/2)return {index:i,corner:-1,g:a};
  }return null;
 }
 function down(e){
  if(!active()||e.button!==0||drag)return;
  const p=pos(e),h=hit(p);if(!h)return;
  selected=h.index;select(selected);const l=entries()[selected];
  drag={id:e.pointerId,l,start:p,frame:{...l.frame},g:h.g,corner:h.corner};
  canvas.setPointerCapture?.(e.pointerId);e.preventDefault();e.stopImmediatePropagation();redraw();
 }
 function move(e){
  if(!drag){const h=active()?hit(pos(e)):null;canvas.style.cursor=h?(h.corner>=0?'crosshair':'grab'):'';return;}
  if(drag.id!==e.pointerId)return;
  const p=pos(e),{l,frame:f,g}=drag;
  const next=drag.corner<0?{...f,x:clamp(f.x+(p.x-drag.start.x)/S.w,-.5,1.5),y:clamp(f.y+(p.y-drag.start.y)/S.h,-.5,1.5)}:cornerTransform(f,g,drag.start,p);
  Object.assign(l.frame,next);change(l);e.preventDefault();e.stopImmediatePropagation();redraw();
 }
 function up(e){
  if(!drag||drag.id!==e.pointerId)return;
  if(e.type==='pointercancel'||e.type==='lostpointercapture'){Object.assign(drag.l.frame,drag.frame);change(drag.l);}
  else commit();
  drag=null;skipClick=true;setTimeout(()=>{skipClick=false;},0);redraw();e.preventDefault();e.stopImmediatePropagation();
 }
 function click(e){if(skipClick){skipClick=false;e.preventDefault();e.stopImmediatePropagation();}}
 for(const [type,fn] of [['pointerdown',down],['pointermove',move],['pointerup',up],['pointercancel',up],['lostpointercapture',up],['click',click]])canvas.addEventListener(type,fn,true);
 return {handles,select:i=>{selected=i;select(i);redraw();},selected:()=>selected,ownsClick:()=>skipClick,
  destroy(){for(const [type,fn] of [['pointerdown',down],['pointermove',move],['pointerup',up],['pointercancel',up],['lostpointercapture',up],['click',click]])canvas.removeEventListener(type,fn,true);}};
}
function tuning(host,{entries,selected,change,commit,redraw}){
 if(!host)return {sync(){}};
 const widths=new WeakMap();
 function base(l){if(l.baseWidth)return l.baseWidth;if(!widths.has(l.frame))widths.set(l.frame,l.frame.w);return widths.get(l.frame);}
 const box=document.createElement('fieldset'),legend=document.createElement('legend'),hint=document.createElement('p'),controls={};
 box.className='product-inline-tuning';legend.textContent='Réglages du produit sélectionné';
 hint.textContent='Glissez le produit sur la diapositive. Tirez un coin pour agrandir, réduire ou tourner.';
 box.append(legend,hint);
 for(const [key,label,min,max] of [['size','Taille',10,250],['rotation','Orientation',-180,180],['x','Position horizontale',-50,150],['y','Position verticale',-50,150]]){
  const row=document.createElement('label'),input=document.createElement('input'),out=document.createElement('output');
  row.append(label+' ',out,input);input.type='range';input.min=min;input.max=max;input.step=1;box.append(row);controls[key]={input,out};
  input.oninput=()=>{const l=entries()[selected()];if(!l)return;const f=l.frame,v=Number(input.value);
   if(key==='size'){const k=clamp(base(l)*v/100/f.w,Math.max(.025/f.w,.025/f.h),Math.min(1.5/f.w,1.5/f.h));f.w*=k;f.h*=k;}
   else if(key==='rotation')f.rotation=v;else f[key]=v/100;
   change(l);commit();redraw();sync();
  };
 }
 host.replaceChildren(box);
 function sync(){const l=entries()[selected()]||entries()[0];host.hidden=!l;if(!l)return;
  for(const [k,{input,out}] of Object.entries(controls)){
   const v=k==='size'?Math.round(l.frame.w/base(l)*100):k==='rotation'?Math.round(l.frame.rotation):Math.round(l.frame[k]*100);
   input.value=v;out.textContent=v+(k==='rotation'?'°':'%');
  }
 }
 return {sync};
}
function element(tag,text,cls){const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e;}
function button(text){const b=element('button',text,'btn secondary');b.type='button';return b;}
function open({ad,initial=[],reference=null,replaceReference=false,onApply,title='Ajuster les produits'}){
 return new Promise(resolve=>{
  let list=initial.map(l=>({...l,frame:{...l.frame}})),index=0,alive=true,busy=false;
  const dialog=element('dialog',null,'product-layer-dialog'),heading=element('h2',title),help=element('p','Sélectionnez un produit sur la diapositive. Faites-le glisser ou tirez un coin pour le redimensionner. Les réglages permettent un ajustement précis.','helper');
  const body=element('div',null,'product-layer-body'),view=element('div'),canvas=element('canvas');canvas.width=960;canvas.height=540;canvas.className='product-layer-canvas';canvas.setAttribute('aria-label','Aperçu de la diapositive, produits déplaçables');
  const panel=element('section'),select=element('select'),status=element('p','','helper'),actions=element('div',null,'product-layer-actions');
  select.setAttribute('aria-label','Produit sélectionné');status.setAttribute('role','status');
  const add=element('label','Ajouter des images','btn secondary'),file=element('input');file.type='file';file.accept='image/png,image/jpeg,image/webp,image/avif,image/gif';file.multiple=true;file.hidden=true;add.append(file);
  const crop=button('Extraire un produit du visuel'),cut=button('Détourer le produit'),remove=button('Supprimer ce produit'),front=button('Mettre au premier plan'),reset=button('Répartir automatiquement'),cancel=button('Annuler'),apply=button('Appliquer les positions');apply.className='btn primary';
  crop.hidden=!reference||!root.SableGroupComposer?.cropReference;cut.hidden=!root.SableCutoutPreview;
  const ranges=element('div',null,'product-layer-ranges'),controls={};
  for(const [key,label,min,max,step] of [['size','Taille',10,250,1],['rotation','Orientation',-180,180,1],['x','Position horizontale',-50,150,1],['y','Position verticale',-50,150,1]]){
   const row=element('div'),caption=element('label',label),out=element('output'),input=element('input');input.type='range';input.min=min;input.max=max;input.step=step;input.id='product-layer-range-'+key;caption.htmlFor=input.id;out.setAttribute('for',input.id);row.append(caption,out,input);ranges.append(row);controls[key]={input,out};
   input.oninput=()=>{const l=list[index];if(!l)return;const v=Number(input.value);
    if(key==='size'){const factor=v/(l.baseSize||100);const k=clamp(factor,Math.max(.025/l.frame.w,.025/l.frame.h),Math.min(1.5/l.frame.w,1.5/l.frame.h));l.frame.w*=k;l.frame.h*=k;l.baseSize=(l.baseSize||100)*k;}
    else if(key==='rotation')l.frame.rotation=v;else l.frame[key]=v/100;
    paint();syncRanges();};
  }
  function syncRanges(){const l=list[index];for(const [k,{input,out}] of Object.entries(controls)){
   input.disabled=!l;if(!l){out.textContent='';continue;}
   const v=k==='size'?(l.baseSize||100):k==='rotation'?l.frame.rotation:Math.round(l.frame[k]*100);
   input.value=v;out.textContent=v+(k==='rotation'?'°':'%');
  }}
  function sync(){select.replaceChildren(...list.map((l,i)=>new Option(l.name||'Produit '+(i+1),String(i))));select.value=String(index);select.disabled=!list.length;remove.disabled=!list.length;front.disabled=list.length<2;reset.disabled=!list.length;cut.disabled=!list.length;apply.disabled=busy||!list.length;syncRanges();}
  function paint(){if(!alive)return;A.render(canvas.getContext('2d'),ad,list[0]?.image||null,{placeholders:true,productLayers:list.length?list:null});controller.handles();}
  const controller=attach(canvas,{entries:()=>list,redraw:()=>{syncRanges();paint();},select:i=>{index=i;sync();},commit:()=>{if(list[index])list[index].baseSize=100;syncRanges();},active:()=>!busy});
  function layout(){const frames=arrange(list.map(l=>l.image));list.forEach((l,i)=>{l.frame=frames[i];l.baseSize=100;});}
  async function addBlob(blob,name,replace=false,frame=null){
   const image=await decode(blob);if(!alive)return;
   if(replace&&list[index]){list[index]={...list[index],blob,mediaId:null,image,name:name||list[index].name};}
   else{if(list.length>=12)throw Error('Vous pouvez ajouter jusqu’à 12 produits.');
    list.push({blob,image,name:name||'Produit '+(list.length+1),frame:{x:.5,y:.5,w:.5,h:.7,rotation:0,shadow:false}});index=list.length-1;if(frame){list[index].frame=frame;list[index].baseSize=100;}else layout();}
   controller.select(index);sync();paint();
  }
  async function run(fn){if(busy)return;busy=true;sync();status.textContent='Préparation du visuel…';try{await fn();status.textContent='';}catch(e){status.textContent=e.message||'Impossible de préparer le visuel.';}finally{busy=false;sync();paint();}}
  file.onchange=()=>{const files=[...file.files];file.value='';run(async()=>{for(const f of files){if(list.length>=12)throw Error('Vous pouvez ajouter jusqu’à 12 produits.');await addBlob(f,f.name);}});};
  let referenceGeometry=null;
  crop.onclick=()=>run(async()=>{const blob=typeof reference==='function'?await reference():reference;
   if(!referenceGeometry){const image=await decode(blob);referenceGeometry=A.imageGeometry(canvas.getContext('2d'),ad,image);}
   const part=await root.SableGroupComposer.cropReference(blob);if(!part)return;
   const q=part.sableCrop,g=referenceGeometry;let frame=null;
   if(q&&g){const k=g.w/g.crop[2],dx=(q.x+q.w/2-g.crop[0])*k-g.w/2,dy=(q.y+q.h/2-g.crop[1])*k-g.h/2,c=Math.cos(g.angle),s=Math.sin(g.angle);
    frame={x:(g.cx+dx*c-dy*s-S.x)/S.w,y:(g.cy+dx*s+dy*c-S.y)/S.h,w:q.w*k/S.w,h:q.h*k/S.h,rotation:ad.imageTransform?.rotation||0,shadow:false};}
   if(replaceReference&&list.length===1&&list[0].name==='Visuel actuel'){list=[];index=0;}
   await addBlob(part,'Produit '+(list.length+1),false,frame);
  });
  cut.onclick=()=>run(async()=>{const l=list[index];let blob=l.blob;if(!blob&&l.image){const c=document.createElement('canvas');c.width=l.image.naturalWidth||l.image.width;c.height=l.image.naturalHeight||l.image.height;c.getContext('2d').drawImage(l.image,0,0);blob=await new Promise(r=>c.toBlob(r,'image/png'));}
   const result=await root.SableCutoutPreview.open(blob,{title:l.name||'Produit',shadow:false});if(result?.result?.blob)await addBlob(result.result.blob,l.name,true);});
  select.onchange=()=>controller.select(Number(select.value));
  remove.onclick=()=>{list.splice(index,1);index=Math.max(0,Math.min(index,list.length-1));controller.select(index);sync();paint();};
  front.onclick=()=>{const l=list.splice(index,1)[0];list.push(l);index=list.length-1;controller.select(index);sync();paint();};
  reset.onclick=()=>{layout();controller.select(index);sync();paint();};
  function finish(ok){if(!alive)return;alive=false;controller.destroy();if(dialog.open)dialog.close();dialog.remove();resolve(ok);}
  cancel.onclick=()=>finish(null);dialog.addEventListener('cancel',e=>{e.preventDefault();if(!busy)finish(null);});
  apply.onclick=()=>run(async()=>{await onApply(list.map(({image,baseSize,...l})=>l));finish(true);});
  view.append(canvas);panel.append(select,ranges,add,crop,cut,remove,front,reset,status);body.append(view,panel);actions.append(cancel,apply);dialog.append(heading,help,body,actions);document.body.append(dialog);dialog.showModal();sync();paint();
 });
}
root.SableProductLayers={decode,arrange,legacy,load,attach,open,fromBlobs,fromComposition,cachedLoader,initial,materialize,single,applySingle,cornerTransform,tuning,retry};
})(globalThis);
