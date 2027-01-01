/* Shared print library and six-slot sheet; uses the existing editors and renderer. */
(function(){
'use strict';
const P=globalThis.SablePrint,A=globalThis.SableAd;
const THEMES={yellow:'Étiquettes jaunes',sable:'Sable Noir',ote2:'Oté Promo 2'};
const format={hasContent,normalizePrice,displayNote,unitPrices,labelHeadings:globalThis.SableAd.labelHeadings};
const currentPlan=()=>state.printPlan||{slots:[],layout:'large'};
const records=()=>state.creations||[];
const chosen=()=>new Map(records().map(c=>[c.id,c]));
let pending=false,exporting=false,page=0,paintVersion=0,backupBusy=false,autoHandle=null,autoEnabled=false,autoPending=false,lastFingerprint='',lastBackupTime=null;
const pageSize=12;
function createCanvas(w,h){const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;return canvas;}
const imageCache=new Map();
async function imageFor(id,media=state.media){
 const item=media.find(m=>m.id===id&&m.type.startsWith('image/'));if(!item)throw Error('Visuel de création introuvable.');
 if(imageCache.has(id))return imageCache.get(id);
 const img=new Image();img.crossOrigin='anonymous';img.src=item.url;
 const ready=img.decode().then(()=>img).catch(e=>{imageCache.delete(id);throw Error('Impossible de charger le visuel '+item.name+'.');});
 imageCache.set(id,ready);if(imageCache.size>24)imageCache.delete(imageCache.keys().next().value);return ready;
}
function options(media=state.media){return {format,createCanvas,yellowImage:()=>globalThis.sableNoirLoadTemplate(),imageFor:id=>imageFor(id,media)};}
function themeName(c){return THEMES[c.theme]||'Création';}
function textAction(btn,label,disabled){btn.textContent=label;btn.disabled=disabled;}
function searchRows(){
 const q=$('mix-search').value.trim().toLocaleLowerCase('fr-FR'),theme=$('mix-filter').value;
 return records().filter(c=>(!theme||c.theme===theme)&&(!q||[c.title,themeName(c),c.label?.brand,c.ad?.fields?.brand,c.ad?.fields?.product,c.label?.productCode,c.ad?.productCode].filter(Boolean).join(' ').toLocaleLowerCase('fr-FR').includes(q))).sort((a,b)=>(b.updatedAt||'').localeCompare(a.updatedAt||''));
}
function tileMarkup(c,attrs=''){
 return '<canvas width="'+(c.kind==='yellow'?626:640)+'" height="'+(c.kind==='yellow'?358:360)+'" data-creation="'+esc(c.id)+'" aria-label="'+esc(c.title||themeName(c))+'" '+attrs+'></canvas>';
}
async function paintTiles(g){
 try{await document.fonts?.ready;}catch{}
 const map=chosen();
 for(const canvas of $('view-print').querySelectorAll('canvas[data-creation]')){
  if(g!==paintVersion)return;
  const c=map.get(canvas.dataset.creation);if(!c)continue;
  try{await P.renderTile(canvas,c,options());}
  catch(err){if(g===paintVersion&&canvas.isConnected){const container=canvas.parentElement;container.classList.add('error');container.removeChild(canvas);container.textContent='Visuel indisponible';}}
 }
}
function render(){
 if($('view-print').hidden)return;
 const list=records(),plan=currentPlan(),map=chosen(),found=searchRows(),totalPages=Math.max(1,Math.ceil(found.length/pageSize));page=Math.max(0,Math.min(page,totalPages-1));
 $('mix-library-count').textContent=list.length+' création'+(list.length!==1?'s':'');
 $('mix-plan-count').textContent=plan.slots.length+' / 6';$('mix-plan-jump').textContent='Voir la planche ('+plan.slots.length+'/6)';
 $('mix-layout').value=plan.layout;$('mix-layout').disabled=pending;
 $('mix-clear').disabled=pending||!plan.slots.length;
 $('mix-print').disabled=pending||exporting||!plan.slots.length;$('mix-pdf').disabled=pending||exporting||!plan.slots.length;
 $('mix-library').innerHTML=found.length?found.slice(page*pageSize,(page+1)*pageSize).map(c=>{
  const count=plan.slots.filter(id=>id===c.id).length;
  return '<article class="mix-card"><div class="mix-card-preview">'+tileMarkup(c)+'</div><div class="mix-card-info"><small>'+esc(themeName(c))+(count?' · '+count+' sur la planche':'')+'</small><strong>'+esc(c.title||'Sans titre')+'</strong><div class="mix-card-buttons"><button class="btn primary" data-mix-add="'+esc(c.id)+'" '+(pending||plan.slots.length>=6?'disabled':'')+'>Ajouter</button><button class="btn secondary" data-mix-edit="'+esc(c.id)+'">Modifier</button><button class="text-btn danger" data-mix-delete="'+esc(c.id)+'" '+(pending?'disabled':'')+'>Supprimer</button></div></div></article>';
 }).join(''):'<div class="empty-state">'+(list.length?'Aucune création ne correspond à la recherche.':'Aucune création enregistrée. Créez une étiquette ou une publicité, puis cliquez sur « Enregistrer la création ».')+'</div>';
 $('mix-pagination').innerHTML=totalPages>1?'<button class="btn secondary" id="mix-prev" '+(page===0?'disabled':'')+'>Précédent</button><span>Page '+(page+1)+' / '+totalPages+'</span><button class="btn secondary" id="mix-next" '+(page===totalPages-1?'disabled':'')+'>Suivant</button>':'';
 $('mix-prev')?.addEventListener('click',()=>{page--;render();});$('mix-next')?.addEventListener('click',()=>{page++;render();});
 $('mix-sheet').dataset.layout=plan.layout;$('mix-sheet').innerHTML=Array.from({length:6},(_,i)=>{const c=map.get(plan.slots[i]);return c?'<div class="mix-slot">'+tileMarkup(c)+'</div>':'<div class="mix-slot blank">'+(i+1)+'</div>';}).join('');
 $('mix-plan-list').innerHTML=plan.slots.map((id,i)=>'<div class="mix-plan-row"><span class="num">'+(i+1)+'</span><strong>'+esc(map.get(id)?.title||'Création')+'</strong><button class="icon-btn" data-plan-pos="'+i+'" data-plan-action="up" aria-label="Monter" '+(pending||i===0?'disabled':'')+'>↑</button><button class="icon-btn" data-plan-pos="'+i+'" data-plan-action="down" aria-label="Descendre" '+(pending||i===plan.slots.length-1?'disabled':'')+'>↓</button><button class="icon-btn danger" data-plan-pos="'+i+'" data-plan-action="remove" '+(pending?'disabled':'')+'>Retirer</button></div>').join('');
 $('mix-library').querySelectorAll('[data-mix-add]').forEach(b=>b.onclick=()=>addExisting(b.dataset.mixAdd));
 $('mix-library').querySelectorAll('[data-mix-edit]').forEach(b=>b.onclick=()=>editCreation(b.dataset.mixEdit));
 $('mix-library').querySelectorAll('[data-mix-delete]').forEach(b=>b.onclick=()=>deleteCreation(b.dataset.mixDelete));
 $('mix-plan-list').querySelectorAll('[data-plan-action]').forEach(b=>b.onclick=()=>{const p=Number(b.dataset.planPos),action=b.dataset.planAction,slots=[...currentPlan().slots];if(action==='remove')slots.splice(p,1);else{const to=p+(action==='up'?-1:1);[slots[p],slots[to]]=[slots[to],slots[p]];}savePlan({...currentPlan(),slots});});
 paintTiles(++paintVersion);
}
function updateYellowButton(){const b=$('label-save-creation');if(b)b.textContent=records().some(c=>c.id===labels[active]?.id)?'Mettre à jour la création':'Enregistrer la création';}
function refresh(){updateYellowButton();render();if(autoEnabled)scheduleBackup();}
function syncViews(){renderCampaigns();renderMedia();renderHours();updateMediaSelect();globalThis.AdEditor?.refreshMedia();refresh();}
async function transact(fn,success){
 if(pending){notify('Une sauvegarde est déjà en cours.');return false;}
 pending=true;render();
 try{state=await fn();syncViews();notify(success);return true;}
 catch(e){notify(e.message,true);return false;}
 finally{pending=false;render();}
}
async function saveRecords(creations,{addToPlan=false,printPlan}={}){
 if(!creations?.length)return false;
 return transact(()=>api('/api/creations',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({creations,addToPlan,...(printPlan?{printPlan}:{}),revision:state.revision})}),addToPlan?'Création enregistrée et ajoutée à la planche.':'Créations enregistrées.');
}
async function savePlan(printPlan){return transact(()=>api('/api/print-plan',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({printPlan,revision:state.revision})}),'Planche enregistrée.');}
function addExisting(id){const p=currentPlan();if(p.slots.length>=6){notify('La planche contient déjà six étiquettes.',true);return;}savePlan({...p,slots:[...p.slots,id]});}
function editCreation(id){const c=records().find(x=>x.id===id);if(!c)return;if(c.kind==='yellow')editYellowCreation(c);else globalThis.AdEditor.editCreation(c);}
function deleteCreation(id){if(!confirm('Supprimer cette création enregistrée ? Elle sera également retirée de la planche mixte.'))return;transact(()=>api('/api/creations/'+encodeURIComponent(id),{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({revision:state.revision})}),'Création supprimée.');}
async function saveYellow(add){const c=getYellowCreation();if(!c)return;if(await saveRecords([c],{addToPlan:add})&&add)show('print');}
async function saveAd(add){const c=globalThis.AdEditor.asCreation();if(!c)return;if(await saveRecords([c],{addToPlan:add})){globalThis.AdEditor.markSaved(c.id);if(add)show('print');}}
function fileDownload(blob,filename){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);}
function canvasBlob(canvas,type='image/jpeg',quality=.98){return new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('Génération impossible.')),type,quality));}
async function exportPlan(print){
 if(exporting||pending||!currentPlan().slots.length)return;
 exporting=true;render();status('Préparation de la planche…');
 try{
  await document.fonts?.ready;try{await document.fonts?.load('700 48px "Sable Condensed"');}catch{}
  const canvas=await P.renderPage(structuredClone(currentPlan()),structuredClone(records()),options([...state.media]));
  if(print){
    const area=$('print-area');area.classList.add('mixed-output');area.replaceChildren(canvas);
    $('print-page-style').textContent='@media print {@page{size:297mm 210mm;margin:0}html,body,#print-area{width:297mm!important;}}';
    window.addEventListener('afterprint',()=>{area.classList.remove('mixed-output');renderSheets();},{once:true});window.print();
  }else{
    const blob=await canvasBlob(canvas),bytes=globalThis.sableNoirPdfBytes([{bytes:new Uint8Array(await blob.arrayBuffer()),width:canvas.width,height:canvas.height}],297,210);
    fileDownload(new Blob([bytes],{type:'application/pdf'}),'planche-mixte-'+new Date().toISOString().slice(0,10)+'.pdf');
  }
  status('Planche A4 prête');
 }catch(e){notify(e.message,true);status('Échec de la génération',true);}
 finally{exporting=false;render();}
}
$('label-save-creation').onclick=()=>saveYellow(false);
$('label-add-mixed').onclick=()=>saveYellow(true);
$('label-save-all').onclick=()=>{const all=getYellowCreations();if(all)saveRecords(all);};
$('ad-save-creation').onclick=()=>saveAd(false);
$('ad-add-mixed').onclick=()=>saveAd(true);
$('mix-new-yellow').onclick=()=>{show('labels');if(hasContent(labels[active])){if(labels.length>=120){notify('La planche locale est pleine. Libérez un emplacement.',true);return;}selectLabel(labels.length);persistLabels();}};
$('mix-plan-jump').onclick=()=>$('mix-sheet').scrollIntoView({behavior:'smooth',block:'center'});
$('mix-new-ad').onclick=()=>globalThis.AdEditor.beginIndividual();
$('mix-search').oninput=()=>{page=0;render();};$('mix-filter').onchange=()=>{page=0;render();};
$('mix-layout').onchange=()=>savePlan({...currentPlan(),layout:$('mix-layout').value});
$('mix-clear').onclick=()=>{if(confirm('Vider les six emplacements ? Les créations enregistrées seront conservées.'))savePlan({...currentPlan(),slots:[]});};
$('mix-print').onclick=()=>exportPlan(true);$('mix-pdf').onclick=()=>exportPlan(false);

