'use strict';
const stage=document.getElementById('stage');
const preview=new URLSearchParams(location.search).get('preview')==='1';
document.getElementById('preview-badge').hidden=!preview;
const timezone='Indian/Reunion',CACHE='sable-noir-cloud-media-v1',STATE='sable-noir-cloud-player-publication-v1';
let config=null,activeKey='',position=0,token=0,timer=null,currentUrl=null,updating=false,displayState='waiting';
const views=()=>{const parts=new Intl.DateTimeFormat('en-CA',{timeZone:timezone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23',weekday:'short'}).formatToParts(new Date());return Object.fromEntries(parts.map(p=>[p.type,p.value]));};
function eligible(){if(!config)return [];const t=views(),date=t.year+'-'+t.month+'-'+t.day,hm=t.hour+':'+t.minute;
  const day=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].indexOf(t.weekday);
  if(!preview){const hours=config.hours.find(h=>h.day===day);if(!hours?.enabled||hm<hours.from||hm>=hours.to)return [];}
  return config.campaigns.filter(c=>c.enabled!==false&&(preview||(!c.start||c.start<=date)&&(!c.end||c.end>=date)));}
function cleanup(){clearTimeout(timer);token++;if(currentUrl){URL.revokeObjectURL(currentUrl);currentUrl=null;}stage.replaceChildren();}
function readyMessage(message){cleanup();displayState='waiting';const box=document.createElement('div');box.className='waiting';const strong=document.createElement('strong');strong.textContent='Sable Noir Studio';const span=document.createElement('span');span.textContent=message;const button=document.createElement('button');button.textContent='Plein écran';button.onclick=()=>document.documentElement.requestFullscreen?.().catch(()=>{});box.append(strong,span,button);stage.append(box);}
function black(){cleanup();displayState='black';}
function keyFor(list){return (config?.version??'')+':'+list.map(c=>c.id).join(',');}
function contrast(hex){const r=parseInt(hex.slice(1,3),16),g=parseInt(hex.slice(3,5),16),b=parseInt(hex.slice(5,7),16);return (r*299+g*587+b*114)/1000>165?'#14281f':'#fff';}
const mediaKey=m=>new URL('cached-media/'+m.id,location.href).href;
async function mediaURL(m){if('caches' in window){try{const cache=await caches.open(CACHE);const cached=await cache.match(mediaKey(m));if(cached){const blob=await cached.blob();return {url:URL.createObjectURL(blob),blob:true};}}catch{}}
  return {url:m.url,blob:false};}
async function next(){const list=eligible();const key=keyFor(list);if(key!==activeKey){activeKey=key;position=0;}
  if(!list.length){if(!config||config.version===0){if(displayState!=='waiting')readyMessage('En attente d’une playlist publiée');}else if(preview){if(displayState!=='waiting')readyMessage('La playlist publiée est vide');}else if(displayState!=='black')black();return;}
  cleanup();displayState='playing';const myToken=token;const c=list[position%list.length];position=(position+1)%list.length;const advance=()=>{if(token===myToken)next();};
  if(c.kind==='slide'){
    let picture=null;const m=config.media.find(x=>x.id===c.mediaId);
    if(m){try{const source=await mediaURL(m);if(token!==myToken){if(source.blob)URL.revokeObjectURL(source.url);return;}if(source.blob)currentUrl=source.url;picture=new Image();picture.crossOrigin='anonymous';picture.src=source.url;await picture.decode();}catch{picture=null;}}
    if(token!==myToken)return;const canvas=document.createElement('canvas');canvas.width=1920;canvas.height=1080;globalThis.SableAd.render(canvas.getContext('2d'),c,picture);stage.append(canvas);timer=setTimeout(advance,c.duration*1000);return;
  }
  if(c.kind==='message'){const box=document.createElement('div');box.className='message-slide';box.style.background=c.bg;box.style.color=contrast(c.bg);const h=document.createElement('h1');h.textContent=c.title||c.name;const p=document.createElement('p');p.textContent=c.message||'';box.append(h,p);stage.append(box);timer=setTimeout(advance,c.duration*1000);return;}
  const m=config.media.find(x=>x.id===c.mediaId);if(!m){timer=setTimeout(advance,1000);return;}
  try{const source=await mediaURL(m);if(token!==myToken){if(source.blob)URL.revokeObjectURL(source.url);return;}if(source.blob)currentUrl=source.url;
    if(m.type.startsWith('video/')){const video=document.createElement('video');video.muted=true;video.autoplay=true;video.playsInline=true;video.src=source.url;video.onended=advance;video.onerror=()=>{if(token===myToken){clearTimeout(timer);timer=setTimeout(advance,1500);}};stage.append(video);video.play().catch(()=>{});timer=setTimeout(advance,30*60*1000);}
    else{const img=document.createElement('img');img.alt='';img.src=source.url;img.onerror=()=>{if(token===myToken){clearTimeout(timer);timer=setTimeout(advance,1500);}};stage.append(img);timer=setTimeout(advance,c.duration*1000);}
  }catch{timer=setTimeout(advance,1500);}
}
async function ensureMedia(p){if(!('caches' in window))return;const cache=await caches.open(CACHE);for(const m of p.media){if(await cache.match(mediaKey(m)))continue;const r=await fetch(m.url);if(!r.ok)throw Error('Média non disponible');await cache.put(mediaKey(m),r);}}
async function releaseOld(p){if(!('caches' in window))return;const cache=await caches.open(CACHE);const keep=new Set(p.media.map(mediaKey));for(const request of await cache.keys())if(!keep.has(request.url))await cache.delete(request);}
async function poll(){if(updating)return;updating=true;try{const r=await StudioCloud.request('/api/publication',{cache:'no-store'});if(!r.ok)throw Error('Publication indisponible');const fresh=await r.json();if(!Array.isArray(fresh.campaigns)||!Array.isArray(fresh.media)||!Array.isArray(fresh.hours))throw Error('Publication invalide');
    if(!config||config.version!==fresh.version){await ensureMedia(fresh);try{localStorage.setItem(STATE,JSON.stringify(fresh));}catch{}config=fresh;activeKey='';position=0;await next();releaseOld(fresh).catch(()=>{});}else config=fresh;
  }catch(e){if(!config){try{config=JSON.parse(localStorage.getItem(STATE)||'null');}catch{}if(config){activeKey='';next();}}}finally{updating=false;}}
if('serviceWorker' in navigator){navigator.serviceWorker.register('./sw.js').catch(()=>{});}
try{config=JSON.parse(localStorage.getItem(STATE)||'null');}catch{}
const full=document.getElementById('fullscreen');full?.addEventListener('click',()=>document.documentElement.requestFullscreen?.().catch(()=>{}));
if(config)next();poll();setInterval(poll,15000);setInterval(()=>{if(keyFor(eligible())!==activeKey)next();},1000);
