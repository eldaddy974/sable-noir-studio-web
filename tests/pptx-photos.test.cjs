/* Run with node --test tests/pptx-photos.test.cjs (Node 20+). */
const test=require('node:test');
const assert=require('node:assert/strict');
const {deflateRawSync}=require('node:zlib');
require('../visual-group.js');
require('../pptx-photos.js');
require('../pptx-quality.js');
require('../pptx-draft.js');
const P=globalThis.SablePptxPhotos;
function archive(files){
 const locals=[],central=[];let offset=0;
 for(const [name,data] of files){
  const n=Buffer.from(name),raw=Buffer.from(data),packed=deflateRawSync(raw),crc=P.crc32(raw);
  const local=Buffer.alloc(30);local.writeUInt32LE(0x04034b50);local.writeUInt16LE(8,8);local.writeUInt32LE(crc,14);local.writeUInt32LE(packed.length,18);local.writeUInt32LE(raw.length,22);local.writeUInt16LE(n.length,26);
  const entry=Buffer.alloc(46);entry.writeUInt32LE(0x02014b50);entry.writeUInt16LE(8,10);entry.writeUInt32LE(crc,16);entry.writeUInt32LE(packed.length,20);entry.writeUInt32LE(raw.length,24);entry.writeUInt16LE(n.length,28);entry.writeUInt32LE(offset,42);
  locals.push(local,n,packed);central.push(entry,n);offset+=local.length+n.length+packed.length;
 }
 const cd=Buffer.concat(central),end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50);end.writeUInt16LE(files.length,8);end.writeUInt16LE(files.length,10);end.writeUInt32LE(cd.length,12);end.writeUInt32LE(offset,16);
 return Buffer.concat([...locals,cd,end]);
}
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRiwAAAAASUVORK5CYII=','base64');
test('matching is accent insensitive and ambiguous names require review',()=>{
 const entries=[{name:'Mitosyl Change 100g.png'},{name:'Freesens gel douche bébé.png'},{name:'Freesens savon violet.png'}];
 assert.equal(P.rank('FREESENS GEL DOUCHE BEBE 1L',entries)[0].entry,entries[1]);
 assert.ok(P.confident(P.rank('Mitosyl Change 100g',entries)));
 assert.equal(P.confident(P.rank('Freesens',entries)),false);
});
test('ZIP reads only supported images and rejects damaged archives',async()=>{
 const bytes=archive([['Mitosyl Change.png',png],['__MACOSX/._Mitosyl.png',png],['notes.txt','texte']]);
 const z=await P.zip(new File([bytes],'photos.zip'));
 assert.equal(z.entries.length,1);
 const old=globalThis.createImageBitmap;
 globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}});
 try{const b=await z.photo(z.entries[0]);assert.equal(b.type,'image/png');assert.deepEqual(Buffer.from(await b.arrayBuffer()),png);}
 finally{globalThis.createImageBitmap=old;}
 assert.throws(()=>P.directory(new Uint8Array(30)));
});
test('photo overrides work even when the PowerPoint has no embedded product image',async()=>{
 const s=SablePptxQuality.createSession({images:[]}),blob=new Blob([png],{type:'image/png'});
 const release=s.hold();assert.ok(s.busy);release();release();assert.equal(s.busy,false);
 s.selectSource(1,[],{blob,title:'Mitosyl'});
 const result=await SablePptxDraft.processLabelBatch({images:[]},[{number:1,imagePaths:[],warnings:[]},{number:2,imagePaths:[],warnings:[]}],{
  visualOverride:(r,p)=>s.override(r.number,p),upload:async(_,b)=>{assert.equal(b,blob);return {id:'media'};},makeLabel:(_,m)=>({mediaId:m?.id||null})
 });
 assert.equal(result[0].label.mediaId,'media');assert.equal(result[1].label.mediaId,null);
});
