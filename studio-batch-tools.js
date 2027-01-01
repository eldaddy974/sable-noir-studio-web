/* Calendar and matching helpers for the PowerPoint batch workspace. */
(function(root){
'use strict';
function localMonth(now=new Date()){
 const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Indian/Reunion',year:'numeric',month:'2-digit'}).formatToParts(now).map(p=>[p.type,p.value]));
 return {year:Number(parts.year),month:Number(parts.month)};
}
function monthRange(offset=0,now=new Date()){
 const {year,month}=localMonth(now),first=new Date(Date.UTC(year,month-1+offset,1));
 const y=first.getUTCFullYear(),m=first.getUTCMonth()+1,last=new Date(Date.UTC(y,m,0)).getUTCDate();
 const prefix=y+'-'+String(m).padStart(2,'0');
 return {start:prefix+'-01',end:prefix+'-'+String(last).padStart(2,'0'),label:new Intl.DateTimeFormat('fr-FR',{month:'long',year:'numeric',timeZone:'UTC'}).format(first)};
}
function validDate(s){if(!s)return true;if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;const d=new Date(s+'T00:00:00Z');return !Number.isNaN(d.getTime())&&d.toISOString().slice(0,10)===s;}
function scheduleFor(mode,start,end,duration,now=new Date()){
 const range=mode==='manual'?{start:start||null,end:end||null}:monthRange(Number(mode),now);
 if(!['manual','0','1','2'].includes(String(mode)))throw Error('Période inconnue.');
 if(!validDate(range.start)||!validDate(range.end)||range.start&&range.end&&range.start>range.end)throw Error('Vérifiez les dates de diffusion.');
 const seconds=Number(duration);if(!Number.isInteger(seconds)||seconds<2||seconds>180)throw Error('Durée : entre 2 et 180 secondes.');
 return {start:range.start,end:range.end,duration:seconds};
}
function titleOf(row){return row.ad?.fields?.product||[row.fields?.brand,row.fields?.name].filter(Boolean).join(' ');}
function isGroup(title){return /\b(?:lot\s+de\s+[2-8]|duo|trio|assortiment|[2-8]\s*[x×]\s*\d)\b/i.test(title||'');}
function shortlist(title,entries,limit=8){
 const api=root.SablePptxPhotos;if(!api)return [];
 const nums=s=>[...String(s).toLowerCase().matchAll(/(\d+(?:[,.]\d+)?)\s*(ml|kg|l|g|comprim[eé]s?|g[eé]lules?)\b/g)].map(m=>m[1].replace(',','.')+m[2]);
 const wanted=nums(title);
 return api.rank(title,entries).map(x=>{
  const have=nums(x.entry.name),same=wanted.filter(n=>have.includes(n)).length;
  const conflict=wanted.length&&have.length&&!same;
  return {...x,score:x.score+(same ? .12 : 0)-(conflict ? .25 : 0)};
 }).sort((a,b)=>b.score-a.score||a.entry.name.localeCompare(b.entry.name)).slice(0,limit);
}
root.SableBatchTools={localMonth,monthRange,scheduleFor,titleOf,isGroup,shortlist};
})(globalThis);
