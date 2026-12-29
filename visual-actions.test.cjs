const test=require('node:test');
const assert=require('node:assert/strict');
require('./visual-compare.js');
require('./visual-search.js');
class Element{
 constructor(tag){this.tag=tag;this.children=[];this.style={};this.attrs={};}
 setAttribute(k,v){this.attrs[k]=v;}
 append(...nodes){for(const n of nodes){n.remove();n.parent=this;this.children.push(n);}}
 after(n){if(!this.parent)return;n.remove();n.parent=this.parent;this.parent.children.splice(this.parent.children.indexOf(this)+1,0,n);}
 remove(){if(this.parent)this.parent.children=this.parent.children.filter(x=>x!==this);this.parent=null;}
}
test('les actions restent au-dessus des résultats et sont restaurées à la fermeture',()=>{
 const previous=globalThis.document;
 globalThis.document={createElement:tag=>new Element(tag)};
 try{
  const root=new Element('div'),host=new Element('div'),actions=new Element('div');root.append(host,actions);
  const view=SableVisualSearch.mount(host,()=>null,()=>{},{actions});
  const panel=host.children[0],index=panel.children.indexOf(actions);
  assert.ok(index>0);assert.ok(index<panel.children.findIndex(x=>x.className==='visual-search-results'));
  view.destroy();assert.deepEqual(root.children,[host,actions]);assert.equal(host.children.length,0);
 }finally{globalThis.document=previous;}
});
