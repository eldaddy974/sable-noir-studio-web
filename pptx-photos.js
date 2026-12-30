/* Optional local ZIP of original product photos for PowerPoint batch imports. */
(function(root){
'use strict';
const MiB=1024*1024,MAX_ARCHIVE=250*MiB,MAX_ENTRY=30*MiB;
const imageExt=/\.(?:png|jpe?g|webp|avif)$/i;
const stop=new Set(['image','images','img','photo','photos','picture','pictures','scan','visuel','visuels','produit','product','packshot','final','copie','copy','large','small','original','hd','jpg','jpeg','png','webp','avif','the','de','du','des','le','la','les','et','au','aux','en','un','une','pour','lot','offert','choix','ml','kg','g','l']);
function tokens(value){
 return [...new Set(String(value||'').replace(/\.[a-z0-9]{2,5}$/i,'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/(\d)([a-z])/g,'$1 $2').replace(/([a-z])(\d)/g,'$1 $2').match(/[a-z0-9]+/g)||[])].filter(t=>!stop.has(t)&&!/^\d+$/.test(t)&&t.length>=2);
}
function rank(title,entries){
 const wanted=new Set(tokens(title));if(!wanted.size)return [];
 return entries.map(e=>{
  const have=tokens(e.name),overlap=have.filter(t=>wanted.has(t));
  const weight=t=>Math.min(8,Math.max(3,t.length));
  const common=overlap.reduce((n,t)=>n+weight(t),0),a=[...wanted].reduce((n,t)=>n+weight(t),0),b=have.reduce((n,t)=>n+weight(t),0);
  return {entry:e,score:common?2*common/(a+b):0,overlap};
 }).filter(x=>x.score>0).sort((a,b)=>b.score-a.score||a.entry.name.localeCompare(b.entry.name));
}
function confident(ranked){
 if(!ranked.length)return false;
 const a=ranked[0],b=ranked[1];
 return a.score>=.60&&(a.overlap.length>=2||a.overlap.some(t=>t.length>=6))&&(!b||a.score-b.score>=.15);
}
function directory(bytes){
 if(bytes.length<22||bytes.length>MAX_ARCHIVE)throw Error('ZIP vide ou supérieur à 250 Mo.');
 const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),u16=o=>d.getUint16(o,true),u32=o=>d.getUint32(o,true);
 let end=-1;
 for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65557);i--)if(u32(i)===0x06054b50&&i+22+u16(i+20)===bytes.length){end=i;break;}
 if(end<0||u16(end+4)||u16(end+6)||u16(end+8)!==u16(end+10))throw Error('ZIP invalide, fractionné ou non pris en charge.');
 const count=u16(end+10),size=u32(end+12),start=u32(end+16);
 if(count>2000||start+size>end)throw Error('ZIP trop complexe ou ZIP64 non pris en charge.');
 let p=start,total=0;const out=[],decoder=new TextDecoder(),seen=new Set();
 for(let i=0;i<count;i++){
  if(p+46>start+size||u32(p)!==0x02014b50)throw Error('Répertoire ZIP invalide.');
  const flags=u16(p+8),method=u16(p+10),crc=u32(p+16),compressed=u32(p+20),length=u32(p+24),nl=u16(p+28),ex=u16(p+30),co=u16(p+32),local=u32(p+42),next=p+46+nl+ex+co;
  if(next>start+size)throw Error('Répertoire ZIP tronqué.');
  const name=decoder.decode(bytes.subarray(p+46,p+46+nl)).replace(/\\/g,'/');p=next;
  if(name.endsWith('/')||name.split('/').some(s=>s.startsWith('.')||s==='__MACOSX')||!imageExt.test(name))continue;
  if(seen.has(name))throw Error('Deux fichiers du ZIP ont le même nom.');seen.add(name);
  if(flags&1||![0,8].includes(method)||length>MAX_ENTRY||compressed>MAX_ENTRY||!length)throw Error('Photo chiffrée, trop grande ou compression non prise en charge : '+name.slice(0,100));
  if(local+30>start||u32(local)!==0x04034b50)throw Error('Entrée ZIP invalide.');
  const data=local+30+u16(local+26)+u16(local+28);
  if(data+compressed>start)throw Error('Photo ZIP tronquée.');
  total+=length;if(total>500*MiB||out.length>=800)throw Error('Trop de photos dans le ZIP (800 photos, 500 Mo décompressés maximum).');
  out.push({name:name.split('/').pop(),path:name,method,crc,compressed,length,data,id:out.length});
 }
 if(!out.length)throw Error('Aucune photo PNG, JPEG, WebP ou AVIF trouvée dans le ZIP.');
 return out;
}
const crcTable=Uint32Array.from({length:256},(_,i)=>{let c=i;for(let j=0;j<8;j++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0;});
function crc32(bytes){let c=0xffffffff;for(const b of bytes)c=crcTable[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0;}
async function zip(file){
 if(!file||file.size>MAX_ARCHIVE)throw Error('Choisissez un ZIP de 250 Mo maximum.');
 const bytes=new Uint8Array(await file.arrayBuffer()),entries=directory(bytes);
 return {entries,async photo(entry){
  const data=await root.SableVisualGroup.unzipEntry(bytes,entry,MAX_ENTRY);
  if(crc32(data)!==entry.crc)throw Error('Photo corrompue dans le ZIP : '+entry.name);
  let type='';
  if(data[0]===137&&data[1]===80&&data[2]===78&&data[3]===71)type='image/png';
  else if(data[0]===255&&data[1]===216&&data[2]===255)type='image/jpeg';
  else if(String.fromCharCode(...data.subarray(0,4))==='RIFF'&&String.fromCharCode(...data.subarray(8,12))==='WEBP')type='image/webp';
  else if(String.fromCharCode(...data.subarray(4,8))==='ftyp'&&/avif|avis/.test(String.fromCharCode(...data.subarray(8,32))))type='image/avif';
  if(!type)throw Error('Format de photo non reconnu : '+entry.name);
  const blob=new Blob([data],{type});
  const im=await decode(blob);
  if(im.width*im.height>40000000){im.close();throw Error('Photo trop grande (40 mégapixels maximum) : '+entry.name);}
  if(type==='image/avif'){
   try{const converted=await canvasBlob(im);if(converted.size>MAX_ENTRY)throw Error('Photo convertie trop volumineuse (30 Mo maximum).');return converted;}finally{im.close();}
  }
  im.close();return blob;
 }};
}
async function decode(blob){
 if(typeof createImageBitmap==='function')return createImageBitmap(blob);
 const url=URL.createObjectURL(blob),im=new Image();
 try{im.src=url;await im.decode();return {width:im.naturalWidth,height:im.naturalHeight,close(){},image:im};}finally{URL.revokeObjectURL(url);}
}
async function canvasBlob(im){
 const c=document.createElement('canvas');c.width=im.width;c.height=im.height;
 try{c.getContext('2d').drawImage(im.image||im,0,0);return await new Promise((ok,no)=>c.toBlob(b=>b?ok(b):no(Error('Conversion PNG impossible.')),'image/png'));}
 finally{c.width=c.height=1;}
}
async function compose(blobs,layout='side'){
 if(blobs.length===1)return blobs[0];
 if(blobs.length<2||blobs.length>8)throw Error('Choisissez de 1 à 8 photos.');
 const sizes=[];let canvas;
 try{
  // Decode one photo at a time to limit memory use on phones.
  for(const blob of blobs){const im=await decode(blob);try{if(im.width*im.height>40000000)throw Error('Photo trop grande.');sizes.push({width:im.width,height:im.height});}finally{im.close();}}
  const cols=sizes.length<=3?sizes.length:4,rows=Math.ceil(sizes.length/cols),W=2400,H=1600,pad=24,gap=12,cw=(W-2*pad-gap*(cols-1))/cols,ch=(H-2*pad-gap*(rows-1))/rows;
  const spacing=layout==='overlap'?-cw*.18:gap;
  const rects=sizes.map((im,i)=>{const row=Math.floor(i/cols),col=i%cols,n=Math.min(cols,sizes.length-row*cols),s=Math.min(cw/im.width,ch/im.height);return {x:(W-n*cw-(n-1)*spacing)/2+col*(cw+spacing)+(cw-im.width*s)/2,y:pad+row*(ch+gap)+(ch-im.height*s)/2,w:im.width*s,h:im.height*s};});
  const x0=Math.floor(Math.min(...rects.map(r=>r.x)))-pad,y0=Math.floor(Math.min(...rects.map(r=>r.y)))-pad;
  canvas=document.createElement('canvas');canvas.width=Math.ceil(Math.max(...rects.map(r=>r.x+r.w)))-x0+pad;canvas.height=Math.ceil(Math.max(...rects.map(r=>r.y+r.h)))-y0+pad;
  const ctx=canvas.getContext('2d');
  for(let i=0;i<blobs.length;i++){const im=await decode(blobs[i]),r=rects[i];try{ctx.drawImage(im.image||im,r.x-x0,r.y-y0,r.w,r.h);}finally{im.close();}}
  const encode=(type,q)=>new Promise((ok,no)=>canvas.toBlob(b=>b?ok(b):no(Error('Montage impossible.')),type,q));
  let blob=await encode('image/png');
  if(blob.size>MAX_ENTRY){for(const quality of [.98,.94,.90]){blob=await encode('image/webp',quality);if(blob.type==='image/webp'&&blob.size<=MAX_ENTRY)break;}}
  if(blob.size>MAX_ENTRY)throw Error('Montage trop volumineux pour la médiathèque (30 Mo maximum).');
  return blob;
 }finally{if(canvas)canvas.width=canvas.height=1;}
}
function titleOf(row){
 return row.ad?.fields?.product||[row.fields?.brand,row.fields?.name].filter(Boolean).join(' ')||'Diapositive '+row.number;
}
function mount(host,doc,plan,session){
 const el=(tag,txt,cls)=>{const n=document.createElement(tag);if(txt)n.textContent=txt;if(cls)n.className=cls;return n;};
 const button=(txt)=>{const b=el('button',txt,'btn secondary');b.type='button';return b;};
 const box=el('section',null,'pptx-photos pptx-guide');
 const zipStatus=el('p',null,'guide-status'),missingList=el('div',null,'pptx-photos-actions');
 zipStatus.setAttribute('role','status');
 const legacyLabel=el('label'),legacy=el('input');legacy.type='checkbox';
 legacyLabel.append(legacy,document.createTextNode(' Autoriser les visuels PowerPoint sans ZIP'));
 const label=el('label','2 · Choisir le ZIP des photos originales','guide-file'),file=el('input');file.type='file';file.accept='.zip,application/zip';label.append(file);
 const status=el('p',null,'helper');status.setAttribute('role','status');
 // The guided controls are the default. Keep the existing tools available
 // for exceptional cases, out of the way of the normal workflow.
 const review=el('section',null,'guide-batch');review.hidden=true;
 const reviewTitle=el('h3','Valider les promotions'),reviewStatus=el('p',null,'helper');reviewStatus.setAttribute('role','status');
 const prepareAll=button('Préparer les associations'),stopAll=button('Interrompre'),manualAll=button('Choisir les photos du ZIP');
 const reviewActions=el('div',null,'guide-nav'),reviewGrid=el('div',null,'guide-review-grid');
 prepareAll.className='btn primary';
 const confirmLabel=el('label',null,'guide-confirm'),confirmAll=el('input');confirmAll.type='checkbox';
 confirmLabel.append(confirmAll,document.createTextNode(' J’ai vérifié que chaque visuel proposé correspond au bon produit.'));
 const approveAll=button('Valider les visuels proposés'),createAll=button('Créer les promotions');approveAll.className=createAll.className='btn primary';
 stopAll.hidden=true;confirmLabel.hidden=approveAll.hidden=createAll.hidden=true;
 const bottom=el('div',null,'guide-review-footer'),confirmBottom=el('input');confirmBottom.type='checkbox';
 const bottomLabel=el('label',null,'guide-confirm');bottomLabel.append(confirmBottom,document.createTextNode(' J’ai vérifié les visuels proposés.'));
 const approveBottom=button('Valider les visuels proposés'),createBottom=button('Créer les promotions');approveBottom.className=createBottom.className='btn primary';
 bottom.append(bottomLabel,approveBottom,createBottom);bottom.hidden=true;
 reviewActions.append(prepareAll,stopAll,manualAll);
 review.append(reviewTitle,reviewStatus,reviewActions,confirmLabel,approveAll,createAll,reviewGrid,bottom);
 const guide=el('div',null,'guide-work');guide.hidden=true;
 const backToReview=button('← Retour au récapitulatif');guide.append(backToReview);
 const heading=el('h3'),progress=el('p',null,'helper'),nav=el('div',null,'guide-nav');
 const prev=button('← Précédente'),next=button('Suivante →'),jump=el('select');jump.setAttribute('aria-label','Choisir une diapositive');nav.append(prev,jump,next);
 const compareGuide=el('div',null,'guide-compare');
 function guidePanel(title){const f=el('figure'),cap=el('figcaption',title),img=el('img');img.alt=title;img.hidden=true;f.append(cap,img);compareGuide.append(f);return img;}
 const guideRef=guidePanel('Référence du PowerPoint'),guideOut=guidePanel('Aperçu des photos choisies');
 function zoomButton(img,label){
  const b=button('Voir en grand · '+label);b.disabled=true;
  img.addEventListener('load',()=>{b.disabled=false;});b.onclick=()=>{if(img.getAttribute('src')&&root.SableVisualCompare)root.SableVisualCompare.openZoom([{url:img.src,label}]);};
  img.parentElement.append(b);return b;
 }
 const guideRefZoom=zoomButton(guideRef,'PowerPoint'),guideOutZoom=zoomButton(guideOut,'photos choisies');
 const guideKeep=button('Choisir le visuel PowerPoint');guideKeep.className='btn primary';guideKeep.disabled=true;guideRef.parentElement.append(guideKeep);
 const guideHint=el('p',null,'helper');guideHint.setAttribute('role','status');
 const useRaw=button('Utiliser les fichiers du ZIP sans détourage');useRaw.hidden=true;
 const validateTop=button('Valider la sélection');validateTop.className='btn primary';validateTop.disabled=true;
 guideOut.parentElement.append(validateTop);
 const adjustGuide=button('Ajuster le montage');adjustGuide.hidden=true;
 const alignGuide=button('Aligner sur le PowerPoint');alignGuide.hidden=true;
 const guidePicked=el('div',null,'guide-picked'),guideLayout=el('select'),guideLayoutLabel=el('label','Disposition du lot ');
 guideLayout.append(new Option('Reprendre les positions du PowerPoint si possible','reference'),new Option('Chevauchement léger','overlap'),new Option('Côte à côte','side'));guideLayoutLabel.append(guideLayout);guideLayoutLabel.hidden=true;
 const multiLabel=el('label',null,'guide-multi'),multiToggle=el('input');multiToggle.type='checkbox';
 multiLabel.append(multiToggle,document.createTextNode(' Plusieurs photos pour une offre groupée'));
 const guideSearch=el('input');guideSearch.type='search';guideSearch.placeholder='Rechercher une photo dans le ZIP';guideSearch.setAttribute('aria-label','Rechercher une photo dans le ZIP');
 const guideFind=button('Suggérer des photos par comparaison'),grid=el('div',null,'guide-grid'),pageText=el('p',null,'helper');
 const showPreview=button('Voir l’aperçu'),validate=button('Valider la sélection et passer à la suivante'),finish=button('Voir le récapitulatif');validate.className=finish.className='btn primary';finish.hidden=true;
 const guideActions=el('div',null,'guide-nav guide-actions');guideActions.append(showPreview,validate,finish);
 guide.append(heading,progress,nav,compareGuide,guideHint,useRaw,adjustGuide,alignGuide,guidePicked,guideLayoutLabel,guideFind,el('h4','3 · Choisir les photos du ZIP'),el('p','Appuyez sur « Choisir cette photo » sous la bonne image. Pour une offre groupée, cochez l’option ci-dessous.','helper'),multiLabel,guideSearch,pageText,grid,guideActions);
 const advanced=el('details',null,'guide-advanced');advanced.append(el('summary','Réglages avancés'));
 const body=el('div'),select=el('select'),slideLabel=el('label','Diapositive à associer ');slideLabel.append(select);
 const search=el('input');search.type='search';search.placeholder='Filtrer les noms de photos';search.setAttribute('aria-label','Filtrer les photos du ZIP');
 const choices=el('select'),photoLabel=el('label','Photo du ZIP ');photoLabel.append(choices);
 const add=button('Ajouter cette photo'),clear=button('Retirer les photos de cette sélection'),prepare=button('Préparer / détourer la photo sélectionnée');
 const list=el('div'),layout=el('select'),layoutLabel=el('label','Disposition du lot ');
 const scan=button('Retrouver les produits du montage PowerPoint'),scanAll=button('Chercher visuellement dans tout le ZIP'),stopScan=button('Interrompre la recherche'),adjust=button('Reconstruire et ajuster les chevauchements');
 stopScan.hidden=true;
 const auto=button('Associer les photos du ZIP aux diapositives'),batchScan=button('Proposer les montages des offres groupées'),batchUse=button('Utiliser les montages proposés'),batchList=el('div',null,'helper');batchUse.disabled=true;
 layout.append(new Option('Reproduire le montage PowerPoint','reference'),new Option('Côte à côte','side'),new Option('Chevauchement léger','overlap'));layoutLabel.append(layout);layoutLabel.hidden=true;
 const compare=el('div',null,'pptx-photos-compare');
 function panel(caption){const fig=el('figure'),cap=el('figcaption',caption),img=el('img');img.alt=caption;img.hidden=true;fig.append(cap,img);compare.append(fig);zoomButton(img,caption);return img;}
 const original=panel('PowerPoint'),candidate=panel('Photos sélectionnées');
 const zoom=button('Voir les photos en grand'),apply=button('Utiliser ces photos pour cette diapositive'),keep=button('Garder le visuel PowerPoint'),bulk=button('Associer les correspondances fiables'),actions=el('div',null,'pptx-photos-actions');
 actions.append(zoom,apply,keep);
 body.append(slideLabel,search,photoLabel,add,list,layoutLabel,scan,scanAll,stopScan,adjust,clear,prepare,compare,actions);body.hidden=true;
 advanced.append(legacyLabel,missingList,body);
 const originalsPanel=el('details',null,'guide-originals'),originalsTitle=el('summary','Choisir les visuels PowerPoint sans ZIP'),originalsList=el('div'),allOriginals=button('Conserver tous les visuels PowerPoint');
 originalsPanel.append(originalsTitle,el('p','Ouvrez une diapositive pour agrandir son visuel ou le conserver.', 'helper'),allOriginals,originalsList);
 box.append(el('h3','Photos du ZIP'),label,zipStatus,status,originalsPanel,review,guide,advanced);host.replaceChildren(box);
 const rows=plan.filter(r=>Number.isInteger(r.number)),byNumber=new Map(rows.map(r=>[r.number,r])),selections=new Map(),layouts=new Map(),prepared=new Map(),scenes=new Map(),proposals=new Map(),references=new Map(),urls=new Set();
 const targetButton=createTarget(),targetWasHidden=targetButton?.hidden;
 let archive=null,current=null,alive=true,revision=0,loadRevision=0,working=false,stopRequested=false;
 let guideRevision=0,guideBlob=null,guideBlobKey='',guideUrl='',refUrl='';
 const thumbs=new Map(),reviewItems=new Map(),reviewErrors=new Map(),reviewUrls=new Map(),reviewRefs=new Map(),rawSelections=new Set(),multiModes=new Map(),autoCuts=new Map(),originals=new Map(),autoAligned=new Set();
 let reviewEpoch=0;
 let editing=false,sequential=false,reviewUpdating=false,reviewWorking=false;
 function refreshZip(){
  if(targetButton)targetButton.hidden=!!archive||(session.zipOnly&&session.zipMissing(rows).length>0);
  const missing=session.zipMissing(rows);
  zipStatus.textContent=!archive&&session.zipOnly
   ?'Choisissez les visuels PowerPoint ou ajoutez le ZIP des photos originales.'
   :session.zipOnly?(rows.length-missing.length)+' / '+rows.length+' visuel(s) du ZIP validé(s). '+(missing.length?'Les diapositives sans visuel validé ne seront pas créées.':'Toutes les diapositives sont prêtes.')
   :'Les visuels PowerPoint peuvent être conservés pour chaque diapositive.';
  originalsPanel.hidden=!!archive||!rows.some(r=>r.imagePaths?.length);legacyLabel.hidden=!!archive;legacy.checked=!session.zipOnly;guide.hidden=!archive||!editing;review.hidden=!archive||editing;
  if(archive&&!reviewUpdating)renderReview();
  missingList.replaceChildren();
  if(session.zipOnly&&archive)for(const number of missing){
   const b=button('Diapo '+number+' · à vérifier');
   b.onclick=()=>{if(working)return;select.value=String(number);switchRow();};
   missingList.append(b);
  }
  keep.disabled=!current||!(current.imagePaths||[]).length||working;
 }
 function renderOriginals(){
  originalsPanel.hidden=!!archive||!rows.some(r=>r.imagePaths?.length);
  originalsList.replaceChildren();
  allOriginals.disabled=working||!rows.some(r=>r.imagePaths?.length);
  for(const row of rows){
   const paths=row.imagePaths||[];if(!paths.length)continue;
   const line=el('div',null,'guide-original-row'),title=el('span','Diapo '+row.number+' · '+titleOf(row));
   const view=button('Voir en grand'),choose=button(session.zipReady(row.number,paths)&&session.record(row.number,paths).chosen==='original'?'✓ PowerPoint choisi':'Choisir PowerPoint');
   view.disabled=choose.disabled=working;
   view.onclick=()=>task(async()=>{const blob=await powerPointBlob(row);if(alive)root.SableVisualCompare?.zoom(blob,'PowerPoint · diapo '+row.number);});
   choose.onclick=()=>keepPowerPoint(row);
   line.append(title,view,choose);originalsList.append(line);
  }
 }
 allOriginals.onclick=()=>task(async()=>{
  for(const row of rows){if(!(row.imagePaths||[]).length)continue;const blob=await powerPointBlob(row);await session.selectPowerPoint(row.number,row.imagePaths,blob);}
  message('Visuels PowerPoint sélectionnés. Vérifiez les diapositives sans visuel.');
 });
 const unsubscribe=session.onChange(()=>{refreshZip();if(!working)renderOriginals();});
 legacy.onchange=()=>{if(!archive)session.setZipOnly(!legacy.checked);};
 refreshZip();renderOriginals();if(session.zipOnly)box.open=true;
 const selected=()=>selections.get(current?.number)||[];
 const setSelected=items=>{rawSelections.delete(current.number);autoAligned.delete(current.number);reviewItems.delete(current.number);confirmAll.checked=false;session.clearZip(current.number,current.imagePaths||[]);selections.set(current.number,items);scenes.delete(current.number);proposals.delete(current.number);showProposals();if(archive&&!reviewUpdating)renderReview();};
 function showProposals(){
  batchUse.disabled=!proposals.size;
  batchList.replaceChildren();
  for(const [number] of proposals){const b=button('Voir la diapositive '+number);b.onclick=()=>{if(working)return;select.value=String(number);switchRow();};batchList.append(b);}
 }
 const L=()=>root.SablePptxLayout;
 const hasRef=row=>!!(row&&L()?.hasReference(doc,row.number));
 const mode=()=>selected().length>1?(layouts.get(current?.number)||(hasRef(current)?'reference':'side')):'side';
 async function reference(row){
  if(!references.has(row.number)){if(references.size>=5)references.delete(references.keys().next().value);
   references.set(row.number,L().referenceFor(doc,row.number,session).catch(e=>{references.delete(row.number);throw e;}));}
  return references.get(row.number);
 }
 function buttons(){
  const multi=selected().length>1,ref=hasRef(current),ready=scenes.has(current?.number);
  layoutLabel.hidden=!multi;scan.hidden=scanAll.hidden=!ref;adjust.hidden=!multi||mode()!=='reference';
  apply.disabled=!selected().length||(mode()==='reference'&&!ready);
  zoom.disabled=!selected().length||(mode()==='reference'&&!ready);
 }
 const revoke=()=>{for(const u of urls)URL.revokeObjectURL(u);urls.clear();};
 const url=b=>{const u=URL.createObjectURL(b);urls.add(u);return u;};
 const message=t=>{if(alive)status.textContent=t;};
 const key=(entry)=>entry.id;
 async function blobFor(entry){
  const k=key(entry),ready=prepared.get(k);if(ready)return ready.blob;
  if(!originals.has(k)){
   const source=archive,job=source.photo(entry).catch(e=>{if(originals.get(k)===job)originals.delete(k);throw e;});
   originals.set(k,job);
   if(originals.size>8)originals.delete(originals.keys().next().value);
  }
  return originals.get(k);
 }
 async function cutFor(entry){
  const k=key(entry),reviewed=prepared.get(k);if(reviewed)return reviewed.blob;
  if(!autoCuts.has(k)){
   const job=(async()=>L().cutout(await blobFor(entry)))().catch(e=>{if(autoCuts.get(k)===job)autoCuts.delete(k);throw e;});
   autoCuts.set(k,job);
   if(autoCuts.size>12)autoCuts.delete(autoCuts.keys().next().value);
  }
  return autoCuts.get(k);
 }
 async function blobsFor(items){
  const blobs=[];for(const e of items){
   try{blobs.push(await cutFor(e));}catch(err){throw Error(e.name+' · '+(err.message||'Détourage impossible.'));}
  }return blobs;
 }
 function options(){
  if(!archive||!current)return;
  const ranked=rank(titleOf(current),archive.entries),filter=search.value.toLowerCase().trim(),found=new Set(ranked.slice(0,5).map(x=>x.entry.id));
  const ordered=[...ranked.slice(0,5).map(x=>x.entry),...archive.entries.filter(e=>!found.has(e.id))];
  choices.replaceChildren(new Option('Choisir une photo',''));
  for(const e of ordered){if(filter&&!e.path.toLowerCase().includes(filter))continue;choices.append(new Option((found.has(e.id)?'Suggestion · ':'')+e.path,String(e.id)));}
  if(ranked.length&&confident(ranked)&&!filter)choices.value=String(ranked[0].entry.id);
 }
 function chosenEntry(){return choices.value===''?null:archive?.entries[Number(choices.value)]||null;}
 function renderList(){
  list.replaceChildren();const refOption=layout.querySelector('option[value="reference"]');if(refOption)refOption.disabled=!hasRef(current);
  layout.value=mode();buttons();
  selected().forEach((e,i)=>{const line=el('p',(i+1)+'. '+e.name+' '),b=button('Retirer');b.onclick=()=>{setSelected(selected().filter((_,j)=>j!==i));renderList();preview();};line.append(b);list.append(line);});
 }
 async function selectedBlob(){
  const items=selected().slice();if(!items.length)return null;
  if(mode()==='reference')return scenes.get(current.number)?.blob||null;
  return compose(await blobsFor(items),mode());
 }
 async function preview(){
  if(!advanced.open)return;
  const run=++revision,row=current;revoke();original.hidden=candidate.hidden=true;original.removeAttribute('src');candidate.removeAttribute('src');
  buttons();keep.disabled=!row||session.zipOnly;
  if(!row)return;
  const paths=row.imagePaths||[];
  if(paths.length)try{const blob=hasRef(row)?await reference(row):await session.original(row.number,paths);if(alive&&run===revision){original.src=url(blob);original.hidden=false;}}catch{}
  try{const blob=await selectedBlob();if(blob&&alive&&run===revision){candidate.src=url(blob);candidate.hidden=false;}}catch(e){if(run===revision)message(e.message);}
 }
 // One scrolling gallery. Decode only nearby thumbnails, keeping memory bounded.
 let thumbObserver=null,thumbQueue=[],thumbRunning=0,galleryArchive=null,galleryKey='';
 function clearThumbs(){
  thumbObserver?.disconnect();thumbObserver=null;thumbQueue=[];galleryArchive=null;galleryKey='';
  for(const rec of thumbs.values())if(rec.url)URL.revokeObjectURL(rec.url);
  thumbs.clear();
 }
 function pumpThumbs(){
  while(thumbRunning<3&&thumbQueue.length){
   const rec=thumbQueue.shift();rec.queued=false;
   if(!rec.visible||rec.loading||rec.url||thumbs.get(rec.entry.id)!==rec)continue;
   rec.loading=true;thumbRunning++;const source=archive;
   (async()=>{
    let image,canvas;
    try{
     const blob=await source.photo(rec.entry);if(!rec.visible||thumbs.get(rec.entry.id)!==rec)return;
     image=await decode(blob);const scale=Math.min(1,240/Math.max(image.width,image.height));
     canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));
     canvas.getContext('2d').drawImage(image.image||image,0,0,canvas.width,canvas.height);
     const small=await canvasBlob(canvas);
     if(!rec.visible||thumbs.get(rec.entry.id)!==rec)return;
     rec.url=URL.createObjectURL(small);rec.img.src=rec.url;
    }catch{if(thumbs.get(rec.entry.id)===rec)rec.card.classList.add('thumbnail-unavailable');}
    finally{image?.close?.();if(canvas)canvas.width=canvas.height=1;rec.loading=false;thumbRunning--;pumpThumbs();}
   })();
  }
 }
 function showThumb(rec,visible){
  rec.visible=visible;
  if(!visible){if(rec.url){URL.revokeObjectURL(rec.url);rec.url='';rec.img.removeAttribute('src');}return;}
  if(!rec.url&&!rec.loading&&!rec.queued){rec.queued=true;thumbQueue.push(rec);pumpThumbs();}
 }
 // The review keeps proposed ZIP-derived images separate from validated
 // selections. Nothing is imported until the user explicitly creates the batch.
 function clearReview(){
  reviewEpoch++;reviewItems.clear();reviewErrors.clear();for(const u of reviewUrls.values())URL.revokeObjectURL(u);reviewUrls.clear();
  for(const p of reviewRefs.values())Promise.resolve(p).then(u=>{if(u)URL.revokeObjectURL(u);});reviewRefs.clear();
  confirmAll.checked=confirmBottom.checked=false;editing=false;stopRequested=false;
 }
 function reviewUrl(blob){
  if(!reviewUrls.has(blob))reviewUrls.set(blob,URL.createObjectURL(blob));
  return reviewUrls.get(blob);
 }
 function reviewReference(row){
  if(!hasRef(row)&&!(row.imagePaths||[]).length)return Promise.resolve(null);
  if(!reviewRefs.has(row.number)){
   const epoch=reviewEpoch,p=(hasRef(row)?reference(row):session.original(row.number,row.imagePaths)).then(blob=>epoch===reviewEpoch?URL.createObjectURL(blob):null).catch(()=>null);
   reviewRefs.set(row.number,p);
  }
  return reviewRefs.get(row.number);
 }
 function openEditor(number,sequence=false){
  if(working||reviewWorking)return;
  const proposal=reviewItems.get(number);editing=true;sequential=sequence;guide.hidden=false;review.hidden=true;
  select.value=String(number);switchRow();
  if(proposal&&!session.zipReady(number,byNumber.get(number).imagePaths||[])){
   setSelected(proposal.entries);if(proposal.layout)layouts.set(number,proposal.layout);
   if(proposal.scene)scenes.set(number,proposal.scene);renderGuide();
  }
  guide.scrollIntoView({behavior:'smooth',block:'start'});
 }
 function renderReview(){
  if(!archive||reviewUpdating)return;
  const missing=session.zipMissing(rows),ready=missing.length===0;
  const proposed=rows.filter(r=>!session.zipReady(r.number,r.imagePaths||[])&&reviewItems.has(r.number));
  const pending=missing.length-proposed.length,used=new Set();
  reviewStatus.textContent=(rows.length-missing.length)+' / '+rows.length+' visuels validés · '+proposed.length+' proposition(s) à valider'+(pending?' · '+pending+' à choisir.':'.')+
   (ready?' Tout est prêt pour créer les promotions.':proposed.length?' Vérifiez les images ci-dessous avant de valider.':' Cliquez sur « Préparer les associations » ou choisissez les photos une par une.');
  prepareAll.textContent=proposed.length?'Compléter les '+pending+' association(s) manquante(s)':'Préparer les '+missing.length+' associations';
  prepareAll.hidden=ready||reviewWorking;stopAll.hidden=!reviewWorking;stopAll.disabled=!reviewWorking;
  prepareAll.disabled=manualAll.disabled=working||reviewWorking;
  confirmLabel.hidden=approveAll.hidden=!proposed.length;confirmAll.disabled=working||reviewWorking;
  approveAll.textContent=proposed.length===1?'Valider le visuel proposé':'Valider les '+proposed.length+' visuels proposés';
  approveAll.disabled=!confirmAll.checked||working||reviewWorking;
  confirmBottom.checked=confirmAll.checked;confirmBottom.disabled=confirmAll.disabled;
  bottom.hidden=!proposed.length&&!ready;bottomLabel.hidden=approveBottom.hidden=!proposed.length;
  approveBottom.textContent=approveAll.textContent;approveBottom.disabled=approveAll.disabled;
  createAll.hidden=!ready;createAll.disabled=working||reviewWorking||session.busy;
  createAll.textContent='Créer les '+rows.length+(rows.some(r=>r.ad)?' promotions Oté':' étiquettes');
  createBottom.hidden=!ready;createBottom.disabled=createAll.disabled;createBottom.textContent=createAll.textContent;
  reviewGrid.replaceChildren();
  for(const row of rows){
   const paths=row.imagePaths||[],validated=session.zipReady(row.number,paths),item=reviewItems.get(row.number);
   const blob=validated?session.zipOverride(row.number,paths):item?.blob;
   const card=el('article',null,'guide-review-card'),title=el('strong','Diapo '+row.number+' · '+titleOf(row));
   const state=el('small',validated?'✓ Validé':item?'À valider':'Photo à choisir',validated?'guide-state-ok':'guide-state-wait');
   card.append(title,state);
   if(blob||paths.length){
    if(blob)used.add(blob);const compare=el('div',null,'guide-review-compare');
    const before=el('figure'),after=el('figure'),refImg=el('img'),img=el('img');
    before.append(el('figcaption','PowerPoint'),refImg);after.append(el('figcaption',validated&&session.record(row.number,paths).chosen==='original'?'PowerPoint choisi':'ZIP'),img);
    if(blob)img.src=reviewUrl(blob);else after.hidden=true;img.alt='Visuel ZIP de la diapo '+row.number;refImg.alt='Référence PowerPoint';
    compare.append(before,after);card.append(compare);zoomButton(refImg,'PowerPoint · diapo '+row.number);zoomButton(img,'visuel retenu · diapo '+row.number);
    reviewReference(row).then(u=>{if(u&&refImg.isConnected)refImg.src=u;else before.hidden=true;});
   }
   const info=validated?session.sourceInfo(row.number,paths)?.title:item?.entries.map(e=>e.name).join(' + ');
   if(info)card.append(el('span',info));
   if(item?.note&&!validated)card.append(el('small',item.note));
   if(!validated&&!item&&reviewErrors.has(row.number))card.append(el('small',reviewErrors.get(row.number),'guide-state-wait'));
   const originalChoice=button('Choisir le visuel PowerPoint');originalChoice.disabled=working||reviewWorking||!paths.length;originalChoice.onclick=()=>keepPowerPoint(row);card.append(originalChoice);
   const edit=button(validated||item?'Voir / modifier':'Choisir les photos');edit.disabled=working||reviewWorking;edit.onclick=()=>openEditor(row.number);card.append(edit);reviewGrid.append(card);
  }
  for(const [blob,u] of reviewUrls)if(!used.has(blob)){URL.revokeObjectURL(u);reviewUrls.delete(blob);}
 }
 async function makeReviewItem(row,entries){
  const blobs=await blobsFor(entries);let blob,scene=null,layout='side',note='';
  if(entries.length===1){blob=blobs[0];}
  else{
   layout='overlap';
   if(hasRef(row)){
    try{
     const parts=entries.map((e,i)=>({id:e.id+':'+i,name:e.name,blob:blobs[i]}));
     const proposed=await L().analyze(await reference(row),parts);
     if(proposed.matched===parts.length){blob=await L().render(proposed);scene={scene:proposed,blob};layout='reference';}
    }catch{}
   }
   if(!blob){
    const parts=entries.map((e,i)=>({id:e.id+':'+i,name:e.name,blob:blobs[i]}));
    const ref=hasRef(row)?await reference(row).catch(()=>null):null;
    const fallback=await L().manualScene(ref,parts,'overlap');
    blob=await L().render(fallback);scene={scene:fallback,blob};
    note='Chevauchement proposé, à vérifier dans « Voir / modifier ».';
   }
  }
  return {entries,blob,scene,layout,note};
 }
 prepareAll.onclick=()=>task(async()=>{
  if(!archive)return;
  reviewWorking=true;stopRequested=false;confirmAll.checked=confirmBottom.checked=false;renderReview();
  try{
   for(let i=0;i<rows.length;i++){
    if(!alive||stopRequested)break;
    const row=rows[i],paths=row.imagePaths||[];
    if(session.zipReady(row.number,paths)||reviewItems.has(row.number))continue;
    reviewErrors.delete(row.number);
    reviewStatus.textContent='Préparation de la diapo '+row.number+' / '+rows.length+'…';
    try{
     let entries=selections.get(row.number)||[],note='';
     if(!entries.length){
      const ranked=rank(titleOf(row),archive.entries);
      const shortlist=ranked.length?ranked.slice(0,12).map(x=>x.entry):archive.entries.length<=40?archive.entries:[];
      const candidates=shortlist.map(entry=>({id:entry.id,name:entry.name,entry,load:()=>blobFor(entry)}));
      let found=[];
      if(candidates.length&&hasRef(row)){
       try{
        const result=await L().discover(await reference(row),candidates,()=>{},()=>stopRequested||!alive);
        if(!result.ambiguous)found=result.map(v=>v.entry);
       }catch(e){if(stopRequested||!alive)throw e;}
      }
      if(found.length)entries=found;
      else if(confident(ranked)&&!groupTitle(row)){entries=[ranked[0].entry];note='Correspondance par nom, à vérifier.';}
      else {reviewErrors.set(row.number,'Correspondance incertaine. Cliquez sur « Choisir les photos ».');continue;}
      if(entries.length===1&&groupTitle(row))note='Offre groupée, vérifiez que tous les produits sont présents.';
     }
     if(stopRequested||!alive)break;
     const item=await makeReviewItem(row,entries);
     if(note)item.note=[item.note,note].filter(Boolean).join(' ');
     if(!alive)break;
     reviewItems.set(row.number,item);
    }catch(e){if(!stopRequested&&alive)reviewErrors.set(row.number,(e.message||'Préparation impossible.')+' Choisissez les photos manuellement.');}
    renderReview();
   }
  }finally{reviewWorking=false;stopRequested=false;renderReview();}
 });
 stopAll.onclick=()=>{stopRequested=true;reviewStatus.textContent='Arrêt demandé…';};
 manualAll.onclick=()=>{
  const number=session.zipMissing(rows)[0]||rows[0]?.number;if(number)openEditor(number,true);
 };
 confirmAll.onchange=()=>{confirmBottom.checked=confirmAll.checked;approveAll.disabled=approveBottom.disabled=!confirmAll.checked||working||reviewWorking;};
 confirmBottom.onchange=()=>{confirmAll.checked=confirmBottom.checked;confirmAll.onchange();};
 approveBottom.onclick=()=>approveAll.click();createBottom.onclick=()=>createAll.click();
 approveAll.onclick=()=>{
  if(!confirmAll.checked||working||reviewWorking)return;
  reviewUpdating=true;
  try{
   for(const [number,item] of reviewItems){
    const row=byNumber.get(number);if(!row||session.zipReady(number,row.imagePaths||[]))continue;
    selections.set(number,item.entries);layouts.set(number,item.layout);
    if(item.scene)scenes.set(number,item.scene);else scenes.delete(number);
    session.selectZip(number,row.imagePaths||[],{blob:item.blob,title:item.entries.map(e=>e.name).join(' + '),sourcePage:''});
   }
   reviewItems.clear();confirmAll.checked=confirmBottom.checked=false;
  }finally{reviewUpdating=false;refreshZip();}
  review.scrollIntoView({behavior:'smooth',block:'start'});
 };
 createAll.onclick=()=>{
  if(session.zipMissing(rows).length||session.busy||working)return;
  const target=createTarget();if(target&&!target.disabled){
   target.click();
   const progress=document.getElementById(rows.some(r=>r.ad)?'ote-batch-progress':'label-pptx-batch-progress');
   if(progress&&!progress.hidden)progress.scrollIntoView({behavior:'smooth',block:'center'});
  }
 };
 backToReview.onclick=()=>{editing=false;sequential=false;guide.hidden=true;review.hidden=false;renderReview();review.scrollIntoView({behavior:'smooth',block:'start'});};
 function guideKey(){return JSON.stringify([current?.number,selected().map(e=>e.id),layouts.get(current?.number)||'reference',rawSelections.has(current?.number)]);}
 function clearGuideImages(){
  if(guideUrl)URL.revokeObjectURL(guideUrl);if(refUrl)URL.revokeObjectURL(refUrl);
  guideUrl=refUrl='';guideOut.removeAttribute('src');guideRef.removeAttribute('src');guideOut.hidden=guideRef.hidden=true;guideRefZoom.disabled=guideOutZoom.disabled=true;
 }
 function renderGallery(){
  if(!archive||!current)return;
  const ranked=rank(titleOf(current),archive.entries).map(x=>x.entry),seen=new Set(ranked.map(e=>e.id));
  const query=guideSearch.value.trim().toLocaleLowerCase('fr-FR');
  const entries=[...ranked,...archive.entries.filter(e=>!seen.has(e.id))].filter(e=>!query||e.path.toLocaleLowerCase('fr-FR').includes(query));
  const key=entries.map(e=>e.id).join(','),chosen=new Set(selected().map(e=>e.id));
  pageText.textContent=entries.length?entries.length+' photo(s) · faites défiler pour voir la suite.':'Aucune photo trouvée';
  if(galleryArchive!==archive||galleryKey!==key){
   clearThumbs();galleryArchive=archive;galleryKey=key;grid.replaceChildren();
   if(typeof IntersectionObserver==='function'){
    thumbObserver=new IntersectionObserver(changes=>{
     for(const change of changes){const rec=thumbs.get(Number(change.target.dataset.entryId));if(rec&&rec.card===change.target)showThumb(rec,change.isIntersecting);}
    },{rootMargin:'500px 0px'});
   }
   for(const entry of entries){
    const card=button('');card.className='guide-tile';
    const img=el('img');img.alt='';const name=el('span',entry.name),action=el('strong','Choisir cette photo','guide-tile-action');
    card.dataset.entryId=String(entry.id);card.append(img,name,action);
    const rec={entry,card,img,action,url:'',visible:false,loading:false,queued:false};thumbs.set(entry.id,rec);
    card.onclick=()=>{
     if(working)return;
     const items=selected(),exists=items.some(e=>e.id===entry.id),multiple=multiToggle.checked;
     if(!exists&&multiple&&items.length>=8){guideHint.textContent='Maximum 8 photos par diapositive.';return;}
     setSelected(exists?items.filter(e=>e.id!==entry.id):multiple?[...items,entry]:[entry]);renderGuide();
    };
    grid.append(card);if(thumbObserver)thumbObserver.observe(card);else showThumb(rec,true);
   }
  }
  for(const [id,rec] of thumbs){
   const isChosen=chosen.has(id);rec.card.classList.toggle('selected',isChosen);
   rec.card.setAttribute('aria-pressed',String(isChosen));
   rec.card.setAttribute('aria-label',(isChosen?'Retirer la photo ':'Choisir la photo ')+rec.entry.name);
   rec.action.textContent=isChosen?'✓ Photo choisie · Retirer':'Choisir cette photo';
  }
 }
 function renderGuide(){
  if(!archive||!current||!alive)return;
  const run=++guideRevision,row=current,items=selected().slice();
  guideBlob=null;guideBlobKey='';validate.disabled=validateTop.disabled=true;useRaw.hidden=adjustGuide.hidden=alignGuide.hidden=true;clearGuideImages();
  const missing=session.zipMissing(rows),ready=missing.length===0;
  heading.textContent='Diapo '+row.number+' · '+titleOf(row);guideKeep.disabled=!(row.imagePaths||[]).length;
  progress.textContent=(rows.length-missing.length)+' / '+rows.length+' diapositives validées. '+(ready?'Vous pouvez créer les promotions.':'Choisissez le visuel PowerPoint ou une photo du ZIP pour chaque diapositive.');
  jump.replaceChildren(...rows.map(r=>new Option((session.zipReady(r.number,r.imagePaths||[])?'✓ ':'')+'Diapo '+r.number+' · '+titleOf(r),String(r.number))));
  jump.value=String(row.number);prev.disabled=rows.indexOf(row)===0;next.disabled=rows.indexOf(row)===rows.length-1;
  finish.hidden=!ready;showPreview.hidden=!items.length;validate.hidden=validateTop.hidden=ready&&session.zipReady(row.number,row.imagePaths||[]);
  guideFind.hidden=!hasRef(row);guideLayoutLabel.hidden=items.length<2;
  multiToggle.checked=multiModes.has(row.number)?multiModes.get(row.number):groupTitle(row)||items.length>1;
  guideLayout.value=layouts.get(row.number)||(hasRef(row)?'reference':'overlap');
  guideLayout.querySelector('option[value="reference"]').disabled=!hasRef(row);
  guidePicked.replaceChildren();
  for(const entry of items){
   const line=el('div',null,'guide-picked-row'),name=el('span',entry.name+(prepared.has(key(entry))?(prepared.get(key(entry)).kind==='original'?' · Original retenu':' · Détourage enregistré'):'')),edit=button(prepared.has(key(entry))?'Modifier le détourage':'Détourer'),remove=button('Retirer');
   const prepare=(method='auto')=>task(async()=>{
    const result=await root.SableVisualReview.open(await blobFor(entry),{title:entry.name,
     method,preferAI:method==='local',shadow:items.length===1,acceptLabel:items.length>1?'Ajouter ce détourage au montage':undefined});
    if(result&&alive){session.clearZip(row.number,row.imagePaths||[]);prepared.set(keyOfEntry(entry),result);autoCuts.delete(keyOfEntry(entry));rawSelections.delete(row.number);autoAligned.delete(row.number);scenes.delete(row.number);renderGuide();}
   });
   edit.onclick=()=>prepare();
   remove.onclick=()=>{setSelected(selected().filter(e=>e.id!==entry.id));renderGuide();};
   line.append(name,edit);
   if(root.SableBirefnet){
    const hr=button('Détourer avec BiRefNet_HR');hr.onclick=()=>prepare('birefnet');line.append(hr);
   }
   if(root.SableAiCutout){
    const ai=button('Essayer l’IA locale');
    ai.title='Téléchargement initial du modèle local, environ 16 à 188 Mo selon le mode.';
    ai.onclick=()=>prepare('local');line.append(ai);
   }
   line.append(remove);guidePicked.append(line);
   if(root.SableRemoveBgHandoff&&archive){
    const source=archive,slot=el('div',null,'guide-adobe-slot');guidePicked.append(slot);
    root.SableRemoveBgHandoff.mount(slot,{title:entry.name,getBlob:()=>source.photo(entry),onImport:result=>{
     if(!alive||archive!==source||!selections.get(row.number)?.some(e=>e.id===entry.id))throw Error('Cette photo n’est plus sélectionnée.');
     session.clearZip(row.number,row.imagePaths||[]);prepared.set(keyOfEntry(entry),result);autoCuts.delete(keyOfEntry(entry));
     rawSelections.delete(row.number);autoAligned.delete(row.number);scenes.delete(row.number);
     if(current===row)renderGuide();
    }});
   }
   if(root.SableAdobeHandoff&&archive){
    const source=archive,slot=el('div',null,'guide-adobe-slot');guidePicked.append(slot);
    root.SableAdobeHandoff.mount(slot,{title:entry.name,getBlob:()=>source.photo(entry),onImport:result=>{
     if(!alive||archive!==source||!selections.get(row.number)?.some(e=>e.id===entry.id))throw Error('Cette photo n’est plus sélectionnée.');
     session.clearZip(row.number,row.imagePaths||[]);prepared.set(keyOfEntry(entry),result);autoCuts.delete(keyOfEntry(entry));
     rawSelections.delete(row.number);autoAligned.delete(row.number);scenes.delete(row.number);
     if(current===row)renderGuide();
    }});
   }
  }
  renderGallery();
  const paths=row.imagePaths||[];
  if(paths.length)(async()=>{
   try{
    const b=hasRef(row)?await reference(row):await session.original(row.number,paths);
    if(alive&&run===guideRevision){refUrl=URL.createObjectURL(b);guideRef.src=refUrl;guideRef.hidden=false;}
   }catch{}
  })();
  if(!items.length){guideHint.textContent=session.zipReady(row.number,paths)?'Photo déjà validée. Choisissez une photo pour la remplacer.':'Aucune photo choisie pour cette diapo. Choisissez une photo dans la galerie ci-dessous.';return;}
  guideHint.textContent=items.length+' photo(s) choisie(s). Préparation de l’aperçu…';
  // Show the chosen original immediately while the cutout is prepared.
  if(items.length===1)blobFor(items[0]).then(b=>{
   if(!alive||run!==guideRevision||guideBlob)return;
   guideUrl=URL.createObjectURL(b);guideOut.src=guideUrl;guideOut.hidden=false;
  }).catch(()=>{});
  let previewSettled=false;
  if(items.length>1)(async()=>{
   try{
    const originals=await Promise.all(items.map(blobFor)),preview=await compose(originals,'overlap');
    if(!alive||run!==guideRevision||previewSettled||guideBlob)return;
    if(guideUrl)URL.revokeObjectURL(guideUrl);guideUrl=URL.createObjectURL(preview);guideOut.src=guideUrl;guideOut.hidden=false;
    guideHint.textContent='Aperçu provisoire des photos choisies. Préparation des détourages…';
   }catch{}
  })();
  // Prepare an editable montage without waiting for image registration.
  setTimeout(async()=>{
   if(!alive||run!==guideRevision)return;
   const release=session.hold?.()||(()=>{});
   try{
    const raw=rawSelections.has(row.number),blobs=[],failed=[];
    for(const entry of items){
     if(!alive||run!==guideRevision)return;
     try{blobs.push(raw?await blobFor(entry):await cutFor(entry));}
     catch(e){failed.push(entry.name+' ('+(e.message||'échec')+')');blobs.push(await blobFor(entry));}
    }
    if(!alive||run!==guideRevision)return;
    const layoutChoice=guideLayout.value;
    let montage=scenes.get(row.number),blob;
    if(items.length>1){
     if(!montage||failed.length){
      const parts=items.map((e,i)=>({id:e.id+':'+i,name:e.name,blob:blobs[i]}));
      const ref=hasRef(row)?await reference(row).catch(()=>null):null;
      const scene=await L().manualScene(ref,parts,layoutChoice==='side'?'side':'overlap');
      scene.shadow=!items.every(e=>prepared.get(key(e))?.shadowAdded);
      montage={scene,blob:await L().render(scene)};
     }
     blob=montage.blob;
    }else blob=blobs[0];
    if(!alive||run!==guideRevision)return;
    previewSettled=true;
    if(guideUrl)URL.revokeObjectURL(guideUrl);guideUrl=URL.createObjectURL(blob);guideOut.src=guideUrl;guideOut.hidden=false;
    if(failed.length){
     guideHint.textContent='Aperçu provisoire · Détourage à terminer pour : '+failed.join(', ')+'. Cliquez sur « Détourer » pour ces photos.';
     useRaw.hidden=false;return;
    }
    if(montage){scenes.set(row.number,montage);adjustGuide.hidden=false;alignGuide.hidden=!hasRef(row)||layoutChoice!=='reference';}
    guideBlob=blob;guideBlobKey=guideKey();validate.disabled=validateTop.disabled=false;
    guideHint.textContent=items.length>1?'Montage prêt. Vérifiez le chevauchement ou cliquez sur « Ajuster le montage ».':'Vérifiez le visuel avant de valider.';
    if(montage&&layoutChoice==='reference'&&hasRef(row)&&!raw&&!autoAligned.has(row.number)){
     autoAligned.add(row.number);
     const snapshot=montage;
     setTimeout(async()=>{
      try{
       if(!alive||working||run!==guideRevision||scenes.get(row.number)!==snapshot||session.zipReady(row.number,row.imagePaths||[]))return;
       const ref=await reference(row),parts=snapshot.scene.layers.map(l=>({id:l.id,name:l.name,blob:l.blob}));
       const aligned=await L().analyze(ref,parts);
       if(aligned.matched!==parts.length)return;
       aligned.shadow=snapshot.scene.shadow;const output=await L().render(aligned);
       if(!alive||working||run!==guideRevision||scenes.get(row.number)!==snapshot||session.zipReady(row.number,row.imagePaths||[]))return;
       scenes.set(row.number,{scene:aligned,blob:output});renderGuide();
      }catch{}
     },50);
    }
   }catch(e){if(alive&&run===guideRevision){
    guideHint.textContent='Aperçu impossible : '+(e.message||'réessayez le détourage des photos choisies.');
    useRaw.hidden=false;
   }}finally{previewSettled=true;release();}
  },300);
 }
 adjustGuide.onclick=()=>task(async()=>{
  if(!current)return;
  const row=current,montage=scenes.get(row.number);if(!montage)return;
  const ref=hasRef(row)?await reference(row).catch(()=>null):null;
  const scene={...montage.scene,layers:montage.scene.layers.map(l=>({...l,matrix:l.matrix.slice()}))};
  const result=await L().open(ref,scene);if(!result||!alive||current!==row)return;
  session.clearZip(row.number,row.imagePaths||[]);scenes.set(row.number,result);
  renderGuide();
 });
 alignGuide.onclick=()=>task(async()=>{
  if(!current||!hasRef(current))return;
  const row=current,items=selected().slice(),existing=scenes.get(row.number);if(!existing)return;
  guideHint.textContent='Comparaison des positions avec le PowerPoint…';
  const ref=await reference(row),parts=existing.scene.layers.map(l=>({id:l.id,name:l.name,blob:l.blob}));
  let scene;
  try{scene=await L().analyze(ref,parts);}catch{
   guideHint.textContent='Alignement impossible. Le montage reste disponible avec « Ajuster le montage ».';return;
  }
  if(!alive||current!==row)return;
  if(scene.matched===parts.length){
   scene.shadow=existing.scene.shadow;
   const blob=await L().render(scene);scenes.set(row.number,{scene,blob});session.clearZip(row.number,row.imagePaths||[]);
   renderGuide();
  }else{
   guideHint.textContent='Les positions ne sont pas toutes reconnues. Le montage reste disponible. Cliquez sur « Ajuster le montage » pour placer les produits.';
  }
 });
 useRaw.onclick=()=>{
  if(!current||!selected().length)return;
  rawSelections.add(current.number);autoAligned.add(current.number);scenes.delete(current.number);layouts.set(current.number,selected().length>1?'overlap':'side');renderGuide();
 };
 async function powerPointBlob(row){
  if(hasRef(row)){try{return await reference(row);}catch{}}
  return session.original(row.number,row.imagePaths||[]);
 }
 async function keepPowerPoint(row,advance=false){
  if(!row||(row.imagePaths||[]).length===0)return;
  let ok=false;
  await task(async()=>{const blob=await powerPointBlob(row);await session.selectPowerPoint(row.number,row.imagePaths,blob);ok=true;message('Visuel PowerPoint choisi pour la diapositive '+row.number+'.');});
  if(!ok||!alive)return;
  if(advance&&current===row){
   const index=rows.indexOf(row),ordered=[...rows.slice(index+1),...rows.slice(0,index+1)],remaining=ordered.find(r=>!session.zipReady(r.number,r.imagePaths||[]));
   if(remaining)go(remaining.number);else backToReview.click();
  }else if(archive)renderReview();
 }
 guideKeep.onclick=()=>keepPowerPoint(current,true);
 validateTop.onclick=()=>validate.click();
 function keyOfEntry(e){return key(e);}
 function go(number){if(working||!byNumber.has(number))return;select.value=String(number);switchRow();}
 prev.onclick=()=>go(rows[rows.indexOf(current)-1]?.number);
 next.onclick=()=>go(rows[rows.indexOf(current)+1]?.number);
 jump.onchange=()=>go(Number(jump.value));
 multiToggle.onchange=()=>{
  if(!current)return;
  multiModes.set(current.number,multiToggle.checked);
  if(!multiToggle.checked&&selected().length>1)setSelected(selected().slice(0,1));
  renderGuide();
 };
 guideSearch.oninput=()=>renderGallery();
 guideLayout.onchange=()=>{if(current){session.clearZip(current.number,current.imagePaths||[]);layouts.set(current.number,guideLayout.value);autoAligned.delete(current.number);scenes.delete(current.number);renderGuide();}};
 guideFind.onclick=()=>task(async()=>{
  if(!current||!archive||!hasRef(current))return;
  const row=current,candidates=rank(titleOf(row),archive.entries).slice(0,16).map(x=>x.entry)
   .map(entry=>({id:entry.id,name:entry.name,entry,load:()=>blobFor(entry)}));
  if(!candidates.length){guideHint.textContent='Aucun nom proche. Recherchez la photo dans le ZIP.';return;}
  guideHint.textContent='Comparaison en cours…';
  const found=await L().discover(await reference(row),candidates);
  if(!alive||current!==row)return;
  if(found.ambiguous||!found.length){guideHint.textContent='Aucune suggestion certaine. Choisissez les photos dans la galerie.';return;}
  setSelected(found.map(v=>v.entry));renderGuide();
 });
 validate.onclick=()=>{
  if(working||!current||!guideBlob||guideBlobKey!==guideKey()||!selected().length)return;
  const row=current;session.selectZip(row.number,row.imagePaths||[],{blob:guideBlob,title:selected().map(e=>e.name).join(' + '),sourcePage:''});
  const index=rows.indexOf(row),ordered=[...rows.slice(index+1),...rows.slice(0,index+1)];
  const remaining=ordered.find(r=>!session.zipReady(r.number,r.imagePaths||[]));
  if(editing&&sequential&&remaining){go(remaining.number);guide.scrollIntoView({behavior:'smooth',block:'start'});}
  else if(editing){backToReview.click();}
  else if(remaining)go(remaining.number);else{renderGuide();finish.focus();}
 };
 showPreview.onclick=()=>compareGuide.scrollIntoView({behavior:'smooth',block:'center'});
 function createTarget(){
  return rows.some(r=>r.ad)?document.getElementById('ote-batch-create'):document.getElementById('label-pptx-batch-apply');
 }
 finish.onclick=()=>backToReview.click();
 advanced.ontoggle=()=>{if(advanced.open)preview();else if(archive)renderGuide();};
 function switchRow(){current=byNumber.get(Number(select.value));search.value='';guideSearch.value='';options();renderList();preview();renderGuide();}
 function lock(on){working=on;guide.inert=on;file.disabled=select.disabled=search.disabled=choices.disabled=layout.disabled=add.disabled=clear.disabled=prepare.disabled=apply.disabled=bulk.disabled=zoom.disabled=scan.disabled=scanAll.disabled=adjust.disabled=batchScan.disabled=auto.disabled=legacy.disabled=on;keep.disabled=on||!current||!(current.imagePaths||[]).length;batchUse.disabled=on||!proposals.size;if(archive)renderReview();}
 async function task(fn){
  if(working||!alive)return;
  const release=session.hold?.()||(()=>{});lock(true);
  try{await fn();}catch(e){message(e.message||'Traitement impossible.');}
  finally{release();if(alive){lock(false);buttons();renderOriginals();}}
 }
 function stoppable(fn){
  return task(async()=>{
   stopRequested=false;stopScan.hidden=false;
   try{await fn();}finally{stopScan.hidden=true;stopRequested=false;}
  });
 }
 async function commit(row,items){
  let blob;
  if(items.length>1&&(layouts.get(row.number)||(hasRef(row)?'reference':'side'))==='reference'){
   blob=scenes.get(row.number)?.blob;if(!blob)throw Error('Reconstruisez et validez d’abord le montage PowerPoint.');
  }else{const blobs=await blobsFor(items);blob=await compose(blobs,layouts.get(row.number));}
  if(!alive)return;
  session.selectZip(row.number,row.imagePaths||[],{blob,title:items.map(e=>e.name).join(' + '),sourcePage:''});
 }
 file.onchange=async()=>{
  let loaded=false;
  await task(async()=>{
   const f=file.files?.[0];file.value='';if(!f)return;
   const run=++loadRevision;message('Lecture du ZIP…');
   const next=await zip(f);if(!alive||run!==loadRevision)return;
   clearThumbs();clearReview();rawSelections.clear();multiModes.clear();autoCuts.clear();originals.clear();autoAligned.clear();editing=false;archive=next;session.beginZip();selections.clear();layouts.clear();prepared.clear();scenes.clear();proposals.clear();references.clear();showProposals();body.hidden=false;
   select.replaceChildren(...rows.map(r=>new Option('Diapositive '+r.number+' · '+titleOf(r),String(r.number))));
   switchRow();refreshZip();loaded=true;message('ZIP chargé. Cliquez sur « Préparer les associations » pour obtenir le récapitulatif.');
  });
  if(loaded&&alive&&rows.length)openEditor(rows[0].number,true);
 };
 select.onchange=switchRow;search.oninput=options;layout.onchange=()=>{if(current){session.clearZip(current.number,current.imagePaths||[]);layouts.set(current.number,layout.value);buttons();preview();}};
 add.onclick=()=>{const e=chosenEntry();if(!e||!current)return;if(selected().length>=8){message('Maximum 8 photos par diapositive.');return;}setSelected([...selected(),e]);renderList();preview();};
 clear.onclick=()=>{if(current){setSelected([]);renderList();preview();}};
 prepare.onclick=()=>task(async()=>{
  const e=chosenEntry();if(!e)return;const b=await blobFor(e),result=await root.SableVisualReview.open(b,{title:e.name});
  if(result){if(current)session.clearZip(current.number,current.imagePaths||[]);prepared.set(key(e),result);scenes.clear();buttons();message('Photo préparée. Ajoutez-la ou actualisez la sélection avant validation.');preview();}
 });
 apply.onclick=()=>task(async()=>{if(!current||!selected().length)return;await commit(current,selected());proposals.delete(current.number);showProposals();message('Photos retenues pour la diapositive '+current.number+'.');});
 keep.onclick=()=>{if(!current||working)return;return keepPowerPoint(current);};
 bulk.onclick=()=>stoppable(async()=>{
  let count=0,skipped=0;
  for(const row of rows){
   if(!alive||stopRequested)break;
   if(session.record(row.number,row.imagePaths||[]).chosen!=='original'||(selections.get(row.number)||[]).length){skipped++;continue;}
   const ranked=rank(titleOf(row),archive.entries);
   if(/\b(?:lot\s+de\s+[2-9]|duo|trio|assortiment|[2-9]\s*[x×]\s*\d|ou|et)\b/i.test(titleOf(row))){skipped++;continue;}
   if(!confident(ranked)||!hasRef(row)){skipped++;continue;}
   try{
    // Names only shortlist candidates. Confirm the photograph against the slide.
    const candidates=ranked.slice(0,5).map(x=>x.entry).map(entry=>({id:entry.id,name:entry.name,entry,load:()=>blobFor(entry)}));
    const found=await L().discover(await reference(row),candidates,()=>{},()=>stopRequested||!alive);
    if(found.ambiguous||found.length!==1){skipped++;continue;}
    const entry=found[0].entry;await commit(row,[entry]);selections.set(row.number,[entry]);count++;
   }catch(e){skipped++;message(e.message);}
   message('Association : '+count+' retenue(s), '+skipped+' à vérifier…');
  }
  renderList();preview();message((stopRequested?'Recherche interrompue. ':'')+count+' association(s) confirmée(s) visuellement, '+skipped+' laissée(s) à vérifier ou déjà choisie(s). Contrôlez les produits avant création.');
 });
 // The monthly PowerPoint often contains one flattened picture for a whole lot.
 // Search likely files, then use the picture itself to estimate placement and stacking.
 const groupTitle=row=>/\b(?:lot\s+de\s+[2-9]|duo|trio|assortiment|[2-9]\s*[x×]\s*\d|ou|et)\b/i.test(titleOf(row));
 const expectedCount=row=>Number(titleOf(row).match(/\blot\s+de\s+([2-8])\b/i)?.[1]||0);
 async function findGroup(row,extras=[],all=false){
  const ranked=rank(titleOf(row),archive.entries).map(x=>x.entry);
  const candidates=[...new Map([...extras,...ranked,...(all?archive.entries:[])].map(e=>[e.id,e])).values()].slice(0,all?archive.entries.length:16);
  if(candidates.length<2)return [];
  const items=candidates.map(entry=>({id:entry.id,name:entry.name,entry,load:()=>blobFor(entry)}));
  return L().discover(await reference(row),items,(n,total)=>message('Comparaison des photos '+n+' / '+total+' · diapo '+row.number+'…'),()=>stopRequested||!alive);
 }
 // Match against the PowerPoint only to identify and position ZIP photos.
 // The final image is always rendered from ZIP-derived blobs.
 async function associateAll(){
  let count=0,skipped=0;
  for(const row of rows){
   if(!alive||stopRequested)break;
   if(session.zipReady(row.number,row.imagePaths||[])||proposals.has(row.number))continue;
   if(!hasRef(row)){skipped++;continue;}
   try{
    const candidates=rank(titleOf(row),archive.entries).slice(0,12).map(x=>x.entry)
     .map(entry=>({id:entry.id,name:entry.name,entry,load:()=>blobFor(entry)}));
    if(!candidates.length){skipped++;continue;}
    message('Comparaison avec le ZIP · diapo '+row.number+'…');
    const found=await L().discover(await reference(row),candidates,()=>{},()=>stopRequested||!alive);
    if(found.ambiguous||!found.length){skipped++;continue;}
    const entries=found.map(v=>v.entry);
    if(entries.length===1){
     if(groupTitle(row)){skipped++;continue;}
     await commit(row,entries);selections.set(row.number,entries);count++;
    }else{
     const items=[];
     for(const entry of entries)items.push({id:entry.id+':'+items.length,name:entry.name,blob:await L().cutout(await blobFor(entry))});
     const scene=await L().analyze(await reference(row),items);
     if(scene.matched!==items.length){skipped++;continue;}
     const blob=await L().render(scene);
     selections.set(row.number,entries);layouts.set(row.number,'reference');scenes.set(row.number,{scene,blob});
     proposals.set(row.number,true);showProposals();
    }
   }catch(e){skipped++;}
  }
  renderList();preview();refreshZip();
  message((stopRequested?'Recherche interrompue. ':'')+count+' photo(s) associée(s), '+proposals.size+' montage(s) à valider, '+skipped+' diapo(s) à vérifier. Utilisez les boutons des diapositives restantes pour choisir leurs photos.');
 }
 auto.onclick=()=>stoppable(associateAll);
 batchScan.onclick=()=>stoppable(async()=>{
  let count=0,skipped=0;
  for(const row of rows){
   if(!alive||stopRequested||count>=8)break;
   if(!groupTitle(row)||!hasRef(row)||session.record(row.number,row.imagePaths||[]).chosen!=='original'||(selections.get(row.number)||[]).length)continue;
   try{
    const found=await findGroup(row);
    if(found.ambiguous||found.length<2){skipped++;continue;}
    const entries=found.map(v=>v.entry),items=[];
    for(const entry of entries)items.push({id:entry.id+':'+items.length,name:entry.name,blob:await L().cutout(await blobFor(entry))});
    const scene=await L().analyze(await reference(row),items);
    if(scene.matched!==items.length){skipped++;continue;}
    const blob=await L().render(scene);
    selections.set(row.number,entries);layouts.set(row.number,'reference');scenes.set(row.number,{scene,blob});proposals.set(row.number,true);count++;showProposals();
   }catch(e){skipped++;message(e.message);}
  }
  showProposals();renderList();preview();
  message((stopRequested?'Recherche interrompue. ':'')+count+' montage(s) proposé(s) · '+skipped+' offre(s) à vérifier manuellement. Examinez les propositions avant de les utiliser. Jusqu’à 8 nouveaux montages par passage.');
 });
 batchUse.onclick=()=>task(async()=>{
  let count=0;
  for(const number of [...proposals.keys()]){
   const row=byNumber.get(number),entries=selections.get(number);
   if(!row||!entries||!scenes.has(number))continue;
   await commit(row,entries);proposals.delete(number);count++;
  }
  showProposals();message(count+' montage(s) retenu(s). Vérifiez les diapositives avant création.');
 });
 async function scanCurrent(all){
  if(!current||!hasRef(current))return;
  const row=current;stopRequested=false;stopScan.hidden=false;
  try{
   const found=await findGroup(row,selected(),all);
   if(!alive)return;
   const warning=found.ambiguous?' Des variantes restent ambiguës. Choisissez-les manuellement.':'';
   if(found.length<2){message('Aucun groupe suffisamment certain. Choisissez les photos une par une puis ajustez le montage.'+warning);return;}
   setSelected(found.map(v=>v.entry));layouts.set(row.number,'reference');renderList();preview();
   message(found.length+' photo(s) probable(s). '+(expectedCount(row)>found.length?'Le nombre de photos diffère du nombre d’unités indiqué. Vérifiez la référence. ':'')+'Vérifiez la sélection puis reconstruisez le montage.'+warning);
  }finally{stopScan.hidden=true;stopRequested=false;}
 }
 scan.onclick=()=>task(()=>scanCurrent(false));
 scanAll.onclick=()=>task(()=>scanCurrent(true));
 stopScan.onclick=()=>{stopRequested=true;message('Arrêt demandé…');};
 adjust.onclick=()=>task(async()=>{
  if(!current||selected().length<2||!hasRef(current))return;
  const row=current,ref=await reference(row),old=scenes.get(row.number);
  let scene;
  if(old){scene={...old.scene,layers:old.scene.layers.map(l=>({...l,matrix:l.matrix.slice()}))};}
  else{
   const items=[];let i=0;
   for(const e of selected()){message('Préparation des photos '+(++i)+' / '+selected().length+'…');items.push({id:e.id+':'+i,name:e.name,blob:await L().cutout(await blobFor(e))});}
   scene=await L().analyze(ref,items,(n,total)=>message('Recherche des positions '+n+' / '+total+'…'));
  }
  if(!alive)return;
  const result=await L().open(ref,scene);if(!result||!alive)return;
  session.clearZip(row.number,row.imagePaths||[]);scenes.set(row.number,result);message('Montage ajusté pour la diapositive '+row.number+'. Validez les photos pour l’utiliser.');preview();
 });
 zoom.onclick=()=>task(async()=>{
  const blob=await selectedBlob();if(!blob)return;
  const result=await root.SableVisualReview.open(blob,{title:'Aperçu des photos sélectionnées',preview:true});
  if(result&&current){session.selectZip(current.number,current.imagePaths||[],{...result,title:selected().map(e=>e.name).join(' + '),sourcePage:''});message('Aperçu retenu pour la diapositive '+current.number+'.');}
 });
 return {destroy(){if(targetButton)targetButton.hidden=targetWasHidden;alive=false;revision++;guideRevision++;loadRevision++;unsubscribe();revoke();clearThumbs();clearReview();if(guideUrl)URL.revokeObjectURL(guideUrl);if(refUrl)URL.revokeObjectURL(refUrl);box.remove();}};
}
root.SablePptxPhotos={tokens,rank,confident,directory,crc32,zip,compose,mount};
})(globalThis);






