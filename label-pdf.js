/* PDF export without a remote service. All sheet graphics are rendered at 300 dpi. */
'use strict';
(function(){
  const FONT='"Agency FB","Sable Condensed","Arial Narrow",sans-serif';
  const encoder=typeof TextEncoder!=='undefined'?new TextEncoder():null;
  const ascii=s=>encoder.encode(s);
  function pdfBytes(images,mmWidth,mmHeight){
    // A JPEG image per page in a conventional PDF 1.4 with true A4 MediaBox dimensions.
    const W=(mmWidth*72/25.4).toFixed(4),H=(mmHeight*72/25.4).toFixed(4);
    const chunks=[],offsets=[0];let cursor=0;
    const push=value=>{const x=typeof value==='string'?ascii(value):value;chunks.push(x);cursor+=x.byteLength;};
    const obj=(n,body)=>{offsets[n]=cursor;push(n+' 0 obj\n');for(const part of body)push(part);push('\nendobj\n');};
    push('%PDF-1.4\n');push(Uint8Array.from([37,226,227,207,211,10]));
    obj(1,['<< /Type /Catalog /Pages 2 0 R >>']);
    const kids=images.map((_,i)=>(5+i*3)+' 0 R').join(' ');
    obj(2,['<< /Type /Pages /Count '+images.length+' /Kids [ '+kids+' ] >>']);
    for(let i=0;i<images.length;i++){
      const img=images[i],imageId=3+i*3,contentId=4+i*3,pageId=5+i*3;
      obj(imageId,['<< /Type /XObject /Subtype /Image /Width '+img.width+' /Height '+img.height+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+img.bytes.byteLength+' >>\nstream\n',img.bytes,'\nendstream']);
      const contents='q\n'+W+' 0 0 '+H+' 0 0 cm\n/Im0 Do\nQ\n';
      obj(contentId,['<< /Length '+ascii(contents).byteLength+' >>\nstream\n',contents,'endstream']);
      obj(pageId,['<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+W+' '+H+'] /Resources << /XObject << /Im0 '+imageId+' 0 R >> >> /Contents '+contentId+' 0 R >>']);
    }
    const startxref=cursor;push('xref\n0 '+offsets.length+'\n0000000000 65535 f \n');
    for(let i=1;i<offsets.length;i++)push(String(offsets[i]).padStart(10,'0')+' 00000 n \n');
    push('trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+startxref+'\n%%EOF\n');
    const blob=new Uint8Array(cursor);let p=0;for(const chunk of chunks){blob.set(chunk,p);p+=chunk.length;}return blob;
  }
  function fit(ctx,value,size,min,maxWidth){
    let s=size;ctx.font='700 '+s+'px '+FONT;
    while(ctx.measureText(value).width>maxWidth&&s>min){s-=1;ctx.font='700 '+s+'px '+FONT;}
    return s;
  }
  function drawText(ctx,value,x,y,size,color,maxWidth,min=12){
    const fontSize=fit(ctx,value,size,min,maxWidth);ctx.fillStyle=color;ctx.textBaseline='middle';ctx.textAlign='center';ctx.fillText(value,x,y,maxWidth);return fontSize;
  }
  function splitTwo(ctx,value,size,maxWidth){
    ctx.font='700 '+size+'px '+FONT;if(ctx.measureText(value).width<=maxWidth)return [value];
    const words=value.split(/\s+/);let best=null;
    for(let i=1;i<words.length;i++){const a=words.slice(0,i).join(' '),b=words.slice(i).join(' ');const width=Math.max(ctx.measureText(a).width,ctx.measureText(b).width);if(!best||width<best.width)best={lines:[a,b],width};}
    return best?best.lines:[value];
  }
  function drawTicket(ctx,img,label,x,y,w,h,format,productImage=null){
    if(!format.hasContent(label))return;
    ctx.save();ctx.translate(x,y);ctx.scale(w/626,h/358);const style=globalThis.SableLabelStyle,colors=style?.colors(label.colors)||{};ctx.drawImage(style?style.template(ctx,img,colors):img,0,0,626,358);
    const ink=colors.text||'#111111',priceInk=colors.price||'#ff0000';
    // The white ticket text area excludes the pharmacy's vertical signature.
    const withPhoto=label.type==='price'&&!!productImage,cx=withPhoto?339:277,contentWidth=withPhoto?214:337;
    if(withPhoto){if(style)style.drawProduct(ctx,productImage,label.imageTransform);else{const iw=productImage.naturalWidth||productImage.width,ih=productImage.naturalHeight||productImage.height;if(iw&&ih){const zoom=Math.min(113/iw,160/ih);ctx.drawImage(productImage,108+(113-iw*zoom)/2,100+(160-ih*zoom)/2,iw*zoom,ih*zoom);}}}
    if(label.type==='banner'){
      const banner=(label.name.trim()||'DESTOCKAGE').toLocaleUpperCase('fr-FR');
      drawText(ctx,banner,cx,179,73,priceInk,contentWidth,24);
    }else{
      const {brand,product}=format.labelHeadings?.(label)||{brand:(label.brand.trim()||label.name.trim()||'MARQUE').toLocaleUpperCase('fr-FR'),product:label.brand.trim()?label.name.trim():''};
      const price=format.normalizePrice(label.price)||'—',old=format.normalizePrice(label.old);
      const lines=product?splitTwo(ctx,product,29,contentWidth):[];
      const brandY=lines.length===2?123:lines.length?131:143;
      drawText(ctx,brand,cx,brandY,withPhoto?45:55,ink,contentWidth,21);
      if(lines.length===1)drawText(ctx,lines[0],cx,174,29,ink,contentWidth,15);
      if(lines.length===2){drawText(ctx,lines[0],cx,158,24,ink,contentWidth,12);drawText(ctx,lines[1],cx,184,24,ink,contentWidth,12);}
      if(!old)drawText(ctx,price,cx,lines.length?230:216,withPhoto?58:64,priceInk,contentWidth,25);
      else {
        const arrow='→';let s=45;const textWidths=()=>{ctx.font='700 '+s+'px '+FONT;let a=ctx.measureText(old).width,b=ctx.measureText(price).width;ctx.font='700 '+s+'px Arial';let ar=ctx.measureText(arrow).width;return [a,b,ar];};
        let [a,b,ar]=textWidths(),gap=9;while(a+b+ar+gap*2>contentWidth&&s>23){s--;[a,b,ar]=textWidths();}
        const total=a+b+ar+gap*2, left=cx-total/2,py=230;
        drawText(ctx,old,left+a/2,py,s,ink,a+1,s);
        ctx.strokeStyle=priceInk;ctx.lineWidth=4;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(left-1,py+s*.23);ctx.lineTo(left+a+1,py-s*.24);ctx.stroke();
        ctx.font='700 '+s+'px Arial';ctx.fillStyle=ink;ctx.textAlign='center';ctx.fillText(arrow,left+a+gap+ar/2,py);
        drawText(ctx,price,left+a+gap+ar+gap+b/2,py,s,priceInk,b+1,s);
      }
    }
    if(withPhoto&&label.photoCredit){const credit=String(label.photoCredit),size=fit(ctx,credit,12,8,595);ctx.font='700 '+size+'px '+FONT;ctx.textAlign='left';ctx.textBaseline='bottom';ctx.fillStyle=colors.text||'#151515';ctx.fillText(credit,15,307,595);}
    const note=format.displayNote(label);
    const unit=format.unitPrices?.(label);
    if(note){
      const size=fit(ctx,note,14,9,595);ctx.font='700 '+size+'px '+FONT;
      ctx.textAlign='left';ctx.textBaseline='bottom';ctx.fillStyle=colors.text||'#151515';
      ctx.fillText(note,15,unit?326:344,595);
    }
    if(unit){
      const prefix='Soit ',between=unit.old?' au lieu de ':'',current=unit.current,previous=unit.old||'';
      const line=prefix+current+between+previous;
      const size=fit(ctx,line,18,10,595);
      ctx.font='700 '+size+'px '+FONT;ctx.textBaseline='middle';ctx.textAlign='left';ctx.fillStyle=colors.text||'#151515';
      const y=341,first=prefix+current+between;
      ctx.fillText(first,15,y);
      if(previous){
        const left=15+ctx.measureText(first).width,oldWidth=ctx.measureText(previous).width;
        ctx.fillText(previous,left,y);
        ctx.strokeStyle=colors.price||'#e00000';ctx.lineWidth=Math.max(1.5,size*.13);ctx.lineCap='round';
        ctx.beginPath();ctx.moveTo(left-1,y+size*.22);ctx.lineTo(left+oldWidth+1,y-size*.18);ctx.stroke();
      }
    }
    ctx.restore();
  }
  let templatePromise;
  async function loadTemplate(){
    const css=getComputedStyle(document.documentElement).getPropertyValue('--ticket-background').trim();
    const url=css.match(/^url\(["']?(.*?)["']?\)$/)?.[1];
    if(!url)throw new Error('Modèle du PowerPoint introuvable.');
    if(!templatePromise){const img=new Image();img.src=url;templatePromise=img.decode().then(()=>img).catch(e=>{templatePromise=null;throw e;});}return templatePromise;
  }
  async function* labelPages(labels,spec,format,dpi=300){
    await document.fonts?.ready;
    try{await document.fonts?.load('700 48px "Sable Condensed"');}catch{}
    const img=await loadTemplate(),count=Math.max(1,Math.ceil(labels.length/6));
    const scale=dpi/25.4,pageW=Math.round(spec.width*scale),pageH=Math.round(spec.height*scale);
    const margin=5,gap=2,cellW=(spec.width-margin*2-gap*(spec.cols-1))/spec.cols,cellH=(spec.height-margin*2-gap*(spec.rows-1))/spec.rows;
    const ratio=626/358,labelW=Math.min(cellW,cellH*ratio),labelH=labelW/ratio;
    for(let page=0;page<count;page++){
      const canvas=document.createElement('canvas');canvas.width=pageW;canvas.height=pageH;
      const ctx=canvas.getContext('2d',{alpha:false});ctx.fillStyle='#ffffff';ctx.fillRect(0,0,pageW,pageH);ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
      for(let i=0;i<6;i++){const row=Math.floor(i/spec.cols),col=i%spec.cols,label=labels[page*6+i];
        const x=(margin+col*(cellW+gap)+(cellW-labelW)/2)*scale,y=(margin+row*(cellH+gap)+(cellH-labelH)/2)*scale;
        const productImage=label?.type==='price'&&label.mediaId?await format.imageFor(label.mediaId):null;
        drawTicket(ctx,img,label,x,y,labelW*scale,labelH*scale,format,productImage);
      }
      yield canvas;
    }
  }
  async function renderLabelPages(labels,spec,format){const pages=[];for await(const canvas of labelPages(labels,spec,format,180))pages.push(canvas);return pages;}
  async function downloadLabelPDF(labels,spec,format){
    const images=[];
    for await(const canvas of labelPages(labels,spec,format)){
      const blob=await new Promise((resolve,reject)=>canvas.toBlob(x=>x?resolve(x):reject(new Error('Rendu PDF impossible')),'image/jpeg',.98));
      images.push({bytes:new Uint8Array(await blob.arrayBuffer()),width:canvas.width,height:canvas.height});canvas.width=canvas.height=1;
    }
    const bytes=pdfBytes(images,spec.width,spec.height),url=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));
    const a=document.createElement('a');a.href=url;a.download='etiquettes-jaunes-'+new Date().toISOString().slice(0,10)+'.pdf';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
  }
  if(typeof module!=='undefined'&&module.exports)module.exports={pdfBytes,drawTicket};
  if(typeof globalThis!=='undefined'){globalThis.downloadLabelPDF=downloadLabelPDF;globalThis.sableNoirPdfBytes=pdfBytes;globalThis.sableNoirDrawTicket=drawTicket;globalThis.sableNoirLoadTemplate=loadTemplate;globalThis.sableNoirRenderLabelPages=renderLabelPages;}
})();

