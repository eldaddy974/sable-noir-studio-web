const test=require('node:test');
const assert=require('node:assert/strict');
require('../pptx-photos.js');
require('../studio-batch-tools.js');
const T=globalThis.SableBatchTools;
test('mois de diffusion à La Réunion et passage d’année',()=>{
 const now=new Date('2026-12-31T21:00:00Z');
 assert.deepEqual(T.localMonth(now),{year:2027,month:1});
 assert.deepEqual(T.scheduleFor('1','','',10,now),{start:'2027-02-01',end:'2027-02-28',duration:10});
 assert.deepEqual(T.scheduleFor('2','','',10,now),{start:'2027-03-01',end:'2027-03-31',duration:10});
 assert.equal(T.monthRange(2,new Date('2027-12-15T12:00:00Z')).end,'2028-02-29');
 assert.equal(T.monthRange(1,new Date('2026-12-10T12:00:00Z')).start,'2027-01-01');
});
test('dates manuelles et durée contrôlées',()=>{
 assert.deepEqual(T.scheduleFor('manual','2027-01-05','2027-01-20',8),{start:'2027-01-05',end:'2027-01-20',duration:8});
 assert.throws(()=>T.scheduleFor('manual','2027-02-30','',8));
 assert.throws(()=>T.scheduleFor('manual','2027-02-20','2027-02-01',8));
 assert.throws(()=>T.scheduleFor('1','','',1));
 assert.throws(()=>T.scheduleFor('9','','',8));
});
test('les contenances départagent les photos et les lots restent identifiés',()=>{
 const entries=[{id:0,name:'Freesens gel douche 200 ml.png'},{id:1,name:'Freesens gel douche 1 L.png'}];
 assert.equal(T.shortlist('Freesens gel douche 1L',entries)[0].entry.id,1);
 assert.equal(T.isGroup('Freesens lot de 3 savons'),true);
 assert.equal(T.isGroup('Freesens gel douche 1L'),false);
});
