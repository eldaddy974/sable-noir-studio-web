const test=require('node:test');
const assert=require('node:assert/strict');
require('./cutout-preview.js');
class Element{
 constructor(tag){this.tag=tag;this.children=[];this.events={};this.style={};this.clientWidth=500;this.clientHeight=400;this.scrollWidth=700;this.scrollHeight=600;this.scrollLeft=0;this.scrollTop=0;this.naturalWidth=1000;this.naturalHeight=800;}
 append(...nodes){for(const n of nodes){n.parent=this;this.children.push(n);}}
 setAttribute(k,v){this[k]=v;}
 addEventListener(k,f){this.events[k]=f;}
 removeAttribute(k){delete this[k];}
 showModal(){this.open=true;}
 close(){this.open=false;this.events.close?.();}
 remove(){if(this.parent)this.parent.children=this.parent.children.filter(x=>x!==this);}
 focus(){}
 set src(v){this._src=v;queueMicrotask(()=>this.onload?.());}
}
const walk=n=>[n,...(n.children||[]).flatMap(walk)];
const tick=()=>new Promise(r=>setImmediate(r));
test('comparaison automatique, réglage et application du dernier résultat',async()=>{
 const calls=[];globalThis.document={body:new Element('body'),activeElement:new Element('button'),createElement:t=>new Element(t)};
 globalThis.SablePackshot={processBlob:async(blob,opts)=>{calls.push(opts);return {blob:new Blob(['cutout']),previewBlob:new Blob(['preview']),bounds:{x:.2,y:.1,width:.5,height:.8},kind:'cutout',reason:'Prêt'};}};
 try{
  const promise=SableCutoutPreview.open(new Blob(['source']),{tolerance:8});await tick();
  const byText=t=>walk(document.body).find(n=>n.textContent===t),range=walk(document.body).find(n=>n.type==='range');
  assert.equal(calls[0].tolerance,8);assert.equal(calls[0].preview,true);
  range.value='0';range.oninput();range.onchange();await tick();
  assert.equal(calls.at(-1).tolerance,0);assert.equal(byText('Appliquer ce détourage').disabled,false);
  byText('+').onclick();byText('Ajuster').onclick();
  byText('Appliquer ce détourage').onclick();const out=await promise;assert.equal(out.tolerance,0);assert.equal(document.body.children.length,0);
 }finally{delete globalThis.document;delete globalThis.SablePackshot;}
});
test('un échec automatique garde la sélection désactivée',async()=>{
 globalThis.document={body:new Element('body'),createElement:t=>new Element(t)};
 globalThis.SablePackshot={processBlob:async()=>({kind:'original',reason:'Fond complexe'})};
 try{
  const p=SableCutoutPreview.open(new Blob(['source']));await tick();
  const nodes=walk(document.body);assert.equal(nodes.find(n=>n.textContent==='Appliquer ce détourage').disabled,true);
  nodes.find(n=>n.textContent==='Annuler').onclick();assert.equal(await p,null);
 }finally{delete globalThis.document;delete globalThis.SablePackshot;}
});