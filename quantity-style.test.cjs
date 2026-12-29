const test=require('node:test');
const assert=require('node:assert/strict');
require('./ad-render.js');
const A=globalThis.SableAd;
test('les unités et leur casse sont homogènes',()=>{
 assert.deepEqual(A.quantityUnits,['L','mL','Kg','g','comprimés','gélules','free']);
 for(const [source,unit] of [['1 l','L'],['250 ml','mL'],['2 kg','Kg'],['500 g','g'],['60 comprimés','comprimés'],['30 gélules','gélules']]){
  const p=A.quantityParts(source);assert.equal(p.unit,unit);
  assert.equal(A.formatQuantity(p.value,p.unit),p.value+' '+unit);
 }
 assert.deepEqual(A.labelHeadings({brand:'Neutraderm',name:'Gel douche',quantity:'250',unit:'ml'}),{brand:'NEUTRADERM',product:'Gel douche - 250 mL'});
 assert.equal(A.displayProduct({product:'Gel douche - 250 ml',capacity:'250 mL'}),'Gel douche - 250 mL');
});
test('le texte libre reste intact sans prix unitaire, même s’il ressemble à une contenance',()=>{
 const ad={...A.defaults('sable','price'),capacityUnit:'free',fields:{product:'Produit',capacity:'Paquet de 60',price:'5€79'}};
 assert.equal(A.sanitize(ad).fields.capacity,'Paquet de 60');
 assert.equal(A.sanitize(ad).fields.notes,'');
 assert.equal(A.unitMention('60 comprimés','5€79',null,'free'),'');
 assert.equal(A.unitMention('500 g','5€79',null,'g'),'soit 11,58 €/Kg');
 assert.equal(A.unitMention('60 comprimés','6',null,'comprimés'),'soit 0,10 €/comprimé');
 assert.throws(()=>A.sanitize({...ad,capacityUnit:'L'}),/contenance/);
});
test('les couleurs mémorisées excluent les données du produit',()=>{
 const style=A.slideStyle({...A.defaults('ote2'),bg:'#123456',accent:'#abcdef',mainBg:'#456789',fields:{product:'Mitosyl'},mediaId:'image'});
 assert.equal(style.theme,'ote2');assert.equal(style.bg,'#123456');assert.equal(style.accent,'#abcdef');assert.equal(style.mainBg,'#456789');
 assert.ok(!('fields' in style)&&!('mediaId' in style));
});
