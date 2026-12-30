const test = require('node:test');
const assert = require('node:assert/strict');
require('../pptx-quality.js');
require('../pptx-draft.js');
const {createSession} = globalThis.SablePptxQuality;
const {processLabelBatch} = globalThis.SablePptxDraft;
const plan = [
 {number:1,imagePaths:['background.jpg','product.png'],warnings:[]},
 {number:2,imagePaths:['background.jpg','other.png'],warnings:[]}
];
function fixture(){
 let reads=0;
 const doc={images:['background.jpg','product.png','other.png'].map(path=>({path,name:path,blob:async()=>{reads++;return new Blob(['PPT '+path]);}}))};
 return {doc,reads:()=>reads};
}
test('ZIP mode rejects missing photos before reading or uploading any PowerPoint image',async()=>{
 const {doc,reads}=fixture(),s=createSession(doc,{requireZip:true});s.beginZip();
 s.selectZip(1,plan[0].imagePaths,{blob:new Blob(['ZIP product'])});
 let uploads=0;
 assert.deepEqual(s.zipMissing(plan),[2]);
 await assert.rejects(processLabelBatch(doc,plan,{zipOnly:true,visualOverride:(r,p)=>s.zipOverride(r.number,p),upload:()=>{uploads++;},makeLabel:()=>({})}),/diapos 2/);
 assert.equal(uploads,0);assert.equal(reads(),0);
});
test('only ZIP-derived blobs are uploaded even when PowerPoint has a background and a product',async()=>{
 const {doc,reads}=fixture(),s=createSession(doc,{requireZip:true});s.beginZip();
 const blobs=[new Blob(['ZIP one']),new Blob(['ZIP two'])];
 plan.forEach((r,i)=>s.selectZip(r.number,r.imagePaths,{blob:blobs[i]}));
 const uploads=[];
 const result=await processLabelBatch(doc,plan,{zipOnly:true,visualOverride:(r,p)=>s.zipOverride(r.number,p),upload:async(r,b)=>{uploads.push(await b.text());return {id:r.number};},makeLabel:(r,m)=>({mediaId:m.id})});
 assert.deepEqual(uploads,['ZIP one','ZIP two']);assert.equal(reads(),0);assert.equal(result.length,2);
});
test('new archives, edits and non-ZIP choices invalidate previous selections',()=>{
 const {doc}=fixture(),s=createSession(doc,{requireZip:true});s.beginZip();
 const paths=plan[0].imagePaths,source={blob:new Blob(['ZIP'])};
 s.selectZip(1,paths,source);assert.equal(s.zipReady(1,paths),true);
 s.clearZip(1,paths);assert.equal(s.zipReady(1,paths),false);
 s.selectZip(1,paths,source);s.selectSource(1,paths,{blob:new Blob(['other'])});assert.equal(s.zipReady(1,paths),false);
 s.selectZip(1,paths,source);s.choose(1,paths,'original');assert.equal(s.zipReady(1,paths),false);
 s.selectZip(1,paths,source);s.beginZip();assert.equal(s.zipReady(1,paths),false);
});
test('ZIP upload failure stops the batch and never uses a PowerPoint fallback',async()=>{
 const {doc,reads}=fixture(),s=createSession(doc,{requireZip:true});s.beginZip();
 plan.forEach(r=>s.selectZip(r.number,r.imagePaths,{blob:new Blob(['ZIP '+r.number])}));
 let uploads=0;
 await assert.rejects(processLabelBatch(doc,plan,{zipOnly:true,visualOverride:(r,p)=>s.zipOverride(r.number,p),upload:async()=>{uploads++;throw Error('upload failed');},makeLabel:()=>({})}),/upload failed/);
 assert.equal(uploads,1);assert.equal(reads(),0);
});
test('legacy mode remains available when explicitly used without ZIP',async()=>{
 const {doc,reads}=fixture();
 const result=await processLabelBatch(doc,[{number:1,imagePaths:['product.png'],warnings:[]}],{upload:async(r,b)=>({text:await b.text()}),makeLabel:()=>({})});
 assert.equal(result[0].media.text,'PPT product.png');assert.equal(reads(),1);
});
