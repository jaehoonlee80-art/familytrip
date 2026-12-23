# 「이번 주말, 아이랑 어디 가지?」 데이터 스키마

- 정체성: 아이와 이번 주말 어디 갈지, 연령·주차·유모차·총비용까지 검증해서 바로 예약하게 해주는 가족 나들이 가이드.
- MVP: 목·금요일 밤, 수도권 부모가 3분 안에 이번 주말 갈 곳 1곳을 정할 수 있게, 검증된 7곳만 연령·주차·유모차·4인 총비용 기준으로 비교해 보여준다.
- MVP에 들어가지 않는 것: 예약·결제, 전국 확장, 개인화 추천, 제휴 상품 연결.
- 상태: noindex 유지. CPA·제휴 상품 링크는 붙이지 않는다. 도메인 구매 후 단계에서 다시 결정한다.

## 해소하는 불편

1. 주말마다 어디 갈지 정하는 결정 피로 — 검증된 7곳만 추리고 연령·예산·실내 여부로 바로 좁힌다.
2. 연령 적합·주차·유모차·총비용 정보가 흩어져 있는 것 — 카드와 상세에 결정 값을 한곳에 모은다.
3. 막상 가면 휴관·예약 마감·주차 만차인 것 — 주말 운영 여부와 예약 필요 여부를 공식 안내로 확인해 표기한다.

## 검증 규칙

- 공식 안내 페이지에서 직접 확인한 사실만 게시한다. 확인하지 못한 항목은 게시하지 않는다(필드 생략 또는 null).
- 주말 운영 여부, 요금, 연령 기준, 예약 필요 여부 중 하나라도 확인이 안 되면 목록에서 제외한다.
- 검색 결과 스니펫·블로그·카페 글만으로 사실을 확정하지 않는다.
- 각 사실의 출처 URL과 확인일을 `sources`에 남기고, 가격·운영 정보에는 확인일을 화면에도 표기한다.
- 남의 사진·포스터·전시 이미지·로고와 홍보 문구는 사용하지 않는다. 확인한 사실을 자체 문장으로 쓴다.

## 파일

- `data.json` — 목록·상세 공용 데이터. 허브와 주간 목록, 상세 페이지는 이 데이터로 생성한다.
- `index.html` — 주말 허브 (고정 URL `/weekend/`)
- `2026-12-26/index.html` — 주간 목록 아카이브 1회분
- `2026-12-26/<slug>.html` — 상세 페이지

## data.json 필드

최상위: `schema_version`, `identity`, `mvp`, `mvp_excludes`, `weekend`(`slug`, `label`, `checked_at`), `items[]`.

항목(`items[]`) 필드:

| 필드 | 설명 |
|---|---|
| `slug` | 상세 페이지 파일명 |
| `name` | 상품명·장소명 (사실 명칭) |
| `category` | 카테고리 |
| `region` | 지역 |
| `address` | 주소 |
| `indoor` | 실내 여부 |
| `themes`, `theme_labels` | 테마 코드와 표시명 |
| `period` | 운영 기간 (`label`, `start`, `end`, `deadline` 마감일) |
| `closed_days` | 휴관일 |
| `hours` | 운영 시간 |
| `last_entry` | 입장 마감 |
| `prices` | `adult`, `child` 요금, `adult_label`, `child_label` 연령 기준, `discounts` 할인 조건, `checked_at` 가격 확인일 |
| `age` | 적합 연령 (`min`, `max`, `label`, `basis` 근거) |
| `stroller` | 유모차 (`entry` 반입, `rental` 대여, `elevator`, `label`, `card_label`, `verified_ok`) |
| `nursing` | 수유실 (`room`, `diaper` 기저귀 교환대, `label`) |
| `parking` | 주차 (`available`, `fee_label` 요금, `estimate_2h` 2시간 환산, `congestion` 혼잡도, `label`) |
| `reservation` | 예약 (`required`, `label`, `method` 예약 방식) |
| `duration_label` | 소요 시간 |
| `why` | 왜 골랐는지 (자체 문장) |
| `age_points` | 아이 연령별 관람 포인트 |
| `downside` | 솔직한 단점 최소 1개 |
| `directions` | 가는 법 |
| `nearby` | 주변 연계 |
| `faq` | 자주 묻는 질문 |
| `sources` | 출처 (`label`, `url`, `checked_at`, `fields` 확인한 항목) |
| `status` | 상태 |
| `affiliate` | 제휴 (`platform`, `link`, `commission_rate`) — 현재 전부 null, 링크를 붙이지 않는다. `link`가 채워지면 `weekend.js`가 카드·상세의 예약 CTA와 공정위 문구를 자동으로 노출한다 |

확인하지 못한 값은 `null`로 두고 화면에 표시하지 않는다.

## 공용 스크립트·스타일 (2026-12-23 추가)

- `weekend/weekend.css`, `weekend/weekend.js` — 주말 허브·주간 목록·상세 페이지가 함께 불러쓴다.
- 필터: 연령·지역(`data.json`의 `region` 앞 지역명에서 자동 생성)·예산·조건(실내·유모차·예약 없이). 카드의 `data-slug`, `data-region`, `data-age-min/max`, `data-total`, `data-indoor`, `data-stroller`, `data-reservation` 속성을 읽는다.
- 일정표에 담기: `localStorage` 키 `ft_weekend_plan_v1`에 `[{slug,name,region,total,href}]` 배열로 저장한다. `/familytrip/tools/trip-planner.html?wk=1`에서 목록을 보여주고, `?wk=<slug>`로도 담을 수 있다. localStorage를 쓸 수 없으면 클립보드 복사로 대체한다.
- 제휴 링크: `item.affiliate.link`가 있을 때만 카드에 `.wk-cta` / 상세의 `예약 연결은 준비 중입니다` 버튼 자리를 제휴 링크(`rel="noopener sponsored"`, `data-affiliate="1"`)로 바꾸고 공정위 문구(`#wk-disclosure`, 푸터 `#wkFootAff`)를 표시한다. 전부 null인 동안에는 아무 것도 바뀌지 않는다.
- `noindex`·robots 메타태그는 이 스크립트에서 건드리지 않는다.
