const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync(__dirname+'/ad-editor.js','utf8');
test('modifier une campagne retrouve son visuel par ID et permet de le remplacer après comparaison',async()=>{
 const nodes=new Map(),calls=[],uploads=[],saved=[];
 class Element{
  constructor(id){this.id=id;this.value='';this.hidden=false;this.disabled=false;this.style={};this.classList={toggle(){},contains(){return false;}};}
  querySelectorAll(){return [];}querySelector(){return null;}setAttribute(){}addEventListener(){}scrollIntoView(){}
  getContext(){return {drawImage(){}};}toBlob(cb,type){cb(new Blob(['original'],{type}));}
  showModal(){this.open=true;}close(){this.open=false;}focus(){}
 }
 const get=id=>{if(!nodes.has(id))nodes.set(id,new Element(id));return nodes.get(id);};
 const defaults=()=>({theme:'sable',template:'photo',bg:'#112233',accent:'#445566',fields:{product:'',brand:''},mediaId:null});
 const zone={base:'#112233',background:'#112233',ink:'#ffffff',lowContrast:false};
 const ad={
  themes:{sable:{palettes:[['Palette','#112233','#445566']]}},
  templates:{photo:{image:true,label:'Photo',fields:[{id:'product'},{id:'brand'}]}},
  defaults,upgradePalette:x=>x,quantityUnits:['L','mL','Kg','g','comprimés','gélules','free'],quantityParts:v=>({unit:'L',value:v||''}),normalizeImageTransform:()=>({}),textZonePreviews:()=>({backgroundTextColor:zone,priceTextColor:zone,textColor:zone}),
  render(){},sanitize:x=>structuredClone(x)
 };
 const ctx={SableAd:ad,standalone:false,Blob,URL,URLSearchParams,structuredClone,console,setTimeout,
  localStorage:{getItem(){return null;},setItem(){}},
  document:{querySelectorAll(){return [];},querySelector(){return null;},createElement:t=>new Element(t),getElementById:get},
  Image:class{constructor(){this.naturalWidth=400;this.naturalHeight=500;}async decode(){}},
  $:get,esc:String,state:{media:[],campaigns:[{id:'camp-1',kind:'slide'}]},
  StudioCloud:{async request(path){calls.push(path);return new Response(new Blob(['image'],{type:'image/png'}));}},
  SableVisualSearch:{mount(host,getOriginal,onSelect){ctx.select=onSelect;return {destroy(){},refresh(){}};}},
  async api(path,opts){uploads.push([path,opts]);return {id:'new-media'};},
  async load(){ctx.state.media.push({id:'new-media',type:'image/png',name:'Nouveau'});},
  async saveCampaigns(c){saved.push(c);return true;},notify(){},status(){},uid:()=> 'new-id',
  show(name){if(name==='ads')ctx.AdEditor?.onShow();}
 };
 vm.createContext(ctx);vm.runInContext(source,ctx);
 const campaign={id:'camp-1',kind:'slide',name:'Mytosyl janvier',theme:'sable',template:'photo',bg:'#112233',accent:'#445566',fields:{product:'Mytosyl',brand:''},mediaId:'old-media',duration:10};
 ctx.AdEditor.edit(campaign);
 assert.equal(get('ad-campaign-visual').hidden,false);
 assert.equal(get('ad-campaign-compare').disabled,false);
 await get('ad-campaign-compare').onclick();
 assert.ok(calls.includes('/media/old-media'));
 assert.equal(get('ad-quality-dialog').open,true);
 assert.equal(get('ad-quality-apply').disabled,true);
 const chosen=new Blob(['cutout'],{type:'image/png'});
 ctx.select({blob:chosen,width:1000,height:1200,title:'Mytosyl',sourcePage:'https://example.com/mytosyl'});
 assert.equal(get('ad-quality-apply').disabled,false);
 assert.equal(campaign.mediaId,'old-media');
 await get('ad-quality-apply').onclick();
 assert.equal(uploads[0][1].body,chosen);assert.equal(campaign.mediaId,'old-media');
 await get('ad-save').onclick();
 assert.equal(saved[0][0].id,'camp-1');assert.equal(saved[0][0].mediaId,'new-media');
 ctx.StudioCloud.request=async()=>new Response(null,{status:404});
 ctx.AdEditor.edit({...campaign,id:'camp-2',mediaId:'missing-media'});
 await get('ad-campaign-compare').onclick();
 assert.equal(get('ad-quality-apply').disabled,true);
 assert.match(get('ad-quality-status').textContent,/inaccessible/);
 assert.equal(saved.length,1);
});
