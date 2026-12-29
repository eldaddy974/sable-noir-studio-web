const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
require('./ad-render.js');
const src=fs.readFileSync(__dirname+'/ad-editor.js','utf8');
const start=src.indexOf('function mergeUnitNotes('),end=src.indexOf('function updateAutomaticMention(',start);
assert.ok(start>=0&&end>start);
const merge=new Function(src.slice(start,end)+';return mergeUnitNotes;')();
const unit=globalThis.SableAd.unitMention;
test('la mention suit le prix, le prix barré et la contenance',()=>{
 const old=unit('500 mL','5,79','8,99','mL');
 const changed=unit('1 L','6,49','10,99','L');
 assert.equal(merge(old,changed),changed);
 assert.equal(merge(changed,unit('500 g','5,79','8,99','g')),'soit 11,58 €/Kg · Prix/Kg constaté 17,98 €/Kg');
});
test('les autres mentions restent présentes et les anciens prix unitaires disparaissent',()=>{
 const result=merge('Offre du mois · soit 5,79 €/L · Prix/L constaté 8,99 €/L · Hors lot','soit 6,49 €/L · Prix/L constaté 10,99 €/L');
 assert.equal(result,'Offre du mois · soit 6,49 €/L · Prix/L constaté 10,99 €/L · Hors lot');
 assert.equal(merge(result,''),'Offre du mois · Hors lot');
 assert.equal(merge('Note libre','soit 6,49 €/L'),'Note libre · soit 6,49 €/L');
});
test('le texte libre ne produit pas de prix à l’unité',()=>{
 assert.equal(merge('soit 5,79 €/L · Attention',unit('Paquet de 60','5,79','','free')),'Attention');
});
