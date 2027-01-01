const test=require('node:test');
const assert=require('node:assert/strict');
require('../ad-render.js');
require('../product-layers.js');
const A=globalThis.SableAd,L=globalThis.SableProductLayers;

test('chaque produit conserve son cadrage après validation',()=>{
 const ad=A.defaults('ote2','price');ad.fields={product:'Lot',price:'12,99'};
 ad.visualLayers=[
  {mediaId:'jaune',frame:{x:.22,y:.5,w:.18,h:.72,rotation:-15,shadow:true}},
  {mediaId:'vert',frame:{x:.52,y:.45,w:.16,h:.65,rotation:25}},
  {mediaId:'violet',frame:{x:.8,y:.5,w:.17,h:.68,rotation:0}}
 ];
 const out=A.sanitize(ad);
 assert.equal(out.visualLayers.length,3);
 assert.deepEqual(out.visualLayers.map(l=>l.frame.rotation),[-15,25,0]);
 assert.equal(out.visualLayers[0].frame.shadow,true);
 assert.deepEqual(A.sanitize(out).visualLayers,out.visualLayers);
});

test('les cadrages invalides sont bornés et le nombre de produits limité',()=>{
 const out=A.normalizeVisualLayers(Array.from({length:15},(_,i)=>({mediaId:'p'+i,frame:{x:999,y:-999,w:0,h:8,rotation:400}})));
 assert.equal(out.length,12);
 assert.deepEqual(out[0].frame,{x:1.5,y:-.5,w:.025,h:1.5,rotation:180,shadow:false});
 assert.equal(A.normalizeVisualLayers([{mediaId:'../secret'}]).length,0);
});

test('les lots de douze produits ont des positions indépendantes',()=>{
 const frames=L.arrange(Array.from({length:12},()=>({width:100,height:250})));
 assert.equal(new Set(frames.map(f=>f.x+','+f.y)).size,12);
 assert.ok(frames.every(f=>f.w>0&&f.h>0));
});

test('une image répétée est téléversée une seule fois',async()=>{
 const blob=new Blob(['test']),frame={x:.5,y:.5,w:.2,h:.5,rotation:0};
 let count=0;const out=await L.materialize([{blob,frame},{blob,frame:{...frame,x:.7}}],async()=>{count++;return 'source';});
 assert.equal(count,1);assert.equal(out[1].frame.x,.7);
});

test('chaque coin peut agrandir et orienter autour du centre',()=>{
 const frame={x:.5,y:.5,w:.2,h:.6,rotation:10},g={cx:100,cy:100};
 for(const [x,y] of [[-20,-60],[20,-60],[20,60],[-20,60]]){
  const angle=.3,k=1.2,end={x:100+k*(x*Math.cos(angle)-y*Math.sin(angle)),y:100+k*(x*Math.sin(angle)+y*Math.cos(angle))};
  const out=L.cornerTransform(frame,g,{x:100+x,y:100+y},end);
  assert.ok(Math.abs(out.w-.24)<1e-8);
  assert.ok(Math.abs(out.rotation-(10+angle*180/Math.PI))<1e-8);
  assert.equal(out.x,frame.x);
 }
});
