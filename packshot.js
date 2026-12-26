/* Conservative edge-connected white-background removal. Does not invent product pixels. */
(function(){
'use strict';
function cutoutPixels(data,w,h){
 const n=w*h;if(!n||data.length!==n*4)return {kind:'original',reason:'Image invalide.'};
 let translucent=0;for(let i=3;i<data.length;i+=4)if(data[i]<245)translucent++;
 if(translucent>n*.015)return {kind:'transparent',data:new Uint8ClampedArray(data),removed:0};
 const samples=[];for(let x=0;x<w;x+=Math.max(1,Math.floor(w/60))){samples.push(x,(h-1)*w+x);}for(let y=0;y<h;y+=Math.max(1,Math.floor(h/60))){samples.push(y*w,y*w+w-1);}
 const light=samples.filter(i=>{const j=i*4,a=data[j],b=data[j+1],c=data[j+2];return Math.min(a,b,c)>175&&Math.max(a,b,c)-Math.min(a,b,c)<40;});
 if(light.length<samples.length*.70)return {kind:'original',reason:'Fond complexe : aucun détourage automatique fiable. Utilisez l’original ou un PNG transparent.'};
 const median=k=>{const sorted=light.map(i=>data[i*4+k]).sort((a,b)=>a-b);return sorted[Math.floor(sorted.length/2)];};
 const bg=[median(0),median(1),median(2)];
 const diff=i=>{const j=i*4;return Math.max(Math.abs(data[j]-bg[0]),Math.abs(data[j+1]-bg[1]),Math.abs(data[j+2]-bg[2]));};
 const visited=new Uint8Array(n),queue=new Int32Array(n);let head=0,tail=0;
 function add(i){if(i<0||i>=n||visited[i])return;visited[i]=1;if(diff(i)<=37)queue[tail++]=i;}
 for(let x=0;x<w;x++){add(x);add((h-1)*w+x);}for(let y=0;y<h;y++){add(y*w);add(y*w+w-1);}
 const out=new Uint8ClampedArray(data);
 while(head<tail){const i=queue[head++],x=i%w,y=Math.floor(i/w),d=diff(i);out[i*4+3]=Math.min(out[i*4+3],Math.round(255*Math.max(0,d-23)/14));if(x>0)add(i-1);if(x<w-1)add(i+1);if(y>0)add(i-w);if(y<h-1)add(i+w);}
 if(tail<n*.04||tail>n*.88)return {kind:'original',reason:'Détourage incertain : l’original est conservé.'};
 return {kind:'cutout',data:out,removed:tail/n};
}
const canvasBlob=c=>new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(Error('Impossible de créer le PNG.')),'image/png'));
async function processBlob(blob){
 const url=URL.createObjectURL(blob),im=new Image();im.src=url;
 try{await im.decode();const scale=Math.min(1,1600/Math.max(im.naturalWidth,im.naturalHeight)),w=Math.max(1,Math.round(im.naturalWidth*scale)),h=Math.max(1,Math.round(im.naturalHeight*scale)),c=document.createElement('canvas');c.width=w;c.height=h;const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(im,0,0,w,h);const id=ctx.getImageData(0,0,w,h),result=cutoutPixels(id.data,w,h);
 if(result.kind==='original')return {blob,kind:result.kind,reason:result.reason};
 id.data.set(result.data);ctx.putImageData(id,0,0);
 let left=w,right=0,top=h,bottom=0;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(result.data[(y*w+x)*4+3]>35){left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);}
 if(left>right||top>bottom)return {blob,kind:'original',reason:'Produit non détecté. Original conservé.'};
 const pad=Math.max(5,Math.round(Math.max(right-left,bottom-top)*.035)),cw=right-left+1,ch=bottom-top+1,trim=document.createElement('canvas');trim.width=cw+2*pad;trim.height=ch+2*pad;trim.getContext('2d').drawImage(c,left,top,cw,ch,pad,pad,cw,ch);
 return {blob:await canvasBlob(trim),kind:result.kind,reason:result.kind==='cutout'?'Fond clair détouré automatiquement — vérifiez les contours du produit.':'Photo transparente, marges ajustées.'};
 }finally{URL.revokeObjectURL(url);}
}
globalThis.SablePackshot={cutoutPixels,processBlob};
})();
