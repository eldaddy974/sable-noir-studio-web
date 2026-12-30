/* Compare the PowerPoint image with a chosen source before preparing it. */
(function(root){
'use strict';
function node(tag,text,cls){const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n;}
function button(text,cls='btn secondary'){const n=node('button',text,cls);n.type='button';return n;}
function openZoom(items){
 if(!items.length||items.some(x=>!x.blob&&!x.url))return;
 const dialog=node('dialog','','compare-zoom'),heading=node('h2',items.length>1?'Comparer en grand':items[0].label),bar=node('div','','visual-review-controls');
 const minus=button('−'),value=node('output','Ajusté'),plus=button('+'),fit=button('Ajuster'),native=button('Taille réelle'),close=button('Fermer');
 minus.setAttribute('aria-label','Réduire le zoom');plus.setAttribute('aria-label','Augmenter le zoom');
 bar.append(minus,value,plus,fit,native,close);
 const grid=node('div','','compare-zoom-grid'),previous=document.activeElement,urls=[];
 let scale=1,fitMode=true,nativeMode=false,done=false,syncing=false;
 const panes=items.map(item=>{
  const figure=node('figure'),caption=node('figcaption',item.label),viewport=node('div','','compare-zoom-viewport'),stage=node('div','','compare-zoom-stage'),img=node('img');
  img.alt=item.label;viewport.tabIndex=0;stage.append(img);viewport.append(stage);figure.append(caption,viewport);grid.append(figure);
  urls.push(item.blob?URL.createObjectURL(item.blob):'');img.referrerPolicy='no-referrer';return {viewport,img,source:item.url};
 });
 dialog.append(heading,bar,grid);
 function display(s,center=false){
  const old=scale;scale=Math.max(.02,Math.min(4,s));
  for(const {img,viewport} of panes){
   if(!img.naturalWidth)continue;
   const fitScale=Math.min(1,Math.max(1,viewport.clientWidth-12)/img.naturalWidth,Math.max(1,viewport.clientHeight-12)/img.naturalHeight);
   const ratio=items.length>1&&!nativeMode?fitScale*scale:scale,previousRatio=items.length>1&&!nativeMode?fitScale*old:old;
   const x=(viewport.scrollLeft+viewport.clientWidth/2)/previousRatio,y=(viewport.scrollTop+viewport.clientHeight/2)/previousRatio;
   img.style.width=Math.max(1,Math.round(img.naturalWidth*ratio))+'px';img.style.height=Math.max(1,Math.round(img.naturalHeight*ratio))+'px';
   viewport.scrollLeft=center?Math.max(0,x*ratio-viewport.clientWidth/2):0;
   viewport.scrollTop=center?Math.max(0,y*ratio-viewport.clientHeight/2):0;
  }
  value.textContent=Math.round(scale*100)+' %';
 }
 function fitImage(){
  fitMode=true;nativeMode=false;const sizes=panes.filter(p=>p.img.naturalWidth).map(({img,viewport})=>Math.min(Math.max(1,viewport.clientWidth-12)/img.naturalWidth,Math.max(1,viewport.clientHeight-12)/img.naturalHeight));
  if(sizes.length)display(items.length>1?1:Math.min(1,...sizes));
 }
 function cleanup(){if(done)return;done=true;for(const url of urls)if(url)URL.revokeObjectURL(url);dialog.remove();previous?.focus?.();}
 minus.onclick=()=>{fitMode=false;display(scale/1.5,true);};plus.onclick=()=>{fitMode=false;display(scale*1.5,true);};
 fit.onclick=fitImage;native.onclick=()=>{fitMode=false;nativeMode=true;display(1);};close.onclick=()=>dialog.close();
 dialog.addEventListener('close',cleanup);
 document.body.append(dialog);
 try{
  dialog.showModal();
  panes.forEach(({img,viewport},i)=>{
   if(panes.length>1)viewport.addEventListener('scroll',()=>{
    if(syncing)return;const other=panes[1-i].viewport;
    const rx=viewport.scrollLeft/Math.max(1,viewport.scrollWidth-viewport.clientWidth),ry=viewport.scrollTop/Math.max(1,viewport.scrollHeight-viewport.clientHeight);
    const x=rx*Math.max(0,other.scrollWidth-other.clientWidth),y=ry*Math.max(0,other.scrollHeight-other.clientHeight);
    if(Math.abs(other.scrollLeft-x)>1||Math.abs(other.scrollTop-y)>1){syncing=true;other.scrollLeft=x;other.scrollTop=y;syncing=false;}
   });
   img.onload=()=>{if(fitMode)fitImage();else display(scale);};img.onerror=()=>{value.textContent='Image illisible';};img.src=urls[i]||panes[i].source;
  });
 }catch(e){cleanup();throw e;}
}
function zoom(blob,label){return openZoom([{blob,label}]);}
function zoomPair(original,candidate){return openZoom([{blob:original,label:'Visuel original'},{blob:candidate?.blob,url:candidate?.previewURL,label:candidate?.title||'Résultat Google Lens'}]);}
function mount(host,getOriginal,onUse,options={}){
 let alive=true,load=0,original=null,candidate=null,originalURL='',candidateURL='',working=false,preparedCandidate=null,preparedSource=null;
 const section=node('section','','visual-compare'),heading=node('h3','2. Comparer les visuels');
 const help=node('p','Choisissez un résultat Lens pour l’afficher à côté de l’original. Zoomez sur chaque image, puis préparez celle qui convient.','helper');
 const grid=node('div','','visual-compare-grid'),status=node('p','','helper');status.setAttribute('role','status');
 function card(label,empty,side){
  const figure=node('figure'),caption=node('figcaption',label),area=node('div','','visual-compare-image'),img=node('img'),placeholder=node('span',empty);
  img.alt=label;img.hidden=true;area.append(img,placeholder);
  const enlarge=button('Voir en grand · '+side);enlarge.disabled=true;
  const prepare=button('Détourer et ajouter une ombre','btn primary wide');prepare.disabled=true;
  figure.append(caption,area,enlarge,prepare);grid.append(figure);return {figure,caption,img,placeholder,enlarge,prepare};
 }
 const before=card(options.originalLabel||'Visuel original','Chargement du visuel…','gauche'),after=card('Résultat Google Lens','Choisissez un résultat ci-dessous.','droite');
 if(options.allowOriginal===false)before.prepare.hidden=true;
 const keep=button('Garder le visuel PowerPoint','btn primary wide');keep.hidden=!options.onUseOriginal;keep.disabled=true;before.figure.append(keep);
 keep.onclick=()=>{if(original&&options.onUseOriginal){options.onUseOriginal();status.textContent='Visuel PowerPoint sélectionné.';}};
 const accept=button('Choisir ce visuel détouré','btn primary wide');accept.hidden=true;after.figure.append(accept);
 const both=button('Voir les deux en grand');both.disabled=true;
 section.append(heading,help,grid,both,status);host.append(section);
 function revoke(which){const u=which==='original'?originalURL:candidateURL;if(u)URL.revokeObjectURL(u);if(which==='original')originalURL='';else candidateURL='';}
 function paint(card,blob,which){
  revoke(which);
  if(!blob){card.img.removeAttribute('src');card.img.hidden=true;card.placeholder.hidden=false;card.enlarge.disabled=card.prepare.disabled=true;return;}
  const u=URL.createObjectURL(blob);if(which==='original')originalURL=u;else candidateURL=u;
  card.img.onerror=null;card.img.src=u;card.img.hidden=false;card.placeholder.hidden=true;card.enlarge.disabled=false;card.prepare.disabled=working;
 }
 async function refresh(){
  const id=++load;
  try{
   const blob=await getOriginal();if(!alive||id!==load||!blob||blob===original)return;
   original=blob;paint(before,blob,'original');keep.disabled=false;both.disabled=!(candidate||preparedCandidate);
  }catch(e){if(alive&&id===load)before.placeholder.textContent=e.message||'Original indisponible.';}
 }
 function clearPrepared(){preparedCandidate=null;preparedSource=null;accept.hidden=true;accept.disabled=false;after.prepare.textContent='Détourer et ajouter une ombre';}
 function setCandidate(source){
  if(!alive||(!source?.blob&&!source?.previewURL))return;
  clearPrepared();candidate=source;after.caption.textContent=source.title||'Résultat Google Lens';
  if(source.blob)paint(after,source.blob,'candidate');
  else{
   revoke('candidate');after.img.hidden=false;after.placeholder.hidden=true;after.enlarge.disabled=false;after.prepare.disabled=true;
   after.img.referrerPolicy='no-referrer';
   after.img.onerror=()=>{
    if(source.thumbnailURL&&source.previewURL!==source.thumbnailURL){source.previewURL=source.thumbnailURL;after.img.src=source.thumbnailURL;return;}
    after.img.hidden=true;after.placeholder.hidden=false;after.placeholder.textContent='Aperçu indisponible. Importez le fichier source.';after.enlarge.disabled=true;
   };
   after.img.src=source.previewURL;
  }
  both.disabled=!original;options.onPreview?.(source);
  status.textContent=source.blob?(source.width&&source.height?source.width+' × '+source.height+' px. ':'')+(Math.max(source.width||0,source.height||0)>0&&Math.max(source.width||0,source.height||0)<800?'Définition limitée. Vérifiez les détails avant détourage.':'Zoomez pour vérifier les détails.'):'Aperçu du résultat. Récupération du fichier source en cours…';
 }
 async function prepare(which){
  if(working||!alive)return;
  const source=which==='prepared'?preparedSource:which==='original'?{blob:original,title:'Visuel original',sourcePage:'',isOriginal:true}:candidate;
  if(!source?.blob)return;
  working=true;before.prepare.disabled=after.prepare.disabled=true;
  try{
   const prepared=await root.SableVisualReview.open(source.blob,{title:source.title||'Visuel choisi',preview:true,method:root.SableBirefnet?.enabled()?'birefnet':'local'});
   if(!alive||!prepared)return;
   preparedSource=source;preparedCandidate={...source,...prepared};
   paint(after,prepared.blob,'candidate');after.caption.textContent=prepared.kind==='original'?'Aperçu du visuel original':'Aperçu du détourage';
   accept.textContent=prepared.kind==='original'?'Choisir ce visuel':'Choisir ce visuel détouré';
   after.prepare.textContent='Reprendre le détourage';accept.hidden=false;both.disabled=!original;
   options.onPreview?.(null);status.textContent='Vérifiez le détourage à droite, puis choisissez ce visuel · '+prepared.width+' × '+prepared.height+' px.';
  }catch(e){if(alive)status.textContent=e.message||'Préparation impossible.';}
  finally{working=false;if(alive){before.prepare.disabled=!original||options.allowOriginal===false;after.prepare.disabled=!(preparedSource||candidate)?.blob;}}
 }
 accept.onclick=async()=>{if(!preparedCandidate||working)return;accept.disabled=true;try{await onUse(preparedCandidate);if(alive)status.textContent='Visuel détouré sélectionné · '+preparedCandidate.width+' × '+preparedCandidate.height+' px.';}catch(e){if(alive)status.textContent=e.message||'Sélection impossible.';}finally{accept.disabled=false;}};
 both.onclick=()=>zoomPair(original,preparedCandidate||candidate);
 before.enlarge.onclick=()=>zoom(original,'Visuel de gauche · '+before.caption.textContent);
 after.enlarge.onclick=()=>{const c=preparedCandidate||candidate;return openZoom([{blob:c?.blob,url:c?.previewURL,label:'Visuel de droite · '+(preparedCandidate?'Aperçu du détourage':c?.title||'Résultat Google Lens')}]);};
 before.prepare.onclick=()=>prepare('original');after.prepare.onclick=()=>prepare(preparedSource?'prepared':'candidate');
 function clearCandidate(){clearPrepared();candidate=null;both.disabled=true;paint(after,null,'candidate');after.caption.textContent='Résultat Google Lens';after.placeholder.textContent='Choisissez un résultat ci-dessous.';options.onPreview?.(null);status.textContent='';}
 function reset(){load++;original=null;keep.disabled=true;clearCandidate();paint(before,null,'original');
  before.placeholder.textContent='Chargement du visuel…';after.placeholder.textContent='Choisissez un résultat ci-dessous.';
  after.caption.textContent='Résultat Google Lens';status.textContent='';}
 function destroy(){alive=false;load++;revoke('original');revoke('candidate');section.remove();}
 refresh();
 return {refresh,setCandidate,clearCandidate,reset,destroy,
  loading(title){clearCandidate();after.caption.textContent=title||'Résultat Google Lens';after.placeholder.textContent='Chargement du fichier source…';status.textContent='La miniature ne sera pas utilisée pour le détourage.';section.scrollIntoView({block:'nearest',behavior:'smooth'});},
  unavailable(){clearCandidate();after.placeholder.textContent='Fichier source inaccessible. Ouvrez la source et importez son image.';status.textContent='Aucun fichier source chargé.';},
  show(){section.scrollIntoView({block:'nearest',behavior:'smooth'});}
 };
}
root.SableVisualCompare={mount,zoom,zoomPair,openZoom};
})(globalThis);
