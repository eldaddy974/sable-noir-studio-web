const test=require('node:test');
const assert=require('node:assert/strict');
require('../pptx-draft.js');
require('../pptx-quality.js');

test('préremplit chaque diapositive, y compris après la quatrième',()=>{
 const slides=Array.from({length:14},(_,i)=>({number:i+1,imagePaths:[],blocks:[
  {name:'Nom du produit',text:'Produit '+(i+1),shapeId:'1'},
  {name:'Prix de vente',text:(i+1)+',99€',shapeId:'2'}
 ]}));
 const rows=SablePptxDraft.batchPlan({slides,images:[]});
 assert.equal(rows.length,14);
 for(let i=0;i<rows.length;i++){
  assert.equal(rows[i].fields.name,'Produit '+(i+1));
  assert.equal(rows[i].fields.price,(i+1)+'€99');
 }
});

test('signale les textes récupérés et les diapositives sans texte',()=>{
 const rows=SablePptxDraft.batchPlan({images:[],slides:[
  {number:1,blocks:[{name:'Nom du produit',text:'Produit',shapeId:'1'}],recoveredText:true,imagePaths:[]},
  {number:2,blocks:[],imagePaths:[]}
 ]});
 assert.ok(rows[0].warnings.some(w=>w.includes('fond opaque')));
 assert.ok(rows[1].warnings.some(w=>w.includes('Aucun texte modifiable')));
});

test('choisir PowerPoint fonctionne avec ou sans ZIP et conserve la bonne image',async()=>{
 const original=new Blob(['original']),reconstructed=new Blob(['montage']),zip=new Blob(['zip']);
 const doc={images:[{path:'ppt/media/image.png',name:'image.png',blob:async()=>original}]};
 const session=SablePptxQuality.createSession(doc,{requireZip:true}),paths=['ppt/media/image.png'];
 assert.equal(session.zipReady(1,paths),false);
 await session.selectPowerPoint(1,paths,reconstructed);
 assert.equal(session.zipOverride(1,paths),reconstructed);
 assert.equal(session.override(1,paths),reconstructed);
 session.beginZip();
 assert.equal(session.zipReady(1,paths),false);
 session.selectZip(1,paths,{blob:zip});
 assert.equal(session.zipOverride(1,paths),zip);
 await session.selectPowerPoint(1,paths);
 assert.equal(session.zipOverride(1,paths),original);
 session.clearZip(1,paths);
 assert.equal(session.zipReady(1,paths),false);
});
