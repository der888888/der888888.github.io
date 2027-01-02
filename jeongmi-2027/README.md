# 🔮 2027 정미년 운세 · 테스트 7종 (정적 웹서비스)

서버비·API비 **0원**으로 운영하는 정적 사이트 (GitHub Pages 배포용).
브라우저에서 사주팔자·오행·월운·궁합을 자체 로직으로 계산하고, 결과 하단에 쿠팡 파트너스 개운템을 배치합니다.

**메뉴 7종** (상단 탭): ① 🔮 신년운세 (`?tab=fortune`) ② 🎯 성향테스트 (`?tab=quiz`) ③ 🃏 오늘의 타로 (`?tab=tarot`) ④ 💞 사주 궁합 (`?tab=compat`) ⑤ 🥠 포춘쿠키 (`?tab=cookie`) ⑥ 💭 꿈해몽 사전 (`?tab=dream`) ⑦ 💘 연애·속마음 타로 (`?tab=love`)

- 작성일: 2026-12-26 · 5종 확장: 2026-12-28 · 7종 확장(꿈해몽·연애 타로): 2026-12-29
- 상태: **배포 완료 — https://der888888.github.io/jeongmi-2027/ (GitHub Pages, `der888888/der888888.github.io` 저장소의 `jeongmi-2027/` 폴더) · 쿠팡 파트너스 웹사이트 목록 등록·스크린샷 첨부 완료 (2026-12-26)**

---

## 1. 파일 구성

```
work/web_fortune/
├── index.html                       # 진입 페이지 (7개 탭, 결과 카드 모달)
├── styles.css                       # 모바일 퍼스트(375~480px) 다크/크림 모던 오리엔탈 스타일 (7탭 4+3 그리드, 타로 카드 뒤집기, 포춘쿠키 갈라짐 애니메이션)
├── app.js                           # 사주 계산·운세 생성·퀴즈·타로·궁합·포춘쿠키·꿈해몽·연애 타로·공유·Canvas 카드 렌더링
├── data/
│   ├── fortune_data.js              # 오행·천간지지·십신·2027 월운·문구·쿠팡 개운템 12종
│   ├── quiz_data.js                 # 성향 테스트 8문항·8유형·궁합 문구
│   ├── tarot_data.js                # 오늘의 타로: 주제 5종 + 메이저 아르카나 22장(정·역방향 리딩)
│   ├── compat_data.js               # 사주 궁합: 관계 4종·띠 궁합·일간 케미·등급·2027 조언 풀
│   ├── cookie_data.js               # 포춘쿠키: 한 줄 예언 36종·행운의 색/방향/시간대 풀
│   ├── dream_data.js                # 꿈해몽 사전: 한국식 해몽 90종·카테고리 4종·인기 꿈 12칩·오행별 숙면 팁
│   └── love_data.js                 # 연애·속마음 타로: 상황 3종·자리별 해석 틀·카드별 연애 가중치/인연 유형·게이지 밴드·행동 팁
├── vendor/
│   ├── korean-lunar-calendar.min.js # 음력↔양력 (KARI 기준, MIT, 17KB) — index.html에서 로드
│   └── korean-lunar-calendar.LICENSE
└── preview/                         # 검증 산출물 (배포 대상 아님)
    ├── screenshots/                 # 390×844 스크린샷 + 저장된 결과 카드 PNG(900×1200)
    ├── publish_csb.py               # 검증용 임시 공개 미리보기(CodeSandbox) 업로드 스크립트
    └── csb_deploy.txt               # 마지막 미리보기 sandbox id/URL
```

배포에 필요한 파일은 `index.html`, `styles.css`, `app.js`, `data/`, `vendor/` 5개뿐입니다.
외부 의존은 웹폰트 CDN 2개(Pretendard·Noto Serif KR)뿐이며, 로드 실패 시 시스템 폰트로 폴백됩니다.

### 로컬에서 보기

```bash
python3 -m http.server 8765 --directory work/web_fortune
# 브라우저에서 http://localhost:8765/
```

### GitHub Pages 배포 (컨펌 후)

1. GitHub에 새 공개 저장소 생성 (예: `2027-fortune`)
2. `work/web_fortune/` 안의 `index.html`·`styles.css`·`app.js`·`data/`·`vendor/`만 푸시 (`preview/` 제외)
3. 저장소 Settings → Pages → Source: `main` / `/ (root)` → Save
4. 몇 분 뒤 `https://<계정>.github.io/<저장소>/` 로 공개됨
5. 공유 URL은 `location.origin + location.pathname` 기준으로 자동 생성되므로 경로가 바뀌어도 그대로 동작

---

## 2. 구현 기능

### A. 신년운세 탭 (메인)
- 입력: 이름(선택), 양력/음력(+윤달), 생년월일(년·월·일), 태어난 시간(모름 체크 가능), 성별(선택: 대운 계산용)
- 계산 (전부 브라우저 내 자체 로직, 외부 API 0):
  - 음력→양력: `korean-lunar-calendar`(한국천문연구원 KARI 기준, 1000~2050년)
  - 사주팔자: 년주(입춘 기준), 월주(절기 기준), 일주(2026-12-26=갑술일 기준 60갑자 산출), 시주(일간+시지)
  - 오행: 천간·지지 8글자(시간 모름 시 6글자) + 월지 계절 가중치 → 목·화·토·금·수 비율
  - 부족 오행(용신) 1~2개 판정 → 개운 조언·행운의 색/숫자/방향
  - 2027 정미(丁未)년 세운 십신(비견~정인) → 총운 점수(55~98)·등급·키워드 3개·총평
  - 분야별 운세 4종(재물·애정·일/학업·건강): 점수(1~5)·별점·한 줄 조언
  - 월별 흐름 1~12월: 2027년 절기월 간지(신축~임자)와 십신·부족 오행 보충·충(沖)을 반영한 점수(42~97)·키워드·조언, 막대 클릭 시 상세 표시, 최고 2개월·주의 1개월 하이라이트
  - 대운(성별 선택 시): 陽男陰女 순행·음양 반대 역행, 절기까지 일수/3으로 대운수 산출 → 2027년 기준 현재 대운 표시
