/* 2027 정미년 신년운세 — 데이터 (쿠팡 파트너스 링크 포함)
 * 링크·가격·리뷰 수는 2026-12-26 기준 확인값이며 가격은 변동될 수 있습니다.
 * 이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.
 */
(function () {
  'use strict';

  var DISCLOSURE = '이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.';

  var ELEMENTS = {
    wood: {
      key: 'wood', order: 0, name: '목', hanja: '木', en: 'Wood', icon: '🌿',
      color: '#2f9e6e', soft: '#e2f4ea', dark: '#1c6a48',
      season: '봄', dir: '동쪽', luckColor: '초록색',
      trait: '성장 · 시작 · 기획',
      lackTitle: '새로운 시작과 성장의 기운',
      lackLine: '올해는 결정을 미루지 말고 작은 씨앗이라도 먼저 뿌려야 풀리는 해입니다. 초록 식물이나 나무 소재를 가까이 두면 그 기운이 살아납니다.',
      tip: '아침에 창문을 열고 초록빛을 한 번 바라보는 것만으로도 목(木) 기운이 올라옵니다.',
      itemWhy: '나무·식물·허브의 초록 기운으로 성장의 기운을 채워줍니다.'
    },
    fire: {
      key: 'fire', order: 1, name: '화', hanja: '火', en: 'Fire', icon: '🔥',
      color: '#e0552f', soft: '#fde8e0', dark: '#a2381b',
      season: '여름', dir: '남쪽', luckColor: '빨강 · 주황색',
      trait: '열정 · 표현 · 추진',
      lackTitle: '표현하고 드러내는 기운',
      lackLine: '올해는 하고 싶은 말과 도전을 미루지 말고 겉으로 꺼내야 운이 트입니다. 불빛이나 향기처럼 따뜻한 아이템이 기운을 도와줍니다.',
      tip: '저녁마다 따뜻한 조명 아래 10분을 쉬어보세요. 화(火) 기운은 빛과 온기에서 옵니다.',
      itemWhy: '불빛·촛불·향의 따뜻한 기운으로 표현과 추진의 힘을 불어넣습니다.'
    },
    earth: {
      key: 'earth', order: 2, name: '토', hanja: '土', en: 'Earth', icon: '🏺',
      color: '#c98a2b', soft: '#f9eed9', dark: '#8a5a14',
      season: '환절기', dir: '중앙', luckColor: '노랑 · 흙빛',
      trait: '안정 · 중재 · 신뢰',
      lackTitle: '중심을 잡고 버티는 기운',
      lackLine: '올해는 흔들릴 때 돌아올 나만의 루틴과 중심이 필요합니다. 몸을 따뜻하게 지키고, 도자기·흙 소재로 생활의 중심을 잡아보세요.',
      tip: '식사 시간을 일정하게 지키세요. 토(土) 기운은 규칙적인 생활에서 자랍니다.',
      itemWhy: '흙·도자기·테라코타의 단단한 기운으로 중심과 안정을 채워줍니다.'
    },
    metal: {
      key: 'metal', order: 3, name: '금', hanja: '金', en: 'Metal', icon: '🥤',
      color: '#7f8b9c', soft: '#eceff3', dark: '#4b5563',
      season: '가을', dir: '서쪽', luckColor: '흰색 · 은색 · 금색',
      trait: '결단 · 정리 · 질서',
      lackTitle: '벼리고 정리하는 기운',
      lackLine: '올해는 미루던 결정을 내리고, 쓸데없는 물건과 관계를 정리할 때 길이 열립니다. 금속 소재나 반짝이는 흰빛 아이템이 결단력을 도와줍니다.',
      tip: '책상 한 칸을 비워보세요. 금(金) 기운은 비움과 정돈에서 옵니다.',
      itemWhy: '스테인리스·금속의 단정한 기운으로 결단과 정리의 힘을 채워줍니다.'
    },
    water: {
      key: 'water', order: 4, name: '수', hanja: '水', en: 'Water', icon: '💧',
      color: '#3b73c9', soft: '#e3ecfa', dark: '#234b8a',
      season: '겨울', dir: '북쪽', luckColor: '검정 · 파랑',
      trait: '유연 · 지혜 · 휴식',
      lackTitle: '흐르고 쉬어가는 기운',
      lackLine: '올해는 더 밀어붙이기보다 충분히 쉬고 흐름을 읽어야 답이 보입니다. 물·가습·물병 같은 수(水) 기운 아이템이 마음의 여유를 채워줍니다.',
      tip: '물을 자주 마시고, 잠들기 전 5분은 화면을 끄고 숨을 고르세요. 수(水) 기운은 휴식에서 옵니다.',
      itemWhy: '물·미스트·가습의 맑은 기운으로 유연함과 휴식의 힘을 채워줍니다.'
    }
  };

  var ELEMENT_ORDER = ['wood', 'fire', 'earth', 'metal', 'water'];

  /* 천간 10 (index 0=갑) */
  var STEMS = [
    { ch: '갑', hanja: '甲', el: 'wood', yy: '양' },
    { ch: '을', hanja: '乙', el: 'wood', yy: '음' },
    { ch: '병', hanja: '丙', el: 'fire', yy: '양' },
    { ch: '정', hanja: '丁', el: 'fire', yy: '음' },
    { ch: '무', hanja: '戊', el: 'earth', yy: '양' },
    { ch: '기', hanja: '己', el: 'earth', yy: '음' },
    { ch: '경', hanja: '庚', el: 'metal', yy: '양' },
    { ch: '신', hanja: '辛', el: 'metal', yy: '음' },
    { ch: '임', hanja: '壬', el: 'water', yy: '양' },
    { ch: '계', hanja: '癸', el: 'water', yy: '음' }
  ];

  /* 지지 12 (index 0=자) */
  var BRANCHES = [
    { ch: '자', hanja: '子', el: 'water', animal: '쥐' },
    { ch: '축', hanja: '丑', el: 'earth', animal: '소' },
    { ch: '인', hanja: '寅', el: 'wood', animal: '호랑이' },
    { ch: '묘', hanja: '卯', el: 'wood', animal: '토끼' },
    { ch: '진', hanja: '辰', el: 'earth', animal: '용' },
    { ch: '사', hanja: '巳', el: 'fire', animal: '뱀' },
    { ch: '오', hanja: '午', el: 'fire', animal: '말' },
    { ch: '미', hanja: '未', el: 'earth', animal: '양' },
    { ch: '신', hanja: '申', el: 'metal', animal: '원숭이' },
    { ch: '유', hanja: '酉', el: 'metal', animal: '닭' },
    { ch: '술', hanja: '戌', el: 'earth', animal: '개' },
    { ch: '해', hanja: '亥', el: 'water', animal: '돼지' }
  ];

  /* 일간(日干) 10 — 성격과 타고난 기운 */
  var DAY_MASTER = [
    { title: '갑목', hanja: '甲木', symbol: '큰 나무', line: '하늘을 향해 곧게 자라는 큰 나무처럼, 추진력과 리더십으로 새 판을 여는 기운입니다.' },
    { title: '을목', hanja: '乙木', symbol: '풀 · 덩굴', line: '담쟁이처럼 유연하게 뻗으며, 어떤 환경에서도 끈질기게 자라는 기운입니다.' },
    { title: '병화', hanja: '丙火', symbol: '한낮의 태양', line: '밝고 열정적이며 주변을 환하게 비추는 태양 같은 기운입니다.' },
    { title: '정화', hanja: '丁火', symbol: '촛불 · 모닥불', line: '섬세하고 따뜻하며, 한곳에 집중해 은은하게 빛을 내는 기운입니다.' },
    { title: '무토', hanja: '戊土', symbol: '큰 산 · 대지', line: '묵묵히 버티며 신뢰와 중심을 잡아주는 대지 같은 기운입니다.' },
    { title: '기토', hanja: '己土', symbol: '기름진 논밭', line: '부드럽게 품고 키워 내는, 섬세한 토양 같은 기운입니다.' },
    { title: '경금', hanja: '庚金', symbol: '단단한 쇠 · 칼', line: '결단력과 실행력으로 불필요한 것을 베어내는 쇠 같은 기운입니다.' },
    { title: '신금', hanja: '辛金', symbol: '보석 · 바늘', line: '세련된 감각과 완성도를 추구하는 보석 같은 기운입니다.' },
    { title: '임수', hanja: '壬水', symbol: '큰 강 · 바다', line: '넓은 생각과 흐름을 읽는 지혜가 바다처럼 깊은 기운입니다.' },
    { title: '계수', hanja: '癸水', symbol: '이슬비 · 샘물', line: '조용히 스며들어 사람들에게 영감을 주는 샘물 같은 기운입니다.' }
  ];

  /* 십신 10 — 2027년 세운(정미)이 내 일간에게 하는 역할 */
  var TEN_GODS = {
    bijeon: {
      name: '비견', hanja: '比肩', vibe: '같은 기운끼리 어깨를 나란히 하는', score: 1,
      keyword: '독립', line: '내 힘으로 판을 벌이기 좋지만, 고집과 경쟁심이 과해지지 않게 조심하세요.',
      tone: '스스로 서는 힘이 강해지는 해'
    },
    geopjae: {
      name: '겁재', hanja: '劫財', vibe: '기운을 나눠 쓰며 승부하는', score: -3,
      keyword: '승부', line: '의욕은 넘치지만 지출과 말다툼이 커지기 쉬우니 한 박자 늦추는 지혜가 필요합니다.',
      tone: '치고 나가되 한 번 더 확인해야 하는 해'
    },
    siksin: {
      name: '식신', hanja: '食神', vibe: '재능을 나누고 즐겁게 표현하는', score: 7,
      keyword: '표현', line: '내가 가진 재능과 아이디어를 밖으로 꺼내기 좋은 해입니다. 먹을복·표현운이 함께 따릅니다.',
      tone: '재능이 꽃피는 해'
    },
    sanggwan: {
      name: '상관', hanja: '傷官', vibe: '틀을 깨고 감각적으로 표현하는', score: 4,
      keyword: '반짝임', line: '재치와 감각이 빛나지만 말이 지나치면 관계가 상할 수 있어, 표현에 온도를 맞추세요.',
      tone: '톡톡 튀는 아이디어가 터지는 해'
    },
    pyeonjae: {
      name: '편재', hanja: '偏財', vibe: '기회를 크게 잡는 사업가의', score: 6,
      keyword: '기회', line: '뜻밖의 기회와 활동 범위가 넓어지는 해입니다. 큰 것은 나눠서 관리하면 더 안정적입니다.',
      tone: '기회가 넓게 열리는 해'
    },
    jeongjae: {
      name: '정재', hanja: '正財', vibe: '꾸준히 쌓아 안정을 만드는', score: 7,
      keyword: '안정', line: '성실함이 그대로 결과로 쌓이는 해입니다. 저축·계획·계약처럼 단단한 일에서 성과가 납니다.',
      tone: '차곡차곡 쌓이는 해'
    },
    pyeongwan: {
      name: '편관', hanja: '偏官', vibe: '압박을 돌파해 강해지는', score: -2,
      keyword: '도전', line: '부담과 시험이 있지만 이를 뚫고 나가면 한 단계 성장합니다. 건강과 체력 관리가 열쇠입니다.',
      tone: '시험을 뚫고 강해지는 해'
    },
    jeonggwan: {
      name: '정관', hanja: '正官', vibe: '명예와 책임이 따라오는', score: 6,
      keyword: '명예', line: '맡은 자리에서 인정받고 공식적인 일이 잘 풀리는 해입니다. 규칙을 지키는 태도가 빛을 발합니다.',
      tone: '인정과 책임이 함께 오는 해'
    },
    pyeonin: {
      name: '편인', hanja: '偏印', vibe: '남다른 직관과 아이디어가 솟는', score: 2,
      keyword: '직관', line: '남다른 직관과 공부운이 오지만 생각이 많아지기 쉬우니 실행으로 옮기는 게 중요합니다.',
      tone: '영감과 직관이 솟는 해'
    },
    jeongin: {
      name: '정인', hanja: '正印', vibe: '배움과 돌봄을 받는', score: 5,
      keyword: '배움', line: '배움·자격·문서운이 좋고 귀인의 도움이 따르는 해입니다. 스승이나 선배의 조언을 잘 들어보세요.',
      tone: '배움과 귀인이 따르는 해'
    }
  };

  /* 2027 정미년 — 세운·월운 (절기 기준) */
  var YEAR_2027 = {
    year: 2027,
    name: '정미', hanja: '丁未',
    label: '붉은 양의 해',
    stem: 3,   // 정(丁) 화
    branch: 7, // 미(未) 토
    animal: '양'
  };

  /* 1~12월 월운 간지 (2027년 달력월 기준, 절기월 기준) */
  var MONTHS_2027 = [
    { month: 1, stem: 7, branch: 1, word: '신축' },
    { month: 2, stem: 8, branch: 2, word: '임인' },
    { month: 3, stem: 9, branch: 3, word: '계묘' },
    { month: 4, stem: 0, branch: 4, word: '갑진' },
    { month: 5, stem: 1, branch: 5, word: '을사' },
    { month: 6, stem: 2, branch: 6, word: '병오' },
    { month: 7, stem: 3, branch: 7, word: '정미' },
    { month: 8, stem: 4, branch: 8, word: '무신' },
    { month: 9, stem: 5, branch: 9, word: '기유' },
    { month: 10, stem: 6, branch: 10, word: '경술' },
    { month: 11, stem: 7, branch: 11, word: '신해' },
    { month: 12, stem: 8, branch: 0, word: '임자' }
  ];

  /* 절기 시작일 근사 (월, 일, 지지 index) — 소한·입춘·경칩… */
  var SOLAR_TERMS = [
    [1, 6, 1],   // 소한 → 축월
    [2, 4, 2],   // 입춘 → 인월
    [3, 6, 3],   // 경칩 → 묘월
    [4, 5, 4],   // 청명 → 진월
    [5, 6, 5],   // 입하 → 사월
    [6, 6, 6],   // 망종 → 오월
    [7, 7, 7],   // 소서 → 미월
    [8, 8, 8],   // 입추 → 신월
    [9, 8, 9],   // 백로 → 유월
    [10, 8, 10], // 한로 → 술월
    [11, 7, 11], // 입동 → 해월
    [12, 7, 0]   // 대설 → 자월
  ];

  /* 월별 운세 한 줄 조언 (점수대별) */
  var MONTH_LINES = {
    high: [
      '기회가 또렷하게 보이는 달, 미루던 일을 밀어붙이기 좋습니다.',
      '사람과 일 모두 잘 맞아떨어지는 달, 적극적으로 움직여 보세요.',
      '운의 흐름이 앞서는 달, 결정과 제안을 서두르지 말고 자신 있게 꺼내세요.'
    ],
    mid: [
      '무리하지 않고 내 속도를 지키면 무난하게 흐르는 달입니다.',
      '작은 성과가 쌓이는 달, 욕심보다 꾸준함이 이깁니다.',
      '평온하지만 변화의 씨앗이 보이는 달, 준비해 두면 좋습니다.'
    ],
    low: [
      '기운이 처지기 쉬운 달, 일정을 줄이고 충분히 쉬어 가세요.',
      '지출과 말다툼을 조심할 달, 중요한 결정은 다음 달로 미뤄도 좋습니다.',
      '체력과 컨디션을 먼저 챙기세요. 무리한 확장은 금물입니다.'
    ]
  };

  /* 분야별 운세 문장 (점수대별) */
  var AREA_LINES = {
    money: {
      high: ['들어오는 길이 넓어지는 해입니다. 고정 수입과 함께 부수입 아이디어도 살펴보세요.', '재물운이 좋은 해입니다. 다만 충동 지출만 줄이면 잔고가 확실히 늘어납니다.'],
      mid: ['큰 변화보다는 관리가 중요한 해입니다. 고정지출을 점검하고 작은 저축을 이어가세요.', '평균 이상이지만 지갑이 열리기 쉬운 해입니다. 예산표 하나만 정해 두면 안정적입니다.'],
      low: ['지출이 새기 쉬운 해입니다. 계획에 없던 결제는 하루만 미루는 습관이 돈을 지켜 줍니다.', '투자·보증·충동구매를 조심하세요. 현금 흐름을 꼼꼼히 기록하면 피해를 줄일 수 있습니다.']
    },
    love: {
      high: ['인연의 문이 활짝 열리는 해입니다. 모임과 소개 자리에 나가 보세요.', '표현이 통하는 해입니다. 솔직한 한마디가 관계를 한 단계 깊게 만듭니다.'],
      mid: ['관계가 잔잔하게 이어지는 해입니다. 자주 연락하고 함께하는 시간을 늘려 보세요.', '작은 오해가 생길 수 있으니 마음을 짐작하지 말고 물어보세요.'],
      low: ['서운함이 쌓이기 쉬운 해입니다. 감정을 참기보다 차분히 표현하는 연습이 필요합니다.', '혼자만의 시간이 필요한 해입니다. 서두르지 말고 나를 먼저 채워 주세요.']
    },
    work: {
      high: ['성과가 눈에 보이게 쌓이는 해입니다. 맡은 일 이상으로 한 걸음 더 나아가 보세요.', '평판과 기회가 함께 오는 해입니다. 새로운 프로젝트·제안을 적극 검토하세요.'],
      mid: ['꾸준함이 인정받는 해입니다. 실력과 기록을 차곡차곡 남겨 두면 빛을 봅니다.', '변화보다 안정이 먼저인 해입니다. 기본을 다지며 다음 기회를 준비하세요.'],
      low: ['일이 몰려 지치기 쉬운 해입니다. 우선순위를 정하고 하나씩 처리하세요.', '오해와 갈등을 조심할 해입니다. 문서와 말을 한 번 더 확인하면 문제를 피할 수 있습니다.']
    },
    health: {
      high: ['기운이 왕성한 해입니다. 운동이나 새 습관을 들이기에 가장 좋은 때입니다.', '몸과 마음이 함께 가뿐한 해입니다. 이 리듬을 그대로 이어가세요.'],
      mid: ['큰 무리는 없지만 환절기·수면 관리가 필요합니다. 물과 잠을 챙기세요.', '컨디션 기복이 있는 해입니다. 정해진 시간에 먹고 자는 것만으로도 달라집니다.'],
      low: ['체력 관리가 최우선인 해입니다. 무리한 일정은 줄이고 정기적인 휴식을 잡아 두세요.', '스트레스가 몸으로 오기 쉬운 해입니다. 가벼운 산책과 충분한 수면을 꼭 챙기세요.']
    }
  };

  /* 점수대별 총운 한 줄 */
  var SCORE_LINES = {
    top: '올해는 내 편의 기운이 강하게 따라붙는 해입니다. 머뭇거리던 일을 시도하면 생각보다 좋은 결과가 따라옵니다.',
    good: '전체적으로 무난하고 힘이 실리는 해입니다. 꾸준히 흐름을 타면 작년보다 한 단계 올라섭니다.',
    fair: '오르내림이 있지만 중심만 잡으면 괜찮은 해입니다. 작은 습관이 한 해의 방향을 바꿔 줍니다.'
  };

  /* 쿠팡 파트너스 개운템 (2026-12-26 확인, 12종) */
  var ITEMS = [
    {
      id: 'wood_1', element: 'wood', badge: '이름부터 개운',
      name: '이랑 개운죽 (약 10cm, 17P 내외)',
      short: '이랑 개운죽',
      price: 7530, reviews: 40,
      tagline: '책상에 두는 작은 행운 — 물만 갈아줘도 쑥쑥',
      link: 'https://link.coupang.com/a/jNgKhlTHX2'
    },
    {
      id: 'wood_2', element: 'wood', badge: '리뷰 10만+',
      name: '헤트라스 대용량 디퓨저, 플라워파크, 3개',
      short: '헤트라스 대용량 디퓨저 3개',
      price: 24760, reviews: 105245,
      tagline: '집 안 가득 풀·꽃 향기 — 초록 기운을 공간에',
      link: 'https://link.coupang.com/a/jNgKEilbcy'
    },
    {
      id: 'wood_3', element: 'wood', badge: '가성비 원목',
      name: '멜로우버디 아로마 디퓨저 확산우드 (원기둥)',
      short: '멜로우버디 우드 확산우드',
      price: 4900, reviews: 262,
      tagline: '디퓨저에 꽂는 원목 스틱 — 나무 기운 더하기',
      link: 'https://link.coupang.com/a/jNgQ9WadDs'
    },
    {
      id: 'fire_1', element: 'fire', badge: '감성 무드등',
      name: '아트조이 LED 샌드아트 모래시계 무드등, 블루',
      short: '아트조이 샌드아트 무드등',
      price: 10300, reviews: 358,
      tagline: '모래가 흐르며 빛나는 불멍 무드등',
      link: 'https://link.coupang.com/a/jNgLtva2CW'
    },
    {
      id: 'fire_2', element: 'fire', badge: '18개 넉넉',
      name: '올레비엔 아로마캔들, 레드체리, 14g, 18개',
      short: '올레비엔 아로마캔들 18개',
      price: 11560, reviews: 753,
      tagline: '저녁마다 촛불 한 번, 따뜻한 불 기운 충전',
      link: 'https://link.coupang.com/a/jNgMnbr20O'
    },
    {
      id: 'earth_1', element: 'earth', badge: '리뷰 7천+',
      name: '마르티그 퍼퓸 테라코타 디퓨저, 호텔라운지',
      short: '마르티그 테라코타 디퓨저',
      price: 10300, reviews: 7207,
      tagline: '구운 흙(테라코타)에 향을 머금은 토 기운 오브제',
      link: 'https://link.coupang.com/a/jNgMYMl8SG'
    },
    {
      id: 'earth_2', element: 'earth', badge: '선물 추천',
      name: '포트메리온 보타닉가든 머그컵 4종 세트',
      short: '포트메리온 머그컵 4종 세트',
      price: 28720, reviews: 3686,
      tagline: '도자기 머그컵으로 매일 따뜻한 차 한 잔',
      link: 'https://link.coupang.com/a/jNgNqeCzVA'
    },
    {
      id: 'metal_1', element: 'metal', badge: '900ml 대용량',
      name: '카르닉 이중진공 스테인리스 보온보냉 텀블러, 네이비, 900ml',
      short: '카르닉 스테인리스 텀블러 900ml',
      price: 10900, reviews: 3452,
      tagline: '스테인리스 보냉·보온 텀블러로 금(金) 기운을',
      link: 'https://link.coupang.com/a/jNgNM8L3w4'
    },
    {
      id: 'metal_2', element: 'metal', badge: '책상용',
      name: '워터하마 스테인리스 데스크 머그컵 텀블러 450ml, 헤이즈블루',
      short: '워터하마 스테인리스 머그 텀블러',
      price: 9720, reviews: 1879,
      tagline: '사무실 책상 위 반짝이는 금속 머그',
      link: 'https://link.coupang.com/a/jNgOebMb0e'
    },
    {
      id: 'water_1', element: 'water', badge: '미니 가습기',
      name: '헤이슨 원형 미니 가습기 더블 미스트 무드등, 1L, 화이트',
      short: '헤이슨 원형 미니 가습기 1L',
      price: 15220, reviews: 187,
      tagline: '마른 겨울 방에 물안개 한 모금',
      link: 'https://link.coupang.com/a/jNgOU23UIK'
    },
    {
      id: 'water_2', element: 'water', badge: '생수병 결합',
      name: '구스페리 저소음 초음파 생수병 미니 가습기, 화이트',
      short: '구스페리 생수병 미니 가습기',
      price: 6500, reviews: 360,
      tagline: '생수병만 끼우면 끝 — 초간단 물 기운',
      link: 'https://link.coupang.com/a/jNgPD5j1fo'
    },
    {
      id: 'water_3', element: 'water', badge: '리뷰 5만+',
      name: '홈플래닛 초음파 가습기 4L, RD210/화이트',
      short: '홈플래닛 초음파 가습기 4L',
      price: 23690, reviews: 52434,
      tagline: '리뷰 5만 개 돌파한 국민 가습기',
      link: 'https://link.coupang.com/a/jNgP5GfldI'
    }
  ];

  window.FORTUNE_DATA = {
    DISCLOSURE: DISCLOSURE,
    ELEMENTS: ELEMENTS,
    ELEMENT_ORDER: ELEMENT_ORDER,
    STEMS: STEMS,
    BRANCHES: BRANCHES,
    DAY_MASTER: DAY_MASTER,
    TEN_GODS: TEN_GODS,
    YEAR_2027: YEAR_2027,
    MONTHS_2027: MONTHS_2027,
    SOLAR_TERMS: SOLAR_TERMS,
    MONTH_LINES: MONTH_LINES,
    AREA_LINES: AREA_LINES,
    SCORE_LINES: SCORE_LINES,
    ITEMS: ITEMS
  };
})();
