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
 const box=el('details',null,'pptx-photos'),summary=el('summary','Photos originales du ZIP');
 const zipStatus=el('p',null,'helper'),missingList=el('div',null,'pptx-photos-actions');
 zipStatus.setAttribute('role','status');
 const legacyLabel=el('label'),legacy=el('input');legacy.type='checkbox';
 legacyLabel.append(legacy,document.createTextNode(' Autoriser les visuels PowerPoint sans ZIP'));
 const help=el('p','Seules les photos retenues pour une diapositive seront utilisées. Le Studio compare les candidates au visuel PowerPoint. Les autres fichiers du ZIP restent de côté. Vérifiez le résultat avant la création.','helper');
 const label=el('label','Choisir le ZIP des photos'),file=el('input');file.type='file';file.accept='.zip,application/zip';label.append(file);
 const status=el('p',null,'helper');status.setAttribute('role','status');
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
 function panel(caption){const fig=el('figure'),cap=el('figcaption',caption),img=el('img');img.alt=caption;img.hidden=true;fig.append(cap,img);compare.append(fig);return img;}
 const original=panel('PowerPoint'),candidate=panel('Photos sélectionnées');
 const zoom=button('Voir les photos en grand'),apply=button('Utiliser ces photos pour cette diapositive'),keep=button('Garder le visuel PowerPoint'),bulk=button('Associer les correspondances fiables'),actions=el('div',null,'pptx-photos-actions');
 actions.append(zoom,apply,keep,bulk);
 body.append(auto,batchScan,batchUse,batchList,slideLabel,search,photoLabel,add,list,layoutLabel,scan,scanAll,stopScan,adjust,clear,prepare,compare,actions);body.hidden=true;box.append(summary,help,zipStatus,legacyLabel,label,status,missingList,body);host.replaceChildren(box);
 const rows=plan.filter(r=>Number.isInteger(r.number)),byNumber=new Map(rows.map(r=>[r.number,r])),selections=new Map(),layouts=new Map(),prepared=new Map(),scenes=new Map(),proposals=new Map(),references=new Map(),urls=new Set();
 let archive=null,current=null,alive=true,revision=0,loadRevision=0,working=false,stopRequested=false;
 function refreshZip(){
  const missing=session.zipMissing(rows);
  zipStatus.textContent=session.zipOnly
   ?(rows.length-missing.length)+' / '+rows.length+' visuel(s) du ZIP validé(s). '+(missing.length?'Les diapositives sans photo validée ne seront pas créées.':'Toutes les diapositives sont prêtes.')
   :'Les visuels PowerPoint sont autorisés tant qu’aucun ZIP n’est chargé.';
  legacyLabel.hidden=!!archive;legacy.checked=!session.zipOnly;
  missingList.replaceChildren();
  if(session.zipOnly&&archive)for(const number of missing){
   const b=button('Diapo '+number+' · à vérifier');
   b.onclick=()=>{if(working)return;select.value=String(number);switchRow();};
   missingList.append(b);
  }
  keep.disabled=session.zipOnly||working;
 }
 const unsubscribe=session.onChange(refreshZip);
 legacy.onchange=()=>{if(!archive)session.setZipOnly(!legacy.checked);};
 refreshZip();if(session.zipOnly)box.open=true;
 const selected=()=>selections.get(current?.number)||[];
 const setSelected=items=>{session.clearZip(current.number,current.imagePaths||[]);selections.set(current.number,items);scenes.delete(current.number);proposals.delete(current.number);showProposals();};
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
 async function blobFor(entry){return prepared.get(key(entry))?.blob||archive.photo(entry);}
 async function blobsFor(items){const blobs=[];for(const e of items)blobs.push(await L().cutout(await blobFor(e)));return blobs;}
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
  const run=++revision,row=current;revoke();original.hidden=candidate.hidden=true;original.removeAttribute('src');candidate.removeAttribute('src');
  buttons();keep.disabled=!row||session.zipOnly;
  if(!row)return;
  const paths=row.imagePaths||[];
  if(paths.length)try{const blob=hasRef(row)?await reference(row):await session.original(row.number,paths);if(alive&&run===revision){original.src=url(blob);original.hidden=false;}}catch{}
  try{const blob=await selectedBlob();if(blob&&alive&&run===revision){candidate.src=url(blob);candidate.hidden=false;}}catch(e){if(run===revision)message(e.message);}
 }
 function switchRow(){current=byNumber.get(Number(select.value));search.value='';options();renderList();preview();}
 function lock(on){working=on;file.disabled=select.disabled=search.disabled=choices.disabled=layout.disabled=add.disabled=clear.disabled=prepare.disabled=apply.disabled=bulk.disabled=zoom.disabled=scan.disabled=scanAll.disabled=adjust.disabled=batchScan.disabled=auto.disabled=legacy.disabled=on;keep.disabled=on||session.zipOnly;batchUse.disabled=on||!proposals.size;}
 async function task(fn){
  if(working||!alive)return;
  const release=session.hold?.()||(()=>{});lock(true);
  try{await fn();}catch(e){message(e.message||'Traitement impossible.');}
  finally{release();if(alive){lock(false);buttons();}}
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
   archive=next;session.beginZip();selections.clear();layouts.clear();prepared.clear();scenes.clear();proposals.clear();references.clear();showProposals();body.hidden=false;
   select.replaceChildren(...rows.map(r=>new Option('Diapositive '+r.number+' · '+titleOf(r),String(r.number))));
   switchRow();refreshZip();loaded=true;message(next.entries.length+' photo(s) disponibles. Recherche des correspondances…');
  });
  if(loaded&&alive)await stoppable(associateAll);
 };
 select.onchange=switchRow;search.oninput=options;layout.onchange=()=>{if(current){session.clearZip(current.number,current.imagePaths||[]);layouts.set(current.number,layout.value);buttons();preview();}};
 add.onclick=()=>{const e=chosenEntry();if(!e||!current)return;if(selected().length>=8){message('Maximum 8 photos par diapositive.');return;}setSelected([...selected(),e]);renderList();preview();};
 clear.onclick=()=>{if(current){setSelected([]);renderList();preview();}};
 prepare.onclick=()=>task(async()=>{
  const e=chosenEntry();if(!e)return;const b=await blobFor(e),result=await root.SableVisualReview.open(b,{title:e.name});
  if(result){if(current)session.clearZip(current.number,current.imagePaths||[]);prepared.set(key(e),result);scenes.clear();buttons();message('Photo préparée. Ajoutez-la ou actualisez la sélection avant validation.');preview();}
 });
 apply.onclick=()=>task(async()=>{if(!current||!selected().length)return;await commit(current,selected());proposals.delete(current.number);showProposals();message('Photos retenues pour la diapositive '+current.number+'.');});
 keep.onclick=()=>{if(!current||working||session.zipOnly)return;session.choose(current.number,current.imagePaths||[],'original');message('Visuel PowerPoint conservé pour la diapositive '+current.number+'.');};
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
 return {destroy(){alive=false;revision++;loadRevision++;unsubscribe();revoke();box.remove();}};
}
root.SablePptxPhotos={tokens,rank,confident,directory,crc32,zip,compose,mount};
})(globalThis);