- 결과 화면: 총운 히어로(SVG 점수 링) → 사주팔자·일간·대운 → 총운·분야별 → 오행 차트 → 월별 흐름 → 개운템 → 결과 저장·공유
- 개운템: 부족 오행에 맞는 쿠팡 파트너스 상품 2~3개를 크게, 나머지 오행 상품은 "다른 기운 아이템도 함께 보기" 접기 메뉴에 배치. 카드마다 `rel="sponsored noopener noreferrer"`, 하단에 대가성 문구 상자.

### B. 성향 테스트 탭 (상시 트래픽용)
- 「2027 생존 본능 성향 테스트」 8문항, 3지선다, 1분
- 3축: 에너지(돌진 D/충전 C) · 씀씀이(즉흥 I/계획 P) · 관계(직진 J/관찰 G) → 8유형(불꽃양·번개양·대장양·설계양·무지개양·달빛양·다이아양·초록양)
- 결과: 유형 카드, 한 줄 요약, 강점/주의 태그, 축 설명, 2027 한 줄, 어울리는 취향 아이템(쿠팡 파트너스), 궁합 보기
- 궁합: 친구 유형 선택 → 3축 일치도(0~3) 기반 점수(48~99)·등급·케미 한 줄. 유형별 천생/상극 보정.
- 친구에게 보내기: `?tab=quiz&ref=<내 유형코드>` 링크 → 친구가 열면 "친구가 보낸 테스트" 배너 → 8문항 후 내 결과와의 궁합이 **자동 표시**
- `?tab=quiz&q=<유형코드>` 로 결과를 바로 공유 가능

### C. 오늘의 타로 탭 (`?tab=tarot`)
- 주제 선택: ✨ 전체 / 💗 연애운 / 💰 금전운 / 💼 직장·학업운 / 🌤 오늘의 총운
- "카드 섞어 펼치기" → 뒤집힌 카드 5장(날짜+주제 시드로 매일 같은 배열) → 1장 탭 → 3D 뒤집기 애니메이션 → 메이저 아르카나 22장 중 1장(정방향/역방향, 시드 기반 약 36% 역방향)
- 결과: 카드 심볼(카드별 고유 SVG 22종, 역방향은 180° 회전 + '역방향' 배지)·로마숫자·영문명·키워드 3개·오늘의 해석·연애/금전/일·학업 포인트(선택 주제 하이라이트)·오늘 피해야 할 것·카드 오행의 개운템(기존 12종 링크 + 다른 기운 접기 + 대가성 문구)
- 공유 링크: `?tab=tarot&card=<0~21>&or=u|r&topic=all|love|money|work|today` (열면 결과 자동 복원)
- 다른 카드 뽑기(비드 변경) / 주제 바꾸기 / 공유·링크 복사
- GA4: `tarot_result` (`card_id`, `card_name`, `orientation`, `topic`, `element`, `source`)

### D. 사주 궁합 탭 (`?tab=compat`)
- 입력: 나·상대 이름(선택), 생년월일(양력/음력+윤달) 2명, 관계(💞 연인 / 💓 썸 / 🤝 친구 / 💼 동료)
- 계산(기존 만세력·천간지지·오행 로직 재사용): 두 사람의 년·월·일주, 일간, 오행 비율, 부족/과다 오행 → 띠 궁합(육합·삼합·같은 띠·무난·원진·충), 일간 케미(같은 일간·비화·상생·상극), 서로 채워 주는 부족 오행(상대가 2개 이상 보유한 오행), 시드 기반 ±3 보정
- 결과: 궁합 점수(50~99) 점수 링·등급(관계별 명칭)·한 줄 요약, 띠 궁합 카드 2장, 일간·오행 비교 막대(부족 표시), 부족 오행 보충 분석, 2027 정미년 관계 조언(관계·점수대별 3종 풀 + 사람별 세운 보충 문장), 관계별 개운템(두 사람 용신 오행 중심, 기존 12종 + 대가성 문구)
- 공유 링크: `?tab=compat&a=YYYYMMDD&ac=s|l&al=1&b=…&bc=…&bl=1&r=lover|crush|friend|coworker&an=이름&bn=이름`
- GA4: `compat_result` (`score`, `grade`, `relationship`, `zodiac_relation`, `daygan_relation`, `score_band`, `source`)

