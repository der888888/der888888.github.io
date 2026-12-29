/* =========================================================
   2027 정미년 신년운세 · 성향 테스트 — app.js
   - 사주팔자/오행/월운 계산: 전부 브라우저 자체 로직 (외부 API 호출 0)
   - 음력→양력 변환: vendor/korean-lunar-calendar.min.js (KARI 기준, MIT)
   ========================================================= */
(function () {
  'use strict';

  var FD = window.FORTUNE_DATA;
  var QD = window.QUIZ_DATA;
  var TD = window.TAROT_DATA;
  var CMD = window.COMPAT_DATA;
  var CD = window.COOKIE_DATA;
  var DD = window.DREAM_DATA;
  var LD = window.LOVE_DATA;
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
    tarot: { topic: 'all', nonce: 0, board: null, picked: null, result: null },
    compat: { result: null },
    cookie: { nonce: 0, seed: null, opened: false, cracking: false, result: null },
    dream: { query: '', cat: 'all', id: null },
    love: { mode: 'mind', nonce: 0, board: null, picks: [], result: null, picking: false },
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
    var placement = 'fortune';
    if (a.closest('#quiz-result')) placement = 'quiz';
    else if (a.closest('#tarot-result')) placement = 'tarot';
    else if (a.closest('#compat-result')) placement = 'compat';
    else if (a.closest('#cookie-result')) placement = 'cookie';
    else if (a.closest('#dream-result')) placement = 'dream';
    else if (a.closest('#love-result')) placement = 'love';
    gaEvent('coupang_click', {
      item_id: itemId || 'unknown',
      item_name: item ? item.short : '',
      element: item ? ELEMENTS[item.element].name : '',
      price: item ? item.price : 0,
      link_placement: placement,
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

  /* =========================================================
     공통: 오늘 날짜 키 · 사주 핵심 계산(궁합용)
     ========================================================= */
  function dateKeyToday() {
    var d = new Date();
    return '' + d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate());
  }

  /* 사람 한 명의 만세력·오행 핵심값 (computeFortune과 같은 규칙) */
  function computeSajuLite(inp) {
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

    var raw = { wood: 0, fire: 0, earth: 0, metal: 0, water: 0 };
    raw[STEMS[yp.stem].el]++; raw[BRANCHES[yp.branch].el]++;
    raw[STEMS[mp.stem].el]++; raw[BRANCHES[mp.branch].el]++;
    raw[STEMS[dp.stem].el]++; raw[BRANCHES[dp.branch].el]++;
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
    var top = sorted.slice().reverse().slice(0, 2);
    return {
      solar: solar, lunar: lunar, yp: yp, mp: mp, dp: dp,
      raw: raw, weighted: weighted, pct: pct, sorted: sorted,
      deficient: deficient, excess: excess, yongsin: yongsin, dm: FD.DAY_MASTER[dp.stem], top: top, totalW: totalW
    };
  }

  /* =========================================================
     🃏 오늘의 타로
     ========================================================= */
  var TAROT_SYMBOL_INNER = {
    0: '<circle cx="98" cy="42" r="15" fill="currentColor" opacity=".16"/><circle cx="98" cy="42" r="15"/><line x1="98" y1="14" x2="98" y2="21"/><line x1="98" y1="63" x2="98" y2="70"/><line x1="70" y1="42" x2="77" y2="42"/><line x1="119" y1="42" x2="126" y2="42"/><line x1="78" y1="22" x2="83" y2="27"/><line x1="113" y1="57" x2="118" y2="62"/><line x1="118" y1="22" x2="113" y2="27"/><line x1="83" y1="57" x2="78" y2="62"/><path d="M20 122 C44 100 60 116 76 102 C92 88 106 104 120 92" stroke-dasharray="2 9"/><path d="M38 56 l5 12 12 5 -12 5 -5 12 -5 -12 -12 -5 12 -5 z" fill="currentColor" stroke="none"/>',
    1: '<path d="M44 56 C44 38 72 38 72 56 C72 74 100 74 100 56 C100 38 72 38 72 56 C72 74 44 74 44 56 Z"/><line x1="70" y1="80" x2="70" y2="120"/><path d="M70 78 l0 -8"/><path d="M28 32 l3 8 8 3 -8 3 -3 8 -3 -8 -8 -3 8 -3 z" fill="currentColor" stroke="none"/><path d="M112 84 l3 8 8 3 -8 3 -3 8 -3 -8 -8 -3 8 -3 z" fill="currentColor" stroke="none"/><circle cx="70" cy="122" r="4" fill="currentColor"/>',
    2: '<path d="M62 20 A24 24 0 1 0 90 58 A19 19 0 1 1 62 20 Z" fill="currentColor" opacity=".18"/><path d="M62 20 A24 24 0 1 0 90 58 A19 19 0 1 1 62 20 Z"/><rect x="24" y="74" width="18" height="50" rx="4"/><rect x="98" y="74" width="18" height="50" rx="4"/><line x1="33" y1="74" x2="33" y2="124"/><line x1="107" y1="74" x2="107" y2="124"/><rect x="52" y="82" width="36" height="34" rx="5" fill="currentColor" opacity=".14"/><rect x="52" y="82" width="36" height="34" rx="5"/><line x1="60" y1="93" x2="80" y2="93"/><line x1="60" y1="104" x2="80" y2="104"/>',
    3: '<path d="M36 52 L46 26 L62 44 L70 20 L78 44 L94 26 L104 52 Z" fill="currentColor" opacity=".18"/><path d="M36 52 L46 26 L62 44 L70 20 L78 44 L94 26 L104 52 Z"/><line x1="36" y1="52" x2="104" y2="52"/><path d="M70 122 C46 100 40 84 54 74 C63 68 70 76 70 82 C70 76 77 68 86 74 C100 84 94 100 70 122 Z" fill="currentColor" opacity=".14"/><path d="M70 122 C46 100 40 84 54 74 C63 68 70 76 70 82 C70 76 77 68 86 74 C100 84 94 100 70 122 Z"/>',
    4: '<path d="M34 118 L34 54 L50 54 L50 70 L63 70 L63 44 L77 44 L77 70 L90 70 L90 54 L106 54 L106 118 Z" fill="currentColor" opacity=".15"/><path d="M34 118 L34 54 L50 54 L50 70 L63 70 L63 44 L77 44 L77 70 L90 70 L90 54 L106 54 L106 118 Z"/><line x1="24" y1="120" x2="116" y2="120"/><circle cx="70" cy="26" r="8"/>',
    5: '<circle cx="44" cy="40" r="12"/><line x1="52" y1="50" x2="102" y2="110"/><path d="M92 94 l12 0 M98 104 l12 0"/><circle cx="96" cy="40" r="12"/><line x1="88" y1="50" x2="38" y2="110"/><path d="M48 94 l-12 0 M42 104 l-12 0"/>',
    6: '<path d="M70 60 C58 46 42 48 44 62 C45 72 58 80 70 90 C82 80 95 72 96 62 C98 48 82 46 70 60 Z" fill="currentColor" opacity=".16"/><path d="M70 60 C58 46 42 48 44 62 C45 72 58 80 70 90 C82 80 95 72 96 62 C98 48 82 46 70 60 Z"/><circle cx="52" cy="106" r="17"/><circle cx="88" cy="106" r="17"/>',
    7: '<circle cx="70" cy="88" r="30"/><circle cx="70" cy="88" r="8" fill="currentColor"/><line x1="70" y1="58" x2="70" y2="118"/><line x1="40" y1="88" x2="100" y2="88"/><line x1="49" y1="67" x2="91" y2="109"/><line x1="91" y1="67" x2="49" y2="109"/><path d="M34 46 L106 46 M48 46 L48 28 L92 28 L92 46"/>',
    8: '<circle cx="70" cy="76" r="42"/><path d="M70 42 C82 58 92 68 92 84 C92 98 82 108 70 108 C58 108 48 98 48 84 C48 72 58 64 62 50 C66 58 70 58 70 42 Z" fill="currentColor" opacity=".18"/><path d="M70 42 C82 58 92 68 92 84 C92 98 82 108 70 108 C58 108 48 98 48 84 C48 72 58 64 62 50 C66 58 70 58 70 42 Z"/>',
    9: '<line x1="40" y1="24" x2="40" y2="118"/><path d="M40 24 C52 14 64 16 70 24"/><rect x="68" y="42" width="40" height="56" rx="8" fill="currentColor" opacity=".15"/><rect x="68" y="42" width="40" height="56" rx="8"/><line x1="88" y1="42" x2="88" y2="28"/><line x1="78" y1="28" x2="98" y2="28"/><path d="M88 56 l4 9 9 4 -9 4 -4 9 -4 -9 -9 -4 9 -4 z" fill="currentColor" stroke="none"/>',
    10: '<circle cx="70" cy="70" r="46"/><circle cx="70" cy="70" r="38"/><circle cx="70" cy="70" r="10" fill="currentColor" opacity=".25"/><line x1="70" y1="24" x2="70" y2="116"/><line x1="24" y1="70" x2="116" y2="70"/><line x1="38" y1="38" x2="102" y2="102"/><line x1="102" y1="38" x2="38" y2="102"/><line x1="52" y1="28" x2="88" y2="112"/><line x1="88" y1="28" x2="52" y2="112"/><line x1="28" y1="52" x2="112" y2="88"/><line x1="28" y1="88" x2="112" y2="52"/>',
    11: '<line x1="70" y1="20" x2="70" y2="118"/><line x1="30" y1="34" x2="110" y2="34"/><path d="M30 34 L16 72 L44 72 Z" fill="currentColor" opacity=".14"/><path d="M30 34 L16 72 L44 72 Z"/><line x1="12" y1="72" x2="48" y2="72"/><path d="M110 34 L96 72 L124 72 Z" fill="currentColor" opacity=".14"/><path d="M110 34 L96 72 L124 72 Z"/><line x1="92" y1="72" x2="128" y2="72"/><line x1="50" y1="118" x2="90" y2="118"/>',
    12: '<line x1="24" y1="24" x2="116" y2="24"/><line x1="70" y1="24" x2="70" y2="44"/><circle cx="70" cy="56" r="12"/><path d="M70 68 L70 96 M70 96 L54 120 M70 96 L86 120 M70 78 L50 62 M70 78 L90 62"/>',
    13: '<path d="M28 36 C62 22 102 38 116 70 C96 52 66 48 44 58 Z" fill="currentColor" opacity=".18"/><path d="M28 36 C62 22 102 38 116 70 C96 52 66 48 44 58 Z"/><line x1="44" y1="56" x2="98" y2="122"/><circle cx="104" cy="104" r="9"/>',
    14: '<path d="M26 42 L62 42 L44 74 Z" fill="currentColor" opacity=".14"/><path d="M26 42 L62 42 L44 74 Z"/><path d="M78 66 L114 66 L96 98 Z" fill="currentColor" opacity=".14"/><path d="M78 66 L114 66 L96 98 Z"/><path d="M44 74 C54 86 68 92 80 92" stroke-dasharray="2 7"/><path d="M70 18 C70 18 78 30 78 36 A8 8 0 0 1 62 36 C62 30 70 18 70 18 Z"/>',
    15: '<circle cx="70" cy="72" r="42"/><path d="M70 32 L94 108 L38 62 L102 62 L46 108 Z"/><path d="M42 46 C32 34 34 22 44 18 M98 46 C108 34 106 22 96 18"/><path d="M40 20 l4 10 10 4 -10 4 -4 10 -4 -10 -10 -4 10 -4 z" fill="currentColor" stroke="none"/>',
    16: '<rect x="50" y="52" width="40" height="70" rx="4" fill="currentColor" opacity=".15"/><rect x="50" y="52" width="40" height="70" rx="4"/><path d="M44 52 L52 38 L61 52 L70 34 L79 52 L88 38 L96 52"/><path d="M104 16 L78 58 L90 58 L70 100 L98 52 L86 52 Z" fill="currentColor" stroke="none"/>',
    17: '<path d="M70 22 L80 56 L114 70 L80 84 L70 118 L60 84 L26 70 L60 56 Z" fill="currentColor" opacity=".18"/><path d="M70 22 L80 56 L114 70 L80 84 L70 118 L60 84 L26 70 L60 56 Z"/><circle cx="108" cy="28" r="3" fill="currentColor"/><circle cx="30" cy="110" r="3" fill="currentColor"/><circle cx="118" cy="106" r="2.5" fill="currentColor"/>',
    18: '<path d="M88 26 A44 44 0 1 0 106 106 A35 35 0 1 1 88 26 Z" fill="currentColor" opacity=".18"/><path d="M88 26 A44 44 0 1 0 106 106 A35 35 0 1 1 88 26 Z"/><path d="M94 60 C94 60 106 76 106 86 A12 12 0 0 1 82 86 C82 76 94 60 94 60 Z"/>',
    19: '<circle cx="70" cy="70" r="24" fill="currentColor" opacity=".22"/><circle cx="70" cy="70" r="24"/><line x1="70" y1="24" x2="70" y2="12"/><line x1="70" y1="116" x2="70" y2="128"/><line x1="24" y1="70" x2="12" y2="70"/><line x1="116" y1="70" x2="128" y2="70"/><line x1="38" y1="38" x2="30" y2="30"/><line x1="102" y1="38" x2="110" y2="30"/><line x1="38" y1="102" x2="30" y2="110"/><line x1="102" y1="102" x2="110" y2="110"/><line x1="52" y1="30" x2="48" y2="20"/><line x1="88" y1="30" x2="92" y2="20"/><line x1="52" y1="110" x2="48" y2="120"/><line x1="88" y1="110" x2="92" y2="120"/>',
    20: '<rect x="22" y="62" width="68" height="14" rx="7"/><path d="M86 54 L116 38 L116 100 L86 84 Z" fill="currentColor" opacity=".18"/><path d="M86 54 L116 38 L116 100 L86 84 Z"/><line x1="46" y1="48" x2="46" y2="62"/><line x1="60" y1="48" x2="60" y2="62"/><path d="M84 24 L114 32 L84 40 Z" fill="currentColor" stroke="none"/>',
    21: '<ellipse cx="70" cy="70" rx="40" ry="52"/><ellipse cx="70" cy="70" rx="40" ry="52" stroke-dasharray="9 7"/><circle cx="70" cy="70" r="10" fill="currentColor" opacity=".25"/><circle cx="24" cy="26" r="5"/><circle cx="116" cy="26" r="5"/><circle cx="24" cy="114" r="5"/><circle cx="116" cy="114" r="5"/>'
  };

  function tarotSymbolSvg(id) {
    var inner = TAROT_SYMBOL_INNER[id] || '';
    return '<svg class="tarot-svg" viewBox="0 0 140 140" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + inner + '</svg>';
  }

  function tarotCardFaceHtml(cardIdx, rev) {
    var c = TD.CARDS[cardIdx];
    var el = ELEMENTS[c.element];
    return '<div class="tarot-face' + (rev ? ' is-rev' : '') + '" style="--el:' + el.color + ';--el-soft:' + el.soft + '">' +
      '<div class="tf-top"><span class="tf-num">' + c.roman + '</span><span class="tf-or">' + (rev ? '역방향' : '정방향') + '</span></div>' +
      '<div class="tf-sym' + (rev ? ' is-rev' : '') + '">' + tarotSymbolSvg(cardIdx) + '</div>' +
      '<div class="tf-name">' + esc(c.name) + '<small>' + esc(c.en) + '</small></div></div>';
  }

  function tarotBoardFor(topic, nonce) {
    var seed = hashStr('tarot|' + dateKeyToday() + '|' + topic + '|' + nonce);
    var rng = makeRng(seed);
    var deck = [];
    for (var i = 0; i < TD.CARDS.length; i++) deck.push(i);
    for (var j = deck.length - 1; j > 0; j--) {
      var k = Math.floor(rng() * (j + 1));
      var t = deck[j]; deck[j] = deck[k]; deck[k] = t;
    }
    var board = [];
    for (var n = 0; n < 5; n++) board.push({ card: deck[n], rev: rng() < 0.36 });
    return board;
  }

  function syncTarotTopicUI() {
    var t = state.tarot.topic;
    $$('#tarot-topics .topic-btn').forEach(function (b) {
      var on = b.getAttribute('data-topic') === t;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    var tp = TD.TOPICS[t] || TD.TOPICS.all;
    var g = $('#tarot-guide');
    if (g) g.textContent = tp.emoji + ' ' + tp.name + ' — ' + tp.hint;
  }

  function resetTarotView() {
    state.tarot.picked = null;
    state.tarot.result = null;
    var setup = $('#tarot-setup');
    var bw = $('#tarot-board-wrap');
    var res = $('#tarot-result');
    if (setup) setup.hidden = false;
    if (bw) bw.hidden = true;
    if (res) { res.hidden = true; res.innerHTML = ''; }
    try { if (state.tab === 'tarot') history.replaceState(null, '', location.pathname + '?tab=tarot'); } catch (e) {}
    syncTarotTopicUI();
  }

  function showTarotBoard() {
    state.tarot.picked = null;
    state.tarot.result = null;
    var board = tarotBoardFor(state.tarot.topic, state.tarot.nonce);
    state.tarot.board = board;
    var host = $('#tarot-board');
    host.innerHTML = board.map(function (b, i) {
      return '<button type="button" class="tcard" data-pos="' + i + '" aria-label="뒤집힌 타로 카드 ' + (i + 1) + '">' +
        '<span class="tcard-inner">' +
        '<span class="tcard-face tcard-back"><span class="tb-star" aria-hidden="true">✦</span><span class="tb-moon" aria-hidden="true">☾</span></span>' +
        '<span class="tcard-face tcard-front">' + tarotCardFaceHtml(b.card, b.rev) + '</span>' +
        '</span></button>';
    }).join('');
    host.classList.remove('is-picked');
    $$('#tarot-board .tcard').forEach(function (btn, i) { btn.style.animationDelay = (i * 70) + 'ms'; });
    $('#tarot-setup').hidden = true;
    $('#tarot-result').hidden = true;
    $('#tarot-result').innerHTML = '';
    $('#tarot-board-wrap').hidden = false;
    var tp = TD.TOPICS[state.tarot.topic] || TD.TOPICS.all;
    $('#tarot-pick-hint').textContent = '마음이 가는 카드 한 장을 탭하세요 · ' + tp.emoji + ' ' + tp.name;
    try {
      var q = new URLSearchParams();
      q.set('tab', 'tarot');
      history.replaceState(null, '', location.pathname + '?' + q.toString());
    } catch (e) {}
  }

  function onTarotBoardClick(ev) {
    var btn = ev.target && ev.target.closest ? ev.target.closest('.tcard') : null;
    if (!btn || state.tarot.picked !== null) return;
    var pos = Number(btn.getAttribute('data-pos'));
    var b = state.tarot.board && state.tarot.board[pos];
    if (!b) return;
    state.tarot.picked = pos;
    btn.classList.add('is-flipped');
    $('#tarot-board').classList.add('is-picked');
    var tp = TD.TOPICS[state.tarot.topic] || TD.TOPICS.all;
    $('#tarot-pick-hint').textContent = tp.emoji + ' ' + tp.name + ' 카드를 뒤집었어요!';
    var cardIdx = b.card, rev = b.rev, topic = state.tarot.topic;
    setTimeout(function () { showTarotResult(cardIdx, rev, topic, 'tap'); }, 680);
  }

  function tarotShareUrl() {
    var r = state.tarot.result;
    if (!r) return baseUrl() + '?tab=tarot';
    var q = new URLSearchParams();
    q.set('tab', 'tarot');
    q.set('card', String(r.card));
    q.set('or', r.rev ? 'r' : 'u');
    q.set('topic', r.topic);
    return baseUrl() + '?' + q.toString();
  }
  function tarotShareText() {
    var r = state.tarot.result; if (!r) return '';
    var c = TD.CARDS[r.card]; var R = r.rev ? c.rev : c.up;
    var tp = TD.TOPICS[r.topic] || TD.TOPICS.all;
    return '오늘의 타로 · ' + tp.name + ' — ' + c.name + '(' + (r.rev ? '역방향' : '정방향') + ') · ' + R.kw.join(', ') + ' · ' + R.read;
  }

  function showTarotResult(cardIdx, rev, topic, source) {
    if (!(cardIdx >= 0 && cardIdx < TD.CARDS.length)) cardIdx = 0;
    if (!TD.TOPICS[topic]) topic = 'all';
    rev = !!rev;
    var c = TD.CARDS[cardIdx];
    var R = rev ? c.rev : c.up;
    var tp = TD.TOPICS[topic];
    var el = ELEMENTS[c.element];
    var items = itemsFor(c.element);
    var otherEls = EL_ORDER.filter(function (k) { return k !== c.element; });
    state.tarot.result = { card: cardIdx, rev: rev, topic: topic };
    state.tarot.picked = 0;
    $('#tarot-setup').hidden = true;
    $('#tarot-board-wrap').hidden = true;
    var host = $('#tarot-result');
    host.hidden = false;

    var focusKey = (topic === 'love' || topic === 'money' || topic === 'work') ? topic : null;
    var areaDefs = [
      { key: 'love', name: '💗 연애운', text: R.love },
      { key: 'money', name: '💰 금전운', text: R.money },
      { key: 'work', name: '💼 일·학업운', text: R.work }
    ];
    var areasHtml = areaDefs.map(function (a) {
      var focus = focusKey === a.key;
      return '<div class="area-card' + (focus ? ' is-focus' : '') + '"><div class="area-top"><span class="area-name">' + a.name + '</span>' +
        (focus ? '<span class="area-focus">선택한 주제</span>' : '') + '</div><p>' + esc(a.text) + '</p></div>';
    }).join('');

    var html = '' +
      '<div class="tarot-hero">' +
      '<p class="tarot-kicker">오늘의 타로 · ' + tp.emoji + ' ' + esc(tp.name) + '</p>' +
      '<div class="tarot-hero-row">' +
      '<div class="tarot-bigcard">' + tarotCardFaceHtml(cardIdx, rev) + '</div>' +
      '<div class="tarot-hero-info">' +
      '<h2 class="tarot-name">' + esc(c.name) + ' <small>' + (rev ? '역방향' : '정방향') + '</small></h2>' +
      '<p class="tarot-en">' + c.roman + ' · ' + esc(c.en) + '</p>' +
      '<div class="tkw-row">' + R.kw.map(function (k) { return '<span class="kw-chip">' + esc(k) + '</span>'; }).join('') + '</div>' +
      '<p class="tarot-read">' + esc(R.read) + '</p>' +
      '</div></div></div>' +

      '<section class="card sec" aria-label="오늘의 해석">' +
      '<div class="sec-head"><span class="sec-num">1</span><h3 class="sec-title">' + (topic === 'today' ? '오늘의 총운' : '오늘의 해석 · 포인트') + '</h3></div>' +
      '<p class="tarot-topic-line">' + tp.emoji + ' <b>' + esc(tp.name) + '</b> — ' + esc(tp.line) + '</p>' +
      '<div class="areas">' + areasHtml + '</div></section>' +

      '<section class="card sec" aria-label="오늘 피해야 할 것">' +
      '<div class="sec-head"><span class="sec-num">2</span><h3 class="sec-title">오늘 피해야 할 것</h3></div>' +
      '<div class="avoid-box"><span class="avoid-icon" aria-hidden="true">⚠️</span><p>' + esc(R.avoid) + '</p></div></section>' +

      '<section class="card sec" aria-label="어울리는 오행 개운템">' +
      '<div class="sec-head"><span class="sec-num">3</span><h3 class="sec-title">' + el.icon + ' ' + el.name + '(' + el.hanja + ') 기운 개운템</h3></div>' +
      '<p class="items-note">이 카드에는 <b>' + el.name + '(' + el.hanja + ')</b> 기운이 어울려요. ' + esc(el.itemWhy) + ' 오늘은 ' + esc(el.luckColor) + ' 소품도 잘 맞아요.</p>' +
      '<div class="items-list">' + items.map(itemCardHtml).join('') + '</div>' +
      '<details style="margin-top:12px"><summary style="cursor:pointer;font-weight:800;font-size:14px;color:#8f2718;min-height:44px;display:flex;align-items:center">다른 기운 아이템도 함께 보기 (' + otherEls.length + '가지 기운)</summary>' +
      '<div class="items-list" style="margin-top:10px">' + otherEls.map(function (k) { return itemsFor(k).map(itemCardHtml).join(''); }).join('') + '</div></details>' +
      '<div class="disclosure-box">' + FD.DISCLOSURE + '<br>가격·리뷰 수는 2026.12.26 기준이며 실제 가격은 변동될 수 있습니다.</div></section>' +

      '<section class="card sec" aria-label="결과 공유">' +
      '<div class="sec-head"><span class="sec-num">4</span><h3 class="sec-title">결과 공유 · 다시 뽑기</h3></div>' +
      '<div class="share-col">' +
      '<button type="button" class="btn btn-primary" id="tarot-share">🔗 이 타로 결과 공유하기</button>' +
      '<button type="button" class="btn btn-ghost" id="tarot-copy">📋 링크 복사</button>' +
      '<button type="button" class="btn btn-ghost" id="tarot-again">🔄 다른 카드 뽑기</button>' +
      '<button type="button" class="btn btn-ghost" id="tarot-topic-change">🎯 주제 바꾸기</button>' +
      '</div>' +
      '<div class="url-box" id="tarot-url-box">' + esc(tarotShareUrl()) + '</div></section>' +

      '<p class="hint" style="margin-top:16px;color:#a99680">타로는 재미와 참고용이에요. 오늘의 선택은 언제나 내 몫! 🃏</p>';

    host.innerHTML = html;
    try { history.replaceState(null, '', tarotShareUrl()); } catch (e) {}
    gaEvent('tarot_result', {
      card_id: c.id,
      card_name: c.name,
      card_roman: c.roman,
      orientation: rev ? 'reversed' : 'upright',
      topic: topic,
      element: el.name,
      source: source || 'tap'
    });
    $('#tarot-share').addEventListener('click', function () { shareResult(tarotShareText(), tarotShareUrl()); });
    $('#tarot-copy').addEventListener('click', function () { copyText(tarotShareUrl()); toast('타로 결과 링크를 복사했어요!'); });
    $('#tarot-again').addEventListener('click', function () {
      state.tarot.nonce++;
      showTarotBoard();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
    $('#tarot-topic-change').addEventListener('click', function () { resetTarotView(); window.scrollTo({ top: 0, behavior: 'smooth' }); });
    setTimeout(function () {
      var t = $('#tarot-result');
      if (t && t.scrollIntoView) t.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  }

  function applyTarotFromUrl(params) {
    var card = Number(params.get('card'));
    if (!(card >= 0 && card < TD.CARDS.length) || params.get('card') === null) return false;
    var rev = params.get('or') === 'r';
    var topic = TD.TOPICS[params.get('topic')] ? params.get('topic') : 'all';
    state.tarot.topic = topic;
    syncTarotTopicUI();
    showTarotResult(card, rev, topic, 'shared_link');
    return true;
  }

  /* =========================================================
     💞 사주 궁합
     ========================================================= */
  var YUKHAP_PAIRS = [[0, 1], [2, 11], [3, 10], [4, 9], [5, 8], [6, 7]];
  var SAMHAP_GROUPS = [[0, 4, 8], [2, 6, 10], [11, 3, 7], [5, 9, 1]];
  var WONJIN_PAIRS = [[0, 7], [1, 6], [2, 9], [3, 8], [4, 11], [5, 10]];

  function pairIn(pairs, a, b) {
    for (var i = 0; i < pairs.length; i++) {
      if ((pairs[i][0] === a && pairs[i][1] === b) || (pairs[i][0] === b && pairs[i][1] === a)) return true;
    }
    return false;
  }
  function inSamhap(a, b) {
    if (a === b) return false;
    for (var i = 0; i < SAMHAP_GROUPS.length; i++) {
      if (SAMHAP_GROUPS[i].indexOf(a) >= 0 && SAMHAP_GROUPS[i].indexOf(b) >= 0) return true;
    }
    return false;
  }
  function zodiacRelation(a, b) {
    if (a === b) return CMD.ZODIAC.same;
    if (pairIn(YUKHAP_PAIRS, a, b)) return CMD.ZODIAC.yukhap;
    if (inSamhap(a, b)) return CMD.ZODIAC.samhap;
    if (((b - a + 12) % 12) === 6) return CMD.ZODIAC.chung;
    if (pairIn(WONJIN_PAIRS, a, b)) return CMD.ZODIAC.wonjin;
    return CMD.ZODIAC.neutral;
  }
  function dayganRelation(sa, sb) {
    if (sa === sb) return CMD.DAYGAN.sameStem;
    var ea = STEMS[sa].el, eb = STEMS[sb].el;
    if (ea === eb) return CMD.DAYGAN.sameEl;
    if (GEN[ea] === eb || GEN[eb] === ea) return CMD.DAYGAN.saeng;
    return CMD.DAYGAN.geuk;
  }
  function compatGrade(rel, score) {
    var list = CMD.GRADES[rel] || CMD.GRADES.lover;
    for (var i = 0; i < list.length; i++) if (score >= list[i][0]) return list[i][1];
    return list[list.length - 1][1];
  }

  function computeCompat(ina, inb, rel) {
    var A = computeSajuLite(ina);
    var B = computeSajuLite(inb);
    var zr = zodiacRelation(A.yp.branch, B.yp.branch);
    var dg = dayganRelation(A.dp.stem, B.dp.stem);
    function fillList(from, to) {
      return from.deficient.filter(function (k) { return to.weighted[k] >= 2; });
    }
    var aFilledByB = fillList(A, B);
    var bFilledByA = fillList(B, A);
    var chem = Math.min(12, (aFilledByB.length + bFilledByA.length) * 4);
    var seedKey = [ina.year, ina.month, ina.day, ina.isLunar ? (ina.leap ? 'L2' : 'L') : 'S', inb.year, inb.month, inb.day, inb.isLunar ? (inb.leap ? 'L2' : 'L') : 'S', rel].join('-');
    var rng = makeRng(hashStr(seedKey));
    var score = Math.round(clamp(68 + zr.delta + dg.delta + chem + (rng() * 6 - 3), 50, 99));
    var grade = compatGrade(rel, score);
    var band = score >= 82 ? 'high' : score >= 68 ? 'mid' : 'low';
    var nameA = (ina.name || '').trim();
    var nameB = (inb.name || '').trim();
    var whoA = nameA || '나';
    var whoB = nameB || '상대';
    var advice = pick(CMD.ADVICE[rel][band], rng);
    var summary = (CMD.SUMMARY[rel] || CMD.SUMMARY.lover)[band];
    var needEls = [A.yongsin];
    if (needEls.indexOf(B.yongsin) < 0) needEls.push(B.yongsin);
    return {
      ina: ina, inb: inb, A: A, B: B, rel: rel, zr: zr, dg: dg,
      aFilledByB: aFilledByB, bFilledByA: bFilledByA, chem: chem,
      score: score, grade: grade, band: band, whoA: whoA, whoB: whoB,
      advice: advice, summary: summary, needEls: needEls
    };
  }

  function compatYearLine(p, who) {
    var yEls = [STEMS[FD.YEAR_2027.stem].el, BRANCHES[FD.YEAR_2027.branch].el]; // 정(화) · 미(토)
    var lacks = p.deficient.map(function (k) { return ELEMENTS[k].name; }).join('·');
    var fills = [];
    yEls.forEach(function (el) {
      if ((p.deficient.indexOf(el) >= 0 || GEN[el] === p.yongsin) && fills.indexOf(ELEMENTS[el].name) < 0) fills.push(ELEMENTS[el].name);
    });
    if (fills.length) return who + '에게 2027년은 ' + fills.join('·') + ' 기운이 들어와 부족한 ' + lacks + ' 기운을 채워 주는 해예요.';
    return who + '에게 2027년은 부족한 ' + lacks + ' 기운을 의식적으로 채워 주면 좋은 해예요. ' + ELEMENTS[p.yongsin].luckColor + ' 소품이 도움이 됩니다.';
  }

  function compatShareUrl() {
    var r = state.compat.result;
    if (!r) return baseUrl() + '?tab=compat';
    var a = r.ina, b = r.inb;
    var q = new URLSearchParams();
    q.set('tab', 'compat');
    q.set('a', '' + a.year + pad2(a.month) + pad2(a.day));
    q.set('ac', a.isLunar ? 'l' : 's');
    if (a.isLunar && a.leap) q.set('al', '1');
    q.set('b', '' + b.year + pad2(b.month) + pad2(b.day));
    q.set('bc', b.isLunar ? 'l' : 's');
    if (b.isLunar && b.leap) q.set('bl', '1');
    q.set('r', r.rel);
    if ((a.name || '').trim()) q.set('an', a.name.trim());
    if ((b.name || '').trim()) q.set('bn', b.name.trim());
    return baseUrl() + '?' + q.toString();
  }
  function compatShareText() {
    var r = state.compat.result; if (!r) return '';
    var relObj = CMD.RELATIONS[r.rel] || CMD.RELATIONS.lover;
    return r.whoA + ' × ' + r.whoB + ' ' + relObj.name + ' 사주 궁합 — ' + r.score + '점 (' + r.grade + ') · 띠 ' + r.zr.name + ' · 일간 ' + r.dg.name;
  }

  function showCompatResult(res, source) {
    state.compat.result = res;
    var A = res.A, B = res.B;
    var relObj = CMD.RELATIONS[res.rel] || CMD.RELATIONS.lover;
    var aAnimal = BRANCHES[A.yp.branch].animal, bAnimal = BRANCHES[B.yp.branch].animal;
    $('#compat-hero').hidden = true;
    $('#compat-form').hidden = true;
    var host = $('#compat-result');
    host.hidden = false;

    function fmtBirth(p, inp) {
      return (inp.isLunar ? '음력 ' + inp.year + '.' + inp.month + '.' + inp.day + (inp.leap ? ' (윤달)' : '') + ' → 양력 ' + p.solar.year + '.' + p.solar.month + '.' + p.solar.day : '양력 ' + p.solar.year + '.' + p.solar.month + '.' + p.solar.day);
    }

    var ringLen = (2 * Math.PI * 47).toFixed(1);
    var ringOff = (2 * Math.PI * 47 * (1 - res.score / 100)).toFixed(1);

    var elBars = EL_ORDER.map(function (k) {
      var e = ELEMENTS[k];
      function line(p, who) {
        var lack = p.deficient.indexOf(k) >= 0;
        return '<div class="cmp-bar-line' + (lack ? ' is-lack' : '') + '"><span class="cmp-who">' + esc(who) + '</span>' +
          '<div class="el-track"><div class="el-fill" style="width:' + clamp(Math.round(p.pct[k] * 1.35), 6, 100) + '%;background:' + e.color + '"></div></div>' +
          '<span class="cmp-pct">' + p.pct[k] + '%' + (lack ? '<em>부족</em>' : '') + '</span></div>';
      }
      return '<div class="cmp-el-row"><div class="cmp-el-name" style="color:' + e.color + '">' + e.name + '<small>' + e.hanja + '</small></div>' +
        '<div class="cmp-bars">' + line(A, res.whoA) + line(B, res.whoB) + '</div></div>';
    }).join('');

    function elNames(keys) { return keys.map(function (k) { return ELEMENTS[k].name + '(' + ELEMENTS[k].hanja + ')'; }).join('·'); }
    var fillLines = [];
    if (res.aFilledByB.length) fillLines.push('<b>' + esc(res.whoB) + '</b>의 ' + elNames(res.aFilledByB) + ' 기운이 <b>' + esc(res.whoA) + '</b>에게 부족한 ' + elNames(A.deficient) + ' 기운을 채워 줘요.');
    if (res.bFilledByA.length) fillLines.push('<b>' + esc(res.whoA) + '</b>의 ' + elNames(res.bFilledByA) + ' 기운이 <b>' + esc(res.whoB) + '</b>에게 부족한 ' + elNames(B.deficient) + ' 기운을 채워 줘요.');
    if (!fillLines.length) fillLines.push('두 사람 모두 서로의 부족한 오행을 채워 줄 만큼의 여유는 크지 않아요. 같은 색·소재의 개운템을 함께 두면 부족한 기운을 보완할 수 있어요.');

    var adviceList = CMD.ADVICE[res.rel] && CMD.ADVICE[res.rel][res.band] ? CMD.ADVICE[res.rel][res.band] : [];
    var adviceRest = adviceList.filter(function (line) { return line !== res.advice; });
    var adviceBullets = adviceRest.map(function (line) { return '<li>' + esc(line) + '</li>'; }).join('');

    var primaryItems = [];
    res.needEls.forEach(function (k) { primaryItems = primaryItems.concat(itemsFor(k).slice(0, 2)); });
    var otherEls = EL_ORDER.filter(function (k) { return res.needEls.indexOf(k) < 0; });

    var html = '' +
      '<div class="res-hero compat-hero">' +
      '<div class="res-top"><div><p class="res-name">' + esc(res.whoA) + ' 💞 ' + esc(res.whoB) + '의 사주 궁합</p>' +
      '<p class="res-meta">' + relObj.emoji + ' ' + relObj.name + ' · ' + esc(A.dm.title) + ' × ' + esc(B.dm.title) + ' · ' + aAnimal + '띠 × ' + bAnimal + '띠</p></div>' +
      '<div class="res-year-badge"><b>2027</b><span>정미년</span></div></div>' +
      '<div class="res-score-row">' +
      '<div class="score-ring compat-ring"><svg viewBox="0 0 112 112" aria-hidden="true"><defs><linearGradient id="cRingGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f2cd7c"/><stop offset="1" stop-color="#e0552f"/></linearGradient></defs>' +
      '<circle class="ring-bg" cx="56" cy="56" r="47"/>' +
      '<circle class="ring-fg" cx="56" cy="56" r="47" stroke-dasharray="' + ringLen + '" stroke-dashoffset="' + ringOff + '"/></svg>' +
      '<div class="score-ring-num"><b>' + res.score + '</b><small>궁합 점수</small></div></div>' +
      '<div class="res-score-text"><span class="res-grade">' + esc(res.grade) + '</span>' +
      '<p class="res-oneline">' + esc(res.summary) + '</p></div></div>' +
      '<div class="res-kws"><span class="kw-chip">💞 ' + esc(res.zr.name) + '</span><span class="kw-chip">☯ ' + esc(res.dg.name.split(' · ')[0]) + '</span><span class="kw-chip">' + relObj.emoji + ' ' + esc(relObj.name) + '</span></div>' +
      '</div>' +

      /* 1. 띠 궁합 */
      '<section class="card sec" aria-label="띠 궁합">' +
      '<div class="sec-head"><span class="sec-num">1</span><h3 class="sec-title">띠 궁합 — ' + esc(res.zr.name) + '</h3></div>' +
      '<div class="zodiac-row">' +
      '<div class="zodiac-card"><span class="zodiac-animal">' + aAnimal + '</span><b>' + esc(res.whoA) + '</b><small>' + BRANCHES[A.yp.branch].ch + '년생 · ' + aAnimal + '띠</small><em>' + fmtBirth(A, res.ina) + '</em></div>' +
      '<div class="zodiac-vs" aria-hidden="true">×</div>' +
      '<div class="zodiac-card"><span class="zodiac-animal">' + bAnimal + '</span><b>' + esc(res.whoB) + '</b><small>' + BRANCHES[B.yp.branch].ch + '년생 · ' + bAnimal + '띠</small><em>' + fmtBirth(B, res.inb) + '</em></div>' +
      '</div>' +
      '<div class="lack-box"><h4>' + esc(res.zr.name) + '</h4><p>' + esc(res.zr.line) + '</p></div></section>' +

      /* 2. 일간·오행 케미 */
      '<section class="card sec" aria-label="일간과 오행 케미">' +
      '<div class="sec-head"><span class="sec-num">2</span><h3 class="sec-title">일간 · 오행 케미</h3></div>' +
      '<div class="zodiac-row">' +
      '<div class="zodiac-card"><span class="dm-badge">' + esc(A.dm.hanja) + '</span><b>' + esc(res.whoA) + ' · ' + esc(A.dm.title) + '</b><small>' + esc(A.dm.symbol) + '</small></div>' +
      '<div class="zodiac-vs" aria-hidden="true">×</div>' +
      '<div class="zodiac-card"><span class="dm-badge">' + esc(B.dm.hanja) + '</span><b>' + esc(res.whoB) + ' · ' + esc(B.dm.title) + '</b><small>' + esc(B.dm.symbol) + '</small></div>' +
      '</div>' +
      '<p class="dm-line"><b>' + esc(res.dg.name) + '</b> — ' + esc(res.dg.line) + '</p>' +
      '<div class="el-bars" style="margin-top:12px">' + elBars + '</div>' +
      '<div class="lack-box"><h4>서로 채워 주는 부족 오행</h4><p>' + fillLines.join(' ') + '</p>' +
      '<p class="lack-tip">💡 ' + esc(res.whoA) + ' 부족: ' + elNames(A.deficient) + ' · ' + esc(res.whoB) + ' 부족: ' + elNames(B.deficient) + '</p></div></section>' +

      /* 3. 2027 관계 조언 */
      '<section class="card sec" aria-label="2027 정미년 관계 조언">' +
      '<div class="sec-head"><span class="sec-num">3</span><h3 class="sec-title">2027 정미년 두 사람의 관계 조언</h3></div>' +
      '<p class="items-note">2027 정미년(丁未)은 정(丁)화와 미(未)토의 기운이 흐르는 해예요.</p>' +
      '<p class="compat-lead">💡 ' + esc(res.advice) + '</p>' +
      '<ul class="compat-advice">' + adviceBullets + '</ul>' +
      '<div class="year-line-box"><p>🔥 ' + compatYearLine(A, esc(res.whoA)) + '</p><p>🏔 ' + compatYearLine(B, esc(res.whoB)) + '</p></div>' +
      '<p class="lack-tip" style="margin-top:8px">💡 ' + esc(CMD.TIPS[res.rel] || '') + '</p></section>' +

      /* 4. 개운템 */
      '<section class="card sec" aria-label="커플·우정 개운템">' +
      '<div class="sec-head"><span class="sec-num">4</span><h3 class="sec-title">부족한 오행을 채우는 ' + relObj.name + ' 개운템</h3></div>' +
      '<p class="items-note">' + res.needEls.map(function (k) { return ELEMENTS[k].icon + ' <b>' + ELEMENTS[k].name + '(' + ELEMENTS[k].hanja + ')</b> ' + esc(ELEMENTS[k].itemWhy); }).join(' ') + ' 둘 중 부족한 기운을 중심으로 골랐어요.</p>' +
      '<div class="items-list">' + primaryItems.map(itemCardHtml).join('') + '</div>' +
      '<details style="margin-top:12px"><summary style="cursor:pointer;font-weight:800;font-size:14px;color:#8f2718;min-height:44px;display:flex;align-items:center">다른 기운 아이템도 함께 보기 (' + otherEls.length + '가지 기운)</summary>' +
      '<div class="items-list" style="margin-top:10px">' + otherEls.map(function (k) { return itemsFor(k).map(itemCardHtml).join(''); }).join('') + '</div></details>' +
      '<div class="disclosure-box">' + FD.DISCLOSURE + '<br>가격·리뷰 수는 2026.12.26 기준이며 실제 가격은 변동될 수 있습니다.</div></section>' +

      /* 5. 공유 */
      '<section class="card sec" aria-label="결과 공유">' +
      '<div class="sec-head"><span class="sec-num">5</span><h3 class="sec-title">결과 공유 · 다시 보기</h3></div>' +
      '<div class="share-col">' +
      '<button type="button" class="btn btn-primary" id="compat-share">🔗 우리 궁합 결과 공유하기</button>' +
      '<button type="button" class="btn btn-ghost" id="compat-copy">📋 링크 복사</button>' +
      '<button type="button" class="btn btn-ghost" id="compat-reset">🔄 다른 사람과 다시 보기</button>' +
      '</div>' +
      '<div class="url-box" id="compat-url-box">' + esc(compatShareUrl()) + '</div></section>' +

      '<p class="hint" style="margin-top:16px;color:#a99680">사주 궁합은 재미와 참고용이에요. 가장 좋은 궁합은 서로의 노력으로 만들어 가는 거예요! 💞</p>';

    host.innerHTML = html;
    try { history.replaceState(null, '', compatShareUrl()); } catch (e) {}
    gaEvent('compat_result', {
      score: res.score,
      grade: res.grade,
      relationship: res.rel,
      zodiac_relation: res.zr.key,
      daygan_relation: res.dg.key,
      score_band: res.band,
      source: source || 'form'
    });
    $('#compat-share').addEventListener('click', function () { shareResult(compatShareText(), compatShareUrl()); });
    $('#compat-copy').addEventListener('click', function () { copyText(compatShareUrl()); toast('궁합 결과 링크를 복사했어요!'); });
    $('#compat-reset').addEventListener('click', function () { resetCompatView(); window.scrollTo({ top: 0, behavior: 'smooth' }); });
    setTimeout(function () {
      var t = $('#compat-result');
      if (t && t.scrollIntoView) t.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  }

  function resetCompatView() {
    state.compat.result = null;
    var hero = $('#compat-hero');
    var form = $('#compat-form');
    var res = $('#compat-result');
    if (hero) hero.hidden = false;
    if (form) form.hidden = false;
    if (res) { res.hidden = true; res.innerHTML = ''; }
    var e = $('#compat-err');
    if (e) { e.hidden = true; e.textContent = ''; }
  }

  function showCompatError(msg) {
    var el = $('#compat-err');
    if (!el) return;
    if (!msg) { el.hidden = true; el.textContent = ''; return; }
    el.hidden = false; el.textContent = msg;
  }

  /* 궁합 폼 상태 */
  var compatForm = { rel: 'lover', a: { cal: 's', leap: false }, b: { cal: 's', leap: false } };
  var compatPickers = {};

  function initBirthPicker(prefix, st, defYear, defMonth, defDay) {
    var ySel = $('#' + prefix + '-year'), mSel = $('#' + prefix + '-month'), dSel = $('#' + prefix + '-day');
    fillSelect(ySel, 1930, 2026, function (y) { return y + '년'; });
    ySel.value = String(defYear);
    fillSelect(mSel, 1, 12, function (m) { return m + '월'; });
    fillSelect(dSel, 1, 31, function (d) { return d + '일'; });
    function repop() {
      var cur = dSel.value;
      var y = Number(ySel.value) || 1995, m = Number(mSel.value) || 1;
      var maxD = st.cal === 'l' ? 30 : daysInSolarMonth(y, m);
      dSel.innerHTML = '';
      for (var d = 1; d <= maxD; d++) {
        var o = document.createElement('option'); o.value = String(d); o.textContent = d + '일'; dSel.appendChild(o);
      }
      if (cur && Number(cur) <= maxD) dSel.value = cur;
    }
    repop();
    ySel.addEventListener('change', repop);
    mSel.addEventListener('change', repop);
    $$('#' + prefix + '-cal-seg .seg-btn').forEach(function (b) {
      b.addEventListener('click', function () {
        st.cal = b.getAttribute('data-cal');
        $$('#' + prefix + '-cal-seg .seg-btn').forEach(function (x) {
          var on = x === b; x.classList.toggle('is-active', on); x.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
        $('#' + prefix + '-leap-wrap').hidden = st.cal !== 'l';
        if (st.cal !== 'l') { $('#' + prefix + '-leap').checked = false; st.leap = false; }
        repop();
      });
    });
    $('#' + prefix + '-leap').addEventListener('change', function () { st.leap = this.checked; });
    return {
      repop: repop,
      setDate: function (y, m, d) {
        ySel.value = String(y); mSel.value = String(m); repop();
        if (dSynOk(d, maxDaysNow())) dSel.value = String(d);
        function maxDaysNow() { return st.cal === 'l' ? 30 : daysInSolarMonth(y, m); }
        function dSynOk(day, mx) { return day >= 1 && day <= mx; }
      },
      setCal: function (cal, leap) {
        st.cal = cal === 'l' ? 'l' : 's';
        st.leap = st.cal === 'l' && !!leap;
        $$('#' + prefix + '-cal-seg .seg-btn').forEach(function (x) {
          var on = x.getAttribute('data-cal') === st.cal;
          x.classList.toggle('is-active', on); x.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
        $('#' + prefix + '-leap-wrap').hidden = st.cal !== 'l';
        $('#' + prefix + '-leap').checked = st.leap;
      }
    };
  }

  function initCompatForm() {
    compatPickers.a = initBirthPicker('ca', compatForm.a, 1995, 1, 1);
    compatPickers.a.setDate(1995, 5, 15);
    compatPickers.b = initBirthPicker('cb', compatForm.b, 1996, 1, 1);
    compatPickers.b.setDate(1996, 3, 21);

    $$('#compat-rel-seg .seg-btn').forEach(function (b) {
      b.addEventListener('click', function () {
        compatForm.rel = b.getAttribute('data-rel');
        $$('#compat-rel-seg .seg-btn').forEach(function (x) {
          var on = x === b; x.classList.toggle('is-active', on); x.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
      });
    });
    $('#compat-form').addEventListener('submit', function (ev) { ev.preventDefault(); submitCompat(); });
  }

  function readCompatPerson(prefix, st) {
    return {
      name: ($('#' + prefix + '-name').value || '').trim(),
      year: Number($('#' + prefix + '-year').value),
      month: Number($('#' + prefix + '-month').value),
      day: Number($('#' + prefix + '-day').value),
      isLunar: st.cal === 'l',
      leap: st.cal === 'l' && $('#' + prefix + '-leap').checked
    };
  }

  function submitCompat() {
    showCompatError('');
    var a = readCompatPerson('ca', compatForm.a);
    var b = readCompatPerson('cb', compatForm.b);
    var res;
    try {
      res = computeCompat(a, b, compatForm.rel);
    } catch (err) {
      if (err && err.code === 'INVALID_LUNAR') showCompatError('음력으로는 그 날짜가 없는 생일이 있어요. 월의 일수나 윤달 여부를 확인해 주세요.');
      else if (err && err.code === 'INVALID_SOLAR') showCompatError('양력 생일 날짜를 다시 확인해 주세요.');
      else showCompatError('계산 중 문제가 생겼어요. 잠시 후 다시 시도해 주세요.');
      return;
    }
    showCompatResult(res, 'form');
    toast('두 사람의 사주 궁합을 봤어요 💞');
  }

  function setRelUI(rel) {
    compatForm.rel = CMD.RELATIONS[rel] ? rel : 'lover';
    $$('#compat-rel-seg .seg-btn').forEach(function (x) {
      var on = x.getAttribute('data-rel') === compatForm.rel;
      x.classList.toggle('is-active', on); x.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  function applyCompatFromUrl(params) {
    var sa = params.get('a'), sb = params.get('b');
    if (!sa || !sb || !/^\d{8}$/.test(sa) || !/^\d{8}$/.test(sb)) return false;
    function parse(s, cal, leap, name) {
      return {
        name: name || '', year: Number(s.slice(0, 4)), month: Number(s.slice(4, 6)), day: Number(s.slice(6, 8)),
        isLunar: cal === 'l', leap: cal === 'l' && leap === '1'
      };
    }
    var a = parse(sa, params.get('ac') === 'l' ? 'l' : 's', params.get('al'), params.get('an') || '');
    var b = parse(sb, params.get('bc') === 'l' ? 'l' : 's', params.get('bl'), params.get('bn') || '');
    var rel = CMD.RELATIONS[params.get('r')] ? params.get('r') : 'lover';
    /* 폼에도 반영 */
    $('#ca-name').value = a.name; $('#cb-name').value = b.name;
    compatPickers.a.setCal(a.isLunar ? 'l' : 's', a.leap); compatPickers.a.setDate(a.year, a.month, a.day);
    compatPickers.b.setCal(b.isLunar ? 'l' : 's', b.leap); compatPickers.b.setDate(b.year, b.month, b.day);
    setRelUI(rel);
    try {
      var res = computeCompat(a, b, rel);
      showCompatResult(res, 'shared_link');
      return true;
    } catch (e) {
      resetCompatView();
      showCompatError('공유된 링크의 생년월일을 다시 확인해 주세요.');
      return true;
    }
  }

  /* =========================================================
     🥠 포춘쿠키
     ========================================================= */
  function cookieSeedFor(nonce) {
    return hashStr('cookie|' + dateKeyToday() + '|' + nonce);
  }
  function cookieResultFromSeed(seed) {
    var rng = makeRng(seed);
    var fi = Math.floor(rng() * CD.FORTUNES.length) % CD.FORTUNES.length;
    var nums = [];
    var guard = 0;
    while (nums.length < 6 && guard < 200) {
      guard++;
      var n = 1 + Math.floor(rng() * 45);
      if (nums.indexOf(n) < 0) nums.push(n);
    }
    nums.sort(function (a, b) { return a - b; });
    var color = CD.COLORS[Math.floor(rng() * CD.COLORS.length) % CD.COLORS.length];
    var dir = CD.DIRECTIONS[Math.floor(rng() * CD.DIRECTIONS.length) % CD.DIRECTIONS.length];
    var time = CD.TIMES[Math.floor(rng() * CD.TIMES.length) % CD.TIMES.length];
    var el = EL_ORDER[Math.floor(rng() * EL_ORDER.length) % EL_ORDER.length];
    return { seed: seed, fortuneIdx: fi, fortune: CD.FORTUNES[fi], numbers: nums, color: color, dir: dir, time: time, element: el };
  }

  function resetCookieView() {
    state.cookie.seed = null;
    state.cookie.result = null;
    var intro = $('#cookie-intro');
    var res = $('#cookie-result');
    var btn = $('#cookie-btn');
    if (btn) btn.classList.remove('is-cracking');
    if (intro) intro.hidden = false;
    if (res) { res.hidden = true; res.innerHTML = ''; }
  }

  function cookieShareUrl() {
    if (state.cookie.seed === null || state.cookie.seed === undefined) return baseUrl() + '?tab=cookie';
    return baseUrl() + '?tab=cookie&s=' + state.cookie.seed;
  }
  function cookieShareText() {
    var r = state.cookie.result; if (!r) return '';
    return '🥠 오늘의 포춘쿠키 — "' + r.fortune + '" · 행운의 숫자 ' + r.numbers.join(', ') + ' · 행운의 색 ' + r.color + ' · 방향 ' + r.dir + ' · 시간 ' + r.time;
  }

  function openCookie(seed, source) {
    if (state.cookie.cracking) return;
    state.cookie.cracking = true;
    var btn = $('#cookie-btn');
    var cta = $('#cookie-open');
    btn.classList.remove('is-cracking');
    // reflow로 애니메이션 재시작
    void btn.offsetWidth;
    btn.classList.add('is-cracking');
    if (cta) cta.disabled = true;
    setTimeout(function () {
      state.cookie.cracking = false;
      if (cta) cta.disabled = false;
      showCookieResult(seed, source);
    }, 950);
  }

  function showCookieResult(seed, source) {
    var r = cookieResultFromSeed(seed >>> 0);
    state.cookie.seed = r.seed;
    state.cookie.result = r;
    var el = ELEMENTS[r.element];
    var items = itemsFor(r.element);
    var otherEls = EL_ORDER.filter(function (k) { return k !== r.element; });
    $('#cookie-intro').hidden = true;
    var host = $('#cookie-result');
    host.hidden = false;
    var html = '' +
      '<div class="cookie-res-hero">' +
      '<p class="cookie-kicker">🥠 오늘의 한 줄 예언</p>' +
      '<p class="cookie-fortune">“' + esc(r.fortune) + '”</p>' +
      '<p class="cookie-res-sub">황금 포춘쿠키가 당신께 건넨 한마디</p>' +
      '</div>' +

      '<section class="card sec" aria-label="오늘의 행운">' +
      '<div class="sec-head"><span class="sec-num">1</span><h3 class="sec-title">오늘의 행운 번호 · 색 · 방향 · 시간</h3></div>' +
      '<div class="lucky-nums" role="group" aria-label="오늘의 행운 번호 6개">' + r.numbers.map(function (n) { return '<span class="lucky-num">' + n + '</span>'; }).join('') + '</div>' +
      '<div class="lucky-grid">' +
      '<div class="lucky-item"><span>행운의 색</span><b>' + esc(r.color) + '</b></div>' +
      '<div class="lucky-item"><span>행운의 방향</span><b>' + esc(r.dir) + '</b></div>' +
      '<div class="lucky-item"><span>행운의 시간대</span><b>' + esc(r.time) + '</b></div>' +
      '<div class="lucky-item"><span>오늘의 기운</span><b>' + el.name + '(' + el.hanja + ') ' + el.icon + '</b></div>' +
      '</div></section>' +

      '<section class="card sec" aria-label="오늘의 개운템">' +
      '<div class="sec-head"><span class="sec-num">2</span><h3 class="sec-title">오늘의 개운템 — ' + el.icon + ' ' + el.name + '(' + el.hanja + ') 기운</h3></div>' +
      '<p class="items-note">' + esc(el.itemWhy) + ' 오늘은 ' + esc(r.color) + ' 소품이나 ' + esc(el.luckColor) + ' 아이템이 잘 맞아요.</p>' +
      '<div class="items-list">' + items.map(itemCardHtml).join('') + '</div>' +
      '<details style="margin-top:12px"><summary style="cursor:pointer;font-weight:800;font-size:14px;color:#8f2718;min-height:44px;display:flex;align-items:center">다른 기운 아이템도 함께 보기 (' + otherEls.length + '가지 기운)</summary>' +
      '<div class="items-list" style="margin-top:10px">' + otherEls.map(function (k) { return itemsFor(k).map(itemCardHtml).join(''); }).join('') + '</div></details>' +
      '<div class="disclosure-box">' + FD.DISCLOSURE + '<br>가격·리뷰 수는 2026.12.26 기준이며 실제 가격은 변동될 수 있습니다.</div></section>' +

      '<section class="card sec" aria-label="공유 · 다시 뽑기">' +
      '<div class="sec-head"><span class="sec-num">3</span><h3 class="sec-title">결과 공유 · 다시 뽑기</h3></div>' +
      '<div class="share-col">' +
      '<button type="button" class="btn btn-primary" id="cookie-share">🔗 이 결과 공유하기</button>' +
      '<button type="button" class="btn btn-ghost" id="cookie-copy">📋 링크 복사</button>' +
      '<button type="button" class="btn btn-ghost" id="cookie-again">🔄 다시 뽑기</button>' +
      '</div>' +
      '<div class="url-box" id="cookie-url-box">' + esc(cookieShareUrl()) + '</div></section>' +

      '<p class="hint" style="margin-top:16px;color:#a99680">포춘쿠키는 재미와 참고용이에요. 오늘도 좋은 일만 가득하길! 🥠</p>';

    host.innerHTML = html;
    try { history.replaceState(null, '', cookieShareUrl()); } catch (e) {}
    gaEvent('cookie_result', {
      fortune_idx: r.fortuneIdx,
      element: el.name,
      lucky_color: r.color,
      lucky_dir: r.dir,
      lucky_time: r.time,
      seed: r.seed,
      source: source || 'open'
    });
    $('#cookie-share').addEventListener('click', function () { shareResult(cookieShareText(), cookieShareUrl()); });
    $('#cookie-copy').addEventListener('click', function () { copyText(cookieShareUrl()); toast('포춘쿠키 결과 링크를 복사했어요!'); });
    $('#cookie-again').addEventListener('click', function () {
      state.cookie.nonce++;
      var seed = cookieSeedFor(state.cookie.nonce);
      var res = $('#cookie-result');
      res.hidden = true; res.innerHTML = '';
      $('#cookie-intro').hidden = false;
      var btn = $('#cookie-btn'); btn.classList.remove('is-cracking');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      openCookie(seed, 'again');
    });
    setTimeout(function () {
      var t = $('#cookie-result');
      if (t && t.scrollIntoView) t.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  }

  /* =========================================================
     💭 꿈해몽 사전
     ========================================================= */
  var DREAM_CATS = ['all', 'wealth', 'animal', 'daily', 'nature'];
  var DREAM_BY_ID = {};
  DD.DREAMS.forEach(function (d) { DREAM_BY_ID[d.id] = d; });

  function dreamSearchNorm(s) {
    return String(s || '').toLowerCase().replace(/[\s·,._\-]+/g, '');
  }
  function initDreamIndex() {
    DD.DREAMS.forEach(function (d) {
      d._hay = dreamSearchNorm(d.title + ' ' + d.keys.join(' ') + ' ' + d.one + ' ' + DD.CATS[d.cat].name);
    });
  }
  function dreamMatches(d, q) {
    var nq = dreamSearchNorm(q);
    if (!nq) return true;
    if (d._hay.indexOf(nq) >= 0) return true;
    var tokens = String(q || '').trim().toLowerCase().split(/\s+/).map(dreamSearchNorm).filter(Boolean);
    if (tokens.length > 1) return tokens.every(function (t) { return d._hay.indexOf(t) >= 0; });
    return false;
  }
  function renderDreamControls() {
    $('#dream-popular').innerHTML = DD.POPULAR.map(function (p) {
      return '<button type="button" class="dream-chip" data-id="' + p.id + '">' + esc(p.label) + '</button>';
    }).join('');
    $('#dream-cats').innerHTML = DREAM_CATS.map(function (k) {
      var c = DD.CATS[k];
      return '<button type="button" class="cat-btn' + (k === 'all' ? ' is-active' : '') + '" data-cat="' + k + '" aria-pressed="' + (k === 'all' ? 'true' : 'false') + '">' + c.emoji + ' ' + esc(c.name) + '</button>';
    }).join('');
  }
  function syncDreamUI() {
    var cat = state.dream.cat;
    $$('#dream-cats .cat-btn').forEach(function (b) {
      var on = b.getAttribute('data-cat') === cat;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    var clr = $('#dream-clear');
    if (clr) clr.hidden = !state.dream.query;
  }
  function renderDreamList() {
    var q = state.dream.query, cat = state.dream.cat;
    var list = DD.DREAMS.filter(function (d) { return (cat === 'all' || d.cat === cat) && dreamMatches(d, q); });
    var host = $('#dream-list');
    var cnt = $('#dream-count');
    if (cnt) {
      cnt.innerHTML = '꿈 <b>' + DD.DREAMS.length + '종</b> 중 <b>' + list.length + '개</b>' +
        (q ? ' · “' + esc(q) + '” 검색 결과' : (cat !== 'all' ? ' · ' + DD.CATS[cat].emoji + ' ' + DD.CATS[cat].name : ' · 전체 보기'));
    }
    if (!list.length) {
      host.innerHTML = '<div class="dream-empty"><p>“' + esc(q) + '”에 맞는 꿈을 찾지 못했어요.</p>' +
        '<p class="dream-empty-sub">비슷한 키워드로 다시 검색하거나 인기 꿈 칩을 눌러 보세요. (예: 돼지, 뱀, 이빨, 돈)</p></div>';
      return;
    }
    host.innerHTML = list.map(function (d) {
      var g = DD.GRADES[d.grade];
      return '<button type="button" class="dream-item" data-id="' + d.id + '">' +
        '<span class="dream-grade grade-' + d.grade + '">' + g.emoji + ' ' + esc(g.badge) + '</span>' +
        '<span class="dream-item-body"><span class="dream-item-title">' + esc(d.title) + '</span>' +
        '<span class="dream-item-one">' + esc(d.one) + '</span></span>' +
        '<span class="dream-item-arrow" aria-hidden="true">›</span></button>';
    }).join('');
  }
  function dreamShareUrl(id) {
    var q = new URLSearchParams();
    q.set('tab', 'dream');
    if (id) q.set('id', id);
    return baseUrl() + '?' + q.toString();
  }
  function dreamShareText(d) {
    return '💭 꿈해몽 · ' + d.title + ' [' + DD.GRADES[d.grade].label + '] — ' + d.one;
  }
  function resetDreamView() {
    state.dream.id = null;
    var res = $('#dream-result');
    var sc = $('#dream-search-card');
    if (res) { res.hidden = true; res.innerHTML = ''; }
    if (sc) sc.hidden = false;
    syncDreamUI();
    renderDreamList();
  }
  function showDreamResult(id, source) {
    var d = DREAM_BY_ID[id];
    if (!d) { resetDreamView(); return false; }
    state.dream.id = id;
    var g = DD.GRADES[d.grade], c = DD.CATS[d.cat], el = ELEMENTS[d.element];
    var items = itemsFor(d.element);
    var otherEls = EL_ORDER.filter(function (k) { return k !== d.element; });
    var sleepTip = DD.SLEEP_TIPS[d.element] || el.tip;
    var sc = $('#dream-search-card');
    if (sc) sc.hidden = true;
    var host = $('#dream-result');
    host.hidden = false;
    var shareUrl = dreamShareUrl(id);
    var keysHtml = d.keys.slice(0, 6).map(function (k) { return '<span class="kw-chip">#' + esc(k) + '</span>'; }).join('');
    var shareText = dreamShareText(d);

    var html = '' +
      '<div class="dream-res-hero grade-' + d.grade + '">' +
      '<div class="dream-hero-top"><span class="dream-grade-big">' + g.emoji + ' ' + esc(g.label) + '</span>' +
      '<span class="dream-cat-tag">' + c.emoji + ' ' + esc(c.name) + '</span></div>' +
      '<h2 class="dream-title">' + esc(d.title) + '</h2>' +
      '<p class="dream-one">' + esc(d.one) + '</p>' +
      '<div class="dream-kws tkw-row">' + keysHtml + '</div></div>' +

      '<section class="card sec" aria-label="상세 풀이">' +
      '<div class="sec-head"><span class="sec-num">1</span><h3 class="sec-title">상세 풀이</h3></div>' +
      '<p class="dream-detail">' + esc(d.detail) + '</p></section>' +

      '<section class="card sec" aria-label="재물·연애·컨디션">' +
      '<div class="sec-head"><span class="sec-num">2</span><h3 class="sec-title">재물 · 연애 · 컨디션</h3></div>' +
      '<div class="dream-dirs">' +
      '<div class="dream-dir"><span class="dream-dir-ico" aria-hidden="true">💰</span><div><b>재물운</b><p>' + esc(d.money) + '</p></div></div>' +
      '<div class="dream-dir"><span class="dream-dir-ico" aria-hidden="true">💗</span><div><b>연애운</b><p>' + esc(d.love) + '</p></div></div>' +
      '<div class="dream-dir"><span class="dream-dir-ico" aria-hidden="true">🌡️</span><div><b>컨디션</b><p>' + esc(d.health) + '</p></div></div>' +
      '</div></section>' +

      '<section class="card sec" aria-label="오늘의 행동 팁">' +
      '<div class="sec-head"><span class="sec-num">3</span><h3 class="sec-title">오늘의 행동 팁</h3></div>' +
      '<div class="dream-tip-box"><span class="avoid-icon" aria-hidden="true">💡</span><p>' + esc(d.tip) + '</p></div></section>' +

      '<section class="card sec" aria-label="개운템·숙면템">' +
      '<div class="sec-head"><span class="sec-num">4</span><h3 class="sec-title">개운템 · 숙면템 — ' + el.icon + ' ' + el.name + '(' + el.hanja + ') 기운</h3></div>' +
      '<p class="items-note">이 꿈에는 <b>' + el.name + '(' + el.hanja + ')</b> 기운이 어울려요. ' + esc(el.itemWhy) + '</p>' +
      '<div class="sleep-tip-box"><b>🌙 숙면 팁</b><p>' + esc(sleepTip) + '</p></div>' +
      '<div class="items-list" style="margin-top:12px">' + items.map(itemCardHtml).join('') + '</div>' +
      '<details style="margin-top:12px"><summary style="cursor:pointer;font-weight:800;font-size:14px;color:#8f2718;min-height:44px;display:flex;align-items:center">다른 기운 아이템도 함께 보기 (' + otherEls.length + '가지 기운)</summary>' +
      '<div class="items-list" style="margin-top:10px">' + otherEls.map(function (k) { return itemsFor(k).map(itemCardHtml).join(''); }).join('') + '</div></details>' +
      '<div class="disclosure-box">' + FD.DISCLOSURE + '<br>가격·리뷰 수는 2026.12.26 기준이며 실제 가격은 변동될 수 있습니다.</div></section>' +

      '<section class="card sec" aria-label="결과 공유">' +
      '<div class="sec-head"><span class="sec-num">5</span><h3 class="sec-title">결과 공유 · 다른 꿈 찾기</h3></div>' +
      '<div class="share-col">' +
      '<button type="button" class="btn btn-primary" id="dream-share">🔗 이 꿈 해몽 공유하기</button>' +
      '<button type="button" class="btn btn-ghost" id="dream-copy">📋 링크 복사</button>' +
      '<button type="button" class="btn btn-ghost" id="dream-back">← 다른 꿈 찾기</button>' +
      '</div>' +
      '<div class="url-box" id="dream-url-box">' + esc(shareUrl) + '</div></section>' +

      '<p class="hint" style="margin-top:16px;color:#a99680">꿈해몽은 재미와 참고용이에요. 오늘의 선택은 언제나 내 몫! 💭</p>';

    host.innerHTML = html;
    try { history.replaceState(null, '', shareUrl); } catch (e) {}
    gaEvent('dream_result', {
      dream_id: d.id,
      dream_title: d.title,
      dream_grade: g.label,
      dream_grade_key: d.grade,
      dream_category: c.name,
      element: el.name,
      source: source || 'list'
    });
    $('#dream-share').addEventListener('click', function () { shareResult(shareText, shareUrl); });
    $('#dream-copy').addEventListener('click', function () { copyText(shareUrl); toast('꿈 해몽 링크를 복사했어요!'); });
    $('#dream-back').addEventListener('click', function () {
      resetDreamView();
      try { history.replaceState(null, '', baseUrl() + '?tab=dream'); } catch (e) {}
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
    setTimeout(function () {
      var t = $('#dream-result');
      if (t && t.scrollIntoView) t.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
    return true;
  }
  function applyDreamFromUrl(params) {
    var id = params.get('id');
    if (id && DREAM_BY_ID[id]) { showDreamResult(id, 'shared_link'); return true; }
    return false;
  }

  /* =========================================================
     💘 연애·속마음 타로 (3장 스프레드)
     ========================================================= */
  var LOVE_MODES = ['mind', 'contact', 'newlove'];

  function renderLoveModes() {
    $('#love-modes').innerHTML = LOVE_MODES.map(function (k) {
      var m = LD.MODES[k];
      var on = k === state.love.mode;
      return '<button type="button" class="love-mode-btn' + (on ? ' is-active' : '') + '" data-mode="' + k + '" aria-pressed="' + (on ? 'true' : 'false') + '">' +
        '<span class="lm-emoji" aria-hidden="true">' + m.emoji + '</span>' +
        '<span class="lm-body"><b>' + esc(m.name) + '</b><small>' + esc(m.question) + '</small></span>' +
        '<span class="lm-check" aria-hidden="true">✓</span></button>';
    }).join('');
  }
  function syncLoveModeUI() {
    $$('#love-modes .love-mode-btn').forEach(function (b) {
      var on = b.getAttribute('data-mode') === state.love.mode;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    var m = LD.MODES[state.love.mode];
    var g = $('#love-guide');
    if (g) g.textContent = m.emoji + ' ' + m.name + ' — ' + m.hint;
  }
  function loveBoardFor(mode, nonce) {
    var seed = hashStr('love|' + dateKeyToday() + '|' + mode + '|' + nonce);
    var rng = makeRng(seed);
    var deck = [];
    for (var i = 0; i < TD.CARDS.length; i++) deck.push(i);
    for (var j = deck.length - 1; j > 0; j--) {
      var k = Math.floor(rng() * (j + 1));
      var t = deck[j]; deck[j] = deck[k]; deck[k] = t;
    }
    var board = [];
    for (var n = 0; n < 5; n++) board.push({ card: deck[n], rev: rng() < 0.34 });
    return board;
  }
  function loveShareUrl() {
    var r = state.love.result;
    if (!r) return baseUrl() + '?tab=love&mode=' + state.love.mode;
    var q = new URLSearchParams();
    q.set('tab', 'love');
    q.set('mode', r.mode);
    q.set('c', r.cards.map(function (c) { return c.id + (c.rev ? 'r' : 'u'); }).join(','));
    return baseUrl() + '?' + q.toString();
  }
  function loveShareText() {
    var r = state.love.result;
    if (!r) return '';
    var m = LD.MODES[r.mode];
    var names = r.cards.map(function (c) { return TD.CARDS[c.id].name + (c.rev ? '(역)' : ''); }).join(' · ');
    return '💘 연애 타로 · ' + m.name + ' — ' + names + ' · ' + (r.gauge ? r.gauge.label + ' ' + r.gauge.value + '%' : '');
  }
  function loveCardsFromParam(s) {
    if (!s) return null;
    var parts = String(s).split(',');
    if (parts.length !== 3) return null;
    var out = [];
    for (var i = 0; i < 3; i++) {
      var mt = /^(\d{1,2})([ru])$/.exec(parts[i].trim());
      if (!mt) return null;
      var id = Number(mt[1]);
      if (!(id >= 0 && id < TD.CARDS.length)) return null;
      out.push({ id: id, rev: mt[2] === 'r' });
    }
    return out;
  }
  function resetLoveView() {
    state.love.result = null;
    state.love.picks = [];
    state.love.picking = false;
    var setup = $('#love-setup');
    var bw = $('#love-board-wrap');
    var res = $('#love-result');
    if (setup) setup.hidden = false;
    if (bw) bw.hidden = true;
    if (res) { res.hidden = true; res.innerHTML = ''; }
    syncLoveModeUI();
    try { if (state.tab === 'love') history.replaceState(null, '', baseUrl() + '?tab=love&mode=' + state.love.mode); } catch (e) {}
  }
  function renderLovePickedRow() {
    var m = LD.MODES[state.love.mode];
    var host = $('#love-picked-row');
    if (!host) return;
    host.innerHTML = m.positions.map(function (p, i) {
      var pk = state.love.picks[i];
      var done = !!pk;
      var card = pk ? TD.CARDS[pk.card] : null;
      return '<div class="love-slot' + (done ? ' is-done' : '') + '">' +
        '<span class="love-slot-num">' + (i + 1) + '</span>' +
        '<span class="love-slot-body"><b>' + p.emoji + ' ' + esc(p.name) + '</b>' +
        '<small>' + (done ? esc(card.name) + (pk.rev ? ' · 역방향' : ' · 정방향') : esc(p.hint)) + '</small></span>' +
        '<span class="love-slot-state">' + (done ? '✓' : '대기') + '</span></div>';
    }).join('');
  }
  function updateLovePickHint() {
    var m = LD.MODES[state.love.mode];
    var n = state.love.picks.length;
    var el = $('#love-pick-hint');
    if (!el) return;
    if (n >= 3) el.textContent = m.emoji + ' ' + m.name + ' — 카드 3장을 모두 펼쳤어요!';
    else el.textContent = '마음이 가는 카드 3장을 차례로 탭하세요 (' + (n + 1) + '/3 · ' + m.positions[n].emoji + ' ' + m.positions[n].name + ')';
  }
  function showLoveBoard() {
    state.love.picks = [];
    state.love.result = null;
    state.love.picking = true;
    var board = loveBoardFor(state.love.mode, state.love.nonce);
    state.love.board = board;
    var host = $('#love-board');
    host.innerHTML = board.map(function (b, i) {
      return '<button type="button" class="tcard" data-pos="' + i + '" aria-label="뒤집힌 연애 타로 카드 ' + (i + 1) + '">' +
        '<span class="tcard-inner">' +
        '<span class="tcard-face tcard-back"><span class="tb-star" aria-hidden="true">✦</span><span class="tb-moon" aria-hidden="true">☾</span></span>' +
        '<span class="tcard-face tcard-front">' + tarotCardFaceHtml(b.card, b.rev) + '</span>' +
        '</span><span class="tcard-pickno" aria-hidden="true"></span></button>';
    }).join('');
    host.classList.remove('is-picked');
    $$('#love-board .tcard').forEach(function (btn, i) { btn.style.animationDelay = (i * 70) + 'ms'; });
    $('#love-setup').hidden = true;
    $('#love-result').hidden = true;
    $('#love-result').innerHTML = '';
    $('#love-board-wrap').hidden = false;
    renderLovePickedRow();
    updateLovePickHint();
    try {
      var q = new URLSearchParams();
      q.set('tab', 'love');
      q.set('mode', state.love.mode);
      history.replaceState(null, '', location.pathname + '?' + q.toString());
    } catch (e) {}
  }
  function onLoveBoardClick(ev) {
    var btn = ev.target && ev.target.closest ? ev.target.closest('.tcard') : null;
    if (!btn || !state.love.picking) return;
    if (btn.classList.contains('is-flipped')) return;
    if (state.love.picks.length >= 3) return;
    var pos = Number(btn.getAttribute('data-pos'));
    var b = state.love.board && state.love.board[pos];
    if (!b) return;
    var pickNo = state.love.picks.length + 1;
    state.love.picks.push({ pos: pos, card: b.card, rev: b.rev });
    btn.classList.add('is-flipped');
    btn.classList.add('is-picked');
    var no = btn.querySelector('.tcard-pickno');
    if (no) no.textContent = String(pickNo);
    renderLovePickedRow();
    updateLovePickHint();
    if (state.love.picks.length === 3) {
      state.love.picking = false;
      $('#love-board').classList.add('is-picked');
      var mode = state.love.mode;
      var picks = state.love.picks.slice();
      setTimeout(function () { showLoveResult(mode, picks, 'tap'); }, 780);
    }
  }
  function loveGaugeFor(mode, cards) {
    var sum = 0;
    cards.forEach(function (c) {
      var w = LD.WEIGHTS[c.id] || [0, 0];
      sum += c.rev ? w[1] : w[0];
    });
    var key = cards.map(function (c) { return c.id + (c.rev ? 'r' : 'u'); }).join(',');
    var jitter = (hashStr('lg|' + mode + '|' + key) % 5) - 2;
    var value = clamp(Math.round(66 + sum * 0.55 + jitter), 30, 98);
    var bands = LD.MODES[mode].bands;
    var band = bands[bands.length - 1];
    for (var i = 0; i < bands.length; i++) {
      if (value >= bands[i].min) { band = bands[i]; break; }
    }
    return { value: value, band: band };
  }
  function loveFrameText(mode, idx, card, rev) {
    var R = rev ? card.rev : card.up;
    var frames = LD.FRAMES[mode][idx][rev ? 'rev' : 'up'];
    var key = 'lt|' + mode + '|' + idx + '|' + card.id + '|' + (rev ? 'r' : 'u');
    var tpl = frames[hashStr(key) % frames.length];
    var kw1 = R.kw[0], kw2 = R.kw[1] || R.kw[0];
    var out = tpl.replace(/\{name\}/g, card.name).replace(/\{kw2\}/g, kw2);
    out = out.replace(/\{kw1\}’이에요/g, kw1 + '’' + josa(kw1, '이에요', '예요'));
    out = out.replace(/\{kw2\}’로/g, kw2 + '’' + josa(kw2, '으로', '로'));
    out = out.replace(/\{kw1\}’을/g, kw1 + '’' + josa(kw1, '을', '를'));
    return out.replace(/\{kw1\}/g, kw1);
  }
  function showLoveResult(mode, cards, source) {
    if (!LD.MODES[mode]) mode = 'mind';
    if (!cards || cards.length !== 3) return false;
    cards = cards.map(function (c) {
      var id = Number(c.id || c.card);
      if (!(id >= 0 && id < TD.CARDS.length)) id = 0;
      return { id: id, rev: !!c.rev };
    });
    var m = LD.MODES[mode];
    var gauge = loveGaugeFor(mode, cards);
    var band = gauge.band;
    var primary = TD.CARDS[cards[0].id];
    var el = ELEMENTS[primary.element];
    var items = itemsFor(primary.element);
    var otherEls = EL_ORDER.filter(function (k) { return k !== primary.element; });
    state.love.mode = mode;
    state.love.picking = false;
    state.love.result = { mode: mode, cards: cards.slice(), gauge: { value: gauge.value, label: m.gaugeLabel, band: band.name } };
    $('#love-setup').hidden = true;
    $('#love-board-wrap').hidden = true;
    var host = $('#love-result');
    host.hidden = false;
    var shareUrl = loveShareUrl();
    var shareText = loveShareText();
    var keyStr = cards.map(function (c) { return c.id + (c.rev ? 'r' : 'u'); }).join(',');
    var tipIdx = hashStr('ltip|' + mode + '|' + keyStr) % m.tips.length;
    var tip = m.tips[tipIdx];
    var seed = hashStr('ls|' + mode + '|' + keyStr);
    var closing = m.closings[seed % m.closings.length];
    var c0 = TD.CARDS[cards[0].id], c1 = TD.CARDS[cards[1].id], c2 = TD.CARDS[cards[2].id];
    var k0 = (cards[0].rev ? c0.rev : c0.up).kw[0];
    var k1 = (cards[1].rev ? c1.rev : c1.up).kw[0];
    var k2 = (cards[2].rev ? c2.rev : c2.up).kw[0];
    var summary = '세 장의 카드를 한 줄로 이으면 — ' + m.positions[0].name + '은 『' + c0.name + '』의 ‘' + k0 + '’에서 시작해, 『' + c1.name + '』의 ‘' + k1 + '’' + josa(k1, '을', '를') + ' 지나, 『' + c2.name + '』의 ‘' + k2 + '’' + josa(k2, '으로', '로') + ' 이어져요. ' + closing;
    var gaugeCls = gauge.value >= 80 ? 'is-high' : (gauge.value >= 55 ? 'is-mid' : 'is-low');

    var extrasHtml = '';
    if (mode === 'contact') {
      extrasHtml = '<div class="love-gauge-extra">' +
        '<div class="lucky-item"><span>📱 예상 연락 시점</span><b>' + esc(band.timing) + '</b></div>' +
        '<div class="lucky-item"><span>지금의 흐름</span><b>' + esc(band.name) + '</b></div></div>';
    } else if (mode === 'newlove') {
      extrasHtml = '<div class="love-gauge-extra">' +
        '<div class="lucky-item"><span>📅 예상 시기</span><b>' + esc(LD.PERIOD[primary.element]) + ' · ' + esc(band.timing) + '</b></div>' +
        '<div class="lucky-item"><span>💫 인연 유형</span><b>' + esc(LD.PERSON[primary.id]) + '</b></div></div>';
    } else {
      extrasHtml = '<div class="love-gauge-extra">' +
        '<div class="lucky-item"><span>💗 마음의 상태</span><b>' + esc(band.name) + '</b></div>' +
        '<div class="lucky-item"><span>🃏 대표 카드</span><b>' + esc(primary.name) + (cards[0].rev ? ' · 역방향' : ' · 정방향') + '</b></div></div>';
    }

    var miniCardsHtml = cards.map(function (c, i) {
      var card = TD.CARDS[c.id];
      return '<div class="love-mini-card"><div class="love-mini-face">' + tarotCardFaceHtml(c.id, c.rev) + '</div>' +
        '<span class="love-mini-pos"><b>' + (i + 1) + '</b> ' + m.positions[i].emoji + ' ' + esc(m.positions[i].name) + '</span></div>';
    }).join('');

    var readsHtml = cards.map(function (c, i) {
      var card = TD.CARDS[c.id];
      var R = c.rev ? card.rev : card.up;
      var p = m.positions[i];
      var kws = R.kw.map(function (k) { return '<span class="kw-chip">' + esc(k) + '</span>'; }).join('');
      return '<article class="love-read-card">' +
        '<div class="love-read-head">' +
        '<div class="love-read-face">' + tarotCardFaceHtml(c.id, c.rev) + '</div>' +
        '<div class="love-read-meta">' +
        '<span class="love-read-pos">' + (i + 1) + ' · ' + p.emoji + ' ' + esc(p.name) + '</span>' +
        '<h4 class="love-read-name">' + esc(card.name) + ' <small>' + (c.rev ? '역방향' : '정방향') + '</small></h4>' +
        '<div class="tkw-row">' + kws + '</div>' +
        '</div></div>' +
        '<p class="love-read-frame">' + esc(loveFrameText(mode, i, card, c.rev)) + '</p>' +
        '<p class="love-read-love"><span aria-hidden="true">💌</span> ' + esc(R.love) + '</p>' +
        '</article>';
    }).join('');

    var html = '' +
      '<div class="tarot-hero love-hero">' +
      '<p class="tarot-kicker">💘 연애 타로 · ' + m.emoji + ' ' + esc(m.name) + '</p>' +
      '<h2 class="love-q">' + esc(m.question) + '</h2>' +
      '<div class="love-mini-row">' + miniCardsHtml + '</div>' +
      '</div>' +

      '<section class="card sec" aria-label="연애 타이밍 게이지">' +
      '<div class="sec-head"><span class="sec-num">1</span><h3 class="sec-title">' + m.gaugeEmoji + ' ' + esc(m.gaugeLabel) + ' · 타이밍</h3></div>' +
      '<div class="love-gauge-box ' + gaugeCls + '">' +
      '<div class="love-gauge-top"><span class="love-gauge-label">' + m.gaugeEmoji + ' ' + esc(m.gaugeLabel) + '</span>' +
      '<span class="love-gauge-val">' + gauge.value + '<small>%</small></span></div>' +
      '<div class="love-gauge-track" role="img" aria-label="' + esc(m.gaugeLabel) + ' ' + gauge.value + '퍼센트"><div class="love-gauge-fill" style="width:' + gauge.value + '%"></div><span class="love-gauge-mark" style="left:' + gauge.value + '%"></span></div>' +
      '<div class="love-gauge-band"><span class="love-band-badge">' + esc(band.name) + '</span></div>' +
      '<p class="love-gauge-line">' + esc(band.line) + '</p>' +
      extrasHtml +
      '</div></section>' +

      '<section class="card sec" aria-label="카드 3장 상세 해석">' +
      '<div class="sec-head"><span class="sec-num">2</span><h3 class="sec-title">카드 3장 상세 해석</h3></div>' +
      '<div class="love-read-list">' + readsHtml + '</div></section>' +

      '<section class="card sec" aria-label="종합 연애 리딩과 오늘의 행동 팁">' +
      '<div class="sec-head"><span class="sec-num">3</span><h3 class="sec-title">종합 연애 리딩 · 오늘의 행동 팁</h3></div>' +
      '<p class="love-summary">' + esc(summary) + '</p>' +
      '<div class="dream-tip-box love-tip-box"><span class="avoid-icon" aria-hidden="true">💘</span><div><b>오늘의 연애 행동 팁</b><p>' + esc(tip) + '</p></div></div></section>' +

      '<section class="card sec" aria-label="연애 매력 아이템">' +
      '<div class="sec-head"><span class="sec-num">4</span><h3 class="sec-title">💘 연애 매력 아이템 — ' + el.icon + ' ' + el.name + '(' + el.hanja + ') 기운</h3></div>' +
      '<p class="items-note">' + esc(m.itemLine) + ' 이 연애 리딩에는 <b>' + el.name + '(' + el.hanja + ')</b> 기운이 어울려요. ' + esc(el.itemWhy) + ' 오늘은 ' + esc(el.luckColor) + ' 소품도 잘 맞아요.</p>' +
      '<div class="items-list">' + items.map(itemCardHtml).join('') + '</div>' +
      '<details style="margin-top:12px"><summary style="cursor:pointer;font-weight:800;font-size:14px;color:#8f2718;min-height:44px;display:flex;align-items:center">다른 기운 아이템도 함께 보기 (' + otherEls.length + '가지 기운)</summary>' +
      '<div class="items-list" style="margin-top:10px">' + otherEls.map(function (k) { return itemsFor(k).map(itemCardHtml).join(''); }).join('') + '</div></details>' +
      '<div class="disclosure-box">' + FD.DISCLOSURE + '<br>가격·리뷰 수는 2026.12.26 기준이며 실제 가격은 변동될 수 있습니다.</div></section>' +

      '<section class="card sec" aria-label="결과 공유">' +
      '<div class="sec-head"><span class="sec-num">5</span><h3 class="sec-title">결과 공유 · 다시 뽑기</h3></div>' +
      '<div class="share-col">' +
      '<button type="button" class="btn btn-primary" id="love-share">🔗 이 연애 타로 공유하기</button>' +
      '<button type="button" class="btn btn-ghost" id="love-copy">📋 링크 복사</button>' +
      '<button type="button" class="btn btn-ghost" id="love-again">🔄 다른 카드 뽑기</button>' +
      '<button type="button" class="btn btn-ghost" id="love-mode-change">🎯 상황 바꾸기</button>' +
      '</div>' +
      '<div class="url-box" id="love-url-box">' + esc(shareUrl) + '</div></section>' +

      '<p class="hint" style="margin-top:16px;color:#a99680">연애 타로는 재미와 참고용이에요. 사랑의 주인공은 언제나 나! 💘</p>';

    host.innerHTML = html;
    try { history.replaceState(null, '', shareUrl); } catch (e) {}
    var names = cards.map(function (c) { return TD.CARDS[c.id].name; });
    gaEvent('love_tarot_result', {
      love_mode: mode,
      card_name: names.join(', '),
      card_ids: cards.map(function (c) { return c.id; }).join(','),
      orientations: cards.map(function (c) { return c.rev ? 'reversed' : 'upright'; }).join(','),
      gauge_value: gauge.value,
      gauge_label: m.gaugeLabel,
      element: el.name,
      source: source || 'tap'
    });
    $('#love-share').addEventListener('click', function () { shareResult(shareText, shareUrl); });
    $('#love-copy').addEventListener('click', function () { copyText(shareUrl); toast('연애 타로 결과 링크를 복사했어요!'); });
    $('#love-again').addEventListener('click', function () {
      state.love.nonce++;
      showLoveBoard();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
    $('#love-mode-change').addEventListener('click', function () {
      resetLoveView();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
    setTimeout(function () {
      var t = $('#love-result');
      if (t && t.scrollIntoView) t.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
    return true;
  }
  function applyLoveFromUrl(params) {
    var mode = LD.MODES[params.get('mode')] ? params.get('mode') : 'mind';
    state.love.mode = mode;
    syncLoveModeUI();
    var cards = loveCardsFromParam(params.get('c'));
    if (!cards) { resetLoveView(); return false; }
    return showLoveResult(mode, cards, 'shared_link');
  }

  /* ---------------- Tabs / Router ---------------- */
  var ALL_TABS = ['fortune', 'quiz', 'tarot', 'compat', 'cookie', 'dream', 'love'];
  var TAB_PARAMS = {
    fortune: ['tab', 'd', 'c', 'l', 't', 'g', 'n'],
    quiz: ['tab', 'q', 'ref'],
    tarot: ['tab', 'card', 'or', 'topic'],
    compat: ['tab', 'a', 'ac', 'al', 'b', 'bc', 'bl', 'r', 'an', 'bn'],
    cookie: ['tab', 's'],
    dream: ['tab', 'id'],
    love: ['tab', 'mode', 'c']
  };

  function setTab(tab, skipUrl) {
    if (ALL_TABS.indexOf(tab) < 0) tab = 'fortune';
    state.tab = tab;
    $$('.tab').forEach(function (b) {
      var on = b.getAttribute('data-tab') === tab;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    ALL_TABS.forEach(function (t) {
      var v = $('#view-' + t);
      if (v) v.hidden = t !== tab;
    });
    if (!skipUrl) {
      try {
        var q = new URLSearchParams(location.search);
        var keep = TAB_PARAMS[tab];
        var keys = [];
        q.forEach(function (v, k) { if (keys.indexOf(k) < 0) keys.push(k); });
        keys.forEach(function (k) { if (keep.indexOf(k) < 0) q.delete(k); });
        q.set('tab', tab);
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
    if (tab === 'tarot') {
      setTab('tarot', true);
      if (!applyTarotFromUrl(params)) resetTarotView();
      return;
    }
    if (tab === 'compat') {
      setTab('compat', true);
      if (!applyCompatFromUrl(params)) resetCompatView();
      return;
    }
    if (tab === 'cookie') {
      setTab('cookie', true);
      var cs = params.get('s');
      if (cs && /^\d+$/.test(cs)) {
        state.cookie.nonce = 0;
        showCookieResult(Number(cs) >>> 0, 'shared_link');
      } else {
        resetCookieView();
      }
      return;
    }
    if (tab === 'dream') {
      setTab('dream', true);
      if (!applyDreamFromUrl(params)) resetDreamView();
      return;
    }
    if (tab === 'love') {
      setTab('love', true);
      if (!applyLoveFromUrl(params)) { /* resetLoveView already called inside */ }
      return;
    }
    if (tab === 'fortune' || params.get('d')) {
      setTab('fortune', true);
      if (params.get('d')) applyFortuneFromUrl(params);
      return;
    }
    setTab('fortune', true);
  }

  function initEvents() {
    document.addEventListener('click', onItemLinkClick);
    $$('.tab').forEach(function (b) {
      b.addEventListener('click', function () {
        var t = b.getAttribute('data-tab');
        setTab(t);
        try {
          if (t === 'tarot' && state.tarot.result) history.replaceState(null, '', tarotShareUrl());
          else if (t === 'compat' && state.compat.result) history.replaceState(null, '', compatShareUrl());
          else if (t === 'cookie' && state.cookie.seed !== null) history.replaceState(null, '', cookieShareUrl());
          else if (t === 'dream' && state.dream.id) history.replaceState(null, '', dreamShareUrl(state.dream.id));
          else if (t === 'love' && state.love.result) history.replaceState(null, '', loveShareUrl());
        } catch (e) {}
      });
    });
    $('#quiz-start').addEventListener('click', startQuiz);

    /* 오늘의 타로 */
    $('#tarot-topics').addEventListener('click', function (ev) {
      var b = ev.target && ev.target.closest ? ev.target.closest('.topic-btn') : null;
      if (!b) return;
      state.tarot.topic = b.getAttribute('data-topic');
      syncTarotTopicUI();
    });
    $('#tarot-shuffle').addEventListener('click', function () {
      state.tarot.nonce = 0;
      showTarotBoard();
    });
    $('#tarot-board').addEventListener('click', onTarotBoardClick);
    syncTarotTopicUI();

    /* 포춘쿠키 */
    $('#cookie-btn').addEventListener('click', function () { openCookie(cookieSeedFor(state.cookie.nonce), 'open'); });
    $('#cookie-open').addEventListener('click', function () { openCookie(cookieSeedFor(state.cookie.nonce), 'open'); });

    /* 꿈해몽 사전 */
    initDreamIndex();
    renderDreamControls();
    renderDreamList();
    syncDreamUI();
    $('#dream-q').addEventListener('input', function () {
      state.dream.query = this.value;
      syncDreamUI();
      renderDreamList();
    });
    $('#dream-clear').addEventListener('click', function () {
      state.dream.query = '';
      $('#dream-q').value = '';
      syncDreamUI();
      renderDreamList();
      $('#dream-q').focus();
    });
    $('#dream-popular').addEventListener('click', function (ev) {
      var b = ev.target && ev.target.closest ? ev.target.closest('.dream-chip') : null;
      if (!b) return;
      var id = b.getAttribute('data-id');
      if (!DREAM_BY_ID[id]) return;
      showDreamResult(id, 'chip');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
    $('#dream-cats').addEventListener('click', function (ev) {
      var b = ev.target && ev.target.closest ? ev.target.closest('.cat-btn') : null;
      if (!b) return;
      state.dream.cat = b.getAttribute('data-cat');
      syncDreamUI();
      renderDreamList();
    });
    $('#dream-list').addEventListener('click', function (ev) {
      var b = ev.target && ev.target.closest ? ev.target.closest('.dream-item') : null;
      if (!b) return;
      showDreamResult(b.getAttribute('data-id'), state.dream.query ? 'search' : 'list');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });

    /* 연애·속마음 타로 */
    renderLoveModes();
    syncLoveModeUI();
    $('#love-modes').addEventListener('click', function (ev) {
      var b = ev.target && ev.target.closest ? ev.target.closest('.love-mode-btn') : null;
      if (!b) return;
      state.love.mode = b.getAttribute('data-mode');
      syncLoveModeUI();
    });
    $('#love-shuffle').addEventListener('click', function () {
      state.love.nonce = 0;
      showLoveBoard();
    });
    $('#love-board').addEventListener('click', onLoveBoardClick);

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
    initCompatForm();
    initEvents();
    initFromUrl();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
