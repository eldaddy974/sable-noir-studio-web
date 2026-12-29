const test=require('node:test');
const assert=require('node:assert/strict');
require('./visual-search.js');
const {sortCandidates,pixelCount}=globalThis.SableVisualSearch;

test('le tri utilise le nombre total de pixels et place les dimensions inconnues à la fin',()=>{
 const rows=[{title:'large',width:2000,height:100},{title:'carré',width:800,height:800},{title:'inconnu'},{title:'égal',width:640,height:1000}];
 assert.equal(pixelCount(rows[0]),200000);
 assert.deepEqual(sortCandidates(rows).map(c=>c.title),['carré','égal','large','inconnu']);
 assert.deepEqual(sortCandidates(rows,'pixels-asc').map(c=>c.title),['large','carré','égal','inconnu']);
 assert.deepEqual(sortCandidates(rows,'relevance'),rows);
 assert.equal(pixelCount({width:-1,height:100}),0);
 assert.equal(pixelCount({width:20001,height:100}),0);
});

class Element {
 constructor(tag){this.tag=tag;this.children=[];this.attrs={};this.style={};}
 append(...nodes){for(const n of nodes){n.parent=this;this.children.push(n);}}
 replaceChildren(...nodes){this.children=[];this.append(...nodes);}
 setAttribute(k,v){this.attrs[k]=v;}
 querySelectorAll(){return [];}
 getContext(){return {fillRect(){},drawImage(){}};}
 toBlob(cb,type){cb(new Blob(['pixels'],{type}));}
 remove(){}
}
const walk=n=>[n,...n.children.flatMap(walk)];
const tick=()=>new Promise(r=>setImmediate(r));
test('les dimensions manquantes sont mesurées sans ouvrir le comparatif et le tri reste modifiable',async()=>{
 const original=new Blob(['image'],{type:'image/png'});
 globalThis.document={activeElement:null,createElement:t=>new Element(t)};
 globalThis.Image=class{
  constructor(){this.naturalWidth=1400;this.naturalHeight=1000;}
  set src(v){queueMicrotask(()=>this.onload?.());}
 };
 globalThis.fetch=async()=>({ok:true,json:async()=>({candidates:[
  {title:'Petit',width:300,height:300},
  {title:'Mesuré',originalURL:'https://example.com/image.jpg'},
  {title:'Moyen',width:800,height:800}
 ]})});
 const host=new Element('div');
 try{
  const view=SableVisualSearch.mount(host,()=>original,()=>{throw Error('Sélection inattendue');});
  const byText=t=>walk(host).find(n=>n.textContent===t);
  await byText('Envoyer ce visuel à Google Lens').onclick();await tick();
  const cards=()=>walk(host).filter(n=>n.className==='visual-search-card').map(n=>n.children.find(x=>x.tag==='strong').textContent);
  assert.deepEqual(cards(),['Mesuré','Moyen','Petit']);
  assert.ok(byText('1400 × 1000 px · '+new Intl.NumberFormat('fr-FR').format(1400000)+' pixels · mesurés'));
  const sort=walk(host).find(n=>n.tag==='select');sort.value='pixels-asc';sort.onchange();
  assert.deepEqual(cards(),['Petit','Moyen','Mesuré']);
  sort.value='relevance';sort.onchange();assert.deepEqual(cards(),['Petit','Mesuré','Moyen']);
  view.destroy();
 }finally{delete globalThis.document;delete globalThis.Image;delete globalThis.fetch;}
});