### E. 포춘쿠키 탭 (`?tab=cookie`)
- 황금 쿠키 버튼(또는 '황금 쿠키 열기') 탭 → 쿠키 두 조각이 쩍 갈라지며 종이 쪽지가 올라오는 SVG/CSS 애니메이션(약 0.95초)
- 결과: 오늘의 한 줄 예언(36종 풀), 행운의 번호 6개(1~45 중복 없이), 행운의 색·방향·시간대, 오늘의 기운(오행 1종)과 그 오행의 개운템(기존 12종 + 다른 기운 접기 + 대가성 문구)
- 시드 기반(날짜+뽑기 횟수)으로 같은 링크는 같은 결과 복원. '다시 뽑기'는 새 시드로 다시 갈라짐
- 공유 링크: `?tab=cookie&s=<seed>` / GA4: `cookie_result` (`fortune_idx`, `element`, `lucky_color`, `lucky_dir`, `lucky_time`, `seed`, `source`)

### F. 꿈해몽 사전 탭 (`?tab=dream`)
- 한국식 해몽 **90종** (`data/dream_data.js`): 동물 26 · 재물/길몽 16 · 심리/일상 27 · 자연/인물 21
  - 침 종목마다 `길몽` / `주의(흉몽)` / `평몽` 등급, 한 줄 핵심 해석, 상세 풀이, 재물·연애·컨디션 방향, 오늘의 행동 팁, 어울리는 오행 기운(element)을 수록
  - 검색용 키워드·관련어(`keys`)를 함께 수록해 제목에 없는 말（예: '전남친', '치아', '이사가는 꿈'）도 매칭
- 탐색 UI: 실시간 검색창(키워드·관련어·공백 무시 매칭, 검색어 지우기), 인기 꿈 TOP 칩 12종(돼지·뱀·이빨·똥·돈·쫓기는 꿈·불·조상·하늘을 나는 꿈·임신·물·전 애인 — 누르면 바로 해당 해몽으로 이동), 카테고리 필터(전체 · 재물/길몽 · 동물 · 심리/일상 · 자연/인물), 결과 수 표시
- 결과 카드: 등급 배지 히어로 → 상세 풀이 → 재물·연애·컨디션 → 오늘의 행동 팁 → 개운템·숙면템(오행별 숙면 팁 + 기존 쿠팡 파트너스 12종 + 다른 기운 접기 + 대가성 문구) → 공유·다른 꿈 찾기
- 공유 링크: `?tab=dream&id=<dream_id>` (예: `?tab=dream&id=pig`) — 열면 결과가 바로 복원
- GA4: `dream_result` (`dream_id`, `dream_title`, `dream_grade`, `dream_grade_key`, `dream_category`, `element`, `source`: `list`/`search`/`chip`/`shared_link`)

### G. 연애·속마음 타로 탭 (`?tab=love`)
- 오늘의 타로(`?tab=tarot`)와 달리 **연애 특화 3장 스프레드**: 상황 3종 중 선택
  - 💬 상대 속마음 — 지금 상대의 마음 · 숨은 장애물 · 다가가는 조언
  - 📱 연락·재회운 — 지금 연락의 흐름 · 재회를 막는 것 · 연락·재회의 열쇠
  - ✨ 2027 새 인연 — 다가올 인연의 기운 · 인연을 늦추는 것 · 인연을 부르는 행동
- "카드 섞어 펼치기" → 뒤집힌 카드 5장 중 **3장을 차례로 탭** → 3D 뒤집기 애니메이션 + 선택 번호·자리 슬롯(대기/✓) → 결과
  (메이저 아르카나 22장 재사용, 날짜+상황+회차 시드로 매일 같은 배열, 카드별 정·역방향)
- 결과: 3장 미니 카드 히어로 → **호감도/연락 타이밍 게이지**(호감도 · 연락 가능성+예상 연락 시점 · 인연 도래 지수+예상 시기·인연 유형) → 카드 3장 상세 해석(자리별 해석 틀 + 카드 키워드 + 연애 메시지) → 종합 연애 리딩 + 오늘의 연애 행동 팁 → 연애 매력 아이템(오행 개운템 12종 + 다른 기운 접기 + 대가성 문구) → 공유·다른 카드 뽑기·상황 바꾸기
- 공유 링크: `?tab=love&mode=mind|contact|newlove&c=<카드><u|r>,<카드><u|r>,<카드><u|r>` (예: `?tab=love&mode=mind&c=6u,5r,14u`)
- GA4: `love_tarot_result` (`love_mode`, `card_name`, `card_ids`, `orientations`, `gauge_value`, `gauge_label`, `element`, `source`)

### H. 공유·저장
- 결과 카드 PNG 저장: 외부 라이브러리 없이 **Canvas 2D 직접 렌더링** (900×1200)
  - 신년운세 카드: 점수 링·키워드·오행 막대·부족 기운·개운템 2개·사이트 주소·대가성 문구
  - 테스트 카드: 이모지·유형명·태그라인·축 칩·키워드·2027 한 줄·궁합 코드·사이트 주소
  - 모달에서 미리보기 → "이미지 저장(PNG)" 다운로드 (모바일은 길게 눌러 저장도 가능)
- URL 공유: 결과 파라미터가 포함된 주소를 자동 생성
  - 운세: `?tab=fortune&d=YYYYMMDD&c=s|l&l=1&t=HHMM&g=m|f&n=이름`
  - 테스트: `?tab=quiz&q=유형코드`, 친구 초대: `?tab=quiz&ref=유형코드`
  - 타로: `?tab=tarot&card=0~21&or=u|r&topic=all|love|money|work|today`
  - 궁합: `?tab=compat&a=YYYYMMDD&ac=s|l&al=1&b=YYYYMMDD&bc=s|l&bl=1&r=lover|crush|friend|coworker&an=이름&bn=이름`
  - 포춘쿠키: `?tab=cookie&s=<seed>`
  - 꿈해몽: `?tab=dream&id=<dream_id>`
  - 연애 타로: `?tab=love&mode=mind|contact|newlove&c=<카드><u|r>,<카드><u|r>,<카드><u|r>`
