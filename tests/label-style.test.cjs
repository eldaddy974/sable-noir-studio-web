const test=require('node:test');
const assert=require('node:assert/strict');
require('../ad-render.js');
require('../label-style.js');
const S=globalThis.SableLabelStyle;
test('les couleurs sont validées et normalisées',()=>{
 assert.deepEqual(S.colors({background:'#aabbcc',price:'#123456',text:'red',bad:'#112233'}),{background:'#AABBCC',price:'#123456'});
 assert.deepEqual(S.colors(null),{});
});
test('le cadrage garde des limites compatibles avec le rendu',()=>{
 assert.deepEqual(S.transform(),{scale:1,x:0,y:0,rotation:0});
 assert.deepEqual(S.transform({scale:9,x:-80,y:100,rotation:270}),{scale:2.5,x:-45,y:45,rotation:180});
});
