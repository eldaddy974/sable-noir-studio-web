const test=require('node:test');
const assert=require('node:assert/strict');
require('./visual-search.js');
const {sortCandidates,pixelCount}=globalThis.SableVisualSearch;

test('le tri utilise le nombre total de pixels et place les dimensions inconnues à la fin',()=>{
 const rows=[{title:'large',width:2000,height:100},{title:'carré',width:800,height:800},{title:'inconnu'},{title:'égal',width:640,height:1000}];
 assert.equal(pixelCount(rows[0]),200000);
 assert.deepEqual(sortCandidates(rows).map(c=>c.title),['carré','égal','large','inconnu']);
 assert.deepEqual(sortCandidates(rows,'pixels-asc').map(c=>c.title),['large','carré','égal','inconnu']);
 assert.deepEqual(sortCandidates(rows,'relevance'),rows);
 assert.equal(pixelCount({width:-1,height:100}),0);
 assert.equal(pixelCount({width:20001,height:100}),0);
});


const {qualityMetrics}=globalThis.SableVisualSearch;
test('le classement privilégie les sources vérifiées et leur netteté',()=>{
 const rows=[{title:'annoncé',width:2000,height:2000},{title:'flou',sourceCheck:'verified',qualityScore:42},{title:'net',sourceCheck:'verified',qualityScore:85},{title:'inaccessible',sourceCheck:'unavailable',width:4000,height:4000}];
 assert.deepEqual(sortCandidates(rows,'quality').map(c=>c.title),['net','flou','annoncé','inaccessible']);
});
test('la mesure de netteté distingue une image uniforme d’une image détaillée',()=>{
 const w=12,h=12,flat=new Uint8ClampedArray(w*h*4),detail=new Uint8ClampedArray(w*h*4);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=(y*w+x)*4,v=(x+y)%2?255:0;
  flat.set([180,180,180,255],i);detail.set([v,v,v,255],i);
 }
 const a=qualityMetrics(1200,1200,flat,w,h,'exact'),b=qualityMetrics(1200,1200,detail,w,h,'exact');
 assert.equal(a.sharpness,'faible');assert.equal(b.sharpness,'forte');assert.ok(b.score>a.score);
 assert.equal(qualityMetrics(0,0,flat,w,h,'exact'),null);
});
