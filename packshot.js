/* Edge-connected background removal and a user-selected background fallback. */
(function(){
'use strict';
// Close small gaps in the foreground boundary before flooding the background.
function closeBoundary(mask,w,h,r){
 function pass(src,horizontal,maximum){
  const dst=new Uint8Array(src.length),span=horizontal?w:h,lines=horizontal?h:w;
  for(let line=0;line<lines;line++){
   const at=k=>horizontal?line*w+k:k*w+line;
   let count=0;for(let k=0;k<=r&&k<span;k++)count+=src[at(k)];
   for(let k=0;k<span;k++){
    const length=Math.min(span-1,k+r)-Math.max(0,k-r)+1;
    dst[at(k)]=maximum?Number(count>0):Number(count===length);
    if(k-r>=0)count-=src[at(k-r)];
    if(k+r+1<span)count+=src[at(k+r+1)];
   }
  }
  return dst;
 }
 return pass(pass(pass(pass(mask,true,true),false,true),true,false),false,false);
}
function cutoutPixels(data,w,h,options={}){
 const n=w*h;if(!n||data.length!==n*4)return {kind:'original',reason:'Image invalide.'};
 const requested=options.tolerance==null?36:Number(options.tolerance),tolerance=Math.max(0,Math.min(95,Number.isFinite(requested)?requested:36)),sample=options.sample;
 let translucent=0;for(let i=3;i<data.length;i+=4)if(data[i]<20)translucent++;

 const samples=[];for(let x=0;x<w;x+=Math.max(1,Math.floor(w/80))){samples.push(x,(h-1)*w+x);}for(let y=0;y<h;y+=Math.max(1,Math.floor(h/80))){samples.push(y*w,y*w+w-1);}
 if(translucent>n*.015&&!sample&&samples.filter(i=>data[i*4+3]<20).length>=samples.length*.5)return {kind:'transparent',data:new Uint8ClampedArray(data),removed:0};
 const delta=(i,bg)=>{const j=i*4;return Math.max(Math.abs(data[j]-bg[0]),Math.abs(data[j+1]-bg[1]),Math.abs(data[j+2]-bg[2]));};
 const median=(ss,k)=>{const a=ss.map(i=>data[i*4+k]).sort((a,b)=>a-b);return a[Math.floor(a.length/2)];};
 let bg,seed=-1;
 if(sample&&Number.isFinite(sample.x)&&Number.isFinite(sample.y)){
  const x=Math.max(0,Math.min(w-1,Math.round(sample.x*(w-1)))),y=Math.max(0,Math.min(h-1,Math.round(sample.y*(h-1))));seed=y*w+x;bg=[...data.slice(seed*4,seed*4+3)];
 }else{
  const light=samples.filter(i=>{const j=i*4,a=data[j],b=data[j+1],c=data[j+2];return Math.min(a,b,c)>165&&Math.max(a,b,c)-Math.min(a,b,c)<48;});
  if(light.length>=samples.length*.58){
   bg=[median(light,0),median(light,1),median(light,2)];
   if(light.filter(i=>delta(i,bg)<=Math.max(tolerance,45)).length<samples.length*.50)bg=null;
  }
  if(!bg){
   // Find a dominant, fairly uniform border colour, including coloured backgrounds.
   let best=[],distance=Math.max(8,Math.min(30,tolerance));
   for(const i of samples){
    const j=i*4,colour=[data[j],data[j+1],data[j+2]];
    const nearby=samples.filter(k=>data[k*4+3]>=20&&delta(k,colour)<=distance);
    if(nearby.length>best.length)best=nearby;
   }
   if(best.length<samples.length*.68)return {kind:'original',reason:'Fond complexe. Choisissez un point du fond ou tracez le contour du produit.'};
   bg=[median(best,0),median(best,1),median(best,2)];
  }
 }
 // Preserve pale labels and small gaps in the product outline. Only the
 // background connected to the outside of the closed silhouette is removed.
 if(!sample&&options.preserveDetails!==false&&w>=12&&h>=12){
  const threshold=tolerance===0?0:Math.max(2,Math.min(tolerance,Math.round(tolerance*.45)));
  const barrier=new Uint8Array(n);
  for(let i=0;i<n;i++)barrier[i]=Number(data[i*4+3]>=20&&delta(i,bg)>threshold);
  const closed=closeBoundary(barrier,w,h,Math.max(1,Math.min(5,Math.round(Math.min(w,h)/400))));
  const outside=new Uint8Array(n),q=new Int32Array(n);let start=0,end=0;
  function enter(i){if(i>=0&&i<n&&!closed[i]&&!outside[i]){outside[i]=1;q[end++]=i;}}
  for(let x=0;x<w;x++){enter(x);enter((h-1)*w+x);}
  for(let y=0;y<h;y++){enter(y*w);enter(y*w+w-1);}
  while(start<end){const i=q[start++],x=i%w,y=Math.floor(i/w);if(x)enter(i-1);if(x<w-1)enter(i+1);if(y)enter(i-w);if(y<h-1)enter(i+w);}
  const out=new Uint8ClampedArray(data);let removed=0,solid=0;
  const feather=Math.max(1,Math.min(15,Math.round(tolerance*.4))),inner=Math.max(0,tolerance-feather);
  for(let i=0;i<n;i++){
   const a=i*4+3;
   if(outside[i]){
    const d=delta(i,bg),alpha=tolerance===0?0:Math.min(255,Math.round(255*Math.max(0,d-inner)/Math.max(1,tolerance-inner)));
    out[a]=Math.min(out[a],alpha);if(out[a]<40)removed++;
   }
   if(out[a]>190)solid++;
  }
  if(removed>=Math.max(5,n*.005)&&solid>=Math.max(12,n*.002))return {kind:'cutout',data:out,removed:removed/n};
  return {kind:'original',reason:'Contour automatique insuffisamment distinct du fond. Essayez une autre tolérance ou choisissez le fond.'};
 }
 const visited=new Uint8Array(n),queue=new Int32Array(n);let head=0,tail=0,removed=0;
 function add(i){if(i<0||i>=n||visited[i])return;visited[i]=1;if(delta(i,bg)<=tolerance||data[i*4+3]<20)queue[tail++]=i;}
 for(let x=0;x<w;x++){add(x);add((h-1)*w+x);}for(let y=0;y<h;y++){add(y*w);add(y*w+w-1);}if(seed>=0)add(seed);
 const out=new Uint8ClampedArray(data),feather=Math.max(1,Math.min(15,Math.round(tolerance*.4))),inner=Math.max(0,tolerance-feather);
 while(head<tail){const i=queue[head++],x=i%w,y=Math.floor(i/w),d=delta(i,bg),a=i*4+3;out[a]=Math.min(out[a],(tolerance===0?0:Math.min(255,Math.round(255*Math.max(0,d-inner)/Math.max(1,tolerance-inner)))));if(out[a]<40)removed++;if(x>0)add(i-1);if(x<w-1)add(i+1);if(y>0)add(i-w);if(y<h-1)add(i+w);}
 // Permit small products on large backgrounds but never return an empty image.
 let solid=0;for(let i=3;i<out.length;i+=4)if(out[i]>190)solid++;
 if(removed<Math.max(5,n*.005)||solid<Math.max(12,n*.002))return {kind:'original',reason:'Produit non détecté avec ce réglage. Réduisez la tolérance ou choisissez un autre point du fond.'};
 return {kind:'cutout',data:out,removed:removed/n};
}
// Keep every original pixel inside the user-drawn outline, including white lettering.
function aiMaskPixels(data,w,h,mask,tolerance=36){
 const mw=mask?.width,mh=mask?.height,m=mask?.data,n=w*h;
 if(!Number.isInteger(mw)||!Number.isInteger(mh)||mw<2||mh<2||m?.length!==mw*mh||data.length!==n*4)return {kind:'original',reason:'Masque IA invalide.'};
 const t=Math.max(0,Math.min(95,Number.isFinite(Number(tolerance))?Number(tolerance):36)),threshold=.5+(t-36)*.003,soft=.11;
 const probs=new Float32Array(n),out=new Uint8ClampedArray(data);
 for(let y=0;y<h;y++){
  const fy=Math.max(0,Math.min(mh-1,(y+.5)*mh/h-.5)),y0=Math.floor(fy),y1=Math.min(mh-1,y0+1),dy=fy-y0;
  for(let x=0;x<w;x++){
   const fx=Math.max(0,Math.min(mw-1,(x+.5)*mw/w-.5)),x0=Math.floor(fx),x1=Math.min(mw-1,x0+1),dx=fx-x0;
   probs[y*w+x]=((m[y0*mw+x0]*(1-dx)+m[y0*mw+x1]*dx)*(1-dy)+(m[y1*mw+x0]*(1-dx)+m[y1*mw+x1]*dx)*dy)/255;
  }
 }
 const lut=Float32Array.from({length:256},(_,i)=>Math.exp(-i*i/(2*24*24)));
 let removed=0,solid=0;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=y*w+x,j=i*4;let p=probs[i];
  // Refine only uncertain edges using nearby pixels of a similar colour.
  if(p>.02&&p<.98&&x>0&&x<w-1&&y>0&&y<h-1){
   let sum=p*4,weight=4;
   for(const k of [i-1,i+1,i-w,i+w]){
    const a=k*4,d=Math.max(Math.abs(data[j]-data[a]),Math.abs(data[j+1]-data[a+1]),Math.abs(data[j+2]-data[a+2])),v=lut[d];
    sum+=probs[k]*v;weight+=v;
   }
   p=sum/weight;
  }
  let a=Math.max(0,Math.min(1,(p-threshold+soft)/(2*soft)));a=a*a*(3-2*a);
  out[j+3]=Math.round(data[j+3]*a);
  if(out[j+3]<40)removed++;if(out[j+3]>190)solid++;
 }
 if(removed<Math.max(5,n*.001)||solid<Math.max(12,n*.001))return {kind:'original',reason:'Le modèle IA ne distingue pas suffisamment le produit du fond.'};
 return {kind:'cutout',data:out,removed:removed/n};
}
// Keep the connected foreground selected by a tap on the original image.
// Products that touch cannot be separated by connectivity alone.
function isolateComponent(data,w,h,point){
 const n=w*h;
 if(!point||!Number.isFinite(point.x)||!Number.isFinite(point.y)||data.length!==n*4)return {kind:'original',reason:'Sélection invalide.'};
 const px=Math.round(Math.max(0,Math.min(1,point.x))*(w-1)),py=Math.round(Math.max(0,Math.min(1,point.y))*(h-1));
 const threshold=32,radius=Math.max(4,Math.min(24,Math.round(Math.min(w,h)*.012)));
 let seed=-1,best=Infinity;
 for(let y=Math.max(0,py-radius);y<=Math.min(h-1,py+radius);y++)
  for(let x=Math.max(0,px-radius);x<=Math.min(w-1,px+radius);x++){
   const i=y*w+x,d=(x-px)**2+(y-py)**2;
   if(d<=radius*radius&&d<best&&data[i*4+3]>=threshold){seed=i;best=d;}
  }
 if(seed<0)return {kind:'original',reason:'Aucun produit détecté à cet endroit. Touchez le produit sur l’original.'};
 const seen=new Uint8Array(n),queue=new Int32Array(n);let head=0,tail=0;
 function add(i){if(!seen[i]&&data[i*4+3]>=threshold){seen[i]=1;queue[tail++]=i;}}
 add(seed);
 while(head<tail){
  const i=queue[head++],x=i%w,y=Math.floor(i/w);
  for(let yy=Math.max(0,y-1);yy<=Math.min(h-1,y+1);yy++)
   for(let xx=Math.max(0,x-1);xx<=Math.min(w-1,x+1);xx++)add(yy*w+xx);
 }
 const out=new Uint8ClampedArray(data);
 for(let k=0;k<tail;k++){
  const i=queue[k],x=i%w,y=Math.floor(i/w);
  for(let yy=Math.max(0,y-1);yy<=Math.min(h-1,y+1);yy++)
   for(let xx=Math.max(0,x-1);xx<=Math.min(w-1,x+1);xx++){
    const j=yy*w+xx;if(data[j*4+3]<threshold)seen[j]=1;
   }
 }
 let removed=0;
 for(let i=0;i<n;i++)if(!seen[i]){if(data[i*4+3]>=threshold)removed++;out[i*4+3]=0;}
 return {kind:'cutout',data:out,removed:removed/n,isolated:true,otherPixels:removed};
}
function polygonPixels(data,w,h,points){
 const valid=Array.isArray(points)?points.filter(p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1):[];
 if(w<1||h<1||data.length!==w*h*4||valid.length<3)return {kind:'original',reason:'Placez au moins trois points autour du produit.'};
 const out=new Uint8ClampedArray(data);
 for(let y=0;y<h;y++){
  const py=(y+.5)/h,cross=[];
  for(let i=0,j=valid.length-1;i<valid.length;j=i++){
   const a=valid[j],b=valid[i];
   if((a.y>py)!==(b.y>py))cross.push(a.x+(py-a.y)*(b.x-a.x)/(b.y-a.y));
  }
  cross.sort((a,b)=>a-b);
  for(let x=0,k=0;x<w;x++){
   const px=(x+.5)/w;while(k<cross.length&&px>=cross[k])k++;
   if(k%2===0)out[(y*w+x)*4+3]=0;
  }
 }
 if(!out.some((v,i)=>i%4===3&&v>35))return {kind:'original',reason:'Le contour ne contient aucun pixel visible.'};
 return {kind:'cutout',data:out};
}
// Build a true silhouette shadow in a padded alpha mask. Two separable box
// blurs produce a soft edge without relying on browser-specific canvas shadow clipping.
function projectedShadow(data,w,left,top,cw,ch,pad){
 const width=cw+2*pad,height=ch+2*pad,size=Math.max(cw,ch),dx=Math.max(1,Math.round(size*.014)),dy=Math.max(1,Math.round(size*.027)),radius=Math.max(1,Math.round(size*.019)),divisor=radius*2+1;
 let mask=new Uint8Array(width*height),temp=new Uint8Array(mask.length);
 for(let y=0;y<ch;y++)for(let x=0;x<cw;x++)mask[(y+pad+dy)*width+x+pad+dx]=data[((y+top)*w+x+left)*4+3];
 for(let pass=0;pass<2;pass++){
  for(let y=0;y<height;y++){
   const row=y*width;let sum=0;for(let x=0;x<=radius&&x<width;x++)sum+=mask[row+x];
   for(let x=0;x<width;x++){temp[row+x]=Math.round(sum/divisor);if(x-radius>=0)sum-=mask[row+x-radius];if(x+radius+1<width)sum+=mask[row+x+radius+1];}
  }
  for(let x=0;x<width;x++){
   let sum=0;for(let y=0;y<=radius&&y<height;y++)sum+=temp[y*width+x];
   for(let y=0;y<height;y++){mask[y*width+x]=Math.round(sum/divisor);if(y-radius>=0)sum-=temp[(y-radius)*width+x];if(y+radius+1<height)sum+=temp[(y+radius+1)*width+x];}
  }
 }
 for(let i=0;i<mask.length;i++)mask[i]=Math.round(mask[i]*.35);
 return {alpha:mask,width,height};
}
const canvasBlob=c=>new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(Error('Impossible de créer le PNG.')),'image/png'));
const nativeFormats=new Set(['image/png','image/jpeg','image/gif']);
const formatLabels={'image/png':'PNG','image/jpeg':'JPEG','image/webp':'WebP','image/gif':'GIF','image/avif':'AVIF','image/bmp':'BMP','image/x-icon':'ICO','image/tiff':'TIFF','image/heic':'HEIC','image/heif':'HEIF','image/svg+xml':'SVG'};
function detectImageType(bytes){
 const match=(offset,...values)=>values.every((v,i)=>bytes[offset+i]===v);
 const ascii=(offset,n)=>Array.from(bytes.subarray(offset,offset+n),v=>String.fromCharCode(v)).join('');
 if(match(0,137,80,78,71,13,10,26,10))return 'image/png';
 if(match(0,255,216,255))return 'image/jpeg';
 if(ascii(0,6)==='GIF87a'||ascii(0,6)==='GIF89a')return 'image/gif';
 if(ascii(0,4)==='RIFF'&&ascii(8,4)==='WEBP')return 'image/webp';
 if(ascii(0,2)==='BM')return 'image/bmp';
 if(match(0,0,0,1,0)||match(0,0,0,2,0))return 'image/x-icon';
 if(match(0,73,73,42,0)||match(0,77,77,0,42)||match(0,73,73,43,0)||match(0,77,77,0,43))return 'image/tiff';
 if(ascii(4,4)==='ftyp'){
  const brands=[];for(let i=8;i+4<=Math.min(bytes.length,64);i+=4)if(i!==12)brands.push(ascii(i,4));
  if(brands.some(b=>['avif','avis'].includes(b)))return 'image/avif';
  if(brands.some(b=>['heic','heix','hevc','hevx','heim','heis'].includes(b)))return 'image/heic';
  if(brands.some(b=>['mif1','msf1','heif'].includes(b)))return 'image/heif';
 }
 const text=new TextDecoder().decode(bytes).replace(/^\uFEFF/,'').trimStart();
 if(/^(?:<\?xml[\s\S]*?\?>\s*|<!--[\s\S]*?-->\s*)*<svg(?:\s|>)/i.test(text))return 'image/svg+xml';
 return '';
}
async function normalizeImage(input){
 if(!input||typeof input.arrayBuffer!=='function'||!input.size)throw Error('Choisissez un fichier image valide.');
 if(input.size>30*1024*1024)throw Error('L’image doit faire moins de 30 Mo.');
 const sniffed=detectImageType(new Uint8Array(await input.slice(0,4096).arrayBuffer()));
 const supplied=String(input.type||'').toLowerCase().split(';')[0];
 let type=sniffed||(/^image\/[a-z0-9.+-]+$/.test(supplied)?supplied:'');
 if(type==='image/jpg'||type==='image/pjpeg')type='image/jpeg';
 if(type==='image/x-ms-bmp')type='image/bmp';
 if(type==='image/vnd.microsoft.icon')type='image/x-icon';
 if(!type)throw Error('Ce fichier ne semble pas être une image. Copiez l’image elle-même, pas son adresse.');
 // SVG is parsed as inert XML and only its rasterised pixels may leave this browser.
 if(type==='image/svg+xml'){
  if(input.size>4*1024*1024)throw Error('Le fichier SVG est trop volumineux.');
  const raw=await input.text();
  if(/<!DOCTYPE|<!ENTITY/i.test(raw)||typeof DOMParser==='undefined')throw Error('Ce SVG ne peut pas être importé en toute sécurité.');
  const doc=new DOMParser().parseFromString(raw,'image/svg+xml');
  if(doc.documentElement?.localName!=='svg'||doc.documentElement?.namespaceURI!=='http://www.w3.org/2000/svg'||doc.getElementsByTagName('parsererror').length)throw Error('Le fichier SVG est invalide.');
 }
 const format=formatLabels[type]||type.replace('image/','').toUpperCase();
 const typed=input.type===type?input:new Blob([input],{type}),url=URL.createObjectURL(typed),im=new Image();im.src=url;
 try{
  try{await im.decode();}catch{throw Error('Le format '+format+' ne peut pas être lu par ce navigateur. Enregistrez-le en PNG ou JPEG puis réessayez.');}
  const iw=im.naturalWidth,ih=im.naturalHeight;if(!iw||!ih||iw>20000||ih>20000||iw*ih>50000000)throw Error('Dimensions de l’image invalides ou trop grandes. Réduisez-la puis réessayez.');
  if(nativeFormats.has(type)&&sniffed===type)return {blob:typed,format,converted:false};
  // Preserve native pixels for modern product formats whenever possible.
  const modern=type==='image/webp'||type==='image/avif';
  const ratio=modern?Math.min(1,4096/Math.max(iw,ih),Math.sqrt(16000000/(iw*ih))):Math.min(1,2000/Math.max(iw,ih));
  const c=document.createElement('canvas');c.width=Math.max(1,Math.round(iw*ratio));c.height=Math.max(1,Math.round(ih*ratio));const ctx=c.getContext('2d');ctx.drawImage(im,0,0,c.width,c.height);
  try{
   const blob=await canvasBlob(c);if(blob.size>30*1024*1024)throw Error('Le PNG converti dépasse 30 Mo.');
   return {blob,format,converted:true,fromWidth:iw,fromHeight:ih,width:c.width,height:c.height};
  }finally{c.width=c.height=1;}
 }finally{URL.revokeObjectURL(url);}
}
// The upload may outlive a preview when another consumer shares the request.
async function birefnetInput(blob){
 const url=URL.createObjectURL(blob),im=new Image();im.src=url;let c;
 try{
  await im.decode();const w=im.naturalWidth,h=im.naturalHeight,scale=Math.min(1,2400/Math.max(w,h),Math.sqrt(5760000/(w*h)));
  c=document.createElement('canvas');c.width=Math.max(1,Math.round(w*scale));c.height=Math.max(1,Math.round(h*scale));
  c.getContext('2d').drawImage(im,0,0,c.width,c.height);return await canvasBlob(c);
 }finally{URL.revokeObjectURL(url);if(c)c.width=c.height=1;}
}
async function processBlobInternal(blob,options={}){
 // Run explicit local inference before allocating the full-size preview buffers.
 let earlyMask=null;
 if(options.method==='local'&&!options.polygon&&!options.sample){
  if(options.signal?.aborted)throw Error('Détourage interrompu.');
  if(!globalThis.SableAiCutout)throw Error('IA locale indisponible.');
  globalThis.SableAiCutout.setEnabled(true);
  earlyMask=await globalThis.SableAiCutout.mask(blob,{signal:options.signal,onProgress:options.onProgress});
  if(options.signal?.aborted)throw Error('Détourage interrompu.');
 }
 const url=URL.createObjectURL(blob),im=new Image();im.src=url;let workCanvas,trimCanvas;
 try{await im.decode();if(options.signal?.aborted)throw Error('Détourage interrompu.');const limit=Math.max(1,Math.min(2400,Number(options.maxDimension)||2400)),scale=Math.min(1,limit/Math.max(im.naturalWidth,im.naturalHeight),Math.sqrt(5760000/(im.naturalWidth*im.naturalHeight))),w=Math.max(1,Math.round(im.naturalWidth*scale)),h=Math.max(1,Math.round(im.naturalHeight*scale)),c=document.createElement('canvas');c.width=w;c.height=h;workCanvas=c;const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(im,0,0,w,h);const id=ctx.getImageData(0,0,w,h);
 let aiMask=earlyMask,aiFailure='',hrResult=null;
 let existingTransparency=false;
 if(!options.preserveAlpha)for(let i=3;i<id.data.length;i+=4)if(id.data[i]<20){
  let clear=0;for(let j=3;j<id.data.length;j+=4)if(id.data[j]<20)clear++;
  existingTransparency=clear>w*h*.015&&cutoutPixels(id.data,w,h).kind==='transparent';break;
 }
 const engine=globalThis.SableBirefnet,method=options.method||'auto';
 const automatic=!options.polygon&&!options.sample&&method!=='classic';
 const useHR=automatic&&(method==='birefnet'||(method==='auto'&&engine?.enabled()&&!existingTransparency));
 const useLocal=automatic&&(method==='local'||(method==='auto'&&!useHR&&!existingTransparency&&globalThis.SableAiCutout?.enabled()));
 if(useHR&&(!existingTransparency||method==='birefnet')){
  if(!engine||!await engine.ensureEnabled())throw Error('BiRefNet_HR non activé. Choisissez un autre mode.');
  options.onProgress?.({stage:'analysis',label:'Traitement BiRefNet_HR'});
  const cut=await engine.cutout(blob,()=>birefnetInput(blob),options.signal);
  const objectURL=URL.createObjectURL(cut),processed=new Image();
  try{
   processed.src=objectURL;await processed.decode();
   ctx.clearRect(0,0,w,h);ctx.drawImage(processed,0,0,w,h);
   const pixels=ctx.getImageData(0,0,w,h).data;let transparent=0,solid=0;
   for(let i=3;i<pixels.length;i+=4){if(pixels[i]<40)transparent++;if(pixels[i]>190)solid++;}
   if(transparent<5||solid<12)throw Error('BiRefNet_HR n’a pas produit de détourage exploitable. L’original est conservé.');
   hrResult={kind:'cutout',data:pixels};
  }finally{URL.revokeObjectURL(objectURL);}
 }
 if(!hrResult&&useLocal){
  if(!globalThis.SableAiCutout)throw Error('IA locale indisponible.');
  if(method==='local')globalThis.SableAiCutout.setEnabled(true);
  let clear=0;for(let k=0;k<32;k++){
   const x=Math.round(k*(w-1)/31),y=Math.round(k*(h-1)/31);
   for(const i of [x,(h-1)*w+x,y*w,y*w+w-1])if(id.data[i*4+3]<20)clear++;
  }
  if(!aiMask&&(clear<64||options.forceAI||method==='local'))try{aiMask=await globalThis.SableAiCutout.mask(blob,{signal:options.signal,onProgress:options.onProgress});}catch(e){if(options.requireAI||method==='local')throw e;aiFailure=e.message||'IA indisponible.';}
 }
 if(options.signal?.aborted)throw Error('Détourage interrompu.');
 options.onProgress?.({stage:'finalize',label:'Création du PNG'});
 await new Promise(resolve=>setTimeout(resolve,0));
 if(options.signal?.aborted)throw Error('Détourage interrompu.');
 let result=options.preserveAlpha?{kind:'transparent',data:id.data}:hrResult||(options.polygon?polygonPixels(id.data,w,h,options.polygon):aiMask?aiMaskPixels(id.data,w,h,aiMask,options.tolerance):cutoutPixels(id.data,w,h,options));
 if(options.componentPoint&&result.kind!=='original')result=isolateComponent(result.data,w,h,options.componentPoint);
 if(result.kind==='original')return {blob,kind:result.kind,reason:result.reason};
 id.data.set(result.data);ctx.putImageData(id,0,0);
 let left=w,right=0,top=h,bottom=0;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(result.data[(y*w+x)*4+3]>35){left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);}
 if(left>right||top>bottom)return {blob,kind:'original',reason:'Produit non détecté. Original conservé.'};
 const cw=right-left+1,ch=bottom-top+1,size=Math.max(cw,ch),shadowAdded=options.shadow!==false;
 // Leave enough transparent room for a soft silhouette shadow, including at the edges.
 const pad=Math.max(5,Math.ceil(size*(shadowAdded ? .10 : .035))),trim=document.createElement('canvas');trim.width=cw+2*pad;trim.height=ch+2*pad;
 trimCanvas=trim;const t=trim.getContext('2d');
 if(shadowAdded){
  const mask=projectedShadow(result.data,w,left,top,cw,ch,pad),pixels=t.createImageData(mask.width,mask.height);
  for(let i=0;i<mask.alpha.length;i++){const j=i*4;pixels.data[j]=20;pixels.data[j+1]=25;pixels.data[j+2]=35;pixels.data[j+3]=mask.alpha[i];}
  t.putImageData(pixels,0,0);
 }
 t.drawImage(c,left,top,cw,ch,pad,pad,cw,ch);
 let previewBlob;
 if(options.preview){
  // Keep the original framing for an aligned before/after comparison.
  const preview=document.createElement('canvas');preview.width=w;preview.height=h;
  preview.getContext('2d').drawImage(trim,left-pad,top-pad);
  try{previewBlob=await canvasBlob(preview);}finally{preview.width=preview.height=1;}
 }
 return {blob:await canvasBlob(trim),width:trim.width,height:trim.height,previewBlob,bounds:{x:left/w,y:top/h,width:cw/w,height:ch/h},kind:result.kind,shadowAdded,reason:(result.isolated?(result.otherPixels>8?'Produit isolé':'Un seul ensemble détecté, vérifiez les contours'):hrResult?'Détourage BiRefNet_HR':aiMask?'Détourage IA':result.kind==='cutout'?'Fond détouré':'Photo transparente')+(aiFailure?' · IA indisponible, détourage classique utilisé':'')+' · PNG transparent'+(shadowAdded?' avec ombre portée':'')+'. Vérifiez le produit et ses contours.'};
 }finally{URL.revokeObjectURL(url);if(workCanvas)workCanvas.width=workCanvas.height=1;if(trimCanvas)trimCanvas.width=trimCanvas.height=1;}
}
async function processBlob(blob,options={}){
 const report=detail=>{try{options.onProgress?.(detail);}catch{}};
 report({stage:'prepare',label:'Préparation du détourage'});
 try{
  const result=await processBlobInternal(blob,{...options,onProgress:detail=>report(detail)});
  report(result.kind==='original'?{stage:'error',label:result.reason||'Détourage indisponible'}:{stage:'complete',label:'Détourage terminé'});
  return result;
 }catch(error){report({stage:'error',label:error.message||'Détourage interrompu'});throw error;}
}
// Apply the Studio shadow to a validated transparent PNG without re-cutting it.
async function addProjectedShadow(blob){
 const result=await processBlob(blob,{method:'classic',preserveAlpha:true,shadow:true});
 if(result.kind==='original'||!result.shadowAdded)throw Error('Impossible d’ajouter l’ombre au PNG.');
 return {...result,kind:'cutout'};
}
// Resolution enhancement is deliberately non-generative: interpolate and
// gently sharpen luminance, without creating invented product details.
function enhancementDimensions(w,h){
 if(!Number.isSafeInteger(w)||!Number.isSafeInteger(h)||w<1||h<1)throw Error('Dimensions de l’image invalides.');
 const longest=Math.max(w,h);
 if(longest>2400||w*h>5760000)throw Error('Ce visuel dispose déjà d’une définition élevée. L’original est conservé.');
 const ratio=Math.max(1,Math.min(3,2400/longest,Math.sqrt(5760000/(w*h))));
 return {width:Math.min(2400,Math.max(1,Math.round(w*ratio))),height:Math.min(2400,Math.max(1,Math.round(h*ratio)))};
}
function sharpenPixels(data,w,h){
 if(!Number.isSafeInteger(w)||!Number.isSafeInteger(h)||w<1||h<1||data.length!==w*h*4)throw Error('Image invalide.');
 const out=new Uint8ClampedArray(data),stride=w*4;
 const luma=i=>(data[i]*77+data[i+1]*150+data[i+2]*29)/256;
 for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
  const i=y*stride+x*4;
  // Skip translucent pixels and the immediate alpha boundary. The existing
  // cutout silhouette and soft shadow are untouched by sharpening.
  if(data[i+3]<240||data[i-4+3]<240||data[i+4+3]<240||data[i-stride+3]<240||data[i+stride+3]<240)continue;
  const center=luma(i),blur=(4*center+luma(i-4)+luma(i+4)+luma(i-stride)+luma(i+stride))/8;
  const detail=center-blur;
  if(Math.abs(detail)<2.5)continue;
  const delta=Math.max(-20,Math.min(20,detail*.9));
  for(let k=0;k<3;k++)out[i+k]=data[i+k]+delta;
 }
 return out;
}
// Request the same high-resolution cutout used in the other Studio workflows.
// Keep the original framing for reversible comparisons.
async function enhanceBirefnetBlob(blob){
 const engine=globalThis.SableBirefnet;
 if(!engine)throw Error('BiRefNet_HR est indisponible.');
 if(!await engine.ensureEnabled())throw Error('Activation annulée. Le visuel précédent est conservé.');
 const url=URL.createObjectURL(blob),im=new Image();im.src=url;
 try{
  await im.decode();const fromWidth=im.naturalWidth,fromHeight=im.naturalHeight;
  const output=await engine.cutout(blob,()=>birefnetInput(blob));
  const outURL=URL.createObjectURL(output),out=new Image();
  try{
   out.src=outURL;await out.decode();
   const check=document.createElement('canvas');check.width=check.height=128;
   const c=check.getContext('2d',{willReadFrequently:true});c.drawImage(out,0,0,128,128);
   const pixels=c.getImageData(0,0,128,128).data;let clear=0,solid=0;
   for(let i=3;i<pixels.length;i+=4){if(pixels[i]<64)clear++;if(pixels[i]>190)solid++;}
   check.width=check.height=1;
   if(!clear||!solid)throw Error('BiRefNet_HR n’a pas produit de détourage exploitable. L’original est conservé.');
   return {blob:output,fromWidth,fromHeight,width:out.naturalWidth,height:out.naturalHeight};
  }finally{URL.revokeObjectURL(outURL);}
 }finally{URL.revokeObjectURL(url);}
}
async function enhanceBlob(blob){
 const url=URL.createObjectURL(blob),im=new Image();im.src=url;
 let canvas;
 try{
  await im.decode();
  const fromWidth=im.naturalWidth,fromHeight=im.naturalHeight,{width,height}=enhancementDimensions(fromWidth,fromHeight);
  canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});if(!ctx)throw Error('Traitement d’image indisponible.');
  ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(im,0,0,width,height);
  const pixels=ctx.getImageData(0,0,width,height);pixels.data.set(sharpenPixels(pixels.data,width,height));ctx.putImageData(pixels,0,0);
  const output=await canvasBlob(canvas);
  if(output.size>30*1024*1024)throw Error('Le PNG amélioré est trop volumineux. Le visuel précédent est conservé.');
  return {blob:output,fromWidth,fromHeight,width,height};
 }finally{URL.revokeObjectURL(url);if(canvas){canvas.width=1;canvas.height=1;}}
}
globalThis.SablePackshot={cutoutPixels,closeBoundary,aiMaskPixels,isolateComponent,polygonPixels,processBlob,projectedShadow,detectImageType,normalizeImage,addProjectedShadow,enhanceBlob,enhanceBirefnetBlob,enhancementDimensions,sharpenPixels};
})();




