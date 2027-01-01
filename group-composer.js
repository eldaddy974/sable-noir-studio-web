/* Compose independently prepared product cutouts on a transparent canvas. */
(function(root){
'use strict';
const WIDTH=1600,HEIGHT=1200,MAX=8;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function layeredLayout(sizes,overlap=.20){
 if(!Array.isArray(sizes)||sizes.length>MAX)throw Error('Ajoutez au maximum 8 visuels.');
 if(!sizes.length)return [];
 if(sizes.some(s=>!Number.isFinite(s.width)||!Number.isFinite(s.height)||s.width<=0||s.height<=0))throw Error('Dimensions invalides.');
 const overlapRatio=clamp(Number.isFinite(Number(overlap))?Number(overlap):.20,0,.7);
 // Work in canvas pixels so that aspect ratios remain exact.
 const boxes=sizes.map(s=>{const scale=Math.min(HEIGHT*.76/s.height,WIDTH*.62/s.width);return {w:s.width*scale,h:s.height*scale};});
 const total=boxes.reduce((n,b,i)=>n+b.w-(i?overlapRatio*Math.min(b.w,boxes[i-1].w):0),0);
 const factor=Math.min(1,WIDTH*.9/total),gapY=Math.min(HEIGHT*.025,HEIGHT*.12/Math.max(1,boxes.length-1));
 let left=(WIDTH-total*factor)/2;
 return boxes.map((b,i)=>{
  if(i)left-=overlapRatio*Math.min(b.w,boxes[i-1].w)*factor;
  const w=b.w*factor,h=b.h*factor,pose={x:(left+w/2)/WIDTH,y:.5+(i-(boxes.length-1)/2)*gapY/HEIGHT,w:w/WIDTH,h:h/HEIGHT};
  left+=w;return pose;
 });
}
function layerRect(pose,scale=1){
 const s=clamp(Number(scale)||1,.25,Math.min(2,.98/pose.w,.98/pose.h)),w=pose.w*s,h=pose.h*s;
 const x=clamp(pose.x,w/2,1-w/2),y=clamp(pose.y,h/2,1-h/2);
 return {x:x-w/2,y:y-h/2,w,h,cx:x,cy:y};
}
function alphaHitMap(image){
 try{
  const c=document.createElement('canvas'),s=Math.min(1,128/Math.max(image.naturalWidth,image.naturalHeight));
  c.width=Math.max(1,Math.round(image.naturalWidth*s));c.height=Math.max(1,Math.round(image.naturalHeight*s));
  const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0,c.width,c.height);
  const rgba=ctx.getImageData(0,0,c.width,c.height).data,alpha=new Uint8Array(c.width*c.height);
  for(let i=0;i<alpha.length;i++)alpha[i]=rgba[i*4+3];
  const map={width:c.width,height:c.height,alpha};c.width=c.height=1;return map;
 }catch{return null;}
}
function hitTest(layers,x,y){
 for(let i=layers.length-1;i>=0;i--){
  const l=layers[i];if(!l.pose||!l.image)continue;
  const r=layerRect(l.pose,l.scale);if(x<r.x||x>r.x+r.w||y<r.y||y>r.y+r.h)continue;
  const m=l.hitMap;if(m){
   const mx=clamp(Math.floor((x-r.x)/r.w*m.width),0,m.width-1),my=clamp(Math.floor((y-r.y)/r.h*m.height),0,m.height-1);
   if(m.alpha[my*m.width+mx]<32)continue;
  }
  return l;
 }
 return null;
}
function drawLayers(ctx,layers,shadow=true,width=WIDTH,height=HEIGHT){
 ctx.clearRect(0,0,width,height);
 for(const l of layers){
  if(!l.image||!l.pose)continue;const r=layerRect(l.pose,l.scale);
  ctx.save();
  if(shadow&&l.shadow!==false){ctx.shadowColor='rgba(20,25,35,.30)';ctx.shadowBlur=width*.014;ctx.shadowOffsetX=width*.008;ctx.shadowOffsetY=height*.012;}
  ctx.drawImage(l.image,r.x*width,r.y*height,r.w*width,r.h*height);ctx.restore();
 }
}
const crcTable=Uint32Array.from({length:256},(_,i)=>{let c=i;for(let j=0;j<8;j++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0;});
function crc32(bytes){let c=0xffffffff;for(const b of bytes)c=crcTable[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0;}
function safeName(name){return String(name||'visuel').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z0-9_-]+/g,'-').replace(/^-+|-+$/g,'').slice(0,75)||'visuel';}
async function zipPngs(items){
 if(!items.length||items.length>MAX)throw Error('Nombre de fichiers invalide.');
 const encoder=new TextEncoder(),locals=[],central=[];let offset=0,centralSize=0;
 for(let i=0;i<items.length;i++){
  const bytes=new Uint8Array(await items[i].blob.arrayBuffer()),name=encoder.encode(String(i+1).padStart(2,'0')+'-'+safeName(items[i].name)+'.png'),crc=crc32(bytes);
  if(offset+bytes.length>200*1024*1024)throw Error('Archive trop volumineuse.');
  const local=new Uint8Array(30+name.length),l=new DataView(local.buffer);
  l.setUint32(0,0x04034b50,true);l.setUint16(4,20,true);l.setUint16(6,0x800,true);l.setUint32(14,crc,true);l.setUint32(18,bytes.length,true);l.setUint32(22,bytes.length,true);l.setUint16(26,name.length,true);local.set(name,30);
  const c=new Uint8Array(46+name.length),v=new DataView(c.buffer);
  v.setUint32(0,0x02014b50,true);v.setUint16(4,20,true);v.setUint16(6,20,true);v.setUint16(8,0x800,true);v.setUint32(16,crc,true);v.setUint32(20,bytes.length,true);v.setUint32(24,bytes.length,true);v.setUint16(28,name.length,true);v.setUint32(42,offset,true);c.set(name,46);
  locals.push(local,bytes);central.push(c);offset+=local.length+bytes.length;centralSize+=c.length;
 }
 const end=new Uint8Array(22),e=new DataView(end.buffer);e.setUint32(0,0x06054b50,true);e.setUint16(8,items.length,true);e.setUint16(10,items.length,true);e.setUint32(12,centralSize,true);e.setUint32(16,offset,true);
 return new Blob([...locals,...central,end],{type:'application/zip'});
}
function download(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);}
function canvasBlob(canvas){return new Promise((ok,no)=>canvas.toBlob(b=>b?ok(b):no(Error('Création du PNG impossible.')),'image/png'));}
async function decode(blob){const url=URL.createObjectURL(blob),img=new Image();try{img.src=url;await img.decode();return img;}finally{URL.revokeObjectURL(url);}}
async function asPng(blob){
 if(blob.type==='image/png')return blob;
 const img=await decode(blob),c=document.createElement('canvas'),s=Math.min(1,2400/Math.max(img.naturalWidth,img.naturalHeight));
 c.width=Math.max(1,Math.round(img.naturalWidth*s));c.height=Math.max(1,Math.round(img.naturalHeight*s));
 c.getContext('2d').drawImage(img,0,0,c.width,c.height);
 try{return await canvasBlob(c);}finally{c.width=c.height=1;}
}
function el(tag,text,cls){const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n;}
function button(text,cls='btn secondary'){const n=el('button',text,cls);n.type='button';return n;}
function cropReference(blob){
 return new Promise((resolve,reject)=>{
  const dialog=el('dialog','','group-crop'),heading=el('h2','Extraire une zone du visuel actuel'),help=el('p','Tracez un rectangle autour d’un seul produit. Les parties cachées par un autre produit restent absentes.','helper');
  const area=el('div','','group-crop-area'),img=el('img'),rect=el('div','','group-crop-rect');img.alt='Visuel de départ';rect.hidden=true;area.append(img,rect);
  const actions=el('div','','group-composer-actions'),cancel=button('Annuler'),apply=button('Extraire cette zone','btn primary');apply.disabled=true;actions.append(cancel,apply);dialog.append(heading,help,area,actions);
  const url=URL.createObjectURL(blob),previous=document.activeElement;let start=null,box=null,alive=true;
  function point(e){const r=img.getBoundingClientRect();return {x:clamp((e.clientX-r.left)/r.width,0,1),y:clamp((e.clientY-r.top)/r.height,0,1)};}
  function update(p){if(!start)return;box={x:Math.min(start.x,p.x),y:Math.min(start.y,p.y),w:Math.abs(start.x-p.x),h:Math.abs(start.y-p.y)};rect.hidden=false;Object.assign(rect.style,{left:box.x*100+'%',top:box.y*100+'%',width:box.w*100+'%',height:box.h*100+'%'});apply.disabled=box.w<.01||box.h<.01;}
  area.onpointerdown=e=>{if(!img.naturalWidth)return;start=point(e);area.setPointerCapture?.(e.pointerId);update(start);e.preventDefault();};
  area.onpointermove=e=>{if(start)update(point(e));};area.onpointerup=e=>{if(start)update(point(e));start=null;};area.onpointercancel=()=>{start=null;};
  function finish(value,error){if(!alive)return;alive=false;if(dialog.open)dialog.close();dialog.remove();URL.revokeObjectURL(url);previous?.focus?.();if(error)reject(error);else resolve(value);}
  cancel.onclick=()=>finish(null);dialog.addEventListener('cancel',e=>{e.preventDefault();finish(null);});dialog.addEventListener('close',()=>finish(null));
  apply.onclick=async()=>{if(!box||apply.disabled)return;try{const sx=Math.round(box.x*img.naturalWidth),sy=Math.round(box.y*img.naturalHeight),sw=Math.max(1,Math.round(box.w*img.naturalWidth)),sh=Math.max(1,Math.round(box.h*img.naturalHeight)),s=Math.min(1,2400/Math.max(sw,sh));const c=el('canvas');c.width=Math.max(1,Math.round(sw*s));c.height=Math.max(1,Math.round(sh*s));c.getContext('2d').drawImage(img,sx,sy,sw,sh,0,0,c.width,c.height);const result=await canvasBlob(c);Object.defineProperty(result,'sableCrop',{value:{x:sx,y:sy,w:sw,h:sh}});finish(result);}catch(e){finish(null,e);}};
  img.src=url;document.body.append(dialog);dialog.showModal();
 });
}
function open(options={}){
 if(!root.SablePackshot)return Promise.resolve(null);
 return new Promise(resolve=>{
  const dialog=el('dialog','','group-composer'),heading=el('h2','Composer un lot de visuels'),intro=el('p','Importez les produits séparément, vérifiez chaque détourage, puis ajustez leur disposition. Les images restent locales jusqu’à validation.','helper');
  heading.id='group-composer-title';dialog.setAttribute('aria-labelledby',heading.id);
  const body=el('div','','group-composer-body'),left=el('section','','group-composer-sources'),right=el('section','','group-composer-stage');
  const list=el('div','','group-composer-list'),sourceActions=el('div','','group-composer-actions'),fileLabel=el('label','Importer plusieurs images','btn secondary'),file=el('input');
  file.type='file';file.accept='image/*,.avif,.webp,.heic,.heif';file.multiple=true;file.hidden=true;fileLabel.append(file);
  const add=button('Ajouter un produit'),duplicate=button('Dupliquer le produit sélectionné'),view=button('Voir le montage'),zip=button('Télécharger les PNG séparés (.zip)');zip.disabled=true;sourceActions.append(fileLabel,add,duplicate,zip,view);view.onclick=()=>right.scrollIntoView({behavior:'smooth',block:'start'});
  left.append(el('h3','Images séparées'),el('p','Pour retrouver chaque produit, extrayez sa zone du visuel actuel puis lancez Lens, ou importez les fichiers téléchargés.','helper'),list,sourceActions);
  const search=el('details','','group-composer-search'),searchSummary=el('summary','Recherche du visuel sélectionné avec Google Lens'),searchHost=el('div');search.append(searchSummary,searchHost);
  const canvas=el('canvas','','group-composer-canvas');canvas.width=WIDTH;canvas.height=HEIGHT;canvas.setAttribute('aria-label','Aperçu du montage, déplacez les produits par glissement');
  const ctx=canvas.getContext('2d'),layoutActions=el('div','','group-composer-actions'),reset=button('Espacer automatiquement'),back=button('Reculer le calque'),front=button('Avancer le calque');
  layoutActions.append(reset,back,front);
  const settings=el('div','','group-composer-settings');
  function slider(label,min,max,value,step){const row=el('label',label+' '),input=el('input'),out=el('output',String(value));input.type='range';input.min=String(min);input.max=String(max);input.step=String(step);input.value=String(value);row.append(out,input);settings.append(row);return {input,out};}
  const overlap=slider('Chevauchement (%)',0,65,20,1),size=slider('Taille du produit sélectionné (%)',50,150,100,1),x=slider('Position horizontale (%)',0,100,50,1),y=slider('Position verticale (%)',0,100,50,1);
  overlap.input.value=String(clamp(Number(options.overlap??20),0,65));overlap.out.textContent=overlap.input.value;
  const shadowLabel=el('label'),shadow=el('input');shadow.type='checkbox';shadow.checked=options.shadow!==false;shadowLabel.append(shadow,document.createTextNode(' Ajouter une ombre portée'));settings.append(shadowLabel);
  const status=el('p','','helper');status.setAttribute('role','status');
  const sourcesLink=button('Revenir aux images');sourcesLink.onclick=()=>left.scrollIntoView({behavior:'smooth',block:'start'});
  const touchMove=button('Déplacer au doigt');
  let touchDragging=false;
  function setTouchMove(value){touchDragging=value;canvas.classList?.toggle?.('is-dragging',value);touchMove.setAttribute('aria-pressed',String(value));touchMove.textContent=value?'Terminer le déplacement':'Déplacer au doigt';}
  setTouchMove(false);touchMove.onclick=()=>setTouchMove(!touchDragging);
  const moveActions=el('div','','group-composer-actions group-composer-move-actions');moveActions.append(touchMove);
  right.append(el('h3','Aperçu du montage'),moveActions,canvas,layoutActions,settings,el('p','Glissez un produit pour le déplacer. Le chevauchement automatique replace les produits.','helper'),sourcesLink);
  body.append(left,right,search);
  const actions=el('div','','group-composer-actions group-composer-footer'),cancel=button('Annuler'),downloadAll=button('Télécharger le montage PNG'),apply=button('Utiliser ce montage','btn primary');
  apply.disabled=downloadAll.disabled=true;actions.append(cancel,downloadAll,apply);dialog.append(heading,intro,body,status,actions);
  let alive=true,selected=0,nextId=1,layers=[],searchView=null,searchId=null,drag=null,frame=0,composite=null,revision=0;
  const previous=document.activeElement,reference=options.reference||null;
  function newLayer(name){return {id:nextId++,name:String(name||'Produit '+(layers.length+1)).slice(0,100),original:null,blob:null,image:null,pose:null,scale:1,shadow:true,rev:0,thumb:'',credit:'',source:'',status:'Importer une image ou rechercher le produit.'};}
  const restoring=Array.isArray(options.draft)&&options.draft.length>0;
  const initial=restoring?options.draft.slice(0,MAX):Array.isArray(options.items)?options.items.slice(0,MAX):[];
  for(let i=0;i<Math.max(3,initial.length);i++)layers.push(newLayer(initial[i]?.name||'Produit '+(i+1)));
  selected=layers[0].id;
  function current(){return layers.find(l=>l.id===selected);}
  function ready(){return layers.filter(l=>l.image&&l.pose);}
  function invalidate(){revision++;composite=null;apply.disabled=downloadAll.disabled=true;}
  function paint(){
   if(!alive||frame)return;frame=requestAnimationFrame(()=>{frame=0;if(!alive)return;drawLayers(ctx,layers,shadow.checked);
    const l=current();if(l?.pose&&l.image){const r=layerRect(l.pose,l.scale);ctx.save();ctx.strokeStyle='#28734f';ctx.lineWidth=3;ctx.setLineDash([12,8]);ctx.strokeRect(r.x*WIDTH,r.y*HEIGHT,r.w*WIDTH,r.h*HEIGHT);ctx.restore();}
   });
  }
  function repack(){
   const list=layers.filter(l=>l.image),poses=layeredLayout(list.map(l=>({width:l.image.naturalWidth,height:l.image.naturalHeight})),Number(overlap.input.value)/100);
   list.forEach((l,i)=>{l.pose=poses[i];l.scale=1;});invalidate();syncControls();paint();
  }
  function syncControls(){
   const l=current(),index=layers.indexOf(l);if(l?.pose){const r=layerRect(l.pose,l.scale);l.pose.x=r.cx;l.pose.y=r.cy;}size.input.disabled=x.input.disabled=y.input.disabled=!l?.image;
   size.input.value=String(Math.round((l?.scale||1)*100));x.input.value=String(Math.round((l?.pose?.x||.5)*100));y.input.value=String(Math.round((l?.pose?.y||.5)*100));
   for(const c of [size,x,y,overlap])c.out.textContent=c.input.value;
   back.disabled=!l?.image||index<=0;front.disabled=!l?.image||index>=layers.length-1;
   add.disabled=layers.length>=MAX;duplicate.disabled=!l?.blob||(layers.length>=MAX&&!layers.some(a=>!a.original&&!a.blob));zip.disabled=!layers.some(a=>a.blob)||layers.some(a=>a.original&&!a.blob);
   apply.disabled=downloadAll.disabled=!ready().length||layers.some(a=>a.original&&!a.blob);
  }
  function closeSearch(){searchView?.destroy();searchView=null;searchId=null;searchHost.replaceChildren();search.open=false;}
  function choose(id){if(id===selected)return;selected=id;closeSearch();renderList();syncControls();paint();}
  function renderList(){
   list.replaceChildren();
   layers.forEach(l=>{
    const row=el('div','','group-composer-row'+(l.id===selected?' selected':'')),pick=button(l.name,'btn secondary');pick.setAttribute('aria-pressed',String(l.id===selected));pick.onclick=()=>choose(l.id);
    const thumb=el('img');thumb.alt='';thumb.hidden=!l.thumb;if(l.thumb)thumb.src=l.thumb;
    const desc=el('small',l.status,'helper'),remove=button('Retirer','text-btn danger');remove.disabled=layers.length<=1;
    remove.onclick=()=>{l.rev++;if(l.thumb)URL.revokeObjectURL(l.thumb);layers=layers.filter(a=>a!==l);if(selected===l.id){selected=layers[0].id;closeSearch();}repack();renderList();};
    row.append(thumb,pick,desc,remove);list.append(row);
   });
  }
  function setImage(l,blob){
   if(l.thumb)URL.revokeObjectURL(l.thumb);l.thumb=URL.createObjectURL(blob);
  }
  async function prepare(l,blob,name,meta={}){
   const rev=++l.rev;l.status='Détourage automatique en cours…';l.original=blob;l.blob=null;l.image=null;l.hitMap=null;l.pose=null;if(l.thumb){URL.revokeObjectURL(l.thumb);l.thumb='';}invalidate();renderList();syncControls();paint();
   try{
    const normalized=await root.SablePackshot.normalizeImage(blob);if(!alive||rev!==l.rev)return;
    l.original=normalized.blob;if(name)l.name=String(name).replace(/\.[^.]+$/,'').slice(0,100);
    l.credit=String(meta.credit||'').slice(0,170);l.source=String(meta.sourcePage||'').slice(0,350);
    const out=await root.SablePackshot.processBlob(l.original,{tolerance:36,shadow:false});if(!alive||rev!==l.rev)return;
    if(out.kind==='original'){l.status=out.reason+' Réglez le détourage ou utilisez l’original.';renderList();syncControls();return;}
    await setPrepared(l,out.blob,rev,out.kind==='transparent'?'Image transparente prête.':'Détourage automatique prêt.');
   }catch(e){if(alive&&rev===l.rev){l.status=e.message||'Image illisible.';renderList();syncControls();}}
  }
  async function setPrepared(l,blob,rev,status){
   const png=await asPng(blob),image=await decode(png);if(!alive||rev!==l.rev)return;
   l.blob=png;l.image=image;l.hitMap=alphaHitMap(image);l.status=status;setImage(l,png);repack();renderList();
  }
  async function adjust(manual=false,ai=false,isolate=false){
   const l=current();if(!l?.original)return;
   try{
    let out;
    if(manual)out=await root.SableVisualReview.open(l.original,{manual:true,title:l.name,shadow:false});
    else if(root.SableCutoutPreview){const chosen=await root.SableCutoutPreview.open(l.original,{tolerance:l.tolerance??36,shadow:false,preferAI:ai,startPicking:isolate});out=chosen?{...chosen.result,tolerance:chosen.tolerance}:null;}
    else out=await root.SableVisualReview.open(l.original,{title:l.name,shadow:false});
    if(!alive||!out)return;if(out.kind==='original'){status.textContent='Original conservé. Utilisez « Utiliser l’original » pour l’ajouter.';return;}
    l.tolerance=out.tolerance??l.tolerance;const rev=++l.rev;await setPrepared(l,out.blob,rev,manual?'Contour manuel prêt.':'Détourage réglé.');
   }catch(e){if(alive)status.textContent=e.message;}
  }
  const tools=el('div','','group-composer-actions'),name=el('input'),nameLabel=el('label','Nom du produit sélectionné '),google=el('a','Chercher sur Google Images ↗','btn secondary');
  name.type='text';name.maxLength=100;nameLabel.append(name);google.target='_blank';google.rel='noopener noreferrer';
  const crop=button('Extraire une zone du visuel actuel'),lens=button('Rechercher avec Lens'),tune=button('Régler le détourage'),manual=button('Tracer le contour'),original=button('Utiliser l’original'),saveOne=button('Télécharger ce PNG'),saveSource=button('Télécharger la source');
  const ai=button('Détourer avec BiRefNet_HR','btn primary'),isolate=button('Isoler un produit au toucher'),aiHelp=el('small','BiRefNet_HR utilise la démo publique Hugging Face après autorisation.','helper');
  tools.append(ai,aiHelp,isolate,crop,lens,tune,manual,original,saveOne,saveSource,google);left.insertBefore(nameLabel,list);left.insertBefore(tools,sourceActions);
  if(root.SableBirefnet){const hr=el('div');left.insertBefore(hr,tools);root.SableBirefnet.mountControl(hr);}
  const one=el('label','Importer pour le produit sélectionné','btn secondary'),oneFile=el('input');oneFile.type='file';oneFile.accept=file.accept;oneFile.hidden=true;one.append(oneFile);tools.append(one);
  function updateTools(){
   const l=current();if(!l)return;name.value=l.name;google.href='https://www.google.com/search?tbm=isch&q='+encodeURIComponent(l.name+' photo produit');
   crop.disabled=!reference;lens.disabled=!root.SableVisualSearch||!(l.original||reference);ai.disabled=!l.original||!root.SableBirefnet;isolate.disabled=tune.disabled=manual.disabled=original.disabled=!l.original;saveOne.disabled=!l.blob;saveSource.disabled=!l.original;
  }
  const oldRenderList=renderList;
  // Refresh selection controls whenever the list changes.
  renderList=function(){oldRenderList();updateTools();};
  name.oninput=()=>{const l=current();if(!l)return;l.name=name.value.slice(0,100);google.href='https://www.google.com/search?tbm=isch&q='+encodeURIComponent(l.name+' photo produit');};
  name.onchange=()=>renderList();
  add.onclick=()=>{if(layers.length>=MAX)return;const l=newLayer();layers.push(l);choose(l.id);syncControls();};
  duplicate.onclick=()=>{
   const a=current();if(!a?.blob)return;
   let l=layers.find(v=>!v.original&&!v.blob);if(!l){if(layers.length>=MAX)return;l=newLayer(a.name);layers.push(l);}
   Object.assign(l,{name:a.name,original:a.original,blob:a.blob,image:a.image,hitMap:a.hitMap,credit:a.credit,source:a.source,tolerance:a.tolerance,shadow:a.shadow,status:'Produit dupliqué.'});
   setImage(l,l.blob);selected=l.id;closeSearch();repack();renderList();
  };
  oneFile.onchange=()=>{const f=oneFile.files?.[0],l=current();oneFile.value='';if(f&&l)prepare(l,f,f.name);};
  file.onchange=async()=>{
   const files=[...(file.files||[])];file.value='';let skipped=0;
   for(const f of files){if(!alive)return;let l=layers.find(a=>!a.original&&!a.image);if(!l&&layers.length<MAX){l=newLayer();layers.push(l);}if(!l){skipped++;continue;}await prepare(l,f,f.name);}
   if(skipped)status.textContent=skipped+' image(s) ignorée(s), limite de 8 produits.';
  };
  crop.onclick=async()=>{const l=current();if(!l||!reference)return;try{const blob=await cropReference(reference);if(blob&&alive)await prepare(l,blob,l.name);}catch(e){if(alive)status.textContent=e.message;}};
  ai.onclick=async()=>{if(await root.SableBirefnet?.ensureEnabled())await adjust(false);};isolate.onclick=()=>adjust(false,false,true);tune.onclick=()=>adjust(false);manual.onclick=()=>adjust(true);
  original.onclick=async()=>{const l=current();if(!l?.original)return;try{await setPrepared(l,l.original,++l.rev,'Original conservé à votre demande.');}catch(e){status.textContent=e.message;}};
  saveOne.onclick=()=>{const l=current();if(l?.blob)download(l.blob,safeName(l.name)+'.png');};
  saveSource.onclick=()=>{const l=current();if(!l?.original)return;const ext=l.original.type==='image/jpeg'?'jpg':l.original.type==='image/webp'?'webp':l.original.type==='image/gif'?'gif':'png';download(l.original,safeName(l.name)+'-source.'+ext);};
  lens.onclick=()=>{
   const l=current();if(!l||!root.SableVisualSearch)return;closeSearch();search.open=true;searchId=l.id;
   searchView=root.SableVisualSearch.mount(searchHost,()=>l.original||reference,prepared=>{
    if(!alive||searchId!==l.id||!prepared.blob)return;
    const rev=++l.rev;l.original=prepared.blob;l.source=prepared.sourcePage||'';l.credit=prepared.credit||'';l.shadow=!prepared.shadowAdded;
    setPrepared(l,prepared.blob,rev,'Visuel sélectionné dans Lens.').then(()=>{if(alive)closeSearch();}).catch(e=>{status.textContent=e.message;});
   },{originalLabel:'Référence du produit',allowOriginal:true});
  };
  overlap.input.oninput=()=>{overlap.out.textContent=overlap.input.value;repack();};
  size.input.oninput=()=>{const l=current();if(!l?.pose)return;l.scale=Number(size.input.value)/100;invalidate();syncControls();paint();};
  for(const [control,key] of [[x,'x'],[y,'y']])control.input.oninput=()=>{const l=current();if(!l?.pose)return;l.pose[key]=Number(control.input.value)/100;invalidate();syncControls();paint();};
  shadow.onchange=()=>{invalidate();syncControls();paint();};
  reset.onclick=repack;
  function move(delta){const i=layers.indexOf(current()),j=i+delta;if(i<0||j<0||j>=layers.length)return;[layers[i],layers[j]]=[layers[j],layers[i]];invalidate();syncControls();paint();renderList();}
  back.onclick=()=>move(-1);front.onclick=()=>move(1);
  function pointer(e){const r=canvas.getBoundingClientRect();return {x:clamp((e.clientX-r.left)/r.width,0,1),y:clamp((e.clientY-r.top)/r.height,0,1)};}
  let tap=null;
  canvas.onpointerdown=e=>{
   const p=pointer(e),l=hitTest(layers,p.x,p.y);if(!l)return;
   if(e.pointerType==='touch'&&!touchDragging){tap={id:l.id,x:e.clientX,y:e.clientY};return;}
   choose(l.id);const r=layerRect(l.pose,l.scale);drag={id:l.id,dx:p.x-r.cx,dy:p.y-r.cy};canvas.setPointerCapture?.(e.pointerId);e.preventDefault();
  };
  canvas.onpointermove=e=>{if(tap&&Math.hypot(e.clientX-tap.x,e.clientY-tap.y)>10)tap=null;if(!drag)return;const l=layers.find(a=>a.id===drag.id);if(!l?.pose)return;const p=pointer(e);l.pose.x=p.x-drag.dx;l.pose.y=p.y-drag.dy;const r=layerRect(l.pose,l.scale);l.pose.x=r.cx;l.pose.y=r.cy;invalidate();syncControls();paint();};
  canvas.onpointerup=()=>{if(tap)choose(tap.id);tap=null;drag=null;};canvas.onpointercancel=()=>{tap=null;drag=null;};
  async function getComposite(){
   if(composite)return composite;
   const c=el('canvas');c.width=WIDTH;c.height=HEIGHT;drawLayers(c.getContext('2d'),layers,shadow.checked);const b=await canvasBlob(c);c.width=c.height=1;return b;
  }
  zip.onclick=async()=>{try{zip.disabled=true;const items=layers.filter(l=>l.blob).map(l=>({name:l.name,blob:l.blob}));download(await zipPngs(items),'visuels-separes.zip');}catch(e){status.textContent=e.message;}finally{syncControls();}};
  downloadAll.onclick=async()=>{const rev=revision;try{const b=await getComposite();if(alive&&rev===revision)download(b,'montage-produits.png');}catch(e){status.textContent=e.message;}};
  apply.onclick=async()=>{const rev=revision;apply.disabled=true;try{const blob=await getComposite();if(!alive||rev!==revision)return;
   finish({blob,width:WIDTH,height:HEIGHT,kind:'cutout',shadowAdded:shadow.checked,isOriginal:false,title:options.title||'Montage de produits',
    visualSources:layers.filter(l=>l.blob).map(l=>({name:l.name,credit:l.credit,source:l.source})),
    compositionOverlap:Number(overlap.input.value),compositionShadow:shadow.checked,compositionDraft:layers.filter(l=>l.blob).map(l=>({name:l.name,original:l.original,blob:l.blob,pose:{...l.pose},scale:l.scale,shadow:l.shadow,credit:l.credit,source:l.source,tolerance:l.tolerance}))});
  }catch(e){status.textContent=e.message;syncControls();}};
  function finish(out){if(!alive)return;alive=false;closeSearch();if(frame)cancelAnimationFrame(frame);for(const l of layers){l.rev++;if(l.thumb)URL.revokeObjectURL(l.thumb);}if(dialog.open)dialog.close();dialog.remove();previous?.focus?.();resolve(out);}
  cancel.onclick=()=>finish(null);dialog.addEventListener('cancel',e=>{e.preventDefault();finish(null);});dialog.addEventListener('close',()=>finish(null));
  document.body.append(dialog);dialog.showModal();renderList();syncControls();paint();
  if(restoring){
   const restoreLayers=layers.slice(0,initial.length);
   (async()=>{
    try{
     const images=await Promise.all(initial.map(item=>decode(item.blob)));
     if(!alive||restoreLayers.some(l=>l.rev))return;
     restoreLayers.forEach((l,i)=>{const a=initial[i];Object.assign(l,{original:a.original||a.blob,blob:a.blob,image:images[i],hitMap:alphaHitMap(images[i]),pose:{...a.pose},scale:a.scale||1,shadow:a.shadow,credit:a.credit||'',source:a.source||'',tolerance:a.tolerance,status:'Montage restauré.'});setImage(l,a.blob);});
     invalidate();renderList();syncControls();paint();
    }catch(e){if(alive)status.textContent=e.message||'Restauration impossible.';}
   })();
  }else initial.forEach((item,i)=>{if(item?.blob)prepare(layers[i],item.blob,item.name,{credit:item.credit,sourcePage:item.source});});
 });
}
root.SableGroupComposer={open,cropReference,layeredLayout,layerRect,hitTest,drawLayers,zipPngs,crc32};
})(globalThis);



