const test=require('node:test');
const assert=require('node:assert/strict');
require('../pptx-draft.js');
const P=globalThis.SablePptxDraft;
const block=(text,i,fontSize=0,extra={})=>({text,shapeId:String(i),name:'Zone de texte '+i,fontSize,...extra});
function slide(n,blocks){return {number:n,blocks,imagePaths:[],hasBackdrop:true};}
test('récupère les champs après quatre diapositives avec tailles de police absentes',()=>{
 const first=Array.from({length:4},(_,i)=>slide(i+1,[
  block('FREESENS GEL DOUCHE '+(i+1),1,3000),block('6,99€',2,4800),block('9,99€',3,1800,{strike:true})
 ]));
 const later=Array.from({length:10},(_,i)=>slide(i+5,[
  'Suivez-nous sur Facebook !','Dans la limite des stocks','disponibles','Janvier','2027',
  'FREESENS','GEL DOUCHE SURGRAS '+(i+5),'1L','Monoi','à la fleur de Tiaré',
  '6,99€','9,99€','soit 39,90€ /litre','Offre du mois','Promotion',
  '3 en 1','20%','Face body and hair','Note','Composition','Informations',''
 ].map((t,j)=>block(t,j+1))));
 const plan=P.batchPlan({slides:[...first,...later],images:[]});
 assert.equal(plan.length,14);
 for(let i=4;i<14;i++){
  const f=plan[i].fields;
  assert.match(f.name,/GEL DOUCHE SURGRAS/);
  assert.equal(f.brand,'FREESENS');
  assert.equal(f.price,'6€99');
  assert.equal(f.old,'9€99');
  assert.equal(P.sourceDate(later[i-4].blocks),'Janvier 2027');
 }
});
test('retrouve les montants dont le symbole euro est séparé',()=>{
 const blocks=['Produit test','8','€','49','11','€','90','soit 8,49€ / litre'].map((t,i)=>block(t,i));
 const f=P.batchPlan({slides:[slide(5,blocks)],images:[]})[0].fields;
 assert.equal(f.name,'Produit test');assert.equal(f.price,'8€49');assert.equal(f.old,'11€90');
});
test('ne transforme pas un prix au litre en prix de vente',()=>{
 const blocks=['Produit test','soit 39,90€ /litre'].map((t,i)=>block(t,i));
 const f=P.batchPlan({slides:[slide(5,blocks)],images:[]})[0].fields;
 assert.equal(f.price,'');
});
test('préserve les champs déjà identifiés',()=>{
 const r=P.recoverSlideSuggestions(slide(6,[block('Autre produit',1),block('12,99€',2)]),{name:'Nom vérifié',price:'7€49'});
 assert.equal(r.values.name,'Nom vérifié');assert.equal(r.values.price,'7€49');
});
