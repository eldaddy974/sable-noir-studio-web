const test=require('node:test');
const assert=require('node:assert/strict');
require('./visual-review.js');
const original=new Blob(['original'],{type:'image/png'});
const cutout=new Blob(['cutout'],{type:'image/png'});
class Element{
 constructor(tag){this.tag=tag;this.children=[];this.attrs={};this.events={};this.style={};this.open=false;this.clientWidth=600;this.clientHeight=350;this.naturalWidth=1000;this.naturalHeight=800;this.classList={toggle(){},add(){}};}
 append(...nodes){for(const n of nodes){n.parent=this;this.children.push(n);}}
 replaceChildren(...nodes){this.children=[];this.append(...nodes);}
 setAttribute(k,v){this.attrs[k]=v;}
 addEventListener(k,f){this.events[k]=f;}
 showModal(){this.open=true;}
 close(){this.open=false;this.events.close?.();}
 remove(){if(this.parent)this.parent.children=this.parent.children.filter(x=>x!==this);}
 focus(){}
 getBoundingClientRect(){return {left:0,top:0,width:500,height:400};}
 set src(v){this._src=v;queueMicrotask(()=>this.onload?.());}
 get src(){return this._src;}
}
class ImageMock extends Element{constructor(){super('img');}async decode(){}}
const tick=()=>new Promise(r=>setImmediate(r));
const walk=n=>[n,...(n.children||[]).flatMap(walk)];
function setup(process){
 globalThis.document={body:new Element('body'),activeElement:new Element('button'),createElement:t=>new Element(t),createElementNS:(_,t)=>new Element(t),createTextNode:text=>({text})};
 globalThis.Image=ImageMock;globalThis.SablePackshot={processBlob:process};
 return ()=>{delete globalThis.document;delete globalThis.Image;delete globalThis.SablePackshot;};
}
test('zoom, choix du fond et ombre sont appliqués au PNG sélectionné',async()=>{
 const calls=[],cleanup=setup(async(blob,options)=>{calls.push(options);return {blob:cutout,kind:'cutout',shadowAdded:options.shadow,reason:'PNG prêt'};});
 try{
  const promise=SableVisualReview.open(original,{title:'Produit'});await tick();
  const nodes=walk(document.body),byText=t=>nodes.find(n=>n.textContent===t),image=nodes.find(n=>n.tag==='img');
  assert.equal(calls[0].shadow,true);assert.equal(calls[0].maxDimension,2400);
  byText('+').onclick();assert.match(image.style.width,/px$/);
  byText('Choisir le fond').onclick();image.onclick({clientX:250,clientY:100});await tick();
  assert.deepEqual(calls[1].sample,{x:.5,y:.25});
  const shadow=nodes.find(n=>n.type==='checkbox');shadow.checked=false;shadow.onchange();await tick();
  assert.equal(calls[2].shadow,false);
  byText('Utiliser le PNG détouré').onclick();const result=await promise;
  assert.equal(result.blob,cutout);assert.equal(result.shadowAdded,false);assert.equal(document.body.children.length,0);
 }finally{cleanup();}
});
test('annuler ne sélectionne aucun fichier et permet de rouvrir',async()=>{
 const cleanup=setup(async()=>({blob:cutout,kind:'original',reason:'Fond complexe'}));
 try{
  const promise=SableVisualReview.open(original);await tick();
  const nodes=walk(document.body);assert.ok(nodes.find(n=>n.textContent==='Utiliser le PNG détouré').disabled);
  nodes.find(n=>n.textContent==='Annuler').onclick();assert.equal(await promise,null);
  const next=SableVisualReview.open(original);await tick();
  walk(document.body).find(n=>n.textContent==='Utiliser l’original').onclick();
  assert.equal((await next).blob,original);
 }finally{cleanup();}
});

test('le tracé manuel transmet les points et montre le résultat avant sélection',async()=>{
 const calls=[],cleanup=setup(async(blob,options)=>{calls.push(options);return {blob:cutout,kind:'cutout',shadowAdded:true,reason:'PNG prêt'};});
 try{
  const promise=SableVisualReview.open(original,{manual:true,preview:true});await tick();
  const byText=t=>walk(document.body).find(n=>n.textContent===t),image=walk(document.body).find(n=>n.tag==='img');
  assert.equal(calls.length,0);
  image.onclick({clientX:50,clientY:40});image.onclick({clientX:450,clientY:40});image.onclick({clientX:250,clientY:350});
  byText('Terminer le contour').onclick();await tick();
  assert.equal(calls[0].polygon.length,3);assert.equal(calls[0].shadow,true);
  byText('Afficher le détourage dans le comparatif').onclick();assert.equal((await promise).blob,cutout);
 }finally{cleanup();}
});
