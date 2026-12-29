const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const source=fs.readFileSync(__dirname+'/player.js','utf8');
const start=source.indexOf('function previewStepIndex('),end=source.indexOf('function syncToolbar(',start);
assert.ok(start>=0&&end>start);
const step=new Function(source.slice(start,end)+';return previewStepIndex;')();
test('la navigation passe du premier au dernier et inversement',()=>{
 assert.equal(step(0,-1,4),3);assert.equal(step(3,1,4),0);
 assert.equal(step(2,-1,4),1);assert.equal(step(1,1,4),2);
});
test('une seule slide, aucune slide et lecture initiale',()=>{
 assert.equal(step(0,-1,1),0);assert.equal(step(0,1,1),0);
 assert.equal(step(-1,-1,0),-1);assert.equal(step(-1,-1,4),3);assert.equal(step(-1,1,4),0);
});
