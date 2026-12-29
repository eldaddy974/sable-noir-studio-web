const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
require('./packshot.js');require('./group-composer.js');
test('isoler un produit conserve son étiquette et retire les autres',()=>{
 const w=30,h=20,data=new Uint8ClampedArray(w*h*4);
 for(let y=4;y<16;y++)for(const [a,b] of [[3,11],[19,27]])for(let x=a;x<b;x++)data.set([255,255,255,255],(y*w+x)*4);
 const out=SablePackshot.isolateComponent(data,w,h,{x:7/29,y:10/19});
 assert.equal(out.kind,'cutout');assert.ok(out.otherPixels>0);
 assert.equal(out.data[(10*w+7)*4+3],255);assert.equal(out.data[(10*w+23)*4+3],0);
 assert.equal(data[(10*w+23)*4+3],255);
 assert.equal(SablePackshot.isolateComponent(data,w,h,{x:.5,y:0}).kind,'original');
});
test('le toucher ignore les zones transparentes des calques supérieurs',()=>{
 const pose={x:.5,y:.5,w:.5,h:.5},image={};
 const bottom={pose,image},top={pose,image,hitMap:{width:2,height:1,alpha:new Uint8Array([0,255])}};
 assert.equal(SableGroupComposer.hitTest([bottom,top],.3,.5),bottom);
 assert.equal(SableGroupComposer.hitTest([bottom,top],.7,.5),top);
});
test('Android choisit le mode léger et mémorise le mode choisi',()=>{
 const values=new Map(),storage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)};
 const context=vm.createContext({navigator:{userAgent:'Mozilla Android Chrome'},localStorage:storage});
 vm.runInContext(fs.readFileSync(require.resolve('./ai-cutout.js'),'utf8'),context);
 assert.equal(context.SableAiCutout.getMode(),'light');
 context.SableAiCutout.setMode('detail');assert.equal(context.SableAiCutout.getMode(),'detail');
 assert.equal(values.get('sable-noir-ai-cutout-mode-v1'),'detail');
});
