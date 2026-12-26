/* Shared advertisement format and renderer: admin, player and export.
 * Visual identities are original layouts; all content fields are user-editable. */
(function(){
'use strict';
const themes={
 sable:{label:'Sable Noir',bg:'#344B59',accent:'#B4541E',style:'editorial',palettes:[['Ardoise','#344B59','#B4541E'],['Vert d’eau','#356C6A','#D9A638'],['Bleu','#3B6386','#D7A43B'],['Mauve','#69517C','#B4541E']]},
 ote2:{label:'Oté Promo 2',bg:'#C34A15',accent:'#F2C34B',style:'bold',palettes:[['Orange et vert','#C34A15','#F2C34B'],['Rouge et vert','#BE4432','#F3C54C'],['Bleu et vert','#3578A5','#F3C54C'],['Mauve et vert','#745394','#F3C54C']]}
};
const F=(id,label,placeholder,required=false,max=110,area=false)=>({id,label,placeholder,required,max,area});
const brand=F('brand','Marque','Ex. DAYLONG',false,55);
const product=F('product','Nom du produit','Ex. Solaire Kids SPF 50+',true,110);
const price=F('price','Prix de vente','Ex. 21€50',true,24);
const oldPrice=F('oldPrice','Ancien prix','Ex. 26€50',true,24);
const hook=F('hook','Accroche','Ex. Offre du mois',false,90);
const notes=F('notes','Mentions','Ex. Dans la limite des stocks disponibles',false,180,true);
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
function textColor(hex){const [r,g,b]=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return .2126*r+.7152*g+.0722*b>.18?'#17251F':'#FFFFFF';}
function defaults(theme='sable',template='price'){
 const t=themes[theme]||themes.sable;return {theme,template,bg:t.bg,accent:t.accent,fields:{signature:'Pharmacie du Sable Noir'},mediaId:null,productCode:'',photoCredit:''};
}
// Upgrade only the original paired defaults; retain separately customized colours.
function upgradePalette(input){
 const t=themes[input.theme]||themes.sable;const legacy=input.theme==='ote2'?['#F9D44A','#CB4031']:['#174A3F','#E6C685'];
 const old=String(input.bg).toUpperCase()===legacy[0]&&String(input.accent).toUpperCase()===legacy[1];
 return {...input,bg:old?t.bg:color(input.bg,t.bg),accent:old?t.accent:color(input.accent,t.accent)};
}
function sanitize(input){
 if(!input||!Object.hasOwn(themes,input.theme)||!Object.hasOwn(templates,input.template))throw Error('Thème ou type de publicité invalide.');
 input=upgradePalette(input);const t=themes[input.theme],spec=templates[input.template],values=input.fields||{},fields={};
 for(const f of spec.fields){const value=typeof values[f.id]==='string'?values[f.id].trim().slice(0,f.max):'';if(f.required&&!value)throw Error('Renseignez le champ « '+f.label+' ».');fields[f.id]=value;}
 return {theme:input.theme,template:input.template,bg:color(input.bg,t.bg),accent:color(input.accent,t.accent),fields,mediaId:spec.image&&typeof input.mediaId==='string'&&input.mediaId?input.mediaId:null,productCode:typeof input.productCode==='string'&&/^\d{7,14}$/.test(input.productCode)?input.productCode:'',photoCredit:typeof input.photoCredit==='string'?input.photoCredit.slice(0,170):''};
}
function circle(ctx,x,y,r,fill){ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=fill;ctx.fill();}
function round(ctx,x,y,w,h,r,fill){const rad=Math.max(0,Math.min(r,w/2,h/2));ctx.beginPath();ctx.moveTo(x+rad,y);ctx.lineTo(x+w-rad,y);ctx.quadraticCurveTo(x+w,y,x+w,y+rad);ctx.lineTo(x+w,y+h-rad);ctx.quadraticCurveTo(x+w,y+h,x+w-rad,y+h);ctx.lineTo(x+rad,y+h);ctx.quadraticCurveTo(x,y+h,x,y+h-rad);ctx.lineTo(x,y+rad);ctx.quadraticCurveTo(x,y,x+rad,y);ctx.closePath();ctx.fillStyle=fill;ctx.fill();}
function font(ctx,size,weight=700){ctx.font=weight+' '+size+'px Arial, Liberation Sans, sans-serif';}
function wrap(ctx,input,maxW){
 const result=[];for(const par of String(input).split(/\n/)){let line='';for(const word of par.split(/\s+/).filter(Boolean)){const candidate=line?line+' '+word:word;if(ctx.measureText(candidate).width<=maxW){line=candidate;continue;}if(line){result.push(line);line='';}if(ctx.measureText(word).width<=maxW){line=word;continue;}for(const ch of word){if(line&&ctx.measureText(line+ch).width>maxW){result.push(line);line='';}line+=ch;}}result.push(line||'');}
 return result;
}
function block(ctx,value,x,y,w,h,{size=70,min=23,weight=700,color='#FFF',align='left',v='top',line=1.12}={}){
 if(!String(value||'').trim())return 0;let lines=[],s=size;
 for(;s>=min;s-=2){font(ctx,s,weight);lines=wrap(ctx,value,w);if(lines.length*s*line<=h&&lines.every(a=>ctx.measureText(a).width<=w))break;}
 font(ctx,Math.max(min,s),weight);const fs=Math.max(min,s);lines=wrap(ctx,value,w);
 const maxLines=Math.max(1,Math.floor(h/(fs*line)));if(lines.length>maxLines){lines=lines.slice(0,maxLines);let last=lines[maxLines-1];while(last&&ctx.measureText(last+'…').width>w)last=last.slice(0,-1);lines[maxLines-1]=last+'…';}
 const total=lines.length*fs*line,top=v==='center'?y+(h-total)/2:y;ctx.fillStyle=color;ctx.textBaseline='top';ctx.textAlign=align;
 const xx=align==='center'?x+w/2:align==='right'?x+w:x;
 lines.forEach((value,i)=>ctx.fillText(value,xx,top+i*fs*line,w));return total;
}
function picture(ctx,img,x,y,w,h,style){
 if(!img)return;
 if(style==='editorial'){
   ctx.save();ctx.globalAlpha=.55;ctx.strokeStyle='#B8D5DF';ctx.lineWidth=3;ctx.strokeRect(x-25,y-25,w+50,h+50);ctx.restore();
   ctx.fillStyle='#FFFFFF';ctx.fillRect(x,y,w,h);
 }else{
   round(ctx,x-18,y-18,w+36,h+36,Math.min(w,h)*.42,'#F1BC5C');
   round(ctx,x,y,w,h,Math.min(w,h)*.40,'#F9F4E9');
 }
 const iw=img.naturalWidth||img.width,ih=img.naturalHeight||img.height;if(!iw||!ih)return;
 const scale=Math.min((w-105)/iw,(h-100)/ih);
 ctx.drawImage(img,x+(w-iw*scale)/2,y+(h-ih*scale)/2,iw*scale,ih*scale);
}
function priceGlyph(ctx,value,x,y,w,h,ink){
 const text=String(value||'—').trim();const m=text.match(/^(\d{1,5})\s*(?:[,.€]\s*(\d{1,2}))?\s*€?$/);
 if(!m){block(ctx,text,x+12,y+4,w-24,h-8,{size:Math.min(150,h*.69),min:25,color:ink,align:'center',v:'center'});return;}
 const euros=m[1],cents=(m[2]||'00').padEnd(2,'0');let big=Math.min(190,h*.76),small=big*.40;
 function metrics(){font(ctx,big);const e=ctx.measureText(euros).width;font(ctx,small);const r=Math.max(ctx.measureText('€').width,ctx.measureText(cents).width);return [e,r,e+r+big*.055];}
 let [e,r,total]=metrics();while(total>w-26&&big>28){big-=3;small=big*.40;[e,r,total]=metrics();}
 ctx.fillStyle=ink;ctx.textBaseline='top';ctx.textAlign='left';const left=x+(w-total)/2,top=y+(h-big*1.04)/2;
 font(ctx,big);ctx.fillText(euros,left,top);font(ctx,small);ctx.fillText('€',left+e+big*.055,top+big*.08);ctx.fillText(cents,left+e+big*.055,top+big*.59);
}
function priceRow(ctx,f,template,x,y,w,h,accent,base,style){
 const c=textColor(accent),r=style==='editorial'?10:22;
 if(template==='crossed'){
   const oldW=Math.min(w*.49,330),oldH=102,curW=Math.min(w*.76,680),currentH=h-oldH-18;
   const oldX=x+(w-oldW)/2,curX=x+(w-curW)/2;
   round(ctx,oldX,y,oldW,oldH,r,accent);priceGlyph(ctx,f.oldPrice,oldX,y,oldW,oldH,c);
   ctx.strokeStyle=c;ctx.lineWidth=6;ctx.beginPath();ctx.moveTo(oldX+oldW*.16,y+oldH*.76);ctx.lineTo(oldX+oldW*.84,y+oldH*.24);ctx.stroke();
   round(ctx,curX,y+oldH+18,curW,currentH,r,accent);priceGlyph(ctx,f.price,curX,y+oldH+18,curW,currentH,c);
 }else if(template==='bundle'){
   const priceW=w*.58,quantityW=w-priceW-17,boxH=Math.min(215,h),top=y+(h-boxH)/2;
   round(ctx,x,top,priceW,boxH,r,accent);priceGlyph(ctx,f.price,x,top,priceW,boxH,c);
   round(ctx,x+priceW+17,top,quantityW,boxH,r,accent);
   block(ctx,f.quantity||'Quantité',x+priceW+35,top+12,quantityW-36,f.unitPrice?boxH*.53:boxH-24,{size:57,min:23,color:c,align:'center',v:'center'});
   if(f.unitPrice)block(ctx,'L’unité : '+f.unitPrice,x+priceW+35,top+boxH*.60,quantityW-36,boxH*.33,{size:40,min:19,color:c,align:'center',v:'center',weight:500});
 }else{
   const boxW=Math.min(w,720),boxH=Math.min(h,220),bx=x+(w-boxW)/2,by=y+(h-boxH)/2;round(ctx,bx,by,boxW,boxH,r,accent);
   if(template==='reduction')block(ctx,f.discount||'—',bx+20,by+10,boxW-40,boxH-20,{size:136,min:28,color:c,align:'center',v:'center'});
   else priceGlyph(ctx,f.price,bx,by,boxW,boxH,c);
 }
}
function backdrop(ctx,bg,ac,style,hasImage){
 ctx.fillStyle=bg;ctx.fillRect(0,0,1920,1080);
 if(style==='editorial'){
   const end=hasImage?785:92;
   ctx.save();ctx.fillStyle='#000';ctx.globalAlpha=.17;ctx.fillRect(0,0,end,1080);
   // Subtle, original brushed vertical finish: deterministic across preview and print.
   for(let x=0;x<end;x+=3){const phase=Math.sin(x*.32)*Math.cos(x*.113);ctx.globalAlpha=.015+Math.abs(phase)*.07;ctx.fillStyle=phase>0?'#FFFFFF':'#050A12';ctx.fillRect(x,0,1+(x%5===0?2:0),1080);}
   ctx.restore();ctx.strokeStyle='#A8C2C5';ctx.globalAlpha=.35;ctx.lineWidth=2;ctx.strokeRect(38,40,1844,1000);ctx.globalAlpha=1;
 }else{
   const green='#64B96B';ctx.fillStyle=green;ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(hasImage?665:160,0);ctx.bezierCurveTo(hasImage?920:230,250,hasImage?850:145,780,hasImage?690:70,1080);ctx.lineTo(0,1080);ctx.closePath();ctx.fill();
   // Original soft corner motif; no network artwork or provider logo.
   ctx.fillStyle=green;ctx.beginPath();ctx.moveTo(1920,0);ctx.lineTo(1920,140);ctx.quadraticCurveTo(1770,120,1680,0);ctx.closePath();ctx.fill();
   ctx.save();ctx.globalAlpha=.34;ctx.strokeStyle='#F9F4E9';ctx.lineWidth=13;ctx.beginPath();ctx.arc(hasImage?120:32,870,66,0,Math.PI*2);ctx.stroke();ctx.beginPath();ctx.arc(1900,85,42,0,Math.PI*2);ctx.stroke();ctx.restore();
 }
}
function render(ctx,input,img=null,{placeholders=false}={}){
 input=upgradePalette(input);const t=themes[input.theme]||themes.sable,template=Object.hasOwn(templates,input.template)?input.template:'price';
 const bg=input.bg,ac=input.accent,fg=textColor(bg),f={...(input.fields||{})};
 if(placeholders){for(const field of templates[template].fields)if(field.required&&!f[field.id])f[field.id]=field.placeholder.replace(/^Ex\. /,'');}
 const W=ctx.canvas.width,H=ctx.canvas.height;ctx.save();ctx.scale(W/1920,H/1080);
 const hasImage=!!img&&templates[template].image;backdrop(ctx,bg,ac,t.style,hasImage);
 const x=hasImage?835:220,w=hasImage?1000:1480,align=hasImage?'left':'center';
 if(hasImage){if(t.style==='editorial')picture(ctx,img,107,205,620,650,t.style);else picture(ctx,img,100,242,640,585,t.style);}
 let headerY=82;
 if(f.hook){block(ctx,f.hook,x,headerY,w,64,{size:48,min:22,color:fg,align,v:'center',weight:500});headerY+=73;}
 const priceTypes=['price','crossed','bundle','reduction'];
 if(priceTypes.includes(template)){
   let by=headerY;if(f.brand){block(ctx,f.brand.toLocaleUpperCase('fr-FR'),x,by,w,94,{size:73,min:27,color:fg,align,v:'center',weight:500});by+=98;}
   const productH=f.brand?174:249;block(ctx,f.product,x,by,w,productH,{size:hasImage?80:98,min:27,color:fg,align,v:'center'});by+=productH+24;
   const boxW=hasImage?Math.min(w,850):Math.min(w,1100),boxX=x+(w-boxW)/2;
   const boxH=template==='crossed'?316:255;priceRow(ctx,f,template,boxX,by,boxW,boxH,ac,bg,t.style);
   if(template==='reduction'&&f.message)block(ctx,f.message,x,by+boxH+9,w,128,{size:45,min:23,color:fg,align,v:'center',weight:500});
 }else if(template==='headline'){
   block(ctx,f.title,x,155,w,500,{size:160,min:45,color:fg,align:'center',v:'center'});
   if(f.subtitle)block(ctx,f.subtitle,x,670,w,150,{size:60,min:28,color:fg,align:'center',v:'center',weight:500});
 }else if(template==='multi'){
   block(ctx,f.title,x,110,w,160,{size:95,min:36,color:fg,align,v:'center'});
   if(hasImage){block(ctx,f.section1,x,290,w,85,{size:51,min:27,color:fg});block(ctx,f.message1,x,380,w,180,{size:42,min:26,color:fg,weight:400});block(ctx,f.section2,x,610,w,85,{size:51,min:27,color:fg});block(ctx,f.message2,x,695,w,200,{size:42,min:26,color:fg,weight:400});}
   else{const col=(w-100)/2;[1,2].forEach((n,i)=>{const xx=x+i*(col+100);ctx.fillStyle=ac;ctx.fillRect(xx,326,col,8);block(ctx,f['section'+n],xx,370,col,130,{size:60,min:30,color:fg});block(ctx,f['message'+n],xx,520,col,320,{size:48,min:26,color:fg,weight:400});});}
 }else{
   const heading=template==='productMessage'?[f.brand,f.product].filter(Boolean).join(' · '):f.title;
   block(ctx,heading,x,135,w,295,{size:hasImage?95:125,min:36,color:fg,align,v:'center'});
   block(ctx,f.message,x,458,w,405,{size:hasImage?52:67,min:26,color:fg,align,v:'center',weight:400});
 }
 // Optional footer texts are editable fields, not part of a static design.
 if(hasImage&&input.photoCredit)block(ctx,input.photoCredit,100,884,650,95,{size:25,min:19,color:t.style==='editorial'?fg:'#17251F',weight:500,align:'center',v:'center'});
 if(f.notes)block(ctx,f.notes,hasImage?835:220,921,hasImage?990:1480,65,{size:30,min:19,color:fg,weight:400,v:'center',align:hasImage?'left':'center'});
 if(f.signature)block(ctx,f.signature,hasImage?835:220,990,hasImage?990:1480,57,{size:36,min:19,color:fg,align:'right',v:'center'});
 ctx.restore();
}
globalThis.SableAd={themes,templates,defaults,sanitize,render,upgradePalette};
})();
