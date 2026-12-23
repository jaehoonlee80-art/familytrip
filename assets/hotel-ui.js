/* assets/hotel-ui.js — 호텔 섹션 공용 UI (2026-12-23)
   배지 · 목적 필터 · 예약 전 체크포인트 카드 · 다중 OTA 공식 검색 링크 · 나란히 비교 · 공정위 문구.
   의존성 없음. 응답에 없는 값은 지어내지 않고 '미표기'로 표시한다. */
(function () {
  'use strict';
  var DISCLOSURE_1 = '세시간전 크리에이터 활동을 통해 수익이 발생하는 링크가 포함되어 있습니다. 해당 링크를 통해 상품을 구매할 경우 수수료가 지급됩니다.';
  var DISCLOSURE_3 = '이 콘텐츠에는 수수료를 지급받는 제휴링크가 포함 되어 있습니다.';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function won(n) { return '₩' + Number(n || 0).toLocaleString('ko-KR'); }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function nightsBetween(ci, co) {
    if (!ci || !co) return 1;
    var a = new Date(ci + 'T00:00:00'), b = new Date(co + 'T00:00:00');
    var n = Math.round((b - a) / 864e5);
    return n > 0 ? n : 1;
  }

  // 목적 프리셋 — API 응답 필드(board/room/stars)만 사용
  var PRESETS = [
    { id: 'all', label: '전체', icon: '🏨', test: function () { return true; } },
    { id: 'kids', label: '아이 동반', icon: '👨‍👩‍👧', test: function (h) {
        return /조식|breakfast/i.test(h.board || '') || /패밀리|트리플|쿼드|스위트|family|triple|quad|suite/i.test(h.room || '');
      } },
    { id: 'parents', label: '부모님·효도', icon: '🧓', test: function (h) {
        return isStar(h.stars, 5) || /조식|breakfast/i.test(h.board || '');
      } },
    { id: 'adult', label: '어른 휴양', icon: '🧘', test: function (h) {
        return isStar(h.stars, 4) || isStar(h.stars, 5);
      } }
  ];
  // h.stars 실제 응답: "0" / "3" / "4" 같은 숫자 문자열(또는 "5성급", "★★★★★")
  function isStar(v, n) {
    if (v == null) return false;
    var s = String(v).trim();
    if (!s) return false;
    if (/성/.test(s)) { var m = s.match(/\d+/); return m ? Number(m[0]) >= n : false; }
    var stars = (s.match(/★/g) || []).length;
    if (stars) return stars >= n;
    var num = Number(s);
    return isFinite(num) && num >= n;
  }
  function starsLabel(v) {
    var s = String(v == null ? '' : v).trim();
    if (!s || s === '0') return '미표기';
    if (/성|★/.test(s)) return s;
    var num = Number(s);
    return isFinite(num) && num > 0 ? num + '성급' : s;
  }
  function preset(id) { for (var i = 0; i < PRESETS.length; i++) if (PRESETS[i].id === id) return PRESETS[i]; return PRESETS[0]; }

  function filter(hs, id) {
    var p = preset(id);
    if (p.id === 'all') return hs.slice();
    return hs.filter(function (h) { return p.test(h); });
  }

  function checkpoint(h, nNites) {
    var rows = [
      ['요금제(조식)', h.board ? esc(h.board) : '미표기'],
      ['객실', h.room ? esc(String(h.room).slice(0, 30)) + (String(h.room).length > 30 ? '…' : '') : '미표기'],
      ['등급·구역', esc(starsLabel(h.stars)) + ' · ' + (h.zone ? esc(h.zone) : '미표기')],
      ['총액', '<b>' + won(h.price) + '</b> · ' + nNites + '박 · 1박 평균 ' + won(Math.round(h.price / nNites))]
    ];
    return '<div class="hc-cp"><div class="hc-cp-h">예약 전 체크포인트</div>' +
      rows.map(function (r) { return '<div class="hc-cp-r"><span class="k">' + r[0] + '</span><span class="v">' + r[1] + '</span></div>'; }).join('') +
      '<div class="hc-cp-note">인원 추가비·유아 특전·주차·수영장 운영은 실시간 요금 API에 없습니다 — 예약 화면에서 확인하세요.</div></div>';
  }

  function badges(h, isTop, who) {
    var out = '';
    if (isTop) out += '<span class="hc-bdg hc-bdg-low">🏆 이 조건 최저가</span>';
    var p = preset(who);
    if (p.id !== 'all' && p.test(h)) out += '<span class="hc-bdg hc-bdg-who">' + p.icon + ' ' + p.label + '</span>';
    var miss = 0;
    if (!h.board) miss++;
    if (!h.room) miss++;
    if (!h.zone) miss++;
    if (!isStar(h.stars, 1)) miss++;
    if (miss >= 2) out += '<span class="hc-bdg hc-bdg-warn">정보 확인 필요</span>';
    return out ? '<div class="hc-bdgs">' + out + '</div>' : '';
  }

  // ── 다중 OTA 공식 검색 링크 (제휴 ID·추적 코드 없는 일반 검색 URL, 수수료 미발생) ──
  function otaLinks(h, ctx) {
    if (!h || !h.name) return [];
    ctx = ctx || {};
    var city = String(ctx.city || '').trim();
    var q = (String(h.name) + (city ? ' ' + city : '')).trim();
    var qe = encodeURIComponent(q);
    var ci = ctx.checkin || '', co = ctx.checkout || '';
    var ad = String(ctx.adults || 2), rm = String(ctx.rooms || 1);
    var nn = nightsBetween(ci, co);
    var out = [];
    if (ci && co) {
      out.push({ id: 'booking', label: '부킹닷컴',
        url: 'https://www.booking.com/searchresults.ko.html?ss=' + qe + '&checkin=' + ci + '&checkout=' + co +
             '&group_adults=' + ad + '&no_rooms=' + rm + '&group_children=0' });
      out.push({ id: 'agoda', label: '아고다',
        url: 'https://www.agoda.com/ko-kr/?textToSearch=' + qe + '&checkIn=' + ci + '&checkOut=' + co +
             '&los=' + nn + '&rooms=' + rm + '&adults=' + ad });
      out.push({ id: 'trip', label: '트립닷컴',
        url: 'https://www.trip.com/hotels/list?searchWord=' + qe + '&checkin=' + ci + '&checkout=' + co +
             '&adult=' + ad + '&children=0&crn=' + rm });
    }
    out.push({ id: 'naver', label: '네이버', url: 'https://search.naver.com/search.naver?where=nexearch&query=' + encodeURIComponent(q + ' 숙박 예약') });
    out.push({ id: 'yanolja', label: '야놀자', url: 'https://www.yanolja.com/search?keyword=' + qe });
    return out;
  }

  function otaRow(h, ctx, title) {
    var links = otaLinks(h, ctx);
    if (!links.length) return '';
    return '<div class="hc-ota">' +
      '<span class="hc-ota-t">' + esc(title || '가격 비교 검색') + '</span>' +
      links.map(function (o) {
        return '<a class="hc-ota-a" href="' + esc(o.url) + '" target="_blank" rel="noopener" data-ota="' + esc(o.id) + '">' + esc(o.label) + '</a>';
      }).join('') +
      '<span class="hc-ota-note">공식 사이트 검색 링크(제휴 아님) · 실제 요금은 각 사이트에서 확인하세요</span></div>';
  }

  function card(h, i, nNites, who, isTop, ctx) {
    var st = starsLabel(h.stars);
    return '<div class="hc-card hpick" data-i="' + i + '"' + (h.bookUrl ? ' data-affiliate="1"' : '') + ' tabindex="0" role="button" aria-label="' + esc(h.name) + ' 선택">' +
      badges(h, isTop, who) +
      '<div class="hc-top">' + (h.photo ? '<img src="' + esc(h.photo) + '" loading="lazy" alt="" onerror="this.remove()">' : '') +
        '<div class="hc-tx"><div class="hc-nm">' + esc(h.name) + (st !== '미표기' ? ' <span class="hc-star">' + esc(st) + '</span>' : '') + '</div>' +
        '<div class="hc-sub">' + esc(h.zone || '-') + (h.room ? ' · ' + esc(String(h.room).slice(0, 28)) : '') + '</div></div>' +
        '<div class="hc-pr"><b>' + won(h.price) + '</b><span>' + nNites + '박 총액</span></div></div>' +
      checkpoint(h, nNites) +
      otaRow(h, ctx) +
      '<div class="hc-actions">' +
        '<button type="button" class="hc-cmp-btn" data-cmp="' + i + '" aria-pressed="false">⚖️ 나란히 비교</button>' +
        (h.bookUrl ? '<a class="hc-book hc-book-inline" href="' + esc(h.bookUrl) + '" target="_blank" rel="noopener sponsored">상세·예약 →</a>' : '') +
      '</div>' +
      '</div>';
  }

  function renderCards(hs, nNites, who, host, ctx, cmp) {
    var list = filter(hs, who);
    if (!list.length) return '<div class="hc-empty">이 조건에 맞는 숙소가 없습니다. \'전체\'로 보거나 날짜·인원을 바꿔보세요.</div>';
    return '<div class="hc-grid">' + list.map(function (h) {
      var i = hs.indexOf(h);
      return card(h, i, nNites, who, h === list[0], ctx, cmp);
    }).join('') + '</div>';
  }

  function summaryHtml(low, nNites, ctx) {
    var st = starsLabel(low.stars);
    return '<div class="hc-summary" id="h-summary">' +
      '<div class="hc-sum-label">🏆 이 조건 최저가</div>' +
      '<div class="hc-sum-main">' +
        '<span class="hc-sum-price">' + won(low.price) + '</span>' +
        '<span class="hc-sum-sub">총 숙박비(' + nNites + '박) · 1박 평균 ' + won(Math.round(low.price / nNites)) + ' · ' + esc(low.name) + '</span>' +
      '</div>' +
      '<div class="hc-sum-meta">' + esc(st) + (low.zone ? ' · ' + esc(low.zone) : '') + (low.board ? ' · ' + esc(low.board) : '') + '</div>' +
      '<div class="hc-sum-actions">' +
        '<button type="button" class="hc-cta-btn" onclick="HUI.lowestAlert()">🔔 이 최저가로 가격 알림 받기</button>' +
        '<span class="hc-sum-note">카드를 누르면 그 호텔만 알림으로 추적합니다. ⚖️ 버튼으로 2~3곳을 골라 나란히 비교할 수 있습니다.</span>' +
      '</div>' +
      otaRow(low, ctx, '이 호텔 가격 비교 검색') +
      '</div>';
  }

  var state = { who: 'all', hs: [], nNites: 1, host: null, compareHost: null, ctx: null, cmp: [] };

  function applySelectedStyle() {
    if (!state.host) return;
    var sel = window.__hpSel;
    state.host.querySelectorAll('.hpick').forEach(function (el) {
      var on = sel != null && +el.dataset.i === +sel;
      el.style.background = on ? '#d1fae5' : '';
      el.style.outline = on ? '2px solid #0f766e' : 'none';
    });
  }

  function paint() {
    if (!state.host) return;
    state.host.innerHTML = renderCards(state.hs, state.nNites, state.who, state.host, state.ctx, state.cmp);
    state.host.querySelectorAll('.hpick').forEach(function (el) {
      el.onclick = function (e) {
        if (e.target && e.target.closest && e.target.closest('a,button')) return;
        if (window.pickHotel) window.pickHotel(+el.dataset.i);
      };
      el.onkeydown = function (e) {
        if (e.target !== el) return;
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (window.pickHotel) window.pickHotel(+el.dataset.i); }
      };
    });
    state.host.querySelectorAll('.hc-cmp-btn').forEach(function (b) {
      b.onclick = function (e) { e.stopPropagation(); toggleCompare(+b.dataset.cmp); };
    });
    markCompareButtons();
    applySelectedStyle();
    renderCompare();
    syncDisclosure();
  }

  function markCompareButtons() {
    if (!state.host) return;
    state.host.querySelectorAll('.hc-cmp-btn').forEach(function (b) {
      var on = state.cmp.indexOf(+b.dataset.cmp) >= 0;
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.textContent = on ? '✅ 비교에 담김' : '⚖️ 나란히 비교';
    });
  }

  function toggleCompare(i) {
    var at = state.cmp.indexOf(i);
    if (at >= 0) state.cmp.splice(at, 1);
    else { if (state.cmp.length >= 3) state.cmp.shift(); state.cmp.push(i); }
    markCompareButtons();
    renderCompare();
  }
  function clearCompare() { state.cmp = []; markCompareButtons(); renderCompare(); }

  function renderCompare() {
    var host = state.compareHost;
    if (!host) return;
    var list = state.cmp.map(function (i) { return state.hs[i]; }).filter(Boolean);
    if (!list.length) { host.innerHTML = ''; host.style.display = 'none'; return; }
    host.style.display = 'block';
    if (list.length < 2) {
      host.innerHTML = '<div class="hc-cmp-hint">⚖️ 1곳 선택됨 — 2곳 이상 고르면 나란히 비교표가 표시됩니다. (최대 3곳)' +
        '<button type="button" class="hc-cmp-clear" onclick="HUI.clearCompare()">선택 해제</button></div>';
      return;
    }
    var n = state.nNites;
    function row(label, fn) {
      return '<tr><th>' + label + '</th>' + list.map(function (h) { return '<td>' + fn(h) + '</td>'; }).join('') + '</tr>';
    }
    var html = '<div class="hc-cmp-title">⚖️ 나란히 비교 (' + list.length + '곳 · ' + n + '박 기준)' +
      '<button type="button" class="hc-cmp-clear" onclick="HUI.clearCompare()">비교 비우기</button></div>' +
      '<table class="hc-cmp-table"><thead><tr><th></th>' + list.map(function (h) { return '<td>' + esc(h.name) + '</td>'; }).join('') + '</tr></thead><tbody>' +
      row('총 숙박비', function (h) { return '<b style="color:#0f766e">' + won(h.price) + '</b>'; }) +
      row('1박 평균', function (h) { return won(Math.round(h.price / n)); }) +
      row('등급', function (h) { return esc(starsLabel(h.stars)); }) +
      row('구역', function (h) { return esc(h.zone || '미표기'); }) +
      row('요금제(조식)', function (h) { return esc(h.board || '미표기'); }) +
      row('객실', function (h) { return h.room ? esc(String(h.room).slice(0, 34)) : '미표기'; }) +
      row('가격 비교 검색', function (h) { return otaRow(h, state.ctx, ''); }) +
      '</tbody></table>';
    host.innerHTML = html;
  }

  function syncDisclosure() {
    var box = document.getElementById('h-disclosure');
    if (!box) return;
    var hasAffiliate = !!document.querySelector('#h-result [data-affiliate="1"]');
    if (!hasAffiliate) { box.style.display = 'none'; box.innerHTML = ''; return; }
    box.style.display = 'block';
    box.className = 'hc-disclosure';
    box.innerHTML = DISCLOSURE_1;
  }

  function mount(opts) { // opts: {host, compareHost, hs, nNites, ctx}
    state.host = opts.host;
    state.compareHost = opts.compareHost || null;
    state.hs = opts.hs || [];
    state.nNites = opts.nNites || 1;
    state.ctx = opts.ctx || null;
    state.cmp = [];
    paint();
  }
  function setWho(id) { state.who = id; paint(); }
  function setHotels(hs, nNites) { state.hs = hs || []; if (nNites) state.nNites = nNites; state.cmp = []; paint(); }

  function lowestAlert() {
    if (window.pickHotel) { try { window.pickHotel(0); } catch (_) {} }
    var box = document.getElementById('h-alert-box');
    if (!box) return;
    box.style.display = 'block';
    if (box.scrollIntoView) box.scrollIntoView({ behavior: 'smooth', block: 'center' });
    var email = document.getElementById('ha-email');
    if (email) setTimeout(function () { try { email.focus(); } catch (_) {} }, 450);
  }

  window.HUI = {
    mount: mount, setWho: setWho, setHotels: setHotels, renderCards: renderCards,
    checkpoint: checkpoint, filter: filter, PRESETS: PRESETS,
    summaryHtml: summaryHtml, otaLinks: otaLinks, otaRow: otaRow,
    clearCompare: clearCompare, lowestAlert: lowestAlert,
    DISCLOSURE_1: DISCLOSURE_1, DISCLOSURE_3: DISCLOSURE_3
  };
})();