// Portable disk backup of the print library, sheet and any linked product images.
const BACKUP_FORMAT='sable-noir-creations', RAW_LIMIT=50*1024*1024;
function snapshotFingerprint(s){return JSON.stringify([s.creations||[],s.printPlan||{slots:[],layout:'large'}]);}
function blobBase64(blob){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=()=>reject(Error('Lecture du visuel impossible.'));reader.readAsDataURL(blob);});}
async function backupBlob(s){
 const all=s.creations||[],plan=s.printPlan||{slots:[],layout:'large'},ids=new Set(all.flatMap(c=>c.kind==='ad'?[c.ad.mediaId,...(c.ad.visualLayers||[]).map(l=>l.mediaId)]:[c.label?.mediaId]).filter(Boolean)),images=[];
 const media=[...ids].map(id=>s.media.find(m=>m.id===id&&m.type.startsWith('image/')));
 if(media.some(m=>!m))throw Error('Un visuel enregistré est introuvable.');
 if(media.reduce((sum,m)=>sum+m.size,0)>RAW_LIMIT)throw Error('Les visuels dépassent 50 Mo : réduisez la bibliothèque d’images avant de la sauvegarder sur disque.');
 for(const m of media){const r=await fetch(m.url);if(!r.ok)throw Error('Impossible de sauvegarder '+m.name+'.');const blob=await r.blob();if(blob.size!==m.size)throw Error('Le téléchargement de '+m.name+' est incomplet.');images.push({id:m.id,name:m.name,type:m.type,product:m.product||null,credit:m.credit||'',visualSources:m.visualSources||[],base64:await blobBase64(blob)});}
 return new Blob([JSON.stringify({format:BACKUP_FORMAT,version:1,exportedAt:new Date().toISOString(),creations:all,printPlan:plan,images})],{type:'application/json'});
}
function backupStatus(msg){$('backup-status').textContent=msg;}
function backupControls(){
 const can=typeof window.showSaveFilePicker==='function';
 $('backup-auto').hidden=!can||autoEnabled;$('backup-stop').hidden=!autoEnabled&&!autoHandle;
 $('backup-auto').textContent=autoHandle?'Réactiver la sauvegarde disque':'Activer la sauvegarde disque automatique';
 $('backup-storage-state').textContent=autoEnabled?'En ligne + disque':'En ligne';
 $('backup-download').disabled=backupBusy;$('backup-restore').disabled=backupBusy;
}
function handleDB(){return new Promise((resolve,reject)=>{if(!window.indexedDB){reject(Error('Stockage local indisponible'));return;}const r=indexedDB.open('sable-noir-backup',1);r.onupgradeneeded=()=>r.result.createObjectStore('settings');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
async function handleRead(){const db=await handleDB();return new Promise((resolve,reject)=>{const tx=db.transaction('settings','readonly'),r=tx.objectStore('settings').get('file');r.onsuccess=()=>resolve(r.result||null);r.onerror=()=>reject(r.error);tx.oncomplete=()=>db.close();});}
async function handleStore(handle){const db=await handleDB();return new Promise((resolve,reject)=>{const tx=db.transaction('settings','readwrite');if(handle)tx.objectStore('settings').put(handle,'file');else tx.objectStore('settings').delete('file');tx.oncomplete=()=>{db.close();resolve();};tx.onerror=()=>{db.close();reject(tx.error);};});}
let backupTimer=null;
function scheduleBackup(){if(!autoEnabled)return;clearTimeout(backupTimer);backupTimer=setTimeout(()=>writeAutomatic(false),2000);}
async function writeAutomatic(force){
 if(!autoEnabled||!autoHandle||autoPending)return;
 const handle=autoHandle;autoPending=true;
 try{
  if(await handle.queryPermission({mode:'readwrite'})!=='granted'){autoEnabled=false;backupStatus('Autorisez à nouveau l’accès au fichier sur cet appareil.');return;}
  const fresh=await api('/api/state'),fingerprint=snapshotFingerprint(fresh);
  if(!force&&fingerprint===lastFingerprint)return;
  const blob=await backupBlob(fresh);if(!autoEnabled||autoHandle!==handle)return;
  const writer=await handle.createWritable();try{await writer.write(blob);await writer.close();}catch(e){await writer.abort().catch(()=>{});throw e;}
  lastFingerprint=fingerprint;lastBackupTime=new Date();backupStatus('Sauvegarde disque : '+handle.name+' · '+lastBackupTime.toLocaleString('fr-FR')+'. Laissez le studio ouvert pour la synchronisation automatique.');
 }catch(e){autoEnabled=false;backupStatus('Sauvegarde disque interrompue : '+e.message+' Réactivez-la après vérification.');}
 finally{autoPending=false;backupControls();}
}
async function setupAuto(){
 try{
  if(autoHandle){const permission=await autoHandle.requestPermission({mode:'readwrite'});if(permission!=='granted')return;}
  else autoHandle=await window.showSaveFilePicker({suggestedName:'sable-noir-creations.json',types:[{description:'Sauvegarde Sable Noir Studio',accept:{'application/json':['.json']}}]});
  autoEnabled=true;lastFingerprint='';backupControls();backupStatus('Création de la sauvegarde sur disque…');
  try{await handleStore(autoHandle);}catch{/* usable for current tab session */}
  await writeAutomatic(true);
 }catch(e){if(e.name!=='AbortError')backupStatus('Impossible d’activer la sauvegarde disque : '+e.message);backupControls();}
}
$('backup-auto').onclick=setupAuto;
$('backup-stop').onclick=async()=>{if(!confirm('Arrêter la sauvegarde automatique sur cet ordinateur ? Le fichier déjà créé sera conservé.'))return;autoEnabled=false;autoHandle=null;clearTimeout(backupTimer);try{await handleStore(null);}catch{}backupStatus('Sauvegarde disque désactivée. Le fichier existant est conservé.');backupControls();};
$('backup-download').onclick=async()=>{
 if(backupBusy)return;backupBusy=true;backupStatus('Préparation de la copie de sauvegarde…');backupControls();
 try{const fresh=await api('/api/state'),blob=await backupBlob(fresh);fileDownload(blob,'sable-noir-creations-'+new Date().toISOString().slice(0,10)+'.json');backupStatus('Copie téléchargée. Conservez-la sur le disque de l’ordinateur de base.');}
 catch(e){backupStatus(e.message);notify(e.message,true);}finally{backupBusy=false;backupControls();}
};
$('backup-restore').onclick=()=>$('backup-input').click();
function unpackImage(x){if(typeof x.base64!=='string'||x.base64.length>42*1024*1024)throw Error('Image de sauvegarde trop volumineuse.');const text=atob(x.base64),bytes=new Uint8Array(text.length);if(!bytes.length||bytes.length>30*1024*1024)throw Error('Image de sauvegarde invalide.');for(let i=0;i<text.length;i++)bytes[i]=text.charCodeAt(i);return new Blob([bytes],{type:x.type});}
function sameCreation(a,b){
 if(a.kind!==b.kind)return false;
 const normalized=c=>{if(c.kind==='ad')return A.sanitize(c.ad);
  const x=c.label;return Object.fromEntries(['type','brand','name','price','old','quantity','unit','note','mediaId','productCode','photoCredit'].map(k=>[k,x[k]??(k==='mediaId'?null:'')]));
 };
 return JSON.stringify(normalized(a))===JSON.stringify(normalized(b));
}
async function restoreBackup(file){
 if(file.size>75*1024*1024)throw Error('Fichier de sauvegarde trop volumineux.');
 const value=JSON.parse(await file.text());
 if(value.format!==BACKUP_FORMAT||value.version!==1||!Array.isArray(value.creations)||value.creations.length>300||!Array.isArray(value.images)||!value.printPlan||!Array.isArray(value.printPlan.slots)||value.printPlan.slots.length>6||!['large','compact'].includes(value.printPlan.layout))throw Error('Ce fichier n’est pas une sauvegarde de créations Sable Noir Studio valide.');
 const seen=new Set(),imgIds=new Set(),validId=id=>typeof id==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(id);
 for(const img of value.images){if(!validId(img.id)||imgIds.has(img.id)||!['image/png','image/jpeg','image/webp','image/gif'].includes(img.type)||typeof img.name!=='string'||typeof img.base64!=='string')throw Error('Image de sauvegarde invalide.');imgIds.add(img.id);}
 for(const c of value.creations){
  if(!validId(c.id)||seen.has(c.id))throw Error('Identifiant de création invalide.');seen.add(c.id);
  if(c.kind==='yellow'){if(!c.label||!['type','brand','name','price','old','quantity','unit','note'].every(k=>typeof c.label[k]==='string')||!validLabelForPrint(c.label))throw Error('Une étiquette de la sauvegarde est invalide.');if(c.label.mediaId&&!imgIds.has(c.label.mediaId))throw Error('Un visuel manque dans la sauvegarde.');}
  else if(c.kind==='ad'){c.ad=A.sanitize(c.ad);if([c.ad.mediaId,...(c.ad.visualLayers||[]).map(l=>l.mediaId)].some(id=>id&&!imgIds.has(id)))throw Error('Un visuel manque dans la sauvegarde.');}
  else throw Error('Modèle de création inconnu.');
 }
 if(value.printPlan.slots.some(id=>!seen.has(id)))throw Error('Planche de sauvegarde invalide.');
 if(!confirm('Restaurer les créations dans la bibliothèque ? Les créations actuelles seront conservées et la planche mixte active sera remplacée par celle de la sauvegarde.')){backupStatus('Restauration annulée.');return;}
 const initial=await api('/api/state');state=initial;
 const idMap=new Map(),uploaded=[];
 try{
  for(const img of value.images){
   const existing=initial.media.find(m=>m.id===img.id&&m.type===img.type);if(existing){idMap.set(img.id,existing.id);continue;}
   const b=unpackImage(img),p=img.product,params=new URLSearchParams({name:img.name});if(img.credit)params.set('credit',img.credit);if(Array.isArray(img.visualSources)&&img.visualSources.length)params.set('visualSources',JSON.stringify(img.visualSources));if(p?.code)for(const[k,v]of Object.entries({code:p.code,productName:p.name,brand:p.brand,source:p.source,provider:p.provider,sourceDate:p.date,quantityText:p.quantityText,credit:p.credit,license:p.license,sourcePage:p.sourcePage,transparent:p.transparent?'1':'0'})){if(v!=null)params.set(k,String(v));}
   const saved=await api('/api/media?'+params,{method:'POST',headers:{'Content-Type':img.type},body:b});idMap.set(img.id,saved.id);uploaded.push(saved.id);
  }
  state=await api('/api/state');
  const existing=new Map(records().map(c=>[c.id,c])),creationMap=new Map(),newRecords=[];
  for(const c of value.creations){
   let record=c.kind==='yellow'?{id:c.id,kind:'yellow',label:{...c.label,mediaId:c.label.mediaId?idMap.get(c.label.mediaId):null}}:{id:c.id,kind:'ad',ad:{...c.ad,mediaId:c.ad.mediaId?idMap.get(c.ad.mediaId):null,visualLayers:(c.ad.visualLayers||[]).map(l=>({...l,mediaId:idMap.get(l.mediaId)}))}};
   const match=existing.get(record.id);
   if(match&&sameCreation(match,record)){creationMap.set(c.id,match.id);continue;}
   if(match)record.id=uid();creationMap.set(c.id,record.id);newRecords.push(record);
  }
  if(records().length+newRecords.length>300)throw Error('La restauration dépasserait la limite de 300 créations.');
  const printPlan={layout:value.printPlan.layout,slots:value.printPlan.slots.map(id=>creationMap.get(id))};
  state=newRecords.length?await api('/api/creations',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({creations:newRecords,printPlan,revision:state.revision})}):await api('/api/print-plan',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({printPlan,revision:state.revision})});
  syncViews();notify('Sauvegarde restaurée.');backupStatus('Restauration terminée. Les créations existantes ont été conservées.');
 }catch(e){for(const id of uploaded){try{await api('/api/media/'+id,{method:'DELETE'});}catch{}}await load();throw e;}
}
$('backup-input').onchange=async e=>{const file=e.target.files?.[0];e.target.value='';if(!file||backupBusy||pending)return;backupBusy=true;pending=true;backupControls();render();backupStatus('Lecture de la sauvegarde…');try{await restoreBackup(file);}catch(err){backupStatus(err.message);notify(err.message,true);}finally{backupBusy=false;pending=false;backupControls();render();}};
backupControls();
if(typeof window.showSaveFilePicker==='function'){
 handleRead().then(async h=>{if(!h)return;autoHandle=h;autoEnabled=await h.queryPermission({mode:'readwrite'})==='granted';backupControls();if(autoEnabled)await writeAutomatic(true);else backupStatus('Réactivez l’accès au fichier de sauvegarde sur cet appareil.');}).catch(()=>{});
 setInterval(()=>{if(autoEnabled)writeAutomatic(false);},60000);
}
async function syncPlanFromServer(){
 if(view!=='print'||pending||exporting||document.hidden)return;
 const revision=state.revision;
 try{const fresh=await api('/api/state');if(view==='print'&&!pending&&state.revision===revision&&fresh.revision!==revision){state=fresh;syncViews();}}catch{}
}
setInterval(syncPlanFromServer,30000);
window.addEventListener('focus',syncPlanFromServer);
async function exportCreations(creations,layout='large',filename='promotions'){
 if(!Array.isArray(creations)||!creations.length)throw Error('Aucune création à imprimer.');
 if(!['large','compact'].includes(layout))throw Error('Disposition A4 inconnue.');
 await document.fonts?.ready;
 const output=[],media=[...state.media];
 for(let i=0;i<creations.length;i+=6){
   const chunk=creations.slice(i,i+6),canvas=await P.renderPage({layout,slots:chunk.map(c=>c.id)},chunk,options(media));
   const blob=await canvasBlob(canvas);
   output.push({bytes:new Uint8Array(await blob.arrayBuffer()),width:canvas.width,height:canvas.height});canvas.width=1;canvas.height=1;
 }
 const bytes=globalThis.sableNoirPdfBytes(output,297,210);
 fileDownload(new Blob([bytes],{type:'application/pdf'}),filename+'.pdf');return output.length;
}
globalThis.PrintStudio={onShow:()=>render(),refresh,updateYellowButton,saveRecords,exportCreations};updateYellowButton();
})();