- 탭을 바꾸면 현재 탭에 속하지 않는 URL 파라미터는 자동 정리
- GA4 이벤트: `page_view` · `fortune_result` · `test_result` · `tarot_result` · `compat_result` · `cookie_result` · `dream_result` · `love_tarot_result` · `coupang_click`(`link_placement`: fortune/quiz/tarot/compat/cookie/dream/love)
- 카카오톡·SNS 공유: Web Share API(`navigator.share`, 모바일에서 카카오톡 등 공유 시트) 사용, 미지원 브라우저는 링크 복사 + 토스트 안내
- URL로 열면 결과가 자동 복원됨(운세는 폼에 입력값까지 채워짐)

---

## 3. 쿠팡 파트너스 연결 상품 (12종, 2026-12-26 확인)

링크 생성: 쿠팡 파트너스 로그인 세션으로 간편 링크 API(`/api/v1/url/any?coupangUrl=…`) 호출.
12개 모두 `https://link.coupang.com/a/…` → **302 리다이렉트로 상품 ID 일치 확인** (curl 검증).

| # | 오행 | 상품명 | 가격 | 리뷰 | 상품ID (itemId) | 단축 링크 |
|---|---|---|---|---|---|---|
| 1 | 목(木) | 이랑 개운죽 (약 10cm, 17P 내외) | 7,530원 | 40 | 9174412788 (27043865138) | https://link.coupang.com/a/jNgKhlTHX2 |
| 2 | 목(木) | 헤트라스 대용량 디퓨저, 플라워파크, 3개 | 24,760원 | 105,245 | 6991217590 (24811647132) | https://link.coupang.com/a/jNgKEilbcy |
| 3 | 목(木) | 멜로우버디 아로마 디퓨저 확산우드 (원기둥) | 4,900원 | 262 | 5844173409 (10150869430) | https://link.coupang.com/a/jNgQ9WadDs |
| 4 | 화(火) | 아트조이 LED 샌드아트 모래시계 무드등, 블루 | 10,300원 | 358 | 7178303388 (18099373715) | https://link.coupang.com/a/jNgLtva2CW |
| 5 | 화(火) | 올레비엔 아로마캔들, 레드체리, 14g, 18개 | 11,560원 | 753 | 7149483093 (15499240879) | https://link.coupang.com/a/jNgMnbr20O |
| 6 | 토(土) | 마르티그 퍼퓸 테라코타 디퓨저, 호텔라운지 | 10,300원 | 7,207 | 8801841398 (25630385312) | https://link.coupang.com/a/jNgMYMl8SG |
| 7 | 토(土) | 포트메리온 보타닉가든 머그컵 4종 세트 | 28,720원 | 3,686 | 8364002397 (24165640586) | https://link.coupang.com/a/jNgNqeCzVA |
| 8 | 금(金) | 카르닉 이중진공 스테인리스 보온보냉 텀블러, 네이비, 900ml | 10,900원 | 3,452 | 4898537874 (5400325419) | https://link.coupang.com/a/jNgNM8L3w4 |
| 9 | 금(金) | 워터하마 스테인리스 데스크 머그컵 텀블러 450ml, 헤이즈블루 | 9,720원 | 1,879 | 7757109048 (20909696338) | https://link.coupang.com/a/jNgOebMb0e |
| 10 | 수(水) | 헤이슨 원형 미니 가습기 더블 미스트 무드등, 1L, 화이트 | 15,220원 | 187 | 8391423506 (24256803875) | https://link.coupang.com/a/jNgOU23UIK |
| 11 | 수(水) | 구스페리 저소음 초음파 생수병 미니 가습기, 화이트 | 6,500원 | 360 | 9797772224 (29337672869) | https://link.coupang.com/a/jNgPD5j1fo |
| 12 | 수(水) | 홈플래닛 초음파 가습기 4L, RD210/화이트 | 23,690원 | 52,434 | 324788226 (3801974770) | https://link.coupang.com/a/jNgP5GfldI |

- 차단(blacklist/생성 실패)으로 제외된 후보: 살림백서 라이스 앤 허브 디퓨저, 코코도르 아로마 필라 캔들, 더허브샵 홈닥터 캔들, 로쌩 프리미엄 디퓨저, 한경희 무선 미니가습기, 듀플렉스 무드등 가습기
- 가격·리뷰는 2026-12-26 로우차트·쿠팡 확인값이며 변동될 수 있음 (사이트에도 "변동 가능" 문구 표기)

### 대가성 문구 (필수, 모두 반영됨)
> 이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.

표시 위치: ① 사이트 푸터 ② 운세 결과 개운템 섹션 하단 ③ 테스트 결과 취향 아이템 섹션 하단 ④ 타로·궁합·포춘쿠키 결과의 개운템 섹션 하단 ⑤ 꿈해몽·연애 타로 결과의 개운템/매력 아이템 섹션 하단 ⑥ 결과 카드 PNG 하단(운세 카드) — `data/fortune_data.js`의 `DISCLOSURE` 상수 한 곳에서 관리. 신규 메뉴 개운템 카드도 같은 `itemCardHtml()`을 써서 `rel="sponsored noopener noreferrer"`가 붙는다.

---

## 4. 검증 기록 (390×844 모바일 뷰포트)

