/* Run with node --test tests/pptx-layout.test.cjs. */
const test=require('node:test'),assert=require('node:assert/strict');
require('../pptx-layout.js');const L=globalThis.SablePptxLayout;
function image(width,height){return {width,height,data:new Uint8ClampedArray(width*height*4)};}
function art(w,h,seed){
 const im=image(w,h);let s=seed;
 function rand(){s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;}
 function rect(x,y,r,b,c){for(let j=y;j<b;j++)for(let i=x;i<r;i++){if(i<0||j<0||i>=w||j>=h)continue;const k=(j*w+i)*4;im.data.set([...c,255],k);}}
 rect(12,12,w-12,h-12,[224,221,210]);
 for(let i=0;i<200;i++){const x=18+Math.floor(rand()*(w-48)),y=18+Math.floor(rand()*(h-48)),v=Math.floor(rand()*200);rect(x,y,x+3+Math.floor(rand()*19),y+3+Math.floor(rand()*16),[v,(v+seed*3)%256,(v+seed*7)%256]);}
 return im;
}
function paste(dst,src,m){
 const inv=L.inverse(m);for(let y=0;y<dst.height;y++)for(let x=0;x<dst.width;x++){
  const p=L.point(inv,x,y),sx=Math.round(p.x),sy=Math.round(p.y);
  if(sx<0||sy<0||sx>=src.width||sy>=src.height)continue;
  const k=(sy*src.width+sx)*4;if(src.data[k+3])dst.data.set(src.data.subarray(k,k+4),(y*dst.width+x)*4);
 }
}
test('PowerPoint transforms preserve rotation, flips and inverse',()=>{
 const m=L.unitTransform(10,20,80,40,30,true,false),inv=L.inverse(m);
 const p=L.point(m,.25,.75),q=L.point(inv,p.x,p.y);
 assert.ok(Math.abs(q.x-.25)<1e-8&&Math.abs(q.y-.75)<1e-8);
});
test('recognizes two rotated and overlapping source photos',()=>{
 const a=art(220,280,17),b=art(210,260,43),ref=image(520,440);
 const ma=L.mul(L.unitTransform(48,55,176,224,10),[1/a.width,0,0,1/a.height,0,0]);
 const mb=L.mul(L.unitTransform(190,105,168,208,-8),[1/b.width,0,0,1/b.height,0,0]);
 paste(ref,a,ma);paste(ref,b,mb);
 const rf=L.features(ref),fa=L.register(L.features(a),rf),fb=L.register(L.features(b),rf);
 assert.ok(fa&&fb);assert.ok(fa.inliers>=10&&fb.inliers>=10);
 const ca=L.point(fa.matrix,a.width/2,a.height/2),cb=L.point(fb.matrix,b.width/2,b.height/2);
 const ea=L.point(ma,a.width/2,a.height/2),eb=L.point(mb,b.width/2,b.height/2);
 assert.ok(Math.hypot(ca.x-ea.x,ca.y-ea.y)<5);
 assert.ok(Math.hypot(cb.x-eb.x,cb.y-eb.y)<5);
 const order=L.layerOrder([{pixels:a,matrix:ma},{pixels:b,matrix:mb}],ref);
 assert.deepEqual(order.order,[0,1]);
});
