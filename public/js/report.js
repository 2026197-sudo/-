/* 요약보고서: 대시보드 자료를 분석 규칙에 따라 문장으로 자동 작성하고
   팝업 표시 · 공유(메일/복사/기기 공유) · PDF 저장 · 출력을 처리합니다.
   외부 AI 서비스나 인터넷 연결 없이 동작합니다. */
(function () {
  'use strict';
  var K = window.KPI, esc = K.esc, fmt = K.fmt;

  function p1(v) { return (Math.round(v * 10) / 10).toFixed(1); }
  function pctS(v) { return p1(v) + '%'; }
  function josa(word, a, b) { // 받침 유무에 따라 조사 선택 (은/는, 이/가 등)
    var last = String(word).replace(/[)\s]+$/, '').slice(-1);
    var code = last.charCodeAt(0);
    if (code < 0xAC00 || code > 0xD7A3) return /[0-9]$/.test(last) ? ('013678'.indexOf(last) >= 0 ? a : b) : b;
    return (code - 0xAC00) % 28 ? a : b;
  }

  /* ---------- 분석 ---------- */
  function analyze(data, now) {
    var m = data.meta, r = K.compute(data);
    var elapsed = (K.elapsedRatio(m) || 0) * 100;
    var items = [];
    r.indices.forEach(function (ix) { ix.items.forEach(function (it) { items.push(Object.assign({ index: ix.name }, it)); }); });
    var measured = items.filter(function (i) { return i.state === 'actual' && i.prog !== null; })
      .sort(function (a, b) { return b.prog - a.prog; });
    // 집중 관리: 주의·부진이거나 기간 경과율보다 뒤처진 지표 (부서별 현황과 같은 기준)
    var isWeak = function (i) { return i.band.key === 'red' || i.band.key === 'yellow' || (elapsed > 0 && i.prog < elapsed); };
    var good = measured.filter(function (i) { return !isWeak(i); });
    var weak = measured.filter(isWeak).sort(function (a, b) { return a.prog - b.prog; });
    var pending = items.filter(function (i) { return i.state === 'pending'; });
    var missing = items.filter(function (i) { return i.state === 'missing'; });
    var byProg = r.indices.slice().sort(function (a, b) { return b.prog - a.prog; });
    return { m: m, r: r, elapsed: elapsed, items: items, measured: measured, good: good, weak: weak,
      pending: pending, missing: missing, top: byProg[0], bottom: byProg[byProg.length - 1], now: now };
  }

  /* ---------- 보고서 작성: 학교 결과보고(기안문) 형식 ---------- */
  function gaugeSvg(name, v) { // 반원 게이지 (남색 채움 · 회색 바탕 · 노란 바늘), 150%를 끝으로
    var w = 200, h = 128, cx = 100, cy = 110, r0 = 86, r1 = 46, max = 150;
    var p = Math.max(0, Math.min((v || 0) / max, 1)), ang = Math.PI * (1 - p);
    var pt = function (rad, a) { return (cx + rad * Math.cos(a)).toFixed(1) + ' ' + (cy - rad * Math.sin(a)).toFixed(1); };
    var arc = function (a0, a1, col) {
      var large = a0 - a1 > Math.PI ? 1 : 0;
      return '<path d="M' + pt(r0, a0) + ' A' + r0 + ' ' + r0 + ' 0 ' + large + ' 1 ' + pt(r0, a1) + ' L' + pt(r1, a1) + ' A' + r1 + ' ' + r1 + ' 0 ' + large + ' 0 ' + pt(r1, a0) + ' Z" fill="' + col + '"/>';
    };
    return '<svg viewBox="0 0 ' + w + ' ' + h + '" role="img" aria-label="' + esc(name) + ' 달성률 ' + (v === null ? '-' : v.toFixed(1)) + '">' +
      '<text x="100" y="12" font-size="11" text-anchor="middle" fill="#404040">' + esc(name) + ' 달성률</text>' +
      arc(Math.PI, 0.0001, '#D9D9D9') + (p > 0 ? arc(Math.PI, Math.max(ang, 0.0001), '#203864') : '') +
      '<line x1="' + pt(r1 - 6, ang) .replace(' ', '" y1="') + '" x2="' + pt(r0 + 4, ang).replace(' ', '" y2="') + '" stroke="#FFC000" stroke-width="4"/>' +
      '<text x="100" y="' + (cy + 2) + '" font-size="19" font-weight="700" text-anchor="middle" fill="#111">' + (v === null ? '-' : v.toFixed(1)) + '</text></svg>';
  }
  function heat(it) { // 달성률 색 (결과보고 표와 같은 계열)
    if (it.state !== 'actual' || it.prog === null) return '#FFD966';
    var v = it.prog;
    return v >= 150 ? '#00B050' : v >= 100 ? '#92D050' : v >= 95 ? '#A9D08E' : v >= 85 ? '#FFD966' : v >= 75 ? '#F4B183' : '#FF5B2E';
  }

  function build(data) {
    var now = new Date(), a = analyze(data, now), m = a.m;
    var written = K.clockText(now).replace(/:\d\d KST$/, '');
    var year = String(m.periodStart || '').slice(0, 4);
    var q = K.quarterOf(m, m.asOfDate);
    var qLabel = q ? q.q + '분기' : '';
    var startMon = Number(String(m.periodStart || '').split('-')[1] || 3);
    var asMon = Number(String(m.asOfDate || '').split('-')[1] || 0);
    var asYear = String(m.asOfDate || '').slice(0, 4);
    var subject = '[혁신]' + year + '학년도 전문대학 혁신지원사업 ' + qLabel + ' 모니터링 및 분석 결과보고';
    var el = K.elapsedRatio(m);
    var an = K.reportAnalysis(a.r, m, el);
    var summary = K.reportSummary(a.r, m);
    var period = year + '학년도 ' + qLabel + ' 누적(' + year + '. ' + startMon + '. ~ ' + (asYear && asYear !== year ? asYear + '. ' : '') + asMon + '.)';
    var refs = String(m.reportRefs || '').split(/\n+/).map(function (x) { return x.trim(); }).filter(Boolean);
    var KO = '가나다라마바사아자차카타파하';

    var h = '<div class="gd">';
    h += '<header class="gd-top"><img src="img/logo.png" alt="계명문화대학교"><h2 id="reportTitle">' + esc(m.university || '계명문화대학교') + '</h2><span class="gd-ick">전문대학혁신지원사업</span></header>';
    h += '<table class="gd-meta"><tbody>' +
      '<tr><th scope="row">수&nbsp;&nbsp;신</th><td>내부결재</td></tr>' +
      '<tr><th scope="row">(경유)</th><td></td></tr>' +
      '<tr class="gd-subject"><th scope="row">제&nbsp;&nbsp;목</th><td>' + esc(subject) + '</td></tr></tbody></table>';
    var n = 1;
    h += '<div class="gd-body">';
    if (refs.length) {
      h += '<p>' + (n++) + '. 관련</p>' + refs.map(function (x, k) { return '<p class="l1">' + KO.charAt(k) + '. ' + esc(x) + '</p>'; }).join('') + '<p class="gd-gap"></p>';
    }
    h += '<p>' + (n++) + '. ' + esc(year) + '학년도 전문대학 혁신지원사업 ' + esc(qLabel) + ' 모니터링 및 분석결과를 다음과 같이 보고합니다.</p>';
    h += '<p class="l1">가. 목적 : 혁신지원사업의 성과지표 시각화를 통한 체계적 성과관리 기반 강화</p>';
    h += '<p class="l1">나. 개요</p>' +
      '<p class="l2">1) 데이터 : 부서별 성과지표 실적 입력 자료(성과관리 시스템, ' + esc(m.dataBasis) + ') 및 성과 지표 달성현황 등</p>' +
      '<p class="l2">2) 모니터링 기간 : ' + esc(period) + '</p>';
    h += '<p class="l1">다. 모니터링 내용</p><p class="l2">1) 성과지표 달성률 현황 및 분석</p>';
    h += '<div class="gd-gauges">' + a.r.indices.map(function (ix) { return '<div>' + gaugeSvg(ix.name, ix.prog) + '</div>'; }).join('') + '</div>';

    /* 분기 세 달의 달성률 표 (결과보고 표와 같은 색) */
    var months = [];
    if (q) for (var mi = 0; mi < 3; mi++) {
      var mm = q.m1 + mi, yy = Number(year) + (mm > 12 ? 1 : 0);
      if (mm > 12) mm -= 12;
      months.push({ ym: yy + '-' + (mm < 10 ? '0' : '') + mm, label: mm + '월' });
    }
    var asYm = String(m.asOfDate || '').slice(0, 7), monthly = data.monthly || {};
    var rateOf = function (it, ym) {
      var t2 = K.num(it.targets.y2);
      if (ym === asYm) { var c = it.state === 'missing' ? null : K.num(it.current); return c === null || !t2 ? null : c / t2 * 100; }
      var mo = monthly[ym];
      if (!mo) return null;
      if (mo.rate && typeof mo.rate[it.id] === 'number') return mo.rate[it.id];
      var v = mo.cur ? K.num(mo.cur[it.id]) : null;
      return v === null || !t2 ? null : v / t2 * 100;
    };
    var heatV = function (v) {
      return v === null ? '#FFFFFF' : v >= 200 ? '#00B050' : v >= 100 ? '#92D050' : v >= 95 ? '#A9D08E' : v >= 85 ? '#FFCC33' : v >= 75 ? '#FF9933' : '#FF5B2E';
    };
    h += '<table class="gd-table gd-heat"><thead><tr><th scope="col">지표명</th><th scope="col">세부지수</th>' +
      months.map(function (mo) { return '<th scope="col">' + esc(mo.label) + '</th>'; }).join('') + '</tr></thead><tbody>';
    a.r.indices.forEach(function (ix) {
      ix.items.forEach(function (it, k) {
        h += '<tr>' + (k === 0 ? '<th scope="rowgroup" rowspan="' + ix.items.length + '">' + esc(ix.name) + '</th>' : '') +
          '<td>' + esc(it.name) + '(' + esc(it.unit) + ')</td>' +
          months.map(function (mo) {
            var v = rateOf(it, mo.ym);
            return '<td class="r heat" style="background:' + heatV(v) + ' !important">' + (v === null ? '-' : v.toFixed(1)) + '</td>';
          }).join('') + '</tr>';
      });
    });
    h += '</tbody></table>';
    h += '<p class="l3">- 성과지표 달성률 요약 : ' + esc(summary) + '</p>';
    h += '<p class="l3">- 세부성과지표 달성현황 분석</p>';
    h += an.lines.map(function (t) { return '<p class="l4">○ ' + esc(t) + '</p>'; }).join('');
    h += '<p class="gd-end">붙임 : ' + esc(year) + '학년도 전문대학 혁신지원사업 ' + esc(qLabel) + ' 모니터링 내용 1부.&nbsp;&nbsp;끝.</p>';
    h += '</div>';
    h += '<table class="gd-sign"><tbody><tr><th scope="row">★담당</th><td></td><th scope="row">행정책임</th><td></td><th scope="row">IR센터장</th><td></td></tr></tbody></table>';
    h += '<div class="gd-foot"><p>협조자</p><p>시행 IR센터-&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;(&nbsp;' + esc(K.clockText(now).slice(0, 10)) + '.&nbsp;)&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;접수</p>' +
      '<p>우&nbsp;&nbsp;&nbsp;대구광역시 달서구 달서대로 675 / http://www.kmcu.ac.kr</p>' +
      '<p>전화&nbsp;&nbsp;053-589-7665&nbsp;&nbsp;&nbsp;&nbsp;전송&nbsp;&nbsp;&nbsp;&nbsp;/&nbsp;&nbsp;&nbsp;&nbsp;/&nbsp;&nbsp;공개</p></div>';
    h += '<p class="gd-note">성과관리 시스템 자료로 ' + esc(written) + '에 자동 작성한 초안입니다. 결재 상신 전 수치와 문구를 확인해 주세요.</p>';
    h += '</div>';

    /* 메일·메신저용 텍스트 */
    var t = [];
    t.push('제목 : ' + subject);
    t.push('');
    var tn = 1;
    if (refs.length) { t.push((tn++) + '. 관련'); refs.forEach(function (x, k) { t.push('  ' + KO.charAt(k) + '. ' + x); }); }
    t.push((tn++) + '. ' + year + '학년도 전문대학 혁신지원사업 ' + qLabel + ' 모니터링 및 분석결과를 다음과 같이 보고합니다.');
    t.push('  가. 목적 : 혁신지원사업의 성과지표 시각화를 통한 체계적 성과관리 기반 강화');
    t.push('  나. 개요');
    t.push('    1) 데이터 : 부서별 성과지표 실적 입력 자료(성과관리 시스템, ' + m.dataBasis + ') 및 성과 지표 달성현황 등');
    t.push('    2) 모니터링 기간 : ' + period);
    t.push('  다. 모니터링 내용');
    t.push('    1) 성과지표 달성률 현황 및 분석');
    t.push('      - 성과지표 달성률 요약 : ' + summary);
    t.push('      - 세부성과지표 달성현황 분석');
    an.lines.forEach(function (x) { t.push('        ○ ' + x); });
    t.push('');
    t.push('붙임 : ' + year + '학년도 전문대학 혁신지원사업 ' + qLabel + ' 모니터링 내용 1부. 끝.');
    t.push('※ 성과관리 시스템 자료로 자동 작성한 초안입니다.');

    return { html: h, text: t.join('\n'), subject: subject };
  }

  /* ---------- 팝업 · 공유 · 출력 ---------- */
  var dlg, body, current = null;

  function toast(msg) {
    var el = document.getElementById('rpToast');
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toast.t);
    toast.t = setTimeout(function () { el.hidden = true; }, 3500);
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).catch(function () { return legacyCopy(text); });
    }
    return legacyCopy(text);
  }
  function legacyCopy(text) {
    return new Promise(function (resolve, reject) { // 내부망(http) 주소에서도 동작하는 방식
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed'; ta.style.opacity = '0';
      dlg.appendChild(ta);
      ta.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) {}
      ta.remove();
      ok ? resolve() : reject();
    });
  }

  function open() {
    var data = window.KPI_CURRENT;
    if (!data) { alert('자료를 불러온 뒤 다시 눌러 주세요.'); return; }
    current = build(data);
    body.innerHTML = current.html;
    document.getElementById('shareMenu').hidden = true;
    if (typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', '');
    body.scrollTop = 0;
  }
  function close() {
    if (typeof dlg.close === 'function') dlg.close(); else dlg.removeAttribute('open');
  }

  function printReport(asPdf) {
    var area = document.getElementById('printArea');
    area.innerHTML = '<article class="report">' + body.innerHTML + '</article>';
    document.body.classList.add('print-report');
    if (asPdf) toast('인쇄 창의 대상(프린터)에서 "PDF로 저장"을 선택하세요.');
    setTimeout(function () { window.print(); }, asPdf ? 600 : 50);
  }
  window.addEventListener('afterprint', function () {
    document.body.classList.remove('print-report');
    document.getElementById('printArea').innerHTML = '';
  });

  function init() {
    dlg = document.getElementById('reportDialog');
    body = document.getElementById('reportBody');
    document.getElementById('reportBtn').addEventListener('click', open);
    document.getElementById('rpClose').addEventListener('click', close);
    dlg.addEventListener('click', function (e) { if (e.target === dlg) close(); });

    var menu = document.getElementById('shareMenu'), shareBtn = document.getElementById('rpShare');
    shareBtn.addEventListener('click', function () {
      menu.hidden = !menu.hidden;
      shareBtn.setAttribute('aria-expanded', menu.hidden ? 'false' : 'true');
      document.getElementById('rpNative').hidden = !navigator.share;
    });
    document.getElementById('rpMail').addEventListener('click', function () {
      // 메일 프로그램은 주소 길이 제한(약 2,000자)이 있어 본문 전체는 클립보드로 넘기고, 메일에는 핵심 한 줄과 안내를 넣습니다.
      var lines = current.text.split('\n');
      var shortBody = lines[0] + '\r\n' + lines[1] + '\r\n\r\n' + (lines[3] || '') +
        '\r\n\r\n(요약보고서 전체 내용이 복사되어 있습니다. 이 줄을 지우고 붙여넣기(Ctrl+V) 하세요.)';
      copyText(current.text).then(function () { toast('메일 창이 열립니다. 본문에 붙여넣기(Ctrl+V)하면 전체 요약이 들어갑니다.'); },
        function () { toast('메일 창이 열립니다. 전체 요약은 "메신저용 텍스트 복사"로 복사해 붙여넣어 주세요.'); });
      setTimeout(function () {
        location.href = 'mailto:?subject=' + encodeURIComponent(current.subject) + '&body=' + encodeURIComponent(shortBody);
      }, 150);
      menu.hidden = true;
    });
    document.getElementById('rpCopy').addEventListener('click', function () {
      copyText(current.text).then(function () { toast('요약을 복사했습니다. 메신저·메일 창에 붙여넣기(Ctrl+V) 하세요.'); },
        function () { toast('복사하지 못했습니다. 보고서 내용을 직접 선택해 복사해 주세요.'); });
      menu.hidden = true;
    });
    document.getElementById('rpNative').addEventListener('click', function () {
      navigator.share({ title: current.subject, text: current.text }).catch(function () {});
      menu.hidden = true;
    });
    document.getElementById('rpDownload').addEventListener('click', function () {
      var blob = new Blob(['﻿' + current.text.replace(/\n/g, '\r\n')], { type: 'text/plain;charset=utf-8' });
      var link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = '성과지표_모니터링_결과보고_' + K.clockText(new Date()).slice(0, 10).replace(/\./g, '') + '.txt';
      document.body.appendChild(link); link.click(); link.remove();
      setTimeout(function () { URL.revokeObjectURL(link.href); }, 1000);
      menu.hidden = true;
    });
    document.getElementById('rpPdf').addEventListener('click', function () { printReport(true); });
    document.getElementById('rpPrint').addEventListener('click', function () { printReport(false); });
  }

  window.KPIReport = { build: build };
  if (document.getElementById('reportDialog')) init();
})();
