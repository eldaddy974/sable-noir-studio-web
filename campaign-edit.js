/* Playlist edits keep the original slide ID and position. */
(function(root){
'use strict';
function buildCampaignUpdate(campaigns,editingId,values,makeId,asCopy=false){
 if(!Array.isArray(campaigns))throw Error('Playlist indisponible.');
 const index=editingId?campaigns.findIndex(c=>c.id===editingId):-1;
 const old=index>=0?campaigns[index]:null;
 if(editingId&&!asCopy&&(!old||old.kind!=='slide'))throw Error('La slide d’origine est introuvable. Rechargez la playlist ou enregistrez une copie.');
 const replacing=!!editingId&&!asCopy;
 const id=replacing?editingId:makeId();
 if(!id||(!replacing&&campaigns.some(c=>c.id===id)))throw Error('Identifiant de slide invalide.');
 const slide={...values,id,kind:'slide',enabled:old?.enabled??true};
 if(asCopy&&editingId)slide.name=(String(slide.name||'Publicité')+' (copie)').slice(0,100);
 const next=campaigns.slice();
 if(replacing)next[index]=slide;
 else if(asCopy&&index>=0)next.splice(index+1,0,slide);
 else next.push(slide);
 return {campaigns:next,slide};
}
const api={buildCampaignUpdate};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
root.SableCampaignEdit=api;
})(globalThis);
