const test=require('node:test');
const assert=require('node:assert/strict');
require('../ad-render.js');
require('../studio-import-workspace.js');
const {problems}=globalThis.SableImportWorkspace;
const ote=(fields={})=>({ad:{capacityUnit:'L',fields:{product:'Produit',price:'12€99',oldPrice:'',capacity:'1 L',...fields}}});
const yellow=(fields={})=>({fields:{name:'Produit',price:'12€99',old:'',quantity:'1',unit:'L',...fields}});
test('les champs valides sont prêts dans les deux parcours',()=>{
 assert.deepEqual(problems(ote(),'ote'),[]);
 assert.deepEqual(problems(yellow(),'yellow'),[]);
});
test('les champs obligatoires restent à vérifier à chaque diapositive',()=>{
 const rows=Array.from({length:14},()=>ote());rows[4]=ote({product:'',price:''});
 assert.equal(rows.filter(r=>problems(r,'ote').length).length,1);
 assert.equal(problems(rows[4],'ote').length,2);
 rows[4].ad.fields.product='Produit 5';rows[4].ad.fields.price='8,99';
 assert.deepEqual(problems(rows[4],'ote'),[]);
});
test('les prix barrés incohérents sont signalés',()=>{
 assert.ok(problems(ote({oldPrice:'9€99'}),'ote').length);
 assert.ok(problems(yellow({old:'12€99'}),'yellow').length);
 assert.deepEqual(problems(yellow({old:'15€99'}),'yellow'),[]);
});
test('les quantités invalides sont signalées sauf en texte libre',()=>{
 assert.ok(problems(ote({capacity:'abc L'}),'ote').length);
 assert.ok(problems(yellow({quantity:'abc'}),'yellow').length);
 assert.deepEqual(problems(yellow({quantity:'Lot de 3',unit:'free'}),'yellow'),[]);
});
