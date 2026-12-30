const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
test('cutout displays elapsed time and stops on completion or error',()=>{
 class Element{
  constructor(){this.children=[];this.hidden=false;this.classes=new Set();this.classList={toggle:(c,on)=>on?this.classes.add(c):this.classes.delete(c),remove:c=>this.classes.delete(c)};}
  append(...items){this.children.push(...items);}
  setAttribute(){}
 }
 let now=1000,callback=null;
 const ctx={document:{createElement:()=>new Element()},Date:{now:()=>now},setInterval:fn=>{callback=fn;return 1;},clearInterval:()=>{callback=null;}};
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../ai-cutout.js'),'utf8'),ctx);
 const p=ctx.SableCutoutProgress.create(),[,label]=p.element.children;
 assert.equal(p.element.hidden,true);p.update({stage:'analysis',label:'Analyse du produit'});
 now=6500;callback();assert.match(label.textContent,/Analyse du produit · 5 s/);assert.doesNotMatch(label.textContent,/%/);
 p.update({stage:'complete',label:'Détourage terminé'});assert.equal(callback,null);
 assert.match(label.textContent,/terminé · 5 s/);
 p.reset();p.update({stage:'error',label:'Interrompu'});assert.equal(callback,null);p.destroy();assert.equal(p.element.hidden,true);
});
