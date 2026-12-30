/* Browser-side product groups. No presentation or photo is uploaded until the user applies it. */
(function(){
'use strict';
const MAX=8,MiB=1024*1024,TYPES={png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',gif:'image/gif'};
function plan(mode,items,quantity){
 if(!['range','same','mixed'].includes(mode))throw Error('Choisissez un type de montage.');
 if(!Array.isArray(items)||!items.length||items.length>MAX)throw Error('Ajoutez de 1 à 8 visuels.');
 if(mode==='same'){
  const n=Number(quantity);if(items.length!==1)throw Error('Le lot identique doit contenir un seul visuel produit.');
  if(!Number.isInteger(n)||n<2||n>12)throw Error('Indiquez une quantité comprise entre 2 et 12.');
  return Array.from({length:n},()=>items[0]);
 }
 if(items.length<2)throw Error('Ajoutez au moins deux visuels différents.');
 return items.slice();
}
function geometry(count,width=1440,height=1200){
 if(!Number.isInteger(count)||count<1||count>12)throw Error('Nombre de produits invalide.');
 const cols=count<=3?count:count<=6?3:4,rows=Math.ceil(count/cols),pad=36,gap=20,cw=(width-2*pad-gap*(cols-1))/cols,ch=(height-2*pad-gap*(rows-1))/rows;
 return Array.from({length:count},(_,i)=>{const row=Math.floor(i/cols),n=Math.min(cols,count-row*cols),col=i%cols;return {x:(width-(n*cw+(n-1)*gap))/2+col*(cw+gap),y:pad+row*(ch+gap),w:cw,h:ch};});
}
async function compose(mode,items,quantity){
 const list=plan(mode,items,quantity),canvas=document.createElement('canvas');canvas.width=1440;canvas.height=1200;const ctx=canvas.getContext('2d');const cells=geometry(list.length),images=new Map(),urls=[];
 try{for(let i=0;i<list.length;i++){const item=list[i];let img=images.get(item);if(!img){const url=URL.createObjectURL(item.blob);urls.push(url);img=new Image();img.src=url;await img.decode();images.set(item,img);}const {x,y,w,h}=cells[i],scale=Math.min(w/img.naturalWidth,h/img.naturalHeight);ctx.drawImage(img,x+(w-img.naturalWidth*scale)/2,y+(h-img.naturalHeight*scale)/2,img.naturalWidth*scale,img.naturalHeight*scale);}
  // WebP preserves the alpha channel and is substantially lighter for photographic groups.
  const blob=await new Promise((ok,no)=>canvas.toBlob(b=>b?ok(b):no(Error('Montage impossible.')),'image/webp',.90));return blob;
 }finally{for(const url of urls)URL.revokeObjectURL(url);}
}
// ZIP central directory, limited to the exact entries useful in a PPTX. Never execute slide content.
function zipDirectory(bytes){
 const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),u16=o=>d.getUint16(o,true),u32=o=>d.getUint32(o,true);let e=-1;
 for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65557);i--)if(u32(i)===0x06054b50&&i+22+u16(i+20)===bytes.length){e=i;break;}
 if(e<0||u16(e+4)||u16(e+6)||u16(e+8)!==u16(e+10))throw Error('Fichier PowerPoint ZIP invalide ou non pris en charge.');
 const n=u16(e+10),size=u32(e+12),start=u32(e+16);if(n>4000||start+size>e)throw Error('PowerPoint trop complexe.');
 let off=start;const map=new Map(),decoder=new TextDecoder();
 for(let i=0;i<n;i++){if(off+46>start+size||u32(off)!==0x02014b50)throw Error('Répertoire ZIP invalide.');const flags=u16(off+8),method=u16(off+10),crc=u32(off+16),compressed=u32(off+20),length=u32(off+24),nameLength=u16(off+28),extra=u16(off+30),comment=u16(off+32),local=u32(off+42);const end=off+46+nameLength+extra+comment;if(end>start+size)throw Error('Répertoire ZIP tronqué.');const name=decoder.decode(bytes.subarray(off+46,off+46+nameLength));off=end;
  if(!/^ppt\/(?:media\/[^/]+\.(?:png|jpe?g|webp|gif)|slides\/slide\d+\.xml|slides\/_rels\/slide\d+\.xml\.rels|presentation\.xml|_rels\/presentation\.xml\.rels)$/i.test(name))continue;
  if((flags&1)||![0,8].includes(method)||compressed>30*MiB||length>30*MiB||map.has(name))throw Error('Un fichier intégré est chiffré, trop volumineux ou non pris en charge.');
  if(local+30>start||u32(local)!==0x04034b50)throw Error('Entrée ZIP invalide.');const data=local+30+u16(local+26)+u16(local+28);if(data+compressed>start)throw Error('Entrée ZIP tronquée.');map.set(name,{name,method,compressed,length,data,crc});
 }
 return map;
}
async function unzipEntry(bytes,entry,limit=30*MiB){
 if(entry.length>limit)throw Error('Entrée PowerPoint trop volumineuse.');const data=bytes.subarray(entry.data,entry.data+entry.compressed);
 if(entry.method===0){if(data.length!==entry.length)throw Error('Entrée ZIP invalide.');return data;}
 const reader=new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();let total=0;const chunks=[];
 try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.length;if(total>limit||total>entry.length){await reader.cancel();throw Error('Entrée PowerPoint trop volumineuse.');}chunks.push(value);}}finally{reader.releaseLock();}
 if(total!==entry.length)throw Error('Entrée ZIP corrompue.');const out=new Uint8Array(total);let offset=0;for(const c of chunks){out.set(c,offset);offset+=c.length;}return out;
}
function slideNumber(name){return Number(name.match(/slide(\d+)\.xml/i)?.[1]||0);}
// Extract editable paragraphs, keeping text runs (including price digits) joined together.
const DRAW='http://schemas.openxmlformats.org/drawingml/2006/main';
const PPT='http://schemas.openxmlformats.org/presentationml/2006/main';
const REL='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
function shapeParagraph(p){
 let out='';for(const child of p.children||[]){if(child.localName==='br'&&child.namespaceURI===DRAW){out+='\n';continue;}for(const t of child.getElementsByTagNameNS(DRAW,'t'))out+=t.textContent;}
 return out.trim();
}
function textBlocks(slide){
 const result=[];for(const shape of [...slide.getElementsByTagNameNS(PPT,'sp'),...slide.getElementsByTagNameNS(PPT,'graphicFrame')]){
  const name=shape.getElementsByTagNameNS(PPT,'cNvPr')[0]?.getAttribute('name')||'';
  for(const p of shape.getElementsByTagNameNS(DRAW,'p')){const text=shapeParagraph(p);if(text)result.push({name:name.slice(0,120),text:text.slice(0,600)});}
 }
 // Some exporters omit ordinary text shapes (e.g. embedded graphic content).
 if(!result.length)for(const t of slide.getElementsByTagNameNS(DRAW,'t'))if(t.textContent.trim())result.push({name:'',text:t.textContent.trim().slice(0,600)});
 return result.slice(0,160);
}
// A full-bleed opaque JPEG at the top level can hide prior artwork. Do not
// import obscured text or products, and never use this background as packshot.
const direct=(node,ns,tag)=>[...(node?.children||[])].find(x=>x.namespaceURI===ns&&x.localName===tag);
function picturePath(pic,relationships,map){
 const blip=pic.getElementsByTagNameNS(DRAW,'blip')[0],target=relationships.get(blip?.getAttributeNS(REL,'embed'))||'';
 const m=target.match(/^\.\.\/media\/([^/]+)$/);const path=m?'ppt/media/'+m[1]:'';return map.has(path)?path:'';
}
// A picture covering nearly the whole slide is a background candidate whatever
// its file format, crop, transparency or position in a group. Never offer it as
// a product. Opacity is checked separately before hiding earlier text/shapes.
function multiply(a,b){return [a[0]*b[0]+a[2]*b[1],a[1]*b[0]+a[3]*b[1],a[0]*b[2]+a[2]*b[3],a[1]*b[2]+a[3]*b[3],a[0]*b[4]+a[2]*b[5]+a[4],a[1]*b[4]+a[3]*b[5]+a[5]];}
function shapeMatrix(xf){
 const off=direct(xf,DRAW,'off'),ext=direct(xf,DRAW,'ext');if(!off||!ext)return null;
 const [x,y,w,h]=[off.getAttribute('x'),off.getAttribute('y'),ext.getAttribute('cx'),ext.getAttribute('cy')].map(Number);
 if(![x,y,w,h].every(Number.isFinite)||w<=0||h<=0)return null;
 const rot=Number(xf.getAttribute('rot')||0)*Math.PI/10800000,flag=k=>['1','true'].includes(xf.getAttribute(k));
 const sx=flag('flipH')?-w:w,sy=flag('flipV')?-h:h,c=Math.cos(rot),s=Math.sin(rot);
 return [c*sx,s*sx,-s*sy,c*sy,x+w/2-c*sx/2+s*sy/2,y+h/2-s*sx/2-c*sy/2];
}
function frameCoversSlide(m,size){
 if(!m||!size||!(size.w>0&&size.h>0))return false;
 const [a,b,c,d,e,f]=m,det=a*d-b*c;if(!Number.isFinite(det)||Math.abs(det)<1e-8)return false;
 // Test all four inset slide corners in picture coordinates. This also handles
 // rotated/flipped pictures without mistaking their bounding boxes for coverage.
 const dx=size.w*.02,dy=size.h*.02;
 return [[dx,dy],[size.w-dx,dy],[dx,size.h-dy],[size.w-dx,size.h-dy]].every(([x,y])=>{
  const u=(d*(x-e)-c*(y-f))/det,v=(-b*(x-e)+a*(y-f))/det;
  return u>=-1e-6&&u<=1.000001&&v>=-1e-6&&v<=1.000001;
 });
}
function coversSlide(pic,path,size){
 return !!path&&frameCoversSlide(shapeMatrix(direct(direct(pic,PPT,'spPr'),DRAW,'xfrm')),size);
}
function opaqueCoversSlide(pic,path,size){
 if(!coversSlide(pic,path,size)||!(/\.jpe?g$/i.test(path)))return false;
 const props=direct(pic,PPT,'spPr'),geom=direct(props,DRAW,'prstGeom'),blip=pic.getElementsByTagNameNS(DRAW,'blip')[0];
 return (!geom||geom.getAttribute('prst')==='rect')&&!direct(props,DRAW,'custGeom')&&
  ![...(blip?.children||[])].length&&!pic.getElementsByTagNameNS(DRAW,'effectLst').length;
}
// Keep picture order as well as slide coverage. Pictures below the last
// full-slide layer are never product candidates, even when that layer is a
// PNG, cropped, or has effects. Text visibility remains a separate decision.
function pictureFrames(tree,relationships,map,size){
 const frames=[],identity=[1,0,0,1,0,0];
 function walk(node,parent,depth){
  if(depth>20||node.namespaceURI!==PPT)return;
  if(node.localName==='pic'){
   const path=picturePath(node,relationships,map),m=shapeMatrix(direct(direct(node,PPT,'spPr'),DRAW,'xfrm'));
   if(path&&m)frames.push({node,path,full:frameCoversSlide(multiply(parent,m),size)});
  }else if(node.localName==='grpSp'){
   const xf=direct(direct(node,PPT,'grpSpPr'),DRAW,'xfrm'),m=shapeMatrix(xf),off=direct(xf,DRAW,'chOff'),ext=direct(xf,DRAW,'chExt');
   if(!m||!off||!ext)return;
   const [x,y,w,h]=[off.getAttribute('x'),off.getAttribute('y'),ext.getAttribute('cx'),ext.getAttribute('cy')].map(Number);
   if(![x,y,w,h].every(Number.isFinite)||w<=0||h<=0)return;
   const next=multiply(parent,multiply(m,[1/w,0,0,1/h,-x/w,-y/h]));
   for(const child of node.children)walk(child,next,depth+1);
  }
 }
 for(const node of tree.children)walk(node,identity,0);
 return frames;
}
// Keep picture geometry for reconstructing the product montage, including groups.
function picturePlacements(nodes,relationships,map,allowed=null){
 const L=globalThis.SablePptxLayout;if(!L)return null;
 const result=[];let valid=true;
 function transform(xf){
  if(!xf)return null;
  const off=direct(xf,DRAW,'off'),ext=direct(xf,DRAW,'ext');if(!off||!ext)return null;
  const [x,y,w,h]=[off.getAttribute('x'),off.getAttribute('y'),ext.getAttribute('cx'),ext.getAttribute('cy')].map(Number);
  if(![x,y,w,h].every(Number.isFinite)||w<=0||h<=0)return null;
  const flag=k=>['1','true'].includes(xf.getAttribute(k));
  return L.unitTransform(x,y,w,h,Number(xf.getAttribute('rot')||0)/60000,flag('flipH'),flag('flipV'));
 }
 function walk(node,parent,depth){
  if(depth>20){valid=false;return;}
  if(node.namespaceURI!==PPT)return;
  if(node.localName==='grpSp'){
   const xf=direct(direct(node,PPT,'grpSpPr'),DRAW,'xfrm'),m=transform(xf),co=direct(xf,DRAW,'chOff'),ce=direct(xf,DRAW,'chExt');
   if(!m||!co||!ce){valid=false;return;}
   const [x,y,w,h]=[co.getAttribute('x'),co.getAttribute('y'),ce.getAttribute('cx'),ce.getAttribute('cy')].map(Number);
   if(![x,y,w,h].every(Number.isFinite)||w<=0||h<=0){valid=false;return;}
   const next=L.mul(parent,L.mul(m,[1/w,0,0,1/h,-x/w,-y/h]));
   for(const child of node.children)walk(child,next,depth+1);
  }else if(node.localName==='pic'){
   if(allowed&&!allowed.has(node))return;const path=picturePath(node,relationships,map);
   const props=direct(node,PPT,'spPr'),xf=direct(props,DRAW,'xfrm'),m=transform(xf);
   if(!path||!m){valid=false;return;}
   const geom=direct(props,DRAW,'prstGeom');if(geom&&geom.getAttribute('prst')!=='rect'){valid=false;return;}
   const fill=direct(node,PPT,'blipFill'),crop=direct(fill,DRAW,'srcRect'),values=['l','t','r','b'].map(k=>Number(crop?.getAttribute(k)||0)/100000);
   if(values.some(v=>!Number.isFinite(v)||v<0)||values[0]+values[2]>=1||values[1]+values[3]>=1){valid=false;return;}
   result.push({path,matrix:L.mul(parent,m),crop:values});
  }
 }
 for(const node of nodes)walk(node,[1,0,0,1,0,0],0);
 return valid&&result.length?result:null;
}
function visibleSlide(doc,relationships,map,size){
 const tree=doc.getElementsByTagNameNS(PPT,'spTree')[0];if(!tree)return {blocks:textBlocks(doc),paths:[],hiddenLayers:false};
 const shapes=[...tree.children],frames=pictureFrames(tree,relationships,map,size);
 const backgrounds=new Set(frames.filter(f=>f.full).map(f=>f.path));
 let lastFrame=-1;for(let i=0;i<frames.length;i++)if(frames[i].full)lastFrame=i;
 const foreground=frames.slice(lastFrame+1),allowed=new Set(foreground.map(f=>f.node));let backdrop=-1;
 for(let i=0;i<shapes.length;i++)if(shapes[i].localName==='pic'&&opaqueCoversSlide(shapes[i],picturePath(shapes[i],relationships,map),size))backdrop=i;
 const visible=shapes.slice(backdrop+1),blocks=[],underlay=[];let shapeCounter=0;
 for(const [index,node] of shapes.entries()){
  const target=index>backdrop?blocks:underlay;
  const nodes=node.localName==='sp'||node.localName==='graphicFrame'?[node]:[...node.getElementsByTagNameNS(PPT,'sp'),...node.getElementsByTagNameNS(PPT,'graphicFrame')];
  for(const shape of nodes){
   const name=shape.getElementsByTagNameNS(PPT,'cNvPr')[0]?.getAttribute('name')||'',shapeId=shape.getElementsByTagNameNS(PPT,'cNvPr')[0]?.getAttribute('id')||'shape-'+(++shapeCounter);
   for(const p of shape.getElementsByTagNameNS(DRAW,'p')){
    const text=shapeParagraph(p);if(!text)continue;
    const fonts=[...p.getElementsByTagNameNS(DRAW,'rPr'),...p.getElementsByTagNameNS(DRAW,'defRPr')].map(r=>Number(r.getAttribute('sz'))).filter(n=>n>0);
    const strike=[...p.getElementsByTagNameNS(DRAW,'rPr')].some(r=>['sngStrike','dblStrike'].includes(r.getAttribute('strike')));
    target.push({name:name.slice(0,120),text:text.slice(0,600),shapeId,fontSize:Math.max(0,...fonts),strike});
   }
  }
 }
 const productPaths=[...new Set(foreground.map(f=>f.path))];
 const placements=picturePlacements(visible,relationships,map,allowed)?.filter(p=>productPaths.includes(p.path))||null;
 // Recover editable text when a flattened background is the last layer.
 // Keep hidden text separate when there is visible text, for manual review.
 const recovered=!blocks.length&&underlay.length>0;
 return {blocks:(recovered?underlay:blocks).slice(0,160),recoveredText:!!recovered,underlay:recovered?[]:underlay.slice(0,160),paths:productPaths,placements:placements?.length?placements:null,backgrounds,hiddenLayers:backdrop>=0&&shapes.slice(0,backdrop).some(x=>['sp','pic','grpSp','graphicFrame'].includes(x.localName)),hasBackdrop:backdrop>=0||backgrounds.size>0};
}
function relationshipMap(doc){return new Map([...doc.getElementsByTagNameNS('*','Relationship')].filter(x=>x.getAttribute('TargetMode')!=='External').map(x=>[x.getAttribute('Id'),x.getAttribute('Target')||'']));}
async function readPptxDocument(file){
 if(!/\.(ppt|pptx|pptm|pps|ppsx|ppsm|pot|potx|potm)$/i.test(file.name)||file.size>50*MiB||typeof file.arrayBuffer!=='function')throw Error('Sélectionnez un fichier PowerPoint (.ppt, .pptx, .pptm, .pps, .ppsx, .ppsm, .pot, .potx, .potm) de 50 Mo maximum.');
 const bytes=new Uint8Array(await file.arrayBuffer());
 if(bytes.length>50*MiB)throw Error('Le fichier PowerPoint dépasse 50 Mo.');
 if(bytes[0]===0xd0&&bytes[1]===0xcf){if(!globalThis.SableLegacyPpt)throw Error('Le lecteur .ppt n’est pas chargé. Actualisez le Studio.');return globalThis.SableLegacyPpt.read(bytes);}
 if(bytes[0]!==0x50||bytes[1]!==0x4b)throw Error('Fichier PowerPoint invalide ou non pris en charge.');
 const map=zipDirectory(bytes),images=[...map.values()].filter(e=>e.name.startsWith('ppt/media/'));
 if(images.length>150||images.reduce((s,e)=>s+e.length,0)>100*MiB)throw Error('Trop d’images dans ce PowerPoint. Divisez-le en plusieurs fichiers.');
 if([...map.values()].filter(e=>e.name.endsWith('.xml')||e.name.endsWith('.rels')).reduce((n,e)=>n+e.length,0)>30*MiB)throw Error('Le contenu XML de ce PowerPoint est trop volumineux.');
 const xml=async e=>{const source=new TextDecoder().decode(await unzipEntry(bytes,e,2*MiB)).replaceAll('http://purl.oclc.org/ooxml/drawingml/main',DRAW).replaceAll('http://purl.oclc.org/ooxml/presentationml/main',PPT).replaceAll('http://purl.oclc.org/ooxml/officeDocument/relationships',REL);if(/<!DOCTYPE|<!ENTITY/i.test(source))throw Error('Document XML non pris en charge.');const doc=new DOMParser().parseFromString(source,'application/xml');if(doc.querySelector('parsererror'))throw Error('Une partie XML du PowerPoint est illisible.');return doc;};
 let entries=[...map.values()].filter(x=>/^ppt\/slides\/slide\d+\.xml$/.test(x.name)).sort((a,b)=>slideNumber(a.name)-slideNumber(b.name));
 if(!entries.length||entries.length>250)throw Error('Le PowerPoint est vide ou contient trop de diapositives (maximum 250).');
 // The presentation relationship list gives the actual order after slides are rearranged.
 let slideSize=null;const pres=map.get('ppt/presentation.xml'),presRels=map.get('ppt/_rels/presentation.xml.rels');if(pres&&presRels){const [doc,rels]=await Promise.all([xml(pres),xml(presRels)]),rel=relationshipMap(rels);const sz=doc.getElementsByTagNameNS(PPT,'sldSz')[0];if(sz)slideSize={w:Number(sz.getAttribute('cx')),h:Number(sz.getAttribute('cy'))};const ordered=[...doc.getElementsByTagNameNS(PPT,'sldId')].map(e=>rel.get(e.getAttributeNS(REL,'id'))).filter(t=>/^slides\/slide\d+\.xml$/.test(t||'')).map(t=>map.get('ppt/'+t)).filter(Boolean);if(ordered.length===entries.length&&new Set(ordered).size===entries.length)entries=ordered;}
 const refs=new Map(),slides=[],backgrounds=new Set();
 for(let i=0;i<entries.length;i++){
  const e=entries[i],n=i+1,part=slideNumber(e.name),doc=await xml(e),rels=map.get('ppt/slides/_rels/slide'+part+'.xml.rels'),relationships=rels?relationshipMap(await xml(rels)):new Map();
  const extracted=visibleSlide(doc,relationships,map,slideSize),blocks=extracted.blocks,paths=extracted.paths;
  for(const path of extracted.backgrounds||[])backgrounds.add(path);
  slides.push({number:n,blocks,imagePaths:paths,placements:extracted.placements,hiddenLayers:extracted.hiddenLayers,hasBackdrop:extracted.hasBackdrop,recoveredText:!!extracted.recoveredText,underlay:extracted.underlay||[]});
 }
 // A background reused as a smaller picture elsewhere is still a background.
 // Also exclude byte-identical copies stored under another media name.
 const signature=path=>{const e=map.get(path);return e?e.length+':'+e.crc:null;};
 const bgSignatures=new Set([...backgrounds].map(signature).filter(x=>x&& !x.endsWith(':undefined')));
 const excluded=path=>backgrounds.has(path)||bgSignatures.has(signature(path));
 for(const slide of slides){
  slide.imagePaths=slide.imagePaths.filter(p=>!excluded(p));
  if(slide.placements){slide.placements=slide.placements.filter(p=>!excluded(p.path));if(!slide.placements.length)slide.placements=null;}
  const text=slide.blocks.map(b=>b.text).join(' · ').slice(0,300);
  for(const path of slide.imagePaths){const list=refs.get(path)||[];list.push({slide:slide.number,text});refs.set(path,list);}
 }
 const assets=images.filter(entry=>refs.has(entry.name)&&!excluded(entry.name)).map(entry=>({path:entry.name,name:entry.name.split('/').pop(),slides:refs.get(entry.name)||[],type:TYPES[entry.name.split('.').pop().toLowerCase()],async blob(){return new Blob([await unzipEntry(bytes,entry)],{type:this.type});}}));
 return {slides,images:assets};
}
async function readPptx(file){const doc=await readPptxDocument(file);if(!doc.images.length)throw Error('Aucune image PNG, JPEG, GIF ou WebP intégrée : utilisez l’import de diapositive modifiable pour ses textes, ou exportez-la en image.');return doc.images;}
globalThis.SableVisualGroup={plan,geometry,compose,zipDirectory,unzipEntry,readPptx,readPptxDocument,textBlocks,shapeParagraph,visibleSlide,coversSlide,frameCoversSlide};
})();


