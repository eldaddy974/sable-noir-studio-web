/* Edge-connected background removal and a user-selected background fallback. */
(function(){
'use strict';
function cutoutPixels(data,w,h,options={}){
 const n=w*h;if(!n||data.length!==n*4)return {kind:'original',reason:'Image invalide.'};
 const tolerance=Math.max(8,Math.min(95,Number(options.tolerance)||36)),sample=options.sample;
 let translucent=0;for(let i=3;i<data.length;i+=4)if(data[i]<20)translucent++;
 if(translucent>n*.015&&!sample)return {kind:'transparent',data:new Uint8ClampedArray(data),removed:0};
 const samples=[];for(let x=0;x<w;x+=Math.max(1,Math.floor(w/80))){samples.push(x,(h-1)*w+x);}for(let y=0;y<h;y+=Math.max(1,Math.floor(h/80))){samples.push(y*w,y*w+w-1);}
 const delta=(i,bg)=>{const j=i*4;return Math.max(Math.abs(data[j]-bg[0]),Math.abs(data[j+1]-bg[1]),Math.abs(data[j+2]-bg[2]));};
 const median=(ss,k)=>{const a=ss.map(i=>data[i*4+k]).sort((a,b)=>a-b);return a[Math.floor(a.length/2)];};
 let bg,seed=-1;
 if(sample&&Number.isFinite(sample.x)&&Number.isFinite(sample.y)){
  const x=Math.max(0,Math.min(w-1,Math.round(sample.x*(w-1)))),y=Math.max(0,Math.min(h-1,Math.round(sample.y*(h-1))));seed=y*w+x;bg=[...data.slice(seed*4,seed*4+3)];
 }else{
  const light=samples.filter(i=>{const j=i*4,a=data[j],b=data[j+1],c=data[j+2];return Math.min(a,b,c)>165&&Math.max(a,b,c)-Math.min(a,b,c)<48;});
  if(light.length<samples.length*.58)return {kind:'original',reason:'Fond coloré ou complexe : cliquez sur le fond puis ajustez la tolérance.'};
  bg=[median(light,0),median(light,1),median(light,2)];
  const close=light.filter(i=>delta(i,bg)<=Math.max(tolerance,45));
  if(close.length<samples.length*.50)return {kind:'original',reason:'Le fond est irrégulier. Essayez le détourage manuel.'};
 }
 const visited=new Uint8Array(n),queue=new Int32Array(n);let head=0,tail=0,removed=0;
 function add(i){if(i<0||i>=n||visited[i])return;visited[i]=1;if(delta(i,bg)<=tolerance||data[i*4+3]<20)queue[tail++]=i;}
 for(let x=0;x<w;x++){add(x);add((h-1)*w+x);}for(let y=0;y<h;y++){add(y*w);add(y*w+w-1);}if(seed>=0)add(seed);
 const out=new Uint8ClampedArray(data),feather=Math.min(15,Math.round(tolerance*.4)),inner=tolerance-feather;
 while(head<tail){const i=queue[head++],x=i%w,y=Math.floor(i/w),d=delta(i,bg),a=i*4+3;out[a]=Math.min(out[a],Math.round(255*Math.max(0,d-inner)/feather));if(out[a]<40)removed++;if(x>0)add(i-1);if(x<w-1)add(i+1);if(y>0)add(i-w);if(y<h-1)add(i+w);}
 // Permit small products on large backgrounds but never return an empty image.
 let solid=0;for(let i=3;i<out.length;i+=4)if(out[i]>190)solid++;
 if(removed<Math.max(5,n*.005)||solid<Math.max(12,n*.002))return {kind:'original',reason:'Produit non détecté avec ce réglage. Réduisez la tolérance ou choisissez un autre point du fond.'};
 return {kind:'cutout',data:out,removed:removed/n};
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
async function processBlob(blob,options={}){
 const url=URL.createObjectURL(blob),im=new Image();im.src=url;
 try{await im.decode();const scale=Math.min(1,1600/Math.max(im.naturalWidth,im.naturalHeight)),w=Math.max(1,Math.round(im.naturalWidth*scale)),h=Math.max(1,Math.round(im.naturalHeight*scale)),c=document.createElement('canvas');c.width=w;c.height=h;const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(im,0,0,w,h);const id=ctx.getImageData(0,0,w,h),result=cutoutPixels(id.data,w,h,options);
 if(result.kind==='original')return {blob,kind:result.kind,reason:result.reason};
 id.data.set(result.data);ctx.putImageData(id,0,0);
 let left=w,right=0,top=h,bottom=0;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(result.data[(y*w+x)*4+3]>35){left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);}
 if(left>right||top>bottom)return {blob,kind:'original',reason:'Produit non détecté. Original conservé.'};
 const cw=right-left+1,ch=bottom-top+1,size=Math.max(cw,ch),shadowAdded=options.shadow!==false;
 // Leave enough transparent room for a soft silhouette shadow, including at the edges.
 const pad=Math.max(5,Math.ceil(size*(shadowAdded ? .10 : .035))),trim=document.createElement('canvas');trim.width=cw+2*pad;trim.height=ch+2*pad;
 const t=trim.getContext('2d');
 if(shadowAdded){
  const mask=projectedShadow(result.data,w,left,top,cw,ch,pad),pixels=t.createImageData(mask.width,mask.height);
  for(let i=0;i<mask.alpha.length;i++){const j=i*4;pixels.data[j]=20;pixels.data[j+1]=25;pixels.data[j+2]=35;pixels.data[j+3]=mask.alpha[i];}
  t.putImageData(pixels,0,0);
 }
 t.drawImage(c,left,top,cw,ch,pad,pad,cw,ch);
 return {blob:await canvasBlob(trim),kind:result.kind,shadowAdded,reason:(result.kind==='cutout'?'Fond détouré':'Photo transparente')+' · PNG transparent'+(shadowAdded?' avec ombre portée':'')+'. Vérifiez le produit et ses contours.'};
 }finally{URL.revokeObjectURL(url);}
}
globalThis.SablePackshot={cutoutPixels,processBlob,projectedShadow};
})();
