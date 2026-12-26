/* Import a PowerPoint slide into editable Studio fields. Never publish automatically. */
(function(){
'use strict';
const aliases={brand:['marque','brand'],product:['produit','nom du produit','nom produit','product name','product'],name:['produit','nom du produit','nom produit','product name','titre','bandeau'],title:['titre','title','accroche principale'],price:['prix','prix de vente','nouveau prix','prix promo','prix du lot','price'],old:['ancien prix','prix barre','prix initial','prix avant','au lieu de','old price'],oldPrice:['ancien prix','prix barre','prix initial','prix avant','au lieu de','old price'],quantity:['contenance totale','quantite totale','quantite','nombre','quantite offre','lot'],unit:['unite'],unitPrice:['prix unitaire','prix a l unite','l unite'],discount:['reduction','remise','discount'],hook:['accroche','offre'],notes:['mentions','mention','conditions','note'],note:['mentions','mention','conditions','note'],message:['message','description','texte'],subtitle:['sous titre','subtitle'],signature:['signature','nom de la pharmacie'],section1:['intertitre 1'],section2:['intertitre 2'],message1:['message 1'],message2:['message 2']};
const normalize=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
function priceTokens(s){
 const result=[];for(const m of String(s).matchAll(/(?<![\d.,])(\d{1,5})(?:[,.](\d{1,2})\s*€|\s*€\s*(\d{1,2})?(?!\d))/g)){if(/[-−]\s*$/.test(s.slice(Math.max(0,m.index-3),m.index)))continue;result.push({cents:m[1]+'€'+(m[2]||m[3]||'00').padEnd(2,'0'),index:m.index});}return result;
}
function priceFrom(s){const p=priceTokens(s);if(p.length===1)return p[0].cents;const t=String(s).trim();return /^\d{1,5}(?:[,.]\d{1,2})?$/.test(t)?Number(t.replace(',','.')).toFixed(2).replace('.','€'):'';}
function explicit(block,id){const names=aliases[id]||[];const t=String(block.text||'').trim(),prefix=t.match(/^([^:\n]{1,60})\s*:\s*([\s\S]+)$/);if(prefix&&names.includes(normalize(prefix[1])))return prefix[2].trim();if(names.includes(normalize(block.name)))return t;return '';}
function suggest(blocks,fields,{label=false,banner=false}={}){
 const result={};for(const f of fields){const matching=!label&&f.id==='quantity'?blocks.filter(b=>!/^contenance totale|^quantite totale/.test(normalize(b.name))&&!/^contenance totale|^quantite totale/.test(normalize(b.text))):blocks;const possibilities=[...new Set(matching.map(b=>explicit(b,f.id)).filter(Boolean))];if(possibilities.length===1)result[f.id]=possibilities[0];}
 const effectiveOld=label?'old':'oldPrice';const can=id=>fields.some(f=>f.id===id);
 if(can('price')){
  const lines=blocks.map(b=>b.text);const all=lines.flatMap(priceTokens);
  for(const line of lines){const parts=line.split(/\bau lieu de\b/i);if(parts.length===2){if(!result.price&&priceTokens(parts[0]).length===1)result.price=priceFrom(parts[0]);if(can(effectiveOld)&&!result[effectiveOld]&&priceTokens(parts[1]).length===1)result[effectiveOld]=priceFrom(parts[1]);}}
  if(!result.price&&all.length===1&&!result[effectiveOld]&&!lines.some(x=>/remise|réduction|économi[sz]|à partir de|prix barré|ancien prix|au lieu de/i.test(x)))result.price=all[0].cents;
  for(const id of ['price',effectiveOld,'unitPrice'])if(result[id]){const value=priceFrom(result[id]);if(value)result[id]=value;else if(label)delete result[id];}
 }
 // A price per litre/kg is reliable only for an explicitly identified TOTAL quantity.
 if(label&&!banner&&result.quantity){const q=result.quantity.match(/^\s*(\d+(?:[,.]\d+)?)\s*(ml|l|g|kg)\s*$/i);const identified=blocks.some(b=>/contenance totale|quantite totale/.test(normalize(b.name))||/^(contenance totale|quantite totale)\s*:/.test(normalize(b.text.split(':')[0])+':'));if(q&&identified){result.quantity=q[1];result.unit=q[2].toLowerCase();}else if(!/^\d+(?:[,.]\d+)?$/.test(result.quantity)||!identified||!['ml','l','g','kg'].includes(String(result.unit||'').toLowerCase())){delete result.quantity;delete result.unit;}else result.unit=String(result.unit).toLowerCase();}
 return Object.fromEntries(fields.filter(f=>result[f.id]).map(f=>[f.id,String(result[f.id]).slice(0,f.max||600)]));
}
// Recognize the recurring monthly slide structure, not its brand or artwork.
const monthPattern=/^(janvier|février|fevrier|mars|avril|mai|juin|juillet|août|aout|septembre|octobre|novembre|décembre|decembre)$/i;
const amountOnly=/^\s*\d{1,5}(?:[,.]\d{1,2}\s*€|\s*€\s*\d{0,2})\s*$/;
const unitLine=/^(?:soit\b|prix\s*\/\s*(?:l|kg)\b|prix\s+au\s+(?:litre|kilo))/i;
const currencyNumber=s=>Number(String(s||'').replace('€','.').replace(',','.'));
function totalQuantity(lines){
 const text=lines.join(' ');const measure='(\\d+(?:[,.]\\d+)?)\\s*(ml|kg|l|g)(?![\\p{L}])';
 const matches=[...text.matchAll(new RegExp('(?<![\\d.,])'+measure,'giu'))];
 if(matches.length!==1)return null;
 const lotBefore=text.match(new RegExp('(?:lot\\s+de\\s+)?(\\d+)\\s*[x×]\\s*'+measure,'iu'));
 const lotAfter=text.match(new RegExp(measure+'[^.;]{0,40}lot\\s+de\\s+(\\d+)(?!\\d)','iu'));
 if(lotBefore)return {quantity:String(Number(lotBefore[1])*Number(lotBefore[2].replace(',','.'))),unit:lotBefore[3].toLowerCase()};
 if(lotAfter)return {quantity:String(Number(lotAfter[1].replace(',','.'))*Number(lotAfter[3])),unit:lotAfter[2].toLowerCase()};
 if(/\blot\b|\d+\s*[x×]\s*\d/i.test(text))return null;

 return {quantity:matches[0][1].replace(',','.'),unit:matches[0][2].toLowerCase()};
}
function monthlySuggestions(slide,fields,{label=false,banner=false}={}){
 const b=slide.blocks,values={},warnings=[],can=id=>fields.some(f=>f.id===id);
 const month=b.find(x=>monthPattern.test(x.text.trim())),year=b.find(x=>/^20\d{2}$/.test(x.text.trim())&&x.shapeId===month?.shapeId);
 const prices=b.filter(x=>amountOnly.test(x.text)&&x.fontSize>0).sort((a,b)=>b.fontSize-a.fontSize);
 const stock=b.filter(x=>/dans la limite des stocks|^disponibles$/i.test(x.text)).map(x=>x.text).join(' ');
 // Require the characteristic month/year, stock notice and distinct price typography.
 if(banner||!slide.hasBackdrop||!month||!year||(!stock&&prices.length!==2)||!prices.length||prices.length>2||(prices.length===2&&prices[0].fontSize<prices[1].fontSize*1.25))return {values,warnings,recognized:false};
 const titleCandidates=b.filter(x=>x.fontSize>0&&x.fontSize<prices[0].fontSize&&!amountOnly.test(x.text)&&!unitLine.test(x.text)&&!/facebook|dans la limite des stocks|^disponibles$/i.test(x.text)&&x.shapeId!==month.shapeId);
 const titleSize=Math.max(0,...titleCandidates.map(x=>x.fontSize));
 const titleIds=[...new Set(titleCandidates.filter(x=>x.fontSize===titleSize).map(x=>x.shapeId))];
 if(titleIds.length!==1)return {values,warnings,recognized:false};
 const titleLines=b.filter(x=>x.shapeId===titleIds[0]&&!unitLine.test(x.text)).map(x=>x.text.trim());
 const extraLines=b.filter(x=>x.shapeId!==titleIds[0]&&/^(?:lot de|\d+(?:[,.]\d+)?\s*(?:ml|kg|l|g)(?:\s|$))/i.test(x.text)&&!unitLine.test(x.text)).map(x=>x.text.trim());
 const fullTitle=[...titleLines,...extraLines].join(' ').replace(/\s+/g,' ').trim();
 const oldField=label?'old':'oldPrice',titleField=label?'name':'product';
 if(can(titleField))values[titleField]=fullTitle;
 if(can('price'))values.price=priceFrom(prices[0].text);
 if(prices.length===2&&can(oldField))values[oldField]=priceFrom(prices[1].text);
 if(prices.length===2&&currencyNumber(priceFrom(prices[1].text))<=currencyNumber(priceFrom(prices[0].text)))warnings.push('Attention : le prix barré d’origine est inférieur ou égal au prix de vente. Vérifiez les deux montants sans les inverser automatiquement.');
 if(prices.length===2&&!can(oldField))warnings.push('Cette offre comporte un prix barré. Choisissez le modèle « Prix barré » pour le conserver.');
 const q=totalQuantity([...titleLines,...extraLines]),date=month.text.trim()+' '+year.text.trim();
 if(label&&q&&can('quantity')&&can('unit'))Object.assign(values,q);
 if(!label&&can('quantity')){const lot=[...titleLines,...extraLines].find(x=>/lot de|\d+\s*[x×]\s*\d/i.test(x));if(lot)values.quantity=lot;}
 if(!label&&can('hook'))values.hook=date;
 if(stock&&can(label?'note':'notes'))values[label?'note':'notes']=stock;
 const ratioLines=b.filter(x=>unitLine.test(x.text)).map(x=>x.text);
 if(ratioLines.length){
  if(!q||!Number(q.quantity))warnings.push('Prix au litre/kg présent dans la source : vérifiez la contenance totale (non déduite automatiquement).');
  else {
   const divisor=Number(q.quantity)/(['ml','g'].includes(q.unit)?1000:1);
   for(const line of ratioLines){const ref=priceFrom(line),price=currencyNumber(priceFrom(/prix/i.test(line)&&prices[1]?prices[1].text:prices[0].text));if(ref&&Math.abs(currencyNumber(ref)-Math.round(price/divisor*100)/100)>.011)warnings.push('Un prix au litre/kg de la source ne correspond pas au calcul : '+line+'. Vérifiez la contenance et les prix.');}
   if(!label&&can('notes'))values.notes=[stock,...ratioLines].filter(Boolean).join(' • ');
  }
 }
 if(slide.hiddenLayers)warnings.push('Un ancien contenu masqué par un fond opaque a été écarté.');
 if(can(titleField)&&fullTitle.length>(fields.find(f=>f.id===titleField).max||600))warnings.push('Le nom du produit dépasse la longueur du modèle : vérifiez le texte complet dans les sources.');
 return {recognized:true,title:fullTitle,date,values:Object.fromEntries(fields.filter(f=>values[f.id]).map(f=>[f.id,String(values[f.id]).slice(0,f.max||600)])),warnings:[...new Set(warnings)]};
}
function chosenValue(text,field,label){if(['price','old','oldPrice','unitPrice'].includes(field))return priceFrom(text)||text;if(label&&field==='quantity'){const m=String(text).match(/^\s*(\d+(?:[,.]\d+)?)\s*(ml|l|g|kg)\s*$/i);return m?m[1]:text;}return text;}
globalThis.SablePptxDraft={suggest,priceTokens,priceFrom,chosenValue,monthlySuggestions,totalQuantity};
if(typeof document==='undefined')return;
const controls={};
function target(prefix){return prefix==='label'?labels[active]:globalThis.AdEditor.productContext();}
function specs(prefix,t){if(prefix==='ad')return SableAd.templates[t.template].fields;return t.type==='banner'?[{id:'name',label:'Texte du bandeau',max:100},{id:'note',label:'Mention complémentaire',max:85}]:[{id:'brand',label:'Marque',max:45},{id:'name',label:'Nom du produit',max:100},{id:'price',label:'Prix de vente',max:12},{id:'old',label:'Ancien prix',max:12},{id:'quantity',label:'Contenance totale',max:12},{id:'unit',label:'Unité',max:2},{id:'note',label:'Mention complémentaire',max:85}];}
function resetMediaPreview(w){w.mediaSequence++;if(w.url){URL.revokeObjectURL(w.url);w.url='';}w.image.hidden=true;w.image.removeAttribute('src');}
function render(w){
 const t=target(w.prefix),slide=w.doc?.slides[Number(w.slide.value)];w.target=t;w.schema=w.prefix==='label'?t.type:t.theme+'-'+t.template;w.fields.replaceChildren();w.sources.replaceChildren();w.inputs={};resetMediaPreview(w);w.assets=[];w.media.replaceChildren();w.apply.disabled=!slide;w.body.hidden=!slide;if(!slide)return;
 const fields=specs(w.prefix,t),blocks=slide.blocks,opts={label:w.prefix==='label',banner:t.type==='banner'},monthly=monthlySuggestions(slide,fields,opts),values={...monthly.values,...suggest(blocks,fields,opts)};
 w.sourceDetails.hidden=!blocks.length;w.sourceSummary.textContent='Textes d’origine ('+blocks.length+')';for(const b of blocks){const li=document.createElement('li');li.textContent=(b.name?b.name+' : ':'')+b.text;w.sources.append(li);}
 if(!blocks.length)w.message.textContent='Cette diapositive ne contient pas de texte éditable détecté. Saisissez les champs manuellement.';else w.message.textContent=(monthly.recognized?'Structure de promotion mensuelle reconnue. ':'')+'Corrigez les propositions et choisissez les textes à utiliser. Les champs non reconnus restent vides.';if(monthly.warnings.length)w.message.textContent+=' '+monthly.warnings.join(' ');
 for(const field of fields){const div=document.createElement('div');div.className='pptx-field';const id=w.prefix+'-pptx-field-'+field.id;const label=document.createElement('label');label.htmlFor=id;label.textContent=field.label;div.append(label);
  const source=document.createElement('select');source.setAttribute('aria-label','Texte source : '+field.label);source.append(new Option('Choisir un texte de la diapositive',''));blocks.forEach((b,index)=>{source.append(new Option(b.text.replace(/\s+/g,' ').slice(0,100),String(index)));});div.append(source);
  const input=field.id==='unit'&&w.prefix==='label'?document.createElement('select'):field.area||field.max>90?document.createElement('textarea'):document.createElement('input');input.id=id;if(input.tagName==='SELECT'){for(const unit of ['','ml','l','g','kg'])input.append(new Option(unit||'Choisir une unité',unit));}else{input.maxLength=field.max||600;if(input.tagName==='TEXTAREA')input.rows=2;}input.value=values[field.id]||'';w.inputs[field.id]=input;div.append(input);
  source.onchange=()=>{if(source.value==='')return;const selected=blocks[Number(source.value)].text;if(field.id==='unit'&&w.prefix==='label'){const m=selected.match(/\b(ml|kg|l|g)\b/i);input.value=m?m[1].toLowerCase():'';}else{input.value=chosenValue(selected,field.id,w.prefix==='label').slice(0,field.max||600);if(field.id==='quantity'&&w.prefix==='label'){const m=selected.match(/^\s*\d+(?:[,.]\d+)?\s*(ml|l|g|kg)\s*$/i);if(m&&w.inputs.unit)w.inputs.unit.value=m[1].toLowerCase();}}};w.fields.append(div);
 }
 const supportsImage=w.prefix==='label'?t.type!=='banner':SableAd.templates[t.template].image;w.mediaBlock.hidden=!supportsImage;
 if(supportsImage){w.assets=slide.imagePaths.map(path=>w.doc.images.find(x=>x.path===path)).filter(Boolean);w.media.append(new Option('Aucun visuel',''));w.assets.forEach((a,i)=>w.media.append(new Option(a.name,String(i))));if(w.assets.length===1){w.media.value='0';preview(w);}else if(w.assets.length>1)w.message.textContent+=' Choisissez le visuel approprié parmi les images de cette diapositive.';}
}
async function preview(w){resetMediaPreview(w);const seq=w.mediaSequence,a=w.media.value===''?null:w.assets[Number(w.media.value)];if(!a)return;try{const blob=await a.blob();if(seq!==w.mediaSequence)return;w.url=URL.createObjectURL(blob);w.image.src=w.url;w.image.hidden=false;}catch(e){w.message.textContent=e.message;}}
function sync(prefix){const w=controls[prefix];if(!w||!w.doc||w.busy)return;const t=target(prefix),key=prefix==='label'?t.type:t.theme+'-'+t.template;if(t!==w.target||key!==w.schema)render(w);}
async function apply(w){if(w.busy)return;const t=target(w.prefix);if(t!==w.target){render(w);w.message.textContent='Le brouillon a changé. Vérifiez la sélection.';return;}const originalDoc=w.doc,originalSlide=w.slide.value,originalSchema=w.schema,selected=w.doc?.slides[Number(w.slide.value)];if(!selected)return;
 const values=Object.fromEntries(Object.entries(w.inputs).map(([id,input])=>[id,input.value.trim()]));if(w.prefix==='label'&&values.quantity&&!['ml','l','g','kg'].includes(values.unit)){w.message.textContent='Choisissez l’unité de la contenance totale, ou laissez la contenance vide.';return;}
 // Do not guess missing price or publish. Standard Studio validation applies at export/save time.
 w.busy=true;w.apply.disabled=true;w.message.textContent='Préparation du brouillon…';try{let media=null;const a=w.mediaBlock.hidden||w.media.value===''?null:w.assets[Number(w.media.value)];if(a){const blob=await a.blob();const name='PPTX · diapo '+selected.number+' · '+a.name;media=await api('/api/media?'+new URLSearchParams({name}),{method:'POST',headers:{'Content-Type':blob.type},body:blob});await load();}
  const latest=target(w.prefix),schema=w.prefix==='label'?latest.type:latest.theme+'-'+latest.template;if(latest!==t||schema!==originalSchema||w.doc!==originalDoc||w.slide.value!==originalSlide){w.message.textContent='Le brouillon actif a changé. Le visuel éventuellement importé reste dans la médiathèque.';return;}
  if(w.prefix==='label'){if(t.type==='banner'){t.brand='';t.price='';t.old='';t.quantity='';t.unit='ml';}for(const f of specs(w.prefix,t))t[f.id]=values[f.id]||'';if(!t.unit)t.unit='ml';t.mediaId=media?.id||null;t.productCode='';t.photoCredit='';persistLabels();readSelected();}
  else globalThis.AdEditor.applyImported(t,values,media);
  w.message.textContent='Diapositive importée en brouillon modifiable. Corrigez les champs du Studio et vérifiez l’aperçu avant d’enregistrer, imprimer ou diffuser.';
  // Leave the PowerPoint open for importing another slide into a new draft.
  notify('Brouillon modifiable rempli.');
 }catch(e){w.message.textContent=e.message;}finally{w.busy=false;w.apply.disabled=false;}}
function setup(prefix){const root=$(prefix+'-pptx-draft');if(!root)return;root.innerHTML=`<summary>Importer une diapositive PowerPoint modifiable</summary><label class="btn secondary wide" for="${prefix}-pptx-document">Choisir un fichier PowerPoint (.pptx)</label><input id="${prefix}-pptx-document" type="file" accept=".ppt,.pptx" hidden><p id="${prefix}-pptx-message" class="product-status" role="status" aria-live="polite"></p><div id="${prefix}-pptx-body" hidden><label for="${prefix}-pptx-slide">Diapositive à importer</label><select id="${prefix}-pptx-slide"></select><details id="${prefix}-pptx-source-details"><summary id="${prefix}-pptx-source-summary">Textes d’origine</summary><ul id="${prefix}-pptx-sources" class="pptx-sources"></ul></details><div id="${prefix}-pptx-fields"></div><div id="${prefix}-pptx-media-block"><label for="${prefix}-pptx-media">Visuel de la diapositive</label><select id="${prefix}-pptx-media"></select><img id="${prefix}-pptx-image" class="pptx-preview" alt="Visuel à vérifier" hidden></div><p class="helper">Remplace les champs du brouillon actuel. La mise en page utilise le modèle Studio sélectionné ; aucun enregistrement ni aucune diffusion automatique.</p><button class="btn primary wide" type="button" id="${prefix}-pptx-apply">Importer dans le brouillon modifiable</button></div>`;
 const w=controls[prefix]={prefix,root,doc:null,mediaSequence:0,busy:false,inputs:{},importSequence:0};for(const [key,id]of Object.entries({file:'document',message:'message',body:'body',slide:'slide',sourceDetails:'source-details',sourceSummary:'source-summary',sources:'sources',fields:'fields',mediaBlock:'media-block',media:'media',image:'image',apply:'apply'}))w[key]=$(prefix+'-pptx-'+id);
 w.file.onchange=async e=>{const file=e.target.files?.[0];e.target.value='';if(!file)return;const i=++w.importSequence;resetMediaPreview(w);w.doc=null;w.body.hidden=true;w.message.textContent='Lecture locale des diapositives…';try{const doc=await SableVisualGroup.readPptxDocument(file);if(i!==w.importSequence)return;w.doc=doc;w.slide.replaceChildren(...doc.slides.map(s=>{const found=monthlySuggestions(s,[{id:'name',max:100}],{label:true});return new Option('Diapositive '+s.number+(found.recognized?' — '+found.title.slice(0,65):s.blocks[0]?' — '+s.blocks[0].text.slice(0,65):''),String(s.number-1));}));w.slide.value='0';render(w);}catch(err){if(i===w.importSequence)w.message.textContent=err.message;}};w.slide.onchange=()=>render(w);w.media.onchange=()=>preview(w);w.apply.onclick=()=>apply(w);
}
globalThis.PptxDraftImporter={sync};if(!standalone){setup('label');setup('ad');}
})();