> 참고: 이 환경의 브라우저는 사설/루프백 주소(localhost, 10.x)에 접근이 차단되어,
> 로컬 서버(127.0.0.1:8765, `curl` 200 확인 후 종료) 대신 **동일 파일을 임시 공개 미리보기**(CodeSandbox define API, 익명·비공개목록)에 올려
> 390×844 iframe 하네스로 실제 브라우저 검증했습니다. 미리보기 URL: `https://rq733d.csb.app/` (임시; 최종 배포 아님)
> 미리보기 하네스/스크립트: `preview/publish_csb.py`

확인 항목:
- 첫 화면 렌더링 (탭·히어로·입력폼) — 콘솔 에러 0건 (`window.__errs` 빈 배열)
- 양력 1995-05-15 14:30 여성 입력 → 乙亥·辛巳·丙午·乙未(을미) 사주, 오행 목22/화44/토11/금11/수11(토·금 부족), 총운 70점, 대운 갑신 만27~36세
  - 외부 만세력 교차 확인: 1995-05-15 = 병오일·을해년·입하(5/6 08:30) 이후 신사월 ✓ / 2026-12-26 = 갑술일 ✓
- 음력 1995-05-10 → 양력 1995-06-07 자동 변환·계산 ✓ / 2023 윤2월 1일 → 2023-03-22 ✓ / 없는 음력 날짜(5/31) → 라이브러리 false ✓
- 월별 막대 클릭 시 상세 변경(8월 96점 등) · 최고/주의 월 하이라이트
- 개운템 12종 모두 렌더(접기 펼침 포함), 링크 `rel="sponsored noopener noreferrer"` ✓
- 성향 테스트 8문항 진행(A×8 → 불꽃양 DIJ), 궁합(불꽃양×달빛양 70점), 친구 초대 링크(`?ref=DIJ`) → 8문항(B×8 → 초록양 CPG) → 궁합 52점 자동 표시
- 결과 카드 저장: 운세 카드·테스트 카드 모두 PNG 다운로드 성공(900×1200, 1.1MB), `read_file`로 이미지 확인
- 링크 복사 토스트, URL 파라미터로 결과 자동 복원(운세 폼 채움 포함)

### 2026-12-28 5종 확장 검증 (390×844 모바일 뷰포트, 임시 미리보기 샌드박스)

- 배경: 혜원님이 "종류가 너무 적다"며 메뉴 확장을 요청 → 기존 2종에 오늘의 타로·사주 궁합·포춘쿠키 3종 추가 (총 5종)
- 미리보기: 최종 수정 후 샌드박스 `https://9tskt3.csb.app/__preview.html` (390×844 iframe 하네스). 상호작용 검증은 동일 빌드의 `https://5mthrs.csb.app/__preview.html`에서 수행
- 상단 탭 5개(🔮 신년운세·🎯 성향테스트·🃏 오늘의 타로·💞 사주 궁합·🥠 포춘쿠키): 390px에서 3+2 알약형 그리드, 탭 폭 110/110/110·169/169px, 텍스트 넘침 0건, 페이지 가로 스크롤 없음(docW 375)
- 모든 검증 화면에서 `window.__errs` 빈 배열 (콘솔 에러 0건)
- 기존 회귀 없음: 신년운세 `1995-05-15 14:30 여성` → 乙亥·辛巳·丙午·乙未, 목2/화4/토1/금1/수1(토·금 부족), 총운 70점(중길), 대운 갑신 27~36세, 월운 1월94/8월96/12월56 — 확장 전과 동일. 성향테스트 `?tab=quiz&q=DIJ` → 불꽃양 복원·1문항 진행 확인
- 오늘의 타로: 주제 '금전운' → 카드 5장(태양 역·세계·전차 역·연인 역·힘) → 태양 역방향 결과(키워드 3·해석·연애/금전/일 포인트 중 금전운 하이라이트·피할 것·화 기운 개운템) · 공유 URL `?tab=tarot&card=19&or=r&topic=money` 복원 · 다른 카드 뽑기/주제 바꾸기 동작 · 개운템 링크 12개 모두 `rel="sponsored noopener noreferrer"` + 대가성 문구 ✓
- 사주 궁합: 기본값(1995-05-15 × 1996-03-21, 연인) 73점 '설레는 궁합' · 친구 관계 전환 · 음력 변환 재사용(상대 음력 1995-05-10 → 양력 1995-06-07) · 점수/등급/띠 궁합(무난한 띠)/일간 케미(비화)/오행 비교 막대/부족 오행 보충/2027 조언/개운템(토 기운 2종) 렌더 · 공유 URL 복원 ✓
- 포춘쿠키: 쿠키 탭 → 갈라짐 애니메이션(두 조각 분리 + FORTUNE 쪽지 상승) → 예언·행운 번호 6개(중복 없이 1~45)·색/방향/시간/기운·개운템 렌더 · 다시 뽑기 시 새 시드/새 결과 · `?tab=cookie&s=<seed>` 복원 시 동일 결과 ✓ · 예언 36종·타로 카드 22장 로드 확인
- 배포: `der888888/der888888.github.io` `main` 커밋 `e905964` 푸시 → https://der888888.github.io/jeongmi-2027/ 라이브 반영 확인(파일 sha256 로컬과 일치). 라이브에서도 5개 탭·타로 카드 뽑기·궁합 제출·포춘쿠키 열기·기존 운세/테스트 복원 모두 `__errs` 빈 배열

