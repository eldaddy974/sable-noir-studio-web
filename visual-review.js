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
 return new Promise((resolve,reject)=>{
  const dialog=node('dialog','','visual-review'),title=node('h2','Préparer le visuel'),description=node('p','Zoomez, vérifiez les contours et choisissez la version à placer sur la diapositive.','helper');
  title.id='visual-review-title';dialog.setAttribute('aria-labelledby',title.id);
  const name=node('p',options.title||'Visuel sélectionné','helper');
  const controls=node('div','','visual-review-controls'),minus=button('−'),zoom=node('output','Ajusté'),plus=button('+'),fit=button('Ajuster'),native=button('Taille réelle');
  minus.setAttribute('aria-label','Réduire le zoom');plus.setAttribute('aria-label','Augmenter le zoom');
  controls.append(minus,zoom,plus,fit,native);
  const tabs=node('div','','visual-review-controls'),before=button('Original'),after=button('Détouré'),sampleButton=button('Choisir le fond');
  tabs.append(before,after,sampleButton);
  const viewport=node('div','','visual-review-viewport'),stage=node('div','','visual-review-stage'),image=node('img');
  viewport.tabIndex=0;viewport.setAttribute('aria-label','Aperçu défilant du visuel');image.alt='Aperçu du visuel';stage.append(image);viewport.append(stage);
  const settings=node('div','','visual-review-settings'),tolLabel=node('label','Tolérance du fond '),tol=node('input'),tolValue=node('output','36');
  tol.type='range';tol.min='8';tol.max='95';tol.value='36';tolLabel.append(tolValue,tol);
  const shadowLabel=node('label'),shadow=node('input');shadow.type='checkbox';shadow.checked=true;
  shadowLabel.append(shadow,document.createTextNode(' Ajouter une ombre portée'));
  settings.append(tolLabel,shadowLabel);
  const status=node('p','','helper');status.setAttribute('role','status');
  const actions=node('div','','visual-review-controls'),cancel=button('Annuler'),keep=button('Utiliser l’original'),apply=button('Utiliser le PNG détouré','btn primary');
  apply.disabled=true;actions.append(cancel,keep,apply);
  dialog.append(title,name,description,controls,tabs,viewport,settings,status,actions);
  let alive=true,finished=false,generation=0,result=null,mode='original',sampling=false,point=null,scale=1,fitMode=true,originalURL='',resultURL='',w=0,h=0;
  const previous=document.activeElement;
  function revokeResult(){if(resultURL)URL.revokeObjectURL(resultURL);resultURL='';}
  function updateTabs(){
   before.setAttribute('aria-pressed',String(mode==='original'));after.setAttribute('aria-pressed',String(mode==='cutout'));
   after.disabled=!result;sampleButton.setAttribute('aria-pressed',String(sampling));
   sampleButton.textContent=sampling?'Annuler le choix du fond':'Choisir le fond';
   image.classList.toggle('is-sampling',sampling);
  }
  function displayScale(value){
   if(!w||!h)return;
   scale=Math.max(.02,Math.min(4,value));image.style.width=Math.max(1,Math.round(w*scale))+'px';image.style.height=Math.max(1,Math.round(h*scale))+'px';
   zoom.textContent=Math.round(scale*100)+' %';
  }
  function fitImage(){fitMode=true;if(w&&h)displayScale(Math.min(1,Math.max(1,viewport.clientWidth-16)/w,Math.max(1,viewport.clientHeight-16)/h));}
  function show(which){
   if(which==='cutout'&&!resultURL)return;
   mode=which;sampling=false;updateTabs();
   image.onload=()=>{if(!alive)return;w=image.naturalWidth;h=image.naturalHeight;if(fitMode)fitImage();else displayScale(scale);};
   image.src=which==='cutout'?resultURL:originalURL;
  }
  async function process(){
   const run=++generation;result=null;revokeResult();apply.disabled=true;updateTabs();
   if(mode==='cutout')show('original');
   status.textContent='Préparation du détourage…';
   try{
    const out=await root.SablePackshot.processBlob(blob,{tolerance:Number(tol.value),sample:point,shadow:shadow.checked,maxDimension:2400});
    if(!alive||run!==generation)return;
    if(out.kind==='original'){status.textContent=out.reason+' Choisissez un point du fond pour réessayer.';return;}
    result=out;resultURL=URL.createObjectURL(out.blob);apply.disabled=false;
    apply.textContent=out.shadowAdded?'Utiliser le PNG détouré avec ombre':'Utiliser le PNG détouré';
    status.textContent=out.reason;show('cutout');
   }catch(e){if(alive&&run===generation)status.textContent=e.message||'Détourage impossible. L’original reste disponible.';}
  }
  function finish(value,error){
   if(finished)return;finished=true;alive=false;generation++;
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
  sampleButton.onclick=()=>{if(sampling){sampling=false;updateTabs();return;}show('original');sampling=true;updateTabs();status.textContent='Touchez un point du fond sur l’image.';};
  image.onclick=e=>{
   if(!sampling)return;const rect=image.getBoundingClientRect();if(!rect.width||!rect.height)return;
   point={x:Math.max(0,Math.min(1,(e.clientX-rect.left)/rect.width)),y:Math.max(0,Math.min(1,(e.clientY-rect.top)/rect.height))};
   sampling=false;updateTabs();process();
  };
  tol.oninput=()=>{tolValue.textContent=tol.value;};tol.onchange=process;shadow.onchange=process;
  cancel.onclick=()=>finish(null);keep.onclick=()=>selected(false);apply.onclick=()=>selected(true);
  dialog.addEventListener('cancel',e=>{e.preventDefault();finish(null);});
  dialog.addEventListener('close',()=>{if(!finished)finish(null);});
  document.body.append(dialog);active=dialog;
  try{originalURL=URL.createObjectURL(blob);dialog.showModal();show('original');process();}
  catch(e){finish(null,e);}
 });
}
root.SableVisualReview={open};
})(globalThis);
