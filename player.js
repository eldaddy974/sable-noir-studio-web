'use strict';
const stage=document.getElementById('stage');
const params=new URLSearchParams(location.search),preview=params.get('preview')==='1',embedded=preview&&params.get('embedded')==='1',cloud=globalThis.StudioCloud;
const timezone='Indian/Reunion',CACHE=cloud?'sable-noir-cloud-media-v1':'sable-noir-media-v1',STATE=cloud?'sable-noir-cloud-player-publication-v1':'sable-noir-publication-v1';
const toolbar=document.getElementById('preview-toolbar'),counter=document.getElementById('preview-counter'),previous=document.getElementById('preview-previous'),following=document.getElementById('preview-next'),pause=document.getElementById('preview-pause');
if(toolbar)toolbar.hidden=!preview;
if(preview)document.body?.classList.add('preview-mode');
const TRANSITION_MS=500;
let shownFrame=null,outgoingFrame=null,transitionTimer=null;
let config=null,activeKey='',position=0,token=0,timer=null,currentUrl=null,updating=false,displayState='waiting',lastMessage='',warming=false,paused=false,playingIndex=-1,advanceCurrent=null,currentDuration=8000,videoCurrent=null;
const views=()=>{const parts=new Intl.DateTimeFormat('en-CA',{timeZone:timezone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23',weekday:'short'}).formatToParts(new Date());return Object.fromEntries(parts.map(p=>[p.type,p.value]));};
const validConfig=p=>!!p&&Array.isArray(p.campaigns)&&Array.isArray(p.media)&&Array.isArray(p.hours);
function eligible(){if(!config)return [];const t=views(),date=t.year+'-'+t.month+'-'+t.day,hm=t.hour+':'+t.minute;
  const day=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].indexOf(t.weekday);
  if(!preview){const hours=config.hours.find(h=>h.day===day);if(!hours?.enabled||hm<hours.from||hm>=hours.to)return [];}
  return config.campaigns.filter(c=>c.enabled!==false&&(preview||(!c.start||c.start<=date)&&(!c.end||c.end>=date)));}
function previewStepIndex(index,direction,length){
 if(!Number.isInteger(length)||length<1)return -1;
 if(!Number.isInteger(index)||index<0||index>=length)return direction<0?length-1:0;
 return (index+(direction<0?-1:1)+length)%length;
}
function syncToolbar(list=eligible()){
 if(!preview)return;const ready=list.length>0;
 if(counter)counter.textContent=ready?(Math.max(0,playingIndex)+1)+' / '+list.length:'—';
 for(const b of [previous,following,pause])if(b)b.disabled=!ready;
 if(pause){pause.textContent=paused?'Reprendre':'Pause';pause.setAttribute?.('aria-pressed',String(paused));}
}
function createFrame(){const frame=document.createElement('div');frame.className='player-frame';return frame;}
function discardFrame(frame){if(!frame)return;if(frame.mediaUrl){URL.revokeObjectURL(frame.mediaUrl);frame.mediaUrl=null;}frame.remove();}
function settleTransition(){
 clearTimeout(transitionTimer);transitionTimer=null;
 if(shownFrame){shownFrame.className='player-frame';shownFrame.onanimationend=null;}
 if(outgoingFrame){discardFrame(outgoingFrame);outgoingFrame=null;}
}
function presentFrame(frame){
 // Decode/render first, then overlay the new, opaque slide on the previous
 // one. Keep its object URL alive until the fade finishes. A rapid Next,
 // Previous or publication change settles the fade before starting another.
 settleTransition();
 const previousFrame=shownFrame;
 frame.mediaUrl=currentUrl;currentUrl=null;shownFrame=frame;
 if(!previousFrame){stage.replaceChildren(frame);return;}
 outgoingFrame=previousFrame;
 previousFrame.setAttribute('aria-hidden','true');
 frame.className='player-frame player-frame-enter';
 frame.onanimationend=e=>{if(e.target===frame&&e.animationName==='player-crossfade'&&shownFrame===frame)settleTransition();};
 stage.append(frame);
 // Fallback if the animation-end event is interrupted or not dispatched.
 transitionTimer=setTimeout(()=>{if(shownFrame===frame)settleTransition();},TRANSITION_MS+50);
}
function cleanup(clear=true){
 clearTimeout(timer);token++;advanceCurrent=null;videoCurrent?.pause();videoCurrent=null;
 if(currentUrl){URL.revokeObjectURL(currentUrl);currentUrl=null;}
 settleTransition();
 if(clear){discardFrame(shownFrame);shownFrame=null;stage.replaceChildren();}
}
// The stage size is independent of the dock; fit the 16:9 frame into the
// remaining space, including older browsers that lack container-query units.
function fitStage(){
 const w=stage.clientWidth,h=stage.clientHeight;if(!w||!h)return;
 const fw=Math.min(w,h*16/9),fh=fw*9/16;
 stage.style.setProperty?.('--frame-width',fw+'px');stage.style.setProperty?.('--frame-height',fh+'px');
}
function setPreviewControls(visible){
 if(!preview||!toolbar)return;
 toolbar.hidden=!visible;document.body?.classList.toggle('preview-clean',!visible);
 stage.tabIndex=visible?-1:0;
 stage.setAttribute('aria-label',visible?'Aperçu de la diffusion':'Aperçu sans commandes. Cliquez ou appuyez sur Entrée pour réafficher les commandes.');
 if(!visible&&!embedded)stage.focus?.({preventScroll:true});
 fitStage();
}
function fullscreen(){
 if(preview)setPreviewControls(false);
 // Keep the clean preview even when the browser does not support fullscreen.
 if(!document.fullscreenElement){try{document.documentElement.requestFullscreen?.()?.catch?.(()=>{});}catch{}}
}
function readyMessage(message){cleanup();displayState='waiting';lastMessage=message;const box=document.createElement('div');box.className='waiting';const strong=document.createElement('strong');strong.textContent='Sable Noir Studio';const span=document.createElement('span');span.textContent=message;if(!preview){const button=document.createElement('button');button.textContent='Plein écran';button.onclick=fullscreen;box.append(strong,span,button);}else box.append(strong,span);stage.append(box);}
function waiting(message){if(displayState!=='waiting'||lastMessage!==message)readyMessage(message);}
function black(){cleanup();displayState='black';}
function keyFor(list){return (config?.version??'')+':'+list.map(c=>c.id).join(',');}
function contrast(hex){const r=parseInt(hex.slice(1,3),16),g=parseInt(hex.slice(3,5),16),b=parseInt(hex.slice(5,7),16);return (r*299+g*587+b*114)/1000>165?'#14281f':'#fff';}
const mediaKey=m=>cloud?new URL('cached-media/'+encodeURIComponent(m.id),location.href).href:new URL(m.url,location.origin).href;
async function mediaURL(m){if(!preview&&'caches' in window){try{const cache=await deadline(caches.open(CACHE),800);const cached=await deadline(cache.match(mediaKey(m)),800);if(cached){const blob=await deadline(cached.blob(),800);return {url:URL.createObjectURL(blob),blob:true};}}catch{}}
  return {url:m.url,blob:false};}
async function layerPicture(id){
 const m=config.media.find(x=>x.id===id);if(!m)throw Error('Produit absent');
 const src=await deadline(mediaURL(m),2500);
 try{const img=new Image();if(cloud)img.crossOrigin='anonymous';img.src=src.url;await deadline(img.decode(),5000);return img;}
 finally{if(src.blob)URL.revokeObjectURL(src.url);}
}
function deadline(p,ms){let timeout;return Promise.race([p,new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error('Délai de chargement dépassé')),ms);})]).finally(()=>clearTimeout(timeout));}
function fetchWithTimeout(url,init={},api=false){const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),12000),request=api&&cloud?cloud.request:fetch;
 return request(url,{...init,signal:controller.signal}).finally(()=>clearTimeout(timeout));}
