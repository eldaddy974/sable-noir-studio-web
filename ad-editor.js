/* Form-driven editor; depends on app.js + shared SableAd renderer. */
(function(){
'use strict';
const A=globalThis.SableAd;
const draftKey='sable-noir-ad-drafts-v1';
let saved={},draft=A.defaults(),editingId=null,localImageURL='',localImageName='',imageCache=null,imageCacheSource='',imagePromise=null,generation=0,adBusy=false,libraryId=null;
try{const v=JSON.parse(localStorage.getItem(draftKey)||'{}');if(v&&typeof v==='object'&&!Array.isArray(v))saved=v;}catch{}
let pendingLastStyle=!saved.last,draftSaved=false;
function key(){return draft.theme+'-'+draft.template;}
function makeDraft(theme,template,previous={}){
 const fields={...A.defaults(theme,template).fields,...(previous.fields||{})};
 if(A.templates[template].fields.some(f=>f.id==='product')&&fields.brand){
  fields.product=A.productWithBrand(fields.product,fields.brand).slice(0,110);delete fields.brand;
 }
 return A.upgradePalette({...A.defaults(theme,template),...previous,backgroundTextColor:Object.hasOwn(previous,'backgroundTextColor')?previous.backgroundTextColor:previous.textColor??null,theme,template,fields,capacityUnit:A.quantityUnits.includes(previous.capacityUnit)?previous.capacityUnit:A.quantityParts(fields.capacity).unit,notesAuto:typeof previous.notesAuto==='boolean'?previous.notesAuto:!String(previous.fields?.notes||'').trim()});
}
// Replace generated unit-price segments while retaining other user notes.
function mergeUnitNotes(value,computed){
 const text=String(value||'').trim();
 if(!text)return computed;
 const parts=text.split(/(\s*(?:·|•|\n)\s*)/);
 const isUnit=s=>/^(?:soit\b|prix(?:\s|\/))/i.test(s.trim())&&/(?:€|euros?)/i.test(s)&&(/\/\s*(?:ml|cl|dl|l|kg|g|comprim[ée]s?|g[ée]lules?)(?:\s|$|[.,])/i.test(s)||/\b(?:au|par|le|la)\s+(?:litre|kilo|kilogramme|gramme|comprim[ée]|g[ée]lule)\b/i.test(s));
 let result='',replaced=false;
 for(let i=0;i<parts.length;i+=2){
  let part=parts[i];if(isUnit(part)){if(replaced||!computed){replaced=true;continue;}part=computed;replaced=true;}
  if(part)result+=(result?(parts[i-1]||' · '):'')+part;
 }
 if(!replaced&&computed)result+=(result?(text.includes('\n')?'\n':' · '):'')+computed;
 return result;
}
function updateAutomaticMention(force=false){
 const fields=A.templates[draft.template].fields;
 if((!force&&!draft.notesAuto)||!fields.some(f=>f.id==='price')||!fields.some(f=>f.id==='capacity'))return;
 const computed=A.unitMention(draft.fields.capacity,draft.fields.price,draft.fields.oldPrice,draft.capacityUnit);
 draft.fields.notes=mergeUnitNotes(draft.fields.notes,computed);
 // The server may regenerate a purely automatic mention. Keep mixed notes intact.
 draft.notesAuto=draft.fields.notes===computed;
 const input=$('ad-field-notes');if(input)input.value=draft.fields.notes;
}
if(saved.last&&A.themes[saved.last.theme]&&A.templates[saved.last.template]){const k=saved.last.theme+'-'+saved.last.template;draft=makeDraft(saved.last.theme,saved.last.template,saved[k]);libraryId=typeof draft.libraryId==='string'?draft.libraryId:null;}
function persist(){pendingLastStyle=false;draftSaved=false;try{
 draft.libraryId=libraryId;saved[key()]=structuredClone(draft);saved.last={theme:draft.theme,template:draft.template};
 if(editingId)saved.campaignEdit={id:editingId,name:$('ad-name').value,start:$('ad-start').value,end:$('ad-end').value,duration:$('ad-duration').value,autoName:campaignNameAuto,theme:draft.theme,template:draft.template};
 else delete saved.campaignEdit;
 localStorage.setItem(draftKey,JSON.stringify(saved));
 }catch{}}
function lastStyle(){
 if(state.lastSlideStyle&&A.themes[state.lastSlideStyle.theme])return A.slideStyle(state.lastSlideStyle);
 const recent=(state.creations||[]).filter(c=>c.kind==='ad'&&c.ad&&A.themes[c.ad.theme]).sort((a,b)=>String(b.updatedAt||'').localeCompare(String(a.updatedAt||'')))[0];
 if(recent)return A.slideStyle(recent.ad);
 const slide=[...(state.campaigns||[])].reverse().find(c=>c.kind==='slide'&&A.themes[c.theme]);
 return slide?A.slideStyle(slide):null;
}
function syncDefaultStyle(){
 if(!pendingLastStyle||editingId||libraryId||draft.fields.product||draft.fields.title)return;
 const style=lastStyle();if(!style)return;
 pendingLastStyle=false;draft={...draft,...style};renderForm();
}
function imageSource(){
 if(!A.templates[draft.template]?.image)return '';
 if(localImageURL)return localImageURL;
 // Campaigns keep the media ID. Fetch it with the current session so an
 // expired signed thumbnail URL cannot hide the associated visual.
 if(!standalone&&typeof draft.mediaId==='string'&&/^[a-zA-Z0-9_-]+$/.test(draft.mediaId))return 'studio-media:'+draft.mediaId;
 return '';
}
function clearLocal(){if(localImageURL){URL.revokeObjectURL(localImageURL);localImageURL='';}localImageName='';}
// Cache by source so simultaneous slide and product requests cannot replace
// each other's pending image. Failed requests can be retried on the next draw.
const sourceImages=new Map();
async function loadImage(source){
 if(!source)return null;
 if(!sourceImages.has(source)){
  const pending=(async()=>{
   let url=source,temporary=false;
   try{
    if(source.startsWith('studio-media:')){
     const r=await L.retry(async()=>{const response=await StudioCloud.request('/media/'+encodeURIComponent(source.slice(13)));
      if(!response.ok)throw Error('Le visuel associé est inaccessible. Réessayez ou reconnectez-vous.');return response;});
     const blob=await r.blob();if(!blob.type.startsWith('image/'))throw Error('Le média associé n’est pas une image.');
     url=URL.createObjectURL(blob);temporary=true;
    }
    const img=new Image();if(!temporary)img.crossOrigin='anonymous';img.src=url;await img.decode();return img;
   }finally{if(temporary)URL.revokeObjectURL(url);}
  })().catch(e=>{sourceImages.delete(source);throw e;});
  sourceImages.set(source,pending);
  if(sourceImages.size>40)sourceImages.delete(sourceImages.keys().next().value);
 }
 return sourceImages.get(source);
}
async function resolveImage(source){
 if(!source)return null;
 imageCacheSource=source;
 const img=await loadImage(source);if(imageCacheSource===source)imageCache=img;
 return img;
}
const L=globalThis.SableProductLayers;
const layerImage=id=>loadImage('studio-media:'+id);
const layerCache=L.cachedLoader(layerImage);
async function uploadLayer(blob,name){
 const m=await api('/api/media?name='+encodeURIComponent((name||'Produit').slice(0,160)),{method:'POST',headers:{'Content-Type':blob.type},body:blob});return m.id;
}
async function referenceBlob(){
 const img=await resolveImage(imageSource());if(!img)return null;
 const c=document.createElement('canvas');c.width=img.naturalWidth||img.width;c.height=img.naturalHeight||img.height;c.getContext('2d').drawImage(img,0,0);
 return toBlob(c,'image/png');
}
async function editLayers(){
 const target=draft;
 try{
  if(standalone)throw Error('Connectez-vous au Studio pour enregistrer les produits séparément.');
  $('ad-product-layers').disabled=true;
  const img=target.visualLayers?.length?null:await L.retry(()=>resolveImage(imageSource())),initial=await L.initial(target,img,layerImage);
  await L.open({ad:target,initial,reference:imageSource()?referenceBlob:null,replaceReference:!target.visualLayers?.length,
   onApply:async list=>{const layers=await L.materialize(list,uploadLayer);
    if(draft!==target)throw Error('La création a changé.');
    target.visualLayers=layers;target.mediaId=target.mediaId||layers[0].mediaId;
    persist();await load();refreshMedia();}});
 }catch(e){notify(e.message,true);}finally{$('ad-product-layers').disabled=false;}
}
$('ad-product-layers').onclick=editLayers;
let productEditor=null,productTuning=null,previewImage=null;
let previewScreen=null,imageEditor=null,campaignNameAuto=true;
function defaultCampaignName(){
 return String(draft.fields.product||draft.fields.title||'').trim().slice(0,100);
}
function syncCampaignName(){
 const input=$('ad-name');
 if(input&&campaignNameAuto)input.value=defaultCampaignName();
}
$('ad-name').oninput=()=>{campaignNameAuto=!$('ad-name').value.trim();if(editingId)persist();};
 for(const id of ['ad-start','ad-end','ad-duration'])$(id).addEventListener('input',()=>{if(editingId)persist();});
$('ad-name').onblur=()=>syncCampaignName();
 // Restore the playlist target together with the local draft after a page reload.
 const restoredEdit=saved.campaignEdit;
 if(restoredEdit&&typeof restoredEdit.id==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(restoredEdit.id)&&restoredEdit.theme===draft.theme&&restoredEdit.template===draft.template){
  editingId=restoredEdit.id;libraryId=null;campaignNameAuto=restoredEdit.autoName!==false;
  $('ad-name').value=restoredEdit.name||'';$('ad-start').value=restoredEdit.start||'';$('ad-end').value=restoredEdit.end||'';$('ad-duration').value=restoredEdit.duration||'8';
 }
function directEntries(){
 if(draft.visualLayers?.length)return layerCache.peek(draft)||[];
 const canvas=$('ad-preview');return previewImage?L.single(draft,previewImage,canvas.getContext('2d')):[];
}
function changeDirect(l){
 if(!draft.visualLayers?.length)L.applySingle(draft,l.image,l.frame,$('ad-preview').getContext('2d'));
}
function paintPreview(ctx,img){
 previewImage=img;
 A.render(ctx,draft,img,{placeholders:true,productLayers:layerCache.peek(draft)});
 $('ad-visual-tuning').hidden=!directEntries().length;
 $('ad-preview').classList.toggle('product-layer-editable',!!directEntries().length);
 productEditor?.handles();productTuning?.sync();previewScreen?.update(img);
}
function drawPreview(){
 const canvas=$('ad-preview'),ctx=canvas?.getContext?.('2d');if(!ctx)return;
 const source=imageSource(),g=++generation;
 if(source!==imageCacheSource){imageCacheSource=source;imageCache=null;}
 if(draft.visualLayers?.length&&!layerCache.peek(draft))layerCache.ready(draft).then(()=>{if(g===generation)drawPreview();}).catch(()=>{if(g===generation)$('ad-image-name').textContent='Un produit ne peut pas être chargé. Actualisez pour réessayer.';});
 paintPreview(ctx,source===imageCacheSource?imageCache:null);
 if(source&&!(source===imageCacheSource&&imageCache))resolveImage(source).then(img=>{if(g===generation)paintPreview(ctx,img);}).catch(()=>{if(g===generation)$('ad-image-name').textContent='Ce visuel ne peut pas être chargé.';});
}
$('ad-toggle-motion').onclick=()=>{
 if(previewScreen)return;
 previewScreen=globalThis.SablePreviewScreen.open((host,img)=>{
  const source=imageSource(),picture=img===undefined?(source===imageCacheSource?imageCache:null):img;
  A.mountAnimated(host,draft,picture,{width:1920,height:1080,placeholders:true,productLayers:layerCache.peek(draft)});
 },()=>{previewScreen=null;});
 const source=imageSource();if(source&&!(source===imageCacheSource&&imageCache))drawPreview();
};
function refreshMedia(){const images=state.media.filter(x=>x.type.startsWith('image/'));$('ad-media').innerHTML='<option value="">Aucun visuel</option>'+images.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.name)+'</option>').join('');
 $('ad-media').value=images.some(x=>x.id===draft.mediaId)?draft.mediaId:'';
 $('ad-image-name').textContent=localImageName?localImageName+' — visuel de cette session':(images.find(x=>x.id===draft.mediaId)?.name||'');
 qualityAvailability();drawPreview();globalThis.ProductFinder?.sync('ad');
}
function syncPalette(){
 const palettes=A.themes[draft.theme].palettes;
 const index=palettes.findIndex(([,bg,accent])=>bg.toLowerCase()===draft.bg.toLowerCase()&&accent.toLowerCase()===draft.accent.toLowerCase());
 $('ad-palette').value=index<0||draft.mainBg?'custom':String(index);
}
let colorTools=null;
const inkFields=[['backgroundTextColor','ad-background-text-color'],['priceTextColor','ad-price-text-color'],['textColor','ad-text-color']];
function syncInkColors(){
 const zones=A.textZonePreviews(draft),main=$('ad-main-bg'),mainReset=$('ad-main-bg-auto');
 if(main)main.value=draft.mainBg||zones.textColor.base;
 if(mainReset){mainReset.textContent=draft.mainBg?'Auto':'Auto ✓';mainReset.setAttribute?.('aria-pressed',String(!draft.mainBg));}
 for(const [key,id] of inkFields){const input=$(id),reset=$(id+'-auto'),sample=$(id+'-sample'),warning=$(id+'-warning'),zone=zones[key];if(input)input.value=zone.ink;if(reset){reset.textContent=draft[key]?'Auto':'Auto ✓';reset.setAttribute?.('aria-pressed',String(!draft[key]));}if(sample?.style){sample.style.background=zone.background;sample.style.color=zone.ink;}if(warning)warning.hidden=!zone.lowContrast;}
 colorTools?.sync();
}
for(const [key,id] of inkFields){
 const input=$(id),reset=$(id+'-auto');
 if(input)input.oninput=()=>{draft[key]=input.value;syncInkColors();persist();drawPreview();};
 if(reset)reset.onclick=()=>{draft[key]=null;syncInkColors();persist();drawPreview();};
}
function renderForm(){
 syncCampaignName();
 $('ad-template').innerHTML=Object.entries(A.templates).map(([k,t])=>'<option value="'+k+'">'+esc(t.label)+'</option>').join('');
 $('ad-template').value=draft.template;$('ad-bg').value=draft.bg;$('ad-accent').value=draft.accent;syncInkColors();
 $('ad-palette').innerHTML=A.themes[draft.theme].palettes.map(([name],i)=>'<option value="'+i+'">'+esc(name)+'</option>').join('')+'<option value="custom">Personnalisée</option>';syncPalette();
 document.querySelectorAll('[data-theme]').forEach(x=>{x.classList.toggle('active',x.dataset.theme===draft.theme);x.setAttribute('aria-pressed',String(x.dataset.theme===draft.theme));});
 $('ad-fields').innerHTML=A.templates[draft.template].fields.map(f=>{
   const caption=f.label+(f.id==='oldPrice'?' (ex. 10,99 ou 10.99)':['price','unitPrice'].includes(f.id)?' (ex. 8,99 ou 8.99)':'');
   const id='ad-field-'+f.id, label='<label for="'+id+'">'+esc(caption)+(f.required?' *':' <span>facultatif</span>')+'</label>';
   if(f.id==='capacity'){
    const parts=A.quantityParts(draft.fields.capacity),unit=draft.capacityUnit||parts.unit;
    const value=unit==='free'?draft.fields.capacity||'':parts.unit===unit?parts.value:'';
    const options=A.quantityUnits.map(u=>'<option value="'+esc(u)+'" '+(u===unit?'selected':'')+'>'+esc(u==='free'?'Texte libre':u)+'</option>').join('');
    return label+'<div class="quantity-choice"><input id="'+id+'" maxlength="55" '+(unit==='free'?'':'inputmode="decimal" ')+'value="'+esc(value||'')+'" placeholder="'+(unit==='free'?'Ex. Paquet de 60':'Ex. 250')+'"><select id="ad-capacity-unit" aria-label="Unité de contenance">'+options+'</select></div>';
   }
   const value=esc(draft.fields[f.id]||'');
   const auto=f.id==='notes'&&A.templates[draft.template].fields.some(x=>x.id==='price')&&A.templates[draft.template].fields.some(y=>y.id==='capacity')?'<small class="helper">Le prix à l’unité est recalculé dès que la contenance ou un prix change. Les autres mentions restent modifiables.</small>':'';
   return label+(f.area?'<textarea id="'+id+'" rows="3" maxlength="'+f.max+'" data-field="'+f.id+'" placeholder="'+esc(f.id==='oldPrice'?'10,99':f.placeholder)+'">'+value+'</textarea>':'<input id="'+id+'" '+(['price','oldPrice','unitPrice'].includes(f.id)?'inputmode="decimal" ':'')+'maxlength="'+f.max+'" data-field="'+f.id+'" value="'+value+'" placeholder="'+esc(f.id==='oldPrice'?'10,99':f.placeholder)+'">')+auto;
 }).join('');
 if($('ad-capacity-unit')&&A.templates[draft.template].fields.some(f=>f.id==='capacity')){
  const input=$('ad-field-capacity'),select=$('ad-capacity-unit');
  const change=()=>{draft.capacityUnit=select.value;draft.fields.capacity=A.formatQuantity(input.value,select.value);updateAutomaticMention(true);persist();drawPreview();};
  input.addEventListener('input',change);
  select.onchange=()=>{const parts=A.quantityParts(draft.fields.capacity);input.value=parts.unit==='free'?parts.value:parts.value;input.inputMode=select.value==='free'?'text':'decimal';input.placeholder=select.value==='free'?'Ex. Paquet de 60':'Ex. 250';change();};
 }
 $('ad-fields').querySelectorAll('[data-field]').forEach(n=>{
  n.addEventListener('input',()=>{
   const id=n.dataset.field;draft.fields[id]=n.value;
   if(id==='notes')draft.notesAuto=false;
   if(['product','title'].includes(id))syncCampaignName();
   if(['capacity','price','oldPrice'].includes(id))updateAutomaticMention(true);
   persist();drawPreview();
  });
  if(['price','oldPrice','unitPrice'].includes(n.dataset.field))n.addEventListener('blur',()=>{
   n.value=A.formatPrice(n.value);draft.fields[n.dataset.field]=n.value;
   if(['price','oldPrice'].includes(n.dataset.field))updateAutomaticMention(true);
   persist();drawPreview();
  });
 });
 $('ad-image-block').hidden=!A.templates[draft.template].image;refreshMedia();
 $('ad-save').textContent=editingId?'Remplacer la slide dans la playlist':'Ajouter à la playlist';$('ad-cancel').hidden=!editingId;
 const mode=$('ad-campaign-edit-mode'),libraryActions=$('ad-library-actions');
 if(mode){mode.hidden=!editingId;$('ad-campaign-edit-name').textContent=editingId?($('ad-name').value||'Slide en cours de modification'):'';}
 if(libraryActions)libraryActions.hidden=!!editingId;
 const save=$('ad-save-creation');if(save)save.textContent=libraryId?'Mettre à jour la création':'Enregistrer la création';globalThis.PptxDraftImporter?.sync('ad');
}
function onShow(){renderForm();}
function openIndividual(){show('ads');const batch=$('ad-ote-batch');if(batch)batch.open=false;$('ad-individual-panel')?.scrollIntoView?.({behavior:'smooth',block:'start'});}
function beginIndividual(){if((editingId||libraryId||draft.fields.product||draft.fields.title)&&!reset(draftSaved))return;openIndividual();}
function reset(force=false){if(!force&&!confirm('Commencer une nouvelle création ? Les champs de ce brouillon seront effacés.'))return false;const style=lastStyle();clearLocal();editingId=null;libraryId=null;campaignNameAuto=true;draft={...A.defaults(style?.theme||draft.theme,draft.template),...(style||{})};$('ad-name').value='';$('ad-start').value='';$('ad-end').value='';$('ad-duration').value='8';persist();renderForm();return true;}
function edit(c){clearLocal();libraryId=null;editingId=c.id;draft=makeDraft(c.theme,c.template,{bg:c.bg,accent:c.accent,mainBg:c.mainBg,textColor:c.textColor,priceTextColor:c.priceTextColor,backgroundTextColor:A.upgradePalette(c).backgroundTextColor,fields:structuredClone(c.fields),capacityUnit:c.capacityUnit,notesAuto:c.notesAuto,mediaId:c.mediaId,productCode:c.productCode,photoCredit:c.photoCredit,imageTransform:A.normalizeImageTransform(c.imageTransform),visualLayers:A.normalizeVisualLayers(c.visualLayers)});campaignNameAuto=!c.name||c.name===defaultCampaignName();$('ad-name').value=c.name||defaultCampaignName();$('ad-start').value=c.start||'';$('ad-end').value=c.end||'';$('ad-duration').value=c.duration;persist();openIndividual();}
function duplicate(c){
 edit(c);editingId=null;libraryId=null;$('ad-name').value=(c.name+' (copie)').slice(0,100);campaignNameAuto=false;persist();draftSaved=false;renderForm();
 notify('Copie prête à modifier. Enregistrez-la pour l’ajouter à la playlist.');
}
document.querySelectorAll('[data-theme]').forEach(b=>b.onclick=()=>{if(b.dataset.theme===draft.theme)return;persist();const old=draft;const d=A.defaults(b.dataset.theme,old.template);draft={...d,capacityUnit:old.capacityUnit,notesAuto:old.notesAuto,mainBg:old.mainBg,textColor:old.textColor,priceTextColor:old.priceTextColor,backgroundTextColor:old.backgroundTextColor,fields:{...old.fields},mediaId:old.mediaId,productCode:old.productCode,photoCredit:old.photoCredit,imageTransform:A.normalizeImageTransform(old.imageTransform),visualLayers:old.visualLayers||[]};persist();renderForm();});
$('ad-template').onchange=()=>{const template=$('ad-template').value;if(!A.templates[template]||template===draft.template)return;persist();const prior=draft;
 const previous=(editingId||libraryId)?null:saved[prior.theme+'-'+template];const common=Object.fromEntries(A.templates[template].fields.filter(f=>prior.fields[f.id]!==undefined).map(f=>[f.id,prior.fields[f.id]]));
 draft=makeDraft(prior.theme,template,previous||{bg:prior.bg,accent:prior.accent,mainBg:prior.mainBg,textColor:prior.textColor,priceTextColor:prior.priceTextColor,backgroundTextColor:prior.backgroundTextColor,capacityUnit:prior.capacityUnit,notesAuto:prior.notesAuto,fields:common,mediaId:prior.mediaId,productCode:prior.productCode,photoCredit:prior.photoCredit,imageTransform:A.normalizeImageTransform(prior.imageTransform),visualLayers:prior.visualLayers||[]});
 if(!A.templates[template].image){draft.mediaId=null;draft.visualLayers=[];draft.photoCredit='';draft.imageTransform=A.normalizeImageTransform();clearLocal();}updateAutomaticMention(true);persist();renderForm();};
