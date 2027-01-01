/* Import a PowerPoint slide into editable Studio fields. Never publish automatically. */
(function(){
'use strict';
const aliases={brand:['marque','brand'],product:['produit','nom du produit','nom produit','product name','product'],name:['produit','nom du produit','nom produit','product name','titre','bandeau'],title:['titre','title','accroche principale'],price:['prix','prix de vente','nouveau prix','prix promo','prix du lot','price'],old:['ancien prix','prix barre','prix initial','prix avant','au lieu de','old price'],oldPrice:['ancien prix','prix barre','prix initial','prix avant','au lieu de','old price'],quantity:['contenance totale','quantite totale','quantite','nombre','quantite offre','lot'],unit:['unite'],unitPrice:['prix unitaire','prix a l unite','l unite'],discount:['reduction','remise','discount'],hook:['accroche','offre'],notes:['mentions','mention','conditions','note'],note:['mentions','mention','conditions','note'],message:['message','description','texte'],subtitle:['sous titre','subtitle'],signature:['signature','nom de la pharmacie'],section1:['intertitre 1'],section2:['intertitre 2'],message1:['message 1'],message2:['message 2']};
 aliases.capacity=['contenance','contenance totale','nombre de comprimes','nombre de gelules','volume','poids','capacity'];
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
  const lines=blocks.map(b=>b.text).filter(t=>!unitLine.test(t)&&!(/\/\s*(?:l(?:itre)?|kg|kilo|100\s*g)\b/i.test(t)));const all=lines.flatMap(priceTokens);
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
 if(stock&&label&&can('note'))values.note=stock;
 const ratioLines=b.filter(x=>unitLine.test(x.text)).map(x=>x.text);
 if(ratioLines.length){
  if(!q||!Number(q.quantity))warnings.push('Prix au litre/kg présent dans la source : vérifiez la contenance totale (non déduite automatiquement).');
  else {
   const divisor=Number(q.quantity)/(['ml','g'].includes(q.unit)?1000:1);
   for(const line of ratioLines){const ref=priceFrom(line),price=currencyNumber(priceFrom(/prix/i.test(line)&&prices[1]?prices[1].text:prices[0].text));if(ref&&Math.abs(currencyNumber(ref)-Math.round(price/divisor*100)/100)>.011)warnings.push('Un prix au litre/kg de la source ne correspond pas au calcul : '+line+'. Vérifiez la contenance et les prix.');}
   if(!label&&can('notes'))values.notes=ratioLines.join(' • ');
  }
 }
 if(slide.hiddenLayers)warnings.push('Un ancien contenu masqué par un fond opaque a été écarté.');
 if(can(titleField)&&fullTitle.length>(fields.find(f=>f.id===titleField).max||600))warnings.push('Le nom du produit dépasse la longueur du modèle : vérifiez le texte complet dans les sources.');
 return {recognized:true,title:fullTitle,date,values:Object.fromEntries(fields.filter(f=>values[f.id]).map(f=>[f.id,String(values[f.id]).slice(0,f.max||600)])),warnings:[...new Set(warnings)]};
}
const yellowFields=[{id:'brand',label:'Marque',max:45},{id:'name',label:'Nom du produit',max:100},{id:'price',label:'Prix de vente',max:12},{id:'old',label:'Ancien prix',max:12},{id:'quantity',label:'Contenance ou texte',max:55},{id:'unit',label:'Unité',max:12},{id:'note',label:'Mention complémentaire',max:85}];
const labelUnits=['L','mL','Kg','g','comprimés','gélules','free'];
function labelUnit(value){return labelUnits.find(u=>u.toLowerCase()===String(value||'').toLowerCase())||globalThis.SableAd?.canonicalUnit(value)||'';}
// Known brand prefixes are matched against the source itself; no invented or corrected brand.
// Unrecognized titles are retained intact, rather than assigning a potentially wrong laboratory.
const knownBrands=['LA ROCHE-POSAY','LES SECRETS DE LOLY','SECRETS DE LOLY','CLES SECRETS DE LOLY','BIODERMA','AVENE','DUCRAY','ADERMA','A-DERMA','VICHY','URIAGE','NUXE','CAUDALIE','MUSTELA','MITOSYL','FREESENS','NEUTRADERM','GALLIA','VEINOFLUX','UPSA','TOPICREM','PARASIDOSE','SYNERGIA','ELMEX','AZINC','ARKOPHARMA','DODIE','KLORANE','SVR','EUCERIN','CERA VE','CERAVE','MAVALA','ROGÉ CAVAILLÈS','ROGE CAVAILLES','PURESSENTIEL','PRANAROM','GARANCIA','WELEDA','BEPANTHEN','SANOFLORE','LUXEOL','LUXÉOL'].sort((a,b)=>b.length-a.length);
function splitSourceTitle(values){
 let name=String(values.name||'').trim(),brand=String(values.brand||'').trim();
 if(name){
  const upper=name.toLocaleUpperCase('fr-FR').normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  const sourceBrand=brand||knownBrands.find(b=>{const key=b.normalize('NFD').replace(/[\u0300-\u036f]/g,'');return upper.startsWith(key)&&/[\s:–—-]/.test(upper[key.length]||'');});
  if(sourceBrand){
   const key=sourceBrand.toLocaleUpperCase('fr-FR').normalize('NFD').replace(/[\u0300-\u036f]/g,'');
   if(upper.startsWith(key)&&/[\s:–—-]/.test(upper[key.length]||'')){
    const rest=name.slice(sourceBrand.length).replace(/^[\s:–—-]+/,'').trim();
    if(rest){brand=brand||name.slice(0,sourceBrand.length).trim();name=rest;}
   }
  }
 }
 return {...values,brand:brand.slice(0,45),name:name.slice(0,100)};
}
function simpleSlideSuggestions(slide,values){
 const blocks=slide.blocks||[],out={...values},warnings=[];
 const oldCandidates=blocks.filter(b=>b.strike&&amountOnly.test(b.text));
 const plainPrices=blocks.filter(b=>amountOnly.test(b.text)&&!b.strike);
 if(!out.old&&oldCandidates.length===1)out.old=priceFrom(oldCandidates[0].text);
 if(oldCandidates.length===1&&!plainPrices.length&&out.price===out.old&&!blocks.some(b=>aliases.price.includes(normalize(b.name))))delete out.price;
 if(!out.price){
  if(plainPrices.length===1)out.price=priceFrom(plainPrices[0].text);
  else if(!out.old&&plainPrices.length===2){
   const hi=plainPrices.slice().sort((a,b)=>(b.fontSize||0)-(a.fontSize||0));
   if(hi[1].fontSize>0&&hi[0].fontSize>=hi[1].fontSize*1.35){out.price=priceFrom(hi[0].text);out.old=priceFrom(hi[1].text);warnings.push('Prix distingués par leur taille : vérifiez le prix de vente et le prix barré.');}
  }
 }
 if(!out.name){
  const possible=blocks.filter(b=>b.text.trim()&&!priceTokens(b.text).length&&!amountOnly.test(b.text)&&!unitLine.test(b.text)&&!monthPattern.test(b.text.trim())&&!/^20\d{2}$/.test(b.text.trim())&&!/facebook|dans la limite des stocks|^disponibles$|^prix\b|^offre du mois$|^promotion$/i.test(b.text)&&!aliases.brand.includes(normalize(b.name))&&!aliases.note.includes(normalize(b.name))&&!aliases.quantity.includes(normalize(b.name)));
  const size=Math.max(0,...possible.map(b=>b.fontSize||0)),top=possible.filter(b=>(b.fontSize||0)===size);
  if(top.length&&size>0&&new Set(top.map(b=>b.shapeId)).size===1){const group=possible.filter(b=>b.shapeId===top[0].shapeId);out.name=group.map(b=>b.text.trim()).join(' ');}
  else if(possible.length===1)out.name=possible[0].text.trim();
 }
 if(!out.quantity&&out.name){const q=totalQuantity([out.name]);if(q)Object.assign(out,q);}
 if(!out.note){const stock=blocks.filter(b=>/dans la limite des stocks|^disponibles$/i.test(b.text)).map(b=>b.text.trim()).join(' ');if(stock)out.note=stock;}
 if(!out.old&&oldCandidates.length>1)warnings.push('Plusieurs anciens prix détectés : renseignez le bon montant.');
 return {values:out,warnings};
}
// Some PowerPoint exporters omit font sizes or split a title across text boxes.
// Recover suggestions from the text itself when the monthly layout is unrecognized.
function sourceDate(blocks){
 const month=blocks.find(b=>monthPattern.test(b.text.trim()));
 const year=blocks.find(b=>/^20\d{2}$/.test(b.text.trim())&&b.shapeId===month?.shapeId)
  ||blocks.find(b=>/^20\d{2}$/.test(b.text.trim()));
 return month&&year?month.text.trim()+' '+year.text.trim():'';
}
function recoverSlideSuggestions(slide,values){
 const blocks=slide.blocks||[],out={...values},warnings=[],groups=new Map();
 const unitContext=/(?:\bsoit\b|\bprix\s+(?:au|\/)|\bpar\s+(?:litre|kilo)|\/\s*(?:l(?:itre)?|kg|kilo|100\s*g)\b)/i;
 const boilerplate=/(?:facebook|instagram|suivez[- ]nous|dans la limite des stocks|^disponibles$|^offre du mois$|^promotion$|^pharmacie du sable noir$|^prix\b|^composition$|^informations?$|^note$|^face body and hair$|^\d+\s+en\s+\d+$)/i;
 const clean=t=>String(t||'').replace(/\s+/g,' ').trim();
 for(const [i,b] of blocks.entries()){
  const key=b.shapeId==null?'block-'+i:String(b.shapeId);
  if(!groups.has(key))groups.set(key,{lines:[],font:0,strike:false,index:i});
  const g=groups.get(key);g.lines.push(clean(b.text));g.font=Math.max(g.font,b.fontSize||0);g.strike ||= !!b.strike;
 }
 const source=[...groups.values()].map(g=>({...g,text:g.lines.join(' ')}));
 {
  const candidates=[],seen=new Set();
  function add(text,strike=false,font=0){
   if(unitContext.test(text)||boilerplate.test(text))return;
   for(const token of priceTokens(text)){
    const key=token.cents+'|'+strike;if(seen.has(key))continue;seen.add(key);
    candidates.push({value:token.cents,strike,font,only:amountOnly.test(text)});
   }
  }
  for(const b of blocks)add(clean(b.text),!!b.strike,b.fontSize||0);
  // A currency symbol and its digits may be stored in separate text runs or boxes.
  for(const g of source)if(!g.lines.some(t=>priceTokens(t).length))add(g.text,g.strike,g.font);
  for(let i=0;i<blocks.length;i++){
   const symbol=clean(blocks[i].text);
   if(!/^€(?:\s*\d{1,2})?$/.test(symbol))continue;
   let before=clean(blocks[i-1]?.text),after=clean(blocks[i+1]?.text);
   const earlier=clean(blocks[i-2]?.text);
   if(/^[,.]\d{1,2}$/.test(before)&&/^\d{1,5}$/.test(earlier))before=earlier+before;
   else if(/^\d{2}$/.test(before)&&/^\d{1,5}[,.]$/.test(earlier))before=earlier+before;
   if(!/^\d{1,5}(?:[,.]\d{1,2})?$/.test(before))continue;
   add(before+' '+symbol+(/^€$/.test(symbol)&&!/[,.]/.test(before)&&/^\d{2}$/.test(after)?after:''),!!blocks[i].strike,blocks[i].fontSize||0);
  }
  const plain=candidates.filter(c=>!c.strike),struck=candidates.filter(c=>c.strike);
  const unique=a=>[...new Map(a.map(c=>[c.value,c])).values()];
  const u=unique(plain),old=unique(struck);
  if(out.price){
   if(!out.old&&old.length===1&&old[0].value!==out.price)out.old=old[0].value;
   else if(!out.old&&u.length===2){
    const sorted=u.slice().sort((a,b)=>currencyNumber(a.value)-currencyNumber(b.value));
    out.price=sorted[0].value;out.old=sorted[1].value;
    warnings.push('Deux montants détectés sans prix barré identifiable : vérifiez le prix de vente et l’ancien prix.');
   }
  }else if(u.length===1){out.price=u[0].value;if(!out.old&&old.length===1)out.old=old[0].value;}
  else if(!u.length&&old.length===2){
   const sorted=old.slice().sort((a,b)=>currencyNumber(a.value)-currencyNumber(b.value));
   out.price=sorted[0].value;if(!out.old)out.old=sorted[1].value;
   warnings.push('Prix proposés à partir des montants barrés : vérifiez les deux montants.');
  }else if(u.length===2){
   // A promotion normally has a lower selling price. Keep this inference visible.
   const sorted=u.slice().sort((a,b)=>currencyNumber(a.value)-currencyNumber(b.value));
   out.price=sorted[0].value;if(!out.old)out.old=sorted[1].value;
   warnings.push('Deux montants détectés sans prix barré identifiable : vérifiez le prix de vente et l’ancien prix.');
  }else if(u.length>2){
   warnings.push('Plusieurs montants détectés : choisissez le prix dans les textes d’origine.');
  }
 }
 const isBrand=t=>knownBrands.some(b=>normalize(b)===normalize(t));
 if(out.name&&isBrand(out.name)){if(!out.brand)out.brand=out.name;delete out.name;}
 if(!out.name){
  const isQuantity=t=>/^(?:lot de\b|\d+(?:[,.]\d+)?\s*(?:ml|kg|l|g|comprimés|gélules|sachets)\b)/i.test(t);
  const eligible=t=>t.length>=3&&!monthPattern.test(t)&&!/^20\d{2}$/.test(t)&&!boilerplate.test(t)&&!unitContext.test(t)&&!priceTokens(t).length&&!/^[\d\s.,€%×x+\/-]+$/i.test(t)&&!isQuantity(t)&&!isBrand(t);
  const candidates=source.map(g=>{
   const lines=g.lines.filter(t=>eligible(t));
   const text=lines.join(' '),words=text.match(/[\p{L}]+/gu)||[];
   const upper=text&&text===text.toLocaleUpperCase('fr-FR');
   const brand=knownBrands.some(b=>normalize(text).startsWith(normalize(b)+' '));
   const score=Math.min(words.length,8)*1.5+(upper?9:0)+(brand?5:0)+Math.min(g.font/1000,8)-(/^(?:à|au|aux|avec|pour|de|du|des)\s/i.test(text)?4:0);
   return {...g,text,score};
  }).filter(g=>g.text).sort((a,b)=>b.score-a.score||a.index-b.index);
  if(candidates.length){
   const best=candidates[0];let title=best.text;
   const brands=source.filter(g=>isBrand(g.text));
   if(!knownBrands.some(b=>normalize(title).startsWith(normalize(b)+' '))&&brands.length===1&&!out.brand)out.brand=brands[0].text;
   // Keep a short subtitle immediately following the product title when present.
   const next=candidates.find(g=>g.index>best.index&&g.index-best.index<=2&&g.text.length<=35
    &&(/^(?:à la|au |aux |avec |mon[oïi]|au choix)/i.test(g.text)||g.text===g.text.toLocaleUpperCase('fr-FR')));
   if(next)title+=' '+next.text;
   const extras=source.filter(g=>isQuantity(g.text)&&!unitContext.test(g.text)).map(g=>g.text);
   title=[title,...extras].join(' ');
   out.name=title;warnings.push('Nom proposé à partir des textes de la diapositive : vérifiez le libellé.');
  }
 }
 if(!out.quantity&&out.name){const q=totalQuantity([out.name]);if(q)Object.assign(out,q);}
 return {values:out,warnings};
}
function batchPlan(doc){
 const paths=new Set((doc.images||[]).map(a=>a.path));
 return (doc.slides||[]).map(slide=>{
  const monthly=monthlySuggestions(slide,yellowFields,{label:true});
  const explicitValues=suggest(slide.blocks||[],yellowFields,{label:true});
  const fallback=monthly.recognized?{values:{...monthly.values,...explicitValues},warnings:[]}:simpleSlideSuggestions(slide,explicitValues);
  // Start from the full title for brand separation so the two fields retain more of the source.
  if(monthly.title&&!explicitValues.name)fallback.values.name=monthly.title;
  const recovered=recoverSlideSuggestions(slide,fallback.values);
  const values=splitSourceTitle(recovered.values);
  const fields={};for(const field of yellowFields)fields[field.id]=String(values[field.id]||'').slice(0,field.max);
  fields.unit=labelUnit(fields.unit)||(fields.quantity?'free':'L');
  if(!fields.price||!priceFrom(fields.price))fields.price='';
  if(fields.old&&!priceFrom(fields.old))fields.old='';
  const imgs=[...new Set((slide.imagePaths||[]).filter(p=>paths.has(p)))];
  const warnings=[...monthly.warnings.filter(w=>!w.startsWith('Un ancien contenu masqué')),...fallback.warnings,...recovered.warnings];
  if(slide.recoveredText)warnings.push('Textes récupérés sous un fond opaque : vérifiez qu’ils correspondent au visuel.');
  if(!slide.blocks?.length)warnings.push('Aucun texte modifiable trouvé. Si la diapositive est une image, saisissez les champs manuellement.');
  if(!fields.name)warnings.push('Nom du produit non reconnu : à compléter.');
  if(!fields.price)warnings.push('Prix de vente non reconnu : à compléter.');
  if(fields.price&&fields.old&&currencyNumber(fields.old)<=currencyNumber(fields.price)&&!warnings.some(w=>w.includes('inférieur ou égal')))warnings.push('Le prix barré est inférieur ou égal au prix de vente : vérifiez les montants.');
  if(!imgs.length)warnings.push('Aucun visuel produit intégré détecté.');
  else if(imgs.length>1)warnings.push(imgs.length+' visuels intégrés : vérifiez le montage des produits.');
  if(imgs.length>8)warnings.push('Plus de 8 visuels : seuls les 8 premiers sont inclus dans le montage.');
  if(/\bCLES SECRETS DE LOLY\b/i.test(fields.brand))warnings.push('La marque contient « CLES » dans la source : vérifiez l’orthographe.');
  if((String(values.name||'').length>100)&&!warnings.some(w=>w.includes('longueur')))warnings.push('Nom long : relisez le texte de la diapositive.');
  return {number:slide.number,fields,imagePaths:imgs,warnings:[...new Set(warnings)],recognized:monthly.recognized,hiddenLayers:!!slide.hiddenLayers};
 });
}
// Review and edit every slide before creating the batch.
function mountBatchText(host,doc,plan,{ote=false,adSpecs=[]}={}){
 host.replaceChildren();
 const section=document.createElement('details');section.className='pptx-batch-text';
 const heading=document.createElement('summary');heading.textContent='Vérifier et modifier les textes des '+plan.length+' diapositives';section.append(heading);
 const help=document.createElement('p');help.className='helper';help.textContent='Chaque diapositive conserve ses propres champs. Ouvrez une ligne pour corriger les textes avant la création.';section.append(help);
 for(const [i,row] of plan.entries()){
  const slide=doc.slides[i],card=document.createElement('details'),summary=document.createElement('summary'),body=document.createElement('div');
  card.className='pptx-batch-text-row';body.className='pptx-batch-text-fields';card.append(summary,body);section.append(card);
  const values=ote?row.ad.fields:row.fields,specs=ote?adSpecs:yellowFields;
  function title(){summary.textContent='Diapo '+row.number+' · '+[ote?values.product:[values.brand,values.name].filter(Boolean).join(' — '),values.price].filter(Boolean).join(' · ')+(slide.blocks.length?'':' · Aucun texte détecté');}
  title();let built=false;
  card.ontoggle=()=>{
   if(!card.open||built)return;built=true;
   for(const spec of specs){
    const label=document.createElement('label'),input=document.createElement(spec.max>90?'textarea':'input');
    label.textContent=spec.label||spec.id;input.maxLength=spec.max||600;input.dataset.pptxField=spec.id;input.value=values[spec.id]||'';
    if(spec.id==='unit'&&!ote){const select=document.createElement('select');for(const u of labelUnits)select.append(new Option(u==='free'?'Texte libre':u,u));select.value=values.unit||'L';label.append(select);select.onchange=()=>{values.unit=select.value;title();};body.append(label);continue;}
    input.oninput=()=>{values[spec.id]=input.value;if(ote){if(spec.id==='notes')row.ad.notesAuto=false;if(spec.id==='oldPrice')row.ad.template=input.value?'crossed':'price';if(spec.id==='capacity'){const q=globalThis.SableAd.quantityParts(input.value);row.ad.capacityUnit=q.unit;}}title();};
    label.append(input);body.append(label);
   }
   const source=document.createElement('details'),st=document.createElement('summary'),list=document.createElement('ul');st.textContent='Textes d’origine ('+slide.blocks.length+')';list.className='pptx-sources';source.append(st,list);
   for(const block of slide.blocks){const li=document.createElement('li');li.textContent=block.text;list.append(li);}
   if(slide.blocks.length){
    const fieldChoice=document.createElement('select'),textChoice=document.createElement('select'),applyText=document.createElement('button');
    fieldChoice.setAttribute('aria-label','Champ à remplir');textChoice.setAttribute('aria-label','Texte d’origine à utiliser');
    for(const spec of specs)if(spec.id!=='unit')fieldChoice.append(new Option(spec.label||spec.id,spec.id));
    textChoice.append(new Option('Choisir un texte',''));
    slide.blocks.forEach((b,index)=>textChoice.append(new Option(b.text.slice(0,110),String(index))));
    applyText.type='button';applyText.className='btn secondary';applyText.textContent='Copier vers le champ';applyText.disabled=true;
    textChoice.onchange=()=>{applyText.disabled=textChoice.value==='';};
    applyText.onclick=()=>{
     if(textChoice.value==='')return;
     const id=fieldChoice.value,spec=specs.find(f=>f.id===id),input=body.querySelector('[data-pptx-field="'+id+'"]');
     if(!input||!spec)return;
     input.value=chosenValue(slide.blocks[Number(textChoice.value)].text,id,!ote).slice(0,spec.max||600);
     input.dispatchEvent(new Event('input',{bubbles:true}));
    };
    source.append(fieldChoice,textChoice,applyText);
   }
   body.append(source);
   if(slide.underlay?.length){const extra=document.createElement('details'),s=document.createElement('summary'),ul=document.createElement('ul');s.textContent='Textes sous le fond opaque · à vérifier';ul.className='pptx-sources';extra.append(s,ul);for(const b of slide.underlay){const li=document.createElement('li');li.textContent=b.text;ul.append(li);}body.append(extra);}
   if(row.warnings?.length){const warning=document.createElement('p');warning.className='helper';warning.textContent=row.warnings.join(' ');body.append(warning);}
  };
 }
 host.append(section);
}
function existingDrafts(items){
 const populated=l=>!!(l&&(l.type==='banner'||l.mediaId||l.productCode||l.pptxSource||['name','brand','price','old','quantity','note'].some(k=>String(l[k]||'').trim())));
 return items.some(populated)?items.slice():[];
}
function mergeLabelDrafts(existing,imported,limit=120){
 const kept=existingDrafts(existing);if(kept.length+imported.length>limit)throw Error('La planche peut contenir '+limit+' étiquettes. Enregistrez puis libérez de la place avant cet import.');
 return {items:[...kept,...imported],start:kept.length};
}
// Ordered batch processing; uploads are independent, and partial failures never discard the text.
async function processLabelBatch(doc,plan,{upload,compose,makeLabel,visualOverride=()=>null,zipOnly=false,onProgress=()=>{},concurrency=2}){
 const assets=new Map(doc.images.map(a=>[a.path,a])),cache=new Map(),variants=new Map(),output=new Array(plan.length);
 // Validate the entire batch before any upload. Never fall back to PowerPoint images in ZIP mode.
 if(zipOnly){const missing=plan.filter(row=>!visualOverride(row,row.imagePaths.slice(0,8)));if(missing.length)throw Error('Photos du ZIP manquantes : diapos '+missing.map(r=>r.number).join(', ')+'.');}
 let cursor=0,done=0;
 const visual=async row=>{
  const paths=row.imagePaths.slice(0,8),override=visualOverride(row,paths);
  if(zipOnly&&!override)throw Error('Photo du ZIP non validée.');
  if(override&&!variants.has(override))variants.set(override,variants.size+1);const key=JSON.stringify([paths,override?variants.get(override):0]);
  if(!paths.length&&!override)return null;
  if(!cache.has(key))cache.set(key,(async()=>{
   const blobs=override?[]:await Promise.all(paths.map(async path=>({blob:await assets.get(path).blob(),name:assets.get(path).name})));
   const blob=override||(blobs.length===1?blobs[0].blob:await compose(blobs));
   return upload(row,blob);
  })());
  try{return await cache.get(key);}catch(e){cache.delete(key);throw e;}
 };
 const worker=async()=>{while(cursor<plan.length){const i=cursor++,row=plan[i],warnings=[...row.warnings];let media=null;
  try{media=await visual(row);}catch(e){if(zipOnly)throw e;warnings.push('Visuel non importé : '+String(e?.message||e).slice(0,170));}
  output[i]={label:{...makeLabel(row,media),pptxWarnings:warnings},row,warnings,media};onProgress(++done,plan.length);
 }};
 await Promise.all(Array.from({length:Math.min(zipOnly?1:Math.max(1,concurrency),Math.max(1,plan.length))},worker));return output;
}
function chosenValue(text,field,label){if(['price','old','oldPrice','unitPrice'].includes(field))return priceFrom(text)||text;if(label&&field==='quantity'){const m=String(text).match(/^\s*(\d+(?:[,.]\d+)?)\s*(ml|l|g|kg)\s*$/i);return m?m[1]:text;}return text;}
globalThis.SablePptxDraft={mountBatchText,sourceDate,recoverSlideSuggestions,suggest,priceTokens,priceFrom,chosenValue,monthlySuggestions,totalQuantity,batchPlan,mergeLabelDrafts,processLabelBatch,splitSourceTitle};
if(typeof document==='undefined')return;
const controls={};
function target(prefix){return prefix==='label'?labels[active]:globalThis.AdEditor.productContext();}
function specs(prefix,t){if(prefix==='ad')return SableAd.templates[t.template].fields;return t.type==='banner'?[{id:'name',label:'Texte du bandeau',max:100},{id:'note',label:'Mention complémentaire',max:85}]:yellowFields;}
function resetMediaPreview(w){w.qualityView?.destroy();w.qualityView=null;w.mediaSequence++;if(w.url){URL.revokeObjectURL(w.url);w.url='';}w.image.hidden=true;w.image.removeAttribute('src');}
function render(w){
 const t=target(w.prefix),slide=w.doc?.slides[Number(w.slide.value)];w.target=t;w.schema=w.prefix==='label'?t.type:t.theme+'-'+t.template;w.fields.replaceChildren();w.sources.replaceChildren();w.inputs={};resetMediaPreview(w);w.assets=[];w.media.replaceChildren();w.apply.disabled=!slide;w.body.hidden=!slide;if(!slide)return;
 const fields=specs(w.prefix,t),blocks=slide.blocks,opts={label:w.prefix==='label',banner:t.type==='banner'},monthly=monthlySuggestions(slide,fields,opts),rawValues={...monthly.values,...suggest(blocks,fields,opts)},values=opts.label&&!opts.banner?splitSourceTitle(rawValues):opts.label?rawValues:{...rawValues,notes:globalThis.SableAd.cleanNotes(rawValues.notes)};
 if(w.prefix==='ad'&&fields.some(f=>f.id==='product')){
  const brand=suggest(blocks,[{id:'brand',max:55}]).brand;
  if(brand)values.product=globalThis.SableAd.productWithBrand(values.product,brand).slice(0,110);
 }
 if(opts.label){values.unit=labelUnit(values.unit)||(values.quantity?'free':'L');}
 w.sourceDetails.hidden=!blocks.length;w.sourceSummary.textContent='Textes d’origine ('+blocks.length+')';for(const b of blocks){const li=document.createElement('li');li.textContent=(b.name?b.name+' : ':'')+b.text;w.sources.append(li);}for(const b of slide.underlay||[]){const li=document.createElement('li');li.textContent='Sous le fond opaque · '+b.text;w.sources.append(li);}
 if(!blocks.length)w.message.textContent='Cette diapositive ne contient pas de texte éditable détecté. Saisissez les champs manuellement.';else w.message.textContent=(monthly.recognized?'Structure de promotion mensuelle reconnue. ':'')+'Corrigez les propositions et choisissez les textes à utiliser. Les champs non reconnus restent vides.';if(monthly.warnings.length)w.message.textContent+=' '+monthly.warnings.join(' ');
 for(const field of fields){const div=document.createElement('div');div.className='pptx-field';const id=w.prefix+'-pptx-field-'+field.id;const label=document.createElement('label');label.htmlFor=id;label.textContent=field.label+(['price','old','oldPrice','unitPrice'].includes(field.id)?' (ex. 8,99 ou 8.99)':'');div.append(label);
  const source=document.createElement('select');source.setAttribute('aria-label','Texte source : '+field.label);source.append(new Option('Choisir un texte de la diapositive',''));blocks.forEach((b,index)=>{source.append(new Option(b.text.replace(/\s+/g,' ').slice(0,100),String(index)));});div.append(source);
  const input=field.id==='unit'&&w.prefix==='label'?document.createElement('select'):field.area||field.max>90?document.createElement('textarea'):document.createElement('input');input.id=id;if(input.tagName==='SELECT'){for(const unit of labelUnits)input.append(new Option(unit==='free'?'Texte libre':unit,unit));}else{input.maxLength=field.max||600;if(input.tagName==='TEXTAREA')input.rows=2;}input.value=values[field.id]||'';w.inputs[field.id]=input;div.append(input);
  source.onchange=()=>{if(source.value==='')return;const selected=blocks[Number(source.value)].text;if(field.id==='unit'&&w.prefix==='label'){const m=selected.match(/\b(ml|kg|l|g)\b/i);input.value=labelUnit(m?.[1])||'free';}else{input.value=chosenValue(selected,field.id,w.prefix==='label').slice(0,field.max||600);if(field.id==='quantity'&&w.prefix==='label'){const m=selected.match(/^\s*\d+(?:[,.]\d+)?\s*(ml|l|g|kg|comprimés|gélules)\s*$/i);if(m&&w.inputs.unit){w.inputs.unit.value=labelUnit(m[1]);input.value=selected.match(/\d+(?:[,.]\d+)?/)[0];}else if(w.inputs.unit)w.inputs.unit.value='free';}}};w.fields.append(div);
 }
 const supportsImage=w.prefix==='label'?t.type!=='banner':SableAd.templates[t.template].image;w.mediaBlock.hidden=!supportsImage;
 if(supportsImage){w.assets=slide.imagePaths.map(path=>w.doc.images.find(x=>x.path===path)).filter(Boolean);w.media.append(new Option('Aucun visuel',''));w.assets.forEach((a,i)=>w.media.append(new Option(a.name,String(i))));if(w.assets.length>1)w.media.append(new Option('Assembler les '+Math.min(8,w.assets.length)+' premières images','all'));if(w.assets.length===1){w.media.value='0';preview(w);}else if(w.assets.length>1)w.message.textContent+=' Choisissez le visuel approprié parmi les images de cette diapositive.';}
}
function selectedPaths(w){return w.media.value==='all'?w.assets.slice(0,8).map(a=>a.path):w.media.value===''?[]:w.assets[Number(w.media.value)]?[w.assets[Number(w.media.value)].path]:[];}
function preview(w){resetMediaPreview(w);const paths=selectedPaths(w);if(!paths.length||!w.qualitySession)return;w.qualityView=SablePptxQuality.mount(w.qualityHost,w.qualitySession,w.doc.slides[Number(w.slide.value)].number,paths);}
function sync(prefix){const w=controls[prefix];if(!w||!w.doc||w.busy)return;const t=target(prefix),key=prefix==='label'?t.type:t.theme+'-'+t.template;if(t!==w.target||key!==w.schema)render(w);}
async function apply(w){if(w.busy)return;if(w.qualitySession?.busy){w.message.textContent='Attendez la fin de l’amélioration du visuel.';return;}const t=target(w.prefix);if(t!==w.target){render(w);w.message.textContent='Le brouillon a changé. Vérifiez la sélection.';return;}const originalDoc=w.doc,originalSlide=w.slide.value,originalSchema=w.schema,selected=w.doc?.slides[Number(w.slide.value)];if(!selected)return;
 if(w.qualitySession?.zipOnly&&!w.qualitySession.zipReady(selected.number,selected.imagePaths||[])){w.message.textContent='Validez une photo du ZIP pour cette diapositive.';return;}
 const values=Object.fromEntries(Object.entries(w.inputs).map(([id,input])=>[id,input.value.trim()]));if(w.prefix==='label'&&values.quantity&&(!labelUnits.includes(values.unit)||!globalThis.SableAd.validQuantity(values.quantity,values.unit))){w.message.textContent='Vérifiez la contenance ou choisissez « Texte libre ».';return;}
 // Do not guess missing price or publish. Standard Studio validation applies at export/save time.
 w.busy=true;w.apply.disabled=w.media.disabled=w.slide.disabled=w.file.disabled=true;w.qualityHost.inert=true;w.message.textContent='Préparation du brouillon…';try{let media=null;const paths=w.qualitySession.zipOnly?(selected.imagePaths||[]):w.mediaBlock.hidden?[]:selectedPaths(w);if(paths.length||w.qualitySession.zipOnly){const blob=w.qualitySession.zipOnly?w.qualitySession.zipOverride(selected.number,paths):w.qualitySession.override(selected.number,paths)||await w.qualitySession.original(selected.number,paths);const name='PPTX · diapo '+selected.number+' · '+(w.qualitySession.zipOnly?(w.qualitySession.sourceInfo(selected.number,paths)?.title||'ZIP'):paths.length===1?w.assets[Number(w.media.value)]?.name||'Visuel':'Montage');const params=new URLSearchParams({name}),source=w.qualitySession.sourceInfo(selected.number,paths);if(source?.sourcePage)params.set('visualSources',JSON.stringify([{name:source.title,source:source.sourcePage}]));media=await api('/api/media?'+params,{method:'POST',headers:{'Content-Type':blob.type},body:blob});await load();}
  const latest=target(w.prefix),schema=w.prefix==='label'?latest.type:latest.theme+'-'+latest.template;if(latest!==t||schema!==originalSchema||w.doc!==originalDoc||w.slide.value!==originalSlide){w.message.textContent='Le brouillon actif a changé. Le visuel éventuellement importé reste dans la médiathèque.';return;}
  if(w.prefix==='label'){if(t.type==='banner'){t.brand='';t.price='';t.old='';t.quantity='';t.unit='ml';}for(const f of specs(w.prefix,t))t[f.id]=values[f.id]||'';if(!t.unit)t.unit='ml';t.mediaId=media?.id||null;t.productCode='';t.photoCredit='';persistLabels();readSelected();}
  else globalThis.AdEditor.applyImported(t,values,media);
  w.message.textContent='Diapositive importée en brouillon modifiable. Corrigez les champs du Studio et vérifiez l’aperçu avant d’enregistrer, imprimer ou diffuser.';
  // Leave the PowerPoint open for importing another slide into a new draft.
  notify('Brouillon modifiable rempli.');
 }catch(e){w.message.textContent=e.message;}finally{w.busy=false;w.qualityHost.inert=false;w.apply.disabled=w.media.disabled=w.slide.disabled=w.file.disabled=false;}}
function showBatchResult(w,result){
 w.batchResults.replaceChildren();
 const flagged=result.filter(x=>x.warnings.length),withImage=result.filter(x=>x.media).length;
 w.batchStatus.textContent=result.length+' étiquette(s) créée(s) · '+withImage+' avec visuel · '+Math.ceil(labels.length/6)+' feuille(s) dans la planche.'+(flagged.length?' '+flagged.length+' à vérifier avant impression.':' Vérifiez les prix avant impression.');
 const details=document.createElement('details');details.open=flagged.length>0;
 const summary=document.createElement('summary');summary.textContent='Étiquettes importées ('+result.length+')';details.append(summary);
 const list=document.createElement('div');list.className='pptx-batch-list';
 for(const item of result){
  const l=item.label,div=document.createElement('div');div.className='pptx-batch-row'+(item.warnings.length?' needs-review':'');
  const info=document.createElement('div'),title=document.createElement('strong');title.textContent='Diapo '+item.row.number+' · '+([l.brand,l.name].filter(Boolean).join(' — ')||'Nom à compléter');
  const prices=document.createElement('small');prices.textContent=[l.price||'Prix à compléter',l.old?'ancien : '+l.old:'',l.quantity?l.quantity+' '+l.unit:'',item.media?'Visuel importé':'Sans visuel'].filter(Boolean).join(' · ');
  info.append(title,prices);
  for(const warning of item.warnings){const line=document.createElement('small');line.className='pptx-warning';line.textContent=warning;info.append(line);}
  const button=document.createElement('button');button.type='button';button.className='btn secondary';button.textContent='Modifier';button.onclick=()=>{const index=labels.findIndex(x=>x.id===l.id);if(index>=0){selectLabel(index);$('label-name')?.focus();}else notify('Cette étiquette a été retirée de la planche.',true);};
  div.append(info,button);list.append(div);
 }
 details.append(list);w.batchResults.append(details);
 const save=document.createElement('button');save.type='button';save.className='btn secondary wide';save.textContent='Enregistrer toutes les étiquettes';save.onclick=()=>$('label-save-all')?.click();w.batchResults.append(save);
}
function displayBatchPlan(w){
 if(!w.batchPanel)return;
 w.workspace?.destroy();w.batchPlan=batchPlan(w.doc);w.batchImported=false;
 const plan=w.batchPlan;if(!plan.length||plan.length>120){w.batchPanel.textContent='Choisissez un PowerPoint de 1 à 120 diapositives.';return;}
 const host=document.createElement('div');w.batchPanel.replaceChildren(host);
 for(const r of plan)r.id=uid();
 const makeLabels=(rs,ids)=>rs.map((r,i)=>({...emptyLabel(),...r.fields,...r.labelStyle,id:r.id,type:'price',mediaId:ids[i]||null,pptxSource:{file:(w.fileName||'PowerPoint').slice(0,160),slide:r.number},pptxWarnings:r.warnings}));
 const creations=(rs,ids)=>makeLabels(rs,ids).map(label=>({id:label.id,kind:'yellow',label}));
 w.workspace=globalThis.SableImportWorkspace.mount(host,{doc:w.doc,rows:plan,kind:'yellow',fileName:w.fileName,initialZip:w.zipFile,externalZip:true,onBusy:on=>{w.file.disabled=on;const z=$('label-pptx-zip');if(z)z.disabled=on;},actions:[
  {label:'Ajouter à la planche jaune',primary:true,async run(rs,ids,report){
   const incoming=makeLabels(rs,ids),idsSet=new Set(incoming.map(l=>l.id));
   const merged=mergeLabelDrafts(existingDrafts(labels).filter(l=>!idsSet.has(l.id)),incoming);
   labels=merged.items;active=merged.start;persistLabels();readSelected();
   w.batchImported=true;report('Les étiquettes ont été ajoutées à la planche jaune.');w.root.open=false;document.querySelector('#view-labels .label-layout')?.scrollIntoView?.({behavior:'smooth',block:'start'});return true;
  }},
  {label:'Enregistrer dans Mes créations',async run(rs,ids,report){
   if(await PrintStudio.saveRecords(creations(rs,ids))){report('Toutes les étiquettes sont enregistrées dans Mes créations.');return true;}
   else report('Enregistrement non effectué. Vérifiez le message du Studio.');
  }},
  {label:'Télécharger le PDF A4',async run(rs,ids,report){
   await PrintStudio.exportCreations(creations(rs,ids),'large','etiquettes-jaunes');report('PDF A4 prêt.');
  }}
 ]});
 w.message.textContent='';
}
async function applyBatch(w){
 if(w.busy||w.batchImported||!w.doc||!w.batchPlan?.length)return;if(w.qualitySession?.busy){w.batchStatus.textContent='Attendez la fin de l’amélioration du visuel.';return;}
 if(w.qualitySession?.zipOnly&&w.qualitySession.zipMissing(w.batchPlan).length){w.batchStatus.textContent='Validez une photo du ZIP pour chaque diapositive.';return;}
 const doc=w.doc,plan=w.batchPlan,fileName=w.fileName||'PowerPoint';
 try{mergeLabelDrafts(labels,plan);}catch(e){w.batchStatus.textContent=e.message;return;}
 w.busy=true;w.batchApply.disabled=w.apply.disabled=w.file.disabled=w.slide.disabled=true;w.batchQualityHost.inert=true;w.batchPhotosHost.inert=true;w.batchTextHost.inert=true;
 w.batchProgress.hidden=false;w.batchProgress.max=plan.length;w.batchProgress.value=0;w.batchStatus.textContent='Importation de '+plan.length+' diapositives…';
 try{
  const result=await processLabelBatch(doc,plan,{
   zipOnly:w.qualitySession.zipOnly,visualOverride:(row,paths)=>w.qualitySession.zipOnly?w.qualitySession.zipOverride(row.number,paths):w.qualitySession.override(row.number,paths),
   async upload(row,blob){const name=(fileName.replace(/\.(?:ppt[xm]?|pps[xm]?|pot[xm]?)$/i,'')+' · diapo '+row.number).slice(0,165),params=new URLSearchParams({name}),source=w.qualitySession.sourceInfo(row.number,row.imagePaths);if(source?.sourcePage)params.set('visualSources',JSON.stringify([{name:source.title,source:source.sourcePage}]));return api('/api/media?'+params,{method:'POST',headers:{'Content-Type':blob.type},body:blob});},
   compose:items=>SableVisualGroup.compose('mixed',items,items.length),
   makeLabel:(row,media)=>({...emptyLabel(),...row.fields,type:'price',mediaId:media?.id||null,productCode:'',photoCredit:'',pptxSource:{file:fileName.slice(0,160),slide:row.number}}),
   onProgress:(done,total)=>{w.batchProgress.value=done;w.batchStatus.textContent='Importation : '+done+' / '+total+' diapositives…';}
  });
  const merged=mergeLabelDrafts(labels,result.map(x=>x.label));
  labels=merged.items;active=merged.start;persistLabels();w.batchImported=true;
  // Refresh signed media URLs once after the entire batch, not once per image.
  await load();readSelected();showBatchResult(w,result);
  w.batchApply.textContent='PowerPoint importé';notify(result.length+' étiquettes créées. Vérifiez la planche puis enregistrez ou imprimez.');
 }catch(e){w.batchStatus.textContent='Import interrompu : '+e.message+' Les visuels déjà envoyés restent dans la médiathèque.';}
 finally{w.busy=false;w.batchQualityHost.inert=false;w.batchPhotosHost.inert=false;w.batchTextHost.inert=false;w.batchApply.disabled=w.batchImported;w.apply.disabled=false;w.file.disabled=false;w.slide.disabled=false;w.batchProgress.hidden=true;}
}
function setup(prefix){
 const root=$(prefix+'-pptx-draft');if(!root)return;
 const bulk=prefix==='label'?'<div class="pptx-batch-panel" id="label-pptx-batch-panel"><strong id="label-pptx-batch-summary"></strong><div id="label-pptx-batch-quality"></div><button class="btn primary wide" type="button" id="label-pptx-batch-apply">Créer toutes les étiquettes</button><progress id="label-pptx-batch-progress" hidden value="0" max="1"></progress><p id="label-pptx-batch-status" class="product-status" role="status" aria-live="polite"></p><div id="label-pptx-batch-results"></div></div><details class="pptx-single"><summary>Importer une seule diapositive / vérifier les champs</summary>':'';
 root.innerHTML=`<summary>${prefix==='label'?'Importer un PowerPoint complet':'Importer une diapositive PowerPoint modifiable'}</summary>${prefix==='label'?'<label for="label-pptx-zip">ZIP des photos originales (facultatif)</label><input id="label-pptx-zip" type="file" accept=".zip,application/zip">':''}<label class="btn secondary wide" for="${prefix}-pptx-document">Choisir un fichier PowerPoint (.ppt, .pptx…)</label><input id="${prefix}-pptx-document" type="file" accept=".ppt,.pptx,.pptm,.pps,.ppsx,.ppsm,.pot,.potx,.potm" hidden><p id="${prefix}-pptx-message" class="product-status" role="status" aria-live="polite"></p><div id="${prefix}-pptx-body" hidden>${bulk}<label for="${prefix}-pptx-slide">Diapositive à importer</label><select id="${prefix}-pptx-slide"></select><details id="${prefix}-pptx-source-details"><summary id="${prefix}-pptx-source-summary">Textes d’origine</summary><ul id="${prefix}-pptx-sources" class="pptx-sources"></ul></details><div id="${prefix}-pptx-fields"></div><div id="${prefix}-pptx-media-block"><label for="${prefix}-pptx-media">Visuel de la diapositive</label><select id="${prefix}-pptx-media"></select><img id="${prefix}-pptx-image" class="pptx-preview" alt="Visuel à vérifier" hidden><div id="${prefix}-pptx-quality"></div></div><p class="helper">Remplace les champs du brouillon actuel. La mise en page utilise le modèle Studio sélectionné ; aucune diffusion automatique.</p><button class="btn secondary wide" type="button" id="${prefix}-pptx-apply">Importer dans le brouillon modifiable</button>${prefix==='label'?'</details>':''}</div>`;
 const w=controls[prefix]={prefix,root,doc:null,mediaSequence:0,busy:false,inputs:{},importSequence:0};
 for(const [key,id]of Object.entries({file:'document',message:'message',body:'body',slide:'slide',sourceDetails:'source-details',sourceSummary:'source-summary',sources:'sources',fields:'fields',mediaBlock:'media-block',media:'media',image:'image',apply:'apply',batchPanel:'batch-panel',batchSummary:'batch-summary',batchApply:'batch-apply',batchProgress:'batch-progress',batchStatus:'batch-status',batchResults:'batch-results'}))w[key]=$(prefix+'-pptx-'+id);
 w.qualityHost=$(prefix+'-pptx-quality');w.batchQualityHost=prefix==='label'?$('label-pptx-batch-quality'):null;
 if(w.batchQualityHost){w.batchTextHost=document.createElement('div');w.batchPhotosHost=document.createElement('div');w.batchQualityHost.before(w.batchTextHost,w.batchPhotosHost);}
 if(w.batchApply)w.batchApply.onclick=()=>applyBatch(w);
 const zipInput=$(prefix+'-pptx-zip');if(zipInput)zipInput.onchange=()=>{w.zipFile=zipInput.files?.[0]||null;if(w.zipFile&&w.workspace&&!w.workspace.busy)w.workspace.loadZip(w.zipFile);};
 w.file.onchange=async e=>{const file=e.target.files?.[0];e.target.value='';if(!file||w.busy||w.workspace?.busy)return;if(w.workspace?.dirty&&!confirm('Remplacer le lot en cours ? Les modifications non enregistrées seront perdues.'))return;w.workspace?.destroy();w.workspace=null;const i=++w.importSequence;resetMediaPreview(w);w.qualitySession=null;w.batchQualityView?.destroy();w.batchQualityView=null;w.batchPhotosView?.destroy();w.batchPhotosView=null;w.batchQualityHost?.replaceChildren();w.batchPhotosHost?.replaceChildren();w.batchTextHost?.replaceChildren();w.doc=null;w.body.hidden=true;w.message.textContent='Lecture locale des diapositives…';try{
  const doc=await SableVisualGroup.readPptxDocument(file);if(i!==w.importSequence)return;w.doc=doc;w.qualitySession=SablePptxQuality.createSession(doc);w.fileName=file.name;w.slide.replaceChildren(...doc.slides.map(s=>{const found=monthlySuggestions(s,[{id:'name',max:100}],{label:true});return new Option('Diapositive '+s.number+(found.recognized?' — '+found.title.slice(0,65):s.blocks[0]?' — '+s.blocks[0].text.slice(0,65):''),String(s.number-1));}));w.slide.value='0';render(w);displayBatchPlan(w);
 }catch(err){if(i===w.importSequence)w.message.textContent=err.message;}};
 w.slide.onchange=()=>render(w);w.media.onchange=()=>preview(w);w.apply.onclick=()=>apply(w);
}
globalThis.PptxDraftImporter={sync};if(!standalone){setup('label');setup('ad');}
})();

