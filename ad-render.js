/* Shared advertisement format and renderer: admin, player and export.
 * Visual identities are original layouts; all content fields are user-editable. */
(function(){
'use strict';
const themes={
 sable:{label:'Sable Noir',bg:'#344B59',accent:'#B4541E',style:'editorial',palettes:[['Ardoise','#344B59','#B4541E'],['Vert d’eau','#356C6A','#D9A638'],['Bleu','#3B6386','#D7A43B'],['Mauve','#69517C','#B4541E'],['Encre & citron','#202D33','#F3CB58'],['Lagon & crème','#145C5B','#F5DEAD'],['Prune & corail','#503D52','#F68C72']]},
 ote2:{label:'Oté Promo 2',bg:'#C34A15',accent:'#F2C34B',style:'bold',palettes:[['Orange soleil','#C34A15','#F2C34B'],['Rouge pop','#BE4432','#F3C54C'],['Bleu électrique','#3578A5','#F3C54C'],['Mauve pop','#745394','#F3C54C'],['Corail & citron','#E9473C','#FFDD48'],['Lagon & pêche','#007E81','#FFC59D'],['Framboise & rose','#AB2567','#FFB9D2']]}
};
const F=(id,label,placeholder,required=false,max=110,area=false)=>({id,label,placeholder,required,max,area});
const brand=F('brand','Marque','Ex. DAYLONG',false,55);
const product=F('product','Nom du produit','Ex. Solaire Kids SPF 50+',true,110);
const price=F('price','Prix de vente','Ex. 21€50',true,24);
const oldPrice=F('oldPrice','Ancien prix','Ex. 26€50',true,24);
const hook=F('hook','Accroche','Ex. Offre du mois',false,90);
const notes=F('notes','Mentions','Ex. soit 12,99€/L',false,180,true);
const title=F('title','Titre','Ex. Les offres du mois',true,110);
const message=F('message','Message','Saisissez votre texte',true,400,true);
const signature=F('signature','Signature / nom de la pharmacie','Pharmacie du Sable Noir',false,90);
const templates={
 price:{label:'Prix simple',image:true,fields:[brand,product,price,hook,notes,signature]},
 crossed:{label:'Prix barré',image:true,fields:[brand,product,oldPrice,price,hook,notes,signature]},
 bundle:{label:'Prix groupé',image:true,fields:[brand,product,F('quantity','Quantité / offre','Ex. Le lot de 2',true,55),F('unitPrice','Prix unitaire','Ex. 8€90',false,24),F('price','Prix du lot','Ex. 14€90',true,24),hook,notes,signature]},
 reduction:{label:'Prix réduit',image:true,fields:[brand,product,F('discount','Réduction / offre','Ex. −30 %',true,60),F('message','Message complémentaire','Ex. Sur une sélection',false,180,true),hook,notes,signature]},
 message:{label:'Message libre',image:true,fields:[title,message,notes,signature]},
 productMessage:{label:'Produit avec message',image:true,fields:[brand,product,message,notes,signature]},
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
function defaults(theme='sable',template='price'){
 const t=themes[theme]||themes.sable;return {theme,template,bg:t.bg,accent:t.accent,mainBg:null,textColor:null,priceTextColor:null,backgroundTextColor:null,fields:{signature:'Pharmacie du Sable Noir'},mediaId:null,productCode:'',photoCredit:'',imageTransform:normalizeImageTransform()};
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
 return {theme:input.theme,template:input.template,bg:color(input.bg,t.bg),accent:color(input.accent,t.accent),mainBg:input.mainBg,textColor:input.textColor,priceTextColor:input.priceTextColor,backgroundTextColor:input.backgroundTextColor,fields,mediaId:spec.image&&typeof input.mediaId==='string'&&input.mediaId?input.mediaId:null,productCode:typeof input.productCode==='string'&&/^\d{7,14}$/.test(input.productCode)?input.productCode:'',photoCredit:typeof input.photoCredit==='string'?input.photoCredit.slice(0,170):'',imageTransform:normalizeImageTransform(spec.image?input.imageTransform:undefined)};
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
  const match=part.match(/^prix\s*(?:\/\s*(?:l|kg)\b|au\s+(?:litre|kilo(?:gramme)?)\b)?\s*constat[ée]s?\s*[:–-]?\s*(.+)$/i);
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
const monthlyHeading='Nos stars du mois';
function hasMonthlyHeading(input){
 const hook=String(input.fields?.hook||'').trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 return ['price','crossed','bundle','reduction'].includes(input.template)&&(/\b(?:janv(?:ier)?|fevr(?:ier)?|mars|avr(?:il)?|mai|juin|juil(?:let)?|aout|sept(?:embre)?|oct(?:obre)?|nov(?:embre)?|dec(?:embre)?)\b/.test(hook)||/\bdu mois\b/.test(hook));
}
function render(ctx,input,img=null,{placeholders=false,layer='all',collectOrnament=null}={}){
 input=upgradePalette(input);const theme=themes[input.theme]||themes.sable,ote=theme.style==='bold';
 const template=Object.hasOwn(templates,input.template)?input.template:'price';
 const bg=input.bg,ac=input.accent,sableLight=!ote&&textColor(bg)!=='#FFFFFF',inks=resolvedTextColors(input),fg=inks.textColor,f={...(input.fields||{})};
 if(placeholders){for(const field of templates[template].fields)if(field.required&&!f[field.id])f[field.id]=field.placeholder.replace(/^Ex\. /,'');}
 const W=ctx.canvas.width,H=ctx.canvas.height;ctx.save();ctx.scale(W/1920,H/1080);
 const hasImage=!!img&&templates[template].image,hasPrice=['price','crossed','bundle','reduction'].includes(template);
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
     circle(ctx,1850,58,450,mix(inkBase,bg,.68));ring(ctx,1850,58,338,mix(bg,ac,.22),3);
     ring(ctx,1850,58,392,mix(bg,'#FFFFFF',.19),2);
     ctx.fillStyle=mix(bg,'#FFFFFF',.22);ctx.fillRect(72,73,1776,2);
     ornament(159,76.5,87,(c,a,b)=>{c.fillStyle=ac;c.fillRect(a-87,b-3.5,174,7);},'line');
     if(hasImage){
       round(ctx,stage.x+12,stage.y+18,stage.w,stage.h,68,mix(inkBase,'#0C1114',.35));
       round(ctx,stage.x,stage.y,stage.w,stage.h,68,'#F6EDE0');
       round(ctx,stage.x+19,stage.y+19,stage.w-38,stage.h-38,55,'#FFFFFF');
       ornament(stage.x+84,stage.y+39.5,49,(c,a,b)=>round(c,a-49,b-4.5,98,9,4,ac),'line');
     }else{
       ring(ctx,130,916,269,mix(bg,'#FFFFFF',.16),2);ring(ctx,130,916,216,mix(bg,ac,.22),3);
     }
   }
   // Footer separator stays fixed in the print and on-screen versions.
   ctx.fillStyle=ote?mix(bg,'#FFFFFF',.70):mix(bg,'#FFFFFF',.24);ctx.fillRect(76,932,1768,2);
 }
 if(doLayer('product')&&hasImage){
   const g=imageGeometry(ctx,input,img);
   if(g){
     ctx.save();
     // The stage is a placement guide, not a crop: packshots can extend over
     // the coloured backdrop. Only the slide's canvas bounds clip the image.
     // Copy, price and legal/footer layers remain above the packshot.
     ctx.translate(g.cx,g.cy);ctx.rotate(g.angle);
     ctx.drawImage(img,...g.crop,-g.w/2,-g.h/2,g.w,g.h);
     ctx.restore();
   }
 }
 if(doLayer('copy')){
   if(hasPrice){
     // The monthly headline belongs to the existing date's colour zone.
     // Keep it in the fixed copy layer, above any zooming/rotating packshot.
     if(hasMonthlyHeading(input)){
       const hx=16,hy=16,hh=64;
       font(ctx,42,800);const hw=Math.min(690,Math.max(260,ctx.measureText(monthlyHeading).width+74));
       round(ctx,hx,hy,hw,hh,ote?32:13,zoneBg.backgroundTextColor[0]);
       ctx.strokeStyle=mix(zoneBg.backgroundTextColor[0],inks.backgroundTextColor,.30);ctx.lineWidth=2;ctx.stroke();
       block(ctx,monthlyHeading,hx+24,hy+3,hw-48,hh-6,{size:40,min:24,color:inks.backgroundTextColor,align:'center',v:'center',weight:800});
     }
     let top=119;
     if(f.hook){
       // The hook is user-supplied, never a fabricated promotion or slogan.
       font(ctx,42,800);const pillW=Math.min(w,Math.max(260,ctx.measureText(f.hook).width+74)),pillX=align==='center'?x+(w-pillW)/2:x;
       round(ctx,pillX,top,pillW,70,ote?35:13,zoneBg.backgroundTextColor[0]);
       block(ctx,f.hook,pillX+24,top+6,pillW-48,58,{size:40,min:24,color:inks.backgroundTextColor,align:'center',v:'center',weight:800});
       top+=91;
     }
     if(f.brand){block(ctx,f.brand.toLocaleUpperCase('fr-FR'),x,top,w,76,{size:58,min:25,color:brandInk,align,v:'center',weight:800});top+=82;}
     // Large product copy occupies a predictable zone, independently of price length.
     block(ctx,f.product,x,top,w,466-top,{size:hasImage?93:122,min:31,color:fg,align,v:'center',weight:800,line:1.04});
     if(template==='reduction'&&f.message)block(ctx,f.message,x,802,w,108,{size:46,min:23,color:fg,align,v:'center',weight:500});
   }else if(template==='headline'){
     block(ctx,f.title,x,155,w,f.subtitle?475:685,{size:174,min:45,color:fg,align:'center',v:'center',weight:900,line:1.03});
     if(f.subtitle){round(ctx,882,661,156,10,5,ac);block(ctx,f.subtitle,x+42,707,w-84,167,{size:66,min:28,color:fg,align:'center',v:'center',weight:500});}
   }else if(template==='multi'){
     block(ctx,f.title,x,110,w,183,{size:hasImage?98:115,min:36,color:fg,align,v:'center',weight:800,line:1.04});
     if(hasImage){
       let y=315;
       for(let n=1;n<=2;n++){
         round(ctx,x,y+12,10,220,5,ote?ac:light);
         block(ctx,f['section'+n],x+34,y,w-34,84,{size:56,min:27,color:brandInk,weight:800});
         block(ctx,f['message'+n],x+34,y+89,w-34,172,{size:42,min:25,color:fg,weight:400});
         y+=287;
       }
     }else{
       const col=(w-42)/2;
       for(let n=1;n<=2;n++){
         const xx=x+(n-1)*(col+42);round(ctx,xx,324,col,558,ote?44:25,ote?mix(bg,'#FFFFFF',.89):mix(bg,'#FFFFFF',.10));
         round(ctx,xx+40,363,105,10,5,ac);
         block(ctx,f['section'+n],xx+40,405,col-80,154,{size:65,min:28,color:fg,weight:800});
         block(ctx,f['message'+n],xx+40,579,col-80,257,{size:49,min:26,color:fg,weight:400});
       }
     }
   }else{
     const heading=template==='productMessage'?f.product:f.title;
     let top=135;
     if(template==='productMessage'&&f.brand){block(ctx,f.brand.toLocaleUpperCase('fr-FR'),x,top,w,80,{size:56,min:26,color:brandInk,align,v:'center',weight:800});top+=86;}
     block(ctx,heading,x,top,w,474-top,{size:hasImage?98:137,min:36,color:fg,align,v:'center',weight:900,line:1.04});
     round(ctx,align==='center'?x+(w-142)/2:x,492,142,10,5,ac);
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
   const sig=!!f.signature,footer=footerNotes(f.notes),notes=!!footer.text;
   // Unit prices belong under the price/content column, not on the coloured
   // decoration at the bottom left. Leave the signature's right edge fixed.
   const unitPrice=hasPrice&&notes&&/€\s*(?:\d{1,2})?\s*\/\s*(?:l|kg)\b/i.test(footer.text);
   if(unitPrice){
     const left=hasImage?875:265,right=1844,available=right-left,gap=24;
     font(ctx,36,700);
     const sigWidth=sig?Math.ceil(ctx.measureText(f.signature).width)+12:0;
     const noteWidth=Math.ceil(ctx.measureText(footer.text).width)+12;
     const noteStyle={size:36,min:23,color:fg,weight:700,v:'center',align:'left',strikes:footer.strikes};
     const signatureStyle={size:36,min:21,color:fg,align:'right',v:'center',weight:700};
     if(!sig||noteWidth+sigWidth+gap<=available){
       const sw=sig?Math.min(available-gap,sigWidth):0;
       block(ctx,footer.text,left,955,available-(sig?sw+gap:0),86,noteStyle);
       if(sig)block(ctx,f.signature,right-sw,955,sw,86,signatureStyle);
     }else{
       // When an unusually long price mention or signature cannot share a
       // line, stack the two in the same main-background column.
       block(ctx,footer.text,left,940,available,64,noteStyle);
       block(ctx,f.signature,left,1005,available,48,signatureStyle);
     }
   }else{
     if(notes)block(ctx,footer.text,76,955,sig?1170:1768,86,{size:36,min:23,color:fg,weight:700,v:'center',align:sig?'left':'center',strikes:footer.strikes});
     if(sig)block(ctx,f.signature,notes?1295:76,955,notes?549:1768,86,{size:36,min:21,color:fg,align:'right',v:'center',weight:700});
   }
 }
 ctx.restore();
}
function mountAnimated(container,input,img=null,{width=1920,height=1080,placeholders=false}={}){
 const doc=container.ownerDocument,root=doc.createElement('div');root.className='animated-ad motion-enabled';
 root.setAttribute('role','img');root.setAttribute('aria-label',[hasMonthlyHeading(input)?monthlyHeading:'',input.fields?.hook,input.fields?.brand,input.fields?.product||input.fields?.title,input.fields?.oldPrice?'Ancien prix : '+input.fields.oldPrice:'',input.fields?.price||input.fields?.discount,input.fields?.quantity,input.fields?.message].filter(Boolean).join(' · ')||'Publicité');
 let index=0;
 for(const layer of layers){
   const canvas=doc.createElement('canvas');canvas.width=width;canvas.height=height;
   canvas.className='ad-layer ad-layer-'+layer;canvas.setAttribute('aria-hidden','true');
   const ctx=canvas.getContext('2d'),ornaments=[];
   render(ctx,input,img,{placeholders,layer,collectOrnament:item=>ornaments.push(item)});
   if(layer==='product'&&img){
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
globalThis.SableAd={themes,templates,defaults,sanitize,render,upgradePalette,mountAnimated,normalizeImageTransform,imageGeometry,resolvedTextColors,textZonePreviews,cleanNotes,footerNotes};
})();
