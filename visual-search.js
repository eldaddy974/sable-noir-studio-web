/* Optional Google Lens search. Only an explicitly selected image is sent. */
(function(root){
'use strict';
const request=(path,init)=>root.StudioCloud?root.StudioCloud.request(path,init):fetch(path,init);
const lensCache=new WeakMap();
function element(tag,text,cls){const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n;}
function httpsURL(raw){try{const u=new URL(String(raw||''));return u.protocol==='https:'&&!u.username&&!u.password?u.href:'';}catch{return '';}}
function sourceImageURL(c){
 const url=httpsURL(c.originalURL);if(!url||url===httpsURL(c.thumbnailURL))return '';
 const host=new URL(url).hostname.toLowerCase();
 // Lens and SerpApi thumbnails are previews and cannot establish source quality.
 if(/(^|\.)(?:gstatic\.com|googleusercontent\.com|serpapi\.com)$/.test(host)||/(^|\.)google\.[a-z.]+$/.test(host))return '';
 return url;
}
function pixelCount(c){
 const w=Number(c?.width),h=Number(c?.height);
 return Number.isInteger(w)&&Number.isInteger(h)&&w>0&&h>0&&w<=20000&&h<=20000?w*h:0;
}
function sortCandidates(rows,order='pixels-desc'){
 return rows.map((c,i)=>({c,i})).sort((a,b)=>{
  if(order==='relevance')return a.i-b.i;
  const x=pixelCount(a.c),y=pixelCount(b.c);
  if(!x||!y)return x? -1:y?1:a.i-b.i;
  return (order==='pixels-asc'?x-y:y-x)||a.i-b.i;
 }).map(x=>x.c);
}
function dimensionLabel(c){
 if(!pixelCount(c))return c.dimensionSource==='pending'?'Mesure des dimensions…':'Dimensions inconnues';
 const n=new Intl.NumberFormat('fr-FR');
 return c.width+' × '+c.height+' px · '+n.format(pixelCount(c))+' pixels'+(c.dimensionSource==='measured'?' · mesurés':' · annoncés');
}
// Measure only results without dimensions. A normal image load can read natural
// dimensions without granting canvas access. The signed proxy is the fallback.
async function measureDimensions(c,isCurrent){
 const url=sourceImageURL(c);
 if(url){
  try{
   const im=await new Promise((ok,no)=>{
    const image=new Image(),timer=setTimeout(()=>{image.src='';no(Error('Source indisponible.'));},7000);
    image.referrerPolicy='no-referrer';
    image.onload=()=>{clearTimeout(timer);ok(image);};image.onerror=()=>{clearTimeout(timer);no(Error('Source indisponible.'));};image.src=url;
   });
   const size={width:im.naturalWidth,height:im.naturalHeight};if(pixelCount(size))return size;
  }catch{}
 }
 if(!isCurrent()||!c.token||c.proxyAvailable===false)throw Error('Dimensions indisponibles.');
 const r=await request('/api/google-lens-image?'+new URLSearchParams({token:c.token}),typeof AbortSignal!=='undefined'&&typeof AbortSignal.timeout==='function'?{signal:AbortSignal.timeout(15000)}:{});
 if(!r.ok)throw Error('Dimensions indisponibles.');
 const blob=await r.blob();if(!/^image\/(?:png|jpeg|webp|avif)$/i.test(blob.type)||blob.size>12*1024*1024)throw Error('Source invalide.');
 const im=await decodeBlob(blob),size={width:im.naturalWidth,height:im.naturalHeight};
 if(!pixelCount(size))throw Error('Dimensions indisponibles.');return size;
}
function decodeBlob(blob){return new Promise((resolve,reject)=>{
 const url=URL.createObjectURL(blob),im=new Image();
 const done=()=>URL.revokeObjectURL(url);
 im.onload=()=>{done();resolve(im);};im.onerror=()=>{done();reject(Error('Image illisible.'));};im.src=url;
});}
async function searchJPEG(blob){
 const im=await decodeBlob(blob),scale=Math.min(1,1500/Math.max(im.naturalWidth,im.naturalHeight));
 const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(im.naturalWidth*scale));canvas.height=Math.max(1,Math.round(im.naturalHeight*scale));
 const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(im,0,0,canvas.width,canvas.height);
 for(const quality of [.86,.70,.52,.35]){
  const out=await new Promise(r=>canvas.toBlob(r,'image/jpeg',quality));
  if(out&&out.size<=480000){canvas.width=canvas.height=1;return out;}
 }
 canvas.width=canvas.height=1;throw Error('Le visuel est trop volumineux pour la recherche.');
}
async function directImage(raw){
 const url=httpsURL(raw);if(!url)throw Error('Fichier source indisponible.');
 const im=await new Promise((resolve,reject)=>{
  const image=new Image(),timer=setTimeout(()=>{image.src='';reject(Error('Source indisponible.'));},7000);
  image.crossOrigin='anonymous';image.referrerPolicy='no-referrer';
  image.onload=()=>{clearTimeout(timer);resolve(image);};image.onerror=()=>{clearTimeout(timer);reject(Error('Source indisponible.'));};image.src=url;
 });
 const w=im.naturalWidth,h=im.naturalHeight;
 if(!w||!h||w*h>16000000||Math.max(w,h)>4096)throw Error('Dimensions de la source non prises en charge.');
 const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;canvas.getContext('2d').drawImage(im,0,0);
 try{return await new Promise((ok,no)=>canvas.toBlob(b=>b?ok(b):no(Error('Source inaccessible.')),'image/png'));}
 finally{canvas.width=canvas.height=1;}
}
async function inspect(blob,options={}){
 if(!blob||!blob.size||blob.size>30*1024*1024)throw Error('Choisissez une image de 30 Mo maximum.');
 // Identify the actual bytes even when a server supplies a generic or incorrect MIME type.
 const bytes=new Uint8Array(await blob.slice(0,4096).arrayBuffer());
 const type=root.SablePackshot?.detectImageType(bytes)||'';
 if(!['image/png','image/jpeg','image/webp','image/avif','image/gif'].includes(type))throw Error('Le fichier reçu n’est pas un JPEG, PNG, WebP, AVIF ou GIF valide.');
 if(blob.type!==type)blob=new Blob([blob],{type});
 const im=await decodeBlob(blob),width=im.naturalWidth,height=im.naturalHeight;
 const minDimension=Math.max(1,Number(options.minDimension)||800);
 if(!width||!height||Math.max(width,height)<minDimension)throw Error('Cette source fait '+width+' × '+height+' px. Choisissez un fichier de meilleure définition.');
 if(width*height>16000000||Math.max(width,height)>4096)throw Error('Dimensions de la source trop grandes.');
 if(type==='image/webp'||type==='image/avif'||type==='image/gif'){
  const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;canvas.getContext('2d').drawImage(im,0,0);
  try{blob=await new Promise((ok,no)=>canvas.toBlob(b=>b&&b.size<=30*1024*1024?ok(b):no(Error('Image convertie trop volumineuse.')),'image/png'));}
  finally{canvas.width=canvas.height=1;}
 }
 return {blob,width,height,format:type,converted:type==='image/webp'||type==='image/avif'||type==='image/gif'};
}
async function originalFor(c){
 const url=sourceImageURL(c);
 if(url){try{return await directImage(url);}catch{}}
 if(!c.token||c.proxyAvailable===false)throw Error('Le site bloque le téléchargement direct. Ouvrez le fichier source et importez-le depuis votre appareil.');
 const r=await request('/api/google-lens-image?'+new URLSearchParams({token:c.token}));
 if(!r.ok){let data;try{data=await r.json();}catch{}throw Error(data?.error||'Source inaccessible. Ouvrez le site source et importez son fichier.');}
 return r.blob();
}
function mount(host,getBlob,onSelect,options={}){
 let alive=true,busy=false,generation=0;
 let rows=[],cards=[],order='pixels-desc';
 const panel=element('section','','visual-search'),title=element('h3','1. Rechercher un visuel');
 const note=element('p','Le visuel sélectionné est envoyé à SerpApi et Google. Une recherche peut utiliser deux crédits SerpApi. Vérifiez le produit et les droits avant de choisir une source.','helper');
 const start=element('button','Envoyer ce visuel à Google Lens','btn primary wide');start.type='button';start.setAttribute('data-lens-start','');
 const status=element('p','','helper');status.setAttribute('role','status');
 const tools=element('div','','visual-search-tools'),sortLabel=element('label','Trier les résultats par');
 const sort=element('select');sort.setAttribute('aria-label','Trier les résultats Lens');
 for(const [value,label] of [['pixels-desc','Nombre de pixels décroissant'],['pixels-asc','Nombre de pixels croissant'],['relevance','Pertinence Google']]){
  const option=element('option',label);option.value=value;sort.append(option);
 }
 sort.value=order;sortLabel.append(sort);const measureStatus=element('p','','helper');measureStatus.setAttribute('role','status');
 tools.append(sortLabel,measureStatus);tools.hidden=true;
 const list=element('div','','visual-search-results');
 const manual=element('label','Importer un fichier source depuis l’appareil','btn secondary');
 const file=element('input');file.type='file';file.accept='image/png,image/jpeg,image/webp,image/avif,image/gif';file.hidden=true;manual.append(file);
 const manualLens=element('a','Ouvrir Google Lens manuellement ↗');manualLens.href='https://lens.google.com/';manualLens.target='_blank';manualLens.rel='noopener noreferrer';
 const manualHelp=element('p','Vous pouvez aussi rechercher manuellement dans Google Lens, enregistrer le fichier source puis l’importer ici sans utiliser de crédit SerpApi.','helper');
 const compareHost=element('div');
 const manualDetails=element('details'),manualSummary=element('summary','Importer une source manuellement');manualDetails.append(manualSummary,manualLens,manualHelp,manual);
 panel.append(title,note,start,status,compareHost);
 if(options.actions)panel.append(options.actions);
 panel.append(tools,list,manualDetails);host.append(panel);
 const compare=root.SableVisualCompare?.mount(compareHost,getBlob,source=>{
  if(!alive)return;
  onSelect(source);status.textContent='Visuel préparé sélectionné · '+source.width+' × '+source.height+' px.';
 },{...options,onPreview:source=>options.onPreview?.(source)});
 function setBusy(v){busy=v;start.disabled=v;file.disabled=v;for(const b of list.querySelectorAll('button'))b.disabled=v;}
 async function select(blob,meta){
  const current=generation;
  setBusy(true);status.textContent='Vérification de la définition réelle…';
  try{
   const source=await inspect(blob,{minDimension:1});if(!alive||current!==generation)return;
   if(!compare)throw Error('Comparatif indisponible. Actualisez le Studio.');
   compare.setCandidate({...source,...meta});status.textContent='Visuel affiché dans le comparatif · '+source.width+' × '+source.height+' px.';
   compare.show();return source;
  }catch(e){if(alive&&current===generation)status.textContent=e.message;}finally{if(alive&&current===generation)setBusy(false);}
 }
 function reorder(){
  const active=document.activeElement,restore=active&&list.contains?.(active);
  const byCandidate=new Map(cards.map(x=>[x.c,x.card]));
  list.replaceChildren(...sortCandidates(rows,order).map(c=>byCandidate.get(c)));
  if(restore)active.focus({preventScroll:true});
 }
 sort.onchange=()=>{order=sort.value;reorder();};
 async function measureMissing(current){
  const pending=rows.filter(c=>!pixelCount(c));let done=0,next=0;
  const update=()=>{measureStatus.textContent=pending.length?(done<pending.length?'Mesure des dimensions manquantes · '+done+'/'+pending.length:'Mesure terminée. Les dimensions indisponibles restent en fin de liste.'):'Les dimensions sont indiquées par Google.';};
  update();
  const valid=()=>alive&&current===generation;
  async function worker(){
   while(valid()&&next<pending.length){
    const c=pending[next++];
    try{const size=await measureDimensions(c,valid);if(!valid())return;Object.assign(c,size,{dimensionSource:'measured'});}
    catch{if(!valid())return;c.dimensionSource='unavailable';}
    if(!valid())return;
    cards.find(x=>x.c===c).dimensions.textContent=dimensionLabel(c);
    done++;update();if(order!=='relevance')reorder();
   }
  }
  await Promise.all(Array.from({length:Math.min(3,pending.length)},()=>worker()));
 }
 function render(candidates,current){
  rows=candidates.map(c=>({...c,dimensionSource:pixelCount(c)?'announced':'pending'}));cards=[];
  for(const c of rows){
   const card=element('article','','visual-search-card'),thumb=httpsURL(c.thumbnailURL);
   let thumbButton=null;
   if(thumb){thumbButton=element('button','','visual-search-thumb');thumbButton.type='button';thumbButton.setAttribute('aria-label','Choisir '+c.title);const img=element('img');img.src=thumb;img.alt='Aperçu de la source';img.loading='lazy';img.referrerPolicy='no-referrer';img.onerror=()=>{img.hidden=true;};thumbButton.append(img);card.append(thumbButton);}
   const dimensions=element('small',dimensionLabel(c),'visual-search-dimensions');
   card.append(element('strong',c.title),dimensions,element('small',(c.match==='exact'?'Correspondance exacte':'Visuel proche')+' · '+c.source));
   const source=httpsURL(c.sourcePage),original=sourceImageURL(c);
   if(original||source){const a=element('a',original?'Ouvrir le fichier source ↗':'Ouvrir la page source ↗');a.href=original||source;a.target='_blank';a.rel='noopener noreferrer';card.append(a);}
   const importLabel=element('label','Importer ce fichier source','btn secondary'),importFile=element('input');
   importFile.type='file';importFile.accept='image/png,image/jpeg,image/webp,image/avif,image/gif';importFile.hidden=true;importLabel.append(importFile);importLabel.style.display='none';
   importFile.onchange=async()=>{
    const f=importFile.files?.[0];importFile.value='';if(!f||busy)return;
    const current=generation;setBusy(true);
    try{const sourceImage=await select(f,{title:c.title,sourcePage:source});if(sourceImage&&alive&&current===generation)status.textContent='Fichier importé · '+sourceImage.width+' × '+sourceImage.height+' px.';}
    finally{if(alive&&current===generation)setBusy(false);}
   };
   const use=element('button','Choisir ce visuel','btn secondary');use.type='button';use.setAttribute('aria-pressed','false');
   use.onclick=async()=>{if(busy)return;const current=generation;setBusy(true);status.textContent='Récupération du fichier source pour le comparatif…';
    compare?.clearCandidate();
    compare?.loading(c.title);
    for(const b of list.querySelectorAll('[data-choose-visual]'))b.setAttribute('aria-pressed',String(b===use));
    try{
     const blob=await originalFor(c);if(!alive||current!==generation)return;
     const announced={width:c.width,height:c.height};
     const measured=await select(blob,{title:c.title,sourcePage:source});if(!measured||!alive||current!==generation)return;
     Object.assign(c,{width:measured.width,height:measured.height,dimensionSource:'measured'});
     dimensions.textContent=dimensionLabel(c);
     if(pixelCount(announced)&&pixelCount(measured)<pixelCount(announced)*.8){
      status.textContent='Fichier reçu · '+measured.width+' × '+measured.height+' px. La définition est inférieure à celle annoncée par Lens. Vérifiez le visuel avant de le choisir.';
     }
    }catch(e){if(alive&&current===generation){compare?.unavailable();importLabel.style.display='';status.textContent=e.message+' Aucun aperçu ne sera utilisé comme fichier source.';}}
    finally{if(alive&&current===generation)setBusy(false);}
   };use.setAttribute('data-choose-visual','');if(thumbButton)thumbButton.onclick=()=>use.onclick();card.append(use,importLabel);cards.push({c,card,dimensions});
  }
  tools.hidden=!rows.length;reorder();void measureMissing(current);
 }
 start.onclick=async()=>{
  if(busy)return;const current=++generation;setBusy(true);rows=[];cards=[];tools.hidden=true;list.replaceChildren();status.textContent='Recherche Google Lens en cours…';
  try{
   const original=await getBlob();if(!alive||current!==generation)return;
   const cached=lensCache.get(original);let data;
   if(cached&&Date.now()-cached.time<10*60*1000){data=cached.data;}
   else{
    const blob=await searchJPEG(original);if(!alive||current!==generation)return;
    const r=await request('/api/google-lens',{method:'POST',headers:{'Content-Type':'image/jpeg'},body:blob});
    try{data=await r.json();}catch{}
    if(!r.ok)throw Error(data?.error||'Recherche Google Lens indisponible.');
    if(!alive||current!==generation)return;
    if(data&&!data.partial)lensCache.set(original,{time:Date.now(),data});
   }
   if(!alive||current!==generation)return;
   const rows=Array.isArray(data?.candidates)?data.candidates:[];
   render(rows,current);status.textContent=rows.length?rows.length+' résultat(s). Ouvrez la source ou vérifiez son fichier original.'+(data.partial?' Recherche partielle.':''):'Aucune correspondance trouvée. Vous pouvez importer une source depuis votre appareil.';
  }catch(e){if(alive&&current===generation)status.textContent=e.message;}finally{if(alive&&current===generation)setBusy(false);}
 };
 file.onchange=()=>{const f=file.files?.[0];file.value='';if(f&&!busy)return select(f,{title:f.name,sourcePage:''});};
 return {refresh(){compare?.refresh();},preview(source){compare?.setCandidate(source);compare?.show();},reset(){generation++;rows=[];cards=[];tools.hidden=true;compare?.reset();list.replaceChildren();status.textContent='';setBusy(false);},destroy(){alive=false;generation++;compare?.destroy();if(options.actions)host.after(options.actions);panel.remove();}};
}
root.SableVisualSearch={mount,inspect,sortCandidates,pixelCount};
})(globalThis);