$('ad-palette').onchange=()=>{const p=A.themes[draft.theme].palettes[Number($('ad-palette').value)];if(!p)return;draft.bg=p[1];draft.accent=p[2];draft.mainBg=null;syncPalette();$('ad-bg').value=draft.bg;$('ad-accent').value=draft.accent;syncInkColors();persist();drawPreview();colorTools?.remember(p[1],p[2]);};
$('ad-main-bg').oninput=()=>{draft.mainBg=$('ad-main-bg').value;syncPalette();syncInkColors();persist();drawPreview();};
$('ad-main-bg-auto').onclick=()=>{draft.mainBg=null;syncPalette();syncInkColors();persist();drawPreview();};
$('ad-bg').oninput=()=>{draft.bg=$('ad-bg').value;syncPalette();syncInkColors();persist();drawPreview();};
$('ad-accent').oninput=()=>{draft.accent=$('ad-accent').value;syncPalette();syncInkColors();persist();drawPreview();};
$('ad-media').onchange=()=>{clearLocal();draft.mediaId=$('ad-media').value||null;draft.visualLayers=[];draft.imageTransform=A.normalizeImageTransform();const item=state.media.find(m=>m.id===draft.mediaId);draft.photoCredit=item?.product?.credit||item?.credit||'';if(item?.product?.code)draft.productCode=item.product.code;persist();refreshMedia();};
$('ad-image-clear').onclick=()=>{clearLocal();draft.mediaId=null;draft.visualLayers=[];draft.photoCredit='';draft.imageTransform=A.normalizeImageTransform();persist();refreshMedia();};
$('ad-image-upload').onchange=async e=>{const file=e.target.files?.[0];e.target.value='';if(!file)return;const target=draft;
 try{const normalized=await globalThis.SablePackshot.normalizeImage(file),blob=normalized.blob;if(draft!==target)return;const name=normalized.converted?(file.name.replace(/\.[^.]+$/,'')+'.png'):file.name;
 draft.imageTransform=A.normalizeImageTransform();draft.visualLayers=[];if(standalone){clearLocal();localImageURL=URL.createObjectURL(blob);localImageName=name;draft.mediaId=null;}
 else{status('Import du visuel…');const media=await api('/api/media?name='+encodeURIComponent(name),{method:'POST',headers:{'Content-Type':blob.type},body:blob});if(draft!==target){await load();notify('Visuel conservé dans la médiathèque.');return;}clearLocal();draft.mediaId=media.id;draft.photoCredit='';await load();status('Visuel importé');}
 persist();refreshMedia();if(!standalone)refresh();}catch(err){notify(err.message,true);}};
