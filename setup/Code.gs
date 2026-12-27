// Bound or standalone Apps Script. Script Properties: SHEET_ID, BRIDGE_SECRET.
// Only signed server-to-server POST is accepted. No public GET or file access.
function doGet(){return reply_({ok:false,code:403})}
function reply_(value){return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON)}
function hex_(arr){return arr.map(b=>('0'+((b+256)%256).toString(16)).slice(-2)).join('')}
function hash_(s){return hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,s,Utilities.Charset.UTF_8))}
function eq_(a,b){if(typeof b!=='string'||a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0}
function doPost(e){
 let lock;
 try{
  const props=PropertiesService.getScriptProperties(),secret=props.getProperty('BRIDGE_SECRET'),id=props.getProperty('SHEET_ID');
  if(!secret||secret.length<32||!id||!e||!e.postData||e.postData.contents.length>2200000){console.warn('E01: Konfigurasi atau POST tidak valid');return reply_({ok:false,code:403})}
  const envelope=JSON.parse(e.postData.contents);if(typeof envelope.payload!=='string'||!eq_(hex_(Utilities.computeHmacSha256Signature(envelope.payload,secret,Utilities.Charset.UTF_8)),envelope.signature))return reply_({ok:false,code:403});
  const req=JSON.parse(envelope.payload);if(!Number.isFinite(req.at)||Math.abs(Date.now()-req.at)>120000||!/^[a-f0-9]{36}$/.test(req.nonce)||!['read','write'].includes(req.action))return reply_({ok:false,code:403});
  lock=LockService.getScriptLock();if(!lock.tryLock(15000))return reply_({ok:false,code:409});
  const cache=CacheService.getScriptCache();if(cache.get(req.nonce))return reply_({ok:false,code:403});cache.put(req.nonce,'used',180);
  const sheet=SpreadsheetApp.openById(id).getSheetByName('Database');if(!sheet)throw Error('missing schema');
  const old=read_(sheet), rev=hash_(JSON.stringify(old));
  if(req.action==='read')return reply_({ok:true,db:old,revision:rev});
  if(req.schema!==8)inputError_('Versi aplikasi lama. Tutup dan buka ulang PWA untuk v8.');
  if(req.revision!==rev)return reply_({ok:false,code:409});
  const db=req.db;validate_(db);assertV8Products_(db);assertFixedTiers_(db);
  validateOperation_(old,db,req.operation,req.nonce);
  validateMasterLinks_(db);
  // A second read narrows the race with people typing directly in Sheets.
  if(hash_(JSON.stringify(read_(sheet)))!==rev)return reply_({ok:false,code:409});
  writeMaster_(sheet,db);
  SpreadsheetApp.flush();
  const saved=read_(sheet);
  return reply_({ok:true,revision:hash_(JSON.stringify(saved)),db:saved});
 }catch(err){
  if(err&&err.name==='SheetInputError'){console.warn(err.message);return reply_({ok:false,code:422,message:err.message})}
  console.error('CabinShop bridge exception: '+(err&&err.name||'Error'));
  return reply_({ok:false,code:422})
 }finally{if(lock&&lock.hasLock())lock.releaseLock()}
}

function legacyRead_(sheet){
 if(sheet.getRange('A1').getValue()!=='Jenis'||sheet.getRange('N1').getValue()!=='Snapshot JSON')throw Error('schema');
 const db={products:[],tx:[]};let config=null;
 if(sheet.getLastRow()<2)throw Error('empty schema');
 const rows=sheet.getRange(2,1,sheet.getLastRow()-1,14).getValues();
 for(const r of rows){if(!r[0]&&!r[13])continue;if(typeof r[13]!=='string')throw Error('missing JSON');const x=JSON.parse(r[13]);if(r[0]==='produk')db.products.push(x);else if(r[0]==='transaksi')db.tx.push(x);else if(r[0]==='konfigurasi'&&!config)config=x;else throw Error('invalid row')}
 if(!config)throw Error('config missing');
 Object.assign(db,config);validate_(db);return db;
}
function validate_(db){
 const fail=()=>{throw Error('invalid data')}, str=(x,max=500)=>typeof x==='string'&&x.length<=max, num=x=>Number.isSafeInteger(x)&&x>=0&&x<=1000000000000, key=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(x), date=x=>str(x,10)&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&!isNaN(Date.parse(x)), arr=(x,max)=>Array.isArray(x)&&x.length<=max, obj=x=>x&&typeof x==='object'&&!Array.isArray(x), tier=x=>str(x,100)&&x.length>0&&!['__proto__','prototype','constructor'].includes(x);
 if(!obj(db)||!arr(db.products,5000)||!arr(db.tx,9500)||!arr(db.tiers,100)||!arr(db.resellers,1000)||!arr(db.promos,1000)||!num(db.counter)||!obj(db.settings)||!db.tiers.length||!['Retail','Normal'].includes(db.tiers[0])||!db.tiers.every(tier)||new Set(db.tiers).size!==db.tiers.length)fail();
 for(const k of ['brand','contact','address','bank'])if(!str(db.settings[k],2000))fail();
 const ids=new Set(), numbers=new Set();
 for(const p of db.products){if(!obj(p)||!key(p.id)||ids.has(p.id)||!str(p.name)||!str(p.sku)||!str(p.category)||!(p.brand==null||str(p.brand))||!(p.color==null||str(p.color,100))||!(p.size==null||str(p.size,100))||!num(p.cost)||!num(p.stock)||!obj(p.prices)||!num(p.prices[db.tiers[0]])||Object.keys(p.prices).some(k=>!tier(k)||!(p.prices[k]===null||num(p.prices[k]))))fail();ids.add(p.id)}
 ids.clear();
 for(const r of db.resellers){if(!obj(r)||!key(r.id)||ids.has(r.id)||!str(r.name)||!str(r.phone)||!db.tiers.includes(r.tier))fail();ids.add(r.id)}
 ids.clear();
 for(const p of db.promos){if(!obj(p)||!key(p.id)||ids.has(p.id)||!str(p.name)||!date(p.start)||!date(p.end)||p.end<p.start||!key(p.productId)||!tier(p.tier)||!num(p.price)||typeof p.active!=='boolean')fail();ids.add(p.id)}
 ids.clear();
 for(const t of db.tx){if(!obj(t)||!key(t.id)||ids.has(t.id)||!key(t.no)||numbers.has(t.no)||!str(t.customer)||!str(t.tier)||!date(t.date)||!arr(t.items,100)||!t.items.length||!num(t.discount)||!num(t.shipping)||!(t.paid===null||num(t.paid))||!str(t.note,2000)||!(t.voided===undefined||typeof t.voided==='boolean')||JSON.stringify(t).length>45000)fail();ids.add(t.id);numbers.add(t.no);
  for(const i of t.items){if(!obj(i)||!key(i.productId)||!str(i.name)||!str(i.sku)||!str(i.category)||!(i.brand==null||str(i.brand))||!(i.color==null||str(i.color,100))||!(i.size==null||str(i.size,100))||!num(i.qty)||i.qty<1||!num(i.price)||!num(i.cost)||!str(i.tier))fail()}
  let s=t.items.reduce((n,i)=>n+i.qty*i.price,0),c=t.items.reduce((n,i)=>n+i.qty*i.cost,0);if(!num(s)||!num(c)||t.discount>s||!num(s-t.discount+t.shipping)||(t.paid!==null&&t.paid>s-t.discount+t.shipping))fail()
 }
}
function safe_(v){return typeof v==='string'&&/^[=+@\-\t\r]/.test(v)?"'"+v:v}
function legacyRows_(db){
 const rows=db.products.map(p=>['produk',p.id,p.name,p.category,p.brand||'','',null,p.prices.Retail,p.cost,p.stock,null,null,null,JSON.stringify(p)]);
 for(const t of db.tx){const q=t.items.reduce((a,i)=>a+i.qty,0),s=t.items.reduce((a,i)=>a+i.qty*i.price,0),c=t.items.reduce((a,i)=>a+i.qty*i.cost,0),v=s-t.discount;
 rows.push(['transaksi',t.id,t.no,[...new Set(t.items.map(i=>i.category))].join(', '),[...new Set(t.items.map(i=>i.brand||''))].join(', '),t.date,q,t.items.length===1?t.items[0].price:null,t.items.length===1?t.items[0].cost:null,null,v,v-c,t.paid,JSON.stringify(t)])}
 rows.push(['konfigurasi','config','Pengaturan','','','',null,null,null,null,null,null,null,JSON.stringify({tiers:db.tiers,resellers:db.resellers,promos:db.promos,counter:db.counter,settings:db.settings})]);return rows.map(r=>r.map(v=>v===null?'':safe_(v)))
}

// V5: human-editable masters in the SAME Database tab. A:M retain report layout.
// N remains the protected-by-checksum history source; O:T are editable master fields.
const BASE_HEADERS_=['Jenis','ID','Nama / Invoice','Kategori','Brand','Tanggal','Qty','Harga jual','Harga modal','Stok','Omzet','Laba kotor','Dibayar','Snapshot JSON','SKU','Kategori harga','Akhir promo','ID produk promo','Promo aktif','Kontak reseller'];
const PRICE_PREFIX_='Harga: ';
const CATEGORIES_=['Parfum','Baju','Bulu Mata','Kuku Palsu','Tas','Lainnya'];
function inputError_(msg){const e=new Error(msg);e.name='SheetInputError';throw e}
function blank_(x){return x===''||x===null||x===undefined}
function text_(x){return blank_(x)?'':String(x).trim()}
function number_(x,row,label,optional){
 if(blank_(x)){if(optional)return null;inputError_('Database baris '+row+': isi '+label+'.')}
 const n=typeof x==='number'?x:(typeof x==='string'&&/^\d+$/.test(x.trim())?Number(x.trim()):NaN);
 if(!Number.isSafeInteger(n)||n<0||n>1000000000000)inputError_('Database baris '+row+': '+label+' harus angka bulat nonnegatif.');
 return n
}
function dateCell_(x,tz,row,label){
 const s=x instanceof Date?Utilities.formatDate(x,tz,'yyyy-MM-dd'):text_(x);
 if(!/^\d{4}-\d{2}-\d{2}$/.test(s)||isNaN(Date.parse(s))||new Date(s+'T00:00:00Z').toISOString().slice(0,10)!==s)inputError_('Database baris '+row+': '+label+' harus tanggal YYYY-MM-DD.');
 return s
}
function requiredText_(x,row,label){const v=text_(x);if(!v)inputError_('Database baris '+row+': isi '+label+'.');return v}
function idCell_(x,row,fallback){const v=text_(x)||fallback;if(!/^[A-Za-z0-9_-]{1,100}$/.test(v))inputError_('Database baris '+row+': ID tidak valid.');return v}
function tierList_(headers,legacy=false){
 if(headers.length<20||BASE_HEADERS_.some((h,i)=>headers[i]!==h))inputError_('Header Database tidak sesuai. Jangan ubah kolom A:T.');
 const tiers=[legacy?'Retail':'Normal'],seen=new Set([legacy?'retail':'normal','semua']);
 for(let j=20;j<headers.length;j++){
  const h=headers[j];if(typeof h!=='string'||!h.startsWith(PRICE_PREFIX_))inputError_('Kolom harga tambahan harus bernama Harga: Nama reseller.');
  const t=h.slice(PRICE_PREFIX_.length).trim(),k=t.toLowerCase();
  if(!t||t.length>100||seen.has(k)||['__proto__','constructor','prototype'].includes(t))inputError_('Nama kategori harga tidak valid atau duplikat.');
  tiers.push(t);seen.add(k)
 }
 if(tiers.length>100)inputError_('Maksimum 100 kategori harga.');
 if(!legacy&&tiers.join('|')!==FIXED_TIERS_.join('|'))inputError_('Kategori harga wajib Normal, Reseller, Promo, Promo Reseller. Jangan ubah header U:W.');
 return tiers
}
function historySeal_(tx){return hash_(JSON.stringify([...tx].sort((a,b)=>a.id.localeCompare(b.id))))}
function parseJson_(value,row){if(typeof value!=='string')inputError_('Snapshot Database hilang di baris '+row+'.');try{return JSON.parse(value)}catch(e){inputError_('Snapshot Database rusak di baris '+row+'.')}}
function validateMasterLinks_(db){
 const products=new Set(db.products.map(p=>p.id)), skus=new Set(),tiers=new Set(db.tiers);
 for(const p of db.products){if(!p.name||!p.sku||!CATEGORIES_.includes(p.category))inputError_('Produk harus punya nama, SKU, dan kategori yang valid.');const sku=p.sku.trim().toLowerCase();if(skus.has(sku))inputError_('SKU produk duplikat. Gunakan SKU unik.');skus.add(sku)}
 for(const r of db.resellers)if(!r.name||!tiers.has(r.tier))inputError_('Reseller memiliki nama kosong atau kategori harga yang tidak ada.');
 for(const p of db.promos)if(!p.name||!(p.productId==='all'||products.has(p.productId))||!(p.tier==='Semua'||tiers.has(p.tier)))inputError_('Promo merujuk produk atau kategori harga yang tidak ada.');
}
const EXTRA_HEADERS_=['Warna','Ukuran','Audit Sebelum','Audit Sesudah'];
// Visible sheets use comma-separated lists. Snapshots keep one selected value per item.
function optionsCell_(x,row,label){
 const values=text_(x).split(/[,\n]/).map(v=>v.trim()).filter(Boolean);
 const out=[...new Set(values)];
 if(out.length>50||out.some(v=>v.length>100||/[\r\n,]/.test(v)))inputError_('Database baris '+row+': '+label+' maksimal 50 pilihan, 100 karakter per pilihan.');
 return out
}
function assertV8Products_(db){
 for(const p of db.products)for(const k of ['colorOptions','sizeOptions']){
  const a=p[k];if(!Array.isArray(a)||a.length>50||new Set(a).size!==a.length||a.some(v=>typeof v!=='string'||!v||v!==v.trim()||v.length>100||/[,\r\n]/.test(v))||(p.category!=='Baju'&&a.length))inputError_('Pilihan varian tidak valid pada SKU '+p.sku+'.');
 }
}
function read_(sheet,legacy=false,version=8){
 const width=sheet.getLastColumn(),height=sheet.getLastRow();
 if(width===14)inputError_('Database v4. Jalankan migrasi v5 terlebih dahulu.');
 if(width<20||width>119||height<2||height>10001)inputError_('Ukuran Database tidak sesuai.');
 const rows=sheet.getRange(1,1,height,width).getValues(),tiers=tierList_(version>=7&&!legacy?rows[0].slice(0,23):rows[0],legacy),tz=sheet.getParent().getSpreadsheetTimeZone();
 if(version>=7&&!legacy&&(width!==27||EXTRA_HEADERS_.some((h,i)=>rows[0][23+i]!==h)))inputError_('Jalankan initializeCabinShopV8 sebelum menggunakan aplikasi v8.');
 const db={products:[],tx:[],tiers,resellers:[],promos:[],counter:0,settings:null}, ids={produk:new Set(),reseller:new Set(),promo:new Set()};let cfg=null;if(version>=7&&!legacy)db.audit=[];if(version===8&&!legacy)db.schemaVersion=8;
 for(let n=1;n<rows.length;n++){
  const r=rows[n],row=n+1;if(r.every(blank_))continue;
  const kind=text_(r[0]);
  if(kind==='audit'&&version>=7&&!legacy){
   const a=parseJson_(r[13],row);a.before=blank_(r[25])?null:parseJson_(r[25],row);a.after=blank_(r[26])?null:parseJson_(r[26],row);
   if(a.id!==text_(r[1])||a.no!==text_(r[2])||a.action!==text_(r[3]))inputError_('Audit Log berubah di baris '+row+'.');db.audit.push(a);continue
  }
  if(kind==='transaksi'||(kind==='void'&&version>=7&&!legacy)){
   const t=parseJson_(r[13],row);
   if(!t||!Array.isArray(t.items)||!t.items.length)inputError_('Snapshot transaksi tidak valid di baris '+row+'.');
   // Historical snapshots are untouched; visible financial totals must agree.
   const q=t.items.reduce((a,i)=>a+i.qty,0),s=t.items.reduce((a,i)=>a+i.qty*i.price,0),c=t.items.reduce((a,i)=>a+i.qty*i.cost,0),v=s-t.discount;
   if(text_(r[1])!==t.id||text_(r[2])!==t.no||dateCell_(r[5],tz,row,'Tanggal')!==t.date||Boolean(t.voided)!==(kind==='void')||(kind==='void'?![6,10,11,12].every(j=>blank_(r[j])):r[6]!==q||r[10]!==v||r[11]!==v-c||(!blank_(r[12])?r[12]:null)!==t.paid))inputError_('Riwayat transaksi di baris '+row+' berubah. Pulihkan dari backup; jangan edit baris transaksi.')
   db.tx.push(t);continue
  }
  if(kind==='konfigurasi'){
   if(cfg)inputError_('Baris konfigurasi duplikat.');cfg=parseJson_(r[13],row);continue
  }
  if(!Object.prototype.hasOwnProperty.call(ids,kind))inputError_('Database baris '+row+': Jenis harus produk, reseller, promo, transaksi, atau konfigurasi.');
  const name=requiredText_(r[2],row,'Nama'),sku=kind==='produk'?requiredText_(r[14],row,'SKU'):'';
  // IDs for new rows are stable across reads; persisted on the next confirmed PWA save.
  const basis=kind==='produk'?sku.toLowerCase():[name,text_(r[15]),r[5] instanceof Date?Utilities.formatDate(r[5],tz,'yyyy-MM-dd'):text_(r[5]),text_(r[17])].join('|');
  const id=idCell_(r[1],row,kind+'-sheet-'+hash_(basis).slice(0,24));
  if(ids[kind].has(id))inputError_('Database baris '+row+': ID duplikat.');ids[kind].add(id);
  if(kind==='produk'){
   const category=requiredText_(r[3],row,'Kategori');
   if(!CATEGORIES_.includes(category))inputError_('Database baris '+row+': kategori produk tidak valid.');
   const prices={[tiers[0]]:number_(r[7],row,'Harga jual',false)};
   for(let j=1;j<tiers.length;j++)prices[tiers[j]]=number_(r[19+j],row,'Harga '+tiers[j],true);
   db.products.push({id,name,sku,category,brand:text_(r[4]),cost:number_(r[8],row,'Harga modal',false),stock:number_(r[9],row,'Stok',false),prices,...(version===8&&!legacy?{colorOptions:category==='Baju'?optionsCell_(r[23],row,'Warna'):[],sizeOptions:category==='Baju'?optionsCell_(r[24],row,'Ukuran'):[]}:version===7&&!legacy?{color:category==='Baju'?text_(r[23]):'',size:category==='Baju'?text_(r[24]):''}:{})})
  }else if(kind==='reseller'){
   db.resellers.push({id,name,phone:text_(r[19]),tier:requiredText_(r[15],row,'Kategori harga')})
  }else{
   const flag=r[18],word=text_(flag).toLowerCase();let active;
   if(flag===true||['true','aktif','ya','1'].includes(word))active=true;
   else if(flag===false||['false','nonaktif','tidak','0'].includes(word))active=false;
   else inputError_('Database baris '+row+': Promo aktif harus TRUE/FALSE.');
   db.promos.push({id,name,start:dateCell_(r[5],tz,row,'Tanggal mulai'),end:dateCell_(r[16],tz,row,'Akhir promo'),productId:requiredText_(r[17],row,'ID produk promo'),tier:requiredText_(r[15],row,'Kategori harga'),price:number_(r[7],row,'Harga jual promo',false),active})
  }
 }
 if(!cfg||cfg.schema!==(legacy?5:version)||typeof cfg.historySeal!=='string')inputError_('Konfigurasi database belum versi yang sesuai. Jalankan initializeCabinShopV8.');
 if(cfg.historySeal!==historySeal_(db.tx))inputError_('Snapshot riwayat transaksi berubah atau hilang. Pulihkan dari backup; jangan lanjut menyimpan.');
 if(version>=7&&!legacy&&cfg.auditSeal!==hash_(JSON.stringify(db.audit)))inputError_('Audit Log berubah atau hilang. Pulihkan dari backup.');
 db.counter=cfg.counter;db.settings=cfg.settings;
 try{validate_(db)}catch(e){inputError_('Data master tidak valid: cek ID, harga, kategori harga, tanggal promo, dan kolom wajib.')}
 validateMasterLinks_(db);if(!legacy)assertFixedTiers_(db);if(version===8&&!legacy)assertV8Products_(db);return db
}
function masterMatrix_(db){
 const headers=[...BASE_HEADERS_,...db.tiers.slice(1).map(t=>PRICE_PREFIX_+t),...EXTRA_HEADERS_],w=headers.length;
 tierList_(headers.slice(0,23));
 const fill=(values)=>{const r=Array(w).fill('');for(const [j,v] of Object.entries(values))r[Number(j)]=v===null?'':v;return r};
 const rows=[headers];
 for(const p of db.products){
  const r=fill({0:'produk',1:p.id,2:p.name,3:p.category,4:p.brand||'',7:p.prices.Normal,8:p.cost,9:p.stock,13:JSON.stringify(p),14:p.sku,23:p.colorOptions.join(', '),24:p.sizeOptions.join(', ')});
  for(let j=1;j<db.tiers.length;j++)r[19+j]=p.prices[db.tiers[j]]??'';
  rows.push(r)
 }
 for(const p of db.promos)rows.push(fill({0:'promo',1:p.id,2:p.name,5:p.start,7:p.price,15:p.tier,16:p.end,17:p.productId,18:p.active,13:JSON.stringify(p)}));
 const history=legacyRows_({...db,products:[]}).filter(r=>r[0]==='transaksi');
 // legacyRows_ already escaped text; copy its safe values without second escaping.
 const workRows=rows.map(r=>r.map(safe_));
 for(let j=0;j<history.length;j++){const t=db.tx[j],r=[...history[j],...Array(w-14).fill('')];if(t.voided){r[0]='void';for(const k of [6,10,11,12])r[k]=''}r[23]=safe_([...new Set(t.items.map(i=>i.color).filter(Boolean))].join(', '));r[24]=safe_([...new Set(t.items.map(i=>i.size).filter(Boolean))].join(', '));workRows.push(r)}
 for(const a of db.audit||[]){const {before,after,...meta}=a;workRows.push(fill({0:'audit',1:a.id,2:a.no,3:a.action,4:a.reason,5:a.at,13:JSON.stringify(meta),25:before?JSON.stringify(before):'',26:after?JSON.stringify(after):''}).map(safe_))}

 workRows.push(fill({0:'konfigurasi',1:'config',2:'Pengaturan',13:JSON.stringify({schema:8,historySeal:historySeal_(db.tx),auditSeal:hash_(JSON.stringify(db.audit||[])),counter:db.counter,settings:db.settings})}).map(safe_));
 return workRows
}
function writeMaster_(sheet,db){
 const matrix=masterMatrix_(db);if(matrix.length>10001)inputError_('Database melebihi kapasitas.');
 const rows=Math.max(sheet.getLastRow(),matrix.length),cols=Math.max(sheet.getLastColumn(),matrix[0].length);
 if(sheet.getMaxRows()<rows)sheet.insertRowsAfter(sheet.getMaxRows(),rows-sheet.getMaxRows());
 if(sheet.getMaxColumns()<cols)sheet.insertColumnsAfter(sheet.getMaxColumns(),cols-sheet.getMaxColumns());
 for(const row of matrix)while(row.length<cols)row.push('');
 while(matrix.length<rows)matrix.push(Array(cols).fill(''));
 // One rectangular write keeps master, stock, and history in the same operation.
 sheet.getRange(1,1,rows,cols).setValues(matrix);
}

const FIXED_TIERS_=['Normal','Reseller','Promo','Promo Reseller'];
function assertFixedTiers_(db){
 if(db.tiers.join('|')!==FIXED_TIERS_.join('|')||db.resellers.length)inputError_('Kategori harga v6 harus tetap: Normal, Reseller, Promo, Promo Reseller. Daftar reseller sudah dihapus.');
 for(const p of db.products)if(Object.keys(p.prices).some(k=>!FIXED_TIERS_.includes(k)))inputError_('Produk memiliki kategori harga lama. Jalankan migrasi v6.');
}
function mapTierV6_(name){
 const t=String(name).toLowerCase().trim();
 if(t==='retail'||t==='normal')return 'Normal';
 if(t==='promo')return 'Promo';
 if(t==='promo reseller'||t==='reseller promo')return 'Promo Reseller';
 // All other historic custom reseller tier names consolidate into Reseller.
 return 'Reseller'
}
function convertV5_(old){
 const db=JSON.parse(JSON.stringify(old));db.tiers=[...FIXED_TIERS_];db.resellers=[];
 for(const p of db.products){
  const next={Normal:null,Reseller:null,Promo:null,'Promo Reseller':null};
  for(const t of old.tiers){const k=mapTierV6_(t),v=p.prices[t];if(v===null||v===undefined)continue;
   if(next[k]!==null&&next[k]!==v)inputError_('Konflik harga kategori lama pada SKU '+p.sku+'. Samakan harga reseller yang ingin dipertahankan sebelum migrasi.');
   next[k]=v
  }
  p.prices=next
 }
 for(const p of db.promos)if(p.tier!=='Semua')p.tier=mapTierV6_(p.tier);
 validate_(db);validateMasterLinks_(db);assertFixedTiers_(db);return db
}
function sheetV6_(){
 const id=PropertiesService.getScriptProperties().getProperty('SHEET_ID');if(!id)throw Error('SHEET_ID tidak ditemukan.');
 const ss=SpreadsheetApp.openById(id),sheet=ss.getSheetByName('Database');if(!sheet)throw Error('Tab Database tidak ditemukan.');return {ss,sheet}
}
function backupV6_(ss,sheet,prefix){
 const backup=sheet.copyTo(ss);backup.setName(prefix+' '+Utilities.formatDate(new Date(),ss.getSpreadsheetTimeZone(),'yyyyMMdd-HHmmss'));return backup
}
function convertV7ToV8_(old){
 const db={...old,schemaVersion:8,products:old.products.map((p,j)=>{
  const {color,size,...rest}=p;
  return {...rest,colorOptions:p.category==='Baju'?optionsCell_(color,j+2,'Warna'):[],sizeOptions:p.category==='Baju'?optionsCell_(size,j+2,'Ukuran'):[]}
 })};
 validate_(db);assertV8Products_(db);validateMasterLinks_(db);return db
}
function initializeCabinShopV8(){
 const lock=LockService.getScriptLock();lock.waitLock(15000);
 try{
  const {ss,sheet}=sheetV6_();let old;
  try{const current=read_(sheet);ensureAuditView_(ss);console.log('V8 sudah aktif. Produk: '+current.products.length+', transaksi: '+current.tx.length+', audit: '+current.audit.length);return}catch(e){old=read_(sheet,false,7)}
  const db=convertV7ToV8_(old);masterMatrix_(db);
  const backup=backupV6_(ss,sheet,'Backup v7');
  // Check the source revision again before replacing the data.
  if(!sameJSON_(old,read_(sheet,false,7)))inputError_('Database berubah saat migrasi. Jangan edit selama migrasi.');
  writeMaster_(sheet,db);SpreadsheetApp.flush();
  const saved=read_(sheet);
  if(historySeal_(saved.tx)!==historySeal_(old.tx)||!sameJSON_(saved.audit,old.audit)||!sameJSON_(saved.products,db.products)||saved.counter!==old.counter||!sameJSON_(saved.settings,old.settings)||!sameJSON_(saved.promos,old.promos))throw Error('Verifikasi migrasi gagal; jangan deploy. Pulihkan backup.');
  sheet.getRange('X1').setNote('Khusus produk Baju: daftar pilihan warna dipisahkan koma, contoh Hitam, Putih, Pink. Jangan edit baris transaksi.');
  sheet.getRange('Y1').setNote('Khusus produk Baju: daftar ukuran dipisahkan koma, contoh S, M, L, XL. Stok gabungan per SKU.');
  ensureAuditView_(ss);
  console.log('MIGRASI V8 BERHASIL. Produk: '+saved.products.length+', transaksi: '+saved.tx.length+', audit: '+saved.audit.length+'; backup: '+backup.getName());
 }finally{lock.releaseLock()}
}
function ensureAuditView_(ss){
 if(ss.getSheetByName('Audit Log'))return;
 const view=ss.insertSheet('Audit Log');view.getRange('A1:G1').setValues([['ID','Invoice','Aksi','Alasan','Waktu','Sebelum','Sesudah']]);view.setFrozenRows(1);
 view.getRange('A2').setFormula('=IFERROR(FILTER(CHOOSECOLS(Database!A2:AA,2,3,4,5,6,26,27),Database!A2:A="audit"),"")');
}
function sameJSON_(a,b){return JSON.stringify(a)===JSON.stringify(b)}
function stockQty_(t){const q=new Map();if(t&&!t.voided&&!t.historical)for(const i of t.items)q.set(i.productId,(q.get(i.productId)||0)+i.qty);return q}
function validateOperation_(old,db,op,nonce){
 const fail=msg=>inputError_(msg||'Perubahan transaksi tidak valid.');
 const before=new Map(old.tx.map(t=>[t.id,t])),after=new Map(db.tx.map(t=>[t.id,t]));
 for(const id of before.keys())if(!after.has(id))fail('Transaksi tidak boleh dihapus. Gunakan Void.');
 const changed=db.tx.filter(t=>!sameJSON_(t,before.get(t.id)));
 db.audit=old.audit||[];
 if(!op){if(changed.length||old.counter!==db.counter)fail();return}
 if(!['create','edit','void','restore','payment'].includes(op.kind)||typeof op.id!=='string'||changed.length!==1||changed[0].id!==op.id)fail('Satu aksi untuk satu transaksi.');
 const b=before.get(op.id)||null,a=after.get(op.id),kind=op.kind,reason=String(op.reason||'').trim();
 if(reason.length>250||(['edit','void','restore'].includes(kind)&&!reason))fail('Alasan wajib diisi (maksimum 250 karakter).');
 if(kind==='create'){
  if(b||a.historical||a.voided||db.counter!==old.counter+1||a.no!=='INV-'+a.date.slice(0,7).replace('-','')+'-'+String(db.counter).padStart(4,'0'))fail();
 }else{
  if(!b||db.counter!==old.counter||a.no!==b.no||a.historical!==b.historical||!sameJSON_(a.store,b.store))fail();
  if(kind==='void'||kind==='restore'){
   if(Boolean(b.voided)===(kind==='void')||a.voided!==(kind==='void'))fail();
   const x={...b},y={...a};delete x.voided;delete y.voided;if(!sameJSON_(x,y))fail();
  }else if(kind==='payment'){
   if(b.voided||b.paid===null||a.paid<=b.paid)fail();
   const x={...b},y={...a};delete x.paid;delete y.paid;if(!sameJSON_(x,y))fail();
  }else if(b.voided||a.voided)fail();
 }
 if(!sameJSON_(old.settings,db.settings)||!sameJSON_(old.promos,db.promos)||!sameJSON_(old.tiers,db.tiers)||old.products.length!==db.products.length)fail();
 const masters=new Map(old.products.map(p=>[p.id,p])),q0=stockQty_(b),q1=stockQty_(a);
 for(const id of new Set([...q0.keys(),...q1.keys()]))if(!masters.has(id)&&q0.get(id)!==q1.get(id))fail('SKU transaksi tidak tersedia di master.');
 for(const p of db.products){const prev=masters.get(p.id);if(!prev)fail();const x={...prev},y={...p};delete x.stock;delete y.stock;if(!sameJSON_(x,y)||p.stock!==prev.stock+(q0.get(p.id)||0)-(q1.get(p.id)||0))fail('Stok tidak mencukupi atau perubahan stok tidak cocok.')}
 if(kind==='create'||kind==='edit')for(const i of a.items){
  const identity=(p)=>p&&i.cost===p.cost&&i.name===p.name&&i.sku===p.sku&&i.category===p.category&&(i.brand||'')===(p.brand||'');
  const historicalItem=b&&b.items.find(j=>j.productId===i.productId&&identity(j));
  const exactOld=b&&b.items.some(j=>j.productId===i.productId&&identity(j)&&(j.color||'')===(i.color||'')&&(j.size||'')===(i.size||''));
  const p=masters.get(i.productId);
  if(exactOld)continue; // Old selections can remain even if master options were changed.
  if(!historicalItem&&!identity(p))fail('Snapshot produk tidak sesuai master.');
  if(i.category==='Baju'){
   if(!p||p.category!=='Baju')fail('Pilihan varian tidak ditemukan pada master.');
   // If no options were defined, blank is allowed. Otherwise the selected value is required.
   const allowed=(value,list)=>list.length?list.includes(value):!value;
   // In an edit, an unchanged field of the same archived item is also allowed.
   if(!allowed(i.color||'',p.colorOptions)&&!(historicalItem&&(i.color||'')===(historicalItem.color||'')))fail('Pilih warna yang tersedia untuk '+p.name+'.');
   if(!allowed(i.size||'',p.sizeOptions)&&!(historicalItem&&(i.size||'')===(historicalItem.size||'')))fail('Pilih ukuran yang tersedia untuk '+p.name+'.');
  }else if(i.color||i.size)fail('Varian hanya untuk kategori Baju.');
 }
 db.audit=[...db.audit,{id:'audit-'+nonce,no:a.no,txId:a.id,action:kind,reason:reason||({create:'Transaksi baru',payment:'Catat pembayaran'}[kind]||''),at:new Date().toISOString(),actor:'Akun CabinShop',before:b,after:a}];
}
