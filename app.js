'use strict';
const $=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2);
const standalone=false;
const quantityFormat=globalThis.SableAd;
let state={revision:0,media:[],campaigns:[],creations:[],printPlan:{slots:[],layout:'large'},hours:[],publication:{version:0,publishedAt:null,campaigns:[],hours:[],media:[]}};
function mediaUrl(id){return state.media.find(m=>m.id===id)?.url||'';}

const names=['Dimanche','Lundi','Mardi','Mercredi','Jeudi','Vendredi','Samedi'];
const dayOrder=[1,2,3,4,5,6,0];
let toastTimer;
function notify(msg,error=false){const el=$('toast');el.textContent=msg;el.classList.toggle('error',error);el.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.hidden=true,4500);}
function status(msg,error=false){$('app-status').textContent=msg;$('app-status').classList.toggle('error',error);}
function emptyLabel(){return {id:uid(),type:'price',brand:'',name:'',price:'',old:'',quantity:'',unit:'L',note:'',mediaId:null,productCode:'',photoCredit:''};}
const storageKey='sable-noir-etiquettes-v1',layoutKey='sable-noir-etiquettes-layout-v2';
const layouts={large:{cols:2,rows:3,width:297,height:210,caption:'A4 paysage',labelWidth:114.24,labelHeight:65.33},compact:{cols:3,rows:2,width:297,height:210,caption:'A4 paysage',labelWidth:94.33,labelHeight:53.95},portrait:{cols:2,rows:3,width:210,height:297,caption:'A4 portrait',labelWidth:99,labelHeight:56.62}};
let labels=[emptyLabel()], active=0, storageAvailable=true, layout='large';
try{const saved=JSON.parse(localStorage.getItem(storageKey)||'null');if(Array.isArray(saved)&&saved.length){labels=saved.slice(0,120).map(x=>({...emptyLabel(),...x,unit:quantityFormat.canonicalUnit(x.unit)||'L'}));}const stored=localStorage.getItem(layoutKey);if(Object.hasOwn(layouts,stored))layout=stored;}catch{storageAvailable=false;}
const fields=['type','brand','name','price','old','quantity','unit','note'];
function persistLabels(){try{localStorage.setItem(storageKey,JSON.stringify(labels));localStorage.setItem(layoutKey,layout);status('Planche enregistrée');}catch{storageAvailable=false;status('Stockage local indisponible',true);}}
function hasContent(item){return !!item&&(item.type==='banner'||!!item.pptxSource||!!item.mediaId||['brand','name','price','old','quantity','note'].some(k=>String(item?.[k]||'').trim()));}
function money(s){const v=String(s??'').trim().replace(/\s/g,'').replace(/€$/,'').replace('€','.').replace(',','.');if(!/^\d{1,5}(\.\d{1,2})?$/.test(v))return null;return Number(v);}
function priceText(value){return Number(value).toFixed(2).replace('.','€');}
function normalizePrice(p){const v=money(p);return v===null?null:priceText(v);}
function quantityValue(v){const s=String(v??'').trim().replace(/\s/g,'').replace(',','.');if(!/^\d{1,8}(\.\d{1,4})?$/.test(s)) return null;const n=Number(s);return n>0?n:null;}
// Calculate in integer cents and fixed-point quantities, including half-cent rounding.
const validUnits=quantityFormat.quantityUnits;
function validLabelQuantity(item){return validUnits.includes(quantityFormat.canonicalUnit(item.unit))&&quantityFormat.validQuantity(item.quantity,quantityFormat.canonicalUnit(item.unit));}
function unitPrices(item){
  const unit=quantityFormat.canonicalUnit(item.unit);
  if(item.type==='banner'||!item.quantity.trim()||!unit||unit==='free'||!validLabelQuantity(item))return null;
  const values=quantityFormat.unitPriceValues(quantityFormat.formatQuantity(item.quantity,unit),item.price,item.old,unit);
  if(!values)return null;
  const format=cents=>Math.floor(cents/100)+'€'+String(cents%100).padStart(2,'0')+values.suffix;
  return {current:format(values.currentCents),old:values.oldCents===null?null:format(values.oldCents),suffix:values.suffix};
}
function displayNote(item){return item.note.trim();}
function unitPriceMarkup(prices){
  return prices?'<span>Soit </span><strong class="ticket-unit-current">'+esc(prices.current)+'</strong>'+(prices.old?' <span>au lieu de </span><s class="ticket-unit-old" aria-label="Ancien prix unitaire : '+esc(prices.old)+'">'+esc(prices.old)+'</s>':''):'';
}
function ticketFooter(item){
  const prices=unitPrices(item),note=displayNote(item);
  if(!prices&&!note)return '';
  return '<div class="ticket-footer">'+(note?'<div class="ticket-extra-note'+(note.length>45?' long':'')+'">'+esc(note)+'</div>':'')+(prices?'<div class="ticket-unit-line'+((prices.current.length+(prices.old||'').length)>28?' long':'')+'">'+unitPriceMarkup(prices)+'</div>':'')+'</div>';
}
function renderUnitPricePreview(item){
  const box=$('unit-price-preview');
  box.hidden=item.type==='banner'||!item.quantity.trim()||quantityFormat.canonicalUnit(item.unit)==='free';
  if(box.hidden){box.innerHTML='';return;}
  const values=unitPrices(item);
  const validQuantity=validLabelQuantity(item);
  const invalidOld=!!item.old.trim()&&money(item.old)===null;
  const warning=!validQuantity?'Saisissez une contenance supérieure à zéro.':!values?'Renseignez un prix de vente valide pour calculer le prix unitaire.':invalidOld?'Renseignez un ancien prix valide pour calculer son prix unitaire.':'';
  box.classList.toggle('unit-invalid',!!warning);
  const unit=quantityFormat.canonicalUnit(item.unit),description=['g','Kg'].includes(unit)?'Prix au kilo calculé automatiquement':['L','mL'].includes(unit)?'Prix au litre calculé automatiquement':'Prix par unité calculé automatiquement';
  box.innerHTML='<div class="unit-summary-label">'+description+'</div>'+(values?'<div class="unit-summary-value">'+unitPriceMarkup(values)+'</div>':'')+(warning?'<div class="unit-warning">'+esc(warning)+'</div>':'');
}
function labelMarkup(item,index,forPrint=false){
  const attributes=!forPrint?' data-slot="'+index+'" role="button" tabindex="0" aria-label="Modifier l’étiquette '+(index+1)+'"':'';
  const selected=!forPrint&&index===active?' active-label':'';
  if(!item||!hasContent(item))return '<div class="label-cell"><div class="price-label empty'+selected+'"'+attributes+'><span class="blank-num">'+(index+1)+'</span></div></div>';
  if(item.type==='banner'){
    const banner=item.name.trim()||'DESTOCKAGE';
    return '<div class="label-cell"><div class="price-label'+selected+'"'+attributes+'><div class="ticket-text"><div class="ticket-banner'+(banner.length>12?' long':'')+'">'+esc(banner.toLocaleUpperCase('fr-FR'))+'</div></div>'+ticketFooter(item)+'</div></div>';
  }
  const price=normalizePrice(item.price),old=normalizePrice(item.old),{brand,product}=quantityFormat.labelHeadings(item);
  const titleClass=brand.length>25?' very-long':brand.length>14?' long':'';
  const packshot=item.mediaId&&mediaUrl(item.mediaId)?'<img crossorigin="anonymous" class="ticket-packshot" src="'+esc(mediaUrl(item.mediaId))+'" alt="Visuel produit">':'';
  const prodClass=product.length>70?' very-long':product.length>40?' long':'';
  return '<div class="label-cell"><div class="price-label'+selected+(packshot?' has-packshot':'')+'"'+attributes+'>'+packshot+'<div class="ticket-text"><div class="ticket-brand'+titleClass+'">'+esc(brand)+'</div>'+
    (product?'<div class="ticket-product'+prodClass+'">'+esc(product)+'</div>':'')+
    (old?'<div class="ticket-promo'+((old.length+(price||'—').length)>12?' long':'')+'"><span class="ticket-old">'+esc(old)+'</span><span class="ticket-arrow">→</span><span class="ticket-new">'+esc(price||'—')+'</span></div>':'<div class="ticket-price'+((price||'—').length>6?' long':'')+'">'+esc(price||'—')+'</div>')+'</div>'+
    ticketFooter(item)+(packshot&&item.photoCredit?'<div class="ticket-credit">'+esc(item.photoCredit)+'</div>':'')+'</div></div>';
}
const labelImageCache=new Map();
async function yellowProductImage(id){if(!id)return null;if(labelImageCache.has(id))return labelImageCache.get(id);const img=new Image();img.crossOrigin='anonymous';img.src=mediaUrl(id);const done=img.decode().then(()=>img).catch(e=>{labelImageCache.delete(id);throw Error('Impossible de charger le visuel produit.');});labelImageCache.set(id,done);if(labelImageCache.size>30)labelImageCache.delete(labelImageCache.keys().next().value);return done;}
let previewGeneration=0;
async function drawLivePreview(generation){
  if(typeof document.createElement!=='function'||typeof globalThis.sableNoirDrawTicket!=='function')return;
  try{
    await document.fonts?.ready;
    const image=await globalThis.sableNoirLoadTemplate();
    if(generation!==previewGeneration)return;
    const format={hasContent,normalizePrice,displayNote,unitPrices,labelHeadings:quantityFormat.labelHeadings};
    for(const node of $('sheet-preview').querySelectorAll('.price-label:not(.empty)[data-slot]')){
      const item=labels[Number(node.dataset.slot)];if(!hasContent(item))continue;
      const productImage=item.type==='price'&&item.mediaId?await yellowProductImage(item.mediaId):null;if(generation!==previewGeneration)return;
      const canvas=document.createElement('canvas');canvas.width=626;canvas.height=358;canvas.className='label-render';canvas.setAttribute('aria-hidden','true');
      globalThis.sableNoirDrawTicket(canvas.getContext('2d'),image,item,0,0,626,358,format,productImage);node.appendChild(canvas);
    }
  }catch{/* CSS preview remains available if canvas rendering is unavailable. */}
}
function renderSheets(){$('print-area').classList.remove?.('mixed-output');const count=Math.max(1,Math.ceil(labels.length/6));let html='',print='';
  for(let page=0;page<count;page++){
    const items=Array.from({length:6},(_,i)=>labelMarkup(labels[page*6+i],page*6+i)).join('');
    html+='<div class="sheet-with-caption"><div class="sheet-caption"><span>Feuille '+(page+1)+'</span><span>6 emplacements</span></div><div class="sheet" data-layout="'+layout+'">'+items+'</div></div>';
    print+='<div class="sheet" data-layout="'+layout+'">'+Array.from({length:6},(_,i)=>labelMarkup(labels[page*6+i],page*6+i,true)).join('')+'</div>';
  }
  $('sheet-preview').innerHTML=html;$('print-area').innerHTML=print;$('page-count').textContent=count+' page'+(count>1?'s':'');
  const spec=layouts[layout];$('sheet-dimensions').textContent=spec.caption+' · '+spec.width+' × '+spec.height+' mm · 6 par feuille';
  $('label-size').textContent='Étiquette : '+spec.labelWidth.toFixed(1).replace('.',',')+' × '+spec.labelHeight.toFixed(1).replace('.',',')+' mm';
  $('label-layout').value=layout;
  if($('print-page-style'))$('print-page-style').textContent='@media print { @page {size: '+spec.width+'mm '+spec.height+'mm; margin:0} html,body,#print-area{width:'+spec.width+'mm!important;} }';
  drawLivePreview(++previewGeneration);
  $('sheet-preview').querySelectorAll('[data-slot]').forEach(node=>{
   node.addEventListener('click',e=>{
    const i=Number(node.dataset.slot),r=node.getBoundingClientRect(),item=labels[i];
    const zone=item&&hasContent(item)&&globalThis.SableVisualWorkbench?SableVisualWorkbench.zoneAt('yellow',item,!!item.mediaId,(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height):null;
    selectLabel(i);if(zone)openYellowVisual(i,zone);
   });
   node.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();selectLabel(Number(node.dataset.slot));}});
  });
}
function renderLabelStrip(){const count=Math.max(6,Math.ceil(labels.length/6)*6);$('label-strip').innerHTML=Array.from({length:count},(_,i)=>'<button type="button" aria-label="Étiquette '+(i+1)+'" class="label-slot'+(i===active?' active':'')+(hasContent(labels[i])?' has-content':'')+(labels[i]?.pptxWarnings?.length?' needs-review':'')+'" data-index="'+i+'">'+(i+1)+'</button>').join('');
  $('label-strip').querySelectorAll('button').forEach(b=>b.onclick=()=>selectLabel(Number(b.dataset.index)));$('label-count').textContent=(active+1)+' / '+count;$('label-number').textContent=active+1;
}
function renderLabels(){renderLabelStrip();renderSheets();$('delete-label').disabled=labels.length<2&&!hasContent(labels[0]);$('add-label').disabled=labels.length>=120;$('duplicate-label').disabled=labels.length>=120;const item=labels[active];const banner=item?.type==='banner';$('label-quantity').inputMode=item?.unit==='free'?'text':'decimal';$('label-quantity').placeholder=item?.unit==='free'?'Ex. Paquet de 60':'Ex. 150';$('label-brand-block').hidden=banner;$('label-price-block').hidden=banner;$('label-name-caption').textContent=banner?'Texte du bandeau *':'Nom du produit *';$('label-name').placeholder=banner?'Ex. DESTOCKAGE':'Ex. Sticks x3';renderUnitPricePreview(item);const review=$('label-pptx-review');if(review){const warnings=Array.isArray(item?.pptxWarnings)?item.pptxWarnings:[];review.hidden=!warnings.length;$('label-pptx-review-message').textContent=(item?.pptxSource?'Diapo '+item.pptxSource.slide+' : ':'')+warnings.join(' ');}globalThis.PrintStudio?.updateYellowButton();globalThis.ProductFinder?.sync('label');globalThis.PptxDraftImporter?.sync('label');}
function readSelected(){labels[active].unit=quantityFormat.canonicalUnit(labels[active].unit)||'L';for(const field of fields)$('label-'+field).value=labels[active]?.[field]||'';renderLabels();}
function selectLabel(index){if(index>=120)return;while(labels.length<=index)labels.push(emptyLabel());active=index;readSelected();}
function changed(event){if(!labels[active])labels[active]=emptyLabel();for(const f of fields)labels[active][f]=$('label-'+f).value;if(event?.target?.id==='label-type'&&labels[active].type==='banner'&&!labels[active].name.trim()){$('label-name').value='DESTOCKAGE';labels[active].name='DESTOCKAGE';}persistLabels();renderLabels();}
for(const f of fields)$('label-'+f).addEventListener('input',changed);
$('label-unit').addEventListener('change',changed);
for(const field of ['price','old'])$('label-'+field).addEventListener('blur',e=>{
 const value=normalizePrice(e.target.value);if(value!==null&&e.target.value!==value){e.target.value=value;changed();}
});
$('label-layout').addEventListener('change',()=>{if(Object.hasOwn(layouts,$('label-layout').value)){layout=$('label-layout').value;persistLabels();renderLabels();}});
$('label-form').addEventListener('submit',e=>e.preventDefault());
function openYellowVisual(index=active,zone='style'){
 const l=labels[index];if(!l)return;
 const format={hasContent,normalizePrice,displayNote,unitPrices,labelHeadings:quantityFormat.labelHeadings};
 const previewLabel=()=>({...l,name:l.name||'Nom du produit',price:l.price||'12,99',type:l.type||'price'});
 SableVisualWorkbench.open({kind:'yellow',initialZone:zone,get:()=>l,
  textFieldFor:key=>{
   const k=({product:'name',banner:'name',price:'price',oldPrice:'old',notes:'note',brand:'brand',signature:null})[key];
   if(!k)return null;return {label:({name:'Nom du produit',price:'Prix',old:'Ancien prix',note:'Mention',brand:'Marque'})[k],
    get:()=>l[k]||'',set:v=>{l[k]=v;persistLabels();}};
  },hasImage:()=>l.type==='price'&&!!l.mediaId,
  change:part=>{Object.assign(l,part);persistLabels();},
  render:async canvas=>{const photo=l.type==='price'&&l.mediaId?await yellowProductImage(l.mediaId):null;await SableLabelStyle.renderPreview(canvas,previewLabel(),format,photo);},
  onClose:()=>renderLabels()});
}
$('label-visual-style').onclick=()=>openYellowVisual();
if($('label-pptx-reviewed'))$('label-pptx-reviewed').onclick=()=>{const l=labels[active];if(l?.pptxSource&&l.old.trim()&&money(l.old)!==null&&money(l.price)!==null&&money(l.old)<=money(l.price)){notify('Vérifiez le prix barré : il doit être supérieur au prix de vente, ou être retiré.',true);return;}l.pptxWarnings=[];persistLabels();renderLabels();};
$('add-label').onclick=()=>{if(labels.length<120){selectLabel(labels.length);persistLabels();$('label-name').focus();}};
$('duplicate-label').onclick=()=>{if(labels.length<120){const copied={...labels[active],id:uid()};labels.splice(active+1,0,copied);active++;persistLabels();readSelected();notify('Étiquette dupliquée.');}};
$('delete-label').onclick=()=>{if(hasContent(labels[active])&&!confirm('Supprimer cette étiquette de la planche ?'))return;labels.splice(active,1);if(!labels.length)labels=[emptyLabel()];active=Math.min(active,labels.length-1);persistLabels();readSelected();};
$('clear-labels').onclick=()=>{if(labels.some(hasContent)&&!confirm('Commencer une nouvelle planche ? La planche actuelle sera effacée.'))return;labels=[emptyLabel()];active=0;persistLabels();readSelected();};
function validLabelForPrint(l){
 return hasContent(l)&&(l.type==='banner'?!!l.name.trim():!!l.name.trim()&&normalizePrice(l.price)!==null&&(!l.old.trim()||normalizePrice(l.old)!==null)&&(!l.quantity.trim()||(validLabelQuantity(l)&&(l.unit==='free'||!!unitPrices(l)))));
}
function getYellowCreation(index=active){
 const l=labels[index];if(!validLabelForPrint(l)){selectLabel(index);notify('Renseignez le nom, les prix et les contenances valides.',true);return null;}
 return {id:l.id,kind:'yellow',label:structuredClone(l)};
}
function editYellowCreation(c){
 let i=labels.findIndex(l=>l.id===c.id);
 if(i<0){if(labels.length>=120){notify('La planche locale est pleine. Libérez une étiquette pour modifier cette création.',true);return;}i=labels.length;labels.push(emptyLabel());}
 labels[i]={...emptyLabel(),...structuredClone(c.label),id:c.id};persistLabels();selectLabel(i);show('labels');
}
function getYellowCreations(){
 const result=[];for(let i=0;i<labels.length;i++){if(!hasContent(labels[i]))continue;const c=getYellowCreation(i);if(!c)return null;result.push(c);}
 if(!result.length){notify('Renseignez au moins une étiquette.',true);return null;}return result;
}
function validateLabels(){let any=false;for(let i=0;i<labels.length;i++){const l=labels[i];if(!hasContent(l))continue;any=true;const bad=l.type==='banner'?!l.name.trim():(!l.name.trim()||normalizePrice(l.price)===null||(l.old.trim()&&normalizePrice(l.old)===null)||(l.quantity.trim()&&(!validLabelQuantity(l)||(l.unit!=='free'&&!unitPrices(l)))));if(bad){selectLabel(i);notify('Étiquette '+(i+1)+' : vérifiez le nom, le prix et la contenance.',true);return false;}if(l.pptxSource&&l.type!=='banner'&&l.old.trim()&&money(l.old)<=money(l.price)){selectLabel(i);notify('Étiquette '+(i+1)+' : le prix barré est inférieur ou égal au prix de vente. Corrigez les montants avant impression.',true);return false;}}if(!any){notify('Renseignez au moins une étiquette.',true);return false;}return true;}
$('print-labels').onclick=async()=>{if(!validateLabels())return;
 if(!labels.some(l=>l.type==='price'&&l.mediaId)){renderSheets();window.print();return;}
 try{const spec=layouts[layout],pages=await globalThis.sableNoirRenderLabelPages(labels,spec,{hasContent,normalizePrice,displayNote,unitPrices,labelHeadings:quantityFormat.labelHeadings,imageFor:yellowProductImage});const area=$('print-area');area.classList.add('mixed-output');area.replaceChildren(...pages);$('print-page-style').textContent='@media print {@page{size:'+spec.width+'mm '+spec.height+'mm;margin:0}html,body,#print-area{width:'+spec.width+'mm!important;}#print-area.mixed-output{height:auto!important}#print-area.mixed-output canvas{width:'+spec.width+'mm!important;height:'+spec.height+'mm!important;}}';window.addEventListener('afterprint',()=>{area.classList.remove('mixed-output');renderSheets();},{once:true});window.print();}catch(e){notify(e.message,true);}
};
$('download-pdf').onclick=async()=>{if(!validateLabels())return;$('download-pdf').disabled=true;try{status('Génération du PDF…');await downloadLabelPDF(labels,layouts[layout],{hasContent,normalizePrice,displayNote,unitPrices,labelHeadings:quantityFormat.labelHeadings,imageFor:yellowProductImage});status('PDF prêt');notify('PDF téléchargé. Imprimez en taille réelle.');}catch(e){notify('Impossible de générer le PDF : '+e.message,true);status('Export indisponible',true);}finally{$('download-pdf').disabled=false;}};
readSelected();if(!storageAvailable)status('Stockage local indisponible',true);
let editId=null,kind='media',view='labels',busy=false;
const breadcrumbs={labels:'Création / Étiquettes jaunes',ads:'Création / Publicités écran',print:'Création / Mes créations et planche',campaigns:'Diffusion / Campagnes',media:'Diffusion / Médiathèque',hours:'Diffusion / Horaires'};
function show(name){if(standalone&&!['labels','ads'].includes(name))return;view=name;document.querySelectorAll('.view').forEach(el=>el.hidden=el.id!=='view-'+name);document.querySelectorAll('.nav').forEach(el=>el.classList.toggle('active',el.dataset.view===name));$('breadcrumb').textContent=breadcrumbs[name];if(name==='labels'&&$('print-area').classList.contains?.('mixed-output'))renderSheets();if(name==='media')renderMedia();if(name==='campaigns')renderCampaigns();if(name==='hours')renderHours();if(name==='ads'){globalThis.AdEditor?.onShow();globalThis.SableOteBatch?.refreshMedia?.();}if(name==='print')globalThis.PrintStudio?.onShow();}
document.querySelectorAll('.nav').forEach(b=>b.onclick=()=>show(b.dataset.view));
async function api(url,options={}){const r=await StudioCloud.request(url,options);let data;try{data=await r.json();}catch{}if(!r.ok){const err=Object.assign(Error(data?.error||('Erreur HTTP '+r.status)),{status:r.status});if(r.status===409&&url!='/api/media')await load();throw err;}if(!data)throw Error('La session a expiré. Rechargez la page pour vous reconnecter.');return data;}
async function load(){try{state=await api('/api/state');status('Serveur connecté');refresh();}catch(e){status('Serveur indisponible',true);notify(e.message,true);}}
function refresh(){renderCampaigns();renderMedia();renderHours();updateMediaSelect();globalThis.AdEditor?.syncDefaultStyle();globalThis.AdEditor?.refreshMedia();globalThis.SableOteBatch?.refreshMedia?.();globalThis.PrintStudio?.refresh();globalThis.ProductFinder?.sync('label');globalThis.ProductFinder?.sync('ad');if(view==='labels')renderSheets();}
function formatDate(str){return str?str.split('-').reverse().join('/'):'—';}
function dateRange(x){if(x.start&&x.end)return 'Du '+formatDate(x.start)+' au '+formatDate(x.end);if(x.start)return 'À partir du '+formatDate(x.start);if(x.end)return 'Jusqu’au '+formatDate(x.end);return 'En continu';}
function mediaThumb(m,cls=''){if(!m)return '<div class="campaign-thumb">Média absent</div>';const src=esc(m.url);return m.type.startsWith('video/')?'<video class="'+cls+'" src="'+src+'" muted preload="metadata" playsinline></video>':'<img class="'+cls+'" src="'+src+'" alt="'+esc(m.name)+'" loading="lazy">';}
function renderCampaigns(){
  const p=state.publication;
  $('publish-summary').innerHTML='<strong>'+(p.publishedAt?'Version '+p.version+' publiée':'Aucune publication')+'</strong><span>'+(p.publishedAt?'Dernière publication : '+esc(new Date(p.publishedAt).toLocaleString('fr-FR',{timeZone:'Indian/Reunion'})):'Préparez vos contenus avant de les diffuser.')+'</span>';
  $('campaign-count').textContent=state.campaigns.length+' contenu'+(state.campaigns.length!==1?'s':'');
  $('campaign-list').innerHTML=state.campaigns.length?state.campaigns.map((c,i)=>{
    const m=state.media.find(x=>x.id===c.mediaId);
    return '<div class="campaign-row" draggable="true" data-id="'+esc(c.id)+'"><span class="campaign-drag-handle" aria-hidden="true" title="Maintenir et déplacer">⠿</span>'+(c.kind==='message'||c.kind==='slide'?'<div class="campaign-thumb message" style="background:'+esc(c.bg)+';color:'+(c.kind==='slide'?'#111':'white')+'"><span style="background:'+esc(c.kind==='slide'?c.accent:'#174e43')+';padding:3px;border-radius:3px">'+esc(c.kind==='slide'?(c.fields?.product||c.fields?.title||c.name):(c.title||c.name))+'</span></div>':mediaThumb(m,'campaign-thumb'))+
      '<div class="campaign-info"><strong>'+esc(c.name)+'</strong><small>'+esc(dateRange(c))+' · '+(c.kind==='media'&&m?.type.startsWith('video/')?'Vidéo':c.duration+' s')+(c.enabled?'':' · Désactivé')+'</small></div><div class="row-tools">'+
      '<button class="icon-btn" data-act="up" aria-label="Monter" '+(i===0?'disabled':'')+'>↑</button><button class="icon-btn" data-act="down" aria-label="Descendre" '+(i===state.campaigns.length-1?'disabled':'')+'>↓</button><button class="icon-btn" data-act="edit">Modifier</button><button class="icon-btn" data-act="duplicate">Dupliquer</button><button class="icon-btn" data-act="toggle">'+(c.enabled?'Désactiver':'Activer')+'</button><button class="icon-btn danger" data-act="delete">Retirer</button></div></div>';
  }).join(''):'<div class="empty-state">Votre playlist est vide.<br>Ajoutez un média ou un message pour commencer.</div>';
  $('campaign-list').querySelectorAll('[data-act]').forEach(b=>b.onclick=()=>campaignAction(b.closest('[data-id]').dataset.id,b.dataset.act));
}
globalThis.SableCampaignReorder.bind($('campaign-list'),(from,to)=>{
 const next=globalThis.SableCampaignReorder.move(state.campaigns,from,to);if(next)saveCampaigns(next);
});
function updateMediaSelect(){const current=$('campaign-media').value;$('campaign-media').innerHTML='<option value="">Choisir un fichier…</option>'+state.media.map(m=>'<option value="'+esc(m.id)+'">'+esc(m.name)+'</option>').join('');if(state.media.some(m=>m.id===current))$('campaign-media').value=current;}
function setKind(k){kind=k;document.querySelectorAll('[data-kind]').forEach(b=>b.classList.toggle('selected',b.dataset.kind===k));$('campaign-media-fields').hidden=k!=='media';$('campaign-message-fields').hidden=k!=='message';}
document.querySelectorAll('[data-kind]').forEach(b=>b.onclick=()=>setKind(b.dataset.kind));
function resetCampaign(){editId=null;$('campaign-form').reset();$('campaign-duration').value='8';$('campaign-bg').value='#174e43';setKind('media');$('campaign-save').textContent='Ajouter à la playlist';$('campaign-cancel').hidden=true;}
$('campaign-preview')?.addEventListener('click',e=>{
 if(!globalThis.SablePreviewScreen)return;
 e.preventDefault();
 globalThis.SablePreviewScreen.open(host=>{
  const frame=document.createElement('iframe');frame.title='Aperçu animé du brouillon';
  frame.src='player.html?preview=1&embedded=1&v=1.0.53';host.replaceChildren(frame);
 },()=>{},{playlist:true});
});
$('campaign-cancel').onclick=resetCampaign;
$('goto-media').onclick=()=>show('media');
async function saveCampaigns(campaigns,savedSlideId){if(busy)return false;busy=true;try{state=await api('/api/campaigns',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({campaigns,savedSlideId,revision:state.revision})});refresh();notify('Brouillon enregistré. Testez l’aperçu animé sans publier.');return true;}catch(e){notify(e.message,true);return false;}finally{busy=false;}}
async function campaignAction(id,action){const idx=state.campaigns.findIndex(x=>x.id===id);if(idx<0)return;const c=state.campaigns[idx];if(action==='edit'){if(c.kind==='slide'&&globalThis.AdEditor){globalThis.AdEditor.edit(c);return;}editId=id;setKind(c.kind);$('campaign-name').value=c.name;$('campaign-media').value=c.mediaId||'';$('campaign-title').value=c.title||'';$('campaign-message').value=c.message||'';$('campaign-bg').value=c.bg||'#174e43';$('campaign-duration').value=c.duration;$('campaign-start').value=c.start||'';$('campaign-end').value=c.end||'';$('campaign-save').textContent='Enregistrer la modification';$('campaign-cancel').hidden=false;return;}
  if(action==='duplicate'){
   if(c.kind==='slide'&&globalThis.AdEditor){globalThis.AdEditor.duplicate(c);return;}
   resetCampaign();setKind(c.kind);$('campaign-name').value=(c.name+' (copie)').slice(0,100);$('campaign-media').value=c.mediaId||'';$('campaign-title').value=c.title||'';$('campaign-message').value=c.message||'';$('campaign-bg').value=c.bg||'#174e43';$('campaign-duration').value=c.duration;$('campaign-start').value=c.start||'';$('campaign-end').value=c.end||'';notify('Copie prête à modifier. Enregistrez-la pour l’ajouter à la playlist.');return;
  }
  const next=structuredClone(state.campaigns);if(action==='toggle')next[idx].enabled=!c.enabled;else if(action==='delete'){if(!confirm('Retirer ce contenu du brouillon ?'))return;next.splice(idx,1);if(editId===id)resetCampaign();}else{const to=idx+(action==='up'?-1:1);if(to<0||to>=next.length)return;[next[idx],next[to]]=[next[to],next[idx]];}await saveCampaigns(next);}
