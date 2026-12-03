// 공통 라이브 CCTV 월 렌더러 — hls.js는 이 파일이 필요 시 자동 로드
// initHlsWall(elId, jsonUrl, mode): mode 'url'=cams[].url 직접, 'gits'=worker /gits?hls=id
const CCTV_PROXY='https://jeju-cctv-proxy.jaehoonlee80.workers.dev';
// wall.js는 /live/ 아래에 있음 → ../lib/hls.min.js 우선, 절대경로 폴백
const HLS_LIBS=['../lib/hls.min.js','/familytrip/lib/hls.min.js'];
function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');}
// hls.js 지연 로더 — 페이지가 lib을 include하지 않아도 동작. 실패 시 cb(null).
let _hlsQ=null;
function ensureHls(cb){
 if(window.Hls){cb(window.Hls);return;}
 if(_hlsQ){_hlsQ.push(cb);return;}
 _hlsQ=[cb];
 (function next(i){
  if(i>=HLS_LIBS.length){var q=_hlsQ;_hlsQ=null;q.forEach(function(f){f(null);});return;}
  var s=document.createElement('script');s.src=HLS_LIBS[i];s.async=true;
  s.onload=function(){var q=_hlsQ;_hlsQ=null;q.forEach(function(f){f(window.Hls||null);});};
  s.onerror=function(){next(i+1);};
  document.head.appendChild(s);
 })(0);
}
// 동시 라이브 스트림 상한 — 100+ 카메라 페이지에서 브라우저 호스트당 연결 수
// 제한(HTTP/1.1 ≈6)과 서버 부하로 전체가 죽는 것을 방지. 슬롯은 뷰포트 기반
// suspend/resume과 함께 사용.
const MAX_LIVE=6;
let _liveN=0;const _liveQ=[];
function slotAcquire(fn){if(_liveN<MAX_LIVE){_liveN++;fn();}else{_liveQ.push(fn);}}
function slotRelease(){_liveN=Math.max(0,_liveN-1);const n=_liveQ.shift();if(n){_liveN++;n();}}
function cctvCard(c){
 var img=c.snap?'<img class="cam-img" data-snap="'+esc(c.snap)+'" alt="" loading="lazy" onerror="this.style.visibility=\'hidden\'" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover">':'';
 return '<div class="cam-card" data-id="'+esc(c.id)+'"'+(c.url?' data-url="'+esc(c.url)+'"':' data-gits="'+esc(c.id)+'"')+' style="position:relative;background:#000;border-radius:10px;overflow:hidden">'
 +'<div style="position:relative;padding-top:56.25%">'+img+'<video muted playsinline autoplay style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;background:transparent"></video>'
 +'<div class="cam-off" style="position:absolute;inset:0;display:none;align-items:center;justify-content:center;background:rgba(0,0,0,.55);color:#fff;font-size:12px;text-align:center;padding:8px;cursor:pointer">송출 준비 중…</div>'
 +'<span style="position:absolute;left:8px;bottom:8px;background:rgba(0,0,0,.7);color:#fff;font-size:12px;padding:3px 8px;border-radius:6px">'+(c.area?esc(c.area)+' · ':'')+esc(c.name)+'</span></div></div>';
}
async function resolveStream(card){
 if(card.dataset.url)return card.dataset.url;
 const r=await fetch(CCTV_PROXY+'/gits?hls='+card.dataset.gits);
 const j=await r.json();
 if(!j.url)throw new Error('no stream');
 return j.url;
}
function cardImg(card){return card.querySelector('.cam-img');}
function cardVideo(card){return card.querySelector('video');}
function showOff(card,msg){
 const off=card.querySelector('.cam-off');if(!off)return;
 off.style.display='flex';off.textContent=msg||'일시 송출 중단 — 탭하면 재시도';
}
// 영구 실패: 슬롯 반환 + 비디오 숨기고 스냅샷(없으면 검정+라벨) 노출
function deadCard(card,msg){
 if(card._dead)return;card._dead=true;card._state='dead';
 releaseSlot(card);
 const v=cardVideo(card);if(v)v.style.display='none';
 showOff(card,msg||'송출 일시 중단 — 탭하면 재시도');
}
function releaseSlot(card){if(card._slot){card._slot=false;slotRelease();}}
function acquireSlot(card,fn){
 // 큐 대기 중 suspend/dead/재시도로 상태가 바뀌었거나 이미 슬롯을 잡은
 // 중복 큐 엔트리면 슬롯을 다음 대기자로 넘긴다.
 slotAcquire(()=>{
  if(card._state!=='starting'||card._slot){slotRelease();return;}
  card._slot=true;fn();
 });
}
// HLS attach + fatal 오류 시 1회 재시도, 그래도 실패하면 스냅샷 폴백
function attachHls(card,v,url,attempt){
 if(card._state==='suspended'||card._state==='dead'||!v.isConnected)return;
 if(card._hls){try{card._hls.destroy();}catch(_){}}
 card._hls=null;
 const h=new Hls({maxBufferLength:8});card._hls=h;
 h.on(Hls.Events.ERROR,(e,d)=>{
  if(!d||!d.fatal)return;
  if(attempt<1){setTimeout(()=>{if(card._state!=='live')return;try{attachHls(card,v,url,attempt+1);}catch(_){deadCard(card);}},4000);return;}
  deadCard(card);
 });
 h.loadSource(url);h.attachMedia(v);
 v.muted=true;v.play().catch(()=>{});
 // 25초 내 첫 프레임이 없으면 1회 재연결, 재시도도 실패하면 스냅샷 폴백
 setTimeout(()=>{
  if(card._state!=='live')return;
  if(v.readyState<2){
   if(attempt<1){try{h.destroy();}catch(_){}attachHls(card,v,url,attempt+1);}
   else deadCard(card);
  }
 },25000);
}
function playHls(video,url,card,attempt){
 // MSE(hls.js) 우선 — canPlayType('maybe')를 반환하지만 실제 HLS 디코딩이
 // 안 되는 브라우저에서 "미디어를 재생할 수 없습니다"가 뜨는 문제 방지.
 // 네이티브 HLS는 MSE가 없는 Safari 등에서만 사용.
 ensureHls(H=>{
  if(card._dead)return;
  if(H&&H.isSupported()){attachHls(card,video,url,attempt||0);return;}
  if(video.canPlayType('application/vnd.apple.mpegurl')){
   video.muted=true;
   video.addEventListener('error',()=>{if(card._state!=='live')return;if(attempt<1)playHls(video,url,card,(attempt||0)+1);else deadCard(card);},{once:true});
   video.src=url;video.play().catch(()=>{});return;
  }
  deadCard(card,'이 브라우저는 실시간 영상을 지원하지 않습니다 — 스냅샷 표시 중');
 });
}
function suspendCam(card){
 // 뷰포트 이탈 → 스트림 중단, 슬롯 반환, 스냅샷으로 대체 (재진입 시 재시작)
 if(card._state!=='live'&&card._state!=='starting')return;
 card._state='suspended';
 if(card._hls){try{card._hls.destroy();}catch(_){}card._hls=null;}
 const v=cardVideo(card);if(v){try{v.pause();}catch(_){}v.removeAttribute('src');try{v.load();}catch(_){}}
 releaseSlot(card);
}
function resumeCam(card){
 if(card._state==='live'||card._state==='starting'||card._state==='dead')return;
 startCam(card);
}
function startCam(card){
 if(card._state==='live'||card._state==='starting'||card._state==='dead')return;
 card._state='starting';card._dead=false;
 const v=cardVideo(card),off=card.querySelector('.cam-off');
 if(v)v.style.display='';
 // 카드 클릭 확대는 lightbox.js가 처리 — 오버레이 클릭은 재시도로 사용
 if(!card._retryBound){card._retryBound=true;off.addEventListener('click',e=>{e.stopPropagation();card._dead=false;card._state='new';startCam(card);});}
 off.style.display='none';off.textContent='송출 준비 중…';
 acquireSlot(card,async()=>{
  if(card._state!=='starting')return; // 대기 중 suspend/dead 됨
  try{
   const url=await resolveStream(card);
   if(card._state!=='starting'){releaseSlot(card);return;}
   card._state='live';
   playHls(v,url,card,0);
   // 서명 URL은 2시간 유효 — 100분 후 새로 발급
   if(card.dataset.gits)clearTimeout(card._rt),card._rt=setTimeout(async()=>{if(card._state!=='live')return;try{if(card._hls)card._hls.destroy();const u2=await resolveStream(card);if(card._state==='live')playHls(v,u2,card,0);}catch(e){}},100*60*1000);
  }catch(e){deadCard(card);}
 });
}
function renderHlsWall(elId,cams){
 const wall=document.getElementById(elId);if(!wall)return;
 if(!Array.isArray(cams)||!cams.length){wall.innerHTML='<p style="color:#999">표시할 카메라가 없습니다.</p>';return;}
 const list=cams.filter(Boolean);
 if(!list.length){wall.innerHTML='<p style="color:#999">표시할 카메라가 없습니다.</p>';return;}
 try{wall.innerHTML=list.map(cctvCard).join('');}catch(e){wall.innerHTML='<p style="color:#999">카메라 목록을 표시하지 못했습니다.</p>';return;}
 // 스냅샷 이미지 60초 주기 갱신 (서버 측 10분 cron보다 촉촉하게)
 const snapImgs=wall.querySelectorAll('.cam-img[data-snap]');
 function refreshSnaps(){var t='?v='+Math.floor(Date.now()/60000);snapImgs.forEach(function(im){var s=im.dataset.snap.split('?')[0];im.style.visibility='';im.src=s+t;});}
 if(snapImgs.length){refreshSnaps();setInterval(refreshSnaps,60000);}
 // IntersectionObserver 미지원 구형 브라우저 폴백 — 보이는 것만 순차 시작
 const cards=Array.prototype.slice.call(wall.querySelectorAll('.cam-card'));
 cards.forEach(function(d){d._state='new';});
 // 카드 어디를 눌러도 라이트박스가 열리도록 명시적 클릭 핸들러
 // (video/img 외 영역·라벨 클릭 시 document 캡처 리스너가 타겟을 못 잡는 문제 방지)
 cards.forEach(function(d){
  d.style.cursor='pointer';
  d.addEventListener('click',function(e){
   if(e.target.closest&&e.target.closest('.cam-off'))return; // 재시도 오버레이는 자체 핸들러
   var v=cardVideo(d),im=cardImg(d);
   if(v&&v.style.display!=='none'&&v.readyState>0){v.click();return;}
   if(im&&im.src){im.click();return;}
   if(v)v.click();
  });
 });
 if('IntersectionObserver' in window){
  const io=new IntersectionObserver(es=>{es.forEach(e=>{
   if(e.isIntersecting){resumeCam(e.target);}
   else{suspendCam(e.target);}
  })},{rootMargin:'250px'});
  cards.forEach(d=>io.observe(d));
 }else{
  // 폴백: 상위 MAX_LIVE개만 즉시 시작, 나머지는 스크롤 없이 순차 큐잉
  cards.forEach((d,i)=>{if(i<MAX_LIVE)startCam(d);});
 }
}
async function initHlsWall(elId,jsonUrl){
 let cams;try{cams=await(await fetch(jsonUrl)).json();}catch(e){const w=document.getElementById(elId);if(w)w.innerHTML='<p style="color:#999">카메라 목록을 불러오지 못했습니다.</p>';return;}
 renderHlsWall(elId,cams);
}
