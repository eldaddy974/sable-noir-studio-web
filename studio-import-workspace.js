/* Shared, single-list PowerPoint review for Oté promotions and yellow labels. */
(function(root){
'use strict';
const A=root.SableAd;
const make=(tag,cls='',text='')=>{const el=document.createElement(tag);if(cls)el.className=cls;if(text)el.textContent=text;return el;};
const button=(text,cls='btn secondary')=>{const b=make('button',cls,text);b.type='button';return b;};
const specs={
 ote:[['product','Nom du produit',110,true],['capacity','Contenance ou nombre d’unités',55],['price','Prix de vente',24],['oldPrice','Ancien prix',24],['hook','Mois ou accroche',90],['notes','Mentions',180,true],['signature','Signature',90]],
 yellow:[['brand','Marque',45],['name','Nom du produit',100,true],['price','Prix de vente',12],['old','Ancien prix',12],['quantity','Contenance ou texte',55],['unit','Unité',12],['note','Mention complémentaire',85,true]]
};
function fields(row,kind){return kind==='ote'?row.ad.fields:row.fields;}
function problems(row,kind){
 const f=fields(row,kind),name=kind==='ote'?f.product:f.name,old=kind==='ote'?f.oldPrice:f.old;
 const result=[];
 if(!String(name||'').trim())result.push('Nom du produit à renseigner.');
 const price=A.parsePrice(f.price),previous=old?A.parsePrice(old):null;
 if(price===null)result.push('Prix de vente à renseigner ou à corriger.');
 if(old&&(previous===null||price!==null&&previous<=price))result.push('Vérifiez l’ancien prix, qui doit dépasser le prix de vente.');
 if(kind==='ote'&&row.ad.capacityUnit!=='free'&&f.capacity&&!A.validQuantity(A.quantityParts(f.capacity).value,row.ad.capacityUnit))result.push('Vérifiez la contenance ou choisissez le texte libre.');
 if(kind==='yellow'&&f.quantity&&f.unit!=='free'&&!A.validQuantity(f.quantity,f.unit))result.push('Vérifiez la contenance ou choisissez le texte libre.');
 return result;
}
function mount(host,{doc=null,rows,kind,fileName='',actions=[],onChange=()=>{},initialZip=null,footerExtra=null,getDuration=()=>8,externalZip=false,onBusy=()=>{}}){
 if(!host||!rows?.length)return null;
 const session=doc?root.SablePptxQuality.createSession(doc):null;
 let index=0,alive=true,revision=0,paintRevision=0,zip=null,zipRevision=0,busy=false,dirty=!!doc,searchView=null,urls=[],timer=null,zipName='';
 const choices=rows.map(r=>({type:'powerpoint',mediaId:(r.ad||r).mediaId||null,blob:null,name:''}));
 const originalCache=new Map(),imageCache=new Map(),materialized=new Map(),listButtons=[],suggestions=new Map();
 let matching=false,stopMatching=false,matchRevision=0,autoRevision=0,fullscreen=null,titleTimer=null,selectionRevision=0,pendingSelection=null;const autoTried=new Set();
 const wrap=make('section','import-workspace'),head=make('div','iw-heading'),heading=make('h3','','Vérifier les créations'),count=make('p','helper');
 head.append(heading,count);
 const grid=make('div','iw-grid'),nav=make('nav','iw-nav'),list=make('div','iw-list'),nextBad=button('Premier à vérifier'),editor=make('section','iw-editor'),preview=make('section','iw-preview');
 nav.setAttribute('aria-label','Diapositives');nav.append(make('h4','','Diapositives'),nextBad,list);
 const editTitle=make('h4'),editFields=make('div','iw-fields'),warn=make('div','iw-warnings');
 editor.append(editTitle,editFields,warn);
 const canvas=make('canvas','iw-ad-preview');canvas.width=kind==='yellow'?626:640;canvas.height=kind==='yellow'?358:360;
 const retained=make('p','iw-retained'),stage=make('div','iw-slide-stage'),inspector=make('section','iw-inspector');
 stage.append(canvas);preview.append(make('h4','','Aperçu final'),stage,inspector,retained);
 inspector.hidden=true;let zoneEditor=null,activeZone=null,appearance=null,styleButton=null;
 const L=root.SableProductLayers;
 let displayedPicture=null,directTuning=null;
 const storedLayers=L.cachedLoader(id=>imageFor(null,state.media.find(m=>m.id===id)?.url||''));
 const uploadCache=new WeakMap();
 async function uploadLayer(blob,name){if(uploadCache.has(blob))return uploadCache.get(blob);
  const promise=api('/api/media?name='+encodeURIComponent((name||'Produit').slice(0,160)),{method:'POST',headers:{'Content-Type':blob.type},body:blob}).then(m=>m.id).catch(e=>{uploadCache.delete(blob);throw e;});
  uploadCache.set(blob,promise);return promise;
 }
 function localLayers(i){return choices[i].layerDraft||storedLayers.peek(rows[i].ad||{});}
 async function readyLayers(i){const c=choices[i];return c.layerDraft||await storedLayers.ready(rows[i].ad||{});}
 async function safeLayers(i){try{return await readyLayers(i);}catch{if(i===index)report('Un produit est inaccessible. Réessayez le chargement.');return null;}}
 async function editLayers(){
  const i=index,r=rows[i],c=choices[i];try{
   const blob=await blobFor(i),url=remoteFor(i),image=r.ad.visualLayers?.length||c.layerDraft?.length?null:await L.retry(()=>imageFor(blob,url));
   const initial=c.layerDraft||await L.initial(r.ad,image,id=>imageFor(null,state.media.find(m=>m.id===id)?.url||''));
   const reference=async()=>blob||await mediaBlob(url);
   await L.open({ad:r.ad,initial,reference:(blob||url)?reference:null,replaceReference:!c.layerDraft&&!r.ad.visualLayers?.length,
    onApply:async list=>{if(!alive)return;
     const choice={...c,layerDraft:list};
     if(c.type==='none'||(!blob&&!url)){choice.type='file';choice.blob=list[0].blob||null;choice.name=list[0].name;}
     choices[i]=choice;r.ad.visualLayers=[];materialized.delete(i);changed();if(index===i)paint(i);
    }});
  }catch(e){report(e.message);}
 }
 if(kind==='ote'){const layersButton=button('Ajuster chaque produit','btn secondary');preview.insertBefore(layersButton,inspector);layersButton.onclick=editLayers;}
 const visualButton=button('Couleurs et taille du visuel','btn secondary vw-launch');preview.insertBefore(visualButton,inspector);
 let displayedImage=false;
 function directEntries(){
  if(kind!=='ote')return [];
  const c=choices[index],r=rows[index];
  if(c.layerDraft?.length)return c.layerDraft;
  if(r.ad.visualLayers?.length)return storedLayers.peek(r.ad)||[];
  return displayedPicture?L.single(r.ad,displayedPicture,canvas.getContext('2d')):[];
 }
 function changeDirect(l){
  const r=rows[index];if(!choices[index].layerDraft?.length&&!r.ad.visualLayers?.length)
   L.applySingle(r.ad,l.image,l.frame,canvas.getContext('2d'));
 }
 const directLayers=kind==='ote'?L.attach(canvas,{entries:directEntries,change:changeDirect,redraw:()=>paint(index),commit:()=>changed()}):null;
 if(kind==='ote'){
  const tuningHost=make('div');preview.insertBefore(tuningHost,inspector);
  directTuning=L.tuning(tuningHost,{entries:directEntries,selected:()=>directLayers.selected(),change:changeDirect,commit:()=>changed(),redraw:()=>paint(index)});
 }


 visualButton.onclick=()=>openVisual('style');
 function openVisual(zone){
  if(kind==='ote'&&zone==='image')return editLayers();
  const i=index,r=rows[i],ad=kind==='ote',format={hasContent,normalizePrice,displayNote,unitPrices,labelHeadings:A.labelHeadings};
  const get=()=>ad?r.ad:{...r.fields,...(r.labelStyle||{}),type:'price'};
  const change=part=>{if(ad)Object.assign(r.ad,part);else r.labelStyle={...r.labelStyle,...part};changed();styleView?.sync();paint(i);};
  root.SableVisualWorkbench.open({kind:ad?'ad':'yellow',initialZone:zone,get,change,openProducts:ad?editLayers:null,hasImage:()=>displayedImage,
   textFieldFor:key=>{
    const fieldKey=ad?key:({product:'name',price:'price',oldPrice:'old',notes:'note',brand:'brand'})[key];
    const input=fieldKey&&editFields.querySelector('[data-field="'+fieldKey+'"]');if(!input)return null;
    return {label:root.SableSlideEditor.labels[key]||'Texte',multiline:input.tagName==='TEXTAREA',max:input.maxLength,
     get:()=>input.value,set:v=>{input.value=v;input.dispatchEvent(new Event('input',{bubbles:true}));}};
   },
   render:async c=>{const blob=await blobFor(i),img=await imageFor(blob,remoteFor(i));
    if(ad){const model={...r.ad,template:r.ad.fields.oldPrice?'crossed':'price'};A.render(c.getContext('2d'),model,img,{placeholders:true,productLayers:await readyLayers(i)});}
    else await root.SableLabelStyle.renderPreview(c,{...emptyLabel(),...r.fields,...r.labelStyle,type:'price',name:r.fields.name||'Nom du produit',price:r.fields.price||'12,99'},format,img);
   },
   applyAll:()=>{const current=get();if(ad){const style=root.SableAdControls.styleOf(current);for(const row of rows)Object.assign(row.ad,style);}
    else for(const row of rows)row.labelStyle={...row.labelStyle,colors:{...current.colors}};
    changed();styleView?.sync();paint(i);},
   onClose:()=>{zoneEditor?.setActive(null);paint(i);}});
 }
 if(kind==='ote'&&root.SableSlideEditor){
  stage.classList.add('iw-slide-editable');
  zoneEditor=root.SableSlideEditor.mount(stage,{onSelect:key=>openVisual(key)});
  stage.after(make('p','iw-slide-hint','Cliquez sur une zone de la diapositive pour la modifier.'));
 }
 function openZone(key){
  activeZone=key;zoneEditor?.setActive(key);inspector.replaceChildren();inspector.hidden=false;
  const title=make('strong','',root.SableSlideEditor.labels[key]||key),close=button('Fermer');close.onclick=()=>{activeZone=null;zoneEditor?.setActive(null);inspector.hidden=true;};
  const bar=make('div','iw-inspector-head');bar.append(title,close);inspector.append(bar);
  const color=button(key==='image'?'Ajuster taille et orientation':'Régler la couleur de cette zone');
  color.onclick=()=>openVisual(key);inspector.append(color);
  if(key==='style'){inspector.hidden=true;activeZone=null;zoneEditor?.setActive(null);openVisual(key);return;}
  if(key==='image'){
   const pick=button('Choisir dans le ZIP'),upload=button('Importer une image'),restore=button('Garder le visuel PowerPoint');
   pick.onclick=()=>{zipManual.open=true;zipManual.scrollIntoView({block:'nearest'});};upload.onclick=()=>file.click();restore.onclick=()=>keep.click();
   inspector.append(pick,upload,restore);return;
  }
  for(const fieldKey of key==='product'?['product','capacity']:[key]){
   const field=editFields.querySelector('[data-field="'+fieldKey+'"]');if(!field)continue;
   const line=make('label','iw-field'),caption=make('span','',root.SableSlideEditor.labels[fieldKey]||fieldKey);
   const input=make(field.tagName==='TEXTAREA'?'textarea':'input');input.value=field.value;input.maxLength=field.maxLength>0?field.maxLength:180;
   if(field.inputMode)input.inputMode=field.inputMode;
   if(input.tagName==='TEXTAREA')input.rows=2;
   input.oninput=()=>{field.value=input.value;field.dispatchEvent(new Event('input',{bubbles:true}));};
   input.onblur=()=>{field.dispatchEvent(new Event('blur'));input.value=field.value;};
   line.append(caption,input);inspector.append(line);
  }
  inspector.querySelector('input,textarea')?.focus({preventScroll:true});
 }
 function syncInspector(){
  if(!activeZone||inspector.hidden)return;
  for(const input of inspector.querySelectorAll('input,textarea')){
   const label=input.parentElement.querySelector('span')?.textContent,key=Object.keys(root.SableSlideEditor.labels).find(k=>root.SableSlideEditor.labels[k]===label);
   const field=key&&editFields.querySelector('[data-field="'+key+'"]');if(field&&document.activeElement!==input)input.value=field.value;
  }
 }
 if(kind==='yellow')canvas.addEventListener('click',e=>{
  const r=canvas.getBoundingClientRect(),key=root.SableVisualWorkbench.zoneAt('yellow',rows[index],displayedImage,(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height);
  openVisual(key);
 });
 const visuals=make('div','iw-visuals'),originalCard=make('figure','iw-visual-card'),selectedCard=make('figure','iw-visual-card');
 function card(fig,label){const img=make('img'),empty=make('span','','Aucun visuel'),area=make('div','iw-image');img.alt=label;img.hidden=true;area.append(img,empty);const zoom=button('Voir en grand');zoom.disabled=true;fig.append(make('figcaption','',label),area,zoom);return {img,empty,zoom};}
 const original=card(originalCard,doc?'PowerPoint':'Visuel enregistré'),selected=card(selectedCard,'Visuel retenu');
 visuals.append(originalCard,selectedCard);preview.append(visuals);
 const selectionStatus=make('p','iw-selection-status');selectionStatus.setAttribute('role','status');selectionStatus.hidden=true;preview.append(selectionStatus);
 function clearSelectionStatus(){pendingSelection=null;selectionStatus.hidden=true;selectionStatus.textContent='';}
 const keep=button(doc?'Choisir le visuel PowerPoint':'Choisir le visuel enregistré'),noImage=button('Sans visuel'),fileLabel=make('label','btn secondary','Importer un visuel'),file=make('input');
 file.type='file';file.accept='image/png,image/jpeg,image/webp,image/avif,image/gif';file.hidden=true;fileLabel.append(file);
 const chooseBar=make('div','iw-choices');originalCard.append(keep);chooseBar.append(fileLabel,noImage);preview.append(chooseBar);
 const zipBox=make('section','iw-zip-box'),zipFile=make('input'),zipStatus=make('p','helper'),zipSelect=make('select'),zipUse=button('Choisir les photos sélectionnées'),zipFind=button('Vérifier la correspondance'),zipScanAll=button('Chercher dans tout le ZIP'),zipCancel=button('Arrêter la recherche'),zipAll=button('Associer les correspondances fiables'),zipStop=button('Interrompre');
 const zipLabel=make('label','iw-field','ZIP des photos originales (facultatif)'),zipTools=make('div','iw-choices'),zipManual=make('details','iw-extra');
 zipFile.type='file';zipFile.accept='.zip,application/zip';zipSelect.setAttribute('aria-label','Photos du ZIP');zipSelect.disabled=zipUse.disabled=true;zipStop.hidden=true;
 zipLabel.append(zipFile);zipTools.append(zipAll,zipStop);const zipFilter=make('input'),zipGallery=make('div','iw-zip-gallery'),zipPages=make('div','iw-choices'),zipPrev=button('←'),zipNext=button('→'),zipPageLabel=make('span');
 zipFilter.type='search';zipFilter.placeholder='Filtrer les photos du ZIP';zipFilter.setAttribute('aria-label','Filtrer les photos du ZIP');
 zipPages.append(zipPrev,zipPageLabel,zipNext);
 zipCancel.hidden=true;zipManual.append(make('summary','','Choisir d’autres photos du ZIP'),zipFilter,zipGallery,zipPages,zipSelect,zipUse,zipFind,zipScanAll,zipCancel);
 let galleryPage=0,galleryRevision=0,galleryUrls=[];
 zipLabel.hidden=externalZip;zipBox.append(zipLabel,zipStatus,zipTools);head.append(zipBox);
 preview.append(zipManual);
 const zipChoice=button('Choisir la proposition ZIP','btn primary'),full=button('Animation en plein écran'),loop=button('Prévisualiser la boucle');
 zipChoice.hidden=true;full.hidden=loop.hidden=kind!=='ote';selectedCard.append(zipChoice);preview.insertBefore(full,visuals);if(kind==='ote')preview.insertBefore(loop,visuals);
 const advanced=make('details','iw-extra'),review=button('Détourer ou préparer le visuel'),search=button('Rechercher avec Google Lens'),gallery=button('Galerie Google Images'),compose=button('Composer plusieurs produits'),searchHost=make('div');searchHost.hidden=true;
 advanced.append(make('summary','','Outils visuels supplémentaires'),review,gallery,search,compose,searchHost);editor.append(advanced);
 let styleView=null;
 if(kind==='ote'&&root.SableAdControls){
  appearance=make('details','iw-extra iw-appearance');const applyStyle=button('Appliquer cette apparence à tout le lot');
  styleButton=button('Thème et couleurs');styleButton.setAttribute('aria-expanded','false');
  styleButton.onclick=()=>{appearance.open=!appearance.open;if(appearance.open)appearance.scrollIntoView({block:'nearest'});};
  appearance.ontoggle=()=>styleButton.setAttribute('aria-expanded',String(appearance.open));
  appearance.append(make('summary','','Réglages du thème et des couleurs'),applyStyle);preview.insertBefore(styleButton,inspector);preview.insertBefore(appearance,retained);
  styleView=root.SableAdControls.mountStyle(appearance,{id:'iw-style-'+Math.random().toString(36).slice(2),getStyle:()=>rows[index].ad,
   change:style=>{Object.assign(rows[index].ad,style);changed();paint();}});
  applyStyle.onclick=()=>{const style=root.SableAdControls.styleOf(rows[index].ad);for(const r of rows)Object.assign(r.ad,style);changed();paint();report('Apparence appliquée à toutes les diapositives.');};
 }
 const source=make('details','iw-extra'),sourceList=make('ul','pptx-sources');source.append(make('summary','','Textes d’origine'),sourceList);editor.append(source);
 const footer=make('div','iw-footer'),status=make('p','helper'),actionBar=make('div','iw-actions');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
 const actionButtons=actions.map(a=>{const b=button(a.label,a.primary?'btn primary':'btn secondary');b.onclick=()=>run(a);actionBar.append(b);return b;});
 if(footerExtra)footer.append(footerExtra);footer.append(actionBar,status);wrap.append(head,grid,footer);grid.append(nav,editor,preview);host.replaceChildren(wrap);
 const report=s=>{if(alive)status.textContent=s;};
 function beforeUnload(e){if(dirty){e.preventDefault();e.returnValue='';}}
 root.addEventListener('beforeunload',beforeUnload);
 function changed(){revision++;dirty=true;onChange(rows);updateList();}
 function updateList(){
  const bad=rows.filter(r=>problems(r,kind).length).length;
  count.textContent=(fileName?fileName+' · ':'')+rows.length+' diapositives · '+(bad?bad+' à vérifier':'textes prêts');
  nextBad.disabled=!bad;
  listButtons.forEach((b,i)=>{const f=fields(rows[i],kind),name=kind==='ote'?f.product:f.name,issue=problems(rows[i],kind).length;
   b.textContent=(issue?'● ':'✓ ')+(rows[i].number||i+1)+' · '+(name?.trim()||'Produit à compléter');
   b.classList.toggle('iw-active',i===index);b.classList.toggle('iw-incomplete',!!issue);b.setAttribute('aria-current',i===index?'true':'false');
  });
 }
 rows.forEach((r,i)=>{const b=button('','iw-list-item');b.onclick=()=>select(i);listButtons.push(b);list.append(b);});
 nextBad.onclick=()=>{const i=rows.findIndex(r=>problems(r,kind).length);if(i>=0)select(i);};
 function originalBlob(i){
  if(!doc||!session||!rows[i].imagePaths?.length)return Promise.resolve(null);
  if(!originalCache.has(i)){
   const r=rows[i],p=(root.SablePptxLayout?.hasReference(doc,r.number)?root.SablePptxLayout.referenceFor(doc,r.number,session):session.original(r.number,r.imagePaths)).catch(()=>session.original(r.number,r.imagePaths)).catch(e=>{originalCache.delete(i);throw e;});
   originalCache.set(i,p);
   if(originalCache.size>8)originalCache.delete(originalCache.keys().next().value);
  }return originalCache.get(i);
 }
 async function blobFor(i){
  const c=choices[i];if(c.type==='none')return null;if(c.type==='file')return c.blob;
  if(doc)return originalBlob(i);return null;
 }
 function remoteFor(i){const c=choices[i];return c.type==='powerpoint'&&!doc&&c.mediaId?state.media.find(m=>m.id===c.mediaId)?.url||'':'';}
 let cardRevision=0;
 function revoke(){cardRevision++;for(const url of urls)URL.revokeObjectURL(url);urls=[];}
 async function mediaBlob(url){
  const item=state.media.find(m=>m.url===url);
  return L.retry(async()=>{
   const response=item&&typeof standalone!=='undefined'&&!standalone
    ?await StudioCloud.request('/media/'+encodeURIComponent(item.id)):await fetch(url);
   if(!response.ok)throw Error('Le visuel associé est inaccessible. Réessayez.');
   const blob=await response.blob();if(!blob.type.startsWith('image/'))throw Error('Le média associé n’est pas une image.');
   return blob;
  });
 }
 function showCard(c,blob,url,label){
  const token=cardRevision;
  if(!blob&&url){mediaBlob(url).then(b=>{if(token===cardRevision&&alive)showCard(c,b,'',label);}).catch(()=>{
   if(token===cardRevision){c.img.hidden=true;c.empty.hidden=false;c.empty.textContent='Visuel indisponible';c.zoom.disabled=true;}
  });return;}
  c.img.hidden=!blob;c.empty.hidden=!!blob;c.zoom.disabled=!blob;
  if(blob){const src=URL.createObjectURL(blob);urls.push(src);c.img.src=src;c.zoom.onclick=()=>root.SableVisualCompare.openZoom([{blob,label}]);}
  else {c.img.removeAttribute('src');c.zoom.onclick=null;}
 }
 async function imageFor(blob,url){
  if(!blob&&!url)return null;const key=blob||url;
  if(!imageCache.has(key)){
   const p=(async()=>{
    const source=blob||await mediaBlob(url),src=URL.createObjectURL(source),im=new Image();
    try{
     im.src=src;await im.decode();
     const scale=Math.min(1,1600/Math.max(im.naturalWidth,im.naturalHeight)),c=document.createElement('canvas');
     c.width=Math.max(1,Math.round(im.naturalWidth*scale));c.height=Math.max(1,Math.round(im.naturalHeight*scale));
     c.getContext('2d').drawImage(im,0,0,c.width,c.height);return c;
    }finally{URL.revokeObjectURL(src);}
   })().catch(e=>{imageCache.delete(key);throw e;});imageCache.set(key,p);
   if(imageCache.size>48)imageCache.delete(imageCache.keys().next().value);
  }return imageCache.get(key);
 }
 async function paint(i=index){
  const gen=++paintRevision;let image=null,blob=null,url='';
  try{blob=await blobFor(i);url=remoteFor(i);image=await L.retry(()=>imageFor(blob,url));}catch(e){if(gen===paintRevision)report('Visuel indisponible. Choisissez une autre image.');}
  if(!alive||gen!==paintRevision||i!==index)return;
  try{
   // Paint onto a fresh surface so a failed image cannot corrupt the visible canvas.
   const surface=document.createElement('canvas');surface.width=canvas.width;surface.height=canvas.height;
   const ctx=surface.getContext('2d'),r=rows[i];
   if(kind==='ote'){r.ad.template=r.ad.fields.oldPrice?'crossed':'price';A.render(ctx,r.ad,image,{placeholders:true,productLayers:await safeLayers(i)});}
   else{
    ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
    const template=await root.sableNoirLoadTemplate();if(!alive||gen!==paintRevision)return;
    root.sableNoirDrawTicket(ctx,template,{...emptyLabel(),...r.fields,...r.labelStyle,type:'price',mediaId:null},0,0,626,358,{hasContent,normalizePrice,displayNote,unitPrices,labelHeadings:A.labelHeadings},image);
   }
   if(!alive||gen!==paintRevision||i!==index)return;
   displayedPicture=image;displayedImage=!!image;const target=canvas.getContext('2d');target.clearRect(0,0,canvas.width,canvas.height);target.drawImage(surface,0,0);canvas.classList.toggle('product-layer-editable',kind==='ote'&&!!directEntries().length);directLayers?.handles();directTuning?.sync();
   if(kind==='ote')zoneEditor?.update(r.ad,!!image);syncInspector();
  }catch(e){if(alive&&gen===paintRevision)report('Aperçu indisponible : '+e.message);}
 }
 async function candidateBlob(i){
  const suggestion=suggestions.get(i);if(!suggestion?.entries?.length||!zip)return null;
  if(!suggestion.promise){
   const archive=zip,entries=suggestion.entries.slice();
   suggestion.promise=(async()=>{
    const blobs=[];for(const e of entries)blobs.push(await archive.photo(e));
    if(blobs.length===1)return blobs[0];
    // Preparing a selection should stay responsive. Montage refinement remains
    // available explicitly in the visual tools.
    return root.SablePptxPhotos.compose(blobs,'side');
   })().catch(e=>{suggestion.promise=null;throw e;});
  }
  return suggestion.promise;
 }
 async function refreshVisual(i=index){
  const gen=++visualRevision;revoke();showCard(original,null,null,'PowerPoint');showCard(selected,null,null,'Visuel retenu');
  zipChoice.hidden=true;zipChoice.disabled=true;
  const start=Date.now();let tick;
  const waiting=()=>{if(!alive||gen!==visualRevision){clearInterval(tick);return;}zipStatus.dataset.loading='true';zipStatus.textContent='Préparation du comparatif · '+Math.floor((Date.now()-start)/1000)+' s';};
  if(doc&&rows[i].imagePaths?.length){waiting();tick=setInterval(waiting,1000);}
  try{
   const orig=doc?await originalBlob(i):null;
   if(!alive||gen!==visualRevision||i!==index)return;
   const savedId=(rows[i].ad||rows[i]).mediaId,savedUrl=!doc&&savedId?state.media.find(m=>m.id===savedId)?.url||'':'';
   showCard(original,orig,savedUrl,doc?'Visuel PowerPoint':'Visuel enregistré');
   keep.disabled=doc?!rows[i].imagePaths?.length:!savedId;
   const chosen=choices[i],suggestion=suggestions.get(i);
   retained.textContent='Visuel utilisé · '+(chosen.type==='powerpoint'?(doc?'PowerPoint':'enregistré'):chosen.type==='none'?'aucun':chosen.fromZip?'ZIP':'image importée');
   if(zip&&suggestion?.entries?.length&&chosen.type!=='file'){
    const proposed=await candidateBlob(i);if(!alive||gen!==visualRevision||i!==index)return;
    showCard(selected,proposed,'','Proposition ZIP');zipChoice.hidden=false;zipChoice.disabled=false;
    selectedCard.querySelector('figcaption').textContent='Proposition ZIP';
    zipStatus.textContent=suggestion.verified?'Correspondance visuelle proposée. Vérifiez le produit.':'Photo proposée d’après le nom. Vérifiez le produit.';
   }else{
    const blob=await blobFor(i);if(!alive||gen!==visualRevision||i!==index)return;
    showCard(selected,blob,remoteFor(i),'Visuel retenu');selectedCard.querySelector('figcaption').textContent='Visuel retenu';
    if(zip)zipStatus.textContent=suggestion?'Visuel choisi. Vous pouvez changer la sélection.':'Aucune correspondance proposée pour cette diapositive.';
   }
  }catch(e){if(alive&&gen===visualRevision)zipStatus.textContent='Comparatif indisponible : '+e.message;}
  finally{clearInterval(tick);if(gen===visualRevision)delete zipStatus.dataset.loading;}
  paint(i);
 }
 let visualRevision=0;
 function setChoice(i,choice){selectionRevision++;clearSelectionStatus();autoRevision++;if(!matching)matchRevision++;choices[i]=choice;if(rows[i].ad)rows[i].ad.visualLayers=[];materialized.delete(i);changed();if(i===index)refreshVisual(i);}
 function updateWarnings(){
  const r=rows[index],f=fields(r,kind),msgs=[...problems(r,kind),...(r.warnings||[]).filter(w=>{
   if(/Nom du produit non reconnu/i.test(w)&&String(f.product||f.name||'').trim())return false;
   if(/Prix de vente non reconnu/i.test(w)&&A.parsePrice(f.price)!==null)return false;
   return true;
  })];warn.replaceChildren();
  if(msgs.length){const ul=make('ul');for(const m of [...new Set(msgs)])ul.append(make('li','',m));warn.append(ul);}
  warn.hidden=!msgs.length;
 }
 function updateNotes(r){
  if(kind!=='ote'||!r.ad.notesAuto)return;
  const f=r.ad.fields;f.notes=A.unitMention(f.capacity,f.price,f.oldPrice,r.ad.capacityUnit);
  const input=editFields.querySelector('[data-field="notes"]');if(input)input.value=f.notes;
 }
 function renderFields(){
  const r=rows[index],f=fields(r,kind);editFields.replaceChildren();editTitle.textContent='Diapositive '+(r.number||index+1);
  for(const [key,label,max,area] of specs[kind]){
   const line=make('label','iw-field'),caption=make('span','',label);line.append(caption);
   let input;
   if(kind==='yellow'&&key==='unit'){
    input=make('select');for(const u of A.quantityUnits)input.append(new Option(u==='free'?'Texte libre':u,u));input.value=f.unit||'L';
   }else if(kind==='ote'&&key==='capacity'){
    const parts=A.quantityParts(f.capacity),group=make('div','iw-quantity'),unit=make('select');
    input=make('input');input.dataset.field=key;input.value=r.ad.capacityUnit==='free'?f.capacity:parts.value;input.maxLength=max;
    for(const u of A.quantityUnits)unit.append(new Option(u==='free'?'Texte libre':u,u));unit.value=r.ad.capacityUnit||parts.unit;
    unit.setAttribute('aria-label','Unité de contenance');
    const change=()=>{r.ad.capacityUnit=unit.value;f.capacity=A.formatQuantity(input.value,unit.value);updateNotes(r);changed();updateWarnings();paint();};
    input.oninput=change;unit.onchange=change;group.append(input,unit);line.append(group);editFields.append(line);continue;
   }else{input=make(area?'textarea':'input');input.maxLength=max;input.value=f[key]||'';if(area)input.rows=2;}
   input.dataset.field=key;
   if(['price','old','oldPrice'].includes(key))input.inputMode='decimal';
   const change=()=>{f[key]=input.value;if(kind==='ote'&&key==='notes')r.ad.notesAuto=false;
    if(['price','oldPrice'].includes(key))updateNotes(r);
    if(zip&&['product','name','brand'].includes(key)){
     const i=index;autoRevision++;clearTimeout(titleTimer);
     titleTimer=setTimeout(()=>{
      if(!alive||!zip)return;autoTried.delete(i);suggestions.delete(i);
      const ranked=tools.shortlist(tools.titleOf(rows[i]),zip.entries,8);
      if(!tools.isGroup(tools.titleOf(rows[i]))&&ranked.length&&root.SablePptxPhotos.confident(ranked))suggestions.set(i,{entries:[ranked[0].entry],verified:false});
      if(index===i){updateZipSelect();refreshVisual(i);autoSuggest(i);}
     },300);
    }
    changed();updateWarnings();clearTimeout(timer);timer=setTimeout(()=>paint(index),80);
   };
   input.oninput=change;if(input.tagName==='SELECT')input.onchange=change;
   if(['price','old','oldPrice'].includes(key))input.onblur=()=>{const value=A.formatPrice(input.value);if(value!==input.value){input.value=value;change();}};
   line.append(input);editFields.append(line);
  }
  if(kind==='ote'){
   const label=make('label','iw-check'),toggle=make('input');toggle.type='checkbox';toggle.checked=!!r.ad.notesAuto;
   toggle.onchange=()=>{r.ad.notesAuto=toggle.checked;updateNotes(r);changed();paint();};label.append(toggle,document.createTextNode(' Calculer automatiquement la mention'));editFields.append(label);
  }
  sourceList.replaceChildren(...(r.source||doc?.slides?.find(s=>s.number===r.number)?.blocks?.map(b=>b.text)||[]).map(t=>make('li','',t)));
  source.hidden=!sourceList.children.length;updateWarnings();
 }
 function select(i){
  if(i<0||i>=rows.length||busy)return;
  index=i;displayedImage=false;displayedPicture=null;selectionRevision++;clearSelectionStatus();activeZone=null;inspector.hidden=true;zoneEditor?.setActive(null);searchView?.destroy?.();searchView=null;searchHost.replaceChildren();searchHost.hidden=true;
  updateList();renderFields();styleView?.sync();refreshVisual(i);updateZipSelect();autoSuggest(i);
 }
 keep.onclick=()=>setChoice(index,{type:'powerpoint',mediaId:!doc?(rows[index].ad||rows[index]).mediaId:null});
 noImage.onclick=()=>setChoice(index,{type:'none'});
 file.onchange=()=>{const f=file.files?.[0];file.value='';if(f)setChoice(index,{type:'file',blob:f,name:f.name});};
 function updateZipSelect(){
  const multi=tools.isGroup(tools.titleOf(rows[index]));zipSelect.multiple=multi;zipSelect.size=multi?Math.min(5,Math.max(2,zip?.entries.length||2)):1;
  zipSelect.replaceChildren();zipUse.disabled=true;zipSelect.disabled=!zip;zipFind.disabled=zipScanAll.disabled=!zip||!rows[index].imagePaths?.length;
  if(!zip)return;
  const ranked=tools.shortlist(tools.titleOf(rows[index]),zip.entries,zip.entries.length),seen=new Set(ranked.map(x=>x.entry.id));
  const ordered=[...ranked.map(x=>x.entry),...zip.entries.filter(x=>!seen.has(x.id))],selected=new Set((suggestions.get(index)?.entries||[]).map(e=>e.id));
  if(!multi)zipSelect.append(new Option('Choisir une photo',''));
  for(const e of ordered){const o=new Option(e.path,String(e.id));o.selected=selected.has(e.id);zipSelect.append(o);}
  zipUse.disabled=![...zipSelect.selectedOptions].some(o=>o.value!=='');
  if(zipManual.open)renderZipGallery();
 }
 function clearGallery(){galleryRevision++;for(const url of galleryUrls)URL.revokeObjectURL(url);galleryUrls=[];zipGallery.replaceChildren();}
 async function renderZipGallery(){
  clearGallery();if(!zip||!zipManual.open)return;
  const gen=galleryRevision,archive=zip,q=zipFilter.value.toLocaleLowerCase('fr-FR').trim(),row=rows[index];
  const ranked=tools.shortlist(tools.titleOf(row),archive.entries,archive.entries.length).map(x=>x.entry),seen=new Set(ranked.map(e=>e.id));
  const entries=[...ranked,...archive.entries.filter(e=>!seen.has(e.id))].filter(e=>e.path.toLocaleLowerCase('fr-FR').includes(q));
  const pages=Math.max(1,Math.ceil(entries.length/12));galleryPage=Math.min(galleryPage,pages-1);
  zipPageLabel.textContent=(galleryPage+1)+' / '+pages;zipPrev.disabled=galleryPage===0;zipNext.disabled=galleryPage>=pages-1;
  const thumbnails=[];
  for(const entry of entries.slice(galleryPage*12,(galleryPage+1)*12)){
   const tile=button('','iw-zip-tile'),img=make('img');img.alt='';tile.append(img,make('span','',entry.name));
   const sync=()=>tile.setAttribute('aria-pressed',String([...zipSelect.selectedOptions].some(o=>o.value===String(entry.id))));
   sync();tile.onclick=()=>{
    if(zipSelect.multiple){const o=[...zipSelect.options].find(x=>x.value===String(entry.id));if(o)o.selected=!o.selected;}
    else zipSelect.value=String(entry.id);
    zipSelect.dispatchEvent(new Event('change'));for(const t of zipGallery.children)t.setAttribute('aria-pressed',String([...zipSelect.selectedOptions].some(o=>o.value===t.dataset.entry)));
   };tile.dataset.entry=String(entry.id);zipGallery.append(tile);
   thumbnails.push(async()=>{try{
    if(gen!==galleryRevision)return;
    const blob=await archive.photo(entry),thumb=await createImageBitmap(blob);
    try{
     if(gen!==galleryRevision)return;
     const scale=Math.min(1,160/Math.max(thumb.width,thumb.height)),c=document.createElement('canvas');
     c.width=Math.max(1,Math.round(thumb.width*scale));c.height=Math.max(1,Math.round(thumb.height*scale));
     c.getContext('2d').drawImage(thumb,0,0,c.width,c.height);
     const small=await new Promise(ok=>c.toBlob(ok,'image/png'));c.width=c.height=1;
     if(!small||gen!==galleryRevision)return;
     const url=URL.createObjectURL(small);galleryUrls.push(url);img.src=url;
    }finally{thumb.close();}
   }catch{img.alt='Aperçu indisponible';}});
  }
  // Limit concurrent full-size decodes on phones and large archives.
  await Promise.all(Array.from({length:Math.min(2,thumbnails.length)},async()=>{
   while(thumbnails.length&&gen===galleryRevision)await thumbnails.shift()();
  }));
 }
 zipManual.ontoggle=()=>{if(zipManual.open)renderZipGallery();else clearGallery();};
 zipFilter.oninput=()=>{galleryPage=0;renderZipGallery();};
 zipPrev.onclick=()=>{galleryPage=Math.max(0,galleryPage-1);renderZipGallery();};
 zipNext.onclick=()=>{galleryPage++;renderZipGallery();};
 const tools=root.SableBatchTools;
 async function loadZip(f){
  if(!f||busy)return;selectionRevision++;clearSelectionStatus();const gen=++zipRevision;stopMatching=true;matchRevision++;zip=null;suggestions.clear();zipName=f.name;
  zipStatus.textContent='Lecture du ZIP…';updateZipSelect();
  try{
   const parsed=await root.SablePptxPhotos.zip(f);if(!alive||gen!==zipRevision)return;
   zip=parsed;autoTried.clear();autoRevision++;
   choices.forEach((c,i)=>{if(c.fromZip){choices[i]={type:'powerpoint'};materialized.delete(i);dirty=true;}});
   rows.forEach((r,i)=>{
    const ranked=tools.shortlist(tools.titleOf(r),zip.entries,8);
    if(!tools.isGroup(tools.titleOf(r))&&ranked.length&&root.SablePptxPhotos.confident(ranked))suggestions.set(i,{entries:[ranked[0].entry],verified:false});
   });
   const n=suggestions.size;zipStatus.textContent=zipName+' · '+zip.entries.length+' photos · '+n+' propositions par nom.';
   updateZipSelect();refreshVisual(index);autoSuggest(index);
  }catch(e){if(gen===zipRevision)zipStatus.textContent=e.message;}
 }
 async function visualMatch(i,all=false,token=matchRevision,autoToken=null,entire=false,onProgress=()=>{}){
  const row=rows[i],archive=zip;if(!archive||!row.imagePaths?.length||!root.SablePptxLayout)return null;
  const ranked=tools.shortlist(tools.titleOf(row),archive.entries,12);
  const candidates=entire?archive.entries:ranked.length?ranked.map(x=>x.entry):archive.entries.length<=32?archive.entries:[];
  if(!candidates.length)return null;
  const ref=await originalBlob(i);if(!ref)return null;
  const found=await root.SableZipMatcher.match(ref,candidates,e=>archive.photo(e),{
   progress:onProgress,cancelled:()=>!alive||token!==matchRevision||all&&stopMatching||autoToken!==null&&autoToken!==autoRevision
  });
  if(found.ambiguous||!found.length)return null;
  if(tools.isGroup(tools.titleOf(row))&&found.length<2)return null;
  return {entries:found.map(v=>v.entry),verified:true};
 }
 async function autoSuggest(i){
  const token=++autoRevision;
  if(!zip||matching||busy||autoTried.has(i)||choices[i].type!=='powerpoint'||!rows[i].imagePaths?.length)return;
  if(typeof Worker==='undefined'||typeof OffscreenCanvas==='undefined')return;
  autoTried.add(i);const start=Date.now();
  const tick=setInterval(()=>{if(!alive||token!==autoRevision){clearInterval(tick);return;}
   zipStatus.textContent='Comparaison visuelle · '+Math.floor((Date.now()-start)/1000)+' s';},1000);
  try{
   const found=await visualMatch(i,false,matchRevision,token);
   if(!alive||token!==autoRevision||index!==i||choices[i].type!=='powerpoint')return;
   if(found){suggestions.set(i,found);updateZipSelect();refreshVisual(i);}
   else if(!suggestions.has(i))zipStatus.textContent='Aucune correspondance certaine. Choisissez une photo du ZIP.';
  }catch{}finally{clearInterval(tick);}
 }
 async function chooseEntries(i,entries,verified=false){
  if(!zip||!entries.length||entries.length>8)throw Error('Choisissez de 1 à 8 photos.');
  const token=++selectionRevision,archive=zip,proposal={entries,verified};suggestions.set(i,proposal);
  const start=Date.now();let tick;
  const waiting=()=>{if(!alive||token!==selectionRevision||index!==i)return;
   pendingSelection=token;selectionStatus.hidden=false;
   selectionStatus.textContent='Préparation du visuel ZIP · '+Math.floor((Date.now()-start)/1000)+' s';
  };
  if(index===i){waiting();tick=setInterval(waiting,1000);}
  try{
   const blob=await candidateBlob(i);
   const layers=kind==='ote'&&entries.length>1?await L.fromBlobs(await Promise.all(entries.map(e=>archive.photo(e))),entries.map(e=>e.name)):null;
   if(!alive||token!==selectionRevision||archive!==zip)return;
   setChoice(i,{type:'file',blob,name:entries.map(e=>e.name).join(' + '),fromZip:true,layerDraft:layers});
  }finally{clearInterval(tick);if(pendingSelection===token)clearSelectionStatus();}
 }
 zipFile.onchange=()=>{const f=zipFile.files?.[0];zipFile.value='';if(f)loadZip(f);};
 zipSelect.onchange=()=>zipUse.disabled=![...zipSelect.selectedOptions].some(o=>o.value!=='');
 zipUse.onclick=async()=>{const i=index,entries=[...zipSelect.selectedOptions].map(o=>zip?.entries.find(e=>String(e.id)===o.value)).filter(Boolean);
  try{await chooseEntries(i,entries);}catch(e){zipStatus.textContent=e.message;}};
 zipChoice.onclick=async()=>{try{const s=suggestions.get(index);if(s)await chooseEntries(index,s.entries,s.verified);}catch(e){zipStatus.textContent=e.message;}};
 zipFind.onclick=async()=>{
  autoRevision++;const i=index,token=++matchRevision;zipFind.disabled=true;const start=Date.now();
  const tick=setInterval(()=>{if(i===index)zipStatus.textContent='Comparaison visuelle · '+Math.floor((Date.now()-start)/1000)+' s';},1000);
  zipStatus.textContent='Comparaison visuelle…';
  try{const found=await visualMatch(i,false,token);if(!alive||token!==matchRevision)return;
   if(found){suggestions.set(i,found);if(index===i){updateZipSelect();refreshVisual(i);}}
   else zipStatus.textContent='Aucune correspondance certaine. Choisissez les photos manuellement.';
  }catch(e){zipStatus.textContent=e.message;}finally{clearInterval(tick);zipFind.disabled=!zip;}
 };
 zipScanAll.onclick=async()=>{
  if(!zip||matching)return;const i=index,token=++matchRevision;autoRevision++;
  zipScanAll.disabled=zipFind.disabled=true;zipCancel.hidden=false;const start=Date.now();
  const tick=setInterval(()=>{if(i===index)zipStatus.textContent='Recherche dans le ZIP · '+Math.floor((Date.now()-start)/1000)+' s';},1000);
  try{const found=await visualMatch(i,false,token,null,true);if(!alive||token!==matchRevision)return;
   if(found){suggestions.set(i,found);if(index===i){updateZipSelect();refreshVisual(i);}}
   else if(index===i)zipStatus.textContent='Aucune correspondance certaine dans le ZIP.';
  }catch{if(index===i)zipStatus.textContent='Recherche interrompue.';}
  finally{clearInterval(tick);zipScanAll.disabled=zipFind.disabled=!zip;zipCancel.hidden=true;}
 };
 zipCancel.onclick=()=>{matchRevision++;};
 zipStop.onclick=()=>{stopMatching=true;};
 zipAll.onclick=async()=>{
  if(!zip||matching)return;matching=true;onBusy(true);stopMatching=false;autoRevision++;const token=++matchRevision;zipAll.disabled=true;zipStop.hidden=false;zipFile.disabled=true;
  let accepted=0,skipped=0;
  try{for(let i=0;i<rows.length&&!stopMatching&&alive;i++){
   if(choices[i].type!=='powerpoint'){skipped++;continue;}
   zipStatus.textContent='Comparaison '+(i+1)+' / '+rows.length+' · '+accepted+' association(s) fiable(s).';
   try{const found=await visualMatch(i,true,token);if(found){suggestions.set(i,found);await chooseEntries(i,found.entries,true);accepted++;}else skipped++;}catch{skipped++;}
  }}finally{matching=false;onBusy(false);zipAll.disabled=false;zipStop.hidden=true;zipFile.disabled=false;updateZipSelect();refreshVisual(index);
   zipStatus.textContent=accepted+' association(s) proposée(s) et retenue(s), '+skipped+' à vérifier.';}
 };
 review.onclick=async()=>{const i=index;review.disabled=true;try{
  const blob=await blobFor(i);if(!blob)throw Error('Importez d’abord un visuel.');
  const result=await root.SableVisualReview.open(blob,{title:'Diapositive '+(rows[i].number||i+1)});
  if(result?.blob&&alive)setChoice(i,{type:'file',blob:result.blob,name:'Visuel préparé'});
 }catch(e){report(e.message);}finally{review.disabled=false;}};
 gallery.onclick=()=>{
  const i=index,f=fields(rows[i],kind);
  if(!root.SableGoogleGallery?.openForCompare){report('Galerie indisponible. Actualisez le Studio.');return;}
  root.SableGoogleGallery.openForCompare(f.product||f.name,(blob,s)=>{if(alive&&blob)setChoice(i,{type:'file',blob,name:s.title,sourcePage:s.sourcePage});});
 };
 compose.onclick=async()=>{const i=index;compose.disabled=true;try{
  const reference=await blobFor(i),result=await root.SableGroupComposer?.open({reference,title:'Diapositive '+(rows[i].number||i+1)});
  if(result?.blob&&alive){const layers=kind==='ote'?await L.fromComposition(result.compositionDraft,result.compositionShadow):null;
   setChoice(i,{type:'file',blob:result.blob,name:result.title,visualSources:result.visualSources,layerDraft:layers?.length?layers:null});}
 }catch(e){report(e.message);}finally{compose.disabled=false;}};
 search.onclick=()=>{if(searchView){searchHost.hidden=!searchHost.hidden;return;}searchHost.hidden=false;
  searchView=root.SableVisualSearch.mount(searchHost,()=>blobFor(index),s=>{if(s?.blob)setChoice(index,{type:'file',blob:s.blob,name:s.title||'Source'});});
 };
 function startPreview(playAll){
  if(fullscreen||!root.SablePreviewScreen)return;
  let at=index,version=0,clock=null,paused=false,screen=null;
  const seconds=()=>Math.min(180,Math.max(2,Number(getDuration())||8));
  const stop=()=>{clearTimeout(clock);version++;fullscreen=null;};
  const draw=host=>{
   const current=at,gen=++version,ad={...rows[current].ad,template:rows[current].ad.fields.oldPrice?'crossed':'price'};
   A.mountAnimated(host,ad,null,{width:1920,height:1080,placeholders:false});
   (async()=>{try{const blob=await blobFor(current),im=await imageFor(blob,remoteFor(current));
    const productLayers=await readyLayers(current);
    if((im||productLayers?.length)&&gen===version&&host.isConnected)A.mountAnimated(host,ad,im,{width:1920,height:1080,placeholders:false,productLayers});
   }catch{}})();
  };
  const advance=step=>{at=(at+step+rows.length)%rows.length;screen.update();caption.textContent=(at+1)+' / '+rows.length;arm();};
  const arm=()=>{clearTimeout(clock);if(playAll&&!paused)clock=setTimeout(()=>advance(1),seconds()*1000);};
  const caption=make('span','',''),controls=make('div','iw-screen-controls');
  screen=root.SablePreviewScreen.open(draw,stop);fullscreen=screen;
  if(playAll){
   const prev=button('← Précédente'),next=button('Suivante →'),pause=button('Pause');
   caption.textContent=(at+1)+' / '+rows.length;
   prev.onclick=()=>advance(-1);next.onclick=()=>advance(1);
   pause.onclick=()=>{paused=!paused;pause.textContent=paused?'Reprendre':'Pause';arm();};
   controls.append(prev,caption,next,pause);document.querySelector('.preview-screen')?.append(controls);arm();
  }
 }
 full.onclick=()=>startPreview(false);loop.onclick=()=>startPreview(true);
 async function materialize(){
  const output=[];
  for(let i=0;i<rows.length;i++){
   const r=rows[i],c=choices[i];report('Préparation des visuels · '+(i+1)+' / '+rows.length);
   let id=c.type==='powerpoint'&&!doc?c.mediaId:null;
   if(c.type!=='none'&&!id){
    if(materialized.has(i))id=materialized.get(i);
    else {const blob=await blobFor(i);if(blob){
     const params=new URLSearchParams({name:(c.name||fileName.replace(/\.[^.]+$/,'')+' · diapo '+r.number).slice(0,165)});
     if(c.visualSources?.length)params.set('visualSources',JSON.stringify(c.visualSources));
     else if(c.sourcePage)params.set('visualSources',JSON.stringify([{name:c.name||'Google Images',source:c.sourcePage}]));
     const media=await api('/api/media?'+params,{method:'POST',headers:{'Content-Type':blob.type},body:blob});
     id=media.id;materialized.set(i,id);
    }}
   }
   if(kind==='ote'&&c.layerDraft?.length){
    r.ad.visualLayers=await L.materialize(c.layerDraft,uploadLayer);
    if(!id)id=r.ad.visualLayers[0].mediaId;
   }
   output.push(id||null);
  }
  await load();return output;
 }
 async function run(action){
  if(busy||matching)return;const invalid=rows.findIndex(r=>problems(r,kind).length);
  if(invalid>=0){select(invalid);report('Corrigez les champs signalés avant de continuer.');return;}
  try{if(action.before&&await action.before()===false)return;}catch(e){report(e.message);return;}
  busy=true;onBusy(true);grid.inert=true;actionButtons.forEach(b=>b.disabled=true);
  try{const ids=await materialize();if(await action.run(rows,ids,report)===true)dirty=false;}
  catch(e){report('Opération interrompue : '+e.message);}
  finally{busy=false;onBusy(false);grid.inert=false;actionButtons.forEach(b=>b.disabled=false);}
 }
 select(0);if(initialZip)loadZip(initialZip);
 return {loadZip,get busy(){return busy||matching;},get dirty(){return dirty;},destroy(){fullscreen?.close();clearGallery();root.removeEventListener('beforeunload',beforeUnload);alive=false;stopMatching=true;matchRevision++;autoRevision++;paintRevision++;visualRevision++;zipRevision++;clearTimeout(timer);clearTimeout(titleTimer);searchView?.destroy?.();revoke();imageCache.clear();wrap.remove();}};
}
root.SableImportWorkspace={mount,problems};
})(globalThis);
