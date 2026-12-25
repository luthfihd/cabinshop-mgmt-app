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
  if(!secret||secret.length<32||!id||!e.postData||e.postData.contents.length>2200000)return reply_({ok:false,code:403});
  const envelope=JSON.parse(e.postData.contents);if(typeof envelope.payload!=='string'||!eq_(hex_(Utilities.computeHmacSha256Signature(envelope.payload,secret,Utilities.Charset.UTF_8)),envelope.signature))return reply_({ok:false,code:403});
  const req=JSON.parse(envelope.payload);if(!Number.isFinite(req.at)||Math.abs(Date.now()-req.at)>120000||!/^[a-f0-9]{36}$/.test(req.nonce)||!['read','write'].includes(req.action))return reply_({ok:false,code:403});
  lock=LockService.getScriptLock();if(!lock.tryLock(15000))return reply_({ok:false,code:409});
  const cache=CacheService.getScriptCache();if(cache.get(req.nonce))return reply_({ok:false,code:403});cache.put(req.nonce,'used',180);
  const sheet=SpreadsheetApp.openById(id).getSheetByName('Database');if(!sheet)throw Error('missing schema');
  const old=read_(sheet), rev=hash_(JSON.stringify(old));
  if(req.action==='read')return reply_({ok:true,db:old,revision:rev});
  if(req.revision!==rev)return reply_({ok:false,code:409});
  const db=req.db;validate_(db);
  const before=new Map(old.tx.map(t=>[t.id,t])),after=new Map(db.tx.map(t=>[t.id,t]));
  // Prevent rewriting/deleting historical rows or retroactive price/cost edits.
  for(const [key,t] of before){const n=after.get(key);if(!n)throw Error('missing historic record');const a=Object.assign({},t),b=Object.assign({},n);delete a.paid;delete b.paid;if(JSON.stringify(a)!==JSON.stringify(b))throw Error('snapshot mutation');if(t.paid===null?n.paid!==null:(n.paid===null||n.paid<t.paid))throw Error('payment mutation')}
  if(db.counter<old.counter)throw Error('counter regression');
  const matrix=rows_(db);if(matrix.length>10000)throw Error('capacity');
  const count=Math.max(sheet.getLastRow()-1,matrix.length);
  if(sheet.getMaxRows()<count+1)sheet.insertRowsAfter(sheet.getMaxRows(),count+1-sheet.getMaxRows());
  while(matrix.length<count)matrix.push(Array(14).fill(''));
  if(count)sheet.getRange(2,1,count,14).setValues(matrix);
  SpreadsheetApp.flush();
  return reply_({ok:true,revision:hash_(JSON.stringify(read_(sheet)))});
 }catch(err){return reply_({ok:false,code:422})}finally{if(lock&&lock.hasLock())lock.releaseLock()}
}
function read_(sheet){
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
 if(!obj(db)||!arr(db.products,5000)||!arr(db.tx,9500)||!arr(db.tiers,100)||!arr(db.resellers,1000)||!arr(db.promos,1000)||!num(db.counter)||!obj(db.settings)||!db.tiers.length||db.tiers[0]!=='Retail'||!db.tiers.every(tier)||new Set(db.tiers).size!==db.tiers.length)fail();
 for(const k of ['brand','contact','address','bank'])if(!str(db.settings[k],2000))fail();
 const ids=new Set(), numbers=new Set();
 for(const p of db.products){if(!obj(p)||!key(p.id)||ids.has(p.id)||!str(p.name)||!str(p.sku)||!str(p.category)||!(p.brand==null||str(p.brand))||!num(p.cost)||!num(p.stock)||!obj(p.prices)||!num(p.prices.Retail)||Object.keys(p.prices).some(k=>!tier(k)||!(p.prices[k]===null||num(p.prices[k]))))fail();ids.add(p.id)}
 ids.clear();
 for(const r of db.resellers){if(!obj(r)||!key(r.id)||ids.has(r.id)||!str(r.name)||!str(r.phone)||!db.tiers.includes(r.tier))fail();ids.add(r.id)}
 ids.clear();
 for(const p of db.promos){if(!obj(p)||!key(p.id)||ids.has(p.id)||!str(p.name)||!date(p.start)||!date(p.end)||p.end<p.start||!key(p.productId)||!tier(p.tier)||!num(p.price)||typeof p.active!=='boolean')fail();ids.add(p.id)}
 ids.clear();
 for(const t of db.tx){if(!obj(t)||!key(t.id)||ids.has(t.id)||!key(t.no)||numbers.has(t.no)||!str(t.customer)||!str(t.tier)||!date(t.date)||!arr(t.items,100)||!t.items.length||!num(t.discount)||!num(t.shipping)||!(t.paid===null||num(t.paid))||!str(t.note,2000)||JSON.stringify(t).length>45000)fail();ids.add(t.id);numbers.add(t.no);
  for(const i of t.items){if(!obj(i)||!key(i.productId)||!str(i.name)||!str(i.sku)||!str(i.category)||!(i.brand==null||str(i.brand))||!num(i.qty)||i.qty<1||!num(i.price)||!num(i.cost)||!str(i.tier))fail()}
  let s=t.items.reduce((n,i)=>n+i.qty*i.price,0),c=t.items.reduce((n,i)=>n+i.qty*i.cost,0);if(!num(s)||!num(c)||t.discount>s||!num(s-t.discount+t.shipping)||(t.paid!==null&&t.paid>s-t.discount+t.shipping))fail()
 }
}
function safe_(v){return typeof v==='string'&&/^[=+@\-\t\r]/.test(v)?"'"+v:v}
function rows_(db){
 const rows=db.products.map(p=>['produk',p.id,p.name,p.category,p.brand||'','',null,p.prices.Retail,p.cost,p.stock,null,null,null,JSON.stringify(p)]);
 for(const t of db.tx){const q=t.items.reduce((a,i)=>a+i.qty,0),s=t.items.reduce((a,i)=>a+i.qty*i.price,0),c=t.items.reduce((a,i)=>a+i.qty*i.cost,0),v=s-t.discount;
 rows.push(['transaksi',t.id,t.no,[...new Set(t.items.map(i=>i.category))].join(', '),[...new Set(t.items.map(i=>i.brand||''))].join(', '),t.date,q,t.items.length===1?t.items[0].price:null,t.items.length===1?t.items[0].cost:null,null,v,v-c,t.paid,JSON.stringify(t)])}
 rows.push(['konfigurasi','config','Pengaturan','','','',null,null,null,null,null,null,null,JSON.stringify({tiers:db.tiers,resellers:db.resellers,promos:db.promos,counter:db.counter,settings:db.settings})]);return rows.map(r=>r.map(v=>v===null?'':safe_(v)))
}
