const test=require('node:test');
const assert=require('node:assert/strict');
const {buildCampaignUpdate}=require('./campaign-edit.js');
const initial=[{id:'a',kind:'slide',name:'A',enabled:true},{id:'b',kind:'slide',name:'B',enabled:false},{id:'c',kind:'media',enabled:true}];
const values={name:'B modifiée',duration:8,mediaId:'nouveau'};
test('remplace la slide à sa position avec son identifiant et son état',()=>{
 const {campaigns,slide}=buildCampaignUpdate(initial,'b',values,()=>{throw Error('ID inutile');});
 assert.deepEqual(campaigns.map(c=>c.id),['a','b','c']);assert.equal(slide.mediaId,'nouveau');assert.equal(slide.enabled,false);assert.equal(initial[1].name,'B');
});
test('refuse de remplacer une slide disparue ou un média',()=>{
 for(const id of ['absent','c'])assert.throws(()=>buildCampaignUpdate(initial,id,values,()=> 'new'));
});
test('ajoute une copie uniquement sur demande',()=>{
 const {campaigns,slide}=buildCampaignUpdate(initial,'b',values,()=> 'new',true);
 assert.deepEqual(campaigns.map(c=>c.id),['a','b','new','c']);assert.equal(slide.name,'B modifiée (copie)');assert.equal(campaigns[1].name,'B');
});
test('une nouvelle publicité est ajoutée en fin de playlist',()=>{
 const {campaigns}=buildCampaignUpdate(initial,null,values,()=> 'new');
 assert.deepEqual(campaigns.map(c=>c.id),['a','b','c','new']);
});
test('refuse un identifiant déjà utilisé pour une copie',()=>{
 assert.throws(()=>buildCampaignUpdate(initial,'b',values,()=> 'a',true));
});
