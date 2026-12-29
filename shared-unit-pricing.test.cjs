const test=require('node:test');
const assert=require('node:assert/strict');
require('./ad-render.js');
const {unitPriceValues,unitMention}=globalThis.SableAd;
test('les étiquettes et les slides partagent les montants à l’unité',()=>{
 assert.deepEqual(unitPriceValues('250 mL','17,99','22.99','mL'),{currentCents:7196,oldCents:9196,suffix:'/L'});
 assert.deepEqual(unitPriceValues('500 g','5.79','8,99','g'),{currentCents:1158,oldCents:1798,suffix:'/Kg'});
 assert.equal(unitMention('500 g','5.79','8,99','g'),'soit 11,58 €/Kg · Prix/Kg constaté 17,98 €/Kg');
 assert.deepEqual(unitPriceValues('2 x 500 mL','5,79','','mL'),{currentCents:579,oldCents:null,suffix:'/L'});
});
test('les arrondis sont faits en centimes et le texte libre ne calcule rien',()=>{
 assert.deepEqual(unitPriceValues('2 L','0,01','0,03','L'),{currentCents:1,oldCents:2,suffix:'/L'});
 assert.equal(unitPriceValues('Paquet de 60','5,79','','free'),null);
 assert.equal(unitPriceValues('0 L','5,79','','L'),null);
 assert.equal(unitPriceValues('1 L','invalide','','L'),null);
});