// Enhance the image already attached to this slide, including after
// opening it through Campagnes > Modifier.
let qualityResult=null,qualityTarget=null,qualityRun=0,qualitySearch=null,qualitySelection=0;
function qualityAvailability(){
 const button=$('ad-enhance-existing'),hint=$('ad-enhance-hint');if(!button)return;
 const available=!!imageSource();button.disabled=!available;
 const search=$('ad-search-source');if(search)search.disabled=!available;
 const panel=$('ad-campaign-visual'),name=$('ad-campaign-visual-name'),current=$('ad-product-compare-current');
 if(panel)panel.hidden=!(editingId&&available);
 if(name&&editingId&&available)name.textContent=state.media.find(m=>m.id===draft.mediaId)?.name||'Visuel déjà associé à la campagne';
 if(current)current.disabled=!available;
 hint.textContent=available?'Rechercher, comparer et détourer le visuel associé.':'Associez une image pour activer la comparaison.';
}
function clearQuality(){
 qualityRun++;qualitySelection++;qualityResult=null;qualityTarget=null;
 if($('ad-quality-compose'))$('ad-quality-compose').disabled=true;
 if($('ad-quality-ai'))$('ad-quality-ai').disabled=true;
 qualitySearch?.destroy();qualitySearch=null;
}
async function openQuality(focusSearch=false){
 const source=imageSource();if(!source)return;
 const target=draft;clearQuality();qualityTarget=target;const run=qualityRun;
 $('ad-quality-apply').disabled=true;$('ad-quality-local').disabled=true;$('ad-quality-hr').disabled=true;$('ad-quality-retry').hidden=true;$('ad-quality-status').textContent='Préparation du comparatif…';
 if(!$('ad-quality-dialog').open)$('ad-quality-dialog').showModal();
 try{
  const img=await resolveImage(source);if(run!==qualityRun)return;
  const canvas=document.createElement('canvas');canvas.width=img.naturalWidth;canvas.height=img.naturalHeight;
  canvas.getContext('2d').drawImage(img,0,0);
  const original=await toBlob(canvas,'image/png');canvas.width=1;canvas.height=1;
  if(run!==qualityRun)return;
  $('ad-quality-ai').disabled=!globalThis.SableCutoutPreview||!globalThis.SableAiCutout;
  $('ad-quality-ai').onclick=async()=>{
   const selection=++qualitySelection;
   try{
    const chosen=await SableCutoutPreview.open(original,{preferAI:true});
    if(!chosen||run!==qualityRun||selection!==qualitySelection)return;
    const prepared={...chosen.result,isOriginal:true,title:'Détourage du visuel actuel',sourcePage:''};
    qualitySearch?.preview(prepared);showPrepared(prepared);
   }catch(e){if(run===qualityRun)$('ad-quality-status').textContent=e.message||'Détourage indisponible.';}
  };
  $('ad-quality-compose').disabled=false;
  $('ad-quality-compose').onclick=async()=>{
   if(!globalThis.SableGroupComposer)return;const selection=++qualitySelection;
   try{const prepared=await SableGroupComposer.open({reference:original,title:'Montage de produits',draft:qualityResult?.compositionDraft,overlap:qualityResult?.compositionOverlap,shadow:qualityResult?.compositionShadow});
    if(!prepared||run!==qualityRun||selection!==qualitySelection)return;qualitySearch?.preview(prepared);showPrepared(prepared);
   }catch(e){if(run===qualityRun)$('ad-quality-status').textContent=e.message||'Montage indisponible.';}
  };
  const showPrepared=prepared=>{
   if(run!==qualityRun||draft!==target)return;
   qualityResult={...prepared,source:!prepared.isOriginal,fromWidth:img.naturalWidth,fromHeight:img.naturalHeight};
   $('ad-quality-status').textContent='Visuel sélectionné · '+prepared.width+' × '+prepared.height+' px. Vous pouvez l’utiliser dans la diapositive.';
   $('ad-quality-apply').disabled=false;
  };
  if(!globalThis.SableVisualSearch)throw Error('Comparatif indisponible. Actualisez le Studio.');
  qualitySearch=globalThis.SableVisualSearch.mount($('ad-quality-search'),()=>original,showPrepared,{
   originalLabel:'Visuel actuel / PowerPoint',actions:$('ad-quality-actions'),
   onPreview:()=>{qualitySelection++;qualityResult=null;$('ad-quality-apply').disabled=true;$('ad-quality-status').textContent='Comparez les images, puis détourer celle qui convient.';}
  });
  $('ad-quality-status').textContent='Choisissez un résultat Lens ou préparez le visuel original.';
  $('ad-quality-hr').disabled=false;
  $('ad-quality-hr').onclick=async()=>{
   const selection=++qualitySelection;$('ad-quality-hr').disabled=true;
   try{
    const result=await SablePackshot.enhanceBirefnetBlob(original);
    if(run!==qualityRun||selection!==qualitySelection)return;
    const selected=await SableBirefnet.compare(original,result.blob);
    if(!selected||run!==qualityRun||selection!==qualitySelection)return;
    const prepared={...result,title:'Détourage BiRefNet_HR',isOriginal:true,sourcePage:''};
    qualitySearch?.preview(prepared);showPrepared(prepared);
   }catch(e){if(run===qualityRun)$('ad-quality-status').textContent=e.message;}
   finally{if(run===qualityRun)$('ad-quality-hr').disabled=false;}
  };
  $('ad-quality-local').disabled=false;
  $('ad-quality-local').onclick=async()=>{
   const selection=++qualitySelection;$('ad-quality-local').disabled=true;
   try{
    const result=await SablePackshot.enhanceBlob(original);if(run!==qualityRun||selection!==qualitySelection)return;
    const prepared={...result,title:'Agrandissement local',isOriginal:true,sourcePage:''};
    qualitySearch?.preview(prepared);showPrepared(prepared);
   }catch(e){if(run===qualityRun)$('ad-quality-status').textContent=e.message;}
   finally{if(run===qualityRun)$('ad-quality-local').disabled=false;}
  };
  if(focusSearch){const searchButton=$('ad-quality-search')?.querySelector('[data-lens-start]');searchButton?.focus();}
 }catch(e){if(run===qualityRun){$('ad-quality-status').textContent=e.message||'Comparatif indisponible.';$('ad-quality-retry').hidden=false;}}
}
if($('ad-enhance-existing')){
 $('ad-enhance-existing').onclick=()=>openQuality();
 if($('ad-search-source'))$('ad-search-source').onclick=()=>openQuality(true);
 if($('ad-campaign-compare'))$('ad-campaign-compare').onclick=()=>openQuality(true);
 if($('ad-product-compare-current'))$('ad-product-compare-current').onclick=()=>openQuality(true);
 if($('ad-quality-retry'))$('ad-quality-retry').onclick=()=>openQuality(true);
 $('ad-quality-cancel').onclick=()=>$('ad-quality-dialog').close();
 $('ad-quality-dialog').addEventListener('close',clearQuality);
 $('ad-quality-apply').onclick=async()=>{
  if(!qualityResult||draft!==qualityTarget)return;
  const target=draft,result=qualityResult,old=state.media.find(m=>m.id===target.mediaId);
  $('ad-quality-apply').disabled=true;
  try{
   if(standalone){clearLocal();target.visualLayers=[];localImageURL=URL.createObjectURL(result.blob);localImageName='Visuel amélioré';target.mediaId=null;}
   else{
    const p=result.source?{}:old?.product||{},ext=result.blob.type==='image/jpeg'?'jpg':result.blob.type==='image/webp'?'webp':result.blob.type==='image/avif'?'avif':'png',params=new URLSearchParams({name:(old?.name||'Visuel').replace(/\.[^.]+$/,'').slice(0,160)+' - source.'+ext});
    if(p.code)for(const [k,v] of Object.entries({code:p.code,productName:p.name,brand:p.brand,source:p.source,provider:p.provider,sourceDate:p.date,quantityText:p.quantityText,credit:p.credit,license:p.license,sourcePage:p.sourcePage,transparent:p.transparent?'1':'0',shadowed:p.shadowed?'1':'0',manufacturer:p.manufacturer?'1':'0'}))if(v)params.set(k,v);
    if(result.visualSources?.length)params.set('visualSources',JSON.stringify(result.visualSources));
    else if(result.source&&result.sourcePage)params.set('visualSources',JSON.stringify([{name:result.title,source:result.sourcePage}]));
    else if(!result.source&&old?.visualSources)params.set('visualSources',JSON.stringify(old.visualSources));
    const savedMedia=await api('/api/media?'+params,{method:'POST',headers:{'Content-Type':result.blob.type},body:result.blob});
    if(draft!==target){await load();throw Error('Le visuel a été conservé dans la médiathèque. La création a changé.');}
    const parts=result.compositionDraft?.length?await L.fromComposition(result.compositionDraft,result.compositionShadow):[];
    const layers=parts.length?await L.materialize(parts,uploadLayer):[];
    clearLocal();target.mediaId=savedMedia.id;target.visualLayers=layers;await load();
   }
   if(result.source||result.kind==='cutout'||result.kind==='transparent')target.imageTransform=A.normalizeImageTransform();
   persist();refreshMedia();$('ad-quality-dialog').close();
   notify(editingId?'Visuel prêt. Remplacez la slide dans la playlist pour enregistrer.':'Visuel amélioré. Enregistrez votre publicité.');
  }catch(e){$('ad-quality-status').textContent=e.message;$('ad-quality-apply').disabled=false;}
 };
}

