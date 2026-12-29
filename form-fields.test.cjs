const test=require('node:test');
const assert=require('node:assert/strict');
require('./ad-render.js');
const A=globalThis.SableAd;

test('les prix acceptent virgule, point et symbole euro',()=>{
 for(const value of ['5,79','5.79','5€79','5,79 €','5 € 79'])assert.equal(A.formatPrice(value),'5€79');
 assert.equal(A.formatPrice('8'),'8€00');
 assert.equal(A.formatPrice('5,7'),'5€70');
 assert.equal(A.parsePrice('texte'),null);
});
test('les mentions utilisent la contenance totale et les prix',()=>{
 assert.equal(A.unitMention('1 L','5.79','8,99'),'soit 5,79 €/L · Prix/L constaté 8,99 €/L');
 assert.equal(A.unitMention('250 mL','17,99','22,99'),'soit 71,96 €/L · Prix/L constaté 91,96 €/L');
 assert.equal(A.unitMention('500 g','5,79'),'soit 11,58 €/Kg');
 assert.equal(A.unitMention('2 x 500 mL','5,79'),'soit 5,79 €/L');
 assert.equal(A.unitMention('60 comprimés','6'),'soit 0,10 €/comprimé');
 assert.equal(A.unitMention('30 gélules','9'),'soit 0,30 €/gélule');
 assert.equal(A.unitMention('500 mg','5'), '');
 assert.equal(A.unitMention('0 L','5'), '');
});
test('le nom et la contenance sont réunis sans répétition',()=>{
 assert.equal(A.displayProduct({product:'Gel douche',capacity:'1 L'}),'Gel douche - 1 L');
 assert.equal(A.displayProduct({product:'Gel douche - 1L',capacity:'1 L'}),'Gel douche - 1 L');
 assert.equal(A.productWithBrand('Mitosyl Change','Mitosyl'),'Mitosyl Change');
 assert.equal(A.productWithBrand('Gel douche','Neutraderm'),'Neutraderm Gel douche');
});
test('la sauvegarde conserve les mentions manuelles et les anciennes marques',()=>{
 const ad={...A.defaults('sable','crossed'),fields:{product:'Gel douche',brand:'Neutraderm',capacity:'1 L',price:'5.79',oldPrice:'8,99',notes:'Mention libre'}};
 const manual=A.sanitize({...ad,notesAuto:false});
 assert.equal(manual.fields.notes,'Mention libre');
 assert.equal(manual.fields.price,'5€79');
 assert.equal(manual.fields.brand,'Neutraderm');
 const auto=A.sanitize({...ad,notesAuto:true});
 assert.equal(auto.fields.notes,'soit 5,79 €/L · Prix/L constaté 8,99 €/L');
 assert.equal(A.footerNotes(auto.fields.notes).strikes.length,1);
 assert.ok(!A.templates.crossed.fields.some(f=>f.id==='brand'));
});
