/* Dashboard: all monetary metrics use recorded line-item snapshots, not mutable master prices. */
function revenue(t){return Math.max(0,sub(t)-(Number(t.discount)||0))}
function costOf(t){return t.items.reduce((n,i)=>n+i.cost*i.qty,0)}
function profit(t){return revenue(t)-costOf(t)}
function paymentKnown(t){return t.paid!==null&&t.paid!==undefined&&Number.isFinite(t.paid)}
function outstanding(t){return paymentKnown(t)?Math.max(0,total(t)-t.paid):0}
function summarize(tx){const a={revenue:0,profit:0,cost:0,qty:0,due:0,unknown:0,count:0};for(const t of tx){if(t.voided)continue;a.count++;a.revenue+=revenue(t);a.profit+=profit(t);a.cost+=costOf(t);a.qty+=t.items.reduce((n,i)=>n+i.qty,0);a.due+=outstanding(t);if(!paymentKnown(t))a.unknown++}return a}
function groupSales(tx,key,units=false){const m=new Map();for(const t of tx){if(t.voided)continue;let remaining=revenue(t),subtotal=sub(t);t.items.forEach((i,j)=>{const share=j===t.items.length-1?remaining:subtotal?Math.floor(revenue(t)*i.price*i.qty/subtotal):0;remaining-=share;let name=key(i)||'Tidak tercatat';m.set(name,(m.get(name)||0)+(units?i.qty:share))})}return [...m].sort((a,b)=>b[1]-a[1])}
const CHART_COLORS=['#d86b8d','#8f5b9f','#ba88c8','#e8a9bb','#69588f','#ad577d','#a89ac8'];
const numberFmt=n=>Number(n).toLocaleString('id-ID');
const compact=n=>{const a=Math.abs(n),sign=n<0?'−':'';return sign+(a>=1e9?(a/1e9).toLocaleString('id-ID',{maximumFractionDigits:1})+' M':a>=1e6?(a/1e6).toLocaleString('id-ID',{maximumFractionDigits:1})+' jt':a>=1e3?(a/1e3).toLocaleString('id-ID',{maximumFractionDigits:1})+' rb':numberFmt(a))};
const monthKey=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');
const monthLabel=k=>new Date(k+'-01T12:00:00').toLocaleDateString('id-ID',{month:'short',year:'2-digit'});
const monthDate=k=>new Date(Number(k.slice(0,4)),Number(k.slice(5,7))-1,1,12);
function monthBuckets(tx,start,end){
 const first=monthDate(start),last=monthDate(end),out=[],cursor=new Date(first);
 // Keep a bounded chart range without omitting transactions from selected totals.
 while(cursor<=last&&out.length<300){const k=monthKey(cursor);out.push({label:monthLabel(k),key:k,...summarize(tx.filter(t=>t.date.startsWith(k)))});cursor.setMonth(cursor.getMonth()+1)}
 return out;
}
function monthlyStats(tx){const now=new Date(),end=monthKey(now),start=monthKey(new Date(now.getFullYear(),now.getMonth()-11,1,12));return monthBuckets(tx,start,end)}
function trendBuckets(tx,p){
 if(p==='all'){const dates=tx.map(t=>t.date.slice(0,7)).sort(),end=dates.at(-1)||monthKey(new Date()),last=monthDate(end),limit=monthKey(new Date(last.getFullYear(),last.getMonth()-23,1,12)),start=dates[0]&&dates[0]>limit?dates[0]:limit;return {buckets:monthBuckets(tx,start,end),scope:'Bulanan · maksimal 24 bulan terbaru'}}
 const n=p==='7'?7:6,step=p==='7'?1:5;return {buckets:Array.from({length:n},(_,j)=>{const k=past((n-j)*step-1),end=past((n-j-1)*step);return {label:new Date(k+'T12:00:00').toLocaleDateString('id-ID',{day:'numeric',month:'short'}),key:k,...summarize(tx.filter(t=>t.date>=k&&t.date<=end))}}),scope:step===1?'Harian · 7 hari':'Per 5 hari · 30 hari'}
}
function svgPlot(buckets,series,{mode='line',money=true}={}){
 if(!buckets.length)return '<div class="empty">Belum ada data.</div>';
 const w=320,h=176,L=46,R=12,T=12,B=30,iw=w-L-R,ih=h-T-B,vals=buckets.flatMap(b=>series.map(s=>Number(b[s.key])||0)),rawMin=Math.min(0,...vals),rawMax=Math.max(0,...vals);
 let span=rawMax-rawMin||1,unit=Math.pow(10,Math.floor(Math.log10(span/3))),step=[1,2,2.5,5,10].map(n=>n*unit).find(n=>n>=span/3)||unit*10;if(!money)step=Math.max(1,Math.ceil(step));
 let lo=Math.floor(rawMin/step)*step,hi=Math.ceil(rawMax/step)*step;if(hi===lo)hi=lo+step;
 const X=i=>mode==='bars'?L+iw*(i+.5)/buckets.length:buckets.length===1?L+iw/2:L+iw*i/(buckets.length-1),Y=v=>T+(hi-v)/(hi-lo)*ih,zero=Y(0),label=(v)=>money?compact(v):compact(v);
 const grid=[];for(let v=lo,j=0;v<=hi+step*.001&&j<12;v+=step,j++){const y=Y(v);grid.push('<line x1="'+L+'" x2="'+(w-R)+'" y1="'+y+'" y2="'+y+'" class="'+(v===0?'plot-zero':'plot-grid')+'"/><text x="'+(L-5)+'" y="'+(y+3)+'" text-anchor="end" class="plot-axis">'+esc(label(Math.round(v)))+'</text>')}
 let shapes='';for(const [si,s] of series.entries()){const points=buckets.map((b,i)=>[X(i),Y(b[s.key]),b]);const path=points.map(([x,y],i)=>(i?'L':'M')+x.toFixed(2)+' '+y.toFixed(2)).join(' ');
 if(mode==='area')shapes+='<path d="'+path+' L'+points.at(-1)[0]+' '+zero+' L'+points[0][0]+' '+zero+' Z" fill="'+s.color+'" fill-opacity=".19"/>';
 if(mode==='bars'){const bw=Math.min(20,iw/buckets.length*.58);shapes+=points.map(([x,y,b])=>'<rect x="'+(x-bw/2)+'" y="'+Math.min(y,zero)+'" width="'+bw+'" height="'+Math.abs(zero-y)+'" rx="3" fill="'+s.color+'"><title>'+esc(b.label+': '+(money?rp(b[s.key]):numberFmt(b[s.key])))+'</title></rect>').join('')}
 else shapes+='<path d="'+path+'" stroke="'+s.color+'" stroke-width="2.8" fill="none" stroke-linejoin="round" stroke-linecap="round"/>'+points.map(([x,y,b])=>'<circle cx="'+x+'" cy="'+y+'" r="'+(buckets.length>16?2:3)+'" fill="'+s.color+'"><title>'+esc(b.label+' · '+s.label+': '+(money?rp(b[s.key]):numberFmt(b[s.key])))+'</title></circle>').join('');
 }
 const stride=Math.max(1,Math.ceil(buckets.length/5)),axis=buckets.map((b,i)=>i%stride===0||i===buckets.length-1?'<text x="'+X(i)+'" y="'+(h-9)+'" text-anchor="'+(i===0?'start':i===buckets.length-1?'end':'middle')+'" class="plot-axis">'+esc(b.label)+'</text>':'').join('');
 return '<div class="plot"><svg viewBox="0 0 '+w+' '+h+'" role="img" aria-label="'+esc(series.map(s=>s.label).join(' dan '))+'">'+grid.join('')+shapes+axis+'</svg></div>'
}
function chartLegend(series){return '<div class="visual-legend">'+series.map(s=>'<span><i style="background:'+s.color+'"></i>'+esc(s.label)+'</span>').join('')+'</div>'}
function valueBlock(v,caption){return '<div class="widget-value">'+v+'</div><div class="widget-caption">'+esc(caption)+'</div>'}
function donutChart(list){const data=list.filter(x=>x[1]>0),sum=data.reduce((n,x)=>n+x[1],0);if(!sum)return '<div class="empty chart-empty">Belum ada omzet di periode ini.</div>';let pos=0;const colors=data.map((x,i)=>{const start=pos;pos+=x[1]/sum*100;return CHART_COLORS[i%CHART_COLORS.length]+' '+start+'% '+pos+'%'});return '<div class="donut-wrap"><div class="donut-chart" style="background:conic-gradient('+colors.join(',')+')"><div><b>'+data.length+'</b><small>kategori</small></div></div><div class="donut-legend">'+data.map(([name,v],i)=>'<div><i style="background:'+CHART_COLORS[i%CHART_COLORS.length]+'"></i><span>'+esc(name)+'</span><b>'+rp(v)+' <small>· '+Math.round(v/sum*100)+'%</small></b></div>').join('')+'</div></div>'}
function columnChart(list){if(!list.length)return '<div class="empty chart-empty">Belum ada penjualan.</div>';const max=Math.max(1,...list.map(x=>x[1]));return '<div class="column-chart">'+list.map(([name,v],i)=>'<div class="column-item" title="'+esc(name+': '+rp(v))+'"><small>'+compact(v)+'</small><div class="column-track"><i style="height:'+Math.max(0,v/max*100)+'%;background:'+CHART_COLORS[i%CHART_COLORS.length]+'"></i></div><span>'+esc(name)+'</span></div>').join('')+'</div><div class="column-values">'+list.map(([name,v])=>'<span>'+esc(name)+' <b>'+rp(v)+'</b></span>').join('')+'</div>'}
function rankChart(list){if(!list.length)return '<div class="empty chart-empty">Belum ada produk terjual.</div>';let max=Math.max(1,...list.map(x=>x[1]));return '<div class="rank-chart">'+list.map(([name,v],i)=>'<div class="rank-row"><div><span>'+esc(name)+'</span><b>'+numberFmt(v)+' pcs</b></div><div class="rank-track"><i style="width:'+v/max*100+'%;background:'+CHART_COLORS[i%CHART_COLORS.length]+'"></i></div></div>').join('')+'</div>'}
function marginChart(a){const m=a.revenue?a.profit/a.revenue*100:null,v=m==null?0:Math.max(0,Math.min(100,m)),value=m==null?'—':m.toLocaleString('id-ID',{maximumFractionDigits:1})+'%';return '<div class="margin-layout"><div class="margin-ring" style="--margin:'+v+'%;--arc:'+(a.profit<0?'#c25072':'#8f5b9f')+'"><div><b>'+value+'</b><small>Margin kotor</small></div></div><div class="margin-facts"><div><small>Omzet</small><b>'+rp(a.revenue)+'</b></div><div><small>Harga pokok</small><b>'+rp(a.cost)+'</b></div><div><small>'+(a.profit<0?'Rugi kotor':'Laba kotor')+'</small><b class="'+(a.profit<0?'negative-text':'')+'">'+rp(a.profit)+'</b></div></div></div><small class="widget-caption">Belum dikurangi biaya operasional.</small>'}
let widgetIndex=0;
function widgetMove(n){let el=document.getElementById('widgetTrack');if(!el)return;el.children[Math.max(0,Math.min(n,el.children.length-1))]?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'nearest',inline:'start'})}
function widgetScroll(el){const items=Array.from(el.children);if(!items.length)return;let i=items.reduce((best,x,j)=>Math.abs(x.offsetLeft-items[0].offsetLeft-el.scrollLeft)<Math.abs(items[best].offsetLeft-items[0].offsetLeft-el.scrollLeft)?j:best,0);widgetIndex=i;document.querySelectorAll('#widgetDots button').forEach((b,j)=>{b.classList.toggle('on',i===j);b.setAttribute('aria-current',i===j?'true':'false')});const counter=document.getElementById('widgetCounter');if(counter)counter.textContent=(i+1)+' / '+items.length}
function dashboardWidgets(tx,p){
 const a=summarize(tx),trend=trendBuckets(tx,p),monthly=monthlyStats(db.tx.filter(t=>!t.voided&&t.date<=day())),count=monthly.reduce((n,x)=>n+x.count,0),qty=monthly.reduce((n,x)=>n+x.qty,0),sales=[{key:'revenue',label:'Omzet',color:'#d86b8d'},{key:'profit',label:'Laba kotor',color:'#8f5b9f'}],gross=[sales[1]],counts=[{key:'count',label:'Transaksi',color:'#8f5b9f'}],units=[{key:'qty',label:'Unit terjual',color:'#d86b8d'}],periodName=p==='all'?'Semua waktu':p+' hari terakhir';
 const cards=[
 ['Tren penjualan',trend.scope,valueBlock(rp(a.revenue),'Omzet · '+periodName)+svgPlot(trend.buckets,sales)+chartLegend(sales)],
 ['Jumlah produk terjual','12 bulan terakhir',valueBlock(numberFmt(qty)+' pcs','Unit terjual')+svgPlot(monthly,units,{money:false})+chartLegend(units)],
 ['Jumlah transaksi','12 bulan terakhir',valueBlock(numberFmt(count),'Catatan aktif')+svgPlot(monthly,counts,{mode:'bars',money:false})+chartLegend(counts)],
 ['Produk terlaris',periodName,valueBlock(numberFmt(a.qty)+' pcs','Total unit · 5 produk teratas')+rankChart(groupSales(tx,i=>i.name,true).slice(0,5))],
 ['Omzet per kategori',periodName,valueBlock(rp(a.revenue),'Total penjualan bersih')+donutChart(groupSales(tx,i=>i.category))],
 ['Omzet per brand',periodName,valueBlock(rp(a.revenue),'Top 6 brand menurut omzet')+columnChart(groupSales(tx,i=>i.brand).slice(0,6))],
 ['Margin kotor',periodName,marginChart(a)],
 ['Laba kotor',trend.scope,valueBlock(rp(a.profit),'Omzet − harga pokok · '+periodName)+svgPlot(trend.buckets,gross,{mode:'area'})+chartLegend(gross)],
 ];
 widgetIndex=0;
 return '<section class="widgets"><div class="section-head"><div><h2>Insight penjualan</h2><small class="widget-counter" id="widgetCounter">1 / '+cards.length+'</small></div><div class="widget-arrows"><button aria-label="Widget sebelumnya" onclick="widgetMove(widgetIndex-1)">‹</button><button aria-label="Widget berikutnya" onclick="widgetMove(widgetIndex+1)">›</button></div></div><div id="widgetTrack" class="widget-track" onscroll="widgetScroll(this)" tabindex="0" aria-label="Geser untuk melihat semua chart">'+cards.map(([name,scope,body])=>'<article class="card widget"><div class="widget-head"><h3>'+esc(name)+'</h3><small>'+esc(scope)+'</small></div><div class="widget-body">'+body+'</div></article>').join('')+'</div><div id="widgetDots" class="widget-dots">'+cards.map(([name],i)=>'<button class="'+(!i?'on':'')+'" aria-label="'+esc(name)+'" aria-current="'+(!i)+'" onclick="widgetMove('+i+')"></button>').join('')+'</div></section>'
}