$('campaign-form').onsubmit=async e=>{e.preventDefault();const start=$('campaign-start').value||null,end=$('campaign-end').value||null;if(start&&end&&start>end){notify('La date de fin doit suivre la date de début.',true);return;}
  if(kind==='media'&&!$('campaign-media').value){notify('Sélectionnez un média.',true);return;}
  if(kind==='message'&&!$('campaign-title').value.trim()&&!$('campaign-message').value.trim()){notify('Ajoutez un titre ou un message.',true);return;}
  const old=state.campaigns.find(x=>x.id===editId);const c={id:editId||uid(),kind,name:$('campaign-name').value.trim(),duration:Number($('campaign-duration').value),start,end,enabled:old?.enabled??true,...(kind==='media'?{mediaId:$('campaign-media').value}:{title:$('campaign-title').value,message:$('campaign-message').value,bg:$('campaign-bg').value})};
  const next=state.campaigns.map(x=>x.id===editId?c:x);if(!editId)next.push(c);if(await saveCampaigns(next))resetCampaign();};
async function publishPlaylist({confirmed=false}={}){
 if(busy)return false;
 if(!confirmed&&!confirm('Publier le brouillon ? Le lecteur recevra cette playlist et le planning enregistrés.'))return false;
 busy=true;$('publish').disabled=true;
 try{state=await api('/api/publish',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({revision:state.revision})});refresh();notify('Playlist publiée avec succès.');return true;}
 catch(e){notify(e.message,true);return false;}finally{busy=false;$('publish').disabled=false;}
}
$('publish').onclick=()=>publishPlaylist();
function renderMedia(){const q=$('media-search').value.toLowerCase();const found=state.media.filter(m=>m.name.toLowerCase().includes(q));$('media-grid').innerHTML=found.length?found.map(m=>'<article class="media-card">'+mediaThumb(m)+'<div class="media-card-body"><strong>'+esc(m.name)+'</strong><small>'+esc(m.type)+' · '+(m.size/1024/1024).toFixed(1)+' Mo</small><button class="icon-btn" data-use="'+esc(m.id)+'">Ajouter à la playlist</button> <button class="icon-btn danger" data-remove="'+esc(m.id)+'">Supprimer</button></div></article>').join(''):'<div class="empty-state">Aucun média trouvé.</div>';
  $('media-grid').querySelectorAll('[data-use]').forEach(b=>b.onclick=()=>{show('campaigns');resetCampaign();$('campaign-media').value=b.dataset.use;$('campaign-name').value=state.media.find(m=>m.id===b.dataset.use)?.name||'';});
  $('media-grid').querySelectorAll('[data-remove]').forEach(b=>b.onclick=async()=>{if(!confirm('Supprimer définitivement ce média ?'))return;try{await api('/api/media/'+b.dataset.remove,{method:'DELETE'});await load();notify('Média supprimé.');}catch(e){notify(e.message,true);}});}