스크린샷 (`preview/screenshots/5tab_*.png`, 392×846 캡처 = 390×844 iframe):
| 파일 | 내용 |
|---|---|
| 5tab_01_home.png | 첫 화면 — 상단 5탭(3+2 알약형) |
| 5tab_00_tarot_setup.png | 오늘의 타로 주제 선택 화면 |
| 5tab_02_tarot_board.png | 뒤집힌 카드 5장 보드 |
| 5tab_03_tarot_result_reversed.png | 타로 결과(태양 역방향·금전운 하이라이트) |
| 5tab_00_compat_form.png | 사주 궁합 입력 폼 |
| 5tab_04_compat_result.png | 궁합 결과 히어로(73점·띠 카드) |
| 5tab_05_compat_advice.png | 일간·오행 케미 / 2027 관계 조언 |
| 5tab_00_cookie_intro.png | 포춘쿠키 인트로(황금 쿠키) |
| 5tab_06_cookie_cracking.png | 쿠키가 쩍 갈라지는 애니메이션 상태 |
| 5tab_07_cookie_result.png | 포춘쿠키 결과(예언·행운 번호 6개·운세 정보) |

### 2026-12-29 7종 확장 검증 (390×844 모바일 뷰포트)

- 배경: 혜원님이 6번째 `💭 꿈해몽 사전`(`?tab=dream`)에 이어 7번째 `💘 연애·속마음 타로`(`?tab=love`)를 추가 요청 → 7종 한 번에 검증·배포
- 임시 미리보기: CodeSandbox `https://qn5777.csb.app/__preview.html?u=...` (390×844 iframe, 배포와 동일 빌드)
- 상단 탭 7개(🔮 신년운세·🎯 성향테스트·🃏 오늘의 타로·💞 사주 궁합·🥠 포춘쿠키·💭 꿈해몽·💘 연애 타로): 390px에서 4+3 알약형 그리드, 탭 폭 85px(4칸)·115px(3칸), 7개 모두 `scrollWidth == clientWidth`(텍스트 넘침 0), 페이지 가로 스크롤 없음(docW 390 = winW 390)
- 7개 탭 차례로 클릭 전환 ✓, 모든 화면에서 `window.__errs` 빈 배열(콘솔 에러 0건)
- 꿈해몽: 90종 로드(동물 26·재물/길몽 16·심리/일상 27·자연/인물 21 / 길몽 55·평몽 21·주의 14), 인기 칩 12·카테고리 필터 5·실시간 검색(`쫓기는` → 2건: 쫓기는 꿈·곰에게 쫓기는 꿈, `심리/일상` 필터 27건)
  - 칩 `돼지` 클릭 → 상세 해석(길몽·돼지가 나오는 꿈) → `?tab=dream&id=pig` · GA4 `dream_result`(`dream_id: pig`, `dream_title: 돼지가 나오는 꿈`, `dream_grade: 길몽`, `source: chip`)
  - 딥링크 `?tab=dream&id=teeth` → 주의(흉몽) 결과 복원 · `dream_result`(`source: shared_link`) · 개운템 12종 `rel="sponsored noopener noreferrer"` + 대가성 문구 · 가로 넘침 0
  - 다른 꿈 찾기 → 검색 카드·목록 복귀 ✓
- 연애·속마음 타로: 상황 3종(상대 속마음 · 연락·재회운 · 2027 새 인연) 선택 · 카드 5장 중 3장 선택(뒤집기·선택 번호 1/2/3·자리 슬롯 대기/✓)
  - 상대 속마음 3장(연인 정·교황 역·절제 정) → 호감도 79% · 카드 3장 해석 · 종합 리딩 · 행동 팁 · 매력 아이템(목 기운 3종+다른 기운 4) · `?tab=love&mode=mind&c=6u,5r,14u` · GA4 `love_tarot_result`(`love_mode: mind`, `card_name: 연인, 교황, 절제`, `gauge_value: 79`)
  - 연락·재회운 3장(별 정·달 정·악마 정) → 연락 가능성 게이지·예상 연락 시점 표시 ✓
  - 딥링크 `?tab=love&mode=newlove&c=6u,17r,19u` → 인연 도래 지수 83%·예상 시기 2027년 봄(3~5월)·인연 유형·카드 3장(역방향 포함) 복원 · `love_tarot_result`(`source: shared_link`)
  - 3장 선택 중에는 나머지 카드가 비활성화되지 않고, 3장을 모두 고른 뒤에만 흐림 처리
- 배포: `der888888/der888888.github.io` `main` 커밋 `ee617ea` 푸시 → https://der888888.github.io/jeongmi-2027/?tab=dream 라이브 200 OK, index.html·app.js·styles.css·dream_data.js·love_data.js sha256 로컬과 일치. 라이브에서 꿈해몽 칩·딥링크(`?tab=dream&id=pig`, `?tab=dream&id=teeth`)·연애 타로 딥링크(`?tab=love&mode=newlove&c=6u,17r,19u`) 동작, `__errs` 빈 배열, GA4 이벤트 전송 확인

