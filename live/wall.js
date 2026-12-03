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
function cctvCard(c){
 return '<div class="cam-card" data-id="'+esc(c.id)+'"'+(c.url?' data-url="'+esc(c.url)+'"':' data-gits="'+esc(c.id)+'"')+' style="position:relative;background:#000;border-radius:10px;overflow:hidden">'
 +'<div style="position:relative;padding-top:56.25%"><video muted playsinline autoplay style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover"></video>'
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
function showOff(card,msg){
 const off=card.querySelector('.cam-off');if(!off)return;
 off.style.display='flex';off.textContent=msg||'일시 송출 중단 — 탭하면 재시도';
}
// HLS attach + fatal 오류 시 1회 재시도, 그래도 실패하면 오버레이 표시
function attachHls(card,v,url,attempt){
 if(card._hls){try{card._hls.destroy();}catch(_){}}
 card._hls=null;
 const h=new Hls({maxBufferLength:8});card._hls=h;
 h.on(Hls.Events.ERROR,(e,d)=>{
  if(!d||!d.fatal)return;
  if(attempt<1){setTimeout(()=>{try{attachHls(card,v,url,attempt+1);}catch(_){showOff(card);}},4000);return;}
  showOff(card);
 });
 h.loadSource(url);h.attachMedia(v);
 v.muted=true;v.play().catch(()=>{});
 // 25초 내 첫 프레임이 없으면 1회 재연결
 setTimeout(()=>{
  if(v.readyState<2&&attempt<1){try{h.destroy();}catch(_){}attachHls(card,v,url,attempt+1);}
 },25000);
}
function playHls(video,url,card,attempt){
 // MSE(hls.js) 우선 — canPlayType('maybe')를 반환하지만 실제 HLS 디코딩이
 // 안 되는 브라우저에서 "미디어를 재생할 수 없습니다"가 뜨는 문제 방지.
 // 네이티브 HLS는 MSE가 없는 Safari 등에서만 사용.
 ensureHls(H=>{
  if(H&&H.isSupported()){attachHls(card,video,url,attempt||0);return;}
  if(video.canPlayType('application/vnd.apple.mpegurl')){
   video.muted=true;
   video.addEventListener('error',()=>{if(attempt<1)playHls(video,url,card,(attempt||0)+1);else showOff(card);},{once:true});
   video.src=url;video.play().catch(()=>{});return;
  }
  showOff(card,'이 브라우저는 실시간 영상을 지원하지 않습니다');
 });
}
function renderHlsWall(elId,cams){
 const wall=document.getElementById(elId);if(!wall)return;
 if(!Array.isArray(cams)||!cams.length){wall.innerHTML='<p style="color:#999">표시할 카메라가 없습니다.</p>';return;}
 wall.innerHTML=cams.map(cctvCard).join('');
 const io=new IntersectionObserver(es=>{es.forEach(e=>{if(e.isIntersecting){startCam(e.target);io.unobserve(e.target);}})},{rootMargin:'300px'});
 document.querySelectorAll('#'+elId+' .cam-card').forEach(d=>io.observe(d));
 async function startCam(card){
  const v=card.querySelector('video'),off=card.querySelector('.cam-off');
  // 카드 클릭 확대는 lightbox.js가 처리 — 오버레이 클릭은 재시도로 사용
  if(!card._retryBound){card._retryBound=true;off.addEventListener('click',e=>{e.stopPropagation();card._retried=false;startCam(card);});}
  off.style.display='none';off.textContent='송출 준비 중…';
  try{
   const url=await resolveStream(card);
   playHls(v,url,card,0);
   // 서명 URL은 2시간 유효 — 100분 후 새로 발급
   if(card.dataset.gits)clearTimeout(card._rt),card._rt=setTimeout(async()=>{try{if(card._hls)card._hls.destroy();const u2=await resolveStream(card);playHls(v,u2,card,0);}catch(e){}},100*60*1000);
  }catch(e){showOff(card);}
 }
}
async function initHlsWall(elId,jsonUrl){
 let cams;try{cams=await(await fetch(jsonUrl)).json();}catch(e){const w=document.getElementById(elId);if(w)w.innerHTML='<p style="color:#999">카메라 목록을 불러오지 못했습니다.</p>';return;}
 renderHlsWall(elId,cams);
}
