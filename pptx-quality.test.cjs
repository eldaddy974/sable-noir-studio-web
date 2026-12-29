const test=require('node:test');
const assert=require('node:assert/strict');
require('./pptx-quality.js');
require('./pptx-draft.js');

const original=new Blob(['original'],{type:'image/png'});
const improved=new Blob(['improved'],{type:'image/png'});
const montage=new Blob(['montage'],{type:'image/webp'});
let enhancements=0,compositions=0;
globalThis.SablePackshot={async enhanceBlob(blob){
 enhancements++;
 return {blob:improved,fromWidth:100,fromHeight:100,width:300,height:300};
}};
globalThis.SableVisualGroup={async compose(mode,items){
 compositions++;
 assert.equal(mode,'mixed');assert.equal(items.length,2);
 return montage;
}};
const doc={images:['a','b'].map(path=>({path,name:path+'.png',blob:async()=>original}))};

test('original, montage et amélioration restent séparés par diapositive',async()=>{
 const session=SablePptxQuality.createSession(doc);
 assert.equal(await session.original(1,['a']),original);
 assert.equal(await session.original(2,['a','b']),montage);
 assert.equal(await session.original(2,['a','b']),montage);
 assert.equal(compositions,1);
 assert.throws(()=>session.choose(1,['a'],'enhanced'));
 const before=enhancements;
 const both=await Promise.all([session.enhance(1,['a']),session.enhance(1,['a'])]);
 assert.equal(enhancements,before+1);
 assert.equal(both[0],both[1]);
 assert.equal(session.override(1,['a']),null);
 session.choose(1,['a'],'enhanced');
 assert.equal(session.override(1,['a']),improved);
 assert.equal(session.override(2,['a']),null);
 session.choose(1,['a'],'original');
 assert.equal(session.override(1,['a']),null);
 assert.equal(await session.original(1,['a']),original);
 assert.equal(session.busy,false);
});

test('le lot transmet la version choisie et réutilise les visuels identiques',async()=>{
 const session=SablePptxQuality.createSession(doc);
 await session.enhance(1,['a']);session.choose(1,['a'],'enhanced');
 const uploads=[];
 const result=await SablePptxDraft.processLabelBatch(doc,[
  {number:1,imagePaths:['a'],warnings:[]},
  {number:2,imagePaths:['a'],warnings:[]},
  {number:3,imagePaths:['a'],warnings:[]}
 ],{
  visualOverride:(row,paths)=>session.override(row.number,paths),
  upload:async(row,blob)=>{uploads.push(blob);return {id:String(row.number)};},
  compose:async()=>{throw Error('Composition inattendue');},
  makeLabel:(row,media)=>({media})
 });
 assert.equal(result.length,3);
 assert.equal(uploads.length,2);
 assert.ok(uploads.includes(original)&&uploads.includes(improved));
 assert.equal(result[1].media.id,result[2].media.id);
 assert.notEqual(result[0].media.id,result[1].media.id);
});

test('une image manquante produit un avertissement et conserve le brouillon',async()=>{
 const result=await SablePptxDraft.processLabelBatch(doc,[
  {number:1,imagePaths:['missing'],warnings:[]}
 ],{upload:async()=>{throw Error('Envoi inattendu');},compose:async()=>montage,makeLabel:()=>({})});
 assert.equal(result.length,1);
 assert.equal(result[0].media,null);
 assert.match(result[0].warnings[0],/Visuel non importé/);
});

