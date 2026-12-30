const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
test('progress reports download bytes, estimated analysis, completion and errors',()=>{
 class Element{
  constructor(tag){this.tag=tag;this.children=[];this.value=0;this.hidden=false;this.classList={toggle(){}};}
  append(...items){this.children.push(...items);}
  setAttribute(){}
 }
 let interval=0;
 const ctx={document:{createElement:tag=>new Element(tag)},setInterval:()=>++interval,clearInterval(){}};
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../ai-cutout.js'),'utf8'),ctx);
 const p=ctx.SableCutoutProgress.create(),[bar,label]=p.element.children;
 assert.equal(p.element.hidden,true);
 p.update({stage:'download',label:'Chargement',loaded:50,total:100});
 assert.match(label.textContent,/50 % des fichiers/);assert.ok(bar.value>0&&bar.value<75);
 p.update({stage:'analysis',label:'Analyse'});assert.equal(bar.value,75);assert.match(label.textContent,/estimés/);
 p.update({stage:'error',label:'Interrompu'});assert.equal(bar.value,75);assert.match(label.textContent,/Interrompu/);
 p.reset();p.update({stage:'complete',label:'Terminé'});assert.equal(bar.value,100);
 p.destroy();assert.equal(p.element.hidden,true);
});
