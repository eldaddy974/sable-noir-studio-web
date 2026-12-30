/* Monthly Oté import: one editable promotion, reusable for print and screen, per slide. */
(function(){
'use strict';
const A=globalThis.SableAd,P=globalThis.SablePptxDraft,C=globalThis.SableAdControls;
const KEY='sable-noir-ote-batch-v1';
function planOte(doc){
 return P.batchPlan(doc).map((row,i)=>{
  const slide=doc.slides[i],f=row.fields,template=f.old?'crossed':'price';
  const ad=A.defaults('ote2',template);
  const monthly=P.monthlySuggestions(slide,A.templates[template].fields);
  const source=(slide.blocks||[]).map(b=>b.text);
  // Preserve the month and source price-per-litre/kg lines; omit the stock notice.
  const sourceNotes=source.filter(t=>/^(?:soit\b|prix\s*\/\s*(?:l|kg)\b|prix\s+au\s+(?:litre|kilo))/i.test(t));
  const note=A.cleanNotes([f.note,...sourceNotes].filter(Boolean).join(' • '));
  const quantity=P.totalQuantity([f.name||'']);
  const fields={...ad.fields,product:A.productWithBrand(f.name,f.brand),capacity:quantity?quantity.quantity+' '+quantity.unit:'',price:f.price,hook:monthly.date||P.sourceDate(slide.blocks||[])||monthly.values.hook||'',notes:note||A.cleanNotes(monthly.values.notes)};
  if(f.old)fields.oldPrice=f.old;
  ad.fields=Object.fromEntries(A.templates[template].fields.map(spec=>[spec.id,String(fields[spec.id]||'').slice(0,spec.max)]));
  const parts=A.quantityParts(ad.fields.capacity);ad.capacityUnit=parts.unit;ad.fields.capacity=A.formatQuantity(parts.value,parts.unit);
  ad.notesAuto=!ad.fields.notes;
  if(ad.notesAuto)ad.fields.notes=A.unitMention(ad.fields.capacity,ad.fields.price,ad.fields.oldPrice,ad.capacityUnit);
  const warnings=[...row.warnings];if(note.length>180)warnings.push('Mentions longues : vérifiez les textes originaux.');
  return {...row,ad,source,warnings};
 });
}
const amount=v=>{const s=String(v||'').trim().replace(/\s/g,'').replace(/€$/,'').replace('€','.').replace(',','.');return /^\d{1,5}(?:\.\d{1,2})?$/.test(s)?Number(s):null;};
function validatedRows(rows,media){
 return rows.map(({id,number,ad,needsVisual})=>{
  const label='Diapo '+number+' : ';
  const p=amount(ad.fields.price),old=ad.fields.oldPrice?amount(ad.fields.oldPrice):null;
  if(p===null||ad.fields.oldPrice&&old===null)throw Error(label+'vérifiez les prix.');
  if(old!==null&&old<=p)throw Error(label+'le prix barré doit être supérieur au prix de vente, ou être retiré.');
  if(needsVisual&&!ad.mediaId)throw Error(label+'sélectionnez le visuel du produit.');
  if(ad.mediaId&&!media.some(m=>m.id===ad.mediaId&&m.type.startsWith('image/')))throw Error(label+'le visuel n’est plus disponible. Sélectionnez-en un autre.');
  const template=ad.fields.oldPrice?'crossed':'price';
  try{return {id,kind:'ad',ad:A.sanitize({...ad,template})};}catch(e){throw Error(label+e.message);}
 });
}
function pages(creations){const out=[];for(let i=0;i<creations.length;i+=6)out.push(creations.slice(i,i+6));return out;}
function campaigns(existing,creations,schedule){
 const {start,end,duration}=schedule;if(start&&end&&start>end)throw Error('La fin doit suivre le début.');
 if(!Number.isInteger(duration)||duration<2||duration>180)throw Error('Durée : entre 2 et 180 secondes.');
 // Same IDs update the batch's previous campaigns without overwriting other campaigns.
 const next=existing.slice(),byId=new Map(next.map((v,i)=>[v.id,i]));
 for(const c of creations){const index=byId.get(c.id),old=index===undefined?null:next[index];
  const entry={id:c.id,kind:'slide',name:A.productWithBrand(A.displayProduct(c.ad.fields),c.ad.fields.brand).slice(0,100),start:start||null,end:end||null,duration,enabled:old?.enabled??true,...c.ad};
  if(index===undefined){byId.set(c.id,next.length);next.push(entry);}else next[index]=entry;
 }
 if(next.length>500)throw Error('La playlist est limitée à 500 contenus.');return next;
}
globalThis.SableOteBatch={planOte,validatedRows,pages,campaigns};
if(typeof document==='undefined')return;
const root=document.getElementById('ad-ote-batch');if(!root)return;
const el=id=>document.getElementById('ote-batch-'+id);
if(typeof standalone==='undefined'||standalone||!A||!P||!globalThis.SableVisualGroup){const status=el('status');if(status)status.textContent='Importateur indisponible : actualisez le Studio. Si le message persiste, signalez-le.';return;}
if(!el('file')||!el('create'))return;
let doc=null,plan=[],fileName='',pendingFileName='',rows=[],busy=false,sequence=0,batchStyle=null,rowEditors=[],qualitySession=null,qualityView=null,photosView=null;
const qualityHost=document.createElement('div'),photosHost=document.createElement('div'),textHost=document.createElement('div');el('create').before(textHost,photosHost,qualityHost);
const normalizeTransform=A.normalizeImageTransform||(()=>({scale:1,x:0,y:0,rotation:0}));
try{const saved=JSON.parse(localStorage.getItem(KEY)||'null');if(saved?.rows?.length&&saved.rows.length<=120&&saved.rows.every(r=>Object.hasOwn(A.themes,r.ad?.theme)&&r.id)){rows=saved.rows.map(r=>{
 const fields={...r.ad.fields,notes:A.cleanNotes(r.ad.fields?.notes)};fields.product=A.productWithBrand(fields.product,fields.brand).slice(0,110);delete fields.brand;
 return {...r,ad:{...A.upgradePalette(r.ad),fields,capacityUnit:r.ad.capacityUnit||A.quantityParts(fields.capacity).unit,notesAuto:typeof r.ad.notesAuto==='boolean'?r.ad.notesAuto:!fields.notes,imageTransform:normalizeTransform(r.ad.imageTransform)}};
 });fileName=saved.fileName||'';}}catch{}
function persist(){try{localStorage.setItem(KEY,JSON.stringify({rows,fileName}));}catch{el('status').textContent='Le stockage local est indisponible. Enregistrez les créations avant de fermer.';}}
function setBusy(on){busy=on;qualityHost.inert=on;photosHost.inert=on;textHost.inert=on;for(const id of ['file','create','save','pdf','playlist','layout','start','end','duration','apply-style'])el(id).disabled=on;for(const n of [...el('list').querySelectorAll('input,textarea,select,button'),...el('theme-all').querySelectorAll('input,select,button')])n.disabled=on;}
function report(msg){el('status').textContent=msg;}
function optionalControl(callback){try{return callback();}catch(e){console.warn('Oté — réglage avancé indisponible :',e.message);return null;}}
const make=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n;};
function refreshOptions(select,row){const media=state.media.filter(m=>m.type.startsWith('image/'));select.replaceChildren(new Option('Aucun visuel',''),...media.map(m=>new Option(m.name,m.id)));if(row.ad.mediaId&&!media.some(m=>m.id===row.ad.mediaId))select.append(new Option('Visuel importé (actualisation nécessaire)',row.ad.mediaId));select.value=row.ad.mediaId||'';}
function renderRows(){
 el('list').replaceChildren();rowEditors=[];el('results').hidden=!rows.length;
 if(!rows.length)return;
 el('plan').textContent=(fileName?fileName+' · ':'')+rows.length+' promotions · '+pages(rows).length+' feuilles A4 de 6';
 const resultTitle=document.getElementById('ote-batch-results-title');if(resultTitle)resultTitle.textContent=rows.length+' promotions créées';
 el('save').textContent='Enregistrer les '+rows.length+' promotions dans Mes créations';
 const all=el('theme-all');
 const batchControls=C?optionalControl(()=>{
  batchStyle=C.styleOf(rows[0].ad);el('style-all').replaceChildren();const mount=C.mountStyle(el('style-all'),{id:'ote-all-style',getStyle:()=>batchStyle,change:s=>{batchStyle=s;},title:'Thème du lot'});
  el('apply-style').onclick=()=>{if(busy)return;for(const row of rows)Object.assign(row.ad,batchStyle);persist();for(const editor of rowEditors){optionalControl(()=>editor.style?.sync());editor.currentTitle();editor.paint();}report('Thème et couleurs appliqués aux '+rows.length+' diapositives.');};
  return mount;
 }):null;
 if(all)all.hidden=!batchControls;

 for(const [index,row] of rows.entries()){
  const card=make('details','ote-batch-row'),summary=make('summary'),body=make('div','ote-batch-fields');
  const currentTitle=()=>{summary.textContent='Diapo '+row.number+' · '+[row.ad.fields.brand,row.ad.fields.product,row.ad.fields.price].filter(Boolean).join(' — ')+' · '+A.themes[row.ad.theme].label;};
  currentTitle();card.append(summary);if(row.pptxWarnings?.length){const warn=make('p','pptx-warning',row.pptxWarnings.join(' '));body.append(warn);}
  const canvas=make('canvas','ote-batch-preview');canvas.width=640;canvas.height=360;body.append(canvas);
  let image=null,loaded='',g=0,visualEditor=null;
  function draw(ctx,a,img){try{A.render(ctx,a,img,{placeholders:true});}catch(e){console.warn('Oté — aperçu :',e.message);return;}optionalControl(()=>visualEditor?.afterPaint(ctx,img));}
  async function paint(){if(!card.open)return;const ctx=canvas.getContext?.('2d');if(!ctx)return;const a=row.ad;a.template=a.fields.oldPrice?'crossed':'price';const m=state.media.find(m=>m.id===a.mediaId),url=m?.url||'',generation=++g;draw(ctx,a,loaded===url?image:null);if(url&&url!==loaded){try{const img=new Image();img.crossOrigin='anonymous';img.src=url;await img.decode();if(generation===g){loaded=url;image=img;draw(ctx,a,img);}}catch{if(generation===g)report('Diapo '+row.number+' : le visuel ne peut pas être chargé. Actualisez les médias.');}}}
  const visualHost=make('div','ote-visual-tuning');body.append(visualHost);
  visualEditor=optionalControl(()=>C?.mountImageEditor({host:visualHost,canvas,id:'ote-visual-'+row.id,getAd:()=>row.ad,change:t=>{if(busy)return;row.ad.imageTransform=t;persist();paint();},redraw:paint,enabled:()=>!busy}))||null;
  const style=optionalControl(()=>C?.mountStyle(body,{id:'ote-style-'+row.id,getStyle:()=>row.ad,change:s=>{if(busy)return;Object.assign(row.ad,s);currentTitle();persist();paint();}}));
  rowEditors.push({style,currentTitle,paint,refresh(){if(card.open){refreshOptions(select,row);paint();}}});
  for(const [key,label,max,area] of [['product','Nom du produit',110,true],['capacity','Contenance ou nombre d’unités',55],['price','Prix de vente (ex. 8,99 ou 8.99)',24],['oldPrice','Ancien prix (facultatif, ex. 8,99 ou 8.99)',24],['hook','Mois / accroche',90],['notes','Mentions et prix unitaires',180,true],['signature','Signature',90]]){
   if(key==='capacity'){
    const parts=A.quantityParts(row.ad.fields.capacity),unit=row.ad.capacityUnit||parts.unit;
    const l=make('label','',label),input=make('input'),select=make('select'),group=make('div','quantity-choice');
    input.id='ote-field-'+row.id+'-capacity';l.htmlFor=input.id;input.maxLength=max;input.value=unit==='free'?row.ad.fields.capacity||'':parts.value;input.inputMode=unit==='free'?'text':'decimal';
    select.setAttribute('aria-label','Unité de contenance');for(const u of A.quantityUnits)select.append(new Option(u==='free'?'Texte libre':u,u));select.value=unit;
    const change=()=>{row.ad.capacityUnit=select.value;row.ad.fields.capacity=A.formatQuantity(input.value,select.value);if(row.ad.notesAuto){row.ad.fields.notes=A.unitMention(row.ad.fields.capacity,row.ad.fields.price,row.ad.fields.oldPrice,row.ad.capacityUnit);const notes=body.querySelector('#ote-field-'+row.id+'-notes');if(notes)notes.value=row.ad.fields.notes;}persist();paint();};
    input.oninput=change;select.onchange=()=>{input.inputMode=select.value==='free'?'text':'decimal';change();};
    group.append(input,select);body.append(l,group);continue;
   }
   const id='ote-field-'+row.id+'-'+key,l=make('label','',label),input=make(area?'textarea':'input');l.htmlFor=id;input.id=id;input.maxLength=max;input.value=row.ad.fields[key]||'';if(area)input.rows=2;
   input.oninput=()=>{row.ad.fields[key]=input.value;row.ad.template=row.ad.fields.oldPrice?'crossed':'price';
    if(key==='notes')row.ad.notesAuto=false;
    if(['price','oldPrice'].includes(key)&&row.ad.notesAuto){row.ad.fields.notes=A.unitMention(row.ad.fields.capacity,row.ad.fields.price,row.ad.fields.oldPrice,row.ad.capacityUnit);const notes=body.querySelector('#ote-field-'+row.id+'-notes');if(notes)notes.value=row.ad.fields.notes;}
    currentTitle();persist();paint();};
   if(['price','oldPrice'].includes(key)){input.inputMode='decimal';input.onblur=()=>{input.value=A.formatPrice(input.value);row.ad.fields[key]=input.value;persist();paint();};}
   body.append(l,input);
   if(key==='notes'){const toggle=make('input');toggle.type='checkbox';toggle.checked=!!row.ad.notesAuto;const tl=make('label','ad-auto-mention');tl.append(toggle,document.createTextNode(' Calculer automatiquement la mention'));toggle.onchange=()=>{row.ad.notesAuto=toggle.checked;if(toggle.checked){row.ad.fields.notes=A.unitMention(row.ad.fields.capacity,row.ad.fields.price,row.ad.fields.oldPrice,row.ad.capacityUnit);input.value=row.ad.fields.notes;}persist();paint();};body.append(tl);}
  }
  const label=make('label','','Visuel produit'),select=make('select');select.id='ote-media-'+row.id;label.htmlFor=select.id;refreshOptions(select,row);
  select.onchange=()=>{row.ad.mediaId=select.value||null;row.ad.imageTransform=normalizeTransform();loaded='';image=null;persist();paint();};body.append(label,select);
  const origin=make('details','ote-batch-source'),originSummary=make('summary','','Textes d’origine'),list=make('ul','pptx-sources');for(const t of row.source||[])list.append(make('li','',t));origin.append(originSummary,list);body.append(origin);
  card.append(body);card.ontoggle=()=>{if(card.open){refreshOptions(select,row);paint();}};el('list').append(card);if(index===0){card.open=true;paint();}
 }
}
el('file').onchange=async e=>{const file=e.target.files?.[0];e.target.value='';if(!file||busy)return;const seq=++sequence;doc=null;plan=[];qualitySession=null;qualityView?.destroy();qualityView=null;photosView?.destroy();photosView=null;photosHost.replaceChildren();qualityHost.replaceChildren();textHost.replaceChildren();el('create').hidden=true;report('Lecture du PowerPoint…');try{
 const parsed=await SableVisualGroup.readPptxDocument(file);if(seq!==sequence)return;const p=planOte(parsed);if(!p.length||p.length>120)throw Error('Choisissez un PowerPoint de 1 à 120 diapositives.');
 doc=parsed;plan=p;P.mountBatchText(textHost,parsed,p,{ote:true,adSpecs:A.templates.crossed.fields});qualitySession=SablePptxQuality.createSession(parsed,{requireZip:true});qualityHost.hidden=true;qualitySession.onChange(()=>{qualityHost.hidden=qualitySession?.zipOnly??true;el('create').hidden=qualitySession.zipOnly&&qualitySession.zipMissing(p).length>0;});qualityView=SablePptxQuality.mountBatch(qualityHost,qualitySession,p);photosView=globalThis.SablePptxPhotos?.mount(photosHost,parsed,p,qualitySession);pendingFileName=file.name;el('create').hidden=qualitySession.zipOnly&&qualitySession.zipMissing(p).length>0;el('create').textContent='Créer les '+p.length+' promotions Oté';el('plan').textContent=p.length+' diapositives · '+pages(p).length+' feuilles A4 · '+p.filter(r=>r.imagePaths.length).length+' diapos avec visuel candidat · '+parsed.slides.filter(s=>s.hasBackdrop).length+' diapos avec fond écarté';report('Le modèle Oté est choisi automatiquement.');
 }catch(err){report(err.message);}
};
el('create').onclick=async()=>{if(busy||!doc||!plan.length)return;if(qualitySession?.busy){report('Attendez la fin de l’amélioration du visuel.');return;}if(qualitySession.zipOnly){const missing=qualitySession.zipMissing(plan);if(missing.length){report('Sélectionnez les photos du ZIP pour les diapos '+missing.join(', ')+'. Aucune promotion créée.');return;}}if(rows.length&&!confirm('Remplacer le lot de promotions Oté de ce navigateur ? Les créations et campagnes déjà enregistrées seront conservées.'))return;setBusy(true);el('progress').hidden=false;el('progress').max=plan.length;el('progress').value=0;
 try{const result=await P.processLabelBatch(doc,plan,{concurrency:1,zipOnly:qualitySession.zipOnly,visualOverride:(row,paths)=>qualitySession.zipOnly?qualitySession.zipOverride(row.number,paths):qualitySession.override(row.number,paths),upload:(row,blob)=>{const params=new URLSearchParams({name:(pendingFileName.replace(/\.(?:ppt[xm]?|pps[xm]?|pot[xm]?)$/i,'')+' · Oté · diapo '+row.number).slice(0,165)}),source=qualitySession.sourceInfo(row.number,row.imagePaths);if(source?.sourcePage)params.set('visualSources',JSON.stringify([{name:source.title,source:source.sourcePage}]));return api('/api/media?'+params,{method:'POST',headers:{'Content-Type':blob.type},body:blob});},compose:items=>SableVisualGroup.compose('mixed',items,items.length),makeLabel:(row,media)=>({id:uid(),number:row.number,source:row.source,needsVisual:!!row.imagePaths.length||!!qualitySession.override(row.number,row.imagePaths.slice(0,8)),ad:{...row.ad,mediaId:media?.id||null}}),onProgress:(done,total)=>{el('progress').value=done;report('Importation : '+done+' / '+total);}});
 rows=result.map(x=>x.label);fileName=pendingFileName;persist();doc=null;plan=[];qualitySession=null;qualityView?.destroy();qualityView=null;photosView?.destroy();photosView=null;photosHost.replaceChildren();qualityHost.replaceChildren();textHost.replaceChildren();el('create').hidden=true;await load();renderRows();report(rows.length+' promotions créées · '+result.filter(x=>x.media).length+' visuels importés. Vérifiez les aperçus puis enregistrez-les dans Mes créations.');
 const title=document.getElementById('ote-batch-results-title');title?.scrollIntoView?.({behavior:'smooth',block:'start'});title?.focus?.({preventScroll:true});}
 catch(e){report(e.message);}finally{el('progress').hidden=true;setBusy(false);}
};
async function action(fn){if(busy||!rows.length)return;setBusy(true);try{const records=validatedRows(rows,state.media);await fn(records);}catch(e){report(e.message);notify(e.message,true);}finally{setBusy(false);}}
el('save').onclick=()=>action(async records=>{if(await PrintStudio.saveRecords(records))report(records.length+' créations enregistrées dans Mes créations, avec leurs thèmes et réglages.');else report('Enregistrement non effectué. Vérifiez le message du Studio.');});
el('pdf').onclick=()=>action(async records=>{report('Génération des '+pages(records).length+' feuilles A4…');await PrintStudio.exportCreations(records,el('layout').value,'promotions-ote');report('PDF prêt : '+pages(records).length+' feuilles A4 paysage.');});
el('playlist').onclick=()=>action(async records=>{const next=campaigns(state.campaigns,records,{start:el('start').value,end:el('end').value,duration:Number(el('duration').value)});if(await saveCampaigns(next,records.at(-1)?.id))report(records.length+' publicités enregistrées dans le brouillon de la playlist. Rien n’a été publié.');else report('Playlist non modifiée. Vérifiez le message du Studio.');});
function openImport(event){event?.preventDefault();if(typeof show==='function')show('ads');root.open=true;root.scrollIntoView?.({behavior:'smooth',block:'start'});el('file').focus?.();}
for(const id of ['ad-ote-import-shortcut','mix-ote-import-shortcut','campaign-ote-import-shortcut']){const shortcut=document.getElementById(id);if(shortcut)shortcut.onclick=openImport;}
globalThis.SableOteBatch.refreshMedia=()=>{for(const editor of rowEditors)optionalControl(()=>editor.refresh());};
report('Choisissez votre PowerPoint mensuel.');renderRows();
})();



