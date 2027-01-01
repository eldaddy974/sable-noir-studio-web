/* Reconstruct a product montage against the PowerPoint visual. All processing is local. */
(function(root){
'use strict';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const mul=(a,b)=>[a[0]*b[0]+a[2]*b[1],a[1]*b[0]+a[3]*b[1],a[0]*b[2]+a[2]*b[3],a[1]*b[2]+a[3]*b[3],a[0]*b[4]+a[2]*b[5]+a[4],a[1]*b[4]+a[3]*b[5]+a[5]];
const point=(m,x,y)=>({x:m[0]*x+m[2]*y+m[4],y:m[1]*x+m[3]*y+m[5]});
function inverse(m){const d=m[0]*m[3]-m[1]*m[2];if(Math.abs(d)<1e-8)return null;return [m[3]/d,-m[1]/d,-m[2]/d,m[0]/d,(m[2]*m[5]-m[3]*m[4])/d,(m[1]*m[4]-m[0]*m[5])/d];}
function unitTransform(x,y,w,h,angle=0,flipX=false,flipY=false){
 const r=angle*Math.PI/180,c=Math.cos(r),s=Math.sin(r),sx=flipX?-w:w,sy=flipY?-h:h;
 return [c*sx,s*sx,-s*sy,c*sy,x+w/2-c*sx/2+s*sy/2,y+h/2-s*sx/2-c*sy/2];
}
function bounds(m){const p=[point(m,0,0),point(m,1,0),point(m,0,1),point(m,1,1)];return {x:Math.min(...p.map(v=>v.x)),y:Math.min(...p.map(v=>v.y)),r:Math.max(...p.map(v=>v.x)),b:Math.max(...p.map(v=>v.y))};}
function canvas(w,h){const c=typeof document==='undefined'?new OffscreenCanvas(1,1):document.createElement('canvas');c.width=Math.max(1,Math.round(w));c.height=Math.max(1,Math.round(h));return c;}
function encode(c){return new Promise((ok,no)=>c.toBlob(b=>b?ok(b):no(Error('Export du montage impossible.')),'image/png'));}
async function bitmap(blob){
 if(typeof createImageBitmap==='function')return createImageBitmap(blob);
 const url=URL.createObjectURL(blob),im=new Image();
 try{im.src=url;await im.decode();return {width:im.naturalWidth,height:im.naturalHeight,image:im,close(){}};}finally{URL.revokeObjectURL(url);}
}
async function referenceFor(doc,number,session){
 const slide=doc.slides.find(s=>s.number===number);if(!slide)throw Error('Diapositive introuvable.');
 const places=slide.placements;
 if(!places?.length){
  if(slide.imagePaths.length===1)return session.original(number,slide.imagePaths);
  throw Error('La disposition des images de ce PowerPoint ne peut pas être lue. Utilisez une disposition manuelle.');
 }
 const assets=new Map(doc.images.map(a=>[a.path,a])),bb=places.map(p=>bounds(p.matrix));
 const x=Math.min(...bb.map(b=>b.x)),y=Math.min(...bb.map(b=>b.y)),r=Math.max(...bb.map(b=>b.r)),b=Math.max(...bb.map(b=>b.b));
 if(!(r>x&&b>y))throw Error('Disposition PowerPoint invalide.');
 const scale=Math.min(1400/(r-x),1400/(b-y)),c=canvas((r-x)*scale,(b-y)*scale),ctx=c.getContext('2d');
 try{
  ctx.scale(scale,scale);ctx.translate(-x,-y);
  for(const p of places){
   const asset=assets.get(p.path);if(!asset)throw Error('Image PowerPoint introuvable.');
   const im=await bitmap(await asset.blob());
   try{const [l,t,rr,bb]=p.crop,sw=im.width*(1-l-rr),sh=im.height*(1-t-bb);
    ctx.save();ctx.transform(...p.matrix);ctx.drawImage(im.image||im,im.width*l,im.height*t,sw,sh,0,0,1,1);ctx.restore();
   }finally{im.close();}
  }
  return await encode(c);
 }finally{c.width=c.height=1;}
}
function hasReference(doc,number){const slide=doc.slides.find(s=>s.number===number);return !!(slide?.placements?.length||slide?.imagePaths?.length===1);}
async function transparent(blob){
 const im=await bitmap(blob),c=canvas(96,96);
 try{const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(im.image||im,0,0,96,96);const d=ctx.getImageData(0,0,96,96).data;let count=0;for(let i=3;i<d.length;i+=4)if(d[i]<30)count++;return count>35;}
 finally{im.close();c.width=c.height=1;}
}
async function cutout(blob){
 if(await transparent(blob))return blob;
 if(!root.SablePackshot)throw Error('Détourage indisponible.');
 const result=await root.SablePackshot.processBlob(blob,{tolerance:24,shadow:false,maxDimension:2400});
 if(result.kind==='original')throw Error('Préparez le détourage de cette photo avant de reconstruire le montage. '+(result.reason||''));
 return result.blob;
}
async function pixels(blob,max=720){
 const im=await bitmap(blob);let c;
 try{const s=Math.min(1,max/Math.max(im.width,im.height));c=canvas(im.width*s,im.height*s);const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(im.image||im,0,0,c.width,c.height);const data=ctx.getImageData(0,0,c.width,c.height).data;return {width:c.width,height:c.height,data,nativeWidth:im.width,nativeHeight:im.height};}
 finally{im.close();if(c)c.width=c.height=1;}
}
function grayImage(im,scale){
 const w=Math.max(1,Math.round(im.width*scale)),h=Math.max(1,Math.round(im.height*scale)),g=new Uint8Array(w*h),alpha=new Uint8Array(w*h);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const sx=Math.min(im.width-1,Math.floor((x+.5)/scale)),sy=Math.min(im.height-1,Math.floor((y+.5)/scale)),i=(sy*im.width+sx)*4,j=y*w+x,a=im.data[i+3]/255;
  alpha[j]=im.data[i+3];g[j]=Math.round((im.data[i]*.299+im.data[i+1]*.587+im.data[i+2]*.114)*a+255*(1-a));
 }return {w,h,g,alpha};
}
const circle=[[0,-3],[1,-3],[2,-2],[3,-1],[3,0],[3,1],[2,2],[1,3],[0,3],[-1,3],[-2,2],[-3,1],[-3,0],[-3,-1],[-2,-2],[-1,-3]];
// Fixed rotated binary comparisons, shared between reference and source photos.
let seed=7167;function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
function pair(){const a=random()*Math.PI*2,r=Math.sqrt(random())*10;return [Math.round(Math.cos(a)*r),Math.round(Math.sin(a)*r)];}
const pairs=Array.from({length:128},()=>[...pair(),...pair()]);
function descriptor(g,w,x,y){
 let mx=0,my=0;for(let dy=-8;dy<=8;dy++)for(let dx=-8;dx<=8;dx++){if(dx*dx+dy*dy>64)continue;const v=g[(y+dy)*w+x+dx];mx+=dx*v;my+=dy*v;}
 const angle=Math.atan2(my,mx),c=Math.cos(angle),s=Math.sin(angle),bits=new Uint32Array(4);
 for(let i=0;i<128;i++){const [ax,ay,bx,by]=pairs[i],a=g[(y+Math.round(s*ax+c*ay))*w+x+Math.round(c*ax-s*ay)],b=g[(y+Math.round(s*bx+c*by))*w+x+Math.round(c*bx-s*by)];if(a<b)bits[i>>>5]|=1<<(i&31);}
 return bits;
}
function features(im){
 const all=[];
 for(const scale of [1,.75,.56,.42,.32]){
  const {w,h,g,alpha}=grayImage(im,scale);if(w<30||h<30)continue;
  const scores=new Float32Array(w*h),margin=12;
  for(let y=margin;y<h-margin;y++)for(let x=margin;x<w-margin;x++){
   const k=y*w+x;if(alpha[k]<120)continue;const v=g[k];let best=0;
   // FAST-9 corner strength.
   const n0=g[k-3*w]-v,n4=g[k+3]-v,n8=g[k+3*w]-v,n12=g[k-3]-v;
   const bright=(n0>=18)+(n4>=18)+(n8>=18)+(n12>=18),dark=(n0<=-18)+(n4<=-18)+(n8<=-18)+(n12<=-18);
   if(bright<2&&dark<2)continue;
   const dif=circle.map(([dx,dy])=>g[k+dy*w+dx]-v);
   for(let start=0;start<16;start++){
    if(dif[start]<18&&dif[start]>-18)continue;
    const sign=dif[start]>0?1:-1;let lo=255;
    for(let j=0;j<9;j++){lo=Math.min(lo,dif[(start+j)&15]*sign);if(lo<18)break;}
    if(lo>=18)best=Math.max(best,lo);
   }
   if(best>=18)scores[k]=best;
  }
  const candidates=[];
  for(let y=margin;y<h-margin;y++)for(let x=margin;x<w-margin;x++){
   const k=y*w+x,v=scores[k];if(!v)continue;let keep=true;
   for(let dy=-3;dy<=3&&keep;dy++)for(let dx=-3;dx<=3;dx++){const j=k+dy*w+dx;if(scores[j]>v||(scores[j]===v&&j<k)){keep=false;break;}}
   if(keep)candidates.push({x,y,v});
  }
  candidates.sort((a,b)=>b.v-a.v);
  // Limit each grid cell so that one logo cannot dominate the model.
  const cells=new Map();let n=0;
  for(const p of candidates){const cell=Math.floor(p.x/48)+','+Math.floor(p.y/48),used=cells.get(cell)||0;if(used>=5)continue;cells.set(cell,used+1);
   all.push({x:p.x/scale,y:p.y/scale,bits:descriptor(g,w,p.x,p.y)});if(++n>=130)break;
  }
 }
 return all;
}
function pop(v){v=v-((v>>>1)&0x55555555);v=(v&0x33333333)+((v>>>2)&0x33333333);return (((v+(v>>>4))&0x0f0f0f0f)*0x01010101)>>>24;}
function distance(a,b){return pop(a[0]^b[0])+pop(a[1]^b[1])+pop(a[2]^b[2])+pop(a[3]^b[3]);}
function matches(src,ref){
 const bestRef=new Int32Array(ref.length).fill(-1),distRef=new Int16Array(ref.length).fill(129),candidates=[];
 for(let i=0;i<src.length;i++){
  let first=129,second=129,idx=-1;
  for(let j=0;j<ref.length;j++){const d=distance(src[i].bits,ref[j].bits);if(d<distRef[j]){distRef[j]=d;bestRef[j]=i;}
   if(d<first){second=first;first=d;idx=j;}else if(d<second)second=d;
  }
  if(first<=42&&first<second*.82)candidates.push({i,j:idx,d:first});
 }
 const unique=new Set();return candidates.filter(m=>bestRef[m.j]===m.i).sort((a,b)=>a.d-b.d).filter(m=>{
  const a=src[m.i],b=ref[m.j],k=[Math.round(a.x/3),Math.round(a.y/3),Math.round(b.x/3),Math.round(b.y/3)].join('/');if(unique.has(k))return false;unique.add(k);return true;
 }).map(m=>({s:src[m.i],r:ref[m.j],d:m.d}));
}
function model2(p,q){
 const x=q.s.x-p.s.x,y=q.s.y-p.s.y,u=q.r.x-p.r.x,v=q.r.y-p.r.y,d=x*x+y*y;if(d<144)return null;
 const a=(x*u+y*v)/d,b=(x*v-y*u)/d;if(Math.hypot(a,b)<.06||Math.hypot(a,b)>8)return null;
 return [a,b,-b,a,p.r.x-a*p.s.x+b*p.s.y,p.r.y-b*p.s.x-a*p.s.y];
}
function refine(inliers){
 let sx=0,sy=0,rx=0,ry=0;for(const m of inliers){sx+=m.s.x;sy+=m.s.y;rx+=m.r.x;ry+=m.r.y;}const n=inliers.length;sx/=n;sy/=n;rx/=n;ry/=n;
 let den=0,a=0,b=0;for(const m of inliers){const x=m.s.x-sx,y=m.s.y-sy,u=m.r.x-rx,v=m.r.y-ry;den+=x*x+y*y;a+=x*u+y*v;b+=x*v-y*u;}
 if(den<1)return null;a/=den;b/=den;return [a,b,-b,a,rx-a*sx+b*sy,ry-b*sx-a*sy];
}
function fit(ms){
 if(ms.length<8)return null;let best=[],bestM=null,rs=931;
 const rnd=n=>{rs=(Math.imul(rs,1664525)+1013904223)>>>0;return Math.floor(rs/4294967296*n);};
 const inliers=m=>ms.filter(v=>{const p=point(m,v.s.x,v.s.y);return (p.x-v.r.x)**2+(p.y-v.r.y)**2<12.25;});
 for(let i=0;i<700;i++){const pool=Math.min(ms.length,Math.max(16,Math.floor(ms.length*(i+100)/800))),p=ms[rnd(pool)],q=ms[rnd(pool)],m=model2(p,q);if(!m)continue;const good=inliers(m);if(good.length>best.length){best=good;bestM=m;}}
 if(best.length<8)return null;for(let i=0;i<3;i++){const m=refine(best);if(!m)break;bestM=m;best=inliers(m);if(best.length<8)return null;}
 const xs=best.map(m=>m.s.x),ys=best.map(m=>m.s.y),spread=Math.min(Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys));
 if(best.length<10||best.length/ms.length<.16||spread<12)return null;
 return {matrix:bestM,inliers:best.length,ratio:best.length/ms.length,spread};
}
function register(src,ref){return fit(matches(src,ref));}
function mirrored(im){
 const data=new Uint8ClampedArray(im.data.length);
 for(let y=0;y<im.height;y++)for(let x=0;x<im.width;x++){
  const i=(y*im.width+x)*4,j=(y*im.width+im.width-1-x)*4;data.set(im.data.subarray(i,i+4),j);
 }
 return {...im,data};
}
function registerImage(im,rf){
 let result=register(features(im),rf);
 if(!result){const flip=register(features(mirrored(im)),rf);
  if(flip)result={...flip,matrix:mul(flip.matrix,[-1,0,0,1,im.width-1,0])};}
 return result;
}
function sample(im,x,y){
 x=Math.round(x);y=Math.round(y);if(x<0||y<0||x>=im.width||y>=im.height)return null;
 const k=(y*im.width+x)*4;return [im.data[k],im.data[k+1],im.data[k+2],im.data[k+3]];
}
// A geometric match alone can come from a logo shared by several variants.
// Check the colours across the visible product before proposing a ZIP photo.
function visualEvidence(src,ref,matrix){
 const step=Math.max(2,Math.floor(Math.max(src.width,src.height)/120)),samples=[];
 let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
 for(let y=1;y<src.height;y+=step)for(let x=1;x<src.width;x+=step){
  const k=(y*src.width+x)*4,d=src.data,lo=Math.min(d[k],d[k+1],d[k+2]),hi=Math.max(d[k],d[k+1],d[k+2]);
  if(d[k+3]<180||(lo>235&&hi-lo<18))continue;
  samples.push({x,y,k});x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);
 }
 if(samples.length<35||x1===x0||y1===y0)return {accepted:false,ratio:0,count:0};
 let count=0,textured=0,textureMatches=0,sx=0,sy=0,rx0=Infinity,ry0=Infinity,rx1=-Infinity,ry1=-Infinity;
 let mx0=Infinity,my0=Infinity,mx1=-Infinity,my1=-Infinity;
 for(const p of samples){
  const q=point(matrix,p.x,p.y),r=sample(ref,q.x,q.y),d=src.data,k=p.k;
  const delta=(i,v)=>(Math.abs(d[i]-v[0])+Math.abs(d[i+1]-v[1])+Math.abs(d[i+2]-v[2]))/3;
  const colourOK=!!r&&r[3]>=150&&delta(k,r)<=36;
  let edge=false,neighbours=0;
  for(const [dx,dy] of [[-4,0],[4,0],[0,-4],[0,4]]){
   const xx=p.x+dx,yy=p.y+dy;if(xx<0||yy<0||xx>=src.width||yy>=src.height)continue;
   const j=(yy*src.width+xx)*4;if(d[j+3]<150)continue;
   if((Math.abs(d[k]-d[j])+Math.abs(d[k+1]-d[j+1])+Math.abs(d[k+2]-d[j+2]))/3>=25)edge=true;
   if(colourOK){const n=point(matrix,xx,yy),v=sample(ref,n.x,n.y);if(v&&v[3]>=150&&delta(j,v)<=42)neighbours++;}
  }
  if(edge){textured++;if(colourOK&&neighbours>=3)textureMatches++;}
  if(!colourOK)continue;
  count++;sx+=q.x;sy+=q.y;mx0=Math.min(mx0,p.x);my0=Math.min(my0,p.y);mx1=Math.max(mx1,p.x);my1=Math.max(my1,p.y);
  rx0=Math.min(rx0,q.x);ry0=Math.min(ry0,q.y);rx1=Math.max(rx1,q.x);ry1=Math.max(ry1,q.y);
 }
 const ratio=count/samples.length,spreadX=count?(mx1-mx0)/(x1-x0):0,spreadY=count?(my1-my0)/(y1-y0):0;
 const textureRatio=textured?textureMatches/textured:0;
 return {accepted:count>=35&&ratio>=.42&&textureMatches>=20&&textureRatio>=.52&&spreadX>=.35&&spreadY>=.35,ratio,count,textureRatio,
  center:count?{x:sx/count,y:sy/count}:null,box:count?{x:rx0,y:ry0,r:rx1,b:ry1}:null};
}
function samePlacement(a,b){
 const p=a.box,q=b.box;if(!p||!q)return false;
 const overlap=Math.max(0,Math.min(p.r,q.r)-Math.max(p.x,q.x))*Math.max(0,Math.min(p.b,q.b)-Math.max(p.y,q.y));
 const area=v=>Math.max(1,(v.r-v.x)*(v.b-v.y)),union=area(p)+area(q)-overlap;
 return overlap/union>.55;
}
function layerOrder(layers,ref){
 const scores=layers.map(()=>0),edges=[];
 for(let i=0;i<layers.length;i++)for(let j=i+1;j<layers.length;j++){
  const a=layers[i],b=layers[j],ia=inverse(a.matrix),ib=inverse(b.matrix);if(!ia||!ib)continue;
  let vote=0;
  for(let y=2;y<ref.height;y+=4)for(let x=2;x<ref.width;x+=4){
   const pa=point(ia,x,y),pb=point(ib,x,y),ca=sample(a.pixels,pa.x,pa.y),cb=sample(b.pixels,pb.x,pb.y),cr=sample(ref,x,y);
   if(!ca||!cb||!cr||ca[3]<220||cb[3]<220||cr[3]<180)continue;
   const diff=(u,v)=>Math.abs(u[0]-v[0])+Math.abs(u[1]-v[1])+Math.abs(u[2]-v[2]);
   const da=diff(ca,cr),db=diff(cb,cr);if(Math.min(da,db)>150||Math.abs(da-db)<30)continue;
   vote+=db>da?1:-1;
  }
  if(Math.abs(vote)>=3){edges.push({i,j,vote});scores[i]+=vote;scores[j]-=vote;}
 }
 return {order:layers.map((_,i)=>i).sort((a,b)=>scores[a]-scores[b]),edges};
}
function initial(ref,items){
 const n=items.length;
 return items.map((item,i)=>{const s=Math.min(ref.width*.48/item.pixels.width,ref.height*.82/item.pixels.height),x=ref.width*(.5+(i-(n-1)/2)*.22)-item.pixels.width*s/2,y=ref.height*(.5+(i-(n-1)/2)*.045)-item.pixels.height*s/2;return {...item,matrix:[s,0,0,s,x,y],confidence:0};});
}
// Build an editable layout even when image registration cannot identify positions.
// Only the supplied product blobs are drawn in the exported montage.
async function manualScene(reference,items,layout='overlap'){
 if(!items.length||items.length>8)throw Error('Choisissez de 1 à 8 photos.');
 const ref=reference?await pixels(reference):{width:720,height:540,nativeWidth:720,nativeHeight:540};
 const layers=[];
 for(const item of items){const im=await pixels(item.blob);layers.push({...item,pixels:im,confidence:0});}
 let placed=initial(ref,layers);
 if(layers.length===3&&layout!=='side'){
  const positions=[[.34,.44],[.66,.40],[.50,.64]];
  placed=layers.map((l,i)=>{
   const s=Math.min(ref.width*.36/l.pixels.width,ref.height*.65/l.pixels.height),[x,y]=positions[i];
   return {...l,matrix:[s,0,0,s,ref.width*x-l.pixels.width*s/2,ref.height*y-l.pixels.height*s/2]};
  });
 }else if(layout==='side'){
  placed=layers.map((l,i)=>{
   const s=Math.min(ref.width*.88/layers.length/l.pixels.width,ref.height*.80/l.pixels.height);
   return {...l,matrix:[s,0,0,s,ref.width*(i+.5)/layers.length-l.pixels.width*s/2,(ref.height-l.pixels.height*s)/2]};
  });
 }
 return {width:ref.width,height:ref.height,nativeWidth:ref.nativeWidth,nativeHeight:ref.nativeHeight,layers:placed,matched:0};
}
async function analyze(reference,items,onProgress=()=>{}){
 if(!reference||!items.length||items.length>8)throw Error('Choisissez de 1 à 8 photos et un visuel PowerPoint.');
 const ref=await pixels(reference),rf=features(ref),layers=[];
 for(let i=0;i<items.length;i++){
  onProgress(i,items.length);
  const item=items[i],im=await pixels(item.blob),fit=registerImage(im,rf);
  const evidence=fit&&visualEvidence(im,ref,fit.matrix),confirmed=evidence?.accepted?fit:null;
  layers.push({...item,pixels:im,confidence:confirmed?.inliers||0,matrix:confirmed?.matrix||null});
  await new Promise(ok=>setTimeout(ok,0));
 }
 const defaults=initial(ref,layers),valid=layers.filter(l=>l.matrix),order=layerOrder(valid,ref).order.map(i=>valid[i]);
 const result=[...layers.filter(l=>!l.matrix),...order].map(l=>l.matrix?l:{...l,matrix:defaults.find(d=>d.id===l.id).matrix});
 onProgress(items.length,items.length);
 return {width:ref.width,height:ref.height,nativeWidth:ref.nativeWidth,nativeHeight:ref.nativeHeight,layers:result,matched:valid.length};
}
// Matrices map the downsampled source pixels into reference pixels.
function draw(ctx,scene,images,{scale=1,shadow=scene.shadow!==false}={}){
 ctx.save();ctx.scale(scale,scale);
 for(const l of scene.layers){
  const im=images.get(l.id);if(!im)continue;
  const m=l.matrix;ctx.save();ctx.transform(...m);
  if(shadow){const s=Math.max(.001,Math.hypot(m[0],m[1]));ctx.shadowColor='rgba(20,25,35,.28)';ctx.shadowBlur=3*scale;ctx.shadowOffsetX=2*scale;ctx.shadowOffsetY=3*scale;
   // Shadow is measured in canvas pixels, independently of the layer transform.
  }
  ctx.drawImage(im.image||im,0,0,l.pixels.width,l.pixels.height);ctx.restore();
 }
 ctx.restore();
}
async function render(scene){
 const density=scene.layers.map(l=>{
  const s=Math.hypot(l.matrix[0],l.matrix[1]),source=Math.max(l.pixels.width/l.pixels.nativeWidth,l.pixels.height/l.pixels.nativeHeight);
  return s>0?1/(s*source):1;
 }).sort((a,b)=>a-b);
 const scale=clamp(density[Math.floor(density.length/2)],1,Math.min(3,3200/Math.max(scene.width,scene.height)));
 const c=canvas(scene.width*scale,scene.height*scale),ctx=c.getContext('2d');
 try{
  for(const l of scene.layers){const im=await bitmap(l.blob);try{draw(ctx,{...scene,layers:[l]},new Map([[l.id,im]]),{scale});}finally{im.close();}}
  let blob=await encode(c);
  if(blob.size>30*1024*1024){for(const q of [.98,.94,.90]){blob=await new Promise((ok,no)=>c.toBlob(b=>b?ok(b):no(Error('Export impossible.')),'image/webp',q));if(blob.type==='image/webp'&&blob.size<=30*1024*1024)break;}}
  if(blob.size>30*1024*1024)throw Error('Montage trop volumineux (30 Mo maximum).');return blob;
 }finally{c.width=c.height=1;}
}
function moveLayer(layer,dx,dy){layer.matrix[4]+=dx;layer.matrix[5]+=dy;}
function transformLayer(layer,scale,angle){
 const m=layer.matrix,p=point(m,layer.pixels.width/2,layer.pixels.height/2),r=angle*Math.PI/180,c=Math.cos(r)*scale,s=Math.sin(r)*scale;
 const a=c*m[0]-s*m[1],b=s*m[0]+c*m[1],d=s*m[2]+c*m[3],e=s*m[2]+c*m[3];
 layer.matrix=[a,b,d,e,p.x-a*layer.pixels.width/2-d*layer.pixels.height/2,p.y-b*layer.pixels.width/2-e*layer.pixels.height/2];
}
function choosePlacements(found){
 const groups=[];
 for(const item of [...found].sort((a,b)=>b.score-a.score)){
  const group=groups.find(g=>samePlacement(g[0].evidence,item.evidence));
  if(group)group.push(item);else groups.push([item]);
 }
 let ambiguous  =0;const chosen=[];
 for(const group of groups){
  if(group.length>1&&group[0].score-group[1].score<.08){ambiguous++;continue;}
  chosen.push(group[0]);if(chosen.length>=8)break;
 }
 chosen.ambiguous=ambiguous;return chosen;
}
// Reuse the reference features for each candidate in a background worker.
async function createMatcher(reference){
 const ref=await pixels(reference),rf=features(ref);
 return async blob=>{
  const im=await pixels(blob),fit=registerImage(im,rf),evidence=fit&&visualEvidence(im,ref,fit.matrix);
  return evidence?.accepted?{matrix:fit.matrix,confidence:fit.inliers,evidence,score:evidence.ratio*.8+Math.min(fit.inliers/40,1)*.2}:null;
 };
}
async function discover(reference,items,onProgress=()=>{},cancelled=()=>false){
 const ref=await pixels(reference),rf=features(ref),found=[];
 for(let i=0;i<items.length;i++){
  if(cancelled())throw Error('Recherche interrompue.');
  onProgress(i,items.length);
  try{
   const item=items[i],blob=item.blob||await item.load(),im=await pixels(blob),fit=registerImage(im,rf);
   const evidence=fit&&visualEvidence(im,ref,fit.matrix);
   if(evidence?.accepted)found.push({id:item.id,name:item.name,entry:item.entry,matrix:fit.matrix,
    confidence:fit.inliers,evidence,score:evidence.ratio*.8+Math.min(fit.inliers/40,1)*.2});
  }catch{}
  await new Promise(ok=>setTimeout(ok,0));
 }
 onProgress(items.length,items.length);
 // Several files may depict the same product. Keep ambiguous variants for review.
 return choosePlacements(found);
}
function open(reference,scene){
 return new Promise((resolve,reject)=>{
  const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n;};
  const btn=t=>{const b=el('button',t,'btn secondary');b.type='button';return b;};
  const dialog=el('dialog',null,'pptx-layout-dialog'),title=el('h2','Reconstituer le montage PowerPoint'),note=el('p',scene.matched===scene.layers.length?'Positions proposées d’après le visuel PowerPoint. Vérifiez aussi que tous les produits sont présents.':'Certaines positions n’ont pas été reconnues. Ajustez les produits concernés.','helper');
  const grid=el('div',null,'pptx-layout-grid'),refCanvas=el('canvas'),out=el('canvas');
  for(const [caption,c] of [['Référence PowerPoint',refCanvas],['Montage proposé',out]]){const f=el('figure');f.append(el('figcaption',caption),c);grid.append(f);}
  const select=el('select'),label=el('label','Produit à ajuster ');label.append(select);
  const scale=el('input'),angle=el('input'),sl=el('label','Taille relative '),al=el('label','Rotation relative ');
  for(const [input,min,max] of [[scale,40,220],[angle,-90,90]]){input.type='range';input.min=min;input.max=max;input.value=input===scale?100:0;}
  sl.append(scale);al.append(angle);
  const shadow=el('input');shadow.type='checkbox';shadow.checked=scene.shadow!==false;
  const shadowLabel=el('label','Ajouter une ombre portée ');shadowLabel.append(shadow);
  const flip=btn('Retourner horizontalement'),back=btn('Reculer le produit'),front=btn('Avancer le produit'),reset=btn('Rétablir les positions'),cancel=btn('Annuler'),apply=btn('Utiliser ce montage');apply.className='btn primary';
  const actions=el('div',null,'pptx-photos-actions');actions.append(flip,back,front,reset,cancel,apply);
  const hint=el('p','Faites glisser un produit sur le montage. Choisissez son nom pour régler sa taille, sa rotation ou son ordre.','helper');
  dialog.append(title,note,grid,hint,label,sl,al,shadowLabel,actions);document.body.append(dialog);
  const images=new Map(),initial=scene.layers.map(l=>({...l,matrix:l.matrix.slice()}));
  let refImage=null,selected=scene.layers.length-1,drag=null,done=false,viewScale=1;
  function refreshSelect(){select.replaceChildren(...scene.layers.map((l,i)=>new Option(l.name+(l.confidence?'':' · à ajuster'),String(i))));select.value=String(selected);scale.value=100;angle.value=0;}
  function paint(){
   const w=Math.min(900,scene.width*2),h=w*scene.height/scene.width;viewScale=w/scene.width;
   for(const c of [refCanvas,out]){c.width=Math.round(w);c.height=Math.round(h);}
   const r=refCanvas.getContext('2d');if(refImage)r.drawImage(refImage.image||refImage,0,0,w,h);
   const ctx=out.getContext('2d');draw(ctx,scene,images,{scale:viewScale});
   const l=scene.layers[selected];if(l){const m=l.matrix;ctx.save();ctx.scale(viewScale,viewScale);ctx.transform(...m);ctx.strokeStyle='#087e64';ctx.lineWidth=1.5/Math.max(.01,Math.hypot(m[0],m[1])*viewScale);ctx.setLineDash([5,4]);ctx.strokeRect(0,0,l.pixels.width,l.pixels.height);ctx.restore();}
  }
  function finish(value,error){if(done)return;done=true;if(dialog.open)dialog.close();dialog.remove();refImage?.close();for(const im of images.values()){im.width=im.height=1;}if(error)reject(error);else resolve(value);}
  function coords(e){const r=out.getBoundingClientRect();return {x:(e.clientX-r.left)*scene.width/r.width,y:(e.clientY-r.top)*scene.height/r.height};}
  out.style.touchAction='none';
  out.onpointerdown=e=>{
   const p=coords(e);let found=-1;
   for(let i=scene.layers.length-1;i>=0;i--){const l=scene.layers[i],inv=inverse(l.matrix);if(!inv)continue;const q=point(inv,p.x,p.y);
    if(q.x>=0&&q.y>=0&&q.x<l.pixels.width&&q.y<l.pixels.height){const c=sample(l.pixels,q.x,q.y);if(c&&c[3]>45){found=i;break;}}}
   if(found<0)return;selected=found;refreshSelect();drag=p;out.setPointerCapture(e.pointerId);paint();
  };
  out.onpointermove=e=>{if(!drag)return;const p=coords(e);moveLayer(scene.layers[selected],p.x-drag.x,p.y-drag.y);drag=p;paint();};
  out.onpointerup=out.onpointercancel=()=>{drag=null;};
  select.onchange=()=>{selected=Number(select.value);scale.value=100;angle.value=0;paint();};
  let oldScale=100,oldAngle=0;
  function resetControls(){oldScale=100;oldAngle=0;scale.value=100;angle.value=0;}
  select.addEventListener('change',resetControls);out.addEventListener('pointerdown',resetControls);
  scale.oninput=()=>{const v=Number(scale.value);transformLayer(scene.layers[selected],v/oldScale,0);oldScale=v;paint();};
  angle.oninput=()=>{const v=Number(angle.value);transformLayer(scene.layers[selected],1,v-oldAngle);oldAngle=v;paint();};
  function reorder(delta){const next=selected+delta;if(next<0||next>=scene.layers.length)return;[scene.layers[selected],scene.layers[next]]=[scene.layers[next],scene.layers[selected]];selected=next;refreshSelect();resetControls();paint();}
  flip.onclick=()=>{const l=scene.layers[selected];l.matrix=mul(l.matrix,[-1,0,0,1,l.pixels.width,0]);paint();};
  shadow.onchange=()=>{scene.shadow=shadow.checked;paint();};
  back.onclick=()=>reorder(-1);front.onclick=()=>reorder(1);
  reset.onclick=()=>{scene.layers=initial.map(l=>({...l,matrix:l.matrix.slice()}));selected=scene.layers.length-1;refreshSelect();resetControls();paint();};
  cancel.onclick=()=>finish(null);apply.onclick=async()=>{apply.disabled=true;try{const blob=await render(scene);finish({blob,scene});}catch(e){apply.disabled=false;note.textContent=e.message;}};
  dialog.addEventListener('cancel',e=>{e.preventDefault();finish(null);});
  apply.disabled=true;
  try{dialog.showModal();}catch(e){finish(null,e);return;}
  (async()=>{const r=reference?await bitmap(reference):null;if(done){r?.close();return;}refImage=r;
   if(!reference)note.textContent='Ajustez les produits sur le montage. Faites-les glisser pour les placer.';
   for(const l of scene.layers){if(done)return;const c=canvas(l.pixels.width,l.pixels.height),ctx=c.getContext('2d'),data=ctx.createImageData(c.width,c.height);data.data.set(l.pixels.data);ctx.putImageData(data,0,0);images.set(l.id,c);}
   refreshSelect();resetControls();paint();apply.disabled=false;})().catch(e=>finish(null,e));
 });
}
root.SablePptxLayout={mul,point,inverse,unitTransform,bounds,features,matches,fit,register,visualEvidence,samePlacement,choosePlacements,layerOrder,initial,manualScene,cutout,referenceFor,hasReference,analyze,createMatcher,discover,draw,render,moveLayer,transformLayer,open};
})(globalThis);

