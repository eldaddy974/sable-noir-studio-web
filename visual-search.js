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
function qualityRank(c){
 return c.sourceCheck==='verified'?0:c.sourceCheck==='unavailable'?2:1;
}
function sortCandidates(rows,order='pixels-desc'){
 return rows.map((c,i)=>({c,i})).sort((a,b)=>{
  if(order==='relevance')return a.i-b.i;
  if(order==='quality'){
   const rank=qualityRank(a.c)-qualityRank(b.c);if(rank)return rank;
   if(a.c.sourceCheck==='verified'&&b.c.sourceCheck==='verified'){
    const score=(b.c.qualityScore||0)-(a.c.qualityScore||0);if(score)return score;
   }
   if(a.c.match!==b.c.match)return a.c.match==='exact'?-1:b.c.match==='exact'?1:a.i-b.i;
  }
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
// A score is a visual aid. It does not confirm the product or its usage rights.
function qualityMetrics(width,height,rgba,w,h,match){
 if(!width||!height||w<3||h<3||rgba.length!==w*h*4)return null;
 const gray=new Float64Array(w*h),corners=[0,w-1,(h-1)*w,w*h-1],background=[];
 for(let k=0;k<3;k++){
  const values=corners.map(i=>rgba[i*4+k]).sort((a,b)=>a-b);
  background[k]=(values[1]+values[2])/2;
 }
 const uniform=corners.every(i=>Math.hypot(...background.map((v,k)=>rgba[i*4+k]-v))<55);
 let foreground=0;
 for(let i=0;i<w*h;i++){
  const p=i*4;gray[i]=(rgba[p]*77+rgba[p+1]*150+rgba[p+2]*29)/256;
  if(Math.hypot(rgba[p]-background[0],rgba[p+1]-background[1],rgba[p+2]-background[2])>45)foreground++;
 }
 let sum=0,squares=0,count=0;
 for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
  const i=y*w+x,l=4*gray[i]-gray[i-1]-gray[i+1]-gray[i-w]-gray[i+w];
  sum+=l;squares+=l*l;count++;
 }
 const variance=Math.max(0,squares/count-(sum/count)**2);
 const sharp=Math.min(1,Math.log1p(variance)/Math.log(1200));
 const resolution=Math.max(0,Math.min(1,Math.log2(Math.max(width,height)/250)/Math.log2(1400/250)));
 const coverage=foreground/(w*h);
 const framing=uniform?Math.min(1,coverage/.25):.55;
 const score=Math.round(40*sharp+25*resolution+15*framing+(match==='exact'?20:8));
 return {score,sharpness:variance<40?'faible':variance<150?'moyenne':'forte'};
}
async function inspectQuality(blob,match){
 if(!blob||blob.size>30*1024*1024)throw Error('Fichier trop volumineux.');
 const bytes=new Uint8Array(await blob.slice(0,4096).arrayBuffer());
 if(!['image/png','image/jpeg','image/webp','image/avif','image/gif'].includes(root.SablePackshot?.detectImageType(bytes)))throw Error('Format source invalide.');
 const im=await decodeBlob(blob),width=im.naturalWidth,height=im.naturalHeight;
 if(!width||!height||width*height>16000000||Math.max(width,height)>4096)throw Error('Dimensions non prises en charge.');
 const scale=Math.min(1,256/Math.max(width,height)),w=Math.max(3,Math.round(width*scale)),h=Math.max(3,Math.round(height*scale));
 const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
 try{
  const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);ctx.drawImage(im,0,0,w,h);
  const metrics=qualityMetrics(width,height,ctx.getImageData(0,0,w,h).data,w,h,match);
  if(!metrics)throw Error('Analyse indisponible.');
  return {width,height,...metrics,preview:canvas.toDataURL('image/jpeg',.82)};
 }finally{canvas.width=canvas.height=1;}
}
async function originalFor(c){
 if(c.token&&c.proxyAvailable!==false){
  try{
   const init=typeof AbortSignal!=='undefined'&&typeof AbortSignal.timeout==='function'?{signal:AbortSignal.timeout(12000)}:{};
   const r=await request('/api/google-lens-image?'+new URLSearchParams({token:c.token}),init);
   if(r.ok)return await r.blob();
  }catch{}
 }
 const url=sourceImageURL(c);if(url){try{return await directImage(url);}catch{}}
 throw Error('Le site bloque le téléchargement direct. Ouvrez le fichier source et importez-le depuis votre appareil.');
}
function mount(host,getBlob,onSelect,options={}){
 let alive=true,busy=false,generation=0;
 let rows=[],cards=[],order='quality',best=null;
 const cachedSources=new Map(),pendingSources=new Map();
 const panel=element('section','','visual-search'),title=element('h3','1. Rechercher un visuel');
 const note=element('p','La recherche envoie le visuel à SerpApi et Google et peut utiliser deux crédits. Le Studio vérifie ensuite jusqu’à 12 fichiers sources selon leur netteté, leur cadrage et la correspondance Google, sans nouvelle recherche. Vérifiez le produit et les droits.','helper');
 const start=element('button','Envoyer ce visuel à Google Lens','btn primary wide');start.type='button';start.setAttribute('data-lens-start','');
 const status=element('p','','helper');status.setAttribute('role','status');
 const tools=element('div','','visual-search-tools'),sortLabel=element('label','Trier les résultats par');
 const sort=element('select');sort.setAttribute('aria-label','Trier les résultats Lens');
 for(const [value,label] of [['quality','Qualité vérifiée recommandée'],['pixels-desc','Nombre de pixels décroissant'],['pixels-asc','Nombre de pixels croissant'],['relevance','Pertinence Google']]){
  const option=element('option',label);option.value=value;sort.append(option);
 }
 sort.value=order;sortLabel.append(sort);const measureStatus=element('p','','helper');measureStatus.setAttribute('role','status');
 const recommend=element('button','Comparer la source recommandée','btn primary');recommend.type='button';recommend.hidden=true;
 tools.append(sortLabel,measureStatus,recommend);tools.hidden=true;
 const list=element('div','','visual-search-results');
 const manual=element('label','Importer un fichier source depuis l’appareil','btn secondary');
 const file=element('input');file.type='file';file.accept='image/png,image/jpeg,image/webp,image/avif,image/gif';file.hidden=true;manual.append(file);
 const manualLens=element('a','Ouvrir Google Lens manuellement ↗');manualLens.href='https://lens.google.com/';manualLens.target='_blank';manualLens.rel='noopener noreferrer';
 const manualHelp=element('p','Vous pouvez aussi rechercher manuellement dans Google Lens, enregistrer le fichier source puis l’importer ici sans utiliser de crédit SerpApi.','helper');
 const compareHost=element('div');
 const manualDetails=element('details'),manualSummary=element('summary','Importer une source manuellement');manualDetails.append(manualSummary,manualLens,manualHelp,manual);
 panel.append(title,note,start,status);
 const galleryRow=element('div','','visual-search-gallery'),galleryQuery=element('input'),gallery=element('button','Galerie Google Images','btn secondary');
 galleryQuery.type='search';galleryQuery.placeholder='Nom du produit ou mots-clés';galleryQuery.setAttribute('aria-label','Rechercher dans Google Images');
 const initialQuery=()=>typeof options.galleryQuery==='function'?options.galleryQuery():options.galleryQuery||'';
 try{galleryQuery.value=initialQuery()||'';}catch{}gallery.type='button';
 gallery.onclick=()=>{
  if(!root.SableGoogleGallery)return;
  let query=galleryQuery.value;try{query=query||initialQuery();}catch{}
  root.SableGoogleGallery.openForCompare(query,async(blob,meta)=>{
   const selected=await select(blob,meta);if(!selected)throw Error('Le fichier Google Images n’a pas pu être affiché.');
   status.textContent='Visuel Google Images affiché dans le comparatif.';
  });
 };
 galleryRow.append(galleryQuery,gallery);panel.append(galleryRow);
 panel.append(compareHost);
 if(options.actions)panel.append(options.actions);
 panel.append(tools,list,manualDetails);host.append(panel);
 const compare=root.SableVisualCompare?.mount(compareHost,getBlob,source=>{
  if(!alive)return;
  onSelect(source);status.textContent='Visuel préparé sélectionné · '+source.width+' × '+source.height+' px.';
 },{...options,onPreview:source=>options.onPreview?.(source)});
 function setBusy(v){busy=v;start.disabled=v;file.disabled=v;recommend.disabled=v||!best;for(const b of list.querySelectorAll('button'))b.disabled=v;}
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
 function sourceFor(c){
  if(cachedSources.has(c)){const blob=cachedSources.get(c);cachedSources.delete(c);cachedSources.set(c,blob);return Promise.resolve(blob);}
  if(pendingSources.has(c))return pendingSources.get(c);
  const promise=originalFor(c).then(blob=>{
   if(alive&&rows.includes(c)){
    cachedSources.set(c,blob);
    if(cachedSources.size>3)cachedSources.delete(cachedSources.keys().next().value);
   }
   return blob;
  }).finally(()=>pendingSources.delete(c));
  pendingSources.set(c,promise);return promise;
 }
 function updateBest(){
  best=sortCandidates(rows.filter(c=>c.sourceCheck==='verified'&&c.qualityScore>=45&&Math.max(c.width,c.height)>=600),'quality')[0]||null;
  recommend.hidden=!best;recommend.disabled=busy||!best;
  for(const entry of cards){
   entry.badge.textContent=entry.c===best?'Recommandé · source vérifiée · netteté '+entry.c.sharpness:
    entry.c.sourceCheck==='verified'?'Source vérifiée · netteté '+entry.c.sharpness:
    entry.c.sourceCheck==='unavailable'?'Source non accessible automatiquement':
    entry.c.sourceCheck==='pending'?'Vérification en cours…':'Source non vérifiée';
   if(entry.c.sourceCheck==='unavailable')entry.importLabel.style.display='';
  }
 }
 recommend.onclick=()=>{if(!busy&&best)return cards.find(x=>x.c===best)?.use.onclick();};
 async function checkSources(current){
  // Limit downloads and concurrency. The Lens search itself is not repeated.
  const queue=sortCandidates(rows,'quality').slice(0,12);let cursor=0,done=0;
  const valid=()=>alive&&current===generation;
  const update=()=>{measureStatus.textContent=done<queue.length?'Vérification des fichiers sources · '+done+'/'+queue.length:
   'Sources vérifiées · '+rows.filter(c=>c.sourceCheck==='verified').length+' / '+queue.length+'. Vérifiez le produit et les droits.';};
  for(const c of queue)c.sourceCheck='pending';
  update();updateBest();
  async function worker(){
   while(valid()&&cursor<queue.length){
    const c=queue[cursor++];
    try{
     const blob=await sourceFor(c);if(!valid())return;
     const q=await inspectQuality(blob,c.match);if(!valid())return;
     Object.assign(c,{width:q.width,height:q.height,qualityScore:q.score,sharpness:q.sharpness,dimensionSource:'measured',sourceCheck:'verified'});
     const entry=cards.find(x=>x.c===c);if(entry&&q.preview){entry.img.src=q.preview;entry.img.alt='Aperçu du fichier source vérifié';entry.img.hidden=false;}
    }catch{if(!valid())return;c.sourceCheck='unavailable';}
    done++;const entry=cards.find(x=>x.c===c);if(entry)entry.dimensions.textContent=dimensionLabel(c);
    update();updateBest();
   }
  }
  await Promise.all(Array.from({length:Math.min(3,queue.length)},()=>worker()));
  if(valid()&&order==='quality'&&!busy)reorder();
 }
 function render(candidates,current){
  rows=candidates.map(c=>({...c,dimensionSource:pixelCount(c)?'announced':'pending'}));cards=[];
  for(const c of rows){
   const card=element('article','','visual-search-card'),thumb=httpsURL(c.thumbnailURL);
   const thumbButton=element('button','','visual-search-thumb'),img=element('img');
   thumbButton.type='button';thumbButton.setAttribute('aria-label','Comparer '+c.title);
   img.alt='Aperçu du résultat Google';img.loading='lazy';img.referrerPolicy='no-referrer';
   if(thumb)img.src=thumb;else img.hidden=true;
   img.onerror=()=>{img.hidden=true;};thumbButton.append(img);card.append(thumbButton);
   const dimensions=element('small',dimensionLabel(c),'visual-search-dimensions');
   const badge=element('small','Source non vérifiée','visual-source-quality');
   card.append(element('strong',c.title),dimensions,badge,element('small',(c.match==='exact'?'Correspondance exacte':'Visuel proche')+' · '+c.source));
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
     const blob=await sourceFor(c);if(!alive||current!==generation)return;
     const announced={width:c.width,height:c.height};
     const measured=await select(blob,{title:c.title,sourcePage:source});if(!measured||!alive||current!==generation)return;
     Object.assign(c,{width:measured.width,height:measured.height,dimensionSource:'measured'});
     dimensions.textContent=dimensionLabel(c);
     if(pixelCount(announced)&&pixelCount(measured)<pixelCount(announced)*.8){
      status.textContent='Fichier reçu · '+measured.width+' × '+measured.height+' px. La définition est inférieure à celle annoncée par Lens. Vérifiez le visuel avant de le choisir.';
     }
    }catch(e){if(alive&&current===generation){compare?.unavailable();importLabel.style.display='';status.textContent=e.message+' Aucun aperçu ne sera utilisé comme fichier source.';}}
    finally{if(alive&&current===generation)setBusy(false);}
   };use.setAttribute('data-choose-visual','');if(thumbButton)thumbButton.onclick=()=>use.onclick();card.append(use,importLabel);cards.push({c,card,dimensions,badge,use,img,importLabel});
  }
  tools.hidden=!rows.length;reorder();void checkSources(current);
 }
 start.onclick=async()=>{
  if(busy)return;const current=++generation;setBusy(true);rows=[];cards=[];best=null;cachedSources.clear();tools.hidden=true;recommend.hidden=true;list.replaceChildren();status.textContent='Recherche Google Lens en cours…';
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
 return {refresh(){compare?.refresh();},preview(source){compare?.setCandidate(source);compare?.show();},reset(){generation++;rows=[];cards=[];best=null;cachedSources.clear();tools.hidden=true;recommend.hidden=true;compare?.reset();list.replaceChildren();status.textContent='';setBusy(false);},destroy(){alive=false;generation++;cachedSources.clear();compare?.destroy();if(options.actions)host.after(options.actions);panel.remove();}};
}
root.SableVisualSearch={mount,inspect,sortCandidates,pixelCount,qualityMetrics};
})(globalThis);



