/* Shared advertisement format and renderer: admin, player and export.
 * Visual identities are original layouts; all content fields are user-editable. */
(function(){
'use strict';
const themes={
 sable:{label:'Sable Noir',bg:'#344B59',accent:'#B4541E',style:'editorial',palettes:[['Ardoise','#344B59','#B4541E'],['Vert d’eau','#356C6A','#D9A638'],['Bleu','#3B6386','#D7A43B'],['Mauve','#69517C','#B4541E'],['Encre & citron','#202D33','#F3CB58'],['Lagon & crème','#145C5B','#F5DEAD'],['Prune & corail','#503D52','#F68C72']]},
 ote2:{label:'Oté Promo 2',bg:'#C34A15',accent:'#F2C34B',style:'bold',palettes:[['Orange soleil','#C34A15','#F2C34B'],['Rouge pop','#BE4432','#F3C54C'],['Bleu électrique','#3578A5','#F3C54C'],['Mauve pop','#745394','#F3C54C'],['Corail & citron','#E9473C','#FFDD48'],['Lagon & pêche','#007E81','#FFC59D'],['Framboise & rose','#AB2567','#FFB9D2']]}
};
const F=(id,label,placeholder,required=false,max=110,area=false)=>({id,label,placeholder,required,max,area});
const product=F('product','Nom du produit','Ex. Solaire Kids SPF 50+',true,110);
const capacity=F('capacity','Contenance ou nombre d’unités','Ex. 250 mL, 1 L, 500 g, 60 comprimés',false,55);
const price=F('price','Prix de vente','Ex. 21€50',true,24);
const oldPrice=F('oldPrice','Ancien prix','Ex. 26€50',true,24);
const hook=F('hook','Accroche','Ex. Offre du mois',false,90);
const notes=F('notes','Mentions','Ex. soit 12,99€/L',false,180,true);
const title=F('title','Titre','Ex. Les offres du mois',true,110);
const message=F('message','Message','Saisissez votre texte',true,400,true);
const signature=F('signature','Signature / nom de la pharmacie','Pharmacie du Sable Noir',false,90);
const templates={
 price:{label:'Prix simple',image:true,fields:[product,capacity,price,hook,notes,signature]},
 crossed:{label:'Prix barré',image:true,fields:[product,capacity,oldPrice,price,hook,notes,signature]},
 bundle:{label:'Prix groupé',image:true,fields:[product,capacity,F('quantity','Quantité / offre','Ex. Le lot de 2',true,55),F('unitPrice','Prix unitaire','Ex. 8€90',false,24),F('price','Prix du lot','Ex. 14€90',true,24),hook,notes,signature]},
 reduction:{label:'Prix réduit',image:true,fields:[product,capacity,F('discount','Réduction / offre','Ex. −30 %',true,60),F('message','Message complémentaire','Ex. Sur une sélection',false,180,true),hook,notes,signature]},
 message:{label:'Message libre',image:true,fields:[title,message,notes,signature]},
 productMessage:{label:'Produit avec message',image:true,fields:[product,capacity,message,notes,signature]},
 headline:{label:'Gros titre',image:false,fields:[title,F('subtitle','Sous-titre','Ex. Découvrez nos promotions',false,170),notes,signature]},
 multi:{label:'Multi-titres',image:true,fields:[title,F('section1','Intertitre 1','Ex. Prévention',true,90),F('message1','Message 1','Saisissez votre texte',true,250,true),F('section2','Intertitre 2','Ex. Accompagnement',true,90),F('message2','Message 2','Saisissez votre texte',true,250,true),notes,signature]}
};
function color(v,fallback){return typeof v==='string'&&/^#[a-f0-9]{6}$/i.test(v)?v:fallback;}
function luminance(hex){const [r,g,b]=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return .2126*r+.7152*g+.0722*b;}
function textColor(hex){return luminance(hex)>.18?'#17251F':'#FFFFFF';}
function contrast(a,b){const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);}
const imageStage=Object.freeze({x:62,y:83,w:746,h:808});
const numberIn=(v,lo,hi,fallback)=>typeof v==='number'&&Number.isFinite(v)?Math.round(Math.max(lo,Math.min(hi,v))*1000)/1000:fallback;
function normalizeImageTransform(value){
 const t=value&&typeof value==='object'?value:{};
 return {scale:numberIn(t.scale,.35,2.5,1),x:numberIn(t.x,-45,45,0),y:numberIn(t.y,-45,45,0),rotation:numberIn(t.rotation,-180,180,0)};
}
// Each product keeps its own position in the product area of the slide.
function normalizeVisualLayers(value){
 if(!Array.isArray(value))return [];
 return value.slice(0,12).filter(l=>l&&typeof l.mediaId==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(l.mediaId)).map(l=>{
  const f=l.frame||{};return {mediaId:l.mediaId,frame:{x:numberIn(f.x,-.5,1.5,.5),y:numberIn(f.y,-.5,1.5,.5),w:numberIn(f.w,.025,1.5,.5),h:numberIn(f.h,.025,1.5,.5),rotation:numberIn(f.rotation,-180,180,0),shadow:f.shadow===true}};
 });
}
function productLayerGeometry(ctx,img,frame){
 if(!img||!frame)return null;
 const iw=img.naturalWidth||img.width,ih=img.naturalHeight||img.height;if(!iw||!ih)return null;
 const crop=visibleBounds(ctx,img,iw,ih),stage=imageStage;
 const w=frame.w*stage.w,h=frame.h*stage.h,scale=Math.min(w/crop[2],h/crop[3]);
 return {crop,cx:stage.x+frame.x*stage.w,cy:stage.y+frame.y*stage.h,w:crop[2]*scale,h:crop[3]*scale,angle:(frame.rotation||0)*Math.PI/180};
}
function parsePrice(value){
 const s=String(value??'').trim().replace(/\s/g,'');
 const m=s.match(/^(\d{1,5})(?:[,.](\d{1,2})€?|€(\d{1,2})?)?€?$/);
 if(!m)return null;
 const cents=(m[2]||m[3]||'').padEnd(2,'0');
 return Number(m[1])*100+Number(cents);
}
function formatPrice(value){
 const cents=parsePrice(value);
 return cents===null?String(value??'').trim():Math.floor(cents/100)+'€'+String(cents%100).padStart(2,'0');
}
const quantityUnits=['L','mL','Kg','g','comprimés','gélules','free'];
function canonicalUnit(value){
 const s=String(value||'').trim().toLowerCase();
 return quantityUnits.find(u=>u.toLowerCase()===s)||({comprime:'comprimés','comprimé':'comprimés',gelule:'gélules','gélule':'gélules','texte libre':'free'}[s]||'');
}
function quantityParts(value){
 const s=String(value||'').trim();
 const m=s.match(/^(\d+(?:[,.]\d+)?)\s*(ml|l|kg|g|comprim[ée]s?|g[ée]lules?)$/i);
 if(!m)return {unit:s?'free':'L',value:s};
 const key=m[2].toLowerCase(),unit=key==='ml'?'mL':key==='l'?'L':key==='kg'?'Kg':key==='g'?'g':key.startsWith('comprim')?'comprimés':'gélules';
 return {unit,value:m[1]};
}
function formatQuantity(value,unit){
 const s=String(value??'').trim();
 return !s?'':unit==='free'?s:s+' '+unit;
}
function validQuantity(value,unit){
 const s=String(value??'').trim();
 return !s||unit==='free'||(/^\d{1,8}(?:[,.]\d{1,4})?$/.test(s)&&Number(s.replace(',','.'))>0);
}
function labelHeadings(label){
 const capacity=formatQuantity(label.quantity,canonicalUnit(label.unit)||'free'),name=String(label.name||'').trim(),brand=String(label.brand||'').trim();
 const product=displayProduct({product:name,capacity});
 return brand?{brand:brand.toLocaleUpperCase('fr-FR'),product}:{brand:product||'MARQUE',product:''};
}
function slideStyle(input){
 const ad=upgradePalette(input);
 return Object.fromEntries(['theme','bg','accent','mainBg','textColor','priceTextColor','backgroundTextColor'].map(k=>[k,ad[k]]));
}
// Shared by screen slides and yellow labels. Calculate in integer cents.
function unitPriceValues(capacity,price,oldPrice,capacityUnit){
 if(capacityUnit==='free')return null;
 const cents=parsePrice(price);
 const m=String(capacity||'').trim().match(/^(?:(\d{1,8})\s*[x×]\s*)?(\d{1,8})(?:[,.](\d{1,4}))?\s*(ml|cl|dl|l|kg|g|comprim[ée]s?|g[ée]lules?)\.?$/i);
 if(cents===null||!m)return null;
 const unit=m[4].toLowerCase(),factors={ml:1000,cl:100,dl:10,l:1,g:1000,kg:1};
 const quantity=(BigInt(m[2])*10000n+BigInt((m[3]||'').padEnd(4,'0')||'0'))*BigInt(m[1]||1);
 if(quantity<=0n)return null;
 const scale=BigInt(factors[unit]||1)*10000n;
 const perUnit=value=>{
  if(value===null)return null;
  const numerator=BigInt(value)*scale,rounded=(2n*numerator+quantity)/(2n*quantity);
  return rounded<=BigInt(Number.MAX_SAFE_INTEGER)?Number(rounded):null;
 };
 const currentCents=perUnit(cents);if(currentCents===null)return null;
 const suffix=['ml','cl','dl','l'].includes(unit)?'/L':['g','kg'].includes(unit)?'/Kg':unit.startsWith('comprim')?'/comprimé':'/gélule';
 return {currentCents,oldCents:perUnit(parsePrice(oldPrice)),suffix};
}
function unitMention(capacity,price,oldPrice,capacityUnit){
 const values=unitPriceValues(capacity,price,oldPrice,capacityUnit);if(!values)return '';
 const decimal=cents=>Math.floor(cents/100).toLocaleString('fr-FR',{useGrouping:false})+','+String(cents%100).padStart(2,'0');
 const {currentCents,oldCents,suffix}=values;
 return 'soit '+decimal(currentCents)+' €'+suffix+(oldCents===null?'':' · Prix'+suffix+' constaté '+decimal(oldCents)+' €'+suffix);
}
function productWithBrand(name,brand){
 const n=String(name||'').trim(),b=String(brand||'').trim();
 return !b||!n?n||b:n.toLocaleLowerCase('fr-FR').startsWith(b.toLocaleLowerCase('fr-FR'))?n:b+' '+n;
}
function displayProduct(fields){
 const n=String(fields.product||'').trim(),c=String(fields.capacity||'').trim();
 if(!n||!c)return n;
 const compact=s=>s.toLocaleLowerCase('fr-FR').replace(/\s+/g,'');
 if(compact(n).endsWith(compact(c))){
  const escaped=c.split(/\s+/).map(s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('\\s*');
  return n.replace(new RegExp(escaped+'$','i'),c);
 }
 return n.replace(/\s*[-–—]\s*$/,'')+' - '+c;
}
function defaults(theme='sable',template='price'){
 const t=themes[theme]||themes.sable;return {theme,template,bg:t.bg,accent:t.accent,mainBg:null,textColor:null,priceTextColor:null,backgroundTextColor:null,fields:{signature:'Pharmacie du Sable Noir'},capacityUnit:'L',notesAuto:true,mediaId:null,productCode:'',photoCredit:'',imageTransform:normalizeImageTransform()};
}
// Upgrade only the original paired defaults; retain separately customized colours.
function upgradePalette(input){
 const t=themes[input.theme]||themes.sable;const legacy=input.theme==='ote2'?['#F9D44A','#CB4031']:['#174A3F','#E6C685'];
 const old=String(input.bg).toUpperCase()===legacy[0]&&String(input.accent).toUpperCase()===legacy[1];
 return {...input,bg:old?t.bg:color(input.bg,t.bg),accent:old?t.accent:color(input.accent,t.accent),mainBg:color(input.mainBg,null),textColor:color(input.textColor,null),priceTextColor:color(input.priceTextColor,null),backgroundTextColor:color(Object.hasOwn(input,'backgroundTextColor')?input.backgroundTextColor:input.textColor,null)};
}
function sanitize(input){
 if(!input||!Object.hasOwn(themes,input.theme)||!Object.hasOwn(templates,input.template))throw Error('Thème ou type de publicité invalide.');
 input=upgradePalette(input);const t=themes[input.theme],spec=templates[input.template],values=input.fields||{},fields={};
 for(const f of spec.fields){const value=typeof values[f.id]==='string'?values[f.id].trim().slice(0,f.max):'';if(f.required&&!value)throw Error('Renseignez le champ « '+f.label+' ».');fields[f.id]=value;}
 const capacityUnit=Object.hasOwn(fields,'capacity')&&quantityUnits.includes(input.capacityUnit)?input.capacityUnit:null;
 if(capacityUnit&&capacityUnit!=='free'&&fields.capacity){
  const parts=quantityParts(fields.capacity);
  if(parts.unit!==capacityUnit||!validQuantity(parts.value,capacityUnit))throw Error('Vérifiez la contenance ou choisissez « Texte libre ».');
  fields.capacity=formatQuantity(parts.value,capacityUnit);
 }
 // Keep the separate brand in older saved advertisements until they are edited.
 if(spec.fields.some(f=>f.id==='product')&&typeof values.brand==='string'&&values.brand.trim())fields.brand=values.brand.trim().slice(0,55);
 if(typeof input.notesAuto==='boolean'){
  for(const id of ['price','oldPrice','unitPrice'])if(fields[id])fields[id]=formatPrice(fields[id]);
  if(input.notesAuto&&Object.hasOwn(fields,'notes')&&Object.hasOwn(fields,'capacity')&&Object.hasOwn(fields,'price'))fields.notes=unitMention(fields.capacity,fields.price,fields.oldPrice,capacityUnit);
 }
 return {theme:input.theme,template:input.template,bg:color(input.bg,t.bg),accent:color(input.accent,t.accent),mainBg:input.mainBg,textColor:input.textColor,priceTextColor:input.priceTextColor,backgroundTextColor:input.backgroundTextColor,fields,...(capacityUnit?{capacityUnit}:{}),...(typeof input.notesAuto==='boolean'?{notesAuto:input.notesAuto}:{}),mediaId:spec.image&&typeof input.mediaId==='string'&&input.mediaId?input.mediaId:null,productCode:typeof input.productCode==='string'&&/^\d{7,14}$/.test(input.productCode)?input.productCode:'',photoCredit:typeof input.photoCredit==='string'?input.photoCredit.slice(0,170):'',imageTransform:normalizeImageTransform(spec.image?input.imageTransform:undefined),visualLayers:spec.image?normalizeVisualLayers(input.visualLayers):[]};
}
function circle(ctx,x,y,r,fill){ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=fill;ctx.fill();}
function round(ctx,x,y,w,h,r,fill){const rad=Math.max(0,Math.min(r,w/2,h/2));ctx.beginPath();ctx.moveTo(x+rad,y);ctx.lineTo(x+w-rad,y);ctx.quadraticCurveTo(x+w,y,x+w,y+rad);ctx.lineTo(x+w,y+h-rad);ctx.quadraticCurveTo(x+w,y+h,x+w-rad,y+h);ctx.lineTo(x+rad,y+h);ctx.quadraticCurveTo(x,y+h,x,y+h-rad);ctx.lineTo(x,y+rad);ctx.quadraticCurveTo(x,y,x+rad,y);ctx.closePath();ctx.fillStyle=fill;ctx.fill();}
function font(ctx,size,weight=700){ctx.font=weight+' '+size+'px Arial, Liberation Sans, sans-serif';}
function wrap(ctx,input,maxW){
 const result=[];for(const par of String(input).split(/\n/)){let line='';for(const word of par.split(/\s+/).filter(Boolean)){const candidate=line?line+' '+word:word;if(ctx.measureText(candidate).width<=maxW){line=candidate;continue;}if(line){result.push(line);line='';}if(ctx.measureText(word).width<=maxW){line=word;continue;}for(const ch of word){if(line&&ctx.measureText(line+ch).width>maxW){result.push(line);line='';}line+=ch;}}result.push(line||'');}
 return result;
}
// Monthly PowerPoints retain their original source text in the import panel.
// The stock phrase is never shown on an ad; the reference unit price is
// rendered with a real strike-through instead of the "prix constaté" label.
function cleanNotes(value){
 return String(value||'').replace(/dans\s+la\s+limite\s+des\s+stocks(?:\s*[•·]\s*|\s+)disponibles[.!]?/gi,'')
  .split(/[•·\n]+/).map(s=>s.trim()).filter(Boolean).join(' • ');
}
function footerNotes(value){
 const parts=cleanNotes(value).split(' • ').filter(Boolean);
 const strikes=[];let text='';
 for(const part of parts){
  const match=part.match(/^prix\s*(?:\/\s*(?:l|kg|comprimé|gélule)(?=\s|$)|au\s+(?:litre|kilo(?:gramme)?)\b)?\s*constat[ée]s?\s*[:–-]?\s*(.+)$/i);
  const old=match&&/\d\s*(?:[,.]\d{1,2}\s*)?€/.test(match[1]);
  const segment=(old?match[1]:part).replace(/\s+/g,' ').trim();
  if(text)text+=' • ';
  if(old)strikes.push([text.length,text.length+segment.length]);
  text+=segment;
 }
 return {text,strikes};
}
function block(ctx,value,x,y,w,h,{size=70,min=23,weight=700,color='#FFF',align='left',v='top',line=1.12,strikes=[]}={}){
 if(!String(value||'').trim())return 0;let lines=[],s=size;
 for(;s>=min;s-=2){font(ctx,s,weight);lines=wrap(ctx,value,w);if(lines.length*s*line<=h&&lines.every(a=>ctx.measureText(a).width<=w))break;}
 font(ctx,Math.max(min,s),weight);const fs=Math.max(min,s);lines=wrap(ctx,value,w);
 const maxLines=Math.max(1,Math.floor(h/(fs*line)));if(lines.length>maxLines){lines=lines.slice(0,maxLines);let last=lines[maxLines-1];while(last&&ctx.measureText(last+'…').width>w)last=last.slice(0,-1);lines[maxLines-1]=last+'…';}
 const total=lines.length*fs*line,top=v==='center'?y+(h-total)/2:y;ctx.fillStyle=color;ctx.textBaseline='top';ctx.textAlign=align;
 const xx=align==='center'?x+w/2:align==='right'?x+w:x;
 let offset=0;
 lines.forEach((row,i)=>{
  const yy=top+i*fs*line;ctx.fillText(row,xx,yy,w);
  if(!strikes.length)return;
  const original=row.endsWith('…')?row.slice(0,-1):row,start=String(value).indexOf(original,offset);
  if(start<0)return;offset=start+original.length;
  const left=align==='center'?xx-ctx.measureText(row).width/2:align==='right'?xx-ctx.measureText(row).width:xx;
  for(const [a,b] of strikes){
   const lo=Math.max(start,a),hi=Math.min(offset,b);if(lo>=hi)continue;
   ctx.strokeStyle=color;ctx.lineWidth=Math.max(2,fs*.085);ctx.beginPath();
   ctx.moveTo(left+ctx.measureText(original.slice(0,lo-start)).width,yy+fs*.56);
   ctx.lineTo(left+ctx.measureText(original.slice(0,hi-start)).width,yy+fs*.56);ctx.stroke();
  }
 });return total;
}
// Everything is drawn on the same logical 1920 × 1080 layout. Independent
// transparent canvases allow GPU-composited movement without shifting print geometry.
// Cropped transparent alpha of the pharmacy's supplied monochrome logo.
// Run-length pairs (length, alpha) retain the original outline and antialiasing.
const pharmacyLogo={width:1200,height:126,runs:
 'eQABFQE8AV0BgwGbB68BsAGeAR7/AP8A/wD/AKMAASMBswH6Af0M/wGg/wD/AP8A/wCiAAF8AfoP/wHd/wD/AP8A/wChAAEYAfsR/wEKFwABFAEWARoBNQI2ATgBUgNUAVMFUgFTAT8DNAEuARcBFgER/wD/AP8A/wBvAAGCEv8BogEBCgABBAENARUBHgElAVsBcQGTAb4BygH2AfQB4wHbAasHowGkAdAB2QHaAuMC7QH2AfgI/wHeAcoBsgGSAYUBXAFBASYBHAEaARIBDQEI/wD/AP8A/wBgAAHiEv8B9wEWBwABGAFlAakB3QHmAe4B+AT/AfsBtgFUARsBCQ0AAgkCFAEdASABKQEwAWABbgGVAbIBzAH4CP8B9gH0AesB5QHhAdcBqgGTAWwBNAEB/wD/AP8A/wBZAAESAfET/wF0AgABHAFUAYYBtQHjBP8B4QG/AZ0BcQFUATgBDyEAARcBJQE2AVABXgF0AZQBrQG+AeQI' +
 '/wH2Ad4BxgGrAY8BZgFFAScBA/8A/wD/AP8AUAABKQH4E/8CtQH2AfoB7AHeAdIBxQGMAVsBMDQAARsBOwFmAZEBvAHPAdwB6QH4B/8B4AGuAYUBUQExASIBEv8A/wD/AP8ASQABQBb/AaEBiQFVAUkBRQEpAQYHBwEMAUABPwFIAngBbgFAARoBBgEEAQIoAAEEAQkBDgEUAR8BUAGQAccB9QH6AfwB/QP/AfwB9gHwAegBvAF+AUABCgEFAQP/AP8A/wD/AEIAAYot/wH6AdsBwgGSAVUBHS4AARYBLgFEAWIBlAHAAe8H/wHmAc0BqgGGAUoBHP8A/wD/AP8APgABuzP/AfEBswGCAVMBNwEgAQQuAAENAUABewGkAcgB3gH7Bv8B9gG+AYIBTwExARX/AP8A/wD/ADgAOP8B/AH5AfYB1wGRAVYBIAENAQkBBCsAAQMBBgEIATEBfwG8AfAB9AH6A/8B/gH7AfgB7AGkAVMBFgEL' +
 'AQX/AP8A/wD/ADEAASk//wHwAeEBzgGyAYsBSgEXLQABBAEZAS8BVwGJAdMH/wHoAc8BpwFpARn/AP8A/wD/AC4AAUUi/wHsAesB0QHEAbEBjwFoAUcBhgHGAf0Z/wH8AcoBqAF8AVMBPAEbLAABAwEyAW4BnAHEAe8G/wHrAbEBegFMARr/AP8A/wD/ACkAASMT/wG7ATYKOAEgAQAFAQUAAQEBAwFyAdkB8xz/Af4B/QHRAZQBWQEpARkBEAEIKAACAQEkAXEBvgHlAfMB/QT/Af4B6gGhAUQBGwEM/wD/AP8A/wAlAAG/E/8BxQEHGAABAwEbAUcBryD/AfQB6QHfAc0BlAFoASIpAAEJARsBMAFxAcEG/wH4AeMB0AF5AR3/AP8A/wD/ACIAARYBkAHcEv8B3wGCAVIBGxoAARgBQQGBAb4j/wHeAbsBnAF6AVQBLAEMJgABBAE0AWsBnQHZBv8B5AG0AX0BQQEE/wD/AEIAASQB' +
 'QQFjAYIBiAGkBKcBnwGGAXoBWwE8AQ6xAAEaATwBSAFiAU8BPwEj/wAVAAELAXMB3wj/AfEK/wH0AagBZQEuARgBBhgAAQIBUAGvAdoB9yX/AeIBsQGGAUUBLQEfAQ4kAAEIAVMBpgHXAe8G/wHBAWkBKgEQpgABGQGfFZ4BiQFqATwBJQETFgABLgGgBp4BcCQAAYsGngGhAQkiAAFlA54BlwEMJAABGQGiFJ4BnAFwAWABNQEmARIgAAGjBJ4BmQEXNgABAwGEBJ4BnwFQIgABNAGdAp4BnwE2NAABFAEuAXcBwxH/Ad8BhwE4ARcaAAFzBp4BoAErEwABAwGFJp4BWyAAAXMBnwOeAV4kAAEJATEBnAHyCP8BwwFdAR8cAAFJAp4BgQEDGAABig+eAXwBVAEpAQoQAAFPBJ4BlhsAAWYZngFReQABCQGpB/8BXQP/AfwB/gj/AfwB8QHpAbUBYwEZAQQBAhYAAQcBFAFKAbUB/AH9' +
 'Jf8B+wH0Ae0B5gG9AXMBQgEKAQQBAwEBHwABBgERASkBggHhAfwB/gP/AfkB7gHSAXABDgEDAQGhAAEpGf8B9wHvAcsBXgEEEwABSwf/AbUkAAHhB/8BDiEAAQYB+QT/AWskAAEoGf8B+AHvAcsBXgECHQAG/wGENgABKgH8Bf8BgiIAAbAE/wHmMQABAwFAAcMB8AH8Ff8B/gHxAcEBJgECFwABugf/AUYTAAEFAdgm/wGTHwABFAHuBP8BPiIAAQEBVAHrAf0F/wH+Bv8B9QG0ARQaAAHsAv8B/AEVGAAB3xH/AfkB7QGIAQYOAAF/BP8B8xsAAaUZ/wGDegABBQG/Bf8B8QEOAdkB/wH+AXABVgGfAe8M/wHtAcIBnQFqASwXAAEIATgBZwG4Afoq/wHrAdMBtwGYAXMBRAESIAABGQFEAXoBwgb/AdsBqAFnARifAAEpHf8B6QGZARYRAAFLB/8BtSQAAeEH/wEOIQABggX/AfUB' +
 'ESMAASgd/wHpAZUBDxsAB/8BKDQAAQEB1gb/AYIhAAEjBv8BRC4AARcBjgHeHf8BywFVFgABugf/AUYTAAEFAdcm/wGTHwABUwT/AckiAAEOAb8F/wHAAX8BXwFSAVkBXgGOAcQE/wHzAXIYAAFOBP8BshgAAd8U/wHpAWgNAAF/BP8B8xsAAaUZ/wGDewABFAHyBP8B9gEIAXQC/wH0AQYCAAEqAYYBuwHfDf8B+QG9AXgBQgEmAQsVAAECAUkBmAHOAfEu/wHFAZABaAFAASoBFx0AAQEBSAGXAc4B8QX/AdoBgAE9ARabAAEpH/8B+QFuAQYPAAFLB/8BtSQAAeEH/wEOIAABBwHbBv8BaSMAASgg/wFoAQUZAAf/AaU0AAFPAf4G/wGCIAABAQGbBv8BvywAARoBjgv/AfQB0AG3AY0BcAFUAlUBVAFrAYYBuQHRAfIJ/wG4ASYUAAG6B/8BRhMAAQUB1yb/AZMfAAHIA/8B/gFZ' +
 'IQABGAHkA/8B7gGLAQcIAAEVAZMB9QP/AZIBAxYAAa8E/wH8ASkXAAHfBP8BjQcAAQcBLQFyAcsG/wGDDAABfwT/AfMbAAGlBP8B+wGvE7EBW3wAAZ4F/wE3AQAB8QL/AWQEAAECAQcBFQFZAbkB8gH3Af0K/wH9AfkB9QHLAXMBLAEMAQYBARIAAQQBCQE4AagB8QH3Af4s/wH9AfoB9wHxAcIBgwFDAREBCwEHAQIYAAEEAQkBNwGnAfEB9wH+Av8B/QH3AdQBagEVAQeXAAEpB/8B4AFACUUBUAGDAcsB9AH9Cf8B/gHQARcOAAFLB/8BtSQAAeEH/wEOIAABMgf/Ad4jAAEoB/8B5wFLCUUBVAGHAcsB8wH8Cf8B/gHPAQsYAAj/ASEzAAHeB/8BgiAAAQoB5wf/AS0pAAEDAWwB9Aj/Af4B9QG6AUgBCgEFAQEIAAEBAQUBCwFTAc8B9gf/AfoBZgECEgABugf/AUYTAAEFAdcH' +
 '/wH8HfsB/AGRHgABKQT/AfgBGyEAAdED/wHPARQMAAEaAdoD/wGAFQABGQb/AYYXAAHfBP8BkAoAAQMBNwHtBf8BfgsAAX8E/wHzGwABpQT/AfCRAAEUBf8BlwEAAXwC/wGzCQABBAEkATwBcwG0AfkN/wHwAdYBugF5ATQUAAEDASMBRgGMAdUy/wHsAdoBwwGbAWoBKRkAAQMBIwFPAZ4B9wT/AfwB1wGoAVEBApQAASkH/wHVDQABEAE/AbQK/wHmASwNAAFLB/8BtSQAAeEH/wEOIAAB1Aj/AW0iAAEoB/8B3gEHDAABEAE2AZwK/wHiASEXAAj/AcsBBDEAAW0I/wGCIAABYwj/AbsBAycAARoBzQn/Ae8BZgEaEgABHgFwAfUG/wH9AaABAhEAAboH/wFGEwABBQHXB/8BWB40AR4eAAF1BP8BtiEAAYED/wHWAQcOAAEUAfEC/wH+AScTAAEBAagG/wH8ARYWAAHfBP8BkAwA' +
 'ARkB4QT/AfgBJwoAAX8E/wHzGwABpQT/AfCSAAHDBP8B8gEEATMB/gL/ASEOAAEpAVwBmAG8AeAN/wHsAZ4BUQEeFQABEQFWAZgBwQHuNP8B1wGzAX8BWQE7ARcXAAEvAX4BuwHwBf8BsgFmAS6RAAEpB/8B1RAAAUUB0An/Ae0BGAwAAUsH/wG1JAAB4Qf/AQ4fAAEuAfsI/wHRAQQhAAEoB/8B3gEIDwABGgGvCf8B6AEXFgAI/wH7ATgwAAEGAeYI/wGCHwABBwHmCP8B9wEWJgABUgH7CP8B7wF7AQcWAAENAZEB/Ab/AZABAhAAAboH/wFGEwABBQHXB/8BLj0AAbgE/wE6IAABBgHgA/8BSBAAAWEB/gL/AcQBARIAAQwB6gH/Av4E/wGPFgAB3wT/AZANAAFFBf8BsgoAAX8E/wHzGwABpQT/AfCSAAGFBP8B+QEsAQUB+AL/AbYBARAAAQEBAgEHAUIBkQHMAecB8QH7Cf8B' +
 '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' +
 'AfYB+QH8B/8B+wH2AfIB4AGzAYEBYgFGAQ4BDAEJAQcBBgEDAQEhAAECAQcBCwEPATsBVQOCAVstAAENAWkB8AH+Av8B+wH4Av8B+QHtAXgBBwEEWAABKQf/AdUWAAF8CP8BTwkAAUsH/wG1JAAB4Qf/AQ4YAAHOA/8BlAwAAVMB/gf/AU8ZAAEoB/8B3gEIEwABaQj/AWYVAAP/AdwGAAEeB/8B6gERHAABBQHLA/8BWwYAAY8H/wGCGAABfgP/AdgBBwsAASIB9gf/AZUUAAGNCP8BLT4AAboH/wFGEwABBQHXB/8BLjoAARMB+wP/Afw0AAECARkBwAH+Bv8BiQsAAbEC/wFDDwABzwT/AfcBEw0AAd8E/wGQDgABBAHWBf8BuwECBwABfwT/AfMbAAGlBP8B8GEAASIBkAHPGP8B/gHWAaYBdgFKAWcBeQF9AZ0BtQGzAcAB+AH/AbABfwHlAv8B3AG0AbABwQHJAdUB1gG9AfIn' +
 '/wH2AdABmQE9LwABBAEiATkBYwGSAcwB+Q3/Ae8B5AHbAcYBtQGHAWIBNgEEVgABEAFXAdQB/wHmAakBYgHlA/8B9gHIAXoBCFYAASkH/wHVFQABCQHgB/8B6AEECQABSwf/AbUkAAHhB/8BDhcAAUQD/wH9AQ0MAAEKAfUH/wG8GQABKAf/Ad4BCBIAAT4B+wf/AbwWAAP/AdwHAAF2B/8BehwAATUB/gL/AeEBAQYAAY8H/wGCFwABAQHuA/8Bag0AAZ4H/wH9ARETAAHACP8BCD4AAboH/wFGEwABBQHXB/8BLjoAAQEB+gP/Af4BBzUAAQEBUwH7Bv8BIQkAAScC/wHJEAABTgX/AWsNAAHfBP8BkA8AAR8B+AT/AfUBEwcAAX8E/wHzGwABpQT/AfBeAAEoAXIB1Br/AZgBhgGsAc0B50P/AfUBkgFLAQwyAAEUATgBZQGKAaoBxQHeAfMO/wHqAcABkgFlAUwBKQEUUgABRwGv' +
 'AfQB/wF7AUsBuAH7BP8BqQFMAQxTAAEpB/8B1RUAAWQI/wGWCgABSwf/AcIBKSIsASgB5gf/AQ4WAAECAcMD/wGfDgABbwj/ATUYAAEoB/8B3gEIEQABQwj/AfIBJBYAA/8B3AcAARYB7wb/Af0BFxoAAQYB6gL/AfwBMwcAAY8H/wGCFwABaAP/Ae0BAg0AARkB+Qf/AZcBARIAAd4H/wH7PwABugf/AUYTAAEFAdcH/wFSGSwBLQEBIAAB8QP/Af4BGzcAATcB7gX/AXQJAAGDGf8B4w0AAd8E/wGQDwABAwHHBf8BWwcAAX8E/wHzGwABpQT/AfBbAAENAUoB0QH8FP8B/gH7UP8B/gH7Aa4BLwENMwABAQECAQMBBAEUAVABiQG/AegB7wH1AfwK/wH+AfwB+wHzAbUBiAE+ARcBEAEJAQJLAAEBAQkBYAHTAW0BAQEMAY4B7AH+Av8B/gH2AZABGwEEUAABKQf/AdUUAAEoAfsH' +
 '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' +
 'tSQAAeEH/wEOEwABAQG5A/8BpxQAAR8B+Qf/AY0VAAEoGP8B/gF5AQcgAAP/AdwLAAE2AfwG/wHLFAABpAP/AV8LAAGPB/8BghQAAWMD/wHlFAABBwHVB/8BzQECDwAB4gj/PwABugf/AUYTAAEFAdcH/wEuPAABowT/AXYgAAGHA/8BqxMAAWsE/wFFBgABeQL/AWEXAAGTBf8BNAkAAd8E/wGQDwABJAH3BP8B2gEIBwABfwT/AfMbAAGlBP8B8EoAAQMBHgHFAfgJ/wH+AfoB9gGhAV0B3gv/AfsB9QGtAUYBDgEFAQIBBwFEAagB7gH1AfwD/wHnAXMBHAEOAQUiAAEBAQYBDAEQAV0BpAHtAfkB/Rj/AfoB8gHZB/8B/QHFAe0B/Qv/AfsB8QFxAQgBAlAAAQIBBgEJAQ4BEQEqAUoBhQGeAbwB7QH1AfcB+AH6AfsB/AH9NP8B+gH2AfABxgF9ASEBMwHBAfQB3wFjAREBXQH7' +
 'Av8B/QHXARkBAUIAASkc/wH+AfcBmwEHEQABSwf/AbUkAAHhB/8BDhMAAQoB+AP/ATUUAAECAb8H/wHrAQcUAAEoB/8B4QEaAhMBEgE/AUoBewHDAfkJ/wGmIAAD/wHcCwABAwHCB/8BYBIAATcD/wHYAQYLAAGPB/8BghMAAQMBxwP/AYwVAAFkCP8BQg8AAcII/wEZPgABugf/AUYTAAEFAdcH/wEuPAABPwHBA70BiSAAAScB+AL/AfoBMBEAAQIB4wP/AeQHAAHwAf8B9QEEFwABJAH2BP8BsQEBCAAB3wT/AZAOAAEIAeEF/wFlCAABfwT/AfMbAAGlBP8B8EkAAWIBygr/AfABnQFQASMBAAFLAdUK/wHAAWMBMAEHAgABBQFmAb8B7Qj/AeMBxQHHAcQCrgGIAYEBVQFUASsBIiIAARsBQAFwAbwR/wH5AbYBrg7/AesBzQGoDf8B9QG9AU9bAAERARkBJgE0AT0BRQFSAVgB' +
 'gQGAAYcBrgKtAbIJ2wHGBa0BrgGGDoABfwGjAa0BrgHcAeEM/wHlAbgBlAGEAfUB9gG9AYMBpQP/AfYBgkIAASkH/wH5AfQS/wHMAWABGRMAAUsH/wG1JAAB4Qf/AQ4TAAGWA/8ByhYAAS0I/wFzFAABKAf/Ad4BCAcAARcBcQn/AYEfAAP/AdwMAAEnB/8B2wEFEQABtgP/AVkMAAGPB/8BghMAASoE/wEdFgAB3Af/AdwBAQ4AAYoI/wE3PgABugf/AUYTAAEFAdcH/wEuYwABeQP/Ae0BJBAAAXEB/gL/AfoBMwYAAWsC/wFvGQABsQT/Af4BEQgAAd8E/wGQDQABBAG1Bf8BvQkAAX8E/wHzGwABpQT/AfBGAAEVAWQB6wn/AdEBlwE+AgABMgF1AdoI/wHTAaIBUAEKBgABCAG4Ac4BvAGoAX8BSwEmBCMBKwJOAWMCegGnAasBwQHJAdsB7gH2AfsB4QG7AaMBggFcAUkBOgEo' +
 'ARIbAAECAU0BngHUIP8B9QGQAa0B4Q3/AeQBdAEejQABFQEuAVEBdwGrAcEB5Qf/Af4BmwGcAbcB6QH+AfUE/wHPASFAAAEpB/8B1AEAATIBcgGjAcAB1AHpAe0E/wHyAe4B1QG/AaQBbQEZFgABSwf/AbUkAAHhB/8BDhIAARIB8wL/Af0BRhcAAbkH/wHyAQ8TAAEoB/8B3gEICQABJAHmB/8B+AEpHgAD/wHcDQABnAf/AWcQAAFAA/8Bvg0AAY8H/wGCEwABtQP/AaIXAAFxB/8B+wE2DgABVAj/AWs+AAG6B/8BRhMAAQUB1wf/AS5jAAEBAbED/wHrAU8NAAEGAYEE/wGOBgABBAHMAf8B9QEdGQABJwH9BP8BrwgAAd8E/wGQCwABAQFBAdkF/wHUARUJAAF/BP8B8hsAAaUE/wHwQwABAgEUAZEB/Qf/AfYB3wF4AREBAwEEARUBawHlAfwG/wH8AeoBfQENAQMKAAECAQMB' +
 'AgoAAQMFBgEHAQgBCQEKAQsBBgEzAUsBdwGwAeMB6gHtAfIB9QH0Ab8BjwFeARYBEgELAQQWAAEDAQ0BgwHmAfge/wH8AY0BewHnAfwM/wH8AbkBJQEFjwABAgEFAQ0BXAHIAe8B+gT/Af0B7gGGAVYBuAH0BP8B8kAAASkH/wHVBAABAgEDAgUBBgMHAQYBBQEDAQIZAAFLB/8BtSQAAeEH/wEOEgABTQH+Av8B7gEMFwABRgj/AVATAAEoB/8B3gEICgABGwHxB/8B6QEFHQAD/wHcDQABLQH7Bv8B9AESDgABBgHdAv8B/QE+DQABjwf/AYISAAEeAfQC/wH7ATUXAAEIAfkH/wG/DgABLAH8B/8Bnz4AAboH/wFGEwABBQHXB/8BLmUAAZ4B/AL/Af4B4QE4AQ4BBgUAAQEBCAEQAWMB8QH+Av8B/QGVAQEGAAEiAv8BwBoAAQEBtgT/AfQBHwcAAd8E/wGaARQIFwE7AYoB5QH9' +
 'BP8B/gHZAREKAAF/Bf8U+AGDBgABpQX/FPgBfy0AATEBsAHyB/8BvwFeASECAAEGAXMBzAH1CP8BmwEwAQYOAAEfAS0BQgFhAV8BggGTAZIBtwHFAsQBzgrUAcYBxAHDAaEBkAF3AWcBRgE+ASgBQQFzAasB6gH/AfcB5AHQAbcBdwE3FgABBQEmAXAB3hf/AfYG/wHsAaUBSwHUDf8B/QHVAV+TAAEOASwBcQHTBf8B/gHlAd8F/wEEPwABKQf/AdUpAAFLB/8BtSQAAeEH/wEOEgAB2QP/AXUZAAHYB/8B5RMAASgH/wHeAQgLAAE9Af0H/wF9HQAD/wHcDgABjgb/Af4BfA4AAU0B/gL/AboOAAGPB/8BghIAAXMD/wHkGQABbwj/ATMNAAEYAfAH/wHXPgABugf/AUYTAAEFAdcH/wEuMwABHQYtAR8JAAEMAS0BLgEMCQABBAEsAQYRAAECAUkB8gT/AesB1AHGAaICkgGwAccB' +
 '2gH0BP8B/QFNCAABvAL/ASQbAAFGBf8BggcAAd8V/wH0AV8BBwsAAX8Z/wGGBgABpRn/AYMrAAFMAbAG/wH5AbQBagEUAgABDQFcAawJ/wG/AW0BDwcAARMBNwFSAXEBnAG9AeEB6SP/AeMBuwGZAXUBWAFtAWgBfwGnAdwC/wHZAaMBbgFAARMUAAE6AZYB6RT/AfgB2wHMAd4F/wH0AZQBcQGsDv8B7QF4ARiUAAEZAVkBjgG7Ad0B8AP/AekB5QH/AcEBDT8AASkH/wHVKQABSwf/AbUkAAHhB/8BDhEAAUUE/wHqGOQB4wHyCP8BYBIAASgH/wHeAQgMAAGNCP8BMBwAA/8B3A4AAREB8Ab/Af0BEQwAAQwB5wL/AfQBFA4AAY8H/wGCEQABBwHzA/8B9gHjGOQB5gj/AasOAAHZCP8BGj0AAboH/wFGEwABBQHXB/8BLjMAAacI/wHAAXABEQUAAUQC/wFECQABFgH9ASITAAEF' +
 'AXYB0Q7/AeQBgwEMCAABIAH8Af8ByAEBHAAByQX/ARwGAAHiEv8B7QG0AWwBBQ0AAYEZ/wGJBgABqBn/AYUoAAEKAUQB3gX/AfABzgFmAQMCAAEPATcBqQj/Af0B6AGZARkCAAEIARABHQEpAVEBjAHLAfcy/wHnAaEBXAEhAUwBjgHKAeQB9gH/AdsBiAEyARgBBhIAAV4B2gH6Cv8B6gG8AeUB7QH+Bf8B2gF9Ab8B5QH6BP8BnwE6AcQB9A3/AfwBmAEdAQKaAAEBAdcB2AEKQAABKQf/AdUpAAFLB/8BtSQAAeEH/wEOEQABpyf/AcUSAAEoB/8B3gEIDAABCQHYB/8BzQEFGwAD/wHcDwABigf/AaQBAQsAAXED/wGdAQEOAAGPB/8BghEAAV4o/wENDQABhAj/AY49AAG6B/8BRhMAAQUB1wf/AS4zAAGiAf8B/AQAATYBmgHtAf8B+AFUAQIDAAFCAf0B/wFCCQABFQH2ASEW' +
 'AAEiAYQBzwHhAesB8wL2AfcB6wHnAdwBogFGCwABHwJrATkdAAEhBWsBJwYAAV0PawFsAUkBGxEAATUZawE4BgABRRlrATcnAAFzAeYF/wHJAUkBFwECAgABKAGtAegB/Qj/AbwBNgENARwBYQGOAcMB4gHqAfU6/wH9AewB3wGqAWMBIQE9AZYB8QH/AfAB3wGiAUQRAAEEAR0Bowv/AfMB5AGVAZwB9gX/AeoBtQE6AYgB9gP/AfYB1gF8AYYO/wHzAb8BI5gAAQIBpAHwARNBAAEpB/8B1SkAAUsH/wG1JAAB4Qf/AQ4QAAEMAfoo/wFFEQABKAf/Ad4BCA0AATII/wFuGwAD/wHcDwABBQHrBv8B+QEQCgABBgH0Av8B+AEFDwABjwf/AYIRAAHCKP8BsA0AAQ4I/wHgAQo8AAG6B/8BRhMAAQUB1wf/AS4zAAGiAf8B/AYAARIBpgH/Af4BkQMAAUIB/QH/AUIJAAEVAfYBIRkA' +
 'AQgBEgEZAxwBEgEOAQO/AAEdAYYB4wP/Af0BswFgARoDAAExAYkB1wr/Ae8BuwG3AeAB+hX/AeIB1wG8AboBtgGTApIBkQG2ArgBvAHfAeQj/wHWAaIBbAFVAVMBjAHcAf8B9gG5AX0BLxAAAR0BegHwC/8B7wGtAZkBiQH6Bf8BvgFsAW4B0wT/AewBuwHIAeEN/wH+AbQBRpYAAX4B/wFGQgABKQf/AdUpAAFLB/8BtSQAAeEH/wEOEAABlin/AdQBAxAAASgH/wHeAQgOAAGGB/8B+gEfGgAD/wHcEAABcAf/Ab4KAAGUA/8BcRAAAY8H/wGCEAABKin/AfMBGAwAAQIBzAf/Af4BOjwAAboH/wFGEwABBQHXB/8BLjMAAaIB/wH8BwABAgGbAv8BawIAAUIB/QH/AUIJAAEVAfYBId4AAQkBOgGmA/8B9AHIAW0BBQIAAQIBJAFjAeMf/wHyAeAB2wHIAZIBYgExASgBKQE7AT8B' +
 'aQFtAYMDoQSfAYoBawJqAXUBgAGOAa8BwwLOAd0B6QH0G/8B+AGpAVEBTQGQAccB8gH/Ae0BjQExARAOAAEFAX0B3wH/AfEBoQHPAeoI/wHaB/8B9gF8AXEBwgH2BP8B9QHSAfcB/Q3/AccBNAEBkgABWgH9AWRDAAEpB/8B1SkAAUsH/wG1JAAB4Qf/AQ4PAAEQAeoC/wH+AWcdLAGMB/8B+QEsEAABKAf/Ad4BCA4AAQgB4wf/AbMaAAP/AdwQAAEDAe4G/wH4AS4IAAEWAfIC/wHtAQgQAAGPB/8BghAAAbID/wGoASkcLAFMCP8Bew0AAXgI/wHXPAABugf/AUYTAAEFAdcH/wEuMwABogH/AfwIAAEMAd8B/wHpAQ4BAAFCAf0B/wFCCQABFQH2ASHbAAECAQoBfgHxAf0B/wH7Ad4BZgEOAQQBAAECAQoBYgHjAfch/wH7AfUB8wLvAfQB9QL6Ev8B+gH2AfMB7wHwAcoBuQGN' +
 'AdoC/wH9AfwZ/wH5AfAB1QGEAWoBzgH8AfsB8AG2ATsBBQEBDAABCgFeAfIB/wH1AYoBXAHdAfwP/wH3AdIBVQGRAfwB/gP/Af0B/g7/AfwB1wEvAQKOAAEBAW8B/gGPRAABKQf/AdUpAAFLB/8BtSQAAeEH/wEODwABRQP/AfYBCR0AAQYB+Af/AcMQAAEoB/8B3gEIDwABJAH2B/8BaRkAA/8B3BEAAUQB/gb/AckIAAGqA/8BSREAAY8H/wGCDwABFwHwAv8B/QE6HgABpwf/AfwBFwwAAQcB+gj/AUw7AAG6B/8BRhMAAQUB1wf/AS4zAAGiAf8B/AkAAVkC/wFyAQABQgH9Af8BQgkAARUB9gEh2QABCwF9AcQB+AL/Ac0BagEmAwABDwFvAcIB80r/AeoB4gH+Hf8B3wHYAfUD/wHkAaoBSA0AAQsBbwH2Af8B3AF1AS4BeQHrEP8B2AGaAWsBzhX/AbgBLo0AAYUB/wGWRQAB' +
 'KQf/AdUpAAFLB/8BtSQAAeEH/wEODwAB3wP/AXAfAAF4CP8BLg8AASgH/wHeAQgQAAGGB/8B7gEPGAAD/wHcEQABCAHjB/8BRwYAATAB/gL/AdsBBhEAAY8H/wGCDwABcQP/AeEBAh4AAS0B+Qf/AXQNAAGCCP8B1AEBOgABugf/AUYTAAEFAdcH/wEuMwABogH/AfwKAAHtAf8B6QEAAUIB/QH/AUIJAAEVAfYBIdYAAS4BXwHFAv8B+AHGAXkBJQMAASEBXAG4d/8B8QF9ATQBAQsAAQYBjAHwAf8B6gFPAQABVQG/AfgQ/wGfAYcBwAH5FP8BqAEziQABCwGYAf8BqEYAASkH/wHVKQABSwf/AbUkAAHhB/8BDg4AATwD/wHwAQ0fAAEaAfcH/wGgDwABKAf/Ad4BCBEAAc0H/wHDAQQXAAP/AdwSAAFAB/8BzwYAAbQD/wE6EgABjwf/AYIOAAEHAfED/wFMHwABAQHSB/8B5gEC' +
 'DAABGAH0CP8BgjoAAboH/wFGEwABBQHXB/8BLjMAAaIB/wH8CQABAQHDAf8B9wERAUIB/QH/AUIJAAEVAfYBIdEAAQcBEAE7AZwB9gH7Af0B9AHSAVYBBgEEAQkBDwE0AYcB4gH6Xv8B5QHiAfQB9xn/AfwB5gFnAREBAgkAAQEBDQGoAfkB/gHqAUgBCQELAZQB8w//Af0B7QGGAb8B+BP/AfwB2AEsAQiFAAEOAdAB/wHCAQNGAAEpB/8B1SkAAUsH/wG1JAAB4Qf/AQ4OAAGdA/8BtAEBIAABlAf/Af4BDg4AASgH/wHeAQgRAAElAf4G/wH9AVAXAAP/AdwSAAEBAcAH/wFVBAABQgP/AbUTAAGPB/8Bgg4AAVcD/wHiAQsgAAEmCP8BfA0AAW0I/wH5ASk5AAG6B/8BRhMAAQUB1wf/AS4zAAGiAf8B/AoAAbAB/wH6ASYBQgH9Af8BQgkAARUB9gEhDQABBQEJRQABAwEHAQoB' +
 'DQMQAgsBBgEBbgABBgE2AX8BugHWAfID/wGlAUEBFAEOAUwBjQHDAdwB8yz/AdgBogF7AXABcgFHAWEBcAFvAW0BbAFoAcIB9wHmKP8B8QHbAZwBVQGPAecZ/wHwAbkBPAsAASMBtQL/AdMBRwEAARABUwHnEP8B7AHWAcQB+RT/AdwBfQEHggABTAHuAf8BmwEFRwABKQf/AdUpAAFLB/8BtSQAAeEH/wEODQABDAH9A/8BKCEAARUB9Qf/AaUBAQ0AASgH/wHeAQgSAAFkB/8B+QEoFgAD/wHcEwABOQf/AeMBDAIAAQQBzQP/AS4TAAGPB/8Bgg4AAb8D/wGOIQABAwHJB/8B2wEJDAABAwHSCP8B6QEZOAABugf/AUYTAAEFAdcH/wEuMwABogH/AfwKAAGvAf8B+AEVAUIB/QH/AUIJAAEVAfYBIQ0AAUUBzQEEIwABDgIsASYBARkAAQkBXAGlAcoB2AHiAekB8wHyAfMB4wHi' +
 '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' +
 'CP8BjAEBEQAD/wHcFgABDAH8CP8B3BcAAY8H/wGCCwABSwH+Av8B6AEPJgABDAHjB/8BvwEDDgABAgFsAfwI/wH+Ae0BRAECGQABAgFLAecF/wG/AQkNAAG6B/8BRhMAAQUB1wf/AS4zAAGiAf8B/AQAAQEBBgFsAfcB/wHtARkEAAEaAfYB/wHLAQ8FAAEMAdEB6gEIDgABSAb/AeUBDx0AAVQC/wHcAQcPAAFkAfwF/wHQARUTAAEJAbQB/gT/Af0BfRMAAY4F/wG4EAABygX/Aa0NAAENAb4G/wHyAQQUAAEHAT4BggHYMf8B/AG0AXUBQQEXMwABAgE0AYgB9g3/AeUBkgEjAgABCwE/AYUB4xP/AfoB3QHlAfsG/wHMAZoBhwHrAf8B7wGWARQIAAEgAYcE/wHsAcMB+iD/AfUB2wGyAYwByxD/AdoBvQGeAXUBMwEGWwABfQHtA/8B+QFYCwABBAE6AXIBpwHMAesD/wHIAQM6' +
 'AAEpB/8B1SkAAUsH/wG1JAAB4Qf/AQ4KAAETBP8BGScAAQYB1wf/AdQBAwoAASgH/wHeAQgWAAECAawH/wH+AYoBAhAAA/8B3BcAAW8H/wH9AUgXAAGPB/8BggsAAcED/wGMKAABkAf/AfoBGBAAAUEB6wr/AcgBZhYAAQQBdQHQBv8Bdg8AAboH/wFGEwABBQHXB/8BJjMAAaIB/wH+AaIDpAG3AeUB/wH7AYMBDgYAAT0B7gH/AfEBiwFNAU4BWwGeAe8B7AEsDwABSAf/AeIBFhwAAVQC/wHcAQcOAAFqBv8BnhYAAQIBdAX/Af0BdxIAAY4F/wG4EAABygX/Aa0PAAG0Bv8BlBgAAScBhwHDAe0o/wH4AdYBtAF8ATE8AAFcAb0B+Q3/Aa4BQQEHAwABOwGgAd4d/wGpAawB0wH/AfsBggEpCAABEAGMAd4P/wH0AdwByQHjFf8BtQFjAXcBngHMAe4R/wHxAcYBgQFSAUkBMQEQ' +
 'UQABBgFRAewE/wHMASIGAAEPAS0BRgFyAaAB4wj/Af0BWjsAASkH/wHVKQABSwf/AbUkAAHhB/8BDgoAAYUD/wG6KQABVQj/AUYKAAEoB/8B3gEIFwABBwHgCP8BvwEoDwAD/wHcFwABEgHxBv8B0wEBFwABjwf/AYIKAAEqA/8B+gEGKAABCAH3B/8BuREAAQ8BsAv/AewBggE8ARAPAAEeAUMBnAf/Ac8BMRAAAboH/wFGEwABBQHXJv8BmBQAAXwGwwHBAaoBaAEICQABCgGJAcYB5ALzAewBzQGHAQYQAAFICP8B6QEdGwABVAL/AdwBBw0AAUUG/wGLGQABYAH7Bf8BbBEAAY4F/wG4EAABygX/Aa0PAAEdAfMF/wHuAQgZAAEDAQgBOgGbAeoB9AH8Hf8B/AH2AfAB1wGGAT0BBwEFAQE/AAECAREBkQHuAf0L/wH8Ae8BYgEPAQEBAAEBAQUBLgG/AfYN/wH+Df8B/AG6AV8B' +
 '3gH8AfsBsAERAQIHAAEEAVcB3wH5Df8B/QH3AYkBOgFrAbkB8AH1AfsQ/wH+AfoB1gFvARUBKAF2Ac0B8AH2AfwP/wH+AfsB9wH1Ad4BsgF1AUwBEQEPAQwBCQEFAQJEAAEFATQB6gH+A/8B+wGQAQUBCAENARABPgF5AbUB9QH3AfsB/gr/AfsBWDwAASkH/wHVKQABSwf/AbUkAAHhB/8BDgkAAQYB2wP/AVIqAAHXB/8B3gEDCQABKAf/Ad4BCBgAASsB+Aj/AfsB0gFZASACEwEhCQAD/wHcGAABVAX/AfwBIhgAAY8H/wGCCQABAQGmA/8BnCoAAYIH/wH4AScRAAEBATcB4AH+Cv8B/AH4AdYBgAFQARgBEAUOARABGQFXAaAB6wH5Af0F/wH+Ae8BZwEDEQABugf/AUYTAAEFAdcm/wGTFAABAgYDAQIOAAEDAQYCCAEHAQQSAAFICf8B5wESGgABVAL/AdwBBwwAAQ8B8gX/' +
 'AasbAAFyAf4F/wFAEAABjgX/AbgQAAHKBf8BrRAAAWQG/wFPHgABGgE2AV4BnQHVFv8B7QHBAY4BVAE3AR8BCCIAAR8FKgErHwABDQFIAb8N/wHuAa4BNQQAARsBWQHYC/8B9AHCAfcN/wH0AZ8BRQG2Af8B9wG+ATAIAAECASoBiwH8D/8B4wHEAYgBTwExAVYBkQHREf8B+gHZAbMBYgEcARkBMgFQAYwByAHxFP8B+AHrAd4BzgHDAbcBjAFqAV0BKQEmPQABMAHLAf4E/wHzAcABsQHIAdsB7QH+EP8B/QFSPQABKQf/AdUpAAFLB/8BtSQAAeEH/wEOCQABRwP/AesBASoAAWcH/wH8AT0JAAEoB/8B3gEIGQABOwH4Df8BagkAA/8B3BgAAQkB4QT/AbUBAhgAAY8H/wGCCQABBQHwA/8BOCoAASMI/wGNEwABBwFXAdgP/wH5BfIB/Ar/AeQBWAEPEwABugf/AUYTAAEFAdcm' +
 '/wGTQgABSAr/AeIBEhkAAVQC/wHcAQcLAAEIAdIF/wHhAQ8cAAGeBf8B6gELDwABjgX/AbgQAAHKBf8BrRAAARsB8wX/AbIkAAEdAUEBZgFuAZQBmAewAa8BkgGRAW4BZgFFAR4fAAEJAS0BTAFlAYwBpgG5AeMB7Qz/AeIB0gG7AZMBcQFbAUIBJAEBFgABNAGgAfoN/wHLAWMBFwQAAT4BowHvCv8BxQGtAbEB4wz/AfsBdAE/AaMB+QH/AbgBSQEBCQABUgGrAeER/wHNAZUBaAFRAWYBeAGcAboB1QHoD/8B5AG4AY8BagFRAUEBSAFfAXABegGMAakB0QHmGP8B9wHiAckBugGqAZMBhwJrAVMBTwFFAjIBJwIVAQ8jAAEWARcBOwFEAVsBZAGtHf8B8AFDPgABKQf/AdUpAAFLB/8BtSQAAeEH/wEOCAABAwHbA/8BYisAAQgB8gf/Ab4JAAEoB/8B3gEIGgABJgHZDP8BaQkA' +
 'A/8B3BkAAVYD/wH4ASEZAAGPB/8BggkAAXsD/wHJLAABmwj/ARQVAAFSAbMB9Rr/AeMBpwFBFgABugf/AUYTAAEFAdcm/wGTQgABSAP/AfYH/wHoASIYAAFUAv8B3AEHCwABYAH9BP8B/gEzHQABBgHcBf8Buw8AAY4F/wG4EAABygX/Aa0QAAEEAeQF/wHqAQFQAAEDAREBHgFSAZUB6AL+Gv8B/gH/AdoBjgFSAR0BEgEFEgABCAGSAewN/wH8AaABJAEHAwABBQF6AeEB/Qn/AfoBjAFjAcoB7gv/AfYBiAEkAaEB7AH+AeIBXQERCQABAQE6AaIB4wH0Ev8D/hf/Bf4B2AHJAa0BkQGhAacB3gH9H/8I/gH/AeEBxwLIAccBlQWRAYcBWAlaAWICgwGjAawBvwHWAecB/QT+IP8B6QEkPwABJgHwBu4BxykAAUYB8QbuAakkAAHSBu4B8wENCAABKAHpAu4B4wEYLAABbAHvBu4B' +
 '8gEyCAABJgH1Bu4B0AEIGwABBAGIAe8K/wFmCQAB9gLuAc4aAAHKAv8BiRoAAYUG7gHwAXkIAAEGAd8C7gHtAUAsAAEbAecG7gHvAX0XAAEFAVcBxwHpAfcR/wH9Ae8B4QGZATEBARgAAa4G7gHyAUITAAEEAckl7gHvAYklAAEFBAgBARcAAUgD/wFCAfkH/wH7AS0XAAFUAv8B3AEHCgABCgH6Bf8Bph8AAUcF/wH9AUoOAAGOBf8BuBAAAcoF/wGtEQABzAX/Ae0BDE0AAQIBRwGaAdkB6QH8JP8B/AHrAdoBqQFbAQIRAAEOAVoB7A3/AfoB2gF8AQYDAAEIATQBugr/AfYB1QGJAUoBwQv/AfMBygGRAeUC/wHqAaABHgoAAQcBHQFCAZwB66D/AcUBDkAAAQMHFQESKQABBgEWBhUBDyQAARMGFQEWAQEIAAEGAxUBEy0AAQMIFQEJCAABAwEWBhUBEwEBHQABFgFTAbEB/gX/' +
 'AcUBUwEMCQABFgIVARIaAAFHAv8BERoAAQwHFQELCAABAwQVAQQsAAEBARMHFQEPGgABDwEgATwBdAGbAc0B8wj/AdsBwwGTAVoBJwEWAQUbAAEPBhUBFgEGFAABEiYVAQwlAAGbA94B1wEaFwABSAP/AQABQQH6B/8B8gEoFgABVAL/AdwBBwoAAYEG/wErIAABuQX/AeAOAAGOBf8BuBAAAcoF/wGtEQABqAX/Ae0BDEkAARYBXAGXAcsB+wb/AaUBtQHlJv8B2AGjAWoBLRAAAWAB1Q7/AfYBqQFRBAABJgGGAe0K/wH2AacBggFxAbgM/wH8AcQBwgL/AbwBZwEODAABHAFGAXYBpQHMAfeZ/wF6/wAiAAEIAhgBCysAAQEBGAERigABDAMYARmOAAGLBP8BJRcAAUgD/wIAATYB7gf/AfYBMRUAAVQC/wHcAQcKAAHlBf8BqCEAAUMG/wFZDQABjgX/AbgQAAHKBf8BrREAAcwF' +
 '/wHqAQRFAAEYATYBhAHcOP8B9QGXAT8BHwEFDQABYgHbD/8B+QF/ASkBBQMAAWcB2QH8C/8BogFHAZcB4AH9EP8BrgE+ARcPAAEfAVIBiQG+AdEB3AHpAfaP/wHhATb/AP8AcwABYgT/AVQXAAFIA/8DAAE1AfEH/wH9ATAUAAFUAv8B3AEHCQABUwX/AfsBMiIAAeIF/wHEAQMMAAGOBf8BuBAAAcoF/wGtEAABBwHlBf8BwkIAAQMBGAF1Ad8B8QH8Bf8B/gH8C/8B/gH9AfwB+wH6AeoBwgGiAYoBaANSASQDGgE5AlIBZgGKAaMBwQL7AfwB/Q//AfQB5gGjATUBAwECCgABCQFWAfkP/wH5AecBdwEMAQIBAAEGASMBtAH+Cv8B/gLwAf4R/wH+AfEB1QFqAQ0BAwEBDgABBAEJAQ4BFAEZAUIBWwGLAbUBwgH8AfoC+wL8Av5j/wH+Af0b/wGjAQ7/AP8AdAABTwH+A/8BaxcA' +
 'AUgD/wQAASkB8gf/AfUBKBMAAVQC/wHcAQcJAAHGBf8B7wELIgABWAX/AfwBCgwAAY4F/wG4EAABygX/Aa0QAAEfAfUF/wFtPwABDQFXAakB2gb/Ad8BuQKrAa0B0AH7Bv8B5AG4AYQBXwFIATIBMQE0AUMBRgFpAXIBdwGcA54EoAGfAZ4BnwF4AXMBVgFHASkBKwEaATIBVQF/AcMB9w//AfABvwGEAToKAAELAWcB6hD/AfwBxQF7ARkCAAEgAXAB4iH/Af4B1wGrAXQBOQEJFwABCQESAiYBQAFCAloBcwGFAZABswG0AdkB3AHxOf8B5QreAd0N/wH3At4BtwGsAYIBmgGxAd0B+Rj/AegBSf8A/wB2AAFCAf0D/wGVFwABSAP/BQABMQHuB/8B8wEuEgABVAL/AdwBBwgAARMB7AX/Aa0jAAEaAfQF/wF0DAABjgX/AbgQAAHKBf8BrRAAAXQF/wH7AQ47AAEFASoBYAG4Bf8B' +
 'zQGYAYoBfAGOAdAF/wHyAdQBwQGNAWoBVwEzAUQBbAGWAbYB2gz/Au8M/wHgAbYBhgFTATMBSQF7AbgB4g//AfcBqAFZASsBBwcAAQEBewHgEv8BxgFkASYCAAFRAcAB9CT/AesBxwGrAYwBfAJ9AXwBlgKrAc8B2QHaCv8B7QLZAdoBwQKrAaoBogF6AnkCdwF2AXcBwS3/AewB0wG9AZsBcwFPASYBChkAAQcBGAEmAT0BXQGOAcob/wH4AZsBAv8A/wB3AAEyAfwD/wGcFwABSAP/BgABNwHvB/8B/AFEEQABVAL/AdwBBwgAASgB/AX/AVAjAAEIAeIF/wHcDAABjgX/AbgQAAHKBf8BrQ8AARMB/AX/AbYBAjcAAQEBCAEkAYcB8AH6BP8B+wGqAW4BrwHxAfkB/gH/AfsB9QHtAbIBYwEXAQkBBQEAAYkB6wLsAe4B8AHPAcEBxwHBAZECjgF6AVEBTQFKARgBDQIMAgkBDAEL' +
 'ATUBSAF4AZwBvwHtAfIB9QH6Af4E/wH8AfgB9gGxAW8BRAGVAfYB/g3/Af4B+gH0AbYBVAEQAQcBAQQAAQcBaQH1Ev8B+QHoAXkBFwEJAQ0BfgHsAfsu/wH+AfsB/AH+Af0BxAGcAYQBUgFRAXY4/wH7AfUB6wGYAVYBDwEQAREBFQFEAVkBgwGEAbcCuwHcEfMB7wG8AdoC8wH2AfgB+gH9Cv8B/AH4AfUB/Q7/Af0B2QEgAQH/AP8AeAABKgH7A/8ByRcAAUgD/wcAASsB8gj/AU0QAAFUAv8B3AEHCAABYQb/AQskAAG9Bf8B8wEWCwABjgX/AbgQAAHKBf8BrQ4AAQEBqQb/ATg3AAFPAbEB3wj/AfkB/QP/AecBnAFfATUBGgcAAQYBDgELBAABKQFrAVYBRQFkAX4BlQG/AcIB3AHRAb4BpgGKAV8BQwEoBAABjgGXAVkBHQEUASsBPwFfAZsBzAH7Bv8B7gHfAfgS/wH6AdsB' +
 'tgFuAScEAAEOAV4B4RP/AfsB3AGrAUwBDAExAY4B9yz/AfsB7AHwAfoB7AH4Av8B+gLuAf00/wH1AacBVAEsAQ8BJQFbAZcBwwHbAfEn/wHyAdQBqgGQAWsBbAGDAbwB0QH3Df8B5AFHAQL/AP8AegABKgH7A/8ByhcAAUgD/wgAASoB3wf/AfoBTQ8AAVQC/wHcAQcIAAGzBf8B7wEHJAABewX/AfkBLQsAAY4F/wG4EAABygX/Aa0NAAEBAZsG/wF8NAABGAFUAaYB/Ar/AfwB0gGtAX8BRgERCQABBQEYATEBPgFMAV8BaAGJAZABlgG4AbYBtwG4AbcBtQKzAocBhgH0Af8B0gG/Ae8D/wLhAegD/wHsAbkBhQFcATIBEwEAAR8BTAGGAbIB1QH+Gv8B8QGxAXUBTgEpAgABTgG2Af0U/wH9Ab4BbgE+AWIBogHiRf8B4AHHAZQBhAGCAaEB7AP/AfMBuQGrAbwBygH9EP8B2gGn' +
 'AYIBUgFIAWoBmAHSAfse/wH0AdIBtQGrAZ0BrAGoAYYBmwGHAXgBgAFqAXEBXgF2AY0BsQHTAfcQ/wHaAW4BAf8A/wB8AAEqAfsD/wHKFwABSAP/CQABHAHdCP8BUA4AAVQC/wHcAQcIAAHcBf8B1wEEJAABVgb/AT8LAAGOBf8BuBAAAcoF/wGtDAABDAGbBv8BtgEDMAABAwETAUwBzgH+A/8B8QHdAZ8B/AHxAegB5AG3AYEBQQEgAVgBfgGYAbIB2QGpAWMBFwEcATUBXQGOAccB8gL9A/4T/wH+Dv8B/gH9AfEBvQFrATEBFwENAQIBOgGOAdYB6wH5GP8C/gH8AcYBegEuASIBjgH6Ff8C/gHMAW4BTgHBQ/8C/gT9Bf8D/g//AfcByAGSAbkB5gH9Av4g/wH3AfIByAHrBv0F/hT/Af4B6wFkAQL/AP8AfgABKgH7A/8ByhcAAUgD/woAARoB6Aj/AU4NAAFUAv8B3AEHCAAG' +
 '/wHUAQQkAAE2Bv8BXQsAAY4F/wG4EAABygX/Aa0KAAEOAVcB8QX/AfwBqAEELwABBwFmAc8B8AT/AbEBPQEXAR0BMgFlAYgBsgHVAd4B6QHOAYoBRwFQAW0BmQHHAdYB4wHxAfwy/wHyAeIB1AGNATwBAAEOASQBUAGpAe8b/wH0AeAB9xn/Af4B96r/AdIBPwEL/wD/AIAAASoB+wP/AcoXAAFIA/8LAAEZAeMH/wH6AU0MAAFUAv8B3AEHCAAG/wHAAQIkAAE2Bv8BcwsAAY4F/wG4EAABygX/Ab0HMgE+AXYBtwHmBv8B9gFMAQItAAEXAWsBsgH8A/8B5gGzAYsBdQF9AaABzgHqAf8B8AHPAdQBvgGxAbIBtgHZCf8B9gHjAcQBtwGgAYoBfQF1AlwBSws7AVMBXAFeAXsBfAKhAcQB1AHoF/8B/AHHAY4BUgEOAQABJAFhAZoB1mf/AfIBuwG9Ae9x/wHuAZYBN/8A/wCDAAEq' +
 'AfsD/wHMFwABSAP/DAABHAHbCP8BXQsAAVQC/wHcAQcIAAb/AcABAiQAATYG/wFzCwABjgX/AbgQAAHKFP8B+wHAAWoBBysAAQEBGgFOAcQG/wH4Av8B+wH2AfUB/gHfAeIB1gHuBv8B/gHzAegB2QHMAZ4BeQFZATABAyEAATEBYwGOAbgB1AHlAfAU/wHRAXgBKAEPAQABFgFtAcIB5AH81P8B6QHHAVL/AP8AhgABKwH7A/8BnhcAAUgD/w0AARsB5Qj/AXUKAAFUAv8B3AEHCAAG/wHKAQMkAAE2Bv8BawsAAY4F/wG4EAAByhH/AfkBfQEtAQErAAEBAQUBWwHVAfIF/wH+Av0B2wGkAbsB4AL6Af4D/wH+Af0B/AHiAbMBfQFBARoBFQEPAQcrAAEEAQ0BEwEfAVQBoAHZAfwB/QH+D/8B+gHtAcQBWQIBAQwBFwFuAc0B/QH+kv8D/jb/Af4B/QH4AZABNAEPAQH/AP8AhwAB' +
 'QAH9A/8BlBcAAUgD/w4AARkB2wf/Af4BfgkAAVQC/wHcAQcIAAHdBf8B1wEFJAABQwb/AUMLAAGOBf8BuBAAAcoF/wH+BPsB/AH+Bv8B+AFoKgABBwFeAbMB6wX/AdkBpAGlAbYBygHQAeoF/wHYAagBhwFeAT4BKAENOgABDgEpAVMBcwGwAecQ/wH6AcEBhgE0AgABFgFFAYIB0HX/AacBtAH0GP8B7wHdAekB/jL/AfUBugGFAU0BJ4kAAQgBnwGcAaABROQAAY8BnAGdAXH/ABUAAUUB/QP/AXMXAAFIA/8PAAEKAcUH/wH+AXYIAAFUAv8B3AEHCAABtAX/AecBBiQAAX0F/wH6AS8LAAGOBf8BuBAAAcoF/wGrAwABAgETAT8BiQf/AWAmAAEPAT0BnQH7Av8B+gHbAc4BuQGSAY0BvQP/Ae4B3QHGAawBhgFPARtIAAENAVQBkgHFAd4B/A7/AfABiwE/ARYCAAEOAWcBtgHf' +
 'Cf8B83z/AfIB8QndAdwB4gHxAfIm/wHtAdkByAG3AXwBUgEUjgABfgL/AZzkAAFGAf0B/wHPAQT/ABUAAVkE/wFbFwABSAP/EAABCQHMCP8BdAcAAVQC/wHcAQcIAAFuBf8B/QEMJAABswX/AfQBGgsAAY4F/wG4EAABygX/Aa0HAAElAegG/wEsIQABAwEJASUBpQHzAf0B/wH6AZsBhwGUAdQB8QHwAfIB1QGpAXsBPAEMAQoBBwEDTwABAwEHAQwBSwGiAesB9gH8C/8B/AH3AcYBUgEKAQUBAQEHARUBawHcAfYB/AT/AawBkAGEAZMBwAHwA/EB+Gn/Af0B+gH1AfIB0AGkAYABRgEjAQ4CCwoHAQgCCwIOAToBRwFtAYABkAG5AcwB8gHxAvQB9QP4AfkH/AP4AfUB9AHzAfIByAGxAYABVAEvAQ0BCgEHAQORAAERAfQB/wGh5QAB2gH/AdgBCP8AFgABgwT/ASoXAAFIA/8R' +
 'AAENAdcI/wF9AQEFAAFUAv8B3AEHCAABKQH+Bf8BQiMAAQYB4AX/AegMAAGOBf8BuBAAAcoF/wGtCAABHQH0Bf8BywEBHgABNgGNAcgB6gT/AfoB0gGYAXEBSwE5AScBFgEFXQABGQE6AWsBrwHwDP8B9gHQAZIBMwMAARkBOwF9AdMF/wH3AdoBxAGZAWkBOgGIQf8B9AHIAaEB1AH7IP8B6AGeAW4BQAEsARQhAAENAQ8BEQEiAiMBKAc3ASICIwEUAQ8BBYYAAR4BKAEpAQcRAAE9AXkBZuUAASUBewFzAQ//ABcAAZwD/wH5ASAXAAFIA/8SAAEMAcgH/wH9AXoFAAFUAv8B3AEHCAABFQHuBf8BoiMAARgB8QX/AXQMAAGOBf8BuBAAAcoF/wGtCQABRgH8Bf8BgR0AAbAB3QHNAbUBngF/AWABNQEKawABKwFnAagBzgH7C/8B7QGdAVgBJQMAAQ8BVQGYAcgB9TX/AesD7AHf' +
 'AtEB0gG3AbYBtAGbAZoBfAFuAUYBYAFYAVkBfQHDHv8B1gGvAYQBQgEFqgABFgGNAZITAAEHAv8B/QEIDAABSQSNAYsBigGLBI0BQAsAAQwBhwuNAYgBDw8AAREBjwGNAXITAAFqAY0BjAELCAABkgGNARgRAAEQAVoBowO2AXsBNScAAQ8BWQGfArYBtwGXAVQBCxQAARkBjAGNAW0TAAFSAY0BjhUAARkEjQGLAooEjQFoHgABUwGNAWcVAAFAAY8KjQFmDwABNQF8AbECtgG1AX0BOiEAAUkBjgaNAY4BZgEtFQABSQKNATkTAAGSAY0BOQ4AAVoBjQGJAQ4HAAEDAYMBjwEmDwABAgFRAZABtwK2AagBagEeKAABvgP/AfMBGhcAAUgD/xMAAQkBxwj/AZAEAAFUAv8B3AEHCAABAQHPBf8B8AEIIgABPwX/AfsBDwwAAY4F/wG4EAABygX/Aa0KAAGfBf8B9AEeHAABAQICAQFz' +
 'AAECAQMBOwGbAeEB8AH8CP8B/gH9Ae0BkQErAREBBQEAAQEBAwE+AZ4B4gHwAfsM/wH3AZEBhQHQAv8B+gH2AfAB6QjiAeYC6gHiAeMCqQF6AXMBbQE+AjwBHwEDAwQEAwECAgEBBQEJAQ8BFwEiAVIBhgHNAfkB/AH9HP8B9AHoAasBTAELAQIBAa0AASkC/xMAAUgC/wGKDQABhQv/AXQLAAEWAfUL/wH2ARsPAAGmAv8B8AEYEgABwQL/AbYBAwcAAv8BKw8AAQIBWwH4Bv8B/gHDARMkAAE2Af0G/wH+AfUBNxMAAW4D/wEUEgABlQL/FQABLQv/Ab4eAAGXAf8BuxUAAXQL/wG6DQABBAGcCP8BvAEIHwABhQn/AfsBcgEBEwAB4AL/AbgTAAL/AWcOAAGjAv8BsAEBBgABBQHtAf8BRA4AAR4B2wH+B/8BXCcAAeAD/wHrARIXAAFIA/8UAAELAdYI/wGfAQMCAAFUAv8B3AEH' +
 'CQABWAX/AfkBLiIAAcMF/wHCAQMMAAGOBf8BuBAAAcoF/wGtCgABCAHcBf8BypcAAQEBFgEsAWcBwAH9Cv8B7QHWAakBUQEEAgABAQEXASoBaQGrAfYP/wH2Ae4B4wHWAcwBogGBAVUBKQMAAQECCRAAAQcBMAFWAXABmAHBAdMB2wHnAfYg/wHxAZABOQEeAQayAAEpAv8TAAGIAf8B/gEyDQABhQH/AfcBzgjQAV4LAAENAZUDnAGaAd0B/wHfAZoDnAGWAREOAAEZAfYD/wFsEgABwQL/Af4BYwcAAv8BKw8AAaIB/QL/AeYBmQGbAacB9AL/AeoBIiIAAQ4B9wL/AcsBegFnAYABzQL/AfgBHxIAAeYD/wGnEgABlQL/FQABLQL/Ac4I0AGaHgABlwH/AbsVAAF0Af8B/AHSCNABlw0AAXAC/wH7AaQBbAFqAZkB9gL/AbkfAAGFAf8B6wWcAcoD/wFmEgABWAT/ARQSAAL/AWcO' +
 'AAGjA/8BbAYAAQUB7QH/AUQOAAHTAv8B3wGNAWcBeAHBA/8BUyYABP8B4gEJFwABSAP/FQABCwGxCP8BpAIAAVQC/wHcAQcJAAECAeQF/wGRIQABMgb/AWANAAGOBf8BuBAAAcoF/wGtCwABSgb/AWacAAE3AWsBowHUC/8B1wGrAX8BVAEvAQ0CAAEbAVEBfgGpAdQB/BT/AeUB5AHCAcMBwgGmBqABpQHEAsMB1wHmAe0n/wHiAaYBZAEpbQABK0kAASkC/xMAAcQB/wHQDgABhQH/AdIbAAGlAf8BqhQAAWYB/gH/AdsB/wHqAQMRAAHBA/8B/QE2BgAC/wErDgABTwH+Af8B3gFIBAABBAF4Af4B/wHUAQEhAAGXAf8B9gFPBQABVwH3Af8BvQEBEAABXAH/AfwB4wH/Ae0BEREAAZUC/xUAAS0C/ygAAZcB/wG7FQABdAH/AfABBBUAAQsB9QH/AcgBFQQAAQoBqwL/AUEeAAGF' +
 'Af8BzAYAASAB7AH/AcYBARAAAQMBxgH/AfYB8AH/Aa0SAAL/AWcOAAGjA/8B+wEnBQABBQHtAf8BRA0AAUMB/wH+AXkFAAEtAewB/wHlAQkkAAErBP8B2hgAAUgD/xcAAagI/wGWAQABVAL/AdwBBwoAAY0F/wH7AREgAAGZBf8B2g4AAY4F/wG4EAABygX/Aa0MAAGSBf8B8QETnwABCQFQAaoB2AHsAf4L/wHlAbcBhwFPASwBIAEVAQQBHQFkAZIB0gHcAecB8yb/AfMB6wHvAe4B5wHlAf4W/wHsAdYBhgEkGgABCgETARcCIwEuATABLwFnDGUBZgEvAjABKAEjASQBFgEXAQwBCzMAARMBLwGJAfgBn0kAASkC/xIAAQQC/wE+DgABhQH/AdMbAAGmAf8BrBQAAeMB/wHJAUsC/wFWEQABwQH/AccB9AH/AdsBBgUAAv8BKw0AAQEB9QH/AeoBEAcAAVkC/wF0IQABxwH/AdoB' +
 'AwUAAQEBvAH/AecBCw8AAQMBxwH/AecBPQL/AVwRAAGVAv8VAAEtAv8oAAGXAf8BuxUAAXQB/wHwAQoVAAEpAfsB/wFpBgABIQH7Af8BkR4AAYUB/wHNBwABmAH/AewBAhAAARgB/AH/AYABtgH/Ae0BFBEAAv8BZw4AAaMB/wHLAfIB/wHeAQYEAAEFAe0B/wFEDQABjgH/AeoBEAYAAXIB/wH5AR0kAAFZBP8BnRgAAUgD/xgAAbQI/wGYAVYC/wHcAQcKAAEVAfkF/wGNHwABKQX/Af4BUg4AAY4F/wG4EAABygX/Aa0MAAEOAesF/wG/AQKhAAEFARIBIQFnAbkB/wL+Cv8B/gH2AfAB5gHXAacBdQEtAQoBEAEXAR4BRQFeAY8BwwHEAf4D/QX+A/0B/gP/Cv4D/wHnAaMBlAHKA/QB7wH+Cv8B/gj/Af4B5gGNASgBEgEDFAABAQECAQEBMQFwAZwBwgHgAecB7QHwAfcB+BT/' +
 'AfsC+ALvAekB6AHhAd8BugGmAXQBaQE5ASkDAgMBIAABAQECARwBdwHSAe0B/QH/AdsBDEkAASkC/xIAAQ8BWgFRAQYOAAGFAf8B0xsAAaYB/wGsEwABWQH/Af0BRQEEAfEB/wG8EQABwQH/AagBQgH8Af8BrgECBAAC/wErDQABVwH/Af4BTQgAAQEBHgEgARohAAHGAf8B8AEYBgABEgEgAR4BAg8AARoB/AH/AX0BAAHBAf8B8xEAAZUC/xUAAS0C/ygAAZcB/wG7FQABdAH/AfABChUAAR4B+gH/AaYBAQUAAQIBHwEgARMeAAGFAf8BzQcAAagB/wHrAQIQAAGqAf8B8AEJASoC/wFkEQAC/wFnDgABowH/Aa4BSQH9Af8BoQQAAQUB7QH/AUQNAAF1Af8B/AEsBgABCgEgAR8BBCQAAYgE/wFvGAABSAP/GAABBgG0B/8B/gHsAv8B3AEHCwABYQH+BP8B+QEaHQABBgHOBf8B' +
 'xg8AAY4F/wG4EAABygX/Aa0NAAEzAfgF/wFQpgABAQEtAVABggHAAfMQ/wHaAbUBWQcAAQoBCQFEAVgBeAGSAaABqwGqAZoBzQP/AeMG5AHeAdIB5AH9DP8B0wGeAYYBiAGzAbYBswGMAYQBywHxBP8B3gGaAVQBJRUAAQ8BTQGAAagBxQHqL/8B8gHpAdEBxAG0AZoBkgFvAWQBRwEqARwVAAEPATcBagGTAbsB6gX/AZcBDEoAASkC/yQAAYUB/wHSGwABpgH/AawSAAECAbsB/wH1AQ8BAAFxAv8BKBAAAcEB/wGqAQEBlgH/Af4BXAQAAv8BKw0AAZ8B/wH1AQkZAAEaBR8BHQ0AAUoC/wHuAZUBRwEEFgABrgH/AfABBgEAAWMB/wH+AUkQAAGVAv8VAAEtAv8oAAGXAf8BuxUAAXQB/wHwAQQWAAHBAv8ByAFvASclAAGFAf8BzAYAAUIB/AH/AbkBAQ8AARoB9gH/AakBAQEA' +
 'AcMB/wHtEQAC/wFnDgABowH/Aa8BAAGPAv8BZQMAAQUB7QH/AUQNAAEVAfcB/wH5AaMBUAENKgABAQG2BP8BMxgAAUgD/xoAAagK/wHcAQcLAAEIAdsF/wHSAQgcAAF/Bf8B8AEdDwABjgX/AbgQAAHKBf8BrQ0AAQEBlQX/AfgBH6sAARsBZgGiAcgB5QH8Df8B/AG5AqcBpQHZAdcB/B7/AfEB3gHPAaEBWgEIAQABAQEWASwBQQF2AbMB7AL/AfoB2QG4AWoBFxQAARMBLgFZAZ8B6EP/AdYBywGmAZwBdwF4AUUGRgFdAXYBjwGrAdYB/Aj/AfgBvgExTAABKQL/JAABhQH/AfgB1gbXAdkBaBIAAaYB/wGsEgABFwH+Af8BgAIAARQB8AH/AasBAQ8AAcEB/wGqAgABywH/Af4BLAMAAv8BKwwAAQEBtQH/Ac4EAAEQAUcGRgFADQAB1wX/AfUOAAF7AfQE/wHEAXEBMgEGEQAB' +
 'HgH4Af8BpwEBAQABCAH1Af8BtxAAAZUC/xUAAS0C/wHWB9cBqh8AAZcB/wG7FQABdAH/Af0B2AfXAXoOAAEGAcEE/wHxAZ4BUAEhIQABhQH/Ae4EpwGoAe4C/wHhATgQAAFlAv8BOAIAAVsC/wFTEAAC/wFnDgABowH/Aa8BAAEHAdMB/wH0ASMCAAEFAe0B/wFEDgABTAHqBP8B1wGEATwBDCYAAQQBzAT/GQABSAP/GwABrwn/AdwBBwwAARcB8wX/AYEbAAFNAf4E/wH+AWAQAAGOBf8BuBAAAcoF/wGtDwAB1wX/AbyuAAEDAQoBDgE/AYMByAH0AfgB+xr/AfwB+Qf2AfUC8wHWAbsBoQGDAVIBPAEUARMBEQEQAS8BWwGXAdAB8QH1AfoB/gH8AfcB6AGjAU8BDAEHEgABAQEGAQ0BZwHUAfQB+l//AfkBsQEQAQNNAAEpAv8kAAGFCv8BfBIAAaYB/wGsEgABrAH/AfQBDQMA' +
 'AbUB/wHtARIPAAHBAf8BqgIAASIC/wHXAwAC/wErDAABAQG1Af8BugQAATkH/wHoDQAB0AX8Ae0OAAEBARYBkwHxAfoD/wH7AekBTgECDwABZAL/ATcDAAF/Av8BHw8AAZUC/xUAAS0K/wHKHwABlwH/AbsVAAF0Cv8BkQ8AAQUBOwHPAfcB/AP/AfgBvwEWHwABhQr/AdQBEhAAAeoB/wHFAwABCQH8Af8BtBAAAv8BZw4AAaMB/wGvAgABGwH6Af8B3gEEAQABBQHtAf8BRA8AAQ8BeAHrAfkB/gL/Af0B9AF8AQQkAAEIAe4D/wHaGQABSAP/GwABBQGeCP8B3AEHDQABXgb/AWgZAAE/Af4E/wH+AYgRAAGOBf8BuBAAAcoF/wGtDwABPQH+Bf8BdbMAAQQBHQEyAU8BdQGwAdwU/wHLAYcBYwFIASMBBwIIARcCNgEvASQBSwFQAWQBgAGdAa8BxAHNAd0B8Ab/AdkBkwFkATgB' +
 'GBUAAQkBYQGvAdor/wHrAbwBowGnAc8B5zH/AfwBgQEgUAABKQL/JAABhQH/AekBeQZ9AX4BPBIAAaYB/wGsEQABGQHzAf8B1gFWAlUBVAGFAv8BbA8AAcEB/wGqAwABUQH8Af8BngEBAQAC/wErDAABAQG2Af8B4QQAATAB2gTZAfMB/wHoDQABLwU6ATYRAAEGASwBTwGjAfIC/wH+AZIPAAHrAf8B5wFPA1UBawH7Af8BqA8AAZUC/xUAAS0C/wF5B30BYx8AAZcB/wG7FQABdAH/AfcBggd9AUcSAAEXAToBcAG/A/8B7QE0HgABhQH/AeUFfQF8AakC/wHVAQcOAAFZAv8BkgFUAlUBUgG0Av8BIw8AAv8BZw4AAaMB/wGvAwABWgL/AZUBAAEFAe0B/wFEEQABAwElAUoBkAHkA/8BtwEHIwABHAT/AbIZAAFIA/8dAAGJB/8B3AEHDgABdQX/Af0BdRcAAVMB9QX/AaESAAGO' +
 'Bf8BuBAAAcoF/wGtEAABcQX/AfYBHboAASEBTgFzAZQBrAG7AdMB6QH7H/8B8AHfAcQBrQGQAVoBLxgAATMBaQG7Gf8B8gHmAdABzQHbE/8B+AHOAa0BrAGtAa8BuwHRAegq/wHZAYMBBVIAASkC/yQAAYUB/wHTGwABpgH/AawRAAFfCv8B7gEHDgABwQH/AaoEAAGpAv8BUAEAAv8BKw0AAZcB/wH2ARUJAAGxAf8B6CoAAVEB4gH/AfgBHw0AAVwK/wHqAQkOAAGVAv8VAAEtAv8oAAGXAf8BuxUAAXQB/wHwAQgeAAEWAZEB/QH/AbcBAR0AAYUB/wHMBwABPQH1Af8Bpg4AAbwK/wGqAQEOAAL/AWcOAAGjAf8BrwQAAaMC/wFWAQUB7QH/AUQWAAE8AcoC/wE4IwABYQT/AYoZAAFIA/8eAAGJBv8B3AEHDwABigH7Bf8BkwEKEwABBgF9Bv8BlwEFEgABjgX/AbgQAAHKBf8B' +
 'rRAAAQoB1wX/AeMBDL0AAgEBAwEEAgUBOAFFAXQBhQGuAa8B3QLlAeoK7AHmAuUBugGuAYgBdgFQAToCBAEDAQIBARcAAQoBGgGEAeoB/RL/Af4B9QHtAecBwAGMAWkBSAEZARsBUwGNAdgB/kP/AfgB2AFKAQNUAAEpAv8kAAGFAf8B0xsAAaYB/wGsEQAB7AH/AfgG8gH0Af8B/gFODgABwQH/AaoEAAEGAdUB/wH1AR8C/wErDQABTgH/Af4BXQgAAQsB5gH/AeggAAEWAfUB/wFRBwABQQL/ASkMAAEBAcEB/wH8B/IB/gH/AW0OAAGVAv8VAAEtAv8oAAGXAf8BuxUAAXQB/wHwAQoVAAF/AfoB/wgAAdAB/wHkAQIdAAGFAf8BzQcAAQIBwQH/AeANAAEYAv8B8wbyAfgB/wHsARAOAAL/AWcOAAGjAf8BrwQAAQ0B3QH/AfABHgHtAf8BRAwAAQ0B4QH8AZ0HAAEJAfwB/wGS' +
 'IwABuQT/AVsZAAFIA/8fAAGPAf4E/wHcAQcQAAFsAfkF/wHlATABAw8AAQMBJAHbBf8B+gF8AQETAAGOBf8BuBAAAcoF/wGtEQABHgH5Bf8BvQEDywABCAkLAQwjAAE+AZ8B3wH9Ev8B+wGtAWoBNwFoAZUBugHQAd0B5QHzAfQB/kX/AfwBlgEoAQRWAAEpAv8kAAGFAf8B0xsAAaYB/wGsEAABVwH/Af4BZwYaARYB+wH/AbsOAAHBAf8BqgUAAScC/wHNAv8BKw4AAeQB/wH0ASYHAAGwAv8B6CAAAQ8B6wH/AbgHAAEhAv8BKQwAARgC/wF+ARgFGgEbAc0B/wHqAQcNAAGVAv8VAAEtAv8oAAGXAf8BuxUAAXQB/wHwAQoVAAFaAv8BNQcAAZYB/wHbAQEdAAGFAf8BzQcAAQIBwgH/AeENAAGwAf8B7wEmBhoBOwL/AWYOAAL/AWcOAAGjAf8BrwUAASYB9QH/AdYB8QH/AUQM' +
 'AAEGAdgB/wHcAQgHAAHyAf8BfiIAAQYB8AT/ASMZAAFIA/8gAAGKBP8B3AEHEQABLgHjBf8B/AHLATANAAE4AccB+wX/Ae0BOhUAAY4F/wG4EAABygX/Aa0SAAFyBv8BzgEQ9AABAwFGAZYB4hH/AfgBvwGFAWMBYAFtAaUB1xP/AfMC6AHTA8cByAGuAaYUpwGoAYQBggFiAXsBhAHzFf8BwQFtARJZAAEpAv8kAAGFAf8B0hsAAaYB/wGsEAABuAH/AfYBDgcAAXUC/wEpDQABwQH/AaoGAAFdBP8BKw4AATsB/gH/AfEBZAEIAwABNgG4A/8B6CAAAQIBuAH/Af0BigEbBAABLQHPAf8B9AEaDAABtQH/AfIBEAcAAXEB/wH9AUQNAAGVAv8VAAEtAv8oAAGXAf8BuRUAAXQB/wHwAQIVAAEdAf0B/wHmAVEFAAFdAf4B/wGtAQEdAAGFAf8BywYAAQsBdgH8Af8BoAwAARcB8QH/' +
 'Ab4BAgcAAcgB/wHuAQcNAAL/AWcOAAGjAf8BrwYAAW4E/wFEDQABgQL/AakBMAQAARUBoAL/ATkiAAEjAfcD/wHvGgABSAP/IQABhwP/AdwBBxIAAQIBjgH6Bv8B2AGGAU0BJAEEAwABCAEpAU0BhgHSB/8BiwELFgABjgX/AbgQAAHKBf8BrRMAAakG/wH1AYsBQwEXARkBG+wAARIBMQGUEf8B8wHdAa4BWQEpAXYB0gz/AfQB6gHgAdUBxgGeAW8BZAE0ASYBAAEIAQ8BFAEcAiABIwEsASsELAEiAiABHQIVARMICQETARYBIAEpAWYBnwHrFP8B/gHlAaEBIlwAASkK/wGYGwABhQv/AXURAAGmAf8BrA8AARoC/wGRCAABHwH1Af8BpwEBDAABwQH/AaoHAAG0A/8BKw8AAYAB+wP/AdoBzAH6Av8B+gHuAf8B6CEAARAB6wP/AeACzQHfA/8BmQwAARkB8gH/AbUBAQcAAQcB' +
 '/AH/AbkNAAGVCv8BOgwAAS0L/wG/HgABlwr/ASkMAAF0C/8Buw0AAXAB/gP/AdECzQH4Av8B+AE5HgABhQv/AesBDQwAAWQC/wE4CAABbgH/Af4BSg0AAv8BZw4AAaMB/wGvBwABrgP/AUQOAAHRA/8B8wLNAdsD/wHIAQciAAFFAf4D/wGlGgABSAP/IgABjAH8Af8B3AEHFAABHQHEAfkV/wHxAbcBFRgAAY4F/wG4EAABygX/Aa0TAAEHAcYK/wGE6QABAQFCAcEB7AH+EP8BugFzAXgBtAHhAfAB/gj/Af4B/wG9AY4BUwEfARkBEQEJAQEBAAEkAVQBcwGmAdYB3wHlAesB7gH0AvcB+gb/AfgC9wH1Au4B7QjlAe0B7wH3F/8BrQE2AQ1eAAEpCv8BlxsAAYUL/wF0EQABpgH/AawPAAGvAf8B9QEWCQABywH/Ae0BCgwAAcEB/wGqBwABDgHdAv8BKxAAATYB4Qb/AesBNAGt' +
 'Af8B6CIAARsB0gj/AXIBBQwAAWwC/wE+CQABgAL/AS8MAAGVCv8BOgwAAS0L/wG9HgABlwr/ASkMAAF0C/8Bug0AAQEBUAH8B/8B6AEqHwABhQn/Af4B2wEhDQAB9wH/AcwJAAEIAfkB/wG8DQAC/wFnDgABowH/Aa8HAAEPAe0C/wFEDgABCgGjAf0H/wGmAQojAAGSBP8BTxoAAUgD/yIAAQEBXgH/AdwBBxUAAQIBHgGNEv8B5gFmARYaAAGOBf8BuBAAAcoF/wGtFAABBwGMCf8Bg+YAARwBbAGwAe4U/wHyCf8B5wG1AYsBXwFCARQCAAEIATsBXAGNAa0BxwHlOf8B/AGsAVoBFmEAAREKbAFAGwABOAtsATERAAFGAWwBSQ4AAQUBYQFsAVsBAwkAASICbgEaDAABUgFsAUgIAAEvAW0BbAESEQABAwFEAXIBlAGTAXoBTgECAQABSQFsAWIkAAE0AWIBjAKTAX8BVQETDgAB' +
 'VQFsAWcKAAEXAWsBbQEwDAABPwlsAW4BGAwAARMLbAFQHgABQApsAREMAAExAW0KbAFPDwABCgFMAXMBlAKTAW8BPAEBIAABOAFtB2wBWgExDgABFgJsATQKAAFNAWwBbQ0AAXABbAEsDgABRQFsAUoIAAEvAW0BbgEdEAABJgFgAYUCkwGJAWIBJSUAAVcDbAFqARQaAAEeAW0BbAFvJAABYgHkAQgYAAEIAUEBdgGpAeII/wH6AcwBnAFnATIdAAE8BWwBThAAAVUFbAFJFgABNAGXAe0F/wHaAUriAAEJAS4BbQHNA/8B7wH0Fv8B/gHpAc8BuAF+AUABAQIAARQBKwFCAXIBqQHoPf8B6QG/AWYBA/8A/wDaAAEbAQEeAAELASsDKgEpWgABEAIqASsBC98AAQEBBAEJAUcBuAHvAfoD/wG3Ab0B9QH8EP8B/gH6AfcB2QGYAU8BEAEMAQgBBwEIATcBcwHEAe4B8wH5Af48/wH8' +
 'AfkBogE1AQsBAv8A/wD/AP8AQAABHQFgAagB0gH4B/8B/hD/AfMBrgF+AUcBJgEIAQABJwFPAYcBsgHJAeUB+0H/AbwBZQE1AQb/AP8A/wD/AD4AAQoBIwFCAWYBpQHrGP8B3QG8AZYBVQEjARkBPgFTAXkBswHXRP8B6AG/AZcBTP8A/wD/AP8AKwABAwMGAQsBBwEGAQIGAAEEAQYBCQEMAREBFQErAWcBngHYAfkB+wH9Ff8B+gHxAecBqAFlARsBPwF3AasB8wH5AfsB/QT/Af4B9wHxAewB6QHuAfw3/wH4AfEB6AG3AWABGwEFAQL/AP8A/wD/ACUAAR4BOAFfAXoBkwGYAcUBxAHOAtQB1QHiAdgB1AHMAcQBugGlAcUCxAHPAdQB3AHkAfEB/Br/AcwBjQGdAbYByQHaAekB/An/AcIBdwE7ASICEQE9AZMB8TL/AdIBugGPAWQBOgEoARYBA/8A/wD/AP8AJAABIgFoAZQB' +
 'xAHoQv8B5gG9AZQBXwFEATsBUQFvAZUBwwHiCv8B6wHaAcgBrgGlAosBbwJmAVwBQAxBAVMJZgFnAUsDQQEzARsBGv8A/wD/AP8ALQABUjr/AfwB9gHxAesB4wHfAtUBsQGZAX4BVQFeAY8BrgHYCf8B9AHrAeIB1wGgAXMBSQEr/wD/AP8A/wBYAAEGATIBkgGpAaABkgG3AdEs/wH9Ac0BrAGQAWIBUQEmASIBGgFPAXsBkwG6AdgB4AHpAfAB9gr/AdEBjQFfASkBGwESAQn/AP8A/wD/AGYAAQ4BIAE3AVIBagGCAZ0BvQHoHP8B8AHLAa0BoQGQAXcBYQFjAWsBigGYAbYBzwHoDf8B0AGwAYMBWgE9ARz/AP8A/wD/AHgAASkBUQGAAaoBygHXAeQB8ib/AfIB4wHPAbsBkQFPASP/AP8A/wD/AIMAAQMBBwELAQ8BEwFDAWgBjwG/AfQB9wH5AvsC/Q//Af4B/QH7AfoB+AH3' +
 'AdEBpgF3ATsBEwEPAQsBBP8A/wD/AP8AkQABAgERAigBQAFCAVUBVwFkCYMBfQFYAVcBRwE+ASsBHQEP/wD/AP8AygA='
};
const logoRatio=pharmacyLogo.width/pharmacyLogo.height,logoMaxHeight=76;
const logoCaches=new WeakMap();let logoAlpha=null;
function isPharmacySignature(value){
 return String(value||'').trim().replace(/\s+/g,' ').toLocaleLowerCase('fr-FR')==='pharmacie du sable noir';
}
function logoCanvas(ctx,ink){
 const doc=ctx.canvas.ownerDocument,key=doc||ctx.canvas.constructor;
 if(!key)return null;
 let cache=logoCaches.get(key);
 if(!cache){cache=new Map();logoCaches.set(key,cache);}
 const colorKey=ink.toUpperCase();if(cache.has(colorKey))return cache.get(colorKey);
 try{
   let c;
   if(doc)c=doc.createElement('canvas');
   else if(typeof OffscreenCanvas!=='undefined')c=new OffscreenCanvas(pharmacyLogo.width,pharmacyLogo.height);
   else c=new ctx.canvas.constructor(pharmacyLogo.width,pharmacyLogo.height);
   c.width=pharmacyLogo.width;c.height=pharmacyLogo.height;
   const p=c.getContext('2d');if(!p)return null;
   if(!logoAlpha){
     const bytes=atob(pharmacyLogo.runs),alpha=new Uint8Array(c.width*c.height);let offset=0;
     for(let i=0;i<bytes.length;i+=2){const count=bytes.charCodeAt(i);alpha.fill(bytes.charCodeAt(i+1),offset,offset+count);offset+=count;}
     if(offset!==alpha.length)return null;logoAlpha=alpha;
   }
   const pixels=p.createImageData(c.width,c.height),rgba=pixels.data;
   const red=parseInt(colorKey.slice(1,3),16),green=parseInt(colorKey.slice(3,5),16),blue=parseInt(colorKey.slice(5,7),16);
   for(let i=0;i<logoAlpha.length;i++){const o=4*i;rgba[o]=red;rgba[o+1]=green;rgba[o+2]=blue;rgba[o+3]=logoAlpha[i];}
   p.putImageData(pixels,0,0);
   if(cache.size>=6)cache.delete(cache.keys().next().value);
   cache.set(colorKey,c);return c;
 }catch{return null;} // Unavailable canvas: keep the original readable text.
}
function drawSignature(ctx,value,x,y,w,h,ink,align='left'){
 if(isPharmacySignature(value)){
   const mask=logoCanvas(ctx,ink);
   if(mask){
     const height=Math.min(logoMaxHeight,h,w/logoRatio),width=height*logoRatio;
     const xx=align==='right'?x+w-width:align==='center'?x+(w-width)/2:x;
     ctx.drawImage(mask,xx,y+(h-height)/2,width,height);return;
   }
 }
 block(ctx,value,x,y,w,h,{size:36,min:21,color:ink,align,v:'center',weight:700});
}

const layers=['backdrop','product','copy','price','footer'];
function mix(a,b,t){
 const val=i=>Math.round(parseInt(a.slice(i,i+2),16)*(1-t)+parseInt(b.slice(i,i+2),16)*t).toString(16).padStart(2,'0');
 return '#'+[1,3,5].map(val).join('');
}
// Separate the ink and background of each real text zone. Swatches use the
// same colour stops as the renderer, so a change of theme or palette is immediate.
function zoneBackgrounds(input){
 const ad=upgradePalette(input),bg=ad.bg,ac=ad.accent,ote=ad.theme==='ote2',sableLight=!ote&&textColor(bg)!=='#FFFFFF';
 return {
  backgroundTextColor:[ote?bg:mix(bg,'#FFFFFF',.16)],
  priceTextColor:[mix(ac,'#FFFFFF',ote?.25:.28),mix(ac,'#FFFFFF',ote?.08:.2)],
  textColor:ad.mainBg?[ad.mainBg,ad.mainBg]:ote?['#FFFCF6',mix(bg,'#FFFFFF',.91)]:[sableLight?mix(bg,'#FFFFFF',.18):mix(bg,'#17282B',.18),sableLight?mix(bg,'#FFFFFF',.40):mix(bg,'#14222B',.63)]
 };
}
function resolvedTextColors(input){
 const ad=upgradePalette(input),ote=ad.theme==='ote2',sableLight=!ote&&textColor(ad.bg)!=='#FFFFFF';
 const zones=zoneBackgrounds(ad);
 return {textColor:ad.textColor||(ad.mainBg?textColor(ad.mainBg):ote||sableLight?'#20252D':'#FFFFFF'),priceTextColor:ad.priceTextColor||textColor(zones.priceTextColor[1]),backgroundTextColor:ad.backgroundTextColor||textColor(zones.backgroundTextColor[0])};
}
function textZonePreviews(input){
 const backgrounds=zoneBackgrounds(input),colors=resolvedTextColors(input);
 return Object.fromEntries(Object.entries(backgrounds).map(([key,stops])=>{
 const ink=colors[key];const background=stops.every(c=>c===stops[0])?stops[0]:'linear-gradient(120deg, '+stops.join(', ')+')';
 return [key,{background,ink,base:stops[0],lowContrast:Math.min(...stops.map(color=>contrast(color,ink)))<3}];
 }));
}
function gradient(ctx,a,b,x0=0,y0=0,x1=1920,y1=1080){const g=ctx.createLinearGradient(x0,y0,x1,y1);g.addColorStop(0,a);g.addColorStop(1,b);return g;}
function ring(ctx,x,y,r,stroke,width=4){ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}
function spark(ctx,x,y,r,fill){ctx.beginPath();ctx.moveTo(x,y-r);ctx.quadraticCurveTo(x+r*.16,y-r*.16,x+r,y);ctx.quadraticCurveTo(x+r*.16,y+r*.16,x,y+r);ctx.quadraticCurveTo(x-r*.16,y+r*.16,x-r,y);ctx.quadraticCurveTo(x-r*.16,y-r*.16,x,y-r);ctx.closePath();ctx.fillStyle=fill;ctx.fill();}
function priceGlyph(ctx,value,x,y,w,h,ink){
 const text=String(value||'—').trim();const m=text.match(/^(\d{1,5})\s*(?:[,.€]\s*(\d{1,2}))?\s*€?$/);
 if(!m){block(ctx,text,x+12,y,w-24,h,{size:Math.min(180,h*.82),min:30,color:ink,align:'center',v:'center'});return;}
 const euros=m[1],cents=(m[2]||'00').padEnd(2,'0');let big=Math.min(270,h*.96),small=big*.43;
 function metrics(){font(ctx,big,900);const e=ctx.measureText(euros).width;font(ctx,small,800);const r=Math.max(ctx.measureText('€').width,ctx.measureText(cents).width);return [e,r,e+r+big*.035];}
 let [e,r,total]=metrics();while(total>w-50&&big>28){big-=3;small=big*.43;[e,r,total]=metrics();}
 const left=x+(w-total)/2,top=y+(h-big*1.04)/2;
 ctx.fillStyle=ink;ctx.textBaseline='top';ctx.textAlign='left';font(ctx,big,900);ctx.fillText(euros,left,top);font(ctx,small,800);ctx.fillText('€',left+e+big*.035,top+big*.055);ctx.fillText(cents,left+e+big*.035,top+big*.51);
}
function drawOldPrice(ctx,value,x,y,w,h,ink){
 if(!value)return;const str=String(value);let size=62;font(ctx,size,700);
 while(ctx.measureText(str).width>w-26&&size>23){size-=2;font(ctx,size,700);}
 const width=ctx.measureText(str).width,xx=x+(w-width)/2;
 ctx.fillStyle=ink;ctx.textAlign='left';ctx.textBaseline='top';ctx.fillText(str,xx,y+(h-size)/2);
 ctx.strokeStyle=ink;ctx.lineWidth=Math.max(4,size*.075);ctx.beginPath();ctx.moveTo(xx-7,y+h*.54);ctx.lineTo(xx+width+7,y+h*.47);ctx.stroke();
}
const cropCache=new WeakMap();
function visibleBounds(ctx,img,iw,ih){
 if(cropCache.has(img))return cropCache.get(img);
 let bounds=[0,0,iw,ih];
 try{
   const ratio=Math.min(1,384/Math.max(iw,ih)),w=Math.max(1,Math.round(iw*ratio)),h=Math.max(1,Math.round(ih*ratio));
   let c;
   if(ctx.canvas.ownerDocument){c=ctx.canvas.ownerDocument.createElement('canvas');c.width=w;c.height=h;}
   else if(typeof OffscreenCanvas!=='undefined')c=new OffscreenCanvas(w,h);
   else c=new ctx.canvas.constructor(w,h);
   const p=c.getContext('2d',{willReadFrequently:true});p.drawImage(img,0,0,w,h);
   const data=p.getImageData(0,0,w,h).data;
   let l=w,t=h,r=-1,b=-1,transparent=0;
   for(let y=0;y<h;y++)for(let x=0;x<w;x++){
     const a=data[(y*w+x)*4+3];if(a<16)transparent++;
     else if(a>35){l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);}
   }
   if(transparent>w*h*.035&&r>l&&b>t){
     const pad=4;const x=Math.max(0,Math.floor((l-pad)*iw/w)),y=Math.max(0,Math.floor((t-pad)*ih/h)),right=Math.min(iw,Math.ceil((r+pad+1)*iw/w)),bottom=Math.min(ih,Math.ceil((b+pad+1)*ih/h));bounds=[x,y,right-x,bottom-y];
   }
 }catch{} // Cross-origin / unavailable pixel access: retain the full original image.
 cropCache.set(img,bounds);return bounds;
}
// Coordinates are in the same 1920 × 1080 reference space in all renderers.
function imageGeometry(ctx,input,img){
 if(!img||!templates[input.template]?.image)return null;
 const iw=img.naturalWidth||img.width,ih=img.naturalHeight||img.height;
 if(!iw||!ih)return null;
 const stage=imageStage,ote=input.theme==='ote2',crop=visibleBounds(ctx,img,iw,ih),t=normalizeImageTransform(input.imageTransform);
 const scale=Math.min((stage.w-(ote?178:95))/crop[2],(stage.h-(ote?189:105))/crop[3])*t.scale;
 return {stage,crop,cx:stage.x+stage.w/2+t.x*stage.w/100,cy:stage.y+stage.h/2+t.y*stage.h/100,w:crop[2]*scale,h:crop[3]*scale,angle:t.rotation*Math.PI/180,transform:t};
}
function promotionHeading(input){
 const raw=String(input.fields?.hook||'').trim();
 if(!['price','crossed','bundle','reduction'].includes(input.template))return {text:raw,automatic:false};
 const hook=raw.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ');
 // Old imports keep their month and schedule in the source fields; only
 // their visual badge changes. An intentional free-text hook remains usable.
 const month=/^(?:mois de )?(?:janv(?:ier)?|fevr(?:ier)?|mars|avr(?:il)?|mai|juin|juil(?:let)?|aout|sept(?:embre)?|oct(?:obre)?|nov(?:embre)?|dec(?:embre)?)\.?(?:\s*\d{4})?$/i.test(hook);
 const generic=/^(?:(?:les|nos) )?(?:offres?|promos?|promotions?|stars?) du (?:mois|moment)$/.test(hook);
 const automatic=!hook||month||generic;
 return {text:automatic?(input.theme==='ote2'?'Nos stars du mois':'Nos stars du moment'):raw,automatic};
}
function render(ctx,input,img=null,{placeholders=false,layer='all',collectOrnament=null,productLayers=null}={}){
 input=upgradePalette(input);const theme=themes[input.theme]||themes.sable,ote=theme.style==='bold';
 const template=Object.hasOwn(templates,input.template)?input.template:'price';
 const bg=input.bg,ac=input.accent,sableLight=!ote&&textColor(bg)!=='#FFFFFF',inks=resolvedTextColors(input),fg=inks.textColor,f={...(input.fields||{})};
 if(placeholders){for(const field of templates[template].fields)if(field.required&&!f[field.id])f[field.id]=field.placeholder.replace(/^Ex\. /,'');}
 const W=ctx.canvas.width,H=ctx.canvas.height;ctx.save();try{ctx.scale(W/1920,H/1080);
 const hasImage=!!(img||productLayers?.some(l=>l.image))&&templates[template].image,hasPrice=['price','crossed','bundle','reduction'].includes(template);
 const zoneBg=zoneBackgrounds(input),inkBase=ote?mix(bg,'#14222B',.30):zoneBackgrounds({...input,mainBg:null}).textColor[1],light=zoneBg.priceTextColor[1],priceInk=inks.priceTextColor;
 const brandCandidate=ote?mix(bg,'#10151D',.16):sableLight?mix(ac,'#10151D',.38):mix(ac,'#FFFFFF',.53);
 const brandInk=input.textColor||(input.mainBg?fg:((ote||sableLight)&&textColor(brandCandidate)!=='#FFFFFF'?fg:brandCandidate));
 const layout=hasImage?{x:875,w:965,align:'left'}:{x:172,w:1576,align:'center'};
 const {x,w,align}=layout;
 const stage=imageStage;
 const doLayer=name=>layer==='all'||layer===name;
 // Static/print renders paint ornaments directly. Motion renders extract each
 // ornament into its own transparent sprite, leaving the layout unchanged.
 const ornament=(x,y,r,paint,kind='spark')=>{
   if(collectOrnament)collectOrnament({x,y,r,paint,kind});
   else paint(ctx,x,y);
 };
 const star=(x,y,r,fill)=>ornament(x,y,r,(c,a,b)=>spark(c,a,b,r,fill));
 if(doLayer('backdrop')){
   // The colour picker remains the principal colour; shaded gradients create depth.
   ctx.fillStyle=gradient(ctx,...zoneBg.textColor);
   ctx.fillRect(0,0,1920,1080);
   if(ote){
     // Curved, colour-blocked paper-cut composition, sunny stage and playful accents.
     ctx.fillStyle=gradient(ctx,mix(bg,'#FFFFFF',.08),mix(bg,'#171922',.18),0,0,770,1080);
     ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(hasImage?670:110,0);
     ctx.bezierCurveTo(hasImage?930:245,280,hasImage?650:35,610,hasImage?790:130,930);
     ctx.lineTo(0,930);ctx.closePath();ctx.fill();
     circle(ctx,1880,-16,206,bg);circle(ctx,1935,-28,152,ac);
     circle(ctx,20,913,182,ac);ring(ctx,20,913,149,mix(bg,'#FFFFFF',.30),5);
     star(hasImage?814:110,hasImage?153:140,34,bg);star(hasImage?53:1785,hasImage?695:820,24,ac);
     if(hasImage){
       // A floating oval-like spotlight rather than a boxed photo frame.
       circle(ctx,433,486,390,mix(bg,'#241816',.25));
       circle(ctx,418,469,385,ac);circle(ctx,418,469,353,'#FCFAF3');circle(ctx,418,469,319,'#FFFFFF');
       ring(ctx,418,469,375,mix(ac,'#FFFFFF',.58),6);
       ornament(124,155,64,(c,a,b)=>{c.save();c.translate(a,b);c.rotate(-.30);round(c,-60,-12,120,24,12,'#FFF5D7');c.restore();},'streak');
       star(741,766,43,ac);
     }
   }else{
     // Editorial but not static-looking: a sculptural stage, fine lines and warm accents.
     circle(ctx,1850,58,450,mix(inkBase,bg,.68));
     ornament(1850,58,398,(c,a,b)=>{ring(c,a,b,338,mix(bg,ac,.36),4);ring(c,a,b,392,mix(bg,'#FFFFFF',.26),3);
       c.save();c.strokeStyle=mix(bg,ac,.70);c.lineWidth=7;c.lineCap='round';c.beginPath();c.arc(a,b,392,1.9,2.38);c.stroke();c.restore();
     },'orbit');
     // Small accents occupy the margins, away from the copy and price digits.
     star(hasImage?842:105,hasImage?135:178,19,mix(ac,'#FFFFFF',.32));
     star(1815,104,15,mix(bg,ac,.68));
     ornament(1812,898,27,(c,a,b)=>{ring(c,a,b,15,mix(bg,ac,.52),3);circle(c,a+12,b-13,5,ac);},'halo');
     ctx.fillStyle=mix(bg,'#FFFFFF',.22);ctx.fillRect(72,73,1776,2);
     ornament(159,76.5,87,(c,a,b)=>{c.fillStyle=ac;c.fillRect(a-87,b-3.5,174,7);},'line');
     if(hasImage){
       round(ctx,stage.x+12,stage.y+18,stage.w,stage.h,68,mix(inkBase,'#0C1114',.35));
       round(ctx,stage.x,stage.y,stage.w,stage.h,68,'#F6EDE0');
       round(ctx,stage.x+19,stage.y+19,stage.w-38,stage.h-38,55,'#FFFFFF');
       ornament(stage.x+84,stage.y+39.5,49,(c,a,b)=>round(c,a-49,b-4.5,98,9,4,ac),'line');
       star(stage.x+stage.w-20,stage.y+45,24,mix(ac,'#FFFFFF',.28));
       ornament(stage.x+26,stage.y+stage.h-28,26,(c,a,b)=>{ring(c,a,b,15,mix(bg,ac,.60),3);circle(c,a+13,b-13,4,ac);},'halo');
       ornament(stage.x+stage.w-73,stage.y+stage.h-32,48,(c,a,b)=>round(c,a-43,b-3.5,86,7,3,ac),'streak');
     }else{
       ornament(130,916,274,(c,a,b)=>{ring(c,a,b,269,mix(bg,'#FFFFFF',.22),3);ring(c,a,b,216,mix(bg,ac,.34),4);},'orbit');
     }
   }
   // Footer separator stays fixed in the print and on-screen versions.
   ctx.fillStyle=ote?mix(bg,'#FFFFFF',.70):mix(bg,'#FFFFFF',.24);ctx.fillRect(76,932,1768,2);
 }
 if(doLayer('product')&&hasImage){
   const entries=productLayers?.length?productLayers:[{image:img}];
   for(const entry of entries){
    const picture=entry.image,g=entry.frame?productLayerGeometry(ctx,picture,entry.frame):imageGeometry(ctx,input,picture);
    if(!g)continue;
    ctx.save();try{
     if(entry.frame?.shadow){ctx.shadowColor='rgba(20,25,35,.30)';ctx.shadowBlur=15;ctx.shadowOffsetX=7;ctx.shadowOffsetY=12;}
     ctx.translate(g.cx,g.cy);ctx.rotate(g.angle);ctx.drawImage(picture,...g.crop,-g.w/2,-g.h/2,g.w,g.h);
    }finally{ctx.restore();}
   }
 }
 if(doLayer('copy')){
   if(hasPrice){
     let top=119;
     const heading=promotionHeading(input);
     if(heading.text){
       // A single, larger thematic headline. Keep a comfortable gap to
       // the brand and do not alter the product or price layout.
       const size=heading.automatic?64:40;
       font(ctx,heading.automatic?64:42,800);
       const pillW=Math.min(w,Math.max(260,ctx.measureText(heading.text).width+(heading.automatic?96:74))),pillX=align==='center'?x+(w-pillW)/2:x;
       const pillY=heading.automatic?30:top,pillH=heading.automatic?112:70;
       round(ctx,pillX,pillY,pillW,pillH,ote?(heading.automatic?42:35):16,zoneBg.backgroundTextColor[0]);
       block(ctx,heading.text,pillX+24,pillY+6,pillW-48,pillH-12,{size,min:24,color:inks.backgroundTextColor,align:'center',v:'center',weight:800});
       top+=91;
     }
     if(f.brand){block(ctx,f.brand.toLocaleUpperCase('fr-FR'),x,top,w,76,{size:58,min:25,color:brandInk,align,v:'center',weight:800});top+=82;}
     // Large product copy occupies a predictable zone, independently of price length.
     block(ctx,displayProduct(f),x,top,w,466-top,{size:hasImage?93:122,min:31,color:fg,align,v:'center',weight:800,line:1.04});
     if(template==='reduction'&&f.message)block(ctx,f.message,x,802,w,108,{size:46,min:23,color:fg,align,v:'center',weight:500});
   }else if(template==='headline'){
     block(ctx,f.title,x,155,w,f.subtitle?475:685,{size:174,min:45,color:fg,align:'center',v:'center',weight:900,line:1.03});
     if(f.subtitle){if(ote)round(ctx,882,661,156,10,5,ac);else ornament(960,666,80,(c,a,b)=>round(c,a-78,b-5,156,10,5,ac),'underline');block(ctx,f.subtitle,x+42,707,w-84,167,{size:66,min:28,color:fg,align:'center',v:'center',weight:500});}
   }else if(template==='multi'){
     block(ctx,f.title,x,110,w,183,{size:hasImage?98:115,min:36,color:fg,align,v:'center',weight:800,line:1.04});
     if(hasImage){
       let y=315;
       for(let n=1;n<=2;n++){
         if(ote)round(ctx,x,y+12,10,220,5,ac);else ornament(x+5,y+122,112,(c,a,b)=>round(c,a-5,b-110,10,220,5,light),'vertical');
         block(ctx,f['section'+n],x+34,y,w-34,84,{size:56,min:27,color:brandInk,weight:800});
         block(ctx,f['message'+n],x+34,y+89,w-34,172,{size:42,min:25,color:fg,weight:400});
         y+=287;
       }
     }else{
       const col=(w-42)/2;
       for(let n=1;n<=2;n++){
         const xx=x+(n-1)*(col+42);round(ctx,xx,324,col,558,ote?44:25,ote?mix(bg,'#FFFFFF',.89):mix(bg,'#FFFFFF',.10));
         if(ote)round(ctx,xx+40,363,105,10,5,ac);else ornament(xx+92.5,368,55,(c,a,b)=>round(c,a-52.5,b-5,105,10,5,ac),'underline');
         block(ctx,f['section'+n],xx+40,405,col-80,154,{size:65,min:28,color:fg,weight:800});
         block(ctx,f['message'+n],xx+40,579,col-80,257,{size:49,min:26,color:fg,weight:400});
       }
     }
   }else{
      const heading=template==='productMessage'?displayProduct(f):f.title;
     let top=135;
     if(template==='productMessage'&&f.brand){block(ctx,f.brand.toLocaleUpperCase('fr-FR'),x,top,w,80,{size:56,min:26,color:brandInk,align,v:'center',weight:800});top+=86;}
     block(ctx,heading,x,top,w,474-top,{size:hasImage?98:137,min:36,color:fg,align,v:'center',weight:900,line:1.04});
     if(ote)round(ctx,align==='center'?x+(w-142)/2:x,492,142,10,5,ac);else ornament(align==='center'?x+w/2:x+71,497,73,(c,a,b)=>round(c,a-71,b-5,142,10,5,ac),'underline');
     block(ctx,f.message,x,537,w,355,{size:hasImage?57:70,min:27,color:fg,align,v:'center',weight:400});
   }
 }
 if(doLayer('price')&&hasPrice){
   const boxW=Math.min(w,hasImage?965:1050),bx=x+(w-boxW)/2,by=493,boxH=template==='reduction'&&f.message?288:397,rad=ote?95:36;
   const fill=gradient(ctx,...zoneBg.priceTextColor,bx,by,bx+boxW,by+boxH);
   // Keep prices fixed while the decorative stars move independently.
   round(ctx,bx+9,by+12,boxW,boxH,rad,ote?mix(bg,'#FFFFFF',.54):mix(bg,'#10151D',.39));
   round(ctx,bx,by,boxW,boxH,rad,fill);
   if(ote){star(bx+67,by+67,23,mix(bg,'#FFFFFF',.15));star(bx+boxW-65,by+boxH-62,26,mix(bg,'#FFFFFF',.15));}
   else{
     // Decorative glints remain in the corners, not on the numerals.
     ornament(bx+31,by+31,19,(c,a,b)=>spark(c,a,b,13,mix(light,priceInk,.45)));
     ornament(bx+boxW-31,by+boxH-31,19,(c,a,b)=>spark(c,a,b,13,mix(light,priceInk,.45)));
   }
   if(template==='crossed'){
     const oldW=Math.min(boxW*.7,410),ox=bx+(boxW-oldW)/2;
     round(ctx,ox,by+25,oldW,85,42,mix(light,'#FFFFFF',.32));
     drawOldPrice(ctx,f.oldPrice,ox,by+25,oldW,85,input.priceTextColor||textColor(mix(light,'#FFFFFF',.32)));
     priceGlyph(ctx,f.price,bx+20,by+108,boxW-40,boxH-128,priceInk);
   }else if(template==='bundle'){
     const divider=bx+boxW*.60;
     priceGlyph(ctx,f.price,bx+8,by+10,boxW*.60-14,boxH-20,priceInk);
     ctx.strokeStyle=mix(light,priceInk,.37);ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(divider,by+40);ctx.lineTo(divider,by+boxH-40);ctx.stroke();
     const qx=divider+25,qw=bx+boxW-28-qx;
     block(ctx,f.quantity,qx,by+32,qw,f.unitPrice?boxH*.53:boxH-64,{size:65,min:26,color:priceInk,align:'center',v:'center',weight:800});
     if(f.unitPrice)block(ctx,'L’unité : '+f.unitPrice,qx,by+boxH*.65,qw,boxH*.26,{size:44,min:23,color:priceInk,align:'center',v:'center',weight:600});
   }else if(template==='reduction'){
     block(ctx,f.discount,bx+28,by+24,boxW-56,boxH-48,{size:Math.min(174,boxH*.62),min:34,color:priceInk,align:'center',v:'center',weight:900});
   }else priceGlyph(ctx,f.price,bx+20,by+15,boxW-40,boxH-30,priceInk);
 }
 if(doLayer('footer')){
   if(hasImage&&input.photoCredit)block(ctx,input.photoCredit,stage.x,884,stage.w,42,{size:24,min:18,color:input.backgroundTextColor||(ote?textColor(bg):(sableLight?'#20252D':'#FFFFFF')),weight:500,align:'center',v:'center'});
   // Fixed and readable even when the product and ornaments are in motion.
   const sig=!!f.signature,logo=isPharmacySignature(f.signature),footer=footerNotes(f.notes),notes=!!footer.text;
   // The pharmacy name starts after Oté's bottom-left yellow circle
   // (rightmost edge x=202), and all price mentions stay at the far right.
   if(hasPrice){
     const left=ote?220:76,right=1844,available=right-left,gap=32;
     font(ctx,36,700);
     const preferred=logo?Math.ceil(logoRatio*logoMaxHeight):Math.ceil(ctx.measureText(f.signature).width)+12;
     const sw=sig?(notes?Math.min(available*.5,Math.max(300,preferred)):available):0;
     const noteLeft=left+(sig?sw+gap:0);
     if(notes)block(ctx,footer.text,noteLeft,955,right-noteLeft,86,{size:36,min:23,color:fg,weight:700,v:'center',align:'right',strikes:footer.strikes});
     if(sig)drawSignature(ctx,f.signature,left,955,sw,86,fg,'left');
   }else{
     const sw=logo?Math.ceil(logoRatio*logoMaxHeight):549;
     if(notes)block(ctx,footer.text,76,955,sig?1768-sw-49:1768,86,{size:36,min:23,color:fg,weight:700,v:'center',align:sig?'left':'center',strikes:footer.strikes});
     if(sig)drawSignature(ctx,f.signature,notes?1844-sw:76,955,notes?sw:1768,86,fg,'right');
   }
 }
 }finally{ctx.restore();}
}
function mountAnimated(container,input,img=null,{width=1920,height=1080,placeholders=false,productLayers=null}={}){
 const doc=container.ownerDocument,root=doc.createElement('div');root.className='animated-ad motion-enabled';
  root.setAttribute('role','img');root.setAttribute('aria-label',[promotionHeading(input).text,input.fields?.brand,input.fields?.product?displayProduct(input.fields):input.fields?.title,input.fields?.oldPrice?'Ancien prix : '+input.fields.oldPrice:'',input.fields?.price||input.fields?.discount,input.fields?.quantity,input.fields?.message,input.fields?.signature].filter(Boolean).join(' · ')||'Publicité');
 let index=0;
 for(const layer of layers){
   const canvas=doc.createElement('canvas');canvas.width=width;canvas.height=height;
   canvas.className='ad-layer ad-layer-'+layer;canvas.setAttribute('aria-hidden','true');
   const ctx=canvas.getContext('2d'),ornaments=[];
   render(ctx,input,img,{placeholders,layer,productLayers,collectOrnament:item=>ornaments.push(item)});
   if(layer==='product'&&productLayers?.length){
     canvas.style.transformOrigin=((imageStage.x+imageStage.w/2)/1920*100)+'% '+((imageStage.y+imageStage.h/2)/1080*100)+'%';
   }
   if(layer==='product'&&img&&!productLayers?.length){
     const g=imageGeometry(ctx,upgradePalette(input),img);
     if(g)canvas.style.transformOrigin=(g.cx/1920*100)+'% '+(g.cy/1080*100)+'%';
   }
   root.append(canvas);
   for(const {x,y,r,paint,kind} of ornaments){
     // A small padded sprite is much cheaper to composite than another full
     // slide canvas. Position it in the same reference space at any resolution.
     const size=2*Math.ceil(r+3),half=size/2,sprite=doc.createElement('canvas');
     sprite.width=Math.max(1,Math.round(size*width/1920));
     sprite.height=Math.max(1,Math.round(size*height/1080));
     sprite.className='ad-ornament ad-ornament-'+kind;
     sprite.setAttribute('aria-hidden','true');
     Object.assign(sprite.style,{left:((x-half)/1920*100)+'%',top:((y-half)/1080*100)+'%',width:(size/1920*100)+'%',height:(size/1080*100)+'%',animationDuration:(2.8+(index%4)*.43)+'s',animationDelay:(-(index%5)*.51)+'s',animationDirection:index++%2?'alternate-reverse':'alternate'});
     const sc=sprite.getContext('2d');sc.scale(sprite.width/size,sprite.height/size);paint(sc,half,half);
     root.append(sprite);
   }
 }
 container.replaceChildren(root);return root;
}
globalThis.SableAd={themes,templates,defaults,sanitize,render,upgradePalette,mountAnimated,normalizeImageTransform,normalizeVisualLayers,productLayerGeometry,imageStage,imageGeometry,resolvedTextColors,textZonePreviews,cleanNotes,footerNotes,parsePrice,formatPrice,unitPriceValues,unitMention,productWithBrand,displayProduct,quantityUnits,canonicalUnit,quantityParts,formatQuantity,validQuantity,labelHeadings,slideStyle};
})();