function schedule(advance,duration){advanceCurrent=advance;currentDuration=duration;clearTimeout(timer);if(!paused)timer=setTimeout(advance,duration);}
function skipAfterError(myToken,advance){if(token!==myToken)return;const frame=createFrame(),box=document.createElement('div');box.className='waiting';box.textContent='Ce contenu ne peut pas être lu. Passage au suivant…';frame.append(box);presentFrame(frame);displayState='playing';schedule(advance,2000);}
async function next(){const list=eligible();const key=keyFor(list);if(key!==activeKey){activeKey=key;position=0;playingIndex=-1;}
  if(!list.length){playingIndex=-1;syncToolbar(list);if(!config){waiting(preview?'Chargement de la playlist du brouillon…':'En attente d’une playlist publiée');}else if(preview){waiting('Aucun contenu actif dans le brouillon. Ajoutez une publicité dans Campagnes.');}else if(config.version===0){waiting('En attente d’une playlist publiée');}else if(displayState!=='black')black();return;}
  const keepPrevious=!!shownFrame;cleanup(!keepPrevious);displayState='playing';const myToken=token;playingIndex=(position%list.length+list.length)%list.length;const c=list[playingIndex];position=(playingIndex+1)%list.length;syncToolbar(list);
  const advance=()=>{if(token===myToken&&!paused)next();};
  const loading=document.createElement('div');loading.className='waiting';loading.textContent='Chargement du visuel…';if(!keepPrevious)stage.append(loading);
  try{
   if(c.kind==='slide'){
    let picture=null;const m=config.media.find(x=>x.id===c.mediaId);
    if(m){try{const source=await deadline(mediaURL(m),2500);if(token!==myToken){if(source.blob)URL.revokeObjectURL(source.url);return;}if(source.blob)currentUrl=source.url;picture=new Image();if(cloud)picture.crossOrigin='anonymous';picture.src=source.url;await deadline(picture.decode(),5000);}catch{picture=null;}}
    let productLayers=null;
    if(c.visualLayers?.length){try{productLayers=await Promise.all(c.visualLayers.map(async l=>({...l,image:await layerPicture(l.mediaId)})));}catch{productLayers=null;}}
    if(token!==myToken)return;
    const frame=createFrame();
    try{globalThis.SableAd.mountAnimated(frame,c,picture,{productLayers});}catch(e){const canvas=document.createElement('canvas');canvas.width=1920;canvas.height=1080;globalThis.SableAd.render(canvas.getContext('2d'),c,picture,{productLayers});frame.replaceChildren(canvas);}
    presentFrame(frame);
    schedule(advance,c.duration*1000);return;
   }
   if(c.kind==='message'){const box=document.createElement('div');box.className='message-slide';box.style.background=c.bg;box.style.color=contrast(c.bg);const h=document.createElement('h1');h.textContent=c.title||c.name;const p=document.createElement('p');p.textContent=c.message||'';box.append(h,p);const frame=createFrame();frame.append(box);presentFrame(frame);schedule(advance,c.duration*1000);return;}
   const m=config.media.find(x=>x.id===c.mediaId);if(!m){skipAfterError(myToken,advance);return;}
   const source=await deadline(mediaURL(m),2500);if(token!==myToken){if(source.blob)URL.revokeObjectURL(source.url);return;}if(source.blob)currentUrl=source.url;
   if(m.type.startsWith('video/')){
    const video=document.createElement('video');video.muted=true;video.playsInline=true;video.preload='auto';
    // Hold the outgoing slide until the first frame of an imported video is ready.
    await deadline(new Promise((resolve,reject)=>{video.onloadeddata=resolve;video.onerror=reject;video.src=source.url;if(video.readyState>=2)resolve();}),5000);
    if(token!==myToken)return;
    video.onloadeddata=null;video.onended=advance;video.onerror=()=>{if(token===myToken)skipAfterError(myToken,advance);};
    const frame=createFrame();frame.append(video);presentFrame(frame);videoCurrent=video;if(!paused)video.play().catch(()=>{});schedule(advance,30*60*1000);
   }else{
    const img=new Image();img.alt='';img.src=source.url;await deadline(img.decode(),5000);
    if(token!==myToken)return;
    const frame=createFrame();frame.append(img);presentFrame(frame);schedule(advance,c.duration*1000);
   }
  }catch{skipAfterError(myToken,advance);}
}
// The cache is an optimization, not a prerequisite for showing a playlist.
// A failed image, quota error, denied CacheStorage, or slow request must not
// prevent the other promotions from playing. Never download/store drafts here.
async function warmMedia(p){if(preview||warming||!('caches' in window))return;warming=true;
 try{const cache=await caches.open(CACHE);let cursor=0;
  const worker=async()=>{while(cursor<p.media.length){const m=p.media[cursor++];try{if(await cache.match(mediaKey(m)))continue;const r=await fetchWithTimeout(m.url);if(r.ok)await cache.put(mediaKey(m),r);}catch{}}};
  await Promise.all(Array.from({length:Math.min(3,p.media.length)},worker));
  if(config?.version===p.version){const keep=new Set(p.media.map(mediaKey));for(const request of await cache.keys())if(!keep.has(request.url))await cache.delete(request);}
 }catch{}finally{warming=false;}
}
async function poll(){if(updating)return;updating=true;try{
 const path=preview?'/api/state':'/api/publication';
 const r=await fetchWithTimeout(path,{cache:'no-store'},true);
 if(!r.ok)throw Error(r.status===403&&preview?'Aperçu réservé au compte équipe.':'Chargement impossible (HTTP '+r.status+').');
 const data=await r.json();if(!validConfig(data))throw Error('Playlist invalide.');
 let fresh=data;
 if(preview){const wanted=new Set(data.campaigns.filter(c=>c.enabled!==false).flatMap(c=>[c.mediaId,...(c.visualLayers||[]).map(l=>l.mediaId)]).filter(Boolean));fresh={version:data.revision,campaigns:data.campaigns,hours:data.hours,media:data.media.filter(m=>wanted.has(m.id))};}
 const changed=!config||config.version!==fresh.version;
 // Make the playlist usable immediately; refresh signed URLs even when the version is unchanged.
 config=fresh;
 if(!preview){try{localStorage.setItem(STATE,JSON.stringify(fresh));}catch{}}
 if(changed){activeKey='';position=0;playingIndex=-1;next();}
 else if(!eligible().length)next();
 warmMedia(fresh).catch(()=>{});
 }catch(e){if(!config)waiting(preview?(e.message==='Aperçu réservé au compte équipe.'?e.message:'Impossible de charger le brouillon. Nouvelle tentative en cours…'):'Connexion indisponible. Nouvelle tentative en cours…');}
 finally{updating=false;}}