$('media-search').oninput=renderMedia;
$('media-upload').onchange=async e=>{const files=Array.from(e.target.files);if(!files.length)return;status('Import en cours…');for(const file of files){try{if(file.size>30*1024*1024)throw Error('Fichier trop volumineux');await api('/api/media?name='+encodeURIComponent(file.name),{method:'POST',headers:{'Content-Type':file.type},body:file});}catch(err){notify(file.name+' : '+err.message,true);}}e.target.value='';await load();};
function renderHours(){$('hours-list').innerHTML=dayOrder.map(day=>{const h=state.hours.find(x=>x.day===day)||{day,enabled:false,from:'08:00',to:'19:00'};return '<div class="hours-row" data-day="'+day+'"><strong>'+names[day]+'</strong><label><input type="checkbox" class="enabled" '+(h.enabled?'checked':'')+'> Actif</label><input class="from" type="time" aria-label="Début '+names[day]+'" value="'+esc(h.from)+'"><input class="to" type="time" aria-label="Fin '+names[day]+'" value="'+esc(h.to)+'"></div>';}).join('');}
$('save-hours').onclick=async()=>{const hours=Array.from($('hours-list').querySelectorAll('[data-day]')).map(r=>({day:Number(r.dataset.day),enabled:r.querySelector('.enabled').checked,from:r.querySelector('.from').value,to:r.querySelector('.to').value}));try{state=await api('/api/hours',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({hours,revision:state.revision})});refresh();notify('Planning enregistré. Republiez la playlist.');}catch(e){notify(e.message,true);}};
if(standalone){document.querySelectorAll('.server-nav').forEach(e=>e.hidden=true);status('Atelier hors connexion');}else {load();$('refresh-state').onclick=()=>load();}