스크린샷 (`preview/`, 391×845 캡처 = 390×844 iframe):
| 파일 | 내용 |
|---|---|
| dream_mobile.png | 꿈해몽 결과(돼지가 나오는 꿈 · 길몽) |
| dream_search_mobile.png | 꿈해몽 첫 화면(7탭 4+3 · 검색 · 인기 꿈 칩 · 카테고리) |
| dream_list_mobile.png | 카테고리 필터 + 꿈 목록 |
| dream_items_mobile.png | 개운템·숙면템 섹션 |
| love_setup_mobile.png | 연애 타로 상황 선택 3종 |
| love_mobile.png | 상대 속마음 결과(카드 3장 · 호감도 79%) |
| love_cards_mobile.png | 카드 3장 상세 해석 |
| love_newlove_mobile.png | 2027 새 인연 결과(인연 도래 지수 83%) |
| dream_live.png | 라이브(der888888.github.io) 꿈해몽 결과 |
| love_live.png | 라이브 연애 타로 결과 |

이전 2종 검증 시 스크린샷 (`preview/screenshots/`):
| 파일 | 내용 |
|---|---|
| FINAL_01_first_screen-2026-12-26-184145.png | 모바일 첫 화면 |
| FINAL_02_fortune_hero-2026-12-26-184202.png | 운세 결과 상단(총운 점수·일주·대운) |
| FINAL_03_fortune_ohaeng-2026-12-26-184211.png | 오행 균형 차트·부족 기운·행운 포인트 |
| FINAL_04_fortune_months-2026-12-26-184221.png | 2027 월별 흐름 차트·상세 |
| FINAL_05_fortune_items-2026-12-26-184233.png | 부족 오행 개운템 카드(쿠팡 링크) |
| FINAL_06_fortune_share-2026-12-26-184245.png | 결과 저장·공유 + 대가성 문구·푸터 |
| FINAL_07_fortune_card_modal-2026-12-26-184311.png | 결과 카드 모달(저장 UI) |
| final_quiz_result-2026-12-26-183723.png | 성향 테스트 결과 상단(불꽃양) |
| final2_quiz_match-2026-12-26-183857.png | 친구와 궁합 보기 결과 |
| fortune_card_900x1200.png / quiz_card_900x1200.png | 저장된 결과 카드 PNG |

---

## 5. 한계·유의

- 절기 시작일은 근사값(소한 1/6, 입춘 2/4 …)을 사용합니다. 절입 당일 경계 출생자는 월주가 하루가량 다를 수 있습니다.
- 야자시(23시 이후)는 같은 날의 일간으로 시주만 계산하는 단순화를 적용했습니다.
- 점수·문장은 결정적(입력이 같으면 결과가 같음) 해시 기반 알고리즘으로 생성한 **재미·참고용 콘텐츠**이며, 전통 명리의 정설과 다를 수 있습니다.
- 2028년 이후로 갱신하려면 `data/fortune_data.js`의 `YEAR_2027`·`MONTHS_2027`·문구, `index.html`의 연도 표기, `app.js`의 `2027` 나이 계산을 바꾸면 됩니다.
- 타로·포춘쿠키는 날짜(오늘)와 주제/뽑기 횟수를 시드로 사용하므로 같은 날 같은 조건이면 같은 결과가 나오고, 공유 링크의 시드(카드 번호·seed)로는 언제 열어도 같은 결과가 복원됩니다. 타로 리딩 문구·예언·조언 풀은 `data/tarot_data.js`·`data/cookie_data.js`·`data/compat_data.js`에서 관리합니다.
- 궁합은 입력한 두 사람의 생년월일(시각·성별 제외)만 사용해 년·월·일주와 오행을 냅니다.
- 쿠팡 파트너스 링크는 계정 귀속 링크이므로, 가격·재고·품절 여부는 수시로 바뀔 수 있습니다.

---

## 6. 정적 SEO 개별 페이지 (2027-01-02 추가)

A안(`SEO 페이지 깔고 방문자 100명+ 되면 애드센스 신청`)에 따라, 기존 7종 인터랙티브 기능·UI·GA4(`G-HYCB9SCMW4`)·쿠팡 파트너스 링크·대가성 문구를 그대로 둔 채 `jeongmi-2027/` 아래에 **정적 HTML 139장 + `seo.css` + `sitemap.xml` + `robots.txt`**를 추가했습니다.

### 구성

| 경로 | 수 | 내용 |
|---|---|---|
| `fortune/zodiac/{slug}.html` | 12 | 2027 정미년 띠별 운세 (rat·ox·tiger·rabbit·dragon·snake·horse·sheep·monkey·rooster·dog·pig) — 2027 미(未)와의 관계(육합·삼합·충·원진·같은 띠·무난), 총운·재물/애정/일·학업/건강·주의점, 출생연도별 표, 다른 띠 링크, FAQ |
| `fortune/ilgan/{slug}.html` | 10 | 10일간별 운세 (gap·eul·byeong·jeong·mu·gi·gyeong·sin·im·gye) — 천간 정(丁)·지지 미(未)·기(己)의 십신, 월별 십신 표(12개월), FAQ |
| `fortune/index.html` | 1 | 띠별·일간별 허브 |
| `dream/{id}.html` + `dream/index.html` | 90+1 | `dream_data.js` 90종 전수(카테고리·길몽/평몽/주의·상세 풀이·상황별 키워드·재물/연애/컨디션·팁·숙면 팁·관련 꿈 4개) + 허브 |
| `tarot/{slug}.html` + `tarot/index.html` | 22+1 | `tarot_data.js` 메이저 아르카나 22장(정·역방향 의미, 연애/금전/직장·학업/주의, 카드 상징, 오행별 건강 리듬) + 허브 |
| `guide/index.html` | 1 | 종합 서비스 안내 허브(7종·자료실·고지·FAQ) |
| `about.html` | 1 | 개인정보처리방침·운영 안내·면책·제휴 고지·문의 |
| `sitemap.xml` / `robots.txt` / `seo.css` | — | 전체 140 URL(`lastmod 2027-01-02`), `Allow: /` + Sitemap, 공용 스타일 |

