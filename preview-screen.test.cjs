const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync(__dirname+'/preview-screen.js','utf8');
function fixture(native=false){
 class Events{
  constructor(){this.listeners=new Map();}
  addEventListener(type,fn){if(!this.listeners.has(type))this.listeners.set(type,new Set());this.listeners.get(type).add(fn);}
  removeEventListener(type,fn){this.listeners.get(type)?.delete(fn);}
  emit(type,event={}){for(const fn of [...(this.listeners.get(type)||[])])fn(event);}
 }
 class Element extends Events{
  constructor(tag){super();this.tagName=tag.toUpperCase();this.children=[];this.style={overflow:''};this.inert=false;}
  setAttribute(k,v){this[k]=v;}
  append(...nodes){for(const node of nodes){node.parent=this;this.children.push(node);}}
  remove(){if(this.parent)this.parent.children=this.parent.children.filter(x=>x!==this);}
  focus(){doc.activeElement=this;}
  requestFullscreen(){if(native){doc.fullscreenElement=this;doc.emit('fullscreenchange');return Promise.resolve();}return Promise.reject(Error('Unavailable'));}
 }
 const doc=new Events();doc.body=new Element('body');
 doc.createElement=tag=>new Element(tag);
 doc.exitFullscreen=()=>{doc.fullscreenElement=null;doc.emit('fullscreenchange');return Promise.resolve();};
 const button=new Element('button');doc.body.append(button);button.focus();
 const ctx={document:doc};vm.runInNewContext(source,ctx);
 return {doc,button,screen:ctx.SablePreviewScreen};
}
test('la touche Échap ferme le plein écran et restaure le formulaire',()=>{
 const {doc,button,screen}=fixture(true);let closed=0,painted=0;
 const handle=screen.open(()=>painted++,()=>closed++);
 assert.equal(doc.body.children.length,2);assert.equal(button.inert,true);
 assert.ok(doc.fullscreenElement);handle.update();assert.equal(painted,2);
 let prevented=false;
 doc.emit('keydown',{key:'Escape',preventDefault(){prevented=true;},stopPropagation(){}});
 assert.equal(prevented,true);assert.equal(closed,1);assert.equal(button.inert,false);
 assert.equal(doc.activeElement,button);assert.equal(doc.body.children.length,1);
 handle.close();assert.equal(closed,1);
});
test('la sortie native et le bouton ferment aussi la vue de secours',()=>{
 const native=fixture(true);let closed=0;
 native.screen.open(()=>{},()=>closed++);native.doc.exitFullscreen();assert.equal(closed,1);
 const fallback=fixture(false);fallback.screen.open(()=>{},()=>closed++);
 fallback.doc.body.children[1].children[1].onclick();
 assert.equal(closed,2);assert.equal(fallback.doc.body.children.length,1);
});
test('Échap dans le lecteur intégré ferme l’aperçu',()=>{
 const {doc,screen}=fixture();const frameDoc={addEventListener(type,fn){this[type]=fn;}};
 screen.open(()=>{});
 const overlay=doc.body.children[1];
 overlay.emit('load',{target:{tagName:'IFRAME',contentDocument:frameDoc}});
 frameDoc.keydown({key:'Escape',preventDefault(){},stopPropagation(){}});
 assert.equal(doc.body.children.length,1);
});

test('les flèches pilotent la playlist intégrée et Tab parcourt ses commandes',()=>{
 const {doc,screen}=fixture();let moves=[];
 const controls=Object.fromEntries(['preview-previous','preview-next','preview-pause'].map(id=>[id,{disabled:false,click(){moves.push(id);},focus(){frameDoc.activeElement=this;}}]));
 const frameDoc={getElementById:id=>controls[id],addEventListener(type,fn){this[type]=fn;},removeEventListener(type){delete this[type];}};
 const handle=screen.open(()=>{},()=>{},{playlist:true}),overlay=doc.body.children[1];
 overlay.emit('load',{target:{tagName:'IFRAME',contentDocument:frameDoc}});
 const key=(key,shiftKey=false)=>({key,shiftKey,preventDefault(){},stopPropagation(){}});
 doc.emit('keydown',key('ArrowLeft'));frameDoc.keydown(key('ArrowRight'));
 assert.deepEqual(moves,['preview-previous','preview-next']);
 doc.emit('keydown',key('Tab'));assert.equal(frameDoc.activeElement,controls['preview-previous']);
 frameDoc.keydown(key('Tab',true));assert.equal(doc.activeElement,overlay.children[1]);
 handle.close();assert.equal(frameDoc.keydown,undefined);
});
