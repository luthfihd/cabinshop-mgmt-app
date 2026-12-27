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
    const st=store||{},measure=document.createElement('canvas').getContext('2d'),f=(size,bold)=>{measure.font=font(size,bold)};
    const apparel=t.items.some(i=>i.category==='Baju'),CW=RIGHT-PAD;
    const cols=apparel?[['Produk',230,'left'],['Warna',112,'left'],['Ukuran',91,'left'],['Qty',66,'right'],['Harga',177,'right'],['Total',192,'right']]:[['Produk',400,'left'],['Qty',70,'right'],['Harga',190,'right'],['Total',208,'right']];
    let left=PAD;const layout=cols.map(([label,width,align])=>{const c={label,width,align,left};left+=width;return c});
    f(20,false);const info=wrap(measure,[st.address,st.contact].filter(Boolean).join(' · '),420);
    f(24,true);const customer=wrap(measure,t.customer||'Pelanggan umum',460);
    const infoTop=145,headLine=Math.max(171,infoTop+info.length*26+12),customerTop=headLine+50,tableTop=customerTop+Math.max(30,customer.length*30)+26;
    const rows=t.items.map(i=>{
      const vals=apparel?[i.name,i.category==='Baju'?i.color||'—':'—',i.category==='Baju'?i.size||'—':'—',String(i.qty),rp(i.price),rp(i.qty*i.price)]:[i.name,String(i.qty),rp(i.price),rp(i.qty*i.price)];
      const cells=vals.map((v,j)=>{const size=apparel?19:22,bold=j===0||j===vals.length-1;f(size,bold);return {size,bold,lines:wrap(measure,v,layout[j].width-20)}});
      return {cells,h:Math.max(66,...cells.map(c=>c.lines.length*27+26))}
    });
    f(20,false);const notes=wrap(measure,t.note?'Catatan: '+t.note:'',CW),bank=wrap(measure,st.bank?'Pembayaran: '+st.bank:'',CW);
    const footerH=330+(notes.length+bank.length)*27+((notes.length||bank.length)?24:0);
    const pages=[],rowTop=tableTop+48,bodyLimit=A4-85;
    if(mode==='png'){
      const h=rowTop+rows.reduce((n,r)=>n+r.h,0)+footerH+50;if(h>15000)throw Error('Invoice terlalu panjang untuk satu gambar. Gunakan PDF.');pages.push({rows,h:Math.max(830,h),last:true});
    }else{
      if(rowTop+footerH>bodyLimit)throw Error('Catatan invoice terlalu panjang untuk PDF.');
      let current=[],used=rowTop;
      for(const r of rows){if(r.h>bodyLimit-rowTop)throw Error('Nama produk atau varian terlalu panjang untuk halaman PDF.');if(used+r.h>bodyLimit&&current.length){pages.push({rows:current,h:A4,last:false});current=[];used=rowTop}current.push(r);used+=r.h}
      if(used+footerH>bodyLimit&&current.length){pages.push({rows:current,h:A4,last:false});current=[]}
      pages.push({rows:current,h:A4,last:true})
    }
    return pages.map((page,n)=>{
      const canvas=document.createElement('canvas');canvas.width=W;canvas.height=page.h;const ctx=canvas.getContext('2d');
      ctx.fillStyle='#ffffff';ctx.fillRect(0,0,W,page.h);ctx.fillStyle='#D86B8D';ctx.fillRect(0,0,W,14);
      const text=(v,x,y,size=22,bold=false,color='#392A3B',align='left')=>{ctx.font=font(size,bold);ctx.fillStyle=color;ctx.textAlign=align;ctx.textBaseline='top';ctx.fillText(String(v),x,y)};
      const line=y=>{ctx.fillStyle='#EBDDE8';ctx.fillRect(PAD,y,CW,2)};
      if(logo){const lw=320,lh=lw*(logo.naturalHeight||logo.height)/(logo.naturalWidth||logo.width);ctx.drawImage(logo,PAD,39,lw,lh)}
      else text('CabinShop',PAD,49,28,true,'#8f5b9f');
      info.forEach((value,j)=>text(value,PAD,infoTop+j*26,20,false,'#766578'));
      text('INVOICE',RIGHT,49,31,true,'#392A3B','right');text(t.no,RIGHT,92,21,false,'#766578','right');text(status(t).toUpperCase(),RIGHT,122,22,true,'#8E5B9E','right');
      line(headLine);
      text('Ditagihkan kepada',PAD,headLine+17,19,false,'#766578');text('Tanggal invoice',RIGHT,headLine+17,19,false,'#766578','right');
      customer.forEach((str,j)=>text(str,PAD,customerTop+j*30,24,true));text(dateFmt(t.date),RIGHT,customerTop,23,true,'#392A3B','right');
      let y=tableTop;ctx.fillStyle='#F6E7F0';ctx.fillRect(PAD,y,CW,46);
      for(const c of layout)text(c.label,c.align==='left'?c.left+10:c.left+c.width-10,y+13,18,true,'#79437D',c.align);
      y=rowTop;
      for(const r of page.rows){r.cells.forEach((cell,j)=>{const c=layout[j];cell.lines.forEach((value,k)=>text(value,c.align==='left'?c.left+10:c.left+c.width-10,y+13+k*27,cell.size,cell.bold,'#392A3B',c.align))});y+=r.h;line(y)}
      if(page.last){y+=24;const pair=(label,value,bold=false)=>{text(label,PAD,y,bold?24:21,bold,bold?'#392A3B':'#766578');text(value,RIGHT,y,bold?26:22,true,bold?'#79437D':'#392A3B','right');y+=37};
        pair('Subtotal',rp(sub(t)));pair('Diskon','− '+rp(t.discount));pair('Ongkir',rp(t.shipping));line(y);y+=12;pair('Total tagihan',rp(total(t)),true);pair('Dibayar',rp(t.paid));pair('Sisa tagihan',rp(Math.max(0,total(t)-t.paid)),true);y+=12;
        [...notes,...bank].forEach(value=>{text(value,PAD,y,20,false,'#766578');y+=27});text('Terima kasih atas pembelian Anda.',W/2,Math.min(page.h-65,y+26),20,false,'#8E5B9E','center')
      }else text('Bersambung ke halaman berikutnya',W/2,page.h-70,20,false,'#766578','center');
      if(mode==='pdf')text(`${n+1} / ${pages.length}`,RIGHT,page.h-35,15,false,'#766578','right');return canvas;
    })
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
    const logo=await new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(Error('Logo invoice belum tersedia. Muat ulang aplikasi.'));img.src='./icons/logo-horizontal.png'});
    const canvases=renderPages(t,store,helpers.rp,helpers.dateFmt,helpers.status,helpers.sub,helpers.total,format,logo);
    const blob=format==='png'?await new Promise((resolve,reject)=>canvases[0].toBlob(b=>b?resolve(b):reject(Error('Gambar tidak dapat dibuat')),'image/png')):makePDF(canvases);
    return new File([blob],t.no.replace(/[^\w-]/g,'_')+'.'+format,{type:blob.type});
  }
  window.InvoiceExport={exportFile,renderPages,makePDF};
})();
