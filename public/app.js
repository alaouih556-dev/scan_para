'use strict';
const $=id=>document.getElementById(id);
const KEY='parastock-inventory-v1';
let products=[];
try{const stored=JSON.parse(localStorage.getItem(KEY)||'[]');if(Array.isArray(stored))products=stored.filter(p=>p&&typeof p.code==='string'&&typeof p.name==='string'&&Number.isInteger(p.qty)&&p.qty>0)}catch{}
let searchAccess='';try{searchAccess=sessionStorage.getItem('parastock-search-access')||''}catch{}
let busy=false,editing=null,controls=null,stream=null,session=0,active=false,lastSeen='',lastSeenAt=0,lastAdded='',nativeTimer=null;
const msg=s=>$('message').textContent=s;
function save(){try{localStorage.setItem(KEY,JSON.stringify(products))}catch{msg('Attention : sauvegarde impossible. Exportez votre inventaire.')}render()}
function el(tag,txt,cls){const node=document.createElement(tag);if(txt!=null)node.textContent=txt;if(cls)node.className=cls;return node}
function action(label,fn,cls='secondary',title=label){const b=el('button',label,cls);b.type='button';b.title=title;b.setAttribute('aria-label',title);b.onclick=fn;return b}
function render(){
  $('refs').textContent=products.length;
  $('units').textContent=products.reduce((a,p)=>a+p.qty,0);
  $('listCount').textContent=products.length+' référence(s) enregistrée(s)';
  $('export').disabled=!products.length;
  const q=$('search').value.trim().toLowerCase(),list=$('list');
  list.replaceChildren();
  const matches=products.filter(p=>[p.code,p.name,p.brand].some(v=>String(v||'').toLowerCase().includes(q))).slice().reverse();
  if(!matches.length){const empty=el('div',null,'empty');empty.append(el('div','▥','symbol'),el('b',q?'Aucun résultat':'Votre inventaire est vide'),el('span',q?'Essayez un autre terme.':'Scannez votre premier produit pour commencer.'));list.append(empty);return}
  for(const p of matches){const row=el('div',null,'item'),detail=el('div',null,'details'),buttons=el('div',null,'actions');detail.append(el('b',p.name),el('small',[p.brand,p.code].filter(Boolean).join(' · ')));buttons.append(action('−',()=>change(p.code,-1),'secondary','Diminuer la quantité'),el('b',String(p.qty)),action('+',()=>change(p.code,1),'secondary','Augmenter la quantité'),action('✎',()=>openEditor(p.code,p,'edit'),'secondary','Modifier le produit'),action('×',()=>{if(confirm('Supprimer « '+p.name+' » de l’inventaire ?')){products=products.filter(x=>x.code!==p.code);save()}},'iconBtn delete','Supprimer le produit'));row.append(el('div',(p.name[0]||'P').toUpperCase(),'productIcon'),detail,buttons);list.append(row)}
}
function change(code,n){const p=products.find(x=>x.code===code);if(!p)return;if(p.qty+n<1){msg('Utilisez Supprimer pour retirer complètement ce produit.');return}p.qty=Math.min(999999,p.qty+n);lastAdded=code;$('repeat').disabled=false;save();msg(p.name+' · '+p.qty+' unité(s)')}
function openEditor(code,product,mode='new',hint=''){editing={code,mode,source:product?.source||'Manuel'};$('editTitle').textContent=mode==='edit'?'Modifier le produit':'Nouveau produit';$('editHint').textContent=hint;$('editCode').value=code;$('editName').value=product?.name||'';$('editBrand').value=product?.brand||'';$('editQty').value=product?.qty||1;$('webFallback').hidden=mode==='edit';$('webResults').replaceChildren();$('webStatus').textContent='';$('manualWeb').href='https://www.google.com/search?q='+encodeURIComponent('"'+code+'" parapharmacie');$('editor').showModal();$('editName').focus();if(mode==='new'&&searchAccess)searchWeb(false)}
function accept(code,product,qty=1){products.push({code,name:product.name,brand:product.brand||'',qty,source:product.source||'Manuel'});lastAdded=code;$('repeat').disabled=false;save();msg(product.name+' · '+qty+' unité(s) ajoutée(s)')}
async function processCode(raw){const code=String(raw).trim();if(busy||$('editor').open)return;if(!/^[0-9]{8,14}$/.test(code)){msg('Saisissez un code numérique de 8 à 14 chiffres.');return}
  $('code').value='';
  const existing=products.find(x=>x.code===code);if(existing){change(code,1);return}
  busy=true;$('lookupBtn').disabled=true;msg('Recherche du produit '+code+'…');
  try{
    if(!navigator.onLine)throw Error('offline');
    const r=await fetch('/api/lookup?code='+encodeURIComponent(code),{signal:AbortSignal.timeout(22000)});if(!r.ok)throw Error('lookup');
    const data=await r.json();
    if(data.status==='found'&&data.product?.name){accept(code,data.product);msg(data.product.name+' · +1 ('+data.product.source+')')}
    else openEditor(code,null,'new',data.status==='unavailable'?'Recherche incomplète ou service indisponible. Saisissez le nom pour continuer.':'Produit non trouvé. Saisissez son nom une seule fois.');
  }catch{openEditor(code,null,'new','Recherche indisponible. Vous pouvez continuer manuellement.')}
  finally{busy=false;$('lookupBtn').disabled=false;if($('editor').open)msg('Enregistrez le produit pour poursuivre le comptage.');else $('code').focus()}
}
$('lookupForm').onsubmit=e=>{e.preventDefault();processCode($('code').value)};
$('editForm').onsubmit=e=>{e.preventDefault();if(!editing)return;const name=$('editName').value.trim(),brand=$('editBrand').value.trim(),qty=Number($('editQty').value);if(!name||!Number.isInteger(qty)||qty<1||qty>999999)return;const {code,mode,source}=editing;$('editor').close();editing=null;if(mode==='edit'){const p=products.find(x=>x.code===code);if(p){Object.assign(p,{name,brand,qty});save();msg('Produit modifié.')}}else accept(code,{name,brand,source},qty);$('code').focus()};
async function searchWeb(interactive=true){
  if(!editing||editing.mode!=='new')return;
  const target=editing,btn=$('autoWeb');btn.disabled=true;
  $('webStatus').textContent='Recherche par code-barres sur le web…';
  $('webResults').replaceChildren();
  try{
    let response=await fetch('/api/web-search?code='+encodeURIComponent(target.code),{headers:{'X-Search-Code':searchAccess},signal:AbortSignal.timeout(14000)});
    if(response.status===401&&interactive){
      const code=prompt('Code d’accès recherche web (fourni par l’administrateur) :');
      if(!code){if(editing===target)$('webStatus').textContent='Recherche non activée. Utilisez Google ou la saisie manuelle.';return}
      searchAccess=code;response=await fetch('/api/web-search?code='+encodeURIComponent(target.code),{headers:{'X-Search-Code':searchAccess},signal:AbortSignal.timeout(14000)});
      if(response.ok){try{sessionStorage.setItem('parastock-search-access',searchAccess)}catch{}}
    }
    if(editing!==target)return;
    if(response.status===401){searchAccess='';try{sessionStorage.removeItem('parastock-search-access')}catch{}$('webStatus').textContent='Code d’accès requis ou incorrect. Cliquez sur Suggestions web.';return}
    if(!response.ok)throw Error('web');
    const result=await response.json();if(editing!==target)return;
    if(result.status==='disabled'){$('webStatus').textContent='Recherche automatique non configurée. Utilisez le lien Google gratuitement.';return}
    if(result.status!=='suggestions'||!result.candidates?.length){$('webStatus').textContent='Aucune suggestion vérifiable ou service indisponible. Saisie manuelle possible.';return}
    $('webStatus').textContent='Le code figure dans ces résultats. Vérifiez sur l’emballage avant de choisir.';
    for(const c of result.candidates){
      const row=el('div',null,'webChoice'),link=el('a','Voir la source : '+c.source);link.href=c.url;link.target='_blank';link.rel='noopener noreferrer';
      const choose=action('Utiliser ce titre',()=>{if(editing!==target)return;$('editName').value=c.title;editing.source='Web : '+c.source+' — '+c.url;$('editName').focus();$('webStatus').textContent='Corrigez le titre si nécessaire, puis enregistrez.'});
      row.append(el('b',c.title),link,choose);$('webResults').append(row)
    }
  }catch{if(editing===target)$('webStatus').textContent='Recherche web indisponible. Utilisez Google ou saisissez le nom.'}
  finally{btn.disabled=false}
}
$('autoWeb').onclick=()=>searchWeb(true);
$('cancel').onclick=()=>$('editor').close();$('editor').addEventListener('close',()=>{editing=null;$('code').focus()});
$('search').oninput=render;
$('repeat').onclick=()=>{if(lastAdded)change(lastAdded,1)};
function seen(raw){const code=String(raw||'');if(!/^[0-9]{8,14}$/.test(code))return;const now=Date.now(),same=lastSeen===code&&now-lastSeenAt<1800;lastSeen=code;lastSeenAt=now;if(same||busy||$('editor').open)return;$('cameraStatus').textContent='Code détecté : '+code+' — écartez le produit avant de rescanner.';processCode(code)}
function loadZXing(){if(window.ZXingBrowser)return Promise.resolve();return new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='/vendor/zxing.js';s.onload=resolve;s.onerror=()=>{s.remove();const cdn=document.createElement('script');cdn.src='https://cdn.jsdelivr.net/npm/@zxing/browser@0.1.5/umd/zxing-browser.min.js';cdn.onload=resolve;cdn.onerror=reject;document.head.append(cdn)};document.head.append(s)})}
async function startCamera(){
  if(active)return;const token=++session;active=true;$('cameraPanel').hidden=false;$('cameraBtn').disabled=true;$('cameraStatus').textContent='Ouverture de la caméra…';
  if(!navigator.mediaDevices?.getUserMedia){$('cameraStatus').textContent='Caméra indisponible : ouvrez via HTTPS ou localhost. Vous pouvez saisir le code.';active=false;$('cameraBtn').disabled=false;return}
  try{
    if('BarcodeDetector' in window){const supported=await BarcodeDetector.getSupportedFormats();const formats=['ean_13','ean_8','upc_a','upc_e','code_128','itf'].filter(f=>supported.includes(f));if(formats.includes('ean_13')){
      const detector=new BarcodeDetector({formats});const media=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});if(token!==session){media.getTracks().forEach(t=>t.stop());return}stream=media;$('video').srcObject=stream;await $('video').play();
      const tick=async()=>{if(token!==session)return;try{const found=await detector.detect($('video'));if(found.length)seen(found[0].rawValue)}catch{}if(token===session)nativeTimer=setTimeout(tick,180)};tick();$('cameraStatus').textContent='Placez le code-barres au centre.';return
    }}
    await loadZXing();if(token!==session)return;const reader=new ZXingBrowser.BrowserMultiFormatReader();const c=await reader.decodeFromConstraints({video:{facingMode:{ideal:'environment'}},audio:false},$('video'),result=>{if(token===session&&result)seen(result.getText())});if(token!==session){c.stop();return}controls=c;$('cameraStatus').textContent='Placez le code-barres au centre.';
  }catch(e){if(token!==session)return;stopCamera(false);$('cameraStatus').textContent='Caméra inaccessible : autorisez-la ou installez ZXing (npm install). Vous pouvez saisir le code.'}
}
function stopCamera(hide=true){session++;active=false;clearTimeout(nativeTimer);controls?.stop();controls=null;stream?.getTracks().forEach(t=>t.stop());stream=null;$('video').srcObject=null;$('cameraBtn').disabled=false;if(hide)$('cameraPanel').hidden=true;lastSeen=''}
$('cameraBtn').onclick=startCamera;$('stopCam').onclick=()=>stopCamera();
window.addEventListener('pagehide',()=>stopCamera());
function quote(val){let s=String(val??'');if(/^[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'}
$('export').onclick=()=>{const lines=[['code_barres','nom','marque','quantite','source'],...products.map(p=>[p.code,p.name,p.brand,p.qty,p.source])].map(r=>r.map(quote).join(';'));const blob=new Blob(['\uFEFF'+lines.join('\r\n')],{type:'text/csv;charset=utf-8'}),a=el('a');a.href=URL.createObjectURL(blob);a.download='inventaire-para-'+new Date().toISOString().slice(0,10)+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)};
function connection(){$('connection').textContent=navigator.onLine?'● En ligne':'● Hors ligne'}
window.addEventListener('online',connection);window.addEventListener('offline',connection);connection();render();
if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{});