if(!preview&&'serviceWorker' in navigator){navigator.serviceWorker.register(cloud?'./sw.js':'/sw.js').catch(()=>{});}
if(!preview){try{const saved=JSON.parse(localStorage.getItem(STATE)||'null');if(validConfig(saved))config=saved;}catch{}}
document.getElementById('fullscreen')?.addEventListener('click',fullscreen);
document.getElementById('preview-fullscreen')?.addEventListener('click',fullscreen);
fitStage();
if(typeof ResizeObserver!=='undefined')new ResizeObserver(fitStage).observe(stage);
window.addEventListener?.('resize',fitStage);
if(preview){
 setPreviewControls(true);
 if(embedded)document.body?.classList.add('preview-embedded');
 if(!embedded){
  stage.addEventListener('click',()=>{if(toolbar?.hidden)setPreviewControls(true);});
  stage.addEventListener('keydown',e=>{if(toolbar?.hidden&&['Enter',' ','Escape'].includes(e.key)){e.preventDefault();setPreviewControls(true);}});
  document.addEventListener?.('fullscreenchange',()=>{if(!document.fullscreenElement)setPreviewControls(true);});
 }
 function movePreview(direction){
  const list=eligible();if(!list.length)return;
  position=previewStepIndex(playingIndex,direction,list.length);next();
 }
 previous?.addEventListener('click',()=>movePreview(-1));
 following?.addEventListener('click',()=>movePreview(1));
 if(!embedded)document.addEventListener('keydown',e=>{
  if(!['ArrowLeft','ArrowRight'].includes(e.key)||e.target?.matches?.('input,textarea,select'))return;
  if(toolbar?.hidden)setPreviewControls(true);
  e.preventDefault();movePreview(e.key==='ArrowLeft'?-1:1);
 });
 pause?.addEventListener('click',()=>{paused=!paused;stage.classList.toggle('preview-paused',paused);syncToolbar();if(paused){settleTransition();clearTimeout(timer);videoCurrent?.pause();}else{if(videoCurrent)videoCurrent.play().catch(()=>{});if(advanceCurrent)schedule(advanceCurrent,currentDuration);}});
}
if(config)next();else waiting(preview?'Chargement de la playlist du brouillon…':'En attente d’une playlist publiée');syncToolbar();
poll();setInterval(poll,15000);setInterval(()=>{if(config&&keyFor(eligible())!==activeKey)next();},1000);


