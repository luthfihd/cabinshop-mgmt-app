/* No Google credentials or business data are bundled in the PWA. */
let syncMode='checking',syncRevision=null,lastCloud=null,pendingBackup=null,syncEpoch=0,syncRefreshing=false,syncSaving=false,syncCheckedAt=0,syncRefreshFailed=false;
function syncDescription(){return ({checking:'Memeriksa koneksi...',local:'Mode lokal · belum terhubung ke Google Sheets',cloud:syncRefreshFailed?'Google Sheets · pembaruan tertunda':'Google Sheets · tersinkron',locked:'Login untuk membuka data Google Sheets',error:'Sinkronisasi gagal · data belum dipastikan tersimpan'})[syncMode]||'Koneksi belum siap'}
function syncStatus(){
 const b=document.getElementById('syncMenuStatus'),r=document.getElementById('syncMenuRefresh'),out=document.getElementById('logoutButton');
 if(b)b.textContent=syncDescription().replace(/^Google Sheets · /,'');
 if(r){r.textContent=syncRefreshing?'Menyegarkan…':syncMode==='cloud'?'Segarkan':'Hubungkan';r.disabled=syncRefreshing||syncSaving;r.onclick=()=>syncMode==='cloud'?refreshCloud(true):bootSync()}
 if(out){out.disabled=syncMode!=='cloud';out.setAttribute('aria-disabled',String(syncMode!=='cloud'))}
}
function getCover(){let c=document.getElementById('syncCover');if(!c){c=document.createElement('div');c.className='sync-cover';c.id='syncCover';document.body.appendChild(c)}return c}
function cover(html){const c=getCover();c.classList.remove('loading');c.hidden=false;c.innerHTML='<div class="card"><img class="sync-logo" src="./icons/logo-horizontal.png" alt="CabinShop">'+html+'</div>';return c}
function showLoading(label){const c=getCover();c.classList.add('loading');c.hidden=false;c.innerHTML='<div class="brand-spinner" role="status" aria-live="polite"><span class="sr-only"></span></div>';c.querySelector('.sr-only').textContent=label}
function uncover(){let c=document.getElementById('syncCover');if(c){c.hidden=true;c.classList.remove('loading')}}
function requestLogout(){if(syncMode==='cloud'&&confirm('Keluar dari akun CabinShop?'))logoutSync()}
async function syncRequest(action,fields={}){let r=await fetch('./api/sync',{method:'POST',headers:{'Content-Type':'application/json'},credentials:'same-origin',cache:'no-store',body:JSON.stringify({action,schema:8,...fields})});let x=await r.json();if(!r.ok||!x.ok)throw Error(x.error||'Sinkronisasi gagal');return x}
function loginUI(msg='Masukkan kata sandi aplikasi.'){syncMode='locked';const c=cover('<p id="syncMsg"></p><form id="syncLogin"><label for="syncPassword">Kata sandi</label><input id="syncPassword" type="password" autocomplete="current-password" required maxlength="256"><button class="primary wide">Masuk</button></form><button class="secondary wide" id="retrySync">Periksa koneksi</button>');c.querySelector('#syncMsg').textContent=msg;c.querySelector('#retrySync').onclick=bootSync;c.querySelector('form').onsubmit=async e=>{e.preventDefault();let input=c.querySelector('input'),pass=input.value;input.value='';try{await syncRequest('login',{password:pass});await loadCloud()}catch(err){loginUI(err.message)}}}
function errorUI(msg){syncMode='error';let c=cover('<p id="syncMsg"></p><button class="primary wide" id="retrySync">Muat ulang dari Sheets</button>'+(pendingBackup?'<button class="secondary wide" id="backupSync">Unduh perubahan belum sinkron (JSON)</button>':''));c.querySelector('#syncMsg').textContent=msg;c.querySelector('#retrySync').onclick=bootSync;if(pendingBackup)c.querySelector('#backupSync').onclick=()=>{let url=URL.createObjectURL(new Blob([JSON.stringify(pendingBackup,null,2)],{type:'application/json'}));let a=document.createElement('a');a.href=url;a.download='cabinshop-perubahan-belum-sinkron.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}}
async function loadCloud(){syncEpoch++;showLoading('Mengambil data penjualan dan harga');let x=await syncRequest('read');if(x.db.schemaVersion!==8||!Array.isArray(x.db.audit)||x.db.tiers.join('|')!=='Normal|Reseller|Promo|Promo Reseller')throw Error('Database masih versi lama. Jalankan migrasi v8 dan deploy Apps Script.');db=x.db;syncRevision=x.revision;lastCloud=JSON.parse(JSON.stringify(db));syncMode='cloud';syncCheckedAt=Date.now();syncRefreshFailed=false;uncover();closeModal();render();syncStatus()}
async function bootSync(){syncEpoch++;showLoading('Memeriksa koneksi Google Sheets');let remembered=false;try{remembered=localStorage.getItem('cabinshop-cloud-enabled')==='yes'}catch{}try{const r=await fetch('./api/sync',{credentials:'same-origin',cache:'no-store'});if(!r.ok)throw Error('API tidak tersedia');const x=await r.json();if(!x.configured){if(x.partial||remembered){errorUI('Konfigurasi server belum lengkap. Data cloud tidak akan ditimpa data lokal.');return}syncMode='local';uncover();syncStatus();render();return}try{localStorage.setItem('cabinshop-cloud-enabled','yes')}catch{}if(x.authenticated)await loadCloud();else loginUI()}catch(err){if(remembered||syncMode==='cloud'){errorUI(err.message||'Tidak dapat menghubungi Sheets. Sambungkan internet dan coba lagi.');return}syncMode='local';uncover();syncStatus();render()}}
async function saveDatabase(operation){if(syncMode==='local'){if(operation){toast('Aksi transaksi membutuhkan Google Sheets v8.');db=JSON.parse(localStorage.getItem('ruangjual-v1')||'null')||emptyDatabase();closeModal();render();return false}if(db.tiers.join('|')!=='Normal|Reseller|Promo|Promo Reseller'){toast('Data lokal versi lama: hubungkan ke Sheets v8.');return false}try{localStorage.setItem('ruangjual-v1',JSON.stringify(db));return true}catch{toast('Penyimpanan browser tidak tersedia');return false}}if(syncMode!=='cloud'){toast('Koneksi belum siap');return false}syncEpoch++;syncSaving=true;const snapshot=JSON.parse(JSON.stringify(db));delete snapshot.audit;showLoading('Menyimpan ke Google Sheets');try{const x=await syncRequest('write',{db:snapshot,revision:syncRevision,operation});syncRevision=x.revision;db=x.db||snapshot;lastCloud=JSON.parse(JSON.stringify(db));pendingBackup=null;syncCheckedAt=Date.now();syncRefreshFailed=false;uncover();syncStatus();return true}catch(err){pendingBackup=snapshot;db=lastCloud;closeModal();render();errorUI(err.message+' Perubahan belum terkonfirmasi. Unduh cadangan bila perlu, lalu muat ulang.');return false}finally{syncSaving=false}}
async function logoutSync(){syncEpoch++;showLoading('Keluar akun');try{await syncRequest('logout');db=emptyDatabase();lastCloud=null;closeModal();render();loginUI()}catch(err){errorUI(err.message)}}


// Refresh master data from Sheets without interrupting a transaction or an open form.
// The server still checks the revision before every write.
function canRefreshCloud(){return syncMode==='cloud'&&!syncSaving&&!syncRefreshing&&!document.hidden&&!document.getElementById('modalBg')?.classList.contains('open')}
async function refreshCloud(manual=false){
 if(!canRefreshCloud()){if(manual)toast('Tutup formulir dulu sebelum menyegarkan data.');return}
 if(!manual&&Date.now()-syncCheckedAt<55000)return;
 syncRefreshing=true;const epoch=syncEpoch;syncCheckedAt=Date.now();if(manual)showLoading('Menyegarkan Google Sheets');syncStatus();
 try{
  const x=await syncRequest('read');
  if(x.db.schemaVersion!==8)throw Error('Database belum v8. Jalankan migrasi dan deploy Apps Script.');
  if(epoch!==syncEpoch||syncMode!=='cloud'||syncSaving||document.getElementById('modalBg')?.classList.contains('open'))return;
  if(x.revision!==syncRevision){db=x.db;syncRevision=x.revision;lastCloud=JSON.parse(JSON.stringify(db));render();if(!manual)toast('Data terbaru dari Google Sheets dimuat')}
  syncRefreshFailed=false;syncStatus();if(manual)toast('Google Sheets sudah diperbarui')
 }catch(err){if(epoch===syncEpoch&&syncMode==='cloud'){syncRefreshFailed=true;syncStatus();if(manual)toast(err.message||'Gagal memuat Sheets')}}
 finally{syncRefreshing=false;if(manual&&epoch===syncEpoch&&syncMode==='cloud')uncover();syncStatus()}
}
window.addEventListener('focus',()=>refreshCloud(false));
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshCloud(false)});
setInterval(()=>refreshCloud(false),60000);
