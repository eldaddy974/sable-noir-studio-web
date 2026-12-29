const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
test('le nom de campagne suit le produit jusqu’à sa personnalisation',()=>{
 const nodes=new Map();
 class Element{
  constructor(){this.value='';this.style={};this.handlers={};this.dataset={};this.classList={toggle(){}};}
  set innerHTML(html){
   this.html=html;
   this.fields=[...html.matchAll(/data-field="([^"]+)"/g)].map(m=>{const n=new Element();n.dataset.field=m[1];return n;});
  }
  get innerHTML(){return this.html||'';}
  querySelectorAll(){return this.fields||[];}
  addEventListener(type,fn){this.handlers[type]=fn;}
  setAttribute(){}
  getContext(){return null;}
 }
 const get=id=>{if(!nodes.has(id))nodes.set(id,new Element());return nodes.get(id);};
 const ctx={document:{querySelectorAll:()=>[],getElementById:get},$:get,esc:String,standalone:true,
  state:{media:[],campaigns:[]},localStorage:{getItem:()=>null,setItem(){}},structuredClone,console};
 vm.createContext(ctx);
 for(const path of ['ad-render.js','ad-editor.js'])vm.runInContext(fs.readFileSync(__dirname+'/'+path,'utf8'),ctx);
 const product=()=>get('ad-fields').fields.find(n=>n.dataset.field==='product');
 product().value='Neutraderm';product().handlers.input();assert.equal(get('ad-name').value,'Neutraderm');
 get('ad-name').value='Nom personnalisé';get('ad-name').oninput();
 product().value='Mitosyl';product().handlers.input();assert.equal(get('ad-name').value,'Nom personnalisé');
 get('ad-name').value='';get('ad-name').oninput();get('ad-name').onblur();assert.equal(get('ad-name').value,'Mitosyl');
 ctx.AdEditor.reset(true);assert.equal(get('ad-duration').value,'8');assert.equal(get('ad-name').value,'');
});
