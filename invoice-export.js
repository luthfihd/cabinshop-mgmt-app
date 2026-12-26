/* Offline invoice exporter: PNG and paginated A4 PDF, no external dependencies. */
(() => {
  const W=1000, PAD=66, RIGHT=W-PAD, A4=1414;
  const font=(size,bold=false)=>`${bold?'700':'400'} ${size}px -apple-system,BlinkMacSystemFont,"Segoe UI",Arial,sans-serif`;
  function wrap(ctx,value,max){
    const text=String(value??''); if(!text)return [];
    const lines=[];for(const paragraph of text.split(/\r?\n/)){
      let line=''; for(const word of paragraph.split(/\s+/)){
        if(!word)continue;
        if(ctx.measureText((line?line+' ':'')+word).width<=max){line+=(line?' ':'')+word;continue;}
        if(line){lines.push(line);line='';}
        for(const ch of word){if(line&&ctx.measureText(line+ch).width>max){lines.push(line);line='';}line+=ch;}
      }
      lines.push(line);
    }return lines;
  }
  function renderPages(t,store,rp,dateFmt,status,sub,total,mode,logo){
    const st=store||{}, measure=document.createElement('canvas').getContext('2d');
    const f=(size,bold)=>{measure.font=font(size,bold)};
    f(26,true);const brand=wrap(measure,st.brand||'CabinShop',380);
    f(20,false);const info=wrap(measure,[st.address,st.contact].filter(Boolean).join(' · '),380);
    f(24,true);const customer=wrap(measure,t.customer||'Pelanggan umum',480);
    const headerHeight=275+Math.max(0,brand.length-1)*32+info.length*27+Math.max(0,customer.length-1)*30;
    f(22,true);const rows=t.items.map(i=>({i,lines:wrap(measure,i.name+([i.color,i.size].filter(Boolean).length?' — '+[i.color,i.size].filter(Boolean).join(' / '):''),355)})).map(r=>({...r,h:Math.max(66,r.lines.length*29+28)}));
    f(20,false);const notes=wrap(measure,t.note?'Catatan: '+t.note:'',RIGHT-PAD),bank=wrap(measure,st.bank?'Pembayaran: '+st.bank:'',RIGHT-PAD);
    const footerH=310+(notes.length+bank.length)*27+((notes.length||bank.length)?24:0);
    const pages=[];
    if(mode==='png'){const h=headerHeight+rows.reduce((a,r)=>a+r.h,0)+footerH+100;if(h>15000)throw Error('Invoice terlalu panjang untuk satu gambar. Gunakan PDF.');pages.push({rows,h:Math.max(830,h),last:true});}
    else{
      let current=[],used=headerHeight+55;
      const bodyLimit=A4-85;
      for(const r of rows){if(r.h>bodyLimit-headerHeight-55)throw Error('Nama produk terlalu panjang untuk halaman PDF.');if(used+r.h>bodyLimit&&current.length){pages.push({rows:current,h:A4,last:false});current=[];used=headerHeight+55;}current.push(r);used+=r.h;}
      if(used+footerH>bodyLimit&&current.length){pages.push({rows:current,h:A4,last:false});current=[];}
      if(headerHeight+55+footerH>bodyLimit)throw Error('Catatan invoice terlalu panjang untuk PDF.');
      pages.push({rows:current,h:A4,last:true});
    }
    return pages.map((page,n)=>{
      const canvas=document.createElement('canvas');canvas.width=W;canvas.height=page.h;const ctx=canvas.getContext('2d');
      ctx.fillStyle='#ffffff';ctx.fillRect(0,0,W,page.h);ctx.fillStyle='#D86B8D';ctx.fillRect(0,0,W,14);
      const text=(v,x,y,size=22,bold=false,color='#392A3B',align='left')=>{ctx.font=font(size,bold);ctx.fillStyle=color;ctx.textAlign=align;ctx.textBaseline='top';ctx.fillText(String(v),x,y);};
      const line=y=>{ctx.fillStyle='#EBDDE8';ctx.fillRect(PAD,y,RIGHT-PAD,2)};
      let y=49;
      if(logo)ctx.drawImage(logo,PAD,49,78,78);
      brand.forEach(s=>{text(s,PAD+(logo?92:0),y,26,true,'#8E5B9E');y+=32});
      info.forEach(s=>{text(s,PAD+(logo?92:0),y,20,false,'#766578');y+=27});
      text('INVOICE',RIGHT,49,31,true,'#392A3B','right');text(t.no,RIGHT,92,21,false,'#766578','right');text(status(t),RIGHT,122,22,true,'#8E5B9E','right');
      y=Math.max(y,154)+17;line(y);y+=21;
      text('Ditagihkan kepada',PAD,y,19,false,'#766578');text('Tanggal invoice',RIGHT,y,19,false,'#766578','right');y+=27;
      text(dateFmt(t.date),RIGHT,y,23,true,'#392A3B','right');customer.forEach(s=>{text(s,PAD,y,24,true);y+=30;});
      y=Math.max(y,headerHeight-5)+10;
      ctx.fillStyle='#F6E7F0';ctx.fillRect(PAD,y,RIGHT-PAD,46);
      text('Produk',PAD+12,y+13,19,true,'#79437D');text('Qty',465,y+13,19,true,'#79437D','right');text('Harga',675,y+13,19,true,'#79437D','right');text('Total',RIGHT-12,y+13,19,true,'#79437D','right');y+=46;
      for(const r of page.rows){let yy=y+15;r.lines.forEach(s=>{text(s,PAD+12,yy,22,true);yy+=29});text(r.i.qty,465,y+15,21,false,'#392A3B','right');text(rp(r.i.price),675,y+15,21,false,'#392A3B','right');text(rp(r.i.qty*r.i.price),RIGHT-12,y+15,21,true,'#392A3B','right');y+=r.h;line(y)}
      if(page.last){
        y+=24;const pair=(label,value,bold=false)=>{text(label,PAD,y,bold?24:21,bold,bold?'#392A3B':'#766578');text(value,RIGHT,y,bold?26:22,true,bold?'#79437D':'#392A3B','right');y+=37};
        pair('Subtotal',rp(sub(t)));pair('Diskon','− '+rp(t.discount));pair('Ongkir',rp(t.shipping));line(y);y+=12;pair('Total tagihan',rp(total(t)),true);pair('Dibayar',rp(t.paid));pair('Sisa tagihan',rp(Math.max(0,total(t)-t.paid)),true);y+=12;
        [...notes,...bank].forEach(s=>{text(s,PAD,y,20,false,'#766578');y+=27});
        text('Terima kasih atas pembelian Anda.',W/2,Math.min(page.h-65,y+26),20,false,'#8E5B9E','center');
      }else text('Bersambung ke halaman berikutnya',W/2,page.h-70,20,false,'#766578','center');
      if(mode==='pdf')text(`${n+1} / ${pages.length}`,RIGHT,page.h-35,15,false,'#766578','right');return canvas;
    });
  }
  // Image-based PDF container with per-page JPEG, A4 page size, byte-accurate xref.
  function makePDF(canvases){
    const enc=new TextEncoder(), parts=[],offsets=[0];let size=0;
    const add=x=>{const a=typeof x==='string'?enc.encode(x):x;parts.push(a);size+=a.byteLength;};
    const obj=(id,body)=>{offsets[id]=size;add(id+' 0 obj\n');body();add('\nendobj\n')};
    add('%PDF-1.4\n');const kids=canvases.map((_,i)=>(3+i*3)+' 0 R');
    obj(1,()=>add('<< /Type /Catalog /Pages 2 0 R >>'));obj(2,()=>add('<< /Type /Pages /Count '+kids.length+' /Kids ['+kids.join(' ')+'] >>'));
    canvases.forEach((c,i)=>{const pid=3+3*i,iid=pid+1,cid=pid+2;const jpg=Uint8Array.from(atob(c.toDataURL('image/jpeg',.94).split(',')[1]),v=>v.charCodeAt(0));const str='q\n595 0 0 842 0 0 cm\n/Im0 Do\nQ\n';
      obj(pid,()=>add('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Im0 '+iid+' 0 R >> >> /Contents '+cid+' 0 R >>'));
      obj(iid,()=>{add('<< /Type /XObject /Subtype /Image /Width '+c.width+' /Height '+c.height+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+jpg.length+' >>\nstream\n');add(jpg);add('\nendstream')});
      obj(cid,()=>add('<< /Length '+enc.encode(str).length+' >>\nstream\n'+str+'endstream'));
    });const xref=size;add('xref\n0 '+offsets.length+'\n0000000000 65535 f \n');for(let i=1;i<offsets.length;i++)add(String(offsets[i]).padStart(10,'0')+' 00000 n \n');add('trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n');return new Blob(parts,{type:'application/pdf'});
  }
  async function exportFile(t,store,format,helpers){
    const logo=await new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(Error('Logo invoice belum tersedia. Muat ulang aplikasi.'));img.src='./icons/logo-circle.png'});
    const canvases=renderPages(t,store,helpers.rp,helpers.dateFmt,helpers.status,helpers.sub,helpers.total,format,logo);
    const blob=format==='png'?await new Promise((resolve,reject)=>canvases[0].toBlob(b=>b?resolve(b):reject(Error('Gambar tidak dapat dibuat')),'image/png')):makePDF(canvases);
    return new File([blob],t.no.replace(/[^\w-]/g,'_')+'.'+format,{type:blob.type});
  }
  window.InvoiceExport={exportFile,renderPages,makePDF};
})();
