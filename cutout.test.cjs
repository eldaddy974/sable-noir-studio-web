const test=require('node:test');
const assert=require('node:assert/strict');
require('./packshot.js');
const {cutoutPixels,closeBoundary,polygonPixels}=globalThis.SablePackshot;
function image(w,h,rgb){const a=new Uint8ClampedArray(w*h*4);for(let i=0;i<w*h;i++)a.set([...rgb,255],i*4);return a;}
function pixel(a,w,x,y,rgb){a.set([...rgb,255],(y*w+x)*4);}
const alpha=(a,w,x,y)=>a[(y*w+x)*4+3];
test('le fond extérieur est retiré et les lettres blanches restent opaques',()=>{
 const w=60,h=60,a=image(w,h,[255,255,255]);
 for(let y=10;y<=49;y++)for(let x=10;x<=49;x++)pixel(a,w,x,y,[205,130,40]);
 for(let y=22;y<38;y++)for(let x=15;x<45;x++)pixel(a,w,x,y,[255,255,255]);
 const out=cutoutPixels(a,w,h,{tolerance:36});
 assert.equal(out.kind,'cutout');assert.equal(alpha(out.data,w,0,0),0);assert.equal(alpha(out.data,w,30,30),255);
});
test('une petite interruption du bord ne laisse pas fuir le détourage dans le produit',()=>{
 const w=40,h=40,a=image(w,h,[255,255,255]);
 for(let k=8;k<=31;k++){
  pixel(a,w,k,8,[60,60,60]);pixel(a,w,k,31,[60,60,60]);
  pixel(a,w,8,k,[60,60,60]);pixel(a,w,31,k,[60,60,60]);
 }
 pixel(a,w,20,8,[255,255,255]);
 const out=cutoutPixels(a,w,h,{tolerance:36});
 assert.equal(out.kind,'cutout');assert.equal(alpha(out.data,w,20,20),255);assert.equal(alpha(out.data,w,0,0),0);
});
test('tolérance nulle et fond coloré',()=>{
 const w=30,h=30,a=image(w,h,[35,110,175]);
 for(let y=8;y<22;y++)for(let x=8;x<22;x++)pixel(a,w,x,y,[240,60,30]);
 const out=cutoutPixels(a,w,h,{tolerance:0});
 assert.equal(out.kind,'cutout');assert.equal(alpha(out.data,w,0,0),0);assert.equal(alpha(out.data,w,12,12),255);
});
test('un contour manuel garde les pixels originaux à l’intérieur',()=>{
 const a=image(20,20,[255,255,255]),out=polygonPixels(a,20,20,[{x:.25,y:.25},{x:.75,y:.25},{x:.75,y:.75},{x:.25,y:.75}]);
 assert.equal(alpha(out.data,20,0,0),0);assert.equal(alpha(out.data,20,10,10),255);
});
test('un fond uniforme seul ne devient pas un produit',()=>{
 assert.equal(cutoutPixels(image(30,30,[255,255,255]),30,30,{tolerance:36}).kind,'original');
});
test('la fermeture relie une interruption de bord',()=>{
 const a=new Uint8Array(100);for(let x=2;x<8;x++)a[5*10+x]=1;a[55]=0;
 assert.equal(closeBoundary(a,10,10,1)[55],1);
});