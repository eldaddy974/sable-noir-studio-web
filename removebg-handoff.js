/* Manual handoff to RemoveBG.net. No automated requests to the website. */
(function(root){
'use strict';
function node(tag,text,cls){const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n;}
function mount(host,{getBlob,title='photo',onImport}){
 const wrap=node('details',null,'adobe-handoff'),summary=node('summary','Détourer avec RemoveBG.net');
 const desc=node('p','Téléchargez la source, ouvrez RemoveBG.net, puis importez ici le PNG transparent obtenu. Le site s’ouvre dans un nouvel onglet. Vous choisissez la photo à lui envoyer.','helper');
 const actions=node('div',null,'adobe-handoff-actions'),download=node('button','1 · Télécharger la photo source','btn secondary');
 download.type='button';
 const link=node('a','2 · Ouvrir RemoveBG.net','btn secondary');link.href='https://removebg.net/';link.target='_blank';link.rel='noopener noreferrer';
 const label=node('label','3 · Importer le PNG détouré','adobe-handoff-import'),input=node('input');input.type='file';input.accept='image/png,.png';label.append(input);
 const shadowLabel=node('label',null,'removebg-shadow-option'),shadow=node('input');shadow.type='checkbox';shadow.checked=true;
 shadowLabel.append(shadow,document.createTextNode(' Ajouter une ombre portée au PNG'));
 const shadowHelp=node('p','Décochez cette option si le fichier contient déjà une ombre.','helper');
 const status=node('p',null,'helper');status.setAttribute('role','status');
 const terms=node('a','Conditions d’utilisation de RemoveBG.net');terms.href='https://removebg.net/terms-of-use';terms.target='_blank';terms.rel='noopener noreferrer';
 const notice=node('p','Pour un usage professionnel, vérifiez les conditions du site.','helper');notice.append(document.createTextNode(' '),terms);
 actions.append(download,link,label);wrap.append(summary,desc,notice,actions,shadowLabel,shadowHelp,status);host.append(wrap);
 download.onclick=async()=>{
  download.disabled=true;let url;
  try{
   const blob=await getBlob();if(!blob)throw Error('Photo source indisponible.');
   url=URL.createObjectURL(blob);const a=node('a');a.href=url;
   a.download=root.SableAdobeHandoff.filename(title,blob.type);document.body.append(a);a.click();a.remove();
   status.textContent='Photo téléchargée. Ouvrez RemoveBG.net et choisissez ce fichier.';
  }catch(e){status.textContent=e.message||'Téléchargement impossible.';}
  finally{download.disabled=false;if(url)setTimeout(()=>URL.revokeObjectURL(url),60000);}
 };
 input.onchange=async()=>{
  const file=input.files?.[0];input.value='';if(!file)return;
  input.disabled=true;status.textContent='Vérification du PNG…';
  try{
   let result=await root.SableAdobeHandoff.inspectPng(file);
   if(shadow.checked){
    status.textContent='Ajout de l’ombre portée…';
    if(!root.SablePackshot?.addProjectedShadow)throw Error('Ajout de l’ombre indisponible. Actualisez le Studio.');
    result=await root.SablePackshot.addProjectedShadow(result.blob);
   }
   await onImport(result);status.textContent=result.shadowAdded?'PNG ajouté avec son ombre portée.':'PNG ajouté.';
  }catch(e){status.textContent=(e.message||'Import impossible.').replaceAll('Adobe','RemoveBG.net');}
  finally{input.disabled=false;}
 };
 return wrap;
}
root.SableRemoveBgHandoff={mount};
})(globalThis);
