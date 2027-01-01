/* Search by barcode or by product name in both creative editors. */
(function(){
'use strict';
const S=globalThis.SablePackshot,widgets={};
let illustration=null,googleGallery=null;
function codeValue(raw){const code=String(raw||'').replace(/[\s-]/g,'');if(!/^(?:\d{7}|\d{8}|\d{12}|\d{13}|\d{14})$/.test(code))throw Error('Saisissez un CIP/ACL de 7 chiffres ou un code-barres EAN/GTIN de 8, 12, 13 ou 14 chiffres.');if(code.length!==7){const a=[...code].map(Number),last=a.pop();if((10-a.reverse().reduce((s,n,i)=>s+n*(i%2===0?3:1),0)%10)%10!==last)throw Error('Code-barres invalide : vérifiez le dernier chiffre.');}return code;}
function context(prefix){return prefix==='label'?labels[active]:globalThis.AdEditor.productContext();}
function contextFields(prefix,target){return prefix==='label'?{name:target.name,brand:target.brand}:{name:target.fields.product||'',brand:target.fields.brand||''};}
function dateDisplay(d){return d&&Number.isFinite(Date.parse(d))?new Date(d).toLocaleDateString('fr-FR'):'Date photo non renseignée';}
function message(w,value){w.status.textContent=value;}
// The enhancement is a reversible variation of exactly the image currently
// previewed (original or cutout). Never stack transformations, nor overwrite
// the previous version. Saving uses the visible variation.
function previewSource(w){
 const original=w.originalToggle.checked||!w.processed||w.processed.kind==='original';
 const base=original?w.original:w.processed.blob;
 const enhanced=!!(w.qualityActive&&w.quality?.base===base);
 return {original,base,enhanced,blob:enhanced?w.quality.result.blob:base};
}
function resetQuality(w){
 w.quality=null;w.qualityActive=false;w.qualityBusy=false;w.qualityError='';
 w.visualSearch?.reset();
 if(w.enhance){w.enhance.disabled=true;w.enhance.textContent='Détourer avec BiRefNet_HR';w.enhance.setAttribute('aria-pressed','false');w.qualityStatus.textContent='';}
}
function showQuality(w){
 w.visualSearch?.refresh();
 const {base,enhanced}=previewSource(w),available=w.quality?.base===base&&!!base;
 w.enhance.disabled=!base||w.sampling||w.qualityBusy;
 w.enhance.setAttribute('aria-pressed',String(enhanced));
 w.enhance.textContent=enhanced?'Revenir au visuel précédent':available?'Afficher le visuel sélectionné':'Détourer avec BiRefNet_HR';
 if(available){const r=w.quality.result;w.qualityStatus.textContent=w.quality.source?(enhanced?'Source retrouvée · '+r.width+' × '+r.height+' px.':'Version précédente affichée.'):(enhanced?'BiRefNet_HR : '+r.fromWidth+' × '+r.fromHeight+' → '+r.width+' × '+r.height+' px · fond transparent.':'Version précédente affichée. Cliquez pour comparer.')+' Aucun détail nouveau n’est reconstitué.';}
 else w.qualityStatus.textContent='';
}
async function toggleQuality(w){
 if(!w.selected||!w.original||w.enhance.disabled||w.qualityBusy||w.sampling||w.use.disabled)return;
 const {base}=previewSource(w),show=w.prefix?showPreview:showIllustrationPreview;
 if(w.quality?.base===base){w.qualityActive=!w.qualityActive;show(w);return;}
 const g=++w.generation,target=w.target;
 w.qualityBusy=true;w.enhance.disabled=w.use.disabled=w.recut.disabled=w.sample.disabled=w.originalToggle.disabled=true;
 w.enhance.textContent='Amélioration en cours…';w.qualityStatus.textContent='Détourage BiRefNet_HR en cours…';
 try{
  const result=await S.enhanceBirefnetBlob(base);
  if(g!==w.generation||target!==w.target)return;
  const selected=await globalThis.SableBirefnet.compare(base,result.blob);
  if(g!==w.generation||target!==w.target)return;
  w.quality={base,result};w.qualityActive=selected;
 }catch(e){if(g===w.generation&&target===w.target){w.qualityError=e.message||'Amélioration impossible. Le visuel précédent est conservé.';}}finally{
  if(g===w.generation&&target===w.target){
   w.qualityBusy=false;w.recut.disabled=w.sample.disabled=false;show(w);
   if(w.qualityError){w.qualityStatus.textContent=w.qualityError;w.qualityError='';}
  }
 }
}
function setupQuality(w){
 resetQuality(w);w.enhance.onclick=()=>toggleQuality(w);
 if(!globalThis.SableVisualSearch||!w.preview)return;
 const host=document.createElement('div'),tools=w.enhance.closest('.visual-quality-tools');
 if(tools&&tools.parentElement)tools.before(host);else w.preview.prepend(host);
 w.visualSearch=SableVisualSearch.mount(host,()=>w.original,source=>{
  const {base}=previewSource(w);if(!base)return;
  w.generation++;w.qualityBusy=false;w.quality={base,source,result:{blob:source.blob,width:source.width,height:source.height}};w.qualityActive=true;
  w.recut.disabled=w.sample.disabled=false;
  (w.prefix?showPreview:showIllustrationPreview)(w);
 },{originalLabel:'Visuel actuel',allowOriginal:false,galleryQuery:()=>nameQuery(w)});
}
function stopCutoutProgress(w){
 w.cutoutController?.abort();w.cutoutController=null;
 w.cutoutProgress?.destroy();w.cutoutProgress?.element.remove();w.cutoutProgress=null;
}
function startCutoutProgress(w){
 stopCutoutProgress(w);
 const controller=new AbortController(),progress=globalThis.SableCutoutProgress?.create();
 w.cutoutController=controller;w.cutoutProgress=progress;
 if(progress&&w.cutoutStatus)w.cutoutStatus.after(progress.element);
 return {signal:controller.signal,onProgress:detail=>{if(w.cutoutController===controller)progress?.update(detail);}};
}
function resetResult(w){
 stopCutoutProgress(w);
 clearTimeout(w.cutoutTimer);w.cutoutRun=(w.cutoutRun||0)+1;
 resetQuality(w);w.generation++;w.candidates=[];if(w.recut)w.recut.disabled=w.sample.disabled=false;if(w.infoResults)w.infoResults.replaceChildren();w.samplePoint=null;w.sampling=false;w.image.classList.remove('select-background');if(w.tolerance){w.tolerance.value='36';w.toleranceValue.textContent='36';}w.selected=null;w.original=null;w.processed=null;w.results.innerHTML='';w.gallery.hidden=true;w.count.textContent='';w.preview.hidden=true;w.originalToggle.checked=false;
 if(w.objectURL){URL.revokeObjectURL(w.objectURL);w.objectURL='';}w.image.removeAttribute('src');
}
function sync(prefix){
 if(prefix==='ad')syncIllustration();
 const w=widgets[prefix];if(!w)return;const target=context(prefix);
 w.root.hidden=prefix==='label'?target.type==='banner':!SableAd.templates[target.template].image||!SableAd.templates[target.template].fields.some(f=>f.id==='product');
 if(target!==w.target){resetResult(w);resetGroup(w);w.target=target;w.code.value=target.productCode||'';w.query.value='';w.lastSearchMode=null;message(w,'');}
 const mediaId=target.mediaId,media=state.media.find(m=>m.id===mediaId);
 w.attached.hidden=!mediaId;w.attachedText.textContent=media?'Visuel associé : '+media.name:mediaId?'Visuel associé':'';
 w.remove.hidden=!mediaId;
}
function useProduct(prefix,target,c,media){
 if(context(prefix)!==target)throw Error('La création a changé. Relancez la recherche.');
 if(prefix==='label'){
  if(c.brand&&!target.brand)target.brand=c.brand.slice(0,45);if(c.name&&!target.name)target.name=c.name.slice(0,100);
  target.productCode=c.code;target.mediaId=media.id;target.photoCredit=media.product?.credit||c.credit||'';
  persistLabels();readSelected();
 }else globalThis.AdEditor.applyProduct(target,c,media);
}
function remove(prefix){const target=context(prefix);if(prefix==='label'){target.mediaId=null;target.photoCredit='';persistLabels();readSelected();}else globalThis.AdEditor.removeProductImage();sync(prefix);}
function thumbnailFor(c){
 if(c.mediaId&&c.source==='local')return c.previewURL||'';
 try{const u=new URL(c.thumbnailURL);if(u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&/^(?:images|static)\.(?:openbeautyfacts|openfoodfacts)\.org$/.test(u.hostname))return u.href;}catch{}
 return '';
}
function makeResults(w,found){
 w.gallery.hidden=!found.length;w.count.textContent=found.length+' visuel'+(found.length===1?'':'s');
 w.results.innerHTML=found.map((c,i)=>{
  const photo=thumbnailFor(c),title=[c.brand,c.name].filter(Boolean).join(' · ')||'Photo du produit';
  const thumbnail='<span class="product-thumb">'+(photo?'<img loading="lazy" decoding="async" referrerpolicy="no-referrer" src="'+esc(photo)+'" alt="" data-gallery-thumb><small hidden>Aperçu indisponible</small>':'<small>Aperçu au clic</small>')+'</span>';
  const origin=c.manufacturer?'Photo fabricant (origine indiquée)':c.professional?'Catalogue professionnel':c.source==='local'?'Visuel déjà enregistré':'Photo communautaire';
  return '<button type="button" class="product-result" aria-pressed="false" data-result="'+i+'">'+thumbnail+'<span class="product-result-text"><strong>'+esc(title)+'</strong><small>'+esc(c.provider||'Catalogue')+(c.quantityText?' · '+esc(c.quantityText):'')+'</small><small>'+esc(dateDisplay(c.date))+' · '+esc(origin)+'</small></span><span class="product-result-action">Choisir</span></button>';
 }).join('');
 w.results.querySelectorAll('[data-gallery-thumb]').forEach(img=>img.onerror=()=>{img.hidden=true;if(img.nextElementSibling)img.nextElementSibling.hidden=false;});
 w.results.querySelectorAll('[data-result]').forEach(b=>b.onclick=()=>select(w,Number(b.dataset.result)));
}
function applyIdentity(w,c){
 const target=w.target;if(context(w.prefix)!==target)return;
 const sameCode=target.productCode===c.code;
 if(c.brand||!sameCode)target.brand=(c.brand||'').slice(0,45);if(c.name||!sameCode)target.name=(c.name||'').slice(0,100);
 if(c.quantity&&c.unit){target.quantity=c.quantity;target.unit=globalThis.SableAd.canonicalUnit(c.unit)||'free';}else if(!sameCode){target.quantity='';target.unit='L';}
 const asset=state.media.find(m=>m.id===target.mediaId),different=asset?.product?.code&&asset.product.code!==c.code;
 if(different){target.mediaId=null;target.photoCredit='';}
 target.productCode=c.code;persistLabels();readSelected();
 message(w,'Fiche préremplie : '+[c.brand,c.name,c.quantity&&c.unit?c.quantity+' '+c.unit:''].filter(Boolean).join(' · ')+'. '+(!c.quantity?'Contenance à saisir. ':'')+(different?'Ancien visuel d’un autre EAN retiré. ':''));
}
async function lookupInfo(w){
 let code;try{code=codeValue(w.code.value);}catch(e){message(w,e.message);return;}
 resetResult(w);w.code.value=code;const g=w.generation;w.info.disabled=true;message(w,'Recherche de la fiche produit (sans photo)…');
 try{
  const result=await api('/api/product-info?code='+encodeURIComponent(code));if(g!==w.generation)return;
  const best=result.best||result.candidates?.[0],notices=result.unavailable?.length?' Sources indisponibles : '+result.unavailable.join(', ')+'.':'';
  if(!best){message(w,'Aucune fiche trouvée pour ce code. Saisissez les champs manuellement.'+notices);return;}
  applyIdentity(w,best);
  if(result.warning)message(w,w.status.textContent+' '+result.warning);
 }catch(e){if(g===w.generation)message(w,e.message+' Vous pouvez remplir les champs manuellement.');}
 finally{w.info.disabled=false;}
}
function nameQuery(w){
 const text=w.query.value.trim().replace(/\s+/g,' '),fields=contextFields(w.prefix,w.target);
 return text||[fields.brand,fields.name].filter(Boolean).join(' ').trim();
}
function updateWebLink(w){const raw=w.code.value.trim();let code='';try{code=codeValue(raw);}catch{}
 const query=nameQuery(w);
 const terms=w.lastSearchMode==='code'&&code?['"'+code+'"',query]:query?[query]:code?['"'+code+'"']:[];
 w.web.href='https://www.google.com/search?tbm=isch&q='+encodeURIComponent([...terms,'photo produit fabricant packshot'].join(' '));
 return !!terms.length;
}
async function search(w,force=false,mode='code'){
 let code='',query='';
 if(mode==='text'){
  query=nameQuery(w).slice(0,120);if(query.length<2){message(w,'Saisissez la marque ou le nom du produit.');return;}
 }else{try{code=codeValue(w.code.value);}catch(e){message(w,e.message);return;}}
 resetResult(w);w.lastSearchMode=mode;if(code)w.code.value=code;if(query)w.query.value=query;updateWebLink(w);
 const g=w.generation;w.search.disabled=w.textSearch.disabled=w.retry.disabled=true;message(w,force?'Nouvelle recherche des visuels en direct…':mode==='text'?'Recherche du nom dans la médiathèque et les catalogues en ligne…':'Recherche du code exact dans les catalogues…');
 try{
  const result=await api('/api/products?'+new URLSearchParams(mode==='text'?{q:query,...(force?{refresh:'1'}:{})}:{code,...(force?{refresh:'1'}:{})}));if(g!==w.generation)return;
  w.candidates=result.candidates||[];makeResults(w,w.candidates);
  const notices=[];if(result.unavailable?.length)notices.push('Sources indisponibles : '+result.unavailable.join(', ')+'.');
  if(w.candidates.length){notices.unshift(w.candidates.length+' visuel(s) trouvé(s). Sources fabricant / professionnelles en priorité quand disponibles ; vérifiez la date et le conditionnement.');message(w,notices.join(' '));}
  else message(w,['Aucune photo trouvée dans les catalogues. Utilisez « Google Images · choisir un visuel » pour accéder à la galerie intégrée.',...notices].join(' '));
 }catch(e){if(g===w.generation)message(w,e.message+' Vous pouvez rechercher sur Google Images puis importer une photo.');}
 finally{w.search.disabled=w.textSearch.disabled=w.retry.disabled=false;}
}
// Recompute on every tolerance change, keeping only the latest result.
function scheduleCutout(w,illustration=false){
 w.toleranceValue.textContent=w.tolerance.value;if(!w.original)return;
 clearTimeout(w.cutoutTimer);w.cutoutRun=(w.cutoutRun||0)+1;w.use.disabled=true;
 w.cutoutStatus.textContent='Mise à jour du détourage…';
 w.cutoutTimer=setTimeout(()=>{w.cutoutTimer=0;if(w.original)(illustration?recutIllustration:recut)(w,w.generation);},180);
}
async function compareCutout(w,illustration=false){
 if(!w?.original||!globalThis.SableCutoutPreview)return;
 const target=w.target,original=w.original,g=w.generation;
 try{
  const chosen=await SableCutoutPreview.open(original,{tolerance:Number(w.tolerance.value),sample:w.samplePoint,shadow:illustration||!w.selected?.shadowed});
  if(!chosen||w.target!==target||w.original!==original||w.generation!==g)return;
  clearTimeout(w.cutoutTimer);w.cutoutRun=(w.cutoutRun||0)+1;w.recut.disabled=w.sample.disabled=false;resetQuality(w);
  const {previewBlob,bounds,...result}=chosen.result;
  w.processed=result;w.samplePoint=chosen.sample;w.tolerance.value=String(chosen.tolerance);w.toleranceValue.textContent=w.tolerance.value;
  w.originalToggle.checked=false;w.sampling=false;(illustration?showIllustrationPreview:showPreview)(w);
 }catch(e){if(w.target===target&&w.original===original)w.cutoutStatus.textContent=e.message||'Comparaison indisponible.';}
}
// A hand-drawn outline also works on photographs with textured backgrounds.
async function traceVisual(w){
 if(!w?.original)return;
 const target=w.target,g=w.generation,original=w.original;
 try{
  const result=await SableVisualReview.open(original,{title:'Tracer le contour du produit',manual:true});
  if(!result||w.target!==target||w.generation!==g||w.original!==original)return;
  clearTimeout(w.cutoutTimer);w.cutoutRun=(w.cutoutRun||0)+1;w.recut.disabled=w.sample.disabled=false;
  resetQuality(w);w.samplePoint=null;w.sampling=false;w.processed={...result,reason:'Contour tracé · PNG transparent'+(result.shadowAdded?' avec ombre portée':'')+'.'};
  w.originalToggle.checked=false;(w.prefix?showPreview:showIllustrationPreview)(w);
 }catch(e){if(w.target===target&&w.generation===g){if(w.prefix)message(w,e.message);else w.status.textContent=e.message;}}
}
function showPreview(w){
 if(!w.selected||!w.original)return;
 const {original:useOriginal,blob}=previewSource(w);
 if(w.objectURL)URL.revokeObjectURL(w.objectURL);w.objectURL=URL.createObjectURL(blob);
 w.image.src=w.objectURL;w.preview.hidden=false;w.title.textContent=[w.selected.brand,w.selected.name].filter(Boolean).join(' · ')||'Photo du produit';
 w.details.textContent=w.selected.provider+' · '+dateDisplay(w.selected.date)+(w.selected.quantityText?' · '+w.selected.quantityText:'')+(w.selected.credit?' · '+w.selected.credit:'')+(w.selected.importFormat?' · '+w.selected.importFormat+' converti en PNG':'');
 w.sourceLink.hidden=!w.selected.sourcePage;if(w.selected.sourcePage)w.sourceLink.href=w.selected.sourcePage;
 w.cutoutStatus.textContent=useOriginal?'Image originale.':w.processed.reason;
 if(w.processed?.kind==='original')w.cutoutStatus.textContent=w.processed.reason;
 w.originalToggle.disabled=!w.processed;w.use.disabled=false;w.provenance.hidden=w.selected.source!=='manual';
 if(w.sampling){w.cutoutStatus.textContent='Cliquez sur une zone du fond à supprimer (pas sur le produit).';w.image.classList.add('select-background');}else w.image.classList.remove('select-background');
 w.use.textContent='Utiliser ce visuel';showQuality(w);
}
async function recut(w,g=w.generation){
 clearTimeout(w.cutoutTimer);w.cutoutTimer=0;const run=w.cutoutRun=(w.cutoutRun||0)+1;
 if(!w.original||!w.selected)return;
 resetQuality(w);w.sampling=false;w.image.classList.remove('select-background');w.use.disabled=w.recut.disabled=w.sample.disabled=true;w.originalToggle.checked=false;message(w,'Détourage de l’image et création de l’ombre portée…');
 const progress=startCutoutProgress(w);
 let processed;try{processed=w.selected.shadowed&&w.selected.transparent&&!w.samplePoint?{blob:w.original,kind:'transparent',shadowAdded:false,reason:'Visuel déjà détouré avec ombre portée.'}:await S.processBlob(w.original,{tolerance:Number(w.tolerance.value),sample:w.samplePoint,shadow:!w.selected.shadowed,...progress});}catch{processed={blob:w.original,kind:'original',reason:'Le détourage a échoué. Vérifiez le format puis réessayez.'};}
 if(g!==w.generation||run!==w.cutoutRun)return;if(processed.reason==='Visuel déjà détouré avec ombre portée.')progress.onProgress({stage:'complete',label:'Visuel déjà détouré'});w.processed=processed;w.recut.disabled=w.sample.disabled=false;showPreview(w);message(w,'Vérifiez que le visuel correspond au produit vendu avant de l’utiliser.');
}
async function previewBlob(w,c,blob,g){
 w.selected=c;w.original=blob;w.processed=null;w.samplePoint=null;w.tolerance.value='36';w.toleranceValue.textContent='36';w.sourceURL.value='';w.manufacturer.checked=false;w.photoDate.value='';w.originalToggle.checked=false;w.use.disabled=true;
 await recut(w,g);
}
async function select(w,index){
 const c=w.candidates[index];if(!c)return;
 const g=++w.generation;w.preview.hidden=true;w.sampling=false;w.use.disabled=true;w.results.querySelectorAll('[data-result]').forEach(b=>{const selected=Number(b.dataset.result)===index;b.setAttribute('aria-pressed',String(selected));b.classList.toggle('selected',selected);});message(w,'Téléchargement et détourage du visuel…');
 try{
  const url=c.mediaId?mediaUrl(c.mediaId):'/api/product-image?'+new URLSearchParams({code:c.code,source:c.source,key:c.key});
  const response=await StudioCloud.request(url);if(!response.ok)throw Error('Le téléchargement de cette photo a échoué. Essayez un autre visuel.');
  const normalized=await S.normalizeImage(await response.blob());if(g!==w.generation)return;
  await previewBlob(w,{...c,importFormat:normalized.converted?normalized.format:''},normalized.blob,g);if(g===w.generation)w.preview.scrollIntoView?.({behavior:'smooth',block:'start'});
 }catch(e){if(g===w.generation)message(w,e.message);}
}
async function importFile(w,file){
 if(!file)return;let code='';if(w.lastSearchMode!=='text'&&w.code.value.trim())try{code=codeValue(w.code.value);}catch{} // Importing an image never requires a barcode.
 resetResult(w);const fields=contextFields(w.prefix,w.target),target=w.target,g=w.generation;
 const c={code,...fields,name:fields.name||(!code?nameQuery(w):''),source:'manual',provider:'Photo importée',date:null,credit:'',license:'',sourcePage:'',quantityText:''};
 message(w,'Lecture de l’image et conversion si nécessaire…');
 try{const normalized=await S.normalizeImage(file);if(g!==w.generation||w.target!==target)return;
  c.importFormat=normalized.converted?normalized.format:'';await previewBlob(w,c,normalized.blob,g);if(g===w.generation)w.preview.scrollIntoView?.({behavior:'smooth',block:'start'});
 }catch(e){if(g===w.generation)message(w,e.message);}
}
function imageTransfer(transfer){
 const files=[...(transfer?.files||[])];const f=files.find(x=>x.type.startsWith('image/')||/\.(?:png|jpe?g|jfif|gif|webp|avif|bmp|svg|tiff?|heic|heif|ico)$/i.test(x.name||''))||files[0];
 if(f)return f;
 for(const item of Array.from(transfer?.items||[]))if(item.kind==='file'){const file=item.getAsFile?.();if(file)return file;}
 return null;
}
async function pasteImage(w){
 const target=w.target,g=w.generation;w.drop.focus?.();
 try{
  if(!globalThis.navigator?.clipboard?.read)throw Error('Clipboard unavailable');
  const items=await navigator.clipboard.read();
  if(g!==w.generation||target!==w.target)return;
  for(const item of items){const type=item.types.find(t=>t.startsWith('image/'));if(type){const blob=await item.getType(type);if(g===w.generation&&target===w.target)await importFile(w,blob);return;}}
  message(w,'Aucune image dans le presse-papiers. Dans Google Images, choisissez « Copier l’image », puis collez-la ici.');
 }catch{if(g===w.generation&&target===w.target)message(w,'Collez l’image ici (Ctrl+V ou collage tactile), ou choisissez le fichier enregistré.');}
}
async function save(w){
 if(!w.selected||!w.original||w.use.disabled)return;
 const c=w.selected,target=w.target,g=w.generation;
 if(c.source==='manual'){
  const raw=w.sourceURL.value.trim();let sourcePage='';if(raw){try{const u=new URL(raw);if(u.protocol!=='https:'||u.username||u.password)throw Error();sourcePage=u.href;}catch{message(w,'Renseignez une adresse HTTPS valide pour la source.');return;}}
  if(w.manufacturer.checked&&!sourcePage){message(w,'Indiquez le lien du fabricant pour conserver la provenance.');return;}
  c.sourcePage=sourcePage;c.manufacturer=w.manufacturer.checked&&!!sourcePage;c.provider=c.manufacturer?'Photo fabricant (signalée)':c.provider==='Google Images'?'Google Images':'Photo importée';c.date=w.photoDate.value||null;
 }
 w.use.disabled=true;message(w,'Enregistrement du visuel dans la médiathèque…');
 try{
  const {original,blob,enhanced}=previewSource(w);
  let media;
  if(c.mediaId&&original&&!enhanced)media=state.media.find(m=>m.id===c.mediaId);
  else if(!enhanced&&c.mediaId&&c.transparent&&w.processed?.kind==='transparent'&&!w.processed.shadowAdded)media=state.media.find(m=>m.id===c.mediaId);
  if(!media){
   const modified=!original&&w.processed.kind==='cutout';
   const shadowAdded=!original&&!!w.processed.shadowAdded;const credit=c.credit?(c.credit+(modified&&!c.credit.includes('détourée')?' · photo détourée':'')+(shadowAdded&&!c.credit.includes('ombre portée')?' · ombre portée':'')+(enhanced?' · fond transparent':'')):'';
   const source=enhanced?w.quality?.source:null;
   const params=new URLSearchParams({name:[c.code,c.brand,c.name||'Visuel produit'].filter(Boolean).join(' - '),code:c.code,productName:c.name||'',brand:c.brand||'',source:source?'manual':c.source==='local'?'local':c.source,provider:source?'Google Lens':c.provider||'',sourceDate:source?'':c.date||'',quantityText:c.quantityText||'',credit:source?'':credit,license:source?'':c.license||'',sourcePage:source?source.sourcePage||'':c.sourcePage||'',manufacturer:source?'0':c.manufacturer?'1':'0',shadowed:String(!source&&(c.shadowed||shadowAdded)?1:0),transparent:String(!source&&(!original||!!c.transparent)?1:0)});
   const sourcePage=source?source.sourcePage:c.sourcePage;if(!c.code&&sourcePage)params.set('visualSources',JSON.stringify([{name:c.name||'Visuel produit',source:sourcePage,credit:source?'':c.credit||''}]));
   media=await api('/api/media?'+params,{method:'POST',headers:{'Content-Type':blob.type},body:blob});
   await load();
  }
  if(context(w.prefix)!==target||g!==w.generation){message(w,'Photo conservée dans la médiathèque. Relancez la recherche sur la création active.');return;}
  useProduct(w.prefix,target,c,media);message(w,'Visuel ajouté et enregistré. Vérifiez les champs avant d’imprimer ou de diffuser.');notify('Visuel produit ajouté.');sync(w.prefix);
 }catch(e){message(w,e.message);}
 finally{w.use.disabled=false;}
}
function clearGroupPreview(w){if(w.group?.previewURL){URL.revokeObjectURL(w.group.previewURL);w.group.previewURL='';}if(w.group){w.group.preview.hidden=true;w.group.save.disabled=true;w.group.blob=null;w.group.compositionSources=null;w.group.compositionDraft=null;w.group.layerDraft=null;w.group.compositionOverlap=null;w.group.compositionShadow=null;}}
function resetGroup(w){if(!w.group)return;const g=w.group;g.generation++;clearGroupPreview(w);for(const item of g.items)URL.revokeObjectURL(item.url);g.items=[];g.pptx=[];g.releasePptx?.();g.picker.replaceChildren();g.title.value='';g.message.textContent='';renderGroup(w);}
function renderGroup(w){const g=w.group;if(!g)return;g.quantityWrap.hidden=g.mode.value!=='same';g.list.innerHTML='';g.items.forEach((item,i)=>{const row=document.createElement('div');row.className='montage-item';const img=document.createElement('img');img.src=item.url;img.alt='';const span=document.createElement('span');span.textContent=item.name;const b=document.createElement('button');b.className='text-btn danger';b.type='button';b.textContent='Retirer';b.onclick=()=>{URL.revokeObjectURL(item.url);g.items.splice(i,1);g.generation++;clearGroupPreview(w);renderGroup(w);};row.append(img,span,b);g.list.append(row);});g.make.disabled=!g.items.length;}
function addGroupItem(w,blob,name,credit='',source=''){
 const g=w.group;if(g.items.length>=8)throw Error('Un montage peut contenir jusqu’à 8 photos.');if(!blob||!/^image\/(png|jpeg|webp|gif)$/.test(blob.type)||blob.size>30*1024*1024)throw Error('Image non prise en charge.');
 g.generation++;clearGroupPreview(w);g.items.push({blob,name:String(name||'Visuel produit').slice(0,100),credit:String(credit||'').slice(0,170),source:String(source||'').slice(0,350),url:URL.createObjectURL(blob)});renderGroup(w);g.panel.open=true;g.message.textContent=g.items.length+' photo(s) dans le montage.';
}
function montageTitle(g){return g.title.value.trim();}
async function applyGroup(w,blob,name,credit,quantity=null,isMontage=true,sources=[],parts=null,shadow=false,layers=null){
 const g=w.group,target=w.target;if(!blob)return;if(g.busy)return;g.busy=true;g.save.disabled=true;g.message.textContent='Enregistrement du visuel…';
 try{const params=new URLSearchParams({name:name||(isMontage?'Montage de produits':'Visuel PowerPoint'),credit:credit||''});if(sources.length)params.set('visualSources',JSON.stringify(sources));const media=await api('/api/media?'+params,{method:'POST',headers:{'Content-Type':blob.type},body:blob});await load();
  if(context(w.prefix)!==target){g.message.textContent='Visuel enregistré dans la médiathèque ; la création active a changé.';return;}
  if(w.prefix==='label'){target.mediaId=media.id;target.productCode='';target.photoCredit=media.credit||'';if(name)target.name=name.slice(0,100);if(isMontage)target.quantity='';persistLabels();readSelected();}
  else await globalThis.AdEditor.applyGroup(target,media,name,quantity,parts,shadow,layers);
  g.message.textContent=isMontage?'Montage enregistré. Vérifiez le nom, les prix et la contenance totale.':'Visuel PowerPoint enregistré. Vérifiez le contenu de la création.';notify('Visuel ajouté à la création.');
 }catch(e){g.message.textContent=e.message;}finally{g.busy=false;g.save.disabled=!g.blob;}
}
function setupGroup(w){
 const p=w.prefix,group=document.createElement('details');group.className='visual-group';group.innerHTML=`<summary>Créer un visuel de gamme ou de lot / importer un PowerPoint</summary>
 <label for="${p}-group-mode">Type de montage</label><select id="${p}-group-mode"><option value="range">Gamme de plusieurs produits</option><option value="same">Lot du même produit</option><option value="mixed">Lot de produits différents</option></select>
 <div id="${p}-group-quantity-wrap" hidden><label for="${p}-group-quantity">Nombre d’exemplaires du produit</label><input id="${p}-group-quantity" type="number" min="2" max="12" step="1" value="2"></div>
 <label for="${p}-group-title">Nom de la gamme ou du lot <span>facultatif</span></label><input id="${p}-group-title" maxlength="100" placeholder="Ex. Gamme solaire, lot découverte">
 <p class="helper">Recherchez chaque produit par son code ou son nom, puis cliquez sur « Ajouter au montage ». Vous pouvez aussi importer des images sans code.</p>
 <div class="product-import-row"><label class="btn secondary" for="${p}-group-file">Ajouter des images</label><input id="${p}-group-file" type="file" accept="image/*,.jfif,.avif,.bmp,.svg,.tif,.tiff,.heic,.heif,.ico" multiple hidden><label class="btn secondary" for="${p}-group-pptx">Importer PowerPoint</label><input id="${p}-group-pptx" type="file" accept=".ppt,.pptx,.pptm,.pps,.ppsx,.ppsm,.pot,.potx,.potm" hidden></div>
 <div id="${p}-group-pptx-picker" class="pptx-picker"></div><div id="${p}-group-list" class="montage-list"></div>
 <div class="group-composer-actions"><button type="button" class="btn secondary" id="${p}-group-layered">Composer avec chevauchement</button><button type="button" class="btn secondary" id="${p}-group-make">Générer le montage en grille</button></div>
 <div id="${p}-group-preview" class="product-preview" hidden><div class="packshot-checker"><img id="${p}-group-image" alt="Aperçu du montage"></div><button type="button" class="btn primary wide" id="${p}-group-save" disabled>Utiliser ce montage</button></div>
 <p id="${p}-group-message" class="product-status" role="status" aria-live="polite"></p>`;
 w.root.appendChild(group);const g=w.group={panel:group,items:[],pptx:[],generation:0,blob:null,previewURL:''};for(const [k,id]of Object.entries({mode:'mode',quantityWrap:'quantity-wrap',quantity:'quantity',title:'title',list:'list',file:'file',pptxFile:'pptx',picker:'pptx-picker',make:'make',preview:'preview',image:'image',save:'save',message:'message'}))g[k]=$(p+'-group-'+id);
 const layered=$(p+'-group-layered');layered.onclick=async()=>{
  if(!globalThis.SableGroupComposer)return;const target=w.target;
  try{const result=await SableGroupComposer.open({reference:w.original||null,items:g.items,draft:g.compositionDraft,overlap:g.compositionOverlap??undefined,shadow:g.compositionShadow??undefined});if(!result||w.target!==target)return;
   clearGroupPreview(w);g.blob=result.blob;g.compositionSources=result.visualSources;g.compositionDraft=result.compositionDraft;g.compositionOverlap=result.compositionOverlap;g.compositionShadow=result.compositionShadow;g.previewURL=URL.createObjectURL(result.blob);g.image.src=g.previewURL;g.preview.hidden=false;g.save.disabled=false;g.message.textContent='Montage avec chevauchement prêt à utiliser.';
  }catch(e){g.message.textContent=e.message;}
 };
 const add=document.createElement('button');add.type='button';add.className='btn secondary wide';add.textContent='Ajouter au montage';w.preview.appendChild(add);
 add.onclick=()=>{if(!w.selected||!w.original)return;const original=w.originalToggle.checked||!w.processed||w.processed.kind==='original';const c=w.selected,credit=c.credit?(c.credit+(!original&&w.processed.kind==='cutout'?' · photo détourée':'')):'';try{addGroupItem(w,original?w.original:w.processed.blob,[c.brand,c.name].filter(Boolean).join(' · ')||'Produit',credit,c.sourcePage);}catch(e){g.message.textContent=e.message;g.panel.open=true;}};
 g.mode.onchange=g.quantity.oninput=()=>{g.generation++;clearGroupPreview(w);renderGroup(w);};
 g.file.onchange=async e=>{const files=[...e.target.files];e.target.value='';const target=w.target;for(const f of files){try{if(w.target!==target)return;const normalized=await S.normalizeImage(f);const result=await S.processBlob(normalized.blob);if(w.target!==target)return;addGroupItem(w,result.blob,f.name.replace(/\.[^.]+$/,''));}catch(err){g.message.textContent=err.message;break;}}};
 g.pptxFile.onchange=async e=>{const file=e.target.files?.[0];e.target.value='';if(!file)return;const target=w.target,gen=++g.generation;g.releasePptx?.();g.picker.replaceChildren();g.message.textContent='Lecture locale des images du PowerPoint…';
  try{const images=await globalThis.SableVisualGroup.readPptx(file);if(w.target!==target||gen!==g.generation)return;g.pptx=images;
   const title=document.createElement('label');title.textContent='Images trouvées dans le PowerPoint ('+images.length+')';const select=document.createElement('select');select.setAttribute('aria-label','Image du PowerPoint');images.forEach((a,i)=>{const o=document.createElement('option');o.value=String(i);o.textContent=(a.slides.length?'Diapo '+a.slides.map(s=>s.slide).join(', ')+' — ':'')+a.name;select.append(o);});
   const preview=document.createElement('img');preview.alt='Image PowerPoint à vérifier';preview.className='pptx-preview';const txt=document.createElement('p');txt.className='helper';let url='',current=null,seq=0;
   const view=async()=>{const token=++seq;current=null;use.disabled=true;append.disabled=true;const a=images[Number(select.value)];try{const blob=await a.blob();if(token!==seq||w.target!==target||!g.picker.contains(select))return;if(url)URL.revokeObjectURL(url);url=URL.createObjectURL(blob);preview.src=url;current={blob,a};use.disabled=false;append.disabled=false;txt.textContent=a.slides.map(s=>s.text).filter(Boolean).join(' / ').slice(0,500)||'Vérifiez le visuel extrait.';}catch(err){g.message.textContent=err.message;}};
   g.releasePptx=()=>{if(url)URL.revokeObjectURL(url);url='';};const buttons=document.createElement('div');buttons.className='product-import-row';const use=document.createElement('button'),append=document.createElement('button');for(const b of [use,append]){b.type='button';b.className='btn secondary';}use.textContent='Utiliser cette image';append.textContent='Ajouter au montage';use.onclick=()=>{if(current&&w.target===target)applyGroup(w,current.blob,montageTitle(g),'',null,false);};append.onclick=async()=>{if(!current||w.target!==target)return;const {blob,a}=current;try{const result=await S.processBlob(blob);if(w.target===target)addGroupItem(w,result.blob,a.name);}catch(err){g.message.textContent=err.message;}};buttons.append(use,append);g.picker.append(title,select,preview,txt,buttons);select.onchange=view;await view();g.message.textContent='Sélectionnez une image. Les textes de la diapo sont affichés à titre indicatif ; vérifiez-les avant utilisation.';
  }catch(err){g.message.textContent=err.message;}};
 g.make.onclick=async()=>{const generation=++g.generation;clearGroupPreview(w);g.make.disabled=true;g.message.textContent='Génération du montage…';try{const blob=await globalThis.SableVisualGroup.compose(g.mode.value,g.items,g.quantity.value);if(generation!==g.generation)return;if(w.prefix!=='label'&&globalThis.SableProductLayers){
   const items=g.mode.value==='same'?Array.from({length:Number(g.quantity.value)},()=>g.items[0]):g.items;
   g.layerDraft=await SableProductLayers.fromBlobs(items.map(x=>x.blob),items.map(x=>x.name));
   if(generation!==g.generation)return;
  }
  g.blob=blob;g.previewURL=URL.createObjectURL(blob);g.image.src=g.previewURL;g.preview.hidden=false;g.save.disabled=false;g.message.textContent='Vérifiez le montage avant de l’utiliser.';}catch(e){if(generation===g.generation)g.message.textContent=e.message;}finally{g.make.disabled=!g.items.length;}};
 g.save.onclick=()=>{if(!g.blob)return;const same=g.mode.value==='same',mixed=g.mode.value==='mixed',count=g.compositionDraft?.length??g.items.length,n=same?(g.compositionDraft?count:Number(g.quantity.value)):mixed?count:null,title=montageTitle(g)||(same?(g.compositionDraft?.[0]?.name||g.items[0]?.name||'Lot')+' x'+n:'');const credit=[...new Set(g.items.map(x=>x.credit).filter(Boolean))].join(' · ');const sources=g.compositionSources||g.items.map(({name,credit,source})=>({name,credit,source}));applyGroup(w,g.blob,title,credit,n,true,sources,g.compositionDraft,g.compositionShadow,g.layerDraft);};renderGroup(w);
}
function setup(prefix){
 const root=$(prefix+'-product-finder');if(!root)return;
 const w={prefix,root,generation:0,target:null,candidates:[],objectURL:'',samplePoint:null};
 for(const [key,id] of Object.entries({code:'product-code',query:'product-query',textSearch:'product-text-search',web:'product-web',search:'product-search',retry:'product-retry',info:'product-info',infoResults:'product-info-results',tolerance:'product-tolerance',toleranceValue:'product-tolerance-value',recut:'product-recut',sample:'product-sample',provenance:'product-provenance',sourceURL:'product-source-url',manufacturer:'product-manufacturer',photoDate:'product-date',status:'product-status',results:'product-results',gallery:'product-gallery',count:'product-count',drop:'product-drop',paste:'product-paste',preview:'product-preview',image:'product-photo',title:'product-title',details:'product-details',sourceLink:'product-source',cutoutStatus:'product-cutout',originalToggle:'product-original',enhance:'product-enhance',qualityStatus:'product-quality-status',use:'product-use',file:'product-file',attached:'product-attached',attachedText:'product-attached-text',remove:'product-remove'}))w[key]=$(prefix+'-'+id);
 widgets[prefix]=w;setupGroup(w);setupQuality(w);const trace=$(prefix+'-product-trace');if(trace)trace.onclick=()=>traceVisual(w);const compare=$(prefix+'-product-compare-cutout');if(compare)compare.onclick=()=>compareCutout(w);
 root.addEventListener('paste',e=>{const f=imageTransfer(e.clipboardData);if(f){e.preventDefault();return importFile(w,f);}});
 w.drop.addEventListener('dragover',e=>{e.preventDefault();w.drop.classList.add('drag-over');if(e.dataTransfer)e.dataTransfer.dropEffect='copy';});
 w.drop.addEventListener('dragleave',()=>w.drop.classList.remove('drag-over'));
 w.drop.addEventListener('drop',e=>{e.preventDefault();w.drop.classList.remove('drag-over');const f=imageTransfer(e.dataTransfer);if(f)return importFile(w,f);else message(w,'Le navigateur a transmis un lien, pas une image. Copiez la photo elle-même ou choisissez le fichier enregistré.');});
 w.paste.onclick=()=>pasteImage(w);w.search.onclick=()=>search(w);w.textSearch.onclick=()=>search(w,false,'text');w.retry.onclick=()=>search(w,true,w.lastSearchMode||(w.query.value.trim()&&!w.code.value.trim()?'text':'code'));if(w.info)w.info.onclick=()=>lookupInfo(w);
 w.web.onclick=e=>{if(!updateWebLink(w)){e.preventDefault();message(w,'Saisissez le nom du produit ou son code pour lancer la recherche Web.');}};
 w.code.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();w.info?lookupInfo(w):search(w);}};w.code.oninput=()=>{resetResult(w);w.lastSearchMode='code';updateWebLink(w);if(w.info)w.info.disabled=false;message(w,'');};
 w.query.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();search(w,false,'text');}};w.query.oninput=()=>{resetResult(w);w.lastSearchMode='text';updateWebLink(w);message(w,'');};w.file.onchange=e=>{const f=e.target.files?.[0];e.target.value='';return importFile(w,f);};w.originalToggle.onchange=()=>{resetQuality(w);w.sampling=false;showPreview(w);};w.tolerance.oninput=()=>scheduleCutout(w);w.tolerance.onchange=()=>{if(w.cutoutTimer)recut(w,w.generation);};w.recut.onclick=()=>recut(w,++w.generation);w.sample.onclick=()=>{if(!w.original)return;resetQuality(w);w.sampling=true;w.originalToggle.checked=true;showPreview(w);w.image.focus();};w.image.onclick=e=>{if(!w.sampling)return;const r=w.image.getBoundingClientRect();if(!r.width||!r.height)return;const iw=w.image.naturalWidth||r.width,ih=w.image.naturalHeight||r.height,scale=Math.min(r.width/iw,r.height/ih),dw=iw*scale,dh=ih*scale,x=(e.clientX-r.left-(r.width-dw)/2)/dw,y=(e.clientY-r.top-(r.height-dh)/2)/dh;
 if(x<0||x>1||y<0||y>1)return;w.samplePoint={x,y};recut(w,++w.generation);};w.use.onclick=()=>save(w);w.remove.onclick=()=>remove(prefix);sync(prefix);
}
function clearIllustrationPreview(w){
 stopCutoutProgress(w);
 clearTimeout(w.cutoutTimer);w.cutoutRun=(w.cutoutRun||0)+1;
 resetQuality(w);w.selected=null;w.original=null;w.processed=null;w.samplePoint=null;w.sampling=false;w.preview.hidden=true;w.use.disabled=true;
 if(w.objectURL){URL.revokeObjectURL(w.objectURL);w.objectURL='';}w.photo.removeAttribute('src');w.photo.classList.remove('select-background');
 w.tolerance.value='36';w.toleranceValue.textContent='36';w.originalToggle.checked=false;w.recut.disabled=w.sample.disabled=false;
 w.sourceURL.value='';w.creditInput.value='';
}
function resetIllustration(clearQuery=false){
 const w=illustration;if(!w)return;w.generation++;w.rows=[];w.results.innerHTML='';clearIllustrationPreview(w);
 w.status.textContent='';if(clearQuery){w.query.value='';setWikimediaOpen(w,false);}updateIllustrationGoogle(w);
}
function illustrationQuery(w){return String(w.query.value.trim()||w.target?.fields?.title||w.target?.fields?.product||'').trim().slice(0,120);}
function updateIllustrationGoogle(w){
 const q=illustrationQuery(w);w.web.href=q?'https://www.google.com/search?tbm=isch&q='+encodeURIComponent(q):'https://www.google.com/imghp';
}
function setWikimediaOpen(w,open){
 w.wikimediaFilters.hidden=!open;w.wikimedia.setAttribute('aria-expanded',String(open));
}
function syncIllustration(){
 const w=illustration;if(!w)return;const target=context('ad');
 if(target!==w.target){resetIllustration(true);w.target=target;w.root.open=!SableAd.templates[target.template].fields.some(f=>f.id==='product');}
 w.root.hidden=!SableAd.templates[target.template].image;updateIllustrationGoogle(w);
}
function illustrationThumb(url){
 try{const u=new URL(url);return u.protocol==='https:'&&u.hostname==='upload.wikimedia.org'&&!u.username&&!u.password&&!u.port&&u.pathname.startsWith('/wikipedia/commons/')?u.href:'';}catch{return '';}
}
// Commons also supports anonymous browser requests. In case the server's
// outbound connection is unavailable, query the public API from the browser.
// No studio token, cookies or arbitrary image URL is sent outside Studio.
function commonsClientPlain(raw,max=300){
 return String(raw||'').replace(/<[^>]*>/g,' ').replace(/&(?:amp|quot|apos|nbsp|lt|gt|#\d+|#x[0-9a-f]+);/gi,m=>({'&amp;':'&','&quot;':'"','&apos;':"'",'&nbsp;':' ','&lt;':'<','&gt;':'>'}[m.toLowerCase()]||' ')).replace(/\s+/g,' ').trim().slice(0,max);
}
function commonsClientCandidate(page){
 const i=page?.imageinfo?.[0],id=Number(page?.pageid);if(!i||!Number.isSafeInteger(id)||id<1)return null;
 const e=i.extmetadata||{},v=k=>e[k]?.value||'',license=commonsClientPlain(v('LicenseShortName'),85),licenseURL=String(v('LicenseUrl')||'');
 const creator=commonsClientPlain(v('Artist')),title=commonsClientPlain(String(page.title||'').replace(/^File:/i,'').replace(/\.[a-z0-9]{2,5}$/i,''));
 const pd=/^(?:public domain|domaine public|cc0(?: 1\.0)?|pdm(?: 1\.0)?)$/i.test(license)&&(!v('Copyrighted')||String(v('Copyrighted')).toLowerCase()==='false'||/cc0/i.test(license));
 const by=/^CC BY (?:2\.0|2\.5|3\.0|4\.0)$/i.test(license)&&/^https?:\/\/creativecommons\.org\/licenses\/by\/(?:2\.0|2\.5|3\.0|4\.0)\//i.test(licenseURL)&&creator.length>0;
 if(!pd&&!by)return null;
 const mime=String(i.mime||'');if(!['image/jpeg','image/png','image/webp','image/svg+xml','image/gif','image/tiff'].includes(mime))return null;
 const thumbnailURL=illustrationThumb(i.thumburl)||(mime!=='image/svg+xml'&&i.size<=12*1024*1024?illustrationThumb(i.url):'');
 const credit=by?title+' — '+creator+' · '+license:license+' · Wikimedia Commons';
 if(!title||!thumbnailURL||credit.length>125)return null;
 return {id,title:title.slice(0,140),credit,license,sourcePage:'https://commons.wikimedia.org/?curid='+id,thumbnailURL,vector:mime==='image/svg+xml',index:Number(page.index)||999};
}
async function commonsClientRequest(params){
 const url='https://commons.wikimedia.org/w/api.php?'+new URLSearchParams({action:'query',format:'json',formatversion:'2',origin:'*',prop:'imageinfo',iiprop:'url|mime|size|extmetadata',iiurlwidth:'330',iiextmetadatafilter:'Artist|LicenseShortName|LicenseUrl|Copyrighted',...params});
 const r=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(8500),redirect:'error'});if(!r.ok)throw Error('Wikimedia indisponible');
 const data=await r.json();if(data.error)throw Error('Wikimedia indisponible');return (data.query?.pages||[]).map(commonsClientCandidate).filter(Boolean);
}
async function commonsClientSearch(q,kind){
 const style=kind==='photo'?'photo':'illustration';
 const run=term=>commonsClientRequest({generator:'search',gsrnamespace:'6',gsrlimit:'35',gsrsearch:term});
 let rows=await run(q+' '+style);
 if(rows.length<4)try{rows.push(...await run(q));}catch{}
 const unique=[...new Map(rows.map(r=>[r.id,r])).values()];unique.sort((a,b)=>(style==='illustration'?Number(b.vector)-Number(a.vector):Number(a.vector)-Number(b.vector))||a.index-b.index);
 return {candidates:unique.slice(0,24),provider:'Wikimedia Commons'};
}
async function searchIllustrations(){
 const w=illustration,target=w.target,q=illustrationQuery(w),kind=w.kind.value==='photo'?'photo':'illustration';
 if(q.length<2){w.status.textContent='Saisissez un sujet, par exemple « vaccination ».';return;}
 resetIllustration();w.query.value=q;updateIllustrationGoogle(w);const g=w.generation;
 w.search.disabled=true;w.status.textContent='Recherche dans la galerie Wikimedia…';
 try{
  let result;try{result=await api('/api/illustrations?'+new URLSearchParams({q,kind}));}catch(e){if(g!==w.generation)return;w.status.textContent='Connexion directe à Wikimedia…';result=await commonsClientSearch(q,kind);}
  if(g!==w.generation||target!==w.target)return;
  w.rows=(result.candidates||[]).filter(c=>illustrationThumb(c.thumbnailURL));
  w.results.innerHTML=w.rows.map((c,i)=>'<button type="button" class="product-result" aria-pressed="false" data-illustration="'+i+'"><span class="product-thumb"><img loading="lazy" decoding="async" referrerpolicy="no-referrer" src="'+esc(illustrationThumb(c.thumbnailURL))+'" alt="" data-illustration-thumb><small hidden>Aperçu indisponible</small></span><span class="product-result-text"><strong>'+esc(c.title)+'</strong><small>'+esc(c.license)+'</small></span><span class="product-result-action">Choisir</span></button>').join('');
  w.results.querySelectorAll('[data-illustration-thumb]').forEach(img=>img.onerror=()=>{img.hidden=true;if(img.nextElementSibling)img.nextElementSibling.hidden=false;});
  w.results.querySelectorAll('[data-illustration]').forEach(b=>b.onclick=()=>chooseIllustration(Number(b.dataset.illustration)));
  w.status.textContent=w.rows.length?w.rows.length+' visuel(s) trouvé(s). Choisissez celui qui convient.':'Aucun visuel réutilisable trouvé. Essayez la galerie Google Images.';
 }catch(e){if(g===w.generation)w.status.textContent='Galerie Wikimedia indisponible. Google Images et l’import par fichier ou collage restent utilisables.';}finally{w.search.disabled=false;}
}
function showIllustrationPreview(w){
 if(!w.selected||!w.original)return;
 const {original:useOriginal,blob}=previewSource(w);
 if(w.objectURL)URL.revokeObjectURL(w.objectURL);w.objectURL=URL.createObjectURL(blob);w.photo.src=w.objectURL;
 w.preview.hidden=false;w.title.textContent=w.selected.title;w.credit.textContent=w.selected.credit||'';
 w.source.hidden=!w.selected.sourcePage;if(w.selected.sourcePage)w.source.href=w.selected.sourcePage;
 w.provenance.hidden=!w.selected.manual;w.use.disabled=false;w.originalToggle.disabled=!w.processed;
 w.cutoutStatus.textContent=w.sampling?'Cliquez sur une zone du fond à supprimer (pas sur le sujet).':w.processed?.kind==='original'?w.processed.reason:useOriginal?'Image originale.':w.processed.reason;
 w.photo.classList.toggle('select-background',w.sampling);showQuality(w);
}
async function recutIllustration(w,g=w.generation){
 clearTimeout(w.cutoutTimer);w.cutoutTimer=0;const run=w.cutoutRun=(w.cutoutRun||0)+1;
 if(!w.original||!w.selected)return;resetQuality(w);w.sampling=false;w.use.disabled=w.recut.disabled=w.sample.disabled=true;w.originalToggle.checked=false;
 w.status.textContent='Détourage de l’image et création de l’ombre portée…';
 const progress=startCutoutProgress(w);
 let processed;try{processed=await S.processBlob(w.original,{tolerance:Number(w.tolerance.value),sample:w.samplePoint,shadow:true,...progress});}catch{processed={blob:w.original,kind:'original',reason:'Détourage impossible. Ajustez le fond ou conservez l’original.'};}
 if(g!==w.generation||run!==w.cutoutRun)return;w.processed=processed;w.recut.disabled=w.sample.disabled=false;showIllustrationPreview(w);w.status.textContent='Vérifiez le résultat avant de l’utiliser.';
}
async function prepareIllustration(w,c,file,g,target){
 const normalized=await S.normalizeImage(file);if(g!==w.generation||target!==w.target)return;
 w.selected=c;w.original=normalized.blob;w.processed=null;w.samplePoint=null;w.originalToggle.checked=false;
 await recutIllustration(w,g);if(g===w.generation)w.preview.scrollIntoView?.({behavior:'smooth',block:'start'});
}
async function commonsDirectImage(c){
 const rows=await commonsClientRequest({pageids:String(c.id),iiurlwidth:'1280'}),found=rows.find(x=>x.id===c.id);
 if(!found)throw Error('Licence ou illustration indisponible.');
 const url=illustrationThumb(found.thumbnailURL);if(!url)throw Error('Adresse de visuel non approuvée.');
 const res=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:AbortSignal.timeout(12000)});if(!res.ok)throw Error('Image indisponible.');
 const type=(res.headers.get('content-type')||'').split(';')[0];if(!['image/png','image/jpeg','image/webp','image/gif'].includes(type))throw Error('Format indisponible.');
 if(Number(res.headers.get('content-length'))>12*1024*1024)throw Error('Image trop grande.');const blob=await res.blob();if(blob.size>12*1024*1024)throw Error('Image trop grande.');
 return {blob,c:found};
}
async function chooseIllustration(i){
 const w=illustration,c=w.rows[i];if(!c)return;const g=++w.generation,target=w.target;
 clearIllustrationPreview(w);w.status.textContent='Préparation de l’illustration…';
 w.results.querySelectorAll('[data-illustration]').forEach(b=>{const selected=Number(b.dataset.illustration)===i;b.setAttribute('aria-pressed',String(selected));b.classList.toggle('selected',selected);});
 try{
  let file,chosen=c;try{const url='/api/illustration-image?'+new URLSearchParams({id:String(c.id)}),response=globalThis.StudioCloud?await StudioCloud.request(url):await fetch(url);if(!response.ok)throw Error('Téléchargement impossible');file=await response.blob();}catch(e){if(g!==w.generation)return;const direct=await commonsDirectImage(c);file=direct.blob;chosen=direct.c;}
  await prepareIllustration(w,chosen,file,g,target);
 }catch(e){if(g===w.generation)w.status.textContent='Image indisponible. Essayez un autre résultat ou importez-la depuis le Web.';}
}
async function importIllustration(file){
 const w=illustration;if(!file)return;const q=illustrationQuery(w),target=w.target;resetIllustration();const g=w.generation;
 const c={manual:true,title:q||String(file.name||'Illustration importée').slice(0,140),credit:'',sourcePage:''};
 w.status.textContent='Lecture et conversion de l’image…';
 try{await prepareIllustration(w,c,file,g,target);}catch(e){if(g===w.generation)w.status.textContent=e.message;}
}
async function pasteIllustration(){
 const w=illustration,g=w.generation,target=w.target;w.drop.focus?.();
 try{
  if(!globalThis.navigator?.clipboard?.read)throw Error();
  const items=await navigator.clipboard.read();if(g!==w.generation||target!==w.target)return;
  for(const item of items){const type=item.types.find(t=>t.startsWith('image/'));if(type){const blob=await item.getType(type);if(g===w.generation&&target===w.target)return importIllustration(blob);return;}}
  w.status.textContent='Aucune image copiée. Choisissez « Copier l’image » dans Google Images, pas « Copier le lien ».';
 }catch{if(g===w.generation&&target===w.target)w.status.textContent='Collez avec Ctrl+V ou téléchargez l’image puis choisissez le fichier.';}
}
async function saveIllustration(){
 const w=illustration,c=w.selected,target=w.target,g=w.generation;if(!c||!w.original||w.use.disabled)return;
 let sourcePage=c.sourcePage||'',credit=c.credit||'';
 if(c.manual){credit=w.creditInput.value.trim();const raw=w.sourceURL.value.trim();if(raw){try{const u=new URL(raw);if(u.protocol!=='https:'||u.username||u.password)throw Error();sourcePage=u.href;}catch{w.status.textContent='Indiquez un lien HTTPS valide ou laissez le champ de source vide.';return;}}}
 const {original,blob,enhanced}=previewSource(w);
 const selectedSource=enhanced?w.quality?.source:null;if(selectedSource){sourcePage=selectedSource.sourcePage||'';credit='';}
 if(!selectedSource&&credit&&!original){if(w.processed.kind==='cutout')credit+=' · détourée';if(w.processed.shadowAdded)credit+=' · ombre portée';}if(credit&&enhanced&&!selectedSource)credit+=' · fond transparent';
 w.use.disabled=true;w.status.textContent='Enregistrement dans la médiathèque…';
 try{
  const p=new URLSearchParams({name:c.title,credit});
  if(sourcePage||credit)p.set('visualSources',JSON.stringify([{name:c.title,source:sourcePage,credit}]));
  const media=await api('/api/media?'+p,{method:'POST',headers:{'Content-Type':blob.type},body:blob});await load();
  if(g!==w.generation||target!==w.target){notify('Illustration enregistrée dans la médiathèque.');return;}
  globalThis.AdEditor.applyGroup(target,media,'','');w.status.textContent='Illustration ajoutée à cette publicité.';notify('Illustration ajoutée.');
 }catch(e){if(g===w.generation)w.status.textContent=e.message;}finally{if(g===w.generation)w.use.disabled=false;}
}
function setupIllustration(){
 const root=$('ad-illustration-finder');if(!root)return;
 const w={root,target:null,generation:0,rows:[],selected:null,original:null,processed:null,objectURL:''};
 for(const [k,id] of Object.entries({query:'query',kind:'wikimedia-kind',wikimedia:'wikimedia',wikimediaFilters:'wikimedia-filters',search:'search',status:'status',results:'results',preview:'preview',photo:'photo',title:'title',credit:'credit',source:'source',use:'use',web:'web',drop:'drop',file:'file',paste:'paste',cutoutStatus:'cutout',tolerance:'tolerance',toleranceValue:'tolerance-value',recut:'recut',sample:'sample',originalToggle:'original',enhance:'enhance',qualityStatus:'quality-status',provenance:'provenance',sourceURL:'source-url',creditInput:'credit-input'}))w[k]=$('ad-illustration-'+id);
 illustration=w;setupQuality(w);const trace=$('ad-illustration-trace');if(trace)trace.onclick=()=>traceVisual(w);const compare=$('ad-illustration-compare-cutout');if(compare)compare.onclick=()=>compareCutout(w,true);setWikimediaOpen(w,false);w.kind.value='illustration';w.wikimedia.onclick=()=>{setWikimediaOpen(w,true);w.kind.focus?.();};w.search.onclick=searchIllustrations;w.query.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();if(!w.wikimediaFilters.hidden)return searchIllustrations();return openGoogleGallery(w,'illustration');}};
 w.query.oninput=()=>resetIllustration();w.kind.onchange=()=>resetIllustration();w.web.onclick=()=>{updateIllustrationGoogle(w);w.status.textContent='Après avoir choisi une image, revenez ici pour la coller ou importer le fichier.';};
 w.file.onchange=e=>{const file=e.target.files?.[0];e.target.value='';return importIllustration(file);};w.paste.onclick=pasteIllustration;
 root.addEventListener('paste',e=>{const file=imageTransfer(e.clipboardData);if(file){e.preventDefault();return importIllustration(file);}});
 w.drop.addEventListener('dragover',e=>{e.preventDefault();w.drop.classList.add('drag-over');if(e.dataTransfer)e.dataTransfer.dropEffect='copy';});
 w.drop.addEventListener('dragleave',()=>w.drop.classList.remove('drag-over'));
 w.drop.addEventListener('drop',e=>{e.preventDefault();w.drop.classList.remove('drag-over');const file=imageTransfer(e.dataTransfer);if(file)return importIllustration(file);w.status.textContent='Le navigateur a transmis un lien. Enregistrez ou copiez l’image elle-même.';});
 w.originalToggle.onchange=()=>{resetQuality(w);w.sampling=false;showIllustrationPreview(w);};w.tolerance.oninput=()=>scheduleCutout(w,true);w.tolerance.onchange=()=>{if(w.cutoutTimer)recutIllustration(w,w.generation);};
 w.recut.onclick=()=>recutIllustration(w,++w.generation);
 w.sample.onclick=()=>{if(!w.original)return;resetQuality(w);w.sampling=true;w.originalToggle.checked=true;showIllustrationPreview(w);w.photo.focus?.();};
 w.photo.onclick=e=>{if(!w.sampling)return;const r=w.photo.getBoundingClientRect();if(!r.width||!r.height)return;
  const iw=w.photo.naturalWidth||r.width,ih=w.photo.naturalHeight||r.height,scale=Math.min(r.width/iw,r.height/ih),dw=iw*scale,dh=ih*scale,x=(e.clientX-r.left-(r.width-dw)/2)/dw,y=(e.clientY-r.top-(r.height-dh)/2)/dh;
  if(x<0||x>1||y<0||y>1)return;w.samplePoint={x,y};return recutIllustration(w,++w.generation);
 };
 w.use.onclick=saveIllustration;syncIllustration();
}
function publicImageURL(raw){
 try{const u=new URL(String(raw||'')),h=u.hostname.toLowerCase();return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&h.includes('.')&&!h.endsWith('.')&&!/^(?:\d+\.){3}\d+$|^\[/.test(h)&&!/\.(?:localhost|local|internal|lan|home|test|invalid)$/.test(h)&&u.href.length<=1800?u.href:'';}catch{return '';}
}
function googleThumbnail(raw){
 const value=publicImageURL(raw);if(!value)return '';
 const u=new URL(value);if(u.hash)return '';
 const provider=/^(?:www\.|us-west\.|us-east\.)?serpapi\.com$/.test(u.hostname);
 return (provider&&!u.search&&(/^\/searches\/(?:[A-Za-z0-9_-]{12,128}\/){1,2}images\/[A-Za-z0-9_-]{20,128}\.(?:jpe?g|png|webp|gif|avif)$/i.test(u.pathname)||/^\/images\/url\/[A-Za-z0-9_-]{24,1500}$/.test(u.pathname)))||(/^(?:encrypted-)?tbn\d{0,2}\.gstatic\.com$/.test(u.hostname)&&u.pathname==='/images'&&/^tbn:[A-Za-z0-9_-]+$/.test(u.searchParams.get('q')||'')&&[...u.searchParams.keys()].every(k=>['q','usqp','s','w','h'].includes(k)))?value:'';
}
const GOOGLE_PAGE_SIZE=24;
function googleGalleryType(g){return ['clipart','lineart','photo'].includes(g.type.value)?g.type.value:'all';}
function googleExternalLink(g,q=g.query.value.trim()){
 const type=googleGalleryType(g),p=new URLSearchParams({tbm:'isch',q});if(type!=='all')p.set('tbs','itp:'+type);g.external.href='https://www.google.com/search?'+p;
}
function resetGooglePages(g){
 g.items=[];g.pages=[];g.rows=[];g.page=0;g.next=null;g.seen=new Set();g.total=0;g.searchContext=null;g.busy=false;
 g.results.replaceChildren();g.pagesNode.replaceChildren();g.pagination.hidden=true;
}
function googlePixels(c){
 const w=Number(c.width),h=Number(c.height);
 return Number.isInteger(w)&&Number.isInteger(h)&&w>0&&h>0&&w<=20000&&h<=20000?w*h:0;
}
function orderGooglePages(g){
 const items=g.items.map((c,i)=>({c,i})).sort((a,b)=>{
  if(g.order==='relevance')return a.i-b.i;
  const x=googlePixels(a.c),y=googlePixels(b.c);
  return x&&y?y-x||a.i-b.i:x?-1:y?1:a.i-b.i;
 }).map(x=>x.c);
 g.pages=[];for(let i=0;i<items.length;i+=GOOGLE_PAGE_SIZE)g.pages.push(items.slice(i,i+GOOGLE_PAGE_SIZE));
}
function googleSourceURL(raw){
 const url=publicImageURL(raw);if(!url)return '';
 const h=new URL(url).hostname;
 return /(^|\.)(?:gstatic\.com|googleusercontent\.com|serpapi\.com)$/.test(h)||/(^|\.)google\.[a-z.]+$/.test(h)?'':url;
}
function closeGoogleGallery(){
 const g=googleGallery;if(!g)return;g.generation++;g.destination=null;resetGooglePages(g);g.search.disabled=false;if(g.root.open){if(typeof g.root.close==='function')g.root.close();else g.root.open=false;}
}
function openGoogleGallery(w,kind){
 const g=googleGallery;if(!g)return;g.generation++;g.destination={w,kind,target:w.target};resetGooglePages(g);g.status.textContent='';g.search.disabled=false;
 let q=kind==='illustration'?illustrationQuery(w):nameQuery(w),code='';
 if(kind==='product'){try{code=codeValue(w.code.value);}catch{}q=[code,q].filter(Boolean).join(' ');}
 else setWikimediaOpen(w,false);
 // Match the exact typed terms and standard Google search unless a filter is selected.
 g.query.value=q.slice(0,160);g.type.value=kind==='illustration'?'clipart':'all';g.rights.checked=false;googleExternalLink(g);
 if(!g.root.open){if(typeof g.root.showModal==='function')g.root.showModal();else g.root.open=true;}
 if(q.length>=2&&kind==='product')return searchGoogleGallery();g.query.focus?.();g.status.textContent=q?'Choisissez le type d’image, puis lancez la recherche.':'Saisissez un mot-clé ou un code produit.';
}
function openCompareGallery(query,onSelect){
 const g=googleGallery;if(!g||typeof onSelect!=='function')return;
 g.generation++;g.destination={kind:'compare',onSelect};resetGooglePages(g);
 g.status.textContent='';g.search.disabled=false;g.query.value=String(query||'').slice(0,160);
 g.type.value='all';g.rights.checked=false;googleExternalLink(g);
 if(!g.root.open){if(typeof g.root.showModal==='function')g.root.showModal();else g.root.open=true;}
 if(g.query.value.trim().length>=2)return searchGoogleGallery();
 g.status.textContent='Saisissez un mot-clé pour rechercher dans Google Images.';g.query.focus?.();
}
function googleCursor(value){
 const e=value?.engine,o=value?.offset;if(!['google_images','google_images_light'].includes(e)||!Number.isSafeInteger(o)||o<1||o>(e==='google_images_light'?999:99))return null;
 return {engine:e,offset:o};
}
function appendGoogleBatch(g,result){
 const fresh=[];
 for(const c of result.candidates||[]){
  if(!(googleThumbnail(c.thumbnailURL)||googleThumbnail(c.alternateThumbnailURL)||publicImageURL(c.originalURL))||typeof c.token!=='string')continue;
  const id=publicImageURL(c.originalURL)||googleThumbnail(c.thumbnailURL)||googleThumbnail(c.alternateThumbnailURL);if(g.seen.has(id))continue;
  g.seen.add(id);fresh.push(c);
 }
 const previous=g.items.length;g.items.push(...fresh);orderGooglePages(g);
 const first=g.order==='relevance'?Math.floor(previous/GOOGLE_PAGE_SIZE):0;
 g.total+=fresh.length;g.next=fresh.length?googleCursor(result.next):null;return {count:fresh.length,first};
}
function renderGooglePagination(g){
 const total=g.pages.length;g.pagination.hidden=!total;
 if(!total)return;
 const visible=total<=7?Array.from({length:total},(_,i)=>i):[...new Set([0,total-1,g.page-1,g.page,g.page+1].filter(i=>i>=0&&i<total))].sort((a,b)=>a-b);
 g.pagesNode.innerHTML=visible.map((page,i)=>(i>0&&page>visible[i-1]+1?'<span aria-hidden="true">…</span>':'')+'<button type="button" class="btn secondary" data-google-page="'+page+'" aria-label="Page '+(page+1)+'"'+(page===g.page?' aria-current="page"':'')+(g.busy?' disabled':'')+'>'+(page+1)+'</button>').join('');
 g.pagesNode.querySelectorAll('[data-google-page]').forEach(b=>b.onclick=()=>showGooglePage(Number(b.dataset.googlePage),true));
 g.previous.disabled=g.busy||g.page===0;g.nextPage.disabled=g.busy||g.page>=total-1;g.more.hidden=!g.next;g.more.disabled=g.busy;
 g.pageInfo.textContent='Page '+(g.page+1)+' / '+total+' · '+g.total+' images chargées'+(g.next?' · plus de résultats = nouvelle recherche':'');
}
function setGoogleBusy(g,busy){
 g.busy=busy;g.search.disabled=busy;g.results.querySelectorAll('[data-google-result]').forEach(b=>b.disabled=busy);
 renderGooglePagination(g);
}
function showGooglePage(page,scroll=false){
 const g=googleGallery;if(!g?.destination||g.busy||!Number.isSafeInteger(page)||page<0||page>=g.pages.length)return;
 g.page=page;g.rows=g.pages[page];g.status.textContent=g.rows.length+' image(s) · cliquez sur celle qui vous convient.';
 g.results.innerHTML=g.rows.map((c,i)=>{
  const photo=googleThumbnail(c.thumbnailURL)||googleThumbnail(c.alternateThumbnailURL)||googleSourceURL(c.originalURL);
  const original=googleSourceURL(c.originalURL),page=publicImageURL(c.sourcePage);
  const link=original?'<a href="'+esc(original)+'" target="_blank" rel="noopener noreferrer">Ouvrir le fichier source ↗</a>':page?'<a href="'+esc(page)+'" target="_blank" rel="noopener noreferrer">Ouvrir la page source ↗</a>':'';
  return '<article class="google-image-result"><button type="button" class="google-image-card" data-google-result="'+i+'"><img loading="lazy" decoding="async" referrerpolicy="no-referrer" src="'+esc(photo)+'" alt="" data-google-thumb="'+i+'"><small class="google-thumb-fallback" hidden>Aperçu indisponible · cliquez pour essayer</small><strong>'+esc(c.title||'Image')+'</strong><small>'+esc(c.source||'Source Web')+'</small><small class="google-pixels">'+(googlePixels(c)?esc(c.width+' × '+c.height+' px · annoncés'):'Résolution inconnue')+'</small><small>'+esc(c.license?c.license+' — à vérifier':'Droits à vérifier')+'</small><span class="google-choose">Choisir le fichier source</span></button>'+link+'<label data-google-import-label="'+i+'" style="display:none">Importer le fichier téléchargé<input type="file" accept="image/png,image/jpeg,image/webp,image/avif,image/gif" data-google-import="'+i+'" hidden></label></article>';
 }).join('');
 const rows=g.rows;
 g.results.querySelectorAll('[data-google-thumb]').forEach(img=>img.onerror=()=>{
  const row=rows[Number(img.dataset.googleThumb)];if(!row)return;
  const alt=googleThumbnail(row.alternateThumbnailURL);
  if(alt&&img.src!==alt&&!img.dataset.retried){img.dataset.retried='1';img.src=alt;return;}
  img.hidden=true;if(img.nextElementSibling)img.nextElementSibling.hidden=false;
 });
 g.results.querySelectorAll('[data-google-result]').forEach(b=>b.onclick=()=>chooseGoogleImage(Number(b.dataset.googleResult)));
 g.results.querySelectorAll('[data-google-import]').forEach(input=>input.onchange=()=>{
  const file=input.files?.[0];input.value='';if(file&&!g.busy)chooseGoogleImage(Number(input.dataset.googleImport),file);
 });
 renderGooglePagination(g);if(scroll)g.results.scrollIntoView?.({behavior:'smooth',block:'start'});
}
async function searchGoogleGallery(){
 const g=googleGallery;if(!g?.destination||g.busy)return;
 const q=g.query.value.trim().replace(/\s+/g,' ');if(q.length<2){g.status.textContent='Saisissez un sujet ou un code produit.';return;}
 const n=++g.generation;resetGooglePages(g);g.searchContext={q,rights:g.rights.checked?'1':'0',type:googleGalleryType(g)};setGoogleBusy(g,true);g.status.textContent='Recherche Google Images…';googleExternalLink(g,q);
 try{
  const result=await api('/api/google-images?'+new URLSearchParams(g.searchContext));
  if(n!==g.generation)return;
  const added=appendGoogleBatch(g,result);setGoogleBusy(g,false);
  if(added.count)showGooglePage(added.first);
  else g.status.textContent=result.partial?'Google Images est temporairement indisponible. Réessayez.':result.rawCount?'Google a répondu, mais les formats retournés sont indisponibles. Réessayez ou ouvrez le site source.':result.attempts===2?'Les deux modes Google Images n’ont trouvé aucune image. Modifiez le terme ou le filtre.':'Aucune image trouvée. Modifiez la recherche ou le filtre.';
 }catch(e){if(n===g.generation)g.status.textContent=e.message+' L’import manuel reste disponible.';}finally{if(n===g.generation)setGoogleBusy(g,false);}
}
async function loadMoreGoogleGallery(){
 const g=googleGallery;if(!g?.destination||g.busy||!g.next||!g.searchContext)return;
 if(g.query.value.trim().replace(/\s+/g,' ')!==g.searchContext.q||(g.rights.checked?'1':'0')!==g.searchContext.rights||googleGalleryType(g)!==g.searchContext.type){g.status.textContent='Le sujet ou le filtre a changé. Cliquez sur Rechercher pour lancer cette nouvelle recherche.';return;}
 const n=++g.generation,cursor=g.next;setGoogleBusy(g,true);g.status.textContent='Chargement de nouveaux résultats Google Images…';
 try{
  const result=await api('/api/google-images?'+new URLSearchParams({...g.searchContext,engine:cursor.engine,offset:String(cursor.offset)}));
  if(n!==g.generation)return;
  const added=appendGoogleBatch(g,result);setGoogleBusy(g,false);
  if(added.count)showGooglePage(added.first,true);
  else g.status.textContent='Aucun nouveau visuel trouvé. Les pages déjà chargées restent disponibles.';
 }catch(e){if(n===g.generation)g.status.textContent=e.message+' Les pages déjà chargées restent disponibles.';}finally{if(n===g.generation)setGoogleBusy(g,false);}
}
// Read the source image at its native size when supported. Thumbnails are never
// used as the file for cutout.
function loadGoogleOriginal(raw){
 const url=googleSourceURL(raw);if(!url||typeof Image==='undefined')return Promise.reject(Error('Source indisponible'));
 return new Promise((resolve,reject)=>{
  const img=new Image();let done=false;const finish=(err,blob)=>{if(done)return;done=true;clearTimeout(timer);img.onload=img.onerror=null;if(err){img.src='';reject(err);}else resolve(blob);};
  const timer=setTimeout(()=>finish(Error('Source indisponible')),6500);img.crossOrigin='anonymous';img.referrerPolicy='no-referrer';
  img.onerror=()=>finish(Error('Source indisponible'));img.onload=()=>{try{
   const w=img.naturalWidth,h=img.naturalHeight;if(!w||!h||w>20000||h>20000||w*h>50000000)throw Error('Image trop grande');
   const scale=Math.min(1,4096/Math.max(w,h),Math.sqrt(16000000/(w*h))),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));
   canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);canvas.toBlob(blob=>blob?finish(null,blob):finish(Error('Conversion impossible')),'image/png');
  }catch(e){finish(e);}};img.src=url;
 });
}
async function downloadGoogleImage(c){
 const validate=async blob=>{if(!globalThis.SableVisualSearch)throw Error('Validation indisponible.');return SableVisualSearch.inspect(blob,{minDimension:1});};
 if(c.token&&c.proxyAvailable!==false)try{
  const url='/api/google-image?'+new URLSearchParams({token:c.token}),res=globalThis.StudioCloud?await StudioCloud.request(url):await fetch(url);
  if(res.ok&&res.headers.get('X-Studio-Image-Quality')==='original'){
   const size=await validate(await res.blob());return {blob:size.blob,size,quality:'original'};
  }
 }catch{}
 try{const size=await validate(await loadGoogleOriginal(c.originalURL));return {blob:size.blob,size,quality:'original'};}catch{}
 throw Error('Le site bloque le téléchargement direct. Ouvrez le fichier source puis importez-le depuis votre appareil.');
}
async function chooseGoogleImage(i,imported=null){
 const g=googleGallery,c=g.rows[i],dest=g.destination;if(!c||!dest||g.busy)return;const n=++g.generation,{w,kind,target}=dest;
 setGoogleBusy(g,true);g.status.textContent='Récupération du visuel…';
 try{
  const measured=imported?await SableVisualSearch.inspect(imported,{minDimension:1}):null;
  const file=measured?{blob:measured.blob,size:measured}:await downloadGoogleImage(c);if(n!==g.generation||(kind!=='compare'&&w.target!==target))return;
  if(kind==='compare'){
   await dest.onSelect(file.blob,{title:String(c.title||'Google Images').slice(0,140),sourcePage:publicImageURL(c.sourcePage),provider:'Google Images'});
   if(n===g.generation)closeGoogleGallery();return;
  }
  const sourcePage=publicImageURL(c.sourcePage),size=file.size,quality=(imported?'Fichier importé':'Fichier source récupéré')+' · '+size.width+' × '+size.height+' px.'+
   (googlePixels(c)&&size.width*size.height<googlePixels(c)*.8?' Définition inférieure à celle annoncée par Google.':'');
  if(kind==='illustration'){
   resetIllustration();const generation=w.generation;w.status.textContent='Préparation du visuel Google Images…';
   await prepareIllustration(w,{manual:true,title:String(c.title||'Illustration').slice(0,140),credit:'',sourcePage},file.blob,generation,target);
   if(w.generation!==generation||w.target!==target||n!==g.generation)return;
   w.sourceURL.value=sourcePage;w.status.textContent=quality+' Vérifiez le détourage, la source et les droits.';
  }else{
   let code='';try{code=codeValue(w.code.value);}catch{}
   resetResult(w);const generation=w.generation,fields=contextFields(w.prefix,target);
   const normalized=await S.normalizeImage(file.blob);if(w.generation!==generation||w.target!==target||n!==g.generation)return;
   await previewBlob(w,{code,...fields,source:'manual',provider:'Google Images',date:null,credit:'',license:'',sourcePage,quantityText:'',importFormat:normalized.converted?normalized.format:''},normalized.blob,generation);
   if(w.generation!==generation||w.target!==target||n!==g.generation)return;
   w.sourceURL.value=sourcePage;message(w,quality+' Vérifiez le produit et les droits avant de l’utiliser.');
  }
  closeGoogleGallery();w.preview.scrollIntoView?.({behavior:'smooth',block:'start'});
 }catch(e){if(n===g.generation){g.status.textContent=e.message;const label=g.results.querySelector('[data-google-import-label="'+i+'"]');if(label)label.style.display='';}}finally{if(n===g.generation)setGoogleBusy(g,false);}
}
function setupGoogleGallery(){
 const root=$('google-gallery');if(!root)return;
 const g=googleGallery={root,generation:0,destination:null,rows:[],pages:[],busy:false,order:'pixels'};for(const k of ['query','type','rights','search','status','results','external','close','pagination','previous','more','sort'])g[k]=$('google-gallery-'+k);
 g.sort.value=g.order;g.sort.onchange=()=>{g.order=g.sort.value==='relevance'?'relevance':'pixels';orderGooglePages(g);if(!g.busy&&g.pages.length)showGooglePage(0);};
 g.pagesNode=$('google-gallery-pages');g.nextPage=$('google-gallery-next-page');g.pageInfo=$('google-gallery-page-info');
 g.previous.onclick=()=>showGooglePage(g.page-1,true);g.nextPage.onclick=()=>showGooglePage(g.page+1,true);g.more.onclick=loadMoreGoogleGallery;resetGooglePages(g);
 g.close.onclick=closeGoogleGallery;g.root.addEventListener('cancel',e=>{e.preventDefault();closeGoogleGallery();});g.search.onclick=searchGoogleGallery;g.type.onchange=()=>googleExternalLink(g);g.query.oninput=()=>googleExternalLink(g);g.query.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();if(!g.search.disabled)return searchGoogleGallery();}};
 for(const prefix of ['label','ad']){const b=$(prefix+'-product-google');if(b&&widgets[prefix])b.onclick=()=>openGoogleGallery(widgets[prefix],'product');}
 const b=$('ad-illustration-google');if(b&&illustration)b.onclick=()=>openGoogleGallery(illustration,'illustration');
}
globalThis.ProductFinder={sync};if(!standalone){globalThis.SableGoogleGallery={openForCompare:openCompareGallery};setup('label');setup('ad');setupIllustration();setupGoogleGallery();}
})();




