const test=require('node:test');
const assert=require('node:assert/strict');
require('./packshot.js');
require('./visual-compare.js');
require('./visual-search.js');
const png=()=>new Blob([new Uint8Array([137,80,78,71,13,10,26,10]),'pixels'],{type:'image/png'});
const original=new Blob(['original'],{type:'image/png'}),prepared=new Blob(['prepared'],{type:'image/png'});
class Element{
 constructor(tag){this.tag=tag;this.children=[];this.attrs={};this.events={};this.style={};this.naturalWidth=1000;this.naturalHeight=800;this.clientWidth=400;this.clientHeight=300;this.scrollWidth=400;this.scrollHeight=300;this.scrollLeft=0;this.scrollTop=0;this.classList={add(){},toggle(){}};}
 append(...nodes){for(const n of nodes){n.parent=this;this.children.push(n);}}
 replaceChildren(...nodes){this.children=[];this.append(...nodes);}
 setAttribute(k,v){this.attrs[k]=v;}
 removeAttribute(k){delete this.attrs[k];if(k==='src')this._src='';}
 addEventListener(k,f){this.events[k]=f;}
 querySelectorAll(selector){return walk(this).filter(n=>selector==='button'?n.tag==='button':selector==='[data-choose-visual]'&&'data-choose-visual' in n.attrs);}
 scrollIntoView(){}
 showModal(){this.open=true;}
 close(){this.open=false;this.events.close?.();}
 remove(){if(this.parent)this.parent.children=this.parent.children.filter(x=>x!==this);}
 focus(){}
 set src(v){this._src=v;queueMicrotask(()=>this.onload?.());}
 get src(){return this._src;}
 getContext(){return {drawImage(){},fillRect(){}};}
 toBlob(cb,type){cb(new Blob(['pixels'],{type:type||'image/png'}));}
}
function walk(n){return [n,...(n.children||[]).flatMap(walk)];}
const tick=()=>new Promise(r=>setImmediate(r));
function setup(){
 globalThis.document={body:new Element('body'),activeElement:new Element('button'),createElement:t=>new Element(t),createTextNode:text=>({text})};
 globalThis.Image=class extends Element{constructor(){super('img');}async decode(){}};
 globalThis.fetch=async url=>url==='/api/google-lens'?({ok:true,json:async()=>({candidates:[{title:'Produit',source:'Catalogue',sourcePage:'https://example.com/p',originalURL:'https://example.com/image.jpg',thumbnailURL:'https://example.com/thumb.jpg',token:'abc'}]})}):({ok:true,blob:async()=>png()});
 let reviews=0;globalThis.SableVisualReview={open:async()=>{reviews++;return {blob:prepared,width:1000,height:800,shadowAdded:true};}};
 return {get reviews(){return reviews;},cleanup(){delete globalThis.document;delete globalThis.Image;delete globalThis.fetch;delete globalThis.SableVisualReview;}};
}
test('choisir Lens affiche côte à côte avant tout détourage et permet le zoom commun',async()=>{
 const env=setup(),host=new Element('div'),selected=[];
 try{
  const view=SableVisualSearch.mount(host,()=>original,s=>selected.push(s),{originalLabel:'Visuel PowerPoint'});await tick();
  const byText=t=>walk(host).find(n=>n.textContent===t);
  await byText('Envoyer ce visuel à Google Lens').onclick();
  await byText('Choisir ce visuel').onclick();await tick();
  assert.equal(env.reviews,0);assert.equal(selected.length,0);
  assert.ok(byText('Visuel PowerPoint'));assert.ok(byText('Produit'));
  const zoom=byText('Zoomer côte à côte');assert.equal(zoom.disabled,false);zoom.onclick();await tick();
  const dialog=walk(document.body).find(n=>n.tag==='dialog');assert.equal(walk(dialog).filter(n=>n.tag==='img').length,2);
  walk(dialog).find(n=>n.textContent==='Fermer').onclick();
  const buttons=walk(host).filter(n=>n.textContent==='Détourer et ajouter une ombre');
  await buttons[1].onclick();assert.equal(env.reviews,1);assert.equal(selected.length,0);
  const accept=byText('Choisir ce visuel détouré');assert.equal(accept.hidden,false);await accept.onclick();assert.equal(selected[0].blob,prepared);
  assert.equal(selected[0].sourcePage,'https://example.com/p');assert.equal(selected[0].shadowAdded,true);
  view.destroy();
 }finally{env.cleanup();}
});
test('un aperçu inaccessible au téléchargement ne devient pas un PNG sélectionné',async()=>{
 const env=setup(),host=new Element('div'),selected=[];
 try{
  globalThis.Image=class extends Element{constructor(){super('img');}set src(v){this._src=v;if(this.crossOrigin)queueMicrotask(()=>this.onerror?.());else queueMicrotask(()=>this.onload?.());}get src(){return this._src;}};
  globalThis.fetch=async url=>url==='/api/google-lens'?{ok:true,json:async()=>({candidates:[{title:'Produit',originalURL:'https://example.com/image.jpg',thumbnailURL:'https://example.com/thumb.jpg',token:'abc'}]})}:{ok:false,json:async()=>({error:'Source inaccessible'})};
  const view=SableVisualSearch.mount(host,()=>original,s=>selected.push(s));await tick();
  const byText=t=>walk(host).find(n=>n.textContent===t);
  await byText('Envoyer ce visuel à Google Lens').onclick();await byText('Choisir ce visuel').onclick();
  assert.equal(selected.length,0);assert.equal(env.reviews,0);
  assert.equal(walk(host).filter(n=>n.textContent==='Détourer et ajouter une ombre')[1].disabled,true);
  assert.ok(byText('Fichier source inaccessible. Ouvrez la source et importez son image.'));
  view.destroy();
 }finally{env.cleanup();}
});
test('une miniature Lens ne sert jamais de fichier source et la taille reçue remplace la taille annoncée',async()=>{
 const env=setup(),host=new Element('div'),requests=[];
 try{
  globalThis.fetch=async url=>{
   requests.push(url);
   if(url==='/api/google-lens')return {ok:true,json:async()=>({candidates:[{
    title:'Produit',originalURL:'https://encrypted-tbn0.gstatic.com/images?q=tbn:abc',
    thumbnailURL:'https://encrypted-tbn0.gstatic.com/images?q=tbn:abc',token:'abc',width:2000,height:2000
   }]})};
   return {ok:true,blob:async()=>png()};
  };
  const input=new Blob(['unique input'],{type:'image/png'});
  const view=SableVisualSearch.mount(host,()=>input,()=>{});await tick();
  const byText=t=>walk(host).find(n=>n.textContent===t);
  await byText('Envoyer ce visuel à Google Lens').onclick();
  await byText('Choisir ce visuel').onclick();
  assert.ok(requests.some(x=>x.startsWith('/api/google-lens-image?')));
  assert.ok(byText('1000 × 800 px · '+new Intl.NumberFormat('fr-FR').format(800000)+' pixels · mesurés'));
  assert.ok(walk(host).some(n=>n.textContent?.includes('La définition est inférieure à celle annoncée')));
  view.destroy();
 }finally{env.cleanup();}
});
