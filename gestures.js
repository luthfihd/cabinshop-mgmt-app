/* Touch gestures: sheet handle, draggable dock lens, pull-to-refresh. */
(() => {
 const modal=document.getElementById('modal'),bg=document.getElementById('modalBg'),dock=document.getElementById('glassToolbar'),lens=document.getElementById('glassLens');
 let sheet=null;
 modal.addEventListener('pointerdown',e=>{if(e.button!==0||!e.target.closest('.sheet-handle,.modal-top'))return;sheet={id:e.pointerId,y:e.clientY,dy:0};modal.setPointerCapture(e.pointerId);modal.classList.add('dragging')});
 modal.addEventListener('pointermove',e=>{if(sheet?.id!==e.pointerId)return;sheet.dy=Math.max(0,e.clientY-sheet.y);modal.style.transform='translateY('+sheet.dy+'px)'});
 function endSheet(e){if(sheet?.id!==e.pointerId)return;const close=e.type==='pointerup'&&sheet.dy>Math.min(100,modal.offsetHeight*.22);sheet=null;modal.classList.remove('dragging');modal.style.transform='';if(close)closeModal()}
 modal.addEventListener('pointerup',endSheet);modal.addEventListener('pointercancel',endSheet);
 modal.addEventListener('keydown',e=>{if(e.target.closest('.sheet-handle')&&['Enter',' '].includes(e.key)){e.preventDefault();closeModal()}});
 let contentPull=null;
 modal.addEventListener('touchstart',e=>{const content=e.target.closest('.sheet-content');if(!content||content.scrollTop>0||e.touches.length!==1||e.target.closest('input,select,textarea,button,a'))return;contentPull={x:e.touches[0].clientX,y:e.touches[0].clientY,dy:0,content}},{passive:true});
 modal.addEventListener('touchmove',e=>{if(!contentPull||e.touches.length!==1){contentPull=null;modal.classList.remove('dragging');modal.style.transform='';return}const p=contentPull,t=e.touches[0],dy=t.clientY-p.y,dx=t.clientX-p.x;if(dy<0||Math.abs(dx)>Math.abs(dy)||p.content.scrollTop>0){contentPull=null;modal.classList.remove('dragging');modal.style.transform='';return}if(dy>12){if(e.cancelable)e.preventDefault();p.dy=dy;modal.classList.add('dragging');modal.style.transform='translateY('+dy+'px)'}},{passive:false});
 const endContent=e=>{if(!contentPull)return;const close=contentPull.dy>100&&e.type==='touchend';contentPull=null;modal.classList.remove('dragging');modal.style.transform='';if(close)closeModal()};
 modal.addEventListener('touchend',endContent,{passive:true});modal.addEventListener('touchcancel',endContent,{passive:true});
 let drag=null,suppress=0;
 dock.addEventListener('pointerdown',e=>{if(e.button!==0)return;drag={id:e.pointerId,x:e.clientX,active:false};});
 dock.addEventListener('pointermove',e=>{if(drag?.id!==e.pointerId)return;if(!drag.active&&Math.abs(e.clientX-drag.x)>8){drag.active=true;dock.setPointerCapture(e.pointerId);dock.classList.add('lens-drag')}if(drag.active){const r=dock.getBoundingClientRect();const index=Math.max(0,Math.min(3,((e.clientX-r.left-5)/(r.width-10))*4-.5));lens.style.setProperty('--active',index);drag.index=Math.round(index)}});
 const endDock=e=>{if(drag?.id!==e.pointerId)return;const d=drag;drag=null;dock.classList.remove('lens-drag');if(d.active){suppress=Date.now()+350;if(e.type==='pointerup')go(dockNavs[d.index??0][0]);else nav()}};
 dock.addEventListener('pointerup',endDock);dock.addEventListener('pointercancel',endDock);
 dock.addEventListener('click',e=>{if(Date.now()<suppress){e.preventDefault();e.stopImmediatePropagation()}},true);
 const pull=document.createElement('div');pull.className='pull-indicator';pull.setAttribute('aria-hidden','true');pull.innerHTML='<span class="brand-spinner"></span><span>Tarik untuk segarkan</span>';document.body.appendChild(pull);
 let start=null;
 document.addEventListener('touchstart',e=>{if(e.touches.length!==1||e.touches[0].clientX<26||window.scrollY>1||bg.classList.contains('open')||e.target.closest('input,select,textarea,button,.dock,.widget-track,.tabs,.category-chips')||!canRefreshCloud())return;start={x:e.touches[0].clientX,y:e.touches[0].clientY,dy:0};},{passive:true});
 document.addEventListener('touchmove',e=>{if(!start||e.touches.length!==1){start=null;pull.style.transform='';return}const t=e.touches[0],dx=t.clientX-start.x,dy=t.clientY-start.y;if(dy<0||Math.abs(dx)>Math.abs(dy)||window.scrollY>1||bg.classList.contains('open')){start=null;pull.style.transform='';return}if(dy>12){if(e.cancelable)e.preventDefault();start.dy=dy;pull.style.transform='translate(-50%,'+Math.min(75,dy*.55)+'px)';pull.lastChild.textContent=dy>=85?'Lepas untuk segarkan':'Tarik untuk segarkan'}},{passive:false});
 const endPull=e=>{const refresh=!!start&&start.dy>=85&&e.type==='touchend';start=null;pull.style.transform='';if(refresh)refreshCloud(true)};
 document.addEventListener('touchend',endPull,{passive:true});document.addEventListener('touchcancel',endPull,{passive:true});
 // In-app iOS-inspired back swipe. Ignore overlays and controls; browser accessibility may override zoom settings.
 const backCue=document.createElement('div');backCue.className='back-cue';backCue.setAttribute('aria-hidden','true');backCue.textContent='‹';document.body.appendChild(backCue);
 let back=null;
 const blocked=e=>bg.classList.contains('open')||document.getElementById('fabScrim')?.classList.contains('open')||syncSaving||syncRefreshing||!canGoBack()||e.target.closest('input,select,textarea,button,.dock,.widget-track,.tabs,.category-chips,.picker-results,.invoice-table-wrap');
 document.addEventListener('touchstart',e=>{const t=e.touches[0];if(e.touches.length!==1||t.clientX>26||blocked(e))return;back={x:t.clientX,y:t.clientY,dx:0,active:false}}, {passive:true});
 document.addEventListener('touchmove',e=>{if(e.touches.length>1){back=null;backCue.style.opacity='0';if(e.cancelable)e.preventDefault();return}if(!back)return;const t=e.touches[0],dx=t.clientX-back.x,dy=t.clientY-back.y;if(dx<0||(!back.active&&Math.abs(dy)>Math.max(10,dx*.8))){back=null;return}if(dx>12&&dx>Math.abs(dy)*1.2){back.active=true;back.dx=dx;start=null;pull.style.transform='';if(e.cancelable)e.preventDefault();backCue.style.opacity=String(Math.min(1,dx/55));backCue.style.transform='translateX('+Math.min(dx*.4,48)+'px)';document.getElementById('view').style.transform='translateX('+Math.min(dx*.15,22)+'px)'}},{passive:false});
 function endBack(e){const done=back?.active&&back.dx>=86&&e.type==='touchend';back=null;backCue.style.opacity='0';backCue.style.transform='';document.getElementById('view').style.transform='';if(done)backPage()}
 document.addEventListener('touchend',endBack,{passive:true});document.addEventListener('touchcancel',endBack,{passive:true});
 for(const type of ['gesturestart','gesturechange','gestureend'])document.addEventListener(type,e=>{if(e.cancelable)e.preventDefault()},{passive:false});
})();
