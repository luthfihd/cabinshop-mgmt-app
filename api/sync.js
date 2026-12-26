const crypto=require('node:crypto');
const env=process.env;
const digest=s=>crypto.createHash('sha256').update(s).digest();
const same=(a,b)=>crypto.timingSafeEqual(digest(String(a)),digest(String(b)));
const mac=s=>crypto.createHmac('sha256',env.CABINSHOP_BRIDGE_SECRET).update(s).digest('hex');
const configured=()=> /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(env.CABINSHOP_GAS_URL||'') && (env.CABINSHOP_BRIDGE_SECRET||'').length>=32 && (env.CABINSHOP_PASSWORD||'').length>=20 && (env.CABINSHOP_SESSION_SECRET||'').length>=32 && /^https:\/\/[^/]+$/.test(env.CABINSHOP_ORIGIN||'');
function session(){const payload=String(Date.now()+12*3600000)+'.'+crypto.randomBytes(24).toString('hex');return payload+'.'+crypto.createHmac('sha256',env.CABINSHOP_SESSION_SECRET).update(payload).digest('hex')}
function authorized(req){const val=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('__Host-cabinshop='))?.slice(17)||'';const [expiry,nonce,sig]=val.split('.');return /^\d{13}$/.test(expiry||'')&&Number(expiry)>Date.now()&&/^[a-f0-9]{48}$/.test(nonce||'')&&same(sig,crypto.createHmac('sha256',env.CABINSHOP_SESSION_SECRET).update(expiry+'.'+nonce).digest('hex'))}
module.exports=async(req,res)=>{
 res.setHeader('Cache-Control','private, no-store, max-age=0');res.setHeader('X-Content-Type-Options','nosniff');
 if(req.method==='GET')return res.status(200).json({configured:configured(),partial:!!(env.CABINSHOP_GAS_URL||env.CABINSHOP_ORIGIN),authenticated:configured()&&authorized(req)});
 if(req.method!=='POST')return res.status(405).json({error:'Method not allowed'});
 if(!configured())return res.status(503).json({error:'Server belum dikonfigurasi'});
 if(req.headers.origin!==env.CABINSHOP_ORIGIN||!String(req.headers['content-type']||'').startsWith('application/json'))return res.status(403).json({error:'Origin tidak diizinkan'});
 let b;try{b=typeof req.body==='string'?JSON.parse(req.body):req.body;if(!b||JSON.stringify(b).length>2000000)throw 0}catch{return res.status(400).json({error:'Permintaan tidak valid'})}
 if(b.action==='login'){
  if(typeof b.password!=='string'||b.password.length>256||!same(b.password,env.CABINSHOP_PASSWORD))return res.status(401).json({error:'Kata sandi salah'});
  res.setHeader('Set-Cookie','__Host-cabinshop='+session()+'; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=43200');return res.status(200).json({ok:true});
 }
 if(!authorized(req))return res.status(401).json({error:'Login diperlukan'});
 if(b.action==='logout'){res.setHeader('Set-Cookie','__Host-cabinshop=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0');return res.status(200).json({ok:true})}
 if(!['read','write'].includes(b.action))return res.status(400).json({error:'Aksi tidak dikenal'});
 try{
  const payload=JSON.stringify({action:b.action,schema:b.schema,revision:b.revision,db:b.action==='write'?b.db:undefined,operation:b.action==='write'?b.operation:undefined,at:Date.now(),nonce:crypto.randomBytes(18).toString('hex')});
  const upstream=await fetch(env.CABINSHOP_GAS_URL,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({payload,signature:mac(payload)}),redirect:'follow',signal:AbortSignal.timeout(25000)});
  if(!upstream.ok)throw Error('upstream');const result=await upstream.json();if(!result.ok)return res.status(result.code===409?409:422).json({error:result.code===409?'Data berubah dari perangkat lain; muat ulang sebelum menyimpan.':result.code===403 ?'Autentikasi Apps Script ditolak (403).' :result.code===422&&typeof result.message==='string'&&result.message.length<=300?result.message:'Apps Script mengalami error (' + result.code + ').'});
  return res.status(200).json(result);
 }catch{return res.status(502).json({error:'Koneksi Google Sheets gagal. Periksa konfigurasi atau coba lagi.'})}
};
