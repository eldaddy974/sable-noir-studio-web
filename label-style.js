/* Shared label colours and product framing for previews and print. */
(function(root){
'use strict';
const defaults={background:'#F9D900',paper:'#F9F9F9',text:'#111111',price:'#FF0000',signature:'#111111'};
const presets=[
 ['Jaune original',{}],['Lagon',{background:'#54C4C1',paper:'#F2FBF9',text:'#123C40',price:'#B42838',signature:'#123C40'}],
 ['Rose',{background:'#F2A5BF',paper:'#FFF5F8',text:'#48213A',price:'#A4133C',signature:'#48213A'}],
 ['Bleu',{background:'#74B4E5',paper:'#F3F8FF',text:'#16334B',price:'#B12436',signature:'#16334B'}],
 ['Orange',{background:'#F5A444',paper:'#FFF9EE',text:'#402514',price:'#AC2633',signature:'#402514'}]
];
function colors(v){const out={};for(const k of Object.keys(defaults))if(/^#[0-9a-f]{6}$/i.test(v?.[k]||''))out[k]=v[k].toUpperCase();return out;}
function transform(v){return root.SableAd?.normalizeImageTransform(v)||{scale:1,x:0,y:0,rotation:0};}
const cache=new WeakMap();
function template(ctx,img,custom){
 const c=colors(custom);if(!c.background&&!c.paper&&!c.signature)return img;
 const key=JSON.stringify([c.background,c.paper,c.signature]);let variants=cache.get(img);if(!variants){variants=new Map();cache.set(img,variants);}
 if(variants.has(key))return variants.get(key);
 const canvas=ctx.canvas.ownerDocument.createElement('canvas');canvas.width=626;canvas.height=358;
 const g=canvas.getContext('2d',{willReadFrequently:true});g.drawImage(img,0,0,626,358);
 const data=g.getImageData(0,0,626,358),p=data.data;
 const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
 const bg=c.background&&rgb(c.background),paper=c.paper&&rgb(c.paper),sig=c.signature&&rgb(c.signature);
 for(let y=0;y<358;y++)for(let x=0;x<626;x++){
  const i=(y*626+x)*4,r=p[i],g=p[i+1],b=p[i+2];let target=null,shade=1;
  if(bg&&r-b>48&&g-b>42&&r>130){target=bg;shade=(r+g)/(249+217);}
  else if(paper&&Math.max(r,g,b)-Math.min(r,g,b)<22&&Math.min(r,g,b)>175){target=paper;shade=(r+g+b)/(3*249);}
  else if(sig&&x>=456&&x<=529&&y>=86&&y<=272&&Math.max(r,g,b)<185){target=sig;shade=1;const a=1-(r+g+b)/(3*249);for(let n=0;n<3;n++)p[i+n]=Math.round(249*(1-a)+target[n]*a);continue;}
  if(target)for(let n=0;n<3;n++)p[i+n]=Math.max(0,Math.min(255,Math.round(target[n]*shade)));
 }
 g.putImageData(data,0,0);variants.set(key,canvas);if(variants.size>12)variants.delete(variants.keys().next().value);return canvas;
}
function drawProduct(ctx,img,t){
 const iw=img.naturalWidth||img.width,ih=img.naturalHeight||img.height;if(!iw||!ih)return;
 const v=transform(t),z=Math.min(113/iw,160/ih)*v.scale;
 ctx.save();try{ctx.translate(108+113/2+v.x*113/100,100+160/2+v.y*160/100);ctx.rotate(v.rotation*Math.PI/180);ctx.drawImage(img,-iw*z/2,-ih*z/2,iw*z,ih*z);}finally{ctx.restore();}
}
async function renderPreview(canvas,label,format,photo=null){
 const img=await root.sableNoirLoadTemplate(),ctx=canvas.getContext('2d');
 ctx.clearRect(0,0,canvas.width,canvas.height);
 root.sableNoirDrawTicket(ctx,img,label,0,0,canvas.width,canvas.height,format,photo);
}
root.SableLabelStyle={defaults,presets,colors,transform,template,drawProduct,renderPreview};
})(globalThis);
