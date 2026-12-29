const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const front=fs.readFileSync(__dirname+'/product-finder.js','utf8');
const part=(s,start,end)=>s.slice(s.indexOf(start),s.indexOf(end,s.indexOf(start)));
function gallery(){
 const ctx={URL,GOOGLE_PAGE_SIZE:24};
 vm.createContext(ctx);
 vm.runInContext(part(front,'function publicImageURL','function googleThumbnail')+
  part(front,'function googlePixels','function googleCursor'),ctx);
 return ctx;
}
test('la galerie classe tous les résultats chargés avant de les paginer',()=>{
 const ctx=gallery(),g={order:'pixels',items:Array.from({length:26},(_,i)=>({width:i+1,height:100}))};
 g.items.push({width:0,height:0});ctx.orderGooglePages(g);
 assert.equal(g.pages.length,2);assert.equal(g.pages[0][0].width,26);
 assert.equal(g.pages[1].at(-1).width,0);
 g.order='relevance';ctx.orderGooglePages(g);assert.equal(g.pages[0][0].width,1);
});
test('le lien source exclut les miniatures Google et SerpApi',()=>{
 const ctx=gallery();
 assert.equal(ctx.googleSourceURL('https://encrypted-tbn0.gstatic.com/images?q=tbn:abc'),'');
 assert.equal(ctx.googleSourceURL('https://serpapi.com/searches/a/images/x.jpeg'),'');
 assert.equal(ctx.googleSourceURL('https://example.com/product.png'),'https://example.com/product.png');
});
test('un aperçu retourné par le serveur ne devient pas un fichier de détourage',async()=>{
 const ctx={URLSearchParams,globalThis:null,loadGoogleOriginal:async()=>{throw Error('Aperçu refusé');},
  fetch:async()=>({ok:true,headers:new Headers({'X-Studio-Image-Quality':'thumbnail'}),blob:async()=>new Blob(['miniature'])})};
 ctx.globalThis=ctx;vm.createContext(ctx);
 vm.runInContext(part(front,'async function downloadGoogleImage','async function chooseGoogleImage'),ctx);
 await assert.rejects(ctx.downloadGoogleImage({token:'abc'}),/Fichier source inaccessible/);
});
