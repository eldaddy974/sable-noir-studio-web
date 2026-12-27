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
  // Preserve the month, source stock notice and source price-per-litre/kg lines.
  const sourceNotes=source.filter(t=>/^(?:soit\b|prix\s*\/\s*(?:l|kg)\b|prix\s+au\s+(?:litre|kilo))/i.test(t));
  const note=[f.note,...sourceNotes].filter(Boolean).join(' • ');
  const fields={...ad.fields,brand:f.brand,product:f.name,price:f.price,hook:monthly.date||monthly.values.hook||'',notes:note||monthly.values.notes||''};
  if(f.old)fields.oldPrice=f.old;
  ad.fields=Object.fromEntries(A.templates[template].fields.map(spec=>[spec.id,String(fields[spec.id]||'').slice(0,spec.max)]));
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
  const entry={id:c.id,kind:'slide',name:[c.ad.fields.brand,c.ad.fields.product].filter(Boolean).join(' — ').slice(0,100),start:start||null,end:end||null,duration,enabled:old?.enabled??true,...c.ad};
  if(index===undefined){byId.set(c.id,next.length);next.push(entry);}else next[index]=entry;
 }
 if(next.length>500)throw Error('La playlist est limitée à 500 contenus.');return next;
}
globalThis.SableOteBatch={planOte,validatedRows,pages,campaigns};
if(typeof document==='undefined'||standalone)return;
const root=$('ad-ote-batch');if(!root)return;
root.innerHTML='<summary>Importer les promotions mensuelles (Oté)</summary><div class="ote-batch"><p class="helper">Un seul PowerPoint : une promotion Oté par diapositive, pour l’impression et l’écran.</p><label for="ote-batch-file" class="btn secondary wide">Choisir le PowerPoint (.ppt, .pptx…)</label><input id="ote-batch-file" type="file" accept=".ppt,.pptx,.pptm,.pps,.ppsx,.ppsm,.pot,.potx,.potm" hidden><p id="ote-batch-plan" role="status" class="product-status"></p><button id="ote-batch-create" type="button" class="btn primary wide" hidden>Créer toutes les promotions</button><progress id="ote-batch-progress" hidden max="1" value="0"></progress><p id="ote-batch-status" class="product-status" role="status" aria-live="polite"></p><section id="ote-batch-results" hidden><div class="ote-batch-theme-all" id="ote-batch-theme-all"><div id="ote-batch-style-all"></div><button id="ote-batch-apply-style" type="button" class="btn secondary wide">Appliquer le thème et les couleurs à toutes les diapos</button><p class="helper">Ou choisissez un thème et des couleurs différents dans chaque diapo.</p></div><div id="ote-batch-list" class="ote-batch-list"></div><label for="ote-batch-layout">Disposition des étiquettes A4 paysage</label><select id="ote-batch-layout"><option value="large">2 × 3, grandes</option><option value="compact">3 × 2, compactes</option></select><button id="ote-batch-save" type="button" class="btn secondary wide">Enregistrer toutes dans Mes créations</button><button id="ote-batch-pdf" type="button" class="btn primary wide">Télécharger toutes les planches PDF</button><details class="ote-batch-screen"><summary>Préparer la diffusion écran</summary><div class="field-grid"><div><label for="ote-batch-start">Début (facultatif)</label><input id="ote-batch-start" type="date"></div><div><label for="ote-batch-end">Fin (facultatif)</label><input id="ote-batch-end" type="date"></div></div><label for="ote-batch-duration">Durée par publicité (secondes)</label><input id="ote-batch-duration" type="number" min="2" max="180" value="10"><button id="ote-batch-playlist" type="button" class="btn primary wide">Ajouter toutes à la playlist</button><p class="helper">La diffusion ne change pas tant que vous ne publiez pas la playlist.</p></details><p class="helper">Modifiez les promotions ici avant d’enregistrer, d’imprimer ou de préparer la diffusion. Si vous modifiez un prix, vérifiez également les prix au litre/kg repris dans les mentions du PowerPoint. Après enregistrement, les créations et campagnes sont aussi modifiables séparément dans leurs espaces respectifs.</p></section></div>';
const el=id=>$('ote-batch-'+id);
let doc=null,plan=[],fileName='',pendingFileName='',rows=[],busy=false,sequence=0,batchStyle=null,rowEditors=[];
try{const saved=JSON.parse(localStorage.getItem(KEY)||'null');if(saved?.rows?.length&&saved.rows.length<=120&&saved.rows.every(r=>Object.hasOwn(A.themes,r.ad?.theme)&&r.id)){rows=saved.rows.map(r=>({...r,ad:{...A.upgradePalette(r.ad),imageTransform:A.normalizeImageTransform(r.ad.imageTransform)}}));fileName=saved.fileName||'';}}catch{}
function persist(){try{localStorage.setItem(KEY,JSON.stringify({rows,fileName}));}catch{el('status').textContent='Le stockage local est indisponible. Enregistrez les créations avant de fermer.';}}
function setBusy(on){busy=on;for(const id of ['file','create','save','pdf','playlist','layout','start','end','duration','apply-style'])el(id).disabled=on;for(const n of [...el('list').querySelectorAll('input,textarea,select,button'),...el('theme-all').querySelectorAll('input,select')])n.disabled=on;}
function report(msg){el('status').textContent=msg;}
const make=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n;};
function refreshOptions(select,row){const media=state.media.filter(m=>m.type.startsWith('image/'));select.replaceChildren(new Option('Aucun visuel',''),...media.map(m=>new Option(m.name,m.id)));if(row.ad.mediaId&&!media.some(m=>m.id===row.ad.mediaId))select.append(new Option('Visuel importé (actualisation nécessaire)',row.ad.mediaId));select.value=row.ad.mediaId||'';}
function renderRows(){
 el('list').replaceChildren();rowEditors=[];el('results').hidden=!rows.length;
 if(!rows.length)return;
 el('plan').textContent=(fileName?fileName+' · ':'')+rows.length+' promotions · '+pages(rows).length+' feuilles A4 de 6';
 if(C){batchStyle=C.styleOf(rows[0].ad);el('style-all').replaceChildren();C.mountStyle(el('style-all'),{id:'ote-all-style',getStyle:()=>batchStyle,change:s=>{batchStyle=s;},title:'Thème du lot'});el('apply-style').onclick=()=>{if(busy)return;for(const row of rows)Object.assign(row.ad,batchStyle);persist();for(const editor of rowEditors){editor.style?.sync();editor.currentTitle();editor.paint();}report('Thème et couleurs appliqués aux '+rows.length+' diapositives.');};}
 for(const [index,row] of rows.entries()){
  const card=make('details','ote-batch-row'),summary=make('summary'),body=make('div','ote-batch-fields');
  const currentTitle=()=>{summary.textContent='Diapo '+row.number+' · '+[row.ad.fields.brand,row.ad.fields.product,row.ad.fields.price].filter(Boolean).join(' — ')+' · '+A.themes[row.ad.theme].label;};
  currentTitle();card.append(summary);if(row.pptxWarnings?.length){const warn=make('p','pptx-warning',row.pptxWarnings.join(' '));body.append(warn);}
  const canvas=make('canvas','ote-batch-preview');canvas.width=640;canvas.height=360;body.append(canvas);
  let image=null,loaded='',g=0,visualEditor=null;
  function draw(ctx,a,img){A.render(ctx,a,img,{placeholders:true});visualEditor?.afterPaint(ctx,img);}
  async function paint(){if(!card.open)return;const ctx=canvas.getContext?.('2d');if(!ctx)return;const a=row.ad;a.template=a.fields.oldPrice?'crossed':'price';const m=state.media.find(m=>m.id===a.mediaId),url=m?.url||'',generation=++g;draw(ctx,a,loaded===url?image:null);if(url&&url!==loaded){try{const img=new Image();img.crossOrigin='anonymous';img.src=url;await img.decode();if(generation===g){loaded=url;image=img;draw(ctx,a,img);}}catch{if(generation===g)report('Diapo '+row.number+' : le visuel ne peut pas être chargé. Actualisez les médias.');}}}
  const visualHost=make('div','ote-visual-tuning');body.append(visualHost);
  visualEditor=C?.mountImageEditor({host:visualHost,canvas,id:'ote-visual-'+row.id,getAd:()=>row.ad,change:t=>{if(busy)return;row.ad.imageTransform=t;persist();paint();},redraw:paint,enabled:()=>!busy})||null;
  const style=C?.mountStyle(body,{id:'ote-style-'+row.id,getStyle:()=>row.ad,change:s=>{if(busy)return;Object.assign(row.ad,s);currentTitle();persist();paint();}});
  rowEditors.push({style,currentTitle,paint,refresh(){if(card.open){refreshOptions(select,row);paint();}}});
  for(const [key,label,max,area] of [['brand','Marque',55],['product','Nom du produit',110,true],['price','Prix de vente',24],['oldPrice','Prix barré (facultatif)',24],['hook','Mois / accroche',90],['notes','Mentions et prix unitaires',180,true],['signature','Signature',90]]){
   const id='ote-field-'+row.id+'-'+key,l=make('label','',label),input=make(area?'textarea':'input');l.htmlFor=id;input.id=id;input.maxLength=max;input.value=row.ad.fields[key]||'';if(area)input.rows=2;
   input.oninput=()=>{row.ad.fields[key]=input.value;row.ad.template=row.ad.fields.oldPrice?'crossed':'price';currentTitle();persist();paint();};body.append(l,input);
  }
  const label=make('label','','Visuel produit'),select=make('select');select.id='ote-media-'+row.id;label.htmlFor=select.id;refreshOptions(select,row);
  select.onchange=()=>{row.ad.mediaId=select.value||null;row.ad.imageTransform=A.normalizeImageTransform();loaded='';image=null;persist();paint();};body.append(label,select);
  const origin=make('details','ote-batch-source'),originSummary=make('summary','','Textes d’origine'),list=make('ul','pptx-sources');for(const t of row.source||[])list.append(make('li','',t));origin.append(originSummary,list);body.append(origin);
  card.append(body);card.ontoggle=()=>{if(card.open){refreshOptions(select,row);paint();}};el('list').append(card);if(index===0){card.open=true;paint();}
 }
}
el('file').onchange=async e=>{const file=e.target.files?.[0];e.target.value='';if(!file||busy)return;const seq=++sequence;doc=null;plan=[];el('create').hidden=true;report('Lecture du PowerPoint…');try{
 const parsed=await SableVisualGroup.readPptxDocument(file);if(seq!==sequence)return;const p=planOte(parsed);if(!p.length||p.length>120)throw Error('Choisissez un PowerPoint de 1 à 120 diapositives.');
 doc=parsed;plan=p;pendingFileName=file.name;el('create').hidden=false;el('create').textContent='Créer les '+p.length+' promotions Oté';el('plan').textContent=p.length+' diapositives · '+pages(p).length+' feuilles A4 · '+p.filter(r=>r.imagePaths.length).length+' visuels détectés';report('Le modèle Oté est choisi automatiquement.');
 }catch(err){report(err.message);}
};
el('create').onclick=async()=>{if(busy||!doc||!plan.length)return;if(rows.length&&!confirm('Remplacer le lot de promotions Oté de ce navigateur ? Les créations et campagnes déjà enregistrées seront conservées.'))return;setBusy(true);el('progress').hidden=false;el('progress').max=plan.length;el('progress').value=0;
 try{const result=await P.processLabelBatch(doc,plan,{concurrency:1,upload:(row,blob)=>api('/api/media?'+new URLSearchParams({name:(pendingFileName.replace(/\.(?:ppt[xm]?|pps[xm]?|pot[xm]?)$/i,'')+' · Oté · diapo '+row.number).slice(0,165)}),{method:'POST',headers:{'Content-Type':blob.type},body:blob}),compose:items=>SableVisualGroup.compose('mixed',items,items.length),makeLabel:(row,media)=>({id:uid(),number:row.number,source:row.source,needsVisual:!!row.imagePaths.length,ad:{...row.ad,mediaId:media?.id||null}}),onProgress:(done,total)=>{el('progress').value=done;report('Importation : '+done+' / '+total);}});
 rows=result.map(x=>x.label);fileName=pendingFileName;persist();doc=null;plan=[];el('create').hidden=true;await load();renderRows();report(rows.length+' promotions prêtes à corriger · '+result.filter(x=>x.media).length+' visuels importés. '+result.filter(x=>x.warnings.length).length+' à vérifier.');}
 catch(e){report(e.message);}finally{el('progress').hidden=true;setBusy(false);}
};
async function action(fn){if(busy||!rows.length)return;setBusy(true);try{const records=validatedRows(rows,state.media);await fn(records);}catch(e){report(e.message);notify(e.message,true);}finally{setBusy(false);}}
el('save').onclick=()=>action(async records=>{if(await PrintStudio.saveRecords(records))report(records.length+' créations enregistrées dans Mes créations, avec leurs thèmes et réglages.');else report('Enregistrement non effectué. Vérifiez le message du Studio.');});
el('pdf').onclick=()=>action(async records=>{report('Génération des '+pages(records).length+' feuilles A4…');await PrintStudio.exportCreations(records,el('layout').value,'promotions-ote');report('PDF prêt : '+pages(records).length+' feuilles A4 paysage.');});
el('playlist').onclick=()=>action(async records=>{const next=campaigns(state.campaigns,records,{start:el('start').value,end:el('end').value,duration:Number(el('duration').value)});if(await saveCampaigns(next))report(records.length+' publicités enregistrées dans le brouillon de la playlist. Rien n’a été publié.');else report('Playlist non modifiée. Vérifiez le message du Studio.');});
globalThis.SableOteBatch.refreshMedia=()=>{for(const editor of rowEditors)editor.refresh();};
renderRows();
})();
