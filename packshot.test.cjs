const test=require('node:test');
const assert=require('node:assert/strict');
require('./packshot.js');
const {cutoutPixels,polygonPixels}=globalThis.SablePackshot;
function image(w,h,bg){const a=new Uint8ClampedArray(w*h*4);for(let i=0;i<w*h;i++)a.set([...bg,255],i*4);return a;}
function pixel(a,w,x,y,c){a.set(c,(y*w+x)*4);}
test('tolérance nulle conservée et texte intérieur intact',()=>{
 const w=30,h=30,a=image(w,h,[255,255,255]);
 for(let y=8;y<22;y++)for(let x=8;x<22;x++)pixel(a,w,x,y,[20,30,40,255]);
 pixel(a,w,14,14,[255,255,255,255]);pixel(a,w,0,0,[250,250,250,255]);
 const r=cutoutPixels(a,w,h,{tolerance:0});
 assert.equal(r.kind,'cutout');assert.equal(r.data[3],255);assert.equal(r.data[(1*w+1)*4+3],0);
 assert.equal(r.data[(14*w+14)*4+3],255);
});
test('fond uni coloré détecté automatiquement',()=>{
 const w=30,h=30,a=image(w,h,[35,110,175]);
 for(let y=8;y<22;y++)for(let x=8;x<22;x++)pixel(a,w,x,y,[240,60,30,255]);
 const r=cutoutPixels(a,w,h,{tolerance:8});
 assert.equal(r.kind,'cutout');assert.equal(r.data[3],0);assert.equal(r.data[(12*w+12)*4+3],255);
});
test('contour manuel conserve les écritures blanches et enlève le fond',()=>{
 const w=20,h=20,a=image(w,h,[255,255,255]);
 pixel(a,w,10,10,[255,255,255,255]);
 const r=polygonPixels(a,w,h,[{x:.25,y:.25},{x:.75,y:.25},{x:.75,y:.75},{x:.25,y:.75}]);
 assert.equal(r.kind,'cutout');assert.equal(r.data[3],0);assert.equal(r.data[(10*w+10)*4+3],255);
 assert.equal(polygonPixels(a,w,h,[]).kind,'original');
});
test('fond complexe ne produit pas un faux détourage',()=>{
 const w=30,h=30,a=image(w,h,[0,0,0]);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++)pixel(a,w,x,y,[(x*31+y*11)%256,(x*17+y*29)%256,(x*7+y*41)%256,255]);
 assert.equal(cutoutPixels(a,w,h,{tolerance:8}).kind,'original');
});
