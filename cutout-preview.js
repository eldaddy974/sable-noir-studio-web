/* Large, aligned comparison of an imported image and its automatic cutout. */
(function(root){
'use strict';
let active=false;
function el(tag,text,cls){const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n;}
function btn(text,cls='btn secondary'){const n=el('button',text,cls);n.type='button';return n;}
function open(blob,options={}){
 if(active||!blob||!root.SablePackshot)return Promise.resolve(null);
 return new Promise(resolve=>{
  active=true;
  const previous=document.activeElement,dialog=el('dialog','','cutout-preview'),heading=el('h2','Comparer le détourage automatique');
  heading.id='cutout-preview-title';dialog.setAttribute('aria-labelledby',heading.id);
  const controls=el('div','','cutout-preview-controls'),minus=btn('−'),zoom=el('output','Ajusté'),plus=btn('+'),fit=btn('Ajuster'),native=btn('Taille réelle');
  minus.setAttribute('aria-label','Réduire le zoom');plus.setAttribute('aria-label','Augmenter le zoom');
  controls.append(minus,zoom,plus,fit,native);
  const engine=btn(''),engineHelp=el('small','Le mode léger est recommandé sur mobile. Le mode détaillé demande plus de mémoire. Les photos restent dans le navigateur.','helper'),engineRow=el('div','','cutout-preview-controls');
  function engineLabel(){if(!root.SableAiCutout)return;engine.className=root.SableAiCutout.enabled()?'btn secondary':'btn primary';engine.textContent=root.SableAiCutout.enabled()?'Utiliser le détourage classique':'Activer le détourage IA';}
  engineLabel();engineRow.append(engine);
  if(root.SableAiCutout?.modeControl)engineRow.append(root.SableAiCutout.modeControl(()=>{
   if(!root.SableAiCutout.enabled())return;
   revision++;pending=true;result=null;apply.disabled=true;run();
  }));
  engineRow.append(engineHelp);
  const grid=el('div','','cutout-preview-grid');
  function pane(label){
   const figure=el('figure'),caption=el('figcaption',label),viewport=el('div','','cutout-preview-viewport'),stage=el('div','','cutout-preview-stage'),image=el('img');
   image.alt=label;viewport.tabIndex=0;viewport.setAttribute('aria-label',label+' · défilement');
   stage.append(image);viewport.append(stage);figure.append(caption,viewport);grid.append(figure);return {viewport,image};
  }
  const before=pane('Original'),after=pane('Détouré automatiquement');
  const isolate=btn('Isoler un produit au toucher'),resetIsolation=btn('Retirer la sélection'),isolateHelp=el('small','Touchez le produit dans l’original pour le conserver. Si les produits se touchent, utilisez le tracé du contour.','helper'),isolationRow=el('div','','cutout-preview-controls');
  isolate.setAttribute('aria-pressed','false');resetIsolation.hidden=true;isolateHelp.hidden=true;isolationRow.append(isolate,resetIsolation,isolateHelp);
  let picking=false,componentPoint=null;
  const label=el('label','Tolérance du fond '),value=el('output'),range=el('input');range.type='range';range.min='0';range.max='95';range.step='1';
  const initial=Number(options.tolerance??36);range.value=String(Math.max(0,Math.min(95,Number.isFinite(initial)?initial:36)));value.textContent=range.value;label.append(value,range);
  const status=el('p','','helper');status.setAttribute('role','status');
  const actions=el('div','','cutout-preview-controls'),cancel=btn('Annuler'),apply=btn('Appliquer ce détourage','btn primary');apply.disabled=true;actions.append(cancel,apply);
  if(root.SableAiCutout)dialog.append(heading,engineRow);else dialog.append(heading);
  engineRow.hidden=!!root.SableBirefnet?.enabled();
  if(root.SableBirefnet)root.SableBirefnet.mountControl(dialog,enabled=>{
   engineRow.hidden=enabled;revision++;pending=true;result=null;apply.disabled=true;run();
  });
  dialog.append(controls,isolationRow,grid,label,status,actions);
  let alive=true,sourceURL='',resultURL='',timer=0,revision=0,busy=false,pending=false,result=null,scale=1,fitMode=true,syncing=false;
  const revoke=()=>{if(resultURL)URL.revokeObjectURL(resultURL);resultURL='';};
  let bounds=null,displayWidth=0,displayHeight=0;
  function fitScale(){
   const w=before.image.naturalWidth,h=before.image.naturalHeight;if(!w||!h)return 1;
   const b=bounds||{width:1,height:1};
   return Math.min(4,...[before,after].flatMap(p=>[
    Math.max(1,p.viewport.clientWidth-12)/(w*Math.max(.01,b.width)*1.2),
    Math.max(1,p.viewport.clientHeight-12)/(h*Math.max(.01,b.height)*1.2)]));
  }
  function renderScale(center=false){
   const w=before.image.naturalWidth,h=before.image.naturalHeight;if(!w||!h)return;
   const ratio=Math.max(.01,Math.min(8,16000/Math.max(w,h),fitMode?fitScale():scale));
   const oldW=displayWidth,oldH=displayHeight;
   const v=before.viewport;
   const b=bounds||{x:0,y:0,width:1,height:1};
   const cx=center||!oldW?b.x+b.width/2:(v.scrollLeft+v.clientWidth/2-Math.max(0,(v.clientWidth-oldW)/2))/oldW;
   const cy=center||!oldH?b.y+b.height/2:(v.scrollTop+v.clientHeight/2-Math.max(0,(v.clientHeight-oldH)/2))/oldH;
   displayWidth=Math.max(1,Math.round(w*ratio));displayHeight=Math.max(1,Math.round(h*ratio));
   syncing=true;
   for(const p of [before,after]){
    p.image.style.width=displayWidth+'px';p.image.style.height=displayHeight+'px';
    p.viewport.scrollLeft=Math.max(0,cx*displayWidth+Math.max(0,(p.viewport.clientWidth-displayWidth)/2)-p.viewport.clientWidth/2);
    p.viewport.scrollTop=Math.max(0,cy*displayHeight+Math.max(0,(p.viewport.clientHeight-displayHeight)/2)-p.viewport.clientHeight/2);
   }
   syncing=false;zoom.textContent=Math.round(ratio*100)+' %';
  }
  function changeScale(next){fitMode=false;scale=next;renderScale();}
  function zoomBy(factor){changeScale((fitMode?fitScale():scale)*factor);}
  minus.onclick=()=>zoomBy(1/1.5);plus.onclick=()=>zoomBy(1.5);fit.onclick=()=>{fitMode=true;renderScale(true);};native.onclick=()=>changeScale(1);
  before.image.onload=()=>renderScale(true);after.image.onload=()=>renderScale(fitMode);
  for(const [a,b] of [[before,after],[after,before]])a.viewport.addEventListener('scroll',()=>{
   if(syncing)return;syncing=true;
   const x=a.viewport.scrollLeft/Math.max(1,a.viewport.scrollWidth-a.viewport.clientWidth),y=a.viewport.scrollTop/Math.max(1,a.viewport.scrollHeight-a.viewport.clientHeight);
   b.viewport.scrollLeft=x*Math.max(0,b.viewport.scrollWidth-b.viewport.clientWidth);b.viewport.scrollTop=y*Math.max(0,b.viewport.scrollHeight-b.viewport.clientHeight);syncing=false;
  });
  async function run(){
   clearTimeout(timer);timer=0;if(!alive||busy)return;busy=true;pending=false;const id=revision,tolerance=Number(range.value);
   status.textContent='Calcul du détourage automatique…';apply.disabled=true;
   try{
    const useAI=!!root.SableAiCutout?.enabled()&&!options.sample;
    const out=await root.SablePackshot.processBlob(blob,{tolerance,sample:options.sample||null,shadow:options.shadow!==false,maxDimension:2400,preview:true,requireAI:useAI,forceAI:!!options.preferAI,componentPoint});
    if(!alive||id!==revision)return;
    revoke();result=null;
    if(out.kind==='original'||!out.previewBlob){after.image.removeAttribute('src');status.textContent=out.reason||'Détourage automatique indisponible.';return;}
    result=out;bounds=out.bounds||null;resultURL=URL.createObjectURL(out.previewBlob);after.image.src=resultURL;
    status.textContent=out.reason;apply.disabled=false;
   }catch(e){if(alive&&id===revision){result=null;status.textContent=e.message||'Détourage impossible.';}}
   finally{busy=false;if(alive&&(pending||id!==revision))run();}
  }
  const progress=e=>{
   if(!alive||!busy||!root.SableAiCutout?.enabled())return;
   const d=e.detail,percent=d.total?Math.round(d.loaded/d.total*100):0;
   status.textContent=d.label+(d.total?' · '+percent+' %':'')+'…';
  };
  root.addEventListener?.('sable-ai-cutout-progress',progress);
  const hrProgress=e=>{if(alive&&busy&&root.SableBirefnet?.enabled())status.textContent=e.detail.label;};
  root.addEventListener?.('sable-birefnet-progress',hrProgress);
  engine.onclick=()=>{
   if(!root.SableAiCutout)return;
   root.SableAiCutout.setEnabled(!root.SableAiCutout.enabled());engineLabel();
   revision++;pending=true;result=null;apply.disabled=true;run();
  };
  function setPicking(value){
   picking=value;isolate.setAttribute('aria-pressed',String(value));isolateHelp.hidden=!value;
   before.image.style.cursor=value?'crosshair':'';resetIsolation.hidden=!componentPoint;
  }
  isolate.onclick=()=>{setPicking(!picking);if(picking){status.textContent='Touchez le produit à conserver dans l’image originale.';before.image.scrollIntoView?.({block:'nearest'});}};
  before.image.addEventListener('click',e=>{
   if(!picking)return;const r=before.image.getBoundingClientRect();if(!r.width||!r.height)return;
   componentPoint={x:Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)),y:Math.max(0,Math.min(1,(e.clientY-r.top)/r.height))};
   setPicking(false);revision++;pending=true;apply.disabled=true;run();
  });
  resetIsolation.onclick=()=>{componentPoint=null;setPicking(false);revision++;pending=true;apply.disabled=true;run();};
  range.oninput=()=>{value.textContent=range.value;revision++;pending=true;apply.disabled=true;status.textContent='Mise à jour de l’aperçu…';clearTimeout(timer);timer=setTimeout(run,180);};
  range.onchange=()=>{clearTimeout(timer);if(pending)run();};
  function finish(out){
   if(!alive)return;alive=false;clearTimeout(timer);root.removeEventListener?.('sable-ai-cutout-progress',progress);root.removeEventListener?.('sable-birefnet-progress',hrProgress);if(dialog.open)dialog.close();dialog.remove();if(sourceURL)URL.revokeObjectURL(sourceURL);revoke();active=false;previous?.focus?.();resolve(out);
  }
  cancel.onclick=()=>finish(null);apply.onclick=()=>{if(result&&!apply.disabled)finish({result,tolerance:Number(range.value),sample:options.sample||null});};
  dialog.addEventListener('cancel',e=>{e.preventDefault();finish(null);});dialog.addEventListener('close',()=>finish(null));
  document.body.append(dialog);
  try{sourceURL=URL.createObjectURL(blob);dialog.showModal();before.image.src=sourceURL;if(options.startPicking){setPicking(true);status.textContent='Touchez le produit à conserver dans l’image originale.';}run();}catch{finish(null);}
 });
}
root.SableCutoutPreview={open};
})(globalThis);


