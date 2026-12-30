/* Read-only binary PowerPoint 97–2003 reader. CFB and PPT/OfficeArt records.
   No macros, external links, scripts, or embedded executable objects are loaded. */
(function(){
'use strict';
const END=0xfffffffe,FREE=0xffffffff,MAX=50*1024*1024;
const err=()=>Error('Fichier PowerPoint binaire illisible, chiffré ou non pris en charge.');
function view(b){return new DataView(b.buffer,b.byteOffset,b.byteLength);}
function cfb(bytes){
 if(bytes.length<512||bytes.length>MAX||![0xd0,0xcf,0x11,0xe0,0xa1,0xb1,0x1a,0xe1].every((v,i)=>bytes[i]===v))throw err();
 const d=view(bytes),u16=o=>d.getUint16(o,true),u32=o=>d.getUint32(o,true),shift=u16(30),miniShift=u16(32);
 if(![9,12].includes(shift)||miniShift!==6||u16(28)!==0xfffe)throw err();
 const S=1<<shift,MS=1<<miniShift,count=Math.floor(bytes.length/S)-1;
 const sector=id=>{if(id>=count)throw err();return bytes.subarray((id+1)*S,(id+2)*S);};
 const fatIds=[];for(let i=0;i<109;i++){const id=u32(76+4*i);if(id!==FREE)fatIds.push(id);}
 let difat=u32(68),difatCount=u32(72);if(difatCount>count)throw err();const visited=new Set();
 for(let i=0;i<difatCount;i++){if(visited.has(difat))throw err();visited.add(difat);const v=view(sector(difat));for(let j=0;j<S/4-1;j++){const id=v.getUint32(4*j,true);if(id!==FREE)fatIds.push(id);}difat=v.getUint32(S-4,true);}
 const fatCount=u32(44);if(!fatCount||fatCount>count||fatIds.length<fatCount)throw err();
 const fat=[];for(const id of fatIds.slice(0,fatCount)){const v=view(sector(id));for(let i=0;i<S;i+=4)fat.push(v.getUint32(i,true));}
 function chain(start,table,block,size=null){
  if(size===0)return new Uint8Array();
  const parts=[],seen=new Set();let id=start,total=0;
  while(id!==END&&(size===null||total<size)){if(id>=table.length||seen.has(id)||total>MAX)throw err();seen.add(id);const b=block(id);parts.push(b);total+=b.length;id=table[id];}
  if(size!==null&&total<size)throw err();const out=new Uint8Array(size===null?total:size);let n=0;
  for(const p of parts){const part=p.subarray(0,out.length-n);out.set(part,n);n+=part.length;if(n===out.length)break;}return out;
 }
 const directory=chain(u32(48),fat,sector);const entries=new Map(),dir=[];let root;
 for(let i=0;i+128<=directory.length;i+=128){const b=directory.subarray(i,i+128),v=view(b),len=v.getUint16(64,true),type=b[66];if(!type){dir.push(null);continue;}if(len<2||len>64||len%2)throw err();
  const name=new TextDecoder('utf-16le').decode(b.subarray(0,len-2)),size=Number(v.getBigUint64(120,true));
  const entry={name,type,size,start:v.getUint32(116,true),left:v.getUint32(68,true),right:v.getUint32(72,true),child:v.getUint32(76,true)};dir.push(entry);if(type===5)root=entry;
 }
 // Only streams in the root storage are presentation data. Nested OLE/VBA
 // storage streams are not considered, even if they reuse the same names.
 const todo=root?[root.child]:[],visitedDir=new Set();while(todo.length){const id=todo.pop();if(id===FREE)continue;if(id>=dir.length||visitedDir.has(id)||!dir[id])throw err();visitedDir.add(id);const e=dir[id];if(e.type===2&&e.size<=MAX)entries.set(e.name,e);todo.push(e.left,e.right);}
 if(!root)throw err();const miniStream=chain(root.start,fat,sector,root.size),miniFatBytes=chain(u32(60),fat,sector,u32(64)*S),mf=view(miniFatBytes),miniFat=[];for(let i=0;i+4<=miniFatBytes.length;i+=4)miniFat.push(mf.getUint32(i,true));
 const miniSector=id=>{if((id+1)*MS>miniStream.length)throw err();return miniStream.subarray(id*MS,(id+1)*MS);};
 return {names:[...entries.keys()],stream(name){const e=entries.get(name);if(!e)return null;return e.size<u32(56)?chain(e.start,miniFat,miniSector,e.size):chain(e.start,fat,sector,e.size);}};
}
function records(bytes){
 const d=view(bytes),u16=o=>d.getUint16(o,true),u32=o=>d.getUint32(o,true);
 function at(offset,limit=bytes.length){if(!Number.isInteger(offset)||offset<0||offset+8>limit)throw err();const flags=u16(offset),size=u32(offset+4),start=offset+8,end=start+size;if(end>limit)throw err();return {offset,start,end,size,type:u16(offset+2),ver:flags&15,instance:flags>>>4};}
 function list(start,end){const out=[];while(start<end){const r=at(start,end);out.push(r);start=r.end;if(out.length>50000)throw err();}return out;}
 function children(r){return list(r.start,r.end);}
 function descendants(r,type,depth=0){if(depth>32)throw err();const out=[];for(const c of children(r)){if(c.type===type)out.push(c);if(c.ver===15&&c.type!==type)out.push(...descendants(c,type,depth+1));}return out;}
 return {d,u16,u32,at,list,children,descendants,bytes};
}
function liveDocument(doc,current){
 if(!doc||!current||current.length<20)throw err();const R=records(doc),cu=view(current);if(cu.getUint32(12,true)===0xf3d1c4df)throw Error('Ce PowerPoint est protégé par mot de passe.');
 let edit=cu.getUint32(16,true),first=true,docId=0;const offsets=new Map(),seen=new Set();
 do{if(seen.has(edit)||seen.size>1000)throw err();seen.add(edit);const r=R.at(edit);if(r.type!==4085||r.size<28)throw err();if(r.size>=32&&R.u32(r.start+28))throw Error('Ce PowerPoint est protégé par mot de passe.');
  if(first){docId=R.u32(r.start+16);first=false;}const dir=R.at(R.u32(r.start+12));if(![6001,6002].includes(dir.type))throw err();
  for(let p=dir.start;p<dir.end;){const v=R.u32(p),n=v>>>20,id=v&0xfffff;p+=4;if(!n||p+4*n>dir.end)throw err();for(let i=0;i<n;i++,p+=4)if(!offsets.has(id+i))offsets.set(id+i,R.u32(p));}
  const prev=R.u32(r.start+8);if(prev>=edit)throw err();edit=prev;
 }while(edit);
 const root=R.at(offsets.get(docId));if(root.type!==1000)throw err();
 const find=R.children(root).find(r=>r.type===4080&&r.instance===0);if(!find)throw err();
 const slideRefs=R.children(find).filter(r=>r.type===1011).map(r=>R.u32(r.start));if(!slideRefs.length||slideRefs.length>250)throw err();
 const slides=slideRefs.map(id=>{const r=R.at(offsets.get(id));if(r.type!==1006)throw err();return r;});return {R,root,slides,offsets};
}
// MS-PPT 2.9.20/21 paragraph and character property masks. Retain the
// actual font sizes, allowing the monthly importer to distinguish both prices.
function textSizes(R,style,length){
 if(!style||!length)return [];
 let p=style.start,sum=0;const end=style.end,need=n=>{if(p+n>end)throw err();},skip=n=>{need(n);p+=n;};
 const int=()=>{need(4);const v=R.u32(p);p+=4;return v;},short=()=>{need(2);const v=R.u16(p);p+=2;return v;};
 try{
  // Both run sequences cover the implicit final paragraph character too.
  while(sum<length+1){const n=int();if(!n||n>length+1-sum)throw err();sum+=n;skip(2);const m=int();
   if(m&0xf)skip(2);if(m&0x80)skip(2);if(m&0x10)skip(2);if(m&0x40)skip(2);if(m&0x20)skip(4);
   for(const bit of [11,12,13,14,8,10,15])if(m&(1<<bit))skip(2);
   if(m&(1<<20)){const count=short();if(count>1000)throw err();skip(count*4);}
   if(m&(1<<16))skip(2);if(m&0xe0000)skip(2);if(m&(1<<21))skip(2);
  }
  sum=0;const runs=[];
  while(sum<length+1){const n=int();if(!n||n>length+1-sum)throw err();const m=int();if(m&0xffff)skip(2);
   for(const bit of [16,21,22,23])if(m&(1<<bit))skip(2);
   let size=0;if(m&(1<<17))size=short()*100;
   if(m&(1<<18))skip(4);if(m&(1<<19))skip(2);
   runs.push({start:sum,end:sum+n,size});sum+=n;
  }
  return runs;
 }catch{return [];}
}
function properties(R,r){
 const props=new Map();if(!r||r.instance*6>r.size)return props;let complex=r.start+r.instance*6;
 for(let i=0;i<r.instance;i++){const p=r.start+i*6,id=R.u16(p),val=R.u32(p+2),key=id&0x3fff;if(id&0x8000){if(complex+val>r.end)break;props.set(key,R.bytes.subarray(complex,complex+val));complex+=val;}else props.set(key,val);}return props;
}
function anchor(R,r){
 if(!r)return null;
 if(r.size===16)return [0,4,8,12].map(i=>R.d.getInt32(r.start+i,true));
 if(r.size===8){const [y,x,X,Y]=[0,2,4,6].map(i=>R.d.getInt16(r.start+i,true));return [x,y,X,Y];}return null;
}
function blipAsset(P,record,index){
 if(!record||![0xf01d,0xf01e,0xf02a].includes(record.type))return null;
 let ext='',data=null;for(const offset of [17,33]){const b=P.bytes.subarray(record.start+offset,record.end);
  if(record.type===0xf01e&&b.length>=24&&[137,80,78,71,13,10,26,10].every((v,i)=>b[i]===v)){ext='png';data=b;break;}
  if(record.type!==0xf01e&&b.length>=4&&b[0]===0xff&&b[1]===0xd8&&b[2]===0xff){ext='jpg';data=b;break;}
 }
 if(!data||data.length>30*1024*1024)return null;
 let hash=2166136261;for(const byte of data)hash=Math.imul(hash^byte,16777619)>>>0;
 const signature=data.length+':'+hash,type=ext==='png'?'image/png':'image/jpeg',name='visuel-'+index+'.'+ext;
 return {path:'ppt/media/'+name,name,type,signature,slides:[],async blob(){return new Blob([data],{type});}};
}
function mediaTable(R,root,pictures){
 const store=R.descendants(root,0xf001)[0],assets=new Map();if(!store)return assets;
 const P=pictures?records(pictures):null;
 for(const [i,b] of R.children(store).entries()){
  if(b.type!==0xf007||b.size<36)continue;const index=i+1,offset=R.u32(b.start+28);
  let asset=null;
  // Some files embed the blip directly in the FBSE, others reference Pictures.
  try{const pos=b.start+36+R.bytes[b.start+33];if(pos+8<=b.end)asset=blipAsset(R,R.at(pos,b.end),index);}catch{}
  if(!asset&&P){try{asset=blipAsset(P,P.at(offset),index);}catch{}}
  if(asset)assets.set(index,asset);
 }
 if(assets.size>150)throw Error('Trop d’images dans ce PowerPoint. Divisez-le en plusieurs fichiers.');return assets;
}
function shapeText(R,record,id,name,outline=[]){
 const box=R.children(record).find(r=>r.type===0xf00d);if(!box)return [];
 let items=R.children(box),outlineRef=items.find(r=>r.type===3998);
 if(outlineRef&&outlineRef.size>=4){items=outline[R.u32(outlineRef.start)]||[];}
 const atom=items.find(r=>[4000,4008].includes(r.type));if(!atom||atom.size>200000)return [];
 const raw=new TextDecoder(atom.type===4000?'utf-16le':'windows-1252').decode(R.bytes.subarray(atom.start,atom.end));
 const style=items.find(r=>r.type===4001),runs=textSizes(R,style,raw.length);const out=[];let cursor=0;
 for(const line of raw.split(/[\r\n\v]/)){const text=line.trim().replace(/\x00/g,'');const end=cursor+line.length;
  const fontSize=Math.max(0,...runs.filter(r=>r.start<end&&r.end>cursor).map(r=>r.size));
  if(text)out.push({name,shapeId:String(id),text:text.slice(0,600),fontSize,strike:false});cursor=end+1;
 }
 return out;
}
function outlineText(R,root){
 const list=R.children(root).find(r=>r.type===4080&&r.instance===0),out=[];let slide=null,text=null;
 for(const r of R.children(list)){if(r.type===1011){slide=[];out.push(slide);text=null;}else if(r.type===3999&&slide){text=[r];slide.push(text);}else if(text)text.push(r);}
 return out;
}
// Classify a nearly full-slide picture independently of its encoding, crop
// and transparency. Test the slide corners in the picture's rotated frame.
function fullFrame(coords,size,rotation=0){
 if(!coords||!size||size[0]<=0||size[1]<=0)return false;
 const [x,y,r,b]=coords,w=r-x,h=b-y;if(w<=0||h<=0)return false;
 const angle=(Number(rotation||0)|0)/65536*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle),cx=x+w/2,cy=y+h/2;
 const dx=size[0]*.02,dy=size[1]*.02;
 return [[dx,dy],[size[0]-dx,dy],[dx,size[1]-dy],[size[0]-dx,size[1]-dy]].every(([px,py])=>{
  const u=c*(px-cx)+s*(py-cy),v=-s*(px-cx)+c*(py-cy);
  return Math.abs(u)<=w/2+1e-6&&Math.abs(v)<=h/2+1e-6;
 });
}
function read(bytes){
 const C=cfb(bytes),{R,root,slides}=liveDocument(C.stream('PowerPoint Document'),C.stream('Current User'));
 const assets=mediaTable(R,root,C.stream('Pictures')),docAtom=R.children(root).find(r=>r.type===1001),size=docAtom&&docAtom.size>=8?[R.u32(docAtom.start),R.u32(docAtom.start+4)]:null,outline=outlineText(R,root),result=[],backgrounds=new Set();
 // Only top-level opaque full-frame rectangular JPEG pictures may obscure
 // content below them. Do not treat grouped/cropped/translucent graphics as such.
 for(const [i,slide] of slides.entries()){
  const group=R.descendants(slide,0xf003)[0],children=group?R.children(group):[],shapes=[];
  // OfficeArt groups use their own coordinate system. Map child anchors back
  // to slide coordinates before classifying a picture as a background.
  function mapped(coords,m){return coords&&m?[coords[0]*m[0]+m[2],coords[1]*m[1]+m[3],coords[2]*m[0]+m[2],coords[3]*m[1]+m[3]]:null;}
  function gather(items,top,depth=0,m=[1,1,0,0]){if(depth>32)throw err();for(const r of items){if(r.type===0xf003){
   const children=R.children(r),head=children.find(x=>x.type===0xf004),parts=head?R.children(head):[];
   const local=anchor(R,parts.find(x=>x.type===0xf009)),outer=anchor(R,parts.find(x=>x.type===0xf010||x.type===0xf00f));
   const groupProps=parts.find(x=>x.type===0xf00b),groupSp=parts.find(x=>x.type===0xf00a);
   const rotated=!!properties(R,groupProps).get(4),flipped=groupSp&&groupSp.size>=8&&!!(R.u32(groupSp.start+4)&0xc0);
   let next=null;
   if(!rotated&&!flipped&&m&&local&&outer&&local[2]>local[0]&&local[3]>local[1]&&outer[2]>outer[0]&&outer[3]>outer[1]){
    const sx=(outer[2]-outer[0])/(local[2]-local[0]),sy=(outer[3]-outer[1])/(local[3]-local[1]);
    next=[m[0]*sx,m[1]*sy,m[2]+m[0]*(outer[0]-sx*local[0]),m[3]+m[1]*(outer[1]-sy*local[1])];
   }
   gather(children,false,depth+1,next);
  }
   else if(r.type===0xf004){const c=R.children(r),sp=c.find(x=>x.type===0xf00a);if(!sp||sp.size<8||sp.instance===0)continue;const props=properties(R,c.find(x=>x.type===0xf00b)),asset=assets.get(props.get(260)),coords=anchor(R,c.find(x=>x.type===0xf010||x.type===0xf00f)),nameData=props.get(896),name=nameData instanceof Uint8Array?new TextDecoder('utf-16le').decode(nameData).replace(/\x00/g,'').slice(0,120):'';
    const blocks=shapeText(R,r,R.u32(sp.start),name,outline[i]);
    const isFrame=sp.instance===75&&!!asset&&fullFrame(mapped(coords,m),size,props.get(4));
    if(isFrame)backgrounds.add(asset.signature);
    const isBackdrop=top&&isFrame&&asset.type==='image/jpeg'&&!props.get(4)&&![256,257,258,259,262,263,264,265].some(k=>props.has(k)&&props.get(k)!==0);
    shapes.push({asset,blocks,isBackdrop,isFrame,known:!!m});
   }
  }}
  gather(children,true);
  let backdrop=-1;for(let j=0;j<shapes.length;j++)if(shapes[j].isBackdrop)backdrop=j;
  const visible=shapes.slice(backdrop+1),visibleBlocks=visible.flatMap(s=>s.blocks),underlay=shapes.slice(0,Math.max(0,backdrop)).flatMap(s=>s.blocks),recoveredText=!visibleBlocks.length&&underlay.length>0,blocks=(recoveredText?underlay:visibleBlocks).slice(0,160);
  // The graphist may have placed an older packshot under a later full-slide
  // image. Even when that image is PNG or translucent, never propose the
  // earlier packshot as a product.
  let lastFrame=-1;for(let j=0;j<shapes.length;j++)if(shapes[j].isFrame)lastFrame=j;
  const images=[...new Set(shapes.slice(Math.max(backdrop,lastFrame)+1).filter(s=>s.known).map(s=>s.asset).filter(Boolean))],number=i+1;
  
  result.push({number,blocks,recoveredText,underlay:recoveredText?[]:underlay.slice(0,160),imagePaths:images.map(a=>a.path),hiddenLayers:backdrop>0,hasBackdrop:backdrop>=0||shapes.some(s=>s.isFrame)});
 }
 // Never expose background files (including duplicate blips or a background
 // reused at a smaller size) as product candidates.
 const allowed=[...assets.values()].filter(a=>!backgrounds.has(a.signature)),byPath=new Map(allowed.map(a=>[a.path,a])),used=new Set();
 for(const slide of result){
  slide.imagePaths=slide.imagePaths.filter(path=>byPath.has(path));
  const text=slide.blocks.map(b=>b.text).join(' · ').slice(0,300);
  for(const path of slide.imagePaths){used.add(path);byPath.get(path).slides.push({slide:slide.number,text});}
 }
 return {slides:result,images:allowed.filter(a=>used.has(a.path))};
}
globalThis.SableLegacyPpt={cfb,records,liveDocument,read,textSizes,fullFrame};
})();


