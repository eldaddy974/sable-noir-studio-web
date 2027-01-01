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
const file=document.getElementById('ote-batch-file'),host=document.getElementById('ote-batch-workspace'),status=document.getElementById('ote-batch-status'),resume=document.getElementById('ote-batch-resume');
if(typeof standalone==='undefined'||standalone||!A||!P||!globalThis.SableVisualGroup||!globalThis.SableImportWorkspace){status.textContent='Importateur indisponible. Actualisez le Studio.';return;}
let workspace=null,sequence=0;
function previous(){try{const saved=JSON.parse(localStorage.getItem(KEY)||'null');return saved?.rows?.length&&saved.rows.length<=120&&saved.rows.every(r=>r.id&&Object.hasOwn(A.themes,r.ad?.theme))?saved:null;}catch{return null;}}
function resumeButton(){resume.hidden=!previous();}
function persist(rows,ids,name){
 try{localStorage.setItem(KEY,JSON.stringify({fileName:name,rows:rows.map((r,i)=>({id:r.id,number:r.number,source:r.source||[],needsVisual:!!ids[i],ad:{...r.ad,mediaId:ids[i]||null}}))}));resumeButton();}catch{}
}
const zipInput=document.getElementById('ote-batch-zip');let initialZip=null;
if(zipInput)zipInput.onchange=()=>{initialZip=zipInput.files?.[0]||null;if(initialZip&&workspace&&!workspace.busy)workspace.loadZip(initialZip);};
const schedule=document.createElement('section');schedule.className='iw-schedule';
schedule.innerHTML='<h4>Diffusion du lot</h4><div class="iw-schedule-grid"><label class="iw-field">Période<select data-period></select></label><label class="iw-field" data-manual hidden>Début<input type="date" data-start></label><label class="iw-field" data-manual hidden>Fin incluse<input type="date" data-end></label><label class="iw-field">Durée par publicité (secondes)<input type="number" min="2" max="180" value="10" data-duration></label></div><p class="helper" data-range></p>';
const T=globalThis.SableBatchTools,period=schedule.querySelector('[data-period]');
for(const [v,label] of [['1','Mois prochain'],['2','Mois suivant après celui-ci'],['0','Mois en cours'],['manual','Dates personnalisées']])period.append(new Option(v==='manual'?label:label+' · '+T.monthRange(Number(v)).label,v));
period.value='1';
function updatePeriod(){const manual=period.value==='manual';for(const el of schedule.querySelectorAll('[data-manual]'))el.hidden=!manual;
 const r=manual?null:T.monthRange(Number(period.value));schedule.querySelector('[data-range]').textContent=manual?'Dates facultatives, selon le planning souhaité.':'Du '+r.start+' au '+r.end+' inclus · heure de La Réunion.';}
period.onchange=updatePeriod;updatePeriod();
function getSchedule(){return T.scheduleFor(period.value,schedule.querySelector('[data-start]').value,schedule.querySelector('[data-end]').value,schedule.querySelector('[data-duration]').value);}
function records(rows,ids){return rows.map((r,i)=>{
 const ad=A.sanitize({...r.ad,template:r.ad.fields.oldPrice?'crossed':'price',mediaId:ids[i]||null});
 return {id:r.id,kind:'ad',ad};
});}
function mount(doc,rows,name){
 workspace?.destroy();
 rows.forEach(r=>{r.id=r.id||uid();});
 const actions=[
  {label:'Enregistrer dans Mes créations',async run(rs,ids,report){const cs=records(rs,ids);if(await PrintStudio.saveRecords(cs)){persist(rs,ids,name);report('Toutes les promotions sont enregistrées dans Mes créations.');return true;}else report('Enregistrement non effectué. Vérifiez le message du Studio.');}},
  {label:'Télécharger le PDF A4',async run(rs,ids,report){await PrintStudio.exportCreations(records(rs,ids),'large','promotions-ote');persist(rs,ids,name);report('PDF A4 prêt.');return true;}},
  {label:'Ajouter au brouillon de diffusion',before:()=>{getSchedule();},async run(rs,ids,report){
   const cs=records(rs,ids),next=campaigns(state.campaigns,cs,getSchedule());
   if(await saveCampaigns(next,cs.at(-1)?.id)){persist(rs,ids,name);report('Publicités ajoutées au brouillon. Rien n’a été publié.');return true;}else report('Brouillon non modifié. Vérifiez le message du Studio.');
  }},
  {label:'Publier toute la boucle',primary:true,before:()=>{
   const range=getSchedule();return confirm('Publier la boucle complète ? Les '+rows.length+' publicités seront ajoutées au brouillon, puis toute la playlist et le planning enregistrés seront envoyés au lecteur. Période du lot : '+(range.start||'sans début')+' au '+(range.end||'sans fin')+'.');
  },async run(rs,ids,report){
   const cs=records(rs,ids),next=campaigns(state.campaigns,cs,getSchedule());
   if(!await saveCampaigns(next,cs.at(-1)?.id)){report('Publication annulée. Le brouillon n’a pas été modifié.');return;}
   persist(rs,ids,name);
   if(await publishPlaylist({confirmed:true}))report('Boucle publiée sur le lecteur.');
   else report('Le lot est dans le brouillon. La publication a échoué, vous pouvez réessayer.');
   return true;
  }}
 ];
 workspace=globalThis.SableImportWorkspace.mount(host,{doc,rows,kind:'ote',fileName:name,actions,initialZip,externalZip:true,onBusy:on=>{file.disabled=on;if(zipInput)zipInput.disabled=on;resume.disabled=on;},footerExtra:schedule,getDuration:()=>schedule.querySelector('[data-duration]').value});
 status.textContent='';resumeButton();
}
file.onchange=async e=>{
 const f=e.target.files?.[0];e.target.value='';if(!f||workspace?.busy)return;
 if(workspace?.dirty&&!confirm('Remplacer le lot en cours ? Les modifications non enregistrées seront perdues.'))return;
 const seq=++sequence;workspace?.destroy();workspace=null;host.replaceChildren();file.disabled=true;resume.disabled=true;
 const started=Date.now(),tick=setInterval(()=>status.textContent='Lecture du PowerPoint · '+Math.floor((Date.now()-started)/1000)+' s',1000);
 status.textContent='Lecture du PowerPoint…';
 try{const doc=await SableVisualGroup.readPptxDocument(f);if(seq!==sequence)return;const rows=planOte(doc);
  if(!rows.length||rows.length>120)throw Error('Choisissez un PowerPoint de 1 à 120 diapositives.');
  mount(doc,rows,f.name);
 }catch(err){status.textContent=err.message;}finally{clearInterval(tick);file.disabled=false;resume.disabled=false;}
};
resume.onclick=()=>{if(workspace?.busy||workspace?.dirty&&!confirm('Remplacer le lot en cours ? Les modifications non enregistrées seront perdues.'))return;const saved=previous();if(saved)mount(null,saved.rows,saved.fileName||'Dernier lot');};
function openImport(event){event?.preventDefault();if(typeof show==='function')show('ads');root.open=true;root.scrollIntoView?.({behavior:'smooth',block:'start'});file.focus?.();}
for(const id of ['ad-ote-import-shortcut','mix-ote-import-shortcut','campaign-ote-import-shortcut']){const el=document.getElementById(id);if(el)el.onclick=openImport;}
globalThis.SableOteBatch.refreshMedia=()=>{};
resumeButton();
})();
