/* 출장증빙 정리도구 — 카카오 장소검색 중계 (GitHub Pages 정적 페이지)
 * 카카오 JavaScript 키는 공개용 키이며, 카카오 디벨로퍼스의 [JavaScript SDK 도메인]에
 * 이 페이지 주소(https://lee-maker12.github.io)를 등록해야 동작한다.
 * 통신 규약: 부모 창 → {ns:'kbridge',v:1,id,op:'search',q} / 이 창 → {ns:'kbridge',v:1,id,ok,places|error}
 */
(function () {
  'use strict';
  var KAKAO_JS_KEY = '4f1965642259d5b111ebff903b8f5afa';
  // 메시지를 받을 부모 출처: 'null' = 더블클릭으로 연 HTML 파일(file://). 웹 서버판을 쓰면 그 주소를 추가.
  var ALLOWED_PARENT_ORIGINS = ['null'];
  var MAX_PER_MIN = 30, MAX_Q = 100;

  var st = document.getElementById('st');
  var embedded = window.parent && window.parent !== window;
  var ready = null, stamps = [];

  function say(t) { if (st) st.textContent = t; }
  function reply(msg) { if (embedded) window.parent.postMessage(Object.assign({ ns: 'kbridge', v: 1 }, msg), '*'); }

  function loadSdk() {
    if (ready) return ready;
    ready = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      var timer = setTimeout(function () { reject(new Error('카카오 연결 시간 초과')); }, 15000);
      s.src = 'https://dapi.kakao.com/v2/maps/sdk.js?appkey=' + encodeURIComponent(KAKAO_JS_KEY) + '&libraries=services&autoload=false';
      s.onerror = function () { clearTimeout(timer); reject(new Error('카카오 SDK를 불러오지 못했습니다. JavaScript SDK 도메인에 ' + location.origin + ' 이 등록되어 있는지 확인하세요.')); };
      s.onload = function () {
        if (!(window.kakao && kakao.maps)) { clearTimeout(timer); reject(new Error('카카오 SDK 초기화 실패')); return; }
        kakao.maps.load(function () { clearTimeout(timer); resolve(); });
      };
      document.head.appendChild(s);
    });
    ready.catch(function () { ready = null; });
    return ready;
  }

  function call(q, address) {
    return new Promise(function (resolve, reject) {
      var svc = kakao.maps.services;
      var cb = function (data, status) {
        if (status === svc.Status.OK) resolve(data);
        else if (status === svc.Status.ZERO_RESULT) resolve([]);
        else reject(new Error('카카오 검색 실패: 카카오맵 사용 설정(ON)·도메인 등록·호출 한도를 확인하세요.'));
      };
      if (address) new svc.Geocoder().addressSearch(q, cb);
      else new svc.Places().keywordSearch(q, cb, { size: 15 });
    });
  }

  function clean(v, n) { return String(v == null ? '' : v).slice(0, n || 120); }

  async function search(q) {
    await loadSdk();
    var r = await call(q, false), places;
    if (r.length) {
      places = r.map(function (a) { return { name: clean(a.place_name), address: clean(a.address_name), road: clean(a.road_address_name), x: +a.x, y: +a.y }; });
    } else {
      r = await call(q, true);
      places = r.map(function (a) {
        var ra = a.road_address || {};
        return { name: clean(ra.building_name || a.address_name), address: clean(a.address_name), road: clean(ra.address_name), x: +a.x, y: +a.y };
      });
    }
    return places.filter(function (p) { return isFinite(p.x) && isFinite(p.y); }).slice(0, 15);
  }

  window.addEventListener('message', async function (e) {
    if (!embedded || e.source !== window.parent) return;
    if (ALLOWED_PARENT_ORIGINS.indexOf(e.origin) < 0) return;
    var m = e.data;
    if (!m || m.ns !== 'kbridge' || m.v !== 1 || m.op !== 'search') return;
    var id = clean(m.id, 40), q = clean(m.q, MAX_Q).trim();
    if (!q) return reply({ id: id, ok: false, error: '검색어가 비어 있습니다.' });
    var now = Date.now(); stamps = stamps.filter(function (t) { return now - t < 60000; });
    if (stamps.length >= MAX_PER_MIN) return reply({ id: id, ok: false, error: '검색이 너무 잦습니다. 잠시 후 다시 시도하세요.' });
    stamps.push(now);
    try { reply({ id: id, ok: true, places: await search(q) }); }
    catch (err) { reply({ id: id, ok: false, error: clean(err && err.message, 200) }); }
  });

  if (embedded) {
    reply({ op: 'ready', ok: true });
    say('도구와 연결됨');
  } else {
    loadSdk().then(function () { say('카카오 SDK 연결 정상 (' + location.origin + ')'); }, function (e) { say('카카오 SDK 연결 실패: ' + e.message); });
  }
})();
