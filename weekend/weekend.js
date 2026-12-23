/* weekend/weekend.js — 주말 가이드 공용 스크립트 (2026-12-23)
   - 지역·연령·예산·조건 필터 (cards + weekend/data.json 기준, 다음 주 데이터에도 자동 대응)
   - '일정표에 담기' → localStorage 공유 → tools/trip-planner.html?wk=1 에서 표시
   - data.json 의 item.affiliate.link 가 채워지면 예약 CTA·공정위 문구 자동 노출 (현재는 전부 null)
   - noindex·robots 메타태그는 건드리지 않는다. */
(function () {
  'use strict';
  var LS_KEY = 'ft_weekend_plan_v1';
  var AFF_DISCLOSURE = '세시간전 크리에이터 활동을 통해 수익이 발생하는 링크가 포함되어 있습니다. 해당 링크를 통해 상품을 구매할 경우 수수료가 지급됩니다.';
  var dataUrl = (document.body && document.body.getAttribute('data-wk-data')) || 'data.json';
  var data = null, bySlug = {};

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  // ── 일정표 담기 (localStorage) ──
  function readPlan() {
    try {
      var a = JSON.parse(localStorage.getItem(LS_KEY) || '[]');
      return Array.isArray(a) ? a.filter(function (x) { return x && x.slug; }) : [];
    } catch (e) { return []; }
  }
  function writePlan(list) {
    try { localStorage.setItem(LS_KEY, JSON.stringify(list)); return true; } catch (e) { return false; }
  }
  function inPlan(slug) { return readPlan().some(function (x) { return x.slug === slug; }); }
  function togglePlan(item) {
    var list = readPlan();
    var at = -1;
    for (var i = 0; i < list.length; i++) if (list[i].slug === item.slug) { at = i; break; }
    if (at >= 0) list.splice(at, 1); else list.push(item);
    var ok = writePlan(list);
    return { added: at < 0, saved: ok };
  }

  function planItemFromBtn(btn) {
    var href = btn.dataset.planHref || '';
    if (!href) {
      var card = btn.closest ? btn.closest('.wk-card') : null;
      var go = card ? card.querySelector('a.go') : null;
      if (go) { try { href = new URL(go.getAttribute('href'), location.href).pathname; } catch (e) {} }
    }
    if (!href) href = location.pathname;
    return {
      slug: btn.dataset.planSlug || '',
      name: btn.dataset.planName || btn.dataset.planSlug || '',
      region: btn.dataset.planRegion || '',
      total: +btn.dataset.planTotal || 0,
      href: href
    };
  }

  function syncPlanButtons() {
    var list = readPlan();
    document.querySelectorAll('.wk-plan-btn').forEach(function (b) {
      var on = list.some(function (x) { return x.slug === b.dataset.planSlug; });
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.textContent = on ? '✅ 일정표에 담김' : '🗓️ 일정표에 담기';
    });
    var bar = document.getElementById('wkPlanBar');
    if (bar) {
      bar.style.display = list.length ? 'flex' : 'none';
      var c = document.getElementById('wkPlanCount');
      if (c) c.textContent = String(list.length);
    }
  }

  function bindPlanButtons() {
    document.querySelectorAll('.wk-plan-btn').forEach(function (b) {
      if (b.__wkBound) return;
      b.__wkBound = true;
      b.addEventListener('click', function (e) {
        e.preventDefault(); e.stopPropagation();
        var item = planItemFromBtn(b);
        if (!item.slug) return;
        var r = togglePlan(item);
        if (!r.saved) {
          // localStorage 를 쓸 수 없을 때: 클립보드 복사로 대체
          var txt = item.name + ' · ' + (item.region || '') + (item.total ? ' · 4인 약 ' + item.total.toLocaleString('ko-KR') + '원' : '');
          try {
            if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt);
            b.textContent = '📋 복사됨 — 일정표에 붙여넣기';
          } catch (_) {}
          return;
        }
        syncPlanButtons();
      });
    });
  }

  // ── 필터 (지역·연령·예산·조건) ──
  var fstate = { age: 'all', region: 'all', budget: 'all', indoor: false, stroller: false, walkin: false };
  function regionOf(t) { return String(t || '').trim().split(/\s+/)[0] || ''; }
  function cardRegion(c) {
    if (c.dataset.region) return regionOf(c.dataset.region);
    var it = bySlug[c.dataset.slug];
    return it ? regionOf(it.region) : '';
  }
  function uniqueRegions(items) {
    var seen = {}, out = [];
    (items || []).forEach(function (it) {
      var r = regionOf(it.region);
      if (r && !seen[r]) { seen[r] = 1; out.push(r); }
    });
    return out;
  }

  function bindChips() {
    document.querySelectorAll('.wk-chip').forEach(function (btn) {
      if (btn.__wkBound) return;
      btn.__wkBound = true;
      btn.addEventListener('click', function () {
        var f = btn.dataset.filter, v = btn.dataset.value;
        if (f === 'age' || f === 'budget' || f === 'region') {
          fstate[f] = v;
          setChip(f, v);
        } else {
          fstate[f] = !fstate[f];
          setChip(f, fstate[f] ? '1' : '0');
        }
        applyFilters();
      });
    });
  }
  function setChip(filter, val) {
    document.querySelectorAll('[data-filter="' + filter + '"]').forEach(function (b) {
      b.setAttribute('aria-pressed', b.dataset.value === val ? 'true' : 'false');
    });
  }

  function applyFilters() {
    var cards = Array.prototype.slice.call(document.querySelectorAll('.wk-card'));
    if (!cards.length) return;
    var empty = document.getElementById('wkEmpty'), count = document.getElementById('wkCount');
    var shown = 0;
    cards.forEach(function (c) {
      var ok = true;
      if (fstate.age !== 'all') {
        var p = fstate.age.split('-'), lo = +p[0], hi = +p[1];
        if (+c.dataset.ageMax < lo || +c.dataset.ageMin > hi) ok = false;
      }
      if (fstate.region !== 'all' && cardRegion(c) !== fstate.region) ok = false;
      if (fstate.budget !== 'all' && +c.dataset.total > +fstate.budget) ok = false;
      if (fstate.indoor && c.dataset.indoor !== '1') ok = false;
      if (fstate.stroller && c.dataset.stroller !== '1') ok = false;
      if (fstate.walkin && c.dataset.reservation !== '0') ok = false;
      c.style.display = ok ? '' : 'none';
      if (ok) shown++;
    });
    if (empty) empty.style.display = shown ? 'none' : 'block';
    if (count) count.textContent = '조건에 맞는 곳 ' + shown + '곳';
    try {
      var q = new URLSearchParams(location.search);
      ['age', 'region', 'budget'].forEach(function (k) { if (fstate[k] === 'all') q.delete(k); else q.set(k, fstate[k]); });
      ['indoor', 'stroller', 'walkin'].forEach(function (k) { if (fstate[k]) q.set(k, '1'); else q.delete(k); });
      var qs = q.toString();
      history.replaceState(null, '', location.pathname + (qs ? '?' + qs : '') + location.hash);
    } catch (e) {}
  }

  function renderRegionChips(regions) {
    var host = document.getElementById('wkRegionChips');
    if (!host || !regions.length) return;
    host.innerHTML = '<button type="button" class="wk-chip" data-filter="region" data-value="all" aria-pressed="true">전체</button>' +
      regions.map(function (r) {
        return '<button type="button" class="wk-chip" data-filter="region" data-value="' + esc(r) + '" aria-pressed="false">' + esc(r) + '</button>';
      }).join('');
    bindChips();
    setChip('region', fstate.region);
  }

  function initFilters() {
    var cards = document.querySelectorAll('.wk-card');
    if (!cards.length) return;
    bindChips();
    var q = new URLSearchParams(location.search);
    if (q.get('age')) fstate.age = q.get('age');
    if (q.get('region')) fstate.region = q.get('region');
    if (q.get('budget')) fstate.budget = q.get('budget');
    ['indoor', 'stroller', 'walkin'].forEach(function (f) { if (q.get(f) === '1') fstate[f] = true; });
    ['age', 'region', 'budget'].forEach(function (k) { setChip(k, fstate[k]); });
    ['indoor', 'stroller', 'walkin'].forEach(function (k) { setChip(k, fstate[k] ? '1' : '0'); });
    applyFilters();
  }

  // ── data.json · 제휴 CTA 자동 노출 ──
  function loadData(cb) {
    if (data) { cb(data); return; }
    if (!window.fetch) { cb(null); return; }
    fetch(dataUrl).then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.json(); })
      .then(function (j) {
        data = j;
        (j.items || []).forEach(function (it) { if (it && it.slug) bySlug[it.slug] = it; });
        cb(j);
      }).catch(function () { cb(null); });
  }

  function affLink(it) {
    var a = it && it.affiliate;
    return a && a.link ? String(a.link) : '';
  }
  function showDisclosure() {
    var d = document.getElementById('wk-disclosure');
    if (d) { d.style.display = 'block'; d.textContent = AFF_DISCLOSURE; }
    var f = document.getElementById('wkFootAff');
    if (f) { f.textContent = AFF_DISCLOSURE; f.setAttribute('data-affiliate', '1'); }
  }
  function applyAffiliate(j) {
    if (!j) return;
    // 상세 페이지: '예약 연결은 준비 중입니다' 버튼을 실제 제휴 링크로 교체
    var bookBtn = document.querySelector('.wk-book[data-place]');
    if (bookBtn) {
      var slug = bookBtn.getAttribute('data-place');
      var it = bySlug[slug];
      var link = affLink(it);
      if (link) {
        var a = document.createElement('a');
        a.className = 'wk-book wk-book-live';
        a.href = link;
        a.target = '_blank';
        a.rel = 'noopener sponsored';
        a.setAttribute('data-affiliate', '1');
        a.textContent = '예약·구매하기 →';
        bookBtn.parentNode.replaceChild(a, bookBtn);
        showDisclosure();
      }
      return;
    }
    // 목록 페이지: 링크가 채워진 곳만 카드에 CTA 노출
    var any = false;
    document.querySelectorAll('.wk-card[data-slug]').forEach(function (card) {
      var it2 = bySlug[card.dataset.slug];
      var link2 = affLink(it2);
      if (!link2) return;
      any = true;
      if (card.querySelector('.wk-cta')) return;
      var a2 = document.createElement('a');
      a2.className = 'wk-cta';
      a2.href = link2;
      a2.target = '_blank';
      a2.rel = 'noopener sponsored';
      a2.setAttribute('data-affiliate', '1');
      a2.textContent = '예약·구매하기 →';
      var go = card.querySelector('a.go');
      if (go) card.insertBefore(a2, go.nextSibling); else card.appendChild(a2);
    });
    if (any) showDisclosure();
  }

  function init() {
    initFilters();
    bindPlanButtons();
    syncPlanButtons();
    loadData(function (j) {
      if (!j) return;
      bindPlanButtons();
      syncPlanButtons();
      if (document.querySelector('.wk-card')) {
        renderRegionChips(uniqueRegions(j.items));
        applyFilters();
      }
      applyAffiliate(j);
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
