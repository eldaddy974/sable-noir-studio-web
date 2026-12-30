/* Local, reversible preparation of a slide visual. No network requests. */
(function(root){
'use strict';
let active=null;
function node(tag,text,cls){
 const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n;
}
function button(text,cls='btn secondary'){const n=node('button',text,cls);n.type='button';return n;}
function open(blob,options={}){
 if(active)return Promise.reject(Error('Fermez la préparation du visuel en cours.'));
 if(!blob||!root.SablePackshot)return Promise.reject(Error('Visuel ou détourage indisponible.'));
 let method=options.method||(options.preferAI?'local':'auto');
 return new Promise((resolve,reject)=>{
  const dialog=node('dialog','','visual-review'),title=node('h2','Préparer le visuel'),description=node('p','Zoomez, vérifiez les contours et choisissez la version à placer sur la diapositive.','helper');
  title.id='visual-review-title';dialog.setAttribute('aria-labelledby',title.id);
  const name=node('p',options.title||'Visuel sélectionné','helper');
  if(options.preferAI&&!root.SableBirefnet?.enabled())description.textContent='L’IA locale fonctionne sans compte Adobe. Au premier usage, le modèle est téléchargé (environ 16 à 188 Mo selon le mode). Vérifiez le résultat avant de l’utiliser.';
  const controls=node('div','','visual-review-controls'),minus=button('−'),zoom=node('output','Ajusté'),plus=button('+'),fit=button('Ajuster'),native=button('Taille réelle');
  minus.setAttribute('aria-label','Réduire le zoom');plus.setAttribute('aria-label','Augmenter le zoom');
  controls.append(minus,zoom,plus,fit,native);
  const engineRow=node('div','','visual-review-controls');
  if(root.SableAiCutout?.methodControl)engineRow.append(root.SableAiCutout.methodControl(value=>{
   method=value;point=null;polygon=null;stopTrace();updateTabs();process();
  },method));
  if(root.SableAiCutout?.modeControl)engineRow.append(root.SableAiCutout.modeControl(()=>{
   if(method==='local'||(method==='auto'&&root.SableAiCutout.enabled()&&!root.SableBirefnet?.enabled()))process();
  }));
  const tabs=node('div','','visual-review-controls'),before=button('Original'),after=button('Détouré'),sampleButton=button('Choisir le fond');
  const trace=button('Tracer le contour'),undo=button('Retirer le dernier point'),complete=button('Terminer le contour');
 undo.hidden=complete.hidden=true;tabs.append(before,after,sampleButton,trace,undo,complete);
  const viewport=node('div','','visual-review-viewport'),stage=node('div','','visual-review-stage'),image=node('img');
  viewport.tabIndex=0;viewport.setAttribute('aria-label','Aperçu défilant du visuel');image.alt='Aperçu du visuel';
  const layer=node('div','','visual-review-layer'),outline=document.createElementNS('http://www.w3.org/2000/svg','svg');
  outline.setAttribute('viewBox','0 0 1000 1000');outline.setAttribute('preserveAspectRatio','none');outline.setAttribute('aria-hidden','true');outline.classList.add('visual-review-outline');
  layer.append(image,outline);stage.append(layer);viewport.append(stage);
  const settings=node('div','','visual-review-settings'),tolLabel=node('label','Tolérance du fond '),tol=node('input'),tolValue=node('output','36');
  tol.type='range';tol.min='0';tol.max='95';tol.value='36';tolLabel.append(tolValue,tol);
  const shadowLabel=node('label'),shadow=node('input');shadow.type='checkbox';shadow.checked=options.shadow!==false;
  shadowLabel.append(shadow,document.createTextNode(' Ajouter une ombre portée'));
  settings.append(tolLabel,shadowLabel);
  const status=node('p','','helper');status.setAttribute('role','status');
  const actions=node('div','','visual-review-controls'),cancel=button('Annuler'),retry=button('Relancer le détourage'),keep=button('Utiliser l’original'),apply=button(options.preview?'Afficher le détourage dans le comparatif':'Utiliser le PNG détouré','btn primary');
  apply.disabled=true;retry.hidden=true;keep.hidden=!!options.manual;actions.append(cancel,retry,keep,apply);
  dialog.append(title,name,description);
  if(root.SableAiCutout)dialog.append(engineRow);
  if(root.SableBirefnet)root.SableBirefnet.mountControl(dialog,enabled=>{
   method='auto';const select=engineRow.querySelector('select');if(select)select.value=method;point=null;polygon=null;stopTrace();updateTabs();process();
  });
  dialog.append(controls,tabs,viewport,settings);
  if(root.SableAdobeHandoff){
   const handoff=node('div');dialog.append(handoff);
   root.SableAdobeHandoff.mount(handoff,{title:options.title||'photo',getBlob:()=>blob,onImport:result=>{
    finish(result);
   }});
  }
  if(root.SableRemoveBgHandoff){
   const handoff=node('div');dialog.append(handoff);
   root.SableRemoveBgHandoff.mount(handoff,{title:options.title||'photo',getBlob:()=>blob,onImport:result=>finish(result)});
  }
  dialog.append(status,actions);
  let controller=null,alive=true,finished=false,generation=0,result=null,mode='original',sampling=false,tracing=false,polygon=null,points=[],point=null,scale=1,fitMode=true,originalURL='',resultURL='',w=0,h=0;
  const previous=document.activeElement;
  function revokeResult(){if(resultURL)URL.revokeObjectURL(resultURL);resultURL='';}
  function updateTabs(){
   before.setAttribute('aria-pressed',String(mode==='original'));after.setAttribute('aria-pressed',String(mode==='cutout'));
   after.disabled=!result;sampleButton.setAttribute('aria-pressed',String(sampling));
   sampleButton.textContent=sampling?'Annuler le choix du fond':'Choisir le fond';
   image.classList.toggle('is-sampling',sampling||tracing);
   trace.setAttribute('aria-pressed',String(tracing));undo.hidden=complete.hidden=!tracing;undo.disabled=!points.length;complete.disabled=points.length<3;
  }
  function drawOutline(){
   outline.replaceChildren();if(!tracing)return;
   const line=document.createElementNS('http://www.w3.org/2000/svg','polyline');
   line.setAttribute('points',points.map(p=>Math.round(p.x*1000)+','+Math.round(p.y*1000)).join(' '));
   outline.append(line);
   for(const p of points){const dot=document.createElementNS('http://www.w3.org/2000/svg','circle');dot.setAttribute('cx',String(p.x*1000));dot.setAttribute('cy',String(p.y*1000));dot.setAttribute('r','5');outline.append(dot);}
  }
  function stopTrace(){tracing=false;drawOutline();}
  function startTrace(){
   generation++;show('original');point=null;polygon=null;points=[];tracing=true;result=null;revokeResult();apply.disabled=true;drawOutline();updateTabs();
   status.textContent='Touchez successivement le bord du produit. Placez les points autour des écritures, puis terminez le contour.';
  }
  function displayScale(value){
   if(!w||!h)return;
   scale=Math.max(.02,Math.min(4,value));image.style.width=Math.max(1,Math.round(w*scale))+'px';image.style.height=Math.max(1,Math.round(h*scale))+'px';
   zoom.textContent=Math.round(scale*100)+' %';
  }
  function fitImage(){fitMode=true;if(w&&h)displayScale(Math.min(1,Math.max(1,viewport.clientWidth-16)/w,Math.max(1,viewport.clientHeight-16)/h));}
  function show(which){
   if(which==='cutout'&&!resultURL)return;
   mode=which;sampling=false;if(which==='cutout')stopTrace();updateTabs();
   image.onload=()=>{if(!alive)return;w=image.naturalWidth;h=image.naturalHeight;if(fitMode)fitImage();else displayScale(scale);};
   image.src=which==='cutout'?resultURL:originalURL;
  }
  async function process(){
   const run=++generation;retry.hidden=true;controller?.abort();controller=new AbortController();result=null;revokeResult();apply.disabled=true;updateTabs();
   if(mode==='cutout')show('original');
   status.textContent='Préparation du détourage…';
   try{
    const out=await root.SablePackshot.processBlob(blob,{tolerance:Number(tol.value),sample:point,polygon,shadow:shadow.checked,maxDimension:2400,method,signal:controller.signal,requireAI:method==='local'||(method==='auto'&&!!root.SableAiCutout?.enabled()&&!root.SableBirefnet?.enabled())});
    if(!alive||run!==generation)return;
    if(out.kind==='original'){status.textContent=out.reason+' Choisissez le fond ou tracez le contour pour réessayer.';retry.hidden=false;return;}
    result=out;resultURL=URL.createObjectURL(out.blob);apply.disabled=false;
    apply.textContent=options.acceptLabel||(options.preview?'Afficher le détourage dans le comparatif':out.shadowAdded?'Utiliser le PNG détouré avec ombre':'Utiliser le PNG détouré');
    status.textContent=out.reason;show('cutout');
   }catch(e){if(alive&&run===generation){status.textContent=e.message||'Détourage impossible. L’original reste disponible.';retry.hidden=false;}}
  }
  const progress=e=>{
   if(!alive||!root.SableAiCutout?.enabled())return;
   const d=e.detail;status.textContent=d.label+(d.total?' · '+Math.round(d.loaded/d.total*100)+' %':'')+'…';
  };
  root.addEventListener?.('sable-ai-cutout-progress',progress);
  const hrProgress=e=>{if(alive&&root.SableBirefnet?.enabled())status.textContent=e.detail.label;};
  root.addEventListener?.('sable-birefnet-progress',hrProgress);
  function finish(value,error){
   if(finished)return;finished=true;alive=false;generation++;controller?.abort();root.removeEventListener?.('sable-ai-cutout-progress',progress);root.removeEventListener?.('sable-birefnet-progress',hrProgress);
   if(dialog.open)dialog.close();dialog.remove();if(originalURL)URL.revokeObjectURL(originalURL);revokeResult();active=null;
   previous?.focus?.();if(error)reject(error);else resolve(value);
  }
  async function selected(useCutout){
   const selectedBlob=useCutout?result?.blob:blob;if(!selectedBlob)return;
   apply.disabled=keep.disabled=true;
   const url=URL.createObjectURL(selectedBlob),im=new Image();
   try{
    im.src=url;await im.decode();if(!alive)return;
    finish({blob:selectedBlob,width:im.naturalWidth,height:im.naturalHeight,kind:useCutout?'cutout':'original',shadowAdded:!!(useCutout&&result?.shadowAdded)});
   }catch{if(alive){status.textContent='Image illisible.';keep.disabled=false;apply.disabled=!result;}}
   finally{URL.revokeObjectURL(url);}
  }
  minus.onclick=()=>{fitMode=false;displayScale(scale/1.5);};plus.onclick=()=>{fitMode=false;displayScale(scale*1.5);};
  fit.onclick=fitImage;native.onclick=()=>{fitMode=false;displayScale(1);};
  before.onclick=()=>show('original');after.onclick=()=>show('cutout');
  sampleButton.onclick=()=>{if(sampling){sampling=false;updateTabs();return;}stopTrace();polygon=null;show('original');sampling=true;updateTabs();status.textContent='Touchez un point du fond sur l’image.';};
  image.onclick=e=>{
   if(!sampling&&!tracing)return;const rect=image.getBoundingClientRect();if(!rect.width||!rect.height)return;
   const p={x:Math.max(0,Math.min(1,(e.clientX-rect.left)/rect.width)),y:Math.max(0,Math.min(1,(e.clientY-rect.top)/rect.height))};
   if(tracing){if(points.length<150)points.push(p);drawOutline();updateTabs();return;}
   point=p;sampling=false;updateTabs();process();
  };
  trace.onclick=()=>{if(tracing){stopTrace();updateTabs();status.textContent='Tracé annulé.';}else startTrace();};
  undo.onclick=()=>{points.pop();drawOutline();updateTabs();};
  complete.onclick=()=>{if(points.length<3)return;polygon=points.slice();stopTrace();updateTabs();process();};
  tol.oninput=()=>{tolValue.textContent=tol.value;};tol.onchange=()=>{if(!tracing){polygon=null;point=null;process();}};shadow.onchange=()=>{if(!tracing)process();};
  retry.onclick=()=>process();cancel.onclick=()=>finish(null);keep.onclick=()=>selected(false);apply.onclick=()=>selected(true);
  dialog.addEventListener('cancel',e=>{e.preventDefault();finish(null);});
  dialog.addEventListener('close',()=>{if(!finished)finish(null);});
  document.body.append(dialog);active=dialog;
  try{originalURL=URL.createObjectURL(blob);dialog.showModal();show('original');if(options.manual)startTrace();else process();}
  catch(e){finish(null,e);}
 });
}
root.SableVisualReview={open};
})(globalThis);






