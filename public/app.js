import {known,demoCodes,validGTIN} from './catalog.js';
const $=id=>document.getElementById(id);
const KEY='parastock-inventory-v1';
let products=[];
try{const stored=JSON.parse(localStorage.getItem(KEY)||'[]');if(Array.isArray(stored))products=stored.filter(p=>p&&typeof p.code==='string'&&typeof p.name==='string'&&Number.isInteger(p.qty)&&p.qty>0)}catch{}
let audioCtx=null;
let busy=false,editing=null,controls=null,stream=null,session=0,active=false,lastSeen='',lastSeenAt=0,lastAdded='',nativeTimer=null;
// Fix previous inventory entries without deleting counts; conflicts stay marked.
for(const p of products){
 if(demoCodes.has(p.code)){p.name='Code de démonstration — à vérifier';p.brand='';p.review=true;p.source='Code test';}
 else if(known[p.code]&&!p.userVerified){const k=known[p.code];Object.assign(p,{name:k.name,brand:k.brand,source:k.source,review:!!k.review});}
}
function enableAudio(){try{const AC=window.AudioContext||window.webkitAudioContext;if(AC){audioCtx??=new AC();if(audioCtx.state==='suspended')audioCtx.resume().catch(()=>{})}}catch{}}
function beep(){try{if(audioCtx?.state==='running'){const o=audioCtx.createOscillator(),g=audioCtx.createGain();o.type='sine';o.frequency.value=1250;g.gain.setValueAtTime(.20,audioCtx.currentTime);g.gain.exponentialRampToValueAtTime(.001,audioCtx.currentTime+.14);o.connect(g).connect(audioCtx.destination);o.start();o.stop(audioCtx.currentTime+.15)}navigator.vibrate?.(60)}catch{}}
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
  for(const p of matches){const row=el('div',null,'item'),detail=el('div',null,'details'),buttons=el('div',null,'actions');detail.append(el('b',p.name),el('small',[p.brand,p.code].filter(Boolean).join(' · ')));if(p.review)detail.append(el('small','À vérifier sur l’emballage','reviewFlag'));buttons.append(action('−',()=>change(p.code,-1),'secondary','Diminuer la quantité'),el('b',String(p.qty)),action('+',()=>change(p.code,1),'secondary','Augmenter la quantité'),action('✎',()=>openEditor(p.code,p,'edit'),'secondary','Modifier le produit'),action('×',()=>{if(confirm('Supprimer « '+p.name+' » de l’inventaire ?')){products=products.filter(x=>x.code!==p.code);save()}},'iconBtn delete','Supprimer le produit'));row.append(el('div',(p.name[0]||'P').toUpperCase(),'productIcon'),detail,buttons);list.append(row)}
}
function change(code,n){const p=products.find(x=>x.code===code);if(!p)return;if(demoCodes.has(code)||p.review){msg('Référence à vérifier : corrigez la fiche avant de compter.');return}if(p.qty+n<1){msg('Utilisez Supprimer pour retirer complètement ce produit.');return}p.qty=Math.min(999999,p.qty+n);lastAdded=code;$('repeat').disabled=false;save();msg(p.name+' · '+p.qty+' unité(s)')}
function openEditor(code,product,mode='new',hint=''){editing={code,mode,source:product?.source||'Manuel'};$('editTitle').textContent=mode==='edit'?'Modifier le produit':'Nouveau produit';$('editHint').textContent=hint;$('editCode').value=code;$('editName').value=product?.name||'';$('editBrand').value=product?.brand||'';$('editQty').value=product?.qty||1;$('editor').showModal();$('editName').focus()}
function accept(code,product,qty=1){products.push({code,name:product.name,brand:product.brand||'',qty,source:product.source||'Manuel',userVerified:!!product.userVerified});lastAdded=code;$('repeat').disabled=false;save();msg(product.name+' · '+qty+' unité(s) ajoutée(s)')}
async function processCode(raw){const code=String(raw).trim();if(busy||$('editor').open)return;if(!validGTIN(code)){msg('Code EAN/UPC invalide. Vérifiez les chiffres.');return}if(demoCodes.has(code)){msg('Code de démonstration : non ajouté. Vérifiez le vrai code sur l’emballage.');return}
  $('code').value='';
  const existing=products.find(x=>x.code===code);if(existing){if(existing.review){openEditor(code,{...existing,qty:existing.qty+1},'edit','Vérifiez l’identité sur l’emballage avant de confirmer.');return}change(code,1);return}
  busy=true;$('lookupBtn').disabled=true;msg('Recherche du produit '+code+'…');
  try{
    if(!navigator.onLine)throw Error('offline');
    const r=await fetch('/api/lookup?code='+encodeURIComponent(code),{signal:AbortSignal.timeout(22000)});if(!r.ok)throw Error('lookup');
    const data=await r.json();
    if(data.status==='found'&&data.product?.name){accept(code,data.product);msg(data.product.name+' · +1')}
    else if(data.status==='demo'){msg('Code de démonstration : non ajouté.')}
    else if(data.status==='review'){openEditor(code,data.product,'new',data.reason||'Vérifiez le nom sur l’emballage.')}
    else openEditor(code,null,'new',data.status==='unavailable'?'Recherche incomplète ou service indisponible. Saisissez le nom pour continuer.':'Produit non trouvé. Saisissez son nom une seule fois.');
  }catch{openEditor(code,null,'new','Recherche indisponible. Vous pouvez continuer manuellement.')}
  finally{busy=false;$('lookupBtn').disabled=false;if($('editor').open)msg('Enregistrez le produit pour poursuivre le comptage.');else if(!active)$('code').focus()}
}
$('lookupForm').onsubmit=e=>{e.preventDefault();const code=$('code').value.trim();enableAudio();if(validGTIN(code)&&!demoCodes.has(code)&&!busy)beep();processCode(code)};
$('editForm').onsubmit=e=>{e.preventDefault();if(!editing)return;const name=$('editName').value.trim(),brand=$('editBrand').value.trim(),qty=Number($('editQty').value);if(!name||!Number.isInteger(qty)||qty<1||qty>999999)return;const {code,mode,source}=editing;$('editor').close();editing=null;if(mode==='edit'){const p=products.find(x=>x.code===code);if(p){if(demoCodes.has(code)){msg('Supprimez ce code test et scannez le vrai code.');return}Object.assign(p,{name,brand,qty,review:false,userVerified:true});save();msg('Produit modifié.')}}else accept(code,{name,brand,source,userVerified:true},qty);$('code').focus()};
$('cancel').onclick=()=>$('editor').close();$('editor').addEventListener('close',()=>{editing=null;$('code').focus()});
$('search').oninput=render;
$('repeat').onclick=()=>{if(lastAdded){enableAudio();const p=products.find(x=>x.code===lastAdded);if(p&&!p.review&&!demoCodes.has(p.code)){change(lastAdded,1);beep()}}};
function seen(raw){const code=String(raw||'');if(!validGTIN(code)||busy||$('editor').open||code===lastSeen)return;lastSeen=code;if(!demoCodes.has(code))beep();$('cameraStatus').textContent='Code détecté : '+code+' — utilisez +1 pour une autre unité identique.';processCode(code)}
function loadZXing(){if(window.ZXingBrowser)return Promise.resolve();return new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='/vendor/zxing.js';s.onload=resolve;s.onerror=()=>{s.remove();const cdn=document.createElement('script');cdn.src='https://cdn.jsdelivr.net/npm/@zxing/browser@0.1.5/umd/zxing-browser.min.js';cdn.onload=resolve;cdn.onerror=reject;document.head.append(cdn)};document.head.append(s)})}
async function startCamera(){
  if(active)return;enableAudio();const token=++session;active=true;$('cameraPanel').hidden=false;$('cameraBtn').disabled=true;$('cameraStatus').textContent='Ouverture de la caméra…';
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
$('export').onclick=()=>{const lines=[['code_barres','nom','marque','quantite','source','statut'],...products.map(p=>[p.code,p.name,p.brand,p.qty,p.source,p.review?'À vérifier':'Enregistré'])].map(r=>r.map(quote).join(';'));const blob=new Blob(['\uFEFF'+lines.join('\r\n')],{type:'text/csv;charset=utf-8'}),a=el('a');a.href=URL.createObjectURL(blob);a.download='inventaire-para-'+new Date().toISOString().slice(0,10)+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)};
function connection(){$('connection').textContent=navigator.onLine?'● En ligne':'● Hors ligne'}
window.addEventListener('online',connection);window.addEventListener('offline',connection);connection();save();
if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{});
