const test=require('node:test');
const assert=require('node:assert/strict');
require('../studio-slide-editor.js');
const {zones}=globalThis.SableSlideEditor;
test('les zones suivent la disposition avec et sans visuel',()=>{
 const ad={theme:'ote2',fields:{product:'Produit',price:'12,99',signature:'Pharmacie'}};
 const withPhoto=zones(ad,true),withoutPhoto=zones(ad,false);
 assert.ok(withPhoto.some(([key])=>key==='image'));
 assert.ok(!withoutPhoto.some(([key])=>key==='image'));
 assert.ok(withPhoto.find(([key])=>key==='product')[1]>withoutPhoto.find(([key])=>key==='product')[1]);
 assert.ok(!withPhoto.some(([key])=>key==='oldPrice'));
 for(const [,x,y,w,h] of [...withPhoto,...withoutPhoto]){
  assert.ok(x>=0&&y>=0&&w>0&&h>0&&x+w<=1920&&y+h<=1080);
 }
});
test('les prix barrés et la marque ont des zones distinctes',()=>{
 const list=zones({theme:'ote2',fields:{brand:'Marque',product:'Produit',price:'7,99',oldPrice:'9,99',notes:'Mention',signature:'Pharmacie'}},true);
 const find=key=>list.find(([k])=>k===key);
 assert.ok(find('brand')[2]<find('product')[2]);
 assert.ok(find('oldPrice')[2]+find('oldPrice')[4]<=find('price')[2]);
 assert.ok(find('signature')[1]+find('signature')[3]<=find('notes')[1]);
});
