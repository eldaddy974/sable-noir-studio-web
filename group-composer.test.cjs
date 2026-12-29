const test=require('node:test');
const assert=require('node:assert/strict');
require('./group-composer.js');
const {layeredLayout,layerRect,hitTest,zipPngs,crc32,open}=globalThis.SableGroupComposer;
test('trois produits gardent leurs proportions et se chevauchent',()=>{
 const sizes=[{width:200,height:600},{width:250,height:600},{width:200,height:600}],p=layeredLayout(sizes,.28);
 assert.equal(p.length,3);
 for(let i=0;i<p.length;i++){
  assert.ok(Math.abs((p[i].w*1600)/(p[i].h*1200)-sizes[i].width/sizes[i].height)<1e-8);
  const r=layerRect(p[i]);assert.ok(r.x>=0&&r.y>=0&&r.x+r.w<=1&&r.y+r.h<=1);
 }
 const a=layerRect(p[0]),b=layerRect(p[1]);assert.ok(a.x+a.w>b.x);
 const flat=layeredLayout(sizes,0);assert.ok(Math.abs(flat[0].x+flat[0].w/2-(flat[1].x-flat[1].w/2))<1e-8);
});
test('les calques restent dans le cadre et le premier plan est sélectionné',()=>{
 const pose={x:.5,y:.5,w:.6,h:.7},a={pose,image:{}},b={pose,image:{}};
 const r=layerRect(pose,2);assert.ok(r.x>=0&&r.y>=0&&r.x+r.w<=1&&r.y+r.h<=1);
 assert.equal(hitTest([a,b],.5,.5),b);assert.equal(hitTest([a,b],0,0),null);
});
test('ZIP contient des fichiers séparés valides',async()=>{
 const bytes=new TextEncoder().encode('123456789');assert.equal(crc32(bytes),0xcbf43926);
 const zip=await zipPngs([{name:'Freesens bébé',blob:new Blob([bytes],{type:'image/png'})},{name:'Deux',blob:new Blob(['abc'],{type:'image/png'})}]);
 const b=new Uint8Array(await zip.arrayBuffer()),d=new DataView(b.buffer),end=b.length-22;
 assert.equal(d.getUint32(0,true),0x04034b50);assert.equal(d.getUint32(end,true),0x06054b50);assert.equal(d.getUint16(end+10,true),2);
 assert.equal(d.getUint32(14,true),0xcbf43926);
 const text=new TextDecoder().decode(b);assert.ok(text.includes('01-Freesens-bebe.png'));assert.ok(text.includes('02-Deux.png'));
});
class Element{
 constructor(tag){this.tag=tag;this.children=[];this.events={};this.style={};this.value='';this.clientWidth=500;this.clientHeight=400;}
 append(...nodes){for(const n of nodes){n.parent=this;this.children.push(n);}}
 insertBefore(n,b){n.parent=this;this.children.splice(this.children.indexOf(b),0,n);}
 replaceChildren(...n){this.children=[];this.append(...n);}
 setAttribute(k,v){this[k]=v;}
 addEventListener(k,f){this.events[k]=f;}
 showModal(){this.open=true;}
 close(){this.open=false;this.events.close?.();}
 remove(){if(this.parent)this.parent.children=this.parent.children.filter(x=>x!==this);}
 focus(){}
 getContext(){return {clearRect(){},save(){},restore(){},drawImage(){},strokeRect(){},setLineDash(){}};}
 toBlob(cb,type){cb(new Blob(['png'],{type}));}
}
const walk=n=>[n,...(n.children||[]).flatMap(walk)],tick=()=>new Promise(r=>setTimeout(r,15));
test('éditeur importe trois images et valide un montage',async()=>{
 globalThis.document={body:new Element('body'),activeElement:new Element('button'),createElement:t=>new Element(t),createTextNode:t=>({text:t})};
 globalThis.Image=class{constructor(){this.naturalWidth=200;this.naturalHeight=600;}async decode(){}};
 globalThis.requestAnimationFrame=f=>setTimeout(f,0);globalThis.cancelAnimationFrame=clearTimeout;
 globalThis.SablePackshot={normalizeImage:async blob=>({blob}),processBlob:async blob=>({blob,kind:'cutout'})};
 try{
  const promise=open({title:'Lot de 3'}),nodes=()=>walk(document.body);
  const input=nodes().find(n=>n.type==='file'&&n.multiple);
  input.files=[1,2,3].map(()=>new Blob(['png'],{type:'image/png'}));await input.onchange();await tick();
  const apply=nodes().find(n=>n.textContent==='Utiliser ce montage');assert.equal(apply.disabled,false);
  await apply.onclick();const result=await promise;assert.equal(result.visualSources.length,3);assert.equal(result.blob.type,'image/png');
  const again=open({draft:result.compositionDraft,overlap:result.compositionOverlap,shadow:result.compositionShadow});await tick();
  const duplicate=nodes().find(n=>n.textContent==='Dupliquer le produit sélectionné');assert.equal(duplicate.disabled,false);duplicate.onclick();
  const second=nodes().find(n=>n.textContent==='Utiliser ce montage');await second.onclick();assert.equal((await again).visualSources.length,4);
 }finally{delete globalThis.document;delete globalThis.Image;delete globalThis.requestAnimationFrame;delete globalThis.cancelAnimationFrame;delete globalThis.SablePackshot;}
});
