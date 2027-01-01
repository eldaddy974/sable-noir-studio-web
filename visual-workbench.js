/* Live colour and product framing controls beside an enlarged preview. */
(function(root){
'use strict';
const el=(tag,cls='',text='')=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n;};
const btn=text=>{const b=el('button','btn secondary',text);b.type='button';return b;};
const adLabels={mainBg:'Fond principal',bg:'Fond secondaire',accent:'Fond du prix',textColor:'Texte principal',backgroundTextColor:'Texte de l’accroche',priceTextColor:'Texte du prix'};
const labelLabels={background:'Fond extérieur',paper:'Fond de l’étiquette',text:'Texte',price:'Prix',signature:'Signature'};
function open({kind,get,change,render,hasImage=()=>true,initialZone='style',applyAll=null,textFieldFor=null,openProducts=null,onClose=()=>{}}){
 const ad=kind==='ad',dialog=el('dialog','vw-dialog'),head=el('div','vw-head'),close=btn('Terminer'),title=el('h2','','Couleurs et visuel');
 head.append(title,close);const grid=el('div','vw-grid'),stage=el('div','vw-stage'),canvas=el('canvas'),panel=el('div','vw-panel'),hint=el('p','vw-hint','Cliquez sur une zone de l’aperçu pour régler sa couleur.');
 canvas.width=ad?960:626;canvas.height=ad?540:358;canvas.setAttribute('aria-label','Aperçu de la création, cliquez sur une zone');
 stage.append(canvas,hint);grid.append(stage,panel);dialog.append(head,grid);document.body.append(dialog);
 let zone=initialZone,revision=0,frame=0,closed=false;
 const labels=ad?adLabels:labelLabels;
 function keys(){
  if(!ad)return ({style:['background','paper'],paper:['paper','background'],text:['text'],product:['text'],brand:['text'],price:['price'],oldPrice:['text','price'],notes:['text'],signature:['signature'],banner:['price'],image:[]})[zone]||['background','paper'];
  return ({style:['mainBg','bg','accent'],product:['textColor'],brand:['textColor'],price:['priceTextColor','accent'],oldPrice:['priceTextColor','accent'],hook:['backgroundTextColor','bg'],notes:['textColor'],signature:['textColor'],title:['textColor'],subtitle:['textColor'],message:['textColor'],section1:['textColor'],section2:['textColor'],message1:['textColor'],message2:['textColor'],image:[]})[zone]||['mainBg','bg','accent'];
 }
 function value(k){
  const s=get();if(ad){
   const z=root.SableAd.textZonePreviews(s);
   return s[k]||({mainBg:z.textColor.base,bg:s.bg,accent:s.accent,textColor:z.textColor.ink,backgroundTextColor:z.backgroundTextColor.ink,priceTextColor:z.priceTextColor.ink})[k];
  }return root.SableLabelStyle.colors(s.colors)[k]||root.SableLabelStyle.defaults[k];
 }
 async function refresh(){
  const rev=++revision,surface=document.createElement('canvas');surface.width=canvas.width;surface.height=canvas.height;
  try{await render(surface);if(!closed&&rev===revision){const ctx=canvas.getContext('2d');ctx.clearRect(0,0,canvas.width,canvas.height);ctx.drawImage(surface,0,0);}}
  catch(e){if(!closed)hint.textContent='Aperçu indisponible : '+e.message;}
 }
 function update(){cancelAnimationFrame(frame);frame=requestAnimationFrame(refresh);}
 function setColor(k,v){v=v.toUpperCase();const s=get();if(ad)change({[k]:v});else change({colors:{...root.SableLabelStyle.colors(s.colors),[k]:v}});update();}
 function setTransform(v){change({imageTransform:root.SableLabelStyle.transform({...get().imageTransform,...v})});update();}
 function rebuild(){
  panel.replaceChildren();
  const chooser=el('select');chooser.setAttribute('aria-label','Zone à personnaliser');
  const choices=[['style','Fonds et couleurs'],['product','Texte du produit'],['price','Prix'],['notes','Mentions'],['signature','Signature']];
  if(ad)choices.splice(2,0,['hook','Accroche']);
  if(hasImage())choices.push(['image','Visuel produit']);
  if(!choices.some(([k])=>k===zone))choices.push([zone,({banner:'Texte du bandeau',brand:'Marque',oldPrice:'Ancien prix',paper:'Fond de l’étiquette',title:'Titre',subtitle:'Sous-titre',message:'Message',section1:'Intertitre 1',section2:'Intertitre 2',message1:'Message 1',message2:'Message 2'})[zone]||zone]);
  for(const [k,l] of choices)chooser.append(new Option(l,k));chooser.value=zone;
  chooser.onchange=()=>{zone=chooser.value;rebuild();};
  const cl=el('label','vw-label','Zone à personnaliser');cl.append(chooser);panel.append(cl);
  if(zone==='image'&&ad&&openProducts){
   panel.append(el('p','vw-hint','Ajustez chaque produit directement sur la diapositive.'));
   const edit=btn('Ajuster chaque produit');edit.onclick=()=>openProducts();panel.append(edit);
  }else if(zone==='image'){
   panel.append(el('p','vw-hint','Ajustez le cadrage du produit en regardant l’aperçu.'));
   const specs=[['scale','Taille',35,250,100,'%'],['rotation','Orientation',-180,180,1,'°'],['x','Position horizontale',-45,45,1,'%'],['y','Position verticale',-45,45,1,'%']];
   const outputs=new Map();
   for(const [k,l,min,max,factor,suffix] of specs){
    const row=el('div','vw-label'),label=el('label','',l),range=el('input'),out=el('output');range.type='range';range.id='vw-range-'+k;label.htmlFor=range.id;out.setAttribute('for',range.id);out.setAttribute('aria-hidden','true');range.min=min;range.max=max;range.step=1;
    const t=root.SableLabelStyle.transform(get().imageTransform),n=Math.round(t[k]*factor);range.value=n;out.textContent=n+suffix;
    range.oninput=()=>{out.textContent=range.value+suffix;setTransform({[k]:Number(range.value)/factor});};
    row.append(label,out,range);panel.append(row);outputs.set(k,{range,out});
   }
   const reset=btn('Réinitialiser le cadrage');reset.onclick=()=>{change({imageTransform:root.SableLabelStyle.transform()});rebuild();update();};panel.append(reset);
  }else{
   if(!ad&&zone==='style'){
    const l=el('label','vw-label','Palette'),select=el('select');
    select.append(new Option('Choisir une palette',''));root.SableLabelStyle.presets.forEach(([n],i)=>select.append(new Option(n,String(i))));
    select.onchange=()=>{if(select.value==='')return;const p=root.SableLabelStyle.presets[Number(select.value)][1];change({colors:{...p}});rebuild();update();};
    l.append(select);panel.append(l);
   }
   for(const k of keys()){
    const row=el('div','vw-color-row'),label=el('label','',labels[k]),picker=el('input'),hex=el('input');picker.type='color';picker.value=value(k);hex.type='text';hex.maxLength=7;hex.value=picker.value.toUpperCase();hex.setAttribute('aria-label','Code couleur — '+labels[k]);
    picker.setAttribute('aria-label',labels[k]);picker.oninput=()=>{hex.value=picker.value.toUpperCase();setColor(k,picker.value);};
    hex.oninput=()=>{if(/^#[0-9a-f]{6}$/i.test(hex.value)){picker.value=hex.value;setColor(k,hex.value.toUpperCase());}};
    hex.onblur=()=>{hex.value=picker.value.toUpperCase();};label.append(picker);row.append(label,hex);panel.append(row);
   }
   const reset=btn('Rétablir les couleurs');reset.onclick=()=>{
    if(ad){const t=root.SableAd.themes[get().theme];change({bg:t.bg,accent:t.accent,mainBg:null,textColor:null,backgroundTextColor:null,priceTextColor:null});}
    else change({colors:{}});
    rebuild();update();
   };panel.append(reset);
  }
  const field=textFieldFor?.(zone);
  if(field){
   const label=el('label','vw-label','Modifier — '+(field.label||'Texte')),input=el(field.multiline?'textarea':'input');
   input.value=field.get();if(field.max)input.maxLength=field.max;
   input.oninput=()=>{field.set(input.value);update();};label.append(input);panel.append(label);
  }
  if(applyAll){const all=btn('Appliquer ces couleurs au lot');all.onclick=()=>{applyAll();all.textContent='Couleurs appliquées au lot';};panel.append(all);}
 }
 function hit(e){
  const r=canvas.getBoundingClientRect(),x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height;
  zone=zoneAt(kind,get(),hasImage(),x,y)||'style';rebuild();
 }
 canvas.addEventListener('click',hit);
 const finish=()=>{if(closed)return;closed=true;cancelAnimationFrame(frame);dialog.close();dialog.remove();onClose();};
 close.onclick=finish;dialog.addEventListener('cancel',e=>{e.preventDefault();finish();});
 try{dialog.showModal();}catch(e){dialog.remove();throw e;}rebuild();refresh();return {close:finish};
}
function zoneAt(kind,state,hasImage,x,y){
 if(kind==='yellow'&&state.type==='banner'&&x>=96/626&&x<=455/626&&y>=86/358&&y<=272/358)return 'banner';
 const list=kind==='ad'?root.SableSlideEditor.zones(state,hasImage).map(([k,a,b,w,h])=>[k,a/1920,b/1080,w/1920,h/1080]):
  [['style',0,0,1,1],['paper',96/626,86/358,434/626,186/358],['signature',456/626,86/358,74/626,186/358],
   ...(hasImage?[['image',108/626,100/358,113/626,160/358]]:[]),
   ['product',224/626,100/358,225/626,100/358],['price',224/626,200/358,225/626,65/358],['notes',15/626,306/358,595/626,42/358]];
 return [...list].reverse().find(([,a,b,w,h])=>x>=a&&x<=a+w&&y>=b&&y<=b+h)?.[0]||'style';
}
root.SableVisualWorkbench={open,zoneAt};
})(globalThis);
