const test=require('node:test');
const assert=require('node:assert/strict');
const {move,bind}=require('./campaign-reorder.js');
test('déplace dans les deux sens sans modifier la playlist initiale',()=>{
 const items=['a','b','c'].map(id=>({id}));
 assert.deepEqual(move(items,'a','c').map(x=>x.id),['b','c','a']);
 assert.deepEqual(move(items,'c','a').map(x=>x.id),['c','a','b']);
 assert.equal(move(items,'a','absent'),null);assert.equal(move(items,'a','a'),null);
 assert.deepEqual(items.map(x=>x.id),['a','b','c']);
});
test('un appui long tactile déplace une ligne et un défilement court reste libre',()=>{
 const listeners={},timers=new Map(),moves=[];let serial=0,point=null;
 const classes=()=>{const set=new Set();return {add:(...v)=>v.forEach(x=>set.add(x)),remove:(...v)=>v.forEach(x=>set.delete(x)),has:x=>set.has(x)};};
 const win={setTimeout(fn){const id=++serial;timers.set(id,fn);return id;},clearTimeout:id=>timers.delete(id),requestAnimationFrame:()=>1,cancelAnimationFrame(){},innerHeight:800,scrollBy(){}};
 const rows=['a','b','c'].map(id=>({dataset:{id},classList:classes(),closest(s){return s==='.campaign-row'?this:null;}}));
 const list={ownerDocument:{defaultView:win,elementFromPoint:()=>point},classList:classes(),contains:r=>rows.includes(r),querySelectorAll:()=>rows,addEventListener:(type,fn)=>listeners[type]=fn};
 bind(list,(a,b)=>moves.push([a,b]));
 const touch=(x,y)=>({identifier:1,clientX:x,clientY:y});
 listeners.touchstart({target:rows[0],touches:[touch(0,10)]});
 listeners.touchmove({touches:[touch(0,30)]});assert.equal(timers.size,0);
 listeners.touchstart({target:rows[0],touches:[touch(0,10)]});
 [...timers.values()][0]();assert.ok(rows[0].classList.has('campaign-dragging'));
 point=rows[2];let prevented=false;
 listeners.touchmove({touches:[touch(0,200)],cancelable:true,preventDefault(){prevented=true;}});
 assert.ok(prevented);assert.ok(rows[2].classList.has('campaign-drop-after'));
 listeners.touchend({changedTouches:[touch(0,200)],cancelable:true,preventDefault(){}});
 assert.deepEqual(moves,[['a','c']]);assert.equal(rows[0].classList.has('campaign-dragging'),false);
});
