/* Reorder the draft playlist using a mouse or a long touch. */
(function(root){
'use strict';
function move(items,fromId,toId){
 if(!Array.isArray(items)||fromId===toId)return null;
 const from=items.findIndex(x=>x.id===fromId),to=items.findIndex(x=>x.id===toId);
 if(from<0||to<0)return null;
 const next=items.slice();next.splice(to,0,next.splice(from,1)[0]);return next;
}
function bind(list,onMove){
 if(!list)return;
 const doc=list.ownerDocument,win=doc.defaultView;
 let pending=null,drag=null,frame=0,lastTouch=0,ignoreClickUntil=0;
 const rowAt=target=>target?.closest?.('.campaign-row');
 const control=target=>!!target?.closest?.('button,a,input,select,textarea');
 const inside=row=>!!row&&list.contains(row);
 function cancelPending(){if(pending)win.clearTimeout(pending.timer);pending=null;}
 function clearMark(){
  if(drag?.target)drag.target.classList.remove('campaign-drop-before','campaign-drop-after');
  if(drag)drag.target=null;
 }
 function mark(row){
  if(!drag||!inside(row)||row===drag.row){clearMark();return;}
  if(drag.target===row)return;
  clearMark();const rows=Array.from(list.querySelectorAll('.campaign-row'));
  const from=rows.indexOf(drag.row),to=rows.indexOf(row);if(from<0||to<0)return;
  drag.target=row;row.classList.add(to>from?'campaign-drop-after':'campaign-drop-before');
 }
 function atPoint(x,y){return rowAt(doc.elementFromPoint(x,y));}
 function begin(row,touch=null){
  cancelPending();if(!inside(row))return;
  drag={row,id:row.dataset.id,target:null,touchId:touch?.identifier,x:touch?.clientX,y:touch?.clientY,touch:!!touch};
  row.classList.add('campaign-dragging');list.classList.add('campaign-reordering');
  if(touch)frame=win.requestAnimationFrame(scrollWhileDragging);
 }
 function scrollWhileDragging(){
  if(!drag?.touch)return;
  const edge=65,y=drag.y,h=win.innerHeight;
  const speed=y<edge?-Math.ceil((edge-y)/5):y>h-edge?Math.ceil((y-h+edge)/5):0;
  if(speed){win.scrollBy(0,speed);mark(atPoint(drag.x,drag.y));}
  frame=win.requestAnimationFrame(scrollWhileDragging);
 }
 function finish(commit){
  cancelPending();if(frame)win.cancelAnimationFrame(frame);frame=0;
  if(!drag)return;
  const from=drag.id,to=drag.target?.dataset.id,touch=drag.touch;
  clearMark();drag.row.classList.remove('campaign-dragging');list.classList.remove('campaign-reordering');drag=null;
  if(touch)ignoreClickUntil=Date.now()+450;
  if(commit&&to&&from!==to)onMove(from,to);
 }
 list.addEventListener('touchstart',e=>{
  if(e.touches.length!==1||control(e.target)||drag)return;
  const row=rowAt(e.target),t=e.touches[0];if(!inside(row))return;
  lastTouch=Date.now();cancelPending();
  pending={id:t.identifier,x:t.clientX,y:t.clientY,timer:win.setTimeout(()=>begin(row,t),450)};
 },{passive:true});
 list.addEventListener('touchmove',e=>{
  const id=drag?.touch?drag.touchId:pending?.id;if(id===undefined)return;
  const t=Array.from(e.touches).find(x=>x.identifier===id);if(!t)return;
  if(pending&&!drag){if(Math.hypot(t.clientX-pending.x,t.clientY-pending.y)>10)cancelPending();return;}
  if(!drag?.touch)return;
  if(e.cancelable)e.preventDefault();drag.x=t.clientX;drag.y=t.clientY;mark(atPoint(drag.x,drag.y));
 },{passive:false});
 list.addEventListener('touchend',e=>{
  const id=drag?.touch?drag.touchId:pending?.id;
  if(id===undefined||!Array.from(e.changedTouches).some(t=>t.identifier===id))return;
  if(drag?.touch){if(e.cancelable)e.preventDefault();finish(true);}else cancelPending();
 },{passive:false});
 list.addEventListener('touchcancel',()=>finish(false));
 list.addEventListener('contextmenu',e=>{if(inside(rowAt(e.target))&&!control(e.target))e.preventDefault();});
 list.addEventListener('click',e=>{if(Date.now()<ignoreClickUntil){e.preventDefault();e.stopPropagation();}},true);
 list.addEventListener('dragstart',e=>{
  const row=rowAt(e.target);if(!inside(row)||control(e.target)||Date.now()-lastTouch<1200){e.preventDefault();return;}
  begin(row);if(e.dataTransfer){e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',row.dataset.id);}
 });
 list.addEventListener('dragover',e=>{if(!drag||drag.touch)return;e.preventDefault();if(e.dataTransfer)e.dataTransfer.dropEffect='move';mark(rowAt(e.target));});
 list.addEventListener('drop',e=>{if(!drag||drag.touch)return;e.preventDefault();mark(rowAt(e.target));finish(true);});
 list.addEventListener('dragend',()=>finish(false));
}
const api={move,bind};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
root.SableCampaignReorder=api;
})(globalThis);