$('ad-reset').onclick=()=>{if(reset())openIndividual();};
$('ad-open-single').onclick=beginIndividual;
$('ote-batch-open-single').onclick=beginIndividual;
$('ad-cancel').onclick=()=>{reset(true);show('campaigns');};
$('new-ad-from-campaigns').onclick=beginIndividual;
$('ad-form').onsubmit=e=>e.preventDefault();
function validated(){try{if(String(draft.fields.notes||'').length>180)throw Error('Raccourcissez les mentions à 180 caractères avant d’enregistrer.');return A.sanitize(draft);}catch(err){notify(err.message,true);return null;}}
function download(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);}
function toBlob(canvas,type='image/png',quality){return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('Génération impossible')),type,quality));}
async function renderExport(v){const canvas=document.createElement('canvas');canvas.width=1920;canvas.height=1080;const image=await resolveImage(imageSource()),productLayers=await layerCache.ready(v);A.render(canvas.getContext('2d'),v,image,{productLayers});return canvas;}
function exportName(v){return (v.fields.product||v.fields.title||'publicite').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,55)||'publicite';}
$('ad-export-png').onclick=async()=>{if(adBusy)return;const v=validated();if(!v)return;adBusy=true;try{const canvas=await renderExport(v);download(await toBlob(canvas),exportName(v)+'.png');notify('Image Full HD prête.');}catch(err){notify(err.message,true);}finally{adBusy=false;}};
$('ad-export-pdf').onclick=async()=>{if(adBusy)return;const v=validated();if(!v)return;adBusy=true;try{const ad=await renderExport(v),page=document.createElement('canvas');page.width=3508;page.height=2480;const ctx=page.getContext('2d',{alpha:false});ctx.fillStyle='#FFFFFF';ctx.fillRect(0,0,page.width,page.height);const margin=59,w=page.width-2*margin,h=w*9/16;ctx.drawImage(ad,margin,(page.height-h)/2,w,h);const jpg=await toBlob(page,'image/jpeg',.98);const bytes=globalThis.sableNoirPdfBytes([{bytes:new Uint8Array(await jpg.arrayBuffer()),width:page.width,height:page.height}],297,210);download(new Blob([bytes],{type:'application/pdf'}),exportName(v)+'.pdf');notify('PDF A4 prêt.');}catch(err){notify(err.message,true);}finally{adBusy=false;}};
async function saveToCampaign(asCopy=false){
 if(standalone||adBusy)return;const v=validated();if(!v)return;
 const start=$('ad-start').value||null,end=$('ad-end').value||null;if(start&&end&&start>end){notify('La date de fin doit suivre la date de début.',true);return;}
 const values={name:$('ad-name').value.trim()||v.fields.product||v.fields.title||A.templates[v.template].label,start,end,duration:Number($('ad-duration').value)||8,...v};
 let update;try{update=globalThis.SableCampaignEdit.buildCampaignUpdate(state.campaigns,editingId,values,uid,asCopy);}catch(err){notify(err.message,true);return;}
 adBusy=true;
 try{
  if(await saveCampaigns(update.campaigns,update.slide.id)){
   // Keep the saved slide as the editing target if the editor is opened again.
   editingId=update.slide.id;$('ad-name').value=update.slide.name;if(asCopy)campaignNameAuto=false;
   persist();draftSaved=true;renderForm();show('campaigns');
   notify(asCopy?'Copie ajoutée à la playlist.':'Slide enregistrée dans le brouillon de la playlist.');
  }
 }finally{adBusy=false;}
}
$('ad-save').onclick=()=>saveToCampaign();
$('ad-campaign-replace').onclick=()=>saveToCampaign();
$('ad-campaign-copy').onclick=()=>saveToCampaign(true);
function editCreation(c){
 clearLocal();editingId=null;libraryId=c.id;draft=makeDraft(c.ad.theme,c.ad.template,structuredClone(c.ad));persist();
 campaignNameAuto=!c.title||c.title===defaultCampaignName();$('ad-name').value=c.title||defaultCampaignName();$('ad-start').value='';$('ad-end').value='';$('ad-duration').value='8';openIndividual();
}
function asCreation(){
 const v=validated();if(!v)return null;
 if(!libraryId||!state.creations?.some(c=>c.id===libraryId)){libraryId=uid();persist();}
 return {id:libraryId,kind:'ad',ad:v};
}
function markSaved(id){libraryId=id;persist();draftSaved=true;renderForm();}
function applyProduct(target,c,media){
 if(draft!==target)throw Error('La création a changé.');
 clearLocal();if(c.name&&A.templates[draft.template].fields.some(f=>f.id==='product')){
  draft.fields.product=A.productWithBrand(c.name,c.brand).slice(0,110);delete draft.fields.brand;
  const parts=A.quantityParts(String(c.quantityText||'').slice(0,55));draft.capacityUnit=parts.unit;draft.fields.capacity=A.formatQuantity(parts.value,parts.unit);updateAutomaticMention(true);
 }
 draft.mediaId=media.id;draft.visualLayers=[];draft.imageTransform=A.normalizeImageTransform();draft.productCode=c.code;draft.photoCredit=media.product?.credit||c.credit||'';persist();renderForm();
}
async function applyGroup(target,media,title,quantity,parts=null,shadow=false,preparedLayers=null){
 const prepared=preparedLayers?.length?preparedLayers:parts?.length?await L.fromComposition(parts,shadow):[];
 const layers=prepared.length?await L.materialize(prepared,uploadLayer):[];
 if(draft!==target)throw Error('La création a changé.');clearLocal();draft.mediaId=media.id;draft.visualLayers=layers;draft.imageTransform=A.normalizeImageTransform();draft.productCode='';draft.photoCredit=media.credit||'';
 if(title&&A.templates[draft.template].fields.some(f=>f.id==='product'))draft.fields.product=title.slice(0,110);
 if(quantity&&A.templates[draft.template].fields.some(f=>f.id==='quantity'))draft.fields.quantity='Le lot de '+quantity;
 persist();renderForm();
}
function applyImported(target,values,media){
 if(draft!==target)throw Error('La création a changé.');clearLocal();const spec=A.templates[draft.template];draft.fields={};for(const f of spec.fields)draft.fields[f.id]=String(values[f.id]||'').slice(0,f.max);
 if(spec.fields.some(f=>f.id==='product')&&values.brand)draft.fields.product=A.productWithBrand(draft.fields.product,values.brand).slice(0,110);
 const parts=A.quantityParts(draft.fields.capacity);draft.capacityUnit=parts.unit;draft.fields.capacity=A.formatQuantity(parts.value,parts.unit);draft.notesAuto=!String(draft.fields.notes||'').trim();updateAutomaticMention(true);draft.mediaId=spec.image?media?.id||null:null;draft.visualLayers=[];draft.imageTransform=A.normalizeImageTransform();draft.productCode='';draft.photoCredit=media?.credit||'';persist();renderForm();
}
function removeProductImage(){clearLocal();draft.mediaId=null;draft.visualLayers=[];draft.photoCredit='';draft.imageTransform=A.normalizeImageTransform();persist();refreshMedia();}
function openVisualWorkbench(zone='style'){
 if(zone==='image')return editLayers();
 const target=draft;
 return SableVisualWorkbench.open({kind:'ad',initialZone:zone,get:()=>target,openProducts:editLayers,
  hasImage:()=>!!imageSource(),
  textFieldFor:key=>{
   const input=$('ad-field-'+key);if(!input)return null;
   return {label:globalThis.SableSlideEditor.labels[key]||'Texte',multiline:input.tagName==='TEXTAREA',max:input.maxLength,
    get:()=>input.value,set:v=>{input.value=v;input.dispatchEvent(new Event('input',{bubbles:true}));}};
  },
  change:part=>{Object.assign(target,part);if(draft===target){syncPalette();syncInkColors();$('ad-bg').value=target.bg;$('ad-accent').value=target.accent;persist();drawPreview();}},
  render:async canvas=>{const source=imageSource(),img=source?await resolveImage(source):null;A.render(canvas.getContext('2d'),target,img,{placeholders:true,productLayers:await layerCache.ready(target)});}
 });
}
$('ad-visual-style').onclick=()=>openVisualWorkbench();
{
 const canvas=$('ad-preview');let start=null;
 canvas.addEventListener('pointerdown',e=>{start=[e.clientX,e.clientY];},true);
 canvas.addEventListener('click',e=>{
  if(productEditor?.ownsClick()||!start||Math.hypot(e.clientX-start[0],e.clientY-start[1])>6)return;
  // The dialog also provides keyboard-accessible zone selection.
  const r=canvas.getBoundingClientRect(),x=(e.clientX-r.left)/r.width*1920,y=(e.clientY-r.top)/r.height*1080;
  const zones=globalThis.SableSlideEditor.zones(draft,!!imageSource());
  const found=[...zones].reverse().find(([,a,b,w,h])=>x>=a&&x<=a+w&&y>=b&&y<=b+h);
  openVisualWorkbench(found?.[0]||'style');
 },true);
}
productEditor=L.attach($('ad-preview'),{entries:directEntries,active:()=>!previewScreen,
 change:changeDirect,select:()=>productTuning?.sync(),redraw:drawPreview,commit:()=>persist()});
productTuning=L.tuning($('ad-visual-tuning'),{entries:directEntries,selected:()=>productEditor.selected(),
 change:changeDirect,commit:()=>persist(),redraw:drawPreview});
if(globalThis.SableAdControls?.mountColorTools){
 try{
  const ids=[['mainBg','Fond principal','ad-main-bg'],['bg','Fond secondaire','ad-bg'],['accent','Fond du prix','ad-accent'],['backgroundTextColor','Texte de l’accroche','ad-background-text-color'],['priceTextColor','Texte du prix','ad-price-text-color'],['textColor','Texte principal','ad-text-color']];
  colorTools=globalThis.SableAdControls.mountColorTools($('ad-recent-colors'),{id:'ad',fields:ids.map(([key,label,id])=>({key,label,input:$(id),hex:$(id+'-hex')}))});
 }catch(e){console.warn('Couleurs récentes indisponibles :',e.message);}
}
globalThis.AdEditor={onShow,refreshMedia,edit,duplicate,reset,openIndividual,beginIndividual,editCreation,asCreation,markSaved,syncDefaultStyle,productContext:()=>draft,applyProduct,applyGroup,applyImported,removeProductImage};
renderForm();
})();





