const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../ai-cutout.js'),'utf8');
const tick=()=>new Promise(r=>setImmediate(r));
async function waitFor(fn){for(let i=0;i<100;i++){if(fn())return;await tick();}throw Error('Timed out waiting for worker');}
function setup(){
 const workers=[];
 class Worker{
  constructor(){this.messages=[];workers.push(this);}
  postMessage(m){this.messages.push(m);}
  terminate(){this.terminated=true;}
  send(type,id){this.onmessage?.({data:type==='mask'?{type,id,width:1,height:1,mask:Uint8Array.of(255).buffer}:{type,id,message:'Erreur simulée'}});}
 }
 class Image{async decode(){}}
 const context={Worker,Image,URL,Blob,AbortController,Uint8Array,Float32Array,WeakMap,Set,Promise,Error,Math,queueMicrotask,
  crypto:{subtle:{}},navigator:{userAgent:'test'},localStorage:{getItem(){return null;},setItem(){}},
  document:{baseURI:'https://example.test/',createElement(){return {getContext(){return {fillRect(){},drawImage(){},getImageData(){return {data:Uint8Array.of(255,255,255,255)};}};}};}},
  setTimeout(fn,ms){const timer=setTimeout(fn,ms);timer.unref();return timer;},clearTimeout};
 vm.runInNewContext(source,context);context.SableAiCutout.setMode('light');context.SableAiCutout.setEnabled(true);
 return {api:context.SableAiCutout,workers};
}
test('three successive images reuse the worker and return masks',async()=>{
 const {api,workers}=setup();
 try{for(let i=0;i<3;i++){const p=api.mask(new Blob([String(i)]));await waitFor(()=>workers[0]?.messages.length===i+1);const w=workers[0];w.send('mask',w.messages[i].id);assert.equal((await p).data[0],255);}assert.equal(workers.length,1);}
 finally{api.setEnabled(false);}
});
test('aborting one shared consumer keeps the other alive',async()=>{
 const {api,workers}=setup();const blob=new Blob(['a']),controller=new AbortController();
 try{const first=api.mask(blob,{signal:controller.signal});const second=api.mask(blob);await waitFor(()=>workers[0]?.messages.length);controller.abort();await assert.rejects(first,/interrompu/);assert.ok(!workers[0].terminated);workers[0].send('mask',workers[0].messages[0].id);assert.equal((await second).data[0],255);}
 finally{api.setEnabled(false);}
});
test('cancelled and failed jobs can be retried on a fresh worker',async()=>{
 const {api,workers}=setup();const blob=new Blob(['a']),controller=new AbortController();
 try{const first=api.mask(blob,{signal:controller.signal});await waitFor(()=>workers[0]?.messages.length);controller.abort();await assert.rejects(first,/interrompu/);assert.ok(workers[0].terminated);
 const second=api.mask(blob);await waitFor(()=>workers[1]?.messages.length);workers[1].send('error',workers[1].messages[0].id);await assert.rejects(second,/Erreur simulée/);assert.ok(workers[1].terminated);
 const third=api.mask(blob);await waitFor(()=>workers[2]?.messages.length);workers[2].send('mask',workers[2].messages[0].id);assert.equal((await third).data[0],255);}
 finally{api.setEnabled(false);}
});
