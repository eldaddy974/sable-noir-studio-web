const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {webcrypto}=require('node:crypto');
const source=fs.readFileSync(path.join(__dirname,'..','birefnet-hr.js'),'utf8');
const base='https://zhengpeng7-birefnet-demo.hf.space';
function setup(){
 const nodes=[];
 function element(tag){
  const n={tag,value:"",children:[],dataset:{},append(...a){this.children.push(...a);},showModal(){},close(){},remove(){},addEventListener(){}};
  nodes.push(n);return n;
 }
 const document={createElement:element,querySelectorAll:()=>[],addEventListener(){},body:element('body')};
 const state={fail:false,hold:false,uploads:0,waiting:[],aborted:0};
 async function fetch(url,options={}){
  if(url.endsWith('/config'))return Response.json({dependencies:[{id:2,api_name:'image',backend_fn:true,queue:true}]});
  if(url.endsWith('/upload')){state.uploads++;return Response.json(['/tmp/source.png']);}
  if(url.endsWith('/queue/join'))return Response.json({event_id:'job'});
  if(url.includes('/queue/data')){
   if(state.hold)await new Promise((resolve,reject)=>{
    const cancel=()=>{state.aborted++;const e=Error('aborted');e.name='AbortError';reject(e);};
    if(options.signal.aborted)return cancel();
    options.signal.addEventListener('abort',cancel,{once:true});state.waiting.push(resolve);
   });
   const msg=state.fail?{msg:'process_completed',event_id:'job',success:false,output:{error:'ZeroGPU quota exceeded'}}:
    {msg:'process_completed',event_id:'job',success:true,output:{data:[[{},{url:base+'/gradio_api/file=/tmp/cut.png'}]]}};
   return new Response('data: '+JSON.stringify(msg)+'\n\n');
  }
  if(url.includes('/file='))return new Response('png',{headers:{'content-type':'image/png'}});
  throw Error('Unexpected request');
 }
 const context={document,fetch,crypto:webcrypto,Blob,FormData,URL,AbortController,TextDecoder,Uint8Array,setTimeout,clearTimeout,
  CustomEvent:class{constructor(type,init){this.type=type;this.detail=init.detail;}},dispatchEvent(){}};
 vm.runInNewContext(source,context);
 return {api:context.SableBirefnet,state,async enable(){
  const p=context.SableBirefnet.ensureEnabled();
  const accept=nodes.find(n=>n.tag==='button'&&n.textContent==='Autoriser l’envoi et activer');
  accept.onclick();assert.equal(await p,true);
 }};
}
const photo=()=>new Blob(['source'],{type:'image/png'});
async function until(fn){for(let i=0;i<100;i++){if(fn())return;await new Promise(r=>setTimeout(r,5));}throw Error('Timed out');}
test('a failed photo can be retried and later photos still work',async()=>{
 const {api,state,enable}=setup();await enable();
 const first=photo(),second=photo(),third=photo();
 await api.cutout(first,()=>first);
 state.fail=true;await assert.rejects(api.cutout(second,()=>second),/Quota/);
 state.fail=false;await api.cutout(second,()=>second);await api.cutout(third,()=>third);
 assert.equal(state.uploads,4);
 await api.cutout(second,()=>second);assert.equal(state.uploads,4);
});
test('one cancelled consumer does not cancel a shared request',async()=>{
 const {api,state,enable}=setup();await enable();state.hold=true;
 const blob=photo(),c=new AbortController();
 const a=api.cutout(blob,()=>blob,c.signal),b=api.cutout(blob,()=>blob);
 await until(()=>state.waiting.length===1);c.abort();await assert.rejects(a,/interrompu/);
 assert.equal(state.aborted,0);state.hold=false;state.waiting.shift()();
 await b;assert.equal(state.uploads,1);
});
test('cancelling the last consumer releases the queue',async()=>{
 const {api,state,enable}=setup();await enable();state.hold=true;
 const blob=photo(),c=new AbortController(),a=api.cutout(blob,()=>blob,c.signal);
 await until(()=>state.waiting.length===1);c.abort();await assert.rejects(a,/interrompu/);
 await until(()=>state.aborted===1);state.hold=false;
 await api.cutout(blob,()=>blob);assert.equal(state.uploads,2);
});