test('le comparatif affiche les deux versions et permet de revenir à l’original',async()=>{
 class Element{
  constructor(tag){this.tag=tag;this.children=[];this.attributes={};}
  append(...nodes){for(const node of nodes){node.parentElement=this;this.children.push(node);}}
  replaceChildren(...nodes){this.children=[];this.append(...nodes);}
  setAttribute(k,v){this.attributes[k]=v;}
  getAttribute(k){return this[k]||this.attributes[k]||null;}
  remove(){if(this.parentElement)this.parentElement.children=this.parentElement.children.filter(n=>n!==this);}
 }
 globalThis.document={createElement:tag=>new Element(tag),createTextNode:text=>({text})};
 const walk=n=>[n,...(n.children||[]).flatMap(walk)];
 try{
  const session=SablePptxQuality.createSession(doc),host=new Element('div');
  const view=SablePptxQuality.mount(host,session,1,['a']);
  await new Promise(resolve=>setImmediate(resolve));
  const button=walk(host).find(n=>n.tag==='button'&&n.textContent==='Agrandir localement');
  assert.equal(button.disabled,false);
  await button.onclick();
  const radios=walk(host).filter(n=>n.type==='radio');
  assert.equal(radios.length,3);
  assert.equal(radios[0].checked,true);
  assert.equal(radios[1].disabled,false);
  radios[1].checked=true;radios[1].onchange();
  assert.equal(session.override(1,['a']),improved);
  radios[0].checked=true;radios[0].onchange();
  assert.equal(session.override(1,['a']),null);
  view.destroy();
  assert.equal(host.children.length,0);
 }finally{delete globalThis.document;}
});

test('les sources retrouvées restent distinctes pour deux diapositives du même visuel',async()=>{
 const session=SablePptxQuality.createSession(doc);
 const first=new Blob(['source 1'],{type:'image/jpeg'}),second=new Blob(['source 2'],{type:'image/jpeg'});
 session.selectSource(1,['a'],{blob:first,title:'Source 1',sourcePage:'https://example.com/1'});
 session.selectSource(2,['a'],{blob:second,title:'Source 2',sourcePage:'https://example.com/2'});
 assert.equal(session.sourceInfo(1,['a']).title,'Source 1');
 const sent=[];
 await SablePptxDraft.processLabelBatch(doc,[
  {number:1,imagePaths:['a'],warnings:[]},{number:2,imagePaths:['a'],warnings:[]}
 ],{visualOverride:(row,paths)=>session.override(row.number,paths),upload:async(row,blob)=>{sent.push(blob);return {id:String(row.number)};},compose:async()=>montage,makeLabel:()=>({})});
 assert.equal(sent.length,2);assert.ok(sent.includes(first)&&sent.includes(second));
 session.choose(1,['a'],'original');
 assert.equal(session.sourceInfo(1,['a']),null);
});


test('le PNG préparé est sélectionné pour la bonne diapositive et peut être annulé',async()=>{
 class Element{
  constructor(tag){this.tag=tag;this.children=[];this.attributes={};this.classList={add(){}};}
  append(...nodes){for(const node of nodes){node.parentElement=this;this.children.push(node);}}
  replaceChildren(...nodes){this.children=[];this.append(...nodes);}
  setAttribute(k,v){this.attributes[k]=v;}
  getAttribute(k){return this[k]||this.attributes[k]||null;}
  remove(){if(this.parentElement)this.parentElement.children=this.parentElement.children.filter(n=>n!==this);}
 }
 globalThis.document={createElement:tag=>new Element(tag),createTextNode:text=>({text})};
 const prepared=new Blob(['transparent PNG'],{type:'image/png'});
 let next={blob:prepared,width:1200,height:900,shadowAdded:true};
 globalThis.SableVisualReview={open:async()=>next};
 const walk=n=>[n,...(n.children||[]).flatMap(walk)];
 try{
  const session=SablePptxQuality.createSession(doc),host=new Element('div');
  const view=SablePptxQuality.mount(host,session,2,['a']);await new Promise(r=>setImmediate(r));
  const prepare=walk(host).find(n=>n.textContent==='Zoomer, détourer et ajouter une ombre');
  assert.equal(prepare.disabled,false);await prepare.onclick();
  assert.equal(session.override(2,['a']),prepared);assert.equal(session.override(1,['a']),null);
  next=null;await prepare.onclick();assert.equal(session.override(2,['a']),prepared);
  const sent=[];
  await SablePptxDraft.processLabelBatch(doc,[{number:2,imagePaths:['a'],warnings:[]}],{
   visualOverride:(row,paths)=>session.override(row.number,paths),upload:async(row,blob)=>{sent.push(blob);return {id:'x'};},
   compose:async()=>montage,makeLabel:()=>({})
  });
  assert.equal(sent[0],prepared);
  view.destroy();
 }finally{delete globalThis.document;delete globalThis.SableVisualReview;}
});
