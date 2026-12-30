/* Explicit, local file handoff to Adobe Firefly. No image is sent
   by this widget. The user uploads it to Adobe and imports the resulting PNG. */
(function(root){
'use strict';
const ADOBE_URL='https://www.adobe.com/fr/express/feature/image/remove-background';
const MAX_BYTES=30*1024*1024,MAX_PIXELS=40000000;
function node(tag,text,cls){const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n;}
function filename(name,type){
 const ext=({'image/png':'png','image/jpeg':'jpg','image/webp':'webp','image/avif':'avif'})[type]||'png';
 const base=String(name||'photo').replace(/\.[a-z0-9]{2,5}$/i,'').replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').slice(0,120)||'photo';
 return base+'.'+ext;
}
async function inspectPng(file){
 if(!file||file.size<33||file.size>MAX_BYTES)throw Error('Choisissez un PNG de 30 Mo maximum.');
 const header=new Uint8Array(await file.slice(0,24).arrayBuffer());
 if(![137,80,78,71,13,10,26,10].every((v,i)=>header[i]===v)||String.fromCharCode(...header.slice(12,16))!=='IHDR')throw Error('Ce fichier n’est pas un PNG.');
 const view=new DataView(header.buffer),width=view.getUint32(16),height=view.getUint32(20);
 if(!width||!height||width*height>MAX_PIXELS)throw Error('Dimensions trop grandes (40 mégapixels maximum).');
 const blob=file.type==='image/png'?file:new Blob([file],{type:'image/png'});
 let image,canvas,url;
 try{
  if(typeof createImageBitmap==='function')image=await createImageBitmap(blob);
  else{url=URL.createObjectURL(blob);image=new Image();image.src=url;await image.decode();}
  const scale=Math.min(1,1024/Math.max(width,height));
  canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(width*scale));canvas.height=Math.max(1,Math.round(height*scale));
  const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0,canvas.width,canvas.height);
  const data=ctx.getImageData(0,0,canvas.width,canvas.height).data;
  let transparent=false;for(let i=3;i<data.length;i+=4)if(data[i]<250){transparent=true;break;}
  if(!transparent)throw Error('Le PNG ne semble pas transparent. Dans Adobe, choisissez « PNG transparent ».');
  return {blob,width,height,kind:'cutout',shadowAdded:false};
 }catch(e){if(e.name==='InvalidStateError')throw Error('Le PNG ne peut pas être lu.');throw e;}
 finally{image?.close?.();if(url)URL.revokeObjectURL(url);if(canvas)canvas.width=canvas.height=1;}
}
function mount(host,{getBlob,title='photo',onImport}){
 const wrap=node('details',null,'adobe-handoff'),summary=node('summary','Autres options Adobe'),desc=node('p','Le lien ouvre Adobe Firefly, qui peut demander un compte. Téléchargez le PNG transparent puis importez-le ici.','helper');
 const actions=node('div',null,'adobe-handoff-actions'),download=node('button','1 · Télécharger la photo source','btn secondary');
 download.type='button';
 const link=node('a','2 · Ouvrir Adobe Firefly','btn secondary');link.href=ADOBE_URL;link.target='_blank';link.rel='noopener noreferrer';
 const label=node('label','3 · Importer le PNG détouré','adobe-handoff-import'),input=node('input');input.type='file';input.accept='image/png,.png';label.append(input);
 const status=node('p',null,'helper');status.setAttribute('role','status');
 const help=node('a','Aide Adobe pour l’extension Photoshop dans Chrome');help.href='https://helpx.adobe.com/photoshop/web/get-set-up/learn-the-basics/install-photoshop-browser-extension-and-open-image.html';help.target='_blank';help.rel='noopener noreferrer';
 actions.append(download,link,label);wrap.append(summary,desc,actions,status,help);host.append(wrap);
 download.onclick=async()=>{
  download.disabled=true;let url;
  try{
   const blob=await getBlob();if(!blob)throw Error('Photo source indisponible.');
   url=URL.createObjectURL(blob);const a=node('a');a.href=url;a.download=filename(title,blob.type);document.body.append(a);a.click();a.remove();
   status.textContent='Photo téléchargée. Ouvrez Adobe Firefly et choisissez ce fichier.';
  }catch(e){status.textContent=e.message||'Téléchargement impossible.';}
  finally{download.disabled=false;if(url)setTimeout(()=>URL.revokeObjectURL(url),60000);}
 };
 input.onchange=async()=>{
  const file=input.files?.[0];input.value='';if(!file)return;
  input.disabled=true;status.textContent='Vérification du PNG…';
  try{const result=await inspectPng(file);await onImport(result);status.textContent='PNG ajouté.';}
  catch(e){status.textContent=e.message||'Import impossible.';}
  finally{input.disabled=false;}
 };
 return wrap;
}
root.SableAdobeHandoff={mount,inspectPng,filename};
})(globalThis);