- 모든 페이지: 고유 `<title>`·`description`·`canonical`·OG·GA4·JSON-LD(`BreadcrumbList` + `Article` + `FAQPage`, 허브는 `CollectionPage`/`WebPage`), 모바일 390px 대응.
- CTA: 띠별·일간별 → `../../?tab=fortune`, 꿈해몽 → `../?tab=dream`(+`&id=`), 타로 → `../?tab=tarot`(+`&card=&or=u`). SEO 페이지에는 제휴 링크·광고 배너 없음.
- 메인 `index.html` 변경(최소 침습): `<head>`에 `canonical`·`og:url`·`og:site_name`·`og:locale`·`WebSite` JSON-LD 추가, `<footer>` 맨 아래 `.footer-links` 5링크(`📚 2027 띠별 운세 · 일간별 운세 · 꿈해몽 사전 · 타로 카드 해석 · 서비스 안내`) 추가 + `styles.css` 끝에 `.footer-links` 룰 4개. `app.js`·7탭 마크업·동작은 무변경.

### 빌드·검증 (재현)

```bash
# 1) 소스(work/web_fortune)의 index.html·styles.css·README.md를 repo jeongmi-2027/ 로 복사한 뒤
python3 work/web_fortune/scripts/build_seo.py            # 기본 출력: work/repos/der888888.github.io/jeongmi-2027
python3 work/web_fortune/scripts/build_seo.py --out DIR  # 다른 폴더에 미리보기 빌드
python3 work/web_fortune/scripts/validate_seo.py [DIR]   # 로컬 검증 (144 항목, 깨진 링크 0)
```

- `scripts/jsdata.py` — `data/*.js` IIFE를 esprima AST로 읽어 dict 화(이 워크스페이스에 node 없음)
- `scripts/seo_content.py` — 띠 12·일간 10·타로 카드 상징 저자 해설. 십신·관계 값은 `build_seo.py`에서 `app.js`와 같은 `tenGod()`·`zodiacRelation()`으로 계산하며, 저자 해설 전제와 어긋나면 빌드 시 assert 로 중단
- `scripts/seo_layout.py` — head/OG/GA4/JSON-LD/헤더/푸터/CTA 공용 템플릿
- `scripts/validate_seo.py` — title/description/canonical 전수 고유, 내부 링크 3,060개 존재, sitemap 파싱·대상 파일, robots, JSON-LD, h1, 본문 길이, 일간 십신·월별 표·띠 관계·꿈/타로 원문 일치, 메인 7탭·푸터 링크 확인
- `preview/publish_csb_seo.py` — localhost 차단 브라우저용 임시 공개 미리보기(CodeSandbox) + 390×844 iframe 하네스(`__preview.html?u=<path>&y=<scroll>`). 최종 배포 아님

### 검증 기록 (2026-12-29 빌드 · CodeSandbox 미리보기 390×844 iframe)

- `validate_seo.py`: HTML 140(메인 포함) · title/description/canonical 140/140 고유 · 내부 링크 3,060개 깨짐 0 · sitemap 140 URL `lastmod 2027-01-02` 일관 · robots OK · errors 0 / warnings 0
- 브라우저(390×844): 메인 첫 화면·푸터 링크 줄, `fortune/zodiac/horse.html`, `fortune/ilgan/gap.html`, `dream/pig.html`, `tarot/death.html`, `guide/index.html` — `window.__errs` 0, `documentElement.scrollWidth` 375(≤390, 가로 스크롤 없음), 본문 요소 뷰포트 넘침 0
- 메인 회귀: 7탭(신년운세·성향테스트·오늘의 타로·사주 궁합·포춘쿠키·꿈해몽·연애 타로) 그대로, 꿈해몽 탭 전환 시 90종 목록 렌더, 가이드 CTA → `/?tab=fortune` 이동, `?tab=fortune&d=19950515&c=s&g=f` 결과(乙亥·辛巳·丙午, 병화, 73점 중길, 겁재의 해, 대운 갑신) 정상 · 콘솔 에러 0
- 스크린샷: `preview/seo_screenshots/` (`seo_main_top`, `seo_main_footer`, `seo_zodiac_horse_top`, `seo_zodiac_horse_mid`, `seo_ilgan_gap_table`, `seo_dream_pig_top`, `seo_tarot_death_top`)

### Search Console / 서치어드바이저 메모

- 제출할 사이트맵: `https://der888888.github.io/jeongmi-2027/sitemap.xml`
- `robots.txt`는 `https://der888888.github.io/jeongmi-2027/robots.txt`에 있음. 단 **Google은 호스트 루트(`https://der888888.github.io/robots.txt`)만 읽으므로** 현재 서브폴더 robots.txt는 Google 크롤링 제어에는 쓰이지 않음(루트 robots.txt는 404, 미생성 — 저장소 루트는 다른 프로젝트와 공유하므로 건드리지 않음). Google Search Console의 URL 접두어 속성 `https://der888888.github.io/jeongmi-2027/` 등록 후 sitemap 제출을 권장.
- 네이버 서치어드바이저는 `robots.txt`·`sitemap.xml` 주소를 직접 제출하는 방식이라 서브폴더 파일도 사용 가능.
