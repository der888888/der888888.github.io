/* =========================================================
   2027 정미년 신년운세 · 성향 테스트 — app.js
   - 사주팔자/오행/월운 계산: 전부 브라우저 자체 로직 (외부 API 호출 0)
   - 음력→양력 변환: vendor/korean-lunar-calendar.min.js (KARI 기준, MIT)
   ========================================================= */
(function () {
  'use strict';

  var FD = window.FORTUNE_DATA;
  var QD = window.QUIZ_DATA;
  var ELEMENTS = FD.ELEMENTS;
  var EL_ORDER = FD.ELEMENT_ORDER;
  var STEMS = FD.STEMS;
  var BRANCHES = FD.BRANCHES;

  var GEN = { wood: 'fire', fire: 'earth', earth: 'metal', metal: 'water', water: 'wood' };   // 상생
  var CTRL = { wood: 'earth', earth: 'water', water: 'fire', fire: 'metal', metal: 'wood' };  // 상극

  var state = {
    tab: 'fortune',
    input: null,
    result: null,
    quiz: { idx: 0, answers: [], type: null, ref: null },
    cardCanvas: null,
    cardShare: null
  };

  /* ---------------- GA4 (gtag.js) ---------------- */
  function gaEvent(name, params) {
    try {
      if (typeof window.gtag === 'function') window.gtag('event', name, params || {});
    } catch (e) {}
  }
  function findItem(id) {
    for (var i = 0; i < FD.ITEMS.length; i++) { if (FD.ITEMS[i].id === id) return FD.ITEMS[i]; }
    return null;
  }
  /* 쿠팡 파트너스 개운템 링크 클릭 추적 (운세 결과·성향테스트 결과 공통) */
  function onItemLinkClick(ev) {
    var a = ev.target && ev.target.closest ? ev.target.closest('a.item-link') : null;
    if (!a) return;
    var card = a.closest ? a.closest('.item-card') : null;
    var itemId = card ? card.getAttribute('data-item') : '';
    var item = findItem(itemId);
    gaEvent('coupang_click', {
      item_id: itemId || 'unknown',
      item_name: item ? item.short : '',
      element: item ? ELEMENTS[item.element].name : '',
      price: item ? item.price : 0,
      link_placement: a.closest('#quiz-result') ? 'quiz' : 'fortune',
      link_url: item ? item.link : a.href,
      transport_type: 'beacon'
    });
  }

  /* ---------------- helpers ---------------- */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function won(n) { return Number(n).toLocaleString('ko-KR') + '원'; }
  function num(n) { return Number(n).toLocaleString('ko-KR'); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function hashStr(s) {
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function makeRng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function pick(arr, rng) { return arr[Math.floor(rng() * arr.length) % arr.length]; }
  /* 받침 유무에 따라 조사 선택: withBatchim('겁재','으로','로') → '겁재로' */
  function josa(word, withB, withoutB) {
    var s = String(word || '').trim();
    if (!s) return withoutB;
    var ch = s.charCodeAt(s.length - 1);
    if (ch < 0xAC00 || ch > 0xD7A3) return withoutB;
    return ((ch - 0xAC00) % 28) !== 0 ? withB : withoutB;
  }
  function toast(msg) {
    var el = $('#toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('is-show');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { el.classList.remove('is-show'); }, 2400);
  }

  /* ---------------- lunar/solar helpers ---------------- */
  var DAY_MS = 86400000;
  function dayNumber(y, m, d) { return Math.floor(Date.UTC(y, m - 1, d) / DAY_MS); }
  /* 2026-12-26 = 갑술일(60갑자 index 10) — 여러 만세력에서 확인 */
  var REF_DAY = { day: dayNumber(2026, 12, 26), idx60: 10 };
  function dayGapja60(y, m, d) {
    var diff = dayNumber(y, m, d) - REF_DAY.day;
    return ((REF_DAY.idx60 + diff) % 60 + 60) % 60;
  }

  function yearPillar(solar) {
    var y = solar.year;
    if (solar.month < 2 || (solar.month === 2 && solar.day < 4)) y -= 1; // 입춘(2/4) 근사
    return { stem: ((y - 4) % 10 + 10) % 10, branch: ((y - 4) % 12 + 12) % 12, cycleYear: y };
  }

  function monthPillar(solar) {
    var terms = FD.SOLAR_TERMS; // [month, day, branchIndex]
    var idx = -1;
    for (var i = 0; i < terms.length; i++) {
      if (solar.month > terms[i][0] || (solar.month === terms[i][0] && solar.day >= terms[i][1])) idx = i;
    }
    var branch;
    if (idx < 0) { branch = 0; } // 1/1~1/5 → 자월(대설 이후)
    else branch = terms[idx][2];
    var offset = ((branch - 2) % 12 + 12) % 12; // 인월=0
    var yStem = yearPillar(solar).stem;         // 입춘 기준 연간
    var firstStem = (yStem * 2 + 2) % 10;       // 인월 천간
    return { stem: (firstStem + offset) % 10, branch: branch, offset: offset };
  }

  function hourPillar(dayStem, hour) {
    var branch = Math.floor(((hour + 1) % 24) / 2);
    return { stem: ((dayStem % 5) * 2 + branch) % 10, branch: branch };
  }

  function branchVirtualStem(b) {
    var el = BRANCHES[b].el;
    var order = EL_ORDER.indexOf(el);
    var yang = (b % 2 === 0);
    return order * 2 + (yang ? 0 : 1);
  }

  function tenGod(dayStem, targetStem) {
    var dEl = STEMS[dayStem].el, tEl = STEMS[targetStem].el;
    var same = (dayStem % 2) === (targetStem % 2);
    if (dEl === tEl) return same ? 'bijeon' : 'geopjae';
    if (GEN[dEl] === tEl) return same ? 'siksin' : 'sanggwan';
    if (CTRL[dEl] === tEl) return same ? 'pyeonjae' : 'jeongjae';
    if (CTRL[tEl] === dEl) return same ? 'pyeongwan' : 'jeonggwan';
    return same ? 'pyeonin' : 'jeongin';
  }

  function sixtyIndex(stem, branch) {
    for (var k = 0; k < 60; k++) if (k % 10 === stem && k % 12 === branch) return k;
    return 0;
  }

  function pillarName(stem, branch) {
    return STEMS[stem].ch + BRANCHES[branch].ch;
  }
  function pillarHanja(stem, branch) {
    return STEMS[stem].hanja + BRANCHES[branch].hanja;
  }

  /* ---------------- 사주 + 2027 운세 계산 ---------------- */
  function computeFortune(inp) {
    if (!window.KoreanLunarCalendar) throw new Error('LUNAR_LIB_MISSING');
    var klc = new window.KoreanLunarCalendar();
    var solar;
    if (inp.isLunar) {
      if (!klc.setLunarDate(inp.year, inp.month, inp.day, !!inp.leap)) {
        var e1 = new Error('INVALID_LUNAR'); e1.code = 'INVALID_LUNAR'; throw e1;
      }
      var s = klc.getSolarCalendar();
      solar = { year: s.year, month: s.month, day: s.day };
    } else {
      var dt = new Date(Date.UTC(inp.year, inp.month - 1, inp.day));
      if (dt.getUTCFullYear() !== inp.year || dt.getUTCMonth() !== inp.month - 1 || dt.getUTCDate() !== inp.day) {
        var e2 = new Error('INVALID_SOLAR'); e2.code = 'INVALID_SOLAR'; throw e2;
      }
      solar = { year: inp.year, month: inp.month, day: inp.day };
    }

    klc.setSolarDate(solar.year, solar.month, solar.day);
    var lunar = klc.getLunarCalendar();

    var yp = yearPillar(solar);
    var mp = monthPillar(solar);
    var d60 = dayGapja60(solar.year, solar.month, solar.day);
    var dp = { stem: d60 % 10, branch: d60 % 12 };
    var hp = (inp.hour !== null && inp.hour !== undefined) ? hourPillar(dp.stem, inp.hour) : null;

    /* ---- 오행 세기 ---- */
    var raw = { wood: 0, fire: 0, earth: 0, metal: 0, water: 0 };
    var chars = [];
    function addStem(s) { var el = STEMS[s].el; raw[el]++; chars.push({ kind: 'stem', idx: s, el: el }); }
    function addBranch(b) { var el = BRANCHES[b].el; raw[el]++; chars.push({ kind: 'branch', idx: b, el: el }); }
    addStem(yp.stem); addBranch(yp.branch);
    addStem(mp.stem); addBranch(mp.branch);
    addStem(dp.stem); addBranch(dp.branch);
    if (hp) { addStem(hp.stem); addBranch(hp.branch); }

    var weighted = { wood: raw.wood, fire: raw.fire, earth: raw.earth, metal: raw.metal, water: raw.water };
    weighted[BRANCHES[mp.branch].el] += 1; // 월지(계절) 가중
    var totalW = 0;
    EL_ORDER.forEach(function (k) { totalW += weighted[k]; });
    var pct = {};
    EL_ORDER.forEach(function (k) { pct[k] = Math.round(weighted[k] / totalW * 100); });

    var sorted = EL_ORDER.slice().sort(function (a, b) {
      if (weighted[a] !== weighted[b]) return weighted[a] - weighted[b];
      if (raw[a] !== raw[b]) return raw[a] - raw[b];
      return ELEMENTS[a].order - ELEMENTS[b].order;
    });
    var minW = weighted[sorted[0]];
    var deficient = sorted.filter(function (k) { return weighted[k] === minW; }).slice(0, 2);
    if (!deficient.length) deficient = [sorted[0]];
    var excess = sorted[sorted.length - 1];
    var yongsin = deficient[0];

    var seedKey = [inp.year, inp.month, inp.day, inp.isLunar ? (inp.leap ? 'L2' : 'L') : 'S', inp.hour == null ? '' : inp.hour, inp.gender || ''].join('-');
    var seed = hashStr(seedKey);
    var rng = makeRng(seed);

    var Y = FD.YEAR_2027;
    var gStemKey = tenGod(dp.stem, Y.stem);
    var gBranchKey = tenGod(dp.stem, branchVirtualStem(Y.branch));
    var gStemObj = FD.TEN_GODS[gStemKey];
    var gBranchObj = FD.TEN_GODS[gBranchKey];

    var yStemEl = STEMS[Y.stem].el, yBranchEl = BRANCHES[Y.branch].el;
    var harmony = 0;
    [yStemEl, yBranchEl].forEach(function (el, i) {
      var w = i === 0 ? 8 : 6;
      if (el === yongsin) harmony += w;
      else if (GEN[el] === yongsin) harmony += w * 0.6;
      else if (CTRL[el] === yongsin) harmony -= w * 0.4;
    });
    var spread = weighted[sorted[sorted.length - 1]] - weighted[sorted[0]];
    var balanceBonus = spread <= 2 ? 5 : spread <= 3 ? 2 : 0;
    var score = Math.round(clamp(64 + gStemObj.score + harmony + balanceBonus + (deficient.length === 1 ? 3 : -1) + (rng() * 8 - 3), 55, 98));
    var grade = score >= 90 ? '최상길' : score >= 80 ? '대길' : score >= 70 ? '중길' : '평길';
    var scoreBand = score >= 82 ? 'top' : score >= 70 ? 'good' : 'fair';

    /* 키워드 3개 */
    var elKeyword = { wood: '새싹', fire: '불씨', earth: '중심', metal: '정리', water: '여유' };
    var themePool = score >= 80 ? ['도약', '기회', '인연', '반짝', '확장', '행운'] : score >= 70 ? ['꾸준', '균형', '정비', '호흡', '성장'] : ['충전', '휴식', '내실', '천천히', '회복'];
    var kws = [gStemObj.keyword, elKeyword[yongsin], pick(themePool, rng)];

    var dm = FD.DAY_MASTER[dp.stem];
    var name = (inp.name || '').trim();
    var who = name ? name + '님' : '당신';

    var lackObj = ELEMENTS[yongsin];
    var summary = '2027년은 ' + Y.label + ' ' + Y.name + '년입니다. ' + dm.title + '(' + dm.hanja + ')인 ' + who + '에게, 이 해의 천간 ‘정(丁)화’는 ' + gStemObj.name + josa(gStemObj.name, '으로', '로') + ' 들어와 ' + gStemObj.vibe + ' 기운이 흐릅니다. ' +
      gStemObj.line + ' ' +
      '사주에서 ' + deficient.map(function (k) { return ELEMENTS[k].name + '(' + ELEMENTS[k].hanja + ')'; }).join('·') + ' 기운이 ' +
      (deficient.length > 1 ? '함께 ' : '') + '부족한 편이라, ' + lackObj.lackTitle + '이 2027년의 열쇠입니다. ' +
      FD.SCORE_LINES[scoreBand];

    /* 분야별 운세 (4) */
    var areaMod = {
      money: { jeongjae: 0.9, pyeonjae: 0.7, siksin: 0.4, sanggwan: 0.1, geopjae: -0.9, bijeon: -0.2, jeonggwan: 0.1, pyeongwan: -0.2, jeongin: 0.1, pyeonin: 0 },
      love: { jeonggwan: 0.5, pyeongwan: 0.3, jeongin: 0.5, jeongjae: 0.4, pyeonjae: 0.2, siksin: 0.3, sanggwan: 0.1, geopjae: -0.5, bijeon: -0.2, pyeonin: 0.1 },
      work: { jeonggwan: 0.7, pyeonjae: 0.5, siksin: 0.6, sanggwan: 0.3, jeongin: 0.5, pyeonin: 0.2, geopjae: -0.3, bijeon: 0.1, pyeongwan: -0.2, jeongjae: 0.2 },
      health: { pyeongwan: -0.7, sanggwan: -0.3, geopjae: -0.2, jeongin: 0.5, jeongjae: 0.2, siksin: 0.2, bijeon: 0, pyeonjae: 0, pyeonin: 0.1, jeonggwan: 0.1 }
    };
    var areaNames = { money: '재물운', love: '애정운', work: '일·학업운', health: '건강운' };
    var areas = ['money', 'love', 'work', 'health'].map(function (key) {
      var sc = 3.2 + (rng() * 2 - 1) * 1.15 + (areaMod[key][gStemKey] || 0) + harmony * 0.02;
      sc = Math.round(clamp(sc, 1.4, 4.9) * 10) / 10;
      var band = sc >= 4.1 ? 'high' : sc >= 2.9 ? 'mid' : 'low';
      var line = pick(FD.AREA_LINES[key][band], rng);
      return { key: key, name: areaNames[key], score: sc, band: band, line: line };
    });

    /* 월별 흐름 (2027 1~12월) */
    var months = FD.MONTHS_2027.map(function (mo) {
      var tgKey = tenGod(dp.stem, mo.stem);
      var tgObj = FD.TEN_GODS[tgKey];
      var mel = STEMS[mo.stem].el, bel = BRANCHES[mo.branch].el;
      var sc = 63 + tgObj.score * 2.4;
      if (deficient.indexOf(mel) >= 0) sc += 8;
      if (deficient.indexOf(bel) >= 0) sc += 6;
      if (excess === mel || excess === bel) sc -= 5;
      else if (GEN[excess] === mel || GEN[excess] === bel) sc -= 2;
      if (((mo.branch - dp.branch) + 12) % 12 === 6) sc -= 4; // 일지와 충
      if (mo.branch === dp.branch) sc += 2;                    // 일지와 같은 지지
      if (hp && ((mo.branch - hp.branch) + 12) % 12 === 6) sc -= 1;
      sc += rng() * 8 - 4;
      sc = Math.round(clamp(sc, 42, 97));
      var band = sc >= 80 ? 'high' : sc >= 68 ? 'mid' : 'low';
      var line = pick(FD.MONTH_LINES[band], rng);
      return {
        month: mo.month, stem: mo.stem, branch: mo.branch, word: mo.word,
        pillar: pillarName(mo.stem, mo.branch),
        score: sc, band: band,
        keyword: tgObj.keyword,
        tg: tgObj.name,
        line: mo.month + '월은 ' + mo.word + '월(' + pillarHanja(mo.stem, mo.branch) + '), ' + tgObj.vibe + ' 달입니다. ' + line
      };
    });
    var byScore = months.slice().sort(function (a, b) { return b.score - a.score; });
    var bestMonths = byScore.slice(0, 2).sort(function (a, b) { return a.month - b.month; });
    var worstMonth = byScore[byScore.length - 1];

    /* 행운 */
    var lucky = {
      color: lackObj.luckColor,
      number: 1 + (seed % 9),
      dir: lackObj.dir,
      element: lackObj.name + '(' + lackObj.hanja + ')'
    };

    /* 대운 (성별을 고른 경우만) */
    var daeun = null;
    if (inp.gender) {
      try { daeun = computeDaeun(inp, solar, yp, mp, dp.stem); } catch (e) { daeun = null; }
    }
    var oneLine = FD.SCORE_LINES[scoreBand];

    return {
      input: inp, name: name, who: who, oneLine: oneLine,
      solar: solar, lunar: lunar,
      pillars: { year: yp, month: mp, day: dp, hour: hp },
      dm: dm, dayMasterIndex: dp.stem,
      raw: raw, weighted: weighted, pct: pct, deficient: deficient, excess: excess, yongsin: yongsin,
      year: Y, tenGod: { stem: gStemKey, branch: gBranchKey, stemObj: gStemObj, branchObj: gBranchObj },
      score: score, grade: grade, scoreBand: scoreBand,
      keywords: kws, summary: summary, areas: areas,
      months: months, bestMonths: bestMonths, worstMonth: worstMonth,
      lucky: lucky, daeun: daeun
    };
  }

  function computeDaeun(inp, solar, yp, mp, dayStem) {
    var termsList = [];
    function pushTerms(y) {
      FD.SOLAR_TERMS.forEach(function (t) { termsList.push({ y: y, m: t[0], d: t[1] }); });
    }
    pushTerms(solar.year - 1); pushTerms(solar.year); pushTerms(solar.year + 1);
    termsList.sort(function (a, b) { return dayNumber(a.y, a.m, a.d) - dayNumber(b.y, b.m, b.d); });
    var bday = dayNumber(solar.year, solar.month, solar.day);
    var yangYear = (yp.stem % 2 === 0);
    var forward = inp.gender === 'm' ? yangYear : !yangYear; // 陽男陰女 順
    var target = null;
    for (var i = 0; i < termsList.length; i++) {
      var t = termsList[i], td = dayNumber(t.y, t.m, t.d);
      if (forward ? td > bday : td <= bday) { target = td; break; }
    }
    var days = target === null ? 30 : Math.abs(target - bday);
    var startAge = Math.max(1, Math.round(days / 3));
    var m60 = sixtyIndex(mp.stem, mp.branch);
    var dir = forward ? 1 : -1;
    var age2027 = 2027 - inp.year;
    var n = Math.floor((age2027 - startAge) / 10);
    if (n < 0) return { beforeStart: true, startAge: startAge, age2027: age2027 };
    var idx = ((m60 + (n + 1) * dir) % 60 + 60) % 60;
    var stem = idx % 10, branch = idx % 12;
    return {
      beforeStart: false, startAge: startAge, age2027: age2027, n: n,
      stem: stem, branch: branch, name: pillarName(stem, branch), hanja: pillarHanja(stem, branch),
      element: ELEMENTS[STEMS[stem].el].name,
      tenGod: FD.TEN_GODS[tenGod(dayStem, stem)],
      fromAge: startAge + n * 10, toAge: startAge + n * 10 + 9
    };
  }

  /* ---------------- Rendering: fortune ---------------- */
  function elTag(el) {
    var e = ELEMENTS[el];
    return '<span class="el-tag" style="background:' + e.color + '">' + e.name + '</span>';
  }

  function pillarBox(label, p, isMe) {
    if (!p) {
      return '<div class="pillar pillar-unknown"><div class="pillar-pos">' + label + '</div><div class="pillar-hanja">모름</div><div class="pillar-el"><span class="el-tag" style="background:#c3b39d">시간 미입력</span></div></div>';
    }
    return '<div class="pillar' + (isMe ? ' is-me' : '') + '"><div class="pillar-pos">' + label + '</div>' +
      '<div class="pillar-hanja">' + pillarHanja(p.stem, p.branch) + '</div>' +
      '<div class="pillar-el">' + elTag(STEMS[p.stem].el) + elTag(BRANCHES[p.branch].el) + '</div></div>';
  }

  function itemCardHtml(item) {
    var e = ELEMENTS[item.element];
    return '<article class="item-card" data-item="' + item.id + '">' +
      '<div class="item-head"><span class="item-emoji" style="background:' + e.soft + '" aria-hidden="true">' + e.icon + '</span>' +
      '<span class="item-badge">' + esc(item.badge) + '</span></div>' +
      '<h4 class="item-name">' + esc(item.name) + '</h4>' +
      '<p class="item-tag">' + esc(item.tagline) + '</p>' +
      '<div class="item-foot"><div class="item-price"><b>' + won(item.price) + '</b>' +
      '<small>리뷰 ' + num(item.reviews) + '개 · 2026.12.26 기준</small></div>' +
      '<a class="item-link" href="' + esc(item.link) + '" target="_blank" rel="sponsored noopener noreferrer">쿠팡에서 보기 →</a></div></article>';
  }

  function itemsFor(el) { return FD.ITEMS.filter(function (it) { return it.element === el; }); }

  function renderFortune(result, source) {
    state.result = result;
    gaEvent('fortune_result', {
      score: result.score,
      grade: result.grade,
      day_master: result.dm.title,
      deficient_elements: result.deficient.map(function (k) { return ELEMENTS[k].name; }).join(','),
      source: source || 'form'
    });
    var host = $('#fortune-result');
    var p = result.pillars;
    var dm = result.dm;
    var lack = result.deficient.map(function (k) { return ELEMENTS[k]; });
    var primaryItems = [];
    result.deficient.forEach(function (k) { primaryItems = primaryItems.concat(itemsFor(k)); });
    var otherEls = EL_ORDER.filter(function (k) { return result.deficient.indexOf(k) < 0; });

    var bars = EL_ORDER.map(function (k) {
      var e = ELEMENTS[k];
      var w = result.weighted[k], pct = result.pct[k];
      var width = clamp(Math.round(pct * 1.35), 8, 100);
      var isLack = result.deficient.indexOf(k) >= 0;
      return '<div class="el-bar-row' + (isLack ? ' is-lack' : '') + '">' +
        '<div class="el-bar-name" style="color:' + e.color + '">' + e.name + '<small>' + e.hanja + '</small></div>' +
        '<div class="el-track"><div class="el-fill" style="width:' + width + '%;background:linear-gradient(90deg,' + e.color + 'cc,' + e.color + ')"></div></div>' +
        '<div class="el-bar-val">' + pct + '%<br><small style="font-weight:600;color:#85725f">' + w + '개</small></div></div>';
    }).join('');

    var monthCols = result.months.map(function (mo) {
      var h = clamp(Math.round((mo.score - 40) / 57 * 100), 14, 100);
      return '<button type="button" class="mcol' + (mo.band === 'high' ? ' is-high' : mo.band === 'low' ? ' is-low' : '') + '" data-month="' + mo.month + '" aria-label="' + mo.month + '월 ' + mo.score + '점">' +
        '<span class="mcol-score">' + mo.score + '</span>' +
        '<span class="mbar-track"><span class="mbar" style="height:' + h + '%"></span></span>' +
        '<span class="mcol-label">' + mo.month + '월</span></button>';
    }).join('');

    var highlightHtml = result.bestMonths.map(function (m) {
      return '<div class="mh-row"><span class="mh-badge good">최고</span><b>' + m.month + '월</b> ' + esc(m.keyword) + ' · ' + m.score + '점</div>';
    }).join('') + '<div class="mh-row"><span class="mh-badge">주의</span><b>' + result.worstMonth.month + '월</b> ' + esc(result.worstMonth.keyword) + ' · ' + result.worstMonth.score + '점</div>';

    var areaHtml = result.areas.map(function (a) {
      var starCount = Math.round(a.score);
      var stars = '';
      for (var i = 1; i <= 5; i++) stars += '<span class="' + (i <= starCount ? 'on' : 'off') + '">★</span>';
      return '<div class="area-card"><div class="area-top"><span class="area-name">' + a.name + '</span><span class="area-score">' + a.score.toFixed(1) + '</span></div>' +
        '<div class="area-stars" aria-hidden="true">' + stars + '</div><p>' + esc(a.line) + '</p></div>';
    }).join('');

    var pillarHtml = pillarBox('년주 · 조상', p.year) + pillarBox('월주 · 부모/환경', p.month) + pillarBox('일주 · 나/배우자', p.day, true) + pillarBox('시주 · 미래/자녀', p.hour);

    var daeunHtml = '';
    if (result.daeun) {
      if (result.daeun.beforeStart) {
        daeunHtml = '<div class="daeun-box"><div class="daeun-pillar">~</div><p>대운이 시작되기 전입니다. 대운수 <b>' + result.daeun.startAge + '세</b>부터 첫 대운이 들어옵니다. (2027년 만 ' + result.daeun.age2027 + '세 기준)</p></div>';
      } else {
        var d = result.daeun;
        var tgObj = FD.TEN_GODS[tenGod(result.dayMasterIndex, d.stem)];
        daeunHtml = '<div class="daeun-box"><div class="daeun-pillar">' + STEMS[d.stem].ch + BRANCHES[d.branch].ch + '</div>' +
          '<p><b>' + d.name + '(' + d.hanja + ') 대운</b> · 만 ' + d.fromAge + '~' + d.toAge + '세 (' + ELEMENTS[STEMS[d.stem].el].name + ' 기운) — ' + tgObj.name + '의 자리로, ' + esc(tgObj.tone) + '입니다.</p></div>';
      }
    }

    var html = '' +
      /* 1. 총운 hero */
      '<div class="res-hero" id="res-hero">' +
      '<div class="res-top"><div><p class="res-name">' + esc(result.who) + '의 2027 신년운세</p>' +
      '<p class="res-meta">' + (result.input.isLunar ? '음력 ' + result.input.year + '.' + result.input.month + '.' + result.input.day + (result.input.leap ? ' (윤달)' : '') + ' → 양력 ' + result.solar.year + '.' + result.solar.month + '.' + result.solar.day : '양력 ' + result.solar.year + '.' + result.solar.month + '.' + result.solar.day) + ' · ' + dm.title + '(' + dm.hanja + ')' + (p.hour ? ' · ' + pad2(result.input.hour) + ':' + pad2(result.input.minute) : ' · 시간 모름') + '</p></div>' +
      '<div class="res-year-badge"><b>' + result.year.name + '</b><span>' + result.year.label + '</span></div></div>' +
      '<div class="res-score-row">' +
      '<div class="score-ring"><svg viewBox="0 0 112 112" aria-hidden="true"><defs><linearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f2cd7c"/><stop offset="1" stop-color="#e0552f"/></linearGradient></defs>' +
      '<circle class="ring-bg" cx="56" cy="56" r="47"/>' +
      '<circle class="ring-fg" cx="56" cy="56" r="47" stroke-dasharray="' + (2 * Math.PI * 47).toFixed(1) + '" stroke-dashoffset="' + (2 * Math.PI * 47 * (1 - result.score / 100)).toFixed(1) + '"/></svg>' +
      '<div class="score-ring-num"><b>' + result.score + '</b><small>2027 총운</small></div></div>' +
      '<div class="res-score-text"><span class="res-grade">' + result.grade + ' · ' + result.tenGod.stemObj.name + '의 해</span>' +
      '<p class="res-oneline">' + esc(result.oneLine) + '</p></div></div>' +
      '<div class="res-kws">' + result.keywords.map(function (k, i) { return '<span class="kw-chip"><b>0' + (i + 1) + '</b>' + esc(k) + '</span>'; }).join('') + '</div>' +
      '</div>' +

      /* 2. 사주팔자 */
      '<section class="card sec" aria-label="사주팔자">' +
      '<div class="sec-head"><span class="sec-num">1</span><h3 class="sec-title">내 사주팔자 · 일간</h3></div>' +
      '<div class="pillars">' + pillarHtml + '</div>' +
      '<p class="dm-line"><b>' + dm.title + '(' + dm.hanja + ') · ' + dm.symbol + '</b> — ' + esc(dm.line) + '</p>' +
      daeunHtml + '</section>' +

      /* 3. 2027 총운 */
      '<section class="card sec" aria-label="2027년 총운">' +
      '<div class="sec-head"><span class="sec-num">2</span><h3 class="sec-title">2027 정미년 총운</h3></div>' +
      '<p class="res-summary" style="margin:0 0 14px;font-size:14.5px;line-height:1.75;color:#4a3525">' + esc(result.summary) + '</p>' +
      '<div class="areas">' + areaHtml + '</div></section>' +

      /* 4. 오행 균형 */
      '<section class="card sec" aria-label="오행 균형">' +
      '<div class="sec-head"><span class="sec-num">3</span><h3 class="sec-title">오행 균형 — 부족한 기운</h3></div>' +
      '<div class="el-bars">' + bars + '</div>' +
      '<div class="lack-box"><h4>' + lack.map(function (e) { return e.name + '(' + e.hanja + ') ' + e.icon; }).join(' · ') + ' 부족</h4>' +
      '<p>' + lack.map(function (e) { return e.lackLine; }).join(' ') + '</p>' +
      '<p class="lack-tip">💡 ' + esc(lack[0].tip) + '</p></div>' +
      '<div class="lucky-grid" style="margin-top:12px">' +
      '<div class="lucky-item"><span>행운의 색</span><b>' + esc(result.lucky.color) + '</b></div>' +
      '<div class="lucky-item"><span>행운의 숫자</span><b>' + result.lucky.number + '</b></div>' +
      '<div class="lucky-item"><span>행운의 방향</span><b>' + esc(result.lucky.dir) + '</b></div>' +
      '<div class="lucky-item"><span>보충할 기운</span><b>' + esc(result.lucky.element) + '</b></div>' +
      '</div></section>' +

      /* 5. 월별 흐름 */
      '<section class="card sec" aria-label="2027 월별 흐름">' +
      '<div class="sec-head"><span class="sec-num">4</span><h3 class="sec-title">2027 월별 흐름</h3></div>' +
      '<p class="sec-sub">막대를 눌러 달마다의 흐름을 확인해 보세요. (절기 기준 월운)</p>' +
      '<div class="months-wrap"><div class="months-chart" role="group" aria-label="2027년 1월부터 12월 점수">' + monthCols + '</div></div>' +
      '<div class="month-detail" id="month-detail" aria-live="polite"></div>' +
      '<div class="month-highlights">' + highlightHtml + '</div></section>' +

      /* 6. 개운템 */
      '<section class="card sec" aria-label="2027 개운 아이템">' +
      '<div class="sec-head"><span class="sec-num">5</span><h3 class="sec-title">부족한 기운 채우는 2027 개운템</h3></div>' +
      '<p class="items-note">' + lack.map(function (e) { return '<b>' + e.name + '(' + e.hanja + ')</b> ' + esc(e.itemWhy); }).join(' ') + ' 부담 없는 1~2만 원대 위주로 골랐어요.</p>' +
      '<div class="items-list">' + primaryItems.map(itemCardHtml).join('') + '</div>' +
      '<details style="margin-top:12px"><summary style="cursor:pointer;font-weight:800;font-size:14px;color:#8f2718;min-height:44px;display:flex;align-items:center">다른 기운 아이템도 함께 보기 (' + otherEls.length + '가지 기운)</summary>' +
      '<div class="items-list" style="margin-top:10px">' + otherEls.map(function (k) {
        return itemsFor(k).map(itemCardHtml).join('');
      }).join('') + '</div></details>' +
      '<div class="disclosure-box">' + FD.DISCLOSURE + '<br>가격·리뷰 수는 2026.12.26 기준이며 실제 가격은 변동될 수 있습니다.</div>' +
      '</section>' +

      /* 7. 공유 */
      '<section class="card sec" aria-label="결과 공유">' +
      '<div class="sec-head"><span class="sec-num">6</span><h3 class="sec-title">결과 저장 · 공유</h3></div>' +
      '<div class="share-row">' +
      '<button type="button" class="btn btn-primary" id="btn-card">📸 결과 카드 이미지 저장</button>' +
      '<button type="button" class="btn btn-ghost" id="btn-copy">🔗 링크 복사</button>' +
      '<button type="button" class="btn btn-ghost" id="btn-share">💬 카카오톡 · SNS 공유</button>' +
      '</div>' +
      '<div class="url-box" id="url-box">' + esc(fortuneShareUrl()) + '</div></section>' +

      '<p class="hint" style="margin-top:16px;color:#a99680">재미로 보는 2027 신년운세입니다. 즐겁게 보고, 좋은 한 해 보내세요! 🐑</p>';

    host.innerHTML = html;
    host.hidden = false;

    /* month detail init */
    var selectedMonth = result.bestMonths[0] ? result.bestMonths[0].month : 1;
    showMonthDetail(selectedMonth, true);
    host.addEventListener('click', onFortuneResultClick);

    /* bind share buttons */
    $('#btn-card').addEventListener('click', function () { openFortuneCard(); });
    $('#btn-copy').addEventListener('click', function () { copyText(fortuneShareUrl()); toast('결과 링크를 복사했어요!'); });
    $('#btn-share').addEventListener('click', function () { shareResult(fortuneShareText(), fortuneShareUrl()); });
  }

  function showMonthDetail(month, silent) {
    if (!state.result) return;
    var mo = state.result.months[month - 1];
    if (!mo) return;
    $$('#fortune-result .mcol').forEach(function (b) { b.classList.toggle('is-selected', Number(b.getAttribute('data-month')) === month); });
    var d = $('#month-detail');
    if (d) {
      d.innerHTML = '<div class="month-detail-top"><b>' + mo.month + '월 · ' + mo.word + '월(' + pillarHanja(mo.stem, mo.branch) + ')</b><span class="md-score">' + mo.score + '점</span></div>' +
        '<span class="md-kw">' + esc(mo.keyword) + ' · ' + esc(mo.tg) + '</span>' +
        '<p>' + esc(mo.line) + '</p>';
    }
    if (!silent) toast(mo.month + '월: ' + mo.score + '점 · ' + mo.keyword);
  }

  function onFortuneResultClick(ev) {
    var col = ev.target.closest ? ev.target.closest('.mcol') : null;
    if (col) { showMonthDetail(Number(col.getAttribute('data-month'))); }
  }

  /* ---------------- Share URLs & text ---------------- */
  function baseUrl() { return location.origin + location.pathname; }

  function fortuneShareUrl() {
    var r = state.result; if (!r) return baseUrl();
    var i = r.input;
    var q = new URLSearchParams();
    q.set('tab', 'fortune');
    q.set('d', '' + i.year + pad2(i.month) + pad2(i.day));
    q.set('c', i.isLunar ? 'l' : 's');
    if (i.isLunar && i.leap) q.set('l', '1');
    if (i.hour !== null && i.hour !== undefined) q.set('t', pad2(i.hour) + pad2(i.minute || 0));
    if (i.gender) q.set('g', i.gender);
    if (r.name) q.set('n', r.name);
    return baseUrl() + '?' + q.toString();
  }
  function fortuneShareText() {
    var r = state.result; if (!r) return '';
    var lack = r.deficient.map(function (k) { return ELEMENTS[k].name + '(' + ELEMENTS[k].hanja + ')'; }).join('·');
    return '2027 ' + r.year.label + ' 신년운세 — 내 총운 ' + r.score + '점(' + r.grade + ') · 부족한 기운 ' + lack + ' · 키워드 ' + r.keywords.join(', ');
  }

  function quizShareUrl(code, asFriendInvite) {
    var q = new URLSearchParams();
    q.set('tab', 'quiz');
    if (asFriendInvite) q.set('ref', code); else q.set('q', code);
    return baseUrl() + '?' + q.toString();
  }

  /* ---------------- copy / share ---------------- */
  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).catch(function () { fallbackCopy(text); });
    }
    fallbackCopy(text);
    return Promise.resolve();
  }
  function fallbackCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text; ta.setAttribute('readonly', '');
    ta.style.position = 'fixed'; ta.style.top = '-1000px';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); } catch (e) {}
    document.body.removeChild(ta);
  }
  function shareResult(text, url) {
    if (navigator.share) {
      navigator.share({ title: '2027 정미년 신년운세 · 성향테스트', text: text, url: url })
        .catch(function (e) { if (e && e.name === 'AbortError') return; copyText(text + ' ' + url); toast('링크를 복사했어요!'); });
    } else {
      copyText(text + ' ' + url); toast('링크를 복사했어요! 붙여넣기로 공유하세요');
    }
  }

  /* ---------------- Result cards (Canvas) ---------------- */
  function siteAddress() {
    var host = location.host || '';
    var path = (location.pathname && location.pathname !== '/' && location.pathname !== '/index.html') ? location.pathname.replace(/\/$/, '') : '';
    return host + path;
  }
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function drawCoverBg(ctx, W, H) {
    var g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#3d1b12'); g.addColorStop(.55, '#23120c'); g.addColorStop(1, '#170d09');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    var rg = ctx.createRadialGradient(W * 0.95, 40, 10, W * 0.95, 40, 520);
    rg.addColorStop(0, 'rgba(242,205,124,0.42)'); rg.addColorStop(1, 'rgba(242,205,124,0)');
    ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
    var rg2 = ctx.createRadialGradient(0, H - 40, 10, 0, H - 40, 560);
    rg2.addColorStop(0, 'rgba(224,85,47,0.45)'); rg2.addColorStop(1, 'rgba(224,85,47,0)');
    ctx.fillStyle = rg2; ctx.fillRect(0, 0, W, H);
    /* 장식 테두리 */
    ctx.strokeStyle = 'rgba(242,205,124,0.35)'; ctx.lineWidth = 3;
    roundRect(ctx, 28, 28, W - 56, H - 56, 40); ctx.stroke();
    /* 羊 워터마크 */
    ctx.save();
    ctx.font = '900 420px "Noto Serif KR", serif';
    ctx.fillStyle = 'rgba(242,205,124,0.06)';
    ctx.textAlign = 'right'; ctx.textBaseline = 'bottom';
    ctx.fillText('羊', W + 20, H - 30);
    ctx.restore();
  }
  function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
    var chars = Array.from(text);
    var line = '', yy = y;
    for (var i = 0; i < chars.length; i++) {
      var test = line + chars[i];
      if (ctx.measureText(test).width > maxWidth && line) {
        ctx.fillText(line, x, yy);
        line = chars[i]; yy += lineHeight;
      } else line = test;
    }
    if (line) { ctx.fillText(line, x, yy); yy += lineHeight; }
    return yy;
  }
  function drawChip(ctx, text, x, y, opts) {
    opts = opts || {};
    var font = opts.font || '700 26px "Pretendard Variable", Pretendard, sans-serif';
    ctx.font = font;
    var padX = opts.padX || 22, h = opts.h || 54;
    var w = ctx.measureText(text).width + padX * 2;
    roundRect(ctx, x, y, w, h, h / 2);
    ctx.fillStyle = opts.bg || 'rgba(255,245,230,0.10)'; ctx.fill();
    if (opts.border !== false) { ctx.strokeStyle = opts.stroke || 'rgba(242,205,124,0.40)'; ctx.lineWidth = 2; ctx.stroke(); }
    ctx.fillStyle = opts.color || '#ffe9c4';
    ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    ctx.fillText(text, x + padX, y + h / 2 + 2);
    ctx.textBaseline = 'alphabetic';
    return w;
  }
  function drawScoreRing(ctx, cx, cy, r, score) {
    ctx.save();
    ctx.lineWidth = 18; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,245,230,0.15)'; ctx.stroke();
    var g = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    g.addColorStop(0, '#f2cd7c'); g.addColorStop(1, '#e0552f');
    ctx.beginPath(); ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (score / 100));
    ctx.strokeStyle = g; ctx.stroke();
    ctx.fillStyle = '#fff5e3'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '900 78px "Noto Serif KR", serif';
    ctx.fillText(String(score), cx, cy - 6);
    ctx.font = '700 22px "Pretendard Variable", Pretendard, sans-serif';
    ctx.fillStyle = '#f2cd7c';
    ctx.fillText('2027 총운', cx, cy + 44);
    ctx.restore();
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  }

  function buildFortuneCardCanvas() {
    var r = state.result; if (!r) return null;
    var W = 900, H = 1200;
    var c = document.createElement('canvas'); c.width = W; c.height = H;
    var ctx = c.getContext('2d');
    drawCoverBg(ctx, W, H);

    /* header */
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#f2cd7c'; ctx.font = '700 26px "Pretendard Variable", Pretendard, sans-serif';
    ctx.fillText('2027 丁未年 · 붉은 양의 해', 70, 108);
    ctx.fillStyle = '#fff6e8'; ctx.font = '900 64px "Noto Serif KR", serif';
    ctx.fillText('신년운세', 68, 186);

    ctx.fillStyle = '#f3dfc2'; ctx.font = '700 30px "Pretendard Variable", Pretendard, sans-serif';
    var who = r.who;
    if (ctx.measureText(who).width > 420) who = who.slice(0, 10) + '…';
    ctx.fillText(who + '의 2027', 70, 240);

    /* score ring */
    drawScoreRing(ctx, W - 190, 170, 96, r.score);

    /* grade chip */
    drawChip(ctx, r.grade + ' · ' + r.tenGod.stemObj.name + '의 해', 70, 270, { bg: 'rgba(242,205,124,0.92)', color: '#4a270a', stroke: 'transparent', font: '800 26px "Pretendard Variable", Pretendard, sans-serif' });

    ctx.fillStyle = '#f7e8d2'; ctx.font = '500 28px "Pretendard Variable", Pretendard, sans-serif';
    var yEnd = wrapText(ctx, r.oneLine, 70, 366, W - 140, 40);

    /* keywords */
    var kx = 70, ky = yEnd + 10;
    r.keywords.forEach(function (k) { kx += drawChip(ctx, '#' + k, kx, ky, {}) + 12; });

    /* 오행 bars */
    var by = ky + 90;
    ctx.fillStyle = '#f2cd7c'; ctx.font = '700 24px "Pretendard Variable", Pretendard, sans-serif';
    ctx.fillText('오행 균형', 70, by);
    by += 28;
    var barX = 200, barW = 520, barH = 26;
    EL_ORDER.forEach(function (k, i) {
      var e = ELEMENTS[k];
      var yy = by + i * 46;
      ctx.fillStyle = e.color; ctx.font = '900 28px "Noto Serif KR", serif'; ctx.textAlign = 'left';
      ctx.fillText(e.name, 70, yy + 24);
      ctx.fillStyle = 'rgba(255,245,230,0.12)'; roundRect(ctx, barX, yy, barW, barH, 13); ctx.fill();
      var w = Math.max(14, barW * Math.min(1, r.pct[k] / 45));
      ctx.fillStyle = e.color; roundRect(ctx, barX, yy, w, barH, 13); ctx.fill();
      ctx.fillStyle = '#f3dfc2'; ctx.font = '700 24px "Pretendard Variable", Pretendard, sans-serif';
      ctx.fillText(r.pct[k] + '%', barX + barW + 18, yy + 22);
      if (r.deficient.indexOf(k) >= 0) {
        ctx.fillStyle = '#ffb199'; ctx.font = '800 20px "Pretendard Variable", Pretendard, sans-serif';
        ctx.fillText('부족', barX + barW + 100, yy + 21);
      }
    });

    /* 부족 기운 + 개운템 */
    var ly = by + 5 * 46 + 22;
    var lack = r.deficient.map(function (k) { return ELEMENTS[k].name + '(' + ELEMENTS[k].hanja + ') ' + ELEMENTS[k].icon; }).join(' · ');
    ctx.fillStyle = '#ffd9a8'; ctx.font = '800 30px "Noto Serif KR", serif';
    ctx.fillText('부족한 기운: ' + lack, 70, ly);
    var items = [];
    r.deficient.forEach(function (k) { items = items.concat(itemsFor(k).slice(0, 2)); });
    ctx.fillStyle = '#f7e8d2'; ctx.font = '500 26px "Pretendard Variable", Pretendard, sans-serif';
    var iy = ly + 44;
    items.slice(0, 2).forEach(function (it) {
      var t = '✦ ' + it.short + ' — ' + won(it.price);
      ctx.fillText(t, 70, iy); iy += 38;
    });

    /* footer */
    ctx.strokeStyle = 'rgba(242,205,124,0.28)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(70, H - 136); ctx.lineTo(W - 70, H - 136); ctx.stroke();
    ctx.fillStyle = '#f2cd7c'; ctx.font = '800 26px "Pretendard Variable", Pretendard, sans-serif';
    ctx.fillText('나도 보기 → ' + siteAddress(), 70, H - 96);
    ctx.fillStyle = 'rgba(236,217,188,0.72)'; ctx.font = '500 19px "Pretendard Variable", Pretendard, sans-serif';
    wrapText(ctx, '이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.', 70, H - 64, W - 140, 24);
    return c;
  }

  function buildQuizCardCanvas(code) {
    var t = QD.TYPES[code]; if (!t) return null;
    var el = ELEMENTS[t.element];
    var W = 900, H = 1200;
    var c = document.createElement('canvas'); c.width = W; c.height = H;
    var ctx = c.getContext('2d');
    drawCoverBg(ctx, W, H);

    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#f2cd7c'; ctx.font = '700 26px "Pretendard Variable", Pretendard, sans-serif';
    ctx.fillText('2027 생존 본능 테스트 · 붉은 양의 해', W / 2, 120);
    ctx.font = '900 170px "Pretendard Variable", "Apple Color Emoji", "Segoe UI Emoji", sans-serif';
    ctx.fillText(t.emoji, W / 2, 330);
    ctx.fillStyle = '#fff6e8'; ctx.font = '900 104px "Noto Serif KR", serif';
    ctx.fillText(t.name, W / 2, 480);
    ctx.fillStyle = '#f3dfc2'; ctx.font = '600 34px "Pretendard Variable", Pretendard, sans-serif';
    wrapTextCenter(ctx, t.tagline, W / 2, 548, W - 140, 46);

    /* axis chips */
    var labels = [QD.AXES.energy[t.code[0]].label, QD.AXES.spend[t.code[1]].label, QD.AXES.relation[t.code[2]].label];
    ctx.font = '800 28px "Pretendard Variable", Pretendard, sans-serif';
    var widths = labels.map(function (l) { return ctx.measureText(l).width + 44; });
    var gap = 16, total = widths.reduce(function (a, b) { return a + b; }, 0) + gap * 2;
    var cx = (W - total) / 2;
    labels.forEach(function (l, i) {
      roundRect(ctx, cx, 640, widths[i], 56, 28);
      ctx.fillStyle = 'rgba(255,245,230,0.10)'; ctx.fill();
      ctx.strokeStyle = 'rgba(242,205,124,0.40)'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#ffe9c4'; ctx.textBaseline = 'middle';
      ctx.fillText(l, cx + widths[i] / 2, 670);
      cx += widths[i] + gap;
    });
    ctx.textBaseline = 'alphabetic';

    /* keywords */
    ctx.fillStyle = '#f2cd7c'; ctx.font = '800 30px "Pretendard Variable", Pretendard, sans-serif';
    ctx.fillText(t.keywords.map(function (k) { return '#' + k; }).join('  '), W / 2, 760);

    /* desc */
    ctx.fillStyle = '#f7e8d2'; ctx.font = '500 28px "Pretendard Variable", Pretendard, sans-serif';
    wrapTextCenter(ctx, t.yearLine, W / 2, 830, W - 140, 44);

    /* 궁합 코드 */
    ctx.fillStyle = '#f2cd7c'; ctx.font = '800 30px "Pretendard Variable", Pretendard, sans-serif';
    ctx.fillText('궁합 코드  ' + t.code.split('').join(' · '), W / 2, 1010);
    ctx.fillStyle = 'rgba(236,217,188,0.78)'; ctx.font = '500 22px "Pretendard Variable", Pretendard, sans-serif';
    ctx.fillText('친구에게 공유해서 우리 궁합도 확인해 보세요!', W / 2, H - 150);
    ctx.fillStyle = '#f2cd7c'; ctx.font = '800 26px "Pretendard Variable", Pretendard, sans-serif';
    ctx.fillText('나도 보기 → ' + siteAddress(), W / 2, H - 100);
    ctx.fillStyle = 'rgba(236,217,188,0.6)'; ctx.font = '500 20px "Pretendard Variable", Pretendard, sans-serif';
    ctx.fillText('2027 신년운세 · 성향테스트', W / 2, H - 62);
    return c;
  }
  function wrapTextCenter(ctx, text, cx, y, maxWidth, lineHeight) {
    var chars = Array.from(text), line = '', yy = y;
    for (var i = 0; i < chars.length; i++) {
      var test = line + chars[i];
      if (ctx.measureText(test).width > maxWidth && line) {
        ctx.fillText(line, cx, yy); line = chars[i]; yy += lineHeight;
      } else line = test;
    }
    if (line) { ctx.fillText(line, cx, yy); yy += lineHeight; }
    return yy;
  }

  /* ---------------- Modal ---------------- */
  function openCardModal(canvas, title, shareInfo) {
    if (!canvas) return;
    state.cardCanvas = canvas;
    state.cardShare = shareInfo || null;
    $('#modal-title').textContent = title || '결과 카드';
    var img = $('#card-img');
    img.src = canvas.toDataURL('image/png');
    $('#card-modal').hidden = false;
    document.body.style.overflow = 'hidden';
  }
  function closeCardModal() {
    $('#card-modal').hidden = true;
    document.body.style.overflow = '';
  }
  function downloadCard() {
    var canvas = state.cardCanvas; if (!canvas) return;
    var filename = '2027_' + (state.tab === 'quiz' ? '성향테스트' : '신년운세') + '_결과카드.png';
    if (canvas.toBlob) {
      canvas.toBlob(function (blob) {
        if (!blob) { toast('이미지 생성에 실패했어요'); return; }
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url; a.download = filename;
        document.body.appendChild(a); a.click();
        setTimeout(function () { document.body.removeChild(a); URL.revokeObjectURL(url); }, 1500);
        toast('결과 카드를 저장하고 있어요 📥');
      }, 'image/png');
    } else {
      var a2 = document.createElement('a'); a2.href = canvas.toDataURL('image/png'); a2.download = filename; a2.click();
    }
  }

  async function openFortuneCard() {
    if (!state.result) return;
    try { if (document.fonts && document.fonts.ready) await document.fonts.ready; } catch (e) {}
    var c = buildFortuneCardCanvas();
    openCardModal(c, '2027 신년운세 결과 카드', { text: fortuneShareText(), url: fortuneShareUrl() });
  }
  async function openQuizCard() {
    if (!state.quiz.type) return;
    var t = QD.TYPES[state.quiz.type];
    try { if (document.fonts && document.fonts.ready) await document.fonts.ready; } catch (e) {}
    var c = buildQuizCardCanvas(state.quiz.type);
    var text = '나의 2027 생존 본능은 ‘' + t.name + '’ ' + t.emoji + ' — ' + t.tagline + ' 너는?';
    openCardModal(c, t.name + ' 결과 카드', { text: text, url: quizShareUrl(state.quiz.type, false) });
  }

  /* ---------------- Fortune form ---------------- */
  var formState = { cal: 's', gender: '', leap: false };

  function daysInSolarMonth(y, m) { return new Date(Date.UTC(y, m, 0)).getUTCDate(); }

  function fillSelect(sel, from, to, formatter, keep) {
    var prev = keep ? sel.value : null;
    sel.innerHTML = '';
    for (var i = from; i <= to; i++) {
      var o = document.createElement('option');
      o.value = String(i);
      o.textContent = formatter ? formatter(i) : String(i);
      sel.appendChild(o);
    }
    if (prev && sel.querySelector('option[value="' + prev + '"]')) sel.value = prev;
  }

  function populateDateSelects() {
    var ySel = $('#f-year'), mSel = $('#f-month'), dSel = $('#f-day');
    var cur = dSel.value;
    var y = Number(ySel.value) || 1995, m = Number(mSel.value) || 1;
    var maxD = formState.cal === 'l' ? 30 : daysInSolarMonth(y, m);
    dSel.innerHTML = '';
    for (var d = 1; d <= maxD; d++) {
      var o = document.createElement('option'); o.value = String(d); o.textContent = d + '일'; dSel.appendChild(o);
    }
    if (cur && Number(cur) <= maxD) dSel.value = cur;
  }

  function initFortuneForm() {
    var ySel = $('#f-year'), mSel = $('#f-month'), dSel = $('#f-day');
    fillSelect(ySel, 1930, 2026, function (y) { return y + '년'; });
    ySel.value = '1995';
    fillSelect(mSel, 1, 12, function (m) { return m + '월'; });
    fillSelect(dSel, 1, 31, function (d) { return d + '일'; });
    populateDateSelects();
    ySel.addEventListener('change', populateDateSelects);
    mSel.addEventListener('change', populateDateSelects);

    $$('#cal-seg .seg-btn').forEach(function (b) {
      b.addEventListener('click', function () {
        formState.cal = b.getAttribute('data-cal');
        $$('#cal-seg .seg-btn').forEach(function (x) {
          var on = x === b; x.classList.toggle('is-active', on); x.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
        $('#leap-wrap').hidden = formState.cal !== 'l';
        if (formState.cal !== 'l') { $('#f-leap').checked = false; formState.leap = false; }
        populateDateSelects();
      });
    });
    $('#f-leap').addEventListener('change', function () { formState.leap = this.checked; });

    var hSel = $('#f-hour'), minSel = $('#f-minute');
    fillSelect(hSel, 0, 23, function (h) {
      var br = BRANCHES[Math.floor(((h + 1) % 24) / 2)];
      return pad2(h) + '시 (' + br.ch + '시)';
    });
    hSel.value = '12';
    fillSelect(minSel, 0, 55, function (m) { return pad2(m) + '분'; }, false);
    $$('#f-minute option').forEach(function (o) { if (Number(o.value) % 5 !== 0) o.remove(); });

    $('#f-notime').addEventListener('change', function () { $('#time-row').hidden = this.checked; });

    $$('#gender-seg .seg-btn').forEach(function (b) {
      b.addEventListener('click', function () {
        formState.gender = b.getAttribute('data-gender');
        $$('#gender-seg .seg-btn').forEach(function (x) {
          var on = x === b; x.classList.toggle('is-active', on); x.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
      });
    });

    $('#fortune-form').addEventListener('submit', function (ev) {
      ev.preventDefault();
      submitFortune();
    });
  }

  function readFormInput() {
    var name = ($('#f-name').value || '').trim();
    var y = Number($('#f-year').value), m = Number($('#f-month').value), d = Number($('#f-day').value);
    var isLunar = formState.cal === 'l';
    var leap = isLunar && $('#f-leap').checked;
    var notime = $('#f-notime').checked;
    var hour = null, minute = 0;
    if (!notime) { hour = Number($('#f-hour').value); minute = Number($('#f-minute').value); }
    return { name: name, year: y, month: m, day: d, isLunar: isLunar, leap: leap, hour: hour, minute: minute, gender: formState.gender };
  }

  function showFormError(msg) {
    var el = $('#form-err');
    if (!msg) { el.hidden = true; el.textContent = ''; return; }
    el.hidden = false; el.textContent = msg;
  }

  function submitFortune() {
    showFormError('');
    var inp = readFormInput();
    var result;
    try {
      result = computeFortune(inp);
    } catch (err) {
      if (err && err.code === 'INVALID_LUNAR') showFormError('음력으로는 그 날짜가 없어요. ' + inp.month + '월의 일수나 윤달 여부를 확인해 주세요.');
      else if (err && err.code === 'INVALID_SOLAR') showFormError('양력 날짜를 다시 확인해 주세요.');
      else showFormError('계산 중 문제가 생겼어요. 잠시 후 다시 시도해 주세요. (' + (err && err.message) + ')');
      return;
    }
    renderFortune(result);
    try {
      var url = fortuneShareUrl();
      history.replaceState(null, '', url);
    } catch (e) {}
    $('#fortune-hero').hidden = true;
    setTimeout(function () {
      var target = $('#fortune-result');
      if (target && target.scrollIntoView) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
    toast('2027 운세를 계산했어요 ✨');
  }

  /* ---------------- Quiz ---------------- */
  function renderQuizIntro() {
    $('#quiz-intro').hidden = false;
    $('#quiz-play').hidden = true;
    $('#quiz-result').hidden = true;
  }

  function startQuiz() {
    state.quiz.idx = 0; state.quiz.answers = [];
    $('#quiz-intro').hidden = true;
    $('#quiz-result').hidden = true;
    $('#quiz-play').hidden = false;
    renderQuizQuestion();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function renderQuizQuestion() {
    var i = state.quiz.idx;
    var q = QD.QUESTIONS[i];
    var total = QD.QUESTIONS.length;
    var pct = Math.round((i + 1) / total * 100);
    var host = $('#quiz-play');
    var opts = q.options.map(function (o, k) {
      var letter = ['A', 'B', 'C', 'D'][k];
      return '<button type="button" class="q-opt" data-opt="' + k + '"><span class="q-opt-letter" aria-hidden="true">' + letter + '</span><span>' + esc(o.t) + '</span></button>';
    }).join('');
    host.innerHTML = '<div class="card">' +
      '<div class="quiz-progress"><span class="qcount">' + (i + 1) + ' / ' + total + '</span><div class="qbar"><div class="qbar-fill" style="width:' + pct + '%"></div></div></div>' +
      '<span class="q-num">Q' + (i + 1) + '</span>' +
      '<h2 class="q-text">' + esc(q.q) + '</h2>' +
      '<div class="q-options">' + opts + '</div>' +
      (i > 0 ? '<button type="button" class="btn btn-line btn-block q-back" id="quiz-back">← 이전 질문</button>' : '') +
      '</div>';
    var btns = $$('.q-opt', host);
    btns.forEach(function (b) {
      b.addEventListener('click', function () {
        if (b.classList.contains('is-picked')) return;
        btns.forEach(function (x) { x.classList.remove('is-picked'); });
        b.classList.add('is-picked');
        var k = Number(b.getAttribute('data-opt'));
        state.quiz.answers[i] = q.options[k];
        setTimeout(function () {
          if (state.quiz.idx < QD.QUESTIONS.length - 1) {
            state.quiz.idx++; renderQuizQuestion();
            var pl = $('#quiz-play'); if (pl && pl.scrollIntoView) pl.scrollIntoView({ behavior: 'smooth', block: 'start' });
          } else {
            finishQuiz();
          }
        }, 180);
      });
    });
    var back = $('#quiz-back', host);
    if (back) back.addEventListener('click', function () {
      if (state.quiz.idx > 0) { state.quiz.idx--; renderQuizQuestion(); }
    });
  }

  function computeQuizType(answers) {
    var axes = ['d', 's', 'r'];
    var code = '';
    axes.forEach(function (ax) {
      var first = answers[0][ax], second = answers[0][ax], cFirst = 0, cSecond = 0;
      answers.forEach(function (a) {
        if (a[ax] === first) cFirst++;
        else { if (cSecond === 0) second = a[ax]; cSecond++; }
      });
      var pick;
      if (cSecond === 0) pick = first;
      else if (cFirst === cSecond) pick = answers.find(function (a) { return a[ax] === first; })[ax]; // 먼저 고른 쪽
      else pick = cFirst > cSecond ? first : second;
      code += pick.toUpperCase();
    });
    return code;
  }

  function finishQuiz() {
    var code = computeQuizType(state.quiz.answers);
    state.quiz.type = code;
    showQuizResult(code, { updateUrl: true });
  }

  function compatCalc(a, b) {
    var match = 0;
    for (var i = 0; i < 3; i++) if (a[i] === b[i]) match++;
    var score = [56, 66, 78, 92][match];
    var ta = QD.TYPES[a], tb = QD.TYPES[b];
    if (ta && tb) {
      if (ta.best === b || tb.best === a) score += 4;
      if (ta.worst === b || tb.worst === a) score -= 4;
    }
    score = clamp(score, 48, 99);
    var lines = QD.MATCH_LINES[match];
    var line = lines[hashStr(a + '>' + b) % lines.length];
    var level = match >= 3 ? '천생 궁합' : match === 2 ? '찰떡 궁합' : match === 1 ? '잘 맞는 편' : '노력형 궁합';
    return { score: score, match: match, line: line, level: level };
  }

  function typeOptionsHtml(selected) {
    return QD.TYPE_ORDER.map(function (c) {
      var t = QD.TYPES[c];
      return '<option value="' + c + '"' + (selected === c ? ' selected' : '') + '>' + t.emoji + ' ' + t.name + ' (' + c + ')</option>';
    }).join('');
  }

  function showQuizResult(code, opts) {
    opts = opts || {};
    var t = QD.TYPES[code];
    if (!t) { renderQuizIntro(); return; }
    state.quiz.type = code;
    state.tab = 'quiz';
    $('#quiz-intro').hidden = true;
    $('#quiz-play').hidden = true;
    var host = $('#quiz-result');
    host.hidden = false;

    var el = ELEMENTS[t.element];
    var items = itemsFor(t.element);
    var ref = state.quiz.ref && QD.TYPES[state.quiz.ref] ? state.quiz.ref : null;
    gaEvent('test_result', {
      type_code: code,
      type_name: t.name,
      element: el.name,
      source: opts.updateUrl ? 'quiz' : 'shared_link'
    });

    var bannerHtml = '';
    if (ref && !opts.fromResult && !state.quiz.answers.length) {
      var rt = QD.TYPES[ref];
      bannerHtml = '<div class="friend-banner"><span class="fb-emoji" aria-hidden="true">' + rt.emoji + '</span><p>친구가 보낸 테스트예요!<br>친구는 <b>' + rt.name + '</b> (' + ref + ')</p>' +
        '<button type="button" class="btn btn-primary btn-sm" id="friend-go">나도 테스트하기</button></div>';
    }

    var chips = '<span class="tc-chip"><b>' + t.code[0] + '</b>' + QD.AXES.energy[t.code[0]].label + '</span>' +
      '<span class="tc-chip"><b>' + t.code[1] + '</b>' + QD.AXES.spend[t.code[1]].label + '</span>' +
      '<span class="tc-chip"><b>' + t.code[2] + '</b>' + QD.AXES.relation[t.code[2]].label + '</span>';

    var axisDesc = '<div class="lucky-grid" style="margin-bottom:12px">' +
      '<div class="lucky-item"><span>에너지 · ' + t.code[0] + '</span><b>' + QD.AXES.energy[t.code[0]].label + '</b><p style="margin:2px 0 0;font-size:12px;color:#6b5a49">' + QD.AXES.energy[t.code[0]].desc + '</p></div>' +
      '<div class="lucky-item"><span>씀씀이 · ' + t.code[1] + '</span><b>' + QD.AXES.spend[t.code[1]].label + '</b><p style="margin:2px 0 0;font-size:12px;color:#6b5a49">' + QD.AXES.spend[t.code[1]].desc + '</p></div>' +
      '<div class="lucky-item" style="grid-column:1/-1"><span>관계 · ' + t.code[2] + '</span><b>' + QD.AXES.relation[t.code[2]].label + '</b> <span style="display:inline;font-size:12px;color:#6b5a49">' + QD.AXES.relation[t.code[2]].desc + '</span></div>' +
      '</div>';

    var html = bannerHtml +
      '<div class="type-hero" id="quiz-type-hero">' +
      '<div class="type-emoji" aria-hidden="true">' + t.emoji + '</div>' +
      '<p class="type-kicker">2027 생존 본능 테스트 · 나의 양 캐릭터</p>' +
      '<h2 class="type-name">' + t.name + '</h2>' +
      '<p class="type-tagline">' + esc(t.tagline) + '</p>' +
      '<div class="type-code">' + chips + '</div></div>' +

      '<section class="card sec"><div class="sec-head"><span class="sec-num">1</span><h3 class="sec-title">' + t.name + ' 한 줄 요약</h3></div>' +
      '<p class="type-desc">' + esc(t.desc) + '</p>' +
      '<div class="type-tags"><span class="type-tag good">강점 · ' + esc(t.strength) + '</span><span class="type-tag warn">주의 · ' + esc(t.caution) + '</span></div>' +
      axisDesc +
      '<p class="type-yearline">🐑 ' + esc(t.yearLine) + '</p></section>' +

      '<section class="card sec"><div class="sec-head"><span class="sec-num">2</span><h3 class="sec-title">' + t.name + ' 취향 아이템</h3></div>' +
      '<p class="items-note">' + el.icon + ' <b>' + el.name + '(' + el.hanja + ')</b> 기운이 어울리는 ' + t.name + '을 위한 2027 추천템이에요.</p>' +
      '<div class="items-list">' + items.map(itemCardHtml).join('') + '</div>' +
      '<div class="disclosure-box">' + FD.DISCLOSURE + '<br>가격·리뷰 수는 2026.12.26 기준이며 실제 가격은 변동될 수 있습니다.</div></section>' +

      '<section class="card sec"><div class="sec-head"><span class="sec-num">3</span><h3 class="sec-title">친구랑 궁합 보기</h3></div>' +
      '<div class="match-card"><h4>우리 궁합은 몇 점?</h4><p class="m-sub">친구의 유형을 고르면 궁합 점수와 한 줄 케미를 알려 드려요.</p>' +
      '<div class="match-row"><div><label for="friend-type">친구 유형</label><select id="friend-type">' + typeOptionsHtml(ref || t.best) + '</select></div>' +
      '<button type="button" class="btn btn-primary match-btn" id="match-btn">궁합 보기 💘</button></div>' +
      '<div id="match-result" aria-live="polite"></div></div>' +
      '<div class="share-col" style="margin-top:12px">' +
      '<button type="button" class="btn btn-ghost" id="quiz-invite">💌 친구에게 테스트 보내기 (궁합 링크)</button>' +
      '<button type="button" class="btn btn-ghost" id="quiz-copy">🔗 내 결과 링크 복사</button>' +
      '</div></section>' +

      '<section class="card sec"><div class="sec-head"><span class="sec-num">4</span><h3 class="sec-title">결과 저장 · 공유</h3></div>' +
      '<div class="share-col">' +
      '<button type="button" class="btn btn-primary" id="quiz-card">📸 결과 카드 이미지 저장</button>' +
      '<button type="button" class="btn btn-ghost" id="quiz-share">💬 카카오톡 · SNS 공유</button>' +
      '<button type="button" class="btn btn-ghost" id="quiz-retry">🔄 다시 테스트</button>' +
      '</div></section>';

    host.innerHTML = html;

    var bannerBtn = $('#friend-go', host);
    if (bannerBtn) bannerBtn.addEventListener('click', function () { $('#quiz-result').hidden = true; startQuiz(); });

    var matchBtn = $('#match-btn', host);
    if (matchBtn) matchBtn.addEventListener('click', function () {
      var f = $('#friend-type').value;
      var res = compatCalc(t.code, f);
      var ft = QD.TYPES[f];
      $('#match-result').innerHTML = '<div class="match-result"><div class="mr-score"><b>' + res.score + '</b><span>' + res.level + ' · ' + res.match + '/3 축 일치</span></div>' +
        '<p class="mr-pair">' + t.emoji + ' ' + t.name + ' × ' + ft.emoji + ' ' + ft.name + '</p><p>' + esc(res.line) + '</p></div>';
      $('#match-result').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
    /* ref가 있으면 자동으로 궁합 결과 표시 */
    if (ref && state.quiz.answers.length) {
      $('#friend-type').value = ref;
      matchBtn.click();
    }

    $('#quiz-invite').addEventListener('click', function () {
      var url = quizShareUrl(t.code, true);
      var text = '나의 2027 생존 본능은 ‘' + t.name + '’ ' + t.emoji + ' 너도 테스트하고 우리 궁합 보자!';
      if (navigator.share) shareResult(text, url); else { copyText(text + ' ' + url); toast('궁합 링크를 복사했어요!'); }
    });
    $('#quiz-copy').addEventListener('click', function () { copyText(quizShareUrl(t.code, false)); toast('내 결과 링크를 복사했어요!'); });
    $('#quiz-share').addEventListener('click', function () {
      shareResult('나의 2027 생존 본능은 ‘' + t.name + '’ ' + t.emoji + ' — ' + t.tagline + ' 너는?', quizShareUrl(t.code, false));
    });
    $('#quiz-card').addEventListener('click', openQuizCard);
    $('#quiz-retry').addEventListener('click', function () {
      state.quiz.answers = []; state.quiz.idx = 0; state.quiz.ref = null;
      try { history.replaceState(null, '', baseUrl() + '?tab=quiz'); } catch (e) {}
      renderQuizIntro();
    });

    if (opts.updateUrl) {
      try { history.replaceState(null, '', quizShareUrl(code, false)); } catch (e) {}
    }
    if (opts.updateUrl) window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /* ---------------- Tabs / Router ---------------- */
  function setTab(tab, skipUrl) {
    state.tab = tab === 'quiz' ? 'quiz' : 'fortune';
    $$('.tab').forEach(function (b) {
      var on = b.getAttribute('data-tab') === state.tab;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    $('#view-fortune').hidden = state.tab !== 'fortune';
    $('#view-quiz').hidden = state.tab !== 'quiz';
    if (!skipUrl) {
      try {
        var q = new URLSearchParams(location.search);
        q.set('tab', state.tab);
        if (state.tab === 'fortune') { q.delete('q'); q.delete('ref'); }
        else { q.delete('d'); q.delete('c'); q.delete('l'); q.delete('t'); q.delete('g'); q.delete('n'); }
        var qs = q.toString();
        history.replaceState(null, '', location.pathname + (qs ? '?' + qs : ''));
      } catch (e) {}
    }
  }

  function applyFortuneFromUrl(params) {
    var d = params.get('d');
    if (!d || !/^\d{8}$/.test(d)) return false;
    var y = Number(d.slice(0, 4)), m = Number(d.slice(4, 6)), dd = Number(d.slice(6, 8));
    if (!y || !m || !dd) return false;
    var cal = params.get('c') === 'l' ? 'l' : 's';
    var leap = params.get('l') === '1';
    var t = params.get('t');
    var gender = params.get('g') || '';
    var name = params.get('n') || '';
    var hour = null, minute = 0;
    if (t && /^\d{3,4}$/.test(t)) { t = ('0000' + t).slice(-4); hour = Number(t.slice(0, 2)); minute = Number(t.slice(2, 4)); }

    /* 폼에 반영 */
    formState.cal = cal; formState.leap = leap; formState.gender = gender;
    $$('#cal-seg .seg-btn').forEach(function (x) { var on = x.getAttribute('data-cal') === cal; x.classList.toggle('is-active', on); x.setAttribute('aria-pressed', on ? 'true' : 'false'); });
    $('#leap-wrap').hidden = cal !== 'l';
    $('#f-leap').checked = leap;
    $('#f-name').value = name;
    $('#f-year').value = String(y); $('#f-month').value = String(m);
    populateDateSelects();
    $('#f-day').value = String(dd);
    $('#f-notime').checked = (hour === null);
    $('#time-row').hidden = (hour !== null);
    if (hour !== null) { $('#f-hour').value = String(hour); $('#f-minute').value = String(Math.round(minute / 5) * 5); }
    $$('#gender-seg .seg-btn').forEach(function (x) { var on = x.getAttribute('data-gender') === gender; x.classList.toggle('is-active', on); x.setAttribute('aria-pressed', on ? 'true' : 'false'); });

    try {
      var inp = { name: name, year: y, month: m, day: dd, isLunar: cal === 'l', leap: leap, hour: hour, minute: minute, gender: gender };
      var res = computeFortune(inp);
      renderFortune(res, 'shared_link');
      $('#fortune-hero').hidden = true;
      return true;
    } catch (e) { return false; }
  }

  function initFromUrl() {
    var params = new URLSearchParams(location.search);
    var tab = params.get('tab');
    if (params.get('q') && QD.TYPES[params.get('q')]) {
      setTab('quiz', true);
      state.quiz.ref = params.get('ref') && QD.TYPES[params.get('ref')] ? params.get('ref') : null;
      showQuizResult(params.get('q'), {});
      return;
    }
    if (params.get('ref') && QD.TYPES[params.get('ref')]) {
      setTab('quiz', true);
      state.quiz.ref = params.get('ref');
      var rt = QD.TYPES[state.quiz.ref];
      var intro = $('#quiz-intro');
      var banner = document.createElement('div');
      banner.className = 'friend-banner';
      banner.innerHTML = '<span class="fb-emoji" aria-hidden="true">' + rt.emoji + '</span><p>친구가 보낸 테스트예요!<br>친구는 <b>' + rt.name + '</b> (' + state.quiz.ref + ')</p>';
      intro.parentNode.insertBefore(banner, intro);
      $('#quiz-start').textContent = '나도 테스트하고 궁합 보기 💘';
      return;
    }
    if (tab === 'quiz') { setTab('quiz', true); return; }
    if (tab === 'fortune' || params.get('d')) {
      setTab('fortune', true);
      if (params.get('d')) applyFortuneFromUrl(params);
      return;
    }
    setTab('fortune', true);
  }

  function initEvents() {
    document.addEventListener('click', onItemLinkClick);
    $$('.tab').forEach(function (b) { b.addEventListener('click', function () { setTab(b.getAttribute('data-tab')); }); });
    $('#quiz-start').addEventListener('click', startQuiz);

    $('#modal-close').addEventListener('click', closeCardModal);
    $('#card-modal').addEventListener('click', function (e) { if (e.target && e.target.getAttribute && e.target.getAttribute('data-modal-close')) closeCardModal(); });
    $('#card-download').addEventListener('click', downloadCard);
    $('#card-share2').addEventListener('click', function () {
      var s = state.cardShare;
      if (s) shareResult(s.text, s.url);
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !$('#card-modal').hidden) closeCardModal(); });
  }

  function init() {
    initFortuneForm();
    initEvents();
    initFromUrl();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
