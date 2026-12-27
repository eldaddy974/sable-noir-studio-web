/* Shared, non-destructive style and packshot controls for the editor and imported rows. */
(function(){
'use strict';
const A=globalThis.SableAd;
if(!A)return;
const make=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
const normalize=A.normalizeImageTransform;
function styleOf(ad){const a=A.upgradePalette({...ad,theme:Object.hasOwn(A.themes,ad?.theme)?ad.theme:'ote2'});return {theme:a.theme,bg:a.bg,accent:a.accent,mainBg:a.mainBg,textColor:a.textColor,priceTextColor:a.priceTextColor,backgroundTextColor:a.backgroundTextColor};}
function themeStyle(theme){const t=A.themes[theme]||A.themes.ote2;return {theme:Object.hasOwn(A.themes,theme)?theme:'ote2',bg:t.bg,accent:t.accent};}
function paletteStyle(theme,index){const p=A.themes[theme]?.palettes?.[index];return p?{theme,bg:p[1],accent:p[2]}:null;}
const RECENT_KEY='sable-noir-recent-colors-v1',RECENT_LIMIT=12,recentListeners=new Set();
function normalizeHex(value){const s=typeof value==='string'?value.trim():'';return /^#?[a-f0-9]{6}$/i.test(s)?'#'+s.replace(/^#/,'').toUpperCase():null;}
function uniqueColors(values){return [...new Set(values.map(normalizeHex).filter(Boolean))].slice(0,RECENT_LIMIT);}
function readRecent(){try{const list=JSON.parse(globalThis.localStorage?.getItem(RECENT_KEY)||'[]');return Array.isArray(list)?uniqueColors(list):[];}catch{return [];}}
let recent=readRecent();
function notifyRecent(){for(const listener of recentListeners){if(listener.host.isConnected===false){recentListeners.delete(listener);continue;}listener.refresh();}}
function rememberColors(...values){const valid=values.map(normalizeHex).filter(Boolean);if(!valid.length)return;
 recent=uniqueColors([...valid.reverse(),...recent]);try{globalThis.localStorage?.setItem(RECENT_KEY,JSON.stringify(recent));}catch{}notifyRecent();
}
globalThis.addEventListener?.('storage',e=>{if(e.key===RECENT_KEY){recent=readRecent();notifyRecent();}});
function makeHexInput(id,label,value=''){
 const hex=make('input','ad-hex-code');hex.type='text';hex.id=id+'-hex';hex.maxLength=7;hex.autocomplete='off';hex.spellcheck=false;hex.autocapitalize='characters';hex.value=normalizeHex(value)||'';hex.placeholder='#RRGGBB';hex.title='Code hexadécimal à six chiffres ou lettres';hex.setAttribute?.('aria-label','Code couleur — '+label);return hex;
}
// The same local history is available in every individual editor and imported
// batch, without changing any saved ad data or requiring a network service.
function mountColorTools(host,{id,fields}){
 if(!host||!fields.length||!document.createElement)return null;
 const header=make('div','ad-recent-head'),heading=make('strong','','Couleurs récentes'),label=make('label','','Appliquer à'),target=make('select','ad-recent-target'),strip=make('div','ad-recent-strip');
 target.id=id+'-recent-target';label.htmlFor=target.id;strip.id=id+'-recent-strip';strip.setAttribute?.('role','group');strip.setAttribute?.('aria-label','Couleurs récentes, cliquez pour appliquer');
 target.replaceChildren(...fields.map(f=>new Option(f.label,f.key)));target.value=fields[0].key;
 const chooser=make('div','ad-recent-destination');chooser.append(label,target);header.append(heading,chooser);host.classList?.add('ad-recent-colors');host.replaceChildren(header,strip);
 const pick=()=>fields.find(f=>f.key===target.value)||fields[0],setTarget=key=>{target.value=key;};
 let signature='';
 function refresh(){
  // Current colours fill empty slots so a palette is immediately reusable.
  const list=uniqueColors([...recent,...fields.map(f=>f.input.value)]),disabled=target.disabled||pick().input.disabled;
  const next=JSON.stringify([list,!!disabled]);if(next===signature)return;signature=next;
  strip.replaceChildren(...list.map(code=>{
   const button=make('button','ad-recent-swatch');button.type='button';button.title=code;button.setAttribute?.('aria-label','Appliquer '+code);button.disabled=!!disabled;
   if(button.style)button.style.backgroundColor=code;
   button.onclick=()=>{const f=pick();if(target.disabled||f.input.disabled)return;apply(f,code);rememberColors(code);};
   return button;
  }));
 }
 function sync(){for(const f of fields){const resolved=normalizeHex(f.input.value);if(resolved)f.hex.value=resolved;f.hex.setAttribute?.('aria-invalid','false');}refresh();}
 function apply(f,code){if(!code||f.input.disabled)return;f.input.value=code;f.input.oninput?.();f.hex.value=code;refresh();}
 target.onchange=refresh;
 for(const f of fields){
  const {input,hex,key}=f;let dirty=false;
  input.onfocus=()=>setTarget(key);
  input.onchange=()=>{if(input.disabled)return;setTarget(key);const code=normalizeHex(input.value);if(code){input.oninput?.();rememberColors(code);}sync();};
  hex.onfocus=()=>setTarget(key);
  hex.oninput=()=>{if(hex.disabled)return;setTarget(key);dirty=true;const code=normalizeHex(hex.value);hex.setAttribute?.('aria-invalid',String(!code));if(code)apply(f,code);};
  function commit(){if(hex.disabled)return;const code=normalizeHex(hex.value);
   if(dirty&&code){apply(f,code);rememberColors(code);}dirty=false;
   hex.value=normalizeHex(input.value)||'';hex.setAttribute?.('aria-invalid','false');refresh();
  }
  hex.onchange=commit;hex.onblur=commit;hex.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();commit();hex.blur?.();}};
 }
 recentListeners.add({host,refresh});sync();return {sync,remember:rememberColors};
}
function mountStyle(host,{id,getStyle,change,title='Thème et couleurs'}){
 const field=make('fieldset','ad-style-controls'),legend=make('legend','',title),theme=make('select'),palette=make('select');
 const label=(title,node,key)=>{node.id=id+'-'+key;const l=make('label','',title);l.htmlFor=node.id;const box=make('div','ad-control-field');box.append(l,node);return box;};
 theme.replaceChildren(...Object.entries(A.themes).map(([k,t])=>new Option(t.label,k)));
 const colorFields=[],zoneControls=[],zonesHost=make('div','ad-ink-colors');
 function colorControl(key,name,auto){
  const n=make('input');n.id=id+'-'+key;n.type='color';
  const hex=makeHexInput(n.id,name),box=make('div','ad-zone-color'),l=make('label','',name),line=make('div','ad-color-value');
  l.htmlFor=n.id;line.append(n,hex);box.append(l,line);
  const reset=auto?make('button','btn secondary ad-ink-auto','Auto'):null;
  if(reset){reset.type='button';reset.id=n.id+'-auto';reset.title='Revenir à la couleur automatique du thème';box.append(reset);reset.onclick=()=>{change({...styleOf(getStyle()),[key]:null});sync();};}
  colorFields.push({key,label:name,input:n,hex});
  n.oninput=()=>{change({...styleOf(getStyle()),[key]:n.value});sync();};
  return {box,input:n,reset,key};
 }
 for(const [bgKey,inkKey,name,example] of [['mainBg','textColor','Fond principal','Nom du produit'],['bg','backgroundTextColor','Fond secondaire','Votre accroche'],['accent','priceTextColor','Fond du prix','12,99 €']]){
  const box=make('div','ad-ink-zone ad-zone-card'),heading=make('strong','ad-zone-title',name),sample=make('label','ad-ink-sample',example),pair=make('div','ad-zone-pair'),warning=make('small','ad-ink-warning','Contraste faible');
  const bg=colorControl(bgKey,'Fond',bgKey==='mainBg'),ink=colorControl(inkKey,'Texte',true);
  // Clear names in the shared recent-colour menu.
  colorFields.find(f=>f.key===bgKey).label=name;colorFields.find(f=>f.key===inkKey).label='Texte — '+name.toLowerCase();
  sample.htmlFor=ink.input.id;sample.id=ink.input.id+'-sample';warning.id=ink.input.id+'-warning';warning.hidden=true;
  pair.append(bg.box,ink.box);box.append(heading,sample,pair,warning);zonesHost.append(box);zoneControls.push({bg,ink,sample,warning});
 }
 const recentHost=make('div','ad-recent-colors');recentHost.id=id+'-recent';
 field.append(legend,label('Thème',theme,'theme'),label('Palette',palette,'palette'),zonesHost,recentHost);host.append(field);
 let colorTools=null;
 function sync(){
  const s=styleOf(getStyle()),presets=A.themes[s.theme].palettes;
  theme.value=s.theme;palette.replaceChildren(...presets.map(([n],i)=>new Option(n,String(i))),new Option('Personnalisée','custom'));
  const index=presets.findIndex(([,b,a])=>b.toLowerCase()===s.bg.toLowerCase()&&a.toLowerCase()===s.accent.toLowerCase());
  palette.value=index<0||s.mainBg?'custom':String(index);
  const zones=A.textZonePreviews(s);
  for(const {bg,ink,sample,warning} of zoneControls){
   const zone=zones[ink.key];bg.input.value=s[bg.key]||zone.base;ink.input.value=zone.ink;
   for(const c of [bg,ink])if(c.reset){c.reset.textContent=s[c.key]?'Auto':'Auto ✓';c.reset.setAttribute?.('aria-pressed',String(!s[c.key]));}
   if(sample.style){sample.style.background=zone.background;sample.style.color=zone.ink;}warning.hidden=!zone.lowContrast;
  }
  colorTools?.sync();
 }
 theme.onchange=()=>{change({...styleOf(getStyle()),...themeStyle(theme.value)});sync();};
 palette.onchange=()=>{const p=paletteStyle(theme.value,Number(palette.value));if(p){change({...styleOf(getStyle()),...p,mainBg:null});sync();colorTools?.remember(p.bg,p.accent);}};
 sync();colorTools=mountColorTools(recentHost,{id,fields:colorFields});return {sync,field};
}
function angleWrap(value){return ((value+180)%360+360)%360-180;}
function pointerPoint(canvas,event){const r=canvas.getBoundingClientRect();return {x:(event.clientX-r.left)*1920/r.width,y:(event.clientY-r.top)*1080/r.height};}
function unrotate(g,p){const dx=p.x-g.cx,dy=p.y-g.cy,c=Math.cos(g.angle),s=Math.sin(g.angle);return {x:dx*c+dy*s,y:-dx*s+dy*c};}
function transformFromDrag(g,mode,start,end){
 const t=g.transform;
 if(mode==='move')return normalize({...t,x:t.x+(end.x-start.x)*100/g.stage.w,y:t.y+(end.y-start.y)*100/g.stage.h});
 const angle=p=>Math.atan2(p.y-g.cy,p.x-g.cx)*180/Math.PI;
 const a=Math.hypot(start.x-g.cx,start.y-g.cy),b=Math.hypot(end.x-g.cx,end.y-g.cy);
 if(mode==='scale'||mode==='corner'){
  // A corner drag is a polar transform about the fixed image centre: radial
  // motion scales and angular motion rotates, regardless of the initial angle.
  return normalize({...t,scale:t.scale*b/Math.max(1,a),rotation:mode==='corner'&&b>1?angleWrap(t.rotation+angle(end)-angle(start)):t.rotation});
 }
 return normalize({...t,rotation:angleWrap(t.rotation+angle(end)-angle(start))});
}
function mountImageEditor({host,canvas,id,getAd,change,redraw,enabled=()=>true}){
 if(!host||!canvas||typeof canvas.addEventListener!=='function')return null;
 const field=make('fieldset','ad-visual-controls'),legend=make('legend','','Ajuster le visuel'),help=make('p','helper','Touchez le produit pour le sélectionner. Maintenez l’un des quatre coins : tirez pour agrandir ou réduire, tournez autour du centre pour faire pivoter le visuel. Faites glisser le produit pour le déplacer.');
 const ranges=make('div','ad-visual-ranges'),actions=make('div','ad-transform-actions');
 const specs=[['scale','Zoom',35,250,1,'%'],['rotation','Rotation',-180,180,1,'°'],['x','Horizontal',-45,45,1,'%'],['y','Vertical',-45,45,1,'%']];
 const controls=new Map();let selected=false,lastImg=null,current=null,drag=null;
 const apply=(part)=>{selected=true;change(normalize({...normalize(getAd().imageTransform),...part}));};
 for(const [key,name,min,max,step,suffix] of specs){
  const block=make('div','ad-range-control'),label=make('label','',name),output=make('output'),input=make('input');
  input.type='range';input.min=String(min);input.max=String(max);input.step=String(step);input.id=id+'-'+key;label.htmlFor=input.id;output.setAttribute?.('for',input.id);
  const line=make('div','ad-range-label');line.append(label,output);block.append(line,input);ranges.append(block);controls.set(key,{input,output,suffix});
  input.oninput=()=>apply({[key]:Number(input.value)/(key==='scale'?100:1)});
 }
 function button(label,title,callback){const b=make('button','btn secondary',label);b.type='button';b.title=title;b.onclick=callback;actions.append(b);return b;}
 button('↶ −15°','Tourner vers la gauche',()=>apply({rotation:angleWrap(normalize(getAd().imageTransform).rotation-15)}));
 button('↷ +15°','Tourner vers la droite',()=>apply({rotation:angleWrap(normalize(getAd().imageTransform).rotation+15)}));
 button('Réinitialiser','Rétablir le cadrage d’origine',()=>{selected=false;change(normalize());});
 field.append(legend,help,ranges,actions);host.replaceChildren(field);host.hidden=true;
 canvas.classList.add('ad-editable-canvas');
 function sync(){
  const t=normalize(getAd().imageTransform);
  for(const [k,{input,output,suffix}] of controls){const n=k==='scale'?Math.round(t[k]*100):Math.round(t[k]);input.value=String(n);output.textContent=n+suffix;}
 }
 function handles(g){
  const rect=canvas.getBoundingClientRect(),unit=rect.width?1920/rect.width:1,rad=Math.max(14,Math.min(56,unit*8));
  const c=Math.cos(g.angle),s=Math.sin(g.angle),inset=rad*1.2;
  const corners=[[-g.w/2,-g.h/2],[g.w/2,-g.h/2],[-g.w/2,g.h/2],[g.w/2,g.h/2]].map(([x,y])=>({
   x:Math.max(inset,Math.min(1920-inset,g.cx+x*c-y*s)),
   y:Math.max(inset,Math.min(1080-inset,g.cy+x*s+y*c))
  }));
  return {rad,corners};
 }
 function decorated(context,g){
  const {rad,corners}=handles(g);context.save();context.scale(context.canvas.width/1920,context.canvas.height/1080);
  context.strokeStyle='#0A6E82';context.lineWidth=Math.max(3,rad*.24);context.setLineDash([rad,rad*.65]);
  context.save();context.translate(g.cx,g.cy);context.rotate(g.angle);context.strokeRect(-g.w/2,-g.h/2,g.w,g.h);context.restore();context.setLineDash([]);
  // Bring the grips inside the canvas when a large image extends past its
  // edges, so a partially off-screen corner remains usable on a phone.
  for(const {x,y} of corners){context.fillStyle='#FFFFFF';context.fillRect(x-rad,y-rad,2*rad,2*rad);context.strokeRect(x-rad,y-rad,2*rad,2*rad);}
  context.restore();
 }
 function afterPaint(context,img){
  if(img!==lastImg){selected=false;drag=null;lastImg=img;}
  current=img?A.imageGeometry(context,getAd(),img):null;host.hidden=!current;
  canvas.classList.toggle('has-editable-visual',!!current);sync();
  if(selected&&current&&enabled())decorated(context,current);
 }
 function modeAt(g,p){
  const v=unrotate(g,p),{rad,corners}=handles(g),tol=rad*1.85;
  if(selected&&corners.some(q=>Math.hypot(p.x-q.x,p.y-q.y)<=tol))return 'corner';
  if(Math.abs(v.x)<=g.w/2+tol&&Math.abs(v.y)<=g.h/2+tol)return 'move';
  return null;
 }
 canvas.addEventListener('pointerdown',e=>{
  if(!current||!enabled()||drag||e.button>0)return;const p=pointerPoint(canvas,e),mode=modeAt(current,p);
  if(!mode){if(selected){selected=false;redraw();}return;}
  e.preventDefault();selected=true;drag={pointer:e.pointerId,mode,start:p,g:current};canvas.setPointerCapture?.(e.pointerId);redraw();
 });
 canvas.addEventListener('pointermove',e=>{
  if(drag&&drag.pointer===e.pointerId){e.preventDefault();change(transformFromDrag(drag.g,drag.mode,drag.start,pointerPoint(canvas,e)));return;}
  const mode=current&&enabled()?modeAt(current,pointerPoint(canvas,e)):null;
  canvas.style.cursor=mode==='corner'?'crosshair':mode==='move'?'grab':'default';
 });
 const stop=e=>{if(drag?.pointer===e.pointerId)drag=null;};
 canvas.addEventListener('pointerup',stop);canvas.addEventListener('pointercancel',stop);canvas.addEventListener('lostpointercapture',stop);
 canvas.addEventListener('keydown',e=>{if(!current||!enabled()||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Escape'].includes(e.key))return;e.preventDefault();if(e.key==='Escape'){selected=false;redraw();return;}const t=normalize(getAd().imageTransform),step=e.shiftKey?5:1;apply({x:t.x+(e.key==='ArrowRight'?step:e.key==='ArrowLeft'?-step:0),y:t.y+(e.key==='ArrowDown'?step:e.key==='ArrowUp'?-step:0)});});
 canvas.tabIndex=0;
 return {afterPaint,sync,deselect(){selected=false;redraw();}};
}
globalThis.SableAdControls={styleOf,themeStyle,paletteStyle,mountStyle,mountImageEditor,transformFromDrag,mountColorTools,normalizeHex};
})();
