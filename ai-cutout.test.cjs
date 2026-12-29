const test=require('node:test');
const assert=require('node:assert/strict');
require('./packshot.js');
const {aiMaskPixels}=globalThis.SablePackshot;
function photo(w,h){
 const data=new Uint8ClampedArray(w*h*4);
 for(let i=0;i<w*h;i++)data.set([245,245,245,255],i*4);
 return data;
}
test('le masque IA conserve les détails blancs à l’intérieur du produit',()=>{
 const w=30,h=30,data=photo(w,h),mask={width:3,height:3,data:new Uint8Array([0,0,0,0,255,0,0,0,0])};
 data.set([255,255,255,255],(15*w+15)*4);
 const out=aiMaskPixels(data,w,h,mask,36);
 assert.equal(out.kind,'cutout');
 assert.equal(out.data[(15*w+15)*4+3],255);
 assert.equal(out.data[3],0);
 assert.deepEqual(Array.from(out.data.slice((15*w+15)*4,(15*w+15)*4+3)),[255,255,255]);
});
test('un masque vide ou invalide conserve l’original',()=>{
 const data=photo(20,20);
 for(const mask of [null,{width:2,height:2,data:new Uint8Array(3)},{width:2,height:2,data:new Uint8Array(4)}]){
  assert.equal(aiMaskPixels(data,20,20,mask).kind,'original');
 }
});
test('le réglage de tolérance agit sur les contours et respecte la transparence',()=>{
 const data=photo(30,30);data[4*15+3]=0;
 const mask={width:3,height:3,data:new Uint8Array([0,0,0,0,255,0,0,0,0])};
 const low=aiMaskPixels(data,30,30,mask,0),high=aiMaskPixels(data,30,30,mask,95);
 assert.equal(low.kind,'cutout');assert.equal(high.kind,'cutout');
 assert.equal(low.data[4*15+3],0);
 assert.ok(low.data.filter((_,i)=>i%4===3).length>0);
 let a=0,b=0;for(let i=3;i<data.length;i+=4){a+=low.data[i];b+=high.data[i];}assert.ok(a>b);
});
