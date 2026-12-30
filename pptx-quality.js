/* Optional, reversible quality review for images extracted from a PowerPoint. */
(function(root){
'use strict';
let nextId=0;
const pathsOf=paths=>paths.slice(0,8);
const keyOf=(slide,paths)=>JSON.stringify([slide,pathsOf(paths)]);
function createSession(doc,{requireZip=false}={}){
 const assets=new Map(doc.images.map(a=>[a.path,a])),records=new Map();
 let pending=0,zipOnly=requireZip,zipGeneration=requireZip?1:0;
 const listeners=new Set();
 const notify=()=>{for(const fn of listeners)fn();};
 function onChange(fn){listeners.add(fn);return ()=>listeners.delete(fn);}
 function setZipOnly(value){zipOnly=!!value;notify();}
 function beginZip(){
  zipOnly=true;zipGeneration++;
  for(const r of records.values())if(r.zipGeneration!==undefined){delete r.zipGeneration;if(r.chosen==='source')r.chosen='original';}
  notify();
 }
 function zipReady(slide,paths){
  const r=records.get(keyOf(slide,paths));
  return !!(r&&((r.chosen==='source'&&r.source?.blob)||(r.chosen==='original'&&r.powerPoint))&&r.zipGeneration===zipGeneration&&zipGeneration>0);
 }
 function zipMissing(plan){return plan.filter(r=>!zipReady(r.number,r.imagePaths||[])).map(r=>r.number);}
 function zipOverride(slide,paths){if(!zipReady(slide,paths))return null;const r=records.get(keyOf(slide,paths));return r.chosen==='original'?r.powerPoint:r.source.blob;}
 async function selectPowerPoint(slide,paths,prepared=null){
  const blob=prepared||await original(slide,paths),r=record(slide,paths);r.powerPoint=blob;r.chosen='original';r.zipGeneration=zipGeneration||1;if(!zipGeneration)zipGeneration=1;notify();return blob;
 }
 function clearZip(slide,paths){
  const r=records.get(keyOf(slide,paths));if(!r||r.zipGeneration===undefined)return;
  delete r.zipGeneration;if(r.chosen==='source')r.chosen='original';notify();
 }
 function selectZip(slide,paths,source){
  if(!zipGeneration||!source?.blob)throw Error('Choisissez une photo dans le ZIP.');
  const r=record(slide,paths);r.source=source;r.chosen='source';r.zipGeneration=zipGeneration;notify();
 }
 function hold(){pending++;let released=false;return ()=>{if(!released){released=true;pending--;}};}
 function record(slide,paths){
  const key=keyOf(slide,paths);
  if(!records.has(key))records.set(key,{chosen:'original',result:null,source:null,original:null,loading:null,enhancing:null});
  return records.get(key);
 }
 async function original(slide,paths){
  const r=record(slide,paths);
  if(r.original)return r.original;
  if(!r.loading)r.loading=(async()=>{
   const list=pathsOf(paths);
   if(!list.length)throw Error('Aucun visuel sélectionné.');
   const items=await Promise.all(list.map(async path=>{
    const asset=assets.get(path);if(!asset)throw Error('Visuel PowerPoint introuvable.');
    return {blob:await asset.blob(),name:asset.name};
   }));
   return items.length===1?items[0].blob:root.SableVisualGroup.compose('mixed',items,items.length);
  })().then(blob=>(r.original=blob,blob)).finally(()=>{r.loading=null;});
  return r.loading;
 }
 async function enhance(slide,paths,method='birefnet'){
  const r=record(slide,paths);
  if(r.result&&r.resultMethod===method)return r.result;
  if(!r.enhancing){
   pending++;
   r.enhancing=(async()=>{const blob=await original(slide,paths);return method==='local'?root.SablePackshot.enhanceBlob(blob):root.SablePackshot.enhanceBirefnetBlob(blob);})()
    .then(result=>(r.result=result,r.resultMethod=method,result)).finally(()=>{pending--;r.enhancing=null;});
  }
  return r.enhancing;
 }
 function choose(slide,paths,choice){
  const r=record(slide,paths);
  if(choice==='enhanced'&&!r.result)throw Error('Le visuel amélioré est indisponible.');
  if(choice==='source'&&!r.source)throw Error('Le visuel source est indisponible.');
  r.chosen=['enhanced','source'].includes(choice)?choice:'original';delete r.zipGeneration;notify();
 }
 function selectSource(slide,paths,source){const r=record(slide,paths);r.source=source;r.chosen='source';delete r.zipGeneration;notify();}
 function sourceInfo(slide,paths){const r=records.get(keyOf(slide,paths));return r?.chosen==='source'?r.source:null;}
 function override(slide,paths){
  const r=records.get(keyOf(slide,paths));
  return r?.chosen==='enhanced'?r.result?.blob||null:r?.chosen==='source'?r.source?.blob||null:r?.chosen==='original'&&r.zipGeneration===zipGeneration?r.powerPoint||null:null;
 }
 return {original,enhance,choose,selectSource,selectZip,selectPowerPoint,clearZip,sourceInfo,override,record,hold,onChange,setZipOnly,beginZip,zipReady,zipMissing,zipOverride,get zipOnly(){return zipOnly;},get busy(){return pending>0;}};
}
function node(tag,cls,text){
 const el=document.createElement(tag);if(cls)el.className=cls;if(text)el.textContent=text;return el;
}
function mount(host,session,slide,paths){
 if(!root.SableVisualSearch||!root.SableVisualCompare)return mountLegacy(host,session,slide,paths);
 const wrap=node('section','pptx-quality'),searchHost=node('div'),status=node('p','helper'),keep=node('button','btn secondary','Garder le visuel PowerPoint');
 status.setAttribute('role','status');keep.type='button';
 const extra=node('details'),summary=node('summary','','Agrandissement local'),enlarge=node('button','btn secondary','Détourer avec BiRefNet_HR'),local=node('button','btn secondary','Agrandir localement'),use=node('button','btn secondary','Utiliser cette version');
 enlarge.type=local.type=use.type='button';use.disabled=true;extra.append(summary,local);
 wrap.append(searchHost,status,keep,enlarge,extra,use);host.replaceChildren(wrap);
 let alive=true;
 function report(){if(alive)status.textContent=session.record(slide,paths).chosen==='original'?'Visuel PowerPoint conservé.':'Une autre version est sélectionnée pour cette diapositive.';}
 const search=root.SableVisualSearch.mount(searchHost,()=>session.original(slide,paths),source=>{
  if(!alive)return;session.selectSource(slide,paths,source);report();
 },{originalLabel:'Visuel PowerPoint',onUseOriginal:()=>{session.choose(slide,paths,'original');report();},onPreview:()=>{if(alive)status.textContent='Aperçu de comparaison. Préparez le visuel pour le sélectionner.';}});
 keep.onclick=()=>{session.choose(slide,paths,'original');report();};
 async function prepare(method){
  enlarge.disabled=local.disabled=true;use.disabled=true;
  try{
   const result=await session.enhance(slide,paths,method);if(!alive)return;
   if(method==='birefnet'){
    const original=await session.original(slide,paths);
    if(!alive||!await root.SableBirefnet.compare(original,result.blob)||!alive)return;
   }
   search.preview({...result,title:method==='local'?'Agrandissement local':'Détourage BiRefNet_HR',isOriginal:true,sourcePage:''});
   use.disabled=false;status.textContent='Version préparée affichée dans le comparatif.';
  }catch(e){if(alive)status.textContent=e.message||'Préparation impossible.';}
  finally{if(alive)enlarge.disabled=local.disabled=false;}
 }
 enlarge.onclick=()=>prepare('birefnet');local.onclick=()=>prepare('local');
 use.onclick=()=>{if(session.record(slide,paths).result){session.choose(slide,paths,'enhanced');report();}};
 report();return {destroy(){alive=false;search.destroy();wrap.remove();}};
}
function mountLegacy(host,session,slide,paths){
 const r=session.record(slide,paths),id='pptx-quality-'+(++nextId);
 let alive=true,urls=[];
 const url=blob=>{const u=URL.createObjectURL(blob);urls.push(u);return u;};
 const wrap=node('section','pptx-quality'),button=node('button','btn secondary wide','Détourer avec BiRefNet_HR'),prepare=node('button','btn primary wide','Zoomer, détourer et ajouter une ombre');
 prepare.type='button';prepare.disabled=true;
 button.type='button';button.disabled=true;
 const grid=node('div','pptx-quality-grid'),before=node('img'),after=node('img'),sourceImage=node('img');
 before.alt='Visuel PowerPoint avant amélioration';after.alt='Visuel après amélioration';
 sourceImage.alt='Visuel sélectionné et préparé';
 const status=node('p','helper');status.setAttribute('role','status');
 const choices=node('fieldset','pptx-quality-choices'),legend=node('legend','','Visuel à utiliser');choices.append(legend);
 const radios={};
 function card(label,img,choice){
  const figure=node('figure'),caption=node('figcaption','',label),link=node('a','pptx-quality-zoom');
  link.target='_blank';link.rel='noopener';link.setAttribute('aria-label','Voir '+label.toLowerCase()+' en grand');
  link.append(img);figure.append(caption,link);grid.append(figure);
  const line=node('label'),radio=node('input');radio.type='radio';radio.name=id;radio.value=choice;
  radio.checked=r.chosen===choice;radio.disabled=choice==='enhanced'&&!r.result;
  radio.onchange=()=>{if(radio.checked)session.choose(slide,paths,choice);};
  line.append(radio,document.createTextNode(label));choices.append(line);radios[choice]=radio;
  return link;
 }
 const beforeLink=card('Original',before,'original'),afterLink=card('Amélioré',after,'enhanced'),sourceLink=card('Visuel préparé',sourceImage,'source');
 sourceLink.parentElement.hidden=true;radios.source.disabled=true;radios.source.parentElement.hidden=true;
 function showSource(){
  if(!alive||!r.source)return;
  sourceImage.src=url(r.source.blob);sourceLink.href=sourceImage.src;sourceLink.parentElement.hidden=false;
  radios.source.disabled=false;radios.source.parentElement.hidden=false;radios.source.checked=r.chosen==='source';
  radios.original.checked=r.chosen==='original';radios.enhanced.checked=r.chosen==='enhanced';
  choices.hidden=false;grid.classList.add('has-source');
 }
 function showResult(){
  if(!alive||!r.result)return;
  if(!afterLink.getAttribute('href')){after.src=url(r.result.blob);afterLink.href=after.src;}
  afterLink.parentElement.hidden=false;choices.hidden=false;radios.enhanced.disabled=false;
  const x=r.result;status.textContent=x.fromWidth+' × '+x.fromHeight+' → '+x.width+' × '+x.height+' px. Vérifiez le résultat et choisissez la version à utiliser.';
  button.hidden=true;
 }
 const searchHost=node('div');
 afterLink.parentElement.hidden=true;choices.hidden=true;wrap.append(grid,choices,status,prepare,searchHost,button);host.replaceChildren(wrap);
 const searchView=root.SableVisualSearch?.mount(searchHost,()=>session.original(slide,paths),source=>{
  session.selectSource(slide,paths,source);showSource();
  status.textContent='Visuel sélectionné · '+source.width+' × '+source.height+' px. Vérifiez le comparatif.';
 });
 session.original(slide,paths).then(blob=>{
  if(!alive)return;before.src=url(blob);beforeLink.href=before.src;button.disabled=false;prepare.disabled=false;showResult();showSource();
 }).catch(e=>{if(alive)status.textContent=e.message;});
 prepare.onclick=async()=>{
  prepare.disabled=true;
  try{
   const blob=await session.original(slide,paths),prepared=await root.SableVisualReview.open(blob,{title:'PowerPoint · diapositive '+slide});
   if(!alive||!prepared)return;
   session.selectSource(slide,paths,{...prepared,title:'PowerPoint · diapositive '+slide,sourcePage:''});showSource();
   status.textContent='Visuel préparé · '+prepared.width+' × '+prepared.height+' px. Vérifiez le comparatif.';
  }catch(e){if(alive)status.textContent=e.message||'Préparation impossible.';}
  finally{if(alive)prepare.disabled=false;}
 };
 button.onclick=async()=>{
  button.disabled=true;status.textContent='Amélioration en cours…';
  try{await session.enhance(slide,paths);showResult();}
  catch(e){if(alive){status.textContent=e.message||'Amélioration impossible. L’original est conservé.';button.disabled=false;}}
 };
 return {destroy(){alive=false;searchView?.destroy();for(const u of urls)URL.revokeObjectURL(u);urls=[];wrap.remove();}};
}
function mountBatch(host,session,plan){
 const rows=plan.filter(row=>row.imagePaths?.length);
 if(!rows.length){host.replaceChildren();return {destroy(){}};}
 const details=node('details','pptx-quality-batch'),summary=node('summary','','Comparer les visuels et rechercher sur Google Lens');
 const label=node('label','','Diapositive à vérifier'),select=node('select'),body=node('div');
 select.setAttribute('aria-label','Diapositive à vérifier');
 for(const row of rows){const o=node('option','','Diapositive '+row.number);o.value=String(row.number);select.append(o);}
 label.append(select);details.append(summary,label,body);host.replaceChildren(details);
 let view=null,current=null;
 function show(){
  if(!details.open)return;
  const row=rows.find(x=>String(x.number)===select.value);if(!row||current===row)return;
  view?.destroy();current=row;view=mount(body,session,row.number,row.imagePaths);
 }
 details.ontoggle=show;select.onchange=show;
 return {destroy(){view?.destroy();details.remove();}};
}
root.SablePptxQuality={createSession,mount,mountBatch,keyOf};
})(globalThis);





